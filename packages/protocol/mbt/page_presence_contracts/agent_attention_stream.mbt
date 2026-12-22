///|
fn same_opt_str_field(
  a : Map[String, Json],
  b : Map[String, Json],
  key : String,
) -> Bool {
  get_opt_str(a, key) == get_opt_str(b, key)
}

///|
fn get_opt_num(m : Map[String, Json], key : String) -> Double? {
  match m.get(key) {
    Some(Number(d, ..)) => Some(d)
    _ => None
  }
}

///|
fn same_container_maps(a : Map[String, Json]?, b : Map[String, Json]?) -> Bool {
  match (a, b) {
    (Some(am), Some(bm)) =>
      get_opt_str(am, "kind") == get_opt_str(bm, "kind") &&
      get_opt_str(am, "id") == get_opt_str(bm, "id")
    _ => false
  }
}

///|
fn same_waiting_on_opt(a : Json?, b : Json?) -> Bool {
  let a_none = is_undef_or_null(a)
  let b_none = is_undef_or_null(b)
  if a_none && b_none {
    return true
  }
  if a_none || b_none {
    return false
  }
  match (a, b) {
    (Some(aj), Some(bj)) =>
      match (as_plain_obj(aj), as_plain_obj(bj)) {
        (Some(am), Some(bm)) =>
          same_opt_str_field(am, bm, "kind") && same_opt_str_field(am, bm, "id")
        _ => false
      }
    _ => false
  }
}

///|
#export_name("sameAttentionLocusJson")
pub fn same_attention_locus_json(a_json : String, b_json : String) -> Bool {
  let a = match unwrap_sentinel_root(a_json) {
    Some(j) => as_plain_obj(j)
    None => None
  }
  let b = match unwrap_sentinel_root(b_json) {
    Some(j) => as_plain_obj(j)
    None => None
  }
  match (a, b) {
    (None, None) => true
    (Some(am), Some(bm)) => {
      let act_a = match am.get("actor") {
        Some(j) => as_plain_obj(j)
        None => None
      }
      let act_b = match bm.get("actor") {
        Some(j) => as_plain_obj(j)
        None => None
      }
      let actor_eq = match (act_a, act_b) {
        (Some(aa), Some(ab)) =>
          same_opt_str_field(aa, ab, "kind") &&
          same_opt_str_field(aa, ab, "id") &&
          same_opt_str_field(aa, ab, "name")
        _ => false
      }
      let cont_a = match am.get("container") {
        Some(j) => as_plain_obj(j)
        None => None
      }
      let cont_b = match bm.get("container") {
        Some(j) => as_plain_obj(j)
        None => None
      }
      actor_eq &&
      same_container_maps(cont_a, cont_b) &&
      same_opt_str_field(am, bm, "blockId") &&
      get_opt_num(am, "charOffset") == get_opt_num(bm, "charOffset") &&
      get_opt_num(am, "charEnd") == get_opt_num(bm, "charEnd") &&
      same_opt_str_field(am, bm, "verb") &&
      same_opt_str_field(am, bm, "object") &&
      same_waiting_on_opt(am.get("waitingOn"), bm.get("waitingOn")) &&
      get_opt_num(am, "since") == get_opt_num(bm, "since")
    }
    _ => false
  }
}

///|
fn locus_map_to_wp_record(lm : Map[String, Json]) -> Json {
  let out : Map[String, Json] = Map([])
  match lm.get("actor") {
    Some(a) => out["actor"] = a
    None => ()
  }
  match lm.get("verb") {
    Some(v) => out["verb"] = v
    None => ()
  }
  match lm.get("since") {
    Some(s) => out["since"] = s
    None => ()
  }
  match get_opt_str(lm, "blockId") {
    Some(b) => if b.length() > 0 { out["blockId"] = Json::string(b) }
    None => ()
  }
  match lm.get("charOffset") {
    Some(Number(d, ..)) => out["charOffset"] = Json::number(d)
    _ => ()
  }
  match lm.get("charEnd") {
    Some(Number(d, ..)) => out["charEnd"] = Json::number(d)
    _ => ()
  }
  match get_opt_str(lm, "object") {
    Some(o) => if o.length() > 0 { out["object"] = Json::string(o) }
    None => ()
  }
  match lm.get("waitingOn") {
    Some(w) => if !is_undef_or_null(Some(w)) { out["waitingOn"] = w }
    None => ()
  }
  Json::object(out)
}

///|
#export_name("locusToWorkingPresenceRecordJson")
pub fn locus_to_working_presence_record_json(locus_json : String) -> String {
  match unwrap_sentinel_root(locus_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(lm) => locus_map_to_wp_record(lm).stringify()
        None => "{}"
      }
    None => "{}"
  }
}

///|
fn merge_actor_maps(
  incoming : Map[String, Json]?,
  previous : Map[String, Json]?,
) -> Json? {
  match incoming {
    None =>
      match previous {
        Some(pm) => Some(Json::object(pm))
        None => None
      }
    Some(im) => {
      let out : Map[String, Json] = Map([])
      match im.get("kind") {
        Some(k) => out["kind"] = k
        None => ()
      }
      match im.get("id") {
        Some(id) => out["id"] = id
        None => ()
      }
      let nm = match get_opt_str(im, "name") {
        Some(v) => Some(v)
        None =>
          match previous {
            Some(pm) => get_opt_str(pm, "name")
            None => None
          }
      }
      match nm {
        Some(v) => if v.length() > 0 { out["name"] = Json::string(v) }
        None => ()
      }
      Some(Json::object(out))
    }
  }
}

///|
fn same_phase_object_internal(
  prev_verb : String?,
  prev_obj : String?,
  next_verb : String,
  next_obj : String?,
) -> Bool {
  if prev_obj == next_obj {
    return true
  }
  if prev_verb == Some("tool") && next_verb == "tool" {
    match (prev_obj, next_obj) {
      (Some(po), Some(no)) =>
        po.length() > 0 && starts_with_at(no, 0, po + " · ")
      _ => false
    }
  } else {
    false
  }
}

///|
#export_name("prepareAttentionStepJson")
pub fn prepare_attention_step_json(
  prev_json : String,
  input_json : String,
) -> String {
  let prev = match unwrap_sentinel_root(prev_json) {
    Some(j) => as_plain_obj(j)
    None => None
  }
  let inp = match unwrap_sentinel_root(input_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let kind = match get_opt_str(inp, "kind") {
    Some(k) => k
    None => "leave"
  }
  let prev_cont = match prev {
    Some(pm) =>
      match pm.get("container") {
        Some(j) => as_plain_obj(j)
        None => None
      }
    None => None
  }
  let inp_cont = match inp.get("container") {
    Some(j) => as_plain_obj(j)
    None => None
  }
  let prev_actor = match prev {
    Some(pm) =>
      match pm.get("actor") {
        Some(j) => as_plain_obj(j)
        None => None
      }
    None => None
  }
  let inp_actor = match inp.get("actor") {
    Some(j) => as_plain_obj(j)
    None => None
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string(kind)
  out["hasPrev"] = Json::boolean(prev is Some(_))
  out["hasInputContainer"] = Json::boolean(inp_cont is Some(_))
  out["sameInputContainer"] = Json::boolean(same_container_maps(prev_cont, inp_cont))
  if kind == "leave" {
    return Json::object(out).stringify()
  }
  let resolved_cont = match inp_cont {
    Some(c) => Some(c)
    None => prev_cont
  }
  let same_target = prev is Some(_) && same_container_maps(prev_cont, resolved_cont)
  let actor_opt = merge_actor_maps(inp_actor, prev_actor)
  let prev_block = match prev {
    Some(pm) => get_opt_str(pm, "blockId")
    None => None
  }
  let inp_block = get_opt_str(inp, "blockId")
  let resolved_block = match inp_block {
    Some(b) => Some(b)
    None =>
      if same_target {
        match prev_block {
          Some(b) => Some(b)
          None => get_opt_str(inp, "fallbackBlockId")
        }
      } else {
        get_opt_str(inp, "fallbackBlockId")
      }
  }
  let same_resolved_block = same_target && prev_block == resolved_block
  out["sameTarget"] = Json::boolean(same_target)
  out["sameBlock"] = Json::boolean(prev is Some(_) && prev_block == inp_block)
  out["sameResolvedBlock"] = Json::boolean(same_resolved_block)
  out["hasResolvedActor"] = Json::boolean(actor_opt is Some(_))
  out["hasResolvedContainer"] = Json::boolean(resolved_cont is Some(_))
  out["hasResolvedBlock"] = Json::boolean(resolved_block is Some(_))
  out["hasInputOffset"] = Json::boolean(get_opt_num(inp, "charOffset") is Some(_))
  match actor_opt {
    Some(a) => out["actor"] = a
    None => ()
  }
  match resolved_cont {
    Some(c) => out["container"] = Json::object(c)
    None => ()
  }
  match resolved_block {
    Some(b) => out["blockId"] = Json::string(b)
    None => ()
  }
  let prev_verb = match prev {
    Some(pm) => get_opt_str(pm, "verb")
    None => None
  }
  let prev_obj = match prev {
    Some(pm) => get_opt_str(pm, "object")
    None => None
  }
  let next_verb = if kind == "rest" {
    "idle"
  } else {
    match get_opt_str(inp, "verb") {
      Some(v) => v
      None => "idle"
    }
  }
  out["prevVerb"] = Json::string(
    match prev_verb {
      Some(v) => v
      None => "idle"
    },
  )
  out["prevSince"] = Json::number(
    match prev {
      Some(pm) => get_num_or(pm, "since", 0.0)
      None => 0.0
    },
  )
  out["nextVerb"] = Json::string(next_verb)
  out["sameObject"] = Json::boolean(
    prev is Some(_) &&
    same_phase_object_internal(prev_verb, prev_obj, next_verb, get_opt_str(inp, "object")),
  )
  out["softRead"] = Json::boolean(get_bool_or(inp, "softRead", false))
  out["allowCrossContainerReturn"] = Json::boolean(
    get_bool_or(inp, "allowCrossContainerReturn", false),
  )
  match get_opt_num(inp, "explicitSince") {
    Some(es) => out["explicitSince"] = Json::number(es)
    None => ()
  }
  out["at"] = Json::number(get_num_or(inp, "at", 0.0))
  Json::object(out).stringify()
}

///|
#export_name("finalizeAttentionLocusJson")
pub fn finalize_attention_locus_json(
  prev_json : String,
  input_json : String,
  prepared_json : String,
  emit_verb : String,
  since : Double,
  keep_waiting_on : Bool,
  char_span_mode : String,
) -> String {
  let prev = match unwrap_sentinel_root(prev_json) {
    Some(j) => as_plain_obj(j)
    None => None
  }
  let inp = match unwrap_sentinel_root(input_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => Map([])
      }
    None => Map([])
  }
  let prep = match parse_json_opt(prepared_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let out : Map[String, Json] = Map([])
  match prep.get("actor") {
    Some(a) => out["actor"] = a
    None => ()
  }
  match prep.get("container") {
    Some(c) => out["container"] = c
    None => ()
  }
  match get_opt_str(prep, "blockId") {
    Some(b) => if b.length() > 0 { out["blockId"] = Json::string(b) }
    None => ()
  }
  if char_span_mode == "use_input" {
    match get_opt_num(inp, "charOffset") {
      Some(off) => out["charOffset"] = Json::number(off)
      None => ()
    }
    match get_opt_num(inp, "charEnd") {
      Some(e) => out["charEnd"] = Json::number(e)
      None => ()
    }
  } else if char_span_mode == "preserve_prev" {
    match prev {
      Some(pm) => {
        match get_opt_num(pm, "charOffset") {
          Some(off) => out["charOffset"] = Json::number(off)
          None => ()
        }
        match get_opt_num(pm, "charEnd") {
          Some(e) => out["charEnd"] = Json::number(e)
          None => ()
        }
      }
      None => ()
    }
  }
  out["verb"] = Json::string(emit_verb)
  if emit_verb != "idle" {
    match get_opt_str(inp, "object") {
      Some(o) => if o.length() > 0 { out["object"] = Json::string(o) }
      None => ()
    }
    if keep_waiting_on {
      match inp.get("waitingOn") {
        Some(w) => if !is_undef_or_null(Some(w)) { out["waitingOn"] = w }
        None => ()
      }
    }
  }
  if since == since && since != (1.0 / 0.0) && since != (-1.0 / 0.0) {
    out["since"] = Json::number(since)
  }
  Json::object(out).stringify()
}

///|
#export_name("buildAttentionDiffEventsJson")
pub fn build_attention_diff_events_json(
  prev_json : String,
  next_json : String,
  next_at : Double,
  diff_kind : String,
) -> String {
  if diff_kind == "noop" {
    return "[]"
  }
  let events : Array[Json] = []
  let prev = match unwrap_sentinel_root(prev_json) {
    Some(j) => as_plain_obj(j)
    None => None
  }
  let next = match unwrap_sentinel_root(next_json) {
    Some(j) => as_plain_obj(j)
    None => None
  }
  if diff_kind == "evict_prev" || diff_kind == "evict_and_focus" {
    match prev {
      Some(pm) => {
        let rec : Map[String, Json] = Map([])
        match pm.get("actor") {
          Some(a) => rec["actor"] = a
          None => ()
        }
        rec["verb"] = Json::string("idle")
        if next_at == next_at && next_at != (1.0 / 0.0) && next_at != (-1.0 / 0.0) {
          rec["since"] = Json::number(next_at)
        }
        let ev : Map[String, Json] = Map([])
        match pm.get("container") {
          Some(c) => ev["container"] = c
          None => ()
        }
        ev["record"] = Json::object(rec)
        events.push(Json::object(ev))
      }
      None => ()
    }
  }
  if diff_kind == "evict_and_focus" || diff_kind == "focus_next" {
    match next {
      Some(nm) => {
        let ev : Map[String, Json] = Map([])
        match nm.get("container") {
          Some(c) => ev["container"] = c
          None => ()
        }
        ev["record"] = locus_map_to_wp_record(nm)
        events.push(Json::object(ev))
      }
      None => ()
    }
  }
  Json::array(events).stringify()
}
