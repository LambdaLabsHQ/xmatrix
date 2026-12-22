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
function _M0TP37xmatrix7db__mbt22page__message__control18MutateRouteTargets(param0, param1) {
  this.publish_run = param0;
  this.publish_instance = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control17IdleSleepDecision(param0, param1) {
  this.action = param0;
  this.sleeps = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(param0, param1, param2, param3) {
  this.ok = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control25PresentationReconcilePlan(param0) {
  this.action = param0;
}
function _M0TP37xmatrix7db__mbt22page__message__control20RebornTargetDecision(param0, param1, param2, param3) {
  this.ok = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control17PromotePolicyPlan(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.kind = param1;
  this.assemble_blocks = param2;
  this.include_co_authors = param3;
  this.error_code = param4;
  this.error_status = param5;
}
function _M0TP37xmatrix7db__mbt22page__message__control15PagePublishPlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.ok = param0;
  this.next_published = param1;
  this.next_public_history = param2;
  this.write_slug = param3;
  this.lock_initial_slug = param4;
  this.error_code = param5;
  this.error_status = param6;
  this.error_message = param7;
}
function _M0TP37xmatrix7db__mbt22page__message__control24PageLinksQueryValidation(param0, param1, param2, param3) {
  this.ok = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control25LockedPatchCandidateCheck(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.needs_clear_proof = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt22page__message__control23AcknowledgeSequencePlan(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.sequence = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt22page__message__control19CommitFenceDecision(param0) {
  this.action = param0;
}
function _M0TP37xmatrix7db__mbt22page__message__control21RecoverIntentDecision(param0) {
  this.action = param0;
}
function _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(param0, param1, param2, param3) {
  this.ok = param0;
  this.has_cursor = param1;
  this.ordinal = param2;
  this.instance_id = param3;
}
function _M0DTPC16option6OptionGdE4None() {}
_M0DTPC16option6OptionGdE4None.prototype.$tag = 0;
var _M0DTPC16option6OptionGdE4None__ = new _M0DTPC16option6OptionGdE4None();
function _M0DTPC16option6OptionGdE4Some(param0) {
  this._0 = param0;
}
_M0DTPC16option6OptionGdE4Some.prototype.$tag = 1;
function _M0TP37xmatrix7db__mbt22page__message__control19ConnectInstancePlan(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.advance_run = param1;
  this.advance_launch = param2;
  this.error_code = param3;
  this.error_status = param4;
  this.error_message = param5;
}
function _M0TP37xmatrix7db__mbt22page__message__control18HumanReadActorPlan(param0, param1, param2, param3) {
  this.ok = param0;
  this.label = param1;
  this.error_code = param2;
  this.error_status = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control22PageDocumentValidation(param0, param1, param2, param3) {
  this.ok = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control20PageUpdateValidation(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.reposition = param1;
  this.effective_access_mode = param2;
  this.error_code = param3;
  this.error_status = param4;
  this.error_message = param5;
}
function _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.ok = param0;
  this.text = param1;
  this.has_result = param2;
  this.result_kind = param3;
  this.result_text = param4;
  this.error_code = param5;
  this.error_status = param6;
  this.error_message = param7;
}
function _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.is_remove = param1;
  this.existing_index = param2;
  this.collection_json = param3;
  this.error_code = param4;
  this.error_status = param5;
  this.error_message = param6;
}
function _M0TP37xmatrix7db__mbt22page__message__control22AttachmentMutationPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.is_remove = param1;
  this.collection_json = param2;
  this.upserts_json = param3;
  this.error_code = param4;
  this.error_status = param5;
  this.error_message = param6;
}
function _M0TP37xmatrix7db__mbt22page__message__control27QuestionnaireSettleDecision(param0) {
  this.action = param0;
}
function _M0TP37xmatrix7db__mbt22page__message__control29AttachmentAuthorityValidation(param0, param1, param2, param3, param4, param5) {
  this.ok = param0;
  this.encoded_bytes = param1;
  this.version = param2;
  this.error_code = param3;
  this.error_status = param4;
  this.error_message = param5;
}
function _M0TP37xmatrix7db__mbt22page__message__control26SearchCandidatesValidation(param0, param1, param2, param3) {
  this.ok = param0;
  this.error_code = param1;
  this.error_status = param2;
  this.error_message = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control15NornRetrySource(param0, param1, param2) {
  this.matched = param0;
  this.request_ref = param1;
  this.epoch = param2;
}
function _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(param0, param1, param2) {
  this.ok = param0;
  this.error_code = param1;
  this.error_status = param2;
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
function _M0TPB3MapGssE(param0, param1, param2, param3, param4, param5, param6) {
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
function _M0TPB5EntryGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(param0, param1, param2, param3, param4, param5) {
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
function _M0TPB12MutArrayViewGUsiEE(param0, param1, param2) {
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
function _M0TP37xmatrix7db__mbt22page__message__control22InstanceTransitionPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.action = param1;
  this.live_run = param2;
  this.expire_trace = param3;
  this.error_code = param4;
  this.error_status = param5;
  this.error_message = param6;
}
function _M0TP37xmatrix7db__mbt22page__message__control21AgentLaunchUpdatePlan(param0, param1, param2, param3, param4, param5) {
  this.action = param0;
  this.fail_run = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
  this.reason = param5;
}
function _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt22page__message__control21ConversationPagesPlan(param0, param1) {
  this.page_ids = param0;
  this.read_only_page_ids = param1;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control22OpenBundlePrefetchPlan(param0, param1) {
  this.use_prefetched = param0;
  this.kept_indices = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control19PageAccessQueryPlan(param0, param1) {
  this.use_write_tx = param0;
  this.required_permission = param1;
}
function _M0TPB5ArrayGUbdRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUsRPC14json4JsonEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control14CommitEditPlan(param0, param1, param2, param3, param4, param5, param6) {
  this.ok = param0;
  this.conversation_ids = param1;
  this.blocks = param2;
  this.is_suggestion = param3;
  this.error_code = param4;
  this.error_status = param5;
  this.error_message = param6;
}
function _M0TP37xmatrix7db__mbt22page__message__control21CommitStorageModePlan(param0, param1, param2, param3) {
  this.target_storage_mode = param0;
  this.action = param1;
  this.fallback_reason = param2;
  this.mirror_body = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control22PageRevisionValidation(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.revision = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGUdRPB3MapGsRPC14json4JsonEEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGUdsEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control19PullRequestPagePlan(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.page_exists = param0;
  this.needs_body = param1;
  this.is_blocks = param2;
  this.restricted = param3;
  this.published = param4;
  this.public_id = param5;
  this.public_slug = param6;
  this.stored_title = param7;
}
function _M0TP37xmatrix7db__mbt22page__message__control22SharedReadAudiencePlan(param0, param1, param2) {
  this.audience = param0;
  this.shared_through_page_id = param1;
  this.visible_page_ids = param2;
}
function _M0TP37xmatrix7db__mbt22page__message__control23ResolvePublicIdDecision(param0, param1, param2, param3) {
  this.ok = param0;
  this.audience = param1;
  this.published = param2;
  this.public_slug = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control25GuestEmailBatchValidation(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.emails = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt22page__message__control25LinkReferenceFilterResult(param0, param1) {
  this.direct_page_ids = param0;
  this.short_page_ids = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control22CommentUpdateGuardPlan(param0, param1) {
  this.needs_edit = param0;
  this.include_agent_reader = param1;
}
function _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt22page__message__control19PatchBatchOrderPlan(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.lock_order_indices = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TPB5ArrayGUsiEE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control20ReactionMutationPlan(param0, param1, param2, param3) {
  this.added = param0;
  this.identity_id = param1;
  this.collection_json = param2;
  this.result_json = param3;
}
function _M0TP37xmatrix7db__mbt22page__message__control16SenderRepairPlan(param0, param1, param2, param3, param4) {
  this.ok = param0;
  this.sorted_indices = param1;
  this.error_code = param2;
  this.error_status = param3;
  this.error_message = param4;
}
function _M0TP37xmatrix7db__mbt22page__message__control23MessageHistoryQueryPlan(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.ok = param0;
  this.order = param1;
  this.limit = param2;
  this.forward = param3;
  this.direction = param4;
  this.expand_fold_cap = param5;
  this.use_single_query_fold_expand = param6;
  this.cursor_kind = param7;
  this.query_name = param8;
  this.error_code = param9;
  this.error_status = param10;
  this.error_message = param11;
}
function _M0TP37xmatrix7db__mbt22page__message__control19AllowedModelsResult(param0, param1) {
  this.disallowed = param0;
  this.models = param1;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix7db__mbt22page__message__control18RoutableLaunchPlan(param0, param1) {
  this.routable = param0;
  this.workspace_references = param1;
}
function _M0TP37xmatrix7db__mbt22page__message__control25ReconnectingPartitionPlan(param0, param1) {
  this.filter_to_ready = param0;
  this.offline_only = param1;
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
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0MPB4Iter4nextN6constrS368GUsiEE = 0;
var _M0MPB4Iter4nextN6constrS369GUsiEE = 0;
var _M0MPB4Iter4IterN6constrS394GUsiEE = 0;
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
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2128 = { _0: 0, _1: "" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2129 = { _0: 1, _1: "5" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2130 = { _0: 1, _1: "25" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2131 = { _0: 1, _1: "125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2132 = { _0: 2, _1: "625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2133 = { _0: 2, _1: "3125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2134 = { _0: 2, _1: "15625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2135 = { _0: 3, _1: "78125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2136 = { _0: 3, _1: "390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2137 = { _0: 3, _1: "1953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2138 = { _0: 4, _1: "9765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2139 = { _0: 4, _1: "48828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2140 = { _0: 4, _1: "244140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2141 = { _0: 4, _1: "1220703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2142 = { _0: 5, _1: "6103515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2143 = { _0: 5, _1: "30517578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2144 = { _0: 5, _1: "152587890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2145 = { _0: 6, _1: "762939453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2146 = { _0: 6, _1: "3814697265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2147 = { _0: 6, _1: "19073486328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2148 = { _0: 7, _1: "95367431640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2149 = { _0: 7, _1: "476837158203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2150 = { _0: 7, _1: "2384185791015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2151 = { _0: 7, _1: "11920928955078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2152 = { _0: 8, _1: "59604644775390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2153 = { _0: 8, _1: "298023223876953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2154 = { _0: 8, _1: "1490116119384765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2155 = { _0: 9, _1: "7450580596923828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2156 = { _0: 9, _1: "37252902984619140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2157 = { _0: 9, _1: "186264514923095703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2158 = { _0: 10, _1: "931322574615478515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2159 = { _0: 10, _1: "4656612873077392578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2160 = { _0: 10, _1: "23283064365386962890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2161 = { _0: 10, _1: "116415321826934814453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2162 = { _0: 11, _1: "582076609134674072265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2163 = { _0: 11, _1: "2910383045673370361328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2164 = { _0: 11, _1: "14551915228366851806640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2165 = { _0: 12, _1: "72759576141834259033203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2166 = { _0: 12, _1: "363797880709171295166015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2167 = { _0: 12, _1: "1818989403545856475830078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2168 = { _0: 13, _1: "9094947017729282379150390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2169 = { _0: 13, _1: "45474735088646411895751953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2170 = { _0: 13, _1: "227373675443232059478759765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2171 = { _0: 13, _1: "1136868377216160297393798828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2172 = { _0: 14, _1: "5684341886080801486968994140625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2173 = { _0: 14, _1: "28421709430404007434844970703125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2174 = { _0: 14, _1: "142108547152020037174224853515625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2175 = { _0: 15, _1: "710542735760100185871124267578125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2176 = { _0: 15, _1: "3552713678800500929355621337890625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2177 = { _0: 15, _1: "17763568394002504646778106689453125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2178 = { _0: 16, _1: "88817841970012523233890533447265625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2179 = { _0: 16, _1: "444089209850062616169452667236328125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2180 = { _0: 16, _1: "2220446049250313080847263336181640625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2181 = { _0: 16, _1: "11102230246251565404236316680908203125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2182 = { _0: 17, _1: "55511151231257827021181583404541015625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2183 = { _0: 17, _1: "277555756156289135105907917022705078125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2184 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2185 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2186 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2187 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2188 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2128, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2129, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2130, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2131, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2132, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2133, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2134, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2135, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2136, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2137, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2138, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2139, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2140, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2141, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2142, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2143, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2144, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2145, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2146, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2147, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2148, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2149, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2150, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2151, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2152, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2153, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2154, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2155, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2156, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2157, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2158, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2159, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2160, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2161, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2162, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2163, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2164, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2165, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2166, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2167, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2168, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2169, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2170, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2171, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2172, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2173, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2174, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2175, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2176, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2177, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2178, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2179, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2180, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2181, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2182, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2183, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2184, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2185, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2186, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2187, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2188];
var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC28internal7strconv12checked__mulN6constrS2354 = 0n;
var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+12, 1e+13, 1e+14, 1e+15, 1e+16, 1e+17, 1e+18, 1e+19, 1e+20, 1e+21, 1e+22, 0, 0, 0, 0, 0, 0, 0, 0, 0];
var _M0FPC14json12checked__mulN6constrS2653 = 0n;
var _M0FP37xmatrix7db__mbt22page__message__control31resolve__mutate__route__targetsN6recordS3251 = new _M0TP37xmatrix7db__mbt22page__message__control18MutateRouteTargets(false, false);
var _M0FP37xmatrix7db__mbt22page__message__control33evaluate__idle__sleep__transitionN6recordS3255 = new _M0TP37xmatrix7db__mbt22page__message__control17IdleSleepDecision("keep_existing", true);
var _M0FP37xmatrix7db__mbt22page__message__control33evaluate__idle__sleep__transitionN6recordS3256 = new _M0TP37xmatrix7db__mbt22page__message__control17IdleSleepDecision("noop_null", false);
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3287 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3288 = "at is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6recordS3289 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3287, 400, _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3288);
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3290 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3291 = "status is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6recordS3292 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3290, 400, _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3291);
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3293 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3294 = "An ordered presentation needs expectedVersion, runId and presenceSequence together";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6recordS3295 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3293, 400, _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6constrS3294);
var _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3304 = new _M0TP37xmatrix7db__mbt22page__message__control25PresentationReconcilePlan("keep");
var _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3305 = new _M0TP37xmatrix7db__mbt22page__message__control25PresentationReconcilePlan("noop");
var _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3306 = new _M0TP37xmatrix7db__mbt22page__message__control25PresentationReconcilePlan("retry");
var _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3307 = new _M0TP37xmatrix7db__mbt22page__message__control25PresentationReconcilePlan("throw");
var _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3311 = "conflict";
var _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3312 = "Agent Instance already has a delete fence";
var _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6recordS3313 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3311, 409, _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3312);
var _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3314 = "idempotent";
var _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3315 = "conflict";
var _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3316 = "Agent Instance was already handed off";
var _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6recordS3317 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3315, 409, _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3316);
var _M0FP37xmatrix7db__mbt22page__message__control27plan__agent__launch__updateN6constrS3487 = "launch_transition_conflict";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3501 = "channel_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3502 = "Channel not found";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3503 = new _M0TP37xmatrix7db__mbt22page__message__control20RebornTargetDecision(false, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3501, 404, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3502);
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3504 = "ambiguous_agent_name";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3505 = "Select an Agent by owner and machine to identify this Instance";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3506 = new _M0TP37xmatrix7db__mbt22page__message__control20RebornTargetDecision(false, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3504, 409, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3505);
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3507 = "instance_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3508 = "Agent Instance not found in channel";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3509 = new _M0TP37xmatrix7db__mbt22page__message__control20RebornTargetDecision(false, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3507, 404, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3508);
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3510 = "instance_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3511 = "Agent Instance was deleted or is being deleted";
var _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3512 = new _M0TP37xmatrix7db__mbt22page__message__control20RebornTargetDecision(false, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3510, 404, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6constrS3511);
var _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6constrS3986 = "page_suggest_only";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6recordS3987 = new _M0TP37xmatrix7db__mbt22page__message__control17PromotePolicyPlan(false, "", false, false, _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6constrS3986, 403);
var _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6constrS3988 = "page_revision_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6recordS3989 = new _M0TP37xmatrix7db__mbt22page__message__control17PromotePolicyPlan(false, "", false, false, _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6constrS3988, 404);
var _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4051 = "page_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4052 = "page_not_publishable";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4053 = "Only a page every member may read can be public; it or a page above it is restricted";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6recordS4054 = new _M0TP37xmatrix7db__mbt22page__message__control15PagePublishPlan(false, false, false, false, false, _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4052, 409, _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4053);
var _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4055 = "page_history_requires_publication";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4056 = "Publish the page before making its version history public";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6recordS4057 = new _M0TP37xmatrix7db__mbt22page__message__control15PagePublishPlan(false, false, false, false, false, _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4055, 409, _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4056);
var _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__queryN6constrS4569 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__queryN6constrS4570 = "name exactly one of pageId or conversationId";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__queryN6recordS4571 = new _M0TP37xmatrix7db__mbt22page__message__control24PageLinksQueryValidation(false, _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__queryN6constrS4569, 400, _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__queryN6constrS4570);
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4732 = "message_version_conflict";
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4733 = "Message version changed";
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6recordS4734 = new _M0TP37xmatrix7db__mbt22page__message__control25LockedPatchCandidateCheck(false, false, _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4732, 409, _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4733);
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4735 = "message_not_editable";
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4736 = "Message cannot be edited";
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6recordS4737 = new _M0TP37xmatrix7db__mbt22page__message__control25LockedPatchCandidateCheck(false, false, _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4735, 409, _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4736);
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4738 = "message_not_editable";
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4739 = "Block is not in a cleared state";
var _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6recordS4740 = new _M0TP37xmatrix7db__mbt22page__message__control25LockedPatchCandidateCheck(false, false, _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4738, 409, _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6constrS4739);
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4962 = "message_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4963 = "Acknowledged message does not exist in this channel";
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6recordS4964 = new _M0TP37xmatrix7db__mbt22page__message__control23AcknowledgeSequencePlan(false, 0, _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4962, 404, _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4963);
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4965 = "invalid_command";
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4966 = "sequence does not match messageId";
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6recordS4967 = new _M0TP37xmatrix7db__mbt22page__message__control23AcknowledgeSequencePlan(false, 0, _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4965, 400, _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4966);
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4968 = "ack_ahead_of_commit";
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4969 = "Cursor cannot exceed committed sequence";
var _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6recordS4970 = new _M0TP37xmatrix7db__mbt22page__message__control23AcknowledgeSequencePlan(false, 0, _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4968, 409, _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6constrS4969);
var _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fenceN6recordS5216 = new _M0TP37xmatrix7db__mbt22page__message__control19CommitFenceDecision("changed");
var _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fenceN6recordS5217 = new _M0TP37xmatrix7db__mbt22page__message__control19CommitFenceDecision("reused");
var _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fenceN6recordS5218 = new _M0TP37xmatrix7db__mbt22page__message__control19CommitFenceDecision("commit");
var _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5226 = new _M0TP37xmatrix7db__mbt22page__message__control21RecoverIntentDecision("idempotency_mismatch");
var _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5227 = new _M0TP37xmatrix7db__mbt22page__message__control21RecoverIntentDecision("aborted");
var _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5228 = new _M0TP37xmatrix7db__mbt22page__message__control21RecoverIntentDecision("unavailable");
var _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5229 = new _M0TP37xmatrix7db__mbt22page__message__control21RecoverIntentDecision("ok");
var _M0FP37xmatrix7db__mbt22page__message__control34resolve__harness__update__platformN6constrS5282 = "windows";
var _M0FP37xmatrix7db__mbt22page__message__control34resolve__harness__update__platformN6constrS5283 = "unix";
var _M0FPC28internal7strconv17parse__scientificN8exp__numS2226 = 0n;
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3167 = new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(true, false, 0, "");
var _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3168 = new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(false, false, 0, "");
var _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3169 = new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(false, false, 0, "");
var _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3170 = new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(false, false, 0, "");
var _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3171 = new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(false, false, 0, "");
var _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3172 = new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(false, false, 0, "");
var _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3173 = new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(false, false, 0, "");
var _M0FP37xmatrix7db__mbt22page__message__control30classify__stop__receipt__phaseN6constrS3229 = new _M0DTPC16option6OptionGdE4Some(1);
var _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3263 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3264 = "Invalid rejection command prefix";
var _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6recordS3265 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3263, 400, _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3264);
var _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3266 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3267 = "Invalid rejection count";
var _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6recordS3268 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3266, 400, _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6constrS3267);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3278 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3279 = "Invalid rejection code";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6recordS3280 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3278, 400, _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3279);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3281 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3282 = "Invalid source mention";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6recordS3283 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3281, 400, _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6constrS3282);
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3347 = "conflict";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3348 = "Instance Channel changed before connection claim";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6recordS3349 = new _M0TP37xmatrix7db__mbt22page__message__control19ConnectInstancePlan(false, false, false, _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3347, 409, _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3348);
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3350 = "agent_run_not_live";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3351 = "A terminal Run cannot connect an Instance";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6recordS3352 = new _M0TP37xmatrix7db__mbt22page__message__control19ConnectInstancePlan(false, false, false, _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3350, 409, _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3351);
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3353 = "agent_instance_not_live";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3354 = "Instance state cannot connect";
var _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6recordS3355 = new _M0TP37xmatrix7db__mbt22page__message__control19ConnectInstancePlan(false, false, false, _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3353, 409, _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6constrS3354);
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3362 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3363 = "Select exactly one Channel or Run";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6recordS3364 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3362, 400, _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3363);
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3365 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3366 = "Diagnostic message limit must be between 1 and 100";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6recordS3367 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3365, 400, _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3366);
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3368 = "invalid_runtime_request";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3369 = "Diagnostic source message count is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6recordS3370 = new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3368, 400, _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6constrS3369);
var _M0FP37xmatrix7db__mbt22page__message__control42check__predecessor__terminal__and__handoffN6constrS3748 = new _M0DTPC16option6OptionGdE4Some(1);
var _M0FP37xmatrix7db__mbt22page__message__control42check__predecessor__terminal__and__handoffN6constrS3749 = new _M0DTPC16option6OptionGdE4Some(1);
var _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6constrS3830 = "space_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6recordS3831 = new _M0TP37xmatrix7db__mbt22page__message__control18HumanReadActorPlan(false, "", _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6constrS3830, 404);
var _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6constrS3832 = "channel_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6recordS3833 = new _M0TP37xmatrix7db__mbt22page__message__control18HumanReadActorPlan(false, "", _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6constrS3832, 404);
var _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3915 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3916 = "accessMode is open or restricted";
var _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6recordS3917 = new _M0TP37xmatrix7db__mbt22page__message__control22PageDocumentValidation(false, _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3915, 400, _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3916);
var _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3918 = "page_root_admin_only";
var _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3919 = "Only Space owners and admins add top-level pages";
var _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6recordS3920 = new _M0TP37xmatrix7db__mbt22page__message__control22PageDocumentValidation(false, _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3918, 403, _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6constrS3919);
var _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3932 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3933 = "too many conversations";
var _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3934 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3935 = "baseRevision is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3936 = "page_revision_conflict";
var _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3937 = "The page changed since you read it; merge your edit into the current revision and retry";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4021 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4022 = "a page is placed before or after one sibling";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6recordS4023 = new _M0TP37xmatrix7db__mbt22page__message__control20PageUpdateValidation(false, false, "", _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4021, 400, _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4022);
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4024 = "page_root_admin_only";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4025 = "Only Space owners and admins move top-level pages";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6recordS4026 = new _M0TP37xmatrix7db__mbt22page__message__control20PageUpdateValidation(false, true, "", _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4024, 403, _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4025);
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4027 = "page_access_admin_only";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4028 = "Only Space owners and admins change page access";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4029 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4030 = "accessMode is open or restricted";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4031 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4032 = "too many subjects";
var _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6constrS4044 = "page_move_cycle";
var _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6constrS4045 = "A page cannot move under its own descendant";
var _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6recordS4046 = new _M0TP37xmatrix7db__mbt22page__message__control22PageDocumentValidation(false, _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6constrS4044, 409, _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6constrS4045);
var _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6constrS4047 = "page_tree_too_deep";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4086 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4087 = "summary must be 1 to 240 characters";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6recordS4088 = new _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(false, "", false, "", "", _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4086, 400, _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4087);
var _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4089 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4090 = "baseRevision is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6recordS4091 = new _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(false, "", false, "", "", _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4089, 400, _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6constrS4090);
var _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4095 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4096 = "summary is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6recordS4097 = new _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(false, "", false, "", "", _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4095, 400, _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4096);
var _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4098 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4099 = "result is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6recordS4100 = new _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(false, "", false, "", "", _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4098, 400, _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6constrS4099);
var _M0FP37xmatrix7db__mbt22page__message__control33validate__human__revision__actionN6constrS4123 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control30validate__guest__emails__batchN6constrS4523 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control30validate__guest__emails__batchN6constrS4524 = "invalid_guest_email";
var _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4713 = "invalid_command";
var _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4714 = "Document patch requires at least one operation";
var _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4715 = "invalid_command";
var _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4716 = "Document patch operations must target distinct messages";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4807 = "forbidden";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4808 = "Annotation belongs to another namespace";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4809 = "revision_conflict";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4810 = "Document comment changed. Refresh and retry.";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4811 = "forbidden";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4812 = "Cannot delete this document comment";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4813 = "forbidden";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4814 = "Annotation actor is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4815 = "forbidden";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4816 = "Annotation namespace is reserved";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4817 = "annotation_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4818 = "Annotation not found";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6recordS4819 = new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(false, true, -1, "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4817, 404, _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4818);
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4842 = "message_attachment_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4843 = "Attachment not found";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6recordS4844 = new _M0TP37xmatrix7db__mbt22page__message__control22AttachmentMutationPlan(false, true, "[]", "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4842, 404, _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4843);
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4845 = "attachment_authority_invalid";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4846 = "Verified attachment receipts are required";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6recordS4847 = new _M0TP37xmatrix7db__mbt22page__message__control22AttachmentMutationPlan(false, false, "[]", "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4845, 400, _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4846);
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4848 = "message_attachment_conflict";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4849 = "Attachment is already bound";
var _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6recordS4850 = new _M0TP37xmatrix7db__mbt22page__message__control22AttachmentMutationPlan(false, false, "[]", "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4848, 409, _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6constrS4849);
var _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4902 = new _M0TP37xmatrix7db__mbt22page__message__control27QuestionnaireSettleDecision("null");
var _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4903 = new _M0TP37xmatrix7db__mbt22page__message__control27QuestionnaireSettleDecision("null");
var _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4904 = new _M0TP37xmatrix7db__mbt22page__message__control27QuestionnaireSettleDecision("settled");
var _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4905 = new _M0TP37xmatrix7db__mbt22page__message__control27QuestionnaireSettleDecision("null");
var _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4906 = new _M0TP37xmatrix7db__mbt22page__message__control27QuestionnaireSettleDecision("apply");
var _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4915 = "invalid_command";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4916 = "Sender repair is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4917 = "invalid_command";
var _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4918 = "Repair message ids must be unique";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5005 = "message_attachment_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5006 = "Message attachment is not available";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6recordS5007 = new _M0TP37xmatrix7db__mbt22page__message__control29AttachmentAuthorityValidation(false, 0, 0, _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5005, 404, _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5006);
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5008 = "message_attachment_not_found";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5009 = "Message attachment is not available";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6recordS5010 = new _M0TP37xmatrix7db__mbt22page__message__control29AttachmentAuthorityValidation(false, 0, 0, _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5008, 404, _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5009);
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5011 = "postgres_fact_invalid";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5012 = "Message attachment authority is corrupt";
var _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6recordS5013 = new _M0TP37xmatrix7db__mbt22page__message__control29AttachmentAuthorityValidation(false, 0, 0, _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5011, 500, _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6constrS5012);
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5044 = "invalid_principal";
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5045 = "principal is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6recordS5046 = new _M0TP37xmatrix7db__mbt22page__message__control26SearchCandidatesValidation(false, _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5044, 400, _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5045);
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5047 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5048 = "Search candidate limit is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6recordS5049 = new _M0TP37xmatrix7db__mbt22page__message__control26SearchCandidatesValidation(false, _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5047, 400, _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5048);
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5050 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5051 = "Search author is invalid";
var _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6recordS5052 = new _M0TP37xmatrix7db__mbt22page__message__control26SearchCandidatesValidation(false, _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5050, 400, _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6constrS5051);
var _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN6constrS5059 = "invalid_request";
var _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5123 = new _M0TP37xmatrix7db__mbt22page__message__control15NornRetrySource(false, "", 0);
var _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5124 = new _M0TP37xmatrix7db__mbt22page__message__control15NornRetrySource(false, "", 0);
var _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5125 = new _M0TP37xmatrix7db__mbt22page__message__control15NornRetrySource(false, "", 0);
var _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5126 = new _M0TP37xmatrix7db__mbt22page__message__control15NornRetrySource(false, "", 0);
var _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5127 = new _M0TP37xmatrix7db__mbt22page__message__control15NornRetrySource(false, "", 0);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5163 = "registration_harness_refused";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5164 = new _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5163, 409);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5165 = "invalid_registration_launch";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5166 = new _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5165, 400);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5167 = "invalid_registration_launch";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5168 = new _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5167, 400);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5169 = "invalid_registration_launch";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5170 = new _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5169, 400);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5171 = "invalid_registration_launch";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5172 = new _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5171, 400);
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5173 = "invalid_registration_launch";
var _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5174 = new _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(false, _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6constrS5173, 400);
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
function _M0MPB18UninitializedArray12unsafe__blitGUsiEE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGsEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGUsiEE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGUsiEE(dst, dst_offset, src, src_offset, blit_len);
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
function _M0MPB18UninitializedArray23make__and__blit_2einnerGUsiEE(src, allocate_len, len, src_offset, dst_offset) {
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
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGUsiEE(src, allocate_len, src_offset, dst_offset, len);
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
function _M0IP016_24default__implPB4Show6outputGsE(self, logger) {
  logger.method_table.method_0(logger.self, self);
}
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGdE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC16double6DoublePB4Show10to__string(self));
}
function _M0MPB4Iter4nextGUsiEE(self) {
  const _func = self.f;
  const result = _func();
  const _bind = self.size_hint;
  if (result === undefined) {
    self.size_hint = _M0MPB4Iter4nextN6constrS369GUsiEE;
  } else {
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _n = _Some;
      self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS368GUsiEE;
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
    size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS394GUsiEE;
  }
  return new _M0TPB4IterGUsiEE(f, size_hint$2);
}
function _M0MPC15array10FixedArray5makeiGiE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
}
function _M0MPC15array10FixedArray5makeiGsE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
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
function _M0MPC15array5Array8capacityGUsiEE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGUsiEE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGUsiEE(old_buf, new_capacity, copy_len, 0, 0);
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
function _M0MPC15array5Array7reallocGUsiEE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGUsiEE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGUsiEE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGUsiEE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGUsiEE(self, self.len + 1 | 0);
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
function _M0FPB8new__mapGssE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGssE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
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
        _M0MPB3Map4growGssE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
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
        const entry = new _M0TPB5EntryGsRPB3MapGsRPC14json4JsonEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGssE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGssE(self, key, value) {
  _M0MPB3Map15set__with__hashGssE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGsEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGsEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB5ArrayGRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(self, key, value) {
  _M0MPB3Map15set__with__hashGsRPB3MapGsRPC14json4JsonEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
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
function _M0MPB3Map8containsGsRPB3MapGsRPC14json4JsonEE(self, key) {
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
function _M0MPC15array12MutArrayView4swapGUsiEE(arr, i, j) {
  const temp = arr.buf[arr.start + i | 0];
  arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
  arr.buf[arr.start + j | 0] = temp;
}
function _M0MPC15array12MutArrayView5sliceGUsiEE(arr, start, end) {
  const _bind = arr.end - arr.start | 0;
  if (start < 0 || (start > end || end > _bind)) {
    $panic();
  }
  return new _M0TPB12MutArrayViewGUsiEE(arr.buf, start + arr.start | 0, end + arr.start | 0);
}
function _M0MPC15array12MutArrayView14rev__in__placeGUsiEE(arr) {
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
function _M0FPB23fixed__bubble__sort__byGUsiEE(arr, cmp) {
  const _bind = arr.end - arr.start | 0;
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      let _tmp$2 = i;
      while (true) {
        const j = _tmp$2;
        if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
          _M0MPC15array12MutArrayView4swapGUsiEE(arr, j, j - 1 | 0);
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
function _M0FPB24fixed__choose__pivot__byN7sort__2S1584GUsiEE(_env, a, b) {
  const swaps = _env._2;
  const cmp = _env._1;
  const arr = _env._0;
  if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
    _M0MPC15array12MutArrayView4swapGUsiEE(arr, a, b);
    swaps.val = swaps.val + 1 | 0;
    return;
  } else {
    return;
  }
}
function _M0FPB24fixed__choose__pivot__byN7sort__3S1585GUsiEE(_env, a, b, c) {
  _M0FPB24fixed__choose__pivot__byN7sort__2S1584GUsiEE(_env, a, b);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1584GUsiEE(_env, b, c);
  _M0FPB24fixed__choose__pivot__byN7sort__2S1584GUsiEE(_env, a, b);
}
function _M0FPB24fixed__choose__pivot__byGUsiEE(arr, cmp) {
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
      _M0FPB24fixed__choose__pivot__byN7sort__3S1585GUsiEE(_env, a - 1 | 0, a, a + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1585GUsiEE(_env, b - 1 | 0, b, b + 1 | 0);
      _M0FPB24fixed__choose__pivot__byN7sort__3S1585GUsiEE(_env, c - 1 | 0, c, c + 1 | 0);
    }
    _M0FPB24fixed__choose__pivot__byN7sort__3S1585GUsiEE(_env, a, b, c);
  }
  if (swaps.val === 12) {
    _M0MPC15array12MutArrayView14rev__in__placeGUsiEE(arr);
    return { _0: (len - b | 0) - 1 | 0, _1: true };
  } else {
    return { _0: b, _1: swaps.val === 0 };
  }
}
function _M0FPB21fixed__sift__down__byGUsiEE(arr, index, cmp) {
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
      _M0MPC15array12MutArrayView4swapGUsiEE(arr, index$2, child$2);
      _tmp = child$2;
      _tmp$2 = (Math.imul(child$2, 2) | 0) + 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB21fixed__heap__sort__byGUsiEE(arr, cmp) {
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
      _M0FPB21fixed__sift__down__byGUsiEE(arr, i, cmp);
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
      _M0MPC15array12MutArrayView4swapGUsiEE(arr, 0, i);
      _M0FPB21fixed__sift__down__byGUsiEE(_M0MPC15array12MutArrayView5sliceGUsiEE(arr, 0, i), 0, cmp);
      _tmp$3 = i - 1 | 0;
      _tmp$4 = i > 1;
      continue;
    } else {
      return;
    }
  }
}
function _M0FPB20fixed__partition__byGUsiEE(arr, cmp, pivot_index) {
  _M0MPC15array12MutArrayView4swapGUsiEE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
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
          _M0MPC15array12MutArrayView4swapGUsiEE(arr, i, j);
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
      _M0MPC15array12MutArrayView4swapGUsiEE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
      return { _0: i, _1: partitioned };
    }
  }
}
function _M0FPB28fixed__try__bubble__sort__byGUsiEE(arr, cmp) {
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
          _M0MPC15array12MutArrayView4swapGUsiEE(arr, j, j - 1 | 0);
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
function _M0FPB22fixed__quick__sort__byGUsiEE(arr, cmp, pred, limit) {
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
        _M0FPB23fixed__bubble__sort__byGUsiEE(arr$2, cmp);
      }
      return undefined;
    }
    if (limit$2 === 0) {
      _M0FPB21fixed__heap__sort__byGUsiEE(arr$2, cmp);
      return undefined;
    }
    const _bind = _M0FPB24fixed__choose__pivot__byGUsiEE(arr$2, cmp);
    const _pivot_index = _bind._0;
    const _likely_sorted = _bind._1;
    if (was_partitioned && (balanced && _likely_sorted)) {
      if (_M0FPB28fixed__try__bubble__sort__byGUsiEE(arr$2, cmp)) {
        return undefined;
      }
    }
    const _bind$2 = _M0FPB20fixed__partition__byGUsiEE(arr$2, cmp, _pivot_index);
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
        _tmp$2 = _M0MPC15array12MutArrayView5sliceGUsiEE(arr$2, i, len);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
    const left = _M0MPC15array12MutArrayView5sliceGUsiEE(arr$2, 0, _pivot);
    const right = _M0MPC15array12MutArrayView5sliceGUsiEE(arr$2, _pivot + 1 | 0, len);
    if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
      _M0FPB22fixed__quick__sort__byGUsiEE(left, cmp, pred$2, limit$3);
      _tmp = limit$3;
      _tmp$2 = right;
      _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    } else {
      _M0FPB22fixed__quick__sort__byGUsiEE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
      _tmp = limit$3;
      _tmp$2 = left;
      _tmp$4 = _partitioned;
      _tmp$5 = balanced$2;
      continue;
    }
  }
}
function _M0MPC15array12MutArrayView8sort__byGUsiEE(self, cmp) {
  _M0FPB22fixed__quick__sort__byGUsiEE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
}
function _M0MPC15array5Array8sort__byGUsiEE(self, cmp) {
  const _bind = self.len;
  _M0MPC15array12MutArrayView8sort__byGUsiEE(new _M0TPB12MutArrayViewGUsiEE(self.buf, 0, _bind), cmp);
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
        const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2226, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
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
    return _M0FPC28internal7strconv12checked__mulN6constrS2354;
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
    return _M0FPC14json12checked__mulN6constrS2653;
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
          _M0MPC15array5Array4pushGUsiEE(_vec, value$2);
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
    _M0MPC15array5Array4pushGUsiEE(vec, value);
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
        _M0MPC15array5Array4pushGUsiEE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
      } else {
        _M0MPC15array5Array4pushGUsiEE(cache, "\n");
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
            _M0MPC15array5Array4pushGUsiEE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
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
            _M0MPC15array5Array4pushGUsiEE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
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
function _M0FP37xmatrix7db__mbt22page__message__control10slice__str(s, start, end) {
  const len = s.length;
  const a = start < 0 ? 0 : start > len ? len : start;
  const b = end < a ? a : end > len ? len : end;
  return a === 0 && b === len ? s : s.substring(a, b);
}
function _M0FP37xmatrix7db__mbt22page__message__control16ascii__to__upper(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (c >= 97 && c <= 122) {
        _M0IPB13StringBuilderPB6Logger11write__char(buf, c - 32 | 0);
      } else {
        const _p = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix7db__mbt22page__message__control37is__presentation__quota__outage__code(code) {
  const u = _M0FP37xmatrix7db__mbt22page__message__control16ascii__to__upper(code);
  return u === "53300" || (u === "57P03" || u === "DATABASE_CIRCUIT_OPEN");
}
function _M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(v) {
  return v === v && (v >= -9007199254740991 && (v <= 9007199254740991 && _M0MPC16double6Double5floor(v) === v));
}
function _M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(raw) {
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
function _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursor(raw, is_string) {
  if (raw === undefined) {
    return _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3167;
  } else {
    const _Some = raw;
    const _s = _Some;
    if (!is_string || _s.length === 0) {
      return _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3168;
    }
    const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(_s);
    let arr;
    if (_bind === undefined) {
      return _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3169;
    } else {
      const _Some$2 = _bind;
      arr = _Some$2;
    }
    if (arr.len !== 2) {
      return _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3170;
    }
    if (0 >= arr.len) {
      $panic();
    }
    const _bind$2 = arr.buf[0];
    let ord;
    if (_bind$2.$tag === 3) {
      const _Number = _bind$2;
      ord = _Number._0;
    } else {
      return _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3171;
    }
    if (1 >= arr.len) {
      $panic();
    }
    const _bind$3 = arr.buf[1];
    let iid;
    if (_bind$3.$tag === 4) {
      const _String = _bind$3;
      iid = _String._0;
    } else {
      return _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3172;
    }
    if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(ord) || (ord < 1 || iid.length === 0)) {
      return _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursorN6recordS3173;
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control19RuntimeCursorResult(true, true, ord, iid);
  }
}
function _M0FP37xmatrix7db__mbt22page__message__control18is__nonneg__digits(s) {
  const len = s.length;
  if (len === 0) {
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
function _M0FP37xmatrix7db__mbt22page__message__control16parse__uint__str(s) {
  let acc = 0;
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      acc = acc * 10 + (((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) - 48 | 0) + 0);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return acc;
}
function _M0FP37xmatrix7db__mbt22page__message__control6j__num(m, key) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
    if (_bind === undefined) {
      break _L;
    } else {
      const _Some = _bind;
      const _x = _Some;
      switch (_x.$tag) {
        case 3: {
          const _Number = _x;
          const _n = _Number._0;
          return new _M0DTPC16option6OptionGdE4Some(_n);
        }
        case 4: {
          const _String = _x;
          const _s = _String._0;
          return _M0FP37xmatrix7db__mbt22page__message__control18is__nonneg__digits(_s) ? new _M0DTPC16option6OptionGdE4Some(_M0FP37xmatrix7db__mbt22page__message__control16parse__uint__str(_s)) : _M0DTPC16option6OptionGdE4None__;
        }
        default: {
          break _L;
        }
      }
    }
  }
  return _M0DTPC16option6OptionGdE4None__;
}
function _M0FP37xmatrix7db__mbt22page__message__control6j__obj(m, key) {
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
function _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(m, key, fallback) {
  _L: {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(m, key);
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
  return fallback;
}
function _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(raw) {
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
function _M0FP37xmatrix7db__mbt22page__message__control30classify__stop__receipt__phase(status, run_metadata_json) {
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(run_metadata_json);
  const _bind = [];
  const meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(meta, "daemonStopEvidence");
  if (_bind$2 === undefined) {
  } else {
    const _Some = _bind$2;
    const _ev = _Some;
    if (_M0IPC16option6OptionPB2Eq5equalGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_ev, "schemaVersion"), _M0FP37xmatrix7db__mbt22page__message__control30classify__stop__receipt__phaseN6constrS3229) && _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_ev, "kind", "") === "stop_succeeded") {
      return "confirmed";
    }
  }
  return status === "stopping" || (status === "starting" || status === "running") ? "accepted" : status === "failed" ? "failed" : "unconfirmed";
}
function _M0FP37xmatrix7db__mbt22page__message__control40is__typed__registration__rejection__code(code) {
  const len = code.length;
  if (len < 3 || len > 80) {
    return false;
  }
  const c0 = 0 >>> 0 < code.length ? code.charCodeAt(0) : $oob();
  if (c0 < 97 || c0 > 122) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < code.length ? code.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || (c >= 48 && c <= 57 || c === 95))) {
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
function _M0FP37xmatrix7db__mbt22page__message__control28is__diagnostic__opaque__code(code) {
  const len = code.length;
  if (len < 1 || len > 80) {
    return false;
  }
  const c0 = 0 >>> 0 < code.length ? code.charCodeAt(0) : $oob();
  if (c0 < 97 || c0 > 122) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < code.length ? code.charCodeAt(i) : $oob();
      if (!(c >= 97 && c <= 122 || (c >= 48 && c <= 57 || (c === 95 || (c === 46 || c === 45))))) {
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
function _M0FP37xmatrix7db__mbt22page__message__control24is__valid__reborn__state(state) {
  return state === "waiting" || (state === "prepared" || (state === "spawned" || state === "failed"));
}
function _M0FP37xmatrix7db__mbt22page__message__control32is__valid__runtime__mutate__kind(kind) {
  return kind === "natural_key_reserve" || (kind === "run_transition" || (kind === "instance_handoff_fence" || (kind === "instance_transition" || kind === "instance_connect")));
}
function _M0FP37xmatrix7db__mbt22page__message__control31resolve__mutate__route__targets(kind) {
  if (kind === "natural_key_reserve") {
    return _M0FP37xmatrix7db__mbt22page__message__control31resolve__mutate__route__targetsN6recordS3251;
  }
  const pub_run = kind === "run_transition";
  const pub_inst = kind === "instance_handoff_fence" || (kind === "instance_transition" || kind === "instance_connect");
  return new _M0TP37xmatrix7db__mbt22page__message__control18MutateRouteTargets(pub_run, pub_inst);
}
function _M0FP37xmatrix7db__mbt22page__message__control33evaluate__idle__sleep__transition(resting, run_status, resumable, has_stop_request, has_previous_idle_sleep) {
  const sleeps = resting && (run_status === "running" && (resumable && !has_stop_request));
  if (sleeps && has_previous_idle_sleep) {
    return _M0FP37xmatrix7db__mbt22page__message__control33evaluate__idle__sleep__transitionN6recordS3255;
  }
  if (!sleeps && !has_previous_idle_sleep) {
    return _M0FP37xmatrix7db__mbt22page__message__control33evaluate__idle__sleep__transitionN6recordS3256;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control17IdleSleepDecision("update", sleeps);
}
function _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__input(command_prefix, is_array, count) {
  let _tmp;
  const _p = "routing-preflight";
  if (!(command_prefix === _p)) {
    const _p$2 = "resting-wake-rejections";
    _tmp = !(command_prefix === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6recordS3265;
  }
  if (!is_array || (count === 0 || count > 50)) {
    return _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__inputN6recordS3268;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control20fixed__str__contains(arr, target) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.length) {
      if ((i >>> 0 < arr.length ? arr[i] : $oob()) === target) {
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
function _M0FP37xmatrix7db__mbt22page__message__control22starts__with__at__sign(s) {
  if (s.length === 0) {
    return false;
  }
  const c = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  return c === 64 || c === 65312;
}
function _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__item(code, known_codes, source_mention) {
  if (!_M0FP37xmatrix7db__mbt22page__message__control20fixed__str__contains(known_codes, code) && !_M0FP37xmatrix7db__mbt22page__message__control40is__typed__registration__rejection__code(code)) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6recordS3280;
  }
  if (!_M0FP37xmatrix7db__mbt22page__message__control22starts__with__at__sign(source_mention)) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__itemN6recordS3283;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__input(at_valid, has_status, is_live_status, has_expected_version, has_run_id, has_presence_seq) {
  if (!at_valid) {
    return _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6recordS3289;
  }
  if (has_status && !is_live_status) {
    return _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6recordS3292;
  }
  const any_ord = has_expected_version || (has_run_id || has_presence_seq);
  const all_ord = has_expected_version && (has_run_id && has_presence_seq);
  if (any_ord && !all_ord) {
    return _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__inputN6recordS3295;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcile(exact_xmin, superseded_or_applied, rolled_back) {
  return exact_xmin ? _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3304 : superseded_or_applied ? _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3305 : rolled_back ? _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3306 : _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcileN6recordS3307;
}
function _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fence(has_deletion, has_existing_handoff, same_source_and_successor) {
  if (has_deletion) {
    return _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6recordS3313;
  }
  if (has_existing_handoff) {
    if (same_source_and_successor) {
      return new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(true, _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6constrS3314, 200, undefined);
    }
    return _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fenceN6recordS3317;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321(code, status, msg) {
  return new _M0TP37xmatrix7db__mbt22page__message__control22InstanceTransitionPlan(false, "", false, false, code, status, msg);
}
function _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transition(version_matches, expected_run_matches, has_expected_run_id, expected_run_is_string, has_delete_phase, delete_phase, has_delete_control_id, delete_control_id_is_string, has_terminal, terminal, target_status, current_status, target_is_live, current_is_live, run_is_active, has_deletion, deletion_matches_commit) {
  if (!version_matches) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("conflict", 409, "Instance version changed");
  }
  if (!expected_run_matches) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("conflict", 409, "Instance no longer belongs to the expected Run");
  }
  const terminal_run_fence = terminal && (target_status === "offline" && !has_delete_phase);
  const has_delete_field = has_delete_phase || (has_expected_run_id && !terminal_run_fence || has_delete_control_id);
  const valid_phase = delete_phase === "prepare" || delete_phase === "commit";
  if (has_delete_field && (!valid_phase || (!expected_run_is_string || (!delete_control_id_is_string || (delete_phase === "prepare" && has_terminal || delete_phase === "commit" && !terminal))))) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("invalid_runtime_request", 400, "Instance delete transition requires an exact phase, Run, control intent, and terminal contract");
  }
  if (has_deletion && !has_delete_phase) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("conflict", 409, "A deleted or deleting Instance cannot transition");
  }
  if (has_delete_phase && delete_phase === "prepare") {
    const same_lifecycle = target_status === current_status || target_is_live && current_is_live;
    if (!same_lifecycle || has_deletion) {
      return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("conflict", 409, "Instance changed before delete fencing");
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control22InstanceTransitionPlan(true, "prepare", run_is_active, false, undefined, 200, undefined);
  }
  if (has_delete_phase && (delete_phase === "commit" && !deletion_matches_commit)) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("conflict", 409, "Instance delete commit does not match its fence");
  }
  let _tmp;
  if (terminal) {
    const _p = "offline";
    _tmp = !(target_status === _p);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("invalid_runtime_request", 400, "Terminal Instance status must be offline");
  }
  let _tmp$2;
  if (!terminal) {
    let _tmp$3;
    const _p = "offline";
    if (!(target_status === _p)) {
      _tmp$3 = !run_is_active;
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("conflict", 409, "A terminal Run cannot resume an Instance");
  }
  if (!terminal && current_status === target_status) {
    return _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transitionN3errS3321("conflict", 409, "Instance transition does not change status");
  }
  const is_commit = has_delete_phase && delete_phase === "commit";
  return new _M0TP37xmatrix7db__mbt22page__message__control22InstanceTransitionPlan(true, is_commit ? "commit" : "transition", run_is_active, is_commit || terminal, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instance(same_channel, run_status, valid_instance_status, has_launch_id, launch_state) {
  if (!same_channel) {
    return _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6recordS3349;
  }
  const live_run = run_status === "starting" || run_status === "running";
  if (!live_run) {
    return _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6recordS3352;
  }
  if (!valid_instance_status) {
    return _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instanceN6recordS3355;
  }
  const _tmp = run_status === "starting";
  let _tmp$2;
  if (has_launch_id) {
    const _p = "connected";
    _tmp$2 = !(launch_state === _p);
  } else {
    _tmp$2 = false;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control19ConnectInstancePlan(true, _tmp, _tmp$2, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__input(has_channel_id, has_run_id, limit, has_source_message_ids, source_message_ids_is_array, source_message_ids_len) {
  if (has_channel_id === has_run_id) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6recordS3364;
  }
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(limit) || (limit < 1 || limit > 100)) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6recordS3367;
  }
  if (has_source_message_ids && (!source_message_ids_is_array || source_message_ids_len > 100)) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__inputN6recordS3370;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23RuntimeSimpleValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control6j__arr(m, key) {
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
function _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(m) {
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json6Object(m), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control33sanitize__diagnostics__page__json(page_json, run_id) {
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(page_json);
  const _bind = [];
  const page = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const launches_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__arr(page, "launches"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      _L: {
        if (item.$tag === 6) {
          const _Object = item;
          const _m = _Object._0;
          if (run_id === undefined) {
          } else {
            const _Some = run_id;
            const _rid = _Some;
            const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "runId", "");
            if (!(_p === _rid)) {
              break _L;
            }
          }
          const _bind$5 = [];
          const safe = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
          while (true) {
            const _bind$6 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$6 === undefined) {
              break;
            } else {
              const _Some = _bind$6;
              const _x = _Some;
              const _k = _x._0;
              const _v = _x._1;
              if (_k === "sourceMention" || (_k === "errorMessage" || _k === "targetHarness")) {
                continue;
              }
              if (_k === "errorCode" || _k === "errorStage") {
                if (_v.$tag === 4) {
                  const _String = _v;
                  const _s = _String._0;
                  if (_M0FP37xmatrix7db__mbt22page__message__control28is__diagnostic__opaque__code(_s)) {
                    _M0MPB3Map3setGsRPC14json4JsonE(safe, _k, _v);
                  }
                }
              } else {
                _M0MPB3Map3setGsRPC14json4JsonE(safe, _k, _v);
              }
              continue;
            }
          }
          _M0MPC15array5Array4pushGUsiEE(launches_out, new _M0DTPC14json4Json6Object(safe));
        }
        break _L;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const rejections_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  if (run_id === undefined) {
    const _bind$5 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__arr(page, "rejections"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
    const _bind$6 = _bind$5.len;
    const _bind$7 = _bind$5.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$6) {
        const item = _bind$7[_];
        if (item.$tag === 6) {
          const _Object = item;
          const _m = _Object._0;
          const _bind$8 = [];
          const safe = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
          const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
          while (true) {
            const _bind$9 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
            if (_bind$9 === undefined) {
              break;
            } else {
              const _Some = _bind$9;
              const _x = _Some;
              const _k = _x._0;
              const _v = _x._1;
              const _p = "sourceMention";
              if (!(_k === _p)) {
                _M0MPB3Map3setGsRPC14json4JsonE(safe, _k, _v);
              }
              continue;
            }
          }
          _M0MPC15array5Array4pushGUsiEE(rejections_out, new _M0DTPC14json4Json6Object(safe));
        }
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  const continuations_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$5 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__arr(page, "continuations"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$6 = _bind$5.len;
  const _bind$7 = _bind$5.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$6) {
      const item = _bind$7[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const _bind$8 = [];
        const safe = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
        const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
        while (true) {
          const _bind$9 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
          if (_bind$9 === undefined) {
            break;
          } else {
            const _Some = _bind$9;
            const _x = _Some;
            const _k = _x._0;
            const _v = _x._1;
            let _tmp$4;
            const _p = "sourceMention";
            if (!(_k === _p)) {
              const _p$2 = "targetHarness";
              _tmp$4 = !(_k === _p$2);
            } else {
              _tmp$4 = false;
            }
            if (_tmp$4) {
              _M0MPB3Map3setGsRPC14json4JsonE(safe, _k, _v);
            }
            continue;
          }
        }
        _M0MPC15array5Array4pushGUsiEE(continuations_out, new _M0DTPC14json4Json6Object(safe));
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const targets_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$8 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__arr(page, "targets"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$9 = _bind$8.len;
  const _bind$10 = _bind$8.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$9) {
      const item = _bind$10[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const _bind$11 = [];
        const safe = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
        const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
        while (true) {
          const _bind$12 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
          if (_bind$12 === undefined) {
            break;
          } else {
            const _Some = _bind$12;
            const _x = _Some;
            const _k = _x._0;
            const _v = _x._1;
            let _tmp$5;
            const _p = "sourceBodyHash";
            if (!(_k === _p)) {
              const _p$2 = "sourceMention";
              _tmp$5 = !(_k === _p$2);
            } else {
              _tmp$5 = false;
            }
            if (_tmp$5) {
              _M0MPB3Map3setGsRPC14json4JsonE(safe, _k, _v);
            }
            continue;
          }
        }
        _M0MPC15array5Array4pushGUsiEE(targets_out, new _M0DTPC14json4Json6Object(safe));
      }
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const executions_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$11 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__arr(page, "executions"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$12 = _bind$11.len;
  const _bind$13 = _bind$11.buf;
  let _tmp$5 = 0;
  while (true) {
    const _ = _tmp$5;
    if (_ < _bind$12) {
      const item = _bind$13[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const _bind$14 = [];
        const safe = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
        const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
        while (true) {
          const _bind$15 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
          if (_bind$15 === undefined) {
            break;
          } else {
            const _Some = _bind$15;
            const _x = _Some;
            const _k = _x._0;
            const _v = _x._1;
            const _p = "sourceBodyHash";
            if (!(_k === _p)) {
              _M0MPB3Map3setGsRPC14json4JsonE(safe, _k, _v);
            }
            continue;
          }
        }
        _M0MPC15array5Array4pushGUsiEE(executions_out, new _M0DTPC14json4Json6Object(safe));
      }
      _tmp$5 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$14 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "launches", new _M0DTPC14json4Json5Array(launches_out));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "rejections", new _M0DTPC14json4Json5Array(rejections_out));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "continuations", new _M0DTPC14json4Json5Array(continuations_out));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "targets", new _M0DTPC14json4Json5Array(targets_out));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "executions", new _M0DTPC14json4Json5Array(executions_out));
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res);
}
function _M0FP37xmatrix7db__mbt22page__message__control27plan__agent__launch__update(current_state, target_state, has_admitted_at, has_spawned_at, retryable, has_run_id) {
  const late_evidence = target_state === "admitted" && (current_state === "spawned" || current_state === "connected") || target_state === "spawned" && current_state === "connected";
  if (late_evidence) {
    const already = target_state === "admitted" ? has_admitted_at : has_spawned_at;
    return new _M0TP37xmatrix7db__mbt22page__message__control21AgentLaunchUpdatePlan(already ? "noop" : "late_evidence", false, undefined, 200, undefined, undefined);
  }
  let allowed;
  switch (current_state) {
    case "prepared": {
      allowed = target_state === "queued" || (target_state === "admitted" || (target_state === "spawned" || (target_state === "connected" || (target_state === "failed" || target_state === "cancelled"))));
      break;
    }
    case "queued": {
      allowed = target_state === "admitted" || (target_state === "spawned" || (target_state === "connected" || (target_state === "failed" || target_state === "cancelled")));
      break;
    }
    case "admitted": {
      allowed = target_state === "spawned" || (target_state === "connected" || (target_state === "failed" || target_state === "cancelled"));
      break;
    }
    case "spawned": {
      allowed = target_state === "connected" || (target_state === "failed" || target_state === "cancelled");
      break;
    }
    case "failed": {
      allowed = target_state === "prepared" || target_state === "cancelled";
      break;
    }
    default: {
      allowed = false;
    }
  }
  if (!allowed) {
    if (current_state === target_state) {
      return new _M0TP37xmatrix7db__mbt22page__message__control21AgentLaunchUpdatePlan("noop", false, undefined, 200, undefined, undefined);
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control21AgentLaunchUpdatePlan("conflict", false, _M0FP37xmatrix7db__mbt22page__message__control27plan__agent__launch__updateN6constrS3487, 409, `Invalid Agent Launch transition ${current_state} -> ${target_state}`, `${current_state}_to_${target_state}`);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control21AgentLaunchUpdatePlan("update", target_state === "failed" && (!retryable && has_run_id), undefined, 200, undefined, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control34is__agent__launch__retry__eligible(state, retryable, run_status, error_stage) {
  let _tmp;
  const _p = "failed";
  if (!(state === _p)) {
    _tmp = true;
  } else {
    let _tmp$2;
    if (!retryable) {
      _tmp$2 = true;
    } else {
      const _p$2 = "starting";
      _tmp$2 = !(run_status === _p$2);
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return false;
  }
  return error_stage === "launch_prepare" || (error_stage === "directory_publish" || (error_stage === "command_issue" || (error_stage === "reverse_wake" || (error_stage === "daemon_claim" || (error_stage === "daemon_admit" || error_stage === "daemon_spawn")))));
}
function _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selection(authorized, target_count, has_deletion) {
  if (!authorized) {
    return _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3503;
  }
  if (target_count > 1) {
    return _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3506;
  }
  if (target_count === 0) {
    return _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3509;
  }
  if (has_deletion) {
    return _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selectionN6recordS3512;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control20RebornTargetDecision(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control20is__positive__digits(s) {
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
function _M0FP37xmatrix7db__mbt22page__message__control6j__str(m, key) {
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
function _M0FP37xmatrix7db__mbt22page__message__control10is__js__ws(c) {
  return c === 32 || (c === 9 || (c === 10 || (c === 13 || (c === 11 || (c === 12 || (c === 160 || (c === 5760 || (c === 8232 || (c === 8233 || (c === 8239 || (c === 8287 || (c === 12288 || (c === 65279 || c >= 8192 && c <= 8202)))))))))))));
}
function _M0FP37xmatrix7db__mbt22page__message__control8trim__js(s) {
  const len = s.length;
  let start = 0;
  while (true) {
    let _tmp;
    if (start < len) {
      const _tmp$2 = start;
      _tmp = _M0FP37xmatrix7db__mbt22page__message__control10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
      _tmp = _M0FP37xmatrix7db__mbt22page__message__control10is__js__ws(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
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
  return _M0FP37xmatrix7db__mbt22page__message__control10slice__str(s, start, end);
}
function _M0FP37xmatrix7db__mbt22page__message__control36project__birthplace__from__row__json(row_json) {
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _bind$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "instance_id");
  let iid;
  if (_bind$2 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$2;
    iid = _Some;
  }
  const _bind$3 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "source_message_id");
  let src;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    const _s = _Some;
    src = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_s);
  }
  if (src.length === 0) {
    return undefined;
  }
  const _bind$4 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", new _M0DTPC14json4Json6String(iid));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sourceMessageId", new _M0DTPC14json4Json6String(src));
  const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(row, "selection_index");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _x = _Some;
    switch (_x.$tag) {
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        if (_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(_n) && _n >= 0) {
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(out, "selectionIndex", new _M0DTPC14json4Json6Number(_n, _p));
        }
        break;
      }
      case 4: {
        const _String = _x;
        const _s = _String._0;
        if (_M0FP37xmatrix7db__mbt22page__message__control18is__nonneg__digits(_s)) {
          const _p = _M0FP37xmatrix7db__mbt22page__message__control16parse__uint__str(_s);
          const _p$2 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(out, "selectionIndex", new _M0DTPC14json4Json6Number(_p, _p$2));
        }
        break;
      }
    }
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "agent_name");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _s = _Some;
    const t = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_s);
    if (t.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "agentName", new _M0DTPC14json4Json6String(t));
    }
  }
  const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(row, "channel_instance_id");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _x = _Some;
    switch (_x.$tag) {
      case 3: {
        const _Number = _x;
        const _n = _Number._0;
        if (_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(_n) && _n >= 1) {
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(out, "ordinal", new _M0DTPC14json4Json6Number(_n, _p));
        }
        break;
      }
      case 4: {
        const _String = _x;
        const _s = _String._0;
        if (_M0FP37xmatrix7db__mbt22page__message__control20is__positive__digits(_s)) {
          const _p = _M0FP37xmatrix7db__mbt22page__message__control16parse__uint__str(_s);
          const _p$2 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(out, "ordinal", new _M0DTPC14json4Json6Number(_p, _p$2));
        }
        break;
      }
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control44resolve__effective__birthplace__instance__id(channel_id, instance_id, has_ordinal, ordinal) {
  if (instance_id === undefined) {
  } else {
    const _Some = instance_id;
    const _s = _Some;
    const t = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_s);
    if (t.length > 0) {
      return t;
    }
  }
  if (has_ordinal && (_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(ordinal) && ordinal >= 1)) {
    return `${channel_id}:${_M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(ordinal)), 10)}`;
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(a) {
  return _M0MPC14json4Json17stringify_2einner(new _M0DTPC14json4Json5Array(a), false, 0, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control34project__kill__targets__page__json(rows_json, limit, include_handoff_fields) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const matched = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(_m, "instance_id");
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _String = _x;
            const _s = _String._0;
            if (_s.length > 0) {
              _M0MPC15array5Array4pushGUsiEE(matched, _m);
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
  const cap = matched.len < limit ? matched.len : limit;
  const targets = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < cap) {
      if (i < 0 || i >= matched.len) {
        $panic();
      }
      const row = matched.buf[i];
      const _tmp$3 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(row, "metadata_json");
      const _bind$3 = [];
      const meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$3, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined));
      const stop_req = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(meta, "stopRequest");
      const iid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "instance_id", "");
      const aname = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "agent_name", "");
      const ord = _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "channel_instance_id"), 0)));
      const _bind$4 = [];
      const t = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(t, "instanceId", new _M0DTPC14json4Json6String(iid));
      const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "run_id", "");
      _M0MPB3Map3setGsRPC14json4JsonE(t, "runId", new _M0DTPC14json4Json6String(_p));
      _M0MPB3Map3setGsRPC14json4JsonE(t, "agentId", new _M0DTPC14json4Json6String(iid));
      _M0MPB3Map3setGsRPC14json4JsonE(t, "agentName", new _M0DTPC14json4Json6String(aname));
      const _p$2 = `${aname}:${_M0MPC13int3Int18to__string_2einner(ord, 10)}`;
      _M0MPB3Map3setGsRPC14json4JsonE(t, "mentionTarget", new _M0DTPC14json4Json6String(_p$2));
      const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "owner_user_id", "");
      _M0MPB3Map3setGsRPC14json4JsonE(t, "ownerUserId", new _M0DTPC14json4Json6String(_p$3));
      const _p$4 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "machine_owner_user_id", "");
      _M0MPB3Map3setGsRPC14json4JsonE(t, "machineOwnerUserId", new _M0DTPC14json4Json6String(_p$4));
      const _p$5 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(meta, "machineId", "");
      _M0MPB3Map3setGsRPC14json4JsonE(t, "machineId", new _M0DTPC14json4Json6String(_p$5));
      const _bind$5 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(meta, "hostname");
      let host;
      if (_bind$5 === undefined) {
        host = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(meta, "hostId", "");
      } else {
        const _Some = _bind$5;
        host = _Some;
      }
      _M0MPB3Map3setGsRPC14json4JsonE(t, "hostId", new _M0DTPC14json4Json6String(host));
      const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(meta, "executionKey");
      if (_bind$6 === undefined) {
      } else {
        const _Some = _bind$6;
        const _ek = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(t, "executionKey", new _M0DTPC14json4Json6String(_ek));
      }
      if (include_handoff_fields) {
        const _bind$7 = _M0MPB3Map3getGsRPC14json4JsonE(meta, "resumeSessionKey");
        if (_bind$7 === undefined) {
        } else {
          const _Some = _bind$7;
          const _v = _Some;
          if (_v.$tag === 0) {
          } else {
            _M0MPB3Map3setGsRPC14json4JsonE(t, "resumeSessionKey", _v);
          }
        }
        const _bind$8 = _M0MPB3Map3getGsRPC14json4JsonE(meta, "repoPool");
        if (_bind$8 === undefined) {
        } else {
          const _Some = _bind$8;
          const _v = _Some;
          if (_v.$tag === 0) {
          } else {
            _M0MPB3Map3setGsRPC14json4JsonE(t, "repoPool", _v);
          }
        }
      }
      const _bind$7 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(meta, "routedAs");
      if (_bind$7 === undefined) {
      } else {
        const _Some = _bind$7;
        const _ra = _Some;
        _M0MPB3Map3setGsRPC14json4JsonE(t, "routedAs", new _M0DTPC14json4Json6String(_ra));
      }
      if (stop_req === undefined) {
      } else {
        const _Some = stop_req;
        const _sr = _Some;
        const _bind$8 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_sr, "sourceMessageId");
        if (_bind$8 === undefined) {
        } else {
          const _Some$2 = _bind$8;
          const _smid = _Some$2;
          _M0MPB3Map3setGsRPC14json4JsonE(t, "stopRequestSourceMessageId", new _M0DTPC14json4Json6String(_smid));
        }
      }
      _M0MPC15array5Array4pushGUsiEE(targets, new _M0DTPC14json4Json6Object(t));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let cursor;
  if (matched.len > limit && cap > 0) {
    const _bind$3 = cap - 1 | 0;
    if (_bind$3 < 0 || _bind$3 >= matched.len) {
      $panic();
    }
    const last = matched.buf[_bind$3];
    const _p = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(last, "channel_instance_id"), 0);
    const _p$2 = undefined;
    const _tmp$3 = new _M0DTPC14json4Json6Number(_p, _p$2);
    const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(last, "instance_id", "");
    const pair = new _M0TPB5ArrayGRPC14json4JsonE([_tmp$3, new _M0DTPC14json4Json6String(_p$3)], 2);
    const _p$4 = _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(pair);
    cursor = new _M0DTPC14json4Json6String(_p$4);
  } else {
    cursor = _M0DTPC14json4Json4Null__;
  }
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "targets", new _M0DTPC14json4Json5Array(targets));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "cursor", cursor);
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res);
}
function _M0FP37xmatrix7db__mbt22page__message__control28project__postgres__run__json(row_json) {
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(row, "metadata_json");
  const _bind$2 = [];
  const body = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _bind$3 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const rid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "run_id", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "id", new _M0DTPC14json4Json6String(rid));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "runId", new _M0DTPC14json4Json6String(rid));
  const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "owner_user_id", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "ownerUserId", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "channel_id", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", new _M0DTPC14json4Json6String(_p$2));
  const _bind$4 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "workspace_machine_id");
  const _bind$5 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "workspace_canonical_cwd");
  if (_bind$4 === undefined) {
  } else {
    const _Some = _bind$4;
    const _m = _Some;
    if (_bind$5 === undefined) {
    } else {
      const _Some$2 = _bind$5;
      const _c = _Some$2;
      if (_m.length > 0 && _c.length > 0) {
        const _bind$6 = [];
        const ws = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(ws, "machineId", new _M0DTPC14json4Json6String(_m));
        _M0MPB3Map3setGsRPC14json4JsonE(ws, "canonicalCwd", new _M0DTPC14json4Json6String(_c));
        _M0MPB3Map3setGsRPC14json4JsonE(out, "workspace", new _M0DTPC14json4Json6Object(ws));
      }
    }
  }
  const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "status", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p$3));
  const _p$4 = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "version"), 0);
  const _p$5 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", new _M0DTPC14json4Json6Number(_p$4, _p$5));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "metadata", new _M0DTPC14json4Json6Object(body));
  const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(body, "terminalError");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _e = _Some;
    const t = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_e);
    if (t.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "error", new _M0DTPC14json4Json6String(t));
    }
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "instance_id");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _bind$8 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "instance_status");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceStatus", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _bind$9 = _M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "instance_version");
  if (_bind$9.$tag === 1) {
    const _Some = _bind$9;
    const _n = _Some._0;
    const _p$6 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceVersion", new _M0DTPC14json4Json6Number(_n, _p$6));
  }
  const _bind$10 = _M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "instance_channel_instance_id");
  if (_bind$10.$tag === 1) {
    const _Some = _bind$10;
    const _n = _Some._0;
    if (_n > 0) {
      const _p$6 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(out, "channelInstanceId", new _M0DTPC14json4Json6Number(_n, _p$6));
    }
  }
  const _bind$11 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "created_at");
  if (_bind$11 === undefined) {
  } else {
    const _Some = _bind$11;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _bind$12 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "updated_at");
  if (_bind$12 === undefined) {
  } else {
    const _Some = _bind$12;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _bind$13 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "finished_at");
  if (_bind$13 === undefined) {
  } else {
    const _Some = _bind$13;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "finishedAt", new _M0DTPC14json4Json6String(_s));
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control7j__bool(m, key) {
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
function _M0FP37xmatrix7db__mbt22page__message__control35project__serialized__instance__json(row_json) {
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(row_json);
  const _bind = [];
  const row = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const iid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "instance_id", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "id", new _M0DTPC14json4Json6String(iid));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceId", new _M0DTPC14json4Json6String(iid));
  const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "run_id", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "runId", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "channel_id", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", new _M0DTPC14json4Json6String(_p$2));
  const _p$3 = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "channel_instance_id"), 0);
  const _p$4 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelInstanceId", new _M0DTPC14json4Json6Number(_p$3, _p$4));
  const _bind$3 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "workspace_machine_id");
  const _bind$4 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "workspace_canonical_cwd");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _m = _Some;
    if (_bind$4 === undefined) {
    } else {
      const _Some$2 = _bind$4;
      const _c = _Some$2;
      if (_m.length > 0 && _c.length > 0) {
        const _bind$5 = [];
        const ws = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(ws, "machineId", new _M0DTPC14json4Json6String(_m));
        _M0MPB3Map3setGsRPC14json4JsonE(ws, "canonicalCwd", new _M0DTPC14json4Json6String(_c));
        _M0MPB3Map3setGsRPC14json4JsonE(out, "workspace", new _M0DTPC14json4Json6Object(ws));
      }
    }
  }
  const _p$5 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "status", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "status", new _M0DTPC14json4Json6String(_p$5));
  const _p$6 = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "version"), 0);
  const _p$7 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "version", new _M0DTPC14json4Json6Number(_p$6, _p$7));
  const _bind$5 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "run_status");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "runStatus", new _M0DTPC14json4Json6String(_s));
    }
  }
  if (_M0FP37xmatrix7db__mbt22page__message__control7j__bool(row, "has_run_metadata")) {
    const _tmp$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(row, "run_metadata_json");
    const _bind$6 = [];
    const _p$8 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined));
    _M0MPB3Map3setGsRPC14json4JsonE(out, "runMetadata", new _M0DTPC14json4Json6Object(_p$8));
  }
  const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "agent_name");
  if (_bind$6 === undefined) {
  } else {
    const _Some = _bind$6;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "agentName", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "agent_harness");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "agentHarness", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _bind$8 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "created_at");
  if (_bind$8 === undefined) {
  } else {
    const _Some = _bind$8;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "createdAt", new _M0DTPC14json4Json6String(_s));
    }
  }
  const _bind$9 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "updated_at");
  if (_bind$9 === undefined) {
  } else {
    const _Some = _bind$9;
    const _s = _Some;
    if (_s.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "updatedAt", new _M0DTPC14json4Json6String(_s));
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control26project__agent__stop__json(row_json, target_harness) {
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(row_json);
  let row;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    row = _Some;
  }
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(row, "metadata_json");
  const _bind$2 = [];
  const meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  const _bind$3 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(meta, "stopRequest");
  let req;
  if (_bind$3 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$3;
    req = _Some;
  }
  const _bind$4 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(req, "sourceMessageId");
  let src_msg;
  if (_bind$4 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$4;
    const _s = _Some;
    if (_s.length > 0) {
      src_msg = _s;
    } else {
      return undefined;
    }
  }
  const _bind$5 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "requested_at");
  let req_at;
  if (_bind$5 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$5;
    const _s = _Some;
    if (_s.length > 0) {
      req_at = _s;
    } else {
      return undefined;
    }
  }
  const rid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "run_id", "");
  const phase = _M0FP37xmatrix7db__mbt22page__message__control30classify__stop__receipt__phase(_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "status", ""), _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(meta));
  const _bind$6 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
  const _p = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(`${src_msg}:${rid}`, 0, 300);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "stopId", new _M0DTPC14json4Json6String(_p));
  const _p$2 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "channel_id", "");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "channelId", new _M0DTPC14json4Json6String(_p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "sourceMessageId", new _M0DTPC14json4Json6String(src_msg));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "runId", new _M0DTPC14json4Json6String(rid));
  const tname = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "target_name", "");
  const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(tname.length > 0 ? tname : "Agent", 0, 80);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "targetName", new _M0DTPC14json4Json6String(_p$3));
  if (target_harness === undefined) {
  } else {
    const _Some = target_harness;
    const _h = _Some;
    if (_h.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "targetHarness", new _M0DTPC14json4Json6String(_h));
    }
  }
  const ord_str = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "channel_instance_id_str", "");
  if (_M0FP37xmatrix7db__mbt22page__message__control20is__positive__digits(ord_str)) {
    _M0MPB3Map3setGsRPC14json4JsonE(out, "instanceOrdinal", new _M0DTPC14json4Json6String(ord_str));
  }
  const _bind$7 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "machine_name");
  if (_bind$7 === undefined) {
  } else {
    const _Some = _bind$7;
    const _mn = _Some;
    const t = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_mn);
    if (t.length > 0) {
      const _p$4 = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(t, 0, 120);
      _M0MPB3Map3setGsRPC14json4JsonE(out, "machineName", new _M0DTPC14json4Json6String(_p$4));
    }
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "phase", new _M0DTPC14json4Json6String(phase));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "requestedAt", new _M0DTPC14json4Json6String(req_at));
  if (phase === "confirmed") {
    const _bind$8 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "confirmed_at");
    if (_bind$8 === undefined) {
    } else {
      const _Some = _bind$8;
      const _ca = _Some;
      if (_ca.length > 0) {
        _M0MPB3Map3setGsRPC14json4JsonE(out, "confirmedAt", new _M0DTPC14json4Json6String(_ca));
      }
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control15has__ctrl__char(s) {
  const len = s.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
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
function _M0FP37xmatrix7db__mbt22page__message__control29validate__target__model__name(model) {
  if (model === undefined) {
    return undefined;
  } else {
    const _Some = model;
    const _s = _Some;
    return _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_s).length > 0 && (_s.length <= 160 && !_M0FP37xmatrix7db__mbt22page__message__control15has__ctrl__char(_s)) ? _s : undefined;
  }
}
function _M0FP37xmatrix7db__mbt22page__message__control42check__predecessor__terminal__and__handoff(prev_meta_json, source_kind, source_run_id, source_instance_id, source_message_id, target_instance_id) {
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(prev_meta_json);
  const _bind = [];
  const prev = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _bind$2 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
  const _bind$3 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(prev, "daemonTerminalEvidence");
  if (_bind$3 === undefined) {
  } else {
    const _Some = _bind$3;
    const _t = _Some;
    const kind = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_t, "kind", "");
    if (_M0IPC16option6OptionPB2Eq5equalGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_t, "schemaVersion"), _M0FP37xmatrix7db__mbt22page__message__control42check__predecessor__terminal__and__handoffN6constrS3748) && (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_t, "runId", "") === source_run_id && (kind === "run_exited" || kind === "stop_succeeded"))) {
      const _bind$4 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_t, "completedAt");
      if (_bind$4 === undefined) {
      } else {
        const _Some$2 = _bind$4;
        const _at = _Some$2;
        _M0MPB3Map3setGsRPC14json4JsonE(out, "terminalAt", new _M0DTPC14json4Json6String(_at));
      }
    }
  }
  if (source_kind === "handoff") {
    const _bind$4 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(prev, "instanceHandoff");
    if (_bind$4 === undefined) {
    } else {
      const _Some = _bind$4;
      const _h = _Some;
      if (_M0IPC16option6OptionPB2Eq5equalGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_h, "schemaVersion"), _M0FP37xmatrix7db__mbt22page__message__control42check__predecessor__terminal__and__handoffN6constrS3749) && (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_h, "runId", "") === source_run_id && (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_h, "instanceId", "") === source_instance_id && (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_h, "sourceMessageId", "") === source_message_id && _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_h, "successorInstanceId", "") === target_instance_id)))) {
        const _bind$5 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_h, "transferredAt");
        if (_bind$5 === undefined) {
        } else {
          const _Some$2 = _bind$5;
          const _at = _Some$2;
          _M0MPB3Map3setGsRPC14json4JsonE(out, "handoffAt", new _M0DTPC14json4Json6String(_at));
        }
      }
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(items) {
  return _M0MPC15array10FixedArray5makeiGsE(items.len, (i) => {
    if (i < 0 || i >= items.len) {
      $panic();
    }
    return items.buf[i];
  });
}
function _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(items) {
  const _bind = [];
  const m = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.length) {
      _M0MPB3Map3setGsbE(m, i >>> 0 < items.length ? items[i] : $oob(), true);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0FP37xmatrix7db__mbt22page__message__control25plan__conversation__pages(accessible_page_ids, link_page_ids, link_sources, max_pages) {
  const accessible = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(accessible_page_ids);
  const _bind = [];
  const worked = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const linked = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const n = link_page_ids.length < link_sources.length ? link_page_ids.length : link_sources.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _L: {
        const pid = i >>> 0 < link_page_ids.length ? link_page_ids[i] : $oob();
        if (!_M0MPB3Map8containsGsbE(accessible, pid)) {
          break _L;
        }
        const _p = i >>> 0 < link_sources.length ? link_sources[i] : $oob();
        const _p$2 = "read";
        if (!(_p === _p$2)) {
          _M0MPB3Map3setGsbE(worked, pid, true);
        }
        if (!_M0MPB3Map8containsGsbE(seen, pid)) {
          _M0MPB3Map3setGsbE(seen, pid, true);
          _M0MPC15array5Array4pushGUsiEE(linked, pid);
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const ordered = new _M0TPB5ArrayGsE([], 0);
  const _bind$3 = linked.len;
  const _bind$4 = linked.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$3) {
      const pid = _bind$4[_];
      if (_M0MPB3Map8containsGsbE(worked, pid) && ordered.len < max_pages) {
        _M0MPC15array5Array4pushGUsiEE(ordered, pid);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const read_only = new _M0TPB5ArrayGsE([], 0);
  const _bind$5 = linked.len;
  const _bind$6 = linked.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$5) {
      const pid = _bind$6[_];
      if (!_M0MPB3Map8containsGsbE(worked, pid) && ordered.len < max_pages) {
        _M0MPC15array5Array4pushGUsiEE(ordered, pid);
        _M0MPC15array5Array4pushGUsiEE(read_only, pid);
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control21ConversationPagesPlan(_M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(ordered), _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(read_only));
}
function _M0FP37xmatrix7db__mbt22page__message__control37check__bracketed__edit__window__match(prev_revision, prev_ids, next_revision, next_ids) {
  if (prev_revision !== next_revision || prev_ids.length !== next_ids.length) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < prev_ids.length) {
      const _p = i >>> 0 < prev_ids.length ? prev_ids[i] : $oob();
      const _p$2 = i >>> 0 < next_ids.length ? next_ids[i] : $oob();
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
function _M0FP37xmatrix7db__mbt22page__message__control23fixed__int__from__array(items) {
  return _M0MPC15array10FixedArray5makeiGiE(items.len, (i) => {
    if (i < 0 || i >= items.len) {
      $panic();
    }
    return items.buf[i];
  });
}
function _M0FP37xmatrix7db__mbt22page__message__control28plan__open__bundle__prefetch(edited_ids, accessible_tree_ids, prefetched_row_page_ids, max_edit_revisions) {
  const tree_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(accessible_tree_ids);
  const _bind = [];
  const accessible_edited = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < edited_ids.length) {
      const pid = i >>> 0 < edited_ids.length ? edited_ids[i] : $oob();
      if (_M0MPB3Map8containsGsbE(tree_set, pid)) {
        _M0MPB3Map3setGsbE(accessible_edited, pid, true);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const over_cap = prefetched_row_page_ids.length > max_edit_revisions;
  const kept = new _M0TPB5ArrayGiE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < prefetched_row_page_ids.length) {
      const pid = i >>> 0 < prefetched_row_page_ids.length ? prefetched_row_page_ids[i] : $oob();
      if (_M0MPB3Map8containsGsbE(accessible_edited, pid)) {
        if (kept.len < max_edit_revisions) {
          _M0MPC15array5Array4pushGiE(kept, i);
        }
      } else {
        if (over_cap) {
          return new _M0TP37xmatrix7db__mbt22page__message__control22OpenBundlePrefetchPlan(false, []);
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22OpenBundlePrefetchPlan(true, _M0FP37xmatrix7db__mbt22page__message__control23fixed__int__from__array(kept));
}
function _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actor(principal_id, principal_label, role, channel_authorized) {
  let has_role;
  if (role === undefined) {
    has_role = false;
  } else {
    const _Some = role;
    const _r = _Some;
    has_role = _r.length > 0;
  }
  if (!has_role) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6recordS3831;
  }
  if (!channel_authorized) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actorN6recordS3833;
  }
  let base;
  if (principal_label === undefined) {
    base = principal_id;
  } else {
    const _Some = principal_label;
    base = _Some;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control18HumanReadActorPlan(true, _M0FP37xmatrix7db__mbt22page__message__control10slice__str(base, 0, 200), undefined, 200);
}
function _M0FP37xmatrix7db__mbt22page__message__control27decide__page__access__query(principal_kind, has_run_proof, write) {
  return new _M0TP37xmatrix7db__mbt22page__message__control19PageAccessQueryPlan(write && (principal_kind === "agent" && has_run_proof), write ? "edit" : "read");
}
function _M0FP37xmatrix7db__mbt22page__message__control29validate__page__search__query(raw) {
  const q = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(raw);
  return q.length === 0 || q.length > 200 ? undefined : q;
}
function _M0FP37xmatrix7db__mbt22page__message__control31merge__search__candidates__json(sql_rows_json, extra_rows_json, limit) {
  const combined = new _M0TPB5ArrayGUbdRPC14json4JsonEE([], 0);
  let _bind_buf = [sql_rows_json, extra_rows_json];
  let _bind_len = 2;
  const _bind = _bind_len;
  const _bind$2 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const raw = _bind$2[_];
      const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(raw), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      const _bind$4 = _bind$3.len;
      const _bind$5 = _bind$3.buf;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$4) {
          const item = _bind$5[_$2];
          if (item.$tag === 6) {
            const _Object = item;
            const _m = _Object._0;
            const phrase = _M0FP37xmatrix7db__mbt22page__message__control7j__bool(_m, "phrase");
            const updated_ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_m, "updatedAt"), 0);
            _M0MPC15array5Array4pushGUsiEE(combined, { _0: phrase, _1: updated_ms, _2: item });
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
  _M0MPC15array5Array8sort__byGUsiEE(combined, (a, b) => {
    const _p = a._0;
    const _p$2 = b._0;
    if (!(_p === _p$2)) {
      return b._0 ? 1 : -1;
    } else {
      return b._1 > a._1 ? 1 : b._1 < a._1 ? -1 : 0;
    }
  });
  const cap = combined.len < limit ? combined.len : limit;
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < cap) {
      if (i < 0 || i >= combined.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUsiEE(out, combined.buf[i]._2);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control13str__contains(haystack, needle) {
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
function _M0FP37xmatrix7db__mbt22page__message__control41filter__norn__tagged__block__bodies__json(sql_rows_json, extra_bodies_json, keyword) {
  const merged = new _M0TPB5ArrayGUsRPC14json4JsonEE([], 0);
  const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(sql_rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        _M0MPC15array5Array4pushGUsiEE(merged, { _0: _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", ""), _1: item });
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let added = false;
  const _bind$4 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(extra_bodies_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$5 = _bind$4.len;
  const _bind$6 = _bind$4.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const item = _bind$6[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const body = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "body", "");
        if (_M0FP37xmatrix7db__mbt22page__message__control13str__contains(body, "norn") && _M0FP37xmatrix7db__mbt22page__message__control13str__contains(body, keyword)) {
          _M0MPC15array5Array4pushGUsiEE(merged, { _0: _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", ""), _1: item });
          added = true;
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (added) {
    _M0MPC15array5Array8sort__byGUsiEE(merged, (a, b) => _M0IPC16string6StringPB7Compare7compare(a._0, b._0));
  }
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$7 = merged.len;
  const _bind$8 = merged.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$7) {
      const pair = _bind$8[_];
      _M0MPC15array5Array4pushGUsiEE(out, pair._1);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__access(access_mode, has_parent, actor_role, root_count) {
  let _tmp;
  const _p = "open";
  if (!(access_mode === _p)) {
    const _p$2 = "restricted";
    _tmp = !(access_mode === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6recordS3917;
  }
  let _tmp$2;
  if (!has_parent) {
    let _tmp$3;
    const _p$2 = "owner";
    if (!(actor_role === _p$2)) {
      let _tmp$4;
      const _p$3 = "admin";
      if (!(actor_role === _p$3)) {
        _tmp$4 = root_count > 0;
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
    return _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__accessN6recordS3920;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22PageDocumentValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control15dedupe__strings(items) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.length) {
      const v = i >>> 0 < items.length ? items[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, v)) {
        _M0MPB3Map3setGsbE(seen, v, true);
        _M0MPC15array5Array4pushGUsiEE(out, v);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out;
}
function _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__edit(conversation_ids, block_ids, base_revision, head_revision, kind, is_agent, agent_suggest_only) {
  const dedup_convs = _M0FP37xmatrix7db__mbt22page__message__control15dedupe__strings(conversation_ids);
  if (dedup_convs.len > 64) {
    return new _M0TP37xmatrix7db__mbt22page__message__control14CommitEditPlan(false, [], [], false, _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3932, 400, _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3933);
  }
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(base_revision) || base_revision < 1) {
    return new _M0TP37xmatrix7db__mbt22page__message__control14CommitEditPlan(false, [], [], false, _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3934, 400, _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3935);
  }
  const dedup_blocks = _M0FP37xmatrix7db__mbt22page__message__control15dedupe__strings(block_ids);
  const block_cap = dedup_blocks.len < 50 ? dedup_blocks.len : 50;
  const blocks_out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < block_cap) {
      if (i < 0 || i >= dedup_blocks.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUsiEE(blocks_out, dedup_blocks.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const is_suggestion = kind === "edit" && (is_agent && agent_suggest_only);
  if (!is_suggestion && base_revision !== head_revision) {
    return new _M0TP37xmatrix7db__mbt22page__message__control14CommitEditPlan(false, [], [], false, _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3936, 409, _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__editN6constrS3937);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control14CommitEditPlan(true, _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(dedup_convs), _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(blocks_out), is_suggestion, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control27plan__commit__storage__mode(is_suggestion, blocks_enabled, current_storage_mode, head_check_ok, head_check_reason, next_check_ok, next_check_reason, mirror_revisions) {
  if (is_suggestion) {
    return new _M0TP37xmatrix7db__mbt22page__message__control21CommitStorageModePlan(current_storage_mode, "suggestion", undefined, true);
  }
  if (!blocks_enabled) {
    return new _M0TP37xmatrix7db__mbt22page__message__control21CommitStorageModePlan("legacy", "legacy", undefined, true);
  }
  if (current_storage_mode === "legacy") {
    if (head_check_ok && next_check_ok) {
      return new _M0TP37xmatrix7db__mbt22page__message__control21CommitStorageModePlan("blocks", "upgrade_and_diff", undefined, mirror_revisions);
    }
    const reason = !head_check_ok ? `head:${head_check_reason}` : `next:${next_check_reason}`;
    return new _M0TP37xmatrix7db__mbt22page__message__control21CommitStorageModePlan("legacy", "fallback_legacy", reason, true);
  }
  if (next_check_ok) {
    return new _M0TP37xmatrix7db__mbt22page__message__control21CommitStorageModePlan("blocks", "diff_blocks", undefined, mirror_revisions);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control21CommitStorageModePlan("legacy", "fallback_legacy", next_check_reason, true);
}
function _M0FP37xmatrix7db__mbt22page__message__control40plan__commit__edit__trail__entries__json(space_id, page_id, conversation_ids, blocks, actor_kind, actor_id, actor_name, revision, base_revision, now) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let target_blocks;
  if (blocks.length > 0) {
    const a = new _M0TPB5ArrayGsE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < blocks.length) {
        _M0MPC15array5Array4pushGUsiEE(a, i >>> 0 < blocks.length ? blocks[i] : $oob());
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    target_blocks = a;
  } else {
    target_blocks = new _M0TPB5ArrayGsE([""], 1);
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < conversation_ids.length) {
      const cid = i >>> 0 < conversation_ids.length ? conversation_ids[i] : $oob();
      const _bind = target_blocks.len;
      const _bind$2 = target_blocks.buf;
      let _tmp$2 = 0;
      while (true) {
        const _ = _tmp$2;
        if (_ < _bind) {
          const block = _bind$2[_];
          const _bind$3 = [];
          const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "spaceId", new _M0DTPC14json4Json6String(space_id));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "conversationId", new _M0DTPC14json4Json6String(cid));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "pageId", new _M0DTPC14json4Json6String(page_id));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "blockId", new _M0DTPC14json4Json6String(block));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "actorKind", new _M0DTPC14json4Json6String(actor_kind));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "actorId", new _M0DTPC14json4Json6String(actor_id));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "actorName", new _M0DTPC14json4Json6String(actor_name));
          const _p = "editing";
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "verb", new _M0DTPC14json4Json6String(_p));
          const _p$2 = block.length > 0 ? "section" : "full";
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "scope", new _M0DTPC14json4Json6String(_p$2));
          const _p$3 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "revision", new _M0DTPC14json4Json6Number(revision, _p$3));
          const _p$4 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "baseRevision", new _M0DTPC14json4Json6Number(base_revision, _p$4));
          _M0MPB3Map3setGsRPC14json4JsonE(entry, "createdAt", new _M0DTPC14json4Json6String(now));
          _M0MPC15array5Array4pushGUsiEE(out, new _M0DTPC14json4Json6Object(entry));
          _tmp$2 = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revision(is_agent, agent_suggest_only, has_source, source_kind, storage_mode) {
  if (is_agent && agent_suggest_only) {
    return _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6recordS3987;
  }
  if (!has_source || source_kind === "purge") {
    return _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revisionN6recordS3989;
  }
  const is_suggestion = source_kind === "suggestion";
  return new _M0TP37xmatrix7db__mbt22page__message__control17PromotePolicyPlan(true, is_suggestion ? "accepted" : "restore", storage_mode === "blocks" && !is_suggestion, is_suggestion, undefined, 200);
}
function _M0FP37xmatrix7db__mbt22page__message__control32collect__blame__named__revisions(runs) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let i = 1;
  while (true) {
    if (i < runs.length) {
      const _tmp = i;
      const key = _M0MPC13int3Int18to__string_2einner(_M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(_tmp >>> 0 < runs.length ? runs[_tmp] : $oob())), 10);
      if (!_M0MPB3Map8containsGsbE(seen, key)) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGUsiEE(out, key);
      }
      i = i + 2 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control33collect__blame__conversation__ids(revisions_conv_ids_json, max_conversations) {
  const arr = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(revisions_conv_ids_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = arr.len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0 && out.len < max_conversations) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      const _bind$2 = arr.buf[i];
      if (_bind$2.$tag === 5) {
        const _Array = _bind$2;
        const _ids = _Array._0;
        const _bind$3 = _ids.len;
        const _bind$4 = _ids.buf;
        let _tmp$2 = 0;
        while (true) {
          const _ = _tmp$2;
          if (_ < _bind$3) {
            const item = _bind$4[_];
            if (out.len >= max_conversations) {
              break;
            }
            if (item.$tag === 4) {
              const _String = item;
              const _id = _String._0;
              if (!_M0MPB3Map8containsGsbE(seen, _id)) {
                _M0MPB3Map3setGsbE(seen, _id, true);
                _M0MPC15array5Array4pushGUsiEE(out, _id);
              }
            }
            _tmp$2 = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__input(has_before, has_after, has_parent, parent_is_null, has_access_mode, has_access_list, access_list_len, actor_role, effective_access_mode) {
  if (has_before && has_after) {
    return _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6recordS4023;
  }
  const reposition = has_parent || (has_after || has_before);
  const admin = actor_role === "owner" || actor_role === "admin";
  if (reposition && (parent_is_null && !admin)) {
    return _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6recordS4026;
  }
  if ((has_access_mode || has_access_list) && !admin) {
    return new _M0TP37xmatrix7db__mbt22page__message__control20PageUpdateValidation(false, reposition, "", _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4027, 403, _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4028);
  }
  let _tmp;
  const _p = "open";
  if (!(effective_access_mode === _p)) {
    const _p$2 = "restricted";
    _tmp = !(effective_access_mode === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return new _M0TP37xmatrix7db__mbt22page__message__control20PageUpdateValidation(false, reposition, "", _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4029, 400, _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4030);
  }
  if (has_access_list && access_list_len > 500) {
    return new _M0TP37xmatrix7db__mbt22page__message__control20PageUpdateValidation(false, reposition, "", _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4031, 400, _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__inputN6constrS4032);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control20PageUpdateValidation(true, reposition, effective_access_mode, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycle(ancestor_ids, page_id, max_depth) {
  if (_M0FP37xmatrix7db__mbt22page__message__control20fixed__str__contains(ancestor_ids, page_id)) {
    return _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6recordS4046;
  }
  if (ancestor_ids.length > max_depth) {
    return new _M0TP37xmatrix7db__mbt22page__message__control22PageDocumentValidation(false, _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycleN6constrS4047, 409, undefined);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22PageDocumentValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transition(gate_status, row_exists, currently_published, current_public_history, has_current_public_slug, has_requested_published, requested_published, has_requested_public_history, requested_public_history, has_slug_update) {
  if (gate_status === 404) {
    return new _M0TP37xmatrix7db__mbt22page__message__control15PagePublishPlan(false, false, false, false, false, _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6constrS4051, 404, undefined);
  }
  if (gate_status === 409) {
    return _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6recordS4054;
  }
  const next_published = has_requested_published ? requested_published : row_exists && currently_published;
  if (has_requested_public_history && (requested_public_history && !next_published)) {
    return _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transitionN6recordS4057;
  }
  const next_public_history = !next_published ? false : has_requested_public_history ? requested_public_history : current_public_history;
  const lock_initial_slug = row_exists && (!currently_published && (next_published && (!has_slug_update && !has_current_public_slug)));
  return new _M0TP37xmatrix7db__mbt22page__message__control15PagePublishPlan(true, next_published, next_public_history, has_slug_update || lock_initial_slug, lock_initial_slug, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control18code__point__count(s) {
  const len = s.length;
  let count = 0;
  let i = 0;
  while (true) {
    if (i < len) {
      const _tmp = i;
      const c = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
      if (c >= 55296 && (c <= 56319 && (i + 1 | 0) < len)) {
        const _tmp$2 = i + 1 | 0;
        const next = _tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob();
        if (next >= 56320 && next <= 57343) {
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
function _M0FP37xmatrix7db__mbt22page__message__control12collapse__ws(s) {
  const len = s.length;
  const buf = _M0MPB13StringBuilder21StringBuilder_2einner(len);
  let in_ws = true;
  let pending_space = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix7db__mbt22page__message__control10is__js__ws(c)) {
        if (!in_ws) {
          pending_space = true;
        }
        in_ws = true;
      } else {
        if (pending_space) {
          _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
          pending_space = false;
        }
        const _p = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(s, i, i + 1 | 0);
        buf.val = `${buf.val}${_p}`;
        in_ws = false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return buf.val;
}
function _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summary(summary, base_revision) {
  const text = _M0FP37xmatrix7db__mbt22page__message__control12collapse__ws(summary);
  if (text.length === 0 || _M0FP37xmatrix7db__mbt22page__message__control18code__point__count(text) > 240) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6recordS4088;
  }
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(base_revision) || base_revision < 1) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summaryN6recordS4091;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(true, text, false, "", "", undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summary(summary, revision, has_result, result_kind, result_text, allowed_kinds) {
  const text = _M0FP37xmatrix7db__mbt22page__message__control12collapse__ws(summary);
  if (text.length === 0 || (_M0FP37xmatrix7db__mbt22page__message__control18code__point__count(text) > 240 || (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(revision) || revision < 1))) {
    return _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6recordS4097;
  }
  if (has_result) {
    const norm_result = _M0FP37xmatrix7db__mbt22page__message__control12collapse__ws(result_text);
    if (!_M0FP37xmatrix7db__mbt22page__message__control20fixed__str__contains(allowed_kinds, result_kind) || (norm_result.length === 0 || _M0FP37xmatrix7db__mbt22page__message__control18code__point__count(norm_result) > 240)) {
      return _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summaryN6recordS4100;
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(true, text, true, result_kind, norm_result, undefined, 200, undefined);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control21PageSummaryValidation(true, text, false, "", "", undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control40compute__summary__result__from__revision(previous_revision, revision) {
  if (previous_revision === undefined) {
    return revision - 1;
  } else {
    const _Some = previous_revision;
    const _s = _Some;
    return _M0FP37xmatrix7db__mbt22page__message__control18is__nonneg__digits(_s) ? _M0FP37xmatrix7db__mbt22page__message__control16parse__uint__str(_s) : revision - 1;
  }
}
function _M0FP37xmatrix7db__mbt22page__message__control24clamp__page__list__limit(raw_limit, has_limit, default_val, min_val, max_val) {
  let base;
  if (!has_limit || raw_limit !== raw_limit) {
    base = default_val;
  } else {
    const t = _M0MPC16double6Double7to__int(_M0MPC16double6Double5trunc(raw_limit));
    base = t === 0 ? default_val : t;
  }
  return base < min_val ? min_val : base > max_val ? max_val : base;
}
function _M0FP37xmatrix7db__mbt22page__message__control33validate__human__revision__action(principal_kind, human_error_code, revision, trunc_first, invalid_msg) {
  const _p = "user";
  if (!(principal_kind === _p)) {
    return new _M0TP37xmatrix7db__mbt22page__message__control22PageRevisionValidation(false, 0, human_error_code, 403, undefined);
  }
  const v = trunc_first ? _M0MPC16double6Double5trunc(revision) : revision;
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(v) || v < 1) {
    return new _M0TP37xmatrix7db__mbt22page__message__control22PageRevisionValidation(false, 0, _M0FP37xmatrix7db__mbt22page__message__control33validate__human__revision__actionN6constrS4123, 400, invalid_msg);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22PageRevisionValidation(true, v, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control32is__open__to__every__member__map(by_id, page_id, max_depth) {
  let cur = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, page_id);
  let depth = 0;
  while (true) {
    const _bind = cur;
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _row = _Some;
      if (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "access_mode", "") === "restricted" || depth > max_depth) {
        return false;
      }
      depth = depth + 1 | 0;
      const _bind$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_row, "parent_page_id");
      let _tmp;
      if (_bind$2 === undefined) {
        _tmp = undefined;
      } else {
        const _Some$2 = _bind$2;
        const _pid = _Some$2;
        _tmp = _pid.length > 0 ? _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, _pid) : undefined;
      }
      cur = _tmp;
      continue;
    }
  }
  return _M0MPB3Map8containsGsRPB3MapGsRPC14json4JsonEE(by_id, page_id);
}
function _M0FP37xmatrix7db__mbt22page__message__control41filter__personal__restricted__pages__json(rows_json, cutoff_ms, limit, max_depth, unnamed_title) {
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json);
  let rows;
  if (_bind === undefined) {
    return "[]";
  } else {
    const _Some = _bind;
    rows = _Some;
  }
  const _bind$2 = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$2, 0, 0), undefined);
  const objs = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$3 = rows.len;
  const _bind$4 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", "");
        if (pid.length > 0) {
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, pid, _m);
          _M0MPC15array5Array4pushGUsiEE(objs, _m);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const filtered = new _M0TPB5ArrayGUdRPB3MapGsRPC14json4JsonEEE([], 0);
  const _bind$5 = objs.len;
  const _bind$6 = objs.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const row = _bind$6[_];
      const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "page_id", "");
      const updated_ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "updated_ms"), 0);
      if (!_M0FP37xmatrix7db__mbt22page__message__control32is__open__to__every__member__map(by_id, pid, max_depth) && updated_ms >= cutoff_ms) {
        _M0MPC15array5Array4pushGUsiEE(filtered, { _0: updated_ms, _1: row });
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUsiEE(filtered, (a, b) => b._0 > a._0 ? 1 : b._0 < a._0 ? -1 : 0);
  const cap = filtered.len < limit ? filtered.len : limit;
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < cap) {
      if (i < 0 || i >= filtered.len) {
        $panic();
      }
      const row = filtered.buf[i]._1;
      const raw_title = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "title", ""));
      const raw_summary = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "summary", ""));
      const head_rev = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "head_revision"), 1);
      const _bind$7 = [];
      const entry = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
      const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "page_id", "");
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "pageId", new _M0DTPC14json4Json6String(_p));
      const _p$2 = raw_title.length > 0 ? raw_title : unnamed_title;
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "title", new _M0DTPC14json4Json6String(_p$2));
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "summary", raw_summary.length > 0 ? new _M0DTPC14json4Json6String(raw_summary) : _M0DTPC14json4Json4Null__);
      const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "updated_at", "");
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "updatedAt", new _M0DTPC14json4Json6String(_p$3));
      const _p$4 = head_rev >= 1 ? head_rev : 1;
      const _p$5 = undefined;
      _M0MPB3Map3setGsRPC14json4JsonE(entry, "headRevision", new _M0DTPC14json4Json6Number(_p$4, _p$5));
      _M0MPC15array5Array4pushGUsiEE(out, new _M0DTPC14json4Json6Object(entry));
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control29plan__briefing__changes__jsonN11build__pathS4181(_env, pid) {
  const unnamed_title = _env._1;
  const by_id = _env._0;
  const titles = new _M0TPB5ArrayGsE([], 0);
  let cur = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, pid);
  let depth = 0;
  while (true) {
    const _bind = cur;
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _r = _Some;
      if (depth < 64) {
        const _bind$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_r, "title");
        let t;
        if (_bind$2 === undefined) {
          t = unnamed_title;
        } else {
          const _Some$2 = _bind$2;
          t = _Some$2;
        }
        _M0MPC15array5Array4pushGUsiEE(titles, t);
        depth = depth + 1 | 0;
        const _bind$3 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_r, "parent_page_id");
        let _tmp;
        if (_bind$3 === undefined) {
          _tmp = undefined;
        } else {
          const _Some$2 = _bind$3;
          const _parent_id = _Some$2;
          _tmp = _parent_id.length > 0 ? _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, _parent_id) : undefined;
        }
        cur = _tmp;
        continue;
      } else {
        break;
      }
    }
  }
  const rev = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp = titles.len - 1 | 0;
  while (true) {
    const i = _tmp;
    if (i >= 0) {
      if (i < 0 || i >= titles.len) {
        $panic();
      }
      const _p = titles.buf[i];
      _M0MPC15array5Array4pushGUsiEE(rev, new _M0DTPC14json4Json6String(_p));
      _tmp = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return rev;
}
function _M0FP37xmatrix7db__mbt22page__message__control29plan__briefing__changes__json(tree_json, spans_json, allowed_page_ids, has_allowed_filter, unnamed_title) {
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(tree_json);
  let tree_arr;
  if (_bind === undefined) {
    return "{\"ends\":[],\"paths\":{},\"standing\":[]}";
  } else {
    const _Some = _bind;
    tree_arr = _Some;
  }
  const allowed_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(allowed_page_ids);
  const _bind$2 = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$2, 0, 0), undefined);
  const ordered = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$3 = tree_arr.len;
  const _bind$4 = tree_arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", "");
        if (pid.length > 0 && (!has_allowed_filter || _M0MPB3Map8containsGsbE(allowed_set, pid))) {
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, pid, _m);
          _M0MPC15array5Array4pushGUsiEE(ordered, _m);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _env = { _0: by_id, _1: unnamed_title };
  const _bind$5 = [];
  const paths_map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
  const ends = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const spans_arr = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(spans_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$6 = spans_arr.len;
  const _bind$7 = spans_arr.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const item = _bind$7[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _s = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_s, "page_id", "");
        const first = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_s, "first"), 0);
        const last = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_s, "last"), 0);
        const from_rev = first - 1;
        if (from_rev >= 1) {
          const _bind$8 = [];
          const e = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(e, "pageId", new _M0DTPC14json4Json6String(pid));
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(e, "revision", new _M0DTPC14json4Json6Number(from_rev, _p));
          _M0MPC15array5Array4pushGUsiEE(ends, new _M0DTPC14json4Json6Object(e));
        }
        if (last >= 1) {
          const _bind$8 = [];
          const e = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(e, "pageId", new _M0DTPC14json4Json6String(pid));
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(e, "revision", new _M0DTPC14json4Json6Number(last, _p));
          _M0MPC15array5Array4pushGUsiEE(ends, new _M0DTPC14json4Json6Object(e));
        }
        if (!_M0MPB3Map8containsGsRPC14json4JsonE(paths_map, pid)) {
          const _p = _M0FP37xmatrix7db__mbt22page__message__control29plan__briefing__changes__jsonN11build__pathS4181(_env, pid);
          _M0MPB3Map3setGsRPC14json4JsonE(paths_map, pid, new _M0DTPC14json4Json5Array(_p));
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const standing = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$8 = ordered.len;
  const _bind$9 = ordered.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$8) {
      const row = _bind$9[_];
      const _bind$10 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "summary");
      if (_bind$10 === undefined) {
      } else {
        const _Some = _bind$10;
        const _summary = _Some;
        if (_summary.length > 0) {
          const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "page_id", "");
          const _bind$11 = [];
          const st = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$11, 0, 0), undefined);
          const _p = _M0FP37xmatrix7db__mbt22page__message__control29plan__briefing__changes__jsonN11build__pathS4181(_env, pid);
          _M0MPB3Map3setGsRPC14json4JsonE(st, "path", new _M0DTPC14json4Json5Array(_p));
          _M0MPB3Map3setGsRPC14json4JsonE(st, "summary", new _M0DTPC14json4Json6String(_summary));
          _M0MPC15array5Array4pushGUsiEE(standing, new _M0DTPC14json4Json6Object(st));
        }
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$10 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "ends", new _M0DTPC14json4Json5Array(ends));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "paths", new _M0DTPC14json4Json6Object(paths_map));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "standing", new _M0DTPC14json4Json5Array(standing));
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res);
}
function _M0FP37xmatrix7db__mbt22page__message__control38plan__dream__snapshot__selection__json(tree_json, max_pages, max_depth) {
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(tree_json);
  let arr;
  if (_bind === undefined) {
    return "{\"selectedIds\":[],\"parentIds\":[]}";
  } else {
    const _Some = _bind;
    arr = _Some;
  }
  const _bind$2 = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$2, 0, 0), undefined);
  const objs = new _M0TPB5ArrayGRPB3MapGsRPC14json4JsonEE([], 0);
  const _bind$3 = arr.len;
  const _bind$4 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", "");
        if (pid.length > 0) {
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, pid, _m);
          _M0MPC15array5Array4pushGUsiEE(objs, _m);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const open_rows = new _M0TPB5ArrayGUdsEE([], 0);
  const _bind$5 = [];
  const parent_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$5, 0, 0), undefined);
  const parent_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = objs.len;
  const _bind$7 = objs.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const row = _bind$7[_];
      const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "page_id", "");
      if (_M0FP37xmatrix7db__mbt22page__message__control32is__open__to__every__member__map(by_id, pid, max_depth)) {
        _M0MPC15array5Array4pushGUsiEE(open_rows, { _0: _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(row, "updated_ms"), 0), _1: pid });
        const _bind$8 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "parent_page_id");
        if (_bind$8 === undefined) {
        } else {
          const _Some = _bind$8;
          const _parent = _Some;
          if (_parent.length > 0 && !_M0MPB3Map8containsGsbE(parent_seen, _parent)) {
            _M0MPB3Map3setGsbE(parent_seen, _parent, true);
            _M0MPC15array5Array4pushGUsiEE(parent_ids, new _M0DTPC14json4Json6String(_parent));
          }
        }
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUsiEE(open_rows, (a, b) => b._0 > a._0 ? 1 : b._0 < a._0 ? -1 : 0);
  const cap = open_rows.len < max_pages ? open_rows.len : max_pages;
  const selected_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < cap) {
      if (i < 0 || i >= open_rows.len) {
        $panic();
      }
      const _p = open_rows.buf[i]._1;
      _M0MPC15array5Array4pushGUsiEE(selected_ids, new _M0DTPC14json4Json6String(_p));
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "selectedIds", new _M0DTPC14json4Json5Array(selected_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "parentIds", new _M0DTPC14json4Json5Array(parent_ids));
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res);
}
function _M0FP37xmatrix7db__mbt22page__message__control35collect__spent__one__shot__programs(terminal_names, present_names) {
  const present = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(present_names);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < terminal_names.length) {
      const name = i >>> 0 < terminal_names.length ? terminal_names[i] : $oob();
      if (_M0MPB3Map8containsGsbE(present, name)) {
        _M0MPC15array5Array4pushGUsiEE(out, name);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUsiEE(out, (a, b) => _M0IPC16string6StringPB7Compare7compare(a, b));
  return _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control17str__starts__with(s, prefix) {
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
function _M0FP37xmatrix7db__mbt22page__message__control35evaluate__pull__request__page__plan(pages_json, page_id, block_id, max_depth) {
  const arr = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(pages_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind, 0, 0), undefined);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", "");
        if (pid.length > 0) {
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, pid, _m);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const restricted = !_M0FP37xmatrix7db__mbt22page__message__control32is__open__to__every__member__map(by_id, page_id, max_depth);
  const _bind$4 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, page_id);
  if (_bind$4 === undefined) {
    return new _M0TP37xmatrix7db__mbt22page__message__control19PullRequestPagePlan(false, false, false, restricted, false, undefined, undefined, undefined);
  } else {
    const _Some = _bind$4;
    const _page = _Some;
    const is_blocks = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_page, "storage_mode", "") === "blocks";
    const stored_title = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_page, "title");
    let has_title;
    if (stored_title === undefined) {
      has_title = false;
    } else {
      const _Some$2 = stored_title;
      const _t = _Some$2;
      has_title = _t.length > 0;
    }
    let is_section_hash;
    if (block_id === undefined) {
      is_section_hash = false;
    } else {
      const _Some$2 = block_id;
      const _b = _Some$2;
      is_section_hash = _M0FP37xmatrix7db__mbt22page__message__control17str__starts__with(_b, "section:");
    }
    const needs_body = is_section_hash || !has_title && is_blocks;
    const _bind$5 = _M0MPB3Map3getGsRPC14json4JsonE(_page, "published_at");
    let has_published;
    if (_bind$5 === undefined) {
      has_published = false;
    } else {
      const _Some$2 = _bind$5;
      const _x = _Some$2;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        has_published = _s.length > 0;
      } else {
        has_published = false;
      }
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control19PullRequestPagePlan(true, needs_body, is_blocks, restricted, has_published && !restricted, _M0FP37xmatrix7db__mbt22page__message__control6j__str(_page, "public_id"), _M0FP37xmatrix7db__mbt22page__message__control6j__str(_page, "public_slug"), stored_title);
  }
}
function _M0FP37xmatrix7db__mbt22page__message__control15is__public__map(by_id, page_id, max_depth) {
  const _bind = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, page_id);
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    const _row = _Some;
    const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(_row, "published_at");
    if (_bind$2 === undefined) {
      return false;
    } else {
      const _Some$2 = _bind$2;
      const _x = _Some$2;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _s.length > 0 && _M0FP37xmatrix7db__mbt22page__message__control32is__open__to__every__member__map(by_id, page_id, max_depth);
      } else {
        return false;
      }
    }
  }
}
function _M0FP37xmatrix7db__mbt22page__message__control20shared__through__map(by_id, page_id, guest_set, max_depth) {
  if (guest_set.size === 0) {
    return undefined;
  }
  let cur = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, page_id);
  let depth = 0;
  while (true) {
    const _bind = cur;
    if (_bind === undefined) {
      break;
    } else {
      const _Some = _bind;
      const _row = _Some;
      if (depth <= max_depth) {
        const cid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "page_id", "");
        if (_M0MPB3Map8containsGsbE(guest_set, cid)) {
          return cid;
        }
        if (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "access_mode", "") === "restricted") {
          return undefined;
        }
        depth = depth + 1 | 0;
        const _bind$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_row, "parent_page_id");
        let _tmp;
        if (_bind$2 === undefined) {
          _tmp = undefined;
        } else {
          const _Some$2 = _bind$2;
          const _pid = _Some$2;
          _tmp = _pid.length > 0 ? _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, _pid) : undefined;
        }
        cur = _tmp;
        continue;
      } else {
        break;
      }
    }
  }
  return undefined;
}
function _M0FP37xmatrix7db__mbt22page__message__control31resolve__shared__read__audience(rows_json, page_id, member_page_ids, guest_page_ids, max_depth) {
  const arr = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind, 0, 0), undefined);
  const all_ids = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", "");
        if (pid.length > 0) {
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, pid, _m);
          _M0MPC15array5Array4pushGUsiEE(all_ids, pid);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const member_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(member_page_ids);
  const guest_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(guest_page_ids);
  const target_shared = _M0FP37xmatrix7db__mbt22page__message__control20shared__through__map(by_id, page_id, guest_set, max_depth);
  const audience = _M0FP37xmatrix7db__mbt22page__message__control15is__public__map(by_id, page_id, max_depth) ? "public" : _M0MPB3Map8containsGsbE(member_set, page_id) ? "member" : target_shared === undefined ? "none" : "guest";
  const visible = new _M0TPB5ArrayGsE([], 0);
  const _p = "none";
  if (!(audience === _p)) {
    const _bind$4 = all_ids.len;
    const _bind$5 = all_ids.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$4) {
        const pid = _bind$5[_];
        _L: {
          _L$2: {
            if (_M0FP37xmatrix7db__mbt22page__message__control15is__public__map(by_id, pid, max_depth)) {
              break _L$2;
            } else {
              if (_M0MPB3Map8containsGsbE(member_set, pid)) {
                break _L$2;
              } else {
                const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control20shared__through__map(by_id, pid, guest_set, max_depth);
                if (_bind$6 === undefined) {
                } else {
                  break _L$2;
                }
              }
            }
            break _L;
          }
          _M0MPC15array5Array4pushGUsiEE(visible, pid);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22SharedReadAudiencePlan(audience, target_shared, _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(visible));
}
function _M0FP37xmatrix7db__mbt22page__message__control31decide__resolve__by__public__id(rows_json, target_id, route_public_id, is_member_reader, guest_page_ids, max_depth) {
  const arr = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind, 0, 0), undefined);
  const _bind$2 = arr.len;
  const _bind$3 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", "");
        if (pid.length > 0) {
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, pid, _m);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, target_id);
  let target;
  if (_bind$4 === undefined) {
    return new _M0TP37xmatrix7db__mbt22page__message__control23ResolvePublicIdDecision(false, "", false, undefined);
  } else {
    const _Some = _bind$4;
    target = _Some;
  }
  const _bind$5 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(target, "public_id");
  if (_bind$5 === undefined) {
  } else {
    const _Some = _bind$5;
    const _pid = _Some;
    if (_pid.length > 0 && !(_pid === route_public_id)) {
      return new _M0TP37xmatrix7db__mbt22page__message__control23ResolvePublicIdDecision(false, "", false, undefined);
    }
  }
  const published = _M0FP37xmatrix7db__mbt22page__message__control15is__public__map(by_id, target_id, max_depth);
  const public_slug = _M0FP37xmatrix7db__mbt22page__message__control6j__str(target, "public_slug");
  if (is_member_reader) {
    return new _M0TP37xmatrix7db__mbt22page__message__control23ResolvePublicIdDecision(true, "member", published, public_slug);
  }
  const guest_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(guest_page_ids);
  const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control20shared__through__map(by_id, target_id, guest_set, max_depth);
  if (_bind$6 === undefined) {
  } else {
    return new _M0TP37xmatrix7db__mbt22page__message__control23ResolvePublicIdDecision(true, "guest", published, public_slug);
  }
  if (published) {
    return new _M0TP37xmatrix7db__mbt22page__message__control23ResolvePublicIdDecision(true, "public", true, public_slug);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23ResolvePublicIdDecision(false, "", false, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control28project__page__sharing__json(tree_json, page_id, people_json, guests_json, max_depth, unnamed_title) {
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(tree_json);
  let arr;
  if (_bind === undefined) {
    return undefined;
  } else {
    const _Some = _bind;
    arr = _Some;
  }
  const _bind$2 = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind$2, 0, 0), undefined);
  const _bind$3 = arr.len;
  const _bind$4 = arr.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "page_id", "");
        if (pid.length > 0) {
          _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, pid, _m);
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$5 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, page_id);
  let row;
  if (_bind$5 === undefined) {
    return undefined;
  } else {
    const _Some = _bind$5;
    row = _Some;
  }
  let restricted_by = _M0DTPC14json4Json4Null__;
  const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "parent_page_id");
  let cur;
  if (_bind$6 === undefined) {
    cur = undefined;
  } else {
    const _Some = _bind$6;
    const _pid = _Some;
    cur = _pid.length > 0 ? _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, _pid) : undefined;
  }
  let depth = 0;
  while (true) {
    const _bind$7 = cur;
    if (_bind$7 === undefined) {
      break;
    } else {
      const _Some = _bind$7;
      const _r = _Some;
      if (depth <= max_depth) {
        if (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_r, "access_mode", "") === "restricted") {
          const _bind$8 = [];
          const rb = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
          const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_r, "page_id", "");
          _M0MPB3Map3setGsRPC14json4JsonE(rb, "pageId", new _M0DTPC14json4Json6String(_p));
          const _p$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__str(_r, "title"), unnamed_title);
          _M0MPB3Map3setGsRPC14json4JsonE(rb, "title", new _M0DTPC14json4Json6String(_p$2));
          restricted_by = new _M0DTPC14json4Json6Object(rb);
          break;
        }
        depth = depth + 1 | 0;
        const _bind$8 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_r, "parent_page_id");
        let _tmp$2;
        if (_bind$8 === undefined) {
          _tmp$2 = undefined;
        } else {
          const _Some$2 = _bind$8;
          const _pid = _Some$2;
          _tmp$2 = _pid.length > 0 ? _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, _pid) : undefined;
        }
        cur = _tmp$2;
        continue;
      } else {
        break;
      }
    }
  }
  const people_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$7 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(people_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$8 = _bind$7.len;
  const _bind$9 = _bind$7.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$8) {
      const item = _bind$9[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _p = _Object._0;
        const uid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_p, "user_id", "");
        const disp = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_p, "display_name", "");
        const email = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_p, "email");
        let name;
        if (disp.length > 0) {
          name = disp;
        } else {
          if (email === undefined) {
            name = uid;
          } else {
            const _Some = email;
            const _e = _Some;
            name = _e.length > 0 ? _e : uid;
          }
        }
        const _bind$10 = [];
        const po = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(po, "userId", new _M0DTPC14json4Json6String(uid));
        const _p$2 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_p, "access", "read");
        _M0MPB3Map3setGsRPC14json4JsonE(po, "access", new _M0DTPC14json4Json6String(_p$2));
        _M0MPB3Map3setGsRPC14json4JsonE(po, "name", new _M0DTPC14json4Json6String(name));
        let _tmp$3;
        if (email === undefined) {
          _tmp$3 = _M0DTPC14json4Json4Null__;
        } else {
          const _Some = email;
          const _e = _Some;
          _tmp$3 = new _M0DTPC14json4Json6String(_e);
        }
        _M0MPB3Map3setGsRPC14json4JsonE(po, "email", _tmp$3);
        _M0MPC15array5Array4pushGUsiEE(people_out, new _M0DTPC14json4Json6Object(po));
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const guests_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$10 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(guests_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$11 = _bind$10.len;
  const _bind$12 = _bind$10.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$11) {
      const item = _bind$12[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _g = _Object._0;
        const _bind$13 = [];
        const go = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$13, 0, 0), undefined);
        const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_g, "email", "");
        _M0MPB3Map3setGsRPC14json4JsonE(go, "email", new _M0DTPC14json4Json6String(_p));
        const _p$2 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_g, "created_at", "");
        _M0MPB3Map3setGsRPC14json4JsonE(go, "invitedAt", new _M0DTPC14json4Json6String(_p$2));
        const _bind$14 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(_g, "opened_at");
        let _tmp$4;
        if (_bind$14 === undefined) {
          _tmp$4 = _M0DTPC14json4Json4Null__;
        } else {
          const _Some = _bind$14;
          const _s = _Some;
          _tmp$4 = new _M0DTPC14json4Json6String(_s);
        }
        _M0MPB3Map3setGsRPC14json4JsonE(go, "openedAt", _tmp$4);
        _M0MPC15array5Array4pushGUsiEE(guests_out, new _M0DTPC14json4Json6Object(go));
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const open_to_all = _M0FP37xmatrix7db__mbt22page__message__control7j__bool(row, "openToAll");
  const _bind$13 = _M0MPB3Map3getGsRPC14json4JsonE(row, "published_at");
  let has_published;
  if (_bind$13 === undefined) {
    has_published = false;
  } else {
    const _Some = _bind$13;
    const _x = _Some;
    if (_x.$tag === 4) {
      const _String = _x;
      const _s = _String._0;
      has_published = _s.length > 0;
    } else {
      has_published = false;
    }
  }
  const published = has_published && open_to_all;
  const _bind$14 = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$14, 0, 0), undefined);
  const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(row, "access_mode", "open");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "accessMode", new _M0DTPC14json4Json6String(_p));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "restrictedBy", restricted_by);
  _M0MPB3Map3setGsRPC14json4JsonE(out, "people", new _M0DTPC14json4Json5Array(people_out));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "guests", new _M0DTPC14json4Json5Array(guests_out));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "published", published ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  const _bind$15 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "public_id");
  let _tmp$4;
  if (_bind$15 === undefined) {
    _tmp$4 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$15;
    const _s = _Some;
    _tmp$4 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "publicId", _tmp$4);
  const _bind$16 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(row, "public_slug");
  let _tmp$5;
  if (_bind$16 === undefined) {
    _tmp$5 = _M0DTPC14json4Json4Null__;
  } else {
    const _Some = _bind$16;
    const _s = _Some;
    _tmp$5 = new _M0DTPC14json4Json6String(_s);
  }
  _M0MPB3Map3setGsRPC14json4JsonE(out, "publicSlug", _tmp$5);
  const _p$2 = published && _M0FP37xmatrix7db__mbt22page__message__control7j__bool(row, "public_history_enabled");
  _M0MPB3Map3setGsRPC14json4JsonE(out, "publicHistoryEnabled", _p$2 ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__);
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control16ascii__to__lower(s) {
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
        const _p = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(s, i, i + 1 | 0);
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
function _M0FP37xmatrix7db__mbt22page__message__control23is__valid__guest__email(raw) {
  const email = _M0FP37xmatrix7db__mbt22page__message__control16ascii__to__lower(_M0FP37xmatrix7db__mbt22page__message__control8trim__js(raw));
  const len = email.length;
  if (len < 3 || len > 320) {
    return undefined;
  }
  let at_pos = -1;
  let dot_after_at = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < len) {
      const c = i >>> 0 < email.length ? email.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix7db__mbt22page__message__control10is__js__ws(c)) {
        return undefined;
      }
      if (c === 64) {
        if (at_pos >= 0) {
          return undefined;
        }
        at_pos = i;
      } else {
        if (c === 46 && at_pos >= 0) {
          dot_after_at = i;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (at_pos <= 0 || (dot_after_at <= (at_pos + 1 | 0) || dot_after_at >= (len - 1 | 0))) {
    return undefined;
  }
  return email;
}
function _M0FP37xmatrix7db__mbt22page__message__control30validate__guest__emails__batch(raw_emails, is_array, max_per_request) {
  if (!is_array || (raw_emails.length === 0 || raw_emails.length > max_per_request)) {
    return new _M0TP37xmatrix7db__mbt22page__message__control25GuestEmailBatchValidation(false, [], _M0FP37xmatrix7db__mbt22page__message__control30validate__guest__emails__batchN6constrS4523, 400, `share with 1 to ${_M0MPC13int3Int18to__string_2einner(max_per_request, 10)} addresses at once`);
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < raw_emails.length) {
      const raw = i >>> 0 < raw_emails.length ? raw_emails[i] : $oob();
      const _bind$2 = _M0FP37xmatrix7db__mbt22page__message__control23is__valid__guest__email(raw);
      if (_bind$2 === undefined) {
        return new _M0TP37xmatrix7db__mbt22page__message__control25GuestEmailBatchValidation(false, [], _M0FP37xmatrix7db__mbt22page__message__control30validate__guest__emails__batchN6constrS4524, 400, `${_M0FP37xmatrix7db__mbt22page__message__control10slice__str(raw, 0, 320)} is not an email address`);
      } else {
        const _Some = _bind$2;
        const _email = _Some;
        if (!_M0MPB3Map8containsGsbE(seen, _email)) {
          _M0MPB3Map3setGsbE(seen, _email, true);
          _M0MPC15array5Array4pushGUsiEE(out, _email);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control25GuestEmailBatchValidation(true, _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(out), undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control29is__valid__page__link__source(source) {
  return source === "jev" || (source === "reference" || (source === "manual" || source === "migration"));
}
function _M0FP37xmatrix7db__mbt22page__message__control21is__ascii__hex__lower(c) {
  return c >= 48 && c <= 57 || c >= 97 && c <= 102;
}
function _M0FP37xmatrix7db__mbt22page__message__control29is__uuid__lower__or__dash__36(s) {
  if (s.length !== 36) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 36) {
      const c = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!(_M0FP37xmatrix7db__mbt22page__message__control21is__ascii__hex__lower(c) || c === 45)) {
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
function _M0FP37xmatrix7db__mbt22page__message__control28filter__link__reference__ids(page_ids, short_page_ids) {
  const direct_dedup = _M0FP37xmatrix7db__mbt22page__message__control15dedupe__strings(page_ids);
  const direct = new _M0TPB5ArrayGsE([], 0);
  const _bind = direct_dedup.len;
  const _bind$2 = direct_dedup.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const id = _bind$2[_];
      if (_M0FP37xmatrix7db__mbt22page__message__control29is__uuid__lower__or__dash__36(id)) {
        _M0MPC15array5Array4pushGUsiEE(direct, id);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const short_dedup = _M0FP37xmatrix7db__mbt22page__message__control15dedupe__strings(short_page_ids);
  const short_cap = short_dedup.len < 10 ? short_dedup.len : 10;
  const short_out = new _M0TPB5ArrayGsE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < short_cap) {
      if (i < 0 || i >= short_dedup.len) {
        $panic();
      }
      _M0MPC15array5Array4pushGUsiEE(short_out, short_dedup.buf[i]);
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control25LinkReferenceFilterResult(_M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(direct), _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(short_out));
}
function _M0FP37xmatrix7db__mbt22page__message__control26merge__unique__capped__ids(first, second, cap) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < first.length && out.len < cap) {
      const id = i >>> 0 < first.length ? first[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPB3Map3setGsbE(seen, id, true);
        _M0MPC15array5Array4pushGUsiEE(out, id);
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
    if (i < second.length && out.len < cap) {
      const id = i >>> 0 < second.length ? second[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, id)) {
        _M0MPB3Map3setGsbE(seen, id, true);
        _M0MPC15array5Array4pushGUsiEE(out, id);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__query(has_page_id, has_conversation_id) {
  if (has_page_id === has_conversation_id) {
    return _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__queryN6recordS4571;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control24PageLinksQueryValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control28plan__comment__update__guard(has_status, principal_kind, has_run_proof) {
  return new _M0TP37xmatrix7db__mbt22page__message__control22CommentUpdateGuardPlan(has_status, principal_kind === "agent" && has_run_proof);
}
function _M0FP37xmatrix7db__mbt22page__message__control41project__public__history__revisions__json(head_revision, rows_json) {
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = rows.len;
  const _bind$2 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const item = _bind$2[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _row = _Object._0;
        const authors_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$3 = _M0FP37xmatrix7db__mbt22page__message__control6j__arr(_row, "authors_json");
        if (_bind$3 === undefined) {
        } else {
          const _Some = _bind$3;
          const _authors = _Some;
          const _bind$4 = _authors.len;
          const _bind$5 = _authors.buf;
          let _tmp$2 = 0;
          while (true) {
            const _$2 = _tmp$2;
            if (_$2 < _bind$4) {
              const a = _bind$5[_$2];
              if (a.$tag === 6) {
                const _Object$2 = a;
                const _am = _Object$2._0;
                const kind = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_am, "kind", "");
                const label = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_am, "label", "");
                const _bind$6 = [];
                const ao = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined);
                _M0MPB3Map3setGsRPC14json4JsonE(ao, "kind", new _M0DTPC14json4Json6String(kind));
                const _p = `${kind}:${label}`;
                _M0MPB3Map3setGsRPC14json4JsonE(ao, "id", new _M0DTPC14json4Json6String(_p));
                _M0MPB3Map3setGsRPC14json4JsonE(ao, "label", new _M0DTPC14json4Json6String(label));
                _M0MPC15array5Array4pushGUsiEE(authors_out, new _M0DTPC14json4Json6Object(ao));
              }
              _tmp$2 = _$2 + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        const _bind$4 = [];
        const ro = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
        const _p = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_row, "revision"), 0);
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(ro, "revision", new _M0DTPC14json4Json6Number(_p, _p$2));
        const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "kind", "edit");
        _M0MPB3Map3setGsRPC14json4JsonE(ro, "kind", new _M0DTPC14json4Json6String(_p$3));
        _M0MPB3Map3setGsRPC14json4JsonE(ro, "authors", new _M0DTPC14json4Json5Array(authors_out));
        const _p$4 = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        _M0MPB3Map3setGsRPC14json4JsonE(ro, "conversationIds", new _M0DTPC14json4Json5Array(_p$4));
        const _bind$5 = _M0FP37xmatrix7db__mbt22page__message__control6j__num(_row, "based_on_revision");
        let _tmp$2;
        if (_bind$5.$tag === 1) {
          const _Some = _bind$5;
          const _n = _Some._0;
          const _p$5 = undefined;
          _tmp$2 = new _M0DTPC14json4Json6Number(_n, _p$5);
        } else {
          _tmp$2 = _M0DTPC14json4Json4Null__;
        }
        _M0MPB3Map3setGsRPC14json4JsonE(ro, "basedOnRevision", _tmp$2);
        const _p$5 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "created_at", "");
        _M0MPB3Map3setGsRPC14json4JsonE(ro, "createdAt", new _M0DTPC14json4Json6String(_p$5));
        _M0MPC15array5Array4pushGUsiEE(out, new _M0DTPC14json4Json6Object(ro));
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _p = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(res, "headRevision", new _M0DTPC14json4Json6Number(head_revision, _p));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "revisions", new _M0DTPC14json4Json5Array(out));
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res);
}
function _M0FP37xmatrix7db__mbt22page__message__control33assemble__agents__on__pages__jsonN11track__pageS4610(_env, pid) {
  const page_order = _env._1;
  const page_seen = _env._0;
  if (!_M0MPB3Map8containsGsbE(page_seen, pid)) {
    _M0MPB3Map3setGsbE(page_seen, pid, true);
    _M0MPC15array5Array4pushGUsiEE(page_order, pid);
    return;
  } else {
    return;
  }
}
function _M0FP37xmatrix7db__mbt22page__message__control33assemble__agents__on__pages__json(rows_json, open_discussions_json, readable_ids, presence_json) {
  const readable = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(readable_ids);
  const _bind = [];
  const discussions_by_page = _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(_bind, 0, 0), undefined);
  const page_order = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = [];
  const page_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const _env = { _0: page_seen, _1: page_order };
  const _bind$3 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(open_discussions_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const item = _bind$5[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _row = _Object._0;
        const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "page_id", "");
        if (_M0MPB3Map8containsGsbE(readable, pid)) {
          const cid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "conversation_id", "");
          const _bind$6 = _M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(discussions_by_page, pid);
          let list;
          if (_bind$6 === undefined) {
            const l = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(discussions_by_page, pid, l);
            list = l;
          } else {
            const _Some = _bind$6;
            list = _Some;
          }
          _M0MPC15array5Array4pushGUsiEE(list, new _M0DTPC14json4Json6String(cid));
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _tmp$2 = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(presence_json);
  const _bind$6 = [];
  const presence_map = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$6, 0, 0), undefined));
  const _bind$7 = [];
  const agents_by_page = _M0MPB3Map3MapGsRPB5ArrayGRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB5ArrayGRPC14json4JsonEEE(_bind$7, 0, 0), undefined);
  const _bind$8 = [];
  const sectioned_set = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$8, 0, 0), undefined);
  const sectioned_ids = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$9 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$10 = _bind$9.len;
  const _bind$11 = _bind$9.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$10) {
      const item = _bind$11[_];
      _L: {
        if (item.$tag === 6) {
          const _Object = item;
          const _row = _Object._0;
          const pid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "page_id", "");
          if (!_M0MPB3Map8containsGsbE(readable, pid)) {
            break _L;
          }
          const cid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "conversation_id", "");
          const seen_ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_row, "last_seen_ms"), 0);
          const block_id = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "block_id", "");
          const activity = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "source", "") === "edit" ? "editing" : "viewing";
          const _bind$12 = _M0FP37xmatrix7db__mbt22page__message__control6j__arr(presence_map, cid);
          if (_bind$12 === undefined) {
          } else {
            const _Some = _bind$12;
            const _p_list = _Some;
            const _bind$13 = _p_list.len;
            const _bind$14 = _p_list.buf;
            let _tmp$4 = 0;
            while (true) {
              const _$2 = _tmp$4;
              if (_$2 < _bind$13) {
                const p_item = _bind$14[_$2];
                _L$2: {
                  if (p_item.$tag === 6) {
                    const _Object$2 = p_item;
                    const _pm = _Object$2._0;
                    const conn_ms = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_pm, "connectedAtMs"), 0);
                    if (conn_ms > seen_ms) {
                      break _L$2;
                    }
                    const _bind$15 = [];
                    const agent = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
                    const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_pm);
                    while (true) {
                      const _bind$16 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
                      if (_bind$16 === undefined) {
                        break;
                      } else {
                        const _Some$2 = _bind$16;
                        const _x = _Some$2;
                        const _k = _x._0;
                        const _v = _x._1;
                        let _tmp$5;
                        const _p = "connectedAt";
                        if (!(_k === _p)) {
                          const _p$2 = "connectedAtMs";
                          _tmp$5 = !(_k === _p$2);
                        } else {
                          _tmp$5 = false;
                        }
                        if (_tmp$5) {
                          _M0MPB3Map3setGsRPC14json4JsonE(agent, _k, _v);
                        }
                        continue;
                      }
                    }
                    _M0MPB3Map3setGsRPC14json4JsonE(agent, "conversationId", new _M0DTPC14json4Json6String(cid));
                    _M0MPB3Map3setGsRPC14json4JsonE(agent, "activity", new _M0DTPC14json4Json6String(activity));
                    _M0MPB3Map3setGsRPC14json4JsonE(agent, "blockId", new _M0DTPC14json4Json6String(block_id));
                    const _bind$16 = _M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(agents_by_page, pid);
                    let list;
                    if (_bind$16 === undefined) {
                      const l = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
                      _M0MPB3Map3setGsRPB5ArrayGRPC14json4JsonEE(agents_by_page, pid, l);
                      list = l;
                    } else {
                      const _Some$2 = _bind$16;
                      list = _Some$2;
                    }
                    _M0MPC15array5Array4pushGUsiEE(list, new _M0DTPC14json4Json6Object(agent));
                    _M0FP37xmatrix7db__mbt22page__message__control33assemble__agents__on__pages__jsonN11track__pageS4610(_env, pid);
                    if (block_id.length > 0 && !_M0MPB3Map8containsGsbE(sectioned_set, pid)) {
                      _M0MPB3Map3setGsbE(sectioned_set, pid, true);
                      _M0MPC15array5Array4pushGUsiEE(sectioned_ids, new _M0DTPC14json4Json6String(pid));
                    }
                  }
                  break _L$2;
                }
                _tmp$4 = _$2 + 1 | 0;
                continue;
              } else {
                break;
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
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(discussions_by_page);
  while (true) {
    const _bind$12 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$12 === undefined) {
      break;
    } else {
      const _Some = _bind$12;
      const _x = _Some;
      const _pid = _x._0;
      _M0FP37xmatrix7db__mbt22page__message__control33assemble__agents__on__pages__jsonN11track__pageS4610(_env, _pid);
      continue;
    }
  }
  const pages_out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$12 = [];
  const all_discussions_seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$12, 0, 0), undefined);
  const all_discussions = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$13 = page_order.len;
  const _bind$14 = page_order.buf;
  let _tmp$4 = 0;
  while (true) {
    const _ = _tmp$4;
    if (_ < _bind$13) {
      const pid = _bind$14[_];
      const _bind$15 = [];
      const po = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(po, "pageId", new _M0DTPC14json4Json6String(pid));
      const _p = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(agents_by_page, pid), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      _M0MPB3Map3setGsRPC14json4JsonE(po, "agents", new _M0DTPC14json4Json5Array(_p));
      const discs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0MPB3Map3getGsRPB5ArrayGRPC14json4JsonEE(discussions_by_page, pid), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
      _M0MPB3Map3setGsRPC14json4JsonE(po, "discussions", new _M0DTPC14json4Json5Array(discs));
      const _bind$16 = discs.len;
      const _bind$17 = discs.buf;
      let _tmp$5 = 0;
      while (true) {
        const _$2 = _tmp$5;
        if (_$2 < _bind$16) {
          const d = _bind$17[_$2];
          if (d.$tag === 4) {
            const _String = d;
            const _s = _String._0;
            if (!_M0MPB3Map8containsGsbE(all_discussions_seen, _s)) {
              _M0MPB3Map3setGsbE(all_discussions_seen, _s, true);
              _M0MPC15array5Array4pushGUsiEE(all_discussions, new _M0DTPC14json4Json6String(_s));
            }
          }
          _tmp$5 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC15array5Array4pushGUsiEE(pages_out, new _M0DTPC14json4Json6Object(po));
      _tmp$4 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$15 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$15, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "pages", new _M0DTPC14json4Json5Array(pages_out));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "sectionedPageIds", new _M0DTPC14json4Json5Array(sectioned_ids));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "allDiscussions", new _M0DTPC14json4Json5Array(all_discussions));
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res);
}
function _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__order(message_ids) {
  if (message_ids.length === 0) {
    return new _M0TP37xmatrix7db__mbt22page__message__control19PatchBatchOrderPlan(false, [], _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4713, 400, _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4714);
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const pairs = new _M0TPB5ArrayGUsiEE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < message_ids.length) {
      const mid = i >>> 0 < message_ids.length ? message_ids[i] : $oob();
      if (_M0MPB3Map8containsGsbE(seen, mid)) {
        return new _M0TP37xmatrix7db__mbt22page__message__control19PatchBatchOrderPlan(false, [], _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4715, 400, _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__orderN6constrS4716);
      }
      _M0MPB3Map3setGsbE(seen, mid, true);
      _M0MPC15array5Array4pushGUsiEE(pairs, { _0: mid, _1: i });
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUsiEE(pairs, (a, b) => _M0IPC16string6StringPB7Compare7compare(a._0, b._0));
  const indices = new _M0TPB5ArrayGiE([], 0);
  const _bind$2 = pairs.len;
  const _bind$3 = pairs.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const pair = _bind$3[_];
      _M0MPC15array5Array4pushGiE(indices, pair._1);
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control19PatchBatchOrderPlan(true, _M0FP37xmatrix7db__mbt22page__message__control23fixed__int__from__array(indices), undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidate(op_kind, candidate_version, expected_version, has_recalled_at, has_payload_bundle) {
  if (candidate_version !== expected_version) {
    return _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6recordS4734;
  }
  if (op_kind === "edit" && (has_recalled_at || !has_payload_bundle)) {
    return _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6recordS4737;
  }
  if (op_kind === "restore") {
    if (!has_recalled_at) {
      return _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidateN6recordS4740;
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control25LockedPatchCandidateCheck(true, true, undefined, 200, undefined);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control25LockedPatchCandidateCheck(true, false, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control30plan__reaction__mutation__json(reactions_json, emoji, reactor_label, principal_kind, principal_id, message_id, channel_id) {
  const identity_id = principal_kind === "user" ? `user:${principal_id}` : principal_id;
  const groups = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(reactions_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  let found_group_idx = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < groups.len) {
      if (i < 0 || i >= groups.len) {
        $panic();
      }
      const _bind = groups.buf[i];
      if (_bind.$tag === 6) {
        const _Object = _bind;
        const _g = _Object._0;
        if (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_g, "emoji", "") === emoji) {
          found_group_idx = i;
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out_groups = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let added = true;
  if (found_group_idx >= 0) {
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < groups.len) {
        _L: {
          if (i !== found_group_idx) {
            if (i < 0 || i >= groups.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGUsiEE(out_groups, groups.buf[i]);
            break _L;
          }
          if (i < 0 || i >= groups.len) {
            $panic();
          }
          const _bind = groups.buf[i];
          if (_bind.$tag === 6) {
            const _Object = _bind;
            const _g = _Object._0;
            const reactors = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__arr(_g, "reactors"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
            let found_reactor = -1;
            let _tmp$3 = 0;
            while (true) {
              const j = _tmp$3;
              if (j < reactors.len) {
                if (j < 0 || j >= reactors.len) {
                  $panic();
                }
                const _bind$2 = reactors.buf[j];
                if (_bind$2.$tag === 6) {
                  const _Object$2 = _bind$2;
                  const _r = _Object$2._0;
                  if (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_r, "identityId", "") === identity_id) {
                    found_reactor = j;
                    break;
                  }
                }
                _tmp$3 = j + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            const next_reactors = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
            if (found_reactor >= 0) {
              added = false;
              let _tmp$4 = 0;
              while (true) {
                const j = _tmp$4;
                if (j < reactors.len) {
                  if (j !== found_reactor) {
                    if (j < 0 || j >= reactors.len) {
                      $panic();
                    }
                    _M0MPC15array5Array4pushGUsiEE(next_reactors, reactors.buf[j]);
                  }
                  _tmp$4 = j + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            } else {
              const _bind$2 = reactors.len;
              const _bind$3 = reactors.buf;
              let _tmp$4 = 0;
              while (true) {
                const _ = _tmp$4;
                if (_ < _bind$2) {
                  const r = _bind$3[_];
                  _M0MPC15array5Array4pushGUsiEE(next_reactors, r);
                  _tmp$4 = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              const _bind$4 = [];
              const nr = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
              _M0MPB3Map3setGsRPC14json4JsonE(nr, "identityId", new _M0DTPC14json4Json6String(identity_id));
              _M0MPB3Map3setGsRPC14json4JsonE(nr, "label", new _M0DTPC14json4Json6String(reactor_label));
              _M0MPC15array5Array4pushGUsiEE(next_reactors, new _M0DTPC14json4Json6Object(nr));
            }
            if (next_reactors.len > 0) {
              const _bind$2 = [];
              const ng = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
              const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_g);
              while (true) {
                const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
                if (_bind$3 === undefined) {
                  break;
                } else {
                  const _Some = _bind$3;
                  const _x = _Some;
                  const _k = _x._0;
                  const _v = _x._1;
                  _M0MPB3Map3setGsRPC14json4JsonE(ng, _k, _v);
                  continue;
                }
              }
              _M0MPB3Map3setGsRPC14json4JsonE(ng, "reactors", new _M0DTPC14json4Json5Array(next_reactors));
              _M0MPC15array5Array4pushGUsiEE(out_groups, new _M0DTPC14json4Json6Object(ng));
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
  } else {
    const _bind = groups.len;
    const _bind$2 = groups.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind) {
        const g = _bind$2[_];
        _M0MPC15array5Array4pushGUsiEE(out_groups, g);
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$3 = [];
    const nr = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(nr, "identityId", new _M0DTPC14json4Json6String(identity_id));
    _M0MPB3Map3setGsRPC14json4JsonE(nr, "label", new _M0DTPC14json4Json6String(reactor_label));
    const _bind$4 = [];
    const ng = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
    _M0MPB3Map3setGsRPC14json4JsonE(ng, "emoji", new _M0DTPC14json4Json6String(emoji));
    const _p = new _M0TPB5ArrayGRPC14json4JsonE([new _M0DTPC14json4Json6Object(nr)], 1);
    _M0MPB3Map3setGsRPC14json4JsonE(ng, "reactors", new _M0DTPC14json4Json5Array(_p));
    _M0MPC15array5Array4pushGUsiEE(out_groups, new _M0DTPC14json4Json6Object(ng));
  }
  const collection_json = _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out_groups);
  const _bind = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "messageId", new _M0DTPC14json4Json6String(message_id));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "channelId", new _M0DTPC14json4Json6String(channel_id));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "reactions", new _M0DTPC14json4Json5Array(out_groups));
  return new _M0TP37xmatrix7db__mbt22page__message__control20ReactionMutationPlan(added, identity_id, collection_json, _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res));
}
function _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__json(kind, action, principal_kind, annotations_json, annotation_id, expected_annotation_version, doc_comment_namespace, existing_ns_reserved, incoming_ns_reserved) {
  const items = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(annotations_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  let idx = -1;
  let existing_ns = "";
  let existing_ver = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < items.len) {
      if (i < 0 || i >= items.len) {
        $panic();
      }
      const _bind = items.buf[i];
      if (_bind.$tag === 6) {
        const _Object = _bind;
        const _m = _Object._0;
        if (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "id", "") === annotation_id) {
          idx = i;
          existing_ns = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "namespace", "");
          existing_ver = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_m, "version"), 0);
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (kind === "document-comment") {
    let _tmp$2;
    if (idx >= 0) {
      const _p = existing_ns;
      _tmp$2 = !(_p === doc_comment_namespace);
    } else {
      _tmp$2 = false;
    }
    if (_tmp$2) {
      return new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(false, false, idx, "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4807, 403, _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4808);
    }
    const ver = idx < 0 ? 0 : existing_ver;
    if (ver !== expected_annotation_version) {
      return new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(false, false, idx, "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4809, 409, _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4810);
    }
    let _tmp$3;
    if (action === "remove") {
      let _tmp$4;
      const _p = "user";
      if (!(principal_kind === _p)) {
        _tmp$4 = true;
      } else {
        _tmp$4 = ver < 1;
      }
      _tmp$3 = _tmp$4;
    } else {
      _tmp$3 = false;
    }
    if (_tmp$3) {
      return new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(false, true, idx, "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4811, 403, _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4812);
    }
  } else {
    const _p = "user";
    if (!(principal_kind === _p)) {
      return new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(false, false, idx, "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4813, 403, _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4814);
    }
    let _tmp$2;
    if (idx >= 0 && existing_ns_reserved) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      const _p$2 = "remove";
      if (!(action === _p$2)) {
        _tmp$3 = incoming_ns_reserved;
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    }
    if (_tmp$2) {
      return new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(false, false, idx, "[]", _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4815, 403, _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6constrS4816);
    }
  }
  if (action === "remove") {
    if (idx < 0) {
      return _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__jsonN6recordS4819;
    }
    const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < items.len) {
        if (i !== idx) {
          if (i < 0 || i >= items.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUsiEE(out, items.buf[i]);
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(true, true, idx, _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out), undefined, 200, undefined);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22AnnotationMutationPlan(true, false, idx, annotations_json, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__json(action, attachments_json, remove_attachment_id, sealed_json, sealed_is_array) {
  const items = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(attachments_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  if (action === "remove") {
    let idx = -1;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < items.len) {
        if (i < 0 || i >= items.len) {
          $panic();
        }
        const _bind = items.buf[i];
        if (_bind.$tag === 6) {
          const _Object = _bind;
          const _m = _Object._0;
          if (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "id", "") === remove_attachment_id) {
            idx = i;
            break;
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (idx < 0) {
      return _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6recordS4844;
    }
    const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < items.len) {
        if (i !== idx) {
          if (i < 0 || i >= items.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGUsiEE(out, items.buf[i]);
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0TP37xmatrix7db__mbt22page__message__control22AttachmentMutationPlan(true, true, _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out), "[]", undefined, 200, undefined);
  }
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(sealed_json);
  let sealed_list;
  if (_bind === undefined) {
    sealed_list = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  } else {
    const _Some = _bind;
    sealed_list = _Some;
  }
  if (!sealed_is_array || (sealed_list.len < 1 || sealed_list.len > 10)) {
    return _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6recordS4847;
  }
  const _bind$2 = [];
  const existing = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind$2, 0, 0), undefined);
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$3 = items.len;
  const _bind$4 = items.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        _M0MPB3Map3setGsbE(existing, _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "id", ""), true);
      }
      _M0MPC15array5Array4pushGUsiEE(out, item);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const upserts = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let residual_keys_buf = ["durationMs", "width", "height", "transcodingStatus"];
  let residual_keys_len = 4;
  const _bind$5 = sealed_list.len;
  const _bind$6 = sealed_list.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$5) {
      const item = _bind$6[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _att = _Object._0;
        const aid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_att, "id", "");
        if (_M0MPB3Map8containsGsbE(existing, aid)) {
          return _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__jsonN6recordS4850;
        }
        _M0MPB3Map3setGsbE(existing, aid, true);
        const _bind$7 = [];
        const residual = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
        const _bind$8 = residual_keys_len;
        const _bind$9 = residual_keys_buf;
        let _tmp$3 = 0;
        while (true) {
          const _$2 = _tmp$3;
          if (_$2 < _bind$8) {
            const rk = _bind$9[_$2];
            const _bind$10 = _M0MPB3Map3getGsRPC14json4JsonE(_att, rk);
            if (_bind$10 === undefined) {
            } else {
              const _Some = _bind$10;
              const _v = _Some;
              if (_v.$tag === 0) {
              } else {
                _M0MPB3Map3setGsRPC14json4JsonE(residual, rk, _v);
              }
            }
            _tmp$3 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$10 = [];
        const u = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$10, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(u, "id", new _M0DTPC14json4Json6String(aid));
        let _tmp$4;
        if (residual.size > 0) {
          const _p = _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(residual);
          _tmp$4 = new _M0DTPC14json4Json6String(_p);
        } else {
          _tmp$4 = _M0DTPC14json4Json4Null__;
        }
        _M0MPB3Map3setGsRPC14json4JsonE(u, "residualJson", _tmp$4);
        _M0MPC15array5Array4pushGUsiEE(upserts, new _M0DTPC14json4Json6Object(u));
        _M0MPC15array5Array4pushGUsiEE(out, item);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22AttachmentMutationPlan(true, false, _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out), _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(upserts), undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlement(has_candidate, has_asked_by, asked_by_instance_id, author_kind, author_id, already_settled, settlement_state, has_route) {
  if (!has_candidate) {
    return _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4902;
  }
  let _tmp;
  if (has_asked_by) {
    let _tmp$2;
    const _p = "agent";
    if (!(author_kind === _p)) {
      _tmp$2 = true;
    } else {
      _tmp$2 = !(author_id === asked_by_instance_id);
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4903;
  }
  if (already_settled) {
    return _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4904;
  }
  if (settlement_state === "answered" && !has_route) {
    return _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4905;
  }
  return _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlementN6recordS4906;
}
function _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairs(principal_kind, message_ids) {
  let _tmp;
  const _p = "user";
  if (!(principal_kind === _p)) {
    _tmp = true;
  } else {
    _tmp = message_ids.length < 1 || message_ids.length > 64;
  }
  if (_tmp) {
    return new _M0TP37xmatrix7db__mbt22page__message__control16SenderRepairPlan(false, [], _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4915, 400, _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4916);
  }
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const pairs = new _M0TPB5ArrayGUsiEE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < message_ids.length) {
      const mid = i >>> 0 < message_ids.length ? message_ids[i] : $oob();
      if (_M0MPB3Map8containsGsbE(seen, mid)) {
        return new _M0TP37xmatrix7db__mbt22page__message__control16SenderRepairPlan(false, [], _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4917, 400, _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairsN6constrS4918);
      }
      _M0MPB3Map3setGsbE(seen, mid, true);
      _M0MPC15array5Array4pushGUsiEE(pairs, { _0: mid, _1: i });
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0MPC15array5Array8sort__byGUsiEE(pairs, (a, b) => _M0IPC16string6StringPB7Compare7compare(a._0, b._0));
  const indices = new _M0TPB5ArrayGiE([], 0);
  const _bind$2 = pairs.len;
  const _bind$3 = pairs.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$2) {
      const pair = _bind$3[_];
      _M0MPC15array5Array4pushGiE(indices, pair._1);
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control16SenderRepairPlan(true, _M0FP37xmatrix7db__mbt22page__message__control23fixed__int__from__array(indices), undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control48verify__locked__sender__repair__candidates__json(repairs_json, rows_json, agent_id) {
  const repairs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(repairs_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const rows = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind = [];
  const by_id = _M0MPB3Map3MapGsRPB3MapGsRPC14json4JsonEE(new _M0TPB9ArrayViewGUsRPB3MapGsRPC14json4JsonEEE(_bind, 0, 0), undefined);
  const _bind$2 = rows.len;
  const _bind$3 = rows.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        _M0MPB3Map3setGsRPB3MapGsRPC14json4JsonEE(by_id, _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "message_id", ""), _m);
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$4 = repairs.len;
  const _bind$5 = repairs.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$4) {
      const item = _bind$5[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _rep = _Object._0;
        const mid = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_rep, "messageId", "");
        const exp_ver = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_rep, "expectedEntityVersion"), -1);
        const exp_dig = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_rep, "expectedRecordDigest", "");
        const _bind$6 = _M0MPB3Map3getGsRPB3MapGsRPC14json4JsonEE(by_id, mid);
        if (_bind$6 === undefined) {
          return false;
        } else {
          const _Some = _bind$6;
          const _row = _Some;
          let _tmp$3;
          const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "author_kind", "");
          const _p$2 = "agent";
          if (!(_p === _p$2)) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "author_id", "");
            if (!(_p$3 === agent_id)) {
              _tmp$4 = true;
            } else {
              let _tmp$5;
              if (_M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_row, "entity_version"), -2) !== exp_ver) {
                _tmp$5 = true;
              } else {
                let _tmp$6;
                const _p$4 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "record_digest", "");
                if (!(_p$4 === exp_dig)) {
                  _tmp$6 = true;
                } else {
                  _tmp$6 = !_M0FP37xmatrix7db__mbt22page__message__control7j__bool(_row, "has_payload_bundle");
                }
                _tmp$5 = _tmp$6;
              }
              _tmp$4 = _tmp$5;
            }
            _tmp$3 = _tmp$4;
          }
          if (_tmp$3) {
            return false;
          }
        }
      } else {
        return false;
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequence(has_sequence, requested_sequence, has_message_id, message_found, message_sequence, has_fresh_ink_update, committed_sequence) {
  if (has_message_id) {
    if (!message_found) {
      return _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6recordS4964;
    }
    if (has_sequence && requested_sequence !== message_sequence) {
      return _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6recordS4967;
    }
  }
  const seq = has_sequence ? requested_sequence : has_message_id ? message_sequence : has_fresh_ink_update ? 0 : committed_sequence;
  if (seq > committed_sequence) {
    return _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequenceN6recordS4970;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23AcknowledgeSequencePlan(true, seq, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control18is__hex__lower__64(s) {
  if (s.length !== 64) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < 64) {
      if (!_M0FP37xmatrix7db__mbt22page__message__control21is__ascii__hex__lower(i >>> 0 < s.length ? s.charCodeAt(i) : $oob())) {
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
function _M0FP37xmatrix7db__mbt22page__message__control29filter__valid__sha256__hashes(hashes, cap) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < hashes.length && out.len < cap) {
      const h = i >>> 0 < hashes.length ? hashes[i] : $oob();
      if (_M0FP37xmatrix7db__mbt22page__message__control18is__hex__lower__64(h) && !_M0MPB3Map8containsGsbE(seen, h)) {
        _M0MPB3Map3setGsbE(seen, h, true);
        _M0MPC15array5Array4pushGUsiEE(out, h);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control35project__inline__media__sizes__json(rows_json) {
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(rows_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const item = _bind$3[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _row = _Object._0;
        const hash = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "checksum", "");
        const key = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "storage_key", "");
        const bytes = _M0MPC16option6Option10unwrap__orGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(_row, "byte_length"), -1);
        if (_M0FP37xmatrix7db__mbt22page__message__control18is__hex__lower__64(hash) && (key === `objects/${hash}` && (_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(bytes) && bytes >= 1))) {
          const _bind$4 = [];
          const pair = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(pair, "hash", new _M0DTPC14json4Json6String(hash));
          const _p = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(pair, "bytes", new _M0DTPC14json4Json6Number(bytes, _p));
          _M0MPC15array5Array4pushGUsiEE(out, new _M0DTPC14json4Json6Object(pair));
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__row(source_channel_id, source_mode, object_key, content_hash, has_encoded_bytes, encoded_bytes, is_inline_media, expected_inline_hash, has_mime_and_name, has_version, version, channel_id, message_id, channel_metadata_json) {
  let src_ch;
  if (source_channel_id === undefined) {
    src_ch = "";
  } else {
    const _Some = source_channel_id;
    const _s = _Some;
    src_ch = _s.length > 0 ? _s : "";
  }
  let src_mode;
  if (source_mode === undefined) {
    src_mode = "";
  } else {
    const _Some = source_mode;
    const _s = _Some;
    src_mode = _s.length > 0 ? _s : "";
  }
  let obj_key;
  if (object_key === undefined) {
    obj_key = "";
  } else {
    const _Some = object_key;
    const _s = _Some;
    obj_key = _s.length > 0 ? _s : "";
  }
  let c_hash;
  if (content_hash === undefined) {
    c_hash = "";
  } else {
    const _Some = content_hash;
    const _s = _Some;
    c_hash = _s.length > 0 ? _s : "";
  }
  if (src_ch.length === 0 || (src_mode.length === 0 || (obj_key.length === 0 || (c_hash.length === 0 || (!has_encoded_bytes || !is_inline_media && (!has_mime_and_name || !has_version)))))) {
    return _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6recordS5007;
  }
  if (!(src_ch === channel_id)) {
    const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(channel_metadata_json);
    const _bind = [];
    const meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
    let _tmp$2;
    const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(meta, "kind", "");
    const _p$2 = "thread";
    if (!(_p === _p$2)) {
      _tmp$2 = true;
    } else {
      let _tmp$3;
      const _p$3 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(meta, "threadRootMessageId", "");
      if (!(_p$3 === message_id)) {
        _tmp$3 = true;
      } else {
        const _p$4 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(meta, "threadRootChannelId", "");
        _tmp$3 = !(_p$4 === src_ch);
      }
      _tmp$2 = _tmp$3;
    }
    if (_tmp$2) {
      return _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6recordS5010;
    }
  }
  const hash_ok = is_inline_media ? obj_key === `objects/${expected_inline_hash}` && c_hash === expected_inline_hash : obj_key === `objects/${c_hash}` && _M0FP37xmatrix7db__mbt22page__message__control18is__hex__lower__64(c_hash);
  const ver_ok = is_inline_media || _M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(version) && version >= 1;
  if (!hash_ok || (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(encoded_bytes) || (encoded_bytes < 1 || !ver_ok))) {
    return _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__rowN6recordS5013;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control29AttachmentAuthorityValidation(true, encoded_bytes, is_inline_media ? 1 : version, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__input(principal_kind, limit, max_limit, has_author_kind, author_kind) {
  let _tmp;
  const _p = "user";
  if (!(principal_kind === _p)) {
    const _p$2 = "agent";
    _tmp = !(principal_kind === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6recordS5046;
  }
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(limit) || (limit < 1 || limit > max_limit + 0)) {
    return _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6recordS5049;
  }
  let _tmp$2;
  if (has_author_kind) {
    let _tmp$3;
    const _p$2 = "user";
    if (!(author_kind === _p$2)) {
      const _p$3 = "agent";
      _tmp$3 = !(author_kind === _p$3);
    } else {
      _tmp$3 = false;
    }
    _tmp$2 = _tmp$3;
  } else {
    _tmp$2 = false;
  }
  if (_tmp$2) {
    return _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__inputN6recordS5052;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control26SearchCandidatesValidation(true, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058(msg) {
  return new _M0TP37xmatrix7db__mbt22page__message__control23MessageHistoryQueryPlan(false, "", 0, false, "", 0, false, "", "", _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN6constrS5059, 400, msg);
}
function _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__query(order, raw_limit, max_history_page, has_before, before_time_valid, has_before_seq, has_after_seq, has_before_pos, has_after_pos, has_before_msg_id, has_after_msg_id, has_message_id, has_doc_endpoints, has_author_kind, author_kind, has_expand_folded_to, expand_folded_to, positions_valid) {
  let _tmp;
  const _p = "sequence";
  if (!(order === _p)) {
    const _p$2 = "position";
    _tmp = !(order === _p$2);
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("History order is invalid");
  }
  const capped_limit = raw_limit > max_history_page + 0 ? max_history_page + 0 : raw_limit;
  let selected_bounds = 0;
  if (has_before) {
    selected_bounds = selected_bounds + 1 | 0;
  }
  if (has_before_seq) {
    selected_bounds = selected_bounds + 1 | 0;
  }
  if (has_after_seq) {
    selected_bounds = selected_bounds + 1 | 0;
  }
  if (has_before_pos) {
    selected_bounds = selected_bounds + 1 | 0;
  }
  if (has_after_pos) {
    selected_bounds = selected_bounds + 1 | 0;
  }
  if (has_message_id) {
    selected_bounds = selected_bounds + 1 | 0;
  }
  if (has_doc_endpoints) {
    selected_bounds = selected_bounds + 1 | 0;
  }
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(capped_limit) || (capped_limit < 1 || selected_bounds > 1)) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("History bounds are invalid");
  }
  if (order === "position" && (has_before || (has_before_seq || has_after_seq))) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("Position order requires position cursors");
  }
  if (order === "sequence" && (has_doc_endpoints || (has_before_pos || (has_after_pos || (has_before_msg_id || has_after_msg_id))))) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("Position cursors require order=position");
  }
  if (has_before_msg_id && !has_before_pos || has_after_msg_id && !has_after_pos) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("Position tie-breaker requires matching position cursor");
  }
  let _tmp$2;
  if (has_author_kind) {
    let _tmp$3;
    const _p$2 = "user";
    if (!(author_kind === _p$2)) {
      let _tmp$4;
      const _p$3 = "agent";
      if (!(author_kind === _p$3)) {
        const _p$4 = "app";
        _tmp$4 = !(author_kind === _p$4);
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
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("History author is invalid");
  }
  if (has_before && !before_time_valid) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("History before timestamp is invalid");
  }
  if (!positions_valid) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("History position cursor is invalid");
  }
  const limit = _M0MPC16double6Double7to__int(capped_limit);
  const forward = order === "position" ? has_after_pos : has_after_seq;
  const direction = forward ? "ASC" : "DESC";
  let expand_fold_cap_f;
  if (!forward && (order === "position" && has_expand_folded_to)) {
    const lo = expand_folded_to > capped_limit ? expand_folded_to : capped_limit;
    expand_fold_cap_f = lo < max_history_page + 0 ? lo : max_history_page + 0;
  } else {
    expand_fold_cap_f = capped_limit;
  }
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(expand_fold_cap_f) || (expand_fold_cap_f < capped_limit || expand_fold_cap_f > max_history_page + 0)) {
    return _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__queryN3errS5058("History fold scan limit is invalid");
  }
  const expand_fold_cap = _M0MPC16double6Double7to__int(expand_fold_cap_f);
  const use_fold = expand_fold_cap > limit;
  const author_suffix = has_author_kind ? "_author" : "";
  let cursor_kind;
  let base_name;
  _L: {
    if (order === "position") {
      if (has_doc_endpoints) {
        cursor_kind = "doc_endpoints";
        base_name = `message_history_document_ends${author_suffix}_v1`;
        break _L;
      } else {
        if (has_before_pos && has_before_msg_id) {
          cursor_kind = "pos_before_pair";
          base_name = `message_history_position_before_pair${author_suffix}_v3`;
          break _L;
        } else {
          if (has_before_pos) {
            cursor_kind = "pos_before_pos";
            base_name = `message_history_position_before_pos${author_suffix}_v3`;
            break _L;
          } else {
            if (has_after_pos && has_after_msg_id) {
              cursor_kind = "pos_after_pair";
              base_name = `message_history_position_after_pair${author_suffix}_v3`;
              break _L;
            } else {
              if (has_after_pos) {
                cursor_kind = "pos_after_pos";
                base_name = `message_history_position_after_pos${author_suffix}_v3`;
                break _L;
              } else {
                cursor_kind = "pos_tail";
                base_name = `message_history_position_tail${author_suffix}_v3`;
                break _L;
              }
            }
          }
        }
      }
    } else {
      if (has_before_seq) {
        cursor_kind = "seq_before";
        base_name = `message_history_sequence_before${author_suffix}_v7`;
        break _L;
      } else {
        if (has_after_seq) {
          cursor_kind = "seq_after";
          base_name = `message_history_sequence_after${author_suffix}_v7`;
          break _L;
        } else {
          if (has_before) {
            cursor_kind = "seq_before_time";
            base_name = `message_history_sequence_before_time${author_suffix}_v7`;
            break _L;
          } else {
            cursor_kind = "seq_tail";
            base_name = `message_history_sequence_tail${author_suffix}_v7`;
            break _L;
          }
        }
      }
    }
  }
  let query_name = base_name;
  if (has_message_id) {
    query_name = `${query_name}_by_id`;
  }
  if (use_fold) {
    query_name = `${query_name}_fold_v4`;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control23MessageHistoryQueryPlan(true, order, limit, forward, direction, expand_fold_cap, use_fold, cursor_kind, query_name, undefined, 200, undefined);
}
function _M0FP37xmatrix7db__mbt22page__message__control15utf8__byte__len(s) {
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
function _M0FP37xmatrix7db__mbt22page__message__control20array__str__contains(arr, target) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < arr.len) {
      if (i < 0 || i >= arr.len) {
        $panic();
      }
      if (arr.buf[i] === target) {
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
function _M0FP37xmatrix7db__mbt22page__message__control38compute__registration__allowed__models(routing_models, has_config_model, config_model, grant_models, policy_models) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const declared = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < routing_models.length) {
      const m = i >>> 0 < routing_models.length ? routing_models[i] : $oob();
      if (!_M0MPB3Map8containsGsbE(seen, m)) {
        _M0MPB3Map3setGsbE(seen, m, true);
        _M0MPC15array5Array4pushGUsiEE(declared, m);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (has_config_model && (config_model.length > 0 && !_M0MPB3Map8containsGsbE(seen, config_model))) {
    _M0MPB3Map3setGsbE(seen, config_model, true);
    _M0MPC15array5Array4pushGUsiEE(declared, config_model);
  }
  const grant_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(grant_models);
  const policy_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(policy_models);
  const allowed = new _M0TPB5ArrayGsE([], 0);
  const _bind$2 = declared.len;
  const _bind$3 = declared.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const m = _bind$3[_];
      if (_M0MPB3Map8containsGsbE(grant_set, m) && _M0MPB3Map8containsGsbE(policy_set, m)) {
        _M0MPC15array5Array4pushGUsiEE(allowed, m);
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (declared.len > 0 && allowed.len === 0) {
    return new _M0TP37xmatrix7db__mbt22page__message__control19AllowedModelsResult(true, []);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control19AllowedModelsResult(false, _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(allowed));
}
function _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__id(source_message_id) {
  if (!_M0FP37xmatrix7db__mbt22page__message__control17str__starts__with(source_message_id, "norn:")) {
    return _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5123;
  }
  const rest = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(source_message_id, 5, source_message_id.length);
  let colon = -1;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < rest.length) {
      if ((i >>> 0 < rest.length ? rest.charCodeAt(i) : $oob()) === 58) {
        if (colon >= 0) {
          return _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5124;
        }
        colon = i;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (colon <= 0 || colon >= (rest.length - 1 | 0)) {
    return _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5125;
  }
  const req_ref = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(rest, 0, colon);
  const ep_str = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(rest, colon + 1 | 0, rest.length);
  if (!_M0FP37xmatrix7db__mbt22page__message__control20is__positive__digits(ep_str)) {
    return _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5126;
  }
  const epoch = _M0FP37xmatrix7db__mbt22page__message__control16parse__uint__str(ep_str);
  if (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(epoch) || epoch < 1) {
    return _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__idN6recordS5127;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control15NornRetrySource(true, req_ref, epoch);
}
function _M0FP37xmatrix7db__mbt22page__message__control29validate__launch__text__field(value, is_string, maximum) {
  if (!is_string || value.length === 0) {
    return false;
  }
  const _p = _M0FP37xmatrix7db__mbt22page__message__control8trim__js(value);
  if (!(value === _p)) {
    return false;
  }
  if (_M0FP37xmatrix7db__mbt22page__message__control15utf8__byte__len(value) > maximum || _M0FP37xmatrix7db__mbt22page__message__control15has__ctrl__char(value)) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix7db__mbt22page__message__control36validate__selected__model__selection(has_preferred_model, use_runtime_default, candidate_models_len, supports_native_model, has_native_match, selected_model, has_model_resource, effective_model_in_candidate) {
  if (has_preferred_model && (!use_runtime_default || (candidate_models_len > 0 || (!supports_native_model || !has_native_match)))) {
    return false;
  }
  if (use_runtime_default) {
    if (selected_model.length !== 0 || has_model_resource) {
      return false;
    }
  } else {
    if (!effective_model_in_candidate) {
      return false;
    }
  }
  return true;
}
function _M0FP37xmatrix7db__mbt22page__message__control38same__harness__parameter__values__json(left_json, right_json) {
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(left_json);
  const _bind = [];
  const left = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const _tmp$2 = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(right_json);
  const _bind$2 = [];
  const right = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$2, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined));
  if (left.size !== right.size) {
    return false;
  }
  const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(left);
  while (true) {
    const _bind$3 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
    if (_bind$3 === undefined) {
      break;
    } else {
      const _Some = _bind$3;
      const _x = _Some;
      const _k = _x._0;
      const _v = _x._1;
      const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(right, _k);
      if (_bind$4 === undefined) {
        return false;
      } else {
        const _Some$2 = _bind$4;
        const _rv = _Some$2;
        if (_M0IP016_24default__implPB2Eq10not__equalGRPC14json4JsonE(_v, _rv)) {
          return false;
        }
      }
      continue;
    }
  }
  return true;
}
function _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__request(harness_refused, space_matches, req_harness_matches, selection_index, has_use_runtime_default, use_runtime_default_is_true, has_req_model, has_model_resource, has_preferred_model, preferred_model_valid, has_oneshot) {
  if (harness_refused) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5164;
  }
  if (!space_matches || (!req_harness_matches || (!_M0FP37xmatrix7db__mbt22page__message__control13is__safe__int(selection_index) || (selection_index < 0 || selection_index >= 32)))) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5166;
  }
  if (has_use_runtime_default && !use_runtime_default_is_true) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5168;
  }
  const use_default = has_use_runtime_default && use_runtime_default_is_true;
  if (!has_req_model && !use_default || use_default && (has_req_model || has_model_resource)) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5170;
  }
  if (has_preferred_model && (!use_default || !preferred_model_valid)) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5172;
  }
  if (has_oneshot) {
    return _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__requestN6recordS5174;
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control22LaunchSimpleValidation(true, undefined, 200);
}
function _M0FP37xmatrix7db__mbt22page__message__control23is__bare__summon__burst(summon_text, has_source_message_id, has_quota_retry, has_handoff_source, has_launch_conditions, body) {
  if (summon_text === undefined) {
    return false;
  } else {
    const _Some = summon_text;
    const _st = _Some;
    return _st.length > 0 && (has_source_message_id && (!has_quota_retry && (!has_handoff_source && (!has_launch_conditions && _M0FP37xmatrix7db__mbt22page__message__control8trim__js(body) === _M0FP37xmatrix7db__mbt22page__message__control8trim__js(_st)))));
  }
}
function _M0FP37xmatrix7db__mbt22page__message__control35validate__launch__conditions__match(has_options_error, use_runtime_default, has_tag_model, written_model_preferred, has_tag_repo, expected_repo_ref, workspace_ref, has_tag_pwd, has_tag_machine, machine_ok, has_tag_harness, canonical_tag_harness, key_harness, tag_model, req_model, model_resource, has_tag_effort, tag_effort, req_effort, params_match) {
  if (has_options_error) {
    return false;
  }
  if (use_runtime_default && (has_tag_model && !written_model_preferred)) {
    return false;
  }
  const ws = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(workspace_ref, "");
  if (has_tag_repo && !(ws === expected_repo_ref)) {
    return false;
  }
  if (has_tag_pwd) {
    if (workspace_ref === undefined) {
      return false;
    }
  }
  if (has_tag_machine && !machine_ok) {
    return false;
  }
  if (has_tag_harness && !(canonical_tag_harness === key_harness)) {
    return false;
  }
  if (has_tag_model && (!(tag_model === req_model) && (!(tag_model === model_resource) && !written_model_preferred))) {
    return false;
  }
  if (has_tag_effort && !(tag_effort === req_effort)) {
    return false;
  }
  return params_match;
}
function _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fence(row_exists, same_run_id, same_request_digest, row_state, has_source, same_source_revision, same_source_body_hash) {
  if (!row_exists || (!same_run_id || (!same_request_digest || (row_state === "aborted" || has_source && (!same_source_revision || !same_source_body_hash))))) {
    return _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fenceN6recordS5216;
  }
  if (row_state === "committed") {
    return _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fenceN6recordS5217;
  }
  return _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fenceN6recordS5218;
}
function _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__row(same_channel, same_source_msg, same_selection_index, same_body_hash, state, valid_request_obj) {
  if (!same_channel || (!same_source_msg || (!same_selection_index || !same_body_hash))) {
    return _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5226;
  }
  if (state === "aborted") {
    return _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5227;
  }
  if (!valid_request_obj) {
    return _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5228;
  }
  return _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__rowN6recordS5229;
}
function _M0FP37xmatrix7db__mbt22page__message__control44compute__allowed__summon__skip__counts__json(allowed_texts, selected_texts) {
  const _bind = [];
  const allowed_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < allowed_texts.length) {
      const key = _M0FP37xmatrix7db__mbt22page__message__control16ascii__to__lower(_M0FP37xmatrix7db__mbt22page__message__control8trim__js(i >>> 0 < allowed_texts.length ? allowed_texts[i] : $oob()));
      if (key.length > 0) {
        _M0MPB3Map3setGsiE(allowed_counts, key, _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(allowed_counts, key), 0) + 1 | 0);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = [];
  const selected_counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind$2, 0, 0), undefined);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < selected_texts.length) {
      const key = _M0FP37xmatrix7db__mbt22page__message__control16ascii__to__lower(_M0FP37xmatrix7db__mbt22page__message__control8trim__js(i >>> 0 < selected_texts.length ? selected_texts[i] : $oob()));
      if (key.length > 0) {
        _M0MPB3Map3setGsiE(selected_counts, key, _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(selected_counts, key), 0) + 1 | 0);
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$3 = [];
  const skip = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
  const _it = _M0MPB3Map5iter2GsiE(selected_counts);
  while (true) {
    const _bind$4 = _M0MPB5Iter24nextGsiE(_it);
    if (_bind$4 === undefined) {
      break;
    } else {
      const _Some = _bind$4;
      const _x = _Some;
      const _key = _x._0;
      const _count = _x._1;
      const excess = _count - _M0MPC16option6Option10unwrap__orGiE(_M0MPB3Map3getGsiE(allowed_counts, _key), 0) | 0;
      if (excess > 0) {
        const _p = excess + 0;
        const _p$2 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(skip, _key, new _M0DTPC14json4Json6Number(_p, _p$2));
      }
      continue;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(skip);
}
function _M0FP37xmatrix7db__mbt22page__message__control32evaluate__candidate__signed__out(harness_login, has_inventory_observed_ms, inventory_observed_ms, has_signed_out_at_ms, signed_out_at_ms, has_replied_at_ms, replied_at_ms) {
  if (harness_login === "signed_out") {
    return !(has_replied_at_ms && (has_inventory_observed_ms && replied_at_ms > inventory_observed_ms));
  }
  if (harness_login === "signed_in" && (has_inventory_observed_ms && (!has_signed_out_at_ms || inventory_observed_ms >= signed_out_at_ms))) {
    return false;
  }
  return has_signed_out_at_ms && !(has_replied_at_ms && replied_at_ms > signed_out_at_ms);
}
function _M0FP37xmatrix7db__mbt22page__message__control35evaluate__account__billing__refusal(is_billing_refusal_row, has_replied_at_ms, replied_at_ms, has_fact_observed_ms, fact_observed_ms) {
  return is_billing_refusal_row && !(has_replied_at_ms && (has_fact_observed_ms && replied_at_ms > fact_observed_ms));
}
function _M0FP37xmatrix7db__mbt22page__message__control32evaluate__routable__launch__plan(daemon_count, runtime_default_only, supports_optional_model, workspace_references, registered_workspace_ids, managed_workspace, supports_managed) {
  if (daemon_count !== 1) {
    return new _M0TP37xmatrix7db__mbt22page__message__control18RoutableLaunchPlan(false, []);
  }
  if (runtime_default_only && !supports_optional_model) {
    return new _M0TP37xmatrix7db__mbt22page__message__control18RoutableLaunchPlan(false, []);
  }
  const reg_set = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(registered_workspace_ids);
  const kept = new _M0TPB5ArrayGsE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < workspace_references.length) {
      const r = i >>> 0 < workspace_references.length ? workspace_references[i] : $oob();
      if (_M0FP37xmatrix7db__mbt22page__message__control17str__starts__with(r, "repo:") || _M0MPB3Map8containsGsbE(reg_set, r)) {
        _M0MPC15array5Array4pushGUsiEE(kept, r);
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (kept.len === 0 && !(managed_workspace && supports_managed)) {
    return new _M0TP37xmatrix7db__mbt22page__message__control18RoutableLaunchPlan(false, []);
  }
  return new _M0TP37xmatrix7db__mbt22page__message__control18RoutableLaunchPlan(true, _M0FP37xmatrix7db__mbt22page__message__control18fixed__from__array(kept));
}
function _M0FP37xmatrix7db__mbt22page__message__control34resolve__harness__update__platform(platform) {
  return platform === "windows" || platform === "win32" ? _M0FP37xmatrix7db__mbt22page__message__control34resolve__harness__update__platformN6constrS5282 : platform === "macos" || (platform === "darwin" || platform === "linux") ? _M0FP37xmatrix7db__mbt22page__message__control34resolve__harness__update__platformN6constrS5283 : undefined;
}
function _M0FP37xmatrix7db__mbt22page__message__control29plan__reconnecting__partition(offered_count, waiting_count, blocked_count, dropped_other, all_blocked_offline) {
  const ready_count = offered_count - waiting_count | 0;
  const filter_to_ready = ready_count > 0 && ready_count < offered_count;
  const final_offered = filter_to_ready ? ready_count : offered_count;
  const final_blocked = filter_to_ready ? blocked_count + waiting_count | 0 : blocked_count;
  const offline_only = final_offered === 0 && (final_blocked > 0 && (!dropped_other && all_blocked_offline));
  return new _M0TP37xmatrix7db__mbt22page__message__control25ReconnectingPartitionPlan(filter_to_ready, offline_only);
}
function _M0FP37xmatrix7db__mbt22page__message__control36evaluate__recheck__edited__by__actor(targets_json, actor_user_id, body_hash, input_version) {
  const _bind = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(targets_json);
  let obj;
  if (_bind === undefined) {
    return false;
  } else {
    const _Some = _bind;
    obj = _Some;
  }
  return _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(obj, "editorUserId", "") === actor_user_id && (_M0FP37xmatrix7db__mbt22page__message__control10j__str__or(obj, "bodyHash", "") === body_hash && _M0IPC16option6OptionPB2Eq5equalGdE(_M0FP37xmatrix7db__mbt22page__message__control6j__num(obj, "entityVersion"), new _M0DTPC16option6OptionGdE4Some(input_version)));
}
function _M0FP37xmatrix7db__mbt22page__message__control38build__machine__workspace__batch__json(candidates_json) {
  const candidates = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(candidates_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const order = new _M0TPB5ArrayGsE([], 0);
  const _bind = [];
  const owners = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind, 0, 0), undefined);
  const _bind$2 = [];
  const machines = _M0MPB3Map3MapGssE(new _M0TPB9ArrayViewGUssEE(_bind$2, 0, 0), undefined);
  const _bind$3 = [];
  const refs_by_key = _M0MPB3Map3MapGsRPB5ArrayGsEE(new _M0TPB9ArrayViewGUsRPB5ArrayGsEEE(_bind$3, 0, 0), undefined);
  const _bind$4 = candidates.len;
  const _bind$5 = candidates.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$4) {
      const item = _bind$5[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _m = _Object._0;
        const owner = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "owner", "");
        const machine = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_m, "machine", "");
        const key = `${owner}\u0000${machine}`;
        if (!_M0MPB3Map8containsGssE(owners, key)) {
          _M0MPB3Map3setGssE(owners, key, owner);
          _M0MPB3Map3setGssE(machines, key, machine);
          _M0MPB3Map3setGsRPB5ArrayGsEE(refs_by_key, key, new _M0TPB5ArrayGsE([], 0));
          _M0MPC15array5Array4pushGUsiEE(order, key);
        }
        const _p = _M0MPB3Map3getGsRPB5ArrayGsEE(refs_by_key, key);
        let list;
        if (_p === undefined) {
          list = $panic();
        } else {
          const _p$2 = _p;
          list = _p$2;
        }
        const _bind$6 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control6j__arr(_m, "refs"), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
        const _bind$7 = _bind$6.len;
        const _bind$8 = _bind$6.buf;
        let _tmp$2 = 0;
        while (true) {
          const _$2 = _tmp$2;
          if (_$2 < _bind$7) {
            const r_item = _bind$8[_$2];
            if (r_item.$tag === 4) {
              const _String = r_item;
              const _r = _String._0;
              if (!_M0FP37xmatrix7db__mbt22page__message__control20array__str__contains(list, _r)) {
                _M0MPC15array5Array4pushGUsiEE(list, _r);
              }
            }
            _tmp$2 = _$2 + 1 | 0;
            continue;
          } else {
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
  const unique_machines = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const workspace_requests = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  const _bind$6 = order.len;
  const _bind$7 = order.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$6) {
      const key = _bind$7[_];
      const _p = _M0MPB3Map3getGssE(owners, key);
      let owner;
      if (_p === undefined) {
        owner = $panic();
      } else {
        const _p$2 = _p;
        owner = _p$2;
      }
      const _p$2 = _M0MPB3Map3getGssE(machines, key);
      let machine;
      if (_p$2 === undefined) {
        machine = $panic();
      } else {
        const _p$3 = _p$2;
        machine = _p$3;
      }
      const _bind$8 = [];
      const um = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
      _M0MPB3Map3setGsRPC14json4JsonE(um, "owner", new _M0DTPC14json4Json6String(owner));
      _M0MPB3Map3setGsRPC14json4JsonE(um, "machine", new _M0DTPC14json4Json6String(machine));
      _M0MPC15array5Array4pushGUsiEE(unique_machines, new _M0DTPC14json4Json6Object(um));
      const _p$3 = _M0MPB3Map3getGsRPB5ArrayGsEE(refs_by_key, key);
      let refs;
      if (_p$3 === undefined) {
        refs = $panic();
      } else {
        const _p$4 = _p$3;
        refs = _p$4;
      }
      if (refs.len > 0) {
        const _bind$9 = [];
        const wr = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$9, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(wr, "owner", new _M0DTPC14json4Json6String(owner));
        _M0MPB3Map3setGsRPC14json4JsonE(wr, "machine", new _M0DTPC14json4Json6String(machine));
        const r_arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$10 = refs.len;
        const _bind$11 = refs.buf;
        let _tmp$3 = 0;
        while (true) {
          const _$2 = _tmp$3;
          if (_$2 < _bind$10) {
            const r = _bind$11[_$2];
            _M0MPC15array5Array4pushGUsiEE(r_arr, new _M0DTPC14json4Json6String(r));
            _tmp$3 = _$2 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB3Map3setGsRPC14json4JsonE(wr, "refs", new _M0DTPC14json4Json5Array(r_arr));
        _M0MPC15array5Array4pushGUsiEE(workspace_requests, new _M0DTPC14json4Json6Object(wr));
      }
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$8 = [];
  const res = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$8, 0, 0), undefined);
  _M0MPB3Map3setGsRPC14json4JsonE(res, "uniqueMachines", new _M0DTPC14json4Json5Array(unique_machines));
  _M0MPB3Map3setGsRPC14json4JsonE(res, "workspaceRequests", new _M0DTPC14json4Json5Array(workspace_requests));
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(res);
}
function _M0FP37xmatrix7db__mbt22page__message__control45build__dispatched__inferred__conditions__json(selection_index, has_tag_harness, has_tag_machine, has_tag_effort, has_tag_repo, has_tag_pwd, harness, machine_id, machine_name, resolved_model, selected_effort, workspace_repo, workspace_cwd) {
  let resolved_machine;
  if (!has_tag_machine) {
    if (machine_name === undefined) {
      resolved_machine = machine_id;
    } else {
      const _Some = machine_name;
      const _mn = _Some;
      resolved_machine = _mn.length > 0 ? _mn : machine_id;
    }
  } else {
    resolved_machine = undefined;
  }
  let resolved_effort;
  if (!has_tag_effort) {
    if (selected_effort === undefined) {
      resolved_effort = undefined;
    } else {
      const _Some = selected_effort;
      const _e = _Some;
      resolved_effort = _e.length > 0 ? _e : undefined;
    }
  } else {
    resolved_effort = undefined;
  }
  let resolved_repo;
  if (!has_tag_repo && !has_tag_pwd) {
    if (workspace_repo === undefined) {
      resolved_repo = undefined;
    } else {
      const _Some = workspace_repo;
      const _r = _Some;
      resolved_repo = _r.length > 0 ? _r : undefined;
    }
  } else {
    resolved_repo = undefined;
  }
  let resolved_pwd;
  _L: {
    _L$2: {
      if (!has_tag_repo) {
        if (!has_tag_pwd) {
          if (resolved_repo === undefined) {
            if (workspace_cwd === undefined) {
              resolved_pwd = undefined;
            } else {
              const _Some = workspace_cwd;
              const _c = _Some;
              resolved_pwd = _c.length > 0 ? _c : undefined;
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
      break _L;
    }
    resolved_pwd = undefined;
  }
  const has_inferred = !has_tag_harness && harness.length > 0 || (resolved_machine === undefined ? (resolved_model === undefined ? (resolved_effort === undefined ? (resolved_repo === undefined ? !(resolved_pwd === undefined) : true) : true) : true) : true);
  if (!has_inferred) {
    return undefined;
  }
  const _bind = [];
  const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
  const _p = selection_index + 0;
  const _p$2 = undefined;
  _M0MPB3Map3setGsRPC14json4JsonE(out, "selectionIndex", new _M0DTPC14json4Json6Number(_p, _p$2));
  _M0MPB3Map3setGsRPC14json4JsonE(out, "agent", new _M0DTPC14json4Json6String(harness));
  if (resolved_machine === undefined) {
  } else {
    const _Some = resolved_machine;
    const _m = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "machine", new _M0DTPC14json4Json6String(_m));
  }
  if (resolved_model === undefined) {
  } else {
    const _Some = resolved_model;
    const _m = _Some;
    if (_m.length > 0) {
      _M0MPB3Map3setGsRPC14json4JsonE(out, "model", new _M0DTPC14json4Json6String(_m));
    }
  }
  if (resolved_effort === undefined) {
  } else {
    const _Some = resolved_effort;
    const _e = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "effort", new _M0DTPC14json4Json6String(_e));
  }
  if (resolved_repo === undefined) {
  } else {
    const _Some = resolved_repo;
    const _r = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "repo", new _M0DTPC14json4Json6String(_r));
  }
  if (resolved_pwd === undefined) {
  } else {
    const _Some = resolved_pwd;
    const _p$3 = _Some;
    _M0MPB3Map3setGsRPC14json4JsonE(out, "pwd", new _M0DTPC14json4Json6String(_p$3));
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__obj(out);
}
function _M0FP37xmatrix7db__mbt22page__message__control36project__candidate__workspaces__json(workspace_references, valid_repo_refs, repo_descriptions_json, directories_json, machine_id) {
  const valid_repos = _M0FP37xmatrix7db__mbt22page__message__control21str__set__from__fixed(valid_repo_refs);
  const _tmp = _M0FP37xmatrix7db__mbt22page__message__control16parse__json__obj(repo_descriptions_json);
  const _bind = [];
  const descs = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined));
  const out = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < workspace_references.length) {
      const r = i >>> 0 < workspace_references.length ? workspace_references[i] : $oob();
      if (_M0FP37xmatrix7db__mbt22page__message__control17str__starts__with(r, "repo:")) {
        const repo = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(r, 5, r.length);
        if (_M0MPB3Map8containsGsbE(valid_repos, repo)) {
          const _bind$2 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(descs, repo);
          let desc;
          if (_bind$2 === undefined) {
            desc = "Authorized registered repository";
          } else {
            const _Some = _bind$2;
            const _d = _Some;
            desc = _d.length > 0 ? _d : "Authorized registered repository";
          }
          const _bind$3 = [];
          const w = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
          _M0MPB3Map3setGsRPC14json4JsonE(w, "reference", new _M0DTPC14json4Json6String(r));
          _M0MPB3Map3setGsRPC14json4JsonE(w, "repo", new _M0DTPC14json4Json6String(repo));
          _M0MPB3Map3setGsRPC14json4JsonE(w, "description", new _M0DTPC14json4Json6String(desc));
          _M0MPB3Map3setGsRPC14json4JsonE(w, "machineId", new _M0DTPC14json4Json6String(machine_id));
          _M0MPC15array5Array4pushGUsiEE(out, new _M0DTPC14json4Json6Object(w));
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_M0FP37xmatrix7db__mbt22page__message__control16parse__json__arr(directories_json), new _M0TPB5ArrayGRPC14json4JsonE([], 0));
  const _bind$3 = _bind$2.len;
  const _bind$4 = _bind$2.buf;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < _bind$3) {
      const item = _bind$4[_];
      if (item.$tag === 6) {
        const _Object = item;
        const _row = _Object._0;
        const _tmp$4 = _M0FP37xmatrix7db__mbt22page__message__control6j__obj(_row, "metadata_json");
        const _bind$5 = [];
        const meta = _M0MPC16option6Option10unwrap__orGRPB3MapGsRPC14json4JsonEE(_tmp$4, _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined));
        const _bind$6 = _M0FP37xmatrix7db__mbt22page__message__control6j__str(meta, "displayName");
        let desc;
        if (_bind$6 === undefined) {
          desc = "Registered workspace";
        } else {
          const _Some = _bind$6;
          const _d = _Some;
          desc = _M0FP37xmatrix7db__mbt22page__message__control10slice__str(_d, 0, 500);
        }
        const _bind$7 = [];
        const w = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$7, 0, 0), undefined);
        const _p = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "workspace_id", "");
        _M0MPB3Map3setGsRPC14json4JsonE(w, "reference", new _M0DTPC14json4Json6String(_p));
        const _p$2 = _M0FP37xmatrix7db__mbt22page__message__control10j__str__or(_row, "canonical_cwd", "");
        _M0MPB3Map3setGsRPC14json4JsonE(w, "canonicalCwd", new _M0DTPC14json4Json6String(_p$2));
        _M0MPB3Map3setGsRPC14json4JsonE(w, "machineId", new _M0DTPC14json4Json6String(machine_id));
        _M0MPB3Map3setGsRPC14json4JsonE(w, "description", new _M0DTPC14json4Json6String(desc));
        _M0MPC15array5Array4pushGUsiEE(out, new _M0DTPC14json4Json6Object(w));
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FP37xmatrix7db__mbt22page__message__control20json__stringify__arr(out);
}
export { _M0FP37xmatrix7db__mbt22page__message__control37is__presentation__quota__outage__code as isPresentationQuotaOutageCode, _M0FP37xmatrix7db__mbt22page__message__control32parse__runtime__instance__cursor as parseRuntimeInstanceCursor, _M0FP37xmatrix7db__mbt22page__message__control30classify__stop__receipt__phase as classifyStopReceiptPhase, _M0FP37xmatrix7db__mbt22page__message__control40is__typed__registration__rejection__code as isTypedRegistrationRejectionCode, _M0FP37xmatrix7db__mbt22page__message__control28is__diagnostic__opaque__code as isDiagnosticOpaqueCode, _M0FP37xmatrix7db__mbt22page__message__control24is__valid__reborn__state as isValidRebornState, _M0FP37xmatrix7db__mbt22page__message__control32is__valid__runtime__mutate__kind as isValidRuntimeMutateKind, _M0FP37xmatrix7db__mbt22page__message__control31resolve__mutate__route__targets as resolveMutateRouteTargets, _M0FP37xmatrix7db__mbt22page__message__control33evaluate__idle__sleep__transition as evaluateIdleSleepTransition, _M0FP37xmatrix7db__mbt22page__message__control44validate__record__routing__rejections__input as validateRecordRoutingRejectionsInput, _M0FP37xmatrix7db__mbt22page__message__control34validate__routing__rejection__item as validateRoutingRejectionItem, _M0FP37xmatrix7db__mbt22page__message__control36validate__presentation__write__input as validatePresentationWriteInput, _M0FP37xmatrix7db__mbt22page__message__control31decide__presentation__reconcile as decidePresentationReconcile, _M0FP37xmatrix7db__mbt22page__message__control20plan__handoff__fence as planHandoffFence, _M0FP37xmatrix7db__mbt22page__message__control26plan__instance__transition as planInstanceTransition, _M0FP37xmatrix7db__mbt22page__message__control23plan__connect__instance as planConnectInstance, _M0FP37xmatrix7db__mbt22page__message__control28validate__diagnostics__input as validateDiagnosticsInput, _M0FP37xmatrix7db__mbt22page__message__control33sanitize__diagnostics__page__json as sanitizeDiagnosticsPageJson, _M0FP37xmatrix7db__mbt22page__message__control27plan__agent__launch__update as planAgentLaunchUpdate, _M0FP37xmatrix7db__mbt22page__message__control34is__agent__launch__retry__eligible as isAgentLaunchRetryEligible, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__reborn__target__selection as evaluateRebornTargetSelection, _M0FP37xmatrix7db__mbt22page__message__control36project__birthplace__from__row__json as projectBirthplaceFromRowJson, _M0FP37xmatrix7db__mbt22page__message__control44resolve__effective__birthplace__instance__id as resolveEffectiveBirthplaceInstanceId, _M0FP37xmatrix7db__mbt22page__message__control34project__kill__targets__page__json as projectKillTargetsPageJson, _M0FP37xmatrix7db__mbt22page__message__control28project__postgres__run__json as projectPostgresRunJson, _M0FP37xmatrix7db__mbt22page__message__control35project__serialized__instance__json as projectSerializedInstanceJson, _M0FP37xmatrix7db__mbt22page__message__control26project__agent__stop__json as projectAgentStopJson, _M0FP37xmatrix7db__mbt22page__message__control29validate__target__model__name as validateTargetModelName, _M0FP37xmatrix7db__mbt22page__message__control42check__predecessor__terminal__and__handoff as checkPredecessorTerminalAndHandoff, _M0FP37xmatrix7db__mbt22page__message__control25plan__conversation__pages as planConversationPages, _M0FP37xmatrix7db__mbt22page__message__control37check__bracketed__edit__window__match as checkBracketedEditWindowMatch, _M0FP37xmatrix7db__mbt22page__message__control28plan__open__bundle__prefetch as planOpenBundlePrefetch, _M0FP37xmatrix7db__mbt22page__message__control28validate__human__read__actor as validateHumanReadActor, _M0FP37xmatrix7db__mbt22page__message__control27decide__page__access__query as decidePageAccessQuery, _M0FP37xmatrix7db__mbt22page__message__control29validate__page__search__query as validatePageSearchQuery, _M0FP37xmatrix7db__mbt22page__message__control31merge__search__candidates__json as mergeSearchCandidatesJson, _M0FP37xmatrix7db__mbt22page__message__control41filter__norn__tagged__block__bodies__json as filterNornTaggedBlockBodiesJson, _M0FP37xmatrix7db__mbt22page__message__control30validate__page__create__access as validatePageCreateAccess, _M0FP37xmatrix7db__mbt22page__message__control18plan__commit__edit as planCommitEdit, _M0FP37xmatrix7db__mbt22page__message__control27plan__commit__storage__mode as planCommitStorageMode, _M0FP37xmatrix7db__mbt22page__message__control40plan__commit__edit__trail__entries__json as planCommitEditTrailEntriesJson, _M0FP37xmatrix7db__mbt22page__message__control23plan__promote__revision as planPromoteRevision, _M0FP37xmatrix7db__mbt22page__message__control32collect__blame__named__revisions as collectBlameNamedRevisions, _M0FP37xmatrix7db__mbt22page__message__control33collect__blame__conversation__ids as collectBlameConversationIds, _M0FP37xmatrix7db__mbt22page__message__control29validate__page__update__input as validatePageUpdateInput, _M0FP37xmatrix7db__mbt22page__message__control24check__page__move__cycle as checkPageMoveCycle, _M0FP37xmatrix7db__mbt22page__message__control31plan__page__publish__transition as planPagePublishTransition, _M0FP37xmatrix7db__mbt22page__message__control28validate__set__page__summary as validateSetPageSummary, _M0FP37xmatrix7db__mbt22page__message__control31validate__record__page__summary as validateRecordPageSummary, _M0FP37xmatrix7db__mbt22page__message__control40compute__summary__result__from__revision as computeSummaryResultFromRevision, _M0FP37xmatrix7db__mbt22page__message__control24clamp__page__list__limit as clampPageListLimit, _M0FP37xmatrix7db__mbt22page__message__control33validate__human__revision__action as validateHumanRevisionAction, _M0FP37xmatrix7db__mbt22page__message__control41filter__personal__restricted__pages__json as filterPersonalRestrictedPagesJson, _M0FP37xmatrix7db__mbt22page__message__control29plan__briefing__changes__json as planBriefingChangesJson, _M0FP37xmatrix7db__mbt22page__message__control38plan__dream__snapshot__selection__json as planDreamSnapshotSelectionJson, _M0FP37xmatrix7db__mbt22page__message__control35collect__spent__one__shot__programs as collectSpentOneShotPrograms, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__pull__request__page__plan as evaluatePullRequestPagePlan, _M0FP37xmatrix7db__mbt22page__message__control31resolve__shared__read__audience as resolveSharedReadAudience, _M0FP37xmatrix7db__mbt22page__message__control31decide__resolve__by__public__id as decideResolveByPublicId, _M0FP37xmatrix7db__mbt22page__message__control28project__page__sharing__json as projectPageSharingJson, _M0FP37xmatrix7db__mbt22page__message__control30validate__guest__emails__batch as validateGuestEmailsBatch, _M0FP37xmatrix7db__mbt22page__message__control29is__valid__page__link__source as isValidPageLinkSource, _M0FP37xmatrix7db__mbt22page__message__control28filter__link__reference__ids as filterLinkReferenceIds, _M0FP37xmatrix7db__mbt22page__message__control26merge__unique__capped__ids as mergeUniqueCappedIds, _M0FP37xmatrix7db__mbt22page__message__control28validate__page__links__query as validatePageLinksQuery, _M0FP37xmatrix7db__mbt22page__message__control28plan__comment__update__guard as planCommentUpdateGuard, _M0FP37xmatrix7db__mbt22page__message__control41project__public__history__revisions__json as projectPublicHistoryRevisionsJson, _M0FP37xmatrix7db__mbt22page__message__control33assemble__agents__on__pages__json as assembleAgentsOnPagesJson, _M0FP37xmatrix7db__mbt22page__message__control35plan__document__patch__batch__order as planDocumentPatchBatchOrder, _M0FP37xmatrix7db__mbt22page__message__control31check__locked__patch__candidate as checkLockedPatchCandidate, _M0FP37xmatrix7db__mbt22page__message__control30plan__reaction__mutation__json as planReactionMutationJson, _M0FP37xmatrix7db__mbt22page__message__control32plan__annotation__mutation__json as planAnnotationMutationJson, _M0FP37xmatrix7db__mbt22page__message__control32plan__attachment__mutation__json as planAttachmentMutationJson, _M0FP37xmatrix7db__mbt22page__message__control33decide__questionnaire__settlement as decideQuestionnaireSettlement, _M0FP37xmatrix7db__mbt22page__message__control31plan__sender__snapshot__repairs as planSenderSnapshotRepairs, _M0FP37xmatrix7db__mbt22page__message__control48verify__locked__sender__repair__candidates__json as verifyLockedSenderRepairCandidatesJson, _M0FP37xmatrix7db__mbt22page__message__control27plan__acknowledge__sequence as planAcknowledgeSequence, _M0FP37xmatrix7db__mbt22page__message__control29filter__valid__sha256__hashes as filterValidSha256Hashes, _M0FP37xmatrix7db__mbt22page__message__control35project__inline__media__sizes__json as projectInlineMediaSizesJson, _M0FP37xmatrix7db__mbt22page__message__control36validate__attachment__authority__row as validateAttachmentAuthorityRow, _M0FP37xmatrix7db__mbt22page__message__control35validate__search__candidates__input as validateSearchCandidatesInput, _M0FP37xmatrix7db__mbt22page__message__control29plan__message__history__query as planMessageHistoryQuery, _M0FP37xmatrix7db__mbt22page__message__control38compute__registration__allowed__models as computeRegistrationAllowedModels, _M0FP37xmatrix7db__mbt22page__message__control39parse__norn__retry__source__message__id as parseNornRetrySourceMessageId, _M0FP37xmatrix7db__mbt22page__message__control29validate__launch__text__field as validateLaunchTextField, _M0FP37xmatrix7db__mbt22page__message__control36validate__selected__model__selection as validateSelectedModelSelection, _M0FP37xmatrix7db__mbt22page__message__control38same__harness__parameter__values__json as sameHarnessParameterValuesJson, _M0FP37xmatrix7db__mbt22page__message__control34validate__prepare__launch__request as validatePrepareLaunchRequest, _M0FP37xmatrix7db__mbt22page__message__control23is__bare__summon__burst as isBareSummonBurst, _M0FP37xmatrix7db__mbt22page__message__control35validate__launch__conditions__match as validateLaunchConditionsMatch, _M0FP37xmatrix7db__mbt22page__message__control31evaluate__commit__intent__fence as evaluateCommitIntentFence, _M0FP37xmatrix7db__mbt22page__message__control30evaluate__recover__intent__row as evaluateRecoverIntentRow, _M0FP37xmatrix7db__mbt22page__message__control44compute__allowed__summon__skip__counts__json as computeAllowedSummonSkipCountsJson, _M0FP37xmatrix7db__mbt22page__message__control32evaluate__candidate__signed__out as evaluateCandidateSignedOut, _M0FP37xmatrix7db__mbt22page__message__control35evaluate__account__billing__refusal as evaluateAccountBillingRefusal, _M0FP37xmatrix7db__mbt22page__message__control32evaluate__routable__launch__plan as evaluateRoutableLaunchPlan, _M0FP37xmatrix7db__mbt22page__message__control34resolve__harness__update__platform as resolveHarnessUpdatePlatform, _M0FP37xmatrix7db__mbt22page__message__control29plan__reconnecting__partition as planReconnectingPartition, _M0FP37xmatrix7db__mbt22page__message__control36evaluate__recheck__edited__by__actor as evaluateRecheckEditedByActor, _M0FP37xmatrix7db__mbt22page__message__control38build__machine__workspace__batch__json as buildMachineWorkspaceBatchJson, _M0FP37xmatrix7db__mbt22page__message__control45build__dispatched__inferred__conditions__json as buildDispatchedInferredConditionsJson, _M0FP37xmatrix7db__mbt22page__message__control36project__candidate__workspaces__json as projectCandidateWorkspacesJson }
//# sourceMappingURL=page_message_control.js.map
