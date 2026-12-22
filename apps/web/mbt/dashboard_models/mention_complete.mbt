///| Mention completion query parsing, candidate filtering/grouping/sorting,
/// app-mention scanning, local daemon matching, instance command/effort
/// resolution, and draft insertion for `@xmatrix/web`.

///|
pub(all) struct MbtMentionDaemonInput {
  status : String
  machineId : String
  hostId : String
  hostName : String
  metaMachineId : String
  metaHostId : String
  metaHostName : String
}

///|
pub(all) struct MbtMentionLocalContext {
  machineId : String?
  hostId : String?
  hostName : String?
}

///|
pub(all) struct MbtActiveMention {
  start : Int
  end : Int
  tokenEnd : Int
  query : String
}

///|
pub(all) struct MbtCompleteMentionResult {
  value : String
  cursor : Int
  hasMentionStart : Bool
  mentionStart : Int
}

///|
pub(all) struct MbtFilterCandidateInput {
  name : String
  email : String
  mention : String
  action : String
  kind : String
  description : String
  isLocal : Bool
}

///|
pub(all) struct MbtGroupCandidateInput {
  kind : String
  isInstance : Bool
}

///|
pub(all) struct MbtMentionSectionPlan {
  kind : String
  label : String
  indices : FixedArray[Int]
  startIndex : Int
  totalCount : Int
  hiddenCount : Int
  expanded : Bool
}

///|
pub(all) struct MbtAppConnectorActionInput {
  id : String
  label : String
}

///|
pub(all) struct MbtAppConnectorInput {
  id : String
  name : String
  status : String
  actions : FixedArray[MbtAppConnectorActionInput]
}

///|
pub(all) struct MbtParsedAppMention {
  token : String
  appId : String
  appName : String
  status : String
  actionId : String?
  actionLabel : String?
}

///|
pub(all) struct MbtRawInstanceCommand {
  token : String
  label : String
  description : String?
  mode : String?
  argumentSource : String?
  hasFreeform : Bool
  freeform : Bool
}

///|
pub(all) struct MbtAdvertisedCommand {
  token : String
  label : String
  description : String?
  mode : String?
  argumentSource : String?
  hasFreeform : Bool
  freeform : Bool
}

///|
pub(all) struct MbtSchemaCommandNode {
  id : String
  token : String
  label : String
  description : String?
  action : String?
}

///|
pub(all) struct MbtInstanceCommandOption {
  id : String
  token : String
  label : String
  description : String?
  action : String?
  schemaNodeId : String
}

///|
pub(all) struct MbtEffortEntryInput {
  reasoningEffort : String
  description : String?
}

///|
pub(all) struct MbtModelEffortSource {
  supportedEfforts : FixedArray[MbtEffortEntryInput]
  defaultReasoningEffort : String
}

///|
pub(all) struct MbtEffortOption {
  effort : String
  description : String?
}

///|
pub(all) struct MbtTargetSortItem {
  index : Int
  kind : String
  isLocal : Bool
  statusRank : Int
  name : String
}

///|
pub(all) struct MbtMentionQueryParse {
  stage : String
  targetToken : String
  tail : String
  actionToken : String
  argumentTail : String
  hasActionSeparator : Bool
  ordinal : String
}

///|
pub(all) struct MbtAppArgSchemaStep {
  id : String
  label : String
  source : String
  trailingDelimiter : String
  hasNext : Bool
}

///|
pub(all) struct MbtAppArgResolveResult {
  kind : String
  schemaIndex : Int
  argumentTail : String
  parent : String?
  prefix : String
}

///|
fn is_js_whitespace_cu(c : UInt16) -> Bool {
  c == 9 ||
  c == 10 ||
  c == 11 ||
  c == 12 ||
  c == 13 ||
  c == 32 ||
  c == 0x00A0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF
}

///|
fn is_horizontal_space_cu(c : UInt16) -> Bool {
  c == 9 ||
  c == 32 ||
  c == 0x00A0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000
}

///|
fn is_mention_terminator_cu(c : UInt16) -> Bool {
  is_js_whitespace_cu(c) ||
  c == 93 || // ]
  c == 125 || // }
  c == 41 || // )
  c == 42 || // *
  c == 0xFF0C || // ，
  c == 0x3002 || // 。
  c == 0xFF01 || // ！
  c == 0xFF1F || // ？
  c == 0xFF1B || // ；
  c == 0x3001 || // 、
  c == 0xFF09 || // ）
  c == 0x3011 || // 】
  c == 0x300B || // 》
  c == 0x300D || // 」
  c == 0x300F // 』
}

///|
fn is_mention_grammar_open_before_cu(c : UInt16) -> Bool {
  is_js_whitespace_cu(c) ||
  c == 40 || // (
  c == 91 || // [
  c == 123 || // {
  c == 42 || // *
  c == 0xFF08 || // （
  c == 0x3010 || // 【
  c == 0x300A || // 《
  c == 0x300C || // 「
  c == 0x300E // 『
}

///|
fn is_ascii_alnum_cu(c : UInt16) -> Bool {
  (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)
}

///|
fn is_mention_ident_cu(c : UInt16) -> Bool {
  is_ascii_alnum_cu(c) || c == 46 || c == 95 || c == 45
}

///|
fn str_contains(haystack : String, needle : String) -> Bool {
  let nlen = needle.length()
  if nlen == 0 {
    return true
  }
  let hlen = haystack.length()
  if nlen > hlen {
    return false
  }
  let limit = hlen - nlen
  for i in 0..<=limit {
    let mut matched = true
    for j in 0..<nlen {
      if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return true
    }
  }
  false
}

///|
fn str_index_of(haystack : String, needle : String, from : Int) -> Int {
  let nlen = needle.length()
  let hlen = haystack.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= hlen { start } else { hlen }
  }
  if start + nlen > hlen {
    return -1
  }
  let limit = hlen - nlen
  for i in start..<=limit {
    let mut matched = true
    for j in 0..<nlen {
      if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return i
    }
  }
  -1
}

///|
fn lex_compare(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let min_len = if alen < blen { alen } else { blen }
  for i in 0..<min_len {
    let ca = a.code_unit_at(i)
    let cb = b.code_unit_at(i)
    if ca != cb {
      return if ca < cb { -1 } else { 1 }
    }
  }
  if alen < blen {
    -1
  } else if alen > blen {
    1
  } else {
    0
  }
}

///|
fn locale_compare_like(a : String, b : String) -> Int {
  let la = to_lower_ascii(a)
  let lb = to_lower_ascii(b)
  let c = lex_compare(la, lb)
  if c != 0 {
    c
  } else {
    lex_compare(a, b)
  }
}

///|
#export_name("mcMentionToken")
pub fn mc_mention_token(value : String) -> String {
  let t = trim_str(value)
  let start = if t.length() > 0 && t.code_unit_at(0) == 64 { 1 } else { 0 }
  let len = t.length()
  let buf = StringBuilder()
  let mut in_ws = false
  for i in start..<len {
    let c = t.code_unit_at(i)
    if is_js_whitespace_cu(c) {
      if !in_ws {
        buf.write_char('-')
        in_ws = true
      }
    } else {
      in_ws = false
      let lower_c = if c >= 65 && c <= 90 { c.to_int() + 32 } else { c.to_int() }
      buf.write_char(Int::unsafe_to_char(lower_c))
    }
  }
  buf.to_string()
}

///|
#export_name("mcIsComposableAgentMentionName")
pub fn mc_is_composable_agent_mention_name(value : String) -> Bool {
  let len = value.length()
  if len < 1 || len > 124 {
    return false
  }
  if !is_ascii_alnum_cu(value.code_unit_at(0)) {
    return false
  }
  for i in 1..<len {
    if !is_mention_ident_cu(value.code_unit_at(i)) {
      return false
    }
  }
  true
}

///|
#export_name("mcConnectorCompletionErrorMessage")
pub fn mc_connector_completion_error_message(message : String) -> String {
  match message {
    "App connection not found" =>
      "Connect GitHub to this space before loading repositories."
    "App connection is not configured" =>
      "GitHub needs attention in Apps before repositories can be loaded."
    "Channel not found" =>
      "This channel is not available for GitHub completion."
    "github_app_not_configured" | "github_installation_missing" =>
      "The GitHub App connection is incomplete. Reconnect it in Apps."
    _ =>
      if str_starts_with(message, "github_api_") {
        "GitHub did not return the installation repositories. Check GitHub access and retry."
      } else {
        "Could not load GitHub completion options. Retry or check the connector configuration."
      }
  }
}

///|
#export_name("mcConnectorCompletionRecovery")
pub fn mc_connector_completion_recovery(message : String) -> String? {
  match message {
    "App connection not found"
    | "App connection is not configured"
    | "github_app_not_configured"
    | "github_installation_missing" => Some("configure")
    "Channel not found" => None
    _ => Some("retry")
  }
}

///|
#export_name("mcLocalMentionContextFromDaemon")
pub fn mc_local_mention_context_from_daemon(
  daemons : FixedArray[MbtMentionDaemonInput],
  has_desktop : Bool,
  desktop_machine_id : String,
  desktop_host_id : String,
  desktop_host_name : String,
) -> MbtMentionLocalContext? {
  if !has_desktop {
    return None
  }
  let desktop_key = trim_str(desktop_machine_id)
  if desktop_key.length() == 0 {
    return None
  }
  let mut found : MbtMentionDaemonInput? = None
  for d in daemons {
    if d.status == "online" && trim_str(d.machineId) == desktop_key {
      found = Some(d)
      break
    }
  }
  if found is None {
    for d in daemons {
      if trim_str(d.machineId) == desktop_key {
        found = Some(d)
        break
      }
    }
  }
  let daemon = match found {
    Some(d) => d
    None => return None
  }
  let m_id = first_non_empty([
    desktop_key,
    daemon.machineId,
    daemon.metaMachineId,
  ])
  let h_id = first_non_empty([
    daemon.hostId,
    daemon.metaHostId,
    desktop_host_id,
  ])
  let h_name = first_non_empty([
    daemon.hostName,
    daemon.metaHostName,
    desktop_host_name,
  ])
  Some({
    machineId: if m_id.length() > 0 { Some(m_id) } else { None },
    hostId: if h_id.length() > 0 { Some(h_id) } else { None },
    hostName: if h_name.length() > 0 { Some(h_name) } else { None },
  })
}

///|
#export_name("mcLastMentionAtIndex")
pub fn mc_last_mention_at_index(draft : String, cursor : Int) -> Int {
  if cursor < 0 {
    return -1
  }
  let limit = if cursor < draft.length() { cursor } else { draft.length() }
  let mut i = limit - 1
  while i >= 0 {
    let c = draft.code_unit_at(i)
    if c == 64 || c == 0xFF20 {
      return i
    }
    i -= 1
  }
  -1
}

///|
fn is_agent_command_query(query : String) -> Bool {
  let len = query.length()
  let mut i = 0
  while i < len && !is_js_whitespace_cu(query.code_unit_at(i)) {
    i += 1
  }
  if i == 0 || i >= len {
    return false
  }
  let hws_start = i
  while i < len && is_horizontal_space_cu(query.code_unit_at(i)) {
    i += 1
  }
  if i == hws_start || i >= len || query.code_unit_at(i) != 47 {
    return false
  }
  for j in (i + 1)..<len {
    let c = query.code_unit_at(j)
    if c == 10 || c == 13 {
      return false
    }
  }
  true
}

///|
#export_name("mcBuildActiveMention")
pub fn mc_build_active_mention(
  draft : String,
  cursor : Int,
  at : Int,
) -> MbtActiveMention? {
  if at < 0 || cursor < 0 {
    return None
  }
  let len = draft.length()
  let clamped_cursor = if cursor < len { cursor } else { len }
  if at + 1 > clamped_cursor {
    return None
  }
  let query = draft.unsafe_substring(start=at + 1, end=clamped_cursor)
  let qlen = query.length()
  let mut has_ws = false
  for i in 0..<qlen {
    let c = query.code_unit_at(i)
    if c == 42 {
      return None
    }
    if is_js_whitespace_cu(c) {
      has_ws = true
    }
  }
  if has_ws && !is_agent_command_query(query) {
    return None
  }
  let mut token_end = clamped_cursor
  while token_end < len &&
    !is_mention_terminator_cu(draft.code_unit_at(token_end)) {
    token_end += 1
  }
  Some({ start: at, end: cursor, tokenEnd: token_end, query })
}

///|
#export_name("mcCompleteMention")
pub fn mc_complete_mention(
  draft : String,
  start : Int,
  token_end : Int,
  mention_text : String,
  separator : String,
) -> MbtCompleteMentionResult {
  let len = draft.length()
  let safe_start = if start < 0 {
    0
  } else if start > len {
    len
  } else {
    start
  }
  let safe_end = if token_end < safe_start {
    safe_start
  } else if token_end > len {
    len
  } else {
    token_end
  }
  let prefix = draft.unsafe_substring(start=0, end=safe_start)
  let suffix = draft.unsafe_substring(start=safe_end, end=len)
  let needs_leading = safe_start > 0 &&
    !is_mention_grammar_open_before_cu(draft.code_unit_at(safe_start - 1))
  let leading = if needs_leading { " " } else { "" }
  let has_hws = separator == " " &&
    suffix.length() > 0 &&
    is_horizontal_space_cu(suffix.code_unit_at(0))
  let trail = if has_hws { "" } else { separator }
  let insert = leading + "@" + mention_text + trail
  let value = prefix + insert + suffix
  let cursor = safe_start + insert.length() + (if has_hws { 1 } else { 0 })
  {
    value,
    cursor,
    hasMentionStart: needs_leading,
    mentionStart: if needs_leading { safe_start + 1 } else { 0 },
  }
}

///|
#export_name("mcFilterMentionCandidates")
pub fn mc_filter_mention_candidates(
  candidates : FixedArray[MbtFilterCandidateInput],
  query : String,
  has_limit : Bool,
  limit : Int,
) -> FixedArray[Int] {
  let normalized = to_lower_ascii(trim_str(query))
  let matches : Array[Int] = []
  if normalized.length() == 0 {
    let cap = if has_limit && limit < candidates.length() {
      if limit < 0 { 0 } else { limit }
    } else {
      candidates.length()
    }
    for i in 0..<cap {
      matches.push(i)
    }
    return FixedArray::from_array(matches)
  }
  let command_query = str_contains(normalized, " /")
  let described = normalized.length() >= 3
  for i in 0..<candidates.length() {
    let c = candidates[i]
    let name = to_lower_ascii(c.name)
    let email = to_lower_ascii(c.email)
    let mention = to_lower_ascii(c.mention)
    let is_goal = str_starts_with(c.action, "agent-goal-")
    let is_model = c.action == "agent-model-switch"
    let is_effort = c.action == "agent-effort-switch"
    let ok = if command_query {
      (is_goal || is_model || is_effort) && str_starts_with(mention, normalized)
    } else {
      let action_text = if is_goal {
        name
      } else if is_model {
        "switch model " + name
      } else if is_effort {
        "switch effort " + name
      } else {
        ""
      }
      let app_text = if c.kind == "app" {
        "app connector integration"
      } else {
        ""
      }
      let desc = to_lower_ascii(c.description)
      let local_text = if c.isLocal { "local this machine" } else { "" }
      str_starts_with(name, normalized) ||
      str_contains(name, normalized) ||
      str_contains(mention, normalized) ||
      str_contains(email, normalized) ||
      str_contains(action_text, normalized) ||
      (described && str_contains(app_text, normalized)) ||
      (described && str_contains(desc, normalized)) ||
      (described && str_contains(local_text, normalized))
    }
    if ok {
      matches.push(i)
      if has_limit && matches.length() >= limit {
        break
      }
    }
  }
  FixedArray::from_array(matches)
}

///|
#export_name("mcGroupedMentionCandidates")
pub fn mc_grouped_mention_candidates(
  candidates : FixedArray[MbtGroupCandidateInput],
  limit_per_kind : Int,
  expanded_kinds : FixedArray[String],
  has_open_kinds : Bool,
  open_kinds : FixedArray[String],
) -> FixedArray[MbtMentionSectionPlan] {
  let expanded_set : Map[String, Bool] = Map([])
  for k in expanded_kinds {
    expanded_set[k] = true
  }
  let open_set : Map[String, Bool] = Map([])
  for k in open_kinds {
    open_set[k] = true
  }
  let defs : Array[(String, String)] = [
    ("instance", "In this conversation"),
    ("service", "AI service"),
    ("agent", "Agent"),
    ("launch", "Condition"),
    ("user", "Human"),
    ("app", "App"),
  ]
  let out : Array[MbtMentionSectionPlan] = []
  let mut start_index = 0
  for def in defs {
    let (sec_kind, sec_label) = def
    let section_indices : Array[Int] = []
    for i in 0..<candidates.length() {
      let c = candidates[i]
      let belongs = if sec_kind == "instance" {
        c.isInstance
      } else {
        !c.isInstance && c.kind == sec_kind
      }
      if belongs {
        section_indices.push(i)
      }
    }
    let total = section_indices.length()
    if total == 0 {
      continue
    }
    let expanded = expanded_set.contains(sec_kind)
    let is_open = expanded || !has_open_kinds || open_set.contains(sec_kind)
    let visible : Array[Int] = if expanded ||
      (is_open && total <= limit_per_kind + 1) {
      section_indices
    } else if is_open {
      let cap = if limit_per_kind < 0 {
        0
      } else if limit_per_kind < total {
        limit_per_kind
      } else {
        total
      }
      let sliced : Array[Int] = []
      for idx in 0..<cap {
        sliced.push(section_indices[idx])
      }
      sliced
    } else {
      []
    }
    let hidden = if total > visible.length() {
      total - visible.length()
    } else {
      0
    }
    out.push({
      kind: sec_kind,
      label: sec_label,
      indices: FixedArray::from_array(visible),
      startIndex: start_index,
      totalCount: total,
      hiddenCount: hidden,
      expanded,
    })
    start_index += visible.length() + (if hidden > 0 { 1 } else { 0 })
  }
  FixedArray::from_array(out)
}

///|
#export_name("mcParseAppMentions")
pub fn mc_parse_app_mentions(
  draft : String,
  apps : FixedArray[MbtAppConnectorInput],
) -> FixedArray[MbtParsedAppMention] {
  let by_token : Map[String, MbtAppConnectorInput] = Map([])
  for app in apps {
    let key = mc_mention_token(if app.id.length() > 0 { app.id } else { app.name })
    by_token[key] = app
  }
  let parsed : Array[MbtParsedAppMention] = []
  let seen : Map[String, Bool] = Map([])
  let len = draft.length()
  let mut i = 0
  while i < len {
    if draft.code_unit_at(i) != 64 {
      i += 1
      continue
    }
    let tok_start = i + 1
    let mut tok_end = tok_start
    while tok_end < len && is_mention_ident_cu(draft.code_unit_at(tok_end)) {
      tok_end += 1
    }
    if tok_end == tok_start {
      i += 1
      continue
    }
    let raw_app = draft.unsafe_substring(start=tok_start, end=tok_end)
    let mut match_end = tok_end
    let mut raw_action = ""
    if tok_end < len && draft.code_unit_at(tok_end) == 58 {
      let act_start = tok_end + 1
      let mut act_end = act_start
      while act_end < len && is_mention_ident_cu(draft.code_unit_at(act_end)) {
        act_end += 1
      }
      if act_end > act_start {
        raw_action = draft.unsafe_substring(start=act_start, end=act_end)
        match_end = act_end
      }
    }
    let app_tok = mc_mention_token(raw_app)
    match by_token.get(app_tok) {
      Some(app) => {
        let act_tok = if raw_action.length() > 0 {
          mc_mention_token(raw_action)
        } else {
          ""
        }
        let mut matched_action : MbtAppConnectorActionInput? = None
        if act_tok.length() > 0 {
          for a in app.actions {
            if mc_mention_token(a.id) == act_tok {
              matched_action = Some(a)
              break
            }
          }
        }
        let act_id = match matched_action {
          Some(a) => a.id
          None => ""
        }
        let dedup_key = app.id + ":" + act_id
        if !seen.contains(dedup_key) {
          seen[dedup_key] = true
          parsed.push({
            token: draft.unsafe_substring(start=i, end=match_end),
            appId: app.id,
            appName: app.name,
            status: if app.status.length() > 0 { app.status } else { "planned" },
            actionId: matched_action.map(fn(a) { a.id }),
            actionLabel: matched_action.map(fn(a) { a.label }),
          })
        }
      }
      None => ()
    }
    i = match_end
  }
  FixedArray::from_array(parsed)
}

///|
#export_name("mcAppCompletionCacheKey")
pub fn mc_app_completion_cache_key(
  space_id : String,
  channel_id : String,
  provider_id : String,
  source : String,
  parent : String,
) -> String {
  space_id +
  ":" +
  channel_id +
  ":" +
  provider_id +
  ":" +
  source +
  ":" +
  to_lower_ascii(parent)
}

///|
#export_name("mcAdvertisedInstanceCommands")
pub fn mc_advertised_instance_commands(
  raw_commands : FixedArray[MbtRawInstanceCommand],
  has_parameters_field : Bool,
  param_count : Int,
  has_fast_param : Bool,
) -> FixedArray[MbtAdvertisedCommand] {
  let out : Array[MbtAdvertisedCommand] = []
  let mut has_config = false
  let mut has_fast = false
  for c in raw_commands {
    let tok = trim_str(c.token)
    if !str_starts_with(tok, "/") {
      continue
    }
    if has_parameters_field && tok == "/fast" && !has_fast_param {
      continue
    }
    if tok == "/config" {
      has_config = true
    }
    if tok == "/fast" {
      has_fast = true
    }
    let lbl = trim_str(c.label)
    out.push({
      token: tok,
      label: if lbl.length() > 0 { lbl } else { tok },
      description: c.description,
      mode: c.mode,
      argumentSource: c.argumentSource,
      hasFreeform: c.hasFreeform,
      freeform: c.freeform,
    })
  }
  if param_count > 0 && !has_config {
    out.push({
      token: "/config",
      label: "Configure harness",
      description: Some("Choose a parameter reported by this runtime."),
      mode: Some("typed"),
      argumentSource: None,
      hasFreeform: true,
      freeform: true,
    })
  }
  if has_fast_param && !has_fast {
    out.push({
      token: "/fast",
      label: "Fast mode",
      description: Some("Select the runtime's Fast mode."),
      mode: Some("typed"),
      argumentSource: None,
      hasFreeform: true,
      freeform: true,
    })
  }
  FixedArray::from_array(out)
}

///|
#export_name("mcAgentSupportsGoalCommand")
pub fn mc_agent_supports_goal_command(
  agent_type : String,
  capabilities : FixedArray[String],
) -> Bool {
  for cap in capabilities {
    if cap == "goal" {
      return true
    }
  }
  let lower = to_lower_ascii(agent_type)
  str_contains(lower, "codex") ||
  str_contains(lower, "claude") ||
  str_contains(lower, "grok")
}

///|
#export_name("mcAgentSupportsGoalControl")
pub fn mc_agent_supports_goal_control(
  capabilities : FixedArray[String],
  control : String,
) -> Bool {
  let op = if control == "status" { "get" } else { control }
  let mut has_detailed = false
  let mut matched = false
  let target = "goal." + op
  for cap in capabilities {
    if str_starts_with(cap, "goal.") {
      has_detailed = true
      if cap == target {
        matched = true
      }
    }
  }
  if !has_detailed {
    return control == "resume" || control == "status" || control == "clear"
  }
  matched
}

///|
fn valid_mention_action(action : String?) -> String? {
  match action {
    Some(a) =>
      match a {
        "agent-goal-clear"
        | "agent-goal-pause"
        | "agent-goal-replace"
        | "agent-goal-resume"
        | "agent-goal-set"
        | "agent-goal-status"
        | "agent-model-switch"
        | "agent-effort-switch"
        | "handoff-instance"
        | "app-command" => Some(a)
        _ => None
      }
    None => None
  }
}

///|
#export_name("mcInstanceCommandOptions")
pub fn mc_instance_command_options(
  agent_type : String,
  capabilities : FixedArray[String],
  advertised : FixedArray[MbtAdvertisedCommand],
  schema_nodes : FixedArray[MbtSchemaCommandNode],
  has_models : Bool,
  has_efforts : Bool,
) -> FixedArray[MbtInstanceCommandOption] {
  let out : Array[MbtInstanceCommandOption] = []
  let seen_tokens : Map[String, Bool] = Map([])
  for cmd in advertised {
    let lower_tok = to_lower_ascii(cmd.token)
    seen_tokens[lower_tok] = true
    let is_typed = match cmd.mode {
      Some("typed") => true
      _ => false
    }
    let is_typed_goal = is_typed && lower_tok == "/goal"
    let action : String? = if is_typed {
      match cmd.argumentSource {
        Some("agent-models") => Some("agent-model-switch")
        Some("agent-efforts") => Some("agent-effort-switch")
        _ => if is_typed_goal { Some("agent-goal-set") } else { None }
      }
    } else {
      None
    }
    out.push({
      id: "command-" + cmd.token,
      token: cmd.token,
      label: if is_typed_goal {
        "Goal"
      } else if cmd.label.length() > 0 {
        cmd.label
      } else {
        cmd.token
      },
      description: if is_typed_goal {
        Some("Type a new goal or choose a goal control command.")
      } else {
        cmd.description
      },
      action,
      schemaNodeId: "runtime:" + cmd.token,
    })
  }
  let supports_goal = mc_agent_supports_goal_command(agent_type, capabilities)
  for node in schema_nodes {
    if seen_tokens.contains(node.token) {
      continue
    }
    let include_node = if node.id == "model" {
      has_models
    } else if node.id == "effort" {
      has_efforts
    } else {
      advertised.length() == 0 && supports_goal
    }
    if !include_node {
      continue
    }
    out.push({
      id: node.id,
      token: node.token,
      label: node.label,
      description: node.description,
      action: valid_mention_action(node.action),
      schemaNodeId: node.id,
    })
  }
  FixedArray::from_array(out)
}

///|
#export_name("mcInstanceEffortOptions")
pub fn mc_instance_effort_options(
  sources : FixedArray[MbtModelEffortSource],
) -> FixedArray[MbtEffortOption] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[MbtEffortOption] = []
  for model in sources {
    for entry in model.supportedEfforts {
      let effort = trim_str(entry.reasoningEffort)
      if effort.length() == 0 {
        continue
      }
      let key = to_lower_ascii(effort)
      if seen.contains(key) {
        continue
      }
      seen[key] = true
      out.push({ effort, description: entry.description })
    }
    let def = trim_str(model.defaultReasoningEffort)
    if def.length() > 0 {
      let key = to_lower_ascii(def)
      if !seen.contains(key) {
        seen[key] = true
        out.push({ effort: def, description: Some("Default effort") })
      }
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("mcAgentInstanceMentionLabel")
pub fn mc_agent_instance_mention_label(
  agent_name : String,
  channel_instance_id : String,
  label : String,
) -> String {
  let cid = trim_str(channel_instance_id)
  if cid.length() > 0 {
    return agent_name + ":" + cid
  }
  let t_label = trim_str(label)
  let clean_label = if t_label.length() > 0 && t_label.code_unit_at(0) == 64 {
    t_label.unsafe_substring(start=1, end=t_label.length())
  } else {
    t_label
  }
  if clean_label.length() > 0 &&
    str_starts_with(
      to_lower_ascii(clean_label),
      to_lower_ascii(agent_name) + ":",
    ) {
    return clean_label
  }
  agent_name
}

///|
#export_name("mcIsLocalAgentCandidate")
pub fn mc_is_local_agent_candidate(
  local_machine_keys : FixedArray[String],
  has_instance : Bool,
  instance_machine_id : String,
  has_agent : Bool,
  agent_machine_id : String,
) -> Bool {
  if local_machine_keys.length() == 0 {
    return false
  }
  if has_instance {
    let inst_key = trim_str(instance_machine_id)
    if inst_key.length() > 0 {
      for k in local_machine_keys {
        if k == inst_key {
          return true
        }
      }
      return false
    }
  }
  if !has_agent {
    return false
  }
  let agent_key = trim_str(agent_machine_id)
  if agent_key.length() == 0 {
    return false
  }
  for k in local_machine_keys {
    if k == agent_key {
      return true
    }
  }
  false
}

///|
#export_name("mcSortChannelTargetIndices")
pub fn mc_sort_channel_target_indices(
  items : FixedArray[MbtTargetSortItem],
) -> FixedArray[Int] {
  let arr : Array[MbtTargetSortItem] = []
  for it in items {
    arr.push(it)
  }
  arr.sort_by(fn(left, right) {
    let left_app = left.kind == "app"
    let right_app = right.kind == "app"
    if left_app || right_app {
      if left_app != right_app {
        return if left_app { 1 } else { -1 }
      }
      return locale_compare_like(left.name, right.name)
    }
    let left_local = if left.kind == "agent" && left.isLocal { 0 } else { 1 }
    let right_local = if right.kind == "agent" && right.isLocal { 0 } else { 1 }
    if left_local != right_local {
      return left_local.compare(right_local)
    }
    if left.statusRank != right.statusRank {
      return left.statusRank.compare(right.statusRank)
    }
    if left.kind != right.kind {
      return if left.kind == "agent" { -1 } else { 1 }
    }
    locale_compare_like(left.name, right.name)
  })
  let out : Array[Int] = []
  for it in arr {
    out.push(it.index)
  }
  FixedArray::from_array(out)
}

///|
#export_name("mcParseMentionQuery")
pub fn mc_parse_mention_query(query : String) -> MbtMentionQueryParse {
  let len = query.length()
  // Check command match: ^(\S+)\s+\/(.*)$
  let mut i = 0
  while i < len && !is_js_whitespace_cu(query.code_unit_at(i)) {
    i += 1
  }
  if i > 0 && i < len {
    let ws_start = i
    while i < len && is_js_whitespace_cu(query.code_unit_at(i)) {
      i += 1
    }
    if i > ws_start && i < len && query.code_unit_at(i) == 47 {
      return {
        stage: "command",
        targetToken: query.unsafe_substring(start=0, end=ws_start),
        tail: query.unsafe_substring(start=i + 1, end=len),
        actionToken: "",
        argumentTail: "",
        hasActionSeparator: false,
        ordinal: "",
      }
    }
  }
  let colon = str_index_of(query, ":", 0)
  if colon >= 0 {
    let target_token = query.unsafe_substring(start=0, end=colon)
    let seg = query.unsafe_substring(start=colon + 1, end=len)
    let act_colon = str_index_of(seg, ":", 0)
    let (has_act, act_tok, arg_tail) = if act_colon >= 0 {
      (
        true,
        seg.unsafe_substring(start=0, end=act_colon),
        seg.unsafe_substring(start=act_colon + 1, end=seg.length()),
      )
    } else {
      (false, "", "")
    }
    // Check leading ordinal: ^([1-9]\d*)(?=:|$)
    let mut ord = ""
    if seg.length() > 0 &&
      seg.code_unit_at(0) >= 49 &&
      seg.code_unit_at(0) <= 57 {
      let mut d = 1
      while d < seg.length() &&
        seg.code_unit_at(d) >= 48 &&
        seg.code_unit_at(d) <= 57 {
        d += 1
      }
      if d == seg.length() || seg.code_unit_at(d) == 58 {
        ord = seg.unsafe_substring(start=0, end=d)
      }
    }
    return {
      stage: "colon",
      targetToken: target_token,
      tail: seg,
      actionToken: act_tok,
      argumentTail: arg_tail,
      hasActionSeparator: has_act,
      ordinal: ord,
    }
  }
  {
    stage: "target",
    targetToken: "",
    tail: query,
    actionToken: "",
    argumentTail: "",
    hasActionSeparator: false,
    ordinal: "",
  }
}

///|
#export_name("mcResolveAppArgumentStep")
pub fn mc_resolve_app_argument_step(
  argument_tail : String,
  schemas : FixedArray[MbtAppArgSchemaStep],
) -> MbtAppArgResolveResult {
  if schemas.length() == 0 {
    return {
      kind: "done",
      schemaIndex: -1,
      argumentTail: argument_tail,
      parent: None,
      prefix: "",
    }
  }
  let mut idx = 0
  let mut tail = argument_tail
  let mut parent : String? = None
  let mut prefix = ""
  while idx < schemas.length() {
    let schema = schemas[idx]
    let delim = schema.trailingDelimiter
    if schema.hasNext && idx + 1 < schemas.length() {
      let sep = if delim.length() > 0 { str_index_of(tail, delim, 0) } else { -1 }
      if sep >= 0 {
        let selected = trim_str(tail.unsafe_substring(start=0, end=sep))
        if selected.length() == 0 {
          return {
            kind: "empty",
            schemaIndex: idx,
            argumentTail: tail,
            parent,
            prefix,
          }
        }
        tail = tail.unsafe_substring(
          start=sep + delim.length(),
          end=tail.length(),
        )
        parent = Some(selected)
        prefix = prefix + selected + delim
        idx += 1
        continue
      }
    }
    if !schema.hasNext && delim.length() > 0 && str_contains(tail, delim) {
      return {
        kind: "done",
        schemaIndex: idx,
        argumentTail: tail,
        parent,
        prefix,
      }
    }
    return {
      kind: "options",
      schemaIndex: idx,
      argumentTail: tail,
      parent,
      prefix,
    }
  }
  {
    kind: "done",
    schemaIndex: schemas.length() - 1,
    argumentTail: tail,
    parent,
    prefix,
  }
}
