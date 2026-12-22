///|
test "common helpers: whitespace, ascii, slicing, utf8, numbers, iso, postgres_json_text, json" {
  assert_true(is_js_ws(0x20))
  assert_true(is_js_ws(0x09))
  assert_true(is_js_ws(0x0A))
  assert_true(is_js_ws(0x0D))
  assert_true(is_js_ws(0x0B))
  assert_true(is_js_ws(0x0C))
  assert_true(is_js_ws(0xA0))
  assert_true(is_js_ws(0x1680))
  assert_true(is_js_ws(0x2000))
  assert_true(is_js_ws(0x200A))
  assert_true(is_js_ws(0x2028))
  assert_true(is_js_ws(0x2029))
  assert_true(is_js_ws(0x202F))
  assert_true(is_js_ws(0x205F))
  assert_true(is_js_ws(0x3000))
  assert_true(is_js_ws(0xFEFF))
  assert_false(is_js_ws(0x41))

  assert_eq(slice_str("hello", -1, 100), "hello")
  assert_eq(slice_str("hello", 10, 2), "")
  assert_eq(slice_str("hello", 3, 1), "")
  assert_eq(slice_str("hello", 1, 4), "ell")
  assert_eq(trim_js(" \t\nhello\u{00A0} "), "hello")
  assert_eq(trim_js("   "), "")
  assert_eq(ascii_to_upper("aZ0_"), "AZ0_")
  assert_eq(ascii_to_lower("Az9_"), "az9_")
  assert_true(str_starts_with("abcdef", "abc"))
  assert_false(str_starts_with("ab", "abc"))
  assert_false(str_starts_with("axc", "abc"))
  assert_true(str_ends_with("abcdef", "def"))
  assert_false(str_ends_with("ef", "def"))
  assert_false(str_ends_with("abxdef", "aef"))

  // utf8_byte_length: 1-byte, 2-byte, 3-byte, 4-byte surrogate pair, lone high/low
  assert_eq(utf8_byte_length("abc"), 3)
  assert_eq(utf8_byte_length("\u{00E9}"), 2)
  assert_eq(utf8_byte_length("\u{4E2D}"), 3)
  assert_eq(utf8_byte_length("🚀"), 4)
  let lone_high = String::from_array([Int::unsafe_to_char(0xD83D)])
  let lone_high_x = String::from_array([
    Int::unsafe_to_char(0xD83D),
    'x',
  ])
  let lone_low = String::from_array([Int::unsafe_to_char(0xDC00)])
  assert_eq(utf8_byte_length(lone_high), 3)
  assert_eq(utf8_byte_length(lone_high_x), 4)
  assert_eq(utf8_byte_length(lone_low), 3)

  assert_true(is_finite_double(42.5))
  assert_false(is_finite_double(0.0 / 0.0))
  assert_false(is_finite_double(1.0 / 0.0))
  assert_false(is_finite_double(-1.0 / 0.0))
  assert_true(is_safe_int_double(9007199254740991.0))
  assert_false(is_safe_int_double(1.5))
  assert_false(is_safe_int_double(0.0 / 0.0))

  assert_eq(pad_left_zeros("1234", 2), "1234")
  assert_eq(pad_left_zeros("7", 4), "0007")

  // format_iso_utc_millis across epoch, leap day, modern, negative (pre-1970)
  assert_eq(format_iso_utc_millis(0.0), "1970-01-01T00:00:00.000Z")
  assert_eq(format_iso_utc_millis(951868799999.0), "2000-02-29T23:59:59.999Z")
  assert_eq(format_iso_utc_millis(1789225200000.0), "2026-09-12T15:00:00.000Z")
  assert_eq(format_iso_utc_millis(-86400000.0), "1969-12-31T00:00:00.000Z")
  assert_eq(format_iso_utc_millis(-62167219200000.0), "0000-01-01T00:00:00.000Z")

  // postgres_json_text
  assert_eq(postgres_json_text("plain text", false), "plain text")
  assert_eq(postgres_json_text("a\u{0000}b🚀", false), "ab🚀")
  assert_eq(postgres_json_text("x\u{E000}y", true), "x\u{FFFD}y")
  assert_eq(postgres_json_text("x\u{E000}y", false), "x\u{E000}y")
  assert_eq(postgres_json_text(lone_high, false), "\u{FFFD}")
  assert_eq(postgres_json_text(lone_high_x, false), "\u{FFFD}x")
  assert_eq(postgres_json_text(lone_low, false), "\u{FFFD}")

  // JSON sentinel helpers
  assert_true(json_unwrap_envelope("") is None)
  assert_true(json_unwrap_envelope("{bad") is None)
  assert_true(json_unwrap_envelope("[1]") is None)
  let sent_u = @json.parse("{\"\\u0000$xm\":\"u\"}") catch { _ => Json::null() }
  let sent_d = @json.parse("{\"\\u0000$xm\":\"d\"}") catch { _ => Json::null() }
  let two_keys = @json.parse("{\"\\u0000$xm\":\"u\",\"a\":1}") catch {
    _ => Json::null()
  }
  assert_true(json_is_any_sentinel(sent_u))
  assert_true(json_is_sentinel_undefined(sent_u))
  assert_false(json_is_sentinel_undefined(sent_d))
  assert_false(json_is_sentinel_undefined(two_keys))
  assert_false(json_is_sentinel_undefined(Json::null()))
  assert_false(json_is_any_sentinel(Json::null()))
  assert_true(json_as_plain_object(sent_u) is None)
  assert_true(json_as_plain_object(Json::null()) is None)
  assert_true(json_as_safe_int(Json::number(5.0)) == Some(5.0))
  assert_true(json_as_safe_int(Json::number(5.5)) is None)
  assert_true(json_as_safe_int(Json::string("5")) is None)
}

///|
test "database_failure_classification: tables and classifiers" {
  let specs = database_driver_error_specs()
  assert_eq(specs.length(), 12)
  let tables = database_failure_code_tables()
  assert_eq(tables.transport_codes.length(), 12)
  assert_eq(tables.capacity_codes.length(), 2)
  assert_eq(tables.transaction_conflict_codes.length(), 2)
  assert_eq(tables.connectivity_codes.length(), 14)
  assert_eq(tables.retryable_network_codes.length(), 14)
  assert_eq(tables.evidence_codes.length(), 18)

  assert_true(is_sqlstate_class_08("08006"))
  assert_true(is_sqlstate_class_08(" 08p01 "))
  assert_false(is_sqlstate_class_08("0800"))
  assert_false(is_sqlstate_class_08("09006"))
  assert_false(is_sqlstate_class_08("0800!"))

  assert_true(is_database_connectivity_code("etimedout"))
  assert_true(is_database_connectivity_code("53300"))
  assert_true(is_database_connectivity_code("08003"))
  assert_false(is_database_connectivity_code("40001"))

  assert_true(is_database_transport_code("ECONNRESET"))
  assert_true(is_database_transport_code("08006"))
  assert_false(is_database_transport_code("53300"))

  assert_true(is_database_retryable_evidence_code("DATABASE_CIRCUIT_OPEN"))
  assert_true(is_database_retryable_evidence_code("57P03"))
  assert_true(is_database_retryable_evidence_code("40P01"))
  assert_true(is_database_retryable_evidence_code("08000"))
  assert_false(is_database_retryable_evidence_code("23505"))

  assert_eq(
    classify_hyperdrive_provider_reason_fields(
      false,
      None,
      "Internal error.",
    ),
    None,
  )
  assert_eq(
    classify_hyperdrive_provider_reason_fields(
      true,
      Some("23505"),
      "Internal error.",
    ),
    None,
  )
  assert_eq(
    classify_hyperdrive_provider_reason_fields(
      true,
      Some("58000"),
      "Internal error.",
    ),
    Some("hyperdrive_internal"),
  )
  assert_eq(
    classify_hyperdrive_provider_reason_fields(
      true,
      None,
      "Failed to acquire a connection from the pool.",
    ),
    Some("hyperdrive_pool_acquire"),
  )
  assert_eq(
    classify_hyperdrive_provider_reason_fields(
      true,
      Some("58000"),
      "Server connection attempt failed: connection_refused",
    ),
    Some("hyperdrive_connection_refused"),
  )
  assert_eq(
    classify_hyperdrive_provider_reason_fields(true, None, "Other error"),
    None,
  )

  assert_true(
    is_retryable_plain_database_driver_message(
      "Connection terminated unexpectedly",
    ),
  )
  assert_false(
    is_retryable_plain_database_driver_message("Connection terminated"),
  )
  assert_false(is_retryable_plain_database_driver_message("unknown"))

  assert_eq(
    classify_database_error_code_fields(
      true,
      Some("58000"),
      "Failed to acquire a connection from the pool.",
      "database_error",
    ),
    "CONNECT_TIMEOUT",
  )
  assert_eq(
    classify_database_error_code_fields(
      true,
      Some("23505"),
      "Query read timeout",
      "database_error",
    ),
    "23505",
  )
  assert_eq(
    classify_database_error_code_fields(
      true,
      None,
      "Query read timeout",
      "database_error",
    ),
    "QUERY_READ_TIMEOUT",
  )
  assert_eq(
    classify_database_error_code_fields(
      false,
      Some("ETIMEDOUT"),
      "",
      "database_error",
    ),
    "ETIMEDOUT",
  )
  assert_eq(
    classify_database_error_code_fields(
      true,
      Some(
        "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaX",
      ),
      "unmapped",
      "fallback_code",
    ),
    "fallback_code",
  )

  assert_eq(
    driver_termination_reason_for_message("Connection terminated"),
    Some("pg_connection_terminated"),
  )
  assert_eq(
    driver_termination_reason_for_message("Connection terminated unexpectedly"),
    Some("pg_connection_terminated_unexpectedly"),
  )
  assert_eq(
    driver_termination_reason_for_message(
      "Egress connection severed outside of Hyperdrive",
    ),
    Some("hyperdrive_egress_severed"),
  )
  assert_eq(driver_termination_reason_for_message("other"), None)
  assert_true(is_valid_driver_termination_reason("pg_connection_terminated"))
  assert_false(is_valid_driver_termination_reason("bad"))
}

///|
test "connectivity_breaker: full state machine transitions and edge cases" {
  let mut snap = connectivity_breaker_initial()
  let mut now = 1000.0
  // Closed admit
  let a0 = connectivity_breaker_admit(snap, now)
  assert_true(a0.admitted)
  assert_false(a0.probe)

  // ReleaseProbe while closed is a no-op
  let rel_closed = connectivity_breaker_release_probe(snap, now)
  assert_eq(rel_closed.kind, "closed")

  // Failure outside window resets streak
  snap = connectivity_breaker_failure(snap, now, "ETIMEDOUT", "op1", "q1")
  assert_eq(snap.failures, 1)
  now = now + 15000.0
  snap = connectivity_breaker_failure(snap, now, "ETIMEDOUT", "op1", "q1")
  assert_eq(snap.failures, 1)

  // Burst of 4 more opens it (total 5)
  for _i = 0; _i < 4; _i = _i + 1 {
    snap = connectivity_breaker_failure(snap, now, "ETIMEDOUT", "op1", "q1")
  }
  assert_eq(snap.kind, "open")
  assert_eq(snap.opens, 1)

  // Failure while already open is a no-op
  let same_open = connectivity_breaker_failure(snap, now, "ECONNRESET", "op2", "q2")
  assert_eq(same_open.last_failure_code, "ETIMEDOUT")

  // Admit while open -> rejected with 5000ms retry
  let r1 = connectivity_breaker_admit(snap, now)
  assert_false(r1.admitted)
  assert_eq(r1.rejection_state, "open")
  assert_eq(r1.retry_after_ms, 5000.0)
  assert_eq(r1.failure_age_ms, 0.0)

  // Clock skew (now < last_failure_at) clamps age to 0; sub-1ms retry clamps to 1
  let r_skew = connectivity_breaker_admit(snap, now - 500.0)
  assert_eq(r_skew.failure_age_ms, 0.0)
  let r_tiny = connectivity_breaker_admit(snap, snap.until - 0.1)
  assert_eq(r_tiny.retry_after_ms, 1.0)

  // Synthetic open state with no last failure falls back to "unknown"
  let no_last : BreakerSnapshot = {
    kind: "open",
    failures: 0,
    streak_started_at: 0.0,
    until: now + 2000.0,
    probe_deadline: 0.0,
    opens: 1,
    failure_count: 0,
    has_last_failure: false,
    last_failure_code: "",
    last_failure_operation: "",
    last_failure_query: "",
    last_failure_at: 0.0,
  }
  let r_nolast = connectivity_breaker_admit(no_last, now)
  assert_eq(r_nolast.failure_code, "unknown")
  assert_eq(r_nolast.failure_operation, "unknown")
  assert_eq(r_nolast.failure_query, "unknown")
  assert_eq(r_nolast.failure_age_ms, 0.0)

  // Cooldown elapsed -> half_open probe granted
  now = now + 5000.0
  let p1 = connectivity_breaker_admit(snap, now)
  assert_true(p1.admitted)
  assert_true(p1.probe)
  snap = p1.next_state
  assert_eq(snap.kind, "half_open")

  // Concurrent admit during half_open -> rejected with 1000ms retry
  let r_half = connectivity_breaker_admit(snap, now + 100.0)
  assert_false(r_half.admitted)
  assert_eq(r_half.rejection_state, "half_open")
  assert_eq(r_half.retry_after_ms, 1000.0)

  // ReleaseProbe during half_open returns to open at `now`
  let released = connectivity_breaker_release_probe(snap, now + 200.0)
  assert_eq(released.kind, "open")
  assert_eq(released.until, now + 200.0)

  // Probe lease expiration lets another probe through
  let p2 = connectivity_breaker_admit(snap, now + 25000.0)
  assert_true(p2.admitted)
  assert_true(p2.probe)
  snap = p2.next_state

  // Failed probe backs off and caps at 30000ms (and opens caps at 8)
  for _round = 0; _round < 10; _round = _round + 1 {
    snap = connectivity_breaker_failure(snap, now, "ECONNREFUSED", "op3", "q3")
    now = now + 30000.0
    let probe = connectivity_breaker_admit(snap, now)
    assert_true(probe.admitted)
    snap = probe.next_state
  }
  assert_eq(snap.opens, 8)
  snap = connectivity_breaker_failure(snap, now, "ECONNREFUSED", "op3", "q3")
  let r_cap = connectivity_breaker_admit(snap, now)
  assert_eq(r_cap.retry_after_ms, 30000.0)

  // Success resets
  let closed = connectivity_breaker_success()
  assert_eq(closed.kind, "closed")
  assert_eq(closed.opens, 0)
}

///|
test "database_failure_evidence: parse, normalize, extras encode & decode" {
  let valid_item =
    "{\"operation\":\"message.append\",\"shardId\":\"shard-0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"message_insert_v1\",\"code\":\"ETIMEDOUT\",\"durationMs\":42}"
  let valid_env = "{\"v\":[" + valid_item + "]}"
  let parsed = parse_database_failure_evidence_json(valid_env)
  assert_true(parsed.contains("message.append"))

  // Full optional fields: session, lockWait, queryWait, driverReason, retryAfterMs
  let full_session =
    "{\"wallMs\":10,\"queueMs\":1,\"checkoutMs\":2,\"beginMs\":1,\"sqlMs\":5,\"sqlMaxMs\":5,\"commitMs\":0,\"roundTrips\":2,\"queries\":1}"
  let sampled_wait =
    "{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"op:content.ref.commit\",\"ageMs\":100,\"queryName\":\"content_object_lock_v1\",\"queryAgeMs\":90,\"stateAgeMs\":80},\"blockers\":[{\"state\":\"idle in transaction\",\"wait\":\"Client\",\"owner\":\"runtime\",\"ageMs\":500}]}"
  let missing_wait = "{\"status\":\"missing\",\"blockers\":[]}"
  let circuit_item =
    "{\"operation\":\"message.append\",\"shardId\":\"shard-0\",\"statement\":\"single_read\",\"phase\":\"pool_checkout\",\"queryName\":\"q_1\",\"code\":\"DATABASE_CIRCUIT_OPEN\",\"durationMs\":0,\"retryAfterMs\":5000,\"session\":" +
    full_session +
    ",\"lockWait\":" +
    sampled_wait +
    ",\"queryWait\":" +
    missing_wait +
    "}"
  let parsed_circuit = parse_database_failure_evidence_json(
    "{\"v\":[" + circuit_item + "]}",
  )
  assert_true(parsed_circuit.contains("DATABASE_CIRCUIT_OPEN"))
  assert_true(parsed_circuit.contains("content_object_lock_v1"))

  let term_item =
    "{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"commit\",\"queryName\":\"q\",\"code\":\"CONNECTION_TERMINATED\",\"durationMs\":1,\"driverReason\":\"pg_connection_terminated\"}"
  assert_true(
    parse_database_failure_evidence_json("{\"v\":[" + term_item + "]}").contains(
      "pg_connection_terminated",
    ),
  )

  // SQLSTATE code accepted
  let sqlstate_item =
    "{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"rollback\",\"queryName\":\"q\",\"code\":\"55P03\",\"durationMs\":1}"
  assert_true(
    parse_database_failure_evidence_json("{\"v\":[" + sqlstate_item + "]}").contains(
      "55P03",
    ),
  )

  // Wait with sentinel undefined optional fields
  let sent_wait_item =
    "{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"begin\",\"queryName\":\"q\",\"code\":\"55P03\",\"durationMs\":1,\"lockWait\":{\"status\":\"busy\",\"waiter\":{\"\\u0000$xm\":\"u\"},\"blockers\":{\"\\u0000$xm\":\"u\"}},\"queryWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"idle\",\"wait\":\"none\",\"owner\":\"other\",\"ageMs\":0,\"queryName\":{\"\\u0000$xm\":\"u\"},\"queryAgeMs\":{\"\\u0000$xm\":\"u\"},\"stateAgeMs\":{\"\\u0000$xm\":\"u\"}}}}"
  assert_true(
    parse_database_failure_evidence_json("{\"v\":[" + sent_wait_item + "]}").contains(
      "busy",
    ),
  )

  // Invalid inputs rejected cleanly
  assert_eq(parse_database_failure_evidence_json(""), "[]")
  assert_eq(parse_database_failure_evidence_json("{\"v\":123}"), "[]")
  assert_eq(
    parse_database_failure_evidence_json(
      "{\"v\":[" +
      valid_item +
      "," +
      valid_item +
      "," +
      valid_item +
      "," +
      valid_item +
      "," +
      valid_item +
      "]}",
    ),
    "[]",
  )
  let invalids : FixedArray[String] = [
    "{\"v\":[123]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"extra\":1}]}",
    "{\"v\":[{\"operation\":\"BAD\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a!\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"BAD\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"a!\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"bad\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"bad\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"BAD\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"a-b\",\"code\":\"ETIMEDOUT\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"bad!\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"55P0!\",\"durationMs\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":-1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":\"1\"}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"retryAfterMs\":100}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"pool_checkout\",\"queryName\":\"q\",\"code\":\"DATABASE_CIRCUIT_OPEN\",\"durationMs\":1,\"retryAfterMs\":0}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"driverReason\":\"pg_connection_terminated\"}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"session\":{}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"session\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"session\":{\"wallMs\":-1,\"queueMs\":0,\"checkoutMs\":0,\"beginMs\":0,\"sqlMs\":0,\"sqlMaxMs\":0,\"commitMs\":0,\"roundTrips\":0,\"queries\":0}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"session\":{\"bad\":0,\"queueMs\":0,\"checkoutMs\":0,\"beginMs\":0,\"sqlMs\":0,\"sqlMaxMs\":0,\"commitMs\":0,\"roundTrips\":0,\"queries\":0}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":1}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"missing\",\"extra\":1}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"bad\"}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"missing\",\"blockers\":1}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"missing\",\"blockers\":[1,2,3,4,5]}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\"}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":1}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"missing\",\"waiter\":{}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"missing\",\"blockers\":[{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":1}]}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":1,\"bad\":1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"bad\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"bad\",\"owner\":\"runtime\",\"ageMs\":1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"bad\",\"ageMs\":1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"op:BAD\",\"ageMs\":1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"op:a!\",\"ageMs\":1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\"}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":-1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":1,\"queryName\":\"bad\"}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":1,\"queryAgeMs\":-1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":1,\"stateAgeMs\":-1}}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"lockWait\":{\"status\":\"sampled\",\"waiter\":{\"state\":\"active\",\"wait\":\"Lock\",\"owner\":\"runtime\",\"ageMs\":1},\"blockers\":[1]}}]}",
    "{\"v\":[{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":1,\"queryWait\":1}]}",
  ]
  for i = 0; i < invalids.length(); i = i + 1 {
    assert_eq(parse_database_failure_evidence_json(invalids[i]), "[]")
  }

  // normalize_database_failure_evidence_json
  assert_eq(
    normalize_database_failure_evidence_json("", true, "", false, 0.0),
    "[]",
  )
  assert_eq(
    normalize_database_failure_evidence_json("{\"v\":1}", true, "", false, 0.0),
    "[]",
  )
  assert_eq(
    normalize_database_failure_evidence_json(
      "{\"v\":{\"code\":1}}",
      true,
      "",
      false,
      0.0,
    ),
    "[]",
  )
  let norm_term = normalize_database_failure_evidence_json(
    "{\"v\":{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"connection_terminated\",\"durationMs\":999999.7,\"session\":{\"wallMs\":-5,\"queueMs\":200000,\"checkoutMs\":1,\"beginMs\":1,\"sqlMs\":1,\"sqlMaxMs\":1,\"commitMs\":1,\"roundTrips\":1,\"queries\":1}}}",
    true,
    "Connection terminated unexpectedly",
    false,
    0.0,
  )
  assert_true(norm_term.contains("pg_connection_terminated_unexpectedly"))
  assert_true(norm_term.contains("120000"))

  let norm_unknown_code = normalize_database_failure_evidence_json(
    "{\"v\":{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"pool_checkout\",\"queryName\":\"q\",\"code\":\"weird_unknown\",\"durationMs\":-10,\"session\":{\"\\u0000$xm\":\"u\"}}}",
    true,
    "other",
    false,
    0.0,
  )
  assert_true(norm_unknown_code.contains("DATABASE_ERROR"))

  let norm_circuit = normalize_database_failure_evidence_json(
    "{\"v\":{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"single_read\",\"phase\":\"pool_checkout\",\"queryName\":\"q\",\"code\":\"database_circuit_open\",\"durationMs\":0}}",
    true,
    "unavail",
    true,
    5000.0,
  )
  assert_true(norm_circuit.contains("5000"))

  let norm_term_other_msg = normalize_database_failure_evidence_json(
    "{\"v\":{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"connection_terminated\",\"durationMs\":5}}",
    true,
    "other msg",
    false,
    0.0,
  )
  assert_true(norm_term_other_msg.contains("CONNECTION_TERMINATED"))

  assert_eq(
    normalize_database_failure_evidence_json(
      "{\"v\":{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\"}}",
      false,
      "",
      false,
      0.0,
    ),
    "[]",
  )
  assert_eq(
    normalize_database_failure_evidence_json(
      "{\"v\":{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":5,\"session\":1}}",
      false,
      "",
      false,
      0.0,
    ),
    "[]",
  )
  assert_eq(
    normalize_database_failure_evidence_json(
      "{\"v\":{\"operation\":\"a\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":5,\"session\":{\"wallMs\":\"x\"}}}",
      false,
      "",
      false,
      0.0,
    ),
    "[]",
  )
  assert_eq(
    normalize_database_failure_evidence_json(
      "{\"v\":{\"operation\":\"BAD\",\"shardId\":\"0\",\"statement\":\"transaction\",\"phase\":\"sql\",\"queryName\":\"q\",\"code\":\"ETIMEDOUT\",\"durationMs\":5}}",
      false,
      "",
      false,
      0.0,
    ),
    "[]",
  )
  assert_eq(clamp_duration_double(0.0 / 0.0), -1.0)

  // encode_database_failure_extras_json
  assert_eq(encode_database_failure_extras_json("{bad"), "{}")
  assert_eq(encode_database_failure_extras_json("{}"), "{}")
  assert_eq(encode_database_failure_extras_json("[]"), "{}")
  let enc = encode_database_failure_extras_json(
    "[" + circuit_item + ",123," + valid_item + "," + valid_item + "," + valid_item + "]",
  )
  assert_true(enc.contains("database_failure_attempts"))
  assert_true(enc.contains("database_failure_1"))
  assert_true(enc.contains("database_lock_wait_1"))
  assert_true(enc.contains("database_read_wait_1"))

  // parse_database_failure_extras_json
  let parsed_split = parse_database_failure_extras_json(
    [valid_item, "", "{bad", "[]", valid_item],
    [sampled_wait, "{bad", "", ""],
    [missing_wait, "invalid_wait", "", ""],
    "",
  )
  assert_true(parsed_split.contains("content_object_lock_v1"))
  assert_true(parsed_split.contains("missing"))

  // Malformed wait JSON in slot 0 is ignored while core survives
  let parsed_bad_wait = parse_database_failure_extras_json(
    [valid_item],
    ["{bad"],
    ["{\"status\":\"bad\"}"],
    "",
  )
  assert_true(parsed_bad_wait.contains("message.append"))

  // Invalid core item in split slot is skipped -> falls back to legacy
  let parsed_legacy = parse_database_failure_extras_json(
    ["{\"bad\":1}"],
    ["{\"status\":\"bad\"}"],
    ["{bad"],
    "[" + valid_item + "]",
  )
  assert_true(parsed_legacy.contains("message.append"))
  assert_eq(parse_database_failure_extras_json([], [], [], "{bad"), "[]")
  assert_eq(parse_database_failure_extras_json([], [], [], ""), "[]")
}

///|
test "message_and_content: block policy, preview, row scalars, channel metadata, page recent changes" {
  let pol = default_block_revision_retention_policy()
  assert_true(pol.skip_work_activity_updates)
  assert_true(pol.copy_on_first_edit)
  assert_true(pol.coalesce_same_execution)
  assert_eq(pol.coalesce_window_seconds, 60)
  assert_eq(pol.max_fact_block_revisions, 50)

  // encode_stored_message_preview
  let ok_prev = encode_stored_message_preview(
    "hi\u{0000}🚀",
    "{\"v\":{\"label\":\"name\\u0000\\uE000\",\"drop\":{\"\\u0000$xm\":\"u\"},\"arr\":[1,{\"\\u0000$xm\":\"u\"},\"ok\"]}}",
    true,
  )
  assert_true(ok_prev.ok)
  assert_true(ok_prev.stored_json.contains("hi🚀"))
  assert_true(ok_prev.stored_json.contains("\u{FFFD}"))
  assert_false(ok_prev.stored_json.contains("drop"))

  let long_body = StringBuilder(capacity=1001)
  for _i = 0; _i < 1001; _i = _i + 1 {
    long_body.write_char('x')
  }
  assert_eq(
    encode_stored_message_preview(long_body.to_string(), "{\"v\":{}}", false).error_kind,
    "invalid",
  )
  assert_eq(
    encode_stored_message_preview("ok", "", false).error_kind,
    "invalid",
  )
  assert_eq(
    encode_stored_message_preview("ok", "{\"v\":[]}", false).error_kind,
    "invalid",
  )
  let huge_val = StringBuilder(capacity=41000)
  for _i = 0; _i < 41000; _i = _i + 1 {
    huge_val.write_char('y')
  }
  assert_eq(
    encode_stored_message_preview(
      "ok",
      "{\"v\":{\"label\":\"" + huge_val.to_string() + "\"}}",
      false,
    ).error_kind,
    "too_large",
  )

  assert_eq(classify_read_message_preview(true, false, false, false), 0)
  assert_eq(classify_read_message_preview(false, true, true, true), 1)
  assert_eq(classify_read_message_preview(false, true, true, false), 2)

  let s1 = resolve_message_row_scalars(
    42.0,
    None,
    Some("parent-1"),
    3.0,
    true,
    512.0,
  )
  assert_eq(s1.position, Some("0000000000000000042"))
  assert_eq(s1.parent_message_id, Some("parent-1"))
  assert_eq(s1.record_encoded_bytes, 512.0)

  let s2 = resolve_message_row_scalars(
    0.0,
    Some("custom-pos"),
    Some(""),
    1.0,
    false,
    0.0,
  )
  assert_eq(s2.position, Some("custom-pos"))
  assert_eq(s2.parent_message_id, None)
  assert_false(s2.has_record_encoded_bytes)

  let s3 = resolve_message_row_scalars(0.0, Some(""), None, 1.0, false, 0.0)
  assert_eq(s3.position, None)

  assert_eq(
    resolve_channel_creator(Some("u1"), Some("u2"), Some("u3")),
    Some("u1"),
  )
  assert_eq(resolve_channel_creator(None, Some("u2"), Some("u3")), Some("u2"))
  assert_eq(resolve_channel_creator(None, None, Some("u3")), Some("u3"))
  assert_eq(resolve_channel_creator(None, None, None), None)

  assert_true(resolve_channel_published("open", true))
  assert_false(resolve_channel_published("open", false))
  assert_false(resolve_channel_published("private", true))

  assert_eq(clamp_recent_changes_limit(false, 0.0), 12)
  assert_eq(clamp_recent_changes_limit(true, 0.0 / 0.0), 12)
  assert_eq(clamp_recent_changes_limit(true, -5.0), 1)
  assert_eq(clamp_recent_changes_limit(true, 7.9), 7)
  assert_eq(clamp_recent_changes_limit(true, 100.0), 25)

  let b1 = base_revision_for_change(5, true, 2)
  assert_true(b1.has_base)
  assert_eq(b1.base_revision, 2)
  let b2 = base_revision_for_change(4, false, 0)
  assert_true(b2.has_base)
  assert_eq(b2.base_revision, 3)
  let b3 = base_revision_for_change(1, false, 0)
  assert_false(b3.has_base)

  let g1 = summarize_page_change_glimpses(["added", "removed", "changed"], 2)
  assert_eq(g1.added_lines, 2)
  assert_eq(g1.removed_lines, 2)
  assert_eq(g1.keep_count, 2)
  assert_eq(g1.truncated_glimpses, 1)
  let g2 = summarize_page_change_glimpses(["added"], 5)
  assert_eq(g2.keep_count, 1)
  assert_eq(g2.truncated_glimpses, 0)
  let g3 = summarize_page_change_glimpses(["added"], -1)
  assert_eq(g3.keep_count, 0)
  assert_eq(g3.truncated_glimpses, 1)
}
