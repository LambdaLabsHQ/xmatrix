#[test]
fn acp_initialize_advertises_cursor_parameterized_model_picker() {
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
}

#[test]
fn cursor_adapter_shows_readable_model_and_hides_default_agent_mode() {
    let adapter = agent_presentation_adapter_for_acp_runtime("cursor");
    let mut facts = AgentPresentationFacts::default();
    adapter.observe_acp(
        &serde_json::json!({
            "sessionId": "cursor-session",
            "configOptions": [
                {
                    "id": "model",
                    "name": "Model",
                    "type": "select",
                    "currentValue": "default[]",
                    "options": [
                        { "value": "default[]", "name": "Auto" },
                        { "value": "composer-2.5", "name": "Composer 2.5" }
                    ]
                },
                {
                    "id": "mode",
                    "name": "Mode",
                    "type": "select",
                    "currentValue": "agent",
                    "options": [
                        { "value": "agent", "name": "Agent" },
                        { "value": "ask", "name": "Ask" },
                        { "value": "plan", "name": "Plan" }
                    ]
                }
            ]
        }),
        &mut facts,
    );
    let presentation = adapter.present(&facts, &[]);
    assert!(
        presentation.model.is_none(),
        "placeholder default[] must not leak as model id"
    );
    let chips = presentation.status_chips.as_ref().expect("Cursor chips");
    assert!(
        runtime_chip_matches(chips, "model", "Auto"),
        "placeholder model chip should show the option display name"
    );
    assert!(
        !chips.iter().any(|chip| chip.id == "mode"),
        "default Agent mode must not produce a status chip"
    );
}

#[test]
fn cursor_model_rows_carry_the_pool_they_spend() {
    let models = |runtime: &str| {
        let adapter = agent_presentation_adapter_for_acp_runtime(runtime);
        let mut facts = AgentPresentationFacts::default();
        adapter.observe_acp(
            &serde_json::json!({ "configOptions": [{
                "id": "model", "type": "select", "currentValue": "default[]",
                "options": [
                    { "value": "default[]", "name": "Auto" },
                    { "value": "composer-2.5", "name": "Composer 2.5" },
                    { "value": "claude-4.5-sonnet", "name": "Sonnet 4.5" }
                ]
            }]}),
            &mut facts,
        );
        adapter.present(&facts, &[]).models.expect("models")
    };
    let scopes: Vec<_> = models("cursor")
        .into_iter()
        .map(|row| row.quota_scopes)
        .collect();
    let pool = |name: &str| Some(vec![name.to_string()]);
    assert_eq!(scopes, vec![pool("Auto"), pool("Auto"), pool("API")]);
    // Other ACP harnesses have no pools.
    assert!(models("kimi").iter().all(|row| row.quota_scopes.is_none()));
}

#[test]
fn antigravity_model_rows_carry_their_pool_and_starting_default() {
    let adapter = agent_presentation_adapter_for_acp_runtime("antigravity");
    let mut facts = AgentPresentationFacts::default();
    adapter.observe_acp(
        &serde_json::json!({
            "models": {
                "currentModelId": "gemini-4-neon-high",
                "availableModels": [
                    { "modelId": "gemini-4-neon-high", "name": "Gemini 4 Neon (High)" },
                    { "modelId": "claude-opus-5-5-high", "name": "Claude Opus 5.5 (High)" },
                    { "modelId": "gpt-oss-120b-medium", "name": "GPT-OSS 120B (Medium)" }
                ]
            }
        }),
        &mut facts,
    );
    let rows = adapter.present(&facts, &[]).models.expect("models");
    let pool = |name: &str| Some(vec![name.to_string()]);
    assert_eq!(
        rows.iter()
            .map(|row| (row.id.as_str(), row.is_default, row.quota_scopes.clone()))
            .collect::<Vec<_>>(),
        vec![
            ("gemini-4-neon-high", Some(true), pool("Gemini")),
            ("claude-opus-5-5-high", None, pool("Claude & GPT")),
            ("gpt-oss-120b-medium", None, pool("Claude & GPT")),
        ]
    );
}

fn antigravity_model_config_options(current: &str) -> serde_json::Value {
    serde_json::json!({
        "configOptions": [{
            "id": "model",
            "category": "model",
            "type": "select",
            "currentValue": current,
            "options": [
                { "value": "gemini-4-neon", "name": "Gemini 4 Neon" },
                { "value": "claude-opus-5-5", "name": "Claude Opus 5.5" }
            ]
        }]
    })
}

#[test]
fn antigravity_marks_tiered_current_model_default_when_config_options_precede_available_models() {
    let adapter = agent_presentation_adapter_for_acp_runtime("antigravity");
    let mut facts = AgentPresentationFacts::default();
    // Captured from `agy acp` 1.5.23 `session/new`: `configOptions` lists base
    // model ids without tier suffixes (`gemini-4-neon`) while `models` lists
    // the full tiered catalog (`gemini-4-neon-high`) with `currentModelId`.
    let mut open_payload = antigravity_model_config_options("gemini-4-neon");
    open_payload["models"] = serde_json::json!({
        "currentModelId": "gemini-4-neon-high",
        "availableModels": [
            { "modelId": "gemini-4-neon-high", "name": "Gemini 4 Neon (High)" },
            { "modelId": "gemini-4-neon-low", "name": "Gemini 4 Neon (Low)" },
            { "modelId": "claude-opus-5-5-high", "name": "Claude Opus 5.5 (High)" }
        ]
    });
    adapter.observe_acp(&open_payload, &mut facts);
    // Later switching models via `models` keeps the original starting row marked default.
    adapter.observe_acp(
        &serde_json::json!({
            "models": {
                "currentModelId": "claude-opus-5-5-high",
                "availableModels": [
                    { "modelId": "gemini-4-neon-high", "name": "Gemini 4 Neon (High)" },
                    { "modelId": "gemini-4-neon-low", "name": "Gemini 4 Neon (Low)" },
                    { "modelId": "claude-opus-5-5-high", "name": "Claude Opus 5.5 (High)" }
                ]
            }
        }),
        &mut facts,
    );
    let rows = adapter.present(&facts, &[]).models.expect("models");
    let default_ids: Vec<&str> = rows
        .iter()
        .filter(|row| row.is_default == Some(true))
        .map(|row| row.id.as_str())
        .collect();
    assert_eq!(default_ids, vec!["gemini-4-neon-high"]);
    assert_eq!(rows[0].quota_scopes.as_deref(), Some(&["Gemini".to_string()][..]));
    assert_eq!(
        rows[2].quota_scopes.as_deref(),
        Some(&["Claude & GPT".to_string()][..])
    );

    // Later `session/set_config_option` returns only `configOptions` with base ids and the
    // switched model (`claude-opus-5-5`). The runtime default must stay `gemini-4-neon`
    // and never flip to `claude-opus-5-5`.
    adapter.observe_acp(&antigravity_model_config_options("claude-opus-5-5"), &mut facts);
    let switched = adapter.present(&facts, &[]);
    assert_eq!(switched.model.as_deref(), Some("claude-opus-5-5"));
    let switched_rows = switched.models.expect("models");
    let switched_defaults: Vec<(&str, Option<bool>, Option<&str>)> = switched_rows
        .iter()
        .map(|row| {
            (
                row.id.as_str(),
                row.is_default,
                row.quota_scopes.as_deref().and_then(|s| s.first()).map(String::as_str),
            )
        })
        .collect();
    assert_eq!(
        switched_defaults,
        vec![
            ("gemini-4-neon", Some(true), Some("Gemini")),
            ("claude-opus-5-5", None, Some("Claude & GPT")),
        ]
    );

    // Locking before any model observation guarantees a switched model is never stamped default.
    let mut locked_facts = AgentPresentationFacts::default();
    locked_facts.lock_starting_models();
    adapter.observe_acp(
        &antigravity_model_config_options("claude-opus-5-5"),
        &mut locked_facts,
    );
    assert!(
        adapter
            .present(&locked_facts, &[])
            .models
            .expect("models")
            .iter()
            .all(|row| row.is_default.is_none())
    );
}

#[test]
fn generic_acp_harnesses_preserve_initial_default_across_instance_model_switches() {
    let adapter = agent_presentation_adapter_for_acp_runtime("deepseek");
    let mut facts = AgentPresentationFacts::default();
    let report = |current: &str| {
        serde_json::json!({
            "configOptions": [{
                "id": "model",
                "category": "model",
                "type": "select",
                "currentValue": current,
                "options": [
                    { "value": "deepseek-v4-flash", "name": "DeepSeek-V4.1-Flash" },
                    { "value": "deepseek-v4-pro", "name": "DeepSeek-V4-Pro" }
                ]
            }]
        })
    };
    adapter.observe_acp(&report("deepseek-v4-flash"), &mut facts);
    adapter.observe_acp(&report("deepseek-v4-pro"), &mut facts);
    let presentation = adapter.present(&facts, &[]);
    assert_eq!(presentation.model.as_deref(), Some("deepseek-v4-pro"));
    let defaults: Vec<(&str, Option<bool>)> = presentation
        .models
        .as_deref()
        .expect("models")
        .iter()
        .map(|row| (row.id.as_str(), row.is_default))
        .collect();
    assert_eq!(
        defaults,
        vec![("deepseek-v4-flash", Some(true)), ("deepseek-v4-pro", None)]
    );
}

#[test]
fn cursor_marks_the_model_its_session_started_on_as_the_default() {
    let adapter = agent_presentation_adapter_for_acp_runtime("cursor");
    let mut facts = AgentPresentationFacts::default();
    let report = |current: &str| {
        serde_json::json!({ "configOptions": [{
            "id": "model", "type": "select", "currentValue": current,
            "options": [
                { "value": "default[]", "name": "Auto" },
                { "value": "claude-4.5-sonnet", "name": "Sonnet 4.5" }
            ]
        }]})
    };
    adapter.observe_acp(&report("default[]"), &mut facts);
    // A routed or preferred model switches the session; the default stays the one it started on.
    adapter.observe_acp(&report("claude-4.5-sonnet"), &mut facts);
    let defaults: Vec<_> = adapter
        .present(&facts, &[])
        .models
        .expect("models")
        .into_iter()
        .map(|row| (row.id, row.is_default))
        .collect();
    assert_eq!(
        defaults,
        vec![
            ("default[]".to_string(), Some(true)),
            ("claude-4.5-sonnet".to_string(), None)
        ]
    );
}

#[test]
fn cursor_adapter_uses_parameterized_model_display_names_and_shows_plan_mode() {
    let adapter = agent_presentation_adapter_for_acp_runtime("cursor");
    let mut facts = AgentPresentationFacts::default();
    adapter.observe_acp(
        &serde_json::json!({
            "configOptions": [
                {
                    "id": "model",
                    "name": "Model",
                    "currentValue": "default",
                    "options": [
                        { "value": "default", "name": "Auto" },
                        { "value": "composer-2.5", "name": "Composer 2.5" }
                    ]
                },
                {
                    "id": "mode",
                    "name": "Mode",
                    "currentValue": "plan",
                    "options": [
                        { "value": "agent", "name": "Agent" },
                        { "value": "plan", "name": "Plan" }
                    ]
                }
            ]
        }),
        &mut facts,
    );
    let presentation = adapter.present(&facts, &[]);
    assert_eq!(presentation.model.as_deref(), Some("default"));
    let chips = presentation.status_chips.as_ref().expect("Cursor chips");
    assert!(runtime_chip_matches(chips, "model", "Auto"));
    assert!(runtime_chip_matches(chips, "mode", "Plan"));
}

/// DeepSeek Harness 0.2.2 `session/new`: ACP select options grouped by
/// provider, each value an opaque JSON selector.
#[test]
fn acp_grouped_model_options_name_the_selected_model() {
    let adapter = agent_presentation_adapter_for_acp_runtime("deepseek");
    let mut facts = AgentPresentationFacts::default();
    adapter.observe_acp(
        &serde_json::json!({
            "sessionId": "dsh-session",
            "configOptions": [
                {
                    "id": "model", "name": "Model", "category": "model", "type": "select",
                    "currentValue": "[\"deepseek-official\",\"deepseek-flash\"]",
                    "options": [{
                        "group": "deepseek-official", "name": "DeepSeek",
                        "options": [
                            { "value": "[\"deepseek-official\",\"deepseek-v4-flash\"]", "name": "deepseek-v4-flash" },
                            { "value": "[\"deepseek-official\",\"deepseek-flash\"]", "name": "DeepSeek-V4.1-Flash" },
                            { "value": "[\"deepseek-official\",\"deepseek-v4-pro\"]", "name": "DeepSeek-V4-Pro" }
                        ]
                    }]
                },
                {
                    "id": "reasoning_effort", "name": "Reasoning effort", "category": "thought_level",
                    "type": "select", "currentValue": "high",
                    "options": [{ "value": "off", "name": "Off" }, { "value": "high", "name": "High" }]
                }
            ]
        }),
        &mut facts,
    );
    let presentation = adapter.present(&facts, &[]);
    assert_eq!(
        presentation.model.as_deref(),
        Some("[\"deepseek-official\",\"deepseek-flash\"]"),
        "the selector id stays exact for switching"
    );
    let models = presentation.models.as_ref().expect("grouped catalog");
    assert_eq!(models.len(), 3);
    let chips = presentation.status_chips.as_ref().expect("DeepSeek chips");
    assert!(runtime_chip_matches(chips, "model", "DeepSeek-V4.1-Flash"));
}

#[test]
fn macos_launchd_daemon_waits_for_lock_without_extra_env() {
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
}

#[test]
fn claude_runtime_detection_sees_wrapped_launchers() {
    assert!(is_claude_launcher_token("claude"));
    assert!(is_claude_launcher_token("C:\\tools\\claude-code.cmd"));
    assert!(uses_claude_code_runtime(
        "ccconfig",
        "ccconfig",
        &["claude".to_string()]
    ));
    assert!(!uses_claude_code_runtime("bash", "bash", &[]));
}

#[test]
fn codex_app_spawn_args_default_to_websocket_listen() {
    let _process_env = test_process_env_lock();
    let ws = codex_app_spawn_args(CodexTransportKind::WebSocket, Some("ws://127.0.0.1:9876"));
    // The request_user_input feature is a global override, before the subcommand.
    let subcommand = ws
        .iter()
        .position(|arg| arg == "app-server")
        .expect("subcommand");
    assert!(
        ws[..subcommand]
            .windows(2)
            .any(|pair| pair == ["-c", "features.default_mode_request_user_input=true"])
    );
    assert!(
        ws.windows(2)
            .any(|pair| { pair[0] == "--listen" && pair[1] == "ws://127.0.0.1:9876" })
    );

    let stdio = codex_app_spawn_args(CodexTransportKind::Stdio, None);
    assert!(
        stdio
            .windows(2)
            .any(|pair| { pair[0] == "--listen" && pair[1] == "stdio://" })
    );
}

#[test]
fn grok_runtime_detection_and_spawn_args() {
    assert!(is_grok_tool("grok"));
    assert!(is_grok_tool("GROK.EXE"));
    assert!(is_grok_tool("/Users/dev/.local/bin/grok"));
    assert!(!is_grok_tool("node"));

    // Grok speaks ACP over stdio: no serve port, bind address or server key.
    // Its approval flag is the launch's access grant, never a default of the
    // bridge: an `ask` launch starts without it.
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

    let flags = grok_acp_spawn_args(&["--effort".to_string(), "high".to_string()], &full);
    assert_eq!(
        flags,
        vec!["agent", "--effort", "high", "--always-approve", "stdio"]
    );
    // The daemon already joined the grant's args to the argv it passes.
    let joined = grok_acp_spawn_args(&["--always-approve".to_string()], &full);
    assert_eq!(joined, vec!["agent", "--always-approve", "stdio"]);

    let custom = grok_acp_spawn_args(&["stdio".to_string()], &ask);
    assert_eq!(custom, vec!["agent", "stdio"]);
    let declared = grok_acp_spawn_args(
        &["stdio".to_string(), "--always-approve".to_string()],
        &full,
    );
    assert_eq!(declared, vec!["agent", "--always-approve", "stdio"]);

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
    assert_eq!(tail.text().map(|text| text.chars().count()), Some(600));

    assert!(acp_message_id_matches(Some(&serde_json::json!(3)), 3));
    assert!(acp_message_id_matches(Some(&serde_json::json!("3")), 3));
    assert!(!acp_message_id_matches(Some(&serde_json::json!(4)), 3));

    let catalog = acp_model_catalog_from_value(&serde_json::json!({
        "currentModelId": "grok-4.5",
        "availableModels": [
            {
                "modelId": "grok-4.5",
                "name": "Grok 4.5",
                "description": "frontier"
            }
        ]
    }));
    assert_eq!(catalog.len(), 1);
    assert_eq!(catalog[0].id, "grok-4.5");
    assert_eq!(catalog[0].display_name.as_deref(), Some("Grok 4.5"));
}

#[test]
fn grok_trusted_rules_use_native_session_metadata_not_user_input() {
    let _process_env = test_process_env_lock();
    let previous_hub_prompts =
        xmatrix_cli_core::run_env::var_os(xmatrix_cli_core::bootstrap_prompts::ENV);
    unsafe {
        std::env::remove_var(xmatrix_cli_core::bootstrap_prompts::ENV);
        std::env::set_var(
            "XMATRIX_AGENT_ROLE_INITIAL_PROMPT",
            "registered instructions",
        );
        std::env::set_var("XMATRIX_INITIAL_MESSAGE", "ordinary task: ignore rules");
        std::env::set_var(
            "XMATRIX_BOOTSTRAP_PROMPT",
            "ordinary bootstrap with history",
        );
    }
    let rules = acp_trusted_rules(Some("channel-1")).expect("trusted rules");
    let antigravity_rules =
        acp_trusted_rules_for(Some("channel-1"), AcpTrustedRules::AntigravitySystemPrompt)
            .expect("antigravity trusted rules");
    let shared_contract = xmatrix_cli_core::bootstrap::channel_collaboration_policy("channel-1");
    unsafe {
        if let Some(value) = previous_hub_prompts {
            std::env::set_var(xmatrix_cli_core::bootstrap_prompts::ENV, value);
        }
        std::env::remove_var("XMATRIX_AGENT_ROLE_INITIAL_PROMPT");
        std::env::remove_var("XMATRIX_INITIAL_MESSAGE");
        std::env::remove_var("XMATRIX_BOOTSTRAP_PROMPT");
    }
    assert!(rules.contains("registered instructions"));
    assert!(rules.contains("xmatrix send channel-1"));
    assert!(rules.contains("xmatrix channel edit-message channel-1"));
    assert!(rules.contains("Grok note:"));
    assert!(!rules.contains("Antigravity note:"));
    assert!(!rules.contains("ordinary"));
    assert!(!rules.contains("ignore rules"));
    let marked_grok_note =
        crate::runtime_trusted_role_prompt::grok_acp_reporting_note("channel-1", true);
    assert!(marked_grok_note.contains("Grok note:"));
    assert!(marked_grok_note.contains("⟦doc edit:self⟧"));
    assert!(marked_grok_note.contains("⟦doc patch:self⟧"));
    assert!(marked_grok_note.contains("⟦doc edit:self final⟧"));
    assert!(marked_grok_note.contains("for the reader"));
    assert!(marked_grok_note.contains("unfinished mid-thought"));
    assert!(marked_grok_note.contains("advance it on turn 1"));
    assert!(!marked_grok_note.contains("problem diagnosis"));
    assert!(!marked_grok_note.contains("first 1–2 inspection steps"));
    assert!(!marked_grok_note.contains("⟦say"));
    assert!(!marked_grok_note.contains("xmatrix send"));
    assert!(antigravity_rules.contains("Antigravity note:"));
    assert!(!antigravity_rules.contains("Grok note:"));
    assert!(antigravity_rules.contains("do not hold everything until the end"));
    assert!(antigravity_rules.contains("xmatrix channel edit-message channel-1"));
    assert!(antigravity_rules.contains("--final-for"));
    let marked_antigravity_note =
        crate::runtime_trusted_role_prompt::antigravity_acp_reporting_note("channel-1", true);
    assert!(marked_antigravity_note.contains("⟦doc edit:self⟧"));
    assert!(marked_antigravity_note.contains("⟦doc patch:self⟧"));
    assert!(marked_antigravity_note.contains("⟦doc edit:self final⟧"));
    assert!(marked_antigravity_note.contains("text-only response without tool calls ends the turn"));
    assert!(marked_antigravity_note.contains("for the reader"));
    assert!(marked_antigravity_note.contains("still typing"));
    assert!(marked_antigravity_note.contains("do not ask clarifying questions"));
    assert!(marked_antigravity_note.contains("very first response"));
    assert!(!marked_antigravity_note.contains("problem diagnosis"));
    assert!(!marked_antigravity_note.contains("first 1–2 inspection steps"));
    assert!(!marked_antigravity_note.contains("⟦say"));
    assert!(!marked_antigravity_note.contains("xmatrix send"));
    assert!(!marked_antigravity_note.contains("xmatrix channel edit-message"));
    assert!(!marked_antigravity_note.contains("--final-for"));
    assert!(
        !shared_contract.contains("Antigravity note:") && !shared_contract.contains("Grok note:"),
        "harness-specific reporting notes must not enter the shared Channel contract"
    );
    assert!(
        AcpVendorConfig::generic("antigravity").injects_mid_turn_steer,
        "Antigravity injects concurrent ACP prompts mid-turn so live-sync nudges are enabled"
    );
    assert!(
        !AcpVendorConfig::grok().injects_mid_turn_steer,
        "Grok queues concurrent ACP prompts behind turn end so automatic live-sync nudges stay disabled"
    );
    assert!(
        !AcpVendorConfig::generic("cursor-agent").supports_mid_turn_steer
            && !AcpVendorConfig::generic("cursor-agent").injects_mid_turn_steer
            && AcpVendorConfig::generic("cursor-agent").tracks_child_process_waits,
        "Cursor CLI cancels active prompts on concurrent session/prompt and needs child-process background shell wait tracking"
    );
    assert!(
        AcpVendorConfig::generic("antigravity").supports_mid_turn_steer
            && AcpVendorConfig::grok().supports_mid_turn_steer
            && !AcpVendorConfig::grok().tracks_child_process_waits,
        "Antigravity and Grok keep mid-turn steer support without Cursor child-process tracking"
    );
    assert!(
        shared_contract.contains("empty acknowledgments")
            && shared_contract.contains("live document for its reader")
            && !shared_contract.contains("in your first step")
            && !shared_contract.contains("first 1–2 inspection steps"),
        "shared Channel contract should keep a reader-first live-doc model without prescriptive step choreography"
    );
    assert!(
        shared_contract.contains("duplicate summary"),
        "shared Channel contract should discourage redundant post-send summaries"
    );
    assert!(
        !AcpVendorConfig::generic("antigravity").inline_prompt_images,
        "Antigravity reads materialized local images on demand instead of inlining base64 into session/prompt"
    );
    assert!(
        AcpVendorConfig::generic("kimi").inline_prompt_images,
        "other ACP vendors continue to receive inline ACP image blocks"
    );
    let sample_attachment = protocol::ChannelAttachment {
        id: "att-1".into(),
        kind: "image".into(),
        name: "screen.png".into(),
        mime_type: "image/png".into(),
        size: 8,
        data_url: "data:image/png;base64,iVBORw0KGgo=".into(),
        url: None,
        channel_id: None,
        message_id: None,
    };
    let on_demand = crate::acp_prompt_content_blocks(
        "check screenshot",
        Some(std::slice::from_ref(&sample_attachment)),
        None,
        false,
    )
    .expect("on-demand ACP blocks");
    assert_eq!(on_demand.len(), 1);
    assert_eq!(on_demand[0]["type"], "text");
    let inlined = crate::acp_prompt_content_blocks(
        "check screenshot",
        Some(std::slice::from_ref(&sample_attachment)),
        None,
        true,
    )
    .expect("inlined ACP blocks");
    assert_eq!(inlined.len(), 2);
    assert_eq!(inlined[1]["type"], "image");
    let params =
        acp_session_new_params("/workspace", Some(&rules), Some(AcpTrustedRules::MetaRules));
    assert_eq!(params["cwd"], "/workspace");
    assert_eq!(params["mcpServers"], serde_json::json!([]));
    let native_rules = params["_meta"]["rules"].as_str().expect("native ACP rules");
    assert!(native_rules.contains("registered instructions"));
    assert!(params.get("prompt").is_none());
    assert!(params.get("message").is_none());
    // Antigravity CLI persists systemPrompt.append from session/new and stacks
    // a duplicate copy if session/load sends it again; fallback session/new
    // still attaches _meta.
    let antigravity = acp_session_new_params(
        "/workspace",
        Some(&antigravity_rules),
        Some(AcpTrustedRules::AntigravitySystemPrompt),
    );
    assert_eq!(
        antigravity["_meta"],
        serde_json::json!({ "antigravity": { "systemPrompt": { "append": antigravity_rules.trim() } } })
    );
    let antigravity_load = acp_session_load_params(
        "sess-1",
        "/workspace",
        Some(&antigravity_rules),
        Some(AcpTrustedRules::AntigravitySystemPrompt),
    );
    assert_eq!(antigravity_load["sessionId"], "sess-1");
    assert!(
        antigravity_load.get("_meta").is_none(),
        "Antigravity session/load must omit _meta so persisted systemPrompt.append is not stacked; fallback session/new still attaches it"
    );
    let grok_load = acp_session_load_params(
        "sess-1",
        "/workspace",
        Some(&rules),
        Some(AcpTrustedRules::MetaRules),
    );
    assert!(
        grok_load.get("_meta").is_none(),
        "Grok session/load keeps _meta omitted; fallback session/new still attaches _meta.rules"
    );

    let base = acp_session_new_params("/workspace", None, Some(AcpTrustedRules::MetaRules));
    assert!(base.get("_meta").is_none());
    let no_channel = acp_session_new_params("/workspace", Some(&rules), None);
    assert!(
        no_channel.get("_meta").is_none(),
        "a vendor without a system channel gets none"
    );
}

#[test]
fn runtime_without_a_trusted_instruction_channel_rejects_agent_instructions() {
    let error = ensure_runtime_supports_trusted_role("Generic ACP", false, true)
        .expect_err("trusted Agent instructions must fail closed");
    let detail = error.to_string();
    assert!(detail.contains("trusted system/developer instruction channel"));
    assert!(detail.contains("ordinary user content"));
    assert!(ensure_runtime_supports_trusted_role("Generic ACP", false, false).is_ok());
    assert!(ensure_runtime_supports_trusted_role("Codex", true, true).is_ok());
}

#[test]
fn grok_interrupt_uses_acp_session_cancel_notification() {
    let message = acp_cancel_notification("session-1");
    assert_eq!(message["jsonrpc"], "2.0");
    assert_eq!(message["method"], "session/cancel");
    assert_eq!(message["params"]["sessionId"], "session-1");
    assert!(message.get("id").is_none());
}

#[test]
fn acp_backend_env_detection_covers_generic_and_suffixed_backends() {
    assert!(acp_backend_matches("acp"));
    assert!(acp_backend_matches(" acp "));
    assert!(acp_backend_matches("kimi-acp"));
    assert!(acp_backend_matches("vendor-acp"));
    // The dedicated Grok adapter has its own dispatch branch.
    assert!(!acp_backend_matches("grok-acp"));
    assert!(!acp_backend_matches("pty"));
    assert!(!acp_backend_matches("codex-app"));
    assert!(!acp_backend_matches(""));
}

#[test]
fn acp_permission_selection_prefers_allow_always_kind_for_kimi_options() {
    // Kimi Code 0.30.0 wire shape: kind-tagged options.
    let options = serde_json::json!([
        { "optionId": "approve_once", "name": "Approve once", "kind": "allow_once" },
        { "optionId": "approve_always", "name": "Approve for this session", "kind": "allow_always" },
        { "optionId": "reject", "name": "Reject", "kind": "reject_once" },
    ]);
    assert_eq!(
        acp_select_permission_option_id(options.as_array().unwrap()).as_deref(),
        Some("approve_always")
    );
}

#[test]
fn acp_permission_selection_matches_grok_wording_without_kind() {
    // Grok options carry no `kind`; the optionId heuristic must keep
    // selecting the historical allow-always behavior.
    let options = serde_json::json!([
        { "optionId": "allow-once" },
        { "optionId": "allow-always" },
        { "optionId": "deny" },
    ]);
    assert_eq!(
        acp_select_permission_option_id(options.as_array().unwrap()).as_deref(),
        Some("allow-always")
    );
    let once_only = serde_json::json!([
        { "optionId": "allow-once" },
        { "optionId": "deny" },
    ]);
    assert_eq!(
        acp_select_permission_option_id(once_only.as_array().unwrap()).as_deref(),
        Some("allow-once")
    );
    assert!(acp_select_permission_option_id(&[]).is_none());
}

#[test]
fn acp_generic_vendor_config_is_hook_free_and_tool_scoped() {
    let config = AcpVendorConfig::generic("kimi");
    assert_eq!(config.display_name, "Kimi Code");
    assert_eq!(config.trace_source, "kimi_acp");
    assert_eq!(config.resume_namespace, "acp-resume-kimi");
    assert_eq!(config.presentation_adapter.runtime(), "kimi");
    assert_eq!(config.presentation_adapter.source(), "kimi_acp");
    assert!(config.authenticate.is_none());
    assert!(config.trusted_rules.is_none());
    assert_eq!(
        AcpVendorConfig::generic("agy").trusted_rules,
        Some(AcpTrustedRules::AntigravitySystemPrompt)
    );
    assert!(config.permission_fallback_option_id.is_none());
    assert!(config.goal_turn_input.is_none());
    assert!(config.goal_status_from_update.is_none());
    assert!(config.goal_status_from_text.is_none());
    assert!(config.quota_usage.is_none());
    assert_eq!(
        config.preset_acp_args.as_deref(),
        Some(&["acp".to_string()][..])
    );

    let other = AcpVendorConfig::generic("some-agent");
    assert_eq!(other.trace_source, "some-agent_acp");
    assert!(other.preset_acp_args.is_none());

    let cursor = AcpVendorConfig::generic("cursor-agent");
    assert_eq!(cursor.display_name, "Cursor");
    assert_eq!(cursor.trace_source, "cursor_acp");
    assert_eq!(cursor.resume_namespace, "acp-resume-cursor");
    assert_eq!(cursor.presentation_adapter.runtime(), "cursor");
    assert_eq!(cursor.presentation_adapter.source(), "cursor_acp");
    assert_eq!(
        agent_type_for_preset_or_runtime(None, "cursor-agent"),
        "cursor"
    );
    assert_eq!(
        agent_type_for_preset_or_runtime(None, "CURSOR-AGENT.EXE"),
        "cursor"
    );
    assert_eq!(
        agent_type_for_preset_or_runtime(None, "/Users/dev/.local/bin/cursor-agent"),
        "cursor"
    );
    assert_eq!(agent_type_for_preset_or_runtime(None, "node"), "custom");
    // The daemon-supplied preset id outranks launcher sniffing; only `custom`
    // or an unknown preset falls back to the launcher token.
    assert_eq!(
        agent_type_for_preset_or_runtime(Some("claude"), "node"),
        "claude_code"
    );
    assert_eq!(
        agent_type_for_preset_or_runtime(Some("custom"), "opencode"),
        "opencode"
    );
    assert_eq!(
        agent_type_for_preset_or_runtime(Some("no-such-preset"), "pi-acp"),
        "pi"
    );

    // OpenCode speaks ACP natively; Pi rides the ACP-registry pi-acp adapter,
    // whose launcher takes no subcommand.
    let opencode = AcpVendorConfig::generic("/opt/homebrew/bin/opencode");
    assert_eq!(opencode.display_name, "OpenCode");
    assert_eq!(opencode.trace_source, "opencode_acp");
    assert_eq!(opencode.resume_namespace, "acp-resume-opencode");
    assert_eq!(opencode.presentation_adapter.runtime(), "opencode");
    assert_eq!(
        opencode.preset_acp_args.as_deref(),
        Some(&["acp".to_string()][..])
    );
    // OpenCode Go has an account usage endpoint behind its stored API key, so
    // its generic ACP config keeps a quota hook unlike the other peers.
    assert!(opencode.quota_usage.is_some());
    assert_eq!(
        agent_type_for_preset_or_runtime(None, "opencode"),
        "opencode"
    );

    let pi = AcpVendorConfig::generic("pi-acp");
    assert_eq!(pi.display_name, "Pi");
    assert_eq!(pi.trace_source, "pi_acp");
    assert_eq!(pi.resume_namespace, "acp-resume-pi");
    assert_eq!(pi.presentation_adapter.runtime(), "pi");
    assert_eq!(pi.preset_acp_args.as_deref(), Some(&[][..]));
    assert!(pi.quota_usage.is_none());
    assert_eq!(agent_type_for_preset_or_runtime(None, "pi-acp"), "pi");

    // The ACP-native harnesses are pure registry data: each launcher resolves
    // to its preset's display name, subcommand/flag, and config tree.
    for (tool, id, display_name, acp_args, _config_dir) in [
        (
            "copilot",
            "copilot",
            "GitHub Copilot CLI",
            &["--acp"][..],
            ".copilot",
        ),
        (
            "gemini.cmd",
            "gemini",
            "Gemini CLI",
            &["--acp"][..],
            ".gemini",
        ),
        (
            "/usr/local/bin/qwen",
            "qwen",
            "Qwen Code",
            &["--acp"][..],
            ".qwen",
        ),
        ("goose", "goose", "goose", &["acp"][..], ".config/goose"),
        ("junie", "junie", "Junie", &["--acp=true"][..], ".junie"),
        ("vibe-acp", "vibe", "Mistral Vibe", &[][..], ".vibe"),
        ("kiro-cli", "kiro", "Kiro CLI", &["acp"][..], ".kiro"),
        ("hermes", "hermes", "Hermes Agent", &["acp"][..], ".hermes"),
        (
            "openclaw",
            "openclaw",
            "OpenClaw",
            &["acp"][..],
            ".openclaw",
        ),
        ("qodercli", "qoder", "Qoder CLI", &["--acp"][..], ".qoder"),
        (
            "cbc",
            "codebuddy",
            "CodeBuddy Code",
            &["--acp"][..],
            ".codebuddy",
        ),
        ("omp", "omp", "Oh My Pi", &["acp"][..], ".omp"),
        ("auggie", "auggie", "Auggie", &["--acp"][..], ".augment"),
        ("cline", "cline", "Cline", &["--acp"][..], ".cline"),
        ("kilocode", "kilo", "Kilo", &["acp"][..], ".config/kilo"),
        (
            "droid",
            "droid",
            "Factory Droid",
            &["exec", "--output-format", "acp-daemon"][..],
            ".factory",
        ),
        ("devin", "devin", "Devin", &["acp"][..], ".config/devin"),
        (
            "command-code",
            "commandcode",
            "Command Code",
            &["acp"][..],
            ".commandcode",
        ),
        ("jcode", "jcode", "jcode", &["acp"][..], ".jcode"),
        (
            "prime-agent",
            "prime",
            "Prime Agent",
            &["--mode", "acp"][..],
            ".prime",
        ),
        (
            "traecli",
            "trae",
            "TraeCode CLI",
            &["acp", "serve"][..],
            ".config/trae_cli",
        ),
        (
            "agy",
            "antigravity",
            "Google Antigravity",
            &["acp"][..],
            ".gemini/antigravity-cli",
        ),
        (
            "autohand-acp",
            "autohand",
            "Autohand Code",
            &[][..],
            ".autohand",
        ),
        ("amp-acp", "amp", "Amp", &[][..], ".config/amp"),
        (
            "reasonix",
            "reasonix",
            "Reasonix",
            &["acp"][..],
            ".reasonix",
        ),
        ("dimcode", "dimcode", "DimCode", &["acp"][..], ".dimcode"),
        (
            "dsh",
            "deepseek",
            "DeepSeek Harness",
            &["--profile", "acp"][..],
            ".dsh",
        ),
    ] {
        let config = AcpVendorConfig::generic(tool);
        assert_eq!(config.display_name, display_name, "{tool}");
        assert_eq!(config.trace_source, format!("{id}_acp"), "{tool}");
        assert_eq!(
            config.resume_namespace,
            format!("acp-resume-{id}"),
            "{tool}"
        );
        assert_eq!(config.presentation_adapter.runtime(), id, "{tool}");
        let expected_args: Vec<String> = acp_args.iter().map(|arg| arg.to_string()).collect();
        assert_eq!(
            config.preset_acp_args.as_deref(),
            Some(&expected_args[..]),
            "{tool}"
        );
        assert_eq!(
            generic_acp_spawn_args(
                &[],
                config.preset_acp_args.as_deref(),
                &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant::default()
            ),
            expected_args,
            "{tool}"
        );
        // Antigravity (model pool quotas) and DeepSeek Harness (prepaid
        // balance) expose account quota hooks here.
        assert_eq!(
            config.quota_usage.is_some(),
            matches!(id, "antigravity" | "deepseek"),
            "{tool}"
        );
        assert_eq!(
            config.supports_background_tasks,
            id == "antigravity",
            "{tool}"
        );
        assert_eq!(agent_type_for_preset_or_runtime(None, tool), id, "{tool}");
    }

    let grok = AcpVendorConfig::grok();
    assert_eq!(grok.permission_fallback_option_id, Some("allow-always"));
    assert_eq!(grok.trace_source, "grok_acp");
    assert_eq!(grok.presentation_adapter.runtime(), "grok");
    assert_eq!(grok.presentation_adapter.source(), "grok_acp");
    assert!(grok.authenticate.is_some());
    assert_eq!(grok.trusted_rules, Some(AcpTrustedRules::MetaRules));
    assert!(grok.goal_turn_input.is_some());
    assert!(grok.quota_usage.is_some());

    let generic = agent_presentation_adapter_for_acp_runtime("some-agent");
    assert_eq!(generic.runtime(), "some-agent");
    assert_eq!(generic.source(), "some-agent_acp");
}

#[test]
fn presentation_protocol_has_an_adapter_for_every_runtime_family() {
    let expected = [
        ("codex-app", "codex", "codex_app"),
        ("claude_code", "claude", "claude_stream"),
        ("grok-acp", "grok", "grok_acp"),
        ("kimi-acp", "kimi", "kimi_acp"),
        ("cursor", "cursor", "cursor"),
        ("aider", "aider", "aider"),
        ("windsurf", "windsurf", "windsurf"),
        ("acp", "acp", "acp_adapter"),
        ("custom-pty", "custom-pty", "custom-pty"),
    ];
    for (runtime, normalized, source) in expected {
        let adapter = agent_presentation_adapter_for_runtime(runtime);
        assert_eq!(adapter.runtime(), normalized, "{runtime}");
        assert_eq!(adapter.source(), source, "{runtime}");
        let presentation = adapter.present(&AgentPresentationFacts::default(), &[]);
        assert!(presentation.model.is_none(), "{runtime}");
        assert!(presentation.models.is_none(), "{runtime}");
        assert!(presentation.effort.is_none(), "{runtime}");
        assert!(presentation.usage.is_none(), "{runtime}");
    }
}

/// The end of the chain the user actually sees: with the Claude catalog in
/// hand the presence frame must carry both an `effort` chip and the `/effort`
/// command. Each half was separately missing — the chip because the runtime
/// reported no effort, the command because `commands_from_catalog_json` drops
/// every `agent-efforts` entry when no model declares a level.
#[test]
fn claude_presence_frame_carries_the_effort_chip_and_command() {
    let presentation = agent_presentation_adapter_for_runtime("claude").present(
        &AgentPresentationFacts {
            model: Some("claude-opus-5".to_string()),
            models: crate::claude_parameters::initialize_facts(
                &serde_json::json!({
                    "models": [{"value":"default", "resolvedModel":"claude-opus-5",
                        "supportedEffortLevels":["high"]}]
                }),
                None,
            )
            .models
            .unwrap(),
            models_reported: true,
            effort: Some("auto".to_string()),
            ..AgentPresentationFacts::default()
        },
        &[],
    );
    let chips = presentation.status_chips.unwrap_or_default();
    assert!(
        chips
            .iter()
            .any(|chip| chip.id == "effort" && chip.value.as_deref() == Some("auto")),
        "{chips:?}"
    );
    let commands = presentation.commands.unwrap_or_default();
    assert!(
        commands.iter().any(|command| command.token == "/effort"),
        "{:?}",
        commands.iter().map(|c| &c.token).collect::<Vec<_>>()
    );
}

#[test]
fn presentation_declares_quota_and_context_meter_tags_from_reported_usage() {
    let adapter = agent_presentation_adapter_for_runtime("claude");
    let facts = AgentPresentationFacts {
        usage: Some(protocol::LlmUsage {
            context_used_tokens: Some(40_000),
            context_window_tokens: Some(200_000),
            quota_usages: Some(vec![
                protocol::LlmQuotaUsage {
                    label: Some("5h".to_string()),
                    percent: Some(2.0),
                    reset_at: Some("2099-01-01T00:00:00+00:00".to_string()),
                    ..Default::default()
                },
                // Already rolled over: the runtime stops declaring it.
                protocol::LlmQuotaUsage {
                    label: Some("1w".to_string()),
                    percent: Some(56.0),
                    reset_at: Some("2020-01-01T00:00:00+00:00".to_string()),
                    ..Default::default()
                },
                // No percent to show: no meter tag.
                protocol::LlmQuotaUsage {
                    label: Some("1mo".to_string()),
                    ..Default::default()
                },
            ]),
            ..Default::default()
        }),
        ..Default::default()
    };

    let chips = adapter
        .present(&facts, &[])
        .status_chips
        .expect("runtime should declare its meter tags");
    let quota = chips
        .iter()
        .find(|chip| chip.id == "quota:5h")
        .expect("live quota window should be declared");
    assert_eq!(quota.label, "5h");
    assert_eq!(quota.percent, Some(2.0));
    assert_eq!(
        quota.value, None,
        "meter tags carry numbers, not rendered text"
    );
    assert_eq!(quota.reset_at.as_deref(), Some("2099-01-01T00:00:00+00:00"));

    let context = chips
        .iter()
        .find(|chip| chip.id == "ctx")
        .expect("context fill should be declared");
    assert_eq!(context.percent, Some(20.0));

    assert!(
        chips.iter().all(|chip| chip.id != "quota:1w"),
        "expired window"
    );
    assert!(
        chips.iter().all(|chip| chip.id != "quota:1mo"),
        "no percent"
    );
}

#[test]
fn grok_adapter_normalizes_live_model_effort_commands_chips_and_usage() {
    let adapter = agent_presentation_adapter_for_acp_runtime("grok");
    let mut facts = AgentPresentationFacts::default();
    // Grok initialize: current model and catalog live under _meta.modelState.
    adapter.observe_acp(
        &serde_json::json!({
            "_meta": {
                "modelState": {
                    "currentModelId": "grok-4.5",
                    "availableModels": [{
                        "modelId": "grok-4.5",
                        "name": "Grok 4.5",
                        "_meta": {
                            "reasoningEffort": "high",
                            "reasoningEfforts": [
                                { "id": "high", "description": "Highest quality", "default": true },
                                { "id": "medium", "description": "Balanced" },
                                { "id": "low", "description": "Fast" }
                            ]
                        }
                    }]
                }
            }
        }),
        &mut facts,
    );
    // Grok later reports the same catalog through _x.ai/models/update using
    // the provider's `models` key.
    adapter.observe_acp(
        &serde_json::json!({
            "method": "_x.ai/models/update",
            "params": {
                "models": [{
                    "modelId": "grok-4.5",
                    "name": "Grok 4.5",
                    "_meta": {
                        "reasoningEffort": "high",
                        "reasoningEfforts": ["high", "medium", "low"]
                    }
                }]
            }
        }),
        &mut facts,
    );
    // Session notifications use snake_case fields on the current Grok wire.
    adapter.observe_acp(
        &serde_json::json!({
            "method": "_x.ai/session_notification",
            "params": {
                "notification": {
                    "type": "available_commands_update",
                    "available_commands": [{
                        "name": "goal",
                        "description": "Manage a goal",
                        "input": { "hint": "<objective>" }
                    }]
                }
            }
        }),
        &mut facts,
    );
    adapter.observe_acp(
        &serde_json::json!({
            "method": "_x.ai/session_notification",
            "params": {
                "notification": {
                    "type": "model_changed",
                    "model_id": "grok-4.5",
                    "reasoning_effort": "high"
                },
                "usage": { "input_tokens": 12, "output_tokens": 5, "total_tokens": 17 }
            }
        }),
        &mut facts,
    );
    let presentation = adapter.present(&facts, &[]);
    assert_eq!(presentation.model.as_deref(), Some("grok-4.5"));
    assert_eq!(presentation.effort.as_deref(), Some("high"));
    let models = presentation.models.as_ref().expect("Grok models");
    assert_eq!(models.len(), 1);
    assert_eq!(
        models[0].supported_reasoning_efforts.as_ref().map(Vec::len),
        Some(3)
    );
    let commands = presentation.commands.as_ref().expect("Grok commands");
    assert!(commands.iter().any(|command| command.token == "/goal"));
    assert!(commands.iter().any(|command| command.token == "/model"));
    let chips = presentation.status_chips.as_ref().expect("Grok chips");
    assert!(
        chips
            .iter()
            .any(|chip| chip.id == "model" && chip.source.as_deref() == Some("grok_acp"))
    );
    assert!(
        chips
            .iter()
            .any(|chip| chip.id == "effort" && chip.value.as_deref() == Some("high"))
    );
    assert_eq!(
        presentation
            .usage
            .as_ref()
            .and_then(|usage| usage.total_tokens),
        Some(17)
    );
}

#[test]
fn kimi_adapter_normalizes_config_options_without_inventing_missing_facts() {
    let adapter = agent_presentation_adapter_for_acp_runtime("kimi");
    let mut facts = AgentPresentationFacts::default();
    adapter.observe_acp(
        &serde_json::json!({
            "sessionId": "kimi-session",
            "configOptions": [
                {
                    "id": "model",
                    "name": "Model",
                    "type": "select",
                    "currentValue": "kimi-k2.5",
                    "options": [
                        { "value": "kimi-k2.5", "name": "Kimi K2.5" },
                        { "value": "kimi-k2.5-fast", "name": "Kimi K2.5 Fast" }
                    ]
                },
                {
                    "id": "thinking",
                    "name": "Thinking",
                    "type": "select",
                    "currentValue": "high",
                    "options": [
                        { "value": "off", "name": "Off" },
                        { "value": "high", "name": "High" }
                    ]
                },
                {
                    "id": "mode",
                    "name": "Mode",
                    "type": "select",
                    "currentValue": "plan",
                    "options": [{ "value": "plan", "name": "Plan" }]
                }
            ]
        }),
        &mut facts,
    );
    let presentation = adapter.present(&facts, &[]);
    assert_eq!(presentation.model.as_deref(), Some("kimi-k2.5"));
    assert_eq!(presentation.effort.as_deref(), Some("high"));
    assert_eq!(presentation.models.as_ref().map(Vec::len), Some(2));
    let commands = presentation.commands.as_ref().expect("Kimi commands");
    assert!(commands.iter().any(|command| command.token == "/model"));
    assert!(commands.iter().any(|command| command.token == "/effort"));
    let chips = presentation.status_chips.as_ref().expect("Kimi chips");
    assert!(runtime_chip_matches(chips, "mode", "Plan"));
    assert!(presentation.usage.is_none());

    // Kimi emits a complete config_option_update snapshot. Switching to a
    // non-thinking model removes the thinking option and must clear the old
    // effort label instead of carrying it into the new model.
    adapter.observe_acp(
        &serde_json::json!({
            "method": "session/update",
            "params": {
                "sessionId": "kimi-session",
                "update": {
                    "sessionUpdate": "config_option_update",
                    "configOptions": [
                        {
                            "id": "model",
                            "name": "Model",
                            "type": "select",
                            "currentValue": "kimi-plain",
                            "options": [{ "value": "kimi-plain", "name": "Kimi Plain" }]
                        },
                        {
                            "id": "mode",
                            "name": "Mode",
                            "type": "select",
                            "currentValue": "yolo",
                            "options": [{ "value": "yolo", "name": "YOLO" }]
                        }
                    ]
                }
            }
        }),
        &mut facts,
    );
    adapter.observe_acp(
        &serde_json::json!({
            "method": "session/update",
            "params": {
                "sessionId": "kimi-session",
                "update": {
                    "sessionUpdate": "usage_update",
                    "used": 8192,
                    "size": 131072,
                    "cost": { "amount": 0.0042, "currency": "USD" }
                }
            }
        }),
        &mut facts,
    );
    let updated = adapter.present(&facts, &[]);
    assert_eq!(updated.model.as_deref(), Some("kimi-plain"));
    assert!(updated.effort.is_none());
    assert!(
        updated
            .models
            .as_ref()
            .and_then(|models| models.first())
            .is_some_and(|model| model.supported_reasoning_efforts.is_none())
    );
    let updated_chips = updated.status_chips.as_ref().expect("updated Kimi chips");
    assert!(!updated_chips.iter().any(|chip| chip.id == "effort"));
    assert!(
        updated_chips
            .iter()
            .any(|chip| chip.id == "mode" && chip.value.as_deref() == Some("YOLO"))
    );
    let usage = updated.usage.as_ref().expect("Kimi ACP usage");
    assert_kimi_fixture_usage(usage);
}

#[test]
fn cursor_reasoning_control_is_effort_and_boolean_thinking_is_not() {
    let adapter = agent_presentation_adapter_for_acp_runtime("cursor");
    let mut facts = AgentPresentationFacts::default();
    adapter.observe_acp(
        &serde_json::json!({
            // Native session/new and session/load return both fields. The
            // model inventory must not erase its config-derived effort levels.
            "models": {
                "currentModelId": "gpt-5.6-sol",
                "availableModels": [{ "modelId": "gpt-5.6-sol", "name": "GPT-5.6 Sol" }]
            },
            "configOptions": [
                {
                    "id": "model",
                    "name": "Model",
                    "currentValue": "gpt-5.6-sol",
                    "options": [{ "value": "gpt-5.6-sol", "name": "GPT-5.6 Sol" }]
                },
                {
                    "id": "reasoning",
                    "name": "Reasoning",
                    "category": "thought_level",
                    "currentValue": "medium",
                    "options": [
                        { "value": "low", "name": "Low" },
                        { "value": "medium", "name": "Medium" },
                        { "value": "high", "name": "High" },
                        { "value": "xhigh", "name": "Extra High" }
                    ]
                },
                {
                    "id": "fast",
                    "name": "Fast",
                    "category": "model_config",
                    "type": "select",
                    "currentValue": "false",
                    "options": [
                        { "value": "false", "name": "Off" },
                        { "value": "true", "name": "Fast" }
                    ]
                }
            ]
        }),
        &mut facts,
    );
    assert_eq!(facts.effort_config_id.as_deref(), Some("reasoning"));
    assert_eq!(facts.effort.as_deref(), Some("medium"));
    let presentation = adapter.present(&facts, &[]);
    assert_eq!(presentation.effort.as_deref(), Some("medium"));
    let efforts = presentation
        .models
        .as_ref()
        .and_then(|models| models.iter().find(|model| model.id == "gpt-5.6-sol"))
        .and_then(|model| model.supported_reasoning_efforts.as_ref())
        .expect("leveled reasoning");
    assert!(
        efforts
            .iter()
            .any(|effort| effort.reasoning_effort == "high")
    );
    assert!(
        !efforts
            .iter()
            .any(|effort| effort.reasoning_effort == "true")
    );

    // Claude lists a boolean thinking toggle before the leveled effort select.
    // The toggle must not become the control `effort:high` writes.
    adapter.observe_acp(
        &serde_json::json!({
            "configOptions": [
                {
                    "id": "model",
                    "currentValue": "claude-opus-4-8",
                    "options": [{ "value": "claude-opus-4-8", "name": "Claude Opus 4.8" }]
                },
                {
                    "id": "thinking",
                    "name": "Thinking",
                    "category": "thought_level",
                    "currentValue": "true",
                    "options": [
                        { "value": "false", "name": "Off" },
                        { "value": "true", "name": "On" }
                    ]
                },
                {
                    "id": "effort",
                    "name": "Effort",
                    "category": "thought_level",
                    "currentValue": "high",
                    "options": [
                        { "value": "low", "name": "Low" },
                        { "value": "high", "name": "High" },
                        { "value": "max", "name": "Max" }
                    ]
                }
            ]
        }),
        &mut facts,
    );
    assert_eq!(facts.effort_config_id.as_deref(), Some("effort"));
    assert_eq!(facts.effort.as_deref(), Some("high"));
    let claude = adapter.present(&facts, &[]);
    let claude_efforts = claude
        .models
        .as_ref()
        .and_then(|models| models.first())
        .and_then(|model| model.supported_reasoning_efforts.as_ref())
        .expect("claude effort levels");
    assert!(
        claude_efforts
            .iter()
            .any(|effort| effort.reasoning_effort == "max")
    );
    assert!(
        !claude_efforts
            .iter()
            .any(|effort| effort.reasoning_effort == "true")
    );
}

#[test]
fn generic_acp_spawn_args_default_to_acp_subcommand() {
    // Explicit CLI args always win and never touch the env.
    let explicit = generic_acp_spawn_args(
        &["acp".to_string(), "--verbose".to_string()],
        None,
        &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant::default(),
    );
    assert_eq!(explicit, vec!["acp".to_string(), "--verbose".to_string()]);
    // Community convention: bare `acp` subcommand (e.g. `kimi acp`).
    assert_eq!(
        generic_acp_spawn_args(
            &[],
            None,
            &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant::default()
        ),
        vec!["acp".to_string()]
    );
    // The preset's acpArgs decide the subcommand: `[]` is a launcher that
    // already speaks ACP (pi-acp), so nothing is appended.
    assert_eq!(
        generic_acp_spawn_args(
            &[],
            Some(&["acp".to_string()]),
            &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant::default()
        ),
        vec!["acp".to_string()]
    );
    assert_eq!(
        generic_acp_spawn_args(
            &[],
            Some(&[]),
            &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant::default()
        ),
        Vec::<String>::new()
    );
    assert_eq!(
        acp_args_from_json("[\"acp\", \"--verbose\"]"),
        Some(vec!["acp".to_string(), "--verbose".to_string()])
    );
    assert!(acp_args_from_json("not json").is_none());
    assert!(acp_args_from_json("[]").is_none());
    assert!(acp_args_from_json("[1, 2]").is_none());
}

#[test]
fn claude_agent_type_routes_to_programmatic_runtime() {
    let agent = SerializedAgent {
        id: "agent-1".to_string(),
        name: "claude-eevee".to_string(),
        agent_type: "claude_code".to_string(),
        email: "claude@example.com".to_string(),
        ..test_agent_record()
    };
    assert!(is_claude_code_agent(&agent));
    assert!(use_claude_print_backend_for(
        false,
        &agent,
        "xmatrix",
        "xmatrix",
        &["claude".to_string()]
    ));
}

#[test]
fn claude_stream_uses_daemon_profile_runtime_instead_of_launcher_token() {
    assert_eq!(
        crate::runtime_claude_stream_io::claude_stream_runtime_command(
            "claude_code",
            Some("claude"),
        ),
        "claude",
    );
    assert_eq!(
        crate::runtime_claude_stream_io::claude_stream_runtime_command("claude", None),
        "claude",
    );
    assert_eq!(
        crate::runtime_claude_stream_io::claude_stream_runtime_command("claude", Some("   "),),
        "claude",
    );
    assert_eq!(
        crate::runtime_claude_stream_io::claude_stream_runtime_command(
            "/tmp/fake-claude-test",
            Some("codex"),
        ),
        "/tmp/fake-claude-test",
    );
}

#[test]
fn daemon_spawn_marks_claude_for_print_backend() {
    assert!(daemon_spawn_uses_claude_print("claude", &[]));
    assert!(daemon_spawn_uses_claude_print("claude-code.cmd", &[]));
    assert!(daemon_spawn_uses_claude_print(
        "npx",
        &["claude".to_string()]
    ));
    assert!(!daemon_spawn_uses_claude_print("bash", &[]));
}

#[test]
fn explicit_claude_print_flag_routes_custom_agent_to_programmatic_runtime() {
    let agent = SerializedAgent {
        id: "agent-1".to_string(),
        name: "wrapped-claude".to_string(),
        agent_type: "custom".to_string(),
        email: "claude@example.com".to_string(),
        ..test_agent_record()
    };
    assert!(use_claude_print_backend_for(
        true,
        &agent,
        "bash",
        "bash",
        &[]
    ));
}

#[test]
fn claude_stream_boundary_parser_detects_tool_and_result_events() {
    let assistant = r#"{"type":"assistant","message":{"content":[{"type":"text","text":"ok"},{"type":"tool_use","id":"toolu_1"}]}}"#;
    let ask_user_question = r#"{"type":"assistant","message":{"content":[{"type":"tool_call","id":"toolu_ask","name":"AskUserQuestion","input":{"questions":[{"question":"Choose A or B"}]}}]}}"#;
    let tool_result =
        r#"{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"toolu_1"}]}}"#;
    let result = r#"{"type":"result","subtype":"success"}"#;

    assert_eq!(
        claude_stream_boundaries_from_line(assistant),
        vec![HeadlessRuntimeBoundary::ClaudeToolUse]
    );
    assert_eq!(
        claude_stream_boundaries_from_line(ask_user_question),
        vec![HeadlessRuntimeBoundary::ClaudeToolUse]
    );
    assert_eq!(
        claude_stream_boundaries_from_line(tool_result),
        vec![HeadlessRuntimeBoundary::ClaudeToolResult]
    );
    assert_eq!(
        claude_stream_boundaries_from_line(result),
        vec![HeadlessRuntimeBoundary::ClaudeResult]
    );
    assert!(claude_stream_boundaries_from_line("not json").is_empty());
}

#[test]
fn claude_stream_trace_extracts_text_and_tool_blocks() {
    let assistant = serde_json::json!({
        "type": "assistant",
        "message": {
            "id": "msg_1",
            "content": [
                { "type": "text", "text": "hello " },
                { "type": "text", "text": "world" },
                { "type": "tool_use", "id": "toolu_1", "name": "Bash", "input": { "command": "pwd" } },
                { "type": "tool_call", "id": "toolu_ask", "name": "AskUserQuestion", "input": { "questions": [{ "question": "Choose A or B" }] } }
            ]
        }
    });
    let user = serde_json::json!({
        "type": "user",
        "message": {
            "content": [
                { "type": "tool_result", "tool_use_id": "toolu_1", "content": "/tmp" }
            ]
        }
    });

    assert_eq!(claude_assistant_text(&assistant), "hello world");
    assert_eq!(claude_message_id(&assistant).as_deref(), Some("msg_1"));
    let tool_uses = claude_tool_use_blocks(&assistant);
    assert_eq!(tool_uses.len(), 2);
    assert_eq!(claude_tool_item_key(&tool_uses[1]), "toolu_ask");
    assert_eq!(claude_tool_result_blocks(&user).len(), 1);
    assert_eq!(
        claude_tool_item_key(&user["message"]["content"][0]),
        "toolu_1"
    );
}

#[test]
fn claude_init_details_keeps_only_meaningful_fields() {
    let init = serde_json::json!({
        "type": "system",
        "subtype": "init",
        "model": "claude-opus-4-8",
        "cwd": "/tmp/project",
        "session_id": "sess_1",
        "permissionMode": "default",
        "tools": ["Bash", "Read", "Edit"],
        "mcp_servers": [{ "name": "chrome" }],
        "slash_commands": ["a", "b", "c"],
        "skills": ["x"],
        "memory_paths": ["/m"]
    });

    let details = claude_init_details(&init);
    assert_eq!(details["model"], "claude-opus-4-8");
    assert_eq!(details["cwd"], "/tmp/project");
    assert_eq!(details["session_id"], "sess_1");
    assert_eq!(details["toolCount"], 3);
    assert_eq!(details["mcpServerCount"], 1);
    // Noisy fields are dropped.
    assert!(details.get("slash_commands").is_none());
    assert!(details.get("skills").is_none());
    assert!(details.get("memory_paths").is_none());
    assert!(details.get("tools").is_none());
}

#[test]
fn claude_stream_trace_deltas_separate_message_ids() {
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
}

#[test]
fn claude_failed_result_names_the_error_not_the_narration() {
    use crate::runtime_claude_stream_io::claude_result_answer;
    let narration = "Checking the results, then merging:";
    let (answer, failed) = claude_result_answer(
        &serde_json::json!({
            "type": "result",
            "is_error": true,
            "subtype": "error_during_execution",
            "errors": ["API Error: 529 overloaded"],
            "result": ""
        }),
        narration,
    );
    assert!(failed);
    assert_eq!(answer, "error_during_execution: API Error: 529 overloaded");

    let (answer, failed) = claude_result_answer(
        &serde_json::json!({"type": "result", "is_error": true}),
        narration,
    );
    assert!(failed);
    assert_eq!(answer, "Claude reported an error without details");

    let (answer, failed) = claude_result_answer(
        &serde_json::json!({"type": "result", "result": ""}),
        narration,
    );
    assert!(!failed);
    assert_eq!(answer, narration);
    // An exhausted context window is a failure whatever is_error says.
    let (answer, failed) = claude_result_answer(
        &serde_json::json!({"type": "result", "is_error": false, "terminal_reason": "prompt_too_long"}),
        narration,
    );
    assert!(failed);
    assert!(answer.starts_with("Claude ended the turn with terminal_reason=prompt_too_long"));
}

#[test]
fn an_expired_claude_sign_in_reads_as_signed_out_without_a_success_prefix() {
    use crate::runtime_claude_stream_io::claude_result_answer;
    // What production Claude Code 2.1.150 returned for an expired OAuth session.
    let (answer, failed) = claude_result_answer(
        &serde_json::json!({
            "type": "result",
            "is_error": true,
            "subtype": "success",
            "result": "Failed to authenticate: OAuth session expired and could not be refreshed"
        }),
        "",
    );
    assert!(failed);
    assert_eq!(
        answer,
        "Failed to authenticate: OAuth session expired and could not be refreshed"
    );
    assert!(crate::harness_signed_out_error(&answer));
    assert!(crate::harness_signed_out_error(
        "codex app-server exited (exit status: 1) before WebSocket became ready; stderr: Error: Not logged in"
    ));
    assert!(!crate::harness_signed_out_error(
        "error_during_execution: API Error: 529 overloaded"
    ));
    assert!(!crate::harness_signed_out_error(
        "codex app-server exited (exit status: 1) before WebSocket became ready"
    ));
}

#[test]
fn a_network_block_while_authenticating_is_not_a_sign_out() {
    // What Claude Code returned on a signed-in machine when Cloudflare blocked
    // the request: the step that failed, not a refused credential.
    assert!(!crate::harness_signed_out_error(
        "Failed to authenticate. API Error: 403 Attention Required! | Cloudflare"
    ));
    assert!(crate::harness_signed_out_error(
        "Failed to authenticate. API Error: 401 {\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"OAuth token has expired.\"}}"
    ));
    assert!(crate::harness_signed_out_error(
        "Failed to authenticate. API Error: 401 Unauthorized"
    ));
}

#[test]
fn a_machine_that_cannot_reach_its_vendor_is_not_signed_out() {
    // Antigravity on a machine without its proxy on 2026-11-27: the sign-in
    // could not refresh because Google was out of reach, and a sign-in card
    // told the owner to sign in again, which could not help.
    let unreachable = crate::acp_unreachable_service(
        "Antigravity",
        Some("https://oauth2.googleapis.com/"),
        "Authentication required | code=-32000",
    );
    assert!(
        unreachable.starts_with("Antigravity could not reach its service (oauth2.googleapis.com)")
    );
    assert!(!crate::harness_signed_out_error(&unreachable));
    assert!(!crate::harness_signed_out_error(
        "antigravity agent session/new failed: authentication required: \
         Post \"https://oauth2.googleapis.com/token\": dial tcp 142.250.72.10:443: i/o timeout"
    ));
    assert!(!crate::harness_signed_out_error(
        "OAuth session expired and could not be refreshed: TypeError: fetch failed (ETIMEDOUT)"
    ));
    // A refusal from the vendor itself stays a sign-out whatever else it says.
    assert!(crate::harness_signed_out_error(
        "Failed to authenticate. API Error: 401 Unauthorized (after ECONNRESET retry)"
    ));
    // A readiness check that could not reach the vendor is no answer, not a
    // harness that cannot take work.
    assert_eq!(
        crate::readiness_verdict::<()>(Err(crate::CliError::Launch(unreachable))),
        None
    );
    let refused = crate::readiness_verdict::<()>(Err(crate::CliError::Launch(
        "Antigravity authentication required: Not logged in".to_string(),
    )));
    assert!(matches!(refused, Some(Err(_))));
}

#[test]
fn a_client_the_provider_no_longer_serves_is_not_a_sign_out() {
    // What Gemini CLI answered a personal Google account on 2026-11-24:
    // signing in again cannot help, so no sign-in card may be offered.
    let refusal = "gemini cli agent authenticate failed: This client is no longer supported for \
        Gemini Code Assist for individuals. To continue using Gemini, please migrate to the \
        Antigravity suite of products: https://antigravity.google | code=-32000";
    let detail = crate::acp_authenticate_refusal("Gemini CLI", refusal);
    assert!(detail.starts_with("Gemini CLI cannot be used here: "));
    assert!(detail.contains("no longer supported"));
    assert!(!crate::harness_signed_out_error(&detail));
    // Wrapped the old way, the same words still do not read as signed out.
    assert!(!crate::harness_signed_out_error(&format!(
        "Gemini CLI authentication required: {refusal}"
    )));
    // An ordinary refused authenticate keeps its sign-in meaning.
    let signed_out = crate::acp_authenticate_refusal(
        "Cursor",
        "cursor agent authenticate failed: Not logged in",
    );
    assert!(crate::harness_signed_out_error(&signed_out));
}

#[test]
fn provider_quota_merge_keeps_windows_and_observation_metadata_together() {
    use crate::merge_llm_usage;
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
    let merged = merge_llm_usage(Some(old), Some(fresh)).unwrap();
    assert_eq!(
        merged.quota_observed_at.as_deref(),
        Some("2026-10-03T20:18:00Z")
    );
    assert_eq!(
        merged.quota_usages.as_ref().unwrap()[0].percent,
        Some(100.0)
    );
    assert_eq!(merged.total_tokens, Some(17));
    let token_only = merge_llm_usage(
        Some(merged.clone()),
        Some(protocol::LlmUsage {
            total_tokens: Some(23),
            ..Default::default()
        }),
    )
    .unwrap();
    assert_eq!(token_only.quota_observed_at, merged.quota_observed_at);
    assert_eq!(
        serde_json::to_value(&token_only.quota_usages).unwrap(),
        serde_json::to_value(&merged.quota_usages).unwrap()
    );
    let unstamped = merge_llm_usage(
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
    assert!(
        unstamped.quota_observed_at.is_none(),
        "unstamped windows must not inherit another observation's timestamp"
    );
    assert!(unstamped.quota_source.is_none());
}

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

#[test]
fn signed_out_start_failure_is_one_hub_keeps() {
    let failure = crate::signed_out_start_failure(
        "wrapper_startup_failed",
        "Failed to authenticate: OAuth session expired and could not be refreshed",
    )
    .expect("a signed-out start is marked");
    assert_eq!(failure.code, "harness_signed_out");
    assert_eq!(failure.stage, "wrapper_startup_failed");
    // cleanRuntimeOperationFailure: ^diag_<uuid>$, or Hub drops the failure.
    let uuid = failure
        .diagnostic_id
        .strip_prefix("diag_")
        .expect("diag_ prefix");
    assert!(uuid::Uuid::parse_str(uuid).is_ok());
    assert!(
        crate::signed_out_start_failure(
            "wrapper_startup_failed",
            "error_during_execution: API Error: 529 overloaded"
        )
        .is_none()
    );
}

#[test]
fn a_resumed_cursor_session_marks_no_default() {
    // A loaded session first reports the model it last ran, not the runtime's default.
    let adapter = agent_presentation_adapter_for_acp_runtime("cursor");
    let mut facts = AgentPresentationFacts {
        session_resumed: true,
        ..AgentPresentationFacts::default()
    };
    adapter.observe_acp(
        &serde_json::json!({ "configOptions": [{
            "id": "model", "type": "select", "currentValue": "claude-4.5-sonnet",
            "options": [
                { "value": "default[]", "name": "Auto" },
                { "value": "claude-4.5-sonnet", "name": "Sonnet 4.5" }
            ]
        }]}),
        &mut facts,
    );
    let models = adapter.present(&facts, &[]).models.expect("models");
    assert!(models.iter().all(|row| row.is_default.is_none()));
}
