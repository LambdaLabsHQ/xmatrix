///| Agent routing catalog resolution, machine resource normalization,
/// routing decision presentation/validation, declaration/requirement JSON
/// validation, and quota reading extraction for `@xmatrix/protocol`.

///|
pub(all) struct MbtRoutingEffortOption {
  value : String
  description : String
}

///|
pub(all) struct MbtRoutingModelOption {
  model : String
  description : String
  efforts : FixedArray[MbtRoutingEffortOption]
  defaultEffort : String?
  names : FixedArray[String]?
  isDefault : Bool
  quotaScopes : FixedArray[String]?
}

///|
pub(all) struct MbtDefaultCatalogIndices {
  explicitDefaultIndex : Int
  paramModelIndex : Int
}

///|
pub(all) struct MbtHarnessLabelEntry {
  key : String
  label : String
}

///|
pub(all) struct MbtRoutingDecisionCopy {
  verdict : String
  rule : String
}

///|
pub(all) struct MbtJsonValidationResult {
  ok : Bool
  errorMessage : String
  valueJson : String
}

///|
pub(all) struct MbtRawQuotaWindow {
  percent : Double
  hasResetMs : Bool
  resetMs : Double
}

///|
pub(all) struct MbtQuotaWindowReading {
  remaining : Double
  expires : Double
}

///|
pub(all) struct MbtQuotaExpirySummary {
  hasAccount : Bool
  accountMinBp : Int
  hasScoped : Bool
  scopedMinBp : Int
  hasHold : Bool
  expires : Double
}

///|
pub(all) struct MbtProviderUsageExtract {
  ok : Bool
  hasRawObserved : Bool
  rawObservedMs : Double
  hasScopedObserved : Bool
  rawScopedObservedMs : Double
  hasAllowed : Bool
  allowed : Bool
  hasQuotaUsagesNonEmpty : Bool
  accountWindows : FixedArray[MbtRawQuotaWindow]
  scopedWindows : FixedArray[MbtRawQuotaWindow]
  allNamedScopedWindows : FixedArray[MbtRawQuotaWindow]
  holds : FixedArray[MbtQuotaWindowReading]
}

///|
#export_name("routingModelOptionNamed")
pub fn routing_model_option_named(
  model : String,
  names : FixedArray[String]?,
  written : String,
) -> Bool {
  let wanted = to_ascii_lower(trim_js(written))
  if wanted.length() == 0 {
    return false
  }
  if to_ascii_lower(model) == wanted {
    return true
  }
  match names {
    Some(list) => {
      for i = 0; i < list.length(); i = i + 1 {
        if to_ascii_lower(list[i]) == wanted {
          return true
        }
      }
      false
    }
    None => false
  }
}

///|
#export_name("routingModelEffortOptions")
pub fn routing_model_effort_options(
  catalog : FixedArray[MbtRoutingModelOption],
  current_model : String?,
) -> FixedArray[String] {
  if catalog.length() == 0 {
    return []
  }
  let current = trim_js(opt_str_or_empty(current_model))
  let mut scoped_idx = -1
  if current.length() > 0 {
    let wanted = to_ascii_lower(current)
    for i = 0; i < catalog.length(); i = i + 1 {
      if to_ascii_lower(catalog[i].model) == wanted {
        scoped_idx = i
        break
      }
    }
    if scoped_idx == -1 {
      for i = 0; i < catalog.length(); i = i + 1 {
        if routing_model_option_named(catalog[i].model, catalog[i].names, current) {
          scoped_idx = i
          break
        }
      }
    }
  }
  if scoped_idx == -1 {
    for i = 0; i < catalog.length(); i = i + 1 {
      if catalog[i].isDefault {
        scoped_idx = i
        break
      }
    }
  }
  if scoped_idx == -1 {
    scoped_idx = 0
  }
  let scoped = catalog[scoped_idx]
  let seen : Array[String] = []
  for i = 0; i < scoped.efforts.length(); i = i + 1 {
    let v = trim_js(scoped.efforts[i].value)
    if v.length() > 0 {
      let mut dup = false
      for k = 0; k < seen.length(); k = k + 1 {
        if seen[k] == v { dup = true; break }
      }
      if !dup { seen.push(v) }
    }
  }
  if seen.length() == 0 {
    let def = trim_js(opt_str_or_empty(scoped.defaultEffort))
    if def.length() > 0 { seen.push(def) }
  }
  FixedArray::from_array(seen)
}

///|
fn has_ws_or_quote(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x22 || is_js_ws(c) { return true }
  }
  false
}

///|
fn has_ws(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    if is_js_ws(s.code_unit_at(i).to_int()) { return true }
  }
  false
}

///|
#export_name("routingModelWrittenName")
pub fn routing_model_written_name(
  option : MbtRoutingModelOption,
  catalog : FixedArray[MbtRoutingModelOption],
) -> String {
  if !has_ws_or_quote(option.model) {
    return option.model
  }
  let names = match option.names { Some(n) => n; None => return option.model }
  let own : Array[String] = []
  for i = 0; i < names.length(); i = i + 1 {
    let name = names[i]
    if index_of_char(name, 0x22, 0) != -1 { continue }
    let mut matches = 0
    for j = 0; j < catalog.length(); j = j + 1 {
      if routing_model_option_named(catalog[j].model, catalog[j].names, name) {
        matches = matches + 1
      }
    }
    if matches == 1 { own.push(name) }
  }
  for i = 0; i < own.length(); i = i + 1 {
    if !has_ws(own[i]) { return own[i] }
  }
  if own.length() > 0 { own[0] } else { option.model }
}

///|
#export_name("routingDefaultCatalogIndices")
pub fn routing_default_catalog_indices(
  catalog : FixedArray[MbtRoutingModelOption],
  parameter_model : String?,
) -> MbtDefaultCatalogIndices {
  let mut explicit_idx = -1
  for i = 0; i < catalog.length(); i = i + 1 {
    if catalog[i].isDefault { explicit_idx = i; break }
  }
  let mut param_idx = -1
  match parameter_model {
    Some(pm) =>
      if pm.length() > 0 {
        for i = 0; i < catalog.length(); i = i + 1 {
          if routing_model_option_named(catalog[i].model, catalog[i].names, pm) {
            param_idx = i
            break
          }
        }
      }
    None => ()
  }
  { explicitDefaultIndex: explicit_idx, paramModelIndex: param_idx }
}

///|
fn plain_routing_text(text : String?) -> String {
  match text {
    Some(t) => if t.length() > 0 && !has_control_char(t) { t } else { "" }
    None => ""
  }
}

///|
#export_name("routingModelOptionsJson")
pub fn routing_model_options_json(cleaned_json : String) -> String {
  let entries = match parse_sentinel_envelope(cleaned_json) {
    Some(v) => match json_as_arr(v) { Some(a) => a; None => [] }
    None => []
  }
  let out : Array[Json] = []
  for i = 0; i < entries.length(); i = i + 1 {
    let entry = match json_as_obj(entries[i]) { Some(m) => m; None => continue }
    if json_get_bool(entry, "hidden") == Some(true) { continue }
    let model = match json_get_str(entry, "model") { Some(m) => m; None => continue }
    let names_arr : Array[String] = []
    let push_name = fn(cand : String?) {
      match cand {
        Some(n) =>
          if n.length() > 0 && n != model {
            let mut dup = false
            for k = 0; k < names_arr.length(); k = k + 1 {
              if names_arr[k] == n { dup = true; break }
            }
            if !dup { names_arr.push(n) }
          }
        None => ()
      }
    }
    push_name(json_get_str(entry, "id"))
    push_name(json_get_str(entry, "displayName"))
    match json_get_arr(entry, "aliases") {
      Some(als) =>
        for j = 0; j < als.length(); j = j + 1 {
          push_name(json_as_str(als[j]))
        }
      None => ()
    }
    let efforts_arr : Array[Json] = []
    let seen_efforts : Array[String] = []
    match json_get_arr(entry, "supportedReasoningEfforts") {
      Some(effs) =>
        for j = 0; j < effs.length(); j = j + 1 {
          match json_as_obj(effs[j]) {
            Some(e) =>
              match json_get_str(e, "reasoningEffort") {
                Some(ev) => {
                  let mut dup = false
                  for k = 0; k < seen_efforts.length(); k = k + 1 {
                    if seen_efforts[k] == ev { dup = true; break }
                  }
                  if !dup {
                    seen_efforts.push(ev)
                    efforts_arr.push(Json::object(Map([
                      ("value", Json::string(ev)),
                      ("description", Json::string(plain_routing_text(json_get_str(e, "description")))),
                    ])))
                  }
                }
                None => ()
              }
            None => ()
          }
        }
      None => ()
    }
    let m_obj : Map[String, Json] = Map([
      ("model", Json::string(model)),
      ("description", Json::string(plain_routing_text(json_get_str(entry, "description")))),
      ("efforts", Json::array(efforts_arr)),
    ])
    match json_get_str(entry, "defaultReasoningEffort") {
      Some(de) => if de.length() > 0 { m_obj.set("defaultEffort", Json::string(de)) }
      None => ()
    }
    if names_arr.length() > 0 { m_obj.set("names", json_str_array(names_arr)) }
    if json_get_bool(entry, "isDefault") == Some(true) { m_obj.set("isDefault", Json::boolean(true)) }
    match json_get_arr(entry, "quotaScopes") {
      Some(qs) => if qs.length() > 0 { m_obj.set("quotaScopes", Json::array(qs)) }
      None => ()
    }
    out.push(Json::object(m_obj))
  }
  Json::array(out).stringify()
}

///|
#export_name("routingHostObservedRequirements")
pub fn routing_host_observed_requirements(
  required : FixedArray[String],
) -> FixedArray[String] {
  let kept : Array[String] = []
  for i = 0; i < required.length(); i = i + 1 {
    if required[i] == "github" { kept.push(required[i]) }
  }
  dedup_sorted_strings(kept)
}

///|
fn is_valid_host_capability(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 32 || !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x2D) { return false }
  }
  true
}

///|
fn normalize_machine_resource_obj(
  row : Map[String, Json],
  now : Double,
  has_network : Bool,
) -> Map[String, Json]? {
  let obs_str = match json_get_str(row, "observedAt") { Some(s) => s; None => return None }
  let observed = match parse_iso_ms(obs_str) { Some(ms) => ms; None => return None }
  if !is_finite_double(now) || observed > now { return None }
  let out : Map[String, Json] = Map([("observedAt", Json::string(format_iso_ms(observed)))])
  let mut field_count = if has_network { 1 } else { 0 }

  let int_keys : FixedArray[(String, Double)] = [
    ("cpuLogicalCount", 1.0),
    ("memoryTotalBytes", 1.0),
    ("memoryAvailableBytes", 0.0),
    ("swapTotalBytes", 1.0),
    ("swapFreeBytes", 0.0),
    ("diskTotalBytes", 1.0),
    ("diskAvailableBytes", 0.0),
  ]
  for i = 0; i < int_keys.length(); i = i + 1 {
    let (k, min_v) = int_keys[i]
    match json_get_num(row, k) {
      Some(n) => if is_safe_int_double(n) && n >= min_v { out.set(k, Json::number(n)) }
      None => ()
    }
  }
  match json_get_num(row, "cpuUsagePercent") {
    Some(n) => if is_finite_double(n) && n >= 0.0 && n <= 100.0 { out.set("cpuUsagePercent", Json::number(n)) }
    None => ()
  }
  match json_get_arr(row, "loadAverage") {
    Some(load) =>
      if load.length() == 3 {
        match (json_as_num(load[0]), json_as_num(load[1]), json_as_num(load[2])) {
          (Some(a), Some(b), Some(c)) =>
            if is_finite_double(a) && a >= 0.0 && a <= 1000000.0 &&
              is_finite_double(b) && b >= 0.0 && b <= 1000000.0 &&
              is_finite_double(c) && c >= 0.0 && c <= 1000000.0 {
              out.set("loadAverage", Json::array([Json::number(a), Json::number(b), Json::number(c)]))
            }
          _ => ()
        }
      }
    None => ()
  }
  let pairs : FixedArray[(String, String)] = [
    ("memoryAvailableBytes", "memoryTotalBytes"),
    ("swapFreeBytes", "swapTotalBytes"),
    ("diskAvailableBytes", "diskTotalBytes"),
  ]
  for i = 0; i < pairs.length(); i = i + 1 {
    let (free_k, tot_k) = pairs[i]
    match (json_get_num(out, free_k), json_get_num(out, tot_k)) {
      (Some(f), Some(t)) => if f > t { out.remove(free_k) }
      _ => ()
    }
  }
  match json_get_arr(row, "hostCapabilities") {
    Some(raw_caps) =>
      if raw_caps.length() <= 16 {
        let caps : Array[String] = []
        let mut ok = true
        for i = 0; i < raw_caps.length(); i = i + 1 {
          match json_as_str(raw_caps[i]) {
            Some(s) => if is_valid_host_capability(s) { caps.push(s) } else { ok = false; break }
            None => { ok = false; break }
          }
        }
        if ok {
          let deduped = dedup_sorted_strings(caps)
          let arr : Array[Json] = []
          for i = 0; i < deduped.length(); i = i + 1 {
            arr.push(Json::string(deduped[i]))
          }
          out.set("hostCapabilities", Json::array(arr))
        }
      }
    None => ()
  }
  if json_get_str(row, "formFactor") == Some("laptop") {
    out.set("formFactor", Json::string("laptop"))
  }
  field_count = field_count + (out.length() - 1)
  if field_count > 0 { Some(out) } else { None }
}

///|
#export_name("routingParseMachineResourcesJson")
pub fn routing_parse_machine_resources_json(
  value_json : String,
  now : Double,
  has_network : Bool,
) -> String? {
  let row = match parse_sentinel_envelope(value_json) {
    Some(v) => match json_as_obj(v) { Some(m) => m; None => return None }
    None => return None
  }
  match normalize_machine_resource_obj(row, now, has_network) {
    Some(m) => Some(Json::object(m).stringify())
    None => None
  }
}

///|
#export_name("routingBoundedLabel")
pub fn routing_bounded_label(value : String) -> String? {
  let replaced = replace_control_chars(value, " ")
  let len = replaced.length()
  let buf = StringBuilder()
  let mut in_ws = true
  let mut written = 0
  for i = 0; i < len; i = i + 1 {
    let c = replaced.code_unit_at(i).to_int()
    if is_js_ws(c) {
      if !in_ws { in_ws = true }
    } else {
      if in_ws && written > 0 {
        buf.write_char(' ')
        written = written + 1
      }
      in_ws = false
      buf.write_string(slice_str(replaced, i, i + 1))
      written = written + 1
    }
  }
  let text = buf.to_string()
  if text.length() == 0 { None }
  else if text.length() > 80 { Some(slice_str(text, 0, 80)) }
  else { Some(text) }
}

///|
#export_name("routingHarnessLabel")
pub fn routing_harness_label(
  harness : String,
  known : FixedArray[MbtHarnessLabelEntry],
) -> String {
  for i = 0; i < known.length(); i = i + 1 {
    if known[i].key == harness { return known[i].label }
  }
  let len = harness.length()
  let buf = StringBuilder()
  let mut in_sep = false
  for i = 0; i < len; i = i + 1 {
    let c = harness.code_unit_at(i).to_int()
    if c == 0x5F || c == 0x2D {
      if !in_sep { buf.write_char(' '); in_sep = true }
    } else {
      in_sep = false
      buf.write_string(slice_str(harness, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn exclusion_label_for(reason : String) -> String {
  if reason == "machine_unreachable" { "machine daemon unreachable" }
  else if reason == "disabled" { "turned off" }
  else if reason == "wrong_space" { "different space" }
  else if reason == "model_unsupported" { "model not declared" }
  else if reason == "harness_mismatch" { "different harness" }
  else if reason == "machine_mismatch" { "different machine" }
  else if reason == "effort_unsupported" { "effort not supported" }
  else if reason == "unattended_unavailable" { "needs someone present" }
  else if reason == "availability_window" { "outside its available hours" }
  else if reason == "capability_unavailable" { "missing a required capability" }
  else if reason == "execution_unsupported" { "harness cannot be started" }
  else { reason }
}

///|
fn is_valid_exclusion(reason : String) -> Bool {
  reason == "disabled" || reason == "wrong_space" || reason == "model_unsupported" ||
  reason == "harness_mismatch" || reason == "machine_mismatch" ||
  reason == "effort_unsupported" || reason == "machine_unreachable" ||
  reason == "unattended_unavailable" || reason == "availability_window" ||
  reason == "capability_unavailable" || reason == "execution_unsupported"
}

///|
#export_name("routingExclusionText")
pub fn routing_exclusion_text(reasons : FixedArray[String]) -> String {
  let parts : Array[String] = []
  for i = 0; i < reasons.length(); i = i + 1 {
    parts.push(exclusion_label_for(reasons[i]))
  }
  join_strings(parts, ", ")
}

///|
#export_name("routingChoiceIdentity")
pub fn routing_choice_identity(
  label : String?,
  harness : String,
  machine_label : String?,
  machine_id : String,
  owner_label : String?,
  known_harnesses : FixedArray[MbtHarnessLabelEntry],
) -> String {
  let h = routing_harness_label(harness, known_harnesses)
  let lbl = opt_str_or_empty(label)
  let name = if lbl.length() > 0 { lbl + " · " + h } else { h }
  let ml = opt_str_or_empty(machine_label)
  let machine = if ml.length() > 0 { ml } else { machine_id }
  let ol = opt_str_or_empty(owner_label)
  let owner = if ol.length() > 0 && ol != lbl { ol } else { "" }
  let parts : Array[String] = []
  if name.length() > 0 { parts.push(name) }
  if machine.length() > 0 { parts.push(machine) }
  if owner.length() > 0 { parts.push(owner) }
  join_strings(parts, " · ")
}

///|
#export_name("routingQuotaText")
pub fn routing_quota_text(
  has_remaining : Bool,
  remaining : Double,
  quota_assumed : Bool,
) -> String {
  if !has_remaining || quota_assumed { "Quota unknown" }
  else { remaining.to_string() + "% left" }
}

///|
#export_name("routingFailureTextEntries")
pub fn routing_failure_text_entries() -> FixedArray[MbtLocaleEntry] {
  [
    { code: "timeout", text: "xMatrix did not answer within the decision budget." },
    { code: "jev_aborted", text: "xMatrix did not answer within the decision budget." },
    { code: "jev_invalid_input", text: "xMatrix rejected the decision input." },
    { code: "jev_customer_verification_required", text: "The routing model account requires customer verification." },
    { code: "jev_auth_failed", text: "Routing model authentication failed." },
    { code: "jev_permission_denied", text: "xMatrix denied permission for this decision." },
    { code: "jev_rate_limited", text: "xMatrix rate-limited the decision." },
    { code: "jev_evaluation_failed", text: "xMatrix reported an evaluation failure." },
    { code: "invalid_answer", text: "xMatrix returned an answer that did not name a listed environment." },
    { code: "evaluator_unconfigured", text: "No routing model is configured on this Hub." },
    { code: "internal_error", text: "The Hub failed while preparing or reading the decision." },
  ]
}

///|
#export_name("routingLookupFailureText")
pub fn routing_lookup_failure_text(code : String) -> String? {
  let entries = routing_failure_text_entries()
  for i = 0; i < entries.length(); i = i + 1 {
    if entries[i].code == code { return Some(entries[i].text) }
  }
  None
}

///|
#export_name("routingFailureText")
pub fn routing_failure_text(code : String?) -> String {
  match code {
    None => "Cause: not recorded."
    Some(c) =>
      if c.length() == 0 { "Cause: not recorded." }
      else {
        match routing_lookup_failure_text(c) {
          Some(msg) => "Cause: " + msg
          None => "Cause: The environment selection service returned an unexpected error."
        }
      }
  }
}

///|
#export_name("routingIsValidFailureCodeShape")
pub fn routing_is_valid_failure_code_shape(value : String) -> Bool {
  is_lower_underscore_only(value, 64)
}

///|
#export_name("routingDecisionCopyJson")
pub fn routing_decision_copy_json(
  source : String,
  rows_json : String,
  failure_code : String?,
  known_harnesses : FixedArray[MbtHarnessLabelEntry],
) -> MbtRoutingDecisionCopy {
  let raw_rows = match parse_sentinel_envelope(rows_json) {
    Some(v) => match json_as_arr(v) { Some(a) => a; None => [] }
    None => []
  }
  let visible : Array[Map[String, Json]] = []
  for i = 0; i < raw_rows.length(); i = i + 1 {
    match json_as_obj(raw_rows[i]) {
      Some(r) => {
        let mut hidden = false
        match json_get_arr(r, "excluded") {
          Some(ex) =>
            for j = 0; j < ex.length(); j = j + 1 {
              match json_as_str(ex[j]) {
                Some("machine_mismatch") | Some("harness_mismatch") => { hidden = true; break }
                _ => ()
              }
            }
          None => ()
        }
        if !hidden { visible.push(r) }
      }
      None => ()
    }
  }
  let rule = if source == "jev" {
    "xMatrix chose what suits the work; the matching environment with the most measured headroom runs it. Process startup is confirmed separately in the timeline. Only environments matching the explicit identity constraints are shown."
  } else {
    "This snapshot records candidates and constraint checks. Selection and process startup are recorded separately. Only environments matching the explicit identity constraints are shown."
  }
  for i = 0; i < visible.length(); i = i + 1 {
    let sel = visible[i]
    if json_get_bool(sel, "selected") == Some(true) {
      let rem = json_get_num(sel, "remainingQuota")
      let assumed = json_get_bool(sel, "quotaAssumed") == Some(true)
      let quota = match rem {
        Some(q) =>
          if !assumed { q.to_string() + "% of its provider quota was left." }
          else { "Provider quota was not measured." }
        None => "Provider quota was not measured."
      }
      let who = routing_choice_identity(
        json_get_str(sel, "label"),
        opt_str_or_empty(json_get_str(sel, "harness")),
        json_get_str(sel, "machineLabel"),
        opt_str_or_empty(json_get_str(sel, "machineId")),
        json_get_str(sel, "ownerLabel"),
        known_harnesses,
      )
      let verdict = if source == "jev" {
        "xMatrix chose " + who + ". " + quota
      } else {
        "Recorded selection: " + who + ". " + quota
      }
      return { verdict, rule }
    }
  }
  let n = visible.length()
  let checked = n.to_string() + " environment" + (if n == 1 { " was" } else { "s were" }) + " checked."
  let verdict = if source == "jev-unavailable" {
    "The environment selection service failed. No Agent was started. " +
    routing_failure_text(failure_code) + " " + checked
  } else if source == "jev-abstained" {
    "xMatrix did not return a usable choice. No Agent was started. " + checked
  } else {
    "No eligible environment matched this summon. No Agent was started. " + checked
  }
  { verdict, rule }
}

///|
fn clean_machine_id(raw : String) -> String? {
  let cleaned = trim_js(replace_control_chars(raw, ""))
  if cleaned.length() == 0 || cleaned.length() > 300 { None } else { Some(cleaned) }
}

///|
fn presented_ts(row : Map[String, Json], key : String) -> String? {
  match json_get_str(row, key) {
    Some(s) =>
      if s.length() <= 40 && parse_iso_ms(s) is Some(_) { Some(s) } else { None }
    None => None
  }
}

///|
#export_name("routingParsePresentedDecisionJson")
pub fn routing_parse_presented_decision_json(value_json : String) -> String? {
  let evidence = match parse_sentinel_envelope(value_json) {
    Some(v) => match json_as_obj(v) { Some(m) => m; None => return None }
    None => return None
  }
  let source = match json_get_str(evidence, "source") {
    Some(s) =>
      if s == "deterministic" || s == "jev" || s == "jev-abstained" || s == "jev-unavailable" { s }
      else { return None }
    None => return None
  }
  let evaluated_at = presented_ts(evidence, "evaluatedAt")
  let eval_ms = match evaluated_at { Some(s) => parse_iso_ms(s); None => None }
  let out : Map[String, Json] = Map([("source", Json::string(source))])
  match evaluated_at { Some(ts) => out.set("evaluatedAt", Json::string(ts)); None => () }
  match json_get_num(evidence, "candidateCount") {
    Some(n) => if is_safe_int_double(n) && n >= 0.0 && n <= 100.0 { out.set("candidateCount", Json::number(n)) }
    None => ()
  }
  match json_get_str(evidence, "fallbackReason") {
    Some("jev-abstained") => out.set("fallbackReason", Json::string("jev-abstained"))
    Some("jev-unavailable") => out.set("fallbackReason", Json::string("jev-unavailable"))
    _ => ()
  }
  match json_get_str(evidence, "failureCode") {
    Some(fc) => if routing_is_valid_failure_code_shape(fc) { out.set("failureCode", Json::string(fc)) }
    None => ()
  }
  match json_get_obj(evidence, "machine") {
    Some(m) =>
      match json_get_str(m, "id") {
        Some(raw_id) =>
          match clean_machine_id(raw_id) {
            Some(id) => {
              let m_obj : Map[String, Json] = Map([("id", Json::string(id))])
              match json_get_str(m, "name") {
                Some(raw_name) =>
                  match routing_bounded_label(raw_name) {
                    Some(n) => m_obj.set("name", Json::string(n))
                    None => ()
                  }
                None => ()
              }
              out.set("machine", Json::object(m_obj))
            }
            None => ()
          }
        None => ()
      }
    None => ()
  }
  let clean_rows : Array[Json] = []
  match json_get_arr(evidence, "rows") {
    Some(raw_rows) => {
      let limit = if raw_rows.length() < 100 { raw_rows.length() } else { 100 }
      for i = 0; i < limit; i = i + 1 {
        let row = match json_as_obj(raw_rows[i]) { Some(m) => m; None => continue }
        let harness = match json_get_str(row, "harness") {
          Some(h) => match routing_bounded_label(h) { Some(l) => l; None => continue }
          None => continue
        }
        let machine_id = match json_get_str(row, "machineId") {
          Some(mid) => match clean_machine_id(mid) { Some(id) => id; None => continue }
          None => continue
        }
        let active_runs = match json_obj_get(row, "activeRuns") {
          Some(Number(n, ..)) => if is_safe_int_double(n) && n >= 0.0 { n } else { continue }
          Some(String(s)) => {
            let trimmed = trim_js(s)
            if trimmed.length() == 0 { 0.0 }
            else {
              let parsed = parse_positive_int_digits(trimmed, 15)
              if parsed > 0 { parsed.to_double() }
              else if trimmed == "0" { 0.0 }
              else { continue }
            }
          }
          Some(False) => 0.0
          Some(True) => 1.0
          Some(Null) => 0.0
          _ => continue
        }
        let r_obj : Map[String, Json] = Map([
          ("harness", Json::string(harness)),
          ("machineId", Json::string(machine_id)),
          ("activeRuns", Json::number(active_runs)),
          ("selected", Json::boolean(json_get_bool(row, "selected") == Some(true))),
        ])
        match json_get_str(row, "label") {
          Some(v) => match routing_bounded_label(v) { Some(l) => r_obj.set("label", Json::string(l)); None => () }
          None => ()
        }
        match json_get_str(row, "machineLabel") {
          Some(v) => match routing_bounded_label(v) { Some(l) => r_obj.set("machineLabel", Json::string(l)); None => () }
          None => ()
        }
        match json_get_str(row, "ownerLabel") {
          Some(v) => match routing_bounded_label(v) { Some(l) => r_obj.set("ownerLabel", Json::string(l)); None => () }
          None => ()
        }
        let mut rem_is_100 = false
        match json_get_num(row, "remainingQuota") {
          Some(q) =>
            if is_finite_double(q) && q >= 0.0 && q <= 100.0 {
              r_obj.set("remainingQuota", Json::number(q))
              if q == 100.0 { rem_is_100 = true }
            }
          None => ()
        }
        if json_get_bool(row, "quotaAssumed") == Some(true) && rem_is_100 {
          r_obj.set("quotaAssumed", Json::boolean(true))
        }
        match json_get_num(row, "machineActiveRuns") {
          Some(n) => if is_safe_int_double(n) && n >= 0.0 { r_obj.set("machineActiveRuns", Json::number(n)) }
          None => ()
        }
        match eval_ms {
          Some(ems) => {
            match json_get_obj(row, "machineResources") {
              Some(mr) =>
                match normalize_machine_resource_obj(mr, ems, false) {
                  Some(norm_mr) => r_obj.set("machineResources", Json::object(norm_mr))
                  None => ()
                }
              None => ()
            }
            match json_get_str(row, "lastSpawnFailureAt") {
              Some(lsf) =>
                match parse_iso_ms(lsf) {
                  Some(lms) => if lms <= ems { r_obj.set("lastSpawnFailureAt", Json::string(format_iso_ms(lms))) }
                  None => ()
                }
              None => ()
            }
          }
          None => ()
        }
        match json_get_obj(row, "quotaObservation") {
          Some(obs) =>
            match json_get_str(obs, "status") {
              Some(st) =>
                if st == "fresh" || st == "stale" || st == "unknown" {
                  let qo : Map[String, Json] = Map([("status", Json::string(st))])
                  match json_get_str(obs, "source") {
                    Some(src) =>
                      if src == "daemon" || src == "provider" || src == "launch-authority" {
                        qo.set("source", Json::string(src))
                      }
                    None => ()
                  }
                  match presented_ts(obs, "observedAt") {
                    Some(ts) => qo.set("observedAt", Json::string(ts))
                    None => ()
                  }
                  match presented_ts(obs, "expiresAt") {
                    Some(ts) => qo.set("expiresAt", Json::string(ts))
                    None => ()
                  }
                  r_obj.set("quotaObservation", Json::object(qo))
                }
              None => ()
            }
          None => ()
        }
        match json_get_arr(row, "excluded") {
          Some(ex) => {
            let kept : Array[Json] = []
            for j = 0; j < ex.length(); j = j + 1 {
              match json_as_str(ex[j]) {
                Some(reason) => if is_valid_exclusion(reason) { kept.push(Json::string(reason)) }
                None => ()
              }
            }
            if kept.length() > 0 { r_obj.set("excluded", Json::array(kept)) }
          }
          None => ()
        }
        clean_rows.push(Json::object(r_obj))
      }
    }
    None => ()
  }
  out.set("rows", Json::array(clean_rows))
  Some(Json::object(out).stringify())
}

///|
fn is_valid_capability_key(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 80 { return false }
  let first = s.code_unit_at(0).to_int()
  if !(is_ascii_lower(first) || is_ascii_digit(first)) { return false }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x2E || c == 0x5F || c == 0x3A || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn bounded_routing_text(value : String, maximum : Int) -> String? {
  let trimmed = trim_js(value)
  if trimmed.length() == 0 || value.length() > maximum { None } else { Some(trimmed) }
}

///|
fn validate_utc_ts_str(value : String) -> String? {
  match bounded_routing_text(value, 40) {
    Some(t) => if is_utc_timestamp_shape(t) && parse_iso_ms(t) is Some(_) { Some(t) } else { None }
    None => None
  }
}

///|
fn json_val_err(msg : String) -> MbtJsonValidationResult {
  { ok: false, errorMessage: msg, valueJson: "" }
}

///|
#export_name("routingParseDeclarationJson")
pub fn routing_parse_declaration_json(row_json : String) -> MbtJsonValidationResult {
  let row = match parse_sentinel_envelope(row_json) {
    Some(v) => match json_as_obj(v) { Some(m) => m; None => return json_val_err("Invalid routing declaration") }
    None => return json_val_err("Invalid routing declaration")
  }
  let sv_ok = json_get_num(row, "schemaVersion") == Some(1.0)
  let enabled = match json_get_bool(row, "enabled") { Some(b) => b; None => return json_val_err("Invalid routing declaration") }
  let avail = match json_get_str(row, "availability") {
    Some(a) => if a == "interactive" || a == "unattended" || a == "unknown" { a } else { return json_val_err("Invalid routing declaration") }
    None => return json_val_err("Invalid routing declaration")
  }
  let raw_models = match json_get_arr(row, "models") { Some(a) => a; None => return json_val_err("Invalid routing declaration") }
  let raw_caps = match json_get_arr(row, "capabilities") { Some(a) => a; None => return json_val_err("Invalid routing declaration") }
  if !sv_ok || raw_models.length() > 32 || raw_caps.length() > 32 {
    return json_val_err("Invalid routing declaration")
  }
  let models : Array[String] = []
  for i = 0; i < raw_models.length(); i = i + 1 {
    match json_as_str(raw_models[i]) {
      Some(s) => match bounded_routing_text(s, 160) { Some(m) => models.push(m); None => return json_val_err("Invalid routing text") }
      None => return json_val_err("Invalid routing text")
    }
  }
  let model_fixed = FixedArray::from_array(models)
  let aliases_out : Map[String, Json]? = match json_obj_get(row, "modelAliases") {
    None => None
    Some(v) => {
      let obj = match json_as_obj(v) { Some(m) => m; None => return json_val_err("Invalid routing object") }
      let clean : Map[String, Json] = Map([])
      for k, val in obj {
        if !array_contains_str(model_fixed, k) {
          return json_val_err("Model alias must refer to a declared model")
        }
        match json_as_str(val) {
          Some(s) => match bounded_routing_text(s, 160) {
            Some(tv) => clean.set(k, Json::string(tv))
            None => return json_val_err("Invalid routing text")
          }
          None => return json_val_err("Invalid routing text")
        }
      }
      Some(clean)
    }
  }
  let cap_keys : Array[String] = []
  let caps_out : Array[Json] = []
  for i = 0; i < raw_caps.length(); i = i + 1 {
    let cap = match json_as_obj(raw_caps[i]) { Some(m) => m; None => return json_val_err("Invalid routing object") }
    if !json_obj_only_keys(cap, ["key", "description", "expiresAt"]) {
      return json_val_err("Unknown routing field")
    }
    let key = match json_get_str(cap, "key") {
      Some(s) => match bounded_routing_text(s, 80) { Some(k) => k; None => return json_val_err("Invalid routing text") }
      None => return json_val_err("Invalid routing text")
    }
    if !is_valid_capability_key(key) { return json_val_err("Invalid routing capability key") }
    let desc = match json_get_str(cap, "description") {
      Some(s) => match bounded_routing_text(s, 300) { Some(d) => d; None => return json_val_err("Invalid routing text") }
      None => return json_val_err("Invalid routing text")
    }
    let exp = match json_get_str(cap, "expiresAt") {
      Some(s) => match validate_utc_ts_str(s) { Some(ts) => ts; None => return json_val_err("Routing timestamps must be UTC") }
      None => return json_val_err("Invalid routing text")
    }
    cap_keys.push(key)
    caps_out.push(Json::object(Map([
      ("key", Json::string(key)),
      ("description", Json::string(desc)),
      ("expiresAt", Json::string(exp)),
    ])))
  }
  for i = 0; i < models.length(); i = i + 1 {
    for j = i + 1; j < models.length(); j = j + 1 {
      if models[i] == models[j] { return json_val_err("Duplicate routing entry") }
    }
  }
  for i = 0; i < cap_keys.length(); i = i + 1 {
    for j = i + 1; j < cap_keys.length(); j = j + 1 {
      if cap_keys[i] == cap_keys[j] { return json_val_err("Duplicate routing entry") }
    }
  }
  let desc = match json_get_str(row, "description") {
    Some(d) => if d.length() <= 1000 { trim_js(d) } else { return json_val_err("Invalid routing description") }
    None => return json_val_err("Invalid routing description")
  }
  let out : Map[String, Json] = Map([
    ("schemaVersion", Json::number(1.0)),
    ("enabled", Json::boolean(enabled)),
    ("models", json_str_array(models)),
    ("description", Json::string(desc)),
    ("availability", Json::string(avail)),
    ("capabilities", Json::array(caps_out)),
  ])
  match aliases_out { Some(a) => out.set("modelAliases", Json::object(a)); None => () }
  match json_obj_get(row, "availableUntil") {
    None => ()
    Some(String(s)) => match validate_utc_ts_str(s) {
      Some(ts) => out.set("availableUntil", Json::string(ts))
      None => return json_val_err("Routing timestamps must be UTC")
    }
    _ => return json_val_err("Invalid routing text")
  }
  match json_obj_get(row, "defaultWorkspace") {
    None => ()
    Some(String(s)) => match bounded_routing_text(s, 4000) {
      Some(ws) => out.set("defaultWorkspace", Json::string(ws))
      None => return json_val_err("Invalid routing text")
    }
    _ => return json_val_err("Invalid routing text")
  }
  match json_obj_get(row, "quotaPoolId") {
    None => ()
    Some(String(s)) => match bounded_routing_text(s, 300) {
      Some(p) => out.set("quotaPoolId", Json::string(p))
      None => return json_val_err("Invalid routing text")
    }
    _ => return json_val_err("Invalid routing text")
  }
  { ok: true, errorMessage: "", valueJson: Json::object(out).stringify() }
}

///|
#export_name("routingParseRequirementsJson")
pub fn routing_parse_requirements_json(value_json : String) -> MbtJsonValidationResult {
  let row = match parse_sentinel_envelope(value_json) {
    Some(v) => match json_as_obj(v) { Some(m) => m; None => return json_val_err("Invalid routing object") }
    None => return json_val_err("Invalid routing object")
  }
  if !json_obj_only_keys(row, [
    "model", "harness", "machineId", "effort", "parameters",
    "unattended", "requiredCapabilities", "availableThrough",
  ]) {
    return json_val_err("Unknown routing field")
  }
  let unattended = match json_get_bool(row, "unattended") {
    Some(b) => b
    None => return json_val_err("Invalid routing requirements")
  }
  let raw_caps = match json_get_arr(row, "requiredCapabilities") {
    Some(a) => if a.length() <= 32 { a } else { return json_val_err("Invalid routing requirements") }
    None => return json_val_err("Invalid routing requirements")
  }
  let model = match json_obj_get(row, "model") {
    None => ""
    Some(Null) | Some(False) => ""
    Some(String(s)) =>
      if s.length() == 0 { "" }
      else {
        match bounded_routing_text(s, 160) {
          Some(m) => m
          None => return json_val_err("Invalid routing text")
        }
      }
    _ => return json_val_err("Invalid routing text")
  }
  let out : Map[String, Json] = Map([
    ("model", Json::string(model)),
    ("unattended", Json::boolean(unattended)),
  ])
  match json_obj_get(row, "machineId") {
    None => ()
    Some(String(s)) => match bounded_routing_text(s, 160) {
      Some(m) => out.set("machineId", Json::string(m))
      None => return json_val_err("Invalid routing text")
    }
    _ => return json_val_err("Invalid routing text")
  }
  match json_obj_get(row, "effort") {
    None => ()
    Some(String(s)) => match bounded_routing_text(s, 80) {
      Some(e) => out.set("effort", Json::string(e))
      None => return json_val_err("Invalid routing text")
    }
    _ => return json_val_err("Invalid routing text")
  }
  let caps : Array[String] = []
  for i = 0; i < raw_caps.length(); i = i + 1 {
    match json_as_str(raw_caps[i]) {
      Some(s) => match bounded_routing_text(s, 80) {
        Some(c) => {
          let mut dup = false
          for k = 0; k < caps.length(); k = k + 1 { if caps[k] == c { dup = true; break } }
          if !dup { caps.push(c) }
        }
        None => return json_val_err("Invalid routing text")
      }
      None => return json_val_err("Invalid routing text")
    }
  }
  out.set("requiredCapabilities", json_str_array(caps))
  match json_obj_get(row, "availableThrough") {
    None => ()
    Some(String(s)) => match validate_utc_ts_str(s) {
      Some(ts) => out.set("availableThrough", Json::string(ts))
      None => return json_val_err("Routing timestamps must be UTC")
    }
    _ => return json_val_err("Invalid routing text")
  }
  { ok: true, errorMessage: "", valueJson: Json::object(out).stringify() }
}

///|
fn parse_numeric_string_double(raw : String) -> Double? {
  let s = trim_js(raw)
  let len = s.length()
  if len == 0 { return None }
  let mut i = 0
  let mut neg = false
  if s.code_unit_at(0).to_int() == 0x2D { neg = true; i = 1 }
  else if s.code_unit_at(0).to_int() == 0x2B { i = 1 }
  if i >= len { return None }
  let mut acc = 0.0
  let mut digits = 0
  while i < len && is_ascii_digit(s.code_unit_at(i).to_int()) {
    acc = acc * 10.0 + (s.code_unit_at(i).to_int() - 0x30).to_double()
    digits = digits + 1
    i = i + 1
  }
  if i < len && s.code_unit_at(i).to_int() == 0x2E {
    i = i + 1
    let mut scale = 0.1
    while i < len && is_ascii_digit(s.code_unit_at(i).to_int()) {
      acc = acc + (s.code_unit_at(i).to_int() - 0x30).to_double() * scale
      scale = scale * 0.1
      digits = digits + 1
      i = i + 1
    }
  }
  if digits == 0 || i != len { return None }
  Some(if neg { -acc } else { acc })
}

///|
fn parse_quota_reset_time_json_val(v : Json) -> Double? {
  match v {
    Number(n, ..) => if is_finite_double(n) && n > 0.0 { Some(n * 1000.0) } else { None }
    String(s) =>
      match parse_numeric_string_double(s) {
        Some(n) => if is_finite_double(n) && n > 0.0 { Some(n * 1000.0) } else { None }
        None =>
          match parse_iso_ms(s) {
            Some(ms) => if ms > 0.0 { Some(ms) } else { None }
            None => None
          }
      }
    _ => None
  }
}

///|
#export_name("routingQuotaResetTimeJson")
pub fn routing_quota_reset_time_json(value_json : String) -> Double {
  match parse_sentinel_envelope(value_json) {
    Some(v) =>
      match parse_quota_reset_time_json_val(v) {
        Some(ms) => ms
        None => 0.0 / 0.0
      }
    None => 0.0 / 0.0
  }
}

///|
#export_name("routingQuotaScopeConstrains")
pub fn routing_quota_scope_constrains(
  scope : String?,
  model_quota_scopes : FixedArray[String]?,
) -> Bool {
  let wanted = to_ascii_lower(trim_js(opt_str_or_empty(scope)))
  if wanted.length() == 0 { return false }
  match model_quota_scopes {
    Some(scopes) => array_contains_str_ci(scopes, wanted)
    None => false
  }
}

///|
fn extract_raw_windows(
  arr : Array[Json]?,
  filter_fn : (Map[String, Json]) -> Bool,
) -> FixedArray[MbtRawQuotaWindow] {
  let out : Array[MbtRawQuotaWindow] = []
  match arr {
    Some(items) =>
      for i = 0; i < items.length(); i = i + 1 {
        match json_as_obj(items[i]) {
          Some(w) =>
            match json_get_num(w, "percent") {
              Some(p) =>
                if is_finite_double(p) && p >= 0.0 && p <= 100.0 && filter_fn(w) {
                  let reset_val = match json_obj_get(w, "resetAt") {
                    Some(v) => Some(v)
                    None => json_obj_get(w, "reset_at")
                  }
                  let (has_r, r_ms) = match reset_val {
                    Some(rv) => match parse_quota_reset_time_json_val(rv) {
                      Some(ms) => (true, ms)
                      None => (false, 0.0 / 0.0)
                    }
                    None => (false, 0.0 / 0.0)
                  }
                  out.push({ percent: p, hasResetMs: has_r, resetMs: r_ms })
                }
              None => ()
            }
          None => ()
        }
      }
    None => ()
  }
  FixedArray::from_array(out)
}

///|
#export_name("routingExtractProviderUsageJson")
pub fn routing_extract_provider_usage_json(
  usage_json : String,
  now : Double,
  has_model_scopes : Bool,
  model_scopes : FixedArray[String],
  ignore_billing_holds : Bool,
) -> MbtProviderUsageExtract {
  let empty : MbtProviderUsageExtract = {
    ok: false,
    hasRawObserved: false,
    rawObservedMs: 0.0 / 0.0,
    hasScopedObserved: false,
    rawScopedObservedMs: 0.0 / 0.0,
    hasAllowed: false,
    allowed: false,
    hasQuotaUsagesNonEmpty: false,
    accountWindows: [],
    scopedWindows: [],
    allNamedScopedWindows: [],
    holds: [],
  }
  if !is_finite_double(now) { return empty }
  let row = match parse_sentinel_envelope(usage_json) {
    Some(v) => match json_as_obj(v) { Some(m) => m; None => return empty }
    None => return empty
  }
  if json_get_str(row, "quotaSource") != Some("provider_api") { return empty }
  let raw_obs = match json_get_str(row, "quotaObservedAt") { Some(s) => parse_iso_ms(s); None => None }
  let (has_scoped_obs, raw_scoped_obs) = match json_get_str(row, "scopedQuotaObservedAt") {
    Some(s) => (true, match parse_iso_ms(s) { Some(ms) => ms; None => 0.0 / 0.0 })
    None => (false, 0.0 / 0.0)
  }
  let (has_allowed, allowed) = match json_get_obj(row, "quotaAccount") {
    Some(qa) => match json_get_bool(qa, "allowed") { Some(b) => (true, b); None => (false, false) }
    None => (false, false)
  }
  let quota_usages = json_get_arr(row, "quotaUsages")
  let scoped_usages = json_get_arr(row, "scopedQuotaUsages")
  let account_windows = extract_raw_windows(quota_usages, fn(_) { true })
  let opt_scopes : FixedArray[String]? = if has_model_scopes { Some(model_scopes) } else { None }
  let scoped_windows = extract_raw_windows(scoped_usages, fn(w) {
    routing_quota_scope_constrains(json_get_str(w, "scope"), opt_scopes)
  })
  let all_named_scoped = extract_raw_windows(scoped_usages, fn(w) {
    trim_js(opt_str_or_empty(json_get_str(w, "scope"))).length() > 0
  })
  let holds_arr : Array[MbtQuotaWindowReading] = []
  if !ignore_billing_holds {
    match json_get_obj(row, "billingHolds") {
      Some(bh) => {
        match json_get_str(bh, "accountUntil") {
          Some(au) =>
            match parse_iso_ms(au) {
              Some(ms) => if ms > now { holds_arr.push({ remaining: 0.0, expires: ms }) }
              None => ()
            }
          None => ()
        }
        if has_model_scopes {
          match json_get_arr(bh, "scopes") {
            Some(sc_list) =>
              for i = 0; i < sc_list.length(); i = i + 1 {
                match json_as_obj(sc_list[i]) {
                  Some(item) =>
                    match (json_get_str(item, "scope"), json_get_str(item, "until")) {
                      (Some(sc), Some(until)) =>
                        if trim_js(sc).length() > 0 {
                          match parse_iso_ms(until) {
                            Some(ms) =>
                              if ms > now && routing_quota_scope_constrains(Some(sc), opt_scopes) {
                                holds_arr.push({ remaining: 0.0, expires: ms })
                              }
                            None => ()
                          }
                        }
                      _ => ()
                    }
                  None => ()
                }
              }
            None => ()
          }
        }
      }
      None => ()
    }
  }
  let has_qu_nonempty = match quota_usages { Some(a) => a.length() > 0; None => false }
  {
    ok: true,
    hasRawObserved: raw_obs is Some(_),
    rawObservedMs: match raw_obs { Some(ms) => ms; None => 0.0 / 0.0 },
    hasScopedObserved: has_scoped_obs,
    rawScopedObservedMs: raw_scoped_obs,
    hasAllowed: has_allowed,
    allowed,
    hasQuotaUsagesNonEmpty: has_qu_nonempty,
    accountWindows: account_windows,
    scopedWindows: scoped_windows,
    allNamedScopedWindows: all_named_scoped,
    holds: FixedArray::from_array(holds_arr),
  }
}

///|
fn round_to_bp(remaining : Double) -> Int {
  (remaining * 100.0 + 0.5).floor().to_int()
}

///|
#export_name("routingComputeQuotaExpirySummary")
pub fn routing_compute_quota_expiry_summary(
  allowed_is_true : Bool,
  account : FixedArray[MbtQuotaWindowReading],
  scoped : FixedArray[MbtQuotaWindowReading],
  holds : FixedArray[MbtQuotaWindowReading],
) -> MbtQuotaExpirySummary {
  let has_account = account.length() > 0
  let has_scoped = scoped.length() > 0
  let has_hold = holds.length() > 0
  let mut account_min = 100.0
  for i = 0; i < account.length(); i = i + 1 {
    if account[i].remaining < account_min { account_min = account[i].remaining }
  }
  let mut scoped_min = 100.0
  for i = 0; i < scoped.length(); i = i + 1 {
    if scoped[i].remaining < scoped_min { scoped_min = scoped[i].remaining }
  }
  let mut has_exhausted = false
  let mut max_exhausted_exp = 0.0
  let check_exhausted = fn(arr : FixedArray[MbtQuotaWindowReading]) {
    for i = 0; i < arr.length(); i = i + 1 {
      if arr[i].remaining == 0.0 {
        if !has_exhausted || arr[i].expires > max_exhausted_exp {
          has_exhausted = true
          max_exhausted_exp = arr[i].expires
        }
      }
    }
  }
  if !allowed_is_true { check_exhausted(account) }
  check_exhausted(scoped)
  check_exhausted(holds)
  let expires = if has_exhausted {
    max_exhausted_exp
  } else {
    let mut has_min = false
    let mut min_exp = 0.0
    let update_min = fn(arr : FixedArray[MbtQuotaWindowReading]) {
      for i = 0; i < arr.length(); i = i + 1 {
        if !has_min || arr[i].expires < min_exp {
          has_min = true
          min_exp = arr[i].expires
        }
      }
    }
    update_min(account)
    update_min(scoped)
    update_min(holds)
    min_exp
  }
  {
    hasAccount: has_account,
    accountMinBp: if has_account { round_to_bp(account_min) } else { 10000 },
    hasScoped: has_scoped,
    scopedMinBp: if has_scoped { round_to_bp(scoped_min) } else { 10000 },
    hasHold: has_hold,
    expires,
  }
}
