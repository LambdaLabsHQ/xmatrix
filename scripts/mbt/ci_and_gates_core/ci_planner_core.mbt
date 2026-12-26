///|
fn ci_ok(val : Json) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(true))
  obj.set("value", val)
  Json::object(obj).stringify()
}

///|
fn ci_err(msg : String) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(false))
  obj.set("error", Json::string(msg))
  Json::object(obj).stringify()
}

///|
pub fn ci_extract_ring_links_name_json(cargo_lock : String) -> String {
  let lines = split_char(normalize_lf(cargo_lock), 0x0A)
  let mut i = 0
  while i + 2 < lines.length() {
    if trim_str(lines[i]) == "[[package]]" &&
       trim_str(lines[i + 1]) == "name = \"ring\"" {
      let vline = trim_str(lines[i + 2])
      if str_starts_with(vline, "version = \"") && str_ends_with(vline, "\"") {
        let ver = slice_str(vline, 11, vline.length() - 1)
        let buf = StringBuilder()
        buf.write_string("ring_core_")
        for k = 0; k < ver.length(); k = k + 1 {
          let c = ver.code_unit_at(k).to_int()
          if c == 0x2E || c == 0x2D {
            buf.write_char('_')
          } else {
            buf.write_string(slice_str(ver, k, k + 1))
          }
        }
        buf.write_char('_')
        return ci_ok(Json::string(buf.to_string()))
      }
    }
    i = i + 1
  }
  ci_err("packages/cli-rs/Cargo.lock does not resolve ring.")
}

///|
fn ci_quote_win_arg(value : String) -> String {
  let mut needs_quote = false
  for i = 0; i < value.length(); i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if is_ascii_ws(c) ||
       c == 0x22 ||
       c == 0x26 ||
       c == 0x3C ||
       c == 0x3E ||
       c == 0x7C ||
       c == 0x5E {
      needs_quote = true
      break
    }
  }
  if !needs_quote {
    return value
  }
  let buf = StringBuilder()
  buf.write_char('"')
  for i = 0; i < value.length(); i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if c == 0x22 {
      buf.write_string("\"\"")
    } else {
      buf.write_string(slice_str(value, i, i + 1))
    }
  }
  buf.write_char('"')
  buf.to_string()
}

///|
fn ci_is_simple_node_script(script : String) -> Bool {
  if !str_starts_with(script, "node scripts/") {
    return false
  }
  let mut rest = slice_str(script, 13, script.length())
  if str_ends_with(rest, " --check") {
    rest = slice_str(rest, 0, rest.length() - 8)
  }
  if !str_ends_with(rest, ".mjs") {
    return false
  }
  let stem = slice_str(rest, 0, rest.length() - 4)
  if stem.length() == 0 {
    return false
  }
  for i = 0; i < stem.length(); i = i + 1 {
    let c = stem.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn ci_static_check_cmd(
  name : String,
  scripts : Map[String, String],
  node_exec : String,
) -> (String, Array[String]) {
  let script = scripts.get(name).unwrap_or("")
  let has_hook = scripts.contains("pre" + name) || scripts.contains("post" + name)
  if !has_hook && ci_is_simple_node_script(script) {
    let parts = split_char(script, 0x20)
    let args : Array[String] = []
    for i = 1; i < parts.length(); i = i + 1 {
      args.push(parts[i])
    }
    return (node_exec, args)
  }
  ("pnpm", ["run", name])
}

///|
fn ci_turbo_args(
  tasks : Array[String],
  filter : String,
  turbo_cache : Array[String],
) -> Array[String] {
  let args : Array[String] = ["exec", "turbo", "run"]
  for t in tasks {
    args.push(t)
  }
  args.push("--filter=" + filter)
  args.push("--output-logs=new-only")
  for c in turbo_cache {
    args.push(c)
  }
  args
}

///|
fn ci_make_step(
  label : String,
  command : String,
  args : Array[String],
  cwd : String,
  env : Map[String, Json],
  stage_id : String,
  parallel_group : String,
  parallel_lane : String,
) -> Map[String, Json] {
  let s : Map[String, Json] = Map([])
  s.set("label", Json::string(label))
  s.set("command", Json::string(command))
  s.set("args", json_str_array(args))
  if cwd.length() > 0 {
    s.set("cwd", Json::string(cwd))
  }
  if env.length() > 0 {
    s.set("env", Json::object(env))
  }
  if stage_id.length() > 0 {
    s.set("stageId", Json::string(stage_id))
  }
  if parallel_group.length() > 0 {
    s.set("parallelGroup", Json::string(parallel_group))
  }
  if parallel_lane.length() > 0 {
    s.set("parallelLane", Json::string(parallel_lane))
  }
  s
}

///|
fn ci_str_in_array(items : Array[String], target : String) -> Bool {
  for x in items {
    if x == target {
      return true
    }
  }
  false
}

///|
pub fn ci_build_stage_plan_json(input_json : String) -> String {
  let cfg = match parse_json_safe(input_json) {
    Some(Object(m)) => m
    _ => return ci_err("Invalid CI planner input")
  }
  let selected = obj_get_str_array(cfg, "selected")
  let platform = obj_get_str(cfg, "platform", "linux")
  let is_win = platform == "win32"
  let linux_ci = obj_get_bool(cfg, "linuxCi", false)
  let root_dir = obj_get_str(cfg, "rootDir", "")
  let node_exec = obj_get_str(cfg, "nodeExec", "node")
  let cargo = if is_win { "cargo.exe" } else { "cargo" }
  let comspec = obj_get_str(cfg, "comspec", "cmd.exe")
  let android_gradle = obj_get_str(cfg, "androidGradle", "")
  let cli_rs_dir = obj_get_str(cfg, "cliRsDir", "")
  let android_dir = obj_get_str(cfg, "androidDir", "")
  let clippy_win_dir = obj_get_str(cfg, "clippyWindowsTargetDir", "")
  let clippy_dir = obj_get_str(cfg, "clippyTargetDir", "")
  let ring_links = obj_get_str(cfg, "ringLinksName", "")
  let rust_threads = obj_get_str(cfg, "rustTestThreads", "1")
  let playwright_deps_dir = obj_get_str(cfg, "playwrightLinuxDepsDir", "")
  let playwright_shard = obj_get_str(cfg, "playwrightShard", "")
  let playwright_port = obj_get_str(cfg, "playwrightPortBase", "24611")
  let hub_test_shard = obj_get_str(cfg, "hubTestShard", "")
  let node_parallel_group = obj_get_str(cfg, "nodeTestParallelGroup", "node-tests")
  let turbo_cache = obj_get_str_array(cfg, "turboCacheArgs")
  let turbo_cmd = obj_get_str(cfg, "turboCommand", "pnpm")
  let raw_turbo_prefix = obj_get_str_array(cfg, "turboPrefixArgs")
  let turbo_prefix : Array[String] = if raw_turbo_prefix.length() > 0 {
    raw_turbo_prefix
  } else if turbo_cmd == "pnpm" {
    ["exec", "turbo"]
  } else {
    []
  }
  let oxlint_cmd = obj_get_str(cfg, "oxlintCommand", "pnpm")
  let oxlint_args = obj_get_str_array(cfg, "oxlintArgs")

  let scripts_map : Map[String, String] = Map([])
  match cfg.get("scripts") {
    Some(Object(sm)) =>
      for entry in sm {
        match j_str(entry.1) {
          Some(v) => scripts_map.set(entry.0, v)
          None => ()
        }
      }
    _ => ()
  }
  let rust_cache_env : Map[String, Json] = match cfg.get("rustCacheEnv") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let pw_runtime_env : Map[String, Json] = match cfg.get("playwrightRuntimeEnv") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let pw_fixture_env : Map[String, Json] = match cfg.get("playwrightFixtureEnv") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let android_env : Map[String, Json] = match cfg.get("androidEnv") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let active_script_stages : Array[Map[String, Json]] = []
  match cfg.get("activeScriptTestStages") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => active_script_stages.push(m)
          None => ()
        }
      }
    _ => ()
  }

  let mobile_matrix = playwright_shard.length() == 0 ||
    str_starts_with(playwright_shard, "1/")
  let pw_engines : Array[String] = if mobile_matrix {
    ["chromium", "webkit"]
  } else {
    ["chromium"]
  }

  let hub_build_args : Array[String] = [
    "exec", "turbo", "run", "build", "--filter=@xmatrix/hub^...",
    "--filter=@xmatrix/billing-official", "--output-logs=new-only",
  ]
  for c in turbo_cache {
    hub_build_args.push(c)
  }
  let hub_workspace_build = ci_make_step(
    "Build Hub workspace dependencies",
    "pnpm",
    hub_build_args,
    "",
    Map([]),
    "",
    "",
    "",
  )
  let hub_render_config = ci_make_step(
    "Render the CI Hub deployment config",
    node_exec,
    ["scripts/deploy-config.mjs", "render", "ci", "hub"],
    "",
    Map([]),
    "",
    "",
    "",
  )
  let hub_typecheck = ci_make_step(
    "Typecheck hub and check Hub/DB single-writer capability ports",
    node_exec,
    ["scripts/check-hub-db-write-ports.mjs", "--typecheck"],
    "",
    Map([]),
    "",
    "hub-checks",
    "typecheck",
  )
  let hub_bundle = ci_make_step(
    "Bundle hub for deploy",
    "pnpm",
    [
      "--dir", "packages/hub", "exec", "wrangler", "deploy", "--dry-run",
      "--config", "wrangler.generated.ci.toml",
    ],
    "",
    Map([]),
    "",
    "hub-checks",
    "bundle",
  )
  let hub_test = ci_make_step(
    "Test hub",
    "pnpm",
    ["--filter", "@xmatrix/hub", "test:ci"],
    "",
    Map([]),
    "",
    "hub-checks",
    "test",
  )

  let rust_test_env : Map[String, Json] = Map([])
  for entry in rust_cache_env {
    rust_test_env.set(entry.0, entry.1)
  }
  rust_test_env.set("RUST_TEST_THREADS", Json::string(rust_threads))

  let rust_cli_test = ci_make_step(
    "Test Rust CLI",
    cargo,
    ["test"],
    cli_rs_dir,
    rust_test_env,
    "",
    "",
    "",
  )
  let rust_cli_nextest = ci_make_step(
    "Test Rust CLI (nextest)",
    cargo,
    ["nextest", "run", "--no-fail-fast", "--test-threads", rust_threads],
    cli_rs_dir,
    rust_cache_env,
    "",
    "",
    "",
  )
  let rust_cli_doctest = ci_make_step(
    "Test Rust CLI doctests",
    cargo,
    ["test", "--doc"],
    cli_rs_dir,
    rust_test_env,
    "",
    "",
    "",
  )
  let rust_clippy = ci_make_step(
    "Check Clippy (-D warnings)",
    cargo,
    ["clippy", "--workspace", "--all-targets", "--locked", "--", "-D", "warnings"],
    cli_rs_dir,
    rust_cache_env,
    "",
    "",
    "",
  )
  let win_target = "x86_64-pc-windows-msvc"
  let clippy_win_env : Map[String, Json] = Map([])
  for entry in rust_cache_env {
    clippy_win_env.set(entry.0, entry.1)
  }
  clippy_win_env.set("CARGO_TARGET_DIR", Json::string(clippy_win_dir))
  let rust_clippy_windows = ci_make_step(
    "Check Clippy for " + win_target + " (-D warnings)",
    cargo,
    [
      "clippy",
      "--workspace",
      "--all-targets",
      "--locked",
      "--target",
      win_target,
      "--config",
      "target." + win_target + "." + ring_links + ".rustc-link-lib=[]",
      "--",
      "-D",
      "warnings",
    ],
    cli_rs_dir,
    clippy_win_env,
    "",
    "",
    "",
  )
  let clippy_beside_env : Map[String, Json] = Map([])
  for entry in rust_cache_env {
    clippy_beside_env.set(entry.0, entry.1)
  }
  clippy_beside_env.set("CARGO_TARGET_DIR", Json::string(clippy_dir))
  let rust_cli_test_build = ci_make_step(
    "Build Rust CLI tests",
    cargo,
    ["test", "--no-run"],
    cli_rs_dir,
    rust_test_env,
    "",
    "",
    "",
  )
  let rust_clippy_beside = ci_make_step(
    "Check Clippy (-D warnings)",
    cargo,
    ["clippy", "--workspace", "--all-targets", "--locked", "--", "-D", "warnings"],
    cli_rs_dir,
    clippy_beside_env,
    "",
    "rust-cli",
    "clippy",
  )
  let rust_clippy_win_beside = ci_make_step(
    "Check Clippy for " + win_target + " (-D warnings)",
    cargo,
    [
      "clippy",
      "--workspace",
      "--all-targets",
      "--locked",
      "--target",
      win_target,
      "--config",
      "target." + win_target + "." + ring_links + ".rustc-link-lib=[]",
      "--",
      "-D",
      "warnings",
    ],
    cli_rs_dir,
    clippy_win_env,
    "",
    "rust-cli",
    "clippy",
  )
  let rust_cli_test_beside = ci_make_step(
    "Test Rust CLI",
    cargo,
    ["test"],
    cli_rs_dir,
    rust_test_env,
    "",
    "rust-cli",
    "test",
  )

  let has_web_part = ci_str_in_array(selected, "web")
  let web_build_tasks : Array[String] = if has_web_part {
    ["test:ci", "check:ci", "e2e:build"]
  } else {
    ["e2e:build"]
  }
  let web_build_args : Array[String] = ["scripts/web-build-cache.mjs", "--", "pnpm"]
  for a in ci_turbo_args(web_build_tasks, "@xmatrix/web", turbo_cache) {
    web_build_args.push(a)
  }
  let web_build_step = ci_make_step(
    if has_web_part { "Test and build web" } else { "Build web" },
    node_exec,
    web_build_args,
    "",
    Map([]),
    "web-production-build",
    "",
    "",
  )
  let web_handoff_step = ci_make_step(
    "Verify isolated Web deployment",
    node_exec,
    ["scripts/check-web-handoff.mjs"],
    "",
    Map([]),
    "web-handoff-check",
    "",
    "",
  )

  let node_build_args : Array[String] = []
  for a in turbo_prefix {
    node_build_args.push(a)
  }
  for a in [
    "run", "build", "--filter=@xmatrix/protocol",
    "--filter=@xmatrix/billing-official", "--output-logs=new-only",
  ] {
    node_build_args.push(a)
  }
  for c in turbo_cache {
    node_build_args.push(c)
  }
  let node_build_stage = ci_make_step(
    "Build protocol and billing for executable evidence",
    turbo_cmd,
    node_build_args,
    "",
    Map([]),
    "node-build",
    "",
    "",
  )
  let node_checks_build_args : Array[String] = []
  for a in turbo_prefix {
    node_checks_build_args.push(a)
  }
  for a in [
    "run", "build", "--filter=@xmatrix/protocol",
    "--filter=@xmatrix/billing-official", "--filter=@xmatrix/db",
    "--output-logs=new-only",
  ] {
    node_checks_build_args.push(a)
  }
  for c in turbo_cache {
    node_checks_build_args.push(c)
  }
  let node_checks_build_stage = ci_make_step(
    "Build protocol, billing, and database for executable evidence",
    turbo_cmd,
    node_checks_build_args,
    "",
    Map([]),
    "node-checks-build",
    "",
    "",
  )
  let node_checks_turbo_args : Array[String] = []
  for a in turbo_prefix {
    node_checks_turbo_args.push(a)
  }
  for a in [
    "run",
    "@xmatrix/core-mbt#moon:check",
    "@xmatrix/protocol#test",
    "@xmatrix/db#test:unit",
    "@xmatrix/chrome-extension#test",
    "--output-logs=new-only",
  ] {
    node_checks_turbo_args.push(a)
  }
  for c in turbo_cache {
    node_checks_turbo_args.push(c)
  }

  let node_checks_steps : Array[Map[String, Json]] = [
    node_checks_build_stage,
    ci_make_step(
      "Verify MoonBit core, protocol, PostgreSQL unit, and Chrome extension",
      turbo_cmd,
      node_checks_turbo_args,
      "",
      Map([]),
      "",
      node_parallel_group,
      "node-turbo-suite",
    ),
    ci_make_step(
      "Test the default billing policy",
      node_exec,
      ["--test", "packages/billing/test/**/*.test.mjs"],
      "",
      Map([]),
      "",
      node_parallel_group,
      "billing-and-migrations",
    ),
    ci_make_step(
      "Check PostgreSQL migrations",
      node_exec,
      ["packages/db/scripts/migrate.mjs", "check"],
      "",
      Map([]),
      "",
      node_parallel_group,
      "billing-and-migrations",
    ),
    ci_make_step(
      "Check formal verification coverage ratchet (Z3 non-vacuity, COI, wiring)",
      node_exec,
      ["scripts/formal-coverage.mjs", "--check-ratchet"],
      "",
      Map([]),
      "",
      node_parallel_group,
      "formal-coverage-check",
    ),
  ]
  for st in active_script_stages {
    node_checks_steps.push(st)
  }

  let static_specs : Array[(String, String, String)] = [
    ("Check dependency reachability", "check:reachability", "reachability-check"),
    ("Check unused imports", "check:unused-imports", "static-guards-a"),
    ("Check problem-surface bare-code boundaries", "check:problem-surface", "static-guards-a"),
    ("Check structural AST guardrails (ast-grep)", "check:ast-grep", "static-guards-a"),
    ("Check declarative control invariants", "check:declarative-controls", "static-guards-a"),
    ("Check module boundaries & acyclicity", "check:module-boundaries", "static-guards-b"),
    ("Check offline PostgreSQL SQL schema integrity", "check:db-sql-schema", "static-guards-b"),
    ("Check pinned Agent command catalogs", "catalogs:check", "static-guards-b"),
    ("Check unidirectional IFC-DSL zero-drift", "check:ifc-dsl", "static-guards-b"),
    ("Check duplicate CSS rules", "check:css-duplicate-rules", "static-guards-b"),
    ("Check PostgreSQL migration DDL safety (squawk)", "check:sql-migrations", "static-guards-b"),
    ("Check source line limit (≤5000)", "check:line-limit", "static-guards-b"),
    ("Check lifecycle shape budget", "check:lifecycle", "static-guards-b"),
    ("Check Live Document de-messaging boundaries", "check:live-doc", "static-guards-b"),
    ("Check formal verification hygiene", "check:formal-hygiene", "static-guards-b"),
  ]
  let dup_cmd = ci_static_check_cmd("check:duplicates", scripts_map, node_exec)
  let dup_steps : Array[Map[String, Json]] = [
    node_build_stage,
    ci_make_step(
      "Check duplicated code",
      dup_cmd.0,
      dup_cmd.1,
      "",
      Map([]),
      "",
      node_parallel_group,
      "duplicates",
    ),
    ci_make_step(
      "Check Oxlint (--type-aware --deny-warnings)",
      oxlint_cmd,
      oxlint_args,
      "",
      Map([]),
      "",
      node_parallel_group,
      "oxlint",
    ),
  ]
  for spec in static_specs {
    let (lbl, sname, lane) = spec
    let cmd = ci_static_check_cmd(sname, scripts_map, node_exec)
    dup_steps.push(
      ci_make_step(lbl, cmd.0, cmd.1, "", Map([]), "", node_parallel_group, lane),
    )
    if sname == "check:db-sql-schema" {
      dup_steps.push(
        ci_make_step(
          "Check synchronized versions",
          node_exec,
          ["scripts/version.mjs", "check"],
          "",
          Map([]),
          "",
          node_parallel_group,
          "static-guards-b",
        ),
      )
    } else if sname == "check:ifc-dsl" {
      dup_steps.push(
        ci_make_step(
          "Check pinned Google Play API operation catalog",
          node_exec,
          ["scripts/google-play-discovery.mjs", "--check"],
          "",
          Map([]),
          "",
          node_parallel_group,
          "static-guards-b",
        ),
      )
    } else if sname == "check:css-duplicate-rules" {
      dup_steps.push(
        ci_make_step(
          "Check pinned Apple API types and operation catalog",
          node_exec,
          ["scripts/app-store-connect-openapi.mjs", "--check"],
          "",
          Map([]),
          "",
          node_parallel_group,
          "static-guards-b",
        ),
      )
      dup_steps.push(
        ci_make_step(
          "Check pinned X Ads API v12 operation catalog",
          node_exec,
          ["scripts/x-ads-spec.mjs", "--check"],
          "",
          Map([]),
          "",
          node_parallel_group,
          "static-guards-b",
        ),
      )
    }
  }

  // Browser stages
  let pw_install_args : Array[String] = [
    "--filter", "@xmatrix/web", "exec", "playwright", "install",
  ]
  for e in pw_engines {
    pw_install_args.push(e)
  }
  let web_browser_steps : Array[Map[String, Json]] = [
    ci_make_step(
      "Install Playwright " + join_strs(pw_engines, " and "),
      "pnpm",
      pw_install_args,
      "",
      Map([]),
      "",
      "",
      "",
    ),
  ]
  if linux_ci {
    let deps_args : Array[String] = [
      "scripts/playwright-linux-deps.mjs", playwright_deps_dir,
    ]
    for e in pw_engines {
      deps_args.push(e)
    }
    web_browser_steps.push(
      ci_make_step(
        "Prepare Playwright Linux dependencies",
        node_exec,
        deps_args,
        "",
        Map([]),
        "",
        "",
        "",
      ),
    )
  }
  web_browser_steps.push(web_build_step)
  if mobile_matrix {
    let mob_env : Map[String, Json] = Map([])
    for entry in pw_runtime_env {
      mob_env.set(entry.0, entry.1)
    }
    mob_env.set("XMATRIX_REQUIRE_MOBILE_BROWSERS", Json::string("1"))
    web_browser_steps.push(
      ci_make_step(
        "Verify mobile editing on Chromium and WebKit",
        node_exec,
        [
          "--test",
          "--test-name-pattern=Mobile input contract|Android Process/229",
          "scripts/unidirectional-ifc-redteam.test.mjs",
        ],
        "",
        mob_env,
        "",
        "",
        "",
      ),
    )
  }
  let br_env : Map[String, Json] = Map([])
  for entry in pw_runtime_env {
    br_env.set(entry.0, entry.1)
  }
  for entry in pw_fixture_env {
    br_env.set(entry.0, entry.1)
  }
  br_env.set("CI", Json::string("1"))
  br_env.set("PLAYWRIGHT_PORT", Json::string(playwright_port))
  br_env.set("PLAYWRIGHT_PREBUILT", Json::string("1"))
  let (br_label, br_extra) : (String, Array[String]) = if playwright_shard.length() == 0 {
    ("Test browser projects", [])
  } else if playwright_shard == "performance" {
    ("Test the browser performance budget", ["--project=performance", "--no-deps"])
  } else if playwright_shard == "channel-visible" {
    (
      "Test the channel loading visibility baseline",
      [
        "--project=performance",
        "--no-deps",
        "e2e/channel-visible-performance.spec.ts",
      ],
    )
  } else {
    (
      "Test functional browser projects (shard " + playwright_shard + ")",
      ["--project=web", "--project=mock-app", "--shard=" + playwright_shard],
    )
  }
  let br_args : Array[String] = ["--filter", "@xmatrix/web", "test:e2e:ci"]
  for a in br_extra {
    br_args.push(a)
  }
  web_browser_steps.push(
    ci_make_step(br_label, "pnpm", br_args, "", br_env, "", "", ""),
  )

  let hub_pkg_env : Map[String, Json] = Map([])
  hub_pkg_env.set("XMATRIX_HUB_SUITE_PART", Json::string("packages"))
  let hub_files_env : Map[String, Json] = Map([])
  hub_files_env.set("XMATRIX_HUB_SUITE_PART", Json::string("files"))

  let partitions : Map[String, Array[Map[String, Json]]] = Map([])
  partitions.set("node-checks", node_checks_steps)
  partitions.set("web", [web_build_step, web_handoff_step])
  partitions.set("web-unit", [
    ci_make_step(
      "Test web",
      "pnpm",
      ci_turbo_args(["test:ci"], "@xmatrix/web", turbo_cache),
      "",
      Map([]),
      "",
      "",
      "",
    ),
  ])
  partitions.set("web-build", [web_build_step, web_handoff_step])
  partitions.set("web-check", [
    ci_make_step(
      "Typecheck and lint web",
      "pnpm",
      ci_turbo_args(["check:ci"], "@xmatrix/web", turbo_cache),
      "",
      Map([]),
      "",
      "",
      "",
    ),
  ])
  partitions.set("web-browser", web_browser_steps)
  partitions.set("hub", [
    hub_workspace_build, hub_render_config, hub_typecheck, hub_test, hub_bundle,
  ])
  partitions.set("hub-static", [
    hub_workspace_build,
    hub_render_config,
    hub_typecheck,
    ci_make_step(
      "Test PostgreSQL workspace packages",
      "pnpm",
      ["--filter", "@xmatrix/hub", "test:ci"],
      "",
      hub_pkg_env,
      "",
      "hub-checks",
      "test",
    ),
    hub_bundle,
  ])
  partitions.set("hub-typecheck", [
    hub_workspace_build, hub_render_config, hub_typecheck, hub_bundle,
  ])
  partitions.set("hub-packages", [
    ci_make_step(
      "Test PostgreSQL workspace packages",
      "pnpm",
      ["--filter", "@xmatrix/hub", "test:ci"],
      "",
      hub_pkg_env,
      "",
      "",
      "",
    ),
  ])
  partitions.set("hub-files", [
    ci_make_step(
      "Test hub files" +
      (if hub_test_shard.length() > 0 { " (shard " + hub_test_shard + ")" } else { "" }),
      "pnpm",
      ["--filter", "@xmatrix/hub", "test:ci"],
      "",
      hub_files_env,
      "",
      "",
      "",
    ),
  ])
  partitions.set("desktop", [
    ci_make_step(
      "Test and build desktop",
      "pnpm",
      ci_turbo_args(["test", "build"], "@xmatrix/desktop", turbo_cache),
      "",
      Map([]),
      "",
      "",
      "",
    ),
  ])
  partitions.set("android", [
    ci_make_step(
      "Test and lint Android",
      if is_win { comspec } else { android_gradle },
      if is_win {
        [
          "/d", "/c", android_gradle, ":app:testDebugUnitTest", ":app:lintDebug",
          "--stacktrace",
        ]
      } else {
        [":app:testDebugUnitTest", ":app:lintDebug", "--stacktrace"]
      },
      android_dir,
      android_env,
      "",
      "",
      "",
    ),
  ])
  partitions.set("rust-cli", [
    rust_cli_test_build,
    rust_clippy_beside,
    rust_clippy_win_beside,
    rust_cli_test_beside,
  ])
  partitions.set("rust-clippy-linux", [rust_clippy])
  partitions.set("rust-clippy-windows", [rust_clippy_windows])
  partitions.set("rust-clippy", [
    ci_make_step(
      "Check Clippy (-D warnings)",
      cargo,
      ["clippy", "--workspace", "--all-targets", "--locked", "--", "-D", "warnings"],
      cli_rs_dir,
      rust_cache_env,
      "",
      "rust-clippy",
      "linux",
    ),
    ci_make_step(
      "Check Clippy for " + win_target + " (-D warnings)",
      cargo,
      [
        "clippy",
        "--workspace",
        "--all-targets",
        "--locked",
        "--target",
        win_target,
        "--config",
        "target." + win_target + "." + ring_links + ".rustc-link-lib=[]",
        "--",
        "-D",
        "warnings",
      ],
      cli_rs_dir,
      clippy_win_env,
      "",
      "rust-clippy",
      "windows",
    ),
  ])
  partitions.set("duplicates", dup_steps)
  partitions.set("rust-cli-windows", [rust_cli_nextest, rust_cli_doctest])

  let valid_names : Array[String] = []
  for entry in partitions {
    valid_names.push(entry.0)
  }
  for p in selected {
    if !partitions.contains(p) {
      return ci_err(
        "Unknown partition '" +
        p +
        "'. Expected one of: " +
        join_strs(valid_names, ", ") +
        ".",
      )
    }
  }

  let seen_stage_ids : Map[String, Bool] = Map([])
  let final_stages : Array[Json] = []
  for p in selected {
    let steps = partitions.get(p).unwrap_or([])
    for step in steps {
      let sid = obj_get_str(step, "stageId", "")
      if sid.length() > 0 {
        if seen_stage_ids.get(sid) == Some(true) {
          continue
        }
        seen_stage_ids.set(sid, true)
      }
      let raw_cmd = obj_get_str(step, "command", "")
      let raw_args = obj_get_str_array(step, "args")
      let (cmd, args) = if is_win && raw_cmd == "pnpm" {
        let quoted : Array[String] = [ci_quote_win_arg(raw_cmd)]
        for a in raw_args {
          quoted.push(ci_quote_win_arg(a))
        }
        (comspec, ["/d", "/s", "/c", join_strs(quoted, " ")])
      } else {
        (raw_cmd, raw_args)
      }
      let out_step : Map[String, Json] = Map([])
      out_step.set("label", Json::string(p + ": " + obj_get_str(step, "label", "")))
      out_step.set("command", Json::string(cmd))
      out_step.set("args", json_str_array(args))
      let cwd = obj_get_str(step, "cwd", "")
      out_step.set("cwd", Json::string(if cwd.length() > 0 { cwd } else { root_dir }))
      match step.get("env") {
        Some(Object(em)) => out_step.set("env", Json::object(em))
        _ => ()
      }
      let pg = obj_get_str(step, "parallelGroup", "")
      if pg.length() > 0 {
        out_step.set("parallelGroup", Json::string(pg))
      }
      let pl = obj_get_str(step, "parallelLane", "")
      if pl.length() > 0 {
        out_step.set("parallelLane", Json::string(pl))
      }
      final_stages.push(Json::object(out_step))
    }
  }
  let _ = rust_cli_test
  ci_ok(Json::array(final_stages))
}
