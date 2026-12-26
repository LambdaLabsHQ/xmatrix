///|
test "invocation chip status, working_for, failure labels, startup duration, ordinal" {
  let c1 = @ui_models.invocation_chip_status_json("Starting", "go", true)
  assert_true(c1.contains("\"tone\":\"active\""))
  assert_true(c1.contains("\"animate\":true"))
  let c2 = @ui_models.invocation_chip_status_json("Started", "ok", true)
  assert_true(c2.contains("\"tone\":\"success\""))
  assert_true(c2.contains("\"animate\":false"))
  let c3 = @ui_models.invocation_chip_status_json("Queued", "q", true)
  assert_true(c3.contains("\"tone\":\"waiting\""))
  let c4 = @ui_models.invocation_chip_status_json("Failed", "err", false)
  assert_true(c4.contains("\"tone\":\"error\""))
  let c5 = @ui_models.invocation_chip_status_json("Stopped", "s", false)
  assert_true(c5.contains("\"tone\":\"neutral\""))

  assert_eq(@ui_models.invocation_working_for(1000.0, 46000.0), "45s")
  assert_eq(@ui_models.invocation_working_for(1000.0, 121000.0), "2 min")
  assert_eq(@ui_models.invocation_working_for(5000.0, 1000.0), "0s")

  let stages : FixedArray[String] = [
    "relay.await_confirmation",
    "relay.authenticate",
    "relay.validate_binding",
    "relay.replace_connection",
    "relay.send_confirmation",
    "relay.bind_delivery",
    "relay.publish_presence",
    "authority.request",
    "authority.access",
    "request.validate",
    "unknown",
  ]
  for st in stages {
    assert_true(@ui_models.invocation_failure_stage_label(st).length() > 0)
  }
  let codes : FixedArray[String] = [
    "relay.registration_timeout",
    "agent_run_not_live",
    "agent_instance_not_live",
    "agent_run_binding_mismatch",
    "agent_connection_superseded",
    "postgres_runtime_unavailable",
    "transaction_conflict",
    "runtime_transaction_retry_exhausted",
    "runtime_sql_contract_error",
    "agent_run_forbidden",
    "forbidden",
    "channel_not_found",
    "other",
  ]
  for code in codes {
    assert_true(@ui_models.invocation_failure_description(code).length() > 0)
  }

  assert_eq(@ui_models.invocation_startup_duration([1000.0]), None)
  assert_eq(@ui_models.invocation_startup_duration([1000.0, 1050.0]), None)
  assert_eq(@ui_models.invocation_startup_duration([1000.0, 5000000.0]), None)
  assert_eq(
    @ui_models.invocation_startup_duration([1000.0, 3500.0, 0.0 / 0.0]),
    Some("2.5s"),
  )
  assert_eq(
    @ui_models.invocation_startup_duration([1000.0, 26000.0]),
    Some("25s"),
  )
  assert_eq(
    @ui_models.invocation_startup_duration([0.0, 125000.0]),
    Some("2m5s"),
  )
  assert_eq(@ui_models.invocation_startup_duration([0.0, 120000.0]), Some("2m"))

  assert_eq(@ui_models.invocation_launch_instance_ordinal(Some("ch:12")), 12)
  assert_eq(@ui_models.invocation_launch_instance_ordinal(Some("ch:0")), -1)
  assert_eq(@ui_models.invocation_launch_instance_ordinal(Some("ch:1234567890")), -1)
  assert_eq(@ui_models.invocation_launch_instance_ordinal(Some("ch:1a2")), -1)
  assert_eq(@ui_models.invocation_launch_instance_ordinal(Some("no_colon")), -1)
  assert_eq(@ui_models.invocation_launch_instance_ordinal(None), -1)
  // Also exercise sentinel undefined root & case-tie sorting + fallback harness match
  assert_eq(
    @ui_models.overview_system_status_json("{\"v\":{\"\\u0000$xm\":\"u\"}}"),
    None,
  )
  assert_eq(
    @ui_models.invocation_handoff_successor_launch_index(
      ["@a", "@a"],
      ["alpha", "Alpha"],
      "@a",
      None,
    ),
    0,
  )
  assert_eq(@ui_models.invocation_startup_duration([3500.0, 1000.0]), Some("2.5s"))
  let fb = @ui_models.invocation_match_message_launches_json(
    wrap_v(
      "{\"claimedSpans\":[],\"boundDecls\":[],\"autoMentions\":[{\"start\":0,\"end\":5,\"text\":\"@auto\",\"harness\":\"claude\"}],\"launches\":[{\"launchId\":\"l9\",\"instanceId\":\"ch:9\",\"sourceMention\":\"@other\",\"targetHarness\":\"claude\",\"createdAt\":\"t1\"}],\"rejections\":[]}",
    ),
  )
  assert_true(fb.contains("\"0\":0"))
}

///|
test "invocation instance_call_view, summon_view, continuation_view, handoff_view" {
  let ic1 = @ui_models.invocation_instance_call_view_json(
    wrap_v("{\"name\":\"g:1\",\"busy\":false,\"sent\":false,\"failure\":null,\"now\":1000}"),
  )
  assert_true(ic1.contains("\"label\":\"Starting\""))
  assert_true(ic1.contains("\"status\":\"Saving\""))
  let ic2 = @ui_models.invocation_instance_call_view_json(
    wrap_v("{\"name\":\"g:1\",\"busy\":false,\"sent\":true,\"failure\":null,\"now\":1000}"),
  )
  assert_true(ic2.contains("\"label\":\"Saved\""))
  let ic3 = @ui_models.invocation_instance_call_view_json(
    wrap_v("{\"name\":\"g:1\",\"busy\":true,\"sent\":true,\"failure\":null,\"now\":1000}"),
  )
  assert_true(ic3.contains("\"label\":\"Queued\""))
  let ic4 = @ui_models.invocation_instance_call_view_json(
    wrap_v(
      "{\"name\":\"g:1\",\"busy\":true,\"sent\":true,\"failure\":null,\"now\":46000,\"execution\":{\"state\":\"running\",\"startedAt\":\"t0\",\"startedAtMs\":1000}}",
    ),
  )
  assert_true(ic4.contains("\"label\":\"Working\""))
  let ic5 = @ui_models.invocation_instance_call_view_json(
    wrap_v(
      "{\"name\":\"g:1\",\"busy\":false,\"sent\":true,\"failure\":null,\"now\":1000,\"execution\":{\"state\":\"completed\",\"startedAt\":\"t0\",\"finalReply\":{\"committedAt\":\"t1\"}}}",
    ),
  )
  assert_true(ic5.contains("\"label\":\"Replied\""))
  let ic6 = @ui_models.invocation_instance_call_view_json(
    wrap_v(
      "{\"name\":\"g:1\",\"busy\":false,\"sent\":true,\"failure\":null,\"now\":1000,\"execution\":{\"state\":\"completed\",\"startedAt\":\"t0\",\"updatedAt\":\"t1\"}}",
    ),
  )
  assert_true(ic6.contains("\"label\":\"Done\""))
  let ic7 = @ui_models.invocation_instance_call_view_json(
    wrap_v(
      "{\"name\":\"g:1\",\"busy\":false,\"sent\":true,\"failure\":null,\"now\":1000,\"execution\":{\"state\":\"failed\",\"startedAt\":\"t0\"}}",
    ),
  )
  assert_true(ic7.contains("\"label\":\"Failed\""))
  assert_true(ic7.contains("\"label\":\"Block saved\""))
  let ic8 = @ui_models.invocation_instance_call_view_json(
    wrap_v("{\"name\":\"g:1\",\"busy\":false,\"sent\":true,\"failure\":\"boom\",\"now\":1000}"),
  )
  assert_true(ic8.contains("\"detail\":\"boom\""))
  assert_true(ic8.contains("\"label\":\"Save block\""))
  assert_false(ic8.contains("\"label\":\"Block saved\""))

  // summon_view
  let sv1 = @ui_models.invocation_summon_view_json(
    wrap_v(
      "{\"channelId\":\"c\",\"sourceMessageId\":\"m\",\"runId\":\"r\",\"instanceId\":\"i\",\"state\":\"queued\",\"daemonOffline\":true,\"machineReconnecting\":true,\"commandDurableAt\":\"t0\",\"routingDecision\":{\"evaluatedAt\":\"t0\"}}",
    ),
    wrap_v("[]"),
    false,
    None,
  )
  assert_true(sv1.contains("\"label\":\"Starting\""))
  assert_true(sv1.contains("Reconnecting"))

  let sv2 = @ui_models.invocation_summon_view_json(
    wrap_v(
      "{\"channelId\":\"c\",\"sourceMessageId\":\"m\",\"runId\":\"r\",\"instanceId\":\"i\",\"state\":\"queued\",\"daemonOffline\":true,\"spawnedAt\":\"t1\",\"activity\":{\"runStatus\":\"running\",\"phase\":\"relay_register_retrying\",\"evidenceStale\":true,\"connectionRetry\":{\"kind\":\"channel_join\",\"attempt\":2},\"startupSteps\":[{\"phase\":\"relay_registered\",\"at\":\"t2\"}]}}",
    ),
    wrap_v("[]"),
    false,
    Some("err"),
  )
  assert_true(sv2.contains("Channel join attempt 2"))
  assert_true(sv2.contains("fresh progress"))

  let sv3 = @ui_models.invocation_summon_view_json(
    wrap_v(
      "{\"channelId\":\"c\",\"sourceMessageId\":\"m\",\"runId\":\"r\",\"instanceId\":\"i\",\"state\":\"connected\",\"connectedAt\":\"t1\",\"activity\":{\"runStatus\":\"running\",\"connectionRetry\":{\"kind\":\"credential_refresh\",\"attempt\":1}}}",
    ),
    wrap_v(
      "[{\"channelId\":\"c\",\"sourceMessageId\":\"m\",\"runId\":\"r\",\"instanceId\":\"i\",\"executionId\":\"e1\",\"startedAt\":\"t2\",\"startedAtMs\":100},{\"channelId\":\"c\",\"sourceMessageId\":\"m\",\"runId\":\"r\",\"instanceId\":\"i\",\"executionId\":\"e2\",\"startedAt\":\"t3\",\"startedAtMs\":200}]",
    ),
    true,
    None,
  )
  assert_true(sv3.contains("\"label\":\"Started\""))
  assert_true(sv3.contains("\"executionId\":\"e2\""))
  assert_true(sv3.contains("could not be refreshed"))

  let sv4 = @ui_models.invocation_summon_view_json(
    wrap_v("{\"state\":\"failed\",\"errorMessage\":\"bad\"}"),
    wrap_v("[]"),
    false,
    None,
  )
  assert_true(sv4.contains("\"label\":\"Failed\""))
  assert_true(sv4.contains("\"detail\":\"bad\""))

  let sv5 = @ui_models.invocation_summon_view_json(
    wrap_v("{\"state\":\"cancelled\"}"),
    wrap_v("[]"),
    false,
    None,
  )
  assert_true(sv5.contains("\"label\":\"Stopped\""))

  // continuation_view & handoff_view
  let cv1 = @ui_models.invocation_continuation_view_json(
    wrap_v(
      "{\"kind\":\"reborn\",\"createdAt\":\"t0\",\"reborn\":{\"state\":\"spawned\",\"stopRequired\":false,\"updatedAt\":\"t1\"},\"activity\":{\"runStatus\":\"running\",\"connectionRetry\":{\"kind\":\"other\",\"attempt\":3}}}",
    ),
    false,
    None,
    None,
  )
  assert_true(cv1.contains("Reborn requested"))
  assert_true(cv1.contains("Connection attempt 3"))

  let cv2 = @ui_models.invocation_continuation_view_json(
    wrap_v(
      "{\"kind\":\"handoff\",\"createdAt\":\"t0\",\"handoffFencedAt\":\"t1\",\"activity\":{\"runStatus\":\"exited\"}}",
    ),
    false,
    None,
    None,
  )
  assert_true(cv2.contains("\"label\":\"Failed\""))
  assert_true(cv2.contains("Startup stopped at"))

  let hv1 = @ui_models.invocation_handoff_view_json(None, true, true, false, None, None)
  assert_true(hv1.contains("\"label\":\"Picking\""))
  let hv2 = @ui_models.invocation_handoff_view_json(None, false, false, false, None, None)
  assert_true(hv2.contains("\"flowing\":false"))
  let hv3 = @ui_models.invocation_handoff_view_json(
    Some(wrap_v("{\"kind\":\"handoff\",\"createdAt\":\"t0\",\"handoffFencedAt\":\"t1\",\"activity\":{\"phase\":\"turn_running\"}}")),
    false,
    false,
    false,
    None,
    None,
  )
  assert_true(hv3.contains("\"label\":\"Took over\""))
  assert_true(hv3.contains("\"label\":\"Handed off\""))
  let hv4 = @ui_models.invocation_handoff_view_json(
    Some(wrap_v("{\"kind\":\"handoff\",\"createdAt\":\"t0\",\"activity\":{\"runStatus\":\"failed\"}}")),
    false,
    false,
    false,
    None,
    None,
  )
  assert_true(hv4.contains("\"label\":\"Kept its work\""))

  assert_eq(
    @ui_models.invocation_handoff_successor_launch_index(
      ["@a", "@a", "@b"],
      ["2026-01-01", "2026-02-01", "2026-03-01"],
      "@a",
      Some("@b"),
    ),
    2,
  )
  assert_eq(
    @ui_models.invocation_handoff_successor_launch_index(["@x"], ["t"], "@y", None),
    -1,
  )
}

///|
test "invocation stop, turn_interrupt, control, next_step, refusal, match_message_launches" {
  // stop_view
  let st_settled = @ui_models.invocation_stop_view_json(
    wrap_v("[]"),
    "unconfirmed",
    0,
    false,
    false,
    Some(wrap_v("[{\"stopOutcome\":\"stopped\",\"body\":\"done\"}]")),
  )
  assert_true(st_settled.contains("\"label\":\"Stopped\""))
  let st_not = @ui_models.invocation_stop_view_json(
    wrap_v("[]"),
    "unconfirmed",
    0,
    false,
    false,
    Some(wrap_v("[{\"stopOutcome\":\"not_stopped\",\"body\":\"none\"}]")),
  )
  assert_true(st_not.contains("\"label\":\"Not stopped\""))
  let st_wait = @ui_models.invocation_stop_view_json(
    wrap_v("[{\"requestedAt\":\"t2\"},{\"requestedAt\":\"t1\"}]"),
    "accepted",
    2,
    false,
    false,
    None,
  )
  assert_true(st_wait.contains("Stop requested for 2"))
  let st_conf = @ui_models.invocation_stop_view_json(
    wrap_v("[{\"requestedAt\":\"t1\",\"confirmedAt\":\"t2\"},{\"requestedAt\":\"t1\",\"confirmedAt\":\"t3\"}]"),
    "confirmed",
    0,
    false,
    false,
    None,
  )
  assert_true(st_conf.contains("Stopped 2"))
  let st_fail = @ui_models.invocation_stop_view_json(
    wrap_v("[{\"requestedAt\":\"t1\"}]"),
    "failed",
    0,
    false,
    false,
    None,
  )
  assert_true(st_fail.contains("\"label\":\"Failed\""))
  let st_unavail = @ui_models.invocation_stop_view_json(
    wrap_v("[]"),
    "unconfirmed",
    0,
    false,
    true,
    None,
  )
  assert_true(st_unavail.contains("could not be refreshed"))

  // turn_interrupt_view
  let ti_ok = @ui_models.invocation_turn_interrupt_view_json(
    Some(wrap_v("[{\"body\":\"ok\",\"sentAt\":\"t1\",\"turnInterruptOutcomes\":[{\"status\":\"interrupted\"}]}]")),
    false,
  )
  assert_true(ti_ok.contains("\"label\":\"Interrupted\""))
  let ti_idle = @ui_models.invocation_turn_interrupt_view_json(
    Some(wrap_v("[{\"body\":\"idle\",\"turnInterruptOutcomes\":[{\"status\":\"idle\"}]}]")),
    false,
  )
  assert_true(ti_idle.contains("\"label\":\"Idle\""))
  let ti_unsup = @ui_models.invocation_turn_interrupt_view_json(
    Some(wrap_v("[{\"body\":\"u\",\"turnInterruptOutcomes\":[{\"status\":\"unsupported\"}]}]")),
    false,
  )
  assert_true(ti_unsup.contains("\"label\":\"Unsupported\""))
  let ti_err = @ui_models.invocation_turn_interrupt_view_json(
    Some(wrap_v("[{\"body\":\"e\",\"turnInterruptOutcomes\":[{\"status\":\"no_instance\"}]}]")),
    false,
  )
  assert_true(ti_err.contains("\"label\":\"Failed\""))
  let ti_leg = @ui_models.invocation_turn_interrupt_view_json(
    Some(wrap_v("[{\"body\":\"legacy\"}]")),
    false,
  )
  assert_true(ti_leg.contains("\"tone\":\"neutral\""))
  let ti_fresh = @ui_models.invocation_turn_interrupt_view_json(None, true)
  assert_true(ti_fresh.contains("\"label\":\"Interrupting\""))
  let ti_stale = @ui_models.invocation_turn_interrupt_view_json(None, false)
  assert_true(ti_stale.contains("\"label\":\"Unconfirmed\""))

  // control_view
  let inv = wrap_v("{\"kind\":\"model\",\"value\":\"gpt-5\"}")
  let inv_eff = wrap_v("{\"kind\":\"effort\"}")
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      Some(wrap_v("{\"status\":\"switched\",\"target\":\"c:1\",\"selected\":\"gpt-5\",\"onWake\":true}")),
      None,
      false,
    ).contains("asleep"),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      Some(wrap_v("{\"status\":\"switched\",\"target\":\"c:1\",\"selected\":\"gpt-5\",\"nextTurn\":true}")),
      None,
      false,
    ).contains("\"terminal\":false"),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      Some(wrap_v("{\"status\":\"switched\",\"target\":\"c:1\",\"selected\":\"gpt-5\"}")),
      None,
      false,
    ).contains("\"label\":\"Switched\""),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv_eff,
      Some(wrap_v("{\"status\":\"catalog\",\"options\":[\"low\"],\"current\":\"low\",\"usedUp\":[{\"option\":\"max\"}]}")),
      None,
      false,
    ).contains("1 effort levels available"),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv_eff,
      Some(wrap_v("{\"status\":\"catalog\",\"options\":[]}")),
      None,
      false,
    ).contains("has not reported"),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      Some(wrap_v("{\"status\":\"no_instance\",\"target\":\"c:9\"}")),
      None,
      false,
    ).contains("\"label\":\"Not found\""),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      Some(wrap_v("{\"status\":\"error\",\"settlement\":\"cancelled\",\"message\":\"m\"}")),
      None,
      false,
    ).contains("\"label\":\"Cancelled\""),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      Some(wrap_v("{\"status\":\"error\",\"starting\":true,\"message\":\"m\"}")),
      None,
      false,
    ).contains("Instance not connected"),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      Some(wrap_v("{\"status\":\"error\",\"quotaExhausted\":{\"resetsAt\":\"t\"},\"message\":\"m\"}")),
      None,
      false,
    ).contains("Refused by xMatrix"),
  )
  assert_true(
    @ui_models.invocation_control_view_json(
      inv,
      None,
      Some(wrap_v("{\"body\":\"Could not switch\",\"sentAt\":\"t1\"}")),
      false,
    ).contains("\"label\":\"Failed\""),
  )
  assert_true(
    @ui_models.invocation_control_view_json(inv, None, None, true).contains("\"label\":\"Switching\""),
  )
  assert_true(
    @ui_models.invocation_control_view_json(inv, None, None, false).contains("\"label\":\"Unconfirmed\""),
  )

  // control_next_step
  assert_eq(
    @ui_models.invocation_control_next_step_json("c:1", "@c:1 /model x", None, None),
    None,
  )
  assert_eq(
    @ui_models.invocation_control_next_step_json(
      "c:1",
      "@c:1 /model x",
      Some(wrap_v("{\"status\":\"switched\"}")),
      None,
    ),
    None,
  )
  assert_true(
    @ui_models.invocation_control_next_step_json(
      "c:1",
      "@c:1 /model x",
      Some(wrap_v("{\"status\":\"error\",\"starting\":true}")),
      None,
    )
    .unwrap()
    .contains("Try again"),
  )
  assert_true(
    @ui_models.invocation_control_next_step_json(
      "c:1",
      "@c:1 /model x",
      Some(
        wrap_v(
          "{\"status\":\"error\",\"quotaExhausted\":{\"model\":\"m1\",\"elsewhere\":[{\"machineName\":\"box\",\"harness\":\"claude\"}]}}",
        ),
      ),
      Some("@c:1:handoff:@claude"),
    )
    .unwrap()
    .contains("Continue on box with m1"),
  )

  // lifecycle_refusal_view
  let lrv = @ui_models.invocation_lifecycle_refusal_view_json(
    ["r1", "r2"],
    Some("t1"),
    "reborn",
  )
  assert_true(lrv.contains("Reborn requested"))
  assert_true(lrv.contains("r1\\n\\nr2"))

  // match_message_launches
  let ml = @ui_models.invocation_match_message_launches_json(
    wrap_v(
      "{\"claimedSpans\":[{\"start\":0,\"end\":5}],\"boundDecls\":[{\"start\":10,\"end\":20,\"ordinal\":1}],\"autoMentions\":[{\"start\":2,\"end\":4,\"text\":\"@a\",\"harness\":\"\"},{\"start\":30,\"end\":35,\"text\":\"@codex\",\"harness\":\"codex\"},{\"start\":40,\"end\":45,\"text\":\"@codex\",\"harness\":\"codex\"},{\"start\":50,\"end\":55,\"text\":\"@codex\",\"harness\":\"codex\"}],\"launches\":[{\"launchId\":\"l1\",\"instanceId\":\"ch:1\",\"sourceMention\":\"@codex\",\"targetHarness\":\"codex\",\"createdAt\":\"t1\"},{\"launchId\":\"l2\",\"instanceId\":\"ch:2\",\"sourceMention\":\"@codex\",\"targetHarness\":\"codex\",\"createdAt\":\"t2\"}],\"rejections\":[{\"sourceMention\":\"@codex\"}]}",
    ),
  )
  assert_true(ml.contains("\"boundLaunchIds\":[\"l1\"]"))
  assert_true(ml.contains("\"30\":1"))
  assert_true(ml.contains("\"50\":0"))
  assert_eq(
    @ui_models.invocation_match_message_launches_json(""),
    "{\"launchByStart\":{},\"rejectionByStart\":{},\"boundLaunchIds\":[]}",
  )
}
