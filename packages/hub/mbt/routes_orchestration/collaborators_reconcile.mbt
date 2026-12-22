///|
/// Effect-as-Data planners, birthplace matchers, direct-action resolvers,
/// and runtime-port payload builders for `packages/hub/src/channel-collaborators-reconcile.ts`.

///|
fn strip_leading_at_signs(s : String) -> String {
  let t = js_trim(s)
  let mut i = 0
  while i < t.length() {
    let cu = cu_at(t, i)
    if cu == 0x40 || cu == 0xFF20 {
      i = i + 1
    } else {
      break
    }
  }
  sub_str(t, i, t.length())
}

///|
fn resolve_target_ordinal_opt(target : String, explicit : Int?) -> Int? {
  match explicit {
    Some(o) if o >= 1 => return Some(o)
    _ => ()
  }
  let t = js_trim(target)
  let colon = last_index_of_cu(t, 0x3A)
  if colon < 0 || colon == t.length() - 1 {
    return None
  }
  parse_pos_int_str(sub_str(t, colon + 1, t.length()))
}

///|
fn strip_ordinal_suffix(target : String) -> String {
  let colon = last_index_of_cu(target, 0x3A)
  if colon < 0 || colon == target.length() - 1 {
    return target
  }
  match parse_pos_int_str(sub_str(target, colon + 1, target.length())) {
    Some(_) => sub_str(target, 0, colon)
    None => target
  }
}

///|
fn build_launch_tags_map(
  spec : Map[String, Json],
  omit_harness : Bool,
) -> Map[String, Json] {
  let tags : Map[String, Json] = Map([])
  if !omit_harness {
    match j_get_str(spec, "agent") {
      Some(agent) if agent.length() > 0 && to_ascii_lower(agent) != "auto" =>
        tags["harness"] = Json::string(agent)
      _ => ()
    }
  }
  j_set_opt_str(tags, "machine", j_get_nonempty_str(spec, "machine"))
  j_set_opt_str(tags, "model", j_get_nonempty_str(spec, "model"))
  j_set_opt_str(tags, "effort", j_get_nonempty_str(spec, "effort"))
  j_set_opt_str(tags, "repo", j_get_nonempty_str(spec, "repo"))
  j_set_opt_str(tags, "pwd", j_get_nonempty_str(spec, "pwd"))
  tags
}

///|
#export_name("buildHandoffBirthplaceUpdateModeJson")
pub fn build_handoff_birthplace_update_mode_json(to_json : String) -> String {
  let to_obj = parse_json_obj_opt(to_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string("update")
  out["clearOrdinal"] = Json::boolean(true)
  match j_get_str(to_obj, "agent") {
    Some(a) if a.length() > 0 && to_ascii_lower(a) != "auto" =>
      out["agent"] = Json::string(a)
    _ => ()
  }
  j_set_opt_str(out, "machine", j_get_nonempty_str(to_obj, "machine"))
  j_set_opt_str(out, "model", j_get_nonempty_str(to_obj, "model"))
  j_set_opt_str(out, "effort", j_get_nonempty_str(to_obj, "effort"))
  j_set_opt_str(out, "repo", j_get_nonempty_str(to_obj, "repo"))
  j_set_opt_str(out, "pwd", j_get_nonempty_str(to_obj, "pwd"))
  j_set_opt_str(out, "goal", j_get_nonempty_str(to_obj, "goal"))
  Json::object(out).stringify()
}

///|
fn match_born_facts_pairs(
  born_json : String,
  facts_json : String,
) -> Array[(Map[String, Json], Map[String, Json], Int)] {
  let by_id : Map[String, Map[String, Json]] = Map([])
  let by_ord : Map[Int, Map[String, Json]] = Map([])
  match parse_json_opt(facts_json) {
    Some(Array(facts)) =>
      for item in facts {
        match j_obj(item) {
          Some(f) => {
            match j_get_str(f, "instanceId") {
              Some(id) if id.length() > 0 => by_id[id] = f
              _ => ()
            }
            match j_get_int(f, "ordinal") {
              Some(ord) => by_ord[ord] = f
              None => ()
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  let matched : Array[(Map[String, Json], Map[String, Json], Int)] = []
  match parse_json_opt(born_json) {
    Some(Array(born)) =>
      for item in born {
        let entry = match j_obj(item) {
          Some(e) => e
          None => continue
        }
        let iid = j_get_str(entry, "instanceId").unwrap_or("")
        let fact_opt = match by_id.get(iid) {
          Some(f) => Some(f)
          None =>
            match j_get_int(entry, "ordinal") {
              Some(ord) => by_ord.get(ord)
              None => None
            }
        }
        match fact_opt {
          Some(f) =>
            match j_get_int(f, "ordinal") {
              Some(ord) => matched.push((entry, f, ord))
              None => ()
            }
          None => ()
        }
      }
    _ => ()
  }
  matched
}

///|
#export_name("buildBirthplaceLiveInstancesJson")
pub fn build_birthplace_live_instances_json(
  born_json : String,
  facts_json : String,
) -> String {
  let pairs = match_born_facts_pairs(born_json, facts_json)
  let out : Array[Json] = []
  for pair in pairs {
    let (entry, fact, ord) = pair
    let m : Map[String, Json] = Map([])
    let iid = match j_get_str(fact, "instanceId") {
      Some(s) if s.length() > 0 => s
      _ => j_get_str(entry, "instanceId").unwrap_or("")
    }
    m["instanceId"] = Json::string(iid)
    match j_get_num(entry, "selectionIndex") {
      Some(idx) => m["selectionIndex"] = Json::number(idx)
      None => ()
    }
    m["agent"] = Json::string(j_get_str(fact, "agent").unwrap_or(""))
    m["ordinal"] = Json::number(ord.to_double())
    j_set_opt_str(m, "machine", j_get_nonempty_str(fact, "machine"))
    j_set_opt_str(m, "model", j_get_nonempty_str(fact, "model"))
    j_set_opt_str(m, "effort", j_get_nonempty_str(fact, "effort"))
    j_set_opt_str(m, "repo", j_get_nonempty_str(fact, "repo"))
    j_set_opt_str(m, "pwd", j_get_nonempty_str(fact, "pwd"))
    j_set_opt_str(m, "goal", j_get_nonempty_str(fact, "goal"))
    out.push(Json::object(m))
  }
  Json::array(out).stringify()
}

///|
#export_name("buildBirthplaceDeleteStopActionsJson")
pub fn build_birthplace_delete_stop_actions_json(
  born_json : String,
  facts_json : String,
) -> String {
  let pairs = match_born_facts_pairs(born_json, facts_json)
  let seen : Map[Int, Bool] = Map([])
  let out : Array[Json] = []
  for pair in pairs {
    let (entry, fact, ord) = pair
    if seen.contains(ord) {
      continue
    }
    seen[ord] = true
    let agent = j_get_str(fact, "agent").unwrap_or("")
    let iid = match j_get_str(fact, "instanceId") {
      Some(s) if s.length() > 0 => s
      _ => j_get_str(entry, "instanceId").unwrap_or("")
    }
    let m : Map[String, Json] = Map([])
    m["kind"] = Json::string("stop")
    m["target"] = Json::string(agent + ":" + ord.to_string())
    m["ordinal"] = Json::number(ord.to_double())
    m["instanceId"] = Json::string(iid)
    out.push(Json::object(m))
  }
  Json::array(out).stringify()
}

///|
fn direct_action_err(msg : String) -> String {
  let out : Map[String, Json] = Map([])
  out["plan"] = Json::string("error")
  out["status"] = Json::number(400.0)
  out["error"] = Json::string(msg)
  Json::object(out).stringify()
}

///|
#export_name("planDirectCollaboratorActionJson")
pub fn plan_direct_collaborator_action_json(
  action_json : String,
  facts_json : String,
  has_stop_all : Bool,
  has_interrupt : Bool,
  has_reborn : Bool,
) -> String {
  let action = match parse_json_obj_opt(action_json) {
    Some(m) => m
    None => return direct_action_err("A target instance address or instanceId is required")
  }
  let facts : Array[Map[String, Json]] = []
  match parse_json_opt(facts_json) {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(f) => facts.push(f)
          None => ()
        }
      }
    _ => ()
  }
  let kind = j_get_str(action, "kind").unwrap_or("")
  if kind == "stop_all" {
    let out : Map[String, Json] = Map([])
    if has_stop_all {
      out["plan"] = Json::string("stop_all_port")
      j_set_opt_str(out, "reason", j_get_nonempty_str(action, "reason"))
      return Json::object(out).stringify()
    }
    let stop_actions : Array[Json] = []
    for f in facts {
      match j_get_int(f, "ordinal") {
        Some(ord) => {
          let m : Map[String, Json] = Map([])
          m["kind"] = Json::string("stop")
          m["target"] = Json::string(
            j_get_str(f, "agent").unwrap_or("") + ":" + ord.to_string(),
          )
          m["ordinal"] = Json::number(ord.to_double())
          j_set_opt_str(m, "instanceId", j_get_nonempty_str(f, "instanceId"))
          stop_actions.push(Json::object(m))
        }
        None => ()
      }
    }
    out["plan"] = Json::string("execute_actions")
    out["actions"] = Json::array(stop_actions)
    return Json::object(out).stringify()
  }

  let clean_target = strip_leading_at_signs(j_get_str(action, "target").unwrap_or(""))
  let ordinal = resolve_target_ordinal_opt(clean_target, j_get_int(action, "ordinal"))
  let action_iid = j_get_nonempty_str(action, "instanceId")
  let mut matched_fact : Map[String, Json]? = None
  for f in facts {
    let id_match = match (action_iid, j_get_str(f, "instanceId")) {
      (Some(a), Some(b)) => a == b
      _ => false
    }
    let ord_match = match (ordinal, j_get_int(f, "ordinal")) {
      (Some(a), Some(b)) => a == b
      _ => false
    }
    if id_match || ord_match {
      matched_fact = Some(f)
      break
    }
  }
  let eff_ordinal = match ordinal {
    Some(o) => Some(o)
    None =>
      match matched_fact {
        Some(f) => j_get_int(f, "ordinal")
        None => None
      }
  }
  let eff_iid = match action_iid {
    Some(id) => Some(id)
    None =>
      match matched_fact {
        Some(f) => j_get_nonempty_str(f, "instanceId")
        None => None
      }
  }
  let eff_target = if clean_target.length() > 0 {
    clean_target
  } else {
    match (matched_fact, eff_ordinal) {
      (Some(f), Some(o)) => j_get_str(f, "agent").unwrap_or("") + ":" + o.to_string()
      _ => ""
    }
  }
  if eff_target.length() == 0 && eff_iid is None {
    return direct_action_err("A target instance address or instanceId is required")
  }
  if kind == "interrupt" {
    if !has_interrupt {
      return direct_action_err("Interrupt is unavailable on this port")
    }
    let out : Map[String, Json] = Map([])
    out["plan"] = Json::string("interrupt")
    out["target"] = Json::string(eff_target)
    match eff_ordinal {
      Some(o) => out["ordinal"] = Json::number(o.to_double())
      None => ()
    }
    j_set_opt_str(out, "instanceId", eff_iid)
    j_set_opt_str(out, "reason", j_get_nonempty_str(action, "reason"))
    return Json::object(out).stringify()
  }
  if kind == "reborn" {
    if !has_reborn {
      return direct_action_err("Reborn is unavailable on this port")
    }
    let out : Map[String, Json] = Map([])
    out["plan"] = Json::string("reborn")
    out["target"] = Json::string(eff_target)
    match eff_ordinal {
      Some(o) => out["ordinal"] = Json::number(o.to_double())
      None => ()
    }
    j_set_opt_str(out, "instanceId", eff_iid)
    return Json::object(out).stringify()
  }
  if kind == "stop" {
    let ord = match eff_ordinal {
      Some(o) => o
      None => return direct_action_err("Instance ordinal is required for stop")
    }
    let out : Map[String, Json] = Map([])
    out["plan"] = Json::string("stop")
    out["target"] = Json::string(eff_target)
    out["ordinal"] = Json::number(ord.to_double())
    j_set_opt_str(out, "instanceId", eff_iid)
    j_set_opt_str(out, "reason", j_get_nonempty_str(action, "reason"))
    return Json::object(out).stringify()
  }
  let ord = match eff_ordinal {
    Some(o) => o
    None => return direct_action_err("Instance ordinal is required for " + kind)
  }
  let rec : Map[String, Json] = Map([])
  rec["kind"] = Json::string(kind)
  rec["target"] = Json::string(eff_target)
  rec["ordinal"] = Json::number(ord.to_double())
  j_set_opt_str(rec, "instanceId", eff_iid)
  if kind == "handoff" {
    let to_spec : Map[String, Json] = Map([])
    match j_get_obj(action, "to") {
      Some(t) => {
        for k, v in t {
          to_spec[k] = v
        }
        let agent = match j_get_nonempty_str(t, "agent") {
          Some(a) => a
          None => "auto"
        }
        to_spec["agent"] = Json::string(agent)
        if !t.contains("ordinal") {
          to_spec["ordinal"] = Json::number(ord.to_double())
        }
      }
      None => {
        to_spec["agent"] = Json::string("auto")
        to_spec["ordinal"] = Json::number(ord.to_double())
      }
    }
    rec["to"] = Json::object(to_spec)
  } else {
    match action.get("model") {
      Some(v) => rec["model"] = v
      None => ()
    }
    match action.get("effort") {
      Some(v) => rec["effort"] = v
      None => ()
    }
    match action.get("goal") {
      Some(v) => rec["goal"] = v
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["plan"] = Json::string("execute_actions")
  out["actions"] = Json::array([Json::object(rec)])
  Json::object(out).stringify()
}

///|
#export_name("planStopAllBirthplaceSyncsJson")
pub fn plan_stop_all_birthplace_syncs_json(
  results_json : String,
  facts_json : String,
) -> String {
  let facts_by_id : Map[String, Map[String, Json]] = Map([])
  match parse_json_opt(facts_json) {
    Some(Array(facts)) =>
      for item in facts {
        match j_obj(item) {
          Some(f) =>
            match j_get_nonempty_str(f, "instanceId") {
              Some(id) => facts_by_id[id] = f
              None => ()
            }
          None => ()
        }
      }
    _ => ()
  }
  let out : Array[Json] = []
  match parse_json_opt(results_json) {
    Some(Array(items)) =>
      for item in items {
        let r = j_obj(item).unwrap_or(Map([]))
        let target = j_get_str(r, "target").unwrap_or("")
        let status = j_get_str(r, "status").unwrap_or("")
        let iid = j_get_nonempty_str(r, "instanceId")
        let fact = match iid {
          Some(id) => facts_by_id.get(id)
          None => None
        }
        let ord = match fact {
          Some(f) =>
            match j_get_int(f, "ordinal") {
              Some(o) => Some(o)
              None => resolve_target_ordinal_opt(target, None)
            }
          None => resolve_target_ordinal_opt(target, None)
        }
        let eff_id = match iid {
          Some(id) => Some(id)
          None =>
            match fact {
              Some(f) => j_get_nonempty_str(f, "instanceId")
              None => None
            }
        }
        let m : Map[String, Json] = Map([])
        m["target"] = Json::string(target)
        m["actionSucceeded"] = Json::boolean(status == "applied")
        j_set_opt_str(m, "instanceId", eff_id)
        match ord {
          Some(o) => m["ordinal"] = Json::number(o.to_double())
          None => ()
        }
        out.push(Json::object(m))
      }
    _ => ()
  }
  Json::array(out).stringify()
}

///|
#export_name("planSelfScopeDiffInputsJson")
pub fn plan_self_scope_diff_inputs_json(
  self_instance_id : String,
  facts_json : String,
  settings_json : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if self_instance_id.length() == 0 {
    out["ok"] = Json::boolean(false)
    return Json::object(out).stringify()
  }
  let mut found : Map[String, Json]? = None
  match parse_json_opt(facts_json) {
    Some(Array(facts)) =>
      for item in facts {
        match j_obj(item) {
          Some(f) if j_get_str(f, "instanceId").unwrap_or("") == self_instance_id => {
            found = Some(f)
            break
          }
          _ => ()
        }
      }
    _ => ()
  }
  let self_fact = match found {
    Some(f) =>
      match j_get_int(f, "ordinal") {
        Some(o) if o > 0 => f
        _ => {
          out["ok"] = Json::boolean(false)
          return Json::object(out).stringify()
        }
      }
    None => {
      out["ok"] = Json::boolean(false)
      return Json::object(out).stringify()
    }
  }
  let next : Map[String, Json] = Map([])
  for k, v in self_fact {
    next[k] = v
  }
  match parse_json_obj_opt(settings_json) {
    Some(settings) =>
      for k, v in settings {
        next[k] = v
      }
    None => ()
  }
  out["ok"] = Json::boolean(true)
  out["current"] = Json::array([Json::object(self_fact)])
  out["desired"] = Json::array([Json::object(next)])
  Json::object(out).stringify()
}

///|
#export_name("buildCollaboratorMachinesJson")
pub fn build_collaborator_machines_json(daemons_json : String) -> String {
  let out : Array[Json] = []
  match parse_json_opt(daemons_json) {
    Some(Array(items)) =>
      for item in items {
        let d = j_obj(item).unwrap_or(Map([]))
        let m : Map[String, Json] = Map([])
        j_set_opt_str(m, "machineId", j_get_str(d, "machineId"))
        j_set_opt_str(m, "displayName", j_get_str(d, "displayName"))
        j_set_opt_str(m, "name", j_get_str(d, "hostname"))
        out.push(Json::object(m))
      }
    _ => ()
  }
  Json::array(out).stringify()
}

///|
#export_name("planCollaboratorSpawnJson")
pub fn plan_collaborator_spawn_json(
  spec_json : String,
  request_id : String,
  index : Int,
) -> String {
  let spec = parse_json_obj_opt(spec_json).unwrap_or(Map([]))
  let agent = j_get_str(spec, "agent").unwrap_or("")
  let goal = j_get_nonempty_str(spec, "goal")
  let out : Map[String, Json] = Map([])
  out["target"] = Json::string("@" + agent)
  out["commandId"] = Json::string(
    sub_str("collab-spawn:" + request_id + ":" + index.to_string(), 0, 200),
  )
  out["body"] = Json::string(
    match goal {
      Some(g) => "/goal " + g
      None =>
        "Joined Channel via Collaborator Declaration Block. Read Channel context and stand by or assist as needed."
    },
  )
  out["tags"] = Json::object(build_launch_tags_map(spec, false))
  Json::object(out).stringify()
}

///|
#export_name("normalizeSwitchControlOutcomeJson")
pub fn normalize_switch_control_outcome_json(
  target : String,
  kind : String,
  value : String,
  outcome_json : String,
) -> String {
  let outcome = parse_json_obj_opt(outcome_json).unwrap_or(Map([]))
  let status = j_get_str(outcome, "status").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string("reconfigure")
  out["target"] = Json::string(target)
  if status == "switched" {
    let next_turn = j_get_bool(outcome, "nextTurn").unwrap_or(false)
    let on_wake = j_get_bool(outcome, "onWake").unwrap_or(false)
    let prev = j_get_str(outcome, "previousValue").unwrap_or("")
    let selected = j_get_str(outcome, "selected").unwrap_or("")
    let changed = next_turn ||
      prev.length() == 0 ||
      to_ascii_lower(prev) != to_ascii_lower(selected)
    out["status"] = Json::string(if next_turn || on_wake { "queued" } else { "applied" })
    j_set_opt_str(out, "instanceId", j_get_nonempty_str(outcome, "instanceId"))
    if !on_wake {
      match j_get_nonempty_str(outcome, "switchRequestId") {
        Some(req_id) => {
          out["switchRequestId"] = Json::string(req_id)
          out["changed"] = Json::boolean(changed)
        }
        None => ()
      }
    }
    let summary = j_get_nonempty_str(outcome, "summary").unwrap_or(
      kind + " -> " + selected,
    )
    out["detail"] = Json::string(summary)
    return Json::object(out).stringify()
  }
  out["status"] = Json::string("error")
  let detail = if status == "error" {
    j_get_str(outcome, "message").unwrap_or("Could not set " + kind + " to " + value)
  } else if status == "no_instance" {
    "No live instance @" + target + " found"
  } else {
    "Could not set " + kind + " to " + value
  }
  out["detail"] = Json::string(detail)
  Json::object(out).stringify()
}

///|
#export_name("planCollaboratorHandoffJson")
pub fn plan_collaborator_handoff_json(
  target : String,
  ordinal : Int,
  request_id : String,
  source_message_id : String,
  to_json : String,
  source_json : String,
  birthplace_source_message_id : String,
  successor_harness : String,
) -> String {
  let to_obj = parse_json_obj_opt(to_json).unwrap_or(Map([]))
  let source = parse_json_obj_opt(source_json).unwrap_or(Map([]))
  let meta = j_get_obj(source, "metadata").unwrap_or(Map([]))
  let src_repo = match j_get_nonempty_str(meta, "remoteRepo") {
    Some(r) => Some(r)
    None => j_get_nonempty_str(meta, "checkoutRepo")
  }
  let src_dir = match (src_repo, j_get_nonempty_str(meta, "managedWorkspaceKey")) {
    (None, None) =>
      match j_get_obj(source, "workspace") {
        Some(ws) => j_get_nonempty_str(ws, "canonicalCwd")
        None => None
      }
    _ => None
  }
  let tags = build_launch_tags_map(to_obj, true)
  let handoff_msg_id = if birthplace_source_message_id.length() > 0 {
    birthplace_source_message_id
  } else {
    sub_str(source_message_id + ":handoff:" + ordinal.to_string(), 0, 200)
  }
  let out : Map[String, Json] = Map([])
  out["agentName"] = Json::string(strip_ordinal_suffix(target))
  out["commandId"] = Json::string(
    sub_str("collab-handoff:" + request_id + ":" + ordinal.to_string(), 0, 200),
  )
  out["sourceMessageId"] = Json::string(handoff_msg_id)
  out["sourceAddress"] = Json::string(
    "@" + j_get_str(source, "agentName").unwrap_or("") + ":" + ordinal.to_string(),
  )
  if successor_harness.length() > 0 {
    out["harness"] = Json::string(successor_harness)
  }
  out["request"] = Json::string(
    match j_get_nonempty_str(to_obj, "goal") {
      Some(g) => "/goal " + g
      None => ""
    },
  )
  match src_repo {
    Some(r) => out["repository"] = Json::string(r)
    None => j_set_opt_str(out, "directory", src_dir)
  }
  j_set_opt_str(out, "preferredMachine", j_get_nonempty_str(source, "launchMachineId"))
  if tags.length() > 0 {
    out["tags"] = Json::object(tags)
  }
  Json::object(out).stringify()
}

///|
#export_name("selectCollaboratorStopTargetJson")
pub fn select_collaborator_stop_target_json(
  target : String,
  ordinal : Int,
  has_ordinal : Bool,
  instance_id : String,
  channel_id : String,
  live_targets_json : String,
) -> String {
  let norm_target = to_ascii_lower(target)
  let out : Map[String, Json] = Map([])
  match parse_json_opt(live_targets_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        let c = j_obj(items[i]).unwrap_or(Map([]))
        let cid = j_get_str(c, "instanceId").unwrap_or("")
        let mt = to_ascii_lower(j_get_str(c, "mentionTarget").unwrap_or(""))
        if (instance_id.length() > 0 && cid == instance_id) || mt == norm_target {
          out["matchedIndex"] = Json::number(i.to_double())
          return Json::object(out).stringify()
        }
      }
    _ => ()
  }
  out["matchedIndex"] = Json::number(-1.0)
  let trimmed_id = js_trim(instance_id)
  let reconcile_id = if trimmed_id.length() > 0 {
    Some(trimmed_id)
  } else if has_ordinal {
    Some(channel_id + ":" + ordinal.to_string())
  } else {
    None
  }
  j_set_opt_str(out, "reconcileInstanceId", reconcile_id)
  Json::object(out).stringify()
}

///|
#export_name("normalizeInterruptOutcomeJson")
pub fn normalize_interrupt_outcome_json(
  target : String,
  resolved_id : String,
  outcome_json : String,
) -> String {
  let outcome = parse_json_obj_opt(outcome_json).unwrap_or(Map([]))
  let status = j_get_str(outcome, "status").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string("reconfigure")
  out["target"] = Json::string(target)
  out["instanceId"] = Json::string(resolved_id)
  if status == "interrupted" || status == "idle" {
    out["status"] = Json::string("applied")
    out["detail"] = Json::string(
      if status == "idle" { "already idle" } else { "turn interrupted" },
    )
  } else {
    out["status"] = Json::string("error")
    out["detail"] = Json::string(
      j_get_nonempty_str(outcome, "message").unwrap_or(
        "Could not interrupt @" + target,
      ),
    )
  }
  Json::object(out).stringify()
}

///|
#export_name("stripCollaboratorOrdinalSuffix")
pub fn strip_collaborator_ordinal_suffix(target : String) -> String {
  strip_ordinal_suffix(target)
}

///|
#export_name("buildReconfigureEffectsJson")
pub fn build_reconfigure_effects_json(input_json : String) -> String {
  let obj = parse_json_obj_opt(input_json).unwrap_or(Map([]))
  let steps = j_get_arr(obj, "controlSteps").unwrap_or([])
  let mut applied_model : Json? = None
  let mut applied_effort : Json? = None
  let mut applied_goal : Json? = None
  let mut resolved_iid = j_get_nonempty_str(obj, "instanceId")
  let req_ids : Array[String] = []
  let summaries : Array[String] = []
  let mut any_failed = false
  let wire_results : Array[Json] = []

  for item in steps {
    let st = j_obj(item).unwrap_or(Map([]))
    let kind = j_get_str(st, "kind").unwrap_or("")
    let cleared = j_get_bool(st, "cleared").unwrap_or(false)
    let target = j_get_str(st, "target").unwrap_or("")
    if cleared {
      if kind == "model" {
        applied_model = Some(Json::null())
      } else {
        applied_effort = Some(Json::null())
      }
      let r : Map[String, Json] = Map([])
      r["kind"] = Json::string("reconfigure")
      r["target"] = Json::string(target)
      r["status"] = Json::string("applied")
      r["detail"] = Json::string(kind + " cleared")
      wire_results.push(Json::object(r))
      continue
    }
    let val = j_get_str(st, "value").unwrap_or("")
    let res = j_get_obj(st, "result").unwrap_or(Map([]))
    let wire : Map[String, Json] = Map([])
    for k, v in res {
      if k != "switchRequestId" && k != "changed" {
        wire[k] = v
      }
    }
    wire_results.push(Json::object(wire))
    if j_get_str(res, "status").unwrap_or("") != "error" {
      if kind == "model" {
        applied_model = Some(Json::string(val))
      } else {
        applied_effort = Some(Json::string(val))
      }
      match j_get_nonempty_str(res, "instanceId") {
        Some(iid) => resolved_iid = Some(iid)
        None => ()
      }
      let changed = j_get_bool(res, "changed").unwrap_or(true)
      match j_get_nonempty_str(res, "switchRequestId") {
        Some(rid) if changed => {
          req_ids.push(rid)
          summaries.push(kind + "=" + val)
        }
        _ => ()
      }
    } else {
      any_failed = true
    }
  }

  if j_get_bool(obj, "hasGoalResult").unwrap_or(false) {
    let gr = j_get_obj(obj, "goalResult").unwrap_or(Map([]))
    wire_results.push(Json::object(gr))
    if j_get_str(gr, "status").unwrap_or("") != "error" {
      applied_goal = obj.get("goalValue")
    }
  }

  let has_success = applied_model is Some(_) ||
    applied_effort is Some(_) ||
    applied_goal is Some(_)
  let mode : Map[String, Json] = Map([])
  mode["kind"] = Json::string("update")
  match applied_model {
    Some(v) => mode["model"] = v
    None => ()
  }
  match applied_effort {
    Some(v) => mode["effort"] = v
    None => ()
  }
  match applied_goal {
    Some(v) => mode["goal"] = v
    None => ()
  }

  let out : Map[String, Json] = Map([])
  out["wireResults"] = Json::array(wire_results)
  out["actionSucceeded"] = Json::boolean(has_success)
  j_set_opt_str(out, "resolvedInstanceId", resolved_iid)
  out["updateMode"] = Json::object(mode)
  out["shouldContinue"] = Json::boolean(
    !any_failed && req_ids.length() > 0 && resolved_iid is Some(_),
  )
  out["requestIds"] = j_str_array(req_ids)
  out["summary"] = Json::string(join_strings(summaries, ", "))
  Json::object(out).stringify()
}
