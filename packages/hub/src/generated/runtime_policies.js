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
function _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure(param0, param1, param2) {
  this.code = param0;
  this.status = param1;
  this.message = param2;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(param0, param1, param2) {
  this.ok = param0;
  this.error = param1;
  this.projectionJson = param2;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectApplyResult(param0, param1) {
  this.isUndefined = param0;
  this.valueJson = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies22MbtSlowCoordinationLog(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.shouldLog = param0;
  this.isWarn = param1;
  this.errorCode = param2;
  this.routeMs = param3;
  this.prepareMs = param4;
  this.reserveMs = param5;
  this.encodeMs = param6;
  this.appendMs = param7;
  this.confirmMs = param8;
  this.totalMs = param9;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies29MbtConnectorAppPolicyDbConfig(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.ok = param0;
  this.error = param1;
  this.connectionString = param2;
  this.shardId = param3;
  this.applicationName = param4;
  this.hasConnectTimeoutMs = param5;
  this.connectTimeoutMs = param6;
  this.statementTimeoutMs = param7;
  this.transactionTimeoutMs = param8;
  this.lockTimeoutMs = param9;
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
var $bytes_literal$0 = new Uint8Array();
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
function _M0DTPB6ResultGRPC14json4JsonuE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRPC14json4JsonuE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRPC14json4JsonuE2Ok.prototype.$tag = 1;
function _M0TP37xmatrix8hub__mbt17runtime__policies13SelectStepMbt(param0, param1) {
  this.key = param0;
  this.is_array = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies13SelectStepMbtE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbt(param0, param1, param2, param3) {
  this.alias_name = param0;
  this.has_alias = param1;
  this.steps = param2;
  this.children = param3;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies12SelectParser(param0, param1, param2) {
  this.source = param0;
  this.index = param1;
  this.error = param2;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies17MbtAnalyticsPoint(param0, param1) {
  this.blobs = param0;
  this.doubles = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies28MbtBackgroundAdmissionBudget(param0, param1, param2) {
  this.stripes = param0;
  this.stripeLimit = param1;
  this.stripeMaintenanceLimit = param2;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolderE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolder(param0, param1, param2) {
  this.holder = param0;
  this.lane = param1;
  this.expiresAt = param2;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies26MbtBackgroundAcquireResult(param0, param1, param2) {
  this.granted = param0;
  this.retryAfterMs = param1;
  this.holders = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolderE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGUssEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies22MbtOkfFrontmatterSplit(param0, param1) {
  this.frontmatter = param0;
  this.body = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies14InflateHuffman(param0, param1) {
  this.counts = param0;
  this.symbols = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies16MbtInflateResult(param0, param1, param2, param3) {
  this.ok = param0;
  this.error = param1;
  this.data = param2;
  this.end = param3;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies13InflateReader(param0, param1, param2, param3, param4) {
  this.input = param0;
  this.position = param1;
  this.bit_buffer = param2;
  this.bit_count = param3;
  this.error = param4;
}
function _M0TPB5ArrayGyE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGsE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies26MbtChannelOpenPhaseMetrics(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14) {
  this.mode = param0;
  this.authParseWallMs = param1;
  this.historyWallMs = param2;
  this.bundleWallMs = param3;
  this.privateResultsWallMs = param4;
  this.privateRefsFirstWallMs = param5;
  this.privateObjectsWallMs = param6;
  this.privateRefsReauthWallMs = param7;
  this.editsAndPagesWallMs = param8;
  this.launchesWallMs = param9;
  this.memoryContextWallMs = param10;
  this.sidecarsWallMs = param11;
  this.revocationWallMs = param12;
  this.historyRowCount = param13;
  this.privateResultCount = param14;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies31MbtLightweightTextTaskSelection(param0, param1) {
  this.model = param0;
  this.effort = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies20MbtLiveOverlayFields(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.ok = param0;
  this.channelInstanceId = param1;
  this.agentName = param2;
  this.label = param3;
  this.connectedAt = param4;
  this.lastSeenAt = param5;
  this.status = param6;
  this.offlineReason = param7;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies23MbtSerializeAgentFields(param0, param1, param2, param3) {
  this.channelInstanceId = param0;
  this.label = param1;
  this.status = param2;
  this.offlineReason = param3;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlocker(param0, param1, param2, param3, param4) {
  this.kind = param0;
  this.spaceId = param1;
  this.name = param2;
  this.hasMembers = param3;
  this.members = param4;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlockerE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies22MbtDeletionSpaceImpactE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies22MbtDeletionSpaceImpact(param0, param1) {
  this.spaceId = param0;
  this.name = param1;
}
function _M0TP37xmatrix8hub__mbt17runtime__policies18MbtDeletionPreview(param0, param1, param2, param3, param4, param5) {
  this.userId = param0;
  this.email = param1;
  this.eligible = param2;
  this.blockers = param3;
  this.soloOwnedSpacesToClose = param4;
  this.membershipsToRemove = param5;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlockerE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies22MbtDeletionSpaceImpactE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS364GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4nextN6constrS365GUsRPC14json4JsonEE = 0;
var _M0MPB4Iter4IterN6constrS374GUsRPC14json4JsonEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1021 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1022 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1023 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1024 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1025 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1026 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1027 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1028 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1029 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1030 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1031 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1032 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1033 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1034 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1035 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1036 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1037 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1038 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1039 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1040 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1041 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1042 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1043 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1044 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1045 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1046 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1047 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1048 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1049 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1050 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1051 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1052 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1053 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1054 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1055 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1056 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1057 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1058 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1059 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1060 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1061 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1062 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1063 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1064 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1065 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1066 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1067 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1068 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1069 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1070 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1071 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1072 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1073 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1074 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1075 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1076 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1077 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1078 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1079 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1080 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1081 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS1021, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1022, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1023, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1024, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1025, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1026, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1027, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1028, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1029, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1030, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1031, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1032, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1033, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1034, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1035, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1036, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1037, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1038, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1039, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1040, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1041, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1042, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1043, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1044, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1045, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1046, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1047, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1048, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1049, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1050, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1051, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1052, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1053, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1054, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1055, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1056, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1057, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1058, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1059, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1060, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1061, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1062, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1063, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1064, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1065, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1066, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1067, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1068, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1069, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1070, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1071, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1072, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1073, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1074, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1075, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1076, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1077, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1078, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1079, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1080, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS1081];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS1247 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS1528 = 0n;
var _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4275 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("admin_delete_self", 403, "You cannot delete your own account from Platform admin");
var _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4276 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("admin_delete_platform_admin", 403, "Platform admin accounts cannot be deleted here");
var _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4277 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("space_pinned", 403, "This account owns a deployment-pinned Space and cannot be deleted");
var _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4278 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("admin_delete_active_execution", 409, "Stop active Runs and pending Machine actions before deleting this account");
var _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4279 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("account_deletion_capacity", 409, "This account has too many sessions, Spaces, or credentials to delete in one admin action");
var _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4280 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("account_already_deleted", 409, "This account has already been deleted");
var _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4281 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("account_deletion_in_progress", 409, "Account deletion is already in progress");
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__jsonN6recordS2324 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(false, "Invalid select projection: empty expression", "");
var _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__jsonN6recordS2325 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(false, "Invalid select projection: expression exceeds 500 characters", "");
var _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__jsonN6recordS2326 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(false, "Invalid select projection: expected \".\" or \"{\" after leading \"[]\"", "");
var _M0FPC28internal7strconv17parse__scientificN8exp__numS1119 = 0n;
var _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2452 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectApplyResult(true, "");
var _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2453 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectApplyResult(true, "");
var _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2454 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectApplyResult(true, "");
var _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2455 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectApplyResult(true, "");
var _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2456 = new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectApplyResult(true, "");
var _M0FP37xmatrix8hub__mbt17runtime__policies39build__slow__message__coordination__logN6recordS2551 = new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtSlowCoordinationLog(false, false, "NONE", 0, 0, 0, 0, 0, 0, 0);
var _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__titleN6constrS2809 = "true";
var _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__titleN6constrS2810 = "false";
var _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__titleN6constrS2811 = "null";
var _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__valN6constrS2966 = "The request is too deeply nested";
var _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__valN6constrS2967 = "Invalid object field";
var _M0FP37xmatrix8hub__mbt17runtime__policies36validate__openapi__no__secrets__jsonN6constrS2990 = "The request is too deeply nested";
var _M0FP37xmatrix8hub__mbt17runtime__policies16has__status__50xN6needleS3092 = "status 50";
var _M0FP37xmatrix8hub__mbt17runtime__policies34connector__app__policy__db__configN6recordS3135 = new _M0TP37xmatrix8hub__mbt17runtime__policies29MbtConnectorAppPolicyDbConfig(false, "Connectors require the PostgreSQL App policy authority", "", "", "", false, 0, 0, 0, 0);
var _M0FP37xmatrix8hub__mbt17runtime__policies25find__forbidden__in__jsonN6constrS3632 = "__depth__";
var _M0FP37xmatrix8hub__mbt17runtime__policies34find__forbidden__object__key__jsonN6constrS3654 = "__depth__";
function _M0MPC16string10StringView12unsafe__view(self, start, end) {
  return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
}
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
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
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGsEE(dst, dst_offset, src, src_offset, len) {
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
function _M0MPB18UninitializedArray12unsafe__blitGyE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGyEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGsEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGyE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Uint8Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGyE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(src, allocate_len, src_offset, dst_offset, len);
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
    self.size_hint = _M0MPB4Iter4nextN6constrS365GUsRPC14json4JsonEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS364GUsRPC14json4JsonEE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS374GUsRPC14json4JsonEE;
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
function _M0MPC15array5Array8capacityGyE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGyE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = new Uint8Array([]);
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGyE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGyE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGyE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGyE(self, new_cap);
}
function _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGyE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGyE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(self, self.len + 1 | 0);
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
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map2atGsRPC14json4JsonE(self, key) {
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
function _M0MPB3Map2atGssE(self, key) {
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
function _M0MPC15bytes5Bytes4make(len, init) {
  if (len < 0) {
    return $bytes_literal$0;
  }
  return $makebytes(len, init);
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
function _M0MPC16double6Double5floor(_tmp) {
  return Math.floor(_tmp);
}
function _M0MPC16double6Double5round(_tmp) {
  return Math.round(_tmp);
}
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15bytes5Bytes5makei(length, value) {
  if (length <= 0) {
    return $bytes_literal$0;
  }
  const arr = $makebytes(length, value(0));
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < length) {
      if (i >>> 0 < arr.length) {
        arr[i] = value(i);
      } else {
        $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return arr;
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS1119, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS1247;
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
    return _M0FPC14json12checked__mulN6constrS1528;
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
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(_vec, value$2);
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
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(vec, value);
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
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(cache, "\n");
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
            _M0MPC15array5Array3popGsE(stack);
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
            _M0MPC15array5Array3popGsE(stack);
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(c) {
  return c === 32 || (c >= 9 && c <= 13 || (c === 160 || (c === 5760 || (c >= 8192 && c <= 8202 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || c === 65279)))))))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alpha(c) {
  return c >= 97 && c <= 122 || c >= 65 && c <= 90;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(c) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alpha(c) || c >= 48 && c <= 57;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies15is__ascii__word(c) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(c) || c === 95;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : b <= a ? "" : s.substring(a, b);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _p = start;
      _tmp = _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
      _tmp = _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob());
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
  return _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, start, end);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies18collapse__ws__trim(s) {
  const trimmed = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(s);
  const len = trimmed.length;
  if (len === 0) {
    return "";
  }
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  let in_ws = false;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < trimmed.length ? trimmed.charCodeAt(_p) : $oob();
      if (_M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(c)) {
        if (!in_ws) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          in_ws = true;
        }
        i = i + 1 | 0;
      } else {
        in_ws = false;
        const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(trimmed, i, i + 1 | 0);
        buf.val = `${buf.val}${_p$2}`;
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(s, pos, prefix) {
  const plen = prefix.length;
  if (pos < 0 || (pos + plen | 0) > s.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      const _tmp$2 = pos + i | 0;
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
function _M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(s, prefix) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(s, 0, prefix);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies15str__ends__with(s, suffix) {
  const slen = suffix.length;
  const len = s.length;
  if (len < slen) {
    return false;
  }
  return _M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(s, len - slen | 0, suffix);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20str__index__of__from(s, needle, from_idx) {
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
      if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(s, i, needle)) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(s, needle) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies20str__index__of__from(s, needle, 0) >= 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26str__last__index__of__char(s, target) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies11split__char(s, sep) {
  const out = new _M0TPB5ArrayGsE([], 0);
  const len = s.length;
  let start = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === sep) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, start, i));
        start = i + 1 | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, start, len));
  return out;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(parts, sep) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 65 && c <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c + 32 | 0);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__upper(s) {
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
        const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt17runtime__policies18utf8__byte__length(s) {
  const len = s.length;
  let bytes = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c <= 127) {
        bytes = bytes + 1 | 0;
        i = i + 1 | 0;
      } else {
        if (c <= 2047) {
          bytes = bytes + 2 | 0;
          i = i + 1 | 0;
        } else {
          if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(s) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(v) {
  return v === v && (v !== 1 / 0 && v !== -1 / 0);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies29is__safe__nonneg__int__double(v) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(v) && (v >= 0 && (v <= 9007199254740991 && _M0MPC16double6Double5floor(v) === v));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(v) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(v) && (v >= 1 && (v <= 9007199254740991 && _M0MPC16double6Double5floor(v) === v));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(v) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(v) && v >= 0 ? v : 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21compare__strings__lex(a, b) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies18sort__strings__lex(items) {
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
          _tmp$2 = _M0FP37xmatrix8hub__mbt17runtime__policies21compare__strings__lex(items.buf[_bind], key) > 0;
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
function _M0FP37xmatrix8hub__mbt17runtime__policies17days__from__civil(y, m, d) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies15days__in__month(y, m) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies25parse__iso__timestamp__ms(raw) {
  const s = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(raw);
  const len = s.length;
  if (len < 10) {
    return 0 / 0;
  }
  if ((4 >>> 0 < s.length ? s.charCodeAt(4) : $oob()) !== 45 || (7 >>> 0 < s.length ? s.charCodeAt(7) : $oob()) !== 45) {
    return 0 / 0;
  }
  const year = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, 0, 4));
  const month = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, 5, 7));
  const day = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, 8, 10));
  if (year < 0 || (month < 1 || (month > 12 || (day < 1 || day > _M0FP37xmatrix8hub__mbt17runtime__policies15days__in__month(year, month))))) {
    return 0 / 0;
  }
  if (len === 10) {
    return $f64_convert_i64(BigInt.asIntN(64, BigInt.asUintN(64, _M0FP37xmatrix8hub__mbt17runtime__policies17days__from__civil(year, month, day) * 86400000n)));
  }
  const sep = 10 >>> 0 < s.length ? s.charCodeAt(10) : $oob();
  if (sep !== 84 && (sep !== 116 && sep !== 32)) {
    return 0 / 0;
  }
  if (len < 16 || (13 >>> 0 < s.length ? s.charCodeAt(13) : $oob()) !== 58) {
    return 0 / 0;
  }
  const hour = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, 11, 13));
  const minute = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, 14, 16));
  if (hour < 0 || (hour > 23 || (minute < 0 || minute > 59))) {
    return 0 / 0;
  }
  let pos = 16;
  let second = 0;
  let ms = 0;
  let _tmp;
  if (pos < len) {
    const _p = pos;
    _tmp = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 58;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    if ((pos + 3 | 0) > len) {
      return 0 / 0;
    }
    second = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, pos + 1 | 0, pos + 3 | 0));
    if (second < 0 || second > 59) {
      return 0 / 0;
    }
    pos = pos + 3 | 0;
    let _tmp$2;
    if (pos < len) {
      const _p = pos;
      _tmp$2 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === 46;
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      pos = pos + 1 | 0;
      const frac_start = pos;
      while (true) {
        let _tmp$3;
        if (pos < len) {
          const _p = pos;
          const _p$2 = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
          _tmp$3 = _p$2 >= 48 && _p$2 <= 57;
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
        const _p = frac_start + 1 | 0;
        d1 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) - 48 | 0;
      } else {
        d1 = 0;
      }
      let d2;
      if (frac_len >= 3) {
        const _p = frac_start + 2 | 0;
        d2 = (_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) - 48 | 0;
      } else {
        d2 = 0;
      }
      ms = ((Math.imul(d0, 100) | 0) + (Math.imul(d1, 10) | 0) | 0) + d2 | 0;
    }
  }
  let tz_offset_ms = 0n;
  if (pos < len) {
    const _p = pos;
    const tz = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
    if (tz === 90 || tz === 122) {
      if ((pos + 1 | 0) !== len) {
        return 0 / 0;
      }
    } else {
      if (tz === 43 || tz === 45) {
        const sign = tz === 43 ? 1n : 18446744073709551615n;
        let _tmp$2;
        if ((pos + 6 | 0) !== len) {
          _tmp$2 = true;
        } else {
          const _p$2 = pos + 3 | 0;
          _tmp$2 = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) !== 58;
        }
        if (_tmp$2) {
          return 0 / 0;
        }
        const tz_h = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, pos + 1 | 0, pos + 3 | 0));
        const tz_m = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, pos + 4 | 0, pos + 6 | 0));
        if (tz_h < 0 || (tz_h > 23 || (tz_m < 0 || tz_m > 59))) {
          return 0 / 0;
        }
        tz_offset_ms = BigInt.asUintN(64, sign * BigInt.asUintN(64, BigInt.asUintN(64, BigInt((Math.imul(tz_h, 60) | 0) + tz_m | 0)) * 60000n));
      } else {
        return 0 / 0;
      }
    }
  }
  const total_ms = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, _M0FP37xmatrix8hub__mbt17runtime__policies17days__from__civil(year, month, day) * 86400000n) + BigInt.asUintN(64, BigInt.asUintN(64, BigInt(hour)) * 3600000n)) + BigInt.asUintN(64, BigInt.asUintN(64, BigInt(minute)) * 60000n)) + BigInt.asUintN(64, BigInt.asUintN(64, BigInt(second)) * 1000n)) + BigInt.asUintN(64, BigInt(ms))) - tz_offset_ms);
  return $f64_convert_i64(BigInt.asIntN(64, total_ms));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(raw) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies17hex__digit__lower(n) {
  return n < 10 ? 48 + n | 0 : 97 + (n - 10 | 0) | 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies17hex__digit__upper(n) {
  return n < 10 ? 48 + n | 0 : 65 + (n - 10 | 0) | 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__string(buf, s) {
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 34) {
        const _p = "\\\"";
        buf.val = `${buf.val}${_p}`;
      } else {
        if (c === 92) {
          const _p = "\\\\";
          buf.val = `${buf.val}${_p}`;
        } else {
          if (c === 8) {
            const _p = "\\b";
            buf.val = `${buf.val}${_p}`;
          } else {
            if (c === 12) {
              const _p = "\\f";
              buf.val = `${buf.val}${_p}`;
            } else {
              if (c === 10) {
                const _p = "\\n";
                buf.val = `${buf.val}${_p}`;
              } else {
                if (c === 13) {
                  const _p = "\\r";
                  buf.val = `${buf.val}${_p}`;
                } else {
                  if (c === 9) {
                    const _p = "\\t";
                    buf.val = `${buf.val}${_p}`;
                  } else {
                    if (c < 32) {
                      const _p = "\\u00";
                      buf.val = `${buf.val}${_p}`;
                      _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8hub__mbt17runtime__policies17hex__digit__lower(c >> 4 & 15));
                      _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8hub__mbt17runtime__policies17hex__digit__lower(c & 15));
                    } else {
                      const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, i, i + 1 | 0);
                      buf.val = `${buf.val}${_p}`;
                    }
                  }
                }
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
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal(s) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__string(buf, s);
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies18write__json__value(buf, j, sort_keys) {
  switch (j.$tag) {
    case 0: {
      const _p = "null";
      buf.val = `${buf.val}${_p}`;
      return;
    }
    case 1: {
      const _p$2 = "true";
      buf.val = `${buf.val}${_p$2}`;
      return;
    }
    case 2: {
      const _p$3 = "false";
      buf.val = `${buf.val}${_p$3}`;
      return;
    }
    case 3: {
      const _Number = j;
      const _n = _Number._0;
      if (!_M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(_n)) {
        const _p$4 = "null";
        buf.val = `${buf.val}${_p$4}`;
        return;
      } else {
        const _p$4 = undefined;
        const _p$5 = _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Number(_n, _p$4), false, 0, undefined);
        buf.val = `${buf.val}${_p$5}`;
        return;
      }
    }
    case 4: {
      const _String = j;
      const _s = _String._0;
      _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__string(buf, _s);
      return;
    }
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      _M0IPB13StringBuilderPB6Logger11write__char(buf, 91);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i > 0) {
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 44);
          }
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          _M0FP37xmatrix8hub__mbt17runtime__policies18write__json__value(buf, _arr.buf[i], sort_keys);
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, 93);
      return;
    }
    default: {
      const _Object = j;
      const _m = _Object._0;
      _M0IPB13StringBuilderPB6Logger11write__char(buf, 123);
      const keys = new _M0TPB5ArrayGsE([], 0);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind === undefined) {
          break;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _k = _x._0;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(keys, _k);
          continue;
        }
      }
      if (sort_keys) {
        _M0FP37xmatrix8hub__mbt17runtime__policies18sort__strings__lex(keys);
      }
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < keys.len) {
          if (i > 0) {
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 44);
          }
          if (i < 0 || i >= keys.len) {
            $panic();
          }
          const k = keys.buf[i];
          _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__string(buf, k);
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 58);
          _M0FP37xmatrix8hub__mbt17runtime__policies18write__json__value(buf, _M0MPB3Map2atGsRPC14json4JsonE(_m, k), sort_keys);
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, 125);
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26canonical__json__stringify(j) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix8hub__mbt17runtime__policies18write__json__value(buf, j, true);
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(j) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix8hub__mbt17runtime__policies18write__json__value(buf, j, false);
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies13write__indent(buf, spaces) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < spaces) {
      _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
      _tmp = i + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__pretty(buf, j, level) {
  switch (j.$tag) {
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      if (_arr.len === 0) {
        const _p = "[]";
        buf.val = `${buf.val}${_p}`;
        return;
      } else {
        const _p = "[\n";
        buf.val = `${buf.val}${_p}`;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _arr.len) {
            if (i > 0) {
              const _p$2 = ",\n";
              buf.val = `${buf.val}${_p$2}`;
            }
            _M0FP37xmatrix8hub__mbt17runtime__policies13write__indent(buf, Math.imul(level + 1 | 0, 2) | 0);
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__pretty(buf, _arr.buf[i], level + 1 | 0);
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 10);
        _M0FP37xmatrix8hub__mbt17runtime__policies13write__indent(buf, Math.imul(level, 2) | 0);
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 93);
        return;
      }
    }
    case 6: {
      const _Object = j;
      const _m = _Object._0;
      const keys = new _M0TPB5ArrayGsE([], 0);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind === undefined) {
          break;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _k = _x._0;
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(keys, _k);
          continue;
        }
      }
      if (keys.len === 0) {
        const _p = "{}";
        buf.val = `${buf.val}${_p}`;
        return;
      } else {
        const _p = "{\n";
        buf.val = `${buf.val}${_p}`;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < keys.len) {
            if (i > 0) {
              const _p$2 = ",\n";
              buf.val = `${buf.val}${_p$2}`;
            }
            if (i < 0 || i >= keys.len) {
              $panic();
            }
            const k = keys.buf[i];
            _M0FP37xmatrix8hub__mbt17runtime__policies13write__indent(buf, Math.imul(level + 1 | 0, 2) | 0);
            _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__string(buf, k);
            const _p$2 = ": ";
            buf.val = `${buf.val}${_p$2}`;
            _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__pretty(buf, _M0MPB3Map2atGsRPC14json4JsonE(_m, k), level + 1 | 0);
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 10);
        _M0FP37xmatrix8hub__mbt17runtime__policies13write__indent(buf, Math.imul(level, 2) | 0);
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 125);
        return;
      }
    }
    default: {
      _M0FP37xmatrix8hub__mbt17runtime__policies18write__json__value(buf, j, false);
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23pretty__json__stringify(j) {
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  _M0FP37xmatrix8hub__mbt17runtime__policies19write__json__pretty(buf, j, 0);
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22longest__run__of__char(s, target) {
  const len = s.length;
  let best = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      if ((_p >>> 0 < s.length ? s.charCodeAt(_p) : $oob()) === target) {
        const start = i;
        while (true) {
          let _tmp;
          if (i < len) {
            const _p$2 = i;
            _tmp = (_p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob()) === target;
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
        if (run > best) {
          best = run;
        }
      } else {
        i = i + 1 | 0;
      }
      continue;
    } else {
      break;
    }
  }
  return best;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies27quote__retrieved__text__mbt(value) {
  const backticks = _M0FP37xmatrix8hub__mbt17runtime__policies22longest__run__of__char(value, 96);
  const tildes = _M0FP37xmatrix8hub__mbt17runtime__policies22longest__run__of__char(value, 126);
  const ch = backticks <= tildes ? 96 : 126;
  const min_run = backticks < tildes ? backticks : tildes;
  const count = (min_run + 1 | 0) > 3 ? min_run + 1 | 0 : 3;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < count) {
      _M0IPB13StringBuilderPB6Logger11write__char(buf, ch);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const fence = buf.val;
  return `${fence}\n${value}\n${fence}`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16is__ident__start(c) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alpha(c) || (c === 95 || c === 36);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies15is__ident__cont(c) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(c) || (c === 95 || (c === 36 || c === 45));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies12select__skip(p) {
  const len = p.source.length;
  while (true) {
    let _tmp;
    if (p.index < len) {
      const _p = p.source;
      const _p$2 = p.index;
      _tmp = _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p.index = p.index + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, ch) {
  _M0FP37xmatrix8hub__mbt17runtime__policies12select__skip(p);
  let _tmp;
  if (p.index >= p.source.length) {
    _tmp = true;
  } else {
    const _p = p.source;
    const _p$2 = p.index;
    _tmp = (_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) !== ch;
  }
  if (_tmp) {
    return false;
  }
  p.index = p.index + 1 | 0;
  return true;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19select__read__ident(p) {
  _M0FP37xmatrix8hub__mbt17runtime__policies12select__skip(p);
  const start = p.index;
  const len = p.source.length;
  while (true) {
    let _tmp;
    if (p.index < len) {
      const _p = p.source;
      const _p$2 = p.index;
      _tmp = _M0FP37xmatrix8hub__mbt17runtime__policies15is__ident__cont(_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      p.index = p.index + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const token = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(p.source, start, p.index);
  const valid = token.length > 0 && (token.length <= 128 && _M0FP37xmatrix8hub__mbt17runtime__policies16is__ident__start(0 >>> 0 < token.length ? token.charCodeAt(0) : $oob()));
  if (!valid) {
    const _p = `expected field name near \"${_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(p.source, start, start + 24 | 0)}\"`;
    if (p.error.length === 0) {
      p.error = `Invalid select projection: ${_p}`;
    }
    return "";
  }
  if (token === "__proto__" || (token === "constructor" || token === "prototype")) {
    const _p = `forbidden field name \"${token}\"`;
    if (p.error.length === 0) {
      p.error = `Invalid select projection: ${_p}`;
    }
    return "";
  }
  return token;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20select__finish__step(p, key) {
  if (!_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(p.source, p.index, "[]")) {
    return new _M0TP37xmatrix8hub__mbt17runtime__policies13SelectStepMbt(key, false);
  }
  p.index = p.index + 2 | 0;
  return new _M0TP37xmatrix8hub__mbt17runtime__policies13SelectStepMbt(key, true);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26select__parse__field__list(p, depth, braced) {
  if (depth > 12) {
    const _p = "projection nesting exceeds limit (12)";
    if (p.error.length === 0) {
      p.error = `Invalid select projection: ${_p}`;
    }
    return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
  }
  const fields = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  while (true) {
    if (fields.len >= 32) {
      const _p = "too many projected fields (maximum 32)";
      if (p.error.length === 0) {
        p.error = `Invalid select projection: ${_p}`;
      }
      return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
    }
    const first = _M0FP37xmatrix8hub__mbt17runtime__policies19select__read__ident(p);
    if (p.error.length > 0) {
      return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
    }
    let alias_opt = undefined;
    let head = first;
    if (!_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(p.source, p.index, "[]") && _M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 58)) {
      alias_opt = first;
      head = _M0FP37xmatrix8hub__mbt17runtime__policies19select__read__ident(p);
      if (p.error.length > 0) {
        return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
      }
    }
    const steps = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies13SelectStepMbtE([_M0FP37xmatrix8hub__mbt17runtime__policies20select__finish__step(p, head)], 1);
    let children = undefined;
    while (true) {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 123)) {
        children = _M0FP37xmatrix8hub__mbt17runtime__policies26select__parse__field__list(p, depth + 1 | 0, true);
        if (p.error.length > 0) {
          return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
        }
        break;
      }
      if (!_M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 46)) {
        break;
      }
      if (_M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 123)) {
        children = _M0FP37xmatrix8hub__mbt17runtime__policies26select__parse__field__list(p, depth + 1 | 0, true);
        if (p.error.length > 0) {
          return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
        }
        break;
      }
      const next_ident = _M0FP37xmatrix8hub__mbt17runtime__policies19select__read__ident(p);
      if (p.error.length > 0) {
        return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(steps, _M0FP37xmatrix8hub__mbt17runtime__policies20select__finish__step(p, next_ident));
      continue;
    }
    if (steps.len > 12) {
      const _p = "field path is too deep";
      if (p.error.length === 0) {
        p.error = `Invalid select projection: ${_p}`;
      }
      return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
    }
    const _bind$2 = alias_opt;
    let out_alias;
    if (_bind$2 === undefined) {
      const _bind$3 = steps.len - 1 | 0;
      if (_bind$3 < 0 || _bind$3 >= steps.len) {
        $panic();
      }
      out_alias = steps.buf[_bind$3].key;
    } else {
      const _Some = _bind$2;
      out_alias = _Some;
    }
    if (_M0MPB3Map8containsGsbE(seen, out_alias)) {
      const _p = `duplicate projected output key \"${out_alias}\"`;
      if (p.error.length === 0) {
        p.error = `Invalid select projection: ${_p}`;
      }
      return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
    }
    _M0MPB3Map3setGsbE(seen, out_alias, true);
    const _bind$3 = alias_opt;
    const has_alias = !(_bind$3 === undefined);
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(fields, new _M0TP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbt(out_alias, has_alias, steps, children));
    if (_M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 44)) {
      continue;
    }
    if (braced && !_M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 125)) {
      const _p = "expected \"}\" to close field selection";
      if (p.error.length === 0) {
        p.error = `Invalid select projection: ${_p}`;
      }
      return new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
    }
    break;
  }
  return fields;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23select__field__to__json(f) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = f.alias_name;
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "alias", new _M0DTPC14json4Json6String(_p));
  if (f.has_alias) {
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "hasAlias", _M0DTPC14json4Json4True__);
  }
  const steps_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < f.steps.len) {
      const _bind$2 = f.steps;
      if (i < 0 || i >= _bind$2.len) {
        $panic();
      }
      const s = _bind$2.buf[i];
      const _bind$3 = [];
      const sm = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
      const _p$2 = s.key;
      _M0MPB3Map3setGsRPC14json4JsonE(sm, "key", new _M0DTPC14json4Json6String(_p$2));
      const _p$3 = s.is_array;
      _M0MPB3Map3setGsRPC14json4JsonE(sm, "array", _p$3 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(steps_arr, new _M0DTPC14json4Json6Object(sm));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "steps", new _M0DTPC14json4Json5Array(steps_arr));
  const _bind$2 = f.children;
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _ch = _Some;
    const ch_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < _ch.len) {
        if (i < 0 || i >= _ch.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(ch_arr, _M0FP37xmatrix8hub__mbt17runtime__policies23select__field__to__json(_ch.buf[i]));
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "children", new _M0DTPC14json4Json5Array(ch_arr));
  }
  return new _M0DTPC14json4Json6Object(obj);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies28select__projection__to__json(fields, single_value, root_array) {
  const _bind = [];
  const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const f_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < fields.len) {
      if (i < 0 || i >= fields.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(f_arr, _M0FP37xmatrix8hub__mbt17runtime__policies23select__field__to__json(fields.buf[i]));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "fields", new _M0DTPC14json4Json5Array(f_arr));
  _M0MPB3Map3setGsRPC14json4JsonE(obj, "singleValue", single_value ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  if (root_array) {
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "rootArray", _M0DTPC14json4Json4True__);
  }
  return _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(new _M0DTPC14json4Json6Object(obj));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__json(expression) {
  const source = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(expression);
  if (source.length === 0) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__jsonN6recordS2324;
  }
  if (source.length > 500) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__jsonN6recordS2325;
  }
  const p = new _M0TP37xmatrix8hub__mbt17runtime__policies12SelectParser(source, 0, "");
  _M0FP37xmatrix8hub__mbt17runtime__policies12select__skip(p);
  let root_array = false;
  if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(p.source, p.index, "[]")) {
    root_array = true;
    p.index = p.index + 2 | 0;
    _M0FP37xmatrix8hub__mbt17runtime__policies12select__skip(p);
    if (p.index >= p.source.length) {
      return new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(true, "", _M0FP37xmatrix8hub__mbt17runtime__policies28select__projection__to__json(new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0), true, true));
    }
    let _tmp;
    if (!_M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 46)) {
      let _tmp$2;
      if (p.index >= p.source.length) {
        _tmp$2 = true;
      } else {
        const _p = p.source;
        const _p$2 = p.index;
        _tmp$2 = (_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) !== 123;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__jsonN6recordS2326;
    }
  }
  const braced = _M0FP37xmatrix8hub__mbt17runtime__policies15select__consume(p, 123);
  const fields = _M0FP37xmatrix8hub__mbt17runtime__policies26select__parse__field__list(p, 0, braced);
  if (p.error.length > 0) {
    return new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(false, p.error, "");
  }
  _M0FP37xmatrix8hub__mbt17runtime__policies12select__skip(p);
  if (p.index < p.source.length) {
    return new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(false, `Invalid select projection: unexpected trailing text \"${_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(p.source, p.index, p.index + 24 | 0)}\"`, "");
  }
  let single_value;
  if (!braced) {
    let _tmp;
    if (fields.len === 1) {
      if (0 >= fields.len) {
        $panic();
      }
      _tmp = !fields.buf[0].has_alias;
    } else {
      _tmp = false;
    }
    single_value = _tmp;
  } else {
    single_value = false;
  }
  return new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectParseResult(true, "", _M0FP37xmatrix8hub__mbt17runtime__policies28select__projection__to__json(fields, single_value, root_array));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21decode__select__field(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    let alias_name;
    _L: {
      _L$2: {
        const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "alias");
        if (_bind === undefined) {
          break _L$2;
        } else {
          const _Some = _bind;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            alias_name = _String._0;
          } else {
            break _L$2;
          }
        }
        break _L;
      }
      return undefined;
    }
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "hasAlias");
    let has_alias;
    if (_bind === undefined) {
      has_alias = false;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 1) {
        has_alias = true;
      } else {
        has_alias = false;
      }
    }
    const steps = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies13SelectStepMbtE([], 0);
    _L$2: {
      _L$3: {
        const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_m, "steps");
        if (_bind$2 === undefined) {
          break _L$3;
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
                  const _Object$2 = _bind$3;
                  const _sm = _Object$2._0;
                  let k;
                  _L$4: {
                    _L$5: {
                      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_sm, "key");
                      if (_bind$4 === undefined) {
                        break _L$5;
                      } else {
                        const _Some$2 = _bind$4;
                        const _x$2 = _Some$2;
                        if (_x$2.$tag === 4) {
                          const _String = _x$2;
                          k = _String._0;
                        } else {
                          break _L$5;
                        }
                      }
                      break _L$4;
                    }
                    return undefined;
                  }
                  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_sm, "array");
                  let arr_flag;
                  if (_bind$4 === undefined) {
                    arr_flag = false;
                  } else {
                    const _Some$2 = _bind$4;
                    const _x$2 = _Some$2;
                    if (_x$2.$tag === 1) {
                      arr_flag = true;
                    } else {
                      arr_flag = false;
                    }
                  }
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(steps, new _M0TP37xmatrix8hub__mbt17runtime__policies13SelectStepMbt(k, arr_flag));
                } else {
                  return undefined;
                }
                _tmp = i + 1 | 0;
                continue;
              } else {
                break;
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
    let children;
    _L$3: {
      _L$4: {
        const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_m, "children");
        if (_bind$2 === undefined) {
          break _L$4;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x.$tag === 5) {
            const _Array = _x;
            const _carr = _Array._0;
            const out = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
            let _tmp = 0;
            while (true) {
              const i = _tmp;
              if (i < _carr.len) {
                if (i < 0 || i >= _carr.len) {
                  $panic();
                }
                const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies21decode__select__field(_carr.buf[i]);
                if (_bind$3 === undefined) {
                  return undefined;
                } else {
                  const _Some$2 = _bind$3;
                  const _cf = _Some$2;
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _cf);
                }
                _tmp = i + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            children = out;
          } else {
            break _L$4;
          }
        }
        break _L$3;
      }
      children = undefined;
    }
    return new _M0TP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbt(alias_name, has_alias, steps, children);
  } else {
    return undefined;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19is__sentinel__undef(j) {
  if (j.$tag === 4) {
    const _String = j;
    const _s = _String._0;
    return _s === "xmatrix_select_undef";
  } else {
    return false;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19eval__select__steps(current, steps, step_index, children) {
  let _tmp = current;
  let _tmp$2 = step_index;
  _L: while (true) {
    const current$2 = _tmp;
    const step_index$2 = _tmp$2;
    let cur;
    if (current$2 === undefined) {
      return undefined;
    } else {
      const _Some = current$2;
      const _x = _Some;
      if (_x.$tag === 0) {
        return _M0DTPC14json4Json4Null__;
      } else {
        if (_M0FP37xmatrix8hub__mbt17runtime__policies19is__sentinel__undef(_x)) {
          return undefined;
        } else {
          cur = _x;
        }
      }
    }
    if (step_index$2 >= steps.len) {
      if (children === undefined) {
        return cur;
      } else {
        const _Some = children;
        const _ch = _Some;
        if (cur.$tag === 5) {
          const _Array = cur;
          const _arr = _Array._0;
          const lim = _arr.len < 500 ? _arr.len : 500;
          const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          let _tmp$3 = 0;
          while (true) {
            const i = _tmp$3;
            if (i < lim) {
              if (i < 0 || i >= _arr.len) {
                $panic();
              }
              const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies23project__select__object(_arr.buf[i], _ch);
              if (_bind === undefined) {
                const _p = "xmatrix_select_undef";
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, new _M0DTPC14json4Json6String(_p));
              } else {
                const _Some$2 = _bind;
                const _v = _Some$2;
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _v);
              }
              _tmp$3 = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return new _M0DTPC14json4Json5Array(out);
        } else {
          return _M0FP37xmatrix8hub__mbt17runtime__policies23project__select__object(cur, _ch);
        }
      }
    }
    switch (cur.$tag) {
      case 5: {
        const _Array = cur;
        const _arr = _Array._0;
        const lim = _arr.len < 500 ? _arr.len : 500;
        const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < lim) {
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies19eval__select__steps(_arr.buf[i], steps, step_index$2, children);
            if (_bind === undefined) {
              const _p = "xmatrix_select_undef";
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, new _M0DTPC14json4Json6String(_p));
            } else {
              const _Some = _bind;
              const _v = _Some;
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _v);
            }
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return new _M0DTPC14json4Json5Array(out);
      }
      case 6: {
        const _Object = cur;
        const _m = _Object._0;
        if (step_index$2 < 0 || step_index$2 >= steps.len) {
          $panic();
        }
        const step = steps.buf[step_index$2];
        const next = _M0MPB3Map3getGsRPC14json4JsonE(_m, step.key);
        if (!step.is_array) {
          _tmp = next;
          _tmp$2 = step_index$2 + 1 | 0;
          continue _L;
        }
        if (next === undefined) {
          return undefined;
        } else {
          const _Some = next;
          const _x = _Some;
          switch (_x.$tag) {
            case 0: {
              return _M0DTPC14json4Json4Null__;
            }
            case 5: {
              const _Array$2 = _x;
              const _narr = _Array$2._0;
              const lim$2 = _narr.len < 500 ? _narr.len : 500;
              const out$2 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
              let _tmp$4 = 0;
              while (true) {
                const i = _tmp$4;
                if (i < lim$2) {
                  if (i < 0 || i >= _narr.len) {
                    $panic();
                  }
                  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies19eval__select__steps(_narr.buf[i], steps, step_index$2 + 1 | 0, children);
                  if (_bind === undefined) {
                    const _p = "xmatrix_select_undef";
                    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out$2, new _M0DTPC14json4Json6String(_p));
                  } else {
                    const _Some$2 = _bind;
                    const _v = _Some$2;
                    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out$2, _v);
                  }
                  _tmp$4 = i + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              return new _M0DTPC14json4Json5Array(out$2);
            }
            default: {
              if (_M0FP37xmatrix8hub__mbt17runtime__policies19is__sentinel__undef(_x)) {
                return undefined;
              } else {
                const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
                return new _M0DTPC14json4Json5Array(_p);
              }
            }
          }
        }
      }
      default: {
        return undefined;
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23project__select__object(value, fields) {
  let cur;
  if (value === undefined) {
    return undefined;
  } else {
    const _Some = value;
    const _x = _Some;
    if (_x.$tag === 0) {
      return _M0DTPC14json4Json4Null__;
    } else {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies19is__sentinel__undef(_x)) {
        return undefined;
      } else {
        cur = _x;
      }
    }
  }
  switch (cur.$tag) {
    case 5: {
      const _Array = cur;
      const _arr = _Array._0;
      const lim = _arr.len < 500 ? _arr.len : 500;
      const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < lim) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies23project__select__object(_arr.buf[i], fields);
          if (_bind === undefined) {
            const _p = "xmatrix_select_undef";
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, new _M0DTPC14json4Json6String(_p));
          } else {
            const _Some = _bind;
            const _v = _Some;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _v);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPC14json4Json5Array(out);
    }
    case 6: {
      const _bind = [];
      const out$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < fields.len) {
          if (i < 0 || i >= fields.len) {
            $panic();
          }
          const f = fields.buf[i];
          const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies19eval__select__steps(cur, f.steps, 0, f.children);
          if (_bind$2 === undefined) {
          } else {
            const _Some = _bind$2;
            const _v = _Some;
            _M0MPB3Map3setGsRPC14json4JsonE(out$2, f.alias_name, _v);
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPC14json4Json6Object(out$2);
    }
    default: {
      return undefined;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__json(valueJson, projectionJson) {
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  let val;
  if (_bind === undefined) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2452;
  } else {
    const _Some = _bind;
    val = _Some;
  }
  let proj_obj;
  _L: {
    _L$2: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(projectionJson);
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          proj_obj = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2453;
  }
  const fields = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE([], 0);
  _L$2: {
    _L$3: {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(proj_obj, "fields");
      if (_bind$2 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 5) {
          const _Array = _x;
          const _farr = _Array._0;
          let _tmp = 0;
          while (true) {
            const i = _tmp;
            if (i < _farr.len) {
              if (i < 0 || i >= _farr.len) {
                $panic();
              }
              const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies21decode__select__field(_farr.buf[i]);
              if (_bind$3 === undefined) {
                return _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2455;
              } else {
                const _Some$2 = _bind$3;
                const _f = _Some$2;
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(fields, _f);
              }
              _tmp = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2454;
  }
  const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(proj_obj, "singleValue");
  let single_value;
  if (_bind$2 === undefined) {
    single_value = false;
  } else {
    const _Some = _bind$2;
    const _x = _Some;
    if (_x.$tag === 1) {
      single_value = true;
    } else {
      single_value = false;
    }
  }
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(proj_obj, "rootArray");
  let root_array;
  if (_bind$3 === undefined) {
    root_array = false;
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 1) {
      root_array = true;
    } else {
      root_array = false;
    }
  }
  let result;
  if (root_array) {
    switch (val.$tag) {
      case 0: {
        result = _M0DTPC14json4Json4Null__;
        break;
      }
      case 5: {
        const _Array = val;
        const _arr = _Array._0;
        const lim = _arr.len < 500 ? _arr.len : 500;
        if (fields.len === 0) {
          const sliced = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          let _tmp = 0;
          while (true) {
            const i = _tmp;
            if (i < lim) {
              if (i < 0 || i >= _arr.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(sliced, _arr.buf[i]);
              _tmp = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          result = new _M0DTPC14json4Json5Array(sliced);
        } else {
          const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          let _tmp = 0;
          while (true) {
            const i = _tmp;
            if (i < lim) {
              let item_res;
              if (single_value) {
                if (i < 0 || i >= _arr.len) {
                  $panic();
                }
                const _tmp$2 = _arr.buf[i];
                if (0 >= fields.len) {
                  $panic();
                }
                const _tmp$3 = fields.buf[0].steps;
                if (0 >= fields.len) {
                  $panic();
                }
                item_res = _M0FP37xmatrix8hub__mbt17runtime__policies19eval__select__steps(_tmp$2, _tmp$3, 0, fields.buf[0].children);
              } else {
                if (i < 0 || i >= _arr.len) {
                  $panic();
                }
                item_res = _M0FP37xmatrix8hub__mbt17runtime__policies23project__select__object(_arr.buf[i], fields);
              }
              if (item_res === undefined) {
                const _p = "xmatrix_select_undef";
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, new _M0DTPC14json4Json6String(_p));
              } else {
                const _Some = item_res;
                const _v = _Some;
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _v);
              }
              _tmp = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          result = new _M0DTPC14json4Json5Array(out);
        }
        break;
      }
      default: {
        const _p = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        result = new _M0DTPC14json4Json5Array(_p);
      }
    }
  } else {
    if (single_value && fields.len > 0) {
      if (0 >= fields.len) {
        $panic();
      }
      const _tmp = fields.buf[0].steps;
      if (0 >= fields.len) {
        $panic();
      }
      result = _M0FP37xmatrix8hub__mbt17runtime__policies19eval__select__steps(val, _tmp, 0, fields.buf[0].children);
    } else {
      result = _M0FP37xmatrix8hub__mbt17runtime__policies23project__select__object(val, fields);
    }
  }
  if (result === undefined) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__jsonN6recordS2456;
  } else {
    const _Some = result;
    const _r = _Some;
    return new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtSelectApplyResult(false, _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(_r));
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19coord__bounded__int(raw, fallback, maximum) {
  if (raw === undefined) {
    return fallback;
  } else {
    const _Some = raw;
    const _s = _Some;
    const trimmed = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s);
    const parsed = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(trimmed);
    return parsed >= 1 && parsed <= maximum ? parsed : fallback;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24coord__safe__error__code(value) {
  if (value === undefined) {
    return "NONE";
  } else {
    const _Some = value;
    const _raw = _Some;
    const norm = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__upper(_M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_raw));
    const len = norm.length;
    if (len < 1 || len > 64) {
      return "NONE";
    }
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const c = i >>> 0 < norm.length ? norm.charCodeAt(i) : $oob();
        if (!(c >= 48 && c <= 57) && (!(c >= 65 && c <= 90) && (c !== 95 && (c !== 58 && c !== 45)))) {
          return "NONE";
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return norm;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies14coord__version(raw) {
  if (raw === undefined) {
    return "unknown";
  } else {
    const _Some = raw;
    const _v = _Some;
    const t = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_v);
    return t.length === 0 ? "unknown" : _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(t, 0, 40);
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26coordination__sample__rate(raw) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies19coord__bounded__int(raw, 10, 10000);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22coordination__slow__ms(raw) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies19coord__bounded__int(raw, 1000, 60000);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies35build__message__coordination__point(outcome, errorCode, durations, versionRaw, sampleRateRaw, slowMsRaw, sampled) {
  const rate = _M0FP37xmatrix8hub__mbt17runtime__policies26coordination__sample__rate(sampleRateRaw);
  const slow_ms = _M0FP37xmatrix8hub__mbt17runtime__policies22coordination__slow__ms(slowMsRaw);
  const slow = durations.totalMs >= slow_ms + 0;
  if (outcome === "ok" && (!slow && !sampled)) {
    return undefined;
  }
  const reason = slow ? "slow" : outcome === "error" ? "error" : "sampled";
  const weight = outcome === "ok" && !slow ? rate + 0 : 1;
  return new _M0TP37xmatrix8hub__mbt17runtime__policies17MbtAnalyticsPoint(["message_append", outcome, _M0FP37xmatrix8hub__mbt17runtime__policies24coord__safe__error__code(errorCode), _M0FP37xmatrix8hub__mbt17runtime__policies14coord__version(versionRaw), reason], [_M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durations.routeMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durations.prepareMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durations.reserveMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durations.encodeMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durations.appendMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durations.confirmMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durations.totalMs), weight]);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies43build__channel__reservation__cleanup__point(outcome, deleted, remaining, oldestAgeMs, durationMs, versionRaw) {
  return new _M0TP37xmatrix8hub__mbt17runtime__policies17MbtAnalyticsPoint(["channel_reservation_cleanup", outcome, "none", _M0FP37xmatrix8hub__mbt17runtime__policies14coord__version(versionRaw), "all"], [_M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(deleted), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(remaining), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(oldestAgeMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(durationMs), 1]);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies40build__agent__launch__coordinator__point(outcome, preparedToWakeMs, wakeToClaimMs, claimBatchSize, eligibleCount, oldestEligibleAgeMs, maintainMs, versionRaw) {
  return new _M0TP37xmatrix8hub__mbt17runtime__policies17MbtAnalyticsPoint(["agent_launch_maintain", outcome, "none", _M0FP37xmatrix8hub__mbt17runtime__policies14coord__version(versionRaw), "all"], [_M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(preparedToWakeMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(wakeToClaimMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(claimBatchSize), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(eligibleCount), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(oldestEligibleAgeMs), _M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(maintainMs), 1]);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(v) {
  return _M0MPC16double6Double5round(_M0FP37xmatrix8hub__mbt17runtime__policies23clamp__nonneg__duration(v));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies39build__slow__message__coordination__log(outcome, errorCode, durations) {
  if (outcome === "ok" && durations.totalMs < 1000) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies39build__slow__message__coordination__logN6recordS2551;
  }
  return new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtSlowCoordinationLog(true, outcome === "error", _M0FP37xmatrix8hub__mbt17runtime__policies24coord__safe__error__code(errorCode), _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(durations.routeMs), _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(durations.prepareMs), _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(durations.reserveMs), _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(durations.encodeMs), _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(durations.appendMs), _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(durations.confirmMs), _M0FP37xmatrix8hub__mbt17runtime__policies24round__clamped__duration(durations.totalMs));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20bg__bounded__integer(raw, fallback, min, max) {
  if (raw === undefined) {
    return fallback;
  } else {
    const _Some = raw;
    const _s = _Some;
    const trimmed = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s);
    if (trimmed.length === 0) {
      return fallback;
    }
    const parsed = _M0FP37xmatrix8hub__mbt17runtime__policies18parse__nonneg__int(trimmed);
    return parsed >= min && parsed <= max ? parsed : fallback;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies27admission__retry__delay__ms(retryAfterMs, consecutiveRefusals, random) {
  const base = retryAfterMs > 500 ? retryAfterMs : 500;
  const raw_exp = consecutiveRefusals > 1 ? consecutiveRefusals - 1 | 0 : 0;
  const exp = raw_exp > 6 ? 6 : raw_exp;
  const factor = (1 << exp) + 0;
  const scaled = base * factor;
  const bounded = scaled < 30000 ? scaled : 30000;
  const jitter = random < 0 ? 0 : random > 1 ? 1 : random;
  return bounded + _M0MPC16double6Double5floor(jitter * bounded);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies29background__admission__budget(passLimitRaw, stripesRaw) {
  const limit = _M0FP37xmatrix8hub__mbt17runtime__policies20bg__bounded__integer(passLimitRaw, 8, 1, 1024);
  const raw_stripes = _M0FP37xmatrix8hub__mbt17runtime__policies20bg__bounded__integer(stripesRaw, 4, 1, 256);
  const stripes = raw_stripes < limit ? raw_stripes : limit;
  if (stripes === 0) {
    $panic();
  }
  const stripe_limit = limit / stripes | 0;
  if (2 === 0) {
    $panic();
  }
  const half = stripe_limit / 2 | 0;
  const maint = half > 1 ? half : 1;
  return new _M0TP37xmatrix8hub__mbt17runtime__policies28MbtBackgroundAdmissionBudget(stripes, stripe_limit, maint);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies17admission__stripe(channelId, stripes) {
  let hash = -2128831035;
  const len = channelId.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      hash = hash ^ (i >>> 0 < channelId.length ? channelId.charCodeAt(i) : $oob());
      hash = Math.imul(hash, 16777619) | 0;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (stripes === 0) {
    $panic();
  }
  return (hash >>> 0) % (stripes >>> 0) | 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30background__admission__acquire(holders, limit, maintenanceLimit, leaseMs, holder, lane, now) {
  const active = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolderE([], 0);
  let held_idx = -1;
  let maint_count = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < holders.length) {
      const p = i >>> 0 < holders.length ? holders[i] : $oob();
      if (p.expiresAt > now) {
        if (p.holder === holder) {
          held_idx = active.len;
        }
        if (p.lane === "maintenance") {
          maint_count = maint_count + 1 | 0;
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(active, p);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const fits = active.len < limit && (lane === "interactive" || maint_count < maintenanceLimit);
  if (held_idx >= 0) {
    const _bind = held_idx;
    if (_bind < 0 || _bind >= active.len) {
      $panic();
    }
    const existing = active.buf[_bind];
    const _bind$2 = held_idx;
    const _bind$3 = new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolder(existing.holder, existing.lane, now + leaseMs);
    if (_bind$2 < 0 || _bind$2 >= active.len) {
      $panic();
    }
    active.buf[_bind$2] = _bind$3;
    return new _M0TP37xmatrix8hub__mbt17runtime__policies26MbtBackgroundAcquireResult(true, 0, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolderE(active.buf, 0, active.len)));
  }
  if (fits) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(active, new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolder(holder, lane, now + leaseMs));
    return new _M0TP37xmatrix8hub__mbt17runtime__policies26MbtBackgroundAcquireResult(true, 0, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolderE(active.buf, 0, active.len)));
  }
  let soonest = 1 / 0;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < active.len) {
      if (i < 0 || i >= active.len) {
        $panic();
      }
      const p = active.buf[i];
      if (lane === "interactive" || (active.len < limit || p.lane === "maintenance")) {
        if (p.expiresAt < soonest) {
          soonest = p.expiresAt;
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const max_retry = lane === "interactive" ? 500 : 2000;
  const wait_ms = soonest - now;
  const capped = wait_ms < max_retry ? wait_ms : max_retry;
  const retry_ms = capped > 500 ? capped : 500;
  return new _M0TP37xmatrix8hub__mbt17runtime__policies26MbtBackgroundAcquireResult(false, retry_ms, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies25MbtBackgroundPermitHolderE(active.buf, 0, active.len)));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies45postgres__admin__overview__rolled__facts__sql(activityGroupsSql) {
  return `rollup_state AS (\n  SELECT settled_through FROM data.admin_activity_rollup WHERE singleton AND settled_through IS NOT NULL\n),\nfacts AS MATERIALIZED (\n  SELECT space_id, day, author_kind, user_id, messages, own_messages, last_sent_at\n    FROM data.admin_activity_days WHERE day <= (SELECT settled_through FROM rollup_state)\n  UNION ALL\n  ${activityGroupsSql}\n)`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies47postgres__admin__overview__unrolled__facts__sql(activityGroupsSql) {
  return `rollup_state AS (SELECT NULL::date AS settled_through),\nfacts AS MATERIALIZED (${activityGroupsSql})`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies39build__postgres__admin__overview__query(facts) {
  return `WITH ${facts},\ntotals AS (\nWITH space_totals AS (\n          SELECT COUNT(*) AS spaces FROM data.spaces\n        ), channel_totals AS (\n          SELECT COUNT(*) AS channels,\n            COUNT(*) AS active_channels FROM data.channels\n        ), message_totals AS (\n          SELECT COALESCE(SUM(messages), 0) AS messages,\n            COALESCE(SUM(messages) FILTER (WHERE day >= $2::date - 6), 0) AS messages_last_7d,\n            COALESCE(SUM(messages) FILTER (WHERE author_kind = 'user'), 0) AS human_messages,\n            COALESCE(SUM(messages) FILTER (WHERE author_kind = 'agent'), 0) AS agent_messages\n           FROM facts\n        ), run_totals AS (\n          SELECT COUNT(*) AS runs,\n            COUNT(*) FILTER (WHERE status IN ('starting', 'running')) AS active_runs FROM data.runs\n        )\n        SELECT space_totals.*, channel_totals.*, message_totals.*,\n          (SELECT COUNT(*) FROM data.messages WHERE container_kind = 'channel' AND deleted_at IS NULL AND sent_at >= $1) AS messages_last_24h,\n          (SELECT COUNT(*) FROM data.space_agent_registrations) AS agent_registrations,\n          run_totals.*, (SELECT COUNT(*) FROM data.instances) AS agent_instances,\n          (SELECT COALESCE(SUM(logical_bytes), 0) FROM data.space_storage_usage) AS storage_logical_bytes\n        FROM space_totals CROSS JOIN channel_totals CROSS JOIN message_totals\n        CROSS JOIN run_totals\n),\nspaces AS (\nWITH member_counts AS (\n          SELECT space_id, COUNT(*) AS members FROM data.space_members GROUP BY space_id\n        ), channel_counts AS (\n          SELECT space_id, COUNT(*) AS channels,\n            COUNT(*) AS active_channels\n           FROM data.channels GROUP BY space_id\n        ), agent_counts AS (\n          SELECT space_id, COUNT(*) AS agent_registrations FROM data.space_agent_registrations GROUP BY space_id\n        ), message_counts AS (\n          SELECT space_id, SUM(messages) AS messages,\n            SUM(messages) FILTER (WHERE day >= $2::date - 6) AS messages_last_7d,\n            MAX(last_sent_at) AS last_message_at\n           FROM facts GROUP BY space_id\n        )\n       SELECT s.space_id AS id, s.name, s.owner_user_id,\n        COALESCE(member_counts.members, 0) AS members,\n        COALESCE(channel_counts.channels, 0) AS channels,\n        COALESCE(channel_counts.active_channels, 0) AS active_channels,\n        COALESCE(agent_counts.agent_registrations, 0) AS agent_registrations,\n        COALESCE(message_counts.messages, 0) AS messages,\n        COALESCE(message_counts.messages_last_7d, 0) AS messages_last_7d,\n        s.created_at, message_counts.last_message_at\n       FROM data.spaces s LEFT JOIN member_counts USING (space_id)\n       LEFT JOIN channel_counts USING (space_id) LEFT JOIN agent_counts USING (space_id)\n       LEFT JOIN message_counts USING (space_id)\n       ORDER BY s.created_at DESC, s.space_id LIMIT $3\n),\nusers AS (\nWITH membership_users AS (\n          SELECT user_id, MIN(email) AS email, COUNT(*) AS spaces,\n            COUNT(*) FILTER (WHERE role = 'owner') AS owned_spaces,\n            MIN(created_at) AS first_seen_at FROM data.space_members GROUP BY user_id\n        ), agent_counts AS (\n          SELECT owner_user_id AS user_id, COUNT(*) AS agent_registrations\n           FROM data.space_agent_registrations GROUP BY owner_user_id\n        ), message_counts AS (\n          SELECT user_id, COALESCE(SUM(messages) FILTER (WHERE author_kind = 'user'), 0) AS messages,\n            MAX(last_sent_at) AS last_message_at\n           FROM facts WHERE author_kind IN ('user', 'agent') AND user_id <> '' GROUP BY user_id\n        )\n       SELECT membership_users.*, COALESCE(agent_counts.agent_registrations, 0) AS agent_registrations,\n        COALESCE(message_counts.messages, 0) AS messages, message_counts.last_message_at,\n        COUNT(*) OVER () AS total_count\n       FROM membership_users LEFT JOIN agent_counts USING (user_id)\n       LEFT JOIN message_counts USING (user_id)\n       ORDER BY spaces DESC, first_seen_at, user_id\n       LIMIT 10000\n),\nuser_days AS (\nSELECT user_id,\n        array_agg(DISTINCT day - DATE '1970-01-01' ORDER BY day - DATE '1970-01-01') AS days,\n        COUNT(*) OVER () AS total_count\n       FROM facts WHERE own_messages > 0 AND day >= $4::date - 29 AND day <= $5::date\n       GROUP BY user_id ORDER BY user_id\n       LIMIT 10000\n),\nactivity AS (\nWITH daily_counts AS (\n        SELECT day, SUM(messages) AS messages,\n          SUM(messages) FILTER (WHERE author_kind = 'user') AS human_messages,\n          SUM(messages) FILTER (WHERE author_kind = 'agent') AS agent_messages,\n          SUM(own_messages) AS own_messages,\n          COUNT(DISTINCT space_id) FILTER (WHERE own_messages > 0) AS active_spaces\n         FROM facts WHERE day >= $4::date AND day <= $5::date\n         GROUP BY day\n       ), daily_runs AS (\n        SELECT (created_at AT TIME ZONE 'UTC')::date AS day, COUNT(*) AS runs_started\n         FROM data.runs\n         WHERE created_at >= $4::date::timestamp AT TIME ZONE 'UTC'\n           AND created_at < ($5::date + 1)::timestamp AT TIME ZONE 'UTC'\n         GROUP BY 1\n       )\n       SELECT to_char(days.day, 'YYYY-MM-DD') AS day,\n         COALESCE(daily_counts.messages, 0) AS messages,\n         COALESCE(daily_counts.human_messages, 0) AS human_messages,\n         COALESCE(daily_counts.agent_messages, 0) AS agent_messages,\n         COALESCE(daily_counts.own_messages, 0) AS own_messages,\n         COALESCE(daily_counts.active_spaces, 0) AS active_spaces,\n         COALESCE(daily_runs.runs_started, 0) AS runs_started\n        FROM (SELECT series::date AS day\n          FROM generate_series($4::date::timestamp, $5::date::timestamp, interval '1 day') AS series) AS days\n        LEFT JOIN daily_counts USING (day) LEFT JOIN daily_runs USING (day) ORDER BY days.day\n),\nstorage AS (\nSELECT category, SUM(logical_rows) AS rows, SUM(logical_bytes) AS logical_bytes,\n        MAX(updated_at) AS updated_at FROM data.space_storage_usage\n       GROUP BY category ORDER BY logical_bytes DESC, category\n       LIMIT 1001\n),\nmachines AS (\nSELECT owner_user_id, MIN(owner_email) AS email, COUNT(*) AS machines,\n        COUNT(*) FILTER (WHERE status = 'online') AS online_machines,\n        COUNT(*) OVER () AS total_count\n       FROM data.machine_daemons WHERE $6::boolean GROUP BY owner_user_id ORDER BY owner_user_id\n       LIMIT 10000\n)\nSELECT\n  (SELECT settled_through FROM rollup_state) AS settled_through,\n  COALESCE((SELECT json_agg(totals) FROM totals), '[]'::json) AS totals,\n  COALESCE((SELECT json_agg(spaces ORDER BY created_at DESC, id) FROM spaces), '[]'::json) AS spaces,\n  COALESCE((SELECT json_agg(users ORDER BY spaces DESC, first_seen_at, user_id) FROM users), '[]'::json) AS users,\n  COALESCE((SELECT json_agg(user_days ORDER BY user_id) FROM user_days), '[]'::json) AS user_days,\n  COALESCE((SELECT json_agg(activity ORDER BY day) FROM activity), '[]'::json) AS activity,\n  COALESCE((SELECT json_agg(storage ORDER BY logical_bytes DESC, category) FROM storage), '[]'::json) AS storage,\n  COALESCE((SELECT json_agg(machine_row ORDER BY owner_user_id) FROM machines machine_row), '[]'::json) AS machines`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies39postgres__admin__overview__state__query() {
  return "SELECT settled_through\n  FROM data.admin_activity_rollup WHERE singleton";
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23okf__is__reserved__file(path) {
  const slash = _M0FP37xmatrix8hub__mbt17runtime__policies26str__last__index__of__char(path, 47);
  const base = slash < 0 ? path : _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(path, slash + 1 | 0, path.length);
  return base === "index.md" || base === "log.md";
}
function _M0FP37xmatrix8hub__mbt17runtime__policies35is__unicode__letter__or__number__cp(cp) {
  if (cp < 128) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(cp);
  }
  if (cp >= 192 && (cp <= 767 && (cp !== 215 && cp !== 247)) || (cp >= 880 && (cp <= 8191 && cp !== 894) || (cp >= 12352 && cp <= 40959 || (cp >= 44032 && cp <= 55215 || (cp >= 63744 && cp <= 64255 || (cp >= 65296 && cp <= 65305 || (cp >= 65313 && cp <= 65338 || (cp >= 65345 && cp <= 65370 || cp >= 131072 && cp <= 195103)))))))) {
    return true;
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies12next__cp__at(s, i) {
  const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
  if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < s.length)) {
    const _p = i + 1 | 0;
    const lo = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
    if (lo >= 56320 && lo <= 57343) {
      return { _0: (65536 + (c - 55296 << 10) | 0) + (lo - 56320 | 0) | 0, _1: 2 };
    }
  }
  return { _0: c, _1: 1 };
}
function _M0FP37xmatrix8hub__mbt17runtime__policies27okf__agent__name__slug__raw(normalizedLabel) {
  const len = normalizedLabel.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  let in_dash = false;
  while (true) {
    if (i < len) {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies12next__cp__at(normalizedLabel, i);
      const _cp = _bind._0;
      const _step = _bind._1;
      const keep = _M0FP37xmatrix8hub__mbt17runtime__policies35is__unicode__letter__or__number__cp(_cp) || (_cp === 46 || (_cp === 95 || _cp === 45));
      if (keep) {
        in_dash = false;
        const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(normalizedLabel, i, i + _step | 0);
        buf.val = `${buf.val}${_p}`;
      } else {
        if (!in_dash) {
          in_dash = true;
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 45);
        }
      }
      i = i + _step | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies18okf__format__actor(kind, id, trimmedAgentName) {
  if (kind === "user") {
    return `human:${id}`;
  }
  const name = trimmedAgentName.length > 0 ? trimmedAgentName : "agent";
  return `${name}/xmatrix`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19strip__list__marker(line) {
  const len = line.length;
  if (len === 0) {
    return line;
  }
  const c0 = 0 >>> 0 < line.length ? line.charCodeAt(0) : $oob();
  let pos = 0;
  if (c0 === 45 || (c0 === 42 || c0 === 43)) {
    pos = 1;
  } else {
    if (c0 >= 48 && c0 <= 57) {
      let j = 0;
      while (true) {
        let _tmp;
        if (j < len) {
          const _p = j;
          const _p$2 = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
          _tmp = _p$2 >= 48 && _p$2 <= 57;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          j = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp;
      if (j < len) {
        const _p = j;
        _tmp = (_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 46;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        pos = j + 1 | 0;
      } else {
        return line;
      }
    } else {
      return line;
    }
  }
  let _tmp;
  if (pos >= len) {
    _tmp = true;
  } else {
    const _p = pos;
    _tmp = !_M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob());
  }
  if (_tmp) {
    return line;
  }
  while (true) {
    let _tmp$2;
    if (pos < len) {
      const _p = pos;
      _tmp$2 = _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob());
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
  let _tmp$2;
  if ((pos + 3 | 0) < len) {
    let _tmp$3;
    const _p = pos;
    if ((_p >>> 0 < line.length ? line.charCodeAt(_p) : $oob()) === 91) {
      const _p$2 = pos + 2 | 0;
      _tmp$3 = (_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob()) === 93;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    const _p = pos + 1 | 0;
    const mid = _p >>> 0 < line.length ? line.charCodeAt(_p) : $oob();
    let _tmp$3;
    if (mid === 32 || (mid === 120 || mid === 88)) {
      const _p$2 = pos + 3 | 0;
      _tmp$3 = _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob());
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      pos = pos + 3 | 0;
      while (true) {
        let _tmp$4;
        if (pos < len) {
          const _p$2 = pos;
          _tmp$4 = _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p$2 >>> 0 < line.length ? line.charCodeAt(_p$2) : $oob());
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
    }
  }
  return _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(line, pos, len);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22okf__page__description(body) {
  const lines = _M0FP37xmatrix8hub__mbt17runtime__policies11split__char(body, 10);
  let fenced = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < lines.len) {
      _L: {
        if (i < 0 || i >= lines.len) {
          $panic();
        }
        const line = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(lines.buf[i]);
        if (_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(line, "```") || _M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(line, "~~~")) {
          fenced = !fenced;
          break _L;
        }
        if (fenced || line.length === 0) {
          break _L;
        }
        const c0 = 0 >>> 0 < line.length ? line.charCodeAt(0) : $oob();
        if (c0 === 35 || (c0 === 124 || (c0 === 62 || (c0 === 60 || (_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(line, "---") || _M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(line, "![")))))) {
          break _L;
        }
        const text = _M0FP37xmatrix8hub__mbt17runtime__policies18collapse__ws__trim(_M0FP37xmatrix8hub__mbt17runtime__policies19strip__list__marker(line));
        if (text.length === 0) {
          break _L;
        }
        if (text.length <= 200) {
          return text;
        }
        const cut = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(text, 0, 200);
        const last_sp = _M0FP37xmatrix8hub__mbt17runtime__policies26str__last__index__of__char(cut, 32);
        const end = last_sp > 120 ? last_sp : 120;
        return `${_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(cut, 0, end)}…`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies14scan__page__id(s, start) {
  const len = s.length;
  if (start >= len || !_M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(start >>> 0 < s.length ? s.charCodeAt(start) : $oob())) {
    return -1;
  }
  let end = start + 1 | 0;
  const limit = (start + 80 | 0) < len ? start + 80 | 0 : len;
  while (true) {
    if (end < limit) {
      const _p = end;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (_M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(c) || (c === 95 || c === 45)) {
        end = end + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  return end;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19scan__okf__fragment(s, start) {
  const len = s.length;
  if (start >= len || (start >>> 0 < s.length ? s.charCodeAt(start) : $oob()) !== 35) {
    return start;
  }
  let pos = start + 1 | 0;
  let count = 0;
  while (true) {
    if (pos < len && count < 180) {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies12next__cp__at(s, pos);
      const _cp = _bind._0;
      const _step = _bind._1;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies35is__unicode__letter__or__number__cp(_cp) || (_cp === 95 || _cp === 45)) {
        pos = pos + _step | 0;
        count = count + 1 | 0;
      } else {
        break;
      }
      continue;
    } else {
      break;
    }
  }
  return count === 0 ? start : pos;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies18lookup__page__file(file_map, page_id, fragment) {
  const _bind = _M0MPB3Map3getGssE(file_map, page_id);
  if (_bind === undefined) {
    const _bind$2 = _M0MPB3Map3getGssE(file_map, _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(page_id));
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$2;
      const _f = _Some;
      return `/${_f}${fragment}`;
    }
  } else {
    const _Some = _bind;
    const _f = _Some;
    return `/${_f}${fragment}`;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16okf__link__pages(body, fileKeys, fileVals) {
  const _bind = [];
  const file_map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const n = fileKeys.length < fileVals.length ? fileKeys.length : fileVals.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _M0MPB3Map3setGssE(file_map, i >>> 0 < fileKeys.length ? fileKeys[i] : $oob(), i >>> 0 < fileVals.length ? fileVals[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const pass1 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = body.length;
  let i = 0;
  while (true) {
    if (i < len) {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(body, i, "](page:")) {
        const id_start = i + 7 | 0;
        const id_end = _M0FP37xmatrix8hub__mbt17runtime__policies14scan__page__id(body, id_start);
        if (id_end > id_start) {
          const frag_end = _M0FP37xmatrix8hub__mbt17runtime__policies19scan__okf__fragment(body, id_end);
          if (frag_end < len && (frag_end >>> 0 < body.length ? body.charCodeAt(frag_end) : $oob()) === 41) {
            const page_id = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(body, id_start, id_end);
            const fragment = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(body, id_end, frag_end);
            const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies18lookup__page__file(file_map, page_id, fragment);
            if (_bind$2 === undefined) {
            } else {
              const _Some = _bind$2;
              const _link = _Some;
              const _p = "](";
              pass1.val = `${pass1.val}${_p}`;
              pass1.val = `${pass1.val}${_link}`;
              _M0IPB13StringBuilderPB6Logger11write__char(pass1, 41);
              i = frag_end + 1 | 0;
              continue;
            }
          }
        }
      }
      const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(body, i, i + 1 | 0);
      pass1.val = `${pass1.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const mid = pass1.val;
  const pass2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const mlen = mid.length;
  let j = 0;
  while (true) {
    if (j < mlen) {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(mid, j, "page:")) {
        let prev_ok;
        if (j === 0) {
          prev_ok = true;
        } else {
          const _p = j - 1 | 0;
          const prev = _p >>> 0 < mid.length ? mid.charCodeAt(_p) : $oob();
          prev_ok = prev !== 91 && (prev !== 40 && !_M0FP37xmatrix8hub__mbt17runtime__policies15is__ascii__word(prev));
        }
        if (prev_ok) {
          const id_start = j + 5 | 0;
          const id_end = _M0FP37xmatrix8hub__mbt17runtime__policies14scan__page__id(mid, id_start);
          if (id_end > id_start) {
            const frag_end = _M0FP37xmatrix8hub__mbt17runtime__policies19scan__okf__fragment(mid, id_end);
            const page_id = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(mid, id_start, id_end);
            const fragment = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(mid, id_end, frag_end);
            const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies18lookup__page__file(file_map, page_id, fragment);
            if (_bind$2 === undefined) {
            } else {
              const _Some = _bind$2;
              const _link = _Some;
              const whole = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(mid, j, frag_end);
              _M0IPB13StringBuilderPB6Logger11write__char(pass2, 91);
              pass2.val = `${pass2.val}${whole}`;
              const _p = "](";
              pass2.val = `${pass2.val}${_p}`;
              pass2.val = `${pass2.val}${_link}`;
              _M0IPB13StringBuilderPB6Logger11write__char(pass2, 41);
              j = frag_end;
              continue;
            }
          }
        }
      }
      const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(mid, j, j + 1 | 0);
      pass2.val = `${pass2.val}${_p}`;
      j = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return pass2.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26okf__resolve__bundle__path(fromFile, link) {
  const parts = new _M0TPB5ArrayGsE([], 0);
  if (!_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(link, "/")) {
    const from_parts = _M0FP37xmatrix8hub__mbt17runtime__policies11split__char(fromFile, 47);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < (from_parts.len - 1 | 0)) {
        if (i < 0 || i >= from_parts.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(parts, from_parts.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let start = 0;
  while (true) {
    let _tmp;
    if (start < link.length) {
      const _p = start;
      _tmp = (_p >>> 0 < link.length ? link.charCodeAt(_p) : $oob()) === 47;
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
  const segments = _M0FP37xmatrix8hub__mbt17runtime__policies11split__char(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(link, start, link.length), 47);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < segments.len) {
      _L: {
        if (i < 0 || i >= segments.len) {
          $panic();
        }
        const seg = segments.buf[i];
        if (seg.length === 0 || seg === ".") {
          break _L;
        }
        if (seg === "..") {
          if (parts.len === 0) {
            return undefined;
          }
          _M0MPC15array5Array3popGsE(parts);
          break _L;
        }
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(parts, seg);
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return parts.len === 0 ? undefined : _M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(parts, "/");
}
function _M0FP37xmatrix8hub__mbt17runtime__policies8hex__val(c) {
  return c >= 48 && c <= 57 ? c - 48 | 0 : c >= 97 && c <= 102 ? (c - 97 | 0) + 10 | 0 : c >= 65 && c <= 70 ? (c - 65 | 0) + 10 | 0 : -1;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies27decode__uri__component__mbt(raw) {
  const len = raw.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < raw.length ? raw.charCodeAt(_p) : $oob();
      if (c !== 37) {
        const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(raw, i, i + 1 | 0);
        buf.val = `${buf.val}${_p$2}`;
        i = i + 1 | 0;
        continue;
      }
      if ((i + 2 | 0) >= len) {
        return undefined;
      }
      const _p$2 = i + 1 | 0;
      const hi = _M0FP37xmatrix8hub__mbt17runtime__policies8hex__val(_p$2 >>> 0 < raw.length ? raw.charCodeAt(_p$2) : $oob());
      const _p$3 = i + 2 | 0;
      const lo = _M0FP37xmatrix8hub__mbt17runtime__policies8hex__val(_p$3 >>> 0 < raw.length ? raw.charCodeAt(_p$3) : $oob());
      if (hi < 0 || lo < 0) {
        return undefined;
      }
      const b0 = hi << 4 | lo;
      i = i + 3 | 0;
      if (b0 < 128) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, b0);
        continue;
      }
      let needed;
      if ((b0 & 224) === 192) {
        needed = 1;
      } else {
        if ((b0 & 240) === 224) {
          needed = 2;
        } else {
          if ((b0 & 248) === 240) {
            needed = 3;
          } else {
            return undefined;
          }
        }
      }
      let cp = needed === 1 ? b0 & 31 : needed === 2 ? b0 & 15 : b0 & 7;
      let _tmp = 0;
      while (true) {
        const k = _tmp;
        if (k < needed) {
          let _tmp$2;
          if ((i + 2 | 0) >= len) {
            _tmp$2 = true;
          } else {
            const _p$4 = i;
            _tmp$2 = (_p$4 >>> 0 < raw.length ? raw.charCodeAt(_p$4) : $oob()) !== 37;
          }
          if (_tmp$2) {
            return undefined;
          }
          const _p$4 = i + 1 | 0;
          const h = _M0FP37xmatrix8hub__mbt17runtime__policies8hex__val(_p$4 >>> 0 < raw.length ? raw.charCodeAt(_p$4) : $oob());
          const _p$5 = i + 2 | 0;
          const l = _M0FP37xmatrix8hub__mbt17runtime__policies8hex__val(_p$5 >>> 0 < raw.length ? raw.charCodeAt(_p$5) : $oob());
          if (h < 0 || l < 0) {
            return undefined;
          }
          const bx = h << 4 | l;
          if ((bx & 192) !== 128) {
            return undefined;
          }
          cp = cp << 6 | bx & 63;
          i = i + 3 | 0;
          _tmp = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (needed === 1 && cp < 128 || (needed === 2 && (cp < 2048 || cp >= 55296 && cp <= 57343) || needed === 3 && (cp < 65536 || cp > 1114111))) {
        return undefined;
      }
      _M0IPB13StringBuilderPB6Logger11write__char(buf, cp);
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16has__uri__scheme(s) {
  const len = s.length;
  if (len < 2 || !_M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alpha(0 >>> 0 < s.length ? s.charCodeAt(0) : $oob())) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 58) {
        return true;
      }
      if (!_M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(c) && (c !== 43 && (c !== 46 && c !== 45))) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies18okf__unlink__pages(body, file, pageKeys, pageVals) {
  const _bind = [];
  const page_map = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const n = pageKeys.length < pageVals.length ? pageKeys.length : pageVals.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _M0MPB3Map3setGssE(page_map, i >>> 0 < pageKeys.length ? pageKeys[i] : $oob(), i >>> 0 < pageVals.length ? pageVals[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const pass1 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const len = body.length;
  let i = 0;
  while (true) {
    if (i < len) {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(body, i, "[page:")) {
        const id_start = i + 6 | 0;
        const id_end = _M0FP37xmatrix8hub__mbt17runtime__policies14scan__page__id(body, id_start);
        if (id_end > id_start) {
          const frag_end = _M0FP37xmatrix8hub__mbt17runtime__policies19scan__okf__fragment(body, id_end);
          if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(body, frag_end, "](")) {
            let k = frag_end + 2 | 0;
            while (true) {
              let _tmp$2;
              if (k < len) {
                let _tmp$3;
                const _p = k;
                if ((_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) !== 41) {
                  const _p$2 = k;
                  _tmp$3 = !_M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p$2 >>> 0 < body.length ? body.charCodeAt(_p$2) : $oob());
                } else {
                  _tmp$3 = false;
                }
                _tmp$2 = _tmp$3;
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
            let _tmp$2;
            if (k < len) {
              const _p = k;
              _tmp$2 = (_p >>> 0 < body.length ? body.charCodeAt(_p) : $oob()) === 41;
            } else {
              _tmp$2 = false;
            }
            if (_tmp$2) {
              const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(body, i + 1 | 0, frag_end);
              pass1.val = `${pass1.val}${_p}`;
              i = k + 1 | 0;
              continue;
            }
          }
        }
      }
      const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(body, i, i + 1 | 0);
      pass1.val = `${pass1.val}${_p}`;
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const mid = pass1.val;
  const pass2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const mlen = mid.length;
  let j = 0;
  while (true) {
    if (j < mlen) {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(mid, j, "](")) {
        let k = j + 2 | 0;
        while (true) {
          let _tmp$2;
          if (k < mlen) {
            let _tmp$3;
            const _p = k;
            if ((_p >>> 0 < mid.length ? mid.charCodeAt(_p) : $oob()) !== 41) {
              const _p$2 = k;
              _tmp$3 = !_M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p$2 >>> 0 < mid.length ? mid.charCodeAt(_p$2) : $oob());
            } else {
              _tmp$3 = false;
            }
            _tmp$2 = _tmp$3;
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
        let _tmp$2;
        if (k < mlen) {
          const _p = k;
          _tmp$2 = (_p >>> 0 < mid.length ? mid.charCodeAt(_p) : $oob()) === 41;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          const raw_target = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(mid, j + 2 | 0, k);
          if (!_M0FP37xmatrix8hub__mbt17runtime__policies16has__uri__scheme(raw_target)) {
            const hash_idx = _M0FP37xmatrix8hub__mbt17runtime__policies20str__index__of__from(raw_target, "#", 0);
            const link_part = hash_idx < 0 ? raw_target : _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(raw_target, 0, hash_idx);
            const frag_part = hash_idx < 0 ? "" : _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(raw_target, hash_idx, raw_target.length);
            if (link_part.length > 3 && _M0FP37xmatrix8hub__mbt17runtime__policies15str__ends__with(_M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(link_part), ".md")) {
              const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies27decode__uri__component__mbt(link_part);
              if (_bind$2 === undefined) {
              } else {
                const _Some = _bind$2;
                const _decoded = _Some;
                const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies26okf__resolve__bundle__path(file, _decoded);
                if (_bind$3 === undefined) {
                } else {
                  const _Some$2 = _bind$3;
                  const _resolved = _Some$2;
                  const _bind$4 = _M0MPB3Map3getGssE(page_map, _resolved);
                  if (_bind$4 === undefined) {
                  } else {
                    const _Some$3 = _bind$4;
                    const _page_id = _Some$3;
                    const _p = "](page:";
                    pass2.val = `${pass2.val}${_p}`;
                    pass2.val = `${pass2.val}${_page_id}`;
                    pass2.val = `${pass2.val}${frag_part}`;
                    _M0IPB13StringBuilderPB6Logger11write__char(pass2, 41);
                    j = k + 1 | 0;
                    continue;
                  }
                }
              }
            }
          }
        }
      }
      const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(mid, j, j + 1 | 0);
      pass2.val = `${pass2.val}${_p}`;
      j = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return pass2.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22okf__concept__document(page, fileKeys, fileVals) {
  const lines = new _M0TPB5ArrayGsE(["---", "type: xMatrix Page", `title: ${_M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal(page.title)}`], 3);
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies22okf__page__description(page.body);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _desc = _Some;
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `description: ${_M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal(_desc)}`);
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `resource: ${_M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal(page.resource)}`);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `generated: { by: ${_M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal(page.actor)}, at: ${page.createdAt} }`);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `xmatrix_page: ${_M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal(page.pageId)}`);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `xmatrix_revision: ${_M0MPC13int3Int18to__string_2einner(page.revision, 10)}`);
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, "---");
  return `${_M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(lines, "\n")}\n${_M0FP37xmatrix8hub__mbt17runtime__policies16okf__link__pages(page.body, fileKeys, fileVals)}`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23okf__split__frontmatter(text) {
  const normalized = text.length > 0 && (0 >>> 0 < text.length ? text.charCodeAt(0) : $oob()) === 65279 ? _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(text, 1, text.length) : text;
  let open_len;
  if (_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(normalized, "---\r\n")) {
    open_len = 5;
  } else {
    if (_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(normalized, "---\n")) {
      open_len = 4;
    } else {
      return new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtOkfFrontmatterSplit(undefined, text);
    }
  }
  const nlen = normalized.length;
  let line_start = open_len;
  while (true) {
    if (line_start <= nlen) {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies21str__starts__with__at(normalized, line_start, "---")) {
        let p = line_start + 3 | 0;
        while (true) {
          let _tmp;
          if (p < nlen) {
            let _tmp$2;
            const _p = p;
            if ((_p >>> 0 < normalized.length ? normalized.charCodeAt(_p) : $oob()) === 32) {
              _tmp$2 = true;
            } else {
              const _p$2 = p;
              _tmp$2 = (_p$2 >>> 0 < normalized.length ? normalized.charCodeAt(_p$2) : $oob()) === 9;
            }
            _tmp = _tmp$2;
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
        if (p === nlen) {
          return new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtOkfFrontmatterSplit(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(normalized, 0, p), _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(normalized, p, nlen));
        }
        const _p = p;
        if ((_p >>> 0 < normalized.length ? normalized.charCodeAt(_p) : $oob()) === 10) {
          return new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtOkfFrontmatterSplit(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(normalized, 0, p + 1 | 0), _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(normalized, p + 1 | 0, nlen));
        }
        let _tmp;
        const _p$2 = p;
        if ((_p$2 >>> 0 < normalized.length ? normalized.charCodeAt(_p$2) : $oob()) === 13) {
          let _tmp$2;
          if ((p + 1 | 0) < nlen) {
            const _p$3 = p + 1 | 0;
            _tmp$2 = (_p$3 >>> 0 < normalized.length ? normalized.charCodeAt(_p$3) : $oob()) === 10;
          } else {
            _tmp$2 = false;
          }
          _tmp = _tmp$2;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          return new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtOkfFrontmatterSplit(_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(normalized, 0, p + 2 | 0), _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(normalized, p + 2 | 0, nlen));
        }
      }
      const next_nl = _M0FP37xmatrix8hub__mbt17runtime__policies20str__index__of__from(normalized, "\n", line_start);
      if (next_nl < 0) {
        break;
      }
      line_start = next_nl + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtOkfFrontmatterSplit(undefined, text);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__title(frontmatter) {
  let fm;
  if (frontmatter === undefined) {
    return undefined;
  } else {
    const _Some = frontmatter;
    fm = _Some;
  }
  const lines = _M0FP37xmatrix8hub__mbt17runtime__policies11split__char(fm, 10);
  let raw_opt = undefined;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < lines.len) {
      if (i < 0 || i >= lines.len) {
        $panic();
      }
      let line = lines.buf[i];
      let _tmp$2;
      if (line.length > 0) {
        const _p = line;
        const _p$2 = line.length - 1 | 0;
        _tmp$2 = (_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) === 13;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        line = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(line, 0, line.length - 1 | 0);
      }
      if (_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(line, "title:")) {
        let s = 6;
        while (true) {
          let _tmp$3;
          if (s < line.length) {
            let _tmp$4;
            const _p = line;
            const _p$2 = s;
            if ((_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) === 32) {
              _tmp$4 = true;
            } else {
              const _p$3 = line;
              const _p$4 = s;
              _tmp$4 = (_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) === 9;
            }
            _tmp$3 = _tmp$4;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            s = s + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        let e = line.length;
        while (true) {
          let _tmp$3;
          if (e > s) {
            let _tmp$4;
            const _p = line;
            const _p$2 = e - 1 | 0;
            if ((_p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob()) === 32) {
              _tmp$4 = true;
            } else {
              const _p$3 = line;
              const _p$4 = e - 1 | 0;
              _tmp$4 = (_p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob()) === 9;
            }
            _tmp$3 = _tmp$4;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            e = e - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (e > s) {
          raw_opt = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(line, s, e);
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = raw_opt;
  let raw;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    raw = _Some;
  }
  if (_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(raw, "\"")) {
    _L: {
      const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(raw);
      if (_bind$2 === undefined) {
        break _L;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        switch (_x.$tag) {
          case 4: {
            const _String = _x;
            const _s = _String._0;
            return _s;
          }
          case 3: {
            const _Number = _x;
            const _n = _Number._0;
            const _p = undefined;
            return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Number(_n, _p), false, 0, undefined);
          }
          case 1: {
            return _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__titleN6constrS2809;
          }
          case 2: {
            return _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__titleN6constrS2810;
          }
          case 0: {
            return _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__titleN6constrS2811;
          }
          default: {
            break _L;
          }
        }
      }
    }
    return undefined;
  }
  if (_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(raw, "'") && (_M0FP37xmatrix8hub__mbt17runtime__policies15str__ends__with(raw, "'") && raw.length > 1)) {
    const inner = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(raw, 1, raw.length - 1 | 0);
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const ilen = inner.length;
    let idx = 0;
    while (true) {
      if (idx < ilen) {
        let _tmp$2;
        if ((idx + 1 | 0) < ilen) {
          let _tmp$3;
          const _p = idx;
          if ((_p >>> 0 < inner.length ? inner.charCodeAt(_p) : $oob()) === 39) {
            const _p$2 = idx + 1 | 0;
            _tmp$3 = (_p$2 >>> 0 < inner.length ? inner.charCodeAt(_p$2) : $oob()) === 39;
          } else {
            _tmp$3 = false;
          }
          _tmp$2 = _tmp$3;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 39);
          idx = idx + 2 | 0;
        } else {
          const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(inner, idx, idx + 1 | 0);
          buf.val = `${buf.val}${_p}`;
          idx = idx + 1 | 0;
        }
        continue;
      } else {
        break;
      }
    }
    return buf.val;
  }
  const rlen = raw.length;
  let cut = rlen;
  let _tmp$2 = 0;
  while (true) {
    const idx = _tmp$2;
    if (idx < rlen) {
      if (_M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(idx >>> 0 < raw.length ? raw.charCodeAt(idx) : $oob())) {
        let k = idx;
        while (true) {
          let _tmp$3;
          if (k < rlen) {
            const _p = k;
            _tmp$3 = _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(_p >>> 0 < raw.length ? raw.charCodeAt(_p) : $oob());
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
        let _tmp$3;
        if (k < rlen) {
          const _p = k;
          _tmp$3 = (_p >>> 0 < raw.length ? raw.charCodeAt(_p) : $oob()) === 35;
        } else {
          _tmp$3 = false;
        }
        if (_tmp$3) {
          cut = idx;
          break;
        }
      }
      _tmp$2 = idx + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(raw, 0, cut);
  return out.length > 0 ? out : undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22sanitize__index__label(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c === 91 || (c === 93 || c === 10)) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt17runtime__policies30replace__newlines__with__space(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) === 10) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
      } else {
        const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix8hub__mbt17runtime__policies20okf__index__document(heading, entries, root) {
  const lines = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      const e = i >>> 0 < entries.length ? entries[i] : $oob();
      const href = e.directory ? `${e.name}/` : e.name;
      const label = _M0FP37xmatrix8hub__mbt17runtime__policies22sanitize__index__label(e.title);
      const _bind = e.description;
      let suffix;
      if (_bind === undefined) {
        suffix = "";
      } else {
        const _Some = _bind;
        const _d = _Some;
        suffix = _d.length > 0 ? ` - ${_d}` : "";
      }
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `* [${label}](${href})${suffix}`);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const head = root ? `---\nokf_version: ${_M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal("0.2")}\n---\n` : "";
  const body = _M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(lines, "\n");
  const tail = lines.len > 0 ? "\n" : "";
  return `${head}# ${_M0FP37xmatrix8hub__mbt17runtime__policies30replace__newlines__with__space(heading)}\n\n${body}${tail}`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies14build__huffman(lengths) {
  const counts = $make_array_len_and_init(16, 0);
  const symbols = $make_array_len_and_init(lengths.length, 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < lengths.length) {
      const l = i >>> 0 < lengths.length ? lengths[i] : $oob();
      if (l >>> 0 < counts.length) {
        counts[l] = (l >>> 0 < counts.length ? counts[l] : $oob()) + 1 | 0;
      } else {
        $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (0 >>> 0 < counts.length) {
    counts[0] = 0;
  } else {
    $oob();
  }
  const offsets = $make_array_len_and_init(16, 0);
  let _tmp$2 = 1;
  while (true) {
    const i = _tmp$2;
    if (i < 16) {
      const _tmp$3 = i - 1 | 0;
      const _tmp$4 = _tmp$3 >>> 0 < offsets.length ? offsets[_tmp$3] : $oob();
      const _tmp$5 = i - 1 | 0;
      if (i >>> 0 < offsets.length) {
        offsets[i] = _tmp$4 + (_tmp$5 >>> 0 < counts.length ? counts[_tmp$5] : $oob()) | 0;
      } else {
        $oob();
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
    if (i < lengths.length) {
      const l = i >>> 0 < lengths.length ? lengths[i] : $oob();
      if (l !== 0) {
        const pos = l >>> 0 < offsets.length ? offsets[l] : $oob();
        if (pos >>> 0 < symbols.length) {
          symbols[pos] = i;
        } else {
          $oob();
        }
        if (l >>> 0 < offsets.length) {
          offsets[l] = pos + 1 | 0;
        } else {
          $oob();
        }
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8hub__mbt17runtime__policies14InflateHuffman(counts, symbols);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22build__fixed__literals() {
  const lengths = $make_array_len_and_init(288, 8);
  let _tmp = 144;
  while (true) {
    const i = _tmp;
    if (i < 256) {
      if (i >>> 0 < lengths.length) {
        lengths[i] = 9;
      } else {
        $oob();
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 256;
  while (true) {
    const i = _tmp$2;
    if (i < 280) {
      if (i >>> 0 < lengths.length) {
        lengths[i] = 7;
      } else {
        $oob();
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix8hub__mbt17runtime__policies14build__huffman(lengths);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23build__fixed__distances() {
  return _M0FP37xmatrix8hub__mbt17runtime__policies14build__huffman($make_array_len_and_init(30, 5));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(r, count) {
  while (true) {
    if (r.bit_count < count) {
      if (r.position >= r.input.length) {
        r.error = "truncated deflate stream";
        return 0;
      }
      const _tmp = r.input;
      const _tmp$2 = r.position;
      const byte = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
      r.position = r.position + 1 | 0;
      r.bit_buffer = r.bit_buffer | byte << r.bit_count;
      r.bit_count = r.bit_count + 8 | 0;
      continue;
    } else {
      break;
    }
  }
  const mask = (1 << count >>> 0) - (1 >>> 0) | 0;
  const value = r.bit_buffer & mask;
  r.bit_buffer = r.bit_buffer >>> count | 0;
  r.bit_count = r.bit_count - count | 0;
  return value;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies14reader__symbol(r, table) {
  let code = 0;
  let first = 0;
  let index = 0;
  let _tmp = 1;
  while (true) {
    const length = _tmp;
    if (length < 16) {
      code = code | _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(r, 1);
      if (r.error.length > 0) {
        return 0;
      }
      const _tmp$2 = table.counts;
      const count = length >>> 0 < _tmp$2.length ? _tmp$2[length] : $oob();
      if ((code - count | 0) < first) {
        const _tmp$3 = table.symbols;
        const _tmp$4 = index + (code - first | 0) | 0;
        return _tmp$4 >>> 0 < _tmp$3.length ? _tmp$3[_tmp$4] : $oob();
      }
      index = index + count | 0;
      first = first + count | 0;
      first = first << 1;
      code = code << 1;
      _tmp = length + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  r.error = "invalid Huffman code";
  return 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(msg) {
  return new _M0TP37xmatrix8hub__mbt17runtime__policies16MbtInflateResult(false, msg, _M0MPC15bytes5Bytes4make(0, 0), 0);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies11inflate__at(input, start) {
  if (start < 0 || (start + 2 | 0) > input.length) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err("not a zlib stream");
  }
  const b0 = start >>> 0 < input.length ? input[start] : $oob();
  const _tmp = start + 1 | 0;
  const b1 = _tmp >>> 0 < input.length ? input[_tmp] : $oob();
  const header = b0 << 8 | b1;
  let _tmp$2;
  if ((b0 & 15) !== 8) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if (31 === 0) {
      $panic();
    }
    if ((header % 31 | 0) !== 0) {
      _tmp$3 = true;
    } else {
      _tmp$3 = (b1 & 32) !== 0;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err("not a zlib stream");
  }
  const length_base = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const length_extra = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const dist_base = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const dist_extra = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const code_length_order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  const fixed_literals = _M0FP37xmatrix8hub__mbt17runtime__policies22build__fixed__literals();
  const fixed_distances = _M0FP37xmatrix8hub__mbt17runtime__policies23build__fixed__distances();
  const reader = new _M0TP37xmatrix8hub__mbt17runtime__policies13InflateReader(input, start + 2 | 0, 0, 0, "");
  const out = new _M0TPB5ArrayGyE(new Uint8Array([]), 0);
  let last = 0;
  while (true) {
    if (last === 0) {
      last = _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 1);
      const block_type = _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 2);
      if (reader.error.length > 0) {
        return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(reader.error);
      }
      if (block_type === 0) {
        reader.bit_buffer = 0;
        reader.bit_count = 0;
        const at = reader.position;
        if ((at + 4 | 0) > input.length) {
          return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err("truncated deflate stream");
        }
        const _tmp$3 = at >>> 0 < input.length ? input[at] : $oob();
        const _tmp$4 = at + 1 | 0;
        const size = _tmp$3 | (_tmp$4 >>> 0 < input.length ? input[_tmp$4] : $oob()) << 8;
        reader.position = at + 4 | 0;
        if ((reader.position + size | 0) > input.length) {
          return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err("truncated deflate stream");
        }
        let _tmp$5 = 0;
        while (true) {
          const i = _tmp$5;
          if (i < size) {
            const _tmp$6 = reader.position + i | 0;
            _M0MPC15array5Array4pushGyE(out, _tmp$6 >>> 0 < input.length ? input[_tmp$6] : $oob());
            _tmp$5 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        reader.position = reader.position + size | 0;
        continue;
      }
      let literals = fixed_literals;
      let distances = fixed_distances;
      if (block_type === 2) {
        const literal_count = _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 5) + 257 | 0;
        const distance_count = _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 5) + 1 | 0;
        const code_count = _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 4) + 4 | 0;
        if (reader.error.length > 0) {
          return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(reader.error);
        }
        const code_lengths = $make_array_len_and_init(19, 0);
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < code_count) {
            const _tmp$4 = i >>> 0 < code_length_order.length ? code_length_order[i] : $oob();
            if (_tmp$4 >>> 0 < code_lengths.length) {
              code_lengths[_tmp$4] = _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 3);
            } else {
              $oob();
            }
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (reader.error.length > 0) {
          return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(reader.error);
        }
        const codes = _M0FP37xmatrix8hub__mbt17runtime__policies14build__huffman(code_lengths);
        const total_lengths = literal_count + distance_count | 0;
        const lengths = $make_array_len_and_init(total_lengths, 0);
        let i = 0;
        while (true) {
          if (i < total_lengths) {
            const sym = _M0FP37xmatrix8hub__mbt17runtime__policies14reader__symbol(reader, codes);
            if (reader.error.length > 0) {
              return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(reader.error);
            }
            if (sym < 16) {
              const _tmp$4 = i;
              if (_tmp$4 >>> 0 < lengths.length) {
                lengths[_tmp$4] = sym;
              } else {
                $oob();
              }
              i = i + 1 | 0;
              continue;
            }
            const repeat = sym === 16 ? 3 + _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 2) | 0 : sym === 17 ? 3 + _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 3) | 0 : 11 + _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, 7) | 0;
            if (reader.error.length > 0) {
              return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(reader.error);
            }
            let val;
            if (sym === 16) {
              const _tmp$4 = i - 1 | 0;
              val = _tmp$4 >>> 0 < lengths.length ? lengths[_tmp$4] : $oob();
            } else {
              val = 0;
            }
            let r_idx = 0;
            while (true) {
              if (r_idx < repeat && i < total_lengths) {
                const _tmp$4 = i;
                if (_tmp$4 >>> 0 < lengths.length) {
                  lengths[_tmp$4] = val;
                } else {
                  $oob();
                }
                i = i + 1 | 0;
                r_idx = r_idx + 1 | 0;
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
        let lit_lens;
        if (literal_count <= 0) {
          lit_lens = [];
        } else {
          const _p = $make_array_len_and_init(literal_count, 0 >>> 0 < lengths.length ? lengths[0] : $oob());
          let _tmp$4 = 1;
          while (true) {
            const _p$2 = _tmp$4;
            if (_p$2 < literal_count) {
              if (_p$2 >>> 0 < _p.length) {
                _p[_p$2] = _p$2 >>> 0 < lengths.length ? lengths[_p$2] : $oob();
              } else {
                $oob();
              }
              _tmp$4 = _p$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          lit_lens = _p;
        }
        let dist_lens;
        if (distance_count <= 0) {
          dist_lens = [];
        } else {
          const _tmp$4 = literal_count + 0 | 0;
          const _p = $make_array_len_and_init(distance_count, _tmp$4 >>> 0 < lengths.length ? lengths[_tmp$4] : $oob());
          let _tmp$5 = 1;
          while (true) {
            const _p$2 = _tmp$5;
            if (_p$2 < distance_count) {
              const _tmp$6 = literal_count + _p$2 | 0;
              if (_p$2 >>> 0 < _p.length) {
                _p[_p$2] = _tmp$6 >>> 0 < lengths.length ? lengths[_tmp$6] : $oob();
              } else {
                $oob();
              }
              _tmp$5 = _p$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          dist_lens = _p;
        }
        literals = _M0FP37xmatrix8hub__mbt17runtime__policies14build__huffman(lit_lens);
        distances = _M0FP37xmatrix8hub__mbt17runtime__policies14build__huffman(dist_lens);
      } else {
        if (block_type !== 1) {
          return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err("invalid deflate block");
        }
      }
      while (true) {
        const sym = _M0FP37xmatrix8hub__mbt17runtime__policies14reader__symbol(reader, literals);
        if (reader.error.length > 0) {
          return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(reader.error);
        }
        if (sym < 256) {
          _M0MPC15array5Array4pushGyE(out, sym & 255);
          continue;
        }
        if (sym === 256) {
          break;
        }
        const lidx = sym - 257 | 0;
        const size = (lidx >>> 0 < length_base.length ? length_base[lidx] : $oob()) + _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, lidx >>> 0 < length_extra.length ? length_extra[lidx] : $oob()) | 0;
        const didx = _M0FP37xmatrix8hub__mbt17runtime__policies14reader__symbol(reader, distances);
        const distance = (didx >>> 0 < dist_base.length ? dist_base[didx] : $oob()) + _M0FP37xmatrix8hub__mbt17runtime__policies12reader__bits(reader, didx >>> 0 < dist_extra.length ? dist_extra[didx] : $oob()) | 0;
        if (reader.error.length > 0) {
          return _M0FP37xmatrix8hub__mbt17runtime__policies12inflate__err(reader.error);
        }
        let _tmp$3 = 0;
        while (true) {
          const i = _tmp$3;
          if (i < size) {
            const src_idx = out.len - distance | 0;
            if (src_idx < 0 || src_idx >= out.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGyE(out, out.buf[src_idx]);
            _tmp$3 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        continue;
      }
      continue;
    } else {
      break;
    }
  }
  reader.bit_buffer = 0;
  reader.bit_count = 0;
  const data = _M0MPC15bytes5Bytes5makei(out.len, (idx) => {
    if (idx < 0 || idx >= out.len) {
      $panic();
    }
    return out.buf[idx];
  });
  return new _M0TP37xmatrix8hub__mbt17runtime__policies16MbtInflateResult(true, "", data, reader.position + 4 | 0);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24is__openapi__secret__key(key) {
  const lower = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(key);
  return _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "password") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "privatekey") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "authorization") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "cookie") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "secret") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "apikey") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "accesstoken") || _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "refreshtoken")))))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26is__forbidden__object__key(key) {
  return key === "__proto__" || (key === "constructor" || key === "prototype");
}
function _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__val(j, message, depth) {
  if (depth > 24) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__valN6constrS2966;
  }
  switch (j.$tag) {
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__val(_arr.buf[i], message, depth + 1 | 0);
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _err = _Some;
            return _err;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return undefined;
    }
    case 6: {
      const _Object = j;
      const _m = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind === undefined) {
          break;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _key = _x._0;
          const _child = _x._1;
          if (_key === "__proto__" || (_key === "constructor" || _key === "prototype")) {
            return _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__valN6constrS2967;
          }
          if (_M0FP37xmatrix8hub__mbt17runtime__policies24is__openapi__secret__key(_key) || (_key === "demoAccountName" || _key === "demoAccountPassword")) {
            return message;
          }
          const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__val(_child, message, depth + 1 | 0);
          if (_bind$2 === undefined) {
          } else {
            const _Some$2 = _bind$2;
            const _err = _Some$2;
            return _err;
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
function _M0FP37xmatrix8hub__mbt17runtime__policies36validate__openapi__no__secrets__json(valueJson, message, depth) {
  if (depth > 24) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies36validate__openapi__no__secrets__jsonN6constrS2990;
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _j = _Some;
    return _M0FP37xmatrix8hub__mbt17runtime__policies31validate__openapi__secrets__val(_j, message, depth);
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies17json__text__value(j) {
  if (j === undefined) {
    return "";
  } else {
    const _Some = j;
    const _x = _Some;
    switch (_x.$tag) {
      case 4: {
        const _String = _x;
        const _s = _String._0;
        return _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s);
      }
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        if (_M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(_n)) {
          const _p = undefined;
          return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Number(_n, _p), false, 0, undefined);
        } else {
          return "";
        }
      }
      default: {
        return "";
      }
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies28strip__openapi__secrets__val(j, strip_review_details, depth) {
  if (depth > 24) {
    const _p = "[depth limit]";
    return new _M0DTPC14json4Json6String(_p);
  }
  switch (j.$tag) {
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _M0FP37xmatrix8hub__mbt17runtime__policies28strip__openapi__secrets__val(_arr.buf[i], strip_review_details, depth + 1 | 0));
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPC14json4Json5Array(out);
    }
    case 6: {
      const _Object = j;
      const _m = _Object._0;
      const row_type = _M0FP37xmatrix8hub__mbt17runtime__policies17json__text__value(_M0MPB3Map3getGsRPC14json4JsonE(_m, "type"));
      const review = strip_review_details && (row_type === "appStoreReviewDetails" || row_type === "betaAppReviewDetails");
      const _bind = [];
      const out$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$2 === undefined) {
          break;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          const _key = _x._0;
          const _child = _x._1;
          if (_M0FP37xmatrix8hub__mbt17runtime__policies24is__openapi__secret__key(_key) || (_key === "demoAccountName" || (_key === "demoAccountPassword" || _key === "reviewNote"))) {
            continue;
          }
          if (review && _key === "attributes") {
            const _bind$3 = [];
            const filtered = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
            if (_child.$tag === 6) {
              const _Object$2 = _child;
              const _cm = _Object$2._0;
              const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(_cm);
              while (true) {
                const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
                if (_bind$4 === undefined) {
                  break;
                } else {
                  const _Some$2 = _bind$4;
                  const _x$2 = _Some$2;
                  const _name = _x$2._0;
                  const _cv = _x$2._1;
                  let _tmp$2;
                  const _p = "notes";
                  if (!(_name === _p)) {
                    _tmp$2 = !_M0FP37xmatrix8hub__mbt17runtime__policies17str__starts__with(_name, "contact");
                  } else {
                    _tmp$2 = false;
                  }
                  if (_tmp$2) {
                    _M0MPB3Map3setGsRPC14json4JsonE(filtered, _name, _cv);
                  }
                  continue;
                }
              }
            }
            _M0MPB3Map3setGsRPC14json4JsonE(out$2, _key, _M0FP37xmatrix8hub__mbt17runtime__policies28strip__openapi__secrets__val(new _M0DTPC14json4Json6Object(filtered), strip_review_details, depth + 1 | 0));
          } else {
            _M0MPB3Map3setGsRPC14json4JsonE(out$2, _key, _M0FP37xmatrix8hub__mbt17runtime__policies28strip__openapi__secrets__val(_child, strip_review_details, depth + 1 | 0));
          }
          continue;
        }
      }
      return new _M0DTPC14json4Json6Object(out$2);
    }
    default: {
      return j;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies29strip__openapi__secrets__json(valueJson, stripReviewDetails, depth) {
  if (depth > 24) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal("[depth limit]");
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  if (_bind === undefined) {
    return "null";
  } else {
    const _Some = _bind;
    const _j = _Some;
    return _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(_M0FP37xmatrix8hub__mbt17runtime__policies28strip__openapi__secrets__val(_j, stripReviewDetails, depth));
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies29format__openapi__output__text(hasValue, cleanedJson, emptyFallback) {
  let formatted;
  if (!hasValue) {
    formatted = emptyFallback;
  } else {
    const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(cleanedJson);
    if (_bind === undefined) {
      formatted = emptyFallback;
    } else {
      const _Some = _bind;
      const _j = _Some;
      formatted = _M0FP37xmatrix8hub__mbt17runtime__policies23pretty__json__stringify(_j);
    }
  }
  const bounded = formatted.length <= 12000 ? formatted : `${_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(formatted, 0, 12000)}\n[output truncated; narrow with select or a smaller page]`;
  return _M0FP37xmatrix8hub__mbt17runtime__policies27quote__retrieved__text__mbt(bounded);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies32split__openapi__schema__selector(selector) {
  if (selector === undefined) {
    return [];
  } else {
    const _Some = selector;
    const _s = _Some;
    const raw = _M0FP37xmatrix8hub__mbt17runtime__policies11split__char(_s, 46);
    const out = new _M0TPB5ArrayGsE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < raw.len) {
        if (i < 0 || i >= raw.len) {
          $panic();
        }
        if (raw.buf[i].length > 0) {
          if (i < 0 || i >= raw.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, raw.buf[i]);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(out.buf, 0, out.len));
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies32format__openapi__operation__list(header, lines, narrowHint, limit) {
  const take = lines.length < limit ? lines.length : limit;
  const kept = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < take) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(kept, i >>> 0 < lines.length ? lines[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const suffix = lines.length > limit ? `\n[showing ${_M0MPC13int3Int18to__string_2einner(limit, 10)}; ${narrowHint}]` : "";
  const body = `${_M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(kept, "\n")}${suffix}`;
  return `${header}\n${_M0FP37xmatrix8hub__mbt17runtime__policies27quote__retrieved__text__mbt(body)}`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21is__live__run__status(status) {
  return status === "starting" || status === "running";
}
function _M0FP37xmatrix8hub__mbt17runtime__policies32live__run__admission__mismatches(entries) {
  const mismatches = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < entries.length) {
      _L: {
        const e = i >>> 0 < entries.length ? entries[i] : $oob();
        if (e.field === "status") {
          const _p = e.statusValue;
          if (!(_p === "starting" || _p === "running")) {
            const label = e.statusValue.length > 0 ? e.statusValue : "missing";
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(mismatches, `status=${label}`);
          }
          break _L;
        }
        if (e.field === "instanceId" && !e.proofPresent) {
          break _L;
        }
        if (!e.equal) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(mismatches, e.field);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGsE(mismatches.buf, 0, mismatches.len));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies38format__live__run__admission__mismatch(prefix, entries) {
  const mismatches = _M0FP37xmatrix8hub__mbt17runtime__policies32live__run__admission__mismatches(entries);
  if (mismatches.length === 0) {
    return undefined;
  }
  const arr = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < mismatches.length) {
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(arr, i >>> 0 < mismatches.length ? mismatches[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return `${prefix} (${_M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(arr, ", ")})`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19is__identity__delim(c) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(c) || (c === 44 || (c === 40 || c === 41));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies31has__delimited__identity__token(text, token) {
  const tlen = token.length;
  const len = text.length;
  let pos = 0;
  while (true) {
    if (pos <= (len - tlen | 0)) {
      const idx = _M0FP37xmatrix8hub__mbt17runtime__policies20str__index__of__from(text, token, pos);
      if (idx < 0) {
        return false;
      }
      let before_ok;
      if (idx === 0) {
        before_ok = true;
      } else {
        const _p = idx - 1 | 0;
        before_ok = _M0FP37xmatrix8hub__mbt17runtime__policies19is__identity__delim(_p >>> 0 < text.length ? text.charCodeAt(_p) : $oob());
      }
      const after_idx = idx + tlen | 0;
      const after_ok = after_idx === len || (_M0FP37xmatrix8hub__mbt17runtime__policies10is__js__ws(after_idx >>> 0 < text.length ? text.charCodeAt(after_idx) : $oob()) || ((after_idx >>> 0 < text.length ? text.charCodeAt(after_idx) : $oob()) === 44 || (after_idx >>> 0 < text.length ? text.charCodeAt(after_idx) : $oob()) === 41));
      if (before_ok && after_ok) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies16has__status__50x(text) {
  const nlen = _M0FP37xmatrix8hub__mbt17runtime__policies16has__status__50xN6needleS3092.length;
  const len = text.length;
  let pos = 0;
  while (true) {
    if ((pos + nlen | 0) < len) {
      const idx = _M0FP37xmatrix8hub__mbt17runtime__policies20str__index__of__from(text, _M0FP37xmatrix8hub__mbt17runtime__policies16has__status__50xN6needleS3092, pos);
      if (idx < 0 || (idx + nlen | 0) >= len) {
        return false;
      }
      const _p = idx + nlen | 0;
      const digit = _p >>> 0 < text.length ? text.charCodeAt(_p) : $oob();
      let before_ok;
      if (idx === 0) {
        before_ok = true;
      } else {
        const _p$2 = idx - 1 | 0;
        before_ok = !_M0FP37xmatrix8hub__mbt17runtime__policies15is__ascii__word(_p$2 >>> 0 < text.length ? text.charCodeAt(_p$2) : $oob());
      }
      const after_idx = (idx + nlen | 0) + 1 | 0;
      const after_ok = after_idx === len || !_M0FP37xmatrix8hub__mbt17runtime__policies15is__ascii__word(after_idx >>> 0 < text.length ? text.charCodeAt(after_idx) : $oob());
      if (before_ok && (after_ok && (digit === 50 || (digit === 51 || digit === 52)))) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies32is__recoverable__launch__failure(detail) {
  const text = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(_M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(detail));
  if (text.length === 0) {
    return false;
  }
  if (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "does not match the live authority run")) {
    const has_identity = _M0FP37xmatrix8hub__mbt17runtime__policies31has__delimited__identity__token(text, "agentid") || (_M0FP37xmatrix8hub__mbt17runtime__policies31has__delimited__identity__token(text, "channelid") || _M0FP37xmatrix8hub__mbt17runtime__policies31has__delimited__identity__token(text, "executionkey"));
    return !has_identity;
  }
  return _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "connection epoch") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "allocation_daemon_reconnected") || (_M0FP37xmatrix8hub__mbt17runtime__policies16has__status__50x(text) || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "authority is unavailable") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "postgresql is unavailable") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "error reading a body from connection") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "lease renewal") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "lease") && _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "stale") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "command lease") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "control connection is offline") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "control connection is closed") || _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(text, "relaytransient")))))))))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies36encode__connector__secret__base64url(bytes) {
  const len = bytes.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const b0 = _tmp >>> 0 < bytes.length ? bytes[_tmp] : $oob();
      const has1 = (i + 1 | 0) < len;
      const has2 = (i + 2 | 0) < len;
      let b1;
      if (has1) {
        const _tmp$2 = i + 1 | 0;
        b1 = _tmp$2 >>> 0 < bytes.length ? bytes[_tmp$2] : $oob();
      } else {
        b1 = 0;
      }
      let b2;
      if (has2) {
        const _tmp$2 = i + 2 | 0;
        b2 = _tmp$2 >>> 0 < bytes.length ? bytes[_tmp$2] : $oob();
      } else {
        b2 = 0;
      }
      const triple = b0 << 16 | b1 << 8 | b2;
      const _p = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      const _p$2 = triple >> 18 & 63;
      _M0IPB13StringBuilderPB6Logger11write__char(buf, _p$2 >>> 0 < _p.length ? _p.charCodeAt(_p$2) : $oob());
      const _p$3 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      const _p$4 = triple >> 12 & 63;
      _M0IPB13StringBuilderPB6Logger11write__char(buf, _p$4 >>> 0 < _p$3.length ? _p$3.charCodeAt(_p$4) : $oob());
      if (has1) {
        const _p$5 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        const _p$6 = triple >> 6 & 63;
        _M0IPB13StringBuilderPB6Logger11write__char(buf, _p$6 >>> 0 < _p$5.length ? _p$5.charCodeAt(_p$6) : $oob());
      }
      if (has2) {
        const _p$5 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        const _p$6 = triple & 63;
        _M0IPB13StringBuilderPB6Logger11write__char(buf, _p$6 >>> 0 < _p$5.length ? _p$5.charCodeAt(_p$6) : $oob());
      }
      i = i + 3 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30is__uri__component__unreserved(c) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(c) || (c === 45 || (c === 95 || (c === 46 || (c === 33 || (c === 126 || (c === 42 || (c === 39 || (c === 40 || c === 41))))))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, b) {
  _M0IPB13StringBuilderPB6Logger11write__char(buf, 37);
  _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8hub__mbt17runtime__policies17hex__digit__upper(b >> 4 & 15));
  _M0IPB13StringBuilderPB6Logger11write__char(buf, _M0FP37xmatrix8hub__mbt17runtime__policies17hex__digit__upper(b & 15));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies27encode__uri__component__mbt(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c <= 127) {
        if (_M0FP37xmatrix8hub__mbt17runtime__policies30is__uri__component__unreserved(c)) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, c);
        } else {
          _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, c);
        }
        i = i + 1 | 0;
      } else {
        if (c <= 2047) {
          _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 192 | c >> 6);
          _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 128 | c & 63);
          i = i + 1 | 0;
        } else {
          if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
            const _p$2 = i + 1 | 0;
            const lo = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
            if (lo >= 56320 && lo <= 57343) {
              const cp = (65536 + (c - 55296 << 10) | 0) + (lo - 56320 | 0) | 0;
              _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 240 | cp >> 18);
              _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 128 | cp >> 12 & 63);
              _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 128 | cp >> 6 & 63);
              _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 128 | cp & 63);
              i = i + 2 | 0;
            } else {
              _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 239);
              _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 191);
              _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 189);
              i = i + 1 | 0;
            }
          } else {
            _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 224 | c >> 12);
            _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 128 | c >> 6 & 63);
            _M0FP37xmatrix8hub__mbt17runtime__policies16write__pct__byte(buf, 128 | c & 63);
            i = i + 1 | 0;
          }
        }
      }
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30build__connector__ingress__url(origin, providerId, spaceId, ingressKey) {
  let end = origin.length;
  while (true) {
    let _tmp;
    if (end > 0) {
      const _p = end - 1 | 0;
      _tmp = (_p >>> 0 < origin.length ? origin.charCodeAt(_p) : $oob()) === 47;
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
  const base = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(origin, 0, end);
  return `${base}/api/connectors/${_M0FP37xmatrix8hub__mbt17runtime__policies27encode__uri__component__mbt(providerId)}/events/${_M0FP37xmatrix8hub__mbt17runtime__policies27encode__uri__component__mbt(spaceId)}/${_M0FP37xmatrix8hub__mbt17runtime__policies27encode__uri__component__mbt(ingressKey)}`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies34connector__app__policy__db__config(connectionString, shardIdRaw, receipt) {
  let conn;
  if (connectionString === undefined) {
    conn = "";
  } else {
    const _Some = connectionString;
    conn = _Some;
  }
  let shard;
  if (shardIdRaw === undefined) {
    shard = "";
  } else {
    const _Some = shardIdRaw;
    const _s = _Some;
    shard = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s);
  }
  if (conn.length === 0 || shard.length === 0) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies34connector__app__policy__db__configN6recordS3135;
  }
  return receipt ? new _M0TP37xmatrix8hub__mbt17runtime__policies29MbtConnectorAppPolicyDbConfig(true, "", conn, shard, "xmatrix-hub-connectors", true, 200, 200, 600, 50) : new _M0TP37xmatrix8hub__mbt17runtime__policies29MbtConnectorAppPolicyDbConfig(true, "", conn, shard, "xmatrix-hub-connectors", false, 0, 5000, 10000, 2000);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(ms) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(ms) && ms > 0 ? ms : 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22clamp__pos__row__count(n) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(n) ? n : 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies37create__channel__open__phase__metrics(mode) {
  return new _M0TP37xmatrix8hub__mbt17runtime__policies26MbtChannelOpenPhaseMetrics(mode, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies40build__channel__open__observation__point(outcomeRaw, versionRaw, totalWallMs, unaccountedWallMs, metrics) {
  const outcome = outcomeRaw === "ok" || outcomeRaw === "client_error" ? outcomeRaw : "server_error";
  return new _M0TP37xmatrix8hub__mbt17runtime__policies17MbtAnalyticsPoint([outcome, _M0FP37xmatrix8hub__mbt17runtime__policies14coord__version(versionRaw), metrics.mode], [_M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(totalWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.historyWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.bundleWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.privateResultsWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.editsAndPagesWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.launchesWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.memoryContextWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies22clamp__pos__row__count(metrics.historyRowCount), _M0FP37xmatrix8hub__mbt17runtime__policies22clamp__pos__row__count(metrics.privateResultCount), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.privateRefsFirstWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.privateObjectsWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.privateRefsReauthWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.authParseWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.revocationWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(metrics.sidecarsWallMs), _M0FP37xmatrix8hub__mbt17runtime__policies20clamp__pos__wall__ms(unaccountedWallMs)]);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23parse__sequence__number(j) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      switch (_x.$tag) {
        case 3: {
          const _Number = _x;
          const _n = _Number._0;
          return _M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n) ? new _M0DTPC16option6OptionGdE4Some(_n) : _M0DTPC16option6OptionGdE4None__;
        }
        case 4: {
          const _String = _x;
          const _s = _String._0;
          const t = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s);
          if (t.length === 0) {
            return _M0DTPC16option6OptionGdE4None__;
          }
          _L$2: {
            const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(t);
            if (_bind === undefined) {
              break _L$2;
            } else {
              const _Some$2 = _bind;
              const _x$2 = _Some$2;
              if (_x$2.$tag === 3) {
                const _Number$2 = _x$2;
                const _n$2 = _Number$2._0;
                return _M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n$2) ? new _M0DTPC16option6OptionGdE4Some(_n$2) : _M0DTPC16option6OptionGdE4None__;
              } else {
                break _L$2;
              }
            }
          }
          return _M0DTPC16option6OptionGdE4None__;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(j) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        const t = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s);
        return t.length > 0 ? t : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies32parse__live__delivery__core__map(input, update, position_valid, pub_evidence) {
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_M0MPB3Map3getGsRPC14json4JsonE(input, "channelId"));
  let channel_id;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _s = _Some;
    if (_s.length <= 160) {
      channel_id = _s;
    } else {
      return undefined;
    }
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_M0MPB3Map3getGsRPC14json4JsonE(input, "messageId"));
  let message_id;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    const _s = _Some;
    if (_M0FP37xmatrix8hub__mbt17runtime__policies18utf8__byte__length(_s) <= 300) {
      message_id = _s;
    } else {
      return undefined;
    }
  }
  let body;
  _L: {
    _L$2: {
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(input, "body");
      if (_bind$3 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _s = _String._0;
          if (_M0FP37xmatrix8hub__mbt17runtime__policies18utf8__byte__length(_s) <= 65536) {
            body = _s;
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
  const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_M0MPB3Map3getGsRPC14json4JsonE(input, "sentAt"));
  let sent_at;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    sent_at = _Some;
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt17runtime__policies23parse__sequence__number(_M0MPB3Map3getGsRPC14json4JsonE(input, "sequence"));
  let sequence;
  if (_bind$4.$tag === 1) {
    const _Some = _bind$4;
    sequence = _Some._0;
  } else {
    return undefined;
  }
  let from_obj;
  _L$2: {
    _L$3: {
      const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(input, "from");
      if (_bind$5 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$5;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          from_obj = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return undefined;
  }
  const _bind$5 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(update);
  while (true) {
    const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$6 === undefined) {
      break;
    } else {
      const _Some = _bind$6;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
      continue;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", new _M0DTPC14json4Json6String(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "messageId", new _M0DTPC14json4Json6String(message_id));
  const _p = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sequence", new _M0DTPC14json4Json6Number(sequence, _p));
  if (position_valid) {
    const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(input, "position");
    if (_bind$6 === undefined) {
    } else {
      const _Some = _bind$6;
      const _p$2 = _Some;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "position", _p$2);
    }
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_M0MPB3Map3getGsRPC14json4JsonE(input, "parentMessageId"));
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _s = _Some;
    const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_s, 0, 300);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "parentMessageId", new _M0DTPC14json4Json6String(_p$2));
  }
  const _bind$7 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_M0MPB3Map3getGsRPC14json4JsonE(input, "afterMessageId"));
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _s = _Some;
    const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_s, 0, 300);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "afterMessageId", new _M0DTPC14json4Json6String(_p$2));
  }
  const _it$2 = _M0MPB3Map5iter2GsRPC14json4JsonE(pub_evidence);
  while (true) {
    const _bind$8 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it$2);
    if (_bind$8 === undefined) {
      break;
    } else {
      const _Some = _bind$8;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
      continue;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", new _M0DTPC14json4Json6String(body));
  const is_tombstone = _M0MPB3Map8containsGsRPC14json4JsonE(update, "recalledAt") || _M0MPB3Map8containsGsRPC14json4JsonE(update, "deletedAt");
  if (!is_tombstone) {
    const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(input, "previousBody");
    if (_bind$8 === undefined) {
    } else {
      const _Some = _bind$8;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _pb = _String._0;
        if (!(_pb === body) && _M0FP37xmatrix8hub__mbt17runtime__policies18utf8__byte__length(_pb) <= 16384) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "previousBody", new _M0DTPC14json4Json6String(_pb));
        }
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "from", new _M0DTPC14json4Json6Object(from_obj));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sentAt", new _M0DTPC14json4Json6String(sent_at));
  const _bind$8 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_M0MPB3Map3getGsRPC14json4JsonE(input, "replyToMessageId"));
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _s = _Some;
    const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_s, 0, 200);
    _M0MPB3Map3setGsRPC14json4JsonE(out, "replyToMessageId", new _M0DTPC14json4Json6String(_p$2));
  }
  const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(input, "metadata");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _mm = _Object._0;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", new _M0DTPC14json4Json6Object(_mm));
    }
  }
  const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(input, "editedBy");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _em = _Object._0;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "editedBy", new _M0DTPC14json4Json6Object(_em));
    }
  }
  const _bind$11 = _M0MPB3Map3getGsRPC14json4JsonE(input, "movedBy");
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _mm = _Object._0;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "movedBy", new _M0DTPC14json4Json6Object(_mm));
    }
  }
  const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(input, "attachments");
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _att = _Array._0;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "attachments", new _M0DTPC14json4Json5Array(_att));
    }
  }
  return { _0: out, _1: channel_id };
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22parse__dedup__id__list(j) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        const _arr = _Array._0;
        const _bind = [];
        const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
        const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _arr.len) {
            if (out.len >= 64) {
              break;
            }
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_arr.buf[i]);
            if (_bind$2 === undefined) {
            } else {
              const _Some$2 = _bind$2;
              const _s = _Some$2;
              const clipped = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_s, 0, 200);
              if (!_M0MPB3Map8containsGsbE(seen, clipped)) {
                _M0MPB3Map3setGsbE(seen, clipped, true);
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, new _M0DTPC14json4Json6String(clipped));
              }
            }
            _tmp = i + 1 | 0;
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
function _M0FP37xmatrix8hub__mbt17runtime__policies43parse__agent__channel__live__delivery__json(valueJson, updateJson, positionValid, pubEvidenceJson) {
  let input;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          input = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  let update;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(updateJson);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          update = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return undefined;
  }
  let pub_evidence;
  _L$3: {
    _L$4: {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(pubEvidenceJson);
      if (_bind === undefined) {
        break _L$4;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          pub_evidence = _Object._0;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    const _bind = [];
    pub_evidence = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies32parse__live__delivery__core__map(input, update, positionValid, pub_evidence);
  let _bind$2;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    _bind$2 = _Some;
  }
  const _out = _bind$2._0;
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(input, "replyTo");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _rm = _Object._0;
      _M0MPB3Map3setGsRPC14json4JsonE(_out, "replyTo", new _M0DTPC14json4Json6Object(_rm));
    }
  }
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(input, "appMentions");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _am = _Array._0;
      _M0MPB3Map3setGsRPC14json4JsonE(_out, "appMentions", new _M0DTPC14json4Json5Array(_am));
    }
  }
  const _bind$5 = _M0FP37xmatrix8hub__mbt17runtime__policies22parse__dedup__id__list(_M0MPB3Map3getGsRPC14json4JsonE(input, "wakeSubscriberInstanceIds"));
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _list = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(_out, "wakeSubscriberInstanceIds", new _M0DTPC14json4Json5Array(_list));
  }
  const _bind$6 = _M0FP37xmatrix8hub__mbt17runtime__policies22parse__dedup__id__list(_M0MPB3Map3getGsRPC14json4JsonE(input, "attentionTargetInstanceIds"));
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _list = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(_out, "attentionTargetInstanceIds", new _M0DTPC14json4Json5Array(_list));
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(input, "wakeAllLiveAgents");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 1) {
      _M0MPB3Map3setGsRPC14json4JsonE(_out, "wakeAllLiveAgents", _M0DTPC14json4Json4True__);
    }
  }
  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(input, "wakeOnlyTargetedSubscribers");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _x = _Some;
    if (_x.$tag === 1) {
      _M0MPB3Map3setGsRPC14json4JsonE(_out, "wakeOnlyTargetedSubscribers", _M0DTPC14json4Json4True__);
    }
  }
  const _bind$9 = _M0MPB3Map3getGsRPC14json4JsonE(input, "reportLiveDeliveryInventory");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _x = _Some;
    if (_x.$tag === 1) {
      _M0MPB3Map3setGsRPC14json4JsonE(_out, "reportLiveDeliveryInventory", _M0DTPC14json4Json4True__);
    }
  }
  const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(input, "openQuestionsByInstance");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _oq = _Object._0;
      const _bind$11 = [];
      const parsed_oq = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
      let entry_count = 0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_oq);
      while (true) {
        const _bind$12 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$12 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$12;
          const _x$2 = _Some$2;
          const _inst_id = _x$2._0;
          const _entries = _x$2._1;
          if (entry_count >= 32) {
            break;
          }
          entry_count = entry_count + 1 | 0;
          const clean_id = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_inst_id), 0, 200);
          if (clean_id.length === 0) {
            continue;
          }
          if (_entries.$tag === 5) {
            const _Array = _entries;
            const _arr = _Array._0;
            const items = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            let _tmp = 0;
            while (true) {
              const i = _tmp;
              if (i < _arr.len) {
                _L$4: {
                  if (items.len >= 5) {
                    break;
                  }
                  if (i < 0 || i >= _arr.len) {
                    $panic();
                  }
                  const _bind$13 = _arr.buf[i];
                  if (_bind$13.$tag === 6) {
                    const _Object$2 = _bind$13;
                    const _em = _Object$2._0;
                    const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(_em, "requestRef");
                    let req_ref;
                    if (_bind$14 === undefined) {
                      req_ref = "";
                    } else {
                      const _Some$3 = _bind$14;
                      const _x$3 = _Some$3;
                      if (_x$3.$tag === 4) {
                        const _String = _x$3;
                        const _s = _String._0;
                        req_ref = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s), 0, 64);
                      } else {
                        req_ref = "";
                      }
                    }
                    if (req_ref.length === 0) {
                      break _L$4;
                    }
                    const _bind$15 = _M0MPB3Map3getGsRPC14json4JsonE(_em, "text");
                    let text;
                    if (_bind$15 === undefined) {
                      text = "";
                    } else {
                      const _Some$3 = _bind$15;
                      const _x$3 = _Some$3;
                      if (_x$3.$tag === 4) {
                        const _String = _x$3;
                        const _s = _String._0;
                        text = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_M0FP37xmatrix8hub__mbt17runtime__policies18collapse__ws__trim(_s), 0, 120);
                      } else {
                        text = "";
                      }
                    }
                    const _bind$16 = [];
                    const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$16, 0, 0), undefined);
                    _M0MPB3Map3setGsRPC14json4JsonE(item, "requestRef", new _M0DTPC14json4Json6String(req_ref));
                    _M0MPB3Map3setGsRPC14json4JsonE(item, "text", new _M0DTPC14json4Json6String(text));
                    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(items, new _M0DTPC14json4Json6Object(item));
                  }
                  break _L$4;
                }
                _tmp = i + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            if (items.len > 0) {
              _M0MPB3Map3setGsRPC14json4JsonE(parsed_oq, clean_id, new _M0DTPC14json4Json5Array(items));
            }
          }
          continue;
        }
      }
      if (parsed_oq.size > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(_out, "openQuestionsByInstance", new _M0DTPC14json4Json6Object(parsed_oq));
      }
    }
  }
  return _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(new _M0DTPC14json4Json6Object(_out));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24is__valid__trigger__kind(s) {
  return s === "mention" || (s === "reply" || (s === "quote" || s === "broadcast"));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies23optional__bounded__text(j, max_len) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s).length > 0 && _s.length <= max_len ? _s : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies34parse__channel__attention__summary(j, channel_id) {
  let m;
  _L: {
    _L$2: {
      if (j === undefined) {
        break _L$2;
      } else {
        const _Some = j;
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
    return undefined;
  }
  _L$2: {
    _L$3: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, "channelId");
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _cid = _String._0;
          if (!(_cid === channel_id)) {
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
  let unread;
  _L$3: {
    _L$4: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, "unreadAttentionCount");
      if (_bind === undefined) {
        break _L$4;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          const _n = _Number._0;
          if (_M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n)) {
            unread = _n;
          } else {
            return undefined;
          }
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    return undefined;
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies23optional__bounded__text(_M0MPB3Map3getGsRPC14json4JsonE(m, "updatedAt"), 64);
  let updated_at;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    updated_at = _Some;
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", new _M0DTPC14json4Json6String(channel_id));
  const _p = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "unreadAttentionCount", new _M0DTPC14json4Json6Number(unread, _p));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", new _M0DTPC14json4Json6String(updated_at));
  const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies23optional__bounded__text(_M0MPB3Map3getGsRPC14json4JsonE(m, "lastAttentionAt"), 64);
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "lastAttentionAt", new _M0DTPC14json4Json6String(_s));
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt17runtime__policies23optional__bounded__text(_M0MPB3Map3getGsRPC14json4JsonE(m, "lastMessageId"), 200);
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "lastMessageId", new _M0DTPC14json4Json6String(_s));
  }
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(m, "lastMessageSequence");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n)) {
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "lastMessageSequence", new _M0DTPC14json4Json6Number(_n, _p$2));
      }
    }
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(m, "primaryTriggerKind");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _k = _String._0;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies24is__valid__trigger__kind(_k)) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "primaryTriggerKind", new _M0DTPC14json4Json6String(_k));
      }
    }
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(m, "triggerKinds");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      if (_arr.len <= 4) {
        let all_valid = true;
        const _bind$8 = [];
        const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$8, 0, 0), undefined);
        const dedup = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _arr.len) {
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            const _bind$9 = _arr.buf[i];
            if (_bind$9.$tag === 4) {
              const _String = _bind$9;
              const _k = _String._0;
              if (_M0FP37xmatrix8hub__mbt17runtime__policies24is__valid__trigger__kind(_k)) {
                if (!_M0MPB3Map8containsGsbE(seen, _k)) {
                  _M0MPB3Map3setGsbE(seen, _k, true);
                  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(dedup, new _M0DTPC14json4Json6String(_k));
                }
              } else {
                all_valid = false;
                break;
              }
            } else {
              all_valid = false;
              break;
            }
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (all_valid) {
          _M0MPB3Map3setGsRPC14json4JsonE(out, "triggerKinds", new _M0DTPC14json4Json5Array(dedup));
        }
      }
    }
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies43parse__human__channel__live__delivery__json(valueJson, updateJson, positionValid, pubEvidenceJson) {
  let input;
  _L: {
    _L$2: {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          input = _Object._0;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    return undefined;
  }
  let update;
  _L$2: {
    _L$3: {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(updateJson);
      if (_bind === undefined) {
        break _L$3;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          update = _Object._0;
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return undefined;
  }
  let pub_evidence;
  _L$3: {
    _L$4: {
      const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(pubEvidenceJson);
      if (_bind === undefined) {
        break _L$4;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          pub_evidence = _Object._0;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    const _bind = [];
    pub_evidence = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies32parse__live__delivery__core__map(input, update, positionValid, pub_evidence);
  let _bind$2;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    _bind$2 = _Some;
  }
  const _out = _bind$2._0;
  const _channel_id = _bind$2._1;
  const recipient_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = [];
  const recipient_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$3, 0, 0), undefined);
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(input, "recipientUserIds");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (recipient_ids.len >= 1000) {
            break;
          }
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$5 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_arr.buf[i]);
          if (_bind$5 === undefined) {
          } else {
            const _Some$2 = _bind$5;
            const _s = _Some$2;
            const clipped = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_s, 0, 200);
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(recipient_ids, new _M0DTPC14json4Json6String(clipped));
            _M0MPB3Map3setGsbE(recipient_set, clipped, true);
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  if (recipient_ids.len === 0) {
    return undefined;
  }
  const notifications = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(input, "recipientNotifications");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          _L$4: {
            if (notifications.len >= 1000) {
              break;
            }
            if (i < 0 || i >= _arr.len) {
              $panic();
            }
            const _bind$6 = _arr.buf[i];
            if (_bind$6.$tag === 6) {
              const _Object = _bind$6;
              const _entry = _Object._0;
              const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(_entry, "userId");
              let uid;
              if (_bind$7 === undefined) {
                uid = "";
              } else {
                const _Some$2 = _bind$7;
                const _x$2 = _Some$2;
                if (_x$2.$tag === 4) {
                  const _String = _x$2;
                  const _s = _String._0;
                  uid = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_s), 0, 200);
                } else {
                  uid = "";
                }
              }
              if (uid.length === 0 || !_M0MPB3Map8containsGsbE(recipient_set, uid)) {
                break _L$4;
              }
              let notif_m;
              _L$5: {
                _L$6: {
                  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(_entry, "notification");
                  if (_bind$8 === undefined) {
                    break _L$6;
                  } else {
                    const _Some$2 = _bind$8;
                    const _x$2 = _Some$2;
                    if (_x$2.$tag === 6) {
                      const _Object$2 = _x$2;
                      notif_m = _Object$2._0;
                    } else {
                      break _L$6;
                    }
                  }
                  break _L$5;
                }
                break _L$4;
              }
              let reason;
              _L$6: {
                _L$7: {
                  const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(notif_m, "reason");
                  if (_bind$8 === undefined) {
                    break _L$7;
                  } else {
                    const _Some$2 = _bind$8;
                    const _x$2 = _Some$2;
                    if (_x$2.$tag === 4) {
                      const _String = _x$2;
                      const _r = _String._0;
                      if (_r === "mention" || (_r === "reply" || _r === "broadcast")) {
                        reason = _r;
                      } else {
                        break _L$4;
                      }
                    } else {
                      break _L$7;
                    }
                  }
                  break _L$6;
                }
                break _L$4;
              }
              const _bind$8 = _M0FP37xmatrix8hub__mbt17runtime__policies34parse__channel__attention__summary(_M0MPB3Map3getGsRPC14json4JsonE(notif_m, "attention"), _channel_id);
              let attention;
              if (_bind$8 === undefined) {
                break _L$4;
              } else {
                const _Some$2 = _bind$8;
                attention = _Some$2;
              }
              const _bind$9 = [];
              const n_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
              _M0MPB3Map3setGsRPC14json4JsonE(n_out, "reason", new _M0DTPC14json4Json6String(reason));
              _M0MPB3Map3setGsRPC14json4JsonE(n_out, "attention", attention);
              const _bind$10 = [];
              const item = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
              _M0MPB3Map3setGsRPC14json4JsonE(item, "userId", new _M0DTPC14json4Json6String(uid));
              _M0MPB3Map3setGsRPC14json4JsonE(item, "notification", new _M0DTPC14json4Json6Object(n_out));
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(notifications, new _M0DTPC14json4Json6Object(item));
            }
            break _L$4;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
    }
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(input, "contentAuthority");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _ca = _Object._0;
      const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(_ca, "protocolVersion");
      const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(_ca, "contentRevision");
      if (_bind$7 === undefined) {
      } else {
        const _Some$2 = _bind$7;
        const _x$2 = _Some$2;
        if (_x$2.$tag === 3) {
          const _Number = _x$2;
          const _pv = _Number._0;
          if (_bind$8 === undefined) {
          } else {
            const _Some$3 = _bind$8;
            const _x$3 = _Some$3;
            if (_x$3.$tag === 3) {
              const _Number$2 = _x$3;
              const _cr = _Number$2._0;
              if (_pv === 1 && _M0FP37xmatrix8hub__mbt17runtime__policies29is__safe__nonneg__int__double(_cr)) {
                const _bind$9 = [];
                const ca_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
                const _p = undefined;
                _M0MPB3Map3setGsRPC14json4JsonE(ca_out, "protocolVersion", new _M0DTPC14json4Json6Number(1, _p));
                const _p$2 = undefined;
                _M0MPB3Map3setGsRPC14json4JsonE(ca_out, "contentRevision", new _M0DTPC14json4Json6Number(_cr, _p$2));
                _M0MPB3Map3setGsRPC14json4JsonE(_out, "contentAuthority", new _M0DTPC14json4Json6Object(ca_out));
              }
            }
          }
        }
      }
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(_out, "recipientUserIds", new _M0DTPC14json4Json5Array(recipient_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(_out, "recipientNotifications", new _M0DTPC14json4Json5Array(notifications));
  const _bind$7 = _M0FP37xmatrix8hub__mbt17runtime__policies19trimmed__non__empty(_M0MPB3Map3getGsRPC14json4JsonE(input, "clientMessageId"));
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _s = _Some;
    const _p = _M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_s, 0, 200);
    _M0MPB3Map3setGsRPC14json4JsonE(_out, "clientMessageId", new _M0DTPC14json4Json6String(_p));
  }
  return _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(new _M0DTPC14json4Json6Object(_out));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22string__to__codepoints(s) {
  const out = new _M0TPB5ArrayGiE([], 0);
  const len = s.length;
  let i = 0;
  while (true) {
    if (i < len) {
      const _p = i;
      const c = _p >>> 0 < s.length ? s.charCodeAt(_p) : $oob();
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
        const _p$2 = i + 1 | 0;
        const lo = _p$2 >>> 0 < s.length ? s.charCodeAt(_p$2) : $oob();
        if (lo >= 56320 && lo <= 57343) {
          _M0MPC15array5Array4pushGiE(out, (65536 + (c - 55296 << 10) | 0) + (lo - 56320 | 0) | 0);
          i = i + 2 | 0;
          continue;
        }
      }
      _M0MPC15array5Array4pushGiE(out, c);
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30is__substantive__channel__edit(previousBody, nextBody, hasSequence, sequence) {
  const prev = _M0FP37xmatrix8hub__mbt17runtime__policies18collapse__ws__trim(previousBody);
  const next = _M0FP37xmatrix8hub__mbt17runtime__policies18collapse__ws__trim(nextBody);
  if (next.length === 0 || prev === next) {
    return false;
  }
  if (hasSequence && sequence === 1) {
    return true;
  }
  const prev_chars = _M0FP37xmatrix8hub__mbt17runtime__policies22string__to__codepoints(prev);
  const next_chars = _M0FP37xmatrix8hub__mbt17runtime__policies22string__to__codepoints(next);
  const plen = prev_chars.len;
  const nlen = next_chars.len;
  const diff = nlen >= plen ? nlen - plen | 0 : plen - nlen | 0;
  if (diff >= 20) {
    return true;
  }
  const min_len = plen < nlen ? plen : nlen;
  let prefix = 0;
  while (true) {
    let _tmp;
    if (prefix < min_len) {
      const _bind = prefix;
      if (_bind < 0 || _bind >= prev_chars.len) {
        $panic();
      }
      const _tmp$2 = prev_chars.buf[_bind];
      const _bind$2 = prefix;
      if (_bind$2 < 0 || _bind$2 >= next_chars.len) {
        $panic();
      }
      _tmp = _tmp$2 === next_chars.buf[_bind$2];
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
    if (suffix < (min_len - prefix | 0)) {
      const _bind = (plen - 1 | 0) - suffix | 0;
      if (_bind < 0 || _bind >= prev_chars.len) {
        $panic();
      }
      const _tmp$2 = prev_chars.buf[_bind];
      const _bind$2 = (nlen - 1 | 0) - suffix | 0;
      if (_bind$2 < 0 || _bind$2 >= next_chars.len) {
        $panic();
      }
      _tmp = _tmp$2 === next_chars.buf[_bind$2];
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
  const max_len = plen > nlen ? plen : nlen;
  const changed_span = (max_len - prefix | 0) - suffix | 0;
  return changed_span >= 20;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies17safe__option__mbt(value, max_length) {
  if (value === undefined) {
    return undefined;
  } else {
    const _Some = value;
    const _raw = _Some;
    const trimmed = _M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(_raw);
    const len = trimmed.length;
    if (len === 0 || len > max_length) {
      return undefined;
    }
    if (!_M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(0 >>> 0 < trimmed.length ? trimmed.charCodeAt(0) : $oob())) {
      return undefined;
    }
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const c = i >>> 0 < trimmed.length ? trimmed.charCodeAt(i) : $oob();
        if (!_M0FP37xmatrix8hub__mbt17runtime__policies16is__ascii__alnum(c) && (c !== 46 && (c !== 95 && (c !== 58 && (c !== 64 && (c !== 47 && c !== 45)))))) {
          return undefined;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return trimmed;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower_text, token, allow_leading_dash) {
  const len = lower_text.length;
  const tlen = token.length;
  let pos = 0;
  while (true) {
    if (pos <= (len - tlen | 0)) {
      const idx = _M0FP37xmatrix8hub__mbt17runtime__policies20str__index__of__from(lower_text, token, pos);
      if (idx < 0) {
        return false;
      }
      const after_idx = idx + tlen | 0;
      const after_ok = after_idx === len || !_M0FP37xmatrix8hub__mbt17runtime__policies15is__ascii__word(after_idx >>> 0 < lower_text.length ? lower_text.charCodeAt(after_idx) : $oob());
      let before_word_ok;
      if (idx === 0) {
        before_word_ok = true;
      } else {
        const _p = idx - 1 | 0;
        before_word_ok = !_M0FP37xmatrix8hub__mbt17runtime__policies15is__ascii__word(_p >>> 0 < lower_text.length ? lower_text.charCodeAt(_p) : $oob());
      }
      let before_dash_ok;
      if (allow_leading_dash) {
        let _tmp;
        if (idx > 0) {
          const _p = idx - 1 | 0;
          _tmp = (_p >>> 0 < lower_text.length ? lower_text.charCodeAt(_p) : $oob()) === 45;
        } else {
          _tmp = false;
        }
        before_dash_ok = _tmp;
      } else {
        before_dash_ok = false;
      }
      if (after_ok && (before_word_ok || before_dash_ok)) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies29has__lightweight__name__token(names_joined) {
  const lower = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(names_joined);
  return _M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "haiku", true) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "mini", true) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "nano", true) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "flash", true) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "lite", true) || _M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "spark", true)))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies28has__lightweight__desc__hint(desc) {
  const lower = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(desc);
  return _M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "fast", false) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "lightweight", false) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "quick", false) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "compact", false) || _M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "fastest", false))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22has__heavy__desc__hint(desc) {
  const lower = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(desc);
  return _M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "most capable", false) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "flagship", false) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "deepest", false) || (_M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "heavy", false) || _M0FP37xmatrix8hub__mbt17runtime__policies21contains__word__token(lower, "frontier", false))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies25lightweight__model__score(opt) {
  const parts = new _M0TPB5ArrayGsE([opt.model], 1);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < opt.names.length) {
      const _tmp$2 = opt.names;
      _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(parts, i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (_M0FP37xmatrix8hub__mbt17runtime__policies29has__lightweight__name__token(_M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(parts, " "))) {
    return 2;
  }
  const _bind = opt.description;
  let desc;
  if (_bind === undefined) {
    desc = "";
  } else {
    const _Some = _bind;
    desc = _Some;
  }
  if (_M0FP37xmatrix8hub__mbt17runtime__policies28has__lightweight__desc__hint(desc) && !_M0FP37xmatrix8hub__mbt17runtime__policies22has__heavy__desc__hint(desc)) {
    return 1;
  }
  return 0;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30pick__lowest__observed__effort(options) {
  const prefs = ["minimal", "none", "low"];
  let _tmp = 0;
  while (true) {
    const p = _tmp;
    if (p < prefs.length) {
      const preferred = p >>> 0 < prefs.length ? prefs[p] : $oob();
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < options.length) {
          if (_M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(_M0FP37xmatrix8hub__mbt17runtime__policies8trim__js(i >>> 0 < options.length ? options[i] : $oob())) === preferred) {
            const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies17safe__option__mbt(i >>> 0 < options.length ? options[i] : $oob(), 40);
            if (_bind === undefined) {
            } else {
              const _Some = _bind;
              const _safe = _Some;
              return _safe;
            }
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = p + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies40select__lightweight__text__task__options(catalog, parameters, parameterModel) {
  let chosen_idx = -1;
  let best_score = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < catalog.length) {
      _L: {
        const opt = i >>> 0 < catalog.length ? catalog[i] : $oob();
        if (!opt.allowed) {
          break _L;
        }
        const score = _M0FP37xmatrix8hub__mbt17runtime__policies25lightweight__model__score(opt);
        if (score > best_score) {
          const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies17safe__option__mbt(opt.model, 120);
          if (_bind === undefined) {
          } else {
            best_score = score;
            chosen_idx = i;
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
  let model;
  if (chosen_idx >= 0) {
    const _tmp$2 = chosen_idx;
    model = _M0FP37xmatrix8hub__mbt17runtime__policies17safe__option__mbt((_tmp$2 >>> 0 < catalog.length ? catalog[_tmp$2] : $oob()).model, 120);
  } else {
    model = undefined;
  }
  let effort_idx = chosen_idx;
  if (effort_idx < 0) {
    if (parameterModel === undefined) {
    } else {
      const _Some = parameterModel;
      const _pm = _Some;
      if (_pm.length > 0) {
        let _tmp$2 = 0;
        while (true) {
          const i = _tmp$2;
          if (i < catalog.length) {
            if ((i >>> 0 < catalog.length ? catalog[i] : $oob()).model === _pm) {
              effort_idx = i;
              break;
            }
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
    }
  }
  if (effort_idx < 0) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < catalog.length) {
        if ((i >>> 0 < catalog.length ? catalog[i] : $oob()).isDefault) {
          effort_idx = i;
          break;
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  let effort = undefined;
  let _tmp$2;
  if (effort_idx >= 0) {
    const _tmp$3 = effort_idx;
    _tmp$2 = (_tmp$3 >>> 0 < catalog.length ? catalog[_tmp$3] : $oob()).efforts.length > 0;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    const _tmp$3 = effort_idx;
    effort = _M0FP37xmatrix8hub__mbt17runtime__policies30pick__lowest__observed__effort((_tmp$3 >>> 0 < catalog.length ? catalog[_tmp$3] : $oob()).efforts);
  } else {
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < parameters.length) {
        const param = i >>> 0 < parameters.length ? parameters[i] : $oob();
        const is_effort_id = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(param.id) === "effort";
        const _bind = param.category;
        let is_thought;
        if (_bind === undefined) {
          is_thought = false;
        } else {
          const _Some = _bind;
          const _c = _Some;
          is_thought = _c === "thought_level";
        }
        if (is_effort_id || is_thought) {
          effort = _M0FP37xmatrix8hub__mbt17runtime__policies30pick__lowest__observed__effort(param.options);
          break;
        }
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return new _M0TP37xmatrix8hub__mbt17runtime__policies31MbtLightweightTextTaskSelection(model, effort);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26is__connector__secret__key(key) {
  const lower = _M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__lower(key);
  return _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "password") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "privatekey") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "private_key") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "authorization") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "cookie") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "secret") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "apikey") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "api_key") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "apitoken") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "api_token") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "accesstoken") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "access_token") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "refreshtoken") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "refresh_token") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "authtoken") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "auth_token") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "bottoken") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "bot_token") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "integrationtoken") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "integration_token") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "oauthtoken") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "oauth_token") || (_M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "demoaccountname") || _M0FP37xmatrix8hub__mbt17runtime__policies13str__contains(lower, "demoaccountpassword")))))))))))))))))))))));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies25find__forbidden__in__json(j, depth) {
  if (depth > 24) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies25find__forbidden__in__jsonN6constrS3632;
  }
  switch (j.$tag) {
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies25find__forbidden__in__json(_arr.buf[i], depth + 1 | 0);
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _hit = _Some;
            return _hit;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return undefined;
    }
    case 6: {
      const _Object = j;
      const _m = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind === undefined) {
          break;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _k = _x._0;
          const _child = _x._1;
          if (_k === "__proto__" || (_k === "constructor" || _k === "prototype")) {
            return _k;
          }
          const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies25find__forbidden__in__json(_child, depth + 1 | 0);
          if (_bind$2 === undefined) {
          } else {
            const _Some$2 = _bind$2;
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
function _M0FP37xmatrix8hub__mbt17runtime__policies34find__forbidden__object__key__json(valueJson, depth) {
  if (depth > 24) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies34find__forbidden__object__key__jsonN6constrS3654;
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _j = _Some;
    return _M0FP37xmatrix8hub__mbt17runtime__policies25find__forbidden__in__json(_j, depth);
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26has__secret__key__in__json(j, depth) {
  if (depth > 24) {
    return false;
  }
  switch (j.$tag) {
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          if (_M0FP37xmatrix8hub__mbt17runtime__policies26has__secret__key__in__json(_arr.buf[i], depth + 1 | 0)) {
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
    case 6: {
      const _Object = j;
      const _m = _Object._0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind === undefined) {
          break;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _k = _x._0;
          const _child = _x._1;
          if (_k === "__proto__" || (_k === "constructor" || _k === "prototype") || (_M0FP37xmatrix8hub__mbt17runtime__policies26is__connector__secret__key(_k) || _M0FP37xmatrix8hub__mbt17runtime__policies26has__secret__key__in__json(_child, depth + 1 | 0))) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies28has__secret__key__name__json(valueJson, depth) {
  if (depth > 24) {
    return false;
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _j = _Some;
    return _M0FP37xmatrix8hub__mbt17runtime__policies26has__secret__key__in__json(_j, depth);
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies25scrub__secrets__json__val(j, depth) {
  if (depth > 24) {
    const _p = "[depth limit]";
    return new _M0DTPC14json4Json6String(_p);
  }
  switch (j.$tag) {
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, _M0FP37xmatrix8hub__mbt17runtime__policies25scrub__secrets__json__val(_arr.buf[i], depth + 1 | 0));
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPC14json4Json5Array(out);
    }
    case 6: {
      const _Object = j;
      const _m = _Object._0;
      const _bind = [];
      const out$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$2 === undefined) {
          break;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          const _k = _x._0;
          const _child = _x._1;
          if (_k === "__proto__" || (_k === "constructor" || _k === "prototype") || _M0FP37xmatrix8hub__mbt17runtime__policies26is__connector__secret__key(_k)) {
            continue;
          }
          _M0MPB3Map3setGsRPC14json4JsonE(out$2, _k, _M0FP37xmatrix8hub__mbt17runtime__policies25scrub__secrets__json__val(_child, depth + 1 | 0));
          continue;
        }
      }
      return new _M0DTPC14json4Json6Object(out$2);
    }
    default: {
      return j;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies31scrub__connector__secrets__json(valueJson, depth) {
  if (depth > 24) {
    return _M0FP37xmatrix8hub__mbt17runtime__policies21json__string__literal("[depth limit]");
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  if (_bind === undefined) {
    return "null";
  } else {
    const _Some = _bind;
    const _j = _Some;
    return _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(_M0FP37xmatrix8hub__mbt17runtime__policies25scrub__secrets__json__val(_j, depth));
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(v) {
  let raw;
  if (v === undefined) {
    return "(absent)";
  } else {
    const _Some = v;
    const _j = _Some;
    raw = _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(_j);
  }
  return raw.length <= 160 ? raw : `${_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(raw, 0, 159)}…`;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20unwrap__data__object(j) {
  if (j.$tag === 6) {
    const _Object = j;
    const _m = _Object._0;
    _L: {
      const _bind = _M0MPB3Map3getGsRPC14json4JsonE(_m, "data");
      if (_bind === undefined) {
        break _L;
      } else {
        const _Some = _bind;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object$2 = _x;
          const _dm = _Object$2._0;
          return new _M0DTPC14json4Json6Object(_dm);
        } else {
          break _L;
        }
      }
    }
    return j;
  } else {
    return j;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21normalize__diff__pair(before, requested) {
  const b = _M0FP37xmatrix8hub__mbt17runtime__policies20unwrap__data__object(before);
  const r = _M0FP37xmatrix8hub__mbt17runtime__policies20unwrap__data__object(requested);
  _L: {
    if (b.$tag === 6) {
      const _Object = b;
      const _bm = _Object._0;
      if (r.$tag === 6) {
        const _Object$2 = r;
        const _rm = _Object$2._0;
        const b_has = _M0MPB3Map8containsGsRPC14json4JsonE(_bm, "attributes") || _M0MPB3Map8containsGsRPC14json4JsonE(_bm, "relationships");
        const r_has = _M0MPB3Map8containsGsRPC14json4JsonE(_rm, "attributes") || _M0MPB3Map8containsGsRPC14json4JsonE(_rm, "relationships");
        if (b_has && r_has) {
          const _bind = [];
          const left = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
          const _bind$2 = [];
          const right = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
          const sections = ["attributes", "relationships"];
          let _tmp = 0;
          while (true) {
            const i = _tmp;
            if (i < sections.length) {
              const sec = i >>> 0 < sections.length ? sections[i] : $oob();
              const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_rm, sec);
              if (_bind$3 === undefined) {
              } else {
                const _Some = _bind$3;
                const _x = _Some;
                if (_x.$tag === 6) {
                  const _Object$3 = _x;
                  const _rs = _Object$3._0;
                  let _tmp$2;
                  _L$2: {
                    _L$3: {
                      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_bm, sec);
                      if (_bind$4 === undefined) {
                        break _L$3;
                      } else {
                        const _Some$2 = _bind$4;
                        const _x$2 = _Some$2;
                        if (_x$2.$tag === 6) {
                          const _Object$4 = _x$2;
                          const _bs = _Object$4._0;
                          _tmp$2 = new _M0DTPC14json4Json6Object(_bs);
                        } else {
                          break _L$3;
                        }
                      }
                      break _L$2;
                    }
                    const _bind$4 = [];
                    const _p = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
                    _tmp$2 = new _M0DTPC14json4Json6Object(_p);
                  }
                  _M0MPB3Map3setGsRPC14json4JsonE(left, sec, _tmp$2);
                  _M0MPB3Map3setGsRPC14json4JsonE(right, sec, new _M0DTPC14json4Json6Object(_rs));
                }
              }
              _tmp = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          if (right.size > 0) {
            return { _0: new _M0DTPC14json4Json6Object(left), _1: new _M0DTPC14json4Json6Object(right) };
          }
        }
        return { _0: b, _1: r };
      } else {
        break _L;
      }
    } else {
      break _L;
    }
  }
  return { _0: b, _1: r };
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20collect__diff__lines(before, after, prefix, lines, depth) {
  if (lines.len >= 24) {
    return undefined;
  }
  if (depth < 4) {
    if (after.$tag === 6) {
      const _Object = after;
      const _am = _Object._0;
      let base_map;
      _L: {
        _L$2: {
          if (before === undefined) {
            break _L$2;
          } else {
            const _Some = before;
            const _x = _Some;
            if (_x.$tag === 6) {
              const _Object$2 = _x;
              const _bm = _Object$2._0;
              base_map = _bm;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        base_map = undefined;
      }
      if (_am.size === 0 && prefix.length === 0) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, "(empty body)");
        return undefined;
      }
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_am);
      while (true) {
        const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind === undefined) {
          break;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _key = _x._0;
          const _next_val = _x._1;
          if (lines.len >= 24) {
            break;
          }
          const path = prefix.length > 0 ? `${prefix}.${_key}` : _key;
          let prev_val;
          if (base_map === undefined) {
            prev_val = undefined;
          } else {
            const _Some$2 = base_map;
            const _bm = _Some$2;
            prev_val = _M0MPB3Map3getGsRPC14json4JsonE(_bm, _key);
          }
          let recurse;
          if (_next_val.$tag === 6) {
            const _Object$2 = _next_val;
            const _nm = _Object$2._0;
            if (_nm.size > 0) {
              let _tmp;
              if (prev_val === undefined) {
                _tmp = true;
              } else {
                const _Some$2 = prev_val;
                const _x$2 = _Some$2;
                if (_x$2.$tag === 6) {
                  _tmp = true;
                } else {
                  _tmp = false;
                }
              }
              recurse = _tmp;
            } else {
              recurse = false;
            }
          } else {
            recurse = false;
          }
          if (recurse) {
            _M0FP37xmatrix8hub__mbt17runtime__policies20collect__diff__lines(prev_val, _next_val, path, lines, depth + 1 | 0);
          } else {
            if (prev_val === undefined) {
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `+ ${path}: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(_next_val)}`);
            } else {
              const _Some$2 = prev_val;
              const _pv = _Some$2;
              const _p = _M0FP37xmatrix8hub__mbt17runtime__policies26canonical__json__stringify(_pv);
              const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies26canonical__json__stringify(_next_val);
              if (!(_p === _p$2)) {
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `~ ${path}: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(_pv)} → ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(_next_val)}`);
              } else {
                _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `= ${path}: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(_next_val)} (unchanged)`);
              }
            }
          }
          continue;
        }
      }
      return undefined;
    }
  }
  const label = prefix.length > 0 ? prefix : "payload";
  _L: {
    if (before === undefined) {
      break _L;
    } else {
      const _Some = before;
      const _x = _Some;
      if (_x.$tag === 0) {
        break _L;
      } else {
        const _p = _M0FP37xmatrix8hub__mbt17runtime__policies26canonical__json__stringify(_x);
        const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies26canonical__json__stringify(after);
        if (!(_p === _p$2)) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `~ ${label}: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(_x)} → ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(after)}`);
          return;
        } else {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `= ${label}: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(after)} (unchanged)`);
          return;
        }
      }
    }
  }
  _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, `+ ${label}: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(after)}`);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24is__delete__summary__key(k) {
  switch (k) {
    case "id": {
      return true;
    }
    case "type": {
      return true;
    }
    case "name": {
      return true;
    }
    case "title": {
      return true;
    }
    case "key": {
      return true;
    }
    case "slug": {
      return true;
    }
    case "status": {
      return true;
    }
    case "state": {
      return true;
    }
    case "attributes": {
      return true;
    }
    default: {
      return false;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30describe__resource__diff__json(httpMethod, hasBefore, beforeJson, hasBody, bodyJson) {
  let clean_before;
  if (hasBefore) {
    const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(beforeJson);
    if (_bind === undefined) {
      clean_before = undefined;
    } else {
      const _Some = _bind;
      const _j = _Some;
      clean_before = _M0FP37xmatrix8hub__mbt17runtime__policies25scrub__secrets__json__val(_j, 0);
    }
  } else {
    clean_before = undefined;
  }
  let clean_body;
  if (hasBody) {
    const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(bodyJson);
    if (_bind === undefined) {
      clean_body = undefined;
    } else {
      const _Some = _bind;
      const _j = _Some;
      clean_body = _M0FP37xmatrix8hub__mbt17runtime__policies25scrub__secrets__json__val(_j, 0);
    }
  } else {
    clean_body = undefined;
  }
  let empty_body;
  if (clean_body === undefined) {
    empty_body = true;
  } else {
    const _Some = clean_body;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _m = _Object._0;
      empty_body = _m.size === 0;
    } else {
      empty_body = false;
    }
  }
  if (_M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__upper(httpMethod) === "DELETE" && empty_body) {
    _L: {
      if (clean_before === undefined) {
        break _L;
      } else {
        const _Some = clean_before;
        const _x = _Some;
        switch (_x.$tag) {
          case 0: {
            break _L;
          }
          case 6: {
            const _Object = _x;
            const _bm = _Object._0;
            const _bind = [];
            const summary = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
            let count = 0;
            const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_bm);
            while (true) {
              const _bind$2 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
              if (_bind$2 === undefined) {
                break;
              } else {
                const _Some$2 = _bind$2;
                const _x$2 = _Some$2;
                const _k = _x$2._0;
                const _v = _x$2._1;
                if (_M0FP37xmatrix8hub__mbt17runtime__policies24is__delete__summary__key(_k)) {
                  _M0MPB3Map3setGsRPC14json4JsonE(summary, _k, _v);
                  count = count + 1 | 0;
                  if (count >= 6) {
                    break;
                  }
                }
                continue;
              }
            }
            return `- delete target: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(new _M0DTPC14json4Json6Object(summary))}`;
          }
          default: {
            return `- delete target: ${_M0FP37xmatrix8hub__mbt17runtime__policies20compact__diff__value(_x)}`;
          }
        }
      }
    }
    return "- delete target resource";
  }
  let body_val;
  if (clean_body === undefined) {
    return "(no request body)";
  } else {
    const _Some = clean_body;
    body_val = _Some;
  }
  let norm_before;
  let norm_after;
  _L: {
    _L$2: {
      if (clean_before === undefined) {
        break _L$2;
      } else {
        const _Some = clean_before;
        const _x = _Some;
        if (_x.$tag === 0) {
          break _L$2;
        } else {
          const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies21normalize__diff__pair(_x, body_val);
          const _nb = _bind._0;
          const _na = _bind._1;
          norm_before = _nb;
          norm_after = _na;
          break _L;
        }
      }
    }
    norm_before = undefined;
    norm_after = body_val;
    break _L;
  }
  const lines = new _M0TPB5ArrayGsE([], 0);
  _M0FP37xmatrix8hub__mbt17runtime__policies20collect__diff__lines(norm_before, norm_after, "", lines, 0);
  if (lines.len >= 24) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(lines, "… (additional fields omitted in preview)");
  }
  const joined = _M0FP37xmatrix8hub__mbt17runtime__policies10join__strs(lines, "\n");
  return joined.length > 0 ? joined : "(no field changes)";
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30build__approval__preview__json(intent, httpMethod, reqPath, account, digest, hasBefore, beforeJson, hasBody, bodyJson) {
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  if (intent === undefined) {
  } else {
    const _Some = intent;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "intent", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _p = `${_M0FP37xmatrix8hub__mbt17runtime__policies16ascii__to__upper(httpMethod)} ${reqPath}`;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "request", new _M0DTPC14json4Json6String(_p));
  if (account === undefined) {
  } else {
    const _Some = account;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "account", new _M0DTPC14json4Json6String(_s));
    }
  }
  if (digest === undefined) {
  } else {
    const _Some = digest;
    const _s = _Some;
    if (_s.length > 0) {
      const _p$2 = `${_M0FP37xmatrix8hub__mbt17runtime__policies10slice__str(_s, 0, 16)}…`;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "digest", new _M0DTPC14json4Json6String(_p$2));
    }
  }
  const _p$2 = _M0FP37xmatrix8hub__mbt17runtime__policies30describe__resource__diff__json(httpMethod, hasBefore, beforeJson, hasBody, bodyJson);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "body", new _M0DTPC14json4Json6String(_p$2));
  return _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(new _M0DTPC14json4Json6Object(out));
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(v) {
  if (v === undefined) {
    return undefined;
  } else {
    const _Some = v;
    const _s = _Some;
    return _s.length > 0 ? _s : undefined;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24earliest__iso__timestamp(values, fallbackNowIso) {
  let earliest = undefined;
  let earliest_ms = 1 / 0;
  let first_non_empty = undefined;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < values.length) {
      _L: {
        const val = i >>> 0 < values.length ? values[i] : $oob();
        if (val.length === 0) {
          break _L;
        }
        const _bind = first_non_empty;
        if (_bind === undefined) {
          first_non_empty = val;
        }
        const ms = _M0FP37xmatrix8hub__mbt17runtime__policies25parse__iso__timestamp__ms(val);
        if (!_M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(ms) || ms >= earliest_ms) {
          break _L;
        }
        earliest_ms = ms;
        earliest = val;
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind = earliest;
  if (_bind === undefined) {
    const _bind$2 = first_non_empty;
    if (_bind$2 === undefined) {
      return fallbackNowIso;
    } else {
      const _Some = _bind$2;
      return _Some;
    }
  } else {
    const _Some = _bind;
    return _Some;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies30compute__live__overlay__fields(input) {
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.sessionChannelInstanceId);
  let channel_instance_id;
  if (_bind === undefined) {
    const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.existingChannelInstanceId);
    if (_bind$2 === undefined) {
      channel_instance_id = "";
    } else {
      const _Some = _bind$2;
      channel_instance_id = _Some;
    }
  } else {
    const _Some = _bind;
    channel_instance_id = _Some;
  }
  if (channel_instance_id.length === 0) {
    return new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtLiveOverlayFields(false, "", "", "", "", "", "", undefined);
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.existingAgentName);
  let agent_name;
  if (_bind$2 === undefined) {
    const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.sessionAgentName);
    if (_bind$3 === undefined) {
      agent_name = "Agent";
    } else {
      const _Some = _bind$3;
      agent_name = _Some;
    }
  } else {
    const _Some = _bind$2;
    agent_name = _Some;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.existingLabel);
  let label;
  if (_bind$3 === undefined) {
    const _bind$4 = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.sessionAgentName);
    let prefix;
    if (_bind$4 === undefined) {
      prefix = "agent";
    } else {
      const _Some = _bind$4;
      prefix = _Some;
    }
    label = `${prefix}:${channel_instance_id}`;
  } else {
    const _Some = _bind$3;
    label = _Some;
  }
  const _bind$4 = input.existingConnectedAt;
  let _tmp;
  if (_bind$4 === undefined) {
    _tmp = "";
  } else {
    const _Some = _bind$4;
    _tmp = _Some;
  }
  const ts_candidates = [_tmp, input.sessionConnectedAt, input.nowIso];
  const connected_at = _M0FP37xmatrix8hub__mbt17runtime__policies24earliest__iso__timestamp(ts_candidates, input.nowIso);
  const last_seen_at = input.sessionLastSeenAt.length > 0 ? input.sessionLastSeenAt : input.nowIso;
  const _bind$5 = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.inputStatus);
  let status;
  if (_bind$5 === undefined) {
    const _bind$6 = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.runInstanceStatus);
    if (_bind$6 === undefined) {
      status = "online";
    } else {
      const _Some = _bind$6;
      status = _Some;
    }
  } else {
    const _Some = _bind$5;
    status = _Some;
  }
  const offline_reason = status === "offline" ? input.inputOfflineReason : undefined;
  return new _M0TP37xmatrix8hub__mbt17runtime__policies20MbtLiveOverlayFields(true, channel_instance_id, agent_name, label, connected_at, last_seen_at, status, offline_reason);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies33compute__serialize__agent__fields(input) {
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.sessionChannelInstanceId);
  let channel_instance_id;
  if (_bind === undefined) {
    channel_instance_id = "1";
  } else {
    const _Some = _bind;
    channel_instance_id = _Some;
  }
  const _bind$2 = input.inputStatus;
  let status;
  if (_bind$2 === undefined) {
    status = input.runInstanceStatus;
  } else {
    const _Some = _bind$2;
    status = _Some;
  }
  const offline_reason = status === "offline" ? _M0FP37xmatrix8hub__mbt17runtime__policies20non__empty__str__opt(input.inputOfflineReason) : undefined;
  const name_part = input.agentName.length > 0 ? input.agentName : "agent";
  return new _M0TP37xmatrix8hub__mbt17runtime__policies23MbtSerializeAgentFields(channel_instance_id, `${name_part}:${channel_instance_id}`, status, offline_reason);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies18hib__varint__bytes(n) {
  let bytes = 1;
  let v = n;
  while (true) {
    if (v >>> 0 >= 128 >>> 0) {
      v = v >>> 7 | 0;
      bytes = bytes + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return bytes;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies27hib__v8__string__max__bytes(s) {
  const len = s.length;
  let has_two_byte = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) > 255) {
        has_two_byte = true;
        break;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!has_two_byte) {
    return (1 + _M0FP37xmatrix8hub__mbt17runtime__policies18hib__varint__bytes(len) | 0) + len | 0;
  } else {
    const byte_len = Math.imul(len, 2) | 0;
    return (2 + _M0FP37xmatrix8hub__mbt17runtime__policies18hib__varint__bytes(byte_len) | 0) + byte_len | 0;
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies26hib__v8__value__max__bytes(j) {
  switch (j.$tag) {
    case 0: {
      return 1;
    }
    case 1: {
      return 1;
    }
    case 2: {
      return 1;
    }
    case 3: {
      return 9;
    }
    case 4: {
      const _String = j;
      const _s = _String._0;
      return _M0FP37xmatrix8hub__mbt17runtime__policies27hib__v8__string__max__bytes(_s);
    }
    case 5: {
      const _Array = j;
      const _arr = _Array._0;
      const len = _arr.len;
      let total = 1 + _M0FP37xmatrix8hub__mbt17runtime__policies18hib__varint__bytes(len) | 0;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < len) {
          const _tmp$2 = total;
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          total = _tmp$2 + _M0FP37xmatrix8hub__mbt17runtime__policies26hib__v8__value__max__bytes(_arr.buf[i]) | 0;
          if (total > 16384) {
            return total;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return ((total + 1 | 0) + _M0FP37xmatrix8hub__mbt17runtime__policies18hib__varint__bytes(0) | 0) + _M0FP37xmatrix8hub__mbt17runtime__policies18hib__varint__bytes(len) | 0;
    }
    default: {
      const _Object = j;
      const _m = _Object._0;
      let total$2 = 1;
      let count = 0;
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
      while (true) {
        const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind === undefined) {
          break;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _k = _x._0;
          const _v = _x._1;
          count = count + 1 | 0;
          total$2 = (total$2 + _M0FP37xmatrix8hub__mbt17runtime__policies27hib__v8__string__max__bytes(_k) | 0) + _M0FP37xmatrix8hub__mbt17runtime__policies26hib__v8__value__max__bytes(_v) | 0;
          if (total$2 > 16384) {
            return total$2;
          }
          continue;
        }
      }
      return (total$2 + 1 | 0) + _M0FP37xmatrix8hub__mbt17runtime__policies18hib__varint__bytes(count) | 0;
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies22hib__is__bounded__json(j, serialized) {
  return _M0FP37xmatrix8hub__mbt17runtime__policies18utf8__byte__length(serialized) <= 16384 && (2 + _M0FP37xmatrix8hub__mbt17runtime__policies26hib__v8__value__max__bytes(j) | 0) <= 16384;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies20hib__has__only__keys(m, allowed) {
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(m);
  while (true) {
    const _bind = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _k = _x._0;
      let found = false;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < allowed.length) {
          if ((i >>> 0 < allowed.length ? allowed[i] : $oob()) === _k) {
            found = true;
            break;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!found) {
        return false;
      }
      continue;
    }
  }
  return true;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies21hib__has__exact__keys(m, keys) {
  return m.size === keys.length && _M0FP37xmatrix8hub__mbt17runtime__policies20hib__has__only__keys(m, keys);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies19hib__has__all__keys(m, required) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < required.length) {
      if (!_M0MPB3Map8containsGsRPC14json4JsonE(m, i >>> 0 < required.length ? required[i] : $oob())) {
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
function _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(j, max_bytes) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _s.length > 0 && _M0FP37xmatrix8hub__mbt17runtime__policies18utf8__byte__length(_s) <= max_bytes ? _s : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies16hib__valid__date(j) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(_M0FP37xmatrix8hub__mbt17runtime__policies25parse__iso__timestamp__ms(_s)) ? _s : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies18hib__valid__expiry(j, now_ms) {
  _L: {
    if (j === undefined) {
      break _L;
    } else {
      const _Some = j;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        const exp = _M0FP37xmatrix8hub__mbt17runtime__policies25parse__iso__timestamp__ms(_s);
        return _M0FP37xmatrix8hub__mbt17runtime__policies18is__finite__double(exp) && (exp > now_ms - 604800000 && exp <= now_ms + 900000 + 1000) ? _s : undefined;
      } else {
        break _L;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies24sanitize__watermark__val(j) {
  let m;
  if (j.$tag === 6) {
    const _Object = j;
    m = _Object._0;
  } else {
    return undefined;
  }
  const allowed = ["snapshotAt", "contentRevision", "snapshotFromSequence", "editedVersions"];
  if (!_M0FP37xmatrix8hub__mbt17runtime__policies20hib__has__only__keys(m, allowed)) {
    return undefined;
  }
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16hib__valid__date(_M0MPB3Map3getGsRPC14json4JsonE(m, "snapshotAt"));
  let snapshot_at;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    snapshot_at = _Some;
  }
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "snapshotAt", new _M0DTPC14json4Json6String(snapshot_at));
  const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(m, "contentRevision");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies29is__safe__nonneg__int__double(_n)) {
        const _p = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "contentRevision", new _M0DTPC14json4Json6Number(_n, _p));
      } else {
        return undefined;
      }
    } else {
      return undefined;
    }
  }
  const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(m, "snapshotFromSequence");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies29is__safe__nonneg__int__double(_n)) {
        const _p = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "snapshotFromSequence", new _M0DTPC14json4Json6Number(_n, _p));
      } else {
        return undefined;
      }
    } else {
      return undefined;
    }
  }
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(m, "editedVersions");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    if (_x.$tag === 6) {
      const _Object = _x;
      const _em = _Object._0;
      if (_em.size > 256) {
        return undefined;
      }
      const _bind$6 = [];
      const clean = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
      const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_em);
      while (true) {
        const _bind$7 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
        if (_bind$7 === undefined) {
          break;
        } else {
          const _Some$2 = _bind$7;
          const _x$2 = _Some$2;
          const _id = _x$2._0;
          const _ver = _x$2._1;
          if (_id.length === 0 || _M0FP37xmatrix8hub__mbt17runtime__policies18utf8__byte__length(_id) > 300) {
            return undefined;
          }
          if (_ver.$tag === 3) {
            const _Number = _ver;
            const _n = _Number._0;
            if (_M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n)) {
              const _p = undefined;
              _M0MPB3Map3setGsRPC14json4JsonE(clean, _id, new _M0DTPC14json4Json6Number(_n, _p));
            } else {
              return undefined;
            }
          } else {
            return undefined;
          }
          continue;
        }
      }
      if (clean.size > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "editedVersions", new _M0DTPC14json4Json6Object(clean));
      }
    } else {
      return undefined;
    }
  }
  return new _M0DTPC14json4Json6Object(out);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies47sanitize__run__launch__context__watermark__json(valueJson) {
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    const _j = _Some;
    const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies24sanitize__watermark__val(_j);
    if (_bind$2 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$2;
      const _out = _Some$2;
      return _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(_out);
    }
  }
}
function _M0FP37xmatrix8hub__mbt17runtime__policies53parse__agent__instance__hibernation__attachment__json(valueJson, nowMs, normalizedClientPlatform, hasClientPlatform, normalizedClientReleaseChannel, hasClientReleaseChannel, isLiveInstanceStatus, hasPresentation, sanitizedPresentationJson) {
  const _bind = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(valueJson);
  let root;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    root = _Some;
  }
  let root_m;
  if (root.$tag === 6) {
    const _Object = root;
    root_m = _Object._0;
  } else {
    return undefined;
  }
  const root_keys = ["version", "domain", "expiresAt", "session"];
  if (!_M0FP37xmatrix8hub__mbt17runtime__policies21hib__has__exact__keys(root_m, root_keys)) {
    return undefined;
  }
  _L: {
    _L$2: {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(root_m, "version");
      if (_bind$2 === undefined) {
        break _L$2;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          const _n = _Number._0;
          if (_n !== 1) {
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
  _L$2: {
    _L$3: {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(root_m, "domain");
      if (_bind$2 === undefined) {
        break _L$3;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          if (_x$2 === "agent_instance") {
          } else {
            break _L$3;
          }
        } else {
          break _L$3;
        }
      }
      break _L$2;
    }
    return undefined;
  }
  const _bind$2 = _M0FP37xmatrix8hub__mbt17runtime__policies18hib__valid__expiry(_M0MPB3Map3getGsRPC14json4JsonE(root_m, "expiresAt"), nowMs);
  let expires_at;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    expires_at = _Some;
  }
  if (!_M0FP37xmatrix8hub__mbt17runtime__policies22hib__is__bounded__json(root, valueJson)) {
    return undefined;
  }
  let session_m;
  _L$3: {
    _L$4: {
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(root_m, "session");
      if (_bind$3 === undefined) {
        break _L$4;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          session_m = _Object._0;
        } else {
          break _L$4;
        }
      }
      break _L$3;
    }
    return undefined;
  }
  const session_allowed = ["principal", "run", "connectedAt", "lastSeenAt", "clientVersion", "clientPlatform", "clientReleaseChannel", "clientProtocolVersion", "clientCapabilities", "presentation"];
  const session_req = ["principal", "run", "connectedAt", "lastSeenAt"];
  if (!_M0FP37xmatrix8hub__mbt17runtime__policies20hib__has__only__keys(session_m, session_allowed) || !_M0FP37xmatrix8hub__mbt17runtime__policies19hib__has__all__keys(session_m, session_req)) {
    return undefined;
  }
  const _bind$3 = _M0FP37xmatrix8hub__mbt17runtime__policies16hib__valid__date(_M0MPB3Map3getGsRPC14json4JsonE(session_m, "connectedAt"));
  let connected_at;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    connected_at = _Some;
  }
  const _bind$4 = _M0FP37xmatrix8hub__mbt17runtime__policies16hib__valid__date(_M0MPB3Map3getGsRPC14json4JsonE(session_m, "lastSeenAt"));
  let last_seen_at;
  if (_bind$4 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$4;
    last_seen_at = _Some;
  }
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(session_m, "clientVersion");
  let client_version;
  if (_bind$5 === undefined) {
    client_version = undefined;
  } else {
    const _Some = _bind$5;
    const _v = _Some;
    const _bind$6 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(_v, 64);
    if (_bind$6 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$6;
      const _s = _Some$2;
      client_version = _s;
    }
  }
  if (hasClientPlatform) {
    if (normalizedClientPlatform === undefined) {
      return undefined;
    }
  }
  if (hasClientReleaseChannel) {
    if (normalizedClientReleaseChannel === undefined) {
      return undefined;
    }
  }
  const _bind$6 = _M0MPB3Map3getGsRPC14json4JsonE(session_m, "clientProtocolVersion");
  let client_protocol_version;
  if (_bind$6 === undefined) {
    client_protocol_version = _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$6;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n)) {
        client_protocol_version = new _M0DTPC16option6OptionGdE4Some(_n);
      } else {
        return undefined;
      }
    } else {
      return undefined;
    }
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(session_m, "clientCapabilities");
  let client_caps;
  if (_bind$7 === undefined) {
    client_caps = undefined;
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    if (_x.$tag === 5) {
      const _Array = _x;
      const _arr = _Array._0;
      if (_arr.len > 100) {
        return undefined;
      }
      const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _arr.len) {
          if (i < 0 || i >= _arr.len) {
            $panic();
          }
          const _bind$8 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(_arr.buf[i], 100);
          if (_bind$8 === undefined) {
            return undefined;
          } else {
            const _Some$2 = _bind$8;
            const _s = _Some$2;
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(out, new _M0DTPC14json4Json6String(_s));
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      client_caps = out;
    } else {
      return undefined;
    }
  }
  let principal_m;
  _L$4: {
    _L$5: {
      const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(session_m, "principal");
      if (_bind$8 === undefined) {
        break _L$5;
      } else {
        const _Some = _bind$8;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          principal_m = _Object._0;
        } else {
          break _L$5;
        }
      }
      break _L$4;
    }
    return undefined;
  }
  let run_m;
  _L$5: {
    _L$6: {
      const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(session_m, "run");
      if (_bind$8 === undefined) {
        break _L$6;
      } else {
        const _Some = _bind$8;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          run_m = _Object._0;
        } else {
          break _L$6;
        }
      }
      break _L$5;
    }
    return undefined;
  }
  const principal_req = ["ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey", "channelId", "machineId"];
  const principal_allowed = ["ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey", "channelId", "machineId", "hostId", "runKind", "channelWriteAllowed"];
  const run_req = ["runId", "agentId", "instanceId", "executionKey", "channelId", "machineId", "status", "instanceStatus"];
  const run_allowed = ["runId", "agentId", "instanceId", "executionKey", "channelId", "machineId", "status", "instanceStatus", "hostId", "kind", "channelDeliveryEnabled", "channelInstanceId", "cwd", "repository", "connectionVersion", "presenceSequence", "initialJoinSince", "initialJoinWatermark"];
  if (!_M0FP37xmatrix8hub__mbt17runtime__policies20hib__has__only__keys(principal_m, principal_allowed) || (!_M0FP37xmatrix8hub__mbt17runtime__policies19hib__has__all__keys(principal_m, principal_req) || (!_M0FP37xmatrix8hub__mbt17runtime__policies20hib__has__only__keys(run_m, run_allowed) || !_M0FP37xmatrix8hub__mbt17runtime__policies19hib__has__all__keys(run_m, run_req)))) {
    return undefined;
  }
  const _bind$8 = [];
  const p_vals = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$8, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < principal_req.length) {
      const k = i >>> 0 < principal_req.length ? principal_req[i] : $oob();
      const _bind$9 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(_M0MPB3Map3getGsRPC14json4JsonE(principal_m, k), 512);
      if (_bind$9 === undefined) {
        return undefined;
      } else {
        const _Some = _bind$9;
        const _s = _Some;
        _M0MPB3Map3setGssE(p_vals, k, _s);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$9 = [];
  const r_vals = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$9, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < 6) {
      const k = i >>> 0 < run_req.length ? run_req[i] : $oob();
      const _bind$10 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(_M0MPB3Map3getGsRPC14json4JsonE(run_m, k), 512);
      if (_bind$10 === undefined) {
        return undefined;
      } else {
        const _Some = _bind$10;
        const _s = _Some;
        _M0MPB3Map3setGssE(r_vals, k, _s);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let p_host_id;
  let v;
  _L$6: {
    _L$7: {
      const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(principal_m, "hostId");
      if (_bind$10 === undefined) {
        p_host_id = "";
      } else {
        const _Some = _bind$10;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          if (_x$2 === "") {
            p_host_id = "";
          } else {
            v = _x;
            break _L$7;
          }
        } else {
          v = _x;
          break _L$7;
        }
      }
      break _L$6;
    }
    const _bind$10 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(v, 160);
    if (_bind$10 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$10;
      p_host_id = _Some;
    }
  }
  let r_host_id;
  let v$2;
  _L$7: {
    _L$8: {
      const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "hostId");
      if (_bind$10 === undefined) {
        r_host_id = "";
      } else {
        const _Some = _bind$10;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          if (_x$2 === "") {
            r_host_id = "";
          } else {
            v$2 = _x;
            break _L$8;
          }
        } else {
          v$2 = _x;
          break _L$8;
        }
      }
      break _L$7;
    }
    const _bind$10 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(v$2, 160);
    if (_bind$10 === undefined) {
      return undefined;
    } else {
      const _Some = _bind$10;
      r_host_id = _Some;
    }
  }
  const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "channelDeliveryEnabled");
  if (_bind$10 === undefined) {
  } else {
    const _Some = _bind$10;
    const _x = _Some;
    if (_x.$tag === 1) {
    } else {
      return undefined;
    }
  }
  const _bind$11 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "channelInstanceId");
  let r_channel_instance_id;
  if (_bind$11 === undefined) {
    r_channel_instance_id = undefined;
  } else {
    const _Some = _bind$11;
    const _v = _Some;
    const _bind$12 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(_v, 512);
    if (_bind$12 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$12;
      const _s = _Some$2;
      r_channel_instance_id = _s;
    }
  }
  const _bind$12 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "cwd");
  let r_cwd;
  if (_bind$12 === undefined) {
    r_cwd = undefined;
  } else {
    const _Some = _bind$12;
    const _v = _Some;
    const _bind$13 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(_v, 2048);
    if (_bind$13 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$13;
      const _s = _Some$2;
      r_cwd = _s;
    }
  }
  const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "repository");
  let r_repo;
  if (_bind$13 === undefined) {
    r_repo = undefined;
  } else {
    const _Some = _bind$13;
    const _v = _Some;
    const _bind$14 = _M0FP37xmatrix8hub__mbt17runtime__policies20hib__bounded__string(_v, 2048);
    if (_bind$14 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$14;
      const _s = _Some$2;
      r_repo = _s;
    }
  }
  const _bind$14 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "connectionVersion");
  let r_conn_ver;
  if (_bind$14 === undefined) {
    r_conn_ver = _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$14;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n)) {
        r_conn_ver = new _M0DTPC16option6OptionGdE4Some(_n);
      } else {
        return undefined;
      }
    } else {
      return undefined;
    }
  }
  const _bind$15 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "presenceSequence");
  let r_pres_seq;
  if (_bind$15 === undefined) {
    r_pres_seq = _M0DTPC16option6OptionGdE4None__;
  } else {
    const _Some = _bind$15;
    const _x = _Some;
    if (_x.$tag === 3) {
      const _Number = _x;
      const _n = _Number._0;
      if (_M0FP37xmatrix8hub__mbt17runtime__policies26is__safe__pos__int__double(_n)) {
        r_pres_seq = new _M0DTPC16option6OptionGdE4Some(_n);
      } else {
        return undefined;
      }
    } else {
      return undefined;
    }
  }
  const _bind$16 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "initialJoinSince");
  let r_join_since;
  if (_bind$16 === undefined) {
    r_join_since = undefined;
  } else {
    const _Some = _bind$16;
    const _v = _Some;
    const _bind$17 = _M0FP37xmatrix8hub__mbt17runtime__policies16hib__valid__date(_v);
    if (_bind$17 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$17;
      const _s = _Some$2;
      r_join_since = _s;
    }
  }
  const _bind$17 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "initialJoinWatermark");
  let r_watermark;
  if (_bind$17 === undefined) {
    r_watermark = undefined;
  } else {
    const _Some = _bind$17;
    const _v = _Some;
    const _bind$18 = _M0FP37xmatrix8hub__mbt17runtime__policies24sanitize__watermark__val(_v);
    if (_bind$18 === undefined) {
      return undefined;
    } else {
      const _Some$2 = _bind$18;
      const _w = _Some$2;
      r_watermark = _w;
    }
  }
  _L$8: {
    _L$9: {
      const _bind$18 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "kind");
      if (_bind$18 === undefined) {
      } else {
        const _Some = _bind$18;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          if (_x$2 === "channel-instance") {
          } else {
            break _L$9;
          }
        } else {
          break _L$9;
        }
      }
      break _L$8;
    }
    return undefined;
  }
  _L$9: {
    _L$10: {
      const _bind$18 = _M0MPB3Map3getGsRPC14json4JsonE(principal_m, "runKind");
      if (_bind$18 === undefined) {
      } else {
        const _Some = _bind$18;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          if (_x$2 === "channel-instance") {
          } else {
            break _L$10;
          }
        } else {
          break _L$10;
        }
      }
      break _L$9;
    }
    return undefined;
  }
  const _bind$18 = _M0MPB3Map3getGsRPC14json4JsonE(principal_m, "channelWriteAllowed");
  if (_bind$18 === undefined) {
  } else {
    const _Some = _bind$18;
    const _x = _Some;
    if (_x.$tag === 1) {
    } else {
      return undefined;
    }
  }
  let run_status;
  _L$10: {
    _L$11: {
      const _bind$19 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "status");
      if (_bind$19 === undefined) {
        break _L$11;
      } else {
        const _Some = _bind$19;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          const _x$2 = _String._0;
          switch (_x$2) {
            case "starting": {
              run_status = "starting";
              break;
            }
            case "running": {
              run_status = "running";
              break;
            }
            default: {
              break _L$11;
            }
          }
        } else {
          break _L$11;
        }
      }
      break _L$10;
    }
    return undefined;
  }
  if (!isLiveInstanceStatus) {
    return undefined;
  }
  let run_instance_status;
  _L$11: {
    _L$12: {
      const _bind$19 = _M0MPB3Map3getGsRPC14json4JsonE(run_m, "instanceStatus");
      if (_bind$19 === undefined) {
        break _L$12;
      } else {
        const _Some = _bind$19;
        const _x = _Some;
        if (_x.$tag === 4) {
          const _String = _x;
          run_instance_status = _String._0;
        } else {
          break _L$12;
        }
      }
      break _L$11;
    }
    return undefined;
  }
  let _tmp$3;
  const _p = _M0MPB3Map2atGssE(r_vals, "runId");
  const _p$2 = _M0MPB3Map2atGssE(p_vals, "runId");
  if (!(_p === _p$2)) {
    _tmp$3 = true;
  } else {
    let _tmp$4;
    const _p$3 = _M0MPB3Map2atGssE(r_vals, "agentId");
    const _p$4 = _M0MPB3Map2atGssE(p_vals, "agentId");
    if (!(_p$3 === _p$4)) {
      _tmp$4 = true;
    } else {
      let _tmp$5;
      const _p$5 = _M0MPB3Map2atGssE(r_vals, "executionKey");
      const _p$6 = _M0MPB3Map2atGssE(p_vals, "executionKey");
      if (!(_p$5 === _p$6)) {
        _tmp$5 = true;
      } else {
        let _tmp$6;
        const _p$7 = _M0MPB3Map2atGssE(r_vals, "channelId");
        const _p$8 = _M0MPB3Map2atGssE(p_vals, "channelId");
        if (!(_p$7 === _p$8)) {
          _tmp$6 = true;
        } else {
          const _p$9 = _M0MPB3Map2atGssE(r_vals, "machineId");
          const _p$10 = _M0MPB3Map2atGssE(p_vals, "machineId");
          _tmp$6 = !(_p$9 === _p$10);
        }
        _tmp$5 = _tmp$6;
      }
      _tmp$4 = _tmp$5;
    }
    _tmp$3 = _tmp$4;
  }
  if (_tmp$3) {
    return undefined;
  }
  let presentation_json;
  if (hasPresentation) {
    if (sanitizedPresentationJson === undefined) {
      return undefined;
    } else {
      const _Some = sanitizedPresentationJson;
      const _ps = _Some;
      const _bind$19 = _M0FP37xmatrix8hub__mbt17runtime__policies16parse__json__opt(_ps);
      if (_bind$19 === undefined) {
        return undefined;
      } else {
        const _Some$2 = _bind$19;
        const _pj = _Some$2;
        presentation_json = _pj;
      }
    }
  } else {
    presentation_json = undefined;
  }
  const _bind$19 = [];
  const principal_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$19, 0, 0), undefined);
  let _tmp$4 = 0;
  while (true) {
    const i = _tmp$4;
    if (i < principal_req.length) {
      const k = i >>> 0 < principal_req.length ? principal_req[i] : $oob();
      const _p$3 = _M0MPB3Map2atGssE(p_vals, k);
      _M0MPB3Map3setGsRPC14json4JsonE(principal_out, k, new _M0DTPC14json4Json6String(_p$3));
      _tmp$4 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(principal_out, "hostId", new _M0DTPC14json4Json6String(p_host_id));
  const _bind$20 = [];
  const run_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$20, 0, 0), undefined);
  const _p$3 = _M0MPB3Map2atGssE(r_vals, "runId");
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "runId", new _M0DTPC14json4Json6String(_p$3));
  const _p$4 = _M0MPB3Map2atGssE(r_vals, "agentId");
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "agentId", new _M0DTPC14json4Json6String(_p$4));
  const _p$5 = _M0MPB3Map2atGssE(r_vals, "instanceId");
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "instanceId", new _M0DTPC14json4Json6String(_p$5));
  const _p$6 = _M0MPB3Map2atGssE(r_vals, "executionKey");
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "executionKey", new _M0DTPC14json4Json6String(_p$6));
  const _p$7 = _M0MPB3Map2atGssE(r_vals, "channelId");
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "channelId", new _M0DTPC14json4Json6String(_p$7));
  const _p$8 = _M0MPB3Map2atGssE(r_vals, "machineId");
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "machineId", new _M0DTPC14json4Json6String(_p$8));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "hostId", new _M0DTPC14json4Json6String(r_host_id));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "status", new _M0DTPC14json4Json6String(run_status));
  _M0MPB3Map3setGsRPC14json4JsonE(run_out, "instanceStatus", new _M0DTPC14json4Json6String(run_instance_status));
  if (r_conn_ver.$tag === 1) {
    const _Some = r_conn_ver;
    const _n = _Some._0;
    const _p$9 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "connectionVersion", new _M0DTPC14json4Json6Number(_n, _p$9));
  }
  if (r_pres_seq.$tag === 1) {
    const _Some = r_pres_seq;
    const _n = _Some._0;
    const _p$9 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "presenceSequence", new _M0DTPC14json4Json6Number(_n, _p$9));
  }
  if (r_channel_instance_id === undefined) {
  } else {
    const _Some = r_channel_instance_id;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "channelInstanceId", new _M0DTPC14json4Json6String(_s));
  }
  if (r_cwd === undefined) {
  } else {
    const _Some = r_cwd;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "cwd", new _M0DTPC14json4Json6String(_s));
  }
  if (r_repo === undefined) {
  } else {
    const _Some = r_repo;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "repository", new _M0DTPC14json4Json6String(_s));
  }
  if (r_join_since === undefined) {
  } else {
    const _Some = r_join_since;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "initialJoinSince", new _M0DTPC14json4Json6String(_s));
  }
  if (r_watermark === undefined) {
  } else {
    const _Some = r_watermark;
    const _w = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(run_out, "initialJoinWatermark", _w);
  }
  const _bind$21 = [];
  const session_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$21, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(session_out, "principal", new _M0DTPC14json4Json6Object(principal_out));
  _M0MPB3Map3setGsRPC14json4JsonE(session_out, "run", new _M0DTPC14json4Json6Object(run_out));
  _M0MPB3Map3setGsRPC14json4JsonE(session_out, "connectedAt", new _M0DTPC14json4Json6String(connected_at));
  _M0MPB3Map3setGsRPC14json4JsonE(session_out, "lastSeenAt", new _M0DTPC14json4Json6String(last_seen_at));
  if (client_version === undefined) {
  } else {
    const _Some = client_version;
    const _s = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(session_out, "clientVersion", new _M0DTPC14json4Json6String(_s));
  }
  if (client_protocol_version.$tag === 1) {
    const _Some = client_protocol_version;
    const _n = _Some._0;
    const _p$9 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(session_out, "clientProtocolVersion", new _M0DTPC14json4Json6Number(_n, _p$9));
  }
  if (normalizedClientPlatform === undefined) {
  } else {
    const _Some = normalizedClientPlatform;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(session_out, "clientPlatform", new _M0DTPC14json4Json6String(_s));
    }
  }
  if (normalizedClientReleaseChannel === undefined) {
  } else {
    const _Some = normalizedClientReleaseChannel;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(session_out, "clientReleaseChannel", new _M0DTPC14json4Json6String(_s));
    }
  }
  if (client_caps === undefined) {
  } else {
    const _Some = client_caps;
    const _c = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(session_out, "clientCapabilities", new _M0DTPC14json4Json5Array(_c));
  }
  if (presentation_json === undefined) {
  } else {
    const _Some = presentation_json;
    const _p$9 = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(session_out, "presentation", _p$9);
  }
  const _bind$22 = [];
  const parsed_out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$22, 0, 0), undefined);
  const _p$9 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(parsed_out, "version", new _M0DTPC14json4Json6Number(1, _p$9));
  const _p$10 = "agent_instance";
  _M0MPB3Map3setGsRPC14json4JsonE(parsed_out, "domain", new _M0DTPC14json4Json6String(_p$10));
  _M0MPB3Map3setGsRPC14json4JsonE(parsed_out, "expiresAt", new _M0DTPC14json4Json6String(expires_at));
  _M0MPB3Map3setGsRPC14json4JsonE(parsed_out, "session", new _M0DTPC14json4Json6Object(session_out));
  const parsed_json = new _M0DTPC14json4Json6Object(parsed_out);
  const serialized = _M0FP37xmatrix8hub__mbt17runtime__policies24compact__json__stringify(parsed_json);
  return _M0FP37xmatrix8hub__mbt17runtime__policies22hib__is__bounded__json(parsed_json, serialized) ? serialized : undefined;
}
function _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker(kind) {
  return new _M0TP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlocker(kind, undefined, undefined, false, 0);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies14space__blocker(kind, space_id, name) {
  return new _M0TP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlocker(kind, space_id, name, false, 0);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies37build__admin__user__deletion__preview(input) {
  const blockers = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlockerE([], 0);
  const solo_spaces = new _M0TPB5ArrayGRP37xmatrix8hub__mbt17runtime__policies22MbtDeletionSpaceImpactE([], 0);
  if (input.targetUserId === input.actorUserId) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker("self"));
  }
  if (input.targetIsPlatformAdmin) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker("platform_admin"));
  }
  _L: {
    _L$2: {
      const _bind = input.requestState;
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _x = _Some;
        switch (_x) {
          case "committed": {
            break _L$2;
          }
          case "completed": {
            break _L$2;
          }
          case "preparing": {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker("in_progress"));
            break;
          }
          case "blocked": {
            if (!input.fencesCleared) {
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker("in_progress"));
            }
            break;
          }
        }
      }
      break _L;
    }
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker("already_deleted"));
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < input.ownedSpaces.length) {
      const _tmp$2 = input.ownedSpaces;
      const space = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
      if (space.isPinned) {
        _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies14space__blocker("pinned_space", space.spaceId, space.name));
      } else {
        if (space.members > 1) {
          _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, new _M0TP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlocker("shared_owned_space", space.spaceId, space.name, true, space.members));
        } else {
          if (space.hasPaidSubscription) {
            _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies14space__blocker("paid_subscription", space.spaceId, space.name));
          } else {
            if (space.hasPendingCheckout) {
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies14space__blocker("pending_checkout", space.spaceId, space.name));
            } else {
              _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(solo_spaces, new _M0TP37xmatrix8hub__mbt17runtime__policies22MbtDeletionSpaceImpact(space.spaceId, space.name));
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
  if (input.activeExecutions > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker("active_execution"));
  }
  if (input.credentialCapacityExceeded || input.overflow) {
    _M0MPC15array5Array4pushGRP37xmatrix8hub__mbt17runtime__policies14SelectFieldMbtE(blockers, _M0FP37xmatrix8hub__mbt17runtime__policies15simple__blocker("capacity"));
  }
  const _bind = input.authUserEmail;
  let email;
  if (_bind === undefined) {
    email = undefined;
  } else {
    const _Some = _bind;
    const _e = _Some;
    email = _e.length > 0 ? _e : undefined;
  }
  return new _M0TP37xmatrix8hub__mbt17runtime__policies18MbtDeletionPreview(input.targetUserId, email, input.hasAuthUser && blockers.len === 0, _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies18MbtDeletionBlockerE(blockers.buf, 0, blockers.len)), _M0MPC15array10FixedArray11from__arrayGsE(new _M0TPB9ArrayViewGRP37xmatrix8hub__mbt17runtime__policies22MbtDeletionSpaceImpactE(solo_spaces.buf, 0, solo_spaces.len)), input.memberships);
}
function _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failure(kind, spaceId, name) {
  switch (kind) {
    case "self": {
      return _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4275;
    }
    case "platform_admin": {
      return _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4276;
    }
    case "pinned_space": {
      return _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4277;
    }
    case "shared_owned_space": {
      let label;
      if (name === undefined) {
        if (spaceId === undefined) {
          label = "Space";
        } else {
          const _Some = spaceId;
          label = _Some;
        }
      } else {
        const _Some = name;
        label = _Some;
      }
      return new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("admin_delete_shared_owned_space", 409, `Cannot delete this account while it owns a shared Space (${label})`);
    }
    case "paid_subscription": {
      let label$2;
      if (name === undefined) {
        label$2 = "the owned Space";
      } else {
        const _Some = name;
        label$2 = _Some;
      }
      return new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("admin_delete_paid_subscription", 409, `Cancel the active paid subscription on ${label$2} before deleting this account`);
    }
    case "pending_checkout": {
      let label$3;
      if (name === undefined) {
        label$3 = "the owned Space";
      } else {
        const _Some = name;
        label$3 = _Some;
      }
      return new _M0TP37xmatrix8hub__mbt17runtime__policies25MbtDeletionBlockerFailure("admin_delete_pending_checkout", 409, `Wait for the pending billing checkout on ${label$3} to settle before deleting this account`);
    }
    case "active_execution": {
      return _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4278;
    }
    case "capacity": {
      return _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4279;
    }
    case "already_deleted": {
      return _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4280;
    }
    default: {
      return _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failureN6recordS4281;
    }
  }
}
export { _M0FP37xmatrix8hub__mbt17runtime__policies31parse__select__projection__json as parseSelectProjectionJson, _M0FP37xmatrix8hub__mbt17runtime__policies31apply__select__projection__json as applySelectProjectionJson, _M0FP37xmatrix8hub__mbt17runtime__policies26coordination__sample__rate as coordinationSampleRate, _M0FP37xmatrix8hub__mbt17runtime__policies22coordination__slow__ms as coordinationSlowMs, _M0FP37xmatrix8hub__mbt17runtime__policies35build__message__coordination__point as buildMessageCoordinationPoint, _M0FP37xmatrix8hub__mbt17runtime__policies43build__channel__reservation__cleanup__point as buildChannelReservationCleanupPoint, _M0FP37xmatrix8hub__mbt17runtime__policies40build__agent__launch__coordinator__point as buildAgentLaunchCoordinatorPoint, _M0FP37xmatrix8hub__mbt17runtime__policies39build__slow__message__coordination__log as buildSlowMessageCoordinationLog, _M0FP37xmatrix8hub__mbt17runtime__policies27admission__retry__delay__ms as admissionRetryDelayMs, _M0FP37xmatrix8hub__mbt17runtime__policies29background__admission__budget as backgroundAdmissionBudget, _M0FP37xmatrix8hub__mbt17runtime__policies17admission__stripe as admissionStripe, _M0FP37xmatrix8hub__mbt17runtime__policies30background__admission__acquire as backgroundAdmissionAcquire, _M0FP37xmatrix8hub__mbt17runtime__policies45postgres__admin__overview__rolled__facts__sql as postgresAdminOverviewRolledFactsSql, _M0FP37xmatrix8hub__mbt17runtime__policies47postgres__admin__overview__unrolled__facts__sql as postgresAdminOverviewUnrolledFactsSql, _M0FP37xmatrix8hub__mbt17runtime__policies39build__postgres__admin__overview__query as buildPostgresAdminOverviewQuery, _M0FP37xmatrix8hub__mbt17runtime__policies39postgres__admin__overview__state__query as postgresAdminOverviewStateQuery, _M0FP37xmatrix8hub__mbt17runtime__policies23okf__is__reserved__file as okfIsReservedFile, _M0FP37xmatrix8hub__mbt17runtime__policies27okf__agent__name__slug__raw as okfAgentNameSlugRaw, _M0FP37xmatrix8hub__mbt17runtime__policies18okf__format__actor as okfFormatActor, _M0FP37xmatrix8hub__mbt17runtime__policies22okf__page__description as okfPageDescription, _M0FP37xmatrix8hub__mbt17runtime__policies16okf__link__pages as okfLinkPages, _M0FP37xmatrix8hub__mbt17runtime__policies26okf__resolve__bundle__path as okfResolveBundlePath, _M0FP37xmatrix8hub__mbt17runtime__policies18okf__unlink__pages as okfUnlinkPages, _M0FP37xmatrix8hub__mbt17runtime__policies22okf__concept__document as okfConceptDocument, _M0FP37xmatrix8hub__mbt17runtime__policies23okf__split__frontmatter as okfSplitFrontmatter, _M0FP37xmatrix8hub__mbt17runtime__policies23okf__frontmatter__title as okfFrontmatterTitle, _M0FP37xmatrix8hub__mbt17runtime__policies20okf__index__document as okfIndexDocument, _M0FP37xmatrix8hub__mbt17runtime__policies11inflate__at as inflateAt, _M0FP37xmatrix8hub__mbt17runtime__policies24is__openapi__secret__key as isOpenApiSecretKey, _M0FP37xmatrix8hub__mbt17runtime__policies26is__forbidden__object__key as isForbiddenObjectKey, _M0FP37xmatrix8hub__mbt17runtime__policies36validate__openapi__no__secrets__json as validateOpenApiNoSecretsJson, _M0FP37xmatrix8hub__mbt17runtime__policies29strip__openapi__secrets__json as stripOpenApiSecretsJson, _M0FP37xmatrix8hub__mbt17runtime__policies29format__openapi__output__text as formatOpenApiOutputText, _M0FP37xmatrix8hub__mbt17runtime__policies32split__openapi__schema__selector as splitOpenApiSchemaSelector, _M0FP37xmatrix8hub__mbt17runtime__policies32format__openapi__operation__list as formatOpenApiOperationList, _M0FP37xmatrix8hub__mbt17runtime__policies21is__live__run__status as isLiveRunStatus, _M0FP37xmatrix8hub__mbt17runtime__policies32live__run__admission__mismatches as liveRunAdmissionMismatches, _M0FP37xmatrix8hub__mbt17runtime__policies38format__live__run__admission__mismatch as formatLiveRunAdmissionMismatch, _M0FP37xmatrix8hub__mbt17runtime__policies32is__recoverable__launch__failure as isRecoverableLaunchFailure, _M0FP37xmatrix8hub__mbt17runtime__policies36encode__connector__secret__base64url as encodeConnectorSecretBase64Url, _M0FP37xmatrix8hub__mbt17runtime__policies30build__connector__ingress__url as buildConnectorIngressUrl, _M0FP37xmatrix8hub__mbt17runtime__policies34connector__app__policy__db__config as connectorAppPolicyDbConfig, _M0FP37xmatrix8hub__mbt17runtime__policies37create__channel__open__phase__metrics as createChannelOpenPhaseMetrics, _M0FP37xmatrix8hub__mbt17runtime__policies40build__channel__open__observation__point as buildChannelOpenObservationPoint, _M0FP37xmatrix8hub__mbt17runtime__policies43parse__agent__channel__live__delivery__json as parseAgentChannelLiveDeliveryJson, _M0FP37xmatrix8hub__mbt17runtime__policies43parse__human__channel__live__delivery__json as parseHumanChannelLiveDeliveryJson, _M0FP37xmatrix8hub__mbt17runtime__policies30is__substantive__channel__edit as isSubstantiveChannelEdit, _M0FP37xmatrix8hub__mbt17runtime__policies40select__lightweight__text__task__options as selectLightweightTextTaskOptions, _M0FP37xmatrix8hub__mbt17runtime__policies26is__connector__secret__key as isConnectorSecretKey, _M0FP37xmatrix8hub__mbt17runtime__policies34find__forbidden__object__key__json as findForbiddenObjectKeyJson, _M0FP37xmatrix8hub__mbt17runtime__policies28has__secret__key__name__json as hasSecretKeyNameJson, _M0FP37xmatrix8hub__mbt17runtime__policies31scrub__connector__secrets__json as scrubConnectorSecretsJson, _M0FP37xmatrix8hub__mbt17runtime__policies30describe__resource__diff__json as describeResourceDiffJson, _M0FP37xmatrix8hub__mbt17runtime__policies30build__approval__preview__json as buildApprovalPreviewJson, _M0FP37xmatrix8hub__mbt17runtime__policies24earliest__iso__timestamp as earliestIsoTimestamp, _M0FP37xmatrix8hub__mbt17runtime__policies30compute__live__overlay__fields as computeLiveOverlayFields, _M0FP37xmatrix8hub__mbt17runtime__policies33compute__serialize__agent__fields as computeSerializeAgentFields, _M0FP37xmatrix8hub__mbt17runtime__policies47sanitize__run__launch__context__watermark__json as sanitizeRunLaunchContextWatermarkJson, _M0FP37xmatrix8hub__mbt17runtime__policies53parse__agent__instance__hibernation__attachment__json as parseAgentInstanceHibernationAttachmentJson, _M0FP37xmatrix8hub__mbt17runtime__policies37build__admin__user__deletion__preview as buildAdminUserDeletionPreview, _M0FP37xmatrix8hub__mbt17runtime__policies39admin__user__deletion__blocker__failure as adminUserDeletionBlockerFailure }
//# sourceMappingURL=runtime_policies.js.map
