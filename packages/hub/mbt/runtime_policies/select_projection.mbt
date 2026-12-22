///|
pub(all) struct MbtSelectParseResult {
  ok : Bool
  error : String
  projectionJson : String
}

///|
pub(all) struct MbtSelectApplyResult {
  isUndefined : Bool
  valueJson : String
}

///|
const SELECT_MAX_EXPR_LENGTH : Int = 500

///|
const SELECT_MAX_DEPTH : Int = 12

///|
const SELECT_MAX_FIELDS : Int = 32

///|
const SELECT_MAX_ARRAY_ITEMS : Int = 500

///|
const SELECT_UNDEF_SENTINEL : String = "\u{E000}xmatrix_select_undef\u{E001}"

///|
priv struct SelectParser {
  source : String
  mut index : Int
  mut error : String
}

///|
priv struct SelectStepMbt {
  key : String
  is_array : Bool
}

///|
priv struct SelectFieldMbt {
  alias_name : String
  has_alias : Bool
  steps : Array[SelectStepMbt]
  children : Array[SelectFieldMbt]?
}

///|
fn is_forbidden_select_key(token : String) -> Bool {
  token == "__proto__" || token == "constructor" || token == "prototype"
}

///|
fn is_ident_start(c : Int) -> Bool {
  is_ascii_alpha(c) || c == 0x5F || c == 0x24
}

///|
fn is_ident_cont(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F || c == 0x24 || c == 0x2D
}

///|
fn select_fail(p : SelectParser, reason : String) -> Unit {
  if p.error.length() == 0 {
    p.error = "Invalid select projection: " + reason
  }
}

///|
fn select_skip(p : SelectParser) -> Unit {
  let len = p.source.length()
  while p.index < len && is_js_ws(cu_at(p.source, p.index)) {
    p.index = p.index + 1
  }
}

///|
fn select_consume(p : SelectParser, ch : Int) -> Bool {
  select_skip(p)
  if p.index >= p.source.length() || cu_at(p.source, p.index) != ch {
    return false
  }
  p.index = p.index + 1
  true
}

///|
fn select_read_ident(p : SelectParser) -> String {
  select_skip(p)
  let start = p.index
  let len = p.source.length()
  while p.index < len && is_ident_cont(cu_at(p.source, p.index)) {
    p.index = p.index + 1
  }
  let token = slice_str(p.source, start, p.index)
  let valid = token.length() > 0 &&
    token.length() <= 128 &&
    is_ident_start(cu_at(token, 0))
  if !valid {
    select_fail(
      p,
      "expected field name near \"" + slice_str(p.source, start, start + 24) + "\"",
    )
    return ""
  }
  if is_forbidden_select_key(token) {
    select_fail(p, "forbidden field name \"" + token + "\"")
    return ""
  }
  token
}

///|
fn select_finish_step(p : SelectParser, key : String) -> SelectStepMbt {
  if !str_starts_with_at(p.source, p.index, "[]") {
    return { key, is_array: false }
  }
  p.index = p.index + 2
  { key, is_array: true }
}

///|
fn select_parse_field_list(
  p : SelectParser,
  depth : Int,
  braced : Bool,
) -> Array[SelectFieldMbt] {
  if depth > SELECT_MAX_DEPTH {
    select_fail(p, "projection nesting exceeds limit (12)")
    return []
  }
  let fields : Array[SelectFieldMbt] = []
  let seen : Map[String, Bool] = Map([])
  while true {
    if fields.length() >= SELECT_MAX_FIELDS {
      select_fail(p, "too many projected fields (maximum 32)")
      return []
    }
    let first = select_read_ident(p)
    if p.error.length() > 0 {
      return []
    }
    let mut alias_opt : String? = None
    let mut head = first
    if !str_starts_with_at(p.source, p.index, "[]") && select_consume(p, 0x3A) {
      alias_opt = Some(first)
      head = select_read_ident(p)
      if p.error.length() > 0 {
        return []
      }
    }
    let steps : Array[SelectStepMbt] = [select_finish_step(p, head)]
    let mut children : Array[SelectFieldMbt]? = None
    while true {
      if select_consume(p, 0x7B) {
        children = Some(select_parse_field_list(p, depth + 1, true))
        if p.error.length() > 0 {
          return []
        }
        break
      }
      if !select_consume(p, 0x2E) {
        break
      }
      if select_consume(p, 0x7B) {
        children = Some(select_parse_field_list(p, depth + 1, true))
        if p.error.length() > 0 {
          return []
        }
        break
      }
      let next_ident = select_read_ident(p)
      if p.error.length() > 0 {
        return []
      }
      steps.push(select_finish_step(p, next_ident))
    }
    if steps.length() > SELECT_MAX_DEPTH {
      select_fail(p, "field path is too deep")
      return []
    }
    let out_alias = match alias_opt {
      Some(a) => a
      None => steps[steps.length() - 1].key
    }
    if seen.contains(out_alias) {
      select_fail(p, "duplicate projected output key \"" + out_alias + "\"")
      return []
    }
    seen[out_alias] = true
    let has_alias = match alias_opt {
      Some(_) => true
      None => false
    }
    fields.push({ alias_name: out_alias, has_alias, steps, children })
    if select_consume(p, 0x2C) {
      continue
    }
    if braced && !select_consume(p, 0x7D) {
      select_fail(p, "expected \"}\" to close field selection")
      return []
    }
    break
  }
  fields
}

///|
fn select_field_to_json(f : SelectFieldMbt) -> Json {
  let obj : Map[String, Json] = Map([])
  obj["alias"] = Json::string(f.alias_name)
  if f.has_alias {
    obj["hasAlias"] = Json::boolean(true)
  }
  let steps_arr : Array[Json] = []
  for i = 0; i < f.steps.length(); i = i + 1 {
    let s = f.steps[i]
    let sm : Map[String, Json] = Map([])
    sm["key"] = Json::string(s.key)
    sm["array"] = Json::boolean(s.is_array)
    steps_arr.push(Json::object(sm))
  }
  obj["steps"] = Json::array(steps_arr)
  match f.children {
    Some(ch) => {
      let ch_arr : Array[Json] = []
      for i = 0; i < ch.length(); i = i + 1 {
        ch_arr.push(select_field_to_json(ch[i]))
      }
      obj["children"] = Json::array(ch_arr)
    }
    None => ()
  }
  Json::object(obj)
}

///|
fn select_projection_to_json(
  fields : Array[SelectFieldMbt],
  single_value : Bool,
  root_array : Bool,
) -> String {
  let obj : Map[String, Json] = Map([])
  let f_arr : Array[Json] = []
  for i = 0; i < fields.length(); i = i + 1 {
    f_arr.push(select_field_to_json(fields[i]))
  }
  obj["fields"] = Json::array(f_arr)
  obj["singleValue"] = Json::boolean(single_value)
  if root_array {
    obj["rootArray"] = Json::boolean(true)
  }
  compact_json_stringify(Json::object(obj))
}

///|
#export_name("parseSelectProjectionJson")
pub fn parse_select_projection_json(expression : String) -> MbtSelectParseResult {
  let source = trim_js(expression)
  if source.length() == 0 {
    return {
      ok: false,
      error: "Invalid select projection: empty expression",
      projectionJson: "",
    }
  }
  if source.length() > SELECT_MAX_EXPR_LENGTH {
    return {
      ok: false,
      error: "Invalid select projection: expression exceeds 500 characters",
      projectionJson: "",
    }
  }
  let p : SelectParser = { source, index: 0, error: "" }
  select_skip(p)
  let mut root_array = false
  if str_starts_with_at(p.source, p.index, "[]") {
    root_array = true
    p.index = p.index + 2
    select_skip(p)
    if p.index >= p.source.length() {
      return {
        ok: true,
        error: "",
        projectionJson: select_projection_to_json([], true, true),
      }
    }
    if !select_consume(p, 0x2E) &&
       (p.index >= p.source.length() || cu_at(p.source, p.index) != 0x7B) {
      return {
        ok: false,
        error: "Invalid select projection: expected \".\" or \"{\" after leading \"[]\"",
        projectionJson: "",
      }
    }
  }
  let braced = select_consume(p, 0x7B)
  let fields = select_parse_field_list(p, 0, braced)
  if p.error.length() > 0 {
    return { ok: false, error: p.error, projectionJson: "" }
  }
  select_skip(p)
  if p.index < p.source.length() {
    return {
      ok: false,
      error: "Invalid select projection: unexpected trailing text \"" +
      slice_str(p.source, p.index, p.index + 24) +
      "\"",
      projectionJson: "",
    }
  }
  let single_value = !braced && fields.length() == 1 && !fields[0].has_alias
  {
    ok: true,
    error: "",
    projectionJson: select_projection_to_json(fields, single_value, root_array),
  }
}

///|
fn decode_select_field(j : Json) -> SelectFieldMbt? {
  match j {
    Object(m) => {
      let alias_name = match m.get("alias") {
        Some(String(s)) => s
        _ => return None
      }
      let has_alias = match m.get("hasAlias") {
        Some(True) => true
        _ => false
      }
      let steps : Array[SelectStepMbt] = []
      match m.get("steps") {
        Some(Array(arr)) =>
          for i = 0; i < arr.length(); i = i + 1 {
            match arr[i] {
              Object(sm) => {
                let k = match sm.get("key") {
                  Some(String(ks)) => ks
                  _ => return None
                }
                let arr_flag = match sm.get("array") {
                  Some(True) => true
                  _ => false
                }
                steps.push({ key: k, is_array: arr_flag })
              }
              _ => return None
            }
          }
        _ => return None
      }
      let children : Array[SelectFieldMbt]? = match m.get("children") {
        Some(Array(carr)) => {
          let out : Array[SelectFieldMbt] = []
          for i = 0; i < carr.length(); i = i + 1 {
            match decode_select_field(carr[i]) {
              Some(cf) => out.push(cf)
              None => return None
            }
          }
          Some(out)
        }
        _ => None
      }
      Some({ alias_name, has_alias, steps, children })
    }
    _ => None
  }
}

///|
fn is_sentinel_undef(j : Json) -> Bool {
  match j {
    String(s) => s == SELECT_UNDEF_SENTINEL
    _ => false
  }
}

///|
fn eval_select_steps(
  current : Json?,
  steps : Array[SelectStepMbt],
  step_index : Int,
  children : Array[SelectFieldMbt]?,
) -> Json? {
  let cur = match current {
    None => return None
    Some(Null) => return Some(Json::null())
    Some(v) =>
      if is_sentinel_undef(v) {
        return None
      } else {
        v
      }
  }
  if step_index >= steps.length() {
    match children {
      None => return Some(cur)
      Some(ch) =>
        match cur {
          Array(arr) => {
            let lim = if arr.length() < SELECT_MAX_ARRAY_ITEMS {
              arr.length()
            } else {
              SELECT_MAX_ARRAY_ITEMS
            }
            let out : Array[Json] = []
            for i = 0; i < lim; i = i + 1 {
              match project_select_object(Some(arr[i]), ch) {
                Some(v) => out.push(v)
                None => out.push(Json::string(SELECT_UNDEF_SENTINEL))
              }
            }
            return Some(Json::array(out))
          }
          _ => return project_select_object(Some(cur), ch)
        }
    }
  }
  match cur {
    Array(arr) => {
      let lim = if arr.length() < SELECT_MAX_ARRAY_ITEMS {
        arr.length()
      } else {
        SELECT_MAX_ARRAY_ITEMS
      }
      let out : Array[Json] = []
      for i = 0; i < lim; i = i + 1 {
        match eval_select_steps(Some(arr[i]), steps, step_index, children) {
          Some(v) => out.push(v)
          None => out.push(Json::string(SELECT_UNDEF_SENTINEL))
        }
      }
      Some(Json::array(out))
    }
    Object(m) => {
      let step = steps[step_index]
      let next = m.get(step.key)
      if !step.is_array {
        return eval_select_steps(next, steps, step_index + 1, children)
      }
      match next {
        None => None
        Some(Null) => Some(Json::null())
        Some(Array(narr)) => {
          let lim = if narr.length() < SELECT_MAX_ARRAY_ITEMS {
            narr.length()
          } else {
            SELECT_MAX_ARRAY_ITEMS
          }
          let out : Array[Json] = []
          for i = 0; i < lim; i = i + 1 {
            match eval_select_steps(Some(narr[i]), steps, step_index + 1, children) {
              Some(v) => out.push(v)
              None => out.push(Json::string(SELECT_UNDEF_SENTINEL))
            }
          }
          Some(Json::array(out))
        }
        Some(v) => if is_sentinel_undef(v) { None } else { Some(Json::array([])) }
      }
    }
    _ => None
  }
}

///|
fn project_select_object(
  value : Json?,
  fields : Array[SelectFieldMbt],
) -> Json? {
  let cur = match value {
    None => return None
    Some(Null) => return Some(Json::null())
    Some(v) =>
      if is_sentinel_undef(v) {
        return None
      } else {
        v
      }
  }
  match cur {
    Array(arr) => {
      let lim = if arr.length() < SELECT_MAX_ARRAY_ITEMS {
        arr.length()
      } else {
        SELECT_MAX_ARRAY_ITEMS
      }
      let out : Array[Json] = []
      for i = 0; i < lim; i = i + 1 {
        match project_select_object(Some(arr[i]), fields) {
          Some(v) => out.push(v)
          None => out.push(Json::string(SELECT_UNDEF_SENTINEL))
        }
      }
      Some(Json::array(out))
    }
    Object(_) => {
      let out : Map[String, Json] = Map([])
      for i = 0; i < fields.length(); i = i + 1 {
        let f = fields[i]
        match eval_select_steps(Some(cur), f.steps, 0, f.children) {
          Some(v) => out[f.alias_name] = v
          None => ()
        }
      }
      Some(Json::object(out))
    }
    _ => None
  }
}

///|
#export_name("applySelectProjectionJson")
pub fn apply_select_projection_json(
  valueJson : String,
  projectionJson : String,
) -> MbtSelectApplyResult {
  let val = match parse_json_opt(valueJson) {
    Some(v) => v
    None => return { isUndefined: true, valueJson: "" }
  }
  let proj_obj = match parse_json_opt(projectionJson) {
    Some(Object(m)) => m
    _ => return { isUndefined: true, valueJson: "" }
  }
  let fields : Array[SelectFieldMbt] = []
  match proj_obj.get("fields") {
    Some(Array(farr)) =>
      for i = 0; i < farr.length(); i = i + 1 {
        match decode_select_field(farr[i]) {
          Some(f) => fields.push(f)
          None => return { isUndefined: true, valueJson: "" }
        }
      }
    _ => return { isUndefined: true, valueJson: "" }
  }
  let single_value = match proj_obj.get("singleValue") {
    Some(True) => true
    _ => false
  }
  let root_array = match proj_obj.get("rootArray") {
    Some(True) => true
    _ => false
  }
  let result : Json? = if root_array {
    match val {
      Null => Some(Json::null())
      Array(arr) => {
        let lim = if arr.length() < SELECT_MAX_ARRAY_ITEMS {
          arr.length()
        } else {
          SELECT_MAX_ARRAY_ITEMS
        }
        if fields.length() == 0 {
          let sliced : Array[Json] = []
          for i = 0; i < lim; i = i + 1 {
            sliced.push(arr[i])
          }
          Some(Json::array(sliced))
        } else {
          let out : Array[Json] = []
          for i = 0; i < lim; i = i + 1 {
            let item_res = if single_value {
              eval_select_steps(Some(arr[i]), fields[0].steps, 0, fields[0].children)
            } else {
              project_select_object(Some(arr[i]), fields)
            }
            match item_res {
              Some(v) => out.push(v)
              None => out.push(Json::string(SELECT_UNDEF_SENTINEL))
            }
          }
          Some(Json::array(out))
        }
      }
      _ => Some(Json::array([]))
    }
  } else if single_value && fields.length() > 0 {
    eval_select_steps(Some(val), fields[0].steps, 0, fields[0].children)
  } else {
    project_select_object(Some(val), fields)
  }
  match result {
    None => { isUndefined: true, valueJson: "" }
    Some(r) => { isUndefined: false, valueJson: compact_json_stringify(r) }
  }
}
