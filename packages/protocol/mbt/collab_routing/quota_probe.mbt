///| Quota probe request/response JSON validation, pre-scope Cursor wire
/// translation, window filtering, pace calculation, refusal attribution,
/// and high-water-mark merging for `@xmatrix/protocol`.

///|
pub(all) struct MbtRefusalCandidateInput {
  isAccount : Bool
  index : Int
  scope : String
  usedPercent : Double
  resetMatches : Bool
}

///|
pub(all) struct MbtRefusalAttributionSummary {
  wantedUnresolved : Bool
  candidateCount : Int
  usedUpCount : Int
  hasAccountUsedUp : Bool
  distinctUsedUpScopes : Int
  soleCandidateIsAccount : Bool
  soleCandidateIndex : Int
  soleCandidateScope : String
  firstUsedUpIsAccount : Bool
  firstUsedUpIndex : Int
  firstUsedUpScope : String
  accountUsedUpIndex : Int
}

///|
pub(all) struct MbtMergeWindowEntry {
  usedPercent : Double
  refused : Bool
  preserve : Bool
}

///|
pub(all) struct MbtMergeWindowResult {
  usedPercent : Double
  refused : Bool
}

///|
pub(all) struct MbtProbeParseResult {
  ok : Bool
  isValidationError : Bool
  errorReason : String
  errorMessage : String
  hasFutureObservedMs : Bool
  futureObservedMs : Double
  valueJson : String
}

///|
const QUOTA_MAX_WINDOWS : Int = 8

///|
const QUOTA_MAX_TARGETS : Int = 32

///|
const QUOTA_MAX_SCOPE_BYTES : Int = 64

///|
const QUOTA_MAX_CLOCK_SKEW_MS : Double = 300000.0

///|
fn probe_is_valid_text(value : String, max_bytes : Int) -> Bool {
  let trimmed = trim_js(value)
  trimmed.length() > 0 && trimmed == value && utf8_byte_len(value) <= max_bytes
}

///|
fn probe_is_valid_currency(value : String) -> Bool {
  value.length() == 3 &&
  is_ascii_upper(value.code_unit_at(0).to_int()) &&
  is_ascii_upper(value.code_unit_at(1).to_int()) &&
  is_ascii_upper(value.code_unit_at(2).to_int())
}

///|
fn probe_ok(value_json : String) -> MbtProbeParseResult {
  {
    ok: true,
    isValidationError: false,
    errorReason: "",
    errorMessage: "",
    hasFutureObservedMs: false,
    futureObservedMs: 0.0 / 0.0,
    valueJson: value_json,
  }
}

///|
fn probe_val_err(reason : String, msg : String) -> MbtProbeParseResult {
  {
    ok: false,
    isValidationError: true,
    errorReason: reason,
    errorMessage: msg,
    hasFutureObservedMs: false,
    futureObservedMs: 0.0 / 0.0,
    valueJson: "",
  }
}

///|
fn probe_obs_err(reason : String, msg : String, parsed_ms : Double?) -> MbtProbeParseResult {
  {
    ok: false,
    isValidationError: true,
    errorReason: reason,
    errorMessage: msg,
    hasFutureObservedMs: parsed_ms is Some(_),
    futureObservedMs: match parsed_ms { Some(m) => m; None => 0.0 / 0.0 },
    valueJson: "",
  }
}

///|
fn probe_plain_err(msg : String) -> MbtProbeParseResult {
  {
    ok: false,
    isValidationError: false,
    errorReason: "",
    errorMessage: msg,
    hasFutureObservedMs: false,
    futureObservedMs: 0.0 / 0.0,
    valueJson: "",
  }
}

///|
#export_name("quotaProbeFromPreScopeCursorJson")
pub fn quota_probe_from_pre_scope_cursor_json(
  usage_json : String,
  harness : String,
) -> String? {
  if harness != "cursor" { return None }
  let row = match parse_sentinel_envelope(usage_json) {
    Some(v) => match json_as_obj(v) { Some(m) => m; None => return None }
    None => return None
  }
  if json_obj_has_key(row, "scopedQuotaUsages") { return None }
  let usages = match json_get_arr(row, "quotaUsages") { Some(a) => a; None => return None }
  let pools : Array[Json] = []
  for i = 0; i < usages.length(); i = i + 1 {
    match json_as_obj(usages[i]) {
      Some(w) =>
        match json_get_str(w, "label") {
          Some("Auto") | Some("API") => {
            let lbl = opt_str_or_empty(json_get_str(w, "label"))
            let copy : Map[String, Json] = Map([])
            for k, v in w { if !json_is_undefined(v) { copy.set(k, v) } }
            copy.set("scope", Json::string(lbl))
            pools.push(Json::object(copy))
          }
          _ => ()
        }
      None => ()
    }
  }
  if pools.length() == 0 { return None }
  let out : Map[String, Json] = Map([])
  for k, v in row { if !json_is_undefined(v) { out.set(k, v) } }
  out.set("quotaUsages", Json::array([]))
  out.set("scopedQuotaUsages", Json::array(pools))
  Some(Json::object(out).stringify())
}

///|
fn read_quota_windows_arr(
  items : Array[Json],
  now : Double,
  stored : Bool,
) -> Array[Json] {
  let out : Array[Json] = []
  for i = 0; i < items.length(); i = i + 1 {
    if out.length() >= QUOTA_MAX_WINDOWS { break }
    let item = match json_as_obj(items[i]) { Some(m) => m; None => continue }
    let used = match json_get_num(item, "usedPercent") {
      Some(u) => if is_finite_double(u) && u >= 0.0 && u <= 100.0 { u } else { continue }
      None => continue
    }
    let reset_ms = match json_obj_get(item, "resetAt") {
      Some(v) => parse_quota_reset_time_json_val(v)
      None => None
    }
    match reset_ms {
      Some(ms) => if ms <= now { continue }
      None => ()
    }
    let w : Map[String, Json] = Map([("usedPercent", Json::number(used))])
    match json_get_str(item, "label") {
      Some(l) => if l.length() > 0 { w.set("label", Json::string(l)) }
      None => ()
    }
    if stored && json_get_bool(item, "refused") == Some(true) && used == 100.0 {
      w.set("refused", Json::boolean(true))
    }
    match reset_ms {
      Some(ms) => w.set("resetAt", Json::string(format_iso_ms(ms)))
      None => ()
    }
    match json_get_str(item, "scope") {
      Some(sc) => if sc.length() > 0 { w.set("scope", Json::string(sc)) }
      None => ()
    }
    out.push(Json::object(w))
  }
  out
}

///|
#export_name("quotaProbeReadWindowsJson")
pub fn quota_probe_read_windows_json(
  value_json : String,
  now : Double,
  stored : Bool,
) -> String {
  let items = match parse_sentinel_envelope(value_json) {
    Some(v) => match json_as_arr(v) { Some(a) => a; None => return "[]" }
    None => return "[]"
  }
  Json::array(read_quota_windows_arr(items, now, stored)).stringify()
}

///|
#export_name("quotaProbeWindowLengthMs")
pub fn quota_probe_window_length_ms(label : String?) -> Double {
  let s = to_ascii_lower(trim_js(opt_str_or_empty(label)))
  let len = s.length()
  if len < 2 { return -1.0 }
  let mut i = 0
  while i < len && is_ascii_digit(s.code_unit_at(i).to_int()) { i = i + 1 }
  if i == 0 || i >= len { return -1.0 }
  let mut num = 0.0
  for k = 0; k < i; k = k + 1 {
    num = num * 10.0 + (s.code_unit_at(k).to_int() - 0x30).to_double()
  }
  let unit = slice_str(s, i, len)
  let unit_ms = if unit == "m" { 60000.0 }
    else if unit == "h" { 3600000.0 }
    else if unit == "d" { 86400000.0 }
    else if unit == "w" { 7.0 * 86400000.0 }
    else if unit == "mo" { 30.0 * 86400000.0 }
    else { return -1.0 }
  num * unit_ms
}

///|
#export_name("quotaProbePaceJson")
pub fn quota_probe_pace_json(
  remaining_percent : Double,
  windows_json : String,
  now : Double,
  has_scopes : Bool,
  scopes : FixedArray[String],
) -> Double {
  if !(remaining_percent > 0.0) { return 0.0 }
  let raw_windows = match parse_sentinel_envelope(windows_json) {
    Some(v) => match json_as_arr(v) { Some(a) => a; None => [] }
    None => []
  }
  let current = read_quota_windows_arr(raw_windows, now, false)
  let allowed_scopes : Array[String] = []
  if has_scopes {
    for i = 0; i < scopes.length(); i = i + 1 {
      let s = to_ascii_lower(trim_js(scopes[i]))
      if s.length() > 0 { allowed_scopes.push(s) }
    }
  }
  let use_filter = allowed_scopes.length() > 0
  let mut has_pace = false
  let mut min_pace = 0.0
  for i = 0; i < current.length(); i = i + 1 {
    let w = match json_as_obj(current[i]) { Some(m) => m; None => continue }
    match json_get_str(w, "scope") {
      Some(sc) =>
        if sc.length() > 0 {
          if !use_filter { continue }
          let norm = to_ascii_lower(trim_js(sc))
          let mut ok = false
          for k = 0; k < allowed_scopes.length(); k = k + 1 {
            if allowed_scopes[k] == norm { ok = true; break }
          }
          if !ok { continue }
        }
      None => ()
    }
    let used = match json_get_num(w, "usedPercent") { Some(u) => u; None => continue }
    let remaining = (100.0 - used) / 100.0
    let reset_ms = match json_get_str(w, "resetAt") { Some(s) => parse_iso_ms(s); None => None }
    let length_ms = quota_probe_window_length_ms(json_get_str(w, "label"))
    let pace = match reset_ms {
      Some(rms) =>
        if length_ms < 0.0 { remaining }
        else {
          let share = (rms - now) / length_ms
          remaining / (if share < 1.0 { share } else { 1.0 })
        }
      None => remaining
    }
    if !has_pace || pace < min_pace {
      has_pace = true
      min_pace = pace
    }
  }
  if !has_pace || min_pace == 0.0 { remaining_percent / 100.0 } else { min_pace }
}

///|
#export_name("quotaProbeAnalyzeRefusalCandidates")
pub fn quota_probe_analyze_refusal_candidates(
  items : FixedArray[MbtRefusalCandidateInput],
  wanted_scope : String?,
) -> MbtRefusalAttributionSummary {
  let wanted = trim_js(opt_str_or_empty(wanted_scope))
  let has_wanted = wanted.length() > 0
  let wanted_lower = to_ascii_lower(wanted)
  let wanted_unresolved = has_wanted && wanted == "unresolved"
  let candidates : Array[MbtRefusalCandidateInput] = []
  for i = 0; i < items.length(); i = i + 1 {
    let item = items[i]
    if !item.resetMatches { continue }
    if !item.isAccount && trim_js(item.scope).length() == 0 { continue }
    let scope_ok = if !has_wanted { true }
      else if wanted == "account" { item.isAccount }
      else { !item.isAccount && to_ascii_lower(item.scope) == wanted_lower }
    if scope_ok { candidates.push(item) }
  }
  let used_up : Array[MbtRefusalCandidateInput] = []
  let mut account_used_up_idx = -1
  let distinct_scopes : Array[String] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if c.usedPercent >= 100.0 {
      used_up.push(c)
      if c.isAccount && account_used_up_idx == -1 { account_used_up_idx = c.index }
      let sc_key = to_ascii_lower(c.scope)
      let mut seen = false
      for k = 0; k < distinct_scopes.length(); k = k + 1 {
        if distinct_scopes[k] == sc_key { seen = true; break }
      }
      if !seen { distinct_scopes.push(sc_key) }
    }
  }
  {
    wantedUnresolved: wanted_unresolved,
    candidateCount: candidates.length(),
    usedUpCount: used_up.length(),
    hasAccountUsedUp: account_used_up_idx != -1,
    distinctUsedUpScopes: distinct_scopes.length(),
    soleCandidateIsAccount: if candidates.length() > 0 { candidates[0].isAccount } else { false },
    soleCandidateIndex: if candidates.length() > 0 { candidates[0].index } else { -1 },
    soleCandidateScope: if candidates.length() > 0 { candidates[0].scope } else { "" },
    firstUsedUpIsAccount: if used_up.length() > 0 { used_up[0].isAccount } else { false },
    firstUsedUpIndex: if used_up.length() > 0 { used_up[0].index } else { -1 },
    firstUsedUpScope: if used_up.length() > 0 { used_up[0].scope } else { "" },
    accountUsedUpIndex: account_used_up_idx,
  }
}

///|
#export_name("quotaProbeMergeWindowHighWater")
pub fn quota_probe_merge_window_high_water(
  incoming_percent : Double,
  incoming_refused : Bool,
  previous : FixedArray[MbtMergeWindowEntry],
) -> MbtMergeWindowResult {
  let mut best_percent = incoming_percent
  let mut any_refused = false
  let mut any_preserved = false
  for i = 0; i < previous.length(); i = i + 1 {
    if !previous[i].preserve { continue }
    any_preserved = true
    if previous[i].usedPercent > best_percent { best_percent = previous[i].usedPercent }
    if previous[i].refused { any_refused = true }
  }
  if !any_preserved { { usedPercent: incoming_percent, refused: incoming_refused } }
  else { { usedPercent: best_percent, refused: any_refused } }
}

///|
#export_name("quotaProbeWindowMatchSameBucket")
pub fn quota_probe_window_match_same_bucket(
  old_label : String?,
  new_label : String?,
  old_scope : String?,
  new_scope : String?,
) -> Bool {
  let same_label = match (old_label, new_label) {
    (Some(a), Some(b)) => a == b
    (None, None) => true
    _ => false
  }
  if !same_label { return false }
  match (old_scope, new_scope) {
    (Some(a), Some(b)) => to_ascii_lower(trim_js(a)) == to_ascii_lower(trim_js(b))
    (None, None) => true
    _ => false
  }
}

///|
priv struct ParsedProbeRequest {
  requestId : String
  connectionEpoch : Double
  targets : Array[(String, String)]
  windowLabels : Bool
  quotaAccount : Bool
  fresh : Bool
  accountBalance : Bool
  accountVerdictOnly : Bool
  scopedQuotaUsages : Bool
  accessGrants : Bool
  resetCredits : Bool
}

///|
fn parse_probe_target_obj(row : Map[String, Json]) -> Result[(String, String), MbtProbeParseResult] {
  let tid = match json_get_str(row, "targetId") {
    Some(s) => if probe_is_valid_text(s, 300) { s } else { return Err(probe_val_err("target_id", "Invalid quota probe text")) }
    None => return Err(probe_val_err("target_id", "Invalid quota probe text"))
  }
  let dig = match json_get_str(row, "configurationDigest") {
    Some(s) => if is_hex64(s) { s } else { return Err(probe_val_err("configuration_digest", "Invalid quota probe configuration digest")) }
    None => return Err(probe_val_err("configuration_digest", "Invalid quota probe configuration digest"))
  }
  Ok((tid, dig))
}

///|
fn parse_probe_request_val(val : Json) -> Result[ParsedProbeRequest, MbtProbeParseResult] {
  let row = match json_as_obj(val) {
    Some(m) => m
    None => return Err(probe_val_err("issued_request", "Invalid quota probe object"))
  }
  if !json_obj_only_keys(row, [
    "requestId", "connectionEpoch", "targets", "windowLabels", "quotaAccount", "fresh",
    "accountBalance", "accountVerdictOnly", "scopedQuotaUsages", "accessGrants", "resetCredits",
  ]) {
    return Err(probe_val_err("issued_request", "Unexpected quota probe field"))
  }
  let qa_true = json_get_bool(row, "quotaAccount") == Some(true)
  match json_obj_get(row, "accountVerdictOnly") {
    None => ()
    Some(True) => if !qa_true { return Err(probe_plain_err("Invalid quota probe verdict request")) }
    _ => return Err(probe_plain_err("Invalid quota probe verdict request"))
  }
  match json_obj_get(row, "accountBalance") {
    None => ()
    Some(True) => if !qa_true { return Err(probe_plain_err("Invalid quota probe balance request")) }
    _ => return Err(probe_plain_err("Invalid quota probe balance request"))
  }
  match json_obj_get(row, "resetCredits") {
    None => ()
    Some(True) => if !qa_true { return Err(probe_plain_err("Invalid quota probe reset credits request")) }
    _ => return Err(probe_plain_err("Invalid quota probe reset credits request"))
  }
  match json_obj_get(row, "windowLabels") { None | Some(True) => (); _ => return Err(probe_plain_err("Invalid quota probe window labels")) }
  match json_obj_get(row, "quotaAccount") { None | Some(True) => (); _ => return Err(probe_plain_err("Invalid quota probe account request")) }
  match json_obj_get(row, "fresh") { None | Some(True) => (); _ => return Err(probe_plain_err("Invalid quota probe freshness")) }
  match json_obj_get(row, "accessGrants") { None | Some(True) => (); _ => return Err(probe_plain_err("Invalid quota probe grants request")) }
  match json_obj_get(row, "scopedQuotaUsages") { None | Some(True) => (); _ => return Err(probe_plain_err("Invalid quota probe scoped windows request")) }
  let request_id = match json_get_str(row, "requestId") {
    Some(s) => if probe_is_valid_text(s, 200) { s } else { return Err(probe_val_err("request_id", "Invalid quota probe text")) }
    None => return Err(probe_val_err("request_id", "Invalid quota probe text"))
  }
  let epoch = match json_get_num(row, "connectionEpoch") {
    Some(n) => if is_safe_int_double(n) && n >= 1.0 { n } else { return Err(probe_plain_err("Invalid quota probe epoch")) }
    None => return Err(probe_plain_err("Invalid quota probe epoch"))
  }
  let raw_targets = match json_get_arr(row, "targets") {
    Some(a) => if a.length() >= 1 && a.length() <= QUOTA_MAX_TARGETS { a } else { return Err(probe_plain_err("Invalid quota probe target count")) }
    None => return Err(probe_plain_err("Invalid quota probe target count"))
  }
  let targets : Array[(String, String)] = []
  for i = 0; i < raw_targets.length(); i = i + 1 {
    let t_row = match json_as_obj(raw_targets[i]) {
      Some(m) => m
      None => return Err(probe_val_err("issued_request", "Invalid quota probe object"))
    }
    if !json_obj_only_keys(t_row, ["targetId", "configurationDigest"]) {
      return Err(probe_val_err("issued_request", "Unexpected quota probe field"))
    }
    let pair = match parse_probe_target_obj(t_row) { Ok(p) => p; Err(e) => return Err(e) }
    for j = 0; j < targets.length(); j = j + 1 {
      if targets[j].0 == pair.0 { return Err(probe_plain_err("Duplicate quota probe target")) }
    }
    targets.push(pair)
  }
  Ok({
    requestId: request_id,
    connectionEpoch: epoch,
    targets,
    windowLabels: json_get_bool(row, "windowLabels") == Some(true),
    quotaAccount: qa_true,
    fresh: json_get_bool(row, "fresh") == Some(true),
    accountBalance: json_get_bool(row, "accountBalance") == Some(true),
    accountVerdictOnly: json_get_bool(row, "accountVerdictOnly") == Some(true),
    scopedQuotaUsages: json_get_bool(row, "scopedQuotaUsages") == Some(true),
    accessGrants: json_get_bool(row, "accessGrants") == Some(true),
    resetCredits: json_get_bool(row, "resetCredits") == Some(true),
  })
}

///|
#export_name("quotaProbeParseRequestJson")
pub fn quota_probe_parse_request_json(value_json : String) -> MbtProbeParseResult {
  let val = match parse_sentinel_envelope(value_json) {
    Some(v) => v
    None => return probe_val_err("issued_request", "Invalid quota probe object")
  }
  let req = match parse_probe_request_val(val) { Ok(r) => r; Err(e) => return e }
  let targets_json = req.targets.map(fn(p) {
    Json::object(Map([
      ("targetId", Json::string(p.0)),
      ("configurationDigest", Json::string(p.1)),
    ]))
  })
  let out : Map[String, Json] = Map([
    ("requestId", Json::string(req.requestId)),
    ("connectionEpoch", Json::number(req.connectionEpoch)),
    ("targets", Json::array(targets_json)),
  ])
  if req.windowLabels { out.set("windowLabels", Json::boolean(true)) }
  if req.quotaAccount { out.set("quotaAccount", Json::boolean(true)) }
  if req.fresh { out.set("fresh", Json::boolean(true)) }
  if req.accountBalance { out.set("accountBalance", Json::boolean(true)) }
  if req.accountVerdictOnly { out.set("accountVerdictOnly", Json::boolean(true)) }
  if req.scopedQuotaUsages { out.set("scopedQuotaUsages", Json::boolean(true)) }
  if req.accessGrants { out.set("accessGrants", Json::boolean(true)) }
  if req.resetCredits { out.set("resetCredits", Json::boolean(true)) }
  probe_ok(Json::object(out).stringify())
}

///|
fn parse_probe_windows_val(
  val : Json,
  labels : Bool,
  scoped : Bool,
) -> Result[Array[Json], MbtProbeParseResult] {
  let items = match json_as_arr(val) {
    Some(a) => if a.length() <= QUOTA_MAX_WINDOWS { a } else { return Err(probe_val_err("window_count", "Invalid quota probe window count")) }
    None => return Err(probe_val_err("window_count", "Invalid quota probe window count"))
  }
  let allowed : Array[String] = ["percent", "resetAt"]
  if labels || scoped { allowed.push("label") }
  if scoped { allowed.push("scope") }
  let allowed_fixed = FixedArray::from_array(allowed)
  let out : Array[Json] = []
  for i = 0; i < items.length(); i = i + 1 {
    let w = match json_as_obj(items[i]) {
      Some(m) => m
      None => return Err(probe_val_err("window", "Invalid quota probe object"))
    }
    if !json_obj_only_keys(w, allowed_fixed) {
      return Err(probe_val_err("window", "Unexpected quota probe field"))
    }
    let pct = match json_get_num(w, "percent") {
      Some(n) => if is_finite_double(n) && n >= 0.0 && n <= 100.0 { n } else { return Err(probe_val_err("window_percent", "Invalid quota probe percentage")) }
      None => return Err(probe_val_err("window_percent", "Invalid quota probe percentage"))
    }
    let w_obj : Map[String, Json] = Map([("percent", Json::number(pct))])
    match json_obj_get(w, "resetAt") {
      None => ()
      Some(String(s)) => if probe_is_valid_text(s, 40) { w_obj.set("resetAt", Json::string(s)) } else { return Err(probe_val_err("window_reset", "Invalid quota probe text")) }
      _ => return Err(probe_val_err("window_reset", "Invalid quota probe text"))
    }
    match json_obj_get(w, "label") {
      None => ()
      Some(String(s)) => if probe_is_valid_text(s, 24) { w_obj.set("label", Json::string(s)) } else { return Err(probe_val_err("window_label", "Invalid quota probe text")) }
      _ => return Err(probe_val_err("window_label", "Invalid quota probe text"))
    }
    if scoped {
      match json_get_str(w, "scope") {
        Some(s) => if probe_is_valid_text(s, QUOTA_MAX_SCOPE_BYTES) { w_obj.set("scope", Json::string(s)) } else { return Err(probe_val_err("window_scope", "Invalid quota probe text")) }
        None => return Err(probe_val_err("window_scope", "Invalid quota probe text"))
      }
    }
    out.push(Json::object(w_obj))
  }
  Ok(out)
}

///|
priv struct ParsedProbeAccount {
  json : Json?
  allowed : Bool?
  hasBalance : Bool
  balance : Double?
  unlimited : Bool
}

///|
fn parse_probe_account_val(
  val : Json,
  money : Bool,
  reset_credits : Bool,
) -> Result[ParsedProbeAccount, MbtProbeParseResult] {
  let row = match json_as_obj(val) {
    Some(m) => m
    None => return Err(probe_val_err("account", "Invalid quota probe object"))
  }
  let allowed_keys : FixedArray[String] = if reset_credits {
    ["allowed", "credits", "resetCredits"]
  } else {
    ["allowed", "credits"]
  }
  if !json_obj_only_keys(row, allowed_keys) {
    return Err(probe_val_err("account", "Unexpected quota probe field"))
  }
  let allowed : Bool? = match json_obj_get(row, "allowed") {
    None => None
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => return Err(probe_val_err("account", "Invalid quota probe account"))
  }
  let out : Map[String, Json] = Map([])
  match allowed { Some(b) => out.set("allowed", Json::boolean(b)); None => () }
  let mut has_money_balance = false
  let mut parsed_balance : Double? = None
  let mut is_unlimited = false
  match json_obj_get(row, "credits") {
    None => ()
    Some(cv) => {
      let credits = match json_as_obj(cv) {
        Some(m) => m
        None => return Err(probe_val_err("credits", "Invalid quota probe object"))
      }
      let c_keys : FixedArray[String] = if money { ["balance", "unlimited", "currency"] } else { ["balance", "unlimited"] }
      if !json_obj_only_keys(credits, c_keys) {
        return Err(probe_val_err("credits", "Unexpected quota probe field"))
      }
      let c_out : Map[String, Json] = Map([])
      match json_obj_get(credits, "currency") {
        None => ()
        Some(String(cur)) =>
          if probe_is_valid_currency(cur) { c_out.set("currency", Json::string(cur)) }
          else { return Err(probe_val_err("credits", "Invalid quota probe credits")) }
        _ => return Err(probe_val_err("credits", "Invalid quota probe credits"))
      }
      match json_obj_get(credits, "balance") {
        None => ()
        Some(Number(b, ..)) =>
          if is_finite_double(b) && b >= 0.0 {
            parsed_balance = Some(b)
            c_out.set("balance", Json::number(b))
          } else {
            return Err(probe_val_err("credits", "Invalid quota probe credits"))
          }
        _ => return Err(probe_val_err("credits", "Invalid quota probe credits"))
      }
      match json_obj_get(credits, "unlimited") {
        None => ()
        Some(True) => { is_unlimited = true; c_out.set("unlimited", Json::boolean(true)) }
        Some(False) => ()
        _ => return Err(probe_val_err("credits", "Invalid quota probe credits"))
      }
      if parsed_balance is Some(_) && json_get_str(c_out, "currency") is Some(_) {
        has_money_balance = true
      }
      out.set("credits", Json::object(c_out))
    }
  }
  match json_obj_get(row, "resetCredits") {
    None => ()
    Some(rv) => {
      let rc = match json_as_obj(rv) {
        Some(m) => m
        None => return Err(probe_val_err("account", "Invalid quota probe object"))
      }
      if !json_obj_only_keys(rc, ["availableCount", "nextExpiresAt"]) {
        return Err(probe_val_err("account", "Unexpected quota probe field"))
      }
      let avail = match json_get_num(rc, "availableCount") {
        Some(n) => if is_safe_int_double(n) && n >= 0.0 { n } else { return Err(probe_val_err("account", "Invalid quota probe reset credits")) }
        None => return Err(probe_val_err("account", "Invalid quota probe reset credits"))
      }
      let r_out : Map[String, Json] = Map([("availableCount", Json::number(avail))])
      match json_obj_get(rc, "nextExpiresAt") {
        None => ()
        Some(String(s)) => {
          if !probe_is_valid_text(s, 40) { return Err(probe_val_err("account", "Invalid quota probe text")) }
          if parse_iso_ms(s) is None { return Err(probe_val_err("account", "Invalid quota probe reset credits expiration")) }
          r_out.set("nextExpiresAt", Json::string(s))
        }
        _ => return Err(probe_val_err("account", "Invalid quota probe text"))
      }
      out.set("resetCredits", Json::object(r_out))
    }
  }
  Ok({
    json: if out.length() > 0 { Some(Json::object(out)) } else { None },
    allowed,
    hasBalance: has_money_balance,
    balance: parsed_balance,
    unlimited: is_unlimited,
  })
}

///|
#export_name("quotaProbeParseResponseJson")
pub fn quota_probe_parse_response_json(
  value_json : String,
  expected_json : String,
  now : Double,
) -> MbtProbeParseResult {
  let exp_val = match parse_sentinel_envelope(expected_json) {
    Some(v) => v
    None => return probe_val_err("issued_request", "Invalid quota probe object")
  }
  let req = match parse_probe_request_val(exp_val) { Ok(r) => r; Err(e) => return e }
  if !is_finite_double(now) {
    return probe_val_err("clock", "Invalid quota probe clock")
  }
  let row = match parse_sentinel_envelope(value_json) {
    Some(v) => match json_as_obj(v) { Some(m) => m; None => return probe_val_err("response", "Invalid quota probe object") }
    None => return probe_val_err("response", "Invalid quota probe object")
  }
  if !json_obj_only_keys(row, ["requestId", "connectionEpoch", "results"]) {
    return probe_val_err("response", "Unexpected quota probe field")
  }
  if json_get_str(row, "requestId") != Some(req.requestId) {
    return probe_val_err("request_id", "Quota probe request or epoch mismatch")
  }
  if json_get_num(row, "connectionEpoch") != Some(req.connectionEpoch) {
    return probe_val_err("connection_epoch", "Quota probe request or epoch mismatch")
  }
  let raw_results = match json_get_arr(row, "results") {
    Some(a) => if a.length() == req.targets.length() { a } else { return probe_val_err("result_count", "Incomplete quota probe response") }
    None => return probe_val_err("result_count", "Incomplete quota probe response")
  }
  let unseen : Map[String, String] = Map([])
  for i = 0; i < req.targets.length(); i = i + 1 {
    unseen.set(req.targets[i].0, req.targets[i].1)
  }
  let res_allowed_arr : Array[String] = [
    "targetId", "configurationDigest", "status", "reason",
    "quotaSource", "quotaObservedAt", "quotaUsages",
  ]
  if req.quotaAccount { res_allowed_arr.push("quotaAccount") }
  if req.scopedQuotaUsages { res_allowed_arr.push("scopedQuotaUsages") }
  let res_allowed = FixedArray::from_array(res_allowed_arr)

  let out_results : Array[Json] = []
  for i = 0; i < raw_results.length(); i = i + 1 {
    let result = match json_as_obj(raw_results[i]) {
      Some(m) => m
      None => return probe_val_err("result", "Invalid quota probe object")
    }
    if !json_obj_only_keys(result, res_allowed) {
      return probe_val_err("result", "Unexpected quota probe field")
    }
    let (tid, dig) = match parse_probe_target_obj(result) { Ok(p) => p; Err(e) => return e }
    match unseen.get(tid) {
      None => return probe_val_err("target_id", "Quota probe target mismatch")
      Some(expected_dig) =>
        if expected_dig != dig {
          return probe_val_err("configuration_digest", "Quota probe target mismatch")
        }
    }
    unseen.remove(tid)
    let status = opt_str_or_empty(json_get_str(result, "status"))
    if status == "unavailable" {
      let reason = opt_str_or_empty(json_get_str(result, "reason"))
      let reason_ok = reason == "unsupported" || reason == "configuration_unavailable" ||
        reason == "provider_unavailable" || reason == "timeout" ||
        (req.accessGrants && reason == "not_granted")
      if !reason_ok ||
        json_obj_has_key(result, "quotaSource") ||
        json_obj_has_key(result, "quotaObservedAt") ||
        json_obj_has_key(result, "quotaUsages") ||
        json_obj_has_key(result, "quotaAccount") ||
        json_obj_has_key(result, "scopedQuotaUsages") {
        return probe_val_err("unavailable", "Invalid unavailable quota probe result")
      }
      out_results.push(Json::object(Map([
        ("targetId", Json::string(tid)),
        ("configurationDigest", Json::string(dig)),
        ("status", Json::string("unavailable")),
        ("reason", Json::string(reason)),
      ])))
      continue
    }
    if status != "observed" ||
      json_get_str(result, "quotaSource") != Some("provider_api") ||
      json_obj_has_key(result, "reason") {
      return probe_val_err("source", "Invalid quota probe source")
    }
    let raw_obs_str = match json_get_str(result, "quotaObservedAt") {
      Some(s) => if probe_is_valid_text(s, 40) { s } else { return probe_val_err("observation_time", "Invalid quota probe text") }
      None => return probe_val_err("observation_time", "Invalid quota probe text")
    }
    let parsed_obs = parse_iso_ms(raw_obs_str)
    let obs_ms = match parsed_obs {
      Some(ms) =>
        if ms > now + QUOTA_MAX_CLOCK_SKEW_MS {
          return probe_obs_err("observation_in_future", "Invalid quota probe observation time", Some(ms))
        } else if ms > now {
          now
        } else {
          ms
        }
      None => return probe_obs_err("observation_time", "Invalid quota probe observation time", None)
    }
    let quota_obs_at = match parsed_obs {
      Some(pms) => if obs_ms < pms { format_iso_ms(obs_ms) } else { raw_obs_str }
      None => raw_obs_str
    }
    let qa : ParsedProbeAccount? = match json_obj_get(result, "quotaAccount") {
      None => None
      Some(v) => match parse_probe_account_val(v, req.accountBalance, req.resetCredits) {
        Ok(a) => Some(a)
        Err(e) => return e
      }
    }
    let has_quota_usages_field = json_obj_get(result, "quotaUsages") is Some(_)
    let quota_usages : Array[Json] = match json_obj_get(result, "quotaUsages") {
      None => []
      Some(v) => match parse_probe_windows_val(v, req.windowLabels, false) {
        Ok(ws) => ws
        Err(e) => return e
      }
    }
    let scoped_usages : Array[Json]? = match json_obj_get(result, "scopedQuotaUsages") {
      None => None
      Some(v) => match parse_probe_windows_val(v, true, true) {
        Ok(ws) => Some(ws)
        Err(e) => return e
      }
    }
    let qa_exhausted_unitless = match qa {
      Some(a) => a.allowed == Some(false) && !a.unlimited && a.balance == Some(0.0)
      None => false
    }
    let qa_allowed_true = match qa { Some(a) => a.allowed == Some(true); None => false }
    let qa_has_balance = match qa { Some(a) => a.hasBalance; None => false }
    let verdict_only = req.accountVerdictOnly && (qa_allowed_true || qa_exhausted_unitless)
    let scoped_nonempty = match scoped_usages { Some(s) => s.length() > 0; None => false }
    if has_quota_usages_field {
      if quota_usages.length() == 0 {
        return probe_val_err("window_count", "Invalid quota probe window count")
      }
    } else if !scoped_nonempty && !qa_has_balance && !verdict_only {
      return probe_val_err("window_count", "Invalid quota probe window count")
    }
    let r_obj : Map[String, Json] = Map([
      ("targetId", Json::string(tid)),
      ("configurationDigest", Json::string(dig)),
      ("status", Json::string("observed")),
      ("quotaSource", Json::string("provider_api")),
      ("quotaObservedAt", Json::string(quota_obs_at)),
      ("quotaUsages", Json::array(quota_usages)),
    ])
    match scoped_usages { Some(su) => r_obj.set("scopedQuotaUsages", Json::array(su)); None => () }
    match qa {
      Some(a) => match a.json { Some(aj) => r_obj.set("quotaAccount", aj); None => () }
      None => ()
    }
    out_results.push(Json::object(r_obj))
  }
  let resp : Map[String, Json] = Map([
    ("requestId", Json::string(req.requestId)),
    ("connectionEpoch", Json::number(req.connectionEpoch)),
    ("results", Json::array(out_results)),
  ])
  probe_ok(Json::object(resp).stringify())
}
