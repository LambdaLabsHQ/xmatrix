///|
test "outline extraction skips fenced code blocks and strips inline formatting" {
  assert_eq(@channel_doc.extract_channel_document_outline_mbt("").length(), 0)

  let md = "# Intro\r\n```sh\r\n# comment\r\n~~~notclose\r\n``` trailing\r\n```\r\n  \t## **Phase 1** `core_mbt` [spec](https://xmatrix.page)   ###\n~~~~\n### Inside Tilde\n~~~~\n    ## Indented4\n####### SevenHashes\n#NoSpace\n###   ###\n\n   \n###### Final"
  let outline = @channel_doc.extract_channel_document_outline_mbt(md)
  assert_eq(outline.length(), 3)
  assert_eq(outline[0].level, 1)
  assert_eq(outline[0].title, "Intro")
  assert_eq(outline[1].level, 2)
  assert_eq(
    @channel_doc.plain_outline_heading_text(outline[1].title),
    "Phase 1 core_mbt spec",
  )
  assert_eq(outline[2].level, 6)
  assert_eq(outline[2].title, "Final")
}

///|
test "scan_markdown_heading_step and plain_outline_heading_text edge cases" {
  let s_short_tick = @channel_doc.scan_markdown_heading_step("``notfence", None, 0)
  assert_true(!(s_short_tick.matched))
  assert_eq(s_short_tick.nextFenceChar, None)

  let s_open = @channel_doc.scan_markdown_heading_step("  ~~~~ts\r", None, 0)
  assert_eq(s_open.nextFenceChar, Some("~"))
  assert_eq(s_open.nextFenceLen, 4)

  // Shorter fence or wrong char or trailing text does not close active fence
  let s_short_close = @channel_doc.scan_markdown_heading_step("~~~", Some("~"), 4)
  assert_eq(s_short_close.nextFenceChar, Some("~"))
  let s_wrong_char = @channel_doc.scan_markdown_heading_step("````", Some("~"), 4)
  assert_eq(s_wrong_char.nextFenceChar, Some("~"))
  let s_trailing = @channel_doc.scan_markdown_heading_step("~~~~ info", Some("~"), 4)
  assert_eq(s_trailing.nextFenceChar, Some("~"))
  let s_inside = @channel_doc.scan_markdown_heading_step("# Heading inside fence", Some("~"), 4)
  assert_true(!(s_inside.matched))
  assert_eq(s_inside.nextFenceChar, Some("~"))
  let s_close = @channel_doc.scan_markdown_heading_step("~~~~~  ", Some("~"), 4)
  assert_eq(s_close.nextFenceChar, None)
  assert_eq(s_close.nextFenceLen, 0)

  // plain_outline_heading_text: images, bad brackets/parens, empty link label, delims, emphasis boundaries, unicode whitespace
  let raw1 = "![logo](https://a/b.png) ![](https://a/c.png) ![bad[b](u) ![bad](u(1)) ![unclosed [link](https://x) [](https://empty) [b[c](u) [p](u(v)) [unclosed(u"
  let p1 = @channel_doc.plain_outline_heading_text(raw1)
  assert_true(p1.contains("logo"))
  assert_true(p1.contains("link"))
  assert_true(p1.contains("[](https://empty)"))

  let raw2 = "`code` `unclosed **bold** **a*b** __under__ ~~strike~~ *start* (*paren*) *end*! *q*? *c*: *s*; *d*. *m*, mid*word* *bad*tail \u{00A0}\u{1680}\u{2000}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}  ok"
  let p2 = @channel_doc.plain_outline_heading_text(raw2)
  assert_true(p2.contains("code"))
  assert_true(p2.contains("bold"))
  assert_true(p2.contains("**a*b**"))
  assert_true(p2.contains("under"))
  assert_true(p2.contains("strike"))
  assert_true(p2.contains("start (paren) end! q? c: s; d. m,"))
  assert_true(p2.contains("mid*word*"))
  assert_true(p2.contains("*bad*tail"))
}

///|
test "is_outline_eligible_channel_body_mbt branches" {
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt("", "{}")))
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt("  \t```comment", "")))
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt("```comment\nhi\n```", "")))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("```commentary\nhi\n```", ""))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("```comment_1\nhi\n```", ""))
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt("```norn", "")))
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt(" ```norn\nx\n```", "")))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("```norns\nx\n```", ""))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "{invalid"))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "[]"))
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "{\"provenance\":\"system_fact\"}")))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "{\"provenance\":\"user\"}"))
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "{\"isEvent\":true}")))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "{\"isEvent\":false}"))
  assert_true(!(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "{\"channelActivity\":{\"kind\":\"join\"}}")))
  assert_true(@channel_doc.is_outline_eligible_channel_body_mbt("# T", "{\"channelActivity\":null}"))
}

///|
test "window token, unified ref, endpoint, and directed range validators" {
  // run_json_validator empty & invalid json
  assert_eq(@channel_doc.validate_document_window_token_json(""), None)
  assert_eq(@channel_doc.validate_document_window_token_json("{bad"), None)
  assert_eq(@channel_doc.validate_document_window_token_json("[]"), None)

  // window token branches
  assert_true(
    @channel_doc.validate_document_window_token_json(
      "{\"contentRevision\":0,\"firstBlockId\":null,\"lastBlockId\":null,\"totalChars\":0}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_document_window_token_json(
      "{\"contentRevision\":3,\"firstBlockId\":\" \\t\\n\\u000b\\u000c\\r b1 \",\"lastBlockId\":\"b2\",\"totalChars\":120}",
    )
    is Some(_),
  )
  for bad_wt in [
    "{}",
    "{\"contentRevision\":-1,\"firstBlockId\":null,\"lastBlockId\":null,\"totalChars\":0}",
    "{\"contentRevision\":1.5,\"firstBlockId\":null,\"lastBlockId\":null,\"totalChars\":0}",
    "{\"contentRevision\":\"x\",\"firstBlockId\":null,\"lastBlockId\":null,\"totalChars\":0}",
    "{\"contentRevision\":1}",
    "{\"contentRevision\":1,\"totalChars\":-1}",
    "{\"contentRevision\":1,\"totalChars\":10}",
    "{\"contentRevision\":1,\"totalChars\":10,\"firstBlockId\":123,\"lastBlockId\":null}",
    "{\"contentRevision\":1,\"totalChars\":10,\"firstBlockId\":\"   \",\"lastBlockId\":\"b\"}",
    "{\"contentRevision\":1,\"totalChars\":10,\"firstBlockId\":null}",
    "{\"contentRevision\":1,\"totalChars\":10,\"firstBlockId\":null,\"lastBlockId\":123}",
    "{\"contentRevision\":1,\"totalChars\":10,\"firstBlockId\":\"b1\",\"lastBlockId\":null}",
    "{\"contentRevision\":1,\"totalChars\":10,\"firstBlockId\":null,\"lastBlockId\":\"b2\"}",
  ] {
    assert_eq(@channel_doc.validate_document_window_token_json(bad_wt), None)
  }

  // unified document ref branches
  assert_true(
    @channel_doc.validate_unified_document_ref_json(
      "{\"kind\":\"flow\",\"channelId\":\" ch-1 \"}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_unified_document_ref_json(
      "{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"p1\"}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_unified_document_ref_json(
      "{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"p1\",\"sectionSlug\":\" sec-1 \"}",
    )
    is Some(_),
  )
  for bad_ref in [
    "null",
    "{}",
    "{\"kind\":1}",
    "{\"kind\":\"other\"}",
    "{\"kind\":\"flow\"}",
    "{\"kind\":\"flow\",\"channelId\":\"\"}",
    "{\"kind\":\"flow\",\"channelId\":\"   \"}",
    "{\"kind\":\"page\"}",
    "{\"kind\":\"page\",\"spaceId\":1}",
    "{\"kind\":\"page\",\"spaceId\":\"s1\"}",
    "{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":1}",
    "{\"kind\":\"page\",\"spaceId\":\"   \",\"pageId\":\"p1\"}",
    "{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"   \"}",
    "{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"p1\",\"sectionSlug\":\"\"}",
    "{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"p1\",\"sectionSlug\":\"   \"}",
  ] {
    assert_eq(@channel_doc.validate_unified_document_ref_json(bad_ref), None)
  }

  // document endpoint branches
  assert_true(
    @channel_doc.validate_document_endpoint_json(
      "{\"blockId\":\"b1\",\"charOffset\":4,\"docOffset\":10,\"affinity\":\"before\"}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_document_endpoint_json(
      "{\"docOffset\":0,\"affinity\":\"after\"}",
    )
    is Some(_),
  )
  for bad_ep in [
    "123",
    "{}",
    "{\"blockId\":\"\"}",
    "{\"blockId\":\"b1\"}",
    "{\"blockId\":\"b1\",\"charOffset\":-1}",
    "{\"docOffset\":\"bad\"}",
    "{\"charOffset\":3}",
    "{\"docOffset\":0,\"affinity\":\"middle\"}",
  ] {
    assert_eq(@channel_doc.validate_document_endpoint_json(bad_ep), None)
  }

  // directed range branches
  let valid_range = "{\"anchor\":{\"docOffset\":1},\"focus\":{\"blockId\":\"b1\",\"charOffset\":2},\"windowToken\":{\"contentRevision\":1,\"firstBlockId\":\"b1\",\"lastBlockId\":\"b1\",\"totalChars\":10},\"quote\":\"hi\",\"contextBefore\":\"pre\",\"contextAfter\":\"post\"}"
  assert_true(@channel_doc.validate_directed_document_range_json(valid_range) is Some(_))
  for bad_rg in [
    "null",
    "{}",
    "{\"anchor\":{}}",
    "{\"anchor\":{\"docOffset\":1}}",
    "{\"anchor\":{\"docOffset\":1},\"focus\":{}}",
    "{\"anchor\":{\"docOffset\":1},\"focus\":{\"docOffset\":2},\"windowToken\":{}}",
    "{\"anchor\":{\"docOffset\":1},\"focus\":{\"docOffset\":2},\"quote\":123}",
    "{\"anchor\":{\"docOffset\":1},\"focus\":{\"docOffset\":2},\"contextBefore\":123}",
    "{\"anchor\":{\"docOffset\":1},\"focus\":{\"docOffset\":2},\"contextAfter\":123}",
  ] {
    assert_eq(@channel_doc.validate_directed_document_range_json(bad_rg), None)
  }
}

///|
test "patch and cursor request validators" {
  let wt = "\"windowToken\":{\"contentRevision\":2,\"firstBlockId\":\"b1\",\"lastBlockId\":\"b2\",\"totalChars\":50}"
  assert_true(
    @channel_doc.validate_channel_document_patch_request_json(
      "{\"mode\":\"patch\",\"oldText\":\"a\",\"newText\":\"\",\"contextBefore\":\"p\",\"contextAfter\":\"q\",\"expectedRevision\":2,\"opId\":\" op-1 \"," +
      wt +
      "}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_patch_request_json(
      "{\"mode\":\"insert_after\",\"anchorText\":\"a\",\"text\":\"b\",\"contextBefore\":\"p\"}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_patch_request_json(
      "{\"mode\":\"append\",\"text\":\"hello\"}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_patch_request_json(
      "{\"mode\":\"replace_range\",\"range\":{\"anchor\":{\"docOffset\":0},\"focus\":{\"docOffset\":2}},\"text\":\"\",\"wholeBlock\":true}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_patch_request_json(
      "{\"mode\":\"replace_range\",\"range\":{\"anchor\":{\"docOffset\":0},\"focus\":{\"docOffset\":2}},\"text\":\"x\",\"wholeBlock\":false}",
    )
    is Some(_),
  )
  for bad_patch in [
    "null",
    "{}",
    "{\"mode\":\"unknown\"}",
    "{\"mode\":\"append\",\"text\":\"hi\",\"windowToken\":{}}",
    "{\"mode\":\"append\",\"text\":\"hi\",\"expectedRevision\":-1}",
    "{\"mode\":\"append\",\"text\":\"hi\",\"opId\":\"   \"}",
    "{\"mode\":\"patch\"}",
    "{\"mode\":\"patch\",\"oldText\":\"\"}",
    "{\"mode\":\"patch\",\"oldText\":\"a\"}",
    "{\"mode\":\"patch\",\"oldText\":\"a\",\"newText\":1}",
    "{\"mode\":\"patch\",\"oldText\":\"a\",\"newText\":\"b\",\"contextBefore\":1}",
    "{\"mode\":\"insert_after\"}",
    "{\"mode\":\"insert_after\",\"anchorText\":\"\"}",
    "{\"mode\":\"insert_after\",\"anchorText\":\"a\"}",
    "{\"mode\":\"insert_after\",\"anchorText\":\"a\",\"text\":\"\"}",
    "{\"mode\":\"insert_after\",\"anchorText\":\"a\",\"text\":\"b\",\"contextAfter\":1}",
    "{\"mode\":\"append\"}",
    "{\"mode\":\"append\",\"text\":\"\"}",
    "{\"mode\":\"append\",\"text\":\"   \"}",
    "{\"mode\":\"replace_range\"}",
    "{\"mode\":\"replace_range\",\"range\":{}}",
    "{\"mode\":\"replace_range\",\"range\":{\"anchor\":{\"docOffset\":0},\"focus\":{\"docOffset\":1}}}",
    "{\"mode\":\"replace_range\",\"range\":{\"anchor\":{\"docOffset\":0},\"focus\":{\"docOffset\":1}},\"text\":1}",
    "{\"mode\":\"replace_range\",\"range\":{\"anchor\":{\"docOffset\":0},\"focus\":{\"docOffset\":1}},\"text\":\"x\",\"wholeBlock\":\"yes\"}",
  ] {
    assert_eq(@channel_doc.validate_channel_document_patch_request_json(bad_patch), None)
  }

  // cursor request
  assert_true(
    @channel_doc.validate_channel_document_cursor_request_json(
      "{\"quote\":\"hello\",\"docOffset\":2,\"docEnd\":5,\"object\":\" sec \"," +
      wt +
      ",\"range\":{\"anchor\":{\"docOffset\":2},\"focus\":{\"docOffset\":5}}}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_cursor_request_json(
      "{\"verb\":\"editing\",\"docOffset\":0}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_cursor_request_json(
      "{\"verb\":\"writing\",\"range\":{\"anchor\":{\"docOffset\":0},\"focus\":{\"docOffset\":1}}}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_cursor_request_json(
      "{\"verb\":\"reading\",\"quote\":\"q\"}",
    )
    is Some(_),
  )
  for bad_cur in [
    "null",
    "{}",
    "{\"verb\":\"flying\",\"quote\":\"q\"}",
    "{\"quote\":\"\"}",
    "{\"quote\":123}",
    "{\"docOffset\":-1}",
    "{\"docOffset\":5,\"docEnd\":-1}",
    "{\"docOffset\":5,\"docEnd\":2}",
    "{\"quote\":\"q\",\"windowToken\":{}}",
    "{\"quote\":\"q\",\"range\":{}}",
    "{\"quote\":\"q\",\"object\":\"   \"}",
    "{\"quote\":\"q\",\"object\":123}",
  ] {
    assert_eq(@channel_doc.validate_channel_document_cursor_request_json(bad_cur), None)
  }
}

///|
test "cross-source span and comment payload/create/update validators" {
  let flow_span = "{\"source\":{\"kind\":\"flow\",\"channelId\":\"c1\"},\"expectedRevision\":1,\"startBlockId\":\"b1\",\"startCharOffset\":10,\"endBlockId\":\"b2\",\"endCharOffset\":2,\"quote\":\"q\",\"passage\":{\"kind\":\"detached\"}}"
  let page_span = "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"p1\"},\"expectedRevision\":2,\"startCharOffset\":0,\"endCharOffset\":5,\"quote\":\"pq\",\"placement\":{\"blockId\":\"pb1\",\"tokenStart\":3},\"passage\":{\"kind\":\"other\"}}"
  assert_true(@channel_doc.validate_cross_source_comment_span_json(flow_span) is Some(_))
  assert_true(@channel_doc.validate_cross_source_comment_span_json(page_span) is Some(_))

  for bad_span in [
    "null",
    "{}",
    "{\"source\":{}}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"}}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":-1}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":-1}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":-1}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":1}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":5,\"endCharOffset\":2,\"quote\":\"q\"}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"startBlockId\":\"\"}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"endBlockId\":\"\"}",
    "{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\"}",
    "{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"startBlockId\":\"b1\",\"startCharOffset\":5,\"endCharOffset\":2,\"quote\":\"q\"}",
    "{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"startBlockId\":\"b1\",\"startCharOffset\":5,\"endBlockId\":\"b1\",\"endCharOffset\":2,\"quote\":\"q\"}",
    "{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"startBlockId\":\"b1\",\"startCharOffset\":0,\"endCharOffset\":2,\"quote\":\"q\",\"placement\":{\"blockId\":\"b1\",\"tokenStart\":0}}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"placement\":1}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"placement\":{}}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"placement\":{\"blockId\":1}}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"placement\":{\"blockId\":\"   \",\"tokenStart\":0}}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"placement\":{\"blockId\":\"b1\"}}",
    "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"startCharOffset\":0,\"endCharOffset\":1,\"quote\":\"q\",\"placement\":{\"blockId\":\"b1\",\"tokenStart\":-1}}",
  ] {
    assert_eq(@channel_doc.validate_cross_source_comment_span_json(bad_span), None)
  }

  // comment payload validator
  let replies_json = "[123,{},{\"id\":\"\"},{\"id\":\"r1\"},{\"id\":\"r1\",\"body\":\"\"},{\"id\":\"r1\",\"body\":\"b\"},{\"id\":\"r1\",\"body\":\"b\",\"authorLabel\":\"\"},{\"id\":\"r1\",\"body\":\"b\",\"authorLabel\":\"A\"},{\"id\":\"r1\",\"body\":\"b\",\"authorLabel\":\"A\",\"createdAt\":\"\"},{\"id\":\"r1\",\"body\":\"b\",\"authorLabel\":\"A\",\"authorKind\":\"user\",\"authorUserId\":\"u1\",\"createdAt\":\"t1\"},{\"id\":\"r2\",\"body\":\"b2\",\"authorLabel\":\"Bot\",\"authorKind\":\"agent\",\"authorInstanceId\":\"inst-1\",\"createdAt\":\"t2\"},{\"id\":\"r3\",\"body\":\"b3\",\"authorLabel\":\"A\",\"authorKind\":\"user\",\"authorUserId\":null,\"createdAt\":\"t3\"}]"
  let payload_tree = "{\"charStart\":0,\"charEnd\":5,\"endChunkId\":\"c2\",\"endCharOffset\":4,\"quote\":\"q\",\"body\":\"hello\",\"authorLabel\":\"Agent\",\"authorKind\":\"agent\",\"authorInstanceId\":\"i1\",\"createdAt\":\"2026-01-01\",\"status\":\"resolved\",\"resolvedAt\":\"2026-01-02\",\"resolvedBy\":\"Bob\",\"passage\":{\"kind\":\"tree\",\"from\":1,\"to\":5},\"sourceSpans\":[" +
    page_span +
    "],\"replies\":" +
    replies_json +
    "}"
  assert_true(@channel_doc.validate_channel_document_comment_payload_json(payload_tree) is Some(_))

  let payload_detached = "{\"charStart\":1,\"charEnd\":1,\"quote\":\"\",\"body\":\"b\",\"authorLabel\":\"U\",\"createdAt\":\"t\",\"status\":\"resolving\",\"crossSource\":true,\"passage\":{\"kind\":\"detached\"}}"
  assert_true(@channel_doc.validate_channel_document_comment_payload_json(payload_detached) is Some(_))

  let payload_open = "{\"charStart\":1,\"charEnd\":2,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"U\",\"authorKind\":\"agent\",\"authorInstanceId\":null,\"createdAt\":\"t\",\"status\":\"open\",\"passage\":{\"kind\":\"tree\",\"from\":5,\"to\":2},\"sourceSpans\":[" +
    flow_span +
    "]}"
  assert_true(@channel_doc.validate_channel_document_comment_payload_json(payload_open) is Some(_))

  for bad_cp in [
    "null",
    "{}",
    "{\"charStart\":-1}",
    "{\"charStart\":5}",
    "{\"charStart\":5,\"charEnd\":2}",
    "{\"charStart\":5,\"charEnd\":\"bad\"}",
    "{\"charStart\":0,\"charEnd\":1,\"endChunkId\":\"\"}",
    "{\"charStart\":0,\"charEnd\":1,\"endCharOffset\":-1}",
    "{\"charStart\":0,\"charEnd\":1}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":1}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\"}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"\"}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\"}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"\"}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"A\"}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"A\",\"createdAt\":\"\"}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"A\",\"createdAt\":\"t\",\"status\":\"bad\"}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"A\",\"createdAt\":\"t\",\"status\":\"open\",\"sourceSpans\":123}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"A\",\"createdAt\":\"t\",\"status\":\"open\",\"sourceSpans\":[]}",
    "{\"charStart\":0,\"charEnd\":1,\"quote\":\"q\",\"body\":\"b\",\"authorLabel\":\"A\",\"createdAt\":\"t\",\"status\":\"open\",\"sourceSpans\":[{}]}",
  ] {
    assert_eq(@channel_doc.validate_channel_document_comment_payload_json(bad_cp), None)
  }

  // comment create request validator
  let hash64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  let valid_att = "{\"attachmentId\":\"Att_1-a\",\"intentId\":\"int-1\",\"contentHash\":\"" +
    hash64 +
    "\",\"mimeType\":\"image/png\",\"name\":\"a.png\",\"encodedBytes\":42}"
  let create_ok = "{\"body\":\"\",\"attachments\":[" +
    valid_att +
    "],\"quote\":\"q\",\"docStart\":1,\"docEnd\":4,\"startBlockId\":\"b1\",\"startCharOffset\":0,\"endBlockId\":\"b2\",\"endCharOffset\":3,\"contextBefore\":\"cb\",\"contextAfter\":\"ca\",\"windowToken\":{\"contentRevision\":1,\"firstBlockId\":null,\"lastBlockId\":null,\"totalChars\":0},\"range\":{\"anchor\":{\"docOffset\":1},\"focus\":{\"docOffset\":4}},\"sourceSpans\":[" +
    flow_span +
    "]}"
  assert_true(@channel_doc.validate_channel_document_comment_create_request_json(create_ok) is Some(_))
  assert_true(
    @channel_doc.validate_channel_document_comment_create_request_json(
      "{\"body\":\"hi\",\"attachments\":null,\"docEnd\":5,\"startBlockId\":\"b1\",\"startCharOffset\":0}",
    )
    is Some(_),
  )

  for bad_cc in [
    "null",
    "{}",
    "{\"body\":\"hi\",\"attachments\":123,\"quote\":\"q\"}",
    "{\"body\":\"\",\"quote\":\"q\"}",
    "{\"body\":123,\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"attachments\":[123],\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"attachments\":[{}],\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"attachments\":[{\"attachmentId\":\"bad!id\",\"intentId\":\"i\",\"contentHash\":\"" + hash64 + "\",\"mimeType\":\"m\",\"name\":\"n\",\"encodedBytes\":1}],\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"attachments\":[{\"attachmentId\":\"a1\",\"intentId\":\"i\",\"contentHash\":\"short\",\"mimeType\":\"m\",\"name\":\"n\",\"encodedBytes\":1}],\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"attachments\":[{\"attachmentId\":\"a1\",\"intentId\":\"i\",\"contentHash\":\"G123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\",\"mimeType\":\"m\",\"name\":\"n\",\"encodedBytes\":1}],\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"attachments\":[{\"attachmentId\":\"a1\",\"intentId\":\"i\",\"contentHash\":\"" + hash64 + "\",\"mimeType\":\"m\",\"name\":\"n\",\"encodedBytes\":0}],\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"attachments\":[" + valid_att + "," + valid_att + "],\"quote\":\"q\"}",
    "{\"body\":\"hi\",\"quote\":\"\"}",
    "{\"body\":\"hi\",\"docStart\":-1}",
    "{\"body\":\"hi\",\"docStart\":5,\"docEnd\":2}",
    "{\"body\":\"hi\",\"docEnd\":-1}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"windowToken\":{}}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"startBlockId\":\"b1\"}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"endBlockId\":\"b1\"}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"startBlockId\":\"\"}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"startCharOffset\":-1}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"endBlockId\":\"\"}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"endCharOffset\":-1}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"sourceSpans\":[]}",
    "{\"body\":\"hi\"}",
    "{\"body\":\"hi\",\"quote\":\"q\",\"contextBefore\":1}",
  ] {
    assert_eq(@channel_doc.validate_channel_document_comment_create_request_json(bad_cc), None)
  }

  // comment update request validator
  assert_true(@channel_doc.validate_channel_document_comment_update_request_json("{\"action\":\"resolve\"}") is Some(_))
  assert_true(@channel_doc.validate_channel_document_comment_update_request_json("{\"action\":\"resolving\"}") is Some(_))
  assert_true(@channel_doc.validate_channel_document_comment_update_request_json("{\"action\":\"reopen\"}") is Some(_))
  assert_true(
    @channel_doc.validate_channel_document_comment_update_request_json(
      "{\"action\":\"delete\",\"source\":\"annotation\",\"version\":2}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_comment_update_request_json(
      "{\"action\":\"delete\",\"source\":\"message\",\"entries\":[{\"id\":\"m1\",\"version\":1}]}",
    )
    is Some(_),
  )
  assert_true(
    @channel_doc.validate_channel_document_comment_update_request_json(
      "{\"action\":\"reply\",\"body\":\"thanks\",\"attachments\":[" + valid_att + "]}",
    )
    is Some(_),
  )
  assert_true(@channel_doc.validate_channel_document_comment_update_request_json("{\"action\":\"crystallize\"}") is Some(_))
  assert_true(@channel_doc.validate_channel_document_comment_update_request_json("{\"action\":\"crystallize\",\"to\":\" page-1 \"}") is Some(_))

  for bad_cu in [
    "null",
    "{}",
    "{\"action\":\"other\"}",
    "{\"action\":\"delete\"}",
    "{\"action\":\"delete\",\"source\":\"annotation\"}",
    "{\"action\":\"delete\",\"source\":\"annotation\",\"version\":0}",
    "{\"action\":\"delete\",\"source\":\"annotation\",\"version\":\"x\"}",
    "{\"action\":\"delete\",\"source\":\"message\"}",
    "{\"action\":\"delete\",\"source\":\"message\",\"entries\":[]}",
    "{\"action\":\"delete\",\"source\":\"message\",\"entries\":[1]}",
    "{\"action\":\"delete\",\"source\":\"message\",\"entries\":[{\"id\":null,\"version\":1}]}",
    "{\"action\":\"delete\",\"source\":\"message\",\"entries\":[{\"id\":\"m1\",\"version\":0}]}",
    "{\"action\":\"reply\",\"body\":\"\"}",
    "{\"action\":\"crystallize\",\"to\":\"   \"}",
    "{\"action\":\"crystallize\",\"to\":123}",
  ] {
    assert_eq(@channel_doc.validate_channel_document_comment_update_request_json(bad_cu), None)
  }
}

///|
test "transaction and transaction undo validators" {
  let host_wt = "{\"contentRevision\":1,\"firstBlockId\":\"fb1\",\"lastBlockId\":\"lb1\",\"totalChars\":20}"
  let flow_tx_span = "{\"source\":{\"kind\":\"flow\",\"channelId\":\"c1\"},\"expectedRevision\":1,\"from\":0,\"to\":3,\"expectedText\":\"abc\",\"placementId\":\"p1\",\"windowToken\":" +
    host_wt +
    ",\"startBlockId\":\"b1\",\"startCharOffset\":0,\"endBlockId\":\"b1\",\"endCharOffset\":3,\"removeAttachmentIds\":[\"a1\",\" a1 \",\"a2\"],\"appendAtTail\":true}"
  let page_tx_span = "{\"source\":{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"p1\"},\"expectedRevision\":2,\"from\":1,\"to\":1,\"expectedText\":\"\",\"placement\":{\"blockId\":\"pb1\",\"tokenStart\":4,\"windowToken\":" +
    host_wt +
    "},\"appendAtTail\":false}"

  assert_true(
    @channel_doc.validate_document_transaction_request_json(
      "{\"opId\":\"tx-1\",\"insertText\":\"new\",\"spans\":[" +
      flow_tx_span +
      "," +
      page_tx_span +
      "]}",
    )
    is Some(_),
  )

  for bad_tx in [
    "null",
    "{}",
    "{\"opId\":\"\"}",
    "{\"opId\":\"tx\"}",
    "{\"opId\":\"tx\",\"insertText\":1}",
    "{\"opId\":\"tx\",\"insertText\":\"x\"}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[1]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"}}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":5,\"to\":2,\"expectedText\":\"\"}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":1}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"placementId\":\"\"}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"placement\":{}}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"placement\":1}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"placement\":{\"blockId\":null}}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"placement\":{\"blockId\":\"b\",\"tokenStart\":-1}}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"placement\":{\"blockId\":\"b\",\"tokenStart\":0,\"windowToken\":{\"contentRevision\":1,\"firstBlockId\":null,\"lastBlockId\":null,\"totalChars\":0}}}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"windowToken\":{}}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"startBlockId\":\"b1\"}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"removeAttachmentIds\":[\"a\"]}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"removeAttachmentIds\":123}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"removeAttachmentIds\":[\"   \"]}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"page\",\"spaceId\":\"s\",\"pageId\":\"p\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"appendAtTail\":true}]}",
    "{\"opId\":\"tx\",\"insertText\":\"x\",\"spans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"\",\"appendAtTail\":\"yes\"}]}",
  ] {
    assert_eq(@channel_doc.validate_document_transaction_request_json(bad_tx), None)
  }

  // undo request
  let restore_att1 = "{\"blockId\":\"b1\",\"id\":\"att1\",\"objectKey\":\"obj/1\",\"contentHash\":\"h1\",\"size\":10,\"mimeType\":\"image/png\",\"name\":\"a.png\",\"slot\":1}"
  let restore_att2 = "{\"blockId\":\"b1\",\"id\":\"att2\",\"objectKey\":\"obj/2\",\"contentHash\":\"h2\",\"size\":0,\"mimeType\":\"text/plain\",\"name\":\"b.txt\"}"
  let undo_ok = "{\"opId\":\"u-1\",\"undo\":{\"transactionGroupId\":\"txg-1\",\"inverseSpans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c1\"},\"expectedRevision\":2,\"from\":0,\"to\":3,\"expectedText\":\"new\",\"restoreText\":\"old\",\"restoreAttachments\":[" +
    restore_att1 +
    "," +
    restore_att2 +
    "]}]}}"
  assert_true(@channel_doc.validate_document_transaction_undo_request_json(undo_ok) is Some(_))

  for bad_undo in [
    "null",
    "{}",
    "{\"opId\":\"u\"}",
    "{\"opId\":\"u\",\"undo\":1}",
    "{\"opId\":\"u\",\"undo\":{}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\"}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\",\"inverseSpans\":[]}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\",\"inverseSpans\":[1]}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\",\"inverseSpans\":[{}]}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\",\"inverseSpans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"x\"}]}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\",\"inverseSpans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"x\",\"restoreText\":\"y\",\"restoreAttachments\":123}]}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\",\"inverseSpans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"x\",\"restoreText\":\"y\",\"restoreAttachments\":[{}]}]}}",
    "{\"opId\":\"u\",\"undo\":{\"transactionGroupId\":\"g\",\"inverseSpans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c\"},\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"x\",\"restoreText\":\"y\",\"restoreAttachments\":[{\"blockId\":\"b\",\"id\":\"i\",\"objectKey\":\"k\",\"contentHash\":\"h\",\"size\":1,\"mimeType\":\"m\",\"name\":\"n\",\"slot\":0}]}]}}",
  ] {
    assert_eq(@channel_doc.validate_document_transaction_undo_request_json(bad_undo), None)
  }
}
