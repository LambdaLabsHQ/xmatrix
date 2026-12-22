///|
/// Pure GraphQL document lexer, recursive-descent classifier, and gateway plan
/// formatters for `packages/hub/src/connectors/graphql-gateway.ts`.

///|
const MAX_GRAPHQL_LENGTH : Int = 16000

///|
const MAX_SELECTION_DEPTH : Int = 12

///|
const MAX_TOTAL_FIELDS : Int = 150

///|
priv struct GqlToken {
  kind : Int // 0 = name, 1 = punct, 2 = literal
  value : String
}

///|
priv struct GqlSelectionInfo {
  root_fields : Array[String]
  spreads : Array[String]
  max_depth : Int
  field_count : Int
}

///|
priv struct GqlOperation {
  kind : String
  name : String
  selection : GqlSelectionInfo
}

///|
fn gql_fail(reason : String) -> PlanResult {
  plan_err(400, "Invalid GraphQL document: " + reason)
}

///|
fn is_gql_punct(c : Int) -> Bool {
  c == 0x21 ||
  c == 0x24 ||
  c == 0x26 ||
  c == 0x28 ||
  c == 0x29 ||
  c == 0x3A ||
  c == 0x3D ||
  c == 0x40 ||
  c == 0x5B ||
  c == 0x5D ||
  c == 0x7B ||
  c == 0x7C ||
  c == 0x7D
}

///|
fn is_gql_num_cont(c : Int) -> Bool {
  is_ascii_digit(c) ||
  c == 0x2E ||
  c == 0x65 ||
  c == 0x45 ||
  c == 0x2B ||
  c == 0x2D
}

///|
fn is_gql_name_start(c : Int) -> Bool {
  is_ascii_alpha(c) || c == 0x5F
}

///|
fn is_gql_name_cont(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F
}

///|
fn tokenize_graphql(source : String) -> Result[Array[GqlToken], String] {
  if trim_str(source).length() == 0 {
    return Err("empty GraphQL query")
  }
  if source.length() > MAX_GRAPHQL_LENGTH {
    return Err("exceeds " + MAX_GRAPHQL_LENGTH.to_string() + " characters")
  }
  let tokens : Array[GqlToken] = []
  let n = source.length()
  let mut i = 0
  while i < n {
    let ch = cu_at(source, i)
    if ch == 0x20 ||
      ch == 0x09 ||
      ch == 0x0A ||
      ch == 0x0D ||
      ch == 0x2C ||
      ch == 0xFEFF {
      i = i + 1
    } else if ch == 0x23 {
      while i < n && cu_at(source, i) != 0x0A && cu_at(source, i) != 0x0D {
        i = i + 1
      }
    } else if str_starts_with_at(source, "...", i) {
      tokens.push({ kind: 1, value: "..." })
      i = i + 3
    } else if is_gql_punct(ch) {
      tokens.push({ kind: 1, value: sub_str(source, i, i + 1) })
      i = i + 1
    } else if str_starts_with_at(source, "\"\"\"", i) {
      i = i + 3
      let mut closed = false
      while i < n {
        if cu_at(source, i) == 0x5C &&
          str_starts_with_at(source, "\"\"\"", i + 1) {
          i = i + 4
        } else if str_starts_with_at(source, "\"\"\"", i) {
          i = i + 3
          closed = true
          break
        } else {
          i = i + 1
        }
      }
      if !closed {
        return Err("unterminated block string")
      }
      tokens.push({ kind: 2, value: "" })
    } else if ch == 0x22 {
      i = i + 1
      let mut closed = false
      while i < n {
        let c = cu_at(source, i)
        if c == 0x0A || c == 0x0D {
          return Err("unterminated string literal")
        }
        if c == 0x5C {
          i = i + 2
        } else if c == 0x22 {
          i = i + 1
          closed = true
          break
        } else {
          i = i + 1
        }
      }
      if !closed {
        return Err("unterminated string literal")
      }
      tokens.push({ kind: 2, value: "" })
    } else if ch == 0x2D || is_ascii_digit(ch) {
      i = i + 1
      while i < n && is_gql_num_cont(cu_at(source, i)) {
        i = i + 1
      }
      tokens.push({ kind: 2, value: "" })
    } else if is_gql_name_start(ch) {
      let start = i
      i = i + 1
      while i < n && is_gql_name_cont(cu_at(source, i)) {
        i = i + 1
      }
      tokens.push({ kind: 0, value: sub_str(source, start, i) })
    } else {
      return Err("unexpected character \"" + sub_str(source, i, i + 1) + "\"")
    }
  }
  Ok(tokens)
}

///|
priv struct GqlParser {
  tokens : Array[GqlToken]
  mut pos : Int
  checked : Array[Json]
}

///|
fn GqlParser::peek(self : GqlParser) -> GqlToken? {
  if self.pos < self.tokens.length() {
    Some(self.tokens[self.pos])
  } else {
    None
  }
}

///|
fn GqlParser::next(self : GqlParser) -> GqlToken? {
  if self.pos < self.tokens.length() {
    let tok = self.tokens[self.pos]
    self.pos = self.pos + 1
    Some(tok)
  } else {
    None
  }
}

///|
fn GqlParser::match_punct(self : GqlParser, v : String) -> Bool {
  match self.peek() {
    Some(t) if t.kind == 1 && t.value == v => {
      self.pos = self.pos + 1
      true
    }
    _ => false
  }
}

///|
fn GqlParser::expect_punct(self : GqlParser, v : String) -> Result[Unit, String] {
  if self.match_punct(v) {
    Ok(())
  } else {
    Err("expected \"" + v + "\"")
  }
}

///|
fn GqlParser::expect_name(self : GqlParser) -> Result[String, String] {
  match self.next() {
    Some(t) if t.kind == 0 => Ok(t.value)
    _ => Err("expected identifier")
  }
}

///|
fn GqlParser::skip_balanced(
  self : GqlParser,
  open : String,
  close : String,
) -> Result[Unit, String] {
  match self.expect_punct(open) {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let mut depth = 1
  while self.pos < self.tokens.length() && depth > 0 {
    let tok = self.tokens[self.pos]
    self.pos = self.pos + 1
    if tok.kind == 1 {
      if tok.value == open {
        depth = depth + 1
      } else if tok.value == close {
        depth = depth - 1
      }
    }
  }
  if depth != 0 {
    Err("unbalanced \"" + open + close + "\"")
  } else {
    Ok(())
  }
}

///|
fn GqlParser::skip_directives(self : GqlParser) -> Result[Unit, String] {
  while self.match_punct("@") {
    match self.expect_name() {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
    match self.peek() {
      Some(t) if t.kind == 1 && t.value == "(" =>
        match self.skip_balanced("(", ")") {
          Err(e) => return Err(e)
          Ok(_) => ()
        }
      _ => ()
    }
  }
  Ok(())
}

///|
fn GqlParser::record_checked(
  self : GqlParser,
  kind : String,
  name : String,
) -> Unit {
  self.checked.push(
    Json::object(
      Map([("kind", Json::string(kind)), ("name", Json::string(name))]),
    ),
  )
}

///|
fn GqlParser::parse_selection_set(
  self : GqlParser,
  depth : Int,
) -> Result[GqlSelectionInfo, String] {
  if depth > MAX_SELECTION_DEPTH {
    return Err(
      "selection depth exceeds limit (" + MAX_SELECTION_DEPTH.to_string() + ")",
    )
  }
  match self.expect_punct("{") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let root_fields : Array[String] = []
  let spreads : Array[String] = []
  let mut max_depth = depth
  let mut field_count = 0
  while self.pos < self.tokens.length() {
    match self.peek() {
      Some(t) if t.kind == 1 && t.value == "}" => break
      _ => ()
    }
    if self.match_punct("...") {
      match self.peek() {
        Some(t) if t.kind == 0 && t.value != "on" => {
          let frag_name = match self.expect_name() {
            Ok(v) => v
            Err(e) => return Err(e)
          }
          spreads.push(frag_name)
          match self.skip_directives() {
            Err(e) => return Err(e)
            Ok(_) => ()
          }
        }
        _ => {
          match self.peek() {
            Some(t) if t.kind == 0 && t.value == "on" => {
              self.pos = self.pos + 1
              match self.expect_name() {
                Err(e) => return Err(e)
                Ok(_) => ()
              }
            }
            _ => ()
          }
          match self.skip_directives() {
            Err(e) => return Err(e)
            Ok(_) => ()
          }
          let sub = match self.parse_selection_set(depth + 1) {
            Ok(v) => v
            Err(e) => return Err(e)
          }
          for s in sub.spreads {
            spreads.push(s)
          }
          field_count = field_count + sub.field_count
          if sub.max_depth > max_depth {
            max_depth = sub.max_depth
          }
        }
      }
      continue
    }
    let first = match self.expect_name() {
      Ok(v) => v
      Err(e) => return Err(e)
    }
    let field_name = if self.match_punct(":") {
      match self.expect_name() {
        Ok(v) => v
        Err(e) => return Err(e)
      }
    } else {
      first
    }
    self.record_checked("field", field_name)
    match self.peek() {
      Some(t) if t.kind == 1 && t.value == "(" => {
        let arg_start = self.pos + 1
        match self.skip_balanced("(", ")") {
          Err(e) => return Err(e)
          Ok(_) => ()
        }
        let mut k = arg_start
        while k + 1 < self.pos - 1 {
          if self.tokens[k].kind == 0 &&
            self.tokens[k + 1].kind == 1 &&
            self.tokens[k + 1].value == ":" {
            self.record_checked("argument", self.tokens[k].value)
          }
          k = k + 1
        }
      }
      _ => ()
    }
    match self.skip_directives() {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
    field_count = field_count + 1
    if field_count > MAX_TOTAL_FIELDS {
      return Err(
        "selected field count exceeds limit (" +
        MAX_TOTAL_FIELDS.to_string() +
        ")",
      )
    }
    root_fields.push(field_name)
    match self.peek() {
      Some(t) if t.kind == 1 && t.value == "{" => {
        let sub = match self.parse_selection_set(depth + 1) {
          Ok(v) => v
          Err(e) => return Err(e)
        }
        for s in sub.spreads {
          spreads.push(s)
        }
        field_count = field_count + sub.field_count
        if field_count > MAX_TOTAL_FIELDS {
          return Err(
            "selected field count exceeds limit (" +
            MAX_TOTAL_FIELDS.to_string() +
            ")",
          )
        }
        if sub.max_depth > max_depth {
          max_depth = sub.max_depth
        }
      }
      _ => ()
    }
  }
  match self.expect_punct("}") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  Ok({ root_fields, spreads, max_depth, field_count })
}

///|
fn measure_gql_fragment(
  name : String,
  fragments : Map[String, GqlSelectionInfo],
  stack : Array[String],
) -> Result[(Int, Int), String] {
  for s in stack {
    if s == name {
      return Err("cyclic fragment spread \"" + name + "\"")
    }
  }
  let frag = match fragments.get(name) {
    Some(v) => v
    None => return Err("unknown fragment \"" + name + "\"")
  }
  let next_stack : Array[String] = []
  for s in stack {
    next_stack.push(s)
  }
  next_stack.push(name)
  let mut extra_depth = frag.max_depth
  let mut total_fields = frag.field_count
  for child in frag.spreads {
    let (sub_depth, sub_fields) = match
      measure_gql_fragment(child, fragments, next_stack) {
      Ok(v) => v
      Err(e) => return Err(e)
    }
    let cand = frag.max_depth + sub_depth
    if cand > extra_depth {
      extra_depth = cand
    }
    total_fields = total_fields + sub_fields
    if total_fields > MAX_TOTAL_FIELDS {
      return Err(
        "selected field count exceeds limit (" +
        MAX_TOTAL_FIELDS.to_string() +
        ")",
      )
    }
  }
  if extra_depth > MAX_SELECTION_DEPTH {
    return Err(
      "selection depth exceeds limit (" + MAX_SELECTION_DEPTH.to_string() + ")",
    )
  }
  Ok((extra_depth, total_fields))
}

///|
pub fn graphql_classify_document(
  source : String,
  operation_name : String,
) -> PlanResult {
  let tokens = match tokenize_graphql(source) {
    Ok(v) => v
    Err(e) => return gql_fail(e)
  }
  let parser : GqlParser = { tokens, pos: 0, checked: [] }
  let operations : Array[GqlOperation] = []
  let fragments : Map[String, GqlSelectionInfo] = Map([])
  while parser.pos < parser.tokens.length() {
    match parser.peek() {
      Some(t) if t.kind == 1 && t.value == "{" => {
        let sel = match parser.parse_selection_set(1) {
          Ok(v) => v
          Err(e) => return gql_fail(e)
        }
        operations.push({ kind: "query", name: "", selection: sel })
        continue
      }
      _ => ()
    }
    let keyword = match parser.expect_name() {
      Ok(v) => v
      Err(e) => return gql_fail(e)
    }
    if keyword == "subscription" {
      return gql_fail(
        "GraphQL subscriptions are not supported; use Channel @provider:subscribe commands",
      )
    } else if keyword == "query" || keyword == "mutation" {
      let op_name = match parser.peek() {
        Some(t) if t.kind == 0 =>
          match parser.expect_name() {
            Ok(v) => v
            Err(e) => return gql_fail(e)
          }
        _ => ""
      }
      match parser.peek() {
        Some(t) if t.kind == 1 && t.value == "(" =>
          match parser.skip_balanced("(", ")") {
            Err(e) => return gql_fail(e)
            Ok(_) => ()
          }
        _ => ()
      }
      match parser.skip_directives() {
        Err(e) => return gql_fail(e)
        Ok(_) => ()
      }
      let sel = match parser.parse_selection_set(1) {
        Ok(v) => v
        Err(e) => return gql_fail(e)
      }
      operations.push({ kind: keyword, name: op_name, selection: sel })
    } else if keyword == "fragment" {
      let frag_name = match parser.expect_name() {
        Ok(v) => v
        Err(e) => return gql_fail(e)
      }
      let on_kw = match parser.expect_name() {
        Ok(v) => v
        Err(e) => return gql_fail(e)
      }
      if frag_name == "on" || on_kw != "on" {
        return gql_fail("invalid fragment header")
      }
      match parser.expect_name() {
        Err(e) => return gql_fail(e)
        Ok(_) => ()
      }
      match parser.skip_directives() {
        Err(e) => return gql_fail(e)
        Ok(_) => ()
      }
      if fragments.contains(frag_name) {
        return gql_fail("duplicate fragment \"" + frag_name + "\"")
      }
      let sel = match parser.parse_selection_set(1) {
        Ok(v) => v
        Err(e) => return gql_fail(e)
      }
      fragments.set(frag_name, sel)
    } else {
      return gql_fail(
        "unsupported top-level GraphQL definition \"" + keyword + "\"",
      )
    }
  }
  if operations.length() == 0 {
    return gql_fail("document contains no executable query or mutation")
  }
  let mut selected = operations[0]
  if operation_name.length() > 0 {
    let mut found = false
    for op in operations {
      if op.name == operation_name {
        selected = op
        found = true
        break
      }
    }
    if !found {
      return gql_fail(
        "operation \"" + operation_name + "\" not found in document",
      )
    }
  } else if operations.length() > 1 {
    return gql_fail(
      "document contains multiple operations; keep one operation or specify operationName=...",
    )
  }
  let mut total_fields = selected.selection.field_count
  let mut max_depth = selected.selection.max_depth
  for spread in selected.selection.spreads {
    let (sub_depth, sub_fields) = match
      measure_gql_fragment(spread, fragments, []) {
      Ok(v) => v
      Err(e) => return gql_fail(e)
    }
    total_fields = total_fields + sub_fields
    let cand = selected.selection.max_depth + sub_depth - 1
    if cand > max_depth {
      max_depth = cand
    }
  }
  if total_fields > MAX_TOTAL_FIELDS {
    return gql_fail(
      "selected field count exceeds limit (" +
      MAX_TOTAL_FIELDS.to_string() +
      ")",
    )
  }
  if max_depth > MAX_SELECTION_DEPTH {
    return gql_fail(
      "selection depth exceeds limit (" + MAX_SELECTION_DEPTH.to_string() + ")",
    )
  }
  if selected.selection.root_fields.length() == 0 {
    return gql_fail("operation selects no root fields")
  }
  let out : Map[String, Json] = Map([
    ("kind", Json::string(selected.kind)),
    ("rootFields", json_str_array(selected.selection.root_fields)),
    ("maxDepth", Json::number(max_depth.to_double())),
    ("fieldCount", Json::number(total_fields.to_double())),
    ("checked", Json::array(parser.checked)),
  ])
  if selected.name.length() > 0 {
    out.set("name", Json::string(selected.name))
  }
  plan_ok_obj(out)
}

///|
pub fn graphql_parse_schema_target(
  provider_id : String,
  target : String,
  text : String,
) -> PlanResult {
  let type_name = trim_str(if target == "*" { text } else { target })
  let mut valid = type_name.length() <= 100
  if valid && type_name.length() > 0 {
    if !is_gql_name_start(cu_at(type_name, 0)) {
      valid = false
    } else {
      for i = 1; i < type_name.length(); i = i + 1 {
        if !is_gql_name_cont(cu_at(type_name, i)) {
          valid = false
          break
        }
      }
    }
  }
  if valid {
    plan_ok_obj(Map([("typeName", Json::string(type_name))]))
  } else {
    plan_err(
      400,
      "use @" +
      provider_id +
      ":graphql_schema:* or @" +
      provider_id +
      ":graphql_schema:<TypeName>",
    )
  }
}

///|
pub fn graphql_format_schema_overview(
  provider_id : String,
  provider_name : String,
  schema_overview : String,
  recipes_json : String,
) -> String {
  let recipes : Array[String] = []
  match parse_json(recipes_json) {
    Some(Array(arr)) =>
      for item in arr {
        match item {
          String(s) => recipes.push("- " + s)
          _ => ()
        }
      }
    _ => ()
  }
  let recipes_block = if recipes.length() > 0 {
    "\n\nNotes & pitfalls:\n" + join_strings(recipes, "\n")
  } else {
    ""
  }
  provider_name +
  " REPL GraphQL Gateway:\n" +
  "Read:  @" +
  provider_id +
  ":graphql_read:* [select=path]\n       query { ... }\n" +
  "Plan:  @" +
  provider_id +
  ":graphql_plan:* intent=\"Why\"\n       mutation { ... }\n" +
  "Write: @" +
  provider_id +
  ":graphql_write:* digest=<sha256> intent=\"Why\"\n       mutation { ... }\n" +
  "Type:  @" +
  provider_id +
  ":graphql_schema:<TypeName> (live introspection when connected)\n" +
  quote_retrieved_text(schema_overview + recipes_block, 0)
}

///|
pub fn graphql_format_plan_summary(input_json : String) -> String {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return ""
  }
  let provider_id = j_str(m, "providerId")
  let mutation_label = j_str(m, "mutationLabel")
  let digest = j_str(m, "digest")
  let preview_body = j_str(m, "previewBody")
  let intent = j_str(m, "intent")
  let effective_intent = if intent.length() > 0 {
    intent
  } else {
    mutation_label
  }
  let query = j_str(m, "query")
  let vars_pretty = j_str(m, "varsPretty")
  let has_snapshot = j_bool(m, "hasSnapshot")
  let snapshot_cmd_json = j_str(m, "snapshotCmdJson")
  let next_cmd = if has_snapshot {
    "@" + provider_id + ":graphql_write:* " + snapshot_cmd_json
  } else {
    let vars_suffix = if vars_pretty.length() > 0 {
      "\n---\n" + vars_pretty
    } else {
      ""
    }
    "@" +
    provider_id +
    ":graphql_write:* digest=" +
    digest +
    " intent=" +
    Json::string(effective_intent).stringify() +
    "\n" +
    query +
    vars_suffix
  }
  "No mutation performed. " +
  mutation_label +
  "\ndigest " +
  digest +
  "\n" +
  quote_retrieved_text(
    "Preview:\n" + preview_body + "\n\nNext REPL command:\n" + next_cmd,
    0,
  )
}

///|
pub fn graphql_check_mutation_response(
  provider_name : String,
  root_fields_json : String,
  data_json : String,
) -> PlanResult {
  let data = match parse_json_obj(data_json) {
    Some(v) => v
    None => return plan_ok("{}")
  }
  match parse_json(root_fields_json) {
    Some(Array(roots)) =>
      for item in roots {
        match item {
          String(root) =>
            match data.get(root) {
              Some(Object(val_obj)) =>
                match val_obj.get("success") {
                  Some(True) | None => ()
                  Some(_) =>
                    return plan_err(
                      502,
                      provider_name +
                      " mutation " +
                      root +
                      " did not confirm success; inspect the resource before retrying",
                    )
                }
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  plan_ok("{}")
}

///|
pub fn graphql_validate_extract(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let provider_id = j_str(m, "providerId")
  let expected_kind = j_str(m, "expectedKind")
  let require_digest = j_bool(m, "requireDigest")
  let query = trim_str(j_str(m, "rawBodyText"))
  let operation_name = j_str(m, "operationName")
  if query.length() == 0 {
    let suffix = if expected_kind == "query" {
      "read"
    } else if require_digest {
      "write"
    } else {
      "plan"
    }
    return plan_err(
      400,
      "Write a GraphQL " +
      expected_kind +
      " on the lines following @" +
      provider_id +
      ":graphql_" +
      suffix,
    )
  }
  let cls = graphql_classify_document(query, operation_name)
  if !cls.ok {
    return cls
  }
  let cls_obj = parse_json_obj(cls.payload_json).unwrap_or(Map([]))
  if j_str(cls_obj, "kind") != expected_kind {
    return plan_err(
      400,
      if expected_kind == "query" {
        "Mutations cannot run through graphql_read; preview with graphql_plan and execute with graphql_write"
      } else {
        "Read queries run through graphql_read, not graphql_plan/graphql_write"
      },
    )
  }
  let out : Map[String, Json] = Map([
    ("query", Json::string(query)),
    ("classified", Json::object(cls_obj)),
  ])
  match m.get("snapshot") {
    None => ()
    Some(Object(snap)) => {
      let sq = match j_str_opt(snap, "query") {
        Some(s) => s
        None =>
          return plan_err(
            400,
            "snapshot must be {\"query\":\"query { ... }\",\"variables\":{...}}",
          )
      }
      let sv = match snap.get("variables") {
        None => Map([])
        Some(Object(o)) => o
        _ =>
          return plan_err(
            400,
            "snapshot must be {\"query\":\"query { ... }\",\"variables\":{...}}",
          )
      }
      let scls = graphql_classify_document(sq, "")
      if !scls.ok {
        return scls
      }
      let scls_obj = parse_json_obj(scls.payload_json).unwrap_or(Map([]))
      if j_str(scls_obj, "kind") != "query" {
        return plan_err(400, "snapshot must be a read-only GraphQL query")
      }
      out.set(
        "snapshot",
        Json::object(
          Map([
            ("query", Json::string(trim_str(sq))),
            ("variables", Json::object(sv)),
          ]),
        ),
      )
      out.set("snapshotChecked", Json::array(j_arr(scls_obj, "checked")))
    }
    Some(_) =>
      return plan_err(
        400,
        "snapshot must be {\"query\":\"query { ... }\",\"variables\":{...}}",
      )
  }
  plan_ok_obj(out)
}
