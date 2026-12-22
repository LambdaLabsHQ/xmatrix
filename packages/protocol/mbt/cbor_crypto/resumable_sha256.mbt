///|
let sha256_k : FixedArray[UInt] = [
  0x428a2f98U, 0x71374491U, 0xb5c0fbcfU, 0xe9b5dba5U, 0x3956c25bU, 0x59f111f1U, 0x923f82a4U, 0xab1c5ed5U,
  0xd807aa98U, 0x12835b01U, 0x243185beU, 0x550c7dc3U, 0x72be5d74U, 0x80deb1feU, 0x9bdc06a7U, 0xc19bf174U,
  0xe49b69c1U, 0xefbe4786U, 0x0fc19dc6U, 0x240ca1ccU, 0x2de92c6fU, 0x4a7484aaU, 0x5cb0a9dcU, 0x76f988daU,
  0x983e5152U, 0xa831c66dU, 0xb00327c8U, 0xbf597fc7U, 0xc6e00bf3U, 0xd5a79147U, 0x06ca6351U, 0x14292967U,
  0x27b70a85U, 0x2e1b2138U, 0x4d2c6dfcU, 0x53380d13U, 0x650a7354U, 0x766a0abbU, 0x81c2c92eU, 0x92722c85U,
  0xa2bfe8a1U, 0xa81a664bU, 0xc24b8b70U, 0xc76c51a3U, 0xd192e819U, 0xd6990624U, 0xf40e3585U, 0x106aa070U,
  0x19a4c116U, 0x1e376c08U, 0x2748774cU, 0x34b0bcb5U, 0x391c0cb3U, 0x4ed8aa4aU, 0x5b9cca4fU, 0x682e6ff3U,
  0x748f82eeU, 0x78a5636fU, 0x84c87814U, 0x8cc70208U, 0x90befffaU, 0xa4506cebU, 0xbef9a3f7U, 0xc67178f2U,
]

///|
let sha256_init_words : FixedArray[UInt] = [
  0x6a09e667U, 0xbb67ae85U, 0x3c6ef372U, 0xa54ff53aU,
  0x510e527fU, 0x9b05688cU, 0x1f83d9abU, 0x5be0cd19U,
]

///|
let sha256_initial_hex : String = "6a09e667bb67ae853c6ef372a54ff53a510e527f9b05688c1f83d9ab5be0cd19"

///|
pub(all) struct Sha256State {
  words : FixedArray[UInt]
  block : FixedArray[Byte]
  schedule : FixedArray[UInt]
  mut pending : Int
  mut processed : Double
}

///|
pub(all) struct MultipartSha256PartInput {
  etag : String
  inState : String
  outState : String
}

///|
fn rotr32(x : UInt, n : Int) -> UInt {
  (x >> n) | (x << (32 - n))
}

///|
fn words_to_hex(words : FixedArray[UInt]) -> String {
  let buf = StringBuilder()
  for i = 0; i < 8; i = i + 1 {
    let w = words[i]
    for shift = 28; shift >= 0; shift = shift - 4 {
      buf.write_char(lower_hex_char(((w >> shift) & 0xFU).reinterpret_as_int()))
    }
  }
  buf.to_string()
}

///|
fn hex_nibble(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else {
    c - 0x61 + 10
  }
}

///|
fn parse_hex_u32(s : String, offset : Int) -> UInt {
  let mut v = 0U
  for i = 0; i < 8; i = i + 1 {
    v = (v << 4) | hex_nibble(s.code_unit_at(offset + i).to_int()).reinterpret_as_uint()
  }
  v
}

///|
fn compress_block_from_fixed(
  state : FixedArray[UInt],
  schedule : FixedArray[UInt],
  data : FixedArray[Byte],
  offset : Int,
) -> Unit {
  for i = 0; i < 16; i = i + 1 {
    let idx = offset + (i << 2)
    schedule[i] = (data[idx].to_uint() << 24) |
      (data[idx + 1].to_uint() << 16) |
      (data[idx + 2].to_uint() << 8) |
      data[idx + 3].to_uint()
  }
  compress_schedule(state, schedule)
}

///|
fn compress_block_from_bytes(
  state : FixedArray[UInt],
  schedule : FixedArray[UInt],
  data : Bytes,
  offset : Int,
) -> Unit {
  for i = 0; i < 16; i = i + 1 {
    let idx = offset + (i << 2)
    schedule[i] = (data[idx].to_uint() << 24) |
      (data[idx + 1].to_uint() << 16) |
      (data[idx + 2].to_uint() << 8) |
      data[idx + 3].to_uint()
  }
  compress_schedule(state, schedule)
}

///|
fn compress_schedule(state : FixedArray[UInt], w : FixedArray[UInt]) -> Unit {
  for i = 16; i < 64; i = i + 1 {
    let a = w[i - 15]
    let b = w[i - 2]
    let s0 = rotr32(a, 7) ^ rotr32(a, 18) ^ (a >> 3)
    let s1 = rotr32(b, 17) ^ rotr32(b, 19) ^ (b >> 10)
    w[i] = w[i - 16] + s0 + w[i - 7] + s1
  }
  let mut a = state[0]
  let mut b = state[1]
  let mut c = state[2]
  let mut d = state[3]
  let mut e = state[4]
  let mut f = state[5]
  let mut g = state[6]
  let mut h = state[7]
  for i = 0; i < 64; i = i + 1 {
    let s1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)
    let ch = g ^ (e & (f ^ g))
    let t1 = h + s1 + ch + sha256_k[i] + w[i]
    let s0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)
    let maj = (a & b) | (c & (a | b))
    let t2 = s0 + maj
    h = g
    g = f
    f = e
    e = d + t1
    d = c
    c = b
    b = a
    a = t1 + t2
  }
  state[0] = state[0] + a
  state[1] = state[1] + b
  state[2] = state[2] + c
  state[3] = state[3] + d
  state[4] = state[4] + e
  state[5] = state[5] + f
  state[6] = state[6] + g
  state[7] = state[7] + h
}

///|
#export_name("sha256InitialState")
pub fn sha256_initial_state() -> String {
  sha256_initial_hex
}

///|
#export_name("sha256New")
pub fn sha256_new() -> Sha256State {
  let words = FixedArray::make(8, 0U)
  for i = 0; i < 8; i = i + 1 {
    words[i] = sha256_init_words[i]
  }
  {
    words,
    block: FixedArray::make(64, b'\x00'),
    schedule: FixedArray::make(64, 0U),
    pending: 0,
    processed: 0.0,
  }
}

///|
#export_name("sha256Resume")
pub fn sha256_resume(state_hex : String, processed_bytes : Double) -> Sha256State? {
  if !is_lowercase_sha256(state_hex) ||
    !is_safe_int(processed_bytes) ||
    processed_bytes <= 0.0 ||
    processed_bytes % 64.0 != 0.0 {
    return None
  }
  let words = FixedArray::make(8, 0U)
  for i = 0; i < 8; i = i + 1 {
    words[i] = parse_hex_u32(state_hex, i * 8)
  }
  Some({
    words,
    block: FixedArray::make(64, b'\x00'),
    schedule: FixedArray::make(64, 0U),
    pending: 0,
    processed: processed_bytes,
  })
}

///|
#export_name("sha256BytesCount")
pub fn sha256_bytes_count(ctx : Sha256State) -> Double {
  ctx.processed + ctx.pending.to_double()
}

///|
#export_name("sha256Update")
pub fn sha256_update(ctx : Sha256State, data : Bytes) -> Unit {
  let len = data.length()
  let mut offset = 0
  if ctx.pending > 0 {
    let space = 64 - ctx.pending
    let take = if len < space { len } else { space }
    for i = 0; i < take; i = i + 1 {
      ctx.block[ctx.pending + i] = data[i]
    }
    ctx.pending = ctx.pending + take
    offset = take
    if ctx.pending < 64 {
      return
    }
    compress_block_from_fixed(ctx.words, ctx.schedule, ctx.block, 0)
    ctx.processed = ctx.processed + 64.0
    ctx.pending = 0
  }
  while offset + 64 <= len {
    compress_block_from_bytes(ctx.words, ctx.schedule, data, offset)
    ctx.processed = ctx.processed + 64.0
    offset = offset + 64
  }
  if offset < len {
    let rem = len - offset
    for i = 0; i < rem; i = i + 1 {
      ctx.block[i] = data[offset + i]
    }
    ctx.pending = rem
  }
}

///|
#export_name("sha256Save")
pub fn sha256_save(ctx : Sha256State) -> String? {
  if ctx.pending != 0 {
    return None
  }
  Some(words_to_hex(ctx.words))
}

///|
fn sha256_finish_words(ctx : Sha256State) -> FixedArray[UInt] {
  let total = sha256_bytes_count(ctx)
  let tail_len = if ctx.pending < 56 { 64 } else { 128 }
  let tail = FixedArray::make(tail_len, b'\x00')
  for i = 0; i < ctx.pending; i = i + 1 {
    tail[i] = ctx.block[i]
  }
  tail[ctx.pending] = b'\x80'
  let total_bits = total.to_int64().reinterpret_as_uint64() << 3
  let hi = (total_bits >> 32).to_uint()
  let lo = total_bits.to_uint()
  let hi_off = tail_len - 8
  tail[hi_off] = ((hi >> 24) & 0xFFU).reinterpret_as_int().to_byte()
  tail[hi_off + 1] = ((hi >> 16) & 0xFFU).reinterpret_as_int().to_byte()
  tail[hi_off + 2] = ((hi >> 8) & 0xFFU).reinterpret_as_int().to_byte()
  tail[hi_off + 3] = (hi & 0xFFU).reinterpret_as_int().to_byte()
  let lo_off = tail_len - 4
  tail[lo_off] = ((lo >> 24) & 0xFFU).reinterpret_as_int().to_byte()
  tail[lo_off + 1] = ((lo >> 16) & 0xFFU).reinterpret_as_int().to_byte()
  tail[lo_off + 2] = ((lo >> 8) & 0xFFU).reinterpret_as_int().to_byte()
  tail[lo_off + 3] = (lo & 0xFFU).reinterpret_as_int().to_byte()
  let words = FixedArray::make(8, 0U)
  for i = 0; i < 8; i = i + 1 {
    words[i] = ctx.words[i]
  }
  let mut off = 0
  while off < tail_len {
    compress_block_from_fixed(words, ctx.schedule, tail, off)
    off = off + 64
  }
  words
}

///|
#export_name("sha256DigestHex")
pub fn sha256_digest_hex(ctx : Sha256State) -> String {
  words_to_hex(sha256_finish_words(ctx))
}

///|
#export_name("sha256DigestBytes")
pub fn sha256_digest_bytes(ctx : Sha256State) -> Bytes {
  let words = sha256_finish_words(ctx)
  let out = FixedArray::make(32, b'\x00')
  for i = 0; i < 8; i = i + 1 {
    let w = words[i]
    let base = i * 4
    out[base] = ((w >> 24) & 0xFFU).reinterpret_as_int().to_byte()
    out[base + 1] = ((w >> 16) & 0xFFU).reinterpret_as_int().to_byte()
    out[base + 2] = ((w >> 8) & 0xFFU).reinterpret_as_int().to_byte()
    out[base + 3] = (w & 0xFFU).reinterpret_as_int().to_byte()
  }
  Bytes::from_array(out)
}

///|
#export_name("verifyMultipartSha256Chain")
pub fn verify_multipart_sha256_chain(
  part_count : Double,
  expected_digest : String,
  parts : FixedArray[MultipartSha256PartInput?],
) -> FixedArray[String]? {
  if !is_safe_int(part_count) ||
    part_count < 1.0 ||
    !is_lowercase_sha256(expected_digest) {
    return None
  }
  let count = part_count.to_int()
  if parts.length() != count {
    return None
  }
  let etags = FixedArray::make(count, "")
  let mut expected_in = sha256_initial_hex
  for i = 0; i < count; i = i + 1 {
    match parts[i] {
      None => return None
      Some(rec) => {
        if rec.etag.length() == 0 ||
          !is_lowercase_sha256(rec.inState) ||
          !is_lowercase_sha256(rec.outState) ||
          rec.inState != expected_in {
          return None
        }
        etags[i] = rec.etag
        expected_in = rec.outState
      }
    }
  }
  if expected_in == expected_digest {
    Some(etags)
  } else {
    None
  }
}

///|
fn sha256_hex_two_parts(prefix : Bytes, body : Bytes) -> String {
  let ctx = sha256_new()
  sha256_update(ctx, prefix)
  sha256_update(ctx, body)
  sha256_digest_hex(ctx)
}
