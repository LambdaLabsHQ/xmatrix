///|
test "channel_document_adapter transclusions, editable check, unique span, alignment, indices" {
  // Transclusion candidate scanning with fences (backticks and tildes) and CRLF
  assert_eq(@doc_connectors.scan_transclusion_candidate_lines_json("no refs"), "[]")
  let md = "See page:1234\r\n```md\npage:ignored\n```\n~~~\npage:ignored2\n~~~\nAfter PAGE:5678"
  let cands = @doc_connectors.scan_transclusion_candidate_lines_json(md)
  assert_true(cands.contains("See page:1234"))
  assert_false(cands.contains("page:ignored"))
  assert_true(cands.contains("After PAGE:5678"))

  // Collaborative editable check
  assert_true(
    @doc_connectors.is_collaborative_editable_chunk_json(
      "{\"v\":{\"authorKind\":\"user\",\"messageKind\":\"xmatrix.message.text\",\"metadata\":{}}}",
      false,
    ),
  )
  assert_false(
    @doc_connectors.is_collaborative_editable_chunk_json(
      "{\"v\":{\"authorKind\":\"system\"}}",
      false,
    ),
  )
  assert_false(
    @doc_connectors.is_collaborative_editable_chunk_json(
      "{\"v\":{\"messageKind\":\"xmatrix.message.text\"}}",
      true,
    ),
  )
  assert_false(
    @doc_connectors.is_collaborative_editable_chunk_json(
      "{\"v\":{\"messageKind\":\"xmatrix.other\"}}",
      false,
    ),
  )
  assert_false(
    @doc_connectors.is_collaborative_editable_chunk_json(
      "{\"v\":{\"metadata\":{\"provenance\":\"system_fact\"}}}",
      false,
    ),
  )
  assert_false(
    @doc_connectors.is_collaborative_editable_chunk_json(
      "{\"v\":{\"metadata\":{\"isEvent\":true}}}",
      false,
    ),
  )
  assert_false(
    @doc_connectors.is_collaborative_editable_chunk_json(
      "{\"v\":{\"metadata\":{\"xmatrixQuestionnaire\":{}}}}",
      false,
    ),
  )

  // locateUniqueTextSpanMbt
  assert_false(
    @doc_connectors.locate_unique_text_span_mbt("hello", "", false, "", false, "").ok,
  )
  let sp_ok = @doc_connectors.locate_unique_text_span_mbt(
    "foo bar baz bar qux", "bar", true, "baz ", true, " qux",
  )
  assert_true(sp_ok.ok)
  assert_eq(sp_ok.start, 12)
  assert_eq(sp_ok.end, 15)
  let sp_amb = @doc_connectors.locate_unique_text_span_mbt(
    "aa aa aa", "aa", false, "", false, "",
  )
  assert_false(sp_amb.ok)
  assert_eq(sp_amb.code, "ambiguous_match")
  let sp_miss = @doc_connectors.locate_unique_text_span_mbt(
    "hello", "world", false, "", false, "",
  )
  assert_false(sp_miss.ok)
  assert_eq(sp_miss.code, "target_not_found")

  // prepareWindowTokenAlignment
  let c_ids : FixedArray[String] = ["b1", "b2", "b3"]
  let c_starts : FixedArray[Int] = [0, 7, 14]
  let c_ends : FixedArray[Int] = [5, 12, 19]
  let empty_prep = @doc_connectors.prepare_window_token_alignment(
    c_ids, c_starts, c_ends, 19, false, "", false, "",
  )
  assert_true(empty_prep.isEmptyToken)
  assert_false(empty_prep.validSubslice)

  let sub_prep = @doc_connectors.prepare_window_token_alignment(
    c_ids, c_starts, c_ends, 19, true, "b2", true, "b3",
  )
  assert_true(sub_prep.validSubslice)
  assert_eq(sub_prep.offsetShift, 7)
  assert_eq(sub_prep.actualTotalChars, 12)

  let bad_prep = @doc_connectors.prepare_window_token_alignment(
    c_ids, c_starts, c_ends, 19, true, "b3", true, "b1",
  )
  assert_false(bad_prep.validSubslice)

  // findChunkIndicesForSpan
  let idx = @doc_connectors.find_chunk_indices_for_span(c_starts, c_ends, 8, 16)
  assert_eq(idx.startIdx, 1)
  assert_eq(idx.endIdx, 2)
  let empty_idx = @doc_connectors.find_chunk_indices_for_span([], [], 0, 0)
  assert_eq(empty_idx.startIdx, 0)
}

///|
test "channel_document_adapter window projection and anchor locator" {
  let msgs = "[{\"messageId\":\"m0\",\"sequence\":1,\"effectivePosition\":\"a0\",\"body\":\"gone\",\"isRecalled\":true,\"isDeleted\":false,\"visible\":false,\"editable\":true},{\"messageId\":\"m1\",\"sequence\":2,\"effectivePosition\":\"a1\",\"entityVersion\":3,\"body\":\"Hello\",\"isRecalled\":false,\"isDeleted\":false,\"visible\":true,\"editable\":true,\"annotations\":[{\"id\":\"c1\"}],\"attachments\":[{\"id\":\"a1\",\"objectKey\":\"k1\",\"contentHash\":\"h1\",\"size\":10,\"mimeType\":\"image/png\",\"name\":\"p.png\"},{\"bad\":true}],\"attachmentMediaRefs\":[\"media://1\",\"\"],\"hasAttachments\":true,\"transclusions\":[{\"pageId\":\"p1\",\"sectionSlug\":\"s1\",\"rawToken\":\"page:p1#s1\",\"tokenStart\":0,\"tokenEnd\":5}]},{\"messageId\":\"m2\",\"sequence\":3,\"effectivePosition\":\"a2\",\"body\":\"World\",\"isRecalled\":false,\"isDeleted\":false,\"visible\":true,\"editable\":true}]"
  let win = @doc_connectors.project_channel_document_window_json(
    "ch-1", msgs, true, true, 10.0, true, 5.0,
  )
  assert_true(win.contains("\"text\":\"Hello\\n\\nWorld\""))
  assert_true(win.contains("\"beforeCursor\":1"))
  assert_true(win.contains("\"historyHeadSequence\":10"))
  assert_true(win.contains("\"mediaRef\":\"media://1\""))
  assert_true(win.contains("\"sectionSlug\":\"s1\""))

  // Empty visible window with recalledCarrierBlockId
  let empty_msgs = "[{\"messageId\":\"m0\",\"body\":\"gone\",\"isRecalled\":true,\"isDeleted\":false,\"visible\":false,\"editable\":true}]"
  let empty_win = @doc_connectors.project_channel_document_window_json(
    "ch-1", empty_msgs, false, false, 0.0, false, 0.0,
  )
  assert_true(empty_win.contains("\"recalledCarrierBlockId\":\"m0\""))

  // Anchor locator: empty window, block range, docOffset range, quote, bare partial docOffset, out-of-slice
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      empty_win, "{}", 0, false, 0, 0,
    ).contains("\"target_not_found\""),
  )

  let a_range = @doc_connectors.plan_locate_document_anchor_json(
    win,
    "{\"startBlockId\":\"m1\",\"startCharOffset\":1,\"endBlockId\":\"m2\",\"endCharOffset\":3,\"quote\":\"ello\\n\\nWor\"}",
    0,
    true,
    0,
    12,
  )
  assert_true(a_range.contains("\"ok\":true"))
  assert_true(a_range.contains("\"rawAnchorDoc\":1"))
  assert_true(a_range.contains("\"rawFocusDoc\":10"))

  // Endpoint error branches
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win,
      "{\"range\":{\"anchor\":{\"blockId\":\"missing\"},\"focus\":{\"blockId\":\"m1\"}}}",
      0,
      true,
      0,
      12,
    ).contains("\"target_not_found\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win,
      "{\"range\":{\"anchor\":{\"blockId\":\"m1\",\"charOffset\":99},\"focus\":{\"blockId\":\"m1\"}}}",
      0,
      true,
      0,
      12,
    ).contains("\"window_mismatch\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win,
      "{\"range\":{\"anchor\":{\"blockId\":\"m1\",\"charOffset\":1,\"docOffset\":99},\"focus\":{\"blockId\":\"m1\"}}}",
      0,
      true,
      0,
      12,
    ).contains("\"window_mismatch\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win,
      "{\"range\":{\"anchor\":{\"docOffset\":2},\"focus\":{\"docOffset\":5}}}",
      0,
      false,
      0,
      12,
    ).contains("\"window_mismatch\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win,
      "{\"range\":{\"anchor\":{\"docOffset\":2},\"focus\":{\"docOffset\":5}}}",
      0,
      true,
      0,
      12,
    ).contains("\"ok\":true"),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win,
      "{\"range\":{\"anchor\":{},\"focus\":{}}}",
      0,
      true,
      0,
      12,
    ).contains("\"target_not_found\""),
  )

  // Quote-only lookup & bare docOffset
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win, "{\"quote\":\"World\"}", 0, true, 0, 12,
    ).contains("\"rawAnchorDoc\":7"),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win, "{\"quote\":\"missing\"}", 0, true, 0, 12,
    ).contains("\"target_not_found\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win, "{\"docOffset\":0,\"docEnd\":5}", 0, false, 0, 12,
    ).contains("\"window_mismatch\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win, "{\"docOffset\":0,\"docEnd\":99}", 0, true, 0, 12,
    ).contains("\"window_mismatch\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      win, "{\"docOffset\":0,\"docEnd\":5,\"quote\":\"Hello\"}", 0, true, 0, 12,
    ).contains("\"clamp\":true"),
  )
}

///|
test "channel_document_adapter range edit planner, expansion, attachments, and quote truncation" {
  // Empty edits error
  assert_true(
    @doc_connectors.plan_range_edits_prepare_json("{}", "[]", false, "").contains(
      "\"target_not_found\"",
    ),
  )

  // Empty-window restore with recalledCarrierBlockId and restoreAttachments
  let empty_win = "{\"view\":{\"text\":\"\",\"totalChars\":0},\"chunks\":[],\"recalledCarrierBlockId\":\"rc1\"}"
  let restore_edits = "[{\"from\":0,\"to\":0,\"insertText\":\"Back\",\"expectedText\":\"\",\"restoreAttachments\":[{\"id\":\"a1\",\"objectKey\":\"k1\",\"contentHash\":\"h1\",\"size\":5,\"mimeType\":\"image/png\",\"name\":\"x.png\",\"slot\":1}]}]"
  let res_restore = @doc_connectors.plan_range_edits_prepare_json(
    empty_win, restore_edits, true, "proof",
  )
  assert_true(res_restore.contains("\"kind\":\"restore\""))
  assert_true(res_restore.contains("\"transactionClearProofOpId\":\"proof:rc1\""))
  assert_true(res_restore.contains("\"removeAttachmentIds\":[\"a1\"]"))

  // Empty-window append fallback & validation errors
  let res_append = @doc_connectors.plan_range_edits_prepare_json(
    empty_win, "[{\"from\":0,\"to\":0,\"insertText\":\"New\"}]", false, "",
  )
  assert_true(res_append.contains("\"kind\":\"append\""))
  assert_true(
    @doc_connectors.plan_range_edits_prepare_json(
      empty_win, "[{\"from\":0,\"to\":0,\"insertText\":\"New\",\"expectedText\":\"bad\"}]", false, "",
    ).contains("\"revision_conflict\""),
  )
  assert_true(
    @doc_connectors.plan_range_edits_prepare_json(
      empty_win, "[{\"from\":1,\"to\":1,\"insertText\":\"New\"}]", false, "",
    ).contains("\"target_not_found\""),
  )

  // Multi-chunk window with attachments & slot remapping + fenced/inline code preservation
  let att1 = "{\"id\":\"a1\",\"objectKey\":\"k1\",\"contentHash\":\"h1\",\"size\":1,\"mimeType\":\"image/png\",\"name\":\"1.png\"}"
  let att2 = "{\"id\":\"a2\",\"objectKey\":\"k2\",\"contentHash\":\"h2\",\"size\":2,\"mimeType\":\"image/png\",\"name\":\"2.png\"}"
  let b1 = "Img ![one](attachment:1) `![code](attachment:1)`"
  let b2 = "```\n![fenced](attachment:1)\n```\n![two](attachment:1)"
  let b3 = "Tail"
  let text = b1 + "\n\n" + b2 + "\n\n" + b3
  let s1 = 0
  let e1 = b1.length()
  let s2 = e1 + 2
  let e2 = s2 + b2.length()
  let s3 = e2 + 2
  let e3 = s3 + b3.length()
  let win_json = "{\"view\":{\"text\":" +
    Json::string(text).stringify() +
    ",\"totalChars\":" +
    text.length().to_string() +
    "},\"chunks\":[{\"chunkId\":\"c1\",\"start\":" +
    s1.to_string() +
    ",\"end\":" +
    e1.to_string() +
    ",\"body\":" +
    Json::string(b1).stringify() +
    ",\"editable\":true,\"hasAttachments\":true,\"attachments\":[" +
    att1 +
    "]},{\"chunkId\":\"c2\",\"start\":" +
    s2.to_string() +
    ",\"end\":" +
    e2.to_string() +
    ",\"body\":" +
    Json::string(b2).stringify() +
    ",\"editable\":true,\"hasAttachments\":true,\"attachments\":[" +
    att2 +
    "]},{\"chunkId\":\"c3\",\"start\":" +
    s3.to_string() +
    ",\"end\":" +
    e3.to_string() +
    ",\"body\":" +
    Json::string(b3).stringify() +
    ",\"editable\":true,\"hasAttachments\":false}]}"

  // Merge c1 + c2 and remove a1 -> a2 moves from slot 1 to slot 1 (Wait: if we keep a1, a2 moves from slot 1 to slot 2!)
  let merge_edits = "[{\"from\":" +
    e1.to_string() +
    ",\"to\":" +
    s2.to_string() +
    ",\"insertText\":\" \"}]"
  let prep = @doc_connectors.plan_range_edits_prepare_json(
    win_json, merge_edits, false, "",
  )
  assert_true(prep.contains("\"stage\":\"groups\""))
  let prep_j = try @json.parse(prep) catch { _ => Json::null() }
  match prep_j {
    Object(pm) => {
      let fin = @doc_connectors.plan_range_edits_finalize_json(
        win_json,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("inverseEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        "{}",
      )
      assert_true(fin.contains("![two](attachment:2)"))
      assert_true(fin.contains("![fenced](attachment:1)"))
      assert_true(fin.contains("![code](attachment:1)"))
      assert_true(fin.contains("\"kind\":\"recall\""))
    }
    _ => assert_true(false)
  }

  // Test deleting middle chunk + expand left and expand right + full clear + error branches
  let simple_win = "{\"view\":{\"text\":\"AAA\\n\\nBBB\\n\\nCCC\",\"totalChars\":13},\"chunks\":[{\"chunkId\":\"c1\",\"start\":0,\"end\":3,\"body\":\"AAA\",\"editable\":true},{\"chunkId\":\"c2\",\"start\":5,\"end\":8,\"body\":\"BBB\",\"editable\":true},{\"chunkId\":\"c3\",\"start\":10,\"end\":13,\"body\":\"CCC\",\"editable\":true}]}"
  let del_mid = "[{\"from\":5,\"to\":8,\"insertText\":\"\",\"expectedText\":\"BBB\"}]"
  let p_mid = @doc_connectors.plan_range_edits_prepare_json(
    simple_win, del_mid, false, "",
  )
  assert_true(p_mid.contains("\"expandCandidate\""))
  let p_mid_j = try @json.parse(p_mid) catch { _ => Json::null() }
  match p_mid_j {
    Object(pm) => {
      let se = pm.get("sortedEdits").unwrap().stringify()
      let ie = pm.get("inverseEdits").unwrap().stringify()
      let gs = pm.get("groups").unwrap().stringify()
      let exp_l = @doc_connectors.plan_range_edits_expand_step_json(
        simple_win, se, gs, 0, true, false,
      )
      assert_true(exp_l.contains("\"firstIdx\":0"))
      let exp_r = @doc_connectors.plan_range_edits_expand_step_json(
        simple_win, se, gs, 0, false, true,
      )
      assert_true(exp_r.contains("\"lastIdx\":2"))
      let exp_j = try @json.parse(exp_l) catch { _ => Json::null() }
      match exp_j {
        Object(em) => {
          let fin = @doc_connectors.plan_range_edits_finalize_json(
            simple_win,
            se,
            ie,
            em.get("groups").unwrap().stringify(),
            "{}",
          )
          assert_true(fin.contains("\"nextBody\":\"AAA\\n\\n\""))
        }
        _ => assert_true(false)
      }
    }
    _ => assert_true(false)
  }

  // Clear entire window
  let clear_all = "[{\"from\":0,\"to\":13,\"insertText\":\"\"}]"
  let p_clr = @doc_connectors.plan_range_edits_prepare_json(
    simple_win, clear_all, false, "",
  )
  let p_clr_j = try @json.parse(p_clr) catch { _ => Json::null() }
  match p_clr_j {
    Object(pm) => {
      let fin = @doc_connectors.plan_range_edits_finalize_json(
        simple_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("inverseEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        "{}",
      )
      assert_true(fin.contains("\"clearsEntireWindow\":true"))
      assert_true(fin.contains("\"clearedAnchorBlockId\":\"c1\""))
    }
    _ => assert_true(false)
  }

  // Single-chunk fast path via singleSlices
  let single_edit = "[{\"from\":0,\"to\":3,\"insertText\":\"ZZZ\"}]"
  let p_sin = @doc_connectors.plan_range_edits_prepare_json(
    simple_win, single_edit, false, "",
  )
  let p_sin_j = try @json.parse(p_sin) catch { _ => Json::null() }
  match p_sin_j {
    Object(pm) => {
      let fin = @doc_connectors.plan_range_edits_finalize_json(
        simple_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("inverseEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        "{\"0\":{\"localStart\":0,\"localEnd\":3}}",
      )
      assert_true(fin.contains("\"nextBody\":\"ZZZ\""))
      assert_true(fin.contains("\"caretCandidate\""))
    }
    _ => assert_true(false)
  }

  // Error branches: out of bounds, overlap, stale expectedText, readonly, missing removeAttachmentId
  assert_true(
    @doc_connectors.plan_range_edits_prepare_json(
      simple_win, "[{\"from\":0,\"to\":99,\"insertText\":\"x\"}]", false, "",
    ).contains("\"window_mismatch\""),
  )
  assert_true(
    @doc_connectors.plan_range_edits_prepare_json(
      simple_win,
      "[{\"from\":0,\"to\":5,\"insertText\":\"x\"},{\"from\":3,\"to\":6,\"insertText\":\"y\"}]",
      false,
      "",
    ).contains("\"overlapping_spans\""),
  )
  assert_true(
    @doc_connectors.plan_range_edits_prepare_json(
      simple_win,
      "[{\"from\":0,\"to\":3,\"insertText\":\"x\",\"expectedText\":\"NOPE\"}]",
      false,
      "",
    ).contains("\"revision_conflict\""),
  )
  let ro_win = "{\"view\":{\"text\":\"RO\",\"totalChars\":2},\"chunks\":[{\"chunkId\":\"c1\",\"start\":0,\"end\":2,\"body\":\"RO\",\"editable\":false}]}"
  assert_true(
    @doc_connectors.plan_range_edits_prepare_json(
      ro_win, "[{\"from\":0,\"to\":2,\"insertText\":\"x\"}]", false, "",
    ).contains("\"document_readonly\""),
  )

  // Attachment removal & restore errors
  let bad_rm = "[{\"from\":0,\"to\":1,\"insertText\":\"X\",\"removeAttachmentIds\":[\"missing\"]}]"
  let p_rm = @doc_connectors.plan_range_edits_prepare_json(
    simple_win, bad_rm, false, "",
  )
  let p_rm_j = try @json.parse(p_rm) catch { _ => Json::null() }
  match p_rm_j {
    Object(pm) => {
      let fin = @doc_connectors.plan_range_edits_finalize_json(
        simple_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("inverseEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        "{}",
      )
      assert_true(fin.contains("\"revision_conflict\""))
    }
    _ => assert_true(false)
  }

  // Quote truncation with trailing high surrogate
  let sb = StringBuilder()
  for _i = 0; _i < 3999; _i = _i + 1 {
    sb.write_char('a')
  }
  sb.write_char('\u{1F600}')
  let trunc = @doc_connectors.truncate_comment_quote_mbt(sb.to_string())
  assert_eq(trunc.length(), 3999)
  assert_eq(@doc_connectors.truncate_comment_quote_mbt("short"), "short")
}

///|
test "channel_document_adapter deep edge cases: fences, attachments, coalescing, opaque carriers" {
  // Leading spaces on fence open & close
  let indented_fence = "   ```txt\npage:ignored\n   ```\npage:visible"
  let ind_cands = @doc_connectors.scan_transclusion_candidate_lines_json(indented_fence)
  assert_true(ind_cands.contains("page:visible"))
  assert_false(ind_cands.contains("page:ignored"))
  // Line with only spaces + empty line
  assert_eq(@doc_connectors.scan_transclusion_candidate_lines_json("   \npage:x").contains("page:x"), true)
  // Invalid sentinel for editable check
  assert_true(@doc_connectors.is_collaborative_editable_chunk_json("bad", false))

  // Window projection with out-of-order positions (triggers earliest_pos update) and non-object entries
  let rev_pos_msgs = "[123,{\"messageId\":\"m2\",\"sequence\":5,\"effectivePosition\":\"b0\",\"body\":\"Second\",\"isRecalled\":false,\"isDeleted\":false,\"visible\":true,\"editable\":true},{\"messageId\":\"m1\",\"sequence\":2,\"effectivePosition\":\"a0\",\"body\":\"First\",\"isRecalled\":false,\"isDeleted\":false,\"visible\":true,\"editable\":true}]"
  let rev_win = @doc_connectors.project_channel_document_window_json(
    "ch", rev_pos_msgs, true, false, 0.0, false, 0.0,
  )
  assert_true(rev_win.contains("\"beforePosition\":\"a0\""))
  assert_true(rev_win.contains("\"beforeCursor\":2"))
  assert_true(
    @doc_connectors.project_channel_document_window_json(
      "ch", "bad", false, false, 0.0, false, 0.0,
    ).contains("\"chunks\":[]"),
  )

  // Anchor locator error paths: bad window json, bad query json, focus error, docOffset out of slice, range quote
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json("bad", "{}", 0, false, 0, 0).contains(
      "\"target_not_found\"",
    ),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      rev_win,
      "{\"range\":{\"anchor\":{\"blockId\":\"m2\",\"charOffset\":0},\"focus\":{\"blockId\":\"missing\"},\"quote\":\"x\"}}",
      0,
      true,
      0,
      13,
    ).contains("\"target_not_found\""),
  )
  assert_true(
    @doc_connectors.plan_locate_document_anchor_json(
      rev_win,
      "{\"range\":{\"anchor\":{\"docOffset\":99},\"focus\":{\"docOffset\":99}}}",
      0,
      true,
      0,
      13,
    ).contains("\"window_mismatch\""),
  )

  // Attachment slot remapping edge cases:
  // - multi-backtick inline code spans `` `![a](attachment:1)` ``
  // - unclosed backticks `![a](attachment:1)
  // - tilde fences ~~~ and indented fences
  // - escaped bracket in alt ![a\]b](attachment:1)
  // - non-canonical ref ![x](attachment:uuid-1)
  // - restoreAttachments with slot & without slot, duplicate restore error, out-of-range slot error
  // - removeAttachmentIds + restoreAttachments on same edit
  let att1 = "{\"id\":\"a1\",\"objectKey\":\"k1\",\"contentHash\":\"h1\",\"size\":1,\"mimeType\":\"image/png\",\"name\":\"1.png\"}"
  let att2 = "{\"id\":\"a2\",\"objectKey\":\"k2\",\"contentHash\":\"h2\",\"size\":2,\"mimeType\":\"image/png\",\"name\":\"2.png\"}"
  let b1 = "   ~~~\n![f](attachment:1)\n   ~~~\n`` ![c](attachment:1) `` `unclosed ![e\\]x](attachment:1) ![u](attachment:tmp) ![0](attachment:0) ![bad](attachment:1a)"
  let b2 = "```js\n![g](attachment:1)\n```\n![two](attachment:1)"
  let t12 = b1 + "\n\n" + b2
  let e1 = b1.length()
  let s2 = e1 + 2
  let e2 = s2 + b2.length()
  let att_win = "{\"view\":{\"text\":" +
    Json::string(t12).stringify() +
    ",\"totalChars\":" +
    t12.length().to_string() +
    "},\"chunks\":[{\"chunkId\":\"c1\",\"start\":0,\"end\":" +
    e1.to_string() +
    ",\"body\":" +
    Json::string(b1).stringify() +
    ",\"editable\":true,\"hasAttachments\":true,\"attachments\":[" +
    att1 +
    "]},{\"chunkId\":\"c2\",\"start\":" +
    s2.to_string() +
    ",\"end\":" +
    e2.to_string() +
    ",\"body\":" +
    Json::string(b2).stringify() +
    ",\"editable\":true,\"hasAttachments\":true,\"attachments\":[" +
    att2 +
    "]}]}"

  // Restore a3 at slot 1 without removing a1 -> BOTH c1 (slot 1->2) and c2 (slot 1->3) remap!
  let edit_shift_both = "[{\"from\":" +
    e1.to_string() +
    ",\"to\":" +
    s2.to_string() +
    ",\"insertText\":\" \",\"restoreAttachments\":[{\"id\":\"a3\",\"objectKey\":\"k3\",\"contentHash\":\"h3\",\"size\":3,\"mimeType\":\"image/png\",\"name\":\"3.png\",\"slot\":1}]}]"
  let p_sb = @doc_connectors.plan_range_edits_prepare_json(
    att_win, edit_shift_both, false, "",
  )
  let p_sb_j = try @json.parse(p_sb) catch { _ => Json::null() }
  match p_sb_j {
    Object(pm) => {
      let fin = @doc_connectors.plan_range_edits_finalize_json(
        att_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("inverseEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        "{}",
      )
      assert_true(fin.contains("![e\\\\]x](attachment:2)"))
      assert_true(fin.contains("![two](attachment:3)"))
    }
    _ => assert_true(false)
  }

  // Remove a1 and restore a3 at slot 1 -> a2 shifts to slot 2!
  let edit_rem_res = "[{\"from\":" +
    e1.to_string() +
    ",\"to\":" +
    s2.to_string() +
    ",\"insertText\":\" \",\"removeAttachmentIds\":[\"a1\"],\"restoreAttachments\":[{\"id\":\"a3\",\"objectKey\":\"k3\",\"contentHash\":\"h3\",\"size\":3,\"mimeType\":\"image/png\",\"name\":\"3.png\",\"slot\":1}]}]"
  let p_rr = @doc_connectors.plan_range_edits_prepare_json(
    att_win, edit_rem_res, false, "",
  )
  let p_rr_j = try @json.parse(p_rr) catch { _ => Json::null() }
  match p_rr_j {
    Object(pm) => {
      let fin = @doc_connectors.plan_range_edits_finalize_json(
        att_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("inverseEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        "{}",
      )
      assert_true(fin.contains("\"removeAttachmentIds\":[\"a3\"]"))
      assert_true(fin.contains("\"restoreAttachments\""))
      assert_true(fin.contains("![two](attachment:2)"))
    }
    _ => assert_true(false)
  }

  // Restore duplicate attachment -> revision_conflict; restore out-of-range slot -> revision_conflict
  for bad_restore in [
    "[{\"from\":0,\"to\":1,\"insertText\":\"x\",\"restoreAttachments\":[" + att1 + "]}]",
    "[{\"from\":0,\"to\":1,\"insertText\":\"x\",\"restoreAttachments\":[{\"id\":\"a9\",\"objectKey\":\"k9\",\"contentHash\":\"h9\",\"size\":1,\"mimeType\":\"image/png\",\"name\":\"9.png\",\"slot\":99}]}]",
  ] {
    let pr = @doc_connectors.plan_range_edits_prepare_json(
      att_win, bad_restore, false, "",
    )
    let pr_j = try @json.parse(pr) catch { _ => Json::null() }
    match pr_j {
      Object(pm) => {
        let fin = @doc_connectors.plan_range_edits_finalize_json(
          att_win,
          pm.get("sortedEdits").unwrap().stringify(),
          pm.get("inverseEdits").unwrap().stringify(),
          pm.get("groups").unwrap().stringify(),
          "{}",
        )
        assert_true(fin.contains("\"revision_conflict\""))
      }
      _ => assert_true(false)
    }
  }

  // Coalescing adjacent groups on expand_left AND expand_right
  let g3_win = "{\"view\":{\"text\":\"AA\\n\\nBB\\n\\nCC\",\"totalChars\":10},\"chunks\":[{\"chunkId\":\"c1\",\"start\":0,\"end\":2,\"body\":\"AA\",\"editable\":true},{\"chunkId\":\"c2\",\"start\":4,\"end\":6,\"body\":\"BB\",\"editable\":true},{\"chunkId\":\"c3\",\"start\":8,\"end\":10,\"body\":\"CC\",\"editable\":true}]}"
  // Two groups: edit c1 ("AA" -> "A1") and delete c2 ("BB" -> "") -> expand_left coalesces gi=1 into gi=0!
  let ed_coal_l = "[{\"from\":0,\"to\":2,\"insertText\":\"A1\"},{\"from\":4,\"to\":6,\"insertText\":\"\"}]"
  let p_cl = @doc_connectors.plan_range_edits_prepare_json(
    g3_win, ed_coal_l, false, "",
  )
  let p_cl_j = try @json.parse(p_cl) catch { _ => Json::null() }
  match p_cl_j {
    Object(pm) => {
      let res_l = @doc_connectors.plan_range_edits_expand_step_json(
        g3_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        1,
        true,
        false,
      )
      assert_true(res_l.contains("\"firstIdx\":0"))
      assert_true(res_l.contains("\"lastIdx\":1"))
    }
    _ => assert_true(false)
  }

  // Two groups: delete c2 ("BB" -> "") and edit c3 ("CC" -> "C1") -> expand_right coalesces gi=0 with gi=1!
  let ed_coal_r = "[{\"from\":4,\"to\":6,\"insertText\":\"\"},{\"from\":8,\"to\":10,\"insertText\":\"C1\"}]"
  let p_cr = @doc_connectors.plan_range_edits_prepare_json(
    g3_win, ed_coal_r, false, "",
  )
  let p_cr_j = try @json.parse(p_cr) catch { _ => Json::null() }
  match p_cr_j {
    Object(pm) => {
      let res_r = @doc_connectors.plan_range_edits_expand_step_json(
        g3_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        0,
        false,
        true,
      )
      assert_true(res_r.contains("\"firstIdx\":1"))
      assert_true(res_r.contains("\"lastIdx\":2"))
    }
    _ => assert_true(false)
  }

  // Opaque attachment chunk subsumed by merge -> emits edit(nextBody: "") instead of recall
  let opaque_win = "{\"view\":{\"text\":\"AA\\n\\nBB\",\"totalChars\":6},\"chunks\":[{\"chunkId\":\"c1\",\"start\":0,\"end\":2,\"body\":\"AA\",\"editable\":true},{\"chunkId\":\"c2\",\"start\":4,\"end\":6,\"body\":\"BB\",\"editable\":true,\"hasAttachments\":true}]}"
  let ed_op = "[{\"from\":1,\"to\":5,\"insertText\":\"X\"}]"
  let p_op = @doc_connectors.plan_range_edits_prepare_json(
    opaque_win, ed_op, false, "",
  )
  let p_op_j = try @json.parse(p_op) catch { _ => Json::null() }
  match p_op_j {
    Object(pm) => {
      let fin = @doc_connectors.plan_range_edits_finalize_json(
        opaque_win,
        pm.get("sortedEdits").unwrap().stringify(),
        pm.get("inverseEdits").unwrap().stringify(),
        pm.get("groups").unwrap().stringify(),
        "{}",
      )
      assert_true(fin.contains("\"chunkId\":\"c2\""))
      assert_true(fin.contains("\"nextBody\":\"\""))
    }
    _ => assert_true(false)
  }

  // Invalid window JSON on expand_step & finalize
  assert_eq(
    @doc_connectors.plan_range_edits_expand_step_json("bad", "[]", "[]", 0, false, false),
    "{}",
  )
  assert_true(
    @doc_connectors.plan_range_edits_finalize_json("bad", "[]", "[]", "[]", "{}").contains(
      "\"target_not_found\"",
    ),
  )
}
