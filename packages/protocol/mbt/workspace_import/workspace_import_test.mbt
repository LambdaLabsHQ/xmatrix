///|
priv enum TestSqlVal {
  SNull
  SI1(Int32)
  SI2(Int32)
  SI3(Int32)
  SI4(Int32)
  SI6(Int64)
  SI8(Int64)
  SF64(UInt64)
  SZero
  SOne
  SReserved
  SBlob(Array[Byte])
  SText(String)
}

///|
fn push_u8(buf : Array[Byte], v : Int32) -> Unit {
  buf.push((v & 0xFF).to_byte())
}

///|
fn push_u16_be(buf : Array[Byte], v : Int32) -> Unit {
  push_u8(buf, v >> 8)
  push_u8(buf, v)
}

///|
fn push_u32_be(buf : Array[Byte], v : Int32) -> Unit {
  push_u8(buf, v >> 24)
  push_u8(buf, v >> 16)
  push_u8(buf, v >> 8)
  push_u8(buf, v)
}

///|
fn push_u16_le(buf : Array[Byte], v : Int32) -> Unit {
  push_u8(buf, v)
  push_u8(buf, v >> 8)
}

///|
fn push_u32_le(buf : Array[Byte], v : Int32) -> Unit {
  push_u8(buf, v)
  push_u8(buf, v >> 8)
  push_u8(buf, v >> 16)
  push_u8(buf, v >> 24)
}

///|
fn encode_ascii_bytes(s : String) -> Array[Byte] {
  let out : Array[Byte] = []
  for i = 0; i < s.length(); i = i + 1 {
    push_u8(out, s.code_unit_at(i).to_int())
  }
  out
}

///|
fn encode_text_for_sqlite(s : String, encoding : Int32) -> Array[Byte] {
  let out : Array[Byte] = []
  for i = 0; i < s.length(); i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if encoding == 2 {
      push_u8(out, cu)
      push_u8(out, cu >> 8)
    } else if encoding == 3 {
      push_u8(out, cu >> 8)
      push_u8(out, cu)
    } else if cu < 0x80 {
      push_u8(out, cu)
    } else {
      push_u8(out, 0xC0 | (cu >> 6))
      push_u8(out, 0x80 | (cu & 0x3F))
    }
  }
  out
}

///|
fn encode_varint(v : Int32) -> Array[Byte] {
  if v < 0x80 {
    [v.to_byte()]
  } else if v < 0x4000 {
    [(0x80 | (v >> 7)).to_byte(), (v & 0x7F).to_byte()]
  } else {
    [
      (0x80 | (v >> 14)).to_byte(),
      (0x80 | ((v >> 7) & 0x7F)).to_byte(),
      (v & 0x7F).to_byte(),
    ]
  }
}

///|
fn encode_varint9(low_byte : Int32) -> Array[Byte] {
  [
    b'\x80',
    b'\x80',
    b'\x80',
    b'\x80',
    b'\x80',
    b'\x80',
    b'\x80',
    b'\x80',
    (low_byte & 0xFF).to_byte(),
  ]
}

///|
fn encode_sqlite_record(
  cols : Array[TestSqlVal],
  encoding : Int32,
) -> Array[Byte] {
  let st_bytes : Array[Byte] = []
  let body_bytes : Array[Byte] = []
  for col in cols {
    match col {
      SNull => st_bytes.push(b'\x00')
      SI1(v) => {
        st_bytes.push(b'\x01')
        push_u8(body_bytes, v)
      }
      SI2(v) => {
        st_bytes.push(b'\x02')
        push_u16_be(body_bytes, v)
      }
      SI3(v) => {
        st_bytes.push(b'\x03')
        push_u8(body_bytes, v >> 16)
        push_u8(body_bytes, v >> 8)
        push_u8(body_bytes, v)
      }
      SI4(v) => {
        st_bytes.push(b'\x04')
        push_u32_be(body_bytes, v)
      }
      SI6(v) => {
        st_bytes.push(b'\x05')
        for shift in [40, 32, 24, 16, 8, 0] {
          push_u8(body_bytes, ((v >> shift) & 0xFFL).to_int())
        }
      }
      SI8(v) => {
        st_bytes.push(b'\x06')
        for shift in [56, 48, 40, 32, 24, 16, 8, 0] {
          push_u8(body_bytes, ((v >> shift) & 0xFFL).to_int())
        }
      }
      SF64(bits) => {
        st_bytes.push(b'\x07')
        for shift in [56, 48, 40, 32, 24, 16, 8, 0] {
          push_u8(body_bytes, ((bits >> shift) & 0xFFUL).to_int())
        }
      }
      SZero => st_bytes.push(b'\x08')
      SOne => st_bytes.push(b'\x09')
      SReserved => st_bytes.push(b'\x0A')
      SBlob(raw) => {
        for b in encode_varint(12 + raw.length() * 2) {
          st_bytes.push(b)
        }
        for b in raw {
          body_bytes.push(b)
        }
      }
      SText(s) => {
        let tb = encode_text_for_sqlite(s, encoding)
        for b in encode_varint(13 + tb.length() * 2) {
          st_bytes.push(b)
        }
        for b in tb {
          body_bytes.push(b)
        }
      }
    }
  }
  let mut hdr_len = 1 + st_bytes.length()
  let mut hdr_var = encode_varint(hdr_len)
  if hdr_var.length() + st_bytes.length() != hdr_len {
    hdr_len = 2 + st_bytes.length()
    hdr_var = encode_varint(hdr_len)
  }
  let out : Array[Byte] = []
  for b in hdr_var {
    out.push(b)
  }
  for b in st_bytes {
    out.push(b)
  }
  for b in body_bytes {
    out.push(b)
  }
  out
}

///|
fn write_sqlite_header(
  page : FixedArray[Byte],
  page_size : Int32,
  encoding : Int32,
) -> Unit {
  let magic = b"SQLite format 3\x00"
  for i = 0; i < 16; i = i + 1 {
    page[i] = magic[i]
  }
  page[16] = ((page_size >> 8) & 0xFF).to_byte()
  page[17] = (page_size & 0xFF).to_byte()
  page[20] = b'\x00'
  page[59] = (encoding & 0xFF).to_byte()
}

///|
fn place_leaf_cells(
  page : FixedArray[Byte],
  header_offset : Int32,
  cells : Array[Array[Byte]],
) -> Unit {
  page[header_offset] = b'\x0D'
  let count = cells.length()
  page[header_offset + 3] = ((count >> 8) & 0xFF).to_byte()
  page[header_offset + 4] = (count & 0xFF).to_byte()
  let mut write_cursor = page.length()
  for i = 0; i < count; i = i + 1 {
    let cell = cells[i]
    write_cursor = write_cursor - cell.length()
    for j = 0; j < cell.length(); j = j + 1 {
      page[write_cursor + j] = cell[j]
    }
    let ptr_pos = header_offset + 8 + i * 2
    page[ptr_pos] = ((write_cursor >> 8) & 0xFF).to_byte()
    page[ptr_pos + 1] = (write_cursor & 0xFF).to_byte()
  }
}

///|
fn make_normal_leaf_cell(
  rowid : Array[Byte],
  payload : Array[Byte],
) -> Array[Byte] {
  let out : Array[Byte] = []
  for b in encode_varint(payload.length()) {
    out.push(b)
  }
  for b in rowid {
    out.push(b)
  }
  for b in payload {
    out.push(b)
  }
  out
}

///|
fn build_synthetic_t3_v2_sqlite() -> Bytes {
  // 7 pages of 512 bytes each:
  // Page 1: sqlite_master (leaf 0x0D at offset 100)
  //   - index entry (skipped because entry_kind != "table")
  //   - table orchestration_v2_projection_projects -> root 2
  //   - table orchestration_v2_projection_threads -> root 3
  //   - table orchestration_v2_projection_thread_messages -> root 4 (interior 0x05!)
  //   - table threads (v1 extra thread fallback) -> root 7
  // Page 2: projects leaf
  // Page 3: threads leaf
  // Page 4: messages INTERIOR B-tree (0x05), left_child = 5, right_most = 6
  // Page 5: messages leaf with ALL serial types (0..10, blob, text, negative ints, NaN float, 9-byte varint rowid)
  // Page 6: messages leaf with OVERFLOW cell (> 477 bytes) spilling onto Page 8, plus Page 7 for v1 threads
  let page_size = 512
  let enc = 0 // 0 defaults to 1 (UTF-8)
  let pages : Array[FixedArray[Byte]] = []
  for p = 0; p < 8; p = p + 1 {
    ignore(p)
    pages.push(FixedArray::make(page_size, b'\x00'))
  }
  write_sqlite_header(pages[0], page_size, enc)

  let sql_projects = "CREATE TABLE orchestration_v2_projection_projects (\"id\" TEXT, workspace_root TEXT)"
  let sql_threads = "CREATE TABLE orchestration_v2_projection_threads (`id` TEXT, [title] TEXT, project_id TEXT)"
  let sql_msgs = "CREATE TABLE orchestration_v2_projection_thread_messages (\n" +
    "  -- comment line\n" +
    "  \"id\" TEXT DEFAULT 'a,b',\n" +
    "  `thread_id` TEXT,\n" +
    "  [role] TEXT,\n" +
    "  text TEXT CHECK (length(text) >= 0),\n" +
    "  kind TEXT,\n" +
    "  sequence INTEGER,\n" +
    "  created_at REAL,\n" +
    "  c_null INT, c_i1 INT, c_i2 INT, c_i3 INT, c_i4 INT, c_i6 INT, c_i8 INT, c_nan REAL, c_z INT, c_o INT, c_res INT, c_blob BLOB,\n" +
    "  PRIMARY KEY (\"id\"),\n" +
    "  UNIQUE (`id`),\n" +
    "  FOREIGN KEY (thread_id) REFERENCES threads(id),\n" +
    "  CHECK (1 = 1),\n" +
    "  CONSTRAINT ck_msg CHECK (1 = 1) -- trailing comment" +
    ")"
  let sql_v1_threads = "CREATE TABLE threads (id TEXT, payload_json TEXT)"

  let master_cells : Array[Array[Byte]] = [
    make_normal_leaf_cell(
      encode_varint(1),
      encode_sqlite_record(
        [SText("index"), SText("idx_skip"), SText("threads"), SI1(2), SText("")],
        1,
      ),
    ),
    make_normal_leaf_cell(
      encode_varint(2),
      encode_sqlite_record(
        [
          SText("table"),
          SText("orchestration_v2_projection_projects"),
          SText("orchestration_v2_projection_projects"),
          SI1(2),
          SText(sql_projects),
        ],
        1,
      ),
    ),
    make_normal_leaf_cell(
      encode_varint(3),
      encode_sqlite_record(
        [
          SText("table"),
          SText("orchestration_v2_projection_threads"),
          SText("orchestration_v2_projection_threads"),
          SI1(3),
          SText(sql_threads),
        ],
        1,
      ),
    ),
    make_normal_leaf_cell(
      encode_varint(4),
      encode_sqlite_record(
        [
          SText("table"),
          SText("orchestration_v2_projection_thread_messages"),
          SText("orchestration_v2_projection_thread_messages"),
          SI1(4),
          SText(sql_msgs),
        ],
        1,
      ),
    ),
  ]
  // Wait: Page 1 has 412 usable bytes after offset 100. Let's check total size of master_cells:
  // If sql_msgs is ~380 bytes, 4 cells might exceed 412 bytes! Let's make Page 1 an INTERIOR page (0x05) or keep sql_msgs concise so Page 1 fits comfortably in < 350 bytes!
  ignore(master_cells)
  ignore(sql_v1_threads)

  // Compact SQL that still hits comments, "id", `thread_id`, [role], 'a,b', (1=1), PRIMARY, UNIQUE, FOREIGN, CHECK, CONSTRAINT!
  let compact_sql_msgs = "CREATE TABLE orchestration_v2_projection_thread_messages (--c\n\"id\" TEXT DEFAULT 'a,b',`thread_id` TEXT,[role] TEXT,text TEXT CHECK(1=1),kind TEXT,sequence INT,created_at REAL,c0 INT,c1 INT,c2 INT,c3 INT,c4 INT,c6 INT,c8 INT,cn REAL,cz INT,co INT,cr INT,cb BLOB,PRIMARY KEY(\"id\"),UNIQUE(`id`),FOREIGN KEY(thread_id) REFERENCES t(id),CHECK(1=1),CONSTRAINT k CHECK(1=1)--end)"
  // Page 1 as INTERIOR B-tree (0x05) pointing to Page 2 (sqlite_master leaf A) and Page 3 (sqlite_master leaf B)!
  // That way sqlite_master has unlimited space AND Page 1 interior B-tree offset 100 is exercised too!
  pages[0][100] = b'\x05'
  pages[0][103] = b'\x00'
  pages[0][104] = b'\x01' // 1 interior cell
  // right_most = Page 3
  pages[0][108] = b'\x00'
  pages[0][109] = b'\x00'
  pages[0][110] = b'\x00'
  pages[0][111] = b'\x03'
  // cell ptr at 112 -> offset 500
  pages[0][112] = ((500 >> 8) & 0xFF).to_byte()
  pages[0][113] = (500 & 0xFF).to_byte()
  // cell at 500: left_child = Page 2, key varint = 2
  pages[0][503] = b'\x02'
  pages[0][504] = b'\x02'

  // Now resize to 10 pages!
  for p = 8; p < 10; p = p + 1 {
    ignore(p)
    pages.push(FixedArray::make(page_size, b'\x00'))
  }

  // Page 2 (index 1): sqlite_master leaf A (index row + projects->root 4 + threads->root 5 + v1 threads->root 10)
  place_leaf_cells(pages[1], 0, [
    make_normal_leaf_cell(
      encode_varint(1),
      encode_sqlite_record(
        [SText("index"), SText("idx1"), SText("t"), SI1(4), SText("")],
        1,
      ),
    ),
    make_normal_leaf_cell(
      encode_varint(2),
      encode_sqlite_record(
        [
          SText("table"),
          SText("orchestration_v2_projection_projects"),
          SText("orchestration_v2_projection_projects"),
          SI1(4),
          SText(sql_projects),
        ],
        1,
      ),
    ),
    make_normal_leaf_cell(
      encode_varint(3),
      encode_sqlite_record(
        [
          SText("table"),
          SText("orchestration_v2_projection_threads"),
          SText("orchestration_v2_projection_threads"),
          SI1(5),
          SText(sql_threads),
        ],
        1,
      ),
    ),
    make_normal_leaf_cell(
      encode_varint(5),
      encode_sqlite_record(
        [
          SText("table"),
          SText("threads"),
          SText("threads"),
          SI1(10),
          SText(sql_v1_threads),
        ],
        1,
      ),
    ),
  ])

  // Page 3 (index 2): sqlite_master leaf B (v2 messages -> root 6)
  place_leaf_cells(pages[2], 0, [
    make_normal_leaf_cell(
      encode_varint(4),
      encode_sqlite_record(
        [
          SText("table"),
          SText("orchestration_v2_projection_thread_messages"),
          SText("orchestration_v2_projection_thread_messages"),
          SI1(6),
          SText(compact_sql_msgs),
        ],
        1,
      ),
    ),
  ])

  // Page 4 (index 3): projects leaf (workspace_root fallback to basename "alpha-repo")
  place_leaf_cells(pages[3], 0, [
    make_normal_leaf_cell(
      encode_varint(1),
      encode_sqlite_record([SText("proj-1"), SText("/work/alpha-repo")], 1),
    ),
  ])

  // Page 5 (index 4): v2 threads leaf
  place_leaf_cells(pages[4], 0, [
    make_normal_leaf_cell(
      encode_varint(1),
      encode_sqlite_record(
        [SText("thr-1"), SText("SQLite V2 Thread"), SText("proj-1")],
        1,
      ),
    ),
  ])

  // Page 6 (index 5): messages INTERIOR B-tree (0x05): left_child = Page 7, right_most = Page 8
  pages[5][0] = b'\x05'
  pages[5][3] = b'\x00'
  pages[5][4] = b'\x01'
  pages[5][11] = b'\x08' // right_most = Page 8
  pages[5][12] = ((490 >> 8) & 0xFF).to_byte()
  pages[5][13] = (490 & 0xFF).to_byte()
  pages[5][493] = b'\x07' // left_child = Page 7
  pages[5][494] = b'\x01'

  // Page 7 (index 6): messages leaf with ALL serial types + 9-byte varint rowid + skipped tool_call row
  // IEEE-754 double for 1700000000.0 is 0x41D9554A40000000UL; NaN is 0x7FF8000000000000UL
  let row1_payload = encode_sqlite_record(
    [
      SText(""), // empty id -> uses _rowid!
      SText("thr-1"),
      SText("àssistant"), // tests Latin-1 capitalize_first!
      SText("Hello from leaf 7"),
      SText("assistant_response"),
      SOne, // sequence = 1
      SF64(0x41D9554A40000000UL), // created_at float
      SNull,
      SI1(-5), // negative 1-byte signed int!
      SI2(-300), // negative 2-byte signed int!
      SI3(70000), // 3-byte signed int!
      SI4(1000000), // 4-byte signed int!
      SI6(1099511627776L), // 6-byte signed int!
      SI8(-9999999999L), // 8-byte signed int!
      SF64(0x7FF8000000000000UL), // NaN float!
      SZero,
      SOne,
      SReserved,
      SBlob([b'\xDE', b'\xAD']),
    ],
    1,
  )
  let skipped_tool_payload = encode_sqlite_record(
    [
      SText("m-skip"),
      SText("thr-1"),
      SText(""),
      SText("ignored tool"),
      SText("tool_execution"), // skipped kind without role!
      SI1(2),
      SNull,
    ],
    1,
  )
  place_leaf_cells(pages[6], 0, [
    make_normal_leaf_cell(encode_varint9(7), row1_payload),
    make_normal_leaf_cell(encode_varint(8), skipped_tool_payload),
  ])

  // Page 8 (index 7): messages leaf with OVERFLOW payload (> 477 bytes) spilling onto Page 9 (index 8)!
  let long_buf = StringBuilder()
  for k = 0; k < 490; k = k + 1 {
    ignore(k)
    long_buf.write_char('X')
  }
  let overflow_payload = encode_sqlite_record(
    [
      SText("m-over"),
      SText("thr-1"),
      SText(""),
      SText(long_buf.to_string()),
      SText("user_prompt"), // role inferred from kind!
      SI1(0),
      SI4(1700000100),
    ],
    1,
  )
  // Compute SQLite local_size for page_size=512, usable_size=512
  let psize = overflow_payload.length()
  let min_local = (512 - 12) * 32 / 255 - 23 // 39
  let k_val = min_local + (psize - min_local) % (512 - 4)
  let local_size = if k_val <= 512 - 35 { k_val } else { min_local }
  let over_cell : Array[Byte] = []
  for b in encode_varint(psize) {
    over_cell.push(b)
  }
  for b in encode_varint(99) {
    over_cell.push(b)
  }
  for idx = 0; idx < local_size; idx = idx + 1 {
    over_cell.push(overflow_payload[idx])
  }
  // 4-byte BE pointer to Page 9 (1-based)
  push_u32_be(over_cell, 9)
  place_leaf_cells(pages[7], 0, [over_cell])

  // Page 9 (index 8): overflow page (first 4 bytes = next_page 0, followed by remaining payload bytes)
  let rem_len = psize - local_size
  for idx = 0; idx < rem_len; idx = idx + 1 {
    pages[8][4 + idx] = overflow_payload[local_size + idx]
  }

  // Page 10 (index 9): v1 extra threads leaf with JSON payload column
  place_leaf_cells(pages[9], 0, [
    make_normal_leaf_cell(
      encode_varint(1),
      encode_sqlite_record(
        [
          SText("thr-v1-extra"),
          SText("{\"title\":\"V1 Extra Thread\",\"projectName\":\"BetaProj\"}"),
        ],
        1,
      ),
    ),
  ])

  let all : Array[Byte] = []
  for pg in pages {
    for b in pg {
      all.push(b)
    }
  }
  Bytes::from_array(all)
}

///|
fn build_utf16_v1_sqlite(
  encoding : Int32,
  thread_id : String,
  include_threads_table : Bool,
) -> Bytes {
  // UTF-16LE (encoding=2) or UTF-16BE (encoding=3) SQLite DB with `messages` (and optional `threads`) table
  let page_size = 512
  let p1 = FixedArray::make(page_size, b'\x00')
  let p2 = FixedArray::make(page_size, b'\x00')
  let p3 = FixedArray::make(page_size, b'\x00')
  write_sqlite_header(p1, page_size, encoding)
  let sql = "CREATE TABLE messages (id TEXT, payload_json TEXT, attachments_json TEXT, sequence TEXT)"
  let master_cells : Array[Array[Byte]] = [
    make_normal_leaf_cell(
      encode_varint(1),
      encode_sqlite_record(
        [
          SText("table"),
          SText("messages"),
          SText("messages"),
          SI1(2),
          SText(sql),
        ],
        encoding,
      ),
    ),
  ]
  if include_threads_table {
    master_cells.push(
      make_normal_leaf_cell(
        encode_varint(2),
        encode_sqlite_record(
          [
            SText("table"),
            SText("threads"),
            SText("threads"),
            SI1(3),
            SText("CREATE TABLE threads (id TEXT, title TEXT)"),
          ],
          encoding,
        ),
      ),
    )
    place_leaf_cells(p3, 0, [
      make_normal_leaf_cell(
        encode_varint(1),
        encode_sqlite_record(
          [SText(thread_id), SText("UTF16 Thread")],
          encoding,
        ),
      ),
    ])
  }
  place_leaf_cells(p1, 100, master_cells)
  let payload_json = "{\"threadId\":\"" +
    thread_id +
    "\",\"threadTitle\":\"UTF16 Chat\",\"role\":\"assistant\",\"parts\":[\"Hello UTF16\"],\"createdAt\":\"2026-02-15T10:20:30.456Z\"}"
  place_leaf_cells(p2, 0, [
    make_normal_leaf_cell(
      encode_varint(1),
      encode_sqlite_record(
        [
          SText("u16-m1"),
          SText(payload_json),
          SText("[\"chart.png\"]"),
          SText("5"),
        ],
        encoding,
      ),
    ),
  ])
  let all : Array[Byte] = []
  for b in p1 {
    all.push(b)
  }
  for b in p2 {
    all.push(b)
  }
  if include_threads_table {
    for b in p3 {
      all.push(b)
    }
  }
  Bytes::from_array(all)
}

///|
fn build_stored_zip(
  entries : Array[(String, Array[Byte])],
  comp_method : Int32,
) -> Bytes {
  let out : Array[Byte] = []
  for entry in entries {
    let (name, data) = entry
    let name_bytes = encode_ascii_bytes(name)
    push_u32_le(out, 0x04034B50)
    push_u16_le(out, 20)
    push_u16_le(out, 0)
    push_u16_le(out, comp_method)
    push_u16_le(out, 0)
    push_u16_le(out, 0)
    push_u32_le(out, 0)
    push_u32_le(out, data.length())
    push_u32_le(out, data.length())
    push_u16_le(out, name_bytes.length())
    push_u16_le(out, 0)
    for b in name_bytes {
      out.push(b)
    }
    for b in data {
      out.push(b)
    }
  }
  Bytes::from_array(out)
}

///|
test "extract_frontmatter_title and extract_first_markdown_h1 edge cases" {
  assert_eq(
    @workspace_import.extract_frontmatter_title(
      "author: Ada\ntitle: \"Hello World\"\n",
    ),
    Some("Hello World"),
  )
  assert_eq(
    @workspace_import.extract_frontmatter_title("Title: 'Single Quoted'"),
    Some("Single Quoted"),
  )
  assert_eq(
    @workspace_import.extract_frontmatter_title("title: \"Leading Quote Only"),
    Some("Leading Quote Only"),
  )
  assert_eq(
    @workspace_import.extract_frontmatter_title("title: Trailing Quote Only'"),
    Some("Trailing Quote Only"),
  )
  assert_eq(
    @workspace_import.extract_frontmatter_title("title: Plain Unquoted"),
    Some("Plain Unquoted"),
  )
  assert_eq(@workspace_import.extract_frontmatter_title("title: \"\""), None)
  assert_eq(@workspace_import.extract_frontmatter_title("title:   \t  "), None)
  assert_eq(@workspace_import.extract_frontmatter_title("author: Bob"), None)

  match
    @workspace_import.extract_first_markdown_h1(
      "intro\r\n#\tMain Heading\r\nbody line",
    ) {
    Some(res) => {
      assert_eq(res.title, "Main Heading")
      assert_eq(res.withoutLine, "intro\r\nbody line")
    }
    None => fail("expected h1")
  }
  match @workspace_import.extract_first_markdown_h1("# SingleLineH1") {
    Some(res) => {
      assert_eq(res.title, "SingleLineH1")
      assert_eq(res.withoutLine, "")
    }
    None => fail("expected h1")
  }
  assert_true(
    @workspace_import.extract_first_markdown_h1("#\t\t\nbody") is None,
  )
  assert_true(
    @workspace_import.extract_first_markdown_h1("## H2 Only\nplain") is None,
  )
}

///|
test "html_to_markdown handles dangerous tags, entities, inputs, panels, quotes, pre, lists, tables, and links" {
  // Plain text without angle brackets (fast-path entity decoding + spacing cleanup)
  assert_eq(
    @workspace_import.html_to_markdown(
      "Plain &amp; &quot;quoted&quot; &apos;s&apos; &#123; &#x41; &#X1F600; &#xD800; &#x110005; &#9999999; &unknown; &   \n\n\n\nNext",
    ),
    "Plain & \"quoted\" 's' { A 😀 \uFFFD &#x110005; &#9999999; &unknown; &\n\nNext",
  )

  let html = "<head><meta charset=\"utf-8\"></head>\r\n" +
    "<scr<script>x</script>ipt>bad1</script ><style>s{}</style >\r" +
    "<h1>Title</h1><h2>Unclosed H2<h2>Second Unclosed H2<h3>Closed H3</h3>" +
    "<p>Hello <strong>bold</strong> <b>b2</b> <em>em</em> <i>i2</i> <code>x &amp; &lt; &gt; &nbsp; y</code></p>" +
    "<p><a href = \"https://xmatrix.sh\">Site</a> <a href='https://empty.test'></a> <a name=\"anch\">NoHref</a> <a href=https://unq.test>Unq</a></p>" +
    "<p><img src=\"a.png\" alt=\"AltA\"/> <img src='b.png'/> <img alt=\"nosrc\"/></p>" +
    "<div class=\"info panel\">panel line 1<br/>panel line 2</div>" +
    "<ac:structured-macro ac:name=\"info\">Macro note</ac:structured-macro>" +
    "<ac:structured-macro ac:name='other'>Not info</ac:structured-macro>" +
    "<div class=\"regular\">Regular div</div>" +
    "<hr/><hr />" +
    "<blockquote><p>Quote p1</p><p>Quote p2</p></blockquote>" +
    "<pre><code>let x = 1 + 2;\n</code></pre>" +
    "<pre>no trailing nl</pre>" +
    "<ul><link/><li>a<ol><li>nested 1<br>cont line</li><li>nested 2</li></ol></li></ul>" +
    "<li>orphan li</li>" +
    "<en-todo checked = \"true\"/>done<en-todo checked='false'/>todo1" +
    "<input type = \"checkbox\" checked/>chk1<input type=checkbox>chk2<input type=\"text\" value=\"skip\"/>" +
    "<tableaux></tableaux><table><track/><tr><th>a\\|b</th><th>c\nd</th></tr><tr><td>1</td></tr></table>" +
    "<table><tr></tr></table>"
  let md = @workspace_import.html_to_markdown(html)
  assert_true(!md.contains("bad1"))
  assert_true(md.contains("# Title"))
  assert_true(md.contains("### Closed H3"))
  assert_true(md.contains("**bold**"))
  assert_true(md.contains("*i2*"))
  assert_true(md.contains("[Site](https://xmatrix.sh)"))
  assert_true(md.contains("[https://empty.test](https://empty.test)"))
  assert_true(md.contains("NoHref"))
  assert_true(md.contains("[Unq](https://unq.test)"))
  assert_true(md.contains("![AltA](a.png)"))
  assert_true(md.contains("![image](b.png)"))
  assert_true(md.contains("> panel line 1"))
  assert_true(md.contains("> Macro note"))
  assert_true(md.contains("Regular div"))
  assert_true(md.contains("---"))
  assert_true(md.contains("> Quote p1"))
  assert_true(md.contains("```\nlet x = 1 + 2;\n```"))
  assert_true(md.contains("1. nested 1"))
  assert_true(md.contains("- orphan li"))
  assert_true(md.contains("- [x] done"))
  assert_true(md.contains("- [ ] todo1"))
  assert_true(md.contains("- [x] chk1"))
  assert_true(md.contains("- [ ] chk2"))
  assert_true(md.contains("a\\\\\\|b"))

  // Unclosed dangerous tag and unclosed inline b/i tags
  let unclosed_md = @workspace_import.html_to_markdown(
    "<p>Keep <b>raw bold <i>raw ital</p><script>unclosed_evil()",
  )
  assert_true(unclosed_md.contains("Keep"))
  assert_true(!unclosed_md.contains("unclosed_evil"))
}

///|
test "obsidian, evernote, docx xml, stored zip docx, and generic docs parsers" {
  let obs = @workspace_import.parse_obsidian_export_mbt(
    [
      { path: "/", text: Some(""), bytes: None, },
      { path: "Vault/.obsidian/app.json", text: Some("{}"), bytes: None, },
      { path: "Vault/.trash/old.md", text: Some("x"), bytes: None, },
      { path: "Vault/.git/config", text: Some("x"), bytes: None, },
      { path: "Vault/__MACOSX/x.md", text: Some("x"), bytes: None, },
      { path: "Vault/node_modules/x.md", text: Some("x"), bytes: None, },
      { path: "Vault/.DS_Store", text: Some("x"), bytes: None, },
      {
        path: "Vault/Home.md",
        text: Some(
          "---\r\ntitle: 首页\r\n---\r\n# Home\n\n" +
          "See [[Notes/Plan#Phase 1|Plan Alias]] and [[Deep/Target]] and [[Plan|   ]] " +
          "and [[#local]] and [single] and [[half]x " +
          "and ![[shot.webp|300]] and ![[manual.pdf]] and [[Missing/Doc]] and [[MissingNote]]",
        ),
        bytes: None,
      },
      {
        path: "Vault/Same+Title.markdown",
        text: Some("---\ntitle: Same Title\n---\n# Same Title\n Kept H1"),
        bytes: None,
      },
      {
        path: "Vault/Sub/Same+Title.md",
        text: Some("---\nunclosed frontmatter\nBody"),
        bytes: None,
      },
      { path: "Vault/Notes/Plan.md", text: Some("# Plan"), bytes: None, },
      { path: "Vault/A/Deep/Target.md", text: Some("# Target"), bytes: None, },
      { path: "Vault/shot.webp", text: None, bytes: Some(b"WEBP"), },
      { path: "Vault/manual.pdf", text: None, bytes: Some(b"%PDF"), },
    ],
    "Obsidian",
  )
  assert_eq(obs.workspaceName, "Vault")
  assert_eq(obs.assetPaths.length(), 2)
  let mut found_home = false
  let mut found_dup = false
  for p in obs.pages {
    if p.exportPath == "Vault/Home.md" {
      found_home = true
      assert_eq(p.title, "首页")
      assert_true(p.rawBody.contains("## Home"))
      assert_true(p.rawBody.contains("[Plan Alias](Notes/Plan.md#Phase%201)"))
      assert_true(p.rawBody.contains("[Target](A/Deep/Target.md)"))
      assert_true(p.rawBody.contains("[[#local]]"))
      assert_true(p.rawBody.contains("![shot.webp](shot.webp)"))
      assert_true(p.rawBody.contains("[manual.pdf](manual.pdf)"))
    }
    if p.title == "Same Title (2)" {
      found_dup = true
    }
  }
  assert_true(found_home)
  assert_true(found_dup)

  // Obsidian fallback workspaceName when notes sit at root
  let obs_root = @workspace_import.parse_obsidian_export_mbt(
    [{ path: "Root.md", text: Some("hi"), bytes: None, }],
    "DefaultVault",
  )
  assert_eq(obs_root.workspaceName, "DefaultVault")

  // Evernote: RFC 1321 MD5 + base64 '+' and '/' + non-CDATA content + PDF resource + empty enex warning + duplicate Untitled
  let enex_xml = "<en-export exported-from=\"Inbox\">" +
    "<notes>ignored</notes><note/>" +
    "<note><title>Pre <![CDATA[Shop]]> Post</title>" +
    "<content><![CDATA[<en-note><en-todo checked=\"true\"/>Milk" +
    "<en-media hash=\"900150983cd24fb0d6963f7d28e17f72\" type=\"image/png\"/>" +
    "<en-media hash=\"2a528c39b5608a19692d721d7d741a35\" type=\"application/pdf\"/>" +
    "<en-media hash=\"00000000000000000000000000000000\"/></en-note>]]></content>" +
    "<tag>home &amp; food</tag>" +
    "<resource><data> Y W - J j </data><mime>image/png</mime>" +
    "<resource-attributes><file-name>pic.png</file-name></resource-attributes></resource>" +
    "<resource><data>+/8=</data><mime>application/pdf</mime></resource>" +
    "</note>" +
    "<note><title>Unclosed <![CDATA[Title</title><content>&lt;p&gt;Entity body&lt;/p&gt;</content></note>" +
    "<note><title></title><content><![CDATA[<p>Second untitled</p>]]></content></note>" +
    "</en-export>"
  let ev = @workspace_import.parse_evernote_export_mbt(
    [
      { path: "sub/notes.enex", text: Some(enex_xml), bytes: None, },
      {
        path: "sub/empty.enex",
        text: Some("<en-export></en-export>"),
        bytes: None,
      },
    ],
    "   ",
  )
  assert_eq(ev.workspaceName, "Inbox")
  assert_eq(ev.pages.length(), 3)
  assert_eq(ev.warnings.length(), 1)
  assert_true(ev.extractedBinaries.length() >= 2)

  // Single enex without exported-from uses stem_title(file_path)
  let ev_single = @workspace_import.parse_evernote_export_mbt(
    [
      {
        path: "My+Notebook.enex",
        text: Some("<en-export><note><title>N</title></note></en-export>"),
        bytes: None,
      },
    ],
    "Evernote",
  )
  assert_eq(ev_single.workspaceName, "My Notebook")

  // Rich DOCX XML: headings, numbered list, hyperlinks (resolved + fallback), embedded blip images, tables
  let doc_xml = "<w:document><w:body>" +
    "<w:p><w:pPr><w:pStyle w:val=\"Heading1\"/></w:pPr><w:r><w:t>Doc Title</w:t></w:r></w:p>" +
    "<w:p><w:pPr><w:numPr><w:ilvl w:val=\"0\"/></w:numPr></w:pPr><w:r><w:t>Bullet item</w:t></w:r></w:p>" +
    "<w:p><w:r><w:t>Visit </w:t></w:r>" +
    "<w:hyperlink r:id=\"rId1\"><w:r><w:t>xMatrix</w:t></w:r></w:hyperlink>" +
    "<w:r><w:t> or </w:t></w:r>" +
    "<w:hyperlink id=\"rIdMissing\"></w:hyperlink></w:p>" +
    "<w:p><w:drawing><a:blip r:embed=\"rIdImg\"/></w:drawing></w:p>" +
    "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>H1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>H2</w:t></w:r></w:p></w:tc></w:tr>" +
    "<w:tr><w:tc><w:p><w:r><w:t>V1</w:t></w:r></w:p></w:tc></w:tr></w:tbl>" +
    "</w:body></w:document>"
  let rels_xml = "<Relationships>" +
    "<Relationship Id=\"rId1\" Target=\"https://xmatrix.sh\"/>" +
    "<Relationship Id=\"rIdImg\" Target=\"media/diagram.png\"/>" +
    "</Relationships>"
  let docx_md = @workspace_import.parse_docx_xml_to_markdown_mbt(
    doc_xml,
    rels_xml,
    "reports/spec/word",
    "reports",
    ["reports/spec/word/media/diagram.png"],
  )
  assert_true(docx_md.contains("# Doc Title"))
  assert_true(docx_md.contains("- Bullet item"))
  assert_true(docx_md.contains("[xMatrix](https://xmatrix.sh)"))
  assert_true(docx_md.contains("[rIdMissing](rIdMissing)"))
  assert_true(docx_md.contains("![diagram.png](spec/word/media/diagram.png)"))
  assert_true(docx_md.contains("| H1 | H2 |"))

  // Stored uncompressed .docx ZIP + compressed .docx warning + .csv + .htm + .md + .txt + pre-extracted .docx
  let stored_docx = build_stored_zip(
    [
      ("word/document.xml", encode_ascii_bytes("<w:document/>")),
      ("word/document.xml", encode_ascii_bytes(doc_xml)), // duplicate entry overwrites!
      ("word/_rels/document.xml.rels", encode_ascii_bytes(rels_xml)),
      ("word/media/diagram.png", [b'\x89', b'P', b'N', b'G']),
    ],
    0,
  )
  let compressed_docx = build_stored_zip(
    [("word/document.xml", [b'\x01', b'\x02'])],
    8,
  )
  let docs = @workspace_import.parse_generic_docs_export_mbt(
    [
      { path: "folder/spec.docx", text: None, bytes: Some(stored_docx), },
      {
        path: "folder/compressed.docx",
        text: None,
        bytes: Some(compressed_docx),
      },
      {
        path: "folder/pre.docx",
        text: Some("# PreExtracted\nText"),
        bytes: None,
      },
      {
        path: "sheet.csv",
        text: Some("H1,H2\n\"a|b\\c\",\"l1\r\nl2\""),
        bytes: None,
      },
      {
        path: "page.htm",
        text: Some("<h1>DocPage</h1><p>Hello</p>"),
        bytes: None,
      },
      {
        path: "notes/readme.md",
        text: Some(
          "---\ntitle: DocPage\n---\n# Intro\nSee [[sheet]] and ![local](imgs/pic.png) and ![ broken [img](x) and ![remote](https://a.test/r.png)",
        ),
        bytes: None,
      },
      { path: "notes/plain.txt", text: Some("Plain text file"), bytes: None, },
      { path: "imgs/pic.png", text: None, bytes: Some(b"\x89PNG"), },
    ],
    "   ",
  )
  assert_eq(docs.workspaceName, "Imported workspace")
  assert_eq(docs.warnings.length(), 1)
  assert_true(docs.extractedBinaries.length() >= 1)
  assert_true(docs.pages.length() >= 6)
}

///|
test "slack, raft, and multica workspace parsers cover threading, mrkdwn, attachments, pagination, and 500+ row CSVs" {
  // 1. Slack with users, channels/groups, purpose+topic, mrkdwn tokens, threads, and local binary attachments
  let slack = @workspace_import.parse_slack_export_mbt(
    [
      {
        path: "Acme/users.json",
        text: Some(
          "[{\"id\":\"U1\",\"profile\":{\"display_name\":\"Alice\"}}," +
          "{\"id\":\"U2\",\"real_name\":\"Bob\"}," +
          "{\"id\":\"U3\"}]",
        ),
        bytes: None,
      },
      {
        path: "Acme/channels.json",
        text: Some(
          "[{\"id\":\"C1\",\"name\":\"general\",\"purpose\":{\"value\":\"Team chat\"},\"topic\":{\"value\":\"Releases\"}}]",
        ),
        bytes: None,
      },
      {
        path: "Acme/groups.json",
        text: Some("[{\"id\":\"G1\",\"name\":\"ops\"}]"),
        bytes: None,
      },
      { path: "Acme/files/F100/arch.png", text: None, bytes: Some(b"\x89PNG"), },
      { path: "Acme/files/F200/a.svg", text: None, bytes: Some(b"<svg/>"), },
      { path: "Acme/files/F200/b.svg", text: None, bytes: Some(b"<svg/>"), },
      {
        path: "Acme/general/2026-12-01.json",
        text: Some(
          "[{\"ts\":\"1796112000.000100\",\"user\":\"U1\",\"text\":\"<!here> <!channel|ch> <!everyone> <!skip> Hi a < b <@U1> <@U2|Bobby> <@U9|Ext> <@U9> <#C1> <#C1|gen> <#C9|other> <#C9> <https://xmatrix.sh|xMatrix> <https://xmatrix.sh> tail &amp; &lt;ok&gt;\"," +
          "\"files\":[{\"local_path\":\"missing/p.png\",\"id\":\"F100\",\"name\":\"arch.png\"},{\"local_path\":\"missing/p2.png\",\"name\":\"arch.png\"},{\"id\":\"F200\",\"name\":\"b.svg\"},{\"name\":\"remote.pdf\",\"url_private\":\"https://files.slack.test/r.pdf\"},{\"name\":\"orphan.bin\"}]}," +
          "{\"ts\":\"1796112060.000200\",\"thread_ts\":\"1796112000.000100\",\"user_profile\":{\"display_name\":\"Carol\"},\"text\":\"Thread reply 1\"}," +
          "{\"ts\":\"1796112070.000250\",\"thread_ts\":\"1796112000.000100\",\"user\":\"U2\",\"text\":\"Thread reply 2\"}," +
          "{\"ts\":\"1796112080.000280\",\"thread_ts\":\"9999999999.000000\",\"user\":\"U2\",\"text\":\"Orphan thread reply\"}," +
          "{\"ts\":\"1796112060.000200\",\"user\":\"U1\",\"text\":\"Duplicate ts skipped\"}," +
          "{\"ts\":\"1796112090.000300\",\"username\":\"DeployBot\",\"text\":\"Deployed\"}," +
          "{\"ts\":\"1796112100.000400\",\"text\":\"Anon msg\"}]",
        ),
        bytes: None,
      },
    ],
    "Slack Workspace",
  )
  assert_eq(slack.workspaceName, "Acme")
  assert_eq(slack.pages.length(), 1)
  let sbody = slack.pages[0].rawBody
  assert_true(sbody.contains("> Team chat"))
  assert_true(sbody.contains("Topic: Releases"))
  assert_true(sbody.contains("@here @channel @everyone"))
  assert_true(sbody.contains("@Alice @Bob @Ext @U9"))
  assert_true(sbody.contains("[#general](general.md)"))
  assert_true(sbody.contains("[#gen](general.md)"))
  assert_true(sbody.contains("#other #C9"))
  assert_true(sbody.contains("[xMatrix](https://xmatrix.sh)"))
  assert_true(sbody.contains("> **Carol**"))
  assert_true(sbody.contains("Attachment: orphan.bin"))

  // Top-level Slack files without root directory
  let slack_flat = @workspace_import.parse_slack_export_mbt(
    [
      {
        path: "random.json",
        text: Some("[{\"ts\":\"1700000000.0\",\"text\":\"Flat channel\"}]"),
        bytes: None,
      },
    ],
    "FlatSlack",
  )
  assert_eq(slack_flat.workspaceName, "FlatSlack")
  assert_eq(slack_flat.pages.length(), 1)

  // 2. Raft: errors, envelope data (channels, notes, memories), single-thread collapse, multi-thread folder, flat JSONL, markdown
  let raft = @workspace_import.parse_raft_export_mbt(
    [
      {
        path: "err.json",
        text: Some(
          "[{\"ok\":false,\"error\":{\"message\":\"expired\"}},{\"ok\":false,\"error\":\"denied\"}]",
        ),
        bytes: None,
      },
      {
        path: "sub/envelope.json",
        text: Some(
          "{\"ok\":true,\"data\":{\"workspace\":{\"id\":\"w1\",\"name\":\"RaftOrg\"}," +
          "\"channels\":[{\"id\":\"c1\",\"name\":\"dev\",\"messages\":[{\"id\":\"m1\",\"sender\":{\"displayName\":\"Ada\"},\"content\":[{\"text\":\"Part A\"},{\"content\":[{\"value\":\"Part B\"}]}],\"createdAt\":\"2026-07-04t14:30:45.123456 utc\"},{\"id\":\"m2\",\"replyTo\":\"m1\",\"senderName\":\"Bob\",\"text\":\"Reply\",\"createdAt\":\"2026-07-04T14:31:00+02:00\"}]}]," +
          "\"notes\":[{\"id\":\"n1\",\"title\":\"Design\",\"markdown\":\"Note body\"},{}]," +
          "\"memories\":[{\"id\":\"mem1\",\"text\":\"Remember this\"},{}]}}",
        ),
        bytes: None,
      },
      {
        path: "messages.json",
        text: Some(
          "{\"target\":{\"id\":\"t-only\",\"name\":\"messages\"},\"hasOlder\":true,\"messages\":[" +
          "{\"id\":\"tm1\",\"thread\":{\"id\":\"th1\"},\"author\":{\"id\":\"u-1\"},\"text\":\"First\"}," +
          "{\"id\":\"tm2\",\"thread\":{\"id\":\"th1\",\"title\":\"Upgraded Thread\"},\"role\":\"bot\",\"text\":\"Second\"}]}",
        ),
        bytes: None,
      },
      {
        path: "multi.json",
        text: Some(
          "{\"target\":\"#multi\",\"messages\":[" +
          "{\"id\":\"mm1\",\"threadId\":\"thA\",\"text\":\"In A\"}," +
          "{\"id\":\"mm2\",\"threadId\":\"thB\",\"text\":\"In B\"}]}",
        ),
        bytes: None,
      },
      {
        path: "stream.jsonl",
        text: Some(
          "\n{invalid json line}\n" +
          "{\"sender\":\"StreamUser\",\"text\":\"Line 1\",\"timestamp\":\"2026-07-04 14:30\"}\n" +
          "{\"text\":\"Bad1\",\"timestamp\":\"abcd-01-01\"}\n" +
          "{\"text\":\"Bad2\",\"timestamp\":\"2026-ab-01\"}\n" +
          "{\"text\":\"Bad3\",\"timestamp\":\"2026-01-ab\"}\n" +
          "{\"text\":\"Bad4\",\"timestamp\":\"2026-13-01\"}\n" +
          "{\"text\":\"Bad5\",\"timestamp\":\"2026-01-01X00:00\"}\n" +
          "{\"text\":\"Bad6\",\"timestamp\":\"2026-01-01Tab:00\"}\n" +
          "{\"text\":\"Bad7\",\"timestamp\":\"2026-01-01T12\"}\n" +
          "{\"text\":\"Bad8\",\"timestamp\":\"2026-01-01T12:ab\"}\n" +
          "{\"text\":\"Bad9\",\"timestamp\":\"2026-01-01T25:00\"}\n" +
          "{\"text\":\"Bad10\",\"timestamp\":\"2026-01-01T10:00:ab\"}\n" +
          "{\"text\":\"Bad11\",\"timestamp\":\"2026-01-01T10:00:61\"}\n" +
          "{\"text\":\"Bad12\",\"timestamp\":\"2026-01-01T10:00:00.Z\"}\n" +
          "{\"text\":\"Bad13\",\"timestamp\":\"2026-01-01T10:00:00PST\"}\n" +
          "{\"text\":\"Bad14\",\"timestamp\":\"2026-01-01T10:00:00Zextra\"}\n",
        ),
        bytes: None,
      },
      { path: "docs/../docs/a.md", text: Some("Lowercase a"), bytes: None, },
      { path: "docs/A.md", text: Some("Uppercase A"), bytes: None, },
      { path: "docs/ab.md", text: Some("Prefix ab"), bytes: None, },
      {
        path: "docs/guide.md",
        text: Some("\u{FEFF}---\r\ntitle: Raft Guide\r\n---\r\nGuide content"),
        bytes: None,
      },
    ],
    "Raft Default",
  )
  assert_eq(raft.workspaceName, "RaftOrg")
  assert_eq(raft.warnings.length(), 3)
  assert_true(raft.pages.length() >= 9)

  // 3. Multica: 502-row CSV (truncation footer + BOM + quoted/pipe cells) + JSON projects/agents/issues/items/comments + markdown
  let csv_sb = StringBuilder()
  csv_sb.write_string(
    "\u{FEFF}id,title,description,status,priority,project,assignee,labels,created_at,\r\n",
  )
  csv_sb.write_string(
    "M-1,\"Fix \"\"pipe\"\" | bug\",\"Line 1\nLine 2\",open,high,Core,Ada,\"bug,p1\",2026-07-04T10:00:00 -0400,extra\r\n",
  )
  csv_sb.write_string(",NoIdIssue,Desc,closed,low,,Bob,tag,2026/07/04\n")
  csv_sb.write_string(",,,,,,,,,\n")
  for r = 3; r <= 503; r = r + 1 {
    csv_sb.write_string("M-\{r},Issue \{r}\n")
  }
  let multica = @workspace_import.parse_multica_export_mbt(
    [
      { path: "team/issues.csv", text: Some(csv_sb.to_string()), bytes: None, },
      { path: "team/no_title.csv", text: Some("id,value\n1,a"), bytes: None, },
      { path: "team/shot.png", text: None, bytes: Some(b"\x89PNG"), },
      {
        path: "team/data.json",
        text: Some(
          "{\"workspace\":{\"name\":\"![badge](https://a.test/b.svg) MulticaHQ\"}," +
          "\"projects\":[{\"id\":\"p1\",\"name\":\"Backend\"}]," +
          "\"agents\":[{\"name\":\"Coder\",\"role\":\"swe\"},{}]," +
          "\"issues\":[{\"id\":\"J-1\",\"title\":\"JSON Issue\",\"project_id\":\"p1\",\"status\":\"todo\",\"priority\":1,\"assignee\":{\"name\":\"Eve\"},\"description\":{\"delta\":{\"text\":\"Delta desc\"}},\"attachments\":[\"file://team/shot.png\"],\"comments\":[{\"id\":\"c1\",\"sender\":\"Dan\",\"text\":\"LGTM\"}]}]," +
          "\"items\":[{\"title\":\"Item 2\",\"project\":\"p1\",\"assignee\":\"Max\"}]}",
        ),
        bytes: None,
      },
      {
        path: "team/flat_issue.json",
        text: Some(
          "{\"workspace\":{\"name\":\"Pre ![bad]x ![badge](https://a.test/b.svg) MulticaHQ\"},\"id\":3.14,\"name\":\"Float ID Issue\",\"description\":{\"parts\":[\"Part 1\",\"Part 2\"]},\"project\":{\"name\":\"Infra\"}}",
        ),
        bytes: None,
      },
      {
        path: "notes/spec.md",
        text: Some("# Spec Heading\nSpec body"),
        bytes: None,
      },
    ],
    "Multica Workspace",
  )
  assert_eq(multica.workspaceName, "Pre ![bad]x MulticaHQ")
  let mut saw_truncation = false
  for p in multica.pages {
    if p.sourceKey == "multica:csv-index:team/issues.csv" {
      saw_truncation = p.rawBody.contains("_Showing 500 of 503 rows._")
    }
  }
  assert_true(saw_truncation)
}

///|
test "t3 (with multi-page B-tree SQLite, overflow pages, UTF-16LE/BE, JSONL, CSV) and orca (worktrees, reviews, sessions)" {
  let v2_db = build_synthetic_t3_v2_sqlite()
  let u16le_db = build_utf16_v1_sqlite(2, "thr-u16le", true)
  let u16be_db = build_utf16_v1_sqlite(3, "thr-u16be", false)

  let t3_u16be_only = @workspace_import.parse_t3_export_mbt(
    [{ path: "u16be.db", text: None, bytes: Some(u16be_db), }],
    "T3 UTF16BE",
  )
  assert_eq(t3_u16be_only.pages.length(), 1)
  assert_true(t3_u16be_only.pages[0].rawBody.contains("Hello UTF16"))

  // Invalid magic >=100 bytes AND valid magic with too-small page_size (256)
  let bad_small_ps = FixedArray::make(120, b'\x00')
  write_sqlite_header(bad_small_ps, 256, 1)

  let t3 = @workspace_import.parse_t3_export_mbt(
    [
      { path: "short.db", text: None, bytes: Some(b"short"), },
      {
        path: "small_page.sqlite",
        text: None,
        bytes: Some(Bytes::from_array(bad_small_ps)),
      },
      { path: "statev2.sqlite", text: None, bytes: Some(v2_db), },
      { path: "u16le.sqlite3", text: None, bytes: Some(u16le_db), },
      { path: "chart.png", text: None, bytes: Some(b"\x89PNG"), },
      {
        path: "export.json",
        text: Some(
          "{\"projects\":[{\"id\":\"jp1\",\"name\":\"JsonProj\"}]," +
          "\"threads\":[{\"title\":\"NoIdThread\",\"projectId\":\"jp1\",\"messages\":[{\"role\":\"user\",\"text\":\"Hi\",\"createdAt\":1700000000000},{\"id\":\"r1\",\"parentId\":\"export.json#1-m-0\",\"role\":\"assistant\",\"text\":\"Reply\"}]}]," +
          "\"messages\":[{\"threadId\":\"flat-t\",\"thread_title\":\"FlatT\",\"project_name\":\"CLI\",\"role\":\"user\",\"content\":\"Ping\"}]}",
        ),
        bytes: None,
      },
      {
        path: "raw.jsonl",
        text: Some("{\"role\":true,\"text\":\"From jsonl\"}"),
        bytes: None,
      },
      {
        path: "chat.csv",
        text: Some(
          "role,text,created_at,thread_id,title,project\nuser,CSV hello,2026-02-15,csv-t,CSV Thread,CSVProj\n,   ,,,,\n",
        ),
        bytes: None,
      },
      { path: "ignored.csv", text: Some("col1,col2\na,b"), bytes: None, },
      {
        path: "doc.md",
        text: Some("---\n\n---\nBody after empty fm"),
        bytes: None,
      },
    ],
    "![only](https://a.test/x.png)",
  )
  assert_eq(t3.workspaceName, "t3 Workspace")
  assert_eq(t3.warnings.length(), 2)
  let mut found_v2 = false
  let mut found_u16le = false
  for p in t3.pages {
    if p.sourceKey == "t3:thread:thr-1" {
      found_v2 = true
      assert_true(p.rawBody.contains("**Àssistant**"))
      assert_true(p.rawBody.contains("Hello from leaf 7"))
      assert_true(p.rawBody.contains("XXXXXXXXXX"))
    }
    if p.sourceKey == "t3:thread:thr-u16le" {
      found_u16le = p.rawBody.contains("Hello UTF16") &&
        p.rawBody.contains("![chart.png](chart.png)")
    }
  }
  assert_true(found_v2)
  assert_true(found_u16le)

  // Orca: failed commands, array result unwrap, worktrees with diffComments + replies + entries + nested sessions, top-level worktree, conversation list, single turns object, assets, markdown
  let orca = @workspace_import.parse_orca_export_mbt(
    [
      { path: "sub/diff1.png", text: None, bytes: Some(b"\x89PNG"), },
      { path: "x/t1/dup.png", text: None, bytes: Some(b"\x89PNG"), },
      { path: "y/t2/dup.png", text: None, bytes: Some(b"\x89PNG"), },
      {
        path: "uploads/team_idabc_dir/hit.png",
        text: None,
        bytes: Some(b"\x89PNG"),
      },
      {
        path: "sub/orca_all.json",
        text: Some(
          "[{\"ok\":false,\"error\":{\"message\":\"offline\"}}," +
          "{\"ok\":false,\"error\":\"timeout\"}," +
          "{\"ok\":true,\"result\":[" +
          "{\"orcaSessionId\":\"s1\",\"agent\":\"Coder\",\"worktree\":{\"repoName\":\"xmatrix\"},\"limited\":true,\"entries\":[{\"role\":\"user\",\"text\":\"Fix it\",\"attachments\":[\"diff1.png\",\"t2/dup.png\",{\"id\":\"idabc\",\"name\":\"hit.png\"},\"https://a.test/doc.pdf\"],\"timestamp\":1700000000}]}," +
          "{\"orcaSessionId\":\"s1\",\"title\":\"Duplicate Session Key\",\"entries\":[{\"text\":\"Second s1\"}]}," +
          "{\"project\":{\"name\":\"Core\"},\"worktrees\":[{\"worktreeId\":\"wt-1\",\"title\":\"Feat Branch\",\"branch\":\"feat/cov\",\"baseBranch\":\"main\",\"path\":\"/repo/wt\",\"status\":\"ready\",\"pr\":{\"url\":\"https://github.com/org/repo/pull/1\"}," +
          "\"diffComments\":[{\"file\":\"src/a.ts\",\"line\":42,\"author\":{\"name\":\"Alice\"},\"body\":\"Check null\",\"replies\":[{\"author\":{\"name\":\"Bob\"},\"body\":\"Done\"},{\"body\":\"Thanks\"}]},{\"file\":\"src/b.ts\",\"body\":\"Anon note\"}]," +
          "\"messages\":[{\"id\":\"wm1\",\"sender\":\"Alice\",\"text\":\"WT chat\"}]," +
          "\"entries\":[{\"role\":\"tool\",\"output\":\"ok\"}]," +
          "\"conversations\":[{\"entries\":[{\"text\":\"Nested entry\"}]},{\"id\":\"nc1\",\"title\":\"Nested Conv\",\"turns\":[{\"sender\":\"User\",\"text\":\"Turn 1\"}]}]}]}," +
          "{\"branch\":\"top-wt\",\"worktreePath\":\"/top\",\"reviewComments\":[{\"comment\":\"Looks good\"}]}," +
          "{\"sessions\":[{\"title\":\"Sess A\",\"project\":\"ProjS\",\"messages\":[{\"sender\":\"User\",\"text\":\"Hi\"}]}]}," +
          "{\"turns\":[{\"sender\":\"Solo\",\"text\":\"Single turn conv\"}]}" +
          "]}]",
        ),
        bytes: None,
      },
      { path: "notes/orca.md", text: Some("Plain orca markdown"), bytes: None, },
    ],
    "Orca Workspace",
  )
  assert_eq(orca.workspaceName, "Orca Workspace")
  assert_eq(orca.warnings.length(), 3)
  assert_true(orca.pages.length() >= 8)
  let mut found_wt = false
  for p in orca.pages {
    if p.title == "Feat Branch" {
      found_wt = true
      assert_true(p.rawBody.contains("- **Branch**: `feat/cov`"))
      assert_true(p.rawBody.contains("## Review notes"))
      assert_true(p.rawBody.contains("`src/a.ts:42`"))
      assert_true(p.rawBody.contains("  - **Bob**: Done"))
      assert_true(p.rawBody.contains("## Conversation"))
      assert_true(p.rawBody.contains("## Entries"))
    }
  }
  assert_true(found_wt)
}
