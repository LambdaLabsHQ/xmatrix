///|
#export_name("nornHostInterface")
pub fn norn_host_interface() -> String {
  "// A workflow failed on the default branch of the repository \"owner/repo\".\nexternal ciFailed: (string) => stream<string>\n\n// A pull request was merged into the default branch of the repository \"owner/repo\".\nexternal prMerged: (string) => stream<string>\n\n// A connected app delivered an event: appEvent(\"sentry\", ~feature=\"issue.created\").\nexternal appEvent: (string, ~feature: string=?) => stream<string>\n"
}

///|
#export_name("reservedNornLibraryNames")
pub fn reserved_norn_library_names() -> FixedArray[String] {
  [
    "Std", "Events", "Actions", "Holds", "Admission", "GitHub", "Gmail", "X",
    "AppStoreConnect",
  ]
}

///|
fn is_reserved_library_name(name : String) -> Bool {
  name == "Std" ||
  name == "Events" ||
  name == "Actions" ||
  name == "Holds" ||
  name == "Admission" ||
  name == "GitHub" ||
  name == "Gmail" ||
  name == "X" ||
  name == "AppStoreConnect"
}

///|
#export_name("nornBlockSource")
pub fn norn_block_source(
  name : String,
  has_edition : Bool,
  edition : String,
) -> String {
  if !has_edition {
    "```norn run " + name
  } else {
    "```norn " + edition + " run " + name
  }
}

///|
fn finalize_named_blocks(
  raw_blocks_json : String,
  key_field : String,
  dup_prefix : String,
  dup_suffix : String,
) -> String {
  let blocks = match parse_json_opt(raw_blocks_json) {
    Some(Array(a)) => a
    _ => return "[]"
  }
  let counts : Map[String, Int] = Map([])
  for item in blocks {
    if j_obj(item) is Some(m) {
      let key = j_get_str(m, key_field).unwrap_or("")
      counts[key] = counts.get(key).unwrap_or(0) + 1
    }
  }
  let out : Array[Json] = []
  for item in blocks {
    if j_obj(item) is Some(m) {
      let key = j_get_str(m, key_field).unwrap_or("")
      let has_problem = j_get_str(m, "problem") is Some(_)
      if has_problem || counts.get(key).unwrap_or(0) < 2 {
        out.push(item)
      } else {
        let copy : Map[String, Json] = Map([])
        for k, v in m {
          copy[k] = v
        }
        copy["problem"] = Json::string(dup_prefix + key + dup_suffix)
        out.push(Json::object(copy))
      }
    }
  }
  Json::array(out).stringify()
}

///|
#export_name("finalizeNornLibBlocksJson")
pub fn finalize_norn_lib_blocks_json(raw_blocks_json : String) -> String {
  finalize_named_blocks(
    raw_blocks_json,
    "name",
    "Two library blocks are named ",
    "; rename one.",
  )
}

///|
#export_name("finalizeNornFactBlocksJson")
pub fn finalize_norn_fact_blocks_json(raw_blocks_json : String) -> String {
  finalize_named_blocks(
    raw_blocks_json,
    "typeName",
    "Two fact blocks declare ",
    " on this page; keep only one.",
  )
}

///|
#export_name("finalizeNornRunBlocksJson")
pub fn finalize_norn_run_blocks_json(raw_blocks_json : String) -> String {
  finalize_named_blocks(
    raw_blocks_json,
    "name",
    "Two blocks are named ",
    "; rename one.",
  )
}

///|
#export_name("nornProgramsInJson")
pub fn norn_programs_in_json(
  raw_blocks_json : String,
  max_programs : Int,
) -> String {
  let blocks = match parse_json_opt(raw_blocks_json) {
    Some(Array(a)) => a
    _ => return "null"
  }
  if blocks.length() == 0 {
    return "null"
  }
  if blocks.length() > max_programs {
    return Json::object({
      "refusal": Json::string(
        "A message can start at most " +
        max_programs.to_string() +
        " programs: it has " +
        blocks.length().to_string() +
        " `norn run` blocks.",
      ),
    }).stringify()
  }
  let out : Array[Json] = []
  for idx = 0; idx < blocks.length(); idx = idx + 1 {
    if j_obj(blocks[idx]) is Some(m) {
      let copy : Map[String, Json] = Map([])
      for k, v in m {
        copy[k] = v
      }
      copy["index"] = Json::number(idx.to_double())
      out.push(Json::object(copy))
    }
  }
  Json::array(out).stringify()
}

///|
#export_name("pageFactsKeyJson")
pub fn page_facts_key_json(fact_blocks_json : String) -> String {
  let blocks = match parse_json_opt(fact_blocks_json) {
    Some(Array(a)) => a
    _ => return "[]"
  }
  let out : Array[Json] = []
  for item in blocks {
    match j_obj(item) {
      Some(m) =>
        out.push(
          Json::array([
            Json::string(j_get_str(m, "typeName").unwrap_or("")),
            Json::string(j_get_str(m, "edition").unwrap_or("")),
            Json::string(j_get_str(m, "source").unwrap_or("")),
            Json::string(j_get_str(m, "problem").unwrap_or("")),
          ]),
        )
      None => ()
    }
  }
  Json::array(out).stringify()
}

///|
#export_name("collectSpaceLibrariesJson")
pub fn collect_space_libraries_json(
  pages_blocks_json : String,
  has_override : Bool,
  override_page_id : String,
  override_blocks_json : String,
) -> String {
  let pages = match parse_json_opt(pages_blocks_json) {
    Some(Array(a)) => a
    _ => []
  }
  let override_blocks = if has_override {
    match parse_json_opt(override_blocks_json) {
      Some(Array(a)) => a
      _ => []
    }
  } else {
    []
  }
  let effective : Array[(String, Array[Json])] = []
  let mut replaced = false
  for p in pages {
    if j_obj(p) is Some(pm) {
      let pid = j_get_str(pm, "pageId").unwrap_or("")
      if has_override && pid == override_page_id {
        effective.push((pid, override_blocks))
        replaced = true
      } else {
        effective.push((pid, j_get_arr(pm, "blocks").unwrap_or([])))
      }
    }
  }
  if has_override && !replaced {
    effective.push((override_page_id, override_blocks))
  }
  let libraries : Map[String, Json] = Map([])
  let problems : Map[String, Json] = Map([])
  let owners : Map[String, Array[String]] = Map([])
  for pair in effective {
    let (page_id, blocks) = pair
    for b in blocks {
      if j_obj(b) is Some(bm) {
        let name = j_get_str(bm, "name").unwrap_or("")
        if name.length() == 0 {
          continue
        }
        if j_get_str(bm, "problem") is Some(prob) {
          if !problems.contains(name) {
            problems[name] = Json::string(prob)
          }
          continue
        }
        if is_reserved_library_name(name) {
          problems[name] = Json::string(
            "Library " +
            name +
            " conflicts with built-in module " +
            name +
            "; rename it.",
          )
          continue
        }
        let list = match owners.get(name) {
          Some(existing) => existing
          None => {
            let fresh : Array[String] = []
            owners[name] = fresh
            fresh
          }
        }
        list.push(page_id)
        if list.length() == 1 {
          libraries[name] = Json::string(j_get_str(bm, "source").unwrap_or(""))
        } else {
          libraries.remove(name)
          let page_refs : Array[String] = []
          for pid in list {
            page_refs.push("page:" + pid)
          }
          problems[name] = Json::string(
            "Library " +
            name +
            " is defined on multiple pages (" +
            join_strings(page_refs, ", ") +
            "); rename or remove one.",
          )
        }
      }
    }
  }
  Json::object({
    "libraries": Json::object(libraries),
    "problems": Json::object(problems),
  }).stringify()
}

///|
fn collect_ast_module_refs_rec(node : Json, out : Map[String, Bool]) -> Unit {
  match node {
    Array(arr) =>
      for item in arr {
        collect_ast_module_refs_rec(item, out)
      }
    Object(m) => {
      let kind = j_get_str(m, "kind").unwrap_or("")
      if kind == "Open" || kind == "Needs" || kind == "QualifiedIdentifier" {
        if j_get_str(m, "module") is Some(mod_name) {
          out[mod_name] = true
        }
      }
      if kind == "TypeName" ||
        kind == "Constructor" ||
        kind == "ConstructorPattern" {
        if j_get_str(m, "name") is Some(name) {
          let dot = index_of_char(name, 46, 0)
          if dot >= 0 {
            out[sub_str(name, 0, dot)] = true
          }
        }
      }
      for k, v in m {
        if k == "span" {
          continue
        }
        collect_ast_module_refs_rec(v, out)
      }
    }
    _ => ()
  }
}

///|
#export_name("collectAstModuleRefsJson")
pub fn collect_ast_module_refs_json(ast_json : String) -> String {
  let out : Map[String, Bool] = Map([])
  if parse_json_opt(ast_json) is Some(root) {
    collect_ast_module_refs_rec(root, out)
  }
  let arr : Array[Json] = []
  for k, _ in out {
    arr.push(Json::string(k))
  }
  Json::array(arr).stringify()
}

///|
#export_name("resolveProgramLibrariesJson")
pub fn resolve_program_libraries_json(
  roots_json : String,
  catalog_json : String,
  catalog_refs_json : String,
  problems_json : String,
) -> String {
  let roots : Array[String] = []
  match parse_json_opt(roots_json) {
    Some(Array(a)) =>
      for item in a {
        if item is String(s) {
          roots.push(s)
        }
      }
    _ => ()
  }
  let catalog = match parse_json_opt(catalog_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let catalog_refs = match parse_json_opt(catalog_refs_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let problems = match parse_json_opt(problems_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let visited : Map[String, Bool] = Map([])
  let visiting : Array[String] = []
  let order : Array[String] = []
  fn visit(name : String) -> String? {
    if j_get_str(problems, name) is Some(p) {
      if p.length() > 0 { return Some(p) }
    }
    if !catalog.contains(name) {
      return None
    }
    if visited.contains(name) {
      return None
    }
    for i = 0; i < visiting.length(); i = i + 1 {
      if visiting[i] == name {
        let cycle : Array[String] = []
        for j = i; j < visiting.length(); j = j + 1 {
          cycle.push(visiting[j])
        }
        cycle.push(name)
        return Some("Circular library dependency: " + join_strings(cycle, " -> "))
      }
    }
    visiting.push(name)
    for dep in j_str_arr(catalog_refs, name) {
      if dep == name {
        continue
      }
      if visit(dep) is Some(err) {
        return Some(err)
      }
    }
    let _ = visiting.pop()
    visited[name] = true
    order.push(name)
    None
  }
  for r in roots {
    match visit(r) {
      Some(err) =>
        return Json::object({ "refusal": Json::string(err) }).stringify()
      None => ()
    }
  }
  let libs : Map[String, Json] = Map([])
  let order_json : Array[Json] = []
  for name in order {
    if catalog.get(name) is Some(src) {
      libs[name] = src
    }
    order_json.push(Json::string(name))
  }
  Json::object({
    "libraries": Json::object(libs),
    "order": Json::array(order_json),
  }).stringify()
}

///|
fn is_handle_char(c : Int) -> Bool {
  !is_js_space(c) && c != 64 && c != 58 && c != 40 && c != 41
}

///|
fn is_positive_seq_digits(s : String, start : Int, end : Int) -> Bool {
  let len = end - start
  if len < 1 || len > 9 {
    return false
  }
  let c0 = cu_at(s, start)
  if c0 < 49 || c0 > 57 {
    return false
  }
  for i = start + 1; i < end; i = i + 1 {
    if !is_ascii_digit(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
#export_name("isInstanceHolder")
pub fn is_instance_holder(holder : String) -> Bool {
  let len = holder.length()
  if len < 4 || cu_at(holder, 0) != 64 {
    return false
  }
  let colon = index_of_char(holder, 58, 1)
  if colon <= 1 || colon - 1 > 80 {
    return false
  }
  for i = 1; i < colon; i = i + 1 {
    if !is_handle_char(cu_at(holder, i)) {
      return false
    }
  }
  is_positive_seq_digits(holder, colon + 1, len)
}

///|
#export_name("isAgentHolder")
pub fn is_agent_holder(holder : String, harness_mention_count : Int) -> Bool {
  holder == "@auto" ||
  holder == "@auto?" ||
  (index_of_char(holder, 58, 0) < 0 && harness_mention_count == 1)
}

///|
#export_name("isPersonHolder")
pub fn is_person_holder(holder : String, harness_mention_count : Int) -> Bool {
  starts_with_at(holder, 0, "@") &&
  index_of_char(holder, 58, 0) < 0 &&
  !is_agent_holder(holder, harness_mention_count)
}

///|
fn is_valid_who_handle(who : String, allow_instance : Bool) -> Bool {
  let len = who.length()
  if len < 2 || cu_at(who, 0) != 64 {
    return false
  }
  let colon = index_of_char(who, 58, 1)
  if colon < 0 {
    let name_len = len - 1
    if name_len < 1 || name_len > 80 {
      return false
    }
    for i = 1; i < len; i = i + 1 {
      if !is_handle_char(cu_at(who, i)) {
        return false
      }
    }
    true
  } else if allow_instance {
    is_instance_holder(who)
  } else {
    false
  }
}

///|
fn norn_request_words_internal(
  req : Map[String, Json],
  app_display_name : String,
) -> (String, String) {
  let holder = j_get_str(req, "holder").unwrap_or("")
  let text = j_get_str(req, "text").unwrap_or("")
  match j_get_obj(req, "action") {
    None => (holder, text)
    Some(_) => {
      let verb = j_get_str(req, "verb").unwrap_or("")
      let ctx_suffix = match j_get_str(req, "context") {
        Some(c) => if c.length() > 0 { ": " + c } else { "" }
        None => ""
      }
      let words = if verb == "prepare" {
        "Approve " + text + ctx_suffix
      } else if verb == "read" {
        "Read " + text + ctx_suffix
      } else {
        "Do " + text + ", as approved"
      }
      ("@" + app_display_name, words)
    }
  }
}

///|
#export_name("nornRequestWordsJson")
pub fn norn_request_words_json(
  request_json : String,
  app_display_name : String,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return "{\"holder\":\"\",\"text\":\"\"}"
  }
  let (holder, text) = norn_request_words_internal(req, app_display_name)
  Json::object({
    "holder": Json::string(holder),
    "text": Json::string(text),
  }).stringify()
}

///|
#export_name("nornActionAnswerJson")
pub fn norn_action_answer_json(
  summary : String,
  has_url : Bool,
  url : String,
  has_data : Bool,
  data_json : String,
) -> String {
  let fields : Map[String, Json] = Map([])
  fields["summary"] = norn_text_val(summary)
  fields["url"] = if has_url && url.length() > 0 {
    norn_variant_val("Some", [norn_text_val(url)])
  } else {
    norn_variant_val("None", [])
  }
  if has_data {
    match parse_json_opt(data_json) {
      Some(Object(dm)) =>
        for k, v in dm {
          if k == "summary" || k == "url" {
            continue
          }
          fields[k] = plain_json_to_norn_value(v)
        }
      _ => ()
    }
  }
  Json::object({
    "tag": Json::string("Answered"),
    "value": Json::object({
      "type": Json::string("record"),
      "fields": Json::object(fields),
    }),
  }).stringify()
}

///|
#export_name("nornAppRefusalStr")
pub fn norn_app_refusal_str(
  request_json : String,
  specs_json : String,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return ""
  }
  let action = match j_get_obj(req, "action") {
    Some(a) => a
    None => return ""
  }
  let app = j_get_str(action, "app").unwrap_or("")
  let name = j_get_str(action, "name").unwrap_or("")
  let verb = j_get_str(req, "verb").unwrap_or("")
  let mut found_effect : String? = None
  match parse_json_opt(specs_json) {
    Some(Array(specs)) =>
      for sp in specs {
        match j_obj(sp) {
          Some(sm) =>
            if j_get_str(sm, "name") == Some(name) {
              found_effect = j_get_str(sm, "effect")
              break
            }
          None => ()
        }
      }
    _ => ()
  }
  match found_effect {
    None => return "This host has no action " + name + " of the app " + app
    Some(eff) =>
      if verb == "read" && eff != "read" {
        return app + " " + name + " is not a read-only action"
      }
  }
  if verb != "prepare" && verb != "read" {
    return ""
  }
  match norn_action_statement_result(app, name, action.get("input")) {
    Ok(_) => ""
    Err(refusal) => refusal
  }
}

///|
fn form_type_text(form : Json) -> String {
  let fm = match j_obj(form) {
    Some(m) => m
    None => return "_"
  }
  let kind = j_get_str(fm, "kind").unwrap_or("")
  if kind == "base" || kind == "named" {
    return j_get_str(fm, "name").unwrap_or("_")
  }
  if kind == "list" {
    return "list<" + form_type_text(fm.get("element").unwrap_or(Json::null())) + ">"
  }
  if kind == "tuple" {
    let parts : Array[String] = []
    for el in j_get_arr(fm, "elements").unwrap_or([]) {
      parts.push(form_type_text(el))
    }
    return "(" + join_strings(parts, ", ") + ")"
  }
  "_"
}

///|
fn form_report_text(report : Map[String, Json]) -> String {
  let text = j_get_str(report, "text").unwrap_or("")
  let defs = j_get_obj(report, "definitions").unwrap_or(Map([]))
  let lines : Array[String] = [text]
  for name, dval in defs {
    if j_obj(dval) is Some(dm) {
      let dkind = j_get_str(dm, "kind").unwrap_or("")
      if dkind == "host" {
        continue
      }
      let rhs = if dkind == "record" {
        let fparts : Array[String] = []
        for f in j_get_arr(dm, "fields").unwrap_or([]) {
          match j_obj(f) {
            Some(fobj) =>
              fparts.push(
                j_get_str(fobj, "name").unwrap_or("") +
                ": " +
                form_type_text(fobj.get("form").unwrap_or(Json::null())),
              )
            None => ()
          }
        }
        "{" + join_strings(fparts, ", ") + "}"
      } else {
        let cparts : Array[String] = []
        for c in j_get_arr(dm, "constructors").unwrap_or([]) {
          if j_obj(c) is Some(cm) {
            let cname = j_get_str(cm, "name").unwrap_or("")
            let args = j_get_arr(cm, "args").unwrap_or([])
            if args.length() == 0 {
              cparts.push(cname)
            } else {
              let aparts : Array[String] = []
              for a in args {
                aparts.push(form_type_text(a))
              }
              cparts.push(cname + "(" + join_strings(aparts, ", ") + ")")
            }
          }
        }
        join_strings(cparts, " | ")
      }
      let line = name + " = " + rhs
      if line != text + " = " + text {
        lines.push(line)
      }
    }
  }
  join_strings(lines, "\n")
}

///|
fn is_host_report(report_opt : Map[String, Json]?) -> Bool {
  match report_opt {
    None => true
    Some(report) =>
      match j_get_obj(report, "form") {
        Some(fm) =>
          if j_get_str(fm, "kind") == Some("named") {
            match j_get_str(fm, "name") {
              Some(n) =>
                match j_get_obj(report, "definitions") {
                  Some(defs) =>
                    match defs.get(n) {
                      Some(Object(dm)) => j_get_str(dm, "kind") == Some("host")
                      _ => false
                    }
                  None => false
                }
              None => false
            }
          } else {
            false
          }
        None => false
      }
  }
}

///|
fn request_answer_text(req : Map[String, Json]) -> String {
  let verb = j_get_str(req, "verb").unwrap_or("")
  if verb == "ask" {
    return "any text"
  }
  if verb == "confirm" {
    return "Yes or No"
  }
  if verb == "choose" {
    let opts : Array[String] = []
    for o in j_get_arr(req, "options").unwrap_or([]) {
      opts.push(norn_value_show(o))
    }
    return "one of: " + join_strings(opts, ", ")
  }
  if verb == "judge" {
    return "true or false"
  }
  let report_opt = j_get_obj(req, "form")
  match report_opt {
    None => "any text: your report"
    Some(report) => {
      let form_kind = match j_get_obj(report, "form") {
        Some(fm) => j_get_str(fm, "kind").unwrap_or("")
        None => ""
      }
      if is_host_report(report_opt) ||
        form_kind == "any" ||
        j_get_str(report, "text") == Some("string") {
        "any text: your report"
      } else {
        "a Norn value of this type:\n" + form_report_text(report)
      }
    }
  }
}

///|
fn is_known_condition_label(label : String) -> Bool {
  if label == "repo" ||
    label == "pwd" ||
    label == "machine" ||
    label == "harness" ||
    label == "model" ||
    label == "effort" ||
    label == "goal" ||
    label == "fast" {
    return true
  }
  if starts_with_at(label, 0, "param.") {
    let rest_len = label.length() - 6
    if rest_len < 1 || rest_len > 64 {
      return false
    }
    if !is_ascii_alpha(cu_at(label, 6)) {
      return false
    }
    for i = 7; i < label.length(); i = i + 1 {
      let c = cu_at(label, i)
      if !is_ascii_alnum(c) && c != 95 && c != 46 && c != 45 {
        return false
      }
    }
    return true
  }
  false
}

///|
fn quote_condition_value(val : String) -> String {
  let len = val.length()
  let mut needs_quote = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(val, i)
    if is_js_space(c) || c == 34 {
      needs_quote = true
      break
    }
  }
  if !needs_quote {
    return val
  }
  let sb = StringBuilder()
  sb.write_char('"')
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(val, i)
    if c == 34 {
      sb.write_string("\"\"")
    } else {
      sb.write_string(sub_str(val, i, i + 1))
    }
  }
  sb.write_char('"')
  sb.to_string()
}

///|
fn summon_conditions_internal(
  conditions : Map[String, Json],
) -> (Array[String], String?) {
  let words : Array[String] = []
  for label, v in conditions {
    if !is_known_condition_label(label) {
      return (
        words,
        Some(
          "This host does not know the condition " +
          label +
          "; it knows repo, pwd, machine, harness, model, effort, goal, fast, param.<id>",
        ),
      )
    }
    let val = j_str(v).unwrap_or("")
    if val.length() == 0 || index_of_char(val, 10, 0) >= 0 {
      return (
        words,
        Some("The condition " + label + " cannot be written in a summon"),
      )
    }
    words.push(label + ":" + quote_condition_value(val))
  }
  (words, None)
}

///|
#export_name("summonConditionsJson")
pub fn summon_conditions_json(conditions_json : String) -> String {
  let conds = match parse_json_opt(conditions_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let (words, refusal) = summon_conditions_internal(conds)
  let w_arr : Array[Json] = []
  for w in words {
    w_arr.push(Json::string(w))
  }
  let out : Map[String, Json] = Map([])
  out["words"] = Json::array(w_arr)
  if refusal is Some(r) {
    out["refusal"] = Json::string(r)
  }
  Json::object(out).stringify()
}

///|
fn strip_leading_at(s : String) -> String {
  if starts_with_at(s, 0, "@") {
    sub_str(s, 1, s.length())
  } else {
    s
  }
}

///|
fn build_delegation_lines(
  holder : String,
  delegated_by : String?,
  delegation : Map[String, Json]?,
  reader : String,
) -> Array[String] {
  let del = match delegation {
    Some(d) => d
    None => return []
  }
  let kind = j_get_str(del, "kind").unwrap_or("")
  let to = j_get_str(del, "to").unwrap_or("")
  let from = j_get_str(del, "from").unwrap_or("")
  let reason = j_get_str(del, "reason").unwrap_or("")
  let lines : Array[String] = []
  match delegated_by {
    Some(db) =>
      if db.length() > 0 && kind == "delegated" && to == holder {
        lines.push("")
        lines.push(
          strip_leading_at(db) +
          " delegated this request to you: you answer it for them.",
        )
        if reason.length() > 0 {
          lines.push("Their words:")
          lines.push(fence_text(reason))
        }
        if reader == "agent" {
          lines.push(
            "Declining or reporting a failure gives it back to " +
            strip_leading_at(db) +
            " without ending the request.",
          )
        } else {
          lines.push("Declining gives it back to " + strip_leading_at(db) + ".")
        }
        return lines
      }
    None =>
      if kind == "returned" && to == holder {
        lines.push("")
        lines.push(
          strip_leading_at(from) +
          ", to whom you delegated this request, gave it back: it is yours to answer again.",
        )
        if reason.length() > 0 {
          lines.push("Their words:")
          lines.push(fence_text(reason))
        }
        return lines
      }
  }
  lines
}

///|
#export_name("nornDeliveryJson")
pub fn norn_delivery_json(
  request_json : String,
  request_ref : String,
  request_ref_token : String,
  opts_json : String,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return "{\"body\":\"\",\"answerFrom\":0}"
  }
  let opts = match parse_json_opt(opts_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let ans_lines = split_lines_lf(request_answer_text(req))
  let answer = if ans_lines.length() > 0 { ans_lines[0] } else { "" }
  let types : Array[String] = []
  for i = 1; i < ans_lines.length(); i = i + 1 {
    types.push(ans_lines[i])
  }
  let holder = j_get_str(req, "holder").unwrap_or("")
  let conds = j_get_obj(req, "conditions").unwrap_or(Map([]))
  let (cond_words, _) = summon_conditions_internal(conds)
  let summon_head = match j_get_str(opts, "there") {
    Some(th) => th
    None => {
      let parts : Array[String] = [holder]
      for w in cond_words {
        parts.push(w)
      }
      join_strings(parts, " ")
    }
  }
  let asked = summon_head + "\n\n**Request** `" + request_ref_token + "`"
  let lines : Array[String] = [
    "",
    "",
    fence_text(j_get_str(req, "text").unwrap_or("")),
  ]
  if j_get_str(req, "about") is Some(about) {
    lines.push("")
    lines.push("About:")
    lines.push(fence_text(about))
  }
  if j_get_str(req, "context") is Some(ctx) {
    lines.push("")
    lines.push("Given:")
    lines.push(fence_text(ctx))
  }
  if j_get_bool(opts, "handedOn") == Some(true) {
    lines.push("")
    lines.push(
      "An earlier attempt at this request broke off before it answered. First read this conversation (`xmatrix channel history`) and the pages the request names for what that attempt already did, and go on from there: do not redo completed external side effects or edits, and note that results of prior `--private` connector calls appear as `[hidden \u{2014} private call]` to a new Instance \u{2014} re-run those read-only queries yourself as needed.",
    )
  }
  let delegated_by = j_get_str(req, "delegatedBy")
  for dl in build_delegation_lines(
    holder,
    delegated_by,
    j_get_obj(opts, "delegation"),
    "agent",
  ) {
    lines.push(dl)
  }
  lines.push("")
  lines.push(
    "The request is from a program. xMatrix records your answer on this request card under your name and gives it to the program.",
  )
  let with_person = j_get_bool(opts, "withPerson") == Some(true)
  lines.push(
    if with_person {
      "A person takes part in this program and reads this conversation: say here what you are doing, as you would on a task they gave you."
    } else {
      "Say nothing else in the conversation."
    },
  )
  let kept = j_get_bool(opts, "kept") == Some(true)
  if kept {
    lines.push(
      "When writing Memory pages: rewrite the current-status section in place. Do not append dated inspection chronologies, successive PR/Build lists, or intermediate release states (in review, TestFlight, pending).",
    )
  }
  lines.push(
    "If a person must decide or act, send them a card first. Use `\u{27E6}doc ask @name\u{27E7}Question\u{27E6}/doc\u{27E7}`, `\u{27E6}doc confirm @name\u{27E7}Question\u{27E6}/doc\u{27E7}` or `\u{27E6}doc choose @name option:\"A\" option:\"B\"\u{27E7}Question\u{27E6}/doc\u{27E7}`. Their answer comes back here.",
  )
  lines.push(
    "Write each control directly in your response, outside code. Replace the placeholders and keep the request reference unchanged.",
  )
  let at_work = j_get_bool(opts, "atWork") == Some(true)
  lines.push(
    if at_work {
      "Answer it with exactly one of these. It does not end your Run: you were at work here before it came, and you go on:"
    } else if kept {
      "End this turn with exactly one of these. You stay in this conversation afterwards: the program may ask you again here, and a person who writes here reaches you:"
    } else {
      "End this turn with exactly one of these. It ends your Run, so do it last:"
    },
  )
  lines.push("")
  lines.push(
    "- `\u{27E6}doc request reply:" +
    request_ref +
    "\u{27E7}<answer>\u{27E6}/doc\u{27E7}` when it is done. The answer must be " +
    answer,
  )
  if types.length() > 0 {
    lines.push("")
    lines.push(fence_text(join_strings(types, "\n")))
    lines.push("")
  }
  lines.push(
    "- `\u{27E6}doc request refuse:" +
    request_ref +
    "\u{27E7}<why>\u{27E6}/doc\u{27E7}` when you will not do it.",
  )
  lines.push(
    "- `\u{27E6}doc request broke:" +
    request_ref +
    "\u{27E7}<why>\u{27E6}/doc\u{27E7}` when you tried and could not.",
  )
  let has_delegated_by = match delegated_by {
    Some(s) => s.length() > 0
    None => false
  }
  if !has_delegated_by {
    lines.push(
      "- `\u{27E6}doc request delegate:" +
      request_ref +
      " @name\u{27E7}<why>\u{27E6}/doc\u{27E7}` when another person or Agent here should answer the whole request.",
    )
  }
  let by_suffix = match j_get_num(req, "by") {
    Some(b) => " The request closes at " + format_iso_ms(b) + "."
    None => ""
  }
  lines.push("")
  lines.push("A turn that ends without one of these is recorded as failed." + by_suffix)
  let body = asked + join_strings(lines, "\n")
  Json::object({
    "body": Json::string(body),
    "answerFrom": Json::number(asked.length().to_double()),
  }).stringify()
}

///|
#export_name("nornRequestCardJson")
pub fn norn_request_card_json(
  request_json : String,
  request_ref : String,
  holder_json : String,
  asking_json : String,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let holder_val = parse_json_opt(holder_json).unwrap_or(Json::null())
  let (holder_kind, holder_user_id, holder_instance_id) : (
    String,
    String?,
    String?,
  ) = match holder_val {
    String(uid) => ("person", Some(uid), None)
    Object(hm) => {
      let k = j_get_str(hm, "kind").unwrap_or("person")
      if k == "person" {
        ("person", j_get_str(hm, "userId"), None)
      } else {
        ("agent", None, j_get_str(hm, "instanceId"))
      }
    }
    _ => ("person", None, None)
  }
  let asking = match parse_json_opt(asking_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let pres = j_get_obj(asking, "presentation")
  let base_options : Array[Json] = []
  for o in j_get_arr(req, "options").unwrap_or([]) {
    base_options.push(Json::string(norn_value_show(o)))
  }
  let rich_options : Array[Json]? = match pres {
    Some(pm) => j_get_arr(pm, "richOptions")
    None => None
  }
  let options : Array[Json] = if base_options.length() > 0 {
    base_options
  } else {
    match rich_options {
      Some(ro) => {
        let vals : Array[Json] = []
        for item in ro {
          if j_obj(item) is Some(im) {
            vals.push(Json::string(j_get_str(im, "value").unwrap_or("")))
          }
        }
        vals
      }
      None => []
    }
  }
  let out : Map[String, Json] = Map([])
  out["ref"] = Json::string(request_ref)
  out["verb"] = Json::string(j_get_str(req, "verb").unwrap_or(""))
  out["holder"] = Json::string(j_get_str(req, "holder").unwrap_or(""))
  out["holderKind"] = Json::string(holder_kind)
  out["holderUserId"] = match holder_user_id {
    Some(uid) => Json::string(uid)
    None => Json::null()
  }
  match holder_instance_id {
    Some(iid) =>
      if holder_kind == "agent" && iid.length() > 0 {
        out["holderInstanceId"] = Json::string(iid)
      }
    None => ()
  }
  out["text"] = Json::string(j_get_str(req, "text").unwrap_or(""))
  out["about"] = match j_get_str(req, "about") {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["context"] = match j_get_str(req, "context") {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["options"] = Json::array(options)
  out["by"] = match j_get_num(req, "by") {
    Some(b) => Json::string(format_iso_ms(b))
    None => Json::null()
  }
  out["asker"] = match j_get_str(asking, "asker") {
    Some(a) => Json::string(a)
    None => Json::null()
  }
  out["otherwise"] = match j_get_str(asking, "otherwise") {
    Some(o) => Json::string(o)
    None => Json::null()
  }
  out["delegatedBy"] = match j_get_str(req, "delegatedBy") {
    Some(d) => Json::string(d)
    None => Json::null()
  }
  match pres {
    Some(pm) =>
      for k, v in pm {
        out[k] = v
      }
    None => ()
  }
  match rich_options {
    Some(ro) =>
      if ro.length() > 0 {
        out["richOptions"] = Json::array(ro)
      }
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("nornAskingOtherwiseJson")
pub fn norn_asking_otherwise_json(
  source : String,
  asked_with_command : Bool,
) -> String {
  if !asked_with_command {
    return "null"
  }
  let lines = split_lines_crlf(source)
  let prefix = "| NoReply => Answered("
  let plen = prefix.length()
  // First pass: check variant constructor `| NoReply => Answered(Foo)`
  for line in lines {
    if starts_with_at(line, 0, prefix) && ends_with_str(line, ")") {
      let inner = sub_str(line, plen, line.length() - 1)
      if inner.length() > 0 && is_ascii_alpha(cu_at(inner, 0)) &&
        cu_at(inner, 0) >= 65 && cu_at(inner, 0) <= 90 {
        let mut all_alnum = true
        for i = 1; i < inner.length(); i = i + 1 {
          if !is_ascii_alnum(cu_at(inner, i)) {
            all_alnum = false
            break
          }
        }
        if all_alnum {
          return Json::string(inner).stringify()
        }
      }
    }
  }
  // Second pass: check JSON string literal `| NoReply => Answered("...")`
  for line in lines {
    if starts_with_at(line, 0, prefix) && ends_with_str(line, ")") {
      let inner = sub_str(line, plen, line.length() - 1)
      if inner.length() >= 2 &&
        cu_at(inner, 0) == 34 &&
        cu_at(inner, inner.length() - 1) == 34 {
        if parse_json_opt(inner) is Some(String(s)) {
          return Json::string(s).stringify()
        }
      }
    }
  }
  "null"
}

///|
#export_name("nornPersonBodyJson")
pub fn norn_person_body_json(
  request_json : String,
  asking_json : String,
  delegation_json : String,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return ""
  }
  let asking = match parse_json_opt(asking_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let delegation = match parse_json_opt(delegation_json) {
    Some(Object(m)) => Some(m)
    _ => None
  }
  let req_text = j_get_str(req, "text").unwrap_or("")
  let text_lines = split_lines_lf(req_text)
  let first = if text_lines.length() > 0 { text_lines[0] } else { "" }
  let more_sb = StringBuilder()
  for i = 1; i < text_lines.length(); i = i + 1 {
    more_sb.write_string(text_lines[i])
  }
  let has_more = js_trim(more_sb.to_string()).length() > 0
  let pres = j_get_obj(asking, "presentation")
  let rich_labels : Array[String] = []
  match pres {
    Some(pm) =>
      for opt in j_get_arr(pm, "richOptions").unwrap_or([]) {
        if j_obj(opt) is Some(om) {
          rich_labels.push(j_get_str(om, "label").unwrap_or(""))
        }
      }
    None => ()
  }
  let answer_summary = if rich_labels.length() > 0 {
    let sel_mode = match pres {
      Some(pm) => j_get_str(pm, "selectionMode").unwrap_or("single")
      None => "single"
    }
    let prefix = if sel_mode == "multiple" {
      "one or more of"
    } else {
      "one of"
    }
    prefix + ": " + join_strings(rich_labels, ", ")
  } else {
    let ans = split_lines_lf(request_answer_text(req))
    if ans.length() > 0 { ans[0] } else { "" }
  }
  let holder = j_get_str(req, "holder").unwrap_or("")
  let lines : Array[String] = [holder + " " + strip_markdown_inline_chars(first)]
  if has_more {
    lines.push("")
    lines.push(fence_text(req_text))
  }
  if j_get_str(req, "about") is Some(about) {
    lines.push("")
    lines.push("About:")
    lines.push(fence_text(about))
  }
  if j_get_str(req, "context") is Some(ctx) {
    lines.push("")
    lines.push("Given:")
    lines.push(fence_text(ctx))
  }
  for dl in build_delegation_lines(
    holder,
    j_get_str(req, "delegatedBy"),
    delegation,
    "person",
  ) {
    lines.push(dl)
  }
  let otherwise = j_get_str(asking, "otherwise")
  let by_clause = match j_get_num(req, "by") {
    None => ""
    Some(b) => {
      let ow_clause = match otherwise {
        Some(ow) => "; without an answer, " + ow
        None => ""
      }
      " It closes at " + format_iso_ms(b) + ow_clause + "."
    }
  }
  let asker = j_get_str(asking, "asker").unwrap_or("A program")
  lines.push("")
  lines.push(
    "Answer on this card: " +
    answer_summary +
    "." +
    by_clause +
    " " +
    asker +
    " asks.",
  )
  join_strings(lines, "\n")
}

///|
#export_name("formatNornReplyValueStr")
pub fn format_norn_reply_value_str(value_json : String) -> String {
  match parse_json_opt(value_json) {
    Some(v) => format_norn_reply_value_json(v)
    None => ""
  }
}

///|
fn format_norn_reply_text_internal(
  reply : Map[String, Json],
  otherwise : String?,
  omit_private_read : Bool,
) -> String? {
  let tag = j_get_str(reply, "tag").unwrap_or("")
  match tag {
    "Answered" =>
      if omit_private_read {
        None
      } else {
        match reply.get("value") {
          Some(v) => Some(format_norn_reply_value_json(v))
          None => Some("")
        }
      }
    "Refused" | "Broke" => Some(j_get_str(reply, "reason").unwrap_or(""))
    "NoReply" =>
      match otherwise {
        Some(ow) =>
          if ow.length() > 0 {
            Some("It closed without an answer, so " + ow + ".")
          } else {
            Some("It closed without an answer.")
          }
        None => Some("It closed without an answer.")
      }
    "Cancelled" => Some("The program no longer asks this.")
    "Revoked" => Some("The program lost the authority to ask this.")
    _ => None
  }
}

///|
#export_name("formatNornReplyTextJson")
pub fn format_norn_reply_text_json(
  reply_json : String,
  has_otherwise : Bool,
  otherwise : String,
  omit_private_read : Bool,
) -> String {
  let reply = match parse_json_opt(reply_json) {
    Some(Object(m)) => m
    _ => return "null"
  }
  let ow : String? = if has_otherwise { Some(otherwise) } else { None }
  match format_norn_reply_text_internal(reply, ow, omit_private_read) {
    Some(s) => Json::string(s).stringify()
    None => "null"
  }
}

///|
#export_name("nornOutcomeTextStr")
pub fn norn_outcome_text_str(
  holder : String,
  reply_json : String,
  has_otherwise : Bool,
  otherwise : String,
) -> String {
  let reply = match parse_json_opt(reply_json) {
    Some(Object(m)) => m
    _ => return ""
  }
  let tag = j_get_str(reply, "tag").unwrap_or("")
  let ow : String? = if has_otherwise { Some(otherwise) } else { None }
  match tag {
    "Answered" =>
      holder +
      " answered: " +
      format_norn_reply_value_json(reply.get("value").unwrap_or(Json::null()))
    "Refused" => holder + " declined: " + j_get_str(reply, "reason").unwrap_or("")
    "NoReply" | "Cancelled" | "Revoked" =>
      format_norn_reply_text_internal(reply, ow, false).unwrap_or("")
    _ => j_get_str(reply, "reason").unwrap_or("")
  }
}

///|
#export_name("nornRequestResolutionJson")
pub fn norn_request_resolution_json(input_json : String) -> String {
  let inp = match parse_json_opt(input_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let holder = j_get_str(inp, "holder").unwrap_or("")
  let actor_kind = j_get_str(inp, "actorKind").unwrap_or("person")
  let actor_id = j_get_str(inp, "actorId")
  let reply = j_get_obj(inp, "reply").unwrap_or(Map([]))
  let otherwise = j_get_str(inp, "otherwise")
  let delegated_by = j_get_str(inp, "delegatedBy")
  let answer_msg_id = j_get_str(inp, "answerMessageId")
  let selected_values = j_get_arr(inp, "selectedValues").unwrap_or([])
  let resolved_form_answers = j_get_obj(inp, "resolvedFormAnswers")
  let tag = j_get_str(reply, "tag").unwrap_or("")
  let out : Map[String, Json] = Map([])
  match tag {
    "Answered" => {
      let answer_val = format_norn_reply_value_json(
        reply.get("value").unwrap_or(Json::null()),
      )
      out["status"] = Json::string("answered")
      out["actorKind"] = Json::string(actor_kind)
      out["actorLabel"] = Json::string(holder)
      match actor_id {
        Some(id) =>
          if id.length() > 0 {
            out["actorId"] = Json::string(id)
          }
        None => ()
      }
      if selected_values.length() > 0 {
        out["selectedValues"] = Json::array(selected_values)
      }
      match resolved_form_answers {
        Some(fa) =>
          if fa.length() > 0 {
            out["formAnswers"] = Json::object(fa)
          }
        None => ()
      }
      out["text"] = Json::string(answer_val)
      match delegated_by {
        Some(db) =>
          if db.length() > 0 {
            out["delegatedBy"] = Json::string(db)
          }
        None => ()
      }
      match answer_msg_id {
        Some(am) =>
          if am.length() > 0 {
            out["answerMessageId"] = Json::string(am)
          }
        None => ()
      }
    }
    "Refused" => {
      out["status"] = Json::string("refused")
      out["actorKind"] = Json::string(actor_kind)
      out["actorLabel"] = Json::string(holder)
      match actor_id {
        Some(id) =>
          if id.length() > 0 {
            out["actorId"] = Json::string(id)
          }
        None => ()
      }
      out["text"] = Json::string(j_get_str(reply, "reason").unwrap_or(""))
      match delegated_by {
        Some(db) =>
          if db.length() > 0 {
            out["delegatedBy"] = Json::string(db)
          }
        None => ()
      }
      match answer_msg_id {
        Some(am) =>
          if am.length() > 0 {
            out["answerMessageId"] = Json::string(am)
          }
        None => ()
      }
    }
    "Broke" => {
      out["status"] = Json::string("broke")
      out["actorKind"] = Json::string(actor_kind)
      out["actorLabel"] = Json::string(holder)
      match actor_id {
        Some(id) =>
          if id.length() > 0 {
            out["actorId"] = Json::string(id)
          }
        None => ()
      }
      out["text"] = Json::string(j_get_str(reply, "reason").unwrap_or(""))
      match answer_msg_id {
        Some(am) =>
          if am.length() > 0 {
            out["answerMessageId"] = Json::string(am)
          }
        None => ()
      }
    }
    "NoReply" => {
      out["status"] = Json::string("no_reply")
      out["actorKind"] = Json::string("system")
      out["actorLabel"] = Json::string("System")
      match otherwise {
        Some(ow) =>
          if ow.length() > 0 {
            out["otherwise"] = Json::string(ow)
            out["selectedValues"] = Json::array([Json::string(ow)])
          }
        None => ()
      }
    }
    "Cancelled" => {
      out["status"] = Json::string("cancelled")
      out["actorKind"] = Json::string("system")
      out["actorLabel"] = Json::string("Program")
    }
    _ => {
      out["status"] = Json::string("revoked")
      out["actorKind"] = Json::string("system")
      out["actorLabel"] = Json::string("Program")
    }
  }
  Json::object(out).stringify()
}

///|
fn is_reserved_norn_ctor(v : String) -> Bool {
  v == "Yes" ||
  v == "No" ||
  v == "Answered" ||
  v == "Refused" ||
  v == "Broke" ||
  v == "NoReply" ||
  v == "Cancelled" ||
  v == "Revoked" ||
  v == "Some" ||
  v == "None" ||
  v == "Ok" ||
  v == "Error" ||
  v == "First" ||
  v == "Second"
}

///|
fn is_valid_norn_constructor(v : String) -> Bool {
  let len = v.length()
  if len < 1 || len > 41 || is_reserved_norn_ctor(v) {
    return false
  }
  let c0 = cu_at(v, 0)
  if c0 < 65 || c0 > 90 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_alnum(cu_at(v, i)) {
      return false
    }
  }
  true
}

///|
fn is_valid_question_by(raw : String) -> Bool {
  let len = raw.length()
  // Duration: `[1-9]\d{0,3}(m|h|d)`
  if len >= 2 && len <= 5 {
    let last = cu_at(raw, len - 1)
    if (last == 109 || last == 104 || last == 100) &&
      cu_at(raw, 0) >= 49 &&
      cu_at(raw, 0) <= 57 {
      let mut ok = true
      for i = 1; i < len - 1; i = i + 1 {
        if !is_ascii_digit(cu_at(raw, i)) {
          ok = false
          break
        }
      }
      if ok {
        return true
      }
    }
  }
  // UTC time: `\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z` (17 chars)
  if len == 17 &&
    cu_at(raw, 4) == 45 &&
    cu_at(raw, 7) == 45 &&
    cu_at(raw, 10) == 84 &&
    cu_at(raw, 13) == 58 &&
    cu_at(raw, 16) == 90 {
    return parse_fixed_digits(raw, 0, 4) is Some(_) &&
      parse_fixed_digits(raw, 5, 2) is Some(_) &&
      parse_fixed_digits(raw, 8, 2) is Some(_) &&
      parse_fixed_digits(raw, 11, 2) is Some(_) &&
      parse_fixed_digits(raw, 14, 2) is Some(_)
  }
  false
}

///|
#export_name("extractBodyBulletLinesJson")
pub fn extract_body_bullet_lines_json(question : String) -> String {
  let norm = normalize_crlf(question)
  let lines = split_lines_lf(norm)
  let bullets : Array[String] = []
  let mut cut_index = lines.length()
  let mut i = lines.length() - 1
  while i >= 0 {
    let trimmed = js_trim(lines[i])
    if trimmed.length() == 0 {
      if bullets.length() > 0 {
        cut_index = i
      }
      i = i - 1
      continue
    }
    if trimmed.length() >= 3 &&
      (cu_at(trimmed, 0) == 45 || cu_at(trimmed, 0) == 42) &&
      is_js_space(cu_at(trimmed, 1)) {
      let mut p = 1
      while p < trimmed.length() && is_js_space(cu_at(trimmed, p)) {
        p = p + 1
      }
      let rest = sub_str(trimmed, p, trimmed.length())
      if rest.length() == 0 {
        break
      }
      bullets.push(rest)
      cut_index = i
      i = i - 1
    } else {
      break
    }
  }
  if bullets.length() < 2 {
    return Json::object({
      "prompt": Json::string(question),
      "bullets": Json::array([]),
    }).stringify()
  }
  // Reverse bullets back to top-to-bottom order
  let ordered : Array[Json] = []
  let mut k = bullets.length() - 1
  while k >= 0 {
    ordered.push(Json::string(bullets[k]))
    k = k - 1
  }
  let head_lines : Array[String] = []
  for j = 0; j < cut_index; j = j + 1 {
    head_lines.push(lines[j])
  }
  let prompt = js_trim(join_strings(head_lines, "\n"))
  if prompt.length() == 0 {
    return Json::object({
      "prompt": Json::string(question),
      "bullets": Json::array([]),
    }).stringify()
  }
  Json::object({
    "prompt": Json::string(prompt),
    "bullets": Json::array(ordered),
  }).stringify()
}

///|
#export_name("nornQuestionBuildJson")
pub fn norn_question_build_json(input_json : String) -> String {
  let inp = match parse_json_opt(input_json) {
    Some(Object(m)) => m
    _ => return "{\"refusal\":\"Invalid question input\"}"
  }
  let verb = j_get_str(inp, "verb").unwrap_or("")
  let who = j_get_str(inp, "who").unwrap_or("")
  let prompt = j_get_str(inp, "prompt").unwrap_or("")
  let by_opt = j_get_str(inp, "by")
  let otherwise_opt = j_get_str(inp, "otherwise")
  let header_opt = j_get_str(inp, "header")
  let multiple = j_get_bool(inp, "multiple") == Some(true)
  let has_allow_other = j_get_bool(inp, "allowOther") is Some(_)
  let allow_other = j_get_bool(inp, "allowOther") == Some(true)
  let confirm_has_custom_rich = j_get_bool(inp, "confirmHasCustomRich") ==
    Some(true)
  let suggestions = j_get_arr(inp, "suggestions").unwrap_or([])
  let rich_options = j_get_arr(inp, "richOptions").unwrap_or([])
  let ask_gate_ok = j_get_bool(inp, "askGateOk") == Some(true)

  if !is_valid_who_handle(who, true) {
    return Json::object({
      "refusal": Json::string("Name whom to ask, as in @Daniel"),
    }).stringify()
  }
  match by_opt {
    Some(by_str) =>
      if !is_valid_question_by(by_str) {
        return Json::object({
          "refusal": Json::string(
            "--by is a duration such as 4h or 2d, or a UTC time such as 2026-11-20T09:00Z",
          ),
        }).stringify()
      }
    None => ()
  }
  let option_values : Array[String] = []
  let option_labels : Array[String] = []
  let unique_vals : Map[String, Bool] = Map([])
  let mut has_rich_meta = false
  for opt in rich_options {
    if j_obj(opt) is Some(om) {
      let v = j_get_str(om, "value").unwrap_or("")
      let l = j_get_str(om, "label").unwrap_or("")
      option_values.push(v)
      option_labels.push(l)
      unique_vals[v] = true
      if l != v ||
        j_get_str(om, "description") is Some(_) ||
        j_get_str(om, "preview") is Some(_) ||
        j_get_bool(om, "recommended") == Some(true) {
        has_rich_meta = true
      }
    }
  }
  if verb == "choose" {
    if !ask_gate_ok || unique_vals.length() != option_values.length() {
      return Json::object({
        "refusal": Json::string("Give two or more different options for choose"),
      }).stringify()
    }
  }
  let mut all_valid_ctors = true
  for v in option_values {
    if !is_valid_norn_constructor(v) {
      all_valid_ctors = false
      break
    }
  }
  let is_strict_ctor_choose = verb == "choose" &&
    !multiple &&
    !allow_other &&
    all_valid_ctors
  let is_rich_ask_choose = verb == "choose" && !is_strict_ctor_choose

  if otherwise_opt is Some(ow) {
    if by_opt is None {
      let msg = if option_values.length() > 0 {
        "--otherwise is one of " +
        join_strings(option_values, ", ") +
        ", and needs --by: it is the answer taken when that time passes"
      } else {
        "--otherwise needs a question with options, and --by"
      }
      return Json::object({ "refusal": Json::string(msg) }).stringify()
    }
    let in_values = unique_vals.contains(ow)
    if !is_rich_ask_choose && !in_values {
      let msg = if option_values.length() > 0 {
        "--otherwise is one of " +
        join_strings(option_values, ", ") +
        ", and needs --by: it is the answer taken when that time passes"
      } else {
        "--otherwise needs a question with options, and --by"
      }
      return Json::object({ "refusal": Json::string(msg) }).stringify()
    }
    if is_rich_ask_choose && !in_values {
      let mut in_labels = false
      for l in option_labels {
        if l == ow {
          in_labels = true
          break
        }
      }
      if !in_labels {
        return Json::object({
          "refusal": Json::string(
            "--otherwise must match one of the options (" +
            join_strings(option_values, ", ") +
            ")",
          ),
        }).stringify()
      }
    }
  }

  let has_header = match header_opt {
    Some(h) => h.length() > 0
    None => false
  }
  let need_pres = has_header ||
    multiple ||
    allow_other ||
    is_rich_ask_choose ||
    has_rich_meta ||
    suggestions.length() > 0
  let pres_json : Json = if need_pres {
    let pm : Map[String, Json] = Map([])
    match header_opt {
      Some(h) =>
        if h.length() > 0 {
          pm["header"] = Json::string(h)
        }
      None => ()
    }
    if verb == "choose" && (multiple || is_rich_ask_choose || has_rich_meta) {
      pm["selectionMode"] = Json::string(
        if multiple { "multiple" } else { "single" },
      )
    }
    if has_allow_other {
      pm["allowOther"] = Json::boolean(allow_other)
    }
    if is_rich_ask_choose ||
      has_rich_meta ||
      (verb == "confirm" && confirm_has_custom_rich) {
      pm["richOptions"] = Json::array(rich_options)
    }
    if suggestions.length() > 0 {
      pm["suggestions"] = Json::array(suggestions)
    }
    Json::object(pm)
  } else {
    Json::null()
  }

  let by_arg = match by_opt {
    Some(b) => ", ~by=" + b
    None => ""
  }
  let prompt_lit = Json::string(prompt).stringify()
  let body_lines : Array[String] = []
  if is_strict_ctor_choose {
    let req_expr = "choose(" +
      who +
      ", " +
      prompt_lit +
      ", [" +
      join_strings(option_values, ", ") +
      "]" +
      by_arg +
      ")->wait"
    body_lines.push("type choice = " + join_strings(option_values, " | "))
    match otherwise_opt {
      None => body_lines.push(req_expr)
      Some(ow) => {
        body_lines.push("switch " + req_expr + " {")
        body_lines.push("| NoReply => Answered(" + ow + ")")
        body_lines.push("| other => other")
        body_lines.push("}")
      }
    }
  } else if is_rich_ask_choose {
    let req_expr = "ask(" + who + ", " + prompt_lit + by_arg + ")->wait"
    match otherwise_opt {
      None => body_lines.push(req_expr)
      Some(ow) => {
        body_lines.push("switch " + req_expr + " {")
        body_lines.push(
          "| NoReply => Answered(" + Json::string(ow).stringify() + ")",
        )
        body_lines.push("| other => other")
        body_lines.push("}")
      }
    }
  } else {
    let req_expr = verb + "(" + who + ", " + prompt_lit + by_arg + ")->wait"
    match otherwise_opt {
      None => body_lines.push(req_expr)
      Some(ow) => {
        body_lines.push("switch " + req_expr + " {")
        body_lines.push("| NoReply => Answered(" + ow + ")")
        body_lines.push("| other => other")
        body_lines.push("}")
      }
    }
  }
  Json::object({
    "body": Json::string(join_strings(body_lines, "\n")),
    "presentation": pres_json,
  }).stringify()
}

///|
#export_name("nornHarnessQuestionPromptJson")
pub fn norn_harness_question_prompt_json(questions_json : String) -> String {
  let qs = match parse_json_opt(questions_json) {
    Some(Array(a)) => a
    _ => return ""
  }
  if qs.length() == 1 {
    return match j_obj(qs[0]) {
      Some(m) => j_get_str(m, "label").unwrap_or("")
      None => ""
    }
  }
  let lines : Array[String] = []
  for i = 0; i < qs.length(); i = i + 1 {
    let lbl = match j_obj(qs[i]) {
      Some(m) => j_get_str(m, "label").unwrap_or("")
      None => ""
    }
    lines.push((i + 1).to_string() + ". " + lbl)
  }
  join_strings(lines, "\n")
}

///|
#export_name("nornHarnessQuestionBuildJson")
pub fn norn_harness_question_build_json(
  who : String,
  questions_json : String,
  bridge_json : String,
) -> String {
  let qs = match parse_json_opt(questions_json) {
    Some(Array(a)) => a
    _ => []
  }
  if !is_valid_who_handle(who, false) || qs.length() == 0 {
    return Json::object({
      "refusal": Json::string(
        "Harness question requires a valid holder and at least one question",
      ),
    }).stringify()
  }
  let prompt = norn_harness_question_prompt_json(questions_json)
  let pres : Map[String, Json] = Map([])
  if qs.length() == 1 {
    if j_obj(qs[0]) is Some(lone) {
      match j_get_str(lone, "header") {
        Some(h) =>
          if h.length() > 0 {
            pres["header"] = Json::string(h)
          }
        None => ()
      }
      if lone.get("selectionMode") is Some(sm) {
        pres["selectionMode"] = sm
      }
      if lone.get("allowOther") is Some(ao) {
        pres["allowOther"] = ao
      }
      let opts = j_get_arr(lone, "options").unwrap_or([])
      if opts.length() > 0 {
        pres["richOptions"] = Json::array(opts)
      }
    }
  }
  pres["questions"] = Json::array(qs)
  if parse_json_opt(bridge_json) is Some(b) {
    pres["harnessBridge"] = b
  }
  let body = "ask(" + who + ", " + Json::string(prompt).stringify() + ")->wait"
  Json::object({
    "body": Json::string(body),
    "presentation": Json::object(pres),
  }).stringify()
}

///|
fn norn_end_body_internal(ended_opt : Map[String, Json]?, on_page : Bool) -> String {
  let (finished, stopped, lost) = if on_page {
    ("Finished", "Stopped", "Ended without its result")
  } else {
    (
      "The program finished",
      "The program stopped",
      "The program ended without its result",
    )
  }
  let ended = match ended_opt {
    Some(e) => e
    None => return if on_page { "Ended." } else { "The program ended." }
  }
  if j_get_str(ended, "status") == Some("completed") {
    let res = match j_get(ended, "result") {
      Some(r) => norn_value_show(r)
      None => "()"
    }
    return finished + ": " + res
  }
  match j_get_str(ended, "error") {
    Some(err) =>
      if err.length() > 0 {
        return stopped + ": " + err
      }
    None => ()
  }
  let res = match j_get(ended, "result") {
    Some(r) => norn_value_show(r)
    None => "failed"
  }
  lost + ": " + res
}

///|
#export_name("nornEndBodyStr")
pub fn norn_end_body_str(ended_json : String, on_page : Bool) -> String {
  let ended = match parse_json_opt(ended_json) {
    Some(Object(m)) => Some(m)
    _ => None
  }
  norn_end_body_internal(ended, on_page)
}

///|
#export_name("nornEndDeliveryJson")
pub fn norn_end_delivery_json(
  has_author_instance : Bool,
  author_instance_id : String,
  has_page : Bool,
  page_waits_on_json : String,
) -> String {
  if has_page {
    let waits = parse_json_opt(page_waits_on_json).unwrap_or(Json::array([]))
    return Json::object({
      "quiet": Json::boolean(true),
      "waitsOn": waits,
    }).stringify()
  }
  if has_author_instance && author_instance_id.length() > 0 {
    return Json::object({
      "onlyInstanceId": Json::string(author_instance_id),
    }).stringify()
  }
  "{\"quiet\":true}"
}

///|
#export_name("plainResultStr")
pub fn plain_result_str(value_json : String) -> String {
  match parse_json_opt(value_json) {
    Some(v) => format_norn_reply_value_json(unwrap_answered_json(v))
    None => ""
  }
}

///|
fn is_ended_from_outside(err : String) -> Bool {
  err == "Stopped in the conversation" ||
  err == "Removed from its page" ||
  err == "Removed with its page"
}

///|
fn unanswered_reason(reply : Map[String, Json]) -> String {
  match j_get_str(reply, "tag").unwrap_or("") {
    "Broke" => "did not finish: " + j_get_str(reply, "reason").unwrap_or("")
    "Refused" => "declined: " + j_get_str(reply, "reason").unwrap_or("")
    "NoReply" => "did not answer in time"
    _ => "was not answered"
  }
}

///|
fn is_valid_at_mention(name : String) -> Bool {
  let len = name.length()
  if len < 2 || cu_at(name, 0) != 64 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(name, i)
    if is_js_space(c) || c == 64 {
      return false
    }
  }
  true
}

///|
#export_name("nornPageEndJson")
pub fn norn_page_end_json(
  program_json : String,
  app_names_json : String,
) -> String {
  let prog = match parse_json_opt(program_json) {
    Some(Object(m)) => m
    _ => return "{\"body\":\"Ended.\",\"waitsOn\":[]}"
  }
  let app_names = match parse_json_opt(app_names_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let ended = j_get_obj(prog, "ended")
  let requests : Array[Map[String, Json]] = []
  for r in j_get_arr(prog, "requests").unwrap_or([]) {
    if j_obj(r) is Some(rm) {
      requests.push(rm)
    }
  }
  requests.sort_by(fn(a, b) {
    let sa = j_get_num(a, "settledAt").unwrap_or(0.0)
    let sb = j_get_num(b, "settledAt").unwrap_or(0.0)
    if sa < sb { -1 } else if sa > sb { 1 } else { 0 }
  })
  match ended {
    Some(em) =>
      if j_get_str(em, "status") == Some("completed") {
        let result = match j_get(em, "result") {
          Some(rv) => format_norn_reply_value_json(unwrap_answered_json(rv))
          None => ""
        }
        let mut told = false
        for req in requests {
          if j_get_bool(req, "isPersonHolder") != Some(true) {
            match j_get_obj(req, "reply") {
              Some(rm) =>
                if j_get_str(rm, "tag") == Some("Answered") {
                  let ans = format_norn_reply_value_json(
                    rm.get("value").unwrap_or(Json::null()),
                  )
                  if ans == result {
                    told = true
                    break
                  }
                }
              None => ()
            }
          }
        }
        let body = if told || result.length() == 0 || result == "()" {
          "Finished."
        } else {
          "Finished: " + result
        }
        return Json::object({
          "body": Json::string(body),
          "waitsOn": Json::array([]),
        }).stringify()
      }
    None => ()
  }
  match ended {
    None =>
      return Json::object({
        "body": Json::string(norn_end_body_internal(None, true)),
        "waitsOn": Json::array([]),
      }).stringify()
    Some(em) => {
      let err_opt = j_get_str(em, "error")
      match err_opt {
        Some(err) =>
          if is_ended_from_outside(err) {
            return Json::object({
              "body": Json::string(norn_end_body_internal(ended, true)),
              "waitsOn": Json::array([]),
            }).stringify()
          }
        None => ()
      }
      let mut last_opt : Map[String, Json]? = None
      for req in requests {
        if j_get_obj(req, "reply") is Some(rm) {
          let tag = j_get_str(rm, "tag").unwrap_or("")
          if tag != "Answered" && tag != "Cancelled" {
            last_opt = Some(req)
          }
        }
      }
      if err_opt is None {
        match last_opt {
          Some(last) =>
            if j_get_bool(last, "isPersonHolder") == Some(true) {
              return Json::object({
                "body": Json::string(norn_end_body_internal(ended, true)),
                "waitsOn": Json::array([]),
              }).stringify()
            }
          None => ()
        }
      }
      let people : Array[(String, String)] = []
      let raw_people = j_get_arr(prog, "people").unwrap_or([])
      if raw_people.length() > 0 {
        for p in raw_people {
          match j_obj(p) {
            Some(pm) =>
              people.push(
                (
                  j_get_str(pm, "userId").unwrap_or(""),
                  j_get_str(pm, "name").unwrap_or(""),
                ),
              )
            None => ()
          }
        }
      } else {
        if j_get_obj(prog, "authority") is Some(auth) {
          let uid = j_get_str(auth, "userId").unwrap_or("")
          let aname = match j_get_str(auth, "name") {
            Some(n) => if n.length() > 0 { "@" + n } else { "" }
            None => ""
          }
          people.push((uid, aname))
        }
      }
      let where_str = match err_opt {
        Some(err) => "the program stopped: " + err
        None =>
          match last_opt {
            Some(last) => {
              let lreply = j_get_obj(last, "reply").unwrap_or(Map([]))
              match j_get_obj(last, "action") {
                Some(act) => {
                  let app_id = j_get_str(act, "app").unwrap_or("")
                  let disp = j_get_str(app_names, app_id).unwrap_or(app_id)
                  disp +
                  " " +
                  j_get_str(last, "text").unwrap_or("") +
                  " " +
                  unanswered_reason(lreply)
                }
                None => {
                  let llines = split_lines_lf(
                    j_get_str(last, "text").unwrap_or(""),
                  )
                  let first_l = if llines.length() > 0 { llines[0] } else { "" }
                  let asked = strip_markdown_inline_chars(first_l)
                  let clipped = if asked.length() > 200 {
                    sub_str(asked, 0, 200) + "\u{2026}"
                  } else {
                    asked
                  }
                  strip_leading_at(j_get_str(last, "holder").unwrap_or("")) +
                  ", asked \u{201C}" +
                  clipped +
                  "\u{201D}, " +
                  unanswered_reason(lreply)
                }
              }
            }
            None => norn_end_body_internal(ended, true)
          }
      }
      let seen_names : Map[String, Bool] = Map([])
      let unique_names : Array[String] = []
      let seen_uids : Map[String, Bool] = Map([])
      let unique_uids : Array[Json] = []
      for pair in people {
        let (uid, pname) = pair
        if is_valid_at_mention(pname) && !seen_names.contains(pname) {
          seen_names[pname] = true
          unique_names.push(pname)
        }
        if !seen_uids.contains(uid) {
          seen_uids[uid] = true
          unique_uids.push(Json::string(uid))
        }
      }
      let names_str = join_strings(unique_names, " ")
      let prefix = if names_str.length() > 0 { names_str + " " } else { "" }
      let body = prefix +
        "This stopped before it was finished: " +
        where_str +
        ". Nothing more happens by itself: say here what to do next."
      Json::object({
        "body": Json::string(body),
        "waitsOn": Json::array(unique_uids),
      }).stringify()
    }
  }
}

///|
#export_name("delegationRefusalStr")
pub fn delegation_refusal_str(
  conditions_count : Int,
  to : String,
  to_is_agent : Bool,
  to_is_person : Bool,
  to_is_instance : Bool,
) -> String {
  if !to_is_agent && !to_is_person && !to_is_instance {
    return "This host cannot deliver a request to " + to
  }
  if to_is_person && conditions_count > 0 {
    return to +
      " is a person: the request's conditions, such as ~repo, apply to an Agent"
  }
  ""
}

///|
#export_name("compactNornSeenEventsJson")
pub fn compact_norn_seen_events_json(
  seen_events_json : String,
  now_ms : Double,
  ttl_ms : Double,
  max_keys : Int,
) -> String {
  let seen = match parse_json_opt(seen_events_json) {
    Some(Object(m)) => m
    _ => return "{\"dropped\":0,\"deleteField\":false,\"seenEvents\":null}"
  }
  let total = seen.length()
  if total == 0 {
    return "{\"dropped\":0,\"deleteField\":true,\"seenEvents\":null}"
  }
  let safe_ttl = if ttl_ms < 0.0 { 0.0 } else { ttl_ms }
  let safe_max = if max_keys < 0 { 0 } else { max_keys }
  let cutoff = now_ms - safe_ttl
  let kept : Array[(String, Double)] = []
  for key, val in seen {
    match j_num(val) {
      Some(at) =>
        if !at.is_nan() && !at.is_inf() && at >= cutoff {
          kept.push((key, at))
        }
      None => ()
    }
  }
  if kept.length() > safe_max {
    kept.sort_by(fn(a, b) {
      if a.1 != b.1 {
        if b.1 > a.1 { 1 } else { -1 }
      } else {
        compare_strings(a.0, b.0)
      }
    })
  }
  let final_len = if kept.length() > safe_max { safe_max } else { kept.length() }
  let dropped = total - final_len
  if dropped == 0 {
    return "{\"dropped\":0,\"deleteField\":false,\"seenEvents\":null}"
  }
  if final_len == 0 {
    return Json::object({
      "dropped": Json::number(dropped.to_double()),
      "deleteField": Json::boolean(true),
      "seenEvents": Json::null(),
    }).stringify()
  }
  let out_map : Map[String, Json] = Map([])
  for i = 0; i < final_len; i = i + 1 {
    out_map[kept[i].0] = Json::number(kept[i].1)
  }
  Json::object({
    "dropped": Json::number(dropped.to_double()),
    "deleteField": Json::boolean(false),
    "seenEvents": Json::object(out_map),
  }).stringify()
}

///|
fn normalize_branch_scope(scope : String) -> String {
  let mut p = 0
  while starts_with_at(scope, p, "loop:") {
    p = p + 5
  }
  sub_str(scope, p, scope.length())
}

///|
fn scope_matches_prefix(child_norm : String, parent_norm : String) -> Bool {
  child_norm == parent_norm ||
  starts_with_at(child_norm, 0, parent_norm + "/")
}

///|
#export_name("nornStepPlanBranchesJson")
pub fn norn_step_plan_branches_json(payload_json : String) -> String {
  let root = match parse_json_opt(payload_json) {
    Some(Object(m)) => m
    _ => return "{\"descriptors\":[],\"requestBranchAssignments\":{}}"
  }
  let pass_branches = j_get_arr(root, "latestPassBranches").unwrap_or([])
  let requests = j_get_arr(root, "requests").unwrap_or([])
  let existing_req_branches = j_get_obj(root, "existingRequestBranches").unwrap_or(Map([]),
  )
  // Build loop-partition descriptors first
  let descriptors : Array[(String, String, String, Bool, String?)] = []
  for b in pass_branches {
    if j_obj(b) is Some(bm) {
      let raw_loop = j_get_str(bm, "loop").unwrap_or("")
      let loop_name = if starts_with_at(raw_loop, 0, "loop:") {
        sub_str(raw_loop, 5, raw_loop.length())
      } else {
        raw_loop
      }
      let raw_part = j_get_str(bm, "partition").unwrap_or("")
      let partition = if raw_part.length() >= 2 &&
        cu_at(raw_part, 0) == 34 &&
        cu_at(raw_part, raw_part.length() - 1) == 34 {
        match parse_json_opt(raw_part) {
          Some(String(s)) => s
          _ => raw_part
        }
      } else {
        raw_part
      }
      let key = loop_name + ":" + partition
      let scope = j_get_str(bm, "scope").unwrap_or("")
      descriptors.push((key, partition, scope, true, None))
    }
  }
  // Add keyed spawn descriptors nested under deepest matching loop branch
  for r in requests {
    if j_obj(r) is Some(rm) {
      if j_get_str(rm, "verb") != Some("spawn") {
        continue
      }
      let text = j_get_str(rm, "text").unwrap_or("")
      if text == "$spawn" {
        continue
      }
      let spawn_scope = match j_get_str(rm, "spawnScope") {
        Some(sc) => if sc.length() > 0 { sc } else { continue }
        None => continue
      }
      let spawn_norm = normalize_branch_scope(spawn_scope)
      let mut best_outer : (String, String, Int)? = None
      for d in descriptors {
        if d.4 is Some(_) {
          continue
        }
        let d_norm = normalize_branch_scope(d.2)
        if scope_matches_prefix(spawn_norm, d_norm) {
          let len = d_norm.length()
          match best_outer {
            None => best_outer = Some((d.0, d.1, len))
            Some(prev) =>
              if len > prev.2 {
                best_outer = Some((d.0, d.1, len))
              }
          }
        }
      }
      let (key, label) = match best_outer {
        Some((okey, olabel, _)) =>
          (okey + "/spawn:" + text, olabel + " \u{00B7} " + text)
        None => ("spawn:" + text, text)
      }
      let is_active = j_get_obj(rm, "reply") is None
      let req_id = j_get_str(rm, "id").unwrap_or("")
      descriptors.push((key, label, spawn_scope, is_active, Some(req_id)))
    }
  }
  // Sort descriptors by normalized scope length descending for request assignment
  let by_scope : Array[(String, String)] = []
  let by_spawn_id : Map[String, String] = Map([])
  for d in descriptors {
    by_scope.push((d.0, normalize_branch_scope(d.2)))
    if d.4 is Some(sid) {
      by_spawn_id[sid] = d.0
    }
  }
  by_scope.sort_by(fn(a, b) { b.1.length() - a.1.length() })
  let assignments : Map[String, Json] = Map([])
  for r in requests {
    if j_obj(r) is Some(rm) {
      let req_id = j_get_str(rm, "id").unwrap_or("")
      if j_get_str(rm, "verb") == Some("spawn") ||
        existing_req_branches.contains(req_id) ||
        j_get_obj(rm, "action") is Some(_) {
        continue
      }
      let raw_scope = match j_get_str(rm, "scope") {
        Some(sc) => sc
        None => j_get_str(rm, "openedBy").unwrap_or("")
      }
      let req_norm = normalize_branch_scope(raw_scope)
      let mut matched_key : String? = None
      for pair in by_scope {
        if scope_matches_prefix(req_norm, pair.1) {
          matched_key = Some(pair.0)
          break
        }
      }
      if matched_key is None {
        if j_get_str(rm, "spawnOwner") is Some(owner) {
          matched_key = by_spawn_id.get(owner)
        }
      }
      if matched_key is Some(k) {
        assignments[req_id] = Json::string(k)
      }
    }
  }
  let desc_json : Array[Json] = []
  for d in descriptors {
    desc_json.push(
      Json::object({
        "key": Json::string(d.0),
        "label": Json::string(d.1),
        "scope": Json::string(d.2),
        "active": Json::boolean(d.3),
      }),
    )
  }
  Json::object({
    "descriptors": Json::array(desc_json),
    "requestBranchAssignments": Json::object(assignments),
  }).stringify()
}

///|
#export_name("nornStepExtractV2CarryoverJson")
pub fn norn_step_extract_v2_carryover_json(entries_json : String) -> String {
  let entries = match parse_json_opt(entries_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let out : Array[Json] = []
  for key, eval in entries {
    if !starts_with_at(key, 0, "loop:") {
      continue
    }
    match j_obj(eval) {
      Some(em) =>
        if j_get_obj(em, "value") is Some(v) {
          let last_timer = v.get("lastTimerAt").unwrap_or(Json::null())
          let timer_spec = v.get("timerSpec").unwrap_or(Json::null())
          let sealed_rounds = j_get_num(v, "sealedRounds").unwrap_or(0.0)
          let sealed_instants = match j_get_arr(v, "sealedTimerInstants") {
            Some(a) => Json::array(a)
            None => Json::array([])
          }
          let streams = match j_get_obj(v, "streams") {
            Some(sm) => Json::object(sm)
            None => Json::object(Map([]))
          }
          out.push(
            Json::object({
              "lastTimerAt": last_timer,
              "timerSpec": timer_spec,
              "sealedRounds": Json::number(sealed_rounds),
              "sealedTimerInstants": sealed_instants,
              "streams": streams,
            }),
          )
        }
      None => ()
    }
  }
  Json::array(out).stringify()
}

///|
#export_name("nornStepAbandonedReason")
pub fn norn_step_abandoned_reason(
  is_app : Bool,
  verb : String,
  is_person : Bool,
  holder : String,
  handed_on : Bool,
) -> String {
  if is_app {
    if verb == "prepare" {
      "Nobody answered this approval request in 30 days"
    } else if verb == "read" {
      "The read stopped without a confirmed result"
    } else {
      "The action stopped without a confirmed result; it was not tried again"
    }
  } else if is_person {
    holder + " can no longer read this conversation"
  } else if handed_on {
    "The Agent's work on this request ended without an answer, the second time on a new Instance"
  } else {
    "The Agent's work on this request ended without an answer"
  }
}

///|
#export_name("isNornStreamJson")
pub fn is_norn_stream_json(value_json : String) -> Bool {
  match parse_json_opt(value_json) {
    Some(Object(m)) =>
      j_get_str(m, "type") == Some("source") &&
      j_get_str(m, "kind") == Some("stream") &&
      j_get_str(m, "name") is Some(_) &&
      j_get_arr(m, "args") is Some(_)
    _ => false
  }
}

///|
fn stream_string_val(val : Json?) -> String? {
  match val {
    Some(Object(m)) =>
      if j_get_str(m, "type") == Some("string") {
        j_get_str(m, "value")
      } else {
        None
      }
    _ => None
  }
}

///|
#export_name("matchesEventsStreamJson")
pub fn matches_events_stream_json(
  stream_json : String,
  app : String,
  kind : String,
  has_source : Bool,
  source : String,
  has_subject : Bool,
  subject : String,
) -> Bool {
  let st = match parse_json_opt(stream_json) {
    Some(Object(m)) => m
    _ => return false
  }
  if j_get_str(st, "name") != Some("Events.events") {
    return false
  }
  let args = j_get_arr(st, "args").unwrap_or([])
  if args.length() == 0 {
    return false
  }
  match j_obj(args[0]) {
    Some(km) => {
      if j_get_str(km, "type") != Some("variant") ||
        j_get_str(km, "name") != Some("EventKind") {
        return false
      }
      let kargs = j_get_arr(km, "args").unwrap_or([])
      if kargs.length() != 2 {
        return false
      }
      if stream_string_val(Some(kargs[0])) != Some(app) ||
        stream_string_val(Some(kargs[1])) != Some(kind) {
        return false
      }
    }
    None => return false
  }
  let labels = j_get_obj(st, "labels").unwrap_or(Map([]))
  match labels.get("source") {
    Some(lv) =>
      match lv {
        Null => ()
        _ =>
          if !has_source || stream_string_val(Some(lv)) != Some(source) {
            return false
          }
      }
    None => ()
  }
  match labels.get("subject") {
    Some(lv) =>
      match lv {
        Null => ()
        _ =>
          if !has_subject || stream_string_val(Some(lv)) != Some(subject) {
            return false
          }
      }
    None => ()
  }
  true
}

///|
#export_name("matchesGithubStreamJson")
pub fn matches_github_stream_json(
  stream_json : String,
  kind : String,
  repository : String,
) -> Bool {
  let st = match parse_json_opt(stream_json) {
    Some(Object(m)) => m
    _ => return false
  }
  let expected = if kind == "ci-failed" { "ciFailed" } else { "prMerged" }
  if j_get_str(st, "name") != Some(expected) {
    return false
  }
  let args = j_get_arr(st, "args").unwrap_or([])
  args.length() > 0 && stream_string_val(Some(args[0])) == Some(repository)
}

///|
#export_name("matchesAppStreamJson")
pub fn matches_app_stream_json(
  stream_json : String,
  provider : String,
  feature : String,
) -> Bool {
  let st = match parse_json_opt(stream_json) {
    Some(Object(m)) => m
    _ => return false
  }
  if j_get_str(st, "name") != Some("appEvent") {
    return false
  }
  let args = j_get_arr(st, "args").unwrap_or([])
  if args.length() == 0 || stream_string_val(Some(args[0])) != Some(provider) {
    return false
  }
  let labels = j_get_obj(st, "labels").unwrap_or(Map([]))
  match labels.get("feature") {
    None => true
    Some(Null) => true
    Some(fv) => stream_string_val(Some(fv)) == Some(feature)
  }
}
