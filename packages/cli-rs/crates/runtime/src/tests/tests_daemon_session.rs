use crate::runtime_agent_goal_status::{
    ClaudeTranscriptWatcher, claude_goal_status_from_result_text,
    claude_goal_status_from_transcript_line, goal_status_represents_absence,
};
use crate::runtime_claude_messages::{
    claude_assistant_delta_for_message, claude_assistant_text, claude_init_details,
    claude_message_id, claude_runtime_notice_payload, claude_tool_item_key,
    claude_tool_result_blocks, claude_tool_use_blocks,
};
use crate::runtime_claude_stream_session::{
    ClaudeSessionControls, ClaudeStreamSession, ClaudeTurnStatus,
};
#[cfg(unix)]
use crate::runtime_claude_turn::save_claude_resume_session_id;
use crate::runtime_claude_turn::{
    claude_apply_effort_control_request, claude_control_response_outcome,
    claude_inbound_control_response, claude_initial_effort_from_args,
    claude_initial_model_from_args, claude_interrupt_control_request,
    claude_liveness_probe_control_request, claude_result_is_cli_originated,
    claude_set_model_control_request, claude_transcript_cwd, normalize_cwd_for_compare,
};
use crate::runtime_trusted_role_prompt::{
    acp_trusted_rules, claude_goal_turn_input, claude_stream_extra_args,
    claude_stream_user_message, ensure_runtime_supports_trusted_role, grok_goal_turn_input,
    trusted_role_system_prompt,
};
use serde_json::Value;
use std::collections::VecDeque;
use xmatrix_test_support::{EnvGuard, TempDir};

fn daemon_test_session(token: &str) -> super::config::CliSession {
    super::config::CliSession {
        token: token.to_string(),
        refresh_token: Some(format!("refresh-{token}")),
        user: super::protocol::AuthUser {
            id: "user:test".to_string(),
            email: "test@example.com".to_string(),
            name: Some("Test".to_string()),
        },
        hub_url: "https://xmatrix.test".to_string(),
        relay_url: "wss://xmatrix.test/ws".to_string(),
        updated_at: "100".to_string(),
        expires_at: "1000".to_string(),
    }
}

fn test_serialized_agent(name: &str) -> SerializedAgent {
    SerializedAgent {
        id: format!("agent-{name}"),
        instance_id: Some(format!("inst-{name}")),
        name: name.to_string(),
        agent_type: "codex".to_string(),
        email: format!("{name}@example.com"),
        ..test_agent_record()
    }
}

fn managed_workspace_leaf(key: &str) -> String {
    daemon_managed_workspace_cwd(key)
        .expect("valid managed workspace key")
        .file_name()
        .expect("leaf")
        .to_string_lossy()
        .into_owned()
}

fn test_command_results(label: &str) -> (super::DaemonCommandResults, TempDir) {
    let root = TempDir::new(&format!("xmatrix-runtime-{label}"));
    (super::DaemonCommandResults::new(root.join("results")), root)
}

fn test_relay_lease_json(owner: &str, generation: u64, version: u64, epoch: u64) -> Value {
    serde_json::json!({
        "leaseOwner": owner,
        "leaseGeneration": generation,
        "entityVersion": version,
        "daemonEpoch": epoch,
    })
}

fn test_stop_command_json(request_id: &str) -> super::MachineDaemonCommand {
    serde_json::from_value(serde_json::json!({
        "type": "machine_stop_agent",
        "requestId": request_id,
        "relayLease": test_relay_lease_json("owner-1", 1, 2, 3),
    }))
    .expect("stop command")
}

fn resolve_registration_spawn_wire(value: Value) -> super::DaemonSpawnRequest {
    let intent =
        super::DaemonSpawnRequest::from_command(serde_json::from_value(value).unwrap()).unwrap();
    super::resolve_registration_spawn(&intent, "machine").unwrap()
}

fn assert_rejected_registration_spawn(value: Value) {
    let intent =
        super::DaemonSpawnRequest::from_command(serde_json::from_value(value).unwrap()).unwrap();
    assert!(super::resolve_registration_spawn(&intent, "machine").is_err());
}

#[test]
fn daemon_session_refresh_boundary_reload_fence_and_token_age() {
    let now = 1_000;
    let mut session = daemon_test_session("access");
    for (expires_offset, has_refresh, expected_sleep) in [
        (60, true, 0),
        (10 * 60, true, 5 * 60),
        (60 * 60, true, super::CONNECTED_TOKEN_REFRESH_INTERVAL_SECS),
        (60, false, 60),
    ] {
        session.expires_at = (now + expires_offset).to_string();
        session.refresh_token = has_refresh.then(|| "refresh-access".to_string());
        assert_eq!(
            super::connected_token_refresh_sleep_secs(&session, now),
            expected_sleep
        );
    }

    // Expired access token still returned verbatim without gating on refresh age.
    session.refresh_token = Some("refresh-access".into());
    session.updated_at = "0".into();
    session.expires_at = "0".into();
    assert!(session_needs_refresh(&session));
    assert_eq!(daemon_access_token_from_saved_session(&session), "access");

    // Enrollment refusal triggers refresh only for expired auth.
    assert!(super::daemon_enrollment_auth_rejected(
        "Machine Daemon credential enrollment failed: Invalid or expired auth token"
    ));
    for reason in [
        "Machine Daemon credential enrollment failed: error sending request for url",
        "Machine Daemon credential enrollment failed: Machine retired",
        "Machine Daemon credential enrollment failed: Upgrade required",
        "WebSocket handshake failed: Invalid or expired auth token",
    ] {
        assert!(!super::daemon_enrollment_auth_rejected(reason), "{reason}");
    }

    // Saved session reload rejects timestamp or expiry rollback.
    let current = super::DaemonSessionSource {
        hub_url: "https://xmatrix.test".into(),
        user_id: "user:test".into(),
        updated_at: 100,
        expires_at: 1_000,
        token_digest: "current".into(),
    };
    for (updated_at, expires_at, expected) in
        [(101, 1_001, true), (99, 1_000, false), (101, 999, false)]
    {
        let candidate = super::DaemonSessionSource {
            updated_at,
            expires_at,
            token_digest: "candidate".into(),
            ..current.clone()
        };
        assert_eq!(
            super::saved_daemon_session_source_is_newer(Some(&current), &candidate),
            expected
        );
    }

    // Stale refresh generation cannot overwrite a hot-reloaded session.
    let mut state = super::DaemonSessionValue {
        session: daemon_test_session("hot-reloaded"),
        source: None,
        generation: 2,
        saved_session_reload_gate: Arc::new(tokio::sync::Mutex::new(())),
    };
    assert!(!super::install_refreshed_daemon_session_if_current(
        &mut state,
        1,
        daemon_test_session("stale-refresh"),
    ));
    assert_eq!(state.session.token, "hot-reloaded");
    assert_eq!(state.generation, 2);
}

#[tokio::test(start_paused = true)]
async fn daemon_enrollment_refusal_interrupts_and_coalesces_refresh_wait() {
    let requested = Arc::new(tokio::sync::Notify::new());
    let waiting = requested.clone();
    let task = tokio::spawn(async move {
        super::wait_for_machine_daemon_session_refresh(&waiting, 20 * 60).await;
    });
    tokio::task::yield_now().await;
    tokio::time::advance(Duration::from_secs(30)).await;
    assert!(!task.is_finished());
    requested.notify_one();
    tokio::task::yield_now().await;
    assert!(task.is_finished());
    task.await.unwrap();

    // Multiple refusals before waiting coalesce into one immediate wakeup.
    let requested = tokio::sync::Notify::new();
    requested.notify_one();
    requested.notify_one();
    let start = tokio::time::Instant::now();
    super::wait_for_machine_daemon_session_refresh(&requested, 20 * 60).await;
    assert_eq!(start.elapsed(), Duration::ZERO);
    super::wait_for_machine_daemon_session_refresh(&requested, 20 * 60).await;
    assert_eq!(start.elapsed(), Duration::from_secs(20 * 60));
}

#[test]
fn daemon_registry_reconciliation_ignores_timestamps_but_detects_missing_runs() {
    let run = super::PersistedDaemonRun {
        pid: 42,
        run_id: Some("run:test".into()),
        execution_key: Some("exec:test".into()),
        agent_id: Some("agent:test".into()),
        agent_name: Some("codex".into()),
        auth_capability: Some("auth-cap".into()),
        request_capability: Some("request-cap".into()),
        updated_at: "100".into(),
        ..test_empty_persisted_daemon_run()
    };
    let mut later = run.clone();
    later.updated_at = "200".into();
    assert!(super::persisted_daemon_run_snapshots_match(
        vec![run.clone()],
        vec![later]
    ));
    assert!(!super::persisted_daemon_run_snapshots_match(
        vec![run],
        Vec::new()
    ));
}

#[tokio::test]
async fn daemon_stop_without_a_registry_row_is_idempotently_complete() {
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::new()));
    for _ in 0..2 {
        let outcome = super::stop_daemon_child(
            &registry,
            Some("run:ghost"),
            Some("execution:ghost"),
            Some("instance:ghost"),
            None,
            None,
            None,
            None,
            Some(&MachineWorktreeDisposition::Retain),
            None,
            Some("Stop stale Agent Instance"),
        )
        .await
        .expect("missing local run means no process tree left to stop");
        assert_eq!(outcome, (None, "already_absent"));
        assert!(registry.lock().await.is_empty());
    }
}

#[tokio::test]
async fn daemon_stop_checks_supplied_execution_before_touching_the_process() {
    for (registered_execution, requested_execution, should_stop) in [
        (Some("execution:new"), Some("execution:old"), false),
        (None, Some("execution:old"), false),
        (Some("execution:new"), Some("execution:new"), true),
        (Some("execution:new"), None, true),
    ] {
        let root = TempDir::new("xmatrix-stop-fence");
        #[cfg(unix)]
        let mut command = std::process::Command::new("sleep");
        #[cfg(unix)]
        command.arg("60");
        #[cfg(windows)]
        let mut command = std::process::Command::new("ping.exe");
        #[cfg(windows)]
        command.args(["-n", "60", "127.0.0.1"]);
        let mut child = command
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .unwrap();
        let pid = child.id();
        let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::from([(
            super::daemon_run_key("run", "run:reused"),
            super::DaemonRunChild {
                pid,
                run_id: Some("run:reused".into()),
                execution_key: registered_execution.map(str::to_string),
                ..test_empty_daemon_run_child()
            },
        )])));
        let outcome = super::config::scope_config_dir_for_test(
            root.to_path_buf(),
            super::stop_daemon_child(
                &registry,
                Some("run:reused"),
                requested_execution,
                None,
                None,
                None,
                None,
                None,
                Some(&MachineWorktreeDisposition::Retain),
                None,
                Some("scheduled_execution_timeout"),
            ),
        )
        .await;
        let alive = child.try_wait().unwrap().is_none();
        let _ = child.kill();
        let _ = child.wait();
        if should_stop {
            assert!(
                !alive,
                "matching or legacy stop must terminate: {outcome:?}"
            );
            assert_eq!(outcome.unwrap().1, "process_terminated");
            assert!(registry.lock().await.is_empty());
        } else {
            assert!(alive, "stale stop terminated current process");
            assert!(outcome.unwrap_err().to_string().contains("execution"));
            let rows = registry.lock().await;
            let retained = rows
                .get(&super::daemon_run_key("run", "run:reused"))
                .unwrap();
            assert!(!retained.stop_in_progress);
            assert_eq!(retained.execution_key.as_deref(), registered_execution);
        }
    }
}

#[test]
fn spawn_env_overrides_stale_local_values_and_scrubs_retired_roles() {
    use std::collections::BTreeMap;
    use xmatrix_cli_core::bootstrap_prompts::{BootstrapPrompts, ENV};

    // Initial prompt & retired role scrubbing.
    let mut env = BTreeMap::from([
        ("XMATRIX_AGENT_PROFILE_IDENTITY".into(), "old".into()),
        (
            "XMATRIX_AGENT_ROLE_INITIAL_PROMPT".into(),
            "old init".into(),
        ),
    ]);
    for key in super::RETIRED_ROLE_ENV {
        env.insert(key.into(), "stale".into());
    }
    assert!(super::apply_spawn_initial_prompt(env.clone(), None).is_empty());
    let applied = super::apply_spawn_initial_prompt(env, Some("  registration instructions  "));
    assert_eq!(
        applied
            .get("XMATRIX_AGENT_ROLE_INITIAL_PROMPT")
            .map(String::as_str),
        Some("registration instructions")
    );
    assert!(!applied.contains_key("XMATRIX_AGENT_PROFILE_IDENTITY"));

    // Working mode.
    let mode_env = BTreeMap::from([("XMATRIX_AGENT_WORKING_MODE".into(), "cautious".into())]);
    assert!(
        super::apply_spawn_working_mode(mode_env.clone(), None)
            .unwrap()
            .is_empty()
    );
    let set = super::apply_spawn_working_mode(mode_env, Some("autonomous")).unwrap();
    assert_eq!(set["XMATRIX_AGENT_WORKING_MODE"], "autonomous");
    assert!(
        super::apply_spawn_working_mode(set, Some("reckless"))
            .unwrap_err()
            .to_string()
            .contains("reckless")
    );

    // Space rules page.
    let rules_env = BTreeMap::from([("XMATRIX_SPACE_RULES_PAGE_ID".into(), "stale".into())]);
    assert!(
        super::apply_spawn_space_rules(rules_env.clone(), None)
            .unwrap()
            .is_empty()
    );
    let set = super::apply_spawn_space_rules(rules_env, Some("page-1")).unwrap();
    assert_eq!(set["XMATRIX_SPACE_RULES_PAGE_ID"], "page-1");
    assert!(super::apply_spawn_space_rules(set, Some("page-1; rm -rf ~")).is_err());

    // Connected apps.
    let apps_env = BTreeMap::from([("XMATRIX_CONNECTED_APPS".into(), "Stale".into())]);
    assert!(
        super::apply_spawn_connected_apps(apps_env.clone(), &[])
            .unwrap()
            .is_empty()
    );
    let set =
        super::apply_spawn_connected_apps(apps_env, &["Gmail".into(), "App Store Connect".into()])
            .unwrap();
    assert_eq!(set["XMATRIX_CONNECTED_APPS"], "Gmail\nApp Store Connect");
    assert!(super::apply_spawn_connected_apps(set, &["Gmail\nrm -rf ~".into()]).is_err());

    // Bootstrap prompts replace local overrides and fail closed on unknown schema.
    let bp_env = BTreeMap::from([
        (ENV.into(), "stale Hub body".into()),
        ("XMATRIX_BOOTSTRAP_PROMPT".into(), "local override".into()),
        ("XMATRIX_DISABLE_BOOTSTRAP_PROMPT".into(), "1".into()),
    ]);
    assert!(
        super::apply_spawn_bootstrap_prompts(bp_env.clone(), None)
            .unwrap()
            .is_empty()
    );
    let mut prompts = BootstrapPrompts {
        bootstrap: "fresh Hub body {agent_name}".into(),
        ..BootstrapPrompts::default()
    };
    let applied = super::apply_spawn_bootstrap_prompts(bp_env, Some(&prompts)).unwrap();
    assert_eq!(applied.len(), 1);
    assert_eq!(
        BootstrapPrompts::from_json(&applied[ENV])
            .unwrap()
            .bootstrap,
        "fresh Hub body {agent_name}"
    );
    prompts.schema_version = 42;
    assert!(super::apply_spawn_bootstrap_prompts(applied, Some(&prompts)).is_err());
}

#[test]
fn managed_workspace_cwd_and_headless_wrapper_executable_selection() {
    let cwd = daemon_managed_workspace_cwd("space-1").expect("valid key");
    assert!(cwd.starts_with(dirs::home_dir().expect("home")));
    assert_eq!(
        cwd.parent().and_then(Path::file_name),
        Some(".xmatrix-management".as_ref())
    );
    assert_ne!(
        managed_workspace_leaf("space-1"),
        managed_workspace_leaf("agent-run-1")
    );
    assert_eq!(
        managed_workspace_leaf("space-1"),
        managed_workspace_leaf("space-1")
    );

    // Long composite keys hash into a 32-char lowercase hex leaf; colons map safely for Windows.
    let leaf = managed_workspace_leaf(
        "2d9154f7-6db1-416c-9bf0-0ae9e11792aa-agent-3633dad6-8f5a-4390-98c1-60a95f541f61-2b875169",
    );
    assert_eq!(leaf.len(), 32);
    assert!(
        leaf.chars()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
    );
    let colon_leaf = managed_workspace_leaf("msg-id:agent:profile-1");
    assert!(!colon_leaf.contains(':'));
    assert_ne!(colon_leaf, managed_workspace_leaf("msg-id-agent-profile-1"));
    for bad in ["../space", "space/child", "space\\child", " "] {
        assert!(
            daemon_managed_workspace_cwd(bad).is_err(),
            "accepted {bad:?}"
        );
    }

    // Headless wrapper prefers installed exe, falls back to exact running image, fails closed if neither exists.
    let current = std::env::current_exe().unwrap();
    let nonce = uuid::Uuid::new_v4();
    let missing = std::env::temp_dir().join(format!("xmatrix-missing-{nonce}"));
    let missing_proc = std::env::temp_dir().join(format!("xmatrix-missing-proc-{nonce}"));
    assert_eq!(
        select_headless_wrapper_executable(current.clone(), Some(&PathBuf::from("missing")))
            .unwrap(),
        current
    );
    assert_eq!(
        select_headless_wrapper_executable(missing.clone(), Some(&current)).unwrap(),
        current
    );
    assert!(
        select_headless_wrapper_executable(missing, Some(&missing_proc))
            .unwrap_err()
            .to_string()
            .contains("restart the daemon")
    );
}

#[test]
fn daemon_isolated_runtime_args_grok_resume_and_codex_sender_env() {
    assert_eq!(
        super::daemon_isolated_runtime_args("grok", &[]).unwrap(),
        vec!["--no-leader"]
    );
    assert_eq!(
        super::daemon_isolated_runtime_args("/Users/dev/.grok/bin/grok", &["--no-leader".into()])
            .unwrap(),
        vec!["--no-leader"]
    );
    assert!(super::daemon_isolated_runtime_args("grok", &["--leader".into()]).is_err());
    assert!(
        super::daemon_isolated_runtime_args("codex", &[])
            .unwrap()
            .is_empty()
    );

    let a = grok_resume_session_path("channel-1");
    assert_eq!(a, grok_resume_session_path("channel-1"));
    assert_ne!(a, grok_resume_session_path("channel-2"));
    assert!(a.to_string_lossy().contains("grok-resume"));

    let env: HashMap<_, _> = codex_app_agent_env(&test_serialized_agent("codex"))
        .into_iter()
        .collect();
    assert_eq!(
        env.get("XMATRIX_AGENT_NAME").map(String::as_str),
        Some("codex")
    );
    assert_eq!(
        env.get("XMATRIX_AGENT_ID").map(String::as_str),
        Some("agent-codex")
    );
    assert_eq!(
        env.get("XMATRIX_AGENT_INSTANCE_ID").map(String::as_str),
        Some("inst-codex")
    );
    assert_eq!(
        env.get("XMATRIX_AGENT_SESSION").map(String::as_str),
        Some("1")
    );
}

#[test]
fn acp_turn_cancellation_incompleteness_refusal_and_empty_turn_rules() {
    // Mid-turn abort cancellation.
    let detail = super::acp_turn_cancellation_detail(
        "Grok Build",
        &serde_json::json!({ "stopReason": "cancelled", "cancellation_category": "mid_turn_abort" }),
    )
    .expect("cancelled ACP result");
    let turn = super::CodexTurnResult {
        failure_reported_by_hub: false,
        local_output: String::new(),
        restart_after_turn: false,
        failed: true,
        failure_detail: Some(detail),
        usage: None,
        goal: None,
        model: None,
        acp_recovery: None,
    };
    assert!(super::acp_turn_result_is_cancelled(&turn));
    assert_eq!(
        turn.failure_detail.as_deref(),
        Some("Grok Build ACP turn cancelled: mid_turn_abort")
    );
    assert!(
        super::acp_turn_cancellation_detail(
            "Grok Build",
            &serde_json::json!({ "stopReason": "end_turn" })
        )
        .is_none()
    );

    // Incomplete stopReasons and error payloads.
    for (reason, why) in [
        ("max_tokens", "it reached its output token limit"),
        (
            "max_turn_requests",
            "it reached the number of model requests one turn may make",
        ),
        ("refusal", "the model refused to continue"),
    ] {
        let res = serde_json::json!({ "stopReason": reason });
        assert_eq!(
            super::acp_turn_incomplete_detail("Kimi Code", &res).as_deref(),
            Some(
                format!(
                    "Kimi Code stopped this turn before finishing: {why} (stopReason {reason})"
                )
                .as_str()
            )
        );
        assert!(super::acp_turn_cancellation_detail("Kimi Code", &res).is_none());
    }
    for finished in ["end_turn", "cancelled"] {
        assert!(
            super::acp_turn_incomplete_detail(
                "Kimi Code",
                &serde_json::json!({ "stopReason": finished })
            )
            .is_none()
        );
    }
    for (payload, needle) in [
        (
            serde_json::json!({ "stopReason": "resource_exhausted" }),
            "stopReason resource_exhausted",
        ),
        (
            serde_json::json!({ "isError": true, "message": "[resource_exhausted] Error" }),
            "resource_exhausted",
        ),
        (
            serde_json::json!({ "error": { "code": -32603, "message": "[resource_exhausted] Error" } }),
            "-32603",
        ),
    ] {
        assert!(
            super::acp_turn_incomplete_detail("Cursor", &payload)
                .is_some_and(|d| d.contains(needle))
        );
    }

    // Account refusals vs normal/long prose.
    assert_eq!(
        super::acp_account_refusal_detail("Cursor", "\nAdd a payment method to continue\n")
            .as_deref(),
        Some("Cursor refused the turn for its account: Add a payment method to continue")
    );
    assert_eq!(
        super::acp_account_refusal_detail("Cursor", "[resource_exhausted] Error").as_deref(),
        Some("Cursor refused the turn for its account: [resource_exhausted] Error")
    );
    let long = format!(
        "The checkout says: add a payment method to continue. {}",
        "x".repeat(300)
    );
    for ok_text in [
        "Done: sent the report.",
        "",
        "⟦doc under:#1 final⟧Hit resource_exhausted earlier.⟦/doc⟧",
        long.as_str(),
    ] {
        assert!(
            super::acp_account_refusal_detail("Cursor", ok_text).is_none(),
            "{ok_text}"
        );
    }

    // Empty turn checks: intentional silence allowed, activity allowed, Norn/missing-stopReason/notice/stderr fail.
    let tail = super::StderrTail::default();
    let end_turn = serde_json::json!({ "stopReason": "end_turn" });
    assert!(
        super::acp_empty_turn_failure_detail("Cursor", &end_turn, false, None, false, false, &tail)
            .is_none()
    );
    assert!(
        super::acp_empty_turn_failure_detail(
            "Cursor",
            &end_turn,
            true,
            Some("warn"),
            true,
            true,
            &tail
        )
        .is_none()
    );
    assert!(
        super::acp_empty_turn_failure_detail("Cursor", &end_turn, false, None, false, true, &tail)
            .is_some_and(|d| d.contains("no output or tool calls"))
    );
    assert!(
        super::acp_empty_turn_failure_detail(
            "Cursor",
            &serde_json::json!({}),
            false,
            None,
            false,
            false,
            &tail
        )
        .is_some_and(|d| d.contains("without stopReason or output"))
    );
    assert!(
        super::acp_empty_turn_failure_detail(
            "Cursor",
            &end_turn,
            false,
            Some("[resource_exhausted] Error"),
            false,
            false,
            &tail
        )
        .is_some_and(|d| d.contains("resource_exhausted"))
    );
    tail.push("[resource_exhausted] Error");
    assert!(
        super::acp_empty_turn_failure_detail("Cursor", &end_turn, false, None, true, false, &tail)
            .is_some_and(|d| d.contains("stderr: [resource_exhausted] Error"))
    );
}

#[test]
fn spawn_workspace_env_handles_management_in_place_and_worktree_precedence() {
    let assert_envs = |cmd: &std::process::Command,
                       machine: &str,
                       cwd: &str,
                       name: Option<&str>,
                       base_ref: Option<&str>| {
        let envs: std::collections::BTreeMap<_, _> = cmd
            .get_envs()
            .filter_map(|(k, v)| Some((k.to_str()?, v?.to_str()?)))
            .collect();
        for (k, expected) in [
            (run_worktree::SPAWN_WORKSPACE_MACHINE_ID_ENV, Some(machine)),
            (run_worktree::SPAWN_WORKSPACE_CWD_ENV, Some(cwd)),
            (run_worktree::SPAWN_WORKSPACE_NAME_ENV, name),
            (run_worktree::RUN_WORKTREE_BASE_REF_ENV, base_ref),
        ] {
            assert_eq!(envs.get(k).copied(), expected, "{k}");
        }
    };

    // 1. Management spawn.
    let mut cmd = std::process::Command::new("xmatrix");
    apply_spawn_workspace_env(
        &mut cmd,
        Some(DaemonRoutingWorkspace {
            machine_id: "machine-1",
            canonical_cwd: "/tmp/xmatrix-management/space-1/agent-1",
            display_name: "xMatrix management",
        }),
        None,
    );
    assert_envs(
        &cmd,
        "machine-1",
        "/tmp/xmatrix-management/space-1/agent-1",
        Some("xMatrix management"),
        None,
    );

    // 2. In-place registered spawn scrubs stale inherited env.
    let mut cmd = std::process::Command::new("xmatrix");
    cmd.env(
        run_worktree::SPAWN_WORKSPACE_MACHINE_ID_ENV,
        "stale-machine",
    )
    .env(run_worktree::SPAWN_WORKSPACE_CWD_ENV, "/stale/path")
    .env(run_worktree::SPAWN_WORKSPACE_NAME_ENV, "stale-name")
    .env(run_worktree::RUN_WORKTREE_BASE_REF_ENV, "stale-ref");
    apply_spawn_workspace_env(
        &mut cmd,
        Some(DaemonRoutingWorkspace {
            machine_id: "machine-1",
            canonical_cwd: "/work/my-project",
            display_name: "My Project",
        }),
        None,
    );
    assert_envs(
        &cmd,
        "machine-1",
        "/work/my-project",
        Some("My Project"),
        None,
    );

    // 3. Materialized run worktree keeps base_ref even if routing workspace is supplied.
    let wt = run_worktree::RunWorktreeSpawnEnv {
        base_machine_id: "machine-base".into(),
        base_canonical_cwd: "/work/base".into(),
        base_ref: "origin/main".into(),
    };
    let mut cmd = std::process::Command::new("xmatrix");
    apply_spawn_workspace_env(
        &mut cmd,
        Some(DaemonRoutingWorkspace {
            machine_id: "machine-other",
            canonical_cwd: "/work/other",
            display_name: "Should Not Win",
        }),
        Some(&wt),
    );
    assert_envs(
        &cmd,
        "machine-base",
        "/work/base",
        None,
        Some("origin/main"),
    );
}

#[test]
fn relay_retry_backoff_and_terminal_report_classification() {
    for (err, expected) in [
        (
            CliError::Relay(
                "WebSocket handshake failed: IO error: Connection reset by peer".into(),
            ),
            true,
        ),
        (
            CliError::Relay("Timed out waiting for registration response".into()),
            true,
        ),
        (CliError::RelayTransient("Not connected".into()), true),
        (
            CliError::Auth("Session refresh failed: error sending request for url".into()),
            true,
        ),
        (
            CliError::Relay(
                "Machine Daemon credential enrollment failed: error sending request for url".into(),
            ),
            true,
        ),
        (
            CliError::Relay("Invalid or expired auth token".into()),
            false,
        ),
        (
            CliError::Relay("Shutdown requested by server".into()),
            false,
        ),
        (CliError::Relay("Unexpected first message".into()), false),
        (
            CliError::Relay("Agent session request could not be completed".into()),
            false,
        ),
    ] {
        assert_eq!(is_retryable_initial_register_error(&err), expected, "{err}");
    }

    let bounded = CliError::Relay("Agent session request could not be completed".into());
    assert!(is_bounded_retryable_session_register_error(&bounded, 0));
    assert!(is_bounded_retryable_session_register_error(&bounded, 5));
    assert!(!is_bounded_retryable_session_register_error(&bounded, 6));
    assert!(!is_bounded_retryable_session_register_error(
        &CliError::Relay("Invalid or expired auth token".into()),
        0
    ));

    for (err, expected) in [
        (CliError::RelayTransient("Not connected".into()), true),
        (CliError::Relay("Response channel closed".into()), true),
        (
            CliError::Relay("Response timed out after 30000ms".into()),
            true,
        ),
        (CliError::Relay("channel access denied".into()), false),
        (
            CliError::Relay("Unexpected channel replay response".into()),
            false,
        ),
    ] {
        assert_eq!(is_retryable_relay_operation_error(&err), expected, "{err}");
    }

    // HTTP status outage vs refusal.
    for (status, retryable, expected) in
        [(503, true, true), (503, false, false), (403, false, false)]
    {
        let err = CliError::HttpStatus(Box::new(xmatrix_cli_core::error::HttpStatusError {
            status,
            code: None,
            retryable,
            message: "Machine Daemon credential enrollment failed: xMatrix is restarting".into(),
        }));
        assert_eq!(is_retryable_initial_register_error(&err), expected);
    }

    // Structured registration rejections override text heuristics.
    for retryable in [false, true] {
        let err: CliError = xmatrix_cli_core::error::AgentOperationError {
            message: "Agent session request could not be completed; timed out".into(),
            failure: protocol::AgentOperationFailure {
                code: if retryable {
                    "postgres_runtime_unavailable"
                } else {
                    "agent_run_forbidden"
                }
                .into(),
                stage: "relay.authenticate".into(),
                origin_stage: None,
                diagnostic_id: "diag_11111111-1111-4111-8111-111111111111".into(),
                retryable,
            },
        }
        .into();
        assert_eq!(is_retryable_initial_register_error(&err), retryable);
        assert_eq!(super::is_retryable_relay_operation_error(&err), retryable);
        assert!(!is_bounded_retryable_session_register_error(&err, 0));
    }

    // Backoff & poll bounds.
    let mut backoff = super::long_lived_register_backoff();
    for _ in 0..12 {
        assert!(backoff.next_delay() <= LONG_LIVED_REGISTER_RETRY_MAX);
    }
    assert_eq!(backoff.ceiling(), LONG_LIVED_REGISTER_RETRY_MAX);
    assert_eq!(next_daemon_control_poll_retry_delay_ms(1_000), 2_000);
    assert_eq!(
        next_daemon_control_poll_retry_delay_ms(DAEMON_CONTROL_POLL_RETRY_MAX_MS),
        DAEMON_CONTROL_POLL_RETRY_MAX_MS
    );
    assert_eq!(
        next_daemon_control_poll_retry_delay_ms(DAEMON_CONTROL_POLL_RETRY_MAX_MS + 1),
        DAEMON_CONTROL_POLL_RETRY_MAX_MS
    );
    const { assert!(DAEMON_CONTROL_REQUEST_TIMEOUT_MS > DAEMON_CONTROL_LONG_POLL_WAIT_MS) };
    assert_eq!(super::DAEMON_CONTROL_FALLBACK_BATCH_MAX_COMMANDS, 5);

    // Terminal vs retryable report rejections.
    for (err, terminal) in [
        (CliError::Relay("Machine Daemon report failed: run_not_found".into()), true),
        (CliError::Relay("Machine Daemon report run is not owned by this principal".into()), true),
        (CliError::Http("The Machine request could not be processed. (code=runtime.authority_rejected, retryable=false, status=404)".into()), true),
        (CliError::Http("The Machine request could not be processed. (code=runtime.authority_rejected, retryable=true, status=503)".into()), false),
        (CliError::Http("The Machine request could not be processed. (code=runtime.authority_rejected, retryable=false, status=403)".into()), false),
        (CliError::Http("error sending request: client error (Connect): tls handshake eof".into()), false),
        (CliError::Relay("Timed out awaiting terminal Run finalization".into()), false),
    ] {
        assert_eq!(daemon_report_terminal_rejection(&err), terminal, "{err}");
    }
}

#[test]
fn daemon_command_result_replay_rebinding_and_lease_checks() {
    // 1. Receiving a command leaves no local state on disk.
    let (results, root) = test_command_results("deliver");
    let stop_cmd = test_stop_command_json("control-deliver-1");
    for _ in 0..2 {
        assert!(matches!(
            super::dispatch_daemon_command(&results, &stop_cmd).unwrap(),
            super::CommandResultDispatch::Execute(id) if id == "control-deliver-1"
        ));
    }
    assert!(!root.join("results").exists());

    // 2. Unconfirmed result replays under the new claim lease; confirmation clears it.
    let (results, _root) = test_command_results("replay");
    let mut spawn_val = test_spawn_wire(serde_json::json!({
        "requestId": "control-replay-1",
        "workspace": test_daemon_workspace_value(),
        "relayLease": test_relay_lease_json("owner:old", 2, 3, 229),
    }));
    let old_result: super::MachineDaemonReport = serde_json::from_value(serde_json::json!({
        "type": "machine_spawn_result",
        "requestId": "control-replay-1",
        "machineId": "machine-1",
        "canonicalCwd": "/srv/xmatrix",
        "channelId": "channel",
        "agentName": "Agent",
        "ok": false,
        "error": "connection epoch changed before agent spawn",
        "relayLease": test_relay_lease_json("owner:old", 2, 3, 229),
    }))
    .unwrap();
    super::keep_command_result(&results, "control-replay-1", &old_result);
    spawn_val["relayLease"] = test_relay_lease_json("owner:new", 8, 19, 230);
    let new_command: super::MachineDaemonCommand = serde_json::from_value(spawn_val).unwrap();
    let rebound = match super::dispatch_daemon_command(&results, &new_command).unwrap() {
        super::CommandResultDispatch::Replay { control_id, report } => {
            assert_eq!(control_id, "control-replay-1");
            report
        }
        super::CommandResultDispatch::Execute(_) => panic!("unconfirmed result must replay"),
    };
    let val = serde_json::to_value(&rebound).unwrap();
    assert_eq!(val["error"], "connection epoch changed before agent spawn");
    assert_eq!(val["relayLease"]["leaseOwner"], "owner:new");
    assert_eq!(val["relayLease"]["leaseGeneration"], 8);
    assert_eq!(val["relayLease"]["entityVersion"], 19);
    assert_eq!(val["relayLease"]["daemonEpoch"], 230);
    super::keep_command_result(&results, "control-replay-1", &rebound);
    assert_eq!(
        results.all_unconfirmed()[0]["relayLease"]["daemonEpoch"],
        230
    );
    results.confirmed("control-replay-1");
    assert!(matches!(
        super::dispatch_daemon_command(&results, &new_command).unwrap(),
        super::CommandResultDispatch::Execute(_)
    ));

    // 3. Unusable stored result only reruns its own command.
    let (results, _root) = test_command_results("unusable");
    results
        .keep("control-good", &serde_json::json!({ "type": "machine_stop_result", "requestId": "control-good", "ok": true }))
        .unwrap();
    results
        .keep(
            "control-foreign",
            &serde_json::json!({ "type": "a_report_this_cli_does_not_know" }),
        )
        .unwrap();
    assert!(matches!(
        super::dispatch_daemon_command(&results, &test_stop_command_json("control-foreign"))
            .unwrap(),
        super::CommandResultDispatch::Execute(_)
    ));
    assert!(results.unconfirmed("control-foreign").is_none());
    assert!(matches!(
        super::dispatch_daemon_command(&results, &test_stop_command_json("control-good")).unwrap(),
        super::CommandResultDispatch::Replay { .. }
    ));

    // 4. Successful effect replay clears stale registry causality.
    let cmd2: super::MachineDaemonCommand =
        serde_json::from_value(test_spawn_wire(serde_json::json!({
            "requestId": "control-replay-2",
            "workspace": test_daemon_workspace_value(),
            "relayLease": test_relay_lease_json("owner:new", 4, 9, 12),
        })))
        .unwrap();
    let old_ok: super::MachineDaemonReport = serde_json::from_value(serde_json::json!({
        "type": "machine_spawn_result",
        "requestId": "control-replay-2",
        "machineId": "machine-1",
        "canonicalCwd": "/srv/xmatrix",
        "channelId": "channel",
        "agentName": "Agent",
        "ok": true,
        "pid": 42,
        "registryConnectionEpoch": 11,
        "registrySequence": 7,
        "relayLease": test_relay_lease_json("owner:old", 3, 7, 11),
    }))
    .unwrap();
    let rebound2 =
        serde_json::to_value(super::rebind_replayed_command_result(old_ok, &cmd2).unwrap())
            .unwrap();
    assert_eq!(rebound2["relayLease"]["daemonEpoch"], 12);
    assert!(rebound2.get("registryConnectionEpoch").is_none());
    assert!(rebound2.get("registrySequence").is_none());

    // 5. Reconnect completion lease check.
    let live = |epoch: u64| epoch == 67;
    assert!(super::completion_lease_is_current(
        &serde_json::json!({ "type": "machine_spawn_result", "requestId": "c:1", "relayLease": { "daemonEpoch": 67, "leaseGeneration": 2 } }),
        live
    ));
    assert!(!super::completion_lease_is_current(
        &serde_json::json!({ "type": "machine_spawn_result", "requestId": "c:1", "relayLease": { "daemonEpoch": 66, "leaseGeneration": 2 } }),
        live
    ));
    assert!(super::completion_lease_is_current(
        &serde_json::json!({ "type": "machine_stop_result", "requestId": "c:2" }),
        live
    ));
}

#[tokio::test]
async fn daemon_spawn_admission_authority_and_lease_margins() {
    // HTTP admission payload.
    let http_payload = super::daemon_command_http_admission_payload(
        super::MachineDaemonReport::MachineCommandAdmitted {
            request_id: "admit:control-1".into(),
            control_id: "control-1".into(),
            launch_id: Some("launch-1".into()),
            channel_id: Some("channel-1".into()),
            admitted_at: Some("2026-09-04T00:00:00Z".into()),
            relay_lease: super::MachineDaemonCommandLease {
                lease_owner: "owner-1".into(),
                lease_generation: 2,
                entity_version: 3,
                daemon_epoch: 4,
            },
        },
    )
    .unwrap();
    assert_eq!(http_payload["requestId"], "control-1");
    assert_eq!(http_payload["launchId"], "launch-1");
    assert_eq!(http_payload["relayLease"]["daemonEpoch"], 4);

    // Combined spawn admission with exact authority.
    let lease = test_relay_lease_json("owner-1", 2, 3, 4);
    let reg = test_registration_wire(
        "codex",
        serde_json::json!(["workspace-1"]),
        serde_json::json!([]),
    );
    let cmd: super::MachineDaemonCommand =
        serde_json::from_value(test_spawn_wire(serde_json::json!({
            "requestId": "control-1",
            "launchId": "launch-1",
            "executionKey": "execution-1",
            "workspace": test_daemon_workspace_value(),
            "registration": reg,
            "agentBackend": "acp",
            "agentPresetId": "custom",
            "agentAcpArgs": ["acp"],
            "requestReviewer": "owner",
            "context": { "requestedModel": "exact-model", "requestedEffort": "high" },
            "relayLease": lease,
        })))
        .unwrap();
    let intent = super::DaemonSpawnRequest::from_command(cmd.clone()).unwrap();
    assert_eq!(intent.requested_model.as_deref(), Some("exact-model"));
    assert_eq!(intent.requested_effort.as_deref(), Some("high"));
    assert_eq!(intent.agent_backend.as_deref(), Some("acp"));
    assert_eq!(intent.agent_preset_id.as_deref(), Some("custom"));
    assert_eq!(intent.agent_acp_args, vec!["acp"]);
    assert!(super::daemon_spawn_has_combined_admission_authority(&cmd));
    let payload = super::daemon_spawn_admission_payload(&cmd).unwrap();
    assert_eq!(payload["requestId"], "control-1");
    assert_eq!(payload["launchId"], "launch-1");
    assert_eq!(payload["registration"]["key"]["harness"], "codex");
    assert_eq!(payload["workspace"]["canonicalCwd"], "/srv/xmatrix");
    assert!(
        payload["admittedAt"]
            .as_str()
            .is_some_and(|v| !v.is_empty())
    );
    assert!(payload.get("prompt").is_none());

    // Unbound spawns (with or without launchId) are never admitted.
    for launch_id in [None, Some("launch-1")] {
        let mut wire = test_spawn_wire(serde_json::json!({
            "requestId": "control-1",
            "executionKey": "execution-1",
            "workspace": test_daemon_workspace_value(),
            "relayLease": lease,
        }));
        if let Some(id) = launch_id {
            wire["launchId"] = serde_json::json!(id);
        }
        let unbound: super::MachineDaemonCommand = serde_json::from_value(wire).unwrap();
        assert!(!super::daemon_spawn_has_combined_admission_authority(
            &unbound
        ));
        assert!(super::daemon_spawn_admission_payload(&unbound).is_err());
        let intent = super::DaemonSpawnRequest::from_command(unbound).unwrap();
        assert!(super::resolve_registration_spawn(&intent, "machine-1").is_err());
    }

    // Registered reborn spawn without launchId is admitted by lease preflight.
    let reborn: super::MachineDaemonCommand = serde_json::from_value(test_spawn_wire(serde_json::json!({
        "requestId": "reborn:1-spawn:abc",
        "runId": "channel-1:3#2",
        "instanceId": "channel-1:3",
        "identityId": "channel-1:3",
        "executionKey": "exec:reborn:abc",
        "resume": true,
        "runtime": "claude",
        "workspace": test_daemon_workspace_value(),
        "registration": {
            "schemaVersion": 1,
            "key": { "spaceId": "space", "ownerUserId": "owner-1", "machineId": "machine-1", "harness": "claude" },
            "runId": "channel-1:3#2", "instanceId": "channel-1:3", "allocationId": "allocation-1",
            "authorizationDigest": "a".repeat(64), "environmentVersion": 1,
            "resources": { "workspaces": [], "models": [], "secrets": [], "capabilities": [] },
        },
        "relayLease": lease,
    })))
    .unwrap();
    assert!(super::daemon_spawn_has_combined_admission_authority(
        &reborn
    ));
    let reborn_payload = super::daemon_spawn_admission_payload(&reborn).unwrap();
    assert!(reborn_payload.get("launchId").is_none());
    assert_eq!(reborn_payload["runId"], "channel-1:3#2");
    assert_eq!(
        reborn_payload["registration"]["allocationId"],
        "allocation-1"
    );

    // Terminal vs admitted response parsing.
    let rejected: super::DaemonSpawnAdmissionResponse = serde_json::from_value(serde_json::json!({
        "ok": false, "terminal": true, "leaseUntil": "2026-09-05T00:01:00Z", "error": "workspace authority changed"
    }))
    .unwrap();
    assert!(rejected.terminal && rejected.token.is_none());
    assert_eq!(
        rejected.error.as_deref(),
        Some("workspace authority changed")
    );
    let admitted: super::DaemonSpawnAdmissionResponse = serde_json::from_value(serde_json::json!({
        "ok": true, "leaseUntil": "2026-09-05T00:01:00Z", "token": "run-token"
    }))
    .unwrap();
    assert!(admitted.ok && admitted.token.as_deref() == Some("run-token"));

    // Lease timing margins and bounded timeout.
    const {
        assert!(
            DAEMON_COMMAND_ADMISSION_REQUEST_TIMEOUT_SECS < DAEMON_COMMAND_LEASE_RENEWED_TTL_SECS
        )
    };
    const {
        assert!(
            DAEMON_COMMAND_LEASE_RENEW_REQUEST_TIMEOUT_SECS
                < DAEMON_COMMAND_LEASE_RENEW_INTERVAL_SECS
        )
    };
    const {
        assert!(
            DAEMON_COMMAND_LEASE_RENEW_INTERVAL_SECS
                + DAEMON_COMMAND_LEASE_RENEW_REQUEST_TIMEOUT_SECS
                < DAEMON_COMMAND_LEASE_RENEW_FAILURE_WINDOW_SECS
        );
    }
    const {
        assert!(
            DAEMON_COMMAND_LEASE_RENEW_FAILURE_WINDOW_SECS
                + DAEMON_COMMAND_LEASE_RENEW_REQUEST_TIMEOUT_SECS
                < DAEMON_COMMAND_LEASE_RENEWED_TTL_SECS
        );
    }
    let timed_out = super::with_daemon_command_admission_timeout::<()>(
        "combined spawn admission",
        Duration::from_millis(1),
        std::future::pending(),
    )
    .await;
    assert!(matches!(
        timed_out,
        Err(CliError::RelayTransient(msg)) if msg == "combined spawn admission timed out after 1ms"
    ));
}

#[test]
fn daemon_self_update_policy_gate_and_skip_reporting() {
    assert_eq!(
        daemon_self_update_timeout("startup"),
        Duration::from_secs(15)
    );
    assert_eq!(
        daemon_self_update_timeout("notice"),
        Duration::from_secs(120)
    );

    for (channel, latest, current, expected) in [
        ("stable", "2.3.0", "2.2.0", true),
        ("stable", "2.3.0", "2.3.0", false),
        ("stable", "2.2.0", "2.3.0", false),
        ("dev", "2.2.1-beta.20", "2.2.1-beta.9", true),
        ("dev", "2.2.1-beta.20", "2.1.1-beta.23+abc", true),
        ("dev", "2.3.1-beta.1", "2.3.0", false),
        ("stable", "2.3.0", "2.2.1-beta.20", false),
        ("stable", "not-a-version", "2.2.0", false),
    ] {
        assert_eq!(
            cli_release_notice_applies(channel, latest, current),
            expected
        );
    }

    assert_eq!(
        cli_update_status("checking", None, None),
        serde_json::json!({ "state": "checking" })
    );
    assert_eq!(
        cli_update_status("installing", Some("2.3.2"), None),
        serde_json::json!({ "state": "installing", "version": "2.3.2" })
    );
    assert_eq!(
        cli_update_status("failed", None, Some("checksum mismatch")),
        serde_json::json!({ "state": "failed", "error": "checksum mismatch" })
    );

    let gate = DaemonCliUpdateGate::default();
    assert!(gate.hold().is_none());
    gate.record(Some("checksum mismatch".into()));
    let (remaining, err) = gate.hold().unwrap();
    assert_eq!(err, "checksum mismatch");
    assert!(!remaining.is_zero());
    gate.record(None);
    assert!(gate.hold().is_none());

    // Skip env var reports explicit failure status.
    let _env = EnvGuard::new().set("XMATRIX_SKIP_DAEMON_SELF_UPDATE", "1");
    let reports = std::sync::Mutex::new(Vec::new());
    let attempt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(daemon_self_update_attempt(
            "https://hub.invalid",
            None,
            "notice",
            &|status| reports.lock().unwrap().push(status),
        ));
    assert!(matches!(
        attempt,
        DaemonSelfUpdateAttempt::Failed(ref err) if err.contains("XMATRIX_SKIP_DAEMON_SELF_UPDATE")
    ));
    let reports = reports.into_inner().unwrap();
    assert_eq!(reports.len(), 1);
    assert_eq!(reports[0]["state"], "failed");
}

#[test]
fn daemon_spawn_cwd_guards_platform_defaults_and_broker_helpers() {
    let absolute = std::env::temp_dir().join("xmatrix-workspace");
    assert_eq!(
        daemon_spawn_cwd_from_values(true, Some(&format!(" {} ", absolute.display()))),
        Some(absolute)
    );
    assert_eq!(
        daemon_spawn_cwd_from_values(true, Some("relative/path")),
        None
    );
    assert_eq!(
        daemon_spawn_cwd_from_values(false, Some("/tmp/xmatrix-workspace")),
        None
    );
    let prepared = PathBuf::from("/tmp/xmatrix-prepared-cwd");
    assert_eq!(external_registration_cwd(Some(&prepared)), Some(prepared));

    for (headless, id, tool, expected, mismatch) in [
        (
            true,
            Some("agent:user:stable"),
            "workflow",
            Some("claude"),
            true,
        ),
        (
            true,
            Some("agent:user:stable"),
            "claude",
            Some("claude"),
            false,
        ),
        (
            false,
            Some("agent:user:stable"),
            "workflow",
            Some("claude"),
            false,
        ),
        (true, None, "workflow", Some("claude"), false),
        (
            true,
            Some("agent:user:stable"),
            "codex",
            Some("/home/me/.local/bin/codex"),
            false,
        ),
        (
            true,
            Some("agent:user:stable"),
            "/home/me/.local/bin/codex",
            Some("/home/me/.local/bin/codex"),
            false,
        ),
        (
            true,
            Some("agent:user:stable"),
            "codex.exe",
            Some("C:\\Users\\me\\.local\\bin\\codex.exe"),
            false,
        ),
        (
            true,
            Some("agent:user:stable"),
            "codex",
            Some("C:\\tools\\CODEX.EXE"),
            false,
        ),
        (
            true,
            Some("agent:user:stable"),
            "claude",
            Some("/home/me/.local/bin/codex"),
            true,
        ),
    ] {
        assert_eq!(
            headless_identity_runtime_mismatch_from_values(headless, id, tool, expected),
            mismatch,
            "{tool} vs {expected:?}"
        );
    }

    assert_ne!(default_downstream_kkp_flags("codex"), 0);
    assert_ne!(default_downstream_kkp_flags("CODEX.EXE"), 0);
    assert_eq!(default_downstream_kkp_flags("bash"), 0);
    assert_eq!(default_downstream_kkp_flags("claude"), 0);

    let u1 = reqwest::Url::parse(
        "https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-1?token=one",
    )
    .unwrap();
    let u2 = reqwest::Url::parse(
        "https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-1?token=two",
    )
    .unwrap();
    assert_eq!(
        cached_attachment_fetch_path(&u1, "png"),
        cached_attachment_fetch_path(&u2, "png")
    );
    for (mime, ext) in [
        ("image/png", Some("png")),
        ("image/jpeg", Some("jpg")),
        ("image/webp", Some("webp")),
        ("image/gif", Some("gif")),
        ("text/html", None),
    ] {
        assert_eq!(image_extension_for_mime_type(mime), ext);
    }

    assert!(daemon_broker_binding_from_values(None, None).is_none());
    assert!(daemon_broker_binding_from_values(Some("http://127.0.0.1:1"), None).is_none());
    for (url, cap) in [
        ("http://127.0.0.1:12345", "capability"),
        ("http://127.0.0.1:23456", "request-capability"),
    ] {
        assert_eq!(
            daemon_broker_binding_from_values(
                Some(&format!(" {url}/ ")),
                Some(&format!(" {cap} "))
            ),
            Some((url.into(), cap.into()))
        );
    }

    let active = std::sync::atomic::AtomicBool::new(false);
    assert!(try_begin_daemon_run_report_maintenance(&active));
    assert!(!try_begin_daemon_run_report_maintenance(&active));
    active.store(false, std::sync::atomic::Ordering::Release);
    assert!(try_begin_daemon_run_report_maintenance(&active));

    // Parallel transport milestone records startup_steps without regressing runtime phase.
    let root = TempDir::new("xmatrix-parallel-status");
    let status_path = root.join("status.json");
    super::write_daemon_run_status_marker_to_path(&status_path, "relay_registering", false, None);
    super::write_daemon_run_status_marker_to_path(
        &status_path,
        "turn_running",
        false,
        Some("active turn"),
    );
    super::write_daemon_run_status_marker_to_path(
        &status_path,
        "relay_registered",
        false,
        Some("antigravity"),
    );
    let marker = super::read_daemon_run_status_marker(Some(&status_path)).unwrap();
    assert_eq!(marker.phase, "turn_running");
    assert_eq!(marker.detail.as_deref(), Some("active turn"));
    assert!(
        marker
            .startup_steps
            .iter()
            .any(|s| s.phase == "relay_registered")
    );
    for (current, incoming, preserve) in [
        ("turn_running", "relay_registered", true),
        ("acp_app_ready", "channel_join_retrying", true),
        ("relay_registering", "relay_registered", false),
        ("turn_running", "turn_completed", false),
    ] {
        assert_eq!(
            super::should_preserve_advanced_runtime_phase(current, incoming),
            preserve
        );
    }
}

#[test]
fn nested_unknown_subcommand_leaves_parent_run_status_untouched() {
    use clap::Parser;
    let root = TempDir::new("nested-cmd");
    let status_path = root.join("run.status.json");
    write_daemon_run_status_marker_to_path(&status_path, "turn_running", false, None);
    let before = std::fs::read(&status_path).unwrap();
    let status = status_path.display().to_string();
    let _env = EnvGuard::new().set_many([
        ("XMATRIX_HEADLESS", "1"),
        ("XMATRIX_RUN_ID", "run"),
        ("XMATRIX_AGENT_IDENTITY_ID_OVERRIDE", "agent:user:stable"),
        ("XMATRIX_SPAWN_RUNTIME", "grok"),
        ("XMATRIX_RUN_STATUS_FILE", status.as_str()),
        ("XMATRIX_BIN", "/opt/xmatrix/bin/xmatrix"),
    ]);

    let result = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(super::run(xmatrix_cli_args::Cli::parse_from([
            "xmatrix",
            "future_subcommand",
            "read",
        ])));
    let refusal = result.unwrap_err().to_string();
    assert!(
        refusal.contains("nested xmatrix runtime 'future_subcommand'; expected 'grok'"),
        "{refusal}"
    );
    assert!(
        refusal.contains("/opt/xmatrix/bin/xmatrix future_subcommand"),
        "{refusal}"
    );
    assert_eq!(std::fs::read(&status_path).unwrap(), before);
}

#[cfg(unix)]
#[test]
fn detach_daemon_child_process_starts_new_process_group() {
    let mut command = std::process::Command::new("sh");
    command
        .arg("-c")
        .arg("printf '%s %s' $$ $(ps -o pgid= -p $$)")
        .stdout(std::process::Stdio::piped());
    super::detach_daemon_child_process(&mut command);
    let output = command.output().unwrap();
    assert!(output.status.success());
    let stdout = String::from_utf8(output.stdout).unwrap();
    let mut parts = stdout.split_whitespace();
    let pid = parts.next().unwrap().parse::<u32>().unwrap();
    let pgid = parts.next().unwrap().parse::<u32>().unwrap();
    assert_eq!(pgid, pid);
}

#[cfg(windows)]
#[test]
fn detached_daemon_child_stays_inside_scheduler_job() {
    assert_eq!(
        super::windows_daemon_child_creation_flags(),
        0x0000_0200 | 0x0000_0008
    );
}

#[test]
fn git_credential_grants_pool_identity_and_revocation() {
    use super::{
        DaemonGitCredentialGrantState, github_repository_of_pool_identity,
        issue_git_credential_grant, resolve_git_credential_grant,
        revoke_git_credential_grants_for_run,
    };
    use std::sync::Mutex;

    let state = |run_id: &str, channel: &str, repo: &str| DaemonGitCredentialGrantState {
        channel_id: channel.into(),
        run_id: run_id.into(),
        execution_key: format!("exec-{run_id}"),
        repository: repo.into(),
    };

    // Isolation, case-insensitive repo match, unknown capability, repeatability.
    let table = Arc::new(Mutex::new(HashMap::from([
        (
            "cap-a".into(),
            state("run-a", "channel-a", "lambdalabshq/xmatrix"),
        ),
        (
            "cap-b".into(),
            state("run-b", "channel-b", "SpaceB/service"),
        ),
    ])));
    for (cap, repo, expected_channel) in [
        ("cap-a", "LambdaLabsHQ/xmatrix", Some("channel-a")),
        ("cap-a", "lambdalabshq/XMATRIX", Some("channel-a")),
        ("cap-a", "lambdalabshq/xmatrix-other", None),
        ("cap-a", "SpaceB/service", None),
        ("cap-b", "lambdalabshq/xmatrix", None),
        ("cap-b", "SpaceB/service", Some("channel-b")),
        ("cap-unknown", "LambdaLabsHQ/xmatrix", None),
    ] {
        let got = resolve_git_credential_grant(&table, cap, repo);
        assert_eq!(
            got.as_ref().map(|g| g.channel_id.as_str()),
            expected_channel,
            "{cap} -> {repo}"
        );
    }
    for _ in 0..3 {
        assert!(resolve_git_credential_grant(&table, "cap-a", "LambdaLabsHQ/xmatrix").is_some());
    }

    // Pool identity parsing.
    assert_eq!(
        github_repository_of_pool_identity("github.com/lambdalabshq/xmatrix").as_deref(),
        Some("lambdalabshq/xmatrix")
    );
    for invalid in [
        "gitlab.com/lambdalabshq/xmatrix",
        "github.com/lambdalabshq",
        "github.com/lambdalabshq/xmatrix/extra",
        "github.com/",
        "ssh://github.com/lambdalabshq/xmatrix",
        "",
    ] {
        assert_eq!(
            github_repository_of_pool_identity(invalid),
            None,
            "{invalid:?}"
        );
    }

    // Revocation removes only the ended run's capability.
    let issued = Arc::new(Mutex::new(HashMap::new()));
    let c1 = issue_git_credential_grant(&issued, state("run-1", "channel-a", "org/repo")).unwrap();
    let c2 = issue_git_credential_grant(&issued, state("run-2", "channel-a", "org/repo")).unwrap();
    assert!(resolve_git_credential_grant(&issued, &c1, "org/repo").is_some());
    revoke_git_credential_grants_for_run(&issued, "run-1", "exec-run-1");
    assert_eq!(resolve_git_credential_grant(&issued, &c1, "org/repo"), None);
    assert!(resolve_git_credential_grant(&issued, &c2, "org/repo").is_some());
}

fn with_run_token_fixture<F: std::future::Future<Output = ()>>(
    run: impl FnOnce() -> F + std::panic::UnwindSafe,
) {
    let root = TempDir::new("token-refresh");
    let _env = EnvGuard::new()
        .set("XMATRIX_CONFIG_DIR", &root)
        .remove(super::DAEMON_AUTH_URL_ENV)
        .remove(super::DAEMON_AUTH_CAPABILITY_ENV);
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            let _ = rustls::crypto::ring::default_provider().install_default();
            run().await;
        });
}

async fn fresh_run_token_fixture() -> tokio::task::JoinHandle<()> {
    let broker = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    unsafe {
        std::env::set_var(
            super::DAEMON_AUTH_URL_ENV,
            format!("http://{}", broker.local_addr().unwrap()),
        );
        std::env::set_var(super::DAEMON_AUTH_CAPABILITY_ENV, "fixture-capability");
    }
    tokio::spawn(async move {
        let (mut stream, _) = broker.accept().await.unwrap();
        let req = super::read_daemon_local_http_request(&mut stream)
            .await
            .unwrap();
        assert_eq!(req.path, "/auth/token");
        assert_eq!(
            req.headers["x-xmatrix-auth-capability"],
            "fixture-capability"
        );
        super::write_daemon_auth_broker_response(
            &mut stream,
            "200 OK",
            r#"{"token":"fresh-token"}"#,
        )
        .await;
    })
}

async fn run_token_relay_fixture() -> (tokio::net::TcpListener, AgentInstanceConnectionClient) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let relay = AgentInstanceConnectionClient::new(
        format!("ws://{}", listener.local_addr().unwrap()),
        "expired-token".into(),
        "codex".into(),
        "codex".into(),
        None,
    );
    (listener, relay)
}

async fn run_registration_fixture(
    listener: &tokio::net::TcpListener,
    expected_token: &str,
    refusal: Option<&str>,
) -> (
    tokio_tungstenite::WebSocketStream<tokio::net::TcpStream>,
    Value,
) {
    use futures_util::{SinkExt, StreamExt};
    let (stream, _) = listener.accept().await.unwrap();
    let mut socket = tokio_tungstenite::accept_async(stream).await.unwrap();
    let req: Value =
        serde_json::from_str(&socket.next().await.unwrap().unwrap().into_text().unwrap()).unwrap();
    assert_eq!(req["token"], expected_token);
    let response = if let Some(code) = refusal {
        AgentInstanceServerMessage::Error {
            request_id: None,
            message: "Registration refused".into(),
            failure: Some(protocol::AgentOperationFailure {
                code: code.into(),
                stage: "relay.authenticate".into(),
                origin_stage: None,
                diagnostic_id: "diag_11111111-1111-4111-8111-111111111111".into(),
                retryable: false,
            }),
        }
    } else {
        AgentInstanceServerMessage::AgentInstanceConnected {
            agent: test_serialized_agent("codex"),
            peers: vec![],
            hub_version: None,
            hub_release_channel: None,
            hub_capabilities: None,
        }
    };
    socket
        .send(tokio_tungstenite::tungstenite::Message::Text(
            serde_json::to_string(&response).unwrap().into(),
        ))
        .await
        .unwrap();
    (socket, req)
}

#[test]
fn a_refused_run_credential_is_refreshed_once_before_registering_again() {
    with_run_token_fixture(|| async {
        for final_code in [
            None,
            Some("agent_run_credential_invalid"),
            Some("agent_run_forbidden"),
        ] {
            let refresh = fresh_run_token_fixture().await;
            let (listener, relay) = run_token_relay_fixture().await;
            let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
            let server = tokio::spawn(async move {
                for (attempt, expected) in ["expired-token", "fresh-token"].into_iter().enumerate()
                {
                    let refusal = if attempt == 0 {
                        Some("agent_run_credential_invalid")
                    } else {
                        final_code
                    };
                    let (_socket, _) = run_registration_fixture(&listener, expected, refusal).await;
                    if attempt == 1 {
                        let _ = stopped.await;
                        break;
                    }
                }
            });
            let result = tokio::time::timeout(
                Duration::from_secs(5),
                super::register_long_lived_relay(&relay, "fixture", true),
            )
            .await
            .expect("refusal cannot cause unbounded retry");
            if let Some(code) = final_code {
                assert_eq!(result.unwrap_err().operation_failure().unwrap().code, code);
            } else {
                assert_eq!(result.unwrap().0.name, "codex");
                relay.disconnect();
            }
            let _ = stop.send(());
            server.await.unwrap();
            refresh.await.unwrap();
        }
    });
}

#[test]
fn reconnect_refreshes_a_refused_run_token_without_waiting_for_the_periodic_timer() {
    with_run_token_fixture(|| async {
        for code in ["agent_run_credential_invalid", "agent_run_forbidden"] {
            let should_refresh = code == "agent_run_credential_invalid";
            let mut refresh = fresh_run_token_fixture().await;
            let (listener, mut relay) = run_token_relay_fixture().await;
            let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
            let server = tokio::spawn(async move {
                let last = if should_refresh {
                    "fresh-token"
                } else {
                    "expired-token"
                };
                for (attempt, expected) in ["expired-token", "expired-token", last]
                    .into_iter()
                    .enumerate()
                {
                    let (mut socket, req) = run_registration_fixture(
                        &listener,
                        expected,
                        (attempt == 1).then_some(code),
                    )
                    .await;
                    if attempt > 0 {
                        assert_eq!(req["runContext"]["previousInstanceId"], "inst-codex");
                    }
                    if attempt == 0 {
                        socket.close(None).await.unwrap();
                    }
                    if attempt == 2 {
                        let _ = stopped.await;
                        break;
                    }
                }
            });
            let mut events = relay.event_rx.take().unwrap();
            relay.register().await.unwrap();
            let relay = Arc::new(relay);
            let renewer = super::spawn_daemon_auth_token_refresh(relay.clone(), "fixture");
            let recovered = tokio::time::timeout(Duration::from_secs(10), async {
                while let Some(ev) = events.recv().await {
                    if let AgentInstanceConnectionEvent::Reconnected { agent, .. } = ev {
                        assert_eq!(agent.instance_id.as_deref(), Some("inst-codex"));
                        return;
                    }
                }
                panic!("connection events ended before reconnect");
            })
            .await;
            relay.disconnect();
            renewer.abort();
            let _ = stop.send(());
            recovered.expect("reconnect must recover promptly");
            server.await.unwrap();
            if should_refresh {
                refresh.await.unwrap();
            } else {
                assert!(
                    tokio::time::timeout(Duration::from_millis(100), &mut refresh)
                        .await
                        .is_err()
                );
                refresh.abort();
            }
        }
    });
}

#[tokio::test]
async fn a_wall_clock_wait_ends_once_its_time_has_passed() {
    let past = std::time::SystemTime::now() - Duration::from_secs(25 * 3600);
    tokio::time::timeout(
        Duration::from_secs(1),
        super::wait_until_wall_clock(past, Duration::from_secs(15)),
    )
    .await
    .expect("past deadline returns immediately");
    let soon = std::time::SystemTime::now() + Duration::from_millis(50);
    tokio::time::timeout(
        Duration::from_secs(2),
        super::wait_until_wall_clock(soon, Duration::from_millis(10)),
    )
    .await
    .expect("near deadline reached");
}

#[test]
fn a_run_sidecar_written_before_space_id_existed_still_loads() {
    let legacy: DaemonRequestAgentContext = serde_json::from_value(serde_json::json!({
        "agentName": "claude-legend", "channelId": "channel-1", "workspaceCwd": "/tmp/slot", "requestReviewer": "owner"
    }))
    .unwrap();
    assert_eq!(legacy.space_id, "");
    assert_eq!(legacy.agent_name, "claude-legend");

    let current: DaemonRequestAgentContext = serde_json::from_value(serde_json::json!({
        "agentName": "claude-legend", "spaceId": "space-7", "channelId": "channel-1",
        "workspaceCwd": "/tmp/slot", "requestReviewer": "owner", "sandboxed": false
    }))
    .unwrap();
    assert_eq!(current.space_id, "space-7");
}

#[test]
fn a_registration_launch_adds_exactly_its_access_grant() {
    let wire = |harness: Value, access: Option<Value>| {
        let id = harness["id"].as_str().unwrap().to_string();
        let mut w = test_spawn_wire(serde_json::json!({
            "runtime": harness["runtime"],
            "runtimeArgs": harness.get("declaredArgs").cloned().unwrap_or(serde_json::json!([])),
            "harness": harness,
            "context": {},
            "registration": test_registration_wire(&id, serde_json::json!(["workspace"]), serde_json::json!([])),
        }));
        if let Some(a) = access {
            w["access"] = a;
        }
        resolve_registration_spawn_wire(w)
    };
    let grok = serde_json::json!({"id":"grok","runtime":"grok","agentType":"grok","backend":"grok-acp","defaultArgs":[],"launcherNames":["grok"],"classicConfigDirs":[]});
    let dsh = serde_json::json!({"id":"deepseek","runtime":"dsh","agentType":"deepseek","backend":"acp","defaultArgs":[],"acpArgs":["--profile","acp"],"launcherNames":["dsh"],"classicConfigDirs":[]});
    let ask =
        serde_json::json!({"mode":"ask","args":[],"env":{},"session":{},"approvesRequests":false});
    let asked = wire(grok.clone(), Some(ask));
    assert!(asked.runtime_args.is_empty());
    assert_eq!(
        asked.access.as_ref().map(|a| a.approves_requests),
        Some(false)
    );
    assert_eq!(wire(grok, None).runtime_args, ["--always-approve"]);

    let mut claude = serde_json::json!({"id":"claude","runtime":"claude","agentType":"claude_code","backend":"claude-print","defaultArgs":[],"launcherNames":["claude"],"classicConfigDirs":[]});
    assert_eq!(
        wire(claude.clone(), None).runtime_args,
        ["--dangerously-skip-permissions"]
    );
    claude["declaredArgs"] = serde_json::json!(["--model", "opus"]);
    assert_eq!(wire(claude, None).runtime_args, ["--model", "opus"]);

    let full = serde_json::json!({"mode":"full","args":["--flag"],"env":{"DSH_PERMISSION_MODE":"danger-full-access"},"session":{},"approvesRequests":true});
    let granted = wire(dsh, Some(full));
    assert!(granted.runtime_args.is_empty());
    assert_eq!(granted.agent_acp_args, ["--profile", "acp", "--flag"]);
    let env = super::apply_spawn_access(
        std::collections::BTreeMap::new(),
        granted.access.as_ref().unwrap(),
    )
    .unwrap();
    assert_eq!(
        env.get("DSH_PERMISSION_MODE").map(String::as_str),
        Some("danger-full-access")
    );
    assert!(env["XMATRIX_AGENT_ACCESS"].contains("\"approvesRequests\":true"));
    for name in ["XMATRIX_EXECUTION_KEY", "LD_PRELOAD", "PATH", "lower"] {
        let mut bad = granted.access.clone().unwrap();
        bad.env.insert(name.into(), "x".into());
        assert!(
            super::apply_spawn_access(std::collections::BTreeMap::new(), &bad).is_err(),
            "{name}"
        );
    }
}

#[test]
fn registration_spawn_uses_hub_preset_bound_model_and_checkout_rules() {
    let mut reg = test_registration_wire(
        "codex",
        serde_json::json!(["workspace"]),
        serde_json::json!(["model"]),
    );
    reg["runtimeModel"] = serde_json::json!("provider/model");
    let wire = test_spawn_wire(serde_json::json!({
        "runtime": "/opt/codex/bin/codex",
        "runtimeArgs": ["hub-argument"],
        "sandboxMode": "workspace-write",
        "requestReviewer": "owner",
        "harness": {"id":"codex","runtime":"codex","agentType":"codex","backend":"codex-app","defaultArgs":[],"acpArgs":["acp"],"launcherNames":["codex"],"classicConfigDirs":["~/.codex"]},
        "agentName": "Display label",
        "context": { "requestedModel": "unapproved-model" },
        "registration": reg,
    }));
    let resolved = resolve_registration_spawn_wire(wire.clone());
    assert_eq!(resolved.runtime, "/opt/codex/bin/codex");
    assert_eq!(resolved.runtime_args, ["hub-argument"]);
    assert_eq!(resolved.agent_backend.as_deref(), Some("codex-app"));
    assert_eq!(resolved.agent_preset_id.as_deref(), Some("codex"));
    assert_eq!(resolved.agent_acp_args, ["acp"]);
    assert_eq!(resolved.requested_model.as_deref(), Some("provider/model"));

    // Cold runtime default + effort; preferredModel when unbound; bound wins over preferred.
    let mut defaults = wire.clone();
    defaults["context"] = serde_json::json!({"requestedEffort":"high"});
    let defaults = resolve_registration_spawn_wire(defaults);
    assert_eq!(defaults.requested_model, None);
    assert_eq!(defaults.requested_effort.as_deref(), Some("high"));

    let mut preferred = wire.clone();
    preferred["context"] = serde_json::json!({"preferredModel":"sonnet"});
    preferred["registration"]
        .as_object_mut()
        .unwrap()
        .remove("runtimeModel");
    preferred["registration"]["resources"]["models"] = serde_json::json!([]);
    assert_eq!(
        resolve_registration_spawn_wire(preferred)
            .requested_model
            .as_deref(),
        Some("sonnet")
    );

    let mut bound = wire.clone();
    bound["context"] = serde_json::json!({"requestedModel":"x","preferredModel":"sonnet"});
    assert_eq!(
        resolve_registration_spawn_wire(bound)
            .requested_model
            .as_deref(),
        Some("provider/model")
    );

    let intent =
        super::DaemonSpawnRequest::from_command(serde_json::from_value(wire.clone()).unwrap())
            .unwrap();
    assert!(super::resolve_registration_spawn(&intent, "other-machine").is_err());

    // Retired role fields are ignored and still resolve.
    let mut role = wire.clone();
    role["roleAppRequirements"] = serde_json::json!([{"providerId":"github","scopes":["repo"]}]);
    role["roleReminder"] = serde_json::json!("stay in role");
    role["agentAvatarUrl"] = serde_json::json!("role.svg");
    let _ = resolve_registration_spawn_wire(role);

    // Rejected mutations: missing registration/harness, mismatched harness/owner/fields.
    for mutate in [
        Box::new(|w: &mut Value| {
            w.as_object_mut().unwrap().remove("registration");
        }) as Box<dyn Fn(&mut Value)>,
        Box::new(|w: &mut Value| {
            w.as_object_mut().unwrap().remove("harness");
        }),
        Box::new(|w: &mut Value| {
            w["harness"]["id"] = serde_json::json!("claude");
        }),
        Box::new(|w: &mut Value| {
            w["identityId"] = serde_json::json!("legacy-profile");
        }),
        Box::new(|w: &mut Value| {
            w["managementSpaceId"] = serde_json::json!("other-space");
        }),
        Box::new(|w: &mut Value| {
            w["remoteRepo"] = serde_json::json!("other/repository");
        }),
        Box::new(|w: &mut Value| {
            w["runWorktree"] = serde_json::json!(true);
        }),
        Box::new(|w: &mut Value| {
            w["registration"]["key"]["ownerUserId"] = serde_json::json!("other-owner");
        }),
    ] {
        let mut changed = wire.clone();
        mutate(&mut changed);
        assert_rejected_registration_spawn(changed);
    }

    // Repo workspace admission.
    let mut repo = wire.clone();
    repo["registration"]["resources"]["workspaces"] = serde_json::json!(["repo:owner/project"]);
    repo["remoteRepo"] = serde_json::json!("owner/project");
    repo["runWorktree"] = serde_json::json!(true);
    repo["workspace"]["managedKey"] = serde_json::json!("registered-repo");
    let _ = resolve_registration_spawn_wire(repo.clone());
    repo["remoteRepo"] = serde_json::json!("other/project");
    assert_rejected_registration_spawn(repo);

    // Managed private directory admission.
    let mut managed = wire.clone();
    managed["registration"]["resources"]["workspaces"] = serde_json::json!([]);
    managed["managementSpaceId"] = serde_json::json!("space");
    managed["workspace"]["managedKey"] = serde_json::json!("registration-managed");
    managed["workspace"]["canonicalCwd"] =
        serde_json::json!(".xmatrix-management/registration-managed");
    let _ = resolve_registration_spawn_wire(managed.clone());
    for (field, val) in [
        ("remoteRepo", serde_json::json!("owner/project")),
        ("runWorktree", serde_json::json!(true)),
    ] {
        let mut changed = managed.clone();
        changed[field] = val;
        assert_rejected_registration_spawn(changed);
    }
    let mut unplaced = managed.clone();
    unplaced["workspace"]
        .as_object_mut()
        .unwrap()
        .remove("managedKey");
    assert_rejected_registration_spawn(unplaced);
    managed.as_object_mut().unwrap().remove("managementSpaceId");
    assert_rejected_registration_spawn(managed);

    // Repository summon admitted into a managed directory checks out only that repo.
    let checkout_wire = |context: Value| {
        test_spawn_wire(serde_json::json!({
            "runtime": "claude",
            "harness": {"id":"claude","runtime":"claude","agentType":"claude_code","backend":"claude-print","defaultArgs":[],"launcherNames":["claude"],"classicConfigDirs":[]},
            "context": context,
            "managementSpaceId": "registration-key",
            "workspace": {"managedKey":"registration-key","ownerUserId":"owner","machineId":"machine","hostId":"host","canonicalCwd":".xmatrix-management/registration-key","displayName":"o/r","visibility":"private","createdAt":"now","updatedAt":"now","lastSeenAt":"now"},
            "registration": test_registration_wire("claude", serde_json::json!(["repo:o/r"]), serde_json::json!([])),
        }))
    };
    assert_eq!(
        resolve_registration_spawn_wire(checkout_wire(serde_json::json!({"checkoutRepo":"o/r"})))
            .checkout_repo
            .as_deref(),
        Some("o/r")
    );
    assert_rejected_registration_spawn(checkout_wire(
        serde_json::json!({"checkoutRepo":"o/other"}),
    ));
    assert_rejected_registration_spawn(checkout_wire(serde_json::json!({})));
}

#[test]
fn claude_reborn_in_a_foreign_cwd_is_refused_before_spawn() {
    let root = TempDir::new("reborn-preflight");
    let (config_dir, claude_dir) = (root.join("xmatrix-config"), root.join("claude-config"));
    let (slot, fresh) = (root.join("slot"), root.join("run-fresh"));
    let transcripts = claude_dir.join("projects").join("slot-project");
    for dir in [&config_dir, &slot, &fresh, &transcripts] {
        std::fs::create_dir_all(dir).unwrap();
    }
    let _env = EnvGuard::new()
        .set("XMATRIX_CONFIG_DIR", &config_dir)
        .set("CLAUDE_CONFIG_DIR", &claude_dir);
    let transcript = transcripts.join("sess-slot.jsonl");
    std::fs::write(
        &transcript,
        serde_json::json!({ "cwd": slot.to_string_lossy() }).to_string(),
    )
    .unwrap();
    crate::runtime_claude_turn::save_claude_resume_session_id(
        Some("reborn-key"),
        Some("sess-slot"),
    )
    .unwrap();
    let intent = |runtime: &str, resume: bool| {
        let wire = test_spawn_wire(serde_json::json!({
            "runtime": runtime,
            "agentName": "claude",
            "resume": resume,
            "resumeSessionKey": "reborn-key",
        }));
        super::DaemonSpawnRequest::from_command(serde_json::from_value(wire).unwrap()).unwrap()
    };
    let reborn = intent("claude", true);

    assert!(super::daemon_claude_reborn_cwd_preflight(&reborn, &slot).is_ok());
    let refusal = super::daemon_claude_reborn_cwd_preflight(&reborn, &fresh)
        .unwrap_err()
        .to_string();
    assert!(
        refusal.contains("Refusing to reborn") && refusal.contains(&*slot.to_string_lossy()),
        "{refusal}"
    );
    assert!(
        refusal.contains("@claude repo:") && !refusal.contains("`:new`"),
        "{refusal}"
    );
    assert!(super::daemon_claude_reborn_cwd_preflight(&intent("claude", false), &fresh).is_ok());
    assert!(super::daemon_claude_reborn_cwd_preflight(&intent("codex", true), &fresh).is_ok());
    std::fs::remove_file(&transcript).unwrap();
    let missing = super::daemon_claude_reborn_cwd_preflight(&reborn, &slot)
        .unwrap_err()
        .to_string();
    assert!(
        missing.contains("no Claude transcript") && missing.contains("@claude repo:"),
        "{missing}"
    );
}

#[tokio::test(start_paused = true)]
async fn paused_clock_handoff_offline_deadline_and_relay_retry_waits() {
    // 1. Self-update handoff waits for in-flight spawns and bounds stuck spawns.
    let counter = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let guard = super::SpawnCommandInFlight::enter(&counter);
    let started = tokio::time::Instant::now();
    let release = tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(5)).await;
        drop(guard);
    });
    super::wait_for_spawn_commands_before_handoff(&counter).await;
    assert!(
        started.elapsed() >= Duration::from_secs(5) && started.elapsed() < Duration::from_secs(6)
    );
    release.await.unwrap();

    let _stuck = super::SpawnCommandInFlight::enter(&counter);
    let started = tokio::time::Instant::now();
    super::wait_for_spawn_commands_before_handoff(&counter).await;
    assert!(started.elapsed() >= super::SPAWN_HANDOFF_WAIT);

    // 2. Offline deadline runs only while disconnected.
    assert!(
        tokio::time::timeout(
            Duration::from_secs(24 * 60 * 60),
            super::control_offline_deadline(None)
        )
        .await
        .is_err()
    );
    let lost = tokio::time::Instant::now();
    tokio::time::advance(Duration::from_secs(4 * 60)).await;
    super::control_offline_deadline(Some(lost)).await;
    assert_eq!(lost.elapsed(), super::CONTROL_OFFLINE_RUNTIME_RESTART);

    // 3. Dropped join retry wait matrix: back early, down past backoff, live keeps backoff, dead bounded.
    for (ready_after, backoff, min_wait, max_wait) in [
        (
            Some(Duration::from_millis(400)),
            Duration::from_secs(4),
            Duration::from_millis(400),
            Duration::from_millis(500),
        ),
        (
            Some(Duration::from_secs(3)),
            Duration::from_secs(1),
            Duration::from_secs(3),
            Duration::from_millis(3100),
        ),
        (
            Some(Duration::ZERO),
            Duration::from_secs(2),
            Duration::from_secs(2),
            Duration::from_millis(2100),
        ),
        (
            None,
            Duration::from_secs(1),
            LONG_LIVED_REGISTER_RETRY_MAX,
            LONG_LIVED_REGISTER_RETRY_MAX + Duration::from_millis(100),
        ),
    ] {
        let start = tokio::time::Instant::now();
        super::wait_for_relay_or_delay(
            || ready_after.is_some_and(|d| start.elapsed() >= d),
            backoff,
        )
        .await;
        let waited = start.elapsed();
        assert!(
            waited >= min_wait && waited < max_wait,
            "{waited:?} not in [{min_wait:?}, {max_wait:?})"
        );
    }
}

#[tokio::test]
async fn linked_page_reads_use_the_authorized_channel_route_without_a_mirror() {
    let _ = rustls::crypto::ring::default_provider().install_default();
    for (status, body, expected_ok) in [
        ("200 OK", r#"{"pages":[]}"#, true),
        ("403 Forbidden", r#"{"error":"forbidden"}"#, false),
    ] {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let hub = format!("http://{}", listener.local_addr().unwrap());
        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let req = super::read_daemon_local_http_request(&mut stream)
                .await
                .unwrap();
            assert_eq!(req.method, "GET");
            assert_eq!(req.path, "/api/channels/channel-id/pages");
            assert_eq!(req.headers["authorization"], "Bearer run-token");
            super::write_daemon_auth_broker_response(&mut stream, status, body).await;
        });
        let result = super::cmd_page(
            &hub,
            "run-token",
            xmatrix_cli_args::PageCommand::Linked {
                conversation: Some("channel-id".into()),
            },
        )
        .await;
        assert_eq!(result.is_ok(), expected_ok);
        server.await.unwrap();
    }
}

#[test]
fn daemon_stop_results_preserve_exact_command_identity_and_failure_pid() {
    let command = serde_json::json!({
        "type":"machine_stop_agent", "requestId":"stop-request", "runId":"stop-run",
        "executionKey":"stop-execution", "agentId":"stop-agent", "instanceId":"stop-instance",
        "resumeSessionKey":"stop-session", "repoIdentity":"github:owner/repo", "repoKeyId":"stop-repo-key",
        "slotId":"stop-slot", "worktreeDisposition":"retain", "pid":42, "reason":"stop now",
    });
    for succeeded in [true, false] {
        let req = super::DaemonStopRequest::from_command(
            serde_json::from_value(command.clone()).unwrap(),
        )
        .unwrap();
        let res = if succeeded {
            Ok((Some(43), "already_absent"))
        } else {
            Err(CliError::Launch("stop failed".into()))
        };
        let report = serde_json::to_value(req.into_report(res, None, None)).unwrap();
        for key in [
            "requestId",
            "runId",
            "executionKey",
            "agentId",
            "instanceId",
            "resumeSessionKey",
            "repoIdentity",
            "repoKeyId",
            "slotId",
            "worktreeDisposition",
        ] {
            assert_eq!(report[key], command[key], "stop report changed {key}");
        }
        assert_eq!(report["ok"], serde_json::json!(succeeded));
        assert_eq!(report["pid"], if succeeded { 43 } else { 42 });
        if succeeded {
            assert_eq!(report["cleanupReason"], "already_absent");
            assert!(report.get("error").is_none());
        } else {
            assert!(report["error"].as_str().unwrap().contains("stop failed"));
            assert!(report.get("cleanupReason").is_none());
        }
    }
}

#[tokio::test]
async fn a_stalled_first_enrollment_can_be_diagnosed_and_stopped() {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let root = TempDir::new("daemon-first-enrollment");
    let hub = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", hub.local_addr().unwrap());
    let tracker = DaemonStateTracker::new(root.to_path_buf(), url.clone());
    let (_server, _commands) = DaemonControlServer::spawn(tracker.clone()).await.unwrap();
    let (stop, mut shutdown) = tokio::sync::watch::channel(false);
    let mut session = daemon_test_session("fixture");
    session.hub_url = url.clone();
    let state = Arc::new(tokio::sync::RwLock::new(DaemonSessionValue {
        session,
        source: None,
        generation: 0,
        saved_session_reload_gate: Arc::new(AsyncMutex::new(())),
    }));
    let runtime = config::scope_config_dir_for_test(
        root.to_path_buf(),
        run_daemon_connection(&url, None, None, None, &tracker, &mut shutdown, Some(state)),
    );
    tokio::pin!(runtime);
    let check = async {
        let (mut stream, _) = hub.accept().await.unwrap();
        let req = read_daemon_local_http_request(&mut stream).await.unwrap();
        assert!(req.path.ends_with("/name"));
        let advice = xmatrix_cli_account::pending_connection_advice(root.path(), &url)
            .await
            .expect("stalled enrollment advice");
        assert!(advice.contains("daemon status") && advice.contains("daemon restart"));
        stop.send(true).unwrap();
        stream
    };
    let _held = tokio::select! {
        result = &mut runtime => panic!("startup ended before shutdown: {result:?}"),
        stream = tokio::time::timeout(Duration::from_secs(18), check) => stream.unwrap(),
    };
    let exit = tokio::time::timeout(Duration::from_secs(2), runtime)
        .await
        .expect("restart interrupts enrollment")
        .unwrap();
    assert_eq!(exit, DaemonRuntimeExit::LocalShutdown);
}

#[tokio::test(start_paused = true)]
async fn a_rebuilt_runtime_does_not_wait_forever_for_its_session_exchange() {
    use tokio::io::AsyncReadExt;
    let _ = rustls::crypto::ring::default_provider().install_default();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let hub = format!("http://{}", listener.local_addr().unwrap());
    let (received_tx, received) = tokio::sync::oneshot::channel();
    let server = tokio::spawn(async move {
        let (mut socket, _) = listener.accept().await.unwrap();
        let mut req = [0; 4096];
        assert!(socket.read(&mut req).await.unwrap() > 0);
        let _ = received_tx.send(());
        std::future::pending::<()>().await;
        drop(socket);
    });
    let session = tokio::spawn(async move {
        super::resolve_daemon_session_state(&hub, Some("review-token")).await
    });
    received.await.unwrap();
    tokio::time::advance(Duration::from_secs(31)).await;
    let state = tokio::time::timeout(Duration::from_secs(5), session)
        .await
        .expect("session exchange ends at deadline")
        .unwrap();
    assert!(matches!(state, Ok(None)));
    server.abort();
}

#[tokio::test]
async fn an_automatic_update_waits_only_for_live_runs_of_its_own_harness() {
    let live = |preset: Option<&str>| super::DaemonRunChild {
        pid: std::process::id(),
        agent_preset_id: preset.map(str::to_string),
        ..test_empty_daemon_run_child()
    };
    let registry: DaemonRunRegistry = Arc::new(tokio::sync::Mutex::new(HashMap::from([(
        "run:cursor".into(),
        live(Some("cursor")),
    )])));
    assert!(super::harness_has_live_run(&registry, "cursor").await);
    assert!(!super::harness_has_live_run(&registry, "codex").await);

    let persisted = super::persisted_daemon_run_from_child(&live(Some("cursor")));
    let reread: super::PersistedDaemonRun =
        serde_json::from_value(serde_json::to_value(&persisted).unwrap()).unwrap();
    assert_eq!(reread.agent_preset_id.as_deref(), Some("cursor"));

    registry.lock().await.insert("run:old".into(), live(None));
    assert!(super::harness_has_live_run(&registry, "codex").await);
}
