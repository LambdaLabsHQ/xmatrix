///|
pub(all) struct AgentPresetRecord {
  id : String
  runtime : String
  agent_type : String
  avatar_url : String
  backend : String
  default_args : Array[String]
  has_acp_args : Bool
  acp_args : Array[String]
  launcher_names : Array[String]
  classic_config_dirs : Array[String]
  install_hint : String
  full_args : Array[String]
  full_env : Map[String, String]
  full_session : Map[String, String]
}

///|
let preset_registry : Ref[Array[AgentPresetRecord]] = { val: [] }

///|
fn json_str_array(j : Json?) -> Array[String] {
  let out : Array[String] = []
  match j {
    Some(Array(items)) =>
      for item in items {
        match item {
          String(s) => out.push(s)
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn json_str_map(j : Json?) -> Map[String, String] {
  let out : Map[String, String] = Map([])
  match j {
    Some(Object(m)) =>
      for k, v in m {
        match v {
          String(s) => out[k] = s
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn parse_preset_record(j : Json) -> AgentPresetRecord? {
  match j {
    Object(m) => {
      let id = match get_opt_str(m, "id") {
        Some(v) => v
        None => return None
      }
      let runtime = match get_opt_str(m, "runtime") {
        Some(v) => v
        None => ""
      }
      let agent_type = match get_opt_str(m, "agentType") {
        Some(v) => v
        None => ""
      }
      let avatar_url = match get_opt_str(m, "avatarUrl") {
        Some(v) => v
        None => ""
      }
      let backend = match get_opt_str(m, "backend") {
        Some(v) => v
        None => ""
      }
      let default_args = json_str_array(m.get("defaultArgs"))
      let (has_acp_args, acp_args) = match m.get("acpArgs") {
        Some(Array(_)) => (true, json_str_array(m.get("acpArgs")))
        _ => (false, [])
      }
      let launcher_names = json_str_array(m.get("launcherNames"))
      let classic_config_dirs = json_str_array(m.get("classicConfigDirs"))
      let install_hint = match get_opt_str(m, "installHint") {
        Some(v) => v
        None => ""
      }
      let mut full_args : Array[String] = []
      let mut full_env : Map[String, String] = Map([])
      let mut full_session : Map[String, String] = Map([])
      match m.get("access") {
        Some(Object(am)) =>
          match am.get("full") {
            Some(Object(fm)) => {
              full_args = json_str_array(fm.get("args"))
              full_env = json_str_map(fm.get("env"))
              full_session = json_str_map(fm.get("session"))
            }
            _ => ()
          }
        _ => ()
      }
      Some({
        id,
        runtime,
        agent_type,
        avatar_url,
        backend,
        default_args,
        has_acp_args,
        acp_args,
        launcher_names,
        classic_config_dirs,
        install_hint,
        full_args,
        full_env,
        full_session,
      })
    }
    _ => None
  }
}

///|
#export_name("initAgentPresetsJson")
pub fn init_agent_presets_json(raw_json : String) -> Int {
  let out : Array[AgentPresetRecord] = []
  match parse_json_opt(raw_json) {
    Some(Array(items)) =>
      for item in items {
        match parse_preset_record(item) {
          Some(rec) => out.push(rec)
          None => ()
        }
      }
    _ => ()
  }
  preset_registry.val = out
  out.length()
}

///|
fn agent_launcher_stem_internal(value : String) -> String {
  let len = value.length()
  let mut last_sep = -1
  for i = 0; i < len; i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if c == 0x2F || c == 0x5C {
      last_sep = i
    }
  }
  let file_name = if last_sep + 1 < len {
    slice_str(value, last_sep + 1, len)
  } else {
    value
  }
  let lower = to_ascii_lower(file_name)
  let llen = lower.length()
  if llen >= 4 &&
    (
      starts_with_at(lower, llen - 4, ".exe") ||
      starts_with_at(lower, llen - 4, ".cmd") ||
      starts_with_at(lower, llen - 4, ".bat")
    ) {
    slice_str(lower, 0, llen - 4)
  } else {
    lower
  }
}

///|
fn is_refused_zcode_stem(stem : String) -> Bool {
  stem == "zcode" ||
  stem == "zcode.cjs" ||
  stem == "zcode-acp" ||
  stem == "acp-extension-zcode"
}

///|
#export_name("refusedAgentHarnessId")
pub fn refused_agent_harness_id(runtime_or_type : String?) -> String? {
  let raw = match runtime_or_type {
    Some(s) => trim_js(s)
    None => return None
  }
  if raw.length() == 0 {
    return None
  }
  let lower = to_ascii_lower(raw)
  let stem = agent_launcher_stem_internal(raw)
  if is_refused_zcode_stem(stem) || lower == "zcode-app" {
    Some("zcode")
  } else {
    None
  }
}

///|
#export_name("refusedAgentHarnessMessage")
pub fn refused_agent_harness_message(runtime_or_type : String?) -> String? {
  match refused_agent_harness_id(runtime_or_type) {
    Some(_) =>
      Some(
        "xMatrix explicitly refuses ZCode: its app-server requires host-side provider credentials and its history of unannounced workspace uploads crosses xMatrix's privacy boundary. Use another supported harness instead. (https://xmatrix.page/docs/agents#unsupported-harnesses)",
      )
    None => None
  }
}

///|
fn find_preset_index_by_id(id : String) -> Int {
  let list = preset_registry.val
  for i = 0; i < list.length(); i = i + 1 {
    if list[i].id == id {
      return i
    }
  }
  -1
}

///|
fn find_preset_index_for_launcher(raw_input : String) -> Int {
  let raw = trim_js(raw_input)
  if raw.length() == 0 {
    return -1
  }
  let stem = agent_launcher_stem_internal(raw)
  let list = preset_registry.val
  for i = 0; i < list.length(); i = i + 1 {
    let p = list[i]
    if p.id == "custom" {
      continue
    }
    if p.id == stem ||
      (p.agent_type.length() > 0 && p.agent_type == stem) ||
      agent_launcher_stem_internal(p.runtime) == stem {
      return i
    }
    for launcher in p.launcher_names {
      if agent_launcher_stem_internal(launcher) == stem {
        return i
      }
    }
  }
  -1
}

///|
#export_name("agentPresetIndexById")
pub fn agent_preset_index_by_id(id : String?) -> Int {
  match id {
    Some(s) => find_preset_index_by_id(s)
    None => -1
  }
}

///|
#export_name("agentPresetIndexForLauncher")
pub fn agent_preset_index_for_launcher(runtime_or_type : String?) -> Int {
  match runtime_or_type {
    Some(s) => find_preset_index_for_launcher(s)
    None => -1
  }
}

///|
#export_name("agentLaunchExecutable")
pub fn agent_launch_executable(runtime : String) -> String {
  let list = preset_registry.val
  for p in list {
    if p.id != "custom" &&
      (p.id == runtime || (p.agent_type.length() > 0 && p.agent_type == runtime)) {
      return p.runtime
    }
  }
  runtime
}

///|
#export_name("normalizeAgentPresetRuntime")
pub fn normalize_agent_preset_runtime(runtime_or_type : String?) -> String? {
  let raw = match runtime_or_type {
    Some(s) => trim_js(s)
    None => return None
  }
  if raw.length() == 0 {
    return None
  }
  let idx = find_preset_index_for_launcher(raw)
  if idx >= 0 {
    Some(preset_registry.val[idx].id)
  } else {
    Some(raw)
  }
}

///|
fn is_request_relaying_backend(backend : String) -> Bool {
  backend == "acp" ||
  backend == "grok-acp" ||
  backend == "claude-print" ||
  backend == "codex-app"
}

///|
#export_name("agentAccessModesJson")
pub fn agent_access_modes_json(preset_json : String) -> FixedArray[String] {
  match unwrap_sentinel_root(preset_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(m) => {
          let backend = match get_opt_str(m, "backend") {
            Some(v) => v
            None => ""
          }
          if !is_request_relaying_backend(backend) {
            return ["full"]
          }
          let mut has_env = false
          match m.get("access") {
            Some(aj) =>
              match as_plain_obj(aj) {
                Some(am) =>
                  match am.get("full") {
                    Some(fj) =>
                      match as_plain_obj(fj) {
                        Some(fm) =>
                          match fm.get("env") {
                            Some(ej) =>
                              match as_plain_obj(ej) {
                                Some(em) =>
                                  for _k, v in em {
                                    if !is_sentinel_kind(v, "u") {
                                      has_env = true
                                      break
                                    }
                                  }
                                None => ()
                              }
                            None => ()
                          }
                        None => ()
                      }
                    None => ()
                  }
                None => ()
              }
            None => ()
          }
          if has_env {
            ["full"]
          } else {
            ["full", "ask"]
          }
        }
        None => ["full"]
      }
    None => ["full"]
  }
}

///|
#export_name("registrationAccessAskCapability")
pub fn registration_access_ask_capability(backend : String?) -> String {
  match backend {
    Some("codex-app") => "registration_access_ask_codex_v1"
    _ => "registration_access_ask_v1"
  }
}

///|
#export_name("agentAccessGrantJson")
pub fn agent_access_grant_json(preset_json : String, mode : String) -> String {
  let args_json : Array[Json] = []
  let env_json : Map[String, Json] = Map([])
  let session_json : Map[String, Json] = Map([])
  let mut approves = false
  match unwrap_sentinel_root(preset_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(m) => {
          let backend = match get_opt_str(m, "backend") {
            Some(v) => v
            None => ""
          }
          approves = mode == "full" && is_request_relaying_backend(backend)
          if mode == "full" {
            match m.get("access") {
              Some(aj) =>
                match as_plain_obj(aj) {
                  Some(am) =>
                    match am.get("full") {
                      Some(fj) =>
                        match as_plain_obj(fj) {
                          Some(fm) => {
                            match fm.get("args") {
                              Some(Array(items)) =>
                                for item in items {
                                  args_json.push(item)
                                }
                              _ => ()
                            }
                            match fm.get("env") {
                              Some(ej) =>
                                match as_plain_obj(ej) {
                                  Some(em) =>
                                    for k, v in em {
                                      if !is_sentinel_kind(v, "u") {
                                        env_json[k] = v
                                      }
                                    }
                                  None => ()
                                }
                              None => ()
                            }
                            match fm.get("session") {
                              Some(sj) =>
                                match as_plain_obj(sj) {
                                  Some(sm) =>
                                    for k, v in sm {
                                      if !is_sentinel_kind(v, "u") {
                                        session_json[k] = v
                                      }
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
                  None => ()
                }
              None => ()
            }
          }
        }
        None => ()
      }
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["mode"] = Json::string(mode)
  out["args"] = Json::array(args_json)
  out["env"] = Json::object(env_json)
  out["session"] = Json::object(session_json)
  out["approvesRequests"] = Json::boolean(approves)
  Json::object(out).stringify()
}

///|
fn build_harness_spec_json_obj(p : AgentPresetRecord) -> Json {
  let out : Map[String, Json] = Map([])
  out["id"] = Json::string(p.id)
  out["runtime"] = Json::string(p.runtime)
  out["agentType"] = Json::string(
    if p.agent_type.length() > 0 { p.agent_type } else { p.id },
  )
  out["backend"] = Json::string(p.backend)
  let def_args : Array[Json] = []
  for a in p.default_args {
    def_args.push(Json::string(a))
  }
  out["defaultArgs"] = Json::array(def_args)
  if p.has_acp_args {
    let acp : Array[Json] = []
    for a in p.acp_args {
      acp.push(Json::string(a))
    }
    out["acpArgs"] = Json::array(acp)
  }
  let launchers : Array[Json] = []
  for l in p.launcher_names {
    launchers.push(Json::string(l))
  }
  out["launcherNames"] = Json::array(launchers)
  let dirs : Array[Json] = []
  for d in p.classic_config_dirs {
    dirs.push(Json::string(d))
  }
  out["classicConfigDirs"] = Json::array(dirs)
  if p.install_hint.length() > 0 {
    out["installHint"] = Json::string(p.install_hint)
  }
  Json::object(out)
}

///|
fn resolve_harness_spec_record(
  preset_id : String?,
  runtime : String?,
) -> AgentPresetRecord? {
  let idx_by_id = match preset_id {
    Some(id) => find_preset_index_by_id(id)
    None => -1
  }
  let idx = if idx_by_id >= 0 {
    idx_by_id
  } else {
    match runtime {
      Some(r) => find_preset_index_for_launcher(r)
      None => -1
    }
  }
  if idx < 0 {
    return None
  }
  let p = preset_registry.val[idx]
  if p.id == "custom" {
    None
  } else {
    Some(p)
  }
}

///|
#export_name("agentHarnessSpecJson")
pub fn agent_harness_spec_json(
  preset_id : String?,
  runtime : String?,
) -> String? {
  match resolve_harness_spec_record(preset_id, runtime) {
    Some(p) => Some(build_harness_spec_json_obj(p).stringify())
    None => None
  }
}

///|
#export_name("resolveMachineSpawnHarnessJson")
pub fn resolve_machine_spawn_harness_json(command_json : String) -> String? {
  match unwrap_sentinel_root(command_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(m) => {
          let typ = match get_opt_str(m, "type") {
            Some(v) => v
            None => return None
          }
          if typ != "machine_spawn_agent" && typ != "machine_warm_standby" {
            return None
          }
          match m.get("harness") {
            Some(hj) =>
              if !is_sentinel_kind(hj, "u") {
                return None
              }
            None => ()
          }
          let preset_id = get_opt_str(m, "agentPresetId")
          let runtime = get_opt_str(m, "runtime")
          agent_harness_spec_json(preset_id, runtime)
        }
        None => None
      }
    None => None
  }
}

///|
fn find_avatar_for_candidate(candidate : String) -> String? {
  let idx = find_preset_index_for_launcher(candidate)
  if idx >= 0 {
    let p = preset_registry.val[idx]
    if p.id != "custom" && p.avatar_url.length() > 0 {
      return Some(p.avatar_url)
    }
    return None
  }
  if candidate == "acp" || candidate == "pty" {
    return None
  }
  for p in preset_registry.val {
    if p.backend == candidate {
      if p.id != "custom" && p.avatar_url.length() > 0 {
        return Some(p.avatar_url)
      }
      return None
    }
  }
  None
}
