///|
/// Channel Block Session: Recovery-op anchor, serialized XML node, and persisted state
/// parsing, validation, resolution, and serialization.

///|
priv struct DeletedIdTuple {
  client : Int64
  clock : Int64
  len : Int64
}

///|
priv struct MarkIdTuple {
  client : Int64
  clock : Int64
}

///|
priv struct FormatChangeTuple {
  client : Int64
  clock : Int64
  len : Int64
  key : String
  after_val : Json
  has_before : Bool
  before_val : Json
  before_mark_id : MarkIdTuple?
}

///|
priv struct ElementAttrChangeTuple {
  client : Int64
  clock : Int64
  key : String
  after_present : Bool
  after_val : Json
  has_before : Bool
  before_present : Bool
  before_val : Json
  before_mark_id : MarkIdTuple?
}

///|
priv struct DeletedTextSliceTuple {
  client : Int64
  clock : Int64
  len : Int64
  str : String
  attrs : Map[String, Json]?
}

///|
priv struct SerializedTextRun {
  str : String
  attrs : Map[String, Json]?
  has_id : Bool
  client : Int64
  clock : Int64
  attr_mark_ids : Map[String, MarkIdTuple]?
  has_tombstone_len : Bool
  tombstone_len : Int64
  has_origins : Bool
  origin : MarkIdTuple?
  right_origin : MarkIdTuple?
  format_op : (String, Json)?
}

///|
priv struct SerializedAttrEntry {
  client : Int64
  clock : Int64
  deleted : Bool
  value : Json
  origin : MarkIdTuple?
  right_origin : MarkIdTuple?
}

///|
priv enum SerializedXmlNode {
  Del(
    id~ : MarkIdTuple,
    has_origin~ : Bool,
    origin~ : MarkIdTuple?,
    has_right_origin~ : Bool,
    right_origin~ : MarkIdTuple?
  )
  Text(
    id~ : MarkIdTuple?,
    has_origin~ : Bool,
    origin~ : MarkIdTuple?,
    has_right_origin~ : Bool,
    right_origin~ : MarkIdTuple?,
    runs~ : Array[SerializedTextRun]
  )
  El(
    id~ : MarkIdTuple?,
    has_origin~ : Bool,
    origin~ : MarkIdTuple?,
    has_right_origin~ : Bool,
    right_origin~ : MarkIdTuple?,
    name~ : String,
    attrs~ : Map[String, Json]?,
    attr_mark_ids~ : Map[String, MarkIdTuple]?,
    attr_history~ : Map[String, Array[SerializedAttrEntry]]?,
    children~ : Array[SerializedXmlNode]
  )
}

///|
priv struct DeletedChildTuple {
  item_client : Int64
  item_clock : Int64
  max_local_client : Int64
  max_local_clock : Int64
  node : SerializedXmlNode
}

///|
fn parse_single_id_tuple(raw : Json) -> DeletedIdTuple? {
  match raw {
    Array(arr) =>
      if arr.length() == 3 {
        match (j_i64(arr[0]), j_i64(arr[1]), j_i64(arr[2])) {
          (Some(c), Some(k), Some(l)) =>
            if l > 0L {
              Some({ client: c, clock: k, len: l })
            } else {
              None
            }
          _ => None
        }
      } else {
        None
      }
    _ => None
  }
}

///|
fn deleted_id_tuple_to_json(t : DeletedIdTuple) -> Json {
  Json::array([j_i64_val(t.client), j_i64_val(t.clock), j_i64_val(t.len)])
}

///|
fn parse_deleted_id_tuples_opt(raw : Json?) -> Array[DeletedIdTuple]? {
  match raw {
    Some(Array(items)) => {
      let out : Array[DeletedIdTuple] = []
      for item in items {
        match parse_single_id_tuple(item) {
          Some(t) => out.push(t)
          None => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
fn parse_mark_id_tuple(raw : Json) -> MarkIdTuple? {
  match raw {
    Array(arr) =>
      if arr.length() == 2 {
        match (j_i64(arr[0]), j_i64(arr[1])) {
          (Some(c), Some(k)) => Some({ client: c, clock: k })
          _ => None
        }
      } else {
        None
      }
    _ => None
  }
}

///|
fn mark_id_tuple_to_json(m : MarkIdTuple) -> Json {
  Json::array([j_i64_val(m.client), j_i64_val(m.clock)])
}

///|
fn mark_id_opt_to_json(m : MarkIdTuple?) -> Json {
  match m {
    Some(v) => mark_id_tuple_to_json(v)
    None => Json::null()
  }
}

///|
fn parse_format_change_tuple(raw : Json) -> FormatChangeTuple? {
  match raw {
    Array(e) => {
      let n = e.length()
      if n != 5 && n != 7 {
        return None
      }
      match (j_i64(e[0]), j_i64(e[1]), j_i64(e[2]), j_str(e[3])) {
        (Some(client), Some(clock), Some(len), Some(key)) =>
          if len <= 0L || key.length() == 0 {
            None
          } else if n == 7 {
            Some({
              client,
              clock,
              len,
              key,
              after_val: e[4],
              has_before: true,
              before_val: e[5],
              before_mark_id: parse_mark_id_tuple(e[6]),
            })
          } else {
            Some({
              client,
              clock,
              len,
              key,
              after_val: e[4],
              has_before: false,
              before_val: Json::null(),
              before_mark_id: None,
            })
          }
        _ => None
      }
    }
    _ => None
  }
}

///|
fn format_change_tuple_to_json(fc : FormatChangeTuple) -> Json {
  if fc.has_before {
    Json::array([
      j_i64_val(fc.client),
      j_i64_val(fc.clock),
      j_i64_val(fc.len),
      Json::string(fc.key),
      fc.after_val,
      fc.before_val,
      mark_id_opt_to_json(fc.before_mark_id),
    ])
  } else {
    Json::array([
      j_i64_val(fc.client),
      j_i64_val(fc.clock),
      j_i64_val(fc.len),
      Json::string(fc.key),
      fc.after_val,
    ])
  }
}

///|
fn parse_format_change_tuples_opt(raw : Json?) -> Array[FormatChangeTuple]? {
  match raw {
    Some(Array(items)) => {
      let out : Array[FormatChangeTuple] = []
      for item in items {
        match parse_format_change_tuple(item) {
          Some(t) => out.push(t)
          None => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
fn parse_element_attr_change_tuple(raw : Json) -> ElementAttrChangeTuple? {
  match raw {
    Array(e) => {
      let n = e.length()
      if n != 5 && n != 8 {
        return None
      }
      match (j_i64(e[0]), j_i64(e[1]), j_str(e[2]), j_bool(e[3])) {
        (Some(client), Some(clock), Some(key), Some(present)) =>
          if key.length() == 0 {
            None
          } else if n == 8 {
            match j_bool(e[5]) {
              Some(before_present) =>
                Some({
                  client,
                  clock,
                  key,
                  after_present: present,
                  after_val: e[4],
                  has_before: true,
                  before_present,
                  before_val: e[6],
                  before_mark_id: parse_mark_id_tuple(e[7]),
                })
              None => None
            }
          } else {
            Some({
              client,
              clock,
              key,
              after_present: present,
              after_val: e[4],
              has_before: false,
              before_present: false,
              before_val: Json::null(),
              before_mark_id: None,
            })
          }
        _ => None
      }
    }
    _ => None
  }
}

///|
fn element_attr_change_tuple_to_json(ac : ElementAttrChangeTuple) -> Json {
  if ac.has_before {
    Json::array([
      j_i64_val(ac.client),
      j_i64_val(ac.clock),
      Json::string(ac.key),
      Json::boolean(ac.after_present),
      ac.after_val,
      Json::boolean(ac.before_present),
      ac.before_val,
      mark_id_opt_to_json(ac.before_mark_id),
    ])
  } else {
    Json::array([
      j_i64_val(ac.client),
      j_i64_val(ac.clock),
      Json::string(ac.key),
      Json::boolean(ac.after_present),
      ac.after_val,
    ])
  }
}

///|
fn parse_element_attr_change_tuples_opt(
  raw : Json?,
) -> Array[ElementAttrChangeTuple]? {
  match raw {
    Some(Array(items)) => {
      let out : Array[ElementAttrChangeTuple] = []
      for item in items {
        match parse_element_attr_change_tuple(item) {
          Some(t) => out.push(t)
          None => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
fn parse_deleted_text_slice_tuple(raw : Json) -> DeletedTextSliceTuple? {
  match raw {
    Array(e) => {
      if e.length() != 5 {
        return None
      }
      match (j_i64(e[0]), j_i64(e[1]), j_i64(e[2]), j_str(e[3])) {
        (Some(client), Some(clock), Some(len), Some(str)) =>
          if len <= 0L || str.length() == 0 {
            None
          } else {
            let attrs = match e[4] {
              Object(m) => Some(m)
              _ => None
            }
            Some({ client, clock, len, str, attrs })
          }
        _ => None
      }
    }
    _ => None
  }
}

///|
fn deleted_text_slice_tuple_to_json(sl : DeletedTextSliceTuple) -> Json {
  Json::array([
    j_i64_val(sl.client),
    j_i64_val(sl.clock),
    j_i64_val(sl.len),
    Json::string(sl.str),
    match sl.attrs {
      Some(m) => Json::object(m)
      None => Json::null()
    },
  ])
}

///|
fn parse_deleted_text_slice_tuples_opt(
  raw : Json?,
) -> Array[DeletedTextSliceTuple]? {
  match raw {
    Some(Array(items)) => {
      let out : Array[DeletedTextSliceTuple] = []
      for item in items {
        match parse_deleted_text_slice_tuple(item) {
          Some(t) => out.push(t)
          None => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
fn parse_attr_mark_id_map(raw : Json?) -> Map[String, MarkIdTuple]? {
  match raw {
    Some(Object(m)) => {
      let out : Map[String, MarkIdTuple] = Map([])
      for k, v in m {
        match parse_mark_id_tuple(v) {
          Some(t) => out[k] = t
          None => ()
        }
      }
      if out.length() > 0 { Some(out) } else { None }
    }
    _ => None
  }
}

///|
fn attr_mark_id_map_to_json(m : Map[String, MarkIdTuple]) -> Json {
  let out : Map[String, Json] = Map([])
  for k, v in m {
    out[k] = mark_id_tuple_to_json(v)
  }
  Json::object(out)
}

///|
fn parse_attr_history_map(
  raw : Json?,
) -> Map[String, Array[SerializedAttrEntry]]? {
  match raw {
    Some(Object(m)) => {
      let out : Map[String, Array[SerializedAttrEntry]] = Map([])
      for k, v in m {
        match v {
          Array(raw_chain) => {
            let chain : Array[SerializedAttrEntry] = []
            for e in raw_chain {
              match e {
                Array(arr) =>
                  if arr.length() == 6 {
                    match (j_i64(arr[0]), j_i64(arr[1]), j_bool(arr[2])) {
                      (Some(client), Some(clock), Some(deleted)) =>
                        chain.push({
                          client,
                          clock,
                          deleted,
                          value: arr[3],
                          origin: parse_mark_id_tuple(arr[4]),
                          right_origin: parse_mark_id_tuple(arr[5]),
                        })
                      _ => ()
                    }
                  }
                _ => ()
              }
            }
            if chain.length() > 0 {
              out[k] = chain
            }
          }
          _ => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
fn attr_history_map_to_json(
  m : Map[String, Array[SerializedAttrEntry]],
) -> Json {
  let out : Map[String, Json] = Map([])
  for k, chain in m {
    let arr : Array[Json] = []
    for e in chain {
      arr.push(
        Json::array([
          j_i64_val(e.client),
          j_i64_val(e.clock),
          Json::boolean(e.deleted),
          e.value,
          mark_id_opt_to_json(e.origin),
          mark_id_opt_to_json(e.right_origin),
        ]),
      )
    }
    out[k] = Json::array(arr)
  }
  Json::object(out)
}

///|
fn parse_serialized_text_run(raw : Json) -> SerializedTextRun? {
  match raw {
    Array(r) => {
      let n = r.length()
      if n != 2 && n != 5 && n != 6 && n != 8 && n != 9 {
        return None
      }
      let str = match j_str(r[0]) {
        Some(s) => s
        None => return None
      }
      let attrs = match r[1] {
        Object(m) => Some(m)
        _ => None
      }
      if n >= 5 {
        match (j_i64(r[2]), j_i64(r[3])) {
          (Some(client), Some(clock)) => {
            let mark_ids = parse_attr_mark_id_map(Some(r[4]))
            let mut has_tomb = false
            let mut tomb_len = 0L
            if n >= 6 {
              match j_i64(r[5]) {
                Some(tl) =>
                  if tl > 0L {
                    has_tomb = true
                    tomb_len = tl
                  }
                None => ()
              }
            }
            if n == 9 {
              let fmt_op : (String, Json)? = match r[8] {
                Array(fa) =>
                  if fa.length() == 2 {
                    match j_str(fa[0]) {
                      Some(fk) =>
                        if fk.length() > 0 { Some((fk, fa[1])) } else { None }
                      None => None
                    }
                  } else {
                    None
                  }
                _ => None
              }
              return Some({
                str,
                attrs,
                has_id: true,
                client,
                clock,
                attr_mark_ids: mark_ids,
                has_tombstone_len: has_tomb,
                tombstone_len: tomb_len,
                has_origins: true,
                origin: parse_mark_id_tuple(r[6]),
                right_origin: parse_mark_id_tuple(r[7]),
                format_op: fmt_op,
              })
            }
            if n >= 8 {
              return Some({
                str,
                attrs,
                has_id: true,
                client,
                clock,
                attr_mark_ids: mark_ids,
                has_tombstone_len: has_tomb,
                tombstone_len: tomb_len,
                has_origins: true,
                origin: parse_mark_id_tuple(r[6]),
                right_origin: parse_mark_id_tuple(r[7]),
                format_op: None,
              })
            }
            return Some({
              str,
              attrs,
              has_id: true,
              client,
              clock,
              attr_mark_ids: mark_ids,
              has_tombstone_len: has_tomb,
              tombstone_len: tomb_len,
              has_origins: false,
              origin: None,
              right_origin: None,
              format_op: None,
            })
          }
          _ => ()
        }
      }
      Some({
        str,
        attrs,
        has_id: false,
        client: 0L,
        clock: 0L,
        attr_mark_ids: None,
        has_tombstone_len: false,
        tombstone_len: 0L,
        has_origins: false,
        origin: None,
        right_origin: None,
        format_op: None,
      })
    }
    _ => None
  }
}

///|
fn serialized_text_run_to_json(r : SerializedTextRun) -> Json {
  let attrs_j = match r.attrs {
    Some(m) => Json::object(m)
    None => Json::null()
  }
  if !r.has_id {
    return Json::array([Json::string(r.str), attrs_j])
  }
  let marks_j = match r.attr_mark_ids {
    Some(m) => attr_mark_id_map_to_json(m)
    None => Json::null()
  }
  let tomb_j = if r.has_tombstone_len {
    j_i64_val(r.tombstone_len)
  } else {
    Json::null()
  }
  match r.format_op {
    Some((fk, fv)) =>
      Json::array([
        Json::string(r.str),
        attrs_j,
        j_i64_val(r.client),
        j_i64_val(r.clock),
        marks_j,
        tomb_j,
        mark_id_opt_to_json(r.origin),
        mark_id_opt_to_json(r.right_origin),
        Json::array([Json::string(fk), fv]),
      ])
    None =>
      if r.has_origins {
        Json::array([
          Json::string(r.str),
          attrs_j,
          j_i64_val(r.client),
          j_i64_val(r.clock),
          marks_j,
          tomb_j,
          mark_id_opt_to_json(r.origin),
          mark_id_opt_to_json(r.right_origin),
        ])
      } else if r.has_tombstone_len {
        Json::array([
          Json::string(r.str),
          attrs_j,
          j_i64_val(r.client),
          j_i64_val(r.clock),
          marks_j,
          tomb_j,
        ])
      } else {
        Json::array([
          Json::string(r.str),
          attrs_j,
          j_i64_val(r.client),
          j_i64_val(r.clock),
          marks_j,
        ])
      }
  }
}

///|
fn parse_serialized_xml_node(raw : Json, depth : Int) -> SerializedXmlNode? {
  if depth > 32 {
    return None
  }
  let obj = match j_obj(raw) {
    Some(m) => m
    None => return None
  }
  let tag = match j_get_str(obj, "t") {
    Some(s) => s
    None => return None
  }
  let node_id = match obj.get("id") {
    Some(v) => parse_mark_id_tuple(v)
    None => None
  }
  let has_origin = j_has_key(obj, "origin")
  let origin = match obj.get("origin") {
    Some(v) => parse_mark_id_tuple(v)
    None => None
  }
  let has_right_origin = j_has_key(obj, "rightOrigin")
  let right_origin = match obj.get("rightOrigin") {
    Some(v) => parse_mark_id_tuple(v)
    None => None
  }
  if tag == "del" {
    return match node_id {
      Some(id) =>
        Some(
          SerializedXmlNode::Del(
            id~,
            has_origin~,
            origin~,
            has_right_origin~,
            right_origin~,
          ),
        )
      None => None
    }
  }
  if tag == "text" {
    let raw_runs = match j_get_arr(obj, "runs") {
      Some(a) => a
      None => return None
    }
    let runs : Array[SerializedTextRun] = []
    for r in raw_runs {
      match parse_serialized_text_run(r) {
        Some(parsed) => runs.push(parsed)
        None => return None
      }
    }
    return Some(
      SerializedXmlNode::Text(
        id=node_id,
        has_origin~,
        origin~,
        has_right_origin~,
        right_origin~,
        runs~,
      ),
    )
  }
  if tag == "el" {
    let name = match j_get_str(obj, "name") {
      Some(s) => if s.length() > 0 { s } else { return None }
      None => return None
    }
    let raw_children = match j_get_arr(obj, "children") {
      Some(a) => a
      None => return None
    }
    let attrs = match obj.get("attrs") {
      Some(Object(m)) => Some(m)
      _ => None
    }
    let attr_mark_ids = parse_attr_mark_id_map(obj.get("attrMarkIds"))
    let attr_history = parse_attr_history_map(obj.get("attrHistory"))
    let children : Array[SerializedXmlNode] = []
    for c in raw_children {
      match parse_serialized_xml_node(c, depth + 1) {
        Some(parsed) => children.push(parsed)
        None => return None
      }
    }
    return Some(
      SerializedXmlNode::El(
        id=node_id,
        has_origin~,
        origin~,
        has_right_origin~,
        right_origin~,
        name~,
        attrs~,
        attr_mark_ids~,
        attr_history~,
        children~,
      ),
    )
  }
  None
}

///|
fn serialized_xml_node_to_json(node : SerializedXmlNode) -> Json {
  let out : Map[String, Json] = Map([])
  match node {
    SerializedXmlNode::Del(
      id~,
      has_origin~,
      origin~,
      has_right_origin~,
      right_origin~
    ) => {
      out["t"] = Json::string("del")
      out["id"] = mark_id_tuple_to_json(id)
      if has_origin {
        out["origin"] = mark_id_opt_to_json(origin)
      }
      if has_right_origin {
        out["rightOrigin"] = mark_id_opt_to_json(right_origin)
      }
    }
    SerializedXmlNode::Text(
      id~,
      has_origin~,
      origin~,
      has_right_origin~,
      right_origin~,
      runs~
    ) => {
      out["t"] = Json::string("text")
      match id {
        Some(v) => out["id"] = mark_id_tuple_to_json(v)
        None => ()
      }
      if has_origin {
        out["origin"] = mark_id_opt_to_json(origin)
      }
      if has_right_origin {
        out["rightOrigin"] = mark_id_opt_to_json(right_origin)
      }
      let runs_j : Array[Json] = []
      for r in runs {
        runs_j.push(serialized_text_run_to_json(r))
      }
      out["runs"] = Json::array(runs_j)
    }
    SerializedXmlNode::El(
      id~,
      has_origin~,
      origin~,
      has_right_origin~,
      right_origin~,
      name~,
      attrs~,
      attr_mark_ids~,
      attr_history~,
      children~
    ) => {
      out["t"] = Json::string("el")
      match id {
        Some(v) => out["id"] = mark_id_tuple_to_json(v)
        None => ()
      }
      if has_origin {
        out["origin"] = mark_id_opt_to_json(origin)
      }
      if has_right_origin {
        out["rightOrigin"] = mark_id_opt_to_json(right_origin)
      }
      out["name"] = Json::string(name)
      out["attrs"] = match attrs {
        Some(m) => Json::object(m)
        None => Json::null()
      }
      match attr_mark_ids {
        Some(m) => out["attrMarkIds"] = attr_mark_id_map_to_json(m)
        None => ()
      }
      match attr_history {
        Some(m) => out["attrHistory"] = attr_history_map_to_json(m)
        None => ()
      }
      let ch_j : Array[Json] = []
      for c in children {
        ch_j.push(serialized_xml_node_to_json(c))
      }
      out["children"] = Json::array(ch_j)
    }
  }
  Json::object(out)
}

///|
fn parse_deleted_child_tuple(raw : Json) -> DeletedChildTuple? {
  match raw {
    Array(e) => {
      if e.length() != 5 {
        return None
      }
      match (j_i64(e[0]), j_i64(e[1]), j_i64(e[2]), j_i64(e[3])) {
        (Some(ic), Some(ik), Some(lc), Some(lk)) =>
          match parse_serialized_xml_node(e[4], 0) {
            Some(node) =>
              Some({
                item_client: ic,
                item_clock: ik,
                max_local_client: lc,
                max_local_clock: lk,
                node,
              })
            None => None
          }
        _ => None
      }
    }
    _ => None
  }
}

///|
fn deleted_child_tuple_to_json(dc : DeletedChildTuple) -> Json {
  Json::array([
    j_i64_val(dc.item_client),
    j_i64_val(dc.item_clock),
    j_i64_val(dc.max_local_client),
    j_i64_val(dc.max_local_clock),
    serialized_xml_node_to_json(dc.node),
  ])
}

///|
fn parse_deleted_child_tuples_opt(raw : Json?) -> Array[DeletedChildTuple]? {
  match raw {
    Some(Array(items)) => {
      let out : Array[DeletedChildTuple] = []
      for item in items {
        match parse_deleted_child_tuple(item) {
          Some(t) => out.push(t)
          None => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
fn parse_byte_array_opt(raw : Json?) -> Array[Int]? {
  match raw {
    Some(Array(items)) => {
      let out : Array[Int] = []
      for item in items {
        match j_int(item) {
          Some(b) => out.push(b)
          None => return None
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
/// Build canonical candidate JSON object from validated anchor metadata fields.
fn build_candidate_json(
  id_key : String,
  client : Int64,
  clock : Int64,
  direct_op_id : String?,
  start_bytes : Array[Int]?,
  end_bytes : Array[Int]?,
  text : String,
  deleted_ids : Array[DeletedIdTuple]?,
  created_range : DeletedIdTuple?,
  format_changes : Array[FormatChangeTuple]?,
  attr_changes : Array[ElementAttrChangeTuple]?,
  deleted_text_slices : Array[DeletedTextSliceTuple]?,
  deleted_children : Array[DeletedChildTuple]?,
) -> Json {
  let obj : Map[String, Json] = Map([])
  obj["idKey"] = Json::string(id_key)
  obj["client"] = j_i64_val(client)
  obj["clock"] = j_i64_val(clock)
  obj["directOpId"] = match direct_op_id {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  obj["startBytes"] = match start_bytes {
    Some(bs) => j_int_array(bs)
    None => Json::null()
  }
  obj["endBytes"] = match end_bytes {
    Some(bs) => j_int_array(bs)
    None => Json::null()
  }
  obj["text"] = Json::string(text)
  match deleted_ids {
    Some(arr) => {
      let ja : Array[Json] = []
      for d in arr {
        ja.push(deleted_id_tuple_to_json(d))
      }
      obj["deletedIds"] = Json::array(ja)
    }
    None => ()
  }
  match created_range {
    Some(cr) => obj["createdRange"] = deleted_id_tuple_to_json(cr)
    None => ()
  }
  match format_changes {
    Some(arr) => {
      let ja : Array[Json] = []
      for f in arr {
        ja.push(format_change_tuple_to_json(f))
      }
      obj["formatChanges"] = Json::array(ja)
    }
    None => ()
  }
  match attr_changes {
    Some(arr) => {
      let ja : Array[Json] = []
      for a in arr {
        ja.push(element_attr_change_tuple_to_json(a))
      }
      obj["attrChanges"] = Json::array(ja)
    }
    None => ()
  }
  match deleted_text_slices {
    Some(arr) => {
      let ja : Array[Json] = []
      for s in arr {
        ja.push(deleted_text_slice_tuple_to_json(s))
      }
      obj["deletedTextSlices"] = Json::array(ja)
    }
    None => ()
  }
  match deleted_children {
    Some(arr) => {
      let ja : Array[Json] = []
      for dc in arr {
        ja.push(deleted_child_tuple_to_json(dc))
      }
      obj["deletedChildren"] = Json::array(ja)
    }
    None => ()
  }
  Json::object(obj)
}

///|
/// Parse & validate decoded Yjs update structs for recovery-op anchor candidates.
/// Input JSON: `{ recoveryOpsMapName: string, structs: [{ client, clock, parentIsRecoveryMap, parentSub, values: [...] }] }`
/// Output JSON: array of validated candidate objects (with `startBytes`/`endBytes` as `number[] | null`).
#export_name("decodeRecoveryAnchorCandidatesJson")
pub fn decode_recovery_anchor_candidates_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let structs = match j_get_arr(root, "structs") {
    Some(a) => a
    None => return "[]"
  }
  let out : Array[Json] = []
  for raw_s in structs {
    let s = match j_obj(raw_s) {
      Some(m) => m
      None => continue
    }
    let client = match j_get_i64(s, "client") {
      Some(v) => v
      None => continue
    }
    let clock = match j_get_i64(s, "clock") {
      Some(v) => v
      None => continue
    }
    let values = match j_get_arr(s, "values") {
      Some(a) => a
      None => continue
    }
    let is_rec_map = j_get_bool(s, "parentIsRecoveryMap").unwrap_or(false)
    let direct_op_id = if is_rec_map { j_get_str(s, "parentSub") } else { None }
    let id_key = mark_key_i64(client, clock)
    for raw_v in values {
      let rec = match j_obj(raw_v) {
        Some(m) => m
        None => continue
      }
      if j_get_bool(rec, "revoked").unwrap_or(false) {
        continue
      }
      let start_bytes = parse_byte_array_opt(rec.get("startRel"))
      let end_bytes = parse_byte_array_opt(rec.get("endRel"))
      let deleted_ids = parse_deleted_id_tuples_opt(rec.get("deletedIds"))
      let created_range = match rec.get("createdRange") {
        Some(v) => parse_single_id_tuple(v)
        None => None
      }
      let format_changes = parse_format_change_tuples_opt(
        rec.get("formatChanges"),
      )
      let attr_changes = parse_element_attr_change_tuples_opt(
        rec.get("attrChanges"),
      )
      let deleted_text_slices = parse_deleted_text_slice_tuples_opt(
        rec.get("deletedTextSlices"),
      )
      let deleted_children = parse_deleted_child_tuples_opt(
        rec.get("deletedChildren"),
      )
      let text = j_get_str(rec, "text").unwrap_or("")
      let has_text_anchor = text.length() > 0 &&
        start_bytes is Some(_) &&
        end_bytes is Some(_)
      let has_fmt = match format_changes {
        Some(a) => a.length() > 0
        None => false
      }
      let has_attr = match attr_changes {
        Some(a) => a.length() > 0
        None => false
      }
      let has_del = match deleted_ids {
        Some(a) => a.length() > 0
        None => false
      }
      let has_delta_identity = has_fmt || has_attr || has_del
      if !has_text_anchor && created_range is None && !has_delta_identity {
        continue
      }
      out.push(
        build_candidate_json(
          id_key,
          client,
          clock,
          direct_op_id,
          if has_text_anchor { start_bytes } else { None },
          if has_text_anchor { end_bytes } else { None },
          text,
          deleted_ids,
          created_range,
          format_changes,
          attr_changes,
          deleted_text_slices,
          deleted_children,
        ),
      )
    }
  }
  Json::array(out).stringify()
}

///|
/// Hydrate and sanitize persisted recovery metadata (`pendingFlushRecoveryOps`,
/// `revokedRecoveryOpIds`, `pendingRevokedAnchorCandidates`, `pendingOutOfOrderUpdates`).
#export_name("hydratePersistedRecoveryStateJson")
pub fn hydrate_persisted_recovery_state_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"pendingFlushRecoveryOps\":null,\"revokedRecoveryOpIds\":[],\"pendingRevokedAnchorCandidates\":[],\"pendingOutOfOrderUpdates\":[]}"
  }
  // 1. pendingFlushRecoveryOps
  let pending_flush_j : Json = match j_get_obj(root, "pendingFlushRecoveryOps") {
    Some(po) =>
      match (j_get_str(po, "body"), j_get_arr(po, "opIds")) {
        (Some(body), Some(raw_ids)) => {
          let seen : Map[String, Bool] = Map([])
          let clean_ids : Array[String] = []
          for item in raw_ids {
            match j_str(item) {
              Some(s) =>
                if js_trim(s).length() > 0 && !seen.contains(s) {
                  seen[s] = true
                  clean_ids.push(s)
                }
              None => ()
            }
          }
          if clean_ids.length() > 0 {
            let m : Map[String, Json] = Map([])
            m["body"] = Json::string(body)
            m["opIds"] = j_str_array(clean_ids)
            Json::object(m)
          } else {
            Json::null()
          }
        }
        _ => Json::null()
      }
    None => Json::null()
  }
  // 2. revokedRecoveryOpIds
  let revoked_seen : Map[String, Bool] = Map([])
  let revoked_ids : Array[String] = []
  match j_get_arr(root, "revokedRecoveryOpIds") {
    Some(arr) =>
      for item in arr {
        match j_str(item) {
          Some(s) => {
            let t = js_trim(s)
            if t.length() > 0 && !revoked_seen.contains(t) {
              revoked_seen[t] = true
              revoked_ids.push(t)
            }
          }
          None => ()
        }
      }
    None => ()
  }
  // 3. pendingRevokedAnchorCandidates
  let candidates_out : Array[Json] = []
  match j_get_arr(root, "pendingRevokedAnchorCandidates") {
    Some(arr) =>
      for raw_c in arr {
        let c = match j_obj(raw_c) {
          Some(m) => m
          None => continue
        }
        match (
          j_get_str(c, "idKey"),
          j_get_i64(c, "client"),
          j_get_i64(c, "clock"),
          j_get_str(c, "text"),
        ) {
          (Some(id_key), Some(client), Some(clock), Some(text)) => {
            let start_bytes = parse_byte_array_opt(c.get("startBytes"))
            let end_bytes = parse_byte_array_opt(c.get("endBytes"))
            let deleted_ids = parse_deleted_id_tuples_opt(c.get("deletedIds"))
            let created_range = match c.get("createdRange") {
              Some(v) => parse_single_id_tuple(v)
              None => None
            }
            let format_changes = parse_format_change_tuples_opt(
              c.get("formatChanges"),
            )
            let attr_changes = parse_element_attr_change_tuples_opt(
              c.get("attrChanges"),
            )
            let deleted_text_slices = parse_deleted_text_slice_tuples_opt(
              c.get("deletedTextSlices"),
            )
            let deleted_children = parse_deleted_child_tuples_opt(
              c.get("deletedChildren"),
            )
            let has_fmt = match format_changes {
              Some(a) => a.length() > 0
              None => false
            }
            let has_attr = match attr_changes {
              Some(a) => a.length() > 0
              None => false
            }
            let has_del = match deleted_ids {
              Some(a) => a.length() > 0
              None => false
            }
            let has_delta_identity = has_fmt || has_attr || has_del
            let has_text = start_bytes is Some(_) &&
              end_bytes is Some(_) &&
              text.length() > 0
            if has_text || created_range is Some(_) || has_delta_identity {
              candidates_out.push(
                build_candidate_json(
                  id_key,
                  client,
                  clock,
                  j_get_str(c, "directOpId"),
                  start_bytes,
                  end_bytes,
                  text,
                  deleted_ids,
                  created_range,
                  format_changes,
                  attr_changes,
                  deleted_text_slices,
                  deleted_children,
                ),
              )
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  // 4. pendingOutOfOrderUpdates
  let ooo_out : Array[Json] = []
  match j_get_arr(root, "pendingOutOfOrderUpdates") {
    Some(arr) =>
      for raw_q in arr {
        let q = match j_obj(raw_q) {
          Some(m) => m
          None => continue
        }
        match (j_get_str(q, "clientId"), parse_byte_array_opt(q.get("update"))) {
          (Some(client_id), Some(bytes)) =>
            if bytes.length() > 2 {
              let item : Map[String, Json] = Map([])
              item["clientId"] = Json::string(client_id)
              item["update"] = j_int_array(bytes)
              ooo_out.push(Json::object(item))
            }
          _ => ()
        }
      }
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["pendingFlushRecoveryOps"] = pending_flush_j
  res["revokedRecoveryOpIds"] = j_str_array(revoked_ids)
  res["pendingRevokedAnchorCandidates"] = Json::array(candidates_out)
  res["pendingOutOfOrderUpdates"] = Json::array(ooo_out)
  Json::object(res).stringify()
}

///|
/// Match newly integrated candidate anchors against `revokedOpIds` using direct opIds
/// and raw `Y.Map` history chains extracted from the live doc.
/// Input JSON: `{ candidates: [...], revokedOpIds: [...], mapHistory: { [opId]: ["client:clock", ...] } }`
/// Output JSON: array of `{ opId, idKey }` matches (preserving candidate order + history chain order).
#export_name("resolveIncomingRevokedAnchorMatchesJson")
pub fn resolve_incoming_revoked_anchor_matches_json(
  input_json : String,
) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let candidates = match j_get_arr(root, "candidates") {
    Some(a) => a
    None => return "[]"
  }
  let revoked_list = parse_string_array_opt(root.get("revokedOpIds"))
  if candidates.length() == 0 || revoked_list.length() == 0 {
    return "[]"
  }
  let revoked_set : Map[String, Bool] = Map([])
  for r in revoked_list {
    revoked_set[r] = true
  }
  let matches : Array[Json] = []
  let unresolved : Map[String, Bool] = Map([])
  for raw_c in candidates {
    let c = match j_obj(raw_c) {
      Some(m) => m
      None => continue
    }
    let id_key = match j_get_str(c, "idKey") {
      Some(s) => s
      None => continue
    }
    match j_get_str(c, "directOpId") {
      Some(op_id) =>
        if revoked_set.contains(op_id) {
          let m : Map[String, Json] = Map([])
          m["opId"] = Json::string(op_id)
          m["idKey"] = Json::string(id_key)
          matches.push(Json::object(m))
        }
      None => unresolved[id_key] = true
    }
  }
  if unresolved.length() > 0 {
    match j_get_obj(root, "mapHistory") {
      Some(hist) =>
        for revoked_id in revoked_list {
          match j_get_arr(hist, revoked_id) {
            Some(keys) =>
              for raw_k in keys {
                match j_str(raw_k) {
                  Some(id_key) =>
                    if unresolved.contains(id_key) {
                      let m : Map[String, Json] = Map([])
                      m["opId"] = Json::string(revoked_id)
                      m["idKey"] = Json::string(id_key)
                      matches.push(Json::object(m))
                      unresolved.remove(id_key)
                    }
                  None => ()
                }
              }
            None => ()
          }
        }
      None => ()
    }
  }
  Json::array(matches).stringify()
}

///|
fn is_in_deleted_id_tuples(
  client : Int64,
  clock : Int64,
  ranges : Array[DeletedIdTuple],
) -> Bool {
  for r in ranges {
    if r.client == client && clock >= r.clock && clock <= r.clock + r.len - 1L {
      return true
    }
  }
  false
}

///|
fn build_presync_xml_node_from_raw(
  raw : Map[String, Json],
  revoked_deleted_ranges : Array[DeletedIdTuple],
) -> SerializedXmlNode? {
  let has_revoked_ranges = revoked_deleted_ranges.length() > 0
  let is_live = fn(deleted : Bool, client : Int64, clock : Int64) -> Bool {
    !deleted ||
    (has_revoked_ranges &&
    is_in_deleted_id_tuples(client, clock, revoked_deleted_ranges))
  }
  let kind = j_get_str(raw, "kind").unwrap_or("")
  let node_id = match raw.get("id") {
    Some(v) => parse_mark_id_tuple(v)
    None => None
  }
  let node_origin = match raw.get("origin") {
    Some(v) => parse_mark_id_tuple(v)
    None => None
  }
  let node_right_origin = match raw.get("rightOrigin") {
    Some(v) => parse_mark_id_tuple(v)
    None => None
  }
  if kind == "text" {
    let runs : Array[SerializedTextRun] = []
    let active_attrs : Map[String, Json] = Map([])
    let active_marks : Map[String, MarkIdTuple] = Map([])
    match j_get_arr(raw, "items") {
      Some(items) =>
        for raw_it in items {
          let it = match j_obj(raw_it) {
            Some(m) => m
            None => continue
          }
          let client = j_get_i64(it, "client").unwrap_or(0L)
          let clock = j_get_i64(it, "clock").unwrap_or(0L)
          let length = j_get_i64(it, "length").unwrap_or(0L)
          let deleted = j_get_bool(it, "deleted").unwrap_or(false)
          let countable = j_get_bool(it, "countable").unwrap_or(false)
          let orig = match it.get("origin") {
            Some(v) => parse_mark_id_tuple(v)
            None => None
          }
          let rorig = match it.get("rightOrigin") {
            Some(v) => parse_mark_id_tuple(v)
            None => None
          }
          let live = is_live(deleted, client, clock)
          if live && !countable {
            match j_get_str(it, "fmtKey") {
              Some(fk) => {
                let fv = it.get("fmtVal").unwrap_or(Json::null())
                match fv {
                  Null => {
                    active_attrs.remove(fk)
                    active_marks.remove(fk)
                  }
                  _ => {
                    active_attrs[fk] = fv
                    active_marks[fk] = { client, clock }
                  }
                }
                runs.push({
                  str: "",
                  attrs: None,
                  has_id: true,
                  client,
                  clock,
                  attr_mark_ids: None,
                  has_tombstone_len: length > 0L,
                  tombstone_len: length,
                  has_origins: true,
                  origin: orig,
                  right_origin: rorig,
                  format_op: Some((fk, fv)),
                })
                continue
              }
              None => ()
            }
          }
          if live && countable && length > 0L {
            match j_get_str(it, "str") {
              Some(s) => {
                let has_a = active_attrs.length() > 0
                let marks_copy : Map[String, MarkIdTuple]? = if has_a {
                  let mc : Map[String, MarkIdTuple] = Map([])
                  for mk, mv in active_marks {
                    mc[mk] = mv
                  }
                  Some(mc)
                } else {
                  None
                }
                runs.push({
                  str: s,
                  attrs: if has_a { Some(j_copy_obj(active_attrs)) } else { None },
                  has_id: true,
                  client,
                  clock,
                  attr_mark_ids: marks_copy,
                  has_tombstone_len: false,
                  tombstone_len: 0L,
                  has_origins: true,
                  origin: orig,
                  right_origin: rorig,
                  format_op: None,
                })
                continue
              }
              None => ()
            }
          }
          if length > 0L {
            runs.push({
              str: "",
              attrs: None,
              has_id: true,
              client,
              clock,
              attr_mark_ids: None,
              has_tombstone_len: true,
              tombstone_len: length,
              has_origins: true,
              origin: orig,
              right_origin: rorig,
              format_op: None,
            })
          }
        }
      None => ()
    }
    return Some(
      SerializedXmlNode::Text(
        id=node_id,
        has_origin=true,
        origin=node_origin,
        has_right_origin=true,
        right_origin=node_right_origin,
        runs~,
      ),
    )
  }
  if kind == "el" {
    let name = j_get_str(raw, "name").unwrap_or("")
    let attrs : Map[String, Json] = Map([])
    let attr_marks : Map[String, MarkIdTuple] = Map([])
    let attr_history : Map[String, Array[SerializedAttrEntry]] = Map([])
    match j_get_obj(raw, "attrChains") {
      Some(chains_map) =>
        for key, raw_chain in chains_map {
          match j_arr(raw_chain) {
            Some(entries) => {
              let chain : Array[SerializedAttrEntry] = []
              let mut found_live = false
              for raw_e in entries {
                let e = match j_obj(raw_e) {
                  Some(m) => m
                  None => continue
                }
                let client = j_get_i64(e, "client").unwrap_or(0L)
                let clock = j_get_i64(e, "clock").unwrap_or(0L)
                let deleted = j_get_bool(e, "deleted").unwrap_or(false)
                let live = is_live(deleted, client, clock)
                let has_arr = j_get_bool(e, "hasVal").unwrap_or(false)
                let val = if live && has_arr {
                  e.get("val").unwrap_or(Json::null())
                } else {
                  Json::null()
                }
                if live && has_arr && !found_live {
                  attrs[key] = val
                  attr_marks[key] = { client, clock }
                  found_live = true
                }
                chain.push({
                  client,
                  clock,
                  deleted: !live,
                  value: val,
                  origin: match e.get("origin") {
                    Some(v) => parse_mark_id_tuple(v)
                    None => None
                  },
                  right_origin: match e.get("rightOrigin") {
                    Some(v) => parse_mark_id_tuple(v)
                    None => None
                  },
                })
              }
              if chain.length() > 0 {
                let rev : Array[SerializedAttrEntry] = []
                for i = chain.length() - 1; i >= 0; i = i - 1 {
                  rev.push(chain[i])
                }
                attr_history[key] = rev
              }
            }
            None => ()
          }
        }
      None => ()
    }
    let children : Array[SerializedXmlNode] = []
    match j_get_arr(raw, "children") {
      Some(raw_children) =>
        for raw_c in raw_children {
          let c = match j_obj(raw_c) {
            Some(m) => m
            None => continue
          }
          let c_client = j_get_i64(c, "client").unwrap_or(0L)
          let c_clock = j_get_i64(c, "clock").unwrap_or(0L)
          let c_deleted = j_get_bool(c, "deleted").unwrap_or(false)
          let c_countable = j_get_bool(c, "countable").unwrap_or(false)
          let c_orig = match c.get("origin") {
            Some(v) => parse_mark_id_tuple(v)
            None => None
          }
          let c_rorig = match c.get("rightOrigin") {
            Some(v) => parse_mark_id_tuple(v)
            None => None
          }
          if is_live(c_deleted, c_client, c_clock) && c_countable {
            match j_get_obj(c, "node") {
              Some(sub) =>
                match build_presync_xml_node_from_raw(sub, revoked_deleted_ranges) {
                  Some(built) => children.push(built)
                  None => ()
                }
              None => ()
            }
          } else {
            children.push(
              SerializedXmlNode::Del(
                id={ client: c_client, clock: c_clock },
                has_origin=true,
                origin=c_orig,
                has_right_origin=true,
                right_origin=c_rorig,
              ),
            )
          }
        }
      None => ()
    }
    let has_attrs = attrs.length() > 0
    return Some(
      SerializedXmlNode::El(
        id=node_id,
        has_origin=true,
        origin=node_origin,
        has_right_origin=true,
        right_origin=node_right_origin,
        name~,
        attrs=if has_attrs { Some(attrs) } else { None },
        attr_mark_ids=if has_attrs { Some(attr_marks) } else { None },
        attr_history=Some(attr_history),
        children~,
      ),
    )
  }
  None
}

///|
/// Build a canonical `YjsSerializedXmlNode` from raw Yjs linked-list descriptors.
#export_name("buildPreSyncXmlNodeJson")
pub fn build_presync_xml_node_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "null"
  }
  let raw_node = match j_get_obj(root, "node") {
    Some(m) => m
    None => return "null"
  }
  let revoked_ranges = parse_deleted_id_tuples_opt(
    root.get("revokedDeletedRanges"),
  ).unwrap_or([])
  match build_presync_xml_node_from_raw(raw_node, revoked_ranges) {
    Some(built) => serialized_xml_node_to_json(built).stringify()
    None => "null"
  }
}

///|
/// Build `SavedPreSyncTextRange[]` from raw Yjs text item descriptors.
#export_name("buildPreSyncTextRangesJson")
pub fn build_presync_text_ranges_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let items = match j_get_arr(root, "items") {
    Some(a) => a
    None => return "[]"
  }
  let out : Array[Json] = []
  let active_attrs : Map[String, Json] = Map([])
  let active_marks : Map[String, MarkIdTuple] = Map([])
  for raw_it in items {
    let it = match j_obj(raw_it) {
      Some(m) => m
      None => continue
    }
    let deleted = j_get_bool(it, "deleted").unwrap_or(false)
    let countable = j_get_bool(it, "countable").unwrap_or(false)
    let client = j_get_i64(it, "client").unwrap_or(0L)
    let clock = j_get_i64(it, "clock").unwrap_or(0L)
    let length = j_get_i64(it, "length").unwrap_or(0L)
    if !deleted && !countable {
      match j_get_str(it, "fmtKey") {
        Some(fk) => {
          let fv = it.get("fmtVal").unwrap_or(Json::null())
          match fv {
            Null => {
              active_attrs.remove(fk)
              active_marks.remove(fk)
            }
            _ => {
              active_attrs[fk] = fv
              active_marks[fk] = { client, clock }
            }
          }
        }
        None => ()
      }
    }
    if !deleted && countable && length > 0L {
      match j_get_str(it, "str") {
        Some(s) => {
          let r : Map[String, Json] = Map([])
          r["client"] = j_i64_val(client)
          r["startClock"] = j_i64_val(clock)
          r["endClock"] = j_i64_val(clock + length - 1L)
          r["str"] = Json::string(s)
          if active_attrs.length() > 0 {
            r["attrs"] = Json::object(j_copy_obj(active_attrs))
            r["attrMarkIds"] = attr_mark_id_map_to_json(active_marks)
          }
          out.push(Json::object(r))
        }
        None => ()
      }
    }
  }
  Json::array(out).stringify()
}

///|
/// Partition pending candidate anchors into newly integrated vs still pending against `svAfter`.
#export_name("partitionIntegratedCandidatesJson")
pub fn partition_integrated_candidates_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"newlyIntegratedKeys\":[]}"
  }
  let sv = parse_state_vector_map(root.get("stateVector")).unwrap_or(Map([]))
  let integrated : Array[String] = []
  match j_get_arr(root, "candidates") {
    Some(arr) =>
      for raw in arr {
        let c = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        match (
          j_get_str(c, "idKey"),
          j_get_i64(c, "client"),
          j_get_i64(c, "clock"),
        ) {
          (Some(id_key), Some(client), Some(clock)) =>
            if sv.get(client).unwrap_or(0L) > clock {
              integrated.push(id_key)
            }
          _ => ()
        }
      }
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["newlyIntegratedKeys"] = j_str_array(integrated)
  Json::object(res).stringify()
}

///|
/// Extract all `deletedIds` tuples belonging to revoked (or unattributed) pending anchor candidates.
#export_name("filterRevokedDeletedRangesJson")
pub fn filter_revoked_deleted_ranges_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let revoked = parse_string_set_opt(root.get("revokedOpIds"))
  let out : Array[Json] = []
  match j_get_arr(root, "candidates") {
    Some(arr) =>
      for raw in arr {
        let c = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        let allowed = match j_get_str(c, "directOpId") {
          Some(op_id) => revoked.contains(op_id)
          None => true
        }
        if allowed {
          match parse_deleted_id_tuples_opt(c.get("deletedIds")) {
            Some(dels) =>
              for d in dels {
                out.push(deleted_id_tuple_to_json(d))
              }
            None => ()
          }
        }
      }
    None => ()
  }
  Json::array(out).stringify()
}
