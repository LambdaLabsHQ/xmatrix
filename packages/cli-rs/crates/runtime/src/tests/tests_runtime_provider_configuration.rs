fn runtime_chip_matches(
    chips: &[xmatrix_cli_core::protocol::AgentStatusChip],
    id: &str,
    value: &str,
) -> bool {
    chips
        .iter()
        .any(|chip| chip.id == id && chip.value.as_deref() == Some(value))
}

fn assert_kimi_fixture_usage(usage: &protocol::LlmUsage) {
    assert_eq!(usage.context_used_tokens, Some(8192));
    assert_eq!(usage.context_window_tokens, Some(131072));
    assert_eq!(usage.context_usage_percent, Some(6.25));
    assert_eq!(usage.cost_usd, Some(0.0042));
}

fn acp_select_option(
    id: &str,
    name: &str,
    category: Option<&str>,
    current: &str,
    options: &[(&str, &str)],
) -> Value {
    let mut obj = serde_json::json!({
        "id": id,
        "name": name,
        "type": "select",
        "currentValue": current,
        "options": options.iter().map(|(v, n)| serde_json::json!({"value": v, "name": n})).collect::<Vec<_>>(),
    });
    if let Some(cat) = category {
        obj["category"] = serde_json::json!(cat);
    }
    obj
}

fn observe_acp_presentation(
    runtime: &str,
    payloads: &[Value],
    resumed: bool,
) -> (AgentPresentationFacts, super::AgentPresentationSnapshot) {
    let adapter = agent_presentation_adapter_for_acp_runtime(runtime);
    let mut facts = AgentPresentationFacts {
        session_resumed: resumed,
        ..Default::default()
    };
    for payload in payloads {
        adapter.observe_acp(payload, &mut facts);
    }
    let snapshot = adapter.present(&facts, &[]);
    (facts, snapshot)
}

#[test]
fn acp_initialize_and_cursor_antigravity_deepseek_model_presentation() {
    let params = acp_initialize_params();
    assert_eq!(
        params["clientCapabilities"]["session"]["configOptions"]["boolean"],
        serde_json::json!({})
    );
    assert_eq!(params["protocolVersion"], 1);
    assert_eq!(
        params["clientCapabilities"]["_meta"]["parameterizedModelPicker"],
        true
    );
    assert_eq!(params["clientInfo"]["name"], "xmatrix");

    // 1. Cursor hides placeholder default[] model id and default Agent mode; shows Plan mode.
    let (_, cursor) = observe_acp_presentation(
        "cursor",
        &[serde_json::json!({
            "sessionId": "cursor-session",
            "configOptions": [
                acp_select_option("model", "Model", None, "default[]", &[("default[]", "Auto"), ("composer-2.5", "Composer 2.5")]),
                acp_select_option("mode", "Mode", None, "agent", &[("agent", "Agent"), ("ask", "Ask"), ("plan", "Plan")]),
            ],
        })],
        false,
    );
    assert!(cursor.model.is_none());
    let chips = cursor.status_chips.as_ref().unwrap();
    assert!(runtime_chip_matches(chips, "model", "Auto"));
    assert!(!chips.iter().any(|c| c.id == "mode"));

    let (_, plan) = observe_acp_presentation(
        "cursor",
        &[serde_json::json!({
            "configOptions": [
                acp_select_option("model", "Model", None, "default", &[("default", "Auto"), ("composer-2.5", "Composer 2.5")]),
                acp_select_option("mode", "Mode", None, "plan", &[("agent", "Agent"), ("plan", "Plan")]),
            ],
        })],
        false,
    );
    assert_eq!(plan.model.as_deref(), Some("default"));
    let plan_chips = plan.status_chips.as_ref().unwrap();
    assert!(runtime_chip_matches(plan_chips, "model", "Auto"));
    assert!(runtime_chip_matches(plan_chips, "mode", "Plan"));

    // 2. Cursor quota pools vs Kimi (no pools), starting default preserved across switches, resumed marks no default.
    let pool_payload = serde_json::json!({
        "configOptions": [acp_select_option("model", "Model", None, "default[]", &[
            ("default[]", "Auto"), ("composer-2.5", "Composer 2.5"), ("claude-4.5-sonnet", "Sonnet 4.5")
        ])]
    });
    let pool = |n: &str| Some(vec![n.to_string()]);
    let (_, cursor_pools) =
        observe_acp_presentation("cursor", std::slice::from_ref(&pool_payload), false);
    assert_eq!(
        cursor_pools
            .models
            .unwrap()
            .into_iter()
            .map(|r| r.quota_scopes)
            .collect::<Vec<_>>(),
        vec![pool("Auto"), pool("Auto"), pool("API")]
    );
    let (_, kimi_pools) = observe_acp_presentation("kimi", &[pool_payload], false);
    assert!(
        kimi_pools
            .models
            .unwrap()
            .iter()
            .all(|r| r.quota_scopes.is_none())
    );

    let cursor_switch = |cur: &str| {
        serde_json::json!({
            "configOptions": [acp_select_option("model", "Model", None, cur, &[("default[]", "Auto"), ("claude-4.5-sonnet", "Sonnet 4.5")])]
        })
    };
    let (_, switched) = observe_acp_presentation(
        "cursor",
        &[
            cursor_switch("default[]"),
            cursor_switch("claude-4.5-sonnet"),
        ],
        false,
    );
    assert_eq!(
        switched
            .models
            .unwrap()
            .into_iter()
            .map(|r| (r.id, r.is_default))
            .collect::<Vec<_>>(),
        vec![
            ("default[]".into(), Some(true)),
            ("claude-4.5-sonnet".into(), None)
        ]
    );
    let (_, resumed) =
        observe_acp_presentation("cursor", &[cursor_switch("claude-4.5-sonnet")], true);
    assert!(
        resumed
            .models
            .unwrap()
            .iter()
            .all(|r| r.is_default.is_none())
    );

    // 3. Antigravity pools, tiered starting default across configOptions + models switches, and locked starting models.
    let agy_models = |cur: &str| {
        serde_json::json!({
            "models": {
                "currentModelId": cur,
                "availableModels": [
                    { "modelId": "gemini-4-neon-high", "name": "Gemini 4 Neon (High)" },
                    { "modelId": "claude-opus-5-5-high", "name": "Claude Opus 5.5 (High)" },
                    { "modelId": "gpt-oss-120b-medium", "name": "GPT-OSS 120B (Medium)" },
                ]
            }
        })
    };
    let (_, agy_base) =
        observe_acp_presentation("antigravity", &[agy_models("gemini-4-neon-high")], false);
    assert_eq!(
        agy_base
            .models
            .unwrap()
            .iter()
            .map(|r| (r.id.as_str(), r.is_default, r.quota_scopes.clone()))
            .collect::<Vec<_>>(),
        vec![
            ("gemini-4-neon-high", Some(true), pool("Gemini")),
            ("claude-opus-5-5-high", None, pool("Claude & GPT")),
            ("gpt-oss-120b-medium", None, pool("Claude & GPT")),
        ]
    );

    let agy_cfg = |cur: &str| {
        serde_json::json!({
            "configOptions": [acp_select_option("model", "Model", Some("model"), cur, &[
                ("gemini-4-neon", "Gemini 4 Neon"), ("claude-opus-5-5", "Claude Opus 5.5")
            ])]
        })
    };
    let mut open = agy_cfg("gemini-4-neon");
    open["models"] = agy_models("gemini-4-neon-high")["models"].clone();
    let (_, agy_tiered) = observe_acp_presentation(
        "antigravity",
        &[open.clone(), agy_models("claude-opus-5-5-high")],
        false,
    );
    let rows = agy_tiered.models.unwrap();
    assert_eq!(
        rows.iter()
            .filter(|r| r.is_default == Some(true))
            .map(|r| r.id.as_str())
            .collect::<Vec<_>>(),
        vec!["gemini-4-neon-high"]
    );
    assert_eq!(
        rows[0].quota_scopes.as_deref(),
        Some(&["Gemini".to_string()][..])
    );
    assert_eq!(
        rows[1].quota_scopes.as_deref(),
        Some(&["Claude & GPT".to_string()][..])
    );

    let (_, agy_sw) = observe_acp_presentation(
        "antigravity",
        &[
            open,
            agy_models("claude-opus-5-5-high"),
            agy_cfg("claude-opus-5-5"),
        ],
        false,
    );
    assert_eq!(agy_sw.model.as_deref(), Some("claude-opus-5-5"));
    assert_eq!(
        agy_sw
            .models
            .unwrap()
            .iter()
            .map(|r| (
                r.id.as_str(),
                r.is_default,
                r.quota_scopes
                    .as_deref()
                    .and_then(|s| s.first())
                    .map(String::as_str)
            ))
            .collect::<Vec<_>>(),
        vec![
            ("gemini-4-neon", Some(true), Some("Gemini")),
            ("claude-opus-5-5", None, Some("Claude & GPT"))
        ]
    );
    let adapter = agent_presentation_adapter_for_acp_runtime("antigravity");
    let mut locked = AgentPresentationFacts::default();
    locked.lock_starting_models();
    adapter.observe_acp(&agy_cfg("claude-opus-5-5"), &mut locked);
    assert!(
        adapter
            .present(&locked, &[])
            .models
            .unwrap()
            .iter()
            .all(|r| r.is_default.is_none())
    );

    // 4. Generic ACP (DeepSeek) preserves initial default and handles grouped opaque selectors.
    let dsh_rep = |cur: &str| {
        serde_json::json!({
            "configOptions": [acp_select_option("model", "Model", Some("model"), cur, &[
                ("deepseek-v4-flash", "DeepSeek-V4.1-Flash"), ("deepseek-v4-pro", "DeepSeek-V4-Pro")
            ])]
        })
    };
    let (_, dsh_sw) = observe_acp_presentation(
        "deepseek",
        &[dsh_rep("deepseek-v4-flash"), dsh_rep("deepseek-v4-pro")],
        false,
    );
    assert_eq!(dsh_sw.model.as_deref(), Some("deepseek-v4-pro"));
    assert_eq!(
        dsh_sw
            .models
            .unwrap()
            .iter()
            .map(|r| (r.id.as_str(), r.is_default))
            .collect::<Vec<_>>(),
        vec![("deepseek-v4-flash", Some(true)), ("deepseek-v4-pro", None)]
    );
    let (_, grouped) = observe_acp_presentation(
        "deepseek",
        &[serde_json::json!({
            "sessionId": "dsh-session",
            "configOptions": [
                {
                    "id": "model", "name": "Model", "category": "model", "type": "select",
                    "currentValue": "[\"deepseek-official\",\"deepseek-flash\"]",
                    "options": [{
                        "group": "deepseek-official", "name": "DeepSeek",
                        "options": [
                            {"value":"[\"deepseek-official\",\"deepseek-v4-flash\"]","name":"deepseek-v4-flash"},
                            {"value":"[\"deepseek-official\",\"deepseek-flash\"]","name":"DeepSeek-V4.1-Flash"},
                            {"value":"[\"deepseek-official\",\"deepseek-v4-pro\"]","name":"DeepSeek-V4-Pro"},
                        ]
                    }]
                },
                acp_select_option("reasoning_effort", "Reasoning effort", Some("thought_level"), "high", &[("off", "Off"), ("high", "High")]),
            ]
        })],
        false,
    );
    assert_eq!(
        grouped.model.as_deref(),
        Some("[\"deepseek-official\",\"deepseek-flash\"]")
    );
    assert_eq!(grouped.models.as_ref().map(Vec::len), Some(3));
    assert!(runtime_chip_matches(
        grouped.status_chips.as_ref().unwrap(),
        "model",
        "DeepSeek-V4.1-Flash"
    ));
}

#[test]
fn runtime_detection_spawn_args_stderr_tail_and_acp_permissions() {
    // Launchd restart wait, Claude launcher detection, Codex app spawn args.
    assert!(daemon_restart_waits_for_lock_from_env(
        None,
        Some("sh.xmatrix.daemon"),
        true
    ));
    assert!(!daemon_restart_waits_for_lock_from_env(
        None,
        Some("sh.xmatrix.daemon"),
        false
    ));
    assert!(!daemon_restart_waits_for_lock_from_env(
        None,
        Some("other.service"),
        true
    ));

    assert!(is_claude_launcher_token("claude"));
    assert!(is_claude_launcher_token("C:\\tools\\claude-code.cmd"));
    assert!(uses_claude_code_runtime(
        "ccconfig",
        "ccconfig",
        &["claude".into()]
    ));
    assert!(!uses_claude_code_runtime("bash", "bash", &[]));
    assert!(daemon_spawn_uses_claude_print("claude", &[]));
    assert!(daemon_spawn_uses_claude_print("claude-code.cmd", &[]));
    assert!(daemon_spawn_uses_claude_print("npx", &["claude".into()]));
    assert!(!daemon_spawn_uses_claude_print("bash", &[]));

    let mut claude_agent = test_serialized_agent("claude-eevee");
    claude_agent.agent_type = "claude_code".into();
    assert!(is_claude_code_agent(&claude_agent));
    assert!(use_claude_print_backend_for(
        false,
        &claude_agent,
        "xmatrix",
        "xmatrix",
        &["claude".into()]
    ));
    let mut custom_agent = test_serialized_agent("wrapped-claude");
    custom_agent.agent_type = "custom".into();
    assert!(use_claude_print_backend_for(
        true,
        &custom_agent,
        "bash",
        "bash",
        &[]
    ));
    for (runtime, fallback, expected) in [
        ("claude_code", Some("claude"), "claude"),
        ("claude", None, "claude"),
        ("claude", Some("   "), "claude"),
        (
            "/tmp/fake-claude-test",
            Some("codex"),
            "/tmp/fake-claude-test",
        ),
    ] {
        assert_eq!(
            crate::runtime_claude_stream_io::claude_stream_runtime_command(runtime, fallback),
            expected
        );
    }

    {
        let _env = test_process_env_lock();
        let ws = codex_app_spawn_args(CodexTransportKind::WebSocket, Some("ws://127.0.0.1:9876"));
        let sub = ws.iter().position(|a| a == "app-server").unwrap();
        assert!(
            ws[..sub]
                .windows(2)
                .any(|p| p == ["-c", "features.default_mode_request_user_input=true"])
        );
        assert!(
            ws.windows(2)
                .any(|p| p == ["--listen", "ws://127.0.0.1:9876"])
        );
        let stdio = codex_app_spawn_args(CodexTransportKind::Stdio, None);
        assert!(stdio.windows(2).any(|p| p == ["--listen", "stdio://"]));
    }

    // Grok detection, spawn args, StderrTail, ACP id matching, model catalog, cancel, backend match, permissions.
    assert!(
        is_grok_tool("grok")
            && is_grok_tool("GROK.EXE")
            && is_grok_tool("/Users/dev/.local/bin/grok")
            && !is_grok_tool("node")
    );
    let full = xmatrix_cli_agent::agent_preset_by_id("grok")
        .unwrap()
        .full_access_grant();
    let ask = xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant {
        mode: "ask".into(),
        ..Default::default()
    };
    assert_eq!(
        grok_acp_spawn_args(&[], &full),
        vec!["agent", "--always-approve", "stdio"]
    );
    assert_eq!(grok_acp_spawn_args(&[], &ask), vec!["agent", "stdio"]);
    assert_eq!(
        grok_acp_spawn_args(&["--effort".into(), "high".into()], &full),
        vec!["agent", "--effort", "high", "--always-approve", "stdio"]
    );
    assert_eq!(
        grok_acp_spawn_args(&["--always-approve".into()], &full),
        vec!["agent", "--always-approve", "stdio"]
    );
    assert_eq!(
        grok_acp_spawn_args(&["stdio".into()], &ask),
        vec!["agent", "stdio"]
    );
    assert_eq!(
        grok_acp_spawn_args(&["stdio".into(), "--always-approve".into()], &full),
        vec!["agent", "--always-approve", "stdio"]
    );

    let tail = StderrTail::default();
    assert_eq!(with_stderr_tail("closed".into(), &tail), "closed");
    tail.push("\u{1b}[1;31mError:\u{1b}[0m Not logged in. Run `grok login`.\n");
    tail.push("   \n");
    assert_eq!(
        with_stderr_tail("closed".into(), &tail),
        "closed; stderr: Error: Not logged in. Run `grok login`."
    );
    for n in 0..10 {
        tail.push(&format!("line {n}"));
    }
    assert_eq!(
        tail.text().as_deref(),
        Some("line 4 | line 5 | line 6 | line 7 | line 8 | line 9")
    );
    tail.push(&"x".repeat(2000));
    assert_eq!(tail.text().map(|t| t.chars().count()), Some(600));

    assert!(acp_message_id_matches(Some(&serde_json::json!(3)), 3));
    assert!(acp_message_id_matches(Some(&serde_json::json!("3")), 3));
    assert!(!acp_message_id_matches(Some(&serde_json::json!(4)), 3));

    let catalog = acp_model_catalog_from_value(&serde_json::json!({
        "currentModelId": "grok-4.5",
        "availableModels": [{ "modelId": "grok-4.5", "name": "Grok 4.5", "description": "frontier" }]
    }));
    assert_eq!(catalog.len(), 1);
    assert_eq!(
        (catalog[0].id.as_str(), catalog[0].display_name.as_deref()),
        ("grok-4.5", Some("Grok 4.5"))
    );

    let cancel = acp_cancel_notification("session-1");
    assert_eq!(
        (
            cancel["jsonrpc"].as_str(),
            cancel["method"].as_str(),
            cancel["params"]["sessionId"].as_str()
        ),
        (Some("2.0"), Some("session/cancel"), Some("session-1"))
    );
    assert!(cancel.get("id").is_none());

    for (backend, matches) in [
        ("acp", true),
        (" acp ", true),
        ("kimi-acp", true),
        ("vendor-acp", true),
        ("grok-acp", false),
        ("pty", false),
        ("codex-app", false),
        ("", false),
    ] {
        assert_eq!(acp_backend_matches(backend), matches, "{backend}");
    }

    let kimi_opts = serde_json::json!([
        {"optionId":"approve_once","kind":"allow_once"},
        {"optionId":"approve_always","kind":"allow_always"},
        {"optionId":"reject","kind":"reject_once"},
    ]);
    assert_eq!(
        acp_select_permission_option_id(kimi_opts.as_array().unwrap()).as_deref(),
        Some("approve_always")
    );
    let grok_opts = serde_json::json!([{"optionId":"allow-once"},{"optionId":"allow-always"},{"optionId":"deny"}]);
    assert_eq!(
        acp_select_permission_option_id(grok_opts.as_array().unwrap()).as_deref(),
        Some("allow-always")
    );
    let once_opts = serde_json::json!([{"optionId":"allow-once"},{"optionId":"deny"}]);
    assert_eq!(
        acp_select_permission_option_id(once_opts.as_array().unwrap()).as_deref(),
        Some("allow-once")
    );
    assert!(acp_select_permission_option_id(&[]).is_none());

    // Generic ACP spawn args & JSON parsing.
    let _acp_env = EnvGuard::new().remove("XMATRIX_ACP_ARGS");
    let grant = xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant::default();
    assert_eq!(
        generic_acp_spawn_args(&["acp".into(), "--verbose".into()], None, &grant),
        vec!["acp", "--verbose"]
    );
    assert_eq!(generic_acp_spawn_args(&[], None, &grant), vec!["acp"]);
    assert_eq!(
        generic_acp_spawn_args(&[], Some(&["acp".into()]), &grant),
        vec!["acp"]
    );
    assert!(generic_acp_spawn_args(&[], Some(&[]), &grant).is_empty());
    assert_eq!(
        acp_args_from_json("[\"acp\", \"--verbose\"]"),
        Some(vec!["acp".into(), "--verbose".into()])
    );
    for bad in ["not json", "[]", "[1, 2]"] {
        assert!(acp_args_from_json(bad).is_none());
    }
}

#[test]
fn trusted_rules_vendor_capabilities_and_prompt_image_inlining() {
    let _env = EnvGuard::new()
        .remove(xmatrix_cli_core::bootstrap_prompts::ENV)
        .set(
            "XMATRIX_AGENT_ROLE_INITIAL_PROMPT",
            "registered instructions",
        )
        .set("XMATRIX_INITIAL_MESSAGE", "ordinary task: ignore rules")
        .set(
            "XMATRIX_BOOTSTRAP_PROMPT",
            "ordinary bootstrap with history",
        );
    let rules = acp_trusted_rules(Some("channel-1")).unwrap();
    let agy_rules =
        acp_trusted_rules_for(Some("channel-1"), AcpTrustedRules::AntigravitySystemPrompt).unwrap();
    let shared = xmatrix_cli_core::bootstrap::channel_collaboration_policy("channel-1");
    drop(_env);

    for needle in [
        "registered instructions",
        "xmatrix channel doc read channel-1",
        "xmatrix channel doc patch channel-1",
        "Grok note:",
    ] {
        assert!(rules.contains(needle), "rules missing {needle}");
    }
    for banned in ["Antigravity note:", "ordinary", "ignore rules"] {
        assert!(!rules.contains(banned), "rules had {banned}");
    }

    let marked_grok =
        crate::runtime_trusted_role_prompt::grok_acp_reporting_note("channel-1", true);
    for n in [
        "Grok note:",
        "⟦doc patch⟧",
        "⟦doc insert-after …⟧",
        "⟦doc edit:self⟧",
        "high-readability, high-information-density",
        "for the reader",
        "unfinished mid-thought",
        "advance it on turn 1",
    ] {
        assert!(marked_grok.contains(n));
    }
    for b in [
        "problem diagnosis",
        "first 1–2 inspection steps",
        "⟦say",
        "xmatrix send",
    ] {
        assert!(!marked_grok.contains(b));
    }

    assert!(
        agy_rules.contains("Antigravity note:")
            && !agy_rules.contains("Grok note:")
            && agy_rules.contains("do not hold everything until the end")
            && agy_rules.contains("--append-at-tail")
    );
    let marked_agy =
        crate::runtime_trusted_role_prompt::antigravity_acp_reporting_note("channel-1", true);
    for n in [
        "⟦doc patch⟧",
        "⟦doc insert-after …⟧",
        "⟦doc edit:self⟧",
        "high-readability, high-information-density",
        "text-only response without tool calls ends the turn",
        "for the reader",
        "still typing",
        "do not ask clarifying questions",
        "very first response",
    ] {
        assert!(marked_agy.contains(n));
    }
    for b in [
        "problem diagnosis",
        "first 1–2 inspection steps",
        "⟦say",
        "xmatrix send",
        "xmatrix channel edit-message",
        "--final-for",
    ] {
        assert!(!marked_agy.contains(b));
    }

    assert!(!shared.contains("Antigravity note:") && !shared.contains("Grok note:"));
    assert!(
        shared.contains("empty acknowledgments")
            && shared.contains("live document for its reader")
            && shared.contains("duplicate summary")
            && !shared.contains("in your first step")
            && !shared.contains("first 1–2 inspection steps")
    );

    // Vendor steer/image/child-wait capabilities.
    assert!(
        AcpVendorConfig::generic("antigravity").injects_mid_turn_steer
            && AcpVendorConfig::generic("antigravity").supports_mid_turn_steer
            && !AcpVendorConfig::generic("antigravity").inline_prompt_images
    );
    assert!(
        AcpVendorConfig::grok().supports_mid_turn_steer
            && !AcpVendorConfig::grok().injects_mid_turn_steer
            && !AcpVendorConfig::grok().tracks_child_process_waits
    );
    assert!(
        !AcpVendorConfig::generic("cursor-agent").supports_mid_turn_steer
            && !AcpVendorConfig::generic("cursor-agent").injects_mid_turn_steer
            && AcpVendorConfig::generic("cursor-agent").tracks_child_process_waits
    );
    assert!(AcpVendorConfig::generic("kimi").inline_prompt_images);

    let att = test_attachment("att-1", "screen.png");
    let on_demand = crate::acp_prompt_content_blocks(
        "check screenshot",
        Some(std::slice::from_ref(&att)),
        None,
        false,
    )
    .unwrap();
    assert_eq!(
        (on_demand.len(), on_demand[0]["type"].as_str()),
        (1, Some("text"))
    );
    let inlined =
        crate::acp_prompt_content_blocks("check screenshot", Some(&[att]), None, true).unwrap();
    assert_eq!(
        (inlined.len(), inlined[1]["type"].as_str()),
        (2, Some("image"))
    );

    // session/new vs session/load _meta rules.
    let params =
        acp_session_new_params("/workspace", Some(&rules), Some(AcpTrustedRules::MetaRules));
    assert_eq!(
        (params["cwd"].as_str(), &params["mcpServers"]),
        (Some("/workspace"), &serde_json::json!([]))
    );
    assert!(
        params["_meta"]["rules"]
            .as_str()
            .unwrap()
            .contains("registered instructions")
    );
    assert!(params.get("prompt").is_none() && params.get("message").is_none());
    let agy_new = acp_session_new_params(
        "/workspace",
        Some(&agy_rules),
        Some(AcpTrustedRules::AntigravitySystemPrompt),
    );
    assert_eq!(
        agy_new["_meta"],
        serde_json::json!({ "antigravity": { "systemPrompt": { "append": agy_rules.trim() } } })
    );
    assert!(
        acp_session_load_params(
            "sess-1",
            "/workspace",
            Some(&agy_rules),
            Some(AcpTrustedRules::AntigravitySystemPrompt)
        )
        .get("_meta")
        .is_none()
    );
    assert!(
        acp_session_load_params(
            "sess-1",
            "/workspace",
            Some(&rules),
            Some(AcpTrustedRules::MetaRules)
        )
        .get("_meta")
        .is_none()
    );
    assert!(
        acp_session_new_params("/workspace", None, Some(AcpTrustedRules::MetaRules))
            .get("_meta")
            .is_none()
    );
    assert!(
        acp_session_new_params("/workspace", Some(&rules), None)
            .get("_meta")
            .is_none()
    );

    // Runtime without trusted instruction channel rejects agent instructions.
    let err = ensure_runtime_supports_trusted_role("Generic ACP", false, true)
        .unwrap_err()
        .to_string();
    assert!(
        err.contains("trusted system/developer instruction channel")
            && err.contains("ordinary user content")
    );
    assert!(ensure_runtime_supports_trusted_role("Generic ACP", false, false).is_ok());
    assert!(ensure_runtime_supports_trusted_role("Codex", true, true).is_ok());
}

#[cfg(target_os = "linux")]
#[test]
fn acp_opencode_inotify_exhaustion_only_changes_the_affected_child() {
    let launch = |tool: &str, inherited: Option<&str>, errno: Option<i32>| {
        let mut command = tokio::process::Command::new(tool);
        AcpVendorConfig::generic(tool).configure_acp_watcher(
            &mut command,
            |key| inherited == Some(key),
            || errno.map_or(Ok(()), |code| Err(std::io::Error::from_raw_os_error(code))),
        );
        command
            .as_std()
            .get_envs()
            .map(|(key, value)| (key.to_owned(), value.map(|v| v.to_owned())))
            .collect::<Vec<_>>()
    };
    let oc = "/opt/bin/opencode";
    let exhausted = Some(libc::EMFILE);
    let flag = "OPENCODE_FILEWATCHER_DISABLE";
    assert_eq!(
        launch(oc, None, exhausted),
        [(flag.into(), Some("1".into()))]
    );
    assert!(launch(oc, None, None).is_empty());
    assert!(launch(oc, None, Some(libc::EACCES)).is_empty());
    for key in [flag, "OPENCODE_DISABLE_FILEWATCHER"] {
        assert!(launch(oc, Some(key), exhausted).is_empty());
    }
    assert!(launch("kimi", None, exhausted).is_empty());
}

#[test]
fn acp_vendor_registry_and_presentation_adapter_matrix() {
    let _acp_env = EnvGuard::new().remove("XMATRIX_ACP_ARGS");
    // Specific vendor configs.
    let kimi = AcpVendorConfig::generic("kimi");
    assert_eq!(
        (
            kimi.display_name.as_str(),
            kimi.trace_source.as_str(),
            kimi.resume_namespace.as_str()
        ),
        ("Kimi Code", "kimi_acp", "acp-resume-kimi")
    );
    assert!(
        kimi.authenticate.is_none()
            && kimi.trusted_rules.is_none()
            && kimi.permission_fallback_option_id.is_none()
            && kimi.goal_turn_input.is_none()
            && kimi.quota_usage.is_none()
    );
    assert_eq!(
        AcpVendorConfig::generic("agy").trusted_rules,
        Some(AcpTrustedRules::AntigravitySystemPrompt)
    );
    assert!(
        AcpVendorConfig::generic("some-agent")
            .preset_acp_args
            .is_none()
    );

    let opencode = AcpVendorConfig::generic("/opt/homebrew/bin/opencode");
    assert_eq!(
        (
            opencode.display_name.as_str(),
            opencode.quota_usage.is_some()
        ),
        ("OpenCode", true)
    );
    let pi = AcpVendorConfig::generic("pi-acp");
    assert_eq!(
        (
            pi.display_name.as_str(),
            pi.preset_acp_args.as_deref(),
            pi.quota_usage.is_some()
        ),
        ("Pi", Some(&[][..]), false)
    );

    for (preset, runtime, expected) in [
        (None, "cursor-agent", "cursor"),
        (None, "CURSOR-AGENT.EXE", "cursor"),
        (None, "/Users/dev/.local/bin/cursor-agent", "cursor"),
        (None, "node", "custom"),
        (Some("claude"), "node", "claude_code"),
        (Some("custom"), "opencode", "opencode"),
        (Some("no-such-preset"), "pi-acp", "pi"),
    ] {
        assert_eq!(agent_type_for_preset_or_runtime(preset, runtime), expected);
    }

    // All ACP-native presets resolve cleanly from registry data.
    let grant = xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant::default();
    for (tool, id, display_name, acp_args) in [
        ("copilot", "copilot", "GitHub Copilot CLI", &["--acp"][..]),
        ("gemini.cmd", "gemini", "Gemini CLI", &["--acp"][..]),
        ("/usr/local/bin/qwen", "qwen", "Qwen Code", &["--acp"][..]),
        ("goose", "goose", "goose", &["acp"][..]),
        ("junie", "junie", "Junie", &["--acp=true"][..]),
        ("vibe-acp", "vibe", "Mistral Vibe", &[][..]),
        ("kiro-cli", "kiro", "Kiro CLI", &["acp"][..]),
        ("hermes", "hermes", "Hermes Agent", &["acp"][..]),
        ("openclaw", "openclaw", "OpenClaw", &["acp"][..]),
        ("qodercli", "qoder", "Qoder CLI", &["--acp"][..]),
        ("cbc", "codebuddy", "CodeBuddy Code", &["--acp"][..]),
        ("omp", "omp", "Oh My Pi", &["acp"][..]),
        ("auggie", "auggie", "Auggie", &["--acp"][..]),
        ("cline", "cline", "Cline", &["--acp"][..]),
        ("kilocode", "kilo", "Kilo", &["acp"][..]),
        (
            "droid",
            "droid",
            "Factory Droid",
            &["exec", "--output-format", "acp-daemon"][..],
        ),
        ("devin", "devin", "Devin", &["acp"][..]),
        ("command-code", "commandcode", "Command Code", &["acp"][..]),
        ("jcode", "jcode", "jcode", &["acp"][..]),
        (
            "prime-agent",
            "prime",
            "Prime Agent",
            &["--mode", "acp"][..],
        ),
        ("traecli", "trae", "TraeCode CLI", &["acp", "serve"][..]),
        ("agy", "antigravity", "Google Antigravity", &["acp"][..]),
        ("autohand-acp", "autohand", "Autohand Code", &[][..]),
        ("amp-acp", "amp", "Amp", &[][..]),
        ("reasonix", "reasonix", "Reasonix", &["acp"][..]),
        ("dimcode", "dimcode", "DimCode", &["acp"][..]),
        (
            "dsh",
            "deepseek",
            "DeepSeek Harness",
            &["--profile", "acp"][..],
        ),
    ] {
        let cfg = AcpVendorConfig::generic(tool);
        let expected_args: Vec<String> = acp_args.iter().map(|a| (*a).to_string()).collect();
        assert_eq!(cfg.display_name, display_name, "{tool}");
        assert_eq!(cfg.trace_source, format!("{id}_acp"), "{tool}");
        assert_eq!(cfg.resume_namespace, format!("acp-resume-{id}"), "{tool}");
        assert_eq!(cfg.presentation_adapter.runtime(), id, "{tool}");
        assert_eq!(
            cfg.preset_acp_args.as_deref(),
            Some(expected_args.as_slice()),
            "{tool}"
        );
        assert_eq!(
            generic_acp_spawn_args(&[], cfg.preset_acp_args.as_deref(), &grant),
            expected_args,
            "{tool}"
        );
        assert_eq!(
            cfg.quota_usage.is_some(),
            matches!(id, "antigravity" | "deepseek"),
            "{tool}"
        );
        assert_eq!(cfg.supports_background_tasks, id == "antigravity", "{tool}");
        assert_eq!(agent_type_for_preset_or_runtime(None, tool), id, "{tool}");
    }

    let grok = AcpVendorConfig::grok();
    assert_eq!(
        (
            grok.permission_fallback_option_id,
            grok.trace_source.as_str(),
            grok.trusted_rules
        ),
        (
            Some("allow-always"),
            "grok_acp",
            Some(AcpTrustedRules::MetaRules)
        )
    );
    assert!(
        grok.authenticate.is_some() && grok.goal_turn_input.is_some() && grok.quota_usage.is_some()
    );

    for (runtime, normalized, source) in [
        ("codex-app", "codex", "codex_app"),
        ("claude_code", "claude", "claude_stream"),
        ("grok-acp", "grok", "grok_acp"),
        ("kimi-acp", "kimi", "kimi_acp"),
        ("cursor", "cursor", "cursor"),
        ("aider", "aider", "aider"),
        ("windsurf", "windsurf", "windsurf"),
        ("acp", "acp", "acp_adapter"),
        ("custom-pty", "custom-pty", "custom-pty"),
    ] {
        let adapter = agent_presentation_adapter_for_runtime(runtime);
        assert_eq!((adapter.runtime(), adapter.source()), (normalized, source));
        let p = adapter.present(&AgentPresentationFacts::default(), &[]);
        assert!(p.model.is_none() && p.models.is_none() && p.effort.is_none() && p.usage.is_none());
    }
}

#[test]
fn presentation_meters_grok_kimi_cursor_effort_and_quota_merge() {
    // Claude effort chip + /effort command + quota/context meters.
    let claude_pres = agent_presentation_adapter_for_runtime("claude").present(
        &AgentPresentationFacts {
            model: Some("claude-opus-5".into()),
            models: crate::claude_parameters::initialize_facts(
                &serde_json::json!({"models":[{"value":"default","resolvedModel":"claude-opus-5","supportedEffortLevels":["high"]}]}),
                None,
            )
            .models
            .unwrap(),
            models_reported: true,
            effort: Some("auto".into()),
            usage: Some(protocol::LlmUsage {
                context_used_tokens: Some(40_000),
                context_window_tokens: Some(200_000),
                quota_usages: Some(vec![
                    protocol::LlmQuotaUsage { label: Some("5h".into()), percent: Some(2.0), reset_at: Some("2099-01-01T00:00:00+00:00".into()), ..Default::default() },
                    protocol::LlmQuotaUsage { label: Some("1w".into()), percent: Some(56.0), reset_at: Some("2020-01-01T00:00:00+00:00".into()), ..Default::default() },
                    protocol::LlmQuotaUsage { label: Some("1mo".into()), ..Default::default() },
                ]),
                ..Default::default()
            }),
            ..Default::default()
        },
        &[],
    );
    let chips = claude_pres.status_chips.unwrap();
    assert!(runtime_chip_matches(&chips, "effort", "auto"));
    assert!(
        claude_pres
            .commands
            .unwrap()
            .iter()
            .any(|c| c.token == "/effort")
    );
    let q5 = chips.iter().find(|c| c.id == "quota:5h").unwrap();
    assert_eq!(
        (
            q5.label.as_str(),
            q5.percent,
            q5.value.as_deref(),
            q5.reset_at.as_deref()
        ),
        ("5h", Some(2.0), None, Some("2099-01-01T00:00:00+00:00"))
    );
    assert_eq!(
        chips.iter().find(|c| c.id == "ctx").unwrap().percent,
        Some(20.0)
    );
    assert!(
        chips
            .iter()
            .all(|c| c.id != "quota:1w" && c.id != "quota:1mo")
    );

    // Grok adapter normalization.
    let (_, grok) = observe_acp_presentation(
        "grok",
        &[
            serde_json::json!({"_meta":{"modelState":{"currentModelId":"grok-4.5","availableModels":[{"modelId":"grok-4.5","name":"Grok 4.5","_meta":{"reasoningEffort":"high","reasoningEfforts":[{"id":"high","default":true},{"id":"medium"},{"id":"low"}]}}]}}}),
            serde_json::json!({"method":"_x.ai/models/update","params":{"models":[{"modelId":"grok-4.5","name":"Grok 4.5","_meta":{"reasoningEffort":"high","reasoningEfforts":["high","medium","low"]}}]}}),
            serde_json::json!({"method":"_x.ai/session_notification","params":{"notification":{"type":"available_commands_update","available_commands":[{"name":"goal","description":"Manage a goal","input":{"hint":"<objective>"}}]}}}),
            serde_json::json!({"method":"_x.ai/session_notification","params":{"notification":{"type":"model_changed","model_id":"grok-4.5","reasoning_effort":"high"},"usage":{"input_tokens":12,"output_tokens":5,"total_tokens":17}}}),
        ],
        false,
    );
    assert_eq!(
        (grok.model.as_deref(), grok.effort.as_deref()),
        (Some("grok-4.5"), Some("high"))
    );
    assert_eq!(
        grok.models.unwrap()[0]
            .supported_reasoning_efforts
            .as_ref()
            .map(Vec::len),
        Some(3)
    );
    let cmds = grok.commands.unwrap();
    assert!(cmds.iter().any(|c| c.token == "/goal") && cmds.iter().any(|c| c.token == "/model"));
    let g_chips = grok.status_chips.unwrap();
    assert!(
        g_chips
            .iter()
            .any(|c| c.id == "model" && c.source.as_deref() == Some("grok_acp"))
    );
    assert!(runtime_chip_matches(&g_chips, "effort", "high"));
    assert_eq!(grok.usage.and_then(|u| u.total_tokens), Some(17));

    // Kimi config options + config_option_update clearing effort + usage_update.
    let kimi_init = serde_json::json!({
        "sessionId": "kimi-session",
        "configOptions": [
            acp_select_option("model", "Model", None, "kimi-k2.5", &[("kimi-k2.5", "Kimi K2.5"), ("kimi-k2.5-fast", "Kimi K2.5 Fast")]),
            acp_select_option("thinking", "Thinking", None, "high", &[("off", "Off"), ("high", "High")]),
            acp_select_option("mode", "Mode", None, "plan", &[("plan", "Plan")]),
        ]
    });
    let (_, kimi1) = observe_acp_presentation("kimi", std::slice::from_ref(&kimi_init), false);
    assert_eq!(
        (
            kimi1.model.as_deref(),
            kimi1.effort.as_deref(),
            kimi1.models.as_ref().map(Vec::len)
        ),
        (Some("kimi-k2.5"), Some("high"), Some(2))
    );
    assert!(
        kimi1.usage.is_none()
            && runtime_chip_matches(kimi1.status_chips.as_ref().unwrap(), "mode", "Plan")
    );

    let (_, kimi2) = observe_acp_presentation(
        "kimi",
        &[
            kimi_init,
            serde_json::json!({"method":"session/update","params":{"sessionId":"kimi-session","update":{"sessionUpdate":"config_option_update","configOptions":[
                acp_select_option("model", "Model", None, "kimi-plain", &[("kimi-plain", "Kimi Plain")]),
                acp_select_option("mode", "Mode", None, "yolo", &[("yolo", "YOLO")]),
            ]}}}),
            serde_json::json!({"method":"session/update","params":{"sessionId":"kimi-session","update":{"sessionUpdate":"usage_update","used":8192,"size":131072,"cost":{"amount":0.0042,"currency":"USD"}}}}),
        ],
        false,
    );
    assert_eq!(
        (kimi2.model.as_deref(), kimi2.effort.as_deref()),
        (Some("kimi-plain"), None)
    );
    assert!(
        kimi2.models.unwrap()[0]
            .supported_reasoning_efforts
            .is_none()
    );
    let k2_chips = kimi2.status_chips.unwrap();
    assert!(
        !k2_chips.iter().any(|c| c.id == "effort")
            && runtime_chip_matches(&k2_chips, "mode", "YOLO")
    );
    assert_kimi_fixture_usage(kimi2.usage.as_ref().unwrap());

    // Cursor reasoning select vs boolean thinking toggle.
    let (f1, p1) = observe_acp_presentation(
        "cursor",
        &[serde_json::json!({
            "models": {"currentModelId":"gpt-5.6-sol","availableModels":[{"modelId":"gpt-5.6-sol","name":"GPT-5.6 Sol"}]},
            "configOptions": [
                acp_select_option("model", "Model", None, "gpt-5.6-sol", &[("gpt-5.6-sol", "GPT-5.6 Sol")]),
                acp_select_option("reasoning", "Reasoning", Some("thought_level"), "medium", &[("low", "Low"), ("medium", "Medium"), ("high", "High"), ("xhigh", "Extra High")]),
                acp_select_option("fast", "Fast", Some("model_config"), "false", &[("false", "Off"), ("true", "Fast")]),
            ]
        })],
        false,
    );
    assert_eq!(
        (f1.effort_config_id.as_deref(), p1.effort.as_deref()),
        (Some("reasoning"), Some("medium"))
    );
    let e1 = p1.models.unwrap()[0]
        .supported_reasoning_efforts
        .clone()
        .unwrap();
    assert!(
        e1.iter().any(|e| e.reasoning_effort == "high")
            && !e1.iter().any(|e| e.reasoning_effort == "true")
    );

    let (f2, p2) = observe_acp_presentation(
        "cursor",
        &[serde_json::json!({
            "configOptions": [
                acp_select_option("model", "Model", None, "claude-opus-4-8", &[("claude-opus-4-8", "Claude Opus 4.8")]),
                acp_select_option("thinking", "Thinking", Some("thought_level"), "true", &[("false", "Off"), ("true", "On")]),
                acp_select_option("effort", "Effort", Some("thought_level"), "high", &[("low", "Low"), ("high", "High"), ("max", "Max")]),
            ]
        })],
        false,
    );
    assert_eq!(
        (f2.effort_config_id.as_deref(), f2.effort.as_deref()),
        (Some("effort"), Some("high"))
    );
    let e2 = p2.models.unwrap()[0]
        .supported_reasoning_efforts
        .clone()
        .unwrap();
    assert!(
        e2.iter().any(|e| e.reasoning_effort == "max")
            && !e2.iter().any(|e| e.reasoning_effort == "true")
    );

    // Quota merge keeps observation timestamps bound to their windows.
    let old = protocol::LlmUsage {
        total_tokens: Some(17),
        quota_source: Some("provider_api".into()),
        quota_observed_at: Some("2026-10-03T13:24:28Z".into()),
        quota_usages: Some(vec![protocol::LlmQuotaUsage {
            percent: Some(80.0),
            ..Default::default()
        }]),
        ..Default::default()
    };
    let fresh = protocol::LlmUsage {
        quota_source: Some("provider_api".into()),
        quota_observed_at: Some("2026-10-03T20:18:00Z".into()),
        quota_usages: Some(vec![protocol::LlmQuotaUsage {
            percent: Some(100.0),
            ..Default::default()
        }]),
        ..Default::default()
    };
    let merged = crate::merge_llm_usage(Some(old), Some(fresh)).unwrap();
    assert_eq!(
        (
            merged.quota_observed_at.as_deref(),
            merged.total_tokens,
            merged.quota_usages.as_ref().unwrap()[0].percent
        ),
        (Some("2026-10-03T20:18:00Z"), Some(17), Some(100.0))
    );
    let token_only = crate::merge_llm_usage(
        Some(merged.clone()),
        Some(protocol::LlmUsage {
            total_tokens: Some(23),
            ..Default::default()
        }),
    )
    .unwrap();
    assert_eq!(token_only.quota_observed_at, merged.quota_observed_at);
    let unstamped = crate::merge_llm_usage(
        Some(merged),
        Some(protocol::LlmUsage {
            quota_usages: Some(vec![protocol::LlmQuotaUsage {
                percent: Some(1.0),
                ..Default::default()
            }]),
            ..Default::default()
        }),
    )
    .unwrap();
    assert!(unstamped.quota_observed_at.is_none() && unstamped.quota_source.is_none());
}

#[test]
fn claude_stream_parsing_deltas_results_and_signed_out_classification() {
    // Boundaries & trace extraction.
    for (line, expected) in [
        (
            r#"{"type":"assistant","message":{"content":[{"type":"text","text":"ok"},{"type":"tool_use","id":"toolu_1"}]}}"#,
            vec![HeadlessRuntimeBoundary::ClaudeToolUse],
        ),
        (
            r#"{"type":"assistant","message":{"content":[{"type":"tool_call","id":"toolu_ask","name":"AskUserQuestion","input":{"questions":[]}}]}}"#,
            vec![HeadlessRuntimeBoundary::ClaudeToolUse],
        ),
        (
            r#"{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"toolu_1"}]}}"#,
            vec![HeadlessRuntimeBoundary::ClaudeToolResult],
        ),
        (
            r#"{"type":"result","subtype":"success"}"#,
            vec![HeadlessRuntimeBoundary::ClaudeResult],
        ),
        ("not json", vec![]),
    ] {
        assert_eq!(claude_stream_boundaries_from_line(line), expected);
    }

    let assistant = serde_json::json!({"type":"assistant","message":{"id":"msg_1","content":[
        {"type":"text","text":"hello "},{"type":"text","text":"world"},
        {"type":"tool_use","id":"toolu_1","name":"Bash","input":{"command":"pwd"}},
        {"type":"tool_call","id":"toolu_ask","name":"AskUserQuestion","input":{"questions":[]}},
    ]}});
    let user = serde_json::json!({"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"toolu_1","content":"/tmp"}]}});
    assert_eq!(claude_assistant_text(&assistant), "hello world");
    assert_eq!(claude_message_id(&assistant).as_deref(), Some("msg_1"));
    let uses = claude_tool_use_blocks(&assistant);
    assert_eq!(
        (uses.len(), claude_tool_item_key(&uses[1]).as_str()),
        (2, "toolu_ask")
    );
    assert_eq!(
        (
            claude_tool_result_blocks(&user).len(),
            claude_tool_item_key(&user["message"]["content"][0]).as_str()
        ),
        (1, "toolu_1")
    );

    let details = claude_init_details(&serde_json::json!({
        "type":"system","subtype":"init","model":"claude-opus-4-8","cwd":"/tmp/project","session_id":"sess_1",
        "permissionMode":"default","tools":["Bash","Read","Edit"],"mcp_servers":[{"name":"chrome"}],
        "slash_commands":["a"],"skills":["x"],"memory_paths":["/m"],
    }));
    assert_eq!(
        (
            details["model"].as_str(),
            details["toolCount"].as_u64(),
            details["mcpServerCount"].as_u64()
        ),
        (Some("claude-opus-4-8"), Some(3), Some(1))
    );
    for noisy in ["slash_commands", "skills", "memory_paths", "tools"] {
        assert!(details.get(noisy).is_none());
    }

    let mut state = crate::runtime_claude_stream_io::ClaudeStreamTraceState::default();
    assert_eq!(
        claude_assistant_delta_for_message(&mut state, Some("msg_1"), "hello"),
        "hello"
    );
    assert_eq!(
        claude_assistant_delta_for_message(&mut state, Some("msg_1"), "hello world"),
        " world"
    );
    assert_eq!(
        claude_assistant_delta_for_message(&mut state, Some("msg_2"), "next"),
        "\n\nnext"
    );
    assert_eq!(state.visible_assistant_text, "hello world\n\nnext");

    // Result answer extraction.
    use crate::runtime_claude_stream_io::claude_result_answer;
    let narration = "Checking the results, then merging:";
    assert_eq!(
        claude_result_answer(
            &serde_json::json!({"type":"result","is_error":true,"subtype":"error_during_execution","errors":["API Error: 529 overloaded"],"result":""}),
            narration
        ),
        (
            "error_during_execution: API Error: 529 overloaded".into(),
            true
        )
    );
    assert_eq!(
        claude_result_answer(
            &serde_json::json!({"type":"result","is_error":true}),
            narration
        ),
        ("Claude reported an error without details".into(), true)
    );
    assert_eq!(
        claude_result_answer(&serde_json::json!({"type":"result","result":""}), narration),
        (narration.into(), false)
    );
    let (ptl, failed) = claude_result_answer(
        &serde_json::json!({"type":"result","is_error":false,"terminal_reason":"prompt_too_long"}),
        narration,
    );
    assert!(
        failed && ptl.starts_with("Claude ended the turn with terminal_reason=prompt_too_long")
    );
    let (expired, failed) = claude_result_answer(
        &serde_json::json!({"type":"result","is_error":true,"subtype":"success","result":"Failed to authenticate: OAuth session expired and could not be refreshed"}),
        "",
    );
    assert!(
        failed
            && expired
                == "Failed to authenticate: OAuth session expired and could not be refreshed"
    );

    // Signed-out vs network vs unsupported-client classification.
    let unreachable = crate::acp_unreachable_service(
        "Antigravity",
        Some("https://oauth2.googleapis.com/"),
        "Authentication required | code=-32000",
    );
    assert!(
        unreachable.starts_with("Antigravity could not reach its service (oauth2.googleapis.com)")
            && crate::harness_network_failure(&unreachable)
    );
    let unsupported = crate::acp_authenticate_refusal(
        "Gemini CLI",
        "gemini cli agent authenticate failed: This client is no longer supported for Gemini Code Assist for individuals.",
    );
    assert!(
        unsupported.starts_with("Gemini CLI cannot be used here: ")
            && unsupported.contains("no longer supported")
    );
    let cursor_refusal = crate::acp_authenticate_refusal(
        "Cursor",
        "cursor agent authenticate failed: Not logged in",
    );

    for (msg, expected_signed_out) in [
        (expired.as_str(), true),
        (
            "codex app-server exited (exit status: 1) before WebSocket became ready; stderr: Error: Not logged in",
            true,
        ),
        (
            "Failed to authenticate. API Error: 401 {\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"OAuth token has expired.\"}}",
            true,
        ),
        ("Failed to authenticate. API Error: 401 Unauthorized", true),
        (
            "Failed to authenticate. API Error: 401 Unauthorized (after ECONNRESET retry)",
            true,
        ),
        ("Antigravity authentication required: Not logged in", true),
        (cursor_refusal.as_str(), true),
        ("error_during_execution: API Error: 529 overloaded", false),
        (
            "codex app-server exited (exit status: 1) before WebSocket became ready",
            false,
        ),
        (
            "Failed to authenticate. API Error: 403 Attention Required! | Cloudflare",
            false,
        ),
        (unreachable.as_str(), false),
        (
            "antigravity agent session/new failed: authentication required: Post \"https://oauth2.googleapis.com/token\": dial tcp 142.250.72.10:443: i/o timeout",
            false,
        ),
        (
            "OAuth session expired and could not be refreshed: TypeError: fetch failed (ETIMEDOUT)",
            false,
        ),
        (unsupported.as_str(), false),
        (
            "Gemini CLI authentication required: This client is no longer supported",
            false,
        ),
    ] {
        assert_eq!(
            crate::harness_signed_out_error(msg),
            expected_signed_out,
            "{msg}"
        );
    }

    let failure = crate::signed_out_start_failure("wrapper_startup_failed", &expired).unwrap();
    assert_eq!(
        (failure.code.as_str(), failure.stage.as_str()),
        ("harness_signed_out", "wrapper_startup_failed")
    );
    assert!(uuid::Uuid::parse_str(failure.diagnostic_id.strip_prefix("diag_").unwrap()).is_ok());
    assert!(
        crate::signed_out_start_failure(
            "wrapper_startup_failed",
            "error_during_execution: API Error: 529 overloaded"
        )
        .is_none()
    );
}
