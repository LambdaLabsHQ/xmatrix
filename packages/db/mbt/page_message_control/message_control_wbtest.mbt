///|
test "message_control patch batch, reactions, annotations, attachments" {
  assert_eq(plan_document_patch_batch_order([]).ok, false)
  assert_eq(plan_document_patch_batch_order(["m1", "m1"]).ok, false)
  let ord = plan_document_patch_batch_order(["m2", "m1"])
  assert_eq(ord.ok, true)
  assert_eq(ord.lock_order_indices[0], 1)
  assert_eq(ord.lock_order_indices[1], 0)

  assert_eq(check_locked_patch_candidate("edit", 1.0, 2.0, false, true).error_code, Some("message_version_conflict"))
  assert_eq(check_locked_patch_candidate("edit", 1.0, 1.0, true, true).error_code, Some("message_not_editable"))
  assert_eq(check_locked_patch_candidate("restore", 1.0, 1.0, false, true).error_code, Some("message_not_editable"))
  assert_eq(check_locked_patch_candidate("restore", 1.0, 1.0, true, false).needs_clear_proof, true)
  assert_eq(check_locked_patch_candidate("recall", 1.0, 1.0, false, true).ok, true)

  let r1 = plan_reaction_mutation_json("[]", "👍", "Al", "user", "u1", "m1", "c1")
  assert_eq(r1.added, true)
  let r2 = plan_reaction_mutation_json(r1.collection_json, "👍", "Bot", "agent", "a1", "m1", "c1")
  assert_eq(r2.added, true)
  let r3 = plan_reaction_mutation_json(r2.collection_json, "👍", "Al", "user", "u1", "m1", "c1")
  assert_eq(r3.added, false)
  let r4 = plan_reaction_mutation_json(r3.collection_json, "👍", "Bot", "agent", "a1", "m1", "c1")
  assert_eq(r4.added, false)
  assert_eq(r4.collection_json, "[]")
  let r5 = plan_reaction_mutation_json("[{\"emoji\":\"🔥\",\"reactors\":[]},1]", "👍", "Al", "user", "u1", "m1", "c1")
  assert_eq(r5.added, true)

  let anns = "[{\"id\":\"a1\",\"namespace\":\"doc.comment\",\"version\":2},{\"id\":\"a2\",\"namespace\":\"xmatrix.sys\",\"version\":1},1]"
  assert_eq(plan_annotation_mutation_json("document-comment", "upsert", "user", anns, "a2", 1.0, "doc.comment", false, false).error_code, Some("forbidden"))
  assert_eq(plan_annotation_mutation_json("document-comment", "upsert", "user", anns, "a1", 1.0, "doc.comment", false, false).error_code, Some("revision_conflict"))
  assert_eq(plan_annotation_mutation_json("document-comment", "remove", "agent", anns, "a1", 2.0, "doc.comment", false, false).error_code, Some("forbidden"))
  assert_eq(plan_annotation_mutation_json("document-comment", "remove", "user", anns, "a1", 2.0, "doc.comment", false, false).ok, true)
  assert_eq(plan_annotation_mutation_json("annotation", "upsert", "agent", anns, "a3", 0.0, "doc.comment", false, false).error_code, Some("forbidden"))
  assert_eq(plan_annotation_mutation_json("annotation", "upsert", "user", anns, "a2", 0.0, "doc.comment", true, false).error_code, Some("forbidden"))
  assert_eq(plan_annotation_mutation_json("annotation", "remove", "user", anns, "missing", 0.0, "doc.comment", false, false).error_code, Some("annotation_not_found"))
  assert_eq(plan_annotation_mutation_json("annotation", "upsert", "user", anns, "a3", 0.0, "doc.comment", false, false).ok, true)

  let atts = "[{\"id\":\"att1\"},1]"
  assert_eq(plan_attachment_mutation_json("remove", atts, "missing", "[]", false).error_code, Some("message_attachment_not_found"))
  assert_eq(plan_attachment_mutation_json("remove", atts, "att1", "[]", false).ok, true)
  assert_eq(plan_attachment_mutation_json("add", atts, "", "[]", true).error_code, Some("attachment_authority_invalid"))
  assert_eq(plan_attachment_mutation_json("add", atts, "", "[{\"id\":\"att1\"}]", true).error_code, Some("message_attachment_conflict"))
  let att_ok = plan_attachment_mutation_json("add", atts, "", "[{\"id\":\"att2\",\"width\":100,\"height\":null},{\"id\":\"att3\"},1]", true)
  assert_eq(att_ok.ok, true)
  assert_eq(str_contains(att_ok.upserts_json, "width"), true)
}

///|
test "message_control questionnaire, repair, ack, media, authority, search, history" {
  assert_eq(decide_questionnaire_settlement(false, false, "", "", "", false, "answered", true).action, "null")
  assert_eq(decide_questionnaire_settlement(true, true, "i1", "user", "i1", false, "withdrawn", false).action, "null")
  assert_eq(decide_questionnaire_settlement(true, false, "", "agent", "i1", true, "answered", true).action, "settled")
  assert_eq(decide_questionnaire_settlement(true, false, "", "agent", "i1", false, "answered", false).action, "null")
  assert_eq(decide_questionnaire_settlement(true, true, "i1", "agent", "i1", false, "answered", true).action, "apply")

  assert_eq(plan_sender_snapshot_repairs("agent", ["m1"]).ok, false)
  assert_eq(plan_sender_snapshot_repairs("user", ["m1", "m1"]).ok, false)
  assert_eq(plan_sender_snapshot_repairs("user", ["m2", "m1"]).sorted_indices[0], 1)

  let reps = "[{\"messageId\":\"m1\",\"expectedEntityVersion\":2,\"expectedRecordDigest\":\"d1\"}]"
  let rows_ok = "[{\"message_id\":\"m1\",\"author_kind\":\"agent\",\"author_id\":\"a1\",\"entity_version\":2,\"record_digest\":\"d1\",\"has_payload_bundle\":true},1]"
  assert_eq(verify_locked_sender_repair_candidates_json(reps, rows_ok, "a1"), true)
  assert_eq(verify_locked_sender_repair_candidates_json(reps, "[]", "a1"), false)
  assert_eq(verify_locked_sender_repair_candidates_json(reps, rows_ok, "a2"), false)
  assert_eq(verify_locked_sender_repair_candidates_json("[1]", rows_ok, "a1"), false)

  assert_eq(plan_acknowledge_sequence(false, 0.0, true, false, 0.0, false, 5.0).error_code, Some("message_not_found"))
  assert_eq(plan_acknowledge_sequence(true, 3.0, true, true, 4.0, false, 5.0).error_code, Some("invalid_command"))
  assert_eq(plan_acknowledge_sequence(true, 6.0, false, false, 0.0, false, 5.0).error_code, Some("ack_ahead_of_commit"))
  assert_eq(plan_acknowledge_sequence(false, 0.0, true, true, 4.0, false, 5.0).sequence, 4.0)
  assert_eq(plan_acknowledge_sequence(false, 0.0, false, false, 0.0, true, 5.0).sequence, 0.0)
  assert_eq(plan_acknowledge_sequence(false, 0.0, false, false, 0.0, false, 5.0).sequence, 5.0)

  let h64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_eq(filter_valid_sha256_hashes([h64, h64, "bad", "ZZZZ456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"], 10).length(), 1)
  let msizes = project_inline_media_sizes_json("[{\"checksum\":\"" + h64 + "\",\"storage_key\":\"objects/" + h64 + "\",\"byte_length\":42},{\"checksum\":\"bad\",\"storage_key\":\"x\",\"byte_length\":1},1]")
  assert_eq(str_contains(msizes, "\"bytes\":42"), true)

  assert_eq(validate_attachment_authority_row(None, None, None, None, false, 0.0, false, "", false, false, 0.0, "c1", "m1", "{}").error_status, 404)
  assert_eq(validate_attachment_authority_row(Some("c2"), Some("public"), Some("objects/" + h64), Some(h64), true, 10.0, true, h64, true, true, 1.0, "c1", "m1", "{}").error_status, 404)
  assert_eq(validate_attachment_authority_row(Some("c2"), Some("public"), Some("objects/" + h64), Some(h64), true, 10.0, true, h64, true, true, 1.0, "c1", "m1", "{\"kind\":\"thread\",\"threadRootMessageId\":\"m1\",\"threadRootChannelId\":\"c2\"}").ok, true)
  assert_eq(validate_attachment_authority_row(Some("c1"), Some("public"), Some("bad"), Some(h64), true, 10.0, false, "", true, true, 1.0, "c1", "m1", "{}").error_status, 500)
  assert_eq(validate_attachment_authority_row(Some("c1"), Some("public"), Some("objects/" + h64), Some(h64), true, 10.0, false, "", true, true, 2.0, "c1", "m1", "{}").version, 2.0)

  assert_eq(validate_search_candidates_input("sys", 10.0, 50, false, "").error_code, Some("invalid_principal"))
  assert_eq(validate_search_candidates_input("user", 0.0, 50, false, "").error_code, Some("invalid_request"))
  assert_eq(validate_search_candidates_input("agent", 10.0, 50, true, "app").error_code, Some("invalid_request"))
  assert_eq(validate_search_candidates_input("user", 10.0, 50, true, "agent").ok, true)

  assert_eq(plan_message_history_query("bad", 10.0, 100, false, true, false, false, false, false, false, false, false, false, false, "", false, 0.0, true).ok, false)
  assert_eq(plan_message_history_query("sequence", 10.0, 100, true, true, true, false, false, false, false, false, false, false, false, "", false, 0.0, true).ok, false)
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, true, false, false, false, false, false, false, false, false, "", false, 0.0, true).ok, false)
  assert_eq(plan_message_history_query("sequence", 10.0, 100, false, true, false, false, true, false, false, false, false, false, false, "", false, 0.0, true).ok, false)
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, false, false, true, false, false, false, false, "", false, 0.0, true).ok, false)
  assert_eq(plan_message_history_query("sequence", 10.0, 100, false, true, false, false, false, false, false, false, false, false, true, "bad", false, 0.0, true).ok, false)
  assert_eq(plan_message_history_query("sequence", 10.0, 100, true, false, false, false, false, false, false, false, false, false, false, "", false, 0.0, true).ok, false)
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, true, false, false, false, false, false, false, "", false, 0.0, false).ok, false)
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, false, false, false, false, false, false, false, "", true, 12.5, true).ok, false)
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, false, false, false, false, false, true, true, "user", true, 50.0, true).query_name, "message_history_document_ends_author_v1_fold_v4")
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, true, false, true, false, false, false, false, "", false, 0.0, true).cursor_kind, "pos_before_pair")
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, true, false, false, false, false, false, false, "", false, 0.0, true).cursor_kind, "pos_before_pos")
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, false, true, false, true, false, false, false, "", false, 0.0, true).cursor_kind, "pos_after_pair")
  assert_eq(plan_message_history_query("position", 10.0, 100, false, true, false, false, false, true, false, false, false, false, false, "", false, 0.0, true).cursor_kind, "pos_after_pos")
  assert_eq(plan_message_history_query("position", 200.0, 100, false, true, false, false, false, false, false, false, false, false, false, "", false, 0.0, true).cursor_kind, "pos_tail")
  assert_eq(plan_message_history_query("sequence", 10.0, 100, false, true, true, false, false, false, false, false, false, false, false, "", false, 0.0, true).cursor_kind, "seq_before")
  assert_eq(plan_message_history_query("sequence", 10.0, 100, false, true, false, true, false, false, false, false, false, false, false, "", false, 0.0, true).cursor_kind, "seq_after")
  assert_eq(plan_message_history_query("sequence", 10.0, 100, true, true, false, false, false, false, false, false, false, false, false, "", false, 0.0, true).cursor_kind, "seq_before_time")
  assert_eq(plan_message_history_query("sequence", 10.0, 100, false, true, false, false, false, false, false, false, true, false, false, "", false, 0.0, true).query_name, "message_history_sequence_tail_v7_by_id")
}
