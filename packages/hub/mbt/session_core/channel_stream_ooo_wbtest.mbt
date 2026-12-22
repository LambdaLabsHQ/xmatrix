///|
/// Comprehensive unit tests for `channel_ooo_queue.mbt` and `channel_stream_flush.mbt`.

///|
test "extract_unlockable_pending_indices_json fixpoint pruning across gaps and cross-client deps" {
  assert_eq(
    extract_unlockable_pending_indices_json("bad"),
    "{\"unlockedIndices\":[],\"remainingIndices\":[]}",
  )
  assert_eq(
    extract_unlockable_pending_indices_json("{\"entries\":[]}"),
    "{\"unlockedIndices\":[],\"remainingIndices\":[]}",
  )
  // Entry 0 (client 1, clock 0..2) unlocks Entry 1 (client 1, clock 2..3 with origin [1,1])
  // Entry 2 (client 2, clock 5..6) has a gap from sv 0 -> stays remaining
  // Entry 3 (client 3, clock 0..1 with rightOrigin [2,5]) blocked by Entry 2 -> pruned on pass 2!
  // Entry 4 is null (undecodable) -> stays remaining
  let out = extract_unlockable_pending_indices_json(
    "{\"stateVector\": [[1, 0], [2, 0], [3, 0]],\"entries\": [[{\"client\": 1, \"clock\": 0, \"length\": 2, \"origin\": null, \"rightOrigin\": null, \"parent\": null}],[{\"client\": 1, \"clock\": 2, \"length\": 1, \"origin\": [1, 1], \"rightOrigin\": null, \"parent\": null}],[{\"client\": 2, \"clock\": 5, \"length\": 1, \"origin\": null, \"rightOrigin\": null, \"parent\": null}],[{\"client\": 3, \"clock\": 0, \"length\": 1, \"origin\": null, \"rightOrigin\": [2, 5], \"parent\": null}],null]}"
  )
  let obj = j_obj(parse_json_opt(out).unwrap()).unwrap()
  assert_eq(j_get_arr(obj, "unlockedIndices").unwrap().length(), 2)
  assert_eq(j_get_arr(obj, "remainingIndices").unwrap().length(), 3)

  // Parent missing blocks entry
  let parent_blocked = extract_unlockable_pending_indices_json(
    "{\"stateVector\": [[1, 0]],\"entries\": [[{\"client\": 1, \"clock\": 0, \"length\": 1, \"origin\": null, \"rightOrigin\": null, \"parent\": [9, 3]}]]}"
  )
  assert_true(parent_blocked.contains("\"unlockedIndices\":[]"))
}

///|
test "plan_ooo_queue_admission_json, plan_post_sync_write_transition_json, and plan_sync_frame_flags_json" {
  assert_true(plan_ooo_queue_admission_json("bad").contains("\"noop\""))
  assert_true(
    plan_ooo_queue_admission_json("{\"isDuplicate\":true}").contains("\"noop\""),
  )
  assert_true(
    plan_ooo_queue_admission_json(
      "{\"isDuplicate\":false,\"existingClientIdx\":0,\"existingClientBytes\":100,\"queueLen\":1,\"totalBytes\":100,\"incomingBytes\":50,\"mergedBytes\":120}",
    ).contains("\"compact_in_place\""),
  )
  assert_true(
    plan_ooo_queue_admission_json(
      "{\"isDuplicate\":false,\"existingClientIdx\":0,\"existingClientBytes\":100,\"queueLen\":1,\"totalBytes\":100,\"incomingBytes\":50,\"mergedBytes\":2000000}",
    ).contains("\"resync_cap\""),
  )
  assert_true(
    plan_ooo_queue_admission_json(
      "{\"isDuplicate\":false,\"existingClientIdx\":-1,\"existingClientBytes\":0,\"queueLen\":2,\"totalBytes\":100,\"incomingBytes\":50,\"mergedBytes\":0}",
    ).contains("\"push_new\""),
  )
  assert_true(
    plan_ooo_queue_admission_json(
      "{\"isDuplicate\":false,\"existingClientIdx\":-1,\"existingClientBytes\":0,\"queueLen\":64,\"totalBytes\":100,\"incomingBytes\":50,\"mergedBytes\":0}",
    ).contains("\"resync_cap\""),
  )

  assert_true(plan_post_sync_write_transition_json("bad").contains("\"noop\""))
  assert_true(
    plan_post_sync_write_transition_json("{\"isWriteUpdate\":false}").contains(
      "\"noop\"",
    ),
  )
  assert_true(
    plan_post_sync_write_transition_json(
      "{\"isWriteUpdate\":true,\"hasDiff\":true,\"matchesCommitted\":false}",
    ).contains("\"mark_dirty\""),
  )
  assert_true(
    plan_post_sync_write_transition_json(
      "{\"isWriteUpdate\":true,\"hasDiff\":true,\"matchesCommitted\":true,\"dirty\":true}",
    ).contains("\"clear_dirty_and_persist\""),
  )
  assert_true(
    plan_post_sync_write_transition_json(
      "{\"isWriteUpdate\":true,\"hasDiff\":true,\"matchesCommitted\":true,\"dirty\":false}",
    ).contains("\"noop\""),
  )
  assert_true(
    plan_post_sync_write_transition_json(
      "{\"isWriteUpdate\":true,\"hasDiff\":false,\"candidatesChanged\":true}",
    ).contains("\"persist_meta_only\""),
  )
  assert_true(
    plan_post_sync_write_transition_json(
      "{\"isWriteUpdate\":true,\"hasDiff\":false,\"candidatesChanged\":false,\"oooChanged\":false}",
    ).contains("\"noop\""),
  )

  assert_true(plan_sync_frame_flags_json("bad").contains("\"checkOooDefer\":false"))
  let flags = plan_sync_frame_flags_json(
    "{\"isWriteUpdate\":true,\"hasRawUpdate\":true,\"frameCandidatesLen\":1,\"revokedLen\":1,\"oooLen\":0,\"oooBefore\":1,\"excisedAny\":true,\"resyncClientsCount\":1}"
  )
  assert_true(flags.contains("\"checkOooDefer\":true"))
  assert_true(flags.contains("\"bufferForRevocation\":true"))
  assert_true(flags.contains("\"persistDeferred\":true"))
  assert_true(flags.contains("\"atomicBroadcast\":true"))
  assert_true(flags.contains("\"resyncPendingClients\":true"))
}

///|
test "channel_stream_flush: keyframe, permanent error, combine body, expiry, guard, open, delta, close, rollback" {
  assert_false(block_stream_keyframe_due(500, 10))
  assert_true(block_stream_keyframe_due(1000, 1))
  assert_true(block_stream_keyframe_due(100, 24))

  assert_true(is_permanent_flush_error(true, false, true, false, 500))
  assert_true(is_permanent_flush_error(false, true, false, false, 500))
  assert_false(is_permanent_flush_error(false, true, true, true, 400))
  assert_true(is_permanent_flush_error(false, false, false, true, 403))
  assert_false(is_permanent_flush_error(false, false, false, true, 408))
  assert_false(is_permanent_flush_error(false, false, false, true, 429))
  assert_false(is_permanent_flush_error(false, false, false, true, 503))
  assert_false(is_permanent_flush_error(false, false, false, false, 0))

  assert_eq(combine_agent_stream_body("append", "base", "more"), "base\n\nmore")
  assert_eq(combine_agent_stream_body("append", "base", "   "), "base")
  assert_eq(combine_agent_stream_body("append", "  ", "more"), "more")
  assert_eq(combine_agent_stream_body("replace", "base", "new"), "new")

  assert_false(is_agent_stream_expired(100000.0, 50000.0))
  assert_true(is_agent_stream_expired(150000.0, 50000.0))

  assert_true(evaluate_agent_stream_guard_json("bad").contains("session_inactive"))
  assert_true(
    evaluate_agent_stream_guard_json("{\"loaded\":false,\"plan\":\"apply\"}").contains(
      "session_inactive",
    ),
  )
  assert_true(
    evaluate_agent_stream_guard_json(
      "{\"loaded\":true,\"plan\":\"reject_conflict\"}",
    ).contains("block_stream_conflict"),
  )
  assert_true(
    evaluate_agent_stream_guard_json(
      "{\"loaded\":true,\"plan\":\"reject_not_open\"}",
    ).contains("block_stream_not_open"),
  )
  assert_true(
    evaluate_agent_stream_guard_json(
      "{\"loaded\":true,\"plan\":\"ignore_duplicate_seq\"}",
    ).contains("duplicate"),
  )
  assert_true(
    evaluate_agent_stream_guard_json("{\"loaded\":true,\"plan\":\"apply\"}").contains(
      "apply",
    ),
  )

  // plan_agent_stream_open_json
  assert_true(plan_agent_stream_open_json("bad").contains("\"ok\":false"))
  assert_true(
    plan_agent_stream_open_json(
      "{\"hasActive\":true,\"activeMode\":\"replace\",\"activeStreamedText\":\"hello\",\"mode\":\"replace\",\"initialText\":\"nope\"}"
    ).contains("block_stream_prefix_mismatch"),
  )
  assert_true(
    plan_agent_stream_open_json(
      "{\"hasActive\":false,\"mode\":\"replace\",\"currentEntityVersion\":3,\"expectedEntityVersion\":5,\"hasBaseBody\":false}"
    ).contains("block_stream_version_conflict"),
  )
  assert_true(
    plan_agent_stream_open_json(
      "{\"hasActive\":false,\"mode\":\"replace\",\"currentEntityVersion\":3,\"expectedEntityVersion\":2,\"hasBaseBody\":false}"
    ).contains("block_stream_version_conflict"),
  )
  let open_ok = plan_agent_stream_open_json(
    "{\"hasActive\":false,\"mode\":\"create\",\"currentEntityVersion\":0,\"currentLiveRev\":2,\"minLiveRev\":5,\"initialText\":\"hi\",\"authorLabel\":\"\",\"nowMs\":1000,\"initialSeq\":1}"
  )
  assert_true(open_ok.contains("\"liveRevSeed\":5"))
  assert_true(open_ok.contains("\"authorLabel\":\"agent\""))
  assert_true(open_ok.contains("\"baseBodySource\":\"empty\""))
  let open_active = plan_agent_stream_open_json(
    "{\"hasActive\":true,\"activeMode\":\"replace\",\"activeStreamedText\":\"hi\",\"activeEntityVersion\":2,\"activeSince\":500,\"mode\":\"replace\",\"initialText\":\"hi there\",\"authorLabel\":\"claude\",\"nowMs\":1000,\"currentLiveRev\":4}"
  )
  assert_true(open_active.contains("\"baseBodySource\":\"active\""))
  assert_true(
    plan_agent_stream_open_json(
      "{\"hasActive\":false,\"mode\":\"replace\",\"hasBaseBody\":true,\"currentEntityVersion\":1,\"nowMs\":1000}"
    ).contains("\"baseBodySource\":\"input\""),
  )
  assert_true(
    plan_agent_stream_open_json(
      "{\"hasActive\":false,\"mode\":\"replace\",\"hasBaseBody\":false,\"currentEntityVersion\":1,\"nowMs\":1000}"
    ).contains("\"baseBodySource\":\"committed\""),
  )

  // plan_agent_stream_delta_json
  assert_true(plan_agent_stream_delta_json("bad").contains("block_stream_gap"))
  assert_true(
    plan_agent_stream_delta_json(
      "{\"hasLastSeq\":true,\"lastSeq\":1,\"incomingSeq\":3}"
    ).contains("block_stream_gap"),
  )
  let delta_append = plan_agent_stream_delta_json(
    "{\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":0,\"prevLiveRev\":1,\"nextLiveRev\":2,\"hasLastSeq\":true,\"lastSeq\":1,\"incomingSeq\":2,\"prevAgentBody\":\"hi\",\"nextAgentBody\":\"hi!\",\"lastKeyframeAt\":1000,\"lastKeyframeLiveRev\":1,\"nowMs\":1200,\"from\":{\"id\":\"u\"},\"placement\":{\"pos\":\"a\"},\"since\":900}"
  )
  assert_true(delta_append.contains("\"append\":\"!\""))
  assert_true(delta_append.contains("\"updateKeyframe\":false"))
  let delta_kf = plan_agent_stream_delta_json(
    "{\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":1,\"prevLiveRev\":1,\"nextLiveRev\":2,\"hasLastSeq\":true,\"lastSeq\":1,\"incomingSeq\":2,\"prevAgentBody\":\"hi\",\"nextAgentBody\":\"hi!\",\"lastKeyframeAt\":1000,\"lastKeyframeLiveRev\":1,\"nowMs\":2500,\"since\":900}"
  )
  assert_true(delta_kf.contains("\"body\":\"hi!\""))
  assert_true(delta_kf.contains("\"updateKeyframe\":true"))

  // build_streaming_state_frame_json
  assert_eq(build_streaming_state_frame_json("bad"), "{}")
  assert_true(
    build_streaming_state_frame_json(
      "{\"channelId\":\"c\",\"blockId\":\"b\",\"entityVersion\":1,\"liveRev\":0,\"status\":\"persisted\",\"body\":\"done\"}"
    ).contains("\"status\":\"persisted\""),
  )

  // plan_agent_stream_close_pre_json
  assert_true(plan_agent_stream_close_pre_json("bad").contains("\"ok\":false"))
  assert_true(
    plan_agent_stream_close_pre_json(
      "{\"hasLastSeq\":false,\"streamedText\":\"hello  \",\"hasFinalBody\":true,\"finalBody\":\"nope\"}"
    ).contains("block_stream_prefix_mismatch"),
  )
  assert_true(
    plan_agent_stream_close_pre_json(
      "{\"hasLastSeq\":true,\"streamedText\":\"hello\",\"hasFinalBody\":false,\"isCreate\":false,\"streamMode\":\"append\",\"streamBaseBody\":\"a\",\"canonicalStreamBase\":\"a\",\"safeLocalForCommit\":\"b\"}"
    ).contains("\"append_local\""),
  )
  assert_true(
    plan_agent_stream_close_pre_json(
      "{\"hasLastSeq\":true,\"streamedText\":\"hello\",\"hasFinalBody\":true,\"finalBody\":\"hello\",\"isCreate\":false,\"streamMode\":\"replace\",\"streamBaseBody\":\"a\",\"canonicalStreamBase\":\"a\",\"safeLocalForCommit\":\"b\"}"
    ).contains("\"three_way_merge\""),
  )
  assert_true(
    plan_agent_stream_close_pre_json(
      "{\"hasLastSeq\":true,\"streamedText\":\"hello\",\"hasFinalBody\":false,\"isCreate\":true,\"streamMode\":\"create\",\"streamBaseBody\":\"\",\"canonicalStreamBase\":\"\",\"safeLocalForCommit\":\"\"}"
    ).contains("\"target\""),
  )

  // plan_agent_stream_rollback_json
  assert_true(plan_agent_stream_rollback_json("bad").contains("\"nextLiveRev\":0"))
  let rb_unp = plan_agent_stream_rollback_json(
    "{\"channelId\":\"c\",\"blockId\":\"b\",\"unpersisted\":true,\"clientsCount\":0,\"nextLiveRev\":3}"
  )
  assert_true(rb_unp.contains("\"shouldHibernate\":true"))
  assert_true(rb_unp.contains("\"abandoned\""))
  let rb_pers_advanced = plan_agent_stream_rollback_json(
    "{\"channelId\":\"c\",\"blockId\":\"b\",\"unpersisted\":false,\"clientsCount\":1,\"currentEntityVersion\":3,\"streamEntityVersion\":2,\"nextLiveRev\":4,\"committedBody\":\"ok\"}"
  )
  assert_true(rb_pers_advanced.contains("\"nextLiveRev\":0"))
  let rb_pers_same = plan_agent_stream_rollback_json(
    "{\"channelId\":\"c\",\"blockId\":\"b\",\"unpersisted\":false,\"clientsCount\":1,\"currentEntityVersion\":2,\"streamEntityVersion\":2,\"nextLiveRev\":4,\"committedBody\":\"ok\"}"
  )
  assert_true(rb_pers_same.contains("\"nextLiveRev\":4"))
}

///|
test "flush policy, commit error, settle hibernate, external metadata, and channel block notices" {
  assert_true(plan_flush_policy_json("bad").contains("\"pause\""))
  assert_true(
    plan_flush_policy_json(
      "{\"reason\":\"disconnect\",\"hasAttachments\":false,\"hasTombstonePort\":true}"
    ).contains("\"commitReason\":\"blur\""),
  )
  assert_true(
    plan_flush_policy_json(
      "{\"reason\":\"shortcut\",\"hasAttachments\":false,\"hasTombstonePort\":true}"
    ).contains("\"allowTombstoneEmpty\":true"),
  )
  assert_true(
    plan_flush_policy_json(
      "{\"reason\":\"idle\",\"hasAttachments\":false,\"hasTombstonePort\":true}"
    ).contains("\"deferEmptyWhileEditing\":true"),
  )

  assert_true(plan_flush_commit_error_json("bad").contains("commit_failed"))
  let conflict_err = plan_flush_commit_error_json(
    "{\"code\":\"recovery_op_already_settled\",\"message\":\"already settled\",\"settledIds\":[\"op1\"],\"effectiveRecoveryOpIds\":[\"op1\"],\"hasCurrentEntityVersion\":true,\"currentEntityVersion\":4,\"epochUnchanged\":true,\"body\":\"new\",\"preConflictBaseBody\":\"old\",\"serverCurrentBody\":\"cur\",\"initiatorConnectionId\":\"c1\"}"
  )
  assert_true(conflict_err.contains("\"outcome\":\"permanent_error\""))
  assert_true(conflict_err.contains("\"shouldRollbackDoc\":true"))
  assert_true(conflict_err.contains("\"delivery\":\"unicast\""))
  let conflict_no_target = plan_flush_commit_error_json(
    "{\"code\":\"edit_conflict_unmerged\",\"message\":\"conflict\",\"settledIds\":[],\"effectiveRecoveryOpIds\":[\"op2\"],\"hasCurrentEntityVersion\":false,\"epochUnchanged\":false,\"body\":\"b\",\"preConflictBaseBody\":\"a\",\"serverCurrentBody\":\"a\",\"initiatorConnectionId\":\"\",\"lastEditorConnectionId\":\"\"}"
  )
  assert_true(conflict_no_target.contains("\"delivery\":\"none\""))
  let conflict_fallback_ids = plan_flush_commit_error_json(
    "{\"code\":\"recovery_op_already_settled\",\"message\":\"\",\"settledIds\":[],\"effectiveRecoveryOpIds\":[\"op2\"],\"hasCurrentEntityVersion\":false,\"epochUnchanged\":false,\"body\":\"b\",\"preConflictBaseBody\":\"a\",\"serverCurrentBody\":\"a\",\"initiatorConnectionId\":\"\",\"lastEditorConnectionId\":\"c2\"}"
  )
  assert_true(conflict_fallback_ids.contains("\"op2\""))
  let transient_err = plan_flush_commit_error_json(
    "{\"code\":\"\",\"message\":\"\",\"hasStatus\":true,\"status\":503,\"initiatorConnectionId\":\"\",\"lastEditorConnectionId\":\"\"}"
  )
  assert_true(transient_err.contains("\"delivery\":\"broadcast\""))
  assert_true(transient_err.contains("\"transient_error\""))

  assert_false(should_hibernate_after_settle(1, false, "committed", false, false, true))
  assert_false(should_hibernate_after_settle(0, true, "committed", false, false, true))
  assert_false(should_hibernate_after_settle(0, false, "transient_error", true, false, true))
  assert_true(should_hibernate_after_settle(0, false, "committed", false, false, true))
  assert_false(should_hibernate_after_settle(0, false, "none", true, false, false))
  assert_true(should_hibernate_after_settle(0, false, "none", false, false, false))

  assert_true(plan_external_metadata_json("bad").contains("\"changed\":false"))
  let meta = plan_external_metadata_json(
    "{\"currentEntityVersion\":1,\"currentHasAttachments\":false,\"hasInputVersion\":true,\"inputVersion\":2,\"hasInputAttachments\":true,\"inputAttachments\":true}"
  )
  assert_true(meta.contains("\"changed\":true"))
  assert_true(meta.contains("\"nextEntityVersion\":2"))
  assert_true(meta.contains("\"nextHasAttachments\":true"))

  assert_eq(build_channel_block_notice_json("bad"), "{}")
  assert_true(
    build_channel_block_notice_json(
      "{\"type\":\"session\",\"channelId\":\"c\",\"blockId\":\"b\",\"canEdit\":true,\"entityVersion\":1,\"crdtEpoch\":\"e\"}"
    ).contains("\"crdtEpoch\":\"e\""),
  )
  assert_true(
    build_channel_block_notice_json(
      "{\"type\":\"external_sync\",\"blockId\":\"b\",\"entityVersion\":2,\"authorLabel\":\"\",\"hadConflict\":false}"
    ).contains("\"authorLabel\":\"external\""),
  )
  assert_true(
    build_channel_block_notice_json(
      "{\"type\":\"committed\",\"blockId\":\"b\",\"entityVersion\":2,\"body\":\"x\",\"editedAt\":\"t\",\"editedBy\":{\"id\":\"u\"},\"wokenInstanceIds\":[\"i1\"],\"settledRecoveryOpIds\":[\"r1\"]}"
    ).contains("\"wokenInstanceIds\""),
  )
  assert_true(
    build_channel_block_notice_json("{\"type\":\"closed\",\"reason\":\"recalled\"}").contains(
      "\"recalled\"",
    ),
  )
  assert_true(
    build_channel_block_notice_json(
      "{\"type\":\"error\",\"code\":\"c\",\"message\":\"m\"}",
    ).contains("\"message\":\"m\""),
  )
  assert_true(build_channel_block_notice_json("{\"type\":\"other\"}").contains("\"other\""))
}
