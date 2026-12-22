///| Tail runtime logic for `packages/protocol/src/agent-routing.ts` and
/// `packages/protocol/src/agent-routing-quota-probe.ts`.

///|
pub(all) struct MbtRefusalTarget {
  ok : Bool
  is_account : Bool
  index : Int32
  scope : String
}

///|
pub(all) struct MbtRefusalWindowsUpdate {
  windows_json : String
  scoped_json : String?
}

///| Short routing labels by preset ID.
fn short_routing_label(id : String) -> String? {
  match id {
    "grok" => Some("Grok")
    "kimi" => Some("Kimi")
    "copilot" => Some("Copilot")
    "gemini" => Some("Gemini")
    "kiro" => Some("Kiro")
    "hermes" => Some("Hermes")
    "qoder" => Some("Qoder")
    "codebuddy" => Some("CodeBuddy")
    "droid" => Some("Droid")
    "trae" => Some("TraeCode")
    "antigravity" => Some("Antigravity")
    "autohand" => Some("Autohand")
    "deepseek" => Some("DeepSeek")
    _ => None
  }
}

///| Build `HARNESS_LABEL_ENTRIES` from `AGENT_PRESETS` JSON.
pub fn routing_build_harness_label_entries(
  presets_json : String,
) -> FixedArray[@collab_routing.MbtHarnessLabelEntry] {
  let labels : Map[String, String] = Map([])
  let order : Array[String] = []
  fn put_label(k : String, v : String, overwrite : Bool) -> Unit {
    if labels.get(k) is None {
      order.push(k)
      labels[k] = v
    } else if overwrite {
      labels[k] = v
    }
  }
  match parse_raw_json(presets_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(p) => {
            let id = match obj_str(p, "id") {
              Some(s) => s
              None => continue
            }
            let display_name = obj_str(p, "displayName").unwrap_or(id)
            let label = short_routing_label(id).unwrap_or(display_name)
            put_label(id, label, true)
            match obj_str(p, "agentType") {
              Some(at) => if at.length() > 0 { put_label(at, label, true) }
              None => ()
            }
            match obj_arr(p, "launcherNames") {
              Some(launchers) =>
                for j = 0; j < launchers.length(); j = j + 1 {
                  match launchers[j] {
                    String(ln) => put_label(ln, label, false)
                    _ => ()
                  }
                }
              None => ()
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  FixedArray::makei(order.length(), fn(i) {
    let k = order[i]
    { key: k, label: labels[k] }
  })
}

///| Return indices of visible routing choice rows (excluding `machine_mismatch` and `harness_mismatch`).
pub fn routing_visible_choice_indices(rows_json : String) -> FixedArray[Int32] {
  let out : Array[Int32] = []
  match unwrap_sentinel_json(rows_json) {
    Some(Array(rows)) =>
      for i = 0; i < rows.length(); i = i + 1 {
        let mut hidden = false
        match rows[i] {
          Object(row) =>
            match obj_arr(row, "excluded") {
              Some(ex) =>
                for j = 0; j < ex.length(); j = j + 1 {
                  match ex[j] {
                    String("machine_mismatch") | String("harness_mismatch") => {
                      hidden = true
                      break
                    }
                    _ => ()
                  }
                }
              None => ()
            }
          _ => ()
        }
        if !hidden {
          out.push(i.to_int())
        }
      }
    _ => ()
  }
  FixedArray::from_array(out)
}

///| Build `RoutingObservation<RoutingModelOption[]>` JSON from cleaned catalog JSON and observed timestamp.
pub fn routing_model_catalog_observation_json(
  cleaned_json : String,
  has_at : Bool,
  at_ms : Double,
  now : Double,
) -> String? {
  if !has_at || at_ms > now || now - at_ms >= 86_400_000.0 {
    return None
  }
  let models_raw = @collab_routing.routing_model_options_json(cleaned_json)
  match parse_raw_json(models_raw) {
    Some(Array(models)) => {
      if models.length() == 0 {
        return None
      }
      let out : Map[String, Json] = Map([])
      out["value"] = j_arr(models)
      out["observedAt"] = j_str(format_iso_ms(at_ms))
      out["expiresAt"] = j_str(format_iso_ms(at_ms + 86_400_000.0))
      out["source"] = j_str("launch-authority")
      Some(j_obj(out).stringify())
    }
    _ => None
  }
}

///| Evaluate the windowless / balance fallback branch of `routingQuotaObservation`.
pub fn routing_evaluate_windowless_fallback_json(
  has_quota_usages_non_empty : Bool,
  observed : Double,
  now : Double,
  has_allowed : Bool,
  allowed : Bool,
  has_balance : Bool,
  balance_exhausted : Bool,
  exhausted_unitless : Bool,
  is_windowless : Bool,
) -> String? {
  let expires = observed + 900_000.0
  if has_quota_usages_non_empty || expires <= now {
    return None
  }
  let value : Double = if !has_balance {
    if exhausted_unitless {
      0.0
    } else if !is_windowless || !has_allowed || !allowed {
      return None
    } else {
      1.0
    }
  } else if !balance_exhausted {
    100.0
  } else {
    0.0
  }
  let out : Map[String, Json] = Map([])
  out["value"] = j_num(value)
  out["observedAt"] = j_str(format_iso_ms(observed))
  out["expiresAt"] = j_str(format_iso_ms(expires))
  out["source"] = j_str("provider")
  Some(j_obj(out).stringify())
}

///| Format the maximum expiry timestamp across readings as ISO-8601, or None if empty.
pub fn routing_format_max_expiry_iso(expires_list : FixedArray[Double]) -> String? {
  if expires_list.length() == 0 {
    return None
  }
  let mut best = expires_list[0]
  for i = 1; i < expires_list.length(); i = i + 1 {
    if expires_list[i] > best {
      best = expires_list[i]
    }
  }
  Some(format_iso_ms(best))
}

///| Format `RoutingObservation<number>` JSON from observed ms, expires ms, and headroom value.
pub fn routing_format_provider_observation_json(
  value : Double,
  observed : Double,
  expires : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  out["value"] = j_num(value)
  out["observedAt"] = j_str(format_iso_ms(observed))
  out["expiresAt"] = j_str(format_iso_ms(expires))
  out["source"] = j_str("provider")
  j_obj(out).stringify()
}

///| Normalize raw `quotaUsages` / `scopedQuotaUsages` items into `{ label, usedPercent, resetAt, scope? }[]` JSON.
pub fn quota_probe_normalize_usage_windows_json(
  value_json : String,
  scoped : Bool,
) -> String {
  let out : Array[Json] = []
  match unwrap_sentinel_json(value_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(item) => {
            if scoped {
              match obj_trimmed_str(item, "scope") {
                Some(_) => ()
                None => continue
              }
            }
            let entry : Map[String, Json] = Map([])
            match obj_get(item, "label") {
              Some(v) => entry["label"] = v
              None =>
                match obj_get(item, "window") {
                  Some(v) => entry["label"] = v
                  None => ()
                }
            }
            match obj_get(item, "percent") {
              Some(v) => entry["usedPercent"] = v
              None => ()
            }
            match obj_get(item, "resetAt") {
              Some(v) => entry["resetAt"] = v
              None =>
                match obj_get(item, "reset_at") {
                  Some(v) => entry["resetAt"] = v
                  None => ()
                }
            }
            if scoped {
              match obj_get(item, "scope") {
                Some(v) => entry["scope"] = v
                None => ()
              }
            }
            out.push(j_obj(entry))
          }
          _ => ()
        }
      }
    _ => ()
  }
  j_arr(out).stringify()
}

///| Convert stored/current `RoutingQuotaWindow[]` to probe usage windows (`{ ...window, percent: usedPercent }`).
pub fn quota_probe_usage_windows_json(windows_json : String) -> String {
  let out : Array[Json] = []
  match unwrap_sentinel_json(windows_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(w) => {
            let entry : Map[String, Json] = Map([])
            for k, v in w {
              if k == "usedPercent" {
                entry["percent"] = v
              } else if k != "refused" {
                entry[k] = v
              }
            }
            out.push(j_obj(entry))
          }
          _ => ()
        }
      }
    _ => ()
  }
  j_arr(out).stringify()
}

///| Check whether `row` qualifies as verdict-only (windowless) quota account.
pub fn quota_probe_is_verdict_only(
  row_json : String,
  account_allowed_is_true : Bool,
  has_balance : Bool,
) -> Bool {
  if !account_allowed_is_true || has_balance {
    return false
  }
  match unwrap_sentinel_json(row_json) {
    Some(Object(row)) => {
      let usages_empty = match obj_get(row, "quotaUsages") {
        None => true
        Some(Array(a)) => a.length() == 0
        _ => false
      }
      let scoped_empty = match obj_get(row, "scopedQuotaUsages") {
        None => true
        Some(Array(a)) => a.length() == 0
        _ => false
      }
      usages_empty && scoped_empty
    }
    _ => false
  }
}

///| Assemble a `RoutingQuotaRecord` JSON from already-computed account/scoped fields.
pub fn quota_probe_build_record_json(
  row_json : String,
  observed_ms : Double,
  now : Double,
  account_json : String?,
  scoped_expires_at : String?,
  quota_account_json : String?,
) -> String? {
  if account_json is None && scoped_expires_at is None {
    return None
  }
  let row = match unwrap_sentinel_json(row_json) {
    Some(Object(m)) => m
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  out["observedAt"] = j_str(format_iso_ms(observed_ms))
  match account_json {
    Some(aj) =>
      match parse_raw_json(aj) {
        Some(v) => out["account"] = v
        None => ()
      }
    None => ()
  }
  let raw_usages = match obj_get(row, "quotaUsages") {
    Some(v) => wrap_as_sentinel_json(v)
    None => wrap_as_sentinel_json(j_arr([]))
  }
  let norm_usages_raw = quota_probe_normalize_usage_windows_json(raw_usages, false)
  let norm_usages_sentinel = match parse_raw_json(norm_usages_raw) {
    Some(v) => wrap_as_sentinel_json(v)
    None => wrap_as_sentinel_json(j_arr([]))
  }
  let current_windows_raw = @collab_routing.quota_probe_read_windows_json(
    norm_usages_sentinel,
    now,
    false,
  )
  out["windows"] = parse_raw_json(current_windows_raw).unwrap_or(j_arr([]))
  match quota_account_json {
    Some(qaj) =>
      match parse_raw_json(qaj) {
        Some(v) => out["quotaAccount"] = v
        None => ()
      }
    None => ()
  }
  match obj_arr(row, "scopedQuotaUsages") {
    Some(scoped_arr) => {
      let norm_scoped_raw = quota_probe_normalize_usage_windows_json(
        wrap_as_sentinel_json(j_arr(scoped_arr)),
        true,
      )
      let norm_scoped_sentinel = match parse_raw_json(norm_scoped_raw) {
        Some(v) => wrap_as_sentinel_json(v)
        None => wrap_as_sentinel_json(j_arr([]))
      }
      let scoped_windows_raw = @collab_routing.quota_probe_read_windows_json(
        norm_scoped_sentinel,
        now,
        false,
      )
      let scoped_obj : Map[String, Json] = Map([])
      scoped_obj["windows"] = parse_raw_json(scoped_windows_raw).unwrap_or(j_arr([]))
      match scoped_expires_at {
        Some(exp) => scoped_obj["expiresAt"] = j_str(exp)
        None => ()
      }
      out["scoped"] = j_obj(scoped_obj)
    }
    None => ()
  }
  Some(j_obj(out).stringify())
}

///| Compute `routingQuotaAccountPartExpiry` from optional `account.expiresAt` or `observedAtMs + 15m`.
pub fn quota_probe_account_part_expiry(
  account_expires_at : String?,
  observed_at_ms : Double,
) -> String {
  match account_expires_at {
    Some(exp) => exp
    None => format_iso_ms(observed_at_ms + 900_000.0)
  }
}

///| Extract harness prefix from `registration:<harness>` targetId, else `""`.
pub fn quota_probe_extract_target_harness(target_id : String) -> String {
  let prefix = "registration:"
  if target_id.has_prefix(prefix) {
    tail_slice(target_id, prefix.length(), target_id.length())
  } else {
    ""
  }
}

///| Resolve the refusal attribution target window from core-mbt `mode` and candidate `summary`.
pub fn quota_probe_resolve_refusal_target(
  mode : String,
  summary : @collab_routing.MbtRefusalAttributionSummary,
) -> MbtRefusalTarget {
  if mode == "sole_candidate" {
    if summary.soleCandidateIndex < 0 {
      return { ok: false, is_account: false, index: -1, scope: "" }
    }
    return {
      ok: true,
      is_account: summary.soleCandidateIsAccount,
      index: summary.soleCandidateIndex,
      scope: summary.soleCandidateScope,
    }
  }
  if mode == "sole_used_up" || mode == "uniform_scope_used_up" {
    if summary.firstUsedUpIndex < 0 {
      return { ok: false, is_account: false, index: -1, scope: "" }
    }
    return {
      ok: true,
      is_account: summary.firstUsedUpIsAccount,
      index: summary.firstUsedUpIndex,
      scope: summary.firstUsedUpScope,
    }
  }
  if mode == "account_used_up" {
    if summary.accountUsedUpIndex < 0 {
      return { ok: false, is_account: false, index: -1, scope: "" }
    }
    return {
      ok: true,
      is_account: true,
      index: summary.accountUsedUpIndex,
      scope: "account",
    }
  }
  { ok: false, is_account: false, index: -1, scope: "" }
}

///| Mark the attributed window (`usedPercent: 100, refused: true`) in `record.windows` / `record.scoped.windows`.
pub fn quota_probe_apply_refusal_update_json(
  record_json : String,
  target_is_account : Bool,
  target_index : Int32,
) -> MbtRefusalWindowsUpdate {
  let rec = match unwrap_sentinel_json(record_json) {
    Some(Object(m)) => m
    _ => return { windows_json: "[]", scoped_json: None }
  }
  let idx_target = target_index.to_int()
  fn patch_list(arr : Array[Json], should_patch : Bool) -> Array[Json] {
    let out : Array[Json] = []
    for i = 0; i < arr.length(); i = i + 1 {
      if should_patch && i == idx_target {
        match arr[i] {
          Object(w) => {
            let next : Map[String, Json] = Map([])
            for k, v in w {
              next[k] = v
            }
            next["usedPercent"] = j_num(100.0)
            next["refused"] = j_bool(true)
            out.push(j_obj(next))
          }
          other => out.push(other)
        }
      } else {
        out.push(arr[i])
      }
    }
    out
  }
  let windows_arr = obj_arr(rec, "windows").unwrap_or([])
  let next_windows = patch_list(windows_arr, target_is_account)
  let next_scoped : String? = match obj_obj(rec, "scoped") {
    Some(s) => {
      let s_arr = obj_arr(s, "windows").unwrap_or([])
      Some(j_arr(patch_list(s_arr, !target_is_account)).stringify())
    }
    None => None
  }
  { windows_json: j_arr(next_windows).stringify(), scoped_json: next_scoped }
}

///| Build usage object JSON for `routingQuotaRecordWithWindows`.
pub fn quota_probe_build_usage_for_windows_json(
  observed_at : String,
  windows_json : String,
  scoped_json : String?,
  quota_account_json : String?,
) -> String {
  let usage : Map[String, Json] = Map([])
  usage["quotaSource"] = j_str("provider_api")
  usage["quotaObservedAt"] = j_str(observed_at)
  let norm_w = quota_probe_usage_windows_json(windows_json)
  usage["quotaUsages"] = parse_raw_json(norm_w).unwrap_or(j_arr([]))
  match scoped_json {
    Some(sj) => {
      let norm_s = quota_probe_usage_windows_json(sj)
      usage["scopedQuotaUsages"] = parse_raw_json(norm_s).unwrap_or(j_arr([]))
    }
    None => ()
  }
  match quota_account_json {
    Some(qaj) =>
      match unwrap_sentinel_json(qaj) {
        Some(v) => usage["quotaAccount"] = v
        None => ()
      }
    None => ()
  }
  j_obj(usage).stringify()
}

///| Assemble final `RoutingQuotaRecord` JSON for `routingQuotaRecordWithWindows`.
pub fn quota_probe_assemble_record_with_windows_json(
  observed_at : String,
  windows_json : String,
  scoped_json : String?,
  account_json : String?,
  quota_account_json : String?,
  expires_at : String?,
) -> String? {
  if account_json is None && expires_at is None {
    return None
  }
  let out : Map[String, Json] = Map([])
  out["observedAt"] = j_str(observed_at)
  out["windows"] = unwrap_sentinel_json(windows_json).unwrap_or(j_arr([]))
  match account_json {
    Some(aj) =>
      match unwrap_sentinel_json(aj) {
        Some(v) => out["account"] = v
        None => ()
      }
    None => ()
  }
  match quota_account_json {
    Some(qaj) =>
      match unwrap_sentinel_json(qaj) {
        Some(v) => out["quotaAccount"] = v
        None => ()
      }
    None => ()
  }
  match scoped_json {
    Some(sj) => {
      let s_obj : Map[String, Json] = Map([])
      s_obj["windows"] = unwrap_sentinel_json(sj).unwrap_or(j_arr([]))
      match expires_at {
        Some(exp) => s_obj["expiresAt"] = j_str(exp)
        None => ()
      }
      out["scoped"] = j_obj(s_obj)
    }
    None => ()
  }
  Some(j_obj(out).stringify())
}

///| Rebuild one merged quota window JSON when high-water values changed.
pub fn quota_probe_rebuild_merged_window_json(
  window_json : String,
  used_percent : Double,
  refused : Bool,
) -> String {
  match unwrap_sentinel_json(window_json) {
    Some(Object(w)) => {
      let out : Map[String, Json] = Map([])
      for k, v in w {
        if k != "refused" {
          out[k] = v
        }
      }
      out["usedPercent"] = j_num(used_percent)
      if refused {
        out["refused"] = j_bool(true)
      }
      j_obj(out).stringify()
    }
    _ => "{}"
  }
}
