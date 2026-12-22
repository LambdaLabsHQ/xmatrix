///|
/// Comprehensive unit tests for `json_utils.mbt`, `channel_recovery_parse.mbt`,
/// `channel_yata_merge.mbt`, and `channel_recovery_plan.mbt`.

///|
test "json_utils string and utf8 helpers" {
  assert_eq(sub_str("abcdef", -1, 2), "ab")
  assert_eq(sub_str("abcdef", 10, 12), "")
  assert_eq(sub_str("abcdef", 4, 2), "")
  assert_eq(sub_str("abcdef", 0, 6), "abcdef")
  assert_eq(js_trim(" \t\r\n\u{00A0}\u{2000}\u{3000}\u{FEFF}hi\u{2028} "), "hi")
  assert_eq(js_trim("   "), "")
  assert_eq(js_trim_end("hello  \t\n"), "hello")
  assert_true(starts_with_str("hello", "he"))
  assert_false(starts_with_str("hi", "hello"))
  assert_false(starts_with_str("hello", "hx"))
  assert_eq(replace_all_str("a-b-c", "-", "+"), "a+b+c")
  assert_eq(replace_all_str("abc", "", "x"), "abc")
  assert_eq(replace_all_str("a", "long", "x"), "a")
  assert_eq(replace_all_str("abc", "z", "x"), "abc")
  assert_eq(join_strings([], ","), "")
  assert_eq(join_strings(["x"], ","), "x")
  assert_eq(join_strings(["a", "b", "c"], "-"), "a-b-c")
  assert_eq(parse_i64_str(""), None)
  assert_eq(parse_i64_str("-"), None)
  assert_eq(parse_i64_str("-42"), Some(-42L))
  assert_eq(parse_i64_str("12a"), None)
  assert_eq(parse_i64_str("3500000000"), Some(3500000000L))
  assert_eq(utf8_byte_length("abc"), 3)
  assert_eq(utf8_byte_length("\u{00E9}"), 2)
  assert_eq(utf8_byte_length("\u{4E2D}"), 3)
  assert_eq(utf8_byte_length("\u{1F600}"), 4)
  assert_eq(min_i64(2L, 5L), 2L)
  assert_eq(min_i64(9L, 3L), 3L)
  assert_eq(max_i64(2L, 5L), 5L)
  assert_eq(max_i64(9L, 3L), 9L)
  assert_eq(parse_json_opt("not json"), None)
  assert_eq(parse_json_obj_opt("[1,2]"), None)
  let sv_obj = parse_state_vector_map(
    parse_json_opt("{\"10\":5,\"bad\":1,\"20\":\"x\"}"),
  )
  assert_eq(sv_obj.unwrap().get(10L), Some(5L))
  assert_eq(parse_state_vector_map(parse_json_opt("123")), None)
  assert_eq(j_safe_i64(Json::number(1.5)), None)
  assert_eq(j_safe_i64(Json::string("1")), None)
  assert_eq(j_safe_i64(Json::number(42.0)), Some(42L))
  assert_eq(j_bool(Json::boolean(true)), Some(true))
  assert_eq(j_bool(Json::boolean(false)), Some(false))
  assert_eq(j_bool(Json::null()), None)
  assert_eq(j_int(Json::string("x")), None)
  assert_eq(j_arr(Json::null()), None)
  assert_eq(sorted_attrs_json(Map([])).stringify(), "null")
}

///|
test "decode_recovery_anchor_candidates_json handles full, delta-only, revoked, and malformed inputs" {
  assert_eq(decode_recovery_anchor_candidates_json("bad"), "[]")
  assert_eq(decode_recovery_anchor_candidates_json("{}"), "[]")
  let input =
    "{\"structs\": [123,{\"client\": 1},{\"client\": 1, \"clock\": 2, \"parentIsRecoveryMap\": true, \"parentSub\": \"op-1\", \"values\": [\"not-obj\",{\"revoked\": true, \"text\": \"x\", \"startRel\": [1], \"endRel\": [2]},{\"text\": \"\", \"startRel\": [1], \"endRel\": [2]},{\"text\": \"hello\",\"startRel\": [1, 2],\"endRel\": [3, 4],\"deletedIds\": [[1, 0, 2], [1, 0, 0], \"bad\"],\"createdRange\": [1, 2, 5],\"formatChanges\": [[1, 2, 3, \"strong\", true],[1, 2, 3, \"em\", true, null, [1, 1]],[1, 2, 0, \"bad\", true],\"bad\"],\"attrChanges\": [[1, 5, \"level\", true, 2],[1, 6, \"level\", true, 3, true, 2, [1, 4]],[1, 6, \"level\", true, 3, \"notbool\", 2, null],[1, 6, \"\", true, 1],\"bad\"],\"deletedTextSlices\": [[2, 0, 3, \"abc\", {\"strong\": true}],[2, 0, 2, \"de\", null],[2, 0, 0, \"\", null],\"bad\"],\"deletedChildren\": [[3, 1, 3, 2, {\"t\": \"el\", \"id\": [3, 1], \"origin\": null, \"rightOrigin\": [3, 9],\"name\": \"paragraph\", \"attrs\": {\"level\": 1},\"attrMarkIds\": {\"level\": [3, 0]},\"attrHistory\": {\"level\": [[3, 0, false, 1, null, null], \"bad\"]},\"children\": [{\"t\": \"del\", \"id\": [3, 2], \"origin\": [3, 1], \"rightOrigin\": null},{\"t\": \"text\", \"id\": [3, 3], \"runs\": [[\"hi\", null],[\"yo\", {\"em\": true}, 3, 4, {\"em\": [3, 3]}],[\"\", null, 3, 5, null, 2],[\"x\", null, 3, 7, null, null, [3, 6], null],[\"\", null, 3, 8, null, 1, [3, 7], null, [\"strong\", true]]]}]}],[3, 1, 3, 2, {\"t\": \"unknown\"}],\"bad\"]},{\"formatChanges\": [[1, 0, 1, \"em\", true]]},{\"attrChanges\": [[1, 0, \"level\", true, 2]]},{\"deletedIds\": [[1, 0, 1]]}]},{\"client\": 9, \"clock\": 10, \"parentIsRecoveryMap\": false, \"values\": [{\"createdRange\": [9, 10, 1]}]}]}"
  let out = decode_recovery_anchor_candidates_json(input)
  let arr = j_arr(parse_json_opt(out).unwrap()).unwrap()
  assert_eq(arr.length(), 5)
  let first = j_obj(arr[0]).unwrap()
  assert_eq(j_get_str(first, "idKey"), Some("1:2"))
  assert_eq(j_get_str(first, "directOpId"), Some("op-1"))
  assert_eq(j_get_str(first, "text"), Some("hello"))
}

///|
test "hydrate_persisted_recovery_state_json and resolve_incoming_revoked_anchor_matches_json" {
  assert_true(
    hydrate_persisted_recovery_state_json("bad").contains(
      "\"pendingFlushRecoveryOps\":null",
    ),
  )
  let hydrated = hydrate_persisted_recovery_state_json(
    "{\"pendingFlushRecoveryOps\": {\"body\": \"hi\", \"opIds\": [\"op1\", \"op1\", \"  \", 5, \"op2\"]},\"revokedRecoveryOpIds\": [\" r1 \", \"r1\", \"\", 9],\"pendingRevokedAnchorCandidates\": [123,{\"idKey\": \"1:1\", \"client\": 1, \"clock\": 1, \"text\": \"\", \"startBytes\": null, \"endBytes\": null},{\"idKey\": \"1:2\", \"client\": 1, \"clock\": 2, \"directOpId\": \"r1\", \"text\": \"abc\", \"startBytes\": [1, 2], \"endBytes\": [3, 4], \"deletedIds\": [[1, 0, 1]]},{\"idKey\": \"2:3\", \"client\": 2, \"clock\": 3, \"directOpId\": null, \"text\": \"\", \"startBytes\": [\"bad\"], \"endBytes\": null, \"createdRange\": [2, 3, 1]}],\"pendingOutOfOrderUpdates\": [\"bad\",{\"clientId\": \"c1\", \"update\": [1, 2]},{\"clientId\": \"c1\", \"update\": [1, 2, 3, 4]}]}"
  )
  let hobj = j_obj(parse_json_opt(hydrated).unwrap()).unwrap()
  assert_eq(j_get_arr(hobj, "revokedRecoveryOpIds").unwrap().length(), 1)
  assert_eq(
    j_get_arr(hobj, "pendingRevokedAnchorCandidates").unwrap().length(),
    2,
  )
  assert_eq(j_get_arr(hobj, "pendingOutOfOrderUpdates").unwrap().length(), 1)

  // Empty pendingFlushRecoveryOps opIds -> null
  let empty_ops = hydrate_persisted_recovery_state_json(
    "{\"pendingFlushRecoveryOps\": {\"body\": \"x\", \"opIds\": [\"  \"]}}"
  )
  assert_true(empty_ops.contains("\"pendingFlushRecoveryOps\":null"))

  // resolve_incoming_revoked_anchor_matches_json
  assert_eq(resolve_incoming_revoked_anchor_matches_json("bad"), "[]")
  assert_eq(resolve_incoming_revoked_anchor_matches_json("{}"), "[]")
  let matches_out = resolve_incoming_revoked_anchor_matches_json(
    "{\"candidates\": [{\"idKey\": \"1:2\", \"directOpId\": \"op-direct\"},{\"idKey\": \"1:3\", \"directOpId\": \"op-other\"},{\"idKey\": \"2:5\", \"directOpId\": null},123],\"revokedOpIds\": [\"op-direct\", \"op-hist\"],\"mapHistory\": {\"op-hist\": [\"9:9\", \"2:5\", \"2:5\"]}}"
  )
  let marr = j_arr(parse_json_opt(matches_out).unwrap()).unwrap()
  assert_eq(marr.length(), 2)
  assert_eq(j_get_str(j_obj(marr[0]).unwrap(), "opId"), Some("op-direct"))
  assert_eq(j_get_str(j_obj(marr[1]).unwrap(), "opId"), Some("op-hist"))
}

///|
test "build_presync_xml_node_json, build_presync_text_ranges_json, partition, and filter_revoked_deleted_ranges" {
  assert_eq(build_presync_xml_node_json("bad"), "null")
  assert_eq(build_presync_xml_node_json("{}"), "null")
  assert_eq(build_presync_xml_node_json("{\"node\":{\"kind\":\"other\"}}"), "null")
  let built = build_presync_xml_node_json(
    "{\"revokedDeletedRanges\": [[1, 10, 5]],\"node\": {\"kind\": \"el\", \"id\": [1, 1], \"origin\": null, \"rightOrigin\": null, \"name\": \"paragraph\",\"attrChains\": {\"level\": [{\"client\": 1, \"clock\": 11, \"deleted\": true, \"hasVal\": true, \"val\": 2, \"origin\": [1, 2], \"rightOrigin\": null},{\"client\": 1, \"clock\": 2, \"deleted\": false, \"hasVal\": true, \"val\": 1, \"origin\": null, \"rightOrigin\": null}]},\"children\": [{\"client\": 2, \"clock\": 1, \"deleted\": true, \"countable\": true, \"origin\": null, \"rightOrigin\": null},{\"client\": 1, \"clock\": 12, \"deleted\": true, \"countable\": true, \"origin\": null, \"rightOrigin\": null,\"node\": {\"kind\": \"text\", \"id\": [1, 12], \"origin\": null, \"rightOrigin\": null,\"items\": [{\"client\": 1, \"clock\": 13, \"length\": 1, \"deleted\": false, \"countable\": false, \"fmtKey\": \"strong\", \"fmtVal\": true, \"origin\": null, \"rightOrigin\": null},{\"client\": 1, \"clock\": 14, \"length\": 2, \"deleted\": true, \"countable\": true, \"str\": \"ab\", \"origin\": [1, 13], \"rightOrigin\": null},{\"client\": 1, \"clock\": 16, \"length\": 1, \"deleted\": false, \"countable\": false, \"fmtKey\": \"strong\", \"fmtVal\": null, \"origin\": [1, 15], \"rightOrigin\": null},{\"client\": 2, \"clock\": 5, \"length\": 3, \"deleted\": true, \"countable\": true, \"origin\": [1, 16], \"rightOrigin\": null}]}}]}}"
  )
  assert_true(built.contains("\"name\":\"paragraph\""))
  assert_true(built.contains("\"ab\""))

  assert_eq(build_presync_text_ranges_json("bad"), "[]")
  let ranges = build_presync_text_ranges_json(
    "{\"items\": [{\"client\": 1, \"clock\": 0, \"length\": 1, \"deleted\": false, \"countable\": false, \"fmtKey\": \"em\", \"fmtVal\": true},{\"client\": 1, \"clock\": 1, \"length\": 3, \"deleted\": false, \"countable\": true, \"str\": \"abc\"},{\"client\": 1, \"clock\": 4, \"length\": 1, \"deleted\": false, \"countable\": false, \"fmtKey\": \"em\", \"fmtVal\": null},{\"client\": 1, \"clock\": 5, \"length\": 1, \"deleted\": false, \"countable\": true, \"str\": \"d\"}]}"
  )
  let rarr = j_arr(parse_json_opt(ranges).unwrap()).unwrap()
  assert_eq(rarr.length(), 2)
  assert_eq(j_get_str(j_obj(rarr[0]).unwrap(), "str"), Some("abc"))

  assert_eq(partition_integrated_candidates_json("bad"), "{\"newlyIntegratedKeys\":[]}")
  let part = partition_integrated_candidates_json(
    "{\"stateVector\": [[1, 5]], \"candidates\": [{\"idKey\": \"1:3\", \"client\": 1, \"clock\": 3}, {\"idKey\": \"1:5\", \"client\": 1, \"clock\": 5}]}"
  )
  assert_true(part.contains("\"1:3\""))
  assert_false(part.contains("\"1:5\""))

  assert_eq(filter_revoked_deleted_ranges_json("bad"), "[]")
  let fdr = filter_revoked_deleted_ranges_json(
    "{\"revokedOpIds\": [\"r1\"], \"candidates\": [{\"directOpId\": \"r1\", \"deletedIds\": [[1, 0, 2]]}, {\"directOpId\": null, \"deletedIds\": [[2, 1, 1]]}, {\"directOpId\": \"other\", \"deletedIds\": [[3, 0, 1]]}]}"
  )
  let farr = j_arr(parse_json_opt(fdr).unwrap()).unwrap()
  assert_eq(farr.length(), 2)
}

///|
test "merge_saved_with_recorded_xml_node_json covers YATA text format stream, legacy attrs, attrHistory, and children" {
  assert_eq(merge_saved_with_recorded_xml_node_json("bad"), "null")
  assert_eq(merge_saved_with_recorded_xml_node_json("{\"saved\":123}"), "null")

  // Format-stream text merge with concurrent insert + tx1 deletion + tombstone
  let merged_text = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\": [[1, 5], [2, 2]],\"frameDeletedIds\": [[1, 2, 1], [1, 1, 1]],\"explicitDeletedRanges\": [[1, 2, 1]],\"saved\": {\"t\": \"text\", \"id\": [1, 0],\"runs\": [[\"\", null, 1, 0, null, 1, null, null, [\"strong\", true]],[\"ab\", {\"strong\": true}, 1, 1, {\"strong\": [1, 0]}, null, [1, 0], null],[\"\", null, 1, 3, null, 1, [1, 2], null, [\"strong\", null]],[\"\", null, 1, 4, null, 1, [1, 3], null]]},\"recorded\": {\"t\": \"text\", \"id\": [1, 0],\"runs\": [[\"\", null, 1, 0, null, 1, null, null, [\"strong\", true]],[\"b\", {\"strong\": true}, 1, 2, {\"strong\": [1, 0]}, null, [1, 1], null],[\"X\", {\"strong\": true}, 2, 2, {\"strong\": [1, 0]}, null, [1, 2], [1, 3]],[\"\", null, 1, 3, null, 1, [1, 2], null, [\"strong\", null]]]}}"
  )
  assert_true(merged_text.contains("\"bX\""))

  // Legacy (non-origin) text runs merge + recorded without id fallback
  let merged_legacy = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\": [[1, 5], [2, 1]],\"frameDeletedIds\": [[1, 0, 1]],\"explicitDeletedRanges\": [[9, 0, 1]],\"saved\": {\"t\": \"text\", \"id\": [1, 0],\"runs\": [[\"ab\", {\"em\": true}, 1, 1, {\"em\": [1, 0]}]]},\"recorded\": {\"t\": \"text\", \"id\": [1, 0],\"runs\": [[\"ab\", {\"code\": true}, 1, 1, {\"code\": [2, 2]}],[\"Z\", null, 2, 1, null]]}}"
  )
  assert_true(merged_legacy.contains("\"ab\""))
  assert_true(merged_legacy.contains("\"Z\""))

  // Recorded with no client/clock falls back to recorded directly
  let fallback_rec = merge_saved_with_recorded_xml_node_json(
    "{\"saved\":{\"t\":\"text\",\"runs\":[[\"a\",null,1,0,null]]},\"recorded\":{\"t\":\"text\",\"runs\":[[\"raw\",null]]}}"
  )
  assert_true(fallback_rec.contains("\"raw\""))

  // Element merge with attrHistory YATA + children YATA (deleted + new + concurrent)
  let merged_el = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\": [[1, 10], [2, 5]],\"frameDeletedIds\": [[1, 2, 1]],\"explicitDeletedRanges\": [[9, 9, 1]],\"saved\": {\"t\": \"el\", \"id\": [1, 0], \"name\": \"bullet_list\",\"attrs\": {\"tight\": true},\"attrHistory\": {\"tight\": [[1, 1, false, true, null, null]]},\"children\": [{\"t\": \"del\", \"id\": [1, 9], \"origin\": null, \"rightOrigin\": null},{\"t\": \"el\", \"id\": [1, 2], \"origin\": [1, 9], \"rightOrigin\": null, \"name\": \"list_item\", \"attrs\": null, \"children\": []},{\"t\": \"el\", \"id\": [1, 3], \"origin\": [1, 2], \"rightOrigin\": null, \"name\": \"list_item\", \"attrs\": {\"a\": 1}, \"attrMarkIds\": {\"a\": [1, 2]}, \"children\": []}]},\"recorded\": {\"t\": \"el\", \"id\": [1, 0], \"name\": \"bullet_list\",\"attrs\": {\"tight\": false},\"attrHistory\": {\"tight\": [[1, 1, false, true, null, null], [2, 6, false, false, [1, 1], null]]},\"children\": [{\"t\": \"el\", \"id\": [1, 3], \"name\": \"list_item\", \"attrs\": {\"b\": 2}, \"attrMarkIds\": {\"b\": [2, 7]}, \"children\": []},{\"t\": \"el\", \"id\": [2, 8], \"name\": \"list_item\", \"attrs\": null, \"children\": []}]}}"
  )
  assert_true(merged_el.contains("\"tight\":false"))
  assert_true(merged_el.contains("\"b\":2"))

  // Element saved-only (recorded: null) prunes tx1 deletions
  let saved_only = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\": [[1, 10]],\"frameDeletedIds\": [[1, 5, 1]],\"explicitDeletedRanges\": [[9, 9, 1]],\"saved\": {\"t\": \"text\", \"id\": [1, 0],\"runs\": [[\"hi\", {\"bold\": true}, 1, 1, {\"bold\": [1, 5]}]]},\"recorded\": null}"
  )
  assert_true(saved_only.contains("\"hi\""))
  assert_false(saved_only.contains("bold"))

  // Mismatched node types returns recorded
  let mismatch = merge_saved_with_recorded_xml_node_json(
    "{\"saved\":{\"t\":\"del\",\"id\":[1,0]},\"recorded\":{\"t\":\"text\",\"runs\":[[\"ok\",null]]}}"
  )
  assert_true(mismatch.contains("\"ok\""))
}

///|
test "recovery plan: excise, context, dropped children, element attrs, text insertions, formats, classify, collect, clear, range" {
  // 1. plan_excise_yjs_items_json
  assert_true(plan_excise_yjs_items_json("bad").contains("\"excisedCount\":0"))
  let excise = plan_excise_yjs_items_json(
    "{\"targetClient\": 1, \"minClock\": 2, \"maxClock\": 5,\"nodes\": [{\"items\": [{\"client\": 1, \"clock\": 0, \"length\": 3, \"deleted\": false, \"countable\": true},{\"client\": 2, \"clock\": 0, \"length\": 1, \"deleted\": false, \"countable\": true},{\"client\": 1, \"clock\": 3, \"length\": 4, \"deleted\": false, \"countable\": true}],\"preRanges\": [{\"client\": 1, \"startClock\": 0, \"endClock\": 2, \"str\": \"pre\"}]}]}"
  )
  let eobj = j_obj(parse_json_opt(excise).unwrap()).unwrap()
  assert_eq(j_get_int(eobj, "excisedCount"), Some(3))

  // 2. build_revoked_restore_context_json (explicit + legacy same-client + legacy diff-client)
  assert_eq(build_revoked_restore_context_json("bad"), "{\"hasWork\":false}")
  let ctx_json = build_revoked_restore_context_json(
    "{\"anchors\": [{\"anchorClient\": 10, \"anchorClock\": 20,\"deletedIds\": [[1, 0, 3]],\"createdRange\": [10, 5, 4],\"formatChanges\": [[1, 0, 2, \"strong\", true, null, null]],\"attrChanges\": [[1, 10, \"level\", true, 3, true, 2, [1, 1]]],\"deletedTextSlices\": [[2, 0, 2, \"xy\", {\"em\": true}]],\"deletedChildren\": [[1, 20, 2, 5, {\"t\": \"text\", \"id\": [1, 20], \"runs\": [[\"restored\", null, 2, 5, null]]}]],\"startItem\": [10, 5], \"endItem\": [10, 8]},{\"anchorClient\": 10, \"anchorClock\": 30, \"startItem\": [10, 21], \"endItem\": [10, 25]},{\"anchorClient\": 11, \"anchorClock\": 5, \"startItem\": [1, 0], \"endItem\": [1, 2]}]}"
  )
  assert_true(ctx_json.contains("\"hasWork\":true"))
  assert_true(ctx_json.contains("\"hasLegacyAnchor\":true"))

  // 3. plan_restore_dropped_children_json
  assert_eq(
    plan_restore_dropped_children_json("bad"),
    "{\"insertions\":[],\"shellLiveIndices\":[]}",
  )
  let drop_plan = plan_restore_dropped_children_json(
    "{\"context\":" +
    ctx_json +
    ",\"beforeStateVector\":[[1,10],[2,1]],\"frameDeletedIds\":[[1,0,3],[1,20,1]],\"savedChildKeys\":[\"1:0\"],\"savedChildSpecs\":{\"1:0\":{\"t\":\"text\",\"id\":[1,0],\"runs\":[[\"orig\",null,1,0,null]]}},\"items\":[" +
    "{\"client\":1,\"clock\":0,\"length\":1,\"deleted\":true,\"countable\":true}," +
    "{\"client\":1,\"clock\":20,\"length\":1,\"deleted\":true,\"countable\":true}," +
    "{\"client\":10,\"clock\":5,\"length\":1,\"deleted\":false,\"countable\":true,\"subtree\":{\"kind\":\"el\",\"itemClient\":10,\"itemClock\":5,\"itemLength\":1,\"children\":[{\"kind\":\"text\",\"isExcised\":true,\"textLen\":0}]}}," +
    "{\"client\":10,\"clock\":6,\"length\":1,\"deleted\":false,\"countable\":true,\"subtree\":{\"kind\":\"el\",\"itemClient\":10,\"itemClock\":6,\"itemLength\":1,\"children\":[]}}" +
    "]}",
  )
  let dp = j_obj(parse_json_opt(drop_plan).unwrap()).unwrap()
  assert_eq(j_get_arr(dp, "shellLiveIndices").unwrap().length(), 2)
  assert_true(j_get_arr(dp, "insertions").unwrap().length() >= 1)

  // 4. plan_restore_element_attrs_json
  assert_eq(plan_restore_element_attrs_json("bad"), "{\"ops\":[]}")
  let attr_plan = plan_restore_element_attrs_json(
    "{\"context\":" +
    ctx_json +
    ",\"beforeStateVector\":[[1,0]],\"frameDeletedIds\":[],\"elements\":[{" +
    "\"hasItem\":true,\"itemClient\":1,\"itemClock\":10,\"hasSavedAttrs\":true," +
    "\"savedAttrs\":{\"level\":{\"value\":2,\"markClient\":1,\"markClock\":1},\"removed\":{\"value\":1,\"markClient\":1,\"markClock\":0}}," +
    "\"currentAttrs\":{\"level\":{\"present\":true,\"value\":3,\"hasHead\":true,\"headDeleted\":false,\"headClient\":10,\"headClock\":5,\"headLength\":1}," +
    "\"extra\":{\"present\":true,\"value\":9,\"hasHead\":true,\"headDeleted\":false,\"headClient\":10,\"headClock\":22,\"headLength\":1}}" +
    "}]}",
  )
  let ap = j_obj(parse_json_opt(attr_plan).unwrap()).unwrap()
  assert_true(j_get_arr(ap, "ops").unwrap().length() >= 2)

  // 5. plan_restore_text_insertions_json (explicit + legacy)
  assert_eq(plan_restore_text_insertions_json("bad"), "{\"insertions\":[]}")
  let text_ins = plan_restore_text_insertions_json(
    "{\"context\":" +
    ctx_json +
    ",\"savedRanges\":[{\"client\":1,\"startClock\":0,\"endClock\":2,\"str\":\"abc\",\"attrs\":{\"bold\":true}}]," +
    "\"items\":[" +
    "{\"client\":5,\"clock\":0,\"length\":1,\"deleted\":false,\"countable\":false,\"fmtKey\":\"em\",\"fmtVal\":true}," +
    "{\"client\":1,\"clock\":0,\"length\":3,\"deleted\":true,\"countable\":true}," +
    "{\"client\":5,\"clock\":1,\"length\":1,\"deleted\":false,\"countable\":false,\"fmtKey\":\"em\",\"fmtVal\":null}" +
    "]}",
  )
  assert_true(text_ins.contains("\"abc\""))

  // Legacy-only text insertion path
  let legacy_ctx = build_revoked_restore_context_json(
    "{\"anchors\":[{\"anchorClient\":10,\"anchorClock\":15,\"startItem\":[10,5],\"endItem\":[10,8]}]}",
  )
  let legacy_ins = plan_restore_text_insertions_json(
    "{\"context\":" +
    legacy_ctx +
    ",\"savedRanges\":[{\"client\":1,\"startClock\":0,\"endClock\":1,\"str\":\"hi\"}]," +
    "\"items\":[" +
    "{\"client\":1,\"clock\":0,\"length\":2,\"deleted\":true,\"countable\":true}," +
    "{\"client\":10,\"clock\":5,\"length\":2,\"deleted\":true,\"countable\":true}" +
    "]}",
  )
  assert_true(legacy_ins.contains("\"hi\""))

  // 6. plan_restore_text_formats_json (explicit + legacy)
  assert_eq(plan_restore_text_formats_json("bad"), "{\"formatReverts\":[]}")
  let fmt_plan = plan_restore_text_formats_json(
    "{\"context\":" +
    ctx_json +
    ",\"beforeStateVector\":[[1,10]],\"frameDeletedIds\":[],\"savedRanges\":[{\"client\":1,\"startClock\":0,\"endClock\":2,\"str\":\"abc\",\"attrs\":{\"italic\":true},\"attrMarkIds\":{\"italic\":[1,0]}}]," +
    "\"items\":[" +
    "{\"client\":10,\"clock\":21,\"length\":1,\"deleted\":false,\"countable\":false,\"fmtKey\":\"strong\",\"fmtVal\":true}," +
    "{\"client\":10,\"clock\":22,\"length\":1,\"deleted\":true,\"countable\":false}," +
    "{\"client\":1,\"clock\":0,\"length\":2,\"deleted\":false,\"countable\":true}" +
    "]}",
  )
  assert_true(fmt_plan.contains("\"strong\":null"))

  // 7. classify_yjs_recovery_ops_json
  assert_eq(
    classify_yjs_recovery_ops_json("bad"),
    "{\"live\":[],\"invalidated\":[]}",
  )
  let cls = classify_yjs_recovery_ops_json(
    "{\"entries\": [{\"opId\": \"rev\", \"revoked\": true, \"text\": \"a\", \"hasAnchors\": true, \"liveText\": \"a\"},{\"opId\": \"no-anchor\", \"revoked\": false, \"text\": \"a\", \"hasAnchors\": false, \"liveText\": null},{\"opId\": \"text-ok\", \"revoked\": false, \"text\": \"hi\", \"hasAnchors\": true, \"liveText\": \"hi\", \"formatChanges\": [[1, 0, 2, \"strong\", true]], \"attrChanges\": [[2, 0, \"level\", true, 2]]},{\"opId\": \"text-diff\", \"revoked\": false, \"text\": \"hi\", \"hasAnchors\": true, \"liveText\": \"bye\"},{\"opId\": \"created-ok\", \"revoked\": false, \"text\": \"\", \"hasAnchors\": false, \"liveText\": null, \"createdRange\": [5, 0, 1]},{\"opId\": \"fmt-ok\", \"revoked\": false, \"text\": \"\", \"hasAnchors\": false, \"liveText\": null, \"formatChanges\": [[1, 0, 2, \"strong\", true]]},{\"opId\": \"attr-ok\", \"revoked\": false, \"text\": \"\", \"hasAnchors\": false, \"liveText\": null, \"attrChanges\": [[2, 0, \"level\", true, 2]]},{\"opId\": \"empty-dead\", \"revoked\": false, \"text\": \"\", \"hasAnchors\": false, \"liveText\": null}],\"liveContainerItems\": [[5, 0, 1]],\"liveTextNodes\": [[{\"client\": 1, \"clock\": 99, \"length\": 1, \"deleted\": false, \"countable\": false, \"fmtKey\": \"strong\", \"fmtVal\": true},{\"client\": 1, \"clock\": 0, \"length\": 2, \"deleted\": false, \"countable\": true}]],\"liveElementAttrs\": {\"2:0\": {\"level\": {\"present\": true, \"value\": 2}}}}"
  )
  let cobj = j_obj(parse_json_opt(cls).unwrap()).unwrap()
  assert_eq(j_get_arr(cobj, "live").unwrap().length(), 4)
  assert_eq(j_get_arr(cobj, "invalidated").unwrap().length(), 4)

  // 8. collect_live_recovery_op_ids_json & clear_settled_recovery_op_ids_json
  assert_true(collect_live_recovery_op_ids_json("bad").contains("\"opIds\":[]"))
  let coll = collect_live_recovery_op_ids_json(
    "{\"body\":\"hello\",\"liveYjsOpIds\":[\"a\",\"b\"],\"invalidatedYjsOpIds\":[\"b\"],\"revokedYjsOpIds\":[\"r\"],\"hasExplicit\":true,\"explicitRecoveryOpIds\":[\"c\",\" r \",\"  \",\"c\"],\"pendingFlushRecoveryOps\":null}"
  )
  assert_true(coll.contains("\"a\""))
  assert_true(coll.contains("\"c\""))
  assert_false(coll.contains("\"b\""))
  let coll2 = collect_live_recovery_op_ids_json(
    "{\"body\":\"hello\",\"liveYjsOpIds\":[],\"invalidatedYjsOpIds\":[],\"revokedYjsOpIds\":[],\"hasExplicit\":false,\"explicitRecoveryOpIds\":[],\"pendingFlushRecoveryOps\":{\"body\":\"hello\",\"opIds\":[\"p1\"]}}"
  )
  assert_true(coll2.contains("\"p1\""))

  assert_eq(
    clear_settled_recovery_op_ids_json("bad"),
    "{\"pendingFlushRecoveryOps\":null}",
  )
  let cleared = clear_settled_recovery_op_ids_json(
    "{\"settledIds\":[\"p1\"],\"pendingFlushRecoveryOps\":{\"body\":\"hi\",\"opIds\":[\"p1\",\"p2\"]}}"
  )
  assert_true(cleared.contains("\"p2\""))
  assert_false(cleared.contains("\"p1\""))
  let cleared_all = clear_settled_recovery_op_ids_json(
    "{\"settledIds\":[\"p2\"],\"pendingFlushRecoveryOps\":{\"body\":\"hi\",\"opIds\":[\"p2\"]}}"
  )
  assert_eq(cleared_all, "{\"pendingFlushRecoveryOps\":null}")

  // 9. read_yjs_range_text_json, plan_delete_yjs_range_json, should_delete_legacy_fallback_anchor
  assert_eq(read_yjs_range_text_json("bad"), "{\"found\":false,\"text\":\"\"}")
  assert_true(
    read_yjs_range_text_json(
      "{\"sameNode\":true,\"startNodeIdx\":0,\"startIndex\":1,\"endNodeIdx\":0,\"endIndex\":4,\"nodeTexts\":[\"hello\"]}"
    ).contains("\"ell\""),
  )
  assert_eq(
    read_yjs_range_text_json(
      "{\"sameNode\":true,\"startNodeIdx\":0,\"startIndex\":4,\"endNodeIdx\":0,\"endIndex\":1,\"nodeTexts\":[\"hello\"]}"
    ),
    "{\"found\":false,\"text\":\"\"}",
  )
  assert_true(
    read_yjs_range_text_json(
      "{\"sameNode\":false,\"startNodeIdx\":0,\"startIndex\":2,\"endNodeIdx\":2,\"endIndex\":1,\"nodeTexts\":[\"abc\",\"de\",\"fg\"]}"
    ).contains("\"cdef\""),
  )
  assert_eq(
    read_yjs_range_text_json(
      "{\"sameNode\":false,\"startNodeIdx\":5,\"startIndex\":0,\"endNodeIdx\":6,\"endIndex\":1,\"nodeTexts\":[\"a\"]}"
    ),
    "{\"found\":false,\"text\":\"\"}",
  )
  assert_eq(plan_delete_yjs_range_json("bad"), "{\"ops\":[]}")
  assert_true(
    plan_delete_yjs_range_json(
      "{\"sameNode\":true,\"startNodeIdx\":0,\"startIndex\":1,\"endNodeIdx\":0,\"endIndex\":3,\"nodeLengths\":[5]}"
    ).contains("\"length\":2"),
  )
  let multi_del = plan_delete_yjs_range_json(
    "{\"sameNode\":false,\"startNodeIdx\":0,\"startIndex\":2,\"endNodeIdx\":2,\"endIndex\":1,\"nodeLengths\":[4,3,5]}"
  )
  assert_eq(j_get_arr(j_obj(parse_json_opt(multi_del).unwrap()).unwrap(), "ops").unwrap().length(), 3)
  assert_true(
    should_delete_legacy_fallback_anchor(false, false, false, false, true, "hi", "hi"),
  )
  assert_false(
    should_delete_legacy_fallback_anchor(true, false, false, false, true, "hi", "hi"),
  )
  assert_false(
    should_delete_legacy_fallback_anchor(false, false, true, true, true, "hi", "hi"),
  )
}

///|
test "YATA conflict resolution, multi-char tombstones, legacy format/attr rollbacks, and clone/merge child restore" {
  // 1. Multi-client YATA conflict loop: same origin with smaller client, larger client with matching rightOrigin,
  //    chained origin (items_before_origin non-conflicting), unrelated origin break, and multi-char tombstones
  let yata_conflict = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\":[[1,10],[2,1],[3,1],[4,1]],\"frameDeletedIds\":[],\"explicitDeletedRanges\":[]," +
    "\"saved\":{\"t\":\"text\",\"id\":[1,0],\"runs\":[" +
    "[\"a\",null,1,0,null,null,null,null]," +
    "[\"\",null,1,1,null,3,[1,0],null]," +
    "[\"b\",null,1,4,null,null,[1,3],null]," +
    "[\"m\",null,3,0,null,null,[1,0],[1,4]]," +
    "[\"n\",null,3,1,null,null,[3,0],[1,4]]," +
    "[\"z\",null,5,0,null,null,null,null]" +
    "]},\"recorded\":{\"t\":\"text\",\"id\":[1,0],\"runs\":[" +
    "[\"a\",null,1,0,null,null,null,null]," +
    "[\"x\",null,2,1,null,null,[1,0],[1,4]]," +
    "[\"y\",null,4,1,null,null,[1,0],[1,4]]," +
    "[\"w\",null,4,2,null,null,[4,1],[1,4]]," +
    "[\"b\",null,1,4,null,null,[1,3],null]" +
    "]}}",
  )
  assert_true(yata_conflict.contains("x"))
  assert_true(yata_conflict.contains("y"))
  assert_true(yata_conflict.contains("w"))

  // 2. Legacy (non-origin) recorded text where new char precedes an existing char (next_key scan)
  let legacy_next_key = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\":[[1,5],[2,0]],\"frameDeletedIds\":[],\"explicitDeletedRanges\":[]," +
    "\"saved\":{\"t\":\"text\",\"id\":[1,0],\"runs\":[[\"ab\",null,1,0,null]]}," +
    "\"recorded\":{\"t\":\"text\",\"id\":[1,0],\"runs\":[[\"X\",null,2,0,null],[\"ab\",null,1,0,null]]}}",
  )
  assert_true(legacy_next_key.contains("Xab"))

  // 3. Element merge: recorded attrHistory adds new key; child without id fallback; explicit & implicit new children; saved-only element recursion
  let el_rec_no_id = merge_saved_with_recorded_xml_node_json(
    "{\"saved\":{\"t\":\"el\",\"id\":[1,0],\"name\":\"p\",\"attrs\":null,\"children\":[]}," +
    "\"recorded\":{\"t\":\"el\",\"id\":[1,0],\"name\":\"p\",\"attrs\":null,\"children\":[{\"t\":\"text\",\"runs\":[[\"no-id\",null]]}]}}",
  )
  assert_true(el_rec_no_id.contains("no-id"))

  let el_new_attr_and_children = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\":[[1,10],[2,0]],\"frameDeletedIds\":[],\"explicitDeletedRanges\":[]," +
    "\"saved\":{\"t\":\"el\",\"id\":[1,0],\"name\":\"doc\",\"attrs\":null,\"attrHistory\":{}," +
    "\"children\":[{\"t\":\"text\",\"id\":[1,1],\"runs\":[[\"old\",null,1,1,null]]}]}," +
    "\"recorded\":{\"t\":\"el\",\"id\":[1,0],\"name\":\"doc\",\"attrs\":null," +
    "\"attrHistory\":{\"align\":[[2,1,false,\"center\",null,null]]}," +
    "\"children\":[" +
    "{\"t\":\"text\",\"id\":[2,2],\"origin\":null,\"rightOrigin\":[1,1],\"runs\":[[\"exp\",null,2,2,null]]}," +
    "{\"t\":\"text\",\"id\":[2,3],\"runs\":[[\"imp\",null,2,3,null]]}," +
    "{\"t\":\"text\",\"id\":[1,1],\"runs\":[[\"old\",null,1,1,null]]}" +
    "]}}",
  )
  assert_true(el_new_attr_and_children.contains("\"align\":\"center\""))
  assert_true(el_new_attr_and_children.contains("exp"))
  assert_true(el_new_attr_and_children.contains("imp"))

  let el_saved_only_recur = merge_saved_with_recorded_xml_node_json(
    "{\"beforeStateVector\":[[1,10]],\"frameDeletedIds\":[],\"explicitDeletedRanges\":[]," +
    "\"saved\":{\"t\":\"el\",\"id\":[1,0],\"name\":\"doc\",\"attrs\":{\"k\":1},\"children\":[{\"t\":\"text\",\"id\":[1,1],\"runs\":[[\"keep\",null,1,1,null]]}]},\"recorded\":null}",
  )
  assert_true(el_saved_only_recur.contains("keep"))
  assert_eq(merge_saved_with_recorded_xml_node_json("{}"), "null")

  // 4. Dropped children: clone path (frameDeletedIds empty) AND savedSpec+recorded merge path
  let ctx_del_only = build_revoked_restore_context_json(
    "{\"anchors\":[{\"anchorClient\":10,\"anchorClock\":20,\"deletedIds\":[[1,0,2],[1,5,1]],\"createdRange\":[10,1,3]," +
    "\"deletedTextSlices\":[[7,0,3,\"fbk\",{\"em\":true}]]," +
    "\"deletedChildren\":[[1,5,2,9,{\"t\":\"text\",\"id\":[1,5],\"runs\":[[\"new\",null,2,9,null]]}]]}]}",
  )
  let drop_clone_and_merge = plan_restore_dropped_children_json(
    "{\"context\":" +
    ctx_del_only +
    ",\"beforeStateVector\":[[1,10],[2,0]],\"frameDeletedIds\":[],\"savedChildKeys\":[\"1:0\",\"1:5\"]," +
    "\"savedChildSpecs\":{\"1:5\":{\"t\":\"text\",\"id\":[1,5],\"runs\":[[\"old\",null,1,5,null]]}}," +
    "\"items\":[" +
    "{\"client\":1,\"clock\":0,\"length\":1,\"deleted\":true,\"countable\":true}," +
    "{\"client\":1,\"clock\":5,\"length\":1,\"deleted\":true,\"countable\":true}" +
    "]}",
  )
  assert_true(drop_clone_and_merge.contains("\"kind\":\"clone\""))
  assert_true(drop_clone_and_merge.contains("\"kind\":\"materialize\""))

  // 5. Text insertion fallback to explicitDeletedTextSlices (no preSync savedRanges)
  let ctx_slice = build_revoked_restore_context_json(
    "{\"anchors\":[{\"anchorClient\":10,\"anchorClock\":20,\"deletedIds\":[[7,0,3]],\"deletedTextSlices\":[[7,0,3,\"fbk\",{\"em\":true}]]}]}",
  )
  let ins_fallback = plan_restore_text_insertions_json(
    "{\"context\":" +
    ctx_slice +
    ",\"savedRanges\":[],\"items\":[{\"client\":7,\"clock\":0,\"length\":3,\"deleted\":true,\"countable\":true}]}",
  )
  assert_true(ins_fallback.contains("\"fbk\""))

  // 6. Legacy format & attr deletion restore (deletedIds with NO explicit formatChanges / attrChanges!)
  let attr_legacy = plan_restore_element_attrs_json(
    "{\"context\":" +
    ctx_del_only +
    ",\"beforeStateVector\":[[1,10]],\"frameDeletedIds\":[],\"elements\":[{" +
    "\"hasItem\":true,\"itemClient\":1,\"itemClock\":99,\"hasSavedAttrs\":true," +
    "\"savedAttrs\":{\"level\":{\"value\":2,\"markClient\":1,\"markClock\":0},\"gone\":{\"value\":\"v\",\"markClient\":1,\"markClock\":1}}," +
    "\"currentAttrs\":{\"level\":{\"present\":true,\"value\":4,\"hasHead\":true,\"headDeleted\":false,\"headClient\":10,\"headClock\":1,\"headLength\":1}," +
    "\"gone\":{\"present\":false,\"value\":null,\"hasHead\":false}}" +
    "}]}",
  )
  assert_true(attr_legacy.contains("\"key\":\"level\""))
  assert_true(attr_legacy.contains("\"key\":\"gone\""))

  // Explicit attr revert: use_recorded_before false -> saved vs remove, and wasMarkDeletedByNonRevokedFrameTx
  let ctx_exp_attr = build_revoked_restore_context_json(
    "{\"anchors\":[{\"anchorClient\":10,\"anchorClock\":20,\"deletedIds\":[[9,0,1]]," +
    "\"attrChanges\":[[1,10,\"a\",true,2,true,1,[1,0]],[1,10,\"b\",true,2,false,null,null],[1,10,\"c\",true,2,false,null,null]]}]}",
  )
  let attr_exp = plan_restore_element_attrs_json(
    "{\"context\":" +
    ctx_exp_attr +
    ",\"beforeStateVector\":[[1,10]],\"frameDeletedIds\":[[1,3,1]],\"elements\":[{" +
    "\"hasItem\":true,\"itemClient\":1,\"itemClock\":10,\"hasSavedAttrs\":true," +
    "\"savedAttrs\":{\"a\":{\"value\":1,\"markClient\":1,\"markClock\":0},\"b\":{\"value\":9,\"markClient\":1,\"markClock\":3}}," +
    "\"currentAttrs\":{\"a\":{\"present\":true,\"value\":2},\"b\":{\"present\":true,\"value\":2},\"c\":{\"present\":true,\"value\":2}}" +
    "}]}",
  )
  assert_true(attr_exp.contains("\"key\":\"a\""))
  assert_true(attr_exp.contains("\"op\":\"remove\""))

  // Legacy format rollback: both activeFormatFromRevoked AND legacyFormatDeletedRanges + deleted boundary
  let fmt_legacy = plan_restore_text_formats_json(
    "{\"context\":" +
    ctx_del_only +
    ",\"beforeStateVector\":[[1,10]],\"frameDeletedIds\":[],\"savedRanges\":[{\"client\":1,\"startClock\":0,\"endClock\":2,\"str\":\"abc\",\"attrs\":{\"italic\":true},\"attrMarkIds\":{\"italic\":[1,0]}}]," +
    "\"items\":[" +
    "{\"client\":10,\"clock\":1,\"length\":1,\"deleted\":false,\"countable\":false,\"fmtKey\":\"strong\",\"fmtVal\":true}," +
    "{\"client\":1,\"clock\":0,\"length\":2,\"deleted\":false,\"countable\":true}," +
    "{\"client\":1,\"clock\":0,\"length\":1,\"deleted\":true,\"countable\":false}" +
    "]}",
  )
  assert_true(fmt_legacy.contains("\"strong\":null"))
  assert_true(fmt_legacy.contains("\"italic\":true"))

  // Explicit format rollback where recordedBeforeVal is used (preSlice is None)
  let ctx_exp_fmt = build_revoked_restore_context_json(
    "{\"anchors\":[{\"anchorClient\":10,\"anchorClock\":20,\"formatChanges\":[[1,0,2,\"strong\",true,\"old\",[2,5]]]}]}",
  )
  let fmt_rec_before = plan_restore_text_formats_json(
    "{\"context\":" +
    ctx_exp_fmt +
    ",\"beforeStateVector\":[[2,0]],\"frameDeletedIds\":[],\"savedRanges\":[]," +
    "\"items\":[" +
    "{\"client\":10,\"clock\":1,\"length\":1,\"deleted\":false,\"countable\":false,\"fmtKey\":\"strong\",\"fmtVal\":true}," +
    "{\"client\":1,\"clock\":0,\"length\":2,\"deleted\":false,\"countable\":true}" +
    "]}",
  )
  assert_true(fmt_rec_before.contains("\"strong\":\"old\""))

  // classify_yjs_recovery_ops_json: absent element attr cases
  let cls_attr = classify_yjs_recovery_ops_json(
    "{\"entries\":[" +
    "{\"opId\":\"a1\",\"revoked\":false,\"text\":\"\",\"attrChanges\":[[2,0,\"missing\",true,1]]}," +
    "{\"opId\":\"a2\",\"revoked\":false,\"text\":\"\",\"attrChanges\":[[2,0,\"missing\",false,1]]}," +
    "{\"opId\":\"a3\",\"revoked\":false,\"text\":\"\",\"attrChanges\":[[2,0,\"missing\",false,null]]}" +
    "],\"liveContainerItems\":[],\"liveTextNodes\":[],\"liveElementAttrs\":{\"2:0\":{}}}",
  )
  assert_true(cls_attr.contains("\"live\":[\"a3\"]"))
}
