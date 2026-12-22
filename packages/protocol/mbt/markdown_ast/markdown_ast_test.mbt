///|
fn run_math_flow(codes : FixedArray[Int], is_interrupt : Bool) -> (Bool, Int) {
  let st = @markdown_ast.math_flow_init(is_interrupt)
  let mut i = 0
  let mut total_ops = 0
  while i < codes.length() {
    let outcome = @markdown_ast.math_flow_step(st, codes[i])
    total_ops = total_ops + st.op_count
    if outcome == 0 {
      i = i + 1
    } else if outcome == 1 {
      return (true, total_ops)
    } else if outcome == 2 {
      return (false, total_ops)
    } else if outcome == 3 {
      // Simulate nonLazyContinuation check passing on current lineEnding
      continue
    } else if outcome == 4 {
      // Simulate closeFenceLine attempt starting at i
      let cst = @markdown_ast.math_close_fence_init()
      let mut j = i
      let mut closed = false
      while j < codes.length() {
        let co = @markdown_ast.math_close_fence_step(cst, codes[j])
        if co == 0 {
          j = j + 1
        } else if co == 1 {
          closed = true
          break
        } else {
          break
        }
      }
      if closed {
        i = j
      } else {
        st.phase = st.alt_phase
      }
    }
  }
  (false, total_ops)
}

///|
fn run_math_text(codes : FixedArray[Int]) -> (Bool, Int) {
  let st = @markdown_ast.math_text_init()
  let mut i = 0
  let mut total_ops = 0
  while i < codes.length() {
    let outcome = @markdown_ast.math_text_step(st, codes[i])
    total_ops = total_ops + st.op_count
    if outcome == 0 {
      i = i + 1
    } else if outcome == 1 {
      return (true, total_ops)
    } else {
      return (false, total_ops)
    }
  }
  (false, total_ops)
}

///|
fn run_close_fence(codes : FixedArray[Int]) -> Bool {
  let st = @markdown_ast.math_close_fence_init()
  let mut i = 0
  while i < codes.length() {
    let outcome = @markdown_ast.math_close_fence_step(st, codes[i])
    if outcome == 0 {
      i = i + 1
    } else if outcome == 1 {
      return true
    } else {
      return false
    }
  }
  false
}

///|
fn str_to_micromark_codes(s : String) -> FixedArray[Int] {
  let out : Array[Int] = []
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 10 {
      out.push(-4)
    } else if c == 13 {
      out.push(-3)
    } else if c == 9 {
      out.push(-1)
    } else {
      out.push(c)
    }
  }
  out.push(-999)
  FixedArray::from_array(out)
}

///|
test "markdown_math flow, close_fence, text state machines, finalize, and source parsing" {
  // math_flow single-line & edge cases
  assert_eq(run_math_flow(str_to_micromark_codes("x"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$x$"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$$x$$$"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$  x + y  $$  "), false).0, true)
  assert_eq(run_math_flow(str_to_micromark_codes("$$x + y$$\n"), false).0, true)
  assert_eq(run_math_flow(str_to_micromark_codes("$$   $$"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$a\\$b\\\\$$"), false).0, true)
  assert_eq(run_math_flow(str_to_micromark_codes("$$a$b"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$a$$x"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$a"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$a\n$$"), false).0, false)
  // math_flow multi-line
  assert_eq(run_math_flow(str_to_micromark_codes("$$\nx\n\ny\n$$"), false).0, true)
  assert_eq(run_math_flow(str_to_micromark_codes("$$  \n  x\n  $$  \n"), false).0, true)
  assert_eq(run_math_flow(str_to_micromark_codes("$$\nx\n$$"), true).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$\n"), false).0, false)
  assert_eq(run_math_flow(str_to_micromark_codes("$$\nx"), false).0, false)
  // Hit EOF in multiLineContentBreak (phase 8) and invalid phase fallback
  let st_f = @markdown_ast.math_flow_init(false)
  st_f.phase = 8
  assert_eq(@markdown_ast.math_flow_step(st_f, -999), 2)
  st_f.phase = 99
  assert_eq(@markdown_ast.math_flow_step(st_f, 36), 2)

  // math_close_fence cases
  assert_eq(run_close_fence(str_to_micromark_codes("$$")), false)
  assert_eq(run_close_fence(str_to_micromark_codes("\n$$")), true)
  assert_eq(run_close_fence(str_to_micromark_codes("\n   $$  \n")), true)
  assert_eq(run_close_fence(str_to_micromark_codes("\n    $$")), false)
  assert_eq(run_close_fence(str_to_micromark_codes("\n$")), false)
  assert_eq(run_close_fence(str_to_micromark_codes("\n$$$")), false)
  assert_eq(run_close_fence(str_to_micromark_codes("\n$$x")), false)
  let st_c = @markdown_ast.math_close_fence_init()
  st_c.phase = 99
  assert_eq(@markdown_ast.math_close_fence_step(st_c, -4), 2)

  // math_text_previous & math_text cases
  assert_eq(@markdown_ast.math_text_previous(36), false)
  assert_eq(@markdown_ast.math_text_previous(48), false)
  assert_eq(@markdown_ast.math_text_previous(57), false)
  assert_eq(@markdown_ast.math_text_previous(-999), true)
  assert_eq(@markdown_ast.math_text_previous(97), true)
  assert_eq(run_math_text(str_to_micromark_codes("x")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$$$x$$$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$ x$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$x$")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$x$ ")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$x$$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$x$5")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$a`b$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$a\\`b$")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$\\$$")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$a\\\\$")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$a $")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$($")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$（$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$a\nb$")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$a\n b$")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$a\n\nb$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$a\n \nb$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$a\n")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$a")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$$a + b$$")).0, true)
  assert_eq(run_math_text(str_to_micromark_codes("$$ $$")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$$a$b")).0, false)
  assert_eq(run_math_text(str_to_micromark_codes("$$a$$$")).0, false)
  let st_t = @markdown_ast.math_text_init()
  st_t.phase = 99
  assert_eq(@markdown_ast.math_text_step(st_t, 36), 2)

  // finalize_math_flow & standalone_display_math_tex & parse_math_markdown_source
  let f1 = @markdown_ast.finalize_math_flow(["x + y"], false)
  assert_eq(f1.tex, "x + y")
  assert_eq(f1.raw, "$$x + y$$")
  let f2 = @markdown_ast.finalize_math_flow(["a", "\n", "b\n"], true)
  assert_eq(f2.tex, "a\nb")
  assert_eq(f2.raw, "$$\na\nb\n$$")
  let f3 = @markdown_ast.finalize_math_flow(["a\nb"], false)
  assert_eq(f3.raw, "$$\na\nb\n$$")

  assert_eq(@markdown_ast.standalone_display_math_tex("$$a$$", " a "), Some("a"))
  assert_eq(@markdown_ast.standalone_display_math_tex("$$ $$", "   "), None)
  assert_eq(@markdown_ast.standalone_display_math_tex("$a$", "a"), None)

  assert_eq(@markdown_ast.parse_math_markdown_source("", true) is None, true)
  let p1 = @markdown_ast.parse_math_markdown_source("  $$ x^2 $$ ", true)
  assert_eq(p1 is Some(_), true)
  assert_eq(p1.unwrap().tex, "x^2")
  assert_eq(p1.unwrap().display_mode, true)
  assert_eq(@markdown_ast.parse_math_markdown_source("$$$x$$$", true) is None, true)
  assert_eq(@markdown_ast.parse_math_markdown_source("$$   $$", true) is None, true)
  assert_eq(@markdown_ast.parse_math_markdown_source("$$$$", true) is None, true)
  let p2 = @markdown_ast.parse_math_markdown_source("$$x^2$$", false)
  assert_eq(p2.unwrap().display_mode, false)
  assert_eq(p2.unwrap().tex, "x^2")
  assert_eq(@markdown_ast.parse_math_markdown_source("$$$x$$$", false) is None, true)
  assert_eq(@markdown_ast.parse_math_markdown_source("$$   $$", false) is None, true)
  let p3 = @markdown_ast.parse_math_markdown_source("$a + b$", false)
  assert_eq(p3.unwrap().tex, "a + b")
  assert_eq(@markdown_ast.parse_math_markdown_source("$   $", false) is None, true)
  assert_eq(@markdown_ast.parse_math_markdown_source("<kbd>K</kbd>", false) is None, true)
}

///|
fn md_node(
  node_type : String,
  value~ : String = "",
  children~ : FixedArray[@markdown_ast.RawMdNode] = [],
  depth~ : Int = 1,
  ordered~ : Bool = false,
  start~ : Int = 1,
  spread~ : Bool = false,
  checked_state~ : Int = 0,
  lang~ : String = "",
  meta~ : String = "",
  url~ : String = "",
  title~ : String? = None,
  alt~ : String = "",
  align~ : FixedArray[String] = [],
  identifier~ : String = "",
  math_raw~ : String? = None,
  has_pos~ : Bool = false,
  pos_start~ : Int = 0,
  pos_end~ : Int = 0,
  orig_idx~ : Int = 0,
) -> @markdown_ast.RawMdNode {
  {
    node_type,
    value,
    children,
    depth,
    ordered,
    start,
    spread,
    checked_state,
    lang,
    meta,
    url,
    title,
    alt,
    align,
    identifier,
    math_raw,
    has_pos,
    pos_start,
    pos_end,
    orig_idx,
  }
}

///|
test "page_document_ast fast path, line endings, AST conversion, and excerpt extraction" {
  // can_build_plain_paragraph_fast
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast(""), true)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("Hello world 123"), true)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast(" lead"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("trail "), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("# heading"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("> quote"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("- bullet"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("+ bullet"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("= sep"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("1."), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("42) item"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("1.5 ms"), true)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("hello *world*"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("WWW.example.com"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a\u0000b"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a\u007Fb"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a\u00A0b"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a\u00ADb"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("\uFEFFplain"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a\u3000b"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a\uE000b"), false)
  // Safe BMP + Astral blocks
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("中文ひらがなカタカナ한글é—…→㐀豈︽ｱ￥🚀𠀀𝐀"), true)
  // Unsafe astral + lone surrogates
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a\u{100000}b"), false)
  let lone_hi = String::from_array([Int::unsafe_to_char(0xD800)])
  let lone_lo = String::from_array([Int::unsafe_to_char(0xDC00)])
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a" + lone_hi), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a" + lone_hi + "b"), false)
  assert_eq(@markdown_ast.can_build_plain_paragraph_fast("a" + lone_lo + "b"), false)

  // normalize_line_endings
  assert_eq(@markdown_ast.normalize_line_endings("plain\nline"), "plain\nline")
  assert_eq(@markdown_ast.normalize_line_endings("a\r\nb\rc\r"), "a\nb\nc\n")
  assert_eq(@markdown_ast.normalize_line_endings("a\r\nb"), "a\nb")

  // md_tree_to_page_ast covering all block & inline types
  let empty_res = @markdown_ast.md_tree_to_page_ast("", md_node("root"), false, false)
  assert_eq(empty_res.doc.content.length(), 1)
  assert_eq(empty_res.doc.content[0].node_type, "paragraph")

  let md_src = "0123456789abcdefghijklmnopqrstuvwxyz"
  let root = md_node(
    "root",
    has_pos=true,
    pos_start=0,
    pos_end=36,
    children=[
      md_node("definition", identifier="r1", url="https://a.test", title=Some("T1")),
      md_node("definition", identifier="r1", url="https://dup.test"),
      md_node("heading", depth=2, children=[md_node("text", value="Title")]),
      md_node("thematicBreak"),
      md_node("blockquote", children=[]),
      md_node("blockquote", children=[md_node("paragraph", children=[md_node("text", value="q")])]),
      md_node("code", lang="ts", meta="title", value="const x = 1"),
      md_node("code", lang="js", value=""),
      md_node("code", meta="onlymeta", value="y"),
      md_node(
        "list",
        ordered=true,
        start=3,
        spread=false,
        children=[
          md_node("listItem", checked_state=2, spread=true, children=[
            md_node("thematicBreak"),
          ]),
          md_node("listItem", checked_state=1, children=[
            md_node("paragraph", children=[md_node("text", value="ok")]),
          ]),
        ],
      ),
      md_node(
        "list",
        ordered=false,
        children=[
          md_node("listItem", children=[
            md_node("paragraph", children=[md_node("text", value="b")]),
          ]),
        ],
      ),
      md_node(
        "table",
        align=["left", "right"],
        children=[
          md_node("tableRow", children=[
            md_node("tableCell", children=[md_node("text", value="H1")]),
            md_node("tableCell", children=[md_node("text", value="H2")]),
            md_node("tableCell", children=[md_node("text", value="H3")]),
          ]),
          md_node("tableRow", children=[
            md_node("tableCell", children=[md_node("text", value="C1")]),
          ]),
        ],
      ),
      md_node("table", children=[]),
      md_node("math", math_raw=Some("$$x$$")),
      md_node("math", has_pos=true, pos_start=-5, pos_end=100),
      md_node("math", value=""),
      md_node("html", value="<hr/>"),
      md_node("html", has_pos=true, pos_start=5, pos_end=2),
      md_node(
        "paragraph",
        has_pos=true,
        pos_start=0,
        pos_end=10,
        children=[
          md_node("text", value=""),
          md_node("strong", children=[
            md_node("strong", children=[md_node("text", value="bold")]),
          ]),
          md_node("emphasis", children=[md_node("text", value="em")]),
          md_node("delete", children=[md_node("text", value="del")]),
          md_node("inlineCode", value="a\nb"),
          md_node("inlineCode", value="plain"),
          md_node("inlineCode", value=""),
          md_node("break"),
          md_node("link", url="https://outer", children=[
            md_node("link", url="https://inner", title=Some("In"), children=[
              md_node("text", value="lnk"),
            ]),
          ]),
          md_node("image", url="https://img", alt="alt", title=Some("IT")),
          md_node("linkReference", identifier="r1", children=[md_node("text", value="ref")]),
          md_node("linkReference", identifier="missing", has_pos=true, pos_start=0, pos_end=4),
          md_node("imageReference", identifier="r1", alt="imgref"),
          md_node("inlineMath", math_raw=Some("$a$")),
          md_node("inlineMath", value="$b$"),
          md_node("footnoteReference", value="[^1]"),
        ],
      ),
    ],
  )
  let ast_res = @markdown_ast.md_tree_to_page_ast(md_src, root, true, true)
  assert_eq(ast_res.doc.node_type, "doc")
  assert_eq(ast_res.doc.has_span, true)
  assert_true(ast_res.source_events.length() > 5)

  // normalize_cursor_anchor_excerpt
  assert_eq(@markdown_ast.normalize_cursor_anchor_excerpt("   \t\n  "), None)
  assert_eq(@markdown_ast.normalize_cursor_anchor_excerpt("  a \t b\nc "), Some("a b c"))
  let long_sb = StringBuilder()
  for i = 0; i < 159; i = i + 1 {
    long_sb.write_char('a')
  }
  long_sb.write_string(" bbbbb")
  let clipped = @markdown_ast.normalize_cursor_anchor_excerpt(long_sb.to_string()).unwrap()
  assert_eq(clipped.length(), 159)

  // extract_paragraph_excerpt_from_md
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("   ", md_node("root"), false, 0.0), None)
  assert_eq(
    @markdown_ast.extract_paragraph_excerpt_from_md(
      "---",
      md_node("root", children=[md_node("thematicBreak")]),
      false,
      0.0,
    ),
    None,
  )
  let p_root = md_node(
    "root",
    children=[
      md_node("paragraph", has_pos=true, pos_start=5, pos_end=10, children=[
        md_node("text", value="First"),
        md_node("hard_break"),
      ]),
      md_node("paragraph", has_pos=true, pos_start=12, pos_end=16, children=[
        md_node("break"),
      ]),
      md_node("blockquote", children=[
        md_node("paragraph", has_pos=true, pos_start=20, pos_end=30, children=[
          md_node("text", value="Second"),
          md_node("break"),
          md_node("text", value="Line"),
        ]),
      ]),
    ],
  )
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("x", p_root, false, 0.0), Some("Second Line"))
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("x", p_root, true, 7.0), Some("First"))
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("x", p_root, true, 15.0), Some("First"))
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("x", p_root, true, 2.0), Some("First"))
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("x", p_root, true, -5.0), Some("First"))
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("x", p_root, true, 25.0), Some("Second Line"))
  assert_eq(@markdown_ast.extract_paragraph_excerpt_from_md("x", p_root, true, 99.0), Some("Second Line"))
}

///|
fn src_block(
  body : String,
  message_id~ : String = "",
  is_quiet~ : Bool = false,
  has_sent_at~ : Bool = false,
  sent_at~ : String = "",
  has_edited_at~ : Bool = false,
  edited_at~ : String = "",
  has_recalled_at~ : Bool = false,
  has_parent_message_id~ : Bool = false,
  sender_kind~ : String = "agent",
  has_timestamp_ms~ : Bool = false,
  timestamp_ms~ : Double = 0.0,
) -> @markdown_ast.RawLiveOverviewSourceBlock {
  {
    message_id,
    body,
    is_quiet,
    has_sent_at,
    sent_at,
    has_edited_at,
    edited_at,
    has_recalled_at,
    has_parent_message_id,
    sender_kind,
    has_timestamp_ms,
    timestamp_ms,
  }
}

///|
test "space_live_overview channel checks, document blocks, and digest extraction" {
  // is_live_overview_channel
  assert_eq(@markdown_ast.is_live_overview_channel(false, "c1", "", ""), false)
  assert_eq(@markdown_ast.is_live_overview_channel(true, "c1", "xmatrix-live-overview", ""), true)
  assert_eq(@markdown_ast.is_live_overview_channel(true, "c1", "", "  c1 "), true)
  assert_eq(@markdown_ast.is_live_overview_channel(true, "c1", "", "c2"), false)

  // extract_live_overview_document_blocks filtering & cap at 12
  let many : Array[@markdown_ast.RawLiveOverviewSourceBlock] = [
    src_block("   "),
    src_block("recalled", has_recalled_at=true),
    src_block("child", has_parent_message_id=true),
    src_block("sys", sender_kind="system"),
    src_block("quiet", is_quiet=true),
    src_block("  ```comment\nx\n```"),
    src_block("first", message_id=" m1 ", has_edited_at=true, edited_at="e1"),
    src_block("second", has_sent_at=true, sent_at="s2"),
  ]
  for i = 0; i < 15; i = i + 1 {
    many.push(src_block("extra " + i.to_string()))
  }
  let docs = @markdown_ast.extract_live_overview_document_blocks(
    FixedArray::from_array(many),
    "fb",
  )
  assert_eq(docs.length(), 12)
  assert_eq(docs[0].message_id, "m1")
  assert_eq(docs[0].updated_at, "e1")
  assert_eq(docs[1].message_id, "block-2")
  assert_eq(docs[1].updated_at, "s2")
  assert_eq(docs[2].updated_at, "fb")

  // extract_live_overview_digest empty & plain-prose fallback
  assert_eq(@markdown_ast.extract_live_overview_digest([], "") is None, true)
  assert_eq(
    @markdown_ast.extract_live_overview_digest([src_block("( - )")], "") is None,
    true,
  )
  let plain_only = @markdown_ast.extract_live_overview_digest(
    [src_block("Plain update without bullets at all")],
    "2026-01-01T00:00:00Z",
  ).unwrap()
  assert_eq(plain_only.items.length(), 0)
  assert_eq(plain_only.lead, Some("Plain update without bullets at all"))

  // Rich digest covering headings, leads, links, backticks, bold/underline, refs, figures, tones, decisions
  let rich_body =
    #|>> Opening lead with `code`, ``a`, `unclosed, **bold**, ***x**, **unclosed, __u__, ___u__, __unclosed, [link](https://x), [empty](), [unclosed, ( · , - )
    #|#   
    #|---
    #|***
    #|```ts
    #|### Action items
    #|- **Alert1**：~$1.2k and $20/mo and 99.5% and v1.2.3-rc.1 and 12/12 and 12-21 (channel:12345678-aaaa) (channel:12345678-aaaa) (page:abcdefgh-1111#sec) (page:abcdefgh-1111)
    #|- * **NoBold**
    #|- **TooLong**
    #|- **Shipped** — fixed merged launched resolved verified 已上线 闭环 全量上线
    #|- **Shift**: pending planning review in progress recent progress 推进中 近期进展 进行中 待验 选型 排期 跟进
    #|- Plain note item without colon or bold
    #|- **Extra4** - blocker critical decision failed outage risk needs your call
  let digest = @markdown_ast.extract_live_overview_digest(
    [
      src_block(
        rich_body,
        has_edited_at=true,
        edited_at="2026-12-20T00:00:00Z",
        has_timestamp_ms=true,
        timestamp_ms=1000.0,
      ),
      src_block(
        "**Needs input**\n- **Risk2** - 安全核实 截止 尽快 阻塞 告警 故障 异常 误拦 到期 风险 停续 耗尽 不可用",
        has_sent_at=true,
        sent_at="2026-12-21T00:00:00Z",
        has_timestamp_ms=true,
        timestamp_ms=2000.0,
      ),
    ],
    "fallback",
  ).unwrap()
  assert_eq(digest.updated_at, "2026-12-21T00:00:00Z")
  assert_eq(digest.items.length(), 3)
  assert_eq(digest.top_call is Some(_), true)
  assert_eq(digest.top_call.unwrap().channel_id, Some("12345678-aaaa"))
  assert_eq(digest.items[0].tone, "risk")
  assert_eq(digest.items[0].figures.length(), 2)
  assert_eq(digest.items[0].page_ids[0], "abcdefgh-1111")

  // Test fallback lead without explicit lead and without top_call (1 item and 2 items with/without figures)
  let long_topic = StringBuilder()
  let long_body = StringBuilder()
  for i = 0; i < 60; i = i + 1 {
    long_topic.write_string("🚀")
  }
  for i = 0; i < 120; i = i + 1 {
    long_body.write_string("🚀a")
  }
  let two_items = @markdown_ast.extract_live_overview_digest(
    [
      src_block(
        "short\r\n##   Notes\r\n- **" +
        long_topic.to_string() +
        "**: 100.5% done " +
        long_body.to_string() +
        "\r\n- **B**: [ok](https://x) [plain] [open](unclosed `code` tail **bold** tail (keep) () tail",
      ),
    ],
    "ts",
  ).unwrap()
  assert_eq(two_items.top_call is None, true)
  assert_true(two_items.lead.unwrap().contains("100.5%"))

  // Separate bullets for every figure format, channel backtracking, bold edge cases, and every tone/decision branch
  let fig_blocks = [
    src_block("## Decisions\n- **Price**: $46.73 and 12/12\n- **Ver**: v5.1.27-rc.1. and 1.2.3\n- **Date**: 12-21 and 99.5%"),
    src_block("## 拍板\n- **()**: body with empty topic\n- **a*b**: star inside bold\n- **()**"),
    src_block("## Info\n- **Backtrack**: channel:aaaaaaaaaaaa-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab and need"),
    src_block("## Info\n- **F1**: fixed\n- **F2**: failed\n- **F3**: 安全核实\n- **F4**: 已上线"),
    src_block("## Info\n- **W1**: 已发布\n- **W2**: 已通过\n- **W3**: 已修复\n- **W4**: 已验"),
    src_block("## Info\n- **S1**: 跟进\n- **S2**: 拍板\n- **S3**: need\n- **S4**: action"),
    src_block("## Info\n- **" + "x".repeat(85) + "**: too long bold topic\n- **NoSep**attached"),
  ]
  for i = 0; i < fig_blocks.length(); i = i + 1 {
    assert_eq(@markdown_ast.extract_live_overview_digest([fig_blocks[i]], "") is Some(_), true)
  }

  let one_item = @markdown_ast.extract_live_overview_digest(
    [src_block("- Solo: detail with channel:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-x and page:1234567")],
    "ts",
  ).unwrap()
  assert_eq(one_item.items.length(), 1)
  assert_true(one_item.lead.unwrap().contains("Solo"))

  // Test CJK decision heading & risk/win/shift tone branches individually
  let tone_blocks = [
    src_block("## 待拍板\n- **D1**   拍板\n- **D2**: blocker\n- **D3**: critical\n- **D4**: failed"),
    src_block("## Info\n- **W1**: launched\n- **W2**: merged\n- **W3**: resolved\n- **W4**: verified"),
    src_block("## Info\n- **S1**: pending\n- **S2**: review\n- **S3**: in progress\n- **S4**: 推进中"),
    src_block("## Info\n- **C1**: 截止\n- **C2**: 尽快\n- **C3**: 阻塞\n- **C4**: 告警"),
    src_block("## Info\n- **C5**: 故障\n- **C6**: 异常\n- **C7**: 误拦\n- **C8**: 到期"),
    src_block("## Info\n- **C9**: 风险\n- **C10**: 停续\n- **C11**: 耗尽\n- **C12**: 不可用"),
    src_block("## Info\n- **W5**: 已落地\n- **W6**: 闭环\n- **W7**: 全量上线\n- **S5**: 近期进展"),
    src_block("## Info\n- **S6**: 进行中\n- **S7**: 待定\n- **S8**: 选型\n- **S9**: 排期\n- **S10**: 跟进"),
    src_block("## Info\n- **R1**: outage\n- **R2**: risk\n- **R3**: alert\n- **R4**: needs your input"),
    src_block("## Needs your decision\n- **N1**: plain\n- : empty topic"),
  ]
  for i = 0; i < tone_blocks.length(); i = i + 1 {
    assert_eq(@markdown_ast.extract_live_overview_digest([tone_blocks[i]], "") is Some(_), true)
  }
}

///|
test "page_co_writing streaming parser and strict reply JSON parser" {
  // Streaming parser across all actions, quote styles, fresh-line handling, unknown & long markers
  let mut st = @markdown_ast.co_write_parser_init()
  let r1 = @markdown_ast.co_write_parser_push(st, "aside ⟦after \"Goals\"⟧  ")
  st = r1.state
  assert_eq(r1.events.length(), 1)
  assert_eq(r1.events[0].event_type, "start")
  assert_eq(r1.events[0].action, "after")
  assert_eq(r1.events[0].quote, "Goals")
  // Trailing spaces held back while fresh; CRLF arrives next and strips blank line
  let r2 = @markdown_ast.co_write_parser_push(st, "\r\nHello")
  st = r2.state
  assert_eq(r2.events.length(), 1)
  assert_eq(r2.events[0].text, "Hello")
  // All quote pairs + unknown + empty quote + end + pass
  let r3 = @markdown_ast.co_write_parser_push(
    st,
    "⟦unknown x⟧⟦replace ‘q1’⟧\nA⟦note 『q2』⟧B⟦replace `q3`⟧C⟦note 'q4'⟧D⟦after unquoted⟧E⟦end⟧⟦pass⟧⟦after \"\"⟧",
  )
  st = r3.state
  let r4 = @markdown_ast.co_write_parser_finish(st)
  st = r4.state
  assert_true(r3.events.length() >= 10)

  // Unclosed bracket and > HEADER_MAX (1000) fallback
  let mut st2 = @markdown_ast.co_write_parser_init()
  let long_sb = StringBuilder()
  long_sb.write_string("⟦after \"x\"⟧⟦")
  for i = 0; i < 1005; i = i + 1 {
    long_sb.write_char('a')
  }
  let r_long = @markdown_ast.co_write_parser_push(st2, long_sb.to_string())
  st2 = r_long.state
  let r_fin = @markdown_ast.co_write_parser_finish(st2)
  assert_true(r_long.events.length() >= 2)
  assert_eq(r_fin.events[r_fin.events.length() - 1].event_type, "end")

  // Fresh chunk containing only newline keeps fresh and emits nothing
  let mut st3 = @markdown_ast.co_write_parser_init()
  st3 = @markdown_ast.co_write_parser_push(st3, "⟦after \"x\"⟧").state
  let r_nl = @markdown_ast.co_write_parser_push(st3, "\n")
  assert_eq(r_nl.events.length(), 0)
  let r_sp = @markdown_ast.co_write_parser_push(r_nl.state, "  hi")
  assert_eq(r_sp.events[0].text, "  hi")

  // parse_page_co_write_reply_json
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("{bad") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("[]") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("{\"v\":1}") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":1.5,\"type\":\"done\"}}") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":1e20,\"type\":\"done\"}}") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":1}}") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":1,\"type\":\"other\"}}") is None, true)
  assert_eq(@markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":1,\"type\":\"delta\"}}") is None, true)

  let rw = @markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":4,\"type\":\"write\",\"atOnce\":true}}").unwrap()
  assert_eq(rw.reply_type, "write")
  assert_eq(rw.has_at_once, true)
  let rw2 = @markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":4,\"type\":\"write\",\"atOnce\":\"yes\"}}").unwrap()
  assert_eq(rw2.has_at_once, false)

  let rs = @markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":2,\"type\":\"started\"}}").unwrap()
  assert_eq(rs.reply_type, "started")

  let rd = @markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":3,\"type\":\"delta\",\"text\":\"hi\",\"paced\":{\"at\":20}}}").unwrap()
  assert_eq(rd.text, "hi")
  assert_eq(rd.has_paced_at, true)
  assert_eq(rd.paced_at, 20.0)

  let rdn = @markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":3,\"type\":\"done\",\"paced\":{\"at\":-1}}}").unwrap()
  assert_eq(rdn.has_paced_at, false)
  let rdn2 = @markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":3,\"type\":\"done\",\"paced\":{\"at\":\"x\"}}}").unwrap()
  assert_eq(rdn2.has_paced_at, false)

  let long_reason = StringBuilder()
  for i = 0; i < 350; i = i + 1 {
    long_reason.write_char('r')
  }
  let rf = @markdown_ast.parse_page_co_write_reply_json(
    "{\"v\":{\"turn\":5,\"type\":\"failed\",\"reason\":\"" + long_reason.to_string() + "\"}}",
  ).unwrap()
  assert_eq(rf.has_reason, true)
  assert_eq(rf.reason.length(), 300)
  let rf2 = @markdown_ast.parse_page_co_write_reply_json("{\"v\":{\"turn\":5,\"type\":\"failed\"}}").unwrap()
  assert_eq(rf2.has_reason, false)
}
