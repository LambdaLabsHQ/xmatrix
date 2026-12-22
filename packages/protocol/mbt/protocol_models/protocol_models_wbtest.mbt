///| Whitebox tests for `protocol_models`.

///|
test "human handle and display name rules" {
  assert_eq(canonical_human_handle("  Legend-Wang "), "legend-wang")
  assert_true(is_reserved_human_handle("XMATRIX"))
  assert_true(is_reserved_human_handle(" auto "))
  assert_false(is_reserved_human_handle("legend-wang"))
  assert_eq(human_handle_refusal(None), Some("handle_required"))
  assert_eq(human_handle_refusal(Some("  ")), Some("handle_required"))
  assert_eq(human_handle_refusal(Some("王力")), Some("handle_charset"))
  assert_eq(human_handle_refusal(Some("-ab")), Some("handle_boundary"))
  assert_eq(human_handle_refusal(Some("ab--c")), Some("handle_boundary"))
  assert_eq(human_handle_refusal(Some("ab")), Some("handle_too_short"))
  assert_eq(human_handle_refusal(Some("a".repeat(33))), Some("handle_too_long"))
  assert_eq(human_handle_refusal(Some("admin")), Some("handle_reserved"))
  assert_true(human_handle_refusal(Some("Legend-Wang")) is None)
  assert_true(human_display_name_refusal(Some("横山 亮")) is None)
  assert_eq(human_display_name_refusal(None), Some("display_name_required"))
  assert_eq(human_display_name_refusal(Some("a\nb")), Some("display_name_control_characters"))
  assert_true(is_unusable_human_identity_source(Some("user@example.com")))
  assert_true(is_unusable_human_identity_source(Some("3070845716")))
  assert_false(is_unusable_human_identity_source(Some("Legend Wang")))
  assert_eq(suggest_human_handle(Some("Legend Wang")), Some("legend-wang"))
  assert_eq(suggest_human_handle(Some("王力2024")), None)
  let identity = neutral_human_identity("3f9a2c")
  assert_true(identity is Some(_))
  match identity {
    Some(v) => {
      assert_eq(v.displayName, "User 3f9a2c")
      assert_eq(v.handle, "user-3f9a2c")
    }
    None => assert_true(false)
  }
  assert_true(neutral_human_identity("ab") is None)
  assert_eq(human_handle_short_code("urn:user:3F9A2C"), Some("3f9a2c"))
  assert_true(is_placeholder_human_name(Some("User 3f9a2c"), "urn:user:3f9a2c"))
  assert_false(is_placeholder_human_name(Some("Legend Wang"), "urn:user:3f9a2c"))
  let candidates = human_handle_mint_candidates(Some("Legend Wang"), "urn:user:3f9a2c")
  assert_eq(candidates.length(), 3)
  assert_eq(candidates[0], "legend-wang")
  assert_eq(candidates[1], "legend-wang-3f9a2c")
  assert_eq(candidates[2], "user-3f9a2c")
}

///|
test "human avatar mime, path and bytes signatures" {
  assert_eq(human_avatar_mime_type(Some("image/png; charset=x")), Some("image/png"))
  assert_eq(human_avatar_mime_type(Some("IMAGE/WEBP")), Some("image/webp"))
  assert_true(human_avatar_mime_type(Some("image/gif")) is None)
  assert_true(human_avatar_mime_type(None) is None)
  assert_eq(human_avatar_extension("image/jpeg"), "jpg")
  assert_eq(
    human_avatar_mime_type_for_object_key("avatars/u1/abc.webp"),
    Some("image/webp"),
  )
  assert_eq(
    human_avatar_object_key("u1", "abc", "image/png"),
    "avatars/u1/abc.png",
  )
  assert_true(is_human_avatar_object_path("u1/" + "a".repeat(64) + ".webp"))
  assert_false(is_human_avatar_object_path("u1/" + "a".repeat(63) + ".webp"))
  assert_false(is_human_avatar_object_path("../" + "a".repeat(64) + ".webp"))
  assert_true(
    human_avatar_bytes_match_mime_type(
      b"\x89PNG\r\n\x1a\n",
      "image/png",
    ),
  )
  assert_false(
    human_avatar_bytes_match_mime_type(b"\xff\xd8", "image/jpeg"),
  )
  assert_true(
    human_avatar_bytes_match_mime_type(
      b"RIFF\x00\x00\x00\x00WEBP",
      "image/webp",
    ),
  )
}

///|
test "message position algebra" {
  assert_true(is_valid_message_position("0aZ"))
  assert_false(is_valid_message_position(""))
  assert_false(is_valid_message_position("a-b"))
  assert_eq(compare_bytewise("09", "0A"), -1)
  assert_eq(compare_bytewise("same", "same"), 0)
  assert_eq(compare_message_position("a", "m1", "a", "m2"), -1)
  let between = message_position_between("a0", "a1", 512)
  let candidate = between.position
  assert_false(between.saturated)
  assert_true(compare_bytewise("a0", candidate) < 0)
  assert_true(compare_bytewise(candidate, "a1") < 0)
  let saturated = message_position_between("a0", "a00", 512)
  assert_eq(saturated.position, "a0")
  assert_true(saturated.saturated)
}

///|
test "diagnostics consent decisions" {
  assert_eq(diagnostics_regime_for_country(Some("DE")), "consent-required")
  assert_eq(diagnostics_regime_for_country(Some("US")), "default-ok")
  assert_eq(diagnostics_regime_for_country(Some("XX")), "consent-required")
  assert_eq(diagnostics_regime_for_country(None), "consent-required")
  let beta_default = diagnostics_decision(
    "beta", true, "default-ok", "default-ok", false, "", 1000.0, false,
  )
  assert_true(beta_default.send)
  assert_eq(beta_default.prompt, "notice")
  let opt_in = diagnostics_decision(
    "stable", true, "consent-required", "consent-required", true, "opted-in",
    1000.0, true,
  )
  assert_true(opt_in.send)
  assert_eq(opt_in.prompt, "none")
  let stale = diagnostics_decision(
    "beta", true, "default-ok", "default-ok", false, "", 700000.0, false,
  )
  assert_false(stale.send)
  assert_eq(stale.prompt, "none")
  let opt_in_prompt = diagnostics_decision(
    "beta", true, "consent-required", "default-ok", false, "", 1000.0, false,
  )
  assert_false(opt_in_prompt.send)
  assert_eq(opt_in_prompt.prompt, "opt-in")
}

///|
test "signup attribution normalization and host policy" {
  assert_eq(normalize_signup_source_host(Some("  Example.COM ")), Some("example.com"))
  assert_eq(normalize_signup_source_host(Some("www.Example.com")), Some("example.com"))
  assert_eq(normalize_signup_source_host(Some("direct")), Some("direct"))
  assert_eq(normalize_signup_source_host(Some("localhost")), None)
  assert_eq(normalize_signup_source_host(Some("-bad.com")), None)
  assert_eq(normalize_signup_source_ref(Some(" Launch_1 ")), Some("launch_1"))
  assert_eq(normalize_signup_source_ref(Some("bad ref")), None)
  assert_eq(normalize_signup_source_utm(Some("Email.News-1")), Some("email.news-1"))
  assert_eq(normalize_signup_paid_click(Some(" GOOGLE ")), Some("google"))
  assert_eq(normalize_signup_paid_click(Some("bing")), None)
  assert_true(is_own_signup_source_host("xmatrix.page"))
  assert_true(is_own_signup_source_host("app.xmatrix.sh"))
  assert_false(is_own_signup_source_host("xmatrix.page.evil.com"))
  assert_true(has_explicit_signup_source("direct", Some("x"), None, None, None, None, None))
  assert_false(has_explicit_signup_source("direct", None, None, None, None, None, None))
  assert_true(can_carry_signup_source_on_return("/app/x"))
  assert_true(can_carry_signup_source_on_return("/spaces/abc"))
  assert_false(can_carry_signup_source_on_return("/api/auth"))
}

///|
test "support handoff request and log excerpt validation" {
  assert_true(
    support_handoff_request_problem_json(
      "{\"line\":\"Help\",\"parts\":[\"messages\"],\"consent\":true}",
    ) is None,
  )
  assert_true(
    support_handoff_request_problem_json(
      "{\"line\":\"x\",\"parts\":[\"logs\"],\"consent\":true}",
    ) is Some("Daemon logs go with the logs part, and only with it"),
  )
  assert_true(
    support_handoff_request_problem_json(
      "{\"line\":\"x\",\"parts\":[\"messages\",\"messages\"],\"consent\":true}",
    ) is Some("parts must name messages, diagnostics or logs at most once each"),
  )
  assert_true(
    support_handoff_request_problem_json(
      "{\"line\":\"x\",\"parts\":[\"messages\"],\"consent\":true,\"extra\":1}",
    ) is Some("Unknown field extra"),
  )
  assert_true(
    support_handoff_request_problem_json(
      "{\"line\":\"x\",\"parts\":[\"logs\"],\"logExcerpt\":\"a\\nb\\t\",\"consent\":true}",
    ) is None,
  )
  assert_true(log_excerpt_request_id_valid("logs:01234567-89ab-cdef-0123-456789abcdef"))
  assert_false(log_excerpt_request_id_valid("logs:xyz"))
  assert_true(
    log_excerpt_result_problem_json(
      "{\"status\":\"succeeded\",\"excerpt\":\"ok\\nline\"}",
    ) is None,
  )
  assert_true(
    log_excerpt_result_problem_json(
      "{\"status\":\"failed\",\"error\":\"boom\"}",
    ) is None,
  )
  assert_true(
    log_excerpt_result_problem_json(
      "{\"status\":\"failed\",\"excerpt\":\"nope\",\"error\":\"boom\"}",
    ) is Some("Log excerpt result is invalid"),
  )
}
