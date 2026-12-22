///|
let tag_undefined : UInt64 = 60000UL

///|
let tag_hole : UInt64 = 60001UL

///|
let tag_number : UInt64 = 60002UL

///|
let tag_bigint : UInt64 = 60003UL

///|
let tag_date : UInt64 = 60004UL

///|
let tag_array_buffer : UInt64 = 60005UL

///|
let tag_array_buffer_view : UInt64 = 60006UL

///|
let tag_object : UInt64 = 60007UL

///|
let tag_field_presence : UInt64 = 60008UL

///|
let tag_array : UInt64 = 60009UL

///|
let tag_logical_record : UInt64 = 60010UL

///|
let tag_clone_string : UInt64 = 60011UL

///|
let max_uint32_f : Double = 4294967295.0

///|
let max_uint32_u64 : UInt64 = 4294967295UL

///|
let max_safe_u64 : UInt64 = 9007199254740991UL

///|
let max_date_epoch_u64 : UInt64 = 8640000000000000UL

///|
let canonical_nan_bits : UInt64 = 0x7FF8_0000_0000_0000UL

///|
// "canonical-clone-cbor-v1\0"
let cbor_digest_prefix : Bytes = b"canonical-clone-cbor-v1\x00"

///|
// CborNode.kind constants:
// 0=null, 1=bool, 2=undefined, 3=hole, 4=number, 5=bigint, 6=date,
// 7=arrayBuffer, 8=view, 9=object, 10=fieldPresence, 11=array,
// 12=logicalRecord, 13=string
pub(all) struct CborNode {
  kind : Int
  boolVal : Bool
  numVal : Double
  strVal : String
  bytesVal : Bytes
  intVal : Int
  numVal2 : Double
  numVal3 : Double
  keys : FixedArray[String]
  fieldIds : FixedArray[Double]
  states : FixedArray[Int]
  children : FixedArray[CborNode]
}

///|
pub(all) struct CborEncodeResult {
  ok : Bool
  errorCode : String?
  errorMessage : String?
  bytes : Bytes?
}

///|
pub(all) struct CborDecodeResult {
  ok : Bool
  errorCode : String?
  errorMessage : String?
  node : CborNode?
}

///|
pub(all) struct CborDigestResult {
  ok : Bool
  errorCode : String?
  errorMessage : String?
  digest : String?
}

///|
pub(all) struct FieldPresenceValidateResult {
  ok : Bool
  errorMessage : String?
  fieldIds : FixedArray[Double]
  states : FixedArray[Int]
}

///|
pub(all) struct LogicalRecordValidateResult {
  ok : Bool
  errorMessage : String?
  order : FixedArray[Int]
}

///|
priv suberror CborFail {
  CborFail(String, String)
}

///|
let empty_bytes : Bytes = b""

///|
let empty_strings : FixedArray[String] = []

///|
let empty_doubles : FixedArray[Double] = []

///|
let empty_ints : FixedArray[Int] = []

///|
let empty_nodes : FixedArray[CborNode] = []

///|
fn make_node(
  kind : Int,
  bool_val? : Bool = false,
  num_val? : Double = 0.0,
  str_val? : String = "",
  bytes_val? : Bytes = empty_bytes,
  int_val? : Int = 0,
  num_val2? : Double = 0.0,
  num_val3? : Double = 0.0,
  keys? : FixedArray[String] = empty_strings,
  field_ids? : FixedArray[Double] = empty_doubles,
  states? : FixedArray[Int] = empty_ints,
  children? : FixedArray[CborNode] = empty_nodes,
) -> CborNode {
  {
    kind,
    boolVal: bool_val,
    numVal: num_val,
    strVal: str_val,
    bytesVal: bytes_val,
    intVal: int_val,
    numVal2: num_val2,
    numVal3: num_val3,
    keys,
    fieldIds: field_ids,
    states,
    children,
  }
}

///|
fn compare_bytes(left : Bytes, right : Bytes) -> Int {
  let l_len = left.length()
  let r_len = right.length()
  let min_len = if l_len < r_len { l_len } else { r_len }
  for i = 0; i < min_len; i = i + 1 {
    let lb = left[i].to_int()
    let rb = right[i].to_int()
    if lb != rb {
      return lb - rb
    }
  }
  l_len - r_len
}

///|
fn encode_clone_string_bytes(value : String) -> Bytes {
  let len = value.length()
  let out = FixedArray::make(len * 2, b'\x00')
  for i = 0; i < len; i = i + 1 {
    let cu = value.code_unit_at(i).to_int()
    out[i * 2] = ((cu >> 8) & 0xFF).to_byte()
    out[i * 2 + 1] = (cu & 0xFF).to_byte()
  }
  Bytes::from_array(out)
}

///|
fn decode_clone_string_bytes(bytes : Bytes) -> String raise CborFail {
  let len = bytes.length()
  if len % 2 != 0 {
    raise CborFail("malformed-cbor", "clone-string byte length must be even")
  }
  if len == 0 {
    return ""
  }
  let le = FixedArray::make(len, b'\x00')
  let mut i = 0
  while i < len {
    le[i] = bytes[i + 1]
    le[i + 1] = bytes[i]
    i = i + 2
  }
  Bytes::from_array(le).to_unchecked_string()
}

///|
fn is_valid_uint32(n : Double) -> Bool {
  is_safe_int(n) && n >= 0.0 && n <= max_uint32_f
}

///|
#export_name("validateFieldPresence")
pub fn validate_field_presence(
  field_ids : FixedArray[Double],
  states : FixedArray[Int],
) -> FieldPresenceValidateResult {
  let len = field_ids.length()
  if len != states.length() {
    return {
      ok: false,
      errorMessage: Some("field presence entries length mismatch"),
      fieldIds: empty_doubles,
      states: empty_ints,
    }
  }
  let pairs : Array[(Double, Int)] = []
  for i = 0; i < len; i = i + 1 {
    let fid = field_ids[i]
    if !is_valid_uint32(fid) {
      return {
        ok: false,
        errorMessage: Some("field presence field id must be uint32"),
        fieldIds: empty_doubles,
        states: empty_ints,
      }
    }
    let st = states[i]
    if st != 0 && st != 1 && st != 2 {
      return {
        ok: false,
        errorMessage: Some("field " + fid.to_int64().to_string() + " has invalid presence state"),
        fieldIds: empty_doubles,
        states: empty_ints,
      }
    }
    pairs.push((fid, st))
  }
  pairs.sort_by(fn(a, b) {
    if a.0 < b.0 { -1 } else if a.0 > b.0 { 1 } else { 0 }
  })
  for i = 1; i < len; i = i + 1 {
    if pairs[i - 1].0 == pairs[i].0 {
      return {
        ok: false,
        errorMessage: Some("field " + pairs[i].0.to_int64().to_string() + " is duplicated"),
        fieldIds: empty_doubles,
        states: empty_ints,
      }
    }
  }
  let out_ids = FixedArray::make(len, 0.0)
  let out_states = FixedArray::make(len, 0)
  for i = 0; i < len; i = i + 1 {
    out_ids[i] = pairs[i].0
    out_states[i] = pairs[i].1
  }
  { ok: true, errorMessage: None, fieldIds: out_ids, states: out_states }
}

///|
#export_name("validateLogicalRecord")
pub fn validate_logical_record(
  field_ids : FixedArray[Double],
  is_presence : FixedArray[Bool],
) -> LogicalRecordValidateResult {
  let len = field_ids.length()
  if len != is_presence.length() {
    return {
      ok: false,
      errorMessage: Some("logical record entries length mismatch"),
      order: empty_ints,
    }
  }
  let items : Array[(Double, Int, Bool)] = []
  for i = 0; i < len; i = i + 1 {
    let fid = field_ids[i]
    if !is_valid_uint32(fid) {
      return {
        ok: false,
        errorMessage: Some("logical record field id must be uint32"),
        order: empty_ints,
      }
    }
    items.push((fid, i, is_presence[i]))
  }
  items.sort_by(fn(a, b) {
    if a.0 < b.0 { -1 } else if a.0 > b.0 { 1 } else { 0 }
  })
  let mut presence_count = 0
  let order = FixedArray::make(len, 0)
  for i = 0; i < len; i = i + 1 {
    if i > 0 && items[i - 1].0 == items[i].0 {
      return {
        ok: false,
        errorMessage: Some("field " + items[i].0.to_int64().to_string() + " is duplicated"),
        order: empty_ints,
      }
    }
    if items[i].2 {
      presence_count = presence_count + 1
    }
    order[i] = items[i].1
  }
  if presence_count != 1 {
    return {
      ok: false,
      errorMessage: Some("logical record must contain exactly one field-presence value"),
      order: empty_ints,
    }
  }
  { ok: true, errorMessage: None, order }
}

///|
priv struct CborWriter {
  buf : Array[Byte]
}

///|
fn CborWriter::new() -> CborWriter {
  { buf: [] }
}

///|
fn CborWriter::write_byte(self : CborWriter, b : Int) -> Unit {
  self.buf.push((b & 0xFF).to_byte())
}

///|
fn CborWriter::write_raw(self : CborWriter, bytes : Bytes) -> Unit {
  let len = bytes.length()
  for i = 0; i < len; i = i + 1 {
    self.buf.push(bytes[i])
  }
}

///|
fn CborWriter::write_initial(self : CborWriter, major : Int, arg : UInt64) -> Unit {
  let prefix = major << 5
  if arg < 24UL {
    self.write_byte(prefix | arg.to_int())
  } else if arg <= 0xFFUL {
    self.write_byte(prefix | 24)
    self.write_byte(arg.to_int())
  } else if arg <= 0xFFFFUL {
    self.write_byte(prefix | 25)
    self.write_byte((arg >> 8).to_int())
    self.write_byte(arg.to_int())
  } else if arg <= 0xFFFF_FFFFUL {
    self.write_byte(prefix | 26)
    self.write_byte((arg >> 24).to_int())
    self.write_byte((arg >> 16).to_int())
    self.write_byte((arg >> 8).to_int())
    self.write_byte(arg.to_int())
  } else {
    self.write_byte(prefix | 27)
    self.write_byte((arg >> 56).to_int())
    self.write_byte((arg >> 48).to_int())
    self.write_byte((arg >> 40).to_int())
    self.write_byte((arg >> 32).to_int())
    self.write_byte((arg >> 24).to_int())
    self.write_byte((arg >> 16).to_int())
    self.write_byte((arg >> 8).to_int())
    self.write_byte(arg.to_int())
  }
}

///|
fn CborWriter::write_unsigned_f(self : CborWriter, v : Double) -> Unit raise CborFail {
  if !is_non_neg_safe_int(v) {
    raise CborFail("unsupported-object", "CBOR argument is outside uint64")
  }
  self.write_initial(0, v.to_int64().reinterpret_as_uint64())
}

///|
fn CborWriter::write_signed_f(self : CborWriter, v : Double) -> Unit raise CborFail {
  if !is_safe_int(v) {
    raise CborFail("unsupported-object", "native CBOR integer is not safe")
  }
  let iv = v.to_int64()
  if iv >= 0L {
    self.write_initial(0, iv.reinterpret_as_uint64())
  } else {
    self.write_initial(1, (-1L - iv).reinterpret_as_uint64())
  }
}

///|
fn CborWriter::write_tag(self : CborWriter, tag : UInt64) -> Unit {
  self.write_initial(6, tag)
}

///|
fn CborWriter::write_array_header(self : CborWriter, len : Int) -> Unit {
  self.write_initial(4, len.to_uint64())
}

///|
fn CborWriter::write_bytes(self : CborWriter, bytes : Bytes) -> Unit {
  self.write_initial(2, bytes.length().to_uint64())
  self.write_raw(bytes)
}

///|
fn CborWriter::write_empty_tagged_bytes(self : CborWriter, tag : UInt64) -> Unit {
  self.write_tag(tag)
  self.write_initial(2, 0UL)
}

///|
fn CborWriter::finish(self : CborWriter) -> Bytes {
  Bytes::from_array(self.buf)
}

///|
fn encode_number_bytes(value : Double) -> Bytes {
  let bits = if value.is_nan() {
    canonical_nan_bits
  } else {
    value.reinterpret_as_uint64()
  }
  let out = FixedArray::make(8, b'\x00')
  out[0] = ((bits >> 56) & 0xFFUL).to_int().to_byte()
  out[1] = ((bits >> 48) & 0xFFUL).to_int().to_byte()
  out[2] = ((bits >> 40) & 0xFFUL).to_int().to_byte()
  out[3] = ((bits >> 32) & 0xFFUL).to_int().to_byte()
  out[4] = ((bits >> 24) & 0xFFUL).to_int().to_byte()
  out[5] = ((bits >> 16) & 0xFFUL).to_int().to_byte()
  out[6] = ((bits >> 8) & 0xFFUL).to_int().to_byte()
  out[7] = (bits & 0xFFUL).to_int().to_byte()
  Bytes::from_array(out)
}

///|
fn parse_hex_digit_any(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else if c >= 0x41 && c <= 0x46 {
    c - 0x41 + 10
  } else {
    -1
  }
}

///|
fn bigint_hex_to_bytes(hex : String) -> Bytes raise CborFail {
  let len = hex.length()
  let mut start = 0
  while start < len && hex.code_unit_at(start).to_int() == 0x30 {
    start = start + 1
  }
  let rem = len - start
  if rem == 0 {
    return empty_bytes
  }
  let byte_len = (rem + 1) / 2
  let out = FixedArray::make(byte_len, b'\x00')
  let mut idx = start
  let mut out_idx = 0
  if rem % 2 == 1 {
    let hi = parse_hex_digit_any(hex.code_unit_at(idx).to_int())
    if hi < 0 {
      raise CborFail("unsupported-object", "invalid BigInt hex magnitude")
    }
    out[0] = hi.to_byte()
    idx = idx + 1
    out_idx = 1
  }
  while idx < len {
    let hi = parse_hex_digit_any(hex.code_unit_at(idx).to_int())
    let lo = parse_hex_digit_any(hex.code_unit_at(idx + 1).to_int())
    if hi < 0 || lo < 0 {
      raise CborFail("unsupported-object", "invalid BigInt hex magnitude")
    }
    out[out_idx] = ((hi << 4) | lo).to_byte()
    idx = idx + 2
    out_idx = out_idx + 1
  }
  Bytes::from_array(out)
}

///|
fn bytes_to_lower_hex(bytes : Bytes) -> String {
  let len = bytes.length()
  if len == 0 {
    return ""
  }
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let b = bytes[i].to_int()
    buf.write_char(lower_hex_char((b >> 4) & 0xF))
    buf.write_char(lower_hex_char(b & 0xF))
  }
  buf.to_string()
}

///|
fn encode_cbor_node(writer : CborWriter, node : CborNode) -> Unit raise CborFail {
  match node.kind {
    0 => writer.write_byte(0xF6) // null
    1 => writer.write_byte(if node.boolVal { 0xF5 } else { 0xF4 }) // bool
    2 => writer.write_empty_tagged_bytes(tag_undefined) // undefined
    3 => writer.write_empty_tagged_bytes(tag_hole) // hole
    4 => {
      // number
      writer.write_tag(tag_number)
      writer.write_bytes(encode_number_bytes(node.numVal))
    }
    5 => {
      // bigint: intVal = sign (0 or 1), strVal = hex magnitude
      let mag = bigint_hex_to_bytes(node.strVal)
      let sign = if mag.length() == 0 { 0UL } else if node.intVal != 0 { 1UL } else { 0UL }
      writer.write_tag(tag_bigint)
      writer.write_array_header(2)
      writer.write_initial(0, sign)
      writer.write_bytes(mag)
    }
    6 => {
      // date: boolVal = valid, numVal = epochMillis
      writer.write_tag(tag_date)
      if !node.boolVal || node.numVal.is_nan() {
        writer.write_array_header(1)
        writer.write_byte(0xF4)
      } else {
        writer.write_array_header(2)
        writer.write_byte(0xF5)
        writer.write_signed_f(node.numVal)
      }
    }
    7 => {
      // arrayBuffer
      writer.write_tag(tag_array_buffer)
      writer.write_bytes(node.bytesVal)
    }
    8 => {
      // arrayBufferView: intVal=subtype, numVal2=byteOffset, numVal3=logicalLength, bytesVal=backing
      writer.write_tag(tag_array_buffer_view)
      writer.write_array_header(4)
      writer.write_initial(0, node.intVal.to_uint64())
      writer.write_unsigned_f(node.numVal2)
      writer.write_unsigned_f(node.numVal3)
      writer.write_bytes(node.bytesVal)
    }
    9 => {
      // object: boolVal=nullProto, keys, children
      let len = node.keys.length()
      let entries : Array[(Bytes, CborNode)] = []
      for i = 0; i < len; i = i + 1 {
        entries.push((encode_clone_string_bytes(node.keys[i]), node.children[i]))
      }
      entries.sort_by(fn(a, b) { compare_bytes(a.0, b.0) })
      writer.write_tag(tag_object)
      writer.write_array_header(2)
      writer.write_initial(0, if node.boolVal { 1UL } else { 0UL })
      writer.write_array_header(len)
      for i = 0; i < len; i = i + 1 {
        writer.write_array_header(2)
        writer.write_tag(tag_clone_string)
        writer.write_bytes(entries[i].0)
        encode_cbor_node(writer, entries[i].1)
      }
    }
    10 => {
      // fieldPresence: fieldIds, states (already sorted/validated by constructor, sort defensively)
      let len = node.fieldIds.length()
      writer.write_tag(tag_field_presence)
      writer.write_array_header(len)
      for i = 0; i < len; i = i + 1 {
        writer.write_array_header(2)
        writer.write_unsigned_f(node.fieldIds[i])
        writer.write_initial(0, node.states[i].to_uint64())
      }
    }
    11 => {
      // array: children (holes are kind=3)
      let len = node.children.length()
      writer.write_tag(tag_array)
      writer.write_array_header(2)
      writer.write_initial(0, len.to_uint64())
      writer.write_array_header(len)
      for i = 0; i < len; i = i + 1 {
        encode_cbor_node(writer, node.children[i])
      }
    }
    12 => {
      // logicalRecord: fieldIds, children
      let len = node.fieldIds.length()
      writer.write_tag(tag_logical_record)
      writer.write_array_header(len)
      for i = 0; i < len; i = i + 1 {
        writer.write_array_header(2)
        writer.write_unsigned_f(node.fieldIds[i])
        encode_cbor_node(writer, node.children[i])
      }
    }
    13 => {
      // cloneString
      writer.write_tag(tag_clone_string)
      writer.write_bytes(encode_clone_string_bytes(node.strVal))
    }
    _ => raise CborFail("unsupported-type", "unsupported CborNode kind")
  }
}

///|
priv struct CborReader {
  bytes : Bytes
  mut offset : Int
}

///|
fn CborReader::new(bytes : Bytes) -> CborReader {
  { bytes, offset: 0 }
}

///|
fn CborReader::done(self : CborReader) -> Bool {
  self.offset == self.bytes.length()
}

///|
fn CborReader::peek_major(self : CborReader) -> Int raise CborFail {
  if self.offset >= self.bytes.length() {
    raise CborFail("malformed-cbor", "unexpected end of CBOR input")
  }
  self.bytes[self.offset].to_int() >> 5
}

///|
fn CborReader::read_byte(self : CborReader) -> Int raise CborFail {
  if self.offset >= self.bytes.length() {
    raise CborFail("malformed-cbor", "unexpected end of CBOR input")
  }
  let b = self.bytes[self.offset].to_int()
  self.offset = self.offset + 1
  b
}

///|
fn CborReader::read_be_u64(self : CborReader, byte_len : Int) -> UInt64 raise CborFail {
  if self.offset + byte_len > self.bytes.length() {
    raise CborFail("malformed-cbor", "truncated CBOR argument")
  }
  let mut value = 0UL
  for i = 0; i < byte_len; i = i + 1 {
    value = (value << 8) | self.bytes[self.offset + i].to_int().to_uint64()
  }
  self.offset = self.offset + byte_len
  value
}

///|
fn CborReader::read_head(self : CborReader, expected_major : Int) -> (Int, UInt64) raise CborFail {
  let initial = self.read_byte()
  let major = initial >> 5
  let additional = initial & 0x1F
  if expected_major >= 0 && major != expected_major {
    raise CborFail(
      "malformed-cbor",
      "expected CBOR major type " + expected_major.to_string() + ", received " + major.to_string(),
    )
  }
  if additional == 31 {
    raise CborFail("malformed-cbor", "indefinite-length CBOR is forbidden")
  }
  if additional >= 28 {
    raise CborFail("malformed-cbor", "reserved CBOR additional information")
  }
  let arg : UInt64 = if additional < 24 {
    additional.to_uint64()
  } else {
    let (byte_len, minimum) : (Int, UInt64) = if additional == 24 {
      (1, 24UL)
    } else if additional == 25 {
      (2, 0x100UL)
    } else if additional == 26 {
      (4, 0x1_0000UL)
    } else {
      (8, 0x1_0000_0000UL)
    }
    let v = self.read_be_u64(byte_len)
    if v < minimum {
      raise CborFail("malformed-cbor", "non-shortest CBOR integer or length")
    }
    v
  }
  (major, arg)
}

///|
fn CborReader::read_unsigned(self : CborReader, maximum : UInt64) -> UInt64 raise CborFail {
  let (_, arg) = self.read_head(0)
  if arg > maximum {
    raise CborFail("malformed-cbor", "unsigned integer exceeds its field range")
  }
  arg
}

///|
fn CborReader::read_tag(self : CborReader) -> UInt64 raise CborFail {
  let (_, arg) = self.read_head(6)
  if arg < tag_undefined || arg > tag_clone_string {
    raise CborFail("malformed-cbor", "unsupported application tag")
  }
  arg
}

///|
fn CborReader::read_length(self : CborReader, major : Int) -> Int raise CborFail {
  let (_, arg) = self.read_head(major)
  if arg > max_safe_u64 {
    raise CborFail("malformed-cbor", "CBOR length exceeds safe allocation range")
  }
  let remaining = (self.bytes.length() - self.offset).to_uint64()
  if arg > remaining {
    raise CborFail("malformed-cbor", "CBOR length exceeds remaining input")
  }
  arg.to_int()
}

///|
fn CborReader::read_bytes(self : CborReader, expected_len : Int) -> Bytes raise CborFail {
  let len = self.read_length(2)
  if expected_len >= 0 && len != expected_len {
    raise CborFail(
      "malformed-cbor",
      "expected " + expected_len.to_string() + " payload bytes, received " + len.to_string(),
    )
  }
  let out = FixedArray::make(len, b'\x00')
  for i = 0; i < len; i = i + 1 {
    out[i] = self.bytes[self.offset + i]
  }
  self.offset = self.offset + len
  Bytes::from_array(out)
}

///|
fn CborReader::read_array_length(self : CborReader, expected_len : Int) -> Int raise CborFail {
  let len = self.read_length(4)
  if expected_len >= 0 && len != expected_len {
    raise CborFail(
      "malformed-cbor",
      "expected " + expected_len.to_string() + " array items, received " + len.to_string(),
    )
  }
  len
}

///|
fn CborReader::read_boolean(self : CborReader) -> Bool raise CborFail {
  let b = self.read_byte()
  if b == 0xF4 {
    false
  } else if b == 0xF5 {
    true
  } else {
    raise CborFail("malformed-cbor", "expected canonical CBOR boolean")
  }
}

///|
fn view_bytes_per_element(subtype : Int) -> Int {
  match subtype {
    0 | 1 | 2 | 3 => 1
    4 | 5 => 2
    6 | 7 | 8 => 4
    _ => 8
  }
}

///|
fn decode_number_node(bytes : Bytes) -> CborNode raise CborFail {
  let mut bits = 0UL
  for i = 0; i < 8; i = i + 1 {
    bits = (bits << 8) | bytes[i].to_int().to_uint64()
  }
  let value = bits.reinterpret_as_double()
  if value.is_nan() && bits != canonical_nan_bits {
    raise CborFail("malformed-cbor", "NaN must use the canonical binary64 payload")
  }
  make_node(4, num_val=value)
}

///|
fn decode_bigint_node(reader : CborReader) -> CborNode raise CborFail {
  let _ = reader.read_array_length(2)
  let sign = reader.read_unsigned(1UL).to_int()
  let mag = reader.read_bytes(-1)
  if mag.length() > 0 && mag[0] == b'\x00' {
    raise CborFail("malformed-cbor", "BigInt magnitude has a leading zero")
  }
  if sign == 1 && mag.length() == 0 {
    raise CborFail("malformed-cbor", "BigInt negative zero is forbidden")
  }
  make_node(5, int_val=sign, str_val=bytes_to_lower_hex(mag))
}

///|
fn decode_date_node(reader : CborReader) -> CborNode raise CborFail {
  let len = reader.read_array_length(-1)
  if len != 1 && len != 2 {
    raise CborFail("malformed-cbor", "Date payload must have one or two items")
  }
  let valid = reader.read_boolean()
  if !valid {
    if len != 1 {
      raise CborFail("malformed-cbor", "invalid Date payload must be [false]")
    }
    return make_node(6, bool_val=false, num_val=0.0 / 0.0)
  }
  if len != 2 {
    raise CborFail("malformed-cbor", "valid Date payload must include epoch milliseconds")
  }
  let (major, arg) = reader.read_head(-1)
  let epoch_f : Double = if major == 0 {
    if arg > max_safe_u64 {
      raise CborFail("malformed-cbor", "Date epoch exceeds JavaScript's exact integer range")
    }
    if arg > max_date_epoch_u64 {
      raise CborFail("malformed-cbor", "Date epoch is outside the valid range")
    }
    arg.to_double()
  } else if major == 1 {
    if arg >= max_safe_u64 {
      raise CborFail("malformed-cbor", "Date epoch exceeds JavaScript's exact integer range")
    }
    if arg >= max_date_epoch_u64 {
      raise CborFail("malformed-cbor", "Date epoch is outside the valid range")
    }
    (-1L - arg.reinterpret_as_int64()).to_double()
  } else {
    raise CborFail("malformed-cbor", "expected a native CBOR integer")
  }
  make_node(6, bool_val=true, num_val=epoch_f)
}

///|
fn decode_view_node(reader : CborReader) -> CborNode raise CborFail {
  let _ = reader.read_array_length(4)
  let subtype = reader.read_unsigned(11UL).to_int()
  let byte_offset_u64 = reader.read_unsigned(0xFFFF_FFFF_FFFF_FFFFUL)
  let logical_len_u64 = reader.read_unsigned(0xFFFF_FFFF_FFFF_FFFFUL)
  if byte_offset_u64 > max_safe_u64 || logical_len_u64 > max_safe_u64 {
    raise CborFail("malformed-cbor", "view offset or length exceeds JavaScript's exact integer range")
  }
  let backing = reader.read_bytes(-1)
  let bpe = view_bytes_per_element(subtype).to_uint64()
  let backing_len = backing.length().to_uint64()
  if byte_offset_u64 % bpe != 0UL || byte_offset_u64 > backing_len {
    raise CborFail("malformed-cbor", "view offset/length is misaligned or outside its backing bytes")
  }
  let max_elems = (backing_len - byte_offset_u64) / bpe
  if logical_len_u64 > max_elems {
    raise CborFail("malformed-cbor", "view offset/length is misaligned or outside its backing bytes")
  }
  make_node(
    8,
    int_val=subtype,
    num_val2=byte_offset_u64.to_double(),
    num_val3=logical_len_u64.to_double(),
    bytes_val=backing,
  )
}

///|
fn decode_object_node(reader : CborReader) -> CborNode raise CborFail {
  let _ = reader.read_array_length(2)
  let proto = reader.read_unsigned(1UL).to_int()
  let entry_count = reader.read_array_length(-1)
  let keys = FixedArray::make(entry_count, "")
  let children = FixedArray::make(entry_count, make_node(0))
  let mut prev_key_bytes : Bytes? = None
  for i = 0; i < entry_count; i = i + 1 {
    let _ = reader.read_array_length(2)
    if reader.read_tag() != tag_clone_string {
      raise CborFail("malformed-cbor", "object key must use clone-string tag 60011")
    }
    let key_bytes = reader.read_bytes(-1)
    match prev_key_bytes {
      Some(prev) =>
        if compare_bytes(prev, key_bytes) >= 0 {
          raise CborFail("malformed-cbor", "object keys are duplicated or not byte-sorted")
        }
      None => ()
    }
    prev_key_bytes = Some(key_bytes)
    keys[i] = decode_clone_string_bytes(key_bytes)
    children[i] = decode_logical_node(reader, false)
  }
  make_node(9, bool_val=proto == 1, keys~, children~)
}

///|
fn decode_field_presence_node(reader : CborReader) -> CborNode raise CborFail {
  let count = reader.read_array_length(-1)
  let fids = FixedArray::make(count, 0.0)
  let states = FixedArray::make(count, 0)
  let mut prev : Int64 = -1L
  for i = 0; i < count; i = i + 1 {
    let _ = reader.read_array_length(2)
    let fid = reader.read_unsigned(max_uint32_u64).reinterpret_as_int64()
    let st = reader.read_unsigned(2UL).to_int()
    if fid <= prev {
      raise CborFail("malformed-cbor", "field-presence ids are duplicated or not sorted")
    }
    prev = fid
    fids[i] = fid.to_double()
    states[i] = st
  }
  make_node(10, field_ids=fids, states~)
}

///|
fn decode_array_node(reader : CborReader) -> CborNode raise CborFail {
  let _ = reader.read_array_length(2)
  let declared_len = reader.read_unsigned(max_uint32_u64).to_int()
  let slot_count = reader.read_array_length(-1)
  if slot_count != declared_len {
    raise CborFail("malformed-cbor", "array slot count differs from declared length")
  }
  let children = FixedArray::make(slot_count, make_node(0))
  for i = 0; i < slot_count; i = i + 1 {
    children[i] = decode_logical_node(reader, true)
  }
  make_node(11, children~)
}

///|
fn decode_logical_record_node(reader : CborReader) -> CborNode raise CborFail {
  let count = reader.read_array_length(-1)
  let fids = FixedArray::make(count, 0.0)
  let children = FixedArray::make(count, make_node(0))
  let mut prev : Int64 = -1L
  let mut presence_count = 0
  for i = 0; i < count; i = i + 1 {
    let _ = reader.read_array_length(2)
    let fid = reader.read_unsigned(max_uint32_u64).reinterpret_as_int64()
    if fid <= prev {
      raise CborFail("malformed-cbor", "logical-record field ids are duplicated or not sorted")
    }
    prev = fid
    let val = decode_logical_node(reader, false)
    if val.kind == 10 {
      presence_count = presence_count + 1
    }
    fids[i] = fid.to_double()
    children[i] = val
  }
  if presence_count != 1 {
    raise CborFail("malformed-cbor", "logical record must contain exactly one field-presence value")
  }
  make_node(12, field_ids=fids, children~)
}

///|
fn decode_logical_node(reader : CborReader, allow_hole : Bool) -> CborNode raise CborFail {
  let major = reader.peek_major()
  if major == 7 {
    let b = reader.read_byte()
    if b == 0xF4 {
      return make_node(1, bool_val=false)
    } else if b == 0xF5 {
      return make_node(1, bool_val=true)
    } else if b == 0xF6 {
      return make_node(0)
    } else {
      raise CborFail("malformed-cbor", "only null, false, and true may use native CBOR simple values")
    }
  }
  if major != 6 {
    raise CborFail("malformed-cbor", "logical value must use a canonical application tag")
  }
  let tag = reader.read_tag()
  if tag == tag_undefined {
    let _ = reader.read_bytes(0)
    make_node(2)
  } else if tag == tag_hole {
    let _ = reader.read_bytes(0)
    if !allow_hole {
      raise CborFail("malformed-cbor", "array-hole tag is only valid inside tag 60009")
    }
    make_node(3)
  } else if tag == tag_number {
    decode_number_node(reader.read_bytes(8))
  } else if tag == tag_bigint {
    decode_bigint_node(reader)
  } else if tag == tag_date {
    decode_date_node(reader)
  } else if tag == tag_array_buffer {
    make_node(7, bytes_val=reader.read_bytes(-1))
  } else if tag == tag_array_buffer_view {
    decode_view_node(reader)
  } else if tag == tag_object {
    decode_object_node(reader)
  } else if tag == tag_field_presence {
    decode_field_presence_node(reader)
  } else if tag == tag_array {
    decode_array_node(reader)
  } else if tag == tag_logical_record {
    decode_logical_record_node(reader)
  } else {
    make_node(13, str_val=decode_clone_string_bytes(reader.read_bytes(-1)))
  }
}

///|
fn decode_complete(bytes : Bytes) -> CborNode raise CborFail {
  let reader = CborReader::new(bytes)
  let node = decode_logical_node(reader, false)
  if !reader.done() {
    raise CborFail("malformed-cbor", "trailing bytes after logical value")
  }
  node
}

///|
#export_name("encodeCanonicalCloneCborV1Core")
pub fn encode_canonical_clone_cbor_v1_core(node : CborNode) -> CborEncodeResult {
  let writer = CborWriter::new()
  try {
    encode_cbor_node(writer, node)
    { ok: true, errorCode: None, errorMessage: None, bytes: Some(writer.finish()) }
  } catch {
    CborFail(code, msg) =>
      { ok: false, errorCode: Some(code), errorMessage: Some(msg), bytes: None }
  }
}

///|
#export_name("decodeCanonicalCloneCborV1Core")
pub fn decode_canonical_clone_cbor_v1_core(bytes : Bytes) -> CborDecodeResult {
  try {
    let node = decode_complete(bytes)
    { ok: true, errorCode: None, errorMessage: None, node: Some(node) }
  } catch {
    CborFail(code, msg) =>
      { ok: false, errorCode: Some(code), errorMessage: Some(msg), node: None }
  }
}

///|
#export_name("digestCanonicalCloneCborV1Core")
pub fn digest_canonical_clone_cbor_v1_core(node : CborNode) -> CborDigestResult {
  let writer = CborWriter::new()
  try {
    encode_cbor_node(writer, node)
    let encoded = writer.finish()
    {
      ok: true,
      errorCode: None,
      errorMessage: None,
      digest: Some(sha256_hex_two_parts(cbor_digest_prefix, encoded)),
    }
  } catch {
    CborFail(code, msg) =>
      { ok: false, errorCode: Some(code), errorMessage: Some(msg), digest: None }
  }
}

///|
#export_name("digestCanonicalCloneCborV1BytesCore")
pub fn digest_canonical_clone_cbor_v1_bytes_core(bytes : Bytes) -> CborDigestResult {
  try {
    let _ = decode_complete(bytes)
    {
      ok: true,
      errorCode: None,
      errorMessage: None,
      digest: Some(sha256_hex_two_parts(cbor_digest_prefix, bytes)),
    }
  } catch {
    CborFail(code, msg) =>
      { ok: false, errorCode: Some(code), errorMessage: Some(msg), digest: None }
  }
}
