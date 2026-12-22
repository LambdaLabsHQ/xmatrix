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
function _M0TP37xmatrix7db__mbt15control__models22MembershipRoutePayload(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.role = param1;
  this.membership_version = param2;
  this.route_version = param3;
  this.state = param4;
  this.updated_at = param5;
}
function _M0TP37xmatrix7db__mbt15control__models22TransferAccessDecision(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.noop = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt15control__models20SpacePageLimitResult(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.limit = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt15control__models20SpaceRestoreDecision(param0, param1, param2, param3) {
  this.decision = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt15control__models21JoinOpenSpaceDecision(param0, param1, param2, param3) {
  this.decision = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt15control__models26ChannelMetadataPatchResult(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.next_name = param1;
  this.metadata_json = param2;
  this.error_code = param3;
  this.error_status = param4;
  this.error_message = param5;
}
function _M0TP37xmatrix7db__mbt15control__models30TransferProposalReplayDecision(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.reused = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt15control__models22SerializeChannelResult(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.json = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt15control__models19InlineLeaseDecision(param0, param1, param2) {
  this.eligible = param0;
  this.connection_epoch = param1;
  this.lease_ms = param2;
}
function _M0TP37xmatrix7db__mbt15control__models23ActivationBeginDecision(param0, param1, param2, param3) {
  this.decision = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck(param0, param1, param2) {
  this.query_name = param0;
  this.capability = param1;
  this.message = param2;
}
function _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(param0, param1) {
  this.widens = param0;
  this.reason = param1;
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
function _M0TPB3MapGliE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGldE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsdE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGliE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGldE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB12MutArrayViewGlE(param0, param1, param2) {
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
function _M0TP37xmatrix7db__mbt15control__models17ControlGateResult(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
  this.detail_json = param4;
}
function _M0DTPC16option6OptionGOsE4None() {}
_M0DTPC16option6OptionGOsE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGOsE4None__ = new _M0DTPC16option6OptionGOsE4None();
function _M0DTPC16option6OptionGOsE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGOsE4Some.prototype.$tag = 1;
function _M0TP37xmatrix7db__mbt15control__models27SpaceMutationPolicyDecision(param0, param1, param2, param3, param4, param5) {
  this.decision = param0;
  this.expected_version = param1;
  this.next_version = param2;
  this.error_code = param3;
  this.error_status = param4;
  this.error_message = param5;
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
function _M0TPB5ArrayGUsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt15control__models28MemberCreationPolicyDecision(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.ok = param0;
  this.expected_version = param1;
  this.next_version = param2;
  this.agent_creation = param3;
  this.automation_creation = param4;
  this.error_code = param5;
  this.error_status = param6;
  this.error_message = param7;
}
function _M0TP37xmatrix7db__mbt15control__models27SpaceMemberMutationDecision(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.ok = param0;
  this.needs_admin = param1;
  this.needs_seat_admission = param2;
  this.expected_version = param3;
  this.entity_version = param4;
  this.change_kind = param5;
  this.error_code = param6;
  this.error_status = param7;
  this.error_message = param8;
}
function _M0TP37xmatrix7db__mbt15control__models29ChannelAccessMutationDecision(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.expected_version = param1;
  this.entity_version = param2;
  this.change_kind = param3;
  this.error_code = param4;
  this.error_status = param5;
  this.error_message = param6;
}
function _M0TP37xmatrix7db__mbt15control__models25AcceptSpaceInviteDecision(param0, param1, param2, param3, param4, param5) {
  this.decision = param0;
  this.next_status = param1;
  this.next_use_count = param2;
  this.error_code = param3;
  this.error_status = param4;
  this.error_message = param5;
}
function _M0TPB5ArrayGUsdEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUsdEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt15control__models27CreateChannelChecksDecision(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.metadata_json = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt15control__models18MachineActionFlags(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.valid = param0;
  this.is_daemon_record = param1;
  this.is_rehost = param2;
  this.is_retired_refused = param3;
  this.is_activation = param4;
  this.requires_epoch = param5;
  this.requires_registered_connect = param6;
  this.requires_registered_activation = param7;
  this.is_host_derived = param8;
  this.is_minted_upgrade_required = param9;
}
function _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision(param0, param1, param2, param3, param4) {
  this.decision = param0;
  this.host_id = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt15control__models25ActivationPrepareDecision(param0, param1, param2, param3, param4, param5, param6) {
  this.decision = param0;
  this.adopted_run_ids = param1;
  this.terminal_run_ids = param2;
  this.receipt_id = param3;
  this.error_code = param4;
  this.error_status = param5;
  this.error_message = param6;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt15control__models25ActivationAdvanceDecision(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.decision = param0;
  this.next_phase = param1;
  this.needs_daemon_fence = param2;
  this.receipt_id = param3;
  this.receipt_column = param4;
  this.error_code = param5;
  this.error_status = param6;
  this.error_message = param7;
}
function _M0TP37xmatrix7db__mbt15control__models16DaemonCommitPlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.skip_update = param0;
  this.status = param1;
  this.updates_metadata = param2;
  this.increment_epoch = param3;
  this.ensure_machine_name = param4;
  this.replace_capabilities = param5;
  this.host_name = param6;
  this.display_name = param7;
}
function _M0TPB5ArrayGRP37xmatrix7db__mbt15control__models22HarnessCapabilityCheckE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix7db__mbt15control__models22HarnessCapabilityCheckE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt15control__models16LeaseFenceResult(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.ok = param0;
  this.reason = param1;
  this.message = param2;
  this.command_type = param3;
  this.has_timing = param4;
  this.lease_window_ms = param5;
  this.lease_expired_for_ms = param6;
  this.command_age_ms = param7;
}
function _M0TP37xmatrix7db__mbt15control__models16ExactResultCheck(param0, param1, param2) {
  this.ok = param0;
  this.reason = param1;
  this.message = param2;
}
function _M0TP37xmatrix7db__mbt15control__models19TextTaskTargetBatch(param0, param1) {
  this.owner_ids = param0;
  this.machine_ids = param1;
}
function _M0TPB9ArrayViewGUliEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUldEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGlE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function $i64_trunc_f64(a) {
  if (Number.isNaN(a)) return 0n;
  if (a >= 9223372036854775807) return 9223372036854775807n;
  if (a <= -9223372036854775808) return 9223372036854775808n;
  return BigInt.asUintN(64, BigInt(Math.trunc(a)));
}
function _M0TPB5ArrayGdE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt15control__models27ResourceHistoryBucketResult(param0, param1) {
  this.minute_ms = param0;
  this.best_indices = param1;
}
function _M0TPB9ArrayViewGdE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt15control__models28UnansweredSpawnReportsResult(param0, param1) {
  this.reports_json = param0;
  this.channel_ids = param1;
}
function _M0TP37xmatrix7db__mbt15control__models18SnapshotRoutesPlan(param0, param1) {
  this.reported_run_ids = param0;
  this.reconcile_from_ms = param1;
}
function _M0TP37xmatrix7db__mbt15control__models18BlockActorDecision(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.actor_kind = param1;
  this.actor_id = param2;
  this.label = param3;
  this.error_code = param4;
  this.error_status = param5;
  this.error_message = param6;
}
function _M0TP37xmatrix7db__mbt15control__models21ExposureProfileResult(param0, param1, param2, param3, param4) {
  this.level = param0;
  this.is_restricted = param1;
  this.is_published = param2;
  this.has_guests = param3;
  this.grantee_keys = param4;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt15control__models26PageRestrictionChainResult(param0, param1, param2) {
  this.found = param0;
  this.open_chain = param1;
  this.nearest_restricted_id = param2;
}
function _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.mode = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
  this.detail_json = param5;
}
function _M0TP37xmatrix7db__mbt15control__models25ContainerPositionDecision(param0, param1, param2, param3, param4, param5, param6, param7, param8) {
  this.ok = param0;
  this.position = param1;
  this.parent_block_id = param2;
  this.local_sequence = param3;
  this.target_kind = param4;
  this.target_block_id = param5;
  this.error_code = param6;
  this.error_status = param7;
  this.error_message = param8;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS372GUsRPB5ArrayGRPC14json4JsonEEE = 0;
var _M0MPB4Iter4nextN6constrS373GUsRPB5ArrayGRPC14json4JsonEEE = 0;
var _M0MPB4Iter4IterN6constrS390GUsRPB5ArrayGRPC14json4JsonEEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1984 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1985 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1986 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1987 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1988 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1989 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1990 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1991 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1992 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1993 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1994 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1995 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1996 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1997 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1998 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1999 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2000 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2001 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2002 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2003 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2004 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2005 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2006 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2007 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2008 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2009 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2010 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2011 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2012 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2013 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2014 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2015 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2016 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2017 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2018 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2019 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2020 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2021 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2022 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2023 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2024 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2025 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2026 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2027 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2028 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2029 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2030 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2031 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2032 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2033 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2034 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2035 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2036 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2037 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2038 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2039 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2040 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2041 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2042 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2043 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2044 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS1984, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1985, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1986, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1987, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1988, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1989, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1990, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1991, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1992, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1993, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1994, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1995, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1996, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1997, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1998, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1999, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2000, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2001, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2002, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2003, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2004, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2005, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2006, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2007, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2008, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2009, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2010, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2011, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2012, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2013, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2014, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2015, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2016, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2017, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2018, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2019, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2020, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2021, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2022, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2023, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2024, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2025, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2026, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2027, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2028, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2029, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2030, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2031, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2032, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2033, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2034, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2035, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2036, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2037, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2038, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2039, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2040, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2041, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2042, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2043, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2044];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2210 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS2509 = 0n;
var _M0FP37xmatrix7db__mbt15control__models34decide__membership__route__payloadN6recordS3415 = new _M0TP37xmatrix7db__mbt15control__models22MembershipRoutePayload(false, "", 0, 0, "", "");
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3817 = "machine_spawn_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3818 = "machine_stop_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3819 = "machine_recover_reply_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3820 = "machine_quota_probe_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3821 = "machine_harness_action_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3822 = "machine_worktree_action_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3823 = "machine_text_task_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3824 = "machine_sleep_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3825 = "machine_log_excerpt_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3826 = "machine_codex_voice_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3827 = "machine_worktree_cleanup_result";
var _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3828 = "machine_request_resolve_result";
var _M0FP37xmatrix7db__mbt15control__models22normalize__block__roleN6constrS4837 = "body";
var _M0FP37xmatrix7db__mbt15control__models22normalize__block__roleN6constrS4838 = "stream";
var _M0FP37xmatrix7db__mbt15control__models22normalize__block__roleN6constrS4839 = "pinned";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4981 = "block_not_found";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4982 = "Block not found";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4983 = new _M0TP37xmatrix7db__mbt15control__models22TransferAccessDecision(false, false, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4981, 404, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4982);
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4984 = "home_write_forbidden";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4985 = "Write permission on current home container is required";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4986 = new _M0TP37xmatrix7db__mbt15control__models22TransferAccessDecision(false, false, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4984, 403, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4985);
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4987 = "container_not_found";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4988 = "Target home container not found";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4989 = new _M0TP37xmatrix7db__mbt15control__models22TransferAccessDecision(false, false, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4987, 404, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4988);
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4990 = "target_write_forbidden";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4991 = "Write permission on target home container is required";
var _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4992 = new _M0TP37xmatrix7db__mbt15control__models22TransferAccessDecision(false, false, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4990, 403, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6constrS4991);
var _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limitN6constrS3003 = "invalid_request";
var _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limitN6constrS3004 = "limit is invalid";
var _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limitN6recordS3005 = new _M0TP37xmatrix7db__mbt15control__models20SpacePageLimitResult(false, 0, _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limitN6constrS3003, 400, _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limitN6constrS3004);
var _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3056 = "admin_solo";
var _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3057 = "scheduled";
var _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3058 = "owner";
var _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3059 = "owner";
var _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3060 = "admin";
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3104 = "not_found";
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3105 = "Space not found";
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6recordS3106 = new _M0TP37xmatrix7db__mbt15control__models20SpaceRestoreDecision("error", _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3104, 404, _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3105);
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3107 = "scheduled";
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3108 = "space_purge_started";
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3109 = "Space deletion has already started";
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6recordS3110 = new _M0TP37xmatrix7db__mbt15control__models20SpaceRestoreDecision("error", _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3108, 409, _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3109);
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3111 = "forbidden";
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3112 = "Deleted accounts cannot restore Spaces";
var _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6recordS3113 = new _M0TP37xmatrix7db__mbt15control__models20SpaceRestoreDecision("error", _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3111, 403, _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3112);
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2082 = 0n;
var _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutationN6constrS3190 = "owner";
var _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6constrS3209 = "closed";
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3251 = "space_not_found";
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3252 = "Space not found";
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6recordS3253 = new _M0TP37xmatrix7db__mbt15control__models21JoinOpenSpaceDecision("error", _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3251, 404, _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3252);
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3254 = "open";
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3255 = "approval";
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3256 = "space_not_joinable";
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3257 = "This Space is invite-only";
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6recordS3258 = new _M0TP37xmatrix7db__mbt15control__models21JoinOpenSpaceDecision("error", _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3256, 403, _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3257);
var _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3259 = "approval";
var _M0FP37xmatrix7db__mbt15control__models37decide__channel__configure__preflightN6constrS3264 = "deleted";
var _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__jsonN6constrS3327 = "channel_named_by_person";
var _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__jsonN6constrS3328 = "Someone named this conversation";
var _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__jsonN6recordS3329 = new _M0TP37xmatrix7db__mbt15control__models26ChannelMetadataPatchResult(false, "", "", _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__jsonN6constrS3327, 409, _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__jsonN6constrS3328);
var _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replayN6constrS3402 = "transfer_id_conflict";
var _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replayN6constrS3403 = "Proposal id belongs to a different request";
var _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replayN6recordS3404 = new _M0TP37xmatrix7db__mbt15control__models30TransferProposalReplayDecision(false, false, _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replayN6constrS3402, 409, _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replayN6constrS3403);
var _M0FP37xmatrix7db__mbt15control__models22serialize__space__jsonN6constrS3462 = "admins";
var _M0FP37xmatrix7db__mbt15control__models22serialize__space__jsonN6constrS3463 = "admins";
var _M0FP37xmatrix7db__mbt15control__models24serialize__channel__jsonN6constrS3629 = "channel_content_revision_invalid";
var _M0FP37xmatrix7db__mbt15control__models24serialize__channel__jsonN6constrS3630 = "Channel content revision is invalid";
var _M0FP37xmatrix7db__mbt15control__models24serialize__channel__jsonN6recordS3631 = new _M0TP37xmatrix7db__mbt15control__models22SerializeChannelResult(false, "", _M0FP37xmatrix7db__mbt15control__models24serialize__channel__jsonN6constrS3629, 503, _M0FP37xmatrix7db__mbt15control__models24serialize__channel__jsonN6constrS3630);
var _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checksN6constrS3672 = "participant";
var _M0FP37xmatrix7db__mbt15control__models36decide__cross__space__transfer__gateN6constrS3689 = "pending";
var _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__targetN6recordS3859 = new _M0TP37xmatrix7db__mbt15control__models19InlineLeaseDecision(false, 0, 0);
var _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__targetN6recordS3860 = new _M0TP37xmatrix7db__mbt15control__models19InlineLeaseDecision(false, 0, 0);
var _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__targetN6recordS3861 = new _M0TP37xmatrix7db__mbt15control__models19InlineLeaseDecision(false, 0, 0);
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3877 = "machine_identity_conflict";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3878 = "Machine Daemon identity is already bound";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3879 = "idempotency_mismatch";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3880 = "Machine Daemon enrollment exists without its exact idempotency result";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3881 = "machine_daemon_not_registered";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3882 = "Machine Daemon must connect before this operation";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3883 = "machine_daemon_not_registered";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3884 = "Machine Daemon must enroll before activation";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3885 = "machine_daemon_activation_in_progress";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3886 = "Machine Daemon connection cannot bypass an in-progress activation transaction";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3887 = "machine_daemon_stale_epoch";
var _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3888 = "Machine Daemon process was replaced by a newer connection";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3933 = "machine_activation_identity_invalid";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3934 = "Machine Daemon activation evidence is invalid";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3935 = new _M0TP37xmatrix7db__mbt15control__models23ActivationBeginDecision("error", _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3933, 400, _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3934);
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3936 = "machine_activation_rollback_unavailable";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3937 = "Machine Daemon activation conflicts with authoritative state";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3938 = new _M0TP37xmatrix7db__mbt15control__models23ActivationBeginDecision("error", _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3936, 409, _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3937);
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3939 = "machine_activation_conflict";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3940 = "Machine Daemon activation conflicts with authoritative state";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3941 = new _M0TP37xmatrix7db__mbt15control__models23ActivationBeginDecision("error", _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3939, 409, _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3940);
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3942 = "machine_activation_source_epoch_mismatch";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3943 = "Machine Daemon activation conflicts with authoritative state";
var _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3944 = new _M0TP37xmatrix7db__mbt15control__models23ActivationBeginDecision("error", _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3942, 409, _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6constrS3943);
var _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6constrS4221 = "active_fenced_receipt_id";
var _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6constrS4222 = "active_receipt_id";
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4282 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_cursor_launcher_v2", "machine_harness_cursor_launcher_v1", "Update this machine's daemon before updating Cursor");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4283 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_uninstall_v2", "machine_harness_uninstall_v1", "Update this machine's daemon before uninstalling harnesses");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4284 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_login_account_v1", "machine_harness_login_account_v1", "Update this machine's daemon to connect the harness account");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4285 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_login_v1", "machine_harness_login_v1", "Update this machine's daemon before signing in to harnesses from here");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4286 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_logout_v1", "machine_harness_logout_v1", "Update this machine's daemon before signing out harnesses from here");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4287 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_quota_access_v1", "machine_harness_quota_access_v1", "Update this machine's daemon before allowing it to read a harness's sign-in for its quota");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4288 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_quota_reset_v1", "machine_harness_quota_reset_v1", "Update this machine's daemon before resetting quota from here");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4289 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_check_v1", "machine_harness_check_v1", "Update this machine's daemon before checking a harness's sign-in from here");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4290 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_release_v1", "machine_harness_release_v1", "This machine's daemon cannot receive harness releases yet");
var _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4291 = new _M0TP37xmatrix7db__mbt15control__models22HarnessCapabilityCheck("machine_harness_action_daemon_v2", "machine_harness_action_v1", "The Machine is offline or its xMatrix daemon cannot manage harnesses yet");
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4345 = "Machine lease belongs to another Daemon epoch";
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4346 = "status";
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4347 = "owner";
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4348 = "generation";
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4349 = "version";
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4350 = "expired";
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4351 = "expired";
var _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4352 = "Machine command lease is stale";
var _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN6constrS4454 = "committed";
var _M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__jsonN5tupleS4572 = { _0: "prepared_receipt_id", _1: "preparedReceiptId" };
var _M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__jsonN5tupleS4573 = { _0: "active_fenced_receipt_id", _1: "activeFencedReceiptId" };
var _M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__jsonN5tupleS4574 = { _0: "active_receipt_id", _1: "activeReceiptId" };
var _M0FP37xmatrix7db__mbt15control__models39build__unanswered__spawn__reports__jsonN6constrS4733 = "spawn";
var _M0FP37xmatrix7db__mbt15control__models25decide__block__actor__refN6constrS4867 = "forbidden";
var _M0FP37xmatrix7db__mbt15control__models25decide__block__actor__refN6constrS4868 = "Authenticated user or agent required";
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4904 = "restricted_cross_kind_model_change";
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4905 = new _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(true, _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4904);
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4906 = "restricted_to_external_audience";
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4907 = new _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(true, _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4906);
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4908 = "restricted_grantee_set_widened";
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4909 = new _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(true, _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4908);
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4910 = "guest_audience_widened";
var _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4911 = new _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(true, _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6constrS4910);
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5017 = "container_not_found";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5018 = "Container not found";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5019 = "block_not_found";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5020 = "Block not found";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5021 = "block_placement_not_found";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5022 = "Block is not placed in this container";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5023 = "block_home_write_forbidden";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5024 = "Block content is read-only in this container; write permission on home container is required";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5025 = "block_turn_author_only";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5026 = "Only the original author may edit a dialogue turn block";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5027 = "block_version_conflict";
var _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5028 = "Block version changed since you read it";
var _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5051 = "invalid_request";
var _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5052 = "Specify at most one of afterBlockId or underBlockId";
var _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5053 = "invalid_position_target";
var _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5054 = "Position target block is not active in container";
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
function _M0MPB18UninitializedArray12unsafe__blitGlE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsdEEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGdEE(dst, dst_offset, src, src_offset, len);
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
function _M0MPC14byte4Byte7to__hexN14to__hex__digitS329(i) {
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
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS329((b / 16 | 0) & 255));
  if (16 === 0) {
    $panic();
  }
  _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS329((b % 16 | 0) & 255));
  const _p = _self;
  return _p.val;
}
function _M0IP016_24default__implPB2Eq10not__equalGORPC14json4JsonE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGRPC14json4JsonE(x, y);
}
function _M0IP016_24default__implPB2Eq10not__equalGOsE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGsE(x, y);
}
function _M0IP016_24default__implPB2Eq10not__equalGRPC14json4JsonE(x, y) {
  return !_M0IPC14json4JsonPB2Eq5equal(x, y);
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
    self.size_hint = _M0MPB4Iter4nextN6constrS373GUsRPB5ArrayGRPC14json4JsonEEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS372GUsRPB5ArrayGRPC14json4JsonEEE;
    }
  }
  return result;
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPB4Iter4IterGUsRPB5ArrayGRPC14json4JsonEEE(f, size_hint) {
  let size_hint$2;
  if (size_hint === undefined) {
    size_hint$2 = undefined;
  } else {
    const _Some = size_hint;
    const _n = _Some;
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS390GUsRPB5ArrayGRPC14json4JsonEEE;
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
function _M0MPC15array5Array8capacityGlE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGdE(self) {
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
function _M0MPC15array5Array14resize__bufferGdE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGdE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGdE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGdE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGdE(self, new_cap);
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
function _M0FPB8new__mapGliE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGliE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGldE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGldE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
function _M0MPB3Map20add__entry__to__tailGliE(self, idx, entry) {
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
function _M0MPB3Map20add__entry__to__tailGldE(self, idx, entry) {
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
function _M0MPB3Map10set__entryGliE(self, entry, new_idx) {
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
function _M0MPB3Map10set__entryGldE(self, entry, new_idx) {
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
function _M0MPB3Map10push__awayGliE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGliE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGliE(self, entry$2, idx$2);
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
function _M0MPB3Map10push__awayGldE(self, idx, entry) {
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
      _M0MPB3Map10set__entryGldE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGldE(self, entry$2, idx$2);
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
function _M0MPB3Map20rehash__place__entryGliE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGliE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGliE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGliE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGldE(self, outer) {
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
      _M0MPB3Map20add__entry__to__tailGldE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGldE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGldE(self, idx, outer);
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
function _M0MPB3Map4growGliE(self) {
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
      _M0MPB3Map20rehash__place__entryGliE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGldE(self) {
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
      _M0MPB3Map20rehash__place__entryGldE(self, _e);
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
function _M0MPB3Map15set__with__hashGsRPB5ArrayGRPC14json4JsonEE(self, key, value, hash) {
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
      const entry = new _M0TPB5EntryGsRPB5ArrayGRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB5ArrayGRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
function _M0MPB3Map15set__with__hashGliE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGliE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGliE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGliE(self, idx, entry);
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
          _M0MPB3Map4growGliE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGliE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGliE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGliE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGldE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGldE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGldE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGldE(self, idx, entry);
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
          _M0MPB3Map4growGldE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGldE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGldE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGldE(self, idx, entry);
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
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsdE(self, key, value) {
  _M0MPB3Map15set__with__hashGsdE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGliE(self, key, value) {
  _M0MPB3Map15set__with__hashGliE(self, key, value, _M0IPC15int645Int64PB4Hash4hash(key));
}
function _M0MPB3Map3setGldE(self, key, value) {
  _M0MPB3Map15set__with__hashGldE(self, key, value, _M0IPC15int645Int64PB4Hash4hash(key));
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
  const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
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
function _M0MPB3Map3MapGliE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGliE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGliE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGldE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGldE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGldE(m, e._0, e._1);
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
  const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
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
function _M0MPB3Map3getGldE(self, key) {
  const hash = _M0IPC15int645Int64PB4Hash4hash(key);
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
      if (_entry.hash === hash && BigInt.asUintN(64, _entry.key) === BigInt.asUintN(64, key)) {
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
function _M0MPB3Map2atGliE(self, key) {
  const hash = _M0IPC15int645Int64PB4Hash4hash(key);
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
      if (_entry.hash === hash && BigInt.asUintN(64, _entry.key) === BigInt.asUintN(64, key)) {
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
function _M0MPC16double6Double5floor(_tmp) {
  return Math.floor(_tmp);
}
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15array12MutArrayView4swapGlE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGlE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGlE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView14rev__in__placeGlE(arr) {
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
function _M0FPB23fixed__bubble__sort__byGlE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGlE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S1618GlE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGlE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S1619GlE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S1618GlE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1618GlE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1618GlE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGlE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S1619GlE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1619GlE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1619GlE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S1619GlE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGlE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGlE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGlE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGlE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGlE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGlE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGlE(_M0MPC15array12MutArrayView5sliceGlE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGlE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGlE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGlE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGlE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGlE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGlE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGlE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGlE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGlE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGlE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGlE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGlE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGlE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGlE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGlE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGlE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGlE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGlE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGlE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array8sort__byGlE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGlE(new _M0TPB12MutArrayViewGlE(self.buf, 0, _bind), cmp);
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2082, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2210;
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
    return _M0FPC14json12checked__mulN6constrS2509;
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
            _M0MPC15array5Array4pushGlE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
function _M0FP37xmatrix7db__mbt15control__models13is__safe__int(v) {
  return v === v && (v >= -9007199254740991 && (v <= 9007199254740991 && _M0MPC16double6Double5floor(v) === v));
}
function _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limit(has_value, value, max_page) {
  const limit = has_value ? value : 100;
  if (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(limit) || limit < 1) {
    return _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limitN6recordS3005;
  }
  const capped = _M0MPC16double6Double7to__int(limit) > max_page ? max_page : _M0MPC16double6Double7to__int(limit);
  return new _M0TP37xmatrix7db__mbt15control__models20SpacePageLimitResult(true, capped, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models17gate__err_2einner(code, status, message, detail_json) {
  return new _M0TP37xmatrix7db__mbt15control__models17ControlGateResult(false, code, status, message, detail_json);
}
function _M0FP37xmatrix7db__mbt15control__models9gate__err(code, status, message, detail_json$46$opt) {
  let detail_json;
  if (detail_json$46$opt.$tag === 1) {
    const _Some = detail_json$46$opt;
    detail_json = _Some._0;
  } else {
    detail_json = undefined;
  }
  return _M0FP37xmatrix7db__mbt15control__models17gate__err_2einner(code, status, message, detail_json);
}
function _M0FP37xmatrix7db__mbt15control__models8gate__ok() {
  return new _M0TP37xmatrix7db__mbt15control__models17ControlGateResult(true, undefined, 200, undefined, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models34validate__space__expected__version(has_value, value, minimum) {
  if (has_value && (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(value) || value < minimum + 0)) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_command", 400, "expectedVersion is invalid", _M0DTPC16option6OptionGOsE4None__);
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : s.substring(a, b);
}
function _M0FP37xmatrix7db__mbt15control__models36compute__channel__name__storage__key(portable_name, channel_id) {
  const id_len = channel_id.length;
  const suffix = id_len > 299 ? _M0FP37xmatrix7db__mbt15control__models10slice__str(channel_id, id_len - 299 | 0, id_len) : channel_id;
  if (suffix.length === 299) {
    return suffix;
  }
  const prefix_cap = 298 - suffix.length | 0;
  const prefix = _M0FP37xmatrix7db__mbt15control__models10slice__str(portable_name, 0, prefix_cap);
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, prefix);
  const _p = "\u001f";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, suffix);
  return _string_builder.val;
}
function _M0FP37xmatrix7db__mbt15control__models31validate__space__invite__limits(has_expires, expires_in_hours, has_max_uses, max_uses) {
  const bad_expires = has_expires && (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(expires_in_hours) || (expires_in_hours < 1 || expires_in_hours > 720));
  const bad_uses = has_max_uses && (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(max_uses) || (max_uses < 1 || max_uses > 10000));
  if (bad_expires || bad_uses) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_invite", 400, "invite limits are invalid", _M0DTPC16option6OptionGOsE4None__);
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models35validate__metadata__history__bounds(has_before, before_rev, has_rev, rev, limit) {
  if (has_before && has_rev || (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(limit) || (limit < 1 || (limit > 100 || (has_before && (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(before_rev) || before_rev < 0) || has_rev && (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(rev) || rev < 0)))))) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_command", 400, "Invalid metadata history bounds", _M0DTPC16option6OptionGOsE4None__);
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models29normalize__space__flow__limit(has_limit, limit, default_val, max_val) {
  if (!has_limit || !(limit - limit === 0)) {
    return default_val;
  }
  const t = _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(limit));
  const v = t === 0 ? default_val : t;
  return v < 1 ? 1 : v > max_val ? max_val : v;
}
function _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6err__dS3055(code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models27SpaceMutationPolicyDecision("error", 0, 0, code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policy(kind, has_expected_version, expected_version_input, current_version, actor_role, has_closure, closure_mode, current_owner_id, actor_user_id, has_other_members, scheduled_state, scheduled_owner_id) {
  if (has_closure) {
    if (!(current_owner_id === actor_user_id)) {
      return _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6err__dS3055("forbidden", 403, "Space owner required");
    }
    if (_M0IPC16option6OptionPB2Eq5equalGsE(closure_mode, _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3056) && has_other_members) {
      return _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6err__dS3055("admin_delete_shared_owned_space", 409, "Cannot close a Space that has other members during admin account deletion");
    }
  }
  if (kind === "space_delete" && (_M0IPC16option6OptionPB2Eq5equalGsE(scheduled_state, _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3057) && _M0IPC16option6OptionPB2Eq5equalGsE(scheduled_owner_id, actor_user_id))) {
    return new _M0TP37xmatrix7db__mbt15control__models27SpaceMutationPolicyDecision("return_scheduled_reuse", current_version, current_version, undefined, 200, undefined);
  }
  const expected_version = has_expected_version ? expected_version_input : current_version;
  if (current_version !== expected_version) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6err__dS3055("conflict", 409, "Space version conflict");
  }
  const role_ok = kind === "space_delete" ? _M0IPC16option6OptionPB2Eq5equalGsE(actor_role, _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3058) : _M0IPC16option6OptionPB2Eq5equalGsE(actor_role, _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3059) || _M0IPC16option6OptionPB2Eq5equalGsE(actor_role, _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6constrS3060);
  if (!role_ok) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policyN6err__dS3055("forbidden", 403, kind === "space_delete" ? "Space owner required" : "Space admin required");
  }
  return new _M0TP37xmatrix7db__mbt15control__models27SpaceMutationPolicyDecision("proceed", expected_version, expected_version + 1, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models17str__compare__lex(a, b) {
  const alen = a.length;
  const blen = b.length;
  const min_len = alen < blen ? alen : blen;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < min_len) {
      const ca = i >>> 0 < a.length ? a.charCodeAt(i) : $oob();
      const cb = i >>> 0 < b.length ? b.charCodeAt(i) : $oob();
      if (ca < cb) {
        return -1;
      }
      if (ca > cb) {
        return 1;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return alen < blen ? -1 : alen > blen ? 1 : 0;
}
function _M0FP37xmatrix7db__mbt15control__models18sort__strings__lex(arr) {
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.len) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(out, arr.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGlE(out, _M0FP37xmatrix7db__mbt15control__models17str__compare__lex);
  return out;
}
function _M0FP37xmatrix7db__mbt15control__models28collect__sorted__unique__ids(owner_id, member_ids) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  _M0MPB3Map3setGsbE(seen, owner_id, true);
  _M0MPC15array5Array4pushGlE(out, owner_id);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < member_ids.length) {
      const id = i >>> 0 < member_ids.length ? member_ids[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPB3Map3setGsbE(seen, id, true);
        _M0MPC15array5Array4pushGlE(out, id);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models18sort__strings__lex(out);
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(_bind$2.buf, 0, _bind$2.len));
}
function _M0FP37xmatrix7db__mbt15control__models20fixed__contains__str(arr, value) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.length) {
      if ((i >>> 0 < arr.length ? arr[i] : $oob()) === value) {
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
function _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policy(has_deletion, deletion_owner_id, deletion_state, actor_user_id, required_user_ids, prefetched_user_ids, deleted_account_ids) {
  if (!has_deletion || _M0IP016_24default__implPB2Eq10not__equalGOsE(deletion_owner_id, actor_user_id)) {
    return _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6recordS3106;
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(deletion_state, _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6constrS3107)) {
    return _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6recordS3110;
  }
  let same = required_user_ids.length === prefetched_user_ids.length;
  if (same) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < required_user_ids.length) {
        const _p = i >>> 0 < required_user_ids.length ? required_user_ids[i] : $oob();
        const _p$2 = i >>> 0 < prefetched_user_ids.length ? prefetched_user_ids[i] : $oob();
        if (!(_p === _p$2)) {
          same = false;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (!same) {
    return new _M0TP37xmatrix7db__mbt15control__models20SpaceRestoreDecision("refresh_accounts", undefined, 200, undefined);
  }
  if (_M0FP37xmatrix7db__mbt15control__models20fixed__contains__str(deleted_account_ids, actor_user_id)) {
    return _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policyN6recordS3113;
  }
  return new _M0TP37xmatrix7db__mbt15control__models20SpaceRestoreDecision("proceed", undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models14json__get__str(m, key) {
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
function _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(raw) {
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
  if (parsed.$tag === 5) {
    const _Array = parsed;
    const _a = _Array._0;
    return _a;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix7db__mbt15control__models29merge__space__deletions__json(per_shard_json) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(per_shard_json);
  let shards;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    shards = _Some;
  }
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const combined = new _M0TPB5ArrayGUsRPC14json4JsonEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < shards.len) {
      if (i < 0 || i >= shards.len) {
        $panic();
      }
      const _bind$3 = shards.buf[i];
      if (_bind$3.$tag === 5) {
        const _Array = _bind$3;
        const _list = _Array._0;
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < _list.len) {
            _L: {
              if (j < 0 || j >= _list.len) {
                $panic();
              }
              const item = _list.buf[j];
              let id;
              let purge_after;
              _L$2: {
                if (item.$tag === 6) {
                  const _Object = item;
                  const _o = _Object._0;
                  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_o, "spaceId");
                  let _tmp$3;
                  if (_bind$4 === undefined) {
                    _tmp$3 = "";
                  } else {
                    const _Some = _bind$4;
                    _tmp$3 = _Some;
                  }
                  const _tmp$4 = _tmp$3;
                  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_o, "purgeAfter");
                  let _tmp$5;
                  if (_bind$5 === undefined) {
                    _tmp$5 = "";
                  } else {
                    const _Some = _bind$5;
                    _tmp$5 = _Some;
                  }
                  id = _tmp$4;
                  purge_after = _tmp$5;
                  break _L$2;
                } else {
                  id = "";
                  purge_after = "";
                  break _L$2;
                }
              }
              if (id.length > 0 && _M0MPB3Map8containsGsbE(seen, id)) {
                break _L;
              }
              if (id.length > 0) {
                _M0MPB3Map3setGsbE(seen, id, true);
              }
              _M0MPC15array5Array4pushGlE(combined, { _0: purge_after, _1: item });
              break _L;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGlE(combined, (a, b) => _M0FP37xmatrix7db__mbt15control__models17str__compare__lex(a._0, b._0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < combined.len) {
      if (i < 0 || i >= combined.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(out, combined.buf[i]._1);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models32decide__member__creation__policyN6err__dS3168(code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models28MemberCreationPolicyDecision(false, 0, 0, "", "", code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models32decide__member__creation__policy(agent_input, auto_input, has_expected, expected_input, has_current, current_agent, current_auto, current_version) {
  const expected_version = has_expected ? expected_input : has_current ? current_version : 0;
  if (!has_current && expected_version !== 0 || has_current && current_version !== expected_version) {
    return _M0FP37xmatrix7db__mbt15control__models32decide__member__creation__policyN6err__dS3168("conflict", 409, "Member creation policy version conflict");
  }
  let cur_agent;
  if (current_agent === undefined) {
    cur_agent = "members";
  } else {
    const _Some = current_agent;
    cur_agent = _Some;
  }
  let cur_auto;
  if (current_auto === undefined) {
    cur_auto = "members";
  } else {
    const _Some = current_auto;
    cur_auto = _Some;
  }
  let next_agent;
  if (agent_input === undefined) {
    next_agent = cur_agent;
  } else {
    const _Some = agent_input;
    next_agent = _Some;
  }
  let next_auto;
  if (auto_input === undefined) {
    next_auto = cur_auto;
  } else {
    const _Some = auto_input;
    next_auto = _Some;
  }
  if (has_current && (next_agent === cur_agent && next_auto === cur_auto)) {
    return _M0FP37xmatrix7db__mbt15control__models32decide__member__creation__policyN6err__dS3168("conflict", 409, "Member creation policy does not change");
  }
  return new _M0TP37xmatrix7db__mbt15control__models28MemberCreationPolicyDecision(true, expected_version, expected_version + 1, next_agent, next_auto, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutationN6err__dS3189(code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models27SpaceMemberMutationDecision(false, false, false, 0, 0, "", code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutation(kind, actor_user_id, target_user_id, has_expected, expected_input, has_current, current_role, current_version, reads_only_current, reads_only_next) {
  let needs_admin;
  const _p = "space_member_remove";
  if (!(kind === _p)) {
    needs_admin = true;
  } else {
    needs_admin = !(actor_user_id === target_user_id);
  }
  const expected_version = has_expected ? expected_input : has_current ? current_version : 0;
  if (_M0IPC16option6OptionPB2Eq5equalGsE(current_role, _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutationN6constrS3190)) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutationN6err__dS3189("forbidden", 403, "owner membership cannot be changed");
  }
  if (kind === "space_member_put") {
    if (!has_current && expected_version !== 0 || has_current && current_version !== expected_version) {
      return _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutationN6err__dS3189("conflict", 409, "membership version conflict");
    }
    const was_billable = has_current && !reads_only_current;
    const will_be_billable = !reads_only_next;
    return new _M0TP37xmatrix7db__mbt15control__models27SpaceMemberMutationDecision(true, needs_admin, !was_billable && will_be_billable, expected_version, expected_version + 1, has_current ? "entitlement_changed" : "granted", undefined, 200, undefined);
  }
  if (!has_current) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutationN6err__dS3189("not_found", 404, "membership not found");
  }
  if (current_version !== expected_version) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutationN6err__dS3189("conflict", 409, "membership version conflict");
  }
  return new _M0TP37xmatrix7db__mbt15control__models27SpaceMemberMutationDecision(true, needs_admin, false, expected_version, expected_version + 1, "revoked", undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208(code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models29ChannelAccessMutationDecision(false, 0, 0, "", code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutation(kind, actor_user_id, subject_kind, subject_id, has_channel, channel_mode, actor_role, has_subject, has_grant, grant_version, has_expected, expected_input) {
  if (!has_channel) {
    return _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208("not_found", 404, "channel not found");
  }
  const self_remove = kind === "channel_access_remove" && (subject_kind === "user" && subject_id === actor_user_id);
  let role_ok;
  if (actor_role === undefined) {
    role_ok = false;
  } else {
    const _Some = actor_role;
    const _r = _Some;
    role_ok = self_remove || (_r === "owner" || _r === "admin");
  }
  if (!role_ok) {
    return _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208("forbidden", 403, self_remove ? "space membership required" : "Space admin required");
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(channel_mode, _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6constrS3209)) {
    return _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208("conflict", 409, "ACL mutations require a closed channel");
  }
  if (!has_subject) {
    return _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208("not_found", 404, subject_kind === "user" ? "subject is not a Space member" : "Agent not found in Space");
  }
  const expected_version = has_expected ? expected_input : has_grant ? grant_version : 0;
  if (kind === "channel_access_put") {
    if (!has_grant && expected_version !== 0 || has_grant && grant_version !== expected_version) {
      return _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208("conflict", 409, "grant version conflict");
    }
    return new _M0TP37xmatrix7db__mbt15control__models29ChannelAccessMutationDecision(true, expected_version, expected_version + 1, "granted", undefined, 200, undefined);
  }
  if (!has_grant) {
    return _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208("not_found", 404, "grant not found");
  }
  if (grant_version !== expected_version) {
    return _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutationN6err__dS3208("conflict", 409, "grant version conflict");
  }
  return new _M0TP37xmatrix7db__mbt15control__models29ChannelAccessMutationDecision(true, expected_version, expected_version + 1, "revoked", undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models29decide__accept__space__inviteN6err__dS3230(use_count, code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models25AcceptSpaceInviteDecision("error", "", use_count, code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models29decide__accept__space__invite(invite_status, has_expires_at, expires_at_ms, now_ms, has_max_uses, max_uses, use_count, accepted_by_user_id, actor_user_id, requires_approval, has_member, has_profile_fields) {
  if (has_expires_at && expires_at_ms <= now_ms) {
    return _M0FP37xmatrix7db__mbt15control__models29decide__accept__space__inviteN6err__dS3230(use_count, "invite_expired", 410, "This invite link has expired");
  }
  if (invite_status === "expired") {
    return _M0FP37xmatrix7db__mbt15control__models29decide__accept__space__inviteN6err__dS3230(use_count, "invite_expired", 410, "This invite link is no longer active");
  }
  let _tmp;
  if (has_max_uses && use_count >= max_uses) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!has_max_uses) {
      let _tmp$3;
      const _p = "active";
      if (!(invite_status === _p)) {
        _tmp$3 = _M0IP016_24default__implPB2Eq10not__equalGOsE(accepted_by_user_id, actor_user_id);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt15control__models29decide__accept__space__inviteN6err__dS3230(use_count, "invite_exhausted", 410, "This invite link has been used up");
  }
  if (requires_approval && !has_member) {
    return new _M0TP37xmatrix7db__mbt15control__models25AcceptSpaceInviteDecision("join_request", invite_status, use_count, undefined, 200, undefined);
  }
  const next_use_count = use_count + 1;
  const exhausted = has_max_uses && next_use_count >= max_uses;
  const next_status = exhausted ? "accepted" : "active";
  const decision = !has_member ? "join_member" : has_profile_fields ? "update_profile" : "noop_member";
  return new _M0TP37xmatrix7db__mbt15control__models25AcceptSpaceInviteDecision(decision, next_status, next_use_count, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models25decide__join__open__space(has_space, deletion_pending, join_policy, has_existing_member) {
  if (!has_space || deletion_pending) {
    return _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6recordS3253;
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(join_policy, _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3254) && _M0IP016_24default__implPB2Eq10not__equalGOsE(join_policy, _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3255)) {
    return _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6recordS3258;
  }
  if (has_existing_member) {
    return new _M0TP37xmatrix7db__mbt15control__models21JoinOpenSpaceDecision("already_member", undefined, 200, undefined);
  }
  return new _M0TP37xmatrix7db__mbt15control__models21JoinOpenSpaceDecision(_M0IPC16option6OptionPB2Eq5equalGsE(join_policy, _M0FP37xmatrix7db__mbt15control__models25decide__join__open__spaceN6constrS3259) ? "approval_request" : "direct_join", undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models37decide__channel__configure__preflight(has_root, root_mode, root_version, has_expected_version, expected_version_input, actor_role, has_summary_author, has_transfer, has_mode, has_topic, has_space_id, has_restore_rev, restore_rev, has_name, automatic_name, has_summary, has_expected_rev, expected_rev, current_metadata_rev) {
  if (!has_root || _M0IPC16option6OptionPB2Eq5equalGsE(root_mode, _M0FP37xmatrix7db__mbt15control__models37decide__channel__configure__preflightN6constrS3264)) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("not_found", 404, "channel not found", _M0DTPC16option6OptionGOsE4None__);
  }
  const expected_version = has_expected_version ? expected_version_input : root_version;
  if (root_version !== expected_version) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("conflict", 409, "channel version conflict", _M0DTPC16option6OptionGOsE4None__);
  }
  let admitted;
  if (actor_role === undefined) {
    admitted = false;
  } else {
    const _Some = actor_role;
    const _x = _Some;
    switch (_x) {
      case "owner": {
        admitted = true;
        break;
      }
      case "admin": {
        admitted = true;
        break;
      }
      default: {
        admitted = has_summary_author;
      }
    }
  }
  if (!admitted && !has_transfer) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("forbidden", 403, "Space admin required", _M0DTPC16option6OptionGOsE4None__);
  }
  if (has_summary_author && (has_mode || (has_topic || (has_space_id || (has_restore_rev || has_name && !automatic_name))))) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("channel_about_scope_invalid", 403, "About may only update its summary and automatic name", _M0DTPC16option6OptionGOsE4None__);
  }
  if (has_expected_rev && current_metadata_rev !== expected_rev) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("metadata_revision_conflict", 409, "Channel metadata revision conflict", _M0DTPC16option6OptionGOsE4None__);
  }
  if (has_restore_rev) {
    if (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(restore_rev) || (restore_rev < 0 || (!has_expected_rev || (has_name || (has_summary || (has_space_id || has_summary_author)))))) {
      return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_command", 400, "Restore requires restoreRevision and expectedRevision only", _M0DTPC16option6OptionGOsE4None__);
    }
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models15json__get__bool(m, key) {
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
function _M0FP37xmatrix7db__mbt15control__models14json__get__num(m, key) {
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
function _M0FP37xmatrix7db__mbt15control__models14json__get__obj(m, key) {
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
function _M0FP37xmatrix7db__mbt15control__models20json__has__non__null(m, key) {
  const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _x = _Some;
    if (_x.$tag === 0) {
      return false;
    } else {
      return true;
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(raw) {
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
  if (parsed.$tag === 6) {
    const _Object = parsed;
    const _m = _Object._0;
    return _m;
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix7db__mbt15control__models10is__js__ws(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || (c === 11 || (c === 12 || (c === 160 || (c === 5760 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || (c === 65279 || c >= 8192 && c <= 8202)))))))))))));
}
function _M0FP37xmatrix7db__mbt15control__models8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix7db__mbt15control__models10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix7db__mbt15control__models10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix7db__mbt15control__models10slice__str(s, start, end);
}
function _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__json(root_name, root_metadata_json, patch_json, restored_row_json, at) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(root_metadata_json);
  let metadata;
  if (_bind === undefined) {
    const _bind$2 = [];
    metadata = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    metadata = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(patch_json);
  let patch;
  if (_bind$2 === undefined) {
    const _bind$3 = [];
    patch = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  } else {
    const _Some = _bind$2;
    patch = _Some;
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(patch, "name");
  let next_name;
  if (_bind$3 === undefined) {
    next_name = root_name;
  } else {
    const _Some = _bind$3;
    next_name = _Some;
  }
  if (restored_row_json === undefined) {
  } else {
    const _Some = restored_row_json;
    const _raw = _Some;
    const _bind$4 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(_raw);
    if (_bind$4 === undefined) {
    } else {
      const _Some$2 = _bind$4;
      const _restored = _Some$2;
      const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_restored, "name");
      if (_bind$5 === undefined) {
      } else {
        const _Some$3 = _bind$5;
        const _n = _Some$3;
        next_name = _n;
      }
      _L: {
        _L$2: {
          const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(_restored, "summary");
          if (_bind$6 === undefined) {
            break _L$2;
          } else {
            const _Some$3 = _bind$6;
            const _x = _Some$3;
            if (_x.$tag === 0) {
              break _L$2;
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(metadata, "summary", _x);
            }
          }
          break _L;
        }
        _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "summary");
      }
      if (_M0FP37xmatrix7db__mbt15control__models15json__get__bool(_restored, "auto_name")) {
        _M0MPB3Map3setGsRPC14json4JsonE(metadata, "autoName", _M0DTPC14json4Json4True__);
      } else {
        _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "autoName");
      }
      _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "autoNameSettled");
      _L$2: {
        _L$3: {
          const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(_restored, "summary_source_json");
          if (_bind$6 === undefined) {
            break _L$3;
          } else {
            const _Some$3 = _bind$6;
            const _x = _Some$3;
            if (_x.$tag === 0) {
              break _L$3;
            } else {
              _M0MPB3Map3setGsRPC14json4JsonE(metadata, "summarySource", _x);
            }
          }
          break _L$2;
        }
        _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "summarySource");
      }
    }
  }
  if (_M0FP37xmatrix7db__mbt15control__models20json__has__non__null(patch, "name")) {
    const automatic = _M0FP37xmatrix7db__mbt15control__models15json__get__bool(patch, "automaticName");
    if (automatic && !_M0FP37xmatrix7db__mbt15control__models15json__get__bool(metadata, "autoName")) {
      return _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__jsonN6recordS3329;
    }
    if (!automatic) {
      _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "autoName");
      _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "autoNameSettled");
    }
  }
  if (_M0FP37xmatrix7db__mbt15control__models15json__get__bool(patch, "settleAutomaticName") && _M0FP37xmatrix7db__mbt15control__models15json__get__bool(metadata, "autoName")) {
    _M0MPB3Map3setGsRPC14json4JsonE(metadata, "autoNameSettled", _M0DTPC14json4Json4True__);
  }
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(patch, "topic");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    switch (_x.$tag) {
      case 0: {
        _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "topic");
        break;
      }
      case 4: {
        const _String = _x;
        const _s = _String._0;
        const _p = _M0FP37xmatrix7db__mbt15control__models8trim__js(_s);
        _M0MPB3Map3setGsRPC14json4JsonE(metadata, "topic", new _M0DTPC14json4Json6String(_p));
        break;
      }
    }
  }
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(patch, "summary");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    switch (_x.$tag) {
      case 0: {
        _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "summary");
        _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "summarySource");
        break;
      }
      case 4: {
        const _String = _x;
        const _s = _String._0;
        const _p = _M0FP37xmatrix7db__mbt15control__models8trim__js(_s);
        _M0MPB3Map3setGsRPC14json4JsonE(metadata, "summary", new _M0DTPC14json4Json6String(_p));
        _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "summarySource");
        const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(patch, "summaryAuthor");
        if (_bind$6 === undefined) {
        } else {
          const _Some$2 = _bind$6;
          const _author = _Some$2;
          const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_author, "agentName");
          let agent_name;
          if (_bind$7 === undefined) {
            agent_name = "";
          } else {
            const _Some$3 = _bind$7;
            agent_name = _Some$3;
          }
          const _p$2 = "task";
          const _bind$8 = [{ _0: "kind", _1: new _M0DTPC14json4Json6String(_p$2) }, { _0: "agentName", _1: new _M0DTPC14json4Json6String(agent_name) }];
          const _p$3 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 2), undefined);
          const _bind$9 = [{ _0: "author", _1: new _M0DTPC14json4Json6Object(_p$3) }, { _0: "generatedAt", _1: new _M0DTPC14json4Json6String(at) }];
          const src = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 2), undefined);
          const _bind$10 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(_author, "throughSequence");
          if (_bind$10.$tag === 1) {
            const _Some$3 = _bind$10;
            const _seq = _Some$3._0;
            if (_seq > 0) {
              const _p$4 = undefined;
              _M0MPB3Map3setGsRPC14json4JsonE(src, "throughSequence", new _M0DTPC14json4Json6Number(_seq, _p$4));
            }
          }
          const _bind$11 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(_author, "throughContentRevision");
          if (_bind$11.$tag === 1) {
            const _Some$3 = _bind$11;
            const _rev = _Some$3._0;
            if (_M0FP37xmatrix7db__mbt15control__models13is__safe__int(_rev) && _rev >= 0) {
              const _p$4 = undefined;
              _M0MPB3Map3setGsRPC14json4JsonE(src, "throughContentRevision", new _M0DTPC14json4Json6Number(_rev, _p$4));
            }
          }
          _M0MPB3Map3setGsRPC14json4JsonE(metadata, "summarySource", new _M0DTPC14json4Json6Object(src));
        }
        break;
      }
    }
  }
  if (_M0FP37xmatrix7db__mbt15control__models15json__get__bool(patch, "deleteSpaceFlowSubscription")) {
    _M0MPB3Map6removeGsRPC14json4JsonE(metadata, "spaceFlowSubscription");
  }
  return new _M0TP37xmatrix7db__mbt15control__models26ChannelMetadataPatchResult(true, next_name, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(metadata), false, 0, undefined), undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models28verify__move__tree__snapshot(actual_ids, actual_versions, expected_ids, expected_versions) {
  if (actual_ids.length !== expected_ids.length || (actual_ids.length !== actual_versions.length || expected_ids.length !== expected_versions.length)) {
    return false;
  }
  const a = new _M0TPB5ArrayGUsdEE([], 0);
  const e = new _M0TPB5ArrayGUsdEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < actual_ids.length) {
      _M0MPC15array5Array4pushGlE(a, { _0: i >>> 0 < actual_ids.length ? actual_ids[i] : $oob(), _1: i >>> 0 < actual_versions.length ? actual_versions[i] : $oob() });
      _M0MPC15array5Array4pushGlE(e, { _0: i >>> 0 < expected_ids.length ? expected_ids[i] : $oob(), _1: i >>> 0 < expected_versions.length ? expected_versions[i] : $oob() });
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGlE(a, (x, y) => _M0FP37xmatrix7db__mbt15control__models17str__compare__lex(x._0, y._0));
  _M0MPC15array5Array8sort__byGlE(e, (x, y) => _M0FP37xmatrix7db__mbt15control__models17str__compare__lex(x._0, y._0));
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < a.len) {
      let _tmp$3;
      if (i < 0 || i >= a.len) {
        $panic();
      }
      const _p = a.buf[i]._0;
      if (i < 0 || i >= e.len) {
        $panic();
      }
      const _p$2 = e.buf[i]._0;
      if (!(_p === _p$2)) {
        _tmp$3 = true;
      } else {
        if (i < 0 || i >= a.len) {
          $panic();
        }
        const _tmp$4 = a.buf[i]._1;
        if (i < 0 || i >= e.len) {
          $panic();
        }
        _tmp$3 = _tmp$4 !== e.buf[i]._1;
      }
      if (_tmp$3) {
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
function _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replay(has_existing, existing_channel_id, existing_target_space_id, existing_has_parent, existing_created_by_id, existing_created_by_kind, channel_id, target_space_id, principal_kind, principal_id) {
  if (!has_existing) {
    return new _M0TP37xmatrix7db__mbt15control__models30TransferProposalReplayDecision(true, false, undefined, 200, undefined);
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(existing_channel_id, channel_id) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(existing_target_space_id, target_space_id) || (existing_has_parent || (_M0IP016_24default__implPB2Eq10not__equalGOsE(existing_created_by_id, principal_id) || _M0IP016_24default__implPB2Eq10not__equalGOsE(existing_created_by_kind, principal_kind))))) {
    return _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replayN6recordS3404;
  }
  return new _M0TP37xmatrix7db__mbt15control__models30TransferProposalReplayDecision(true, true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models34decide__membership__route__payload(has_source, commit_sequence, head_updated_at, role, has_membership_version, membership_version, membership_updated_at) {
  if (!has_source) {
    return _M0FP37xmatrix7db__mbt15control__models34decide__membership__route__payloadN6recordS3415;
  }
  const active = role === undefined ? false : has_membership_version;
  let _tmp;
  if (active) {
    if (role === undefined) {
      _tmp = "viewer";
    } else {
      const _Some = role;
      _tmp = _Some;
    }
  } else {
    _tmp = "viewer";
  }
  const _tmp$2 = _tmp;
  const _tmp$3 = active ? membership_version : commit_sequence;
  const _tmp$4 = active ? "active" : "deleted";
  let _tmp$5;
  if (active) {
    if (membership_updated_at === undefined) {
      _tmp$5 = "";
    } else {
      const _Some = membership_updated_at;
      _tmp$5 = _Some;
    }
  } else {
    if (head_updated_at === undefined) {
      _tmp$5 = "";
    } else {
      const _Some = head_updated_at;
      _tmp$5 = _Some;
    }
  }
  return new _M0TP37xmatrix7db__mbt15control__models22MembershipRoutePayload(true, _tmp$2, _tmp$3, commit_sequence, _tmp$4, _tmp$5);
}
function _M0FP37xmatrix7db__mbt15control__models35build__archive__stop__targets__json(live_rows_json) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(live_rows_json);
  let rows;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    rows = _Some;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.len) {
      _L: {
        if (i < 0 || i >= rows.len) {
          $panic();
        }
        const _bind$2 = rows.buf[i];
        if (_bind$2.$tag === 6) {
          const _Object = _bind$2;
          const _live = _Object._0;
          const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(_live, "metadata_json");
          let meta;
          if (_bind$3 === undefined) {
            const _bind$4 = [];
            meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          } else {
            const _Some = _bind$3;
            meta = _Some;
          }
          const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(meta, "machineId");
          let machine_id;
          if (_bind$4 === undefined) {
            machine_id = "";
          } else {
            const _Some = _bind$4;
            machine_id = _Some;
          }
          if (machine_id.length === 0) {
            break _L;
          }
          const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(meta, "hostId");
          let host_id;
          if (_bind$5 === undefined) {
            host_id = "";
          } else {
            const _Some = _bind$5;
            host_id = _Some;
          }
          const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_live, "instance_id");
          let inst_id;
          if (_bind$6 === undefined) {
            inst_id = "";
          } else {
            const _Some = _bind$6;
            inst_id = _Some;
          }
          const _tmp$2 = { _0: "instanceId", _1: new _M0DTPC14json4Json6String(inst_id) };
          const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_live, "run_id");
          let _p;
          if (_bind$7 === undefined) {
            _p = "";
          } else {
            const _Some = _bind$7;
            _p = _Some;
          }
          const _tmp$3 = { _0: "runId", _1: new _M0DTPC14json4Json6String(_p) };
          const _tmp$4 = { _0: "agentId", _1: new _M0DTPC14json4Json6String(inst_id) };
          const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_live, "owner_user_id");
          let _p$2;
          if (_bind$8 === undefined) {
            _p$2 = "";
          } else {
            const _Some = _bind$8;
            _p$2 = _Some;
          }
          const _tmp$5 = { _0: "ownerUserId", _1: new _M0DTPC14json4Json6String(_p$2) };
          const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_live, "machine_owner_user_id");
          let _p$3;
          if (_bind$9 === undefined) {
            _p$3 = "";
          } else {
            const _Some = _bind$9;
            _p$3 = _Some;
          }
          const _bind$10 = [_tmp$2, _tmp$3, _tmp$4, _tmp$5, { _0: "machineOwnerUserId", _1: new _M0DTPC14json4Json6String(_p$3) }, { _0: "machineId", _1: new _M0DTPC14json4Json6String(machine_id) }, { _0: "hostId", _1: new _M0DTPC14json4Json6String(host_id) }];
          const target = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 7), undefined);
          const _bind$11 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(meta, "executionKey");
          if (_bind$11 === undefined) {
          } else {
            const _Some = _bind$11;
            const _ek = _Some;
            _M0MPB3Map3setGsRPC14json4JsonE(target, "executionKey", new _M0DTPC14json4Json6String(_ek));
          }
          _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(target));
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models22serialize__space__json(row_json, members_json, agent_creation_policy, automation_creation_policy, has_pending_count, pending_count) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(members_json);
  let members_arr;
  if (_bind$2 === undefined) {
    members_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind$2;
    members_arr = _Some;
  }
  const out_members = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < members_arr.len) {
      if (i < 0 || i >= members_arr.len) {
        $panic();
      }
      const _bind$3 = members_arr.buf[i];
      if (_bind$3.$tag === 6) {
        const _Object = _bind$3;
        const _m = _Object._0;
        const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "user_id");
        let _p;
        if (_bind$4 === undefined) {
          _p = "";
        } else {
          const _Some = _bind$4;
          _p = _Some;
        }
        const _tmp$2 = { _0: "userId", _1: new _M0DTPC14json4Json6String(_p) };
        const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "role");
        let _p$2;
        if (_bind$5 === undefined) {
          _p$2 = "";
        } else {
          const _Some = _bind$5;
          _p$2 = _Some;
        }
        const _tmp$3 = { _0: "role", _1: new _M0DTPC14json4Json6String(_p$2) };
        const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "joined_at");
        let _p$3;
        if (_bind$6 === undefined) {
          _p$3 = "";
        } else {
          const _Some = _bind$6;
          _p$3 = _Some;
        }
        const _bind$7 = [_tmp$2, _tmp$3, { _0: "joinedAt", _1: new _M0DTPC14json4Json6String(_p$3) }];
        const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 3), undefined);
        const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "email");
        if (_bind$8 === undefined) {
        } else {
          const _Some = _bind$8;
          const _s = _Some;
          if (_s.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(entry, "email", new _M0DTPC14json4Json6String(_s));
          }
        }
        let name_val;
        _L: {
          _L$2: {
            const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "profile_name");
            if (_bind$9 === undefined) {
              break _L$2;
            } else {
              const _Some = _bind$9;
              const _s = _Some;
              if (_s.length > 0) {
                name_val = _s;
              } else {
                break _L$2;
              }
            }
            break _L;
          }
          _L$3: {
            _L$4: {
              const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "display_name");
              if (_bind$9 === undefined) {
                break _L$4;
              } else {
                const _Some = _bind$9;
                const _s = _Some;
                if (_s.length > 0) {
                  name_val = _s;
                } else {
                  break _L$4;
                }
              }
              break _L$3;
            }
            name_val = undefined;
          }
        }
        if (name_val === undefined) {
        } else {
          const _Some = name_val;
          const _n = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "name", new _M0DTPC14json4Json6String(_n));
        }
        const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "profile_avatar_url");
        if (_bind$9 === undefined) {
        } else {
          const _Some = _bind$9;
          const _s = _Some;
          if (_s.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(entry, "avatarUrl", new _M0DTPC14json4Json6String(_s));
          }
        }
        const _bind$10 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "profile_handle");
        if (_bind$10 === undefined) {
        } else {
          const _Some = _bind$10;
          const _s = _Some;
          if (_s.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(entry, "handle", new _M0DTPC14json4Json6String(_s));
          }
        }
        const _bind$11 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "profile_bio");
        if (_bind$11 === undefined) {
        } else {
          const _Some = _bind$11;
          const _s = _Some;
          if (_s.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(entry, "bio", new _M0DTPC14json4Json6String(_s));
          }
        }
        const _bind$12 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "profile_time_zone");
        if (_bind$12 === undefined) {
        } else {
          const _Some = _bind$12;
          const _s = _Some;
          if (_s.length > 0) {
            _M0MPB3Map3setGsRPC14json4JsonE(entry, "timeZone", new _M0DTPC14json4Json6String(_s));
          }
        }
        const _bind$13 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(_m, "profile_version");
        if (_bind$13.$tag === 1) {
          const _Some = _bind$13;
          const _n = _Some._0;
          if (_n - _n === 0) {
            const _p$4 = undefined;
            _M0MPB3Map3setGsRPC14json4JsonE(entry, "profileVersion", new _M0DTPC14json4Json6Number(_n, _p$4));
          }
        }
        _M0MPC15array5Array4pushGlE(out_members, new _M0DTPC14json4Json6Object(entry));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _p = _M0IPC16option6OptionPB2Eq5equalGsE(agent_creation_policy, _M0FP37xmatrix7db__mbt15control__models22serialize__space__jsonN6constrS3462) ? "admins" : "members";
  const _tmp$2 = { _0: "agentCreation", _1: new _M0DTPC14json4Json6String(_p) };
  const _p$2 = _M0IPC16option6OptionPB2Eq5equalGsE(automation_creation_policy, _M0FP37xmatrix7db__mbt15control__models22serialize__space__jsonN6constrS3463) ? "admins" : "members";
  const _bind$3 = [_tmp$2, { _0: "automationCreation", _1: new _M0DTPC14json4Json6String(_p$2) }];
  const perms = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 2), undefined);
  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "space_id");
  let _p$3;
  if (_bind$4 === undefined) {
    _p$3 = "";
  } else {
    const _Some = _bind$4;
    _p$3 = _Some;
  }
  const _tmp$3 = { _0: "id", _1: new _M0DTPC14json4Json6String(_p$3) };
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "owner_user_id");
  let _p$4;
  if (_bind$5 === undefined) {
    _p$4 = "";
  } else {
    const _Some = _bind$5;
    _p$4 = _Some;
  }
  const _tmp$4 = { _0: "ownerId", _1: new _M0DTPC14json4Json6String(_p$4) };
  const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "name");
  let _p$5;
  if (_bind$6 === undefined) {
    _p$5 = "";
  } else {
    const _Some = _bind$6;
    _p$5 = _Some;
  }
  const _tmp$5 = { _0: "name", _1: new _M0DTPC14json4Json6String(_p$5) };
  const _tmp$6 = { _0: "members", _1: new _M0DTPC14json4Json5Array(out_members) };
  const _tmp$7 = { _0: "memberPermissions", _1: new _M0DTPC14json4Json6Object(perms) };
  const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "created_at");
  let _p$6;
  if (_bind$7 === undefined) {
    _p$6 = "";
  } else {
    const _Some = _bind$7;
    _p$6 = _Some;
  }
  const _tmp$8 = { _0: "createdAt", _1: new _M0DTPC14json4Json6String(_p$6) };
  const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "updated_at");
  let _p$7;
  if (_bind$8 === undefined) {
    _p$7 = "";
  } else {
    const _Some = _bind$8;
    _p$7 = _Some;
  }
  const _bind$9 = [_tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, { _0: "updatedAt", _1: new _M0DTPC14json4Json6String(_p$7) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 7), undefined);
  if (has_pending_count) {
    const _p$8 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "pendingJoinRequestCount", new _M0DTPC14json4Json6Number(pending_count, _p$8));
  }
  const _bind$10 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(row, "metadata_json");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _meta = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", new _M0DTPC14json4Json6Object(_meta));
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models40partition__channel__public__routes__jsonN13to__json__mapS3536(src) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(src);
  while (true) {
    const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$2 === undefined) {
      break;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(m, _k, new _M0DTPC14json4Json5Array(_v));
      continue;
    }
  }
  return new _M0DTPC14json4Json6Object(m);
}
function _M0FP37xmatrix7db__mbt15control__models40partition__channel__public__routes__json(rows_json) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(rows_json);
  let rows;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    rows = _Some;
  }
  const _bind$2 = [];
  const targets_by_space = _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const unpublished_by_space = _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(_bind$3, 0, 0), undefined);
  const _bind$4 = [];
  const published_by_space = _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(_bind$4, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.len) {
      if (i < 0 || i >= rows.len) {
        $panic();
      }
      const _bind$5 = rows.buf[i];
      if (_bind$5.$tag === 6) {
        const _Object = _bind$5;
        const _row = _Object._0;
        const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "space_id");
        let space_id;
        if (_bind$6 === undefined) {
          space_id = "";
        } else {
          const _Some = _bind$6;
          space_id = _Some;
        }
        const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "channel_id");
        let channel_id;
        if (_bind$7 === undefined) {
          channel_id = "";
        } else {
          const _Some = _bind$7;
          channel_id = _Some;
        }
        const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "mode");
        let mode;
        if (_bind$8 === undefined) {
          mode = "";
        } else {
          const _Some = _bind$8;
          mode = _Some;
        }
        const public_id = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "public_id");
        const published_at = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "published_at");
        const _bind$9 = _M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(targets_by_space, space_id);
        let target_list;
        if (_bind$9 === undefined) {
          const l = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(targets_by_space, space_id, l);
          target_list = l;
        } else {
          const _Some = _bind$9;
          target_list = _Some;
        }
        const _tmp$2 = { _0: "targetId", _1: new _M0DTPC14json4Json6String(channel_id) };
        let _tmp$3;
        if (public_id === undefined) {
          _tmp$3 = _M0DTPC14json4Json4Null__;
        } else {
          const _Some = public_id;
          const _p = _Some;
          _tmp$3 = new _M0DTPC14json4Json6String(_p);
        }
        const _bind$10 = [_tmp$2, { _0: "publicId", _1: _tmp$3 }];
        const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 2), undefined);
        _M0MPC15array5Array4pushGlE(target_list, new _M0DTPC14json4Json6Object(_p));
        let _tmp$4;
        const _p$2 = "open";
        if (!(mode === _p$2)) {
          _tmp$4 = true;
        } else {
          _tmp$4 = _M0IPC16option6OptionPB2Eq5equalGsE(published_at, undefined);
        }
        if (_tmp$4) {
          const _bind$11 = _M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(unpublished_by_space, space_id);
          let unpub;
          if (_bind$11 === undefined) {
            const l = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(unpublished_by_space, space_id, l);
            unpub = l;
          } else {
            const _Some = _bind$11;
            unpub = _Some;
          }
          _M0MPC15array5Array4pushGlE(unpub, new _M0DTPC14json4Json6String(channel_id));
        } else {
          if (public_id === undefined) {
          } else {
            const _Some = public_id;
            const _pid = _Some;
            if (published_at === undefined) {
            } else {
              const _Some$2 = published_at;
              const _pat = _Some$2;
              if (_pid.length > 0) {
                const _bind$11 = _M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(published_by_space, space_id);
                let pub_list;
                if (_bind$11 === undefined) {
                  const l = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
                  _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(published_by_space, space_id, l);
                  pub_list = l;
                } else {
                  const _Some$3 = _bind$11;
                  pub_list = _Some$3;
                }
                let updated_at;
                _L: {
                  _L$2: {
                    const _bind$12 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "updated_at");
                    if (_bind$12 === undefined) {
                      break _L$2;
                    } else {
                      const _Some$3 = _bind$12;
                      const _u = _Some$3;
                      if (_u.length > 0) {
                        updated_at = _u;
                      } else {
                        break _L$2;
                      }
                    }
                    break _L;
                  }
                  updated_at = _pat;
                }
                const _p$3 = "channel";
                const _tmp$5 = { _0: "kind", _1: new _M0DTPC14json4Json6String(_p$3) };
                const _tmp$6 = { _0: "targetId", _1: new _M0DTPC14json4Json6String(channel_id) };
                const _tmp$7 = { _0: "publicId", _1: new _M0DTPC14json4Json6String(_pid) };
                const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(_row, "canonical_segment");
                let _tmp$8;
                if (_bind$12 === undefined) {
                  _tmp$8 = _M0DTPC14json4Json4Null__;
                } else {
                  const _Some$3 = _bind$12;
                  _tmp$8 = _Some$3;
                }
                const _bind$13 = [_tmp$5, _tmp$6, _tmp$7, { _0: "canonicalSegment", _1: _tmp$8 }, { _0: "publishedAt", _1: new _M0DTPC14json4Json6String(_pat) }, { _0: "contentUpdatedAt", _1: new _M0DTPC14json4Json6String(updated_at) }];
                const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 6), undefined);
                _M0MPC15array5Array4pushGlE(pub_list, new _M0DTPC14json4Json6Object(entry));
              }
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
  const _bind$5 = [{ _0: "targetsBySpace", _1: _M0FP37xmatrix7db__mbt15control__models40partition__channel__public__routes__jsonN13to__json__mapS3536(targets_by_space) }, { _0: "unpublishedBySpace", _1: _M0FP37xmatrix7db__mbt15control__models40partition__channel__public__routes__jsonN13to__json__mapS3536(unpublished_by_space) }, { _0: "publishedBySpace", _1: _M0FP37xmatrix7db__mbt15control__models40partition__channel__public__routes__jsonN13to__json__mapS3536(published_by_space) }];
  const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 3), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(_p), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models41extract__deleted__channel__versions__json(deleted_ids, projection_mutations_json, fallback_version) {
  const _bind = [];
  const versions = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(projection_mutations_json);
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _arr = _Some;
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
          const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_m, "entityId");
          const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(_m, "entityVersion");
          if (_bind$4 === undefined) {
          } else {
            const _Some$2 = _bind$4;
            const _eid = _Some$2;
            if (_bind$5.$tag === 1) {
              const _Some$3 = _bind$5;
              const _ver = _Some$3._0;
              if (_M0FP37xmatrix7db__mbt15control__models13is__safe__int(_ver)) {
                _M0MPB3Map3setGsdE(versions, _eid, _ver);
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
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < deleted_ids.length) {
      const id = i >>> 0 < deleted_ids.length ? deleted_ids[i] : $oob();
      const _bind$3 = _M0MPB3Map3getGsdE(versions, id);
      let ver;
      if (_bind$3.$tag === 1) {
        const _Some = _bind$3;
        ver = _Some._0;
      } else {
        ver = fallback_version;
      }
      const _tmp$2 = { _0: "channelId", _1: new _M0DTPC14json4Json6String(id) };
      const _p = undefined;
      const _bind$4 = [_tmp$2, { _0: "entityVersion", _1: new _M0DTPC14json4Json6Number(ver, _p) }];
      const _p$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 2), undefined);
      _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(_p$2));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models24serialize__channel__json(identity_json, metadata_json, created_by_json, mode, visibility_scope_id, history_head_sequence, content_revision, visible_human_ids, member_presence_json, created_at_iso, updated_at_iso) {
  if (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(content_revision) || content_revision < 0) {
    return _M0FP37xmatrix7db__mbt15control__models24serialize__channel__jsonN6recordS3631;
  }
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(identity_json);
  let out;
  if (_bind === undefined) {
    const _bind$2 = [];
    out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  } else {
    const _Some = _bind;
    out = _Some;
  }
  const _p = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageCount", new _M0DTPC14json4Json6Number(history_head_sequence, _p));
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "historyHeadSequence", new _M0DTPC14json4Json6Number(history_head_sequence, _p$2));
  const _p$3 = undefined;
  const _tmp = { _0: "protocolVersion", _1: new _M0DTPC14json4Json6Number(1, _p$3) };
  const _p$4 = undefined;
  const _bind$2 = [_tmp, { _0: "contentRevision", _1: new _M0DTPC14json4Json6Number(content_revision, _p$4) }];
  const _p$5 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "contentAuthority", new _M0DTPC14json4Json6Object(_p$5));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "projectionCacheScopeId", new _M0DTPC14json4Json6String(visibility_scope_id));
  if (metadata_json === undefined) {
  } else {
    const _Some = metadata_json;
    const _raw = _Some;
    const _bind$3 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(_raw);
    if (_bind$3 === undefined) {
    } else {
      const _Some$2 = _bind$3;
      const _m = _Some$2;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", new _M0DTPC14json4Json6Object(_m));
    }
  }
  if (mode === "closed") {
    const prefixed = new _M0TPB5ArrayGsE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < visible_human_ids.length) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$6 = "user:";
        _string_builder.val = `${_string_builder.val}${_p$6}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < visible_human_ids.length ? visible_human_ids[i] : $oob());
        _M0MPC15array5Array4pushGlE(prefixed, _string_builder.val);
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const sorted = _M0FP37xmatrix7db__mbt15control__models18sort__strings__lex(prefixed);
    const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < sorted.len) {
        if (i < 0 || i >= sorted.len) {
          $panic();
        }
        const _p$6 = sorted.buf[i];
        _M0MPC15array5Array4pushGlE(arr, new _M0DTPC14json4Json6String(_p$6));
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "visibleHumanMemberIds", new _M0DTPC14json4Json5Array(arr));
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(member_presence_json);
  let presence;
  if (_bind$3 === undefined) {
    const _bind$4 = [];
    presence = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  } else {
    const _Some = _bind$3;
    presence = _Some;
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "memberPresence", new _M0DTPC14json4Json6Object(presence));
  const _bind$4 = [];
  const _p$6 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "memberReadSequences", new _M0DTPC14json4Json6Object(_p$6));
  if (created_by_json === undefined) {
  } else {
    const _Some = created_by_json;
    const _raw = _Some;
    const _bind$5 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(_raw);
    if (_bind$5 === undefined) {
    } else {
      const _Some$2 = _bind$5;
      const _cb = _Some$2;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "createdBy", new _M0DTPC14json4Json6Object(_cb));
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", new _M0DTPC14json4Json6String(created_at_iso));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", new _M0DTPC14json4Json6String(updated_at_iso));
  return new _M0TP37xmatrix7db__mbt15control__models22SerializeChannelResult(true, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined), undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checksN6err__dS3671(code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models27CreateChannelChecksDecision(false, "", code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checks(has_check, has_space, channel_exists, role, requested_metadata_json, principal_id) {
  if (!has_check) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checksN6err__dS3671("forbidden", 403, "only a Space member may create a channel");
  }
  if (!has_space) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checksN6err__dS3671("space_not_found", 404, "Space not found");
  }
  if (channel_exists) {
    return _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checksN6err__dS3671("channel_exists", 409, "channel id already exists");
  }
  let meta;
  if (requested_metadata_json === undefined) {
    const _bind = [];
    meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  } else {
    const _Some = requested_metadata_json;
    const _raw = _Some;
    const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(_raw);
    if (_bind === undefined) {
      const _bind$2 = [];
      meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    } else {
      const _Some$2 = _bind;
      meta = _Some$2;
    }
  }
  _M0MPB3Map6removeGsRPC14json4JsonE(meta, "intakeOf");
  _M0MPB3Map3setGsRPC14json4JsonE(meta, "xmatrixCreatedByUserId", new _M0DTPC14json4Json6String(principal_id));
  if (_M0IPC16option6OptionPB2Eq5equalGsE(role, _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checksN6constrS3672)) {
    _M0MPB3Map3setGsRPC14json4JsonE(meta, "intakeOf", new _M0DTPC14json4Json6String(principal_id));
  }
  return new _M0TP37xmatrix7db__mbt15control__models27CreateChannelChecksDecision(true, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(meta), false, 0, undefined), undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models36decide__cross__space__transfer__gate(has_proposal, proposal_status, proposal_channel_id, proposal_space_id, proposal_target_space_id, has_outbound, has_inbound, channel_id, root_space_id, target_space_id, actor_is_snapshot_admin, has_move_tree, move_tree_len) {
  if (!has_proposal || (_M0IP016_24default__implPB2Eq10not__equalGOsE(proposal_status, _M0FP37xmatrix7db__mbt15control__models36decide__cross__space__transfer__gateN6constrS3689) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(proposal_channel_id, channel_id) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(proposal_space_id, root_space_id) || (_M0IP016_24default__implPB2Eq10not__equalGOsE(proposal_target_space_id, target_space_id) || (!has_outbound || !has_inbound)))))) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("transfer_confirmation_required", 403, "Both human confirmations are required", _M0DTPC16option6OptionGOsE4None__);
  }
  if (!actor_is_snapshot_admin) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("transfer_admin_required", 403, "Current Space admin required", _M0DTPC16option6OptionGOsE4None__);
  }
  if (has_move_tree && (move_tree_len === 0 || move_tree_len > 10000)) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_command", 400, "cross-Space Channel move requires a bounded exact tree snapshot", _M0DTPC16option6OptionGOsE4None__);
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models35project__join__requests__page__json(rows_json, space_id, limit) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(rows_json);
  let rows;
  if (_bind === undefined) {
    rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    rows = _Some;
  }
  const pending = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.len) {
      if (i < 0 || i >= rows.len) {
        $panic();
      }
      const _bind$2 = rows.buf[i];
      if (_bind$2.$tag === 6) {
        const _Object = _bind$2;
        const _r = _Object._0;
        if (_M0FP37xmatrix7db__mbt15control__models20json__has__non__null(_r, "join_request_id")) {
          _M0MPC15array5Array4pushGlE(pending, _r);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const take = pending.len < limit ? pending.len : limit;
  const items = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let last_id = "";
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < take) {
      if (i < 0 || i >= pending.len) {
        $panic();
      }
      const r = pending.buf[i];
      const _bind$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(r, "join_request_id");
      let jid;
      if (_bind$2 === undefined) {
        jid = "";
      } else {
        const _Some = _bind$2;
        jid = _Some;
      }
      last_id = jid;
      const _tmp$3 = { _0: "id", _1: new _M0DTPC14json4Json6String(jid) };
      const _tmp$4 = { _0: "spaceId", _1: new _M0DTPC14json4Json6String(space_id) };
      const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(r, "user_id");
      let _p;
      if (_bind$3 === undefined) {
        _p = "";
      } else {
        const _Some = _bind$3;
        _p = _Some;
      }
      const _tmp$5 = { _0: "userId", _1: new _M0DTPC14json4Json6String(_p) };
      const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(r, "role");
      let _p$2;
      if (_bind$4 === undefined) {
        _p$2 = "";
      } else {
        const _Some = _bind$4;
        _p$2 = _Some;
      }
      const _tmp$6 = { _0: "role", _1: new _M0DTPC14json4Json6String(_p$2) };
      const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(r, "requested_at");
      let _p$3;
      if (_bind$5 === undefined) {
        _p$3 = "";
      } else {
        const _Some = _bind$5;
        _p$3 = _Some;
      }
      const _bind$6 = [_tmp$3, _tmp$4, _tmp$5, _tmp$6, { _0: "requestedAt", _1: new _M0DTPC14json4Json6String(_p$3) }];
      const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 5), undefined);
      const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(r, "email");
      if (_bind$7 === undefined) {
      } else {
        const _Some = _bind$7;
        const _s = _Some;
        if (_s.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "email", new _M0DTPC14json4Json6String(_s));
        }
      }
      const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(r, "display_name");
      if (_bind$8 === undefined) {
      } else {
        const _Some = _bind$8;
        const _s = _Some;
        if (_s.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "name", new _M0DTPC14json4Json6String(_s));
        }
      }
      const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(r, "avatar_url");
      if (_bind$9 === undefined) {
      } else {
        const _Some = _bind$9;
        const _s = _Some;
        if (_s.length > 0) {
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "avatarUrl", new _M0DTPC14json4Json6String(_s));
        }
      }
      _M0MPC15array5Array4pushGlE(items, new _M0DTPC14json4Json6Object(entry));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3;
  if (pending.len > limit) {
    const _p = last_id;
    _tmp$3 = new _M0DTPC14json4Json6String(_p);
  } else {
    _tmp$3 = _M0DTPC14json4Json4Null__;
  }
  const _bind$2 = [{ _0: "cursor", _1: _tmp$3 }, { _0: "joinRequests", _1: new _M0DTPC14json4Json5Array(items) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 2), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(m, key) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models14json__get__str(m, key);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    const t = _M0FP37xmatrix7db__mbt15control__models8trim__js(_s);
    return t.length > 0 ? t : undefined;
  }
}
function _M0FP37xmatrix7db__mbt15control__models27project__space__flows__json(rows_json, include_null_summary) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(rows_json);
  let rows;
  if (_bind === undefined) {
    rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    rows = _Some;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.len) {
      if (i < 0 || i >= rows.len) {
        $panic();
      }
      const _bind$2 = rows.buf[i];
      if (_bind$2.$tag === 6) {
        const _Object = _bind$2;
        const _r = _Object._0;
        const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(_r, "metadata_json");
        let summary;
        if (_bind$3 === undefined) {
          summary = undefined;
        } else {
          const _Some = _bind$3;
          const _m = _Some;
          summary = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(_m, "summary");
        }
        const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_r, "channel_id");
        let _p;
        if (_bind$4 === undefined) {
          _p = "";
        } else {
          const _Some = _bind$4;
          _p = _Some;
        }
        const _tmp$2 = { _0: "channelId", _1: new _M0DTPC14json4Json6String(_p) };
        const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_r, "name");
        let _p$2;
        if (_bind$5 === undefined) {
          _p$2 = "";
        } else {
          const _Some = _bind$5;
          _p$2 = _Some;
        }
        const _tmp$3 = { _0: "name", _1: new _M0DTPC14json4Json6String(_p$2) };
        const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_r, "updated_at");
        let _p$3;
        if (_bind$6 === undefined) {
          _p$3 = "";
        } else {
          const _Some = _bind$6;
          _p$3 = _Some;
        }
        const _bind$7 = [_tmp$2, _tmp$3, { _0: "updatedAt", _1: new _M0DTPC14json4Json6String(_p$3) }];
        const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 3), undefined);
        if (summary === undefined) {
          if (include_null_summary) {
            _M0MPB3Map3setGsRPC14json4JsonE(item, "summary", _M0DTPC14json4Json4Null__);
          }
        } else {
          const _Some = summary;
          const _s = _Some;
          _M0MPB3Map3setGsRPC14json4JsonE(item, "summary", new _M0DTPC14json4Json6String(_s));
        }
        _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(item));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models26utf8__prefix__upper__bound(prefix) {
  const len = prefix.length;
  const offsets = new _M0TPB5ArrayGiE([], 0);
  const cps = new _M0TPB5ArrayGiE([], 0);
  let i = 0;
  while (true) {
    if (i < len) {
      _M0MPC15array5Array4pushGiE(offsets, i);
      const _tmp = i;
      const c = _tmp >>> 0 < prefix.length ? prefix.charCodeAt(_tmp) : $oob();
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$2 = i + 1 | 0;
        const next = _tmp$2 >>> 0 < prefix.length ? prefix.charCodeAt(_tmp$2) : $oob();
        if (next >= 56320 && next <= 57343) {
          _M0MPC15array5Array4pushGiE(cps, (65536 + (c - 55296 << 10) | 0) + (next - 56320 | 0) | 0);
          i = i + 2 | 0;
          continue;
        }
      }
      _M0MPC15array5Array4pushGiE(cps, c);
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let idx = cps.len - 1 | 0;
  while (true) {
    if (idx >= 0) {
      const _bind = idx;
      if (_bind < 0 || _bind >= cps.len) {
        $panic();
      }
      const cp = cps.buf[_bind];
      if (cp < 1114111) {
        const next_cp = cp === 55295 ? 57344 : cp + 1 | 0;
        const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len + 2 | 0);
        const _bind$2 = idx;
        if (_bind$2 < 0 || _bind$2 >= offsets.len) {
          $panic();
        }
        const _p = _M0FP37xmatrix7db__mbt15control__models10slice__str(prefix, 0, offsets.buf[_bind$2]);
        buf.val = `${buf.val}${_p}`;
        _M0IPB13StringBuilderPB6Logger11write__char(buf, next_cp);
        return buf.val;
      }
      idx = idx - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt15control__models21is__ascii__hex__lower(c) {
  return c >= 48 && c <= 57 || c >= 97 && c <= 102;
}
function _M0FP37xmatrix7db__mbt15control__models18is__hex__lower__64(s) {
  if (s.length !== 64) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 64) {
      if (!_M0FP37xmatrix7db__mbt15control__models21is__ascii__hex__lower(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt15control__models21is__full__sha256__hex(value) {
  return _M0FP37xmatrix7db__mbt15control__models18is__hex__lower__64(value);
}
function _M0FP37xmatrix7db__mbt15control__models17str__starts__with(s, prefix) {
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
function _M0FP37xmatrix7db__mbt15control__models30is__host__derived__machine__id(machine_id) {
  return _M0FP37xmatrix7db__mbt15control__models17str__starts__with(machine_id, "machine:") && _M0FP37xmatrix7db__mbt15control__models18is__hex__lower__64(_M0FP37xmatrix7db__mbt15control__models10slice__str(machine_id, 8, machine_id.length));
}
function _M0FP37xmatrix7db__mbt15control__models19is__ascii__hex__any(c) {
  return _M0FP37xmatrix7db__mbt15control__models21is__ascii__hex__lower(c) || c >= 65 && c <= 70;
}
function _M0FP37xmatrix7db__mbt15control__models12is__uuid__36(s) {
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
        if (!_M0FP37xmatrix7db__mbt15control__models19is__ascii__hex__any(c)) {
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
function _M0FP37xmatrix7db__mbt15control__models23is__minted__machine__id(machine_id) {
  return _M0FP37xmatrix7db__mbt15control__models17str__starts__with(machine_id, "machine:") && _M0FP37xmatrix7db__mbt15control__models12is__uuid__36(_M0FP37xmatrix7db__mbt15control__models10slice__str(machine_id, 8, machine_id.length));
}
function _M0FP37xmatrix7db__mbt15control__models25classify__machine__action(action, machine_id) {
  let valid;
  switch (action) {
    case "enroll": {
      valid = true;
      break;
    }
    case "connect": {
      valid = true;
      break;
    }
    case "report": {
      valid = true;
      break;
    }
    case "unregister": {
      valid = true;
      break;
    }
    case "issue": {
      valid = true;
      break;
    }
    case "issue_batch": {
      valid = true;
      break;
    }
    case "claim": {
      valid = true;
      break;
    }
    case "renew": {
      valid = true;
      break;
    }
    case "complete": {
      valid = true;
      break;
    }
    case "retry": {
      valid = true;
      break;
    }
    case "failed-deliver": {
      valid = true;
      break;
    }
    case "confirm-online": {
      valid = true;
      break;
    }
    case "migration_preflight": {
      valid = true;
      break;
    }
    case "migration_fence": {
      valid = true;
      break;
    }
    case "recover_connect": {
      valid = true;
      break;
    }
    case "activation_begin": {
      valid = true;
      break;
    }
    case "activation_prepare": {
      valid = true;
      break;
    }
    case "activation_advance": {
      valid = true;
      break;
    }
    default: {
      valid = false;
    }
  }
  const is_conn = action === "enroll" || (action === "connect" || action === "recover_connect");
  let is_activation;
  switch (action) {
    case "migration_preflight": {
      is_activation = true;
      break;
    }
    case "migration_fence": {
      is_activation = true;
      break;
    }
    case "recover_connect": {
      is_activation = true;
      break;
    }
    case "activation_begin": {
      is_activation = true;
      break;
    }
    case "activation_prepare": {
      is_activation = true;
      break;
    }
    case "activation_advance": {
      is_activation = true;
      break;
    }
    default: {
      is_activation = false;
    }
  }
  let requires_epoch;
  switch (action) {
    case "enroll": {
      requires_epoch = false;
      break;
    }
    case "connect": {
      requires_epoch = false;
      break;
    }
    case "issue": {
      requires_epoch = false;
      break;
    }
    case "issue_batch": {
      requires_epoch = false;
      break;
    }
    case "failed-deliver": {
      requires_epoch = false;
      break;
    }
    case "recover_connect": {
      requires_epoch = false;
      break;
    }
    case "migration_preflight": {
      requires_epoch = false;
      break;
    }
    case "migration_fence": {
      requires_epoch = false;
      break;
    }
    default: {
      requires_epoch = valid;
    }
  }
  let requires_registered_connect;
  switch (action) {
    case "report": {
      requires_registered_connect = true;
      break;
    }
    case "claim": {
      requires_registered_connect = true;
      break;
    }
    case "renew": {
      requires_registered_connect = true;
      break;
    }
    case "complete": {
      requires_registered_connect = true;
      break;
    }
    case "retry": {
      requires_registered_connect = true;
      break;
    }
    case "unregister": {
      requires_registered_connect = true;
      break;
    }
    case "confirm-online": {
      requires_registered_connect = true;
      break;
    }
    default: {
      requires_registered_connect = false;
    }
  }
  const is_host_derived = _M0FP37xmatrix7db__mbt15control__models30is__host__derived__machine__id(machine_id);
  const is_minted_upgrade_required = _M0FP37xmatrix7db__mbt15control__models23is__minted__machine__id(machine_id) && is_conn;
  return new _M0TP37xmatrix7db__mbt15control__models18MachineActionFlags(valid, is_conn, is_conn, is_conn, is_activation, requires_epoch, requires_registered_connect, is_activation, is_host_derived, is_minted_upgrade_required);
}
function _M0FP37xmatrix7db__mbt15control__models33is__valid__machine__command__type(command_type) {
  switch (command_type) {
    case "spawn": {
      return true;
    }
    case "stop": {
      return true;
    }
    case "cleanup": {
      return true;
    }
    case "request_resolve": {
      return true;
    }
    case "recover_reply": {
      return true;
    }
    case "quota_probe": {
      return true;
    }
    case "harness_action": {
      return true;
    }
    case "worktree_action": {
      return true;
    }
    case "text_task": {
      return true;
    }
    case "sleep": {
      return true;
    }
    case "log_excerpt": {
      return true;
    }
    case "codex_voice": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models28machine__result__event__type(command_type) {
  switch (command_type) {
    case "spawn": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3817;
    }
    case "stop": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3818;
    }
    case "recover_reply": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3819;
    }
    case "quota_probe": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3820;
    }
    case "harness_action": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3821;
    }
    case "worktree_action": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3822;
    }
    case "text_task": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3823;
    }
    case "sleep": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3824;
    }
    case "log_excerpt": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3825;
    }
    case "codex_voice": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3826;
    }
    case "cleanup": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3827;
    }
    case "request_resolve": {
      return _M0FP37xmatrix7db__mbt15control__models28machine__result__event__typeN6constrS3828;
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models28validate__machine__principal(action, owner_user_id, machine_id, principal_kind, principal_id, principal_owner_user_id, principal_machine_id, principal_host_id) {
  let kind;
  if (principal_kind === undefined) {
    kind = "";
  } else {
    const _Some = principal_kind;
    kind = _Some;
  }
  let pid;
  if (principal_id === undefined) {
    pid = "";
  } else {
    const _Some = principal_id;
    pid = _Some;
  }
  if (action === "issue" || (action === "issue_batch" || (action === "enroll" || action === "failed-deliver"))) {
    let _tmp;
    const _p = "user";
    if (!(kind === _p)) {
      _tmp = true;
    } else {
      _tmp = !(pid === owner_user_id);
    }
    if (_tmp) {
      return _M0FP37xmatrix7db__mbt15control__models9gate__err("forbidden", 403, "Machine command requires the exact Human owner", _M0DTPC16option6OptionGOsE4None__);
    }
    return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
  }
  let p_owner;
  if (principal_owner_user_id === undefined) {
    p_owner = "";
  } else {
    const _Some = principal_owner_user_id;
    p_owner = _Some;
  }
  let p_machine;
  if (principal_machine_id === undefined) {
    p_machine = "";
  } else {
    const _Some = principal_machine_id;
    p_machine = _Some;
  }
  let p_host;
  if (principal_host_id === undefined) {
    p_host = "undefined";
  } else {
    const _Some = principal_host_id;
    p_host = _Some;
  }
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "machine-daemon:";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, owner_user_id);
  const _p$2 = ":";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, machine_id);
  const base_id = _string_builder.val;
  const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, base_id);
  const _p$3 = ":";
  _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, p_host);
  const hosted_id = _string_builder$2.val;
  let _tmp;
  const _p$4 = "machine";
  if (!(kind === _p$4)) {
    _tmp = true;
  } else {
    _tmp = !(p_owner === owner_user_id) || (!(p_machine === machine_id) || !(pid === base_id) && !(pid === hosted_id));
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("forbidden", 403, "Machine command requires the exact Machine principal", _M0DTPC16option6OptionGOsE4None__);
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models30should__store__machine__replay(replayable_is_false, action, event_type, snapshot_complete_is_true) {
  if (!replayable_is_false) {
    return true;
  }
  if (action === "confirm-online") {
    return false;
  }
  if (event_type === undefined) {
    return true;
  } else {
    const _Some = event_type;
    const _x = _Some;
    if (_x === "machine_run_snapshot") {
      return !(action === "report" && !snapshot_complete_is_true);
    } else {
      return true;
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models35default__machine__inline__lease__ms(capabilities) {
  return _M0FP37xmatrix7db__mbt15control__models20fixed__contains__str(capabilities, "machine_spawn_inline_auth_v1") ? 60000 : _M0FP37xmatrix7db__mbt15control__models20fixed__contains__str(capabilities, "machine_command_admission_ack_v1") ? 10000 : 30000;
}
function _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__target(action, has_inline_claim, has_requested_epoch, requested_epoch, has_requested_lease_ms, requested_lease_ms, has_current, current_status, current_epoch, capabilities) {
  let _tmp;
  const _p = "issue_batch";
  if (!(action === _p)) {
    _tmp = true;
  } else {
    _tmp = !has_inline_claim || !has_current;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__targetN6recordS3859;
  }
  _L: {
    _L$2: {
      if (current_status === undefined) {
        break _L$2;
      } else {
        const _Some = current_status;
        const _x = _Some;
        if (_x === "online") {
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__targetN6recordS3860;
  }
  const target_epoch = has_requested_epoch ? requested_epoch : current_epoch;
  if (!_M0FP37xmatrix7db__mbt15control__models13is__safe__int(target_epoch) || (target_epoch < 1 || target_epoch !== current_epoch)) {
    return _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__targetN6recordS3861;
  }
  const lease_ms = has_requested_lease_ms ? requested_lease_ms : _M0FP37xmatrix7db__mbt15control__models35default__machine__inline__lease__ms(capabilities);
  return new _M0TP37xmatrix7db__mbt15control__models19InlineLeaseDecision(true, target_epoch, lease_ms);
}
function _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guard(action, has_current, current_owner_id, current_machine_id, current_hostname, current_status, current_epoch, owner_user_id, machine_id, observed_host_id, host_derived, has_input_epoch, input_epoch, has_existing_enrollment, enrollment_daemon_id, enrollment_owner_id, enrollment_action, daemon_id, activation_phase) {
  let host_id = observed_host_id;
  if (has_current && host_id.length === 0) {
    let _tmp;
    if (current_hostname === undefined) {
      _tmp = "";
    } else {
      const _Some = current_hostname;
      _tmp = _Some;
    }
    host_id = _tmp;
  }
  if (has_current) {
    let c_owner;
    if (current_owner_id === undefined) {
      c_owner = "";
    } else {
      const _Some = current_owner_id;
      c_owner = _Some;
    }
    let c_machine;
    if (current_machine_id === undefined) {
      c_machine = "";
    } else {
      const _Some = current_machine_id;
      c_machine = _Some;
    }
    if (!(c_owner === owner_user_id) || !(c_machine === machine_id)) {
      return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("error", host_id, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3877, 409, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3878);
    }
    let c_host;
    if (current_hostname === undefined) {
      c_host = "";
    } else {
      const _Some = current_hostname;
      c_host = _Some;
    }
    let _tmp;
    if (host_derived) {
      const _p = host_id;
      _tmp = !(c_host === _p);
    } else {
      _tmp = false;
    }
    if (_tmp) {
      let _tmp$2;
      const _p = "enroll";
      if (!(action === _p)) {
        let _tmp$3;
        const _p$2 = "connect";
        if (!(action === _p$2)) {
          const _p$3 = "recover_connect";
          _tmp$3 = !(action === _p$3);
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        host_id = c_host;
      }
    }
  }
  if (action === "failed-deliver") {
    if (!has_current) {
      return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("return_undeliverable", host_id, undefined, 200, undefined);
    }
    if (has_input_epoch && current_epoch !== input_epoch) {
      return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("return_stale_failed_deliver", host_id, undefined, 200, undefined);
    }
    return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("commit_failed_deliver", host_id, undefined, 200, undefined);
  }
  if (has_existing_enrollment) {
    let e_daemon;
    if (enrollment_daemon_id === undefined) {
      e_daemon = "";
    } else {
      const _Some = enrollment_daemon_id;
      e_daemon = _Some;
    }
    let e_owner;
    if (enrollment_owner_id === undefined) {
      e_owner = "";
    } else {
      const _Some = enrollment_owner_id;
      e_owner = _Some;
    }
    let e_action;
    if (enrollment_action === undefined) {
      e_action = "";
    } else {
      const _Some = enrollment_action;
      e_action = _Some;
    }
    if (has_current && (e_daemon === daemon_id && (e_owner === owner_user_id && e_action === "enroll"))) {
      return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("return_recovered_enrollment", host_id, undefined, 200, undefined);
    }
    return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("error", host_id, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3879, 409, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3880);
  }
  const flags = _M0FP37xmatrix7db__mbt15control__models25classify__machine__action(action, machine_id);
  if (!has_current && flags.requires_registered_connect) {
    return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("error", host_id, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3881, 409, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3882);
  }
  if (!has_current && flags.requires_registered_activation) {
    return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("error", host_id, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3883, 409, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3884);
  }
  if (has_current && action === "connect") {
    if (activation_phase === undefined) {
    } else {
      const _Some = activation_phase;
      const _p = _Some;
      let _tmp;
      const _p$2 = "stable_granted";
      if (!(_p === _p$2)) {
        const _p$3 = "aborted";
        _tmp = !(_p === _p$3);
      } else {
        _tmp = false;
      }
      if (_tmp) {
        return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("error", host_id, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3885, 409, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3886);
      }
    }
  }
  let _tmp;
  if (has_current) {
    let _tmp$2;
    if (has_input_epoch) {
      let _tmp$3;
      const _p = "activation_prepare";
      if (!(action === _p)) {
        let _tmp$4;
        const _p$2 = "activation_advance";
        if (!(action === _p$2)) {
          _tmp$4 = current_epoch !== input_epoch;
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
    return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("error", host_id, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3887, 409, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guardN6constrS3888);
  }
  if (action === "confirm-online") {
    if (current_status === undefined) {
    } else {
      const _Some = current_status;
      const _x = _Some;
      if (_x === "online") {
        return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("return_confirm_online", host_id, undefined, 200, undefined);
      }
    }
  }
  return new _M0TP37xmatrix7db__mbt15control__models23PreCommitDaemonDecision("proceed", host_id, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models29activation__may__claim__epoch(has_row, phase, provisional_epoch, connection_epoch) {
  if (!has_row) {
    return true;
  }
  if (phase === undefined) {
    return false;
  } else {
    const _Some = phase;
    const _x = _Some;
    switch (_x) {
      case "aborted": {
        return true;
      }
      case "stable_granted": {
        return connection_epoch >= provisional_epoch;
      }
      default: {
        return false;
      }
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models25decide__activation__begin(artifact_sha256, nonce_len, has_existing, existing_tx_id, existing_nonce_digest, existing_artifact, existing_source_epoch, existing_phase, tx_id, nonce_digest, source_epoch, daemon_epoch, rollback) {
  if (!_M0FP37xmatrix7db__mbt15control__models18is__hex__lower__64(artifact_sha256) || nonce_len > 512) {
    return _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3935;
  }
  if (has_existing) {
    let e_tx;
    if (existing_tx_id === undefined) {
      e_tx = "";
    } else {
      const _Some = existing_tx_id;
      e_tx = _Some;
    }
    let e_nonce;
    if (existing_nonce_digest === undefined) {
      e_nonce = "";
    } else {
      const _Some = existing_nonce_digest;
      e_nonce = _Some;
    }
    let e_art;
    if (existing_artifact === undefined) {
      e_art = "";
    } else {
      const _Some = existing_artifact;
      e_art = _Some;
    }
    if (e_tx === tx_id && (e_nonce === nonce_digest && (e_art === artifact_sha256 && existing_source_epoch === source_epoch))) {
      return new _M0TP37xmatrix7db__mbt15control__models23ActivationBeginDecision("reuse", undefined, 200, undefined);
    }
  }
  let existing_terminal;
  if (existing_phase === undefined) {
    existing_terminal = false;
  } else {
    const _Some = existing_phase;
    const _x = _Some;
    switch (_x) {
      case "stable_granted": {
        existing_terminal = true;
        break;
      }
      case "aborted": {
        existing_terminal = true;
        break;
      }
      default: {
        existing_terminal = false;
      }
    }
  }
  if (rollback) {
    if (!has_existing || existing_terminal) {
      return _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3938;
    }
  } else {
    if (has_existing && !existing_terminal) {
      return _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3941;
    }
  }
  if (daemon_epoch !== source_epoch) {
    return _M0FP37xmatrix7db__mbt15control__models25decide__activation__beginN6recordS3944;
  }
  return new _M0TP37xmatrix7db__mbt15control__models23ActivationBeginDecision(has_existing ? "replace_and_insert" : "insert", undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models14json__get__arr(m, key) {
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
function _M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(s) {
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
function _M0FP37xmatrix7db__mbt15control__models33parse__activation__run__id__array(m, field, max_limit) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models14json__get__arr(m, field);
  let arr;
  if (_bind === undefined) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
    const _p = " exceeds the bounded Run set";
    _string_builder.val = `${_string_builder.val}${_p}`;
    return { _0: undefined, _1: _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_activation_invalid", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__) };
  } else {
    const _Some = _bind;
    arr = _Some;
  }
  if (arr.len > max_limit) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
    const _p = " exceeds the bounded Run set";
    _string_builder.val = `${_string_builder.val}${_p}`;
    return { _0: undefined, _1: _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_activation_invalid", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__) };
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.len) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      const _bind$3 = arr.buf[i];
      if (_bind$3.$tag === 4) {
        const _String = _bind$3;
        const _s = _String._0;
        const trimmed = _M0FP37xmatrix7db__mbt15control__models8trim__js(_s);
        if (trimmed.length === 0 || _M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(trimmed) > 200) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
          const _p = " is invalid";
          _string_builder.val = `${_string_builder.val}${_p}`;
          return { _0: undefined, _1: _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__) };
        }
        if (_M0MPB3Map8containsGsbE(seen, trimmed)) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
          const _p = " contains duplicate Run ids";
          _string_builder.val = `${_string_builder.val}${_p}`;
          return { _0: undefined, _1: _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_activation_invalid", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__) };
        }
        _M0MPB3Map3setGsbE(seen, trimmed, true);
        _M0MPC15array5Array4pushGlE(out, trimmed);
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
        const _p = " is invalid";
        _string_builder.val = `${_string_builder.val}${_p}`;
        return { _0: undefined, _1: _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__) };
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: out, _1: undefined };
}
function _M0FP37xmatrix7db__mbt15control__models18arr__contains__str(arr, value) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.len) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      if (arr.buf[i] === value) {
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
function _M0FP37xmatrix7db__mbt15control__models14same__str__set(left, right) {
  if (left.len !== right.len) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < left.len) {
      if (i < 0 || i >= left.len) {
        $panic();
      }
      if (!_M0FP37xmatrix7db__mbt15control__models18arr__contains__str(right, left.buf[i])) {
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
function _M0FP37xmatrix7db__mbt15control__models21is__digits__1__to__20(s) {
  const len = s.length;
  if (len < 1 || len > 20) {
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
function _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models25ActivationPrepareDecision("error", empty, empty, undefined, code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepare(row_json, payload_json, connection_epoch, max_limit) {
  const _bind = [];
  const empty = _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(_bind, 0, 0));
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(row_json);
  let row;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "machine_activation_identity_mismatch", 409, "Machine Daemon activation conflicts with authoritative state");
  } else {
    const _Some = _bind$2;
    row = _Some;
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(payload_json);
  let payload;
  if (_bind$3 === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "invalid_machine_command", 400, "payload is invalid");
  } else {
    const _Some = _bind$3;
    payload = _Some;
  }
  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "transaction_id");
  let row_tx;
  if (_bind$4 === undefined) {
    row_tx = "";
  } else {
    const _Some = _bind$4;
    row_tx = _Some;
  }
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "artifact_sha256");
  let row_art;
  if (_bind$5 === undefined) {
    row_art = "";
  } else {
    const _Some = _bind$5;
    row_art = _Some;
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(row, "provisional_connection_epoch");
  let row_epoch;
  if (_bind$6.$tag === 1) {
    const _Some = _bind$6;
    row_epoch = _Some._0;
  } else {
    row_epoch = -1;
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "transactionId");
  let p_tx;
  if (_bind$7 === undefined) {
    p_tx = "";
  } else {
    const _Some = _bind$7;
    p_tx = _Some;
  }
  const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "artifactSha256");
  let p_art;
  if (_bind$8 === undefined) {
    p_art = "";
  } else {
    const _Some = _bind$8;
    p_art = _Some;
  }
  if (!(row_tx === p_tx) || (!(row_art === p_art) || row_epoch !== connection_epoch)) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "machine_activation_identity_mismatch", 409, "Machine Daemon activation conflicts with authoritative state");
  }
  const _bind$9 = _M0FP37xmatrix7db__mbt15control__models33parse__activation__run__id__array(payload, "expectedRunIds", max_limit);
  const _expected_opt = _bind$9._0;
  const _exp_err = _bind$9._1;
  if (_exp_err === undefined) {
  } else {
    const _Some = _exp_err;
    const _e = _Some;
    const _bind$10 = _e.error_code;
    let _tmp;
    if (_bind$10 === undefined) {
      _tmp = "machine_activation_invalid";
    } else {
      const _Some$2 = _bind$10;
      _tmp = _Some$2;
    }
    const _tmp$2 = _tmp;
    const _tmp$3 = _e.error_status;
    const _bind$11 = _e.error_message;
    let _tmp$4;
    if (_bind$11 === undefined) {
      _tmp$4 = "expectedRunIds is invalid";
    } else {
      const _Some$2 = _bind$11;
      _tmp$4 = _Some$2;
    }
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, _tmp$2, _tmp$3, _tmp$4);
  }
  const _bind$10 = _M0FP37xmatrix7db__mbt15control__models33parse__activation__run__id__array(payload, "adoptedRunIds", max_limit);
  const _adopted_opt = _bind$10._0;
  const _ado_err = _bind$10._1;
  if (_ado_err === undefined) {
  } else {
    const _Some = _ado_err;
    const _e = _Some;
    const _bind$11 = _e.error_code;
    let _tmp;
    if (_bind$11 === undefined) {
      _tmp = "machine_activation_invalid";
    } else {
      const _Some$2 = _bind$11;
      _tmp = _Some$2;
    }
    const _tmp$2 = _tmp;
    const _tmp$3 = _e.error_status;
    const _bind$12 = _e.error_message;
    let _tmp$4;
    if (_bind$12 === undefined) {
      _tmp$4 = "adoptedRunIds is invalid";
    } else {
      const _Some$2 = _bind$12;
      _tmp$4 = _Some$2;
    }
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, _tmp$2, _tmp$3, _tmp$4);
  }
  const _bind$11 = _M0FP37xmatrix7db__mbt15control__models33parse__activation__run__id__array(payload, "naturalTerminalRunIds", max_limit);
  const _terminal_opt = _bind$11._0;
  const _term_err = _bind$11._1;
  if (_term_err === undefined) {
  } else {
    const _Some = _term_err;
    const _e = _Some;
    const _bind$12 = _e.error_code;
    let _tmp;
    if (_bind$12 === undefined) {
      _tmp = "machine_activation_invalid";
    } else {
      const _Some$2 = _bind$12;
      _tmp = _Some$2;
    }
    const _tmp$2 = _tmp;
    const _tmp$3 = _e.error_status;
    const _bind$13 = _e.error_message;
    let _tmp$4;
    if (_bind$13 === undefined) {
      _tmp$4 = "naturalTerminalRunIds is invalid";
    } else {
      const _Some$2 = _bind$13;
      _tmp$4 = _Some$2;
    }
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, _tmp$2, _tmp$3, _tmp$4);
  }
  let expected;
  if (_expected_opt === undefined) {
    expected = $panic();
  } else {
    const _p = _expected_opt;
    expected = _p;
  }
  let adopted;
  if (_adopted_opt === undefined) {
    adopted = $panic();
  } else {
    const _p = _adopted_opt;
    adopted = _p;
  }
  let terminal;
  if (_terminal_opt === undefined) {
    terminal = $panic();
  } else {
    const _p = _terminal_opt;
    terminal = _p;
  }
  const combined = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < adopted.len) {
      if (i < 0 || i >= adopted.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(combined, adopted.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < terminal.len) {
      if (i < 0 || i >= terminal.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGlE(combined, terminal.buf[i]);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let overlap = false;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < adopted.len) {
      if (i < 0 || i >= adopted.len) {
        $panic();
      }
      if (_M0FP37xmatrix7db__mbt15control__models18arr__contains__str(terminal, adopted.buf[i])) {
        overlap = true;
        break;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const row_expected_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind$12 = _M0FP37xmatrix7db__mbt15control__models14json__get__arr(row, "expected_run_ids_json");
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _a = _Some;
    let _tmp$4 = 0;
    while (true) {
      const i = _tmp$4;
      if (i < _a.len) {
        if (i < 0 || i >= _a.len) {
          $panic();
        }
        const _bind$13 = _a.buf[i];
        if (_bind$13.$tag === 4) {
          const _String = _bind$13;
          const _s = _String._0;
          _M0MPC15array5Array4pushGlE(row_expected_ids, _s);
        }
        _tmp$4 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const _bind$13 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "runSetDigest");
  let run_set_digest;
  if (_bind$13 === undefined) {
    run_set_digest = "";
  } else {
    const _Some = _bind$13;
    run_set_digest = _Some;
  }
  const _bind$14 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "expected_run_set_digest");
  let row_expected_digest;
  if (_bind$14 === undefined) {
    row_expected_digest = "";
  } else {
    const _Some = _bind$14;
    row_expected_digest = _Some;
  }
  if (!_M0FP37xmatrix7db__mbt15control__models18is__hex__lower__64(run_set_digest) || (!_M0FP37xmatrix7db__mbt15control__models14same__str__set(expected, combined) || (overlap || (!_M0FP37xmatrix7db__mbt15control__models14same__str__set(expected, row_expected_ids) || !(run_set_digest === row_expected_digest))))) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "machine_activation_run_accounting_incomplete", 400, "Machine Daemon activation evidence is invalid");
  }
  const _bind$15 = _M0FP37xmatrix7db__mbt15control__models14json__get__arr(payload, "adoptedRuns");
  let adopted_runs;
  if (_bind$15 === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "machine_activation_invalid", 400, "payload.adoptedRuns is invalid");
  } else {
    const _Some = _bind$15;
    adopted_runs = _Some;
  }
  if (adopted_runs.len !== adopted.len || adopted_runs.len > max_limit) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "machine_activation_run_evidence_conflict", 409, "Adopted Run proof set does not match the accounted Run set");
  }
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < adopted_runs.len) {
      if (i < 0 || i >= adopted_runs.len) {
        $panic();
      }
      const _bind$16 = adopted_runs.buf[i];
      let entry;
      if (_bind$16.$tag === 6) {
        const _Object = _bind$16;
        entry = _Object._0;
      } else {
        return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "invalid_machine_command", 400, "payload.adoptedRuns[] is invalid");
      }
      let rid;
      _L: {
        _L$2: {
          const _bind$17 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(entry, "runId");
          if (_bind$17 === undefined) {
            break _L$2;
          } else {
            const _Some = _bind$17;
            const _s = _Some;
            if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 200) {
              rid = _s;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "invalid_machine_command", 400, "adoptedRuns.runId is invalid");
      }
      const _bind$17 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(entry, "adoptionKeyHash");
      let akh;
      if (_bind$17 === undefined) {
        akh = "";
      } else {
        const _Some = _bind$17;
        akh = _Some;
      }
      const _bind$18 = _M0MPB3Map3getGsRPC14json4JsonE(entry, "executableSha256");
      let exe_ok;
      if (_bind$18 === undefined) {
        exe_ok = true;
      } else {
        const _Some = _bind$18;
        const _x = _Some;
        switch (_x.$tag) {
          case 0: {
            exe_ok = true;
            break;
          }
          case 4: {
            const _String = _x;
            const _s = _String._0;
            exe_ok = _M0FP37xmatrix7db__mbt15control__models18is__hex__lower__64(_s);
            break;
          }
          default: {
            exe_ok = false;
          }
        }
      }
      const _bind$19 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(entry, "wrapperNonce");
      let nonce_ok;
      if (_bind$19 === undefined) {
        nonce_ok = false;
      } else {
        const _Some = _bind$19;
        const _s = _Some;
        nonce_ok = _s.length >= 32;
      }
      const _bind$20 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(entry, "processBirthId");
      let birth_ok;
      if (_bind$20 === undefined) {
        birth_ok = false;
      } else {
        const _Some = _bind$20;
        const _s = _Some;
        birth_ok = _M0FP37xmatrix7db__mbt15control__models21is__digits__1__to__20(_s);
      }
      if (!_M0FP37xmatrix7db__mbt15control__models18arr__contains__str(adopted, rid) || (!_M0FP37xmatrix7db__mbt15control__models18is__hex__lower__64(akh) || (!exe_ok || (!nonce_ok || !birth_ok)))) {
        return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "machine_activation_run_evidence_conflict", 409, "Adopted Run proof set does not match the accounted Run set");
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$16 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "phase");
  let phase;
  if (_bind$16 === undefined) {
    phase = "";
  } else {
    const _Some = _bind$16;
    phase = _Some;
  }
  const _bind$17 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "run_set_digest");
  let row_digest;
  if (_bind$17 === undefined) {
    row_digest = "";
  } else {
    const _Some = _bind$17;
    row_digest = _Some;
  }
  if (phase === "activation_prepared" && row_digest === run_set_digest) {
    return new _M0TP37xmatrix7db__mbt15control__models25ActivationPrepareDecision("idempotent", _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(adopted.buf, 0, adopted.len)), _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(terminal.buf, 0, terminal.len)), undefined, undefined, 200, undefined);
  }
  const _p = "recovering";
  if (!(phase === _p)) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepareN13err__decisionS4014(empty, "machine_activation_phase_conflict", 409, "Machine Daemon activation conflicts with authoritative state");
  }
  const _tmp$5 = _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(adopted.buf, 0, adopted.len));
  const _tmp$6 = _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(terminal.buf, 0, terminal.len));
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p$2 = "prepared:";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, row_tx);
  const _p$3 = ":";
  _string_builder.val = `${_string_builder.val}${_p$3}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, run_set_digest);
  return new _M0TP37xmatrix7db__mbt15control__models25ActivationPrepareDecision("prepare", _tmp$5, _tmp$6, _string_builder.val, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models32verify__activation__db__evidence(adopted_run_ids, terminal_run_ids, routes_json, runs_json, evidence_json) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(routes_json);
  let routes;
  if (_bind === undefined) {
    routes = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    routes = _Some;
  }
  const _bind$2 = [];
  const route_terminal = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < routes.len) {
      if (i < 0 || i >= routes.len) {
        $panic();
      }
      const _bind$3 = routes.buf[i];
      if (_bind$3.$tag === 6) {
        const _Object = _bind$3;
        const _o = _Object._0;
        const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_o, "run_id");
        if (_bind$4 === undefined) {
        } else {
          const _Some = _bind$4;
          const _rid = _Some;
          _M0MPB3Map3setGsbE(route_terminal, _rid, _M0FP37xmatrix7db__mbt15control__models20json__has__non__null(_o, "terminal_at"));
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < adopted_run_ids.length) {
      _L: {
        _L$2: {
          const _bind$3 = _M0MPB3Map3getGsbE(route_terminal, i >>> 0 < adopted_run_ids.length ? adopted_run_ids[i] : $oob());
          if (_bind$3 === -1) {
            break _L$2;
          } else {
            const _Some = _bind$3;
            const _x = _Some;
            if (_x === false) {
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        return _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_activation_run_evidence_conflict", 409, "Machine Daemon Run adoption evidence conflicts with authoritative lifecycle state", _M0DTPC16option6OptionGOsE4None__);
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
    if (i < terminal_run_ids.length) {
      _L: {
        _L$2: {
          const _bind$3 = _M0MPB3Map3getGsbE(route_terminal, i >>> 0 < terminal_run_ids.length ? terminal_run_ids[i] : $oob());
          if (_bind$3 === -1) {
            break _L$2;
          } else {
            const _Some = _bind$3;
            const _x = _Some;
            if (_x === true) {
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        return _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_activation_run_evidence_conflict", 409, "Machine Daemon Run adoption evidence conflicts with authoritative lifecycle state", _M0DTPC16option6OptionGOsE4None__);
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (adopted_run_ids.length === 0) {
    return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(runs_json);
  let runs;
  if (_bind$3 === undefined) {
    runs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind$3;
    runs = _Some;
  }
  const _bind$4 = [];
  const continuity_by_run = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$4, 0, 0), undefined);
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < runs.len) {
      if (i < 0 || i >= runs.len) {
        $panic();
      }
      const _bind$5 = runs.buf[i];
      if (_bind$5.$tag === 6) {
        const _Object = _bind$5;
        const _o = _Object._0;
        const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_o, "run_id");
        if (_bind$6 === undefined) {
        } else {
          const _Some = _bind$6;
          const _rid = _Some;
          const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(_o, "metadata_json");
          if (_bind$7 === undefined) {
          } else {
            const _Some$2 = _bind$7;
            const _meta = _Some$2;
            const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(_meta, "continuity");
            if (_bind$8 === undefined) {
            } else {
              const _Some$3 = _bind$8;
              const _c = _Some$3;
              _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(continuity_by_run, _rid, _c);
            }
          }
        }
      }
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(evidence_json);
  let evidence;
  if (_bind$5 === undefined) {
    evidence = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind$5;
    evidence = _Some;
  }
  let fields_buf = ["adoptionKeyHash", "wrapperNonce", "processBirthId", "executableSha256"];
  let fields_len = 4;
  let _tmp$5 = 0;
  while (true) {
    const i = _tmp$5;
    if (i < evidence.len) {
      if (i < 0 || i >= evidence.len) {
        $panic();
      }
      const _bind$6 = evidence.buf[i];
      if (_bind$6.$tag === 6) {
        const _Object = _bind$6;
        const _ev = _Object._0;
        const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_ev, "runId");
        let rid;
        if (_bind$7 === undefined) {
          rid = "";
        } else {
          const _Some = _bind$7;
          rid = _Some;
        }
        const _bind$8 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(continuity_by_run, rid);
        let bound;
        if (_bind$8 === undefined) {
          const _bind$9 = [];
          bound = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
        } else {
          const _Some = _bind$8;
          bound = _Some;
        }
        let _tmp$6 = 0;
        while (true) {
          const f = _tmp$6;
          if (f < fields_len) {
            if (f < 0 || f >= fields_len) {
              $panic();
            }
            const key = fields_buf[f];
            let bval;
            _L: {
              _L$2: {
                const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(bound, key);
                if (_bind$9 === undefined) {
                  break _L$2;
                } else {
                  const _Some = _bind$9;
                  const _x = _Some;
                  if (_x.$tag === 0) {
                    break _L$2;
                  } else {
                    bval = _x;
                  }
                }
                break _L;
              }
              bval = undefined;
            }
            let eval$$;
            _L$2: {
              _L$3: {
                const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(_ev, key);
                if (_bind$9 === undefined) {
                  break _L$3;
                } else {
                  const _Some = _bind$9;
                  const _x = _Some;
                  if (_x.$tag === 0) {
                    break _L$3;
                  } else {
                    eval$$ = _x;
                  }
                }
                break _L$2;
              }
              eval$$ = undefined;
            }
            let same;
            if (bval === undefined) {
              same = eval$$ === undefined;
            } else {
              const _Some = bval;
              const _a = _Some;
              if (eval$$ === undefined) {
                same = false;
              } else {
                const _Some$2 = eval$$;
                const _b = _Some$2;
                same = _M0IPC14json4JsonPB2Eq5equal(_a, _b);
              }
            }
            if (!same) {
              return _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_activation_run_evidence_conflict", 409, "Run challenge evidence does not match its Hub execution binding", _M0DTPC16option6OptionGOsE4None__);
            }
            _tmp$6 = f + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      _tmp$5 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6err__dS4220(code, status, msg) {
  return new _M0TP37xmatrix7db__mbt15control__models25ActivationAdvanceDecision("error", "", false, "", undefined, code, status, msg);
}
function _M0FP37xmatrix7db__mbt15control__models27decide__activation__advance(row_json, payload_json, connection_epoch) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6err__dS4220("machine_activation_identity_mismatch", 409, "Machine Daemon activation conflicts with authoritative state");
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(payload_json);
  let payload;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6err__dS4220("invalid_machine_command", 400, "payload is invalid");
  } else {
    const _Some = _bind$2;
    payload = _Some;
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "transaction_id");
  let row_tx;
  if (_bind$3 === undefined) {
    row_tx = "";
  } else {
    const _Some = _bind$3;
    row_tx = _Some;
  }
  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "artifact_sha256");
  let row_art;
  if (_bind$4 === undefined) {
    row_art = "";
  } else {
    const _Some = _bind$4;
    row_art = _Some;
  }
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(row, "provisional_connection_epoch");
  let row_epoch;
  if (_bind$5.$tag === 1) {
    const _Some = _bind$5;
    row_epoch = _Some._0;
  } else {
    row_epoch = -1;
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "transactionId");
  let p_tx;
  if (_bind$6 === undefined) {
    p_tx = "";
  } else {
    const _Some = _bind$6;
    p_tx = _Some;
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "artifactSha256");
  let p_art;
  if (_bind$7 === undefined) {
    p_art = "";
  } else {
    const _Some = _bind$7;
    p_art = _Some;
  }
  if (!(row_tx === p_tx) || (!(row_art === p_art) || row_epoch !== connection_epoch)) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6err__dS4220("machine_activation_identity_mismatch", 409, "Machine Daemon activation conflicts with authoritative state");
  }
  let requested;
  _L: {
    _L$2: {
      const _bind$8 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(payload, "phase");
      if (_bind$8 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$8;
        const _s = _Some;
        if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 32) {
          requested = _s;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6err__dS4220("invalid_machine_command", 400, "phase is invalid");
  }
  let next;
  let expected_phase;
  _L$2: {
    switch (requested) {
      case "active_fenced": {
        next = "active_fenced";
        expected_phase = "activation_prepared";
        break _L$2;
      }
      case "active": {
        next = "active";
        expected_phase = "active_fenced";
        break _L$2;
      }
      case "stable_granted": {
        next = "stable_granted";
        expected_phase = "active";
        break _L$2;
      }
      case "abort": {
        next = "aborted";
        expected_phase = "recovering";
        break _L$2;
      }
      default: {
        return _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6err__dS4220("machine_activation_invalid", 400, "Machine Daemon activation evidence is invalid");
      }
    }
  }
  const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "phase");
  let row_phase;
  if (_bind$8 === undefined) {
    row_phase = "";
  } else {
    const _Some = _bind$8;
    row_phase = _Some;
  }
  if (row_phase === next) {
    return new _M0TP37xmatrix7db__mbt15control__models25ActivationAdvanceDecision("idempotent", next, false, "", undefined, undefined, 200, undefined);
  }
  if (!(row_phase === expected_phase)) {
    return _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6err__dS4220("machine_activation_phase_conflict", 409, "Machine Daemon activation conflicts with authoritative state");
  }
  let receipt_column;
  switch (next) {
    case "active_fenced": {
      receipt_column = _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6constrS4221;
      break;
    }
    case "active": {
      receipt_column = _M0FP37xmatrix7db__mbt15control__models27decide__activation__advanceN6constrS4222;
      break;
    }
    default: {
      receipt_column = undefined;
    }
  }
  const _tmp = next === "active_fenced";
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, next);
  const _p = ":";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, row_tx);
  return new _M0TP37xmatrix7db__mbt15control__models25ActivationAdvanceDecision("advance", next, _tmp, _string_builder.val, receipt_column, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models29prepare__daemon__commit__plan(action, has_current, current_status, has_capabilities, observed_hostname, display_name) {
  let status;
  if (action === "connect" || action === "confirm-online") {
    status = "online";
  } else {
    if (action === "unregister" || action === "failed-deliver") {
      status = "offline";
    } else {
      if (has_current) {
        if (current_status === undefined) {
          status = "enrolled";
        } else {
          const _Some = current_status;
          status = _Some;
        }
      } else {
        status = "enrolled";
      }
    }
  }
  const projects = action === "connect" || (action === "confirm-online" || (action === "unregister" || (action === "failed-deliver" || action === "enroll")));
  const skip_update = has_current && !projects;
  const updates_metadata = !has_current || (action === "enroll" || action === "connect");
  let host_name;
  if (observed_hostname === undefined) {
    host_name = undefined;
  } else {
    const _Some = observed_hostname;
    const _s = _Some;
    const t = _M0FP37xmatrix7db__mbt15control__models8trim__js(_s);
    host_name = t.length > 0 && _M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(t) <= 160 ? t : undefined;
  }
  let clean_display;
  if (display_name === undefined) {
    clean_display = undefined;
  } else {
    const _Some = display_name;
    const _s = _Some;
    const t = _M0FP37xmatrix7db__mbt15control__models8trim__js(_s);
    clean_display = t.length > 0 ? t : undefined;
  }
  return new _M0TP37xmatrix7db__mbt15control__models16DaemonCommitPlan(skip_update, status, updates_metadata, action === "connect" ? 1 : 0, action === "enroll" || action === "connect", action === "connect" || updates_metadata && has_capabilities, host_name, clean_display);
}
function _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilities(preset_id, action, is_login_action, is_quota_access_action) {
  const out = new _M0TPB5ArrayGRP37xmatrix7db__mbt15control__models22HarnessCapabilityCheckE([], 0);
  if (preset_id === "cursor" && action === "update") {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4282);
  }
  if (action === "uninstall") {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4283);
  }
  if (action === "login_start_account") {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4284);
  }
  if (is_login_action) {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4285);
  }
  if (action === "logout") {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4286);
  }
  if (is_quota_access_action) {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4287);
  }
  if (action === "quota_reset") {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4288);
  }
  if (action === "check") {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4289);
  }
  if (action === "release") {
    _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4290);
  }
  _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilitiesN6recordS4291);
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix7db__mbt15control__models22HarnessCapabilityCheckE(out.buf, 0, out.len));
}
function _M0FP37xmatrix7db__mbt15control__models44validate__issue__sleep__or__recover__payload(command_type, payload_json) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(payload_json);
  let payload;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "payload is invalid", _M0DTPC16option6OptionGOsE4None__);
  } else {
    const _Some = _bind;
    payload = _Some;
  }
  if (command_type === "sleep") {
    const _bind$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "type");
    let type_ok;
    if (_bind$2 === undefined) {
      type_ok = false;
    } else {
      const _Some = _bind$2;
      const _x = _Some;
      if (_x === "machine_sleep_agent") {
        type_ok = true;
      } else {
        type_ok = false;
      }
    }
    let req_fields_buf = ["runId", "executionKey", "instanceId"];
    let req_fields_len = 3;
    let fields_ok = true;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < req_fields_len) {
        if (i < 0 || i >= req_fields_len) {
          $panic();
        }
        const _bind$3 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(payload, req_fields_buf[i]);
        if (_bind$3 === undefined) {
          fields_ok = false;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(payload, "idleForMillis");
    let idle_ok;
    if (_bind$3.$tag === 1) {
      const _Some = _bind$3;
      const _n = _Some._0;
      idle_ok = _M0FP37xmatrix7db__mbt15control__models13is__safe__int(_n) && _n >= 0;
    } else {
      idle_ok = false;
    }
    const allowed = new _M0TPB5ArrayGsE(["type", "requestId", "runId", "executionKey", "instanceId", "idleForMillis"], 6);
    let keys_ok = true;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(payload);
    while (true) {
      const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$4 === undefined) {
        break;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        const _k = _x._0;
        if (!_M0FP37xmatrix7db__mbt15control__models18arr__contains__str(allowed, _k)) {
          keys_ok = false;
        }
        continue;
      }
    }
    if (!type_ok || (!fields_ok || (!idle_ok || !keys_ok))) {
      return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_sleep_command", 400, "Sleep command is invalid", _M0DTPC16option6OptionGOsE4None__);
    }
    return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
  }
  if (command_type === "recover_reply") {
    let req_buf = ["runId", "instanceId", "executionKey", "channelId", "executionId"];
    let req_len = 5;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < req_len) {
        _L: {
          _L$2: {
            if (i < 0 || i >= req_len) {
              $panic();
            }
            const _bind$2 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(payload, req_buf[i]);
            if (_bind$2 === undefined) {
              break _L$2;
            } else {
              const _Some = _bind$2;
              const _s = _Some;
              if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 300) {
              } else {
                break _L$2;
              }
            }
            break _L;
          }
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "payload.";
          _string_builder.val = `${_string_builder.val}${_p}`;
          if (i < 0 || i >= req_len) {
            $panic();
          }
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, req_buf[i]);
          const _p$2 = " is invalid";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const allowed = new _M0TPB5ArrayGsE(["type", "requestId", "runId", "instanceId", "executionKey", "channelId", "executionId", "messageId", "relayLease"], 9);
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(payload);
    while (true) {
      const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        const _k = _x._0;
        if (!_M0FP37xmatrix7db__mbt15control__models18arr__contains__str(allowed, _k)) {
          return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "Recovery command has unsupported fields", _M0DTPC16option6OptionGOsE4None__);
        }
        continue;
      }
    }
    _L: {
      _L$2: {
        const _bind$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "type");
        if (_bind$2 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x === "machine_recover_reply") {
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "Recovery command type is invalid", _M0DTPC16option6OptionGOsE4None__);
    }
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN5clampS4344(ms, max_val) {
  const r = _M0MPC16double6Double5floor(ms + 0.5);
  const v = r < 0 ? 0 : r > max_val ? max_val : r;
  return _M0MPC16double6Double7to__int(v);
}
function _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fence(action, fence, connection_epoch, lease_daemon_epoch_matches, lease_owner, lease_generation, entity_version, cmd_status, cmd_lease_owner, cmd_lease_gen, cmd_version, cmd_lease_live, cmd_type, lease_until_ms, updated_at_ms, created_at_ms, observed_at_ms, skew_ms) {
  if (fence === "live" && !lease_daemon_epoch_matches) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, action);
    const _p = ".epoch";
    _string_builder.val = `${_string_builder.val}${_p}`;
    return new _M0TP37xmatrix7db__mbt15control__models16LeaseFenceResult(false, _string_builder.val, _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4345, undefined, false, 0, 0, 0);
  }
  let stale;
  const _p = "leased";
  if (!(cmd_status === _p)) {
    stale = _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4346;
  } else {
    stale = _M0IP016_24default__implPB2Eq10not__equalGOsE(cmd_lease_owner, lease_owner) ? _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4347 : cmd_lease_gen !== lease_generation ? _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4348 : cmd_version !== entity_version ? _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4349 : fence === "live" && !cmd_lease_live ? _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4350 : undefined;
  }
  let _tmp;
  if (_M0IPC16option6OptionPB2Eq5equalGsE(stale, _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4351)) {
    const _p$2 = "quota_probe";
    _tmp = !(cmd_type === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    const late = observed_at_ms - lease_until_ms;
    if (late - late === 0 && (late >= 0 && late < skew_ms)) {
      stale = undefined;
    }
  }
  const _bind = stale;
  if (_bind === undefined) {
    return new _M0TP37xmatrix7db__mbt15control__models16LeaseFenceResult(true, undefined, undefined, undefined, false, 0, 0, 0);
  } else {
    const _Some = _bind;
    const _s = _Some;
    const has_timing = _s === "expired" && (lease_until_ms - lease_until_ms === 0 && (updated_at_ms - updated_at_ms === 0 && (created_at_ms - created_at_ms === 0 && observed_at_ms - observed_at_ms === 0)));
    const lease_window_ms = has_timing ? _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN5clampS4344(lease_until_ms - updated_at_ms, 60000) : 0;
    const lease_expired_for_ms = has_timing ? _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN5clampS4344(observed_at_ms - lease_until_ms, 86400000) : 0;
    const command_age_ms = has_timing ? _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN5clampS4344(observed_at_ms - created_at_ms, 86400000) : 0;
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, action);
    const _p$2 = ".";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, _s);
    return new _M0TP37xmatrix7db__mbt15control__models16LeaseFenceResult(false, _string_builder.val, _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fenceN6constrS4352, cmd_type, has_timing, lease_window_ms, lease_expired_for_ms, command_age_ms);
  }
}
function _M0FP37xmatrix7db__mbt15control__models31validate__renew__expected__json(expected_json, issued_json) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(expected_json);
  let expected;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "expected is invalid", _M0DTPC16option6OptionGOsE4None__);
  } else {
    const _Some = _bind;
    expected = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(issued_json);
  let issued;
  if (_bind$2 === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "issuedPayload is invalid", _M0DTPC16option6OptionGOsE4None__);
  } else {
    const _Some = _bind$2;
    issued = _Some;
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(issued, "workspace");
  let issued_ws;
  if (_bind$3 === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "issuedPayload.workspace is invalid", _M0DTPC16option6OptionGOsE4None__);
  } else {
    const _Some = _bind$3;
    issued_ws = _Some;
  }
  const exp_has_launch = _M0FP37xmatrix7db__mbt15control__models20json__has__non__null(expected, "launchId");
  const iss_has_launch = _M0FP37xmatrix7db__mbt15control__models20json__has__non__null(issued, "launchId");
  if (!(exp_has_launch === iss_has_launch)) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_command_payload_mismatch", 409, "Machine command launchId does not match", _M0DTPC16option6OptionGOsE4None__);
  }
  if (exp_has_launch) {
    let e_lid;
    _L: {
      _L$2: {
        const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(expected, "launchId");
        if (_bind$4 === undefined) {
          break _L$2;
        } else {
          const _Some = _bind$4;
          const _s = _Some;
          if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 300) {
            e_lid = _s;
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "expected.launchId is invalid", _M0DTPC16option6OptionGOsE4None__);
    }
    let i_lid;
    _L$2: {
      _L$3: {
        const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(issued, "launchId");
        if (_bind$4 === undefined) {
          break _L$3;
        } else {
          const _Some = _bind$4;
          const _s = _Some;
          if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 300) {
            i_lid = _s;
          } else {
            break _L$3;
          }
        }
        break _L$2;
      }
      return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "issuedPayload.launchId is invalid", _M0DTPC16option6OptionGOsE4None__);
    }
    if (!(e_lid === i_lid)) {
      return _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_command_payload_mismatch", 409, "Machine command launchId does not match", _M0DTPC16option6OptionGOsE4None__);
    }
  }
  let fields_buf = ["spaceId", "runId", "instanceId", "executionKey", "channelId"];
  let fields_len = 5;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < fields_len) {
      if (i < 0 || i >= fields_len) {
        $panic();
      }
      const field = fields_buf[i];
      let e_val;
      _L: {
        _L$2: {
          const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(expected, field);
          if (_bind$4 === undefined) {
            break _L$2;
          } else {
            const _Some = _bind$4;
            const _s = _Some;
            if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 300) {
              e_val = _s;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "expected.";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
        const _p$2 = " is invalid";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__);
      }
      let i_val;
      _L$2: {
        _L$3: {
          const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(issued, field);
          if (_bind$4 === undefined) {
            break _L$3;
          } else {
            const _Some = _bind$4;
            const _s = _Some;
            if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 300) {
              i_val = _s;
            } else {
              break _L$3;
            }
          }
          break _L$2;
        }
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "issuedPayload.";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
        const _p$2 = " is invalid";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__);
      }
      if (!(e_val === i_val)) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "Machine command ";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, field);
        const _p$2 = " does not match";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        return _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_command_payload_mismatch", 409, _string_builder.val, _M0DTPC16option6OptionGOsE4None__);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let e_agent;
  _L: {
    _L$2: {
      const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(expected, "agentId");
      if (_bind$4 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$4;
        const _s = _Some;
        if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 300) {
          e_agent = _s;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "expected.agentId is invalid", _M0DTPC16option6OptionGOsE4None__);
  }
  let i_agent;
  _L$2: {
    _L$3: {
      const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(issued, "identityId");
      if (_bind$4 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$4;
        const _s = _Some;
        if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 300) {
          i_agent = _s;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "issuedPayload.identityId is invalid", _M0DTPC16option6OptionGOsE4None__);
  }
  let e_cwd;
  _L$3: {
    _L$4: {
      const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(expected, "workspaceCanonicalCwd");
      if (_bind$4 === undefined) {
        break _L$4;
      } else {
        const _Some = _bind$4;
        const _s = _Some;
        if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 4000) {
          e_cwd = _s;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "expected.workspaceCanonicalCwd is invalid", _M0DTPC16option6OptionGOsE4None__);
  }
  let i_cwd;
  _L$4: {
    _L$5: {
      const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(issued_ws, "canonicalCwd");
      if (_bind$4 === undefined) {
        break _L$5;
      } else {
        const _Some = _bind$4;
        const _s = _Some;
        if (_M0FP37xmatrix7db__mbt15control__models15utf8__byte__len(_s) <= 4000) {
          i_cwd = _s;
        } else {
          break _L$5;
        }
      }
      break _L$4;
    }
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "issuedPayload.workspace.canonicalCwd is invalid", _M0DTPC16option6OptionGOsE4None__);
  }
  if (!(e_agent === i_agent) || !(e_cwd === i_cwd)) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("machine_command_payload_mismatch", 409, "Machine command spawn authority does not match", _M0DTPC16option6OptionGOsE4None__);
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models18snake__case__ascii(field) {
  const len = field.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len + 4 | 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < field.length ? field.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 95);
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c + 32 | 0);
      } else {
        const _p = _M0FP37xmatrix7db__mbt15control__models10slice__str(field, i, i + 1 | 0);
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
function _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, msg, check) {
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, phase);
  const _p = ".";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGsE(_string_builder, check);
  return new _M0TP37xmatrix7db__mbt15control__models16ExactResultCheck(false, _string_builder.val, msg);
}
function _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__json(command_type, issued_json, event_type, payload_json, control_id, phase, allowed_keys, parsed_message) {
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt15control__models28machine__result__event__type(command_type), event_type)) {
    return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Machine result does not match the leased command", "type");
  }
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(payload_json);
  let payload;
  if (_bind === undefined) {
    return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Machine result does not match the leased command", "request_id");
  } else {
    const _Some = _bind;
    payload = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(issued_json);
  let issued;
  if (_bind$2 === undefined) {
    const _bind$3 = [];
    issued = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  } else {
    const _Some = _bind$2;
    issued = _Some;
  }
  if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt15control__models14json__get__str(payload, "requestId"), control_id)) {
    return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Machine result does not match the leased command", "request_id");
  }
  if (allowed_keys.length > 0) {
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(payload);
    while (true) {
      const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$3 === undefined) {
        break;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        const _k = _x._0;
        if (!_M0FP37xmatrix7db__mbt15control__models20fixed__contains__str(allowed_keys, _k)) {
          let msg;
          if (parsed_message === undefined) {
            msg = "Machine result differs from the issued command";
          } else {
            const _Some$2 = parsed_message;
            msg = _Some$2;
          }
          const check = command_type === "quota_probe" ? "quota_probe.envelope" : command_type;
          return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, msg, check);
        }
        continue;
      }
    }
  }
  if (command_type === "sleep") {
    const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(payload, "slept");
    let slept_ok;
    if (_bind$3 === undefined) {
      slept_ok = false;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      switch (_x.$tag) {
        case 1: {
          slept_ok = true;
          break;
        }
        case 2: {
          slept_ok = true;
          break;
        }
        default: {
          slept_ok = false;
        }
      }
    }
    const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(payload, "reason");
    let reason_ok;
    if (_bind$4 === undefined) {
      reason_ok = true;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _x$2 = _String._0;
        switch (_x$2) {
          case "not_idle": {
            reason_ok = true;
            break;
          }
          case "not_running": {
            reason_ok = true;
            break;
          }
          case "not_resumable": {
            reason_ok = true;
            break;
          }
          default: {
            reason_ok = false;
          }
        }
      } else {
        reason_ok = false;
      }
    }
    const sleep_keys = new _M0TPB5ArrayGsE(["type", "requestId", "runId", "executionKey", "instanceId", "slept", "reason", "relayLease"], 8);
    let keys_ok = true;
    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(payload);
    while (true) {
      const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
      if (_bind$5 === undefined) {
        break;
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        const _k = _x._0;
        if (!_M0FP37xmatrix7db__mbt15control__models18arr__contains__str(sleep_keys, _k)) {
          keys_ok = false;
        }
        continue;
      }
    }
    if (!slept_ok || (!reason_ok || !keys_ok)) {
      return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Sleep result differs from the issued command", "sleep");
    }
  }
  if (command_type === "recover_reply") {
    const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(payload, "result");
    if (_bind$3 === undefined) {
      return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Recovery result differs from the selected reply", "recover_reply");
    } else {
      const _Some = _bind$3;
      const _res = _Some;
      if (_M0IPC16option6OptionPB2Eq5equalGsE(_M0FP37xmatrix7db__mbt15control__models14json__get__str(_res, "status"), _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN6constrS4454)) {
        const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(issued, "messageId");
        if (_bind$4 === undefined) {
        } else {
          const _Some$2 = _bind$4;
          const _iss_mid = _Some$2;
          if (_M0IP016_24default__implPB2Eq10not__equalGORPC14json4JsonE(_M0MPB3Map3getGsRPC14json4JsonE(_res, "messageId"), _iss_mid)) {
            return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Recovery result differs from the selected reply", "recover_reply");
          }
        }
      }
    }
  }
  const identity_fields = command_type === "spawn" ? new _M0TPB5ArrayGsE(["launchId", "runId", "executionKey", "instanceId", "channelId", "agentName", "identityId"], 7) : new _M0TPB5ArrayGsE(["runId", "executionKey", "agentId", "instanceId", "resumeSessionKey", "daemonRequestId", "repoIdentity", "repoKeyId", "slotId", "worktreeDisposition"], 10);
  if (command_type === "recover_reply") {
    _M0MPC15array5Array4pushGlE(identity_fields, "channelId");
    _M0MPC15array5Array4pushGlE(identity_fields, "executionId");
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < identity_fields.len) {
      if (i < 0 || i >= identity_fields.len) {
        $panic();
      }
      const field = identity_fields.buf[i];
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(issued, field);
      if (_bind$3 === undefined) {
      } else {
        const _Some = _bind$3;
        const _iss_val = _Some;
        const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(payload, field);
        if (_bind$4 === undefined) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "target.";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix7db__mbt15control__models18snake__case__ascii(field));
          const _p$2 = ".missing";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Machine result target differs from the issued command", _string_builder.val);
        } else {
          const _Some$2 = _bind$4;
          const _pay_val = _Some$2;
          if (_M0IP016_24default__implPB2Eq10not__equalGRPC14json4JsonE(_pay_val, _iss_val)) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "target.";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP37xmatrix7db__mbt15control__models18snake__case__ascii(field));
            return _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__jsonN4failS4453(phase, "Machine result target differs from the issued command", _string_builder.val);
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt15control__models16ExactResultCheck(true, undefined, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models38validate__command__status__match__json(row_command_type, expected_command_type, payload_json, expected_json) {
  if (!(row_command_type === expected_command_type)) {
    return false;
  }
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(payload_json);
  let payload;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    payload = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(expected_json);
  let expected;
  if (_bind$2 === undefined) {
    return true;
  } else {
    const _Some = _bind$2;
    expected = _Some;
  }
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(expected);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      if (_M0IP016_24default__implPB2Eq10not__equalGORPC14json4JsonE(_M0MPB3Map3getGsRPC14json4JsonE(payload, _k), _v)) {
        return false;
      }
      continue;
    }
  }
  return true;
}
function _M0FP37xmatrix7db__mbt15control__models30normalize__text__task__targets(owner_ids, machine_ids, max_targets) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out_owners = new _M0TPB5ArrayGsE([], 0);
  const out_machines = new _M0TPB5ArrayGsE([], 0);
  const count = owner_ids.length < machine_ids.length ? owner_ids.length : machine_ids.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count && out_owners.len < max_targets) {
      _L: {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < owner_ids.length ? owner_ids[i] : $oob());
        const _p = "\u0000";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < machine_ids.length ? machine_ids[i] : $oob());
        const key = _string_builder.val;
        if (_M0MPB3Map8containsGsbE(seen, key)) {
          break _L;
        }
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGlE(out_owners, i >>> 0 < owner_ids.length ? owner_ids[i] : $oob());
        _M0MPC15array5Array4pushGlE(out_machines, i >>> 0 < machine_ids.length ? machine_ids[i] : $oob());
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt15control__models19TextTaskTargetBatch(_M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(out_owners.buf, 0, out_owners.len)), _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(out_machines.buf, 0, out_machines.len)));
}
function _M0FP37xmatrix7db__mbt15control__models39deduplicate__resource__history__buckets(observed_ms) {
  const _bind = [];
  const best_idx_by_min = _M0MPB3Map3MapGliE(new _M0TPB9ArrayViewGUliEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const best_obs_by_min = _M0MPB3Map3MapGldE(new _M0TPB9ArrayViewGUldEE(_bind$2, 0, 0), undefined);
  const minutes = new _M0TPB5ArrayGlE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < observed_ms.length) {
      _L: {
        const obs = i >>> 0 < observed_ms.length ? observed_ms[i] : $oob();
        if (!(obs - obs === 0)) {
          break _L;
        }
        const obs_i64 = $i64_trunc_f64(obs);
        if (60000n === 0n) {
          $panic();
        }
        if (60000n === 0n) {
          $panic();
        }
        const rem = BigInt.asUintN(64, BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, obs_i64) % BigInt.asIntN(64, 60000n)) + 60000n)) % BigInt.asIntN(64, 60000n));
        const minute = BigInt.asUintN(64, obs_i64 - rem);
        const _bind$3 = _M0MPB3Map3getGldE(best_obs_by_min, minute);
        if (_bind$3.$tag === 0) {
          _M0MPC15array5Array4pushGlE(minutes, minute);
          _M0MPB3Map3setGldE(best_obs_by_min, minute, obs);
          _M0MPB3Map3setGliE(best_idx_by_min, minute, i);
        } else {
          const _Some = _bind$3;
          const _prev = _Some._0;
          if (_prev <= obs) {
            _M0MPB3Map3setGldE(best_obs_by_min, minute, obs);
            _M0MPB3Map3setGliE(best_idx_by_min, minute, i);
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
  _M0MPC15array5Array8sort__byGlE(minutes, (a, b) => BigInt.asIntN(64, a) < BigInt.asIntN(64, b) ? -1 : BigInt.asIntN(64, a) > BigInt.asIntN(64, b) ? 1 : 0);
  const out_min = new _M0TPB5ArrayGdE([], 0);
  const out_idx = new _M0TPB5ArrayGiE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < minutes.len) {
      if (i < 0 || i >= minutes.len) {
        $panic();
      }
      const m = minutes.buf[i];
      _M0MPC15array5Array4pushGdE(out_min, $f64_convert_i64(BigInt.asIntN(64, m)));
      _M0MPC15array5Array4pushGiE(out_idx, _M0MPB3Map2atGliE(best_idx_by_min, m));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt15control__models27ResourceHistoryBucketResult(_M0MPC15array10FixedArray11from__arrayGdE(new _M0TPB9ArrayViewGdE(out_min.buf, 0, out_min.len)), _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out_idx.buf, 0, out_idx.len)));
}
function _M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__json(row_json, explicit_receipt_id) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "transaction_id");
  let tx_id;
  if (_bind$2 === undefined) {
    tx_id = "";
  } else {
    const _Some = _bind$2;
    tx_id = _Some;
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "phase");
  let phase;
  if (_bind$3 === undefined) {
    phase = "";
  } else {
    const _Some = _bind$3;
    phase = _Some;
  }
  let id;
  if (explicit_receipt_id === undefined) {
    if (phase === "activation_prepared") {
      const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "prepared_receipt_id");
      if (_bind$4 === undefined) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, phase);
        const _p = ":";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, tx_id);
        id = _string_builder.val;
      } else {
        const _Some = _bind$4;
        id = _Some;
      }
    } else {
      if (phase === "active_fenced") {
        const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "active_fenced_receipt_id");
        if (_bind$4 === undefined) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, phase);
          const _p = ":";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, tx_id);
          id = _string_builder.val;
        } else {
          const _Some = _bind$4;
          id = _Some;
        }
      } else {
        if (phase === "active") {
          const _bind$4 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "active_receipt_id");
          if (_bind$4 === undefined) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, phase);
            const _p = ":";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, tx_id);
            id = _string_builder.val;
          } else {
            const _Some = _bind$4;
            id = _Some;
          }
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, phase);
          const _p = ":";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, tx_id);
          id = _string_builder.val;
        }
      }
    }
  } else {
    const _Some = explicit_receipt_id;
    id = _Some;
  }
  const _tmp = { _0: "transactionId", _1: new _M0DTPC14json4Json6String(tx_id) };
  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "artifact_sha256");
  let _p;
  if (_bind$4 === undefined) {
    _p = "";
  } else {
    const _Some = _bind$4;
    _p = _Some;
  }
  const _tmp$2 = { _0: "artifactSha256", _1: new _M0DTPC14json4Json6String(_p) };
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(row, "provisional_connection_epoch");
  let _p$2;
  if (_bind$5.$tag === 1) {
    const _Some = _bind$5;
    _p$2 = _Some._0;
  } else {
    _p$2 = 0;
  }
  const _p$3 = undefined;
  const _bind$6 = [_tmp, _tmp$2, { _0: "connectionEpoch", _1: new _M0DTPC14json4Json6Number(_p$2, _p$3) }, { _0: "phase", _1: new _M0DTPC14json4Json6String(phase) }, { _0: "receiptId", _1: new _M0DTPC14json4Json6String(id) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 5), undefined);
  if (phase === "recovering") {
    const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "expected_run_set_digest");
    let _p$4;
    if (_bind$7 === undefined) {
      _p$4 = "";
    } else {
      const _Some = _bind$7;
      _p$4 = _Some;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "runSetDigest", new _M0DTPC14json4Json6String(_p$4));
    const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__arr(row, "expected_run_ids_json");
    let expected_arr;
    if (_bind$8 === undefined) {
      expected_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    } else {
      const _Some = _bind$8;
      expected_arr = _Some;
    }
    _M0MPB3Map3setGsRPC14json4JsonE(out, "expectedRunIds", new _M0DTPC14json4Json5Array(expected_arr));
  } else {
    const _bind$7 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "run_set_digest");
    if (_bind$7 === undefined) {
    } else {
      const _Some = _bind$7;
      const _s = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "runSetDigest", new _M0DTPC14json4Json6String(_s));
    }
  }
  let opt_keys_buf = [_M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__jsonN5tupleS4572, _M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__jsonN5tupleS4573, _M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__jsonN5tupleS4574];
  let opt_keys_len = 3;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < opt_keys_len) {
      if (i < 0 || i >= opt_keys_len) {
        $panic();
      }
      const _bind$7 = opt_keys_buf[i];
      const _src_k = _bind$7._0;
      const _dst_k = _bind$7._1;
      const _bind$8 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, _src_k);
      if (_bind$8 === undefined) {
      } else {
        const _Some = _bind$8;
        const _s = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(out, _dst_k, new _M0DTPC14json4Json6String(_s));
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models37merge__daemon__commit__metadata__json(updates_metadata, input_metadata_json, existing_metadata_json, parsed_input_harnesses_json, parsed_existing_harnesses_json, input_harnesses_captured_ms, existing_harnesses_captured_ms) {
  let body;
  if (updates_metadata) {
    if (input_metadata_json === undefined) {
      const _bind = [];
      body = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    } else {
      const _Some = input_metadata_json;
      const _raw = _Some;
      const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(_raw);
      if (_bind === undefined) {
        const _bind$2 = [];
        body = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
      } else {
        const _Some$2 = _bind;
        body = _Some$2;
      }
    }
  } else {
    const _bind = [];
    body = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  let existing;
  if (existing_metadata_json === undefined) {
    existing = undefined;
  } else {
    const _Some = existing_metadata_json;
    const _raw = _Some;
    existing = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(_raw);
  }
  _M0MPB3Map6removeGsRPC14json4JsonE(body, "opencodeSignedInAt");
  const had_input_harnesses = _M0MPB3Map8containsGsRPC14json4JsonE(body, "harnesses");
  let has_existing_harnesses;
  if (parsed_existing_harnesses_json === undefined) {
    has_existing_harnesses = false;
  } else {
    const _Some = parsed_existing_harnesses_json;
    const _s = _Some;
    has_existing_harnesses = _s.length > 0;
  }
  let existing_harnesses_val;
  _L: {
    _L$2: {
      if (parsed_existing_harnesses_json === undefined) {
        break _L$2;
      } else {
        const _Some = parsed_existing_harnesses_json;
        const _raw = _Some;
        if (_raw.length > 0) {
          let _bind;
          let _try_err;
          _L$3: {
            _L$4: {
              const _bind$2 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(_raw, 0, _raw.length), 128, false, false);
              if (_bind$2.$tag === 1) {
                const _ok = _bind$2;
                _bind = _ok._0;
              } else {
                const _err = _bind$2;
                _try_err = _err._0;
                break _L$4;
              }
              break _L$3;
            }
            _bind = _M0DTPC14json4Json4Null__;
          }
          if (_bind.$tag === 0) {
            existing_harnesses_val = undefined;
          } else {
            existing_harnesses_val = _bind;
          }
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    existing_harnesses_val = undefined;
  }
  let input_harnesses_val;
  _L$2: {
    _L$3: {
      if (parsed_input_harnesses_json === undefined) {
        break _L$3;
      } else {
        const _Some = parsed_input_harnesses_json;
        const _raw = _Some;
        if (_raw.length > 0) {
          let _bind;
          let _try_err;
          _L$4: {
            _L$5: {
              const _bind$2 = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(_raw, 0, _raw.length), 128, false, false);
              if (_bind$2.$tag === 1) {
                const _ok = _bind$2;
                _bind = _ok._0;
              } else {
                const _err = _bind$2;
                _try_err = _err._0;
                break _L$5;
              }
              break _L$4;
            }
            _bind = _M0DTPC14json4Json4Null__;
          }
          if (_bind.$tag === 0) {
            input_harnesses_val = undefined;
          } else {
            input_harnesses_val = _bind;
          }
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    input_harnesses_val = undefined;
  }
  if (existing === undefined) {
  } else {
    const _Some = existing;
    const _ex = _Some;
    if (body.size > 0) {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_ex, "opencodeSignedInAt");
      if (_bind === undefined) {
      } else {
        const _Some$2 = _bind;
        const _v = _Some$2;
        let _tmp;
        if (_M0IP016_24default__implPB2Eq10not__equalGRPC14json4JsonE(_v, _M0DTPC14json4Json4Null__)) {
          let _tmp$2;
          const _p = "";
          if (_M0IP016_24default__implPB2Eq10not__equalGRPC14json4JsonE(_v, new _M0DTPC14json4Json6String(_p))) {
            _tmp$2 = _M0IP016_24default__implPB2Eq10not__equalGRPC14json4JsonE(_v, _M0DTPC14json4Json5False__);
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          _M0MPB3Map3setGsRPC14json4JsonE(body, "opencodeSignedInAt", _v);
        }
      }
    }
  }
  if (had_input_harnesses) {
    if (input_harnesses_val === undefined) {
      if (existing_harnesses_val === undefined) {
        _M0MPB3Map6removeGsRPC14json4JsonE(body, "harnesses");
      } else {
        const _Some = existing_harnesses_val;
        const _eh = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(body, "harnesses", _eh);
      }
    } else {
      const _Some = input_harnesses_val;
      const _ih = _Some;
      _L$3: {
        _L$4: {
          if (existing_harnesses_val === undefined) {
            break _L$4;
          } else {
            const _Some$2 = existing_harnesses_val;
            const _eh = _Some$2;
            if (existing_harnesses_captured_ms >= input_harnesses_captured_ms) {
              _M0MPB3Map3setGsRPC14json4JsonE(body, "harnesses", _eh);
            } else {
              break _L$4;
            }
          }
          break _L$3;
        }
        _M0MPB3Map3setGsRPC14json4JsonE(body, "harnesses", _ih);
      }
    }
  } else {
    if (has_existing_harnesses && body.size > 0) {
      if (existing_harnesses_val === undefined) {
      } else {
        const _Some = existing_harnesses_val;
        const _eh = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(body, "harnesses", _eh);
      }
    }
  }
  if (!_M0MPB3Map8containsGsRPC14json4JsonE(body, "machineResources") && body.size > 0) {
    if (existing === undefined) {
    } else {
      const _Some = existing;
      const _ex = _Some;
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_ex, "machineResources");
      if (_bind === undefined) {
      } else {
        const _Some$2 = _bind;
        const _v = _Some$2;
        if (_M0IP016_24default__implPB2Eq10not__equalGRPC14json4JsonE(_v, _M0DTPC14json4Json4Null__)) {
          _M0MPB3Map3setGsRPC14json4JsonE(body, "machineResources", _v);
        }
      }
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(body), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models26project__daemon__row__json(row_json, created_at_iso, updated_at_iso, unanswered_since_iso, codex_voice_failed_at_iso) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const host = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "hostname");
  let host_str;
  if (host === undefined) {
    host_str = "";
  } else {
    const _Some = host;
    host_str = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "status");
  let status;
  if (_bind$2 === undefined) {
    status = "";
  } else {
    const _Some = _bind$2;
    status = _Some;
  }
  const online = status === "online";
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "display_name");
  let display;
  if (_bind$3 === undefined) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "xmatrix-daemon-";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, host_str);
    display = _string_builder.val;
  } else {
    const _Some = _bind$3;
    display = _Some;
  }
  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__arr(row, "capabilities_json");
  let caps;
  if (_bind$4 === undefined) {
    caps = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind$4;
    caps = _Some;
  }
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(row, "metadata_json");
  let meta;
  if (_bind$5 === undefined) {
    const _bind$6 = [];
    meta = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  } else {
    const _Some = _bind$5;
    meta = _Some;
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "daemon_id");
  let _p;
  if (_bind$6 === undefined) {
    _p = "";
  } else {
    const _Some = _bind$6;
    _p = _Some;
  }
  const _tmp = { _0: "id", _1: new _M0DTPC14json4Json6String(_p) };
  const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "owner_user_id");
  let _p$2;
  if (_bind$7 === undefined) {
    _p$2 = "";
  } else {
    const _Some = _bind$7;
    _p$2 = _Some;
  }
  const _tmp$2 = { _0: "userId", _1: new _M0DTPC14json4Json6String(_p$2) };
  const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "owner_email");
  let _p$3;
  if (_bind$8 === undefined) {
    _p$3 = "";
  } else {
    const _Some = _bind$8;
    _p$3 = _Some;
  }
  const _tmp$3 = { _0: "email", _1: new _M0DTPC14json4Json6String(_p$3) };
  const _tmp$4 = { _0: "name", _1: new _M0DTPC14json4Json6String(display) };
  const _tmp$5 = { _0: "status", _1: new _M0DTPC14json4Json6String(status) };
  const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "machine_id");
  let _p$4;
  if (_bind$9 === undefined) {
    _p$4 = "";
  } else {
    const _Some = _bind$9;
    _p$4 = _Some;
  }
  const _tmp$6 = { _0: "machineId", _1: new _M0DTPC14json4Json6String(_p$4) };
  const _tmp$7 = { _0: "hostId", _1: new _M0DTPC14json4Json6String(host_str) };
  const _tmp$8 = { _0: "capabilities", _1: new _M0DTPC14json4Json5Array(caps) };
  const _tmp$9 = { _0: "metadata", _1: new _M0DTPC14json4Json6Object(meta) };
  const _bind$10 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(row, "version");
  let _p$5;
  if (_bind$10.$tag === 1) {
    const _Some = _bind$10;
    _p$5 = _Some._0;
  } else {
    _p$5 = 0;
  }
  const _p$6 = undefined;
  const _bind$11 = [_tmp, _tmp$2, _tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, _tmp$9, { _0: "version", _1: new _M0DTPC14json4Json6Number(_p$5, _p$6) }, { _0: "connectedAt", _1: new _M0DTPC14json4Json6String(created_at_iso) }, { _0: "firstSeenAt", _1: new _M0DTPC14json4Json6String(created_at_iso) }, { _0: "lastSeenAt", _1: new _M0DTPC14json4Json6String(updated_at_iso) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 13), undefined);
  if (host === undefined) {
  } else {
    const _Some = host;
    const _h = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "hostName", new _M0DTPC14json4Json6String(_h));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "hostname", new _M0DTPC14json4Json6String(_h));
  }
  const _bind$12 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "machine_name");
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _mn = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "machineName", new _M0DTPC14json4Json6String(_mn));
  }
  const _bind$13 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(row, "parent_machine_id");
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _pm = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "parentMachineId", new _M0DTPC14json4Json6String(_pm));
  }
  const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(row, "auto_assign");
  if (_bind$14 === undefined) {
  } else {
    const _Some = _bind$14;
    const _x = _Some;
    if (_x.$tag === 2) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "autoAssign", _M0DTPC14json4Json5False__);
    }
  }
  const _bind$15 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(row, "active_runs");
  if (_bind$15.$tag === 1) {
    const _Some = _bind$15;
    const _n = _Some._0;
    if (_n - _n === 0) {
      const _p$7 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "activeRuns", new _M0DTPC14json4Json6Number(_n, _p$7));
    }
  }
  if (online) {
    if (unanswered_since_iso === undefined) {
    } else {
      const _Some = unanswered_since_iso;
      const _s = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "unansweredSince", new _M0DTPC14json4Json6String(_s));
    }
    if (codex_voice_failed_at_iso === undefined) {
    } else {
      const _Some = codex_voice_failed_at_iso;
      const _s = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "codexVoiceFailedAt", new _M0DTPC14json4Json6String(_s));
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models39build__unanswered__spawn__reports__json(rows_json, owner_user_id, owner_email, machine_id, host_id, connection_epoch, spawn_detail) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(rows_json);
  let rows;
  if (_bind === undefined) {
    rows = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    rows = _Some;
  }
  const reports = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = [];
  const seen_ch = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const ch_ids = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.len) {
      _L: {
        if (i < 0 || i >= rows.len) {
          $panic();
        }
        const _bind$3 = rows.buf[i];
        if (_bind$3.$tag === 6) {
          const _Object = _bind$3;
          const _row = _Object._0;
          if (_M0IP016_24default__implPB2Eq10not__equalGOsE(_M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "command_type"), _M0FP37xmatrix7db__mbt15control__models39build__unanswered__spawn__reports__jsonN6constrS4733)) {
            break _L;
          }
          const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(_row, "payload_json");
          let issued;
          if (_bind$4 === undefined) {
            break _L;
          } else {
            const _Some = _bind$4;
            issued = _Some;
          }
          const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(issued, "launchId");
          let launch_id;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some = _bind$5;
            launch_id = _Some;
          }
          let run_id;
          _L$2: {
            _L$3: {
              const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(issued, "runId");
              if (_bind$6 === undefined) {
                break _L$3;
              } else {
                const _Some = _bind$6;
                const _s = _Some;
                if (_s.length > 0) {
                  run_id = _s;
                } else {
                  break _L$3;
                }
              }
              break _L$2;
            }
            break _L;
          }
          let channel_id;
          _L$3: {
            _L$4: {
              const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(issued, "channelId");
              if (_bind$6 === undefined) {
                break _L$4;
              } else {
                const _Some = _bind$6;
                const _s = _Some;
                if (_s.length > 0) {
                  channel_id = _s;
                } else {
                  break _L$4;
                }
              }
              break _L$3;
            }
            break _L;
          }
          const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "command_id");
          let cmd_id;
          if (_bind$6 === undefined) {
            cmd_id = "";
          } else {
            const _Some = _bind$6;
            cmd_id = _Some;
          }
          const _p = "machine_spawn_result";
          const _bind$7 = [{ _0: "type", _1: new _M0DTPC14json4Json6String(_p) }, { _0: "requestId", _1: new _M0DTPC14json4Json6String(cmd_id) }, { _0: "runId", _1: new _M0DTPC14json4Json6String(run_id) }, { _0: "channelId", _1: new _M0DTPC14json4Json6String(channel_id) }, { _0: "launchId", _1: new _M0DTPC14json4Json6String(launch_id) }, { _0: "ok", _1: _M0DTPC14json4Json5False__ }, { _0: "unanswered", _1: _M0DTPC14json4Json4True__ }, { _0: "error", _1: new _M0DTPC14json4Json6String(spawn_detail) }];
          const payload = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 8), undefined);
          const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(issued, "executionKey");
          if (_bind$8 === undefined) {
          } else {
            const _Some = _bind$8;
            const _ek = _Some;
            _M0MPB3Map3setGsRPC14json4JsonE(payload, "executionKey", new _M0DTPC14json4Json6String(_ek));
          }
          const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(issued, "instanceId");
          if (_bind$9 === undefined) {
          } else {
            const _Some = _bind$9;
            const _iid = _Some;
            _M0MPB3Map3setGsRPC14json4JsonE(payload, "instanceId", new _M0DTPC14json4Json6String(_iid));
          }
          const _tmp$2 = { _0: "runId", _1: new _M0DTPC14json4Json6String(run_id) };
          const _p$2 = "machine_spawn_result";
          const _tmp$3 = { _0: "eventType", _1: new _M0DTPC14json4Json6String(_p$2) };
          const _tmp$4 = { _0: "ownerUserId", _1: new _M0DTPC14json4Json6String(owner_user_id) };
          const _tmp$5 = { _0: "ownerEmail", _1: new _M0DTPC14json4Json6String(owner_email) };
          const _tmp$6 = { _0: "machineId", _1: new _M0DTPC14json4Json6String(machine_id) };
          const _tmp$7 = { _0: "hostId", _1: new _M0DTPC14json4Json6String(host_id) };
          const _tmp$8 = { _0: "channelId", _1: new _M0DTPC14json4Json6String(channel_id) };
          const _p$3 = undefined;
          const _bind$10 = [_tmp$2, _tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, { _0: "connectionEpoch", _1: new _M0DTPC14json4Json6Number(connection_epoch, _p$3) }, { _0: "requestId", _1: new _M0DTPC14json4Json6String(cmd_id) }, { _0: "payload", _1: new _M0DTPC14json4Json6Object(payload) }];
          const _p$4 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 10), undefined);
          _M0MPC15array5Array4pushGlE(reports, new _M0DTPC14json4Json6Object(_p$4));
          if (!_M0MPB3Map8containsGsbE(seen_ch, channel_id)) {
            _M0MPB3Map3setGsbE(seen_ch, channel_id, true);
            _M0MPC15array5Array4pushGlE(ch_ids, channel_id);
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
  return new _M0TP37xmatrix7db__mbt15control__models28UnansweredSpawnReportsResult(_M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(reports), false, 0, undefined), _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(ch_ids.buf, 0, ch_ids.len)));
}
function _M0FP37xmatrix7db__mbt15control__models31plan__machine__snapshot__routes(runs_json, received_ms, has_captured_ms, captured_ms, window_ms) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(runs_json);
  let runs;
  if (_bind === undefined) {
    runs = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    runs = _Some;
  }
  const ids = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < runs.len) {
      if (i < 0 || i >= runs.len) {
        $panic();
      }
      const _bind$2 = runs.buf[i];
      if (_bind$2.$tag === 6) {
        const _Object = _bind$2;
        const _item = _Object._0;
        const _bind$3 = _M0FP37xmatrix7db__mbt15control__models28json__get__nonempty__trimmed(_item, "runId");
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _rid = _Some;
          _M0MPC15array5Array4pushGlE(ids, _rid);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const base_ms = has_captured_ms && (captured_ms - captured_ms === 0 && captured_ms < received_ms) ? captured_ms : received_ms;
  return new _M0TP37xmatrix7db__mbt15control__models18SnapshotRoutesPlan(_M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(ids.buf, 0, ids.len)), base_ms - window_ms);
}
function _M0FP37xmatrix7db__mbt15control__models37validate__machine__status__batch__ids(control_ids, max_batch) {
  if (control_ids.length < 1 || control_ids.length > max_batch) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "Machine status batch must contain one to ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, max_batch);
    const _p$2 = " commands";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__);
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < control_ids.length) {
      const id = i >>> 0 < control_ids.length ? control_ids[i] : $oob();
      if (_M0MPB3Map8containsGsbE(seen, id)) {
        return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "Machine status batch contains duplicate commands", _M0DTPC16option6OptionGOsE4None__);
      }
      _M0MPB3Map3setGsbE(seen, id, true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models43validate__machine__issue__batch__uniqueness(control_ids, run_ids, max_batch) {
  if (control_ids.length < 1 || control_ids.length > max_batch) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "Machine command batch must contain one to ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, max_batch);
    const _p$2 = " commands";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, _string_builder.val, _M0DTPC16option6OptionGOsE4None__);
  }
  const _bind = [];
  const seen_c = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const seen_r = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < control_ids.length) {
      if (_M0MPB3Map8containsGsbE(seen_c, i >>> 0 < control_ids.length ? control_ids[i] : $oob()) || _M0MPB3Map8containsGsbE(seen_r, i >>> 0 < run_ids.length ? run_ids[i] : $oob())) {
        return _M0FP37xmatrix7db__mbt15control__models9gate__err("invalid_machine_command", 400, "Machine command batch contains duplicate identities", _M0DTPC16option6OptionGOsE4None__);
      }
      _M0MPB3Map3setGsbE(seen_c, i >>> 0 < control_ids.length ? control_ids[i] : $oob(), true);
      _M0MPB3Map3setGsbE(seen_r, i >>> 0 < run_ids.length ? run_ids[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models16ascii__to__lower(s) {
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
        const _p = _M0FP37xmatrix7db__mbt15control__models10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix7db__mbt15control__models13str__contains(haystack, needle) {
  const hlen = haystack.length;
  const nlen = needle.length;
  if (nlen === 0) {
    return true;
  }
  if (nlen > hlen) {
    return false;
  }
  const limit = hlen - nlen | 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i <= limit) {
      let matched = true;
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < nlen) {
          const _tmp$3 = i + j | 0;
          if ((_tmp$3 >>> 0 < haystack.length ? haystack.charCodeAt(_tmp$3) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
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
function _M0FP37xmatrix7db__mbt15control__models30validate__block__bounded__text(value, max_len) {
  const trimmed = _M0FP37xmatrix7db__mbt15control__models8trim__js(value);
  return trimmed.length === 0 || value.length > max_len ? undefined : trimmed;
}
function _M0FP37xmatrix7db__mbt15control__models22normalize__block__role(has_role, role, container_kind) {
  if (!has_role) {
    return container_kind === "page" ? "body" : "stream";
  }
  _L: {
    if (role === undefined) {
      break _L;
    } else {
      const _Some = role;
      const _x = _Some;
      switch (_x) {
        case "body": {
          return _M0FP37xmatrix7db__mbt15control__models22normalize__block__roleN6constrS4837;
        }
        case "stream": {
          return _M0FP37xmatrix7db__mbt15control__models22normalize__block__roleN6constrS4838;
        }
        case "pinned": {
          return _M0FP37xmatrix7db__mbt15control__models22normalize__block__roleN6constrS4839;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt15control__models33normalize__block__container__kind(value) {
  if (value === undefined) {
    return "channel";
  } else {
    const _Some = value;
    const _x = _Some;
    if (_x === "page") {
      return "page";
    } else {
      return "channel";
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models31normalize__unified__block__kind(value, container_kind) {
  _L: {
    if (value === undefined) {
      break _L;
    } else {
      const _Some = value;
      const _x = _Some;
      switch (_x) {
        case "prose": {
          return "prose";
        }
        case "heading": {
          return "heading";
        }
        case "turn": {
          return "turn";
        }
        case "fact": {
          return "fact";
        }
        case "ask": {
          return "ask";
        }
        case "command": {
          return "command";
        }
        case "program": {
          return "program";
        }
        default: {
          break _L;
        }
      }
    }
  }
  return container_kind === "page" ? "prose" : "turn";
}
function _M0FP37xmatrix7db__mbt15control__models30normalize__block__author__kind(value) {
  if (value === undefined) {
    return "user";
  } else {
    const _Some = value;
    const _x = _Some;
    switch (_x) {
      case "agent": {
        return "agent";
      }
      case "app": {
        return "app";
      }
      case "system": {
        return "system";
      }
      default: {
        return "user";
      }
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models31normalize__block__heading__slug(value) {
  if (value === undefined) {
    return undefined;
  } else {
    const _Some = value;
    const _raw = _Some;
    const t = _M0FP37xmatrix7db__mbt15control__models8trim__js(_raw);
    return t.length === 0 ? undefined : _M0FP37xmatrix7db__mbt15control__models10slice__str(t, 0, 200);
  }
}
function _M0FP37xmatrix7db__mbt15control__models26extract__block__body__text(head_revision_body, preview_body, preview_body_preview) {
  if (head_revision_body === undefined) {
    if (preview_body === undefined) {
      if (preview_body_preview === undefined) {
        return "";
      } else {
        const _Some = preview_body_preview;
        return _Some;
      }
    } else {
      const _Some = preview_body;
      return _Some;
    }
  } else {
    const _Some = head_revision_body;
    return _Some;
  }
}
function _M0FP37xmatrix7db__mbt15control__models25decide__block__actor__ref(principal_kind, principal_id, principal_label) {
  let _tmp;
  const _p = "user";
  if (!(principal_kind === _p)) {
    const _p$2 = "agent";
    _tmp = !(principal_kind === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return new _M0TP37xmatrix7db__mbt15control__models18BlockActorDecision(false, "", "", undefined, _M0FP37xmatrix7db__mbt15control__models25decide__block__actor__refN6constrS4867, 403, _M0FP37xmatrix7db__mbt15control__models25decide__block__actor__refN6constrS4868);
  }
  let id;
  if (principal_id === undefined) {
    id = "";
  } else {
    const _Some = principal_id;
    id = _Some;
  }
  let label;
  _L: {
    _L$2: {
      if (principal_label === undefined) {
        break _L$2;
      } else {
        const _Some = principal_label;
        const _s = _Some;
        if (_s.length > 0) {
          label = _M0FP37xmatrix7db__mbt15control__models10slice__str(_s, 0, 200);
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    label = undefined;
  }
  return new _M0TP37xmatrix7db__mbt15control__models18BlockActorDecision(true, principal_kind, id, label, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models26clamp__block__query__limit(has_limit, limit, default_limit, max_limit) {
  const raw = has_limit && limit - limit === 0 ? _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(limit)) : default_limit;
  return raw < 1 ? 1 : raw > max_limit ? max_limit : raw;
}
function _M0FP37xmatrix7db__mbt15control__models27parse__block__search__terms(query, max_terms) {
  const lower = _M0FP37xmatrix7db__mbt15control__models16ascii__to__lower(_M0FP37xmatrix7db__mbt15control__models8trim__js(query));
  const len = lower.length;
  const out = new _M0TPB5ArrayGsE([], 0);
  let i = 0;
  while (true) {
    if (i < len && out.len < max_terms) {
      while (true) {
        let _tmp;
        if (i < len) {
          const _tmp$2 = i;
          _tmp = _M0FP37xmatrix7db__mbt15control__models10is__js__ws(_tmp$2 >>> 0 < lower.length ? lower.charCodeAt(_tmp$2) : $oob());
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
          _tmp = !_M0FP37xmatrix7db__mbt15control__models10is__js__ws(_tmp$2 >>> 0 < lower.length ? lower.charCodeAt(_tmp$2) : $oob());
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
        _M0MPC15array5Array4pushGlE(out, _M0FP37xmatrix7db__mbt15control__models10slice__str(lower, start, i));
      }
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix7db__mbt15control__models30filter__block__search__indices(bodies, terms, limit) {
  const out = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < bodies.length && out.len < limit) {
      const hay = _M0FP37xmatrix7db__mbt15control__models16ascii__to__lower(i >>> 0 < bodies.length ? bodies[i] : $oob());
      let matched = true;
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < terms.length) {
          if (!_M0FP37xmatrix7db__mbt15control__models13str__contains(hay, j >>> 0 < terms.length ? terms[j] : $oob())) {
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
        _M0MPC15array5Array4pushGiE(out, i);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix7db__mbt15control__models21exposure__level__rank(level) {
  switch (level) {
    case "restricted": {
      return 0;
    }
    case "open": {
      return 1;
    }
    case "guest_shared": {
      return 2;
    }
    case "public": {
      return 3;
    }
    default: {
      return 3;
    }
  }
}
function _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__widening(from_level, from_kind, to_level, to_kind, to_published, to_has_guests, from_grantees, to_grantees) {
  if (_M0FP37xmatrix7db__mbt15control__models21exposure__level__rank(to_level) > _M0FP37xmatrix7db__mbt15control__models21exposure__level__rank(from_level)) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, from_level);
    const _p = "_to_";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, to_level);
    return new _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(true, _string_builder.val);
  }
  if (from_level === "restricted" && to_level === "restricted") {
    if (!(from_kind === to_kind)) {
      return _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4905;
    }
    if (to_published || to_has_guests) {
      return _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4907;
    }
    const _bind = [];
    const from_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < from_grantees.length) {
        _M0MPB3Map3setGsbE(from_set, i >>> 0 < from_grantees.length ? from_grantees[i] : $oob(), true);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < to_grantees.length) {
        if (!_M0MPB3Map8containsGsbE(from_set, i >>> 0 < to_grantees.length ? to_grantees[i] : $oob())) {
          return _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4909;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(false, undefined);
  }
  if (from_level === "guest_shared" && to_level === "guest_shared") {
    const _bind = [];
    const from_guests = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < from_grantees.length) {
        _M0MPB3Map3setGsbE(from_guests, i >>> 0 < from_grantees.length ? from_grantees[i] : $oob(), true);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < to_grantees.length) {
        if (!_M0MPB3Map8containsGsbE(from_guests, i >>> 0 < to_grantees.length ? to_grantees[i] : $oob())) {
          return _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__wideningN6recordS4911;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return new _M0TP37xmatrix7db__mbt15control__models22ExposureWideningResult(false, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models33classify__page__exposure__profile(is_open, is_published, has_nearest_restricted, grant_keys, guest_emails) {
  const has_guests = guest_emails.length > 0;
  if (!is_open && has_nearest_restricted) {
    const keys = new _M0TPB5ArrayGsE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < grant_keys.length) {
        _M0MPC15array5Array4pushGlE(keys, i >>> 0 < grant_keys.length ? grant_keys[i] : $oob());
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < guest_emails.length) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "guest:";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < guest_emails.length ? guest_emails[i] : $oob());
        _M0MPC15array5Array4pushGlE(keys, _string_builder.val);
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0TP37xmatrix7db__mbt15control__models21ExposureProfileResult("restricted", true, false, has_guests, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(keys.buf, 0, keys.len)));
  }
  const guests = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < guest_emails.length) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "guest:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, i >>> 0 < guest_emails.length ? guest_emails[i] : $oob());
      _M0MPC15array5Array4pushGlE(guests, _string_builder.val);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const level = is_published ? "public" : has_guests ? "guest_shared" : "open";
  return new _M0TP37xmatrix7db__mbt15control__models21ExposureProfileResult(level, false, is_published, has_guests, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(guests.buf, 0, guests.len)));
}
function _M0FP37xmatrix7db__mbt15control__models33resolve__page__restriction__chain(page_ids, parent_page_ids, access_modes, target_page_id) {
  const _bind = [];
  const idx_by_id = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < page_ids.length) {
      _M0MPB3Map3setGsiE(idx_by_id, i >>> 0 < page_ids.length ? page_ids[i] : $oob(), i);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!_M0MPB3Map8containsGsiE(idx_by_id, target_page_id)) {
    const _bind$2 = [];
    return new _M0TP37xmatrix7db__mbt15control__models26PageRestrictionChainResult(false, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(_bind$2, 0, 0)), undefined);
  }
  const chain = new _M0TPB5ArrayGsE([], 0);
  let nearest = undefined;
  let cur = target_page_id;
  let depth = 0;
  while (true) {
    if (depth <= 64) {
      const _bind$2 = cur;
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _pid = _Some;
        const _bind$3 = _M0MPB3Map3getGsiE(idx_by_id, _pid);
        if (_bind$3 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$3;
          const _idx = _Some$2;
          _M0MPC15array5Array4pushGlE(chain, _pid);
          if ((_idx >>> 0 < access_modes.length ? access_modes[_idx] : $oob()) === "restricted") {
            nearest = _pid;
            break;
          }
          const parent = _idx >>> 0 < parent_page_ids.length ? parent_page_ids[_idx] : $oob();
          cur = parent.length > 0 ? parent : undefined;
        }
      }
      depth = depth + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt15control__models26PageRestrictionChainResult(true, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(chain.buf, 0, chain.len)), nearest);
}
function _M0FP37xmatrix7db__mbt15control__models28decide__place__block__policy(home_can_read, target_can_read, target_can_write, is_same_as_home, already_active, active_count, max_cross_placements) {
  if (!home_can_read) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("block_not_found", 404, "Block not found", _M0DTPC16option6OptionGOsE4None__);
  }
  if (!target_can_read) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("container_not_found", 404, "Target container not found", _M0DTPC16option6OptionGOsE4None__);
  }
  if (!target_can_write) {
    return _M0FP37xmatrix7db__mbt15control__models9gate__err("container_write_forbidden", 403, "Write permission on target container is required", _M0DTPC16option6OptionGOsE4None__);
  }
  if (!is_same_as_home && (!already_active && active_count >= max_cross_placements)) {
    const _p = max_cross_placements + 0;
    const _p$2 = undefined;
    const _bind = [{ _0: "limit", _1: new _M0DTPC14json4Json6Number(_p, _p$2) }];
    const detail = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 1), undefined);
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p$3 = "A block can be placed in at most ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, max_cross_placements);
    const _p$4 = " non-home containers";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    return _M0FP37xmatrix7db__mbt15control__models17gate__err_2einner("block_placement_limit_exceeded", 409, _string_builder.val, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(detail), false, 0, undefined));
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__access(old_can_read, old_can_write, new_can_read, new_can_write, is_same_container) {
  if (!old_can_read) {
    return _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4983;
  }
  if (!old_can_write) {
    return _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4986;
  }
  if (!new_can_read) {
    return _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4989;
  }
  if (!new_can_write) {
    return _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__accessN6recordS4992;
  }
  return new _M0TP37xmatrix7db__mbt15control__models22TransferAccessDecision(true, is_same_container, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models42decide__transfer__home__widening__and__cap(widens, reason, from_level, to_level, old_is_admin, confirmed, keep_in_old_home, active_count, old_has_row, max_cross_placements) {
  if (widens) {
    const _tmp = { _0: "widensExposure", _1: _M0DTPC14json4Json4True__ };
    let _tmp$2;
    if (reason === undefined) {
      _tmp$2 = _M0DTPC14json4Json4Null__;
    } else {
      const _Some = reason;
      const _r = _Some;
      _tmp$2 = new _M0DTPC14json4Json6String(_r);
    }
    const _bind = [_tmp, { _0: "reason", _1: _tmp$2 }, { _0: "fromLevel", _1: new _M0DTPC14json4Json6String(from_level) }, { _0: "toLevel", _1: new _M0DTPC14json4Json6String(to_level) }];
    const detail = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 4), undefined);
    const detail_str = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(detail), false, 0, undefined);
    if (!old_is_admin) {
      return _M0FP37xmatrix7db__mbt15control__models17gate__err_2einner("transfer_home_admin_required", 403, "Transferring this block to a wider-access container requires confirmation by a home container admin", detail_str);
    }
    if (!confirmed) {
      return _M0FP37xmatrix7db__mbt15control__models17gate__err_2einner("transfer_home_confirmation_required", 409, "Transferring this block widens its access surface; pass confirmExposureWidening: true to confirm", detail_str);
    }
  }
  if (keep_in_old_home) {
    const projected = active_count + (old_has_row ? 0 : 1) | 0;
    if (projected > max_cross_placements) {
      const _p = max_cross_placements + 0;
      const _p$2 = undefined;
      const _bind = [{ _0: "limit", _1: new _M0DTPC14json4Json6Number(_p, _p$2) }];
      const detail = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 1), undefined);
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p$3 = "Transferring home while keeping old placement exceeds the ";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, max_cross_placements);
      const _p$4 = "-placement cap";
      _string_builder.val = `${_string_builder.val}${_p$4}`;
      return _M0FP37xmatrix7db__mbt15control__models17gate__err_2einner("block_placement_limit_exceeded", 409, _string_builder.val, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(detail), false, 0, undefined));
    }
  }
  return _M0FP37xmatrix7db__mbt15control__models8gate__ok();
}
function _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policy(view_can_read, home_can_read, is_home_container, is_placed_in_view, home_can_write, home_container_id, home_container_kind, block_kind, author_kind, author_id, actor_kind, actor_id, has_expected_version, expected_version, current_version, principal_kind, agent_suggest_only) {
  if (!view_can_read) {
    return new _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(false, "", _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5017, 404, _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5018, undefined);
  }
  if (!home_can_read) {
    return new _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(false, "", _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5019, 404, _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5020, undefined);
  }
  if (!is_home_container && !is_placed_in_view) {
    return new _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(false, "", _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5021, 404, _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5022, undefined);
  }
  if (!home_can_write) {
    const _bind = [{ _0: "homeContainerId", _1: new _M0DTPC14json4Json6String(home_container_id) }, { _0: "homeContainerKind", _1: new _M0DTPC14json4Json6String(home_container_kind) }];
    const detail = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 2), undefined);
    return new _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(false, "", _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5023, 403, _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5024, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(detail), false, 0, undefined));
  }
  if (block_kind === "turn" && (!(author_kind === actor_kind) || !(author_id === actor_id))) {
    return new _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(false, "", _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5025, 403, _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5026, undefined);
  }
  if (has_expected_version && expected_version !== current_version) {
    const _p = undefined;
    const _bind = [{ _0: "currentVersion", _1: new _M0DTPC14json4Json6Number(current_version, _p) }];
    const detail = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 1), undefined);
    return new _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(false, "", _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5027, 409, _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policyN6constrS5028, _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(detail), false, 0, undefined));
  }
  const mode = principal_kind === "agent" && (home_container_kind === "page" && agent_suggest_only) ? "suggestion" : "edit";
  return new _M0TP37xmatrix7db__mbt15control__models23EditBlockPolicyDecision(true, mode, undefined, 200, undefined, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models27decide__container__position(after_block_id, under_block_id, local_sequence, max_pos, tail_pos, target_found, target_pos, target_parent_id, target_block_id_row, between_pos) {
  if (after_block_id === undefined) {
    if (under_block_id === undefined) {
      let position;
      _L: {
        _L$2: {
          if (max_pos === undefined) {
            break _L$2;
          } else {
            const _Some = max_pos;
            const _mp = _Some;
            if (_M0FP37xmatrix7db__mbt15control__models17str__compare__lex(_mp, tail_pos) >= 0) {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _mp);
              const _p = ".5";
              _string_builder.val = `${_string_builder.val}${_p}`;
              position = _string_builder.val;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        position = tail_pos;
      }
      return new _M0TP37xmatrix7db__mbt15control__models25ContainerPositionDecision(true, position, undefined, local_sequence, undefined, undefined, undefined, 200, undefined);
    }
  } else {
    if (under_block_id === undefined) {
    } else {
      return new _M0TP37xmatrix7db__mbt15control__models25ContainerPositionDecision(false, "", undefined, local_sequence, undefined, undefined, _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5051, 400, _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5052);
    }
  }
  const mode = under_block_id === undefined ? "after" : "under";
  let target_id;
  if (under_block_id === undefined) {
    if (after_block_id === undefined) {
      target_id = "";
    } else {
      const _Some = after_block_id;
      target_id = _Some;
    }
  } else {
    const _Some = under_block_id;
    target_id = _Some;
  }
  if (!target_found) {
    return new _M0TP37xmatrix7db__mbt15control__models25ContainerPositionDecision(false, "", undefined, local_sequence, undefined, undefined, _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5053, 400, _M0FP37xmatrix7db__mbt15control__models27decide__container__positionN6constrS5054);
  }
  let tpos;
  if (target_pos === undefined) {
    tpos = "";
  } else {
    const _Some = target_pos;
    tpos = _Some;
  }
  let parent_block_id;
  if (mode === "under") {
    if (target_parent_id === undefined) {
      parent_block_id = target_block_id_row;
    } else {
      const _Some = target_parent_id;
      const _p = _Some;
      parent_block_id = _p;
    }
  } else {
    parent_block_id = target_parent_id;
  }
  let position;
  if (between_pos === undefined) {
    if (_M0FP37xmatrix7db__mbt15control__models17str__compare__lex(tail_pos, tpos) > 0) {
      position = tail_pos;
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, tpos);
      const _p = ".5";
      _string_builder.val = `${_string_builder.val}${_p}`;
      position = _string_builder.val;
    }
  } else {
    const _Some = between_pos;
    position = _Some;
  }
  return new _M0TP37xmatrix7db__mbt15control__models25ContainerPositionDecision(true, position, parent_block_id, local_sequence, mode, target_id, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models33can__edit__placed__block__content(home_can_write, block_kind, principal_kind, principal_id, author_kind, author_id) {
  if (!home_can_write) {
    return false;
  }
  const _p = "turn";
  if (!(block_kind === _p)) {
    return true;
  }
  if (principal_id === undefined) {
    return false;
  } else {
    const _Some = principal_id;
    const _pid = _Some;
    return (principal_kind === "user" || principal_kind === "agent") && (author_kind === principal_kind && author_id === _pid);
  }
}
function _M0FP37xmatrix7db__mbt15control__models20intersect__user__ids(left, right) {
  const _bind = [];
  const right_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < right.length) {
      _M0MPB3Map3setGsbE(right_set, i >>> 0 < right.length ? right[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < left.length) {
      if (_M0MPB3Map8containsGsbE(right_set, i >>> 0 < left.length ? left[i] : $oob())) {
        _M0MPC15array5Array4pushGlE(out, i >>> 0 < left.length ? left[i] : $oob());
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
}
function _M0FP37xmatrix7db__mbt15control__models29project__placement__row__json(row_json, placed_at_iso, updated_at_iso, removed_at_iso) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "space_id");
  let _p;
  if (_bind$2 === undefined) {
    _p = "";
  } else {
    const _Some = _bind$2;
    _p = _Some;
  }
  const _tmp = { _0: "spaceId", _1: new _M0DTPC14json4Json6String(_p) };
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "container_id");
  let _p$2;
  if (_bind$3 === undefined) {
    _p$2 = "";
  } else {
    const _Some = _bind$3;
    _p$2 = _Some;
  }
  const _tmp$2 = { _0: "containerId", _1: new _M0DTPC14json4Json6String(_p$2) };
  const _p$3 = _M0FP37xmatrix7db__mbt15control__models33normalize__block__container__kind(_M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "container_kind"));
  const _tmp$3 = { _0: "containerKind", _1: new _M0DTPC14json4Json6String(_p$3) };
  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "block_id");
  let _p$4;
  if (_bind$4 === undefined) {
    _p$4 = "";
  } else {
    const _Some = _bind$4;
    _p$4 = _Some;
  }
  const _tmp$4 = { _0: "blockId", _1: new _M0DTPC14json4Json6String(_p$4) };
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "home_container_id");
  let _p$5;
  if (_bind$5 === undefined) {
    _p$5 = "";
  } else {
    const _Some = _bind$5;
    _p$5 = _Some;
  }
  const _tmp$5 = { _0: "homeContainerId", _1: new _M0DTPC14json4Json6String(_p$5) };
  const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "position");
  let _p$6;
  if (_bind$6 === undefined) {
    _p$6 = "";
  } else {
    const _Some = _bind$6;
    _p$6 = _Some;
  }
  const _tmp$6 = { _0: "position", _1: new _M0DTPC14json4Json6String(_p$6) };
  const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "parent_block_id");
  let _tmp$7;
  if (_bind$7 === undefined) {
    _tmp$7 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$7;
    const _s = _Some;
    _tmp$7 = new _M0DTPC14json4Json6String(_s);
  }
  const _tmp$8 = { _0: "parentBlockId", _1: _tmp$7 };
  const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "role");
  let _p$7;
  if (_bind$8 === undefined) {
    _p$7 = "stream";
  } else {
    const _Some = _bind$8;
    _p$7 = _Some;
  }
  const _tmp$9 = { _0: "role", _1: new _M0DTPC14json4Json6String(_p$7) };
  const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(row, "local_sequence");
  let _p$8;
  if (_bind$9.$tag === 1) {
    const _Some = _bind$9;
    _p$8 = _Some._0;
  } else {
    _p$8 = 0;
  }
  const _p$9 = undefined;
  const _tmp$10 = { _0: "localSequence", _1: new _M0DTPC14json4Json6Number(_p$8, _p$9) };
  const _bind$10 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "heading_slug");
  let _tmp$11;
  if (_bind$10 === undefined) {
    _tmp$11 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$10;
    const _s = _Some;
    _tmp$11 = new _M0DTPC14json4Json6String(_s);
  }
  const _tmp$12 = { _0: "headingSlug", _1: _tmp$11 };
  const _tmp$13 = { _0: "placedAt", _1: new _M0DTPC14json4Json6String(placed_at_iso) };
  const _tmp$14 = { _0: "updatedAt", _1: new _M0DTPC14json4Json6String(updated_at_iso) };
  let _tmp$15;
  if (removed_at_iso === undefined) {
    _tmp$15 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = removed_at_iso;
    const _s = _Some;
    _tmp$15 = new _M0DTPC14json4Json6String(_s);
  }
  const _bind$11 = [_tmp, _tmp$2, _tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$8, _tmp$9, _tmp$10, _tmp$12, _tmp$13, _tmp$14, { _0: "removedAt", _1: _tmp$15 }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 13), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, k) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, k);
  if (_bind === undefined) {
    return _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind;
    const _s = _Some;
    return new _M0DTPC14json4Json6String(_s);
  }
}
function _M0FP37xmatrix7db__mbt15control__models25project__event__row__json(row_json, occurred_at_iso) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return "{}";
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "space_id");
  let _p;
  if (_bind$2 === undefined) {
    _p = "";
  } else {
    const _Some = _bind$2;
    _p = _Some;
  }
  const _tmp = { _0: "spaceId", _1: new _M0DTPC14json4Json6String(_p) };
  const _bind$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "event_id");
  let _p$2;
  if (_bind$3 === undefined) {
    _p$2 = "";
  } else {
    const _Some = _bind$3;
    _p$2 = _Some;
  }
  const _tmp$2 = { _0: "eventId", _1: new _M0DTPC14json4Json6String(_p$2) };
  const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "container_id");
  let _p$3;
  if (_bind$4 === undefined) {
    _p$3 = "";
  } else {
    const _Some = _bind$4;
    _p$3 = _Some;
  }
  const _tmp$3 = { _0: "containerId", _1: new _M0DTPC14json4Json6String(_p$3) };
  const _p$4 = _M0FP37xmatrix7db__mbt15control__models33normalize__block__container__kind(_M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "container_kind"));
  const _tmp$4 = { _0: "containerKind", _1: new _M0DTPC14json4Json6String(_p$4) };
  const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "block_id");
  let _p$5;
  if (_bind$5 === undefined) {
    _p$5 = "";
  } else {
    const _Some = _bind$5;
    _p$5 = _Some;
  }
  const _tmp$5 = { _0: "blockId", _1: new _M0DTPC14json4Json6String(_p$5) };
  const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "event_kind");
  let _p$6;
  if (_bind$6 === undefined) {
    _p$6 = "";
  } else {
    const _Some = _bind$6;
    _p$6 = _Some;
  }
  const _tmp$6 = { _0: "eventKind", _1: new _M0DTPC14json4Json6String(_p$6) };
  const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "actor_kind");
  let _p$7;
  if (_bind$7 === undefined) {
    _p$7 = "";
  } else {
    const _Some = _bind$7;
    _p$7 = _Some;
  }
  const _tmp$7 = { _0: "actorKind", _1: new _M0DTPC14json4Json6String(_p$7) };
  const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(row, "actor_id");
  let _p$8;
  if (_bind$8 === undefined) {
    _p$8 = "";
  } else {
    const _Some = _bind$8;
    _p$8 = _Some;
  }
  const _tmp$8 = { _0: "actorId", _1: new _M0DTPC14json4Json6String(_p$8) };
  const _tmp$9 = { _0: "fromPosition", _1: _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, "from_position") };
  const _tmp$10 = { _0: "fromParentBlockId", _1: _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, "from_parent_block_id") };
  const _tmp$11 = { _0: "toPosition", _1: _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, "to_position") };
  const _tmp$12 = { _0: "toParentBlockId", _1: _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, "to_parent_block_id") };
  const _tmp$13 = { _0: "targetKind", _1: _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, "target_kind") };
  const _tmp$14 = { _0: "targetBlockId", _1: _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, "target_block_id") };
  const _tmp$15 = { _0: "revertedEventId", _1: _M0FP37xmatrix7db__mbt15control__models25project__event__row__jsonN13str__or__nullS5130(row, "reverted_event_id") };
  const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__arr(row, "moved_children_json");
  let _tmp$16;
  if (_bind$9 === undefined) {
    _tmp$16 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$9;
    const _a = _Some;
    _tmp$16 = new _M0DTPC14json4Json5Array(_a);
  }
  const _bind$10 = [_tmp, _tmp$2, _tmp$3, _tmp$4, _tmp$5, _tmp$6, _tmp$7, _tmp$8, _tmp$9, _tmp$10, _tmp$11, _tmp$12, _tmp$13, _tmp$14, _tmp$15, { _0: "movedChildren", _1: _tmp$16 }, { _0: "occurredAt", _1: new _M0DTPC14json4Json6String(occurred_at_iso) }];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 17), undefined);
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(out), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__jsonN13str__or__nullS5160(_row, k) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, k);
  if (_bind === undefined) {
    return _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind;
    const _s = _Some;
    return new _M0DTPC14json4Json6String(_s);
  }
}
function _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__json(rows_json, container_can_write, home_access_json, principal_kind, principal_id) {
  const _bind = _M0FP37xmatrix7db__mbt15control__models16parse__json__arr(rows_json);
  let rows;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    rows = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt15control__models16parse__json__obj(home_access_json);
  let access_map;
  if (_bind$2 === undefined) {
    const _bind$3 = [];
    access_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  } else {
    const _Some = _bind$2;
    access_map = _Some;
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rows.len) {
      _L: {
        if (i < 0 || i >= rows.len) {
          $panic();
        }
        const _bind$3 = rows.buf[i];
        if (_bind$3.$tag === 6) {
          const _Object = _bind$3;
          const _row = _Object._0;
          const _bind$4 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "home_container_id");
          let home_id;
          if (_bind$4 === undefined) {
            home_id = "";
          } else {
            const _Some = _bind$4;
            home_id = _Some;
          }
          const _bind$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(access_map, home_id);
          let ha;
          if (_bind$5 === undefined) {
            break _L;
          } else {
            const _Some = _bind$5;
            ha = _Some;
          }
          if (!_M0FP37xmatrix7db__mbt15control__models15json__get__bool(ha, "canRead")) {
            break _L;
          }
          const _bind$6 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "block_container_kind");
          let home_kind_raw;
          if (_bind$6 === undefined) {
            home_kind_raw = _M0FP37xmatrix7db__mbt15control__models14json__get__str(ha, "containerKind");
          } else {
            const _Some = _bind$6;
            const _s = _Some;
            home_kind_raw = _s;
          }
          const home_kind = _M0FP37xmatrix7db__mbt15control__models33normalize__block__container__kind(home_kind_raw);
          const block_kind = _M0FP37xmatrix7db__mbt15control__models31normalize__unified__block__kind(_M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "block_kind"), home_kind);
          const _bind$7 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "author_kind");
          let author_kind_raw;
          if (_bind$7 === undefined) {
            author_kind_raw = "";
          } else {
            const _Some = _bind$7;
            author_kind_raw = _Some;
          }
          const _bind$8 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "author_id");
          let author_id;
          if (_bind$8 === undefined) {
            author_id = "";
          } else {
            const _Some = _bind$8;
            author_id = _Some;
          }
          const _bind$9 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "container_id");
          let container_id;
          if (_bind$9 === undefined) {
            container_id = "";
          } else {
            const _Some = _bind$9;
            container_id = _Some;
          }
          const preview = _M0FP37xmatrix7db__mbt15control__models14json__get__obj(_row, "preview_json");
          const _tmp$2 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "head_revision_body");
          let _tmp$3;
          if (preview === undefined) {
            _tmp$3 = undefined;
          } else {
            const _Some = preview;
            const _p = _Some;
            _tmp$3 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_p, "body");
          }
          const _tmp$4 = _tmp$3;
          let _tmp$5;
          if (preview === undefined) {
            _tmp$5 = undefined;
          } else {
            const _Some = preview;
            const _p = _Some;
            _tmp$5 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_p, "bodyPreview");
          }
          const body = _M0FP37xmatrix7db__mbt15control__models26extract__block__body__text(_tmp$2, _tmp$4, _tmp$5);
          const _bind$10 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "block_id");
          let _p;
          if (_bind$10 === undefined) {
            _p = "";
          } else {
            const _Some = _bind$10;
            _p = _Some;
          }
          const _tmp$6 = { _0: "blockId", _1: new _M0DTPC14json4Json6String(_p) };
          const _tmp$7 = { _0: "containerId", _1: new _M0DTPC14json4Json6String(container_id) };
          const _p$2 = _M0FP37xmatrix7db__mbt15control__models33normalize__block__container__kind(_M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "container_kind"));
          const _tmp$8 = { _0: "containerKind", _1: new _M0DTPC14json4Json6String(_p$2) };
          const _tmp$9 = { _0: "homeContainerId", _1: new _M0DTPC14json4Json6String(home_id) };
          const _tmp$10 = { _0: "homeContainerKind", _1: new _M0DTPC14json4Json6String(home_kind) };
          const _p$3 = !(home_id === container_id);
          const _tmp$11 = { _0: "isExternalPlacement", _1: _p$3 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ };
          const _tmp$12 = { _0: "blockKind", _1: new _M0DTPC14json4Json6String(block_kind) };
          const _bind$11 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(_row, "entity_version");
          let _p$4;
          if (_bind$11.$tag === 1) {
            const _Some = _bind$11;
            _p$4 = _Some._0;
          } else {
            _p$4 = 0;
          }
          const _p$5 = undefined;
          const _tmp$13 = { _0: "entityVersion", _1: new _M0DTPC14json4Json6Number(_p$4, _p$5) };
          const _bind$12 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "content_hash");
          let _p$6;
          if (_bind$12 === undefined) {
            _p$6 = "";
          } else {
            const _Some = _bind$12;
            _p$6 = _Some;
          }
          const _tmp$14 = { _0: "contentHash", _1: new _M0DTPC14json4Json6String(_p$6) };
          const _tmp$15 = { _0: "body", _1: new _M0DTPC14json4Json6String(body) };
          const _tmp$16 = { _0: "payloadBundleBase64", _1: _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__jsonN13str__or__nullS5160(_row, "payload_bundle_base64") };
          const _p$7 = _M0FP37xmatrix7db__mbt15control__models30normalize__block__author__kind(author_kind_raw);
          const _tmp$17 = { _0: "authorKind", _1: new _M0DTPC14json4Json6String(_p$7) };
          const _tmp$18 = { _0: "authorId", _1: new _M0DTPC14json4Json6String(author_id) };
          const _bind$13 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "position");
          let _p$8;
          if (_bind$13 === undefined) {
            _p$8 = "";
          } else {
            const _Some = _bind$13;
            _p$8 = _Some;
          }
          const _tmp$19 = { _0: "position", _1: new _M0DTPC14json4Json6String(_p$8) };
          const _tmp$20 = { _0: "parentBlockId", _1: _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__jsonN13str__or__nullS5160(_row, "parent_block_id") };
          const _bind$14 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "role");
          let _p$9;
          if (_bind$14 === undefined) {
            _p$9 = "stream";
          } else {
            const _Some = _bind$14;
            _p$9 = _Some;
          }
          const _tmp$21 = { _0: "role", _1: new _M0DTPC14json4Json6String(_p$9) };
          const _bind$15 = _M0FP37xmatrix7db__mbt15control__models14json__get__num(_row, "local_sequence");
          let _p$10;
          if (_bind$15.$tag === 1) {
            const _Some = _bind$15;
            _p$10 = _Some._0;
          } else {
            _p$10 = 0;
          }
          const _p$11 = undefined;
          const _tmp$22 = { _0: "localSequence", _1: new _M0DTPC14json4Json6Number(_p$10, _p$11) };
          const _tmp$23 = { _0: "headingSlug", _1: _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__jsonN13str__or__nullS5160(_row, "heading_slug") };
          const _bind$16 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "placed_at");
          let _p$12;
          if (_bind$16 === undefined) {
            _p$12 = "";
          } else {
            const _Some = _bind$16;
            _p$12 = _Some;
          }
          const _tmp$24 = { _0: "placedAt", _1: new _M0DTPC14json4Json6String(_p$12) };
          const _bind$17 = _M0FP37xmatrix7db__mbt15control__models14json__get__str(_row, "updated_at");
          let _p$13;
          if (_bind$17 === undefined) {
            _p$13 = "";
          } else {
            const _Some = _bind$17;
            _p$13 = _Some;
          }
          const _tmp$25 = { _0: "updatedAt", _1: new _M0DTPC14json4Json6String(_p$13) };
          const _tmp$26 = { _0: "editedAt", _1: _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__jsonN13str__or__nullS5160(_row, "edited_at") };
          const _tmp$27 = { _0: "recalledAt", _1: _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__jsonN13str__or__nullS5160(_row, "recalled_at") };
          const _p$14 = _M0FP37xmatrix7db__mbt15control__models33can__edit__placed__block__content(_M0FP37xmatrix7db__mbt15control__models15json__get__bool(ha, "canWrite"), block_kind, principal_kind, principal_id, author_kind_raw, author_id);
          const _bind$18 = [_tmp$6, _tmp$7, _tmp$8, _tmp$9, _tmp$10, _tmp$11, _tmp$12, _tmp$13, _tmp$14, _tmp$15, _tmp$16, _tmp$17, _tmp$18, _tmp$19, _tmp$20, _tmp$21, _tmp$22, _tmp$23, _tmp$24, _tmp$25, _tmp$26, _tmp$27, { _0: "canEditContent", _1: _p$14 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ }, { _0: "canMoveOrUnplace", _1: container_can_write ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__ }];
          const view = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$18, 0, 24), undefined);
          _M0MPC15array5Array4pushGlE(out, new _M0DTPC14json4Json6Object(view));
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(out), false, 0, undefined);
}
export { _M0FP37xmatrix7db__mbt15control__models28validate__space__page__limit as validateSpacePageLimit, _M0FP37xmatrix7db__mbt15control__models34validate__space__expected__version as validateSpaceExpectedVersion, _M0FP37xmatrix7db__mbt15control__models36compute__channel__name__storage__key as computeChannelNameStorageKey, _M0FP37xmatrix7db__mbt15control__models31validate__space__invite__limits as validateSpaceInviteLimits, _M0FP37xmatrix7db__mbt15control__models35validate__metadata__history__bounds as validateMetadataHistoryBounds, _M0FP37xmatrix7db__mbt15control__models29normalize__space__flow__limit as normalizeSpaceFlowLimit, _M0FP37xmatrix7db__mbt15control__models31decide__space__mutation__policy as decideSpaceMutationPolicy, _M0FP37xmatrix7db__mbt15control__models28collect__sorted__unique__ids as collectSortedUniqueIds, _M0FP37xmatrix7db__mbt15control__models30decide__space__restore__policy as decideSpaceRestorePolicy, _M0FP37xmatrix7db__mbt15control__models29merge__space__deletions__json as mergeSpaceDeletionsJson, _M0FP37xmatrix7db__mbt15control__models32decide__member__creation__policy as decideMemberCreationPolicy, _M0FP37xmatrix7db__mbt15control__models31decide__space__member__mutation as decideSpaceMemberMutation, _M0FP37xmatrix7db__mbt15control__models33decide__channel__access__mutation as decideChannelAccessMutation, _M0FP37xmatrix7db__mbt15control__models29decide__accept__space__invite as decideAcceptSpaceInvite, _M0FP37xmatrix7db__mbt15control__models25decide__join__open__space as decideJoinOpenSpace, _M0FP37xmatrix7db__mbt15control__models37decide__channel__configure__preflight as decideChannelConfigurePreflight, _M0FP37xmatrix7db__mbt15control__models37apply__channel__metadata__patch__json as applyChannelMetadataPatchJson, _M0FP37xmatrix7db__mbt15control__models28verify__move__tree__snapshot as verifyMoveTreeSnapshot, _M0FP37xmatrix7db__mbt15control__models34decide__transfer__proposal__replay as decideTransferProposalReplay, _M0FP37xmatrix7db__mbt15control__models34decide__membership__route__payload as decideMembershipRoutePayload, _M0FP37xmatrix7db__mbt15control__models35build__archive__stop__targets__json as buildArchiveStopTargetsJson, _M0FP37xmatrix7db__mbt15control__models22serialize__space__json as serializeSpaceJson, _M0FP37xmatrix7db__mbt15control__models40partition__channel__public__routes__json as partitionChannelPublicRoutesJson, _M0FP37xmatrix7db__mbt15control__models41extract__deleted__channel__versions__json as extractDeletedChannelVersionsJson, _M0FP37xmatrix7db__mbt15control__models24serialize__channel__json as serializeChannelJson, _M0FP37xmatrix7db__mbt15control__models31decide__create__channel__checks as decideCreateChannelChecks, _M0FP37xmatrix7db__mbt15control__models36decide__cross__space__transfer__gate as decideCrossSpaceTransferGate, _M0FP37xmatrix7db__mbt15control__models35project__join__requests__page__json as projectJoinRequestsPageJson, _M0FP37xmatrix7db__mbt15control__models27project__space__flows__json as projectSpaceFlowsJson, _M0FP37xmatrix7db__mbt15control__models26utf8__prefix__upper__bound as utf8PrefixUpperBound, _M0FP37xmatrix7db__mbt15control__models21is__full__sha256__hex as isFullSha256Hex, _M0FP37xmatrix7db__mbt15control__models30is__host__derived__machine__id as isHostDerivedMachineId, _M0FP37xmatrix7db__mbt15control__models25classify__machine__action as classifyMachineAction, _M0FP37xmatrix7db__mbt15control__models33is__valid__machine__command__type as isValidMachineCommandType, _M0FP37xmatrix7db__mbt15control__models28validate__machine__principal as validateMachinePrincipal, _M0FP37xmatrix7db__mbt15control__models30should__store__machine__replay as shouldStoreMachineReplay, _M0FP37xmatrix7db__mbt15control__models29decide__inline__lease__target as decideInlineLeaseTarget, _M0FP37xmatrix7db__mbt15control__models35decide__machine__pre__commit__guard as decideMachinePreCommitGuard, _M0FP37xmatrix7db__mbt15control__models29activation__may__claim__epoch as activationMayClaimEpoch, _M0FP37xmatrix7db__mbt15control__models25decide__activation__begin as decideActivationBegin, _M0FP37xmatrix7db__mbt15control__models27decide__activation__prepare as decideActivationPrepare, _M0FP37xmatrix7db__mbt15control__models32verify__activation__db__evidence as verifyActivationDbEvidence, _M0FP37xmatrix7db__mbt15control__models27decide__activation__advance as decideActivationAdvance, _M0FP37xmatrix7db__mbt15control__models29prepare__daemon__commit__plan as prepareDaemonCommitPlan, _M0FP37xmatrix7db__mbt15control__models31required__harness__capabilities as requiredHarnessCapabilities, _M0FP37xmatrix7db__mbt15control__models44validate__issue__sleep__or__recover__payload as validateIssueSleepOrRecoverPayload, _M0FP37xmatrix7db__mbt15control__models31evaluate__machine__lease__fence as evaluateMachineLeaseFence, _M0FP37xmatrix7db__mbt15control__models31validate__renew__expected__json as validateRenewExpectedJson, _M0FP37xmatrix7db__mbt15control__models38validate__exact__command__result__json as validateExactCommandResultJson, _M0FP37xmatrix7db__mbt15control__models38validate__command__status__match__json as validateCommandStatusMatchJson, _M0FP37xmatrix7db__mbt15control__models30normalize__text__task__targets as normalizeTextTaskTargets, _M0FP37xmatrix7db__mbt15control__models39deduplicate__resource__history__buckets as deduplicateResourceHistoryBuckets, _M0FP37xmatrix7db__mbt15control__models34project__activation__receipt__json as projectActivationReceiptJson, _M0FP37xmatrix7db__mbt15control__models37merge__daemon__commit__metadata__json as mergeDaemonCommitMetadataJson, _M0FP37xmatrix7db__mbt15control__models26project__daemon__row__json as projectDaemonRowJson, _M0FP37xmatrix7db__mbt15control__models39build__unanswered__spawn__reports__json as buildUnansweredSpawnReportsJson, _M0FP37xmatrix7db__mbt15control__models31plan__machine__snapshot__routes as planMachineSnapshotRoutes, _M0FP37xmatrix7db__mbt15control__models37validate__machine__status__batch__ids as validateMachineStatusBatchIds, _M0FP37xmatrix7db__mbt15control__models43validate__machine__issue__batch__uniqueness as validateMachineIssueBatchUniqueness, _M0FP37xmatrix7db__mbt15control__models30validate__block__bounded__text as validateBlockBoundedText, _M0FP37xmatrix7db__mbt15control__models22normalize__block__role as normalizeBlockRole, _M0FP37xmatrix7db__mbt15control__models33normalize__block__container__kind as normalizeBlockContainerKind, _M0FP37xmatrix7db__mbt15control__models31normalize__unified__block__kind as normalizeUnifiedBlockKind, _M0FP37xmatrix7db__mbt15control__models30normalize__block__author__kind as normalizeBlockAuthorKind, _M0FP37xmatrix7db__mbt15control__models31normalize__block__heading__slug as normalizeBlockHeadingSlug, _M0FP37xmatrix7db__mbt15control__models26extract__block__body__text as extractBlockBodyText, _M0FP37xmatrix7db__mbt15control__models25decide__block__actor__ref as decideBlockActorRef, _M0FP37xmatrix7db__mbt15control__models26clamp__block__query__limit as clampBlockQueryLimit, _M0FP37xmatrix7db__mbt15control__models27parse__block__search__terms as parseBlockSearchTerms, _M0FP37xmatrix7db__mbt15control__models30filter__block__search__indices as filterBlockSearchIndices, _M0FP37xmatrix7db__mbt15control__models38evaluate__transfer__exposure__widening as evaluateTransferExposureWidening, _M0FP37xmatrix7db__mbt15control__models33classify__page__exposure__profile as classifyPageExposureProfile, _M0FP37xmatrix7db__mbt15control__models33resolve__page__restriction__chain as resolvePageRestrictionChain, _M0FP37xmatrix7db__mbt15control__models28decide__place__block__policy as decidePlaceBlockPolicy, _M0FP37xmatrix7db__mbt15control__models30decide__transfer__home__access as decideTransferHomeAccess, _M0FP37xmatrix7db__mbt15control__models42decide__transfer__home__widening__and__cap as decideTransferHomeWideningAndCap, _M0FP37xmatrix7db__mbt15control__models36decide__edit__block__content__policy as decideEditBlockContentPolicy, _M0FP37xmatrix7db__mbt15control__models27decide__container__position as decideContainerPosition, _M0FP37xmatrix7db__mbt15control__models20intersect__user__ids as intersectUserIds, _M0FP37xmatrix7db__mbt15control__models29project__placement__row__json as projectPlacementRowJson, _M0FP37xmatrix7db__mbt15control__models25project__event__row__json as projectEventRowJson, _M0FP37xmatrix7db__mbt15control__models33project__authorized__blocks__json as projectAuthorizedBlocksJson }
//# sourceMappingURL=control_models.js.map
