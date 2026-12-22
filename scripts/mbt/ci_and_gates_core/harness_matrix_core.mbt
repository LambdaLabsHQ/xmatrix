///|
fn hm_core_presets() -> Array[String] {
  [
    "codex", "claude", "opencode", "cursor", "antigravity", "grok", "gemini",
    "kimi",
  ]
}

///|
fn hm_stripped_env_prefixes() -> Array[String] {
  [
    "XMATRIX_", "OPENAI_", "ANTHROPIC_", "CLAUDE_", "CODEX_", "GEMINI_",
    "GOOGLE_API_", "DEEPSEEK_", "XAI_", "GROK_", "CURSOR_", "KIMI_", "MOONSHOT_",
    "OPENCODE_", "COPILOT_", "GH_", "GITHUB_TOKEN", "AMP_", "AUTOHAND_",
    "AUGMENT_", "CLINE_", "CODEBUDDY_", "COMMAND_CODE_", "DASHSCOPE_", "DSH_",
    "FACTORY_", "GOOSE_", "JUNIE_", "MISTRAL_", "OMP_", "OPENCLAW_",
    "PI_CODING_AGENT_DIR", "PRIME_", "QWEN_", "QWENCLOUD_", "REASONIX_",
    "TRAECLI_", "VIBE_", "ACTIONS_RUNTIME_", "ACTIONS_ID_TOKEN_", "NVM_",
  ]
}

///|
fn hm_join_path(parts : Array[String], is_win : Bool) -> String {
  let sep = if is_win { "\\" } else { "/" }
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    let part = parts[i]
    if i == 0 {
      buf.write_string(part)
    } else {
      let cur = buf.to_string()
      if !str_ends_with(cur, "/") && !str_ends_with(cur, "\\") {
        buf.write_string(sep)
      }
      buf.write_string(part)
    }
  }
  buf.to_string()
}

///|
pub fn hm_detect_changed_presets_json(
  before_json : String,
  after_json : String,
) -> String {
  let before_map : Map[String, String] = Map([])
  match parse_json_safe(before_json) {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => {
            let id = obj_get_str(m, "id", "")
            if id.length() > 0 && id != "custom" {
              before_map.set(id, item.stringify())
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  let changed : Array[String] = []
  match parse_json_safe(after_json) {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => {
            let id = obj_get_str(m, "id", "")
            if id.length() > 0 && id != "custom" {
              let serialized = item.stringify()
              if before_map.get(id).unwrap_or("") != serialized {
                changed.push(id)
              }
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  json_str_array(changed).stringify()
}

///|
pub fn hm_shard_list_json(
  items : FixedArray[String],
  shard_count : Int,
) -> String {
  let n = items.length()
  let max_bound = if n > 1 { n } else { 1 }
  let bounded = if shard_count < max_bound { shard_count } else { max_bound }
  let count = if bounded > 1 { bounded } else { 1 }
  let shards : Array[Array[String]] = []
  for _i = 0; _i < count; _i = _i + 1 {
    shards.push([])
  }
  for i = 0; i < n; i = i + 1 {
    shards[i % count].push(items[i])
  }
  let out : Array[Json] = []
  for sh in shards {
    if sh.length() > 0 {
      out.push(json_str_array(sh))
    }
  }
  Json::array(out).stringify()
}

///|
pub fn hm_build_clean_sandbox_env_json(
  sandbox_dir : String,
  platform : String,
  base_env_json : String,
  clean_path : Bool,
) -> String {
  let prefixes = hm_stripped_env_prefixes()
  let base_env : Map[String, String] = Map([])
  let env : Map[String, Json] = Map([])
  match parse_json_safe(base_env_json) {
    Some(Object(m)) =>
      for entry in m {
        let (k, v) = entry
        match j_str(v) {
          Some(s) => {
            base_env.set(k, s)
            let upper = to_upper_ascii(k)
            let mut stripped = false
            for p in prefixes {
              if str_starts_with(upper, p) {
                stripped = true
                break
              }
            }
            if !stripped {
              env.set(k, Json::string(s))
            }
          }
          None => ()
        }
      }
    _ => ()
  }

  let is_win = platform == "win32"
  let home = hm_join_path([sandbox_dir, "home"], is_win)
  let xmatrix_config = hm_join_path([sandbox_dir, "xmatrix-config"], is_win)
  let xdg_config = if is_win {
    hm_join_path([home, "AppData", "Roaming"], true)
  } else {
    hm_join_path([home, ".config"], false)
  }
  let xdg_data = if is_win {
    hm_join_path([home, "AppData", "Local"], true)
  } else {
    hm_join_path([home, ".local", "share"], false)
  }
  let xdg_cache = if is_win {
    hm_join_path([home, "AppData", "Local", "Cache"], true)
  } else {
    hm_join_path([home, ".cache"], false)
  }
  let xdg_state = hm_join_path([home, ".local", "state"], is_win)
  let npm_prefix = hm_join_path([sandbox_dir, "npm-global"], is_win)
  let bun_install = hm_join_path([sandbox_dir, "bun"], is_win)
  let uv_tool_dir = hm_join_path([sandbox_dir, "uv-tools"], is_win)
  let uv_tool_bin_dir = hm_join_path([home, ".local", "bin"], is_win)
  let cargo_home = hm_join_path([sandbox_dir, "cargo"], is_win)
  let tmp_dir = hm_join_path([sandbox_dir, "tmp"], is_win)

  let sep = if is_win { ";" } else { ":" }
  let sandbox_bins : Array[String] = if is_win {
    [
      npm_prefix,
      hm_join_path([home, ".local", "bin"], true),
      hm_join_path([bun_install, "bin"], true),
      uv_tool_bin_dir,
      hm_join_path([cargo_home, "bin"], true),
    ]
  } else {
    [
      hm_join_path([npm_prefix, "bin"], false),
      hm_join_path([home, ".local", "bin"], false),
      hm_join_path([bun_install, "bin"], false),
      uv_tool_bin_dir,
      hm_join_path([cargo_home, "bin"], false),
    ]
  }

  let system_path = if clean_path {
    if is_win {
      let sys_root = match base_env.get("SystemRoot") {
        Some(v) if v.length() > 0 => v
        _ =>
          match base_env.get("SYSTEMROOT") {
            Some(v) if v.length() > 0 => v
            _ => "C:\\Windows"
          }
      }
      join_strs(
        [
          hm_join_path([sys_root, "System32"], true),
          sys_root,
          hm_join_path([sys_root, "System32", "Wbem"], true),
          hm_join_path([sys_root, "System32", "WindowsPowerShell", "v1.0"], true),
        ],
        sep,
      )
    } else {
      "/usr/bin:/bin:/usr/sbin:/sbin"
    }
  } else {
    match base_env.get("PATH") {
      Some(v) if v.length() > 0 => v
      _ => base_env.get("Path").unwrap_or("")
    }
  }

  env.set("HOME", Json::string(home))
  env.set("XMATRIX_CONFIG_DIR", Json::string(xmatrix_config))
  if !is_win {
    env.set("XDG_CONFIG_HOME", Json::string(xdg_config))
    env.set("XDG_DATA_HOME", Json::string(xdg_data))
    env.set("XDG_CACHE_HOME", Json::string(xdg_cache))
    env.set("XDG_STATE_HOME", Json::string(xdg_state))
  }
  env.set("NPM_CONFIG_PREFIX", Json::string(npm_prefix))
  env.set(
    "NPM_CONFIG_CACHE",
    Json::string(hm_join_path([xdg_cache, "npm"], is_win)),
  )
  env.set("BUN_INSTALL", Json::string(bun_install))
  env.set("UV_TOOL_DIR", Json::string(uv_tool_dir))
  env.set("UV_TOOL_BIN_DIR", Json::string(uv_tool_bin_dir))
  env.set("CARGO_HOME", Json::string(cargo_home))
  env.set("TMPDIR", Json::string(tmp_dir))
  env.set("TEMP", Json::string(tmp_dir))
  env.set("TMP", Json::string(tmp_dir))
  env.set("CI", Json::string("1"))
  env.set("NONINTERACTIVE", Json::string("1"))
  env.set("NO_COLOR", Json::string("1"))

  let path_parts : Array[String] = []
  for b in sandbox_bins {
    if b.length() > 0 {
      path_parts.push(b)
    }
  }
  if system_path.length() > 0 {
    path_parts.push(system_path)
  }
  let combined_path = join_strs(path_parts, sep)
  env.set("PATH", Json::string(combined_path))
  if is_win {
    env.set("Path", Json::string(combined_path))
    env.set("USERPROFILE", Json::string(home))
    env.set("APPDATA", Json::string(xdg_config))
    env.set("LOCALAPPDATA", Json::string(xdg_data))
    if home.length() >= 2 && home.code_unit_at(1).to_int() == 0x3A {
      let drive = slice_str(home, 0, 2)
      let rest = slice_str(home, 2, home.length())
      env.set("HOMEDRIVE", Json::string(drive))
      env.set("HOMEPATH", Json::string(if rest.length() > 0 { rest } else { "\\" }))
    }
  }

  let dirs : Map[String, Json] = Map([])
  dirs.set("home", Json::string(home))
  dirs.set("xmatrixConfig", Json::string(xmatrix_config))
  dirs.set("xdgConfig", Json::string(xdg_config))
  dirs.set("xdgData", Json::string(xdg_data))
  dirs.set("xdgCache", Json::string(xdg_cache))
  dirs.set("xdgState", Json::string(xdg_state))
  dirs.set("npmPrefix", Json::string(npm_prefix))
  dirs.set("bunInstall", Json::string(bun_install))
  dirs.set("uvToolDir", Json::string(uv_tool_dir))
  dirs.set("uvToolBinDir", Json::string(uv_tool_bin_dir))
  dirs.set("cargoHome", Json::string(cargo_home))
  dirs.set("tmpDir", Json::string(tmp_dir))

  let out : Map[String, Json] = Map([])
  out.set("env", Json::object(env))
  out.set("dirs", Json::object(dirs))
  Json::object(out).stringify()
}

///|
pub fn hm_parse_cli_args_json(argv : FixedArray[String]) -> String {
  let command = if argv.length() > 0 { argv[0] } else { "" }
  let flags : Map[String, Json] = Map([])
  let mut i = 1
  while i < argv.length() {
    let tok = argv[i]
    if str_starts_with(tok, "--") {
      let eq = str_index_of_from(tok, "=", 2)
      if eq >= 0 {
        flags.set(
          slice_str(tok, 2, eq),
          Json::string(slice_str(tok, eq + 1, tok.length())),
        )
      } else if i + 1 < argv.length() && !str_starts_with(argv[i + 1], "--") {
        flags.set(slice_str(tok, 2, tok.length()), Json::string(argv[i + 1]))
        i = i + 1
      } else {
        flags.set(slice_str(tok, 2, tok.length()), Json::string("true"))
      }
    }
    i = i + 1
  }
  let out : Map[String, Json] = Map([])
  out.set("command", Json::string(command))
  out.set("flags", Json::object(flags))
  Json::object(out).stringify()
}

///|
pub fn hm_build_plan_json(input_json : String) -> String {
  let cfg = match parse_json_safe(input_json) {
    Some(Object(m)) => m
    _ => return ci_err("Invalid plan input")
  }
  let all_presets = obj_get_str_array(cfg, "allPresets")
  let all_set : Map[String, Bool] = Map([])
  for p in all_presets {
    all_set.set(p, true)
  }
  let scope = obj_get_str(cfg, "scope", "core")
  let presets_flag = obj_get_str(cfg, "presetsFlag", "")
  let os_flag = obj_get_str(cfg, "osFlag", "")
  let shard_count_raw = obj_get_int(cfg, "shardCount", 4)
  let shard_count = if shard_count_raw > 0 { shard_count_raw } else { 4 }

  let os_list : Array[String] = if os_flag.length() > 0 && os_flag != "all" {
    let out : Array[String] = []
    for s in split_char(os_flag, 0x2C) {
      let t = trim_str(s)
      if t.length() > 0 {
        out.push(t)
      }
    }
    out
  } else {
    ["linux", "macos", "windows"]
  }

  let selected : Array[String] = []
  if presets_flag.length() > 0 {
    for s in split_char(presets_flag, 0x2C) {
      let id = trim_str(s)
      if all_set.get(id) == Some(true) {
        selected.push(id)
      }
    }
  } else if scope == "all" {
    for p in all_presets {
      selected.push(p)
    }
  } else if scope == "core" {
    for id in hm_core_presets() {
      if all_set.get(id) == Some(true) {
        selected.push(id)
      }
    }
  } else if scope == "diff" {
    let changed_files = obj_get_str_array(cfg, "changedFiles")
    let preset_changes = obj_get_str_array(cfg, "presetChanges")
    let mut touches_daemon = false
    for f in changed_files {
      if str_starts_with(
           f,
           "packages/cli-rs/crates/runtime/src/runtime_daemon_harness_",
         ) ||
         f == "packages/cli-rs/crates/runtime/tests/harness_lifecycle_matrix.rs" ||
         f == "scripts/harness-matrix.mjs" {
        touches_daemon = true
        break
      }
    }
    let seen : Map[String, Bool] = Map([])
    for id in preset_changes {
      if seen.get(id) != Some(true) {
        seen.set(id, true)
        selected.push(id)
      }
    }
    if touches_daemon {
      for id in hm_core_presets() {
        if all_set.get(id) == Some(true) && seen.get(id) != Some(true) {
          seen.set(id, true)
          selected.push(id)
        }
      }
    }
  } else {
    return ci_err("Unknown scope: " + scope)
  }

  let matrix : Array[Json] = []
  for target_os in os_list {
    let runner = if target_os == "linux" {
      "ubuntu-24.04"
    } else if target_os == "macos" {
      "macos-26"
    } else if target_os == "windows" {
      "windows-2022"
    } else {
      return ci_err("Unsupported OS target: " + target_os)
    }
    let eff_shards = if target_os == "macos" && shard_count > 2 {
      2
    } else {
      shard_count
    }
    let n = selected.length()
    let max_b = if n > 1 { n } else { 1 }
    let cnt = if eff_shards < max_b { eff_shards } else { max_b }
    let real_cnt = if cnt > 1 { cnt } else { 1 }
    let buckets : Array[Array[String]] = []
    for _k = 0; _k < real_cnt; _k = _k + 1 {
      buckets.push([])
    }
    for idx = 0; idx < n; idx = idx + 1 {
      buckets[idx % real_cnt].push(selected[idx])
    }
    let non_empty : Array[Array[String]] = []
    for b in buckets {
      if b.length() > 0 {
        non_empty.push(b)
      }
    }
    for i = 0; i < non_empty.length(); i = i + 1 {
      let row : Map[String, Json] = Map([])
      row.set("os", Json::string(target_os))
      row.set("runner", Json::string(runner))
      row.set("shard", Json::number((i + 1).to_double()))
      row.set("shardCount", Json::number(non_empty.length().to_double()))
      row.set("presets", Json::string(join_strs(non_empty[i], ",")))
      row.set(
        "scenarios",
        Json::string(if i == 0 { "latest-registries,opencode-stale-db" } else { "" }),
      )
      matrix.push(Json::object(row))
    }
  }
  let payload : Map[String, Json] = Map([])
  payload.set("scope", Json::string(scope))
  payload.set("presetCount", Json::number(selected.length().to_double()))
  payload.set("presets", json_str_array(selected))
  payload.set("os", json_str_array(os_list))
  payload.set("matrix", Json::array(matrix))
  ci_ok(Json::object(payload))
}

///|
fn hm_normalize_os(os_name : String) -> String {
  if os_name == "darwin" {
    "macos"
  } else if os_name == "win32" {
    "windows"
  } else if os_name.length() > 0 {
    os_name
  } else {
    "unknown"
  }
}

///|
fn hm_os_order(os_name : String) -> Int {
  if os_name == "linux" {
    0
  } else if os_name == "macos" {
    1
  } else if os_name == "windows" {
    2
  } else {
    9
  }
}

///|
fn hm_status_cell(action_name : String, rep_opt : Map[String, Json]?) -> String {
  let rep = match rep_opt {
    Some(m) => m
    None => return "—"
  }
  let status = obj_get_str(rep, "status", "")
  if status == "pass" {
    let ver = obj_get_str(rep, "version", "")
    if (action_name == "install" || action_name == "update") && ver.length() > 0 {
      return "✅ " + ver
    }
    let host = obj_get_str(rep, "verificationHost", "")
    if action_name == "login_start" && host.length() > 0 {
      return "✅ " + host
    }
    if action_name == "check" {
      let login = obj_get_str(rep, "login", "")
      return "✅ " + (if login.length() > 0 { login } else { "ok" })
    }
    if action_name == "auto_update" {
      return "✅ on/off"
    }
    if action_name == "uninstall" {
      return "✅ removed"
    }
    return "✅"
  }
  if status == "skip" {
    return "⏭️"
  }
  match rep.get("exitCode") {
    Some(Number(n, ..)) => "❌ (exit " + n.to_int().to_string() + ")"
    _ => "❌"
  }
}

///|
fn hm_escape_md_cell(s : String) -> String {
  let buf = StringBuilder()
  let norm = normalize_lf(s)
  for i = 0; i < norm.length(); i = i + 1 {
    let c = norm.code_unit_at(i).to_int()
    if c == 0x0A {
      buf.write_char(' ')
    } else if c == 0x5C || c == 0x7C {
      buf.write_char('\\')
      buf.write_string(slice_str(norm, i, i + 1))
    } else {
      buf.write_string(slice_str(norm, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn hm_clean_tail(s : String) -> String {
  let buf = StringBuilder()
  let mut prev_ws = false
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_ascii_ws(c) {
      if !prev_ws {
        buf.write_char(' ')
        prev_ws = true
      }
    } else {
      prev_ws = false
      if c == 0x60 {
        buf.write_char('\'')
      } else {
        buf.write_string(slice_str(s, i, i + 1))
      }
    }
  }
  let trimmed = trim_str(buf.to_string())
  if trimmed.length() > 240 {
    slice_str(trimmed, trimmed.length() - 240, trimmed.length())
  } else {
    trimmed
  }
}

///|
pub fn hm_render_matrix_markdown(shard_reports_json : String) -> String {
  let shards = match parse_json_safe(shard_reports_json) {
    Some(Array(a)) => a
    _ => []
  }
  let rows : Array[(String, String, Int, Map[String, Map[String, Json]])] = []
  let scenarios : Array[(String, String, String, String, Int)] = []
  for sh_val in shards {
    let sh = match j_obj(sh_val) {
      Some(m) => m
      None => continue
    }
    let shard_os = obj_get_str(sh, "os", "")
    match sh.get("presets") {
      Some(Array(plist)) =>
        for p_val in plist {
          match j_obj(p_val) {
            Some(pm) => {
              let pid = obj_get_str(pm, "presetId", "")
              let raw_os = obj_get_str(pm, "os", "")
              let os_n = hm_normalize_os(
                if raw_os.length() > 0 { raw_os } else { shard_os },
              )
              let dur = obj_get_int(pm, "durationMs", 0)
              let acts : Map[String, Map[String, Json]] = Map([])
              match pm.get("actions") {
                Some(Object(am)) =>
                  for entry in am {
                    match j_obj(entry.1) {
                      Some(av) => acts.set(entry.0, av)
                      None => ()
                    }
                  }
                _ => ()
              }
              rows.push((pid, os_n, dur, acts))
            }
            None => ()
          }
        }
      _ => ()
    }
    match sh.get("scenarios") {
      Some(Array(slist)) =>
        for s_val in slist {
          match j_obj(s_val) {
            Some(sm) => {
              let raw_os = obj_get_str(sm, "os", "")
              let os_n = hm_normalize_os(
                if raw_os.length() > 0 { raw_os } else { shard_os },
              )
              scenarios.push(
                (
                  obj_get_str(sm, "scenario", ""),
                  os_n,
                  obj_get_str(sm, "status", "fail"),
                  obj_get_str(sm, "summary", ""),
                  obj_get_int(sm, "durationMs", 0),
                ),
              )
            }
            None => ()
          }
        }
      _ => ()
    }
  }

  rows.sort_by(fn(a, b) {
    let c = a.0.compare(b.0)
    if c != 0 { c } else { hm_os_order(a.1) - hm_os_order(b.1) }
  })

  let mut fully_passed = 0
  let mut with_failures = 0
  let mut actions_pass = 0
  let mut actions_fail = 0
  let mut actions_skip = 0
  let by_os : Map[String, (Int, Int, Int)] = Map([])
  let failures : Array[(String, String, String, String, Bool, Int, String)] = []

  for row in rows {
    let (pid, os_n, _, acts) = row
    let (ot, op, of) = by_os.get(os_n).unwrap_or((0, 0, 0))
    let mut row_failed = false
    for entry in acts {
      let (aname, arep) = entry
      let st = obj_get_str(arep, "status", "")
      if st == "pass" {
        actions_pass = actions_pass + 1
      } else if st == "skip" {
        actions_skip = actions_skip + 1
      } else {
        actions_fail = actions_fail + 1
        row_failed = true
        let (has_ec, ec) = match arep.get("exitCode") {
          Some(Number(n, ..)) => (true, n.to_int())
          _ => (false, 0)
        }
        let reason = obj_get_str(arep, "reason", "")
        failures.push(
          (
            pid,
            os_n,
            aname,
            if reason.length() > 0 { reason } else { "failed" },
            has_ec,
            ec,
            obj_get_str(arep, "outputTail", ""),
          ),
        )
      }
    }
    if row_failed {
      with_failures = with_failures + 1
      by_os.set(os_n, (ot + 1, op, of + 1))
    } else {
      fully_passed = fully_passed + 1
      by_os.set(os_n, (ot + 1, op + 1, of))
    }
  }

  let lines : Array[String] = [
    "# Harness Lifecycle Test Matrix Report",
    "",
    "- **Preset × OS cells**: " +
    rows.length().to_string() +
    " (" +
    fully_passed.to_string() +
    " fully green, " +
    with_failures.to_string() +
    " with failures)",
    "- **Action checks**: ✅ " +
    actions_pass.to_string() +
    " pass · ❌ " +
    actions_fail.to_string() +
    " fail · ⏭️ " +
    actions_skip.to_string() +
    " skip",
  ]
  let os_entries : Array[(String, (Int, Int, Int))] = []
  for entry in by_os {
    os_entries.push(entry)
  }
  os_entries.sort_by(fn(a, b) { hm_os_order(a.0) - hm_os_order(b.0) })
  for entry in os_entries {
    let (os_n, (tot, pass, fail)) = entry
    lines.push(
      "- **" +
      os_n +
      "**: " +
      pass.to_string() +
      "/" +
      tot.to_string() +
      " presets fully green (" +
      fail.to_string() +
      " failing)",
    )
  }
  lines.push("")
  lines.push("## Matrix")
  lines.push("")
  lines.push(
    "| Preset | OS | Install & Probe | Check | Login Start | AutoUpdate | Update | Uninstall | Time |",
  )
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | ---: |")
  for row in rows {
    let (pid, os_n, dur, acts) = row
    let secs = ((dur.to_double() / 1000.0) + 0.5).floor().to_int().to_string() +
      "s"
    lines.push(
      "| `" +
      pid +
      "` | " +
      os_n +
      " | " +
      hm_status_cell("install", acts.get("install")) +
      " | " +
      hm_status_cell("check", acts.get("check")) +
      " | " +
      hm_status_cell("login_start", acts.get("login_start")) +
      " | " +
      hm_status_cell("auto_update", acts.get("auto_update")) +
      " | " +
      hm_status_cell("update", acts.get("update")) +
      " | " +
      hm_status_cell("uninstall", acts.get("uninstall")) +
      " | " +
      secs +
      " |",
    )
  }

  if scenarios.length() > 0 {
    lines.push("")
    lines.push("## Specialty Scenarios")
    lines.push("")
    lines.push("| Scenario | OS | Status | Summary | Time |")
    lines.push("| --- | --- | --- | --- | ---: |")
    for sc in scenarios {
      let (name, os_n, status, summary, dur) = sc
      let icon = if status == "pass" {
        "✅"
      } else if status == "skip" {
        "⏭️"
      } else {
        "❌"
      }
      let secs = ((dur.to_double() / 1000.0) + 0.5).floor().to_int().to_string() +
        "s"
      lines.push(
        "| `" +
        name +
        "` | " +
        os_n +
        " | " +
        icon +
        " | " +
        hm_escape_md_cell(summary) +
        " | " +
        secs +
        " |",
      )
    }
  }

  if failures.length() > 0 {
    lines.push("")
    lines.push("## Failure Details")
    lines.push("")
    for f in failures {
      let (pid, os_n, aname, reason, has_ec, ec, tail) = f
      let exit_str = if has_ec { " (exit " + ec.to_string() + ")" } else { "" }
      lines.push(
        "- **`" +
        pid +
        "` (" +
        os_n +
        ") · `" +
        aname +
        "`**" +
        exit_str +
        ": " +
        reason,
      )
      if tail.length() > 0 {
        lines.push("  - tail: `" + hm_clean_tail(tail) + "`")
      }
    }
  }
  join_strs(lines, "\n")
}
