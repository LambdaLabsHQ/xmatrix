///|
let max_trace_inline_text : Int = 72

///|
priv struct TraceUserLet {
  id : String
  node : Json
  binding_name : String?
}

///|
priv struct TraceAstIndex {
  user_nodes : Map[String, Bool]
  nodes : Map[String, Json]
  top_statements : Array[(String, Json)]
  top_set : Map[String, Bool]
  parent_of : Map[String, String]
  user_lets : Array[TraceUserLet]
}

///|
priv struct TraceDraft {
  start_line : Int
  end_line : Int
  anchor_line : Int
  mut kind : String
  mut status : String
  mut binding : String?
  mut request_index : Int?
  mut shape : String?
  mut inline_text : String?
  mut preview : Json?
  mut is_private : Bool
  mut hits : Int?
  mut note : String?
}

///|
fn trace_binding_name_of(pattern : Json?) -> String? {
  match pattern {
    Some(Object(m)) =>
      if j_get_str(m, "kind") == Some("VarPattern") {
        j_get_str(m, "name")
      } else {
        None
      }
    _ => None
  }
}

///|
fn trace_is_synthetic_item(item : Json) -> Bool {
  let m = match j_obj(item) {
    Some(o) => o
    None => return true
  }
  let kind = j_get_str(m, "kind").unwrap_or("")
  if kind == "TypeDecl" ||
    kind == "External" ||
    kind == "Open" ||
    kind == "Needs" {
    return true
  }
  if kind == "Let" {
    match trace_binding_name_of(m.get("pattern")) {
      Some(name) =>
        if starts_with_at(name, 0, "__norn_") {
          return true
        }
      None => ()
    }
    match j_get_obj(m, "value") {
      Some(vm) =>
        if j_get_str(vm, "kind") == Some("Identifier") {
          match j_get_str(vm, "name") {
            Some(name) =>
              if starts_with_at(name, 0, "__norn_") {
                return true
              }
            None => ()
          }
        }
      None => ()
    }
  }
  false
}

///|
fn trace_visit_ast_child(
  child : Json,
  parent_id : String,
  parent_of : Map[String, String],
  stack : Array[(String, Json)],
) -> Unit {
  match child {
    Array(arr) =>
      for entry in arr {
        trace_visit_ast_child(entry, parent_id, parent_of, stack)
      }
    Object(cm) =>
      if cm.contains("kind") && cm.contains("span") {
        match j_get_str(cm, "__id") {
          Some(cid) =>
            if !parent_of.contains(cid) {
              parent_of[cid] = parent_id
              stack.push((cid, child))
            }
          None => ()
        }
      }
    _ => ()
  }
}

///|
fn trace_index_user_ast(
  user_nodes_arr : Array[Json],
  body_arr : Array[Json],
) -> TraceAstIndex {
  let user_nodes : Map[String, Bool] = Map([])
  for item in user_nodes_arr {
    if item is String(id) {
      user_nodes[id] = true
    }
  }
  let nodes : Map[String, Json] = Map([])
  let top_statements : Array[(String, Json)] = []
  let top_set : Map[String, Bool] = Map([])
  let parent_of : Map[String, String] = Map([])
  let user_lets : Array[TraceUserLet] = []
  for item in body_arr {
    if trace_is_synthetic_item(item) {
      continue
    }
    let top_id = match j_obj(item) {
      Some(m) => j_get_str(m, "__id").unwrap_or("")
      None => ""
    }
    if top_id.length() == 0 {
      continue
    }
    top_statements.push((top_id, item))
    top_set[top_id] = true
    let stack : Array[(String, Json)] = [(top_id, item)]
    while stack.length() > 0 {
      let (cur_id, cur_node) = stack.pop().unwrap()
      nodes[cur_id] = cur_node
      if j_obj(cur_node) is Some(cm) {
        let kind = j_get_str(cm, "kind").unwrap_or("")
        if kind == "Let" {
          user_lets.push({
            id: cur_id,
            node: cur_node,
            binding_name: trace_binding_name_of(cm.get("pattern")),
          })
        }
        for k, v in cm {
          if k == "kind" || k == "span" || k == "__id" {
            continue
          }
          trace_visit_ast_child(v, cur_id, parent_of, stack)
        }
      }
    }
  }
  { user_nodes, nodes, top_statements, top_set, parent_of, user_lets }
}

///|
fn trace_node_kind(index : TraceAstIndex, id : String) -> String {
  match index.nodes.get(id) {
    Some(Object(m)) => j_get_str(m, "kind").unwrap_or("")
    _ => ""
  }
}

///|
fn trace_node_span_lines(index : TraceAstIndex, id : String) -> (Int, Int)? {
  match index.nodes.get(id) {
    Some(Object(m)) =>
      match j_get_obj(m, "span") {
        Some(span) => {
          let s_line = match j_get_obj(span, "start") {
            Some(st) => j_get_num(st, "line").unwrap_or(1.0).to_int()
            None => 1
          }
          let e_line = match j_get_obj(span, "end") {
            Some(en) => j_get_num(en, "line").unwrap_or(s_line.to_double()).to_int()
            None => s_line
          }
          Some((s_line, e_line))
        }
        None => None
      }
    _ => None
  }
}

///|
fn trace_enclosing_let_id(index : TraceAstIndex, node_id : String) -> String? {
  let mut cur : String? = Some(node_id)
  while cur is Some(cid) {
    if trace_node_kind(index, cid) == "Let" {
      return Some(cid)
    }
    cur = index.parent_of.get(cid)
  }
  None
}

///|
fn trace_enclosing_statement_id(
  index : TraceAstIndex,
  node_id : String,
) -> String {
  if trace_enclosing_let_id(index, node_id) is Some(lid) {
    return lid
  }
  let mut cur = node_id
  while true {
    if index.top_set.contains(cur) {
      return cur
    }
    match index.parent_of.get(cur) {
      None => return cur
      Some(parent) => {
        let pkind = trace_node_kind(index, parent)
        if pkind == "Block" || pkind == "Case" {
          return cur
        }
        cur = parent
      }
    }
  }
  node_id
}

///|
fn trace_collect_referenced_names(node : Json, out : Map[String, Bool]) -> Unit {
  let stack : Array[Json] = [node]
  while stack.length() > 0 {
    let item = stack.pop().unwrap()
    match item {
      Array(arr) =>
        for entry in arr {
          stack.push(entry)
        }
      Object(m) => {
        let kind = match j_get_str(m, "kind") {
          Some(k) => k
          None => continue
        }
        if kind == "Identifier" {
          if j_get_str(m, "name") is Some(n) {
            out[n] = true
          }
          continue
        }
        for k, v in m {
          if k == "kind" || k == "span" || k == "__id" {
            continue
          }
          stack.push(v)
        }
      }
      _ => ()
    }
  }
}

///|
fn trace_is_aggregate_scalar_builtin(qname : String) -> Bool {
  qname == "List.length" ||
  qname == "List.isEmpty" ||
  qname == "String.length" ||
  qname == "Option.isSome" ||
  qname == "Option.isNone" ||
  qname == "Result.isOk" ||
  qname == "Result.isError"
}

///|
fn trace_is_aggregate_scalar_expr(expr : Json?) -> Bool {
  let m = match expr {
    Some(Object(o)) => o
    _ => return false
  }
  let kind = j_get_str(m, "kind").unwrap_or("")
  if kind == "Call" || kind == "Pipe" {
    match j_get_obj(m, "callee") {
      Some(cm) =>
        if j_get_str(cm, "kind") == Some("QualifiedIdentifier") {
          let qname = j_get_str(cm, "module").unwrap_or("") +
            "." +
            j_get_str(cm, "name").unwrap_or("")
          return trace_is_aggregate_scalar_builtin(qname)
        }
      None => ()
    }
    return false
  }
  if kind == "Binary" {
    let op = j_get_str(m, "op").unwrap_or("")
    return op == "==" ||
      op == "!=" ||
      op == "<" ||
      op == "<=" ||
      op == ">" ||
      op == ">=" ||
      op == "+" ||
      op == "-" ||
      op == "*" ||
      op == "/" ||
      op == "+." ||
      op == "-." ||
      op == "*." ||
      op == "/." ||
      op == "&&" ||
      op == "||"
  }
  if kind == "Unary" {
    let op = j_get_str(m, "op").unwrap_or("")
    return op == "!" || op == "-" || op == "-."
  }
  false
}

///|
fn trace_compute_tainted_bindings(
  index : TraceAstIndex,
  private_read_let_ids : Map[String, Bool],
) -> Map[String, Bool] {
  let tainted : Map[String, Bool] = Map([])
  for entry in index.user_lets {
    if private_read_let_ids.contains(entry.id) {
      if entry.binding_name is Some(name) {
        tainted[name] = true
      }
    }
  }
  let mut changed = true
  while changed {
    changed = false
    for entry in index.user_lets {
      let bname = match entry.binding_name {
        Some(n) => n
        None => continue
      }
      if tainted.contains(bname) {
        continue
      }
      let val_expr = match j_obj(entry.node) {
        Some(m) => m.get("value")
        None => None
      }
      if trace_is_aggregate_scalar_expr(val_expr) {
        continue
      }
      if val_expr is Some(ve) {
        let refs : Map[String, Bool] = Map([])
        trace_collect_referenced_names(ve, refs)
        for r, _ in refs {
          if tainted.contains(r) {
            tainted[bname] = true
            changed = true
            break
          }
        }
      }
    }
  }
  tainted
}

///|
fn trace_compact_inline_text(val : Json) -> String? {
  let m = match j_obj(val) {
    Some(o) => o
    None => return None
  }
  let typ = j_get_str(m, "type").unwrap_or("")
  match typ {
    "int" | "float" => j_get_str(m, "value")
    "bool" =>
      Some(
        match j_get_bool(m, "value") {
          Some(true) => "true"
          _ => "false"
        },
      )
    "string" => {
      let collapsed = collapse_ws_trimmed(j_get_str(m, "value").unwrap_or(""))
      let clipped = if collapsed.length() > max_trace_inline_text {
        sub_str(collapsed, 0, max_trace_inline_text - 1) + "\u{2026}"
      } else {
        collapsed
      }
      Some(Json::string(clipped).stringify())
    }
    "time" => {
      let ms = match j_get_str(m, "value") {
        Some(raw) => parse_double_str(raw).unwrap_or(0.0)
        None => 0.0
      }
      Some(format_iso_ms(ms))
    }
    "duration" | "participant" | "ref" => Some(norn_value_show(val))
    "variant" => {
      let name = j_get_str(m, "name").unwrap_or("")
      if name == "Action" {
        return None
      }
      let args = j_get_arr(m, "args").unwrap_or([])
      if name == "None" && args.length() == 0 {
        return Some("None")
      }
      if name == "Some" && args.length() == 1 {
        return match trace_compact_inline_text(args[0]) {
          Some(inner) => Some("Some(" + inner + ")")
          None => Some("Some(\u{2026})")
        }
      }
      if args.length() == 0 {
        return Some(name)
      }
      None
    }
    _ => None
  }
}

///|
fn trace_is_opaque_definition_value(val : Json) -> Bool {
  match j_obj(val) {
    Some(m) => {
      let typ = j_get_str(m, "type").unwrap_or("")
      if typ == "closure" ||
        typ == "builtin" ||
        typ == "unit" ||
        typ == "source" {
        return true
      }
      if typ == "variant" && j_get_str(m, "name") == Some("Action") {
        return true
      }
      false
    }
    None => true
  }
}

///|
fn trace_project_binding_value(
  val : Json,
  tainted : Bool,
) -> (String?, String?, Json?, Bool) {
  if trace_is_opaque_definition_value(val) {
    return (None, None, None, false)
  }
  let typ = match j_obj(val) {
    Some(m) => j_get_str(m, "type").unwrap_or("")
    None => ""
  }
  if tainted {
    if typ == "int" || typ == "float" || typ == "bool" {
      return (
        None,
        trace_compact_inline_text(val),
        Some(norn_value_to_evaluated_value_obj(val)),
        false,
      )
    }
    return (summarize_norn_value_shape_val(val), None, None, true)
  }
  let evaluated = norn_value_to_evaluated_value_obj(val)
  let inline_text = trace_compact_inline_text(val)
  let is_container = typ == "list" || typ == "record" || typ == "tuple"
  let shape = if is_container {
    match j_obj(evaluated) {
      Some(em) => j_get_str(em, "typeLabel")
      None => None
    }
  } else {
    None
  }
  (shape, inline_text, Some(evaluated), false)
}

///|
fn trace_format_failure_outcome(val : Json) -> String {
  match j_obj(val) {
    Some(m) =>
      if j_get_str(m, "type") == Some("variant") {
        let name = j_get_str(m, "name").unwrap_or("")
        let args = j_get_arr(m, "args").unwrap_or([])
        if (name == "Broke" || name == "Refused") && args.length() > 0 {
          match j_obj(args[0]) {
            Some(am) =>
              if j_get_str(am, "type") == Some("string") {
                return sub_str(j_get_str(am, "value").unwrap_or(""), 0, 120)
              }
            None => ()
          }
        }
        return name
      }
    None => ()
  }
  sub_str(norn_value_show(val), 0, 120)
}

///|
fn trace_resolve_user_anchor(
  user_nodes : Map[String, Bool],
  site : String?,
  call_stack : Array[String],
) -> String? {
  match site {
    Some(s) =>
      if s.length() > 0 && user_nodes.contains(s) {
        return Some(s)
      }
    None => ()
  }
  let mut i = call_stack.length() - 1
  while i >= 0 {
    let caller = call_stack[i]
    if user_nodes.contains(caller) {
      return Some(caller)
    }
    i = i - 1
  }
  None
}

///|
fn trace_resolve_bindings_internal(
  index : TraceAstIndex,
  observed : Map[String, Json],
  requests : Array[Json],
) -> Map[String, String] {
  let out : Map[String, String] = Map([])
  let site_by_id : Map[String, (String?, Array[String])] = Map([])
  for rs in j_get_arr(observed, "requestSites").unwrap_or([]) {
    if j_obj(rs) is Some(rsm) {
      let req_id = j_get_str(rsm, "requestId").unwrap_or("")
      if req_id.length() > 0 {
        site_by_id[req_id] = (
          j_get_str(rsm, "site"),
          j_str_arr(rsm, "callStack"),
        )
      }
    }
  }
  for req_val in requests {
    let req = match j_obj(req_val) {
      Some(m) => m
      None => continue
    }
    let req_id = j_get_str(req, "id").unwrap_or("")
    let prov : (String?, Array[String])? = match site_by_id.get(req_id) {
      Some(p) => Some(p)
      None => {
        let rs = j_get_str(req, "site")
        let rcs = j_str_arr(req, "callStack")
        if rs is Some(_) || rcs.length() > 0 {
          Some((rs, rcs))
        } else {
          None
        }
      }
    }
    let (site, call_stack) = match prov {
      Some(p) => p
      None => continue
    }
    let anchor = match
      trace_resolve_user_anchor(index.user_nodes, site, call_stack) {
      Some(a) => a
      None => continue
    }
    let candidates : Array[String] = [anchor]
    let mut i = call_stack.length() - 1
    while i >= 0 {
      let c = call_stack[i]
      if index.user_nodes.contains(c) {
        candidates.push(c)
      }
      i = i - 1
    }
    for cand in candidates {
      match trace_enclosing_let_id(index, cand) {
        Some(let_id) =>
          match index.nodes.get(let_id) {
            Some(Object(lm)) =>
              if trace_binding_name_of(lm.get("pattern")) is Some(name) {
                out[req_id] = name
                break
              }
            _ => ()
          }
        None => ()
      }
    }
  }
  out
}

///|
fn trace_status_priority(status : String) -> Int {
  match status {
    "failed" => 6
    "waiting" => 5
    "active" => 4
    "done" => 3
    "skipped" => 2
    _ => 1
  }
}

///|
fn trace_draft_to_json(d : TraceDraft) -> Json {
  let m : Map[String, Json] = Map([])
  m["startLine"] = Json::number(d.start_line.to_double())
  m["endLine"] = Json::number(d.end_line.to_double())
  m["anchorLine"] = Json::number(d.anchor_line.to_double())
  m["kind"] = Json::string(d.kind)
  m["status"] = Json::string(d.status)
  if d.binding is Some(b) {
    m["binding"] = Json::string(b)
  }
  if d.request_index is Some(ri) {
    m["requestIndex"] = Json::number(ri.to_double())
  }
  if d.shape is Some(s) {
    m["shape"] = Json::string(s)
  }
  if d.inline_text is Some(it) {
    m["inlineText"] = Json::string(it)
  }
  if d.preview is Some(p) {
    m["preview"] = p
  }
  if d.is_private {
    m["private"] = Json::boolean(true)
  }
  if d.hits is Some(h) {
    m["hits"] = Json::number(h.to_double())
  }
  if d.note is Some(n) {
    m["note"] = Json::string(n)
  }
  Json::object(m)
}

///|
fn trace_project_internal(
  index : TraceAstIndex,
  observed : Map[String, Json],
  sorted_requests : Array[Json],
) -> Array[Json]? {
  if index.top_statements.length() == 0 {
    return None
  }
  let request_index_by_id : Map[String, Int] = Map([])
  for idx = 0; idx < sorted_requests.length(); idx = idx + 1 {
    match j_obj(sorted_requests[idx]) {
      Some(rm) =>
        if j_get_str(rm, "id") is Some(id) {
          request_index_by_id[id] = idx
        }
      None => ()
    }
  }
  let drafts : Map[String, TraceDraft] = Map([])
  let ensure_draft = fn(
    node_id : String,
    kind : String,
    status : String,
  ) -> TraceDraft? {
    if drafts.get(node_id) is Some(existing) {
      return Some(existing)
    }
    match trace_node_span_lines(index, node_id) {
      Some((s_line, e_line)) => {
        let d : TraceDraft = {
          start_line: s_line,
          end_line: e_line,
          anchor_line: s_line,
          kind,
          status,
          binding: None,
          request_index: None,
          shape: None,
          inline_text: None,
          preview: None,
          is_private: false,
          hits: None,
          note: None,
        }
        drafts[node_id] = d
        Some(d)
      }
      None => None
    }
  }
  // 1. Request provenance & private-read taint seeding
  let private_read_let_ids : Map[String, Bool] = Map([])
  let request_provenance : Map[String, (String?, Array[String])] = Map([])
  for rs in j_get_arr(observed, "requestSites").unwrap_or([]) {
    if j_obj(rs) is Some(rsm) {
      let req_id = j_get_str(rsm, "requestId").unwrap_or("")
      if req_id.length() > 0 {
        request_provenance[req_id] = (
          j_get_str(rsm, "site"),
          j_str_arr(rsm, "callStack"),
        )
      }
    }
  }
  for req_val in sorted_requests {
    if j_obj(req_val) is Some(rm) {
      let req_id = j_get_str(rm, "id").unwrap_or("")
      if req_id.length() > 0 && !request_provenance.contains(req_id) {
        let rs = j_get_str(rm, "site")
        let rcs = j_str_arr(rm, "callStack")
        if rs is Some(_) || rcs.length() > 0 {
          request_provenance[req_id] = (rs, rcs)
        }
      }
    }
  }
  for req_val in sorted_requests {
    let req = match j_obj(req_val) {
      Some(m) => m
      None => continue
    }
    let req_id = j_get_str(req, "id").unwrap_or("")
    let req_idx = match request_index_by_id.get(req_id) {
      Some(idx) => idx
      None => continue
    }
    let (site, call_stack) = match request_provenance.get(req_id) {
      Some(p) => p
      None => continue
    }
    let is_private_read = j_get_obj(req, "action") is Some(_) &&
      j_get_str(req, "verb") == Some("read")
    let user_call_sites : Array[String] = []
    let seen_sites : Map[String, Bool] = Map([])
    if trace_resolve_user_anchor(index.user_nodes, site, call_stack) is Some(a) {
      seen_sites[a] = true
      user_call_sites.push(a)
    }
    for caller in call_stack {
      if index.user_nodes.contains(caller) && !seen_sites.contains(caller) {
        seen_sites[caller] = true
        user_call_sites.push(caller)
      }
    }
    let reply_obj = j_get_obj(req, "reply")
    let req_status = match reply_obj {
      None => "waiting"
      Some(rm) =>
        if j_get_str(rm, "tag") == Some("Answered") {
          "done"
        } else {
          "failed"
        }
    }
    for site_id in user_call_sites {
      let stmt_id = trace_enclosing_statement_id(index, site_id)
      if !index.nodes.contains(stmt_id) {
        continue
      }
      let stmt_kind = trace_node_kind(index, stmt_id)
      if is_private_read && stmt_kind == "Let" {
        private_read_let_ids[stmt_id] = true
      }
      let draft = match
        ensure_draft(
          stmt_id,
          if stmt_kind == "Let" { "binding" } else { "effect" },
          req_status,
        ) {
        Some(d) => d
        None => continue
      }
      draft.request_index = Some(req_idx)
      draft.hits = Some(draft.hits.unwrap_or(0) + 1)
      if stmt_kind == "Let" {
        match index.nodes.get(stmt_id) {
          Some(Object(lm)) =>
            if trace_binding_name_of(lm.get("pattern")) is Some(name) {
              draft.binding = Some(name)
            }
          _ => ()
        }
      }
      if req_status == "waiting" {
        draft.status = "waiting"
      } else if req_status == "failed" && draft.status != "waiting" {
        draft.status = "failed"
        match reply_obj {
          Some(rm) =>
            match j_get_str(rm, "reason") {
              Some(reason) => draft.note = Some(sub_str(reason, 0, 120))
              None =>
                if j_get_str(rm, "tag") is Some(tag) {
                  draft.note = Some(tag)
                }
            }
          None => ()
        }
      }
      if is_private_read {
        draft.is_private = true
        match reply_obj {
          Some(rm) =>
            if j_get_str(rm, "tag") == Some("Answered") {
              match rm.get("value") {
                Some(rv) =>
                  if summarize_norn_value_shape_val(rv) is Some(sh) {
                    draft.shape = Some(sh)
                  }
                None => ()
              }
            }
          None => ()
        }
      }
    }
  }
  let tainted_names = trace_compute_tainted_bindings(index, private_read_let_ids)
  // 2. Fold replay TraceEvents
  let taken_branches : Map[String, Bool] = Map([])
  let skipped_branches : Array[String] = []
  let skipped_seen : Map[String, Bool] = Map([])
  let mut failed_try_handled = false
  for ev_val in j_get_arr(observed, "events").unwrap_or([]) {
    let ev = match j_obj(ev_val) {
      Some(m) => m
      None => continue
    }
    let kind = j_get_str(ev, "kind").unwrap_or("")
    if kind == "bind" {
      let node_id = j_get_str(ev, "node").unwrap_or("")
      if !index.user_nodes.contains(node_id) {
        continue
      }
      if trace_node_kind(index, node_id) != "Let" {
        continue
      }
      let draft = match ensure_draft(node_id, "binding", "done") {
        Some(d) => d
        None => continue
      }
      let bname : String? = match index.nodes.get(node_id) {
        Some(Object(lm)) => trace_binding_name_of(lm.get("pattern"))
        _ => None
      }
      if bname is Some(n) {
        draft.binding = Some(n)
      }
      draft.status = "done"
      let prev_hits = draft.hits.unwrap_or(0)
      draft.hits = Some(if prev_hits > 1 { prev_hits } else { 1 })
      let is_tainted = match bname {
        Some(n) => tainted_names.contains(n)
        None => false
      }
      if ev.get("value") is Some(val) {
        let (p_shape, p_inline, p_preview, p_priv) = trace_project_binding_value(
          val, is_tainted,
        )
        match p_shape {
          Some(sh) =>
            if draft.shape is None {
              draft.shape = Some(sh)
            }
          None => ()
        }
        if draft.request_index is None {
          if p_inline is Some(it) {
            draft.inline_text = Some(it)
          }
          if p_preview is Some(pr) {
            draft.preview = Some(pr)
          }
        }
        if p_priv {
          draft.is_private = true
        }
      }
    } else if kind == "branch" {
      let node_id = j_get_str(ev, "node").unwrap_or("")
      if !index.user_nodes.contains(node_id) {
        continue
      }
      match j_get_str(ev, "taken") {
        Some(tid) =>
          if index.user_nodes.contains(tid) {
            taken_branches[tid] = true
          }
        None => ()
      }
      for sid in j_str_arr(ev, "skipped") {
        if index.user_nodes.contains(sid) && !skipped_seen.contains(sid) {
          skipped_seen[sid] = true
          skipped_branches.push(sid)
        }
      }
    } else if kind == "try" && j_get_bool(ev, "failed") == Some(true) {
      let node_id = j_get_str(ev, "node").unwrap_or("")
      if !index.user_nodes.contains(node_id) {
        continue
      }
      let stmt_id = trace_enclosing_statement_id(index, node_id)
      if ensure_draft(stmt_id, "effect", "failed") is Some(draft) {
        draft.status = "failed"
        if ev.get("value") is Some(v) {
          draft.note = Some(trace_format_failure_outcome(v))
        }
        failed_try_handled = true
      }
    } else if kind == "evalEnd" {
      let target_id_opt : String? = match j_get_str(ev, "node") {
        Some(nid) =>
          if index.user_nodes.contains(nid) {
            Some(trace_enclosing_statement_id(index, nid))
          } else if index.top_statements.length() > 0 {
            Some(index.top_statements[index.top_statements.length() - 1].0)
          } else {
            None
          }
        None =>
          if index.top_statements.length() > 0 {
            Some(index.top_statements[index.top_statements.length() - 1].0)
          } else {
            None
          }
      }
      let target_id = match target_id_opt {
        Some(t) => t
        None => continue
      }
      if j_get_bool(ev, "failed") == Some(true) {
        if !failed_try_handled {
          if ensure_draft(target_id, "return", "failed") is Some(draft) {
            draft.status = "failed"
            if ev.get("value") is Some(v) {
              draft.note = Some(trace_format_failure_outcome(v))
            }
          }
        }
      } else {
        if ev.get("value") is Some(val) {
          let vtyp = match j_obj(val) {
            Some(vm) => j_get_str(vm, "type").unwrap_or("")
            None => ""
          }
          if vtyp != "unit" {
            if ensure_draft(target_id, "return", "done") is Some(draft) {
              draft.kind = "return"
              draft.status = "done"
              let evaluated = norn_value_to_evaluated_value_obj(val)
              draft.preview = Some(evaluated)
              if j_obj(evaluated) is Some(em) {
                draft.shape = j_get_str(em, "typeLabel")
              }
              let unwrapped = unwrap_answered_json(val)
              if trace_compact_inline_text(unwrapped) is Some(it) {
                draft.inline_text = Some(it)
              }
            }
          }
        }
      }
    }
  }
  for sid in skipped_branches {
    if taken_branches.contains(sid) {
      continue
    }
    if !index.nodes.contains(sid) {
      continue
    }
    if ensure_draft(sid, "branch", "skipped") is Some(draft) {
      draft.status = "skipped"
    }
  }
  // 3. Overlay live suspended fiber snapshots
  let replayed = j_get_bool(observed, "replayed").unwrap_or(false)
  for f_val in j_get_arr(observed, "fibers").unwrap_or([]) {
    let fiber = match j_obj(f_val) {
      Some(m) => m
      None => continue
    }
    let f_call_stack = j_str_arr(fiber, "callStack")
    for l_val in j_get_arr(fiber, "loops").unwrap_or([]) {
      let loop_m = match j_obj(l_val) {
        Some(m) => m
        None => continue
      }
      let loop_anchor = match
        trace_resolve_user_anchor(
          index.user_nodes,
          j_get_str(loop_m, "site"),
          f_call_stack,
        ) {
        Some(a) => a
        None => continue
      }
      let stmt_id = trace_enclosing_statement_id(index, loop_anchor)
      let is_active = j_get_bool(loop_m, "active").unwrap_or(false)
      let st = if is_active { "active" } else { "waiting" }
      if ensure_draft(stmt_id, "loop", st) is Some(draft) {
        draft.kind = "loop"
        draft.status = st
        let sealed_count = j_get_num(loop_m, "sealedRounds").unwrap_or(0.0).to_int()
        if sealed_count > 0 {
          draft.hits = Some(sealed_count)
        }
      }
    }
    let active_anchor : String? = match
      trace_resolve_user_anchor(
        index.user_nodes,
        j_get_str(fiber, "activeSite"),
        f_call_stack,
      ) {
      Some(a) => Some(a)
      None => {
        let cur_stmts = j_str_arr(fiber, "currentStatements")
        let mut found : String? = None
        let mut i = cur_stmts.length() - 1
        while i >= 0 {
          if index.user_nodes.contains(cur_stmts[i]) {
            found = Some(cur_stmts[i])
            break
          }
          i = i - 1
        }
        found
      }
    }
    if active_anchor is Some(aa) {
      let stmt_id = trace_enclosing_statement_id(index, aa)
      let skind = trace_node_kind(index, stmt_id)
      match
        ensure_draft(
          stmt_id,
          if skind == "Let" { "binding" } else { "effect" },
          "waiting",
        ) {
        Some(draft) => {
          draft.status = "waiting"
          if skind == "Let" {
            match index.nodes.get(stmt_id) {
              Some(Object(lm)) =>
                if trace_binding_name_of(lm.get("pattern")) is Some(n) {
                  draft.binding = Some(n)
                }
              _ => ()
            }
          }
          let wait_reqs = j_str_arr(fiber, "waitingRequestIds")
          if wait_reqs.length() > 0 {
            if request_index_by_id.get(wait_reqs[0]) is Some(idx) {
              draft.request_index = Some(idx)
            }
          }
        }
        None => ()
      }
    }
    if !replayed {
      let bindings = j_get_obj(fiber, "bindings").unwrap_or(Map([]))
      for entry in index.user_lets {
        let bname = match entry.binding_name {
          Some(n) => n
          None => continue
        }
        if drafts.contains(entry.id) {
          continue
        }
        match bindings.get(bname) {
          Some(val) =>
            if ensure_draft(entry.id, "binding", "done") is Some(draft) {
              draft.binding = Some(bname)
              let (p_shape, p_inline, p_preview, p_priv) = trace_project_binding_value(
                val,
                tainted_names.contains(bname),
              )
              if p_shape is Some(sh) {
                draft.shape = Some(sh)
              }
              if p_inline is Some(it) {
                draft.inline_text = Some(it)
              }
              if p_preview is Some(pr) {
                draft.preview = Some(pr)
              }
              if p_priv {
                draft.is_private = true
              }
            }
          None => ()
        }
      }
    }
    for rem_id in j_str_arr(fiber, "remainingStatements") {
      if !index.user_nodes.contains(rem_id) || drafts.contains(rem_id) {
        continue
      }
      if !index.nodes.contains(rem_id) {
        continue
      }
      let rkind = trace_node_kind(index, rem_id)
      let _ = ensure_draft(
        rem_id,
        if rkind == "Let" { "binding" } else { "effect" },
        "unreached",
      )
    }
  }
  // 4. Mark top-level statements after halted statement as `unreached`
  let mut halted = false
  for pair in index.top_statements {
    let (stmt_id, _) = pair
    match drafts.get(stmt_id) {
      Some(existing) =>
        if existing.status == "waiting" ||
          existing.status == "active" ||
          existing.status == "failed" {
          halted = true
        }
      None =>
        if halted {
          let skind = trace_node_kind(index, stmt_id)
          let _ = ensure_draft(
            stmt_id,
            if skind == "Let" { "binding" } else { "effect" },
            "unreached",
          )
        }
    }
  }
  // 5. Deduplicate & sort by startLine / endLine, then by anchorLine priority
  let all_drafts : Array[TraceDraft] = []
  for _, d in drafts {
    all_drafts.push(d)
  }
  all_drafts.sort_by(fn(a, b) {
    if a.start_line != b.start_line {
      a.start_line - b.start_line
    } else {
      a.end_line - b.end_line
    }
  })
  let by_anchor : Map[Int, TraceDraft] = Map([])
  for entry in all_drafts {
    match by_anchor.get(entry.anchor_line) {
      None => by_anchor[entry.anchor_line] = entry
      Some(prev) => {
        let ep = trace_status_priority(entry.status)
        let pp = trace_status_priority(prev.status)
        if ep > pp ||
          (ep == pp && entry.request_index is Some(_) && prev.request_index is None) {
          by_anchor[entry.anchor_line] = entry
        }
      }
    }
  }
  let deduped : Array[TraceDraft] = []
  for _, d in by_anchor {
    deduped.push(d)
  }
  deduped.sort_by(fn(a, b) {
    if a.start_line != b.start_line {
      a.start_line - b.start_line
    } else {
      a.anchor_line - b.anchor_line
    }
  })
  if deduped.length() == 0 {
    return None
  }
  let out : Array[Json] = []
  for d in deduped {
    out.push(trace_draft_to_json(d))
  }
  Some(out)
}

///|
#export_name("resolveRequestBindingsFromTraceJson")
pub fn resolve_request_bindings_from_trace_json(payload_json : String) -> String {
  let root = match parse_json_opt(payload_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let index = trace_index_user_ast(
    j_get_arr(root, "userNodes").unwrap_or([]),
    j_get_arr(root, "body").unwrap_or([]),
  )
  let observed = j_get_obj(root, "observed").unwrap_or(Map([]))
  let requests = j_get_arr(root, "requests").unwrap_or([])
  let bindings = trace_resolve_bindings_internal(index, observed, requests)
  let out : Map[String, Json] = Map([])
  for k, v in bindings {
    out[k] = Json::string(v)
  }
  Json::object(out).stringify()
}

///|
#export_name("projectProgramTraceJson")
pub fn project_program_trace_json(payload_json : String) -> String {
  let root = match parse_json_opt(payload_json) {
    Some(Object(m)) => m
    _ => return "null"
  }
  let index = trace_index_user_ast(
    j_get_arr(root, "userNodes").unwrap_or([]),
    j_get_arr(root, "body").unwrap_or([]),
  )
  let observed = j_get_obj(root, "observed").unwrap_or(Map([]))
  let sorted_requests = j_get_arr(root, "sortedRequests").unwrap_or([])
  match trace_project_internal(index, observed, sorted_requests) {
    Some(arr) => Json::array(arr).stringify()
    None => "null"
  }
}

///|
#export_name("projectProgramTraceAndBindingsJson")
pub fn project_program_trace_and_bindings_json(payload_json : String) -> String {
  let root = match parse_json_opt(payload_json) {
    Some(Object(m)) => m
    _ => return "{\"requestBindings\":{}}"
  }
  let index = trace_index_user_ast(
    j_get_arr(root, "userNodes").unwrap_or([]),
    j_get_arr(root, "body").unwrap_or([]),
  )
  let observed = j_get_obj(root, "observed").unwrap_or(Map([]))
  let sorted_requests = j_get_arr(root, "sortedRequests").unwrap_or([])
  let bindings = trace_resolve_bindings_internal(index, observed, sorted_requests)
  let b_map : Map[String, Json] = Map([])
  for k, v in bindings {
    b_map[k] = Json::string(v)
  }
  let out : Map[String, Json] = Map([])
  out["requestBindings"] = Json::object(b_map)
  if trace_project_internal(index, observed, sorted_requests) is Some(arr) {
    out["trace"] = Json::array(arr)
  }
  Json::object(out).stringify()
}
