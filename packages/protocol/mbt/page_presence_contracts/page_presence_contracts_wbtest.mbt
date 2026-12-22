///|
fn wrap_v(inner : String) -> String {
  "{\"v\":" + inner + "}"
}

///|
test "working presence parsers and affixes" {
  assert_eq(working_presence_actor_key("agent", "inst-1"), "agent:inst-1")

  assert_true(
    parse_working_presence_input_json(
      wrap_v("{\"verb\":\"editing\",\"blockId\":\"m1\",\"targetPageId\":\"p1\",\"charOffset\":2,\"charEnd\":5,\"object\":\"doc\",\"waitingOn\":{\"kind\":\"user\",\"id\":\"u1\"},\"since\":100}"),
    ) is Some(_),
  )
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"BAD\"}")), None)
  assert_eq(
    parse_working_presence_input_json(wrap_v("{\"verb\":\"editing\",\"charOffset\":5,\"charEnd\":2}")),
    None,
  )
  assert_eq(
    parse_working_presence_input_json(wrap_v("{\"verb\":\"editing\",\"blockId\":\" bad \"}")),
    None,
  )
  assert_eq(
    parse_working_presence_input_json(wrap_v("{\"verb\":\"editing\",\"waitingOn\":{\"kind\":\"nope\"}}")),
    None,
  )
  assert_eq(
    parse_working_presence_input_json(wrap_v("{\"verb\":\"editing\",\"since\":-1}")),
    None,
  )

  assert_true(
    parse_working_presence_record_json(
      wrap_v("{\"actor\":{\"kind\":\"user\",\"id\":\"u1\",\"name\":\"Dan\"},\"verb\":\"reading\",\"since\":50}"),
    ) is Some(_),
  )
  assert_eq(
    parse_working_presence_record_json(
      wrap_v("{\"actor\":{\"kind\":\"user\",\"id\":\"u1\"},\"verb\":\"reading\"}"),
    ),
    None,
  )
  assert_eq(
    parse_working_presence_record_json(
      wrap_v("{\"actor\":{\"kind\":\"bot\",\"id\":\"u1\"},\"verb\":\"reading\",\"since\":50}"),
    ),
    None,
  )

  let rw1 = working_presence_from_runtime_waiting_json(
    wrap_v("{\"kind\":\"agent\",\"id\":\"a1\"}"),
    wrap_v("{\"kind\":\"tool\",\"label\":\"GitHub CI checks\",\"sinceMillis\":1000}"),
    wrap_v("{\"blockId\":\"b1\"}"),
  )
  assert_true(find_sub(rw1, "\"kind\":\"ci\"", 0) >= 0)
  let rw2 = working_presence_from_runtime_waiting_json(
    wrap_v("{\"kind\":\"agent\",\"id\":\"a1\"}"),
    wrap_v("{\"kind\":\"background\",\"count\":2,\"sinceMillis\":2000}"),
    wrap_v("null"),
  )
  assert_true(find_sub(rw2, "2 background tasks", 0) >= 0)

  let lf1 = working_presence_from_live_frame_json(
    wrap_v("{\"instanceId\":\"i1\",\"state\":\"tool\",\"toolName\":\"Read\",\"toolDetail\":\"a.ts\",\"editMessageId\":\"e1\",\"workingPresence\":{\"charOffset\":1,\"charEnd\":4,\"waitingOn\":{\"kind\":\"ci\"}}}"),
    true,
    500.0,
    Some("claude:1"),
    "waiting",
    true,
    "edit",
  )
  assert_true(find_sub(lf1, "Read · a.ts", 0) >= 0)
  assert_true(find_sub(lf1, "\"blockId\":\"e1\"", 0) >= 0)
  let lf2 = working_presence_from_live_frame_json(
    wrap_v("{\"instanceId\":\"i1\",\"state\":\"idle\",\"replyToMessageId\":\"r1\"}"),
    false,
    0.0,
    None,
    "idle",
    false,
    "reply_to",
  )
  assert_true(find_sub(lf2, "\"blockId\":\"r1\"", 0) >= 0)

  let af1 = common_affix_lengths("hello world", "hello there world")
  assert_eq(af1.prefix, 6)
  assert_eq(af1.suffix, 5)
  let af2 = common_affix_lengths("a😀b", "a😃b")
  assert_eq(af2.prefix, 1)
  assert_eq(af2.suffix, 1)
}

///|
test "channel load plan compiler and hub open timings" {
  let spec = "{\"envelope\":{\"maxVisibleOpeningRows\":40,\"maxStartupCatalogRows\":100,\"maxFoldedHistoryScan\":200,\"maxDocuments\":10,\"passiveLiveEditorRowUs\":10,\"coldMarkdownRowUs\":20,\"defersPassiveLiveEditorOnFrame0\":true,\"prewarmsRestingRichAst\":true,\"maxPrePaintCommitPasses\":2,\"unpooledPortalRowUs\":5,\"syncEditorTeardownUs\":1,\"deferredPreemptUs\":2,\"vsyncPeriodUs\":16667},\"targets\":{\"switchP95\":{\"targetUs\":250000,\"maxViolBps\":500}},\"stages\":{\"s1\":{\"minFixedUs\":10,\"baseUpperUs\":20,\"queueWaitUs\":0,\"perItemUs\":1,\"itemDim\":\"openingRows\",\"perKibUs\":2,\"wireDim\":\"openWireKib\",\"tailViolBps\":10},\"startup_idb_tail_hydrate\":{\"minFixedUs\":5,\"baseUpperUs\":10,\"queueWaitUs\":0,\"perItemUs\":0,\"itemDim\":\"\",\"perKibUs\":0,\"wireDim\":\"\",\"tailViolBps\":0},\"client_cache_lookup\":{\"minFixedUs\":2,\"baseUpperUs\":4,\"queueWaitUs\":0,\"perItemUs\":0,\"itemDim\":\"\",\"perKibUs\":0,\"wireDim\":\"\",\"tailViolBps\":0}},\"plans\":{\"p1\":{\"op\":\"serial\",\"nodes\":[{\"op\":\"frame0_commit\",\"stage\":\"s1\"},{\"op\":\"vsync_paint\",\"prePaint\":{\"op\":\"parallel_all\",\"nodes\":[{\"op\":\"stage\",\"stage\":\"s1\"}]},\"paint\":{\"op\":\"asymmetric_race\",\"incomplete\":{\"op\":\"stage\",\"stage\":\"s1\"},\"fallback\":{\"op\":\"stage\",\"stage\":\"s1\"},\"complete\":{\"op\":\"stage\",\"stage\":\"s1\"},\"preservesCompleteBranch\":true}}]},\"p2\":{\"op\":\"parallel_race\",\"left\":{\"op\":\"startup_snapshot\"},\"right\":{\"op\":\"preload_completion\"}},\"cyc\":{\"op\":\"ref\",\"plan\":\"cyc\"},\"empty\":{\"op\":\"serial\",\"nodes\":[]}}}"
  let r1 = compile_channel_load_plan_dag_json("p1", spec, wrap_v("{}"))
  assert_true(r1.ok)
  assert_true(r1.result_reg >= 0)
  let r2 = compile_channel_load_plan_dag_json(
    "p2",
    spec,
    wrap_v("{\"workload\":{\"startupSnapshot\":\"complete\",\"preload\":{\"state\":\"pending\",\"remaining\":{\"lowerUs\":1,\"upperUs\":10,\"tailViolBps\":5}}}}"),
  )
  assert_true(r2.ok)
  let r2b = compile_channel_load_plan_dag_json(
    "p2",
    spec,
    wrap_v("{\"workload\":{\"startupSnapshot\":\"stale\",\"preload\":{\"state\":\"ready\"}}}"),
  )
  assert_true(r2b.ok)
  let r3 = compile_channel_load_plan_dag_json("cyc", spec, wrap_v("{}"))
  assert_false(r3.ok)
  assert_true(find_sub(r3.error_msg, "Cyclic", 0) >= 0)
  let r4 = compile_channel_load_plan_dag_json("missing", spec, wrap_v("{}"))
  assert_false(r4.ok)
  let r5 = compile_channel_load_plan_dag_json("empty", spec, wrap_v("{}"))
  assert_true(r5.ok)

  let us = normalize_hub_open_timings_us_json(
    wrap_v("{\"totalWallMs\":12.5,\"historyWallMs\":3.1,\"memoryContextWallMs\":2,\"editsAndPagesWallMs\":1,\"launchesWallMs\":1,\"privateResultsWallMs\":0.5}"),
  )
  assert_eq(us.length(), 9)
  assert_eq(us[0], 12500)
  assert_eq(us[2], 3100)
}

///|
test "agent attention stream helpers" {
  let l1 = "{\"actor\":{\"kind\":\"agent\",\"id\":\"a1\",\"name\":\"Bot\"},\"container\":{\"kind\":\"channel\",\"id\":\"c1\"},\"blockId\":\"b1\",\"charOffset\":1,\"charEnd\":3,\"verb\":\"tool\",\"object\":\"Read\",\"waitingOn\":{\"kind\":\"ci\"},\"since\":100}"
  assert_true(same_attention_locus_json(wrap_v(l1), wrap_v(l1)))
  assert_true(same_attention_locus_json(wrap_v("null"), wrap_v("null")))
  assert_false(same_attention_locus_json(wrap_v(l1), wrap_v("null")))

  let wp = locus_to_working_presence_record_json(wrap_v(l1))
  assert_true(find_sub(wp, "\"blockId\":\"b1\"", 0) >= 0)

  let prep = prepare_attention_step_json(
    wrap_v(l1),
    wrap_v("{\"kind\":\"focus\",\"actor\":{\"kind\":\"agent\",\"id\":\"a1\"},\"container\":{\"kind\":\"channel\",\"id\":\"c1\"},\"verb\":\"tool\",\"object\":\"Read · a.ts\",\"at\":200}"),
  )
  assert_true(find_sub(prep, "\"sameObject\":true", 0) >= 0)
  let prep_leave = prepare_attention_step_json(
    wrap_v(l1),
    wrap_v("{\"kind\":\"leave\",\"at\":300}"),
  )
  assert_true(find_sub(prep_leave, "\"kind\":\"leave\"", 0) >= 0)

  let fin = finalize_attention_locus_json(
    wrap_v(l1),
    wrap_v("{\"kind\":\"focus\",\"verb\":\"tool\",\"object\":\"Read · a.ts\",\"charOffset\":4,\"charEnd\":8,\"waitingOn\":{\"kind\":\"ci\"},\"at\":200}"),
    prep,
    "tool",
    100.0,
    true,
    "use_input",
  )
  assert_true(find_sub(fin, "\"charOffset\":4", 0) >= 0)
  let fin_keep = finalize_attention_locus_json(
    wrap_v(l1),
    wrap_v("{\"kind\":\"rest\",\"at\":200}"),
    prep,
    "idle",
    200.0,
    false,
    "preserve_prev",
  )
  assert_true(find_sub(fin_keep, "\"charOffset\":1", 0) >= 0)

  let evs = build_attention_diff_events_json(wrap_v(l1), wrap_v(l1), 300.0, "evict_and_focus")
  assert_true(find_sub(evs, "\"verb\":\"idle\"", 0) >= 0)
  assert_eq(build_attention_diff_events_json(wrap_v("null"), wrap_v("null"), 0.0, "noop"), "[]")
}

///|
test "public share url helpers" {
  assert_true(is_valid_public_share_id_json(wrap_v("\"abc123def456\"")))
  assert_false(is_valid_public_share_id_json(wrap_v("\"ABC123DEF456\"")))
  assert_false(is_valid_public_share_id_json(wrap_v("123")))

  assert_eq(collapse_public_slug_from_nfkd("Hello, World!"), "hello-world-")
  assert_true(can_derive_public_slug_from_title("Hello World"))
  assert_false(can_derive_public_slug_from_title("中文标题"))
  assert_true(slug_has_ascii_letter("a123"))
  assert_false(slug_has_ascii_letter("12345"))

  assert_eq(format_public_share_segment("abc123def456", Some("my-doc")), "my-doc-abc123def456")
  // UUID collision avoided
  assert_eq(
    format_public_share_segment("1234567890ab", Some("12345678-1234-1234-1234")),
    "1234567890ab",
  )

  let p1 = parse_public_share_segment("My-Doc-abc123def456")
  assert_true(p1 is Some(_))
  match p1 {
    Some(seg) => {
      assert_eq(seg.public_id, "abc123def456")
      assert_eq(seg.slug, Some("my-doc"))
    }
    None => fail("expected Some")
  }
  assert_true(
    parse_public_share_segment("12345678-1234-1234-1234-1234567890ab") is None,
  )
  let p2 = parse_public_share_segment("abc123def456")
  assert_true(p2 is Some(_))

  let cands = scan_share_short_link_candidates(
    "See https://xmatrix.page/p/doc-abc123def456#s1, and (/p/abc123def456?x=1#h).",
    "page",
  )
  assert_eq(cands.length(), 2)
  assert_false(cands[0].is_relative)
  assert_true(cands[1].is_relative)
}

///|
test "operational mention context, page blockizer, block placement" {
  assert_false(can_have_markdown_literal_or_emphasis("hello @claude"))
  assert_true(can_have_markdown_literal_or_emphasis("**@claude**"))
  assert_true(can_have_markdown_literal_or_emphasis("http://a.b"))

  let merged_only = merge_launch_ranges_only_json("[{\"start\":5,\"end\":10},{\"start\":1,\"end\":6}]")
  assert_true(find_sub(merged_only, "\"start\":1", 0) >= 0)

  let ast = "{\"type\":\"root\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":12}},\"children\":[{\"type\":\"strong\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":12}},\"children\":[{\"type\":\"text\",\"value\":\"@claude!\",\"position\":{\"start\":{\"offset\":2},\"end\":{\"offset\":10}}}]}]}"
  let ctx = extract_operational_context_from_ast_json("**@claude!**", ast, "[]")
  assert_true(find_sub(ctx, "[2,0]", 0) >= 0)
  assert_true(find_sub(ctx, "[10,12]", 0) >= 0)

  assert_true(is_operational_mention_start(5, [0, 10], [3, 15]))
  assert_false(is_operational_mention_start(12, [0, 10], [3, 15]))
  assert_eq(resolve_ast_open_boundary_pos("**@a**", 2, [2], [0]), 0)
  assert_eq(resolve_ast_open_boundary_pos("*@a*", 1, [], []), -1)
  assert_eq(resolve_ast_close_boundary_pos("**@a**", 4, [4], [6]), 6)
  assert_eq(resolve_ast_close_boundary_pos("*@a*", 3, [], []), -1)

  let off = literal_mention_source_offsets_json("hi \\@a &amp; @b\r\n", "hi @a & @b\n", "{\"&amp;\":\"&\"}")
  assert_eq(off, Some("[[8,13]]"))
  assert_eq(literal_mention_source_offsets_json("hi", "hi", "{}"), Some("[]"))

  // Page blockizer
  assert_eq(normalize_page_markdown_lf("a\r\nb\rc"), "a\nb\nc")
  let blk_json = split_page_markdown_to_blocks_json(
    "# Title\n\nBody\n\n```norn run p1\n```\n",
    "[{\"type\":\"heading\",\"depth\":1,\"start\":0,\"end\":7},{\"type\":\"paragraph\",\"start\":9,\"end\":13},{\"type\":\"code\",\"start\":15,\"end\":33,\"nornKind\":\"run\",\"nornName\":\"p1\"}]",
    "[{\"id\":\"title\",\"depth\":1,\"start\":0}]",
  )
  assert_eq(list_page_norn_run_names_from_blocks_json(blk_json), ["p1"])
  assert_eq(page_prose_length_in_range_from_blocks_json(blk_json, 33, 0, 33), 11)
  let budget = measure_page_write_budget_from_sizes_json(
    1000,
    25000,
    "[{\"id\":\"s1\",\"title\":\"S1\",\"chars\":1000}]",
    "[{\"id\":\"s1\",\"title\":\"S1\",\"chars\":16000}]",
  )
  assert_true(find_sub(budget, "\"sectionHardGrowth\":true", 0) >= 0)
  assert_true(find_sub(budget, "\"softWarn\":true", 0) >= 0)

  // Block placement
  assert_eq(effective_block_position(None, true, 5.0), Some("0000000000000000005"))
  assert_eq(effective_block_position(Some("0001A"), true, 5.0), Some("0001A"))
  assert_true(compare_block_order_core(Some("001"), Some("002"), "a", "b", false, false, false, 0.0, false, 0.0) < 0.0)
  assert_true(compare_block_order_core(None, Some("001"), "a", "b", true, false, false, 0.0, false, 0.0) > 0.0)

  let ord = "[{\"messageId\":\"m1\",\"sequence\":1},{\"messageId\":\"m2\",\"sequence\":2,\"parentMessageId\":\"m1\"},{\"messageId\":\"m3\",\"sequence\":3}]"
  let ap = resolve_append_placement_json(ord, [])
  assert_true(find_sub(ap, "\"loBlockId\":\"m3\"", 0) >= 0)
  let tgt = find_insert_placement_target(ord, "m1", [])
  assert_true(tgt.found)
  assert_eq(tgt.target_index, 0)
  let scan = scan_insert_placement_bounds(ord, 0, Some(tgt.target_pos), Some("m1"), [], None)
  assert_eq(scan.lo_index, 1)
  assert_true(scan.needs_between)
}

///|
test "page document pure algorithms" {
  let offs = page_doc_original_offsets("a\r\nb")
  assert_eq(offs, [0, 1, 3, 4])

  let spans = compute_page_source_text_spans(
    "```ts\n&amp;x\n```",
    "text",
    0,
    16,
    "&x",
    true,
    "{\"&amp;\":\"&\"}",
  )
  assert_eq(spans, [6, 11, 11, 12])
  let ic_spans = compute_page_source_text_spans("` a `", "inlineCode", 0, 5, "a", false, "{}")
  assert_eq(ic_spans, [2, 3])

  let plan = plan_preserve_live_empty_paragraphs(
    [true, false, true],
    [false],
    ["", "p1", ""],
    ["p1"],
  )
  assert_eq(plan, [-1, 0, -1000000000])

  let lines : FixedArray[String] = [
    "| a | b |",
    "| :--- | ---: |",
    "\\*hi\\.\\* `\\.` $x\\_1$",
    "```",
    "\\*stay\\*",
    "```",
    "$$",
    "\\alpha",
    "$$",
    "$$a+b$$",
    "",
    "- item 1",
    "- item 2",
  ]
  let runs = page_doc_line_runs_flat(lines)
  assert_eq(runs, [0, 10, 11, 13])
  let pre = page_doc_preprocess_unescape_lines(lines)
  assert_eq(pre.lines[1], "| :--- | ---: |")
  assert_eq(pre.escaped_indices, [2])
  assert_eq(page_doc_drop_plain_escapes("\\*hi\\.\\* `\\.` $x\\_1$"), "\\*hi.\\* `\\.` $x\\_1$")
  assert_eq(page_doc_drop_all_unprotected_escapes("\\*hi\\.\\* `\\.` $x\\_1$"), "*hi.* `\\.` $x\\_1$")
  assert_true(page_doc_is_markup_escape_at("\\*hi", 0))
  assert_false(page_doc_is_markup_escape_at("\\.hi", 0))

  assert_eq(page_doc_block_key("## hi"), "## ")
  assert_eq(page_doc_block_key("1. hi"), "1. ")
  assert_eq(page_doc_block_key("> hi"), ">")
  assert_eq(page_doc_block_key("```ts"), "```")
  assert_eq(page_doc_block_key("plain"), "text")
  assert_eq(page_doc_block_key("   "), "blank")

  assert_false(page_doc_run_allows_local(lines, 0, 10))
  assert_true(page_doc_run_allows_local(lines, 11, 13))
  assert_eq(page_doc_span_starts(lines, 11, 13)[12], 12)

  assert_true(can_serialize_top_level_blocks_independently(["heading", "paragraph"]))
  assert_false(can_serialize_top_level_blocks_independently(["bullet_list", "ordered_list"]))
  assert_false(can_serialize_top_level_blocks_independently(["markdown", "paragraph"]))

  assert_eq(page_doc_block_at_index([10, 20, 30], 5), -1)
  assert_eq(page_doc_block_at_index([10, 20, 30], 25), 1)
  assert_eq(page_doc_removed_text_from_tokens(["hello", "  \n ", "world"]), "hello world")

  let tr = page_doc_trim_common_string_span(["a", "b", "c"], ["a", "x", "c"])
  assert_eq(tr.prefix, 1)
  assert_eq(tr.suffix, 1)

  let mh = page_doc_merge_word_hunks_flat(
    [0, 1, 0, 1, 2, 1, 2, 1],
    0,
    [false, false, false],
    ["x", " ", "y"],
  )
  assert_eq(mh, [0, 3, 0, 3])
  let ch = page_doc_build_word_hunk_changes_json(
    ["old"],
    ["new"],
    [1],
    [4],
    [false],
    [0, 1, 0, 1],
  )
  assert_true(find_sub(ch, "\"kind\":\"added\"", 0) >= 0)
  assert_true(find_sub(ch, "\"kind\":\"removed\"", 0) >= 0)

  let hp = plan_page_doc_hunks_flat([0, 2, 0, 1], [0, 10], [10, 5], 0, 200)
  assert_eq(hp, [0, 1, 0, 1, 0, 1, 1, 1, 0, 10])
}

///|
test "page_presence_contracts deep branch coverage" {
  // common.mbt edge cases
  assert_eq(slice_str("abc", -1, 10), "abc")
  assert_eq(slice_str("abc", 2, 1), "")
  assert_false(starts_with_at("a", -1, "a"))
  assert_false(starts_with_ci_at("a", 0, "ab"))
  assert_false(starts_with_ci_at("ab", 0, "ac"))
  assert_eq(find_sub("abc", "", 1), 1)
  assert_eq(codepoint_count("a😀b"), 3)
  assert_eq(codepoint_slice("a😀b", 2), "a😀")
  assert_eq(bytewise_cmp("a", "b"), -1)
  assert_eq(bytewise_cmp("b", "a"), 1)
  assert_eq(bytewise_cmp("a", "ab"), -1)
  assert_eq(bytewise_cmp("ab", "a"), 1)
  assert_eq(bytewise_cmp("a", "a"), 0)
  assert_false(is_safe_int_double(0.0 / 0.0))
  assert_false(is_safe_int_double(1.0e20))
  assert_false(is_sentinel_kind(Json::null(), "u"))
  assert_false(is_sentinel_kind(Json::empty_object(), "u"))

  // working_presence.mbt edge cases
  assert_eq(parse_working_presence_input_json(""), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"\"}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"a!\"}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"ok\",\"targetPageId\":\" bad \"}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"ok\",\"charOffset\":\"x\"}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"ok\",\"charEnd\":\"x\"}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"ok\",\"object\":\" bad \"}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"ok\",\"waitingOn\":1}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"ok\",\"waitingOn\":{\"kind\":\"user\",\"id\":\" bad \"}}")), None)
  assert_eq(parse_working_presence_input_json(wrap_v("{\"verb\":\"ok\",\"since\":\"x\"}")), None)
  assert_eq(parse_working_presence_record_json(""), None)
  assert_eq(parse_working_presence_record_json(wrap_v("{}")), None)
  assert_eq(parse_working_presence_record_json(wrap_v("{\"actor\":1}")), None)
  assert_eq(parse_working_presence_record_json(wrap_v("{\"actor\":{\"kind\":\"user\",\"id\":\" bad \"}}")), None)
  assert_eq(parse_working_presence_record_json(wrap_v("{\"actor\":{\"kind\":\"user\",\"id\":\"u1\",\"name\":\" bad \"}}")), None)
  assert_eq(parse_working_presence_record_json(wrap_v("{\"actor\":{\"kind\":\"user\",\"id\":\"u1\"},\"verb\":\"BAD\"}")), None)
  assert_true(looks_like_ci_label("acid ci"))
  let _ = working_presence_from_runtime_waiting_json("", "", "")
  let _ = working_presence_from_runtime_waiting_json(
    wrap_v("{\"kind\":\"agent\",\"id\":\"a1\"}"),
    wrap_v("{\"kind\":\"background\",\"count\":1,\"sinceMillis\":1}"),
    wrap_v("{\"object\":\"  custom  \",\"waitingOn\":null}"),
  )
  let _ = working_presence_from_runtime_waiting_json(
    wrap_v("{\"kind\":\"agent\",\"id\":\"a1\"}"),
    wrap_v("{\"kind\":\"background\",\"count\":0,\"sinceMillis\":1}"),
    wrap_v("{\"waitingOn\":{\"kind\":\"user\",\"id\":\"u1\"}}"),
  )
  let _ = working_presence_from_live_frame_json("", false, 0.0, None, "idle", false, "")
  let _ = working_presence_from_live_frame_json(
    wrap_v("{\"instanceId\":\"i\",\"state\":\"tool\",\"workMessageId\":\"w1\",\"anchorMessageId\":\"a1\",\"replyMessageId\":\"r1\",\"workingPresence\":{\"blockId\":\"x1\",\"since\":42}}"),
    true,
    10.0,
    None,
    "tool",
    true,
    "explicit",
  )
  let _ = working_presence_from_live_frame_json(wrap_v("{\"instanceId\":\"i\",\"state\":\"thinking\",\"workMessageId\":\"w1\"}"), true, 10.0, None, "thinking", true, "work")
  let _ = working_presence_from_live_frame_json(wrap_v("{\"instanceId\":\"i\",\"state\":\"thinking\",\"anchorMessageId\":\"a1\"}"), true, 10.0, None, "thinking", true, "anchor")
  let _ = working_presence_from_live_frame_json(wrap_v("{\"instanceId\":\"i\",\"state\":\"writing\",\"replyMessageId\":\"r1\"}"), true, 10.0, None, "writing", true, "reply")
  let af_surr = common_affix_lengths("x😀", "y😃")
  assert_eq(af_surr.suffix, 0)

  // channel_load_plan.mbt edge cases
  let bad_spec_res = compile_channel_load_plan_dag_json("p", "invalid", wrap_v("{}"))
  assert_false(bad_spec_res.ok)
  let dims_spec = "{\"envelope\":{\"maxVisibleOpeningRows\":1,\"maxStartupCatalogRows\":2,\"maxFoldedHistoryScan\":3,\"maxDocuments\":4,\"vsyncPeriodUs\":1000},\"targets\":{\"switchP95\":{\"maxViolBps\":500}},\"stages\":{\"s_all\":{\"minFixedUs\":1,\"baseUpperUs\":2,\"queueWaitUs\":0,\"perItemUs\":1,\"itemDim\":\"catalogRows\",\"perKibUs\":1,\"wireDim\":\"historyWireKib\",\"tailViolBps\":0},\"s2\":{\"minFixedUs\":1,\"baseUpperUs\":2,\"queueWaitUs\":0,\"perItemUs\":1,\"itemDim\":\"historyRows\",\"perKibUs\":1,\"wireDim\":\"pagesWireKib\",\"tailViolBps\":0},\"s3\":{\"minFixedUs\":1,\"baseUpperUs\":2,\"queueWaitUs\":0,\"perItemUs\":1,\"itemDim\":\"linkedPages\",\"perKibUs\":1,\"wireDim\":\"unknownDim\",\"tailViolBps\":0},\"s4\":{\"minFixedUs\":1,\"baseUpperUs\":2,\"queueWaitUs\":0,\"perItemUs\":1,\"itemDim\":\"uniquePageBlocks\",\"perKibUs\":1,\"wireDim\":\"launchMessages\",\"tailViolBps\":0}},\"plans\":{\"ok\":{\"op\":\"serial\",\"nodes\":[{\"op\":\"stage\",\"stage\":\"s_all\"},{\"op\":\"stage\",\"stage\":\"s2\"},{\"op\":\"stage\",\"stage\":\"s3\"},{\"op\":\"stage\",\"stage\":\"s4\"}]},\"bad_node\":123,\"no_op\":{},\"bad_stage\":{\"op\":\"stage\",\"stage\":\"nope\"},\"bad_ref\":{\"op\":\"ref\",\"plan\":\"nope\"},\"bad_ser\":{\"op\":\"serial\",\"nodes\":[{\"op\":\"stage\",\"stage\":\"s_all\"},{\"op\":\"stage\",\"stage\":\"nope\"}]},\"bad_vp1\":{\"op\":\"vsync_paint\",\"prePaint\":{\"op\":\"stage\",\"stage\":\"nope\"},\"paint\":{\"op\":\"stage\",\"stage\":\"s_all\"}},\"bad_vp2\":{\"op\":\"vsync_paint\",\"prePaint\":{\"op\":\"stage\",\"stage\":\"s_all\"},\"paint\":{\"op\":\"stage\",\"stage\":\"nope\"}},\"bad_ar1\":{\"op\":\"asymmetric_race\",\"incomplete\":{\"op\":\"stage\",\"stage\":\"nope\"},\"fallback\":{\"op\":\"stage\",\"stage\":\"s_all\"},\"complete\":{\"op\":\"stage\",\"stage\":\"s_all\"}},\"bad_ar2\":{\"op\":\"asymmetric_race\",\"incomplete\":{\"op\":\"stage\",\"stage\":\"s_all\"},\"fallback\":{\"op\":\"stage\",\"stage\":\"nope\"},\"complete\":{\"op\":\"stage\",\"stage\":\"s_all\"}},\"bad_ar3\":{\"op\":\"asymmetric_race\",\"incomplete\":{\"op\":\"stage\",\"stage\":\"s_all\"},\"fallback\":{\"op\":\"stage\",\"stage\":\"s_all\"},\"complete\":{\"op\":\"stage\",\"stage\":\"nope\"}},\"pr_inv\":{\"op\":\"parallel_race\",\"left\":{\"op\":\"preload_completion\"},\"right\":{\"op\":\"stage\",\"stage\":\"s_all\"}},\"bad_pr_r\":{\"op\":\"parallel_race\",\"left\":{\"op\":\"stage\",\"stage\":\"s_all\"},\"right\":{\"op\":\"stage\",\"stage\":\"nope\"}},\"bad_pr_l\":{\"op\":\"parallel_race\",\"left\":{\"op\":\"stage\",\"stage\":\"nope\"},\"right\":{\"op\":\"stage\",\"stage\":\"s_all\"}}}}"
  assert_true(compile_channel_load_plan_dag_json("ok", dims_spec, wrap_v("{\"stageOverrides\":{\"s_all\":{\"minFixedUs\":5}},\"preservesCompleteBranchOverride\":false}")).ok)
  assert_true(compile_channel_load_plan_dag_json("pr_inv", dims_spec, wrap_v("{\"workload\":{\"preload\":{\"state\":\"invalid\"}}}")).ok)
  for bad_plan in ["bad_node", "no_op", "bad_stage", "bad_ref", "bad_ser", "bad_vp1", "bad_vp2", "bad_ar1", "bad_ar2", "bad_ar3", "bad_pr_r", "bad_pr_l"] {
    assert_false(compile_channel_load_plan_dag_json(bad_plan, dims_spec, wrap_v("{}")).ok)
  }
  assert_eq(normalize_hub_open_timings_us_json(wrap_v("{\"totalWallMs\":-5,\"historyWallMs\":999999999}")).length(), 9)

  // agent_attention_stream.mbt edge cases
  assert_false(same_waiting_on_opt(Some(Json::empty_object()), None))
  assert_false(same_waiting_on_opt(Some(Json::number(1.0)), Some(Json::number(2.0))))
  assert_eq(locus_to_working_presence_record_json(""), "{}")
  assert_eq(locus_to_working_presence_record_json(wrap_v("1")), "{}")
  let _ = prepare_attention_step_json("", "")
  let _ = prepare_attention_step_json(
    wrap_v("null"),
    wrap_v("{\"kind\":\"focus\",\"actor\":{\"kind\":\"agent\",\"id\":\"a\"},\"container\":{\"kind\":\"channel\",\"id\":\"c\"},\"verb\":\"thinking\",\"fallbackBlockId\":\"fb\",\"explicitSince\":123,\"at\":200}"),
  )
  let _ = finalize_attention_locus_json("", "", "bad", "idle", 1.0, false, "clear")
  assert_true(find_sub(build_attention_diff_events_json(wrap_v("{\"actor\":{\"kind\":\"agent\",\"id\":\"a\"},\"container\":{\"kind\":\"channel\",\"id\":\"c\"},\"verb\":\"thinking\",\"since\":1}"), wrap_v("null"), 2.0, "evict_prev"), "\"idle\"", 0) >= 0)
  assert_true(find_sub(build_attention_diff_events_json(wrap_v("null"), wrap_v("{\"actor\":{\"kind\":\"agent\",\"id\":\"a\"},\"container\":{\"kind\":\"channel\",\"id\":\"c\"},\"verb\":\"thinking\",\"since\":1}"), 2.0, "focus_next"), "\"thinking\"", 0) >= 0)

  // operational_mention_context.mbt edge cases (autolink recovery + all branches)
  assert_false(can_have_markdown_literal_or_emphasis(""))
  assert_false(all_emphasis_delimiters("abc", 2, 1))
  assert_false(all_emphasis_delimiters("abc", 0, 2))
  let body_al = "see www.example.com and\r\n  mailto:a@b.com and https://x.test/1  "
  let ast_al = "{\"type\":\"root\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":" +
    body_al.length().to_string() +
    "}},\"children\":[{\"type\":\"paragraph\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":" +
    body_al.length().to_string() +
    "}},\"children\":[{\"type\":\"text\",\"value\":\"see \"},{\"type\":\"link\",\"url\":\"http://www.example.com\",\"children\":[{\"type\":\"text\",\"value\":\"www.example.com\"}]},{\"type\":\"text\",\"value\":\" and\\r\\nmailto:\"},{\"type\":\"link\",\"url\":\"mailto:a@b.com\",\"children\":[{\"type\":\"text\",\"value\":\"a@b.com\"}]},{\"type\":\"text\",\"value\":\" and \"},{\"type\":\"link\",\"url\":\"https://x.test/1\",\"children\":[{\"type\":\"text\",\"value\":\"https://x.test/1\"}]}]}]}"
  let _ = extract_operational_context_from_ast_json(body_al, ast_al, "[]")
  // Exact match autolink recovery with CRLF and trailing spaces
  let body_al2 = "hi www.x.co\r\n  https://a.b  "
  let ast_al2 = "{\"type\":\"root\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":" +
    body_al2.length().to_string() +
    "}},\"children\":[{\"type\":\"paragraph\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":" +
    body_al2.length().to_string() +
    "}},\"children\":[{\"type\":\"text\",\"value\":\"hi \"},{\"type\":\"link\",\"url\":\"http://www.x.co\",\"children\":[{\"type\":\"text\",\"value\":\"www.x.co\"}]},{\"type\":\"text\",\"value\":\"\\n\"},{\"type\":\"link\",\"url\":\"https://a.b\",\"children\":[{\"type\":\"text\",\"value\":\"https://a.b\"}]}]}]}"
  let res_al2 = extract_operational_context_from_ast_json(body_al2, ast_al2, "[]")
  assert_true(find_sub(res_al2, "\"start\":3", 0) >= 0)
  // Unmappable unpositioned literal -> fails closed [0, len]
  let ast_unmap = "{\"type\":\"root\",\"children\":[{\"type\":\"code\",\"value\":\"x\"}]}"
  let res_unmap = extract_operational_context_from_ast_json("abc", ast_unmap, "[]")
  assert_true(find_sub(res_unmap, "\"end\":3", 0) >= 0)
  assert_eq(resolve_ast_open_boundary_pos("@a", 0, [], []), 0)
  assert_eq(resolve_ast_open_boundary_pos(" @a", 1, [], []), 1)
  assert_eq(resolve_ast_open_boundary_pos("***@a***", 3, [3], [1]), -1)
  assert_eq(resolve_ast_close_boundary_pos("@a", 2, [], []), 2)
  assert_eq(resolve_ast_close_boundary_pos("@a ", 2, [], []), 2)
  assert_eq(resolve_ast_close_boundary_pos("***@a***", 5, [5], [7]), -1)
  assert_eq(
    literal_mention_source_offsets_json("&#x40;&#64;&;\u0000\r@x", "@@&;\uFFFD\n@x", "{\"&#x40;\":\"@\",\"&#64;\":\"@\"}"),
    Some("[[6,15]]"),
  )
  assert_eq(literal_mention_source_offsets_json("@a", "mismatch@", "{}"), None)

  // page_blockizer.mbt edge cases
  assert_eq(split_page_markdown_to_blocks_json("   ", "[]", "[]"), "[]")
  let gap_blk = split_page_markdown_to_blocks_json(
    "\nraw1\n\n# H\n\nraw2\n",
    "[{\"type\":\"heading\",\"depth\":2,\"start\":7,\"end\":10},{\"type\":\"paragraph\",\"start\":-1,\"end\":-1}]",
    "[]",
  )
  assert_true(find_sub(gap_blk, "\"raw\"", 0) >= 0)
  assert_eq(page_prose_length_in_range_from_blocks_json(gap_blk, 17, 10, 5), 0)

  // block_placement.mbt edge cases
  assert_eq(effective_block_position(None, true, 0.0), None)
  assert_eq(effective_block_position(None, true, 1.0e20), None)
  assert_eq(effective_block_position(None, false, 0.0), None)
  assert_eq(default_pos_from_seq(1000000000000000000.0), None)
  assert_eq(compare_block_order_core(Some("001"), Some("001"), "a", "b", false, false, false, 0.0, false, 0.0), -1.0)
  assert_true(compare_block_order_core(None, None, "a", "b", false, false, true, 10.0, true, 20.0) < 0.0)
  let _ = resolve_append_placement_json("bad", [])
  let _ = resolve_append_placement_json("[{\"id\":\"x1\"},{\"id\":\"x2\"}]", ["x2"])
  assert_false(find_insert_placement_target("bad", "m1", []).found)
  let _ = scan_insert_placement_bounds("bad", 0, None, None, [], None)
  // Unpositioned subtree child + excluded + fallback saturated branches
  let ord_unpos = "[{\"messageId\":\"m1\",\"position\":\"005\"},{\"id\":\"skip\"},{\"messageId\":\"m2\",\"parentMessageId\":\"m1\"},{\"messageId\":\"m3\",\"position\":\"001\"}]"
  let sc1 = scan_insert_placement_bounds(ord_unpos, 0, Some("005"), Some("m1"), ["skip"], Some("005"))
  assert_eq(sc1.lo_index, 2)
  let sc2 = scan_insert_placement_bounds("[{\"messageId\":\"m1\"},{\"messageId\":\"m2\"}]", 0, None, None, [], None)
  assert_true(sc2.has_hi_index)
  let sc3 = scan_insert_placement_bounds("[{\"messageId\":\"m1\",\"position\":\"005\"},{\"messageId\":\"m2\",\"position\":\"009\"}]", 0, Some("005"), None, [], Some("009"))
  assert_false(sc3.needs_between)
  let sc4 = scan_insert_placement_bounds("[{\"messageId\":\"m1\",\"position\":\"005\"},{\"messageId\":\"m2\"}]", 0, Some("005"), None, [], None)
  assert_false(sc4.needs_between)

  // page_document.mbt edge cases
  assert_true(is_fence_open_prefix("   ~~~", 0, 6))
  assert_false(is_fence_open_prefix("  ", 0, 2))
  assert_false(is_fence_open_prefix("abc", 0, 3))
  let sp_miss = compute_page_source_text_spans("a*b", "text", 0, 3, "abz", false, "{}")
  assert_eq(sp_miss, [0, 1, 2, 3, -1, -1])
  let plan2 = plan_preserve_live_empty_paragraphs(
    [true, false, true, false, true, false, true],
    [true, false, false, true, false, true],
    ["", "A", "", "X", "", "Z", ""],
    ["", "A", "Y", "", "Z", ""],
  )
  assert_true(plan2.length() > 0)
  assert_eq(tidy_table_delimiter_line("> | :--- | :---: |   "), Some("> | :--- | :---: |"))
  assert_eq(tidy_table_delimiter_line("| |"), None)
  assert_eq(tidy_table_delimiter_line("| abc |"), None)
  assert_eq(tidy_table_delimiter_line("| ---"), None)
  assert_eq(tidy_table_delimiter_line("| : |"), None)
  let prot = page_doc_protected_inline_spans_flat("`unclosed $$$ $$a\\$+b$$ $x$")
  assert_true(prot.length() >= 4)
  assert_true(page_doc_is_offset_protected(prot, prot[0]))
  assert_false(page_doc_is_offset_protected(prot, 0))
  assert_eq(page_doc_block_key("* item"), "* ")
  assert_eq(page_doc_block_key("2) item"), "2) ")
  assert_eq(page_doc_block_key("~~~js"), "~~~")
  assert_false(page_doc_run_allows_local(["[ref]: https://a.b"], 0, 1))
  assert_false(page_doc_run_allows_local(["[^fn]: note"], 0, 1))
  let sp_s = page_doc_span_starts(["# H", "a", "1. b", "* c"], 0, 4)
  assert_eq(sp_s, [0, 0, 2, 3])
  let ch2 = page_doc_build_word_hunk_changes_json(
    ["old", " "],
    [" ", "new", " "],
    [0, 1, 4],
    [1, 4, 5],
    [false, false, false],
    [0, 2, 0, 3],
  )
  assert_true(find_sub(ch2, "\"kind\":\"added\"", 0) >= 0)
  // Pure deletion hunk (put_len == 0)
  let ch3 = page_doc_build_word_hunk_changes_json(
    ["gone"],
    ["stay"],
    [0],
    [4],
    [false],
    [0, 1, 1, 0],
  )
  assert_true(find_sub(ch3, "\"kind\":\"removed\"", 0) >= 0)
  let hp2 = plan_page_doc_hunks_flat([1, 1, 1, 2], [0, 10], [10, 5], 0, 200)
  assert_eq(hp2.length(), 10)
}

///|
test "final 95+ coverage for block_placement and operational_mention_context" {
  // block_placement.mbt: fallback_saturated when lo_position_override >= hi_pos (not possible unless hi_pos > lo_pos? wait: hi_pos is found with cand_pos > effective_lo_pos! So lp < hp always when hi_pos is Some, and when effective_lo_pos is Some and cand_pos is None, has_hi_index is false!)
  // Test node_key_id_from_map with empty map (returns "")
  assert_eq(node_key_id_from_map(Map([])), "")
  // operational_mention_context.mbt: invalid ast, plain_autolink_text edge cases, autolink_source_ranges mismatch, match_char_ref_len edges
  assert_true(find_sub(extract_operational_context_from_ast_json("abc", "bad", "[]"), "\"end\":3", 0) >= 0)
  assert_eq(plain_autolink_text(Map([])), None)
  let lk_no_url : Map[String, Json] = Map([])
  lk_no_url["type"] = Json::string("link")
  assert_eq(plain_autolink_text(lk_no_url), None)
  let lk_bad_ch : Map[String, Json] = Map([])
  lk_bad_ch["type"] = Json::string("link")
  lk_bad_ch["url"] = Json::string("https://a.b")
  lk_bad_ch["children"] = Json::array([])
  assert_eq(plain_autolink_text(lk_bad_ch), None)
  let lk_empty_txt : Map[String, Json] = Map([])
  lk_empty_txt["type"] = Json::string("link")
  lk_empty_txt["url"] = Json::string("https://a.b")
  let txt0 : Map[String, Json] = Map([])
  txt0["type"] = Json::string("text")
  txt0["value"] = Json::string("")
  lk_empty_txt["children"] = Json::array([Json::object(txt0)])
  assert_eq(plain_autolink_text(lk_empty_txt), None)
  // autolink_source_ranges returning None on non-matching body & missing pos
  assert_true(autolink_source_ranges("abc", Map([])) is None)
  let bad_src_json = "{\"type\":\"paragraph\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":5}},\"children\":[{\"type\":\"text\",\"value\":\"hello\"},{\"type\":\"emphasis\"}]}"
  match parse_json_opt(bad_src_json) {
    Some(Object(m)) => assert_true(autolink_source_ranges("hello", m) is None)
    _ => fail("expected obj")
  }
  let cr_src_json = "{\"type\":\"paragraph\",\"position\":{\"start\":{\"offset\":0},\"end\":{\"offset\":5}},\"children\":[{\"type\":\"text\",\"value\":\"a\\nb\"}]}"
  match parse_json_opt(cr_src_json) {
    Some(Object(m)) => assert_true(autolink_source_ranges("a\r x", m) is None)
    _ => fail("expected obj")
  }
  // match_char_ref_len edges
  assert_eq(match_char_ref_len("abc", 0), 0)
  assert_eq(match_char_ref_len("&", 0), 0)
  assert_eq(match_char_ref_len("&#", 0), 0)
  assert_eq(match_char_ref_len("&#x", 0), 0)
  assert_eq(match_char_ref_len("&#xG;", 0), 0)
  assert_eq(match_char_ref_len("&#99999999;", 0), 0)
  assert_eq(match_char_ref_len("&abc", 0), 0)
}
