///|
priv enum SqliteVal {
  Null
  Int(Int64)
  Float(Double)
  Text(String)
  Blob
}

///|
priv struct SqliteVarint {
  value : Int64
  len : Int
}

///|
priv struct SqliteBtreeRow {
  rowid : Int64
  values : Array[SqliteVal]
}

///|
fn byte_at_or_zero(bytes : Bytes, idx : Int) -> Int {
  if idx >= 0 && idx < bytes.length() {
    bytes[idx].to_int()
  } else {
    0
  }
}

///|
fn read_u16_be(bytes : Bytes, offset : Int) -> Int {
  (byte_at_or_zero(bytes, offset) << 8) | byte_at_or_zero(bytes, offset + 1)
}

///|
fn read_u32_be_i64(bytes : Bytes, offset : Int) -> Int64 {
  let b0 = byte_at_or_zero(bytes, offset).to_int64()
  let b1 = byte_at_or_zero(bytes, offset + 1).to_int64()
  let b2 = byte_at_or_zero(bytes, offset + 2).to_int64()
  let b3 = byte_at_or_zero(bytes, offset + 3).to_int64()
  (b0 << 24) | (b1 << 16) | (b2 << 8) | b3
}

///|
fn read_sqlite_varint(bytes : Bytes, offset : Int) -> SqliteVarint {
  let mut acc = 0L
  for i = 0; i < 8; i = i + 1 {
    let b = byte_at_or_zero(bytes, offset + i)
    acc = (acc << 7) | (b & 0x7F).to_int64()
    if (b & 0x80) == 0 {
      return { value: acc, len: i + 1 }
    }
  }
  let last = byte_at_or_zero(bytes, offset + 8)
  acc = (acc << 8) | last.to_int64()
  { value: acc, len: 9 }
}

///|
fn read_signed_int_be(bytes : Bytes, offset : Int, width : Int) -> Int64 {
  if width == 8 {
    let mut u = 0UL
    for i = 0; i < 8; i = i + 1 {
      u = (u << 8) | byte_at_or_zero(bytes, offset + i).to_uint64()
    }
    return u.reinterpret_as_int64()
  }
  let mut acc = 0L
  for i = 0; i < width; i = i + 1 {
    acc = (acc << 8) | byte_at_or_zero(bytes, offset + i).to_int64()
  }
  let bits = width * 8
  let sign_bit = 1L << (bits - 1)
  if (acc & sign_bit) != 0L {
    acc - (1L << bits)
  } else {
    acc
  }
}

///|
fn read_f64_be(bytes : Bytes, offset : Int) -> Double {
  let mut u = 0UL
  for i = 0; i < 8; i = i + 1 {
    u = (u << 8) | byte_at_or_zero(bytes, offset + i).to_uint64()
  }
  u.reinterpret_as_double()
}

///|
fn slice_bytes_copy(bytes : Bytes, start : Int, len : Int) -> Bytes {
  let total = bytes.length()
  let s = if start < 0 { 0 } else if start > total { total } else { start }
  let avail = total - s
  let n = if len < 0 { 0 } else if len > avail { avail } else { len }
  Bytes::makei(n, i => bytes[s + i])
}

///|
fn decode_sqlite_text(
  bytes : Bytes,
  start : Int,
  len : Int,
  encoding : Int,
) -> String {
  let total = bytes.length()
  let s = if start < 0 { 0 } else if start > total { total } else { start }
  let end = if s + len > total { total } else if len < 0 { s } else { s + len }
  let view = bytes[s:end]
  if encoding == 2 {
    @utf16.decode_lossy(view, endianness=Little)
  } else if encoding == 3 {
    @utf16.decode_lossy(view, endianness=Big)
  } else {
    @utf8.decode_lossy(view)
  }
}

///|
fn read_cell_payload(
  bytes : Bytes,
  page_size : Int,
  usable_size : Int,
  payload_start : Int,
  payload_size : Int,
) -> Bytes {
  if payload_size <= 0 {
    return b""
  }
  let max_local = usable_size - 35
  if payload_size <= max_local {
    return slice_bytes_copy(bytes, payload_start, payload_size)
  }
  let min_local = (usable_size - 12) * 32 / 255 - 23
  let denom = usable_size - 4
  let k = if denom > 0 {
    min_local + (payload_size - min_local) % denom
  } else {
    min_local
  }
  let local_size = if k <= max_local { k } else { min_local }

  let out : FixedArray[Byte] = FixedArray::make(payload_size, b'\x00')
  let total_len = bytes.length()
  let first_copy = if payload_start + local_size <= total_len {
    local_size
  } else if payload_start < total_len {
    total_len - payload_start
  } else {
    0
  }
  for i = 0; i < first_copy; i = i + 1 {
    out[i] = bytes[payload_start + i]
  }
  let mut written = local_size
  let mut overflow_page = read_u32_be_i64(bytes, payload_start + local_size)
  let visited : Map[Int64, Bool] = Map([])

  while overflow_page > 0L &&
        written < payload_size &&
        !visited.contains(overflow_page) {
    visited[overflow_page] = true
    let page_start_i64 = (overflow_page - 1L) * page_size.to_int64()
    if page_start_i64 < 0L || page_start_i64 + 4L > total_len.to_int64() {
      break
    }
    let page_start = page_start_i64.to_int()
    let next_page = read_u32_be_i64(bytes, page_start)
    let rem = payload_size - written
    let max_chunk = usable_size - 4
    let chunk_len = if rem < max_chunk { rem } else { max_chunk }
    for i = 0; i < chunk_len; i = i + 1 {
      let src_idx = page_start + 4 + i
      if src_idx < total_len && written + i < payload_size {
        out[written + i] = bytes[src_idx]
      }
    }
    written = written + chunk_len
    overflow_page = next_page
  }
  Bytes::from_array(out)
}

///|
fn decode_sqlite_record(payload : Bytes, encoding : Int) -> Array[SqliteVal] {
  let plen = payload.length()
  if plen == 0 {
    return []
  }
  let header_len_var = read_sqlite_varint(payload, 0)
  let mut header_pos = header_len_var.len
  let header_end = header_len_var.value.to_int()
  let serial_types : Array[Int64] = []
  while header_pos < header_end && header_pos < plen {
    let st = read_sqlite_varint(payload, header_pos)
    serial_types.push(st.value)
    header_pos = header_pos + st.len
  }

  let mut body_pos = header_end
  let values : Array[SqliteVal] = []
  for st in serial_types {
    if st == 0L {
      values.push(Null)
    } else if st == 1L {
      values.push(Int(read_signed_int_be(payload, body_pos, 1)))
      body_pos = body_pos + 1
    } else if st == 2L {
      values.push(Int(read_signed_int_be(payload, body_pos, 2)))
      body_pos = body_pos + 2
    } else if st == 3L {
      values.push(Int(read_signed_int_be(payload, body_pos, 3)))
      body_pos = body_pos + 3
    } else if st == 4L {
      values.push(Int(read_signed_int_be(payload, body_pos, 4)))
      body_pos = body_pos + 4
    } else if st == 5L {
      values.push(Int(read_signed_int_be(payload, body_pos, 6)))
      body_pos = body_pos + 6
    } else if st == 6L {
      values.push(Int(read_signed_int_be(payload, body_pos, 8)))
      body_pos = body_pos + 8
    } else if st == 7L {
      values.push(Float(read_f64_be(payload, body_pos)))
      body_pos = body_pos + 8
    } else if st == 8L {
      values.push(Int(0L))
    } else if st == 9L {
      values.push(Int(1L))
    } else if st >= 12L && st % 2L == 0L {
      let len = ((st - 12L) / 2L).to_int()
      values.push(Blob)
      body_pos = body_pos + len
    } else if st >= 13L && st % 2L == 1L {
      let len = ((st - 13L) / 2L).to_int()
      values.push(Text(decode_sqlite_text(payload, body_pos, len, encoding)))
      body_pos = body_pos + len
    } else {
      values.push(Null)
    }
  }
  values
}

///|
fn strip_sql_line_comments(s : String) -> String {
  let first = index_of_from(s, "--", 0)
  if first < 0 {
    return s
  }
  let buf = StringBuilder()
  let mut cursor = 0
  let mut hit = first
  let len = s.length()
  while hit >= 0 {
    if hit > cursor {
      buf.write_string(substr(s, cursor, hit))
    }
    let nl = index_of_char_from(s, 0x0A, hit + 2)
    if nl < 0 {
      cursor = len
      break
    }
    cursor = nl
    hit = index_of_from(s, "--", cursor)
  }
  if cursor < len {
    buf.write_string(slice_from(s, cursor))
  }
  buf.to_string()
}

///|
fn is_sql_table_constraint_kw(trimmed : String) -> Bool {
  for kw in ["primary", "foreign", "unique", "check", "constraint"] {
    let klen = kw.length()
    if starts_with_ci_at(trimmed, kw, 0) &&
      (trimmed.length() == klen || !is_ascii_word(code_at(trimmed, klen))) {
      return true
    }
  }
  false
}

///|
fn extract_sql_column_ident(trimmed : String) -> String {
  if trimmed.length() == 0 {
    return ""
  }
  let c0 = code_at(trimmed, 0)
  if c0 == 0x22 || c0 == 0x60 || c0 == 0x5B {
    let close = if c0 == 0x5B { 0x5D } else { c0 }
    let end = index_of_char_from(trimmed, close, 1)
    if end > 1 {
      return substr(trimmed, 1, end)
    }
    return ""
  }
  if (c0 >= 0x41 && c0 <= 0x5A) || (c0 >= 0x61 && c0 <= 0x7A) || c0 == 0x5F {
    let mut end = 1
    while end < trimmed.length() && is_ascii_word(code_at(trimmed, end)) {
      end = end + 1
    }
    return substr(trimmed, 0, end)
  }
  ""
}

///|
fn parse_create_table_columns(sql : String) -> Array[String] {
  let open_idx = index_of_char_from(sql, 0x28, 0)
  let close_idx = last_index_of_char(sql, 0x29)
  if open_idx < 0 || close_idx <= open_idx {
    return []
  }
  let inner = substr(sql, open_idx + 1, close_idx)
  let defs : Array[String] = []
  let mut depth = 0
  let mut quote = 0
  let mut start = 0
  let len = inner.length()
  for i = 0; i < len; i = i + 1 {
    let ch = code_at(inner, i)
    if quote != 0 {
      if ch == quote {
        quote = 0
      }
      continue
    }
    if ch == 0x27 || ch == 0x22 || ch == 0x60 {
      quote = ch
    } else if ch == 0x28 {
      depth = depth + 1
    } else if ch == 0x29 {
      if depth > 0 {
        depth = depth - 1
      }
    } else if ch == 0x2C && depth == 0 {
      defs.push(substr(inner, start, i))
      start = i + 1
    }
  }
  defs.push(slice_from(inner, start))

  let cols : Array[String] = []
  for raw_def in defs {
    let trimmed = trim_js(strip_sql_line_comments(raw_def))
    if trimmed.length() == 0 || is_sql_table_constraint_kw(trimmed) {
      continue
    }
    let col = extract_sql_column_ident(trimmed)
    if col.length() > 0 {
      cols.push(to_lower_str(col))
    }
  }
  cols
}

///|
fn has_sqlite_magic(bytes : Bytes) -> Bool {
  let magic = b"SQLite format 3\x00"
  if bytes.length() < 100 {
    return false
  }
  for i = 0; i < 16; i = i + 1 {
    if bytes[i] != magic[i] {
      return false
    }
  }
  true
}

///|
fn walk_table_btree(
  bytes : Bytes,
  page_size : Int,
  usable_size : Int,
  encoding : Int,
  page_num : Int64,
  visited : Map[Int64, Bool],
  out : Array[SqliteBtreeRow],
) -> Unit {
  if page_num < 1L || visited.contains(page_num) {
    return
  }
  visited[page_num] = true
  let total_len = bytes.length().to_int64()
  let page_start_i64 = (page_num - 1L) * page_size.to_int64()
  if page_start_i64 < 0L || page_start_i64 + 12L > total_len {
    return
  }
  let page_start = page_start_i64.to_int()
  let header_offset = if page_num == 1L { page_start + 100 } else { page_start }
  if header_offset + 8 > bytes.length() {
    return
  }
  let page_type = byte_at_or_zero(bytes, header_offset)
  let cell_count = read_u16_be(bytes, header_offset + 3)

  if page_type == 0x05 {
    if header_offset + 12 > bytes.length() {
      return
    }
    let ptr_start = header_offset + 12
    let right_most = read_u32_be_i64(bytes, header_offset + 8)
    for i = 0; i < cell_count; i = i + 1 {
      let ptr_pos = ptr_start + i * 2
      if ptr_pos + 2 > bytes.length() {
        break
      }
      let cell_offset = page_start + read_u16_be(bytes, ptr_pos)
      if cell_offset + 4 <= bytes.length() {
        let left_child = read_u32_be_i64(bytes, cell_offset)
        walk_table_btree(
          bytes, page_size, usable_size, encoding, left_child, visited, out,
        )
      }
    }
    walk_table_btree(
      bytes, page_size, usable_size, encoding, right_most, visited, out,
    )
  } else if page_type == 0x0D {
    let ptr_start = header_offset + 8
    for i = 0; i < cell_count; i = i + 1 {
      let ptr_pos = ptr_start + i * 2
      if ptr_pos + 2 > bytes.length() {
        break
      }
      let cell_offset = page_start + read_u16_be(bytes, ptr_pos)
      if cell_offset >= bytes.length() {
        continue
      }
      let payload_len_var = read_sqlite_varint(bytes, cell_offset)
      let rowid_var = read_sqlite_varint(
        bytes,
        cell_offset + payload_len_var.len,
      )
      let payload_start = cell_offset + payload_len_var.len + rowid_var.len
      let payload_size = payload_len_var.value.to_int()
      if payload_size < 0 {
        continue
      }
      let payload = read_cell_payload(
        bytes, page_size, usable_size, payload_start, payload_size,
      )
      out.push({
        rowid: rowid_var.value,
        values: decode_sqlite_record(payload, encoding),
      })
    }
  }
}

///|
fn sqlite_val_to_json(v : SqliteVal) -> Json {
  match v {
    Null | Blob => @json.null
    Int(i) => Json::number(i.to_double())
    Float(f) =>
      if f.is_nan() || f.is_inf() {
        @json.null
      } else {
        Json::number(f)
      }
    Text(s) => Json::string(s)
  }
}

///|
fn read_sqlite_database_tables(
  bytes : Bytes,
) -> Map[String, Array[Map[String, Json]]]? {
  if !has_sqlite_magic(bytes) {
    return None
  }
  let raw_page_size = read_u16_be(bytes, 16)
  let page_size = if raw_page_size == 1 { 65536 } else { raw_page_size }
  let reserved = byte_at_or_zero(bytes, 20)
  let usable_size = page_size - reserved
  let raw_enc = read_u32_be_i64(bytes, 56).to_int()
  let encoding = if raw_enc == 0 { 1 } else { raw_enc }
  if page_size < 512 || usable_size < 480 {
    return None
  }

  let master_rows : Array[SqliteBtreeRow] = []
  walk_table_btree(
    bytes,
    page_size,
    usable_size,
    encoding,
    1L,
    Map([]),
    master_rows,
  )

  let tables : Map[String, Array[Map[String, Json]]] = Map([])
  for row in master_rows {
    if row.values.length() < 5 {
      continue
    }
    let entry_kind = match row.values[0] {
      Text(s) => s
      _ => ""
    }
    let name = match row.values[1] {
      Text(s) => s
      _ => ""
    }
    let root_page = match row.values[3] {
      Int(i) => i
      _ => -1L
    }
    let sql = match row.values[4] {
      Text(s) => s
      _ => ""
    }
    if entry_kind != "table" ||
      name.length() == 0 ||
      root_page <= 0L ||
      sql.length() == 0 {
      continue
    }
    let cols = parse_create_table_columns(sql)
    let data_rows : Array[SqliteBtreeRow] = []
    walk_table_btree(
      bytes,
      page_size,
      usable_size,
      encoding,
      root_page,
      Map([]),
      data_rows,
    )
    let records : Array[Map[String, Json]] = []
    for data_row in data_rows {
      let rec : Map[String, Json] = Map([])
      rec["_rowid"] = Json::number(data_row.rowid.to_double())
      for c = 0; c < cols.length(); c = c + 1 {
        let cell_val = if c < data_row.values.length() {
          sqlite_val_to_json(data_row.values[c])
        } else {
          @json.null
        }
        rec[cols[c]] = cell_val
      }
      records.push(rec)
    }
    tables[to_lower_str(name)] = records
  }
  Some(tables)
}
