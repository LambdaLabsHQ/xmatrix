///|
fn t_contains(s : String, needle : String) -> Bool {
  let slen = s.length()
  let nlen = needle.length()
  if nlen == 0 {
    return true
  }
  if nlen > slen {
    return false
  }
  for i = 0; i <= slen - nlen; i = i + 1 {
    let mut ok = true
    for j = 0; j < nlen; j = j + 1 {
      if s.code_unit_at(i + j) != needle.code_unit_at(j) {
        ok = false
        break
      }
    }
    if ok {
      return true
    }
  }
  false
}

///|
fn t_starts_with(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if s.length() < plen {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if s.code_unit_at(i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn t_ends_with(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  let len = s.length()
  if len < slen {
    return false
  }
  let off = len - slen
  for i = 0; i < slen; i = i + 1 {
    if s.code_unit_at(off + i) != suffix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn t_repeat(unit : String, count : Int) -> String {
  let buf = StringBuilder()
  for i = 0; i < count; i = i + 1 {
    buf.write_string(unit)
  }
  buf.to_string()
}

///|
fn t_join(parts : Array[String], sep : String) -> String {
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_string(sep)
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
test "admin_user_deletion_policy covers all blockers and failure messages" {
  let preview = @runtime_policies.build_admin_user_deletion_preview({
    actorUserId: "u1",
    targetUserId: "u1",
    targetIsPlatformAdmin: true,
    hasAuthUser: true,
    authUserEmail: Some("u1@test.com"),
    requestState: Some("preparing"),
    fencesCleared: false,
    ownedSpaces: [
      { spaceId: "s1", name: "Pin", members: 1, hasPaidSubscription: false, hasPendingCheckout: false, isPinned: true },
      { spaceId: "s2", name: "Shared", members: 3, hasPaidSubscription: false, hasPendingCheckout: false, isPinned: false },
      { spaceId: "s3", name: "Paid", members: 1, hasPaidSubscription: true, hasPendingCheckout: false, isPinned: false },
      { spaceId: "s4", name: "Pend", members: 1, hasPaidSubscription: false, hasPendingCheckout: true, isPinned: false },
      { spaceId: "s5", name: "Solo", members: 1, hasPaidSubscription: false, hasPendingCheckout: false, isPinned: false },
    ],
    memberships: [{ spaceId: "m1", name: "Mem" }],
    activeExecutions: 1,
    credentialCapacityExceeded: true,
    overflow: false,
  })
  assert_false(preview.eligible)
  assert_eq(preview.blockers.length(), 9)
  assert_eq(preview.soloOwnedSpacesToClose.length(), 1)
  assert_eq(preview.email, Some("u1@test.com"))

  let blocked_preview = @runtime_policies.build_admin_user_deletion_preview({
    actorUserId: "a",
    targetUserId: "b",
    targetIsPlatformAdmin: false,
    hasAuthUser: true,
    authUserEmail: Some(""),
    requestState: Some("blocked"),
    fencesCleared: false,
    ownedSpaces: [],
    memberships: [],
    activeExecutions: 0,
    credentialCapacityExceeded: false,
    overflow: true,
  })
  assert_eq(blocked_preview.email, None)
  assert_eq(blocked_preview.blockers.length(), 2)

  let done_preview = @runtime_policies.build_admin_user_deletion_preview({
    actorUserId: "a",
    targetUserId: "b",
    targetIsPlatformAdmin: false,
    hasAuthUser: false,
    authUserEmail: None,
    requestState: Some("completed"),
    fencesCleared: true,
    ownedSpaces: [],
    memberships: [],
    activeExecutions: 0,
    credentialCapacityExceeded: false,
    overflow: false,
  })
  assert_false(done_preview.eligible)
  assert_eq(done_preview.blockers[0].kind, "already_deleted")

  assert_eq(@runtime_policies.admin_user_deletion_blocker_failure("self", None, None).status, 403)
  assert_eq(@runtime_policies.admin_user_deletion_blocker_failure("platform_admin", None, None).status, 403)
  assert_eq(@runtime_policies.admin_user_deletion_blocker_failure("pinned_space", None, None).status, 403)
  assert_true(t_contains(@runtime_policies.admin_user_deletion_blocker_failure("shared_owned_space", Some("s"), Some("Team")).message, "Team"))
  assert_true(t_contains(@runtime_policies.admin_user_deletion_blocker_failure("shared_owned_space", Some("s"), None).message, "s"))
  assert_true(t_contains(@runtime_policies.admin_user_deletion_blocker_failure("shared_owned_space", None, None).message, "Space"))
  assert_true(t_contains(@runtime_policies.admin_user_deletion_blocker_failure("paid_subscription", None, Some("Pro")).message, "Pro"))
  assert_true(t_contains(@runtime_policies.admin_user_deletion_blocker_failure("paid_subscription", None, None).message, "the owned Space"))
  assert_true(t_contains(@runtime_policies.admin_user_deletion_blocker_failure("pending_checkout", None, Some("Chk")).message, "Chk"))
  assert_true(t_contains(@runtime_policies.admin_user_deletion_blocker_failure("pending_checkout", None, None).message, "the owned Space"))
  assert_eq(@runtime_policies.admin_user_deletion_blocker_failure("active_execution", None, None).code, "admin_delete_active_execution")
  assert_eq(@runtime_policies.admin_user_deletion_blocker_failure("capacity", None, None).code, "account_deletion_capacity")
  assert_eq(@runtime_policies.admin_user_deletion_blocker_failure("already_deleted", None, None).code, "account_already_deleted")
  assert_eq(@runtime_policies.admin_user_deletion_blocker_failure("in_progress", None, None).code, "account_deletion_in_progress")
}

///|
test "postgres_background_admission covers budget, stripes, retry delay, and acquire" {
  let b0 = @runtime_policies.background_admission_budget(None, None)
  assert_eq(b0.stripes, 4)
  assert_eq(b0.stripeLimit, 2)
  assert_eq(b0.stripeMaintenanceLimit, 1)
  let b1 = @runtime_policies.background_admission_budget(Some("2"), Some("8"))
  assert_eq(b1.stripes, 2)
  assert_eq(b1.stripeLimit, 1)
  assert_eq(b1.stripeMaintenanceLimit, 1)
  let b2 = @runtime_policies.background_admission_budget(Some("   "), Some("0"))
  assert_eq(b2.stripes, 4)
  let b3 = @runtime_policies.background_admission_budget(Some("16"), Some("2"))
  assert_eq(b3.stripeMaintenanceLimit, 4)
  assert_eq(@runtime_policies.background_admission_budget(Some("1234567890"), Some("abc")).stripes, 4)

  assert_eq(@runtime_policies.admission_retry_delay_ms(100.0, 0, -1.0), 500.0)
  assert_eq(@runtime_policies.admission_retry_delay_ms(500.0, 10, 2.0), 60000.0)
  assert_eq(@runtime_policies.admission_retry_delay_ms(1000.0, 2, 0.5), 3000.0)

  let s = @runtime_policies.admission_stripe("channel-abc", 4)
  assert_true(s >= 0 && s < 4)

  let r1 = @runtime_policies.background_admission_acquire([], 2, 1, 30000.0, "m1", "maintenance", 0.0)
  assert_true(r1.granted)
  let r_renew = @runtime_policies.background_admission_acquire(r1.holders, 2, 1, 30000.0, "m1", "maintenance", 10.0)
  assert_true(r_renew.granted)
  assert_eq(r_renew.holders.length(), 1)
  let r2 = @runtime_policies.background_admission_acquire(r_renew.holders, 2, 1, 30000.0, "m2", "maintenance", 20.0)
  assert_false(r2.granted)
  assert_eq(r2.retryAfterMs, 2000.0)
  let r3 = @runtime_policies.background_admission_acquire(r2.holders, 2, 1, 30000.0, "i1", "interactive", 20.0)
  assert_true(r3.granted)
  let r4 = @runtime_policies.background_admission_acquire(r3.holders, 2, 1, 30000.0, "i2", "interactive", 30.0)
  assert_false(r4.granted)
  assert_eq(r4.retryAfterMs, 500.0)
  let r5 = @runtime_policies.background_admission_acquire(r3.holders, 2, 1, 30000.0, "i2", "interactive", 29900.0)
  assert_false(r5.granted)
  assert_eq(r5.retryAfterMs, 500.0)
  let r6 = @runtime_policies.background_admission_acquire(r3.holders, 2, 1, 30000.0, "i2", "interactive", 31000.0)
  assert_true(r6.granted)
  assert_eq(r6.holders.length(), 1)
}

///|
test "postgres_coordination_observability, channel_open_observability, and overview query" {
  let dur : @runtime_policies.MbtMessageCoordinationDurations = {
    routeMs: 1.4, prepareMs: -2.0, reserveMs: 3.6, encodeMs: 4.0,
    appendMs: 5.0, confirmMs: 6.0, totalMs: 20.0,
  }
  assert_true(
    @runtime_policies.build_message_coordination_point("ok", None, dur, None, None, None, false) is None,
  )
  let p_samp = @runtime_policies.build_message_coordination_point(
    "ok", Some("57014"), dur, Some("v1"), Some("5"), Some("500"), true,
  ).unwrap()
  assert_eq(p_samp.blobs[2], "57014")
  assert_eq(p_samp.blobs[4], "sampled")
  assert_eq(p_samp.doubles[7], 5.0)

  let slow_dur : @runtime_policies.MbtMessageCoordinationDurations = {
    routeMs: 1.0, prepareMs: 2.0, reserveMs: 3.0, encodeMs: 4.0,
    appendMs: 5.0, confirmMs: 6.0, totalMs: 1200.0,
  }
  let p_slow = @runtime_policies.build_message_coordination_point(
    "ok", Some("bad!code"), slow_dur, Some("   "), Some("99999"), Some("0"), false,
  ).unwrap()
  assert_eq(p_slow.blobs[2], "NONE")
  assert_eq(p_slow.blobs[3], "unknown")
  assert_eq(p_slow.blobs[4], "slow")

  let long_err = t_repeat("A", 65)
  let p_err = @runtime_policies.build_message_coordination_point(
    "error", Some(long_err), dur, Some("v1"), None, None, false,
  ).unwrap()
  assert_eq(p_err.blobs[2], "NONE")
  assert_eq(p_err.blobs[4], "error")

  let p_clean = @runtime_policies.build_channel_reservation_cleanup_point("ok", 10.0, 2.0, 30.0, 5.0, Some("v1"))
  assert_eq(p_clean.blobs[0], "channel_reservation_cleanup")
  let p_coord = @runtime_policies.build_agent_launch_coordinator_point("ok", 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, Some("v1"))
  assert_eq(p_coord.blobs[0], "agent_launch_maintain")

  let log_skip = @runtime_policies.build_slow_message_coordination_log("ok", None, dur)
  assert_false(log_skip.shouldLog)
  let log_slow = @runtime_policies.build_slow_message_coordination_log("ok", None, slow_dur)
  assert_true(log_slow.shouldLog)
  assert_false(log_slow.isWarn)
  let log_err = @runtime_policies.build_slow_message_coordination_log("error", Some("TIMEOUT_ERR"), dur)
  assert_true(log_err.shouldLog)
  assert_true(log_err.isWarn)
  assert_eq(log_err.prepareMs, 0.0)

  let m = @runtime_policies.create_channel_open_phase_metrics("initial")
  assert_eq(m.mode, "initial")
  let op1 = @runtime_policies.build_channel_open_observation_point("ok", Some("v1"), 100.0, 5.0, m)
  assert_eq(op1.blobs[0], "ok")
  assert_eq(op1.doubles[0], 100.0)
  let op2 = @runtime_policies.build_channel_open_observation_point("unexpected", None, -1.0, 0.0 / 0.0, {
    ..m,
    historyRowCount: 5.0,
    privateResultCount: -1.0,
  })
  assert_eq(op2.blobs[0], "server_error")
  assert_eq(op2.doubles[7], 5.0)
  assert_eq(op2.doubles[8], 0.0)

  let rolled = @runtime_policies.postgres_admin_overview_rolled_facts_sql("SELECT 1")
  let unrolled = @runtime_policies.postgres_admin_overview_unrolled_facts_sql("SELECT 1")
  assert_true(t_contains(@runtime_policies.build_postgres_admin_overview_query(rolled), "settled_through"))
  assert_true(t_contains(@runtime_policies.build_postgres_admin_overview_query(unrolled), "NULL::date"))
  assert_true(t_contains(@runtime_policies.postgres_admin_overview_state_query(), "admin_activity_rollup"))
}

///|
test "live_run_admission, channel_about_policy, and connector_credentials" {
  assert_true(@runtime_policies.is_live_run_status("starting"))
  assert_true(@runtime_policies.is_live_run_status("running"))
  assert_false(@runtime_policies.is_live_run_status("stopped"))
  let entries_ok : FixedArray[@runtime_policies.MbtLiveRunFieldEntry] = [
    { field: "agentId", snapshotPresent: true, proofPresent: true, equal: true, statusValue: "" },
    { field: "instanceId", snapshotPresent: true, proofPresent: false, equal: false, statusValue: "" },
    { field: "status", snapshotPresent: true, proofPresent: false, equal: false, statusValue: "running" },
  ]
  assert_eq(@runtime_policies.format_live_run_admission_mismatch("Err", entries_ok), None)
  let entries_bad : FixedArray[@runtime_policies.MbtLiveRunFieldEntry] = [
    { field: "agentId", snapshotPresent: true, proofPresent: true, equal: false, statusValue: "" },
    { field: "status", snapshotPresent: false, proofPresent: false, equal: false, statusValue: "" },
    { field: "status", snapshotPresent: true, proofPresent: false, equal: false, statusValue: "stopped" },
  ]
  assert_eq(
    @runtime_policies.format_live_run_admission_mismatch("Err", entries_bad),
    Some("Err (agentId, status=missing, status=stopped)"),
  )

  assert_false(@runtime_policies.is_recoverable_launch_failure("   "))
  assert_true(@runtime_policies.is_recoverable_launch_failure("does not match the live Authority run (status=stopped)"))
  assert_false(@runtime_policies.is_recoverable_launch_failure("does not match the live Authority run (agentId)"))
  assert_true(@runtime_policies.is_recoverable_launch_failure("does not match the live Authority run (myagentid)"))
  assert_true(@runtime_policies.is_recoverable_launch_failure("status 503"))
  assert_false(@runtime_policies.is_recoverable_launch_failure("mystatus 503"))
  assert_false(@runtime_policies.is_recoverable_launch_failure("status 500"))
  assert_true(@runtime_policies.is_recoverable_launch_failure("connection epoch mismatch"))
  assert_true(@runtime_policies.is_recoverable_launch_failure("lease is stale"))
  assert_false(@runtime_policies.is_recoverable_launch_failure("plain host error"))

  // channel_about_policy
  assert_false(@runtime_policies.is_substantive_channel_edit("a", "   ", false, 0))
  assert_false(@runtime_policies.is_substantive_channel_edit("a  b", "a\tb\u{00A0}", true, 2))
  assert_true(@runtime_policies.is_substantive_channel_edit("a", "b", true, 1))
  assert_true(@runtime_policies.is_substantive_channel_edit("short", "this is much longer than twenty characters!", true, 2))
  assert_true(@runtime_policies.is_substantive_channel_edit(t_repeat("🚀", 25), "a", true, 2))
  assert_true(@runtime_policies.is_substantive_channel_edit("pre 11111111111111111111 suf", "pre 22222222222222222222 suf", true, 2))
  assert_false(@runtime_policies.is_substantive_channel_edit("hello world", "hello world!", true, 2))

  let sel1 = @runtime_policies.select_lightweight_text_task_options(
    [
      { model: "opus", names: [], description: Some("Most capable flagship fast"), efforts: ["high", "low"], isDefault: true, allowed: true },
      { model: "bad!model", names: ["haiku"], description: None, efforts: [], isDefault: false, allowed: true },
      { model: "-leadingdash", names: ["mini"], description: None, efforts: [], isDefault: false, allowed: true },
      { model: "", names: ["nano"], description: None, efforts: [], isDefault: false, allowed: true },
      { model: "blocked-mini", names: [], description: None, efforts: [], isDefault: false, allowed: false },
      { model: "compact-1", names: [], description: Some("Compact quick model"), efforts: ["minimal"], isDefault: false, allowed: true },
      { model: "claude-haiku-4", names: ["haiku"], description: None, efforts: ["none", "bad!"], isDefault: false, allowed: true },
    ],
    [],
    None,
  )
  assert_eq(sel1.model, Some("claude-haiku-4"))
  assert_eq(sel1.effort, Some("none"))

  let sel2 = @runtime_policies.select_lightweight_text_task_options(
    [
      { model: "heavy", names: [], description: Some("Deepest frontier"), efforts: [], isDefault: true, allowed: true },
      { model: "pm-model", names: [], description: None, efforts: ["low"], isDefault: false, allowed: false },
    ],
    [],
    Some("pm-model"),
  )
  assert_eq(sel2.model, None)
  assert_eq(sel2.effort, Some("low"))

  let sel3 = @runtime_policies.select_lightweight_text_task_options(
    [{ model: "def", names: [], description: None, efforts: [], isDefault: true, allowed: true }],
    [
      { id: "other", category: Some("other"), options: ["low"] },
      { id: "tl", category: Some("thought_level"), options: ["high", "minimal"] },
    ],
    Some(""),
  )
  assert_eq(sel3.effort, Some("minimal"))

  // connector_credentials
  assert_eq(@runtime_policies.encode_connector_secret_base64url(Bytes::from_array([b'\xFB', b'\xFF', b'\xBF'])), "-_-_")
  assert_eq(@runtime_policies.encode_connector_secret_base64url(Bytes::from_array([b'\x41'])), "QQ")
  assert_eq(@runtime_policies.encode_connector_secret_base64url(Bytes::from_array([b'\x41', b'\x42'])), "QUI")
  let lone_hi = String::from_array([Int::unsafe_to_char(0xD800)])
  let url = @runtime_policies.build_connector_ingress_url("https://h.test///", "prov id", "é中🚀" + lone_hi + "x", "k_1-2.3!~*'()")
  assert_true(t_starts_with(url, "https://h.test/api/connectors/prov%20id/events/"))
  assert_true(t_ends_with(url, "/k_1-2.3!~*'()"))

  assert_false(@runtime_policies.connector_app_policy_db_config(None, Some("s"), false).ok)
  assert_false(@runtime_policies.connector_app_policy_db_config(Some("pg"), None, false).ok)
  let cfg_r = @runtime_policies.connector_app_policy_db_config(Some("pg"), Some(" s0 "), true)
  assert_true(cfg_r.ok && cfg_r.hasConnectTimeoutMs && cfg_r.connectTimeoutMs == 200)
  let cfg_n = @runtime_policies.connector_app_policy_db_config(Some("pg"), Some("s0"), false)
  assert_true(cfg_n.ok && !cfg_n.hasConnectTimeoutMs && cfg_n.statementTimeoutMs == 5000)
}

///|
test "page_git_inflate covers stored, fixed, dynamic, and error paths" {
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78']), 0).ok)
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x77', b'\x01']), 0).ok)
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\xBB']), 0).ok)

  let stored = Bytes::from_array([
    b'\x78', b'\x01', b'\x01', b'\x02', b'\x00', b'\xFD', b'\xFF', b'\x68',
    b'\x69', b'\x01', b'\x2E', b'\x00', b'\xD2',
  ])
  let r_stored = @runtime_policies.inflate_at(stored, 0)
  assert_true(r_stored.ok)
  assert_eq(r_stored.data.length(), 2)
  assert_eq(r_stored.end, 13)

  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x01', b'\x01', b'\x02']), 0).ok)
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x01', b'\x01', b'\x05', b'\x00', b'\xFA', b'\xFF', b'\x61']), 0).ok)
  assert_eq(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x01', b'\x07']), 0).error, "invalid deflate block")
  assert_eq(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x01']), 0).error, "truncated deflate stream")

  let fixed_rep = Bytes::from_array([
    b'\x78', b'\x9C', b'\x4B', b'\x4C', b'\x84', b'\x00', b'\x00', b'\x13',
    b'\x02', b'\x03', b'\xCB',
  ])
  let r_fixed = @runtime_policies.inflate_at(fixed_rep, 0)
  assert_true(r_fixed.ok)
  assert_eq(r_fixed.data.length(), 8)
  assert_eq(r_fixed.end, 11)

  // Real zlib BTYPE=2 dynamic Huffman stream (491 bytes uncompressed)
  let dyn_bytes = Bytes::from_array([
    b'\x78', b'\xDA', b'\xBD', b'\xD0', b'\x37', b'\x12', b'\xC2', b'\x40',
    b'\x0C', b'\x05', b'\xD0', b'\x2B', b'\x6D', b'\x0E', b'\xA5', b'\xB3',
    b'\xC9', b'\x39', b'\x76', b'\xC6', b'\x04', b'\x63', b'\x82', b'\x31',
    b'\xC1', b'\x98', b'\x3D', b'\x3D', b'\xA3', b'\x61', b'\x0B', b'\x0E',
    b'\xC0', b'\xA0', b'\x4A', b'\xF3', b'\xDF', b'\x2F', b'\x34', b'\x72',
    b'\x92', b'\xCF', b'\x18', b'\x63', b'\x4C', b'\x82', b'\xDC', b'\x0C',
    b'\x7B', b'\x05', b'\xF1', b'\x2B', b'\x1A', b'\xA4', b'\x2C', b'\x84',
    b'\x28', b'\xE7', b'\x51', b'\x29', b'\x62', b'\xDB', b'\xA9', b'\x65',
    b'\x63', b'\xA3', b'\x9A', b'\x47', b'\xDD', b'\x02', b'\xB9', b'\xA1',
    b'\xB6', b'\xC1', b'\x9D', b'\x1D', b'\xE9', b'\x9E', b'\x69', b'\xCF',
    b'\xFA', b'\x83', b'\xF5', b'\x41', b'\x56', b'\x7C', b'\xB0', b'\x17',
    b'\xC3', b'\x8B', b'\x1C', b'\x3D', b'\xD5', b'\x78', b'\xAD', b'\x27',
    b'\x10', b'\x1D', b'\xD0', b'\xD4', b'\x76', b'\xAE', b'\x78', b'\xF6',
    b'\x22', b'\xF3', b'\x2D', b'\x5D', b'\x9C', b'\xD8', b'\x12', b'\xE4',
    b'\xCE', b'\x9D', b'\x44', b'\xB8', b'\x99', b'\xF4', b'\xAC', b'\x17',
    b'\xCA', b'\xAF', b'\x74', b'\x00', b'\x92', b'\xA2', b'\x30', b'\xC7',
    b'\x51', b'\x49', b'\xE2', b'\x9A', b'\x36', b'\x36', b'\xAC', b'\xF9',
    b'\x75', b'\xE7', b'\x91', b'\xB7', b'\x6E', b'\xA2', b'\x6D', b'\x64',
    b'\x67', b'\xA7', b'\xBA', b'\x67', b'\xDD', b'\x83', b'\xE8', b'\x81',
    b'\xFA', b'\x2B', b'\x3C', b'\xB0', b'\x9D', b'\x3D', b'\x19', b'\x5E',
    b'\xE8', b'\xE8', b'\xC9', b'\xC6', b'\x20', b'\x6B', b'\x3E', b'\x39',
    b'\x88', b'\xE9', b'\x55', b'\xCE', b'\x5E', b'\x6A', b'\x6E', b'\x7D',
    b'\xAB', b'\x17', b'\x20', b'\x27', b'\xB4', b'\xBC', b'\x63', b'\x27',
    b'\x21', b'\x6E', b'\x46', b'\xBD', b'\x82', b'\xF9', b'\x10', b'\x55',
    b'\x3C', b'\xB0', b'\x9D', b'\x54', b'\x84', b'\xB9', b'\x8C', b'\x4A',
    b'\x15', b'\xD7', b'\xDA', b'\xF9', b'\xF1', b'\x8B', b'\x10', b'\x26',
    b'\x94', b'\x71', b'\x21', b'\x95', b'\xFE', b'\xEF', b'\xF6', b'\x06',
    b'\x48', b'\x05', b'\x9B', b'\x50',
  ])
  let r_dyn = @runtime_policies.inflate_at(dyn_bytes, 0)
  assert_true(r_dyn.ok)
  assert_eq(r_dyn.data.length(), 491)
  assert_eq(r_dyn.end, 220)

  // Truncated dynamic streams at multiple points + invalid Huffman code
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x9C', b'\x05']), 0).ok)
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x9C', b'\x05', b'\x00', b'\x00']), 0).ok)
  let bad_huff = Bytes::from_array([
    b'\x78', b'\x9C', b'\x05', b'\x00', b'\x00', b'\x00', b'\x00', b'\x00',
    b'\x00', b'\x00', b'\x00', b'\x00', b'\x00', b'\x00', b'\x00', b'\x00',
  ])
  assert_eq(@runtime_policies.inflate_at(bad_huff, 0).error, "invalid Huffman code")
  // Truncated mid-symbol on fixed stream
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x9C', b'\x4B']), 0).ok)
  assert_false(@runtime_policies.inflate_at(Bytes::from_array([b'\x78', b'\x9C', b'\x4B', b'\x4C', b'\x84']), 0).ok)
}

///|
test "page_okf covers actors, descriptions, links, paths, frontmatter, and index" {
  assert_true(@runtime_policies.okf_is_reserved_file("index.md"))
  assert_true(@runtime_policies.okf_is_reserved_file("a/b/log.md"))
  assert_false(@runtime_policies.okf_is_reserved_file("a/b/doc.md"))

  assert_eq(@runtime_policies.okf_format_actor("user", "u1", ""), "human:u1")
  assert_eq(@runtime_policies.okf_format_actor("agent", "a1", "claude"), "claude/xmatrix")
  assert_eq(@runtime_policies.okf_format_actor("agent", "a1", ""), "agent/xmatrix")
  assert_eq(@runtime_policies.okf_agent_name_slug_raw("Claude 4 / 笔记!"), "Claude-4-笔记-")
  assert_eq(@runtime_policies.okf_agent_name_slug_raw("𠀀ok"), "𠀀ok")

  assert_eq(@runtime_policies.okf_page_description("```\ncode\n```\n~~~\ntilde\n~~~\n# H\n| t |\n> q\n---\n<div>\n![img](x)\n- [x]   Hello   world"), Some("Hello world"))
  assert_eq(@runtime_policies.okf_page_description("12.   [ ] Item"), Some("Item"))
  assert_eq(@runtime_policies.okf_page_description("-no space"), Some("-no space"))
  assert_eq(@runtime_policies.okf_page_description("12x"), Some("12x"))
  assert_eq(@runtime_policies.okf_page_description("# Only heading\n> quote\n"), None)
  let long_with_space = t_repeat("word ", 50)
  assert_true(t_ends_with(@runtime_policies.okf_page_description(long_with_space).unwrap(), "…"))
  let long_no_space = t_repeat("a", 250)
  assert_eq(@runtime_policies.okf_page_description(long_no_space).unwrap().length(), 121)

  let keys : FixedArray[String] = ["p-1", "p-lower"]
  let vals : FixedArray[String] = ["dir/one.md", "two.md"]
  assert_eq(
    @runtime_policies.okf_link_pages("See [x](page:p-1#sec) and page:P-LOWER#节 and page:missing and xpage:p-1 and [page:p-1]", keys, vals),
    "See [x](/dir/one.md#sec) and [page:P-LOWER#节](/two.md#节) and page:missing and xpage:p-1 and [page:p-1]",
  )

  assert_eq(@runtime_policies.okf_resolve_bundle_path("a/b/c.md", "../d/./e.md"), Some("a/d/e.md"))
  assert_eq(@runtime_policies.okf_resolve_bundle_path("a.md", "../up.md"), None)
  assert_eq(@runtime_policies.okf_resolve_bundle_path("a.md", "/"), None)
  assert_eq(@runtime_policies.okf_resolve_bundle_path("a/b.md", "///x/y.md"), Some("x/y.md"))

  let pkeys : FixedArray[String] = ["dir/one.md", "dir/café.md", "dir/笔记.md", "dir/𠀀.md", "dir/a b.md"]
  let pvals : FixedArray[String] = ["p-1", "p-2", "p-3", "p-4", "p-5"]
  assert_eq(
    @runtime_policies.okf_unlink_pages(
      "[page:p-1#s](/dir/one.md) [a](one.md#k) [b](caf%C3%A9.md) [c](%E7%AC%94%E8%AE%B0.md) [d](%F0%A0%80%80.md) [sp](a%20b.md) [e](https://x/a.md) [f](%ZZ.md) [g](%C0%AF.md) [h](%E0%80%80.md) [i](%F0%80%80%80.md) [j](%FF.md) [k](%C2.md) [l](%C2%00.md) [m](%F4%90%80%80.md) [n](missing.md) [o](%2.md)",
      "dir/cur.md",
      pkeys,
      pvals,
    ),
    "page:p-1#s [a](page:p-1#k) [b](page:p-2) [c](page:p-3) [d](page:p-4) [sp](page:p-5) [e](https://x/a.md) [f](%ZZ.md) [g](%C0%AF.md) [h](%E0%80%80.md) [i](%F0%80%80%80.md) [j](%FF.md) [k](%C2.md) [l](%C2%00.md) [m](%F4%90%80%80.md) [n](missing.md) [o](%2.md)",
  )

  let doc = @runtime_policies.okf_concept_document({
    pageId: "p-1", title: "One\"\\\u{0008}\u{000C}\n\r\t\u{0001}\u{001F}", revision: 2, body: "Intro\n", actor: "human:u1",
    createdAt: "2026-01-01T00:00:00Z", resource: "https://x/p-1",
  }, keys, vals)
  assert_true(t_contains(doc, "description: \"Intro\""))
  assert_true(t_contains(doc, "\\u0001"))
  let doc2 = @runtime_policies.okf_concept_document({
    pageId: "p-1", title: "One", revision: 1, body: "# Only\n", actor: "human:u1",
    createdAt: "2026-01-01T00:00:00Z", resource: "https://x/p-1",
  }, keys, vals)
  assert_false(t_contains(doc2, "description:"))

  assert_eq(@runtime_policies.okf_split_frontmatter("\u{FEFF}---\ntitle: Hi\n---  \nBody").body, "Body")
  assert_eq(@runtime_policies.okf_split_frontmatter("---\r\ntitle: Hi\r\n---\r\nBody").body, "Body")
  assert_eq(@runtime_policies.okf_split_frontmatter("---\ntitle: Hi\n---").body, "")
  assert_eq(@runtime_policies.okf_split_frontmatter("No fm").frontmatter, None)
  assert_eq(@runtime_policies.okf_split_frontmatter("---\nunclosed").frontmatter, None)

  assert_eq(@runtime_policies.okf_frontmatter_title(None), None)
  assert_eq(@runtime_policies.okf_frontmatter_title(Some("type: x")), None)
  assert_eq(@runtime_policies.okf_frontmatter_title(Some("title: \"Hello\"\r\n")), Some("Hello"))
  assert_eq(@runtime_policies.okf_frontmatter_title(Some("title: \"bad")), None)
  assert_eq(@runtime_policies.okf_frontmatter_title(Some("title: 'It''s ok'")), Some("It's ok"))
  assert_eq(@runtime_policies.okf_frontmatter_title(Some("title: Plain title  # comment")), Some("Plain title"))
  assert_eq(@runtime_policies.okf_frontmatter_title(Some("title:    ")), None)

  let idx = @runtime_policies.okf_index_document(
    "Top\nTitle",
    [
      { name: "sub", title: "Sub [dir]\n", description: Some("Desc"), directory: true },
      { name: "a.md", title: "A", description: None, directory: false },
    ],
    true,
  )
  assert_true(t_contains(idx, "okf_version: \"0.2\""))
  assert_true(t_contains(idx, "* [Sub  dir  ](sub/) - Desc"))
  assert_eq(@runtime_policies.okf_index_document("Sub", [], false), "# Sub\n\n")
}

///|
test "select_projection covers parser errors, nesting, and evaluator paths" {
  assert_false(@runtime_policies.parse_select_projection_json("   ").ok)
  assert_false(@runtime_policies.parse_select_projection_json(t_repeat("a", 501)).ok)
  assert_false(@runtime_policies.parse_select_projection_json("123bad").ok)
  assert_false(@runtime_policies.parse_select_projection_json("__proto__").ok)
  assert_false(@runtime_policies.parse_select_projection_json("a,a").ok)
  assert_false(@runtime_policies.parse_select_projection_json("{a").ok)
  assert_false(@runtime_policies.parse_select_projection_json("[]x").ok)
  assert_false(@runtime_policies.parse_select_projection_json("a trailing").ok)
  assert_false(@runtime_policies.parse_select_projection_json("a.b.c.d.e.f.g.h.i.j.k.l.m").ok)
  assert_false(@runtime_policies.parse_select_projection_json("a{b{c{d{e{f{g{h{i{j{k{l{m{n}}}}}}}}}}}}}").ok)
  let many : Array[String] = []
  for i = 0; i < 33; i = i + 1 {
    many.push("f" + i.to_string())
  }
  assert_false(@runtime_policies.parse_select_projection_json(t_join(many, ",")).ok)

  let p_root = @runtime_policies.parse_select_projection_json("[]")
  assert_true(p_root.ok)
  assert_eq(@runtime_policies.apply_select_projection_json("[1,2]", p_root.projectionJson).valueJson, "[1,2]")
  assert_eq(@runtime_policies.apply_select_projection_json("null", p_root.projectionJson).valueJson, "null")
  assert_eq(@runtime_policies.apply_select_projection_json("42", p_root.projectionJson).valueJson, "[]")

  let p_arr_single = @runtime_policies.parse_select_projection_json("[].a")
  assert_true(p_arr_single.ok)
  let r_as = @runtime_policies.apply_select_projection_json("[{\"a\":1},{\"b\":2}]", p_arr_single.projectionJson)
  assert_false(r_as.isUndefined)
  assert_true(t_contains(r_as.valueJson, "\u{E000}xmatrix_select_undef\u{E001}"))

  let p_arr_obj = @runtime_policies.parse_select_projection_json("[]{id,x:sub.v}")
  assert_true(p_arr_obj.ok)
  let r_ao = @runtime_policies.apply_select_projection_json("[{\"id\":1,\"sub\":{\"v\":2}},3]", p_arr_obj.projectionJson)
  assert_true(t_contains(r_ao.valueJson, "\"x\":2"))

  let p_nested = @runtime_policies.parse_select_projection_json("items[].sub{k}")
  assert_true(p_nested.ok)
  assert_eq(
    @runtime_policies.apply_select_projection_json("{\"items\":[{\"sub\":{\"k\":1}},{\"sub\":[{\"k\":2}]}]}", p_nested.projectionJson).valueJson,
    "[{\"k\":1},[{\"k\":2}]]",
  )
  let p_step_arr = @runtime_policies.parse_select_projection_json("items[].id")
  assert_eq(@runtime_policies.apply_select_projection_json("{\"items\":123}", p_step_arr.projectionJson).valueJson, "[]")
  assert_eq(@runtime_policies.apply_select_projection_json("{\"items\":null}", p_step_arr.projectionJson).valueJson, "null")
  assert_true(@runtime_policies.apply_select_projection_json("{}", p_step_arr.projectionJson).isUndefined)
  assert_eq(@runtime_policies.apply_select_projection_json("[{\"items\":[{\"id\":1}]}]", p_step_arr.projectionJson).valueJson, "[[1]]")

  assert_true(@runtime_policies.apply_select_projection_json("{bad", p_root.projectionJson).isUndefined)
  assert_true(@runtime_policies.apply_select_projection_json("{}", "{bad").isUndefined)
  assert_true(@runtime_policies.apply_select_projection_json("42", @runtime_policies.parse_select_projection_json("{a}").projectionJson).isUndefined)
  assert_eq(@runtime_policies.apply_select_projection_json("[{\"a\":1}]", @runtime_policies.parse_select_projection_json("{a}").projectionJson).valueJson, "[{\"a\":1}]")
}

///|
test "approval_diff and openapi_catalog cover scrubbing, diffing, and formatting" {
  assert_true(@runtime_policies.is_forbidden_object_key("__proto__"))
  assert_false(@runtime_policies.is_forbidden_object_key("id"))
  assert_true(@runtime_policies.is_connector_secret_key("my_api_token"))
  assert_false(@runtime_policies.is_connector_secret_key("status"))

  assert_eq(@runtime_policies.find_forbidden_object_key_json("{\"a\":[{\"constructor\":1}]}", 0), Some("constructor"))
  assert_eq(@runtime_policies.find_forbidden_object_key_json("{}", 25), Some("__depth__"))
  assert_eq(@runtime_policies.find_forbidden_object_key_json("{bad", 0), None)
  assert_eq(@runtime_policies.find_forbidden_object_key_json("{\"a\":1}", 0), None)

  assert_true(@runtime_policies.has_secret_key_name_json("[{\"refreshToken\":\"x\"}]", 0))
  assert_false(@runtime_policies.has_secret_key_name_json("{\"ok\":1}", 0))
  assert_false(@runtime_policies.has_secret_key_name_json("{}", 25))
  assert_false(@runtime_policies.has_secret_key_name_json("{bad", 0))

  assert_eq(@runtime_policies.scrub_connector_secrets_json("{\"a\":1,\"password\":\"s\",\"arr\":[{\"cookie\":\"c\",\"ok\":2}]}", 0), "{\"a\":1,\"arr\":[{\"ok\":2}]}")
  assert_eq(@runtime_policies.scrub_connector_secrets_json("{}", 25), "\"[depth limit]\"")
  assert_eq(@runtime_policies.scrub_connector_secrets_json("{bad", 0), "null")

  assert_eq(@runtime_policies.describe_resource_diff_json("delete", false, "", false, ""), "- delete target resource")
  assert_true(t_contains(@runtime_policies.describe_resource_diff_json("DELETE", true, "{\"id\":\"1\",\"type\":\"t\",\"name\":\"n\",\"title\":\"ti\",\"key\":\"k\",\"slug\":\"sl\",\"status\":\"st\"}", true, "{}"), "- delete target:"))
  assert_eq(@runtime_policies.describe_resource_diff_json("DELETE", true, "\"item-1\"", false, ""), "- delete target: \"item-1\"")
  assert_eq(@runtime_policies.describe_resource_diff_json("POST", false, "", false, ""), "(no request body)")
  assert_eq(@runtime_policies.describe_resource_diff_json("POST", false, "", true, "{}"), "(empty body)")

  let diff1 = @runtime_policies.describe_resource_diff_json(
    "PATCH",
    true,
    "{\"data\":{\"attributes\":{\"b\":2,\"a\":1,\"arr\":[true,false,null]},\"relationships\":{\"r\":1}}}",
    true,
    "{\"data\":{\"attributes\":{\"a\":1,\"b\":3,\"c\":4,\"arr\":[true,false,null]},\"relationships\":{\"x\":2}}}",
  )
  assert_true(t_contains(diff1, "= attributes.a: 1 (unchanged)"))
  assert_true(t_contains(diff1, "~ attributes.b: 2 → 3"))
  assert_true(t_contains(diff1, "+ attributes.c: 4"))

  assert_eq(@runtime_policies.describe_resource_diff_json("PUT", false, "", true, "42"), "+ payload: 42")
  assert_eq(@runtime_policies.describe_resource_diff_json("PUT", true, "1", true, "2"), "~ payload: 1 → 2")
  assert_eq(@runtime_policies.describe_resource_diff_json("PUT", true, "1", true, "1"), "= payload: 1 (unchanged)")
  assert_true(t_contains(@runtime_policies.describe_resource_diff_json("POST", false, "", true, "{\"big\":\"" + t_repeat("x", 200) + "\"}"), "…"))
  let many_kv : Array[String] = []
  for i = 0; i < 26; i = i + 1 {
    many_kv.push("\"k" + i.to_string() + "\":" + i.to_string())
  }
  assert_true(t_contains(@runtime_policies.describe_resource_diff_json("POST", false, "", true, "{" + t_join(many_kv, ",") + "}"), "additional fields omitted"))

  let prev_json = @runtime_policies.build_approval_preview_json(
    Some("Ship"), "patch", "/v1/x", Some("acct"), Some("0123456789abcdef9999"), true, "{\"a\":1}", true, "{\"a\":2}",
  )
  assert_true(t_contains(prev_json, "\"request\":\"PATCH /v1/x\""))
  assert_true(t_contains(prev_json, "\"digest\":\"0123456789abcdef…\""))

  // openapi_catalog
  assert_true(@runtime_policies.is_openapi_secret_key("accessToken"))
  assert_false(@runtime_policies.is_openapi_secret_key("title"))
  assert_eq(@runtime_policies.validate_openapi_no_secrets_json("{}", "m", 25), Some("The request is too deeply nested"))
  assert_eq(@runtime_policies.validate_openapi_no_secrets_json("{\"prototype\":1}", "m", 0), Some("Invalid object field"))
  assert_eq(@runtime_policies.validate_openapi_no_secrets_json("[{\"demoAccountName\":\"a\"}]", "no creds", 0), Some("no creds"))
  assert_eq(@runtime_policies.validate_openapi_no_secrets_json("{\"ok\":1}", "m", 0), None)
  assert_eq(@runtime_policies.validate_openapi_no_secrets_json("{bad", "m", 0), None)

  assert_eq(
    @runtime_policies.strip_openapi_secrets_json("{\"type\":\"appStoreReviewDetails\",\"reviewNote\":\"x\",\"attributes\":{\"notes\":\"s\",\"contactEmail\":\"e\",\"keep\":1}}", true, 0),
    "{\"type\":\"appStoreReviewDetails\",\"attributes\":{\"keep\":1}}",
  )
  assert_eq(
    @runtime_policies.strip_openapi_secrets_json("[{\"type\":\"betaAppReviewDetails\",\"attributes\":123}]", true, 0),
    "[{\"type\":\"betaAppReviewDetails\",\"attributes\":{}}]",
  )
  assert_eq(@runtime_policies.strip_openapi_secrets_json("{}", false, 25), "\"[depth limit]\"")
  assert_eq(@runtime_policies.strip_openapi_secrets_json("{bad", false, 0), "null")

  assert_eq(@runtime_policies.format_openapi_output_text(false, "", "empty"), "```\nempty\n```")
  assert_eq(@runtime_policies.format_openapi_output_text(true, "{bad", "fb"), "```\nfb\n```")
  assert_true(t_contains(@runtime_policies.format_openapi_output_text(true, "{\"a\":[],\"b\":{},\"c\":[1,2]}", "null"), "  \"c\": ["))
  assert_true(t_contains(@runtime_policies.format_openapi_output_text(true, "{\"x\":\"```code```\"}", "null"), "~~~"))
  assert_true(t_contains(@runtime_policies.format_openapi_output_text(true, "{\"x\":\"``` ~~~\"}", "null"), "````"))
  assert_true(t_contains(@runtime_policies.format_openapi_output_text(true, "{\"x\":\"" + t_repeat("a", 12500) + "\"}", "null"), "output truncated"))
  assert_eq(@runtime_policies.split_openapi_schema_selector(None).length(), 0)
  assert_eq(@runtime_policies.split_openapi_schema_selector(Some("a..b.c")).length(), 3)
  assert_true(t_contains(@runtime_policies.format_openapi_operation_list("Ops", ["a", "b", "c"], "narrow", 2), "showing 2; narrow"))
  assert_false(t_contains(@runtime_policies.format_openapi_operation_list("Ops", ["a"], "narrow", 2), "showing"))
}

///|
test "agent_instance_live_presentation, hibernation, and channel_live_delivery" {
  // live presentation & ISO timestamp variations
  assert_eq(@runtime_policies.earliest_iso_timestamp(["", "short", "2026/07/30", "2026-13-01", "2026-07-30X08:00Z", "2026-07-30T08", "2026-07-30T25:00Z", "2026-07-30T08:00:9", "2026-07-30T08:00:65Z", "2026-07-30T08:00:00.Z", "2026-07-30T08:00:00Zx", "2026-07-30T08:00:00+02", "2026-07-30T08:00:00+25:00", "2026-07-30T08:00:00?", "2026-07-30T09:00:00.5+02:00", "2026-07-30 08:00:00.54-01:00", "2024-02-29", "2023-04-30T00:00Z"], "now"), "2023-04-30T00:00Z")
  assert_eq(@runtime_policies.earliest_iso_timestamp(["bad"], "now"), "bad")
  assert_eq(@runtime_policies.earliest_iso_timestamp([], "now"), "now")

  let ov_bad = @runtime_policies.compute_live_overlay_fields({
    sessionChannelInstanceId: None, existingChannelInstanceId: None,
    existingAgentName: None, sessionAgentName: None, existingLabel: None,
    existingConnectedAt: None, sessionConnectedAt: "", sessionLastSeenAt: "",
    nowIso: "2026-07-30T08:00:00Z", inputStatus: None, runInstanceStatus: None,
    inputOfflineReason: None,
  })
  assert_false(ov_bad.ok)
  let ov_ok = @runtime_policies.compute_live_overlay_fields({
    sessionChannelInstanceId: Some("2"), existingChannelInstanceId: None,
    existingAgentName: None, sessionAgentName: Some("Codex"), existingLabel: None,
    existingConnectedAt: Some("2026-07-30T07:00:00Z"), sessionConnectedAt: "2026-07-30T08:00:00Z",
    sessionLastSeenAt: "", nowIso: "2026-07-30T09:00:00Z", inputStatus: Some("offline"),
    runInstanceStatus: Some("online"), inputOfflineReason: Some("closed"),
  })
  assert_true(ov_ok.ok)
  assert_eq(ov_ok.label, "Codex:2")
  assert_eq(ov_ok.connectedAt, "2026-07-30T07:00:00Z")
  assert_eq(ov_ok.lastSeenAt, "2026-07-30T09:00:00Z")
  assert_eq(ov_ok.offlineReason, Some("closed"))

  let ov_defaults = @runtime_policies.compute_live_overlay_fields({
    sessionChannelInstanceId: None, existingChannelInstanceId: Some("1"),
    existingAgentName: None, sessionAgentName: None, existingLabel: None,
    existingConnectedAt: None, sessionConnectedAt: "2026-07-30T08:00:00Z",
    sessionLastSeenAt: "2026-07-30T08:01:00Z", nowIso: "2026-07-30T09:00:00Z",
    inputStatus: None, runInstanceStatus: None, inputOfflineReason: Some("ignored"),
  })
  assert_eq(ov_defaults.agentName, "Agent")
  assert_eq(ov_defaults.label, "agent:1")
  assert_eq(ov_defaults.status, "online")
  assert_eq(ov_defaults.offlineReason, None)

  let ser1 = @runtime_policies.compute_serialize_agent_fields({
    agentName: "", sessionChannelInstanceId: None, inputStatus: Some("offline"),
    runInstanceStatus: "online", inputOfflineReason: Some("lost"),
  })
  assert_eq(ser1.channelInstanceId, "1")
  assert_eq(ser1.label, "agent:1")
  assert_eq(ser1.offlineReason, Some("lost"))
  let ser2 = @runtime_policies.compute_serialize_agent_fields({
    agentName: "Bot", sessionChannelInstanceId: Some("3"), inputStatus: None,
    runInstanceStatus: "busy", inputOfflineReason: Some("lost"),
  })
  assert_eq(ser2.label, "Bot:3")
  assert_eq(ser2.offlineReason, None)

  // hibernation watermark
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{bad") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("123") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"extra\":1}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"bad\"}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"contentRevision\":-1}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"snapshotFromSequence\":\"x\"}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"editedVersions\":{\"m\":0}}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"editedVersions\":{\"\":1}}") is None)
  let wm = @runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"contentRevision\":2,\"snapshotFromSequence\":5,\"editedVersions\":{\"m1\":2}}")
  assert_true(wm is Some(_))

  // hibernation attachment (2026-07-30T08:00:00.000Z = 1785398400000.0 ms)
  let now_ms = 1785398400000.0
  let valid_att =
    "{\"version\":1,\"domain\":\"agent_instance\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\",\"session\":{" +
    "\"principal\":{\"ownerUserId\":\"u1\",\"agentId\":\"a1\",\"agentName\":\"Codex\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"executionKey\":\"e1\",\"channelId\":\"c1\",\"machineId\":\"m1\",\"hostId\":\"h1\",\"runKind\":\"channel-instance\",\"channelWriteAllowed\":true}," +
    "\"run\":{\"runId\":\"r1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"c1\",\"machineId\":\"m1\",\"hostId\":\"h1\",\"kind\":\"channel-instance\",\"channelDeliveryEnabled\":true,\"channelInstanceId\":\"1\",\"cwd\":\"/repo\",\"repository\":\"o/r\",\"connectionVersion\":2,\"presenceSequence\":3,\"initialJoinSince\":\"2026-07-30T07:59:00.000Z\",\"initialJoinWatermark\":{\"snapshotAt\":\"2026-07-30T07:59:00.000Z\"},\"status\":\"running\",\"instanceStatus\":\"online\"}," +
    "\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\",\"clientVersion\":\"1.0.0\",\"clientPlatform\":\"darwin\",\"clientReleaseChannel\":\"stable\",\"clientProtocolVersion\":2,\"clientCapabilities\":[\"chat\"],\"presentation\":{\"model\":\"gpt-5\"}}}"
  let parsed_att = @runtime_policies.parse_agent_instance_hibernation_attachment_json(
    valid_att, now_ms, Some("darwin"), true, Some("stable"), true, true, true, Some("{\"model\":\"gpt-5\"}"),
  )
  assert_true(parsed_att is Some(_))
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json(valid_att, now_ms, None, true, Some("stable"), true, true, false, None) is None)
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json(valid_att, now_ms, Some("darwin"), true, None, true, true, false, None) is None)
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json(valid_att, now_ms, Some("darwin"), true, Some("stable"), true, false, false, None) is None)
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json(valid_att, now_ms, Some("darwin"), true, Some("stable"), true, true, true, None) is None)
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json(valid_att, now_ms + 900000000.0, Some("darwin"), true, Some("stable"), true, true, true, Some("{}")) is None)
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json("{bad", now_ms, None, false, None, false, true, false, None) is None)
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json("{\"version\":2,\"domain\":\"agent_instance\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\",\"session\":{}}", now_ms, None, false, None, false, true, false, None) is None)
  let big_att = "{\"version\":1,\"domain\":\"agent_instance\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\",\"session\":{\"p\":\"" + t_repeat("中", 9000) + "\"}}"
  assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json(big_att, now_ms, None, false, None, false, true, false, None) is None)

  // channel_live_delivery
  let agent_in =
    "{\"channelId\":\"c1\",\"messageId\":\"m1\",\"sequence\":\"4\",\"body\":\"hi\",\"previousBody\":\"old\",\"sentAt\":\"2026-07-30T08:00:00Z\",\"from\":{\"kind\":\"user\"}," +
    "\"position\":\"V\",\"parentMessageId\":\"p1\",\"afterMessageId\":\"a1\",\"replyToMessageId\":\"r1\",\"metadata\":{\"x\":1},\"editedBy\":{\"k\":1},\"movedBy\":{\"k\":1},\"attachments\":[{\"id\":\"a\"}]," +
    "\"replyTo\":{\"id\":\"r1\"},\"appMentions\":[],\"wakeSubscriberInstanceIds\":[\"i1\",\"i1\",\" \"],\"attentionTargetInstanceIds\":[\"i2\"]," +
    "\"wakeAllLiveAgents\":true,\"wakeOnlyTargetedSubscribers\":true,\"reportLiveDeliveryInventory\":true," +
    "\"openQuestionsByInstance\":{\"i1\":[{\"requestRef\":\"rq1\",\"text\":\"  hello\\nworld  \"},{\"requestRef\":\"\"}],\" \":[]}}"
  let parsed_agent = @runtime_policies.parse_agent_channel_live_delivery_json(agent_in, "{}", true, "{\"bodyHash\":\"abc\"}")
  assert_true(parsed_agent is Some(_))
  assert_true(t_contains(parsed_agent.unwrap(), "\"previousBody\":\"old\""))
  assert_true(t_contains(parsed_agent.unwrap(), "\"hello world\""))
  let parsed_tomb = @runtime_policies.parse_agent_channel_live_delivery_json(agent_in, "{\"recalledAt\":\"2026-07-30T08:00:00Z\"}", false, "{}")
  assert_false(t_contains(parsed_tomb.unwrap(), "previousBody"))
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{bad", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m1\",\"sequence\":0,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{}}", "{}", false, "{}") is None)

  let human_in =
    "{\"channelId\":\"c1\",\"messageId\":\"m1\",\"sequence\":2,\"body\":\"hi\",\"sentAt\":\"2026-07-30T08:00:00Z\",\"from\":{\"kind\":\"user\"}," +
    "\"recipientUserIds\":[\"u1\",\" \"],\"clientMessageId\":\"cm1\",\"contentAuthority\":{\"protocolVersion\":1,\"contentRevision\":3}," +
    "\"recipientNotifications\":[{\"userId\":\"u1\",\"notification\":{\"reason\":\"mention\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":2,\"updatedAt\":\"2026-07-30T08:00:00Z\",\"lastAttentionAt\":\"2026-07-30T08:00:00Z\",\"lastMessageId\":\"m1\",\"lastMessageSequence\":2,\"primaryTriggerKind\":\"mention\",\"triggerKinds\":[\"mention\",\"reply\",\"mention\"]}}}," +
    "{\"userId\":\"other\",\"notification\":{\"reason\":\"mention\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":1,\"updatedAt\":\"t\"}}}," +
    "{\"userId\":\"u1\",\"notification\":{\"reason\":\"bad\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":1,\"updatedAt\":\"t\"}}}," +
    "{\"userId\":\"u1\",\"notification\":{\"reason\":\"reply\",\"attention\":{\"channelId\":\"c2\",\"unreadAttentionCount\":1,\"updatedAt\":\"t\"}}}]}"
  let parsed_human = @runtime_policies.parse_human_channel_live_delivery_json(human_in, "{}", false, "{}")
  assert_true(parsed_human is Some(_))
  assert_true(t_contains(parsed_human.unwrap(), "\"contentRevision\":3"))
  assert_true(t_contains(parsed_human.unwrap(), "\"clientMessageId\":\"cm1\""))
  assert_true(@runtime_policies.parse_human_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m1\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{},\"recipientUserIds\":[]}", "{}", false, "{}") is None)
}

///|
test "deep branch coverage for select_projection, approval_diff, openapi_catalog, hibernation, delivery, and shared" {
  // select_projection extra branches
  let p_dot_brace = @runtime_policies.parse_select_projection_json("items.{id,name}")
  assert_true(p_dot_brace.ok)
  assert_eq(@runtime_policies.apply_select_projection_json("{\"items\":[null,{\"id\":1}]}", p_dot_brace.projectionJson).valueJson, "[null,{\"id\":1}]")
  assert_eq(@runtime_policies.apply_select_projection_json("null", @runtime_policies.parse_select_projection_json("{a}").projectionJson).valueJson, "null")
  assert_false(@runtime_policies.parse_select_projection_json("a:123").ok)
  assert_false(@runtime_policies.parse_select_projection_json("a.{123}").ok)
  assert_false(@runtime_policies.parse_select_projection_json("a.123").ok)
  assert_true(@runtime_policies.apply_select_projection_json("{}", "{\"fields\":\"bad\"}").isUndefined)
  assert_true(@runtime_policies.apply_select_projection_json("{}", "{\"fields\":[1]}").isUndefined)
  assert_true(@runtime_policies.apply_select_projection_json("{}", "{\"fields\":[{\"alias\":\"a\",\"steps\":[1]}]}").isUndefined)
  assert_true(@runtime_policies.apply_select_projection_json("{}", "{\"fields\":[{\"alias\":\"a\",\"steps\":[{\"key\":1}]}]}").isUndefined)
  assert_true(@runtime_policies.apply_select_projection_json("{}", "{\"fields\":[{\"alias\":\"a\",\"steps\":[{\"key\":\"a\"}],\"children\":[1]}]}").isUndefined)

  // approval_diff & openapi_catalog deep recursion + canonical sort_strings_lex + edge cases
  let deep26 = t_repeat("[", 26) + "1" + t_repeat("]", 26)
  assert_eq(@runtime_policies.find_forbidden_object_key_json(deep26, 0), Some("__depth__"))
  assert_eq(@runtime_policies.find_forbidden_object_key_json("", 0), None)
  assert_false(@runtime_policies.has_secret_key_name_json(deep26, 0))
  assert_false(@runtime_policies.has_secret_key_name_json("[1,2]", 0))
  assert_true(t_contains(@runtime_policies.scrub_connector_secrets_json(deep26, 0), "[depth limit]"))
  assert_eq(@runtime_policies.validate_openapi_no_secrets_json(deep26, "m", 0), Some("The request is too deeply nested"))
  assert_eq(@runtime_policies.validate_openapi_no_secrets_json("{\"nested\":{\"apiKey\":\"x\"}}", "no", 0), Some("no"))
  assert_true(t_contains(@runtime_policies.strip_openapi_secrets_json(deep26, false, 0), "[depth limit]"))

  // canonical_json_stringify key sorting & compare_strings_lex (all branches)
  let diff_sort = @runtime_policies.describe_resource_diff_json(
    "PATCH",
    true,
    "{\"items\":[{\"z\":1,\"a\":2,\"ab\":3,\"aa\":4,\"a1\":5}]}",
    true,
    "{\"items\":[{\"a\":2,\"a1\":5,\"aa\":4,\"ab\":3,\"z\":1}]}",
  )
  assert_true(t_contains(diff_sort, "(unchanged)"))
  // normalize_diff_pair when before has attributes but not relationships
  let diff_norm = @runtime_policies.describe_resource_diff_json(
    "PATCH",
    true,
    "{\"attributes\":{\"a\":1}}",
    true,
    "{\"relationships\":{\"r\":2}}",
  )
  assert_true(t_contains(diff_norm, "relationships.r"))
  // buildApprovalPreview without optional fields + invalid beforeJson
  let prev_min = @runtime_policies.build_approval_preview_json(None, "POST", "/x", None, None, true, "{bad", true, "{\"a\":1}")
  assert_true(t_contains(prev_min, "\"request\":\"POST /x\""))

  // hibernation exhaustive validation branches + V8 two-byte & array size bounds
  let now_ms = 1785398400000.0
  let p_base = "\"ownerUserId\":\"u1\",\"agentId\":\"a1\",\"agentName\":\"Codex\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"executionKey\":\"e1\",\"channelId\":\"c1\",\"machineId\":\"m1\""
  let r_base = "\"runId\":\"r1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"c1\",\"machineId\":\"m1\",\"status\":\"running\",\"instanceStatus\":\"online\""
  let wrap = fn(sess : String) {
    "{\"version\":1,\"domain\":\"agent_instance\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\",\"session\":" + sess + "}"
  }
  let mk = fn(p_extra : String, r_extra : String, s_extra : String) {
    wrap("{\"principal\":{" + p_base + p_extra + "},\"run\":{" + r_base + r_extra + "},\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"" + s_extra + "}")
  }
  fn check_bad(j : String) -> Unit raise {
    assert_true(@runtime_policies.parse_agent_instance_hibernation_attachment_json(j, now_ms, None, false, None, false, true, false, None) is None)
  }
  // Root errors
  check_bad("123")
  check_bad("{\"version\":1,\"domain\":\"agent_instance\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\"}")
  check_bad("{\"version\":1,\"domain\":\"other\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\",\"session\":{}}")
  check_bad(wrap("123"))
  // Two-byte string > 16384 V8 bytes (6000 CJK chars => 18000 UTF-8 / 12000+ V8; 3000 Latin-ext 2-byte => 6000 UTF-8, 4100 >16KiB? Actually 5500 chars of \u{0100} is 11000 UTF-8 bytes and 11000 V8; 8200 chars of \u{0100} = 16400 UTF-8 -> use 4100 chars of \u{0100} in 2 fields!)
  let s4100 = t_repeat("\u{0100}", 4100)
  check_bad("{\"version\":1,\"domain\":\"agent_instance\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\",\"session\":{\"a\":\"" + s4100 + "\",\"b\":\"" + s4100 + "\"}}")
  // Array V8 byte overflow
  let arr_items : Array[String] = []
  for i = 0; i < 600; i = i + 1 {
    arr_items.push("\"01234567890123456789012345\"")
  }
  check_bad("{\"version\":1,\"domain\":\"agent_instance\",\"expiresAt\":\"2026-07-30T08:10:00.000Z\",\"session\":[" + t_join(arr_items, ",") + "]}")
  // Session errors
  check_bad(wrap("{\"principal\":{},\"run\":{},\"connectedAt\":\"bad\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"}"))
  check_bad(wrap("{\"principal\":{},\"run\":{},\"connectedAt\":\"2026-07-30T08:00:00.000Z\",\"lastSeenAt\":\"bad\"}"))
  check_bad(mk("", "", ",\"extra\":1"))
  check_bad(mk("", "", ",\"clientVersion\":\"\""))
  check_bad(mk("", "", ",\"clientProtocolVersion\":0"))
  check_bad(mk("", "", ",\"clientProtocolVersion\":\"1\""))
  check_bad(mk("", "", ",\"clientCapabilities\":\"bad\""))
  check_bad(mk("", "", ",\"clientCapabilities\":[\"\"]"))
  let caps101 : Array[String] = []
  for i = 0; i < 101; i = i + 1 {
    caps101.push("\"c\"")
  }
  check_bad(mk("", "", ",\"clientCapabilities\":[" + t_join(caps101, ",") + "]"))
  // Principal / run errors
  check_bad(wrap("{\"principal\":1,\"run\":{},\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"}"))
  check_bad(wrap("{\"principal\":{" + p_base + "},\"run\":1,\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"}"))
  check_bad(wrap("{\"principal\":{" + p_base + "},\"run\":{\"runId\":\"r1\"},\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"}"))
  check_bad(mk(",\"hostId\":123", "", ""))
  check_bad(mk("", ",\"hostId\":123", ""))
  check_bad(mk("", ",\"channelDeliveryEnabled\":false", ""))
  check_bad(mk("", ",\"channelInstanceId\":\"\"", ""))
  check_bad(mk("", ",\"cwd\":\"\"", ""))
  check_bad(mk("", ",\"repository\":\"\"", ""))
  check_bad(mk("", ",\"connectionVersion\":0", ""))
  check_bad(mk("", ",\"connectionVersion\":\"1\"", ""))
  check_bad(mk("", ",\"presenceSequence\":0", ""))
  check_bad(mk("", ",\"presenceSequence\":\"1\"", ""))
  check_bad(mk("", ",\"initialJoinSince\":\"bad\"", ""))
  check_bad(mk("", ",\"initialJoinWatermark\":{\"snapshotAt\":\"bad\"}", ""))
  check_bad(mk("", ",\"kind\":\"about\"", ""))
  check_bad(mk(",\"runKind\":\"about\"", "", ""))
  check_bad(mk(",\"channelWriteAllowed\":false", "", ""))
  check_bad(wrap("{\"principal\":{" + p_base + "},\"run\":{\"runId\":\"r1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"c1\",\"machineId\":\"m1\",\"status\":\"stopped\",\"instanceStatus\":\"online\"},\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"}"))
  check_bad(wrap("{\"principal\":{" + p_base + "},\"run\":{\"runId\":\"r1\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"c1\",\"machineId\":\"m1\",\"status\":\"running\",\"instanceStatus\":123},\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"}"))
  check_bad(wrap("{\"principal\":{" + p_base + "},\"run\":{\"runId\":\"r2\",\"agentId\":\"a1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"c1\",\"machineId\":\"m1\",\"status\":\"running\",\"instanceStatus\":\"online\"},\"connectedAt\":\"2026-07-30T07:59:00.000Z\",\"lastSeenAt\":\"2026-07-30T08:00:00.000Z\"}"))
  // Watermark extra branches (>256 editedVersions, non-object editedVersions, bad contentRevision type, bad snapshotFromSequence negative)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"contentRevision\":\"x\"}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"snapshotFromSequence\":-1}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"editedVersions\":123}") is None)
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"editedVersions\":{\"a\":\"x\"}}") is None)
  let ev257 : Array[String] = []
  for i = 0; i < 257; i = i + 1 {
    ev257.push("\"m" + i.to_string() + "\":1")
  }
  assert_true(@runtime_policies.sanitize_run_launch_context_watermark_json("{\"snapshotAt\":\"2026-07-30T08:00:00Z\",\"editedVersions\":{" + t_join(ev257, ",") + "}}") is None)

  // channel_live_delivery extra branches + utf8_byte_length 2/4/lone-surrogate
  let lone_hi = String::from_array([Int::unsafe_to_char(0xD800)])
  let utf8_msg = "{\"channelId\":\"c1\",\"messageId\":\"é🚀" + lone_hi + "x\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{}}"
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json(utf8_msg, "{}", false, "{bad") is Some(_))
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json(utf8_msg, "{bad", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"\",\"messageId\":\"m\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{}}", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{}}", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":1,\"body\":123,\"sentAt\":\"t\",\"from\":{}}", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"\",\"from\":{}}", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":\"\",\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{}}", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":\"abc\",\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{}}", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":true,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{}}", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":123}", "{}", false, "{}") is None)

  // Caps: >64 wakeSubscriberInstanceIds, >32 openQuestionsByInstance, >5 open questions per instance
  let ids66 : Array[String] = []
  for i = 0; i < 66; i = i + 1 {
    ids66.push("\"w" + i.to_string() + "\"")
  }
  let oq34 : Array[String] = []
  for i = 0; i < 34; i = i + 1 {
    oq34.push("\"inst" + i.to_string() + "\":[{\"requestRef\":\"r1\"},{\"requestRef\":\"r2\"},{\"requestRef\":\"r3\"},{\"requestRef\":\"r4\"},{\"requestRef\":\"r5\"},{\"requestRef\":\"r6\"}]")
  }
  let capped_agent = "{\"channelId\":\"c1\",\"messageId\":\"m1\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{},\"wakeSubscriberInstanceIds\":[" + t_join(ids66, ",") + "],\"openQuestionsByInstance\":{" + t_join(oq34, ",") + "}}"
  assert_true(@runtime_policies.parse_agent_channel_live_delivery_json(capped_agent, "{}", false, "{}") is Some(_))

  // Human delivery error branches & caps (>1000 recipients/notifs, bad attention/triggerKinds)
  assert_true(@runtime_policies.parse_human_channel_live_delivery_json("{bad", "{}", false, "{}") is None)
  assert_true(@runtime_policies.parse_human_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{},\"recipientUserIds\":[\"u1\"]}", "{bad", false, "{}") is None)
  assert_true(@runtime_policies.parse_human_channel_live_delivery_json("{\"channelId\":\"c1\",\"messageId\":\"m\",\"sequence\":0,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{},\"recipientUserIds\":[\"u1\"]}", "{}", false, "{bad") is None)
  let rec1002 : Array[String] = []
  let not1002 : Array[String] = []
  for i = 0; i < 1002; i = i + 1 {
    let uid = "u" + i.to_string()
    rec1002.push("\"" + uid + "\"")
    not1002.push("{\"userId\":\"" + uid + "\",\"notification\":{\"reason\":\"broadcast\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":1,\"updatedAt\":\"t\"}}}")
  }
  let capped_human = "{\"channelId\":\"c1\",\"messageId\":\"m1\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{},\"recipientUserIds\":[" + t_join(rec1002, ",") + "],\"recipientNotifications\":[" + t_join(not1002, ",") + "]}"
  assert_true(@runtime_policies.parse_human_channel_live_delivery_json(capped_human, "{}", false, "{bad") is Some(_))

  let bad_notifs_human =
    "{\"channelId\":\"c1\",\"messageId\":\"m1\",\"sequence\":1,\"body\":\"hi\",\"sentAt\":\"t\",\"from\":{},\"recipientUserIds\":[\"u1\"]," +
    "\"recipientNotifications\":[123,{\"userId\":\"u1\",\"notification\":123},{\"userId\":\"u1\",\"notification\":{\"reason\":123}}," +
    "{\"userId\":\"u1\",\"notification\":{\"reason\":\"mention\",\"attention\":123}}," +
    "{\"userId\":\"u1\",\"notification\":{\"reason\":\"mention\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":0,\"updatedAt\":\"t\"}}}," +
    "{\"userId\":\"u1\",\"notification\":{\"reason\":\"mention\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":1,\"updatedAt\":\"\"}}}," +
    "{\"userId\":\"u1\",\"notification\":{\"reason\":\"mention\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":1,\"updatedAt\":\"t\",\"triggerKinds\":[\"bad\"]}}}," +
    "{\"userId\":\"u1\",\"notification\":{\"reason\":\"mention\",\"attention\":{\"channelId\":\"c1\",\"unreadAttentionCount\":1,\"updatedAt\":\"t\",\"triggerKinds\":[123]}}}]}"
  assert_true(@runtime_policies.parse_human_channel_live_delivery_json(bad_notifs_human, "{}", false, "{}") is Some(_))
}
