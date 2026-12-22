///|
test "space_control: limits, keys, mutations, restore, deletions, policies, invites, joins" {
  assert_eq(validate_space_page_limit(false, 0.0, 200).limit, 100)
  assert_eq(validate_space_page_limit(true, 500.0, 200).limit, 200)
  assert_false(validate_space_page_limit(true, 0.0, 200).ok)

  assert_true(validate_space_expected_version(false, 0.0, 1).ok)
  assert_false(validate_space_expected_version(true, 0.0, 1).ok)
  assert_true(validate_space_expected_version(true, 1.0, 1).ok)

  assert_eq(compute_channel_name_storage_key("general", "ch1"), "general\u{001f}ch1")
  let long_id = StringBuilder(capacity=310)
  for i = 0; i < 305; i = i + 1 {
    long_id.write_char('x')
  }
  assert_eq(compute_channel_name_storage_key("general", long_id.to_string()).length(), 299)

  assert_true(validate_space_invite_limits(true, 24.0, true, 10.0).ok)
  assert_false(validate_space_invite_limits(true, 0.0, false, 0.0).ok)
  assert_false(validate_space_invite_limits(false, 0.0, true, 20000.0).ok)

  assert_true(validate_metadata_history_bounds(true, 5.0, false, 0.0, 20.0).ok)
  assert_false(validate_metadata_history_bounds(true, 5.0, true, 3.0, 20.0).ok)
  assert_false(validate_metadata_history_bounds(false, 0.0, true, -1.0, 20.0).ok)
  assert_false(validate_metadata_history_bounds(false, 0.0, false, 0.0, 101.0).ok)

  assert_eq(normalize_space_flow_limit(false, 0.0, 8, 20), 8)
  assert_eq(normalize_space_flow_limit(true, 0.0, 8, 20), 8)
  assert_eq(normalize_space_flow_limit(true, -3.0, 8, 20), 1)
  assert_eq(normalize_space_flow_limit(true, 50.0, 8, 20), 20)
  assert_eq(normalize_space_flow_limit(true, 5.9, 8, 20), 5)

  // Space mutation policy
  assert_eq(decide_space_mutation_policy("space_delete", false, 0.0, 1.0, Some("owner"), true, Some("self"), "u2", "u1", false, None, None).error_code, Some("forbidden"))
  assert_eq(decide_space_mutation_policy("space_delete", false, 0.0, 1.0, Some("owner"), true, Some("admin_solo"), "u1", "u1", true, None, None).error_code, Some("admin_delete_shared_owned_space"))
  assert_eq(decide_space_mutation_policy("space_delete", false, 0.0, 1.0, Some("owner"), false, None, "u1", "u1", false, Some("scheduled"), Some("u1")).decision, "return_scheduled_reuse")
  assert_eq(decide_space_mutation_policy("space_update", true, 2.0, 1.0, Some("admin"), false, None, "u1", "u2", false, None, None).error_code, Some("conflict"))
  assert_eq(decide_space_mutation_policy("space_update", false, 0.0, 1.0, Some("member"), false, None, "u1", "u2", false, None, None).error_code, Some("forbidden"))
  assert_eq(decide_space_mutation_policy("space_delete", false, 0.0, 1.0, Some("admin"), false, None, "u1", "u2", false, None, None).error_code, Some("forbidden"))
  let mut_ok = decide_space_mutation_policy("space_update", false, 0.0, 3.0, Some("admin"), false, None, "u1", "u2", false, None, None)
  assert_eq(mut_ok.decision, "proceed")
  assert_eq(mut_ok.next_version, 4.0)

  // Restore
  let sorted_u = collect_sorted_unique_ids("u2", FixedArray::from_array(["u3", "u1", "u2"]))
  assert_eq(sorted_u.length(), 3)
  assert_eq(sorted_u[0], "u1")
  assert_eq(decide_space_restore_policy(false, None, None, "u1", sorted_u, sorted_u, FixedArray::from_array([])).error_code, Some("not_found"))
  assert_eq(decide_space_restore_policy(true, Some("u1"), Some("purging"), "u1", sorted_u, sorted_u, FixedArray::from_array([])).error_code, Some("space_purge_started"))
  assert_eq(decide_space_restore_policy(true, Some("u1"), Some("scheduled"), "u1", sorted_u, FixedArray::from_array(["u1"]), FixedArray::from_array([])).decision, "refresh_accounts")
  assert_eq(decide_space_restore_policy(true, Some("u1"), Some("scheduled"), "u1", FixedArray::from_array(["u1"]), FixedArray::from_array(["u2"]), FixedArray::from_array([])).decision, "refresh_accounts")
  assert_eq(decide_space_restore_policy(true, Some("u1"), Some("scheduled"), "u1", sorted_u, sorted_u, FixedArray::from_array(["u1"])).error_code, Some("forbidden"))
  assert_eq(decide_space_restore_policy(true, Some("u1"), Some("scheduled"), "u1", sorted_u, sorted_u, FixedArray::from_array([])).decision, "proceed")

  // Merge deletions
  assert_eq(merge_space_deletions_json(""), "[]")
  let merged_d = merge_space_deletions_json("[[{\"spaceId\":\"s2\",\"purgeAfter\":\"2026-02\"},{\"spaceId\":\"s1\",\"purgeAfter\":\"2026-01\"}],[{\"spaceId\":\"s1\",\"purgeAfter\":\"2026-01\"}]]")
  assert_true(str_contains(merged_d, "\"spaceId\":\"s1\""))

  // Member creation policy
  assert_eq(decide_member_creation_policy(Some("admins"), None, true, 1.0, false, None, None, 0.0).error_code, Some("conflict"))
  assert_eq(decide_member_creation_policy(Some("admins"), None, false, 0.0, true, Some("admins"), Some("members"), 1.0).error_code, Some("conflict"))
  let mcp_ok = decide_member_creation_policy(Some("admins"), None, false, 0.0, false, None, None, 0.0)
  assert_true(mcp_ok.ok && mcp_ok.next_version == 1.0 && mcp_ok.agent_creation == "admins")

  // Space member mutation
  assert_eq(decide_space_member_mutation("space_member_put", "a1", "u1", false, 0.0, true, Some("owner"), 1.0, false, false).error_code, Some("forbidden"))
  assert_eq(decide_space_member_mutation("space_member_put", "a1", "u1", true, 2.0, false, None, 0.0, true, false).error_code, Some("conflict"))
  let put_new = decide_space_member_mutation("space_member_put", "a1", "u1", false, 0.0, false, None, 0.0, true, false)
  assert_true(put_new.ok && put_new.needs_seat_admission && put_new.change_kind == "granted")
  let put_upd = decide_space_member_mutation("space_member_put", "a1", "u1", true, 1.0, true, Some("member"), 1.0, false, false)
  assert_true(put_upd.ok && !put_upd.needs_seat_admission && put_upd.change_kind == "entitlement_changed")
  assert_eq(decide_space_member_mutation("space_member_remove", "u1", "u1", false, 0.0, false, None, 0.0, false, false).error_code, Some("not_found"))
  assert_eq(decide_space_member_mutation("space_member_remove", "u1", "u1", true, 2.0, true, Some("member"), 1.0, false, false).error_code, Some("conflict"))
  let rem_ok = decide_space_member_mutation("space_member_remove", "u1", "u1", false, 0.0, true, Some("member"), 1.0, false, false)
  assert_true(rem_ok.ok && !rem_ok.needs_admin && rem_ok.change_kind == "revoked")

  // Channel access mutation
  assert_eq(decide_channel_access_mutation("channel_access_put", "a1", "user", "u1", false, None, None, false, false, 0.0, false, 0.0).error_code, Some("not_found"))
  assert_eq(decide_channel_access_mutation("channel_access_put", "a1", "user", "u1", true, Some("closed"), Some("member"), true, false, 0.0, false, 0.0).error_code, Some("forbidden"))
  assert_eq(decide_channel_access_mutation("channel_access_remove", "u1", "user", "u1", true, Some("closed"), None, true, true, 1.0, false, 0.0).error_code, Some("forbidden"))
  assert_eq(decide_channel_access_mutation("channel_access_put", "a1", "user", "u1", true, Some("open"), Some("admin"), true, false, 0.0, false, 0.0).error_code, Some("conflict"))
  assert_eq(decide_channel_access_mutation("channel_access_put", "a1", "user", "u1", true, Some("closed"), Some("admin"), false, false, 0.0, false, 0.0).error_code, Some("not_found"))
  assert_eq(decide_channel_access_mutation("channel_access_put", "a1", "agent", "ag1", true, Some("closed"), Some("admin"), false, false, 0.0, false, 0.0).error_code, Some("not_found"))
  assert_eq(decide_channel_access_mutation("channel_access_put", "a1", "user", "u1", true, Some("closed"), Some("admin"), true, false, 0.0, true, 1.0).error_code, Some("conflict"))
  assert_true(decide_channel_access_mutation("channel_access_put", "a1", "user", "u1", true, Some("closed"), Some("admin"), true, false, 0.0, false, 0.0).ok)
  assert_eq(decide_channel_access_mutation("channel_access_remove", "u1", "user", "u1", true, Some("closed"), Some("member"), true, false, 0.0, false, 0.0).error_code, Some("not_found"))
  assert_eq(decide_channel_access_mutation("channel_access_remove", "u1", "user", "u1", true, Some("closed"), Some("member"), true, true, 2.0, true, 1.0).error_code, Some("conflict"))
  assert_true(decide_channel_access_mutation("channel_access_remove", "u1", "user", "u1", true, Some("closed"), Some("member"), true, true, 2.0, false, 0.0).ok)

  // Accept invite & join open space
  assert_eq(decide_accept_space_invite("active", true, 100.0, 200.0, false, 0.0, 0.0, None, "u1", false, false, false).error_code, Some("invite_expired"))
  assert_eq(decide_accept_space_invite("expired", false, 0.0, 200.0, false, 0.0, 0.0, None, "u1", false, false, false).error_code, Some("invite_expired"))
  assert_eq(decide_accept_space_invite("active", false, 0.0, 200.0, true, 1.0, 1.0, None, "u1", false, false, false).error_code, Some("invite_exhausted"))
  assert_eq(decide_accept_space_invite("active", false, 0.0, 200.0, false, 0.0, 0.0, None, "u1", true, false, false).decision, "join_request")
  let inv_join = decide_accept_space_invite("active", false, 0.0, 200.0, true, 1.0, 0.0, None, "u1", false, false, false)
  assert_eq(inv_join.decision, "join_member")
  assert_eq(inv_join.next_status, "accepted")
  assert_eq(decide_accept_space_invite("active", false, 0.0, 200.0, false, 0.0, 0.0, None, "u1", false, true, true).decision, "update_profile")
  assert_eq(decide_accept_space_invite("active", false, 0.0, 200.0, false, 0.0, 0.0, None, "u1", false, true, false).decision, "noop_member")

  assert_eq(decide_join_open_space(false, false, None, false).error_code, Some("space_not_found"))
  assert_eq(decide_join_open_space(true, false, Some("invite"), false).error_code, Some("space_not_joinable"))
  assert_eq(decide_join_open_space(true, false, Some("open"), true).decision, "already_member")
  assert_eq(decide_join_open_space(true, false, Some("approval"), false).decision, "approval_request")
  assert_eq(decide_join_open_space(true, false, Some("open"), false).decision, "direct_join")
}

///|
test "space_control: channel configure, metadata patch, move tree, transfers, routes, serializers" {
  assert_eq(decide_channel_configure_preflight(false, None, 0.0, false, 0.0, None, false, false, false, false, false, false, 0.0, false, false, false, false, 0.0, 0.0).error_code, Some("not_found"))
  assert_eq(decide_channel_configure_preflight(true, Some("open"), 2.0, true, 1.0, Some("admin"), false, false, false, false, false, false, 0.0, false, false, false, false, 0.0, 0.0).error_code, Some("conflict"))
  assert_eq(decide_channel_configure_preflight(true, Some("open"), 2.0, false, 0.0, Some("member"), false, false, false, false, false, false, 0.0, false, false, false, false, 0.0, 0.0).error_code, Some("forbidden"))
  assert_eq(decide_channel_configure_preflight(true, Some("open"), 2.0, false, 0.0, Some("member"), true, false, true, false, false, false, 0.0, false, false, false, false, 0.0, 0.0).error_code, Some("channel_about_scope_invalid"))
  assert_eq(decide_channel_configure_preflight(true, Some("open"), 2.0, false, 0.0, Some("admin"), false, false, false, false, false, false, 0.0, false, false, false, true, 5.0, 4.0).error_code, Some("metadata_revision_conflict"))
  assert_eq(decide_channel_configure_preflight(true, Some("open"), 2.0, false, 0.0, Some("admin"), false, false, false, false, false, true, 1.0, false, false, false, false, 0.0, 0.0).error_code, Some("invalid_command"))
  assert_true(decide_channel_configure_preflight(true, Some("open"), 2.0, false, 0.0, None, false, true, false, false, true, false, 0.0, false, false, false, false, 0.0, 0.0).ok)

  // Metadata patch
  let p_auto_err = apply_channel_metadata_patch_json("orig", "{}", "{\"name\":\"auto\",\"automaticName\":true}", None, "t1")
  assert_eq(p_auto_err.error_code, Some("channel_named_by_person"))
  let p_ok = apply_channel_metadata_patch_json(
    "orig",
    "{\"autoName\":true,\"spaceFlowSubscription\":true}",
    "{\"name\":\"new\",\"automaticName\":true,\"settleAutomaticName\":true,\"topic\":\" t \",\"summary\":\" s \",\"summaryAuthor\":{\"agentName\":\"ag\",\"throughSequence\":3,\"throughContentRevision\":2},\"deleteSpaceFlowSubscription\":true}",
    None,
    "t1",
  )
  assert_true(p_ok.ok && p_ok.next_name == "new")
  assert_true(str_contains(p_ok.metadata_json, "\"autoNameSettled\":true"))
  assert_true(str_contains(p_ok.metadata_json, "\"throughSequence\":3"))
  let p_clear = apply_channel_metadata_patch_json(
    "orig",
    "{\"autoName\":true,\"topic\":\"x\",\"summary\":\"y\"}",
    "{\"name\":\"human\",\"automaticName\":false,\"topic\":null,\"summary\":null}",
    Some("{\"name\":\"restored\",\"summary\":\"rs\",\"auto_name\":true,\"summary_source_json\":{\"a\":1}}"),
    "t1",
  )
  assert_true(p_clear.ok)
  let p_rest_null = apply_channel_metadata_patch_json("orig", "{\"autoName\":true}", "{}", Some("{\"name\":\"r\",\"summary\":null,\"auto_name\":false,\"summary_source_json\":null}"), "t1")
  assert_true(p_rest_null.ok && p_rest_null.next_name == "r")

  // Move tree snapshot
  assert_true(verify_move_tree_snapshot(FixedArray::from_array(["b", "a"]), FixedArray::from_array([2.0, 1.0]), FixedArray::from_array(["a", "b"]), FixedArray::from_array([1.0, 2.0])))
  assert_false(verify_move_tree_snapshot(FixedArray::from_array(["a"]), FixedArray::from_array([1.0]), FixedArray::from_array(["a", "b"]), FixedArray::from_array([1.0, 2.0])))
  assert_false(verify_move_tree_snapshot(FixedArray::from_array(["a"]), FixedArray::from_array([1.0]), FixedArray::from_array(["a"]), FixedArray::from_array([2.0])))

  // Transfer proposal replay & cross-space gate
  assert_false(decide_transfer_proposal_replay(false, None, None, false, None, None, "c1", "s2", "user", "u1").reused)
  assert_true(decide_transfer_proposal_replay(true, Some("c1"), Some("s2"), false, Some("u1"), Some("user"), "c1", "s2", "user", "u1").reused)
  assert_eq(decide_transfer_proposal_replay(true, Some("c2"), Some("s2"), false, Some("u1"), Some("user"), "c1", "s2", "user", "u1").error_code, Some("transfer_id_conflict"))

  assert_eq(decide_cross_space_transfer_gate(false, None, None, None, None, false, false, "c1", "s1", "s2", true, false, 0).error_code, Some("transfer_confirmation_required"))
  assert_eq(decide_cross_space_transfer_gate(true, Some("pending"), Some("c1"), Some("s1"), Some("s2"), true, true, "c1", "s1", "s2", false, false, 0).error_code, Some("transfer_admin_required"))
  assert_eq(decide_cross_space_transfer_gate(true, Some("pending"), Some("c1"), Some("s1"), Some("s2"), true, true, "c1", "s1", "s2", true, true, 0).error_code, Some("invalid_command"))
  assert_true(decide_cross_space_transfer_gate(true, Some("pending"), Some("c1"), Some("s1"), Some("s2"), true, true, "c1", "s1", "s2", true, true, 1).ok)

  // Membership route payload & archive stop targets
  assert_false(decide_membership_route_payload(false, 0.0, None, None, false, 0.0, None).ok)
  let m_act = decide_membership_route_payload(true, 5.0, Some("h1"), Some("admin"), true, 3.0, Some("m1"))
  assert_eq(m_act.state, "active")
  assert_eq(m_act.updated_at, "m1")
  let m_del = decide_membership_route_payload(true, 5.0, Some("h1"), None, false, 0.0, None)
  assert_eq(m_del.state, "deleted")
  assert_eq(m_del.updated_at, "h1")

  assert_eq(build_archive_stop_targets_json(""), "[]")
  let st = build_archive_stop_targets_json("[{\"instance_id\":\"i1\",\"run_id\":\"r1\",\"owner_user_id\":\"u1\",\"machine_owner_user_id\":\"u1\",\"metadata_json\":{\"machineId\":\"m1\",\"hostId\":\"h1\",\"executionKey\":\"ek1\"}},{\"instance_id\":\"i2\",\"run_id\":\"r2\",\"owner_user_id\":\"u1\",\"machine_owner_user_id\":\"u1\",\"metadata_json\":{}}]")
  assert_true(str_contains(st, "\"executionKey\":\"ek1\""))
  assert_false(str_contains(st, "\"i2\""))

  // Serializers & route partitioning
  assert_eq(serialize_space_json("", "[]", None, None, false, 0.0), "{}")
  let sp = serialize_space_json(
    "{\"space_id\":\"s1\",\"owner_user_id\":\"u1\",\"name\":\"Demo\",\"metadata_json\":{\"a\":1},\"created_at\":\"t1\",\"updated_at\":\"t2\"}",
    "[{\"user_id\":\"u1\",\"role\":\"owner\",\"joined_at\":\"t1\",\"email\":\"a@b\",\"profile_name\":\"Alice\",\"profile_avatar_url\":\"https://x\",\"profile_handle\":\"alice\",\"profile_bio\":\"bio\",\"profile_time_zone\":\"UTC\",\"profile_version\":2},{\"user_id\":\"u2\",\"role\":\"member\",\"joined_at\":\"t1\",\"display_name\":\"Bob\",\"profile_version\":null}]",
    Some("admins"), Some("members"), true, 3.0,
  )
  assert_true(str_contains(sp, "\"pendingJoinRequestCount\":3"))
  assert_true(str_contains(sp, "\"name\":\"Bob\""))

  assert_eq(partition_channel_public_routes_json(""), "{}")
  let part = partition_channel_public_routes_json("[{\"space_id\":\"s1\",\"channel_id\":\"c1\",\"mode\":\"open\",\"public_id\":\"p1\",\"published_at\":\"t1\",\"updated_at\":\"t2\",\"canonical_segment\":\"seg\"},{\"space_id\":\"s1\",\"channel_id\":\"c2\",\"mode\":\"closed\",\"public_id\":null,\"published_at\":null}]")
  assert_true(str_contains(part, "\"unpublishedBySpace\":{\"s1\":[\"c2\"]}"))
  assert_true(str_contains(part, "\"publishedBySpace\":{\"s1\":["))

  let del_v = extract_deleted_channel_versions_json(FixedArray::from_array(["c1", "c2"]), "[{\"entityId\":\"c1\",\"entityVersion\":7}]", 3.0)
  assert_true(str_contains(del_v, "\"entityVersion\":7"))
  assert_true(str_contains(del_v, "\"entityVersion\":3"))

  let ch_err = serialize_channel_json("{}", None, None, "open", "space:s1", 0.0, -1.0, FixedArray::from_array([]), "{}", "t1", "t2")
  assert_eq(ch_err.error_code, Some("channel_content_revision_invalid"))
  let ch_ok = serialize_channel_json("{\"id\":\"c1\"}", Some("{\"topic\":\"hi\"}"), Some("user-1"), "closed", "channel:c1", 5.0, 2.0, FixedArray::from_array(["u2", "u1"]), "{\"u1\":true}", "t1", "t2")
  assert_true(ch_ok.ok && str_contains(ch_ok.json, "\"visibleHumanMemberIds\":[\"user:u1\",\"user:u2\"]") && str_contains(ch_ok.json, "\"createdBy\":\"user-1\""))
  let ch_no_creator = serialize_channel_json("{\"id\":\"c2\"}", None, Some(""), "open", "space:s1", 0.0, 0.0, FixedArray::from_array([]), "{}", "t1", "t2")
  assert_true(ch_no_creator.ok && !str_contains(ch_no_creator.json, "\"createdBy\""))

  assert_eq(decide_create_channel_checks(false, false, false, None, None, "u1").error_code, Some("forbidden"))
  assert_eq(decide_create_channel_checks(true, false, false, Some("member"), None, "u1").error_code, Some("space_not_found"))
  assert_eq(decide_create_channel_checks(true, true, true, Some("member"), None, "u1").error_code, Some("channel_exists"))
  let cc_ok = decide_create_channel_checks(true, true, false, Some("participant"), Some("{\"intakeOf\":\"spoof\",\"k\":1}"), "u1")
  assert_true(cc_ok.ok && str_contains(cc_ok.metadata_json, "\"intakeOf\":\"u1\""))

  let jr = project_join_requests_page_json("[{\"join_request_id\":\"j1\",\"user_id\":\"u1\",\"role\":\"member\",\"email\":\"e\",\"display_name\":\"d\",\"avatar_url\":\"a\",\"requested_at\":\"t1\"},{\"join_request_id\":\"j2\",\"user_id\":\"u2\",\"role\":\"member\",\"requested_at\":\"t2\"}]", "s1", 1)
  assert_true(str_contains(jr, "\"cursor\":\"j1\""))

  let fl1 = project_space_flows_json("[{\"channel_id\":\"c1\",\"name\":\"n1\",\"metadata_json\":{\"summary\":\" hi \"},\"updated_at\":\"t1\"},{\"channel_id\":\"c2\",\"name\":\"n2\",\"metadata_json\":null,\"updated_at\":\"t2\"}]", false)
  assert_true(str_contains(fl1, "\"summary\":\"hi\""))
  assert_false(str_contains(fl1, "\"summary\":null"))
  let fl2 = project_space_flows_json("[{\"channel_id\":\"c2\",\"name\":\"n2\",\"metadata_json\":null,\"updated_at\":\"t2\"}]", true)
  assert_true(str_contains(fl2, "\"summary\":null"))
}
