///|
/// Comprehensive unit tests for `page_lineage_persist.mbt`,
/// `page_awareness_cowrite.mbt`, and `page_edit_commit.mbt`.

///|
test "page identity, fingerprinting, clientId, lineage, persist chunking, and cold-wake planners" {
  assert_eq(page_principal_key("agent", "a1"), "agent:a1")
  assert_eq(
    page_co_writer_run_key("user", "u1", true, "r", "k", true, "c"),
    "",
  )
  assert_eq(
    page_co_writer_run_key("agent", "a1", true, "r1", "k1", false, ""),
    "a1:r1:k1",
  )
  assert_eq(
    page_co_writer_run_key("agent", "a1", false, "", "", true, "c1"),
    "a1:c1",
  )
  assert_eq(
    page_co_writer_run_key("agent", "a1", false, "", "", false, ""),
    "",
  )

  let fp0 = page_markdown_fingerprint("")
  let fp1 = page_markdown_fingerprint("# Title\n\nHello")
  assert_true(fp0.length() > 0)
  assert_true(fp1 != fp0)
  assert_eq(u32_to_lower_hex(0U), "0")

  let cid_ascii = page_agent_client_id("agent:claude")
  let cid_emoji = page_agent_client_id("agent:\u{1F600}")
  assert_true(cid_ascii >= 0x40000000)
  assert_true(cid_emoji >= 0x40000000)

  // classify_page_update_lineage
  assert_eq(classify_page_update_lineage("bad"), "empty")
  assert_eq(
    classify_page_update_lineage(
      "{\"serverSv\":[[1,5]],\"structCount\":0,\"dsClients\":[],\"structRefs\":[]}",
    ),
    "empty",
  )
  assert_eq(
    classify_page_update_lineage(
      "{\"serverSv\":[[1,5]],\"structCount\":0,\"dsClients\":[1],\"structRefs\":[]}",
    ),
    "shared",
  )
  assert_eq(
    classify_page_update_lineage(
      "{\"serverSv\":[[1,5]],\"structCount\":1,\"dsClients\":[],\"structRefs\":[9,1]}",
    ),
    "shared",
  )
  assert_eq(
    classify_page_update_lineage(
      "{\"serverSv\":[[1,5]],\"structCount\":1,\"dsClients\":[9],\"structRefs\":[8]}",
    ),
    "foreign",
  )

  // plan_page_sync_receive_json
  assert_true(plan_page_sync_receive_json("bad").contains("\"ignore\""))
  assert_true(
    plan_page_sync_receive_json("{\"lineage\":\"rejected\"}").contains(
      "\"ignore\"",
    ),
  )
  assert_true(
    plan_page_sync_receive_json(
      "{\"lineage\":\"pending\",\"canEdit\":false,\"isSyncStep1\":false}",
    ).contains("\"ignore\""),
  )
  assert_true(
    plan_page_sync_receive_json(
      "{\"lineage\":\"pending\",\"canEdit\":false,\"isSyncStep1\":true,\"fragmentHasContent\":true,\"clientSv\":[[9,1]],\"serverSv\":[[1,5]]}",
    ).contains("\"reject_foreign\""),
  )
  assert_true(
    plan_page_sync_receive_json(
      "{\"lineage\":\"pending\",\"canEdit\":false,\"isSyncStep1\":true,\"fragmentHasContent\":true,\"clientSv\":[[1,2]],\"serverSv\":[[1,5]]}",
    ).contains("\"verified\""),
  )
  assert_true(
    plan_page_sync_receive_json(
      "{\"lineage\":\"pending\",\"canEdit\":true,\"isSyncStep1\":false,\"isUpdateOrStep2\":true,\"fragmentHasContent\":true,\"serverSv\":[[1,5]],\"updateStructCount\":1,\"updateDsClients\":[],\"updateStructRefs\":[9]}",
    ).contains("\"reject_foreign\""),
  )
  assert_true(
    plan_page_sync_receive_json(
      "{\"lineage\":\"pending\",\"canEdit\":true,\"isSyncStep1\":false,\"isUpdateOrStep2\":true,\"fragmentHasContent\":true,\"serverSv\":[[1,5]],\"updateStructCount\":1,\"updateDsClients\":[],\"updateStructRefs\":[1]}",
    ).contains("\"verified\""),
  )
  assert_true(
    plan_page_sync_receive_json(
      "{\"lineage\":\"pending\",\"canEdit\":true,\"isSyncStep1\":false,\"isUpdateOrStep2\":true,\"fragmentHasContent\":false}",
    ).contains("\"verified\""),
  )

  // plan_page_persist_chunking_json
  assert_true(
    plan_page_persist_chunking_json("bad").contains("\"chunkBaseBody\":false"),
  )
  let p_chunk = plan_page_persist_chunking_json(
    "{\"baseBodyBytes\":40000,\"rawUpdateBytes\":30000,\"limit\":60000,\"hasLoadBaseBodyChunks\":true,\"hasLoadDocChunks\":true,\"shardingActive\":true,\"hasLoadBlockManifestChunks\":true,\"manifestBytes\":50000,\"maxInlineManifestBytes\":32768}"
  )
  assert_true(p_chunk.contains("\"chunkBaseBody\":true"))
  assert_true(p_chunk.contains("\"chunkUpdate\":false"))
  assert_true(p_chunk.contains("\"chunkManifest\":true"))
  let p_shard_clear = plan_page_persist_chunking_json(
    "{\"baseBodyBytes\":1000,\"rawUpdateBytes\":70000,\"limit\":60000,\"hasLoadBaseBodyChunks\":false,\"hasLoadDocChunks\":false,\"shardingActive\":true,\"hasLoadBlockManifestChunks\":false,\"manifestBytes\":100,\"maxInlineManifestBytes\":32768}"
  )
  assert_true(p_shard_clear.contains("\"clearUpdateForShards\":true"))

  // filter_persisted_page_agents_json
  assert_true(
    filter_persisted_page_agents_json("bad").contains("\"droppedInvalidAgent\":false"),
  )
  let filt = filter_persisted_page_agents_json(
    "{\"nowMs\":100000000,\"agents\":[{\"clientId\":1,\"at\":99999000,\"state\":{\"user\":{\"kind\":\"agent\"}}},{\"clientId\":2,\"at\":99999000,\"state\":{\"user\":{\"kind\":\"user\"}}},{\"clientId\":3,\"at\":100,\"state\":{\"user\":{\"kind\":\"agent\"}}}],\"coWriters\":[{\"key\":\"k1\",\"bodyHash\":\"h\",\"at\":99999000},{\"key\":\"k2\",\"bodyHash\":\"h\",\"at\":100}]}"
  )
  let fobj = j_obj(parse_json_opt(filt).unwrap()).unwrap()
  assert_eq(j_get_bool(fobj, "droppedInvalidAgent"), Some(true))
  assert_eq(j_get_arr(fobj, "validAgents").unwrap().length(), 1)
  assert_eq(j_get_arr(fobj, "validCoWriters").unwrap().length(), 1)

  // plan_page_restore_migration & plan_page_pg_head_reconcile & plan_page_shard_restore_json
  assert_eq(plan_page_restore_migration(true, true, true, 0, false), "convert_legacy")
  assert_eq(plan_page_restore_migration(false, true, true, 0, false), "finish_typing")
  assert_eq(plan_page_restore_migration(false, false, true, 0, false), "merge_writing")
  assert_eq(plan_page_restore_migration(false, false, false, 0, false), "reset_orphan")
  assert_eq(plan_page_restore_migration(false, false, false, 1, false), "none")

  assert_eq(plan_page_pg_head_reconcile(false, "u1", 5, 1, false, false), "noop")
  assert_eq(
    plan_page_pg_head_reconcile(true, "system:page-session-rehydrate", 5, 1, false, false),
    "noop",
  )
  assert_eq(plan_page_pg_head_reconcile(true, "u1", 5, 1, false, false), "adopt_fresh_head")
  assert_eq(plan_page_pg_head_reconcile(true, "u1", 1, 1, true, false), "update_suggest_only")
  assert_eq(plan_page_pg_head_reconcile(true, "u1", 1, 1, false, false), "noop")

  assert_true(plan_page_shard_restore_json("bad").contains("load_fresh_head"))
  assert_true(
    plan_page_shard_restore_json(
      "{\"persistedShardModeBlocks\":true,\"hasBlockManifest\":true,\"hasPersistedUpdate\":true,\"restoredFromShards\":true,\"wantsBlockShards\":true}"
    ).contains("\"syncShardsFromLive\":true"),
  )
  assert_true(
    plan_page_shard_restore_json(
      "{\"persistedShardModeBlocks\":true,\"hasBlockManifest\":true,\"hasPersistedUpdate\":false,\"restoredFromShards\":true,\"wantsBlockShards\":true}"
    ).contains("\"rebuild_shards\""),
  )
  assert_true(
    plan_page_shard_restore_json(
      "{\"persistedShardModeBlocks\":true,\"hasBlockManifest\":true,\"hasPersistedUpdate\":false,\"restoredFromShards\":false,\"wantsBlockShards\":false}"
    ).contains("\"rollbackStaleShards\":true"),
  )
  assert_true(
    plan_page_shard_restore_json(
      "{\"persistedShardModeBlocks\":false,\"hasBlockManifest\":false,\"hasPersistedUpdate\":false,\"restoredFromShards\":false,\"wantsBlockShards\":true}"
    ).contains("\"seedShardsFromFreshHead\":true"),
  )
}

///|
test "page awareness, co-writer LRU/reconnect/disconnect/send, present, people, and output routing" {
  assert_eq(update_seen_co_writers_json("bad"), "{\"entries\":[]}")
  assert_eq(update_seen_co_writers_json("{\"key\":\"\"}"), "{\"entries\":[]}")
  let entries_arr : Array[Json] = []
  for i = 0; i < 65; i = i + 1 {
    let m : Map[String, Json] = Map([])
    m["key"] = Json::string("k" + i.to_string())
    m["bodyHash"] = Json::string("h")
    m["at"] = j_i64_val(100000000L)
    entries_arr.push(Json::object(m))
  }
  let req_lru : Map[String, Json] = Map([])
  req_lru["key"] = Json::string("k-new")
  req_lru["markdown"] = Json::string("hello")
  req_lru["nowMs"] = j_i64_val(100000000L)
  req_lru["entries"] = Json::array(entries_arr)
  let lru_out = update_seen_co_writers_json(Json::object(req_lru).stringify())
  let lru_entries = j_get_arr(j_obj(parse_json_opt(lru_out).unwrap()).unwrap(), "entries").unwrap()
  assert_eq(lru_entries.length(), 64)

  let fp = page_markdown_fingerprint("doc")
  assert_false(is_cowriter_unchanged_reconnect(false, 100.0, fp, 200.0, "doc"))
  assert_false(is_cowriter_unchanged_reconnect(true, 0.0, fp, 90000000.0, "doc"))
  assert_true(is_cowriter_unchanged_reconnect(true, 1000.0, fp, 2000.0, "doc"))

  assert_eq(next_agent_awareness_clock(100.0, 50.0), 101.0)
  assert_eq(next_agent_awareness_clock(10.0, 50.0), 50.0)

  assert_true(plan_renew_agents_json("bad").contains("\"renewClientIds\":[]"))
  let renew = plan_renew_agents_json(
    "{\"nowMs\":100000000,\"staleMs\":15000,\"resting\":[{\"clientId\":1,\"at\":100,\"inAwareness\":true,\"hasMeta\":true,\"lastUpdated\":99999000},{\"clientId\":2,\"at\":99999000,\"inAwareness\":true,\"hasMeta\":true,\"lastUpdated\":99995000},{\"clientId\":3,\"at\":99999000,\"inAwareness\":true,\"hasMeta\":true,\"lastUpdated\":99900000}]}"
  )
  let robj = j_obj(parse_json_opt(renew).unwrap()).unwrap()
  assert_eq(j_get_arr(robj, "expiredClientIds").unwrap().length(), 1)
  assert_eq(j_get_arr(robj, "renewClientIds").unwrap().length(), 1)

  assert_true(plan_drop_outdated_awareness_json("bad").contains("[]"))
  let drop = plan_drop_outdated_awareness_json(
    "{\"nowMs\":50000,\"outdatedTimeoutMs\":30000,\"entries\":[{\"clientId\":1,\"inStates\":true,\"lastUpdated\":10000},{\"clientId\":2,\"inStates\":true,\"lastUpdated\":45000}]}"
  )
  assert_true(drop.contains("[1]"))

  assert_eq(merge_agent_awareness_state_json("bad"), "null")
  let merged_aw = merge_agent_awareness_state_json(
    "{\"state\":{\"activity\":\"viewing\"},\"restingState\":{\"cursor\":{\"head\":1},\"wrote\":[{\"at\":1}]},\"nowMs\":500}"
  )
  assert_true(merged_aw.contains("\"updatedAt\":500"))
  assert_true(merged_aw.contains("\"cursor\""))
  assert_true(merged_aw.contains("\"wrote\""))

  assert_true(
    plan_cowriter_disconnect_awareness_json("bad").contains("\"keepWatching\":false"),
  )
  let disc_keep = plan_cowriter_disconnect_awareness_json(
    "{\"restingState\":{\"activity\":\"writing\",\"undo\":true,\"say\":\"hi\",\"wrote\":[{\"at\":9500}]},\"nowMs\":10000,\"inkMs\":5000}"
  )
  assert_true(disc_keep.contains("\"keepWatching\":true"))
  assert_true(disc_keep.contains("\"watching\""))
  assert_false(disc_keep.contains("\"undo\""))
  let disc_drop = plan_cowriter_disconnect_awareness_json(
    "{\"restingState\":{\"wrote\":[{\"at\":100}]},\"nowMs\":10000,\"inkMs\":5000}"
  )
  assert_true(disc_drop.contains("\"keepWatching\":false"))

  assert_eq(build_agent_awareness_payload_json("bad"), "{}")
  let aw_payload = build_agent_awareness_payload_json(
    "{\"id\":\"a1\",\"label\":\"claude\",\"color\":\"#fff\",\"kind\":\"agent\",\"harness\":\"claude\",\"conversationId\":\"c1\",\"activity\":\"editing\",\"block\":\"sec\",\"since\":100,\"stalled\":true,\"cursorAt\":{\"p\":1},\"say\":\"hi\",\"undoable\":true,\"commentId\":\" cm1 \",\"wroteFrom\":{\"p\":0},\"wroteTo\":{\"p\":1},\"wroteAt\":200}"
  )
  assert_true(aw_payload.contains("\"stalled\":true"))
  assert_true(aw_payload.contains("\"undo\":true"))
  assert_true(aw_payload.contains("\"commentId\":\"cm1\""))
  assert_true(aw_payload.contains("\"wrote\""))

  assert_eq(compute_page_present_json("bad"), "[]")
  let pres = compute_page_present_json(
    "{\"nowMs\":50000,\"states\":[{\"clientId\":1,\"hasResting\":false,\"restingAt\":0,\"state\":{\"user\":{\"name\":\"Dan\",\"color\":\"#1\",\"kind\":\"user\"},\"activity\":\"editing\",\"block\":\"b1\"}},{\"clientId\":2,\"hasResting\":false,\"restingAt\":0,\"state\":{\"user\":{\"name\":\"Dan\",\"color\":\"#1\",\"kind\":\"user\"}}},{\"clientId\":3,\"hasResting\":true,\"restingAt\":1000,\"state\":{\"user\":{\"name\":\"OldBot\",\"color\":\"#2\",\"kind\":\"agent\"}}},{\"clientId\":4,\"hasResting\":true,\"restingAt\":49000,\"state\":{\"user\":{\"name\":\"Bot\",\"color\":\"#3\",\"kind\":\"agent\",\"conversationId\":\"c1\"}}},{\"clientId\":5,\"hasResting\":false,\"restingAt\":0,\"state\":{\"user\":{\"name\":\"Bot\",\"color\":\"#3\",\"kind\":\"agent\"}}}]}"
  )
  let parr = j_arr(parse_json_opt(pres).unwrap()).unwrap()
  assert_eq(parr.length(), 3)

  assert_eq(filter_page_people_json("bad"), "[]")
  let ppl = filter_page_people_json(
    "{\"states\":[{\"clientId\":1,\"isResting\":false,\"state\":{\"user\":{\"name\":\"Dan\",\"kind\":\"user\"},\"cursor\":{\"head\":{\"x\":1}}}},{\"clientId\":2,\"isResting\":true,\"state\":{\"user\":{\"name\":\"Dan\",\"kind\":\"user\"}}},{\"clientId\":3,\"isResting\":false,\"state\":{\"user\":{\"name\":\"Bot\",\"kind\":\"agent\"}}}]}"
  )
  assert_eq(j_arr(parse_json_opt(ppl).unwrap()).unwrap().length(), 1)

  assert_true(plan_page_output_precheck_json("bad").contains("\"authorized\":false"))
  let out_pre = plan_page_output_precheck_json(
    "{\"ended\":false,\"loaded\":true,\"principalKind\":\"agent\",\"hasRunProof\":true,\"agentSuggestOnly\":false,\"nowMs\":1000,\"outputConnections\":[{\"id\":\"o1\",\"expiresAt\":500,\"source\":\"s1\",\"virtual\":true},{\"id\":\"o2\",\"expiresAt\":2000,\"source\":\"s2\",\"virtual\":false}]}"
  )
  assert_true(out_pre.contains("\"authorized\":true"))
  assert_eq(j_get_arr(j_obj(parse_json_opt(out_pre).unwrap()).unwrap(), "expired").unwrap().length(), 1)

  assert_false(is_native_output_connection_json("bad"))
  assert_true(
    is_native_output_connection_json(
      "{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":false,\"connCanCoWrite\":true,\"connPrincipalKind\":\"agent\",\"connPrincipalId\":\"a1\",\"connRunId\":\"r1\",\"connInstanceId\":\"i1\",\"connExecutionKey\":\"k1\",\"principalId\":\"a1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"k1\"}"
    ),
  )
  assert_false(
    is_native_output_connection_json(
      "{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":true,\"connCanCoWrite\":true,\"connPrincipalKind\":\"agent\",\"connPrincipalId\":\"a1\",\"connRunId\":\"r1\",\"connInstanceId\":\"i1\",\"connExecutionKey\":\"k1\",\"principalId\":\"a1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"k1\"}"
    ),
  )

  assert_true(plan_page_output_apply_pre_json("bad").contains("\"dispatch\""))
  assert_true(
    plan_page_output_apply_pre_json(
      "{\"replyType\":\"cancel\",\"native\":true,\"outputVirtual\":false}"
    ).contains("\"shouldCancelWriter\":true"),
  )
  assert_true(
    plan_page_output_apply_pre_json(
      "{\"first\":true,\"hasWriteSession\":true,\"native\":false,\"replyType\":\"answer\",\"replyTurn\":1}"
    ).contains("\"interrupt_immediate\""),
  )
  assert_true(
    plan_page_output_apply_pre_json(
      "{\"first\":true,\"hasWriteSession\":false,\"native\":false,\"replyType\":\"write\",\"replyTurn\":1}"
    ).contains("\"registerVirtual\":true"),
  )
  assert_true(
    plan_page_output_apply_pre_json(
      "{\"first\":false,\"hasWriteSession\":false,\"native\":false,\"replyType\":\"write\",\"replyTurn\":1}"
    ).contains("\"dispatch\""),
  )

  assert_true(plan_cowriter_send_json("bad").contains("\"sendSocket\":false"))
  let cws = plan_cowriter_send_json(
    "{\"request\":{\"type\":\"turn\",\"turn\":1,\"text\":\"hi\"},\"hasOutput\":false,\"connectionId\":\"conn1\",\"acknowledged\":true,\"hasInitialInput\":true,\"initialInput\":\"intro\"}"
  )
  assert_true(cws.contains("\"clearInitialInput\":true"))
  assert_true(cws.contains("intro\\n\\nhi"))
  let cws_buf = plan_cowriter_send_json(
    "{\"request\":{\"type\":\"interrupt\",\"turn\":2},\"hasOutput\":true,\"outputTurn\":2,\"outputVirtual\":true,\"outputNoticesLen\":0,\"connectionId\":\"conn1\",\"acknowledged\":false,\"hasInitialInput\":false}"
  )
  assert_true(cws_buf.contains("\"bufferNotice\":true"))
  assert_true(cws_buf.contains("\"sendSocket\":false"))

  assert_true(should_dispatch_cowriter_socket_reply(false, "write"))
  assert_true(should_dispatch_cowriter_socket_reply(true, "started"))
  assert_false(should_dispatch_cowriter_socket_reply(true, "write"))
}

///|
test "page_edit_commit: program guard, bloat error/warnings, commit attribution, reload, schedules, notices" {
  assert_true(principal_subject_to_write_budget("agent", "claude"))
  assert_true(principal_subject_to_write_budget("user", "Memory Organizer v2"))
  assert_false(principal_subject_to_write_budget("user", "Daniel"))

  assert_eq(format_program_guard_message_json("bad"), "Edit refused: .")
  let msg_single = format_program_guard_message_json(
    "[{\"name\":\"p1\",\"reason\":\"removed\"},{\"name\":\"p2\",\"reason\":\"broken\",\"detail\":\"syntax\"}]"
  )
  assert_true(msg_single.contains("running program `p1`"))
  assert_true(msg_single.contains("--remove-program p1"))
  assert_true(msg_single.contains("`p2`: syntax"))
  let msg_plural = format_program_guard_message_json(
    "[{\"name\":\"p1\",\"reason\":\"removed\"},{\"name\":\"p2\",\"reason\":\"removed\"},{\"name\":\"b1\",\"reason\":\"broken\",\"detail\":\"e1\"},{\"name\":\"b2\",\"reason\":\"broken\",\"detail\":\"e2\"}]"
  )
  assert_true(msg_plural.contains("running programs"))
  assert_true(msg_plural.contains("stop them explicitly"))

  assert_true(format_bloat_growth_error_message_json("bad").contains("page 0"))
  assert_true(
    format_bloat_growth_error_message_json(
      "{\"sectionTitle\":\"Notes\",\"beforeChars\":100,\"afterChars\":500,\"pageBeforeChars\":200,\"pageAfterChars\":600}"
    ).contains("section \"Notes\" 100"),
  )
  assert_true(
    format_bloat_growth_error_message_json(
      "{\"sectionTitle\":\"\",\"beforeChars\":100,\"afterChars\":500,\"pageBeforeChars\":200,\"pageAfterChars\":600}"
    ).contains("page 200"),
  )

  assert_eq(build_bloat_hygiene_warnings_json("bad"), "[]")
  let warns = build_bloat_hygiene_warnings_json(
    "{\"softSections\":[{\"title\":\"S1\",\"chars\":900}],\"pageNetGrew\":true,\"afterPageChars\":5000,\"sectionSoftBudget\":600,\"pageSoftBudget\":4000}"
  )
  assert_eq(j_arr(parse_json_opt(warns).unwrap()).unwrap().length(), 2)

  assert_true(plan_page_submit_edit_bloat_json("bad").contains("\"allow\""))
  assert_true(
    plan_page_submit_edit_bloat_json(
      "{\"decision\":\"block_growth\",\"hardSection\":{\"id\":\"s1\",\"title\":\"T\",\"before\":10,\"after\":50},\"beforePageChars\":20,\"afterPageChars\":60}"
    ).contains("\"sectionId\":\"s1\""),
  )
  assert_true(
    plan_page_submit_edit_bloat_json(
      "{\"decision\":\"block_growth\",\"beforePageChars\":20,\"afterPageChars\":60}"
    ).contains("\"beforeChars\":20"),
  )
  assert_true(
    plan_page_submit_edit_bloat_json(
      "{\"decision\":\"allow_with_warning\",\"softSections\":[],\"pageNetGrew\":true,\"afterPageChars\":5000,\"sectionSoftBudget\":600,\"pageSoftBudget\":4000}"
    ).contains("\"warn\""),
  )

  // plan_page_commit_attribution_json
  assert_true(plan_page_commit_attribution_json("bad").contains("settled_unchanged"))
  assert_true(
    plan_page_commit_attribution_json("{\"snapshot\":\"a\",\"baseBody\":\"a\"}").contains(
      "settled_unchanged",
    ),
  )
  assert_true(
    plan_page_commit_attribution_json(
      "{\"snapshot\":\"abcdef\",\"baseBody\":\"a\",\"maxBytes\":3}",
    ).contains("too_large"),
  )
  assert_true(
    plan_page_commit_attribution_json(
      "{\"snapshot\":\"b\",\"baseBody\":\"a\",\"maxBytes\":100,\"snapshotSeq\":1,\"editors\":[]}",
    ).contains("no_author"),
  )
  let attr = plan_page_commit_attribution_json(
    "{\"snapshot\":\"b\",\"baseBody\":\"a\",\"maxBytes\":100,\"snapshotSeq\":5,\"editors\":[{\"seq\":4,\"principal\":{\"kind\":\"user\",\"id\":\"u2\",\"label\":\"U2\",\"conversationId\":\"c2\"}},{\"seq\":2,\"principal\":{\"kind\":\"agent\",\"id\":\"a1\",\"label\":\"A1\",\"ownerUserId\":\"u1\",\"conversationId\":\"c1\"}},{\"seq\":9,\"principal\":{\"kind\":\"user\",\"id\":\"u3\",\"label\":\"U3\"}}]}"
  )
  let aobj = j_obj(parse_json_opt(attr).unwrap()).unwrap()
  assert_eq(j_get_str(aobj, "action"), Some("commit"))
  assert_eq(j_get_int(aobj, "authorIndex"), Some(0))
  assert_eq(j_get_arr(aobj, "coAuthors").unwrap().length(), 1)
  assert_eq(j_get_arr(aobj, "conversationIds").unwrap().length(), 2)

  // plan_page_reload_json
  assert_true(plan_page_reload_json("bad").contains("\"noop\""))
  assert_true(plan_page_reload_json("{\"loaded\":false}").contains("\"noop\""))
  let red = plan_page_reload_json(
    "{\"loaded\":true,\"hasRedact\":true,\"needle\":\"SECRET\",\"replacement\":\"[redacted]\",\"replace\":false,\"currentMarkdown\":\"key=SECRET\"}"
  )
  assert_true(red.contains("\"mode\":\"redact\""))
  assert_true(red.contains("[redacted]"))
  assert_true(
    plan_page_reload_json("{\"loaded\":true,\"hasRedact\":false,\"replace\":true}").contains(
      "\"replace\"",
    ),
  )
  assert_true(
    plan_page_reload_json("{\"loaded\":true,\"hasRedact\":false,\"replace\":false}").contains(
      "\"rebase\"",
    ),
  )

  // build_page_schedule_problems_json
  assert_eq(build_page_schedule_problems_json("bad"), "[]")
  let sched = build_page_schedule_problems_json(
    "[{\"source\":\"line1\",\"status\":\"open\"},{\"source\":\"line2\",\"status\":\"done\"}]"
  )
  assert_eq(j_arr(parse_json_opt(sched).unwrap()).unwrap().length(), 1)

  // build_page_notice_json
  assert_eq(build_page_notice_json("bad"), "{}")
  assert_true(
    build_page_notice_json(
      "{\"type\":\"session\",\"headRevision\":3,\"canEdit\":true,\"docEpoch\":\"e1\"}",
    ).contains("\"docEpoch\":\"e1\""),
  )
  assert_true(
    build_page_notice_json(
      "{\"type\":\"session-reset\",\"reason\":\"crdt_lineage_mismatch\",\"docEpoch\":\"e2\"}",
    ).contains("\"e2\""),
  )
  assert_true(
    build_page_notice_json("{\"type\":\"access\",\"canEdit\":false}").contains(
      "false",
    ),
  )
  assert_true(
    build_page_notice_json(
      "{\"type\":\"committed\",\"revision\":4,\"headRevision\":4,\"author\":\"Dan\"}",
    ).contains("\"Dan\""),
  )
  assert_true(
    build_page_notice_json(
      "{\"type\":\"suggestion\",\"revision\":5,\"author\":\"Bot\"}",
    ).contains("\"Bot\""),
  )
  assert_true(
    build_page_notice_json("{\"type\":\"error\",\"code\":\"too_large\"}").contains(
      "too_large",
    ),
  )
  assert_true(build_page_notice_json("{\"type\":\"other\"}").contains("\"other\""))
}

///|
test "page_awareness_cowrite edge cases and defensive guards" {
  // Malformed array elements skipped safely across all awareness/presence/output planners
  let _ = update_seen_co_writers_json(
    "{\"key\":\"k\",\"markdown\":\"m\",\"nowMs\":100,\"entries\":[123,{\"key\":\"k\",\"at\":100}]}",
  )
  let _ = plan_renew_agents_json("{\"nowMs\":100,\"staleMs\":10,\"resting\":[123]}")
  let _ = plan_drop_outdated_awareness_json("{\"nowMs\":100,\"outdatedTimeoutMs\":10,\"entries\":[123]}")
  assert_eq(merge_agent_awareness_state_json("{\"state\":null}"), "null")
  assert_true(
    plan_cowriter_disconnect_awareness_json("{\"restingState\":null}").contains("\"keepWatching\":false"),
  )
  assert_true(
    build_agent_awareness_payload_json("{\"id\":\"a\",\"label\":\"l\",\"color\":\"#0\",\"wrote\":[{\"at\":1}]}").contains("\"wrote\":[{\"at\":1}]"),
  )
  let _ = compute_page_present_json(
    "{\"nowMs\":100,\"states\":[123,{\"state\":null},{\"state\":{\"user\":null}},{\"state\":{\"user\":{\"name\":1}}},{\"state\":{\"user\":{\"name\":\"x\",\"color\":1}}}]}",
  )
  let _ = filter_page_people_json(
    "{\"states\":[123,{\"state\":null},{\"state\":{\"user\":null}},{\"state\":{\"user\":{\"name\":1}}}]}",
  )
  assert_true(
    plan_page_output_precheck_json("{\"ended\":true,\"loaded\":true,\"principalKind\":\"agent\",\"hasRunProof\":true,\"agentSuggestOnly\":false}").contains("\"authorized\":false"),
  )
  let _ = plan_page_output_precheck_json(
    "{\"ended\":false,\"loaded\":true,\"principalKind\":\"agent\",\"hasRunProof\":true,\"agentSuggestOnly\":false,\"nowMs\":100,\"outputConnections\":[123]}",
  )
  // Every negative guard of is_native_output_connection_json
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":false}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":false}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":false}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":false,\"connCanCoWrite\":false}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":false,\"connCanCoWrite\":true,\"connPrincipalKind\":\"user\"}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":false,\"connCanCoWrite\":true,\"connPrincipalKind\":\"agent\",\"connPrincipalId\":\"a\",\"principalId\":\"b\"}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":false,\"connCanCoWrite\":true,\"connPrincipalKind\":\"agent\",\"connPrincipalId\":\"a\",\"principalId\":\"a\",\"connRunId\":\"r1\",\"runId\":\"r2\"}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":false,\"connCanCoWrite\":true,\"connPrincipalKind\":\"agent\",\"connPrincipalId\":\"a\",\"principalId\":\"a\",\"connRunId\":\"r1\",\"runId\":\"r1\",\"connInstanceId\":\"i1\",\"instanceId\":\"i2\"}"))
  assert_false(is_native_output_connection_json("{\"hasWriteSession\":true,\"connExists\":true,\"connAcknowledged\":true,\"connStreams\":false,\"connCanCoWrite\":true,\"connPrincipalKind\":\"agent\",\"connPrincipalId\":\"a\",\"principalId\":\"a\",\"connRunId\":\"r1\",\"runId\":\"r1\",\"connInstanceId\":\"i1\",\"instanceId\":\"i1\",\"connExecutionKey\":\"k1\",\"executionKey\":\"k2\"}"))
  assert_true(plan_cowriter_send_json("{\"request\":null}").contains("\"sendSocket\":false"))
  assert_true(
    plan_page_output_apply_pre_json(
      "{\"first\":true,\"hasWriteSession\":true,\"native\":true,\"replyType\":\"answer\",\"replyTurn\":1,\"writerAcceptsTurn\":false}",
    ).contains("\"interrupt_immediate\""),
  )
}
