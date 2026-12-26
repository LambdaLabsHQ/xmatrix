///|
test "authority_routes encoding, templates, and URL normalization" {
  assert_eq(@authority_mentions.default_hub_url(), "https://xmatrix-hub.xmatrix.sh")
  assert_eq(@authority_mentions.app_sign_in_finish_path(), "/api/auth/app/finish")
  // encode_uri_component: unreserved, ASCII escapes, 2-byte, 3-byte, 4-byte UTF-8, lone surrogates
  assert_eq(
    @authority_mentions.encode_uri_component("AZaz09-_.!~*'()"),
    "AZaz09-_.!~*'()",
  )
  assert_eq(
    @authority_mentions.encode_uri_component("a/b?c=1&d=é 中😀"),
    "a%2Fb%3Fc%3D1%26d%3D%C3%A9%20%E4%B8%AD%F0%9F%98%80",
  )
  // Lone high and low surrogates (sliced from UTF-16 surrogate pair "😀")
  let hi = "😀".unsafe_substring(start=0, end=1)
  let lo = "😀".unsafe_substring(start=1, end=2)
  assert_eq(@authority_mentions.encode_uri_component(hi + "x"), "%EF%BF%BDx")
  assert_eq(@authority_mentions.encode_uri_component(lo), "%EF%BF%BD")
  assert_eq(@authority_mentions.encode_uri_component(hi), "%EF%BF%BD")
  // encode_form_component: space -> +, * - . _ unreserved, ! encoded
  assert_eq(
    @authority_mentions.encode_form_component("a b*c-d.e_f!"),
    "a+b*c-d.e_f%21",
  )
  // expand_route_template: encoded, raw, opt encoded, opt raw, literal braces, invalid placeholder
  assert_eq(
    @authority_mentions.expand_route_template(
      "/api",
      "/spaces/{0}/pages/{1}/revisions/{!2}/promote",
      ["sp/1", "pg 2", "42"],
    ),
    "/api/spaces/sp%2F1/pages/pg%202/revisions/42/promote",
  )
  assert_eq(
    @authority_mentions.expand_route_template(
      "/api",
      "/spaces/{0}/pages{?!1}",
      ["sp1", "tree/sub"],
    ),
    "/api/spaces/sp1/pages/tree/sub",
  )
  assert_eq(
    @authority_mentions.expand_route_template(
      "/api",
      "/spaces/{0}/pages{?!1}",
      ["sp1", ""],
    ),
    "/api/spaces/sp1/pages",
  )
  assert_eq(
    @authority_mentions.expand_route_template(
      "/api/xmatrix",
      "/spaces/{0}/secrets{?1}",
      ["sp1", "a/b"],
    ),
    "/api/xmatrix/spaces/sp1/secrets/a%2Fb",
  )
  assert_eq(
    @authority_mentions.expand_route_template(
      "/api/xmatrix",
      "/spaces/{0}/secrets{?1}",
      ["sp1", ""],
    ),
    "/api/xmatrix/spaces/sp1/secrets",
  )
  assert_eq(
    @authority_mentions.expand_route_template("/api", "/literal/{bad}/{99}/{unclosed", ["x"]),
    "/api/literal/{bad}/{99}/{unclosed",
  )
  // Query-bearing route builders
  assert_eq(
    @authority_mentions.build_completion_route("/api", "sp/1", "github", "repos", "ch/2", ""),
    "/api/spaces/sp%2F1/app-connections/github/completion?source=repos&channelId=ch%2F2",
  )
  assert_eq(
    @authority_mentions.build_completion_route("/api", "sp1", "github", "repos", "ch2", "org/a"),
    "/api/spaces/sp1/app-connections/github/completion?source=repos&channelId=ch2&parent=org%2Fa",
  )
  assert_eq(
    @authority_mentions.build_github_app_install_route("/api", "sp 1", "", ""),
    "/api/apps/github/install?spaceId=sp+1",
  )
  assert_eq(
    @authority_mentions.build_github_app_install_route("/api/xmatrix", "sp 1", "manage", "inst 9"),
    "/api/xmatrix/apps/github/install?spaceId=sp+1&mode=manage&installationId=inst+9",
  )
  assert_eq(
    @authority_mentions.build_space_app_connections_route("/api", "sp1", ""),
    "/api/spaces/sp1/app-connections",
  )
  assert_eq(
    @authority_mentions.build_space_app_connections_route("/api", "sp1", "ch/1"),
    "/api/spaces/sp1/app-connections?channelId=ch%2F1",
  )
  assert_eq(
    @authority_mentions.build_web_proxy_agent_instance_route("sp/1", "ch/2", "inst/3"),
    "/api/xmatrix/agent-instances/inst%2F3?spaceId=sp%2F1&channelId=ch%2F2",
  )
  // normalize_hub_url
  assert_eq(@authority_mentions.normalize_hub_url(""), "https://xmatrix-hub.xmatrix.sh")
  assert_eq(@authority_mentions.normalize_hub_url("   "), "")
  assert_eq(
    @authority_mentions.normalize_hub_url("  https://hub.example.com///  "),
    "https://hub.example.com",
  )
  assert_eq(
    @authority_mentions.normalize_hub_url("ws://localhost:8787/ws/"),
    "http://localhost:8787",
  )
  assert_eq(
    @authority_mentions.normalize_hub_url("wss://hub.example.com/ws"),
    "https://hub.example.com",
  )
  // derive_human_connection_url_fast
  assert_eq(
    @authority_mentions.derive_human_connection_url_fast("https://HUB.Example.com:443/path?a=1#h"),
    Some("wss://hub.example.com/ws/humans"),
  )
  assert_eq(
    @authority_mentions.derive_human_connection_url_fast("http://localhost:80/foo"),
    Some("ws://localhost/ws/humans"),
  )
  assert_eq(
    @authority_mentions.derive_human_connection_url_fast("http://localhost:8787/"),
    Some("ws://localhost:8787/ws/humans"),
  )
  assert_eq(
    @authority_mentions.derive_human_connection_url_fast("http://localhost:/"),
    Some("ws://localhost/ws/humans"),
  )
  // Fallback cases (None -> JS new URL)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("ftp://example.com"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://user@host.com"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://[::1]:8080"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://a:b:c"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://:8080"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://bad_host.com"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://host.com:abc"), None)
  assert_eq(@authority_mentions.derive_human_connection_url_fast("https://host.com:99999"), None)
  // with_route_fast
  assert_eq(
    @authority_mentions.with_route_fast("https://hub.example.com", "/api/spaces/sp1?a=1#top"),
    Some("https://hub.example.com/api/spaces/sp1?a=1#top"),
  )
  assert_eq(
    @authority_mentions.with_route_fast("https://hub.example.com", "/api/v1.2/a.b"),
    Some("https://hub.example.com/api/v1.2/a.b"),
  )
  assert_eq(@authority_mentions.with_route_fast("https://hub.example.com", ""), None)
  assert_eq(@authority_mentions.with_route_fast("https://hub.example.com", "//evil.com/x"), None)
  assert_eq(@authority_mentions.with_route_fast("https://hub.example.com", "/api/./x"), None)
  assert_eq(@authority_mentions.with_route_fast("https://hub.example.com", "/api/.."), None)
  assert_eq(@authority_mentions.with_route_fast("https://hub.example.com", "/api/../x"), None)
  assert_eq(@authority_mentions.with_route_fast("https://hub.example.com", "/api/a\\b"), None)
  assert_eq(@authority_mentions.with_route_fast("https://hub.example.com", "/api/a?b c"), None)
  assert_eq(@authority_mentions.with_route_fast("ftp://hub.example.com", "/api/ok"), None)
}

///|
test "hub_transport routes, matching, edge policy, and proxy path mapping" {
  let routes = @authority_mentions.hub_transport_routes()
  assert_true(routes.length() > 140)
  // web_proxy_hub_path
  assert_eq(
    @authority_mentions.web_proxy_hub_path("/api/secret-requests/status"),
    Some("/api/secret-requests/status"),
  )
  assert_eq(
    @authority_mentions.web_proxy_hub_path("/api/xmatrix/me"),
    Some("/api/auth/me"),
  )
  assert_eq(
    @authority_mentions.web_proxy_hub_path("/api/xmatrix/me?full=1"),
    Some("/api/auth/me?full=1"),
  )
  assert_eq(
    @authority_mentions.web_proxy_hub_path("/api/xmatrix/spaces/sp1"),
    Some("/api/spaces/sp1"),
  )
  assert_eq(@authority_mentions.web_proxy_hub_path("/other/path"), None)
  // matches_hub_transport_segment
  assert_true(@authority_mentions.matches_hub_transport_segment("spaces", "spaces"))
  assert_false(@authority_mentions.matches_hub_transport_segment("spaces", "channels"))
  assert_true(@authority_mentions.matches_hub_transport_segment(":spaceId", "sp-1"))
  assert_false(@authority_mentions.matches_hub_transport_segment(":spaceId", ""))
  assert_true(@authority_mentions.matches_hub_transport_segment(":number", "0"))
  assert_true(@authority_mentions.matches_hub_transport_segment(":number", "123"))
  assert_false(@authority_mentions.matches_hub_transport_segment(":number", ""))
  assert_false(@authority_mentions.matches_hub_transport_segment(":number", "12a"))
  assert_true(@authority_mentions.matches_hub_transport_segment(":positive", "1"))
  assert_true(@authority_mentions.matches_hub_transport_segment(":positive", "42"))
  assert_false(@authority_mentions.matches_hub_transport_segment(":positive", ""))
  assert_false(@authority_mentions.matches_hub_transport_segment(":positive", "0"))
  assert_false(@authority_mentions.matches_hub_transport_segment(":positive", "1a"))
  // hub_transport + is_edge_hub_route_allowed + direct_hub_methods
  assert_eq(@authority_mentions.hub_transport("GET", "/api/auth/me"), Some("read"))
  assert_eq(
    @authority_mentions.hub_transport("POST", "/api/channels/ch1/messages"),
    Some("command"),
  )
  assert_eq(
    @authority_mentions.hub_transport("GET", "/api/relay-v2/message-attachments/product-media/stream"),
    Some("stream"),
  )
  assert_eq(
    @authority_mentions.hub_transport("HEAD", "/api/relay-v2/message-attachments/product-media/stream"),
    Some("stream"),
  )
  assert_eq(
    @authority_mentions.hub_transport("GET", "/api/me/diagnostics"),
    Some("direct"),
  )
  assert_eq(
    @authority_mentions.hub_transport(
      "PUT",
      "/api/relay-v2/private-r2/uploads/int1/multipart/parts/3/scope/sc1",
    ),
    Some("direct"),
  )
  assert_eq(
    @authority_mentions.hub_transport(
      "PUT",
      "/api/relay-v2/private-r2/uploads/int1/multipart/parts/0/scope/sc1",
    ),
    None,
  )
  assert_eq(@authority_mentions.hub_transport("DELETE", "/api/auth/me"), None)
  assert_eq(@authority_mentions.hub_transport("GET", "/not-api/auth/me"), None)
  assert_eq(@authority_mentions.hub_transport("GET", "/api/unknown/route"), None)
  assert_true(@authority_mentions.is_edge_hub_route_allowed("GET", "/api/auth/me"))
  assert_true(
    @authority_mentions.is_edge_hub_route_allowed(
      "GET",
      "/api/relay-v2/message-attachments/product-media/stream",
    ),
  )
  assert_false(@authority_mentions.is_edge_hub_route_allowed("GET", "/api/me/diagnostics"))
  assert_false(@authority_mentions.is_edge_hub_route_allowed("DELETE", "/api/spaces"))
  let stream_methods = @authority_mentions.direct_hub_methods(
    "/api/relay-v2/message-attachments/product-media/stream",
  )
  assert_eq(stream_methods.length(), 2)
  assert_eq(stream_methods[0], "GET")
  assert_eq(stream_methods[1], "HEAD")
  assert_eq(@authority_mentions.direct_hub_methods("/not-api").length(), 0)
}

///|
test "client_defect_actions validation and stack parsing" {
  assert_eq(
    @authority_mentions.client_defect_action("That didn't work"),
    Some("That didn't work"),
  )
  assert_eq(
    @authority_mentions.client_defect_action("Couldn't save the new block"),
    Some("Couldn't save the new block"),
  )
  assert_eq(@authority_mentions.client_defect_action("Custom user text"), None)
  // Valid reports with and without code, multi-frame stacks, special locations
  let valid1 = "{\"v\":{\"action\":\"That didn't work\",\"name\":\"TypeError\",\"stack\":\"    at load (https://xmatrix.sh/app.js:10:20)\\n    at async fn (<unknown>:0:0)\\n    at <anonymous> (<anonymous>:1:2)\\n    at run (native:0:0)\"}}"
  match @authority_mentions.parse_client_defect_report_json(valid1) {
    Some(r) => {
      assert_eq(r.action, "That didn't work")
      assert_eq(r.name, "TypeError")
      assert_eq(r.code, None)
    }
    None => fail("expected valid report")
  }
  let valid_with_code = "{\"v\":{\"action\":\"That didn't work\",\"name\":\"$Err.Sub_1\",\"code\":\"rate_limited-1\",\"stack\":\"\"}}"
  match @authority_mentions.parse_client_defect_report_json(valid_with_code) {
    Some(r) => assert_eq(r.code, Some("rate_limited-1"))
    None => fail("expected valid report with code")
  }
  let valid_undef_code = "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"code\":{\"\\u0000$xm\":\"u\"},\"stack\":\"    at fn (https://xmatrix.sh/a😀.js:1:2)\"}}"
  match @authority_mentions.parse_client_defect_report_json(valid_undef_code) {
    Some(r) => assert_eq(r.code, None)
    None => fail("expected valid report with undefined code sentinel")
  }
  // Invalid reports: bad JSON, non-object, sentinel root, extra key, bad action/name/code/stack
  let invalids = [
    "",
    "not json",
    "{\"v\":123}",
    "{\"v\":{\"\\u0000$xm\":\"u\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"\",\"extra\":1}}",
    "{\"v\":{\"action\":\"Unknown\",\"name\":\"Error\",\"stack\":\"\"}}",
    "{\"v\":{\"action\":1,\"name\":\"Error\",\"stack\":\"\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"1Bad\",\"stack\":\"\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Bad!\",\"stack\":\"\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":1,\"stack\":\"\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"code\":\"BAD_UPPER\",\"stack\":\"\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"code\":42,\"stack\":\"\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":42}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"bad line\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn (https://a/b:1:2\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn (https://a/b:1:)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn (https://a/b::2)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn(https://a/b:1:2)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at a b c (https://a/b:1:2)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at !bad (https://a/b:1:2)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn (badscheme:1:2)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn (HTTP://a/b:1:2)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn (https://a?q=1:1:2)\"}}",
    "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"    at fn (https://:1:2)\"}}",
  ]
  for i = 0; i < invalids.length(); i = i + 1 {
    assert_true(@authority_mentions.parse_client_defect_report_json(invalids[i]) is None)
  }
  // > 15 frames rejected
  let frame = "    at f (https://a/b:1:1)"
  let buf = StringBuilder()
  for i = 0; i < 16; i = i + 1 {
    if i > 0 {
      buf.write_string("\\n")
    }
    buf.write_string(frame)
  }
  let too_many = "{\"v\":{\"action\":\"That didn't work\",\"name\":\"Error\",\"stack\":\"" +
    buf.to_string() + "\"}}"
  assert_true(@authority_mentions.parse_client_defect_report_json(too_many) is None)
}

///|
test "launch_parameter_evidence full schema, v1-v12 rules, and machine network validation" {
  let digest = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let full_v12 = "{\"v\":{" +
    "\"rubricVersion\":\"registration-parameters-v12\"," +
    "\"evaluatedAt\":\"2026-12-10T01:20:00.000Z\"," +
    "\"inputDigest\":\"" + digest + "\"," +
    "\"harness\":{\"inputDigest\":\"" + digest + "\",\"selected\":\"claude\",\"probabilities\":{\"claude\":0.8,\"codex\":0.2}}," +
    "\"environment\":{\"inputDigest\":\"" + digest + "\",\"selected\":\"candidate_0\",\"probabilities\":{\"candidate_0\":1}}," +
    "\"fit\":{\"inputDigest\":\"" + digest + "\",\"scores\":{\"claude\":{\"score\":2.5,\"probabilities\":{\"2\":0.5,\"3\":0.5}}}}," +
    "\"placement\":{\"profile\":\"balanced\",\"ranking\":[{" +
      "\"harness\":\"claude\",\"machineId\":\"m-1\",\"machineName\":\"Laptop\"," +
      "\"fit\":0.9,\"headroom\":0.8,\"quotaPace\":1.1,\"frontier\":true,\"utility\":0.75,\"described\":true," +
      "\"startupFailedAt\":\"2026-12-10T01:00:00Z\",\"unansweredAt\":\"2026-12-10T01:01:00+00:00\"," +
      "\"machineUnansweredAt\":\"2026-12-10T01:02:00-0100\",\"priorAttemptFailedAt\":\"2026-12-10T01:03:00.12345Z\"," +
      "\"networkQuality\":0.95,\"startupLatencyMs\":500,\"startupQuality\":0.9,\"responseLatencyMs\":800,\"responseQuality\":0.85," +
      "\"network\":{" +
        "\"observedAt\":\"2026-12-10T01:00:00Z\",\"target\":\"cloudflare-speed\",\"protocol\":\"https\"," +
        "\"attempts\":5,\"failures\":0,\"latencyMedianMs\":20,\"latencyP95Ms\":45,\"jitterMs\":3," +
        "\"download\":{\"observedAt\":\"2026-12-10T01:00:00Z\",\"bytes\":1000000,\"durationMs\":100,\"mbps\":80,\"shortSample\":true,\"loadedLatencyMs\":35}," +
        "\"upload\":{\"observedAt\":\"2026-12-10T01:00:00Z\",\"bytes\":1000000,\"durationMs\":500,\"mbps\":16,\"shortSample\":false}," +
        "\"packetLoss\":{\"target\":\"1.1.1.1\",\"protocol\":\"icmp\",\"sent\":20,\"received\":20}," +
        "\"hub\":{\"observedAt\":\"2026-12-10T01:00:00Z\",\"protocol\":\"https\",\"attempts\":3,\"failures\":1,\"latencyMedianMs\":15}," +
        "\"harnesses\":{\"claude\":{\"observedAt\":\"2026-12-10T01:00:00Z\",\"protocol\":\"https\",\"attempts\":3,\"failures\":0,\"latencyMedianMs\":30}}" +
      "}" +
    "}]}," +
    "\"intent\":{\"source\":\"jev\",\"selected\":\"summon\",\"probabilities\":{\"summon\":0.9,\"ignore\":0.1}}," +
    "\"selections\":{\"effort\":\"high\",\"workspaceKind\":\"repo\",\"repo\":\"owner/repo\"}," +
    "\"choices\":[" +
      "{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1},\"only\":true}," +
      "{\"key\":\"placement\",\"selected\":\"placement_stationary\",\"probabilities\":{\"placement_any\":0.2,\"placement_stationary\":0.8}}" +
    "]" +
  "}}"
  match @authority_mentions.parse_launch_parameter_evidence_json(full_v12) {
    Some(out) => {
      assert_true(out.contains("\"stale\":true"))
      assert_true(out.contains("\"repo\":\"owner/repo\""))
      assert_true(out.contains("\"only\":true"))
      assert_true(out.contains("\"packetLoss\""))
      assert_true(out.contains("\"harnesses\""))
    }
    None => fail("expected full v12 evidence to parse")
  }
  // Author & draft intents, v1 with modelEffort, negative year/extended date & non-stale network
  let v1_author = "{\"v\":{" +
    "\"rubricVersion\":\"launch-parameters-v1\",\"evaluatedAt\":\"2026-02-28T24:00:00Z\",\"inputDigest\":\"" + digest + "\"," +
    "\"intent\":{\"source\":\"author\"}," +
    "\"selections\":{\"model\":\"opus\",\"workspaceKind\":\"managed\"}," +
    "\"choices\":[" +
      "{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}}," +
      "{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}" +
    "]" +
  "}}"
  assert_true(@authority_mentions.parse_launch_parameter_evidence_json(v1_author) is Some(_))
  let v1_draft = "{\"v\":{" +
    "\"rubricVersion\":\"launch-parameters-v1\",\"evaluatedAt\":\"2024-02-29\",\"inputDigest\":\"" + digest + "\"," +
    "\"intent\":{\"source\":\"draft\"}," +
    "\"selections\":{\"model\":\"opus\",\"workspaceKind\":\"local-path\"}," +
    "\"choices\":[" +
      "{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}}," +
      "{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}" +
    "]" +
  "}}"
  assert_true(@authority_mentions.parse_launch_parameter_evidence_json(v1_draft) is Some(_))
  // Rejection coverage across every validator branch
  let bad_cases = [
    "",
    "{\"v\":1}",
    "{\"v\":{\"rubricVersion\":\"\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"workspaceKind\":\"managed\"},\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"not-date\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"workspaceKind\":\"managed\"},\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"bad\",\"selections\":{\"workspaceKind\":\"managed\"},\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":1,\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"bad\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\",\"repo\":\"a/b\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"effort\":\"\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"unknown\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"harness\":\"bad\"}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"environment\":{\"inputDigest\":\"bad\",\"selected\":\"candidate_0\",\"probabilities\":{\"candidate_0\":1}}}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"fit\":{\"inputDigest\":\"" + digest + "\",\"scores\":{}}}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"intent\":{\"source\":\"jev\",\"selected\":\"ignore\",\"probabilities\":{\"ignore\":1}}}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"intent\":{\"source\":\"other\"}}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"startupLatencyMs\":100}]}}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"responseLatencyMs\":100}]}}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"network\":{\"target\":\"other\"},\"networkQuality\":0.5}]}}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}],\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"network\":{\"observedAt\":\"2026-09-22T19:00:00Z\",\"target\":\"cloudflare-speed\",\"protocol\":\"https\",\"attempts\":5,\"failures\":0,\"latencyMedianMs\":50,\"latencyP95Ms\":10},\"networkQuality\":0.5}]}}}",
    "{\"v\":{\"rubricVersion\":\"registration-parameters-v12\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + digest + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}]}}",
  ]
  for i = 0; i < bad_cases.length(); i = i + 1 {
    assert_eq(@authority_mentions.parse_launch_parameter_evidence_json(bad_cases[i]), None)
  }
}

///|
test "agent_mention tails, paths, repo references, and handoff targets" {
  // agent_invocation_tail_length
  assert_eq(@authority_mentions.agent_invocation_tail_length(":new"), 4)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":ONCE! "), 6)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":new:owner/repo，继续"), 15)
  assert_eq(
    @authority_mentions.agent_invocation_tail_length(":new:\"C:\\my \"\"work\"\"\" next"),
    21,
  )
  assert_eq(@authority_mentions.agent_invocation_tail_length(":new:\"unclosed rest"), 14)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":12:reborn)"), 10)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":2:handoff:@claude "), 18)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":2:handoff:＠auto"), 16)
  assert_eq(@authority_mentions.agent_invocation_tail_length("nope"), -1)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":0:reborn"), -1)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":1:handoff:@"), -1)
  assert_eq(@authority_mentions.agent_invocation_tail_length(":newx"), -1)
  // is_absolute_local_path
  assert_true(@authority_mentions.is_absolute_local_path("/tmp/proj"))
  assert_true(@authority_mentions.is_absolute_local_path("  C:\\work\\repo  "))
  assert_true(@authority_mentions.is_absolute_local_path("D:/work"))
  assert_true(@authority_mentions.is_absolute_local_path("\\\\server\\share\\dir"))
  assert_false(@authority_mentions.is_absolute_local_path(""))
  assert_false(@authority_mentions.is_absolute_local_path("./rel"))
  assert_false(@authority_mentions.is_absolute_local_path("~/home"))
  assert_false(@authority_mentions.is_absolute_local_path("\\\\server\\"))
  // repo_summon_reference + github_repository_reference
  assert_eq(@authority_mentions.repo_summon_reference("owner/repo"), Some("owner/repo"))
  assert_eq(@authority_mentions.repo_summon_reference("owner/repo.git/"), Some("owner/repo"))
  assert_eq(
    @authority_mentions.repo_summon_reference("https://user:pass@github.com:443/Owner/Repo.git?x=1#y"),
    Some("Owner/Repo"),
  )
  assert_eq(
    @authority_mentions.repo_summon_reference("https://www.github.com/org/proj"),
    Some("org/proj"),
  )
  assert_eq(
    @authority_mentions.repo_summon_reference("git@github.com:org/proj.git"),
    Some("org/proj"),
  )
  assert_eq(
    @authority_mentions.repo_summon_reference("git@gitlab.com:team/sub/proj.git"),
    Some("git@gitlab.com:team/sub/proj"),
  )
  assert_eq(
    @authority_mentions.repo_summon_reference("ssh://git@gitlab.com:2222/team/proj.git"),
    Some("ssh://git@gitlab.com:2222/team/proj"),
  )
  assert_eq(
    @authority_mentions.repo_summon_reference("ssh://user:secret@gitlab.com/team/proj.git"),
    Some("ssh://gitlab.com/team/proj"),
  )
  assert_eq(
    @authority_mentions.repo_summon_reference("http://git.local:80/team\\proj.git"),
    Some("http://git.local/team/proj"),
  )
  assert_eq(
    @authority_mentions.repo_summon_reference("https://[::1]:8443/team/proj"),
    Some("https://[::1]:8443/team/proj"),
  )
  assert_eq(@authority_mentions.repo_summon_reference(""), None)
  assert_eq(@authority_mentions.repo_summon_reference("has space/repo"), None)
  assert_eq(@authority_mentions.repo_summon_reference("file:///tmp/repo"), None)
  assert_eq(@authority_mentions.repo_summon_reference("ftp://host/a/b"), None)
  assert_eq(@authority_mentions.repo_summon_reference("workspace:8ee40ca9"), None)
  assert_eq(@authority_mentions.repo_summon_reference("git@host:a?b/c"), None)
  assert_eq(@authority_mentions.repo_summon_reference("https://host/onlyone"), None)
  assert_eq(@authority_mentions.repo_summon_reference("https://host:99999/a/b"), None)
  assert_eq(@authority_mentions.repo_summon_reference("https://[::1/a/b"), None)
  match @authority_mentions.github_repository_reference("git@github.com:Org/Repo.git") {
    Some(r) => {
      assert_eq(r.owner, "Org")
      assert_eq(r.repo, "Repo")
    }
    None => fail("expected github ref")
  }
  assert_true(
    @authority_mentions.github_repository_reference("https://gitlab.com/team/proj")
    is None,
  )
  // is_agent_name, is_handoff_successor_name, is_auto_handoff_successor, parse_handoff_instance_target
  assert_true(@authority_mentions.is_agent_name("claude-mba:dev"))
  assert_false(@authority_mentions.is_agent_name(""))
  assert_false(@authority_mentions.is_agent_name("-bad"))
  assert_false(@authority_mentions.is_agent_name("bad name"))
  assert_true(@authority_mentions.is_handoff_successor_name("claude"))
  assert_false(@authority_mentions.is_handoff_successor_name("xMatrix"))
  assert_false(@authority_mentions.is_handoff_successor_name("claude:2"))
  assert_true(@authority_mentions.is_auto_handoff_successor("  AUTO "))
  assert_false(@authority_mentions.is_auto_handoff_successor("claude"))
  match @authority_mentions.parse_handoff_instance_target("  claude-mba:3:handoff:@grok  ") {
    Some(h) => {
      assert_eq(h.sourceAgentName, "claude-mba")
      assert_eq(h.channelInstanceId, 3.0)
      assert_eq(h.successorName, "grok")
    }
    None => fail("expected valid handoff target")
  }
  assert_true(@authority_mentions.parse_handoff_instance_target("claude:1:handoff:@grok\nx") is None)
  assert_true(@authority_mentions.parse_handoff_instance_target("xMatrix:1:handoff:@grok") is None)
  assert_true(@authority_mentions.parse_handoff_instance_target("claude:1:handoff:@grok:2") is None)
  assert_true(
    @authority_mentions.parse_handoff_instance_target("claude:99999999999999999999:handoff:@grok")
    is None,
  )
}

///|
test "agent_auto_mention formatting, quoting, validation, and condition helpers" {
  assert_true(@authority_mentions.has_reuse_sugar_suffix("@auto?"))
  assert_false(@authority_mentions.has_reuse_sugar_suffix("@auto"))
  assert_eq(@authority_mentions.launch_reuse_policy("idle"), Some("idle"))
  assert_eq(@authority_mentions.launch_reuse_policy("any"), Some("any"))
  assert_eq(@authority_mentions.launch_reuse_policy("other"), None)
  // Machine helpers
  let uuid = "c04a3f1d-a863-477d-b169-5a089ed17971"
  assert_eq(@authority_mentions.machine_launch_tag_value("machine:" + uuid), uuid)
  assert_eq(@authority_mentions.machine_launch_tag_value("machine:custom"), "machine:custom")
  assert_eq(@authority_mentions.machine_mention_value("m1", "My Mac"), "My Mac")
  assert_eq(@authority_mentions.machine_mention_value("m1", "Registered machine"), "m1")
  assert_eq(@authority_mentions.machine_mention_value("m1", uuid), "m1")
  assert_eq(@authority_mentions.machine_mention_value("m1", "bad\u{07}"), "m1")
  assert_true(@authority_mentions.machine_tag_selects("m1", "m1", false, ""))
  assert_true(@authority_mentions.machine_tag_selects("My Mac", "m1", true, " My Mac "))
  assert_false(@authority_mentions.machine_tag_selects("Registered machine", "m1", true, "Registered machine"))
  assert_false(@authority_mentions.machine_tag_selects("other", "m1", false, ""))
  // Quoting & decoding
  assert_eq(@authority_mentions.quote_condition_value("simple"), "simple")
  assert_eq(@authority_mentions.quote_condition_value("a b"), "\"a b\"")
  assert_eq(@authority_mentions.quote_condition_value("a\"b"), "\"a\"\"b\"")
  assert_eq(@authority_mentions.quote_condition_value("工作（主）"), "\"工作（主）\"")
  assert_eq(@authority_mentions.decode_condition_value("\"a\"\"b\\\"c\""), "a\"b\"c")
  assert_eq(@authority_mentions.decode_condition_value("'O\\'Brien'"), "O'Brien")
  assert_eq(@authority_mentions.decode_condition_value("plain"), "plain")
  // Condition summon & prefix checks
  assert_true(@authority_mentions.is_condition_summon_text("@machine:Laptop"))
  assert_true(@authority_mentions.is_condition_summon_text("＠param.fast:on"))
  assert_false(@authority_mentions.is_condition_summon_text("@unknown:x"))
  assert_false(@authority_mentions.is_condition_summon_text("@a b:x"))
  assert_false(@authority_mentions.is_condition_summon_text("auto"))
  assert_eq(@authority_mentions.auto_launch_summon_prefix_len("@auto hi"), 5)
  assert_eq(@authority_mentions.auto_launch_summon_prefix_len("＠AUTO? hi"), 6)
  assert_eq(@authority_mentions.auto_launch_summon_prefix_len("@claude"), -1)
  // Trailing broken / retired condition errors
  assert_eq(
    @authority_mentions.check_trailing_condition_error(" repo:"),
    Some("Invalid launch parameter value."),
  )
  assert_eq(
    @authority_mentions.check_trailing_condition_error("\u{3000}param.bad:"),
    Some("Invalid launch parameter value."),
  )
  assert_eq(
    @authority_mentions.check_trailing_condition_error("\toneshot:on"),
    Some("This lifecycle option was removed. A launched Agent stays available for follow-up requests."),
  )
  assert_eq(@authority_mentions.check_trailing_condition_error(" prose: text"), None)
  assert_eq(@authority_mentions.check_trailing_condition_error("nospace"), None)
  // assign_condition_field_json
  let a1 = @authority_mentions.assign_condition_field_json("repo", "owner/repo", "{}")
  assert_true(a1.ok)
  assert_eq(a1.field, "repo")
  let a_dup = @authority_mentions.assign_condition_field_json("repo", "o/r", a1.tagsJson)
  assert_false(a_dup.ok)
  let a_param = @authority_mentions.assign_condition_field_json("fast", "true", a1.tagsJson)
  assert_true(a_param.ok)
  assert_eq(a_param.field, "parameters")
  let a_param_dup = @authority_mentions.assign_condition_field_json("param.fast", "off", a_param.tagsJson)
  assert_false(a_param_dup.ok)
  let a_bad_param = @authority_mentions.assign_condition_field_json("param.permission_mode", "yolo", "{}")
  assert_false(a_bad_param.ok)
  let a_bad_model_param = @authority_mentions.assign_condition_field_json("param.model_tier", "x", "{}")
  assert_false(a_bad_model_param.ok)
  let a_bad_json = @authority_mentions.assign_condition_field_json("repo", "a/b", "not-json")
  assert_false(a_bad_json.ok)
  let a_bad_existing_params = @authority_mentions.assign_condition_field_json(
    "repo",
    "a/b",
    "{\"parameters\":\"not-json\"}",
  )
  assert_false(a_bad_existing_params.ok)
  // parse_auto_launch_tags_json & validate_auto_launch_tags_json
  let p_undef = @authority_mentions.parse_auto_launch_tags_json("{\"v\":{\"\\u0000$xm\":\"u\"}}", false, "")
  assert_true(p_undef.ok)
  assert_eq(p_undef.normalizedJson, "{}")
  let p_ok = @authority_mentions.parse_auto_launch_tags_json(
    "{\"v\":{\"repo\":\"owner/repo\",\"machine\":\"" + uuid + "\",\"harness\":\"claude_code\",\"reuse\":\"idle\",\"parameters\":\"{\\\"fast\\\":\\\"true\\\",\\\"mode\\\":\\\"std\\\"}\"}}",
    true,
    "claude",
  )
  assert_true(p_ok.ok)
  assert_true(p_ok.normalizedJson.contains("machine:" + uuid))
  assert_true(p_ok.normalizedJson.contains("\"harness\":\"claude\""))
  // Validation errors
  assert_false(@authority_mentions.parse_auto_launch_tags_json("{\"v\":1}", false, "").ok)
  assert_false(@authority_mentions.parse_auto_launch_tags_json("{\"v\":{\"launch\":\"force\"}}", false, "").ok)
  assert_false(@authority_mentions.parse_auto_launch_tags_json("{\"v\":{\"repo\":1}}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("not-json", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"repo\":1}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"repo\":\" \"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"repo\":\"a/b\",\"pwd\":\"/tmp\"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"repo\":\"https://github.com/a/b\"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"pwd\":\"relative\"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"harness\":\"nope\"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"launch\":\"now\"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"reuse\":\"bad\"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"parameters\":\"bad\"}", false, "").ok)
  assert_false(
    @authority_mentions.validate_auto_launch_tags_json(
      "{\"parameters\":\"{\\\"effort\\\":\\\"high\\\"}\"}",
      false,
      "",
    ).ok,
  )
  assert_false(
    @authority_mentions.validate_auto_launch_tags_json(
      "{\"parameters\":\"{\\\"theme\\\":\\\"bad\\u0085\\\"}\"}",
      false,
      "",
    ).ok,
  )
  // Formatting
  assert_eq(
    @authority_mentions.format_auto_launch_mention_json(
      "{\"repo\":\"owner/repo\",\"machine\":\"machine:" + uuid + "\",\"harness\":\"claude\",\"parameters\":\"{\\\"fast\\\":\\\"true\\\"}\"}",
      "claude",
    ),
    "@claude repo:owner/repo machine:" + uuid + " param.fast:on",
  )
  assert_eq(
    @authority_mentions.format_handoff_mention_json(
      "@claude:1",
      "{\"machine\":\"Laptop\",\"effort\":\"high\"}",
      "",
      false,
      true,
    ),
    "@claude:1:handoff:@machine:Laptop effort:high",
  )
  assert_eq(
    @authority_mentions.format_handoff_mention_json(
      "＠claude:1",
      "{\"harness\":\"codex\",\"effort\":\"high\"}",
      "codex",
      true,
      true,
    ),
    "@claude:1:handoff:@codex effort:high",
  )
}

///|
test "launch_parameter_evidence exhaustive malformed branch coverage" {
  let d = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let base_choices = "[{\"key\":\"modelEffort\",\"selected\":\"model_0\",\"probabilities\":{\"model_0\":1}},{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1}}]"
  let wrap = fn(extra : String) {
    "{\"v\":{\"rubricVersion\":\"launch-parameters-v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" +
    d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":" +
    base_choices + extra + "}}"
  }
  // Valid extended ISO year dates (also exercises format_iso_ms + parse_iso_ms extended years)
  let ext_neg = "{\"v\":{\"rubricVersion\":\"launch-parameters-v1\",\"evaluatedAt\":\"-000100-01-01T00:00:00Z\",\"inputDigest\":\"" +
    d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":" + base_choices +
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{\"observedAt\":\"-000100-01-01T00:00:00Z\",\"target\":\"cloudflare-speed\",\"protocol\":\"https\",\"attempts\":2,\"failures\":2}}]}}}"
  assert_true(@authority_mentions.parse_launch_parameter_evidence_json(ext_neg) is Some(_))
  let ext_pos = "{\"v\":{\"rubricVersion\":\"launch-parameters-v1\",\"evaluatedAt\":\"+010000-01-01T00:00:00Z\",\"inputDigest\":\"" +
    d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":" + base_choices +
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{\"observedAt\":\"+010000-01-01T00:00:00Z\",\"target\":\"cloudflare-speed\",\"protocol\":\"https\",\"attempts\":2,\"failures\":0,\"latencyMedianMs\":10}}]}}}"
  assert_true(@authority_mentions.parse_launch_parameter_evidence_json(ext_pos) is Some(_))
  // Bad ISO dates (covers every parse_iso_ms rejection path)
  let bad_dates = [
    "202", "-000000-01-01", "2026-13-01", "2026-02-30", "2026-01-01X00:00",
    "2026-01-01T12", "2026-01-01T12:60", "2026-01-01T12:00:60",
    "2026-01-01T12:00:00.Z", "2026-01-01T24:01:00Z", "2026-01-01T12:00:00+25:00",
    "2026-01-01T12:00:00+01:60", "2026-01-01T12:00:00Q", "2026-01-01Z",
    "2026-ab-01", "2026-01-ab", "2026-01-01T12:00:00+ab:00",
    "2026-01-01T12:00:00+01:ab", "2026-01-01T12:00:00+01ab",
  ]
  for i = 0; i < bad_dates.length(); i = i + 1 {
    let payload = "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"" + bad_dates[i] +
      "\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":" + base_choices + "}}"
    assert_eq(@authority_mentions.parse_launch_parameter_evidence_json(payload), None)
  }
  // Bad sha256 non-hex char
  let bad_hex_d = "gaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  assert_eq(
    @authority_mentions.parse_launch_parameter_evidence_json(
      "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" +
      bad_hex_d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":" + base_choices + "}}",
    ),
    None,
  )
  // Missing / invalid top-level fields, selections, choices, only
  let top_bads = [
    "{\"v\":{\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{},\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"inputDigest\":\"" + d + "\",\"selections\":{},\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"selections\":{},\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"choices\":[]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":1}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"repo\",\"repo\":\"\"},\"choices\":" + base_choices + "}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[1]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":1}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"placement\",\"selected\":\"placement_any\",\"probabilities\":{\"placement_any\":1}},{\"key\":\"placement\",\"selected\":\"placement_any\",\"probabilities\":{\"placement_any\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1},\"only\":true}]}}",
    "{\"v\":{\"rubricVersion\":\"registration-parameters-v11\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1},\"only\":\"yes\"}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_1234\",\"probabilities\":{\"model_1234\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"model_ab\",\"probabilities\":{\"model_ab\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"modelEffort\",\"selected\":\"bad\",\"probabilities\":{\"bad\":1}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":1,\"probabilities\":{}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":1}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":\"str\"}}]}}",
    "{\"v\":{\"rubricVersion\":\"v1\",\"evaluatedAt\":\"2026-09-22T19:00:00Z\",\"inputDigest\":\"" + d + "\",\"selections\":{\"model\":\"m\",\"workspaceKind\":\"managed\"},\"choices\":[{\"key\":\"workspace\",\"selected\":\"workspace_0\",\"probabilities\":{\"workspace_0\":1,\"bad\":0}}]}}",
  ]
  for i = 0; i < top_bads.length(); i = i + 1 {
    assert_eq(@authority_mentions.parse_launch_parameter_evidence_json(top_bads[i]), None)
  }
  // Bad harness, fit, intent, placement, network, transfer, endpoint branches
  let extra_bads = [
    ",\"harness\":{\"inputDigest\":\"" + d + "\",\"selected\":\"\",\"probabilities\":{}}",
    ",\"harness\":{\"inputDigest\":\"" + d + "\",\"selected\":\"-bad\",\"probabilities\":{\"-bad\":1}}",
    ",\"harness\":{\"inputDigest\":\"" + d + "\",\"selected\":\"a!b\",\"probabilities\":{\"a!b\":1}}",
    ",\"harness\":{\"inputDigest\":\"" + d + "\",\"selected\":\"claude\"}",
    ",\"fit\":1",
    ",\"fit\":{\"inputDigest\":\"bad\",\"scores\":{}}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":1}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":{\"Bad!\":{\"score\":1,\"probabilities\":{}}}}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":{\"claude\":1}}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":{\"claude\":{\"score\":5,\"probabilities\":{}}}}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":{\"claude\":{\"score\":1,\"probabilities\":1}}}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":{\"claude\":{\"score\":1}}}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":{\"claude\":{\"score\":1,\"probabilities\":{\"9\":0.5}}}}",
    ",\"fit\":{\"inputDigest\":\"" + d + "\",\"scores\":{\"claude\":{\"score\":1,\"probabilities\":{\"1\":2,\"2\":0.5}}}}",
    ",\"intent\":1",
    ",\"intent\":{\"source\":\"jev\",\"selected\":\"summon\",\"probabilities\":{\"a\":0.1,\"b\":0.1,\"c\":0.1,\"d\":0.1,\"e\":0.1,\"f\":0.1,\"g\":0.1,\"h\":0.1,\"i\":0.1}}",
    ",\"intent\":{\"source\":\"jev\",\"selected\":\"summon\",\"probabilities\":{\"BAD\":1}}",
    ",\"intent\":{\"source\":\"jev\",\"selected\":\"summon\",\"probabilities\":{\"aaaaaaaaaaaaaaaaaaaaa\":1}}",
    ",\"placement\":1",
    ",\"placement\":{\"profile\":\"greedy\",\"ranking\":[]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":1}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[1]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":1}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"machineName\":\"\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"headroom\":5,\"frontier\":true,\"utility\":0.5}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":9999}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"startupFailedAt\":123}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"startupFailedAt\":\"bad\"}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"startupLatencyMs\":-1,\"startupQuality\":0.5}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":1}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{\"target\":\"cloudflare-speed\",\"observedAt\":\"2099-01-01T00:00:00Z\",\"protocol\":\"https\",\"attempts\":1,\"failures\":0}}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{\"target\":\"cloudflare-speed\",\"observedAt\":\"2026-09-22T19:00:00Z\",\"protocol\":\"http\",\"attempts\":1,\"failures\":0}}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{\"target\":\"cloudflare-speed\",\"observedAt\":\"2026-09-22T19:00:00Z\",\"protocol\":\"https\",\"attempts\":1.5,\"failures\":0}}]}",
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{\"target\":\"cloudflare-speed\",\"observedAt\":\"2026-09-22T19:00:00Z\",\"protocol\":\"https\",\"attempts\":1,\"failures\":2}}]}",
  ]
  for i = 0; i < extra_bads.length(); i = i + 1 {
    assert_eq(@authority_mentions.parse_launch_parameter_evidence_json(wrap(extra_bads[i])), None)
  }
  // Network with malformed sub-observations (silently dropped by machineNetworkObservation)
  let net_soft_drop = wrap(
    ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{" +
    "\"target\":\"cloudflare-speed\",\"observedAt\":\"2026-09-22T19:00:00Z\",\"protocol\":\"https\",\"attempts\":2,\"failures\":0," +
    "\"download\":1,\"upload\":{\"observedAt\":\"2026-09-22T19:00:00Z\",\"bytes\":0,\"durationMs\":100,\"mbps\":0,\"shortSample\":true}," +
    "\"packetLoss\":{\"target\":\"1.1.1.1\",\"protocol\":\"icmp\",\"sent\":10,\"received\":5}," +
    "\"hub\":1,\"harnesses\":{\"claude\":1,\"Bad!\":{}}" +
    "}}]}",
  )
  assert_true(@authority_mentions.parse_launch_parameter_evidence_json(net_soft_drop) is Some(_))
  // More transfer rejection paths (bad observedAt, duration, mbps, shortSample, rate mismatch)
  let bad_transfers = [
    "{\"observedAt\":\"bad\",\"bytes\":100,\"durationMs\":100,\"mbps\":0.008,\"shortSample\":true}",
    "{\"observedAt\":\"2026-09-22T19:00:00Z\",\"bytes\":100,\"durationMs\":0,\"mbps\":0.008,\"shortSample\":true}",
    "{\"observedAt\":\"2026-09-22T19:00:00Z\",\"bytes\":100,\"durationMs\":100,\"mbps\":-1,\"shortSample\":true}",
    "{\"observedAt\":\"2026-09-22T19:00:00Z\",\"bytes\":100,\"durationMs\":100,\"mbps\":0.008,\"shortSample\":\"yes\"}",
    "{\"observedAt\":\"2026-09-22T19:00:00Z\",\"bytes\":100,\"durationMs\":100,\"mbps\":99,\"shortSample\":true}",
  ]
  for i = 0; i < bad_transfers.length(); i = i + 1 {
    let p = wrap(
      ",\"placement\":{\"profile\":\"balanced\",\"ranking\":[{\"harness\":\"claude\",\"machineId\":\"m1\",\"fit\":0.5,\"frontier\":true,\"utility\":0.5,\"networkQuality\":0.5,\"network\":{\"target\":\"cloudflare-speed\",\"observedAt\":\"2026-09-22T19:00:00Z\",\"protocol\":\"https\",\"attempts\":2,\"failures\":0,\"download\":" +
      bad_transfers[i] + "}}]}",
    )
    assert_true(@authority_mentions.parse_launch_parameter_evidence_json(p) is Some(_))
  }
}

///|
test "agent_auto_mention extra edge cases for full branch coverage" {
  let hi = "😀".unsafe_substring(start=0, end=1)
  assert_eq(@authority_mentions.quote_condition_value("\u{01}x😀"), "\u{01}x😀")
  // UUID bad dash & bad hex
  assert_eq(
    @authority_mentions.machine_launch_tag_value("machine:c04a3f1d_a863-477d-b169-5a089ed17971"),
    "machine:c04a3f1d_a863-477d-b169-5a089ed17971",
  )
  assert_eq(
    @authority_mentions.machine_launch_tag_value("machine:zzzzzzzz-a863-477d-b169-5a089ed17971"),
    "machine:zzzzzzzz-a863-477d-b169-5a089ed17971",
  )
  // Parameter values: UTF-8 2/3/4-byte + lone surrogate, >32 keys, non-string value, invalid id
  assert_true(
    @authority_mentions.validate_auto_launch_tags_json(
      "{\"parameters\":\"{\\\"theme\\\":\\\"é中😀" + hi + "\\\"}\"}",
      false,
      "",
    ).ok,
  )
  assert_false(
    @authority_mentions.validate_auto_launch_tags_json(
      "{\"parameters\":\"{\\\"1bad\\\":\\\"x\\\"}\"}",
      false,
      "",
    ).ok,
  )
  assert_false(
    @authority_mentions.validate_auto_launch_tags_json(
      "{\"parameters\":\"{\\\"a!\\\":\\\"x\\\"}\"}",
      false,
      "",
    ).ok,
  )
  assert_false(
    @authority_mentions.validate_auto_launch_tags_json(
      "{\"parameters\":\"{\\\"theme\\\":123}\"}",
      false,
      "",
    ).ok,
  )
  // > 32 keys
  let kbuf = StringBuilder()
  kbuf.write_string("{\"parameters\":\"{")
  for i = 0; i < 33; i = i + 1 {
    if i > 0 {
      kbuf.write_char(',')
    }
    kbuf.write_string("\\\"k" + i.to_string() + "\\\":\\\"v\\\"")
  }
  kbuf.write_string("}\"}")
  assert_false(@authority_mentions.validate_auto_launch_tags_json(kbuf.to_string(), false, "").ok)
  // Multiple invalid tags in same object (covers early-return inside tags.each)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"repo\":\" \",\"pwd\":\" \"}", false, "").ok)
  assert_false(@authority_mentions.validate_auto_launch_tags_json("{\"repo\":\"not_a_repo\"}", false, "").ok)
  assert_false(@authority_mentions.parse_auto_launch_tags_json("not-json", false, "").ok)
  assert_false(@authority_mentions.parse_auto_launch_tags_json("{\"v\":{\"a\":1,\"b\":2}}", false, "").ok)
  // Summon text & trailing condition edge cases
  assert_false(@authority_mentions.is_condition_summon_text("@:"))
  assert_false(@authority_mentions.is_condition_summon_text("@a"))
  assert_eq(@authority_mentions.auto_launch_summon_prefix_len("@a"), -1)
  assert_eq(@authority_mentions.check_trailing_condition_error("   "), None)
  assert_eq(@authority_mentions.check_trailing_condition_error(" a b:"), None)
  assert_eq(@authority_mentions.check_trailing_condition_error(" :x"), None)
  // assign_condition_field_json with empty parameters string & format with bad JSON
  let empty_p = @authority_mentions.assign_condition_field_json("repo", "a/b", "{\"parameters\":\"\"}")
  assert_true(empty_p.ok)
  assert_eq(@authority_mentions.format_auto_launch_mention_json("not-json", ""), "@auto")
  // Single-char / empty agent_mention edge cases
  assert_eq(@authority_mentions.repo_summon_reference("https://host:abc/a/b"), None)
  assert_eq(@authority_mentions.repo_summon_reference("https://[::1]extra/a/b"), None)
  assert_eq(@authority_mentions.repo_summon_reference("https://a:b:c/d/e"), None)
  assert_eq(@authority_mentions.repo_summon_reference("git@github.com:onlyone"), None)
  assert_eq(@authority_mentions.repo_summon_reference("a@b@c:d/e"), None)
}
