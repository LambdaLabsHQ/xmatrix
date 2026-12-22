///|
test "page_block_storage mapping, limits, LCS, gap pairing, diff, manifests" {
  assert_eq(map_page_block_kind("heading", false), "heading")
  assert_eq(map_page_block_kind("code", true), "program")
  assert_eq(map_page_block_kind("paragraph", false), "prose")

  assert_eq(bound_page_heading_slug(None), None)
  assert_eq(bound_page_heading_slug(Some("")), None)
  assert_eq(bound_page_heading_slug(Some("intro")), Some("intro"))
  let long_slug = String::make(250, 'a')
  assert_eq(bound_page_heading_slug(Some(long_slug)).unwrap().length(), 200)

  assert_eq(check_page_blocks_limits(5, 10, FixedArray::from_array(["hi"]), 100), None)
  assert_eq(
    check_page_blocks_limits(11, 10, FixedArray::from_array(["hi"]), 100),
    Some("page_block_count_exceeds_10"),
  )
  assert_eq(
    check_page_blocks_limits(1, 10, FixedArray::from_array(["hello"]), 3),
    Some("block_body_exceeds_safety_limit"),
  )

  let existing = "[{\"blockId\":\"b1\",\"position\":\"a0\",\"localSequence\":1,\"headingSlug\":\"h1\",\"entityVersion\":1,\"blockKind\":\"heading\",\"contentHash\":\"h1\",\"body\":\"# H1\"},{\"blockId\":\"b2\",\"position\":\"a1\",\"localSequence\":2,\"headingSlug\":null,\"entityVersion\":1,\"blockKind\":\"prose\",\"contentHash\":\"p1\",\"body\":\"P1\"},{\"blockId\":\"b3\",\"position\":\"a2\",\"localSequence\":3,\"headingSlug\":null,\"entityVersion\":1,\"blockKind\":\"prose\",\"contentHash\":\"p2\",\"body\":\"P2\"},{\"blockId\":\"b4\",\"position\":\"a3\",\"localSequence\":4,\"headingSlug\":null,\"entityVersion\":1,\"blockKind\":\"prose\",\"contentHash\":\"p3\",\"body\":\"P3\"}]"
  let incoming = "[{\"body\":\"# H1 edited\",\"contentHash\":\"h1e\",\"blockKind\":\"heading\",\"headingSlug\":\"h1\"},{\"body\":\"P1\",\"contentHash\":\"p1\",\"blockKind\":\"prose\",\"headingSlug\":null},{\"body\":\"P2 edited\",\"contentHash\":\"p2e\",\"blockKind\":\"prose\",\"headingSlug\":null},{\"body\":\"NEW\",\"contentHash\":\"pn\",\"blockKind\":\"prose\",\"headingSlug\":null},{\"body\":\"P3\",\"contentHash\":\"p3\",\"blockKind\":\"prose\",\"headingSlug\":null}]"
  let m = plan_page_block_matching_json(existing, incoming)
  let diff = finalize_page_block_diff_json(
    existing,
    incoming,
    m,
    FixedArray::from_array(["a0", "a1", "a2", "a2V", "a3"]),
    FixedArray::from_array(["b-new"]),
  )
  assert_true(diff.length() > 50)
  let active = build_active_blocks_after_diff_json(existing, diff, 5.0)
  assert_true(active.length() > 50)

  // Reorder + removal + placement update
  let existing2 = "[{\"blockId\":\"x1\",\"position\":\"a5\",\"localSequence\":1,\"headingSlug\":null,\"entityVersion\":2,\"blockKind\":\"prose\",\"contentHash\":\"c1\",\"body\":\"A\"},{\"blockId\":\"x2\",\"position\":\"a2\",\"localSequence\":2,\"headingSlug\":null,\"entityVersion\":1,\"blockKind\":\"program\",\"contentHash\":\"c2\",\"body\":\"B\"},{\"blockId\":\"x3\",\"position\":\"a6\",\"localSequence\":3,\"headingSlug\":null,\"entityVersion\":1,\"blockKind\":\"prose\",\"contentHash\":\"c3\",\"body\":\"C\"}]"
  let incoming2 = "[{\"body\":\"B\",\"contentHash\":\"c2\",\"blockKind\":\"program\",\"headingSlug\":null},{\"body\":\"A\",\"contentHash\":\"c1\",\"blockKind\":\"prose\",\"headingSlug\":null}]"
  let m2 = plan_page_block_matching_json(existing2, incoming2)
  let diff2 = finalize_page_block_diff_json(
    existing2,
    incoming2,
    m2,
    FixedArray::from_array(["a1", "a5"]),
    FixedArray::from_array([]),
  )
  let active2 = build_active_blocks_after_diff_json(existing2, diff2, 4.0)
  assert_true(active2.length() > 20)

  // Empty cases + pass 3 positional fallback
  let _ = plan_page_block_matching_json("[]", "[]")
  let m3 = plan_page_block_matching_json(
    "[{\"blockId\":\"b1\",\"position\":\"a0\",\"headingSlug\":null,\"blockKind\":\"heading\",\"contentHash\":\"h1\"}]",
    "[{\"blockKind\":\"prose\",\"headingSlug\":null,\"contentHash\":\"h2\"}]",
  )
  assert_true(m3.length() > 10)

  // Greedy fallback when mid_n * mid_m > 250_000
  let big_old : Array[String] = []
  let big_new : Array[String] = []
  for i = 0; i < 501; i = i + 1 {
    big_old.push("h" + (i % 100).to_string())
    big_new.push("h" + ((i + 5) % 100).to_string())
  }
  assert_true(lcs_match_hashes(big_old, big_new).length() > 0)

  assert_eq(resolve_primary_page_author_json("[{\"kind\":\"agent\",\"id\":\"ag1\"}]").id, "ag1")
  assert_eq(resolve_primary_page_author_json("[]").id, "system")
  assert_eq(resolve_primary_page_author_json("bad").kind, "user")

  assert_eq(build_page_block_preview_json("hello"), "{\"bodyPreview\":\"hello\"}")

  assert_eq(
    extract_page_manifest_pairs_json("[\"b1\",\"b2\",123]", "{\"b1\":2,\"b2\":0}"),
    "[[\"b1\",\"2\"]]",
  )
  assert_eq(extract_page_manifest_pairs_json("bad", "{}"), "[]")

  let mapped = map_stored_page_block_rows_json(
    "[{\"block_id\":\"b1\",\"position\":\"a0\",\"local_sequence\":\"1\",\"heading_slug\":\"h\",\"entity_version\":2,\"block_kind\":\"heading\",\"content_hash\":\"c\",\"body\":\"x\"},{\"block_id\":\"b2\",\"position\":\"a1\",\"local_sequence\":2,\"heading_slug\":null,\"entity_version\":1,\"block_kind\":\"other\",\"content_hash\":\"c2\",\"body\":null}]",
  )
  assert_true(mapped.length() > 30)
}

///|
test "page_block_storage pass 2 created columns and manifest builder" {
  let cols = build_page_created_columns_json(
    "[{\"blockId\":\"b1\",\"contentHash\":\"h1\",\"body\":\"hello\",\"blockKind\":\"prose\",\"position\":\"a0\",\"headingSlug\":null}]",
    1.0, 1.0,
  )
  assert_true(cols.length() > 30)
  let mf = build_page_container_manifest_json(
    "[{\"blockId\":\"b1\",\"revision\":2}]",
    FixedArray::from_array(["b1", "b2"]),
    1,
  )
  assert_true(mf.length() > 20)
}
