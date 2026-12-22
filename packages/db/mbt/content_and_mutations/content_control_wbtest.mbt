///|
test "content_control scopes, intent, multipart, commit ref, gc, attachment" {
  assert_true(parse_content_basic_scope("space:s1").ok)
  assert_true(parse_content_basic_scope("channel:c1").ok)
  assert_false(parse_content_basic_scope("other:x").ok)

  assert_true(validate_create_content_intent_window(2000.0, 1000.0, 5000.0, None, false).ok)
  assert_false(validate_create_content_intent_window(1000.0, 1000.0, 5000.0, None, false).ok)
  assert_false(validate_create_content_intent_window(7000.0, 1000.0, 5000.0, None, false).ok)
  assert_true(validate_create_content_intent_window(2000.0, 1000.0, 5000.0, Some("summon_decision"), true).ok)
  assert_false(validate_create_content_intent_window(2000.0, 1000.0, 5000.0, Some("summon_decision"), false).ok)
  assert_false(validate_create_content_intent_window(2000.0, 1000.0, 5000.0, Some("bad"), true).ok)

  assert_true(check_existing_content_intent_match("s", "s", "sc", "sc", "h", "h", "k", "k", None, None, 10.0, 10.0, "pending", "t", "t").ok)
  assert_false(check_existing_content_intent_match("s", "s2", "sc", "sc", "h", "h", "k", "k", None, None, 10.0, 10.0, "pending", "t", "t").ok)

  let si = serialize_content_intent_json(
    "{\"intent_id\":\"i1\",\"scope_id\":\"sc\",\"content_hash\":\"h\",\"object_key\":\"k\",\"encoded_bytes\":10,\"checksum\":\"h\",\"status\":\"pending\",\"version\":1,\"multipart_upload_id\":\"up1\",\"multipart_part_bytes\":5242880,\"multipart_etags\":[\"e1\"],\"multipart_parts\":{\"1\":{\"etag\":\"e1\",\"in\":\"a\",\"out\":\"b\"}}}",
    "t1", "t2", Some("deadbeef"),
  )
  assert_true(si.length() > 40)
  let si2 = serialize_content_intent_json("{\"intent_id\":\"i2\"}", "t1", "t2", None)
  assert_true(si2.length() > 20)

  assert_true(check_held_owner_ref_json(1, "{\"ref_id\":\"r1\",\"root_set_id\":\"sc\",\"owner_kind\":\"k\",\"owner_id\":\"o\",\"storage_key\":\"sk\",\"checksum\":\"ch\",\"byte_length\":10}", "t1", "sc", "sk", "ch", 10.0).ok)
  assert_false(check_held_owner_ref_json(0, "{}", "t1", "sc", "sk", "ch", 10.0).ok)
  assert_false(check_held_owner_ref_json(2, "{}", "t1", "sc", "sk", "ch", 10.0).ok)
  assert_false(check_held_owner_ref_json(1, "{\"root_set_id\":\"other\"}", "t1", "sc", "sk", "ch", 10.0).ok)

  assert_false(check_private_record_access("summon_decision", true).ok)
  assert_false(check_private_record_access("connector_result", true).ok)
  assert_true(check_private_record_access("other", true).ok)
  assert_false(check_private_record_access("summon_decision", false).ok)
  assert_false(check_private_record_access("document_comment", false).ok)
  assert_true(check_private_record_access("other", false).ok)

  assert_true(validate_multipart_begin(5242880.0, 5242880.0, 10485760.0, 100.0).ok)
  assert_false(validate_multipart_begin(100.0, 5242880.0, 10485760.0, 100.0).ok)
  assert_false(validate_multipart_begin(5242880.0, 5242880.0, 1048576000.0, 10.0).ok)

  let pp1 = decide_multipart_part_parallel(Some("u1"), "u1", 100.0, 50.0, 1.0, "{\"1\":{\"etag\":\"e\",\"in\":\"i\",\"out\":\"o\"}}", "e", "i", "o")
  assert_true(pp1.ok && pp1.noop)
  assert_false(decide_multipart_part_parallel(Some("u2"), "u1", 100.0, 50.0, 1.0, "{}", "e", "i", "o").ok)
  assert_false(decide_multipart_part_parallel(Some("u1"), "u1", 100.0, 50.0, 3.0, "{}", "e", "i", "o").ok)
  let pp2 = decide_multipart_part_parallel(Some("u1"), "u1", 0.0, 50.0, 1.0, "{}", "e", "i", "o")
  assert_true(pp2.ok && !pp2.noop)

  let ps1 = decide_multipart_part_sequential(Some("u1"), "u1", FixedArray::from_array(["e1"]), 1.0, "e1")
  assert_true(ps1.ok && ps1.noop)
  let ps2 = decide_multipart_part_sequential(Some("u1"), "u1", FixedArray::from_array(["e1"]), 2.0, "e2")
  assert_true(ps2.ok && !ps2.noop)
  assert_false(decide_multipart_part_sequential(Some("u2"), "u1", FixedArray::from_array([]), 1.0, "e1").ok)
  assert_false(decide_multipart_part_sequential(Some("u1"), "u1", FixedArray::from_array([]), 2.0, "e2").ok)

  assert_true(validate_commit_ref_preflight(1000.0, 1000.0, "k", "k").ok)
  assert_false(validate_commit_ref_preflight(100000.0, 1000.0, "k", "k").ok)
  assert_false(validate_commit_ref_preflight(1000.0, 1000.0, "k", "k2").ok)

  assert_true(validate_commit_ref_intent_and_object(true, "pending", 2000.0, 1000.0, 1.0, 1.0, true, "k", "k", "c", "c", 10.0, 10.0).ok)
  assert_false(validate_commit_ref_intent_and_object(false, "pending", 2000.0, 1000.0, 1.0, 1.0, true, "k", "k", "c", "c", 10.0, 10.0).ok)
  assert_false(validate_commit_ref_intent_and_object(true, "pending", 2000.0, 1000.0, 2.0, 1.0, true, "k", "k", "c", "c", 10.0, 10.0).ok)
  assert_false(validate_commit_ref_intent_and_object(true, "pending", 2000.0, 1000.0, 1.0, 1.0, false, "k", "k", "c", "c", 10.0, 10.0).ok)

  assert_true(validate_content_object_immutability(true, "xmatrix.blob.v1", "k", "k", "c", "c", 10.0, 10.0, 0.0).ok)
  assert_false(validate_content_object_immutability(false, "xmatrix.blob.v1", "k", "k", "c", "c", 10.0, 10.0, 0.0).ok)

  let hex64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_true(parse_claim_decision_object_key("restricted/sc/objects/" + hex64).ok)
  assert_false(parse_claim_decision_object_key("other/sc/objects/" + hex64).ok)
  assert_false(parse_claim_decision_object_key("restricted/").ok)
  assert_false(parse_claim_decision_object_key("restricted/sc/bad/" + hex64).ok)
  assert_false(parse_claim_decision_object_key("restricted/sc/objects/short").ok)

  assert_eq(compute_gc_not_before_ms(100.0, 50.0, 10.0, 80.0), 100.0)
  assert_eq(compute_gc_not_before_ms(10.0, 50.0, 10.0, 200.0), 200.0)
  assert_eq(compute_next_app_results_expiry_ms(1000.0, 800.0, 900.0), 1100.0)
  assert_eq(compute_next_app_results_expiry_ms(1000.0, 800.0, 500.0), 1000.0)

  assert_eq(classify_attachment_kind("image/png"), "image")
  assert_eq(classify_attachment_kind("video/mp4"), "video")
  assert_eq(classify_attachment_kind("audio/mp3"), "audio")
  assert_eq(classify_attachment_kind("application/pdf"), "file")

  assert_true(validate_sealed_attachment_descriptor_json(
    "{\"attachmentId\":\"a\",\"channelId\":\"c\",\"messageId\":\"m\",\"ownerUserId\":\"u\",\"name\":\"n\",\"mimeType\":\"t\"}",
    "a", "c", "m", "u", "n", "t",
  ).ok)
  assert_false(validate_sealed_attachment_descriptor_json("bad", "a", "c", "m", "u", "n", "t").ok)
  assert_false(validate_sealed_attachment_descriptor_json("{\"attachmentId\":\"x\"}", "a", "c", "m", "u", "n", "t").ok)
}

///|
test "content_control pass 2 existing ref and expire restricted targets" {
  assert_true(validate_existing_ref_for_commit(0, "", "sc", "", "k", "", "o", "", "sk", "", "ch", 0.0, 10.0).ok)
  assert_false(validate_existing_ref_for_commit(2, "", "sc", "", "k", "", "o", "", "sk", "", "ch", 0.0, 10.0).ok)
  assert_false(validate_existing_ref_for_commit(1, "bad", "sc", "k", "k", "o", "o", "sk", "sk", "ch", "ch", 10.0, 10.0).ok)
  assert_true(validate_existing_ref_for_commit(1, "sc", "sc", "k", "k", "o", "o", "sk", "sk", "ch", "ch", 10.0, 10.0).ok)
  let t1 = build_expire_restricted_refs_targets_json(
    "[{\"root_set_id\":\"rs\",\"ref_id\":\"r1\",\"child_object_id\":\"o1\",\"storage_key\":\"sk\",\"checksum\":\"ch\",\"byte_length\":10,\"gc_not_before_ms\":5000}]",
    "t1", 1000.0, 2000.0, true,
  )
  assert_true(t1.length() > 30)
  let t2 = build_expire_restricted_refs_targets_json(
    "[{\"root_set_id\":\"rs\",\"ref_id\":\"r1\",\"child_object_id\":\"o1\",\"storage_key\":\"sk\",\"checksum\":\"ch\",\"byte_length\":10,\"gc_not_before_ms\":100}]",
    "t1", 1000.0, 2000.0, false,
  )
  assert_true(t2.length() > 30)
}
