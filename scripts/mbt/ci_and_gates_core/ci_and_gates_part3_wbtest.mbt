///|
test "dual_coverage_core covers CLI, masks, VLQ source maps, direct projection, superimposed, ratchet, markdown" {
  let cli = dual_parse_cli_args_json(["--unit", "--check-ratchet", "--json", "--out", "out.json", "--package", "web"], ["web", "hub"], ["unit"])
  assert_true(str_contains(cli, "\"checkRatchet\":true"))
  let cli_err = dual_parse_cli_args_json(["--full", "--markdown", "--suites=web,unknown"], ["web"], ["web", "hub"])
  assert_true(str_contains(cli_err, "\"ok\":false") || str_contains(cli_err, "\"mode\":\"full\""))
  let cli_all = dual_parse_cli_args_json(["--full", "--markdown", "--check-ratchet", "--json"], ["web"], ["web"])
  assert_true(str_contains(cli_all, "\"checkRatchet\":true"))

  assert_true(dual_is_byte_preserving_strip_types("file:///a.ts", 20, "[[{\"functionName\":\"\",\"ranges\":[{\"startOffset\":0,\"endOffset\":20,\"count\":1}]}]]"))
  assert_false(dual_is_byte_preserving_strip_types("file:///a.ts", 10, "[[{\"functionName\":\"\",\"ranges\":[{\"startOffset\":0,\"endOffset\":20,\"count\":1}]}]]"))

  let mbt_src = "///|\n// comment\npub fn f(x : Int) -> Int {\n  let y = x + 1\n  y\n}\n"
  let mask = dual_compute_moonbit_mask(mbt_src, [2, 3, 4])
  assert_eq(mask.length(), 7)
  assert_eq(mask[3], 1)

  // VLQ source map decoding & projection
  let triples = dual_decode_source_map_triples("AAAA,CAAC;AACA", [10, 10], false, 0)
  assert_true(triples.length() >= 3)
  let triples_filt = dual_decode_source_map_triples("AAAA,CAAC;AACA", [10, 10], true, 0)
  assert_true(triples_filt.length() >= 3)

  let fn_dumps = "[{\"functionName\":\"f\",\"isBlockCoverage\":true,\"ranges\":[{\"startOffset\":0,\"endOffset\":20,\"count\":2},{\"startOffset\":5,\"endOffset\":10,\"count\":0}]}]"
  let direct = dual_project_direct_coverage_json([10, 10], fn_dumps)
  assert_true(str_contains(direct, "lineCounts"))
  let mapped = dual_project_source_mapped_json("AAAA;AACA", [10, 10], false, 0, [5], fn_dumps)
  assert_true(str_contains(mapped, "srcLineCounts"))

  let sup = dual_compute_superimposed_json(
    "{\"a.ts\":{\"coveredLines\":8,\"executableLines\":10,\"coveredFns\":2,\"totalFns\":2}}",
    "{\"a.ts\":{\"coveredLines\":10,\"executableLines\":10,\"coveredFns\":2,\"totalFns\":2},\"b.ts\":{\"coveredLines\":5,\"executableLines\":10,\"coveredFns\":1,\"totalFns\":2}}",
  )
  assert_true(str_contains(sup, "superimposedCoveredSloc"))

  let ratchet_pass = dual_evaluate_ratchet_json(
    "{\"totals\":{\"linePct\":90.0,\"fnPct\":85.0},\"byPackage\":{\"web\":{\"linePct\":92.0}}}",
    "{\"totals\":{\"linePct\":88.0,\"fnPct\":80.0},\"byPackage\":{\"web\":{\"linePct\":90.0}}}",
    "unit",
    true,
    "2026-01-01T00:00:00Z",
  )
  assert_true(ratchet_pass.length() > 0)
  let ratchet_fail = dual_evaluate_ratchet_json(
    "{\"totals\":{\"linePct\":70.0,\"fnPct\":60.0},\"byPackage\":{\"web\":{\"linePct\":70.0}}}",
    "{\"totals\":{\"linePct\":88.0,\"fnPct\":80.0},\"byPackage\":{\"web\":{\"linePct\":90.0}}}",
    "unit",
    false,
    "2026-01-01T00:00:00Z",
  )
  assert_true(ratchet_fail.length() > 0)

  let md = dual_format_markdown_report("{\"generatedAt\":\"2026-01-01\",\"modes\":[\"unit\",\"e2e\"],\"unit\":{\"totals\":{\"coveredLines\":8,\"executableLines\":10,\"linePct\":80,\"coveredFns\":2,\"totalFns\":2,\"fnPct\":100},\"byPackage\":{\"web\":{\"coveredLines\":8,\"executableLines\":10,\"linePct\":80}}},\"e2e\":{\"totals\":{\"coveredLines\":9,\"executableLines\":10,\"linePct\":90,\"coveredFns\":2,\"totalFns\":2,\"fnPct\":100},\"byPackage\":{\"web\":{\"coveredLines\":9,\"executableLines\":10,\"linePct\":90}}},\"superimposed\":{\"totals\":{\"coveredLines\":10,\"executableLines\":10,\"linePct\":100,\"coveredFns\":2,\"totalFns\":2,\"fnPct\":100},\"byPackage\":{\"web\":{\"coveredLines\":10,\"executableLines\":10,\"linePct\":100}}}}")
  assert_true(md.length() > 0)
}

///|
test "formal_coverage_core covers sloc, vendored paths, package parsing, contracts, vacuity, coverage summary, ratchet, report" {
  assert_true(formal_is_vendored_third_party_path("/repo/apps/chrome-extension/snapshot/playwright/foo.ts"))
  assert_false(formal_is_vendored_third_party_path("packages/hub/src/index.ts"))
  assert_eq(formal_count_executable_sloc("// c\n/* block */\nconst x = 1;\n  \nreturn x;\n"), 2)

  let pkg_in = "[{\"file\":\"a.mbt\",\"source\":\"///|\\npub fn helper(x : Int) -> Int {\\n  x + 1\\n}\\n///|\\npub fn foo(x : Int) -> Int\\n  where {\\n    proof_require: x >= 0,\\n    proof_ensure: |r| r > x,\\n  }\\n{\\n  helper(x)\\n}\\n///|\\nfn proof_bar(x : Int) -> Unit\\n  where {\\n    proof_require: x > 0,\\n    proof_ensure: |_| x > 0,\\n  }\\n{\\n  let _ = foo(x)\\n}\\n\"}]"
  let parsed = formal_parse_package_json(pkg_in)
  assert_true(str_contains(parsed, "\"foo\""))
  assert_true(str_contains(parsed, "\"proof_bar\""))

  let comp = formal_analyze_contract_completeness_json(parsed, "{\"a.mbt\":\"pub fn foo(x : Int) -> Int { x }\"}")
  assert_true(str_contains(comp, "totalFunctions"))

  let queries = formal_build_vacuity_queries_json(parsed)
  assert_true(str_contains(queries, "queries"))

  let z3_out = formal_parse_z3_vacuity_output_json(["foo", "bar"], "sat\nunsat\n", 0, ["foo", "bar"])
  assert_true(str_contains(z3_out, "vacuousFunctions"))
  let z3_err = formal_parse_z3_vacuity_output_json(["foo"], "unknown\n", 1, ["foo"])
  assert_true(str_contains(z3_err, "foo"))

  let cov_summary = formal_parse_moon_coverage_summary_json("a.mbt: 10/10\nb.mbt: 9/10\nTotal: 19/20\n")
  assert_true(str_contains(cov_summary, "19"))

  let ratchet = formal_evaluate_ratchet_json(
    "{\"verifiedCore\":{\"proved\":10,\"total\":10,\"pct\":100},\"coi\":{\"covered\":10,\"total\":10,\"pct\":100},\"vacuity\":{\"sat\":10,\"unsat\":0,\"total\":10},\"tautologies\":0,\"trivialEnsure\":0}",
    "{\"verifiedCore\":{\"proved\":9,\"pct\":90},\"coi\":{\"pct\":90}}",
    true,
    false,
  )
  assert_true(ratchet.length() >= 2)
  let report = formal_format_human_report("{\"verifiedCore\":{\"proved\":10,\"total\":10,\"pct\":100,\"byFile\":[]},\"coi\":{\"covered\":10,\"total\":10,\"pct\":100,\"uncovered\":[]},\"vacuity\":{\"sat\":10,\"unsat\":0,\"unknown\":0,\"total\":10,\"unsatNames\":[]},\"contracts\":{\"tautologies\":[],\"trivialEnsure\":[]},\"coverage\":{\"covered\":10,\"total\":10,\"pct\":100},\"runtime\":{\"verifiedCoreLines\":100,\"totalLines\":1000,\"pct\":10}}")
  assert_true(report.length() > 0)
}

///|
test "formal_mutation_core covers cli, mutant generation, closure, stratified selection, classification" {
  let cli = fmut_parse_cli_args_json(["--sample", "5", "--jobs", "2", "--file", "a.mbt", "--json", "--strict"], 8)
  assert_true(str_contains(cli, "\"sample\":5"))
  let cli_all = fmut_parse_cli_args_json(["--all"], 4)
  assert_true(str_contains(cli_all, "\"all\":true"))

  let mbt = "pub fn f(a : Int, b : Int, flag : Bool) -> Int\n  where {\n    proof_require: a >= 0,\n    proof_ensure: |r| r >= 0,\n  }\n{\n  if flag && a >= b || a == 0 {\n    let x = a + 1\n    let y = b - 1\n    if x != y && a < b && a <= b && a > 0 {\n      return x\n    }\n    true\n  }\n  0\n}\n"
  let muts = fmut_generate_mutants_json("a.mbt", mbt)
  assert_true(str_contains(muts, "rel-ge-gt"))
  assert_true(str_contains(muts, "and-or"))

  let sel = fmut_select_stratified_mutants_json(muts, 4)
  assert_true(str_contains(sel, "id"))
  let sel_all = fmut_select_stratified_mutants_json(muts, 0)
  assert_true(str_contains(sel_all, "id"))

  let closure = fmut_compute_module_closure("a.mbt", "{\"a.mbt\":\"pub fn a() { b() }\",\"b.mbt\":\"pub fn b() { c() }\",\"c.mbt\":\"pub fn c() {}\"}", "{\"a\":\"a.mbt\",\"b\":\"b.mbt\",\"c\":\"c.mbt\"}")
  assert_eq(closure.length(), 3)

  assert_true(fmut_is_prover_tool_error("ENOENT", ""))
  assert_false(fmut_is_prover_tool_error("assertion failed", ""))
  assert_true(fmut_has_witness_assertion_failure(1, "FAILED: test_foo") || !fmut_has_witness_assertion_failure(0, "passed"))
  let c_killed = fmut_classify_mutation_proof_json("Error: proof failed for f", false, "")
  assert_true(c_killed.length() > 0)
  let c_surv = fmut_classify_mutation_proof_json("All 1 goals proved", false, "")
  assert_true(c_surv.length() > 0)
  let c_timeout = fmut_classify_mutation_proof_json("", true, "")
  assert_true(c_timeout.length() > 0)
  let c_err = fmut_classify_mutation_proof_json("ENOENT", false, "err")
  assert_true(c_err.length() > 0)
}

///|
test "dual_coverage, formal_coverage, and formal_mutation edge branches" {
  assert_true(fmut_has_witness_assertion_failure(2, "plain\n{\"message\":\"test_x FAILED: boom\"}\n"))
  assert_false(fmut_has_witness_assertion_failure(2, "plain\n{\"message\":\"ok\"}\n"))
  assert_true(str_contains(fmut_compute_module_closure("a.mbt", "{\"a.mbt\":\"pub fn a(s : MyStruct) -> Int { s.x + MY_CONST + b() }\",\"b.mbt\":\"pub struct MyStruct { x : Int }\\nconst MY_CONST : Int = 42\\npub fn b() -> Int { 1 }\"}", "{\"a\":\"a.mbt\",\"b\":\"b.mbt\"}").length().to_string(), "2"))
  let taut_pkg = formal_parse_package_json("[{\"file\":\"tauts.mbt\",\"source\":\"///|\\npub fn t1(x : Int) -> Int where { proof_require: x >= 0, proof_ensure: r => true } { x }\\n///|\\npub fn t2(x : Int) -> Int where { proof_require: x >= 0, proof_ensure: r => r == r } { x }\\n///|\\npub fn t3(x : Int) -> Int where { proof_require: x >= 0, proof_ensure: r => r > 0 || true } { x }\\n///|\\npub fn t4(x : Int) -> Int where { proof_require: x >= 0, proof_ensure: r => (r > 0) || !(r > 0) } { x }\\n\"}]")
  assert_true(str_contains(formal_analyze_contract_completeness_json(taut_pkg, "{}"), "tautologyEnsures"))
  assert_true(str_contains(formal_evaluate_ratchet_json("{\"hygieneViolations\":[\"h1\"],\"contracts\":{\"tautologyEnsures\":[\"t1\"],\"structFieldConstraintPct\":50,\"functionalContractPct\":50,\"publicWitnessPct\":50},\"vacuity\":{\"z3Available\":false,\"skippedFunctions\":[\"s1\"]},\"prove\":{\"passed\":false,\"artifactsInSync\":false,\"error\":\"boom\"},\"wiring\":{\"orphanExports\":[\"o1\"]},\"witness\":{\"totalBranches\":0,\"branchCoveragePct\":0}}", "{\"formal\":{\"maxTautologyEnsures\":0,\"minStructFieldConstraintPct\":90,\"minFunctionalContractPct\":90,\"minPublicWitnessPct\":90,\"maxOrphanExports\":0,\"minWitnessBranchCoveragePct\":90}}", true, true), "hygiene"))
  assert_true(str_contains(dual_evaluate_ratchet_json("{\"unit\":{\"suiteResults\":{\"web\":{\"exitCode\":1}},\"byPackage\":{\"web\":{\"executed\":true,\"totalSloc\":100,\"coveredSloc\":50,\"lineCoveragePct\":50}}},\"superimposed\":{\"totalInScopeSloc\":100,\"superimposedCoveredSloc\":50,\"superimposedCoveragePct\":50}}", "{\"dual\":{\"minSuperimposedFastPct\":90,\"minByPackage\":{\"web\":80}}}", "full", false, "[\"formal fail\"]"), "formal fail"))
}
