///|
fn parse_csv_rows(input : String) -> Array[Array[String]] {
  let text = if input.length() > 0 && code_at(input, 0) == 0xFEFF {
    slice_from(input, 1)
  } else {
    input
  }
  let rows : Array[Array[String]] = []
  let mut row : Array[String] = []
  let mut cell = StringBuilder()
  let mut cell_len = 0
  let mut in_quotes = false
  let len = text.length()
  let mut i = 0
  while i < len {
    let ch = code_at(text, i)
    if in_quotes {
      if ch == 0x22 {
        if i + 1 < len && code_at(text, i + 1) == 0x22 {
          cell.write_char('"')
          cell_len = cell_len + 1
          i = i + 2
          continue
        } else {
          in_quotes = false
          i = i + 1
          continue
        }
      } else {
        cell.write_string(substr(text, i, i + 1))
        cell_len = cell_len + 1
        i = i + 1
        continue
      }
    }
    if ch == 0x22 && cell_len == 0 {
      in_quotes = true
      i = i + 1
    } else if ch == 0x2C {
      row.push(cell.to_string())
      cell = StringBuilder()
      cell_len = 0
      i = i + 1
    } else if ch == 0x0D || ch == 0x0A {
      if ch == 0x0D && i + 1 < len && code_at(text, i + 1) == 0x0A {
        i = i + 2
      } else {
        i = i + 1
      }
      row.push(cell.to_string())
      cell = StringBuilder()
      cell_len = 0
      let mut has_non_empty = false
      for v in row {
        if v.length() > 0 {
          has_non_empty = true
          break
        }
      }
      if has_non_empty {
        rows.push(row)
      }
      row = []
    } else {
      cell.write_string(substr(text, i, i + 1))
      cell_len = cell_len + 1
      i = i + 1
    }
  }
  if cell_len > 0 || row.length() > 0 {
    row.push(cell.to_string())
    let mut has_non_empty = false
    for v in row {
      if v.length() > 0 {
        has_non_empty = true
        break
      }
    }
    if has_non_empty {
      rows.push(row)
    }
  }
  rows
}

///|
fn escape_notion_table_cell(value : String) -> String {
  let no_crlf = replace_all_str(
    replace_all_str(value, "\r\n", "<br>"),
    "\n",
    "<br>",
  )
  let buf = StringBuilder()
  let len = no_crlf.length()
  for i = 0; i < len; i = i + 1 {
    let c = code_at(no_crlf, i)
    if c == 0x5C || c == 0x7C {
      buf.write_char('\\')
    }
    buf.write_string(substr(no_crlf, i, i + 1))
  }
  trim_js(buf.to_string())
}

///|
fn csv_to_markdown_table(csv : String) -> String {
  let rows = parse_csv_rows(csv)
  if rows.length() == 0 {
    return "_(Empty database)_"
  }
  let headers : Array[String] = []
  let raw_headers = rows[0]
  for idx = 0; idx < raw_headers.length(); idx = idx + 1 {
    let esc = escape_notion_table_cell(raw_headers[idx])
    headers.push(if esc.length() > 0 { esc } else { "Column \{idx + 1}" })
  }
  let col_count = headers.length()
  let max_rows = 500
  let total_data_rows = rows.length() - 1
  let shown_count = if total_data_rows > max_rows {
    max_rows
  } else {
    total_data_rows
  }
  let seps : Array[String] = []
  for i = 0; i < col_count; i = i + 1 {
    ignore(i)
    seps.push("---")
  }
  let lines : Array[String] = [
    "| " + join_strs(headers, " | ") + " |",
    "| " + join_strs(seps, " | ") + " |",
  ]
  for r = 0; r < shown_count; r = r + 1 {
    let raw_row = rows[r + 1]
    let cells : Array[String] = []
    for col = 0; col < col_count; col = col + 1 {
      let raw = if col < raw_row.length() { trim_js(raw_row[col]) } else { "" }
      cells.push(escape_notion_table_cell(raw))
    }
    lines.push("| " + join_strs(cells, " | ") + " |")
  }
  if total_data_rows > shown_count {
    lines.push("")
    lines.push("_Showing \{shown_count} of \{total_data_rows} rows._")
  }
  join_strs(lines, "\n")
}

///|
fn days_from_civil(y : Int64, m : Int64, d : Int64) -> Int64 {
  let yr = if m <= 2L { y - 1L } else { y }
  let era = if yr >= 0L { yr / 400L } else { (yr - 399L) / 400L }
  let yoe = yr - era * 400L
  let doy = (153L * (if m > 2L { m - 3L } else { m + 9L }) + 2L) / 5L + d - 1L
  let doe = yoe * 365L + yoe / 4L - yoe / 100L + doy
  era * 146097L + doe - 719468L
}

///|
fn parse_fixed_digits(s : String, pos : Int, count : Int) -> Int? {
  if pos < 0 || pos + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = code_at(s, pos + i)
    if c < 0x30 || c > 0x39 {
      return None
    }
    acc = acc * 10 + (c - 0x30)
  }
  Some(acc)
}

///|
fn parse_iso_timestamp_ms(s : String) -> Double? {
  let len = s.length()
  if len < 10 || code_at(s, 4) != 0x2D || code_at(s, 7) != 0x2D {
    return None
  }
  let year = match parse_fixed_digits(s, 0, 4) {
    Some(v) => v
    None => return None
  }
  let month = match parse_fixed_digits(s, 5, 2) {
    Some(v) => v
    None => return None
  }
  let day = match parse_fixed_digits(s, 8, 2) {
    Some(v) => v
    None => return None
  }
  if month < 1 || month > 12 || day < 1 || day > 31 {
    return None
  }
  let days = days_from_civil(year.to_int64(), month.to_int64(), day.to_int64())
  if len == 10 {
    return Some((days * 86400000L).to_double())
  }
  let sep = code_at(s, 10)
  if sep != 0x54 && sep != 0x74 && sep != 0x20 {
    return None
  }
  let hh = match parse_fixed_digits(s, 11, 2) {
    Some(v) => v
    None => return None
  }
  if len < 16 || code_at(s, 13) != 0x3A {
    return None
  }
  let mm = match parse_fixed_digits(s, 14, 2) {
    Some(v) => v
    None => return None
  }
  if hh > 24 || mm > 59 {
    return None
  }
  let mut cursor = 16
  let mut ss = 0
  let mut ms = 0
  if cursor < len && code_at(s, cursor) == 0x3A {
    ss = match parse_fixed_digits(s, cursor + 1, 2) {
      Some(v) => v
      None => return None
    }
    if ss > 60 {
      return None
    }
    cursor = cursor + 3
    if cursor < len && code_at(s, cursor) == 0x2E {
      cursor = cursor + 1
      let frac_start = cursor
      let mut scale = 100
      while cursor < len {
        let c = code_at(s, cursor)
        if c < 0x30 || c > 0x39 {
          break
        }
        if scale >= 1 {
          ms = ms + (c - 0x30) * scale
          scale = scale / 10
        }
        cursor = cursor + 1
      }
      if cursor == frac_start {
        return None
      }
    }
  }
  while cursor < len && code_at(s, cursor) == 0x20 {
    cursor = cursor + 1
  }
  let mut tz_offset_ms = 0L
  if cursor < len {
    let tz_ch = code_at(s, cursor)
    if tz_ch == 0x5A || tz_ch == 0x7A {
      cursor = cursor + 1
    } else if starts_with_ci_at(s, "utc", cursor) {
      cursor = cursor + 3
    } else if tz_ch == 0x2B || tz_ch == 0x2D {
      let sign = if tz_ch == 0x2B { 1L } else { -1L }
      let tz_h = match parse_fixed_digits(s, cursor + 1, 2) {
        Some(v) => v
        None => return None
      }
      cursor = cursor + 3
      let mut tz_m = 0
      if cursor < len && code_at(s, cursor) == 0x3A {
        tz_m = match parse_fixed_digits(s, cursor + 1, 2) {
          Some(v) => v
          None => return None
        }
        cursor = cursor + 3
      } else if cursor + 2 <= len {
        match parse_fixed_digits(s, cursor, 2) {
          Some(v) => {
            tz_m = v
            cursor = cursor + 2
          }
          None => ()
        }
      }
      tz_offset_ms = sign * ((tz_h * 3600 + tz_m * 60).to_int64() * 1000L)
    } else {
      return None
    }
  }
  if cursor != len {
    return None
  }
  let total_ms = days * 86400000L +
    (hh * 3600 + mm * 60 + ss).to_int64() * 1000L +
    ms.to_int64() -
    tz_offset_ms
  Some(total_ms.to_double())
}

///|
fn normalize_epoch_number(n : Double) -> Double {
  if n.is_nan() || n.is_inf() {
    0.0
  } else if n > 1000000000000.0 {
    n
  } else {
    n * 1000.0
  }
}

///|
fn parse_timestamp_ms_str(raw : String) -> Double {
  let trimmed = trim_js(raw)
  if trimmed.length() == 0 {
    return 0.0
  }
  let parsed_num = try Ok(@string.parse_double(trimmed[:])) catch {
    _ => Err(())
  }
  match parsed_num {
    Ok(n) =>
      if !n.is_nan() && !n.is_inf() {
        return normalize_epoch_number(n)
      }
    Err(_) => ()
  }
  match parse_iso_timestamp_ms(trimmed) {
    Some(ms) => ms
    None => 0.0
  }
}

///|
fn parse_timestamp_ms_json(val : Json) -> Double {
  match val {
    Number(n, ..) => normalize_epoch_number(n)
    String(s) => parse_timestamp_ms_str(s)
    _ => 0.0
  }
}

///|
fn pad2(n : Int64) -> String {
  if n < 10L {
    "0\{n}"
  } else {
    n.to_string()
  }
}

///|
fn pad4(n : Int64) -> String {
  if n < 0L {
    "-" + pad4(-n)
  } else if n < 10L {
    "000\{n}"
  } else if n < 100L {
    "00\{n}"
  } else if n < 1000L {
    "0\{n}"
  } else {
    n.to_string()
  }
}

///|
fn format_epoch_ms_utc(ms : Double) -> String {
  if ms <= 0.0 || ms.is_nan() || ms.is_inf() || ms > 8640000000000000.0 {
    return ""
  }
  let ms_i64 = ms.to_int64()
  let total_sec = ms_i64 / 1000L
  let days = if total_sec >= 0L {
    total_sec / 86400L
  } else {
    (total_sec - 86399L) / 86400L
  }
  let sec_of_day = total_sec - days * 86400L
  let hh = sec_of_day / 3600L
  let mm = (sec_of_day % 3600L) / 60L
  let ss = sec_of_day % 60L

  let z_shift = days + 719468L
  let era = if z_shift >= 0L {
    z_shift / 146097L
  } else {
    (z_shift - 146096L) / 146097L
  }
  let doe = z_shift - era * 146097L
  let yoe = (doe - doe / 1460L + doe / 36524L - doe / 146096L) / 365L
  let y = yoe + era * 400L
  let doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
  let mp = (5L * doy + 2L) / 153L
  let d = doy - (153L * mp + 2L) / 5L + 1L
  let m = if mp < 10L { mp + 3L } else { mp - 9L }
  let year = if m <= 2L { y + 1L } else { y }
  "\{pad4(year)}-\{pad2(m)}-\{pad2(d)} \{pad2(hh)}:\{pad2(mm)}:\{pad2(ss)} UTC"
}

///|
fn format_utc_timestamp_str(raw : String) -> String {
  let ms = parse_timestamp_ms_str(raw)
  if ms <= 0.0 {
    trim_js(raw)
  } else {
    format_epoch_ms_utc(ms)
  }
}

///|
fn format_utc_timestamp_json(val : Json) -> String {
  let ms = parse_timestamp_ms_json(val)
  if ms <= 0.0 {
    match val {
      String(s) => trim_js(s)
      _ => ""
    }
  } else {
    format_epoch_ms_utc(ms)
  }
}

///|
fn safe_json_parse(text : String) -> Json? {
  let res = try Ok(@json.parse(text[:])) catch { _ => Err(()) }
  match res {
    Ok(j) => Some(j)
    Err(_) => None
  }
}

///|
fn parse_json_or_jsonl(text : String) -> Array[Json] {
  match safe_json_parse(text) {
    Some(whole) =>
      match whole {
        Array(arr) => arr
        _ => [whole]
      }
    None => {
      let rows : Array[Json] = []
      for line in split_lines(text) {
        let trimmed = trim_js(line)
        if trimmed.length() == 0 {
          continue
        }
        match safe_json_parse(trimmed) {
          Some(parsed) => rows.push(parsed)
          None => ()
        }
      }
      rows
    }
  }
}

///|
fn as_json_object(val : Json) -> Map[String, Json]? {
  match val {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn as_json_array(val : Json) -> Array[Json]? {
  match val {
    Array(arr) => Some(arr)
    _ => None
  }
}

///|
fn json_get(obj : Map[String, Json]?, key : String) -> Json {
  match obj {
    Some(m) =>
      match m.get(key) {
        Some(v) => v
        None => @json.null
      }
    None => @json.null
  }
}

///|
fn json_first_present(obj : Map[String, Json]?, keys : Array[String]) -> Json {
  match obj {
    Some(m) => {
      for k in keys {
        match m.get(k) {
          Some(Null) | None => ()
          Some(v) => return v
        }
      }
      @json.null
    }
    None => @json.null
  }
}

///|
fn json_is_true(val : Json) -> Bool {
  match val {
    True => true
    _ => false
  }
}

///|
fn json_is_false(val : Json) -> Bool {
  match val {
    False => true
    _ => false
  }
}

///|
fn json_is_truthy(val : Json) -> Bool {
  match val {
    Null | False => false
    True => true
    Number(n, ..) => n != 0.0 && !n.is_nan()
    String(s) => s.length() > 0
    Array(_) | Object(_) => true
  }
}

///|
fn format_json_number(n : Double) -> String {
  if n == n.trunc() && n >= -9007199254740991.0 && n <= 9007199254740991.0 {
    n.to_int64().to_string()
  } else {
    n.to_string()
  }
}

///|
fn first_string(obj : Map[String, Json]?, keys : Array[String]) -> String {
  match obj {
    Some(m) => {
      for key in keys {
        match m.get(key) {
          Some(String(s)) => {
            let trimmed = trim_js(s)
            if trimmed.length() > 0 {
              return trimmed
            }
          }
          Some(Number(n, ..)) =>
            if !n.is_nan() && !n.is_inf() {
              return format_json_number(n)
            }
          _ => ()
        }
      }
      ""
    }
    None => ""
  }
}

///|
fn extract_text_content(val : Json) -> String {
  match val {
    String(s) => s
    Array(items) => {
      let parts : Array[String] = []
      for item in items {
        match item {
          String(s) => parts.push(s)
          Object(rec) => {
            let text = first_string(
              Some(rec),
              ["text", "content", "value", "markdown", "body"],
            )
            if text.length() > 0 {
              parts.push(text)
            } else {
              match rec.get("content") {
                Some(nested_val) =>
                  if json_is_truthy(nested_val) {
                    let nested = extract_text_content(nested_val)
                    if nested.length() > 0 {
                      parts.push(nested)
                    }
                  }
                None => ()
              }
            }
          }
          _ => ()
        }
      }
      trim_js(join_strs(parts, "\n"))
    }
    Object(rec) => {
      for key in ["text", "content", "markdown", "body", "message", "delta"] {
        match rec.get(key) {
          Some(sub) => {
            let extracted = extract_text_content(sub)
            if extracted.length() > 0 {
              return extracted
            }
          }
          None => ()
        }
      }
      match rec.get("parts") {
        Some(Array(parts_arr)) => {
          let extracted = extract_text_content(Json::array(parts_arr))
          if extracted.length() > 0 {
            return extracted
          }
        }
        _ => ()
      }
      ""
    }
    _ => ""
  }
}
