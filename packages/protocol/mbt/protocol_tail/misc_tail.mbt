///| Tail runtime logic for remaining protocol modules:
/// - `markdown-math.ts` (token names, standalone display math promotion planner, inline math payload)
/// - `relay-v2/canonical-clone-cbor.ts` (application tags, array index validation, primitive CborNode)
/// - `channel-inline-comment.ts` (JSON-direct resolver selection)
/// - `notion-migration.ts` (asset rewrite splicing)
/// - `harness-management.ts` (JSON-direct action availability)
/// - `admin-overview.ts` (JSON-direct numeric limit parsing & dispatch)
/// - `connections/human.ts` (browser read answer page URL filtering)
/// - `authority-foundation.ts` (SQL IN list formatting)

///| Lookup micromark math token name by op code (`1..11`).
pub fn math_token_name(op : Int32) -> String {
  match op {
    1 => "mathFlow"
    2 => "mathFlowFence"
    3 => "mathFlowFenceSequence"
    4 => "whitespace"
    5 => "mathFlowValue"
    6 => "mathFlowContentBreak"
    7 => "lineEnding"
    8 => "linePrefix"
    9 => "mathText"
    10 => "mathTextSequence"
    11 => "mathTextData"
    _ => ""
  }
}

///| Resolve inline math TeX value from raw `$...$` slice.
pub fn math_inline_tex_from_raw(raw : String) -> String {
  match @markdown_ast.parse_math_markdown_source(raw, false) {
    Some(p) => p.tex
    None => raw
  }
}

///| Walk an mdast JSON tree and return replacement plans `[{ path: number[], tex, raw }]`
/// for paragraphs whose sole non-whitespace child is a `$$...$$` `inlineMath` node.
pub fn math_plan_standalone_promotions_json(tree_json : String) -> String {
  let root = match parse_raw_json(tree_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let plans : Array[Json] = []
  let stack : Array[(Map[String, Json], Array[Int])] = [(root, [])]
  while stack.length() > 0 {
    let (current, path) = stack.pop().unwrap()
    match obj_arr(current, "children") {
      Some(children) =>
        for i = 0; i < children.length(); i = i + 1 {
          match children[i] {
            Object(child) => {
              let child_path : Array[Int] = []
              for k = 0; k < path.length(); k = k + 1 {
                child_path.push(path[k])
              }
              child_path.push(i)
              if obj_str(child, "type") == Some("paragraph") {
                match obj_arr(child, "children") {
                  Some(p_children) => {
                    let mut meaningful_count = 0
                    let mut sole_math : Map[String, Json]? = None
                    for j = 0; j < p_children.length(); j = j + 1 {
                      match p_children[j] {
                        Object(item) => {
                          let itype = obj_str(item, "type").unwrap_or("")
                          if itype == "text" &&
                            trim_tail_ws(obj_str(item, "value").unwrap_or("")).length() == 0 {
                            continue
                          }
                          meaningful_count += 1
                          if meaningful_count == 1 && itype == "inlineMath" {
                            sole_math = Some(item)
                          } else {
                            sole_math = None
                          }
                        }
                        _ => {
                          meaningful_count += 1
                          sole_math = None
                        }
                      }
                    }
                    match sole_math {
                      Some(mnode) => {
                        let raw = match obj_obj(mnode, "data") {
                          Some(d) =>
                            match obj_obj(d, "hProperties") {
                              Some(hp) => obj_str(hp, "data-math-raw").unwrap_or("")
                              None => ""
                            }
                          None => ""
                        }
                        let val = obj_str(mnode, "value").unwrap_or("")
                        match @markdown_ast.standalone_display_math_tex(raw, val) {
                          Some(tex) => {
                            let entry : Map[String, Json] = Map([])
                            let pjson : Array[Json] = []
                            for k = 0; k < child_path.length(); k = k + 1 {
                              pjson.push(j_int(child_path[k]))
                            }
                            entry["path"] = j_arr(pjson)
                            entry["tex"] = j_str(tex)
                            entry["raw"] = j_str(raw)
                            plans.push(j_obj(entry))
                            continue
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
              if obj_arr(child, "children") is Some(_) {
                stack.push((child, child_path))
              }
            }
            _ => ()
          }
        }
      None => ()
    }
  }
  j_arr(plans).stringify()
}

///| Canonical application-tag registry JSON for `canonical-clone-cbor-v1`.
pub fn cbor_application_tags_json() -> String {
  let m : Map[String, Json] = Map([])
  m["undefined"] = j_int(60_000)
  m["hole"] = j_int(60_001)
  m["number"] = j_int(60_002)
  m["bigint"] = j_int(60_003)
  m["date"] = j_int(60_004)
  m["arrayBuffer"] = j_int(60_005)
  m["arrayBufferView"] = j_int(60_006)
  m["object"] = j_int(60_007)
  m["fieldPresence"] = j_int(60_008)
  m["array"] = j_int(60_009)
  m["logicalRecord"] = j_int(60_010)
  m["cloneString"] = j_int(60_011)
  j_obj(m).stringify()
}

///| Parse a canonical ECMAScript array index `< 0xffff_ffff`; returns `-1.0` if invalid.
pub fn cbor_parse_array_index(key : String) -> Double {
  let len = key.length()
  if len == 0 || len > 10 {
    return -1.0
  }
  if len > 1 && key.code_unit_at(0).to_int() == 0x30 {
    return -1.0
  }
  let mut acc : Int64 = 0L
  for i = 0; i < len; i = i + 1 {
    let c = key.code_unit_at(i).to_int()
    if c < 0x30 || c > 0x39 {
      return -1.0
    }
    acc = acc * 10L + (c - 0x30).to_int64()
  }
  if acc >= 0L && acc < 0xFFFF_FFFFL {
    acc.to_double()
  } else {
    -1.0
  }
}

///| Build a primitive `CborNode` with empty array/bytes defaults.
pub fn cbor_make_primitive_node(
  kind : Int32,
  bool_val : Bool,
  num_val : Double,
  str_val : String,
  int_val : Int32,
) -> @cbor_crypto.CborNode {
  {
    kind,
    boolVal: bool_val,
    numVal: num_val,
    strVal: str_val,
    bytesVal: Bytes::make(0, b'\x00'),
    intVal: int_val,
    numVal2: 0.0,
    numVal3: 0.0,
    keys: [],
    fieldIds: [],
    states: [],
    children: [],
  }
}

///| Build raw resolver candidates from sentinel JSON `CommentResolverCandidate[]`.
fn parse_resolver_candidates_json(
  raw_json : String,
) -> FixedArray[@page_diff_cards.RawResolverCandidate] {
  let out : Array[@page_diff_cards.RawResolverCandidate] = []
  match unwrap_sentinel_json(raw_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(inst) => {
            let status_val = obj_get(inst, "status")
            let status_str = obj_str(inst, "status").unwrap_or("")
            let is_addr = @runtime_contracts.is_addressable_agent_instance_json(
              wrap_as_sentinel_json(j_obj(inst)),
            )
            let is_live = match status_val {
              Some(sv) =>
                @runtime_contracts.is_live_agent_status_json(wrap_as_sentinel_json(sv))
              None => false
            }
            out.push({
              id: obj_str(inst, "id").unwrap_or(""),
              label: obj_str(inst, "label").unwrap_or(""),
              agent_name: obj_str(inst, "agentName").unwrap_or(""),
              status: status_str,
              is_addressable: is_addr,
              is_live,
            })
          }
          _ => ()
        }
      }
    _ => ()
  }
  FixedArray::from_array(out)
}

///| Select inline comment resolver agent directly from sentinel JSON inputs.
pub fn comment_select_resolver_json(
  instances_json : String,
  thread_json : String,
  target_json : String,
  exclude_id : String,
) -> String? {
  let candidates = parse_resolver_candidates_json(instances_json)
  let thread_msgs : Array[@page_diff_cards.RawCommentAuthor] = []
  match unwrap_sentinel_json(thread_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(m) =>
            thread_msgs.push({
              sender_kind: obj_str(m, "senderKind").unwrap_or(""),
              sender_instance_id: obj_str(m, "senderInstanceId").unwrap_or(""),
              author: obj_str(m, "author").unwrap_or(""),
            })
          _ => ()
        }
      }
    _ => ()
  }
  let (has_target, t_kind, t_inst, t_author) = match unwrap_sentinel_json(target_json) {
    Some(Object(m)) =>
      (
        true,
        obj_str(m, "senderKind").unwrap_or(""),
        obj_str(m, "senderInstanceId").unwrap_or(""),
        obj_str(m, "author").unwrap_or(""),
      )
    _ => (false, "", "", "")
  }
  @page_diff_cards.select_comment_resolver_agent_mbt(
    candidates,
    FixedArray::from_array(thread_msgs),
    has_target,
    t_kind,
    t_inst,
    t_author,
    exclude_id,
  )
}

///| Select page discussion resolver directly from sentinel JSON inputs.
pub fn comment_select_page_discussion_resolver_json(
  instances_json : String,
  listed_json : String,
  exclude_id : String,
) -> String? {
  let candidates = parse_resolver_candidates_json(instances_json)
  let listed : Array[@page_diff_cards.RawListedAgent] = []
  match unwrap_sentinel_json(listed_json) {
    Some(Array(items)) =>
      for i = 0; i < items.length(); i = i + 1 {
        match items[i] {
          Object(a) => {
            let status_str = obj_str(a, "status").unwrap_or("")
            let is_live = match obj_get(a, "status") {
              Some(sv) =>
                @runtime_contracts.is_live_agent_status_json(wrap_as_sentinel_json(sv))
              None => false
            }
            listed.push({
              name: obj_str(a, "name").unwrap_or(""),
              status: status_str,
              is_live,
            })
          }
          _ => ()
        }
      }
    _ => ()
  }
  @page_diff_cards.select_page_discussion_resolver_mbt(
    candidates,
    FixedArray::from_array(listed),
    exclude_id,
  )
}

///| Splice resolved asset replacements into Notion markdown in a single O(n) pass.
pub fn notion_splice_asset_rewrites(
  markdown : String,
  starts : FixedArray[Int32],
  ends : FixedArray[Int32],
  replacements : FixedArray[String],
) -> String {
  if starts.length() == 0 {
    return markdown
  }
  let buf = StringBuilder(capacity=markdown.length())
  let mut cursor = 0
  for i = 0; i < starts.length(); i = i + 1 {
    let s = starts[i].to_int()
    let e = ends[i].to_int()
    buf.write_string(tail_slice(markdown, cursor, s))
    buf.write_string(replacements[i])
    cursor = e
  }
  buf.write_string(tail_slice(markdown, cursor, markdown.length()))
  buf.to_string()
}

///| Check whether a platform recipe (`unix` or `windows`) is non-null inside a `HarnessManagement` field.
fn has_platform_recipe(mgmt : Map[String, Json], field : String) -> Bool {
  match obj_obj(mgmt, field) {
    Some(p) => {
      let has_unix = match obj_get(p, "unix") {
        Some(Null) | None => false
        Some(_) => true
      }
      let has_win = match obj_get(p, "windows") {
        Some(Null) | None => false
        Some(_) => true
      }
      has_unix || has_win
    }
    None => false
  }
}

///| Determine harness action availability directly from sentinel JSON `HarnessManagement`.
pub fn harness_action_available_json(
  management_json : String,
  action : String,
) -> Bool {
  let mgmt = match unwrap_sentinel_json(management_json) {
    Some(Object(m)) => m
    _ => return false
  }
  let has_install = has_platform_recipe(mgmt, "install")
  let has_update = has_platform_recipe(mgmt, "update")
  let has_uninstall = has_platform_recipe(mgmt, "uninstall")
  let has_login = obj_get(mgmt, "login") is Some(_)
  let has_account_login = obj_get(mgmt, "accountLogin") is Some(_)
  let has_logout = match obj_obj(mgmt, "login") {
    Some(l) => obj_get(l, "logout") is Some(_)
    None => false
  }
  let quota_read = obj_str(mgmt, "quotaRead").unwrap_or("")
  let quota_reset = obj_bool(mgmt, "quotaReset").unwrap_or(false)
  let (auto_behavior, has_auto_controls) = match obj_obj(mgmt, "autoUpdate") {
    Some(au) => {
      let beh = obj_str(au, "behavior").unwrap_or("")
      let has_c = match obj_arr(au, "controls") {
        Some(c) => c.length() > 0
        None => false
      }
      (beh, has_c)
    }
    None => ("", false)
  }
  @voice_harness.harness_action_available_core(
    has_install,
    has_update,
    has_uninstall,
    has_login,
    has_account_login,
    has_logout,
    quota_read,
    quota_reset,
    auto_behavior,
    has_auto_controls,
    action,
  )
}

///| Parse an admin numeric string (trimmed decimal/signed/float) matching JS `Number(str)`.
fn parse_js_numeric_string(raw : String) -> (Bool, Double) {
  let t = trim_tail_ws(raw)
  if t.length() == 0 {
    return (false, 0.0)
  }
  let parsed : Double? = Some(@string.parse_double(t)) catch { _ => None }
  match parsed {
    Some(v) =>
      if v.is_nan() || v.is_inf() {
        (false, 0.0)
      } else {
        (true, v)
      }
    None => (false, 0.0)
  }
}

///| Parse sentinel JSON admin numeric limit and dispatch to `@runtime_contracts`.
/// `kind`: `"handle_backfill"` | `"overview_row"` | `"overview_user"` | `"overview_activity_days"` | `"audit"`.
pub fn admin_numeric_limit_json(kind : String, value_json : String) -> Int32 {
  let (finite, parsed) = match unwrap_sentinel_json(value_json) {
    Some(Number(n, ..)) => (true, n)
    Some(String(s)) =>
      if kind == "handle_backfill" {
        if trim_tail_ws(s).length() == 0 {
          (true, 0.0)
        } else {
          parse_js_numeric_string(s)
        }
      } else {
        parse_js_numeric_string(s)
      }
    Some(Null) => if kind == "handle_backfill" { (true, 0.0) } else { (false, 0.0) }
    Some(False) => if kind == "handle_backfill" { (true, 0.0) } else { (false, 0.0) }
    Some(True) => if kind == "handle_backfill" { (true, 1.0) } else { (false, 0.0) }
    _ => (false, 0.0)
  }
  match kind {
    "handle_backfill" => @runtime_contracts.admin_handle_backfill_limit(finite, parsed)
    "overview_row" => @runtime_contracts.admin_overview_row_limit(finite, parsed)
    "overview_user" => @runtime_contracts.admin_overview_user_limit(finite, parsed)
    "overview_activity_days" => @runtime_contracts.admin_overview_activity_days(finite, parsed)
    _ => @runtime_contracts.admin_audit_limit(finite, parsed)
  }
}

///| Validate browser read answer and filter `pages` entries with valid URL scheme.
pub fn human_parse_browser_read_answer_json(value_json : String) -> String? {
  let raw = match @runtime_contracts.parse_browser_read_answer_json(value_json) {
    Some(s) => s
    None => return None
  }
  let obj = match parse_raw_json(raw) {
    Some(Object(m)) => m
    _ => return Some(raw)
  }
  match obj_arr(obj, "pages") {
    None => Some(raw)
    Some(pages) => {
      let valid : Array[Json] = []
      for i = 0; i < pages.length(); i = i + 1 {
        match pages[i] {
          Object(p) => {
            let href = obj_str(p, "href").unwrap_or("")
            if is_valid_url_scheme_and_authority(href) {
              valid.push(pages[i])
            }
          }
          _ => ()
        }
      }
      let out : Map[String, Json] = Map([])
      match obj_get(obj, "title") {
        Some(v) => out["title"] = v
        None => ()
      }
      match obj_get(obj, "href") {
        Some(v) => out["href"] = v
        None => ()
      }
      match obj_get(obj, "text") {
        Some(v) => out["text"] = v
        None => ()
      }
      if valid.length() > 0 {
        out["pages"] = j_arr(valid)
      }
      Some(j_obj(out).stringify())
    }
  }
}

///| Validate basic absolute URL syntax (`scheme://host...` or `scheme:...` with valid RFC 3986 scheme).
fn is_valid_url_scheme_and_authority(href : String) -> Bool {
  let s = trim_tail_ws(href)
  let len = s.length()
  if len < 3 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !((c0 >= 0x41 && c0 <= 0x5A) || (c0 >= 0x61 && c0 <= 0x7A)) {
    return false
  }
  let mut colon = -1
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x3A {
      colon = i
      break
    }
    let ok = (c >= 0x41 && c <= 0x5A) ||
      (c >= 0x61 && c <= 0x7A) ||
      (c >= 0x30 && c <= 0x39) ||
      c == 0x2B ||
      c == 0x2D ||
      c == 0x2E
    if !ok {
      return false
    }
  }
  if colon < 1 {
    return false
  }
  let scheme = ascii_lower(tail_slice(s, 0, colon))
  let rest = tail_slice(s, colon + 1, len)
  if scheme == "http" || scheme == "https" || scheme == "ws" || scheme == "wss" {
    if !rest.has_prefix("//") || rest.length() <= 2 {
      return false
    }
    let after = tail_slice(rest, 2, rest.length())
    let c = after.code_unit_at(0).to_int()
    c != 0x2F && c != 0x3F && c != 0x23 && !is_tail_ws(c)
  } else {
    rest.length() > 0
  }
}

///| Format a SQL `IN (...)` quoted literal list (`'a','b','c'`).
pub fn authority_sql_in_list(values : FixedArray[String]) -> String {
  let buf = StringBuilder()
  for i = 0; i < values.length(); i = i + 1 {
    if i > 0 {
      buf.write_char(',')
    }
    buf.write_char('\'')
    buf.write_string(values[i])
    buf.write_char('\'')
  }
  buf.to_string()
}
