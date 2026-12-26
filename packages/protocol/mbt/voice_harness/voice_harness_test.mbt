///|
fn wrap_v(json_body : String) -> String {
  "{\"v\":" + json_body + "}"
}

///|
test "codex_voice validators and preference parser" {
  assert_true(@voice_harness.is_codex_voice_name("cove"))
  assert_true(@voice_harness.is_codex_voice_name("a0_b-c"))
  assert_false(@voice_harness.is_codex_voice_name(""))
  assert_false(@voice_harness.is_codex_voice_name("BadVoice"))
  assert_false(@voice_harness.is_codex_voice_name("1abc"))
  assert_false(@voice_harness.is_codex_voice_name("a!b"))
  assert_false(
    @voice_harness.is_codex_voice_name("a12345678901234567890123456789012"),
  )

  let req_id = "voice:00000000-0000-4000-8000-000000000001"
  let ses_id = "00000000-0000-4000-8000-000000000002"
  assert_true(@voice_harness.is_codex_voice_request_id(req_id))
  assert_false(
    @voice_harness.is_codex_voice_request_id(
      "logs:00000000-0000-4000-8000-000000000001",
    ),
  )
  assert_false(@voice_harness.is_codex_voice_request_id("voice:short"))
  assert_false(
    @voice_harness.is_codex_voice_request_id(
      "voice:00000000-0000-4000-8000-00000000000Z",
    ),
  )
  assert_true(@voice_harness.is_codex_voice_session_id(ses_id))
  assert_false(@voice_harness.is_codex_voice_session_id("bad"))

  let pref_null = @voice_harness.parse_codex_voice_preference_json(
    wrap_v("{\"voice\":null}"),
  )
  assert_true(pref_null.ok)
  assert_eq(pref_null.value, "{\"voice\":null}")

  let pref_ok = @voice_harness.parse_codex_voice_preference_json(
    wrap_v("{\"voice\":\"juniper\"}"),
  )
  assert_true(pref_ok.ok)
  assert_eq(pref_ok.value, "{\"voice\":\"juniper\"}")

  for bad in [
    "",
    "{bad",
    "[]",
    "{}",
    wrap_v("{\"\\u0000$xm\":\"u\"}"),
    wrap_v("123"),
    wrap_v("{}"),
    wrap_v("{\"voice\":\"\"}"),
    wrap_v("{\"voice\":\"Cove\"}"),
    wrap_v("{\"voice\":123}"),
  ] {
    assert_false(@voice_harness.parse_codex_voice_preference_json(bad).ok)
  }
}

///|
test "codex_voice request parser covers all actions and error branches" {
  let req_id = "voice:00000000-0000-4000-8000-000000000001"
  let ses_id = "00000000-0000-4000-8000-000000000002"
  let id_part = "\"requestId\":\"" + req_id + "\",\"sessionId\":\"" + ses_id + "\""

  // Full start request including special JSON values & escapes inside inputSchema
  let start_res = @voice_harness.parse_codex_voice_request_json(
    wrap_v(
      "{" +
      id_part +
      ",\"action\":\"start\",\"sdpOffer\":\"v=0\\r\\n\",\"voice\":\"marin\",\"instructions\":\"Inst\",\"brainInstructions\":\"Brain\"," +
      "\"initialItems\":[{\"role\":\"developer\",\"text\":\"Outline\"},{\"role\":\"user\",\"text\":\"Hi\"},{\"role\":\"assistant\",\"text\":\"Ok\"}]," +
      "\"dynamicTools\":[{\"name\":\"space_overview\",\"description\":\"Inspect\",\"inputSchema\":{\"type\":\"object\",\"ok\":true,\"no\":false,\"n\":null,\"num\":1.5,\"arr\":[1,{\"\\u0000$xm\":\"u\"},{\"k\":\"\\b\\f\\n\\r\\t\\\"\\\\\\u0001\"}],\"drop\":{\"\\u0000$xm\":\"u\"}}}," +
      "{\"name\":\"tool_two\",\"description\":\"Two\",\"inputSchema\":{\"a\":1}}]}",
    ),
  )
  assert_true(start_res.ok)
  assert_true(start_res.value.contains("\"dynamicTools\":["))

  // Minimal start with empty arrays omitted
  let start_min = @voice_harness.parse_codex_voice_request_json(
    wrap_v(
      "{" +
      id_part +
      ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"initialItems\":[],\"dynamicTools\":[]}",
    ),
  )
  assert_true(start_min.ok)
  assert_false(start_min.value.contains("initialItems"))
  assert_false(start_min.value.contains("dynamicTools"))

  // append_context, append_speech, tool_result, poll_events, list_voices, stop
  assert_true(
    @voice_harness.parse_codex_voice_request_json(
      wrap_v(
        "{" + id_part + ",\"action\":\"append_context\",\"role\":\"user\",\"text\":\"hi\"}",
      ),
    ).ok,
  )
  assert_true(
    @voice_harness.parse_codex_voice_request_json(
      wrap_v("{" + id_part + ",\"action\":\"append_speech\",\"text\":\"hello\"}"),
    ).ok,
  )
  assert_true(
    @voice_harness.parse_codex_voice_request_json(
      wrap_v(
        "{" +
        id_part +
        ",\"action\":\"tool_result\",\"callId\":\"c1\",\"success\":true,\"text\":\"ok\"}",
      ),
    ).ok,
  )
  assert_true(
    @voice_harness.parse_codex_voice_request_json(
      wrap_v(
        "{" +
        id_part +
        ",\"action\":\"tool_result\",\"callId\":\"c2\",\"success\":false,\"text\":\"err\"}",
      ),
    ).ok,
  )
  let poll_default = @voice_harness.parse_codex_voice_request_json(
    wrap_v("{" + id_part + ",\"action\":\"poll_events\"}"),
  )
  assert_true(poll_default.ok)
  assert_true(poll_default.value.contains("\"afterSeq\":0"))
  let poll_null = @voice_harness.parse_codex_voice_request_json(
    wrap_v("{" + id_part + ",\"action\":\"poll_events\",\"afterSeq\":null,\"waitMs\":5000}"),
  )
  assert_true(poll_null.ok)
  assert_true(poll_null.value.contains("\"waitMs\":5000"))
  assert_true(
    @voice_harness.parse_codex_voice_request_json(
      wrap_v("{" + id_part + ",\"action\":\"list_voices\"}"),
    ).ok,
  )
  assert_true(
    @voice_harness.parse_codex_voice_request_json(
      wrap_v("{" + id_part + ",\"action\":\"stop\"}"),
    ).ok,
  )

  // Oversized schema & array limits
  let big_str = String::make(4100, 'x')
  let many_items_buf = StringBuilder()
  many_items_buf.write_char('[')
  for i = 0; i < 33; i = i + 1 {
    if i > 0 {
      many_items_buf.write_char(',')
    }
    many_items_buf.write_string("{\"role\":\"user\",\"text\":\"t\"}")
  }
  many_items_buf.write_char(']')
  let many_tools_buf = StringBuilder()
  many_tools_buf.write_char('[')
  for i = 0; i < 25; i = i + 1 {
    if i > 0 {
      many_tools_buf.write_char(',')
    }
    many_tools_buf.write_string(
      "{\"name\":\"t" + i.to_string() + "\",\"description\":\"d\",\"inputSchema\":{}}",
    )
  }
  many_tools_buf.write_char(']')

  for bad in [
    "",
    wrap_v("123"),
    wrap_v("{\"requestId\":123}"),
    wrap_v("{\"requestId\":\"bad\",\"sessionId\":\"" + ses_id + "\",\"action\":\"stop\"}"),
    wrap_v("{\"requestId\":\"" + req_id + "\",\"sessionId\":123,\"action\":\"stop\"}"),
    wrap_v("{\"requestId\":\"" + req_id + "\",\"sessionId\":\"bad\",\"action\":\"stop\"}"),
    wrap_v("{" + id_part + ",\"action\":123}"),
    wrap_v("{" + id_part + ",\"action\":\"unknown\"}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"   \"}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":123}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"voice\":\"Bad\"}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"instructions\":\" \"}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"brainInstructions\":\" \"}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"initialItems\":123}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"initialItems\":" + many_items_buf.to_string() + "}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"initialItems\":[1]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"initialItems\":[{\"role\":\"sys\",\"text\":\"a\"}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"initialItems\":[{\"role\":1,\"text\":\"a\"}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"initialItems\":[{\"role\":\"user\",\"text\":\"\"}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":1}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":" + many_tools_buf.to_string() + "}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[1]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[{\"name\":1,\"description\":\"d\",\"inputSchema\":{}}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[{\"name\":\"Bad\",\"description\":\"d\",\"inputSchema\":{}}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[{\"name\":\"dup\",\"description\":\"d\",\"inputSchema\":{}},{\"name\":\"dup\",\"description\":\"d\",\"inputSchema\":{}}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[{\"name\":\"ok\",\"description\":\"\",\"inputSchema\":{}}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[{\"name\":\"ok\",\"description\":\"d\"}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[{\"name\":\"ok\",\"description\":\"d\",\"inputSchema\":[]}]}"),
    wrap_v("{" + id_part + ",\"action\":\"start\",\"sdpOffer\":\"v=0\",\"dynamicTools\":[{\"name\":\"ok\",\"description\":\"d\",\"inputSchema\":{\"big\":\"" + big_str + "\"}}]}"),
    wrap_v("{" + id_part + ",\"action\":\"append_context\",\"role\":\"bad\",\"text\":\"hi\"}"),
    wrap_v("{" + id_part + ",\"action\":\"append_context\",\"role\":\"user\",\"text\":\" \"}"),
    wrap_v("{" + id_part + ",\"action\":\"append_speech\",\"text\":\"\"}"),
    wrap_v("{" + id_part + ",\"action\":\"tool_result\",\"callId\":\"c1\",\"success\":\"yes\",\"text\":\"ok\"}"),
    wrap_v("{" + id_part + ",\"action\":\"tool_result\",\"callId\":\"\",\"success\":true,\"text\":\"ok\"}"),
    wrap_v("{" + id_part + ",\"action\":\"tool_result\",\"callId\":\"c1\",\"success\":true,\"text\":\"\"}"),
    wrap_v("{" + id_part + ",\"action\":\"poll_events\",\"afterSeq\":-1}"),
    wrap_v("{" + id_part + ",\"action\":\"poll_events\",\"afterSeq\":1.5}"),
    wrap_v("{" + id_part + ",\"action\":\"poll_events\",\"afterSeq\":\"0\"}"),
    wrap_v("{" + id_part + ",\"action\":\"poll_events\",\"afterSeq\":0,\"waitMs\":20000}"),
  ] {
    assert_false(@voice_harness.parse_codex_voice_request_json(bad).ok)
  }
}

///|
test "codex_voice result parser covers all statuses, events, and errors" {
  let ses_id = "00000000-0000-4000-8000-000000000002"
  let r_ready = @voice_harness.parse_codex_voice_result_json(
    wrap_v(
      "{\"sessionId\":\"" +
      ses_id +
      "\",\"action\":\"start\",\"status\":\"ready\",\"sdpAnswer\":\"v=0\",\"threadId\":\"t1\",\"realtimeSessionId\":\"rt1\"}",
    ),
    true,
    ses_id,
    "start",
  )
  assert_true(r_ready.ok)
  assert_true(r_ready.value.contains("\"realtimeSessionId\":\"rt1\""))

  let r_events = @voice_harness.parse_codex_voice_result_json(
    wrap_v(
      "{\"sessionId\":\"" +
      ses_id +
      "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":7,\"events\":[" +
      "{\"seq\":1,\"kind\":\"user_done\",\"text\":\"u\"}," +
      "{\"seq\":2,\"kind\":\"assistant_done\",\"text\":\"a\"}," +
      "{\"seq\":3,\"kind\":\"delegation\",\"text\":\"d\",\"itemId\":\"i3\"}," +
      "{\"seq\":4,\"kind\":\"tool_call\",\"text\":\"t\",\"itemId\":\"i4\",\"tool\":\"my_tool\"}," +
      "{\"seq\":5,\"kind\":\"reasoning\",\"text\":\"r\"}," +
      "{\"seq\":6,\"kind\":\"error\",\"text\":\"e\"}," +
      "{\"seq\":7,\"kind\":\"closed\",\"text\":\"c\"}]}",
    ),
    false,
    "",
    "",
  )
  assert_true(r_events.ok)
  assert_true(r_events.value.contains("\"tool\":\"my_tool\""))

  let r_voices = @voice_harness.parse_codex_voice_result_json(
    wrap_v(
      "{\"sessionId\":\"" +
      ses_id +
      "\",\"action\":\"list_voices\",\"status\":\"voices\",\"voices\":[\"cove\",\"juniper\",\"cove\"],\"defaultVoice\":\"cove\"}",
    ),
    true,
    ses_id,
    "list_voices",
  )
  assert_true(r_voices.ok)
  assert_true(r_voices.value.contains("\"voices\":[\"cove\",\"juniper\"]"))

  assert_true(
    @voice_harness.parse_codex_voice_result_json(
      wrap_v(
        "{\"sessionId\":\"" + ses_id + "\",\"action\":\"append_context\",\"status\":\"sent\"}",
      ),
      true,
      ses_id,
      "append_context",
    ).ok,
  )
  assert_true(
    @voice_harness.parse_codex_voice_result_json(
      wrap_v(
        "{\"sessionId\":\"" + ses_id + "\",\"action\":\"stop\",\"status\":\"stopped\"}",
      ),
      true,
      ses_id,
      "stop",
    ).ok,
  )
  let r_fail = @voice_harness.parse_codex_voice_result_json(
    wrap_v(
      "{\"sessionId\":\"" +
      ses_id +
      "\",\"action\":\"start\",\"status\":\"failed\",\"error\":\"boom\"}",
    ),
    true,
    ses_id,
    "start",
  )
  assert_true(r_fail.ok)
  assert_true(r_fail.value.contains("\"error\":\"boom\""))

  // Build oversized events & voice catalogs
  let many_ev = StringBuilder()
  many_ev.write_char('[')
  for i = 0; i < 33; i = i + 1 {
    if i > 0 {
      many_ev.write_char(',')
    }
    many_ev.write_string("{\"seq\":1,\"kind\":\"closed\",\"text\":\"c\"}")
  }
  many_ev.write_char(']')
  let many_v = StringBuilder()
  many_v.write_char('[')
  for i = 0; i < 65; i = i + 1 {
    if i > 0 {
      many_v.write_char(',')
    }
    many_v.write_string("\"cove\"")
  }
  many_v.write_char(']')

  // Mismatch expected
  assert_false(
    @voice_harness.parse_codex_voice_result_json(
      wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"stop\",\"status\":\"stopped\"}"),
      true,
      ses_id,
      "start",
    ).ok,
  )

  for bad in [
    "",
    wrap_v("123"),
    wrap_v("{\"sessionId\":123}"),
    wrap_v("{\"sessionId\":\"bad\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":1}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"bad\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"stop\",\"status\":1}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"stop\",\"status\":\"bad\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"start\",\"status\":\"ready\",\"sdpAnswer\":\"\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"start\",\"status\":\"ready\",\"sdpAnswer\":\"v=0\",\"threadId\":\"\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"start\",\"status\":\"ready\",\"sdpAnswer\":\"v=0\",\"realtimeSessionId\":\"\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":123}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":" + many_ev.to_string() + "}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[1]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[{\"seq\":1,\"kind\":1,\"text\":\"x\"}]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[{\"seq\":1,\"kind\":\"bad\",\"text\":\"x\"}]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[{\"seq\":-1,\"kind\":\"closed\",\"text\":\"x\"}]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[{\"seq\":1,\"kind\":\"closed\",\"text\":\"\"}]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[{\"seq\":1,\"kind\":\"closed\",\"text\":\"x\",\"itemId\":\"\"}]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[{\"seq\":1,\"kind\":\"closed\",\"text\":\"x\",\"tool\":\"Bad\"}]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"nextSeq\":0,\"events\":[{\"seq\":1,\"kind\":\"closed\",\"text\":\"x\",\"tool\":1}]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\",\"events\":[],\"nextSeq\":-1}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"list_voices\",\"status\":\"voices\",\"voices\":123}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"list_voices\",\"status\":\"voices\",\"voices\":" + many_v.to_string() + "}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"list_voices\",\"status\":\"voices\",\"voices\":[\"Bad\"]}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"list_voices\",\"status\":\"voices\",\"voices\":[],\"defaultVoice\":\"Bad\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"start\",\"status\":\"failed\",\"error\":\"\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"start\",\"status\":\"ready\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"stop\",\"status\":\"sent\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"poll_events\",\"status\":\"events\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"list_voices\",\"status\":\"voices\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"start\",\"status\":\"stopped\"}"),
    wrap_v("{\"sessionId\":\"" + ses_id + "\",\"action\":\"start\",\"status\":\"failed\"}"),
  ] {
    assert_false(@voice_harness.parse_codex_voice_result_json(bad, false, "", "").ok)
  }
}

///|
test "voice_handoff parsers and streaming final body projection" {
  let uuid = "22222222-2222-4222-8222-222222222222"
  assert_true(@voice_harness.is_voice_handoff_id(uuid))
  assert_false(@voice_harness.is_voice_handoff_id("short"))
  assert_false(
    @voice_harness.is_voice_handoff_id("22222222x2222-4222-8222-222222222222"),
  )
  assert_false(
    @voice_harness.is_voice_handoff_id("22222222-2222-4222-8222-22222222222G"),
  )

  let h_ok = @voice_harness.parse_voice_handoff_json(
    wrap_v(
      "{\"callId\":\"c:1._-\",\"voiceBlockId\":\"vb-1\",\"previousHandoffId\":\"" +
      uuid +
      "\",\"surface\":{\"kind\":\"channel\",\"id\":\"ch-1\"}}",
    ),
  )
  assert_true(h_ok is Some(_))
  assert_true(
    @voice_harness.parse_voice_handoff_json(
      wrap_v(
        "{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"surface\":{\"kind\":\"page\",\"id\":\"p1\"}}",
      ),
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.parse_voice_handoff_json(
      wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\"}"),
    )
    is Some(_),
  )
  for bad in [
    "",
    wrap_v("123"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"extra\":1}"),
    wrap_v("{\"callId\":\"\",\"voiceBlockId\":\"vb1\"}"),
    wrap_v("{\"callId\":1,\"voiceBlockId\":\"vb1\"}"),
    wrap_v("{\"callId\":\"bad space\",\"voiceBlockId\":\"vb1\"}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":1}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"\"}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"previousHandoffId\":\"bad\"}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"previousHandoffId\":1}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"surface\":1}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"surface\":{\"kind\":\"page\"}}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"surface\":{\"kind\":\"other\",\"id\":\"p1\"}}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"surface\":{\"kind\":1,\"id\":\"p1\"}}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"surface\":{\"kind\":\"page\",\"id\":\"\"}}"),
    wrap_v("{\"callId\":\"c1\",\"voiceBlockId\":\"vb1\",\"surface\":{\"kind\":\"page\",\"id\":1}}"),
  ] {
    assert_true(@voice_harness.parse_voice_handoff_json(bad) is None)
  }

  let a_ok = @voice_harness.parse_voice_action_json(
    wrap_v(
      "{\"kind\":\"end_call\",\"callId\":\"c1\",\"handoffId\":\"" + uuid + "\"}",
    ),
  )
  assert_true(a_ok is Some(_))
  for bad in [
    "",
    wrap_v("1"),
    wrap_v("{\"kind\":\"end_call\",\"callId\":\"c1\"}"),
    wrap_v("{\"kind\":\"other\",\"callId\":\"c1\",\"handoffId\":\"" + uuid + "\"}"),
    wrap_v("{\"kind\":\"end_call\",\"callId\":\"\",\"handoffId\":\"" + uuid + "\"}"),
    wrap_v("{\"kind\":\"end_call\",\"callId\":1,\"handoffId\":\"" + uuid + "\"}"),
    wrap_v("{\"kind\":\"end_call\",\"callId\":\"c1\",\"handoffId\":\"bad\"}"),
    wrap_v("{\"kind\":\"end_call\",\"callId\":\"c1\",\"handoffId\":1}"),
  ] {
    assert_true(@voice_harness.parse_voice_action_json(bad) is None)
  }

  // Streaming projection: full prefix sweep with escapes & surrogate pairs
  let action = "{\"kind\":\"end_call\",\"callId\":\"11111111-1111-4111-8111-111111111111\",\"handoffId\":\"" +
    uuid +
    "\"}"
  let full1 = "{\"voiceAction\":" + action + ",\"goodbye\":\"hi \\\"\\\\\\/ \\ud83d\\udc4b \\t\\r\\n\"}"
  for i = 1; i <= full1.length(); i = i + 1 {
    let pref = full1.unsafe_substring(start=0, end=i)
    let res = @voice_harness.project_streaming_voice_final_body(pref)
    assert_true(res.kind != "passthrough")
  }
  let full2 = "{\n  \"goodbye\": \"好的👋\",\n  \"voiceAction\": " + action + "\n}"
  for i = 1; i <= full2.length(); i = i + 1 {
    let pref = full2.unsafe_substring(start=0, end=i)
    let res = @voice_harness.project_streaming_voice_final_body(pref)
    assert_true(res.kind != "passthrough")
  }

  // Partial trailing high surrogate is stripped without failing
  let partial_hi = @voice_harness.project_streaming_voice_final_body(
    "{\"goodbye\":\"bye\\ud83d",
  )
  assert_eq(partial_hi.kind, "goodbye")
  assert_eq(partial_hi.text, Some("bye"))

  // Partial unicode escape in key/value and partial backslash
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"goodbye\":\"hi\\").kind,
    "goodbye",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"goodbye\":\"hi\\u12").kind,
    "goodbye",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"voiceAction\":").kind,
    "suppressed",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"voiceAction\":{")
      .kind,
    "suppressed",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{").kind,
    "suppressed",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"g").kind,
    "suppressed",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"goodbye\":\"   ").kind,
    "suppressed",
  )

  // Passthrough / invalid edge cases
  let too_long = String::make(601, 'a')
  let long_bye = String::make(81, 'x')
  let long_ref = String::make(129, 'a')
  let long_uuid = String::make(37, 'a')
  for bad in [
    "",
    too_long,
    "hello",
    "{}",
    "{1}",
    "{\"\\x\":\"a\"}",
    "{\"\\uZZZZ\":\"a\"}",
    "{\"\\u1Z",
    "{\"中\":\"a\"}",
    "{\"中",
    "{\"unknown\":1}",
    "{\"goodbye\":\"a\",\"goodbye\":\"b\"}",
    "{\"goodbye\" \"a\"}",
    "{\"goodbye\":\"\u0007\"}",
    "{\"goodbye\":\"a\\b\"}",
    "{\"goodbye\":\"a\\f\"}",
    "{\"goodbye\":\"a\\x\"}",
    "{\"goodbye\":\"a\\u00AD\"}",
    "{\"goodbye\":\"a\\uE000\"}",
    "{\"goodbye\":\"a\\ud83d\"}",
    "{\"goodbye\":\"a\\udc4b\"}",
    "{\"goodbye\":\"a\\ud83dx\"}",
    "{\"goodbye\":\"a\\udb80\\udc00\"}",
    "{\"goodbye\":\"a\\ud834\\udd73\"}",
    "{\"goodbye\":\"@all\"}",
    "{\"goodbye\":\"" + long_bye + "\"}",
    "{\"goodbye\":\"   \"}",
    "{\"goodbye\":\"ok\"}",
    "{\"goodbye\":\"ok\",}",
    "{\"goodbye\":\"ok\";}",
    "{\"goodbye\":\"ok\",\"voiceAction\":1}",
    "{\"voiceAction\":{}}",
    "{\"voiceAction\":{\"kind\":\"other\"}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"中\"}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"bad space\"}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"" + long_ref + "",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\",\"handoffId\":\"Z\"}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\",\"handoffId\":\"" + long_uuid + "",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\",\"handoffId\":\"bad\"}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\",\"handoffId\":\"" + uuid + "\",}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\",\"handoffId\":\"" + uuid + "\";}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\"}}",
    "{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":1}}",
    "{\"voiceAction\":" + action + ",\"goodbye\":\"bye\",\"extra\":1}",
    "{\"voiceAction\":" + action + ",\"goodbye\":\"bye\"} trailing",
  ] {
    assert_eq(
      @voice_harness.project_streaming_voice_final_body(bad).kind,
      "passthrough",
    )
  }
}

///|
test "voice_block metadata, transcript parsing, duration, summary, placement" {
  let meta = @voice_harness.normalize_voice_block_metadata_json(
    wrap_v(
      "{\"callId\":\"  call\\n1  \",\"mode\":\"channel\",\"segmentIndex\":2,\"startedAt\":\"2026-12-18T18:00:00.000Z\",\"sealedAt\":\"2026-12-18T18:05:00Z\",\"anchorMessageId\":\"m1\",\"participantName\":\"Daniel\"}",
    ),
  )
  assert_true(meta is Some(_))
  let meta_trunc = @voice_harness.normalize_voice_block_metadata_json(
    wrap_v(
      "{\"callId\":\"" +
      String::make(130, 'a') +
      "\",\"mode\":\"other\",\"segmentIndex\":0,\"startedAt\":\"2026-12-18T18:00:00+08:00\",\"sealedAt\":\"bad\",\"anchorMessageId\":\"" +
      String::make(165, 'b') +
      "\",\"participantName\":\"😀" +
      String::make(85, 'c') +
      "\"}",
    ),
  )
  assert_true(meta_trunc is Some(_))
  for bad in [
    "",
    wrap_v("1"),
    wrap_v("{\"callId\":\"\",\"startedAt\":\"2026-12-18T18:00:00Z\"}"),
    wrap_v("{\"callId\":1,\"startedAt\":\"2026-12-18T18:00:00Z\"}"),
    wrap_v("{\"callId\":\"c1\",\"startedAt\":\"bad\"}"),
    wrap_v("{\"callId\":\"c1\"}"),
  ] {
    assert_true(@voice_harness.normalize_voice_block_metadata_json(bad) is None)
  }

  assert_true(
    @voice_harness.is_voice_transcript_block_json(
      true,
      "  **Voice transcript**",
      "",
    ),
  )
  assert_true(
    @voice_harness.is_voice_transcript_block_json(
      true,
      "**Voice transcript**\r\n- **You**: hi",
      "",
    ),
  )
  assert_true(
    @voice_harness.is_voice_transcript_block_json(
      false,
      "",
      wrap_v("{\"callId\":\"c1\",\"startedAt\":\"2026-12-18T18:00:00Z\"}"),
    ),
  )
  assert_false(
    @voice_harness.is_voice_transcript_block_json(true, "regular", ""),
  )
  assert_false(@voice_harness.is_voice_transcript_block_json(false, "", ""))

  assert_true(
    @voice_harness.parse_voice_transcript_block_json(true, "nope", "") is None,
  )
  let parsed = @voice_harness.parse_voice_transcript_block_json(
    true,
    "**Voice transcript**\r\n\r\n- _… Earlier Turns Omitted_\r\n- **You**: first\r\n- **Assistant**: reply\r\ncontinued\r\n- **Voice**:   \r\n- **Bad\r\n- **NoColon** x\r\n- **WithCR**: a\rb",
    wrap_v("{\"callId\":\"c1\",\"startedAt\":\"2026-12-18T18:00:00Z\"}"),
  )
  assert_true(parsed is Some(_))
  assert_true(
    @voice_harness.parse_voice_transcript_block_json(
      false,
      "",
      wrap_v("{\"callId\":\"c1\",\"startedAt\":\"2026-12-18T18:00:00Z\"}"),
    )
    is Some(_),
  )

  assert_eq(@voice_harness.format_voice_duration(0.0 / 0.0), "0s")
  assert_eq(@voice_harness.format_voice_duration(-5000.0), "0s")
  assert_eq(@voice_harness.format_voice_duration(42000.0), "42s")
  assert_eq(@voice_harness.format_voice_duration(60000.0), "1m")
  assert_eq(@voice_harness.format_voice_duration(85000.0), "1m 25s")
  assert_eq(@voice_harness.format_voice_duration(3600000.0), "1h")
  assert_eq(@voice_harness.format_voice_duration(3720000.0), "1h 02m")

  assert_eq(
    @voice_harness.derive_voice_block_summary_core(
      ["assistant", "user"],
      ["hi", "hello world"],
      true,
      2,
      true,
      85000.0,
      96,
    ),
    "Part 2 · hello world · 1m 25s",
  )
  assert_eq(
    @voice_harness.derive_voice_block_summary_core(
      ["assistant"],
      ["only bot"],
      false,
      0,
      false,
      0.0,
      96,
    ),
    "only bot · 1 turn",
  )
  assert_eq(
    @voice_harness.derive_voice_block_summary_core(
      ["user", "assistant"],
      ["   ", "\u0007"],
      false,
      0,
      true,
      1000.0,
      96,
    ),
    "Voice transcript · 2 turns",
  )
  assert_eq(
    @voice_harness.derive_voice_block_summary_core(
      [],
      [],
      false,
      0,
      false,
      0.0,
      1,
    ),
    "Voice transcript",
  )

  // Placement decisions
  let d1 = @voice_harness.decide_voice_block_placement_core(
    false,
    "",
    0,
    0.0,
    None,
    false,
    Some(" a1 "),
    1000.0,
    180000.0,
  )
  assert_eq(d1.action, "create_new")
  assert_eq(d1.underMessageId, Some("a1"))

  let d2 = @voice_harness.decide_voice_block_placement_core(
    true,
    "m1",
    1,
    1000.0,
    Some("a1"),
    false,
    Some("a2"),
    2000.0,
    180000.0,
  )
  assert_eq(d2.reason, Some("anchor_changed"))

  let d3 = @voice_harness.decide_voice_block_placement_core(
    true,
    "m1",
    1,
    1000.0,
    None,
    true,
    Some(" "),
    2000.0,
    180000.0,
  )
  assert_eq(d3.reason, Some("external_write"))

  let d4 = @voice_harness.decide_voice_block_placement_core(
    true,
    "m1",
    1,
    1000.0,
    Some(" "),
    false,
    None,
    200000.0,
    180000.0,
  )
  assert_eq(d4.reason, Some("silence_gap"))

  let d5 = @voice_harness.decide_voice_block_placement_core(
    true,
    "m1",
    1,
    1000.0,
    Some("a1"),
    false,
    Some("a1"),
    5000.0,
    180000.0,
  )
  assert_eq(d5.action, "update_in_place")
}

///|
test "harness_management inventory, actions, versions, and commands" {
  let t0 = @voice_harness.harness_item_observed_at_core(
    "2026-09-30T12:00:00Z",
    None,
  )
  let t1 = @voice_harness.harness_item_observed_at_core(
    "2026-09-30T12:00:00Z",
    Some("2026-09-30T12:05:00Z"),
  )
  assert_true(t1 > t0)
  assert_eq(
    @voice_harness.harness_item_observed_at_core(
      "2026-09-30T12:00:00Z",
      Some("2026-09-30T11:00:00Z"),
    ),
    t0,
  )
  assert_eq(
    @voice_harness.harness_item_observed_at_core(
      "2026-09-30T12:00:00Z",
      Some("bad"),
    ),
    t0,
  )
  assert_true(
    @voice_harness.harness_item_observed_at_core("bad", None).is_nan(),
  )

  // Rich valid inventory with opencode modelIds, loginDetail, shielded surrogate, observedAt, quotaSignIn
  let inv_ok = @voice_harness.parse_harness_inventory_json(
    wrap_v(
      "{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00.123456Z\",\"items\":[" +
      "{\"id\":\"opencode\",\"installed\":true,\"path\":\"/bin/oc\",\"version\":\"2.1.0\",\"latestVersion\":\"2.2.0\",\"probeStatus\":\"ok\",\"autoUpdate\":\"enabled\",\"login\":\"signed_in\",\"loginAccount\":\"dev@x.com\",\"quotaAccess\":\"granted\",\"quotaSignIn\":\"expired\",\"observedAt\":\"2026-09-30T12:05:00.5Z\",\"modelIds\":[\"p/m:v1\",\"p/sub/m+1\"]}," +
      "{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0.0\",\"probeStatus\":\"ok\",\"login\":\"signed_out\",\"loginAccount\":\"drop@x.com\",\"loginDetail\":\"Sign in \\u0000\\uE03D\\nnow\",\"quotaAccess\":\"not_granted\",\"quotaSignIn\":\"expired\",\"observedAt\":\"bad\"}," +
      "{\"id\":\"claude\",\"installed\":false,\"probeStatus\":\"missing\",\"login\":\"unknown\",\"loginDetail\":\"   \",\"quotaAccess\":\"probes_off\"}]}",
    ),
    true,
  )
  assert_true(inv_ok is Some(_))
  match inv_ok {
    Some(s) => {
      assert_true(s.contains("\"quotaSignIn\":\"expired\""))
      assert_true(s.contains("Sign in \uFFFD now"))
      assert_false(s.contains("drop@x.com"))
    }
    None => ()
  }

  // Surrogate pair boundary slicing in loginDetail (299 ASCII + emoji -> 299)
  let long_detail = String::make(299, 'x') + "🔑"
  let inv_slice = @voice_harness.parse_harness_inventory_json(
    wrap_v(
      "{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00Z\",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"login\":\"signed_out\",\"loginDetail\":\"" +
      long_detail +
      "\"}]}",
    ),
    false,
  )
  assert_true(inv_slice is Some(_))

  // Invalid inventories
  let base_ts = "\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00Z\""
  for bad in [
    "",
    wrap_v("1"),
    wrap_v("{\"schemaVersion\":2,\"capturedAt\":\"2026-09-30T12:00:00Z\",\"items\":[]}"),
    wrap_v("{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30\",\"items\":[]}"),
    wrap_v("{\"schemaVersion\":1,\"capturedAt\":\"2026-02-30T12:00:00Z\",\"items\":[]}"),
    wrap_v("{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00.Z\",\"items\":[]}"),
    wrap_v("{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00.1234567890Z\",\"items\":[]}"),
    wrap_v("{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00.1aZ\",\"items\":[]}"),
    wrap_v("{" + base_ts + ",\"items\":1}"),
    wrap_v("{" + base_ts + ",\"items\":[1]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"Bad\",\"installed\":false,\"probeStatus\":\"missing\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\"},{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":1,\"probeStatus\":\"missing\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"bad\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\",\"autoUpdate\":\"bad\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\",\"login\":\"bad\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\",\"quotaAccess\":\"bad\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"path\":\"\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1\\n2\",\"probeStatus\":\"ok\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"latestVersion\":1}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"loginAccount\":\"\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"loginDetail\":123}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"loginDetail\":\"" + String::make(2049, 'x') + "\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":false,\"path\":\"/a\",\"probeStatus\":\"missing\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"probeStatus\":\"ok\"}]}"),
    wrap_v("{" + base_ts + ",\"items\":[{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"missing\"}]}"),
  ] {
    assert_true(@voice_harness.parse_harness_inventory_json(bad, false) is None)
  }

  // OpenCode malformed modelIds are dropped without failing the whole inventory
  for bad_mids in [
    "123",
    "[\"/m\"]",
    "[\"p/\"]",
    "[\"p/bad space\"]",
    "[\"bad!/m\"]",
    "[123]",
  ] {
    let res = @voice_harness.parse_harness_inventory_json(
      wrap_v(
        "{" +
        base_ts +
        ",\"items\":[{\"id\":\"opencode\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"modelIds\":" +
        bad_mids +
        "}]}",
      ),
      false,
    )
    assert_true(res is Some(_))
    match res {
      Some(s) => assert_false(s.contains("modelIds"))
      None => ()
    }
  }

  // Login code & action request
  assert_true(@voice_harness.valid_harness_login_code("abc#123"))
  assert_false(@voice_harness.valid_harness_login_code("   "))
  assert_false(@voice_harness.valid_harness_login_code("a\nb"))
  assert_false(@voice_harness.valid_harness_login_code(String::make(2049, 'x')))

  let h_req = "harness:00000000-0000-4000-8000-000000000000"
  assert_true(
    @voice_harness.parse_harness_action_request_json(
      wrap_v(
        "{\"requestId\":\"" +
        h_req +
        "\",\"presetId\":\"claude\",\"action\":\"login_finish\",\"code\":\"abc\"}",
      ),
    ).ok,
  )
  for action in [
    "install", "update", "uninstall", "auto_update_on", "auto_update_off", "refresh",
    "release", "login_start", "login_start_account", "login_cancel", "logout", "check",
    "quota_access_on", "quota_access_off", "quota_reset",
  ] {
    assert_true(
      @voice_harness.parse_harness_action_request_json(
        wrap_v(
          "{\"requestId\":\"" +
          h_req +
          "\",\"presetId\":\"codex\",\"action\":\"" +
          action +
          "\"}",
        ),
      ).ok,
    )
  }
  for bad in [
    "",
    wrap_v("1"),
    wrap_v("{\"requestId\":\"bad\",\"presetId\":\"codex\",\"action\":\"update\"}"),
    wrap_v("{\"requestId\":\"" + h_req + "\",\"presetId\":\"Bad\",\"action\":\"update\"}"),
    wrap_v("{\"requestId\":\"" + h_req + "\",\"presetId\":\"codex\",\"action\":\"purge\"}"),
    wrap_v("{\"requestId\":\"" + h_req + "\",\"presetId\":\"codex\",\"action\":\"update\",\"code\":\"abc\"}"),
    wrap_v("{\"requestId\":\"" + h_req + "\",\"presetId\":\"codex\",\"action\":\"login_finish\",\"code\":1}"),
  ] {
    assert_false(@voice_harness.parse_harness_action_request_json(bad).ok)
  }

  // Output tail & action result
  assert_eq(@voice_harness.harness_output_tail("ok\u001b[0m\t\n"), "ok[0m\t\n")
  assert_eq(
    @voice_harness.harness_output_tail(String::make(5000, 'a')).length(),
    4096,
  )

  assert_true(
    @voice_harness.parse_harness_action_result_json(
      wrap_v(
        "{\"presetId\":\"codex\",\"action\":\"refresh\",\"status\":\"succeeded\",\"exitCode\":0,\"outputTail\":\"done\\n\",\"item\":{\"id\":\"codex\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\"},\"inventory\":{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00Z\",\"items\":[]}}",
      ),
      "codex",
      "refresh",
      false,
    ).ok,
  )
  assert_true(
    @voice_harness.parse_harness_action_result_json(
      wrap_v(
        "{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"awaiting_user\",\"flow\":\"device_code\",\"verificationUri\":\"https://auth.example.com/device\",\"userCode\":\"AB-12\"}}",
      ),
      "codex",
      "login_start",
      false,
    ).ok,
  )
  assert_true(
    @voice_harness.parse_harness_action_result_json(
      wrap_v(
        "{\"presetId\":\"codex\",\"action\":\"login_cancel\",\"status\":\"failed\",\"login\":{\"state\":\"cancelled\",\"flow\":\"url_paste_code\"}}",
      ),
      "codex",
      "login_cancel",
      false,
    ).ok,
  )
  for bad_res in [
    ("", "codex", "update"),
    (wrap_v("1"), "codex", "update"),
    (wrap_v("{\"presetId\":\"other\",\"action\":\"update\",\"status\":\"succeeded\"}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"install\",\"status\":\"succeeded\"}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"done\"}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"succeeded\",\"exitCode\":1.5}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"succeeded\",\"outputTail\":1}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"succeeded\",\"outputTail\":\"" + String::make(4097, 'x') + "\"}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"succeeded\",\"item\":{\"id\":\"other\",\"installed\":false,\"probeStatus\":\"missing\"}}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"succeeded\",\"item\":1}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"succeeded\",\"inventory\":{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00Z\",\"items\":[]}}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"refresh\",\"status\":\"succeeded\",\"inventory\":1}"), "codex", "refresh"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":\"succeeded\",\"login\":{\"state\":\"signed_in\"}}"), "codex", "update"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":1}"), "codex", "login_start"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"bad\"}}"), "codex", "login_start"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"signed_in\",\"flow\":\"bad\"}}"), "codex", "login_start"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"awaiting_user\",\"verificationUri\":\"http://x\"}}"), "codex", "login_start"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"awaiting_user\",\"verificationUri\":\"https://a b\"}}"), "codex", "login_start"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"awaiting_user\",\"verificationUri\":\"https://a\",\"userCode\":\"\"}}"), "codex", "login_start"),
    (wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"awaiting_user\"}}"), "codex", "login_start"),
  ] {
    assert_false(
      @voice_harness.parse_harness_action_result_json(
        bad_res.0,
        bad_res.1,
        bad_res.2,
        false,
      ).ok,
    )
  }

  // harness_action_available_core
  for action in [
    "refresh", "check", "install", "update", "release", "uninstall", "login_start",
    "login_start_account", "login_finish", "login_cancel", "logout", "quota_access_on",
    "quota_access_off", "quota_reset", "auto_update_on", "auto_update_off",
  ] {
    assert_true(
      @voice_harness.harness_action_available_core(
        true,
        true,
        true,
        true,
        true,
        true,
        "sign_in_grant",
        true,
        "manual",
        false,
        action,
      ),
    )
  }
  assert_false(
    @voice_harness.harness_action_available_core(
      false,
      false,
      false,
      false,
      false,
      false,
      "",
      false,
      "automatic",
      false,
      "unknown",
    ),
  )
  // An update recipe is enough for the switch, including when upstream is
  // automatic and publishes no control. No recipe and no control is not.
  // Unsupported never grows a switch.
  assert_true(
    @voice_harness.harness_action_available_core(
      false, true, false, false, false, false, "", false, "automatic", false,
      "auto_update_on",
    ),
  )
  assert_true(
    @voice_harness.harness_action_available_core(
      false, true, false, false, false, false, "", false, "automatic", false,
      "auto_update_off",
    ),
  )
  assert_false(
    @voice_harness.harness_action_available_core(
      false, false, false, false, false, false, "", false, "unknown", false,
      "auto_update_on",
    ),
  )
  assert_false(
    @voice_harness.harness_action_available_core(
      true, true, true, false, false, false, "", true, "unsupported", true,
      "auto_update_on",
    ),
  )

  // Version comparison, tooOld, displayVersion, command label/line
  assert_eq(@voice_harness.compare_harness_versions("v1.2.3", "1.2.3"), Some(0))
  assert_eq(@voice_harness.compare_harness_versions("1.2", "1.2.1"), Some(-1))
  assert_eq(@voice_harness.compare_harness_versions("2.1.302", "2.1.4"), Some(1))
  assert_eq(@voice_harness.compare_harness_versions("abc", "1.0.0"), None)
  assert_eq(@voice_harness.compare_harness_versions("1.0.0", ""), None)
  assert_true(
    @voice_harness.harness_too_old_core("Cursor CLI", "2026.01.01", "2025.09.12-4852336")
    is Some(_),
  )
  assert_true(
    @voice_harness.harness_too_old_core("Cursor CLI", "2026.01.01", "") is None,
  )
  assert_true(
    @voice_harness.harness_too_old_core("Cursor CLI", "2026.01.01", "2026.01.01")
    is None,
  )
  assert_eq(
    @voice_harness.harness_display_version("2025.09.12-4852336"),
    "2025.09.12",
  )
  assert_eq(@voice_harness.harness_display_version("1.2.3-abc"), "1.2.3-abc")
  assert_eq(
    @voice_harness.harness_too_old_sentence_core(
      "Cursor CLI",
      "2025.09.12-4852336",
      "2026.01.01",
      Some("Laptop"),
    ),
    "Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later.",
  )
  assert_eq(
    @voice_harness.harness_too_old_sentence_core(
      "Cursor CLI",
      "2025.09.12",
      "2026.01.01",
      None,
    ),
    "Cursor CLI is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later.",
  )
  assert_eq(
    @voice_harness.harness_command_label_core("npm", ["install", "a b", "c'd"]),
    "npm install \"a b\" \"c'd\"",
  )
  assert_eq(
    @voice_harness.harness_command_line_core("bash", ["-c", "echo hi"]),
    "echo hi",
  )
  assert_eq(
    @voice_harness.harness_command_line_core(
      "powershell",
      ["-NoProfile", "-Command", "irm x"],
    ),
    "irm x",
  )
  assert_eq(
    @voice_harness.harness_command_line_core("powershell", ["-Command"]),
    "powershell -Command",
  )
  assert_eq(
    @voice_harness.harness_command_line_core("agent", ["update"]),
    "agent update",
  )
}

///|
test "invocation_failure rejections, notices, detail parsers, and linear O(n) guard" {
  assert_true(@voice_harness.is_mention_only_rejection_core("launch_not_requested"))
  assert_false(@voice_harness.is_mention_only_rejection_core("other"))
  assert_true(
    @voice_harness.is_launch_hint_rejection_core(
      "registration_machine_ambiguous",
    ),
  )
  assert_false(@voice_harness.is_launch_hint_rejection_core("other"))
  assert_true(
    @voice_harness.preparation_rejection_messages_json().contains(
      "\"registration_daemon_offline\":",
    ),
  )

  // Decision answer failures (all 10 issues)
  for issue in [
    "answers_missing", "answer_missing", "choice_missing", "choice_not_offered",
    "distribution_missing", "distribution_mismatch", "distribution_invalid", "choice_distribution_conflict",
    "unexpected_answer", "score_invalid",
  ] {
    let parsed = @voice_harness.parse_decision_answer_failure_json(
      wrap_v("{\"issue\":\"" + issue + "\",\"questionKey\":\"k1\"}"),
    )
    assert_true(parsed is Some(_))
    assert_true(
      @voice_harness.preparation_rejection_message_json(
        "routing_parameter_invalid_answer",
        true,
        wrap_v("{\"issue\":\"" + issue + "\"}"),
      )
      is Some(_),
    )
  }
  assert_true(
    @voice_harness.parse_decision_answer_failure_json(
      wrap_v("{\"issue\":\"bad\"}"),
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_decision_answer_failure_json(
      wrap_v("{\"issue\":\"answer_missing\",\"questionKey\":\"1bad\"}"),
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_decision_answer_failure_json(
      wrap_v("{\"issue\":\"answer_missing\",\"questionKey\":\"bad!\"}"),
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_decision_answer_failure_json("") is None,
  )

  // TooOld, SignedOut, OfflineMachines, QuotaExhausted, MachineAgents
  let too_old_json = wrap_v(
    "{\"program\":\"Cursor CLI\",\"version\":\"2025.09.12-4852336\",\"minimumVersion\":\"2026.01.01\",\"machineName\":\"Laptop\",\"update\":\"cursor-agent update\"}",
  )
  assert_true(@voice_harness.parse_harness_too_old_json(too_old_json) is Some(_))
  assert_true(
    @voice_harness.parse_harness_too_old_json(
      wrap_v("{\"program\":\"P\",\"version\":\"1\",\"minimumVersion\":\"2\",\"machineName\":\"\"}"),
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_harness_too_old_json(
      wrap_v("{\"program\":\"P\",\"version\":\"1\",\"minimumVersion\":\"2\",\"update\":\"\"}"),
    )
    is None,
  )
  assert_true(@voice_harness.parse_harness_too_old_json("") is None)

  let signed_out_json = wrap_v(
    "{\"harness\":\"codex\",\"program\":\"Codex\",\"machineId\":\"m1\",\"machineName\":\"mac-mini\"}",
  )
  assert_true(
    @voice_harness.parse_harness_signed_out_json(signed_out_json) is Some(_),
  )
  assert_true(
    @voice_harness.parse_harness_signed_out_json(
      wrap_v("{\"harness\":\"Bad\",\"program\":\"P\",\"machineId\":\"m1\"}"),
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_harness_signed_out_json(
      wrap_v("{\"harness\":\"codex\",\"program\":\"P\",\"machineId\":\"m1\",\"machineName\":\"\"}"),
    )
    is None,
  )
  assert_true(@voice_harness.parse_harness_signed_out_json("") is None)

  assert_true(
    @voice_harness.parse_offline_machines_json(
      wrap_v("[{\"machineId\":\"m1\",\"machineName\":\"Laptop\"},{\"machineId\":\"m2\"}]"),
    )
    is Some(_),
  )
  assert_true(@voice_harness.parse_offline_machines_json(wrap_v("[]")) is None)
  assert_true(
    @voice_harness.parse_offline_machines_json(wrap_v("[{\"machineId\":\"\"}]"))
    is None,
  )
  assert_true(
    @voice_harness.parse_offline_machines_json(
      wrap_v("[{\"machineId\":\"m1\",\"machineName\":\"\"}]"),
    )
    is None,
  )

  let quota_json = wrap_v(
    "{\"model\":\"Fable 5.2\",\"resetsAt\":\"2026-11-19T08:00:00.000Z\"}",
  )
  assert_true(@voice_harness.parse_quota_exhausted_json(quota_json) is Some(_))
  assert_true(
    @voice_harness.parse_quota_exhausted_json(
      wrap_v("{\"model\":\"Fable\",\"resetsAt\":\"soon\"}"),
    )
    is None,
  )

  let agents_json = wrap_v(
    "{\"machineName\":\"Laptop\",\"harnesses\":[\"codex\",\"cursor\",\"grok\"]}",
  )
  assert_true(@voice_harness.parse_machine_agents_json(agents_json) is Some(_))
  assert_true(
    @voice_harness.parse_machine_agents_json(
      wrap_v("{\"machineName\":\"Laptop\",\"harnesses\":[\"Bad\"]}"),
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_machine_agents_json(
      wrap_v("{\"machineName\":\"Laptop\",\"harnesses\":[1]}"),
    )
    is None,
  )

  // daemon_offline_refusal & launch_refusal
  let blocked = wrap_v(
    "[{\"machineId\":\"m1\",\"machineName\":\"Laptop\",\"reason\":\"daemon_offline\"}," +
    "{\"machineId\":\"m1\",\"machineName\":\"Laptop\",\"reason\":\"daemon_offline\"}," +
    "{\"machineId\":\"m2\",\"machineName\":\"Mac\",\"reason\":\"harness_outdated\",\"tooOld\":{\"program\":\"Codex\",\"version\":\"0.1\",\"minimumVersion\":\"0.2\"}}]",
  )
  assert_true(
    @voice_harness.daemon_offline_refusal_json(blocked).contains("\"machineId\":\"m1\""),
  )
  assert_true(
    @voice_harness.launch_refusal_json(
      "registration_not_found",
      None,
      blocked,
    ).contains("registration_harness_outdated"),
  )
  assert_true(
    @voice_harness.launch_refusal_json(
      "registration_machine_unavailable",
      Some("Laptop"),
      blocked,
    ).contains("registration_daemon_offline"),
  )
  assert_true(
    @voice_harness.launch_refusal_json(
      "registration_machine_unavailable",
      Some("Other"),
      blocked,
    ).contains("registration_machine_unavailable"),
  )
  assert_true(
    @voice_harness.launch_refusal_json(
      "registration_harness_unavailable",
      Some("Laptop"),
      blocked,
    ).contains("registration_harness_unavailable"),
  )
  assert_true(
    @voice_harness.launch_refusal_json(
      "registration_not_found",
      Some(""),
      wrap_v("[]"),
    ).contains("registration_not_found"),
  )

  // Notices
  assert_true(
    @voice_harness.machine_offline_notice_of_json(
      wrap_v(
        "{\"kind\":\"xmatrix.machine-offline.v1\",\"offline\":[{\"machineId\":\"a\"}],\"sourceMention\":\"＠codex\",\"sourceMessageId\":\"m1\"}",
      ),
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.machine_offline_notice_of_json(
      wrap_v("{\"kind\":\"other\",\"offline\":[{\"machineId\":\"a\"}]}"),
    )
    is None,
  )
  assert_true(
    @voice_harness.machine_offline_notice_of_json(
      wrap_v("{\"kind\":\"xmatrix.machine-offline.v1\",\"offline\":[]}"),
    )
    is None,
  )

  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      Some("xmatrix.launch-rejection.v1"),
      true,
      Some("registration_launch_changed"),
      Some("@codex"),
      Some("m1"),
      None,
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      Some("xmatrix.machine-offline.v1"),
      false,
      None,
      None,
      None,
      Some("Agent launch failed: x (bad_code)"),
    )
    is None,
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      None,
      false,
      None,
      Some("@codex"),
      Some("m1"),
      Some("Agent launch failed: Not allowed (bad_code)"),
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      None,
      false,
      None,
      None,
      None,
      Some("Agent launch failed: x (registration_daemon_offline)"),
    )
    is None,
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      None,
      false,
      None,
      None,
      None,
      Some("Agent launch failed:\t" + String::make(2000, '\t')),
    )
    is None,
  )

  assert_eq(
    @voice_harness.harness_signed_out_sentence_core("Codex", Some("mac-mini")),
    "Codex on mac-mini is not signed in, so it can't take work.",
  )
  assert_eq(
    @voice_harness.harness_signed_out_sentence_core("Codex", None),
    "Codex is not signed in, so it can't take work.",
  )
  assert_true(
    @voice_harness.harness_signed_out_notice_of_json(
      wrap_v(
        "{\"kind\":\"xmatrix.harness-signed-out.v1\",\"signedOut\":{\"harness\":\"codex\",\"program\":\"Codex\",\"machineId\":\"m1\"},\"sourceMention\":\"@auto\",\"sourceMessageId\":\"m1\",\"requestedBy\":\"Agent\"}",
      ),
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.harness_signed_out_notice_of_json(
      wrap_v("{\"kind\":\"other\"}"),
    )
    is None,
  )

  let req_notice = @voice_harness.harness_sign_in_request_notice_core(
    "Codex",
    Some("mac"),
    "   ",
    Some("need auth"),
  )
  assert_eq(req_notice.requestedBy, "An Agent")
  assert_true(req_notice.body.contains("need auth"))
  let req_notice2 = @voice_harness.harness_sign_in_request_notice_core(
    "Codex",
    None,
    "Bot",
    None,
  )
  assert_eq(req_notice2.requestedBy, "Bot")

  // preparation_rejection_message_json & summary & rejection_cause
  assert_true(
    @voice_harness.preparation_rejection_message_json(
      "registration_harness_outdated",
      true,
      too_old_json,
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.preparation_failure_summary_json(
      "registration_harness_outdated",
      true,
      wrap_v("{\"program\":\"P\",\"version\":\"1\",\"minimumVersion\":\"2\"}"),
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.preparation_rejection_message_json(
      "registration_daemon_offline",
      true,
      wrap_v("[{\"machineId\":\"m1\",\"machineName\":\"A\"},{\"machineId\":\"m2\",\"machineName\":\"B\"},{\"machineId\":\"m3\",\"machineName\":\"C\"}]"),
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.preparation_rejection_message_json(
      "registration_daemon_offline",
      true,
      wrap_v("[{\"machineId\":\"m1\"}]"),
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.preparation_rejection_message_json(
      "registration_machine_unavailable",
      true,
      agents_json,
    )
    is Some(_),
  )
  assert_true(
    @voice_harness.preparation_rejection_message_json(
      "registration_machine_unavailable",
      true,
      wrap_v("{\"machineName\":\"Laptop\",\"harnesses\":[]}"),
    )
    is Some(_),
  )
  assert_eq(
    @voice_harness.preparation_rejection_message_json(
      "registration_quota_exhausted",
      true,
      quota_json,
    ),
    Some(
      "The provider quota for Fable 5.2 is used up until 2026-11-19 08:00 UTC. Choose another model or Agent, or wait for the reset and retry the Agent request. No launch was allocated.",
    ),
  )
  assert_eq(
    @voice_harness.preparation_rejection_message_json(
      "registration_quota_exhausted",
      true,
      wrap_v("{\"model\":\"M\",\"resetsAt\":\"1969-12-31T23:00:00Z\"}"),
    ),
    Some(
      "The provider quota for M is used up until 1969-12-31 23:00 UTC. Choose another model or Agent, or wait for the reset and retry the Agent request. No launch was allocated.",
    ),
  )
  assert_eq(@voice_harness.rejection_cause("Only cause."), "Only cause.")
  assert_eq(
    @voice_harness.preparation_failure_summary_json("unknown_code", false, ""),
    None,
  )

  // parameter_failure_code_from_decision_record_json
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"failed\",\"reason\":\"invalid_answer\"}"),
    ),
    Some("routing_parameter_invalid_answer"),
  )
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"failed\",\"reason\":\"timeout\"}"),
    ),
    Some("routing_parameter_jev_aborted"),
  )
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"failed\",\"reason\":\"provider_error\",\"code\":\"jev_rate_limited\"}"),
    ),
    Some("routing_parameter_jev_rate_limited"),
  )
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"failed\",\"reason\":\"provider_error\",\"code\":\"jev_unknown\"}"),
    ),
    Some("routing_parameter_jev_evaluation_failed"),
  )
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"failed\",\"reason\":\"other\"}"),
    ),
    None,
  )
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"ok\"}"),
    ),
    None,
  )
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(""),
    None,
  )
}

///|
test "additional edge cases for ISO dates, JSON escaping, harness, and invocation_failure" {
  // ISO timestamp parser edge cases (signed years, tz offsets, invalid dates/times)
  for valid_ts in [
    "+002026-01-01T00:00:00Z",
    "-000001-01-01T00:00:00Z",
    "2026-02-28T24:00:00.000Z",
    "2024-02-29T12:30:45,5-0530",
    "2026-04-30",
    "2026-01",
    "2026",
  ] {
    assert_true(
      @voice_harness.normalize_voice_block_metadata_json(
        wrap_v("{\"callId\":\"c1\",\"startedAt\":\"" + valid_ts + "\"}"),
      )
      is Some(_),
    )
  }
  for bad_ts in [
    "202",
    "-000000-01-01",
    "2026-ab-01",
    "2026-13-01",
    "2026-01-ab",
    "2026-04-31",
    "2026-01-01X00:00",
    "2026-01-01Tab:00",
    "2026-01-01T0000",
    "2026-01-01T00:ab",
    "2026-01-01T00:60",
    "2026-01-01T00:00:ab",
    "2026-01-01T00:00:60",
    "2026-01-01T00:00:00.Z",
    "2026-01-01T25:00:00Z",
    "2026-01-01T24:01:00Z",
    "2026-01-01T00:00:00+ab:00",
    "2026-01-01T00:00:00+25:00",
    "2026-01-01T00:00:00+08:ab",
    "2026-01-01T00:00:00+08ab",
    "2026-01-01T00:00:00+08:60",
    "2026-01-01T00:00:00Q",
    "2026-01-01T00:00:00Zextra",
    "+999999-01-01T00:00:00Z",
  ] {
    assert_true(
      @voice_harness.normalize_voice_block_metadata_json(
        wrap_v("{\"callId\":\"c1\",\"startedAt\":\"" + bad_ts + "\"}"),
      )
      is None,
    )
  }

  // Hex nibble >= 10 in write_json_string (\u001a)
  let req_id = "voice:00000000-0000-4000-8000-000000000001"
  let ses_id = "00000000-0000-4000-8000-000000000002"
  let esc_res = @voice_harness.parse_codex_voice_request_json(
    wrap_v(
      "{\"requestId\":\"" +
      req_id +
      "\",\"sessionId\":\"" +
      ses_id +
      "\",\"action\":\"append_speech\",\"text\":\"a\\u001ab\"}",
    ),
  )
  assert_true(esc_res.ok)
  assert_true(esc_res.value.contains("\\u001a"))

  // Strict UTC timestamp non-digit / wrong length checks + harness non-string fields
  let base_ts = "\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00Z\""
  assert_true(
    @voice_harness.parse_harness_inventory_json(
      wrap_v("{\"schemaVersion\":1,\"capturedAt\":\"202a-09-30T12:00:00Z\",\"items\":[]}"),
      false,
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_harness_inventory_json(
      wrap_v("{\"schemaVersion\":1,\"capturedAt\":\"2026-09-30T12:00:00x1Z\",\"items\":[]}"),
      false,
    )
    is None,
  )
  assert_true(
    @voice_harness.parse_harness_inventory_json(
      wrap_v("{\"schemaVersion\":1,\"capturedAt\":123,\"items\":[]}"),
      false,
    )
    is None,
  )
  for bad_item in [
    "{\"id\":1,\"installed\":false,\"probeStatus\":\"missing\"}",
    "{\"id\":\"codex\",\"installed\":false,\"probeStatus\":1}",
    "{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\",\"autoUpdate\":1}",
    "{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\",\"login\":1}",
    "{\"id\":\"codex\",\"installed\":false,\"probeStatus\":\"missing\",\"quotaAccess\":1}",
  ] {
    assert_true(
      @voice_harness.parse_harness_inventory_json(
        wrap_v("{" + base_ts + ",\"items\":[" + bad_item + "]}"),
        false,
      )
      is None,
    )
  }

  // Oversized opencode modelIds (>16KB) discarded
  let big_mids = StringBuilder()
  big_mids.write_char('[')
  for i = 0; i < 200; i = i + 1 {
    if i > 0 {
      big_mids.write_char(',')
    }
    big_mids.write_string("\"provider/model-" + String::make(80, 'a') + i.to_string() + "\"")
  }
  big_mids.write_char(']')
  let oc_big = @voice_harness.parse_harness_inventory_json(
    wrap_v(
      "{" +
      base_ts +
      ",\"items\":[{\"id\":\"opencode\",\"installed\":true,\"version\":\"1.0\",\"probeStatus\":\"ok\",\"modelIds\":" +
      big_mids.to_string() +
      "}]}",
    ),
    false,
  )
  assert_true(oc_big is Some(_))
  match oc_big {
    Some(s) => assert_false(s.contains("modelIds"))
    None => ()
  }

  // Non-string fields in harness action request & result
  let h_req = "harness:00000000-0000-4000-8000-000000000000"
  for bad in [
    wrap_v("{\"requestId\":1,\"presetId\":\"codex\",\"action\":\"update\"}"),
    wrap_v("{\"requestId\":\"" + h_req + "\",\"presetId\":1,\"action\":\"update\"}"),
    wrap_v("{\"requestId\":\"" + h_req + "\",\"presetId\":\"codex\",\"action\":1}"),
  ] {
    assert_false(@voice_harness.parse_harness_action_request_json(bad).ok)
  }
  for bad in [
    wrap_v("{\"presetId\":1,\"action\":\"update\",\"status\":\"succeeded\"}"),
    wrap_v("{\"presetId\":\"codex\",\"action\":1,\"status\":\"succeeded\"}"),
    wrap_v("{\"presetId\":\"codex\",\"action\":\"update\",\"status\":1}"),
    wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":1}}"),
    wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"signed_in\",\"flow\":1}}"),
    wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"awaiting_user\",\"verificationUri\":1}}"),
    wrap_v("{\"presetId\":\"codex\",\"action\":\"login_start\",\"status\":\"succeeded\",\"login\":{\"state\":\"awaiting_user\",\"verificationUri\":\"https://a\",\"userCode\":1}}"),
  ] {
    assert_false(
      @voice_harness.parse_harness_action_result_json(
        bad,
        "login_start",
        "login_start",
        false,
      ).ok,
    )
    assert_false(
      @voice_harness.parse_harness_action_result_json(
        bad,
        "codex",
        "login_start",
        false,
      ).ok,
    )
  }

  // Invocation failure invalid branches & caps
  assert_true(@voice_harness.parse_decision_answer_failure_json(wrap_v("1")) is None)
  assert_true(@voice_harness.parse_decision_answer_failure_json(wrap_v("{\"issue\":1}")) is None)
  assert_true(@voice_harness.parse_decision_answer_failure_json(wrap_v("{\"issue\":\"answer_missing\",\"questionKey\":1}")) is None)
  assert_true(@voice_harness.parse_decision_answer_failure_json(wrap_v("{\"issue\":\"answer_missing\",\"questionKey\":\"\"}")) is None)

  assert_true(@voice_harness.parse_harness_too_old_json(wrap_v("1")) is None)
  assert_true(@voice_harness.parse_harness_too_old_json(wrap_v("{\"program\":\"P\"}")) is None)
  assert_true(@voice_harness.parse_harness_too_old_json(wrap_v("{\"program\":\"P\",\"version\":\"1\"}")) is None)

  assert_true(@voice_harness.parse_harness_signed_out_json(wrap_v("1")) is None)
  assert_true(@voice_harness.parse_harness_signed_out_json(wrap_v("{\"harness\":\"codex\"}")) is None)
  assert_true(@voice_harness.parse_harness_signed_out_json(wrap_v("{\"harness\":\"codex\",\"program\":\"P\"}")) is None)

  assert_true(@voice_harness.parse_offline_machines_json("") is None)
  assert_true(@voice_harness.parse_offline_machines_json(wrap_v("1")) is None)
  assert_true(@voice_harness.parse_offline_machines_json(wrap_v("[1]")) is None)

  assert_true(@voice_harness.parse_quota_exhausted_json("") is None)
  assert_true(@voice_harness.parse_quota_exhausted_json(wrap_v("1")) is None)
  assert_true(@voice_harness.parse_quota_exhausted_json(wrap_v("{\"model\":\"m\"}")) is None)

  assert_true(@voice_harness.parse_machine_agents_json("") is None)
  assert_true(@voice_harness.parse_machine_agents_json(wrap_v("1")) is None)
  assert_true(@voice_harness.parse_machine_agents_json(wrap_v("{\"machineName\":\"m\",\"harnesses\":1}")) is None)
  assert_true(@voice_harness.parse_machine_agents_json(wrap_v("{\"machineName\":\"m\",\"harnesses\":[\"\"]}")) is None)
  assert_true(@voice_harness.parse_machine_agents_json(wrap_v("{\"machineName\":\"m\",\"harnesses\":[\"a!\"]}")) is None)

  // >8 offline machines + invalid entries in blocked list
  let many_off = StringBuilder()
  many_off.write_string("[1,{\"reason\":\"daemon_offline\",\"machineId\":1}")
  for i = 0; i < 10; i = i + 1 {
    many_off.write_string(",{\"reason\":\"daemon_offline\",\"machineId\":\"m" + i.to_string() + "\"}")
  }
  many_off.write_char(']')
  assert_true(
    @voice_harness.daemon_offline_refusal_json(wrap_v(many_off.to_string())).contains("\"m7\""),
  )
  assert_eq(
    @voice_harness.daemon_offline_refusal_json(""),
    "{\"code\":\"registration_daemon_offline\"}",
  )
  assert_eq(
    @voice_harness.launch_refusal_json("registration_not_found", Some("Laptop"), ""),
    "{\"code\":\"registration_not_found\"}",
  )
  assert_eq(
    @voice_harness.launch_refusal_json(
      "registration_not_found",
      Some("Registered machine"),
      wrap_v("[1,{\"reason\":\"harness_outdated\",\"machineId\":1},{\"reason\":\"harness_outdated\",\"machineId\":\"m1\",\"machineName\":\"Registered machine\"}]"),
    ),
    "{\"code\":\"registration_not_found\"}",
  )

  // Notice & decision record edge cases
  assert_true(@voice_harness.machine_offline_notice_of_json("") is None)
  assert_true(@voice_harness.machine_offline_notice_of_json(wrap_v("1")) is None)
  assert_true(@voice_harness.machine_offline_notice_of_json(wrap_v("{\"kind\":\"xmatrix.machine-offline.v1\"}")) is None)
  assert_true(@voice_harness.harness_signed_out_notice_of_json("") is None)
  assert_true(@voice_harness.harness_signed_out_notice_of_json(wrap_v("1")) is None)
  assert_true(@voice_harness.harness_signed_out_notice_of_json(wrap_v("{\"kind\":\"xmatrix.harness-signed-out.v1\"}")) is None)
  assert_true(@voice_harness.harness_signed_out_notice_of_json(wrap_v("{\"kind\":\"xmatrix.harness-signed-out.v1\",\"signedOut\":1}")) is None)
  assert_true(
    @voice_harness.harness_signed_out_notice_of_json(
      wrap_v("{\"kind\":\"xmatrix.harness-signed-out.v1\",\"signedOut\":{\"harness\":\"codex\",\"program\":\"Codex\",\"machineId\":\"m1\"},\"requestedBy\":\"bad\\nname\"}"),
    )
    is Some(_),
  )

  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      Some("xmatrix.launch-rejection.v1"),
      true,
      None,
      None,
      None,
      None,
    )
    is None,
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      None,
      false,
      None,
      None,
      None,
      None,
    )
    is None,
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      None,
      false,
      None,
      None,
      None,
      Some("Agent launch failed: no paren)"),
    )
    is None,
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      None,
      false,
      None,
      None,
      None,
      Some("Agent launch failed: bad (BAD_CODE)"),
    )
    is None,
  )
  assert_true(
    @voice_harness.launch_rejection_notice_of_core(
      None,
      false,
      None,
      None,
      None,
      Some("Agent launch failed:x(good_code)"),
    )
    is None,
  )

  assert_true(
    @voice_harness.parameter_failure_code_from_decision_record_json(wrap_v("1"))
    is None,
  )
  assert_true(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"failed\"}"),
    )
    is None,
  )
  assert_eq(
    @voice_harness.parameter_failure_code_from_decision_record_json(
      wrap_v("{\"status\":\"failed\",\"reason\":\"provider_error\",\"code\":1}"),
    ),
    Some("routing_parameter_jev_evaluation_failed"),
  )

  // Voice block extra malformed lines & voice_handoff extra prefix edge cases
  assert_true(
    @voice_harness.parse_voice_transcript_block_json(
      true,
      "**Voice transcript**\n-   \n- **a**: \n- _… wrong_\n- ****: hi\n- **x**: ok",
      "",
    )
    is Some(_),
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\",\"handoffId\":\"22222222-2222-4222-8222-222222222222\"}  ")
      .kind,
    "suppressed",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"goodbye\":\"ok\",   ")
      .kind,
    "goodbye",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"voiceAction\":{\"x\":1}}")
      .kind,
    "passthrough",
  )
  assert_eq(
    @voice_harness.project_streaming_voice_final_body("{\"voiceAction\":{\"kind\":\"end_call\",\"callId\":\"c\",\"handoffId\":\"22222222-2222-4222-8222-222222222222\",\"extra\":\"1\"}}")
      .kind,
    "passthrough",
  )
}
