///|
test "shared helpers cover trimming, slicing, parsing, sorting, json" {
  assert_eq(normalize_lf("a\r\nb\rc"), "a\nb\rc")
  assert_eq(trim_str("  \t\r\nhello \n"), "hello")
  assert_eq(trim_str("   "), "")
  assert_eq(to_lower_ascii("AbC-123"), "abc-123")
  assert_eq(to_upper_ascii("aBc-123"), "ABC-123")
  assert_true(str_starts_with("hello", "he"))
  assert_false(str_starts_with("he", "hello"))
  assert_true(str_ends_with("hello", "lo"))
  assert_false(str_ends_with("lo", "hello"))
  assert_eq(str_index_of_from("abcabc", "bc", 0), 1)
  assert_eq(str_index_of_from("abcabc", "bc", 2), 4)
  assert_eq(str_index_of_from("abc", "", 1), 1)
  assert_eq(str_index_of_from("abc", "zz", 0), -1)
  assert_true(str_contains("foobar", "oba"))
  assert_false(str_contains("foobar", "xyz"))
  assert_eq(slice_str("abcdef", 1, 4), "bcd")
  assert_eq(slice_str("abcdef", 4, 2), "")
  assert_eq(split_char("a,b,c", 0x2C).length(), 3)
  assert_eq(join_strs(["x", "y", "z"], "-"), "x-y-z")
  assert_eq(join_strs([], "-"), "")
  assert_eq(parse_nonneg_int("42"), 42)
  assert_eq(parse_nonneg_int(""), -1)
  assert_eq(parse_nonneg_int("12a"), -1)
  assert_true(is_ascii_alpha(0x41) && is_ascii_alpha(0x61) && !is_ascii_alpha(0x30))
  assert_true(is_hex_lower_or_digit(0x61) && is_hex_lower_or_digit(0x39) && !is_hex_lower_or_digit(0x67))
  assert_true(is_hex_char(0x46) && !is_hex_char(0x5A))
  assert_true(is_ident_start(0x5F) && is_ident_part(0x30))
  let sorted = sort_strings(["c", "a", "b", "a"])
  assert_eq(join_strs(sorted, ","), "a,a,b,c")
  assert_eq(round_pct_ratio(1, 3), 33.3)
  assert_eq(round_pct_ratio(0, 0), 0.0)
  assert_eq(round_pct_default(0, 0, 0.0), 0.0)
  assert_eq(strip_line_and_block_comments("a // b\n/* c */ d"), "a \n d")
  assert_eq(find_matching_delim("a(b(c))d", 1, 0x28, 0x29), 6)
  assert_eq(find_matching_delim("a(\"x)\")", 1, 0x28, 0x29), 6)
  assert_true(has_word("foo bar_1 baz", "bar_1"))
  assert_false(has_word("foobar", "bar"))
  assert_eq(count_word_occurrences("x + x * xx", "x"), 2)
  assert_eq(count_lines_before("a\nb\nc", 4), 3)
  assert_true(parse_json_safe("{bad") is None)
  let obj_json = "{\"s\":\"hi\",\"i\":5,\"b\":true,\"arr\":[\"x\",1]}"
  match parse_json_safe(obj_json) {
    Some(Object(m)) => {
      assert_eq(obj_get_str(m, "s", "d"), "hi")
      assert_eq(obj_get_str(m, "missing", "d"), "d")
      assert_eq(obj_get_int(m, "i", 0), 5)
      assert_eq(obj_get_int(m, "missing", 9), 9)
      assert_true(obj_get_bool(m, "b", false))
      assert_false(obj_get_bool(m, "missing", false))
      assert_eq(obj_get_str_array(m, "arr").length(), 1)
      assert_eq(obj_get_str_array(m, "missing").length(), 0)
    }
    _ => assert_true(false)
  }
  assert_true(j_str(Json::number(1.0)) is None)
  assert_true(j_num(Json::string("x")) is None)
  assert_true(j_bool(Json::string("x")) is None)
  assert_true(j_arr(Json::string("x")) is None)
  assert_true(j_obj(Json::string("x")) is None)
}

///|
test "ci_planner_core extracts ring links and builds stage plans across partitions" {
  let lock = "[[package]]\nname = \"other\"\nversion = \"1.0.0\"\n\n[[package]]\nname = \"ring\"\nversion = \"0.17.8-rc.1\"\n"
  assert_true(str_contains(ci_extract_ring_links_name_json(lock), "ring_core_0_17_8_rc_1_"))
  assert_true(str_contains(ci_extract_ring_links_name_json("empty"), "\"ok\":false"))
  assert_true(str_contains(ci_build_stage_plan_json("bad"), "\"ok\":false"))
  let base_cfg =
    #|{
    #|  "selected": ["node-checks","duplicates","web","web-unit","web-build","web-check","web-browser","hub","hub-static","hub-typecheck","hub-packages","hub-files","desktop","android","rust-cli","rust-clippy-linux","rust-clippy-windows","rust-clippy","rust-cli-windows"],
    #|  "platform": "linux",
    #|  "linuxCi": true,
    #|  "rootDir": "/repo",
    #|  "nodeExec": "node",
    #|  "comspec": "cmd.exe",
    #|  "androidGradle": "/repo/apps/android/gradlew",
    #|  "cliRsDir": "/repo/packages/cli-rs",
    #|  "androidDir": "/repo/apps/android",
    #|  "clippyWindowsTargetDir": "/t/win",
    #|  "clippyTargetDir": "/t/clippy",
    #|  "ringLinksName": "ring_core_0_17_8_",
    #|  "rustTestThreads": "4",
    #|  "rustCacheEnv": {"CARGO_HOME": "/c"},
    #|  "playwrightLinuxDepsDir": "/deps",
    #|  "playwrightShard": "",
    #|  "playwrightPortBase": "24611",
    #|  "playwrightRuntimeEnv": {"LD_LIBRARY_PATH": "/lib"},
    #|  "playwrightFixtureEnv": {"FIX": "1"},
    #|  "hubTestShard": "1/2",
    #|  "nodeTestParallelGroup": "ng",
    #|  "turboCacheArgs": ["--remote-only"],
    #|  "androidEnv": {"JAVA_HOME": "/jdk"},
    #|  "scripts": {
    #|    "check:duplicates": "node scripts/check-duplicates.mjs",
    #|    "check:ifc-dsl": "node scripts/compile-ifc-dsl.mjs --check",
    #|    "check:reachability": "node scripts/bad_name!.mjs",
    #|    "check:unused-imports": "node scripts/.mjs",
    #|    "check:line-limit": "pnpm run other",
    #|    "precheck:duplicates": "echo pre"
    #|  },
    #|  "oxlintCommand": "node",
    #|  "oxlintArgs": ["oxlint"],
    #|  "activeScriptTestStages": [{"label":"Script tests","command":"node","args":["--test"],"parallelGroup":"ng","parallelLane":"scripts"}]
    #|}
  let res1 = ci_build_stage_plan_json(base_cfg)
  assert_true(str_contains(res1, "\"ok\":true"))
  assert_true(str_contains(res1, "@xmatrix/core-mbt#moon:check"))
  assert_true(str_contains(res1, "@xmatrix/chrome-extension#test"))
  assert_true(str_contains(res1, "packages/billing/test/**/*.test.mjs"))
  let direct_turbo_cfg = "{\"selected\":[\"node-checks\"],\"nodeExec\":\"node\",\"turboCommand\":\"node\",\"turboPrefixArgs\":[\"/repo/turbo\"],\"turboCacheArgs\":[\"--cache-dir=/c\"]}"
  let direct_turbo_res = ci_build_stage_plan_json(direct_turbo_cfg)
  assert_true(str_contains(direct_turbo_res, "\"command\":\"node\""))
  assert_true(str_contains(direct_turbo_res, "\"/repo/turbo\""))
  let custom_cmd_cfg = "{\"selected\":[\"node-checks\"],\"turboCommand\":\"turbo\"}"
  assert_true(str_contains(ci_build_stage_plan_json(custom_cmd_cfg), "\"command\":\"turbo\""))
  // Windows + shards + unknown partition
  let win_cfg =
    #|{
    #|  "selected": ["web-browser","android","hub-files"],
    #|  "platform": "win32",
    #|  "linuxCi": false,
    #|  "rootDir": "C:\\repo",
    #|  "playwrightShard": "channel-visible",
    #|  "scripts": {"check:unused-imports": "node scripts/check-unused-imports.mjs"},
    #|  "turboCacheArgs": ["--token=\"a b\""]
    #|}
  assert_true(str_contains(ci_build_stage_plan_json(win_cfg), "\"ok\":true"))
  let perf_cfg = "{\"selected\":[\"web-browser\"],\"playwrightShard\":\"performance\"}"
  assert_true(str_contains(ci_build_stage_plan_json(perf_cfg), "--project=performance"))
  let shard_cfg = "{\"selected\":[\"web-browser\"],\"playwrightShard\":\"2/4\"}"
  assert_true(str_contains(ci_build_stage_plan_json(shard_cfg), "--shard=2/4"))
  let bad_cfg = "{\"selected\":[\"no-such-partition\"]}"
  assert_true(str_contains(ci_build_stage_plan_json(bad_cfg), "Unknown partition"))
}

///|
test "publish_github_release_core covers path normalization, retries, curl parsing, and env config" {
  assert_eq(pgr_normalize_asset_path("/c/foo/bar", false), "/c/foo/bar")
  assert_eq(pgr_normalize_asset_path("/c/foo/bar", true), "C:/foo/bar")
  assert_eq(pgr_normalize_asset_path("/c", true), "C:")
  assert_eq(pgr_normalize_asset_path("/1/foo", true), "/1/foo")
  assert_true(pgr_is_update_manifest_asset("latest.yml"))
  assert_true(pgr_is_update_manifest_asset("latest-mac.YAML"))
  assert_false(pgr_is_update_manifest_asset("latest.txt"))
  assert_false(pgr_is_update_manifest_asset("other.yml"))
  assert_false(pgr_is_update_manifest_asset("latest-.yml"))
  assert_false(pgr_is_update_manifest_asset("latest-mac_x.yml"))
  assert_true(pgr_should_retry_status(429))
  assert_true(pgr_should_retry_status(503))
  assert_false(pgr_should_retry_status(404))
  assert_true(pgr_should_retry_error(true, "", "", false, ""))
  assert_true(pgr_should_retry_error(false, "AbortError", "", false, ""))
  assert_true(pgr_should_retry_error(false, "", "ECONNRESET", false, ""))
  assert_true(pgr_should_retry_error(false, "", "", true, "Fetch Failed"))
  assert_false(pgr_should_retry_error(false, "Error", "ENOENT", false, "nope"))
  assert_true(str_contains(pgr_parse_curl_status_response_json("{\"a\":1}\n200"), "\"ok\":true"))
  assert_true(str_contains(pgr_parse_curl_status_response_json("body\n204"), "\"text\":\"\""))
  assert_true(str_contains(pgr_parse_curl_status_response_json("200"), "\"status\":200"))
  assert_true(str_contains(pgr_parse_curl_status_response_json("body\nnotnum"), "\"ok\":false"))
  let curl_args = pgr_build_curl_api_args_json("https://api.github.com", "POST", 0, "{\"Accept\":\"application/json\",\"Empty\":\"\"}", true, "{\"x\":1}")
  assert_true(str_contains(curl_args, "--data-raw"))
  assert_true(str_contains(curl_args, "Accept: application/json"))
  let curl_args2 = pgr_build_curl_api_args_json("https://api.github.com", "GET", 30, "bad", false, "")
  assert_true(str_contains(curl_args2, "30"))
  assert_true(pgr_is_already_exists_422(422, "already_exists"))
  assert_true(pgr_is_already_exists_422(422, "Already Exists"))
  assert_false(pgr_is_already_exists_422(400, "already_exists"))
  let missing = pgr_find_missing_assets(["a.zip", "b.zip"], ["a.zip"])
  assert_eq(missing.length(), 1)
  assert_eq(missing[0], "b.zip")
  assert_true(str_contains(pgr_parse_env_config_json("bad", false, false), "\"ok\":false"))
  assert_true(str_contains(pgr_parse_env_config_json("{\"GITHUB_REPOSITORY\":\"o/r\"}", false, false), "GITHUB_SHA"))
  let base_env = "{\"GITHUB_REPOSITORY\":\"o/r\",\"GITHUB_SHA\":\"abc\",\"GITHUB_TOKEN\":\"tok\",\"RELEASE_TAG\":\"v1.0.0\",\"RELEASE_TITLE\":\"t\",\"RELEASE_NOTES\":\"n\",\"RELEASE_PRERELEASE\":\"false\""
  assert_true(str_contains(pgr_parse_env_config_json(base_env + "}", false, false), "RELEASE_ASSETS"))
  assert_true(str_contains(pgr_parse_env_config_json(base_env + ",\"RELEASE_ALLOW_EMPTY_ASSETS\":\"true\",\"RELEASE_FORCE_TAG\":\"true\"}", false, true), "RELEASE_FORCE_TAG"))
  assert_true(str_contains(pgr_parse_env_config_json(base_env + ",\"RELEASE_ALLOW_EMPTY_ASSETS\":\"true\",\"RELEASE_DELETE_ASSET_NAMES\":\"old.zip\"}", false, true), "RELEASE_DELETE_ASSET_NAMES"))
  let good_env = base_env + ",\"RELEASE_ASSETS\":\"/c/a.zip\\n\\n/d/b.zip\",\"RELEASE_REQUIRED_ASSET_NAMES\":\"a.zip\\n\",\"RELEASE_DELETE_ASSET_NAMES\":\"x.zip\",\"RELEASE_TRANSACTION_ID\":\"tx1\",\"RELEASE_UPDATE_METADATA\":\"true\",\"RELEASE_PUBLISH_AFTER_UPLOAD\":\"true\"}"
  assert_true(str_contains(pgr_parse_env_config_json(good_env, true, false), "\"ok\":true"))
}

///|
test "server_beta_deploy_core covers scope, ledger, tag, receipt, sentry, race, notes, summary" {
  assert_true(str_contains(sbd_parse_server_beta_scope_json("web, hub"), "\"hub\",\"web\""))
  assert_true(str_contains(sbd_parse_server_beta_scope_json("hub,hub"), "\"ok\":false"))
  assert_true(str_contains(sbd_parse_server_beta_scope_json("cli"), "\"ok\":false"))
  assert_true(str_contains(sbd_parse_server_beta_scope_json(""), "\"ok\":false"))
  assert_true(str_contains(sbd_required_ledger_jobs_json("hub", "hub-suite"), "hub-suite"))
  assert_true(str_contains(sbd_required_ledger_jobs_json("web", "hub-suite"), "node-checks"))
  assert_true(str_contains(sbd_required_ledger_jobs_json("bad", "hub-suite"), "\"ok\":false"))
  assert_true(str_contains(sbd_server_beta_tag_message_json("v1", "hub,web", "sha", "99", "refs/x"), "v1"))
  assert_true(str_contains(sbd_server_beta_tag_message_json("v1", "bad", "sha", "99", "refs/x"), "\"ok\":false"))
  assert_true(str_contains(sbd_build_receipt_json("bad"), "\"ok\":false"))
  assert_true(str_contains(sbd_build_receipt_json("{\"scopeCsv\":\"bad\"}"), "\"ok\":false"))
  let rec = sbd_build_receipt_json("{\"scopeCsv\":\"hub,web\",\"tag\":\"v1\",\"version\":\"1.0.0-beta.1\",\"deploySha\":\"abc\",\"runId\":51175025886,\"runAttempt\":2,\"serverUrl\":\"https://gh\",\"repository\":\"o/r\",\"hubUrl\":\"https://hub\",\"webUrl\":\"https://web\",\"recordedAt\":\"2026-01-01T00:00:00Z\"}")
  assert_true(str_contains(rec, "\"hubUrl\":\"https://hub\""))
  assert_true(str_contains(rec, "\"webUrl\":\"https://web\""))
  assert_true(str_contains(rec, "\"runId\":51175025886"))
  assert_true(str_contains(rec, "/actions/runs/51175025886\""))
  assert_true(sbd_is_valid_sentry_dsn("https://abcdef0123456789@o123.ingest.sentry.io/456789"))
  assert_false(sbd_is_valid_sentry_dsn("http://abc@host/1"))
  assert_false(sbd_is_valid_sentry_dsn("https://noat/1"))
  assert_false(sbd_is_valid_sentry_dsn("https://ZZZ@host/1"))
  assert_false(sbd_is_valid_sentry_dsn("https://abc@host"))
  assert_false(sbd_is_valid_sentry_dsn("https://abc@BAD_HOST/1"))
  assert_false(sbd_is_valid_sentry_dsn("https://abc@host/notdigits"))
  assert_true(sbd_is_claim_race_error("Lost the race"))
  assert_true(sbd_is_claim_race_error("held by running request"))
  assert_true(sbd_is_claim_race_error("already exists"))
  assert_false(sbd_is_claim_race_error("network timeout"))
  assert_true(str_contains(sbd_format_release_notes("hub", "abc", "v1", "https://gh", "o/r", "12"), "v1"))
  assert_true(str_contains(sbd_format_step_summary("v1", "abc", "hub", "{\"pg\":1250,\"bad\":\"x\"}"), "1.3s"))
  assert_true(str_contains(sbd_format_step_summary("v1", "abc", "hub", "bad"), "Server Beta Deploy"))
}

///|
test "hub_write_ports_core covers policies, cache modes, cache dirs, meta, and access evaluation" {
  assert_true(str_contains(hwp_get_write_port_policies_json(), "append"))
  assert_true(str_contains(hwp_resolve_cache_mode_json("off"), "\"off\""))
  assert_true(str_contains(hwp_resolve_cache_mode_json("read-write"), "\"read-write\""))
  assert_true(str_contains(hwp_resolve_cache_mode_json("write-only"), "\"write-only\""))
  assert_true(str_contains(hwp_resolve_cache_mode_json("bad"), "\"ok\":false"))
  assert_true(str_contains(hwp_resolve_cache_dir_json("/custom", "/repo"), "/custom"))
  assert_true(str_contains(hwp_resolve_cache_dir_json("", "/repo"), "null"))
  let meta_ok = "{\"schemaVersion\":1,\"tsVersion\":\"5.8\",\"hubDir\":\"/hub\",\"cacheDir\":\"/cache\",\"configFingerprint\":\"fp1\"}"
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", true, true, meta_ok, 1, "5.8", "/hub", "/cache", "fp1"), "\"warm\""))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("write-only", true, true, meta_ok, 1, "5.8", "/hub", "/cache", "fp1"), "\"write-only\""))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", false, true, meta_ok, 1, "5.8", "/hub", "/cache", "fp1"), "\"miss\""))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", true, true, "bad", 1, "5.8", "/hub", "/cache", "fp1"), "corrupt"))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", true, true, meta_ok, 2, "5.8", "/hub", "/cache", "fp1"), "schema"))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", true, true, meta_ok, 1, "5.9", "/hub", "/cache", "fp1"), "ts-version"))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", true, true, meta_ok, 1, "5.8", "/other", "/cache", "fp1"), "hub-dir"))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", true, true, meta_ok, 1, "5.8", "/hub", "/other", "fp1"), "cache-dir"))
  assert_true(str_contains(hwp_evaluate_cache_meta_json("read-write", true, true, meta_ok, 1, "5.8", "/hub", "/cache", "fp2"), "config"))
  let eval_ok = hwp_evaluate_access_events_json("[{\"kind\":\"prop\",\"file\":\"packages/hub/src/rogue.ts\",\"line\":10,\"col\":2,\"repoClass\":\"PostgresMessageRepository\",\"memberName\":\"append\"},{\"kind\":\"elem\",\"file\":\"packages/hub/src/rogue.ts\",\"line\":11,\"col\":2,\"repoClass\":\"PostgresPageRepository\",\"memberName\":\"save\",\"isDynamic\":false},{\"kind\":\"elem\",\"file\":\"packages/hub/src/rogue.ts\",\"line\":12,\"col\":2,\"repoClass\":\"PostgresPageRepository\",\"memberName\":\"\",\"isDynamic\":true},{\"kind\":\"destructure\",\"file\":\"packages/hub/src/rogue.ts\",\"line\":13,\"col\":2,\"repoClass\":\"PostgresMessageRepository\",\"memberName\":\"edit\",\"hasRest\":false},{\"kind\":\"destructure\",\"file\":\"packages/hub/src/rogue.ts\",\"line\":14,\"col\":2,\"repoClass\":\"PostgresMessageRepository\",\"memberName\":\"\",\"hasRest\":true},{\"kind\":\"reflect\",\"file\":\"packages/hub/src/rogue.ts\",\"line\":15,\"col\":2,\"repoClass\":\"PostgresMessageRepository\",\"memberName\":\"append\",\"isDynamic\":false},{\"kind\":\"reflect\",\"file\":\"packages/hub/src/rogue.ts\",\"line\":16,\"col\":2,\"repoClass\":\"PostgresMessageRepository\",\"memberName\":\"\",\"isDynamic\":true}]")
  assert_true(eval_ok.length() >= 2)
  assert_true(str_contains(hwp_evaluate_access_events_json("bad"), "[]"))
}
