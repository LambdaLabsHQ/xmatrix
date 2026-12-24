///|
/// White-box unit tests for `channel_doc_adapter.mbt` and `channel_doc_session.mbt`.

///|
test "channel_doc_adapter planning and comment helpers" {
  assert_true(derive_window_token_json(false, 2, "b1", "b2", 10).contains("\"firstBlockId\":\"b1\""))
  assert_true(derive_window_token_json(false, 0, "", "", 0).contains("\"firstBlockId\":null"))

  assert_true(plan_tail_append_validation_json("[]", 10).contains("target_not_found"))
  assert_true(plan_tail_append_validation_json("[{\"from\":0,\"to\":2,\"insertText\":\"x\"},{\"from\":0,\"to\":1,\"insertText\":\"y\"},{\"from\":1,\"to\":2,\"insertText\":\"z\"},1]", 10).contains("no_tail"))
  assert_true(plan_tail_append_validation_json("[{\"from\":0,\"to\":1,\"insertText\":\"x\",\"appendAtTail\":true,\"removeAttachmentIds\":[\"a\"]}]", 10).contains("window_mismatch"))
  assert_true(plan_tail_append_validation_json("[{\"from\":10,\"to\":10,\"insertText\":\"x\",\"appendAtTail\":true,\"restoreAttachments\":[{}]}]", 10).contains("window_mismatch"))
  assert_true(plan_tail_append_validation_json("[{\"from\":10,\"to\":10,\"insertText\":\"x\",\"expectedText\":\"nope\",\"appendAtTail\":true}]", 10).contains("revision_conflict"))
  assert_true(plan_tail_append_validation_json("[{\"from\":10,\"to\":10,\"insertText\":\"\\n\\n   \",\"appendAtTail\":true}]", 10).contains("target_not_found"))
  let tail_ok = plan_tail_append_validation_json("[{\"from\":0,\"to\":2,\"insertText\":\"a\"},{\"from\":10,\"to\":10,\"insertText\":\"\\nhello\",\"appendAtTail\":true}]", 10)
  assert_true(tail_ok.contains("\"appendedBody\":\"hello\""))

  let fin1 = plan_tail_append_final_json("hello", 10, true, false, "{}")
  assert_true(fin1.contains("\"mode\":\"append\""))
  let fin2 = plan_tail_append_final_json("hello", 0, false, false, "{}")
  assert_true(fin2.contains("\"appliedStart\":0"))
  let fin3 = plan_tail_append_final_json("hello", 10, true, true, "{\"totalChars\":8,\"clearsEntireWindow\":false,\"operations\":[{\"kind\":\"edit\"}],\"inverseEdits\":[{}],\"forwardEdits\":[{}],\"appliedStart\":0}")
  assert_true(fin3.contains("\"mode\":\"replace_range\""))

  assert_true(plan_channel_doc_patch_prelim_json(true, 1, true, 2, "patch", 10, "").contains("revision_conflict"))
  assert_true(plan_channel_doc_patch_prelim_json(false, 0, false, 0, "append", 10, "hi").contains("\"appliedStart\":12"))
  assert_true(plan_channel_doc_patch_prelim_json(false, 0, false, 0, "append", 0, "hi").contains("\"appliedStart\":0"))
  assert_true(plan_channel_doc_patch_prelim_json(false, 0, false, 0, "patch", 10, "").contains("continue"))
  assert_true(format_locate_text_error("ambiguous_match").contains("multiple"))
  assert_true(format_locate_text_error("target_not_found").contains("not found"))

  assert_true(plan_window_token_align_verdict_json("revision_conflict", false, true, 0, 0, 0).contains("revision_conflict"))
  assert_true(plan_window_token_align_verdict_json("mismatch", true, false, 0, 0, 0).contains("window_mismatch"))
  assert_true(plan_window_token_align_verdict_json("match", true, true, 0, 0, 0).contains("\"lastChunkIndex\":-1"))
  assert_true(plan_window_token_align_verdict_json("match", false, false, 0, 0, 0).contains("window_mismatch"))
  assert_true(plan_window_token_align_verdict_json("match", false, true, 5, 1, 2).contains("\"offsetShift\":5"))
  assert_eq(plan_whole_block_conflict(true, "a", "a", true, 0, 0, 1, 1, "b1", "b1"), false)
  assert_eq(plan_whole_block_conflict(false, "", "", false, 0, 0, 1, 1, "b1", "b1"), true)

  let cv = build_document_comment_view_json("c1", 10, 1, 3, "{\"passage\":{\"kind\":\"p\"},\"quote\":\"q\",\"body\":\"b\",\"status\":\"open\",\"authorLabel\":\"A\",\"authorKind\":\"user\",\"authorInstanceId\":\"ai\",\"createdAt\":\"t\",\"resolvedAt\":\"rt\",\"resolvedBy\":\"rb\",\"replies\":[]}", true, "b2", 20, 4, "b1")
  assert_true(cv.contains("\"docEnd\":24"))
  let cv2 = build_document_comment_view_json("c2", 10, 1, 3, "{\"passage\":null}", false, "", 0, 0, "")
  assert_true(cv2.contains("\"docEnd\":13"))

  let raw_anns = extract_raw_comment_annotations_json("[{\"chunkId\":\"b1\",\"start\":0,\"bodyLength\":5,\"annotations\":[{\"namespace\":\"other\",\"id\":\"x\"},{\"namespace\":\"xmatrix.doc_comment.v1\",\"id\":\"  \"},{\"namespace\":\"xmatrix.doc_comment.v1\",\"id\":\"cm1\",\"version\":2,\"payload\":{\"a\":1}},1]},1]")
  assert_true(raw_anns.contains("\"id\":\"cm1\""))

  assert_eq(transform_zero_span_comment_edit(5, true, false, 5, 0, 3, true).nextEnd, 8)
  assert_eq(transform_zero_span_comment_edit(5, false, false, 2, 1, 4, false).nextStart, 8)
  assert_eq(transform_zero_span_comment_edit(5, false, false, 10, 1, 1, false).nextStart, 5)
  assert_eq(is_enclosing_rewrite_edit(5, 10, 4, 8, 2), true)
  assert_eq(is_enclosing_rewrite_edit(5, 10, 5, 5, 2), false)

  assert_true(build_resolved_anchor_json("b1", 1, "b1", 3, 1, 3, false, true, "hi", "{}", 3).contains("\"docOffset\":1"))
  let unchanged = build_comment_move_result_json("c1", false, 0, "b1", "{\"charStart\":1,\"charEnd\":3,\"quote\":\"hi\"}", "b1", 1, 3, "b1", 3, false, true, "hi", false, "")
  assert_true(unchanged.contains("\"changed\":false"))
  let moved = build_comment_move_result_json("c1", true, 4, "b1", "{\"charStart\":1,\"charEnd\":3,\"quote\":\"hi\",\"endChunkId\":\"b2\",\"endCharOffset\":2,\"passage\":{\"kind\":\"x\"}}", "b1", 2, 4, "b3", 5, false, false, "yo", true, "{\"kind\":\"y\"}")
  assert_true(moved.contains("\"expectedVersion\":4"))
  assert_true(moved.contains("\"endChunkId\":\"b3\""))
}

///|
test "channel_doc_session planning and notice builders" {
  assert_eq(plan_session_connect_action(false, [], 0, false, [], 0), "hydrate")
  assert_eq(plan_session_connect_action(true, ["b1"], 1, false, [], 0), "admit_existing")
  assert_eq(plan_session_connect_action(true, ["b1"], 1, true, ["b1", "b2"], 2), "external_sync")
  assert_eq(plan_session_connect_action(true, ["b1", "b2"], 1, true, ["b2", "b1"], 2), "external_sync")
  assert_eq(plan_session_connect_action(true, ["b1", "b2"], 3, true, ["b1"], 2), "admit_existing")
  assert_eq(plan_session_connect_action(true, ["b1"], 1, true, ["b1"], 1), "admit_existing")
  assert_eq(plan_session_connect_action(true, ["b1"], 1, true, ["b1"], 2), "external_sync")
  assert_eq(allows_section_yjs_update("", "", true, false, false), true)
  assert_eq(allows_section_yjs_update("b1", "", false, true, true), true)
  assert_eq(allows_section_yjs_update("b1", "", false, true, false), false)

  let g1 = compute_flush_gate_inputs("append", true, false, false, "tail", "tail", false, true, 1, 2, 1, true, true, true, true, false, false, false)
  assert_eq(g1.blockReadOnly, true)
  assert_eq(g1.stale, true)
  assert_eq(g1.coveredEdit, true)

  assert_eq(plan_flush_verdict("reject", true, true, true, true).errorCode, "revision_conflict")
  assert_eq(plan_flush_verdict("reject", false, true, true, true).errorCode, "invalid_flush")
  assert_eq(plan_flush_verdict("append", false, false, true, true).errorCode, "document_readonly")
  assert_eq(plan_flush_verdict("covered", false, true, true, true).action, "covered")
  assert_eq(plan_flush_verdict("both", false, true, true, true).action, "commit")

  assert_eq(can_reanchor_stale_append("append", true, true, 1, 2, ["b1"], ["b1"]), true)
  assert_eq(can_reanchor_stale_append("edit", true, true, 1, 2, ["b1"], ["b1"]), false)

  let inc_reorder = plan_external_sync_sections_json(1, 2, "[{\"blockId\":\"b1\",\"body\":\"a\",\"projected\":\"a\"},{\"blockId\":\"b2\",\"body\":\"b\",\"projected\":\"b\"}]", "[{\"blockId\":\"b2\",\"body\":\"b\",\"projected\":\"b\",\"hasDocEl\":true,\"liveBody\":\"b\"},{\"blockId\":\"b1\",\"body\":\"a2\",\"projected\":\"a2\",\"hasDocEl\":true,\"liveBody\":\"a\"}]")
  assert_true(inc_reorder.contains("\"action\":\"apply\""))
  assert_true(inc_reorder.contains("\"removedBlockIds\":[]"))
  assert_true(inc_reorder.contains("\"addedBlockIds\":[]"))
  assert_true(inc_reorder.contains("\"mode\":\"direct\""))
  let inc_append = plan_external_sync_sections_json(2, 2, "[{\"blockId\":\"b1\",\"body\":\"a\",\"projected\":\"a\"}]", "[{\"blockId\":\"b1\",\"body\":\"a\",\"projected\":\"a\",\"hasDocEl\":true,\"liveBody\":\"a\"},{\"blockId\":\"b2\",\"body\":\"reply\",\"projected\":\"reply\",\"hasDocEl\":false,\"liveBody\":\"\"}]")
  assert_true(inc_append.contains("\"action\":\"apply\""))
  assert_true(inc_append.contains("\"addedBlockIds\":[\"b2\"]"))
  let inc_remove = plan_external_sync_sections_json(1, 2, "[{\"blockId\":\"b1\",\"body\":\"a\",\"projected\":\"a\"},{\"blockId\":\"b2\",\"body\":\"b\",\"projected\":\"b\"}]", "[{\"blockId\":\"b1\",\"body\":\"a\",\"projected\":\"a\",\"hasDocEl\":true,\"liveBody\":\"a\"}]")
  assert_true(inc_remove.contains("\"removedBlockIds\":[\"b2\"]"))
  assert_true(plan_external_sync_sections_json(2, 2, "[]", "[]").contains("noop"))
  assert_true(plan_external_sync_sections_json(3, 2, "[]", "[]").contains("noop"))
  let sync = plan_external_sync_sections_json(1, 2, "[{\"blockId\":\"b1\",\"body\":\"a\",\"projected\":\"a\"},{\"blockId\":\"b2\",\"body\":\"x\",\"projected\":\"x\"},{\"blockId\":\"b3\",\"body\":\"u\",\"projected\":\"u\"},{\"blockId\":\"b4\",\"body\":\"p\",\"projected\":\"p\"},1]", "[{\"blockId\":\"b1\",\"body\":\"a\",\"projected\":\"a\",\"hasDocEl\":true,\"liveBody\":\"a\"},{\"blockId\":\"b2\",\"body\":\"y\",\"projected\":\"y\",\"hasDocEl\":true,\"liveBody\":\"x\"},{\"blockId\":\"b3\",\"body\":\"z\",\"projected\":\"z\",\"hasDocEl\":true,\"liveBody\":\"w\"},{\"blockId\":\"b4\",\"body\":\"q\",\"projected\":\"q\",\"hasDocEl\":false,\"liveBody\":\"\"},1]")
  assert_true(sync.contains("\"mode\":\"direct\""))
  assert_true(sync.contains("\"mode\":\"merge\""))

  assert_true(build_failure_notice_json(true, "op1", "rejected", "c", "m").contains("flush_error"))
  assert_true(build_failure_notice_json(false, "", "rejected", "c", "m").contains("\"type\":\"error\""))
  assert_true(build_session_notice_json("c", "h", true, true, 1, false, "{}", "[]", "e").contains("\"type\":\"session\""))
  assert_true(build_covered_committed_notice_json("c", "op", 1, "{}", "[]", "t").contains("\"type\":\"committed\""))
  assert_true(build_external_sync_notice_json("c", 2, "{}", "[]", "lbl", true).contains("\"hadConflict\":true"))
  assert_eq(resolve_flush_launch_option(true, true, false, false, false), 0)
  assert_eq(resolve_flush_launch_option(false, false, false, true, true), 1)
  assert_eq(resolve_flush_launch_option(false, false, false, true, false), 0)
  assert_eq(resolve_flush_launch_option(false, false, false, false, false), -1)
  assert_true(build_committed_notices_json("c", "op1", "{\"contentRevision\":2,\"windowToken\":{},\"blocks\":[],\"updatedBlocks\":[],\"removedBlockIds\":[],\"evictBlockIds\":[],\"editedAt\":\"t\"}").contains("op1"))
}
