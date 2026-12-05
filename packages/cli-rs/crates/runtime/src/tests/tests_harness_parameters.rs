fn harness_parameter_fixture_path() -> String {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/mock-harness-parameters.mjs")
        .to_string_lossy()
        .into_owned()
}

#[tokio::test]
async fn acp_model_switch_refreshes_effort_control_and_requires_confirmation() {
    tokio::time::timeout(Duration::from_secs(20), async {
        for backend in [
            "acp-model-effort",
            "acp-model-effort-mismatch",
            "acp-model-effort-no-snapshot",
        ] {
            let mut session = AcpSession::spawn_stdio_with_prefix_args(
                "node",
                &[harness_parameter_fixture_path(), backend.into()],
                &[],
                Some(env!("CARGO_MANIFEST_DIR")),
                AcpVendorConfig::generic("cursor"),
            )
            .await
            .unwrap();
            session
                .initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None)
                .await
                .unwrap();
            assert_eq!(session.current_effort(), Some("high"));
            if backend != "acp-model-effort" {
                assert!(session.set_effort("low").await.is_err(), "{backend}");
            } else {
                assert_eq!(session.set_effort("low").await.unwrap(), "low");
                assert_eq!(session.set_model("model-b").await.unwrap(), "model-b");
                assert_eq!(session.set_effort("low").await.unwrap(), "low");
                let snapshot = session.presentation_snapshot(&[]);
                assert_eq!(snapshot.effort.as_deref(), Some("low"));
                let selected = snapshot
                    .models
                    .unwrap()
                    .into_iter()
                    .find(|m| m.model == "model-b")
                    .unwrap();
                assert_eq!(selected.supported_reasoning_efforts.unwrap().len(), 2);
                assert_eq!(session.set_model("model-c").await.unwrap(), "model-c");
                assert_eq!(session.set_effort("low").await.unwrap(), "low");
                assert_eq!(session.set_model("plain").await.unwrap(), "plain");
                assert!(session.current_effort().is_none());
                assert!(session.set_effort("high").await.is_err());
                assert_eq!(session.set_model("model-a").await.unwrap(), "model-a");
                assert_eq!(session.set_effort("low").await.unwrap(), "low");
                assert!(session.set_effort("invented").await.is_err());
            }
            session.shutdown().await;
        }
    })
    .await
    .expect("model/effort control must remain bounded");
}

#[tokio::test]
async fn an_acp_catalog_model_the_model_control_does_not_list_uses_set_model() {
    tokio::time::timeout(Duration::from_secs(20), async {
        let mut session = AcpSession::spawn_stdio_with_prefix_args(
            "node",
            &[harness_parameter_fixture_path(), "acp-model-effort-catalog".into()],
            &[],
            Some(env!("CARGO_MANIFEST_DIR")),
            AcpVendorConfig::generic("antigravity"),
        )
        .await
        .unwrap();
        session
            .initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None)
            .await
            .unwrap();
        // The catalog id the Hub launched with reaches the harness's own switch.
        assert_eq!(session.set_model("model-b-low").await.unwrap(), "model-b-low");
        // A base name the model control lists still goes through the control.
        assert_eq!(session.set_model("model-c").await.unwrap(), "model-c");
        assert!(session.set_model("invented").await.is_err());
        session.shutdown().await;
    })
    .await
    .expect("catalog model switch must remain bounded");
}

#[tokio::test]
async fn codex_turn_only_fast_selection_reports_pending_without_replacing_observed_state() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let mut app = CodexAppSession::spawn_stdio_with_prefix_args(
            "node",
            &[harness_parameter_fixture_path(), "codex-turn-only".into()],
            Some(env!("CARGO_MANIFEST_DIR")),
            None,
        ).await.unwrap();
        app.initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false).await.unwrap();
        let models = app.list_models().await.unwrap();
        for value in ["on", "on", "off"] {
            let parameters = app.parameters(&models, Some("model"), None);
            app.apply_parameter(&parameters, Some("model"), "fast", value).await.unwrap();
            let catalog = app.parameters(&models, Some("model"), None);
            let pending = app.pending_parameter_value("fast", Some("model"));
            let result = crate::harness_parameters::parameter_control_result(
                "channel", "control", &crate::harness_parameters::command(&format!("/fast {value}")).unwrap(),
                &catalog, pending, None,
            );
            let result = serde_json::to_value(result).unwrap();
            assert_eq!(result["action"], "select");
            assert_eq!(result["current"], "off", "a local selection is not a provider observation");
            if value == "on" {
                assert_eq!(result["pending"], "on");
                assert_eq!(app.pending_parameter_value("serviceTier", Some("model")).as_deref(), Some("future-priority"));
            } else {
                assert!(result.get("pending").is_none());
            }
        }
        let parameters = app.parameters(&models, Some("model"), None);
        app.apply_parameter(&parameters, Some("model"), "fast", "on").await.unwrap();
        let turn = app.submit_turn(CodexTurnRequest {
            model: Some("model"),
            ..CodexTurnRequest::new("work", &test_serialized_agent("codex"))
        }).await.unwrap();
        assert_eq!(serde_json::from_str::<serde_json::Value>(&turn.local_output).unwrap()["serviceTier"], "future-priority");
        assert!(app.pending_parameter_value("fast", Some("model")).is_none());
        app.shutdown().await;
    }).await.expect("turn-only parameter control must remain bounded");
}

#[tokio::test]
async fn pending_parameter_reports_use_text_until_the_hub_supports_pending_facts() {
    use futures_util::{SinkExt as _, StreamExt as _};
    for supports_pending in [false, true] {
        tokio::time::timeout(Duration::from_secs(5), async {
            let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let url = format!("ws://{}/ws/agent-instances", listener.local_addr().unwrap());
            let hub = tokio::spawn(async move {
                let mut capabilities = vec!["agent_parameter_control_result".into()];
                if supports_pending {
                    capabilities.push("agent_parameter_control_pending_v1".into());
                }
                let mut socket = trace_fixture_socket::registered_agent_socket(&listener,
                    AgentInstanceServerMessage::AgentInstanceConnected {
                        agent: test_serialized_agent("codex"), peers: Vec::new(),
                        hub_version: None, hub_release_channel: None,
                        hub_capabilities: Some(capabilities),
                    }).await;
                let frame = socket.next().await.unwrap().unwrap().into_text().unwrap();
                let value: serde_json::Value = serde_json::from_str(&frame).unwrap();
                if value["type"] == "channel_message" {
                    socket.send(tokio_tungstenite::tungstenite::Message::Text(serde_json::json!({
                        "type":"channel_message_dispatched", "requestId":value["requestId"],
                        "messageId":"notice", "channelId":"channel", "recipients":[]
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
                assert_eq!(sent["type"], "agent_parameter_control_result");
                assert_eq!(sent["pending"], "on");
            } else {
                assert_eq!(sent["type"], "channel_message");
                assert_eq!(sent["body"], "Selected fast: on for subsequent turns");
            }
        }).await.expect("parameter report negotiation must remain bounded");
    }
}

#[tokio::test]
async fn codex_native_parameters_are_observed_immediately_and_unconfirmed_values_block_work() {
    for mode in [
        "codex-native",
        "codex-native-before-response",
        "codex-native-no-change",
        "codex-native-mismatch",
        "codex-native-no-confirmation",
    ] {
        tokio::time::timeout(Duration::from_secs(15), async {
            let mut app = CodexAppSession::spawn_stdio_with_prefix_args(
                "node",
                &[harness_parameter_fixture_path(), mode.into()],
                Some(env!("CARGO_MANIFEST_DIR")),
                None,
            )
            .await
            .unwrap();
            let schema = serde_json::json!({"properties": {
                "serviceTier":{"type":["string","null"]},
                "futureSpeed":{"enum":["turbo","steady"]}, "futureQuiet":{"type":"boolean"},
                "futureCount":{"type":"integer","enum":[1,2]}
            }});
            app.install_parameter_schemas(crate::harness_parameters::CodexParameterSchemas {
                turn: schema.clone(),
                settings: schema,
                settings_update: true,
            });
            app.initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false)
                .await
                .unwrap();
            let models = app.list_models().await.unwrap();
            let parameters = app.parameters(&models, Some("model"), None);
            assert_eq!(
                parameters
                    .iter()
                    .find(|p| p.id == "fast")
                    .unwrap()
                    .current_value
                    .as_deref(),
                Some("off")
            );
            if mode == "codex-native-no-change" {
                let notice = app
                    .apply_parameter(&parameters, Some("model"), "futureSpeed", "steady")
                    .await
                    .unwrap();
                assert!(notice.contains("provider has not reported"));
                assert!(!app.settings_uncertain);
                assert!(
                    app.parameters(&models, Some("model"), None)
                        .iter()
                        .find(|p| p.id == "futureSpeed")
                        .unwrap()
                        .current_value
                        .is_none()
                );
            }
            let selected = app
                .apply_parameter(&parameters, Some("model"), "fast", "on")
                .await;
            if mode.contains("mismatch") || mode.contains("no-confirmation") {
                assert!(selected.is_err(), "{mode}");
                assert!(app.settings_uncertain);
                assert!(
                    app.parameters(&models, Some("model"), None)
                        .iter()
                        .all(|p| p.current_value.is_none() || p.id == "model")
                );
                assert!(
                    app.submit_turn(CodexTurnRequest {
                        model: Some("model"),
                        ..CodexTurnRequest::new("must not execute", &test_serialized_agent("codex"))
                    })
                    .await
                    .is_err()
                );
            } else {
                assert_eq!(selected.unwrap(), "fast: on");
                let parameters = app.parameters(&models, Some("model"), None);
                let fast = parameters.iter().find(|p| p.id == "fast").unwrap();
                assert_eq!(fast.kind, Some(protocol::HarnessParameterKind::Boolean));
                assert_eq!(fast.alias_of.as_deref(), Some("serviceTier"));
                assert_eq!(
                    parameters
                        .iter()
                        .find(|p| p.id == "serviceTier")
                        .unwrap()
                        .choices
                        .as_ref()
                        .unwrap()[0]
                        .label
                        .as_deref(),
                    Some("Fast")
                );
                assert_eq!(fast.current_value.as_deref(), Some("on"));
                assert!(
                    !app.parameter_status(fast, Some("model"))
                        .contains("pending")
                );
                assert_eq!(
                    app.apply_parameter(&parameters, Some("model"), "fast", "on")
                        .await
                        .unwrap(),
                    "fast: on"
                );
                app.apply_parameter(&parameters, Some("model"), "futureQuiet", "true")
                    .await
                    .unwrap();
                assert_eq!(
                    app.observed_parameters["futureQuiet"],
                    serde_json::json!(true)
                );
                app.apply_parameter(&parameters, Some("model"), "futureCount", "2")
                    .await
                    .unwrap();
                assert_eq!(app.observed_parameters["futureCount"], serde_json::json!(2));
                app.apply_parameter(&parameters, Some("model"), "futureSpeed", "turbo")
                    .await
                    .unwrap();
                let parameters = app.parameters(&models, Some("model"), None);
                assert_eq!(
                    parameters
                        .iter()
                        .find(|p| p.id == "futureSpeed")
                        .unwrap()
                        .current_value
                        .as_deref(),
                    Some("turbo")
                );
                app.clear_model_parameters();
                assert!(app.reset_service_tier);
                assert!(
                    app.parameters(&models, Some("model"), None)
                        .iter()
                        .find(|p| p.id == "fast")
                        .unwrap()
                        .current_value
                        .is_none()
                );
                assert_eq!(
                    app.apply_parameter(&parameters, Some("model"), "fast", "on")
                        .await
                        .unwrap(),
                    "fast: on"
                );
                assert!(!app.reset_service_tier);
                assert_eq!(
                    app.apply_parameter(&parameters, Some("model"), "fast", "off")
                        .await
                        .unwrap(),
                    "fast: off"
                );
                assert_eq!(
                    app.observed_parameters["serviceTier"],
                    serde_json::json!("default")
                );
                assert!(
                    app.parameters(&models, Some("model"), None)
                        .iter()
                        .find(|p| p.id == "serviceTier")
                        .unwrap()
                        .current_value
                        .is_none()
                );
                assert_eq!(
                    app.parameters(&models, Some("model"), None)
                        .iter()
                        .find(|p| p.id == "fast")
                        .unwrap()
                        .current_value
                        .as_deref(),
                    Some("off")
                );
            }
            app.shutdown().await;
        })
        .await
        .expect("native settings control must remain bounded");
    }
}

#[tokio::test]
async fn an_acp_restart_chooses_the_sessions_model_and_effort_again() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let cwd = Some(env!("CARGO_MANIFEST_DIR"));
        let args = [harness_parameter_fixture_path(), "acp-model-effort".to_string()];
        let mut session = AcpSession::spawn("node", &args, cwd, AcpVendorConfig::generic("cursor"))
            .await
            .unwrap();
        session.initialize(cwd, None, false, None).await.unwrap();
        assert_eq!(session.set_model("model-b").await.unwrap(), "model-b");
        assert_eq!(session.set_effort("low").await.unwrap(), "low");
        // The new process opens at the agent's defaults (model-a, high).
        super::restart_acp_app_session(&mut session, "node", &args, cwd, None, None)
            .await
            .unwrap();
        assert_eq!(session.current_model(), Some("model-b"));
        assert_eq!(session.current_effort(), Some("low"));
        session.shutdown().await;
    })
    .await
    .unwrap();
}

#[tokio::test]
async fn acp_future_parameter_uses_native_control_and_requires_authoritative_confirmation() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let mut session = AcpSession::spawn_stdio_with_prefix_args(
            "node",
            &[harness_parameter_fixture_path(), "acp".into()],
            &[],
            Some(env!("CARGO_MANIFEST_DIR")),
            AcpVendorConfig::generic("kimi"),
        )
        .await
        .unwrap();
        session
            .initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None)
            .await
            .unwrap();
        let catalog = session.presentation.parameters.as_ref().unwrap();
        let speed = catalog.iter().find(|p| p.id == "future-speed").unwrap();
        assert_eq!(
            speed.choices.as_ref().unwrap()[0].label.as_deref(),
            Some("Turbo speed")
        );
        let quiet = catalog.iter().find(|p| p.id == "quiet").unwrap();
        assert_eq!(quiet.kind, Some(protocol::HarnessParameterKind::Boolean));
        assert_eq!(quiet.category.as_deref(), Some("model_config"));
        assert_eq!(quiet.description.as_deref(), Some("Reduce chatter"));
        assert_eq!(
            catalog
                .iter()
                .find(|p| p.id == "stringSwitch")
                .unwrap()
                .kind,
            Some(protocol::HarnessParameterKind::Enum)
        );
        assert_eq!(session.set_parameter("quiet", "ON").await.unwrap(), "true");
        assert_eq!(
            session.set_parameter("quiet", "off").await.unwrap(),
            "false"
        );
        assert!(session.set_parameter("stringSwitch", "true").await.is_err());
        assert_eq!(
            session
                .set_parameter("future-speed", "turbo")
                .await
                .unwrap(),
            "turbo"
        );
        assert!(
            session
                .set_parameter("future-speed", "missing")
                .await
                .is_err()
        );
        assert!(session.set_parameter("sandbox", "off").await.is_err());
        assert!(
            session
                .set_parameter("future-speed", "unconfirmed")
                .await
                .is_err()
        );
        assert!(
            session
                .set_parameter("future-speed", "remove")
                .await
                .is_err()
        );
        assert!(session.presentation.parameters.as_ref().unwrap().is_empty());
        assert!(
            session
                .set_parameter("future-speed", "turbo")
                .await
                .is_err()
        );
        session
            .initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None)
            .await
            .unwrap();
        assert!(
            session
                .set_parameter("future-speed", "no-snapshot")
                .await
                .is_err()
        );
        assert!(session.presentation.parameters.as_ref().unwrap().is_empty());
        session.shutdown().await;
    })
    .await
    .expect("native parameter fixture must not hang");
}

#[tokio::test]
async fn codex_future_tiers_and_schema_choices_reach_turn_fields_and_withdraw_on_refresh() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let mut app = CodexAppSession::spawn_stdio_with_prefix_args(
            "node",
            &[harness_parameter_fixture_path(), "codex".into()],
            Some(env!("CARGO_MANIFEST_DIR")),
            None,
        )
        .await
        .unwrap();
        app.initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false)
            .await
            .unwrap();
        app.native_parameter_schema = serde_json::json!({ "properties": {
            "futureSpeed": { "enum": ["turbo", "steady"] }, "futureQuiet": { "type": "boolean" }
        }});
        app.schema_parameters = crate::harness_parameters::schema_parameters(&app.native_parameter_schema);
        let models = app.list_models().await.unwrap();
        let parameters = app.parameters(&models, Some("model"), None);
        app.select_parameter(&parameters, Some("model"), "fast", "on")
            .unwrap();
        app.select_parameter(&parameters, Some("model"), "futureSpeed", "turbo")
            .unwrap();
        app.select_parameter(&parameters, Some("model"), "futureQuiet", "true").unwrap();
        assert!(
            app.select_parameter(&parameters, Some("model"), "approvalPolicy", "never")
                .is_err()
        );
        let agent = test_serialized_agent("codex");
        let turn = app
            .submit_turn(CodexTurnRequest {
                model: Some("model"),
                ..CodexTurnRequest::new("work", &agent)
            })
            .await
            .unwrap();
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&turn.local_output).unwrap(),
            serde_json::json!({ "serviceTier": "future-priority", "futureSpeed": "turbo", "futureQuiet": true })
        );
        app.clear_model_parameters();
        assert!(app.reset_service_tier);
        let reset = app.submit_turn(CodexTurnRequest {
            model: Some("model"),
            ..CodexTurnRequest::new("work after model switch", &agent)
        }).await.unwrap();
        assert_eq!(serde_json::from_str::<serde_json::Value>(&reset.local_output).unwrap(),
            serde_json::json!({ "serviceTier": null, "futureSpeed": "turbo", "futureQuiet": true }));
        assert!(!app.reset_service_tier);
        app.select_parameter(&parameters, Some("model"), "fast", "off")
            .unwrap();
        assert!(app.selected_parameters["serviceTier"].is_null());
        app.select_parameter(&parameters, Some("model"), "fast", "on").unwrap();
        let refreshed = app.list_models().await.unwrap();
        let parameters = app.parameters(&refreshed, Some("model"), None);
        assert!(
            !parameters
                .iter()
                .any(|p| p.id == "fast" || p.id == "serviceTier")
        );
        assert!(
            app.select_parameter(&parameters, Some("model"), "fast", "on")
                .is_err()
        );
        assert!(
            app.submit_turn(CodexTurnRequest {
                model: Some("model"),
                ..CodexTurnRequest::new("must not reach native turn", &agent)
            })
            .await
            .is_err()
        );
        app.shutdown().await;
    })
    .await
    .expect("native parameter fixture must not hang");
}

#[test]
fn claude_parameters_require_native_observation_and_survive_process_recovery() {
    // Model/effort controls write the ambient Run status. Serialize the entire
    // session against tests that temporarily point it at their own status file.
    let _guard = test_process_env_lock();
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(claude_parameters_with_process_recovery());
}

#[test]
fn claude_ultracode_requires_a_builtin_declaration_and_keeps_model_limits() {
    for (commands, declared) in [
        (serde_json::json!([]), false),
        (
            serde_json::json!([{"name":"effort", "builtin":false,
            "argumentHint":"<low|ultracode>"}]),
            false,
        ),
        (
            serde_json::json!([{"name":"other", "builtin":true,
            "argumentHint":"<low|ultracode>"}]),
            false,
        ),
        (
            serde_json::json!([{"name":"effort", "builtin":true,
            "argumentHint":"<low|ultracode-preview>"}]),
            false,
        ),
        (
            serde_json::json!([{"name":"effort", "builtin":true,
            "argumentHint":"<low|ultracode [on|off]|future-workflow [on|off]>"}]),
            true,
        ),
    ] {
        let facts = crate::claude_parameters::initialize_facts(
            &serde_json::json!({
                "commands": commands,
                "models": [
                    {"value":"default", "supportedEffortLevels":["low", "future-effort"]},
                    {"value":"plain"},
                    {"value":"empty", "supportedEffortLevels":[]},
                    {"value":"native", "supportedEffortLevels":["high", "ultracode"]}
                ]
            }),
            None,
        );
        let models = facts.models.unwrap();
        let efforts = models[0].supported_reasoning_efforts.as_ref().unwrap();
        assert_eq!(efforts[0].reasoning_effort, "low");
        assert_eq!(efforts[1].reasoning_effort, "future-effort");
        assert_eq!(
            efforts
                .iter()
                .filter(|e| e.reasoning_effort == "ultracode")
                .count(),
            usize::from(declared),
            "{commands}"
        );
        assert_eq!(efforts.iter().any(|e| e.reasoning_effort == "future-workflow"), declared);
        assert!(models[1].supported_reasoning_efforts.is_none());
        assert!(models[2].supported_reasoning_efforts.is_none());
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
}

async fn claude_parameters_with_process_recovery() {
    for mode in ["enabled", "blocked", "cooldown"] {
        let blocked = mode == "blocked";
        tokio::time::timeout(Duration::from_secs(15), async {
            let agent = test_serialized_agent("claude");
            let relay = Arc::new(AgentInstanceConnectionClient::new(
                "ws://127.0.0.1:9/ws".into(),
                "token".into(),
                agent.name.clone(),
                "claude_code".into(),
                None,
            ));
            let script = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("tests/fixtures/mock-claude-parameters.mjs");
            let mut args = vec![script.to_string_lossy().into_owned()];
            if mode != "enabled" {
                args.push(mode.into());
            }
            let mut session = ClaudeStreamSession::new(
                "node",
                &args,
                Some(env!("CARGO_MANIFEST_DIR")),
                None,
                false,
                relay,
                agent,
                None,
            );
            assert!(session.presentation().models.is_empty());
            assert!(
                session.presentation().snapshot(None).models.is_none(),
                "unobserved Claude catalog must be omitted rather than sent as an empty withdrawal"
            );
            let startup = session.presentation().commands.unwrap_or_default();
            assert!(startup.iter().all(|command| command.mode.as_deref() != Some("passthrough")),
                "startup must not manufacture native commands: {startup:?}");
            assert!(session.select_effort("ultracode").await.is_err());
            session.discover_parameters().await.unwrap();
            assert!(
                session
                    .presentation()
                    .snapshot(None)
                    .models
                    .as_ref()
                    .is_some_and(|models| !models.is_empty()),
                "observed Claude catalog must be published once initialize answers"
            );
            session.select_effort("future-effort").await.unwrap();
            assert!(session.presentation().parameters.iter().any(|p| p.id == "effort"
                && p.options.contains(&"ultracode".into())
                && p.options.contains(&"future-workflow".into())
                && !p.options.contains(&"auto".into())));
            session.select_effort("ultracode").await.unwrap();
            assert_eq!(session.presentation().current_effort.as_deref(), Some("ultracode"));
            assert!(
                session
                    .presentation()
                    .parameters
                    .iter()
                    .any(|p| p.id == "outputStyle" && p.options.contains(&"future-style".into()))
            );
            assert!(session.select_parameter("autoApprove", "on").await.is_err());
            assert!(
                session
                    .select_parameter("outputStyle", "invented")
                    .await
                    .is_err()
            );
            let fast = session.select_parameter("fast", "on").await;
            if blocked {
                assert!(fast.unwrap_err().contains("extra_usage_disabled"));
                let style_error = session
                    .select_parameter("outputStyle", "remove")
                    .await
                    .unwrap_err();
                assert!(
                    style_error.contains("outputStyle")
                        && !style_error.contains("extra_usage_disabled")
                );
            } else {
                let applied = fast.unwrap();
                if mode == "cooldown" {
                    assert!(applied.contains("cooldown"));
                }
                session
                    .select_parameter("outputStyle", "future-style")
                    .await
                    .unwrap();
                session.shutdown().await;
                session.discover_parameters().await.unwrap();
                assert_eq!(session.presentation().current_effort.as_deref(), Some("ultracode"));
                let observed = session.presentation().parameters;
                assert!(
                    observed
                        .iter()
                        .any(|p| p.id == "fast" && p.current_value.as_deref() == Some("on"))
                );
                assert!(
                    observed.iter().any(|p| p.id == "outputStyle"
                        && p.current_value.as_deref() == Some("future-style"))
                );
                session.switch_model("slow-model").await.unwrap();
                session.switch_model("native-model").await.unwrap();
                assert!(
                    session
                        .presentation()
                        .parameters
                        .iter()
                        .any(|p| p.id == "fast" && p.current_value.as_deref() == Some("off"))
                );
                assert!(
                    session
                        .select_parameter("outputStyle", "remove")
                        .await
                        .is_err()
                );
            }
            session.shutdown().await;
        })
        .await
        .expect("Claude parameter control must remain bounded");
    }
}
