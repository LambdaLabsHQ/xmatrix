///|
pub(all) struct RawMdNode {
  node_type : String
  value : String
  children : FixedArray[RawMdNode]
  depth : Int
  ordered : Bool
  start : Int
  spread : Bool
  checked_state : Int // 0 = null/unset, 1 = false, 2 = true
  lang : String
  meta : String
  url : String
  title : String?
  alt : String
  align : FixedArray[String]
  identifier : String
  math_raw : String?
  has_pos : Bool
  pos_start : Int
  pos_end : Int
  orig_idx : Int
}

///|
pub(all) struct RawPageMark {
  mark_type : String
  has_attrs : Bool
  href : String
  title : String?
}

///|
pub(all) struct RawPageJsonNode {
  node_type : String
  has_text : Bool
  text : String
  has_content : Bool
  content : FixedArray[RawPageJsonNode]
  marks : FixedArray[RawPageMark]
  has_span : Bool
  span_start : Int
  span_end : Int
  // Attr fields (only relevant per node_type):
  level : Int
  language : String
  order : Int
  tight : Bool
  checked_state : Int // 0 = null, 1 = false, 2 = true
  align : String // "" = null, else "left"|"right"|"center"
  src : String
  alt : String
  title : String?
  source : String
}

///|
pub(all) struct RawSourceEvent {
  is_atom : Bool
  orig_idx : Int
  text : String
  fenced : Bool
}

///|
pub(all) struct PageAstBuildResult {
  doc : RawPageJsonNode
  source_events : FixedArray[RawSourceEvent]
}

///|
fn is_plain_fast_syntax_code(c : Int) -> Bool {
  c == 42 || // *
  c == 95 || // _
  c == 96 || // `
  c == 126 || // ~
  c == 36 || // $
  c == 91 || // [
  c == 93 || // ]
  c == 33 || // !
  c == 60 || // <
  c == 62 || // >
  c == 38 || // &
  c == 92 || // \
  c == 124 || // |
  c == 58 || // :
  c == 64 // @
}

///|
fn is_plain_fast_bmp_safe(c : Int) -> Bool {
  if c >= 0x20 && c <= 0x7E {
    return true
  }
  if c < 0xA1 {
    return false
  }
  // CJK Unified Ideographs + common East Asian & Latin blocks fast path
  if c >= 0x4E00 && c <= 0x9FFF {
    return true
  }
  if c >= 0x3001 && c <= 0x30FF {
    return true
  }
  if c >= 0xAC00 && c <= 0xD7A3 {
    return true
  }
  if c >= 0xFF01 && c <= 0xFF60 {
    return true
  }
  if c >= 0x00A1 && c <= 0x024F {
    return c != 0x00AD
  }
  if c >= 0x2010 && c <= 0x2027 {
    return true
  }
  if c >= 0x2030 && c <= 0x205E {
    return true
  }
  if c >= 0x2100 && c <= 0x27BF {
    return true
  }
  if c >= 0x3400 && c <= 0x4DBF {
    return true
  }
  if c >= 0xF900 && c <= 0xFAFF {
    return true
  }
  if c >= 0xFE30 && c <= 0xFE6F {
    return true
  }
  if c >= 0xFF61 && c <= 0xFF9F {
    return true
  }
  if c >= 0xFFE0 && c <= 0xFFEE {
    return true
  }
  false
}

///|
fn is_plain_fast_astral_safe(cp : Int) -> Bool {
  (cp >= 0x1F300 && cp <= 0x1FAFF) ||
  (cp >= 0x20000 && cp <= 0x2FA1F) ||
  (cp >= 0x1D400 && cp <= 0x1D7FF)
}

///|
#export_name("canBuildPlainParagraphFast")
pub fn can_build_plain_paragraph_fast(markdown : String) -> Bool {
  let len = markdown.length()
  if len == 0 {
    return true
  }
  let first = markdown.code_unit_at(0).to_int()
  let last = markdown.code_unit_at(len - 1).to_int()
  if first <= 32 || last <= 32 {
    return false
  }
  // Check leading markdown block markers: # > - + =
  if first == 35 || first == 62 || first == 45 || first == 43 || first == 61 {
    return false
  }
  // Check leading ordered list marker: ^\d+[.)](?:\s|$)
  if is_ascii_digit(first) {
    let mut d = 1
    while d < len && is_ascii_digit(markdown.code_unit_at(d).to_int()) {
      d = d + 1
    }
    if d < len {
      let sep = markdown.code_unit_at(d).to_int()
      if sep == 46 || sep == 41 {
        if d + 1 == len || is_js_ws_code(markdown.code_unit_at(d + 1).to_int()) {
          return false
        }
      }
    }
  }
  let mut i = 0
  while i < len {
    let c = markdown.code_unit_at(i).to_int()
    if c < 0x80 {
      if c < 0x20 || c == 0x7F || is_plain_fast_syntax_code(c) {
        return false
      }
      if (c == 119 || c == 87) &&
        i + 3 < len &&
        to_ascii_lower(markdown.code_unit_at(i + 1).to_int()) == 119 &&
        to_ascii_lower(markdown.code_unit_at(i + 2).to_int()) == 119 &&
        markdown.code_unit_at(i + 3).to_int() == 46 {
        return false
      }
      i = i + 1
    } else if c >= 0xD800 && c <= 0xDBFF {
      if i + 1 >= len {
        return false
      }
      let lo = markdown.code_unit_at(i + 1).to_int()
      if lo < 0xDC00 || lo > 0xDFFF {
        return false
      }
      let cp = 0x10000 + ((c - 0xD800) << 10) + (lo - 0xDC00)
      if !is_plain_fast_astral_safe(cp) {
        return false
      }
      i = i + 2
    } else if c >= 0xDC00 && c <= 0xDFFF {
      return false
    } else {
      if !is_plain_fast_bmp_safe(c) {
        return false
      }
      i = i + 1
    }
  }
  true
}

///|
#export_name("normalizeLineEndings")
pub fn normalize_line_endings(markdown : String) -> String {
  normalize_crlf(markdown)
}

///|
let empty_nodes : FixedArray[RawPageJsonNode] = []

///|
let empty_marks : FixedArray[RawPageMark] = []

///|
fn make_node(
  node_type : String,
  has_text~ : Bool = false,
  text~ : String = "",
  has_content~ : Bool = false,
  content~ : FixedArray[RawPageJsonNode] = empty_nodes,
  marks~ : FixedArray[RawPageMark] = empty_marks,
  has_span~ : Bool = false,
  span_start~ : Int = 0,
  span_end~ : Int = 0,
  level~ : Int = 1,
  language~ : String = "",
  order~ : Int = 1,
  tight~ : Bool = true,
  checked_state~ : Int = 0,
  align~ : String = "",
  src~ : String = "",
  alt~ : String = "",
  title~ : String? = None,
  source~ : String = "",
) -> RawPageJsonNode {
  {
    node_type,
    has_text,
    text,
    has_content,
    content,
    marks,
    has_span,
    span_start,
    span_end,
    level,
    language,
    order,
    tight,
    checked_state,
    align,
    src,
    alt,
    title,
    source,
  }
}

///|
fn compute_span(node : RawMdNode, include_spans : Bool) -> (Bool, Int, Int) {
  if !include_spans || !node.has_pos || node.pos_end < node.pos_start {
    (false, 0, 0)
  } else {
    (true, node.pos_start, node.pos_end)
  }
}

///|
fn source_slice(markdown : String, node : RawMdNode) -> String {
  if node.has_pos {
    let n = markdown.length()
    let s = if node.pos_start < 0 {
      0
    } else if node.pos_start > n {
      n
    } else {
      node.pos_start
    }
    let e = if node.pos_end < s {
      s
    } else if node.pos_end > n {
      n
    } else {
      node.pos_end
    }
    markdown.unsafe_substring(start=s, end=e)
  } else {
    node.value
  }
}

///|
fn add_mark(
  marks : FixedArray[RawPageMark],
  next : RawPageMark,
) -> FixedArray[RawPageMark] {
  let mut found = false
  for i = 0; i < marks.length(); i = i + 1 {
    if marks[i].mark_type == next.mark_type {
      found = true
      break
    }
  }
  let out : Array[RawPageMark] = []
  if found {
    if next.mark_type == "link" {
      for i = 0; i < marks.length(); i = i + 1 {
        if marks[i].mark_type != "link" {
          out.push(marks[i])
        }
      }
      out.push(next)
    } else {
      for i = 0; i < marks.length(); i = i + 1 {
        out.push(marks[i])
      }
    }
  } else {
    for i = 0; i < marks.length(); i = i + 1 {
      out.push(marks[i])
    }
    out.push(next)
  }
  FixedArray::from_array(out)
}

///|
fn replace_newlines_with_space(s : String) -> String {
  if index_of_code_unit(s, 10, 0) < 0 {
    return s
  }
  let sb = StringBuilder()
  let n = s.length()
  let mut emit_from = 0
  let mut i = 0
  while i < n {
    if s.code_unit_at(i).to_int() == 10 {
      if i > emit_from {
        sb.write_string(s.unsafe_substring(start=emit_from, end=i))
      }
      sb.write_char(' ')
      emit_from = i + 1
    }
    i = i + 1
  }
  if emit_from < n {
    sb.write_string(s.unsafe_substring(start=emit_from, end=n))
  }
  sb.to_string()
}

///|
priv struct AstCtx {
  markdown : String
  definitions : Map[String, RawMdNode]
  include_spans : Bool
  collect_source_events : Bool
  source_events : Array[RawSourceEvent]
}

///|
fn record_source_text(
  ctx : AstCtx,
  node : RawMdNode,
  text : String,
  fenced : Bool,
) -> Unit {
  if ctx.collect_source_events {
    ctx.source_events.push({
      is_atom: false,
      orig_idx: node.orig_idx,
      text,
      fenced,
    })
  }
}

///|
fn record_source_atom(ctx : AstCtx, node : RawMdNode) -> Unit {
  if ctx.collect_source_events {
    ctx.source_events.push({
      is_atom: true,
      orig_idx: node.orig_idx,
      text: "",
      fenced: false,
    })
  }
}

///|
fn collect_definitions(
  node : RawMdNode,
  into : Map[String, RawMdNode],
) -> Unit {
  if node.node_type == "definition" &&
    node.identifier.length() > 0 &&
    !into.contains(node.identifier) {
    into.set(node.identifier, node)
  }
  for i = 0; i < node.children.length(); i = i + 1 {
    collect_definitions(node.children[i], into)
  }
}

///|
fn inlines_from(
  ctx : AstCtx,
  nodes : FixedArray[RawMdNode],
  marks : FixedArray[RawPageMark],
) -> FixedArray[RawPageJsonNode] {
  let out : Array[RawPageJsonNode] = []
  let active_marks = marks
  for i = 0; i < nodes.length(); i = i + 1 {
    let node = nodes[i]
    let (has_span, span_start, span_end) = compute_span(node, ctx.include_spans)
    match node.node_type {
      "text" =>
        if node.value.length() > 0 {
          record_source_text(ctx, node, node.value, false)
          out.push(
            make_node(
              "text",
              has_text=true,
              text=node.value,
              marks=active_marks,
              has_span~,
              span_start~,
              span_end~,
            ),
          )
        }
      "strong" => {
        let sub = inlines_from(
          ctx,
          node.children,
          add_mark(active_marks, {
            mark_type: "strong",
            has_attrs: false,
            href: "",
            title: None,
          }),
        )
        for j = 0; j < sub.length(); j = j + 1 {
          out.push(sub[j])
        }
      }
      "emphasis" => {
        let sub = inlines_from(
          ctx,
          node.children,
          add_mark(active_marks, {
            mark_type: "em",
            has_attrs: false,
            href: "",
            title: None,
          }),
        )
        for j = 0; j < sub.length(); j = j + 1 {
          out.push(sub[j])
        }
      }
      "delete" => {
        let sub = inlines_from(
          ctx,
          node.children,
          add_mark(active_marks, {
            mark_type: "strike",
            has_attrs: false,
            href: "",
            title: None,
          }),
        )
        for j = 0; j < sub.length(); j = j + 1 {
          out.push(sub[j])
        }
      }
      "inlineCode" =>
        if node.value.length() > 0 {
          record_source_text(ctx, node, node.value, false)
          out.push(
            make_node(
              "text",
              has_text=true,
              text=replace_newlines_with_space(node.value),
              marks=add_mark(active_marks, {
                mark_type: "code",
                has_attrs: false,
                href: "",
                title: None,
              }),
              has_span~,
              span_start~,
              span_end~,
            ),
          )
        }
      "break" => {
        record_source_atom(ctx, node)
        out.push(make_node("hard_break", has_span~, span_start~, span_end~))
      }
      "link" => {
        let sub = inlines_from(
          ctx,
          node.children,
          add_mark(active_marks, {
            mark_type: "link",
            has_attrs: true,
            href: node.url,
            title: node.title,
          }),
        )
        for j = 0; j < sub.length(); j = j + 1 {
          out.push(sub[j])
        }
      }
      "image" => {
        record_source_atom(ctx, node)
        out.push(
          make_node(
            "image",
            marks=active_marks,
            has_span~,
            span_start~,
            span_end~,
            src=node.url,
            alt=node.alt,
            title=node.title,
          ),
        )
      }
      "linkReference" | "imageReference" =>
        match ctx.definitions.get(node.identifier) {
          None => {
            record_source_atom(ctx, node)
            out.push(
              make_node(
                "markdown_inline",
                marks=active_marks,
                has_span~,
                span_start~,
                span_end~,
                source=source_slice(ctx.markdown, node),
              ),
            )
          }
          Some(defn) =>
            if node.node_type == "imageReference" {
              record_source_atom(ctx, node)
              out.push(
                make_node(
                  "image",
                  marks=active_marks,
                  has_span~,
                  span_start~,
                  span_end~,
                  src=defn.url,
                  alt=node.alt,
                  title=defn.title,
                ),
              )
            } else {
              let sub = inlines_from(
                ctx,
                node.children,
                add_mark(active_marks, {
                  mark_type: "link",
                  has_attrs: true,
                  href: defn.url,
                  title: defn.title,
                }),
              )
              for j = 0; j < sub.length(); j = j + 1 {
                out.push(sub[j])
              }
            }
        }
      "inlineMath" => {
        record_source_atom(ctx, node)
        let raw_math = match node.math_raw {
          Some(raw) => raw
          None => source_slice(ctx.markdown, node)
        }
        out.push(
          make_node(
            "markdown_inline",
            marks=active_marks,
            has_span~,
            span_start~,
            span_end~,
            source=raw_math,
          ),
        )
      }
      _ => {
        record_source_atom(ctx, node)
        out.push(
          make_node(
            "markdown_inline",
            marks=active_marks,
            has_span~,
            span_start~,
            span_end~,
            source=source_slice(ctx.markdown, node),
          ),
        )
      }
    }
  }
  FixedArray::from_array(out)
}

///|
fn blocks_from(
  ctx : AstCtx,
  nodes : FixedArray[RawMdNode],
) -> FixedArray[RawPageJsonNode] {
  let out : Array[RawPageJsonNode] = []
  for i = 0; i < nodes.length(); i = i + 1 {
    let node = nodes[i]
    let (has_span, span_start, span_end) = compute_span(node, ctx.include_spans)
    match node.node_type {
      "paragraph" =>
        out.push(
          make_node(
            "paragraph",
            has_content=true,
            content=inlines_from(ctx, node.children, empty_marks),
            has_span~,
            span_start~,
            span_end~,
          ),
        )
      "heading" =>
        out.push(
          make_node(
            "heading",
            has_content=true,
            content=inlines_from(ctx, node.children, empty_marks),
            has_span~,
            span_start~,
            span_end~,
            level=node.depth,
          ),
        )
      "thematicBreak" =>
        out.push(
          make_node("horizontal_rule", has_span~, span_start~, span_end~),
        )
      "blockquote" => {
        let inner = blocks_from(ctx, node.children)
        let content : FixedArray[RawPageJsonNode] = if inner.length() > 0 {
          inner
        } else {
          [make_node("paragraph")]
        }
        out.push(
          make_node(
            "blockquote",
            has_content=true,
            content~,
            has_span~,
            span_start~,
            span_end~,
          ),
        )
      }
      "code" => {
        record_source_text(ctx, node, node.value, true)
        let language = if node.lang.length() > 0 && node.meta.length() > 0 {
          node.lang + " " + node.meta
        } else if node.lang.length() > 0 {
          node.lang
        } else {
          node.meta
        }
        if node.value.length() > 0 {
          out.push(
            make_node(
              "code_block",
              has_content=true,
              content=[make_node("text", has_text=true, text=node.value)],
              has_span~,
              span_start~,
              span_end~,
              language~,
            ),
          )
        } else {
          out.push(
            make_node(
              "code_block",
              has_span~,
              span_start~,
              span_end~,
              language~,
            ),
          )
        }
      }
      "list" => {
        let items : Array[RawPageJsonNode] = []
        let mut any_spread = node.spread
        for j = 0; j < node.children.length(); j = j + 1 {
          let item = node.children[j]
          if item.spread {
            any_spread = true
          }
          let item_blocks = blocks_from(ctx, item.children)
          let content : FixedArray[RawPageJsonNode] = if item_blocks.length() >
            0 &&
            item_blocks[0].node_type == "paragraph" {
            item_blocks
          } else {
            let prepended : Array[RawPageJsonNode] = [make_node("paragraph")]
            for k = 0; k < item_blocks.length(); k = k + 1 {
              prepended.push(item_blocks[k])
            }
            FixedArray::from_array(prepended)
          }
          let (ihs, is_, ie) = compute_span(item, ctx.include_spans)
          items.push(
            make_node(
              "list_item",
              has_content=true,
              content~,
              has_span=ihs,
              span_start=is_,
              span_end=ie,
              checked_state=item.checked_state,
            ),
          )
        }
        let tight = !any_spread
        if node.ordered {
          out.push(
            make_node(
              "ordered_list",
              has_content=true,
              content=FixedArray::from_array(items),
              has_span~,
              span_start~,
              span_end~,
              order=node.start,
              tight~,
            ),
          )
        } else {
          out.push(
            make_node(
              "bullet_list",
              has_content=true,
              content=FixedArray::from_array(items),
              has_span~,
              span_start~,
              span_end~,
              tight~,
            ),
          )
        }
      }
      "table" => {
        let width = if node.children.length() > 0 {
          node.children[0].children.length()
        } else {
          0
        }
        let rows : Array[RawPageJsonNode] = []
        for r = 0; r < node.children.length(); r = r + 1 {
          let row = node.children[r]
          let cells : Array[RawPageJsonNode] = []
          for col = 0; col < width; col = col + 1 {
            let cell_align = if col < node.align.length() {
              node.align[col]
            } else {
              ""
            }
            let cell_type = if r == 0 { "table_header" } else { "table_cell" }
            if col < row.children.length() {
              let cell = row.children[col]
              let (chs, cs, ce) = compute_span(cell, ctx.include_spans)
              cells.push(
                make_node(
                  cell_type,
                  has_content=true,
                  content=inlines_from(ctx, cell.children, empty_marks),
                  has_span=chs,
                  span_start=cs,
                  span_end=ce,
                  align=cell_align,
                ),
              )
            } else {
              cells.push(
                make_node(
                  cell_type,
                  has_content=true,
                  content=empty_nodes,
                  align=cell_align,
                ),
              )
            }
          }
          let (rhs, rs, re) = compute_span(row, ctx.include_spans)
          rows.push(
            make_node(
              "table_row",
              has_content=true,
              content=FixedArray::from_array(cells),
              has_span=rhs,
              span_start=rs,
              span_end=re,
            ),
          )
        }
        out.push(
          make_node(
            "table",
            has_content=true,
            content=FixedArray::from_array(rows),
            has_span~,
            span_start~,
            span_end~,
          ),
        )
      }
      "math" => {
        let raw_math = match node.math_raw {
          Some(raw) => raw
          None => source_slice(ctx.markdown, node)
        }
        record_source_text(ctx, node, raw_math, false)
        if raw_math.length() > 0 {
          out.push(
            make_node(
              "markdown",
              has_content=true,
              content=[make_node("text", has_text=true, text=raw_math)],
              has_span~,
              span_start~,
              span_end~,
            ),
          )
        } else {
          out.push(make_node("markdown", has_span~, span_start~, span_end~))
        }
      }
      "definition" => ()
      _ => {
        let text = source_slice(ctx.markdown, node)
        record_source_text(ctx, node, text, false)
        if text.length() > 0 {
          out.push(
            make_node(
              "markdown",
              has_content=true,
              content=[make_node("text", has_text=true, text~)],
              has_span~,
              span_start~,
              span_end~,
            ),
          )
        } else {
          out.push(make_node("markdown", has_span~, span_start~, span_end~))
        }
      }
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("mdTreeToPageAst")
pub fn md_tree_to_page_ast(
  markdown : String,
  root : RawMdNode,
  include_spans : Bool,
  collect_source_events : Bool,
) -> PageAstBuildResult {
  let definitions : Map[String, RawMdNode] = Map([])
  collect_definitions(root, definitions)
  let ctx : AstCtx = {
    markdown,
    definitions,
    include_spans,
    collect_source_events,
    source_events: [],
  }
  let blocks = blocks_from(ctx, root.children)
  let content : FixedArray[RawPageJsonNode] = if blocks.length() > 0 {
    blocks
  } else {
    [make_node("paragraph")]
  }
  let (has_span, span_start, span_end) = compute_span(root, include_spans)
  let doc = make_node(
    "doc",
    has_content=true,
    content~,
    has_span~,
    span_start~,
    span_end~,
  )
  { doc, source_events: FixedArray::from_array(ctx.source_events) }
}

///|
let max_cursor_anchor_excerpt_chars : Int = 160

///|
#export_name("normalizeCursorAnchorExcerpt")
pub fn normalize_cursor_anchor_excerpt(text : String) -> String? {
  let normalized = collapse_ws_and_trim(text)
  if normalized.length() == 0 {
    return None
  }
  if normalized.length() > max_cursor_anchor_excerpt_chars {
    Some(
      trim_js_ws_end(
        normalized.unsafe_substring(start=0, end=max_cursor_anchor_excerpt_chars),
      ),
    )
  } else {
    Some(normalized)
  }
}

///|
fn collect_paragraph_plain_text(node : RawPageJsonNode, sb : StringBuilder) -> Unit {
  if node.node_type == "text" && node.has_text {
    sb.write_string(node.text)
    return
  }
  if node.node_type == "hard_break" {
    sb.write_char(' ')
    return
  }
  for i = 0; i < node.content.length(); i = i + 1 {
    collect_paragraph_plain_text(node.content[i], sb)
  }
}

///|
priv struct ParaExcerpt {
  start : Int
  end : Int
  excerpt : String
}

///|
fn visit_paragraphs(
  node : RawPageJsonNode,
  out : Array[ParaExcerpt],
) -> Unit {
  if node.node_type == "paragraph" {
    if node.has_span {
      let sb = StringBuilder()
      collect_paragraph_plain_text(node, sb)
      match normalize_cursor_anchor_excerpt(sb.to_string()) {
        Some(excerpt) =>
          out.push({ start: node.span_start, end: node.span_end, excerpt })
        None => ()
      }
    }
    return
  }
  for i = 0; i < node.content.length(); i = i + 1 {
    visit_paragraphs(node.content[i], out)
  }
}

///|
#export_name("extractParagraphExcerptFromMd")
pub fn extract_paragraph_excerpt_from_md(
  markdown : String,
  root : RawMdNode,
  has_char_offset : Bool,
  char_offset : Double,
) -> String? {
  if is_blank(markdown) {
    return None
  }
  let res = md_tree_to_page_ast(markdown, root, true, false)
  let paragraphs : Array[ParaExcerpt] = []
  visit_paragraphs(res.doc, paragraphs)
  if paragraphs.length() == 0 {
    return None
  }
  if !has_char_offset {
    return Some(paragraphs[paragraphs.length() - 1].excerpt)
  }
  let offset = if char_offset < 0.0 { 0.0 } else { char_offset }
  for i = 0; i < paragraphs.length(); i = i + 1 {
    let p = paragraphs[i]
    if offset >= p.start.to_double() && offset <= p.end.to_double() {
      return Some(p.excerpt)
    }
  }
  let mut preceding : ParaExcerpt? = None
  for i = 0; i < paragraphs.length(); i = i + 1 {
    let p = paragraphs[i]
    if p.start.to_double() <= offset {
      preceding = Some(p)
    } else {
      break
    }
  }
  match preceding {
    Some(p) => Some(p.excerpt)
    None => Some(paragraphs[0].excerpt)
  }
}
