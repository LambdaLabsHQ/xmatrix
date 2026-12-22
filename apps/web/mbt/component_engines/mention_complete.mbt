///| Pure mention completion & command orchestration engine for `apps/web/src/components/dashboard/mention-complete.ts`.

///|
pub fn mce_normalize_candidate_action(action : String) -> String {
  if action == "agent-goal-clear" ||
     action == "agent-goal-pause" ||
     action == "agent-goal-replace" ||
     action == "agent-goal-resume" ||
     action == "agent-goal-set" ||
     action == "agent-goal-status" ||
     action == "agent-model-switch" ||
     action == "agent-effort-switch" ||
     action == "handoff-instance" ||
     action == "app-command" {
    action
  } else {
    ""
  }
}

///|
pub fn mce_plan_channel_target_entries(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let scope = ce_str(m, "instanceTargetScope", "channel")
  let agent_desc = if scope == "none" { "Agent reference" } else { "Choose a channel instance" }
  let seen : Map[String, Bool] = Map([])
  let seen_agent_names : Map[String, Bool] = Map([])
  let broadcast : Map[String, Bool] = Map([])
  for b in ce_str_arr(m, "broadcastNames") {
    broadcast.set(b, true)
  }

  let entries : Array[Json] = []

  // Humans
  for item in ce_arr(m, "humans") {
    let h = match item {
      Object(o) => o
      _ => continue
    }
    let id = ce_str(h, "id", "")
    if id.length() == 0 || seen.contains(id) {
      continue
    }
    let handle = ce_trim(ce_str(h, "handle", ""))
    let raw_name = ce_trim(ce_str(h, "name", ""))
    let name = if raw_name.length() > 0 { raw_name } else { handle }
    if name.length() == 0 {
      continue
    }
    let canon_name = ce_str(h, "canonicalName", "")
    let mention = if broadcast.contains(canon_name) || canon_name == "auto" { handle } else { name }
    let canon_mention = ce_str(h, "canonicalMention", "")
    if mention.length() == 0 || canon_mention == "auto" {
      continue
    }
    seen.set(id, true)
    let e : Map[String, Json] = Map([])
    e.set("kind", Json::string("user"))
    e.set("sourceIndex", Json::number(ce_int(h, "sourceIndex", 0).to_double()))
    e.set("id", Json::string(id))
    e.set("name", Json::string(name))
    e.set("mention", Json::string(mention))
    e.set("handle", Json::string(handle))
    entries.push(Json::object(e))
  }

  // Agents
  for item in ce_arr(m, "agents") {
    let a = match item {
      Object(o) => o
      _ => continue
    }
    let id = ce_str(a, "id", "")
    if id.length() == 0 || seen.contains(id) {
      continue
    }
    if !ce_bool(a, "composable", false) || ce_str(a, "canonicalName", "") == "auto" {
      continue
    }
    let name_key = ce_str(a, "nameKey", "")
    if name_key.length() == 0 || seen_agent_names.contains(name_key) {
      continue
    }
    seen.set(id, true)
    seen_agent_names.set(name_key, true)
    let e : Map[String, Json] = Map([])
    e.set("kind", Json::string("agent"))
    e.set("sourceIndex", Json::number(ce_int(a, "sourceIndex", 0).to_double()))
    e.set("id", Json::string(id))
    e.set("description", Json::string(agent_desc))
    entries.push(Json::object(e))
  }

  // Apps
  for item in ce_arr(m, "apps") {
    let ap = match item {
      Object(o) => o
      _ => continue
    }
    let app_id = ce_str(ap, "id", "")
    let id = "app:" + app_id
    if seen.contains(id) {
      continue
    }
    seen.set(id, true)
    let e : Map[String, Json] = Map([])
    e.set("kind", Json::string("app"))
    e.set("sourceIndex", Json::number(ce_int(ap, "sourceIndex", 0).to_double()))
    e.set("id", Json::string(id))
    entries.push(Json::object(e))
  }

  Json::array(entries).stringify()
}

///|
pub fn mce_find_mention_agent_index(
  agent_name_keys : FixedArray[String],
  agent_is_local : FixedArray[Bool],
  target_key : String,
) -> Int {
  let mut first = -1
  let mut count = 0
  let mut local_match = -1
  for i = 0; i < agent_name_keys.length(); i = i + 1 {
    if agent_name_keys[i] == target_key {
      if first < 0 {
        first = i
      }
      count += 1
      if local_match < 0 && i < agent_is_local.length() && agent_is_local[i] {
        local_match = i
      }
    }
  }
  if count <= 1 {
    first
  } else if local_match >= 0 {
    local_match
  } else {
    first
  }
}

///|
pub fn mce_find_unique_instance_target_index(
  mention_keys : FixedArray[String],
  target_key : String,
) -> Int {
  let mut found = -1
  for i = 0; i < mention_keys.length(); i = i + 1 {
    if mention_keys[i] == target_key {
      if found >= 0 {
        return -1
      }
      found = i
    }
  }
  found
}

///|
fn mce_strip_leading_slash(s : String) -> String {
  if ce_starts_with(s, "/") {
    s.unsafe_substring(start=1, end=s.length())
  } else {
    s
  }
}

///|
/// Plans the full command/parameter/model/effort/goal completion for `resolveAgentCommandCompletion`.
pub fn mce_plan_agent_command_completion(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let mention = ce_str(m, "mention", "")
  let agent_id = ce_str(m, "agentId", "")
  let instance_id = ce_str(m, "instanceId", "")
  let command_tail = ce_str(m, "commandTail", "")

  let out : Map[String, Json] = Map([])
  let space_idx = ce_index_of(command_tail, " ", 0)
  if space_idx < 0 {
    out.set("mode", Json::string("command_list"))
    out.set("query", Json::string(command_tail))
    out.set("stage", Json::string("agent-command"))
    out.set("stageLabel", Json::string("@" + mention + " commands"))
    return Json::object(out).stringify()
  }

  let cmd_token = ce_lower(command_tail.unsafe_substring(start=0, end=space_idx))
  let arg_query = command_tail.unsafe_substring(start=space_idx + 1, end=command_tail.length())

  if cmd_token == "config" || cmd_token == "fast" {
    let params = ce_arr(m, "parameters")
    let split = ce_index_of(arg_query, " ", 0)
    let has_id = cmd_token == "fast" || split >= 0
    let param_id = if cmd_token == "fast" {
      "fast"
    } else if split >= 0 {
      arg_query.unsafe_substring(start=0, end=split)
    } else {
      ""
    }
    let query = if cmd_token == "fast" || split < 0 {
      arg_query
    } else {
      arg_query.unsafe_substring(start=split + 1, end=arg_query.length())
    }
    let cands : Array[Json] = []
    let mut stage_label = "Harness parameters"
    if !has_id {
      for p_item in params {
        let p = match p_item {
          Object(o) => o
          _ => continue
        }
        let pid = ce_str(p, "id", "")
        let c : Map[String, Json] = Map([])
        c.set("id", Json::string(instance_id + ":parameter:" + pid))
        c.set("name", Json::string(ce_str(p, "label", "")))
        c.set("mention", Json::string(mention + " /config " + pid))
        let desc = ce_str(p, "summaryDesc", "")
        if desc.length() > 0 {
          c.set("description", Json::string(desc))
        }
        c.set("completionSuffix", Json::string(" "))
        cands.push(Json::object(c))
      }
    } else {
      for p_item in params {
        let p = match p_item {
          Object(o) => o
          _ => continue
        }
        if ce_str(p, "id", "") == param_id {
          stage_label = ce_str(p, "label", "Harness parameters")
          for opt_item in ce_arr(p, "options") {
            let opt = match opt_item {
              Object(o) => o
              _ => continue
            }
            let val = ce_str(opt, "value", "")
            let c : Map[String, Json] = Map([])
            c.set("id", Json::string(instance_id + ":parameter:" + param_id + ":" + val))
            c.set("name", Json::string(ce_str(opt, "label", val)))
            let desc = ce_str(opt, "description", "")
            if desc.length() > 0 {
              c.set("description", Json::string(desc))
            }
            let mtext = if cmd_token == "fast" {
              mention + " /fast " + val
            } else {
              mention + " /config " + param_id + " " + val
            }
            c.set("mention", Json::string(mtext))
            cands.push(Json::object(c))
          }
          break
        }
      }
    }
    out.set("mode", Json::string("candidates"))
    out.set("query", Json::string(query))
    out.set("stage", Json::string("argument"))
    out.set("stageLabel", Json::string(stage_label))
    out.set("candidates", Json::array(cands))
    return Json::object(out).stringify()
  }

  // Match advertised or schema command
  let mut adv_token = ""
  let mut adv_arg_src = ""
  let mut has_adv = false
  for item in ce_arr(m, "advertised") {
    let a = match item {
      Object(o) => o
      _ => continue
    }
    let tok = ce_str(a, "token", "")
    if ce_lower(mce_strip_leading_slash(tok)) == cmd_token {
      has_adv = true
      adv_token = tok
      adv_arg_src = ce_str(a, "argumentSource", "")
      break
    }
  }

  let supports_goal = ce_bool(m, "supportsGoal", false)
  let mut schema_id = ""
  let mut schema_token = ""
  let mut schema_arg_src = ""
  let mut has_schema = false
  for item in ce_arr(m, "schemaNodes") {
    let n = match item {
      Object(o) => o
      _ => continue
    }
    let tok = ce_str(n, "token", "")
    let nid = ce_str(n, "id", "")
    if ce_lower(mce_strip_leading_slash(tok)) == cmd_token {
      if nid != "goal" || has_adv || supports_goal {
        has_schema = true
        schema_id = nid
        schema_token = tok
        schema_arg_src = ce_str(n, "nextSource", "")
      }
      break
    }
  }

  if !has_schema && !has_adv {
    out.set("mode", Json::string("empty"))
    out.set("stage", Json::string("argument"))
    out.set("stageLabel", Json::string("Command arguments"))
    return Json::object(out).stringify()
  }

  let node_id = if has_schema { schema_id } else { mce_strip_leading_slash(adv_token) }
  let node_token = if has_schema { schema_token } else { adv_token }
  let arg_source = if adv_arg_src.length() > 0 { adv_arg_src } else { schema_arg_src }

  if arg_source == "agent-models" || arg_source == "agent-efforts" {
    let is_model = arg_source == "agent-models"
    if ce_contains(arg_query, " ") {
      out.set("mode", Json::string("empty"))
      out.set("stage", Json::string("argument"))
      out.set("stageLabel", Json::string(if is_model { "Model selected" } else { "Effort selected" }))
      return Json::object(out).stringify()
    }
    let slash_tok = if ce_starts_with(node_token, "/") { node_token } else { "/" + node_token }
    let cands : Array[Json] = []
    if is_model {
      let cur_model = ce_lower(ce_trim(ce_str(m, "currentModel", "")))
      for item in ce_arr(m, "models") {
        let mo = match item {
          Object(o) => o
          _ => continue
        }
        let mname = ce_trim(ce_str(mo, "model", ""))
        if mname.length() == 0 {
          continue
        }
        let mid = ce_trim(ce_str(mo, "id", ""))
        let disp = ce_trim(ce_str(mo, "displayName", ""))
        let selected = ce_lower(mname) == cur_model || (mid.length() > 0 && ce_lower(mid) == cur_model)
        let key_id = if mid.length() > 0 { mid } else { mname }
        let c : Map[String, Json] = Map([])
        c.set("id", Json::string(agent_id + ":" + instance_id + ":model-" + key_id))
        c.set("name", Json::string(if disp.length() > 0 { disp } else { mname }))
        c.set("mention", Json::string(mention + " " + slash_tok + " " + mname))
        c.set("action", Json::string("agent-model-switch"))
        c.set("description", Json::string(if selected { "Current model" } else { "Switch to " + mname }))
        c.set("completionSuffix", Json::string(" "))
        c.set("schemaNodeId", Json::string(node_id + ":" + key_id))
        cands.push(Json::object(c))
      }
    } else {
      let cur_effort = ce_lower(ce_trim(ce_str(m, "currentEffort", "")))
      for item in ce_arr(m, "efforts") {
        let ef = match item {
          Object(o) => o
          _ => continue
        }
        let effort = ce_str(ef, "effort", "")
        let desc = ce_str(ef, "description", "")
        let selected = ce_lower(effort) == cur_effort
        let c : Map[String, Json] = Map([])
        c.set("id", Json::string(agent_id + ":" + instance_id + ":effort-" + effort))
        c.set("name", Json::string(effort))
        c.set("mention", Json::string(mention + " " + slash_tok + " " + effort))
        c.set("action", Json::string("agent-effort-switch"))
        let full_desc = if selected {
          "Current effort"
        } else if desc.length() > 0 {
          desc
        } else {
          "Switch to " + effort
        }
        c.set("description", Json::string(full_desc))
        c.set("completionSuffix", Json::string(" "))
        c.set("schemaNodeId", Json::string(node_id + ":" + effort))
        cands.push(Json::object(c))
      }
    }
    out.set("mode", Json::string("candidates"))
    out.set("query", Json::string(arg_query))
    out.set("stage", Json::string(if is_model { "agent-model" } else { "agent-effort" }))
    out.set("stageLabel", Json::string("@" + mention + (if is_model { " models" } else { " efforts" })))
    out.set("candidates", Json::array(cands))
    return Json::object(out).stringify()
  }

  if node_id == "goal" || cmd_token == "goal" {
    if ce_contains(arg_query, " ") {
      out.set("mode", Json::string("empty"))
      out.set("stage", Json::string("argument"))
      out.set("stageLabel", Json::string("Goal text"))
      return Json::object(out).stringify()
    }
    out.set("mode", Json::string("goal_nodes"))
    out.set("query", Json::string(arg_query))
    out.set("nodeToken", Json::string(node_token))
    out.set("stage", Json::string("agent-goal"))
    out.set("stageLabel", Json::string("Type a new goal, or choose an action below"))
    return Json::object(out).stringify()
  }

  out.set("mode", Json::string("empty"))
  out.set("stage", Json::string("argument"))
  out.set("stageLabel", Json::string("Command arguments"))
  Json::object(out).stringify()
}
