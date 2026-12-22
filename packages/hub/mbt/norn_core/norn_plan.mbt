///|
let plan_unwritten : String = "\u{2026}"

///|
fn plan_sample_value(
  form : Json,
  definitions : Map[String, Json],
  depth : Int,
) -> Json {
  let fm = match j_obj(form) {
    Some(m) => m
    None => return norn_text_val(plan_unwritten)
  }
  let kind = j_get_str(fm, "kind").unwrap_or("")
  if kind == "list" {
    return Json::object({
      "type": Json::string("list"),
      "values": Json::array([]),
    })
  }
  if kind == "tuple" {
    let elems = j_get_arr(fm, "elements").unwrap_or([])
    let vals : Array[Json] = []
    for el in elems {
      vals.push(plan_sample_value(el, definitions, depth + 1))
    }
    return Json::object({
      "type": Json::string("tuple"),
      "values": Json::array(vals),
    })
  }
  if kind == "base" {
    let name = j_get_str(fm, "name").unwrap_or("")
    if name == "bool" {
      return norn_bool_val(true)
    }
    if name == "unit" {
      return norn_unit_val()
    }
    if name == "int" || name == "float" || name == "time" || name == "duration" {
      return Json::object({
        "type": Json::string(name),
        "value": Json::string("0"),
      })
    }
    return norn_text_val(plan_unwritten)
  }
  let def_opt : Map[String, Json]? = if kind == "named" {
    match j_get_str(fm, "name") {
      Some(n) =>
        match definitions.get(n) {
          Some(Object(dm)) => Some(dm)
          _ => None
        }
      None => None
    }
  } else {
    None
  }
  if def_opt is Some(def) {
    let dkind = j_get_str(def, "kind").unwrap_or("")
    if dkind == "record" {
      let fields : Map[String, Json] = Map([])
      for f in j_get_arr(def, "fields").unwrap_or([]) {
        if j_obj(f) is Some(fobj) {
          let fname = j_get_str(fobj, "name").unwrap_or("")
          let fform = fobj.get("form").unwrap_or(Json::null())
          fields[fname] = plan_sample_value(fform, definitions, depth + 1)
        }
      }
      return Json::object({
        "type": Json::string("record"),
        "fields": Json::object(fields),
      })
    }
    if dkind == "variant" {
      let ctors = j_get_arr(def, "constructors").unwrap_or([])
      if ctors.length() > 0 {
        let mut chosen = ctors[0]
        if depth > 4 {
          for c in ctors {
            match j_obj(c) {
              Some(cm) =>
                if j_get_arr(cm, "args").unwrap_or([]).length() == 0 {
                  chosen = c
                  break
                }
              None => ()
            }
          }
        }
        if j_obj(chosen) is Some(cm) {
          let cname = j_get_str(cm, "name").unwrap_or("")
          let cargs = j_get_arr(cm, "args").unwrap_or([])
          let sampled_args : Array[Json] = []
          for a in cargs {
            sampled_args.push(plan_sample_value(a, definitions, depth + 1))
          }
          return norn_variant_val(cname, sampled_args)
        }
      }
    }
    if dkind == "host" {
      return Json::object({
        "type": Json::string("record"),
        "fields": Json::object({ "text": norn_text_val(plan_unwritten) }),
      })
    }
  }
  norn_text_val(plan_unwritten)
}

///|
#export_name("planSampleValueJson")
pub fn plan_sample_value_json(
  form_json : String,
  definitions_json : String,
  depth : Int,
) -> String {
  let form = parse_json_opt(form_json).unwrap_or(Json::null())
  let defs = match parse_json_opt(definitions_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  plan_sample_value(form, defs, depth).stringify()
}

///|
#export_name("planRequestAnswersJson")
pub fn plan_request_answers_json(
  request_json : String,
  action_specs_json : String,
  has_prepared_reply : Bool,
  prepared_reply_json : String,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let verb = j_get_str(req, "verb").unwrap_or("")
  let out : Array[Json] = []
  let push_answer = fn(label : String, val : Json) -> Unit {
    out.push(Json::object({ "label": Json::string(label), "value": val }))
  }
  if verb == "confirm" {
    push_answer("Yes", norn_variant_val("Yes", []))
    push_answer("No", norn_variant_val("No", []))
    return Json::array(out).stringify()
  }
  if verb == "choose" {
    for opt in j_get_arr(req, "options").unwrap_or([]) {
      push_answer(norn_value_show(opt), opt)
    }
    return Json::array(out).stringify()
  }
  if verb == "judge" {
    push_answer("true", norn_bool_val(true))
    push_answer("false", norn_bool_val(false))
    return Json::array(out).stringify()
  }
  if verb == "ask" {
    push_answer("answered", norn_text_val(plan_unwritten))
    return Json::array(out).stringify()
  }
  if j_get_obj(req, "action") is Some(action) {
    if verb == "prepare" {
      if has_prepared_reply {
        match parse_json_opt(prepared_reply_json) {
          Some(Object(rm)) =>
            if j_get_str(rm, "tag") == Some("Answered") {
              if rm.get("value") is Some(v) {
                push_answer("approved", v)
              }
            }
          _ => ()
        }
      }
      return Json::array(out).stringify()
    }
    let action_name = j_get_str(action, "name").unwrap_or("")
    let fields : Map[String, Json] = Map([])
    fields["summary"] = norn_text_val(plan_unwritten)
    fields["url"] = norn_variant_val("None", [])
    match parse_json_opt(action_specs_json) {
      Some(Array(specs)) =>
        for sp in specs {
          match j_obj(sp) {
            Some(sm) =>
              if j_get_str(sm, "name") == Some(action_name) {
                for f in j_get_arr(sm, "output").unwrap_or([]) {
                  if j_obj(f) is Some(fm) {
                    let fname = j_get_str(fm, "name").unwrap_or("")
                    if fname == "summary" || fname == "url" {
                      continue
                    }
                    let ftype = j_get_str(fm, "type").unwrap_or("")
                    let sample_raw : Json = if ftype == "int" ||
                      ftype == "float" {
                      Json::number(0.0)
                    } else if ftype == "bool" {
                      Json::boolean(false)
                    } else if ftype == "string" {
                      Json::string(plan_unwritten)
                    } else {
                      Json::array([])
                    }
                    fields[fname] = plain_json_to_norn_value(sample_raw)
                  }
                }
                break
              }
            None => ()
          }
        }
      _ => ()
    }
    let lbl = if verb == "read" { "read" } else { "done" }
    push_answer(
      lbl,
      Json::object({
        "type": Json::string("record"),
        "fields": Json::object(fields),
      }),
    )
    return Json::array(out).stringify()
  }
  match j_get_obj(req, "form") {
    None => {
      push_answer(
        "answered",
        Json::object({
          "type": Json::string("record"),
          "fields": Json::object({ "text": norn_text_val(plan_unwritten) }),
        }),
      )
      return Json::array(out).stringify()
    }
    Some(report) => {
      let form = report.get("form").unwrap_or(Json::null())
      let defs = j_get_obj(report, "definitions").unwrap_or(Map([]))
      let def_opt : Map[String, Json]? = match j_obj(form) {
        Some(fm) =>
          if j_get_str(fm, "kind") == Some("named") {
            match j_get_str(fm, "name") {
              Some(n) =>
                match defs.get(n) {
                  Some(Object(dm)) => Some(dm)
                  _ => None
                }
              None => None
            }
          } else {
            None
          }
        None => None
      }
      match def_opt {
        Some(def) =>
          if j_get_str(def, "kind") == Some("variant") {
            for ctor in j_get_arr(def, "constructors").unwrap_or([]) {
              if j_obj(ctor) is Some(cm) {
                let cname = j_get_str(cm, "name").unwrap_or("")
                let cargs = j_get_arr(cm, "args").unwrap_or([])
                let sampled : Array[Json] = []
                for a in cargs {
                  sampled.push(plan_sample_value(a, defs, 1))
                }
                push_answer(cname, norn_variant_val(cname, sampled))
              }
            }
            return Json::array(out).stringify()
          }
        None => ()
      }
      push_answer("answered", plan_sample_value(form, defs, 0))
      Json::array(out).stringify()
    }
  }
}

///|
fn plan_ways_text_internal(
  some_ways : Array[(String, Bool)],
  all_ways : Array[(String, Bool)],
) -> String {
  let given : Array[String] = []
  let failed : Array[String] = []
  for pair in some_ways {
    if pair.1 {
      failed.push(pair.0)
    } else {
      given.push(pair.0)
    }
  }
  let mut all_given = 0
  let mut all_failed = 0
  for pair in all_ways {
    if pair.1 {
      all_failed = all_failed + 1
    } else {
      all_given = all_given + 1
    }
  }
  let parts : Array[String] = []
  if given.length() > 0 {
    if given.length() == all_given {
      parts.push("answered")
    } else {
      for g in given {
        parts.push(g)
      }
    }
  }
  if failed.length() > 0 {
    if failed.length() == all_failed {
      parts.push("otherwise")
    } else {
      for f in failed {
        parts.push(f)
      }
    }
  }
  join_strings(parts, ", ")
}

///|
fn plan_stream_word(val : Json?) -> String {
  match val {
    Some(Object(m)) =>
      if j_get_str(m, "type") == Some("string") {
        j_get_str(m, "value").unwrap_or("")
      } else {
        ""
      }
    _ => ""
  }
}

///|
fn plan_stream_text_val(stream : Json) -> String {
  let m = match j_obj(stream) {
    Some(o) => o
    None => return ""
  }
  let name = j_get_str(m, "name").unwrap_or("")
  let args = j_get_arr(m, "args").unwrap_or([])
  let labels = j_get_obj(m, "labels").unwrap_or(Map([]))
  let arg0 : Json? = if args.length() > 0 { Some(args[0]) } else { None }
  if name == "ciFailed" {
    return "CI fails on " + plan_stream_word(arg0)
  }
  if name == "prMerged" {
    return "a pull request merges on " + plan_stream_word(arg0)
  }
  if name == "appEvent" {
    let feat = plan_stream_word(labels.get("feature"))
    let fword = if feat.length() > 0 { feat } else { "an event" }
    return plan_stream_word(arg0) + " reports " + fword
  }
  if name == "Events.events" {
    let mut app = ""
    let mut kind = ""
    match arg0 {
      Some(Object(km)) =>
        if j_get_str(km, "type") == Some("variant") &&
          j_get_str(km, "name") == Some("EventKind") {
          let kargs = j_get_arr(km, "args").unwrap_or([])
          if kargs.length() > 0 {
            app = plan_stream_word(Some(kargs[0]))
          }
          if kargs.length() > 1 {
            kind = plan_stream_word(Some(kargs[1]))
          }
        }
      _ => ()
    }
    let source = plan_stream_word(labels.get("source"))
    let app_str = if app.length() > 0 { app } else { "event" }
    let kind_str = if kind.length() > 0 { kind } else { "event" }
    return app_str +
      " " +
      kind_str +
      (if source.length() > 0 { " on " + source } else { "" })
  }
  name
}

///|
#export_name("planStreamTextJson")
pub fn plan_stream_text_json(stream_json : String) -> String {
  match parse_json_opt(stream_json) {
    Some(v) => plan_stream_text_val(v)
    None => ""
  }
}

///|
#export_name("planWaitsBegunJson")
pub fn plan_waits_begun_json(ledger_json : String) -> String {
  let ledger = match parse_json_opt(ledger_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let waits : Map[String, Double] = Map([])
  match j_get_obj(ledger, "continuation") {
    Some(cont) => {
      let fibers = j_get_obj(cont, "fibers").unwrap_or(Map([]))
      for _, fval in fibers {
        match j_obj(fval) {
          Some(fm) =>
            match j_get_obj(fm, "wait") {
              Some(wm) =>
                if j_get_str(wm, "kind") == Some("forEach") {
                  let fid = j_get_str(fm, "id").unwrap_or("")
                  let lid = j_get_str(wm, "loopId").unwrap_or("")
                  let sealed_count = match j_get_obj(wm, "state") {
                    Some(sm) => j_get_num(sm, "sealedRounds").unwrap_or(0.0)
                    None => 0.0
                  }
                  waits["cont:" + fid + ":" + lid] = sealed_count
                }
              None => ()
            }
          None => ()
        }
      }
    }
    None => {
      let entries = j_get_obj(ledger, "entries").unwrap_or(Map([]))
      for key, eval in entries {
        if starts_with_at(key, 0, "loop:") {
          match j_obj(eval) {
            Some(em) =>
              if j_get_obj(em, "value") is Some(st) {
                let active_is_null = match st.get("active") {
                  Some(Null) => true
                  _ => false
                }
                match j_get_num(st, "sealedRounds") {
                  Some(sr) =>
                    if active_is_null {
                      waits[key] = sr
                    }
                  None => ()
                }
              }
            None => ()
          }
          continue
        }
        if !starts_with_at(key, 0, "wait:") || !ends_with_str(key, "/began") {
          continue
        }
        let base = sub_str(key, 0, key.length() - 6)
        if entries.contains(base) {
          continue
        }
        let hash = index_of_char(base, 35, 0)
        let place = if hash >= 0 { sub_str(base, 0, hash) } else { base }
        let count = if hash >= 0 {
          parse_double_str(sub_str(base, hash + 1, base.length())).unwrap_or(0.0)
        } else {
          0.0
        }
        let prev = waits.get(place).unwrap_or(0.0)
        waits[place] = if count > prev { count } else { prev }
      }
    }
  }
  let out : Map[String, Json] = Map([])
  for k, v in waits {
    out[k] = Json::number(v)
  }
  Json::object(out).stringify()
}

///|
fn js_json_to_sort_key(val : Json) -> String {
  match val {
    Null => ""
    True => "true"
    False => "false"
    Number(n, ..) =>
      if n.floor() == n && n >= -9007199254740991.0 && n <= 9007199254740991.0 {
        n.to_int64().to_string()
      } else {
        n.to_string()
      }
    String(s) => s
    Array(arr) => {
      let parts : Array[String] = []
      for item in arr {
        parts.push(js_json_to_sort_key(item))
      }
      join_strings(parts, ",")
    }
    Object(_) => "[object Object]"
  }
}

///|
#export_name("planRoundsHandledJson")
pub fn plan_rounds_handled_json(ledger_json : String) -> String {
  let ledger = match parse_json_opt(ledger_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let pairs : Array[(String, Json)] = []
  match j_get_obj(ledger, "continuation") {
    Some(cont) => {
      let fibers = j_get_obj(cont, "fibers").unwrap_or(Map([]))
      for _, fval in fibers {
        if j_obj(fval) is Some(fm) {
          let fid = j_get_str(fm, "id").unwrap_or("")
          if j_get_obj(fm, "wait") is Some(wm) {
            let wk = j_get_str(wm, "kind").unwrap_or("")
            if wk == "forEach" || wk == "together" {
              let lid = j_get_str(wm, "loopId").unwrap_or("")
              let sr = match j_get_obj(wm, "state") {
                Some(sm) => j_get_num(sm, "sealedRounds").unwrap_or(0.0)
                None => 0.0
              }
              let entry = Json::array([
                Json::string(fid + ":" + lid),
                Json::number(sr),
              ])
              pairs.push((js_json_to_sort_key(entry), entry))
            }
          }
          for lf in j_get_arr(fm, "loops").unwrap_or([]) {
            if j_obj(lf) is Some(lfm) {
              let lid = j_get_str(lfm, "loopId").unwrap_or("")
              let sr = match j_get_obj(lfm, "state") {
                Some(sm) => j_get_num(sm, "sealedRounds").unwrap_or(0.0)
                None => 0.0
              }
              let entry = Json::array([
                Json::string(fid + ":" + lid),
                Json::number(sr),
              ])
              pairs.push((js_json_to_sort_key(entry), entry))
            }
          }
        }
      }
    }
    None => {
      let entries = j_get_obj(ledger, "entries").unwrap_or(Map([]))
      for key, eval in entries {
        if ends_with_str(key, "/handled") || starts_with_at(key, 0, "loop:") {
          let v : Json = if starts_with_at(key, 0, "loop:") {
            let sr = match j_obj(eval) {
              Some(em) =>
                match j_get_obj(em, "value") {
                  Some(st) => j_get_num(st, "sealedRounds").unwrap_or(0.0)
                  None => 0.0
                }
              None => 0.0
            }
            Json::number(sr)
          } else {
            match j_obj(eval) {
              Some(em) => em.get("value").unwrap_or(Json::null())
              None => Json::null()
            }
          }
          let entry = Json::array([Json::string(key), v])
          pairs.push((js_json_to_sort_key(entry), entry))
        }
      }
    }
  }
  pairs.sort_by(fn(a, b) { compare_strings(a.0, b.0) })
  let sorted : Array[Json] = []
  for p in pairs {
    sorted.push(p.1)
  }
  Json::array(sorted).stringify()
}

///|
fn plan_strip_flow_volatile(val : Json) -> Json {
  match val {
    Array(arr) => {
      let out : Array[Json] = []
      for item in arr {
        out.push(plan_strip_flow_volatile(item))
      }
      Json::array(out)
    }
    Object(m) => {
      let out : Map[String, Json] = Map([])
      for k, v in m {
        if k == "result" || k == "at" || k == "by" {
          continue
        }
        out[k] = plan_strip_flow_volatile(v)
      }
      Json::object(out)
    }
    _ => val
  }
}

///|
#export_name("planSameFlowJson")
pub fn plan_same_flow_json(steps_json : String) -> String {
  match parse_json_opt(steps_json) {
    Some(v) => plan_strip_flow_volatile(v).stringify()
    None => "[]"
  }
}

///|
#export_name("planPassBudget")
pub fn plan_pass_budget(ledger_json_len : Int) -> Int {
  let denom = if ledger_json_len <= 0 { 1 } else { ledger_json_len }
  let raw = 20000000 / denom
  if raw < 24 {
    24
  } else if raw > 300 {
    300
  } else {
    raw
  }
}

///|
#export_name("planClassifyEndJson")
pub fn plan_classify_end_json(
  status : String,
  has_error : Bool,
  error : String,
  has_result : Bool,
  result_json : String,
) -> String {
  let raw_result = if has_error {
    error
  } else if has_result {
    match parse_json_opt(result_json) {
      Some(val) => {
        let typ = match j_obj(val) {
          Some(m) => j_get_str(m, "type").unwrap_or("")
          None => ""
        }
        if typ != "unit" {
          format_norn_reply_value_json(unwrap_answered_json(val))
        } else {
          ""
        }
      }
      None => ""
    }
  } else {
    ""
  }
  let result = if raw_result == plan_unwritten {
    "the answer"
  } else if raw_result.contains(plan_unwritten) {
    ""
  } else {
    raw_result
  }
  Json::object({
    "kind": Json::string("end"),
    "failed": Json::boolean(status == "failed"),
    "result": Json::string(result),
  }).stringify()
}

///|
#export_name("planBuildWaitStepJson")
pub fn plan_build_wait_step_json(
  has_at : Bool,
  at_ms : Double,
  outside_streams_json : String,
) -> String {
  let on_arr : Array[Json] = []
  match parse_json_opt(outside_streams_json) {
    Some(Array(streams)) =>
      for st in streams {
        on_arr.push(Json::string(plan_stream_text_val(st)))
      }
    _ => ()
  }
  Json::object({
    "kind": Json::string("wait"),
    "at": if has_at { Json::string(format_iso_ms(at_ms)) } else { Json::null() },
    "on": Json::array(on_arr),
    "repeats": Json::boolean(false),
    "every": Json::null(),
  }).stringify()
}

///|
#export_name("planBuildAskStepJson")
pub fn plan_build_ask_step_json(
  request_json : String,
  app_display_name : String,
  is_open : Bool,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let verb = j_get_str(req, "verb").unwrap_or("")
  let (holder, text) = norn_request_words_internal(req, app_display_name)
  let options : Array[Json] = []
  for opt in j_get_arr(req, "options").unwrap_or([]) {
    options.push(Json::string(norn_value_show(opt)))
  }
  let by_num = j_get_num(req, "by")
  let opened_at = j_get_num(req, "openedAt").unwrap_or(0.0)
  let by_json : Json = match by_num {
    Some(b) => if is_open { Json::string(format_iso_ms(b)) } else { Json::null() }
    None => Json::null()
  }
  let within_json : Json = match by_num {
    Some(b) => if is_open { Json::null() } else { Json::number(b - opened_at) }
    None => Json::null()
  }
  let conditions = req.get("conditions").unwrap_or(Json::object(Map([])))
  Json::object({
    "kind": Json::string("ask"),
    "verb": Json::string(verb),
    "holder": Json::string(holder),
    "text": Json::string(text),
    "conditions": conditions,
    "options": Json::array(options),
    "open": Json::boolean(is_open),
    "by": by_json,
    "within": within_json,
    "main": Json::null(),
    "otherwise": Json::array([]),
  }).stringify()
}

///|
#export_name("planFindLoopReturnJson")
pub fn plan_find_loop_return_json(
  stood_json : String,
  waits_json : String,
  rounds : String,
  has_at : Bool,
  at_ms : Double,
) -> String {
  let waits : Map[String, Double] = Map([])
  match parse_json_opt(waits_json) {
    Some(Object(wm)) =>
      for k, v in wm {
        if j_num(v) is Some(n) {
          waits[k] = n
        }
      }
    _ => ()
  }
  let stood = match parse_json_opt(stood_json) {
    Some(Array(a)) => a
    _ => return "{\"matchedIndex\":-1,\"hasEvery\":false,\"everyMs\":0}"
  }
  for idx = 0; idx < stood.length(); idx = idx + 1 {
    let entry = match j_obj(stood[idx]) {
      Some(m) => m
      None => continue
    }
    let s_rounds = j_get_str(entry, "rounds").unwrap_or("")
    if s_rounds == rounds {
      continue
    }
    let s_waits = j_get_obj(entry, "waits").unwrap_or(Map([]))
    let mut advanced = false
    for place, count in waits {
      match j_get_num(s_waits, place) {
        Some(prev_count) =>
          if count > prev_count {
            advanced = true
            break
          }
        None => ()
      }
    }
    if advanced {
      let mut has_every = false
      let mut every_ms = 0.0
      if has_at {
        match j_get_str(entry, "stepAt") {
          Some(at_str) =>
            if parse_iso_utc_ms(at_str) is Some(prev_ms) {
              has_every = true
              every_ms = at_ms - prev_ms
            }
          None => ()
        }
      }
      return Json::object({
        "matchedIndex": Json::number(idx.to_double()),
        "hasEvery": Json::boolean(has_every),
        "everyMs": Json::number(every_ms),
      }).stringify()
    }
  }
  "{\"matchedIndex\":-1,\"hasEvery\":false,\"everyMs\":0}"
}

///|
#export_name("planGroupOutcomesJson")
pub fn plan_group_outcomes_json(
  ways_json : String,
  outcomes_json : String,
) -> String {
  let all_ways : Array[(String, Bool)] = []
  match parse_json_opt(ways_json) {
    Some(Array(arr)) =>
      for w in arr {
        match j_obj(w) {
          Some(wm) =>
            all_ways.push(
              (
                j_get_str(wm, "label").unwrap_or(""),
                j_get_bool(wm, "failure").unwrap_or(false),
              ),
            )
          None => ()
        }
      }
    _ => ()
  }
  let outcomes = match parse_json_opt(outcomes_json) {
    Some(Array(arr)) => arr
    _ => return "{\"main\":null,\"otherwise\":[],\"mainSteps\":[]}"
  }
  let groups_same : Array[String] = []
  let groups_ways : Array[Array[(String, Bool)]] = []
  let groups_steps : Array[Json] = []
  for item in outcomes {
    let om = match j_obj(item) {
      Some(m) => m
      None => continue
    }
    let idx = j_get_num(om, "wayIndex").unwrap_or(-1.0).to_int()
    if idx < 0 || idx >= all_ways.length() {
      continue
    }
    let steps = om.get("steps").unwrap_or(Json::array([]))
    let same = plan_strip_flow_volatile(steps).stringify()
    let mut found = -1
    for gi = 0; gi < groups_same.length(); gi = gi + 1 {
      if groups_same[gi] == same {
        found = gi
        break
      }
    }
    if found >= 0 {
      groups_ways[found].push(all_ways[idx])
    } else {
      groups_same.push(same)
      groups_ways.push([all_ways[idx]])
      groups_steps.push(steps)
    }
  }
  if groups_same.length() == 0 {
    return "{\"main\":null,\"otherwise\":[],\"mainSteps\":[]}"
  }
  let main_json : Json = if groups_same.length() > 1 {
    Json::string(plan_ways_text_internal(groups_ways[0], all_ways))
  } else {
    Json::null()
  }
  let otherwise : Array[Json] = []
  for gi = 1; gi < groups_same.length(); gi = gi + 1 {
    otherwise.push(
      Json::object({
        "when": Json::string(plan_ways_text_internal(groups_ways[gi], all_ways)),
        "steps": groups_steps[gi],
      }),
    )
  }
  Json::object({
    "main": main_json,
    "otherwise": Json::array(otherwise),
    "mainSteps": groups_steps[0],
  }).stringify()
}
