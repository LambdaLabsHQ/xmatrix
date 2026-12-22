///|
priv struct IfcTok {
  kind : String
  value : String
  line : Int
}

///|
priv struct IfcStateField {
  name : String
  level : String
  rank : Int
  ty : String
  line : Int
}

///|
priv struct IfcEffectVariant {
  name : String
  param_count : Int
  line : Int
}

///|
priv struct IfcSink {
  name : String
  level : String
  param_type : String
  return_type : String
  line : Int
}

///|
priv struct IfcReducerParam {
  name : String
  rank : Int
  ty : String
  line : Int
}

///|
priv struct IfcLetBinding {
  name : String
  has_decl : Bool
  decl_level : String
  decl_rank : Int
  decl_type : String
  expr : IfcExpr
  line : Int
}

///|
priv struct IfcRecordFieldExpr {
  name : String
  expr : IfcExpr
  line : Int
}

///|
priv enum IfcExpr {
  IntLit(String, Int)
  BoolLit(Bool, Int)
  Ident(String, Int)
  Field(String, String, Int)
  BinOp(String, IfcExpr, IfcExpr, Int)
  If(IfcExpr, IfcExpr, IfcExpr, Int)
  Call(String, Array[IfcExpr], Int)
  Record(String, Array[IfcRecordFieldExpr], Int)
}

///|
priv struct IfcReducer {
  name : String
  state_param_name : String
  state_param_type : String
  params : Array[IfcReducerParam]
  ret_state_type : String
  ret_effect_type : String
  bindings : Array[IfcLetBinding]
  result_state_expr : IfcExpr
  result_effect_expr : IfcExpr
  line : Int
}

///|
priv struct IfcProgram {
  state_name : String
  state_fields : Array[IfcStateField]
  effect_name : String
  effect_variants : Array[IfcEffectVariant]
  effect_line : Int
  reducers : Array[IfcReducer]
  sinks : Array[IfcSink]
}

///|
priv struct IfcErr {
  code : String
  message : String
  line : Int
}

///|
priv suberror IfcFail {
  IfcFail(IfcErr)
}

///|
priv struct IfcCheckedReducer {
  reducer : IfcReducer
  is_low_only : Bool
}

///|
priv struct IfcEnvEntry {
  ty : String
  rank : Int
  emits_commit : Bool
  is_state_param : Bool
  has_exact_record : Bool
  preserved_high : Map[String, Bool]
}

///|
priv struct IfcInferResult {
  ty : String
  rank : Int
  is_int_literal : Bool
  emits_commit : Bool
  preserved_field : String
  has_exact_record : Bool
  preserved_high : Map[String, Bool]
}

///|
priv struct IfcEffGen {
  kind : String
  body : String
  version : String
  settled : String
}

///|
fn ifc_level_rank(name : String) -> Int {
  if name == "L0" {
    0
  } else if name == "L1" {
    1
  } else if name == "L2" {
    2
  } else if name == "L3" {
    3
  } else {
    -1
  }
}

///|
fn ifc_rank_name(rank : Int) -> String {
  if rank == 0 {
    "L0"
  } else if rank == 1 {
    "L1"
  } else if rank == 2 {
    "L2"
  } else {
    "L3"
  }
}

///|
fn ifc_min_rank(a : Int, b : Int) -> Int {
  if a < b { a } else { b }
}

///|
fn ifc_is_impure_keyword(word : String) -> Bool {
  word == "var" ||
  word == "mut" ||
  word == "while" ||
  word == "for" ||
  word == "loop" ||
  word == "throw" ||
  word == "try" ||
  word == "catch" ||
  word == "eval" ||
  word == "async" ||
  word == "await"
}

///|
fn ifc_is_ambient_root(word : String) -> Bool {
  word == "Date" ||
  word == "Math" ||
  word == "performance" ||
  word == "crypto" ||
  word == "window" ||
  word == "document" ||
  word == "globalThis" ||
  word == "localStorage" ||
  word == "sessionStorage" ||
  word == "indexedDB" ||
  word == "fetch" ||
  word == "process" ||
  word == "console"
}

///|
fn ifc_err_json(err : IfcErr) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(false))
  obj.set("code", Json::string(err.code))
  obj.set("message", Json::string(err.message))
  obj.set("line", Json::number(err.line.to_double()))
  Json::object(obj).stringify()
}

///|
fn ifc_tokenize(source : String) -> Array[IfcTok] raise IfcFail {
  let tokens : Array[IfcTok] = []
  let n = source.length()
  let mut i = 0
  let mut line = 1
  while i < n {
    let c = source.code_unit_at(i).to_int()
    if c == 0x0A {
      line = line + 1
      i = i + 1
      continue
    }
    if is_ascii_ws(c) {
      i = i + 1
      continue
    }
    if c == 0x2F && i + 1 < n && source.code_unit_at(i + 1).to_int() == 0x2F {
      while i < n && source.code_unit_at(i).to_int() != 0x0A {
        i = i + 1
      }
      continue
    }
    if i + 1 < n {
      let two = slice_str(source, i, i + 2)
      if two == "+=" || two == "-=" || two == "++" || two == "--" {
        raise IfcFail({
          code: "IMPURE_MUTATION",
          message: "Mutable operator '" + two + "' is forbidden in pure IFC-DSL",
          line,
        })
      }
      if two == "->" ||
         two == ">=" ||
         two == "<=" ||
         two == "==" ||
         two == "!=" ||
         two == "&&" ||
         two == "||" {
        tokens.push({ kind: "op", value: two, line })
        i = i + 2
        continue
      }
    }
    if str_index_of_from("{}()[];,:|><+-=.", slice_str(source, i, i + 1), 0) >= 0 {
      tokens.push({ kind: "sym", value: slice_str(source, i, i + 1), line })
      i = i + 1
      continue
    }
    if is_ascii_digit(c) {
      let start = i
      while i < n && is_ascii_digit(source.code_unit_at(i).to_int()) {
        i = i + 1
      }
      tokens.push({ kind: "int", value: slice_str(source, start, i), line })
      continue
    }
    if is_ident_start(c) {
      let start = i
      while i < n && is_ident_part(source.code_unit_at(i).to_int()) {
        i = i + 1
      }
      let word = slice_str(source, start, i)
      if ifc_is_impure_keyword(word) {
        raise IfcFail({
          code: "IMPURE_SYNTAX",
          message: "Impure/mutable keyword '" + word + "' is forbidden in pure IFC-DSL",
          line,
        })
      }
      tokens.push({ kind: "ident", value: word, line })
      continue
    }
    raise IfcFail({
      code: "LEX_ERROR",
      message: "Unexpected character '" + slice_str(source, i, i + 1) + "'",
      line,
    })
  }
  tokens.push({ kind: "eof", value: "", line })
  tokens
}

///|
priv struct IfcParser {
  tokens : Array[IfcTok]
  mut pos : Int
}

///|
fn IfcParser::peek(self : IfcParser, offset : Int) -> IfcTok {
  let idx = self.pos + offset
  let last = self.tokens.length() - 1
  if idx >= last {
    self.tokens[last]
  } else {
    self.tokens[idx]
  }
}

///|
fn IfcParser::next(self : IfcParser) -> IfcTok {
  let t = self.peek(0)
  self.pos = self.pos + 1
  t
}

///|
fn IfcParser::expect(
  self : IfcParser,
  kind : String,
  value : String,
) -> IfcTok raise IfcFail {
  let t = self.next()
  if t.kind != kind || (value.length() > 0 && t.value != value) {
    let expected = if value.length() > 0 { "'" + value + "'" } else { kind }
    let got = if t.value.length() > 0 { t.value } else { t.kind }
    raise IfcFail({
      code: "PARSE_ERROR",
      message: "Expected " + expected + ", got '" + got + "'",
      line: t.line,
    })
  }
  t
}

///|
fn IfcParser::matches(self : IfcParser, kind : String, value : String) -> Bool {
  let t = self.peek(0)
  if t.kind == kind && (value.length() == 0 || t.value == value) {
    self.pos = self.pos + 1
    true
  } else {
    false
  }
}

///|
fn IfcParser::parse_level(self : IfcParser) -> (String, Int, Int) raise IfcFail {
  let t = self.expect("ident", "")
  let rank = ifc_level_rank(t.value)
  if rank < 0 {
    raise IfcFail({
      code: "INVALID_LEVEL",
      message: "Unknown integrity level '" + t.value + "'",
      line: t.line,
    })
  }
  let nxt = self.peek(0)
  if nxt.kind == "sym" && nxt.value == "|" {
    raise IfcFail({
      code: "UNION_LEVEL_FORBIDDEN",
      message: "Union integrity levels (like '" +
      t.value +
      " | ...') are forbidden; every level must be an atomic singleton",
      line: t.line,
    })
  }
  (t.value, rank, t.line)
}

///|
fn IfcParser::parse_lattice(self : IfcParser) -> Unit raise IfcFail {
  let start = self.expect("ident", "lattice")
  let name = (self.expect("ident", "")).value
  let _ = self.expect("sym", "=")
  let order : Array[String] = []
  let v = self.expect("ident", "")
    order.push(v.value)
  while self.matches("sym", ">") {
    let v = self.expect("ident", "")
    order.push(v.value)
  }
  let _ = self.expect("sym", ";")
  if order.length() != 4 ||
     order[0] != "L3" ||
     order[1] != "L2" ||
     order[2] != "L1" ||
     order[3] != "L0" {
    raise IfcFail({
      code: "INVALID_LATTICE",
      message: "Lattice '" +
      name +
      "' must be strictly 'L3 > L2 > L1 > L0', got '" +
      join_strs(order, " > ") +
      "'",
      line: start.line,
    })
  }
  ()
}

///|
fn IfcParser::parse_state(
  self : IfcParser,
) -> (String, Array[IfcStateField]) raise IfcFail {
  let _ = self.expect("ident", "state")
  let name = (self.expect("ident", "")).value
  let _ = self.expect("sym", "{")
  let fields : Array[IfcStateField] = []
  while !self.matches("sym", "}") {
    let (lvl_name, lvl_rank, lvl_line) = self.parse_level()
    let field_name = (self.expect("ident", "")).value
    let _ = self.expect("sym", ":")
    let type_name = (self.expect("ident", "")).value
    let _ = self.expect("sym", ";")
    fields.push({
      name: field_name,
      level: lvl_name,
      rank: lvl_rank,
      ty: type_name,
      line: lvl_line,
    })
  }
  (name, fields)
}

///|
fn IfcParser::parse_effect(
  self : IfcParser,
) -> (String, Array[IfcEffectVariant], Int) raise IfcFail {
  let start = self.expect("ident", "effect")
  let name = (self.expect("ident", "")).value
  let _ = self.expect("sym", "=")
  let variants : Array[IfcEffectVariant] = []
  while true {
    let v_tok = self.expect("ident", "")
    let mut param_count = 0
    if self.matches("sym", "(") {
      if !self.matches("sym", ")") {
        while true {
          let _ = self.expect("ident", "")
          let _ = self.expect("sym", ":")
          let _ = self.expect("ident", "")
          param_count = param_count + 1
          if !self.matches("sym", ",") {
            break
          }
        }
        let _ = self.expect("sym", ")")
      }
    }
    variants.push({ name: v_tok.value, param_count, line: v_tok.line })
    if !self.matches("sym", "|") {
      break
    }
  }
  let _ = self.expect("sym", ";")
  (name, variants, start.line)
}

///|
fn IfcParser::parse_sink(self : IfcParser) -> IfcSink raise IfcFail {
  let start = self.expect("ident", "sink")
  let name = (self.expect("ident", "")).value
  let _ = self.expect("sym", "(")
  let (lvl_name, _, _) = self.parse_level()
  let _ = self.expect("ident", "")
  let _ = self.expect("sym", ":")
  let param_type = (self.expect("ident", "")).value
  let _ = self.expect("sym", ")")
  let _ = self.expect("op", "->")
  let ret_tok = self.expect("ident", "")
  let _ = self.expect("sym", ";")
  {
    name,
    level: lvl_name,
    param_type,
    return_type: ret_tok.value,
    line: start.line,
  }
}

///|
fn IfcParser::parse_expr(
  self : IfcParser,
  allow_record : Bool,
) -> IfcExpr raise IfcFail {
  let t = self.peek(0)
  if t.kind == "ident" && t.value == "if" {
    let start = self.next()
    let cond = self.parse_expr(false)
    let _ = self.expect("sym", "{")
    let then_branch = self.parse_expr(true)
    let _ = self.expect("sym", "}")
    let _ = self.expect("ident", "else")
    let _ = self.expect("sym", "{")
    let else_branch = self.parse_expr(true)
    let _ = self.expect("sym", "}")
    return If(cond, then_branch, else_branch, start.line)
  }
  self.parse_or(allow_record)
}

///|
fn IfcParser::parse_or(
  self : IfcParser,
  allow_record : Bool,
) -> IfcExpr raise IfcFail {
  let mut left = self.parse_and(allow_record)
  while self.peek(0).kind == "op" && self.peek(0).value == "||" {
    let op = self.next()
    let right = self.parse_and(allow_record)
    left = BinOp(op.value, left, right, op.line)
  }
  left
}

///|
fn IfcParser::parse_and(
  self : IfcParser,
  allow_record : Bool,
) -> IfcExpr raise IfcFail {
  let mut left = self.parse_cmp(allow_record)
  while self.peek(0).kind == "op" && self.peek(0).value == "&&" {
    let op = self.next()
    let right = self.parse_cmp(allow_record)
    left = BinOp(op.value, left, right, op.line)
  }
  left
}

///|
fn IfcParser::parse_cmp(
  self : IfcParser,
  allow_record : Bool,
) -> IfcExpr raise IfcFail {
  let left = self.parse_add(allow_record)
  let t = self.peek(0)
  let is_cmp = (t.kind == "sym" && (t.value == ">" || t.value == "<")) ||
    (t.kind == "op" &&
    (t.value == ">=" || t.value == "<=" || t.value == "==" || t.value == "!="))
  if is_cmp {
    let _ = self.next()
    let right = self.parse_add(allow_record)
    return BinOp(t.value, left, right, t.line)
  }
  left
}

///|
fn IfcParser::parse_add(
  self : IfcParser,
  allow_record : Bool,
) -> IfcExpr raise IfcFail {
  let mut left = self.parse_primary(allow_record)
  while self.peek(0).kind == "sym" &&
        (self.peek(0).value == "+" || self.peek(0).value == "-") {
    let op = self.next()
    let right = self.parse_primary(allow_record)
    left = BinOp(op.value, left, right, op.line)
  }
  left
}

///|
fn IfcParser::parse_primary(
  self : IfcParser,
  allow_record : Bool,
) -> IfcExpr raise IfcFail {
  let t = self.peek(0)
  if t.kind == "int" {
    let _ = self.next()
    return IntLit(t.value, t.line)
  }
  if t.kind == "ident" && (t.value == "true" || t.value == "false") {
    let _ = self.next()
    return BoolLit(t.value == "true", t.line)
  }
  if t.kind == "sym" && t.value == "(" {
    let _ = self.next()
    let inner = self.parse_expr(true)
    let _ = self.expect("sym", ")")
    return inner
  }
  if t.kind == "ident" {
    let id = self.next()
    if ifc_is_ambient_root(id.value) {
      raise IfcFail({
        code: "IMPURE_AMBIENT_READ",
        message: "Ambient/impure root '" +
        id.value +
        "' is forbidden; pass external values explicitly",
        line: id.line,
      })
    }
    if allow_record &&
       id.value.length() > 0 &&
       is_ascii_upper(id.value.code_unit_at(0).to_int()) &&
       self.peek(0).kind == "sym" &&
       self.peek(0).value == "{" {
      let _ = self.next()
      let fields : Array[IfcRecordFieldExpr] = []
      while !self.matches("sym", "}") {
        let f_tok = self.expect("ident", "")
        let _ = self.expect("sym", ":")
        let val = self.parse_expr(true)
        fields.push({ name: f_tok.value, expr: val, line: f_tok.line })
        let _ = self.matches("sym", ",")
      }
      return Record(id.value, fields, id.line)
    }
    if self.peek(0).kind == "sym" && self.peek(0).value == "(" {
      let _ = self.next()
      let args : Array[IfcExpr] = []
      if !self.matches("sym", ")") {
        while true {
          let arg = self.parse_expr(true)
          args.push(arg)
          if !self.matches("sym", ",") {
            break
          }
        }
        let _ = self.expect("sym", ")")
      }
      return Call(id.value, args, id.line)
    }
    if self.peek(0).kind == "sym" && self.peek(0).value == "." {
      let _ = self.next()
      let f_tok = self.expect("ident", "")
      if self.peek(0).kind == "sym" && self.peek(0).value == "(" {
        raise IfcFail({
          code: "IMPURE_METHOD_CALL",
          message: "Method call '" +
          id.value +
          "." +
          f_tok.value +
          "(...)' is forbidden in pure IFC-DSL",
          line: f_tok.line,
        })
      }
      return Field(id.value, f_tok.value, id.line)
    }
    return Ident(id.value, id.line)
  }
  let got = if t.value.length() > 0 { t.value } else { t.kind }
  raise IfcFail({
    code: "PARSE_ERROR",
    message: "Unexpected expression token '" + got + "'",
    line: t.line,
  })
}

///|
fn IfcParser::parse_let(self : IfcParser) -> IfcLetBinding raise IfcFail {
  let start = self.expect("ident", "let")
  let name = (self.expect("ident", "")).value
  let mut has_decl = false
  let mut decl_level = ""
  let mut decl_rank = 0
  let mut decl_type = ""
  if self.matches("sym", ":") {
    let (lvl, rnk, _) = self.parse_level()
    let ty = (self.expect("ident", "")).value
    has_decl = true
    decl_level = lvl
    decl_rank = rnk
    decl_type = ty
  }
  let _ = self.expect("sym", "=")
  let expr = self.parse_expr(true)
  let _ = self.expect("sym", ";")
  { name, has_decl, decl_level, decl_rank, decl_type, expr, line: start.line }
}

///|
fn IfcParser::parse_reducer(self : IfcParser) -> IfcReducer raise IfcFail {
  let start = self.expect("ident", "pure")
  let _ = self.expect("ident", "reducer")
  let name = (self.expect("ident", "")).value
  let _ = self.expect("sym", "(")
  let state_param_name = (self.expect("ident", "")).value
  let _ = self.expect("sym", ":")
  let state_param_type = (self.expect("ident", "")).value
  let params : Array[IfcReducerParam] = []
  while self.matches("sym", ",") {
    if self.peek(0).kind == "sym" && self.peek(0).value == ")" {
      break
    }
    let (_, rnk, ln) = self.parse_level()
    let p_name = (self.expect("ident", "")).value
    let _ = self.expect("sym", ":")
    let p_type = (self.expect("ident", "")).value
    params.push({ name: p_name, rank: rnk, ty: p_type, line: ln })
  }
  let _ = self.expect("sym", ")")
  let _ = self.expect("op", "->")
  let _ = self.expect("sym", "(")
  let ret_state_type = (self.expect("ident", "")).value
  let _ = self.expect("sym", ",")
  let ret_effect_type = (self.expect("ident", "")).value
  let _ = self.expect("sym", ")")
  let _ = self.expect("sym", "{")
  let bindings : Array[IfcLetBinding] = []
  while self.peek(0).kind == "ident" && self.peek(0).value == "let" {
    let b = self.parse_let()
    bindings.push(b)
  }
  if self.peek(0).kind == "ident" &&
     (self.peek(1).value == "=" || self.peek(1).value == ".") {
    let bad = self.peek(0)
    if self.peek(1).value == "=" {
      raise IfcFail({
        code: "IMPURE_REASSIGN",
        message: "Reassignment to '" +
        bad.value +
        "' is forbidden; all bindings are immutable",
        line: bad.line,
      })
    }
    if self.peek(1).value == "." && self.peek(3).value == "=" {
      raise IfcFail({
        code: "IMPURE_FIELD_WRITE",
        message: "In-place field mutation on '" + bad.value + "' is forbidden",
        line: bad.line,
      })
    }
  }
  let _ = self.expect("sym", "(")
  let result_state_expr = self.parse_expr(true)
  let _ = self.expect("sym", ",")
  let result_effect_expr = self.parse_expr(true)
  let _ = self.expect("sym", ")")
  let _ = self.expect("sym", "}")
  {
    name,
    state_param_name,
    state_param_type,
    params,
    ret_state_type,
    ret_effect_type,
    bindings,
    result_state_expr,
    result_effect_expr,
    line: start.line,
  }
}

///|
fn IfcParser::parse_program(self : IfcParser) -> IfcProgram raise IfcFail {
  let mut has_lattice = false
  let mut has_state = false
  let mut state_name = ""
  let mut state_fields : Array[IfcStateField] = []
  let mut has_effect = false
  let mut effect_name = ""
  let mut effect_variants : Array[IfcEffectVariant] = []
  let mut effect_line = 0
  let reducers : Array[IfcReducer] = []
  let sinks : Array[IfcSink] = []

  while self.peek(0).kind != "eof" {
    let t = self.peek(0)
    if t.kind == "ident" && t.value == "lattice" {
      let _ = self.parse_lattice()
    has_lattice = true
    } else if t.kind == "ident" && t.value == "state" {
      let (sn, sf) = self.parse_state()
      has_state = true
      state_name = sn
      state_fields = sf
    } else if t.kind == "ident" && t.value == "effect" {
      let (en, ev, el) = self.parse_effect()
      has_effect = true
      effect_name = en
      effect_variants = ev
      effect_line = el
    } else if t.kind == "ident" && t.value == "pure" {
      let r = self.parse_reducer()
      reducers.push(r)
    } else if t.kind == "ident" && t.value == "reducer" {
      raise IfcFail({
        code: "MISSING_PURE",
        message: "Every reducer must be explicitly declared `pure reducer`",
        line: t.line,
      })
    } else if t.kind == "ident" && t.value == "sink" {
      let s = self.parse_sink()
      sinks.push(s)
    } else {
      raise IfcFail({
        code: "PARSE_ERROR",
        message: "Unexpected top-level token '" + t.value + "'",
        line: t.line,
      })
    }
  }

  if !has_lattice || !has_state || !has_effect {
    raise IfcFail({
      code: "INCOMPLETE_PROGRAM",
      message: "IFC-DSL program must declare lattice, state, and effect",
      line: 0,
    })
  }
  {
    state_name,
    state_fields,
    effect_name,
    effect_variants,
    effect_line,
    reducers,
    sinks,
  }
}

///|
fn ifc_is_numeric_type(t : String) -> Bool {
  t == "Int" || t == "Int64"
}

///|
fn ifc_infer_expr(
  expr : IfcExpr,
  pc_rank : Int,
  ast : IfcProgram,
  state_fields : Map[String, IfcStateField],
  env : Map[String, IfcEnvEntry],
) -> IfcInferResult raise IfcFail {
  let empty_map : Map[String, Bool] = Map([])
  match expr {
    IntLit(_, _) =>
      {
        ty: "Int",
        rank: pc_rank,
        is_int_literal: true,
        emits_commit: false,
        preserved_field: "",
        has_exact_record: false,
        preserved_high: empty_map,
      }
    BoolLit(_, _) =>
      {
        ty: "Bool",
        rank: pc_rank,
        is_int_literal: false,
        emits_commit: false,
        preserved_field: "",
        has_exact_record: false,
        preserved_high: empty_map,
      }
    Ident(name, line) => {
      if name == "NoWrite" {
        return {
          ty: ast.effect_name,
          rank: pc_rank,
          is_int_literal: false,
          emits_commit: false,
          preserved_field: "",
          has_exact_record: false,
          preserved_high: empty_map,
        }
      }
      match env.get(name) {
        None =>
          raise IfcFail({
            code: "UNBOUND_IDENT",
            message: "Unknown identifier '" + name + "'",
            line,
          })
        Some(binding) =>
          {
            ty: binding.ty,
            rank: ifc_min_rank(pc_rank, binding.rank),
            is_int_literal: false,
            emits_commit: binding.emits_commit,
            preserved_field: "",
            has_exact_record: binding.has_exact_record,
            preserved_high: binding.preserved_high,
          }
      }
    }
    Field(target_name, field_name, line) => {
      let target = match env.get(target_name) {
        Some(b) if b.ty == ast.state_name => b
        _ =>
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "Cannot read field '" +
            field_name +
            "' on '" +
            target_name +
            "'",
            line,
          })
      }
      let sf = match state_fields.get(field_name) {
        Some(f) => f
        None =>
          raise IfcFail({
            code: "UNKNOWN_FIELD",
            message: "Unknown state field '" + field_name + "'",
            line,
          })
      }
      let eff_rank = ifc_min_rank(pc_rank, ifc_min_rank(target.rank, sf.rank))
      {
        ty: sf.ty,
        rank: eff_rank,
        is_int_literal: false,
        emits_commit: false,
        preserved_field: if target.is_state_param { sf.name } else { "" },
        has_exact_record: false,
        preserved_high: empty_map,
      }
    }
    BinOp(op, left_e, right_e, line) => {
      let l = ifc_infer_expr(left_e, pc_rank, ast, state_fields, env)
      let rt = ifc_infer_expr(right_e, pc_rank, ast, state_fields, env)
      let rank = ifc_min_rank(pc_rank, ifc_min_rank(l.rank, rt.rank))
      if op == "+" || op == "-" {
        if !ifc_is_numeric_type(l.ty) || !ifc_is_numeric_type(rt.ty) {
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "Arithmetic '" + op + "' requires Int/Int64",
            line,
          })
        }
        let out_ty = if l.ty == "Int64" || rt.ty == "Int64" {
          "Int64"
        } else {
          "Int"
        }
        return {
          ty: out_ty,
          rank,
          is_int_literal: false,
          emits_commit: false,
          preserved_field: "",
          has_exact_record: false,
          preserved_high: empty_map,
        }
      }
      if op == ">" || op == "<" || op == ">=" || op == "<=" {
        if !ifc_is_numeric_type(l.ty) || !ifc_is_numeric_type(rt.ty) {
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "Ordering '" +
            op +
            "' requires Int/Int64, got '" +
            l.ty +
            "' and '" +
            rt.ty +
            "'",
            line,
          })
        }
        return {
          ty: "Bool",
          rank,
          is_int_literal: false,
          emits_commit: false,
          preserved_field: "",
          has_exact_record: false,
          preserved_high: empty_map,
        }
      }
      if op == "==" || op == "!=" {
        let eq_ok = l.ty == rt.ty ||
          (ifc_is_numeric_type(l.ty) && ifc_is_numeric_type(rt.ty))
        if !eq_ok {
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "Equality '" +
            op +
            "' type mismatch: '" +
            l.ty +
            "' vs '" +
            rt.ty +
            "'",
            line,
          })
        }
        return {
          ty: "Bool",
          rank,
          is_int_literal: false,
          emits_commit: false,
          preserved_field: "",
          has_exact_record: false,
          preserved_high: empty_map,
        }
      }
      if op == "&&" || op == "||" {
        if l.ty != "Bool" || rt.ty != "Bool" {
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "Logical '" + op + "' requires Bool",
            line,
          })
        }
        return {
          ty: "Bool",
          rank,
          is_int_literal: false,
          emits_commit: false,
          preserved_field: "",
          has_exact_record: false,
          preserved_high: empty_map,
        }
      }
      raise IfcFail({ code: "TYPE_ERROR", message: "Unknown operator '" + op + "'", line })
    }
    If(cond_e, then_e, else_e, line) => {
      let c = ifc_infer_expr(cond_e, pc_rank, ast, state_fields, env)
      if c.ty != "Bool" {
        raise IfcFail({
          code: "TYPE_ERROR",
          message: "Condition in 'if' must be Bool, got '" + c.ty + "'",
          line,
        })
      }
      let branch_pc = ifc_min_rank(pc_rank, c.rank)
      let t_res = ifc_infer_expr(then_e, branch_pc, ast, state_fields, env)
      let e_res = ifc_infer_expr(else_e, branch_pc, ast, state_fields, env)
      let compat = t_res.ty == e_res.ty ||
        (t_res.is_int_literal && ifc_is_numeric_type(e_res.ty)) ||
        (e_res.is_int_literal && ifc_is_numeric_type(t_res.ty))
      if !compat {
        raise IfcFail({
          code: "TYPE_ERROR",
          message: "Branch type mismatch: '" +
          t_res.ty +
          "' vs '" +
          e_res.ty +
          "'",
          line,
        })
      }
      let out_ty = if t_res.is_int_literal { e_res.ty } else { t_res.ty }
      let preserved : Map[String, Bool] = Map([])
      let has_exact = t_res.has_exact_record && e_res.has_exact_record
      if has_exact {
        for sf in ast.state_fields {
          if t_res.preserved_high.get(sf.name) == Some(true) &&
             e_res.preserved_high.get(sf.name) == Some(true) {
            preserved.set(sf.name, true)
          }
        }
      }
      {
        ty: out_ty,
        rank: ifc_min_rank(branch_pc, ifc_min_rank(t_res.rank, e_res.rank)),
        is_int_literal: false,
        emits_commit: t_res.emits_commit || e_res.emits_commit,
        preserved_field: "",
        has_exact_record: has_exact,
        preserved_high: preserved,
      }
    }
    Call(callee, args, line) => {
      if callee != "AtomicCommitPlan" {
        raise IfcFail({
          code: "UNKNOWN_CALL",
          message: "Call to '" +
          callee +
          "' is forbidden; only AtomicCommitPlan(...) is allowed",
          line,
        })
      }
      if args.length() != 3 {
        raise IfcFail({
          code: "SPLIT_COMMIT_FORBIDDEN",
          message: "AtomicCommitPlan requires all 3 arguments (body, version, settled)",
          line,
        })
      }
      if pc_rank < 3 {
        raise IfcFail({
          code: "IMPLICIT_FLOW_VIOLATION",
          message: "Cannot emit AtomicCommitPlan under non-L3 control-flow pc=" +
          ifc_rank_name(pc_rank) +
          " (requires L3 authored input)",
          line,
        })
      }
      let exp_types : Array[String] = ["Int64", "Int64", "Int"]
      let req_ranks : Array[Int] = [3, 2, 2]
      let mut min_arg_rank = pc_rank
      for idx = 0; idx < 3; idx = idx + 1 {
        let arg = args[idx]
        let a_res = ifc_infer_expr(arg, pc_rank, ast, state_fields, env)
        let arg_line = ifc_expr_line(arg)
        let ok = a_res.ty == exp_types[idx] ||
          (a_res.is_int_literal && ifc_is_numeric_type(exp_types[idx]))
        if !ok {
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "AtomicCommitPlan arg #" +
            (idx + 1).to_string() +
            " expects " +
            exp_types[idx] +
            ", got " +
            a_res.ty,
            line: arg_line,
          })
        }
        if a_res.rank < req_ranks[idx] {
          raise IfcFail({
            code: "REVERSE_FLOW_VIOLATION",
            message: "AtomicCommitPlan arg #" +
            (idx + 1).to_string() +
            " has integrity " +
            ifc_rank_name(a_res.rank) +
            " (requires >= " +
            ifc_rank_name(req_ranks[idx]) +
            ")",
            line: arg_line,
          })
        }
        min_arg_rank = ifc_min_rank(min_arg_rank, a_res.rank)
      }
      {
        ty: ast.effect_name,
        rank: min_arg_rank,
        is_int_literal: false,
        emits_commit: true,
        preserved_field: "",
        has_exact_record: false,
        preserved_high: empty_map,
      }
    }
    Record(type_name, fields, line) => {
      if type_name != ast.state_name {
        raise IfcFail({
          code: "TYPE_ERROR",
          message: "Unknown record type '" + type_name + "'",
          line,
        })
      }
      let seen : Map[String, Bool] = Map([])
      let preserved_high : Map[String, Bool] = Map([])
      for f in fields {
        let sf = match state_fields.get(f.name) {
          Some(v) => v
          None =>
            raise IfcFail({
              code: "UNKNOWN_FIELD",
              message: "Unknown state field '" + f.name + "'",
              line: f.line,
            })
        }
        if seen.get(f.name) == Some(true) {
          raise IfcFail({
            code: "DUPLICATE_FIELD",
            message: "Duplicate field '" + f.name + "' in record",
            line: f.line,
          })
        }
        seen.set(f.name, true)
        let v_res = ifc_infer_expr(f.expr, pc_rank, ast, state_fields, env)
        let type_ok = v_res.ty == sf.ty ||
          (v_res.is_int_literal && ifc_is_numeric_type(sf.ty))
        if !type_ok {
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "Field '" +
            f.name +
            "' expects " +
            sf.ty +
            ", got " +
            v_res.ty,
            line: f.line,
          })
        }
        let eff_rank = ifc_min_rank(pc_rank, v_res.rank)
        if eff_rank < sf.rank {
          raise IfcFail({
            code: "REVERSE_FLOW_VIOLATION",
            message: "Illegal reverse flow into '" +
            f.name +
            "' (" +
            sf.level +
            "): expression has integrity " +
            ifc_rank_name(eff_rank) +
            " (pc=" +
            ifc_rank_name(pc_rank) +
            ")",
            line: f.line,
          })
        }
        if sf.rank >= 2 && v_res.preserved_field == sf.name {
          preserved_high.set(sf.name, true)
        }
      }
      for sf in ast.state_fields {
        if seen.get(sf.name) != Some(true) {
          raise IfcFail({
            code: "MISSING_FIELD",
            message: "Record '" + type_name + "' missing field '" + sf.name + "'",
            line,
          })
        }
      }
      {
        ty: ast.state_name,
        rank: pc_rank,
        is_int_literal: false,
        emits_commit: false,
        preserved_field: "",
        has_exact_record: true,
        preserved_high,
      }
    }
  }
}

///|
fn ifc_expr_line(expr : IfcExpr) -> Int {
  match expr {
    IntLit(_, l) => l
    BoolLit(_, l) => l
    Ident(_, l) => l
    Field(_, _, l) => l
    BinOp(_, _, _, l) => l
    If(_, _, _, l) => l
    Call(_, _, l) => l
    Record(_, _, l) => l
  }
}

///|
fn ifc_typecheck_program(
  ast : IfcProgram,
) -> (Map[String, IfcStateField], Array[IfcCheckedReducer]) raise IfcFail {
  let state_fields : Map[String, IfcStateField] = Map([])
  for f in ast.state_fields {
    if state_fields.contains(f.name) {
      raise IfcFail({
        code: "DUPLICATE_FIELD",
        message: "Duplicate state field '" + f.name + "'",
        line: f.line,
      })
    }
    state_fields.set(f.name, f)
  }

  let mut atomic_ok = false
  for v in ast.effect_variants {
    if v.name == "AtomicCommitPlan" && v.param_count == 3 {
      atomic_ok = true
    } else if v.name != "AtomicCommitPlan" && v.name != "NoWrite" {
      raise IfcFail({
        code: "SPLIT_EFFECT_FORBIDDEN",
        message: "Forbidden effect variant '" +
        v.name +
        "': only indivisible AtomicCommitPlan and NoWrite are allowed",
        line: v.line,
      })
    }
  }
  if !atomic_ok {
    raise IfcFail({
      code: "SPLIT_COMMIT_FORBIDDEN",
      message: "Effect must declare indivisible AtomicCommitPlan(next_body_hash, next_version, next_settled_count)",
      line: ast.effect_line,
    })
  }

  for s in ast.sinks {
    if s.return_type != "Void" {
      raise IfcFail({
        code: "NON_VOID_SINK",
        message: "Render sink '" +
        s.name +
        "' must return 'Void', got '" +
        s.return_type +
        "'",
        line: s.line,
      })
    }
    if s.param_type != "Int" &&
       s.param_type != "Int64" &&
       s.param_type != "Bool" &&
       s.param_type != ast.state_name {
      raise IfcFail({
        code: "TYPE_ERROR",
        message: "Render sink '" +
        s.name +
        "' has invalid parameter type '" +
        s.param_type +
        "'",
        line: s.line,
      })
    }
    if s.level.length() > 0 && ifc_level_rank(s.level) < 0 {
      raise IfcFail({
        code: "TYPE_ERROR",
        message: "Render sink '" +
        s.name +
        "' has unknown integrity level '" +
        s.level +
        "'",
        line: s.line,
      })
    }
  }

  let checked : Array[IfcCheckedReducer] = []
  for r in ast.reducers {
    if r.state_param_type != ast.state_name || r.ret_state_type != ast.state_name {
      raise IfcFail({
        code: "TYPE_ERROR",
        message: "Reducer '" + r.name + "' state type mismatch",
        line: r.line,
      })
    }
    if r.ret_effect_type != ast.effect_name {
      raise IfcFail({
        code: "TYPE_ERROR",
        message: "Reducer '" + r.name + "' effect type mismatch",
        line: r.line,
      })
    }
    let env : Map[String, IfcEnvEntry] = Map([])
    env.set(r.state_param_name, {
      ty: ast.state_name,
      rank: 3,
      emits_commit: false,
      is_state_param: true,
      has_exact_record: false,
      preserved_high: Map([]),
    })
    let mut max_param_rank = 0
    for p in r.params {
      if env.contains(p.name) {
        raise IfcFail({
          code: "DUPLICATE_PARAM",
          message: "Duplicate parameter '" + p.name + "'",
          line: p.line,
        })
      }
      env.set(p.name, {
        ty: p.ty,
        rank: p.rank,
        emits_commit: false,
        is_state_param: false,
        has_exact_record: false,
        preserved_high: Map([]),
      })
      if p.rank > max_param_rank {
        max_param_rank = p.rank
      }
    }

    for b in r.bindings {
      if env.contains(b.name) {
        raise IfcFail({
          code: "IMPURE_SHADOW",
          message: "Duplicate binding '" +
          b.name +
          "' in reducer '" +
          r.name +
          "'",
          line: b.line,
        })
      }
      let res = ifc_infer_expr(b.expr, 3, ast, state_fields, env)
      if b.has_decl {
        if res.rank < b.decl_rank {
          raise IfcFail({
            code: "REVERSE_FLOW_VIOLATION",
            message: "Binding '" +
            b.name +
            "' declared " +
            b.decl_level +
            " cannot receive " +
            ifc_rank_name(res.rank) +
            " value",
            line: b.line,
          })
        }
        let type_ok = res.ty == b.decl_type ||
          (res.is_int_literal && ifc_is_numeric_type(b.decl_type))
        if !type_ok {
          raise IfcFail({
            code: "TYPE_ERROR",
            message: "Binding '" +
            b.name +
            "' declared " +
            b.decl_type +
            ", got " +
            res.ty,
            line: b.line,
          })
        }
        env.set(b.name, {
          ty: b.decl_type,
          rank: b.decl_rank,
          emits_commit: res.emits_commit,
          is_state_param: false,
          has_exact_record: res.has_exact_record,
          preserved_high: res.preserved_high,
        })
      } else {
        env.set(b.name, {
          ty: res.ty,
          rank: res.rank,
          emits_commit: res.emits_commit,
          is_state_param: false,
          has_exact_record: res.has_exact_record,
          preserved_high: res.preserved_high,
        })
      }
    }

    let state_out = ifc_infer_expr(r.result_state_expr, 3, ast, state_fields, env)
    let effect_out = ifc_infer_expr(r.result_effect_expr, 3, ast, state_fields, env)
    if state_out.ty != ast.state_name {
      raise IfcFail({
        code: "TYPE_ERROR",
        message: "Reducer '" + r.name + "' must return " + ast.state_name,
        line: r.line,
      })
    }
    if effect_out.ty != ast.effect_name {
      raise IfcFail({
        code: "TYPE_ERROR",
        message: "Reducer '" + r.name + "' must return " + ast.effect_name,
        line: r.line,
      })
    }
    let is_direct_state = match r.result_state_expr {
      Ident(n, _) => n == r.state_param_name
      _ => false
    }
    if !is_direct_state && !state_out.has_exact_record {
      raise IfcFail({
        code: "REVERSE_FLOW_VIOLATION",
        message: "Reducer '" +
        r.name +
        "' cannot return an unverified whole '" +
        ast.state_name +
        "' record (rank " +
        ifc_rank_name(state_out.rank) +
        "); construct '" +
        ast.state_name +
        " { ... }' explicitly so every field is checked",
        line: r.line,
      })
    }
    if !is_direct_state && state_out.rank < 3 {
      raise IfcFail({
        code: "REVERSE_FLOW_VIOLATION",
        message: "Reducer '" +
        r.name +
        "' state result has integrity " +
        ifc_rank_name(state_out.rank) +
        " < L3",
        line: r.line,
      })
    }
    if max_param_rank < 3 && effect_out.emits_commit {
      raise IfcFail({
        code: "CHECKPOINT_WRITE_FORBIDDEN",
        message: "Reducer '" +
        r.name +
        "' (max input " +
        ifc_rank_name(max_param_rank) +
        ") cannot emit AtomicCommitPlan; only L3 authored reducers may emit body write plans",
        line: r.line,
      })
    }
    let is_low_only = max_param_rank <= 1
    if is_low_only {
      if !is_direct_state {
        for sf in ast.state_fields {
          if sf.rank >= 2 && state_out.preserved_high.get(sf.name) != Some(true) {
            raise IfcFail({
              code: "NON_INTERFERENCE_VIOLATION",
              message: "Low-integrity reducer '" +
              r.name +
              "' must preserve high field '" +
              sf.name +
              "' (" +
              sf.level +
              ") identically",
              line: r.line,
            })
          }
        }
      }
    }
    checked.push({ reducer: r, is_low_only })
  }
  (state_fields, checked)
}

///|
fn ifc_infer_field_type(
  expr : IfcExpr,
  state_fields : Map[String, IfcStateField],
  local_types : Map[String, String],
) -> String {
  match expr {
    Field(_, field_name, _) =>
      match state_fields.get(field_name) {
        Some(f) => f.ty
        None => "Int"
      }
    Ident(name, _) =>
      match local_types.get(name) {
        Some(t) => t
        None => "Int"
      }
    BinOp(_, left, right, _) => {
      let lt = ifc_infer_field_type(left, state_fields, local_types)
      if lt == "Int64" {
        "Int64"
      } else {
        ifc_infer_field_type(right, state_fields, local_types)
      }
    }
    _ => "Int"
  }
}

///|
fn ifc_emit_expr(
  expr : IfcExpr,
  state_fields : Map[String, IfcStateField],
  local_types : Map[String, String],
  target_type : String,
) -> String {
  match expr {
    IntLit(val, _) => if target_type == "Int64" { val + "L" } else { val }
    BoolLit(val, _) => if val { "true" } else { "false" }
    Ident(name, _) => name
    Field(target, field, _) => target + "." + field
    BinOp(op, left, right, _) => {
      let num_type = if target_type == "Int64" ||
                        ifc_infer_field_type(left, state_fields, local_types) ==
                        "Int64" ||
                        ifc_infer_field_type(right, state_fields, local_types) ==
                        "Int64" {
        "Int64"
      } else {
        "Int"
      }
      let operand_type = if op == "&&" || op == "||" { "Bool" } else { num_type }
      "(" +
      ifc_emit_expr(left, state_fields, local_types, operand_type) +
      " " +
      op +
      " " +
      ifc_emit_expr(right, state_fields, local_types, operand_type) +
      ")"
    }
    If(cond, then_b, else_b, _) =>
      "if " +
      ifc_emit_expr(cond, state_fields, local_types, "Bool") +
      " { " +
      ifc_emit_expr(then_b, state_fields, local_types, target_type) +
      " } else { " +
      ifc_emit_expr(else_b, state_fields, local_types, target_type) +
      " }"
    Record(_, fields, _) => {
      let parts : Array[String] = []
      for f in fields {
        let fty = match state_fields.get(f.name) {
          Some(sf) => sf.ty
          None => ""
        }
        parts.push(
          f.name + ": " + ifc_emit_expr(f.expr, state_fields, local_types, fty),
        )
      }
      "{\n    " + join_strs(parts, ",\n    ") + ",\n  }"
    }
    Call(_, _, _) => ""
  }
}

///|
fn ifc_emit_effect(
  expr : IfcExpr,
  state_fields : Map[String, IfcStateField],
  local_types : Map[String, String],
) -> IfcEffGen {
  match expr {
    Ident(name, _) if name == "NoWrite" =>
      { kind: "0", body: "0L", version: "0L", settled: "0" }
    Call(callee, args, _) if callee == "AtomicCommitPlan" && args.length() == 3 =>
      {
        kind: "1",
        body: ifc_emit_expr(args[0], state_fields, local_types, "Int64"),
        version: ifc_emit_expr(args[1], state_fields, local_types, "Int64"),
        settled: ifc_emit_expr(args[2], state_fields, local_types, "Int"),
      }
    If(cond, then_b, else_b, _) => {
      let c = ifc_emit_expr(cond, state_fields, local_types, "Bool")
      let t = ifc_emit_effect(then_b, state_fields, local_types)
      let e = ifc_emit_effect(else_b, state_fields, local_types)
      {
        kind: "if " + c + " { " + t.kind + " } else { " + e.kind + " }",
        body: "if " + c + " { " + t.body + " } else { " + e.body + " }",
        version: "if " + c + " { " + t.version + " } else { " + e.version + " }",
        settled: "if " + c + " { " + t.settled + " } else { " + e.settled + " }",
      }
    }
    _ => { kind: "0", body: "0L", version: "0L", settled: "0" }
  }
}

///|
fn ifc_inline_bindings(
  expr : IfcExpr,
  binding_map : Map[String, IfcExpr],
) -> IfcExpr {
  match expr {
    Ident(name, _) =>
      match binding_map.get(name) {
        Some(bound) => ifc_inline_bindings(bound, binding_map)
        None => expr
      }
    BinOp(op, l, r, line) =>
      BinOp(
        op,
        ifc_inline_bindings(l, binding_map),
        ifc_inline_bindings(r, binding_map),
        line,
      )
    If(c, t, e, line) =>
      If(
        ifc_inline_bindings(c, binding_map),
        ifc_inline_bindings(t, binding_map),
        ifc_inline_bindings(e, binding_map),
        line,
      )
    Call(callee, args, line) => {
      let next_args : Array[IfcExpr] = []
      for a in args {
        next_args.push(ifc_inline_bindings(a, binding_map))
      }
      Call(callee, next_args, line)
    }
    Record(tname, fields, line) => {
      let next_fields : Array[IfcRecordFieldExpr] = []
      for f in fields {
        next_fields.push({
          name: f.name,
          expr: ifc_inline_bindings(f.expr, binding_map),
          line: f.line,
        })
      }
      Record(tname, next_fields, line)
    }
    _ => expr
  }
}

///|
fn ifc_has_arithmetic(expr : IfcExpr) -> Bool {
  match expr {
    BinOp(op, l, r, _) =>
      op == "+" || op == "-" || ifc_has_arithmetic(l) || ifc_has_arithmetic(r)
    If(c, t, e, _) =>
      ifc_has_arithmetic(c) || ifc_has_arithmetic(t) || ifc_has_arithmetic(e)
    Record(_, fields, _) => {
      for f in fields {
        if ifc_has_arithmetic(f.expr) {
          return true
        }
      }
      false
    }
    Call(_, args, _) => {
      for a in args {
        if ifc_has_arithmetic(a) {
          return true
        }
      }
      false
    }
    _ => false
  }
}

///|
fn ifc_high_eq(
  high_fields : Array[IfcStateField],
  a : String,
  b : String,
) -> String {
  let parts : Array[String] = []
  for f in high_fields {
    parts.push(a + "." + f.name + " == " + b + "." + f.name)
  }
  join_strs(parts, " && ")
}

///|
fn ifc_generate_moonbit(
  ast : IfcProgram,
  state_fields : Map[String, IfcStateField],
  checked_reducers : Array[IfcCheckedReducer],
) -> String {
  let lines : Array[String] = []
  lines.push(
    "// Generated from packages/core-mbt/ifc/unidirectional_doc.ifc via `node scripts/compile-ifc-dsl.mjs --write`. Do not edit by hand.",
  )
  lines.push("//")
  lines.push("// Pure, total, IFC-checked Unidirectional Document Kernel.")
  lines.push(
    "// Every reducer is statically checked against `L3 > L2 > L1 > L0` (explicit + implicit `pc` flow)",
  )
  lines.push(
    "// AND formally verified by Z3 (`moon prove --deny-warn`) for Goguen-Meseguer non-interference.",
  )
  lines.push("")

  lines.push("///|")
  lines.push("pub(all) struct IfcDocState {")
  for f in ast.state_fields {
    lines.push("  " + f.name + " : " + f.ty)
  }
  lines.push("}")
  lines.push("")

  lines.push("///|")
  lines.push(
    "/// Indivisible write plan output (`write_plan_kind`: 0 = NoWrite, 1 = AtomicCommitPlan).",
  )
  lines.push("pub(all) struct IfcStepOutcome {")
  lines.push("  next : IfcDocState")
  lines.push("  write_plan_kind : Int")
  lines.push("  plan_body_hash : Int64")
  lines.push("  plan_version : Int64")
  lines.push("  plan_settled_count : Int")
  lines.push("}")
  lines.push("")

  let high_fields : Array[IfcStateField] = []
  for f in ast.state_fields {
    if f.rank >= 2 {
      high_fields.push(f)
    }
  }

  for cr in checked_reducers {
    let r = cr.reducer
    let local_types : Map[String, String] = Map([])
    for p in r.params {
      local_types.set(p.name, p.ty)
    }
    let binding_map : Map[String, IfcExpr] = Map([])
    for b in r.bindings {
      binding_map.set(b.name, b.expr)
      if b.has_decl {
        local_types.set(b.name, b.decl_type)
      }
    }

    let inlined_state = ifc_inline_bindings(r.result_state_expr, binding_map)
    let inlined_effect = ifc_inline_bindings(r.result_effect_expr, binding_map)
    let eff_spec = ifc_emit_effect(inlined_effect, state_fields, local_types)
    let needs_bounds = ifc_has_arithmetic(inlined_state) ||
      ifc_has_arithmetic(inlined_effect)

    let fn_name = "ifc_dsl_" + r.name
    lines.push("///|")
    lines.push("#export_name(\"" + fn_name + "\")")
    lines.push("pub fn " + fn_name + "(")
    lines.push("  " + r.state_param_name + " : IfcDocState,")
    for p in r.params {
      lines.push("  " + p.name + " : " + p.ty + ",")
    }
    lines.push(") -> IfcStepOutcome where {")

    if needs_bounds {
      let bound_clauses : Array[String] = []
      for f in ast.state_fields {
        if f.ty == "Int64" {
          bound_clauses.push(
            r.state_param_name +
            "." +
            f.name +
            " >= 0L && " +
            r.state_param_name +
            "." +
            f.name +
            " < 9007199254740990L",
          )
        } else if f.ty == "Int" {
          bound_clauses.push(
            r.state_param_name +
            "." +
            f.name +
            " >= 0 && " +
            r.state_param_name +
            "." +
            f.name +
            " < 1000000000",
          )
        }
      }
      for p in r.params {
        if p.ty == "Int" {
          bound_clauses.push(p.name + " >= 0 && " + p.name + " < 1000000000")
        } else if p.ty == "Int64" {
          bound_clauses.push(
            p.name + " >= 0L && " + p.name + " < 9007199254740990L",
          )
        }
      }
      lines.push("  proof_require: " + join_strs(bound_clauses, " && ") + ",")
    }

    if cr.is_low_only {
      let eq_clauses = ifc_high_eq(high_fields, "out.next", r.state_param_name)
      lines.push(
        "  proof_ensure: out => out.write_plan_kind == 0 && out.plan_body_hash == 0L && out.plan_version == 0L && out.plan_settled_count == 0 && " +
        eq_clauses +
        ",",
      )
    } else {
      let field_ensures : Array[String] = []
      match inlined_state {
        Record(_, rec_fields, _) =>
          for f in rec_fields {
            match state_fields.get(f.name) {
              Some(sf) if sf.rank >= 2 =>
                field_ensures.push(
                  "out.next." +
                  f.name +
                  " == (" +
                  ifc_emit_expr(f.expr, state_fields, local_types, sf.ty) +
                  ")",
                )
              _ => ()
            }
          }
        _ =>
          for sf in high_fields {
            field_ensures.push(
              "out.next." + sf.name + " == " + r.state_param_name + "." + sf.name,
            )
          }
      }
      lines.push("  proof_ensure: out => " + join_strs(field_ensures, " && ") + ",")
      lines.push(
        "  proof_ensure: out => out.write_plan_kind == (" +
        eff_spec.kind +
        ") && out.plan_body_hash == (" +
        eff_spec.body +
        ") && out.plan_version == (" +
        eff_spec.version +
        ") && out.plan_settled_count == (" +
        eff_spec.settled +
        "),",
      )
    }

    lines.push("} {")

    let untyped_map : Map[String, IfcExpr] = Map([])
    for b in r.bindings {
      if b.has_decl {
        let rhs = ifc_inline_bindings(b.expr, untyped_map)
        lines.push(
          "  let " +
          b.name +
          " : " +
          b.decl_type +
          " = " +
          ifc_emit_expr(rhs, state_fields, local_types, b.decl_type),
        )
      } else {
        untyped_map.set(b.name, ifc_inline_bindings(b.expr, untyped_map))
      }
    }
    let state_expr = ifc_inline_bindings(r.result_state_expr, untyped_map)
    let effect_expr = ifc_inline_bindings(r.result_effect_expr, untyped_map)
    lines.push(
      "  let next : IfcDocState = " +
      ifc_emit_expr(state_expr, state_fields, local_types, ast.state_name),
    )
    let eff = ifc_emit_effect(effect_expr, state_fields, local_types)
    lines.push("  {")
    lines.push("    next,")
    lines.push("    write_plan_kind: " + eff.kind + ",")
    lines.push("    plan_body_hash: " + eff.body + ",")
    lines.push("    plan_version: " + eff.version + ",")
    lines.push("    plan_settled_count: " + eff.settled + ",")
    lines.push("  }")
    lines.push("}")
    lines.push("")

    let ni_fn_name = "ifc_dsl_ni_" + r.name + "_holds"
    let high_params : Array[IfcReducerParam] = []
    let low_params : Array[IfcReducerParam] = []
    for p in r.params {
      if p.rank >= 2 {
        high_params.push(p)
      } else {
        low_params.push(p)
      }
    }
    let ni_params : Array[String] = ["s1 : IfcDocState", "s2 : IfcDocState"]
    for p in high_params {
      ni_params.push(p.name + " : " + p.ty)
    }
    for p in low_params {
      ni_params.push(p.name + "_a : " + p.ty)
    }
    for p in low_params {
      ni_params.push(p.name + "_b : " + p.ty)
    }
    let call_args1 : Array[String] = ["s1"]
    let call_args2 : Array[String] = ["s2"]
    for p in r.params {
      if p.rank >= 2 {
        call_args1.push(p.name)
        call_args2.push(p.name)
      } else {
        call_args1.push(p.name + "_a")
        call_args2.push(p.name + "_b")
      }
    }
    let ni_reqs : Array[String] = [ifc_high_eq(high_fields, "s1", "s2")]
    if needs_bounds {
      for s_name in ["s1", "s2"] {
        for f in ast.state_fields {
          if f.ty == "Int" {
            ni_reqs.push(
              s_name + "." + f.name + " >= 0 && " + s_name + "." + f.name + " < 1000000000",
            )
          } else if f.ty == "Int64" {
            ni_reqs.push(
              s_name +
              "." +
              f.name +
              " >= 0L && " +
              s_name +
              "." +
              f.name +
              " < 9007199254740990L",
            )
          }
        }
      }
      for p in high_params {
        if p.ty == "Int" {
          ni_reqs.push(p.name + " >= 0 && " + p.name + " < 1000000000")
        } else if p.ty == "Int64" {
          ni_reqs.push(p.name + " >= 0L && " + p.name + " < 9007199254740990L")
        }
      }
      for p in low_params {
        for suf in ["_a", "_b"] {
          if p.ty == "Int" {
            ni_reqs.push(
              p.name + suf + " >= 0 && " + p.name + suf + " < 1000000000",
            )
          } else if p.ty == "Int64" {
            ni_reqs.push(
              p.name + suf + " >= 0L && " + p.name + suf + " < 9007199254740990L",
            )
          }
        }
      }
    }

    lines.push("///|")
    lines.push(
      "/// Auto-generated Z3 Goguen-Meseguer Non-Interference Lemma for '" +
      r.name +
      "':",
    )
    lines.push(
      "/// identical high inputs on any two high-equivalent states (with arbitrary differing low",
    )
    lines.push(
      "/// state fields and low inputs) preserve high-equivalence and emit identical WritePlans.",
    )
    lines.push("#export_name(\"" + ni_fn_name + "\")")
    lines.push("pub fn " + ni_fn_name + "(")
    for np in ni_params {
      lines.push("  " + np + ",")
    }
    lines.push(") -> Bool where {")
    lines.push("  proof_require: " + join_strs(ni_reqs, " && ") + ",")
    lines.push("  proof_ensure: ok => ok == true,")
    lines.push("} {")
    lines.push(
      "  let o1 = " + fn_name + "(" + join_strs(call_args1, ", ") + ")",
    )
    lines.push(
      "  let o2 = " + fn_name + "(" + join_strs(call_args2, ", ") + ")",
    )
    lines.push(
      "  " +
      ifc_high_eq(high_fields, "o1.next", "o2.next") +
      " && o1.write_plan_kind == o2.write_plan_kind && o1.plan_body_hash == o2.plan_body_hash && o1.plan_version == o2.plan_version && o1.plan_settled_count == o2.plan_settled_count",
    )
    lines.push("}")
    lines.push("")
  }

  join_strs(lines, "\n")
}

///|
pub fn compile_ifc_dsl_json(source : String) -> String {
  try {
    let tokens = ifc_tokenize(source)
    let parser : IfcParser = { tokens, pos: 0 }
    let ast = parser.parse_program()
    let (state_fields, checked) = ifc_typecheck_program(ast)
    let moonbit = ifc_generate_moonbit(ast, state_fields, checked)
    let out : Map[String, Json] = Map([])
    out.set("ok", Json::boolean(true))
    out.set("moonbit", Json::string(moonbit))
    out.set("stateName", Json::string(ast.state_name))
    out.set("reducerCount", Json::number(checked.length().to_double()))
    Json::object(out).stringify()
  } catch {
    IfcFail(e) => ifc_err_json(e)
  }
}
