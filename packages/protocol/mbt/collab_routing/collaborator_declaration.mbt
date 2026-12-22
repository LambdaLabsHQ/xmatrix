///| Collaborator declaration parsing, formatting, fence classification,
/// scoped diffing, birthplace delta computation, incomplete-declaration
/// scanning, and O(n) non-shortcut command projection for `@xmatrix/protocol`.

///|
pub(all) struct MbtCollabParamEntry {
  key : String
  value : String
}

///|
pub(all) struct MbtCollabFact {
  agent : String
  hasOrdinal : Bool
  ordinal : Int
  instanceId : String?
  machine : String?
  model : String?
  effort : String?
  repo : String?
  pwd : String?
  goal : String?
  parameters : FixedArray[MbtCollabParamEntry]
  hasSourceLine : Bool
  sourceLine : Int
}

///|
pub(all) struct MbtCollabParseError {
  line : Int
  text : String
  message : String
}

///|
pub(all) struct MbtCollabParseResult {
  facts : FixedArray[MbtCollabFact]
  errors : FixedArray[MbtCollabParseError]
}

///|
pub(all) struct MbtCollabSelfParseResult {
  isSelf : Bool
  machine : String?
  model : String?
  effort : String?
  repo : String?
  pwd : String?
  goal : String?
  errors : FixedArray[MbtCollabParseError]
}

///|
pub(all) struct MbtCollabFenceSpan {
  startLine : Int
  endLine : Int
}

///|
pub(all) struct MbtCollabSlotDelta {
  identityChanged : Bool
  configChanged : Bool
  modelChanged : Bool
  modelCleared : Bool
  effortChanged : Bool
  effortCleared : Bool
  goalChanged : Bool
}

///|
pub(all) struct MbtBirthplaceDelta {
  identityChanged : Bool
  configChanged : Bool
  modelChanged : Bool
  modelCleared : Bool
  effortChanged : Bool
  effortCleared : Bool
  goalChanged : Bool
  goalCleared : Bool
}

///|
pub(all) struct MbtSpanOffset {
  start : Int
  end : Int
}

///|
pub(all) struct MbtWrittenCommand {
  kind : String
  start : Int
  end : Int
  key : String
}

///|
pub(all) struct MbtBlockCommandDiffCore {
  pending : FixedArray[MbtWrittenCommand]
  deleted : FixedArray[MbtWrittenCommand]
  hasPending : Bool
  hasDeleted : Bool
  projectedRaw : String
  needsTrimEnd : Bool
  needsIncompleteCheck : Bool
}

///|
pub(all) struct MbtBlockFlushDecision {
  action : String
  useCurrentBody : Bool
  holdsCommands : Bool
  allowAutoSummon : Bool
}

///|
pub(all) struct MbtUnboundSpanCandidate {
  harness : String?
  tagHarness : String?
  isAuto : Bool
  isCondition : Bool
}

///|
fn is_agent_name_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x2E || c == 0x5F || c == 0x2D
}

///|
fn is_valid_agent_name(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 64 {
    return false
  }
  if !is_ascii_alnum(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_agent_name_char(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_field_name_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F || c == 0x2D || c == 0x2E
}

///|
fn is_allowed_collab_field(key : String) -> Bool {
  key == "machine" ||
  key == "model" ||
  key == "effort" ||
  key == "repo" ||
  key == "pwd" ||
  key == "goal"
}

///|
priv struct TokenizeAttrsResult {
  machine : String?
  model : String?
  effort : String?
  repo : String?
  pwd : String?
  goal : String?
  parameters : FixedArray[MbtCollabParamEntry]
  attrKeys : Array[String]
  error : MbtCollabParseError?
}

///|
fn tokenize_attributes_mbt(
  rest : String,
  line_number : Int,
  raw_line : String,
) -> TokenizeAttrsResult {
  let mut machine : String? = None
  let mut model : String? = None
  let mut effort : String? = None
  let mut repo : String? = None
  let mut pwd : String? = None
  let mut goal : String? = None
  let params : Array[MbtCollabParamEntry] = []
  let attr_keys : Array[String] = []
  let len = rest.length()
  let mut index = 0

  let mk_err = fn(msg : String) -> TokenizeAttrsResult {
    {
      machine,
      model,
      effort,
      repo,
      pwd,
      goal,
      parameters: FixedArray::from_array(params),
      attrKeys: attr_keys,
      error: Some({ line: line_number, text: raw_line, message: msg }),
    }
  }

  while index < len {
    while index < len && is_js_ws(rest.code_unit_at(index).to_int()) {
      index = index + 1
    }
    if index >= len {
      break
    }
    let key_start = index
    while index < len && is_field_name_char(rest.code_unit_at(index).to_int()) {
      index = index + 1
    }
    if index == key_start || index >= len || rest.code_unit_at(index).to_int() != 0x3A {
      let end_preview = if key_start + 24 < len { key_start + 24 } else { len }
      return mk_err(
        "Expected key:value attribute near \"" +
        slice_str(rest, key_start, end_preview) +
        "\"",
      )
    }
    let raw_key = slice_str(rest, key_start, index)
    let key = to_ascii_lower(raw_key)
    let param_id : String? = if key == "fast" {
      Some("fast")
    } else if str_starts_with(key, "param.") {
      Some(slice_str(raw_key, 6, raw_key.length()))
    } else {
      None
    }
    match param_id {
      Some(pid) => {
        if !is_harness_param_id_mbt(pid) {
          return mk_err("Invalid collaborator parameter \"" + raw_key + "\"")
        }
        for k = 0; k < params.length(); k = k + 1 {
          if params[k].key == pid {
            return mk_err(
              "Duplicate attribute \"" +
              raw_key +
              "\" on line " +
              line_number.to_string(),
            )
          }
        }
      }
      None => {
        if !is_allowed_collab_field(key) {
          return mk_err(
            "Unknown collaborator attribute \"" +
            key +
            "\" (allowed: machine, model, effort, repo, pwd, goal, fast, param.<id>)",
          )
        }
        let dup = if key == "machine" { machine is Some(_) }
          else if key == "model" { model is Some(_) }
          else if key == "effort" { effort is Some(_) }
          else if key == "repo" { repo is Some(_) }
          else if key == "pwd" { pwd is Some(_) }
          else { goal is Some(_) }
        if dup {
          return mk_err(
            "Duplicate attribute \"" +
            key +
            "\" on line " +
            line_number.to_string(),
          )
        }
      }
    }
    index = index + 1 // skip ':'
    if index >= len || is_js_ws(rest.code_unit_at(index).to_int()) {
      return mk_err("Missing value for \"" + raw_key + ":\"")
    }
    let q = rest.code_unit_at(index).to_int()
    let val = if q == 0x22 || q == 0x27 {
      index = index + 1
      let buf = StringBuilder()
      let mut closed = false
      while index < len {
        let ch = rest.code_unit_at(index).to_int()
        if ch == 0x5C && index + 1 < len {
          let next_ch = rest.code_unit_at(index + 1).to_int()
          if next_ch == q || next_ch == 0x5C {
            buf.write_string(slice_str(rest, index + 1, index + 2))
            index = index + 2
            continue
          }
        }
        if q == 0x22 && ch == 0x22 && index + 1 < len && rest.code_unit_at(index + 1).to_int() == 0x22 {
          buf.write_char('"')
          index = index + 2
          continue
        }
        if ch == q {
          index = index + 1
          closed = true
          break
        }
        buf.write_string(slice_str(rest, index, index + 1))
        index = index + 1
      }
      if !closed {
        return mk_err("Unclosed quote in \"" + raw_key + ":\"")
      }
      if index < len && !is_js_ws(rest.code_unit_at(index).to_int()) {
        return mk_err("Expected whitespace after closing quote for \"" + raw_key + ":\"")
      }
      buf.to_string()
    } else {
      let val_start = index
      while index < len && !is_js_ws(rest.code_unit_at(index).to_int()) {
        index = index + 1
      }
      slice_str(rest, val_start, index)
    }
    let trimmed_val = trim_js(val)
    if trimmed_val.length() == 0 {
      return mk_err("Empty value for \"" + raw_key + ":\"")
    }
    match param_id {
      Some(pid) => params.push({ key: pid, value: trimmed_val })
      None => {
        attr_keys.push(key)
        if key == "machine" { machine = Some(trimmed_val) }
        else if key == "model" { model = Some(trimmed_val) }
        else if key == "effort" { effort = Some(trimmed_val) }
        else if key == "repo" { repo = Some(trimmed_val) }
        else if key == "pwd" { pwd = Some(trimmed_val) }
        else { goal = Some(trimmed_val) }
      }
    }
  }
  {
    machine,
    model,
    effort,
    repo,
    pwd,
    goal,
    parameters: FixedArray::from_array(params),
    attrKeys: attr_keys,
    error: None,
  }
}

///|
fn is_slash_word_at(lower : String, pos : Int, word : String) -> Bool {
  if pos + word.length() > lower.length() {
    return false
  }
  for i = 0; i < word.length(); i = i + 1 {
    if lower.code_unit_at(pos + i) != word.code_unit_at(i) {
      return false
    }
  }
  let end = pos + word.length()
  end == lower.length() || !is_word_char(lower.code_unit_at(end).to_int())
}

///| Check `(?:^|\s)\/<word>\b`
fn has_slash_command(lower : String, word : String) -> Bool {
  let len = lower.length()
  for i = 0; i < len; i = i + 1 {
    if lower.code_unit_at(i).to_int() == 0x2F &&
      (i == 0 || is_js_ws(lower.code_unit_at(i - 1).to_int())) &&
      is_slash_word_at(lower, i + 1, word) {
      return true
    }
  }
  false
}

///| Check `(?:^|\s)[@＠][^\s:]+:[1-9]\d*:<suffix>` (if `require_boundary`, `\b` after suffix)
fn has_at_ordinal_action(
  lower : String,
  suffix : String,
  require_boundary : Bool,
) -> Bool {
  let len = lower.length()
  for i = 0; i < len; i = i + 1 {
    let c = lower.code_unit_at(i).to_int()
    if (c == 0x40 || c == 0xFF20) &&
      (i == 0 || is_js_ws(lower.code_unit_at(i - 1).to_int())) {
      let mut j = i + 1
      while j < len &&
        !is_js_ws(lower.code_unit_at(j).to_int()) &&
        lower.code_unit_at(j).to_int() != 0x3A {
        j = j + 1
      }
      if j == i + 1 || j >= len || lower.code_unit_at(j).to_int() != 0x3A {
        continue
      }
      j = j + 1 // skip ':'
      if j >= len {
        continue
      }
      let d0 = lower.code_unit_at(j).to_int()
      if d0 < 0x31 || d0 > 0x39 {
        continue
      }
      j = j + 1
      while j < len && is_ascii_digit(lower.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if j >= len || lower.code_unit_at(j).to_int() != 0x3A {
        continue
      }
      j = j + 1 // skip ':'
      if str_starts_with(slice_str(lower, j, len), suffix) {
        if !require_boundary {
          return true
        }
        let end = j + suffix.length()
        if end == len || !is_word_char(lower.code_unit_at(end).to_int()) {
          return true
        }
      }
    }
  }
  false
}

///|
fn detect_retired_chat_control_kind(line : String) -> String {
  let lower = to_ascii_lower(trim_js(line))
  if (str_starts_with(lower, "/") && is_slash_word_at(lower, 1, "stop")) ||
    has_at_ordinal_action(lower, "stop", true) {
    return "stop"
  }
  if str_starts_with(lower, "/") && is_slash_word_at(lower, 1, "kill") {
    return "kill"
  }
  if has_at_ordinal_action(lower, "reborn", true) {
    return "reborn"
  }
  if has_at_ordinal_action(lower, "handoff:", false) {
    return "handoff"
  }
  if (str_starts_with(lower, "/") && is_slash_word_at(lower, 1, "interrupt")) ||
    has_at_ordinal_action(lower, "interrupt", true) {
    return "interrupt"
  }
  if has_slash_command(lower, "model") {
    return "model"
  }
  if has_slash_command(lower, "effort") {
    return "effort"
  }
  if has_slash_command(lower, "reasoning") {
    return "reasoning"
  }
  if has_slash_command(lower, "goal") {
    return "goal"
  }
  "none"
}

///|
#export_name("collabParseDeclaration")
pub fn collab_parse_declaration(text : String) -> MbtCollabParseResult {
  let facts : Array[MbtCollabFact] = []
  let errors : Array[MbtCollabParseError] = []
  let seen_ordinals : Array[Int] = []
  let lines = split_lines_crlf(text)

  for i = 0; i < lines.length(); i = i + 1 {
    let line_number = i + 1
    let raw_line = lines[i]
    let trimmed = trim_js(raw_line)
    if trimmed.length() == 0 || trimmed.code_unit_at(0).to_int() == 0x23 {
      continue
    }
    let retired = detect_retired_chat_control_kind(trimmed)
    if retired != "none" {
      errors.push({
        line: line_number,
        text: raw_line,
        message: "Imperative control \"" +
        retired +
        "\" is retired in declarative collaborator blocks; edit slot attributes directly",
      })
      continue
    }
    let first_ch = trimmed.code_unit_at(0).to_int()
    if first_ch != 0x40 && first_ch != 0xFF20 {
      errors.push({
        line: line_number,
        text: raw_line,
        message: "Each collaborator slot must start with @agent or @agent:N",
      })
      continue
    }
    let mut space_idx = -1
    for k = 0; k < trimmed.length(); k = k + 1 {
      if is_js_ws(trimmed.code_unit_at(k).to_int()) {
        space_idx = k
        break
      }
    }
    let head_token = if space_idx == -1 {
      trimmed
    } else {
      slice_str(trimmed, 0, space_idx)
    }
    let attr_segment = if space_idx == -1 {
      ""
    } else {
      slice_str(trimmed, space_idx + 1, trimmed.length())
    }
    let without_at = slice_str(head_token, 1, head_token.length())
    let colon_idx = index_of_char(without_at, 0x3A, 0)
    let agent_raw = if colon_idx == -1 {
      without_at
    } else {
      slice_str(without_at, 0, colon_idx)
    }
    if !is_valid_agent_name(agent_raw) {
      errors.push({
        line: line_number,
        text: raw_line,
        message: "Invalid collaborator name \"" + head_token + "\"",
      })
      continue
    }
    let mut has_ordinal = false
    let mut ordinal = 0
    if colon_idx != -1 {
      let ord_raw = slice_str(without_at, colon_idx + 1, without_at.length())
      let parsed_ord = parse_positive_int_digits(ord_raw, 9)
      if parsed_ord <= 0 {
        errors.push({
          line: line_number,
          text: raw_line,
          message: "Invalid instance ordinal \":" +
          ord_raw +
          "\" (expected positive integer)",
        })
        continue
      }
      let mut dup_ord = false
      for k = 0; k < seen_ordinals.length(); k = k + 1 {
        if seen_ordinals[k] == parsed_ord {
          dup_ord = true
          break
        }
      }
      if dup_ord {
        errors.push({
          line: line_number,
          text: raw_line,
          message: "Duplicate instance slot :" +
          parsed_ord.to_string() +
          " in declaration",
        })
        continue
      }
      seen_ordinals.push(parsed_ord)
      has_ordinal = true
      ordinal = parsed_ord
    }
    let tok = tokenize_attributes_mbt(attr_segment, line_number, raw_line)
    match tok.error {
      Some(err) => {
        errors.push(err)
        continue
      }
      None => ()
    }
    facts.push({
      agent: agent_raw,
      hasOrdinal: has_ordinal,
      ordinal,
      instanceId: None,
      machine: tok.machine,
      model: tok.model,
      effort: tok.effort,
      repo: tok.repo,
      pwd: tok.pwd,
      goal: tok.goal,
      parameters: tok.parameters,
      hasSourceLine: true,
      sourceLine: line_number,
    })
  }
  {
    facts: FixedArray::from_array(facts),
    errors: FixedArray::from_array(errors),
  }
}

///|
#export_name("collabParseSelfReconcile")
pub fn collab_parse_self_reconcile(
  text : String,
  scope : String,
  allowed_fields : FixedArray[String],
) -> MbtCollabSelfParseResult {
  let line = trim_js(text)
  let mut first_end = line.length()
  for i = 0; i < line.length(); i = i + 1 {
    if is_js_ws(line.code_unit_at(i).to_int()) {
      first_end = i
      break
    }
  }
  let first_word = slice_str(line, 0, first_end)
  if first_word != scope {
    return {
      isSelf: false,
      machine: None,
      model: None,
      effort: None,
      repo: None,
      pwd: None,
      goal: None,
      errors: [],
    }
  }
  let tok = tokenize_attributes_mbt(
    slice_str(line, scope.length(), line.length()),
    1,
    line,
  )
  let mut has_nl = false
  for i = 0; i < line.length(); i = i + 1 {
    let c = line.code_unit_at(i).to_int()
    if c == 0x0A || c == 0x0D {
      has_nl = true
      break
    }
  }
  let mut has_disallowed_key = false
  for i = 0; i < tok.attrKeys.length(); i = i + 1 {
    if !array_contains_str(allowed_fields, tok.attrKeys[i]) {
      has_disallowed_key = true
      break
    }
  }
  let invalid = has_nl ||
    tok.parameters.length() > 0 ||
    tok.attrKeys.length() == 0 ||
    has_disallowed_key
  let errors : FixedArray[MbtCollabParseError] = match tok.error {
    Some(e) => [e]
    None =>
      if invalid {
        let fields_joined : Array[String] = []
        for i = 0; i < allowed_fields.length(); i = i + 1 {
          fields_joined.push(allowed_fields[i])
        }
        [
          {
            line: 1,
            text: line,
            message: "Use one " +
            scope +
            " line with only " +
            join_strings(fields_joined, " or ") +
            " settings",
          },
        ]
      } else {
        []
      }
  }
  {
    isSelf: true,
    machine: tok.machine,
    model: tok.model,
    effort: tok.effort,
    repo: tok.repo,
    pwd: tok.pwd,
    goal: tok.goal,
    errors,
  }
}

///|
fn format_attr_value(value : String) -> String {
  let len = value.length()
  let mut needs_quote = false
  for i = 0; i < len; i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if c == 0x22 || c == 0x27 || is_js_ws(c) {
      needs_quote = true
      break
    }
  }
  if !needs_quote {
    return value
  }
  let buf = StringBuilder()
  buf.write_char('"')
  for i = 0; i < len; i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if c == 0x5C {
      buf.write_string("\\\\")
    } else if c == 0x22 {
      buf.write_string("\\\"")
    } else {
      buf.write_string(slice_str(value, i, i + 1))
    }
  }
  buf.write_char('"')
  buf.to_string()
}

///|
fn compare_fact_order(a : MbtCollabFact, b : MbtCollabFact) -> Int {
  if a.hasOrdinal && !b.hasOrdinal {
    return -1
  }
  if !a.hasOrdinal && b.hasOrdinal {
    return 1
  }
  if a.hasOrdinal && b.hasOrdinal && a.ordinal != b.ordinal {
    return if a.ordinal < b.ordinal { -1 } else { 1 }
  }
  let la = to_ascii_lower(a.agent)
  let lb = to_ascii_lower(b.agent)
  if la < lb {
    -1
  } else if la > lb {
    1
  } else if a.agent < b.agent {
    -1
  } else if a.agent > b.agent {
    1
  } else {
    0
  }
}

///|
fn format_one_fact(fact : MbtCollabFact) -> String {
  let head = if fact.hasOrdinal {
    "@" + fact.agent + ":" + fact.ordinal.to_string()
  } else {
    "@" + fact.agent
  }
  let parts : Array[String] = [head]
  let push_field = fn(name : String, opt : String?) {
    match opt {
      Some(v) => {
        let t = trim_js(v)
        if t.length() > 0 {
          parts.push(name + ":" + format_attr_value(t))
        }
      }
      None => ()
    }
  }
  push_field("machine", fact.machine)
  push_field("model", fact.model)
  push_field("effort", fact.effort)
  push_field("repo", fact.repo)
  push_field("pwd", fact.pwd)
  push_field("goal", fact.goal)
  for i = 0; i < fact.parameters.length(); i = i + 1 {
    let p = fact.parameters[i]
    let t = trim_js(p.value)
    if t.length() > 0 {
      let key = if p.key == "fast" { "fast" } else { "param." + p.key }
      parts.push(key + ":" + format_attr_value(t))
    }
  }
  join_strings(parts, "  ")
}

///|
#export_name("collabFormatDeclaration")
pub fn collab_format_declaration(facts : FixedArray[MbtCollabFact]) -> String {
  let n = facts.length()
  if n == 0 {
    return ""
  }
  let arr : Array[MbtCollabFact] = []
  for i = 0; i < n; i = i + 1 {
    arr.push(facts[i])
  }
  for i = 1; i < n; i = i + 1 {
    let key = arr[i]
    let mut j = i - 1
    while j >= 0 && compare_fact_order(arr[j], key) > 0 {
      arr[j + 1] = arr[j]
      j = j - 1
    }
    arr[j + 1] = key
  }
  let lines : Array[String] = []
  for i = 0; i < n; i = i + 1 {
    lines.push(format_one_fact(arr[i]))
  }
  join_strings(lines, "\n")
}

///|
#export_name("collabSpawnSignature")
pub fn collab_spawn_signature(fact : MbtCollabFact) -> String {
  let no_ord : MbtCollabFact = {
    agent: fact.agent,
    hasOrdinal: false,
    ordinal: 0,
    instanceId: None,
    machine: fact.machine,
    model: fact.model,
    effort: fact.effort,
    repo: fact.repo,
    pwd: fact.pwd,
    goal: fact.goal,
    parameters: fact.parameters,
    hasSourceLine: false,
    sourceLine: 0,
  }
  to_ascii_lower(format_one_fact(no_ord))
}

///| Match `^(?:collaborators|norn(?:\s+1)?\s+facts\s+collaborators)$` case-insensitive
#export_name("collabIsCollaboratorFenceInfo")
pub fn collab_is_collaborator_fence_info(info : String) -> Bool {
  let lower = to_ascii_lower(info)
  if lower == "collaborators" {
    return true
  }
  // tokenize whitespace-separated words; must have no leading/trailing ws
  let len = lower.length()
  if len == 0 || is_js_ws(lower.code_unit_at(0).to_int()) || is_js_ws(lower.code_unit_at(len - 1).to_int()) {
    return false
  }
  let words : Array[String] = []
  let mut i = 0
  while i < len {
    let start = i
    while i < len && !is_js_ws(lower.code_unit_at(i).to_int()) {
      i = i + 1
    }
    words.push(slice_str(lower, start, i))
    while i < len && is_js_ws(lower.code_unit_at(i).to_int()) {
      i = i + 1
    }
  }
  if words.length() == 3 {
    words[0] == "norn" && words[1] == "facts" && words[2] == "collaborators"
  } else if words.length() == 4 {
    words[0] == "norn" &&
    words[1] == "1" &&
    words[2] == "facts" &&
    words[3] == "collaborators"
  } else {
    false
  }
}

///| Match `^norn(?:\s|$)` case-insensitive
#export_name("collabIsNornFenceInfo")
pub fn collab_is_norn_fence_info(info : String) -> Bool {
  let lower = to_ascii_lower(info)
  if !str_starts_with(lower, "norn") {
    return false
  }
  lower.length() == 4 || is_js_ws(lower.code_unit_at(4).to_int())
}

///|
#export_name("collabStripFenceSpans")
pub fn collab_strip_fence_spans(
  lines : FixedArray[String],
  spans : FixedArray[MbtCollabFenceSpan],
) -> String {
  let kept : Array[String] = []
  for i = 0; i < lines.length(); i = i + 1 {
    let mut inside = false
    for s = 0; s < spans.length(); s = s + 1 {
      if i >= spans[s].startLine && i <= spans[s].endLine {
        inside = true
        break
      }
    }
    if !inside {
      kept.push(lines[i])
    }
  }
  join_strings(kept, "\n")
}

///|
#export_name("collabExtractFenceBlocks")
pub fn collab_extract_fence_blocks(
  lines : FixedArray[String],
  spans : FixedArray[MbtCollabFenceSpan],
) -> FixedArray[String] {
  FixedArray::makei(spans.length(), fn(s) {
    let span = spans[s]
    let chunk : Array[String] = []
    for i = span.startLine + 1; i < span.endLine && i < lines.length(); i = i + 1 {
      chunk.push(lines[i])
    }
    join_strings(chunk, "\n")
  })
}

///|
fn same_exact_opt(a : String?, b : String?) -> Bool {
  trim_js(opt_str_or_empty(a)) == trim_js(opt_str_or_empty(b))
}

///|
fn same_ci_opt(a : String?, b : String?) -> Bool {
  same_ci(opt_str_or_empty(a), opt_str_or_empty(b))
}

///|
fn nonempty_opt(s : String?) -> Bool {
  match s {
    Some(v) => v.length() > 0
    None => false
  }
}

///|
#export_name("collabSlotDeltaFields")
pub fn collab_slot_delta_fields(
  prev_agent : String,
  prev_machine : String?,
  prev_model : String?,
  prev_effort : String?,
  prev_repo : String?,
  prev_pwd : String?,
  prev_goal : String?,
  next_agent : String,
  next_machine : String?,
  next_model : String?,
  next_effort : String?,
  next_repo : String?,
  next_pwd : String?,
  next_goal : String?,
  prev_decl_model : String?,
  prev_decl_effort : String?,
) -> MbtCollabSlotDelta {
  let identity_changed = !same_ci(prev_agent, next_agent) ||
    (nonempty_opt(next_machine) && !same_ci_opt(prev_machine, next_machine)) ||
    (nonempty_opt(next_repo) && !same_exact_opt(prev_repo, next_repo)) ||
    (nonempty_opt(next_pwd) && !same_exact_opt(prev_pwd, next_pwd))
  let model_cleared = nonempty_opt(prev_decl_model) && !nonempty_opt(next_model)
  let effort_cleared = nonempty_opt(prev_decl_effort) && !nonempty_opt(next_effort)
  let model_changed = model_cleared ||
    (nonempty_opt(next_model) && !same_ci_opt(prev_model, next_model))
  let effort_changed = effort_cleared ||
    (nonempty_opt(next_effort) && !same_ci_opt(prev_effort, next_effort))
  let goal_changed = !same_exact_opt(prev_goal, next_goal)
  {
    identityChanged: identity_changed,
    configChanged: model_changed || effort_changed || goal_changed,
    modelChanged: model_changed,
    modelCleared: model_cleared,
    effortChanged: effort_changed,
    effortCleared: effort_cleared,
    goalChanged: goal_changed,
  }
}

///|
#export_name("collabBirthplaceDeltaFields")
pub fn collab_birthplace_delta_fields(
  summon_removed : Bool,
  inst_agent : String,
  inst_machine : String?,
  inst_model : String?,
  inst_effort : String?,
  inst_repo : String?,
  inst_pwd : String?,
  inst_goal : String?,
  prev_harness : String?,
  prev_machine : String?,
  prev_model : String?,
  prev_effort : String?,
  prev_repo : String?,
  prev_pwd : String?,
  prev_goal : String?,
  next_harness : String?,
  next_machine : String?,
  next_model : String?,
  next_effort : String?,
  next_repo : String?,
  next_pwd : String?,
  next_goal : String?,
) -> MbtBirthplaceDelta {
  if summon_removed {
    return {
      identityChanged: false,
      configChanged: false,
      modelChanged: false,
      modelCleared: false,
      effortChanged: false,
      effortCleared: false,
      goalChanged: false,
      goalCleared: false,
    }
  }
  let harness_changed = nonempty_opt(next_harness) &&
    !same_ci_opt(prev_harness, next_harness) &&
    !same_ci_opt(Some(inst_agent), next_harness)
  let machine_changed = nonempty_opt(next_machine) &&
    !same_ci_opt(prev_machine, next_machine) &&
    !same_ci_opt(inst_machine, next_machine)
  let repo_changed = nonempty_opt(next_repo) &&
    !same_exact_opt(prev_repo, next_repo) &&
    !same_exact_opt(inst_repo, next_repo)
  let pwd_changed = nonempty_opt(next_pwd) &&
    !same_exact_opt(prev_pwd, next_pwd) &&
    !same_exact_opt(inst_pwd, next_pwd)
  let model_cleared = nonempty_opt(prev_model) && !nonempty_opt(next_model)
  let effort_cleared = nonempty_opt(prev_effort) && !nonempty_opt(next_effort)
  let goal_cleared = nonempty_opt(prev_goal) && !nonempty_opt(next_goal)
  let model_changed = model_cleared ||
    (nonempty_opt(next_model) &&
      !same_ci_opt(prev_model, next_model) &&
      !same_ci_opt(inst_model, next_model))
  let effort_changed = effort_cleared ||
    (nonempty_opt(next_effort) &&
      !same_ci_opt(prev_effort, next_effort) &&
      !same_ci_opt(inst_effort, next_effort))
  let goal_changed = goal_cleared ||
    (nonempty_opt(next_goal) &&
      !same_exact_opt(prev_goal, next_goal) &&
      !same_exact_opt(inst_goal, next_goal))
  {
    identityChanged: harness_changed || machine_changed || repo_changed || pwd_changed,
    configChanged: model_changed || effort_changed || goal_changed,
    modelChanged: model_changed,
    modelCleared: model_cleared,
    effortChanged: effort_changed,
    effortCleared: effort_cleared,
    goalChanged: goal_changed,
    goalCleared: goal_cleared,
  }
}

///|
#export_name("collabParsePositiveOrdinal")
pub fn collab_parse_positive_ordinal(raw : String?) -> Int {
  match raw {
    Some(s) => parse_positive_int_digits(trim_js(s), 9)
    None => -1
  }
}

///| Strip trailing `:[1-9]\d*` from agent display name, fallback `"agent"`.
#export_name("collabNormalizeAgentName")
pub fn collab_normalize_agent_name(raw : String) -> String {
  let t = trim_js(raw)
  let len = t.length()
  if len == 0 {
    return "agent"
  }
  let mut colon = -1
  for i = len - 1; i >= 0; i = i - 1 {
    if t.code_unit_at(i).to_int() == 0x3A {
      colon = i
      break
    }
  }
  let cleaned = if colon >= 0 && colon + 1 < len {
    let tail = slice_str(t, colon + 1, len)
    if is_valid_ordinal_str(tail) {
      slice_str(t, 0, colon)
    } else {
      t
    }
  } else {
    t
  }
  if cleaned.length() == 0 { "agent" } else { cleaned }
}

///|
fn span_matches_agent(span : MbtUnboundSpanCandidate, agent_name : String?) -> Bool {
  match agent_name {
    None => true
    Some(name) =>
      if name.length() == 0 {
        true
      } else if nonempty_opt(span.harness) {
        same_ci_opt(span.harness, Some(name))
      } else if nonempty_opt(span.tagHarness) {
        same_ci_opt(span.tagHarness, Some(name))
      } else {
        span.isAuto || span.isCondition
      }
  }
}

///|
#export_name("collabLocateUnboundBirthplaceSpan")
pub fn collab_locate_unbound_birthplace_span(
  spans : FixedArray[MbtUnboundSpanCandidate],
  has_selection_index : Bool,
  selection_index : Int,
  agent_name : String?,
) -> Int {
  if has_selection_index && selection_index >= 0 && selection_index < spans.length() {
    if span_matches_agent(spans[selection_index], agent_name) {
      return selection_index
    }
  }
  match agent_name {
    None => if spans.length() == 1 { 0 } else { -1 }
    Some(name) =>
      if name.length() == 0 {
        if spans.length() == 1 { 0 } else { -1 }
      } else {
        let mut exact_count = 0
        let mut exact_idx = -1
        for i = 0; i < spans.length(); i = i + 1 {
          let s = spans[i]
          let matches = (nonempty_opt(s.harness) && same_ci_opt(s.harness, Some(name))) ||
            (nonempty_opt(s.tagHarness) && same_ci_opt(s.tagHarness, Some(name)))
          if matches {
            exact_count = exact_count + 1
            exact_idx = i
          }
        }
        if exact_count == 1 {
          return exact_idx
        }
        if spans.length() == 1 && span_matches_agent(spans[0], Some(name)) {
          return 0
        }
        -1
      }
  }
}

///|
#export_name("collabIsConditionSummonPrefixField")
pub fn collab_is_condition_summon_prefix_field(field : String) -> Bool {
  if field == "repo" ||
    field == "pwd" ||
    field == "machine" ||
    field == "model" ||
    field == "effort" ||
    field == "harness" ||
    field == "fast" ||
    field == "param" ||
    field == "goal" ||
    field == "reuse" {
    return true
  }
  if !str_starts_with(field, "param.") {
    return false
  }
  for i = 6; i < field.length(); i = i + 1 {
    let c = field.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
#export_name("collabIsLaunchFieldPrefixWord")
pub fn collab_is_launch_field_prefix_word(
  word : String,
  auto_launch_fields : FixedArray[String],
) -> Bool {
  let lower = to_ascii_lower(word)
  if str_starts_with(lower, "param.") ||
    str_starts_with("param", lower) ||
    str_starts_with("fast", lower) {
    return true
  }
  for i = 0; i < auto_launch_fields.length(); i = i + 1 {
    let key = auto_launch_fields[i]
    if key != "parameters" && str_starts_with(key, lower) {
      return true
    }
  }
  false
}

///|
fn is_ws_or_line_end(c : Int) -> Bool {
  c == 0x20 || c == 0x09 || c == 0x0A || c == 0x0D || c == 0x3000
}

///|
#export_name("collabScanIncompleteFieldTokenEnd")
pub fn collab_scan_incomplete_field_token_end(
  markdown : String,
  field_start : Int,
) -> Int {
  let len = markdown.length()
  if field_start < 0 || field_start >= len || !is_ascii_letter(markdown.code_unit_at(field_start).to_int()) {
    return -1
  }
  let mut i = field_start + 1
  while i < len && is_field_name_char(markdown.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i >= len || markdown.code_unit_at(i).to_int() != 0x3A {
    return -1
  }
  let field = to_ascii_lower(slice_str(markdown, field_start, i))
  if !collab_is_condition_summon_prefix_field(field) {
    return -1
  }
  let after_colon = i + 1
  if after_colon >= len || is_ws_or_line_end(markdown.code_unit_at(after_colon).to_int()) {
    return after_colon
  }
  if markdown.code_unit_at(after_colon).to_int() == 0x22 {
    let mut q = after_colon + 1
    while q < len {
      let ch = markdown.code_unit_at(q).to_int()
      if ch == 0x0A || ch == 0x0D {
        return q
      }
      if ch == 0x22 {
        if q + 1 < len && markdown.code_unit_at(q + 1).to_int() == 0x22 {
          q = q + 2
          continue
        }
        return -1
      }
      q = q + 1
    }
    return len
  }
  -1
}

///|
#export_name("collabScanImmediateIncompleteFieldLength")
pub fn collab_scan_immediate_incomplete_field_length(
  markdown : String,
  after_offset : Int,
) -> Int {
  let len = markdown.length()
  let mut i = after_offset
  while i < len && is_horizontal_space(markdown.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i == after_offset || i >= len {
    return 0
  }
  let end = collab_scan_incomplete_field_token_end(markdown, i)
  if end > i { end - after_offset } else { 0 }
}

///| Scan all `@field:` / `@field:"...` candidate spans (TS filters open boundary + operational start).
#export_name("collabScanIncompleteConditionCandidates")
pub fn collab_scan_incomplete_condition_candidates(
  markdown : String,
) -> FixedArray[MbtSpanOffset] {
  let len = markdown.length()
  let out : Array[MbtSpanOffset] = []
  let mut i = 0
  while i < len {
    let ch = markdown.code_unit_at(i).to_int()
    if ch == 0x40 || ch == 0xFF20 {
      let end = collab_scan_incomplete_field_token_end(markdown, i + 1)
      if end > i + 1 {
        out.push({ start: i, end })
        i = end
        continue
      }
    }
    i = i + 1
  }
  FixedArray::from_array(out)
}

///|
#export_name("collabScanTrailingErrorFields")
pub fn collab_scan_trailing_error_fields(
  markdown : String,
  after_offset : Int,
  auto_launch_fields : FixedArray[String],
) -> Int {
  let mut cursor = after_offset
  let len = markdown.length()
  while cursor < len {
    let mut i = cursor
    while i < len && is_horizontal_space(markdown.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i == cursor || i >= len {
      break
    }
    let mut key_end = i
    while key_end < len && is_field_name_char(markdown.code_unit_at(key_end).to_int()) {
      key_end = key_end + 1
    }
    if key_end == i || key_end >= len || markdown.code_unit_at(key_end).to_int() != 0x3A {
      break
    }
    let key = to_ascii_lower(slice_str(markdown, i, key_end))
    if !collab_is_launch_field_prefix_word(key, auto_launch_fields) {
      break
    }
    let mut val_end = key_end + 1
    if val_end < len && markdown.code_unit_at(val_end).to_int() == 0x22 {
      val_end = val_end + 1
      while val_end < len {
        let ch = markdown.code_unit_at(val_end).to_int()
        if ch == 0x0A || ch == 0x0D {
          break
        }
        if ch == 0x22 {
          if val_end + 1 < len && markdown.code_unit_at(val_end + 1).to_int() == 0x22 {
            val_end = val_end + 2
            continue
          }
          val_end = val_end + 1
          break
        }
        val_end = val_end + 1
      }
    } else {
      while val_end < len {
        let ch = markdown.code_unit_at(val_end).to_int()
        if is_horizontal_space(ch) || ch == 0x0A || ch == 0x0D {
          break
        }
        val_end = val_end + 1
      }
    }
    cursor = val_end
  }
  cursor
}

///| Match `^[ \t]+([A-Za-z][A-Za-z0-9_.-]*):(?:"[^"]*)?$`
fn trailing_partial_field_name(tail : String) -> String? {
  let len = tail.length()
  let mut i = 0
  while i < len && is_horizontal_space(tail.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i == 0 || i >= len || !is_ascii_letter(tail.code_unit_at(i).to_int()) {
    return None
  }
  let name_start = i
  i = i + 1
  while i < len && is_field_name_char(tail.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i >= len || tail.code_unit_at(i).to_int() != 0x3A {
    return None
  }
  let name = slice_str(tail, name_start, i)
  let after_colon = i + 1
  if after_colon == len {
    return Some(name)
  }
  if tail.code_unit_at(after_colon).to_int() != 0x22 {
    return None
  }
  for k = after_colon + 1; k < len; k = k + 1 {
    if tail.code_unit_at(k).to_int() == 0x22 {
      return None
    }
  }
  Some(name)
}

///|
#export_name("collabComputeTypedCommandEnd")
pub fn collab_compute_typed_command_end(
  markdown : String,
  end : Int,
  has_error : Bool,
  has_trailing_prefix_word : Bool,
  auto_launch_fields : FixedArray[String],
) -> Int {
  let base_end = if has_error {
    collab_scan_trailing_error_fields(markdown, end, auto_launch_fields)
  } else {
    end
  }
  let immediate_len = collab_scan_immediate_incomplete_field_length(markdown, base_end)
  if immediate_len > 0 {
    return base_end + immediate_len
  }
  let tail = trim_end_js(slice_str(markdown, base_end, markdown.length()))
  if tail.length() == 0 {
    return base_end
  }
  if has_trailing_prefix_word {
    return base_end + tail.length()
  }
  match trailing_partial_field_name(tail) {
    Some(field_name) =>
      if collab_is_launch_field_prefix_word(field_name, auto_launch_fields) {
        base_end + tail.length()
      } else {
        base_end
      }
    None => base_end
  }
}

///|
#export_name("collabLineStartOffsets")
pub fn collab_line_start_offsets(
  markdown : String,
  lines : FixedArray[String],
) -> FixedArray[Int] {
  let n = lines.length()
  let offsets = FixedArray::make(n, 0)
  let mlen = markdown.length()
  let mut offset = 0
  for i = 0; i < n; i = i + 1 {
    offsets[i] = offset
    offset = offset + lines[i].length()
    if offset < mlen && markdown.code_unit_at(offset).to_int() == 0x0D {
      offset = offset + 1
    }
    if offset < mlen && markdown.code_unit_at(offset).to_int() == 0x0A {
      offset = offset + 1
    }
  }
  offsets
}

///|
#export_name("collabSortCommandsByStart")
pub fn collab_sort_commands_by_start(
  commands : FixedArray[MbtWrittenCommand],
) -> FixedArray[MbtWrittenCommand] {
  let n = commands.length()
  let arr : Array[MbtWrittenCommand] = []
  for i = 0; i < n; i = i + 1 {
    arr.push(commands[i])
  }
  for i = 1; i < n; i = i + 1 {
    let key = arr[i]
    let mut j = i - 1
    while j >= 0 && arr[j].start > key.start {
      arr[j + 1] = arr[j]
      j = j - 1
    }
    arr[j + 1] = key
  }
  FixedArray::from_array(arr)
}

///|
#export_name("collabPendingBlockCommands")
pub fn collab_pending_block_commands(
  landed : FixedArray[MbtWrittenCommand],
  current : FixedArray[MbtWrittenCommand],
) -> FixedArray[MbtWrittenCommand] {
  if current.length() == 0 {
    return []
  }
  let counts : Map[String, Int] = Map([])
  for i = 0; i < landed.length(); i = i + 1 {
    let k = landed[i].key
    let prev = match counts.get(k) {
      Some(c) => c
      None => 0
    }
    counts.set(k, prev + 1)
  }
  let out : Array[MbtWrittenCommand] = []
  for i = 0; i < current.length(); i = i + 1 {
    let cmd = current[i]
    let rem = match counts.get(cmd.key) {
      Some(c) => c
      None => 0
    }
    if rem == 0 {
      out.push(cmd)
    } else {
      counts.set(cmd.key, rem - 1)
    }
  }
  FixedArray::from_array(out)
}

///| O(n) command diff & non-shortcut prose projection.
#export_name("collabDiffBlockCommandsCore")
pub fn collab_diff_block_commands_core(
  landed_markdown : String,
  current_markdown : String,
  landed : FixedArray[MbtWrittenCommand],
  current : FixedArray[MbtWrittenCommand],
) -> MbtBlockCommandDiffCore {
  let unmatched_current : Map[String, Int] = Map([])
  for i = 0; i < current.length(); i = i + 1 {
    let k = current[i].key
    let prev = match unmatched_current.get(k) {
      Some(c) => c
      None => 0
    }
    unmatched_current.set(k, prev + 1)
  }
  let replaced : Array[MbtWrittenCommand] = []
  for i = 0; i < landed.length(); i = i + 1 {
    let cmd = landed[i]
    let rem = match unmatched_current.get(cmd.key) {
      Some(c) => c
      None => 0
    }
    if rem > 0 {
      unmatched_current.set(cmd.key, rem - 1)
    } else {
      replaced.push(cmd)
    }
  }
  let pending = collab_pending_block_commands(landed, current)
  let used_replaced = FixedArray::make(replaced.length(), false)
  let out = StringBuilder()
  let mut out_len = 0
  let mut last1 = -1
  let mut last2 = -1
  let append_chunk = fn(chunk : String) {
    let clen = chunk.length()
    if clen == 0 {
      return
    }
    out.write_string(chunk)
    if clen >= 2 {
      last2 = chunk.code_unit_at(clen - 2).to_int()
      last1 = chunk.code_unit_at(clen - 1).to_int()
    } else {
      last2 = last1
      last1 = chunk.code_unit_at(0).to_int()
    }
    out_len = out_len + clen
  }

  let cur_len = current_markdown.length()
  let mut cursor = 0
  for i = 0; i < pending.length(); i = i + 1 {
    let cmd = pending[i]
    if cmd.start < cursor {
      continue
    }
    let mut pair_idx = -1
    for r = 0; r < replaced.length(); r = r + 1 {
      if !used_replaced[r] && replaced[r].kind == cmd.kind {
        pair_idx = r
        used_replaced[r] = true
        break
      }
    }
    append_chunk(slice_str(current_markdown, cursor, cmd.start))
    cursor = cmd.end
    if pair_idx >= 0 {
      let pair = replaced[pair_idx]
      append_chunk(slice_str(landed_markdown, pair.start, pair.end))
      continue
    }
    let before = if cmd.start == 0 {
      0x0A
    } else {
      current_markdown.code_unit_at(cmd.start - 1).to_int()
    }
    if is_js_ws(before) &&
      cursor < cur_len &&
      is_horizontal_space(current_markdown.code_unit_at(cursor).to_int()) {
      cursor = cursor + 1
    }
    if out_len == 0 || (last2 == 0x0A && last1 == 0x0A) {
      while cursor < cur_len && current_markdown.code_unit_at(cursor).to_int() == 0x0A {
        cursor = cursor + 1
      }
    } else if last1 == 0x0A &&
      cursor < cur_len &&
      current_markdown.code_unit_at(cursor).to_int() == 0x0A {
      cursor = cursor + 1
    }
  }

  let deleted : Array[MbtWrittenCommand] = []
  for r = 0; r < replaced.length(); r = r + 1 {
    if !used_replaced[r] {
      deleted.push(replaced[r])
    }
  }
  let has_deleted = deleted.length() > 0
  let has_pending = pending.length() > 0
  let projected_raw = if has_deleted || !has_pending {
    ""
  } else {
    append_chunk(slice_str(current_markdown, cursor, cur_len))
    out.to_string()
  }
  let ends_with_ws = cur_len > 0 && is_js_ws(current_markdown.code_unit_at(cur_len - 1).to_int())
  {
    pending,
    deleted: FixedArray::from_array(deleted),
    hasPending: has_pending,
    hasDeleted: has_deleted,
    projectedRaw: projected_raw,
    needsTrimEnd: !has_deleted && has_pending && !ends_with_ws,
    needsIncompleteCheck: !has_deleted && has_pending,
  }
}

///|
#export_name("collabResolveBlockFlushDecision")
pub fn collab_resolve_block_flush_decision(
  reason : String,
  current_markdown : String,
  has_incomplete : Bool,
  has_draft_changes : Bool,
  has_non_shortcut_body : Bool,
  non_shortcut_body : String,
) -> MbtBlockFlushDecision {
  if reason == "shortcut" {
    if has_incomplete {
      return {
        action: "reject_incomplete",
        useCurrentBody: false,
        holdsCommands: false,
        allowAutoSummon: false,
      }
    }
    return {
      action: "commit",
      useCurrentBody: true,
      holdsCommands: false,
      allowAutoSummon: true,
    }
  }
  if !has_non_shortcut_body {
    return {
      action: "hold",
      useCurrentBody: false,
      holdsCommands: false,
      allowAutoSummon: false,
    }
  }
  let holds_commands = non_shortcut_body != current_markdown
  if holds_commands && trim_js(non_shortcut_body).length() == 0 {
    return {
      action: "hold",
      useCurrentBody: false,
      holdsCommands: false,
      allowAutoSummon: false,
    }
  }
  {
    action: "commit",
    useCurrentBody: false,
    holdsCommands: holds_commands,
    allowAutoSummon: !holds_commands && !has_draft_changes,
  }
}

///|
#export_name("collabCommandsSignatureEqual")
pub fn collab_commands_signature_equal(
  prev_keys : FixedArray[String],
  next_keys : FixedArray[String],
) -> Bool {
  if prev_keys.length() != next_keys.length() {
    return false
  }
  if prev_keys.length() == 0 {
    return true
  }
  let a : Array[String] = []
  let b : Array[String] = []
  for i = 0; i < prev_keys.length(); i = i + 1 {
    a.push(prev_keys[i])
    b.push(next_keys[i])
  }
  sort_strings_inplace(a)
  sort_strings_inplace(b)
  for i = 0; i < a.length(); i = i + 1 {
    if a[i] != b[i] {
      return false
    }
  }
  true
}
