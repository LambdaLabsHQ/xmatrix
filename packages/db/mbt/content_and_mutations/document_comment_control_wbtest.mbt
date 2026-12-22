///|
test "document_comment_control chunking, cursors, read plans, confirm, row mapping" {
  let ranges = compute_cutover_chunk_ranges(
    FixedArray::from_array([100, 100, 100, 200]),
    2,
    250,
  )
  assert_eq(ranges.length(), 3)
  assert_eq(ranges[0].start, 0)
  assert_eq(ranges[0].end, 2)
  assert_eq(ranges[1].start, 2)
  assert_eq(ranges[1].end, 3)
  assert_eq(ranges[2].start, 3)
  assert_eq(ranges[2].end, 4)
  assert_eq(compute_cutover_chunk_ranges(FixedArray::from_array([]), 100, 1000).length(), 0)

  assert_eq(compute_cutover_cursor_pos(Some("abc"), "5"), "abc")
  assert_eq(compute_cutover_cursor_pos(None, "42"), "0000000000000000042")
  assert_eq(compute_cutover_cursor_pos(Some(""), "12345678901234567890"), "12345678901234567890")

  assert_eq(select_document_blocks_read_plan(50.0, true, false, false, false, false, false).mode, "endpoints")
  assert_eq(select_document_blocks_read_plan(50.0, false, true, false, false, false, false).mode, "before_seq")
  assert_eq(select_document_blocks_read_plan(50.0, false, false, true, true, false, false).mode, "before_pair")
  assert_eq(select_document_blocks_read_plan(50.0, false, false, true, false, false, false).mode, "before_pos")
  let ap = select_document_blocks_read_plan(0.0, false, false, false, false, true, true)
  assert_true(ap.mode == "after_pair" && ap.forward && ap.fetch_limit == 2)
  let apo = select_document_blocks_read_plan(500.0, false, false, false, false, true, false)
  assert_true(apo.mode == "after_pos" && apo.forward && apo.fetch_limit == 201)
  assert_eq(select_document_blocks_read_plan(10.0, false, false, false, false, false, false).mode, "tail")

  assert_false(decide_cutover_confirm(false, "document", true, 5.0, true, 5.0, "1", "1", 5.0).confirmed)
  assert_false(decide_cutover_confirm(true, "hybrid", true, 5.0, true, 5.0, "1", "1", 5.0).confirmed)
  assert_true(decide_cutover_confirm(true, "document", true, 4.0, false, 0.0, "99", "99", 5.0).confirmed)
  assert_true(decide_cutover_confirm(true, "document", false, 0.0, true, 5.0, "1", "2", 5.0).confirmed)
  assert_false(decide_cutover_confirm(true, "document", true, 2.0, true, 3.0, "1", "2", 5.0).confirmed)

  let c1 = map_document_comment_row_json(
    "{\"comment_id\":\"cm1\",\"channel_id\":\"ch1\",\"anchor_block_id\":\"b1\",\"end_block_id\":\"b2\",\"cross_source\":false,\"source_spans_json\":[{\"s\":1}],\"restricted_page_ids\":[\"p1\"],\"payload_json\":{\"anchorKind\":\"document\"},\"status\":\"resolved\",\"author_user_id\":\"u1\",\"author_label\":\"Alice\",\"version\":2}",
    "t1", "t2",
  )
  assert_true(c1.length() > 20)
  let c2 = map_document_comment_row_json(
    "{\"comment_id\":\"cm2\",\"channel_id\":\"ch1\",\"cross_source\":true,\"status\":\"resolving\",\"author_user_id\":\"u1\",\"author_label\":\"Bob\",\"version\":1}",
    "t1", "t2",
  )
  assert_true(c2.length() > 20)
  let c3 = map_document_comment_row_json("{\"status\":\"open\"}", "t1", "t2")
  assert_true(c3.length() > 20)

  let b1 = map_document_block_row_json(
    "{\"block_id\":\"b1\",\"position\":\"a0\",\"legacy_sequence\":7,\"block_kind\":\"prose\",\"annotations\":[],\"body\":\"hi\",\"entity_version\":1,\"author_kind\":\"user\",\"author_id\":\"u1\",\"attachments_json\":[],\"metadata_json\":{\"x\":1}}",
    Some("t3"), "t1", "t2",
  )
  assert_true(b1.length() > 20)
  let b2 = map_document_block_row_json("{\"block_id\":\"b2\"}", None, "t1", "t2")
  assert_true(b2.length() > 20)

  assert_eq(
    extract_attachment_presentation_residual_json("{\"width\":100,\"height\":200,\"other\":1}"),
    Some("{\"width\":100,\"height\":200}"),
  )
  assert_eq(extract_attachment_presentation_residual_json("{\"other\":1}"), None)
  assert_eq(extract_attachment_presentation_residual_json("bad"), None)

  assert_eq(prepare_document_comment_payload_json("{\"a\":1}", false), "{\"a\":1}")
  assert_eq(
    prepare_document_comment_payload_json("{\"a\":1}", true),
    "{\"a\":1,\"anchorKind\":\"document\"}",
  )
  assert_eq(prepare_document_comment_payload_json("bad", true), "bad")

  // Exercise remaining common helpers used across modules
  assert_true(has_control_char("a\nb"))
  assert_false(has_control_char("abc"))
  assert_eq(utf8_byte_len("aé中😀"), 10)
  assert_true(json_get_nonempty_trimmed(parse_json_obj("{\"a\":\" hi \"}").unwrap(), "a") == Some("hi"))
  assert_true(json_get_nonempty_trimmed(parse_json_obj("{\"a\":\"   \"}").unwrap(), "a") is None)
  assert_true(json_get_nonempty_trimmed(parse_json_obj("{}").unwrap(), "a") is None)
  assert_true(is_uuid_lower_36("11111111-2222-3333-4444-555555555555"))
  assert_false(is_uuid_lower_36("11111111X2222-3333-4444-555555555555"))
  assert_false(is_uuid_lower_36("11111111-2222-3333-4444-55555555555Z"))
  assert_true(parse_double_ascii("+42") == Some(42.0))
  assert_true(parse_double_ascii("") is None)
  assert_true(parse_double_ascii("-") is None)
  assert_true(parse_double_ascii("12x") is None)
  assert_eq(json_as_str(Some(jbool(true))), "true")
  assert_eq(json_as_str(Some(jbool(false))), "false")
  assert_eq(json_as_str(Some(jnum(1.5))), "1.5")
  assert_true(json_is_truthy_str(Some(jnum(5.0))) == Some("5"))
  assert_true(json_is_truthy_str(Some(jnum(0.0))) is None)
  assert_true(json_is_truthy_str(Some(jbool(true))) == Some("true"))
  assert_true(parse_json_any("{\"v\":{\"\\u0000$xm\":\"u\"}}") is None)
  let wrapped = parse_json_obj("{\"v\":{\"a\":1,\"drop\":{\"\\u0000$xm\":\"u\"},\"dt\":{\"\\u0000$xm\":\"d\"},\"arr\":[{\"k\":2}]}}").unwrap()
  assert_true(wrapped.contains("a") && !wrapped.contains("drop") && wrapped.contains("dt"))
}

///|
test "document_comment_control pass 2 cutover parity and move batch" {
  assert_true(validate_cutover_head_and_parity(true, "document", 5.0, 5.0, 0.0, 0.0).ok)
  assert_false(validate_cutover_head_and_parity(false, "document", 5.0, 5.0, 0.0, 0.0).ok)
  assert_false(validate_cutover_head_and_parity(true, "document", 5.0, 5.0, 1.0, 2.0).ok)
  let batch = build_flow_comment_move_batch_json(
    "[{\"id\":\"cm1\",\"blockId\":\"b1\",\"anchor\":{\"endChunkId\":\"b2\"},\"expectedVersion\":1},{\"id\":\"cm2\",\"blockId\":\"b3\",\"anchor\":{},\"expectedVersion\":2}]",
  )
  assert_true(batch.length() > 30)
}
