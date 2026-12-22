///|
test "ifc_dsl_compiler covers valid spec codegen and error branches" {
  let valid_spec =
    #|lattice Integrity = L3 > L2 > L1 > L0;
    #|state Doc {
    #|  L3 a: Int64;
    #|  L2 ver: Int64;
    #|  L2 settled: Int;
    #|  L1 b: Bool;
    #|}
    #|effect WritePlan = AtomicCommitPlan(next_body_hash: Int64, next_version: Int64, next_settled_count: Int) | NoWrite;
    #|pure reducer step(s: Doc, L3 input: Int64) -> (Doc, WritePlan) {
    #|  let v: L3 Int64 = if input > 0 { input + 1 } else { 0 };
    #|  let next_state = Doc { a: v, ver: s.ver, settled: s.settled, b: s.b };
    #|  let plan = AtomicCommitPlan(v, s.ver, s.settled);
    #|  (next_state, plan)
    #|}
  let ok_res = compile_ifc_dsl_json(valid_spec)
  assert_true(str_contains(ok_res, "\"ok\":true"))
  // Error branches: bad syntax, reverse flow, implicit branch laundering
  assert_true(str_contains(compile_ifc_dsl_json("invalid"), "\"ok\":false"))
  let rev_flow =
    #|lattice Integrity = L3 > L2 > L1 > L0;
    #|state Doc { L3 a: Int; L1 b: Int; }
    #|effect Eff = AtomicCommitPlan(x: Int) | NoWrite;
    #|pure reducer bad(s: Doc) -> (Doc, Eff) {
    #|  let next = Doc { a: s.b, b: s.b };
    #|  (next, NoWrite)
    #|}
  assert_true(str_contains(compile_ifc_dsl_json(rev_flow), "\"ok\":false"))
  let impl_branch =
    #|lattice Integrity = L3 > L2 > L1 > L0;
    #|state Doc { L3 a: Int; L0 b: Bool; }
    #|effect Eff = AtomicCommitPlan(x: Int) | NoWrite;
    #|pure reducer bad(s: Doc) -> (Doc, Eff) {
    #|  let v: L3 Int = if s.b { 1 } else { 2 };
    #|  let next = Doc { a: v, b: s.b };
    #|  (next, NoWrite)
    #|}
  assert_true(str_contains(compile_ifc_dsl_json(impl_branch), "\"ok\":false"))
}

///|
test "unidirectional_ifc_core covers classifiers, web selection, purity, boundaries, and dataflow solver" {
  assert_true(uifc_check_is_write_cap_fn("writeBody"))
  assert_false(uifc_check_is_write_cap_fn("readBody"))
  assert_true(uifc_check_is_static_write_method("dispatch"))
  assert_false(uifc_check_is_static_write_method("toString"))
  assert_eq(uifc_classify_write_cap_method("dispatch", true, false, false, false), "EditorView.dispatch()")
  assert_eq(uifc_classify_write_cap_method("insertText", false, true, false, false), "Transaction.insertText()")
  assert_eq(uifc_classify_write_cap_method("insert", false, false, true, false), "Yjs.insert()")
  assert_eq(uifc_classify_write_cap_method("setBody", false, false, false, false), ".setBody()")
  assert_eq(uifc_classify_write_cap_method("other", false, false, false, false), "")

  let selected = uifc_select_web_program_files("{\"initialFiles\":[\"/a.ts\"],\"edges\":[[\"/a.ts\",\"/b.ts\"]]}")
  assert_eq(selected.length(), 2)
  assert_eq(uifc_select_web_program_files("bad").length(), 0)

  let purity_in =
    #|{
    #|  "targetFiles": ["/a.ts"],
    #|  "fnMeta": [
    #|    {"id": 0, "label": "bad", "file": "/a.ts", "line": 1},
    #|    {"id": 1, "label": "caller", "file": "/a.ts", "line": 10},
    #|    {"id": 2, "label": "helper", "file": "/b.ts", "line": 1}
    #|  ],
    #|  "callEdges": [[1, 2]],
    #|  "events": [
    #|    {"kind": "import-violation", "file": "/a.ts", "line": 1, "message": "impure import"},
    #|    {"kind": "eval-violation", "fnId": 0, "file": "/a.ts", "line": 2, "message": "eval"},
    #|    {"kind": "delete-op", "fnId": 0, "file": "/a.ts", "line": 3, "text": "x.a"},
    #|    {"kind": "global-ref", "fnId": 0, "file": "/a.ts", "line": 4, "name": "Date", "hasProp": false, "prop": ""},
    #|    {"kind": "global-ref", "fnId": 0, "file": "/a.ts", "line": 5, "name": "Math", "hasProp": false, "prop": ""},
    #|    {"kind": "global-ref", "fnId": 0, "file": "/a.ts", "line": 6, "name": "Math", "hasProp": true, "prop": "random", "propLine": 6},
    #|    {"kind": "global-ref", "fnId": 0, "file": "/a.ts", "line": 7, "name": "Number", "hasProp": true, "prop": "foo", "propLine": 7},
    #|    {"kind": "regex-lit", "fnId": 0, "file": "/a.ts", "line": 8, "text": "/a/g"},
    #|    {"kind": "new-expr", "fnId": 0, "file": "/a.ts", "line": 9, "name": "Date", "hasFlagsArg": false},
    #|    {"kind": "new-expr", "fnId": 0, "file": "/a.ts", "line": 9, "name": "RegExp", "hasFlagsArg": true, "isStaticFlags": true, "flagsText": "g"},
    #|    {"kind": "prop-access", "fnId": 0, "file": "/a.ts", "line": 10, "prop": "bind"},
    #|    {"kind": "prop-access", "fnId": 0, "file": "/a.ts", "line": 11, "prop": "push", "isCallable": true, "isStaticGlobal": false, "isUserProp": false},
    #|    {"kind": "computed-call", "fnId": 0, "file": "/a.ts", "line": 12, "text": "obj[k]"},
    #|    {"kind": "method-call", "fnId": 2, "file": "/b.ts", "line": 2, "prop": "sort", "isStaticGlobal": false, "isUserProp": false}
    #|  ]
    #|}
  let purity_out = uifc_evaluate_purity_json(purity_in)
  assert_true(str_contains(purity_out, "PURITY_VIOLATION"))
  assert_true(str_contains(purity_out, "TRANSITIVE_IMPURITY"))
  assert_eq(uifc_evaluate_purity_json("bad"), "[]")

  let bnd_out = uifc_evaluate_editor_hub_boundaries_json("{\"checks\":[{\"code\":\"EDITOR_BOUNDARY\",\"file\":\"/a.ts\",\"line\":1,\"message\":\"bad\"}]}")
  assert_true(str_contains(bnd_out, "EDITOR_BOUNDARY") || bnd_out == "[]")
  assert_eq(uifc_evaluate_editor_hub_boundaries_json("bad"), "[]")

  let df_out = uifc_solve_ifc_dataflow_json("{\"useDemandDriven\":false,\"maxIterations\":16,\"targetFiles\":[\"/a.ts\"],\"seedTaintedSyms\":[[0,\"p (ReadOnly)\"]],\"seedWriteCapSyms\":[[1,\"writeBody()\"]],\"fnParamToReturn\":[],\"fnParamToSink\":[],\"seedWriteCapReturns\":[],\"seedFnInvokesWriteCap\":[],\"functions\":[],\"symFnDecls\":[],\"fileExportedSyms\":{},\"files\":[{\"file\":\"/a.ts\",\"body\":{\"k\":\"block\",\"stmts\":[{\"k\":\"expr\",\"e\":{\"k\":\"call\",\"callee\":{\"k\":\"id\",\"s\":1},\"args\":[{\"k\":\"id\",\"s\":0}],\"line\":5,\"calleeText\":\"writeBody\"}}]}}]}")
  assert_true(str_contains(df_out, "EXPLICIT_REVERSE_FLOW"))
  assert_eq(uifc_solve_ifc_dataflow_json("bad"), "{}")
}

///|
test "ifc_dsl_compiler and unidirectional_ifc_core comprehensive edge branches" {
  let vp = "lattice Integrity = L3 > L2 > L1 > L0;\nstate Doc { L3 a: Int64; L2 ver: Int64; L2 settled: Int; L1 b: Bool; L0 c: Int; }\neffect WritePlan = AtomicCommitPlan(next_body_hash: Int64, next_version: Int64, next_settled_count: Int) | NoWrite;\n"
  assert_true(str_contains(compile_ifc_dsl_json(vp + "pure reducer r(s: Doc) -> (Doc, WritePlan) { let v: L3 Int64 = s.toString(); (s, NoWrite) }"), "\"ok\":false"))
  assert_true(str_contains(compile_ifc_dsl_json(vp + "sink RenderSink(L0 c: String) -> Void;"), "\"ok\":false"))
  assert_true(str_contains(compile_ifc_dsl_json(vp + "pure reducer r(s: Doc, L3 flag: Bool) -> (Doc, WritePlan) { let cond: L3 Bool = (flag || false) && (flag || true); let ns = if cond { Doc { a: s.a, ver: s.ver, settled: s.settled, b: s.b, c: 1 } } else { Doc { a: s.a, ver: s.ver, settled: s.settled, b: s.b, c: 2 } }; (ns, NoWrite) }"), "\"ok\":true"))
  let bnd = uifc_evaluate_editor_hub_boundaries_json("[{\"kind\":\"selection-intersects-container\",\"file\":\"/a.ts\",\"line\":1},{\"kind\":\"do-host-direct-ensure-loaded\",\"file\":\"/a.ts\",\"line\":5,\"name\":\"getDoc\"},{\"kind\":\"open-bundle-call-before-gate\",\"file\":\"/a.ts\",\"line\":12,\"name\":\"fn\"},{\"kind\":\"crosstab-tail-upsert\",\"file\":\"/a.ts\",\"line\":13}]")
  assert_true(str_contains(bnd, "L0_SELECTION_ESCAPE_CONTAINMENT"))
  assert_true(str_contains(bnd, "DO_HOST_BYPASS_DORMANT_RECONCILE"))
  assert_true(str_contains(bnd, "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED"))
  assert_true(str_contains(bnd, "CROSSTAB_CATALOG_UPSERT_UNGUARDED"))
}
