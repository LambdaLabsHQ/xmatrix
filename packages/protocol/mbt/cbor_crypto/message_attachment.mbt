///|
let relay_v2_blob_part_bytes_const : Double = 67108864.0

///|
let relay_v2_blob_fast_part_bytes_const : Double = 8388608.0

///|
let relay_v2_blob_max_parts_const : Double = 10000.0

///|
let relay_v2_blob_max_bytes_const : Double = 671088640000.0

///|
let relay_v2_blob_upload_prefix_const : String = "/api/relay-v2/private-r2/uploads"

///|
pub(all) struct RawAttachmentUploadPaths {
  single : String
  multipart : String
  partPrefix : String
  scopeSuffix : String
  complete : String
}

///|
pub(all) struct RawAttachmentDescriptor {
  id : String
  name : String
  mimeType : String
  size : Double
  version : Double
  hasDurationMs : Bool
  durationMs : Double
  hasWidth : Bool
  width : Double
  hasHeight : Bool
  height : Double
  transcodingStatus : String?
}

///|
pub(all) struct RawProjectionObjectRef {
  objectKey : String
  contentHash : String
  encodedBytes : Double
  checksum : String
}

///|
pub(all) struct RawAttachmentAuthority {
  attachment : RawAttachmentDescriptor
  object : RawProjectionObjectRef
}

///|
pub(all) struct ParseAttachmentAuthorityResult {
  ok : Bool
  errorCode : String?
  errorMessage : String?
  authority : RawAttachmentAuthority?
}

///|
#export_name("relayV2BlobPartBytes")
pub fn relay_v2_blob_part_bytes(encoded_bytes : Double) -> Double {
  if !is_safe_int(encoded_bytes) ||
    encoded_bytes <= relay_v2_blob_max_parts_const * relay_v2_blob_fast_part_bytes_const {
    return relay_v2_blob_fast_part_bytes_const
  }
  let mib = 1048576.0
  let needed = (encoded_bytes / relay_v2_blob_max_parts_const / mib).ceil() * mib
  let clamped_lo = if needed < relay_v2_blob_fast_part_bytes_const {
    relay_v2_blob_fast_part_bytes_const
  } else {
    needed
  }
  if clamped_lo > relay_v2_blob_part_bytes_const {
    relay_v2_blob_part_bytes_const
  } else {
    clamped_lo
  }
}

///|
#export_name("relayV2BlobPartCount")
pub fn relay_v2_blob_part_count(encoded_bytes : Double, part_bytes : Double) -> Double {
  let c = (encoded_bytes / part_bytes).ceil()
  if c < 1.0 { 1.0 } else { c }
}

///|
#export_name("relayV2BlobUploadPathsCore")
pub fn relay_v2_blob_upload_paths_core(
  intent_id : String,
  visibility_scope_id : String,
) -> RawAttachmentUploadPaths {
  let base = relay_v2_blob_upload_prefix_const + "/" + encode_uri_component(intent_id)
  let scope = "/scope/" + encode_uri_component(visibility_scope_id)
  {
    single: base + scope,
    multipart: base + "/multipart" + scope,
    partPrefix: base + "/multipart/parts/",
    scopeSuffix: scope,
    complete: base + "/multipart/complete" + scope,
  }
}

///|
fn attachment_fail(code : String, message : String) -> ParseAttachmentAuthorityResult {
  { ok: false, errorCode: Some(code), errorMessage: Some(message), authority: None }
}

///|
fn is_allowed_attachment_field(k : String) -> Bool {
  k == "contentHash" ||
  k == "id" ||
  k == "mimeType" ||
  k == "name" ||
  k == "objectKey" ||
  k == "size" ||
  k == "version" ||
  k == "durationMs" ||
  k == "height" ||
  k == "transcodingStatus" ||
  k == "width"
}

///|
fn validate_attachment_bounded_str(val : Json?, max_bytes : Int) -> String? {
  match val {
    Some(String(s)) => {
      if s.length() == 0 ||
        trim_js(s) != s ||
        utf8_byte_length(s) > max_bytes ||
        has_cc_control(s) {
        None
      } else {
        Some(s)
      }
    }
    _ => None
  }
}

///|
fn validate_attachment_int(val : Json?, min_v : Double, max_v : Double) -> Double? {
  match val {
    Some(Number(n, ..)) =>
      if is_safe_int(n) && n >= min_v && n <= max_v {
        Some(n)
      } else {
        None
      }
    _ => None
  }
}

///|
fn validate_attachment_sha256(val : Json?) -> String? {
  match val {
    Some(String(s)) => if is_lowercase_sha256(s) { Some(s) } else { None }
    _ => None
  }
}

///|
#export_name("parseRelayV2MessageAttachmentAuthorityJson")
pub fn parse_relay_v2_message_attachment_authority_json(
  raw : String,
) -> ParseAttachmentAuthorityResult {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return attachment_fail("invalid_envelope", "attachment authority must be an object")
  }
  let m = match is_plain_json_object(root) {
    Some(obj) => obj
    None => return attachment_fail("invalid_envelope", "attachment authority must be an object")
  }
  let has_all_req = m.contains("contentHash") &&
    m.contains("id") &&
    m.contains("mimeType") &&
    m.contains("name") &&
    m.contains("objectKey") &&
    m.contains("size") &&
    m.contains("version")
  if !has_all_req {
    return attachment_fail("invalid_envelope", "attachment authority contains missing or unexpected fields")
  }
  for k, _ in m {
    if !is_allowed_attachment_field(k) {
      return attachment_fail("invalid_envelope", "attachment authority contains missing or unexpected fields")
    }
  }
  let content_hash = match validate_attachment_sha256(m.get("contentHash")) {
    Some(h) => h
    None => return attachment_fail("invalid_envelope", "attachment authority.contentHash must be a lowercase SHA-256 digest")
  }
  let object_key = match validate_attachment_bounded_str(m.get("objectKey"), 512) {
    Some(s) => s
    None => return attachment_fail("invalid_envelope", "attachment authority.objectKey is invalid")
  }
  let id = match validate_attachment_bounded_str(m.get("id"), 200) {
    Some(s) => s
    None => return attachment_fail("invalid_envelope", "attachment authority.id is invalid")
  }
  let name = match validate_attachment_bounded_str(m.get("name"), 512) {
    Some(s) => s
    None => return attachment_fail("invalid_envelope", "attachment authority.name is invalid")
  }
  let mime_type = match validate_attachment_bounded_str(m.get("mimeType"), 200) {
    Some(s) => s
    None => return attachment_fail("invalid_envelope", "attachment authority.mimeType is invalid")
  }
  let size = match validate_attachment_int(m.get("size"), 1.0, relay_v2_blob_max_bytes_const) {
    Some(n) => n
    None => return attachment_fail("invalid_envelope", "attachment authority.size is outside its allowed range")
  }
  let version = match validate_attachment_int(m.get("version"), 1.0, max_safe_int_f) {
    Some(n) => n
    None => return attachment_fail("invalid_envelope", "attachment authority.version is outside its allowed range")
  }
  let (has_duration_ms, duration_ms) : (Bool, Double) = if m.contains("durationMs") {
    match validate_attachment_int(m.get("durationMs"), 0.0, max_safe_int_f) {
      Some(n) => (true, n)
      None => return attachment_fail("invalid_envelope", "attachment authority.durationMs is outside its allowed range")
    }
  } else {
    (false, 0.0)
  }
  let (has_width, width) : (Bool, Double) = if m.contains("width") {
    match validate_attachment_int(m.get("width"), 1.0, max_safe_int_f) {
      Some(n) => (true, n)
      None => return attachment_fail("invalid_envelope", "attachment authority.width is outside its allowed range")
    }
  } else {
    (false, 0.0)
  }
  let (has_height, height) : (Bool, Double) = if m.contains("height") {
    match validate_attachment_int(m.get("height"), 1.0, max_safe_int_f) {
      Some(n) => (true, n)
      None => return attachment_fail("invalid_envelope", "attachment authority.height is outside its allowed range")
    }
  } else {
    (false, 0.0)
  }
  let transcoding_status : String? = if m.contains("transcodingStatus") {
    match validate_attachment_bounded_str(m.get("transcodingStatus"), 128) {
      Some(s) => Some(s)
      None => return attachment_fail("invalid_envelope", "attachment authority.transcodingStatus is invalid")
    }
  } else {
    None
  }
  if object_key != "objects/" + content_hash {
    return attachment_fail("integrity_mismatch", "message attachment authority object reference is noncanonical")
  }
  {
    ok: true,
    errorCode: None,
    errorMessage: None,
    authority: Some({
      attachment: {
        id,
        name,
        mimeType: mime_type,
        size,
        version,
        hasDurationMs: has_duration_ms,
        durationMs: duration_ms,
        hasWidth: has_width,
        width,
        hasHeight: has_height,
        height,
        transcodingStatus: transcoding_status,
      },
      object: {
        objectKey: object_key,
        contentHash: content_hash,
        encodedBytes: size,
        checksum: content_hash,
      },
    }),
  }
}
