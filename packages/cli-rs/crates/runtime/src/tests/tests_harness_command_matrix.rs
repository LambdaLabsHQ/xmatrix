#[derive(Debug, Clone, PartialEq, Eq)]
enum MatrixRoute {
    Control,
    Runtime,
    Native(&'static str),
    Prompt,
    Documented,
}

const CONTROL_BACKENDS: &[&str] = &["codex-app", "claude-print", "grok-acp", "acp"];

fn matrix_adapter(
    preset: &xmatrix_cli_agent::AgentPreset,
) -> Option<super::agent_presentation::BuiltinAgentPresentationAdapter> {
    match preset.backend.as_str() {
        "codex-app" => {
            Some(super::agent_presentation::agent_presentation_adapter_for_runtime("codex"))
        }
        "claude-print" => {
            Some(super::agent_presentation::agent_presentation_adapter_for_runtime("claude"))
        }
        "grok-acp" => Some(super::AcpVendorConfig::grok().presentation_adapter),
        "acp" => Some(super::AcpVendorConfig::generic(&preset.runtime).presentation_adapter),
        "pty" => None,
        other => panic!("backend {other} has no row in the harness command matrix"),
    }
}

fn matrix_route(
    backend: &str,
    command: &protocol::AgentInstanceCommand,
    live: &std::collections::HashSet<String>,
) -> Result<MatrixRoute, String> {
    let token = command.token.to_ascii_lowercase();
    if matches!(
        command.argument_source.as_deref(),
        Some("agent-models" | "agent-efforts")
    ) {
        return if CONTROL_BACKENDS.contains(&backend) {
            Ok(MatrixRoute::Control)
        } else {
            Err(format!("{backend} cannot answer a {token} switch"))
        };
    }
    let intercepts_goal = matches!(backend, "codex-app" | "claude-print" | "grok-acp")
        || (backend == "acp" && live.contains("/goal"));
    if intercepts_goal && super::parse_goal_command(&token).is_some()
        || crate::harness_parameters::command(&token).is_some()
    {
        return Ok(MatrixRoute::Runtime);
    }
    if command.mode.as_deref() == Some("typed") {
        return Err(format!(
            "{backend} {token} is typed but nothing intercepts it"
        ));
    }
    match backend {
        "codex-app" => super::parse_codex_native_turn(&token)
            .map(|n| MatrixRoute::Native(n.request("thread").0))
            .ok_or_else(|| format!("Codex would receive {token} as prose")),
        "claude-print" if live.contains(&token) => Ok(MatrixRoute::Prompt),
        "claude-print" => Err(format!("Claude did not report {token}")),
        _ if live.contains(&token) => Ok(MatrixRoute::Prompt),
        _ => Ok(MatrixRoute::Documented),
    }
}

#[test]
fn harness_command_matrix_native_turns_and_live_acp_captures() {
    use super::agent_presentation::{AgentPresentationAdapter, AgentPresentationFacts};
    let model = protocol::AgentModelInfo {
        id: "model-a".into(),
        model: "model-a".into(),
        display_name: None,
        description: None,
        hidden: None,
        is_default: None,
        default_reasoning_effort: Some("high".into()),
        supported_reasoning_efforts: Some(vec![protocol::AgentModelReasoningEffort {
            reasoning_effort: "high".into(),
            description: None,
        }]),
        input_modalities: None,
        supports_personality: None,
        upgrade: None,
        quota_scopes: None,
    };

    // 1. Every registered harness routes every offered command.
    for preset in xmatrix_cli_agent::agent_presets() {
        let Some(adapter) = matrix_adapter(preset) else {
            assert_eq!(preset.id, "custom");
            continue;
        };
        let backend = preset.backend.as_str();
        let reported = ["/best-of-n".to_string()];
        let overlay: Vec<String> = if backend == "claude-print" {
            [
                "compact", "context", "clear", "usage", "model", "effort", "goal",
            ]
            .map(String::from)
            .to_vec()
        } else {
            Vec::new()
        };
        let facts = AgentPresentationFacts {
            models: vec![model.clone()],
            models_reported: true,
            model: Some("model-a".into()),
            commands: if matches!(backend, "acp" | "grok-acp") {
                reported
                    .iter()
                    .map(|t| protocol::AgentInstanceCommand {
                        token: t.clone(),
                        label: t.clone(),
                        description: None,
                        mode: Some("passthrough".into()),
                        argument_source: None,
                        freeform: None,
                    })
                    .collect()
            } else {
                Vec::new()
            },
            ..Default::default()
        };
        let live: std::collections::HashSet<String> = reported
            .iter()
            .filter(|_| matches!(backend, "acp" | "grok-acp"))
            .cloned()
            .chain(overlay.iter().map(|n| format!("/{n}")))
            .collect();
        let commands = adapter
            .present(&facts, &overlay)
            .commands
            .unwrap_or_default();
        for control in ["/model", "/effort"] {
            assert!(
                commands.iter().any(|c| c.token == control),
                "{} missing {control}",
                preset.id
            );
        }
        for cmd in &commands {
            matrix_route(backend, cmd, &live).unwrap_or_else(|e| panic!("{}: {e}", preset.id));
        }
    }

    // 2. Codex native turns, Claude reported-only overlay, and ACP live replacement.
    assert_eq!(
        super::parse_codex_native_turn("/compact")
            .unwrap()
            .request("t"),
        (
            "thread/compact/start",
            serde_json::json!({ "threadId": "t" })
        )
    );
    let (m, p) = super::parse_codex_native_turn("/review")
        .unwrap()
        .request("t");
    assert_eq!(
        (m, &p["target"]),
        (
            "review/start",
            &serde_json::json!({ "type": "uncommittedChanges" })
        )
    );
    assert_eq!(
        super::parse_codex_native_turn("/review focus on auth")
            .unwrap()
            .request("t")
            .1["target"],
        serde_json::json!({ "type": "custom", "instructions": "focus on auth" })
    );
    assert!(
        super::parse_codex_native_turn("/reviewer").is_none()
            && super::parse_codex_native_turn("/status").is_none()
    );

    let claude = super::agent_presentation::agent_presentation_adapter_for_runtime("claude");
    let tokens = |ov: &[&str]| -> Vec<String> {
        let ov: Vec<String> = ov.iter().map(|s| s.to_string()).collect();
        claude
            .present(&AgentPresentationFacts::default(), &ov)
            .commands
            .unwrap_or_default()
            .into_iter()
            .map(|c| c.token)
            .collect()
    };
    let live = tokens(&["compact", "my-skill"]);
    assert!(
        live.contains(&"/compact".into())
            && live.contains(&"/my-skill".into())
            && live.contains(&"/goal".into())
            && !live.contains(&"/context".into())
    );
    assert!(!tokens(&[]).contains(&"/context".into()));

    for rt in ["grok", "kimi", "cursor"] {
        let adapter = super::agent_presentation::agent_presentation_adapter_for_acp_runtime(rt);
        let mut facts = AgentPresentationFacts::default();
        assert!(
            adapter
                .present(&facts, &[])
                .commands
                .unwrap_or_default()
                .iter()
                .all(|c| c.mode.as_deref() != Some("passthrough"))
        );
        adapter.observe_acp(&serde_json::json!({"availableCommands":[{"name":"future-command","description":"Native"}]}), &mut facts);
        let pt: Vec<_> = adapter
            .present(&facts, &[])
            .commands
            .unwrap_or_default()
            .into_iter()
            .filter(|c| c.mode.as_deref() == Some("passthrough"))
            .map(|c| c.token)
            .collect();
        assert_eq!(pt, ["/future-command"], "{rt}");
        adapter.observe_acp(&serde_json::json!({"availableCommands":[]}), &mut facts);
        assert!(
            adapter
                .present(&facts, &[])
                .commands
                .unwrap()
                .iter()
                .all(|c| c.mode.as_deref() != Some("passthrough"))
        );
    }

    // 3. Real captured ACP sessions route every offered command.
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/acp-live");
    let mut seen = 0;
    for entry in std::fs::read_dir(&dir).unwrap() {
        let path = entry.unwrap().path();
        let harness = path.file_stem().unwrap().to_string_lossy().to_string();
        let capture: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        let preset = xmatrix_cli_agent::agent_presets()
            .iter()
            .find(|p| p.id == harness)
            .unwrap();
        let adapter = matrix_adapter(preset).unwrap();
        let mut facts = AgentPresentationFacts::default();
        adapter.observe_acp(&capture["session/new"], &mut facts);
        adapter.observe_acp(&capture["session/update"], &mut facts);
        let live: std::collections::HashSet<String> = facts
            .commands
            .iter()
            .map(|c| c.token.to_ascii_lowercase())
            .collect();
        let commands = adapter.present(&facts, &[]).commands.unwrap_or_default();
        assert!(commands.iter().any(|c| c.token == "/model"), "{harness}");
        for cmd in &commands {
            assert_ne!(
                matrix_route(&preset.backend, cmd, &live).unwrap(),
                MatrixRoute::Documented,
                "{harness} {}",
                cmd.token
            );
        }
        for tok in &live {
            assert!(
                commands.iter().any(|c| &c.token == tok),
                "{harness} hid {tok}"
            );
        }
        seen += 1;
    }
    assert!(seen > 0);
}
