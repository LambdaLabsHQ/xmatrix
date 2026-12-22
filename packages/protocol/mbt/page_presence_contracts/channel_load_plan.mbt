///|
fn get_num_or(m : Map[String, Json], key : String, fallback : Double) -> Double {
  match m.get(key) {
    Some(Number(d, ..)) => d
    _ => fallback
  }
}

///|
fn get_bool_or(m : Map[String, Json], key : String, fallback : Bool) -> Bool {
  match m.get(key) {
    Some(True) => true
    Some(False) => false
    _ => fallback
  }
}

///|
fn resolve_dim_count_from_maps(
  workload : Map[String, Json],
  envelope : Map[String, Json],
  dim : String,
) -> Double {
  match dim {
    "openingRows" =>
      get_num_or(workload, "openingRows", get_num_or(envelope, "maxVisibleOpeningRows", 0.0))
    "catalogRows" =>
      get_num_or(workload, "catalogRows", get_num_or(envelope, "maxStartupCatalogRows", 0.0))
    "historyRows" =>
      get_num_or(workload, "historyRows", get_num_or(envelope, "maxFoldedHistoryScan", 0.0))
    "linkedPages" =>
      get_num_or(workload, "linkedPages", get_num_or(envelope, "maxDocuments", 0.0))
    "uniquePageBlocks" => get_num_or(workload, "uniquePageBlocks", 200.0)
    "launchMessages" => get_num_or(workload, "launchMessages", 12.0)
    "openWireKib" => get_num_or(workload, "openWireKib", 64.0)
    "historyWireKib" => get_num_or(workload, "historyWireKib", 48.0)
    "pagesWireKib" => get_num_or(workload, "pagesWireKib", 40.0)
    _ => 0.0
  }
}

///|
pub(all) struct CompiledLoadPlanResult {
  ok : Bool
  error_msg : String
  ops_json : String
  result_reg : Int
}

///|
fn compile_dag_node(
  node : Json,
  seen : Map[String, Bool],
  plans : Map[String, Json],
  stages : Map[String, Json],
  envelope : Map[String, Json],
  workload : Map[String, Json],
  overrides : Map[String, Json],
  f0 : Map[String, Json],
  has_preserves_override : Bool,
  preserves_override : Bool,
  max_viol_bps : Double,
  ops : Array[Json],
) -> Result[Int, String] {
  let nm = match as_plain_obj(node) {
    Some(obj) => obj
    None => return Err("Invalid channel load DAG node")
  }
  let op = match get_opt_str(nm, "op") {
    Some(v) => v
    None => return Err("Missing op on channel load DAG node")
  }
  if op == "stage" || op == "frame0_commit" {
    let stage_name = match get_opt_str(nm, "stage") {
      Some(s) => s
      None => return Err("Unknown channel load stage: ")
    }
    let base = match stages.get(stage_name) {
      Some(sj) =>
        match as_plain_obj(sj) {
          Some(obj) => obj
          None => return Err("Unknown channel load stage: " + stage_name)
        }
      None => return Err("Unknown channel load stage: " + stage_name)
    }
    let ov : Map[String, Json] = match overrides.get(stage_name) {
      Some(oj) =>
        match as_plain_obj(oj) {
          Some(obj) => obj
          None => Map([])
        }
      None => Map([])
    }
    let min_fixed = get_num_or(ov, "minFixedUs", get_num_or(base, "minFixedUs", 0.0))
    let raw_base_upper = get_num_or(
      ov,
      "baseUpperUs",
      get_num_or(base, "baseUpperUs", 0.0),
    )
    let base_upper = if raw_base_upper > min_fixed { raw_base_upper } else { min_fixed }
    let item_dim = match get_opt_str(base, "itemDim") {
      Some(s) => s
      None => ""
    }
    let wire_dim = match get_opt_str(base, "wireDim") {
      Some(s) => s
      None => ""
    }
    let lin : Map[String, Json] = Map([])
    lin["op"] = Json::string("linear")
    lin["minFixedUs"] = Json::number(min_fixed)
    lin["baseUpperUs"] = Json::number(base_upper)
    lin["queueWaitUs"] = Json::number(
      get_num_or(ov, "queueWaitUs", get_num_or(base, "queueWaitUs", 0.0)),
    )
    lin["perItemUs"] = Json::number(
      get_num_or(ov, "perItemUs", get_num_or(base, "perItemUs", 0.0)),
    )
    lin["itemCount"] = Json::number(
      resolve_dim_count_from_maps(workload, envelope, item_dim),
    )
    lin["perKibUs"] = Json::number(
      get_num_or(ov, "perKibUs", get_num_or(base, "perKibUs", 0.0)),
    )
    lin["wireKib"] = Json::number(
      resolve_dim_count_from_maps(workload, envelope, wire_dim),
    )
    lin["tailViolBps"] = Json::number(
      get_num_or(ov, "tailViolBps", get_num_or(base, "tailViolBps", 0.0)),
    )
    let reg = ops.length()
    ops.push(Json::object(lin))
    if op == "frame0_commit" {
      let opening_rows = resolve_dim_count_from_maps(workload, envelope, "openingRows")
      let rm : Map[String, Json] = Map([])
      rm["op"] = Json::string("frame0_row_mount")
      rm["base"] = Json::number(reg.to_double())
      rm["openingRows"] = Json::number(opening_rows)
      rm["passiveLiveEditorRowUs"] = Json::number(
        get_num_or(
          f0,
          "passiveLiveEditorRowUs",
          get_num_or(envelope, "passiveLiveEditorRowUs", 0.0),
        ),
      )
      rm["coldMarkdownRowUs"] = Json::number(
        get_num_or(
          f0,
          "coldMarkdownRowUs",
          get_num_or(envelope, "coldMarkdownRowUs", 0.0),
        ),
      )
      rm["defersPassiveLiveEditor"] = Json::boolean(
        get_bool_or(
          f0,
          "defersPassiveLiveEditor",
          get_bool_or(envelope, "defersPassiveLiveEditorOnFrame0", false),
        ),
      )
      rm["prewarmedRestingAst"] = Json::boolean(
        get_bool_or(
          f0,
          "prewarmedRestingAst",
          get_bool_or(envelope, "prewarmsRestingRichAst", false),
        ),
      )
      let rm_reg = ops.length()
      ops.push(Json::object(rm))
      let cm : Map[String, Json] = Map([])
      cm["op"] = Json::string("frame0_commit")
      cm["singlePass"] = Json::number(rm_reg.to_double())
      cm["commitPasses"] = Json::number(
        get_num_or(
          f0,
          "commitPasses",
          get_num_or(envelope, "maxPrePaintCommitPasses", 1.0),
        ),
      )
      cm["unpooledPortalRowUs"] = Json::number(
        get_num_or(
          f0,
          "unpooledPortalRowUs",
          get_num_or(envelope, "unpooledPortalRowUs", 0.0),
        ),
      )
      cm["openingRows"] = Json::number(opening_rows)
      cm["syncTeardownUs"] = Json::number(
        get_num_or(
          f0,
          "syncEditorTeardownUs",
          get_num_or(envelope, "syncEditorTeardownUs", 0.0),
        ),
      )
      cm["deferredPreemptUs"] = Json::number(
        get_num_or(
          f0,
          "deferredPreemptUs",
          get_num_or(envelope, "deferredPreemptUs", 0.0),
        ),
      )
      let cm_reg = ops.length()
      ops.push(Json::object(cm))
      return Ok(cm_reg)
    }
    return Ok(reg)
  }
  if op == "ref" {
    let ref_name = match get_opt_str(nm, "plan") {
      Some(s) => s
      None => return Err("Unknown referenced channel load plan: ")
    }
    if seen.contains(ref_name) {
      return Err("Cyclic channel load plan ref: " + ref_name)
    }
    let sub = match plans.get(ref_name) {
      Some(v) => v
      None => return Err("Unknown referenced channel load plan: " + ref_name)
    }
    let next_seen : Map[String, Bool] = Map([])
    for k, v in seen {
      next_seen[k] = v
    }
    next_seen[ref_name] = true
    return compile_dag_node(
      sub,
      next_seen,
      plans,
      stages,
      envelope,
      workload,
      overrides,
      f0,
      has_preserves_override,
      preserves_override,
      max_viol_bps,
      ops,
    )
  }
  if op == "serial" || op == "parallel_all" {
    let items = match nm.get("nodes") {
      Some(Array(arr)) => arr
      _ => []
    }
    if items.length() == 0 {
      let z : Map[String, Json] = Map([])
      z["op"] = Json::string("const")
      z["lowerUs"] = Json::number(0.0)
      z["upperUs"] = Json::number(0.0)
      z["tailViolBps"] = Json::number(0.0)
      let reg = ops.length()
      ops.push(Json::object(z))
      return Ok(reg)
    }
    let mut acc = match
      compile_dag_node(
        items[0],
        seen,
        plans,
        stages,
        envelope,
        workload,
        overrides,
        f0,
        has_preserves_override,
        preserves_override,
        max_viol_bps,
        ops,
      ) {
      Ok(r) => r
      Err(e) => return Err(e)
    }
    for i = 1; i < items.length(); i = i + 1 {
      let rhs = match
        compile_dag_node(
          items[i],
          seen,
          plans,
          stages,
          envelope,
          workload,
          overrides,
          f0,
          has_preserves_override,
          preserves_override,
          max_viol_bps,
          ops,
        ) {
        Ok(r) => r
        Err(e) => return Err(e)
      }
      let comb : Map[String, Json] = Map([])
      comb["op"] = Json::string(op)
      comb["a"] = Json::number(acc.to_double())
      comb["b"] = Json::number(rhs.to_double())
      acc = ops.length()
      ops.push(Json::object(comb))
    }
    return Ok(acc)
  }
  if op == "vsync_paint" {
    let pre = match nm.get("prePaint") {
      Some(n) =>
        match
          compile_dag_node(
            n,
            seen,
            plans,
            stages,
            envelope,
            workload,
            overrides,
            f0,
            has_preserves_override,
            preserves_override,
            max_viol_bps,
            ops,
          ) {
          Ok(r) => r
          Err(e) => return Err(e)
        }
      None => return Err("Missing prePaint")
    }
    let paint = match nm.get("paint") {
      Some(n) =>
        match
          compile_dag_node(
            n,
            seen,
            plans,
            stages,
            envelope,
            workload,
            overrides,
            f0,
            has_preserves_override,
            preserves_override,
            max_viol_bps,
            ops,
          ) {
          Ok(r) => r
          Err(e) => return Err(e)
        }
      None => return Err("Missing paint")
    }
    let vp : Map[String, Json] = Map([])
    vp["op"] = Json::string("vsync_paint")
    vp["prePaint"] = Json::number(pre.to_double())
    vp["vsyncPeriodUs"] = Json::number(
      get_num_or(f0, "vsyncPeriodUs", get_num_or(envelope, "vsyncPeriodUs", 0.0)),
    )
    vp["paint"] = Json::number(paint.to_double())
    vp["maxViolBps"] = Json::number(max_viol_bps)
    let reg = ops.length()
    ops.push(Json::object(vp))
    return Ok(reg)
  }
  if op == "asymmetric_race" {
    let inc = match nm.get("incomplete") {
      Some(n) =>
        match
          compile_dag_node(
            n,
            seen,
            plans,
            stages,
            envelope,
            workload,
            overrides,
            f0,
            has_preserves_override,
            preserves_override,
            max_viol_bps,
            ops,
          ) {
          Ok(r) => r
          Err(e) => return Err(e)
        }
      None => return Err("Missing incomplete")
    }
    let fb = match nm.get("fallback") {
      Some(n) =>
        match
          compile_dag_node(
            n,
            seen,
            plans,
            stages,
            envelope,
            workload,
            overrides,
            f0,
            has_preserves_override,
            preserves_override,
            max_viol_bps,
            ops,
          ) {
          Ok(r) => r
          Err(e) => return Err(e)
        }
      None => return Err("Missing fallback")
    }
    let comp = match nm.get("complete") {
      Some(n) =>
        match
          compile_dag_node(
            n,
            seen,
            plans,
            stages,
            envelope,
            workload,
            overrides,
            f0,
            has_preserves_override,
            preserves_override,
            max_viol_bps,
            ops,
          ) {
          Ok(r) => r
          Err(e) => return Err(e)
        }
      None => return Err("Missing complete")
    }
    let ar : Map[String, Json] = Map([])
    ar["op"] = Json::string("asymmetric_race")
    ar["incomplete"] = Json::number(inc.to_double())
    ar["fallback"] = Json::number(fb.to_double())
    ar["complete"] = Json::number(comp.to_double())
    ar["preservesCompleteBranch"] = Json::boolean(
      if has_preserves_override {
        preserves_override
      } else {
        get_bool_or(nm, "preservesCompleteBranch", false)
      },
    )
    ar["maxViolBps"] = Json::number(max_viol_bps)
    let reg = ops.length()
    ops.push(Json::object(ar))
    return Ok(reg)
  }
  if op == "startup_snapshot" {
    let synth : Map[String, Json] = Map([])
    synth["op"] = Json::string("stage")
    synth["stage"] = Json::string("startup_idb_tail_hydrate")
    return compile_dag_node(
      Json::object(synth),
      seen,
      plans,
      stages,
      envelope,
      workload,
      overrides,
      f0,
      has_preserves_override,
      preserves_override,
      max_viol_bps,
      ops,
    )
  }
  if op == "preload_completion" {
    let synth : Map[String, Json] = Map([])
    synth["op"] = Json::string("stage")
    synth["stage"] = Json::string("client_cache_lookup")
    let lookup = match
      compile_dag_node(
        Json::object(synth),
        seen,
        plans,
        stages,
        envelope,
        workload,
        overrides,
        f0,
        has_preserves_override,
        preserves_override,
        max_viol_bps,
        ops,
      ) {
      Ok(r) => r
      Err(e) => return Err(e)
    }
    let preload_m = match workload.get("preload") {
      Some(pj) => as_plain_obj(pj)
      None => None
    }
    let state = match preload_m {
      Some(pm) => get_opt_str(pm, "state")
      None => None
    }
    if state == Some("ready") {
      return Ok(lookup)
    }
    let mut rem_lo = 0.0
    let mut rem_hi = 0.0
    let mut rem_viol = 10000.0
    if state == Some("pending") {
      match preload_m {
        Some(pm) =>
          match pm.get("remaining") {
            Some(rj) =>
              match as_plain_obj(rj) {
                Some(rm) =>
                  match (rm.get("lowerUs"), rm.get("upperUs"), rm.get("tailViolBps")) {
                    (Some(Number(lo, ..)), Some(Number(hi, ..)), Some(Number(vb, ..))) =>
                      if is_safe_int_double(lo) &&
                        lo >= 0.0 &&
                        is_safe_int_double(hi) &&
                        hi >= lo &&
                        is_safe_int_double(vb) &&
                        vb >= 0.0 &&
                        vb <= 10000.0 {
                        rem_lo = lo
                        rem_hi = hi
                        rem_viol = vb
                      }
                    _ => ()
                  }
                None => ()
              }
            None => ()
          }
        None => ()
      }
    }
    let rem_op : Map[String, Json] = Map([])
    rem_op["op"] = Json::string("const")
    rem_op["lowerUs"] = Json::number(rem_lo)
    rem_op["upperUs"] = Json::number(rem_hi)
    rem_op["tailViolBps"] = Json::number(rem_viol)
    let rem_reg = ops.length()
    ops.push(Json::object(rem_op))
    let ser : Map[String, Json] = Map([])
    ser["op"] = Json::string("serial")
    ser["a"] = Json::number(lookup.to_double())
    ser["b"] = Json::number(rem_reg.to_double())
    let ser_reg = ops.length()
    ops.push(Json::object(ser))
    return Ok(ser_reg)
  }
  // parallel_race
  let right = match nm.get("right") {
    Some(n) =>
      match
        compile_dag_node(
          n,
          seen,
          plans,
          stages,
          envelope,
          workload,
          overrides,
          f0,
          has_preserves_override,
          preserves_override,
          max_viol_bps,
          ops,
        ) {
        Ok(r) => r
        Err(e) => return Err(e)
      }
    None => return Err("Missing right")
  }
  let left_node = match nm.get("left") {
    Some(n) => n
    None => return Err("Missing left")
  }
  let left_op = match as_plain_obj(left_node) {
    Some(lm) => get_opt_str(lm, "op")
    None => None
  }
  if left_op == Some("startup_snapshot") &&
    get_opt_str(workload, "startupSnapshot") != Some("complete") {
    return Ok(right)
  }
  if left_op == Some("preload_completion") {
    let pstate = match workload.get("preload") {
      Some(pj) =>
        match as_plain_obj(pj) {
          Some(pm) => get_opt_str(pm, "state")
          None => None
        }
      None => None
    }
    if pstate == Some("invalid") {
      return Ok(right)
    }
  }
  let left = match
    compile_dag_node(
      left_node,
      seen,
      plans,
      stages,
      envelope,
      workload,
      overrides,
      f0,
      has_preserves_override,
      preserves_override,
      max_viol_bps,
      ops,
    ) {
    Ok(r) => r
    Err(e) => return Err(e)
  }
  let pr : Map[String, Json] = Map([])
  pr["op"] = Json::string("parallel_race")
  pr["left"] = Json::number(left.to_double())
  pr["right"] = Json::number(right.to_double())
  pr["maxViolBps"] = Json::number(max_viol_bps)
  let reg = ops.length()
  ops.push(Json::object(pr))
  Ok(reg)
}

///|
#export_name("compileChannelLoadPlanDagJson")
pub fn compile_channel_load_plan_dag_json(
  plan_name : String,
  spec_json : String,
  options_json : String,
) -> CompiledLoadPlanResult {
  let spec = match parse_json_opt(spec_json) {
    Some(Object(m)) => m
    _ =>
      return {
        ok: false,
        error_msg: "Invalid channel load plan spec",
        ops_json: "[]",
        result_reg: -1,
      }
  }
  let opts : Map[String, Json] = match unwrap_sentinel_root(options_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let workload : Map[String, Json] = match opts.get("workload") {
    Some(wj) =>
      match as_plain_obj(wj) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let overrides : Map[String, Json] = match opts.get("stageOverrides") {
    Some(oj) =>
      match as_plain_obj(oj) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let f0 : Map[String, Json] = match opts.get("frame0CommitOverride") {
    Some(fj) =>
      match as_plain_obj(fj) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let envelope : Map[String, Json] = match spec.get("envelope") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let stages : Map[String, Json] = match spec.get("stages") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let plans : Map[String, Json] = match spec.get("plans") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let default_max_viol = match spec.get("targets") {
    Some(Object(tm)) =>
      match tm.get("switchP95") {
        Some(Object(p95)) => get_num_or(p95, "maxViolBps", 500.0)
        _ => 500.0
      }
    _ => 500.0
  }
  let max_viol_bps = get_num_or(opts, "maxViolBps", default_max_viol)
  let (has_preserves, preserves_val) = match opts.get("preservesCompleteBranchOverride") {
    Some(True) => (true, true)
    Some(False) => (true, false)
    _ => (false, false)
  }
  let root = match plans.get(plan_name) {
    Some(v) => v
    None =>
      return {
        ok: false,
        error_msg: "Unknown channel load plan: " + plan_name,
        ops_json: "[]",
        result_reg: -1,
      }
  }
  let seen : Map[String, Bool] = Map([])
  seen[plan_name] = true
  let ops : Array[Json] = []
  match
    compile_dag_node(
      root,
      seen,
      plans,
      stages,
      envelope,
      workload,
      overrides,
      f0,
      has_preserves,
      preserves_val,
      max_viol_bps,
      ops,
    ) {
    Ok(reg) =>
      { ok: true, error_msg: "", ops_json: Json::array(ops).stringify(), result_reg: reg }
    Err(msg) => { ok: false, error_msg: msg, ops_json: "[]", result_reg: -1 }
  }
}

///|
fn round_nonneg_ms_to_us(j : Json?) -> Int {
  match j {
    Some(Number(d, ..)) =>
      if d == d && d > 0.0 {
        let us = (d * 1000.0 + 0.5).floor()
        if us > 2147483647.0 { 2147483647 } else { us.to_int() }
      } else {
        0
      }
    _ => 0
  }
}

///|
#export_name("normalizeHubOpenTimingsUsJson")
pub fn normalize_hub_open_timings_us_json(timings_json : String) -> FixedArray[Int] {
  let m : Map[String, Json] = match unwrap_sentinel_root(timings_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  [
    round_nonneg_ms_to_us(m.get("totalWallMs")),
    round_nonneg_ms_to_us(m.get("authParseWallMs")),
    round_nonneg_ms_to_us(m.get("historyWallMs")),
    round_nonneg_ms_to_us(m.get("memoryContextWallMs")),
    round_nonneg_ms_to_us(m.get("editsAndPagesWallMs")),
    round_nonneg_ms_to_us(m.get("launchesWallMs")),
    round_nonneg_ms_to_us(m.get("privateResultsWallMs")),
    round_nonneg_ms_to_us(m.get("sidecarsWallMs")),
    round_nonneg_ms_to_us(m.get("revocationWallMs")),
  ]
}
