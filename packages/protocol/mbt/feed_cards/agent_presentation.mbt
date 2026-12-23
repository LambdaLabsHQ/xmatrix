///|
pub(all) struct MbtModelLabelEntry {
  id : String
  displayName : String?
}

///|
priv struct MbtWorkspaceRef {
  machineId : String
  canonicalCwd : String
}

///|
priv struct MbtRuntimeWaiting {
  kind : String
  label : String?
  count : Double?
  details : FixedArray[String]?
  sinceMillis : Double
}

///|
priv struct MbtRuntimeIssue {
  kind : String
  sinceMillis : Double
}

///|
priv struct MbtRuntimeNotice {
  severity : String
  sinceMillis : Double
}

///|
priv struct MbtRuntimeState {
  status : String
  source : String?
  activeChannelId : String?
  activeMessageId : String?
  activeThreadId : String?
  activeTurnId : String?
  startedAtMillis : Double?
  updatedAtMillis : Double?
  waiting : MbtRuntimeWaiting?
  issue : MbtRuntimeIssue?
  notice : MbtRuntimeNotice?
}

///|
priv struct MbtGoalStatus {
  active : Bool?
  objective : String?
  status : String?
  updatedAt : String?
  reason : String?
  nextAction : String?
  tokensUsed : Double?
  timeUsedSeconds : Double?
  iterationCount : Double?
  contextUsed : Double?
  toolCallCount : Double?
}

///|
priv struct MbtReasoningEffort {
  reasoningEffort : String
  description : String?
}

///|
priv struct MbtAgentModelInfo {
  id : String
  model : String
  aliases : FixedArray[String]?
  displayName : String?
  description : String?
  hidden : Bool?
  isDefault : Bool?
  defaultReasoningEffort : String?
  supportedReasoningEfforts : FixedArray[MbtReasoningEffort]?
  inputModalities : FixedArray[String]?
  supportsPersonality : Bool?
  upgrade : String?
  quotaScopes : FixedArray[String]?
}

///|
priv struct MbtAgentCommand {
  token : String
  label : String
  description : String?
  mode : String?
  argumentSource : String?
  freeform : Bool?
}

///|
priv struct MbtHarnessParameterChoice {
  value : String
  label : String?
  description : String?
}

///|
priv struct MbtHarnessParameter {
  id : String
  label : String
  description : String?
  category : String?
  kind : String?
  options : FixedArray[String]
  choices : FixedArray[MbtHarnessParameterChoice]?
  currentValue : String?
  notice : String?
  aliasOf : String?
}

///|
priv struct MbtStatusChip {
  id : String
  label : String
  value : String?
  source : String?
  percent : Double?
  resetAt : String?
  parameterKind : String?
}

///|
priv struct MbtLlmQuotaUsage {
  label : String?
  window : String?
  used : Double?
  limit : Double?
  remaining : Double?
  percent : Double?
  resetAt : String?
  scope : String?
}

///|
priv struct MbtLlmQuotaCredits {
  balance : Double?
  currency : String?
  unlimited : Bool?
}

///|
priv struct MbtLlmQuotaResetCredits {
  availableCount : Double
  nextExpiresAt : String?
}

///|
priv struct MbtLlmQuotaAccount {
  allowed : Bool?
  windowless : Bool?
  credits : MbtLlmQuotaCredits?
  resetCredits : MbtLlmQuotaResetCredits?
}

///|
priv struct MbtLlmUsage {
  inputTokens : Double?
  outputTokens : Double?
  totalTokens : Double?
  contextUsedTokens : Double?
  contextWindowTokens : Double?
  contextUsagePercent : Double?
  quotaSource : String?
  quotaState : String?
  quotaObservedAt : String?
  quotaUsages : FixedArray[MbtLlmQuotaUsage]?
  scopedQuotaUsages : FixedArray[MbtLlmQuotaUsage]?
  quotaAccount : MbtLlmQuotaAccount?
  cachedInputTokens : Double?
  cacheCreationInputTokens : Double?
  cacheReadInputTokens : Double?
  reasoningTokens : Double?
  toolCallCount : Double?
  costUsd : Double?
}

///|
priv struct MbtAgentPresentation {
  clientVersion : String?
  hostName : String?
  workspace : MbtWorkspaceRef?
  workspaceName : String?
  runWorktreeBaseRef : String?
  gitBranch : String?
  capabilities : FixedArray[String]?
  goal : MbtGoalStatus?
  model : String?
  models : FixedArray[MbtAgentModelInfo]?
  modelsObservedAt : String?
  effort : String?
  pendingModel : String?
  pendingEffort : String?
  commands : FixedArray[MbtAgentCommand]?
  parameters : FixedArray[MbtHarnessParameter]?
  parametersObservedAt : String?
  statusChips : FixedArray[MbtStatusChip]?
  usage : MbtLlmUsage?
  activity : String?
  files : FixedArray[String]?
  intent : String?
  runtimeState : MbtRuntimeState?
}

///|
priv struct MbtAgentMessagePresentation {
  goal : MbtGoalStatus?
  gitBranch : String?
  model : String?
  effort : String?
  statusChips : FixedArray[MbtStatusChip]?
}

///|
fn is_presentation_key(k : String) -> Bool {
  k == "clientVersion" ||
  k == "hostName" ||
  k == "workspace" ||
  k == "workspaceName" ||
  k == "runWorktreeBaseRef" ||
  k == "gitBranch" ||
  k == "capabilities" ||
  k == "goal" ||
  k == "model" ||
  k == "models" ||
  k == "modelsObservedAt" ||
  k == "effort" ||
  k == "pendingModel" ||
  k == "pendingEffort" ||
  k == "commands" ||
  k == "parameters" ||
  k == "parametersObservedAt" ||
  k == "statusChips" ||
  k == "usage" ||
  k == "activity" ||
  k == "files" ||
  k == "intent" ||
  k == "runtimeState"
}

///|
fn clean_text_val(v : Json?, max_len : Int) -> String? {
  match v {
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() > 0 {
        Some(slice_str(t, 0, max_len))
      } else {
        None
      }
    }
    _ => None
  }
}

///|
fn clean_text_str(s : String?, max_len : Int) -> String? {
  match s {
    Some(raw) => {
      let t = trim_js(raw)
      if t.length() > 0 {
        Some(slice_str(t, 0, max_len))
      } else {
        None
      }
    }
    None => None
  }
}

///|
fn clean_text_list_val(
  v : Json?,
  lead_cap : Int?,
  max_len : Int,
) -> FixedArray[String]? {
  let arr = match v {
    Some(Array(a)) => a
    _ => return None
  }
  let limit = match lead_cap {
    Some(c) => if c < arr.length() { c } else { arr.length() }
    None => arr.length()
  }
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < limit; i = i + 1 {
    match clean_text_val(Some(arr[i]), max_len) {
      Some(s) =>
        if !seen.contains(s) {
          seen[s] = true
          out.push(s)
        }
      None => ()
    }
  }
  if out.length() > 0 {
    Some(FixedArray::from_array(out))
  } else {
    None
  }
}

///|
fn clean_agent_capabilities_val(v : Json?) -> FixedArray[String]? {
  match v {
    Some(Array(_)) =>
      match clean_text_list_val(v, None, 128) {
        Some(list) => Some(list)
        None => Some([])
      }
    _ => None
  }
}

///|
fn has_control_character(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c < 0x20 || c == 0x7F {
      return true
    }
  }
  false
}

///|
fn has_unicode_cc(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c <= 0x1F || (c >= 0x7F && c <= 0x9F) {
      return true
    }
  }
  false
}

///|
fn utf8_byte_length(s : String) -> Int {
  let len = s.length()
  let mut bytes = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c <= 0x7F {
      bytes = bytes + 1
      i = i + 1
    } else if c <= 0x7FF {
      bytes = bytes + 2
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let next = s.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        bytes = bytes + 4
        i = i + 2
      } else {
        bytes = bytes + 3
        i = i + 1
      }
    } else {
      bytes = bytes + 3
      i = i + 1
    }
  }
  bytes
}

///|
fn clean_catalog_identifier(v : Json?, max_len : Int) -> String? {
  match clean_text_val(v, max_len) {
    Some(s) => if !has_control_character(s) { Some(s) } else { None }
    None => None
  }
}

///|
fn dedupe_strings(items : Array[String]) -> Array[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for item in items {
    if !seen.contains(item) {
      seen[item] = true
      out.push(item)
    }
  }
  out
}

/// Two rows are one product when the display name is present and equal,
/// ignoring case, and the description is the same text (both empty counts).
/// The first id stays. A later id is recorded as its alias.
fn model_display_signature(
  display_name : String?,
  description : String?,
) -> String? {
  match display_name {
    None => None
    Some(name) =>
      if name.length() == 0 {
        None
      } else {
        let desc = match description {
          Some(text) => text
          None => ""
        }
        Some(name.to_lower() + "\n" + desc)
      }
  }
}

///|
fn clean_model_catalog_val(v : Json?) -> FixedArray[MbtAgentModelInfo]? {
  let arr = match v {
    Some(Array(a)) => a
    _ => return None
  }
  let seen : Map[String, Int] = Map([])
  let seen_display : Map[String, Int] = Map([])
  let models : Array[MbtAgentModelInfo] = []
  for candidate_json in arr {
    let candidate = match j_record(candidate_json) {
      Some(m) => m
      None => continue
    }
    let raw_id = clean_catalog_identifier(j_prop(candidate, "id"), 160)
    let raw_model = clean_catalog_identifier(j_prop(candidate, "model"), 160)
    let model_opt = match raw_model {
      Some(m) => Some(m)
      None => raw_id
    }
    let id_opt = match raw_id {
      Some(i) => Some(i)
      None => model_opt
    }
    let (id, model) = match (id_opt, model_opt) {
      (Some(i), Some(m)) => (i, m)
      _ => continue
    }
    let display_name = clean_catalog_identifier(
      j_prop(candidate, "displayName"),
      160,
    )
    let raw_aliases : Array[String] = []
    match j_prop(candidate, "aliases") {
      Some(Array(als)) =>
        for al in als {
          match clean_catalog_identifier(Some(al), 160) {
            Some(s) => raw_aliases.push(s)
            None => ()
          }
        }
      _ => ()
    }
    let description = clean_text_val(j_prop(candidate, "description"), 512)
    let key = model.to_lower()
    let display_sig = model_display_signature(display_name, description)
    let existing_idx = match seen.get(key) {
      Some(idx) => Some(idx)
      None =>
        match display_sig {
          Some(sig) => seen_display.get(sig)
          None => None
        }
    }
    match existing_idx {
      Some(found) => {
        let known = models[found]
        let combined : Array[String] = []
        match known.aliases {
          Some(ka) =>
            for a in ka {
              combined.push(a)
            }
          None => ()
        }
        combined.push(id)
        combined.push(model)
        match display_name {
          Some(dn) => combined.push(dn)
          None => ()
        }
        for a in raw_aliases {
          combined.push(a)
        }
        let filtered : Array[String] = []
        for name in dedupe_strings(combined) {
          let is_dn = match known.displayName {
            Some(kdn) => name == kdn
            None => false
          }
          if name != known.id && name != known.model && !is_dn {
            filtered.push(name)
          }
        }
        let next_aliases = if filtered.length() > 0 {
          Some(FixedArray::from_array(filtered))
        } else {
          known.aliases
        }
        let next_default = match j_prop(candidate, "isDefault") {
          Some(True) => Some(true)
          _ => known.isDefault
        }
        models[found] = {
          id: known.id,
          model: known.model,
          aliases: next_aliases,
          displayName: known.displayName,
          description: known.description,
          hidden: known.hidden,
          isDefault: next_default,
          defaultReasoningEffort: known.defaultReasoningEffort,
          supportedReasoningEfforts: known.supportedReasoningEfforts,
          inputModalities: known.inputModalities,
          supportsPersonality: known.supportsPersonality,
          upgrade: known.upgrade,
          quotaScopes: known.quotaScopes,
        }
        seen[key] = found
        continue
      }
      None => ()
    }
    let efforts : Array[MbtReasoningEffort] = []
    match j_prop(candidate, "supportedReasoningEfforts") {
      Some(Array(eff_arr)) =>
        for eff_json in eff_arr {
          match j_record(eff_json) {
            Some(eff_map) =>
              match
                clean_catalog_identifier(
                  j_prop(eff_map, "reasoningEffort"),
                  80,
                ) {
                Some(re) => {
                  let desc = clean_text_val(j_prop(eff_map, "description"), 512)
                  efforts.push({ reasoningEffort: re, description: desc })
                }
                None => ()
              }
            None => ()
          }
        }
      _ => ()
    }
    let dedup_aliases = dedupe_strings(raw_aliases)
    let aliases_opt = if dedup_aliases.length() > 0 {
      Some(FixedArray::from_array(dedup_aliases))
    } else {
      None
    }
    let raw_scopes : Array[String] = []
    match j_prop(candidate, "quotaScopes") {
      Some(Array(sc_arr)) =>
        for sc in sc_arr {
          match clean_catalog_identifier(Some(sc), 64) {
            Some(s) => raw_scopes.push(s)
            None => ()
          }
        }
      _ => ()
    }
    let dedup_scopes = dedupe_strings(raw_scopes)
    let scopes_opt = if dedup_scopes.length() > 0 {
      Some(FixedArray::from_array(dedup_scopes))
    } else {
      None
    }
    let default_effort = clean_catalog_identifier(
      j_prop(candidate, "defaultReasoningEffort"),
      80,
    )
    let input_modalities = clean_text_list_val(
      j_prop(candidate, "inputModalities"),
      None,
      32,
    )
    let upgrade = clean_catalog_identifier(j_prop(candidate, "upgrade"), 160)
    let hidden = match j_prop(candidate, "hidden") {
      Some(True) => Some(true)
      Some(False) => Some(false)
      _ => None
    }
    let is_default = match j_prop(candidate, "isDefault") {
      Some(True) => Some(true)
      Some(False) => Some(false)
      _ => None
    }
    let supports_personality = match j_prop(candidate, "supportsPersonality") {
      Some(True) => Some(true)
      Some(False) => Some(false)
      _ => None
    }
    let efforts_opt = if efforts.length() > 0 {
      Some(FixedArray::from_array(efforts))
    } else {
      None
    }
    let entry : MbtAgentModelInfo = {
      id,
      model,
      aliases: aliases_opt,
      displayName: display_name,
      description,
      hidden,
      isDefault: is_default,
      defaultReasoningEffort: default_effort,
      supportedReasoningEfforts: efforts_opt,
      inputModalities: input_modalities,
      supportsPersonality: supports_personality,
      upgrade,
      quotaScopes: scopes_opt,
    }
    let idx = models.length()
    seen[key] = idx
    match display_sig {
      Some(sig) => seen_display[sig] = idx
      None => ()
    }
    models.push(entry)
  }
  Some(FixedArray::from_array(models))
}

///|
fn is_valid_command_token(token : String) -> Bool {
  let len = token.length()
  if len < 2 || len > 64 || token.code_unit_at(0).to_int() != 0x2F {
    return false
  }
  let c1 = token.code_unit_at(1).to_int()
  if !((c1 >= 0x41 && c1 <= 0x5A) || (c1 >= 0x61 && c1 <= 0x7A)) {
    return false
  }
  for i = 2; i < len; i = i + 1 {
    let c = token.code_unit_at(i).to_int()
    let ok = (c >= 0x41 && c <= 0x5A) ||
      (c >= 0x61 && c <= 0x7A) ||
      (c >= 0x30 && c <= 0x39) ||
      c == 0x5F ||
      c == 0x2D
    if !ok {
      return false
    }
  }
  true
}

///|
fn clean_commands_val(v : Json?) -> FixedArray[MbtAgentCommand]? {
  let arr = match v {
    Some(Array(a)) => a
    _ => return None
  }
  let seen : Map[String, Bool] = Map([])
  let commands : Array[MbtAgentCommand] = []
  for cand_json in arr {
    let cand = match j_record(cand_json) {
      Some(m) => m
      None => continue
    }
    let raw_token = match clean_text_val(j_prop(cand, "token"), 64) {
      Some(t) => t
      None => continue
    }
    let token = if str_starts_with(raw_token, "/") {
      raw_token
    } else {
      "/" + raw_token
    }
    let key = token.to_lower()
    if !is_valid_command_token(token) || seen.contains(key) {
      continue
    }
    seen[key] = true
    let mode = match j_prop(cand, "mode") {
      Some(String(m)) =>
        if m == "typed" || m == "passthrough" {
          Some(m)
        } else {
          None
        }
      _ => None
    }
    let arg_source = match j_prop(cand, "argumentSource") {
      Some(String(s)) =>
        if s == "agent-models" || s == "agent-efforts" {
          Some(s)
        } else {
          None
        }
      _ => None
    }
    let label = match clean_text_val(j_prop(cand, "label"), 64) {
      Some(l) => l
      None => slice_str(token, 1, token.length())
    }
    let description = clean_text_val(j_prop(cand, "description"), 256)
    let freeform = match j_prop(cand, "freeform") {
      Some(True) => Some(true)
      Some(False) => Some(false)
      _ => None
    }
    commands.push({
      token,
      label,
      description,
      mode,
      argumentSource: arg_source,
      freeform,
    })
  }
  Some(FixedArray::from_array(commands))
}

///|
fn is_affirmative_option(s : String) -> Bool {
  let low = s.to_lower()
  low == "on" || low == "true"
}

///|
fn is_negative_option(s : String) -> Bool {
  let low = s.to_lower()
  low == "off" || low == "false"
}

///|
fn infer_harness_param_kind(
  declared_kind : String?,
  options : FixedArray[String],
) -> String {
  match declared_kind {
    Some(k) => k
    None =>
      if options.length() == 2 {
        let mut has_aff = false
        let mut has_neg = false
        for opt in options {
          if is_affirmative_option(opt) {
            has_aff = true
          }
          if is_negative_option(opt) {
            has_neg = true
          }
        }
        if has_aff && has_neg {
          "boolean"
        } else {
          "enum"
        }
      } else {
        "enum"
      }
  }
}

///|
fn harness_param_value_label(param : MbtHarnessParameter, val : String) -> String {
  match param.choices {
    Some(choices) => {
      for ch in choices {
        if ch.value == val {
          match ch.label {
            Some(l) => return l
            None => return val
          }
        }
      }
      val
    }
    None => val
  }
}

///|
fn is_authority_param_id(lower : String) -> Bool {
  let blocked = [
    "permission", "approv", "auth", "bypass", "unsafe", "yolo", "execute", "shell",
    "terminal", "spawn", "subagent", "sandbox", "secret", "credential", "token",
    "environment", "developer", "instruction", "command", "hook", "plugin", "mcp",
    "access", "network", "trust", "security", "system", "tools", "filesystem", "multiagent",
    "delegate", "cyber",
  ]
  for word in blocked {
    if str_index_of_from(lower, word, 0) != -1 {
      return true
    }
  }
  false
}

///|
fn is_harness_parameter_id(id : String) -> Bool {
  let len = id.length()
  if len < 1 || len > 64 {
    return false
  }
  let c0 = id.code_unit_at(0).to_int()
  if !((c0 >= 0x41 && c0 <= 0x5A) || (c0 >= 0x61 && c0 <= 0x7A)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = id.code_unit_at(i).to_int()
    let ok = (c >= 0x41 && c <= 0x5A) ||
      (c >= 0x61 && c <= 0x7A) ||
      (c >= 0x30 && c <= 0x39) ||
      c == 0x5F ||
      c == 0x2E ||
      c == 0x2D
    if !ok {
      return false
    }
  }
  let low = id.to_lower()
  if is_authority_param_id(low) {
    return false
  }
  if str_index_of_from(low, "model", 0) != -1 &&
    low != "model" &&
    low != "models" {
    return false
  }
  true
}

///|
fn is_param_text_json(v : Json, max_bytes : Int) -> String? {
  match v {
    String(s) =>
      if s.length() > 0 &&
        utf8_byte_length(s) <= max_bytes &&
        s == trim_js(s) &&
        !has_unicode_cc(s) {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn is_valid_param_category(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let mut pos = 0
  if s.code_unit_at(0).to_int() == 0x5F {
    pos = 1
  }
  let rem = len - pos
  if rem < 1 || rem > 32 {
    return false
  }
  let first = s.code_unit_at(pos).to_int()
  if first < 0x61 || first > 0x7A {
    return false
  }
  for i = pos + 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 0x61 && c <= 0x7A) || (c >= 0x30 && c <= 0x39) || c == 0x5F
    if !ok {
      return false
    }
  }
  true
}

///|
fn is_allowed_parameter_key(k : String) -> Bool {
  k == "id" ||
  k == "label" ||
  k == "description" ||
  k == "category" ||
  k == "kind" ||
  k == "options" ||
  k == "choices" ||
  k == "currentValue" ||
  k == "notice" ||
  k == "aliasOf"
}

///|
fn clean_parameters_val(v : Json?) -> FixedArray[MbtHarnessParameter]? {
  let arr = match v {
    Some(Array(a)) => a
    _ => return None
  }
  let seen : Map[String, Bool] = Map([])
  let params : Array[MbtHarnessParameter] = []
  for raw_json in arr {
    let row = match j_record(raw_json) {
      Some(m) => m
      None => return None
    }
    for k, _ in row {
      if !is_allowed_parameter_key(k) {
        return None
      }
    }
    let id = match j_prop(row, "id") {
      Some(String(s)) =>
        if is_harness_parameter_id(s) && !seen.contains(s) {
          s
        } else {
          return None
        }
      _ => return None
    }
    let label = match j_prop(row, "label") {
      Some(jv) =>
        match is_param_text_json(jv, 160) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let options : Array[String] = []
    let opt_seen : Map[String, Bool] = Map([])
    match j_prop(row, "options") {
      Some(Array(opt_arr)) => {
        if opt_arr.length() == 0 {
          return None
        }
        for oj in opt_arr {
          match is_param_text_json(oj, 160) {
            Some(os) => {
              if opt_seen.contains(os) {
                return None
              }
              opt_seen[os] = true
              options.push(os)
            }
            None => return None
          }
        }
      }
      _ => return None
    }
    let fixed_opts = FixedArray::from_array(options)
    let current_value : String? = match j_prop(row, "currentValue") {
      Some(cv) =>
        match is_param_text_json(cv, 160) {
          Some(cs) =>
            if opt_seen.contains(cs) {
              Some(cs)
            } else {
              return None
            }
          None => return None
        }
      None => None
    }
    let kind : String? = match j_prop(row, "kind") {
      Some(String(k)) =>
        if k == "boolean" {
          if infer_harness_param_kind(None, fixed_opts) == "boolean" {
            Some(k)
          } else {
            return None
          }
        } else if k == "enum" {
          Some(k)
        } else {
          return None
        }
      Some(_) => return None
      None => None
    }
    let description : String? = match j_prop(row, "description") {
      Some(dv) =>
        match is_param_text_json(dv, 512) {
          Some(ds) => Some(ds)
          None => return None
        }
      None => None
    }
    let category : String? = match j_prop(row, "category") {
      Some(String(cs)) =>
        if is_valid_param_category(cs) {
          Some(cs)
        } else {
          return None
        }
      Some(_) => return None
      None => None
    }
    let choices : FixedArray[MbtHarnessParameterChoice]? = match
      j_prop(row, "choices") {
      Some(Array(ch_arr)) => {
        if ch_arr.length() != options.length() {
          return None
        }
        let parsed_choices : Array[MbtHarnessParameterChoice] = []
        for idx = 0; idx < ch_arr.length(); idx = idx + 1 {
          let ch_map = match j_record(ch_arr[idx]) {
            Some(cm) => cm
            None => return None
          }
          for ck, _ in ch_map {
            if ck != "value" && ck != "label" && ck != "description" {
              return None
            }
          }
          let ch_val = match j_prop(ch_map, "value") {
            Some(String(vs)) =>
              if vs == options[idx] {
                vs
              } else {
                return None
              }
            _ => return None
          }
          let ch_lbl : String? = match j_prop(ch_map, "label") {
            Some(lv) =>
              match is_param_text_json(lv, 160) {
                Some(ls) => Some(ls)
                None => return None
              }
            None => None
          }
          let ch_desc : String? = match j_prop(ch_map, "description") {
            Some(dv) =>
              match is_param_text_json(dv, 512) {
                Some(ds) => Some(ds)
                None => return None
              }
            None => None
          }
          parsed_choices.push({
            value: ch_val,
            label: ch_lbl,
            description: ch_desc,
          })
        }
        Some(FixedArray::from_array(parsed_choices))
      }
      Some(_) => return None
      None => None
    }
    let notice : String? = match j_prop(row, "notice") {
      Some(nv) =>
        match is_param_text_json(nv, 160) {
          Some(ns) => Some(ns)
          None => return None
        }
      None => None
    }
    let alias_of : String? = match j_prop(row, "aliasOf") {
      Some(String(as_)) =>
        if is_harness_parameter_id(as_) && as_ != id {
          Some(as_)
        } else {
          return None
        }
      Some(_) => return None
      None => None
    }
    seen[id] = true
    params.push({
      id,
      label,
      description,
      category,
      kind,
      options: fixed_opts,
      choices,
      currentValue: current_value,
      notice,
      aliasOf: alias_of,
    })
  }
  for p in params {
    match p.aliasOf {
      Some(target) => if !seen.contains(target) { return None }
      None => ()
    }
  }
  Some(FixedArray::from_array(params))
}

///|
fn is_cursor_default_variants_placeholder(s : String) -> Bool {
  let low = s.to_lower()
  if !str_starts_with(low, "default[") || !str_ends_with(low, "]") {
    return false
  }
  for i = 8; i < low.length() - 1; i = i + 1 {
    if !is_js_ws(low.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn clean_model_id_val(v : Json?) -> String? {
  match clean_text_val(v, 128) {
    Some(s) =>
      if is_cursor_default_variants_placeholder(s) {
        None
      } else {
        Some(s)
      }
    None => None
  }
}

///|
fn clean_model_id_opt_str(v : String?) -> String? {
  match clean_text_str(v, 128) {
    Some(s) =>
      if is_cursor_default_variants_placeholder(s) {
        None
      } else {
        Some(s)
      }
    None => None
  }
}

///|
fn is_default_agent_mode_chip(id : String?, value : String?) -> Bool {
  match (id, value) {
    (Some(i), Some(v)) =>
      i.to_lower() == "mode" && trim_js(v).to_lower() == "agent"
    _ => false
  }
}

///|
let parameter_tag_prefix : String = "parameter:"

///|
fn parameter_tag_rule_for(param_id : String) -> (String, String)? {
  if param_id == "fast" {
    Some(("fast", "Fast"))
  } else {
    None
  }
}

///|
fn is_unlisted_parameter_tag(tag_id : String) -> Bool {
  let low = tag_id.to_lower()
  if !str_starts_with(low, parameter_tag_prefix) {
    return false
  }
  let key = slice_str(low, parameter_tag_prefix.length(), low.length())
  key != "fast"
}

///|
fn clean_percent_val(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) =>
      if n.is_nan() || n.is_inf() {
        None
      } else if n < 0.0 {
        Some(0.0)
      } else if n > 100.0 {
        Some(100.0)
      } else {
        Some(n)
      }
    _ => None
  }
}

///|
fn clean_nonnegative_number_val(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) =>
      if !(n.is_nan() || n.is_inf()) && n >= 0.0 {
        Some(n)
      } else {
        None
      }
    _ => None
  }
}

///|
fn clean_nonnegative_integer_val(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) =>
      if !(n.is_nan() || n.is_inf()) && n >= 0.0 {
        let f = n.floor()
        Some(if f == 0.0 { 0.0 } else { f })
      } else {
        None
      }
    _ => None
  }
}

///|
fn clean_safe_nonnegative_integer_val(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) =>
      if !(n.is_nan() || n.is_inf()) &&
        n >= 0.0 &&
        n <= 9007199254740991.0 &&
        n.floor() == n {
        Some(if n == 0.0 { 0.0 } else { n })
      } else {
        None
      }
    _ => None
  }
}

///|
fn clean_workspace_ref_val(v : Json?) -> MbtWorkspaceRef? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  match
    (
      clean_text_val(j_prop(rec, "machineId"), 256),
      clean_text_val(j_prop(rec, "canonicalCwd"), 4096),
    ) {
    (Some(mid), Some(cwd)) => Some({ machineId: mid, canonicalCwd: cwd })
    _ => None
  }
}

///|
fn clean_runtime_issue_val(v : Json?) -> MbtRuntimeIssue? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let kind = match j_prop(rec, "kind") {
    Some(String(k)) =>
      if k == "retrying" || k == "failed" || k == "stalled" {
        k
      } else {
        return None
      }
    _ => return None
  }
  match clean_safe_nonnegative_integer_val(j_prop(rec, "sinceMillis")) {
    Some(since) => Some({ kind, sinceMillis: since })
    None => None
  }
}

///|
fn clean_runtime_notice_val(v : Json?) -> MbtRuntimeNotice? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let severity = match j_prop(rec, "severity") {
    Some(String(s)) =>
      if s == "info" || s == "warning" || s == "error" || s == "unknown" {
        s
      } else {
        return None
      }
    _ => return None
  }
  match clean_safe_nonnegative_integer_val(j_prop(rec, "sinceMillis")) {
    Some(since) => Some({ severity, sinceMillis: since })
    None => None
  }
}

///|
fn clean_runtime_waiting_val(v : Json?) -> MbtRuntimeWaiting? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let kind = match j_prop(rec, "kind") {
    Some(String(k)) =>
      if k == "tool" || k == "background" {
        k
      } else {
        return None
      }
    _ => return None
  }
  let since = match clean_nonnegative_integer_val(j_prop(rec, "sinceMillis")) {
    Some(s) => s
    None => return None
  }
  let label = clean_text_val(j_prop(rec, "label"), 160)
  let details = clean_text_list_val(j_prop(rec, "details"), Some(4), 300)
  let count = match clean_nonnegative_integer_val(j_prop(rec, "count")) {
    Some(c) => if c <= 100000.0 { Some(c) } else { None }
    None => None
  }
  Some({ kind, label, count, details, sinceMillis: since })
}

///|
fn clean_runtime_state_val(v : Json?) -> MbtRuntimeState? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let status = match j_prop(rec, "status") {
    Some(String(s)) =>
      if s == "idle" || s == "running" {
        s
      } else {
        return None
      }
    _ => return None
  }
  Some({
    status,
    source: clean_text_val(j_prop(rec, "source"), 128),
    activeChannelId: clean_text_val(j_prop(rec, "activeChannelId"), 128),
    activeMessageId: clean_text_val(j_prop(rec, "activeMessageId"), 128),
    activeThreadId: clean_text_val(j_prop(rec, "activeThreadId"), 128),
    activeTurnId: clean_text_val(j_prop(rec, "activeTurnId"), 128),
    startedAtMillis: clean_nonnegative_integer_val(
      j_prop(rec, "startedAtMillis"),
    ),
    updatedAtMillis: clean_nonnegative_integer_val(
      j_prop(rec, "updatedAtMillis"),
    ),
    waiting: clean_runtime_waiting_val(j_prop(rec, "waiting")),
    issue: clean_runtime_issue_val(j_prop(rec, "issue")),
    notice: clean_runtime_notice_val(j_prop(rec, "notice")),
  })
}

///|
fn set_opt_str(m : Map[String, Json], k : String, v : String?) -> Unit {
  match v {
    Some(s) => m[k] = Json::string(s)
    None => ()
  }
}

///|
fn set_opt_num(m : Map[String, Json], k : String, v : Double?) -> Unit {
  match v {
    Some(n) => m[k] = Json::number(n)
    None => ()
  }
}

///|
fn set_opt_bool(m : Map[String, Json], k : String, v : Bool?) -> Unit {
  match v {
    Some(b) => m[k] = Json::boolean(b)
    None => ()
  }
}

///|
fn set_opt_str_arr(
  m : Map[String, Json],
  k : String,
  v : FixedArray[String]?,
) -> Unit {
  match v {
    Some(list) => {
      let arr : Array[Json] = []
      for s in list {
        arr.push(Json::string(s))
      }
      m[k] = Json::array(arr)
    }
    None => ()
  }
}

///|
fn runtime_state_to_json(rs : MbtRuntimeState) -> Json {
  let m : Map[String, Json] = Map([])
  m["status"] = Json::string(rs.status)
  set_opt_str(m, "source", rs.source)
  set_opt_str(m, "activeChannelId", rs.activeChannelId)
  set_opt_str(m, "activeMessageId", rs.activeMessageId)
  set_opt_str(m, "activeThreadId", rs.activeThreadId)
  set_opt_str(m, "activeTurnId", rs.activeTurnId)
  set_opt_num(m, "startedAtMillis", rs.startedAtMillis)
  set_opt_num(m, "updatedAtMillis", rs.updatedAtMillis)
  match rs.waiting {
    Some(w) => {
      let wm : Map[String, Json] = Map([])
      wm["kind"] = Json::string(w.kind)
      set_opt_str(wm, "label", w.label)
      set_opt_num(wm, "count", w.count)
      set_opt_str_arr(wm, "details", w.details)
      wm["sinceMillis"] = Json::number(w.sinceMillis)
      m["waiting"] = Json::object(wm)
    }
    None => ()
  }
  match rs.issue {
    Some(iss) => {
      let im : Map[String, Json] = Map([])
      im["kind"] = Json::string(iss.kind)
      im["sinceMillis"] = Json::number(iss.sinceMillis)
      m["issue"] = Json::object(im)
    }
    None => ()
  }
  match rs.notice {
    Some(nt) => {
      let nm : Map[String, Json] = Map([])
      nm["severity"] = Json::string(nt.severity)
      nm["sinceMillis"] = Json::number(nt.sinceMillis)
      m["notice"] = Json::object(nm)
    }
    None => ()
  }
  Json::object(m)
}

///|
fn goal_to_json(g : MbtGoalStatus) -> Json {
  let m : Map[String, Json] = Map([])
  set_opt_bool(m, "active", g.active)
  set_opt_str(m, "objective", g.objective)
  set_opt_str(m, "status", g.status)
  set_opt_str(m, "updatedAt", g.updatedAt)
  set_opt_str(m, "reason", g.reason)
  set_opt_str(m, "nextAction", g.nextAction)
  set_opt_num(m, "tokensUsed", g.tokensUsed)
  set_opt_num(m, "timeUsedSeconds", g.timeUsedSeconds)
  set_opt_num(m, "iterationCount", g.iterationCount)
  set_opt_num(m, "contextUsed", g.contextUsed)
  set_opt_num(m, "toolCallCount", g.toolCallCount)
  Json::object(m)
}

///|
fn chips_to_json(list : FixedArray[MbtStatusChip]) -> Json {
  let arr : Array[Json] = []
  for c in list {
    let cm : Map[String, Json] = Map([])
    cm["id"] = Json::string(c.id)
    cm["label"] = Json::string(c.label)
    set_opt_str(cm, "value", c.value)
    set_opt_str(cm, "source", c.source)
    set_opt_num(cm, "percent", c.percent)
    set_opt_str(cm, "resetAt", c.resetAt)
    set_opt_str(cm, "parameterKind", c.parameterKind)
    arr.push(Json::object(cm))
  }
  Json::array(arr)
}

///|
fn quota_usages_to_json(list : FixedArray[MbtLlmQuotaUsage]) -> Json {
  let arr : Array[Json] = []
  for q in list {
    let qm : Map[String, Json] = Map([])
    set_opt_str(qm, "label", q.label)
    set_opt_str(qm, "window", q.window)
    set_opt_num(qm, "used", q.used)
    set_opt_num(qm, "limit", q.limit)
    set_opt_num(qm, "remaining", q.remaining)
    set_opt_num(qm, "percent", q.percent)
    set_opt_str(qm, "resetAt", q.resetAt)
    set_opt_str(qm, "scope", q.scope)
    arr.push(Json::object(qm))
  }
  Json::array(arr)
}

///|
fn usage_to_json(u : MbtLlmUsage) -> Json {
  let m : Map[String, Json] = Map([])
  set_opt_num(m, "inputTokens", u.inputTokens)
  set_opt_num(m, "outputTokens", u.outputTokens)
  set_opt_num(m, "totalTokens", u.totalTokens)
  set_opt_num(m, "contextUsedTokens", u.contextUsedTokens)
  set_opt_num(m, "contextWindowTokens", u.contextWindowTokens)
  set_opt_num(m, "contextUsagePercent", u.contextUsagePercent)
  set_opt_str(m, "quotaSource", u.quotaSource)
  set_opt_str(m, "quotaState", u.quotaState)
  set_opt_str(m, "quotaObservedAt", u.quotaObservedAt)
  match u.quotaUsages {
    Some(qu) => m["quotaUsages"] = quota_usages_to_json(qu)
    None => ()
  }
  match u.scopedQuotaUsages {
    Some(squ) => m["scopedQuotaUsages"] = quota_usages_to_json(squ)
    None => ()
  }
  match u.quotaAccount {
    Some(qa) => {
      let am : Map[String, Json] = Map([])
      set_opt_bool(am, "allowed", qa.allowed)
      set_opt_bool(am, "windowless", qa.windowless)
      match qa.credits {
        Some(cr) => {
          let crm : Map[String, Json] = Map([])
          set_opt_num(crm, "balance", cr.balance)
          set_opt_str(crm, "currency", cr.currency)
          set_opt_bool(crm, "unlimited", cr.unlimited)
          am["credits"] = Json::object(crm)
        }
        None => ()
      }
      match qa.resetCredits {
        Some(rc) => {
          let rcm : Map[String, Json] = Map([])
          rcm["availableCount"] = Json::number(rc.availableCount)
          set_opt_str(rcm, "nextExpiresAt", rc.nextExpiresAt)
          am["resetCredits"] = Json::object(rcm)
        }
        None => ()
      }
      m["quotaAccount"] = Json::object(am)
    }
    None => ()
  }
  set_opt_num(m, "cachedInputTokens", u.cachedInputTokens)
  set_opt_num(m, "cacheCreationInputTokens", u.cacheCreationInputTokens)
  set_opt_num(m, "cacheReadInputTokens", u.cacheReadInputTokens)
  set_opt_num(m, "reasoningTokens", u.reasoningTokens)
  set_opt_num(m, "toolCallCount", u.toolCallCount)
  set_opt_num(m, "costUsd", u.costUsd)
  Json::object(m)
}

///|
fn presentation_to_json(p : MbtAgentPresentation) -> Json {
  let m : Map[String, Json] = Map([])
  set_opt_str(m, "clientVersion", p.clientVersion)
  set_opt_str(m, "hostName", p.hostName)
  match p.workspace {
    Some(ws) => {
      let wm : Map[String, Json] = Map([])
      wm["machineId"] = Json::string(ws.machineId)
      wm["canonicalCwd"] = Json::string(ws.canonicalCwd)
      m["workspace"] = Json::object(wm)
    }
    None => ()
  }
  set_opt_str(m, "workspaceName", p.workspaceName)
  set_opt_str(m, "runWorktreeBaseRef", p.runWorktreeBaseRef)
  set_opt_str(m, "gitBranch", p.gitBranch)
  set_opt_str_arr(m, "capabilities", p.capabilities)
  match p.goal {
    Some(g) => m["goal"] = goal_to_json(g)
    None => ()
  }
  set_opt_str(m, "model", p.model)
  match p.models {
    Some(models) => {
      let arr : Array[Json] = []
      for mi in models {
        let mm : Map[String, Json] = Map([])
        mm["id"] = Json::string(mi.id)
        mm["model"] = Json::string(mi.model)
        set_opt_str_arr(mm, "aliases", mi.aliases)
        set_opt_str(mm, "displayName", mi.displayName)
        set_opt_str(mm, "description", mi.description)
        set_opt_bool(mm, "hidden", mi.hidden)
        set_opt_bool(mm, "isDefault", mi.isDefault)
        set_opt_str(mm, "defaultReasoningEffort", mi.defaultReasoningEffort)
        match mi.supportedReasoningEfforts {
          Some(effs) => {
            let earr : Array[Json] = []
            for ef in effs {
              let em : Map[String, Json] = Map([])
              em["reasoningEffort"] = Json::string(ef.reasoningEffort)
              set_opt_str(em, "description", ef.description)
              earr.push(Json::object(em))
            }
            mm["supportedReasoningEfforts"] = Json::array(earr)
          }
          None => ()
        }
        set_opt_str_arr(mm, "inputModalities", mi.inputModalities)
        set_opt_bool(mm, "supportsPersonality", mi.supportsPersonality)
        set_opt_str(mm, "upgrade", mi.upgrade)
        set_opt_str_arr(mm, "quotaScopes", mi.quotaScopes)
        arr.push(Json::object(mm))
      }
      m["models"] = Json::array(arr)
    }
    None => ()
  }
  set_opt_str(m, "modelsObservedAt", p.modelsObservedAt)
  set_opt_str(m, "effort", p.effort)
  set_opt_str(m, "pendingModel", p.pendingModel)
  set_opt_str(m, "pendingEffort", p.pendingEffort)
  match p.commands {
    Some(cmds) => {
      let arr : Array[Json] = []
      for cmd in cmds {
        let cm : Map[String, Json] = Map([])
        cm["token"] = Json::string(cmd.token)
        cm["label"] = Json::string(cmd.label)
        set_opt_str(cm, "description", cmd.description)
        set_opt_str(cm, "mode", cmd.mode)
        set_opt_str(cm, "argumentSource", cmd.argumentSource)
        set_opt_bool(cm, "freeform", cmd.freeform)
        arr.push(Json::object(cm))
      }
      m["commands"] = Json::array(arr)
    }
    None => ()
  }
  match p.parameters {
    Some(params) => {
      let arr : Array[Json] = []
      for pr in params {
        let pm : Map[String, Json] = Map([])
        pm["id"] = Json::string(pr.id)
        pm["label"] = Json::string(pr.label)
        set_opt_str(pm, "description", pr.description)
        set_opt_str(pm, "category", pr.category)
        set_opt_str(pm, "kind", pr.kind)
        set_opt_str_arr(pm, "options", Some(pr.options))
        match pr.choices {
          Some(chs) => {
            let carr : Array[Json] = []
            for ch in chs {
              let chm : Map[String, Json] = Map([])
              chm["value"] = Json::string(ch.value)
              set_opt_str(chm, "label", ch.label)
              set_opt_str(chm, "description", ch.description)
              carr.push(Json::object(chm))
            }
            pm["choices"] = Json::array(carr)
          }
          None => ()
        }
        set_opt_str(pm, "currentValue", pr.currentValue)
        set_opt_str(pm, "notice", pr.notice)
        set_opt_str(pm, "aliasOf", pr.aliasOf)
        arr.push(Json::object(pm))
      }
      m["parameters"] = Json::array(arr)
    }
    None => ()
  }
  set_opt_str(m, "parametersObservedAt", p.parametersObservedAt)
  match p.statusChips {
    Some(chips) => m["statusChips"] = chips_to_json(chips)
    None => ()
  }
  match p.usage {
    Some(u) => m["usage"] = usage_to_json(u)
    None => ()
  }
  set_opt_str(m, "activity", p.activity)
  set_opt_str_arr(m, "files", p.files)
  set_opt_str(m, "intent", p.intent)
  match p.runtimeState {
    Some(rs) => m["runtimeState"] = runtime_state_to_json(rs)
    None => ()
  }
  Json::object(m)
}

///|
fn message_presentation_to_json(mp : MbtAgentMessagePresentation) -> Json {
  let m : Map[String, Json] = Map([])
  match mp.goal {
    Some(g) => m["goal"] = goal_to_json(g)
    None => ()
  }
  set_opt_str(m, "gitBranch", mp.gitBranch)
  set_opt_str(m, "model", mp.model)
  set_opt_str(m, "effort", mp.effort)
  match mp.statusChips {
    Some(chips) => m["statusChips"] = chips_to_json(chips)
    None => ()
  }
  Json::object(m)
}

///|
pub fn agent_runtime_presentation_json(rawJson : String) -> String? {
  match clean_runtime_state_val(parse_wrapped_json(rawJson)) {
    Some(rs) => Some(runtime_state_to_json(rs).stringify())
    None => None
  }
}

///|
fn clean_goal_val(v : Json?) -> MbtGoalStatus? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let active = match j_prop(rec, "active") {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
  let objective = clean_text_val(j_prop(rec, "objective"), 1024)
  let status = clean_text_val(j_prop(rec, "status"), 128)
  let updated_at = clean_text_val(j_prop(rec, "updatedAt"), 64)
  let reason = clean_text_val(j_prop(rec, "reason"), 512)
  let next_action = clean_text_val(j_prop(rec, "nextAction"), 512)
  let tokens_used = clean_nonnegative_number_val(j_prop(rec, "tokensUsed"))
  let time_used = clean_nonnegative_number_val(j_prop(rec, "timeUsedSeconds"))
  let iter_count = clean_nonnegative_number_val(j_prop(rec, "iterationCount"))
  let ctx_used = clean_nonnegative_number_val(j_prop(rec, "contextUsed"))
  let tool_count = clean_nonnegative_number_val(j_prop(rec, "toolCallCount"))
  let has_any = active is Some(_) ||
    objective is Some(_) ||
    status is Some(_) ||
    updated_at is Some(_) ||
    reason is Some(_) ||
    next_action is Some(_) ||
    tokens_used is Some(_) ||
    time_used is Some(_) ||
    iter_count is Some(_) ||
    ctx_used is Some(_) ||
    tool_count is Some(_)
  if has_any {
    Some({
      active,
      objective,
      status,
      updatedAt: updated_at,
      reason,
      nextAction: next_action,
      tokensUsed: tokens_used,
      timeUsedSeconds: time_used,
      iterationCount: iter_count,
      contextUsed: ctx_used,
      toolCallCount: tool_count,
    })
  } else {
    None
  }
}

///|
fn clean_status_chips_val(v : Json?) -> FixedArray[MbtStatusChip]? {
  let arr = match v {
    Some(Array(a)) => a
    _ => return None
  }
  let seen : Map[String, Bool] = Map([])
  let chips : Array[MbtStatusChip] = []
  let limit = if arr.length() < 16 { arr.length() } else { 16 }
  for i = 0; i < limit; i = i + 1 {
    let cand = match j_record(arr[i]) {
      Some(m) => m
      None => continue
    }
    let id_opt = clean_text_val(j_prop(cand, "id"), 64)
    let label_opt = clean_text_val(j_prop(cand, "label"), 64)
    let mut chip_val = clean_text_val(j_prop(cand, "value"), 128)
    match id_opt {
      Some(id_s) =>
        if id_s.to_lower() == "model" {
          chip_val = clean_model_id_opt_str(chip_val)
        }
      None => ()
    }
    if is_default_agent_mode_chip(id_opt, chip_val) {
      continue
    }
    match id_opt {
      Some(id_s) =>
        if is_unlisted_parameter_tag(id_s) {
          continue
        }
      None => ()
    }
    let percent = clean_percent_val(j_prop(cand, "percent"))
    let (id, label) = match (id_opt, label_opt) {
      (Some(i_s), Some(l_s)) => (i_s, l_s)
      _ => continue
    }
    if chip_val is None && percent is None {
      continue
    }
    let low_id = id.to_lower()
    if seen.contains(low_id) {
      continue
    }
    seen[low_id] = true
    let source = clean_text_val(j_prop(cand, "source"), 64)
    let reset_at = clean_text_val(j_prop(cand, "resetAt"), 64)
    let param_kind = match j_prop(cand, "parameterKind") {
      Some(String(pk)) =>
        if pk == "boolean" || pk == "enum" {
          Some(pk)
        } else {
          None
        }
      _ => None
    }
    chips.push({
      id,
      label,
      value: chip_val,
      source,
      percent,
      resetAt: reset_at,
      parameterKind: param_kind,
    })
  }
  if chips.length() > 0 {
    Some(FixedArray::from_array(chips))
  } else {
    None
  }
}

///|
fn parse_quota_observed_at_val(v : Json?) -> String? {
  match v {
    Some(String(s)) =>
      if s.length() <= 40 && parse_iso_ms(s) is Some(_) {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn is_iso_currency_3(s : String) -> Bool {
  if s.length() != 3 {
    return false
  }
  for i = 0; i < 3; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c < 0x41 || c > 0x5A {
      return false
    }
  }
  true
}

///|
fn parse_llm_quota_account_val(v : Json?) -> MbtLlmQuotaAccount? {
  let row = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let credits : MbtLlmQuotaCredits? = match j_prop(row, "credits") {
    Some(cv) =>
      match j_record(cv) {
        Some(cm) => {
          let balance = clean_nonnegative_number_val(j_prop(cm, "balance"))
          let currency = match j_prop(cm, "currency") {
            Some(String(cs)) => if is_iso_currency_3(cs) { Some(cs) } else { None }
            _ => None
          }
          let unlimited = match j_prop(cm, "unlimited") {
            Some(True) => Some(true)
            _ => None
          }
          Some({ balance, currency, unlimited })
        }
        None => None
      }
    None => None
  }
  let reset_credits : MbtLlmQuotaResetCredits? = match
    j_prop(row, "resetCredits") {
    Some(rv) =>
      match j_record(rv) {
        Some(rm) =>
          match
            clean_safe_nonnegative_integer_val(j_prop(rm, "availableCount")) {
            Some(cnt) => {
              let raw_exp = match j_prop(rm, "nextExpiresAt") {
                Some(String(es)) => trim_js(es)
                _ => ""
              }
              let next_exp = if raw_exp.length() > 0 &&
                raw_exp.length() <= 40 &&
                parse_iso_ms(raw_exp) is Some(_) {
                Some(raw_exp)
              } else {
                None
              }
              Some({ availableCount: cnt, nextExpiresAt: next_exp })
            }
            None => None
          }
        None => None
      }
    None => None
  }
  let allowed = match j_prop(row, "allowed") {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
  let windowless = match (j_prop(row, "windowless"), allowed) {
    (Some(True), Some(true)) => Some(true)
    _ => None
  }
  if allowed is Some(_) ||
    windowless is Some(_) ||
    credits is Some(_) ||
    reset_credits is Some(_) {
    Some({ allowed, windowless, credits, resetCredits: reset_credits })
  } else {
    None
  }
}

///|
fn has_quota_account_balance(acc : MbtLlmQuotaAccount?) -> Bool {
  match acc {
    Some(a) =>
      match a.credits {
        Some(cr) =>
          match (cr.balance, cr.currency) {
            (Some(_), Some(cur)) => cur.length() > 0
            _ => false
          }
        None => false
      }
    None => false
  }
}

///|
fn clean_quota_usages_val(
  v : Json?,
  max_windows : Int,
) -> FixedArray[MbtLlmQuotaUsage]? {
  let arr = match v {
    Some(Array(a)) => a
    _ => return None
  }
  let quotas : Array[MbtLlmQuotaUsage] = []
  let limit = if arr.length() < max_windows { arr.length() } else { max_windows }
  for i = 0; i < limit; i = i + 1 {
    let cand = match j_record(arr[i]) {
      Some(m) => m
      None => continue
    }
    let label = clean_text_val(j_prop(cand, "label"), 64)
    let window = clean_text_val(j_prop(cand, "window"), 64)
    let reset_at = clean_text_val(j_prop(cand, "resetAt"), 64)
    let scope = clean_text_val(j_prop(cand, "scope"), 64)
    let used = clean_nonnegative_number_val(j_prop(cand, "used"))
    let lim = clean_nonnegative_number_val(j_prop(cand, "limit"))
    let rem = clean_nonnegative_number_val(j_prop(cand, "remaining"))
    let pct = clean_nonnegative_number_val(j_prop(cand, "percent"))
    let has_any = label is Some(_) ||
      window is Some(_) ||
      reset_at is Some(_) ||
      scope is Some(_) ||
      used is Some(_) ||
      lim is Some(_) ||
      rem is Some(_) ||
      pct is Some(_)
    if has_any {
      quotas.push({
        label,
        window,
        used,
        limit: lim,
        remaining: rem,
        percent: pct,
        resetAt: reset_at,
        scope,
      })
    }
  }
  if quotas.length() > 0 {
    Some(FixedArray::from_array(quotas))
  } else {
    None
  }
}

///|
fn is_usage_non_empty(u : MbtLlmUsage) -> Bool {
  u.inputTokens is Some(_) ||
  u.outputTokens is Some(_) ||
  u.totalTokens is Some(_) ||
  u.contextUsedTokens is Some(_) ||
  u.contextWindowTokens is Some(_) ||
  u.contextUsagePercent is Some(_) ||
  u.quotaSource is Some(_) ||
  u.quotaState is Some(_) ||
  u.quotaObservedAt is Some(_) ||
  u.quotaUsages is Some(_) ||
  u.scopedQuotaUsages is Some(_) ||
  u.quotaAccount is Some(_) ||
  u.cachedInputTokens is Some(_) ||
  u.cacheCreationInputTokens is Some(_) ||
  u.cacheReadInputTokens is Some(_) ||
  u.reasoningTokens is Some(_) ||
  u.toolCallCount is Some(_) ||
  u.costUsd is Some(_)
}

///|
fn clean_usage_val(v : Json?, max_quota_windows : Int) -> MbtLlmUsage? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let input_tokens = clean_nonnegative_number_val(j_prop(rec, "inputTokens"))
  let output_tokens = clean_nonnegative_number_val(j_prop(rec, "outputTokens"))
  let total_tokens = clean_nonnegative_number_val(j_prop(rec, "totalTokens"))
  let ctx_used = clean_nonnegative_number_val(j_prop(rec, "contextUsedTokens"))
  let ctx_win = clean_nonnegative_number_val(j_prop(rec, "contextWindowTokens"))
  let cached_in = clean_nonnegative_number_val(j_prop(rec, "cachedInputTokens"))
  let cache_create = clean_nonnegative_number_val(
    j_prop(rec, "cacheCreationInputTokens"),
  )
  let cache_read = clean_nonnegative_number_val(
    j_prop(rec, "cacheReadInputTokens"),
  )
  let reasoning = clean_nonnegative_number_val(j_prop(rec, "reasoningTokens"))
  let tool_calls = clean_nonnegative_number_val(j_prop(rec, "toolCallCount"))
  let ctx_pct = clean_nonnegative_number_val(j_prop(rec, "contextUsagePercent"))
  let cost_usd = clean_nonnegative_number_val(j_prop(rec, "costUsd"))
  let mut quota_source : String? = None
  let mut quota_state : String? = None
  let mut quota_observed_at : String? = None
  let mut quota_usages : FixedArray[MbtLlmQuotaUsage]? = None
  let mut scoped_quota_usages : FixedArray[MbtLlmQuotaUsage]? = None
  let mut quota_account : MbtLlmQuotaAccount? = None
  match j_prop(rec, "quotaState") {
    Some(String("unknown")) => {
      quota_state = Some("unknown")
      quota_observed_at = parse_quota_observed_at_val(
        j_prop(rec, "quotaObservedAt"),
      )
    }
    _ =>
      match j_prop(rec, "quotaSource") {
        Some(String("provider_api")) => {
          match j_prop(rec, "quotaState") {
            Some(String(qs)) =>
              if qs == "observed" || qs == "exhausted" {
                quota_state = Some(qs)
              }
            _ => ()
          }
          let qu = clean_quota_usages_val(
            j_prop(rec, "quotaUsages"),
            max_quota_windows,
          )
          let squ : FixedArray[MbtLlmQuotaUsage]? = match
            j_prop(rec, "scopedQuotaUsages") {
            Some(Array(_)) => {
              let raw_scoped = clean_quota_usages_val(
                j_prop(rec, "scopedQuotaUsages"),
                16,
              )
              let filtered : Array[MbtLlmQuotaUsage] = []
              match raw_scoped {
                Some(list) =>
                  for w in list {
                    match w.scope {
                      Some(sc) => if sc.length() > 0 { filtered.push(w) }
                      None => ()
                    }
                  }
                None => ()
              }
              Some(FixedArray::from_array(filtered))
            }
            _ => None
          }
          let qa = parse_llm_quota_account_val(j_prop(rec, "quotaAccount"))
          let has_scoped = match squ {
            Some(list) => list.length() > 0
            None => false
          }
          let qa_allowed = match qa {
            Some(a) => a.allowed == Some(true)
            None => false
          }
          if qu is Some(_) ||
            has_scoped ||
            has_quota_account_balance(qa) ||
            qa_allowed {
            quota_source = Some("provider_api")
            quota_usages = qu
            scoped_quota_usages = squ
            quota_observed_at = parse_quota_observed_at_val(
              j_prop(rec, "quotaObservedAt"),
            )
            quota_account = qa
          }
        }
        _ => ()
      }
  }
  let usage : MbtLlmUsage = {
    inputTokens: input_tokens,
    outputTokens: output_tokens,
    totalTokens: total_tokens,
    contextUsedTokens: ctx_used,
    contextWindowTokens: ctx_win,
    contextUsagePercent: ctx_pct,
    quotaSource: quota_source,
    quotaState: quota_state,
    quotaObservedAt: quota_observed_at,
    quotaUsages: quota_usages,
    scopedQuotaUsages: scoped_quota_usages,
    quotaAccount: quota_account,
    cachedInputTokens: cached_in,
    cacheCreationInputTokens: cache_create,
    cacheReadInputTokens: cache_read,
    reasoningTokens: reasoning,
    toolCallCount: tool_calls,
    costUsd: cost_usd,
  }
  if is_usage_non_empty(usage) {
    Some(usage)
  } else {
    None
  }
}

///|
fn has_provider_quota_reading(u : MbtLlmUsage?) -> Bool {
  match u {
    Some(usage) =>
      if usage.quotaSource == Some("provider_api") {
        let has_qu = match usage.quotaUsages {
          Some(l) => l.length() > 0
          None => false
        }
        let has_squ = match usage.scopedQuotaUsages {
          Some(l) => l.length() > 0
          None => false
        }
        let qa_allowed = match usage.quotaAccount {
          Some(a) => a.allowed == Some(true)
          None => false
        }
        has_qu ||
        has_squ ||
        qa_allowed ||
        has_quota_account_balance(usage.quotaAccount)
      } else {
        false
      }
    None => false
  }
}

///|
fn local_llm_usage(u : MbtLlmUsage?) -> MbtLlmUsage? {
  match u {
    Some(usage) => {
      let local_only : MbtLlmUsage = {
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
        contextUsedTokens: usage.contextUsedTokens,
        contextWindowTokens: usage.contextWindowTokens,
        contextUsagePercent: usage.contextUsagePercent,
        quotaSource: None,
        quotaState: None,
        quotaObservedAt: None,
        quotaUsages: None,
        scopedQuotaUsages: None,
        quotaAccount: None,
        cachedInputTokens: usage.cachedInputTokens,
        cacheCreationInputTokens: usage.cacheCreationInputTokens,
        cacheReadInputTokens: usage.cacheReadInputTokens,
        reasoningTokens: usage.reasoningTokens,
        toolCallCount: usage.toolCallCount,
        costUsd: usage.costUsd,
      }
      if is_usage_non_empty(local_only) {
        Some(local_only)
      } else {
        None
      }
    }
    None => None
  }
}

///|
fn without_untrusted_quota_usage(u : MbtLlmUsage?) -> MbtLlmUsage? {
  match u {
    Some(_) =>
      if has_provider_quota_reading(u) {
        u
      } else {
        local_llm_usage(u)
      }
    None => None
  }
}

///|
fn or_double(patch : Double?, base : Double?) -> Double? {
  match patch {
    Some(v) => Some(v)
    None => base
  }
}

///|
fn or_str(patch : String?, base : String?) -> String? {
  match patch {
    Some(v) => Some(v)
    None => base
  }
}

///|
fn overlay_usage(base : MbtLlmUsage, patch : MbtLlmUsage) -> MbtLlmUsage {
  {
    inputTokens: or_double(patch.inputTokens, base.inputTokens),
    outputTokens: or_double(patch.outputTokens, base.outputTokens),
    totalTokens: or_double(patch.totalTokens, base.totalTokens),
    contextUsedTokens: or_double(
      patch.contextUsedTokens,
      base.contextUsedTokens,
    ),
    contextWindowTokens: or_double(
      patch.contextWindowTokens,
      base.contextWindowTokens,
    ),
    contextUsagePercent: or_double(
      patch.contextUsagePercent,
      base.contextUsagePercent,
    ),
    quotaSource: or_str(patch.quotaSource, base.quotaSource),
    quotaState: or_str(patch.quotaState, base.quotaState),
    quotaObservedAt: or_str(patch.quotaObservedAt, base.quotaObservedAt),
    quotaUsages: match patch.quotaUsages {
      Some(v) => Some(v)
      None => base.quotaUsages
    },
    scopedQuotaUsages: match patch.scopedQuotaUsages {
      Some(v) => Some(v)
      None => base.scopedQuotaUsages
    },
    quotaAccount: match patch.quotaAccount {
      Some(v) => Some(v)
      None => base.quotaAccount
    },
    cachedInputTokens: or_double(
      patch.cachedInputTokens,
      base.cachedInputTokens,
    ),
    cacheCreationInputTokens: or_double(
      patch.cacheCreationInputTokens,
      base.cacheCreationInputTokens,
    ),
    cacheReadInputTokens: or_double(
      patch.cacheReadInputTokens,
      base.cacheReadInputTokens,
    ),
    reasoningTokens: or_double(patch.reasoningTokens, base.reasoningTokens),
    toolCallCount: or_double(patch.toolCallCount, base.toolCallCount),
    costUsd: or_double(patch.costUsd, base.costUsd),
  }
}

///|
fn merge_usage_preferring_quotas(
  current_in : MbtLlmUsage?,
  incoming_in : MbtLlmUsage?,
) -> MbtLlmUsage? {
  let current = without_untrusted_quota_usage(current_in)
  let incoming = without_untrusted_quota_usage(incoming_in)
  let inc = match incoming {
    Some(u) => if is_usage_non_empty(u) { u } else { return current }
    None => return current
  }
  let cur = match current {
    Some(u) => u
    None => return Some(inc)
  }
  if has_provider_quota_reading(Some(inc)) {
    let prev_ms = match cur.quotaObservedAt {
      Some(s) => parse_iso_ms(s)
      None => None
    }
    let inc_ms = match inc.quotaObservedAt {
      Some(s) => parse_iso_ms(s)
      None => None
    }
    match (prev_ms, inc_ms) {
      (Some(p_t), Some(i_t)) =>
        if i_t < p_t {
          return match local_llm_usage(Some(inc)) {
            Some(loc) => Some(overlay_usage(cur, loc))
            None => Some(cur)
          }
        }
      _ => ()
    }
    let rest : MbtLlmUsage = {
      inputTokens: cur.inputTokens,
      outputTokens: cur.outputTokens,
      totalTokens: cur.totalTokens,
      contextUsedTokens: cur.contextUsedTokens,
      contextWindowTokens: cur.contextWindowTokens,
      contextUsagePercent: cur.contextUsagePercent,
      quotaSource: cur.quotaSource,
      quotaState: cur.quotaState,
      quotaObservedAt: None,
      quotaUsages: cur.quotaUsages,
      scopedQuotaUsages: None,
      quotaAccount: cur.quotaAccount,
      cachedInputTokens: cur.cachedInputTokens,
      cacheCreationInputTokens: cur.cacheCreationInputTokens,
      cacheReadInputTokens: cur.cacheReadInputTokens,
      reasoningTokens: cur.reasoningTokens,
      toolCallCount: cur.toolCallCount,
      costUsd: cur.costUsd,
    }
    let merged = overlay_usage(rest, inc)
    return Some({
      inputTokens: merged.inputTokens,
      outputTokens: merged.outputTokens,
      totalTokens: merged.totalTokens,
      contextUsedTokens: merged.contextUsedTokens,
      contextWindowTokens: merged.contextWindowTokens,
      contextUsagePercent: merged.contextUsagePercent,
      quotaSource: merged.quotaSource,
      quotaState: merged.quotaState,
      quotaObservedAt: inc.quotaObservedAt,
      quotaUsages: merged.quotaUsages,
      scopedQuotaUsages: merged.scopedQuotaUsages,
      quotaAccount: merged.quotaAccount,
      cachedInputTokens: merged.cachedInputTokens,
      cacheCreationInputTokens: merged.cacheCreationInputTokens,
      cacheReadInputTokens: merged.cacheReadInputTokens,
      reasoningTokens: merged.reasoningTokens,
      toolCallCount: merged.toolCallCount,
      costUsd: merged.costUsd,
    })
  }
  let cur_has_qu = match cur.quotaUsages {
    Some(l) => l.length() > 0
    None => false
  }
  let merged = overlay_usage(cur, inc)
  if cur_has_qu {
    Some({
      inputTokens: merged.inputTokens,
      outputTokens: merged.outputTokens,
      totalTokens: merged.totalTokens,
      contextUsedTokens: merged.contextUsedTokens,
      contextWindowTokens: merged.contextWindowTokens,
      contextUsagePercent: merged.contextUsagePercent,
      quotaSource: merged.quotaSource,
      quotaState: merged.quotaState,
      quotaObservedAt: merged.quotaObservedAt,
      quotaUsages: cur.quotaUsages,
      scopedQuotaUsages: merged.scopedQuotaUsages,
      quotaAccount: merged.quotaAccount,
      cachedInputTokens: merged.cachedInputTokens,
      cacheCreationInputTokens: merged.cacheCreationInputTokens,
      cacheReadInputTokens: merged.cacheReadInputTokens,
      reasoningTokens: merged.reasoningTokens,
      toolCallCount: merged.toolCallCount,
      costUsd: merged.costUsd,
    })
  } else {
    Some(merged)
  }
}

///|
pub fn agent_model_label(
  model : String,
  hasModels : Bool,
  models : FixedArray[MbtModelLabelEntry],
  existingLabel : String?,
) -> String {
  if hasModels {
    for item in models {
      if item.id == model {
        match item.displayName {
          Some(dn) => {
            let t = trim_js(dn)
            if t.length() > 0 {
              return t
            } else {
              return model
            }
          }
          None => return model
        }
      }
    }
    return model
  }
  match existingLabel {
    Some(el) => {
      let t = trim_js(el)
      if t.length() > 0 {
        t
      } else {
        model
      }
    }
    None => model
  }
}

///|
fn agent_model_label_from_catalog(
  model : String,
  models : FixedArray[MbtAgentModelInfo]?,
  existing_label : String?,
) -> String {
  match models {
    Some(list) => {
      for item in list {
        if item.id == model {
          match item.displayName {
            Some(dn) => {
              let t = trim_js(dn)
              if t.length() > 0 {
                return t
              } else {
                return model
              }
            }
            None => return model
          }
        }
      }
      model
    }
    None =>
      match existing_label {
        Some(el) => {
          let t = trim_js(el)
          if t.length() > 0 {
            t
          } else {
            model
          }
        }
        None => model
      }
  }
}

///|
fn model_chip_label(chips : FixedArray[MbtStatusChip]?) -> String? {
  match chips {
    Some(list) => {
      for chip in list {
        if chip.id.to_lower() == "model" {
          return chip.value
        }
      }
      None
    }
    None => None
  }
}

///|
fn status_chips_from_model_effort(
  model : String?,
  effort : String?,
  existing : FixedArray[MbtStatusChip]?,
  models : FixedArray[MbtAgentModelInfo]?,
  keep_existing_model_label : Bool,
  fallback_model_label : String?,
  max_chips : Int,
) -> FixedArray[MbtStatusChip]? {
  let mut existing_model : MbtStatusChip? = None
  let mut existing_effort : MbtStatusChip? = None
  match existing {
    Some(list) =>
      for chip in list {
        let low = chip.id.to_lower()
        if low == "model" && existing_model is None {
          existing_model = Some(chip)
        } else if low == "effort" && existing_effort is None {
          existing_effort = Some(chip)
        }
      }
    None => ()
  }
  let retained_label : String? = if keep_existing_model_label {
    match fallback_model_label {
      Some(fl) => Some(fl)
      None =>
        match existing_model {
          Some(em) => em.value
          None => None
        }
    }
  } else {
    None
  }
  let built_ins : Array[MbtStatusChip] = []
  match model {
    Some(m) =>
      if m.length() > 0 {
        let lbl = match existing_model {
          Some(em) => if em.label.length() > 0 { em.label } else { "Model" }
          None => "Model"
        }
        let val = slice_str(
          agent_model_label_from_catalog(m, models, retained_label),
          0,
          128,
        )
        built_ins.push({
          id: "model",
          label: lbl,
          value: Some(val),
          source: match existing_model {
            Some(em) => em.source
            None => None
          },
          percent: match existing_model {
            Some(em) => em.percent
            None => None
          },
          resetAt: match existing_model {
            Some(em) => em.resetAt
            None => None
          },
          parameterKind: match existing_model {
            Some(em) => em.parameterKind
            None => None
          },
        })
      }
    None => ()
  }
  match effort {
    Some(e) =>
      if e.length() > 0 {
        let lbl = match existing_effort {
          Some(ee) => if ee.label.length() > 0 { ee.label } else { "Effort" }
          None => "Effort"
        }
        built_ins.push({
          id: "effort",
          label: lbl,
          value: Some(e),
          source: match existing_effort {
            Some(ee) => ee.source
            None => None
          },
          percent: match existing_effort {
            Some(ee) => ee.percent
            None => None
          },
          resetAt: match existing_effort {
            Some(ee) => ee.resetAt
            None => None
          },
          parameterKind: match existing_effort {
            Some(ee) => ee.parameterKind
            None => None
          },
        })
      }
    None => ()
  }
  let raw_limit = max_chips - built_ins.length()
  let dynamic_limit = if raw_limit > 0 { raw_limit } else { 0 }
  let chips : Array[MbtStatusChip] = []
  match existing {
    Some(list) =>
      for chip in list {
        if chips.length() >= dynamic_limit {
          break
        }
        let low = chip.id.to_lower()
        if low != "model" && low != "effort" {
          chips.push(chip)
        }
      }
    None => ()
  }
  for bi in built_ins {
    chips.push(bi)
  }
  if chips.length() > 0 {
    Some(FixedArray::from_array(chips))
  } else {
    None
  }
}

///|
fn without_quota_meter_chips(
  chips : FixedArray[MbtStatusChip]?,
) -> FixedArray[MbtStatusChip]? {
  match chips {
    Some(list) => {
      let out : Array[MbtStatusChip] = []
      for chip in list {
        if !str_starts_with(chip.id.to_lower(), "quota:") {
          out.push(chip)
        }
      }
      if out.length() > 0 {
        Some(FixedArray::from_array(out))
      } else {
        None
      }
    }
    None => None
  }
}

///|
fn without_stale_usage_meter_chips(
  chips : FixedArray[MbtStatusChip]?,
  usage : MbtLlmUsage?,
  clear_all : Bool,
) -> FixedArray[MbtStatusChip]? {
  let has_quota = match usage {
    Some(u) =>
      match u.quotaUsages {
        Some(l) => l.length() > 0
        None => false
      }
    None => false
  }
  let has_ctx = match usage {
    Some(u) =>
      u.contextUsagePercent is Some(_) ||
      (u.contextUsedTokens is Some(_) && u.contextWindowTokens is Some(_))
    None => false
  }
  let refresh_quota = clear_all || has_quota
  let refresh_ctx = clear_all || has_ctx
  match chips {
    Some(list) => {
      if list.length() == 0 || (!refresh_quota && !refresh_ctx) {
        return chips
      }
      let out : Array[MbtStatusChip] = []
      for chip in list {
        let low = chip.id.to_lower()
        let drop_q = refresh_quota && str_starts_with(low, "quota:")
        let drop_c = refresh_ctx && low == "ctx"
        if !drop_q && !drop_c {
          out.push(chip)
        }
      }
      if out.length() > 0 {
        Some(FixedArray::from_array(out))
      } else {
        None
      }
    }
    None => None
  }
}

///|
fn is_param_shown(param : MbtHarnessParameter) -> Bool {
  match param.currentValue {
    Some(cv) => {
      let kind = infer_harness_param_kind(param.kind, param.options)
      kind == "enum" || is_affirmative_option(cv)
    }
    None => false
  }
}

///|
fn with_parameter_chips(
  parameters : FixedArray[MbtHarnessParameter]?,
  chips : FixedArray[MbtStatusChip]?,
  previous_raw_chips : Json?,
) -> FixedArray[MbtStatusChip]? {
  let base : Array[MbtStatusChip] = []
  let taken : Map[String, Bool] = Map([])
  match chips {
    Some(list) =>
      for chip in list {
        if !str_starts_with(chip.id, parameter_tag_prefix) {
          base.push(chip)
          taken[chip.id.to_lower()] = true
        }
      }
    None => ()
  }
  let derived : Array[MbtStatusChip] = []
  match parameters {
    None =>
      match previous_raw_chips {
        Some(Array(prev_arr)) =>
          for prev_el in prev_arr {
            match j_record(prev_el) {
              Some(pm) =>
                match j_prop(pm, "id") {
                  Some(String(pid)) =>
                    if str_starts_with(pid, parameter_tag_prefix) &&
                      !is_unlisted_parameter_tag(pid) {
                      let lbl = match j_prop(pm, "label") {
                        Some(String(ls)) => ls
                        _ => ""
                      }
                      let val = match j_prop(pm, "value") {
                        Some(String(vs)) => Some(vs)
                        _ => None
                      }
                      let src = match j_prop(pm, "source") {
                        Some(String(ss)) => Some(ss)
                        _ => None
                      }
                      let pct = clean_percent_val(j_prop(pm, "percent"))
                      let rst = match j_prop(pm, "resetAt") {
                        Some(String(rs)) => Some(rs)
                        _ => None
                      }
                      let pk = match j_prop(pm, "parameterKind") {
                        Some(String(pks)) =>
                          if pks == "boolean" || pks == "enum" {
                            Some(pks)
                          } else {
                            None
                          }
                        _ => None
                      }
                      derived.push({
                        id: pid,
                        label: lbl,
                        value: val,
                        source: src,
                        percent: pct,
                        resetAt: rst,
                        parameterKind: pk,
                      })
                    }
                  _ => ()
                }
              None => ()
            }
          }
        _ => ()
      }
    Some(param_list) => {
      let covered : Map[String, Bool] = Map([])
      for p in param_list {
        match p.aliasOf {
          Some(target) =>
            if parameter_tag_rule_for(p.id) is Some(_) && is_param_shown(p) {
              covered[target] = true
            }
          None => ()
        }
      }
      let keys : Map[String, Bool] = Map([])
      for p in param_list {
        match parameter_tag_rule_for(p.id) {
          Some((rule_key, rule_label)) => {
            if keys.contains(rule_key) ||
              taken.contains(rule_key) ||
              covered.contains(p.id) ||
              !is_param_shown(p) {
              continue
            }
            keys[rule_key] = true
            let kind = infer_harness_param_kind(p.kind, p.options)
            let cv = match p.currentValue {
              Some(v) => v
              None => continue
            }
            let val = if kind == "boolean" {
              rule_label
            } else {
              harness_param_value_label(p, cv)
            }
            let qualified = match p.notice {
              Some(n) => val + " · " + n
              None => val
            }
            derived.push({
              id: parameter_tag_prefix + rule_key,
              label: rule_label,
              value: Some(slice_str(qualified, 0, 128)),
              source: None,
              percent: None,
              resetAt: None,
              parameterKind: Some(kind),
            })
          }
          None => ()
        }
      }
    }
  }
  let combined : Array[MbtStatusChip] = []
  for c in base {
    if combined.length() >= 16 {
      break
    }
    combined.push(c)
  }
  for c in derived {
    if combined.length() >= 16 {
      break
    }
    combined.push(c)
  }
  if combined.length() > 0 {
    Some(FixedArray::from_array(combined))
  } else {
    None
  }
}

///|
fn observed_at_val(v : Json?) -> String? {
  match v {
    Some(String(s)) =>
      match parse_iso_ms(s) {
        Some(ms) => Some(format_iso_ms(ms))
        None => None
      }
    _ => None
  }
}

///|
fn normalize_durable_from_map(
  rec : Map[String, Json],
  max_chips : Int,
  max_quota_windows : Int,
) -> MbtAgentPresentation {
  let model = clean_model_id_val(j_prop(rec, "model"))
  let effort = clean_text_val(j_prop(rec, "effort"), 64)
  let models = clean_model_catalog_val(j_prop(rec, "models"))
  let raw_chips = clean_status_chips_val(j_prop(rec, "statusChips"))
  let status_chips = without_quota_meter_chips(
    status_chips_from_model_effort(
      model, effort, raw_chips, models, true, None, max_chips,
    ),
  )
  {
    clientVersion: clean_text_val(j_prop(rec, "clientVersion"), 64),
    hostName: clean_text_val(j_prop(rec, "hostName"), 256),
    workspace: clean_workspace_ref_val(j_prop(rec, "workspace")),
    workspaceName: clean_text_val(j_prop(rec, "workspaceName"), 256),
    runWorktreeBaseRef: clean_text_val(j_prop(rec, "runWorktreeBaseRef"), 256),
    gitBranch: clean_text_val(j_prop(rec, "gitBranch"), 256),
    capabilities: clean_agent_capabilities_val(j_prop(rec, "capabilities")),
    goal: clean_goal_val(j_prop(rec, "goal")),
    model,
    models,
    modelsObservedAt: observed_at_val(j_prop(rec, "modelsObservedAt")),
    effort,
    pendingModel: clean_model_id_val(j_prop(rec, "pendingModel")),
    pendingEffort: clean_text_val(j_prop(rec, "pendingEffort"), 64),
    commands: clean_commands_val(j_prop(rec, "commands")),
    parameters: clean_parameters_val(j_prop(rec, "parameters")),
    parametersObservedAt: observed_at_val(j_prop(rec, "parametersObservedAt")),
    statusChips: status_chips,
    usage: clean_usage_val(j_prop(rec, "usage"), max_quota_windows),
    activity: None,
    files: None,
    intent: None,
    runtimeState: None,
  }
}

///|
fn is_presentation_non_empty(p : MbtAgentPresentation) -> Bool {
  p.clientVersion is Some(_) ||
  p.hostName is Some(_) ||
  p.workspace is Some(_) ||
  p.workspaceName is Some(_) ||
  p.runWorktreeBaseRef is Some(_) ||
  p.gitBranch is Some(_) ||
  p.capabilities is Some(_) ||
  p.goal is Some(_) ||
  p.model is Some(_) ||
  p.models is Some(_) ||
  p.modelsObservedAt is Some(_) ||
  p.effort is Some(_) ||
  p.pendingModel is Some(_) ||
  p.pendingEffort is Some(_) ||
  p.commands is Some(_) ||
  p.parameters is Some(_) ||
  p.parametersObservedAt is Some(_) ||
  p.statusChips is Some(_) ||
  p.usage is Some(_) ||
  p.activity is Some(_) ||
  p.files is Some(_) ||
  p.intent is Some(_) ||
  p.runtimeState is Some(_)
}

///|
fn sanitize_presentation_from_json(
  v : Json?,
  max_quota_windows : Int,
) -> MbtAgentPresentation? {
  let rec = match v {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  for k, _ in rec {
    if !is_presentation_key(k) {
      return None
    }
  }
  let durable = normalize_durable_from_map(rec, 16, max_quota_windows)
  let full : MbtAgentPresentation = {
    clientVersion: durable.clientVersion,
    hostName: durable.hostName,
    workspace: durable.workspace,
    workspaceName: durable.workspaceName,
    runWorktreeBaseRef: durable.runWorktreeBaseRef,
    gitBranch: durable.gitBranch,
    capabilities: durable.capabilities,
    goal: durable.goal,
    model: durable.model,
    models: durable.models,
    modelsObservedAt: durable.modelsObservedAt,
    effort: durable.effort,
    pendingModel: durable.pendingModel,
    pendingEffort: durable.pendingEffort,
    commands: durable.commands,
    parameters: durable.parameters,
    parametersObservedAt: durable.parametersObservedAt,
    statusChips: durable.statusChips,
    usage: durable.usage,
    activity: clean_text_val(j_prop(rec, "activity"), 512),
    files: clean_text_list_val(j_prop(rec, "files"), Some(64), 512),
    intent: clean_text_val(j_prop(rec, "intent"), 512),
    runtimeState: clean_runtime_state_val(j_prop(rec, "runtimeState")),
  }
  if is_presentation_non_empty(full) {
    Some(full)
  } else {
    None
  }
}

///|
pub fn normalize_agent_instance_durable_presentation_json(
  inputJson : String,
) -> String {
  let rec = match parse_wrapped_json(inputJson) {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => Map([])
      }
    None => Map([])
  }
  presentation_to_json(normalize_durable_from_map(rec, 16, 16)).stringify()
}

///|
pub fn sanitize_agent_instance_presentation_json(
  valueJson : String,
) -> String? {
  match sanitize_presentation_from_json(parse_wrapped_json(valueJson), 16) {
    Some(p) => Some(presentation_to_json(p).stringify())
    None => None
  }
}

///|
pub fn initial_agent_instance_presentation_json(
  messageJson : String,
  runMetadataJson : String,
  hasWorkspace : Bool,
  workspaceJson : String,
) -> String? {
  let msg = match parse_wrapped_json(messageJson) {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => Map([])
      }
    None => Map([])
  }
  let metadata : Map[String, Json] = Map([])
  match parse_wrapped_json(runMetadataJson) {
    Some(jv) =>
      match j_record(jv) {
        Some(rm) =>
          for k, val in rm {
            metadata[k] = val
          }
        None => ()
      }
    None => ()
  }
  match j_prop(msg, "runContext") {
    Some(rcv) =>
      match j_record(rcv) {
        Some(rcm) =>
          for k, val in rcm {
            metadata[k] = val
          }
        None => ()
      }
    None => ()
  }
  let runtime = match j_prop(msg, "runtime") {
    Some(rtv) =>
      match j_record(rtv) {
        Some(rtm) => rtm
        None => Map([])
      }
    None => Map([])
  }
  let client_ver_json = match j_prop(runtime, "clientVersion") {
    Some(Null) | None => j_prop(metadata, "clientVersion")
    Some(v) => Some(v)
  }
  let host_name_json = match j_prop(metadata, "hostName") {
    Some(Null) | None => j_prop(metadata, "hostname")
    Some(v) => Some(v)
  }
  let ws_from_input : Json? = if hasWorkspace {
    parse_wrapped_json(workspaceJson)
  } else {
    None
  }
  let workspace_val : Json? = match ws_from_input {
    Some(Null) | None =>
      match
        (
          j_prop(metadata, "workspaceMachineId"),
          j_prop(metadata, "workspaceCwd"),
        ) {
        (Some(String(mid)), Some(String(cwd))) => {
          let wm : Map[String, Json] = Map([])
          wm["machineId"] = Json::string(mid)
          wm["canonicalCwd"] = Json::string(cwd)
          Some(Json::object(wm))
        }
        _ => None
      }
    Some(w) => Some(w)
  }
  let synth : Map[String, Json] = Map([])
  match client_ver_json {
    Some(v) => synth["clientVersion"] = v
    None => ()
  }
  match host_name_json {
    Some(v) => synth["hostName"] = v
    None => ()
  }
  match workspace_val {
    Some(v) => synth["workspace"] = v
    None => ()
  }
  match j_prop(metadata, "workspaceName") {
    Some(v) => synth["workspaceName"] = v
    None => ()
  }
  match j_prop(metadata, "runWorktreeBaseRef") {
    Some(v) => synth["runWorktreeBaseRef"] = v
    None => ()
  }
  match j_prop(metadata, "gitBranch") {
    Some(v) => synth["gitBranch"] = v
    None => ()
  }
  match j_prop(runtime, "capabilities") {
    Some(v) => synth["capabilities"] = v
    None => ()
  }
  match sanitize_presentation_from_json(Some(Json::object(synth)), 16) {
    Some(p) => Some(presentation_to_json(p).stringify())
    None => None
  }
}

///|
pub fn agent_message_presentation_json(presentationJson : String) -> String? {
  let canonical = match
    sanitize_presentation_from_json(parse_wrapped_json(presentationJson), 16) {
    Some(c) => c
    None => return None
  }
  let chips = match canonical.statusChips {
    Some(list) => if list.length() > 0 { Some(list) } else { None }
    None => None
  }
  let has_any = canonical.goal is Some(_) ||
    canonical.gitBranch is Some(_) ||
    canonical.model is Some(_) ||
    canonical.effort is Some(_) ||
    chips is Some(_)
  if has_any {
    Some(
      message_presentation_to_json({
        goal: canonical.goal,
        gitBranch: canonical.gitBranch,
        model: canonical.model,
        effort: canonical.effort,
        statusChips: chips,
      }).stringify(),
    )
  } else {
    None
  }
}

///|
pub fn compact_agent_instance_presentation_for_hibernation_json(
  presentationJson : String,
) -> String? {
  let rec = match parse_wrapped_json(presentationJson) {
    Some(jv) =>
      match j_record(jv) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let compact_chips = status_chips_from_model_effort(
    clean_model_id_val(j_prop(rec, "model")),
    clean_text_val(j_prop(rec, "effort"), 64),
    clean_status_chips_val(j_prop(rec, "statusChips")),
    clean_model_catalog_val(j_prop(rec, "models")),
    true,
    None,
    8,
  )
  let synth : Map[String, Json] = Map([])
  match j_prop(rec, "parameters") {
    Some(Array(pa)) =>
      if pa.length() == 0 {
        synth["parameters"] = Json::array([])
        match j_prop(rec, "parametersObservedAt") {
          Some(poa) => synth["parametersObservedAt"] = poa
          None => ()
        }
      }
    _ => ()
  }
  let copied_keys = [
    "clientVersion", "hostName", "workspace", "workspaceName", "runWorktreeBaseRef",
    "activity", "intent", "gitBranch", "runtimeState", "goal", "model", "effort",
    "usage",
  ]
  for k in copied_keys {
    match j_prop(rec, k) {
      Some(v) => synth[k] = v
      None => ()
    }
  }
  let base_opt = sanitize_presentation_from_json(Some(Json::object(synth)), 8)
  let final_chips = without_quota_meter_chips(compact_chips)
  let out_opt : MbtAgentPresentation? = match (base_opt, final_chips) {
    (None, None) => None
    (Some(base), _) => {
      let merged_chips = without_quota_meter_chips(
        status_chips_from_model_effort(
          base.model,
          base.effort,
          final_chips,
          None,
          true,
          None,
          8,
        ),
      )
      let res : MbtAgentPresentation = {
        clientVersion: base.clientVersion,
        hostName: base.hostName,
        workspace: base.workspace,
        workspaceName: base.workspaceName,
        runWorktreeBaseRef: base.runWorktreeBaseRef,
        gitBranch: base.gitBranch,
        capabilities: base.capabilities,
        goal: base.goal,
        model: base.model,
        models: base.models,
        modelsObservedAt: base.modelsObservedAt,
        effort: base.effort,
        pendingModel: base.pendingModel,
        pendingEffort: base.pendingEffort,
        commands: base.commands,
        parameters: base.parameters,
        parametersObservedAt: base.parametersObservedAt,
        statusChips: merged_chips,
        usage: base.usage,
        activity: base.activity,
        files: base.files,
        intent: base.intent,
        runtimeState: base.runtimeState,
      }
      if is_presentation_non_empty(res) {
        Some(res)
      } else {
        None
      }
    }
    (None, Some(chips)) =>
      Some({
        clientVersion: None,
        hostName: None,
        workspace: None,
        workspaceName: None,
        runWorktreeBaseRef: None,
        gitBranch: None,
        capabilities: None,
        goal: None,
        model: None,
        models: None,
        modelsObservedAt: None,
        effort: None,
        pendingModel: None,
        pendingEffort: None,
        commands: None,
        parameters: None,
        parametersObservedAt: None,
        statusChips: Some(chips),
        usage: None,
        activity: None,
        files: None,
        intent: None,
        runtimeState: None,
      })
  }
  match out_opt {
    Some(p) => Some(presentation_to_json(p).stringify())
    None => None
  }
}

///|
let synthetic_model_name : String = "<synthetic>"

///|
pub fn merge_agent_instance_presentation_json(
  currentJson : String,
  updateJson : String,
  nowIso : String,
) -> String? {
  let current_val = parse_wrapped_json(currentJson)
  let current_raw_chips : Json? = match current_val {
    Some(cv) =>
      match j_record(cv) {
        Some(cm) => j_prop(cm, "statusChips")
        None => None
      }
    None => None
  }
  let sanitized_cur = sanitize_presentation_from_json(current_val, 16)
  let mut client_version = match sanitized_cur {
    Some(c) => c.clientVersion
    None => None
  }
  let mut host_name = match sanitized_cur {
    Some(c) => c.hostName
    None => None
  }
  let mut workspace = match sanitized_cur {
    Some(c) => c.workspace
    None => None
  }
  let mut workspace_name = match sanitized_cur {
    Some(c) => c.workspaceName
    None => None
  }
  let mut run_worktree_base_ref = match sanitized_cur {
    Some(c) => c.runWorktreeBaseRef
    None => None
  }
  let mut git_branch = match sanitized_cur {
    Some(c) => c.gitBranch
    None => None
  }
  let mut capabilities = match sanitized_cur {
    Some(c) => c.capabilities
    None => None
  }
  let mut goal = match sanitized_cur {
    Some(c) => c.goal
    None => None
  }
  let mut model = match sanitized_cur {
    Some(c) => c.model
    None => None
  }
  let mut models = match sanitized_cur {
    Some(c) => c.models
    None => None
  }
  let mut models_observed_at = match sanitized_cur {
    Some(c) => c.modelsObservedAt
    None => None
  }
  let mut effort = match sanitized_cur {
    Some(c) => c.effort
    None => None
  }
  let mut pending_model = match sanitized_cur {
    Some(c) => c.pendingModel
    None => None
  }
  let mut pending_effort = match sanitized_cur {
    Some(c) => c.pendingEffort
    None => None
  }
  let mut commands = match sanitized_cur {
    Some(c) => c.commands
    None => None
  }
  let mut parameters = match sanitized_cur {
    Some(c) => c.parameters
    None => None
  }
  let mut parameters_observed_at = match sanitized_cur {
    Some(c) => c.parametersObservedAt
    None => None
  }
  let mut status_chips = match sanitized_cur {
    Some(c) => c.statusChips
    None => None
  }
  let mut usage = match sanitized_cur {
    Some(c) => c.usage
    None => None
  }
  let mut activity = match sanitized_cur {
    Some(c) => c.activity
    None => None
  }
  let mut files = match sanitized_cur {
    Some(c) => c.files
    None => None
  }
  let mut intent = match sanitized_cur {
    Some(c) => c.intent
    None => None
  }
  let mut runtime_state = match sanitized_cur {
    Some(c) => c.runtimeState
    None => None
  }

  let upd = match parse_wrapped_json(updateJson) {
    Some(uv) =>
      match j_record(uv) {
        Some(m) => m
        None => Map([])
      }
    None => Map([])
  }

  if upd.contains("activity") {
    activity = clean_text_val(j_prop(upd, "activity"), 512)
  }
  if upd.contains("files") {
    files = clean_text_list_val(j_prop(upd, "files"), Some(64), 512)
  }
  if upd.contains("intent") {
    intent = clean_text_val(j_prop(upd, "intent"), 512)
  }
  if upd.contains("gitBranch") {
    git_branch = clean_text_val(j_prop(upd, "gitBranch"), 256)
  }
  if upd.contains("runtimeState") {
    runtime_state = clean_runtime_state_val(j_prop(upd, "runtimeState"))
  } else {
    match j_prop(upd, "status") {
      Some(String(st)) =>
        if st.length() > 0 && st != "busy" {
          runtime_state = None
        }
      _ => ()
    }
  }
  if upd.contains("capabilities") {
    capabilities = clean_agent_capabilities_val(j_prop(upd, "capabilities"))
  }
  if upd.contains("goal") {
    goal = match j_prop(upd, "goal") {
      Some(Null) => None
      other => clean_goal_val(other)
    }
  }
  let previous_model = model
  let previous_model_label = model_chip_label(status_chips)
  let mut model_changed = false
  let is_synthetic_model = match j_prop(upd, "model") {
    Some(String(ms)) => ms == synthetic_model_name
    _ => false
  }
  if upd.contains("model") && !is_synthetic_model {
    let next_model = clean_model_id_val(j_prop(upd, "model"))
    model_changed = next_model != previous_model
    if model_changed && !upd.contains("parameters") && parameters is Some(_) {
      parameters = Some([])
      parameters_observed_at = Some(nowIso)
    }
    model = next_model
  }
  if upd.contains("models") {
    let next_models = clean_model_catalog_val(j_prop(upd, "models"))
    models = next_models
    models_observed_at = match next_models {
      Some(list) => if list.length() > 0 { Some(nowIso) } else { None }
      None => None
    }
  }
  if upd.contains("effort") {
    effort = clean_text_val(j_prop(upd, "effort"), 64)
  }
  if upd.contains("pendingModel") {
    pending_model = match j_prop(upd, "pendingModel") {
      Some(Null) => None
      other => clean_model_id_val(other)
    }
  }
  if upd.contains("pendingEffort") {
    pending_effort = match j_prop(upd, "pendingEffort") {
      Some(Null) => None
      other => clean_text_val(other, 64)
    }
  }
  if upd.contains("parameters") {
    let next_params = match clean_parameters_val(j_prop(upd, "parameters")) {
      Some(list) => list
      None => []
    }
    parameters = Some(next_params)
    parameters_observed_at = Some(nowIso)
  }
  if upd.contains("commands") {
    commands = clean_commands_val(j_prop(upd, "commands"))
  }
  if upd.contains("statusChips") {
    let incoming_chips = clean_status_chips_val(j_prop(upd, "statusChips"))
    let incoming_model_label = model_chip_label(incoming_chips)
    let fallback_model_label = match (!model_changed, previous_model_label) {
      (true, Some(pml)) =>
        match incoming_model_label {
          None => Some(pml)
          Some(iml) =>
            if Some(iml) == model {
              Some(pml)
            } else {
              incoming_model_label
            }
        }
      _ => incoming_model_label
    }
    status_chips = status_chips_from_model_effort(
      model, effort, incoming_chips, models, true, fallback_model_label, 16,
    )
  } else if upd.contains("model") ||
    upd.contains("models") ||
    upd.contains("effort") {
    status_chips = status_chips_from_model_effort(
      model,
      effort,
      status_chips,
      models,
      !model_changed,
      None,
      16,
    )
  }
  if upd.contains("parameters") ||
    upd.contains("statusChips") ||
    upd.contains("model") ||
    upd.contains("models") ||
    upd.contains("effort") {
    status_chips = with_parameter_chips(
      parameters, status_chips, current_raw_chips,
    )
  }
  if upd.contains("usage") {
    let raw_usage_prop = j_prop(upd, "usage")
    let is_null_usage = match raw_usage_prop {
      Some(Null) => true
      _ => false
    }
    let incoming_usage = if is_null_usage {
      None
    } else {
      clean_usage_val(raw_usage_prop, 16)
    }
    usage = if is_null_usage {
      None
    } else {
      merge_usage_preferring_quotas(usage, incoming_usage)
    }
    if !upd.contains("statusChips") {
      status_chips = without_stale_usage_meter_chips(
        status_chips, incoming_usage, is_null_usage,
      )
    }
  }
  status_chips = without_quota_meter_chips(status_chips)
  // Silence unused mut warning if client_version etc. stay unchanged
  client_version = client_version
  host_name = host_name
  workspace = workspace
  workspace_name = workspace_name
  run_worktree_base_ref = run_worktree_base_ref

  let res : MbtAgentPresentation = {
    clientVersion: client_version,
    hostName: host_name,
    workspace,
    workspaceName: workspace_name,
    runWorktreeBaseRef: run_worktree_base_ref,
    gitBranch: git_branch,
    capabilities,
    goal,
    model,
    models,
    modelsObservedAt: models_observed_at,
    effort,
    pendingModel: pending_model,
    pendingEffort: pending_effort,
    commands,
    parameters,
    parametersObservedAt: parameters_observed_at,
    statusChips: status_chips,
    usage,
    activity,
    files,
    intent,
    runtimeState: runtime_state,
  }
  if is_presentation_non_empty(res) {
    Some(presentation_to_json(res).stringify())
  } else {
    None
  }
}
