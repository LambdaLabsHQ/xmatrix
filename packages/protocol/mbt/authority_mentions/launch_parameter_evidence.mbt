///|
let machine_network_fresh_ms : Double = 900000.0

///|
let machine_network_stale_ms : Double = 7200000.0

///|
fn is_harness_id(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len < 1 || len > max_len {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !(is_ascii_lower(c0) || is_ascii_digit(c0)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) ||
      is_ascii_digit(c) ||
      c == 0x2E ||
      c == 0x5F ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_prefixed_digits(s : String, prefix : String, max_digits : Int) -> Bool {
  if !s.has_prefix(prefix) {
    return false
  }
  let plen = prefix.length()
  let dlen = s.length() - plen
  if dlen < 1 || dlen > max_digits {
    return false
  }
  for i = plen; i < s.length(); i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_lower_alpha_len(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len < 1 || len > max_len {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_lower(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_fit_level_key(s : String) -> Bool {
  s.length() == 1 &&
  s.code_unit_at(0).to_int() >= 0x30 &&
  s.code_unit_at(0).to_int() <= 0x33
}

///|
fn is_finite_double(v : Double) -> Bool {
  !(v.is_nan() || v.is_inf())
}

///|
fn as_unit_number(v : Json?, low : Double, high : Double) -> Double? {
  match v {
    Some(Number(n, ..)) =>
      if is_finite_double(n) && n >= low && n <= high { Some(n) } else { None }
    _ => None
  }
}

///|
fn as_safe_int(v : Json?, low : Double, high : Double) -> Double? {
  match as_unit_number(v, low, high) {
    Some(n) => if n.trunc() == n { Some(n) } else { None }
    None => None
  }
}

///|
fn as_valid_text(v : Json?, limit : Int) -> String? {
  match v {
    Some(String(s)) =>
      if s.length() > 0 && s.length() <= limit && !has_control_char(s) {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn get_opt_field(map : Map[String, Json], key : String) -> Json? {
  match map.get(key) {
    Some(v) => if is_undefined_sentinel(v) { None } else { Some(v) }
    None => None
  }
}

///|
fn parse_opt_unit(
  map : Map[String, Json],
  key : String,
  low : Double,
  high : Double,
) -> (Bool, Double?) {
  match get_opt_field(map, key) {
    None => (true, None)
    Some(v) =>
      match as_unit_number(Some(v), low, high) {
        Some(n) => (true, Some(n))
        None => (false, None)
      }
  }
}

///|
fn parse_opt_unit_pair(
  map : Map[String, Json],
  k1 : String,
  hi1 : Double,
  k2 : String,
) -> (Bool, (Double, Double)?) {
  match (get_opt_field(map, k1), get_opt_field(map, k2)) {
    (None, None) => (true, None)
    (Some(v1), Some(v2)) =>
      match (as_unit_number(Some(v1), 0.0, hi1), as_unit_number(Some(v2), 0.0, 1.0)) {
        (Some(n1), Some(n2)) => (true, Some((n1, n2)))
        _ => (false, None)
      }
    _ => (false, None)
  }
}

///|
fn matches_handle(kind : Int, s : String) -> Bool {
  if kind == 0 {
    is_harness_id(s, 64)
  } else if kind == 1 {
    is_prefixed_digits(s, "candidate_", 3)
  } else if kind == 2 {
    is_prefixed_digits(s, "model_", 3)
  } else if kind == 3 {
    is_prefixed_digits(s, "workspace_", 3)
  } else if kind == 4 {
    s == "placement_any" || s == "placement_stationary"
  } else {
    is_lower_alpha_len(s, 20)
  }
}

///|
fn parse_distribution(
  probs_val : Json?,
  handle_kind : Int,
  selected_val : Json?,
  limit : Int,
) -> (String, Map[String, Json])? {
  let selected = match selected_val {
    Some(String(s)) => if matches_handle(handle_kind, s) { s } else { return None }
    _ => return None
  }
  let map = match probs_val {
    Some(v) =>
      match is_plain_json_object(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  if map.length() > limit {
    return None
  }
  let out : Map[String, Json] = Map([])
  let mut ok = true
  map.each(fn(k, v) {
    if !ok {
      return
    }
    match v {
      Number(n, ..) =>
        if matches_handle(handle_kind, k) && is_finite_double(n) {
          out.set(k, Json::number(n))
        } else {
          ok = false
        }
      _ => ok = false
    }
  })
  if ok { Some((selected, out)) } else { None }
}

///|
fn parse_stage(val : Json, handle_kind : Int) -> Json? {
  let map = match is_plain_json_object(val) {
    Some(m) => m
    None => return None
  }
  let digest = match map.get("inputDigest") {
    Some(String(s)) => if is_sha256_hex(s) { s } else { return None }
    _ => return None
  }
  let (selected, probs) = match
    parse_distribution(map.get("probabilities"), handle_kind, map.get("selected"), 100) {
    Some(p) => p
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out.set("inputDigest", Json::string(digest))
  out.set("selected", Json::string(selected))
  out.set("probabilities", Json::object(probs))
  Some(Json::object(out))
}

///|
fn parse_fit(val : Json) -> Json? {
  let map = match is_plain_json_object(val) {
    Some(m) => m
    None => return None
  }
  let digest = match map.get("inputDigest") {
    Some(String(s)) => if is_sha256_hex(s) { s } else { return None }
    _ => return None
  }
  let raw_scores = match map.get("scores") {
    Some(v) =>
      match is_plain_json_object(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  if raw_scores.length() == 0 || raw_scores.length() > 100 {
    return None
  }
  let scores_out : Map[String, Json] = Map([])
  let mut ok = true
  raw_scores.each(fn(harness, reading_val) {
    if !ok || !is_harness_id(harness, 64) {
      ok = false
      return
    }
    let reading = match is_plain_json_object(reading_val) {
      Some(m) => m
      None => {
        ok = false
        return
      }
    }
    let score = match as_unit_number(reading.get("score"), 0.0, 3.0) {
      Some(n) => n
      None => {
        ok = false
        return
      }
    }
    let raw_probs = match reading.get("probabilities") {
      Some(v) =>
        match is_plain_json_object(v) {
          Some(m) => m
          None => {
            ok = false
            return
          }
        }
      None => {
        ok = false
        return
      }
    }
    let probs_out : Map[String, Json] = Map([])
    raw_probs.each(fn(level, prob_val) {
      if !ok {
        return
      }
      match as_unit_number(Some(prob_val), 0.0, 1.0) {
        Some(n) =>
          if is_fit_level_key(level) {
            probs_out.set(level, Json::number(n))
          } else {
            ok = false
          }
        None => ok = false
      }
    })
    if ok {
      let entry : Map[String, Json] = Map([])
      entry.set("score", Json::number(score))
      entry.set("probabilities", Json::object(probs_out))
      scores_out.set(harness, Json::object(entry))
    }
  })
  if !ok {
    return None
  }
  let out : Map[String, Json] = Map([])
  out.set("inputDigest", Json::string(digest))
  out.set("scores", Json::object(scores_out))
  Some(Json::object(out))
}

///|
fn parse_network_timestamp(v : Json?, now : Double, age : Double) -> (String, Double)? {
  match v {
    Some(String(s)) =>
      match parse_iso_ms(s) {
        Some(at) =>
          if at <= now && now - at <= age {
            Some((format_iso_ms(at), at))
          } else {
            None
          }
        None => None
      }
    _ => None
  }
}

///|
fn parse_endpoint_observation(val : Json, now : Double) -> (Map[String, Json], Double)? {
  let map = match is_plain_json_object(val) {
    Some(m) => m
    None => return None
  }
  let (observed_at, observed_ms) = match
    parse_network_timestamp(map.get("observedAt"), now, machine_network_stale_ms) {
    Some(p) => p
    None => return None
  }
  if !(map.get("protocol") is Some(String("https"))) {
    return None
  }
  let attempts = match as_safe_int(map.get("attempts"), 1.0, 100.0) {
    Some(n) => n
    None => return None
  }
  let failures = match as_safe_int(map.get("failures"), 0.0, attempts) {
    Some(n) => n
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out.set("observedAt", Json::string(observed_at))
  out.set("protocol", Json::string("https"))
  out.set("attempts", Json::number(attempts))
  out.set("failures", Json::number(failures))
  if failures < attempts {
    let median = as_unit_number(map.get("latencyMedianMs"), 0.0, 20000.0)
    let p95 = as_unit_number(map.get("latencyP95Ms"), 0.0, 20000.0)
    let jitter = as_unit_number(map.get("jitterMs"), 0.0, 20000.0)
    match median {
      Some(n) => out.set("latencyMedianMs", Json::number(n))
      None => ()
    }
    match p95 {
      Some(n) => out.set("latencyP95Ms", Json::number(n))
      None => ()
    }
    match jitter {
      Some(n) => out.set("jitterMs", Json::number(n))
      None => ()
    }
    match (median, p95) {
      (Some(m), Some(p)) => if m > p { return None }
      _ => ()
    }
  }
  Some((out, observed_ms))
}

///|
fn parse_transfer_observation(val : Json, now : Double) -> Json? {
  let map = match is_plain_json_object(val) {
    Some(m) => m
    None => return None
  }
  let (observed_at, _) = match
    parse_network_timestamp(map.get("observedAt"), now, machine_network_stale_ms) {
    Some(p) => p
    None => return None
  }
  let bytes = match as_safe_int(map.get("bytes"), 1.0, 4194304.0) {
    Some(n) => n
    None => return None
  }
  let duration_ms = match as_unit_number(map.get("durationMs"), 1.0, 20000.0) {
    Some(n) => n
    None => return None
  }
  let mbps = match as_unit_number(map.get("mbps"), 0.0, 1000000.0) {
    Some(n) => n
    None => return None
  }
  let short_sample = match map.get("shortSample") {
    Some(True) => true
    Some(False) => false
    _ => return None
  }
  if short_sample != (duration_ms < 250.0) ||
    (mbps - bytes * 8.0 / duration_ms / 1000.0).abs() > 0.001 {
    return None
  }
  let out : Map[String, Json] = Map([])
  out.set("observedAt", Json::string(observed_at))
  out.set("bytes", Json::number(bytes))
  out.set("durationMs", Json::number(duration_ms))
  out.set("mbps", Json::number(mbps))
  out.set("shortSample", Json::boolean(short_sample))
  match as_unit_number(map.get("loadedLatencyMs"), 0.0, 20000.0) {
    Some(n) => out.set("loadedLatencyMs", Json::number(n))
    None => ()
  }
  Some(Json::object(out))
}

///|
fn parse_machine_network_observation(val : Json, now : Double) -> Json? {
  let map = match is_plain_json_object(val) {
    Some(m) => m
    None => return None
  }
  if !(map.get("target") is Some(String("cloudflare-speed"))) {
    return None
  }
  let (out, base_ms) = match parse_endpoint_observation(val, now) {
    Some(p) => p
    None => return None
  }
  out.set("target", Json::string("cloudflare-speed"))
  if now - base_ms > machine_network_fresh_ms {
    out.set("stale", Json::boolean(true))
  }
  for key in ["download", "upload"] {
    match map.get(key) {
      Some(v) =>
        match parse_transfer_observation(v, now) {
          Some(t) => out.set(key, t)
          None => ()
        }
      None => ()
    }
  }
  match map.get("packetLoss") {
    Some(loss_val) =>
      match is_plain_json_object(loss_val) {
        Some(loss) =>
          if loss.get("target") is Some(String("1.1.1.1")) &&
            loss.get("protocol") is Some(String("icmp")) {
            match as_safe_int(loss.get("sent"), 20.0, 100.0) {
              Some(sent) =>
                match as_safe_int(loss.get("received"), 1.0, sent) {
                  Some(received) => {
                    let loss_out : Map[String, Json] = Map([])
                    loss_out.set("target", Json::string("1.1.1.1"))
                    loss_out.set("protocol", Json::string("icmp"))
                    loss_out.set("sent", Json::number(sent))
                    loss_out.set("received", Json::number(received))
                    out.set("packetLoss", Json::object(loss_out))
                  }
                  None => ()
                }
              None => ()
            }
          }
        None => ()
      }
    None => ()
  }
  match map.get("hub") {
    Some(v) =>
      match parse_endpoint_observation(v, now) {
        Some((hub_map, _)) => out.set("hub", Json::object(hub_map))
        None => ()
      }
    None => ()
  }
  match map.get("harnesses") {
    Some(v) =>
      match is_plain_json_object(v) {
        Some(hmap) =>
          if hmap.length() <= 32 {
            let harnesses_out : Map[String, Json] = Map([])
            hmap.each(fn(k, entry) {
              if is_harness_id(k, 32) {
                match parse_endpoint_observation(entry, now) {
                  Some((ep, _)) => harnesses_out.set(k, Json::object(ep))
                  None => ()
                }
              }
            })
            if harnesses_out.length() > 0 {
              out.set("harnesses", Json::object(harnesses_out))
            }
          }
        None => ()
      }
    None => ()
  }
  Some(Json::object(out))
}

///|
fn parse_optional_iso_at(map : Map[String, Json], key : String) -> (Bool, String?) {
  match get_opt_field(map, key) {
    None => (true, None)
    Some(String(s)) =>
      if s.length() <= 40 && parse_iso_ms(s) is Some(_) {
        (true, Some(s))
      } else {
        (false, None)
      }
    Some(_) => (false, None)
  }
}

///|
fn set_opt_string(map : Map[String, Json], key : String, val : String?) -> Unit {
  match val {
    Some(s) => map.set(key, Json::string(s))
    None => ()
  }
}

///|
fn set_opt_number(map : Map[String, Json], key : String, val : Double?) -> Unit {
  match val {
    Some(n) => map.set(key, Json::number(n))
    None => ()
  }
}

///|
fn set_opt_json(map : Map[String, Json], key : String, val : Json?) -> Unit {
  match val {
    Some(v) => map.set(key, v)
    None => ()
  }
}

///|
fn parse_placement(val : Json, evaluated_at : Double) -> Json? {
  let map = match is_plain_json_object(val) {
    Some(m) => m
    None => return None
  }
  if !(map.get("profile") is Some(String("balanced"))) {
    return None
  }
  let raw_ranking = match map.get("ranking") {
    Some(Array(arr)) => arr
    _ => return None
  }
  if raw_ranking.length() == 0 || raw_ranking.length() > 8 {
    return None
  }
  let ranking_out : Array[Json] = []
  for i = 0; i < raw_ranking.length(); i = i + 1 {
    let item = match is_plain_json_object(raw_ranking[i]) {
      Some(m) => m
      None => return None
    }
    let harness = match item.get("harness") {
      Some(String(s)) => if is_harness_id(s, 64) { s } else { return None }
      _ => return None
    }
    let machine_id = match as_valid_text(item.get("machineId"), 128) {
      Some(s) => s
      None => return None
    }
    let machine_name : String? = match get_opt_field(item, "machineName") {
      None => None
      Some(v) =>
        match as_valid_text(Some(v), 200) {
          Some(s) => Some(s)
          None => return None
        }
    }
    let fit = match as_unit_number(item.get("fit"), 0.0, 1.0) {
      Some(n) => n
      None => return None
    }
    let (ok_hr, headroom) = parse_opt_unit(item, "headroom", -1000.0, 1.0)
    let (ok_qp, quota_pace) = parse_opt_unit(item, "quotaPace", 0.0, 1000000000000.0)
    let (ok_nq, network_quality) = parse_opt_unit(item, "networkQuality", 0.0, 1.0)
    let frontier = match item.get("frontier") {
      Some(True) => true
      Some(False) => false
      _ => return None
    }
    let utility = match as_unit_number(item.get("utility"), -1000.0, 2.0) {
      Some(n) => n
      None => return None
    }
    let described : Bool? = match get_opt_field(item, "described") {
      None => None
      Some(True) => Some(true)
      Some(False) => Some(false)
      Some(_) => return None
    }
    let (ok_sf, startup_failed_at) = parse_optional_iso_at(item, "startupFailedAt")
    let (ok_ua, unanswered_at) = parse_optional_iso_at(item, "unansweredAt")
    let (ok_mu, machine_unanswered_at) = parse_optional_iso_at(item, "machineUnansweredAt")
    let (ok_pa, prior_attempt_failed_at) = parse_optional_iso_at(item, "priorAttemptFailedAt")
    let (ok_sp, startup_pair) = parse_opt_unit_pair(
      item, "startupLatencyMs", 86400000.0, "startupQuality",
    )
    let (ok_rp, response_pair) = parse_opt_unit_pair(
      item, "responseLatencyMs", 86400000.0, "responseQuality",
    )
    if !(ok_hr && ok_qp && ok_nq && ok_sf && ok_ua && ok_mu && ok_pa && ok_sp && ok_rp) {
      return None
    }
    let network : Json? = match get_opt_field(item, "network") {
      None => None
      Some(v) =>
        match (parse_machine_network_observation(v, evaluated_at), network_quality) {
          (Some(net), Some(_)) => Some(net)
          _ => return None
        }
    }
    let cand : Map[String, Json] = Map([])
    cand.set("harness", Json::string(harness))
    cand.set("machineId", Json::string(machine_id))
    set_opt_string(cand, "machineName", machine_name)
    cand.set("fit", Json::number(fit))
    set_opt_number(cand, "headroom", headroom)
    set_opt_number(cand, "quotaPace", quota_pace)
    cand.set("frontier", Json::boolean(frontier))
    cand.set("utility", Json::number(utility))
    match described {
      Some(b) => cand.set("described", Json::boolean(b))
      None => ()
    }
    set_opt_string(cand, "startupFailedAt", startup_failed_at)
    set_opt_string(cand, "unansweredAt", unanswered_at)
    set_opt_string(cand, "machineUnansweredAt", machine_unanswered_at)
    set_opt_string(cand, "priorAttemptFailedAt", prior_attempt_failed_at)
    set_opt_json(cand, "network", network)
    set_opt_number(cand, "networkQuality", network_quality)
    match startup_pair {
      Some((l, q)) => {
        cand.set("startupLatencyMs", Json::number(l))
        cand.set("startupQuality", Json::number(q))
      }
      None => ()
    }
    match response_pair {
      Some((l, q)) => {
        cand.set("responseLatencyMs", Json::number(l))
        cand.set("responseQuality", Json::number(q))
      }
      None => ()
    }
    ranking_out.push(Json::object(cand))
  }
  let out : Map[String, Json] = Map([])
  out.set("profile", Json::string("balanced"))
  out.set("ranking", Json::array(ranking_out))
  Some(Json::object(out))
}

///|
#export_name("parseLaunchParameterEvidenceJson")
pub fn parse_launch_parameter_evidence_json(raw : String) -> String? {
  let root = match unwrap_sentinel_envelope(raw) {
    Some(v) => v
    None => return None
  }
  let row = match is_plain_json_object(root) {
    Some(m) => m
    None => return None
  }
  let rubric_version = match as_valid_text(row.get("rubricVersion"), 80) {
    Some(s) => s
    None => return None
  }
  let evaluated_at = match as_valid_text(row.get("evaluatedAt"), 40) {
    Some(s) => s
    None => return None
  }
  let evaluated_at_ms = match parse_iso_ms(evaluated_at) {
    Some(ms) => ms
    None => return None
  }
  let input_digest = match as_valid_text(row.get("inputDigest"), 128) {
    Some(s) => if is_sha256_hex(s) { s } else { return None }
    None => return None
  }
  let selected = match row.get("selections") {
    Some(v) =>
      match is_plain_json_object(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let raw_choices = match row.get("choices") {
    Some(Array(arr)) => arr
    _ => return None
  }
  if raw_choices.length() < 1 || raw_choices.length() > 3 {
    return None
  }
  let keeps_default = rubric_version == "registration-parameters-v12"
  let is_v9_to_v12 = rubric_version == "registration-parameters-v9" ||
    rubric_version == "registration-parameters-v10" ||
    rubric_version == "registration-parameters-v11" ||
    rubric_version == "registration-parameters-v12"
  let is_v11_or_v12 = rubric_version == "registration-parameters-v11" ||
    rubric_version == "registration-parameters-v12"
  let raw_model = get_opt_field(selected, "model")
  let skips_model = is_v9_to_v12 && raw_model is None
  let sel_model : String? = if skips_model {
    None
  } else {
    match as_valid_text(raw_model, 160) {
      Some(s) => Some(s)
      None => return None
    }
  }
  let sel_effort : String? = match get_opt_field(selected, "effort") {
    None => None
    Some(v) =>
      match as_valid_text(Some(v), 80) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let workspace_kind = match selected.get("workspaceKind") {
    Some(String(s)) =>
      if s == "repo" || s == "local-path" || s == "managed" { s } else { return None }
    _ => return None
  }
  let sel_repo : String? = match get_opt_field(selected, "repo") {
    None => None
    Some(v) =>
      if workspace_kind != "repo" {
        return None
      } else {
        match as_valid_text(Some(v), 300) {
          Some(s) => Some(s)
          None => return None
        }
      }
  }
  let choices_out : Array[Json] = []
  let mut seen_model = false
  let mut seen_workspace = false
  let mut seen_placement = false
  for i = 0; i < raw_choices.length(); i = i + 1 {
    let item = match is_plain_json_object(raw_choices[i]) {
      Some(m) => m
      None => return None
    }
    let key = match item.get("key") {
      Some(String(s)) => s
      _ => return None
    }
    let handle_kind = if key == "modelEffort" {
      if seen_model { return None }
      seen_model = true
      2
    } else if key == "workspace" {
      if seen_workspace { return None }
      seen_workspace = true
      3
    } else if key == "placement" {
      if seen_placement { return None }
      seen_placement = true
      4
    } else {
      return None
    }
    let (choice_sel, probs) = match
      parse_distribution(item.get("probabilities"), handle_kind, item.get("selected"), 100) {
      Some(p) => p
      None => return None
    }
    let has_only = match get_opt_field(item, "only") {
      None => false
      Some(True) =>
        if is_v11_or_v12 &&
          probs.length() == 1 &&
          probs.get(choice_sel) is Some(Number(1.0, ..)) {
          true
        } else {
          return None
        }
      Some(_) => return None
    }
    let choice_obj : Map[String, Json] = Map([])
    choice_obj.set("key", Json::string(key))
    choice_obj.set("selected", Json::string(choice_sel))
    choice_obj.set("probabilities", Json::object(probs))
    if has_only {
      choice_obj.set("only", Json::boolean(true))
    }
    choices_out.push(Json::object(choice_obj))
  }
  let model_mismatch = if keeps_default {
    !skips_model && !seen_model
  } else {
    seen_model == skips_model
  }
  if model_mismatch || !seen_workspace {
    return None
  }
  let harness_out : Json? = match get_opt_field(row, "harness") {
    None => None
    Some(v) =>
      match parse_stage(v, 0) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let env_out : Json? = match get_opt_field(row, "environment") {
    None => None
    Some(v) =>
      match parse_stage(v, 1) {
        Some(s) => Some(s)
        None => return None
      }
  }
  let fit_out : Json? = match get_opt_field(row, "fit") {
    None => None
    Some(v) =>
      match parse_fit(v) {
        Some(f) => Some(f)
        None => return None
      }
  }
  let placement_out : Json? = match get_opt_field(row, "placement") {
    None => None
    Some(v) =>
      match parse_placement(v, evaluated_at_ms) {
        Some(p) => Some(p)
        None => return None
      }
  }
  let intent_out : Json? = match get_opt_field(row, "intent") {
    None => None
    Some(v) => {
      let reading = match is_plain_json_object(v) {
        Some(m) => m
        None => return None
      }
      match reading.get("source") {
        Some(String("author")) => {
          let m : Map[String, Json] = Map([])
          m.set("source", Json::string("author"))
          Some(Json::object(m))
        }
        Some(String("draft")) => {
          let m : Map[String, Json] = Map([])
          m.set("source", Json::string("draft"))
          Some(Json::object(m))
        }
        Some(String("jev")) =>
          if reading.get("selected") is Some(String("summon")) {
            match
              parse_distribution(
                reading.get("probabilities"),
                5,
                Some(Json::string("summon")),
                8,
              ) {
              Some((_, probs)) => {
                let m : Map[String, Json] = Map([])
                m.set("source", Json::string("jev"))
                m.set("selected", Json::string("summon"))
                m.set("probabilities", Json::object(probs))
                Some(Json::object(m))
              }
              None => return None
            }
          } else {
            return None
          }
        _ => return None
      }
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("rubricVersion", Json::string(rubric_version))
  out.set("evaluatedAt", Json::string(evaluated_at))
  out.set("inputDigest", Json::string(input_digest))
  set_opt_json(out, "harness", harness_out)
  set_opt_json(out, "fit", fit_out)
  set_opt_json(out, "placement", placement_out)
  set_opt_json(out, "environment", env_out)
  set_opt_json(out, "intent", intent_out)
  let sel_out : Map[String, Json] = Map([])
  set_opt_string(sel_out, "model", sel_model)
  set_opt_string(sel_out, "effort", sel_effort)
  sel_out.set("workspaceKind", Json::string(workspace_kind))
  set_opt_string(sel_out, "repo", sel_repo)
  out.set("selections", Json::object(sel_out))
  out.set("choices", Json::array(choices_out))
  Some(Json::object(out).stringify())
}
