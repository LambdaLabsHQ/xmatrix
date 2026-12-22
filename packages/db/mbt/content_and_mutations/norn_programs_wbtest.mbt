///|
test "norn_programs delivery id, clamping, mentions, pass write, channel work, held, grouping" {
  assert_eq(norn_delivery_message_id("r1", 2.0), "norn:r1:2")
  assert_eq(clamp_norn_reschedule_delay_ms(50.0), 100)
  assert_eq(clamp_norn_reschedule_delay_ms(999_999.0), 300_000)
  assert_eq(clamp_norn_reschedule_delay_ms(5000.0), 5000)
  assert_eq(clamp_norn_waiting_limit(0.0), 1)
  assert_eq(clamp_norn_waiting_limit(5000.0), 1000)
  assert_eq(clamp_norn_waiting_limit(50.0), 50)

  assert_eq(normalize_norn_person_mention(None), None)
  assert_eq(normalize_norn_person_mention(Some("  @@alice ")), Some("@alice"))
  assert_eq(normalize_norn_person_mention(Some("@@@")), None)
  assert_eq(normalize_norn_person_mention(Some("a b")), None)
  assert_eq(normalize_norn_person_mention(Some("a:b")), None)
  assert_eq(normalize_norn_person_mention(Some("a(b)")), None)

  let rrows = project_norn_request_rows_json(
    "[{\"request_id\":null},{\"request_id\":\"rq1\",\"request_ref\":\"ref1\",\"epoch\":1,\"holder\":\"@a\",\"delivery_message_id\":\"norn:ref1:1\",\"delivered_at\":\"t1\",\"settled_at\":null,\"abandoned\":true,\"broke_off\":false},{\"request_id\":\"rq2\",\"request_ref\":\"ref2\",\"epoch\":2,\"holder\":\"@b\",\"delivery_message_id\":\"norn:ref2:2\",\"delivered_at\":null,\"settled_at\":\"t2\",\"abandoned\":false,\"broke_off\":true}]",
  )
  assert_true(rrows.length() > 30)

  let pw = prepare_norn_pass_write_json(
    "{\"state\":\"running\",\"stopReason\":\"removed\",\"waits\":[{\"k\":1}],\"requests\":[{\"requestId\":\"r1\",\"requestRef\":\"ref1\",\"epoch\":1,\"holder\":\"@a\",\"settled\":false,\"delegated\":true,\"channelId\":\"ch2\"}],\"notices\":[{\"noticeId\":\"n1\",\"recipient\":\"@u\",\"body\":\"hi\"}]}",
    FixedArray::from_array(["r1", "r_old"]),
  )
  assert_true(pw.length() > 30)
  let pw2 = prepare_norn_pass_write_json(
    "{\"state\":\"completed\",\"waits\":[],\"requests\":[],\"notices\":[]}",
    FixedArray::from_array([]),
  )
  assert_true(pw2.length() > 20)

  let cw = project_norn_channel_work_json(
    "{\"eventDeliveries\":[{\"space_id\":\"s1\",\"program_id\":\"p1\",\"event_id\":\"e1\",\"payload_json\":{},\"attempts\":1,\"state\":\"running\",\"stop_reason\":null,\"authority_user_id\":\"u1\",\"page_id\":\"pg1\",\"page_name\":\"N\",\"authority_allowed\":true}],\"closings\":[{\"program_id\":\"p1\",\"request_id\":\"r1\",\"holder\":\"@u\",\"holder_user_id\":\"u1\",\"delivery_message_id\":\"m1\",\"source\":\"src\",\"reply_json\":{}}],\"notices\":[{\"program_id\":\"p1\",\"notice_id\":\"n1\",\"recipient\":\"@u\",\"body\":\"b\",\"authority_user_id\":\"u1\",\"page_id\":\"pg1\"}],\"releases\":[{\"program_id\":\"p1\",\"request_id\":\"r1\",\"authority_user_id\":\"u1\",\"run_id\":\"run1\",\"mention\":\"@c:1\",\"holder\":\"@c\",\"request_ref\":\"ref1\",\"delivery_message_id\":\"m1\",\"source\":\"src\",\"reply_json\":{}}],\"delegatedAway\":[{\"program_id\":\"p1\",\"request_id\":\"r2\",\"authority_user_id\":\"u1\"}],\"passes\":[{\"program_id\":\"p1\",\"channel_id\":\"ch1\",\"page_id\":null,\"page_name\":null,\"authority_user_id\":\"u1\"}],\"deliveries\":[{\"program_id\":\"p1\",\"request_id\":\"r1\",\"request_ref\":\"ref1\",\"epoch\":1,\"holder\":\"@c\",\"delivery_message_id\":\"m1\",\"authority_user_id\":\"u1\",\"program_channel_id\":\"ch1\",\"page_id\":\"pg1\",\"page_name\":\"N\",\"source\":\"src\",\"author_mention\":\"@a:1\",\"handed_on\":true,\"with_person\":true,\"there_instance_id\":\"i1\",\"there_mention\":\"@c:1\",\"addressed_instance_id\":\"i2\",\"addressed_mention\":\"@c:2\",\"delegation_json\":{},\"request_json\":{}}],\"reports\":[{\"program_id\":\"p1\",\"state\":\"completed\",\"harness_source\":\"hs\",\"harness_answers\":{\"q\":[\"a\"]},\"author_mention\":\"@a:1\",\"page_id\":\"pg1\",\"author_instance_id\":\"i1\",\"page_name\":\"N\",\"authority_user_id\":\"u1\",\"ended_json\":{},\"requests_json\":{},\"app_refs_json\":[\"ar1\",1],\"authority_name\":\"Alice\",\"people_json\":[{\"userId\":\"u1\",\"name\":\"@alice\"},{\"userId\":1}]}]}",
  )
  assert_true(cw.length() > 100)

  assert_false(project_norn_held_request_json("", false).ok)
  assert_false(project_norn_held_request_json("bad", true).ok)
  assert_false(project_norn_held_request_json("{\"held\":false}", true).ok)
  assert_false(project_norn_held_request_json("{\"held\":true,\"settled_at\":\"t\"}", true).ok)
  assert_true(project_norn_held_request_json(
    "{\"held\":true,\"settled_at\":null,\"program_id\":\"p1\",\"request_id\":\"r1\",\"epoch\":1,\"holder\":\"@a\",\"delivery_message_id\":\"m1\",\"source\":\"s\",\"started_for\":true,\"program_channel_id\":\"ch1\",\"page_id\":null,\"page_name\":null,\"authority_user_id\":\"u1\"}",
    true,
  ).ok)

  let long_txt = String::make(140, 'x')
  let cards = group_norn_open_question_cards_json(
    "[{\"asker_instance_id\":\"i1\",\"request_ref\":\"r1\",\"text\":\"  hello   world  \"},{\"asker_instance_id\":\"i1\",\"request_ref\":\"r2\",\"text\":\"" + long_txt + "\"},{\"asker_instance_id\":\"\",\"request_ref\":\"r3\"},{\"asker_instance_id\":\"i1\",\"request_ref\":\"\"}]",
  )
  assert_true(cards.length() > 20)

  let enq = prepare_norn_event_deliveries_enqueue_json(
    "[{\"spaceId\":\"s1\",\"channelId\":\"c1\",\"programId\":\"p1\",\"eventId\":\"e1\",\"payload\":{\"k\":1}}]",
  )
  assert_true(enq.length() > 20)
}

///|
test "norn_programs pass 2 holding, page, waiting, retirable, person, open projections" {
  let h = project_norn_holding_programs_json(
    "[{\"channel_id\":\"c1\",\"program_id\":\"p1\",\"page_id\":\"pg1\",\"page_name\":\"n\",\"authority_user_id\":\"u1\",\"waits_json\":[{\"type\":\"hold\",\"kind\":\"page:a\"},{\"type\":\"other\",\"kind\":\"page:b\"}]}]",
    "page:",
  )
  assert_true(h.length() > 20)
  let pg = project_norn_page_programs_json(
    "[{\"page_name\":\"n\",\"program_id\":\"p1\",\"channel_id\":\"c1\",\"source\":\"s\",\"state\":\"running\",\"stop_reason\":null,\"retired_from_page_at\":\"t1\",\"runs\":3,\"ledger_json\":{}}]",
  )
  assert_true(pg.length() > 20)
  let w = project_norn_waiting_programs_json(
    "[{\"space_id\":\"s1\",\"channel_id\":\"c1\",\"program_id\":\"p1\",\"page_id\":null,\"page_name\":null,\"authority_user_id\":\"u1\",\"waits_json\":[1]},{\"space_id\":\"s1\",\"channel_id\":\"c2\",\"program_id\":\"p2\",\"authority_user_id\":\"u1\",\"waits_json\":null}]",
  )
  assert_true(w.length() > 20)
  let ret = project_norn_retirable_page_programs_json(
    "[{\"space_id\":\"s1\",\"page_id\":\"pg1\",\"page_name\":\"n\",\"program_id\":\"p1\",\"channel_id\":\"c1\",\"source\":\"s\",\"authority_user_id\":\"u1\",\"updated_at\":\"t1\",\"stop_reason\":null,\"ended_error\":null,\"is_governance\":false,\"agent_suggest_only\":true}]",
  )
  assert_true(ret.length() > 20)
  let pr = project_norn_person_requests_json(
    "[{\"request_ref\":\"r1\",\"channel_id\":\"c1\",\"delivery_message_id\":\"m1\",\"delivered_at\":\"t1\",\"program_id\":\"p1\",\"page_id\":\"pg1\",\"page_name\":\"n\",\"source\":\"s\",\"author_mention\":\"@a:1\",\"request_json\":{}}]",
  )
  assert_true(pr.length() > 20)
  let op = project_norn_open_requests_json(
    "[{\"request_ref\":\"r1\",\"holder\":\"@a\",\"program_id\":\"p1\",\"text\":\"hi\",\"by_iso\":\"t1\",\"held\":true,\"asked\":false},{\"request_ref\":\"r2\",\"held\":false,\"asked\":false}]",
  )
  assert_true(op.length() > 20)
}
