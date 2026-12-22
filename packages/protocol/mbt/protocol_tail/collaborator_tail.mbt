///| Tail runtime logic for `packages/protocol/src/collaborator-declaration.ts`:
/// - JSON-direct parse/reconcile/format bridges (zero manual struct mapping in TS)
/// - `collaboratorFactsFromPresence` & `collaboratorFactsFromInstances`
/// - Reconcile diff preparation & finalization (preserving `@xmatrix/core-mbt` transitions)
/// - Birthplace summon delta preparation & finalization (preserving `@xmatrix/core-mbt` dispatch)
/// - Written block command assembly, deduplication & flush plan resolution

///|
pub(all) struct MbtCollabTransitionPrep {
  in_prev_scope : Bool
  has_ordinal : Bool
  identity_changed : Bool
  config_changed : Bool
  model_changed : Bool
  model_cleared : Bool
  effort_changed : Bool
  effort_cleared : Bool
  goal_changed : Bool
}

///|
pub(all) struct MbtBirthplacePrepItem {
  skip : Bool
  summon_removed : Bool
  is_bound_match : Bool
  identity_changed : Bool
  config_changed : Bool
  model_changed : Bool
  model_cleared : Bool
  effort_changed : Bool
  effort_cleared : Bool
  goal_changed : Bool
  goal_cleared : Bool
  prev_text_trimmed_lower : String
  next_text_trimmed_lower : String
  next_text_trimmed : String
  next_has_error : Bool
  next_harness : String?
  next_machine : String?
  next_model : String?
  next_effort : String?
  next_repo : String?
  next_pwd : String?
  next_goal : String?
  next_params_json : String?
}

///| Serialize one `MbtCollabFact` to a JSON object matching TS `CollaboratorFact`.
fn mbt_collab_fact_to_json(f : @collab_routing.MbtCollabFact) -> Json {
  let m : Map[String, Json] = Map([])
  m["agent"] = j_str(f.agent)
  if f.hasOrdinal {
    m["ordinal"] = j_int(f.ordinal.to_int())
  }
  match f.instanceId {
    Some(v) => m["instanceId"] = j_str(v)
    None => ()
  }
  match f.machine {
    Some(v) => m["machine"] = j_str(v)
    None => ()
  }
  match f.model {
    Some(v) => m["model"] = j_str(v)
    None => ()
  }
  match f.effort {
    Some(v) => m["effort"] = j_str(v)
    None => ()
  }
  match f.repo {
    Some(v) => m["repo"] = j_str(v)
    None => ()
  }
  match f.pwd {
    Some(v) => m["pwd"] = j_str(v)
    None => ()
  }
  match f.goal {
    Some(v) => m["goal"] = j_str(v)
    None => ()
  }
  if f.parameters.length() > 0 {
    let pm : Map[String, Json] = Map([])
    for i = 0; i < f.parameters.length(); i = i + 1 {
      let p = f.parameters[i]
      pm[p.key] = j_str(p.value)
    }
    m["parameters"] = j_obj(pm)
  }
  if f.hasSourceLine {
    m["sourceLine"] = j_int(f.sourceLine.to_int())
  }
  j_obj(m)
}

///| Serialize `MbtCollabParseError[]` to JSON array.
fn collab_errors_to_json(errors : FixedArray[@collab_routing.MbtCollabParseError]) -> Json {
  let out : Array[Json] = []
  for i = 0; i < errors.length(); i = i + 1 {
    let e = errors[i]
    let m : Map[String, Json] = Map([])
    m["line"] = j_int(e.line.to_int())
    m["text"] = j_str(e.text)
    m["message"] = j_str(e.message)
    out.push(j_obj(m))
  }
  j_arr(out)
}

///| Parse one JSON object into `MbtCollabFact`.
fn json_to_mbt_collab_fact(m : Map[String, Json]) -> @collab_routing.MbtCollabFact {
  let (has_ordinal, ordinal) = match obj_num(m, "ordinal") {
    Some(n) => (true, n.to_int())
    None => (false, 0)
  }
  let (has_source_line, source_line) = match obj_num(m, "sourceLine") {
    Some(n) => (true, n.to_int())
    None => (false, 0)
  }
  let params : Array[@collab_routing.MbtCollabParamEntry] = []
  match obj_obj(m, "parameters") {
    Some(pm) =>
      for k, v in pm {
        match v {
          String(s) => params.push({ key: k, value: s })
          _ => ()
        }
      }
    None => ()
  }
  {
    agent: obj_str(m, "agent").unwrap_or(""),
    hasOrdinal: has_ordinal,
    ordinal,
    instanceId: obj_str(m, "instanceId"),
    machine: obj_str(m, "machine"),
    model: obj_str(m, "model"),
    effort: obj_str(m, "effort"),
    repo: obj_str(m, "repo"),
    pwd: obj_str(m, "pwd"),
    goal: obj_str(m, "goal"),
    parameters: FixedArray::from_array(params),
    hasSourceLine: has_source_line,
    sourceLine: source_line,
  }
}

///| Parse a JSON array of facts.
fn parse_facts_array(raw_json : String) -> Array[(Map[String, Json], @collab_routing.MbtCollabFact)] {
  let out : Array[(Map[String, Json], @collab_routing.MbtCollabFact)] = []
  match unwrap_sentinel_json(raw_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(m) => out.push((m, json_to_mbt_collab_fact(m)))
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///| Parse collaborator declaration directly to `{ facts, errors }` JSON.
pub fn collab_parse_declaration_json(text : String) -> String {
  let parsed = @collab_routing.collab_parse_declaration(text)
  let facts : Array[Json] = []
  for i = 0; i < parsed.facts.length(); i = i + 1 {
    facts.push(mbt_collab_fact_to_json(parsed.facts[i]))
  }
  let out : Map[String, Json] = Map([])
  out["facts"] = j_arr(facts)
  out["errors"] = collab_errors_to_json(parsed.errors)
  j_obj(out).stringify()
}

///| Parse reconcile declaration (self or channel scope) directly to JSON.
pub fn collab_parse_reconcile_declaration_json(
  text : String,
  scope : String,
  allowed_fields : FixedArray[String],
) -> String {
  let self_res = @collab_routing.collab_parse_self_reconcile(text, scope, allowed_fields)
  if !self_res.isSelf {
    let parsed = @collab_routing.collab_parse_declaration(text)
    let facts : Array[Json] = []
    for i = 0; i < parsed.facts.length(); i = i + 1 {
      facts.push(mbt_collab_fact_to_json(parsed.facts[i]))
    }
    let out : Map[String, Json] = Map([])
    out["scope"] = j_str("channel")
    out["facts"] = j_arr(facts)
    out["errors"] = collab_errors_to_json(parsed.errors)
    return j_obj(out).stringify()
  }
  let settings : Map[String, Json] = Map([])
  match self_res.machine {
    Some(v) => settings["machine"] = j_str(v)
    None => ()
  }
  match self_res.model {
    Some(v) => settings["model"] = j_str(v)
    None => ()
  }
  match self_res.effort {
    Some(v) => settings["effort"] = j_str(v)
    None => ()
  }
  match self_res.repo {
    Some(v) => settings["repo"] = j_str(v)
    None => ()
  }
  match self_res.pwd {
    Some(v) => settings["pwd"] = j_str(v)
    None => ()
  }
  match self_res.goal {
    Some(v) => settings["goal"] = j_str(v)
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["scope"] = j_str("self")
  out["settings"] = j_obj(settings)
  out["errors"] = collab_errors_to_json(self_res.errors)
  j_obj(out).stringify()
}

///| Format `CollaboratorFact[]` sentinel JSON into canonical declaration lines.
pub fn collab_format_declaration_json(facts_json : String) -> String {
  let parsed = parse_facts_array(facts_json)
  let arr = FixedArray::makei(parsed.length(), fn(i) { parsed[i].1 })
  @collab_routing.collab_format_declaration(arr)
}

///| Build machineId -> displayName map from sentinel JSON `machines`.
fn build_machine_name_map(machines_json : String) -> Map[String, String] {
  let map : Map[String, String] = Map([])
  match unwrap_sentinel_json(machines_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(m) => {
            let id = match obj_trimmed_str(m, "id") {
              Some(v) => v
              None => obj_trimmed_str(m, "machineId").unwrap_or("")
            }
            let name = match obj_trimmed_str(m, "displayName") {
              Some(v) => v
              None => obj_trimmed_str(m, "name").unwrap_or("")
            }
            if id.length() > 0 && name.length() > 0 {
              map[id] = name
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  map
}

///| Build one `CollaboratorFact` JSON object from a serialized instance object.
fn build_fact_from_instance(
  raw_agent_name : String,
  inst : Map[String, Json],
  ordinal : Int,
  machine_names : Map[String, String],
) -> Json {
  let agent_name = @collab_routing.collab_normalize_agent_name(raw_agent_name)
  let machine_raw : String? = match obj_str(inst, "machineId") {
    Some(mid) =>
      if mid.length() > 0 {
        let mname = match machine_names.get(mid) {
          Some(n) => n
          None => obj_str(inst, "hostname").unwrap_or("")
        }
        let v = @authority_mentions.machine_mention_value(mid, mname)
        if v.length() > 0 { Some(v) } else { None }
      } else {
        obj_trimmed_str(inst, "hostname")
      }
    None => obj_trimmed_str(inst, "hostname")
  }
  let effective_model = match obj_trimmed_str(inst, "pendingModel") {
    Some(v) => Some(v)
    None => obj_trimmed_str(inst, "model")
  }
  let effective_effort = match obj_trimmed_str(inst, "pendingEffort") {
    Some(v) => Some(v)
    None => obj_trimmed_str(inst, "effort")
  }
  let effective_goal : String? = match obj_obj(inst, "goal") {
    Some(g) =>
      if obj_bool(g, "active").unwrap_or(false) {
        obj_trimmed_str(g, "objective")
      } else {
        None
      }
    None => None
  }
  let effective_repo = obj_trimmed_str(inst, "repository")
  let managed = obj_bool(inst, "managedWorkspace").unwrap_or(false)
  let effective_pwd = if !managed { obj_trimmed_str(inst, "cwd") } else { None }
  let status_str = obj_str(inst, "status").unwrap_or("")
  let runtime_running = match obj_obj(inst, "runtimeState") {
    Some(rs) => obj_str(rs, "status") == Some("running")
    None => false
  }
  let working = status_str == "busy" || runtime_running

  let out : Map[String, Json] = Map([])
  out["agent"] = j_str(agent_name)
  out["ordinal"] = j_int(ordinal)
  match obj_get(inst, "id") {
    Some(v) => out["instanceId"] = v
    None => ()
  }
  match machine_raw {
    Some(v) => out["machine"] = j_str(v)
    None => ()
  }
  match effective_model {
    Some(v) => out["model"] = j_str(v)
    None => ()
  }
  match effective_effort {
    Some(v) => out["effort"] = j_str(v)
    None => ()
  }
  match effective_repo {
    Some(v) => out["repo"] = j_str(v)
    None => ()
  }
  match effective_pwd {
    Some(v) => out["pwd"] = j_str(v)
    None => ()
  }
  match effective_goal {
    Some(v) => out["goal"] = j_str(v)
    None => ()
  }
  match obj_get(inst, "status") {
    Some(v) => out["status"] = v
    None => ()
  }
  match obj_str(inst, "rest") {
    Some(r) => if r.length() > 0 { out["rest"] = j_str(r) }
    None => ()
  }
  out["working"] = j_bool(working)
  j_obj(out)
}

///| Sort `(ordinal, fact_json)` pairs ascending by ordinal (stable insertion sort).
fn sort_facts_by_ordinal(items : Array[(Int, Json)]) -> Array[Json] {
  for i = 1; i < items.length(); i = i + 1 {
    let cur = items[i]
    let mut j = i
    while j > 0 && items[j - 1].0 > cur.0 {
      items[j] = items[j - 1]
      j -= 1
    }
    items[j] = cur
  }
  let out : Array[Json] = []
  for i = 0; i < items.length(); i = i + 1 {
    out.push(items[i].1)
  }
  out
}

///| Extract sorted `CollaboratorFact[]` JSON from channel member presence map + machines.
pub fn collab_facts_from_presence_json(
  presence_json : String,
  machines_json : String,
) -> String {
  let presence = match unwrap_sentinel_json(presence_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let machine_names = build_machine_name_map(machines_json)
  let collected : Array[(Int, Json)] = []
  for _k, member_val in presence {
    match member_val {
      Object(member_obj) => {
        if obj_str(member_obj, "kind") != Some("agent") {
          continue
        }
        let member_label = obj_str(member_obj, "label").unwrap_or("")
        match obj_arr(member_obj, "instances") {
          Some(instances) =>
            for i = 0; i < instances.length(); i = i + 1 {
              match instances[i] {
                Object(inst) => {
                  if !@runtime_contracts.is_channel_resident_instance_json(
                      wrap_as_sentinel_json(j_obj(inst)),
                    ) {
                    continue
                  }
                  let ord = @collab_routing.collab_parse_positive_ordinal(
                    obj_str(inst, "channelInstanceId"),
                  ).to_int()
                  if ord <= 0 {
                    continue
                  }
                  let raw_name = if member_label.length() > 0 {
                    member_label
                  } else {
                    let il = obj_str(inst, "label").unwrap_or("")
                    if il.length() > 0 { il } else { "agent" }
                  }
                  collected.push(
                    (ord, build_fact_from_instance(raw_name, inst, ord, machine_names)),
                  )
                }
                _ => ()
              }
            }
          None => ()
        }
      }
      _ => ()
    }
  }
  j_arr(sort_facts_by_ordinal(collected)).stringify()
}

///| Extract sorted `CollaboratorFact[]` JSON from flat `AgentInstancePresence[]` + machines.
pub fn collab_facts_from_instances_json(
  instances_json : String,
  machines_json : String,
) -> String {
  let instances = match unwrap_sentinel_json(instances_json) {
    Some(Array(a)) => a
    _ => return "[]"
  }
  if instances.length() == 0 {
    return "[]"
  }
  let machine_names = build_machine_name_map(machines_json)
  let collected : Array[(Int, Json)] = []
  for i = 0; i < instances.length(); i = i + 1 {
    match instances[i] {
      Object(inst) => {
        if !@runtime_contracts.is_channel_resident_instance_json(
            wrap_as_sentinel_json(j_obj(inst)),
          ) {
          continue
        }
        let ord = @collab_routing.collab_parse_positive_ordinal(
          obj_str(inst, "channelInstanceId"),
        ).to_int()
        if ord <= 0 {
          continue
        }
        let an = obj_str(inst, "agentName").unwrap_or("")
        let raw_name = if an.length() > 0 {
          an
        } else {
          let il = obj_str(inst, "label").unwrap_or("")
          if il.length() > 0 { il } else { "agent" }
        }
        collected.push(
          (ord, build_fact_from_instance(raw_name, inst, ord, machine_names)),
        )
      }
      _ => ()
    }
  }
  j_arr(sort_facts_by_ordinal(collected)).stringify()
}

///| Prepare per-next-fact transition inputs for `reconcileScopedFacts` (caller feeds each into `@xmatrix/core-mbt`'s `collaboratorSlotTransition`).
pub fn collab_prepare_reconcile_transitions(
  baseline_json : String,
  prev_declared_json : String?,
  next_json : String,
) -> FixedArray[MbtCollabTransitionPrep] {
  let base_list = parse_facts_array(baseline_json)
  let base_map : Map[Int, @collab_routing.MbtCollabFact] = Map([])
  for i = 0; i < base_list.length(); i = i + 1 {
    let f = base_list[i].1
    if f.hasOrdinal {
      base_map[f.ordinal.to_int()] = f
    }
  }
  let prev_decl_map : Map[Int, @collab_routing.MbtCollabFact] = Map([])
  match prev_declared_json {
    Some(pj) => {
      let pd_list = parse_facts_array(pj)
      for i = 0; i < pd_list.length(); i = i + 1 {
        let f = pd_list[i].1
        if f.hasOrdinal {
          prev_decl_map[f.ordinal.to_int()] = f
        }
      }
    }
    None => ()
  }
  let next_list = parse_facts_array(next_json)
  FixedArray::makei(next_list.length(), fn(i) {
    let nf = next_list[i].1
    if !nf.hasOrdinal {
      return {
        in_prev_scope: false,
        has_ordinal: false,
        identity_changed: false,
        config_changed: false,
        model_changed: false,
        model_cleared: false,
        effort_changed: false,
        effort_cleared: false,
        goal_changed: false,
      }
    }
    let ord = nf.ordinal.to_int()
    match base_map.get(ord) {
      None => {
        in_prev_scope: false,
        has_ordinal: true,
        identity_changed: false,
        config_changed: false,
        model_changed: false,
        model_cleared: false,
        effort_changed: false,
        effort_cleared: false,
        goal_changed: false,
      }
      Some(bf) => {
        let pd = prev_decl_map.get(ord)
        let prev_decl_model = match pd {
          Some(p) => p.model
          None => None
        }
        let prev_decl_effort = match pd {
          Some(p) => p.effort
          None => None
        }
        let delta = @collab_routing.collab_slot_delta_fields(
          bf.agent, bf.machine, bf.model, bf.effort, bf.repo, bf.pwd, bf.goal,
          nf.agent, nf.machine, nf.model, nf.effort, nf.repo, nf.pwd, nf.goal,
          prev_decl_model, prev_decl_effort,
        )
        {
          in_prev_scope: true,
          has_ordinal: true,
          identity_changed: delta.identityChanged,
          config_changed: delta.configChanged,
          model_changed: delta.modelChanged,
          model_cleared: delta.modelCleared,
          effort_changed: delta.effortChanged,
          effort_cleared: delta.effortCleared,
          goal_changed: delta.goalChanged,
        }
      }
    }
  })
}

///| Finalize `reconcileScopedFacts` actions & errors JSON given transitions from `@xmatrix/core-mbt`.
pub fn collab_finalize_reconcile_json(
  baseline_json : String,
  prev_declared_json : String?,
  removable_ordinals : FixedArray[Int32],
  stop_transitions : FixedArray[String],
  next_json : String,
  next_transitions : FixedArray[String],
  preps : FixedArray[MbtCollabTransitionPrep],
  dedup_prev_spawns : Bool,
) -> String {
  let base_list = parse_facts_array(baseline_json)
  let base_map : Map[Int, @collab_routing.MbtCollabFact] = Map([])
  for i = 0; i < base_list.length(); i = i + 1 {
    let f = base_list[i].1
    if f.hasOrdinal {
      base_map[f.ordinal.to_int()] = f
    }
  }
  let prev_spawn_counts : Map[String, Int] = Map([])
  if dedup_prev_spawns {
    match prev_declared_json {
      Some(pj) => {
        let pd_list = parse_facts_array(pj)
        for i = 0; i < pd_list.length(); i = i + 1 {
          let f = pd_list[i].1
          if !f.hasOrdinal {
            let sig = @collab_routing.collab_spawn_signature(f)
            prev_spawn_counts[sig] = prev_spawn_counts.get(sig).unwrap_or(0) + 1
          }
        }
      }
      None => ()
    }
  }
  let next_list = parse_facts_array(next_json)
  let errors : Array[Json] = []
  let stops : Array[Json] = []
  let handoffs : Array[Json] = []
  let reconfigures : Array[Json] = []
  let spawns : Array[Json] = []

  for i = 0; i < next_list.length(); i = i + 1 {
    let (raw_next_obj, nf) = next_list[i]
    let tr = next_transitions[i]
    let prep = preps[i]
    if tr == "spawn" {
      if dedup_prev_spawns {
        let sig = @collab_routing.collab_spawn_signature(nf)
        let cnt = prev_spawn_counts.get(sig).unwrap_or(0)
        if cnt > 0 {
          prev_spawn_counts[sig] = cnt - 1
          continue
        }
      }
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("spawn")
      act["spec"] = j_obj(raw_next_obj)
      spawns.push(j_obj(act))
      continue
    }
    if tr == "error_unknown_slot" {
      let err : Map[String, Json] = Map([])
      err["line"] = j_int(if nf.hasSourceLine { nf.sourceLine.to_int() } else { 0 })
      err["text"] = j_str(@collab_routing.collab_format_declaration([nf]))
      err["message"] = j_str(
        "Unknown instance slot @" +
        nf.agent +
        ":" +
        nf.ordinal.to_string() +
        "; omit :" +
        nf.ordinal.to_string() +
        " to spawn a new collaborator",
      )
      errors.push(j_obj(err))
      continue
    }
    if !nf.hasOrdinal {
      continue
    }
    let ord = nf.ordinal.to_int()
    let bf = match base_map.get(ord) {
      Some(v) => v
      None => continue
    }
    let target = bf.agent + ":" + ord.to_string()
    if tr == "handoff" {
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("handoff")
      act["target"] = j_str(target)
      act["ordinal"] = j_int(ord)
      match bf.instanceId {
        Some(id) => if id.length() > 0 { act["instanceId"] = j_str(id) }
        None => ()
      }
      act["to"] = j_obj(raw_next_obj)
      handoffs.push(j_obj(act))
    } else if tr == "reconfigure" {
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("reconfigure")
      act["target"] = j_str(target)
      act["ordinal"] = j_int(ord)
      match bf.instanceId {
        Some(id) => if id.length() > 0 { act["instanceId"] = j_str(id) }
        None => ()
      }
      if prep.model_changed {
        act["model"] = if prep.model_cleared {
          Json::null()
        } else {
          match nf.model {
            Some(v) => j_str(v)
            None => Json::null()
          }
        }
      }
      if prep.effort_changed {
        act["effort"] = if prep.effort_cleared {
          Json::null()
        } else {
          match nf.effort {
            Some(v) => j_str(v)
            None => Json::null()
          }
        }
      }
      if prep.goal_changed {
        act["goal"] = match nf.goal {
          Some(v) => if v.length() > 0 { j_str(v) } else { Json::null() }
          None => Json::null()
        }
      }
      reconfigures.push(j_obj(act))
    }
  }

  for i = 0; i < removable_ordinals.length(); i = i + 1 {
    if stop_transitions[i] != "stop" {
      continue
    }
    let ord = removable_ordinals[i].to_int()
    let bf = match base_map.get(ord) {
      Some(v) => v
      None => continue
    }
    let act : Map[String, Json] = Map([])
    act["kind"] = j_str("stop")
    act["target"] = j_str(bf.agent + ":" + ord.to_string())
    act["ordinal"] = j_int(ord)
    match bf.instanceId {
      Some(id) => if id.length() > 0 { act["instanceId"] = j_str(id) }
      None => ()
    }
    stops.push(j_obj(act))
  }

  let out : Map[String, Json] = Map([])
  if errors.length() > 0 {
    out["actions"] = j_arr([])
    out["errors"] = j_arr(errors)
  } else {
    let all : Array[Json] = []
    for i = 0; i < stops.length(); i = i + 1 { all.push(stops[i]) }
    for i = 0; i < handoffs.length(); i = i + 1 { all.push(handoffs[i]) }
    for i = 0; i < reconfigures.length(); i = i + 1 { all.push(reconfigures[i]) }
    for i = 0; i < spawns.length(); i = i + 1 { all.push(spawns[i]) }
    out["actions"] = j_arr(all)
    out["errors"] = j_arr([])
  }
  j_obj(out).stringify()
}

///| Parse span descriptor from JSON (for birthplace delta preparation).
fn parse_span_obj(m : Map[String, Json]) -> (String, Bool, Bool, String?, Int, Map[String, Json], Bool) {
  let text = obj_str(m, "text").unwrap_or("")
  let is_condition = obj_bool(m, "isCondition").unwrap_or(false)
  let is_auto = obj_bool(m, "isAuto").unwrap_or(false)
  let harness = obj_str(m, "harness")
  let ordinal = match obj_num(m, "ordinal") {
    Some(n) => n.to_int()
    None => -1
  }
  let tags = obj_obj(m, "tags").unwrap_or(Map([]))
  let has_error = obj_bool(m, "hasError").unwrap_or(false)
  (text, is_condition, is_auto, harness, ordinal, tags, has_error)
}

///| Prepare per-instance birthplace delta items (caller feeds each into `@xmatrix/core-mbt`'s `collaboratorBirthplaceEditDispatch`).
pub fn collab_prepare_birthplace_delta(
  born_instances_json : String,
  prev_bound_json : String,
  next_bound_json : String,
  prev_unbound_json : String,
  next_unbound_json : String,
) -> FixedArray[MbtBirthplacePrepItem] {
  let empty_item : MbtBirthplacePrepItem = {
    skip: true,
    summon_removed: false,
    is_bound_match: false,
    identity_changed: false,
    config_changed: false,
    model_changed: false,
    model_cleared: false,
    effort_changed: false,
    effort_cleared: false,
    goal_changed: false,
    goal_cleared: false,
    prev_text_trimmed_lower: "",
    next_text_trimmed_lower: "",
    next_text_trimmed: "",
    next_has_error: false,
    next_harness: None,
    next_machine: None,
    next_model: None,
    next_effort: None,
    next_repo: None,
    next_pwd: None,
    next_goal: None,
    next_params_json: None,
  }
  let instances = match unwrap_sentinel_json(born_instances_json) {
    Some(Array(a)) => a
    _ => return []
  }
  let prev_bound_map : Map[Int, Map[String, Json]] = Map([])
  match unwrap_sentinel_json(prev_bound_json) {
    Some(Array(a)) =>
      for i = 0; i < a.length(); i = i + 1 {
        match a[i] {
          Object(m) =>
            match obj_num(m, "ordinal") {
              Some(n) => prev_bound_map[n.to_int()] = m
              None => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  let next_bound_map : Map[Int, Map[String, Json]] = Map([])
  match unwrap_sentinel_json(next_bound_json) {
    Some(Array(a)) =>
      for i = 0; i < a.length(); i = i + 1 {
        match a[i] {
          Object(m) =>
            match obj_num(m, "ordinal") {
              Some(n) => next_bound_map[n.to_int()] = m
              None => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  let prev_unbound : Array[Map[String, Json]] = []
  match unwrap_sentinel_json(prev_unbound_json) {
    Some(Array(a)) =>
      for i = 0; i < a.length(); i = i + 1 {
        match a[i] {
          Object(m) => prev_unbound.push(m)
          _ => ()
        }
      }
    _ => ()
  }
  let next_unbound : Array[Map[String, Json]] = []
  match unwrap_sentinel_json(next_unbound_json) {
    Some(Array(a)) =>
      for i = 0; i < a.length(); i = i + 1 {
        match a[i] {
          Object(m) => next_unbound.push(m)
          _ => ()
        }
      }
    _ => ()
  }
  if prev_bound_map.length() == 0 && prev_unbound.length() == 0 {
    return FixedArray::makei(instances.length(), fn(_i) { empty_item })
  }
  fn to_candidates(spans : Array[Map[String, Json]]) -> FixedArray[@collab_routing.MbtUnboundSpanCandidate] {
    FixedArray::makei(spans.length(), fn(i) {
      let (_, is_cond, is_auto, harness, _, tags, _) = parse_span_obj(spans[i])
      {
        harness,
        tagHarness: obj_str(tags, "harness"),
        isAuto: is_auto,
        isCondition: is_cond,
      }
    })
  }
  let prev_cands = to_candidates(prev_unbound)
  let next_cands = to_candidates(next_unbound)

  FixedArray::makei(instances.length(), fn(i) {
    let inst = match instances[i] {
      Object(m) => m
      _ => return empty_item
    }
    let inst_agent = obj_str(inst, "agent").unwrap_or("")
    let inst_ord = obj_num(inst, "ordinal").unwrap_or(0.0).to_int()
    let (has_sel, sel_idx) = match obj_num(inst, "selectionIndex") {
      Some(n) =>
        if n.floor() == n {
          (true, n.to_int())
        } else {
          (false, -1)
        }
      None => (false, -1)
    }

    let mut is_bound_match = false
    let mut prev_span_opt : Map[String, Json]? = None
    let mut next_span_opt : Map[String, Json]? = None

    match prev_bound_map.get(inst_ord) {
      Some(pb) => {
        prev_span_opt = Some(pb)
        next_span_opt = next_bound_map.get(inst_ord)
        is_bound_match = true
      }
      None => {
        let prev_idx = @collab_routing.collab_locate_unbound_birthplace_span(
          prev_cands,
          has_sel,
          sel_idx,
          Some(inst_agent),
        ).to_int()
        if prev_idx < 0 {
          return empty_item
        }
        prev_span_opt = Some(prev_unbound[prev_idx])
        next_span_opt = next_bound_map.get(inst_ord)
        if next_span_opt is None {
          if has_sel &&
            sel_idx >= 0 &&
            sel_idx < next_unbound.length() &&
            next_unbound.length() == prev_unbound.length() {
            next_span_opt = Some(next_unbound[sel_idx])
          } else {
            let next_idx = @collab_routing.collab_locate_unbound_birthplace_span(
              next_cands,
              has_sel,
              sel_idx,
              Some(inst_agent),
            ).to_int()
            if next_idx >= 0 {
              next_span_opt = Some(next_unbound[next_idx])
            }
          }
        }
      }
    }

    let prev_span = match prev_span_opt {
      Some(v) => v
      None => return empty_item
    }
    let (prev_text, _, _, prev_h, _, prev_tags, _) = parse_span_obj(prev_span)
    let summon_removed = next_span_opt is None
    let (next_text, next_h_raw, next_tags, next_has_error, next_params_json) = match next_span_opt {
      Some(ns) => {
        let (nt, _, _, nh, _, ntags, nerr) = parse_span_obj(ns)
        let npj : String? = match obj_obj(ns, "resolvedParameters") {
          Some(pm) => if pm.length() > 0 { Some(j_obj(pm).stringify()) } else { None }
          None => None
        }
        (nt, nh, ntags, nerr, npj)
      }
      None => ("", None, Map([]), false, None)
    }
    if next_has_error {
      return {
        ..empty_item,
        skip: false,
        is_bound_match,
        next_has_error: true,
        next_text_trimmed: trim_tail_ws(next_text),
      }
    }
    let prev_harness = match prev_h {
      Some(v) => Some(v)
      None => obj_str(prev_tags, "harness")
    }
    let next_harness = if summon_removed {
      None
    } else {
      match next_h_raw {
        Some(v) => Some(v)
        None => obj_str(next_tags, "harness")
      }
    }
    let delta = @collab_routing.collab_birthplace_delta_fields(
      summon_removed,
      inst_agent,
      obj_str(inst, "machine"),
      obj_str(inst, "model"),
      obj_str(inst, "effort"),
      obj_str(inst, "repo"),
      obj_str(inst, "pwd"),
      obj_str(inst, "goal"),
      prev_harness,
      obj_str(prev_tags, "machine"),
      obj_str(prev_tags, "model"),
      obj_str(prev_tags, "effort"),
      obj_str(prev_tags, "repo"),
      obj_str(prev_tags, "pwd"),
      obj_str(prev_tags, "goal"),
      next_harness,
      obj_str(next_tags, "machine"),
      obj_str(next_tags, "model"),
      obj_str(next_tags, "effort"),
      obj_str(next_tags, "repo"),
      obj_str(next_tags, "pwd"),
      obj_str(next_tags, "goal"),
    )
    let prev_trim = trim_tail_ws(prev_text)
    let next_trim = trim_tail_ws(next_text)
    {
      skip: false,
      summon_removed,
      is_bound_match,
      identity_changed: delta.identityChanged,
      config_changed: delta.configChanged,
      model_changed: delta.modelChanged,
      model_cleared: delta.modelCleared,
      effort_changed: delta.effortChanged,
      effort_cleared: delta.effortCleared,
      goal_changed: delta.goalChanged,
      goal_cleared: delta.goalCleared,
      prev_text_trimmed_lower: ascii_lower(prev_trim),
      next_text_trimmed_lower: ascii_lower(next_trim),
      next_text_trimmed: next_trim,
      next_has_error: false,
      next_harness,
      next_machine: obj_str(next_tags, "machine"),
      next_model: obj_str(next_tags, "model"),
      next_effort: obj_str(next_tags, "effort"),
      next_repo: obj_str(next_tags, "repo"),
      next_pwd: obj_str(next_tags, "pwd"),
      next_goal: obj_str(next_tags, "goal"),
      next_params_json,
    }
  })
}

///| Finalize `diffBirthplaceSummonDelta` actions & modifiedSummonTexts JSON given core-mbt decisions.
pub fn collab_finalize_birthplace_delta_json(
  born_instances_json : String,
  preps : FixedArray[MbtBirthplacePrepItem],
  reconcile_actions : FixedArray[String],
  allow_new_launches : FixedArray[Bool],
) -> String {
  let instances = match unwrap_sentinel_json(born_instances_json) {
    Some(Array(a)) => a
    _ => return "{\"actions\":[],\"modifiedSummonTexts\":[]}"
  }
  let stops : Array[Json] = []
  let handoffs : Array[Json] = []
  let reconfigures : Array[Json] = []
  let modified : Array[Json] = []

  for i = 0; i < instances.length(); i = i + 1 {
    let prep = preps[i]
    if prep.skip {
      continue
    }
    if prep.next_has_error {
      if !prep.is_bound_match {
        modified.push(j_str(prep.next_text_trimmed))
      }
      continue
    }
    let inst = match instances[i] {
      Object(m) => m
      _ => continue
    }
    let inst_agent = obj_str(inst, "agent").unwrap_or("")
    let inst_ord = obj_num(inst, "ordinal").unwrap_or(0.0).to_int()
    let inst_id = obj_str(inst, "instanceId").unwrap_or("")
    let target = inst_agent + ":" + inst_ord.to_string()
    let action = reconcile_actions[i]

    if action == "stop" {
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("stop")
      act["target"] = j_str(target)
      act["ordinal"] = j_int(inst_ord)
      act["instanceId"] = j_str(inst_id)
      stops.push(j_obj(act))
      continue
    }
    if prep.summon_removed {
      continue
    }
    if !prep.is_bound_match &&
      !allow_new_launches[i] &&
      prep.prev_text_trimmed_lower != prep.next_text_trimmed_lower {
      modified.push(j_str(prep.next_text_trimmed))
    }
    if action == "handoff" {
      let to_obj : Map[String, Json] = Map([])
      let to_agent = match prep.next_harness {
        Some(h) => if h.length() > 0 { h } else { inst_agent }
        None => inst_agent
      }
      to_obj["agent"] = j_str(to_agent)
      to_obj["ordinal"] = j_int(inst_ord)
      fn set_opt(key : String, next_v : String?, inst_v : String?) -> Unit {
        let chosen = match next_v {
          Some(v) => Some(v)
          None => inst_v
        }
        match chosen {
          Some(v) => if v.length() > 0 { to_obj[key] = j_str(v) }
          None => ()
        }
      }
      set_opt("machine", prep.next_machine, obj_str(inst, "machine"))
      set_opt("model", prep.next_model, obj_str(inst, "model"))
      set_opt("effort", prep.next_effort, obj_str(inst, "effort"))
      set_opt("repo", prep.next_repo, obj_str(inst, "repo"))
      set_opt("pwd", prep.next_pwd, obj_str(inst, "pwd"))
      set_opt("goal", prep.next_goal, obj_str(inst, "goal"))
      match prep.next_params_json {
        Some(pj) =>
          match parse_raw_json(pj) {
            Some(v) => to_obj["parameters"] = v
            None => ()
          }
        None => ()
      }
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("handoff")
      act["target"] = j_str(target)
      act["ordinal"] = j_int(inst_ord)
      act["instanceId"] = j_str(inst_id)
      act["to"] = j_obj(to_obj)
      handoffs.push(j_obj(act))
    } else if action == "reconfigure" {
      let act : Map[String, Json] = Map([])
      act["kind"] = j_str("reconfigure")
      act["target"] = j_str(target)
      act["ordinal"] = j_int(inst_ord)
      act["instanceId"] = j_str(inst_id)
      if prep.model_changed {
        act["model"] = if prep.model_cleared {
          Json::null()
        } else {
          match prep.next_model {
            Some(v) => j_str(v)
            None => Json::null()
          }
        }
      }
      if prep.effort_changed {
        act["effort"] = if prep.effort_cleared {
          Json::null()
        } else {
          match prep.next_effort {
            Some(v) => j_str(v)
            None => Json::null()
          }
        }
      }
      if prep.goal_changed {
        act["goal"] = if prep.goal_cleared {
          Json::null()
        } else {
          match prep.next_goal {
            Some(v) => j_str(v)
            None => Json::null()
          }
        }
      }
      reconfigures.push(j_obj(act))
    }
  }

  let all : Array[Json] = []
  for i = 0; i < stops.length(); i = i + 1 { all.push(stops[i]) }
  for i = 0; i < handoffs.length(); i = i + 1 { all.push(handoffs[i]) }
  for i = 0; i < reconfigures.length(); i = i + 1 { all.push(reconfigures[i]) }
  let out : Map[String, Json] = Map([])
  out["actions"] = j_arr(all)
  out["modifiedSummonTexts"] = j_arr(modified)
  j_obj(out).stringify()
}

///| Deduplicate, normalize keys, attach fence commands, and sort `WrittenBlockCommand[]`.
pub fn collab_assemble_written_commands(
  markdown : String,
  raw_kinds : FixedArray[String],
  raw_key_prefixes : FixedArray[String],
  raw_starts : FixedArray[Int32],
  raw_ends : FixedArray[Int32],
  raw_dedup_against_prior : FixedArray[Bool],
  lines : FixedArray[String],
  collab_spans : FixedArray[@collab_routing.MbtCollabFenceSpan],
  norn_spans : FixedArray[@collab_routing.MbtCollabFenceSpan],
) -> FixedArray[@collab_routing.MbtWrittenCommand] {
  let commands : Array[@collab_routing.MbtWrittenCommand] = []
  for i = 0; i < raw_kinds.length(); i = i + 1 {
    let start = raw_starts[i]
    let end = raw_ends[i]
    if raw_dedup_against_prior[i] {
      let mut overlaps = false
      for j = 0; j < commands.length(); j = j + 1 {
        let existing = commands[j]
        if start >= existing.start && start < existing.end {
          overlaps = true
          break
        }
      }
      if overlaps {
        continue
      }
    }
    let slice = trim_tail_ws(tail_slice(markdown, start.to_int(), end.to_int()))
    commands.push({
      kind: raw_kinds[i],
      start,
      end,
      key: raw_key_prefixes[i] + ":" + ascii_lower(slice),
    })
  }
  if collab_spans.length() > 0 || norn_spans.length() > 0 {
    let offsets = @collab_routing.collab_line_start_offsets(markdown, lines)
    for i = 0; i < collab_spans.length(); i = i + 1 {
      let sp = collab_spans[i]
      let s_line = sp.startLine.to_int()
      let e_line = sp.endLine.to_int()
      let start = if s_line < offsets.length() { offsets[s_line] } else { 0 }
      let end = (if e_line < offsets.length() { offsets[e_line] } else { 0 }) +
        (if e_line < lines.length() { lines[e_line].length() } else { 0 })
      let body_buf = StringBuilder()
      for ln = s_line + 1; ln < e_line; ln = ln + 1 {
        if ln > s_line + 1 {
          body_buf.write_char('\n')
        }
        if ln < lines.length() {
          body_buf.write_string(lines[ln])
        }
      }
      commands.push({
        kind: "collaborators",
        start,
        end,
        key: "collaborators:" + trim_tail_ws(body_buf.to_string()),
      })
    }
    for i = 0; i < norn_spans.length(); i = i + 1 {
      let sp = norn_spans[i]
      let s_line = sp.startLine.to_int()
      let e_line = sp.endLine.to_int()
      let start = if s_line < offsets.length() { offsets[s_line] } else { 0 }
      let end = (if e_line < offsets.length() { offsets[e_line] } else { 0 }) +
        (if e_line < lines.length() { lines[e_line].length() } else { 0 })
      let body_buf = StringBuilder()
      for ln = s_line; ln <= e_line; ln = ln + 1 {
        if ln > s_line {
          body_buf.write_char('\n')
        }
        if ln < lines.length() {
          body_buf.write_string(lines[ln])
        }
      }
      commands.push({
        kind: "norn",
        start,
        end,
        key: "norn:" + trim_tail_ws(body_buf.to_string()),
      })
    }
  }
  @collab_routing.collab_sort_commands_by_start(FixedArray::from_array(commands))
}

///|
pub(all) struct MbtBoundDeclHead {
  start : Int32
  head_end : Int32
  head_text : String
  agent : String
  ordinal : Int32
}

///|
pub(all) struct MbtSummonHeadInfo {
  head_end : Int32
  head_text : String
  is_auto : Bool
  harness : String?
}

///| Check ASCII agent-head character `[A-Za-z0-9._-]`.
fn is_bound_agent_char(c : Int) -> Bool {
  (c >= 0x41 && c <= 0x5A) ||
  (c >= 0x61 && c <= 0x7A) ||
  (c >= 0x30 && c <= 0x39) ||
  c == 0x2E ||
  c == 0x5F ||
  c == 0x2D
}

///| Scan `@agent:ordinal` bound declaration head spans in `body` (matching `BOUND_DECLARATION_HEAD_RE`).
pub fn collab_scan_bound_declaration_heads(body : String) -> FixedArray[MbtBoundDeclHead] {
  let len = body.length()
  if len == 0 {
    return []
  }
  let out : Array[MbtBoundDeclHead] = []
  let mut i = 0
  while i < len {
    let ch = body.code_unit_at(i).to_int()
    if ch != 0x40 && ch != 0xFF20 {
      i += 1
      continue
    }
    let a_start = i + 1
    if a_start >= len {
      break
    }
    let first = body.code_unit_at(a_start).to_int()
    let valid_first = (first >= 0x41 && first <= 0x5A) ||
      (first >= 0x61 && first <= 0x7A) ||
      (first >= 0x30 && first <= 0x39)
    if !valid_first {
      i += 1
      continue
    }
    let mut p = a_start + 1
    while p < len && p - a_start < 64 && is_bound_agent_char(body.code_unit_at(p).to_int()) {
      p += 1
    }
    if p >= len || body.code_unit_at(p).to_int() != 0x3A {
      i += 1
      continue
    }
    let d_start = p + 1
    if d_start >= len {
      i += 1
      continue
    }
    let d0 = body.code_unit_at(d_start).to_int()
    if d0 < 0x31 || d0 > 0x39 {
      i += 1
      continue
    }
    let mut q = d_start + 1
    let mut ord : Int64 = (d0 - 0x30).to_int64()
    let mut overflow = false
    while q < len {
      let dc = body.code_unit_at(q).to_int()
      if dc >= 0x30 && dc <= 0x39 {
        if q - d_start < 12 {
          ord = ord * 10L + (dc - 0x30).to_int64()
        } else {
          overflow = true
        }
        q += 1
      } else {
        break
      }
    }
    if overflow || ord < 1L || ord > 2_147_483_647L {
      i += 1
      continue
    }
    out.push({
      start: i,
      head_end: q,
      head_text: tail_slice(body, i, q),
      agent: tail_slice(body, a_start, p),
      ordinal: ord.to_int(),
    })
    i = q
  }
  FixedArray::from_array(out)
}

///| Classify a summon mention head (extracting `head_end`, `head_text`, `is_auto`, and `harness`).
pub fn collab_classify_summon_head(
  body : String,
  summon_start : Int32,
  summon_text : String,
  is_condition : Bool,
  has_cond_end : Bool,
  cond_end : Int32,
) -> MbtSummonHeadInfo {
  let s_start = summon_start.to_int()
  let mut head_break = -1
  for i = 0; i < summon_text.length(); i = i + 1 {
    let c = summon_text.code_unit_at(i).to_int()
    if is_tail_ws(c) || c == 0x28 {
      head_break = i
      break
    }
  }
  let fallback_end = s_start + (if head_break < 0 { summon_text.length() } else { head_break })
  let head_end = if is_condition && has_cond_end {
    cond_end.to_int()
  } else {
    fallback_end
  }
  let head_text = tail_slice(body, s_start, head_end)
  let lower = ascii_lower(head_text)
  let is_auto = lower == "@auto" ||
    lower == "@auto?" ||
    lower == "\uFF20auto" ||
    lower == "\uFF20auto?"
  let harness : String? = if !is_condition && !is_auto && head_text.length() > 1 {
    let mut end_idx = head_text.length()
    if head_text.code_unit_at(end_idx - 1).to_int() == 0x3F {
      end_idx -= 1
    }
    if end_idx > 1 {
      Some(tail_slice(head_text, 1, end_idx))
    } else {
      None
    }
  } else {
    None
  }
  { head_end, head_text, is_auto, harness }
}
