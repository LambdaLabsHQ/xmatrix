///| Agent conversation trace stream assembly, turn grouping, delta coalescing,
/// ACP tool-call merging, reconnect retry collapsing, structured runtime/tool
/// formatting, and header status projection for `@xmatrix/web`.

///|
pub(all) struct MbtRawTraceEvent {
  id : String
  timestamp : Double
  hasSequence : Bool
  sequence : Int
  payloadJson : String
}

///|
pub(all) struct MbtTraceField {
  label : String
  value : String
}

///|
pub(all) struct MbtTraceBlock {
  label : String
  text : String
  format : String
  collapsed : Bool
}

///|
pub(all) struct MbtTraceTimelineItem {
  timestamp : Double
  title : String
  body : String
  kind : String
  hasFields : Bool
  fields : FixedArray[MbtTraceField]
  hasBlocks : Bool
  blocks : FixedArray[MbtTraceBlock]
}

///|
pub(all) struct MbtTraceHeaderStatus {
  tone : String
  title : String
  detail : String
}

///|
pub(all) struct MbtTraceBuildResult {
  items : FixedArray[MbtTraceTimelineItem]
  headerStatus : MbtTraceHeaderStatus?
}

///|
pub(all) struct MbtChannelTraceMessage {
  isAgent : Bool
  sentAtMs : Double
  instanceId : String
  identityId : String
  label : String
  agentName : String
  body : String
}

///|
pub(all) struct MbtTraceTarget {
  id : String
  name : String
  status : String
  activity : String
  instanceIds : FixedArray[String]
  instanceScoped : Bool
}

///|
priv struct TraceStreamSection {
  hasPosition : Bool
  position : Int
  mut timestamp : Double
  mut title : String
  mut body : String
  mut kind : String
  mut fields : Array[MbtTraceField]?
  mut blocks : Array[MbtTraceBlock]?
}

///|
priv struct TraceEventRecord {
  id : String
  timestamp : Double
  hasSequence : Bool
  sequence : Int
  phase : String
  payload : Map[String, Json]?
  inner : Map[String, Json]?
  sessionId : String
  threadId : String
  turnId : String
}

///|
priv struct PendingDelta {
  channel : String
  mut text : String
  startedAt : Double
  hasPosition : Bool
  position : Int
  mut segmentKey : String
  mut title : String
  mut kind : String
  mut fields : Array[MbtTraceField]?
}

///|
priv struct TraceTurn {
  mut startedAt : Double
  mut updatedAt : Double
  sections : Array[TraceStreamSection]
  toolCalls : Map[String, TraceStreamSection]
  mut pending : PendingDelta?
  mut connectionRetrySection : TraceStreamSection?
  mut connectionRetryCount : Int
}

///|
priv struct ConnectionRetryInfo {
  message : String
  detail : String
}

///|
priv struct StructuredTraceParts {
  body : String
  fields : Array[MbtTraceField]
  blocks : Array[MbtTraceBlock]
}

///|
priv struct StructuredDeltaParts {
  body : String
  fields : Array[MbtTraceField]
}

///|
let trace_header_status_detail_limit : Int = 300

///|
fn is_trace_ws(code : UInt16) -> Bool {
  code == 32 ||
  code == 9 ||
  code == 10 ||
  code == 13 ||
  code == 11 ||
  code == 12 ||
  code == 0x00A0 ||
  code == 0xFEFF
}

///|
fn trim_str(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_trace_ws(s.code_unit_at(start)) {
    start += 1
  }
  let mut end = len
  while end > start && is_trace_ws(s.code_unit_at(end - 1)) {
    end -= 1
  }
  if start == 0 && end == len {
    s
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn trim_end_str(s : String) -> String {
  let len = s.length()
  let mut end = len
  while end > 0 && is_trace_ws(s.code_unit_at(end - 1)) {
    end -= 1
  }
  if end == len {
    s
  } else {
    s.unsafe_substring(start=0, end~)
  }
}

///|
fn to_lower_ascii(s : String) -> String {
  let len = s.length()
  let mut has_upper = false
  for i in 0..<len {
    let c = s.code_unit_at(i)
    if c >= 65 && c <= 90 {
      has_upper = true
      break
    }
  }
  if !has_upper {
    return s
  }
  let buf = StringBuilder()
  for i in 0..<len {
    let c = s.code_unit_at(i)
    if c >= 65 && c <= 90 {
      buf.write_char(Int::unsafe_to_char(c.to_int() + 32))
    } else {
      buf.write_char(Int::unsafe_to_char(c.to_int()))
    }
  }
  buf.to_string()
}

///|
fn str_starts_with(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if s.length() < plen {
    return false
  }
  for i in 0..<plen {
    if s.code_unit_at(i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn json_object(v : Json?) -> Map[String, Json]? {
  match v {
    Some(Json::Object(m)) => Some(m)
    _ => None
  }
}

///|
fn map_get(m : Map[String, Json]?, key : String) -> Json? {
  match m {
    Some(obj) => obj.get(key)
    None => None
  }
}

///|
fn string_trace_field(v : Json?) -> String {
  match v {
    Some(Json::String(s)) => {
      let t = trim_str(s)
      if t.length() > 0 {
        t
      } else {
        ""
      }
    }
    _ => ""
  }
}

///|
fn first_non_empty(candidates : Array[String]) -> String {
  for s in candidates {
    if s.length() > 0 {
      return s
    }
  }
  ""
}

///|
fn first_some_json(candidates : Array[Json?]) -> Json? {
  for c in candidates {
    match c {
      Some(Json::Null) | None => ()
      Some(v) => return Some(v)
    }
  }
  None
}

///|
fn is_js_truthy_json(j : Json) -> Bool {
  match j {
    Json::Null => false
    Json::False => false
    Json::True => true
    Json::Number(n, ..) => n != 0.0 && !n.is_nan()
    Json::String(s) => s.length() > 0
    Json::Array(_) | Json::Object(_) => true
  }
}

///|
fn first_truthy_json(m : Map[String, Json], keys : Array[String]) -> Json? {
  for k in keys {
    match m.get(k) {
      Some(v) => if is_js_truthy_json(v) { return Some(v) }
      None => ()
    }
  }
  None
}

///|
fn parse_trace_json(value : String) -> Json? {
  let text = trim_str(value)
  if text.length() == 0 {
    return None
  }
  let first = text.code_unit_at(0)
  if first != 123 && first != 91 {
    return None
  }
  try @json.parse(text) catch {
    _ => None
  } noraise {
    parsed => Some(parsed)
  }
}

///|
fn compact_trace_text(value : String) -> String {
  let text = trim_str(value)
  if text.length() <= 2000 {
    return text
  }
  trim_end_str(text.unsafe_substring(start=0, end=2000)) + "..."
}

///|
fn normalize_trace_stream_text(value : String) -> String {
  let len = value.length()
  let lines : Array[String] = []
  let line_buf = StringBuilder()
  let mut i = 0
  while i < len {
    let c = value.code_unit_at(i)
    if c == 13 {
      lines.push(trim_end_str(line_buf.to_string()))
      line_buf.reset()
      if i + 1 < len && value.code_unit_at(i + 1) == 10 {
        i += 2
      } else {
        i += 1
      }
    } else if c == 10 {
      lines.push(trim_end_str(line_buf.to_string()))
      line_buf.reset()
      i += 1
    } else {
      line_buf.write_char(Int::unsafe_to_char(c.to_int()))
      i += 1
    }
  }
  lines.push(trim_end_str(line_buf.to_string()))
  // Join with "\n" while collapsing 3+ consecutive newlines to 2.
  let out = StringBuilder()
  let mut empty_run = 0
  let mut started = false
  for idx in 0..<lines.length() {
    let line = lines[idx]
    if idx > 0 {
      if line.length() == 0 {
        empty_run += 1
        if empty_run <= 1 {
          out.write_char('\n')
        }
      } else {
        if empty_run >= 1 {
          // One newline already written for first empty line, write one more for this non-empty line
          out.write_char('\n')
        } else if started {
          out.write_char('\n')
        }
        empty_run = 0
        out.write_string(line)
        started = true
      }
    } else if line.length() > 0 {
      out.write_string(line)
      started = true
    } else {
      empty_run = 1
    }
  }
  trim_str(out.to_string())
}

///|
fn write_indent(buf : StringBuilder, spaces : Int) -> Unit {
  for _ in 0..<spaces {
    buf.write_char(' ')
  }
}

///|
fn write_json_pretty(j : Json, indent : Int, buf : StringBuilder) -> Unit {
  match j {
    Json::Null => buf.write_string("null")
    Json::True => buf.write_string("true")
    Json::False => buf.write_string("false")
    Json::Number(_, ..) => buf.write_string(j.stringify())
    Json::String(_) => buf.write_string(j.stringify())
    Json::Array(arr) => {
      if arr.length() == 0 {
        buf.write_string("[]")
        return
      }
      buf.write_string("[\n")
      let next_indent = indent + 2
      for i in 0..<arr.length() {
        if i > 0 {
          buf.write_string(",\n")
        }
        write_indent(buf, next_indent)
        write_json_pretty(arr[i], next_indent, buf)
      }
      buf.write_char('\n')
      write_indent(buf, indent)
      buf.write_char(']')
    }
    Json::Object(obj) => {
      let entries : Array[(String, Json)] = []
      obj.each(fn(k, v) { entries.push((k, v)) })
      if entries.length() == 0 {
        buf.write_string("{}")
        return
      }
      buf.write_string("{\n")
      let next_indent = indent + 2
      for i in 0..<entries.length() {
        if i > 0 {
          buf.write_string(",\n")
        }
        let (k, v) = entries[i]
        write_indent(buf, next_indent)
        buf.write_string(Json::string(k).stringify())
        buf.write_string(": ")
        write_json_pretty(v, next_indent, buf)
      }
      buf.write_char('\n')
      write_indent(buf, indent)
      buf.write_char('}')
    }
  }
}

///|
fn stringify_json_pretty(j : Json) -> String {
  let buf = StringBuilder()
  write_json_pretty(j, 0, buf)
  buf.to_string()
}

///|
fn trace_inner_json(obj : Map[String, Json]) -> Json? {
  match obj.get("payload") {
    Some(Json::Object(m)) => Some(Json::object(m))
    Some(Json::Array(a)) => Some(Json::array(a))
    _ => None
  }
}

///|
fn readable_trace_text(value : Json?) -> String {
  match value {
    None | Some(Json::Null) => ""
    Some(Json::String(s)) =>
      match parse_trace_json(s) {
        Some(parsed) => readable_trace_text(Some(parsed))
        None => compact_trace_text(s)
      }
    Some(Json::Array(arr)) => {
      let parts : Array[String] = []
      for item in arr {
        let t = readable_trace_text(Some(item))
        if t.length() > 0 {
          parts.push(t)
        }
      }
      parts.join("\n\n")
    }
    Some(Json::Object(record)) => {
      match trace_inner_json(record) {
        Some(nested) => return readable_trace_text(Some(nested))
        None => ()
      }
      match
        first_truthy_json(record, [
          "text", "delta", "input", "value", "message", "prompt", "error", "content",
        ]) {
        Some(Json::String(s)) => return readable_trace_text(Some(Json::string(s)))
        _ => ()
      }
      match first_truthy_json(record, ["userMessage", "user_message", "body"]) {
        Some(Json::String(s)) => return readable_trace_text(Some(Json::string(s)))
        _ => ()
      }
      ""
    }
    _ => ""
  }
}

///|
fn readable_trace_delta(value : Json?) -> String {
  match value {
    None | Some(Json::Null) => ""
    Some(Json::String(s)) =>
      match parse_trace_json(s) {
        Some(parsed) => readable_trace_delta(Some(parsed))
        None => s
      }
    Some(Json::Object(record)) => {
      match trace_inner_json(record) {
        Some(nested) => return readable_trace_delta(Some(nested))
        None => ()
      }
      match first_truthy_json(record, ["delta", "text", "content", "message"]) {
        Some(Json::String(s)) => readable_trace_delta(Some(Json::string(s)))
        _ => ""
      }
    }
    _ => ""
  }
}

///|
fn readable_trace_block(value : Json?) -> (String, String) {
  match value {
    None | Some(Json::Null) => ("", "text")
    Some(Json::String(s)) =>
      match parse_trace_json(s) {
        Some(parsed) => readable_trace_block(Some(parsed))
        None => (compact_trace_text(s), "text")
      }
    Some(Json::True) => ("true", "text")
    Some(Json::False) => ("false", "text")
    Some(Json::Number(_, ..)) as num => (num.unwrap().stringify(), "text")
    Some(other) => (compact_trace_text(stringify_json_pretty(other)), "json")
  }
}

///|
fn is_trace_delta_phase(phase : String) -> Bool {
  phase == "assistant_delta" || phase == "output_delta"
}

///|
fn is_tool_trace_phase(phase : String) -> Bool {
  phase == "tool_call" ||
  phase == "tool_call_started" ||
  phase == "tool_call_delta" ||
  phase == "tool_call_update" ||
  phase == "tool_call_completed" ||
  phase == "tool_result"
}

///|
fn humanize_trace_phase(phase : String) -> String {
  let words : Array[String] = []
  let buf = StringBuilder()
  let len = phase.length()
  for i in 0..<len {
    let c = phase.code_unit_at(i)
    if c == 95 || c == 45 || is_trace_ws(c) {
      let w = trim_str(buf.to_string())
      if w.length() > 0 {
        words.push(w)
      }
      buf.reset()
    } else {
      buf.write_char(Int::unsafe_to_char(c.to_int()))
    }
  }
  let last = trim_str(buf.to_string())
  if last.length() > 0 {
    words.push(last)
  }
  if words.length() == 0 {
    return "Event"
  }
  let out : Array[String] = []
  for w in words {
    let first = w.code_unit_at(0)
    let cap = if first >= 97 && first <= 122 {
      Int::unsafe_to_char(first.to_int() - 32).to_string() +
      w.unsafe_substring(start=1, end=w.length())
    } else {
      w
    }
    out.push(cap)
  }
  out.join(" ")
}

///|
fn is_runtime_tool_trace(inner : Map[String, Json]?) -> Bool {
  if string_trace_field(map_get(inner, "category")) == "tool" {
    return true
  }
  if string_trace_field(map_get(inner, "toolName")).length() > 0 {
    return true
  }
  let item_type = to_lower_ascii(string_trace_field(map_get(inner, "itemType")))
  item_type == "function_call" ||
  item_type == "tool_call" ||
  item_type == "tool_result"
}

///|
fn runtime_trace_title(inner : Map[String, Json]?) -> String {
  let category = string_trace_field(map_get(inner, "category"))
  let status = string_trace_field(map_get(inner, "status"))
  if category == "tool" {
    match status {
      "started" => "Tool call started"
      "delta" => "Tool call update"
      "completed" => "Tool call completed"
      "failed" => "Tool call failed"
      _ => "Tool call"
    }
  } else if category == "turn" {
    if status == "completed" {
      "Runtime completed"
    } else if status == "started" {
      "Runtime started"
    } else {
      "Runtime event"
    }
  } else if category == "reasoning" {
    "Reasoning"
  } else if category == "plan" {
    "Plan"
  } else if category == "connection" {
    if status == "retrying" {
      "Connection reconnecting"
    } else {
      "Connection event"
    }
  } else if category == "error" || status == "failed" {
    "Runtime error"
  } else {
    "Runtime event"
  }
}

///|
fn trace_phase_title(record : TraceEventRecord) -> String {
  if record.phase == "runtime_event" {
    return runtime_trace_title(record.inner)
  }
  match record.phase {
    "tool_call" => "Tool call"
    "tool_call_started" => "Tool call started"
    "tool_call_delta" => "Tool call update"
    "tool_call_completed" => "Tool call completed"
    "tool_result" => "Tool result"
    _ => humanize_trace_phase(record.phase)
  }
}

///|
fn trace_record_kind(record : TraceEventRecord) -> String {
  if record.phase == "turn_failed" {
    return "error"
  }
  if record.phase == "turn_cancelled" || record.phase == "turn_completed" {
    return "status"
  }
  if record.phase == "runtime_event" {
    let category = string_trace_field(map_get(record.inner, "category"))
    let status = string_trace_field(map_get(record.inner, "status"))
    if category == "tool" || is_runtime_tool_trace(record.inner) {
      return "tool"
    }
    if category == "connection" {
      return "status"
    }
    if category == "error" || status == "failed" {
      return "error"
    }
    return "runtime"
  }
  if is_tool_trace_phase(record.phase) {
    "tool"
  } else {
    "runtime"
  }
}

///|
fn is_patch_delta_runtime_trace(inner : Map[String, Json]?) -> Bool {
  let method_name = string_trace_field(map_get(inner, "runtimeMethod"))
  let status = string_trace_field(map_get(inner, "status"))
  status == "delta" &&
  (
    method_name == "item/fileChange/patchUpdated" ||
    method_name == "item/fileChange/outputDelta"
  )
}

///|
fn is_runtime_delta_record(record : TraceEventRecord) -> Bool {
  if record.phase != "runtime_event" {
    return false
  }
  if is_patch_delta_runtime_trace(record.inner) {
    return false
  }
  string_trace_field(map_get(record.inner, "status")) == "delta"
}

///|
fn is_suppressed_runtime_trace(record : TraceEventRecord) -> Bool {
  if record.phase != "runtime_event" {
    return false
  }
  if is_patch_delta_runtime_trace(record.inner) {
    return true
  }
  if is_runtime_tool_trace(record.inner) {
    return false
  }
  let category = string_trace_field(map_get(record.inner, "category"))
  let status = string_trace_field(map_get(record.inner, "status"))
  if category == "error" || status == "failed" || status == "cancelled" {
    return false
  }
  let method_name = string_trace_field(map_get(record.inner, "runtimeMethod"))
  if str_starts_with(method_name, "turn/diff/") {
    return true
  }
  let details = json_object(map_get(record.inner, "details"))
  let item_type = first_non_empty([
    string_trace_field(map_get(record.inner, "itemType")),
    string_trace_field(map_get(record.inner, "type")),
    string_trace_field(map_get(details, "type")),
  ])
  if method_name == "item/completed" &&
    (item_type == "agentMessage" || item_type == "userMessage") {
    return true
  }
  if category == "message" &&
    (item_type == "agentMessage" || item_type == "userMessage") {
    return true
  }
  if category == "turn" && (status == "info" || status == "completed") {
    return true
  }
  false
}

///|
fn trace_number_line(v : Json?) -> String {
  match v {
    Some(Json::Number(n, ..)) as num =>
      if !n.is_nan() && !n.is_inf() {
        num.unwrap().stringify()
      } else {
        ""
      }
    _ => string_trace_field(v)
  }
}

///|
fn trace_boolean_line(v : Json?) -> String {
  match v {
    Some(Json::True) => "true"
    Some(Json::False) => "false"
    _ => ""
  }
}

///|
fn trace_command_action_line(v : Json?) -> String {
  match v {
    Some(Json::Array(arr)) => {
      let cmds : Array[String] = []
      for item in arr {
        let rec = json_object(Some(item))
        let cmd = first_non_empty([
          string_trace_field(map_get(rec, "command")),
          string_trace_field(map_get(rec, "cmd")),
          string_trace_field(map_get(rec, "args")),
        ])
        if cmd.length() > 0 {
          cmds.push(cmd)
        }
      }
      cmds.join(" ")
    }
    _ => ""
  }
}

///|
fn trace_location_path(v : Json?) -> String {
  match v {
    Some(Json::Array(arr)) => {
      for entry in arr {
        let rec = json_object(Some(entry))
        if rec is None {
          continue
        }
        let p = first_non_empty([
          string_trace_field(map_get(rec, "path")),
          string_trace_field(map_get(rec, "filePath")),
          string_trace_field(map_get(rec, "file_path")),
        ])
        if p.length() == 0 {
          continue
        }
        let line = trace_number_line(map_get(rec, "line"))
        return if line.length() > 0 { p + ":" + line } else { p }
      }
      ""
    }
    _ => ""
  }
}

///|
fn is_surfaced_tool_key(key : String) -> Bool {
  match key {
    "id"
    | "itemId"
    | "type"
    | "name"
    | "toolName"
    | "tool_name"
    | "title"
    | "kind"
    | "sessionUpdate"
    | "status"
    | "call_id"
    | "callId"
    | "toolCallId"
    | "tool_use_id"
    | "call_name"
    | "callName"
    | "arguments"
    | "args"
    | "input"
    | "rawInput"
    | "action"
    | "output"
    | "result"
    | "content"
    | "rawOutput"
    | "aggregatedOutput"
    | "stdout"
    | "stderr"
    | "delta"
    | "error"
    | "patch"
    | "diff"
    | "changes"
    | "command"
    | "commandActions"
    | "cwd"
    | "exitCode"
    | "exit_code"
    | "success"
    | "message"
    | "path"
    | "filePath"
    | "file_path"
    | "locations"
    | "savedPath" => true
    _ => false
  }
}

///|
fn trace_tool_metadata(
  details : Map[String, Json]?,
  item : Map[String, Json]?,
) -> Json? {
  let source = match details {
    Some(d) => d
    None =>
      match item {
        Some(it) => it
        None => return None
      }
  }
  let meta : Map[String, Json] = Map([])
  let mut count = 0
  source.each(fn(k, v) {
    if !is_surfaced_tool_key(k) {
      meta[k] = v
      count += 1
    }
  })
  if count > 0 {
    Some(Json::object(meta))
  } else {
    None
  }
}

///|
fn trace_tool_item(
  inner : Map[String, Json]?,
  details : Map[String, Json]?,
) -> Map[String, Json]? {
  match json_object(map_get(inner, "update")) {
    Some(v) => return Some(v)
    None => ()
  }
  match json_object(map_get(inner, "item")) {
    Some(v) => return Some(v)
    None => ()
  }
  match json_object(map_get(details, "item")) {
    Some(v) => return Some(v)
    None => ()
  }
  match json_object(map_get(details, "toolCall")) {
    Some(v) => return Some(v)
    None => ()
  }
  match json_object(map_get(details, "invocation")) {
    Some(v) => return Some(v)
    None => ()
  }
  match details {
    Some(d) => Some(d)
    None => inner
  }
}

///|
fn trace_tool_name(
  item : Map[String, Json]?,
  inner : Map[String, Json]?,
) -> String {
  let direct = first_non_empty([
    string_trace_field(map_get(item, "name")),
    string_trace_field(map_get(item, "toolName")),
    string_trace_field(map_get(item, "tool_name")),
    string_trace_field(map_get(item, "tool")),
    string_trace_field(map_get(item, "title")),
    string_trace_field(map_get(item, "server_label")),
    string_trace_field(map_get(item, "serverLabel")),
    string_trace_field(map_get(inner, "name")),
    string_trace_field(map_get(inner, "toolName")),
    string_trace_field(map_get(inner, "tool_name")),
    string_trace_field(map_get(inner, "tool")),
  ])
  if direct.length() > 0 {
    return direct
  }
  let action = json_object(map_get(item, "action"))
  first_non_empty([
    string_trace_field(map_get(action, "type")),
    string_trace_field(map_get(item, "type")),
    string_trace_field(map_get(inner, "type")),
  ])
}

///|
fn trace_patch_text(
  item : Map[String, Json]?,
  details : Map[String, Json]?,
) -> String {
  let direct = first_non_empty([
    string_trace_field(map_get(item, "patch")),
    string_trace_field(map_get(item, "diff")),
    string_trace_field(map_get(details, "patch")),
    string_trace_field(map_get(details, "diff")),
  ])
  if direct.length() > 0 {
    return direct
  }
  let changes = match map_get(item, "changes") {
    Some(Json::Array(arr)) => arr
    _ =>
      match map_get(details, "changes") {
        Some(Json::Array(arr)) => arr
        _ => []
      }
  }
  let parts : Array[String] = []
  for change in changes {
    let rec = json_object(Some(change))
    let diff_str = first_non_empty([
      string_trace_field(map_get(rec, "diff")),
      string_trace_field(map_get(rec, "patch")),
    ])
    if diff_str.length() > 0 {
      parts.push(diff_str)
    }
  }
  parts.join("\n\n")
}

///|
fn make_trace_fields(entries : Array[(String, String)]) -> Array[MbtTraceField] {
  let out : Array[MbtTraceField] = []
  for entry in entries {
    let (label, value) = entry
    if value.length() > 0 {
      out.push({ label, value })
    }
  }
  out
}

///|
fn make_trace_blocks(entries : Array[(String, Json?)]) -> Array[MbtTraceBlock] {
  let out : Array[MbtTraceBlock] = []
  for entry in entries {
    let (label, value) = entry
    let (text, raw_fmt) = readable_trace_block(value)
    if text.length() == 0 {
      continue
    }
    let fmt = if label == "Patch" { "diff" } else { raw_fmt }
    let collapsed = fmt == "json" || text.length() > 800
    out.push({ label, text, format: fmt, collapsed })
  }
  out
}

///|
fn render_structured_trace_body(
  fields : Array[MbtTraceField],
  blocks : Array[MbtTraceBlock],
) -> String {
  let lines : Array[String] = []
  for f in fields {
    lines.push(f.label + ": " + f.value)
  }
  for b in blocks {
    lines.push(b.label + ":\n" + b.text)
  }
  lines.join("\n")
}

///|
fn structured_reasoning_trace(inner : Map[String, Json]?) -> StructuredTraceParts {
  let status = string_trace_field(map_get(inner, "status"))
  let item_id = string_trace_field(map_get(inner, "itemId"))
  let fields = make_trace_fields([
    ("Category", "reasoning"),
    ("Status", status),
    ("Item ID", item_id),
  ])
  let body = if status.length() > 0 { "Reasoning " + status } else { "Reasoning" }
  { body, fields, blocks: [] }
}

///|
fn structured_tool_trace(record : TraceEventRecord) -> StructuredTraceParts {
  let inner = record.inner
  let details = json_object(map_get(inner, "details"))
  let item = trace_tool_item(inner, details)
  let action = match json_object(map_get(item, "action")) {
    Some(a) => Some(a)
    None =>
      match json_object(map_get(details, "action")) {
        Some(a) => Some(a)
        None => json_object(map_get(inner, "action"))
      }
  }
  let patch = trace_patch_text(item, details)
  let fields = make_trace_fields([
    ("Summary", string_trace_field(map_get(inner, "summary"))),
    ("Method", string_trace_field(map_get(inner, "runtimeMethod"))),
    ("Tool", trace_tool_name(item, inner)),
    (
      "Type",
      first_non_empty([
        string_trace_field(map_get(item, "type")),
        string_trace_field(map_get(item, "sessionUpdate")),
        string_trace_field(map_get(inner, "itemType")),
        string_trace_field(map_get(inner, "type")),
      ]),
    ),
    ("Kind", string_trace_field(map_get(item, "kind"))),
    (
      "Status",
      first_non_empty([
        string_trace_field(map_get(item, "status")),
        string_trace_field(map_get(inner, "status")),
      ]),
    ),
    (
      "Call ID",
      first_non_empty([
        string_trace_field(map_get(item, "callId")),
        string_trace_field(map_get(item, "toolCallId")),
        string_trace_field(map_get(item, "call_id")),
        string_trace_field(map_get(item, "tool_use_id")),
        string_trace_field(map_get(details, "callId")),
        string_trace_field(map_get(details, "call_id")),
      ]),
    ),
    (
      "Item ID",
      first_non_empty([
        string_trace_field(map_get(inner, "itemId")),
        string_trace_field(map_get(item, "itemId")),
        string_trace_field(map_get(item, "id")),
      ]),
    ),
    ("Source", string_trace_field(map_get(inner, "sourceMethod"))),
    (
      "Command",
      first_non_empty([
        string_trace_field(map_get(item, "command")),
        string_trace_field(map_get(action, "command")),
        string_trace_field(map_get(details, "command")),
        trace_command_action_line(
          first_some_json([
            map_get(item, "commandActions"),
            map_get(details, "commandActions"),
          ]),
        ),
      ]),
    ),
    (
      "CWD",
      first_non_empty([
        string_trace_field(map_get(item, "cwd")),
        string_trace_field(map_get(details, "cwd")),
      ]),
    ),
    (
      "Exit code",
      trace_number_line(
        first_some_json([
          map_get(item, "exitCode"),
          map_get(item, "exit_code"),
          map_get(details, "exitCode"),
          map_get(details, "exit_code"),
        ]),
      ),
    ),
    (
      "Success",
      trace_boolean_line(
        first_some_json([map_get(item, "success"), map_get(details, "success")]),
      ),
    ),
    (
      "Message",
      first_non_empty([
        string_trace_field(map_get(item, "message")),
        string_trace_field(map_get(details, "message")),
      ]),
    ),
    (
      "Path",
      first_non_empty([
        string_trace_field(map_get(item, "path")),
        string_trace_field(map_get(item, "filePath")),
        string_trace_field(map_get(item, "file_path")),
        trace_location_path(map_get(item, "locations")),
        trace_location_path(map_get(details, "locations")),
        string_trace_field(map_get(details, "path")),
        string_trace_field(map_get(details, "savedPath")),
      ]),
    ),
  ])
  let blocks = make_trace_blocks([
    (
      "Arguments",
      first_some_json([
        map_get(item, "arguments"),
        map_get(item, "args"),
        map_get(item, "input"),
        map_get(item, "rawInput"),
        map_get(details, "arguments"),
        map_get(details, "args"),
        map_get(details, "input"),
        map_get(details, "rawInput"),
        map_get(inner, "arguments"),
        map_get(inner, "input"),
      ]),
    ),
    (
      "Output",
      first_some_json([
        map_get(item, "output"),
        map_get(item, "result"),
        map_get(item, "content"),
        map_get(item, "aggregatedOutput"),
        map_get(item, "stdout"),
        map_get(item, "stderr"),
        map_get(item, "delta"),
        map_get(item, "rawOutput"),
        map_get(details, "output"),
        map_get(details, "result"),
        map_get(details, "content"),
        map_get(details, "aggregatedOutput"),
        map_get(details, "stdout"),
        map_get(details, "stderr"),
        map_get(details, "delta"),
        map_get(details, "rawOutput"),
        map_get(inner, "output"),
        map_get(inner, "result"),
      ]),
    ),
    (
      "Error",
      first_some_json([
        map_get(item, "error"),
        map_get(details, "error"),
        map_get(inner, "error"),
      ]),
    ),
    ("Patch", if patch.length() > 0 { Some(Json::string(patch)) } else { None }),
    (
      "Changes",
      if patch.length() > 0 {
        None
      } else {
        first_some_json([map_get(item, "changes"), map_get(details, "changes")])
      },
    ),
    ("Metadata", trace_tool_metadata(details, item)),
    ("Raw preview", map_get(inner, "rawPreview")),
  ])
  { body: render_structured_trace_body(fields, blocks), fields, blocks }
}

///|
fn structured_runtime_trace(record : TraceEventRecord) -> StructuredTraceParts {
  let inner = record.inner
  if is_runtime_tool_trace(inner) {
    return structured_tool_trace(record)
  }
  if string_trace_field(map_get(inner, "category")) == "reasoning" {
    return structured_reasoning_trace(inner)
  }
  let details = json_object(map_get(inner, "details"))
  let fields = make_trace_fields([
    ("Summary", string_trace_field(map_get(inner, "summary"))),
    ("Method", string_trace_field(map_get(inner, "runtimeMethod"))),
    ("Category", string_trace_field(map_get(inner, "category"))),
    ("Status", string_trace_field(map_get(inner, "status"))),
    (
      "Message",
      first_non_empty([
        string_trace_field(map_get(inner, "message")),
        string_trace_field(map_get(details, "message")),
      ]),
    ),
  ])
  let blocks = make_trace_blocks([
    ("Error", first_some_json([map_get(inner, "error"), map_get(details, "error")])),
    (
      "Output",
      first_some_json([
        map_get(inner, "output"),
        map_get(inner, "result"),
        map_get(details, "output"),
        map_get(details, "result"),
      ]),
    ),
    ("Details", map_get(inner, "details")),
  ])
  { body: render_structured_trace_body(fields, blocks), fields, blocks }
}

///|
fn trace_runtime_delta_value(inner : Map[String, Json]?) -> Json? {
  let details = json_object(map_get(inner, "details"))
  first_some_json([
    map_get(inner, "delta"),
    map_get(details, "delta"),
    map_get(details, "output"),
    map_get(details, "result"),
    map_get(details, "message"),
    map_get(inner, "output"),
    map_get(inner, "result"),
    map_get(inner, "message"),
  ])
}

///|
fn structured_runtime_delta_trace(record : TraceEventRecord) -> StructuredDeltaParts {
  let inner = record.inner
  let structured = if is_runtime_tool_trace(inner) {
    Some(structured_tool_trace(record))
  } else {
    None
  }
  let fields = match structured {
    Some(s) => s.fields
    None =>
      make_trace_fields([
        ("Summary", string_trace_field(map_get(inner, "summary"))),
        ("Method", string_trace_field(map_get(inner, "runtimeMethod"))),
        ("Category", string_trace_field(map_get(inner, "category"))),
        ("Status", string_trace_field(map_get(inner, "status"))),
      ])
  }
  let raw_delta = readable_trace_delta(trace_runtime_delta_value(inner))
  let body = if raw_delta.length() > 0 {
    raw_delta
  } else {
    let fallback = match structured {
      Some(s) =>
        if s.body.length() > 0 {
          s.body
        } else {
          readable_trace_text(inner.map(Json::object))
        }
      None => readable_trace_text(inner.map(Json::object))
    }
    compact_trace_text(fallback)
  }
  { body, fields }
}

///|
fn trace_record_section(record : TraceEventRecord) -> TraceStreamSection? {
  if is_suppressed_runtime_trace(record) {
    return None
  }
  let structured : StructuredTraceParts? = if record.phase == "runtime_event" {
    Some(structured_runtime_trace(record))
  } else if is_tool_trace_phase(record.phase) {
    Some(structured_tool_trace(record))
  } else {
    None
  }
  let s_body = match structured {
    Some(s) => s.body
    None => ""
  }
  let body = if s_body.length() > 0 {
    s_body
  } else {
    let inner_text = readable_trace_text(record.inner.map(Json::object))
    if inner_text.length() > 0 {
      inner_text
    } else {
      readable_trace_text(record.payload.map(Json::object))
    }
  }
  if body.length() == 0 {
    return None
  }
  Some({
    hasPosition: record.hasSequence,
    position: record.sequence,
    timestamp: record.timestamp,
    title: trace_phase_title(record),
    body,
    kind: trace_record_kind(record),
    fields: structured.map(fn(s) { s.fields }),
    blocks: structured.map(fn(s) { s.blocks }),
  })
}

///|
fn acp_tool_call_key(record : TraceEventRecord) -> String {
  if !is_tool_trace_phase(record.phase) {
    return ""
  }
  let inner = record.inner
  let item = match json_object(map_get(inner, "update")) {
    Some(v) => Some(v)
    None =>
      match json_object(map_get(inner, "item")) {
        Some(v) => Some(v)
        None => inner
      }
  }
  first_non_empty([
    string_trace_field(map_get(item, "toolCallId")),
    string_trace_field(map_get(item, "callId")),
    string_trace_field(map_get(item, "call_id")),
    string_trace_field(map_get(inner, "toolCallId")),
    string_trace_field(map_get(inner, "callId")),
  ])
}

///|
fn merge_tool_trace_section(
  target : TraceStreamSection,
  incoming : TraceStreamSection,
) -> Unit {
  let field_order : Array[String] = []
  let field_map : Map[String, MbtTraceField] = Map([])
  match target.fields {
    Some(fs) =>
      for f in fs {
        if f.value.length() > 0 {
          if !field_map.contains(f.label) {
            field_order.push(f.label)
          }
          field_map[f.label] = f
        }
      }
    None => ()
  }
  match incoming.fields {
    Some(fs) =>
      for f in fs {
        if f.value.length() == 0 {
          continue
        }
        if f.label == "Tool" && field_map.contains("Tool") {
          continue
        }
        if !field_map.contains(f.label) {
          field_order.push(f.label)
        }
        field_map[f.label] = f
      }
    None => ()
  }
  let merged_fields : Array[MbtTraceField] = []
  for k in field_order {
    match field_map.get(k) {
      Some(f) => merged_fields.push(f)
      None => ()
    }
  }
  let block_order : Array[String] = []
  let block_map : Map[String, MbtTraceBlock] = Map([])
  match target.blocks {
    Some(bs) =>
      for b in bs {
        if b.text.length() > 0 {
          if !block_map.contains(b.label) {
            block_order.push(b.label)
          }
          block_map[b.label] = b
        }
      }
    None => ()
  }
  match incoming.blocks {
    Some(bs) =>
      for b in bs {
        if b.text.length() > 0 {
          if !block_map.contains(b.label) {
            block_order.push(b.label)
          }
          block_map[b.label] = b
        }
      }
    None => ()
  }
  let merged_blocks : Array[MbtTraceBlock] = []
  for k in block_order {
    match block_map.get(k) {
      Some(b) => merged_blocks.push(b)
      None => ()
    }
  }
  target.fields = if merged_fields.length() > 0 {
    Some(merged_fields)
  } else {
    None
  }
  target.blocks = if merged_blocks.length() > 0 {
    Some(merged_blocks)
  } else {
    None
  }
  target.body = render_structured_trace_body(merged_fields, merged_blocks)
}

///|
fn connection_retry_trace_info(record : TraceEventRecord) -> ConnectionRetryInfo? {
  if record.phase != "runtime_event" {
    return None
  }
  let inner = record.inner
  let category = string_trace_field(map_get(inner, "category"))
  let details = json_object(map_get(inner, "details"))
  let error_rec = match json_object(map_get(inner, "error")) {
    Some(e) => Some(e)
    None => json_object(map_get(details, "error"))
  }
  let message = first_non_empty([
    string_trace_field(map_get(inner, "message")),
    string_trace_field(map_get(error_rec, "message")),
    string_trace_field(map_get(details, "message")),
  ])
  let retrying = category == "connection" &&
    string_trace_field(map_get(inner, "status")) == "retrying"
  let legacy_reconnect = category == "error" &&
    str_starts_with(to_lower_ascii(message), "reconnecting...")
  if !retrying && !legacy_reconnect {
    return None
  }
  Some({
    message: if message.length() > 0 { message } else { "Reconnecting…" },
    detail: first_non_empty([
      string_trace_field(map_get(error_rec, "additionalDetails")),
      string_trace_field(map_get(details, "additionalDetails")),
    ]),
  })
}

///|
fn append_connection_retry_section(
  turn : TraceTurn,
  record : TraceEventRecord,
  info : ConnectionRetryInfo,
) -> Unit {
  turn.connectionRetryCount += 1
  let body = if info.detail.length() > 0 {
    info.message + " — " + info.detail
  } else {
    info.message
  }
  let fields = make_trace_fields([
    ("Category", "connection"),
    ("Status", "retrying"),
    ("Attempts seen", turn.connectionRetryCount.to_string()),
  ])
  match turn.connectionRetrySection {
    Some(existing) => {
      existing.timestamp = record.timestamp
      existing.body = body
      existing.fields = Some(fields)
    }
    None => {
      let section : TraceStreamSection = {
        hasPosition: record.hasSequence,
        position: record.sequence,
        timestamp: record.timestamp,
        title: "Connection reconnecting",
        body,
        kind: "status",
        fields: Some(fields),
        blocks: None,
      }
      turn.connectionRetrySection = Some(section)
      turn.sections.push(section)
    }
  }
}

///|
fn resolve_connection_retry_section(
  turn : TraceTurn,
  record : TraceEventRecord,
) -> Bool {
  let section = match turn.connectionRetrySection {
    Some(s) => s
    None => return false
  }
  turn.connectionRetrySection = None
  turn.connectionRetryCount = 0
  if record.phase == "turn_failed" {
    let error = normalize_trace_stream_text(
      readable_trace_text(map_get(record.inner, "error")),
    )
    section.title = "Connection lost"
    section.kind = "error"
    section.timestamp = record.timestamp
    let primary = if error.length() > 0 { error } else { section.body }
    section.body = if primary.length() > 0 {
      primary + "\nResend the message to retry."
    } else {
      "Resend the message to retry."
    }
    return true
  }
  if trace_record_kind(record) == "error" {
    section.title = "Connection lost"
  } else if record.phase != "turn_cancelled" {
    section.title = "Connection restored"
  }
  false
}

///|
fn flush_pending_delta(turn : TraceTurn) -> Unit {
  let pending = match turn.pending {
    Some(p) => p
    None => return
  }
  turn.pending = None
  let body = normalize_trace_stream_text(pending.text)
  if body.length() == 0 {
    return
  }
  turn.sections.push({
    hasPosition: pending.hasPosition,
    position: pending.position,
    timestamp: if pending.startedAt != 0.0 {
      pending.startedAt
    } else {
      turn.updatedAt
    },
    title: pending.title,
    body,
    kind: pending.kind,
    fields: pending.fields,
    blocks: None,
  })
}

///|
fn append_pending_delta(
  turn : TraceTurn,
  channel : String,
  record : TraceEventRecord,
  segment_key : String,
  chunk : String,
  title : String,
  kind : String,
  fields : Array[MbtTraceField]?,
) -> Unit {
  match turn.pending {
    Some(current) =>
      if current.channel != channel ||
        (
          current.text.length() > 0 &&
          segment_key.length() > 0 &&
          current.segmentKey.length() > 0 &&
          segment_key != current.segmentKey
        ) {
        flush_pending_delta(turn)
      }
    None => ()
  }
  let active = match turn.pending {
    Some(p) => p
    None =>
      {
        channel,
        text: "",
        startedAt: record.timestamp,
        hasPosition: record.hasSequence,
        position: record.sequence,
        segmentKey: segment_key,
        title,
        kind,
        fields,
      }
  }
  if segment_key.length() > 0 {
    active.segmentKey = segment_key
  }
  if channel == "runtime" {
    active.title = title
    active.kind = kind
    active.fields = fields
  }
  if chunk.length() > 0 {
    active.text = if active.text.length() == 0 {
      chunk
    } else {
      active.text + chunk
    }
  }
  turn.pending = Some(active)
}

///|
fn trace_turn_key(record : TraceEventRecord, current_unkeyed : String) -> String {
  if record.turnId.length() > 0 || record.threadId.length() > 0 {
    let t = if record.threadId.length() > 0 {
      record.threadId
    } else {
      "thread"
    }
    let u = if record.turnId.length() > 0 { record.turnId } else { "turn" }
    return t + ":" + u
  }
  if record.phase == "turn_started" {
    return record.id
  }
  if current_unkeyed.length() > 0 {
    return current_unkeyed
  }
  if record.sessionId.length() > 0 {
    return "session:" + record.sessionId + ":open"
  }
  record.id
}

///|
fn trace_delta_value(inner : Map[String, Json]?) -> Json? {
  first_some_json([
    map_get(inner, "delta"),
    map_get(inner, "text"),
    map_get(inner, "content"),
    map_get(inner, "message"),
    inner.map(Json::object),
  ])
}

///|
fn trace_delta_segment_key(record : TraceEventRecord) -> String {
  let msg_id = first_non_empty([
    string_trace_field(map_get(record.inner, "messageId")),
    string_trace_field(map_get(record.inner, "message_id")),
  ])
  if msg_id.length() == 0 {
    return ""
  }
  let src = string_trace_field(map_get(record.payload, "source"))
  if src.length() > 0 {
    src + ":" + msg_id
  } else {
    msg_id
  }
}

///|
fn trace_runtime_delta_segment_key(record : TraceEventRecord) -> String {
  let inner = record.inner
  let details = json_object(map_get(inner, "details"))
  let parts : Array[String] = []
  let p1 = string_trace_field(map_get(inner, "messageId"))
  if p1.length() > 0 {
    parts.push(p1)
  }
  let p2 = string_trace_field(map_get(inner, "runtimeMethod"))
  if p2.length() > 0 {
    parts.push(p2)
  }
  let p3 = first_non_empty([
    string_trace_field(map_get(inner, "itemId")),
    string_trace_field(map_get(details, "itemId")),
  ])
  if p3.length() > 0 {
    parts.push(p3)
  }
  let p4 = first_non_empty([
    string_trace_field(map_get(inner, "itemType")),
    string_trace_field(map_get(inner, "category")),
  ])
  if p4.length() > 0 {
    parts.push(p4)
  }
  parts.join(":")
}

///|
fn parse_raw_trace_event(raw : MbtRawTraceEvent) -> TraceEventRecord? {
  if raw.payloadJson.length() == 0 {
    return None
  }
  let parsed = try @json.parse(raw.payloadJson) catch {
    _ => return None
  } noraise {
    v => v
  }
  let payload = json_object(Some(parsed))
  let phase = match map_get(payload, "phase") {
    Some(Json::String(s)) => s
    _ => ""
  }
  if phase.length() == 0 {
    return None
  }
  let inner = json_object(map_get(payload, "payload"))
  let session_id = first_non_empty([
    string_trace_field(map_get(inner, "sessionId")),
    string_trace_field(map_get(inner, "session_id")),
    string_trace_field(map_get(payload, "sessionId")),
    string_trace_field(map_get(payload, "session_id")),
  ])
  let thread_id = first_non_empty([
    string_trace_field(map_get(inner, "threadId")),
    string_trace_field(map_get(payload, "threadId")),
  ])
  let turn_id = first_non_empty([
    string_trace_field(map_get(inner, "turnId")),
    string_trace_field(map_get(payload, "turnId")),
  ])
  Some({
    id: raw.id,
    timestamp: raw.timestamp,
    hasSequence: raw.hasSequence,
    sequence: raw.sequence,
    phase,
    payload,
    inner,
    sessionId: session_id,
    threadId: thread_id,
    turnId: turn_id,
  })
}

///|
fn truncate_trace_header_detail(value : String) -> String {
  let text = trim_str(value)
  if text.length() <= trace_header_status_detail_limit {
    return text
  }
  trim_end_str(text.unsafe_substring(start=0, end=trace_header_status_detail_limit)) +
  "..."
}

///|
#export_name("buildAgentTraceResult")
pub fn build_agent_trace_result(
  events : FixedArray[MbtRawTraceEvent],
  has_trace_order : Bool,
) -> MbtTraceBuildResult {
  let turns : Map[String, TraceTurn] = Map([])
  let turn_order : Array[String] = []
  let mut current_unkeyed_turn = ""

  for raw in events {
    let record = match parse_raw_trace_event(raw) {
      Some(r) => r
      None => continue
    }
    let key = trace_turn_key(record, current_unkeyed_turn)
    if record.phase == "turn_started" {
      current_unkeyed_turn = key
    } else if current_unkeyed_turn.length() == 0 &&
      is_trace_delta_phase(record.phase) {
      current_unkeyed_turn = key
    } else if record.phase == "turn_completed" ||
      record.phase == "turn_failed" ||
      record.phase == "turn_cancelled" {
      current_unkeyed_turn = ""
    }

    let turn = match turns.get(key) {
      Some(existing) => existing
      None => {
        let created : TraceTurn = {
          startedAt: record.timestamp,
          updatedAt: record.timestamp,
          sections: [],
          toolCalls: Map([]),
          pending: None,
          connectionRetrySection: None,
          connectionRetryCount: 0,
        }
        turns[key] = created
        turn_order.push(key)
        created
      }
    }
    if record.timestamp < turn.startedAt {
      turn.startedAt = record.timestamp
    }
    if record.timestamp > turn.updatedAt {
      turn.updatedAt = record.timestamp
    }

    if record.phase == "turn_started" {
      let input = readable_trace_text(map_get(record.inner, "input"))
      if input.length() > 0 {
        turn.sections.push({
          hasPosition: record.hasSequence,
          position: record.sequence,
          timestamp: record.timestamp,
          title: "Input",
          body: input,
          kind: "input",
          fields: None,
          blocks: None,
        })
      }
      continue
    }

    match connection_retry_trace_info(record) {
      Some(retry_info) => {
        flush_pending_delta(turn)
        append_connection_retry_section(turn, record, retry_info)
        continue
      }
      None => ()
    }
    let failure_consumed = resolve_connection_retry_section(turn, record)

    if is_trace_delta_phase(record.phase) {
      append_pending_delta(
        turn,
        "output",
        record,
        trace_delta_segment_key(record),
        readable_trace_delta(trace_delta_value(record.inner)),
        "Output",
        "output",
        None,
      )
      continue
    }

    if is_runtime_delta_record(record) {
      let structured = structured_runtime_delta_trace(record)
      let raw_title = trace_phase_title(record)
      append_pending_delta(
        turn,
        "runtime",
        record,
        trace_runtime_delta_segment_key(record),
        structured.body,
        if raw_title.length() > 0 { raw_title } else { "Runtime update" },
        trace_record_kind(record),
        Some(structured.fields),
      )
      continue
    }

    if record.phase == "turn_completed" {
      continue
    }

    if record.phase == "turn_failed" {
      flush_pending_delta(turn)
      let error = normalize_trace_stream_text(
        readable_trace_text(map_get(record.inner, "error")),
      )
      if error.length() > 0 && !failure_consumed {
        turn.sections.push({
          hasPosition: record.hasSequence,
          position: record.sequence,
          timestamp: record.timestamp,
          title: "Error",
          body: error,
          kind: "error",
          fields: None,
          blocks: None,
        })
      }
      continue
    }

    if record.phase == "turn_cancelled" {
      flush_pending_delta(turn)
      let cancelled = normalize_trace_stream_text(
        readable_trace_text(
          first_some_json([
            map_get(record.inner, "reason"),
            map_get(record.inner, "error"),
          ]),
        ),
      )
      if cancelled.length() > 0 {
        turn.sections.push({
          hasPosition: record.hasSequence,
          position: record.sequence,
          timestamp: record.timestamp,
          title: "Cancelled",
          body: cancelled,
          kind: "status",
          fields: None,
          blocks: None,
        })
      }
      continue
    }

    match trace_record_section(record) {
      Some(section) => {
        flush_pending_delta(turn)
        let call_key = acp_tool_call_key(record)
        if call_key.length() > 0 {
          match turn.toolCalls.get(call_key) {
            Some(existing) => merge_tool_trace_section(existing, section)
            None => {
              turn.toolCalls[call_key] = section
              turn.sections.push(section)
            }
          }
        } else {
          turn.sections.push(section)
        }
      }
      None => ()
    }
  }

  let ordered_turns : Array[TraceTurn] = []
  for k in turn_order {
    match turns.get(k) {
      Some(t) => ordered_turns.push(t)
      None => ()
    }
  }
  if !has_trace_order {
    ordered_turns.sort_by(fn(left, right) {
      if left.startedAt < right.startedAt {
        -1
      } else if left.startedAt > right.startedAt {
        1
      } else {
        0
      }
    })
  }
  for turn in ordered_turns {
    flush_pending_delta(turn)
  }

  // Header status from latest turn.
  let mut latest_turn : TraceTurn? = None
  for turn in ordered_turns {
    match latest_turn {
      None => latest_turn = Some(turn)
      Some(cur) => if turn.updatedAt >= cur.updatedAt { latest_turn = Some(turn) }
    }
  }
  let header_status : MbtTraceHeaderStatus? = match latest_turn {
    Some(lt) =>
      if lt.sections.length() == 0 {
        None
      } else {
        let last = lt.sections[lt.sections.length() - 1]
        if last.title == "Connection reconnecting" {
          Some({
            tone: "warning",
            title: "Reconnecting",
            detail: truncate_trace_header_detail(last.body),
          })
        } else if last.kind == "error" {
          Some({
            tone: "error",
            title: if last.title == "Connection lost" {
              "Connection lost"
            } else {
              "Last turn failed"
            },
            detail: truncate_trace_header_detail(last.body),
          })
        } else {
          None
        }
      }
    None => None
  }

  let all_sections : Array[TraceStreamSection] = []
  for turn in ordered_turns {
    for section in turn.sections {
      all_sections.push(section)
    }
  }
  if has_trace_order {
    all_sections.sort_by(fn(left, right) {
      let lp = if left.hasPosition { left.position } else { 0 }
      let rp = if right.hasPosition { right.position } else { 0 }
      lp.compare(rp)
    })
  }

  let items : Array[MbtTraceTimelineItem] = []
  for section in all_sections {
    if trim_str(section.body).length() == 0 {
      continue
    }
    let (has_fields, fields_arr) = match section.fields {
      Some(fs) => (true, FixedArray::from_array(fs))
      None => (false, FixedArray::from_array([]))
    }
    let (has_blocks, blocks_arr) = match section.blocks {
      Some(bs) => (true, FixedArray::from_array(bs))
      None => (false, FixedArray::from_array([]))
    }
    items.push({
      timestamp: section.timestamp,
      title: section.title,
      body: section.body,
      kind: section.kind,
      hasFields: has_fields,
      fields: fields_arr,
      hasBlocks: has_blocks,
      blocks: blocks_arr,
    })
  }
  { items: FixedArray::from_array(items), headerStatus: header_status }
}

///|
#export_name("buildChannelMessageTraceStream")
pub fn build_channel_message_trace_stream(
  messages : FixedArray[MbtChannelTraceMessage],
  target : MbtTraceTarget,
  has_since : Bool,
  since_ms : Double,
) -> String {
  let target_name = to_lower_ascii(trim_str(target.name))
  let matched : Array[MbtChannelTraceMessage] = []
  for msg in messages {
    if !msg.isAgent {
      continue
    }
    if has_since && since_ms != 0.0 && msg.sentAtMs < since_ms {
      continue
    }
    let matches = if target.instanceScoped && target.instanceIds.length() > 0 {
      let mut found = false
      if msg.instanceId.length() > 0 {
        for id in target.instanceIds {
          if id == msg.instanceId {
            found = true
            break
          }
        }
      }
      found
    } else if target.id.length() > 0 && msg.identityId == target.id {
      true
    } else if to_lower_ascii(trim_str(msg.label)) == target_name {
      true
    } else if to_lower_ascii(trim_str(msg.agentName)) == target_name {
      true
    } else {
      false
    }
    if matches {
      matched.push(msg)
    }
  }
  matched.sort_by(fn(left, right) {
    if left.sentAtMs < right.sentAtMs {
      -1
    } else if left.sentAtMs > right.sentAtMs {
      1
    } else {
      0
    }
  })
  let bodies : Array[String] = []
  for msg in matched {
    let norm = normalize_trace_stream_text(msg.body)
    if norm.length() > 0 {
      bodies.push(norm)
    }
  }
  bodies.join("\n\n")
}

///|
#export_name("buildTraceStatusFallback")
pub fn build_trace_status_fallback(
  status : String,
  activity : String,
) -> String {
  let lines : Array[String] = []
  let primary = if activity.length() > 0 { activity } else { status }
  if primary.length() > 0 {
    lines.push("Status: " + primary)
  }
  if status.length() > 0 && activity != status {
    lines.push("Presence: " + status)
  }
  lines.join("\n")
}
