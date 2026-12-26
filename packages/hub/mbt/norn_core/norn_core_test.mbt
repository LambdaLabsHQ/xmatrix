///|
test "evaluated_value covers all Norn value variants, truncation, shapes, bindings, and REPL effects" {
  // Unwrap Answered + record + safe/unsafe ints + float + bool + unit + string + time + duration + participant + ref + closure + builtin + request + source + opaque
  let complex_val = "{\"type\":\"variant\",\"name\":\"Answered\",\"args\":[{\"type\":\"record\",\"fields\":{" +
    "\"u\":{\"type\":\"unit\"}," +
    "\"b\":{\"type\":\"bool\",\"value\":true}," +
    "\"bf\":{\"type\":\"bool\",\"value\":false}," +
    "\"i\":{\"type\":\"int\",\"value\":\"-42\"}," +
    "\"ibig\":{\"type\":\"int\",\"value\":\"99999999999999999999\"}," +
    "\"ibad\":{\"type\":\"int\",\"value\":\"notanint\"}," +
    "\"f\":{\"type\":\"float\",\"value\":\"3.5\"}," +
    "\"fbad\":{\"type\":\"float\",\"value\":\"NaN\"}," +
    "\"s\":{\"type\":\"string\",\"value\":\"hello\"}," +
    "\"t\":{\"type\":\"time\",\"value\":\"1700000000000\"}," +
    "\"tneg\":{\"type\":\"time\",\"value\":\"-62167219200000\"}," +
    "\"tfut\":{\"type\":\"time\",\"value\":\"300000000000000\"}," +
    "\"dw\":{\"type\":\"duration\",\"value\":\"604800000\"}," +
    "\"dd\":{\"type\":\"duration\",\"value\":\"86400000\"}," +
    "\"dh\":{\"type\":\"duration\",\"value\":\"3600000\"}," +
    "\"dm\":{\"type\":\"duration\",\"value\":\"60000\"}," +
    "\"dms\":{\"type\":\"duration\",\"value\":\"500\"}," +
    "\"d0\":{\"type\":\"duration\",\"value\":\"0\"}," +
    "\"dbad\":{\"type\":\"duration\",\"value\":\"abc\"}," +
    "\"p1\":{\"type\":\"participant\",\"name\":\"claude\",\"instance\":null,\"labels\":{}}," +
    "\"p2\":{\"type\":\"participant\",\"name\":\"claude\",\"instance\":\"2\",\"labels\":{}}," +
    "\"p3\":{\"type\":\"participant\",\"name\":\"anyOf\",\"instance\":null,\"labels\":{\"of\":{\"type\":\"list\",\"values\":[{\"type\":\"string\",\"value\":\"a\"}]},\"except\":{\"type\":\"string\",\"value\":\"b\"}}}," +
    "\"p4\":{\"type\":\"participant\",\"name\":\"anyOf\",\"instance\":null,\"labels\":{\"of\":{\"type\":\"string\",\"value\":\"x\"}}}," +
    "\"r\":{\"type\":\"ref\",\"kind\":\"doc\",\"value\":\"p1\"}," +
    "\"c\":{\"type\":\"closure\",\"node\":\"n1\",\"environment\":\"e1\"}," +
    "\"bi\":{\"type\":\"builtin\",\"name\":\"map\"}," +
    "\"rq\":{\"type\":\"request\",\"id\":\"r9\"}," +
    "\"src\":{\"type\":\"source\",\"kind\":\"stream\",\"name\":\"ciFailed\",\"args\":[],\"labels\":{}}," +
    "\"op\":{\"type\":\"opaque\",\"library\":\"L\",\"typeName\":\"T\",\"value\":{\"type\":\"string\",\"value\":\"inner\"}}," +
    "\"tup\":{\"type\":\"tuple\",\"values\":[{\"type\":\"int\",\"value\":\"1\"},{\"type\":\"string\",\"value\":\"a\"}]}," +
    "\"vnone\":{\"type\":\"variant\",\"name\":\"None\",\"args\":[]}," +
    "\"vsome\":{\"type\":\"variant\",\"name\":\"Some\",\"args\":[{\"type\":\"int\",\"value\":\"7\"}]}," +
    "\"v0\":{\"type\":\"variant\",\"name\":\"Ok\",\"args\":[]}," +
    "\"v1\":{\"type\":\"variant\",\"name\":\"Tag\",\"args\":[{\"type\":\"string\",\"value\":\"x\"}]}," +
    "\"v2\":{\"type\":\"variant\",\"name\":\"Pair\",\"args\":[{\"type\":\"int\",\"value\":\"1\"},{\"type\":\"int\",\"value\":\"2\"}]}" +
    "}}]}"
  let eval_res = @norn_core.norn_value_to_evaluated_value_json(complex_val)
  assert_true(eval_res.contains("\"kind\":\"record\""))
  assert_true(eval_res.contains("\"dw\":\"1w\""))
  assert_true(eval_res.contains("\"dd\":\"1d\""))
  assert_true(eval_res.contains("\"dh\":\"1h\""))
  assert_true(eval_res.contains("\"dm\":\"1m\""))
  assert_true(eval_res.contains("\"dms\":\"500ms\""))
  assert_true(eval_res.contains("\"d0\":\"0ms\""))
  assert_true(eval_res.contains("\"@claude:2\""))
  assert_true(eval_res.contains("anyOf([a], ~except=b)"))
  assert_true(eval_res.contains("\"<function>\""))
  assert_true(eval_res.contains("\"<request r9>\""))
  assert_true(eval_res.contains("\"<stream ciFailed>\""))

  // Long string truncation (>4000 chars) + big list (>100) + big record (>64) + max depth (>6)
  let sb_str = StringBuilder()
  for i = 0; i < 4010; i = i + 1 {
    sb_str.write_char('a')
  }
  let long_res = @norn_core.norn_value_to_evaluated_value_json(
    "{\"type\":\"string\",\"value\":\"" + sb_str.to_string() + "\"}",
  )
  assert_true(long_res.contains("\"truncated\":true"))

  let sb_list = StringBuilder()
  sb_list.write_string("{\"type\":\"list\",\"values\":[")
  for i = 0; i < 105; i = i + 1 {
    if i > 0 {
      sb_list.write_char(',')
    }
    sb_list.write_string("{\"type\":\"int\",\"value\":\"" + i.to_string() + "\"}")
  }
  sb_list.write_string("]}")
  let big_list_res = @norn_core.norn_value_to_evaluated_value_json(sb_list.to_string())
  assert_true(big_list_res.contains("\"totalItems\":105"))
  assert_true(big_list_res.contains("\"truncated\":true"))

  let sb_rec = StringBuilder()
  sb_rec.write_string("{\"type\":\"record\",\"fields\":{")
  for i = 0; i < 70; i = i + 1 {
    if i > 0 {
      sb_rec.write_char(',')
    }
    sb_rec.write_string("\"k" + i.to_string() + "\":{\"type\":\"unit\"}")
  }
  sb_rec.write_string("}}")
  let big_rec_res = @norn_core.norn_value_to_evaluated_value_json(sb_rec.to_string())
  assert_true(big_rec_res.contains("\"truncated\":true"))

  // Deep nesting > 6
  let mut deep = "{\"type\":\"opaque\",\"library\":\"L\",\"typeName\":\"Leaf\",\"value\":{\"type\":\"unit\"}}"
  for i = 0; i < 8; i = i + 1 {
    deep = "{\"type\":\"list\",\"values\":[" + deep + "]}"
  }
  let deep_res = @norn_core.norn_value_to_evaluated_value_json(deep)
  assert_true(deep_res.contains("\"truncated\":true"))

  // Scalar / variant / opaque / float / closure / invalid kind labels
  assert_true(
    @norn_core.norn_value_to_evaluated_value_json("{\"type\":\"float\",\"value\":\"1.5\"}").contains(
      "\"kind\":\"number\"",
    ),
  )
  assert_true(
    @norn_core.norn_value_to_evaluated_value_json("{\"type\":\"closure\",\"node\":\"n\"}").contains(
      "\"typeLabel\":\"fn\"",
    ),
  )
  assert_true(
    @norn_core.norn_value_to_evaluated_value_json("{\"type\":\"opaque\",\"library\":\"A\",\"typeName\":\"B\",\"value\":{\"type\":\"unit\"}}").contains(
      "\"typeLabel\":\"A.B\"",
    ),
  )
  assert_true(
    @norn_core.norn_value_to_evaluated_value_json("{\"type\":\"variant\",\"name\":\"Yes\",\"args\":[]}").contains(
      "\"variantName\":\"Yes\"",
    ),
  )
  assert_true(
    @norn_core.norn_value_to_evaluated_value_json("{\"type\":\"record\",\"fields\":{}}").contains(
      "\"typeLabel\":\"record\"",
    ),
  )
  assert_true(@norn_core.norn_value_to_evaluated_value_json("not-json").contains("\"kind\":\"opaque\""))

  // summarize_norn_value_shape_json
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"variant\",\"name\":\"Prepared\",\"args\":[]}"),
    "approved",
  )
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"body\":{\"type\":\"list\",\"values\":[{\"type\":\"unit\"}]}}}"),
    "list<1>",
  )
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"before\":{\"type\":\"record\",\"fields\":{\"a\":{\"type\":\"unit\"}}}}}"),
    "record(1)",
  )
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"rows\":{\"type\":\"unit\"}}}"),
    "empty",
  )
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"body\":{\"type\":\"string\",\"value\":\"x\"}}}"),
    "string",
  )
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"digest\":{\"type\":\"string\",\"value\":\"abc\"}}}"),
    "planned",
  )
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"summary\":{\"type\":\"string\",\"value\":\"hi\"}}}"),
    "ok",
  )
  assert_eq(
    @norn_core.summarize_norn_value_shape_json("{\"type\":\"variant\",\"name\":\"Some\",\"args\":[{\"type\":\"unit\"}]}"),
    "Some(\u{2026})",
  )
  assert_eq(@norn_core.summarize_norn_value_shape_json("invalid"), "")

  // extract_action_bindings_json
  let src = "let a = Actions.read(x)\nlet b: rec = Actions.prepare(y)\nlet c = Actions.perform(z)\nlet outlet = Actions.reader(w)"
  let bindings = @norn_core.extract_action_bindings_json(src)
  assert_true(bindings.contains("\"binding\":\"a\""))
  assert_true(bindings.contains("\"binding\":\"b\""))
  assert_true(bindings.contains("\"binding\":\"c\""))
  assert_false(bindings.contains("outlet"))

  // extract_app_request_effect_json
  let eff1 = @norn_core.extract_app_request_effect_json(
    "{\"verb\":\"read\",\"action\":{\"app\":\"gsc\",\"name\":\"api_read\",\"input\":{\"type\":\"record\",\"fields\":{\"target\":{\"type\":\"string\",\"value\":\"acct:GET:/v1/sites?limit=10\"},\"text\":{\"type\":\"string\",\"value\":\"select=items[].id intent=\\\"List\\\\n\\\\t\\\\\\\"all\\\\\\\"\\\"\"}}}},\"reply\":{\"tag\":\"Answered\",\"value\":{\"type\":\"record\",\"fields\":{\"body\":{\"type\":\"list\",\"values\":[]}}}}}",
    "GSC",
    true,
    "sites",
  )
  assert_true(eff1.contains("\"method\":\"GET\""))
  assert_true(eff1.contains("\"target\":\"acct:/v1/sites\""))
  assert_true(eff1.contains("\"select\":\"items[].id\""))
  assert_true(eff1.contains("\"shape\":\"list<0>\""))
  assert_true(eff1.contains("\"private\":true"))

  // Default methods + bad query/method/modifier fallbacks
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"graphql_read\",\"input\":{\"type\":\"record\",\"fields\":{\"target\":{\"type\":\"string\",\"value\":\"/gql?__proto__=1\"},\"text\":{\"type\":\"string\",\"value\":\"{query}\"}}}}}",
      "G",
      false,
      "",
    ).contains("\"method\":\"QUERY\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"prepare\",\"action\":{\"app\":\"g\",\"name\":\"graphql_plan\",\"input\":{\"type\":\"record\",\"fields\":{\"target\":{\"type\":\"string\",\"value\":\"BREW:/bad\"},\"text\":{\"type\":\"string\",\"value\":\"bad=\\\"unterminated\"}}}}}",
      "G",
      false,
      "",
    ).contains("\"method\":\"MUTATION\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"m\",\"name\":\"mcp_read\",\"input\":{\"type\":\"record\",\"fields\":{\"text\":{\"type\":\"string\",\"value\":\"a=1 a=2\"}}}}}",
      "M",
      false,
      "",
    ).contains("\"method\":\"MCP\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"perform\",\"action\":{\"app\":\"m\",\"name\":\"mcp_write\",\"input\":null}}",
      "M",
      false,
      "",
    ).contains("\"method\":\"MCP WRITE\""),
  )
  assert_eq(
    @norn_core.extract_app_request_effect_json("{\"verb\":\"ask\",\"action\":{\"app\":\"a\",\"name\":\"b\"}}", "A", false, ""),
    "",
  )
  assert_eq(@norn_core.extract_app_request_effect_json("{\"verb\":\"read\"}", "A", false, ""), "")
  assert_eq(@norn_core.extract_app_request_effect_json("bad", "A", false, ""), "")
}

///|
test "norn_libraries covers built-in libraries, manifests, action statements, and Gmail parsing" {
  assert_true(@norn_core.norn_github_library().contains("pub let ciFailed"))
  assert_true(@norn_core.norn_gmail_library().contains("pub let receivedAt"))
  assert_true(@norn_core.norn_x_library().contains("pub let preparePost"))
  assert_true(@norn_core.norn_app_store_connect_library().contains("pub let testflightCrash"))

  let providers = "[" +
    "{\"id\":\"github\",\"actions\":[{\"id\":\"open\",\"effect\":\"write\"}]}," +
    "{\"id\":\"x\",\"actions\":[{\"id\":\"post\",\"effect\":\"write\"},{\"id\":\"publish_video\",\"effect\":\"write\"},{\"id\":\"other\",\"effect\":\"read\"}]}," +
    "{\"id\":\"cloudflare\",\"actions\":[{\"id\":\"query_database\",\"effect\":\"read\"},{\"id\":\"query_logs\",\"effect\":\"read\"},{\"id\":\"api_read\",\"effect\":\"read\"},{\"id\":\"api_plan\",\"effect\":\"read\"},{\"id\":\"plain\",\"effect\":\"write\"},{\"id\":\"noeff\"}]}," +
    "{\"id\":\"customapp\",\"actions\":[{\"id\":\"do_it\",\"effect\":\"write\"}]}," +
    "{\"id\":\"emptyapp\",\"actions\":[]}" +
    "]"
  let manifests = @norn_core.build_connector_event_manifests_json(providers)
  assert_true(manifests.contains("\"app\":\"xmatrix\""))
  assert_true(manifests.contains("\"performance.channel_switch_alert\""))
  assert_true(manifests.contains("\"app\":\"github\""))
  assert_true(manifests.contains("\"app\":\"customapp\""))
  assert_true(manifests.contains("\"name\":\"rows\""))
  assert_true(manifests.contains("\"name\":\"counts\""))
  assert_true(manifests.contains("\"name\":\"digest\""))
  assert_true(manifests.contains("\"name\":\"body\""))
  assert_true(manifests.contains("\"name\":\"video\""))
  assert_false(manifests.contains("\"emptyapp\""))

  // norn_action_statement_json
  assert_true(
    @norn_core.norn_action_statement_json(
      "x",
      "post",
      "{\"type\":\"record\",\"fields\":{\"account\":{\"type\":\"string\",\"value\":\"@me\"},\"text\":{\"type\":\"string\",\"value\":\"hi\"}}}",
    ).contains("\"target\":\"@me\""),
  )
  assert_true(
    @norn_core.norn_action_statement_json(
      "x",
      "publish_video",
      "{\"type\":\"record\",\"fields\":{\"account\":{\"type\":\"string\",\"value\":\"@me\"},\"text\":{\"type\":\"string\",\"value\":\"hi\"},\"video\":{\"type\":\"string\",\"value\":\"m1/a1\"}}}",
    ).contains("m1/a1"),
  )
  assert_true(
    @norn_core.norn_action_statement_json(
      "x",
      "publish_video",
      "{\"type\":\"record\",\"fields\":{\"account\":{\"type\":\"string\",\"value\":\"@me\"},\"text\":{\"type\":\"string\",\"value\":\"hi\"}}}",
    ).contains("\"refusal\""),
  )
  assert_true(@norn_core.norn_action_statement_json("x", "post", "null").contains("\"refusal\""))
  assert_true(
    @norn_core.norn_action_statement_json(
      "cloudflare",
      "api_read",
      "{\"type\":\"record\",\"fields\":{\"target\":{\"type\":\"string\",\"value\":\"/v1\"},\"text\":{\"type\":\"string\",\"value\":\"\"}}}",
    ).contains("\"target\":\"/v1\""),
  )
  assert_true(@norn_core.norn_action_statement_json("cloudflare", "api_read", "null").contains("\"refusal\""))

  // extract_gmail_event_data_json
  let gm1 = @norn_core.extract_gmail_event_data_json(
    "m1",
    "Fallback@Example.COM",
    true,
    "Subject: Bug report\r\nFrom: Alice <alice@example.com>\r\nTo: Support <Support@Acme.io>, dev@acme.io\r\nCc: dev@acme.io\r\nDelivered-To: inbox@acme.io\r\nBody line",
  )
  assert_true(gm1.contains("\"subject\":\"Bug report\""))
  assert_true(gm1.contains("\"from\":\"Alice <alice@example.com>\""))
  assert_true(gm1.contains("support@acme.io"))
  assert_true(gm1.contains("inbox@acme.io"))
  let gm2 = @norn_core.extract_gmail_event_data_json("m2", "Owner@Site.org", false, "")
  assert_true(gm2.contains("owner@site.org"))
}

///|
test "norn_trace covers AST indexing, taint propagation, replay events, fibers, and priority dedup" {
  // Build a realistic user program AST with synthetic item, private read Let, tainted Let,
  // declassified scalar Let (List.length, Binary, Unary), branch, try, and trailing statement.
  let span = fn(s : Int, e : Int) -> String {
    "{\"start\":{\"line\":" + s.to_string() + ",\"column\":1},\"end\":{\"line\":" + e.to_string() + ",\"column\":10}}"
  }
  let body = "[" +
    "{\"__id\":\"n_syn\",\"kind\":\"Open\",\"module\":\"Std\",\"span\":" + span(1, 1) + "}," +
    "{\"__id\":\"n_syn2\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p_s\",\"kind\":\"VarPattern\",\"name\":\"__norn_x\",\"span\":" + span(1, 1) + "},\"value\":{\"__id\":\"v_s\",\"kind\":\"Identifier\",\"name\":\"a\",\"span\":" + span(1, 1) + "},\"span\":" + span(1, 1) + "}," +
    "{\"__id\":\"n_syn3\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p_s3\",\"kind\":\"VarPattern\",\"name\":\"x\",\"span\":" + span(1, 1) + "},\"value\":{\"__id\":\"v_s3\",\"kind\":\"Identifier\",\"name\":\"__norn_Std\",\"span\":" + span(1, 1) + "},\"span\":" + span(1, 1) + "}," +
    "{\"__id\":\"n_let1\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p1\",\"kind\":\"VarPattern\",\"name\":\"secret\",\"span\":" + span(2, 2) + "},\"value\":{\"__id\":\"c1\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q1\",\"kind\":\"QualifiedIdentifier\",\"module\":\"Actions\",\"name\":\"read\",\"span\":" + span(2, 2) + "},\"args\":[],\"span\":" + span(2, 2) + "},\"span\":" + span(2, 2) + "}," +
    "{\"__id\":\"n_let2\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p2\",\"kind\":\"VarPattern\",\"name\":\"derived\",\"span\":" + span(3, 3) + "},\"value\":{\"__id\":\"v2\",\"kind\":\"Identifier\",\"name\":\"secret\",\"span\":" + span(3, 3) + "},\"span\":" + span(3, 3) + "}," +
    "{\"__id\":\"n_let3\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p3\",\"kind\":\"VarPattern\",\"name\":\"count\",\"span\":" + span(4, 4) + "},\"value\":{\"__id\":\"c3\",\"kind\":\"Pipe\",\"left\":{\"__id\":\"v3\",\"kind\":\"Identifier\",\"name\":\"derived\",\"span\":" + span(4, 4) + "},\"callee\":{\"__id\":\"q3\",\"kind\":\"QualifiedIdentifier\",\"module\":\"List\",\"name\":\"length\",\"span\":" + span(4, 4) + "},\"args\":[],\"span\":" + span(4, 4) + "},\"span\":" + span(4, 4) + "}," +
    "{\"__id\":\"n_let4\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p4\",\"kind\":\"VarPattern\",\"name\":\"flag\",\"span\":" + span(5, 5) + "},\"value\":{\"__id\":\"b4\",\"kind\":\"Binary\",\"op\":\">\",\"left\":{\"__id\":\"v4\",\"kind\":\"Identifier\",\"name\":\"count\",\"span\":" + span(5, 5) + "},\"right\":{\"__id\":\"i4\",\"kind\":\"IntLiteral\",\"value\":\"0\",\"span\":" + span(5, 5) + "},\"span\":" + span(5, 5) + "},\"span\":" + span(5, 5) + "}," +
    "{\"__id\":\"n_let5\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p5\",\"kind\":\"VarPattern\",\"name\":\"neg\",\"span\":" + span(6, 6) + "},\"value\":{\"__id\":\"u5\",\"kind\":\"Unary\",\"op\":\"!\",\"operand\":{\"__id\":\"v5\",\"kind\":\"Identifier\",\"name\":\"flag\",\"span\":" + span(6, 6) + "},\"span\":" + span(6, 6) + "},\"span\":" + span(6, 6) + "}," +
    "{\"__id\":\"n_if\",\"kind\":\"If\",\"condition\":{\"__id\":\"ic\",\"kind\":\"Identifier\",\"name\":\"flag\",\"span\":" + span(7, 7) + "},\"thenBranch\":{\"__id\":\"n_then\",\"kind\":\"Block\",\"body\":[{\"__id\":\"n_try\",\"kind\":\"Try\",\"operand\":{\"__id\":\"c_try\",\"kind\":\"Identifier\",\"name\":\"x\",\"span\":" + span(8, 8) + "},\"span\":" + span(8, 8) + "}],\"span\":" + span(7, 8) + "},\"elseBranch\":{\"__id\":\"n_else\",\"kind\":\"Block\",\"body\":[],\"span\":" + span(9, 9) + "},\"span\":" + span(7, 9) + "}," +
    "{\"__id\":\"n_tail\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q_t\",\"kind\":\"Identifier\",\"name\":\"finish\",\"span\":" + span(10, 10) + "},\"args\":[],\"span\":" + span(10, 10) + "}" +
    "]"
  let user_nodes = "[\"n_let1\",\"p1\",\"c1\",\"q1\",\"n_let2\",\"p2\",\"v2\",\"n_let3\",\"p3\",\"c3\",\"v3\",\"q3\",\"n_let4\",\"p4\",\"b4\",\"v4\",\"i4\",\"n_let5\",\"p5\",\"u5\",\"v5\",\"n_if\",\"ic\",\"n_then\",\"n_try\",\"c_try\",\"n_else\",\"n_tail\",\"q_t\"]"
  let requests = "[" +
    "{\"id\":\"r1\",\"verb\":\"read\",\"action\":{\"app\":\"gsc\",\"name\":\"api_read\"},\"reply\":{\"tag\":\"Answered\",\"value\":{\"type\":\"record\",\"fields\":{\"body\":{\"type\":\"list\",\"values\":[{\"type\":\"string\",\"value\":\"SECRET\"}]}}}}}," +
    "{\"id\":\"r2\",\"verb\":\"ask\",\"site\":\"c_try\",\"callStack\":[\"n_try\"],\"reply\":{\"tag\":\"Broke\",\"reason\":\"boom\"}}," +
    "{\"id\":\"r3\",\"verb\":\"ask\",\"site\":\"n_tail\",\"reply\":null}" +
    "]"
  let observed = "{" +
    "\"replayed\":true," +
    "\"requestSites\":[{\"requestId\":\"r1\",\"site\":\"c1\",\"callStack\":[\"n_let1\"]}]," +
    "\"events\":[" +
      "{\"kind\":\"bind\",\"node\":\"n_let1\",\"value\":{\"type\":\"record\",\"fields\":{\"body\":{\"type\":\"list\",\"values\":[]}}}}," +
      "{\"kind\":\"bind\",\"node\":\"n_let2\",\"value\":{\"type\":\"string\",\"value\":\"secret payload\"}}," +
      "{\"kind\":\"bind\",\"node\":\"n_let3\",\"value\":{\"type\":\"int\",\"value\":\"1\"}}," +
      "{\"kind\":\"bind\",\"node\":\"n_let4\",\"value\":{\"type\":\"bool\",\"value\":true}}," +
      "{\"kind\":\"bind\",\"node\":\"n_let5\",\"value\":{\"type\":\"variant\",\"name\":\"Some\",\"args\":[{\"type\":\"string\",\"value\":\"a   b\"}]}}," +
      "{\"kind\":\"branch\",\"node\":\"n_if\",\"taken\":\"n_then\",\"skipped\":[\"n_else\"]}," +
      "{\"kind\":\"try\",\"node\":\"n_try\",\"failed\":true,\"value\":{\"type\":\"variant\",\"name\":\"Broke\",\"args\":[{\"type\":\"string\",\"value\":\"boom\"}]}}," +
      "{\"kind\":\"evalEnd\",\"node\":\"n_tail\",\"failed\":false,\"value\":{\"type\":\"variant\",\"name\":\"Answered\",\"args\":[{\"type\":\"string\",\"value\":\"done\"}]}}" +
    "]," +
    "\"fibers\":[{" +
      "\"fiberId\":\"f0\",\"scope\":\"root\",\"activeSite\":\"n_tail\",\"callStack\":[],\"currentStatements\":[\"n_tail\"],\"remainingStatements\":[]," +
      "\"loops\":[{\"site\":\"n_if\",\"loopId\":\"l1\",\"sealedRounds\":3,\"active\":true}]," +
      "\"waitingRequestIds\":[\"r3\"],\"bindings\":{}" +
    "}]" +
    "}"
  let payload = "{\"userNodes\":" + user_nodes + ",\"body\":" + body + ",\"observed\":" + observed + ",\"sortedRequests\":" + requests + ",\"requests\":" + requests + "}"
  let bindings = @norn_core.resolve_request_bindings_from_trace_json(payload)
  assert_true(bindings.contains("\"r1\":\"secret\""))
  let trace = @norn_core.project_program_trace_json(payload)
  assert_true(trace.contains("\"binding\":\"secret\""))
  assert_true(trace.contains("\"private\":true"))
  assert_false(trace.contains("secret payload"))
  assert_true(trace.contains("\"status\":\"skipped\""))
  assert_true(trace.contains("\"note\":\"boom\""))
  assert_true(trace.contains("\"hits\":3"))
  let both = @norn_core.project_program_trace_and_bindings_json(payload)
  assert_true(both.contains("\"requestBindings\""))
  assert_true(both.contains("\"trace\""))

  // Un-replayed compacted daemon fiber bindings + evalEnd failure without prior try + remainingStatements
  let compact_obs = "{\"replayed\":false,\"requestSites\":[],\"events\":[{\"kind\":\"evalEnd\",\"failed\":true,\"value\":{\"type\":\"variant\",\"name\":\"NoReply\",\"args\":[]}}],\"fibers\":[{\"fiberId\":\"f0\",\"scope\":\"root\",\"callStack\":[],\"currentStatements\":[\"n_let1\"],\"remainingStatements\":[\"n_tail\"],\"loops\":[{\"site\":\"n_let2\",\"loopId\":\"l2\",\"sealedRounds\":0,\"active\":false}],\"waitingRequestIds\":[],\"bindings\":{\"derived\":{\"type\":\"int\",\"value\":\"9\"},\"count\":{\"type\":\"list\",\"values\":[]},\"flag\":{\"type\":\"closure\",\"node\":\"x\"}}}]}"
  let compact_res = @norn_core.project_program_trace_json(
    "{\"userNodes\":" + user_nodes + ",\"body\":" + body + ",\"observed\":" + compact_obs + ",\"sortedRequests\":[]}",
  )
  assert_true(compact_res.contains("\"status\":\"unreached\""))
  assert_true(compact_res.contains("\"note\":\"NoReply\""))
  assert_eq(@norn_core.project_program_trace_json("bad"), "null")
  assert_eq(@norn_core.resolve_request_bindings_from_trace_json("bad"), "{}")
  assert_eq(@norn_core.project_program_trace_and_bindings_json("bad"), "{\"requestBindings\":{}}")
}

///|
test "norn_plan covers sampling, answers, streams, waits, rounds, loop detection, and grouping" {
  // plan_sample_value_json
  let defs = "{\"R\":{\"kind\":\"record\",\"fields\":[{\"name\":\"a\",\"form\":{\"kind\":\"base\",\"name\":\"int\"}},{\"name\":\"b\",\"form\":{\"kind\":\"base\",\"name\":\"bool\"}},{\"name\":\"c\",\"form\":{\"kind\":\"base\",\"name\":\"unit\"}},{\"name\":\"d\",\"form\":{\"kind\":\"list\",\"element\":{\"kind\":\"base\",\"name\":\"string\"}}},{\"name\":\"e\",\"form\":{\"kind\":\"tuple\",\"elements\":[{\"kind\":\"base\",\"name\":\"time\"},{\"kind\":\"base\",\"name\":\"string\"}]}}]},\"V\":{\"kind\":\"variant\",\"constructors\":[{\"name\":\"Rec\",\"args\":[{\"kind\":\"named\",\"name\":\"V\"}]},{\"name\":\"End\",\"args\":[]}]},\"H\":{\"kind\":\"host\"}}"
  assert_true(@norn_core.plan_sample_value_json("{\"kind\":\"named\",\"name\":\"R\"}", defs, 0).contains("\"type\":\"record\""))
  assert_true(@norn_core.plan_sample_value_json("{\"kind\":\"named\",\"name\":\"V\"}", defs, 5).contains("\"name\":\"End\""))
  assert_true(@norn_core.plan_sample_value_json("{\"kind\":\"named\",\"name\":\"H\"}", defs, 0).contains("\"text\""))

  // plan_request_answers_json
  assert_true(@norn_core.plan_request_answers_json("{\"verb\":\"confirm\"}", "[]", false, "null").contains("\"Yes\""))
  assert_true(
    @norn_core.plan_request_answers_json("{\"verb\":\"choose\",\"options\":[{\"type\":\"variant\",\"name\":\"A\",\"args\":[]}]}", "[]", false, "null").contains("\"A\""),
  )
  assert_true(@norn_core.plan_request_answers_json("{\"verb\":\"judge\"}", "[]", false, "null").contains("\"true\""))
  assert_true(@norn_core.plan_request_answers_json("{\"verb\":\"ask\"}", "[]", false, "null").contains("\"answered\""))
  assert_true(
    @norn_core.plan_request_answers_json(
      "{\"verb\":\"prepare\",\"action\":{\"app\":\"x\",\"name\":\"post\"}}",
      "[]",
      true,
      "{\"tag\":\"Answered\",\"value\":{\"type\":\"variant\",\"name\":\"Prepared\",\"args\":[]}}",
    ).contains("\"approved\""),
  )
  assert_true(
    @norn_core.plan_request_answers_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"cf\",\"name\":\"q\"}}",
      "[{\"name\":\"q\",\"output\":[{\"name\":\"summary\",\"type\":\"string\"},{\"name\":\"n\",\"type\":\"int\"},{\"name\":\"ok\",\"type\":\"bool\"},{\"name\":\"s\",\"type\":\"string\"},{\"name\":\"rows\",\"type\":\"json\"}]}]",
      false,
      "null",
    ).contains("\"read\""),
  )
  assert_true(@norn_core.plan_request_answers_json("{\"verb\":\"run\",\"form\":null}", "[]", false, "null").contains("\"answered\""))
  assert_true(
    @norn_core.plan_request_answers_json(
      "{\"verb\":\"run\",\"form\":{\"form\":{\"kind\":\"named\",\"name\":\"V\"},\"definitions\":" + defs + "}}",
      "[]",
      false,
      "null",
    ).contains("\"Rec\""),
  )
  assert_true(
    @norn_core.plan_request_answers_json(
      "{\"verb\":\"run\",\"form\":{\"form\":{\"kind\":\"named\",\"name\":\"R\"},\"definitions\":" + defs + "}}",
      "[]",
      false,
      "null",
    ).contains("\"answered\""),
  )

  // plan_stream_text_json
  assert_eq(
    @norn_core.plan_stream_text_json("{\"name\":\"ciFailed\",\"args\":[{\"type\":\"string\",\"value\":\"a/b\"}],\"labels\":{}}"),
    "CI fails on a/b",
  )
  assert_eq(
    @norn_core.plan_stream_text_json("{\"name\":\"prMerged\",\"args\":[{\"type\":\"string\",\"value\":\"a/b\"}],\"labels\":{}}"),
    "a pull request merges on a/b",
  )
  assert_eq(
    @norn_core.plan_stream_text_json("{\"name\":\"appEvent\",\"args\":[{\"type\":\"string\",\"value\":\"sentry\"}],\"labels\":{\"feature\":{\"type\":\"string\",\"value\":\"alert\"}}}"),
    "sentry reports alert",
  )
  assert_eq(
    @norn_core.plan_stream_text_json("{\"name\":\"appEvent\",\"args\":[{\"type\":\"string\",\"value\":\"sentry\"}],\"labels\":{}}"),
    "sentry reports an event",
  )
  assert_eq(
    @norn_core.plan_stream_text_json("{\"name\":\"Events.events\",\"args\":[{\"type\":\"variant\",\"name\":\"EventKind\",\"args\":[{\"type\":\"string\",\"value\":\"github\"},{\"type\":\"string\",\"value\":\"issues.opened\"}]}],\"labels\":{\"source\":{\"type\":\"string\",\"value\":\"a/b\"}}}"),
    "github issues.opened on a/b",
  )
  assert_eq(@norn_core.plan_stream_text_json("{\"name\":\"custom\",\"args\":[],\"labels\":{}}"), "custom")

  // plan_waits_begun_json & plan_rounds_handled_json (continuation + legacy)
  let cont_ledger = "{\"continuation\":{\"fibers\":{\"f0\":{\"id\":\"f0\",\"wait\":{\"kind\":\"forEach\",\"loopId\":\"l0\",\"state\":{\"sealedRounds\":2}},\"loops\":[{\"loopId\":\"l1\",\"state\":{\"sealedRounds\":1}}]}}}}"
  assert_true(@norn_core.plan_waits_begun_json(cont_ledger).contains("\"cont:f0:l0\":2"))
  assert_true(@norn_core.plan_rounds_handled_json(cont_ledger).contains("f0:l0"))
  let leg_ledger = "{\"entries\":{\"loop:a\":{\"value\":{\"active\":null,\"sealedRounds\":3}},\"wait:p#2/began\":{\"value\":1},\"wait:q#1/began\":{\"value\":1},\"wait:q#1\":{\"value\":1},\"r/handled\":{\"value\":true}}}"
  assert_true(@norn_core.plan_waits_begun_json(leg_ledger).contains("\"loop:a\":3"))
  assert_true(@norn_core.plan_waits_begun_json(leg_ledger).contains("\"wait:p\":2"))
  assert_false(@norn_core.plan_waits_begun_json(leg_ledger).contains("wait:q"))
  assert_true(@norn_core.plan_rounds_handled_json(leg_ledger).contains("r/handled"))

  // plan_same_flow_json, budget, end, wait, ask, loop return, group outcomes
  assert_eq(
    @norn_core.plan_same_flow_json("[{\"kind\":\"end\",\"result\":\"x\",\"at\":\"t\",\"by\":\"b\",\"failed\":false}]"),
    "[{\"kind\":\"end\",\"failed\":false}]",
  )
  assert_eq(@norn_core.plan_pass_budget(100), 300)
  assert_eq(@norn_core.plan_pass_budget(10000000), 24)
  assert_true(@norn_core.plan_classify_end_json("completed", false, "", true, "{\"type\":\"string\",\"value\":\"\u{2026}\"}").contains("the answer"))
  assert_true(@norn_core.plan_classify_end_json("completed", false, "", true, "{\"type\":\"string\",\"value\":\"hi \u{2026}\"}").contains("\"result\":\"\""))
  assert_true(@norn_core.plan_classify_end_json("failed", true, "err", false, "null").contains("\"failed\":true"))
  assert_true(@norn_core.plan_build_wait_step_json(true, 1700000000000.0, "[{\"name\":\"ciFailed\",\"args\":[{\"type\":\"string\",\"value\":\"r\"}],\"labels\":{}}]").contains("2023-11-14"))
  assert_true(@norn_core.plan_build_wait_step_json(false, 0.0, "[]").contains("\"at\":null"))
  assert_true(
    @norn_core.plan_build_ask_step_json("{\"verb\":\"ask\",\"holder\":\"@Dan\",\"text\":\"hi\",\"by\":2000,\"openedAt\":1000,\"conditions\":{}}", "", false).contains("\"within\":1000"),
  )
  assert_true(
    @norn_core.plan_build_ask_step_json("{\"verb\":\"ask\",\"holder\":\"@Dan\",\"text\":\"hi\",\"by\":2000,\"openedAt\":1000,\"conditions\":{}}", "", true).contains("\"by\":\"1970-01-01T00:00:02.000Z\""),
  )
  let loop_ret = @norn_core.plan_find_loop_return_json(
    "[{\"waits\":{\"loop:a\":1},\"rounds\":\"r1\",\"stepAt\":\"1970-01-01T00:00:01.000Z\"}]",
    "{\"loop:a\":2}",
    "r2",
    true,
    5000.0,
  )
  assert_true(loop_ret.contains("\"matchedIndex\":0"))
  assert_true(loop_ret.contains("\"everyMs\":4000"))

  let grouped = @norn_core.plan_group_outcomes_json(
    "[{\"label\":\"Yes\",\"failure\":false},{\"label\":\"No\",\"failure\":false},{\"label\":\"declined\",\"failure\":true},{\"label\":\"could not\",\"failure\":true}]",
    "[{\"wayIndex\":0,\"steps\":[{\"kind\":\"end\",\"failed\":false,\"result\":\"a\"}]},{\"wayIndex\":1,\"steps\":[{\"kind\":\"end\",\"failed\":true,\"result\":\"b\"}]},{\"wayIndex\":2,\"steps\":[{\"kind\":\"end\",\"failed\":true,\"result\":\"c\"}]},{\"wayIndex\":3,\"steps\":[{\"kind\":\"end\",\"failed\":true,\"result\":\"d\"}]}]",
  )
  assert_true(grouped.contains("\"main\":\"Yes\""))
  assert_true(grouped.contains("No, otherwise"))
}

///|
test "norn_host covers blocks, libraries, holders, delivery, cards, questions, endings, branches, and streams" {
  assert_true(@norn_core.norn_host_interface().contains("ciFailed"))
  assert_eq(@norn_core.reserved_norn_library_names().length(), 9)
  assert_eq(@norn_core.norn_block_source("a", false, ""), "```norn run a")
  assert_eq(@norn_core.norn_block_source("a", true, "1"), "```norn 1 run a")

  // Block finalizers & programsIn & factsKey
  assert_true(@norn_core.finalize_norn_lib_blocks_json("[{\"name\":\"A\",\"source\":\"\"},{\"name\":\"A\",\"source\":\"\"}]").contains("Two library blocks"))
  assert_true(@norn_core.finalize_norn_fact_blocks_json("[{\"typeName\":\"T\",\"source\":\"\"},{\"typeName\":\"T\",\"source\":\"\"}]").contains("Two fact blocks"))
  assert_true(@norn_core.finalize_norn_run_blocks_json("[{\"name\":\"A\",\"source\":\"\"},{\"name\":\"A\",\"source\":\"\"}]").contains("Two blocks are named"))
  assert_eq(@norn_core.norn_programs_in_json("[]", 5), "null")
  assert_true(@norn_core.norn_programs_in_json("[{\"name\":\"a\"},{\"name\":\"b\"}]", 1).contains("\"refusal\""))
  assert_true(@norn_core.norn_programs_in_json("[{\"name\":\"a\"}]", 5).contains("\"index\":0"))
  assert_eq(@norn_core.page_facts_key_json("[{\"typeName\":\"T\",\"edition\":\"1\",\"source\":\"x\"}]"), "[[\"T\",\"1\",\"x\",\"\"]]")

  // Space libraries & AST refs & topological sort / cycle detection
  let space = @norn_core.collect_space_libraries_json(
    "[{\"pageId\":\"p1\",\"blocks\":[{\"name\":\"Foo\",\"source\":\"s1\"},{\"name\":\"Std\",\"source\":\"bad\"},{\"name\":\"Dup\",\"source\":\"d1\"},{\"name\":\"Prob\",\"source\":\"\",\"problem\":\"err\"}]},{\"pageId\":\"p2\",\"blocks\":[{\"name\":\"Dup\",\"source\":\"d2\"}]}]",
    true,
    "p3",
    "[{\"name\":\"Bar\",\"source\":\"s3\"}]",
  )
  assert_true(space.contains("\"Foo\":\"s1\""))
  assert_true(space.contains("\"Bar\":\"s3\""))
  assert_true(space.contains("conflicts with built-in"))
  assert_true(space.contains("defined on multiple pages"))

  let refs = @norn_core.collect_ast_module_refs_json(
    "{\"kind\":\"Program\",\"body\":[{\"kind\":\"Open\",\"module\":\"A\",\"span\":{}},{\"kind\":\"TypeName\",\"name\":\"B.t\"},{\"kind\":\"Constructor\",\"name\":\"C.X\"}]}",
  )
  assert_true(refs.contains("\"A\"") && refs.contains("\"B\"") && refs.contains("\"C\""))

  let topo = @norn_core.resolve_program_libraries_json(
    "[\"A\"]",
    "{\"A\":\"srcA\",\"B\":\"srcB\"}",
    "{\"A\":[\"B\",\"A\"],\"B\":[]}",
    "{}",
  )
  assert_true(topo.contains("\"order\":[\"B\",\"A\"]"))
  let cyc = @norn_core.resolve_program_libraries_json(
    "[\"A\"]",
    "{\"A\":\"srcA\",\"B\":\"srcB\"}",
    "{\"A\":[\"B\"],\"B\":[\"A\"]}",
    "{}",
  )
  assert_true(cyc.contains("Circular library dependency: A -> B -> A"))
  let prob = @norn_core.resolve_program_libraries_json("[\"A\"]", "{}", "{}", "{\"A\":\"broken\"}")
  assert_true(prob.contains("\"refusal\":\"broken\""))

  // Holders
  assert_true(@norn_core.is_agent_holder("@auto", 0))
  assert_true(@norn_core.is_agent_holder("@auto?", 0))
  assert_true(@norn_core.is_agent_holder("@claude", 1))
  assert_false(@norn_core.is_agent_holder("@dan", 0))
  assert_true(@norn_core.is_person_holder("@dan", 0))
  assert_false(@norn_core.is_person_holder("@claude", 1))
  assert_true(@norn_core.is_instance_holder("@claude:2"))
  assert_false(@norn_core.is_instance_holder("@claude:0"))
  assert_false(@norn_core.is_instance_holder("claude:2"))

  // Request words, action answer, app refusal, summon conditions
  assert_true(
    @norn_core.norn_request_words_json("{\"holder\":\"h\",\"text\":\"post\",\"verb\":\"prepare\",\"context\":\"hi\",\"action\":{\"app\":\"x\"}}", "X").contains("Approve post: hi"),
  )
  assert_true(
    @norn_core.norn_request_words_json("{\"holder\":\"h\",\"text\":\"q\",\"verb\":\"read\",\"action\":{\"app\":\"cf\"}}", "CF").contains("Read q"),
  )
  assert_true(
    @norn_core.norn_request_words_json("{\"holder\":\"h\",\"text\":\"p\",\"verb\":\"perform\",\"action\":{\"app\":\"x\"}}", "X").contains("Do p, as approved"),
  )
  assert_true(
    @norn_core.norn_action_answer_json("ok", true, "https://x", true, "{\"summary\":\"skip\",\"n\":1,\"f\":1.5,\"b\":true,\"u\":null,\"arr\":[1],\"obj\":{\"k\":\"v\"}}").contains("\"https://x\""),
  )
  assert_true(@norn_core.norn_app_refusal_str("{\"verb\":\"read\",\"action\":{\"app\":\"cf\",\"name\":\"missing\"}}", "[]").contains("no action"))
  assert_true(
    @norn_core.norn_app_refusal_str("{\"verb\":\"read\",\"action\":{\"app\":\"cf\",\"name\":\"w\"}}", "[{\"name\":\"w\",\"effect\":\"write\"}]").contains("not a read-only"),
  )
  assert_eq(
    @norn_core.norn_app_refusal_str("{\"verb\":\"perform\",\"action\":{\"app\":\"cf\",\"name\":\"w\"}}", "[{\"name\":\"w\",\"effect\":\"write\"}]"),
    "",
  )
  assert_true(
    @norn_core.summon_conditions_json("{\"repo\":\"acme/app\",\"param.mode_1\":\"a \\\"b\\\"\"}").contains("\"param.mode_1:\\\"a \\\"\\\"b\\\"\\\"\\\"\""),
  )
  assert_true(@norn_core.summon_conditions_json("{\"bogus\":\"1\"}").contains("does not know"))
  assert_true(@norn_core.summon_conditions_json("{\"repo\":\"a\\nb\"}").contains("cannot be written"))

  // Delivery, Card, Asking, PersonBody
  let typed_req = "{\"verb\":\"run\",\"holder\":\"@claude\",\"text\":\"Check ```code```\",\"about\":\"ab\",\"context\":\"ctx\",\"by\":1700000000000,\"conditions\":{\"repo\":\"a/b\"},\"delegatedBy\":\"@dan\",\"form\":{\"text\":\"R\",\"form\":{\"kind\":\"named\",\"name\":\"R\"},\"definitions\":{\"R\":{\"kind\":\"variant\",\"constructors\":[{\"name\":\"Ok\",\"args\":[{\"kind\":\"list\",\"element\":{\"kind\":\"tuple\",\"elements\":[{\"kind\":\"base\",\"name\":\"int\"}]}}]}]}}}}"
  let deliv = @norn_core.norn_delivery_json(
    typed_req,
    "rabc",
    "rabc",
    "{\"kept\":true,\"handedOn\":true,\"withPerson\":true,\"delegation\":{\"kind\":\"delegated\",\"to\":\"@claude\",\"from\":\"@dan\",\"reason\":\"pls\"}}",
  )
  assert_true(deliv.contains("````text"))
  assert_true(deliv.contains("dan delegated this request to you"))
  assert_true(deliv.contains("When writing Memory pages"))

  let deliv_ret = @norn_core.norn_delivery_json(
    "{\"verb\":\"choose\",\"holder\":\"@claude\",\"text\":\"pick\",\"options\":[{\"type\":\"variant\",\"name\":\"A\",\"args\":[]}],\"conditions\":{}}",
    "r2",
    "r2",
    "{\"there\":\"@claude:2\",\"atWork\":true,\"delegation\":{\"kind\":\"returned\",\"to\":\"@claude\",\"from\":\"@bob\",\"reason\":\"busy\"}}",
  )
  assert_true(deliv_ret.contains("bob, to whom you delegated"))
  assert_true(deliv_ret.contains("one of: A"))

  let card = @norn_core.norn_request_card_json(
    "{\"verb\":\"ask\",\"holder\":\"@claude\",\"text\":\"q\",\"about\":null,\"context\":null,\"options\":null,\"by\":1000,\"delegatedBy\":null}",
    "r1",
    "{\"kind\":\"agent\",\"instanceId\":\"inst-1\"}",
    "{\"asker\":\"dan\",\"otherwise\":\"No\",\"presentation\":{\"header\":\"H\",\"richOptions\":[{\"value\":\"Y\",\"label\":\"Yes\"}]}}",
  )
  assert_true(card.contains("\"holderInstanceId\":\"inst-1\""))
  assert_true(card.contains("\"options\":[\"Y\"]"))

  assert_eq(@norn_core.norn_asking_otherwise_json("| NoReply => Answered(Yes)", true), "\"Yes\"")
  assert_eq(@norn_core.norn_asking_otherwise_json("| NoReply => Answered(\"fallback\")", true), "\"fallback\"")
  assert_eq(@norn_core.norn_asking_otherwise_json("| NoReply => Answered(Yes)", false), "null")

  let pbody = @norn_core.norn_person_body_json(
    "{\"verb\":\"confirm\",\"holder\":\"@dan\",\"text\":\"Line 1 `code`\\nLine 2\",\"about\":\"a\",\"context\":\"c\",\"by\":1000,\"delegatedBy\":\"@bob\"}",
    "{\"asker\":\"claude\",\"otherwise\":\"No\",\"presentation\":{\"selectionMode\":\"multiple\",\"richOptions\":[{\"value\":\"A\",\"label\":\"Opt A\"}]}}",
    "{\"kind\":\"delegated\",\"to\":\"@dan\",\"from\":\"@bob\"}",
  )
  assert_true(pbody.contains("@dan Line 1 code"))
  assert_true(pbody.contains("one or more of: Opt A"))
  assert_true(pbody.contains("without an answer, No"))

  // Reply formatting & outcomes & resolution
  assert_eq(@norn_core.format_norn_reply_value_str("{\"type\":\"record\",\"fields\":{\"text\":{\"type\":\"string\",\"value\":\"hello\"}}}"), "hello")
  assert_eq(@norn_core.format_norn_reply_text_json("{\"tag\":\"Answered\",\"value\":{\"type\":\"string\",\"value\":\"x\"}}", false, "", true), "null")
  assert_true(@norn_core.format_norn_reply_text_json("{\"tag\":\"NoReply\"}", true, "No", false).contains("so No"))
  assert_true(@norn_core.format_norn_reply_text_json("{\"tag\":\"Cancelled\"}", false, "", false).contains("no longer asks"))
  assert_true(@norn_core.format_norn_reply_text_json("{\"tag\":\"Revoked\"}", false, "", false).contains("lost the authority"))
  assert_true(@norn_core.norn_outcome_text_str("@dan", "{\"tag\":\"Answered\",\"value\":{\"type\":\"string\",\"value\":\"ok\"}}", false, "").contains("@dan answered: ok"))
  assert_true(@norn_core.norn_outcome_text_str("@dan", "{\"tag\":\"Refused\",\"reason\":\"nope\"}", false, "").contains("@dan declined: nope"))
  assert_true(@norn_core.norn_outcome_text_str("@dan", "{\"tag\":\"Broke\",\"reason\":\"err\"}", false, "").contains("err"))
  assert_true(@norn_core.norn_request_resolution_json("{\"holder\":\"@dan\",\"actorKind\":\"person\",\"actorId\":\"u1\",\"reply\":{\"tag\":\"Answered\",\"value\":{\"type\":\"string\",\"value\":\"Yes\"}},\"selectedValues\":[\"Yes\"],\"resolvedFormAnswers\":{\"q\":[\"Yes\"]},\"delegatedBy\":\"@b\",\"answerMessageId\":\"m1\"}").contains("\"formAnswers\""))
  assert_true(@norn_core.norn_request_resolution_json("{\"holder\":\"@dan\",\"actorKind\":\"person\",\"reply\":{\"tag\":\"Refused\",\"reason\":\"no\"}}").contains("\"status\":\"refused\""))
  assert_true(@norn_core.norn_request_resolution_json("{\"holder\":\"@dan\",\"actorKind\":\"agent\",\"reply\":{\"tag\":\"Broke\",\"reason\":\"err\"}}").contains("\"status\":\"broke\""))
  assert_true(@norn_core.norn_request_resolution_json("{\"holder\":\"@dan\",\"actorKind\":\"person\",\"reply\":{\"tag\":\"NoReply\"},\"otherwise\":\"No\"}").contains("\"status\":\"no_reply\""))
  assert_true(@norn_core.norn_request_resolution_json("{\"holder\":\"@dan\",\"actorKind\":\"person\",\"reply\":{\"tag\":\"Cancelled\"}}").contains("\"status\":\"cancelled\""))
  assert_true(@norn_core.norn_request_resolution_json("{\"holder\":\"@dan\",\"actorKind\":\"person\",\"reply\":{\"tag\":\"Revoked\"}}").contains("\"status\":\"revoked\""))

  // Question & Harness question builders
  assert_true(@norn_core.extract_body_bullet_lines_json("Pick one:\n- Alpha\n* Beta").contains("\"Alpha\""))
  assert_true(@norn_core.extract_body_bullet_lines_json("Just text\n- Only one").contains("\"bullets\":[]"))
  assert_true(@norn_core.norn_question_build_json("{\"verb\":\"ask\",\"who\":\"bad\",\"prompt\":\"hi\",\"askGateOk\":true}").contains("Name whom"))
  assert_true(@norn_core.norn_question_build_json("{\"verb\":\"ask\",\"who\":\"@dan\",\"prompt\":\"hi\",\"by\":\"bad\",\"askGateOk\":true}").contains("--by is a duration"))
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"by\":\"2026-11-20T09:00Z\",\"otherwise\":\"Fast\",\"richOptions\":[{\"value\":\"Fast\",\"label\":\"Fast\"},{\"value\":\"Slow\",\"label\":\"Slow\"}],\"askGateOk\":true}").contains("type choice = Fast | Slow"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"by\":\"4h\",\"otherwise\":\"Opt 1\",\"header\":\"Mode\",\"multiple\":true,\"allowOther\":true,\"suggestions\":[\"x\"],\"richOptions\":[{\"value\":\"Opt 1\",\"label\":\"Opt 1\",\"description\":\"desc\"},{\"value\":\"Opt 2\",\"label\":\"Opt 2\"}],\"askGateOk\":true}").contains("ask(@dan"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"richOptions\":[{\"value\":\"A\",\"label\":\"A\"}],\"askGateOk\":false}").contains("two or more"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"confirm\",\"who\":\"@dan\",\"prompt\":\"Go?\",\"otherwise\":\"Yes\",\"richOptions\":[{\"value\":\"Yes\",\"label\":\"Yes\"},{\"value\":\"No\",\"label\":\"No\"}],\"askGateOk\":true}").contains("needs --by"),
  )
  assert_eq(@norn_core.norn_harness_question_prompt_json("[{\"label\":\"Q1\"},{\"label\":\"Q2\"}]"), "1. Q1\n2. Q2")
  assert_true(
    @norn_core.norn_harness_question_build_json("@dan", "[{\"label\":\"Q1\",\"header\":\"H\",\"selectionMode\":\"single\",\"allowOther\":true,\"options\":[{\"value\":\"A\",\"label\":\"A\"}]}]", "{\"kind\":\"claude\"}").contains("ask(@dan"),
  )
  assert_true(@norn_core.norn_harness_question_build_json("bad", "[]", "{}").contains("\"refusal\""))

  // Endings, page end, delegation refusal, seenEvents compaction, branches, carryover, streams
  assert_eq(@norn_core.norn_end_body_str("null", true), "Ended.")
  assert_eq(@norn_core.norn_end_body_str("{\"status\":\"completed\",\"result\":{\"type\":\"int\",\"value\":\"1\"}}", false), "The program finished: 1")
  assert_eq(@norn_core.norn_end_body_str("{\"status\":\"failed\",\"error\":\"boom\"}", true), "Stopped: boom")
  assert_eq(@norn_core.norn_end_body_str("{\"status\":\"failed\",\"result\":{\"type\":\"string\",\"value\":\"bad\"}}", false), "The program ended without its result: bad")
  assert_true(@norn_core.norn_end_delivery_json(true, "i1", false, "[]").contains("\"onlyInstanceId\":\"i1\""))
  assert_true(@norn_core.norn_end_delivery_json(false, "", true, "[\"u1\"]").contains("\"waitsOn\":[\"u1\"]"))
  assert_eq(@norn_core.norn_end_delivery_json(false, "", false, "[]"), "{\"quiet\":true}")
  assert_eq(@norn_core.plain_result_str("{\"type\":\"variant\",\"name\":\"Answered\",\"args\":[{\"type\":\"string\",\"value\":\"ok\"}]}"), "ok")

  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"completed\",\"result\":{\"type\":\"string\",\"value\":\"done\"}},\"requests\":[{\"holder\":\"@claude\",\"isPersonHolder\":false,\"settledAt\":1,\"reply\":{\"tag\":\"Answered\",\"value\":{\"type\":\"string\",\"value\":\"done\"}}}],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":\"dan\"}}",
      "{}",
    ).contains("\"Finished.\""),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":null},\"requests\":[{\"holder\":\"@claude\",\"isPersonHolder\":false,\"text\":\"do work\",\"settledAt\":1,\"reply\":{\"tag\":\"Broke\",\"reason\":\"crash\"}}],\"people\":[{\"userId\":\"u1\",\"name\":\"@dan\"}],\"authority\":{\"userId\":\"u1\",\"name\":\"dan\"}}",
      "{}",
    ).contains("claude, asked"),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":null},\"requests\":[{\"holder\":\"@app\",\"isPersonHolder\":false,\"text\":\"post\",\"action\":{\"app\":\"x\"},\"settledAt\":1,\"reply\":{\"tag\":\"Refused\",\"reason\":\"no\"}}],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":\"dan\"}}",
      "{\"x\":\"X\"}",
    ).contains("X post declined: no"),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":\"Stopped in the conversation\"},\"requests\":[],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":null}}",
      "{}",
    ).contains("\"waitsOn\":[]"),
  )

  assert_true(@norn_core.delegation_refusal_str(0, "bad", false, false, false).contains("cannot deliver"))
  assert_true(@norn_core.delegation_refusal_str(1, "@dan", false, true, false).contains("is a person"))
  assert_eq(@norn_core.delegation_refusal_str(1, "@claude", true, false, false), "")

  assert_true(@norn_core.compact_norn_seen_events_json("{\"a\":10,\"b\":90,\"c\":95}", 100.0, 50.0, 1).contains("\"dropped\":2"))
  assert_true(@norn_core.compact_norn_seen_events_json("{\"a\":1}", 100.0, 10.0, 10).contains("\"deleteField\":true"))
  assert_true(@norn_core.compact_norn_seen_events_json("{}", 100.0, 10.0, 10).contains("\"deleteField\":true"))

  let branches = @norn_core.norn_step_plan_branches_json(
    "{\"latestPassBranches\":[{\"loop\":\"loop:each\",\"partition\":\"\\\"p1\\\"\",\"scope\":\"loop:each/p1\"}],\"requests\":[{\"id\":\"sp1\",\"verb\":\"spawn\",\"text\":\"child\",\"spawnScope\":\"loop:loop:each/p1/s1\",\"reply\":null},{\"id\":\"r1\",\"verb\":\"ask\",\"scope\":\"loop:each/p1/s1\",\"reply\":null},{\"id\":\"r2\",\"verb\":\"ask\",\"spawnOwner\":\"sp1\",\"reply\":null}],\"existingRequestBranches\":{}}",
  )
  assert_true(branches.contains("\"each:p1/spawn:child\""))
  assert_true(branches.contains("\"r1\":\"each:p1/spawn:child\""))
  assert_true(branches.contains("\"r2\":\"each:p1/spawn:child\""))

  assert_true(
    @norn_core.norn_step_extract_v2_carryover_json("{\"loop:0\":{\"value\":{\"lastTimerAt\":100,\"timerSpec\":\"1h\",\"sealedRounds\":2,\"sealedTimerInstants\":[100],\"streams\":{\"s\":1}}},\"other\":{}}").contains("\"sealedRounds\":2"),
  )

  assert_true(@norn_core.norn_step_abandoned_reason(true, "prepare", false, "h", false).contains("30 days"))
  assert_true(@norn_core.norn_step_abandoned_reason(true, "read", false, "h", false).contains("read stopped"))
  assert_true(@norn_core.norn_step_abandoned_reason(true, "perform", false, "h", false).contains("not tried again"))
  assert_true(@norn_core.norn_step_abandoned_reason(false, "ask", true, "@dan", false).contains("no longer read"))
  assert_true(@norn_core.norn_step_abandoned_reason(false, "run", false, "@claude", true).contains("second time"))
  assert_true(@norn_core.norn_step_abandoned_reason(false, "run", false, "@claude", false).contains("ended without an answer"))

  // Streams
  let ev_stream = "{\"type\":\"source\",\"kind\":\"stream\",\"name\":\"Events.events\",\"args\":[{\"type\":\"variant\",\"name\":\"EventKind\",\"args\":[{\"type\":\"string\",\"value\":\"github\"},{\"type\":\"string\",\"value\":\"issues.opened\"}]}],\"labels\":{\"source\":{\"type\":\"string\",\"value\":\"a/b\"},\"subject\":{\"type\":\"string\",\"value\":\"s1\"}}}"
  assert_true(@norn_core.is_norn_stream_json(ev_stream))
  assert_false(@norn_core.is_norn_stream_json("{\"type\":\"unit\"}"))
  assert_true(@norn_core.matches_events_stream_json(ev_stream, "github", "issues.opened", true, "a/b", true, "s1"))
  assert_false(@norn_core.matches_events_stream_json(ev_stream, "github", "issues.opened", false, "", true, "s1"))
  assert_true(@norn_core.matches_github_stream_json("{\"name\":\"ciFailed\",\"args\":[{\"type\":\"string\",\"value\":\"a/b\"}]}", "ci-failed", "a/b"))
  assert_true(@norn_core.matches_github_stream_json("{\"name\":\"prMerged\",\"args\":[{\"type\":\"string\",\"value\":\"a/b\"}]}", "merged", "a/b"))
  assert_true(@norn_core.matches_app_stream_json("{\"name\":\"appEvent\",\"args\":[{\"type\":\"string\",\"value\":\"sentry\"}],\"labels\":{\"feature\":{\"type\":\"string\",\"value\":\"alert\"}}}", "sentry", "alert"))
  assert_true(@norn_core.matches_app_stream_json("{\"name\":\"appEvent\",\"args\":[{\"type\":\"string\",\"value\":\"sentry\"}],\"labels\":{}}", "sentry", "any"))
}

///|
test "norn_json_utils and evaluated_value edge cases achieve complete branch coverage" {
  // Top-level compact_type_label + norn_value_show for every Value type
  let all_types = [
    "{\"type\":\"unit\"}",
    "{\"type\":\"bool\",\"value\":true}",
    "{\"type\":\"bool\",\"value\":false}",
    "{\"type\":\"int\",\"value\":\"0\"}",
    "{\"type\":\"int\",\"value\":\"+5\"}",
    "{\"type\":\"int\",\"value\":\"\"}",
    "{\"type\":\"int\",\"value\":\"-\"}",
    "{\"type\":\"int\",\"value\":\"999999999999999999999\"}",
    "{\"type\":\"float\",\"value\":\"2.25\"}",
    "{\"type\":\"float\",\"value\":\"\"}",
    "{\"type\":\"string\",\"value\":\"  hello   world  \"}",
    "{\"type\":\"time\",\"value\":\"0\"}",
    "{\"type\":\"time\"}",
    "{\"type\":\"time\",\"value\":\"-62167219200000\"}",
    "{\"type\":\"duration\",\"value\":\"60000\"}",
    "{\"type\":\"participant\",\"name\":\"dan\",\"instance\":null,\"labels\":{}}",
    "{\"type\":\"participant\",\"name\":\"anyOf\",\"instance\":null,\"labels\":{\"of\":{\"type\":\"string\",\"value\":\"a\"},\"except\":null}}",
    "{\"type\":\"participant\",\"name\":\"anyOf\",\"instance\":null,\"labels\":{}}",
    "{\"type\":\"ref\",\"kind\":\"channel\",\"value\":\"c1\"}",
    "{\"type\":\"list\",\"values\":[{\"type\":\"int\",\"value\":\"1\"}]}",
    "{\"type\":\"tuple\",\"values\":[{\"type\":\"bool\",\"value\":true},{\"type\":\"unit\"}]}",
    "{\"type\":\"record\",\"fields\":{\"a\":{\"type\":\"int\",\"value\":\"1\"},\"b\":{\"type\":\"string\",\"value\":\"x\"}}}",
    "{\"type\":\"variant\",\"name\":\"Pair\",\"args\":[{\"type\":\"int\",\"value\":\"1\"},{\"type\":\"bool\",\"value\":false}]}",
    "{\"type\":\"variant\",\"name\":\"Answered\",\"args\":[{\"type\":\"int\",\"value\":\"1\"},{\"type\":\"int\",\"value\":\"2\"}]}",
    "{\"type\":\"variant\",\"name\":\"Answered\"}",
    "{\"type\":\"closure\",\"node\":\"n\"}",
    "{\"type\":\"builtin\",\"name\":\"map\"}",
    "{\"type\":\"request\",\"id\":\"r1\"}",
    "{\"type\":\"source\",\"kind\":\"fact\",\"name\":\"Holds.members\",\"args\":[],\"labels\":{}}",
    "{\"type\":\"opaque\",\"library\":\"L\",\"typeName\":\"T\"}",
    "{\"type\":\"unknown\"}",
    "{}",
    "123",
  ]
  for v in all_types {
    let _ = @norn_core.norn_value_to_evaluated_value_json(v)
    let _ = @norn_core.format_norn_reply_value_str(v)
    let _ = @norn_core.summarize_norn_value_shape_json(v)
  }
  assert_eq(@norn_core.format_norn_reply_value_str("123"), "")
  assert_eq(@norn_core.format_norn_reply_value_str("{\"type\":\"record\",\"fields\":{\"text\":{\"type\":\"int\",\"value\":\"1\"}}}"), "{text: 1}")
  assert_eq(@norn_core.format_norn_reply_value_str("{\"type\":\"record\"}"), "{}")
  assert_eq(@norn_core.summarize_norn_value_shape_json("123"), "")
  assert_eq(@norn_core.summarize_norn_value_shape_json("{}"), "")
  assert_eq(@norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"body\":123}}"), "ok")
  assert_eq(@norn_core.summarize_norn_value_shape_json("{\"type\":\"record\",\"fields\":{\"digest\":null}}"), "ok")

  // extract_app_request_effect_json edge cases (default api_read GET, query without =, bad modifiers, trailing space, non-record input)
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\",\"input\":{\"type\":\"record\",\"fields\":{\"target\":{\"type\":\"string\",\"value\":\"/v1/items?flag&k=v\"},\"text\":{\"type\":\"string\",\"value\":\"   \"}}}}}",
      "G",
      false,
      "",
    ).contains("\"method\":\"GET\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\",\"input\":{\"type\":\"record\",\"fields\":{\"target\":{\"type\":\"string\",\"value\":\"/v1/items?=\"}}}}}",
      "G",
      false,
      "",
    ).contains("\"target\":\"/v1/items?=\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\",\"input\":{\"type\":\"record\",\"fields\":{\"text\":{\"type\":\"string\",\"value\":\"select='abc'trailing\"}}}}}",
      "G",
      false,
      "",
    ).contains("\"appId\":\"g\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\",\"input\":{\"type\":\"record\",\"fields\":{\"text\":{\"type\":\"string\",\"value\":\"notamodifier\"}}}}}",
      "G",
      false,
      "",
    ).contains("\"appId\":\"g\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\",\"input\":{\"type\":\"record\",\"fields\":{\"text\":{\"type\":\"string\",\"value\":\"select=a   \"}}}},\"reply\":{\"tag\":\"Answered\"}}",
      "G",
      false,
      "",
    ).contains("\"select\":\"a\""),
  )
  assert_true(
    @norn_core.extract_app_request_effect_json(
      "{\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\",\"input\":{\"type\":\"string\",\"value\":\"x\"}},\"reply\":{\"tag\":\"Refused\"}}",
      "G",
      false,
      "",
    ).contains("\"method\":\"GET\""),
  )
  assert_eq(
    @norn_core.extract_app_request_effect_json(
      "{\"action\":{\"app\":\"g\",\"name\":\"api_read\"}}",
      "G",
      false,
      "",
    ),
    "",
  )
  // Libraries edge cases
  assert_true(
    @norn_core.norn_action_statement_json(
      "x",
      "publish_video",
      "{\"type\":\"record\",\"fields\":{\"account\":{\"type\":\"int\",\"value\":\"1\"}}}",
    ).contains("account, text, video"),
  )
  assert_true(
    @norn_core.extract_gmail_event_data_json(
      "m3",
      "x@y.com",
      true,
      "To: a@b.io\nCc: unique_cc@b.io\nDelivered-To: bad@1\nSubject:\nFrom:",
    ).contains("unique_cc@b.io"),
  )
  assert_true(@norn_core.build_connector_event_manifests_json("bad").contains("\"app\":\"github\""))
}

///|
test "norn_trace edge cases cover inline formatting, tainted scalars, callStack anchors, and line dedup" {
  let span = fn(s : Int, e : Int) -> String {
    "{\"start\":{\"line\":" + s.to_string() + ",\"column\":1},\"end\":{\"line\":" + e.to_string() + ",\"column\":10}}"
  }
  let long_str = StringBuilder()
  for i = 0; i < 90; i = i + 1 {
    long_str.write_char('x')
  }
  let body = "[" +
    "{\"__id\":\"l1\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p1\",\"kind\":\"VarPattern\",\"name\":\"priv\",\"span\":" + span(1, 1) + "},\"value\":{\"__id\":\"c1\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q1\",\"kind\":\"QualifiedIdentifier\",\"module\":\"Actions\",\"name\":\"read\",\"span\":" + span(1, 1) + "},\"args\":[],\"span\":" + span(1, 1) + "},\"span\":" + span(1, 1) + "}," +
    "{\"__id\":\"l2\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p2\",\"kind\":\"VarPattern\",\"name\":\"t_int\",\"span\":" + span(2, 2) + "},\"value\":{\"__id\":\"c2\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q2\",\"kind\":\"QualifiedIdentifier\",\"module\":\"Custom\",\"name\":\"fn\",\"span\":" + span(2, 2) + "},\"args\":[{\"__id\":\"id2\",\"kind\":\"Identifier\",\"name\":\"priv\",\"span\":" + span(2, 2) + "}],\"span\":" + span(2, 2) + "},\"span\":" + span(2, 2) + "}," +
    "{\"__id\":\"l3\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p3\",\"kind\":\"VarPattern\",\"name\":\"t_none\",\"span\":" + span(3, 3) + "},\"value\":{\"__id\":\"v3\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(3, 3) + "},\"span\":" + span(3, 3) + "}," +
    "{\"__id\":\"l4\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p4\",\"kind\":\"VarPattern\",\"name\":\"v_long\",\"span\":" + span(4, 4) + "},\"value\":{\"__id\":\"v4\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(4, 4) + "},\"span\":" + span(4, 4) + "}," +
    "{\"__id\":\"l5\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p5\",\"kind\":\"VarPattern\",\"name\":\"v_time\",\"span\":" + span(5, 5) + "},\"value\":{\"__id\":\"v5\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(5, 5) + "},\"span\":" + span(5, 5) + "}," +
    "{\"__id\":\"l6\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p6\",\"kind\":\"VarPattern\",\"name\":\"v_dur\",\"span\":" + span(6, 6) + "},\"value\":{\"__id\":\"v6\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(6, 6) + "},\"span\":" + span(6, 6) + "}," +
    "{\"__id\":\"l7\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p7\",\"kind\":\"VarPattern\",\"name\":\"v_act\",\"span\":" + span(7, 7) + "},\"value\":{\"__id\":\"v7\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(7, 7) + "},\"span\":" + span(7, 7) + "}," +
    "{\"__id\":\"l8\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p8\",\"kind\":\"VarPattern\",\"name\":\"v_some_c\",\"span\":" + span(8, 8) + "},\"value\":{\"__id\":\"v8\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(8, 8) + "},\"span\":" + span(8, 8) + "}," +
    "{\"__id\":\"l9\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p9\",\"kind\":\"VarPattern\",\"name\":\"v_v0\",\"span\":" + span(9, 9) + "},\"value\":{\"__id\":\"v9\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(9, 9) + "},\"span\":" + span(9, 9) + "}," +
    "{\"__id\":\"l10\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p10\",\"kind\":\"VarPattern\",\"name\":\"v_v2\",\"span\":" + span(10, 10) + "},\"value\":{\"__id\":\"v10\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(10, 10) + "},\"span\":" + span(10, 10) + "}," +
    "{\"__id\":\"l11\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p11\",\"kind\":\"WildcardPattern\",\"span\":" + span(11, 11) + "},\"value\":{\"__id\":\"v11\",\"kind\":\"IntLiteral\",\"value\":\"1\",\"span\":" + span(11, 11) + "},\"span\":" + span(11, 11) + "}," +
    // Two statements on SAME line 12 to exercise anchor-line priority dedup
    "{\"__id\":\"s12a\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q12a\",\"kind\":\"Identifier\",\"name\":\"f\",\"span\":" + span(12, 12) + "},\"args\":[],\"span\":" + span(12, 12) + "}," +
    "{\"__id\":\"s12b\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q12b\",\"kind\":\"Identifier\",\"name\":\"g\",\"span\":" + span(12, 12) + "},\"args\":[],\"span\":" + span(12, 12) + "}," +
    // Statement on line 13 after halted line 12 -> unreached
    "{\"__id\":\"s13\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q13\",\"kind\":\"Identifier\",\"name\":\"h\",\"span\":" + span(13, 13) + "},\"args\":[],\"span\":" + span(13, 13) + "}" +
    "]"
  let user_nodes = "[\"l1\",\"p1\",\"c1\",\"q1\",\"l2\",\"p2\",\"c2\",\"q2\",\"id2\",\"l3\",\"p3\",\"v3\",\"l4\",\"p4\",\"v4\",\"l5\",\"p5\",\"v5\",\"l6\",\"p6\",\"v6\",\"l7\",\"p7\",\"v7\",\"l8\",\"p8\",\"v8\",\"l9\",\"p9\",\"v9\",\"l10\",\"p10\",\"v10\",\"l11\",\"p11\",\"v11\",\"s12a\",\"q12a\",\"s12b\",\"q12b\",\"s13\",\"q13\"]"
  let requests = "[" +
    "{\"id\":\"r1\",\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\"},\"site\":\"non_user\",\"callStack\":[\"c1\"],\"reply\":{\"tag\":\"NoReply\"}}," +
    "{\"id\":\"r2\",\"verb\":\"ask\",\"site\":\"s12a\",\"reply\":{\"tag\":\"Answered\",\"value\":{\"type\":\"string\",\"value\":\"ok\"}}}," +
    "{\"id\":\"r3\",\"verb\":\"ask\",\"site\":\"s12b\",\"reply\":{\"tag\":\"Broke\",\"reason\":\"err\"}}" +
    "]"
  let observed = "{" +
    "\"replayed\":true," +
    "\"requestSites\":[]," +
    "\"events\":[" +
      "{\"kind\":\"bind\",\"node\":\"l2\",\"value\":{\"type\":\"int\",\"value\":\"7\"}}," +
      "{\"kind\":\"bind\",\"node\":\"l3\",\"value\":{\"type\":\"variant\",\"name\":\"None\",\"args\":[]}}," +
      "{\"kind\":\"bind\",\"node\":\"l4\",\"value\":{\"type\":\"string\",\"value\":\"" + long_str.to_string() + "\"}}," +
      "{\"kind\":\"bind\",\"node\":\"l5\",\"value\":{\"type\":\"time\",\"value\":\"1700000000000\"}}," +
      "{\"kind\":\"bind\",\"node\":\"l6\",\"value\":{\"type\":\"duration\",\"value\":\"60000\"}}," +
      "{\"kind\":\"bind\",\"node\":\"l7\",\"value\":{\"type\":\"variant\",\"name\":\"Action\",\"args\":[]}}," +
      "{\"kind\":\"bind\",\"node\":\"l8\",\"value\":{\"type\":\"variant\",\"name\":\"Some\",\"args\":[{\"type\":\"list\",\"values\":[]}]}}," +
      "{\"kind\":\"bind\",\"node\":\"l9\",\"value\":{\"type\":\"variant\",\"name\":\"Ready\",\"args\":[]}}," +
      "{\"kind\":\"bind\",\"node\":\"l10\",\"value\":{\"type\":\"variant\",\"name\":\"Pair\",\"args\":[{\"type\":\"int\",\"value\":\"1\"},{\"type\":\"int\",\"value\":\"2\"}]}}," +
      "{\"kind\":\"bind\",\"node\":\"l11\",\"value\":{\"type\":\"bool\",\"value\":false}}," +
      "{\"kind\":\"try\",\"node\":\"s12a\",\"failed\":true,\"value\":{\"type\":\"int\",\"value\":\"404\"}}," +
      "{\"kind\":\"evalEnd\",\"node\":\"non_user\",\"failed\":false,\"value\":{\"type\":\"unit\"}}" +
    "]," +
    "\"fibers\":[]" +
    "}"
  let payload = "{\"userNodes\":" + user_nodes + ",\"body\":" + body + ",\"observed\":" + observed + ",\"sortedRequests\":" + requests + ",\"requests\":" + requests + "}"
  let bindings = @norn_core.resolve_request_bindings_from_trace_json(payload)
  assert_true(bindings.contains("\"r1\":\"priv\""))
  let trace = @norn_core.project_program_trace_json(payload)
  assert_true(trace.contains("\"inlineText\":\"7\""))
  assert_true(trace.contains("\"inlineText\":\"None\""))
  assert_true(trace.contains("\"inlineText\":\"Some(\u{2026})\""))
  assert_true(trace.contains("\"inlineText\":\"Ready\""))
  assert_true(trace.contains("\"inlineText\":\"1m\""))
  assert_true(trace.contains("\"status\":\"unreached\""))
  assert_eq(@norn_core.project_program_trace_json("{\"userNodes\":[],\"body\":[],\"observed\":{},\"sortedRequests\":[]}"), "null")
}

///|
test "norn_plan edge cases cover all waysText modes, sort keys, loop misses, and fallbacks" {
  // All given -> "answered", partial failed -> explicit label, single group -> main: null
  let g1 = @norn_core.plan_group_outcomes_json(
    "[{\"label\":\"A\",\"failure\":false},{\"label\":\"B\",\"failure\":false},{\"label\":\"declined\",\"failure\":true},{\"label\":\"could not\",\"failure\":true}]",
    "[{\"wayIndex\":0,\"steps\":[{\"kind\":\"end\",\"failed\":false}]},{\"wayIndex\":1,\"steps\":[{\"kind\":\"end\",\"failed\":false}]},{\"wayIndex\":2,\"steps\":[{\"kind\":\"end\",\"failed\":true}]},{\"wayIndex\":3,\"steps\":[{\"kind\":\"more\"}]}]",
  )
  assert_true(g1.contains("\"main\":\"answered\""))
  assert_true(g1.contains("\"when\":\"declined\""))
  let g_single = @norn_core.plan_group_outcomes_json(
    "[{\"label\":\"A\",\"failure\":false}]",
    "[{\"wayIndex\":0,\"steps\":[{\"kind\":\"end\",\"failed\":false}]}]",
  )
  assert_true(g_single.contains("\"main\":null"))
  assert_true(@norn_core.plan_group_outcomes_json("bad", "bad").contains("\"main\":null"))
  assert_true(@norn_core.plan_group_outcomes_json("[]", "[{\"wayIndex\":9,\"steps\":[]}]").contains("\"main\":null"))

  // js_json_to_sort_key via plan_rounds_handled_json (Null, False, Float, Object, continuation together)
  let r_leg = @norn_core.plan_rounds_handled_json(
    "{\"entries\":{\"a/handled\":{\"value\":null},\"b/handled\":{\"value\":false},\"c/handled\":{\"value\":1.5},\"d/handled\":{\"value\":{\"k\":1}},\"e/handled\":{\"value\":[1,2]}}}",
  )
  assert_true(r_leg.contains("a/handled") && r_leg.contains("d/handled"))
  let r_cont = @norn_core.plan_rounds_handled_json(
    "{\"continuation\":{\"fibers\":{\"f0\":{\"id\":\"f0\",\"wait\":{\"kind\":\"together\",\"loopId\":\"l0\",\"state\":{\"sealedRounds\":1}},\"loops\":[]}}}}",
  )
  assert_true(r_cont.contains("f0:l0"))
  assert_eq(@norn_core.plan_rounds_handled_json("bad"), "[]")
  assert_eq(@norn_core.plan_waits_begun_json("bad"), "{}")

  // Loop return: same rounds skipped, no match, has_at=false, invalid ISO stepAt
  assert_true(
    @norn_core.plan_find_loop_return_json(
      "[{\"waits\":{\"a\":1},\"rounds\":\"r1\",\"stepAt\":\"bad-iso\"},{\"waits\":{\"a\":1},\"rounds\":\"r0\",\"stepAt\":\"bad-iso\"}]",
      "{\"a\":2}",
      "r1",
      true,
      5000.0,
    ).contains("\"hasEvery\":false"),
  )
  assert_true(
    @norn_core.plan_find_loop_return_json(
      "[{\"waits\":{\"a\":5},\"rounds\":\"r0\",\"stepAt\":null}]",
      "{\"a\":2}",
      "r1",
      false,
      0.0,
    ).contains("\"matchedIndex\":-1"),
  )
  assert_true(@norn_core.plan_find_loop_return_json("bad", "bad", "r", false, 0.0).contains("\"matchedIndex\":-1"))

  // Mid-range budget, classify_end fallbacks, ask with options & no by, sample fallbacks
  assert_eq(@norn_core.plan_pass_budget(200000), 100)
  assert_eq(@norn_core.plan_pass_budget(0), 300)
  assert_true(@norn_core.plan_classify_end_json("completed", false, "", true, "{\"type\":\"unit\"}").contains("\"result\":\"\""))
  assert_true(@norn_core.plan_classify_end_json("completed", false, "", false, "null").contains("\"result\":\"\""))
  assert_true(
    @norn_core.plan_build_ask_step_json(
      "{\"verb\":\"choose\",\"holder\":\"@dan\",\"text\":\"q\",\"options\":[{\"type\":\"variant\",\"name\":\"A\",\"args\":[]}],\"by\":null,\"openedAt\":0,\"conditions\":{}}",
      "",
      false,
    ).contains("\"options\":[\"A\"]"),
  )
  assert_eq(@norn_core.plan_build_ask_step_json("bad", "", false), "{}")
  assert_eq(@norn_core.plan_same_flow_json("bad"), "[]")
  assert_eq(@norn_core.plan_stream_text_json("bad"), "")
  assert_true(@norn_core.plan_sample_value_json("bad", "bad", 0).contains("\u{2026}"))
  assert_true(@norn_core.plan_request_answers_json("bad", "[]", false, "null") == "[]")
}

///|
test "norn_host edge cases cover forms, cards, personBody, questions, pageEnd, branches, and streams" {
  // form_report_text with record + host definitions + ask/confirm/judge/run(null/string/host)
  let rec_req = "{\"verb\":\"run\",\"holder\":\"@claude\",\"text\":\"do\",\"conditions\":{},\"form\":{\"text\":\"Out\",\"form\":{\"kind\":\"named\",\"name\":\"Out\"},\"definitions\":{\"Out\":{\"kind\":\"record\",\"fields\":[{\"name\":\"x\",\"form\":{\"kind\":\"base\",\"name\":\"int\"}},{\"name\":\"y\",\"form\":{\"kind\":\"any\"}}]},\"H\":{\"kind\":\"host\"}}}}"
  assert_true(@norn_core.norn_delivery_json(rec_req, "r1", "r1", "{}").contains("Out = {x: int, y: _}"))
  assert_true(@norn_core.norn_delivery_json("{\"verb\":\"ask\",\"holder\":\"@claude\",\"text\":\"hi\",\"conditions\":{}}", "r1", "r1", "{}").contains("any text"))
  assert_true(@norn_core.norn_delivery_json("{\"verb\":\"ask\",\"holder\":\"@claude\",\"text\":\"hi\",\"conditions\":{}}", "r1", "r1", "{}").contains("People read your answer on this card"))
  let confirm_deliv = @norn_core.norn_delivery_json("{\"verb\":\"confirm\",\"holder\":\"@claude\",\"text\":\"hi\",\"conditions\":{}}", "r1", "r1", "{}")
  assert_true(confirm_deliv.contains("Yes or No"))
  assert_false(confirm_deliv.contains("People read your answer on this card"))
  assert_true(@norn_core.norn_delivery_json("{\"verb\":\"judge\",\"holder\":\"@claude\",\"text\":\"hi\",\"conditions\":{}}", "r1", "r1", "{}").contains("true or false"))
  let free_run_deliv = @norn_core.norn_delivery_json("{\"verb\":\"run\",\"holder\":\"@claude\",\"text\":\"hi\",\"conditions\":{},\"form\":null}", "r1", "r1", "{}")
  assert_true(free_run_deliv.contains("any text: your report"))
  assert_true(free_run_deliv.contains("People read your answer on this card"))
  assert_true(@norn_core.norn_delivery_json("{\"verb\":\"run\",\"holder\":\"@claude\",\"text\":\"hi\",\"conditions\":{},\"form\":{\"text\":\"string\",\"form\":{\"kind\":\"base\",\"name\":\"string\"},\"definitions\":{}}}", "r1", "r1", "{}").contains("any text: your report"))
  assert_true(@norn_core.norn_delivery_json("{\"verb\":\"run\",\"holder\":\"@claude\",\"text\":\"hi\",\"conditions\":{},\"form\":{\"text\":\"H\",\"form\":{\"kind\":\"named\",\"name\":\"H\"},\"definitions\":{\"H\":{\"kind\":\"host\"}}}}", "r1", "r1", "{}").contains("any text: your report"))
  assert_true(@norn_core.norn_delivery_json("bad", "r1", "r1", "bad").contains("\"answerFrom\":0"))

  // Cards: string holder, person object holder, base options
  assert_true(
    @norn_core.norn_request_card_json(
      "{\"verb\":\"choose\",\"holder\":\"@dan\",\"text\":\"q\",\"options\":[{\"type\":\"variant\",\"name\":\"X\",\"args\":[]}],\"by\":null}",
      "r1",
      "\"u1\"",
      "{}",
    ).contains("\"holderUserId\":\"u1\""),
  )
  assert_true(
    @norn_core.norn_request_card_json(
      "{\"verb\":\"ask\",\"holder\":\"@dan\",\"text\":\"q\",\"by\":null}",
      "r1",
      "{\"kind\":\"person\",\"userId\":\"u2\"}",
      "{}",
    ).contains("\"holderUserId\":\"u2\""),
  )
  assert_eq(@norn_core.norn_request_card_json("bad", "r1", "null", "bad"), "{}")

  // PersonBody: plain without richOptions, single selectionMode, without by/otherwise
  let pb_plain = @norn_core.norn_person_body_json(
    "{\"verb\":\"ask\",\"holder\":\"@dan\",\"text\":\"Question?\",\"by\":null}",
    "{}",
    "null",
  )
  assert_true(pb_plain.contains("Answer on this card: any text. A program asks."))
  let pb_single = @norn_core.norn_person_body_json(
    "{\"verb\":\"choose\",\"holder\":\"@dan\",\"text\":\"Pick\",\"by\":1000}",
    "{\"presentation\":{\"richOptions\":[{\"value\":\"A\",\"label\":\"Alpha\"}]}}",
    "null",
  )
  assert_true(pb_single.contains("one of: Alpha"))
  assert_eq(@norn_core.norn_person_body_json("bad", "bad", "bad"), "")

  // Reply text & outcome text & resolution fallbacks
  assert_eq(@norn_core.format_norn_reply_text_json("{\"tag\":\"Answered\",\"value\":{\"type\":\"string\",\"value\":\"hi\"}}", false, "", false), "\"hi\"")
  assert_eq(@norn_core.format_norn_reply_text_json("{\"tag\":\"Refused\",\"reason\":\"no\"}", false, "", false), "\"no\"")
  assert_eq(@norn_core.format_norn_reply_text_json("{\"tag\":\"Broke\",\"reason\":\"err\"}", false, "", false), "\"err\"")
  assert_eq(@norn_core.format_norn_reply_text_json("{\"tag\":\"NoReply\"}", false, "", false), "\"It closed without an answer.\"")
  assert_eq(@norn_core.format_norn_reply_text_json("bad", false, "", false), "null")
  assert_true(@norn_core.norn_outcome_text_str("@dan", "{\"tag\":\"NoReply\"}", false, "").contains("closed without"))
  assert_eq(@norn_core.norn_outcome_text_str("@dan", "bad", false, ""), "")
  assert_eq(@norn_core.norn_request_resolution_json("bad"), "{}")

  // Question validation edge cases: instance holder @dan:2, confirm with by+otherwise, ask with by, rich bad otherwise, strict bad otherwise, reserved ctor Yes
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"confirm\",\"who\":\"@dan:2\",\"prompt\":\"Go?\",\"by\":\"2d\",\"otherwise\":\"Yes\",\"richOptions\":[{\"value\":\"Yes\",\"label\":\"Yes\"},{\"value\":\"No\",\"label\":\"No\"}],\"askGateOk\":true}").contains("switch confirm("),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"ask\",\"who\":\"@dan\",\"prompt\":\"Why?\",\"by\":\"30m\",\"askGateOk\":true}").contains("~by=30m"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"ask\",\"who\":\"@dan\",\"prompt\":\"Why?\",\"otherwise\":\"x\",\"askGateOk\":true}").contains("needs a question with options"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"by\":\"1h\",\"otherwise\":\"Bad\",\"richOptions\":[{\"value\":\"A\",\"label\":\"A\"},{\"value\":\"B\",\"label\":\"B\"}],\"askGateOk\":true}").contains("--otherwise is one of"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"by\":\"1h\",\"otherwise\":\"Bad\",\"richOptions\":[{\"value\":\"opt 1\",\"label\":\"Opt 1\"},{\"value\":\"opt 2\",\"label\":\"Opt 2\"}],\"askGateOk\":true}").contains("--otherwise must match"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"richOptions\":[{\"value\":\"Yes\",\"label\":\"Yes\"},{\"value\":\"Maybe\",\"label\":\"Maybe\"}],\"askGateOk\":true}").contains("ask(@dan"),
  )
  assert_true(@norn_core.norn_question_build_json("bad").contains("\"refusal\""))
  assert_true(@norn_core.norn_harness_question_build_json("@dan:2", "[{\"label\":\"Q\"}]", "{}").contains("\"refusal\""))
  assert_true(@norn_core.extract_body_bullet_lines_json("- A\r\n- B").contains("\"bullets\":[]"))

  // norn_page_end_json remaining branches: untold result, null ended, person declined, non-outside error, >200 char text + NoReply + Revoked, no last request
  let long_q = StringBuilder()
  for i = 0; i < 220; i = i + 1 {
    long_q.write_char('q')
  }
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"completed\",\"result\":{\"type\":\"string\",\"value\":\"new\"}},\"requests\":[],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":null}}",
      "{}",
    ).contains("\"Finished: new\""),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":null,\"requests\":[],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":null}}",
      "{}",
    ).contains("\"Ended.\""),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":null},\"requests\":[{\"holder\":\"@dan\",\"isPersonHolder\":true,\"settledAt\":1,\"reply\":{\"tag\":\"Refused\",\"reason\":\"no\"}}],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":\"dan\"}}",
      "{}",
    ).contains("\"waitsOn\":[]"),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":\"runtime crash\"},\"requests\":[],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":\"dan\"}}",
      "{}",
    ).contains("the program stopped: runtime crash"),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":null},\"requests\":[{\"holder\":\"@claude\",\"isPersonHolder\":false,\"text\":\"" + long_q.to_string() + "\",\"settledAt\":1,\"reply\":{\"tag\":\"NoReply\"}}],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":null}}",
      "{}",
    ).contains("did not answer in time"),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":null},\"requests\":[{\"holder\":\"@claude\",\"isPersonHolder\":false,\"text\":\"x\",\"settledAt\":1,\"reply\":{\"tag\":\"Revoked\"}}],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":null}}",
      "{}",
    ).contains("was not answered"),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"failed\",\"error\":null},\"requests\":[],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":null}}",
      "{}",
    ).contains("Ended without its result"),
  )

  // compact_norn_seen_events_json all kept + equal timestamp tie-break + invalid
  assert_true(@norn_core.compact_norn_seen_events_json("{\"a\":100,\"b\":100}", 100.0, 50.0, 5).contains("\"dropped\":0"))
  assert_true(@norn_core.compact_norn_seen_events_json("{\"b\":100,\"a\":100}", 100.0, 50.0, 1).contains("\"a\":100"))
  assert_true(@norn_core.compact_norn_seen_events_json("bad", 100.0, 50.0, 5).contains("\"dropped\":0"))

  // Branches: top-level spawn, plain partition, $spawn ignored, app request skipped, existing skipped, bad JSON
  let br2 = @norn_core.norn_step_plan_branches_json(
    "{\"latestPassBranches\":[{\"loop\":\"plain\",\"partition\":\"p2\",\"scope\":\"s2\"}],\"requests\":[{\"id\":\"sp0\",\"verb\":\"spawn\",\"text\":\"$spawn\",\"spawnScope\":\"x\"},{\"id\":\"sp2\",\"verb\":\"spawn\",\"text\":\"top\",\"spawnScope\":\"top/1\",\"reply\":null},{\"id\":\"r_app\",\"verb\":\"read\",\"action\":{\"app\":\"x\"},\"scope\":\"s2\"},{\"id\":\"r_ex\",\"verb\":\"ask\",\"scope\":\"s2\"}],\"existingRequestBranches\":{\"r_ex\":\"k\"}}",
  )
  assert_true(br2.contains("\"spawn:top\""))
  assert_false(br2.contains("\"r_app\""))
  assert_true(@norn_core.norn_step_plan_branches_json("bad").contains("\"descriptors\":[]"))
  assert_eq(@norn_core.norn_step_extract_v2_carryover_json("bad"), "[]")

  // Holders, conditions, streams, blocks negative/edge cases
  assert_false(@norn_core.is_instance_holder("@a:1x"))
  assert_false(@norn_core.is_instance_holder("@a b:1"))
  assert_true(@norn_core.summon_conditions_json("{\"param.1bad\":\"x\"}").contains("does not know"))
  assert_true(@norn_core.summon_conditions_json("{\"param.a!\":\"x\"}").contains("does not know"))
  assert_true(@norn_core.norn_app_refusal_str("bad", "bad") == "")
  assert_true(@norn_core.norn_app_refusal_str("{\"verb\":\"prepare\",\"action\":{\"app\":\"x\",\"name\":\"post\",\"input\":{\"type\":\"record\",\"fields\":{\"account\":{\"type\":\"string\",\"value\":\"@a\"},\"text\":{\"type\":\"string\",\"value\":\"hi\"}}}}}", "[{\"name\":\"post\",\"effect\":\"write\"}]") == "")
  assert_true(@norn_core.collect_space_libraries_json("[{\"pageId\":\"p1\",\"blocks\":[{\"name\":\"A\",\"source\":\"old\"}]}]", true, "p1", "[{\"name\":\"A\",\"source\":\"new\"}]").contains("\"A\":\"new\""))
  assert_eq(@norn_core.finalize_norn_run_blocks_json("bad"), "[]")
  assert_eq(@norn_core.norn_programs_in_json("bad", 3), "null")
  assert_eq(@norn_core.page_facts_key_json("bad"), "[]")
  assert_eq(@norn_core.norn_request_words_json("bad", ""), "{\"holder\":\"\",\"text\":\"\"}")
  assert_eq(@norn_core.norn_action_answer_json("s", false, "", false, "null").contains("\"None\""), true)
  assert_false(@norn_core.matches_events_stream_json("bad", "a", "b", false, "", false, ""))
  assert_false(@norn_core.matches_events_stream_json("{\"name\":\"other\"}", "a", "b", false, "", false, ""))
  assert_false(@norn_core.matches_events_stream_json("{\"name\":\"Events.events\",\"args\":[]}", "a", "b", false, "", false, ""))
  assert_false(@norn_core.matches_events_stream_json("{\"name\":\"Events.events\",\"args\":[{\"type\":\"variant\",\"name\":\"EventKind\",\"args\":[{\"type\":\"string\",\"value\":\"a\"},{\"type\":\"string\",\"value\":\"b\"}]}],\"labels\":{\"subject\":{\"type\":\"string\",\"value\":\"s1\"}}}", "a", "b", false, "", false, ""))
  assert_false(@norn_core.matches_github_stream_json("bad", "ci-failed", "r"))
  assert_false(@norn_core.matches_app_stream_json("bad", "p", "f"))
}

///|
test "norn_trace and norn_host complete remaining branch paths for >=95% coverage" {
  let span = fn(s : Int, e : Int) -> String {
    "{\"start\":{\"line\":" + s.to_string() + ",\"column\":1},\"end\":{\"line\":" + e.to_string() + ",\"column\":10}}"
  }
  // Trace: same-line collisions across waiting/active/done/skipped/unreached, Call List.length aggregate,
  // fiber currentStatements fallback on Let, un-replayed tainted binding, taken+skipped branch, non-user events.
  let body = "[" +
    "{\"__id\":\"l1\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p1\",\"kind\":\"VarPattern\",\"name\":\"priv\",\"span\":" + span(1, 1) + "},\"value\":{\"__id\":\"c1\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q1\",\"kind\":\"QualifiedIdentifier\",\"module\":\"Actions\",\"name\":\"read\",\"span\":" + span(1, 1) + "},\"args\":[],\"span\":" + span(1, 1) + "},\"span\":" + span(1, 1) + "}," +
    "{\"__id\":\"l2\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p2\",\"kind\":\"VarPattern\",\"name\":\"t_copy\",\"span\":" + span(2, 2) + "},\"value\":{\"__id\":\"v2\",\"kind\":\"Identifier\",\"name\":\"priv\",\"span\":" + span(2, 2) + "},\"span\":" + span(2, 2) + "}," +
    "{\"__id\":\"l3\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p3\",\"kind\":\"VarPattern\",\"name\":\"agg\",\"span\":" + span(3, 3) + "},\"value\":{\"__id\":\"c3\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q3\",\"kind\":\"QualifiedIdentifier\",\"module\":\"List\",\"name\":\"length\",\"span\":" + span(3, 3) + "},\"args\":[{\"__id\":\"v3\",\"kind\":\"Identifier\",\"name\":\"t_copy\",\"span\":" + span(3, 3) + "}],\"span\":" + span(3, 3) + "},\"span\":" + span(3, 3) + "}," +
    "{\"__id\":\"b4a\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q4a\",\"kind\":\"Identifier\",\"name\":\"a\",\"span\":" + span(4, 4) + "},\"args\":[],\"span\":" + span(4, 4) + "}," +
    "{\"__id\":\"b4b\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q4b\",\"kind\":\"Identifier\",\"name\":\"b\",\"span\":" + span(4, 4) + "},\"args\":[],\"span\":" + span(4, 4) + "}," +
    "{\"__id\":\"b4c\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q4c\",\"kind\":\"Identifier\",\"name\":\"c\",\"span\":" + span(4, 4) + "},\"args\":[],\"span\":" + span(4, 4) + "}," +
    "{\"__id\":\"b5a\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q5a\",\"kind\":\"Identifier\",\"name\":\"d\",\"span\":" + span(5, 5) + "},\"args\":[],\"span\":" + span(5, 5) + "}," +
    "{\"__id\":\"b5b\",\"kind\":\"Call\",\"callee\":{\"__id\":\"q5b\",\"kind\":\"Identifier\",\"name\":\"e\",\"span\":" + span(5, 5) + "},\"args\":[],\"span\":" + span(5, 5) + "}," +
    "{\"__id\":\"l6\",\"kind\":\"Let\",\"pattern\":{\"__id\":\"p6\",\"kind\":\"VarPattern\",\"name\":\"wait_let\",\"span\":" + span(6, 6) + "},\"value\":{\"__id\":\"v6\",\"kind\":\"Identifier\",\"name\":\"x\",\"span\":" + span(6, 6) + "},\"span\":" + span(6, 6) + "}" +
    "]"
  let user_nodes = "[\"l1\",\"p1\",\"c1\",\"q1\",\"l2\",\"p2\",\"v2\",\"l3\",\"p3\",\"c3\",\"q3\",\"v3\",\"b4a\",\"q4a\",\"b4b\",\"q4b\",\"b4c\",\"q4c\",\"b5a\",\"q5a\",\"b5b\",\"q5b\",\"l6\",\"p6\",\"v6\"]"
  let reqs = "[" +
    "{\"id\":\"r0\",\"verb\":\"ask\"}," +
    "{\"id\":\"r1\",\"verb\":\"read\",\"action\":{\"app\":\"g\",\"name\":\"api_read\"},\"site\":\"c1\",\"reply\":{\"tag\":\"Answered\",\"value\":{\"type\":\"record\",\"fields\":{\"body\":{\"type\":\"list\",\"values\":[]}}}}}," +
    "{\"id\":\"r2\",\"verb\":\"ask\",\"site\":\"b4a\",\"reply\":null}," +
    "{\"id\":\"r3\",\"verb\":\"ask\",\"site\":\"l6\",\"reply\":null}" +
    "]"
  let obs = "{" +
    "\"replayed\":false," +
    "\"requestSites\":[{\"requestId\":\"r1\",\"site\":\"c1\",\"callStack\":[]}]," +
    "\"events\":[" +
      "{\"kind\":\"bind\",\"node\":\"non_user\",\"value\":{\"type\":\"unit\"}}," +
      "{\"kind\":\"bind\",\"node\":\"b4a\",\"value\":{\"type\":\"unit\"}}," +
      "{\"kind\":\"branch\",\"node\":\"non_user\",\"taken\":\"b4a\",\"skipped\":[]}," +
      "{\"kind\":\"branch\",\"node\":\"b4b\",\"taken\":\"b4b\",\"skipped\":[\"b4b\",\"b4c\",\"b5a\"]}," +
      "{\"kind\":\"try\",\"node\":\"non_user\",\"failed\":true,\"value\":{\"type\":\"unit\"}}," +
      "{\"kind\":\"evalEnd\",\"failed\":false,\"value\":{\"type\":\"variant\",\"name\":\"Action\",\"args\":[]}}" +
    "]," +
    "\"fibers\":[{" +
      "\"fiberId\":\"f0\",\"scope\":\"root\",\"callStack\":[],\"currentStatements\":[\"l6\"],\"remainingStatements\":[\"b5b\"]," +
      "\"loops\":[{\"site\":\"b4b\",\"loopId\":\"lp\",\"sealedRounds\":1,\"active\":true}]," +
      "\"waitingRequestIds\":[\"r3\"]," +
      "\"bindings\":{\"t_copy\":{\"type\":\"record\",\"fields\":{\"a\":{\"type\":\"string\",\"value\":\"secret\"}}},\"agg\":{\"type\":\"int\",\"value\":\"3\"}}" +
    "}]" +
    "}"
  let tr = @norn_core.project_program_trace_json(
    "{\"userNodes\":" + user_nodes + ",\"body\":" + body + ",\"observed\":" + obs + ",\"sortedRequests\":" + reqs + "}",
  )
  assert_true(tr.contains("\"binding\":\"wait_let\""))
  assert_true(tr.contains("\"binding\":\"t_copy\""))
  assert_true(tr.contains("\"private\":true"))
  assert_true(tr.contains("\"status\":\"skipped\""))
  assert_true(tr.contains("\"status\":\"waiting\""))

  // Host remaining branches
  assert_true(
    @norn_core.norn_request_resolution_json(
      "{\"holder\":\"@dan\",\"actorKind\":\"person\",\"actorId\":\"u1\",\"reply\":{\"tag\":\"Refused\",\"reason\":\"no\"},\"delegatedBy\":\"@bob\",\"answerMessageId\":\"m1\"}",
    ).contains("\"delegatedBy\":\"@bob\""),
  )
  assert_true(
    @norn_core.norn_request_resolution_json(
      "{\"holder\":\"@claude\",\"actorKind\":\"agent\",\"actorId\":\"i1\",\"reply\":{\"tag\":\"Broke\",\"reason\":\"err\"},\"answerMessageId\":\"m2\"}",
    ).contains("\"actorId\":\"i1\""),
  )
  assert_true(
    @norn_core.norn_request_resolution_json(
      "{\"holder\":\"@dan\",\"actorKind\":\"person\",\"reply\":{\"tag\":\"Answered\",\"value\":{\"type\":\"string\",\"value\":\"ok\"}}}",
    ).contains("\"status\":\"answered\""),
  )
  assert_true(
    @norn_core.norn_request_resolution_json(
      "{\"holder\":\"@dan\",\"actorKind\":\"person\",\"reply\":{\"tag\":\"NoReply\"}}",
    ).contains("\"status\":\"no_reply\""),
  )
  assert_true(
    @norn_core.norn_page_end_json(
      "{\"ended\":{\"status\":\"completed\",\"result\":{\"type\":\"unit\"}},\"requests\":[{\"holder\":\"@a\",\"isPersonHolder\":false,\"settledAt\":20,\"reply\":null},{\"holder\":\"@b\",\"isPersonHolder\":false,\"settledAt\":10,\"reply\":null},{\"holder\":\"@c\",\"isPersonHolder\":false,\"settledAt\":10,\"reply\":null}],\"people\":[],\"authority\":{\"userId\":\"u1\",\"name\":\"dan\"}}",
      "{}",
    ).contains("\"Finished.\""),
  )
  assert_true(@norn_core.norn_page_end_json("bad", "bad").contains("\"Ended.\""))
  assert_true(
    @norn_core.norn_request_card_json(
      "{\"verb\":\"ask\",\"holder\":\"@dan\",\"text\":\"q\",\"about\":\"ab\",\"context\":\"ctx\",\"by\":null,\"delegatedBy\":\"@bob\"}",
      "r1",
      "\"u1\"",
      "{}",
    ).contains("\"about\":\"ab\""),
  )
  // Nested outer loops so deeper outer loop wins (`len > prev.2`) + malformed quoted partition
  let br_nest = @norn_core.norn_step_plan_branches_json(
    "{\"latestPassBranches\":[{\"loop\":\"loop:l1\",\"partition\":\"a\",\"scope\":\"loop:l1/a\"},{\"loop\":\"loop:l2\",\"partition\":\"\\\"bad\",\"scope\":\"loop:l1/a/l2/b\"}],\"requests\":[{\"id\":\"sp\",\"verb\":\"spawn\",\"text\":\"c\",\"spawnScope\":\"loop:l1/a/l2/b/s\",\"reply\":null}],\"existingRequestBranches\":{}}",
  )
  assert_true(br_nest.contains("l2:\\\"bad/spawn:c"))
  // Question builders: strict choose without otherwise, rich choose matching label, ask with by + bad otherwise
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"richOptions\":[{\"value\":\"Alpha\",\"label\":\"Alpha\"},{\"value\":\"Beta\",\"label\":\"Beta\"}],\"askGateOk\":true}").contains("type choice = Alpha | Beta"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"choose\",\"who\":\"@dan\",\"prompt\":\"Pick\",\"by\":\"1h\",\"otherwise\":\"Pretty One\",\"richOptions\":[{\"value\":\"opt_1\",\"label\":\"Pretty One\"},{\"value\":\"opt_2\",\"label\":\"Pretty Two\"}],\"askGateOk\":true}").contains("Answered(\\\"Pretty One\\\")"),
  )
  assert_true(
    @norn_core.norn_question_build_json("{\"verb\":\"ask\",\"who\":\"@dan\",\"prompt\":\"Why?\",\"by\":\"1h\",\"otherwise\":\"x\",\"askGateOk\":true}").contains("needs a question with options"),
  )
  assert_true(@norn_core.extract_body_bullet_lines_json("Choose:\n\n- A\n\n- B\n").contains("\"B\""))
  assert_true(
    @norn_core.norn_app_refusal_str(
      "{\"verb\":\"prepare\",\"action\":{\"app\":\"x\",\"name\":\"post\",\"input\":null}}",
      "[{\"name\":\"post\",\"effect\":\"write\"}]",
    ).contains("takes account, text"),
  )
  assert_eq(@norn_core.norn_app_refusal_str("{\"verb\":\"ask\"}", "[]"), "")
  assert_eq(@norn_core.format_norn_reply_text_json("{\"tag\":\"Unknown\"}", false, "", false), "null")
  assert_false(@norn_core.matches_events_stream_json("{\"name\":\"Events.events\",\"args\":[{\"type\":\"string\",\"value\":\"x\"}]}", "a", "b", false, "", false, ""))
  assert_false(@norn_core.matches_events_stream_json("{\"name\":\"Events.events\",\"args\":[{\"type\":\"variant\",\"name\":\"EventKind\",\"args\":[{\"type\":\"string\",\"value\":\"a\"}]}]}", "a", "b", false, "", false, ""))
  assert_false(@norn_core.matches_events_stream_json("{\"name\":\"Events.events\",\"args\":[{\"type\":\"variant\",\"name\":\"EventKind\",\"args\":[{\"type\":\"string\",\"value\":\"x\"},{\"type\":\"string\",\"value\":\"b\"}]}]}", "a", "b", false, "", false, ""))
  assert_true(@norn_core.matches_events_stream_json("{\"name\":\"Events.events\",\"args\":[{\"type\":\"variant\",\"name\":\"EventKind\",\"args\":[{\"type\":\"string\",\"value\":\"a\"},{\"type\":\"string\",\"value\":\"b\"}]}],\"labels\":{\"source\":null,\"subject\":null}}", "a", "b", false, "", false, ""))
  assert_true(@norn_core.resolve_program_libraries_json("[\"missing\"]", "{}", "{}", "{}").contains("\"order\":[]"))
}
