///|
fn uifc_is_pure_math_prop(p : String) -> Bool {
  p == "min" ||
  p == "max" ||
  p == "floor" ||
  p == "ceil" ||
  p == "round" ||
  p == "trunc" ||
  p == "abs" ||
  p == "sign" ||
  p == "clz32" ||
  p == "imul"
}

///|
fn uifc_is_pure_number_prop(p : String) -> Bool {
  p == "isFinite" ||
  p == "isSafeInteger" ||
  p == "isInteger" ||
  p == "isNaN" ||
  p == "MAX_SAFE_INTEGER" ||
  p == "MIN_SAFE_INTEGER" ||
  p == "parseInt" ||
  p == "parseFloat"
}

///|
fn uifc_is_pure_object_prop(p : String) -> Bool {
  p == "freeze" ||
  p == "keys" ||
  p == "values" ||
  p == "entries" ||
  p == "is" ||
  p == "hasOwn"
}

///|
fn uifc_is_pure_array_static_prop(p : String) -> Bool {
  p == "isArray" || p == "from" || p == "of"
}

///|
fn uifc_is_pure_global(name : String) -> Bool {
  name == "undefined" ||
  name == "NaN" ||
  name == "Infinity" ||
  name == "Number" ||
  name == "String" ||
  name == "Boolean" ||
  name == "BigInt" ||
  name == "Map" ||
  name == "Set" ||
  name == "RegExp" ||
  name == "Error" ||
  name == "TypeError" ||
  name == "Math" ||
  name == "Object" ||
  name == "Array"
}

///|
fn uifc_is_pure_method(p : String) -> Bool {
  p == "map" ||
  p == "filter" ||
  p == "reduce" ||
  p == "reduceRight" ||
  p == "find" ||
  p == "findIndex" ||
  p == "some" ||
  p == "every" ||
  p == "slice" ||
  p == "concat" ||
  p == "includes" ||
  p == "indexOf" ||
  p == "lastIndexOf" ||
  p == "join" ||
  p == "flat" ||
  p == "flatMap" ||
  p == "at" ||
  p == "trim" ||
  p == "trimStart" ||
  p == "trimEnd" ||
  p == "padStart" ||
  p == "padEnd" ||
  p == "startsWith" ||
  p == "endsWith" ||
  p == "toLowerCase" ||
  p == "toUpperCase" ||
  p == "split" ||
  p == "replace" ||
  p == "replaceAll" ||
  p == "match" ||
  p == "exec" ||
  p == "test" ||
  p == "charAt" ||
  p == "charCodeAt" ||
  p == "codePointAt" ||
  p == "substring" ||
  p == "repeat" ||
  p == "get" ||
  p == "has" ||
  p == "keys" ||
  p == "values" ||
  p == "entries" ||
  p == "toString" ||
  p == "valueOf"
}

///|
fn uifc_is_domain_write_method(m : String) -> Bool {
  m == "commitBlock" ||
  m == "editMessage" ||
  m == "updateMessageBody" ||
  m == "patchMessage" ||
  m == "applyExternalDraft" ||
  m == "submitBodyWrite" ||
  m == "writeBody" ||
  m == "setBody" ||
  m == "replaceBody" ||
  m == "writeShardFragment" ||
  m == "applyUpdate"
}

///|
fn uifc_is_write_cap_fn(m : String) -> Bool {
  uifc_is_domain_write_method(m) || m == "applyExternalDraftRef"
}

///|
fn uifc_is_pm_tx_method(m : String) -> Bool {
  m == "insertText" ||
  m == "replaceWith" ||
  m == "replace" ||
  m == "replaceRange" ||
  m == "replaceRangeWith" ||
  m == "deleteRange" ||
  m == "delete"
}

///|
fn uifc_make_violation(
  code : String,
  file : String,
  line : Int,
  message : String,
) -> Json {
  let o : Map[String, Json] = Map([])
  o.set("code", Json::string(code))
  o.set("file", Json::string(file))
  o.set("line", Json::number(line.to_double()))
  o.set("message", Json::string(message))
  Json::object(o)
}

///|
pub fn uifc_evaluate_purity_json(input_json : String) -> String {
  let root = match parse_json_safe(input_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let target_set : Map[String, Bool] = Map([])
  for f in obj_get_str_array(root, "targetFiles") {
    target_set.set(f, true)
  }
  let fn_meta : Map[Int, (String, String, Int)] = Map([])
  match root.get("fnMeta") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) =>
            fn_meta.set(
              obj_get_int(m, "id", -1),
              (
                obj_get_str(m, "label", "<fn>"),
                obj_get_str(m, "file", ""),
                obj_get_int(m, "line", 1),
              ),
            )
          None => ()
        }
      }
    _ => ()
  }
  let violations : Array[Json] = []
  let fn_direct : Map[Int, Array[(Int, String)]] = Map([])

  fn record_direct(fn_id : Int, file : String, line : Int, msg : String) -> Unit {
    if fn_id < 0 {
      if target_set.get(file) == Some(true) {
        violations.push(uifc_make_violation("PURITY_VIOLATION", file, line, msg))
      }
      return
    }
    match fn_direct.get(fn_id) {
      Some(list) => list.push((line, msg))
      None => fn_direct.set(fn_id, [(line, msg)])
    }
  }

  match root.get("events") {
    Some(Array(evs)) =>
      for ev_val in evs {
        let ev = match j_obj(ev_val) {
          Some(m) => m
          None => continue
        }
        let kind = obj_get_str(ev, "kind", "")
        let fn_id = obj_get_int(ev, "fnId", -1)
        let file = obj_get_str(ev, "file", "")
        let line = obj_get_int(ev, "line", 1)
        let is_target = target_set.get(file) == Some(true)
        if kind == "var" {
          record_direct(
            fn_id,
            file,
            line,
            "`var` declaration is forbidden in pure code",
          )
        } else if kind == "let" {
          if is_target {
            record_direct(
              fn_id,
              file,
              line,
              "Mutable `let` binding is forbidden in pure modules; use `const`",
            )
          }
        } else if kind == "assign-prop" {
          record_direct(
            fn_id,
            file,
            line,
            "Mutable property/index write '" +
            obj_get_str(ev, "text", "") +
            "' (including via const alias) is forbidden",
          )
        } else if kind == "assign-var" {
          record_direct(
            fn_id,
            file,
            line,
            "Variable reassignment '" +
            obj_get_str(ev, "text", "") +
            "' is forbidden",
          )
        } else if kind == "unary-mut" {
          record_direct(
            fn_id,
            file,
            line,
            "Mutating unary operator on '" +
            obj_get_str(ev, "text", "") +
            "' is forbidden",
          )
        } else if kind == "delete" {
          record_direct(
            fn_id,
            file,
            line,
            "Mutable 'delete " + obj_get_str(ev, "text", "") + "' is forbidden",
          )
        } else if kind == "global-ref" {
          let name = obj_get_str(ev, "name", "")
          let has_prop = obj_get_bool(ev, "hasProp", false)
          let prop = obj_get_str(ev, "prop", "")
          let prop_line = obj_get_int(ev, "propLine", line)
          if !uifc_is_pure_global(name) {
            record_direct(
              fn_id,
              file,
              line,
              "Non-allowlisted global/ambient reference '" +
              name +
              "' is forbidden in pure code",
            )
          } else if name == "Math" || name == "Object" || name == "Array" {
            if !has_prop {
              record_direct(
                fn_id,
                file,
                line,
                "Destructuring/aliasing '" +
                name +
                "' is forbidden in pure code; call allowlisted static helpers directly",
              )
            } else {
              let ok = (name == "Math" && uifc_is_pure_math_prop(prop)) ||
                (name == "Object" && uifc_is_pure_object_prop(prop)) ||
                (name == "Array" && uifc_is_pure_array_static_prop(prop))
              if !ok {
                record_direct(
                  fn_id,
                  file,
                  prop_line,
                  "Non-allowlisted static member '" +
                  name +
                  "." +
                  prop +
                  "' is forbidden in pure code",
                )
              }
            }
          } else if name == "Number" && has_prop && !uifc_is_pure_number_prop(prop) {
            record_direct(
              fn_id,
              file,
              prop_line,
              "Non-allowlisted 'Number." + prop + "' is forbidden in pure code",
            )
          }
        } else if kind == "regex-lit" {
          let text = obj_get_str(ev, "text", "")
          let mut last_slash = -1
          let mut j = text.length() - 1
          while j >= 0 {
            if text.code_unit_at(j).to_int() == 0x2F {
              last_slash = j
              break
            }
            j = j - 1
          }
          let flags = if last_slash >= 0 {
            slice_str(text, last_slash + 1, text.length())
          } else {
            ""
          }
          if str_contains(flags, "g") || str_contains(flags, "y") {
            record_direct(
              fn_id,
              file,
              line,
              "Stateful regex literal '" +
              text +
              "' with /g or /y flag mutates lastIndex and is forbidden in pure code",
            )
          }
        } else if kind == "new-expr" {
          let ctor = obj_get_str(ev, "name", "")
          if ctor != "Map" && ctor != "Set" && ctor != "RegExp" {
            record_direct(
              fn_id,
              file,
              line,
              "Impure constructor 'new " +
              ctor +
              "(...)' is forbidden in pure code",
            )
          } else if ctor == "RegExp" && obj_get_bool(ev, "hasFlagsArg", false) {
            let is_static = obj_get_bool(ev, "isStaticFlags", false)
            let flags_text = obj_get_str(ev, "flagsText", "")
            if !is_static ||
               str_contains(flags_text, "g") ||
               str_contains(flags_text, "y") {
              record_direct(
                fn_id,
                file,
                line,
                "RegExp constructor with dynamic or stateful (/g, /y) flags is forbidden in pure code",
              )
            }
          }
        } else if kind == "prop-access" {
          let prop = obj_get_str(ev, "prop", "")
          if prop == "bind" || prop == "call" || prop == "apply" {
            record_direct(
              fn_id,
              file,
              line,
              "Reflective/bound method escape '." +
              prop +
              "' is forbidden in pure code",
            )
          } else if is_target &&
                    obj_get_bool(ev, "isCallable", false) &&
                    !obj_get_bool(ev, "isStaticGlobal", false) &&
                    !obj_get_bool(ev, "isUserProp", false) &&
                    !uifc_is_pure_method(prop) {
            record_direct(
              fn_id,
              file,
              line,
              "Non-allowlisted method '." +
              prop +
              "' (default-deny in pure modules) is forbidden",
            )
          }
        } else if kind == "computed-call" {
          record_direct(
            fn_id,
            file,
            line,
            "Computed bracket call '" +
            obj_get_str(ev, "text", "") +
            "(...)' is forbidden in pure code",
          )
        } else if kind == "method-call" {
          let prop = obj_get_str(ev, "prop", "")
          if !obj_get_bool(ev, "isStaticGlobal", false) &&
             !obj_get_bool(ev, "isUserProp", false) &&
             !uifc_is_pure_method(prop) {
            record_direct(
              fn_id,
              file,
              line,
              "Non-allowlisted method call '." +
              prop +
              "()' is forbidden in pure code",
            )
          }
        }
      }
    _ => ()
  }

  let fn_callees : Map[Int, Array[Int]] = Map([])
  match root.get("callEdges") {
    Some(Array(edges)) =>
      for e in edges {
        match j_arr(e) {
          Some(pair) if pair.length() == 2 => {
            let caller = match j_num(pair[0]) {
              Some(n) => n.to_int()
              None => -1
            }
            let callee = match j_num(pair[1]) {
              Some(n) => n.to_int()
              None => -1
            }
            if caller >= 0 && callee >= 0 && caller != callee {
              match fn_callees.get(caller) {
                Some(list) => list.push(callee)
                None => fn_callees.set(caller, [callee])
              }
            }
          }
          _ => ()
        }
      }
    _ => ()
  }

  let fn_transitive : Map[Int, (Array[String], String)] = Map([])
  for entry in fn_direct {
    let (fid, reasons) = entry
    if reasons.length() > 0 {
      match fn_meta.get(fid) {
        Some((lbl, _, _)) => fn_transitive.set(fid, ([lbl], reasons[0].1))
        None => ()
      }
    }
  }
  let mut changed = true
  while changed {
    changed = false
    for entry in fn_callees {
      let (caller, callees) = entry
      if fn_transitive.contains(caller) {
        continue
      }
      for callee in callees {
        match fn_transitive.get(callee) {
          Some((chain, reason_msg)) => {
            let caller_lbl = match fn_meta.get(caller) {
              Some((l, _, _)) => l
              None => "<fn>"
            }
            let next_chain : Array[String] = [caller_lbl]
            for c in chain {
              next_chain.push(c)
            }
            fn_transitive.set(caller, (next_chain, reason_msg))
            changed = true
            break
          }
          None => ()
        }
      }
    }
  }

  for entry in fn_transitive {
    let (fid, (chain, reason_msg)) = entry
    let (lbl, file, line) = match fn_meta.get(fid) {
      Some(m) => m
      None => continue
    }
    if target_set.get(file) != Some(true) {
      continue
    }
    match fn_direct.get(fid) {
      Some(reasons) if reasons.length() > 0 =>
        for r in reasons {
          violations.push(
            uifc_make_violation("PURITY_VIOLATION", file, r.0, lbl + ": " + r.1),
          )
        }
      _ =>
        violations.push(
          uifc_make_violation(
            "TRANSITIVE_IMPURITY",
            file,
            line,
            join_strs(chain, " -> ") + ": indirect impure call (" + reason_msg + ")",
          ),
        )
    }
  }
  Json::array(violations).stringify()
}

///|
pub fn uifc_select_web_program_files(input_json : String) -> FixedArray[String] {
  let root = match parse_json_safe(input_json) {
    Some(Object(m)) => m
    _ => return FixedArray::make(0, "")
  }
  let selected : Map[String, Bool] = Map([])
  let queue : Array[String] = []
  for f in obj_get_str_array(root, "initialFiles") {
    if selected.get(f) != Some(true) {
      selected.set(f, true)
      queue.push(f)
    }
  }
  let importers_of : Map[String, Array[String]] = Map([])
  match root.get("edges") {
    Some(Array(arr)) =>
      for item in arr {
        match j_arr(item) {
          Some(pair) if pair.length() == 2 =>
            match (j_str(pair[0]), j_str(pair[1])) {
              (Some(target), Some(importer)) =>
                match importers_of.get(target) {
                  Some(list) => list.push(importer)
                  None => importers_of.set(target, [importer])
                }
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  let mut head = 0
  while head < queue.length() {
    let cur = queue[head]
    head = head + 1
    for imp in importers_of.get(cur).unwrap_or([]) {
      if selected.get(imp) != Some(true) {
        selected.set(imp, true)
        queue.push(imp)
      }
    }
  }
  let out : Array[String] = []
  for entry in selected {
    out.push(entry.0)
  }
  let sorted = sort_strings(out)
  FixedArray::makei(sorted.length(), fn(i) { sorted[i] })
}

///|
pub fn uifc_evaluate_editor_hub_boundaries_json(facts_json : String) -> String {
  let items = match parse_json_safe(facts_json) {
    Some(Array(a)) => a
    _ => return "[]"
  }
  let violations : Array[Json] = []
  for item in items {
    let f = match j_obj(item) {
      Some(m) => m
      None => continue
    }
    let kind = obj_get_str(f, "kind", "")
    let file = obj_get_str(f, "file", "")
    let line = obj_get_int(f, "line", 1)
    if kind == "selection-intersects-container" {
      violations.push(
        uifc_make_violation(
          "L0_SELECTION_ESCAPE_CONTAINMENT",
          file,
          line,
          "buildPlanFromDomSelection must not accept selections merely intersecting `container` (allows unfocused browser Cmd/Ctrl+A to wipe Flow text).",
        ),
      )
    } else if kind == "selection-missing-contains" {
      violations.push(
        uifc_make_violation(
          "L0_SELECTION_ESCAPE_CONTAINMENT",
          file,
          line,
          "buildPlanFromDomSelection must require `container.contains(range.commonAncestorContainer)` before mutating Flow blocks.",
        ),
      )
    } else if kind == "pool-missing-handlers" {
      violations.push(
        uifc_make_violation(
          "CRDT_POOL_MISSING_REJECTION_HANDLER",
          file,
          line,
          "useChannelBlockYjsPool must wire both `onSessionCommitted` and `onSessionRejected` so late CRDT flush rejections clear optimistic local commits.",
        ),
      )
    } else if kind == "do-host-missing-reconcile-call" {
      violations.push(
        uifc_make_violation(
          "DO_HOST_BYPASS_DORMANT_RECONCILE",
          file,
          line,
          "ChannelBlockDoHost.loadPersistedAndReconcile must verify dormant snapshots via `blockSessionDormantReloadAction`.",
        ),
      )
    } else if kind == "do-host-direct-ensure-loaded" {
      let method_name = obj_get_str(f, "name", "<anonymous>")
      violations.push(
        uifc_make_violation(
          "DO_HOST_BYPASS_DORMANT_RECONCILE",
          file,
          line,
          "ChannelBlockDoHost." +
          method_name +
          " must not call ensureLoaded() directly; route all cold and post-hibernation reloads through loadPersistedAndReconcile().",
        ),
      )
    } else if kind == "do-host-missing-reconcile-method" {
      violations.push(
        uifc_make_violation(
          "DO_HOST_BYPASS_DORMANT_RECONCILE",
          file,
          line,
          "ChannelBlockDoHost must define `loadPersistedAndReconcile` as the single dormant reload gate.",
        ),
      )
    } else if kind == "session-tombstone-unguarded" {
      let method_name = obj_get_str(f, "name", "")
      violations.push(
        uifc_make_violation(
          "DO_SESSION_ATTACHMENT_TOMBSTONE_UNGUARDED",
          file,
          line,
          "ChannelBlockSession." +
          method_name +
          " must check `this.hasAttachments` before allowing empty-block tombstoning.",
        ),
      )
    } else if kind == "session-transient-rollback" {
      violations.push(
        uifc_make_violation(
          "DO_SESSION_TRANSIENT_TOMBSTONE_ROLLBACK",
          file,
          line,
          "ChannelBlockSession.performFlush must not roll back `this.fragment` to `this.committedBody` on transient persistence failures; gate rollback strictly on permanent rejection.",
        ),
      )
    } else if kind == "session-zero-client-unpersisted" {
      violations.push(
        uifc_make_violation(
          "DO_SESSION_ZERO_CLIENT_STREAM_UNPERSISTED",
          file,
          line,
          "ChannelBlockSession.closeAgentStream must persist the updated snapshot even when 0 human Yjs clients are connected.",
        ),
      )
    } else if kind == "open-bundle-missing-gate" {
      violations.push(
        uifc_make_violation(
          "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED",
          file,
          line,
          "applyChannelOpenBundleToCaches must gate channel-scoped sidecar writes behind `canApplyChannelOpenBundleSidecars` and advance the watermark via `recordChannelOpenBundleSidecarRevision`.",
        ),
      )
    } else if kind == "open-bundle-key-before-gate" {
      violations.push(
        uifc_make_violation(
          "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED",
          file,
          line,
          "Channel-scoped sidecar key \"" +
          obj_get_str(f, "name", "") +
          "\" must be written strictly after the monotonic `canApplyChannelOpenBundleSidecars` gate.",
        ),
      )
    } else if kind == "open-bundle-call-before-gate" {
      violations.push(
        uifc_make_violation(
          "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED",
          file,
          line,
          "Channel-scoped sidecar helper `" +
          obj_get_str(f, "name", "") +
          "()` must run strictly after the monotonic `canApplyChannelOpenBundleSidecars` gate.",
        ),
      )
    } else if kind == "crosstab-tail-upsert" {
      violations.push(
        uifc_make_violation(
          "CROSSTAB_CATALOG_UPSERT_UNGUARDED",
          file,
          line,
          "Cross-tab `channel-upsert` broadcast handler must merge through `mergePeerBroadcastChannel` instead of raw `replaceChannel`.",
        ),
      )
    } else if kind == "crosstab-admin-hydrate" {
      violations.push(
        uifc_make_violation(
          "CROSSTAB_CATALOG_UPSERT_UNGUARDED",
          file,
          line,
          "mergeChannelListHydratedFields must merge `contentAuthority` via `mergeMonotonicChannelAuthority` and `historyHeadSequence` via `mergeMonotonicSequence`.",
        ),
      )
    } else if kind == "doc-patch-unguarded-recall" {
      violations.push(
        uifc_make_violation(
          "DOC_PATCH_UNGUARDED_ATTACHMENT_RECALL",
          file,
          line,
          "planChannelDocumentPatch must guard every `{ kind: \"recall\" }` emission on `hasAttachments` so attachment-bearing chunks are edited instead of recalled.",
        ),
      )
    }
  }
  Json::array(violations).stringify()
}

///|
pub fn uifc_classify_write_cap_method(
  method_name : String,
  is_write_cap_recv : Bool,
  is_pm_tx_recv : Bool,
  is_yjs_recv : Bool,
  is_bracket : Bool,
) -> String {
  if uifc_is_domain_write_method(method_name) {
    return if is_bracket {
      "[\"" + method_name + "\"]()"
    } else {
      "." + method_name + "()"
    }
  }
  if method_name == "dispatch" && is_write_cap_recv {
    return if is_bracket {
      "EditorView[\"dispatch\"]()"
    } else {
      "EditorView.dispatch()"
    }
  }
  if uifc_is_pm_tx_method(method_name) && is_pm_tx_recv {
    return if is_bracket {
      "Transaction[\"" + method_name + "\"]()"
    } else {
      "Transaction." + method_name + "()"
    }
  }
  if !is_bracket &&
     (method_name == "insert" || method_name == "delete") &&
     is_yjs_recv {
    return "Yjs." + method_name + "()"
  }
  ""
}

///|
pub fn uifc_check_is_write_cap_fn(name : String) -> Bool {
  uifc_is_write_cap_fn(name)
}

///|
pub fn uifc_check_is_static_write_method(name : String) -> Bool {
  uifc_is_domain_write_method(name) ||
  name == "dispatch" ||
  uifc_is_pm_tx_method(name) ||
  name == "insert" ||
  name == "delete"
}

///|
pub fn uifc_solve_ifc_dataflow_json(input_json : String) -> String {
  let root = match parse_json_safe(input_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let use_demand = obj_get_bool(root, "useDemandDriven", false)
  let max_iters = obj_get_int(root, "maxIterations", 512)
  let target_files = obj_get_str_array(root, "targetFiles")
  let target_set : Map[String, Bool] = Map([])
  for f in target_files {
    target_set.set(f, true)
  }

  let tainted_syms : Map[Int, String] = Map([])
  match root.get("seedTaintedSyms") {
    Some(Array(arr)) =>
      for item in arr {
        match j_arr(item) {
          Some(pair) if pair.length() == 2 =>
            match (j_num(pair[0]), j_str(pair[1])) {
              (Some(sid), Some(reason)) => tainted_syms.set(sid.to_int(), reason)
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  let write_cap_syms : Map[Int, String] = Map([])
  match root.get("seedWriteCapSyms") {
    Some(Array(arr)) =>
      for item in arr {
        match j_arr(item) {
          Some(pair) if pair.length() == 2 =>
            match (j_num(pair[0]), j_str(pair[1])) {
              (Some(sid), Some(cap)) => write_cap_syms.set(sid.to_int(), cap)
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  let fn_param_to_ret : Map[Int, Map[Int, Bool]] = Map([])
  match root.get("fnParamToReturn") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => {
            let fid = obj_get_int(m, "fnId", -1)
            let pset : Map[Int, Bool] = Map([])
            match m.get("params") {
              Some(Array(ps)) =>
                for p in ps {
                  match j_num(p) {
                    Some(n) => pset.set(n.to_int(), true)
                    None => ()
                  }
                }
              _ => ()
            }
            if fid >= 0 {
              fn_param_to_ret.set(fid, pset)
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  let fn_param_to_sink : Map[Int, Map[Int, String]] = Map([])
  match root.get("fnParamToSink") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => {
            let fid = obj_get_int(m, "fnId", -1)
            let smap : Map[Int, String] = Map([])
            match m.get("sinks") {
              Some(Array(ss)) =>
                for s in ss {
                  match j_arr(s) {
                    Some(pair) if pair.length() == 2 =>
                      match (j_num(pair[0]), j_str(pair[1])) {
                        (Some(idx), Some(cap)) => smap.set(idx.to_int(), cap)
                        _ => ()
                      }
                    _ => ()
                  }
                }
              _ => ()
            }
            if fid >= 0 {
              fn_param_to_sink.set(fid, smap)
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  let write_cap_returns : Map[Int, String] = Map([])
  match root.get("seedWriteCapReturns") {
    Some(Array(arr)) =>
      for item in arr {
        match j_arr(item) {
          Some(pair) if pair.length() == 2 =>
            match (j_num(pair[0]), j_str(pair[1])) {
              (Some(fid), Some(cap)) => write_cap_returns.set(fid.to_int(), cap)
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  let fn_invokes_wc : Map[Int, String] = Map([])
  match root.get("seedFnInvokesWriteCap") {
    Some(Array(arr)) =>
      for item in arr {
        match j_arr(item) {
          Some(pair) if pair.length() == 2 =>
            match (j_num(pair[0]), j_str(pair[1])) {
              (Some(fid), Some(cap)) => fn_invokes_wc.set(fid.to_int(), cap)
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }

  let fn_file : Map[Int, String] = Map([])
  let fn_name_map : Map[Int, String] = Map([])
  let fn_params : Map[Int, Array[Array[Int]]] = Map([])
  let fn_param_names : Map[Int, Array[String]] = Map([])
  let fn_param_obj_bindings : Map[Int, Map[Int, Array[(String, Array[Int])]]] = Map([])
  let fn_param_cb_calls : Map[Int, Array[(Int, Array[Json])]] = Map([])
  let fn_exports : Map[Int, (Bool, Array[String])] = Map([])

  match root.get("functions") {
    Some(Array(fns)) =>
      for fv in fns {
        let fm = match j_obj(fv) {
          Some(m) => m
          None => continue
        }
        let fid = obj_get_int(fm, "id", -1)
        if fid < 0 {
          continue
        }
        fn_file.set(fid, obj_get_str(fm, "file", ""))
        fn_name_map.set(fid, obj_get_str(fm, "name", "<fn>"))
        let psyms : Array[Array[Int]] = []
        match fm.get("paramSyms") {
          Some(Array(arr)) =>
            for item in arr {
              let syms : Array[Int] = []
              match j_arr(item) {
                Some(a) =>
                  for sv in a {
                    match j_num(sv) {
                      Some(n) => syms.push(n.to_int())
                      None => ()
                    }
                  }
                None => ()
              }
              psyms.push(syms)
            }
          _ => ()
        }
        fn_params.set(fid, psyms)
        fn_param_names.set(fid, obj_get_str_array(fm, "paramNames"))
        let obj_b : Map[Int, Array[(String, Array[Int])]] = Map([])
        match fm.get("paramObjBindings") {
          Some(Array(arr)) =>
            for item in arr {
              match j_obj(item) {
                Some(om) => {
                  let pidx = obj_get_int(om, "paramIdx", -1)
                  let entries : Array[(String, Array[Int])] = []
                  match om.get("props") {
                    Some(Array(ps)) =>
                      for pv in ps {
                        match j_obj(pv) {
                          Some(pm) => {
                            let syms : Array[Int] = []
                            match pm.get("syms") {
                              Some(Array(sa)) =>
                                for sv in sa {
                                  match j_num(sv) {
                                    Some(n) => syms.push(n.to_int())
                                    None => ()
                                  }
                                }
                              _ => ()
                            }
                            entries.push((obj_get_str(pm, "key", ""), syms))
                          }
                          None => ()
                        }
                      }
                    _ => ()
                  }
                  if pidx >= 0 {
                    obj_b.set(pidx, entries)
                  }
                }
                None => ()
              }
            }
          _ => ()
        }
        fn_param_obj_bindings.set(fid, obj_b)
        let cb_calls : Array[(Int, Array[Json])] = []
        match fm.get("paramCallbackCalls") {
          Some(Array(arr)) =>
            for item in arr {
              match j_obj(item) {
                Some(cm) => {
                  let psym = obj_get_int(cm, "paramSym", -1)
                  let args = match cm.get("args") {
                    Some(Array(a)) => a
                    _ => []
                  }
                  if psym >= 0 {
                    cb_calls.push((psym, args))
                  }
                }
                None => ()
              }
            }
          _ => ()
        }
        fn_param_cb_calls.set(fid, cb_calls)
        let is_all_exp = obj_get_bool(fm, "exportsAll", false)
        let exp_names = obj_get_str_array(fm, "exportNames")
        fn_exports.set(fid, (is_all_exp, exp_names))
      }
    _ => ()
  }

  let sym_fn_decl : Map[Int, Int] = Map([])
  match root.get("symFnDecls") {
    Some(Array(arr)) =>
      for item in arr {
        match j_arr(item) {
          Some(pair) if pair.length() == 2 =>
            match (j_num(pair[0]), j_num(pair[1])) {
              (Some(s), Some(f)) => sym_fn_decl.set(s.to_int(), f.to_int())
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }

  let sym_exports : Map[String, Map[Int, Array[String]]] = Map([])
  match root.get("fileExportedSyms") {
    Some(Object(fm)) =>
      for entry in fm {
        let smap : Map[Int, Array[String]] = Map([])
        match j_arr(entry.1) {
          Some(arr) =>
            for item in arr {
              match j_obj(item) {
                Some(im) =>
                  smap.set(
                    obj_get_int(im, "sym", -1),
                    obj_get_str_array(im, "names"),
                  )
                None => ()
              }
            }
          None => ()
        }
        sym_exports.set(entry.0, smap)
      }
    _ => ()
  }

  let files_ir : Array[(String, Json)] = []
  match root.get("files") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => {
            let fname = obj_get_str(m, "file", "")
            match m.get("body") {
              Some(b) => files_ir.push((fname, b))
              None => ()
            }
          }
          None => ()
        }
      }
    _ => ()
  }

  let tainted_returns : Map[Int, String] = Map([])
  let assigned_fns : Map[Int, Array[Int]] = Map([])
  let setter_to_getter : Map[Int, Int] = Map([])
  let newly_tainted_exports : Map[String, (Bool, Array[String])] = Map([])
  let newly_activated_files : Array[String] = []
  let activated_file_set : Map[String, Bool] = Map([])
  for fpair in files_ir {
    activated_file_set.set(fpair.0, true)
  }

  fn record_exported_taint(file : String, is_all : Bool, names : Array[String]) -> Unit {
    if !use_demand {
      return
    }
    if is_all {
      newly_tainted_exports.set(file, (true, []))
      return
    }
    if names.length() == 0 {
      return
    }
    match newly_tainted_exports.get(file) {
      Some((true, _)) => ()
      Some((false, existing)) => {
        for n in names {
          if !ci_str_in_array(existing, n) {
            existing.push(n)
          }
        }
        newly_tainted_exports.set(file, (false, existing))
      }
      None => {
        let copy : Array[String] = []
        for n in names {
          copy.push(n)
        }
        newly_tainted_exports.set(file, (false, copy))
      }
    }
  }

  fn mark_sym(file : String, sid : Int, reason : String) -> Bool {
    if sid < 0 || tainted_syms.contains(sid) {
      return false
    }
    tainted_syms.set(sid, reason)
    match sym_exports.get(file) {
      Some(smap) =>
        match smap.get(sid) {
          Some(names) => record_exported_taint(file, false, names)
          None => ()
        }
      None => ()
    }
    true
  }

  fn mark_wc(sid : Int, cap : String) -> Bool {
    if sid < 0 || write_cap_syms.contains(sid) {
      return false
    }
    write_cap_syms.set(sid, cap)
    true
  }

  fn record_assigned_fn(sid : Int, fid : Int) -> Bool {
    if sid < 0 || fid < 0 {
      return false
    }
    match assigned_fns.get(sid) {
      Some(list) => {
        for x in list {
          if x == fid {
            return false
          }
        }
        list.push(fid)
        true
      }
      None => {
        assigned_fns.set(sid, [fid])
        true
      }
    }
  }

  fn resolve_callees(expr : Json, depth : Int) -> Array[Int] {
    if depth > 12 {
      return []
    }
    let m = match j_obj(expr) {
      Some(o) => o
      None => return []
    }
    let k = obj_get_str(m, "k", "")
    if k == "fn" {
      let fid = obj_get_int(m, "fnId", -1)
      return if fid >= 0 { [fid] } else { [] }
    }
    if k == "cond" {
      let out : Array[Int] = []
      match m.get("t") {
        Some(te) =>
          for f in resolve_callees(te, depth + 1) {
            out.push(f)
          }
        None => ()
      }
      match m.get("e") {
        Some(ee) =>
          for f in resolve_callees(ee, depth + 1) {
            let mut dup = false
            for x in out {
              if x == f {
                dup = true
                break
              }
            }
            if !dup {
              out.push(f)
            }
          }
        None => ()
      }
      return out
    }
    if k == "call" {
      match m.get("callee") {
        Some(Object(cm)) if obj_get_str(cm, "k", "") == "prop" &&
                            obj_get_str(cm, "m", "") == "bind" =>
          match cm.get("o") {
            Some(target) => return resolve_callees(target, depth + 1)
            None => return []
          }
        _ => return []
      }
    }
    if k == "id" || k == "prop" || k == "elem" {
      let sid = obj_get_int(m, "s", -1)
      if sid < 0 {
        return []
      }
      let out : Array[Int] = []
      match sym_fn_decl.get(sid) {
        Some(f) => out.push(f)
        None => ()
      }
      match assigned_fns.get(sid) {
        Some(list) =>
          for f in list {
            let mut dup = false
            for x in out {
              if x == f {
                dup = true
                break
              }
            }
            if !dup {
              out.push(f)
            }
          }
        None => ()
      }
      return out
    }
    []
  }

  fn resolve_wc(expr : Json, include_containers : Bool, depth : Int) -> String {
    if depth > 12 {
      return ""
    }
    let m = match j_obj(expr) {
      Some(o) => o
      None => return ""
    }
    let k = obj_get_str(m, "k", "")
    if k == "id" {
      let wc = obj_get_str(m, "wc", "")
      if wc.length() > 0 {
        return wc
      }
      let sid = obj_get_int(m, "s", -1)
      return write_cap_syms.get(sid).unwrap_or("")
    }
    if k == "prop" {
      let meth = obj_get_str(m, "m", "")
      if meth == "bind" || meth == "call" || meth == "apply" {
        match m.get("o") {
          Some(o) => return resolve_wc(o, false, depth + 1)
          None => return ""
        }
      }
      let wc = obj_get_str(m, "wc", "")
      if wc.length() > 0 {
        return wc
      }
      let sid = obj_get_int(m, "s", -1)
      return write_cap_syms.get(sid).unwrap_or("")
    }
    if k == "elem" {
      let wc = obj_get_str(m, "wc", "")
      if wc.length() > 0 {
        return wc
      }
      match m.get("o") {
        Some(o) => {
          let recv_cap = resolve_wc(o, true, depth + 1)
          if recv_cap.length() > 0 {
            return recv_cap + "[...]"
          }
        }
        None => ()
      }
      return ""
    }
    if k == "cond" {
      let t_cap = match m.get("t") {
        Some(te) => resolve_wc(te, false, depth + 1)
        None => ""
      }
      if t_cap.length() > 0 {
        return t_cap
      }
      return match m.get("e") {
        Some(ee) => resolve_wc(ee, false, depth + 1)
        None => ""
      }
    }
    if k == "call" {
      match m.get("callee") {
        Some(Object(cm)) if obj_get_str(cm, "k", "") == "prop" &&
                            obj_get_str(cm, "m", "") == "bind" =>
          match cm.get("o") {
            Some(target) => return resolve_wc(target, false, depth + 1)
            None => return ""
          }
        Some(callee) =>
          for fid in resolve_callees(callee, depth + 1) {
            match write_cap_returns.get(fid) {
              Some(cap) => return cap
              None => ()
            }
          }
        None => ()
      }
      return ""
    }
    if include_containers && k == "obj" {
      match m.get("props") {
        Some(Array(ps)) =>
          for pv in ps {
            match j_obj(pv) {
              Some(pm) =>
                match pm.get("e") {
                  Some(pe) => {
                    let c = resolve_wc(pe, true, depth + 1)
                    if c.length() > 0 {
                      return c
                    }
                  }
                  None => ()
                }
              None => ()
            }
          }
        _ => ()
      }
    } else if include_containers && k == "arr" {
      match m.get("els") {
        Some(Array(els)) =>
          for el in els {
            let c = resolve_wc(el, true, depth + 1)
            if c.length() > 0 {
              return c
            }
          }
        _ => ()
      }
    }
    ""
  }

  fn is_callable_wc(expr : Json, depth : Int) -> String {
    resolve_wc(expr, false, depth)
  }

  fn expr_wc(expr : Json, depth : Int) -> String {
    resolve_wc(expr, true, depth)
  }

  fn expr_taint(expr : Json, depth : Int) -> String {
    if depth > 24 {
      return ""
    }
    let m = match j_obj(expr) {
      Some(o) => o
      None => return ""
    }
    let k = obj_get_str(m, "k", "")
    if k == "lit" || k == "fn" {
      return ""
    }
    if k == "id" {
      let sid = obj_get_int(m, "s", -1)
      match tainted_syms.get(sid) {
        Some(t) => return t
        None => ()
      }
      return obj_get_str(m, "dt", "")
    }
    if k == "prop" {
      let o_t = match m.get("o") {
        Some(o) => expr_taint(o, depth + 1)
        None => ""
      }
      if o_t.length() > 0 {
        return o_t
      }
      return obj_get_str(m, "dt", "")
    }
    if k == "elem" {
      let o_t = match m.get("o") {
        Some(o) => expr_taint(o, depth + 1)
        None => ""
      }
      if o_t.length() > 0 {
        return o_t
      }
      let a_t = match m.get("a") {
        Some(a) => expr_taint(a, depth + 1)
        None => ""
      }
      if a_t.length() > 0 {
        return a_t
      }
      return obj_get_str(m, "dt", "")
    }
    if k == "bin" {
      let l_t = match m.get("l") {
        Some(l) => expr_taint(l, depth + 1)
        None => ""
      }
      if l_t.length() > 0 {
        return l_t
      }
      return match m.get("r") {
        Some(r) => expr_taint(r, depth + 1)
        None => ""
      }
    }
    if k == "un" {
      return match m.get("e") {
        Some(e) => expr_taint(e, depth + 1)
        None => ""
      }
    }
    if k == "cond" {
      let c_t = match m.get("c") {
        Some(c) => expr_taint(c, depth + 1)
        None => ""
      }
      if c_t.length() > 0 {
        return c_t
      }
      let t_t = match m.get("t") {
        Some(t) => expr_taint(t, depth + 1)
        None => ""
      }
      if t_t.length() > 0 {
        return t_t
      }
      return match m.get("e") {
        Some(e) => expr_taint(e, depth + 1)
        None => ""
      }
    }
    if k == "obj" {
      match m.get("props") {
        Some(Array(ps)) =>
          for pv in ps {
            match j_obj(pv) {
              Some(pm) =>
                match pm.get("e") {
                  Some(pe) => {
                    let t = expr_taint(pe, depth + 1)
                    if t.length() > 0 {
                      return t
                    }
                  }
                  None => ()
                }
              None => ()
            }
          }
        _ => ()
      }
      return ""
    }
    if k == "arr" || k == "tpl" {
      match m.get("els") {
        Some(Array(els)) =>
          for el in els {
            let t = expr_taint(el, depth + 1)
            if t.length() > 0 {
              return t
            }
          }
        _ => ()
      }
      return ""
    }
    if k == "call" {
      let dt = obj_get_str(m, "dt", "")
      if dt.length() > 0 {
        return dt
      }
      match m.get("callee") {
        Some(Object(cm)) if obj_get_str(cm, "k", "") == "prop" =>
          match cm.get("o") {
            Some(o) => {
              let rt = expr_taint(o, depth + 1)
              if rt.length() > 0 {
                return rt
              }
            }
            None => ()
          }
        _ => ()
      }
      let args = match m.get("args") {
        Some(Array(a)) => a
        _ => []
      }
      let tainted_args : Array[(Int, String)] = []
      for idx = 0; idx < args.length(); idx = idx + 1 {
        let at = expr_taint(args[idx], depth + 1)
        if at.length() > 0 {
          tainted_args.push((idx, at))
        }
      }
      match m.get("callee") {
        Some(callee) =>
          for fid in resolve_callees(callee, 0) {
            if tainted_args.length() > 0 {
              match fn_param_to_ret.get(fid) {
                Some(rset) =>
                  for pair in tainted_args {
                    if rset.get(pair.0) == Some(true) {
                      return pair.1
                    }
                  }
                None => ()
              }
            }
            match tainted_returns.get(fid) {
              Some(tr) => return tr
              None => ()
            }
          }
        None => ()
      }
      if obj_get_bool(m, "isPassThrough", false) && tainted_args.length() > 0 {
        return tainted_args[0].1
      }
      return ""
    }
    obj_get_str(m, "dt", "")
  }

  let mut changed = true
  let mut iter = 0
  while changed && iter < max_iters {
    changed = false
    iter = iter + 1
    for fpair in files_ir {
      let (cur_file, file_body) = fpair

      fn prop_node(expr : Json, pc_taint : String, encl_fn : Int) -> Unit {
        let m = match j_obj(expr) {
          Some(o) => o
          None => return
        }
        let k = obj_get_str(m, "k", "")
        if k == "block" {
          match m.get("stmts") {
            Some(Array(ss)) => {
              let mut seq_pc = pc_taint
              for st in ss {
                prop_node(st, seq_pc, encl_fn)
                if seq_pc.length() == 0 {
                  match j_obj(st) {
                    Some(sm) => {
                      let sk = obj_get_str(sm, "k", "")
                      if (sk == "if" || sk == "switch") &&
                         obj_get_bool(sm, "hasEarlyExit", false) {
                        match sm.get("c") {
                          Some(c) => {
                            let ct = expr_taint(c, 0)
                            if ct.length() > 0 {
                              seq_pc = ct
                            }
                          }
                          None => ()
                        }
                      }
                    }
                    None => ()
                  }
                }
              }
            }
            _ => ()
          }
          return
        }
        if k == "var" {
          match m.get("init") {
            Some(init_e) => {
              let syms : Array[Int] = []
              match m.get("syms") {
                Some(Array(sa)) =>
                  for sv in sa {
                    match j_num(sv) {
                      Some(n) => syms.push(n.to_int())
                      None => ()
                    }
                  }
                _ => ()
              }
              let t = if pc_taint.length() > 0 { pc_taint } else { expr_taint(init_e, 0) }
              if t.length() > 0 {
                for sym in syms {
                  if mark_sym(cur_file, sym, t) {
                    changed = true
                  }
                }
              }
              if obj_get_bool(m, "isObjDestructure", false) {
                match m.get("destructuredCaps") {
                  Some(Array(dcs)) =>
                    for dc in dcs {
                      match j_arr(dc) {
                        Some(pair) if pair.length() == 2 =>
                          match (j_num(pair[0]), j_str(pair[1])) {
                            (Some(s), Some(cap)) =>
                              if mark_wc(s.to_int(), cap) {
                                changed = true
                              }
                            _ => ()
                          }
                        _ => ()
                      }
                    }
                  _ => ()
                }
              } else {
                let cap = expr_wc(init_e, 0)
                if cap.length() > 0 {
                  for sym in syms {
                    if mark_wc(sym, cap) {
                      changed = true
                    }
                  }
                }
              }
              let var_sym = obj_get_int(m, "varSym", -1)
              if var_sym >= 0 {
                for fid in resolve_callees(init_e, 0) {
                  if record_assigned_fn(var_sym, fid) {
                    changed = true
                  }
                }
              }
              match m.get("statePair") {
                Some(Array(sp)) if sp.length() == 2 =>
                  match (j_num(sp[0]), j_num(sp[1])) {
                    (Some(gs), Some(ss)) =>
                      setter_to_getter.set(ss.to_int(), gs.to_int())
                    _ => ()
                  }
                _ => ()
              }
              let state_sym = obj_get_int(m, "useStateSym", -1)
              if state_sym >= 0 {
                match m.get("useStateInit") {
                  Some(usi) => {
                    let ti = expr_taint(usi, 0)
                    if ti.length() > 0 && mark_sym(cur_file, state_sym, ti) {
                      changed = true
                    }
                  }
                  None => ()
                }
              }
              prop_node(init_e, pc_taint, encl_fn)
            }
            None => ()
          }
          return
        }
        if k == "ret" {
          match m.get("e") {
            Some(re) => {
              if encl_fn >= 0 {
                if !tainted_returns.contains(encl_fn) {
                  let t = if pc_taint.length() > 0 { pc_taint } else { expr_taint(re, 0) }
                  if t.length() > 0 {
                    tainted_returns.set(encl_fn, t)
                    changed = true
                    match fn_exports.get(encl_fn) {
                      Some((is_all, names)) =>
                        record_exported_taint(cur_file, is_all, names)
                      None => ()
                    }
                  }
                }
                if !write_cap_returns.contains(encl_fn) {
                  let cap = expr_wc(re, 0)
                  if cap.length() > 0 {
                    write_cap_returns.set(encl_fn, cap)
                    changed = true
                  }
                }
              }
              prop_node(re, pc_taint, encl_fn)
            }
            None => ()
          }
          return
        }
        if k == "fnDecl" {
          let fid = obj_get_int(m, "fnId", -1)
          match m.get("body") {
            Some(b) => prop_node(b, pc_taint, fid)
            None => ()
          }
          return
        }
        if k == "if" {
          let c_node = m.get("c")
          let cond_t = if pc_taint.length() > 0 {
            pc_taint
          } else {
            match c_node {
              Some(c) => expr_taint(c, 0)
              None => ""
            }
          }
          match c_node {
            Some(c) => prop_node(c, pc_taint, encl_fn)
            None => ()
          }
          match m.get("t") {
            Some(t) => prop_node(t, cond_t, encl_fn)
            None => ()
          }
          match m.get("e") {
            Some(e) => prop_node(e, cond_t, encl_fn)
            None => ()
          }
          return
        }
        if k == "switch" {
          let c_node = m.get("c")
          let cond_t = if pc_taint.length() > 0 {
            pc_taint
          } else {
            match c_node {
              Some(c) => expr_taint(c, 0)
              None => ""
            }
          }
          match c_node {
            Some(c) => prop_node(c, pc_taint, encl_fn)
            None => ()
          }
          match m.get("cases") {
            Some(Array(cs)) =>
              for cl in cs {
                prop_node(cl, cond_t, encl_fn)
              }
            _ => ()
          }
          return
        }
        if k == "loop" {
          match m.get("init") {
            Some(init_s) => prop_node(init_s, pc_taint, encl_fn)
            None => ()
          }
          let c_node = m.get("c")
          let cond_t = if pc_taint.length() > 0 {
            pc_taint
          } else {
            match c_node {
              Some(c) => expr_taint(c, 0)
              None => ""
            }
          }
          match c_node {
            Some(c) => prop_node(c, pc_taint, encl_fn)
            None => ()
          }
          if cond_t.length() > 0 {
            match m.get("iterSyms") {
              Some(Array(is_arr)) =>
                for sv in is_arr {
                  match j_num(sv) {
                    Some(n) =>
                      if mark_sym(cur_file, n.to_int(), cond_t + " -> loop item") {
                        changed = true
                      }
                    None => ()
                  }
                }
              _ => ()
            }
          }
          match m.get("inc") {
            Some(inc) => prop_node(inc, cond_t, encl_fn)
            None => ()
          }
          match m.get("body") {
            Some(b) => prop_node(b, cond_t, encl_fn)
            None => ()
          }
          return
        }
        if k == "expr" {
          match m.get("e") {
            Some(e) => prop_node(e, pc_taint, encl_fn)
            None => ()
          }
        }
        if k == "fn" {
          let fid = obj_get_int(m, "fnId", -1)
          match m.get("bodyExpr") {
            Some(be) => {
              if fid >= 0 && !tainted_returns.contains(fid) {
                let t = if pc_taint.length() > 0 { pc_taint } else { expr_taint(be, 0) }
                if t.length() > 0 {
                  tainted_returns.set(fid, t)
                  changed = true
                  match fn_exports.get(fid) {
                    Some((is_all, names)) =>
                      record_exported_taint(cur_file, is_all, names)
                    None => ()
                  }
                }
              }
              if fid >= 0 && !write_cap_returns.contains(fid) {
                let cap = expr_wc(be, 0)
                if cap.length() > 0 {
                  write_cap_returns.set(fid, cap)
                  changed = true
                }
              }
              prop_node(be, pc_taint, fid)
            }
            None => ()
          }
          match m.get("bodyStmt") {
            Some(bs) => prop_node(bs, pc_taint, fid)
            None => ()
          }
          return
        }
        if k == "cond" {
          let c_node = m.get("c")
          let cond_t = if pc_taint.length() > 0 {
            pc_taint
          } else {
            match c_node {
              Some(c) => expr_taint(c, 0)
              None => ""
            }
          }
          match c_node {
            Some(c) => prop_node(c, pc_taint, encl_fn)
            None => ()
          }
          match m.get("t") {
            Some(te) => prop_node(te, cond_t, encl_fn)
            None => ()
          }
          match m.get("e") {
            Some(ee) => prop_node(ee, cond_t, encl_fn)
            None => ()
          }
          return
        }
        if k == "bin" {
          let op = obj_get_str(m, "op", "")
          if op == "&&" || op == "||" || op == "??" {
            let left_t = if pc_taint.length() > 0 {
              pc_taint
            } else {
              match m.get("l") {
                Some(l) => expr_taint(l, 0)
                None => ""
              }
            }
            match m.get("l") {
              Some(l) => prop_node(l, pc_taint, encl_fn)
              None => ()
            }
            match m.get("r") {
              Some(r) => prop_node(r, left_t, encl_fn)
              None => ()
            }
            return
          }
          if op == "=" {
            let lhs_sym = obj_get_int(m, "lhsSym", -1)
            let lhs_root_sym = obj_get_int(m, "lhsRootSym", -1)
            match m.get("r") {
              Some(rhs) => {
                for fid in resolve_callees(rhs, 0) {
                  if record_assigned_fn(lhs_sym, fid) {
                    changed = true
                  }
                }
                let cap = expr_wc(rhs, 0)
                if cap.length() > 0 {
                  if mark_wc(lhs_sym, cap) {
                    changed = true
                  }
                  if mark_wc(lhs_root_sym, cap) {
                    changed = true
                  }
                }
                let t = if pc_taint.length() > 0 { pc_taint } else { expr_taint(rhs, 0) }
                if t.length() > 0 {
                  if mark_sym(cur_file, lhs_root_sym, t) {
                    changed = true
                  }
                  if mark_sym(cur_file, lhs_sym, t) {
                    changed = true
                  }
                }
                prop_node(rhs, pc_taint, encl_fn)
              }
              None => ()
            }
            match m.get("l") {
              Some(l) => prop_node(l, pc_taint, encl_fn)
              None => ()
            }
            return
          }
          match m.get("l") {
            Some(l) => prop_node(l, pc_taint, encl_fn)
            None => ()
          }
          match m.get("r") {
            Some(r) => prop_node(r, pc_taint, encl_fn)
            None => ()
          }
          return
        }
        if k == "un" {
          match m.get("e") {
            Some(e) => prop_node(e, pc_taint, encl_fn)
            None => ()
          }
          return
        }
        if k == "prop" {
          match m.get("o") {
            Some(o) => prop_node(o, pc_taint, encl_fn)
            None => ()
          }
          return
        }
        if k == "elem" {
          match m.get("o") {
            Some(o) => prop_node(o, pc_taint, encl_fn)
            None => ()
          }
          match m.get("a") {
            Some(a) => prop_node(a, pc_taint, encl_fn)
            None => ()
          }
          return
        }
        if k == "obj" {
          match m.get("props") {
            Some(Array(ps)) =>
              for pv in ps {
                match j_obj(pv) {
                  Some(pm) =>
                    match pm.get("e") {
                      Some(pe) => prop_node(pe, pc_taint, encl_fn)
                      None => ()
                    }
                  None => ()
                }
              }
            _ => ()
          }
          return
        }
        if k == "arr" || k == "tpl" {
          match m.get("els") {
            Some(Array(els)) =>
              for el in els {
                prop_node(el, pc_taint, encl_fn)
              }
            _ => ()
          }
          return
        }
        if k == "call" {
          let args = match m.get("args") {
            Some(Array(a)) => a
            _ => []
          }
          match m.get("callee") {
            Some(callee) => {
              if encl_fn >= 0 && !fn_invokes_wc.contains(encl_fn) {
                let dcap = is_callable_wc(callee, 0)
                if dcap.length() > 0 {
                  fn_invokes_wc.set(encl_fn, dcap)
                  changed = true
                }
              }
              let callee_fns = resolve_callees(callee, 0)
              for fid in callee_fns {
                if encl_fn >= 0 &&
                   !fn_invokes_wc.contains(encl_fn) &&
                   fn_invokes_wc.contains(fid) {
                  fn_invokes_wc.set(encl_fn, fn_invokes_wc.get(fid).unwrap_or(""))
                  changed = true
                }
              }
              // Exported fn invoking its own callback param with tainted arg -> activate importers
              if use_demand && encl_fn >= 0 && args.length() > 0 {
                match callee {
                  Object(cm) if obj_get_str(cm, "k", "") == "id" => {
                    let call_sym = obj_get_int(cm, "s", -1)
                    if call_sym >= 0 {
                      let mut is_own_param = false
                      for ps in fn_params.get(encl_fn).unwrap_or([]) {
                        for s in ps {
                          if s == call_sym {
                            is_own_param = true
                            break
                          }
                        }
                      }
                      if is_own_param {
                        let mut has_t = pc_taint.length() > 0
                        if !has_t {
                          for a in args {
                            if expr_taint(a, 0).length() > 0 {
                              has_t = true
                              break
                            }
                          }
                        }
                        if has_t {
                          match fn_exports.get(encl_fn) {
                            Some((is_all, names)) =>
                              record_exported_taint(cur_file, is_all, names)
                            None => ()
                          }
                        }
                      }
                    }
                  }
                  _ => ()
                }
              }
              // React setState
              match callee {
                Object(cm) if obj_get_str(cm, "k", "") == "id" => {
                  let setter_sym = obj_get_int(cm, "s", -1)
                  match setter_to_getter.get(setter_sym) {
                    Some(state_sym) if args.length() > 0 => {
                      let tv = if pc_taint.length() > 0 {
                        pc_taint
                      } else {
                        expr_taint(args[0], 0)
                      }
                      if tv.length() > 0 &&
                         mark_sym(cur_file, state_sym, tv + " -> setState()") {
                        changed = true
                      }
                    }
                    _ => ()
                  }
                }
                _ => ()
              }
              // Container writes & .then/.forEach/.map
              match callee {
                Object(cm) if obj_get_str(cm, "k", "") == "prop" => {
                  let meth = obj_get_str(cm, "m", "")
                  if meth == "push" || meth == "unshift" || meth == "set" || meth == "add" {
                    let recv_sym = match cm.get("o") {
                      Some(Object(om)) => obj_get_int(om, "s", -1)
                      _ => -1
                    }
                    if recv_sym >= 0 {
                      for a in args {
                        let ta = if pc_taint.length() > 0 {
                          pc_taint
                        } else {
                          expr_taint(a, 0)
                        }
                        if ta.length() > 0 &&
                           mark_sym(
                             cur_file,
                             recv_sym,
                             ta + " -> ." + meth + "()",
                           ) {
                          changed = true
                        }
                      }
                    }
                  }
                  if (meth == "then" ||
                     meth == "forEach" ||
                     meth == "map" ||
                     meth == "flatMap" ||
                     meth == "filter") &&
                     args.length() > 0 {
                    let recv_t = match cm.get("o") {
                      Some(o) => expr_taint(o, 0)
                      None => ""
                    }
                    if recv_t.length() > 0 {
                      for cb_fid in resolve_callees(args[0], 0) {
                        let cb_params = fn_params.get(cb_fid).unwrap_or([])
                        if cb_params.length() > 0 {
                          for sym in cb_params[0] {
                            if mark_sym(
                                 cur_file,
                                 sym,
                                 recv_t + " -> ." + meth + "()",
                               ) {
                              changed = true
                            }
                          }
                        }
                      }
                    }
                  }
                }
                _ => ()
              }
              // Interprocedural propagation
              for fid in callee_fns {
                let same_file = fn_file.get(fid).unwrap_or("") == cur_file
                let psyms = fn_params.get(fid).unwrap_or([])
                let pnames = fn_param_names.get(fid).unwrap_or([])
                let obj_binds = fn_param_obj_bindings.get(fid)
                let cb_invokes = fn_param_cb_calls.get(fid).unwrap_or([])
                for idx = 0; idx < args.length(); idx = idx + 1 {
                  if idx >= psyms.length() {
                    break
                  }
                  let arg = args[idx]
                  if same_file {
                    let mut handled_obj = false
                    match (j_obj(arg), obj_binds) {
                      (Some(am), Some(ob_map)) if obj_get_str(am, "k", "") == "obj" =>
                        match ob_map.get(idx) {
                          Some(prop_entries) => {
                            handled_obj = true
                            let spread_t = if obj_get_bool(am, "hasSpread", false) {
                              expr_taint(arg, 0)
                            } else {
                              ""
                            }
                            let arg_props = match am.get("props") {
                              Some(Array(pa)) => pa
                              _ => []
                            }
                            for pe in prop_entries {
                              let (pkey, bsyms) = pe
                              let mut pt = if pc_taint.length() > 0 {
                                pc_taint
                              } else {
                                spread_t
                              }
                              if pt.length() == 0 {
                                for apv in arg_props {
                                  match j_obj(apv) {
                                    Some(apm) if obj_get_str(apm, "key", "") == pkey =>
                                      match apm.get("e") {
                                        Some(ae) => {
                                          pt = expr_taint(ae, 0)
                                          break
                                        }
                                        None => ()
                                      }
                                    _ => ()
                                  }
                                }
                              }
                              if pt.length() > 0 {
                                for sym in bsyms {
                                  if mark_sym(
                                       cur_file,
                                       sym,
                                       pt + " -> param '" + pkey + "'",
                                     ) {
                                    changed = true
                                  }
                                }
                              }
                            }
                          }
                          None => ()
                        }
                      _ => ()
                    }
                    if !handled_obj {
                      let t = if pc_taint.length() > 0 {
                        pc_taint
                      } else {
                        expr_taint(arg, 0)
                      }
                      if t.length() > 0 {
                        let pname = if idx < pnames.length() {
                          pnames[idx]
                        } else {
                          "arg"
                        }
                        for sym in psyms[idx] {
                          if mark_sym(
                               cur_file,
                               sym,
                               t + " -> param '" + pname + "'",
                             ) {
                            changed = true
                          }
                        }
                      }
                    }
                  }
                  let cap = expr_wc(arg, 0)
                  if cap.length() > 0 {
                    let cfile = fn_file.get(fid).unwrap_or("")
                    if cfile.length() > 0 &&
                       target_set.get(cfile) == Some(true) &&
                       activated_file_set.get(cfile) != Some(true) {
                      activated_file_set.set(cfile, true)
                      newly_activated_files.push(cfile)
                    }
                    for sym in psyms[idx] {
                      if mark_wc(sym, cap) {
                        changed = true
                      }
                    }
                  }
                  let cb_fns = resolve_callees(arg, 0)
                  if cb_fns.length() > 0 && psyms[idx].length() == 1 {
                    let psym = psyms[idx][0]
                    for inv in cb_invokes {
                      if inv.0 == psym {
                        for cidx = 0; cidx < inv.1.length(); cidx = cidx + 1 {
                          let ct = expr_taint(inv.1[cidx], 0)
                          if ct.length() > 0 {
                            for cb_fid in cb_fns {
                              let cb_ps = fn_params.get(cb_fid).unwrap_or([])
                              if cidx < cb_ps.length() {
                                for sym in cb_ps[cidx] {
                                  if mark_sym(
                                       cur_file,
                                       sym,
                                       ct + " -> callback",
                                     ) {
                                    changed = true
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
              prop_node(callee, pc_taint, encl_fn)
            }
            None => ()
          }
          for a in args {
            prop_node(a, pc_taint, encl_fn)
          }
        }
      }

      prop_node(file_body, "", -1)
    }
  }

  // Final sink check pass
  let violations : Array[Json] = []
  let seen_keys : Map[String, Bool] = Map([])
  fn add_v(code : String, file : String, line : Int, msg : String) -> Unit {
    let key = code + ":" + file + ":" + line.to_string() + ":" + msg
    if seen_keys.get(key) == Some(true) {
      return
    }
    seen_keys.set(key, true)
    violations.push(uifc_make_violation(code, file, line, msg))
  }

  if changed {
    let first_f = if target_files.length() > 0 { target_files[0] } else { "<program>" }
    add_v(
      "FIXED_POINT_NOT_CONVERGED",
      first_f,
      1,
      "IFC taint fixed-point did not converge within " +
      max_iters.to_string() +
      " iterations (fail-closed)",
    )
  }

  for fpair in files_ir {
    let (cur_file, file_body) = fpair
    if target_set.get(cur_file) != Some(true) {
      continue
    }

    fn check_node(expr : Json, pc_taint : String) -> Unit {
      let m = match j_obj(expr) {
        Some(o) => o
        None => return
      }
      let k = obj_get_str(m, "k", "")
      if k == "block" {
        match m.get("stmts") {
          Some(Array(ss)) => {
            let mut seq_pc = pc_taint
            for st in ss {
              check_node(st, seq_pc)
              if seq_pc.length() == 0 {
                match j_obj(st) {
                  Some(sm) => {
                    let sk = obj_get_str(sm, "k", "")
                    if (sk == "if" || sk == "switch") &&
                       obj_get_bool(sm, "hasEarlyExit", false) {
                      match sm.get("c") {
                        Some(c) => {
                          let ct = expr_taint(c, 0)
                          if ct.length() > 0 {
                            seq_pc = ct
                          }
                        }
                        None => ()
                      }
                    }
                  }
                  None => ()
                }
              }
            }
          }
          _ => ()
        }
      } else if k == "var" {
        match m.get("init") {
          Some(init_e) => check_node(init_e, pc_taint)
          None => ()
        }
      } else if k == "ret" || k == "expr" {
        match m.get("e") {
          Some(e) => check_node(e, pc_taint)
          None => ()
        }
      } else if k == "fnDecl" {
        match m.get("body") {
          Some(b) => check_node(b, pc_taint)
          None => ()
        }
      } else if k == "if" {
        let c_node = m.get("c")
        let cond_t = if pc_taint.length() > 0 {
          pc_taint
        } else {
          match c_node {
            Some(c) => expr_taint(c, 0)
            None => ""
          }
        }
        match c_node {
          Some(c) => check_node(c, pc_taint)
          None => ()
        }
        match m.get("t") {
          Some(t) => check_node(t, cond_t)
          None => ()
        }
        match m.get("e") {
          Some(e) => check_node(e, cond_t)
          None => ()
        }
      } else if k == "switch" {
        let c_node = m.get("c")
        let cond_t = if pc_taint.length() > 0 {
          pc_taint
        } else {
          match c_node {
            Some(c) => expr_taint(c, 0)
            None => ""
          }
        }
        match c_node {
          Some(c) => check_node(c, pc_taint)
          None => ()
        }
        match m.get("cases") {
          Some(Array(cs)) =>
            for cl in cs {
              check_node(cl, cond_t)
            }
          _ => ()
        }
      } else if k == "loop" {
        match m.get("init") {
          Some(init_s) => check_node(init_s, pc_taint)
          None => ()
        }
        let c_node = m.get("c")
        let cond_t = if pc_taint.length() > 0 {
          pc_taint
        } else {
          match c_node {
            Some(c) => expr_taint(c, 0)
            None => ""
          }
        }
        match c_node {
          Some(c) => check_node(c, pc_taint)
          None => ()
        }
        match m.get("inc") {
          Some(inc) => check_node(inc, cond_t)
          None => ()
        }
        match m.get("body") {
          Some(b) => check_node(b, cond_t)
          None => ()
        }
      }
      if k == "fn" {
        match m.get("bodyExpr") {
          Some(be) => check_node(be, pc_taint)
          None => ()
        }
        match m.get("bodyStmt") {
          Some(bs) => check_node(bs, pc_taint)
          None => ()
        }
        return
      }
      if k == "cond" {
        let c_node = m.get("c")
        let cond_t = if pc_taint.length() > 0 {
          pc_taint
        } else {
          match c_node {
            Some(c) => expr_taint(c, 0)
            None => ""
          }
        }
        match c_node {
          Some(c) => check_node(c, pc_taint)
          None => ()
        }
        match m.get("t") {
          Some(t) => check_node(t, cond_t)
          None => ()
        }
        match m.get("e") {
          Some(e) => check_node(e, cond_t)
          None => ()
        }
        return
      }
      if k == "bin" {
        let op = obj_get_str(m, "op", "")
        if op == "&&" || op == "||" || op == "??" {
          let left_t = if pc_taint.length() > 0 {
            pc_taint
          } else {
            match m.get("l") {
              Some(l) => expr_taint(l, 0)
              None => ""
            }
          }
          match m.get("l") {
            Some(l) => check_node(l, pc_taint)
            None => ()
          }
          match m.get("r") {
            Some(r) => check_node(r, left_t)
            None => ()
          }
          return
        }
        match m.get("l") {
          Some(l) => check_node(l, pc_taint)
          None => ()
        }
        match m.get("r") {
          Some(r) => check_node(r, pc_taint)
          None => ()
        }
        return
      }
      if k == "un" {
        match m.get("e") {
          Some(e) => check_node(e, pc_taint)
          None => ()
        }
        return
      }
      if k == "prop" {
        match m.get("o") {
          Some(o) => check_node(o, pc_taint)
          None => ()
        }
        return
      }
      if k == "elem" {
        match m.get("o") {
          Some(o) => check_node(o, pc_taint)
          None => ()
        }
        match m.get("a") {
          Some(a) => check_node(a, pc_taint)
          None => ()
        }
        return
      }
      if k == "obj" {
        match m.get("props") {
          Some(Array(ps)) =>
            for pv in ps {
              match j_obj(pv) {
                Some(pm) =>
                  match pm.get("e") {
                    Some(pe) => check_node(pe, pc_taint)
                    None => ()
                  }
                None => ()
              }
            }
          _ => ()
        }
        return
      }
      if k == "arr" || k == "tpl" {
        match m.get("els") {
          Some(Array(els)) =>
            for el in els {
              check_node(el, pc_taint)
            }
          _ => ()
        }
        return
      }
      if k == "call" {
        let line = obj_get_int(m, "line", 1)
        let callee_text = obj_get_str(m, "calleeText", "<fn>")
        let args = match m.get("args") {
          Some(Array(a)) => a
          _ => []
        }
        match m.get("callee") {
          Some(callee) => {
            let direct_cap = is_callable_wc(callee, 0)
            let callee_fns = resolve_callees(callee, 0)
            let mut indirect_cap = ""
            for fid in callee_fns {
              match fn_invokes_wc.get(fid) {
                Some(c) if c.length() > 0 => {
                  indirect_cap = c
                  break
                }
                _ => ()
              }
            }
            let effective_cap = if direct_cap.length() > 0 {
              direct_cap
            } else {
              indirect_cap
            }
            let callee_t = expr_taint(callee, 0)
            if effective_cap.length() > 0 && callee_t.length() > 0 {
              add_v(
                "IMPLICIT_REVERSE_FLOW",
                cur_file,
                line,
                "Downstream tainted expression (" +
                callee_t +
                ") selects write-capable callee '" +
                effective_cap +
                "'",
              )
            }
            for a in args {
              let at = expr_taint(a, 0)
              if at.length() > 0 {
                let mut acap = is_callable_wc(a, 0)
                if acap.length() == 0 {
                  for fid in resolve_callees(a, 0) {
                    match fn_invokes_wc.get(fid) {
                      Some(c) if c.length() > 0 => {
                        acap = c
                        break
                      }
                      _ => ()
                    }
                  }
                }
                if acap.length() > 0 {
                  add_v(
                    "IMPLICIT_REVERSE_FLOW",
                    cur_file,
                    line,
                    "Downstream tainted callback/capability (" +
                    at +
                    ") invoking '" +
                    acap +
                    "' passed to '" +
                    callee_text +
                    "'",
                  )
                }
              }
            }
            if effective_cap.length() > 0 && pc_taint.length() > 0 {
              add_v(
                "IMPLICIT_REVERSE_FLOW",
                cur_file,
                line,
                "Write capability '" +
                effective_cap +
                "' executed under tainted downstream control-flow (" +
                pc_taint +
                ")",
              )
            }
            if direct_cap.length() > 0 {
              for a in args {
                let at = expr_taint(a, 0)
                if at.length() > 0 {
                  add_v(
                    "EXPLICIT_REVERSE_FLOW",
                    cur_file,
                    line,
                    "Downstream tainted value (" +
                    at +
                    ") flows into write capability '" +
                    direct_cap +
                    "'",
                  )
                }
              }
            } else {
              for fid in callee_fns {
                match fn_param_to_sink.get(fid) {
                  Some(smap) =>
                    for entry in smap {
                      let (pidx, cap_lbl) = entry
                      if pidx >= 0 && pidx < args.length() {
                        let at = expr_taint(args[pidx], 0)
                        if at.length() > 0 {
                          let fname = fn_name_map.get(fid).unwrap_or("<fn>")
                          add_v(
                            "EXPLICIT_REVERSE_FLOW",
                            cur_file,
                            line,
                            "Downstream tainted value (" +
                            at +
                            ") flows via '" +
                            fname +
                            "' into write capability '" +
                            cap_lbl +
                            "'",
                          )
                        }
                      }
                    }
                  None => ()
                }
              }
            }
            check_node(callee, pc_taint)
          }
          None => ()
        }
        for a in args {
          check_node(a, pc_taint)
        }
      }
    }

    check_node(file_body, "")
  }

  let exp_out : Map[String, Json] = Map([])
  for entry in newly_tainted_exports {
    let (fname, (is_all, names)) = entry
    if is_all {
      exp_out.set(fname, Json::null())
    } else {
      exp_out.set(fname, json_str_array(names))
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("violations", Json::array(violations))
  out.set("taintedExports", Json::object(exp_out))
  out.set("activatedFiles", json_str_array(newly_activated_files))
  Json::object(out).stringify()
}
