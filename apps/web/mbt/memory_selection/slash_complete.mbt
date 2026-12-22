///| Slash-first command completion parser, filter, deduplicator, and text rewriter.

///|
pub(all) struct MbtActiveSlashCommand {
  start : Int
  end : Int
  tokenEnd : Int
  stage : String
  hasToken : Bool
  token : String
  query : String
}

///|
pub(all) struct MbtSlashTargetSortKey {
  instanceId : String
  isLocal : Bool
  statusRank : Int
  mention : String
}

///|
pub(all) struct MbtRawSlashOption {
  token : String
  label : String
  description : String?
  action : String?
  targetIndex : Int
}

///|
pub(all) struct MbtBuiltSlashCommand {
  id : String
  token : String
  label : String
  description : String?
  action : String?
  targetIndices : FixedArray[Int]
}

///|
pub(all) struct MbtSlashFilterCommandInput {
  id : String
  label : String
  description : String?
}

///|
pub(all) struct MbtSlashFilterTargetInput {
  mention : String
  label : String
  isLocal : Bool
}

///|
pub(all) struct MbtSlashCompletionEdit {
  value : String
  cursor : Int
}

///|
#export_name("scNormalizeSlashToken")
pub fn sc_normalize_slash_token(token : String) -> String {
  let trimmed = trim_ws(token)
  let len = trimmed.length()
  let mut i = 0
  while i < len && trimmed.code_unit_at(i).to_int() == 47 {
    i = i + 1
  }
  to_ascii_lower(trimmed.unsafe_substring(start=i, end=len))
}

///|
fn sc_is_retired_imperative_token(id : String) -> Bool {
  id == "model" ||
  id == "effort" ||
  id == "reasoning" ||
  id == "goal" ||
  id == "stop" ||
  id == "kill" ||
  id == "interrupt" ||
  id == "reborn"
}

///|
fn sc_is_inside_open_code_fence(prefix : String) -> Bool {
  let lines = split_lines_lf(prefix)
  let mut open_char = 0
  let mut open_len = 0
  for idx = 0; idx < lines.length(); idx = idx + 1 {
    let line = lines[idx]
    let len = line.length()
    let mut i = 0
    while i < len && i < 3 {
      let c = line.code_unit_at(i).to_int()
      if c == 32 || c == 9 {
        i = i + 1
      } else {
        break
      }
    }
    if i >= len {
      continue
    }
    let ch = line.code_unit_at(i).to_int()
    if ch != 96 && ch != 126 {
      continue
    }
    let mut run = 0
    while i + run < len && line.code_unit_at(i + run).to_int() == ch {
      run = run + 1
    }
    if run < 3 {
      continue
    }
    if open_char == 0 {
      open_char = ch
      open_len = run
    } else if ch == open_char && run >= open_len {
      let mut only_ws = true
      for j = i + run; j < len; j = j + 1 {
        let c = line.code_unit_at(j).to_int()
        if c != 32 && c != 9 {
          only_ws = false
          break
        }
      }
      if only_ws {
        open_char = 0
        open_len = 0
      }
    }
  }
  open_char != 0
}

///|
fn sc_expression_end(draft : String, cursor : Int) -> Int {
  let len = draft.length()
  let mut end = if cursor < 0 { 0 } else { cursor }
  while end < len {
    let cu = draft.code_unit_at(end).to_int()
    if is_js_ws_cu(cu) || cu == 93 || cu == 125 || cu == 41 {
      break
    }
    end = end + 1
  }
  end
}

///|
#export_name("scFindActiveSlashCommand")
pub fn sc_find_active_slash_command(
  draft : String,
  cursor : Int,
) -> MbtActiveSlashCommand? {
  let clamped = if cursor < 0 {
    0
  } else if cursor > draft.length() {
    draft.length()
  } else {
    cursor
  }
  let before_cursor = draft.unsafe_substring(start=0, end=clamped)
  let last_nl = str_last_index_of_cu(before_cursor, 10, clamped - 1)
  let line_start = last_nl + 1
  if line_start > 0 &&
    sc_is_inside_open_code_fence(
      before_cursor.unsafe_substring(start=0, end=line_start - 1),
    ) {
    return None
  }
  let current_line = before_cursor.unsafe_substring(start=line_start, end=clamped)
  let line_len = current_line.length()
  let mut local_slash = 0
  while local_slash < line_len &&
    is_js_ws_cu(current_line.code_unit_at(local_slash).to_int()) {
    local_slash = local_slash + 1
  }
  if local_slash >= line_len ||
    current_line.code_unit_at(local_slash).to_int() != 47 {
    return None
  }
  let slash_index = line_start + local_slash
  let after_slash = local_slash + 1

  // Try target stage: /^\s*\/(\S+)\s+@(\S*)$/
  let mut cmd_end = after_slash
  while cmd_end < line_len &&
    !is_js_ws_cu(current_line.code_unit_at(cmd_end).to_int()) {
    cmd_end = cmd_end + 1
  }
  if cmd_end > after_slash && cmd_end < line_len {
    let mut ws_end = cmd_end
    while ws_end < line_len &&
      is_js_ws_cu(current_line.code_unit_at(ws_end).to_int()) {
      ws_end = ws_end + 1
    }
    if ws_end > cmd_end &&
      ws_end < line_len &&
      current_line.code_unit_at(ws_end).to_int() == 64 {
      let mut q_end = ws_end + 1
      let mut ok = true
      while q_end < line_len {
        if is_js_ws_cu(current_line.code_unit_at(q_end).to_int()) {
          ok = false
          break
        }
        q_end = q_end + 1
      }
      if ok {
        let cmd_raw = current_line.unsafe_substring(
          start=after_slash,
          end=cmd_end,
        )
        let query = current_line.unsafe_substring(
          start=ws_end + 1,
          end=line_len,
        )
        return Some({
          start: slash_index,
          end: clamped,
          tokenEnd: sc_expression_end(draft, clamped),
          stage: "target",
          hasToken: true,
          token: "/" + sc_normalize_slash_token(cmd_raw),
          query,
        })
      }
    }
  }

  // Try command stage: /^\s*\/([^\s@]*)$/
  for i = after_slash; i < line_len; i = i + 1 {
    let cu = current_line.code_unit_at(i).to_int()
    if is_js_ws_cu(cu) || cu == 64 {
      return None
    }
  }
  let query = current_line.unsafe_substring(start=after_slash, end=line_len)
  Some({
    start: slash_index,
    end: clamped,
    tokenEnd: sc_expression_end(draft, clamped),
    stage: "command",
    hasToken: false,
    token: "",
    query,
  })
}

///|
fn sc_cmp_ci_then_lex(a : String, b : String) -> Int {
  let c = cmp_ascii_lex(to_ascii_lower(a), to_ascii_lower(b))
  if c != 0 {
    c
  } else {
    cmp_ascii_lex(a, b)
  }
}

///|
#export_name("scBuildSlashCommands")
pub fn sc_build_slash_commands(
  targets : FixedArray[MbtSlashTargetSortKey],
  options : FixedArray[MbtRawSlashOption],
) -> FixedArray[MbtBuiltSlashCommand] {
  let ids : Array[String] = []
  let labels : Map[String, String] = Map([])
  let descs : Map[String, String?] = Map([])
  let actions : Map[String, String?] = Map([])
  let target_lists : Map[String, Array[Int]] = Map([])

  for i = 0; i < options.length(); i = i + 1 {
    let opt = options[i]
    let id = sc_normalize_slash_token(opt.token)
    if id.length() == 0 || sc_is_retired_imperative_token(id) {
      continue
    }
    let tidx = opt.targetIndex
    if tidx < 0 || tidx >= targets.length() {
      continue
    }
    match target_lists.get(id) {
      None => {
        ids.push(id)
        let lbl = if opt.label.length() > 0 { opt.label } else { "/" + id }
        labels.set(id, lbl)
        descs.set(id, opt.description)
        actions.set(id, opt.action)
        target_lists.set(id, [tidx])
      }
      Some(existing) => {
        let inst_id = targets[tidx].instanceId
        let mut found = false
        for j = 0; j < existing.length(); j = j + 1 {
          if targets[existing[j]].instanceId == inst_id {
            found = true
            break
          }
        }
        if !found {
          existing.push(tidx)
        }
      }
    }
  }

  ids.sort_by(fn(a, b) { sc_cmp_ci_then_lex("/" + a, "/" + b) })

  FixedArray::makei(ids.length(), fn(i) {
    let id = ids[i]
    let list = target_lists.get(id).unwrap()
    list.sort_by(fn(li, ri) {
      let left = targets[li]
      let right = targets[ri]
      if left.isLocal != right.isLocal {
        return if left.isLocal { -1 } else { 1 }
      }
      let status_order = left.statusRank - right.statusRank
      if status_order != 0 {
        return status_order
      }
      sc_cmp_ci_then_lex(left.mention, right.mention)
    })
    {
      id,
      token: "/" + id,
      label: labels.get(id).unwrap(),
      description: descs.get(id).unwrap(),
      action: actions.get(id).unwrap(),
      targetIndices: FixedArray::from_array(list),
    }
  })
}

///|
#export_name("scFilterSlashCommandIndices")
pub fn sc_filter_slash_command_indices(
  commands : FixedArray[MbtSlashFilterCommandInput],
  query : String,
) -> FixedArray[Int] {
  let normalized = to_ascii_lower(trim_ws(query))
  let out : Array[Int] = []
  if normalized.length() == 0 {
    for i = 0; i < commands.length(); i = i + 1 {
      out.push(i)
    }
    return FixedArray::from_array(out)
  }
  for i = 0; i < commands.length(); i = i + 1 {
    let cmd = commands[i]
    let matches_desc = match cmd.description {
      Some(d) => str_contains_ci(d, normalized)
      None => false
    }
    if str_contains(cmd.id, normalized) ||
      str_contains_ci(cmd.label, normalized) ||
      matches_desc {
      out.push(i)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("scFilterSlashTargetIndices")
pub fn sc_filter_slash_target_indices(
  targets : FixedArray[MbtSlashFilterTargetInput],
  query : String,
) -> FixedArray[Int] {
  let trimmed = trim_ws(query)
  let stripped = if trimmed.length() > 0 && trimmed.code_unit_at(0).to_int() == 64 {
    trimmed.unsafe_substring(start=1, end=trimmed.length())
  } else {
    trimmed
  }
  let normalized = to_ascii_lower(stripped)
  let out : Array[Int] = []
  if normalized.length() == 0 {
    for i = 0; i < targets.length(); i = i + 1 {
      out.push(i)
    }
    return FixedArray::from_array(out)
  }
  for i = 0; i < targets.length(); i = i + 1 {
    let target = targets[i]
    if str_contains_ci(target.mention, normalized) ||
      str_contains_ci(target.label, normalized) ||
      (target.isLocal && str_contains("this machine local", normalized)) {
      out.push(i)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("scCompleteSlashCommandToken")
pub fn sc_complete_slash_command_token(
  draft : String,
  cursor : Int,
  token : String,
) -> MbtSlashCompletionEdit {
  match sc_find_active_slash_command(draft, cursor) {
    None => { value: draft, cursor }
    Some(active) => {
      let insert = "/" + sc_normalize_slash_token(token) + " @"
      let value = draft.unsafe_substring(start=0, end=active.start) +
        insert +
        draft.unsafe_substring(start=active.tokenEnd, end=draft.length())
      { value, cursor: active.start + insert.length() }
    }
  }
}

///|
#export_name("scCompleteSlashCommandTarget")
pub fn sc_complete_slash_command_target(
  draft : String,
  cursor : Int,
  token : String,
  mention : String,
) -> MbtSlashCompletionEdit {
  match sc_find_active_slash_command(draft, cursor) {
    None => { value: draft, cursor }
    Some(active) => {
      let suffix = draft.unsafe_substring(
        start=active.tokenEnd,
        end=draft.length(),
      )
      let trailing_space = if suffix.length() > 0 &&
        is_js_ws_cu(suffix.code_unit_at(0).to_int()) {
        ""
      } else {
        " "
      }
      let insert = "@" +
        mention +
        " /" +
        sc_normalize_slash_token(token) +
        trailing_space
      let value = draft.unsafe_substring(start=0, end=active.start) +
        insert +
        suffix
      { value, cursor: active.start + insert.length() }
    }
  }
}
