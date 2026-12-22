fn harness_parameter_fixture_path() -> String {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/mock-harness-parameters.mjs")
        .to_string_lossy()
        .into_owned()
}

async fn spawn_acp_param_fixture(vendor: &str, mode: &str) -> AcpSession {
    let cwd = Some(env!("CARGO_MANIFEST_DIR"));
    let mut s = AcpSession::spawn_stdio_with_prefix_args(
        "node",
        &[harness_parameter_fixture_path(), mode.into()],
        &[],
        cwd,
        AcpVendorConfig::generic(vendor),
    )
    .await
    .unwrap();
    s.initialize(cwd, None, false, None).await.unwrap();
    s
}

async fn spawn_codex_param_fixture(mode: &str) -> CodexAppSession {
    let cwd = Some(env!("CARGO_MANIFEST_DIR"));
    let mut app = CodexAppSession::spawn_stdio_with_prefix_args(
        "node",
        &[harness_parameter_fixture_path(), mode.into()],
        cwd,
        None,
    )
    .await
    .unwrap();
    app.initialize(cwd, None, false).await.unwrap();
    app
}

#[tokio::test]
async fn acp_model_effort_catalog_restart_and_native_parameters() {
    tokio::time::timeout(Duration::from_secs(30), async {
        // 1. Model switch refreshes effort control & requires confirmation.
        for backend in [
            "acp-model-effort",
            "acp-model-effort-mismatch",
            "acp-model-effort-no-snapshot",
        ] {
            let mut s = spawn_acp_param_fixture("cursor", backend).await;
            assert_eq!(s.current_effort(), Some("high"));
            if backend != "acp-model-effort" {
                assert!(s.set_effort("low").await.is_err(), "{backend}");
            } else {
                assert_eq!(s.set_effort("low").await.unwrap(), "low");
                assert_eq!(s.set_model("model-b").await.unwrap(), "model-b");
                assert_eq!(s.set_effort("low").await.unwrap(), "low");
                let snap = s.presentation_snapshot(&[]);
                assert_eq!(snap.effort.as_deref(), Some("low"));
                let mb = snap
                    .models
                    .unwrap()
                    .into_iter()
                    .find(|m| m.model == "model-b")
                    .unwrap();
                assert_eq!(mb.supported_reasoning_efforts.unwrap().len(), 2);
                assert_eq!(s.set_model("model-c").await.unwrap(), "model-c");
                assert_eq!(s.set_effort("low").await.unwrap(), "low");
                assert_eq!(s.set_model("plain").await.unwrap(), "plain");
                assert!(s.current_effort().is_none() && s.set_effort("high").await.is_err());
                assert_eq!(s.set_model("model-a").await.unwrap(), "model-a");
                assert_eq!(s.set_effort("low").await.unwrap(), "low");
                assert!(s.set_effort("invented").await.is_err());
            }
            s.shutdown().await;
        }

        // 2. Catalog model outside model control uses set_model; restart restores model & effort.
        let mut cat = spawn_acp_param_fixture("antigravity", "acp-model-effort-catalog").await;
        assert_eq!(cat.set_model("model-b-low").await.unwrap(), "model-b-low");
        assert_eq!(cat.set_model("model-c").await.unwrap(), "model-c");
        assert!(cat.set_model("invented").await.is_err());
        cat.shutdown().await;

        let cwd = Some(env!("CARGO_MANIFEST_DIR"));
        let args = [harness_parameter_fixture_path(), "acp-model-effort".into()];
        let mut s = AcpSession::spawn("node", &args, cwd, AcpVendorConfig::generic("cursor"))
            .await
            .unwrap();
        s.initialize(cwd, None, false, None).await.unwrap();
        assert_eq!(s.set_model("model-b").await.unwrap(), "model-b");
        assert_eq!(s.set_effort("low").await.unwrap(), "low");
        super::restart_acp_app_session(&mut s, "node", &args, cwd, None, None)
            .await
            .unwrap();
        assert_eq!(
            (s.current_model(), s.current_effort()),
            (Some("model-b"), Some("low"))
        );
        s.shutdown().await;

        // 3. Future ACP parameters use native control & require authoritative confirmation.
        let mut p = spawn_acp_param_fixture("kimi", "acp").await;
        let catalog = p.presentation.parameters.as_ref().unwrap();
        assert_eq!(
            catalog
                .iter()
                .find(|x| x.id == "future-speed")
                .unwrap()
                .choices
                .as_ref()
                .unwrap()[0]
                .label
                .as_deref(),
            Some("Turbo speed")
        );
        let quiet = catalog.iter().find(|x| x.id == "quiet").unwrap();
        assert_eq!(
            (
                quiet.kind,
                quiet.category.as_deref(),
                quiet.description.as_deref()
            ),
            (
                Some(protocol::HarnessParameterKind::Boolean),
                Some("model_config"),
                Some("Reduce chatter")
            )
        );
        assert_eq!(
            catalog
                .iter()
                .find(|x| x.id == "stringSwitch")
                .unwrap()
                .kind,
            Some(protocol::HarnessParameterKind::Enum)
        );
        assert_eq!(p.set_parameter("quiet", "ON").await.unwrap(), "true");
        assert_eq!(p.set_parameter("quiet", "off").await.unwrap(), "false");
        assert!(p.set_parameter("stringSwitch", "true").await.is_err());
        assert_eq!(
            p.set_parameter("future-speed", "turbo").await.unwrap(),
            "turbo"
        );
        for (k, v) in [
            ("future-speed", "missing"),
            ("sandbox", "off"),
            ("future-speed", "unconfirmed"),
            ("future-speed", "remove"),
        ] {
            assert!(p.set_parameter(k, v).await.is_err(), "{k}={v}");
        }
        assert!(p.presentation.parameters.as_ref().unwrap().is_empty());
        assert!(p.set_parameter("future-speed", "turbo").await.is_err());
        p.initialize(cwd, None, false, None).await.unwrap();
        assert!(
            p.set_parameter("future-speed", "no-snapshot")
                .await
                .is_err()
        );
        assert!(p.presentation.parameters.as_ref().unwrap().is_empty());
        p.shutdown().await;
    })
    .await
    .expect("ACP parameter tests bounded");
}

#[tokio::test]
async fn codex_turn_only_schema_and_native_parameters() {
    tokio::time::timeout(Duration::from_secs(30), async {
        // 1. Turn-only fast selection reports pending until turn submits.
        let mut app = spawn_codex_param_fixture("codex-turn-only").await;
        let models = app.list_models().await.unwrap();
        for value in ["on", "on", "off"] {
            let params = app.parameters(&models, Some("model"), None);
            app.apply_parameter(&params, Some("model"), "fast", value).await.unwrap();
            let catalog = app.parameters(&models, Some("model"), None);
            let pending = app.pending_parameter_value("fast", Some("model"));
            let res = serde_json::to_value(crate::harness_parameters::parameter_control_result(
                "channel", "control", &crate::harness_parameters::command(&format!("/fast {value}")).unwrap(), &catalog, pending, None,
            )).unwrap();
            assert_eq!((res["action"].as_str(), res["current"].as_str()), (Some("select"), Some("off")));
            if value == "on" {
                assert_eq!(res["pending"], "on");
                assert_eq!(app.pending_parameter_value("serviceTier", Some("model")).as_deref(), Some("future-priority"));
            } else {
                assert!(res.get("pending").is_none());
            }
        }
        let params = app.parameters(&models, Some("model"), None);
        app.apply_parameter(&params, Some("model"), "fast", "on").await.unwrap();
        let turn = app.submit_turn(CodexTurnRequest { model: Some("model"), ..CodexTurnRequest::new("work", &test_serialized_agent("codex")) }).await.unwrap();
        assert_eq!(serde_json::from_str::<serde_json::Value>(&turn.local_output).unwrap()["serviceTier"], "future-priority");
        assert!(app.pending_parameter_value("fast", Some("model")).is_none());
        app.shutdown().await;

        // 2. Native parameters observed immediately; unconfirmed values block turns.
        for mode in ["codex-native", "codex-native-before-response", "codex-native-no-change", "codex-native-mismatch", "codex-native-no-confirmation"] {
            let cwd = Some(env!("CARGO_MANIFEST_DIR"));
            let mut app = CodexAppSession::spawn_stdio_with_prefix_args("node", &[harness_parameter_fixture_path(), mode.into()], cwd, None).await.unwrap();
            let schema = serde_json::json!({"properties": {
                "serviceTier":{"type":["string","null"]}, "futureSpeed":{"enum":["turbo","steady"]},
                "futureQuiet":{"type":"boolean"}, "futureCount":{"type":"integer","enum":[1,2]}
            }});
            app.install_parameter_schemas(crate::harness_parameters::CodexParameterSchemas { turn: schema.clone(), settings: schema, settings_update: true });
            app.initialize(cwd, None, false).await.unwrap();
            let models = app.list_models().await.unwrap();
            let params = app.parameters(&models, Some("model"), None);
            assert_eq!(params.iter().find(|p| p.id == "fast").unwrap().current_value.as_deref(), Some("off"));
            if mode == "codex-native-no-change" {
                assert!(app.apply_parameter(&params, Some("model"), "futureSpeed", "steady").await.unwrap().contains("provider has not reported"));
                assert!(!app.settings_uncertain && app.parameters(&models, Some("model"), None).iter().find(|p| p.id == "futureSpeed").unwrap().current_value.is_none());
            }
            let sel = app.apply_parameter(&params, Some("model"), "fast", "on").await;
            if mode.contains("mismatch") || mode.contains("no-confirmation") {
                assert!(sel.is_err() && app.settings_uncertain);
                assert!(app.parameters(&models, Some("model"), None).iter().all(|p| p.current_value.is_none() || p.id == "model"));
                assert!(app.submit_turn(CodexTurnRequest { model: Some("model"), ..CodexTurnRequest::new("blocked", &test_serialized_agent("codex")) }).await.is_err());
            } else {
                assert_eq!(sel.unwrap(), "fast: on");
                let params = app.parameters(&models, Some("model"), None);
                let fast = params.iter().find(|p| p.id == "fast").unwrap();
                assert_eq!((fast.kind, fast.alias_of.as_deref(), fast.current_value.as_deref()), (Some(protocol::HarnessParameterKind::Boolean), Some("serviceTier"), Some("on")));
                assert_eq!(params.iter().find(|p| p.id == "serviceTier").unwrap().choices.as_ref().unwrap()[0].label.as_deref(), Some("Fast"));
                assert!(!app.parameter_status(fast, Some("model")).contains("pending"));
                assert_eq!(app.apply_parameter(&params, Some("model"), "fast", "on").await.unwrap(), "fast: on");
                app.apply_parameter(&params, Some("model"), "futureQuiet", "true").await.unwrap();
                app.apply_parameter(&params, Some("model"), "futureCount", "2").await.unwrap();
                app.apply_parameter(&params, Some("model"), "futureSpeed", "turbo").await.unwrap();
                assert_eq!((&app.observed_parameters["futureQuiet"], &app.observed_parameters["futureCount"]), (&serde_json::json!(true), &serde_json::json!(2)));
                assert_eq!(app.parameters(&models, Some("model"), None).iter().find(|p| p.id == "futureSpeed").unwrap().current_value.as_deref(), Some("turbo"));
                app.clear_model_parameters();
                assert!(app.reset_service_tier && app.parameters(&models, Some("model"), None).iter().find(|p| p.id == "fast").unwrap().current_value.is_none());
                assert_eq!(app.apply_parameter(&params, Some("model"), "fast", "on").await.unwrap(), "fast: on");
                assert!(!app.reset_service_tier);
                assert_eq!(app.apply_parameter(&params, Some("model"), "fast", "off").await.unwrap(), "fast: off");
                assert_eq!(app.observed_parameters["serviceTier"], "default");
                let after = app.parameters(&models, Some("model"), None);
                assert!(after.iter().find(|p| p.id == "serviceTier").unwrap().current_value.is_none());
                assert_eq!(after.iter().find(|p| p.id == "fast").unwrap().current_value.as_deref(), Some("off"));
            }
            app.shutdown().await;
        }

        // 3. Future tiers and schema choices reach turn fields and withdraw on refresh.
        let mut app = spawn_codex_param_fixture("codex").await;
        app.native_parameter_schema = serde_json::json!({ "properties": { "futureSpeed": { "enum": ["turbo", "steady"] }, "futureQuiet": { "type": "boolean" } } });
        app.schema_parameters = crate::harness_parameters::schema_parameters(&app.native_parameter_schema);
        let models = app.list_models().await.unwrap();
        let params = app.parameters(&models, Some("model"), None);
        app.select_parameter(&params, Some("model"), "fast", "on").unwrap();
        app.select_parameter(&params, Some("model"), "futureSpeed", "turbo").unwrap();
        app.select_parameter(&params, Some("model"), "futureQuiet", "true").unwrap();
        assert!(app.select_parameter(&params, Some("model"), "approvalPolicy", "never").is_err());
        let agent = test_serialized_agent("codex");
        let turn = app.submit_turn(CodexTurnRequest { model: Some("model"), ..CodexTurnRequest::new("work", &agent) }).await.unwrap();
        assert_eq!(serde_json::from_str::<serde_json::Value>(&turn.local_output).unwrap(), serde_json::json!({ "serviceTier": "future-priority", "futureSpeed": "turbo", "futureQuiet": true }));
        app.clear_model_parameters();
        let reset = app.submit_turn(CodexTurnRequest { model: Some("model"), ..CodexTurnRequest::new("after switch", &agent) }).await.unwrap();
        assert_eq!(serde_json::from_str::<serde_json::Value>(&reset.local_output).unwrap(), serde_json::json!({ "serviceTier": null, "futureSpeed": "turbo", "futureQuiet": true }));
        assert!(!app.reset_service_tier);
        app.select_parameter(&params, Some("model"), "fast", "off").unwrap();
        assert!(app.selected_parameters["serviceTier"].is_null());
        app.select_parameter(&params, Some("model"), "fast", "on").unwrap();
        let refreshed = app.list_models().await.unwrap();
        let params = app.parameters(&refreshed, Some("model"), None);
        assert!(!params.iter().any(|p| p.id == "fast" || p.id == "serviceTier"));
        assert!(app.select_parameter(&params, Some("model"), "fast", "on").is_err());
        assert!(app.submit_turn(CodexTurnRequest { model: Some("model"), ..CodexTurnRequest::new("blocked", &agent) }).await.is_err());
        app.shutdown().await;
    })
    .await
    .expect("Codex parameter tests bounded");
}

#[tokio::test]
async fn pending_parameter_reports_use_text_until_the_hub_supports_pending_facts() {
    use futures_util::{SinkExt as _, StreamExt as _};
    for supports_pending in [false, true] {
        tokio::time::timeout(Duration::from_secs(5), async {
            let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let url = format!("ws://{}/ws/agent-instances", listener.local_addr().unwrap());
            let hub = tokio::spawn(async move {
                let mut caps = vec!["agent_parameter_control_result".into()];
                if supports_pending {
                    caps.push("agent_parameter_control_pending_v1".into());
                }
                let mut sock = trace_fixture_socket::registered_agent_socket(&listener, AgentInstanceServerMessage::AgentInstanceConnected {
                    agent: test_serialized_agent("codex"), peers: Vec::new(), hub_version: None, hub_release_channel: None, hub_capabilities: Some(caps),
                }).await;
                let value: serde_json::Value = serde_json::from_str(&sock.next().await.unwrap().unwrap().into_text().unwrap()).unwrap();
                if value["type"] == "channel_message" {
                    sock.send(tokio_tungstenite::tungstenite::Message::Text(serde_json::json!({
                        "type":"channel_message_dispatched", "requestId":value["requestId"], "messageId":"notice", "channelId":"channel", "recipients":[]
                    }).to_string().into())).await.unwrap();
                }
                value
            });
            let relay = AgentInstanceConnectionClient::new(url, "token".into(), "codex".into(), "codex".into(), None);
            relay.register().await.unwrap();
            crate::harness_parameters::report_parameter_control(
                &relay, "channel", "control", &crate::harness_parameters::command("/fast on").unwrap(),
                &[], Some("on".into()), Ok("Selected fast: on for subsequent turns".into()),
            ).await;
            let sent = hub.await.unwrap();
            if supports_pending {
                assert_eq!((sent["type"].as_str(), sent["pending"].as_str()), (Some("agent_parameter_control_result"), Some("on")));
            } else {
                assert_eq!((sent["type"].as_str(), sent["body"].as_str()), (Some("channel_message"), Some("Selected fast: on for subsequent turns")));
            }
        }).await.unwrap();
    }
}

#[test]
fn claude_ultracode_and_native_parameters_with_process_recovery() {
    for (commands, declared) in [
        (serde_json::json!([]), false),
        (
            serde_json::json!([{"name":"effort","builtin":false,"argumentHint":"<low|ultracode>"}]),
            false,
        ),
        (
            serde_json::json!([{"name":"other","builtin":true,"argumentHint":"<low|ultracode>"}]),
            false,
        ),
        (
            serde_json::json!([{"name":"effort","builtin":true,"argumentHint":"<low|ultracode-preview>"}]),
            false,
        ),
        (
            serde_json::json!([{"name":"effort","builtin":true,"argumentHint":"<low|ultracode [on|off]|future-workflow [on|off]>"}]),
            true,
        ),
    ] {
        let models = crate::claude_parameters::initialize_facts(
            &serde_json::json!({
                "commands": commands,
                "models": [
                    {"value":"default","supportedEffortLevels":["low","future-effort"]},
                    {"value":"plain"}, {"value":"empty","supportedEffortLevels":[]},
                    {"value":"native","supportedEffortLevels":["high","ultracode"]}
                ]
            }),
            None,
        )
        .models
        .unwrap();
        let efforts = models[0].supported_reasoning_efforts.as_ref().unwrap();
        assert_eq!(
            (
                efforts[0].reasoning_effort.as_str(),
                efforts[1].reasoning_effort.as_str()
            ),
            ("low", "future-effort")
        );
        assert_eq!(
            efforts
                .iter()
                .filter(|e| e.reasoning_effort == "ultracode")
                .count(),
            usize::from(declared)
        );
        assert_eq!(
            efforts
                .iter()
                .any(|e| e.reasoning_effort == "future-workflow"),
            declared
        );
        assert!(
            models[1].supported_reasoning_efforts.is_none()
                && models[2].supported_reasoning_efforts.is_none()
        );
        assert_eq!(
            models[3]
                .supported_reasoning_efforts
                .as_ref()
                .unwrap()
                .iter()
                .filter(|e| e.reasoning_effort == "ultracode")
                .count(),
            1
        );
    }

    let _guard = test_process_env_lock();
    tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(async {
        for mode in ["enabled", "blocked", "cooldown"] {
            tokio::time::timeout(Duration::from_secs(15), async {
                let agent = test_serialized_agent("claude");
                let relay = Arc::new(AgentInstanceConnectionClient::new("ws://127.0.0.1:9/ws".into(), "token".into(), agent.name.clone(), "claude_code".into(), None));
                let mut args = vec![PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/mock-claude-parameters.mjs").to_string_lossy().into_owned()];
                if mode != "enabled" {
                    args.push(mode.into());
                }
                let mut s = ClaudeStreamSession::new("node", &args, Some(env!("CARGO_MANIFEST_DIR")), None, false, relay, agent, None);
                assert!(s.presentation().models.is_empty() && s.presentation().snapshot(None).models.is_none());
                assert!(s.presentation().commands.unwrap_or_default().iter().all(|c| c.mode.as_deref() != Some("passthrough")));
                assert!(s.select_effort("ultracode").await.is_err());
                s.discover_parameters().await.unwrap();
                assert!(s.presentation().snapshot(None).models.as_ref().is_some_and(|m| !m.is_empty()));
                s.select_effort("future-effort").await.unwrap();
                assert!(s.presentation().parameters.iter().any(|p| p.id == "effort" && p.options.contains(&"ultracode".into()) && p.options.contains(&"future-workflow".into()) && !p.options.contains(&"auto".into())));
                s.select_effort("ultracode").await.unwrap();
                assert_eq!(s.presentation().current_effort.as_deref(), Some("ultracode"));
                assert!(s.presentation().parameters.iter().any(|p| p.id == "outputStyle" && p.options.contains(&"future-style".into())));
                assert!(s.select_parameter("autoApprove", "on").await.is_err() && s.select_parameter("outputStyle", "invented").await.is_err());
                let fast = s.select_parameter("fast", "on").await;
                if mode == "blocked" {
                    assert!(fast.unwrap_err().contains("extra_usage_disabled"));
                    let err = s.select_parameter("outputStyle", "remove").await.unwrap_err();
                    assert!(err.contains("outputStyle") && !err.contains("extra_usage_disabled"));
                } else {
                    let applied = fast.unwrap();
                    if mode == "cooldown" {
                        assert!(applied.contains("cooldown"));
                    }
                    s.select_parameter("outputStyle", "future-style").await.unwrap();
                    s.shutdown().await;
                    s.discover_parameters().await.unwrap();
                    assert_eq!(s.presentation().current_effort.as_deref(), Some("ultracode"));
                    let obs = s.presentation().parameters;
                    assert!(obs.iter().any(|p| p.id == "fast" && p.current_value.as_deref() == Some("on")));
                    assert!(obs.iter().any(|p| p.id == "outputStyle" && p.current_value.as_deref() == Some("future-style")));
                    s.switch_model("slow-model").await.unwrap();
                    s.switch_model("native-model").await.unwrap();
                    assert!(s.presentation().parameters.iter().any(|p| p.id == "fast" && p.current_value.as_deref() == Some("off")));
                    assert!(s.select_parameter("outputStyle", "remove").await.is_err());
                }
                s.shutdown().await;
            }).await.unwrap();
        }
    });
}
