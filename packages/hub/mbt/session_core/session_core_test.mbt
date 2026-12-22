///|
/// Black-box public API smoke tests for `@session_core`.

///|
test "public FFI surface smoke tests" {
  assert_eq(@session_core.page_principal_key("user", "u1"), "user:u1")
  assert_true(@session_core.block_stream_keyframe_due(1000, 0))
  assert_false(@session_core.block_stream_keyframe_due(100, 1))
  assert_true(@session_core.principal_subject_to_write_budget("agent", "claude"))
  assert_false(@session_core.principal_subject_to_write_budget("user", "alice"))
  assert_eq(
    @session_core.combine_agent_stream_body("append", "a", "b"),
    "a\n\nb",
  )
  assert_eq(
    @session_core.plan_page_pg_head_reconcile(true, "u1", 3, 1, false, false),
    "adopt_fresh_head",
  )
}
