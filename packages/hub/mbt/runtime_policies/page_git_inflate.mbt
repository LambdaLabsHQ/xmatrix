///|
pub(all) struct MbtInflateResult {
  ok : Bool
  error : String
  data : Bytes
  end : Int
}

///|
priv struct InflateHuffman {
  counts : FixedArray[Int]
  symbols : FixedArray[Int]
}

///|
priv struct InflateReader {
  input : Bytes
  mut position : Int
  mut bit_buffer : UInt
  mut bit_count : Int
  mut error : String
}

///|
fn build_huffman(lengths : FixedArray[Int]) -> InflateHuffman {
  let counts : FixedArray[Int] = FixedArray::make(16, 0)
  let symbols : FixedArray[Int] = FixedArray::make(lengths.length(), 0)
  for i = 0; i < lengths.length(); i = i + 1 {
    let l = lengths[i]
    counts[l] = counts[l] + 1
  }
  counts[0] = 0
  let offsets : FixedArray[Int] = FixedArray::make(16, 0)
  for i = 1; i < 16; i = i + 1 {
    offsets[i] = offsets[i - 1] + counts[i - 1]
  }
  for i = 0; i < lengths.length(); i = i + 1 {
    let l = lengths[i]
    if l != 0 {
      let pos = offsets[l]
      symbols[pos] = i
      offsets[l] = pos + 1
    }
  }
  { counts, symbols }
}

///|
fn build_fixed_literals() -> InflateHuffman {
  let lengths : FixedArray[Int] = FixedArray::make(288, 8)
  for i = 144; i < 256; i = i + 1 {
    lengths[i] = 9
  }
  for i = 256; i < 280; i = i + 1 {
    lengths[i] = 7
  }
  build_huffman(lengths)
}

///|
fn build_fixed_distances() -> InflateHuffman {
  build_huffman(FixedArray::make(30, 5))
}

///|
fn reader_bits(r : InflateReader, count : Int) -> Int {
  while r.bit_count < count {
    if r.position >= r.input.length() {
      r.error = "truncated deflate stream"
      return 0
    }
    let byte = r.input[r.position].to_int().reinterpret_as_uint()
    r.position = r.position + 1
    r.bit_buffer = r.bit_buffer | (byte << r.bit_count)
    r.bit_count = r.bit_count + 8
  }
  let mask = (1U << count) - 1U
  let value = (r.bit_buffer & mask).reinterpret_as_int()
  r.bit_buffer = r.bit_buffer >> count
  r.bit_count = r.bit_count - count
  value
}

///|
fn reader_symbol(r : InflateReader, table : InflateHuffman) -> Int {
  let mut code = 0
  let mut first = 0
  let mut index = 0
  for length = 1; length < 16; length = length + 1 {
    code = code | reader_bits(r, 1)
    if r.error.length() > 0 {
      return 0
    }
    let count = table.counts[length]
    if code - count < first {
      return table.symbols[index + (code - first)]
    }
    index = index + count
    first = first + count
    first = first << 1
    code = code << 1
  }
  r.error = "invalid Huffman code"
  0
}

///|
fn reader_align(r : InflateReader) -> Unit {
  r.bit_buffer = 0U
  r.bit_count = 0
}

///|
fn inflate_err(msg : String) -> MbtInflateResult {
  { ok: false, error: msg, data: Bytes::make(0, b'\x00'), end: 0 }
}

///|
#export_name("inflateAt")
pub fn inflate_at(input : Bytes, start : Int) -> MbtInflateResult {
  if start < 0 || start + 2 > input.length() {
    return inflate_err("not a zlib stream")
  }
  let b0 = input[start].to_int()
  let b1 = input[start + 1].to_int()
  let header = (b0 << 8) | b1
  if (b0 & 0x0F) != 8 || header % 31 != 0 || (b1 & 0x20) != 0 {
    return inflate_err("not a zlib stream")
  }

  let length_base : FixedArray[Int] = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59,
    67, 83, 99, 115, 131, 163, 195, 227, 258,
  ]
  let length_extra : FixedArray[Int] = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5,
    5, 5, 5, 0,
  ]
  let dist_base : FixedArray[Int] = [
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513,
    769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
  ]
  let dist_extra : FixedArray[Int] = [
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10,
    11, 11, 12, 12, 13, 13,
  ]
  let code_length_order : FixedArray[Int] = [
    16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15,
  ]
  let fixed_literals = build_fixed_literals()
  let fixed_distances = build_fixed_distances()

  let reader : InflateReader = {
    input,
    position: start + 2,
    bit_buffer: 0U,
    bit_count: 0,
    error: "",
  }
  let out : Array[Byte] = []
  let mut last = 0
  while last == 0 {
    last = reader_bits(reader, 1)
    let block_type = reader_bits(reader, 2)
    if reader.error.length() > 0 {
      return inflate_err(reader.error)
    }
    if block_type == 0 {
      reader_align(reader)
      let at = reader.position
      if at + 4 > input.length() {
        return inflate_err("truncated deflate stream")
      }
      let size = input[at].to_int() | (input[at + 1].to_int() << 8)
      reader.position = at + 4
      if reader.position + size > input.length() {
        return inflate_err("truncated deflate stream")
      }
      for i = 0; i < size; i = i + 1 {
        out.push(input[reader.position + i])
      }
      reader.position = reader.position + size
      continue
    }
    let mut literals = fixed_literals
    let mut distances = fixed_distances
    if block_type == 2 {
      let literal_count = reader_bits(reader, 5) + 257
      let distance_count = reader_bits(reader, 5) + 1
      let code_count = reader_bits(reader, 4) + 4
      if reader.error.length() > 0 {
        return inflate_err(reader.error)
      }
      let code_lengths : FixedArray[Int] = FixedArray::make(19, 0)
      for i = 0; i < code_count; i = i + 1 {
        code_lengths[code_length_order[i]] = reader_bits(reader, 3)
      }
      if reader.error.length() > 0 {
        return inflate_err(reader.error)
      }
      let codes = build_huffman(code_lengths)
      let total_lengths = literal_count + distance_count
      let lengths : FixedArray[Int] = FixedArray::make(total_lengths, 0)
      let mut i = 0
      while i < total_lengths {
        let sym = reader_symbol(reader, codes)
        if reader.error.length() > 0 {
          return inflate_err(reader.error)
        }
        if sym < 16 {
          lengths[i] = sym
          i = i + 1
          continue
        }
        let repeat = if sym == 16 {
          3 + reader_bits(reader, 2)
        } else if sym == 17 {
          3 + reader_bits(reader, 3)
        } else {
          11 + reader_bits(reader, 7)
        }
        if reader.error.length() > 0 {
          return inflate_err(reader.error)
        }
        let val = if sym == 16 { lengths[i - 1] } else { 0 }
        let mut r_idx = 0
        while r_idx < repeat && i < total_lengths {
          lengths[i] = val
          i = i + 1
          r_idx = r_idx + 1
        }
      }
      let lit_lens : FixedArray[Int] = FixedArray::makei(literal_count, fn(idx) {
        lengths[idx]
      })
      let dist_lens : FixedArray[Int] = FixedArray::makei(
        distance_count,
        fn(idx) { lengths[literal_count + idx] },
      )
      literals = build_huffman(lit_lens)
      distances = build_huffman(dist_lens)
    } else if block_type != 1 {
      return inflate_err("invalid deflate block")
    }
    while true {
      let sym = reader_symbol(reader, literals)
      if reader.error.length() > 0 {
        return inflate_err(reader.error)
      }
      if sym < 256 {
        out.push(sym.to_byte())
        continue
      }
      if sym == 256 {
        break
      }
      let lidx = sym - 257
      let size = length_base[lidx] + reader_bits(reader, length_extra[lidx])
      let didx = reader_symbol(reader, distances)
      let distance = dist_base[didx] + reader_bits(reader, dist_extra[didx])
      if reader.error.length() > 0 {
        return inflate_err(reader.error)
      }
      for i = 0; i < size; i = i + 1 {
        let src_idx = out.length() - distance
        out.push(out[src_idx])
      }
    }
  }
  reader_align(reader)
  let data = Bytes::makei(out.length(), fn(idx) { out[idx] })
  { ok: true, error: "", data, end: reader.position + 4 }
}
