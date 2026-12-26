fn goal_runtime_fixture_path() -> String {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/mock-goal-runtime.mjs")
        .to_string_lossy()
        .into_owned()
}

fn require_node_fixture_runtime() {
    let node = std::process::Command::new("node")
        .arg("--version")
        .output()
        .expect("Node.js is required by the workspace test toolchain");
    assert!(node.status.success(), "Node.js must be runnable");
}

fn steering_channel_message_event(
    message_id: &str,
    channel_id: &str,
    body: &str,
) -> AgentInstanceConnectionEvent {
    channel_live_event(
        test_channel_message(message_id, channel_id, body),
        Some(true),
        Some(true),
    )
}

async fn initialized_codex_fixture(mode: &str) -> CodexAppSession {
    let cwd = env!("CARGO_MANIFEST_DIR");
    let mut session = CodexAppSession::spawn_stdio_with_prefix_args(
        "node",
        &[goal_runtime_fixture_path(), mode.to_string()],
        Some(cwd),
        None,
    )
    .await
    .expect("spawn Codex fixture");
    session
        .initialize(Some(cwd), None, false)
        .await
        .expect("initialize Codex fixture");
    session
}

async fn submit_old_codex_test_turn(
    codex: &mut CodexAppSession,
    events: &mut tokio::sync::mpsc::UnboundedReceiver<AgentInstanceConnectionEvent>,
    pending: &mut VecDeque<AgentInstanceConnectionEvent>,
    agent: &SerializedAgent,
) -> super::InterruptibleCodexTurn {
    super::submit_codex_turn_interruptible(
        codex,
        events,
        pending,
        CodexTurnRequest {
            trace_channel_id: Some("chan-a"),
            interrupt_history_replay: true,
            ..CodexTurnRequest::new("old turn", agent)
        },
    )
    .await
}

async fn run_codex_fixture<F, Fut>(mode: &str, timeout_secs: u64, timeout_msg: &str, f: F)
where
    F: FnOnce(CodexAppSession) -> Fut,
    Fut: std::future::Future<Output = CodexAppSession>,
{
    tokio::time::timeout(Duration::from_secs(timeout_secs), async {
        let codex = initialized_codex_fixture(mode).await;
        let mut codex = f(codex).await;
        codex.shutdown().await;
    })
    .await
    .expect(timeout_msg);
}

async fn spawn_generic_acp_fixture(mode: &str, tool: &str) -> AcpSession {
    AcpSession::spawn_stdio_with_prefix_args(
        "node",
        &[goal_runtime_fixture_path(), mode.to_string()],
        &[],
        Some(env!("CARGO_MANIFEST_DIR")),
        AcpVendorConfig::generic(tool),
    )
    .await
    .expect("spawn generic ACP fixture")
}

async fn submit_acp_text_turn(
    session: &mut AcpSession,
    prompt: &str,
    goal_command: Option<&GoalCommand>,
    agent: &SerializedAgent,
) -> super::CodexTurnResult {
    session
        .submit_turn(
            prompt,
            vec![serde_json::json!({"type":"text","text":prompt})],
            None,
            goal_command,
            agent,
            None,
            None,
            None,
        )
        .await
        .expect("ACP fixture turn")
}

async fn submit_claude_text_turn(
    claude: &mut ClaudeStreamSession,
    prompt: &str,
) -> crate::runtime_claude_stream_session::ClaudeStreamOutcome {
    claude
        .submit_turn(
            prompt,
            vec![serde_json::json!({"type":"text","text":prompt})],
            "fixture-channel",
        )
        .await
}

async fn open_generic_acp_fixture_result(
    mode: &str,
    tool: &str,
    timeout_msg: &str,
) -> xmatrix_cli_core::error::Result<super::AgentPresentationSnapshot> {
    require_node_fixture_runtime();
    let mut session = spawn_generic_acp_fixture(mode, tool).await;
    let opened = tokio::time::timeout(
        Duration::from_secs(10),
        session.initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None),
    )
    .await
    .expect(timeout_msg);
    session.shutdown().await;
    opened
}

fn replacement_ready_marker(
    pid: u32,
    version: &str,
    ready_at: Option<u64>,
) -> DaemonRunStatusMarker {
    DaemonRunStatusMarker {
        phase: "turn_running".into(),
        pid,
        updated_at_millis: 1_000,
        wrapper_version: Some(version.into()),
        wrapper_ready_at_millis: ready_at,
        ..test_daemon_status_marker()
    }
}

fn write_foreign_status_marker(path: &Path, mut marker: DaemonRunStatusMarker) {
    marker.pid = marker.pid.saturating_add(1);
    fs::write(path, serde_json::to_vec(&marker).unwrap()).unwrap();
}

fn orphan_terminal_status_fixture(
    phase: &str,
    completed: bool,
) -> (TempDir, PathBuf, DaemonRunStatusMarker) {
    let dir = TempDir::new("orphan-terminal");
    super::set_daemon_private_dir_permissions(&dir);
    let run_id = "channel:instance#execution";
    let label = super::daemon_run_file_label(Some(run_id), None, "codex");
    let status_path = dir.join(format!("{label}.status.json"));
    let marker = DaemonRunStatusMarker {
        phase: phase.into(),
        completed,
        delivered: completed,
        pid: i32::MAX as u32,
        updated_at_millis: super::unix_millis_now(),
        ..test_daemon_status_marker()
    };
    assert!(persist_daemon_run_status_marker(&status_path, &marker));
    assert!(super::persist_daemon_run_sidecar(
        &super::PersistedDaemonRun {
            pid: marker.pid,
            run_id: Some(run_id.into()),
            execution_key: Some("exact-execution-key".into()),
            status_file_path: Some(status_path.clone()),
            ..test_empty_persisted_daemon_run()
        }
    ));
    (dir, status_path, marker)
}

fn daemon_test_spawn_request() -> super::DaemonSpawnRequest {
    super::DaemonSpawnRequest {
        registration: None,
        launch_id: None,
        request_id: "request-a".into(),
        space_id: "space-a".into(),
        run_id: Some("run-a".into()),
        instance_id: Some("instance-a".into()),
        launcher_id: None,
        materializer_id: None,
        execution_key: Some("exec-a".into()),
        workspace: protocol::DaemonSpawnWorkspace {
            managed_key: None,
            location: protocol::WorkspaceLocation {
                owner_user_id: "owner-a".into(),
                machine_id: "machine-a".into(),
                hostname: None,
                canonical_cwd: "C:/workspace-a".into(),
                display_name: "workspace-a".into(),
                repo_root: None,
                git_remote: None,
                git_branch: None,
            },
            runtimes_seen: vec![],
            bound_channel_ids: vec![],
            visibility: "private".into(),
            created_at: "1".into(),
            updated_at: "1".into(),
            last_seen_at: "1".into(),
            metadata: None,
        },
        management_space_id: None,
        channel_id: "channel-a".into(),
        runtime: "codex".into(),
        runtime_args: vec![],
        agent_backend: None,
        agent_preset_id: None,
        harness: None,
        agent_acp_args: vec![],
        access: None,
        agent_name: "codex-a".into(),
        identity_id: None,
        role_initial_prompt: None,
        bootstrap_prompts: None,
        working_mode: None,
        space_rules_page_id: None,
        connected_apps: Vec::new(),
        resume: false,
        resume_instance_id: None,
        resume_session_key: Some("session-a".into()),
        repo_identity: None,
        repo_key_id: None,
        slot_id: None,
        resume_worktree_bootstrap: false,
        handoff_transfer: false,
        handoff_source_instance_id: None,
        handoff_source_resume_session_key: None,
        handoff_context: None,
        handoff_package: None,
        goal: None,
        run_worktree: false,
        remote_repo: None,
        source_message_id: Some("message-a".into()),
        initial_message_source: None,
        initial_message_author_kind: None,
        requested_model: None,
        checkout_repo: None,
        preferred_model: None,
        requested_effort: None,
        requested_parameters: None,
        prompt: "test".into(),
        attachments: None,
        relay_lease: None,
        inline_launch_context: None,
    }
}

#[cfg(unix)]
struct LiveSleepChild(std::process::Child);

#[cfg(unix)]
impl LiveSleepChild {
    fn spawn() -> Self {
        Self(
            std::process::Command::new("sh")
                .args(["-c", "sleep 30"])
                .spawn()
                .expect("spawn live child"),
        )
    }
    fn pid(&self) -> u32 {
        self.0.id()
    }
}

#[cfg(unix)]
impl Drop for LiveSleepChild {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

#[test]
fn daemon_admission_labels_and_codex_event_trace_invariants() {
    // Admission confirmation & execution adapter env override.
    assert!(!super::daemon_command_requires_final_remote_confirmation(
        true,
        super::DaemonSpawnDelivery::Socket
    ));
    assert!(super::daemon_command_requires_final_remote_confirmation(
        false,
        super::DaemonSpawnDelivery::Socket
    ));
    assert!(super::daemon_command_requires_final_remote_confirmation(
        true,
        super::DaemonSpawnDelivery::HttpFallback
    ));

    let local = super::apply_authoritative_agent_execution_env(
        std::collections::BTreeMap::from([
            ("XMATRIX_AGENT_BACKEND".into(), "pty".into()),
            ("XMATRIX_AGENT_PRESET_ID".into(), "old".into()),
            ("XMATRIX_ACP_ARGS".into(), "[\"old\"]".into()),
            ("PROVIDER_SECRET".into(), "kept-local".into()),
        ]),
        Some("acp"),
        Some("custom"),
        &["acp".into()],
    )
    .unwrap();
    assert_eq!(local["XMATRIX_AGENT_BACKEND"], "acp");
    assert_eq!(local["XMATRIX_AGENT_PRESET_ID"], "custom");
    assert_eq!(local["XMATRIX_ACP_ARGS"], "[\"acp\"]");
    assert_eq!(local["PROVIDER_SECRET"], "kept-local");
    assert!(
        super::apply_authoritative_agent_execution_env(
            std::collections::BTreeMap::new(),
            Some("pty"),
            None,
            &["acp".into()]
        )
        .is_err()
    );

    // Daemon run file labels: distinct for long runs, bounded, hash sanitization collisions.
    let shared = "run:management:agent-focus-refresh:run:summon:1d948c910961f3263df970291835a1692aa20208fb63624cf659a4af9168c969:";
    let l1 = super::daemon_run_file_label(
        Some(&format!(
            "{shared}a2502715-5edb-427b-a57f-334210b2d26b:agent"
        )),
        None,
        "grok",
    );
    let l2 = super::daemon_run_file_label(
        Some(&format!(
            "{shared}64a50749-b559-4a59-990c-f9656aeacbe2:agent"
        )),
        None,
        "grok",
    );
    assert!(l1 != l2 && l1.len() <= 96 && l2.len() <= 96);
    assert_eq!(
        l1,
        super::daemon_run_file_label(
            Some(&format!(
                "{shared}a2502715-5edb-427b-a57f-334210b2d26b:agent"
            )),
            None,
            "grok"
        )
    );
    let colon = super::daemon_run_file_label(Some("run:a:b"), None, "codex");
    let slash = super::daemon_run_file_label(Some("run:a/b"), None, "codex");
    let safe = super::daemon_run_file_label(Some("run-a-b"), None, "codex");
    assert!(colon != slash && colon != safe && slash != safe && safe == "run-a-b");

    // Current app-server thread items & deltas.
    for (item_type, item) in [
        (
            "commandExecution",
            serde_json::json!({"id":"cmd-1","type":"commandExecution","status":"inProgress","command":"git status","cwd":"/w","exitCode":0}),
        ),
        (
            "fileChange",
            serde_json::json!({"id":"file-1","type":"fileChange","status":"completed","changes":[{"path":"a.rs","kind":"update"}]}),
        ),
        (
            "mcpToolCall",
            serde_json::json!({"id":"mcp-1","type":"mcpToolCall","status":"completed","server":"chrome","tool":"snap"}),
        ),
        (
            "dynamicToolCall",
            serde_json::json!({"id":"dyn-1","type":"dynamicToolCall","status":"completed","namespace":"tool_search","tool":"tool_search","success":true}),
        ),
        (
            "collabAgentToolCall",
            serde_json::json!({"id":"collab-1","type":"collabAgentToolCall","status":"completed","tool":"send_input"}),
        ),
        (
            "webSearch",
            serde_json::json!({"id":"web-1","type":"webSearch","query":"codex schema"}),
        ),
        (
            "imageView",
            serde_json::json!({"id":"iv-1","type":"imageView","path":"/tmp/a.png"}),
        ),
        (
            "imageGeneration",
            serde_json::json!({"id":"ig-1","type":"imageGeneration","status":"completed","savedPath":"/tmp/g.png"}),
        ),
    ] {
        let ev = serde_json::json!({"threadId":"thread-1","turnId":"turn-1","item":item});
        assert_codex_tool_trace("item/completed", &ev, item_type);
    }
    let cmd_delta = serde_json::json!({"threadId":"thread-1","turnId":"turn-1","itemId":"cmd-1","delta":"Exit code: 0\n"});
    let p = codex_runtime_trace_payload(
        "item/commandExecution/outputDelta",
        &cmd_delta,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (
            p["category"].as_str(),
            p["status"].as_str(),
            p["itemId"].as_str(),
            p["details"]["delta"].as_str()
        ),
        (
            Some("tool"),
            Some("delta"),
            Some("cmd-1"),
            Some("Exit code: 0\n")
        )
    );
    assert!(should_publish_codex_runtime_trace(
        "item/commandExecution/outputDelta",
        &cmd_delta
    ));
    let patch_p = codex_runtime_trace_payload(
        "item/fileChange/patchUpdated",
        &serde_json::json!({"itemId":"file-1","changes":[{"path":"a.rs"}]}),
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(patch_p["details"]["changes"][0]["path"], "a.rs");
    let mcp_p = codex_runtime_trace_payload(
        "item/mcpToolCall/progress",
        &serde_json::json!({"itemId":"mcp-1","message":"calling tool"}),
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(mcp_p["details"]["message"], "calling tool");

    // Assistant message omission, future unknown items, redaction & truncation.
    let asst = serde_json::json!({"item":{"id":"msg-1","type":"message","role":"assistant","content":[{"type":"output_text","text":"assistant text should not render"}]}});
    assert!(!should_publish_codex_runtime_trace(
        "responseItem/completed",
        &asst
    ));
    let asst_p = codex_runtime_trace_payload(
        "rawResponseItem/completed",
        &asst,
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (
            asst_p["category"].as_str(),
            asst_p.get("rawPreview"),
            asst_p["details"].get("content")
        ),
        (Some("message"), None, None)
    );
    assert!(
        !asst_p
            .to_string()
            .contains("assistant text should not render")
    );

    let future_p = codex_runtime_trace_payload(
        "rawResponseItem/futureThing",
        &serde_json::json!({"item":{"id":"future-1","type":"future_widget","status":"warming"},"extra":"kept in preview"}),
        "thread-1",
        Some("turn-1"),
    );
    assert_eq!(
        (
            future_p["category"].as_str(),
            future_p["status"].as_str(),
            future_p["itemType"].as_str()
        ),
        (Some("item"), Some("info"), Some("future_widget"))
    );
    assert!(
        future_p["rawPreview"]
            .as_str()
            .unwrap()
            .contains("kept in preview")
    );

    let redacted = codex_runtime_trace_value(
        &serde_json::json!({"authorization":"Bearer secret","nested":{"api_key":"secret","image":"data:image/png;base64,abcdef"},"text":"x".repeat(1400)}),
        0,
    );
    assert_eq!(
        (
            redacted["authorization"].as_str(),
            redacted["nested"]["api_key"].as_str(),
            redacted["nested"]["image"].as_str()
        ),
        (
            Some("[redacted]"),
            Some("[redacted]"),
            Some("[data URL redacted: 28 chars]")
        )
    );
    assert!(redacted["text"].as_str().unwrap().contains("[truncated]"));
    assert_eq!(redact_data_urls("plain data point"), "plain data point");

    // Event scoping, thread status, resume params, queued turn detection, visible/failure output, config/catalog.
    assert!(super::codex_app_event_matches_active_turn(
        &serde_json::json!({"threadId":"t2","turnId":"turn-1"}),
        "t1",
        Some("turn-1")
    ));
    assert!(super::codex_app_event_matches_active_turn(
        &serde_json::json!({"threadId":"t2","turn":{"id":"turn-1"}}),
        "t1",
        Some("turn-1")
    ));
    assert!(!super::codex_app_event_matches_active_turn(
        &serde_json::json!({"threadId":"t1","turnId":"turn-2"}),
        "t1",
        Some("turn-1")
    ));
    assert!(super::codex_app_event_matches_active_turn(
        &serde_json::json!({"threadId":"t1"}),
        "t1",
        Some("turn-1")
    ));
    assert!(!super::codex_app_event_matches_active_turn(
        &serde_json::json!({"status":"updated"}),
        "t1",
        Some("turn-1")
    ));
    assert_eq!(
        super::codex_app_event_turn_id(&serde_json::json!({"turn":{"id":"nested"}})),
        Some("nested")
    );
    assert_eq!(
        super::codex_app_event_turn_id(
            &serde_json::json!({"turnId":"direct","turn":{"id":"nested"}})
        ),
        Some("direct")
    );
    assert_eq!(
        super::codex_thread_status_type(&serde_json::json!({"status":{"type":"idle"}})),
        Some("idle")
    );
    assert_eq!(
        super::codex_thread_response_status_type(
            &serde_json::json!({"thread":{"status":{"type":"active"}}})
        ),
        Some("active")
    );
    assert!(!super::codex_thread_should_finish_after_completion(
        &serde_json::json!({"thread":{"status":{"type":"active"}}})
    ));
    assert!(super::codex_thread_should_finish_after_completion(
        &serde_json::json!({"thread":{"status":{"type":"idle"}}})
    ));

    let res_params = super::codex_thread_resume_params("thread-377", Some("/tmp/workspace"));
    assert_eq!(
        (
            res_params["threadId"].as_str(),
            res_params["excludeTurns"].as_bool()
        ),
        (Some("thread-377"), Some(true))
    );
    assert!(res_params.get("turns").is_none() && res_params.get("includeTurns").is_none());

    let active_q = VecDeque::from([
        serde_json::json!({"method":"turn/started","params":{"threadId":"t1","turn":{"id":"rec"}}}),
        serde_json::json!({"method":"item/started","params":{"threadId":"t1","turnId":"rec"}}),
    ]);
    assert_eq!(
        super::codex_active_turn_id_from_events(&active_q, "t1").as_deref(),
        Some("rec")
    );
    let done_q = VecDeque::from([
        serde_json::json!({"method":"turn/started","params":{"threadId":"other","turn":{"id":"f"}}}),
        serde_json::json!({"method":"turn/started","params":{"threadId":"t1","turn":{"id":"c"}}}),
        serde_json::json!({"method":"turn/completed","params":{"threadId":"t1","turn":{"id":"c"}}}),
    ]);
    assert!(super::codex_active_turn_id_from_events(&done_q, "t1").is_none());

    assert!(
        codex_is_primary_output_phase(Some(codex_primary_output_phase().as_str()))
            && !codex_is_primary_output_phase(Some("commentary"))
            && codex_is_primary_output_phase(None)
    );
    assert_eq!(codex_visible_output(" primary ", " commentary "), "primary");
    assert_eq!(codex_visible_output("   ", " commentary "), "commentary");
    assert_eq!(codex_visible_output("  ", "\n\t"), "");
    let fail_out =
        codex_failure_local_output(" primary ", " progress ", "connection lost").unwrap();
    assert!(
        fail_out.contains("connection lost")
            && fail_out.contains("Last visible output")
            && fail_out.contains("primary")
            && !fail_out.contains("progress")
    );
    assert!(codex_failure_local_output(" ", "\n", "failed").is_none());
    assert!(codex_turn_error_retryable_before_start(
        "codex app-server flush failed: The pipe is being closed. (os error 232)"
    ));
    assert!(codex_turn_error_retryable_before_start(
        "codex app-server exited"
    ));
    assert!(!codex_turn_error_retryable_before_start(
        "Codex app-server connection lost after final reconnect attempt"
    ));

    assert_eq!(
        codex_config_model_from_str("model = \"gpt-5.5\"\n[profiles.fast]\nmodel = \"gpt-4.1\"\n")
            .as_deref(),
        Some("gpt-5.5")
    );
    assert_eq!(
        codex_config_model_from_str("[profiles.fast]\nmodel = \"gpt-4.1\"\n"),
        None
    );
    let models = codex_model_catalog_from_response(&serde_json::json!({
        "data": [{
            "id":"gpt-5.4","model":"gpt-5.4","displayName":"GPT-5.4","hidden":false,"isDefault":true,
            "defaultReasoningEffort":"medium","supportedReasoningEfforts":[{"reasoningEffort":"low","description":"fast"}],
            "inputModalities":["text","image"],"supportsPersonality":true,"upgrade":"gpt-5.5"
        }, {"displayName":"missing id"}]
    }));
    assert_eq!(
        (
            models.len(),
            models[0].id.as_str(),
            models[0].is_default,
            models[0].upgrade.as_deref()
        ),
        (1, "gpt-5.4", Some(true), Some("gpt-5.5"))
    );
    let start_p = codex_turn_start_params(
        "thread-1",
        vec![serde_json::json!({"type":"text","text":"continue"})],
        Some(" gpt-5.5 "),
        Some(" high "),
    );
    assert_eq!(
        (
            start_p["effort"].as_str(),
            start_p["model"].as_str(),
            start_p["threadId"].as_str()
        ),
        (Some("high"), Some("gpt-5.5"), Some("thread-1"))
    );
    assert_eq!(daemon_control_idle_wait_ms(), 2_000);
}

#[test]
fn status_markers_wake_metrics_task_execution_and_structured_failures() {
    let m = DaemonRunStatusMarker {
        phase: "turn_running".into(),
        pid: 123,
        updated_at_millis: 456,
        ..test_daemon_status_marker()
    };
    assert_eq!(
        daemon_run_exit_detail(Some(&m), Some(1)).as_deref(),
        Some("agent process exited while processing a channel turn")
    );
    assert_eq!(
        daemon_run_exit_detail(
            Some(&DaemonRunStatusMarker {
                completed: true,
                ..m
            }),
            Some(1)
        ),
        None
    );

    // Model snapshot, wrapper ready stamp, wrapper recipe, and phase rewrites.
    let dir = TempDir::new("run-status-lifecycle");
    let path = dir.join("status.json");
    write_daemon_run_status_marker_to_path(&path, "turn_running", false, None);
    assert!(refresh_daemon_run_status_heartbeat(&path));
    assert!(super::update_daemon_run_status_marker(&path, |mk| {
        mk.model = Some("gpt-5-codex".into());
        mk.wrapper_ready_at_millis = Some(7_777);
    }));
    let raw = fs::read_to_string(&path).unwrap();
    for field in [
        "\"wrapperReadyAtMillis\"",
        "\"wrapperExe\"",
        "\"wrapperArgs\"",
        "\"wrapperVersion\"",
    ] {
        assert!(raw.contains(field), "missing {field}");
    }
    write_daemon_run_status_marker_to_path(&path, "turn_completed", true, None);
    let mk = read_daemon_run_status_marker(Some(&path)).unwrap();
    assert_eq!(
        (
            mk.phase.as_str(),
            mk.completed,
            mk.delivered,
            mk.model.as_deref(),
            mk.wrapper_ready_at_millis
        ),
        (
            "turn_completed",
            true,
            false,
            Some("gpt-5-codex"),
            Some(7_777)
        )
    );
    assert_eq!(
        mk.wrapper_version.as_deref(),
        Some(xmatrix_cli_core::version::current())
    );
    assert!(mk.wrapper_exe.is_some());

    // Heartbeat preserves fields and updates pid + timestamp.
    let hb_path = dir.join("hb.status.json");
    let old_mk = DaemonRunStatusMarker {
        phase: "turn_completed".into(),
        completed: true,
        delivered: true,
        detail: Some("message-1".into()),
        model: Some("gpt-test".into()),
        pid: 1,
        updated_at_millis: 1,
        ..test_daemon_status_marker()
    };
    assert!(persist_daemon_run_status_marker(&hb_path, &old_mk));
    assert!(refresh_daemon_run_status_heartbeat(&hb_path));
    let ref_mk = read_daemon_run_status_marker(Some(&hb_path)).unwrap();
    assert_eq!(
        (ref_mk.phase, ref_mk.detail, ref_mk.model, ref_mk.pid),
        (
            old_mk.phase,
            old_mk.detail,
            old_mk.model,
            std::process::id()
        )
    );
    assert!(ref_mk.updated_at_millis > 1);

    // Terminal phase semantics & delivery bit never alone terminal.
    for phase in ["turn_completed", "turn_failed", "wrapper_startup_failed"] {
        let p = dir.join(format!("{phase}.status.json"));
        write_daemon_run_status_marker_to_path(&p, phase, true, None);
        let mut mk = read_daemon_run_status_marker(Some(&p)).unwrap();
        assert!(mk.completed && !mk.delivered && super::daemon_run_status_is_terminal(&mk));
        mk.phase = "turn_running".into();
        mk.completed = false;
        mk.delivered = true;
        assert!(!super::daemon_run_status_is_terminal(&mk));
    }

    // Replacement wrapper readiness proof.
    for (pid, ver, ready_at, expected) in [
        (4242, "0.15.48", Some(5_010), true),
        (4242, "0.15.48", None, false),
        (4242, "0.15.48", Some(4_999), false),
        (999, "0.15.48", Some(5_010), false),
        (4242, "0.15.47", Some(5_010), false),
    ] {
        assert_eq!(
            super::replacement_wrapper_is_ready(
                &replacement_ready_marker(pid, ver, ready_at),
                4242,
                "0.15.48",
                5_000
            ),
            expected
        );
    }

    // Wake metrics sidecar + ended run log + foreign pid isolation.
    use crate::runtime_wake_metrics::{self, EndedRun, WakeObserver};
    let wake_path = dir.join("wake.status.json");
    write_daemon_run_status_marker_to_path(&wake_path, "turn_running", false, None);
    let mut obs = WakeObserver::new("claude_code".into(), true, true, Some(10_000));
    let persist_wake = |o: &WakeObserver| {
        let pid = std::process::id();
        super::update_daemon_run_status_marker(&wake_path, |mk| {
            if mk.pid == pid {
                mk.wake = Some(o.metrics().clone());
            }
        });
    };
    assert!(obs.observe_claude(&serde_json::json!({"type":"assistant"}), 12_500));
    persist_wake(&obs);
    write_daemon_run_status_marker_to_path(&wake_path, "turn_running", false, None);
    assert!(obs.observe_claude(
        &serde_json::json!({"type":"system","subtype":"compact_boundary"}),
        13_000
    ));
    assert!(obs.observe_claude(&serde_json::json!({"type":"result","usage":{"input_tokens":9,"cache_read_input_tokens":2_000}}), 14_000));
    persist_wake(&obs);
    write_daemon_run_status_marker_to_path(&wake_path, "turn_completed", true, None);
    let wake = read_daemon_run_status_marker(Some(&wake_path))
        .unwrap()
        .wake
        .unwrap();
    assert_eq!(
        (
            wake.compactions,
            wake.first_turn.as_ref().unwrap().total_input_tokens
        ),
        (Some(1), 2_009)
    );

    let metrics_file = runtime_wake_metrics::metrics_path(&dir);
    for (k, pid) in [("run:first", 1), ("run:second", 2)] {
        assert!(
            runtime_wake_metrics::append_ended_run(
                &metrics_file,
                &EndedRun {
                    registry_key: k,
                    pid,
                    resume_session_key: Some("session"),
                    end: "sleeping",
                    wake: &wake
                },
                1,
                runtime_wake_metrics::METRICS_FILE_MAX_BYTES,
            )
            .unwrap()
        );
    }
    let recs = runtime_wake_metrics::read_records(&metrics_file);
    assert_eq!(
        (
            recs[0].launch.as_str(),
            recs[1].launch.as_str(),
            recs[1].first_response_ms,
            recs[1].compactions
        ),
        ("resume", "wake", Some(2_500), Some(1))
    );
    write_foreign_status_marker(
        &wake_path,
        read_daemon_run_status_marker(Some(&wake_path)).unwrap(),
    );
    write_daemon_run_status_marker_to_path(&wake_path, "turn_running", false, None);
    assert!(
        read_daemon_run_status_marker(Some(&wake_path))
            .unwrap()
            .wake
            .is_none()
    );

    // Task execution & structured failure survive phase writes, ignore malformed fields, and respect wrapper pid.
    let task_path = dir.join("task.status.json");
    write_daemon_run_status_marker_to_path(&task_path, "runtime_ready", false, None);
    let mut tracker = super::AgentRuntimeStateTracker::new("test");
    tracker.marker_path = Some(task_path.clone());
    tracker
        .begin_message_turn(
            Some("channel"),
            Some("message"),
            1,
            vec![test_message_source("channel", "message", 1, 3, "a")],
        )
        .finish_as("completed");
    write_daemon_run_status_marker_to_path(&task_path, "turn_completed", true, None);
    let tmk = read_daemon_run_status_marker(Some(&task_path)).unwrap();
    assert_eq!(
        tmk.task_execution.as_ref().unwrap().recent_executions[0].state,
        "completed"
    );
    let req = test_daemon_request_record("task", vec![], "workspace".into(), 30);
    let mut child = test_daemon_run_child(&req, std::process::id());
    child.status_file_path = Some(task_path.clone());
    let reg = HashMap::from([("task".into(), child)]);
    let snap = serde_json::to_value(super::daemon_run_snapshot_items_from_guard(&reg)).unwrap();
    assert_eq!(
        snap[0]["taskExecution"]["recentExecutions"][0]["sources"][0]["entityVersion"],
        3
    );
    let mut mal = serde_json::to_value(&tmk).unwrap();
    mal["taskExecution"] = serde_json::json!({"execution":"malformed"});
    assert!(
        serde_json::from_value::<DaemonRunStatusMarker>(mal)
            .unwrap()
            .task_execution
            .is_none()
    );
    write_foreign_status_marker(&task_path, tmk);
    assert!(
        super::daemon_run_snapshot_items_from_guard(&reg)[0]
            .task_execution
            .is_none()
    );

    let fail_path = dir.join("fail.status.json");
    let failure = protocol::AgentOperationFailure {
        code: "agent_run_binding_mismatch".into(),
        stage: "relay.authenticate".into(),
        origin_stage: Some("authority.request".into()),
        retryable: false,
        diagnostic_id: "diag_11111111-1111-4111-8111-111111111111".into(),
    };
    super::write_daemon_run_status_marker_with_failure(
        &fail_path,
        "wrapper_startup_failed",
        true,
        None,
        Some(&failure),
    );
    let fmk = read_daemon_run_status_marker(Some(&fail_path)).unwrap();
    assert_eq!(fmk.operation_failure.as_ref(), Some(&failure));
    let mut fchild = test_daemon_run_child(&req, std::process::id());
    fchild.status_file_path = Some(fail_path.clone());
    let freg = HashMap::from([("failure".into(), fchild)]);
    assert_eq!(
        super::daemon_run_snapshot_items_from_guard(&freg)[0]
            .operation_failure
            .as_ref(),
        Some(&failure)
    );
    let mut fmal = serde_json::to_value(&fmk).unwrap();
    fmal["operationFailure"] = serde_json::json!({"code":"PRIVATE","token":"PRIVATE"});
    assert!(
        serde_json::from_value::<DaemonRunStatusMarker>(fmal)
            .unwrap()
            .operation_failure
            .is_none()
    );
    write_foreign_status_marker(&fail_path, fmk);
    assert!(
        super::daemon_run_snapshot_items_from_guard(&freg)[0]
            .operation_failure
            .is_none()
    );
    write_daemon_run_status_marker_to_path(&fail_path, "relay_registered", false, None);
    assert!(
        read_daemon_run_status_marker(Some(&fail_path))
            .unwrap()
            .operation_failure
            .is_none()
    );
}

#[tokio::test]
async fn daemon_child_exit_rehydrate_and_sidecar_recovery() {
    // 1. Finished child stays registered until reported.
    #[cfg(windows)]
    let child = std::process::Command::new("cmd.exe")
        .args(["/D", "/C", "exit", "0"])
        .spawn()
        .unwrap();
    #[cfg(not(windows))]
    let child = std::process::Command::new("sh")
        .args(["-c", "exit 0"])
        .spawn()
        .unwrap();
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let key = "run:retry-exit".to_string();
    registry.lock().await.insert(
        key.clone(),
        DaemonRunChild {
            pid: child.id(),
            child: Some(child),
            run_id: Some("retry-exit".into()),
            agent_name: Some("codex".into()),
            ..test_empty_daemon_run_child()
        },
    );
    let exits = collect_finished_test_children(
        &registry,
        Duration::from_secs(2),
        Duration::from_millis(10),
    )
    .await;
    assert_eq!(
        (exits.len(), exits[0].registry_key.as_deref()),
        (1, Some(key.as_str()))
    );
    assert!(registry.lock().await.contains_key(&key));
    remove_daemon_run_child(&registry, &key, "test_cleanup").await;
    assert!(!registry.lock().await.contains_key(&key));

    // 2. Rehydrate keeps dead wrapper registered until descendant cleanup.
    let mut dead_cmd = if cfg!(windows) {
        let mut c = std::process::Command::new("cmd");
        c.args(["/C", "exit 0"]);
        c
    } else {
        let mut c = std::process::Command::new("sh");
        c.args(["-c", "exit 0"]);
        c
    };
    let mut dead_child = dead_cmd.spawn().unwrap();
    let dead_pid = dead_child.id();
    dead_child.wait().unwrap();
    let dead_run = PersistedDaemonRun {
        pid: dead_pid,
        run_id: Some("rehydrate-dead".into()),
        agent_name: Some("codex".into()),
        ..test_empty_persisted_daemon_run()
    };
    let reg2: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    assert_eq!(
        rehydrate_daemon_run_registry_from_persisted_runs(&reg2, vec![dead_run], None, None, false)
            .await,
        1
    );
    assert!(reg2.lock().await.contains_key("run:rehydrate-dead"));
    let exits2 = collect_finished_daemon_children(&reg2).await;
    assert_eq!(
        (exits2.len(), exits2[0].registry_key.as_deref()),
        (1, Some("run:rehydrate-dead"))
    );
    assert!(reg2.lock().await.contains_key("run:rehydrate-dead"));
    remove_daemon_run_child(&reg2, "run:rehydrate-dead", "test_cleanup").await;
}

#[cfg(windows)]
#[tokio::test]
async fn finished_daemon_child_terminates_owned_job_before_reporting_exit() {
    let dir = TempDir::new("daemon-owned-job");
    let pid_file = dir.join("child.pid");
    let script = "$child = Start-Process -FilePath $env:ComSpec -ArgumentList '/d','/c','ping -n 30 127.0.0.1 > nul' -WindowStyle Hidden -PassThru; [IO.File]::WriteAllText($env:XMATRIX_TEST_CHILD_PID_FILE, [string]$child.Id); Start-Sleep -Milliseconds 250";
    let mut child = std::process::Command::new("powershell")
        .args(["-NoProfile", "-Command", script])
        .env("XMATRIX_TEST_CHILD_PID_FILE", &pid_file)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .unwrap();
    let process_tree = process_tree::guard_std_child(&mut child).unwrap();
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    let descendant = loop {
        if let Ok(v) = fs::read_to_string(&pid_file)
            && let Ok(p) = v.trim().parse::<u32>()
        {
            break p;
        }
        assert!(std::time::Instant::now() < deadline);
        tokio::time::sleep(Duration::from_millis(20)).await;
    };
    assert!(process_tree::process_alive(descendant));
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::from([(
        "run:owned-job-exit".into(),
        DaemonRunChild {
            pid: child.id(),
            child: Some(child),
            process_tree: Some(process_tree),
            run_id: Some("owned-job-exit".into()),
            agent_name: Some("codex".into()),
            ..test_empty_daemon_run_child()
        },
    )])));
    assert_eq!(
        collect_finished_test_children(
            &registry,
            Duration::from_secs(5),
            Duration::from_millis(20)
        )
        .await
        .len(),
        1
    );
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    while process_tree::process_alive(descendant) && std::time::Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    assert!(!process_tree::process_alive(descendant));
    remove_daemon_run_child(&registry, "run:owned-job-exit", "test_cleanup").await;
}

#[cfg(unix)]
#[tokio::test]
async fn unix_rehydrate_and_sidecar_recovery_verify_permissions_grants_and_heartbeat() {
    use std::os::unix::fs::PermissionsExt as _;
    let mk_run = |dir: &Path,
                  pid: u32,
                  tag: &str,
                  auth_k: Option<String>,
                  req_k: Option<String>,
                  status: Option<PathBuf>| PersistedDaemonRun {
        pid,
        cwd: Some(dir.to_path_buf()),
        run_id: Some(format!("run:{tag}")),
        execution_key: Some(format!("exec-{tag}")),
        agent_id: Some(format!("agent:{tag}")),
        agent_name: Some("codex-test".into()),
        auth_capability: auth_k,
        request_capability: req_k,
        request_context: Some(super::DaemonRequestAgentContext {
            agent_id: Some(format!("agent:{tag}")),
            agent_name: "codex-test".into(),
            space_id: format!("space:{tag}"),
            approval_channel_id: Some(format!("channel:{tag}")),
            channel_id: format!("channel:{tag}"),
            run_id: Some(format!("run:{tag}")),
            execution_key: Some(format!("exec-{tag}")),
            workspace_cwd: dir.display().to_string(),
            admitted_secrets: None,
        }),
        status_file_path: status,
        stdout_log_path: Some(dir.join(format!("run-{tag}.out.log"))),
        stderr_log_path: Some(dir.join(format!("run-{tag}.err.log"))),
        ..test_empty_persisted_daemon_run()
    };

    // 1. Rehydrate live persisted run & restore auth grant.
    let dir1 = TempDir::new("daemon-rehydrate");
    let child1 = LiveSleepChild::spawn();
    let cap_key = daemon_capability_key("rehydrate-auth-capability");
    let reg1: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let broker1 = test_daemon_auth_broker();
    let run1 = mk_run(
        &dir1,
        child1.pid(),
        "pre-restart",
        Some(cap_key.clone()),
        None,
        None,
    );
    assert_eq!(
        rehydrate_daemon_run_registry_from_persisted_runs(
            &reg1,
            vec![run1],
            Some(&broker1),
            None,
            false
        )
        .await,
        1
    );
    assert!(reg1.lock().await.contains_key("run:run:pre-restart"));
    assert!(broker1.capabilities.lock().unwrap().contains_key(&cap_key));
    assert!(
        take_daemon_agent_auth_grant(&broker1.capabilities, "rehydrate-auth-capability").is_some()
    );
    assert!(take_daemon_agent_auth_grant(&broker1.capabilities, "wrong-capability").is_none());
    let snap = super::daemon_run_snapshot_items_from_guard(&*reg1.lock().await);
    assert_eq!(
        (snap.len(), snap[0].run_id.as_deref(), snap[0].pid),
        (1, Some("run:pre-restart"), Some(child1.pid()))
    );
    remove_daemon_run_child(&reg1, "run:run:pre-restart", "test_cleanup").await;
    assert!(broker1.capabilities.lock().unwrap().is_empty());

    // 2. Sidecar recovery checks 0o700 dir permissions, restores grants idempotently, revokes on remove.
    let dir2 = TempDir::new("daemon-sidecar");
    let child2 = LiveSleepChild::spawn();
    let status2 = dir2.join("run-test-sidecar.status.json");
    assert!(persist_daemon_run_status_marker(
        &status2,
        &DaemonRunStatusMarker {
            phase: "codex_app_ready".into(),
            pid: child2.pid(),
            updated_at_millis: u64::MAX,
            ..test_daemon_status_marker()
        }
    ));
    let auth_k = daemon_capability_key("sidecar-auth");
    let req_k = daemon_capability_key("sidecar-req");
    let run2 = mk_run(
        &dir2,
        child2.pid(),
        "test-sidecar",
        Some(auth_k.clone()),
        Some(req_k.clone()),
        Some(status2),
    );
    assert!(persist_daemon_run_sidecar(&run2));
    let sidecar_path = daemon_run_sidecar_path(&run2).unwrap();
    assert_eq!(
        fs::metadata(&sidecar_path).unwrap().permissions().mode() & 0o777,
        0o600
    );
    fs::set_permissions(&dir2, fs::Permissions::from_mode(0o770)).unwrap();
    let reg2: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let auth_b = test_daemon_auth_broker();
    let req_b = test_daemon_request_broker(Vec::new());
    assert_eq!(
        recover_daemon_run_registry_from_sidecars_in_dir(
            &reg2,
            &dir2,
            Some(&auth_b),
            Some(&req_b),
            false
        )
        .await,
        0
    );
    fs::set_permissions(&dir2, fs::Permissions::from_mode(0o700)).unwrap();
    assert_eq!(
        recover_daemon_run_registry_from_sidecars_in_dir(
            &reg2,
            &dir2,
            Some(&auth_b),
            Some(&req_b),
            false
        )
        .await,
        1
    );
    assert_eq!(
        recover_daemon_run_registry_from_sidecars_in_dir(
            &reg2,
            &dir2,
            Some(&auth_b),
            Some(&req_b),
            false
        )
        .await,
        0
    );
    assert!(take_daemon_agent_auth_grant(&auth_b.capabilities, "sidecar-auth").is_some());
    assert!(
        req_b
            .agent_capabilities
            .lock()
            .unwrap()
            .contains_key(&req_k)
    );
    remove_daemon_run_child(&reg2, "run:run:test-sidecar", "test_cleanup").await;
    assert!(
        auth_b.capabilities.lock().unwrap().is_empty()
            && req_b.agent_capabilities.lock().unwrap().is_empty()
    );

    // 3. Mismatched heartbeat pid rejected.
    let dir3 = TempDir::new("daemon-sidecar-mismatch");
    fs::set_permissions(&dir3, fs::Permissions::from_mode(0o700)).unwrap();
    let child3 = LiveSleepChild::spawn();
    let status3 = dir3.join("run-test-mismatch.status.json");
    assert!(persist_daemon_run_status_marker(
        &status3,
        &DaemonRunStatusMarker {
            phase: "codex_app_ready".into(),
            pid: child3.pid().saturating_add(1),
            updated_at_millis: u64::MAX,
            ..test_daemon_status_marker()
        }
    ));
    let run3 = PersistedDaemonRun {
        pid: child3.pid(),
        cwd: Some(dir3.to_path_buf()),
        run_id: Some("run:test-mismatch".into()),
        agent_name: Some("codex-test".into()),
        status_file_path: Some(status3),
        ..test_empty_persisted_daemon_run()
    };
    assert!(persist_daemon_run_sidecar(&run3));
    let reg3: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    assert_eq!(
        recover_daemon_run_registry_from_sidecars_in_dir(&reg3, &dir3, None, None, false).await,
        0
    );
    assert!(reg3.lock().await.is_empty());
}

#[tokio::test]
async fn inline_spawn_protocols_repo_pool_authority_and_spawn_claims() {
    assert!(super::DAEMON_CAPABILITIES.contains(
        &xmatrix_cli_core::machine_daemon_connection::MACHINE_SPAWN_INLINE_AUTH_CAPABILITY
    ));
    assert!(super::DAEMON_CAPABILITIES.contains(&xmatrix_cli_core::machine_daemon_connection::MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY));

    let spawn_with = |adm, ctx| {
        serde_json::from_value::<xmatrix_cli_core::machine_daemon_connection::MachineDaemonCommand>(
            test_spawn_wire(serde_json::json!({
                "requestId": "req-inline-1", "inlineAdmission": adm, "inlineLaunchContext": ctx
            })),
        )
        .unwrap()
    };
    let valid = spawn_with(
        Some(
            serde_json::json!({"leaseUntil":"2026-12-01T00:01:00.000Z","token":"run-jwt-inline","expiresIn":3600}),
        ),
        Some(serde_json::json!({"text":"Recent channel context","throughSequence":42})),
    );
    assert_eq!(
        super::inline_spawn_admission_token(&valid).as_deref(),
        Some("run-jwt-inline")
    );
    assert!(
        super::DaemonSpawnRequest::from_command(valid)
            .unwrap()
            .inline_launch_context
            .unwrap()
            .contains("\"throughSequence\":42")
    );
    assert!(
        super::inline_spawn_admission_token(&spawn_with(
            Some(serde_json::json!({"leaseUntil":"   ","token":"t"})),
            None
        ))
        .is_none()
    );
    assert!(super::inline_spawn_admission_token(&spawn_with(None, None)).is_none());

    let oversized = serde_json::json!({ "text": "x".repeat(512) });
    assert!(super::serialize_inline_launch_context(Some(oversized.clone()), 128).is_none());
    assert!(super::serialize_inline_launch_context(Some(oversized), 1024).is_some());
    let large = super::serialize_inline_launch_context(
        Some(serde_json::json!({"text":"c".repeat(300 * 1024),"throughSequence":392})),
        super::INLINE_LAUNCH_CONTEXT_MAX_BYTES,
    )
    .unwrap();
    let aborted = super::write_inline_launch_context_file(Some(&large));
    let aborted_path = aborted.path().unwrap().to_path_buf();
    assert!(aborted_path.exists());
    drop(aborted);
    assert!(!aborted_path.exists());
    let mut handed = super::write_inline_launch_context_file(Some(&large));
    let handed_path = handed.path().unwrap().to_path_buf();
    handed.hand_off_to_child();
    drop(handed);
    assert!(handed_path.exists());
    let _ = fs::remove_file(&handed_path);

    // Repo pool authority.
    let slot = |intent: super::DaemonSpawnRequest| super::DaemonSpawnRequest {
        repo_identity: Some("github.com/acme/app".into()),
        repo_key_id: Some("b".repeat(64)),
        slot_id: Some("c".repeat(32)),
        run_worktree: true,
        remote_repo: Some("acme/app".into()),
        ..intent
    };
    assert!(!super::daemon_repo_pool_authority(&daemon_test_spawn_request()).unwrap());
    assert!(
        super::daemon_repo_pool_authority(&slot(super::DaemonSpawnRequest {
            resume: true,
            ..daemon_test_spawn_request()
        }))
        .unwrap()
    );
    assert!(
        super::daemon_repo_pool_authority(&slot(super::DaemonSpawnRequest {
            handoff_transfer: true,
            ..daemon_test_spawn_request()
        }))
        .unwrap()
    );
    assert!(super::daemon_repo_pool_authority(&slot(daemon_test_spawn_request())).is_err());
    assert!(
        super::daemon_repo_pool_authority(&super::DaemonSpawnRequest {
            slot_id: Some("c".repeat(32)),
            resume: true,
            ..daemon_test_spawn_request()
        })
        .is_err()
    );
    assert!(
        super::daemon_repo_pool_authority(&super::DaemonSpawnRequest {
            run_worktree: false,
            handoff_transfer: true,
            ..slot(daemon_test_spawn_request())
        })
        .is_err()
    );

    // Spawn claim deduplication & conflict.
    assert_eq!(
        daemon_spawn_claim_key(Some("run-a"), Some("exec-a")).as_deref(),
        Some("run:run-a")
    );
    assert_eq!(
        daemon_spawn_claim_key(None, Some("exec-a")).as_deref(),
        Some("execution:exec-a")
    );
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    let inflight: DaemonSpawnInflight = Arc::new(tokio::sync::Mutex::new(HashSet::new()));
    let intent = daemon_test_spawn_request();
    let k1 = match claim_daemon_spawn(&registry, &inflight, &intent, None, None).await {
        DaemonSpawnClaim::Claimed(Some(k)) => k,
        _ => panic!("expected Claimed"),
    };
    assert!(matches!(
        claim_daemon_spawn(&registry, &inflight, &intent, None, None).await,
        DaemonSpawnClaim::Inflight
    ));
    release_daemon_spawn_claim(&inflight, Some(k1)).await;
    let k2 = match claim_daemon_spawn(&registry, &inflight, &intent, None, None).await {
        DaemonSpawnClaim::Claimed(Some(k)) => k,
        _ => panic!("expected re-Claimed"),
    };
    release_daemon_spawn_claim(&inflight, Some(k2)).await;

    registry.lock().await.insert(
        "run:run-a".into(),
        DaemonRunChild {
            pid: std::process::id(),
            run_id: intent.run_id.clone(),
            execution_key: intent.execution_key.clone(),
            instance_id: intent.instance_id.clone(),
            resume_session_key: intent.resume_session_key.clone(),
            agent_name: Some(intent.agent_name.clone()),
            ..test_empty_daemon_run_child()
        },
    );
    for (next_instance_id, next_resume_key) in [
        (None, None),
        (intent.instance_id.clone(), intent.resume_session_key.clone()),
    ] {
        assert!(matches!(
            claim_daemon_spawn(&registry, &inflight, &intent, None, None).await,
            DaemonSpawnClaim::Existing(DaemonSpawnResultParts { ok: true, .. })
        ));
        let mut g = registry.lock().await;
        let row = g.get_mut("run:run-a").unwrap();
        row.instance_id = next_instance_id;
        row.resume_session_key = next_resume_key;
    }
    let mut conflict = intent;
    conflict.instance_id = Some("instance-conflict".into());
    assert!(matches!(
        claim_daemon_spawn(&registry, &inflight, &conflict, None, None).await,
        DaemonSpawnClaim::Conflict
    ));
}

#[tokio::test]
async fn codex_fixture_turn_ordering_errors_steering_shutdown_and_goals() {
    // 1. Simple completion / redirected / rate-limit-drop / goal-continuation fixtures.
    for (mode, expected_out) in [
        ("codex-turn-order", "fixture complete"),
        ("codex-redirected-turn", "redirected fixture complete"),
        (
            "codex-session-rate-limit-turn",
            "session rate limit fixture complete",
        ),
    ] {
        run_codex_fixture(mode, 5, mode, |mut codex| async move {
            let turn = codex
                .submit_turn(CodexTurnRequest::new(
                    "finish",
                    &test_serialized_agent(mode),
                ))
                .await
                .unwrap();
            assert!(
                !turn.failed && turn.local_output == expected_out,
                "{mode}: {:?}",
                turn.failure_detail
            );
            if mode == "codex-session-rate-limit-turn" {
                assert!(turn.usage.and_then(|u| u.quota_usages).is_none());
            }
            codex
        })
        .await;
    }

    // 2. Vendor failure survives combined bootstrap.
    run_codex_fixture("codex-turn-failure", 5, "failure", |mut codex| async move {
        let mut bootstrap = Some("bootstrap the channel".to_string());
        let prompt = super::codex_turn_with_bootstrap(&mut bootstrap, "reproduce");
        let turn = codex.submit_turn(CodexTurnRequest::new(&prompt, &test_serialized_agent("reviewer"))).await.unwrap();
        assert!(turn.failed && !turn.restart_after_turn && bootstrap.is_none());
        assert_eq!(turn.failure_detail.as_deref(), Some("Codex error: This request was blocked by our safety systems. Reason: Potentially unintended activity."));
        codex
    }).await;

    // 3. Interrupt without provider completion, rejected steer queued, accepted steer joins turn.
    run_codex_fixture(
        "codex-interrupt-no-completion",
        5,
        "interrupt",
        |mut codex| async move {
            let mut rx = test_event_after(
                Duration::from_millis(100),
                interrupting_channel_message_event("m2", "chan-a", "continue now"),
                "deliver",
            );
            let mut pending = VecDeque::new();
            let res = submit_old_codex_test_turn(
                &mut codex,
                &mut rx,
                &mut pending,
                &test_serialized_agent("codex-int"),
            )
            .await;
            assert!(matches!(res, super::InterruptibleCodexTurn::Interrupted));
            assert_pending_message_front(&pending, "m2");
            codex
        },
    )
    .await;

    run_codex_fixture(
        "codex-steer-rejected",
        5,
        "steer-rejected",
        |mut codex| async move {
            let mut rx = test_event_after(
                Duration::from_millis(100),
                steering_channel_message_event("m2", "chan-a", "also check docs"),
                "deliver",
            );
            let mut pending = VecDeque::new();
            let res = submit_old_codex_test_turn(
                &mut codex,
                &mut rx,
                &mut pending,
                &test_serialized_agent("codex-sr"),
            )
            .await;
            assert!(!matches!(res, super::InterruptibleCodexTurn::Interrupted));
            assert_pending_message_front(&pending, "m2");
            codex
        },
    )
    .await;

    run_codex_fixture("codex-steer", 5, "steer", |mut codex| async move {
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(100)).await;
            let _ = tx.send(steering_channel_message_event(
                "m2",
                "chan-a",
                "also check the docs",
            ));
            tokio::time::sleep(Duration::from_secs(10)).await;
        });
        let mut pending = VecDeque::new();
        let res = submit_old_codex_test_turn(
            &mut codex,
            &mut rx,
            &mut pending,
            &test_serialized_agent("codex-steer"),
        )
        .await;
        let super::InterruptibleCodexTurn::Completed(Ok(turn)) = res else {
            panic!("steered turn did not complete")
        };
        assert_eq!(turn.local_output, "answered the steer");
        assert!(pending.is_empty());
        codex
    })
    .await;

    // 4. Graceful & forced shutdowns.
    run_codex_fixture(
        "codex-interrupt-no-completion",
        5,
        "graceful-shutdown",
        |mut codex| async move {
            let mut rx = test_event_after(
                Duration::from_millis(100),
                AgentInstanceConnectionEvent::Server(
                    AgentInstanceServerMessage::ShutdownRequested {
                        reason: Some("reborn".into()),
                    },
                ),
                "shutdown",
            );
            let mut pending = VecDeque::new();
            let res = submit_old_codex_test_turn(
                &mut codex,
                &mut rx,
                &mut pending,
                &test_serialized_agent("codex-gs"),
            )
            .await;
            assert!(matches!(res, super::InterruptibleCodexTurn::Shutdown(r) if r == "reborn"));
            assert!(codex.active_turn.lock().unwrap().is_none());
            codex
        },
    )
    .await;

    run_codex_fixture(
        "codex-interrupt-no-ack",
        super::CODEX_SHUTDOWN_INTERRUPT_GRACE_SECS + 2,
        "forced-shutdown",
        |mut codex| async move {
            let mut rx = test_event_after(
                Duration::from_millis(100),
                AgentInstanceConnectionEvent::Server(
                    AgentInstanceServerMessage::ShutdownRequested {
                        reason: Some("stop".into()),
                    },
                ),
                "shutdown",
            );
            let mut pending = VecDeque::new();
            let started = std::time::Instant::now();
            let res = submit_old_codex_test_turn(
                &mut codex,
                &mut rx,
                &mut pending,
                &test_serialized_agent("codex-fs"),
            )
            .await;
            assert!(matches!(res, super::InterruptibleCodexTurn::Shutdown(r) if r == "stop"));
            assert!(
                started.elapsed()
                    >= Duration::from_secs(super::CODEX_SHUTDOWN_INTERRUPT_GRACE_SECS)
            );
            codex
        },
    )
    .await;

    // 5. Active goal continuation.
    run_codex_fixture(
        "codex-goal-turn-order",
        5,
        "goal-order",
        |mut codex| async move {
            let goal =
                codex_goal_status_from_get_response(&codex.set_goal("finish both").await.unwrap())
                    .unwrap();
            let turn = codex
                .submit_turn(CodexTurnRequest {
                    initial_goal: Some(&goal),
                    ..CodexTurnRequest::new("start", &test_serialized_agent("codex-go"))
                })
                .await
                .unwrap();
            assert_eq!(
                (
                    turn.local_output.as_str(),
                    turn.goal.and_then(|g| g.status).as_deref()
                ),
                ("completed goal output", Some("complete"))
            );
            codex
        },
    )
    .await;
}

#[tokio::test]
async fn provider_goal_adapters_round_trip_offline() {
    tokio::time::timeout(Duration::from_secs(20), async {
        require_node_fixture_runtime();
        let fixture = goal_runtime_fixture_path();
        let cwd = env!("CARGO_MANIFEST_DIR");
        let objective = "ship the provider-neutral goal path";
        let set_cmd = GoalCommand::Set {
            objective: objective.into(),
        };

        // Codex
        let mut codex = initialized_codex_fixture("codex").await;
        let sg =
            codex_goal_status_from_get_response(&codex.set_goal(objective).await.unwrap()).unwrap();
        assert_eq!(
            (
                sg.objective.as_deref(),
                sg.status.as_deref(),
                sg.tokens_used,
                sg.time_used_seconds,
                sg.iteration_count,
                sg.context_used,
                sg.tool_call_count
            ),
            (
                Some(objective),
                Some("active"),
                Some(512),
                Some(31),
                Some(4),
                Some(768),
                Some(3)
            )
        );
        assert_eq!(
            (sg.reason.as_deref(), sg.next_action.as_deref()),
            (Some("fixture verification"), Some("fixture next action"))
        );
        assert_eq!(
            codex_goal_status_from_get_response(&codex.pause_goal().await.unwrap())
                .unwrap()
                .status
                .as_deref(),
            Some("paused")
        );
        assert_eq!(
            codex_goal_status_from_get_response(&codex.resume_goal().await.unwrap())
                .unwrap()
                .status
                .as_deref(),
            Some("active")
        );
        codex.clear_goal().await.unwrap();
        assert!(codex_goal_status_from_get_response(&codex.get_goal().await.unwrap()).is_none());
        codex.shutdown().await;

        // Claude
        let mut ca = test_serialized_agent("claude-fixture");
        ca.agent_type = "claude_code".into();
        let relay = Arc::new(test_relay_client(
            "ws://127.0.0.1:9/ws".into(),
            &ca.name,
            &ca.agent_type,
        ));
        let mut claude = ClaudeStreamSession::new(
            "node",
            &[fixture.clone(), "claude".into()],
            Some(cwd),
            None,
            false,
            relay,
            ca,
            None,
        );
        let so =
            submit_claude_text_turn(&mut claude, &claude_goal_turn_input(&set_cmd, None)).await;
        assert!(matches!(so.status, ClaudeTurnStatus::Completed));
        let cg = claude_goal_status_from_result_text(&so.answer).unwrap();
        assert_eq!(
            (cg.objective.as_deref(), cg.status.as_deref()),
            (Some(objective), Some("active"))
        );
        let go = submit_claude_text_turn(
            &mut claude,
            &claude_goal_turn_input(&GoalCommand::Get, Some(&cg)),
        )
        .await;
        assert_eq!(
            claude_goal_status_from_result_text(&go.answer)
                .unwrap()
                .objective
                .as_deref(),
            Some(objective)
        );
        let ri = claude_goal_turn_input(&GoalCommand::Resume, Some(&cg));
        assert_eq!(
            ri,
            format!("Continue working on the current goal: {objective}")
        );
        assert!(matches!(
            submit_claude_text_turn(&mut claude, &ri).await.status,
            ClaudeTurnStatus::Completed
        ));
        let co = submit_claude_text_turn(
            &mut claude,
            &claude_goal_turn_input(&GoalCommand::Clear, Some(&cg)),
        )
        .await;
        assert_eq!(
            claude_goal_status_from_result_text(&co.answer)
                .unwrap()
                .status
                .as_deref(),
            Some("cleared")
        );
        claude.shutdown().await;

        // Grok
        let mut grok = AcpSession::spawn_stdio_with_prefix_args(
            "node",
            &[fixture, "grok".into()],
            &[],
            Some(cwd),
            AcpVendorConfig::grok(),
        )
        .await
        .unwrap();
        let pres = grok.initialize(Some(cwd), None, false, None).await.unwrap();
        assert_eq!(
            pres.models
                .as_ref()
                .and_then(|m| m.first())
                .map(|m| m.id.as_str()),
            Some("grok-fixture")
        );
        let ga = test_serialized_agent("grok-fixture");
        let gset = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&set_cmd, None),
            Some(&set_cmd),
            &ga,
        )
        .await
        .goal
        .unwrap();
        assert_eq!(
            (gset.objective.as_deref(), gset.status.as_deref()),
            (Some(objective), Some("active"))
        );
        assert_eq!(
            submit_acp_text_turn(
                &mut grok,
                &grok_goal_turn_input(&GoalCommand::Get, Some(&gset)),
                Some(&GoalCommand::Get),
                &ga
            )
            .await
            .goal
            .unwrap()
            .objective
            .as_deref(),
            Some(objective)
        );
        let gpaused = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&GoalCommand::Pause, Some(&gset)),
            Some(&GoalCommand::Pause),
            &ga,
        )
        .await
        .goal
        .unwrap();
        assert_eq!(
            (gpaused.status.as_deref(), gpaused.active),
            (Some("paused"), Some(false))
        );
        let gres = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&GoalCommand::Resume, Some(&gpaused)),
            Some(&GoalCommand::Resume),
            &ga,
        )
        .await
        .goal
        .unwrap();
        assert_eq!(
            (gres.objective.as_deref(), gres.status.as_deref()),
            (Some(objective), Some("active"))
        );
        let gclr = submit_acp_text_turn(
            &mut grok,
            &grok_goal_turn_input(&GoalCommand::Clear, Some(&gres)),
            Some(&GoalCommand::Clear),
            &ga,
        )
        .await;
        assert!(
            gclr.goal
                .as_ref()
                .is_some_and(goal_status_represents_absence)
        );
        grok.shutdown().await;
    })
    .await
    .expect("offline provider goal adapters should not hang");
}

#[tokio::test]
async fn acp_standby_warmup_and_generic_streaming_fixtures() {
    require_node_fixture_runtime();
    let cwd = Some(env!("CARGO_MANIFEST_DIR"));

    // 1. Standby claim uses warm session once, rejects failed warmup, never reuses foreign workspace/resume/rules.
    let mut app = spawn_generic_acp_fixture("acp-standby", "dsh").await;
    app.handshake().await.unwrap();
    app.warm_up_session(cwd, true).await.unwrap();
    app.open_session(cwd, None, false, None).await.unwrap();
    assert_eq!(
        submit_acp_text_turn(
            &mut app,
            "first question",
            None,
            &test_serialized_agent("dsh")
        )
        .await
        .local_output,
        "session-1 prompt 1"
    );
    app.open_session(cwd, None, false, None).await.unwrap();
    assert_eq!(app.session_id.as_deref(), Some("session-2"));
    app.shutdown().await;

    let mut failed = spawn_generic_acp_fixture("acp-quits", "dsh").await;
    failed.handshake().await.unwrap();
    assert!(failed.warm_up_session(cwd, false).await.is_err());
    failed.shutdown().await;

    let other = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests");
    for (tool, open_cwd, resume, rules) in [
        ("dsh", other.to_str(), false, None),
        ("dsh", cwd, true, None),
        ("antigravity", cwd, false, Some("Run-specific system rules")),
    ] {
        let mut s = spawn_generic_acp_fixture("acp-standby", tool).await;
        s.handshake().await.unwrap();
        s.warm_up_session(cwd, true).await.unwrap();
        s.open_session(open_cwd, None, resume, rules).await.unwrap();
        assert_eq!(s.session_id.as_deref(), Some("session-2"));
        s.shutdown().await;
    }

    // 2. Kimi generic ACP streams, auto-approves kind==allow_always, and reports usage.
    let mut kimi = spawn_generic_acp_fixture("acp", "kimi").await;
    let pres = kimi.initialize(cwd, None, false, None).await.unwrap();
    assert_eq!(
        (
            pres.model.as_deref(),
            pres.effort.as_deref(),
            pres.models.as_ref().map(Vec::len)
        ),
        (Some("kimi-fixture"), Some("high"), Some(1))
    );
    let chips = pres.status_chips.unwrap();
    for id in ["model", "effort", "mode"] {
        assert!(chips.iter().any(|c| c.id == id));
    }
    let turn = submit_acp_text_turn(
        &mut kimi,
        "write a file",
        None,
        &test_serialized_agent("kimi-fixture"),
    )
    .await;
    assert!(
        !turn.failed && turn.local_output == "fixture acp reply (perm:approve_always,auth:false)"
    );
    assert_eq!(turn.usage.as_ref().and_then(|u| u.total_tokens), Some(13));
    assert_kimi_fixture_usage(turn.usage.as_ref().unwrap());
    kimi.shutdown().await;
}

fn active_execution_source_ids(runtime_state: &AgentRuntimeStateTracker) -> Vec<String> {
    runtime_state
        .snapshot()
        .execution
        .unwrap()
        .sources
        .into_iter()
        .map(|s| s.message_id)
        .collect()
}

fn pending_channel_message_ids(pending: &VecDeque<AgentInstanceConnectionEvent>) -> Vec<String> {
    pending
        .iter()
        .filter_map(|ev| match ev {
            AgentInstanceConnectionEvent::Server(
                AgentInstanceServerMessage::ChannelMessageReceived { message, .. },
            ) => Some(message.message_id.clone()),
            _ => None,
        })
        .collect()
}

async fn run_acp_mid_turn_events(
    session: &mut AcpSession,
    agent: &SerializedAgent,
    runtime_state: &AgentRuntimeStateTracker,
    goal_cmd: Option<&crate::GoalCommand>,
    events: Vec<(Duration, AgentInstanceConnectionEvent)>,
) -> (
    crate::CodexTurnResult,
    VecDeque<AgentInstanceConnectionEvent>,
) {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    let mut pending = VecDeque::new();
    let mut images = Vec::new();
    let emitter = tokio::spawn(async move {
        for (delay, ev) in events {
            tokio::time::sleep(delay).await;
            let _ = tx.send(ev);
        }
    });
    let prompt = if goal_cmd.is_some() {
        "Stop and cancel the current goal."
    } else {
        "work on it"
    };
    let turn = crate::submit_acp_turn_interruptible(
        session,
        &mut rx,
        &mut pending,
        prompt,
        vec![crate::acp_text_block(prompt)],
        None,
        goal_cmd,
        true,
        agent,
        None,
        Some("channel-1"),
        runtime_state,
        None,
        &mut images,
    )
    .await
    .unwrap();
    emitter.await.unwrap();
    (turn, pending)
}

fn versioned_steer(id: &str, body: &str) -> AgentInstanceConnectionEvent {
    let mut m = test_channel_message(id, "channel-1", body);
    m.entity_version = Some(1);
    m.body_hash = Some("b".repeat(64));
    channel_live_event(m, Some(true), Some(true))
}

async fn run_steer_case(
    mode: &str,
    tool: &str,
    ev: AgentInstanceConnectionEvent,
) -> (
    AcpSession,
    crate::AcpInterrupter,
    Vec<String>,
    crate::CodexTurnResult,
    VecDeque<AgentInstanceConnectionEvent>,
) {
    let cwd = Some(env!("CARGO_MANIFEST_DIR"));
    let mut s = spawn_generic_acp_fixture(mode, tool).await;
    s.initialize(cwd, None, false, None).await.unwrap();
    let int = s.interrupter().unwrap();
    let rs = AgentRuntimeStateTracker::new(tool);
    let _g = rs.begin_message_turn(
        Some("channel-1"),
        Some("m1"),
        1,
        vec![test_message_source("channel-1", "m1", 1, 1, "a")],
    );
    let (turn, pending) = Box::pin(run_acp_mid_turn_events(
        &mut s,
        &test_serialized_agent(tool),
        &rs,
        None,
        vec![(Duration::from_millis(120), ev)],
    ))
    .await;
    let srcs = active_execution_source_ids(&rs);
    (s, int, srcs, turn, pending)
}

#[tokio::test]
async fn acp_mid_turn_steering_extension_acknowledgements() {
    tokio::time::timeout(Duration::from_secs(20), async {
        // Dedicated ACP steering acknowledges delivery separately from finishing
        // the prompt. A late refusal must undo the optimistic source join once.
        for (mode, tool, output, deferred, still_supported) in [
            ("acp-ext", "opencode", "joined", false, true),
            ("acp-ext-late", "custom-agent", "done", false, true),
            ("acp-ext-idle", "opencode", "done", true, true),
            ("acp-ext-rejected", "opencode", "done", true, false),
            ("acp-ext-unknown", "opencode", "done", false, false),
            ("acp-ext-no-ack", "opencode", "done", false, false),
        ] {
            let (mut s, int, srcs, turn, pending) =
                run_steer_case(mode, tool, versioned_steer("m2", "FOLLOW_UP")).await;
            assert!(!turn.failed, "{mode}: {:?}", turn.failure_detail);
            assert_eq!(turn.local_output, output, "{mode}");
            assert_eq!(int.supports_live_sync_nudge(), still_supported, "{mode}");
            assert!(!int.queues_edit_steer_until_turn_end(), "{mode}");
            let expected = if deferred { vec!["m2"] } else { vec![] };
            assert_eq!(pending_channel_message_ids(&pending), expected, "{mode}");
            let joined = if deferred {
                vec!["m1"]
            } else {
                vec!["m1", "m2"]
            };
            assert_eq!(srcs, joined, "{mode}");
            s.shutdown().await;
        }
    })
    .await
    .expect("ACP steering response must not strand the prompt");
}

#[tokio::test]
async fn acp_mid_turn_steering_goals_cancel_windows_and_retry_matrix() {
    tokio::time::timeout(Duration::from_secs(30), async {
        require_node_fixture_runtime();
        let cwd = Some(env!("CARGO_MANIFEST_DIR"));
        let local_cmd = |s: &str| AgentInstanceConnectionEvent::LocalCommand { body: s.into() };

        // 1. Direct steer join (Antigravity) & queued steer (Grok).
        for (mode, vendor, steer_prompt, expected_out) in [
            (
                "acp-steer",
                AcpVendorConfig::generic("antigravity"),
                "the code word is PINEAPPLE",
                "working;joined:PINEAPPLE",
            ),
            (
                "acp-steer-queue",
                AcpVendorConfig::grok(),
                "check PROGRESS",
                "working;primary-done;queued:PROGRESS",
            ),
        ] {
            let mut s = AcpSession::spawn_stdio_with_prefix_args(
                "node",
                &[goal_runtime_fixture_path(), mode.into()],
                &[],
                cwd,
                vendor,
            )
            .await
            .unwrap();
            s.initialize(cwd, None, false, None).await.unwrap();
            let int = s.interrupter().unwrap();
            assert!(int.can_steer());
            let ag = test_serialized_agent(mode);
            let (turn, steered) = tokio::join!(
                submit_acp_text_turn(&mut s, "work on it", None, &ag),
                async {
                    tokio::time::sleep(Duration::from_millis(120)).await;
                    int.steer_active_turn(steer_prompt).await.unwrap()
                }
            );
            assert!(
                steered && !turn.failed && turn.local_output == expected_out,
                "{mode}: {:?}",
                turn.failure_detail
            );
            s.shutdown().await;
        }

        // 2. Mid-turn goal steer, sentinel completion, redundant clear, and self-echo clear.
        for (body, expect_active, expect_status, expect_obj, expect_out) in [
            (
                "/goal ship beta.81 and verify live",
                true,
                "active",
                "ship beta.81 and verify live",
                Some("working;joined:/goal ship beta.81 and verify live"),
            ),
            (
                "/goal FINISH_NOW verify end to end",
                false,
                "complete",
                "FINISH_NOW verify end to end",
                None,
            ),
        ] {
            let mut s = spawn_generic_acp_fixture("acp-steer-goal", "antigravity").await;
            let pres = s.initialize(cwd, None, false, None).await.unwrap();
            assert!(
                s.goal_profile().is_some() && s.goal_capabilities().iter().any(|c| c == "goal.set")
            );
            assert!(
                pres.commands
                    .unwrap_or_default()
                    .iter()
                    .any(|c| c.token == "/goal")
            );
            let rs = AgentRuntimeStateTracker::for_current_run("antigravity_acp");
            let (turn, pending) = run_acp_mid_turn_events(
                &mut s,
                &test_serialized_agent("agy"),
                &rs,
                None,
                vec![(Duration::from_millis(120), local_cmd(body))],
            )
            .await;
            assert!(!turn.failed && pending.is_empty());
            if let Some(out) = expect_out {
                assert_eq!(turn.local_output, out);
            }
            let g = turn.goal.unwrap();
            assert_eq!(
                (g.active, g.status.as_deref(), g.objective.as_deref()),
                (Some(expect_active), Some(expect_status), Some(expect_obj))
            );
            assert_eq!(
                s.current_goal.as_ref().and_then(|g| g.status.as_deref()),
                Some(expect_status)
            );
            s.shutdown().await;
        }

        // Redundant `/goal clear` with no active goal is skipped.
        let mut s = spawn_generic_acp_fixture("acp-steer-goal", "antigravity").await;
        s.initialize(cwd, None, false, None).await.unwrap();
        let rs = AgentRuntimeStateTracker::for_current_run("antigravity_acp");
        let (turn, pending) = run_acp_mid_turn_events(
            &mut s,
            &test_serialized_agent("agy"),
            &rs,
            None,
            vec![
                (Duration::from_millis(80), local_cmd("/goal clear")),
                (Duration::from_millis(80), local_cmd("/goal ship fix")),
            ],
        )
        .await;
        assert!(
            !turn.failed
                && pending.is_empty()
                && turn.local_output == "working;joined:/goal ship fix"
        );
        assert_eq!(
            s.current_goal.as_ref().and_then(|g| g.objective.as_deref()),
            Some("ship fix")
        );
        s.shutdown().await;

        // Self-echo `/goal clear` during Clear turn is dropped.
        let mut s = spawn_generic_acp_fixture("acp-steer-goal", "antigravity").await;
        s.initialize(cwd, None, false, None).await.unwrap();
        s.current_goal = Some(protocol::AgentGoalStatus {
            active: Some(true),
            objective: Some("watch PR".into()),
            status: Some("active".into()),
            ..Default::default()
        });
        s.shared_goal.set_current_goal(s.current_goal.clone());
        let clear_cmd = crate::GoalCommand::Clear;
        let (turn, pending) = run_acp_mid_turn_events(
            &mut s,
            &test_serialized_agent("agy"),
            &rs,
            Some(&clear_cmd),
            vec![
                (Duration::from_millis(80), local_cmd("/goal clear")),
                (
                    Duration::from_millis(80),
                    steering_channel_message_event("msg-finish-clear", "channel-1", "DONE_PING"),
                ),
            ],
        )
        .await;
        assert!(
            !turn.failed
                && pending.is_empty()
                && turn.local_output.contains("DONE_PING")
                && !turn.local_output.contains("/goal clear")
        );
        assert!(
            s.current_goal.is_none()
                && s.shared_goal.last_turn_goal_command() == Some(crate::GoalCommand::Clear)
                && s.shared_goal.active_goal_command().is_none()
        );
        s.shutdown().await;

        // 3. Rejected steer, Cursor non-interrupt queue, and preemptive steer cancel.
        let (mut s, int, srcs, turn, pending) = run_steer_case(
            "acp-steer-rejected",
            "kimi",
            steering_channel_message_event("m2", "channel-1", "progress?"),
        )
        .await;
        assert!(
            !turn.failed
                && turn.local_output == "primary-done"
                && !int.can_steer()
                && !int.steer_active_turn("second").await.unwrap()
        );
        assert_eq!(
            (pending_channel_message_ids(&pending), srcs),
            (vec!["m2".into()], vec!["m1".into()])
        );
        s.shutdown().await;

        let (mut s, int, srcs, turn, pending) = run_steer_case(
            "acp-steer-preempt-cancel",
            "cursor-agent",
            channel_live_event(
                test_channel_message("m2", "channel-1", "follow-up"),
                Some(false),
                Some(true),
            ),
        )
        .await;
        assert!(!int.can_steer() && !turn.failed && turn.local_output == "working;primary-done");
        assert_eq!(
            (pending_channel_message_ids(&pending), srcs),
            (vec!["m2".into()], vec!["m1".into()])
        );
        s.shutdown().await;

        let (mut s, _, _, turn, pending) = run_steer_case(
            "acp-steer-preempt-cancel",
            "kimi",
            steering_channel_message_event("m2", "channel-1", "steer"),
        )
        .await;
        assert!(
            !turn.failed
                && turn.local_output == "working;preempted-steer-done"
                && pending.is_empty()
        );
        s.shutdown().await;

        // 4. Cancel-race second steer, interrupt cancel window, and primary prompt cancelling retry.
        let mut s = spawn_generic_acp_fixture("acp-steer-cancel-race", "antigravity").await;
        s.initialize(cwd, None, false, None).await.unwrap();
        let int = s.interrupter().unwrap();
        let rs = AgentRuntimeStateTracker::new("antigravity_acp");
        let _g = rs.begin_message_turn(
            Some("channel-1"),
            Some("m1"),
            1,
            vec![test_message_source("channel-1", "m1", 1, 1, "a")],
        );
        let (turn, pending) = run_acp_mid_turn_events(
            &mut s,
            &test_serialized_agent("agy"),
            &rs,
            None,
            vec![
                (Duration::from_millis(80), versioned_steer("m2", "first steer")),
                (
                    Duration::from_millis(80),
                    versioned_steer("m3", "second steer during cancel"),
                ),
            ],
        )
        .await;
        assert!(crate::acp_turn_result_is_cancelled(&turn) && int.can_steer());
        assert_eq!(
            (
                pending_channel_message_ids(&pending),
                active_execution_source_ids(&rs)
            ),
            (vec!["m3".into()], vec!["m1".into(), "m2".into()])
        );
        s.shutdown().await;

        let mut s = spawn_generic_acp_fixture("acp-cancel-window", "antigravity").await;
        s.initialize(cwd, None, false, None).await.unwrap();
        let int = s.interrupter().unwrap();
        assert!(int.supports_live_sync_nudge());
        let (turn, pending) = run_acp_mid_turn_events(
            &mut s,
            &test_serialized_agent("agy"),
            &AgentRuntimeStateTracker::new("antigravity_acp"),
            None,
            vec![
                (
                    Duration::from_millis(60),
                    AgentInstanceConnectionEvent::Server(
                        AgentInstanceServerMessage::AgentTurnInterruptRequested {
                            request_id: "int-1".into(),
                            channel_id: "channel-1".into(),
                            reason: Some("stop".into()),
                        },
                    ),
                ),
                (
                    Duration::from_millis(30),
                    steering_channel_message_event("m2", "channel-1", "during cancel"),
                ),
            ],
        )
        .await;
        assert!(
            crate::acp_turn_result_is_cancelled(&turn)
                && pending_channel_message_ids(&pending) == vec!["m2".to_string()]
        );
        assert!(int.can_steer() && int.supports_live_sync_nudge());
        s.shutdown().await;

        let mut s = spawn_generic_acp_fixture("acp-retry-cancelling", "antigravity").await;
        s.initialize(cwd, None, false, None).await.unwrap();
        let int = s.interrupter().unwrap();
        let turn =
            submit_acp_text_turn(&mut s, "try again", None, &test_serialized_agent("agy")).await;
        assert!(!turn.failed && turn.local_output == "recovered-after-cancel" && int.can_steer());
        s.shutdown().await;
    })
    .await
    .expect("ACP mid-turn steer/cancel/retry matrix should not hang");
}

#[tokio::test]
async fn generic_acp_auth_retry_signed_out_and_quit_handling() {
    let ids = |v: &[&str]| v.iter().map(|s| (*s).to_string()).collect::<Vec<_>>();
    assert_eq!(crate::acp_retry_auth_method(&[]), "login");
    assert_eq!(
        crate::acp_retry_auth_method(&ids(&["login", "other"])),
        "login"
    );
    assert_eq!(
        crate::acp_retry_auth_method(&ids(&["cursor_login"])),
        "cursor_login"
    );
    for preset in xmatrix_cli_agent::agent_presets()
        .iter()
        .filter(|p| p.backend == "acp")
    {
        assert_eq!(
            crate::AcpVendorConfig::generic(&preset.runtime).retries_auth_on_required,
            preset.id == "cursor",
            "{}",
            preset.id
        );
    }

    open_generic_acp_fixture_result("acp-cursor-login", "cursor", "cursor_login")
        .await
        .unwrap();

    let qwen_err = open_generic_acp_fixture_result("acp-missing-key", "qwen", "missing-key")
        .await
        .unwrap_err()
        .to_string();
    assert!(
        crate::harness_signed_out_error(&qwen_err) && qwen_err.contains("Authentication required")
    );
    let cursor_err =
        open_generic_acp_fixture_result("acp-missing-key", "cursor", "missing-key-cursor")
            .await
            .unwrap_err()
            .to_string();
    assert!(
        crate::harness_signed_out_error(&cursor_err)
            && cursor_err.contains("Missing API key for openai auth")
    );

    for vendor in ["auggie", "codebuddy", "kimi"] {
        let start = std::time::Instant::now();
        let err = open_generic_acp_fixture_result("acp-browser-login", vendor, vendor)
            .await
            .unwrap_err()
            .to_string();
        assert!(
            crate::harness_signed_out_error(&err)
                && !err.contains("did not answer")
                && start.elapsed() < Duration::from_secs(2),
            "{vendor}: {err}"
        );
    }
    let hung = open_generic_acp_fixture_result("acp-browser-login", "cursor", "cursor-hung")
        .await
        .unwrap_err()
        .to_string();
    assert!(crate::harness_signed_out_error(&hung) && hung.contains("did not answer"));

    let start = std::time::Instant::now();
    let cso = open_generic_acp_fixture_result("acp-cursor-signed-out", "cursor", "cursor-so")
        .await
        .unwrap_err()
        .to_string();
    assert!(
        crate::harness_signed_out_error(&cso)
            && !cso.contains("loginDeepControl")
            && !cso.contains("secret-challenge")
            && start.elapsed() < Duration::from_secs(2)
    );

    let rkey = format!("cursor-signed-out-{}", std::process::id());
    crate::save_acp_resume_session_id("acp-resume-cursor", Some(&rkey), Some("old-session"))
        .unwrap();
    let mut s = spawn_generic_acp_fixture("acp-cursor-signed-out", "cursor").await;
    let rerr = tokio::time::timeout(
        Duration::from_secs(5),
        s.initialize(Some(env!("CARGO_MANIFEST_DIR")), Some(&rkey), true, None),
    )
    .await
    .unwrap()
    .unwrap_err()
    .to_string();
    s.shutdown().await;
    let _ = crate::save_acp_resume_session_id("acp-resume-cursor", Some(&rkey), None);
    assert!(
        crate::harness_signed_out_error(&rerr) && !rerr.contains("unexpected-session-new-fallback")
    );

    let quit = open_generic_acp_fixture_result("acp-quits", "codebuddy", "acp-quits")
        .await
        .unwrap_err()
        .to_string();
    assert!(quit.contains("subscription-gate"), "{quit}");
}

#[test]
fn orphan_terminal_recovery_artifact_pruning_sidecar_audit_and_handoff_scheduling() {
    // Orphan recovery: completed, failed, stays recoverable until receipt, rejects mismatched/malformed/live/managed.
    let (_d, sp, mk) = orphan_terminal_status_fixture("turn_completed", true);
    let exit = daemon_run_exit_from_status_file(&sp, &mk).unwrap();
    assert_eq!(
        (
            exit.registry_key,
            exit.run_id.as_deref(),
            exit.execution_key.as_deref(),
            exit.exit_code,
            exit.completed,
            exit.delivered
        ),
        (
            None,
            Some("channel:instance#execution"),
            Some("exact-execution-key"),
            Some(0),
            Some(true),
            Some(true)
        )
    );
    for _ in 0..2 {
        assert!(
            super::daemon_run_exit_from_orphan_status_file(&sp, &mk, &HashSet::new()).is_some()
        );
    }
    let sidecar = super::daemon_run_sidecar_path_for_status(&sp).unwrap();
    assert_eq!(
        super::remove_daemon_run_sidecar_path(&sidecar, mk.pid),
        super::DaemonRunSidecarRemoval::Removed
    );
    assert!(
        super::daemon_run_exit_from_orphan_status_file(
            &sp,
            &read_daemon_run_status_marker(Some(&sp)).unwrap(),
            &HashSet::new()
        )
        .is_none()
    );

    let (_d2, sp2, mut mk2) = orphan_terminal_status_fixture("turn_failed", false);
    mk2.detail = Some("Reconnecting... 2/5".into());
    let fexit = daemon_run_exit_from_status_file(&sp2, &mk2).unwrap();
    assert_eq!(
        (
            fexit.exit_code,
            fexit.completed,
            fexit.run_status_detail.as_deref()
        ),
        (None, Some(false), Some("Reconnecting... 2/5"))
    );

    for invalid in ["pid", "path", "identity", "malformed"] {
        let (_d, sp, mk) = orphan_terminal_status_fixture("turn_failed", false);
        let sc = super::daemon_run_sidecar_path_for_status(&sp).unwrap();
        let mut run: super::PersistedDaemonRun =
            serde_json::from_slice(&fs::read(&sc).unwrap()).unwrap();
        let bytes = match invalid {
            "pid" => {
                run.pid -= 1;
                serde_json::to_vec(&run).unwrap()
            }
            "path" => {
                run.status_file_path = Some(sp.with_file_name("other.status.json"));
                serde_json::to_vec(&run).unwrap()
            }
            "identity" => {
                run.run_id = None;
                run.execution_key = None;
                serde_json::to_vec(&run).unwrap()
            }
            _ => b"{".to_vec(),
        };
        fs::write(&sc, bytes).unwrap();
        assert!(
            daemon_run_exit_from_status_file(&sp, &mk).is_none() && sc.exists(),
            "{invalid}"
        );
    }

    let live_mk = DaemonRunStatusMarker {
        phase: "turn_completed".into(),
        completed: true,
        delivered: true,
        pid: std::process::id(),
        updated_at_millis: super::unix_millis_now(),
        ..test_daemon_status_marker()
    };
    assert!(
        daemon_run_exit_from_status_file(Path::new("/tmp/run-live.status.json"), &live_mk)
            .is_none()
    );
    let managed_p = PathBuf::from("/tmp/run-managed.status.json");
    assert!(
        super::daemon_run_exit_from_orphan_status_file(
            &managed_p,
            &DaemonRunStatusMarker {
                pid: u32::MAX,
                ..live_mk
            },
            &HashSet::from([managed_p.clone()])
        )
        .is_none()
    );

    // Artifact pruning (count cap + age expiry) and sidecar ownership/reconciliation/removal/audit.
    let dir = TempDir::new("run-artifact-prune");
    for i in 0..(super::DAEMON_RUN_ARTIFACT_RETENTION_MAX_GROUPS + 2) {
        fs::write(dir.join(format!("run-{i}.status.json")), b"{}").unwrap();
        fs::write(dir.join(format!("run-{i}.out.log")), b"out").unwrap();
    }
    let m_status = dir.join("run-managed.status.json");
    fs::write(&m_status, b"{}").unwrap();
    fs::write(dir.join("run-managed.err.log"), b"err").unwrap();
    fs::write(dir.join("run-sidecar.status.json"), b"{}").unwrap();
    fs::write(dir.join("run-sidecar.registry.json"), b"{}").unwrap();
    let now = super::unix_millis_now()
        .saturating_add(super::DAEMON_RUN_ARTIFACT_RETENTION_GRACE_MILLIS + 1);
    assert_eq!(
        super::prune_daemon_run_artifacts_in_dir(&dir, &HashSet::from([m_status.clone()]), now),
        (2, 4)
    );
    assert!(m_status.exists() && dir.join("run-sidecar.registry.json").exists());

    let exp_dir = TempDir::new("run-artifact-expiry");
    fs::write(exp_dir.join("run-expired.status.json"), b"{}").unwrap();
    fs::write(exp_dir.join("run-expired.err.log"), b"err").unwrap();
    let old_now = super::unix_millis_now()
        .saturating_add(super::DAEMON_RUN_ARTIFACT_RETENTION_MAX_AGE_MILLIS + 1);
    assert_eq!(
        super::prune_daemon_run_artifacts_in_dir(&exp_dir, &HashSet::new(), old_now),
        (1, 2)
    );

    let own_dir = TempDir::new("sidecar-owner");
    let own_st = own_dir.join("run-owned.status.json");
    write_daemon_run_status_marker_to_path(&own_st, "spawned", false, None);
    let own_run = PersistedDaemonRun {
        pid: std::process::id().saturating_add(1),
        run_id: Some("run:owned".into()),
        status_file_path: Some(own_st.clone()),
        ..test_empty_persisted_daemon_run()
    };
    assert!(super::persist_daemon_run_sidecar(&own_run));
    write_daemon_run_status_marker_to_path(&own_st, "turn_completed", true, None);
    assert!(!refresh_daemon_run_status_heartbeat(&own_st));
    assert_eq!(
        read_daemon_run_status_marker(Some(&own_st)).unwrap().phase,
        "spawned"
    );

    let rec_dir = TempDir::new("sidecar-reconcile");
    let rec_run = PersistedDaemonRun {
        pid: std::process::id(),
        run_id: Some("run:reconcile".into()),
        status_file_path: Some(rec_dir.join("run-reconcile.status.json")),
        ..test_empty_persisted_daemon_run()
    };
    assert!(!super::persisted_daemon_run_sidecars_match(
        std::slice::from_ref(&rec_run)
    ));
    assert!(super::persist_daemon_run_sidecar(&rec_run));
    assert!(super::persisted_daemon_run_sidecars_match(
        std::slice::from_ref(&rec_run)
    ));
    fs::remove_file(super::daemon_run_sidecar_path(&rec_run).unwrap()).unwrap();
    assert!(!super::persisted_daemon_run_sidecars_match(&[rec_run]));

    let rem_file = rec_dir.join("run.json");
    fs::write(&rem_file, b"{}").unwrap();
    assert_eq!(
        super::remove_daemon_run_sidecar_path(&rem_file, 424242),
        super::DaemonRunSidecarRemoval::Removed
    );
    assert_eq!(
        super::remove_daemon_run_sidecar_path(&rem_file, 424242),
        super::DaemonRunSidecarRemoval::Missing
    );
    assert_eq!(
        super::remove_daemon_run_sidecar_path(&rec_dir, 424242),
        super::DaemonRunSidecarRemoval::Failed
    );
    let ap = PathBuf::from("run-recovered.sidecar.json");
    assert_eq!(
        super::orphan_sidecar_removed_audit_event(
            424242,
            &ap,
            super::DaemonRunSidecarRemoval::Removed
        )
        .as_deref(),
        Some("orphan_sidecar_removed pid=424242 path=run-recovered.sidecar.json")
    );
    assert_eq!(
        super::orphan_sidecar_removed_audit_event(
            424242,
            &ap,
            super::DaemonRunSidecarRemoval::Missing
        ),
        None
    );
    assert_eq!(
        super::orphan_sidecar_removed_audit_event(
            424242,
            &ap,
            super::DaemonRunSidecarRemoval::Failed
        ),
        None
    );

    // Handoff scheduling & stale Antigravity background clearing & standby env recovery.
    let cand = |key: &str, ver: &str, phase: &str, pending_at: Option<u64>| {
        let mut mk = replacement_ready_marker(7, ver, Some(1));
        mk.phase = phase.into();
        mk.background_tasks = Some(0);
        super::DaemonRunHandoffCandidate {
            key: key.into(),
            pid: 7,
            marker: Some(mk),
            pending: pending_at.map(|at| super::DaemonHandoffRequest {
                version: "0.16.500".into(),
                executable: PathBuf::from("/opt/xmatrix"),
                requested_at_millis: at,
            }),
        }
    };
    let tnow = 100 * 60 * 1000;
    let empty_req = HashMap::new();
    let pick = |cs: &[super::DaemonRunHandoffCandidate], r: &HashMap<String, u64>| {
        super::next_daemon_run_handoff(cs, r, "0.16.500", tnow).map(|c| c.key.clone())
    };
    assert_eq!(
        pick(
            &[cand("cur", "0.16.500", "turn_completed", None)],
            &empty_req
        ),
        None
    );
    assert_eq!(
        pick(
            &[cand("busy", "0.16.499", "turn_running", None)],
            &empty_req
        ),
        None
    );
    assert_eq!(
        pick(
            &[
                cand("busy", "0.16.499", "turn_running", None),
                cand("idle", "0.16.499", "turn_completed", None)
            ],
            &empty_req
        )
        .as_deref(),
        Some("idle")
    );
    let mut foreign = cand("f", "0.16.499", "turn_completed", None);
    foreign.pid = 8;
    assert_eq!(pick(&[foreign], &empty_req), None);
    let mut waiting = cand("w", "0.16.499", "turn_completed", None);
    waiting.marker.as_mut().unwrap().background_tasks = Some(1);
    assert_eq!(pick(&[waiting], &empty_req), None);
    let mut unk = cand("u", "0.16.499", "turn_completed", None);
    unk.marker.as_mut().unwrap().background_tasks = None;
    assert_eq!(pick(&[unk], &empty_req).as_deref(), Some("u"));
    assert_eq!(
        pick(
            &[
                cand("moving", "0.16.499", "turn_completed", Some(tnow - 1_000)),
                cand("waiting", "0.16.499", "turn_completed", None)
            ],
            &empty_req
        ),
        None
    );
    assert_eq!(
        pick(
            &[
                cand(
                    "stuck",
                    "0.16.499",
                    "turn_completed",
                    Some(tnow - 4 * 60 * 1000)
                ),
                cand("waiting", "0.16.499", "turn_completed", None)
            ],
            &empty_req
        )
        .as_deref(),
        Some("waiting")
    );
    assert_eq!(
        pick(
            &[cand("failed", "0.16.499", "turn_completed", None)],
            &HashMap::from([("failed".into(), tnow - 60_000)])
        ),
        None
    );
    assert_eq!(
        pick(
            &[cand("failed", "0.16.499", "turn_completed", None)],
            &HashMap::from([("failed".into(), tnow - 11 * 60_000)])
        )
        .as_deref(),
        Some("failed")
    );
    assert_eq!(
        super::daemon_handoff_request_path(Path::new("/runs/run-1.status.json")),
        Some(PathBuf::from("/runs/run-1.handoff.json"))
    );
    assert_eq!(
        super::daemon_handoff_request_path(Path::new("/runs/other.json")),
        None
    );

    let mut old_ver = cand(
        "old-pending",
        "0.16.498",
        "turn_completed",
        Some(tnow - 4 * 60_000),
    );
    old_ver.pending.as_mut().unwrap().version = "0.16.499".into();
    assert_eq!(pick(&[old_ver], &empty_req).as_deref(), Some("old-pending"));
    let retryable = || {
        cand(
            "retryable",
            "0.16.499",
            "turn_completed",
            Some(tnow - 11 * 60_000),
        )
    };
    assert_eq!(
        pick(
            &[
                retryable(),
                cand("fresh", "0.16.499", "turn_completed", None)
            ],
            &empty_req
        )
        .as_deref(),
        Some("fresh")
    );
    assert_eq!(
        pick(&[retryable()], &empty_req).as_deref(),
        Some("retryable")
    );
    assert_eq!(
        pick(
            &[cand(
                "cooling",
                "0.16.499",
                "turn_completed",
                Some(tnow - 4 * 60_000)
            )],
            &empty_req
        ),
        None
    );

    // Stale Antigravity background tasks clearing.
    let brain = TempDir::new("stale-agy-bg");
    let sys = brain.join("sess-ghost-bg").join(".system_generated");
    fs::create_dir_all(sys.join("tasks")).unwrap();
    fs::create_dir_all(sys.join("messages").join("undelivered")).unwrap();
    let bnow = 200 * 60 * 1000;
    let mut bmk = replacement_ready_marker(42, "4.16.1-beta.378", Some(bnow - 5 * 60_000));
    bmk.phase = "turn_completed".into();
    bmk.wrapper_args = Some(vec!["agy".into()]);
    bmk.background_tasks = Some(2);
    assert!(super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &bmk,
        Some(&brain),
        Some("sess-ghost-bg"),
        bnow
    ));
    assert!(!super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("claude"),
        &DaemonRunStatusMarker {
            wrapper_args: Some(vec!["claude".into()]),
            ..bmk.clone()
        },
        Some(&brain),
        Some("sess-ghost-bg"),
        bnow
    ));
    assert!(!super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &DaemonRunStatusMarker {
            wrapper_ready_at_millis: Some(bnow - 30_000),
            ..bmk.clone()
        },
        Some(&brain),
        Some("sess-ghost-bg"),
        bnow
    ));
    assert!(!super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &DaemonRunStatusMarker {
            phase: "turn_running".into(),
            ..bmk.clone()
        },
        Some(&brain),
        Some("sess-ghost-bg"),
        bnow
    ));
    let tlog = sys.join("tasks").join("task-101.log");
    fs::write(&tlog, "running\n").unwrap();
    assert!(!super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &bmk,
        Some(&brain),
        Some("sess-ghost-bg"),
        bnow
    ));
    fs::remove_file(&tlog).unwrap();
    let wake_f = sys.join("messages").join("undelivered").join("wake.json");
    fs::write(&wake_f, r#"{"sender":"system"}"#).unwrap();
    assert!(!super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &bmk,
        Some(&brain),
        Some("sess-ghost-bg"),
        bnow
    ));
    fs::remove_file(&wake_f).unwrap();
    assert!(!super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &bmk,
        Some(&brain),
        None,
        bnow
    ));
    assert!(super::should_clear_stale_antigravity_background_tasks(
        42,
        Some("antigravity"),
        &DaemonRunStatusMarker {
            wrapper_ready_at_millis: Some(bnow - 46 * 60_000),
            ..bmk
        },
        Some(&brain),
        None,
        bnow
    ));

    // Recovered standby run env drops standby slot and populates identity vars.
    assert!(
        super::HANDOFF_REPLACEMENT_REMOVED_ENV
            .contains(&xmatrix_cli_core::run_env::STANDBY_SLOT_ENV)
    );
    let standby: super::PersistedDaemonRun = serde_json::from_value(serde_json::json!({
        "pid":4000800,"profileId":"profile:test","cwd":"/home/d/.xmatrix-management/standby-abc",
        "runId":"chan-1:1#1","executionKey":"exec:1","instanceId":"chan-1:1","resumeSessionKey":"resume:u:chan-1:chan-1:1",
        "agentId":"chan-1:1","agentName":"antigravity","agentPresetId":"antigravity",
        "authCapability":"sha256:authcap","requestCapability":"sha256:reqcap",
        "requestContext":{"agentId":"chan-1:1","agentName":"antigravity","spaceId":"space-1","channelId":"chan-1","runId":"chan-1:1#1","executionKey":"exec:1","workspaceCwd":"/home/d/.xmatrix-management/standby-abc","admittedSecrets":[]},
        "statusFilePath":"/runs/chan-1.status.json","updatedAt":"1"
    }))
    .unwrap();
    let renv = super::recovered_run_env_from_persisted_run(
        &standby,
        Some("http://127.0.0.1:41001"),
        Some("http://127.0.0.1:41002"),
        Some(r#"{"ownerUserId":"owner-1","machineId":"machine:abc"}"#),
    );
    for (k, v) in [
        ("XMATRIX_OWNER_USER_ID", "owner-1"),
        ("XMATRIX_RUN_STATUS_FILE", "/runs/chan-1.status.json"),
        ("XMATRIX_RUN_ID", "chan-1:1#1"),
        ("XMATRIX_EXECUTION_KEY", "exec:1"),
        ("XMATRIX_AUTO_JOIN_CHANNEL_ID", "chan-1"),
        ("XMATRIX_RESUME_SESSION_KEY", "resume:u:chan-1:chan-1:1"),
        ("XMATRIX_DAEMON_AUTH_CAPABILITY", "sha256:authcap"),
        ("XMATRIX_DAEMON_REQUEST_CAPABILITY", "sha256:reqcap"),
        ("XMATRIX_DAEMON_AUTH_URL", "http://127.0.0.1:41001"),
        ("XMATRIX_DAEMON_REQUEST_URL", "http://127.0.0.1:41002"),
        ("XMATRIX_WORKSPACE_MACHINE_ID", "machine:abc"),
    ] {
        assert_eq!(renv.get(k).map(String::as_str), Some(v), "{k}");
    }
    assert!(!renv.contains_key(xmatrix_cli_core::run_env::STANDBY_SLOT_ENV));
}

#[tokio::test]
async fn usage_extraction_platform_signals_attachments_and_prompt_content_blocks() {
    // Rate-limit snapshots are ignored by generic usage extractor; Claude & ACP token usage extracted.
    let win = |u: Value, m: u32| serde_json::json!({"usedPercent":u,"windowDurationMins":m,"resetsAt":1790012345});
    let lim = |id: &str, p: Value, s: Value| serde_json::json!({"limitId":id,"limitName":id,"primary":p,"secondary":s});
    let codex = lim("codex", win(42.5.into(), 300), win(12.into(), 10080));
    for payload in [
        serde_json::json!({"rateLimitsByLimitId":{"other":lim("other",win(0.into(),300),win(0.into(),10080)),"codex":codex.clone()}}),
        serde_json::json!({"method":"error","params":{"error":{"message":"Usage limit reached","rateLimitsByLimitId":{"codex":codex.clone()}}}}),
        serde_json::json!({"rateLimitsByLimitId":{"codex":lim("codex",serde_json::json!({"used":25,"limit":100}),serde_json::json!({"remaining":75,"limit":100}))}}),
        serde_json::json!({"rateLimits":codex.clone(),"rateLimitsByLimitId":{"codex":codex}}),
        serde_json::json!({"rate_limits":{"primary":{"usedPercent":12},"secondary":{"usedPercent":34}}}),
        serde_json::json!({"rate_limits":{"five_hour":{"used_percentage":23.5},"seven_day":{"used_percentage":41.2}}}),
        serde_json::json!({"limits":[{"label":"5h","percent":38,"resets_at":"2026-08-04T18:00:00+00:00"}]}),
    ] {
        assert!(extract_llm_usage(&payload).is_none(), "{payload}");
    }

    let cu = extract_llm_usage(&serde_json::json!({"type":"result","usage":{"input_tokens":1234,"output_tokens":56,"cache_creation_input_tokens":78,"cache_read_input_tokens":90}})).unwrap();
    assert_eq!(
        (
            cu.input_tokens,
            cu.output_tokens,
            cu.total_tokens,
            cu.cache_creation_input_tokens,
            cu.cache_read_input_tokens
        ),
        (Some(1234), Some(56), Some(1290), Some(78), Some(90))
    );
    let au = extract_llm_usage(&serde_json::json!({"stopReason":"end_turn","usage":{"totalTokens":53000,"inputTokens":35000,"outputTokens":12000,"thoughtTokens":5000,"cachedReadTokens":5000,"cachedWriteTokens":1000}})).unwrap();
    assert_eq!(
        (
            au.total_tokens,
            au.input_tokens,
            au.output_tokens,
            au.reasoning_tokens,
            au.cached_input_tokens,
            au.cache_read_input_tokens,
            au.cache_creation_input_tokens
        ),
        (
            Some(53000),
            Some(35000),
            Some(12000),
            Some(5000),
            Some(5000),
            Some(5000),
            Some(1000)
        )
    );

    #[cfg(not(windows))]
    {
        assert_eq!(encode_submission_enter(0), b"\r");
        assert_eq!(encode_submission_enter(1), b"\x1b[13u");
    }
    #[cfg(windows)]
    {
        assert_eq!(encode_submission_enter(0), b"\n");
        assert_eq!(encode_submission_enter(1), b"\n");
    }
    #[cfg(unix)]
    {
        let sig = std::process::Command::new("sh")
            .args(["-c", "kill -9 $$"])
            .status()
            .unwrap();
        let err = std::process::Command::new("sh")
            .args(["-c", "exit 3"])
            .status()
            .unwrap();
        let ok = std::process::Command::new("sh")
            .args(["-c", "exit 0"])
            .status()
            .unwrap();
        assert!(crate::runtime_claude_turn::exit_status_signal_terminated(
            sig
        ));
        assert!(!crate::runtime_claude_turn::exit_status_signal_terminated(
            err
        ));
        assert!(!crate::runtime_claude_turn::exit_status_signal_terminated(
            ok
        ));
    }

    // Blob URL attachment without coordinates fails; inbound event backfills coordinates.
    let blob = ChannelAttachment {
        data_url: String::new(),
        url: Some("blob:https://xmatrix.sh/abc".into()),
        ..test_attachment("att-blob", "mobile.png")
    };
    assert!(
        materialize_local_image_files(Some(&[blob]), None)
            .await
            .err()
            .unwrap()
            .to_string()
            .contains("omitted its body and owner coordinates")
    );

    let mut msg = test_channel_message("msg-42", "chan-7", "screenshot");
    msg.attachments = Some(vec![test_attachment("att-1", "screen.png")]);
    let inb = inbound_channel_message_from_event(channel_live_event(msg, None, None)).unwrap();
    let att = &inb.attachments.unwrap()[0];
    assert_eq!(
        (att.channel_id.as_deref(), att.message_id.as_deref()),
        (Some("chan-7"), Some("msg-42"))
    );

    // Prompt content blocks (text-only, data URL, local path) for both ACP & Anthropic shapes.
    let assert_png = |shape: ImageBlockShape, block: &Value, enc: &str| {
        assert_eq!(block["type"], "image");
        match shape {
            ImageBlockShape::Acp => assert_eq!(
                (block["mimeType"].as_str(), block["data"].as_str()),
                (Some("image/png"), Some(enc))
            ),
            ImageBlockShape::Anthropic => assert_eq!(
                (
                    block["source"]["type"].as_str(),
                    block["source"]["media_type"].as_str(),
                    block["source"]["data"].as_str()
                ),
                (Some("base64"), Some("image/png"), Some(enc))
            ),
        }
    };
    let raw_data = base64::engine::general_purpose::STANDARD.encode(b"fake-image-bytes");
    let data_att = [ChannelAttachment {
        size: 16,
        data_url: format!("data:image/png;base64,{raw_data}"),
        ..test_attachment("att-1", "test.png")
    }];
    let dir = TempDir::new("prompt-image");
    let local_p = dir.join("local.png");
    fs::write(&local_p, b"local-fake-image-bytes").unwrap();
    let local_enc = base64::engine::general_purpose::STANDARD.encode(b"local-fake-image-bytes");
    let local_att = [ChannelAttachment {
        size: 22,
        data_url: String::new(),
        ..test_attachment("att-2", "local.png")
    }];
    for shape in [ImageBlockShape::Acp, ImageBlockShape::Anthropic] {
        let t = prompt_content_blocks("hello", None, None, shape).unwrap();
        assert_eq!((t.len(), t[0]["text"].as_str()), (1, Some("hello")));
        let d = prompt_content_blocks("look", Some(&data_att), None, shape).unwrap();
        assert_eq!(d.len(), 2);
        assert_png(shape, &d[1], &raw_data);
        let l = prompt_content_blocks(
            "see",
            Some(&local_att),
            Some(std::slice::from_ref(&local_p)),
            shape,
        )
        .unwrap();
        assert_eq!(l.len(), 2);
        assert_png(shape, &l[1], &local_enc);
    }
}

#[tokio::test]
async fn codex_trace_flushes_text_before_later_tools_and_preserves_message_ids() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let agent = test_serialized_agent("codex-trace");
        let (url, _, traces, _) = trace_fixture_hub(agent.clone()).await;
        let relay = Arc::new(test_relay_client(url, "codex-trace", "codex"));
        relay.register().await.unwrap();
        let mut session = initialized_codex_fixture("codex-trace-order").await;
        let turn = session
            .submit_turn(CodexTurnRequest {
                trace_relay: Some(&relay),
                trace_channel_id: Some("channel-1"),
                ..CodexTurnRequest::new("work", &agent)
            })
            .await
            .unwrap();
        assert_eq!(turn.local_output, "firstsecond");
        let events = completed_trace_events(&traces).await;
        let text_idx = events
            .iter()
            .position(|e| e["metadata"]["payload"]["phase"] == "assistant_delta")
            .unwrap();
        let tool_idx = events
            .iter()
            .position(|e| e["metadata"]["payload"]["payload"]["runtimeMethod"] == "item/started")
            .unwrap();
        assert!(text_idx < tool_idx);
        let msgs: Vec<_> = events
            .iter()
            .filter(|e| e["metadata"]["payload"]["phase"] == "assistant_delta")
            .map(|e| {
                e["metadata"]["payload"]["payload"]["messageId"]
                    .as_str()
                    .unwrap()
            })
            .collect();
        assert_eq!(msgs, ["message-1", "message-2"]);
        session.shutdown().await;
        relay.disconnect();
    })
    .await
    .expect("Codex trace fixture completes");
}

#[test]
fn codex_resume_refused_by_active_writer_names_the_holder_and_keeps_the_thread() {
    let root = TempDir::new("codex-writer");
    let _env = EnvGuard::new()
        .set("XMATRIX_CONFIG_DIR", root.path())
        .set("XMATRIX_RUN_ID", "instance-held#1");
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            tokio::time::timeout(Duration::from_secs(10), async {
                let key = Some("resume:owner:channel:instance-held");
                let fixture = |capture: &Path| {
                    vec![
                        goal_runtime_fixture_path(),
                        "codex-resume-held".into(),
                        format!("--capture-requests={}", capture.display()),
                    ]
                };
                let first_capture = root.join("first.jsonl");
                let mut holder = CodexAppSession::spawn_stdio_with_prefix_args(
                    "node",
                    &fixture(&first_capture),
                    root.to_str(),
                    None,
                )
                .await
                .unwrap();
                holder.initialize(root.to_str(), key, false).await.unwrap();
                let holder_pid = holder.child.id().unwrap();

                let second_capture = root.join("second.jsonl");
                let mut refused = CodexAppSession::spawn_stdio_with_prefix_args(
                    "node",
                    &fixture(&second_capture),
                    root.to_str(),
                    None,
                )
                .await
                .unwrap();
                let error = refused
                    .initialize(root.to_str(), key, true)
                    .await
                    .unwrap_err()
                    .to_string();
                refused.shutdown().await;
                holder.shutdown().await;

                for needle in [
                    "codex-fixture-thread",
                    &format!("Codex process {holder_pid}"),
                    &format!("xMatrix process {}", std::process::id()),
                    "Run instance-held#1",
                    "then retry the Agent request",
                ] {
                    assert!(error.contains(needle), "missing {needle} in {error}");
                }
                assert!(error.starts_with("harness_session_in_use: "));
                assert_eq!(
                    load_codex_resume_session_id(key).as_deref(),
                    Some("codex-fixture-thread")
                );
                let methods: Vec<String> = fs::read_to_string(&second_capture)
                    .unwrap()
                    .lines()
                    .filter_map(|l| {
                        serde_json::from_str::<Value>(l).ok()?["method"]
                            .as_str()
                            .map(str::to_string)
                    })
                    .collect();
                assert!(
                    methods.contains(&"thread/resume".to_string())
                        && !methods.contains(&"thread/start".to_string())
                );

                let gone = codex_thread_in_use_error(
                    "codex-fixture-thread",
                    load_codex_thread_writer(key).as_ref(),
                    &[],
                )
                .to_string();
                assert!(
                    gone.contains("another Codex process on this computer")
                        && !gone.contains(&holder_pid.to_string())
                );
            })
            .await
            .expect("Codex writer fixture completes");
        });
}

async fn initialized_live_codex_session(slug: &str) -> CodexAppSession {
    let cwd = std::env::temp_dir().join(format!("{slug}-{}", std::process::id()));
    fs::create_dir_all(&cwd).unwrap();
    let cwd = cwd.to_string_lossy().into_owned();
    let mut session = CodexAppSession::spawn("codex", Some(&cwd), None)
        .await
        .unwrap();
    session.initialize(Some(&cwd), None, false).await.unwrap();
    session
}

#[tokio::test]
#[ignore = "requires `codex login` + network"]
async fn codex_session_goal_pause_resume_and_clear_live() {
    let mut session = initialized_live_codex_session("codex-goal-it").await;
    let objective = "Keep the integration test green.";
    let set = session.set_goal(objective).await.unwrap();
    assert_eq!(
        (
            set["goal"]["objective"].as_str(),
            set["goal"]["status"].as_str()
        ),
        (Some(objective), Some("active"))
    );
    let tid = session.thread_id.clone().unwrap();
    let paused = session
        .request(
            "thread/goal/set",
            serde_json::json!({"threadId": tid, "status": "paused"}),
        )
        .await
        .unwrap();
    assert_eq!(paused["goal"]["status"].as_str(), Some("paused"));
    let resumed = session.resume_goal().await.unwrap();
    assert_eq!(
        (
            resumed["goal"]["objective"].as_str(),
            resumed["goal"]["status"].as_str()
        ),
        (Some(objective), Some("active"))
    );
    session.clear_goal().await.unwrap();
    session.shutdown().await;
}

#[tokio::test]
#[ignore = "requires `codex login` + network"]
async fn codex_session_model_list_live() {
    let mut session = initialized_live_codex_session("codex-model-it").await;
    let models = session.list_models().await.unwrap();
    assert!(
        !models.is_empty()
            && models
                .iter()
                .all(|m| !m.id.is_empty() && !m.model.is_empty())
    );
    session.shutdown().await;
}

#[tokio::test]
#[ignore = "requires an authenticated `claude` install + network"]
async fn claude_stream_set_model_switch_live() {
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
    let cwd = TempDir::new("claude-model-it");
    let mut args = vec!["--dangerously-skip-permissions".into()];
    args.extend(claude_stream_extra_args(None, None, None, None));
    let mut child = tokio::process::Command::new("claude")
        .args(&args)
        .current_dir(cwd.path())
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
        .unwrap();
    let mut stdin = child.stdin.take().unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    for val in [
        claude_set_model_control_request("it-set-model-1", "haiku"),
        claude_stream_user_message(vec![
            serde_json::json!({"type":"text","text":"Reply with exactly the word ok"}),
        ]),
    ] {
        let mut buf = serde_json::to_vec(&val).unwrap();
        buf.push(b'\n');
        stdin.write_all(&buf).await.unwrap();
    }
    stdin.flush().await.unwrap();
    let (mut confirmed, mut init_model) = (false, None);
    let deadline = tokio::time::Instant::now() + Duration::from_secs(120);
    while let Ok(Ok(Some(line))) = tokio::time::timeout_at(deadline, lines.next_line()).await {
        let Ok(v) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        if let Some((rid, out)) = claude_control_response_outcome(&v) {
            assert_eq!(rid, "it-set-model-1");
            out.unwrap();
            confirmed = true;
        }
        if v["type"] == "system" && v["subtype"] == "init" {
            init_model = super::extract_llm_model(&v);
        }
        if v["type"] == "result" {
            break;
        }
    }
    let _ = child.start_kill();
    let _ = child.wait().await;
    assert!(confirmed && init_model.unwrap().contains("haiku"));
}
