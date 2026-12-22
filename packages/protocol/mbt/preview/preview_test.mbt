///|
test "compactMessageBodyPreview converts multiline headings, lists, quotes, fences, and tables" {
  let doc =
    #|### 问题定位：为什么实时文档更新丢失
    #|
    #|- **根因**：`edit:self` 未广播
    #|- [x] 已修复
    #|- [ ] 待回归
  let compacted = @preview.compact_message_body_preview_plain(doc)
  assert_eq(
    compacted, "**问题定位：为什么实时文档更新丢失** • **根因**：`edit:self` 未广播 ☑ 已修复 ☐ 待回归",
  )
  let segs = @preview.inline_preview_segments_core(compacted)
  assert_eq(segs.length(), 6)
  assert_eq(segs[0].mark, "strong")
  assert_eq(segs[0].text, "问题定位：为什么实时文档更新丢失")
  assert_eq(segs[1].mark, "text")
  assert_eq(segs[1].text, " • ")
  assert_eq(segs[2].mark, "strong")
  assert_eq(segs[2].text, "根因")
  assert_eq(segs[3].mark, "text")
  assert_eq(segs[3].text, "：")
  assert_eq(segs[4].mark, "code")
  assert_eq(segs[4].text, "edit:self")
  assert_eq(segs[5].mark, "text")
  assert_eq(segs[5].text, " 未广播 ☑ 已修复 ☐ 待回归")
  assert_eq(
    @preview.plain_preview_text(compacted),
    "问题定位：为什么实时文档更新丢失 • 根因：edit:self 未广播 ☑ 已修复 ☐ 待回归",
  )
  assert_eq(
    @preview.compact_message_body_preview_plain(
      "```ts\nconst ok = true;\nreturn ok;\n```",
    ),
    "`const ok = true; return ok;`",
  )
  assert_eq(
    @preview.compact_message_body_preview_plain("~~~js\nlet a = `hi`;\n~~~"),
    "``let a = `hi`;``",
  )
  assert_eq(
    @preview.compact_message_body_preview_plain("~~~js\n`hi`\n~~~"),
    "`` `hi` ``",
  )
  assert_eq(
    @preview.compact_message_body_preview_plain(
      "> [!NOTE] 发布前检查\n> ### 先合并\n> ---\n> 再发 beta",
    ),
    "发布前检查 **先合并** 再发 beta",
  )
  assert_eq(
    @preview.compact_message_body_preview_plain(
      "| 模块\t\t名 | 状态 |\n| --- | --- |\n| Hub | 已修复 |",
    ),
    "模块 名 · 状态 Hub · 已修复",
  )
  assert_eq(
    @preview.compact_message_body_preview_plain(
      "### **重复加粗** 与 `code`",
    ),
    "**重复加粗 与 `code`**",
  )
}

///|
test "compactMessageBodyPreview closes truncated inline formatting and surrogate boundaries within 240 code units" {
  let sb = StringBuilder()
  sb.write_string("### ")
  let mut i = 0
  while i < 250 {
    sb.write_char('长')
    i = i + 1
  }
  let preview = @preview.compact_message_body_preview_plain(sb.to_string())
  assert_true(preview.length() <= 240)
  let segs = @preview.inline_preview_segments_core(preview)
  assert_eq(segs.length(), 1)
  assert_eq(segs[0].mark, "strong")
  assert_eq(segs[0].text.length(), 236)

  let sb_strike = StringBuilder()
  sb_strike.write_string("~~")
  let mut j = 0
  while j < 260 {
    sb_strike.write_char('a')
    j = j + 1
  }
  sb_strike.write_string("~~")
  let strike_preview = @preview.compact_message_body_preview_plain(
    sb_strike.to_string(),
  )
  assert_true(strike_preview.length() <= 240)
  let strike_segs = @preview.inline_preview_segments_core(strike_preview)
  assert_eq(strike_segs.length(), 1)
  assert_eq(strike_segs[0].mark, "strike")

  // __ delimiter crossing 240 limit
  let sb_under = StringBuilder()
  sb_under.write_string("\\* ")
  sb_under.write_string("__")
  let mut u = 0
  while u < 260 {
    sb_under.write_char('u')
    u = u + 1
  }
  sb_under.write_string("__")
  let under_preview = @preview.compact_message_body_preview_plain(
    sb_under.to_string(),
  )
  assert_true(under_preview.length() <= 240)
  assert_true(under_preview.has_suffix("__"))

  // Multi-backtick code span crossing 240 limit
  let sb_code = StringBuilder()
  sb_code.write_string("`` ")
  let mut c = 0
  while c < 260 {
    sb_code.write_char('c')
    c = c + 1
  }
  sb_code.write_string(" ``")
  let code_preview = @preview.compact_message_body_preview_plain(
    sb_code.to_string(),
  )
  assert_true(code_preview.length() <= 240)
  assert_true(code_preview.has_suffix("``"))

  // Open delimiter starting right before the 240 budget boundary (budget <= open.start + dlen)
  let sb_late = StringBuilder()
  let mut k = 0
  while k < 234 {
    sb_late.write_char('x')
    k = k + 1
  }
  sb_late.write_string(" **boldtext**")
  let late_preview = @preview.compact_message_body_preview_plain(
    sb_late.to_string(),
  )
  assert_true(late_preview.length() <= 240)
  assert_true(late_preview.has_suffix("..."))

  // Link token crossing 240 limit (returns None in find_unclosed_inline_delimiter)
  let sb_link = StringBuilder()
  let mut l = 0
  while l < 225 {
    sb_link.write_char('z')
    l = l + 1
  }
  sb_link.write_string(" [very long link label](https://example.test/path)")
  let link_preview = @preview.compact_message_body_preview_plain(
    sb_link.to_string(),
  )
  assert_true(link_preview.length() <= 240)

  // Surrogate pair (emoji) sitting right on the 237 cut boundary + NUL character stripping
  let sb_emoji = StringBuilder()
  let mut e = 0
  while e < 236 {
    sb_emoji.write_char('a')
    e = e + 1
  }
  sb_emoji.write_char('\u{0000}')
  sb_emoji.write_string("🚀tailpadding")
  let emoji_preview = @preview.finalize_labeled_preview(sb_emoji.to_string())
  assert_true(emoji_preview.length() <= 240)
  assert_true(!emoji_preview.contains("\u{0000}"))
}

///|
test "inlinePreviewSegments renders legacy flattened database previews, emphasis, escapes, and media" {
  let s1 = @preview.inline_preview_segments_core(
    "### 修复 `edit:self` 问题 ## 下一步 检查 CI",
  )
  assert_eq(s1.length(), 5)
  assert_eq(s1[0].mark, "strong")
  assert_eq(s1[0].text, "修复 ")
  assert_eq(s1[1].mark, "code")
  assert_eq(s1[1].text, "edit:self")
  assert_eq(s1[4].mark, "strong")
  assert_eq(s1[4].text, "下一步 检查 CI")

  // Flattened heading followed by flattened code fence
  let s1b = @preview.inline_preview_segments_core(
    "## Title ```js let x = 1; ```",
  )
  assert_true(s1b.length() >= 2)
  assert_eq(s1b[0].mark, "strong")

  let s2 = @preview.inline_preview_segments_core(
    "```ts const x = 1; ``` 完成",
  )
  assert_eq(s2.length(), 2)
  assert_eq(s2[0].mark, "code")
  assert_eq(s2[0].text, "const x = 1;")
  assert_eq(s2[1].text, " 完成")

  // Flattened fence with no trailing text
  let s2b = @preview.inline_preview_segments_core("```c++ int y = 2; ```")
  assert_eq(s2b.length(), 1)
  assert_eq(s2b[0].mark, "code")
  assert_eq(s2b[0].text, "int y = 2;")

  let s3 = @preview.inline_preview_segments_core("```ts const truncated = 1...")
  assert_eq(s3.length(), 1)
  assert_eq(s3[0].mark, "code")
  assert_eq(s3[0].text, "const truncated = 1...")

  let s4 = @preview.inline_preview_segments_core(
    "**[PR #123](https://example.test/pr/123)** & ![](https://example.test/a.png) & ![alt](https://example.test/b.png)",
  )
  assert_eq(s4.length(), 2)
  assert_eq(s4[0].mark, "strong")
  assert_eq(s4[0].text, "PR #123")
  assert_eq(s4[1].text, " & [Image] & alt")

  let s5 = @preview.inline_preview_segments_core(
    "See <https://xmatrix.sh> and <http://xmatrix.local> and <b>literal</b> and foo_bar_baz vs _em_ and *ital* and \\*escaped\\*",
  )
  assert_eq(s5.length(), 5)
  assert_eq(
    s5[0].text,
    "See https://xmatrix.sh and http://xmatrix.local and <b>literal</b> and foo_bar_baz vs ",
  )
  assert_eq(s5[1].mark, "em")
  assert_eq(s5[1].text, "em")
  assert_eq(s5[2].text, " and ")
  assert_eq(s5[3].mark, "em")
  assert_eq(s5[3].text, "ital")
  assert_eq(s5[4].text, " and *escaped*")
}

///|
test "multiline inlinePreviewSegments, blockquotes, alerts, tasks, lists, tables, code spans, and edge tokens" {
  assert_eq(@preview.inline_preview_segments_core("").length(), 0)
  assert_eq(@preview.plain_preview_text(""), "")
  assert_eq(@preview.plain_preview_text("   \n\t  "), "")
  assert_eq(@preview.compact_message_body_preview_plain("   \n  "), "")

  let multiline =
    #|First paragraph ## MidHeading #1 ####### TooMany ##NoSpace
    #|
    #|```rust
    #|let a = 1;
    #|```
    #|
    #|> [!TIP] Helpful tip
    #|> [!note] Lowercase note
    #|> [!IMPORTANT] Must read
    #|> [!WARNING] Careful
    #|> [!CAUTION] Danger
    #|> [!NOTE]
    #|> ---
    #|> | --- | --- |
    #|>
    #|* [X] Task upper X
    #|+ [ ] Task plus
    #|* Star bullet
    #|+ Plus bullet
    #|-NotABullet
    #|| C1 | --- | C2 |
    #|***triple star*** ___triple under___ __double under__ ~~strike~~ `` `tick` ``
  let m_segs = @preview.inline_preview_segments_core(multiline)
  assert_true(m_segs.length() > 10)
  let m_plain = @preview.plain_preview_text(multiline)
  assert_true(m_plain.contains("Helpful tip"))
  assert_true(m_plain.contains("Must read"))
  assert_true(m_plain.contains("Careful"))
  assert_true(m_plain.contains("Danger"))
  assert_true(m_plain.contains("☑ Task upper X"))
  assert_true(m_plain.contains("☐ Task plus"))
  assert_true(m_plain.contains("• Star bullet"))
  assert_true(m_plain.contains("• Plus bullet"))
  assert_true(m_plain.contains("C1 · C2"))
  assert_true(m_plain.contains("triple star"))
  assert_true(m_plain.contains("triple under"))

  let m_compact = @preview.compact_message_body_preview_plain(multiline)
  assert_true(m_compact.length() <= 240)

  // Unclosed fence, empty fence, CRLF lines, thematic breaks (* and _), heading with __
  let unclosed_and_breaks = "```\n   \n```\r\n***\r\n___\r\n### __Under__ heading\r\n```py\nx = 1\ny = 2"
  let ub_compact = @preview.compact_message_body_preview_plain(
    unclosed_and_breaks,
  )
  assert_eq(ub_compact, "**Under heading** `x = 1 y = 2`")
  let ub_segs = @preview.inline_preview_segments_core(unclosed_and_breaks)
  assert_true(ub_segs.length() >= 2)

  // Malformed inline tokens and all escape characters
  let tricky = "Escapes: \\\\ \\` \\* \\_ \\{ \\} \\[ \\] \\( \\) \\# \\+ \\- \\. \\! \\~ \\a " +
    "Bad links: [   ](https://a.test) ![alt](   ) [unclosed(url) [nl\nlbl](u) [lbl](u\n2) " +
    "Bad autolinks: <ftp://x> <http://> <https://bad space> <https://unclosed " +
    "Bad code/em: ``a`b`` ``   `` `unclosed ** spaced ** _ spaced _ ~single~ ####### NotH7 #NoSpace ###    "
  let tricky_segs = @preview.inline_preview_segments_core(tricky)
  assert_true(tricky_segs.length() > 0)
  let tricky_plain = @preview.plain_preview_text(tricky)
  assert_true(tricky_plain.contains("\\a"))
}

///|
test "stripCommentHeaderForPreview, discussion heads, closing ATX hashes, and table separators" {
  assert_eq(
    @preview.strip_comment_header_for_preview("plain body"),
    "plain body",
  )
  assert_eq(
    @preview.strip_comment_header_for_preview(
      "```comment\ntarget: m-1\nquote: 原文\n```\n批注正文",
    ),
    "批注正文",
  )
  // CRLF multiline comment fence with interior non-closing fence line and extra trailing newlines
  assert_eq(
    @preview.strip_comment_header_for_preview(
      "```comment  \r\ntarget: m-1\r\n```notclose\r\n``` \r\n\r\n\nCRLF正文",
    ),
    "CRLF正文",
  )
  // Multiline comment fence with nothing after closing fence
  assert_eq(
    @preview.strip_comment_header_for_preview("```comment\ntarget: m-1\n```"),
    "",
  )
  // Unclosed multiline comment header
  assert_eq(
    @preview.strip_comment_header_for_preview(
      "```comment\ntarget: m-1\nno close",
    ),
    "```comment\ntarget: m-1\nno close",
  )
  // Single-line flattened comment header with emoji target and embedded ```nospace
  assert_eq(
    @preview.strip_comment_header_for_preview(
      "```comment target: 🚀 quote: ```nospace ```   批注正文",
    ),
    "批注正文",
  )
  assert_eq(
    @preview.strip_comment_header_for_preview("```comment target: m-1 ```"),
    "",
  )
  assert_eq(
    @preview.strip_comment_header_for_preview("```comment target: m-1 unclosed"),
    "```comment target: m-1 unclosed",
  )

  // Discussion heads: multiline quote, escaped brackets & emoji in label, angle-bracket URL, middle-of-body with 4 newlines
  let with_head = "Intro\n\n\n\n> quoted 1\n> quoted 2\n\n— [Design \\[1\\] \\🚀](<page:p-1#sec>)\n\nActual reply"
  assert_eq(
    @preview.prepare_body_for_preview_label(with_head),
    "Intro\n\nActual reply",
  )
  // Discussion head ONLY (without_head is empty -> falls back to body)
  let only_head = "> solo quote\n\n— [Doc](https://example.test/doc)\n"
  assert_eq(@preview.prepare_body_for_preview_label(only_head), only_head)
  let only_head_eof = "> solo quote\n\n— [Doc](https://example.test/doc)"
  assert_eq(
    @preview.prepare_body_for_preview_label(only_head_eof),
    only_head_eof,
  )

  // Discussion head near-misses
  for
    near_miss in [
      "> q\nno attribution", "> q\n\n— [nl\ninlabel](url)\n\nreply", "> q\n\n— [esc\\\n](url)\n\nreply",
      "> q\n\n— [label]noparen\n\nreply", "> q\n\n— [label](<bad\n>)\n\nreply",
      "> q\n\n— [label]()\n\nreply", "> q\n\n— [label](bad space)\n\nreply",
      "> q\n\n— [label](url)\nsingle_nl",
    ] {
    assert_eq(@preview.prepare_body_for_preview_label(near_miss), near_miss)
  }

  assert_eq(
    @preview.finalize_labeled_preview("Col A | Col B\n:---: | ---: \n| 1 | 2 |"),
    "Col A | Col B 1 · 2",
  )
  assert_eq(
    @preview.compact_message_body_preview_plain("## Heading ##"),
    "**Heading**",
  )
  assert_eq(@preview.compact_message_body_preview_plain("## C#"), "**C#**")
  assert_eq(@preview.compact_message_body_preview_plain("## ###"), "**###**")
}

///|
test "pages_core getters, validators (all arms + invalid), author label/color, and briefing windows" {
  // Exercise public struct literals
  let prob = @preview.PageScheduleProblem::{ source: "s", problem: "p", }
  prob.problem = "p2"
  assert_eq(prob.problem, "p2")
  let bp = @preview.PageBriefingPage::{ pageId: "1", title: "T", at: "now", }
  assert_eq(bp.pageId, "1")
  let rev = @preview.PageRevisionMoment::{
    conversationId: "c",
    messageId: "m",
    sequence: 1.0,
  }
  assert_eq(rev.sequence, 1.0)
  let rep = @preview.PageMigrationReport::{
    pages: 1.0,
    links: 2.0,
    restrictedPages: 0.0,
  }
  assert_eq(rep.pages, 1.0)
  let src = @preview.PageMigrationSource::{
    conversationId: "c",
    name: "n",
    closed: false,
  }
  assert_true(!src.closed)
  let anchor = @preview.PageEditCursorAnchor::{
    blockId: "b1",
    charOffset: Some(4.0),
    paragraphExcerpt: None,
  }
  assert_eq(anchor.blockId, "b1")
  let metrics = @preview.SpaceDreamMetrics::{
    pageCount: 1.0,
    totalChars: 10.0,
    bloatedPages: 0.0,
    emptyOrphanPages: 0.0,
    untitledPages: 0.0,
    missingSummaryPages: 0.0,
    duplicateTitleClusters: 0.0,
    stalePages: 0.0,
    spentOneShotPrograms: 0.0,
  }
  assert_eq(metrics.pageCount, 1.0)

  assert_eq(@preview.page_body_safety_max_mib(), 16)
  assert_eq(@preview.page_body_safety_max_bytes(), 16777216)
  assert_true(!@preview.is_within_page_body_safety_ceiling(-0.1))
  assert_true(@preview.is_within_page_body_safety_ceiling(0.0))
  assert_true(@preview.is_within_page_body_safety_ceiling(16777216.0))
  assert_true(!@preview.is_within_page_body_safety_ceiling(16777217.0))
  assert_eq(@preview.page_briefing_max_days(), 365)
  assert_eq(@preview.page_document_fragment(), "prosemirror")
  assert_eq(@preview.max_message_norn_programs(), 20)
  assert_eq(@preview.space_dream_channel_created_by(), "space-dream")
  assert_eq(@preview.space_dream_channel_title(), "Memory Dream")

  for k in @preview.page_result_kinds() {
    assert_true(@preview.is_page_result_kind(k))
  }
  assert_true(!@preview.is_page_result_kind("nope"))

  for t in @preview.page_briefing_tones() {
    assert_true(@preview.is_page_briefing_tone(t))
  }
  assert_true(!@preview.is_page_briefing_tone("nope"))

  let specs = @preview.page_briefing_window_specs()
  assert_eq(specs.length(), 4)
  assert_eq(specs[0].key, "day")
  assert_eq(specs[1].key, "week")
  assert_eq(specs[2].key, "month")
  assert_eq(specs[3].key, "year")

  for v in @preview.page_cursor_trail_verbs() {
    assert_true(@preview.is_page_cursor_trail_verb(v))
  }
  assert_true(!@preview.is_page_cursor_trail_verb("nope"))

  for sc in @preview.page_cursor_trail_scopes() {
    assert_true(@preview.is_page_cursor_trail_scope(sc))
  }
  assert_true(!@preview.is_page_cursor_trail_scope("nope"))

  for fk in @preview.space_dream_finding_kinds() {
    assert_true(@preview.is_space_dream_finding_kind(fk))
  }
  assert_true(!@preview.is_space_dream_finding_kind("nope"))

  for sv in @preview.space_dream_severities() {
    assert_true(@preview.is_space_dream_severity(sv))
  }
  assert_true(!@preview.is_space_dream_severity("nope"))

  for pk in @preview.space_dream_proposal_kinds() {
    assert_true(@preview.is_space_dream_proposal_kind(pk))
  }
  assert_true(!@preview.is_space_dream_proposal_kind("nope"))

  // format_page_author_label edge cases
  assert_eq(@preview.format_page_author_label("Alice", None, None), "Alice")
  assert_eq(
    @preview.format_page_author_label("Alice", Some("cid"), None),
    "Alice",
  )
  assert_eq(
    @preview.format_page_author_label("Alice", None, Some("App")),
    "Alice",
  )
  assert_eq(
    @preview.format_page_author_label("Alice", Some("cid-1"), Some("Claude")),
    "Alice via Claude",
  )
  assert_eq(
    @preview.format_page_author_label("Alice", Some(""), Some("Claude")),
    "Alice",
  )
  assert_eq(
    @preview.format_page_author_label("Alice", Some("cid"), Some("")),
    "Alice",
  )
  let long_app = "123456789012345678901234567890123456789012345678901234567890123456789012345678901"
  assert_eq(
    @preview.format_page_author_label("Alice", Some("cid"), Some(long_app)),
    "Alice",
  )
  let long_cid = long_app + long_app + long_app + long_app
  assert_eq(
    @preview.format_page_author_label("Alice", Some(long_cid), Some("App")),
    "Alice",
  )

  // compute_page_author_color with ASCII and astral emoji surrogate pairs
  let c1 = @preview.compute_page_author_color("user", "u-123")
  assert_eq(c1.length(), 7)
  let c2 = @preview.compute_page_author_color("agent", "🤖-🚀-42")
  assert_eq(c2.length(), 7)

  // compute_page_briefing_window for day, week, month, year + negative & >9999 years
  let win_day = @preview.compute_page_briefing_window(1700001234567.0, "day")
  assert_eq(win_day.to, "2023-11-14T23:00:00.000Z")
  assert_eq(win_day.from, "2023-11-13T23:00:00.000Z")

  let win_week = @preview.compute_page_briefing_window(1700001234567.0, "week")
  assert_eq(win_week.to, "2023-11-14T23:00:00.000Z")
  assert_eq(win_week.from, "2023-11-07T23:00:00.000Z")

  let win_month = @preview.compute_page_briefing_window(
    1700001234567.0, "month",
  )
  assert_eq(win_month.to, "2023-11-14T23:00:00.000Z")

  let win_year = @preview.compute_page_briefing_window(0.0, "year")
  assert_eq(win_year.to, "1970-01-01T01:00:00.000Z")
  assert_eq(win_year.from, "1969-01-01T01:00:00.000Z")

  // Negative epoch milliseconds (before 1970 and BCE year < 0)
  let win_neg = @preview.compute_page_briefing_window(-12345.0, "day")
  assert_true(win_neg.from.has_prefix("1969-"))
  let win_bce = @preview.compute_page_briefing_window(-65000000000000.0, "day")
  assert_true(win_bce.from.has_prefix("-0"))

  // Far future year > 9999
  let win_far = @preview.compute_page_briefing_window(253500000000000.0, "day")
  assert_true(win_far.to.has_prefix("+0100"))
}

///|
test "pages_core norn run, lib, facts block parsing and message program IDs" {
  assert_true(@preview.is_supported_norn_edition("1"))
  assert_true(!@preview.is_supported_norn_edition("2"))
  assert_true(!@preview.is_supported_norn_edition("nope"))

  // Non-matching headers
  assert_true(@preview.parse_norn_run_block("") is None)
  assert_true(@preview.parse_norn_run_block("norn") is None)
  assert_true(@preview.parse_norn_run_block("ts 1 run") is None)
  assert_true(@preview.parse_norn_run_block("norn 1. run foo") is None)
  assert_true(@preview.parse_norn_run_block("norn .1 run foo") is None)
  assert_true(@preview.parse_norn_run_block("norn 1..2 run foo") is None)
  assert_true(@preview.parse_norn_run_block("norn 1 lib Review") is None)

  // Valid & invalid norn run blocks (including astral Unicode letters and >40 chars)
  match @preview.parse_norn_run_block("norn run") {
    Some(b) => {
      assert_eq(b.name, "main")
      assert_eq(b.edition, None)
      assert_eq(b.problem, None)
    }
    None => fail("expected Some")
  }
  match @preview.parse_norn_run_block(" norn  1  run  审计_𝐀-2 ") {
    Some(b) => {
      assert_eq(b.name, "审计_𝐀-2")
      assert_eq(b.edition, Some("1"))
      assert_eq(b.problem, None)
    }
    None => fail("expected Some")
  }
  match @preview.parse_norn_run_block("norn 1.2 run my_prog") {
    Some(b) => {
      assert_eq(b.edition, Some("1.2"))
      assert_true(b.problem is Some(_))
    }
    None => fail("expected Some")
  }
  for
    bad_run in [
      "norn 1 run 2nd-pass", "norn 1 run bad$char", "norn 1 run two words", "norn 1 run a12345678901234567890123456789012345678901",
    ] {
    match @preview.parse_norn_run_block(bad_run) {
      Some(b) => assert_true(b.problem is Some(_))
      None => fail("expected Some with problem")
    }
  }

  // norn lib blocks
  assert_true(@preview.parse_norn_lib_block("javascript") is None)
  match @preview.parse_norn_lib_block("norn lib Review_Lib1") {
    Some(b) => {
      assert_eq(b.name, "Review_Lib1")
      assert_eq(b.edition, None)
      assert_eq(b.problem, None)
    }
    None => fail("expected Some")
  }
  match @preview.parse_norn_lib_block("norn 1 lib Review") {
    Some(b) => assert_eq(b.problem, None)
    None => fail("expected Some")
  }
  match @preview.parse_norn_lib_block("norn 2 lib Review") {
    Some(b) => assert_true(b.problem is Some(_))
    None => fail("expected Some")
  }
  for
    bad_lib in [
      "norn lib", "norn 1 lib lowercase", "norn 1 lib Bad-Dash", "norn 1 lib A12345678901234567890123456789012345678901",
    ] {
    match @preview.parse_norn_lib_block(bad_lib) {
      Some(b) => assert_true(b.problem is Some(_))
      None => fail("expected Some")
    }
  }

  // norn facts blocks
  assert_true(@preview.parse_norn_facts_block("plain") is None)
  match @preview.parse_norn_facts_block("norn facts Site_1") {
    Some(b) => {
      assert_eq(b.typeName, "Site_1")
      assert_eq(b.problem, None)
    }
    None => fail("expected Some")
  }
  match @preview.parse_norn_facts_block("norn 1 facts _Products.Site_2") {
    Some(b) => {
      assert_eq(b.typeName, "_Products.Site_2")
      assert_eq(b.edition, Some("1"))
      assert_eq(b.problem, None)
    }
    None => fail("expected Some")
  }
  for
    bad_facts in [
      "norn facts", "norn 2 facts Products.Site", "norn 1 facts 1Bad", "norn 1 facts Products.bad-dash",
      "norn 1 facts Products.", "norn 1 facts .Site",
    ] {
    match @preview.parse_norn_facts_block(bad_facts) {
      Some(b) => assert_true(b.problem is Some(_))
      None => fail("expected Some")
    }
  }

  // norn message program IDs
  assert_eq(@preview.norn_message_program_id("msg-1", 0.0), "msg-1")
  assert_eq(@preview.norn_message_program_id("msg-1", 19.0), "msg-1#norn:19")
  let p1 = @preview.parse_norn_message_program_id_core("msg-1#norn:19")
  assert_eq(p1.messageId, "msg-1")
  assert_eq(p1.blockIndex, 19.0)
  let p_nested = @preview.parse_norn_message_program_id_core(
    "msg-1#norn:2#norn:35",
  )
  assert_eq(p_nested.messageId, "msg-1#norn:2")
  assert_eq(p_nested.blockIndex, 35.0)

  for
    fallback_id in [
      "plain-msg", "#norn:2", "msg-1#norn:", "msg-1#norn:0", "msg-1#norn:12x",
    ] {
    let parsed = @preview.parse_norn_message_program_id_core(fallback_id)
    assert_eq(parsed.messageId, fallback_id)
    assert_eq(parsed.blockIndex, 0.0)
  }
}
