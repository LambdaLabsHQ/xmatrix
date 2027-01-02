async fn cmd_external(
    hub_url: &str,
    token_override: Option<&str>,
    args: Vec<String>,
) -> error::Result<()> {
    write_current_run_status("wrapper_starting", false, None);
    match cmd_external_inner(hub_url, token_override, args).await {
        Ok(()) => Ok(()),
        Err(err) => {
            if env_flag("XMATRIX_HEADLESS") {
                write_current_run_error_status("wrapper_startup_failed", true, &err);
            }
            Err(err)
        }
    }
}

async fn cmd_external_inner(
    hub_url: &str,
    token_override: Option<&str>,
    args: Vec<String>,
) -> error::Result<()> {
    let (cmd, cmd_args) = args
        .split_first()
        .ok_or_else(|| CliError::Launch("No command provided".into()))?;
    for token in std::iter::once(cmd.as_str()).chain(cmd_args.iter().map(String::as_str)) {
        if let Some(reason) = xmatrix_cli_agent::refused_agent_harness_reason(token) {
            return Err(CliError::Launch(format!(
                "{}: {reason}",
                xmatrix_cli_agent::HARNESS_REFUSED
            )));
        }
    }
    // A standby slot starts before its Run: bring the harness up, then wait
    // to be claimed.
    if xmatrix_cli_core::run_env::awaits_standby_run() && !serve_standby_slot(cmd, cmd_args).await?
    {
        return Ok(());
    }
    // Every Agent Run is a Run of a Space registration, started by the daemon
    // when the Agent is summoned. A hand-started runtime has no Run to join as.
    if xmatrix_cli_core::run_env::var("XMATRIX_RUN_ID").map_or(true, |run| run.trim().is_empty()) {
        return Err(CliError::Launch(format!(
            "`xmatrix {cmd}` runs only as a daemon-started Agent Run. Add this harness with `xmatrix agent add <harness> --space <space-id>`, then summon it in a Channel with `@<harness>`."
        )));
    }
    if token_override.is_some() {
        return Err(CliError::Auth(
            "Agent execution context: explicit bearer token overrides are forbidden".into(),
        ));
    }

    // `run` already refused a nested runtime before any status write.
    let tool = cmd.rsplit('/').next().unwrap_or(cmd);

    write_current_run_status("cwd_preparing", false, None);
    let prepared_spawn_cwd = prepare_headless_spawn_cwd()?;
    if let Some(path) = prepared_spawn_cwd.as_ref() {
        write_current_run_status(
            "cwd_ready",
            false,
            Some(&format!("working directory: {}", path.display())),
        );
    }

    write_current_run_status("auth_resolving", false, None);
    // A daemon-started Run authenticates only through its daemon's run-scoped
    // broker; it never falls back to an Owner session.
    let token = resolve_daemon_auth_token_for_cli_command()
        .await?
        .ok_or_else(|| {
            CliError::Auth(
                "Agent execution context: run-scoped daemon auth is required; refusing Owner session fallback"
                    .into(),
            )
        })?;
    let owner_user_id = config::active_run_owner_user_id().ok_or_else(|| {
        CliError::Auth(
            "Agent execution context: XMATRIX_OWNER_USER_ID is required; refusing Owner session fallback"
                .into(),
        )
    })?;
    let relay_url =
        agent_instance_connection::derive_connection_url_for_owner(hub_url, &owner_user_id);

    let agent_name_base = build_agent_name(tool);
    let agent_type = agent_type_for_runtime(tool);
    ensure_runtime_supports_trusted_role(
        tool,
        selected_runtime_supports_trusted_role(tool, cmd, cmd_args),
        trusted_role_is_active(),
    )?;

    let cwd_path = external_registration_cwd(prepared_spawn_cwd.as_deref());
    let cwd = cwd_path.as_ref().map(|p| p.to_string_lossy().to_string());
    let machine_id = config::machine_identity_for_owner(&owner_user_id)
        .await?
        .machine_id;

    write_current_run_status("workspace_registering", false, cwd.as_deref());
    // When the daemon provides a natural workspace reference (direct in-place
    // routing or a materialized run worktree's base workspace), the child must not
    // auto-register its cwd. The same holds for any linked git worktree cwd
    // (Codex App thread checkouts, ad-hoc `git worktree add` dirs): execution
    // sites never masquerade as registered records.
    let daemon_workspace = run_worktree::daemon_provided_workspace();
    let daemon_workspace_name = non_empty_env(run_worktree::SPAWN_WORKSPACE_NAME_ENV);
    let cwd_is_linked_worktree = daemon_workspace.is_none()
        && cwd_path
            .as_deref()
            .map(run_worktree::is_linked_git_worktree)
            .unwrap_or(false);
    let registered_workspace = if daemon_workspace.is_some() {
        None
    } else if cwd_is_linked_worktree {
        eprintln!(
            "{} skipping workspace auto-registration: cwd is a linked git worktree (execution site)",
            "○".cyan().bold()
        );
        None
    } else if let Some(path) = cwd_path.as_ref() {
        match upsert_workspace(hub_url, &token, path, None, Some(tool)).await {
            Ok(workspace) => Some(workspace),
            Err(err) => {
                eprintln!(
                    "{} workspace auto-registration failed: {err}",
                    "⚠".yellow().bold()
                );
                None
            }
        }
    } else {
        None
    };
    let (metadata_workspace_machine_id, metadata_workspace_cwd) =
        if let Some(ws) = daemon_workspace.as_ref() {
            (Some(ws.machine_id.clone()), Some(ws.canonical_cwd.clone()))
        } else if let Some(ws) = registered_workspace.as_ref() {
            (Some(ws.machine_id.clone()), Some(ws.canonical_cwd.clone()))
        } else {
            (None, None)
        };
    let metadata_workspace_name = daemon_workspace_name.or_else(|| {
        registered_workspace
            .as_ref()
            .map(|w| w.display_name.clone())
    });

    let mut metadata = serde_json::json!({
        "tool": tool,
        "toolArgs": cmd_args,
        "xmatrixCliVersion": xmatrix_cli_core::version::current(),
        "cwd": cwd,
        "gitBranch": cwd_path.as_deref().and_then(current_git_branch),
        "machineId": machine_id,
        "hostname": observed_hostname(),
        "workspaceMachineId": metadata_workspace_machine_id,
        "workspaceCwd": metadata_workspace_cwd,
        "workspaceName": metadata_workspace_name,
        "runWorktreeBaseRef": xmatrix_cli_core::run_env::var(run_worktree::RUN_WORKTREE_BASE_REF_ENV).ok(),
        "runId": xmatrix_cli_core::run_env::var("XMATRIX_RUN_ID").ok(),
        "autoJoinChannelId": xmatrix_cli_core::run_env::var("XMATRIX_AUTO_JOIN_CHANNEL_ID").ok(),
        "launcherId": xmatrix_cli_core::run_env::var("XMATRIX_LAUNCHER_ID").ok(),
        "materializerId": xmatrix_cli_core::run_env::var("XMATRIX_MATERIALIZER_ID").ok(),
        "executionKey": xmatrix_cli_core::run_env::var("XMATRIX_EXECUTION_KEY").ok(),
        "previousInstanceId": xmatrix_cli_core::run_env::var("XMATRIX_RESUME_INSTANCE_ID").ok(),
    });
    if let Ok(preset_id) = xmatrix_cli_core::run_env::var("XMATRIX_AGENT_PRESET_ID") {
        metadata["presetId"] = serde_json::json!(preset_id);
    }
    if let Ok(backend) = xmatrix_cli_core::run_env::var("XMATRIX_AGENT_BACKEND") {
        metadata["backend"] = serde_json::json!(backend);
    }

    let agent_name = agent_name_base;
    let mut relay = agent_instance_connection::AgentInstanceConnectionClient::new(
        relay_url.clone(),
        token.clone(),
        agent_name.clone(),
        agent_type.clone(),
        Some(metadata.clone()),
    );
    let mut runtime_capabilities = goal_runtime_capabilities(tool, cmd, cmd_args);
    runtime_capabilities.extend(
        [
            "harness_parameters_v1",
            "page_co_write_v1",
            crate::SWITCH_CONTINUATION_FRAME,
            protocol::AGENT_INBOX_FRAME_CAPABILITY,
            protocol::INBOX_INSTRUCTIONS.capability.as_str(),
            protocol::AGENT_DOCUMENT_EVENTS_CAPABILITY,
            protocol::AGENT_RUNTIME_LIVE_OUTPUT,
            protocol::BLOCK_STREAM_V1_CAPABILITY,
            protocol::AGENT_RUNTIME_TURN_INTERRUPT,
            protocol::AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
        ]
        .into_iter()
        .map(str::to_string),
    );
    if use_codex_app_backend(tool) {
        runtime_capabilities.extend([
            "agent_turn_retry".into(),
            "agent_turn_retry_channel_message".into(),
        ]);
    }
    relay.set_runtime_capabilities(runtime_capabilities);
    let auto_join_channel_id = non_empty_env("XMATRIX_AUTO_JOIN_CHANNEL_ID");
    // Every backend receives the channel through its own delivery, so the join
    // replays no history as channel turns.
    let history_limit = 0;
    let history_primed_inline = auto_join_channel_id.as_deref().is_some_and(|channel_id| {
        runtime_channel_history_bootstrap::try_prime_channel_history_bootstrap_inline(
            channel_id,
            history_limit,
        )
    });
    if history_primed_inline && let Some(channel_id) = auto_join_channel_id.as_deref() {
        relay.set_initial_join_channel(channel_id.to_string(), history_limit);
    }
    write_current_run_status("relay_registering", false, None);
    // A newly woken instance joins with limit 0 and would otherwise start blind
    // to everything the channel has already decided. Read the channel once,
    // before the backend builds its first prompt. A positive limit already
    // replays the recent messages as channel turns, so the bootstrap stands
    // down for that launch. When the daemon already passed the Hub's inline
    // launch-context (or resume skips bootstrap), afterSequence is already in
    // hand so connect+join rides a single round trip without an HTTP read.
    let prime_history = async {
        if !history_primed_inline && let Some(channel_id) = auto_join_channel_id.as_deref() {
            runtime_channel_history_bootstrap::prime_channel_history_bootstrap(
                hub_url,
                &token,
                channel_id,
                history_limit,
            )
            .await;
        }
    };
    let _sleep_guard = MacosSleepGuard::acquire("xMatrix agent");
    let event_rx = relay.event_rx.take().unwrap();
    let relay = Arc::new(relay);
    let parallel_launch = auto_join_channel_id.as_deref().and_then(|_| {
        let provisional = provisional_agent_for_parallel_launch(
            &agent_name,
            &agent_type,
            &metadata,
            runtime_channel_history_bootstrap::has_bootstrap_co_write(),
        )?;
        let backend = select_external_backend(&provisional, tool, cmd, cmd_args);
        (backend != ExternalBackend::Headless).then_some((provisional, backend))
    });

    let mut parallel_register_handle = None;
    let parallel_register_error: Arc<std::sync::Mutex<Option<CliError>>> =
        Arc::new(std::sync::Mutex::new(None));

    let (agent, backend) = if let Some((provisional, backend)) = parallel_launch {
        relay.prebind_trace_session(&provisional);
        runtime_turn_timing::set_reporter(relay.turn_timing_reporter());
        let (history_done_tx, history_done_rx) = if history_primed_inline {
            (None, None)
        } else {
            let (tx, rx) = tokio::sync::oneshot::channel();
            (Some(tx), Some(rx))
        };
        let (co_write_ready_tx, co_write_ready_rx) = tokio::sync::oneshot::channel();
        let bg_relay = relay.clone();
        let bg_channel_id = auto_join_channel_id.clone();
        let bg_error = parallel_register_error.clone();
        parallel_register_handle = Some(config::spawn_daemon_task(async move {
            if let Err(err) = complete_relay_registration_and_join(
                &bg_relay,
                bg_channel_id.as_deref(),
                history_limit,
                history_done_rx,
                Some(co_write_ready_tx),
            )
            .await
            {
                let reason = err.to_string();
                if let Ok(mut slot) = bg_error.lock() {
                    *slot = Some(err);
                }
                let _ = bg_relay.local_event_sender().send(
                    agent_instance_connection::AgentInstanceConnectionEvent::Server(
                        protocol::AgentInstanceServerMessage::ShutdownRequested {
                            reason: Some(reason),
                        },
                    ),
                );
            }
        }));
        if let Some(tx) = history_done_tx {
            prime_history.await;
            let _ = tx.send(());
            // A fresh co-writing launch must join the page before its first model
            // turn so `initial_runtime_turn` receives the composed Page input
            // instead of running an ordinary startup turn ahead of it.
            if runtime_channel_history_bootstrap::has_bootstrap_co_write()
                && co_write_ready_rx.await.is_err()
                && let Some(err) = parallel_register_error
                    .lock()
                    .ok()
                    .and_then(|mut slot| slot.take())
            {
                return Err(err);
            }
        }
        (provisional, backend)
    } else {
        let register = async {
            let registered = register_long_lived_relay(&relay, "agent", true).await?;
            record_relay_registered(&relay, &registered.0);
            Ok::<_, CliError>(registered)
        };
        let (agent, _initial_agents) =
            runtime_channel_history_bootstrap::register_while_priming(register, prime_history)
                .await?;
        if let Some(channel_id) = auto_join_channel_id.as_deref() {
            join_long_lived_initial_channel(&relay, channel_id.to_string(), history_limit).await?;
            runtime_channel_history_bootstrap::follow_bootstrap_co_write(&relay, channel_id);
        }
        // Registered with the Hub and in the channel: this wrapper is serving. A
        // live-update handoff waits for this stamp before retiring the wrapper
        // being replaced, so a replacement that dies on the way here leaves the
        // working wrapper in place instead of muting the run.
        mark_daemon_run_wrapper_ready();
        let backend = select_external_backend(&agent, tool, cmd, cmd_args);
        (agent, backend)
    };
    if backend == ExternalBackend::Headless
        && read_initial_spawn_context_from_env()
            .and_then(|context| context.requested_parameters)
            .is_some_and(|p| !p.is_empty())
    {
        return Err(CliError::Launch(
            "This runtime does not advertise a parameter control interface".into(),
        ));
    }
    if matches!(
        backend,
        ExternalBackend::ClaudePrint | ExternalBackend::Headless
    ) {
        send_presence(
            &relay,
            None,
            PresencePatch::default().parameters(Vec::new()),
        );
    }
    // A PTY shows this runtime no assistant text, so it could send no reply
    // marked in it; every other backend reports its text as it comes.
    if backend != ExternalBackend::Headless {
        bootstrap::teach_marked_replies();
    }
    let token_refresh_handle = spawn_daemon_auth_token_refresh(relay.clone(), backend.label());
    let run = ExternalRun {
        tool,
        cmd,
        cmd_args,
        hub_url,
        cwd: cwd.as_deref(),
        relay,
        event_rx,
        agent,
    };
    let result = match backend {
        ExternalBackend::CodexApp => run_codex_app_external(run).await,
        ExternalBackend::GrokAcp => run_grok_app_external(run).await,
        ExternalBackend::Acp => run_acp_app_external(AcpVendorConfig::generic(tool), run).await,
        ExternalBackend::ClaudePrint => run_claude_print_external(run).await,
        ExternalBackend::Headless => run_headless_external(run).await,
    };
    token_refresh_handle.abort();
    if let Some(handle) = parallel_register_handle {
        handle.abort();
    }
    if let Some(err) = parallel_register_error
        .lock()
        .ok()
        .and_then(|mut slot| slot.take())
    {
        return Err(err);
    }
    result
}

fn record_relay_registered(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    agent: &protocol::SerializedAgent,
) {
    write_current_run_status("relay_registered", false, Some(&agent.name));
    runtime_turn_timing::set_reporter(relay.turn_timing_reporter());
    eprintln!(
        "{} Registered as {} ({})",
        "✓".green().bold(),
        agent.name,
        agent.id.dimmed()
    );
}

async fn complete_relay_registration_and_join(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    auto_join_channel_id: Option<&str>,
    history_limit: u32,
    wait_for_history: Option<tokio::sync::oneshot::Receiver<()>>,
    co_write_ready: Option<tokio::sync::oneshot::Sender<()>>,
) -> error::Result<()> {
    let (agent, _initial_agents) = register_long_lived_relay(relay, "agent", true).await?;
    record_relay_registered(relay, &agent);
    if let Some(done_rx) = wait_for_history {
        let _ = done_rx.await;
    }
    if let Some(channel_id) = auto_join_channel_id {
        join_long_lived_initial_channel(relay, channel_id.to_string(), history_limit).await?;
        runtime_channel_history_bootstrap::follow_bootstrap_co_write(relay, channel_id);
    }
    if let Some(ready_tx) = co_write_ready {
        let _ = ready_tx.send(());
    }
    mark_daemon_run_wrapper_ready();
    Ok(())
}

fn select_external_backend(
    agent: &protocol::SerializedAgent,
    tool: &str,
    cmd: &str,
    cmd_args: &[String],
) -> ExternalBackend {
    if use_codex_app_backend(tool) {
        ExternalBackend::CodexApp
    } else if use_grok_app_backend(tool) {
        ExternalBackend::GrokAcp
    } else if use_acp_backend() {
        // Generic ACP backend (e.g. Kimi Code via `kimi acp`), driven by
        // XMATRIX_AGENT_BACKEND=acp / *-acp. PTY remains the last-resort
        // fallback for tools without an ACP or app-server adapter.
        ExternalBackend::Acp
    } else if use_claude_print_backend(agent, tool, cmd, cmd_args) {
        ExternalBackend::ClaudePrint
    } else {
        ExternalBackend::Headless
    }
}

/// Build the `SerializedAgent` fields a fresh daemon-launched Run already has
/// in its environment so the first turn can start immediately while relay
/// registration and channel join finish in parallel.
fn provisional_agent_for_parallel_launch(
    agent_name: &str,
    agent_type: &str,
    metadata: &serde_json::Value,
    has_bootstrap_co_write: bool,
) -> Option<protocol::SerializedAgent> {
    if env_flag("XMATRIX_RESUME_REQUESTED")
        || non_empty_env("XMATRIX_INITIAL_MESSAGE").is_none()
        || has_bootstrap_co_write
    {
        return None;
    }
    let id = non_empty_env("XMATRIX_AGENT_IDENTITY_ID_OVERRIDE")
        .or_else(|| non_empty_env("XMATRIX_AGENT_ID"))?;
    let instance_id = non_empty_env("XMATRIX_AGENT_INSTANCE_ID")?;
    let user_id = non_empty_env("XMATRIX_OWNER_USER_ID")?;
    Some(protocol::SerializedAgent {
        id,
        instance_id: Some(instance_id),
        user_id,
        name: agent_name.to_string(),
        agent_type: agent_type.to_string(),
        lifetime: Some("ephemeral".to_string()),
        email: String::new(),
        metadata: metadata.clone(),
        connected_at: String::new(),
        last_seen_at: String::new(),
        status: "busy".to_string(),
        avatar_url: None,
        runtime_state: None,
        model: None,
        usage: None,
        instances: None,
    })
}

/// The backend an external runtime is served by, chosen once per launch.
#[derive(Clone, Copy, PartialEq, Eq)]
enum ExternalBackend {
    CodexApp,
    GrokAcp,
    Acp,
    ClaudePrint,
    Headless,
}

impl ExternalBackend {
    /// The name the daemon auth refresher logs this backend under.
    fn label(self) -> &'static str {
        match self {
            Self::CodexApp => "codex app",
            Self::GrokAcp => "grok acp",
            Self::Acp => "acp agent",
            Self::ClaudePrint | Self::Headless => "headless agent",
        }
    }
}

/// Everything a backend run loop is handed once the wrapper has registered
/// and joined its channel.
pub(crate) struct ExternalRun<'a> {
    pub(crate) tool: &'a str,
    pub(crate) cmd: &'a str,
    pub(crate) cmd_args: &'a [String],
    pub(crate) hub_url: &'a str,
    pub(crate) cwd: Option<&'a str>,
    pub relay: Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    pub(crate) event_rx:
        mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pub(crate) agent: protocol::SerializedAgent,
}

fn default_downstream_kkp_flags(tool: &str) -> u32 {
    if tool.eq_ignore_ascii_case("codex") || tool.eq_ignore_ascii_case("codex.exe") {
        1
    } else {
        0
    }
}

async fn resolve_auth_token(token_override: Option<&str>, hub_url: &str) -> error::Result<String> {
    if let Some(token) = token_override {
        if xmatrix_cli_channel::running_inside_agent_execution_context() {
            return Err(CliError::Auth(
                "Agent execution context: explicit bearer token overrides are forbidden".into(),
            ));
        }
        return Ok(token.to_string());
    }

    if let Some(token) = resolve_daemon_auth_token_for_cli_command().await? {
        return Ok(token);
    }

    // Credential isolation: an agent run shares the launching user's OS account,
    // so it must never authenticate with the human's saved session. Inside an
    // agent execution context the only sanctioned Hub credential is the
    // run-scoped daemon auth broker resolved above; if that is unavailable we
    // fail closed instead of impersonating the launching user.
    if xmatrix_cli_channel::running_inside_agent_execution_context() {
        return Err(CliError::Auth(
            "Agent execution context: refusing to authenticate with the launching user's saved \
             session. Agents may only use the run-scoped daemon auth broker \
             (XMATRIX_DAEMON_AUTH_URL / XMATRIX_DAEMON_AUTH_CAPABILITY)."
                .into(),
        ));
    }

    let session = resolve_cli_session_for_hub(None, hub_url).await?;
    session
        .map(|saved| saved.token)
        .ok_or_else(|| CliError::Auth("Not logged in. Run: xmatrix login".into()))
}

async fn resolve_daemon_auth_token_for_cli_command() -> error::Result<Option<String>> {
    match resolve_local_daemon_auth_token().await {
        Ok(token) => Ok(token),
        Err(err) if is_local_daemon_auth_fallback_candidate(&err) => Ok(None),
        Err(err) => Err(err),
    }
}

fn is_local_daemon_auth_unavailable(err: &CliError) -> bool {
    matches!(
        err,
        CliError::Auth(message) if message.starts_with("Local daemon auth broker unavailable:")
    )
}

fn is_local_daemon_auth_rejected(err: &CliError) -> bool {
    matches!(
        err,
        CliError::Auth(message) if message == "unauthorized"
    )
}

fn is_local_daemon_auth_fallback_candidate(err: &CliError) -> bool {
    is_local_daemon_auth_unavailable(err)
        || is_local_daemon_auth_rejected(err)
        || matches!(
            err,
            CliError::Auth(message) if message.starts_with("Malformed local daemon auth response")
        )
}

async fn resolve_cli_session(token_override: Option<&str>) -> error::Result<Option<CliSession>> {
    let hub_url = config::active_hub_url().await;
    resolve_cli_session_for_hub(token_override, &hub_url).await
}

async fn resolve_cli_session_for_hub(
    token_override: Option<&str>,
    hub_url: &str,
) -> error::Result<Option<CliSession>> {
    if token_override.is_some() {
        return Ok(None);
    }

    let session = config::load_session_for_hub(hub_url)
        .await
        .ok_or_else(|| CliError::Auth("Not logged in. Run: xmatrix login".into()))?;

    ensure_session_not_expired(&session)?;

    if !session_needs_refresh(&session) {
        return Ok(Some(session));
    }

    auth::refresh_cli_session(&session).await.map(Some)
}

/// Resolve a fallback `(url, capability)` after a daemon replacement rotated
/// the loopback broker: prefers an exact-lineage binding, then a rotated URL.
fn rediscover_daemon_broker_binding(
    current_url: &str,
    current_capability: &str,
    lineage_binding: Option<(String, String)>,
    state_url: Option<&str>,
) -> Option<(String, String)> {
    rediscovered_daemon_auth_binding(current_url, current_capability, lineage_binding).or_else(
        || {
            rediscovered_daemon_auth_url(current_url, state_url)
                .map(|url| (url, current_capability.to_string()))
        },
    )
}

async fn resolve_local_daemon_auth_token() -> error::Result<Option<String>> {
    let Some((url, capability)) = local_daemon_auth_env() else {
        return Ok(None);
    };
    match request_local_daemon_auth_token(&url, &capability).await {
        Ok(token) => Ok(Some(token)),
        Err(err) if is_local_daemon_auth_fallback_candidate(&err) => {
            // A daemon replacement rotates the loopback broker. Prefer a
            // legacy exact-lineage raw capability when present; otherwise the
            // surviving wrapper's raw proof is checked against the recovered
            // one-way verifier at the replacement broker.
            let state = read_daemon_auth_broker_state();
            let Some((rediscovered_url, rediscovered_capability)) =
                rediscover_daemon_broker_binding(
                    &url,
                    &capability,
                    local_daemon_auth_lineage_binding(),
                    state.as_ref().map(|s| s.url.as_str()),
                )
            else {
                return Err(err);
            };
            request_local_daemon_auth_token(&rediscovered_url, &rediscovered_capability)
                .await
                .map(Some)
        }
        Err(err) => Err(err),
    }
}

async fn resolve_local_daemon_auth_token_for_refresh() -> error::Result<Option<String>> {
    match resolve_local_daemon_auth_token().await {
        Ok(token) => Ok(token),
        Err(err)
            if is_local_daemon_auth_rejected(&err)
                && !xmatrix_cli_channel::running_inside_agent_execution_context() =>
        {
            match resolve_cli_session(None).await {
                Ok(session) => Ok(session.map(|saved| saved.token)),
                Err(_) => Err(err),
            }
        }
        Err(err) => Err(err),
    }
}

fn local_daemon_auth_env() -> Option<(String, String)> {
    daemon_broker_binding_from_values(
        xmatrix_cli_core::run_env::var(DAEMON_AUTH_URL_ENV)
            .ok()
            .as_deref(),
        xmatrix_cli_core::run_env::var(DAEMON_AUTH_CAPABILITY_ENV)
            .ok()
            .as_deref(),
    )
    .or_else(local_daemon_auth_lineage_binding)
}

/// A daemon broker binding from its URL and capability, when both are set.
fn daemon_broker_binding_from_values(
    url: Option<&str>,
    capability: Option<&str>,
) -> Option<(String, String)> {
    let url = url.and_then(normalize_daemon_auth_broker_url)?;
    let capability = capability
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())?;
    Some((url, capability))
}

fn local_daemon_auth_lineage_binding() -> Option<(String, String)> {
    daemon_lineage_binding(
        || Some(read_daemon_auth_broker_state()?.url),
        |run| run.auth_capability.as_deref(),
    )
}

/// The broker binding a Run inherits through its ancestor Run's sidecar, for
/// when its own environment no longer names one.
fn daemon_lineage_binding(
    broker_url: impl FnOnce() -> Option<String>,
    capability_of: fn(&PersistedDaemonRun) -> Option<&str>,
) -> Option<(String, String)> {
    let ancestor_pid = xmatrix_cli_channel::persisted_daemon_agent_run_ancestor_pid()?;
    let runs = read_daemon_run_sidecars_from_dir(&daemon_run_log_dir())
        .into_iter()
        .filter(daemon_run_sidecar_is_recoverable)
        .collect::<Vec<_>>();
    select_daemon_lineage_binding(ancestor_pid, &runs, &broker_url()?, capability_of)
}

fn select_daemon_lineage_binding(
    ancestor_pid: u32,
    runs: &[PersistedDaemonRun],
    broker_url: &str,
    capability_of: fn(&PersistedDaemonRun) -> Option<&str>,
) -> Option<(String, String)> {
    let url = normalize_daemon_auth_broker_url(broker_url)?;
    // Sidecars persist one-way verifier keys (`sha256:…`). Older rows may still
    // hold a raw capability. Either shape is enough to re-authorize the same
    // live Run after a daemon replacement — filtering out the verifier key is
    // what made post-update rediscovery dead in production (#2547).
    let mut capabilities = runs
        .iter()
        .filter(|run| run.pid == ancestor_pid)
        .filter_map(capability_of)
        .map(str::trim)
        .filter(|capability| !capability.is_empty())
        .collect::<Vec<_>>();
    capabilities.sort_unstable();
    capabilities.dedup();
    match capabilities.as_slice() {
        [capability] => Some((url, (*capability).to_string())),
        _ => None,
    }
}

fn normalize_daemon_auth_broker_url(value: &str) -> Option<String> {
    let value = value.trim().trim_end_matches('/').to_string();
    if value.is_empty() { None } else { Some(value) }
}

fn rediscovered_daemon_auth_url(current_url: &str, state_url: Option<&str>) -> Option<String> {
    let current_url = normalize_daemon_auth_broker_url(current_url)?;
    let state_url = state_url.and_then(normalize_daemon_auth_broker_url)?;
    if state_url == current_url {
        None
    } else {
        Some(state_url)
    }
}

fn rediscovered_daemon_auth_binding(
    current_url: &str,
    current_capability: &str,
    candidate: Option<(String, String)>,
) -> Option<(String, String)> {
    let current_url = normalize_daemon_auth_broker_url(current_url)?;
    let current_capability = current_capability.trim();
    let (candidate_url, candidate_capability) = candidate?;
    let candidate_url = normalize_daemon_auth_broker_url(&candidate_url)?;
    let candidate_capability = candidate_capability.trim().to_string();
    if candidate_capability.is_empty()
        || (candidate_url == current_url && candidate_capability == current_capability)
    {
        None
    } else {
        Some((candidate_url, candidate_capability))
    }
}

async fn request_local_daemon_auth_token(url: &str, capability: &str) -> error::Result<String> {
    tokio::time::timeout(
        Duration::from_secs(20),
        request_local_daemon_auth_token_inner(url, capability),
    )
    .await
    .map_err(|_| CliError::Auth("Local daemon auth request timed out".into()))?
}

/// Prefer the daemon's Unix socket when it has recorded one.
///
/// A socket path survives the restart that changes the port, and the daemon
/// guards it with file mode plus the peer's uid. TCP stays reachable so a
/// daemon that predates socket support, or one whose socket could not be
/// opened, still answers — and a socket that refuses is reported rather than
/// silently skipped.
#[cfg(unix)]
async fn recorded_auth_socket() -> Option<tokio::net::UnixStream> {
    if config::agent_cli_hub().is_some() {
        return None;
    }
    let record = match xmatrix_cli_core::daemon_record::read_record() {
        Ok(record) => record?,
        Err(error) => {
            eprintln!("⚠ daemon record unusable, using the TCP auth broker: {error}");
            return None;
        }
    };
    let path = record.auth_broker_socket?;
    match tokio::net::UnixStream::connect(&path).await {
        Ok(stream) => Some(stream),
        Err(error) => {
            eprintln!("⚠ daemon auth socket {path} unavailable, using TCP: {error}");
            None
        }
    }
}

async fn request_local_daemon_auth_token_inner(
    url: &str,
    capability: &str,
) -> error::Result<String> {
    let address = url
        .strip_prefix("http://")
        .ok_or_else(|| CliError::Auth("Invalid daemon auth broker URL".into()))?;
    if address.contains('/') || address.is_empty() {
        return Err(CliError::Auth("Invalid daemon auth broker URL".into()));
    }

    #[cfg(unix)]
    let socket = recorded_auth_socket().await;
    #[cfg(not(unix))]
    let socket: Option<tokio::net::TcpStream> = None;
    request_local_daemon_auth_token_over(socket, address, capability).await
}

/// Ask the recorded socket first, then the broker the Run was given.
///
/// The socket and the TCP address are only the same broker while one daemon
/// runtime serves both. Across a profile restart the socket can still belong
/// to the runtime that is going away, which never issued this Run's grant and
/// answers 401. That refusal is not the Run's verdict: the URL in its
/// environment names the broker that actually holds the grant, so ask it
/// before giving up on daemon auth.
async fn request_local_daemon_auth_token_over<S>(
    socket: Option<S>,
    address: &str,
    capability: &str,
) -> error::Result<String>
where
    S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin,
{
    if let Some(stream) = socket {
        match auth_token_over_stream(stream, "localhost", capability).await {
            Err(error) if is_local_daemon_auth_rejected(&error) => {
                eprintln!(
                    "⚠ the recorded daemon auth socket does not hold this Run's grant; asking the broker at {address}"
                );
            }
            answered => return answered,
        }
    }

    let stream = tokio::net::TcpStream::connect(address)
        .await
        .map_err(|err| CliError::Auth(format!("Local daemon auth broker unavailable: {err}")))?;
    auth_token_over_stream(stream, address, capability).await
}

/// One request/response implementation for either transport.
async fn auth_token_over_stream<S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin>(
    mut stream: S,
    address: &str,
    capability: &str,
) -> error::Result<String> {
    #[derive(Deserialize)]
    struct TokenResponse {
        token: Option<String>,
        error: Option<String>,
    }

    let request = format!(
        "GET /auth/token HTTP/1.1\r\nhost: {address}\r\nx-xmatrix-auth-capability: {capability}\r\naccept: application/json\r\nconnection: close\r\n\r\n"
    );
    stream
        .write_all(request.as_bytes())
        .await
        .map_err(|err| CliError::Auth(format!("Local daemon auth request failed: {err}")))?;
    stream
        .flush()
        .await
        .map_err(|err| CliError::Auth(format!("Local daemon auth request failed: {err}")))?;

    let (status, body) =
        xmatrix_cli_core::local_http_response::read_local_http_response(&mut stream).await?;
    let payload: TokenResponse = serde_json::from_slice(&body)
        .map_err(|_| CliError::Auth("Malformed local daemon auth payload".into()))?;
    let status_ok = status == 200;
    if !status_ok {
        return Err(CliError::Auth(
            payload
                .error
                .unwrap_or_else(|| "Local daemon auth failed".into()),
        ));
    }
    payload
        .token
        .filter(|token| !token.trim().is_empty())
        .ok_or_else(|| CliError::Auth("Local daemon auth response missing token".into()))
}

fn session_needs_refresh(session: &CliSession) -> bool {
    if session.refresh_token.is_none() {
        return false;
    }

    let updated_at = session.updated_at.parse::<u64>().unwrap_or(0);
    let age_secs = config::unix_now_secs().saturating_sub(updated_at);
    age_secs >= ACCESS_TOKEN_REFRESH_AGE_SECS
}

fn ensure_session_not_expired(session: &CliSession) -> error::Result<()> {
    let expires_at = session.expires_at.parse::<u64>().unwrap_or(0);
    let now = config::unix_now_secs();

    if expires_at > now {
        return Ok(());
    }

    Err(CliError::Auth(format!(
        "Session expired after {} days. Run: xmatrix login",
        config::SESSION_MAX_AGE_SECS / 86_400
    )))
}

fn connected_token_refresh_sleep_secs(session: &CliSession, now: u64) -> u64 {
    let expires_at = session.expires_at.parse::<u64>().unwrap_or(0);
    let remaining = expires_at.saturating_sub(now);
    if session.refresh_token.is_none() {
        return CONNECTED_TOKEN_REFRESH_INTERVAL_SECS.min(remaining).max(1);
    }
    CONNECTED_TOKEN_REFRESH_INTERVAL_SECS
        .min(remaining.saturating_sub(SESSION_REFRESH_EXPIRY_MARGIN_SECS))
}

/// Consecutive token refreshes the Hub must answer "Run not found" before the
/// wrapper treats its Run as gone. One answer can race a daemon restart; two,
/// a full refresh interval apart, mean nothing will ever reissue the token.
const RUN_GONE_REFRESH_LIMIT: u32 = 2;

#[derive(Default)]
struct RunGoneTracker {
    consecutive: u32,
}

impl RunGoneTracker {
    fn reset(&mut self) {
        self.consecutive = 0;
    }

    /// Record one refresh failure; true once the Run is gone for good.
    fn observe(&mut self, err: &error::CliError) -> bool {
        if err.to_string().contains("Run not found") {
            self.consecutive += 1;
        } else {
            self.consecutive = 0;
        }
        self.consecutive >= RUN_GONE_REFRESH_LIMIT
    }
}

/// A Run the Hub no longer knows can never receive a turn again. Exit through
/// the normal shutdown path instead of idling as a process that looks alive.
fn shut_down_orphaned_run(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    err: &error::CliError,
) {
    let _ = relay.local_event_sender().send(
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ShutdownRequested {
                reason: Some(format!(
                    "{err}; this Agent Run no longer exists, so the wrapper is exiting"
                )),
            },
        ),
    );
}

/// Consecutive refreshes the local daemon must refuse before the Run's
/// Channel is told. One refusal can race a replacement daemon restoring its
/// grants; two, a retry interval apart, outlast that restore pass.
const LOCAL_AUTHORITY_LOSS_LIMIT: u32 = 2;

/// Wakes the token refresh loop early when something else in this wrapper has
/// already seen the daemon refuse the Run. Agent-run tokens live ten minutes
/// and refresh every eight; waiting for the next scheduled refresh can leave
/// too little of the current token to reach the Channel with a notice.
static LOCAL_AUTHORITY_PROBE: tokio::sync::Notify = tokio::sync::Notify::const_new();

fn probe_local_authority_now() {
    LOCAL_AUTHORITY_PROBE.notify_one();
}

/// How often a refresh wait reads the wall clock. Tokio's timers run on a
/// monotonic clock that stops while macOS sleeps, but the Hub's ten-minute
/// token does not: after a long sleep the wait must notice within one tick
/// that the token it holds has expired.
const DAEMON_AUTH_REFRESH_CLOCK_TICK: Duration = Duration::from_secs(15);

async fn wait_for_daemon_auth_refresh(sleep_secs: u64) {
    let due = std::time::SystemTime::now() + Duration::from_secs(sleep_secs);
    tokio::select! {
        _ = wait_until_wall_clock(due, DAEMON_AUTH_REFRESH_CLOCK_TICK) => {}
        _ = LOCAL_AUTHORITY_PROBE.notified() => {}
    }
}

/// Sleeps until the wall clock reaches `due`, reading it every `tick`.
async fn wait_until_wall_clock(due: std::time::SystemTime, tick: Duration) {
    while let Ok(left) = due.duration_since(std::time::SystemTime::now()) {
        if left.is_zero() {
            return;
        }
        tokio::time::sleep(left.min(tick)).await;
    }
}

/// Tells the Run's Channel, once per loss, that the local daemon no longer
/// admits this wrapper.
///
/// The wrapper can still hold a live Hub connection after its local grant is
/// gone, so it keeps receiving turns while every `xmatrix` command it runs is
/// refused. Without a notice nobody in the Channel can tell a silent Agent
/// from a busy one.
#[derive(Default)]
struct LocalAuthorityLossNotice {
    consecutive: u32,
    announced: bool,
}

impl LocalAuthorityLossNotice {
    fn reset(&mut self) {
        self.consecutive = 0;
        self.announced = false;
    }

    /// Record one refresh failure; true when this failure should be announced.
    fn observe(&mut self, err: &error::CliError) -> bool {
        if !is_local_daemon_auth_rejected(err) {
            self.consecutive = 0;
            return false;
        }
        self.consecutive += 1;
        if self.announced || self.consecutive < LOCAL_AUTHORITY_LOSS_LIMIT {
            return false;
        }
        self.announced = true;
        true
    }
}

fn announce_local_authority_loss(
    relay: &Arc<agent_instance_connection::AgentInstanceConnectionClient>,
) {
    let Some(channel_id) = non_empty_env("XMATRIX_AUTO_JOIN_CHANNEL_ID") else {
        return;
    };
    let relay = relay.clone();
    tokio::spawn(async move {
        if let Err(err) = relay
            .send_channel_message(channel_id, local_authority_loss_notice())
            .await
        {
            eprintln!(
                "{} could not tell the Channel that local run credentials were lost: {err}",
                "⚠".yellow().bold()
            );
        }
    });
}

fn local_authority_loss_notice() -> String {
    "⚠ The xMatrix daemon on this machine no longer recognizes this Agent's run \
     credentials, usually after the daemon restarted or updated. The Agent still \
     receives messages, but its xmatrix commands (send, react, request) are refused, \
     so it cannot reply here. Reborn this instance to restore it."
        .to_string()
}

/// What each daemon auth refresh outcome means for the refresh loop.
#[derive(Default)]
struct DaemonAuthRefreshOutcomes {
    run_gone: RunGoneTracker,
    authority_loss: LocalAuthorityLossNotice,
}

impl DaemonAuthRefreshOutcomes {
    /// A refreshed token: back to the normal cadence.
    fn succeeded(&mut self) -> u64 {
        self.run_gone.reset();
        self.authority_loss.reset();
        AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS
    }

    /// A failed refresh: the seconds until the next attempt, or `None` once
    /// the Run is gone and the wrapper is shutting down.
    fn failed(
        &mut self,
        relay: &Arc<agent_instance_connection::AgentInstanceConnectionClient>,
        err: &error::CliError,
    ) -> Option<u64> {
        if self.run_gone.observe(err) {
            shut_down_orphaned_run(relay, err);
            return None;
        }
        if self.authority_loss.observe(err) {
            announce_local_authority_loss(relay);
        }
        // Wait a full refresh interval only while confirming a first "Run not
        // found" or after local authority loss has already been announced. Any
        // other failure (broker timeout, I/O error, transient Hub mint error,
        // or an unannounced refusal) retries soon so the 10-minute Run token
        // does not expire before the next attempt.
        let slow_cadence = self.run_gone.consecutive > 0
            || (is_local_daemon_auth_rejected(err) && self.authority_loss.announced);
        Some(if slow_cadence {
            AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS
        } else {
            DAEMON_AUTH_REFRESH_RETRY_SECS
        })
    }
}

fn spawn_daemon_auth_token_refresh(
    relay: Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    label: &'static str,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let mut sleep_secs = AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS;
        let mut refresh = DaemonAuthRefreshOutcomes::default();
        loop {
            tokio::select! {
                _ = wait_for_daemon_auth_refresh(sleep_secs) => {}
                _ = relay.auth_refresh_requested() => {}
            }
            let refreshed = match resolve_local_daemon_auth_token_for_refresh().await {
                Ok(Some(token)) => {
                    sleep_secs = refresh.succeeded();
                    token
                }
                Ok(None) => break,
                Err(err) => {
                    let Some(next) = refresh.failed(&relay, &err) else {
                        break;
                    };
                    sleep_secs = next;
                    eprintln!(
                        "{} {label} daemon auth refresh failed: {err}",
                        "⚠".yellow().bold()
                    );
                    continue;
                }
            };

            let message = protocol::AgentInstanceClientMessage::RefreshAuth {
                request_id: None,
                token: refreshed.clone(),
            };

            let relay = relay.clone();
            if let Err(err) = relay.update_auth_token(refreshed) {
                eprintln!(
                    "{} {label} daemon auth state update failed: {err}",
                    "⚠".yellow().bold()
                );
                continue;
            }
            if let Err(err) = relay.send_message(message) {
                eprintln!(
                    "{} {label} daemon auth delivery failed: {err}",
                    "⚠".yellow().bold()
                );
            }
        }
    })
}

fn report_local_turn_output(vendor: &str, local_output: &str, channel_id: Option<&str>) {
    if local_output.trim().is_empty() {
        return;
    }
    eprintln!("{local_output}");
    if let Some(channel_id) = channel_id {
        eprintln!(
            "{} {vendor} output stays local. To update {channel_id}, write `⟦doc <target> …⟧ … ⟦/doc⟧` for channel-visible replies.",
            "○".cyan().bold()
        );
    }
}

pub(crate) struct InitialMessageLaunch {
    pub(crate) bootstrap: Option<String>,
    pub(crate) initial_message: Option<String>,
    pub(crate) initial_message_attachments: Option<Vec<protocol::ChannelAttachment>>,
    pub(crate) initial_message_attachment_files: LocalImageFiles,
    pub(crate) initial_attachment_lines: String,
    pub(crate) auto_join_channel_id: Option<String>,
}

impl InitialMessageLaunch {
    /// The first turn of a runtime fed through a single prompt: the bootstrap,
    /// then the initial message with its rendered attachments.
    pub(crate) fn take_first_prompt(&mut self) -> Option<String> {
        let attachment_lines = &self.initial_attachment_lines;
        match (self.bootstrap.take(), self.initial_message.take()) {
            (Some(prompt), Some(message)) => {
                Some(format!("{prompt}\n\n{message}\n{attachment_lines}"))
            }
            (Some(prompt), None) => Some(prompt),
            (None, Some(message)) => Some(format!("{message}\n{attachment_lines}")),
            (None, None) => None,
        }
    }
}

pub(crate) async fn read_initial_message_launch(
    tool: &str,
    agent: &protocol::SerializedAgent,
    hub_url: &str,
    relay: &Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    supports_self_goal: bool,
) -> error::Result<InitialMessageLaunch> {
    let bootstrap = with_channel_history_bootstrap(bootstrap::bootstrap_prompt(
        tool,
        &agent.name,
        hub_url,
        supports_self_goal,
    ));
    let initial_message = crate::runtime_resume_input::initial_runtime_turn().await?;
    let initial_message_attachments = read_initial_message_attachments_from_env()?;
    let initial_message_attachment_files = materialize_initial_message_image_files(
        initial_message_attachments.as_deref(),
        Some(relay.as_ref()),
    )
    .await;
    let initial_attachment_lines = render_initial_message_attachment_lines(
        initial_message_attachments.as_deref(),
        &initial_message_attachment_files,
    );
    let auto_join_channel_id = non_empty_env("XMATRIX_AUTO_JOIN_CHANNEL_ID");
    Ok(InitialMessageLaunch {
        bootstrap,
        initial_message,
        initial_message_attachments,
        initial_message_attachment_files,
        initial_attachment_lines,
        auto_join_channel_id,
    })
}

/// Grok ACP backend: a thin shell over the generic ACP runner with the full
/// Grok vendor config (ACP over stdio, billing quota, goal grammar, skill
/// overlay, `_meta.rules`).
async fn run_grok_app_external(run: ExternalRun<'_>) -> error::Result<()> {
    run_acp_app_external(AcpVendorConfig::grok(), run).await
}

async fn open_acp_session_with_load_fallback(
    app: &mut AcpSession,
    cmd: &str,
    cmd_args: &[String],
    cwd: Option<&str>,
    resume_session_key: Option<&str>,
    want_resume: bool,
    trusted_rules: Option<&str>,
    opened: error::Result<AgentPresentationSnapshot>,
    context: &str,
) -> error::Result<AgentPresentationSnapshot> {
    match opened {
        Ok(presentation) => Ok(presentation),
        Err(err) if want_resume && acp_session_load_timed_out(&err) => {
            let config = app.config.clone();
            #[cfg(test)]
            let control_timeout = app.control_request_timeout;
            eprintln!(
                "{} {} session/load timed out{context} ({err}); respawning with a fresh session",
                "⚠".yellow().bold(),
                config.display_name
            );
            app.shutdown().await;
            *app = AcpSession::spawn(cmd, cmd_args, cwd, config).await?;
            #[cfg(test)]
            if let Some(timeout) = control_timeout {
                app.set_control_request_timeout(timeout);
            }
            app.initialize(cwd, resume_session_key, false, trusted_rules)
                .await
        }
        Err(err) => Err(err),
    }
}

async fn run_acp_app_external(config: AcpVendorConfig, run: ExternalRun<'_>) -> error::Result<()> {
    let ExternalRun {
        tool,
        cmd,
        cmd_args,
        hub_url,
        cwd,
        relay,
        event_rx,
        agent,
    } = run;
    let display_name = config.display_name.clone();
    let run_phase_prefix = match config.flavor {
        AcpVendorFlavor::Grok => "grok",
        AcpVendorFlavor::Generic => "acp",
    };
    let InitialMessageLaunch {
        mut bootstrap,
        initial_message,
        initial_message_attachments,
        initial_message_attachment_files,
        initial_attachment_lines,
        auto_join_channel_id,
    } = read_initial_message_launch(tool, &agent, hub_url, &relay, false).await?;
    let goal_inbox = bind_goal_inbox_path(agent.instance_id.as_deref());
    let resume_session_key = non_empty_env("XMATRIX_RESUME_SESSION_KEY");
    let resume_requested = env_flag("XMATRIX_RESUME_REQUESTED");
    let runtime_state = AgentRuntimeStateTracker::for_current_run(config.trace_source.clone());
    let initial_spawn_ctx = read_initial_spawn_context_from_env();
    let mut latest_goal: Option<protocol::AgentGoalStatus> =
        initial_spawn_ctx.as_ref().and_then(|ctx| ctx.goal.clone());

    write_current_run_status(&format!("{run_phase_prefix}_app_starting"), false, None);
    let mut initial_runtime_turn = runtime_state.begin_initial_message_turn(
        &relay,
        initial_message.is_some(),
        auto_join_channel_id.as_deref(),
        None,
        None,
        latest_goal.clone(),
    );

    let role_active = trusted_role_is_active();
    // Always compute trusted rules for vendors with a native system-rules
    // channel (Grok `_meta.rules`, Antigravity `systemPrompt.append`), even
    // when resuming: `session/load`, any fallback to `session/new`, and later
    // restarts all need the same trusted rules.
    let trusted_rules = config
        .trusted_rules
        .and_then(|channel| acp_trusted_rules_for(auto_join_channel_id.as_deref(), channel));
    let want_resume = resume_requested && !role_active;
    // A standby slot's harness is already past its handshake.
    let (mut app, opened) = if let Some(mut standby) = take_standby_acp_session() {
        let opened = standby
            .open_session(
                cwd,
                resume_session_key.as_deref(),
                want_resume,
                trusted_rules.as_deref(),
            )
            .await;
        (standby, opened)
    } else {
        let mut spawned = AcpSession::spawn(cmd, cmd_args, cwd, config.clone()).await?;
        let opened = spawned
            .initialize(
                cwd,
                resume_session_key.as_deref(),
                want_resume,
                trusted_rules.as_deref(),
            )
            .await;
        (spawned, opened)
    };
    let initial_presentation = open_acp_session_with_load_fallback(
        &mut app,
        cmd,
        cmd_args,
        cwd,
        resume_session_key.as_deref(),
        want_resume,
        trusted_rules.as_deref(),
        opened,
        "",
    )
    .await?;
    let mut latest_usage = None;
    // Keep bootstrap/history in ordinary user content even when the vendor
    // accepted separate trusted rules. History must never become system text.
    latest_goal = app.loaded_goal.take().or(latest_goal);
    app.current_goal = latest_goal.clone();
    app.shared_goal.set_current_goal(latest_goal.clone());
    relay.set_goal_capabilities(app.goal_capabilities());
    // Always start the local goal inbox poller when this run has a bound inbox:
    // ACP harnesses may emit `available_commands_update` after `session/new`,
    // and unsupported runs safely reject any queued self-command on delivery.
    if let Some(inbox) = goal_inbox {
        publish_bound_goal_state(latest_goal.as_ref());
        spawn_goal_inbox_poller(inbox, relay.local_event_sender());
    }
    if app.goal_profile().is_some() {
        bootstrap = with_channel_history_bootstrap(bootstrap::bootstrap_prompt(
            tool,
            &agent.name,
            hub_url,
            true,
        ));
    }
    let skill_overlay = config.slash_overlay.map(|scan| scan()).unwrap_or_default();
    let available_models = initial_presentation.models.unwrap_or_default();
    let mut latest_model = app.current_model().and_then(clean_run_model);
    let mut latest_effort = app.current_effort().and_then(clean_run_effort);
    latest_usage = merge_llm_usage(latest_usage, initial_presentation.usage);
    if let Some(preferred_model_env) = config.preferred_model_env
        && let Ok(preferred) = xmatrix_cli_core::run_env::var(preferred_model_env)
    {
        let preferred = preferred.trim();
        if !preferred.is_empty() {
            match app.set_model(preferred).await {
                Ok(selected) => {
                    latest_model = Some(selected);
                    latest_effort = app.current_effort().and_then(clean_run_effort);
                }
                Err(err) => eprintln!(
                    "{} {display_name} preferred model '{preferred}' unavailable: {err}",
                    "⚠".yellow().bold()
                ),
            }
        }
    }
    if let Some(model) = initial_spawn_ctx
        .as_ref()
        .and_then(|ctx| ctx.requested_model.as_deref())
    {
        let selected = app.set_model(model).await?;
        if selected != model {
            return Err(CliError::Launch(
                "Routed model was not accepted by this harness".into(),
            ));
        }
        latest_model = Some(selected);
    }
    if let Some(effort) = initial_spawn_ctx
        .as_ref()
        .and_then(|ctx| ctx.requested_effort.as_deref())
    {
        let selected = app.set_effort(effort).await?;
        if selected != effort {
            return Err(CliError::Launch(
                "Requested reasoning effort was not accepted by this harness".into(),
            ));
        }
        latest_effort = Some(selected);
    }
    write_current_run_model(latest_model.as_deref());
    write_current_run_effort(latest_effort.as_deref());
    // Seed the subscription quota from the vendor billing hook so the
    // channel Agents panel can show remaining allowance (1mo); turn token
    // usage alone rarely includes subscription windows. The hook can take
    // seconds (Antigravity runs `agy -p /usage`, ~5s), so it runs beside the
    // Run instead of ahead of its first turn, and the run loop folds it in
    // when it lands. Generic ACP vendors have no quota hook and skip this.
    let seed_usage = config.spawn_quota_usage(latest_model.clone());
    {
        let mut presentation = app.presentation_snapshot(&skill_overlay);
        presentation.usage = latest_usage.clone();
        send_presence(
            &relay,
            initial_message.as_ref().map(|_| "busy").or(Some("idle")),
            PresencePatch::presentation(presentation)
                .goal(latest_goal.clone())
                .runtime_state(Some(runtime_state.snapshot())),
        );
    }
    write_current_run_status(&format!("{run_phase_prefix}_app_ready"), false, None);
    eprintln!(
        "{} {display_name} ACP serve backend ready for {} ({})",
        "✓".green().bold(),
        agent.name,
        agent.id.dimmed()
    );

    let mut run = AcpRun {
        app,
        config: &config,
        relay: &relay,
        agent: &agent,
        cmd,
        cmd_args,
        cwd,
        resume_session_key: resume_session_key.as_deref(),
        trusted_rules,
        runtime_state: &runtime_state,
        skill_overlay,
        latest_model,
        latest_effort,
        available_models,
        latest_goal,
        latest_usage,
        seed_usage,
        landed_seed_usage: None,
        last_channel_id: auto_join_channel_id.clone(),
        pending_bg_message: None,
        reactive_wakeup: None,
        subagent_wakeup_grace_deadline: None,
        signed_out_since_last_reply: false,
    };
    let mut events = RunLoopEvents::new(event_rx, &relay, auto_join_channel_id.as_deref(), &agent);
    // Every message's local attachment copies stay for the whole Run: its
    // prompt names them, and the agent may open one in a later turn.
    let mut materialized_inbound_images = Vec::new();

    run.sync();
    if let Some(requested) = initial_spawn_ctx.and_then(|ctx| ctx.requested_parameters) {
        let effort_id = run.app.presentation.effort_config_id.as_deref();
        crate::runtime_run_loop_input::validate_startup_parameters(
            run.parameters(),
            &requested,
            |id| {
                effort_id == Some(id)
                    || ["model", "models", "effort", "reasoning_effort"].contains(&id)
            },
            "Use the dedicated model and effort launch tags",
        )?;
        for (id, value) in &requested {
            run.app.set_parameter(id, value).await?;
        }
        run.sync();
    }
    if !events.has_shutdown_requested()
        && let Some(initial_message) = initial_message
    {
        let initial_attachments_empty = initial_message_attachments
            .as_deref()
            .is_none_or(|items| items.is_empty());
        let initial_goal_command = (!resume_requested && initial_attachments_empty)
            .then(|| run.app.goal_profile())
            .flatten()
            .and_then(|profile| {
                let raw = xmatrix_cli_core::run_env::var("XMATRIX_INITIAL_MESSAGE").ok()?;
                let passthrough = slash_command_passthrough(&raw, &agent)?;
                let command = parse_goal_command(passthrough)?;
                Some((command, profile))
            });
        let (payload, initial_content_blocks, goal_command) =
            if let Some((command, profile)) = initial_goal_command {
                run.apply_optimistic_goal_start(&command);
                send_presence(&relay, Some("busy"), run.presence());
                let rewritten = run.goal_input_for(&command, profile);
                let mut payload = prompt_with_optional_bootstrap(&mut bootstrap, &rewritten);
                if let Some(instruction) =
                    runtime_state.final_reply_instruction(auto_join_channel_id.as_deref())
                {
                    payload.push_str(&format!("\n\n{instruction}"));
                }
                let blocks = vec![acp_text_block(&payload)];
                (payload, blocks, Some(command))
            } else {
                let initial_prompt = format!("{initial_message}\n{initial_attachment_lines}");
                let initial_prompt =
                    match runtime_state.final_reply_instruction(auto_join_channel_id.as_deref()) {
                        Some(instruction) => format!("{initial_prompt}\n\n{instruction}"),
                        None => initial_prompt,
                    };
                let payload = prompt_with_optional_bootstrap(&mut bootstrap, &initial_prompt);
                let blocks = acp_prompt_content_blocks(
                    &payload,
                    initial_message_attachments.as_deref(),
                    Some(initial_message_attachment_files.image_paths()),
                    run.config.inline_prompt_images,
                )?;
                (payload, blocks, None)
            };
        let initial_message_id = non_empty_env("XMATRIX_INITIAL_MESSAGE_ID");
        write_current_run_status("turn_running", false, initial_message_id.as_deref());
        let cancelled = run
            .execute_turn_with_recovery(
                &mut events,
                auto_join_channel_id.as_deref(),
                initial_message_id.as_deref(),
                &payload,
                initial_content_blocks,
                goal_command.as_ref(),
                false,
                initial_runtime_turn.as_mut(),
                &mut materialized_inbound_images,
            )
            .await?;
        if let Some(channel_id) = auto_join_channel_id.as_deref() {
            events.turn_ended(channel_id, cancelled);
        }
    } else {
        send_presence(&relay, Some("idle"), run.presence());
    }

    while let Some(input) = events.next_input(&mut run).await {
        match input {
            RunLoopInput::Delivery {
                channel_id: primary_channel_id,
                messages: inbound_messages,
                passthrough,
            } => {
                if run.signed_out_since_last_reply
                    && passthrough.is_none()
                    && !inbound_messages_explicitly_address_agent(&inbound_messages, &agent)
                {
                    ack_inbound_channel_messages(&relay, &inbound_messages);
                    eprintln!(
                        "{} {display_name} skipping unaddressed channel delivery while signed out; address @{} directly after signing in",
                        "⚠".yellow().bold(),
                        agent.name
                    );
                    continue;
                }
                // Goal commands are intercepted for every ACP harness that
                // advertises `/goal` in `available_commands_update` (and Grok
                // before enumeration); harnesses without `/goal` receive the
                // slash text as a plain prompt.
                let goal_profile = run.app.goal_profile();
                let goal_command =
                    goal_profile.and_then(|_| passthrough.as_deref().and_then(parse_goal_command));
                let (mut payload, mut content_blocks) = match (&goal_command, goal_profile) {
                    (Some(command), Some(profile)) => {
                        let text = run.goal_input_for(command, profile);
                        let blocks = vec![acp_text_block(&text)];
                        (text, blocks)
                    }
                    _ => {
                        let mut blocks: Vec<Value> = Vec::new();
                        let mut prompt_parts = Vec::with_capacity(inbound_messages.len());
                        for message in &inbound_messages {
                            let inbound_images = materialize_inbound_image_files(
                                message.attachments.as_deref(),
                                &relay,
                            )
                            .await;
                            let message_text = message.prompt_text(&agent, Some(&inbound_images));
                            let message_blocks = acp_prompt_content_blocks(
                                &message_text,
                                message.attachments.as_deref(),
                                Some(inbound_images.image_paths()),
                                run.config.inline_prompt_images,
                            )?;
                            blocks.extend(message_blocks);
                            prompt_parts.push(message_text);
                            if !inbound_images.paths().is_empty() {
                                materialized_inbound_images.push(inbound_images);
                            }
                        }
                        let text = combined_inbound_channel_prompt(prompt_parts);
                        match bootstrap.take() {
                            Some(bootstrap) => {
                                let mut with_bootstrap = vec![acp_text_block(&bootstrap)];
                                with_bootstrap.extend(blocks);
                                (format!("{bootstrap}\n\n{text}"), with_bootstrap)
                            }
                            None => (text, blocks),
                        }
                    }
                };
                if matches!(goal_command, Some(GoalCommand::Resume))
                    && let Some(resume_payload) = goal_resume_turn_payload(run.latest_goal.as_ref())
                {
                    // After /goal resume, keep working: append a short nudge.
                    payload = format!("{payload}\n\n{resume_payload}");
                    content_blocks.push(acp_text_block(&resume_payload));
                }
                let primary_message_id = primary_inbound_message_id(&inbound_messages);
                ack_inbound_channel_messages(&relay, &inbound_messages);
                run.finish_reactive_wakeup(true).await;
                run.last_channel_id = Some(primary_channel_id.clone());
                let mut runtime_turn = runtime_state.begin_message_turn(
                    Some(&primary_channel_id),
                    Some(&primary_message_id),
                    inbound_messages.len(),
                    inbound_execution_sources(&inbound_messages),
                );
                if let Some(instruction) =
                    runtime_state.final_reply_instruction(Some(&primary_channel_id))
                {
                    payload.push_str(&format!("\n\n{instruction}"));
                    content_blocks.push(acp_text_block(&instruction));
                }
                run.fold_finished_seed_usage();
                if let Some(command) = goal_command.as_ref() {
                    run.apply_optimistic_goal_start(command);
                }
                send_presence(&relay, Some("busy"), run.presence());
                write_current_run_status("turn_running", false, Some(&primary_message_id));
                if let Some(command) = goal_command.as_ref() {
                    log_acp_goal_command(&display_name, command);
                }
                let cancelled = run
                    .execute_turn_with_recovery(
                        &mut events,
                        Some(&primary_channel_id),
                        Some(&primary_message_id),
                        &payload,
                        content_blocks,
                        goal_command.as_ref(),
                        true,
                        Some(&mut runtime_turn),
                        &mut materialized_inbound_images,
                    )
                    .await?;
                events.turn_ended(&primary_channel_id, cancelled);
            }
            RunLoopInput::Resume { channel_id, prompt } => {
                run.run_text_turn(
                    &mut events,
                    &channel_id,
                    &prompt,
                    None,
                    &mut materialized_inbound_images,
                )
                .await?;
            }
            RunLoopInput::Event(event) => {
                let event = *event;
                if let agent_instance_connection::AgentInstanceConnectionEvent::LocalCommand {
                    body,
                } = event
                {
                    let (Some(profile), Some(command), Some(channel_id)) = (
                        run.app.goal_profile(),
                        parse_goal_command(&body),
                        run.last_channel_id
                            .clone()
                            .or_else(|| auto_join_channel_id.clone()),
                    ) else {
                        eprintln!(
                            "{} Ignoring queued self-command `{body}`; this ACP run does not support `/goal` or has no bound channel",
                            "⚠".yellow().bold()
                        );
                        continue;
                    };
                    let last_goal_command = run.app.shared_goal.last_turn_goal_command();
                    if !crate::runtime_run_loop_input::should_dispatch_local_goal_command(
                        &body,
                        &command,
                        run.latest_goal.as_ref(),
                        last_goal_command.as_ref(),
                        "queued",
                    ) {
                        continue;
                    }
                    let payload = run.goal_input_for(&command, profile);
                    run.run_text_turn(
                        &mut events,
                        &channel_id,
                        &payload,
                        Some(&command),
                        &mut materialized_inbound_images,
                    )
                    .await?;
                    continue;
                }
                if crate::runtime_run_loop_input::handle_idle_questionnaire_event(
                    &event,
                    &relay,
                    |reply| {
                        let interrupter = run.app.interrupter();
                        async move {
                            match interrupter {
                                Ok(interrupter) => interrupter.answer_question(&reply).await,
                                Err(_) => false,
                            }
                        }
                    },
                )
                .await
                {
                    continue;
                }
                let reconnected = matches!(
                    &event,
                    agent_instance_connection::AgentInstanceConnectionEvent::Reconnected { .. }
                );
                if try_handle_vendor_connection_lifecycle(
                    &event,
                    &relay,
                    auto_join_channel_id.as_deref(),
                    &agent,
                ) == Some(true)
                {
                    relay.disconnect();
                    break;
                }
                if reconnected {
                    let status = if run.reactive_wakeup.is_some()
                        || run.app.has_active_subagents()
                        || run.subagent_wakeup_grace_deadline.is_some()
                    {
                        "busy"
                    } else {
                        "idle"
                    };
                    send_presence(&relay, Some(status), run.presence());
                }
            }
        }
    }

    run.finish_reactive_wakeup(true).await;
    run.app.shutdown().await;
    relay.graceful_disconnect().await
}

/// State of an unsolicited ACP reactive wakeup turn (for example Antigravity
/// waking itself up after a background `run_command` or `schedule` timer).
struct AcpReactiveWakeup {
    turn_id: String,
    watch: AcpTurnWatch,
    saw_message_since_tool: bool,
    settle_deadline: Option<Instant>,
    safety_idle_deadline: Option<Instant>,
    turn_guard: AgentRuntimeTurnGuard,
}

/// An ACP run: the session and the state its presence reports.
struct AcpRun<'a> {
    app: AcpSession,
    config: &'a AcpVendorConfig,
    relay: &'a Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    agent: &'a protocol::SerializedAgent,
    cmd: &'a str,
    cmd_args: &'a [String],
    cwd: Option<&'a str>,
    resume_session_key: Option<&'a str>,
    /// The trusted rules the session opened with, for a session a restart opens anew.
    trusted_rules: Option<String>,
    runtime_state: &'a AgentRuntimeStateTracker,
    skill_overlay: Vec<String>,
    latest_model: Option<String>,
    latest_effort: Option<String>,
    available_models: Vec<protocol::AgentModelInfo>,
    latest_goal: Option<protocol::AgentGoalStatus>,
    latest_usage: Option<protocol::LlmUsage>,
    /// A quota read (at startup, or after a turn) still running beside the
    /// Run. One at a time.
    seed_usage: Option<tokio::task::JoinHandle<Option<protocol::LlmUsage>>>,
    /// A quota read that landed, until the run loop folds it in.
    landed_seed_usage: Option<Option<protocol::LlmUsage>>,
    last_channel_id: Option<String>,
    pending_bg_message: Option<Option<Value>>,
    reactive_wakeup: Option<AcpReactiveWakeup>,
    subagent_wakeup_grace_deadline: Option<Instant>,
    /// Set after a turn fails with a signed-out / credential-refusal error so
    /// subsequent unaddressed channel traffic does not trigger repeat failure
    /// cards until the user explicitly addresses this instance or a turn succeeds.
    signed_out_since_last_reply: bool,
}

impl AcpRun<'_> {
    fn parameters(&self) -> &[protocol::HarnessParameter] {
        self.app
            .presentation
            .parameters
            .as_deref()
            .unwrap_or_default()
    }

    /// Adopt the model, effort and catalog the session now reports.
    fn sync(&mut self) {
        sync_acp_presentation_state(
            &self.app,
            &mut self.latest_model,
            &mut self.latest_effort,
            &mut self.available_models,
        );
    }

    fn presentation(&self) -> AgentPresentationSnapshot {
        acp_presentation_snapshot(&self.app, &self.skill_overlay, self.latest_usage.clone())
    }

    fn presence(&self) -> PresencePatch {
        PresencePatch::presentation(self.presentation())
            .goal(self.latest_goal.clone())
            .runtime_state(Some(self.runtime_state.snapshot()))
    }

    fn apply_goal(&mut self, goal: Option<protocol::AgentGoalStatus>) {
        self.latest_goal = goal;
        self.app.current_goal = self.latest_goal.clone();
        self.app
            .shared_goal
            .set_current_goal(self.latest_goal.clone());
        publish_bound_goal_state(self.latest_goal.as_ref());
    }

    fn publish_observed_goal(&mut self, goal: protocol::AgentGoalStatus) {
        let wire = (!goal_status_represents_absence(&goal)).then_some(goal);
        self.apply_goal(wire.clone());
        send_presence(self.relay, None, PresencePatch::default().goal(wire));
    }

    fn goal_input_for(&self, command: &GoalCommand, profile: AcpGoalProfile) -> String {
        acp_goal_input_with_hook(
            self.config.goal_turn_input,
            command,
            profile,
            self.latest_goal.as_ref(),
        )
    }

    fn apply_optimistic_goal_start(&mut self, command: &GoalCommand) {
        if let Some(goal) = acp_optimistic_goal_start(command, self.latest_goal.as_ref()) {
            self.apply_goal(Some(goal));
        }
    }

    fn channel_trace<'b>(&'b self, channel_id: Option<&'b str>) -> Option<TurnTrace<'b>> {
        let channel_id = channel_id?;
        Some(TurnTrace {
            relay: Some(self.relay),
            channel_id: Some(channel_id),
            source: &self.config.trace_source,
            agent: self.agent,
        })
    }

    async fn emit_recovery_trace(&self, channel_id: Option<&str>, summary: String, details: Value) {
        let Some(trace) = self.channel_trace(channel_id) else {
            return;
        };
        trace
            .send(
                "runtime_event",
                self.latest_usage.clone(),
                self.latest_model.clone(),
                serde_json::json!({
                    "category": "recovery",
                    "status": "info",
                    "summary": summary,
                    "details": details,
                }),
            )
            .await;
    }

    async fn emit_recovery_retrying_trace(
        &self,
        channel_id: Option<&str>,
        deferred: Option<&AcpDeferredTurnFailedTrace>,
        summary: String,
        details: Value,
    ) {
        let Some(trace) = self.channel_trace(channel_id) else {
            return;
        };
        let base = serde_json::json!({
            "category": "connection",
            "status": "retrying",
            "summary": summary,
            "details": details,
        });
        let payload = match deferred {
            Some(deferred) => AcpTurnIds {
                session_id: &deferred.session_id,
                turn_id: &deferred.turn_id,
            }
            .payload(base),
            None => base,
        };
        trace
            .send(
                "runtime_event",
                self.latest_usage.clone(),
                self.latest_model.clone(),
                payload,
            )
            .await;
    }

    async fn emit_deferred_turn_failed_trace(
        &self,
        channel_id: Option<&str>,
        deferred: &AcpDeferredTurnFailedTrace,
        override_error: Option<&str>,
        usage: Option<protocol::LlmUsage>,
        model: Option<String>,
    ) {
        let Some(trace) = self.channel_trace(channel_id) else {
            return;
        };
        let error = override_error.unwrap_or(&deferred.error);
        trace
            .send(
                "turn_failed",
                usage,
                model,
                AcpTurnIds {
                    session_id: &deferred.session_id,
                    turn_id: &deferred.turn_id,
                }
                .payload(serde_json::json!({ "error": error })),
            )
            .await;
    }

    fn queue_in_turn_continuation(
        &self,
        continuation: String,
        message_id: Option<&str>,
        active_prompt: &mut String,
        active_blocks: &mut Vec<Value>,
        active_goal: &mut Option<GoalCommand>,
    ) {
        *active_blocks = vec![acp_text_block(&continuation)];
        *active_prompt = continuation;
        *active_goal = None;
        write_current_run_status("turn_running", false, message_id);
        send_presence(self.relay, Some("busy"), self.presence());
    }

    #[allow(clippy::too_many_arguments)]
    async fn execute_turn_with_recovery(
        &mut self,
        events: &mut RunLoopEvents<'_>,
        channel_id: Option<&str>,
        message_id: Option<&str>,
        prompt: &str,
        content_blocks: Vec<Value>,
        goal_command: Option<&GoalCommand>,
        interrupt_history_replay: bool,
        mut runtime_turn: Option<&mut AgentRuntimeTurnGuard>,
        materialized_inbound_images: &mut Vec<LocalImageFiles>,
    ) -> error::Result<bool> {
        let mut active_prompt = prompt.to_string();
        let mut active_blocks = content_blocks;
        let mut active_goal = goal_command.cloned();
        let mut recovery_attempts: u8 = 0;
        let mut non_final_continuations =
            crate::runtime_marked_reply::NonFinalContinuationBudget::default();

        loop {
            let turn = {
                let latest_usage_snapshot = self.latest_usage.clone();
                let seed_usage = &mut self.seed_usage;
                let latest_usage = &mut self.latest_usage;
                let relay = self.relay;
                let turn_fut = submit_acp_turn_interruptible(
                    &mut self.app,
                    &mut events.rx,
                    &mut events.pending,
                    &active_prompt,
                    std::mem::take(&mut active_blocks),
                    self.latest_model.as_deref(),
                    active_goal.as_ref(),
                    interrupt_history_replay,
                    self.agent,
                    Some(relay),
                    channel_id,
                    self.runtime_state,
                    latest_usage_snapshot,
                    materialized_inbound_images,
                );
                await_turn_folding_seed_usage(turn_fut, seed_usage, |seed| {
                    *latest_usage = merge_llm_usage(Some(seed), latest_usage.take());
                    send_presence(relay, None, PresencePatch::usage(latest_usage.clone()));
                })
                .await
            };

            if let Ok(ref result) = turn
                && !result.failed
                && !events.has_shutdown_requested()
                && let Some(continuation) =
                    crate::runtime_marked_reply::maybe_prepare_non_final_continuation(
                        channel_id,
                        &self.config.display_name,
                        &mut non_final_continuations,
                        self.app.has_tracked_background_work(),
                        events.has_queued_interactive_channel_delivery(),
                    )
                    .await
            {
                self.latest_usage = merge_llm_usage(self.latest_usage.take(), result.usage.clone());
                self.latest_model = result.model.clone().or(self.latest_model.take());
                self.emit_recovery_trace(
                    channel_id,
                    format!(
                        "{} continuing unfinished non-final turn ({}/{})",
                        self.config.display_name,
                        non_final_continuations.total_continuations,
                        ACP_MAX_NON_FINAL_CONTINUATIONS
                    ),
                    serde_json::json!({
                        "attempt": non_final_continuations.total_continuations,
                        "maxAttempts": ACP_MAX_NON_FINAL_CONTINUATIONS,
                        "consecutiveNoProgress": non_final_continuations.consecutive_no_progress,
                        "maxConsecutiveNoProgress": crate::runtime_marked_reply::MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS,
                        "reason": "non_final_doc_turn_ended",
                    }),
                )
                .await;
                self.queue_in_turn_continuation(
                    continuation,
                    message_id,
                    &mut active_prompt,
                    &mut active_blocks,
                    &mut active_goal,
                );
                continue;
            }

            if let Ok(ref result) = turn
                && result.failed
                && !events.has_shutdown_requested()
            {
                let cancelled = acp_turn_result_is_cancelled(result);
                let has_queued_delivery = events.has_queued_interactive_channel_delivery();
                if let AcpRecoveryAction::ContinueOnce {
                    verify_side_effects,
                } = decide_acp_turn_recovery(
                    result.acp_recovery.as_ref(),
                    recovery_attempts,
                    cancelled,
                    has_queued_delivery,
                    result.failure_detail.as_deref(),
                ) {
                    let recovery_kind = result
                        .acp_recovery
                        .as_ref()
                        .expect("recovery hint present when ContinueOnce is returned")
                        .kind;
                    let cause_detail = result
                        .failure_detail
                        .as_deref()
                        .unwrap_or("ACP turn stalled or dropped");
                    self.latest_usage =
                        merge_llm_usage(self.latest_usage.take(), result.usage.clone());
                    self.latest_model = result.model.clone().or(self.latest_model.take());
                    recovery_attempts = recovery_attempts.saturating_add(1);
                    eprintln!(
                        "{} {} recovering interrupted turn (attempt {}/{}): {cause_detail}",
                        "↻".cyan().bold(),
                        self.config.display_name,
                        recovery_attempts,
                        ACP_MAX_AUTO_RECOVERY_ATTEMPTS
                    );
                    let recovery_summary = format!(
                        "{} recovering interrupted ACP turn ({}/{})",
                        self.config.display_name, recovery_attempts, ACP_MAX_AUTO_RECOVERY_ATTEMPTS
                    );
                    let recovery_details = serde_json::json!({
                        "attempt": recovery_attempts,
                        "maxAttempts": ACP_MAX_AUTO_RECOVERY_ATTEMPTS,
                        "restartingProcess": result.restart_after_turn,
                        "verifySideEffects": verify_side_effects,
                        "cause": cause_detail,
                    });
                    let deferred_failed = result
                        .acp_recovery
                        .as_ref()
                        .and_then(|hint| hint.deferred_turn_failed.as_ref());
                    self.emit_recovery_trace(
                        channel_id,
                        recovery_summary.clone(),
                        recovery_details.clone(),
                    )
                    .await;
                    self.emit_recovery_retrying_trace(
                        channel_id,
                        deferred_failed,
                        recovery_summary,
                        recovery_details,
                    )
                    .await;
                    if result.restart_after_turn
                        && let Err(restart_err) = self.restart().await
                    {
                        let combined = format!(
                            "{cause_detail}; automatic recovery restart also failed: {restart_err}"
                        );
                        if let Some(deferred) = deferred_failed {
                            self.emit_deferred_turn_failed_trace(
                                channel_id,
                                deferred,
                                Some(&combined),
                                result.usage.clone(),
                                result.model.clone(),
                            )
                            .await;
                        }
                        if let Some(guard) = runtime_turn.as_mut() {
                            guard.finish_as("failed");
                        }
                        report_turn_failure(self.relay, channel_id, self.agent, &combined, false);
                        send_presence(self.relay, Some("idle"), self.presence());
                        return Err(restart_err);
                    }
                    let continuation = acp_recovery_continuation_prompt(
                        &self.config.display_name,
                        recovery_kind,
                        verify_side_effects,
                        self.app.presentation.session_resumed || !result.restart_after_turn,
                    );
                    self.queue_in_turn_continuation(
                        continuation,
                        message_id,
                        &mut active_prompt,
                        &mut active_blocks,
                        &mut active_goal,
                    );
                    continue;
                }
            }

            let shutdown_requested = events.has_shutdown_requested();
            return self
                .settle_turn(
                    turn,
                    channel_id,
                    message_id,
                    runtime_turn,
                    shutdown_requested,
                )
                .await;
        }
    }

    async fn run_text_turn(
        &mut self,
        events: &mut RunLoopEvents<'_>,
        channel_id: &str,
        prompt: &str,
        goal_command: Option<&GoalCommand>,
        materialized_inbound_images: &mut Vec<LocalImageFiles>,
    ) -> error::Result<()> {
        self.finish_reactive_wakeup(true).await;
        self.last_channel_id = Some(channel_id.to_string());
        if let Some(command) = goal_command {
            self.apply_optimistic_goal_start(command);
        }
        send_presence(self.relay, Some("busy"), self.presence());
        write_current_run_status("turn_running", false, None);
        let cancelled = self
            .execute_turn_with_recovery(
                events,
                Some(channel_id),
                None,
                prompt,
                vec![acp_text_block(prompt)],
                goal_command,
                true,
                None,
                materialized_inbound_images,
            )
            .await?;
        events.turn_ended(channel_id, cancelled);
        Ok(())
    }

    /// Fold the startup quota read in under whatever turns have reported
    /// since (they are newer), and show it.
    fn fold_seed_usage(&mut self, seed: Option<protocol::LlmUsage>) {
        if seed.is_none() {
            return;
        }
        self.latest_usage = merge_llm_usage(seed, self.latest_usage.take());
        send_presence(
            self.relay,
            None,
            PresencePatch::usage(self.latest_usage.clone()),
        );
    }

    /// A startup quota read that already landed (for example during the
    /// first turn, while the run loop was not polling it).
    fn fold_finished_seed_usage(&mut self) {
        if self
            .seed_usage
            .as_ref()
            .is_some_and(|seed| seed.is_finished())
            && let Some(usage) =
                futures_util::FutureExt::now_or_never(landed_quota_usage(&mut self.seed_usage))
        {
            self.fold_seed_usage(usage);
        }
    }

    async fn restart(&mut self) -> error::Result<()> {
        self.reactive_wakeup = None;
        self.subagent_wakeup_grace_deadline = None;
        self.pending_bg_message = None;
        self.app.clear_background_tasks();
        self.runtime_state.set_waiting(None);
        restart_acp_app_session(
            &mut self.app,
            self.cmd,
            self.cmd_args,
            self.cwd,
            self.resume_session_key,
            self.trusted_rules.as_deref(),
        )
        .await?;
        let restored_goal = self.app.loaded_goal.take().or(self.latest_goal.take());
        self.apply_goal(restored_goal);
        self.relay
            .set_goal_capabilities(self.app.goal_capabilities());
        self.sync();
        Ok(())
    }

    /// Close out one turn: fold in its usage, model and goal, record the
    /// outcome, go idle and restart the session when the turn broke it.
    /// Answers whether the turn was cancelled.
    async fn settle_turn(
        &mut self,
        turn: error::Result<CodexTurnResult>,
        channel_id: Option<&str>,
        message_id: Option<&str>,
        mut runtime_turn: Option<&mut AgentRuntimeTurnGuard>,
        shutdown_requested: bool,
    ) -> error::Result<bool> {
        let mut finish_as = |outcome: &str| {
            if let Some(guard) = runtime_turn.as_mut() {
                guard.finish_as(outcome);
            }
        };
        self.fold_finished_seed_usage();
        let mut cancelled = false;
        match turn {
            Ok(turn) => {
                self.latest_usage = merge_llm_usage(self.latest_usage.take(), turn.usage.clone());
                self.latest_model = turn.model.clone().or(self.latest_model.take());
                // The turn spent quota: read it fresh, but beside the Run.
                // Antigravity's read takes ~5s, and waiting for it here kept
                // the Run busy and the next message queued that long.
                if self.seed_usage.is_none() {
                    self.seed_usage = self
                        .config
                        .spawn_turn_quota_usage(self.latest_model.clone());
                }
                let next_goal = if turn
                    .goal
                    .as_ref()
                    .is_some_and(goal_status_represents_absence)
                {
                    None
                } else {
                    turn.goal.clone().or(self.latest_goal.take())
                };
                self.apply_goal(next_goal);
                self.sync();
                cancelled = acp_turn_result_is_cancelled(&turn);
                // The outcome is already decided here; record it before a
                // failure notice instead of letting the guard unwind as unknown.
                finish_as(if cancelled {
                    "interrupted"
                } else if turn.failed {
                    "failed"
                } else {
                    "completed"
                });
                self.subagent_wakeup_grace_deadline = None;
                let subagents_active =
                    !cancelled && !turn.failed && self.app.has_active_subagents();
                if cancelled {
                    write_current_run_status(
                        "turn_interrupted",
                        false,
                        message_id.or(turn.failure_detail.as_deref()),
                    );
                } else if turn.failed {
                    if let Some(deferred) = turn
                        .acp_recovery
                        .as_ref()
                        .and_then(|hint| hint.deferred_turn_failed.as_ref())
                    {
                        self.emit_deferred_turn_failed_trace(
                            channel_id,
                            deferred,
                            None,
                            turn.usage.clone(),
                            turn.model.clone(),
                        )
                        .await;
                    }
                    let unknown_failure = format!("{} ACP turn failed", self.config.display_name);
                    let failure_detail = turn.failure_detail.as_deref().unwrap_or(&unknown_failure);
                    if crate::runtime_turn_failure::harness_signed_out_error(failure_detail) {
                        self.signed_out_since_last_reply = true;
                    }
                    report_turn_failure(
                        self.relay,
                        channel_id,
                        self.agent,
                        failure_detail,
                        turn.restart_after_turn,
                    );
                } else if subagents_active {
                    self.signed_out_since_last_reply = false;
                    write_current_run_status("turn_running", false, message_id);
                } else {
                    self.signed_out_since_last_reply = false;
                    write_current_run_status("turn_completed", true, message_id);
                }
                let presence_status = if subagents_active { "busy" } else { "idle" };
                report_local_turn_output(&self.config.display_name, &turn.local_output, channel_id);
                if turn.restart_after_turn && !shutdown_requested {
                    let restart_result = self.restart().await;
                    send_presence(self.relay, Some(presence_status), self.presence());
                    restart_result?;
                } else {
                    send_presence(self.relay, Some(presence_status), self.presence());
                }
            }
            Err(err) => {
                let error_message = format!("{} ACP turn failed: {err}", self.config.display_name);
                if crate::runtime_turn_failure::harness_signed_out_error(&error_message) {
                    self.signed_out_since_last_reply = true;
                }
                report_turn_failure(self.relay, channel_id, self.agent, &error_message, true);
                if shutdown_requested {
                    finish_as("failed");
                    send_presence(self.relay, Some("idle"), self.presence());
                    return Ok(true);
                }
                let restart_result = self.restart().await;
                finish_as("failed");
                send_presence(self.relay, Some("idle"), self.presence());
                restart_result?;
            }
        }
        Ok(cancelled)
    }
}

impl ChannelControlledRuntime for AcpRun<'_> {
    async fn request_model_switch(&mut self, requested: &str) -> Result<String, String> {
        let display_name = &self.config.display_name;
        let candidate = resolve_switchable_model(&self.available_models, display_name, requested)?;
        // A vendor that rejects the switch is reported verbatim: it used to be
        // printed locally and answered as "not available", which told the user
        // their model was wrong when the RPC had failed.
        let selected = self.app.set_model(&candidate).await.map_err(|err| {
            eprintln!(
                "{} {display_name} model switch failed: {err}",
                "⚠".yellow().bold()
            );
            format!("{display_name} model switch failed: {err}")
        })?;
        self.sync();
        Ok(selected)
    }

    async fn request_effort_switch(&mut self, requested: &str) -> Result<String, String> {
        let display_name = &self.config.display_name;
        if !models_support_efforts(&self.available_models) {
            return Err(format!("{display_name} effort catalog is unavailable"));
        }
        let cleaned = clean_run_effort(requested);
        let in_catalog = cleaned.as_deref().is_some_and(|cleaned| {
            self.available_models.iter().any(|model| {
                model
                    .supported_reasoning_efforts
                    .as_ref()
                    .is_some_and(|items| {
                        items.iter().any(|candidate| {
                            candidate.reasoning_effort.eq_ignore_ascii_case(cleaned)
                        })
                    })
            })
        });
        if !in_catalog {
            return Err(format!("Effort '{}' is not available", requested.trim()));
        }
        let selected = self
            .app
            .set_effort(cleaned.as_deref().unwrap_or_default())
            .await
            .map_err(|err| {
                eprintln!(
                    "{} {display_name} effort switch failed: {err}",
                    "⚠".yellow().bold()
                );
                format!("{display_name} effort switch failed: {err}")
            })?;
        self.sync();
        Ok(selected)
    }

    fn switch_presence(&self) -> PresencePatch {
        self.presence()
    }

    fn current_model(&self) -> Option<String> {
        self.app.current_model().map(ToString::to_string)
    }

    fn current_effort(&self) -> Option<String> {
        self.app.current_effort().map(ToString::to_string)
    }

    async fn parameter_control(
        &mut self,
        command: crate::harness_parameters::ParameterCommand,
        message: &InboundChannelMessage,
        agent: &protocol::SerializedAgent,
    ) -> Result<String, String> {
        let outcome = self.apply_parameter_control(command, message, agent).await;
        // Whatever the control did, report the state the session now holds.
        self.sync();
        outcome
    }

    fn parameter_presence(&self) -> PresencePatch {
        PresencePatch::presentation(self.presentation())
            .runtime_state(Some(self.runtime_state.snapshot()))
    }

    fn parameter_catalog(&self) -> Vec<protocol::HarnessParameter> {
        self.presentation().parameters.unwrap_or_default()
    }

    async fn next_background_ready(&mut self) -> bool {
        if !self.should_poll_background() {
            let usage = landed_quota_usage(&mut self.seed_usage).await;
            self.landed_seed_usage = Some(usage);
            return true;
        }
        if self.pending_bg_message.is_some() {
            return true;
        }
        let deadline = self.background_deadline(Instant::now());
        let has_parked_questions = self
            .reactive_wakeup
            .as_ref()
            .is_some_and(|wakeup| !wakeup.watch.parked_question_keys.is_empty());
        let questions = self.app.questions.clone();
        let wait_deadline = async {
            match deadline {
                Some(at) => tokio::time::sleep_until(at.into()).await,
                None => std::future::pending().await,
            }
        };
        tokio::select! {
            msg = self.app.next_message() => {
                self.pending_bg_message = Some(msg);
                true
            }
            () = wait_deadline => true,
            () = questions.changed(), if has_parked_questions => true,
            usage = landed_quota_usage(&mut self.seed_usage) => {
                self.landed_seed_usage = Some(usage);
                true
            }
        }
    }

    async fn handle_background_ready(&mut self) {
        if let Some(seed) = self.landed_seed_usage.take() {
            self.fold_seed_usage(seed);
        }
        if let Some(maybe_msg) = self.pending_bg_message.take() {
            match maybe_msg {
                Some(message) => self.handle_background_acp_message(message).await,
                None => {
                    self.app.inbox_closed = true;
                    self.abort_background_activity();
                    return;
                }
            }
        }
        if self.reactive_wakeup.is_some()
            && let Some(status) = self.app.poll_child_exited()
        {
            self.app.inbox_closed = true;
            let externally_terminated =
                crate::runtime_claude_turn::exit_status_signal_terminated(status);
            let detail = with_stderr_tail(
                format!(
                    "{} ACP process exited unexpectedly ({status}) while stdout remained open",
                    self.config.display_name
                ),
                &self.app.stderr_tail,
            );
            self.fail_reactive_wakeup(detail, !externally_terminated)
                .await;
            return;
        }
        enum WakeupAction {
            Continue,
            Settle,
            Fail { detail: String, restart: bool },
            Stall(AcpStallSnapshot),
        }
        let action = if let Some(wakeup) = self.reactive_wakeup.as_mut() {
            wakeup.watch.prune_questions(&self.app.questions);
            let now = Instant::now();
            let turn_timeout = acp_turn_timeout(self.config.turn_timeout_env);
            let quiet_long = wakeup.watch.poll_quiet_liveness(&mut self.app, now, false);
            let timed_out = wakeup.settle_deadline.is_some_and(|d| now >= d)
                || wakeup.safety_idle_deadline.is_some_and(|d| now >= d);
            if timed_out && !self.app.questions.any() {
                if let Some(refusal) =
                    acp_account_refusal_detail(&self.config.display_name, &wakeup.watch.output)
                {
                    WakeupAction::Fail {
                        detail: refusal,
                        restart: false,
                    }
                } else if let Some(err_notice) = wakeup.watch.last_error_notice.clone()
                    && !wakeup.saw_message_since_tool
                {
                    WakeupAction::Fail {
                        detail: with_stderr_tail(
                            format!(
                                "{} ACP reactive wakeup failed: {err_notice}",
                                self.config.display_name
                            ),
                            &self.app.stderr_tail,
                        ),
                        restart: false,
                    }
                } else {
                    WakeupAction::Settle
                }
            } else if now >= wakeup.watch.last_event_at + turn_timeout {
                match wakeup
                    .watch
                    .try_extend_inactivity(&mut self.app, now, turn_timeout, false)
                {
                    Ok(()) => WakeupAction::Continue,
                    Err(stall) => {
                        if let Some(refusal) = acp_account_refusal_detail(
                            &self.config.display_name,
                            &wakeup.watch.output,
                        ) {
                            WakeupAction::Fail {
                                detail: refusal,
                                restart: false,
                            }
                        } else {
                            WakeupAction::Stall(stall)
                        }
                    }
                }
            } else {
                report_runtime_waiting(
                    Some(self.relay),
                    Some(self.runtime_state),
                    wakeup.watch.waiting(&self.app, now, quiet_long, false),
                );
                WakeupAction::Continue
            }
        } else {
            WakeupAction::Continue
        };
        match action {
            WakeupAction::Settle => self.finish_reactive_wakeup(false).await,
            WakeupAction::Fail { detail, restart } => {
                self.fail_reactive_wakeup(detail, restart).await;
            }
            WakeupAction::Stall(stall) => {
                self.stall_reactive_wakeup(stall).await;
            }
            WakeupAction::Continue => {
                if self.reactive_wakeup.is_none()
                    && (self.app.has_tracked_background_work()
                        || self.subagent_wakeup_grace_deadline.is_some())
                {
                    self.reconcile_between_turn_background_work();
                }
            }
        }
    }
}

impl AcpRun<'_> {
    fn should_poll_background(&self) -> bool {
        self.config.supports_background_tasks && !self.app.inbox_closed
    }

    #[cfg(test)]
    fn has_active_background_work(&self) -> bool {
        self.app.has_tracked_background_work()
            || self.subagent_wakeup_grace_deadline.is_some()
            || self.reactive_wakeup.is_some()
    }

    fn background_deadline(&self, now: Instant) -> Option<Instant> {
        if let Some(wakeup) = self.reactive_wakeup.as_ref() {
            let turn_timeout = acp_turn_timeout(self.config.turn_timeout_env);
            let inactivity_deadline = wakeup.watch.last_event_at + turn_timeout;
            let liveness_check = wakeup.watch.liveness_deadline(&self.app);
            return [
                wakeup.watch.tool_waits.deadline(now),
                wakeup.settle_deadline,
                wakeup.safety_idle_deadline,
                Some(liveness_check),
                Some(inactivity_deadline),
            ]
            .into_iter()
            .flatten()
            .min();
        }
        if let Some(grace) = self.subagent_wakeup_grace_deadline {
            return Some(grace);
        }
        if self.app.has_tracked_background_work() {
            return Some(now + self.app.subagent_poll_interval);
        }
        None
    }

    fn reconcile_between_turn_background_work(&mut self) {
        let had_subagent_wait =
            self.app.has_active_subagents() || self.subagent_wakeup_grace_deadline.is_some();
        let (refresh, any_changed) = self.app.refresh_background_work();
        if any_changed {
            self.app.publish_background_tasks();
        }
        if !had_subagent_wait {
            if any_changed {
                report_runtime_waiting(
                    Some(self.relay),
                    Some(self.runtime_state),
                    self.app.background_tasks.waiting(),
                );
            }
            return;
        }
        if refresh.active > 0 {
            self.subagent_wakeup_grace_deadline = None;
            return;
        }
        let now = Instant::now();
        if refresh.dropped_to_zero_with_report {
            self.subagent_wakeup_grace_deadline = Some(now + self.app.subagent_wakeup_grace);
            return;
        }
        if self
            .subagent_wakeup_grace_deadline
            .is_some_and(|deadline| now < deadline)
        {
            return;
        }
        self.subagent_wakeup_grace_deadline = None;
        self.runtime_state
            .set_waiting(self.app.background_tasks.waiting());
        write_current_run_status("turn_completed", true, None);
        send_presence(self.relay, Some("idle"), self.presence());
    }

    async fn send_background_trace(
        &self,
        session_id: &str,
        turn_id: &str,
        phase: &str,
        usage: Option<protocol::LlmUsage>,
        chunk_update: Option<&Value>,
        fields: Value,
    ) {
        let Some(channel_id) = self.last_channel_id.as_deref() else {
            return;
        };
        let trace_source = self.config.trace_source.clone();
        let trace = TurnTrace {
            relay: Some(self.relay),
            channel_id: Some(channel_id),
            source: &trace_source,
            agent: self.agent,
        };
        let turn_ids = AcpTurnIds {
            session_id,
            turn_id,
        };
        let payload = match chunk_update {
            Some(update) => turn_ids.chunk_payload(update, fields),
            None => turn_ids.payload(fields),
        };
        trace
            .send(phase, usage, self.latest_model.clone(), payload)
            .await;
    }

    async fn ensure_reactive_wakeup(&mut self, received: Instant) -> &mut AcpReactiveWakeup {
        self.subagent_wakeup_grace_deadline = None;
        if self.reactive_wakeup.is_none() {
            let id = self.app.next_id;
            self.app.next_id += 1;
            let turn_id = format!("bg-{id}");
            let turn_guard = self
                .runtime_state
                .begin_turn(self.last_channel_id.as_deref(), None);
            self.runtime_state.set_waiting(None);
            write_current_run_status("turn_running", false, None);
            send_presence(self.relay, Some("busy"), self.presence());
            if let Some(session_id) = self.app.session_id.clone() {
                self.send_background_trace(
                    &session_id,
                    &turn_id,
                    "turn_started",
                    None,
                    None,
                    serde_json::json!({ "reactiveWakeup": true }),
                )
                .await;
            }
            let mut watch = AcpTurnWatch::new(
                self.app.tool_wait_threshold,
                self.app
                    .read_antigravity_disk_activity()
                    .latest_progress_nanos,
                (received, unix_millis_now()),
            );
            watch.next_liveness_poll = received + self.app.tool_wait_threshold;
            self.reactive_wakeup = Some(AcpReactiveWakeup {
                turn_id,
                watch,
                saw_message_since_tool: false,
                settle_deadline: None,
                safety_idle_deadline: Some(received + ACP_REACTIVE_WAKEUP_START_GRACE),
                turn_guard,
            });
        }
        self.reactive_wakeup
            .as_mut()
            .expect("reactive wakeup initialized")
    }

    async fn touch_reactive_wakeup(
        &mut self,
        received: (Instant, u64),
        settle_deadline: Option<Instant>,
    ) -> &mut AcpReactiveWakeup {
        let wakeup = self.ensure_reactive_wakeup(received.0).await;
        wakeup.watch.note_activity(received);
        wakeup.settle_deadline = settle_deadline;
        wakeup.safety_idle_deadline = None;
        wakeup
    }

    async fn handle_background_acp_message(&mut self, message: Value) {
        let received = (Instant::now(), unix_millis_now());
        self.app.observe_message(&message);
        self.latest_usage = merge_llm_usage(
            self.latest_usage.take(),
            self.app.presentation.usage.clone(),
        );
        self.latest_model = self
            .app
            .presentation
            .model
            .clone()
            .or(self.latest_model.take());
        if self
            .relay
            .set_goal_capabilities(self.app.goal_capabilities())
        {
            send_presence(self.relay, None, self.presence());
        }

        let channel_id = self.last_channel_id.clone();
        match self
            .app
            .handle_turn_server_request(&message, Some(self.relay), channel_id.as_deref())
            .await
        {
            Ok(AcpTurnServerRequest::ParkedQuestion { key, prompt }) => {
                self.touch_reactive_wakeup(received, None)
                    .await
                    .watch
                    .park_question(key, prompt, received);
                return;
            }
            Ok(AcpTurnServerRequest::Handled) => return,
            Ok(AcpTurnServerRequest::NotHandled) | Err(_) => {}
        }

        let Some(session_id) = self.app.session_id.clone() else {
            return;
        };
        let Some(update) = acp_session_update_for(&message, &session_id) else {
            return;
        };
        let session_update = update.str_field("sessionUpdate");
        match session_update {
            Some("tool_call" | "tool_call_update") => {
                self.app.observe_activity(
                    update,
                    Some(self.relay),
                    self.last_channel_id.as_deref(),
                );
                let terminal =
                    crate::runtime_waiting::acp_tool_is_terminal(update.str_field("status"));
                let completed_bg = if self.reactive_wakeup.is_none() {
                    if terminal {
                        let removed = update
                            .str_field("toolCallId")
                            .is_some_and(|id| self.app.background_tasks.remove(id));
                        if removed {
                            self.app.publish_background_tasks();
                        }
                        removed
                    } else {
                        true
                    }
                } else {
                    false
                };
                if self.reactive_wakeup.is_none() && !completed_bg {
                    return;
                }
                self.ensure_reactive_wakeup(received.0).await;
                let (turn_id, bg_changed) = {
                    let wakeup = self
                        .reactive_wakeup
                        .as_mut()
                        .expect("reactive wakeup initialized");
                    let bg_changed = if !completed_bg || !terminal {
                        let changed = observe_acp_tool_wait(
                            session_update,
                            update,
                            &mut wakeup.watch.tool_waits,
                            &mut wakeup.watch.daemon_tool_ids,
                            &mut self.app.background_tasks,
                            received,
                        );
                        if session_update == Some("tool_call") && !terminal {
                            wakeup.saw_message_since_tool = false;
                        }
                        wakeup.watch.note_activity(received);
                        wakeup.settle_deadline = None;
                        wakeup.safety_idle_deadline = None;
                        changed
                    } else {
                        wakeup.watch.note_activity(received);
                        false
                    };
                    (wakeup.turn_id.clone(), bg_changed)
                };
                if bg_changed {
                    self.app.publish_background_tasks();
                }
                if let Some(goal) = self.app.observe_goal_from_update(update) {
                    self.publish_observed_goal(goal);
                }
                let event = session_update.unwrap_or("tool_call_update");
                self.send_background_trace(
                    &session_id,
                    &turn_id,
                    event,
                    None,
                    None,
                    serde_json::json!({ "update": redact_data_urls_value(update) }),
                )
                .await;
            }
            Some("goal_update" | "goal_status" | "session_goal_update") => {
                if let Some(goal) = self.app.observe_goal_from_update(update) {
                    self.publish_observed_goal(goal);
                }
            }
            Some("agent_message_chunk" | "agent_thought_chunk") => {
                if let Some(delta) = update.str_at("/content/text") {
                    let is_message = session_update == Some("agent_message_chunk");
                    if is_message
                        && self
                            .latest_goal
                            .as_ref()
                            .is_some_and(|goal| goal.active == Some(true))
                        && (delta.contains("GOAL_COMPLETE") || delta.contains("GOAL_CANCELLED"))
                        && let Some(goal) =
                            acp_goal_status_from_sentinel_markers(delta, self.latest_goal.as_ref())
                    {
                        self.publish_observed_goal(goal);
                    }
                    let settle = self.app.reactive_wakeup_settle;
                    let display_name = self.config.display_name.clone();
                    let wakeup = self.touch_reactive_wakeup(received, None).await;
                    if is_message {
                        wakeup.saw_message_since_tool = true;
                        wakeup.watch.output.push_str(delta);
                        if acp_account_refusal_detail(&display_name, &wakeup.watch.output).is_some()
                        {
                            wakeup.settle_deadline = Some(received.0 + settle);
                        }
                    }
                    let turn_id = wakeup.turn_id.clone();
                    let (phase, fields) = if is_message {
                        ("assistant_delta", serde_json::json!({ "delta": delta }))
                    } else {
                        ("runtime_event", acp_reasoning_payload(delta))
                    };
                    self.send_background_trace(
                        &session_id,
                        &turn_id,
                        phase,
                        None,
                        Some(update),
                        fields,
                    )
                    .await;
                }
            }
            Some("plan") => {
                let turn_id = self
                    .touch_reactive_wakeup(received, None)
                    .await
                    .turn_id
                    .clone();
                self.send_background_trace(
                    &session_id,
                    &turn_id,
                    "runtime_event",
                    None,
                    None,
                    acp_plan_payload(update),
                )
                .await;
            }
            Some("error" | "turn_error" | "stream_error" | "agent_error") => {
                let detail = acp_error_message(update);
                if !detail.is_empty() {
                    let settle = self.app.reactive_wakeup_settle;
                    let wakeup = self.ensure_reactive_wakeup(received.0).await;
                    wakeup.watch.note_activity(received);
                    wakeup.watch.last_error_notice = Some(detail.clone());
                    if wakeup.watch.tool_waits.is_empty() {
                        wakeup.settle_deadline = Some(received.0 + settle);
                    }
                    let turn_id = wakeup.turn_id.clone();
                    self.send_background_trace(
                        &session_id,
                        &turn_id,
                        "runtime_event",
                        None,
                        None,
                        acp_error_trace_payload(&detail),
                    )
                    .await;
                }
            }
            Some("notice") => {
                if let Some(err_notice) = acp_session_error_notice_detail(update)
                    && let Some(wakeup) = self.reactive_wakeup.as_mut()
                {
                    wakeup.watch.last_error_notice = Some(err_notice);
                }
                if let (Some(payload), Some(turn_id)) = (
                    acp_session_notice_payload(update),
                    self.reactive_wakeup.as_ref().map(|w| w.turn_id.clone()),
                ) {
                    self.send_background_trace(
                        &session_id,
                        &turn_id,
                        "runtime_event",
                        None,
                        None,
                        payload,
                    )
                    .await;
                }
            }
            Some("usage_update") => {
                if let Some(goal) = self.app.poll_goal_transcript() {
                    self.publish_observed_goal(goal);
                }
                if let Some(wakeup) = self.reactive_wakeup.as_mut() {
                    wakeup.watch.note_activity(received);
                    wakeup.safety_idle_deadline = None;
                    if wakeup.watch.tool_waits.is_empty() || wakeup.saw_message_since_tool {
                        wakeup.settle_deadline = Some(received.0 + self.app.reactive_wakeup_settle);
                    }
                }
            }
            _ => {}
        }
    }

    async fn finish_reactive_wakeup(&mut self, for_new_turn: bool) {
        if !for_new_turn
            && let Some(refusal) = self.reactive_wakeup.as_ref().and_then(|wakeup| {
                acp_account_refusal_detail(&self.config.display_name, &wakeup.watch.output)
            })
        {
            self.fail_reactive_wakeup(refusal, false).await;
            return;
        }
        self.subagent_wakeup_grace_deadline = None;
        let Some(mut wakeup) = self.reactive_wakeup.take() else {
            return;
        };
        if wakeup.saw_message_since_tool || for_new_turn {
            promote_acp_background_tasks(
                &mut wakeup.watch.tool_waits,
                &wakeup.watch.daemon_tool_ids,
                &mut self.app.background_tasks,
            );
        }
        let _ = self.app.refresh_background_work();
        self.app.publish_background_tasks();
        if let Some(session_id) = self.app.session_id.clone() {
            self.send_background_trace(
                &session_id,
                &wakeup.turn_id,
                "turn_completed",
                self.latest_usage.clone(),
                None,
                serde_json::json!({ "reactiveWakeup": true }),
            )
            .await;
        }
        let subagents_active = !for_new_turn && self.app.has_active_subagents();
        self.runtime_state.set_waiting(if subagents_active {
            None
        } else {
            self.app.background_tasks.waiting()
        });
        wakeup.turn_guard.finish_as("completed");
        if !for_new_turn {
            if subagents_active {
                write_current_run_status("turn_running", false, None);
                send_presence(self.relay, Some("busy"), self.presence());
            } else {
                write_current_run_status("turn_completed", true, None);
                send_presence(self.relay, Some("idle"), self.presence());
            }
        }
    }

    async fn fail_reactive_wakeup(&mut self, detail: String, restart_after_turn: bool) {
        self.subagent_wakeup_grace_deadline = None;
        let Some(mut wakeup) = self.reactive_wakeup.take() else {
            return;
        };
        wakeup.watch.tool_waits.clear();
        let _ = self.app.refresh_background_work();
        self.app.publish_background_tasks();
        if let Some(session_id) = self.app.session_id.clone() {
            self.send_background_trace(
                &session_id,
                &wakeup.turn_id,
                "turn_failed",
                self.latest_usage.clone(),
                None,
                serde_json::json!({
                    "reactiveWakeup": true,
                    "error": detail,
                }),
            )
            .await;
        }
        wakeup.turn_guard.finish_as("failed");
        report_turn_failure(
            self.relay,
            self.last_channel_id.as_deref(),
            self.agent,
            &detail,
            restart_after_turn,
        );
        self.runtime_state
            .set_waiting(self.app.background_tasks.waiting());
        if restart_after_turn && let Err(err) = self.restart().await {
            eprintln!(
                "{} {} reactive wakeup restart failed: {err}",
                "⚠".yellow().bold(),
                self.config.display_name
            );
        }
        send_presence(self.relay, Some("idle"), self.presence());
    }

    async fn stall_reactive_wakeup(&mut self, stall: AcpStallSnapshot) {
        let Some((turn_id, payload)) = self.reactive_wakeup.as_ref().map(|w| {
            let summary = format!(
                "{} ACP reactive wakeup silent for {}s{}; cancelling stalled wakeup",
                self.config.display_name, stall.elapsed_quiet_secs, stall.wait_context
            );
            (
                w.turn_id.clone(),
                w.watch
                    .stall_trace_payload(&self.app, &stall, true, summary),
            )
        }) else {
            return;
        };
        let detail = with_stderr_tail(
            format!(
                "{} ACP reactive wakeup timed out after {}s without agent events{} (code={})",
                self.config.display_name,
                stall.elapsed_quiet_secs,
                stall.wait_context,
                stall.stall_code
            ),
            &self.app.stderr_tail,
        );
        let restart = if let Some(session_id) = self.app.session_id.clone() {
            self.send_background_trace(
                &session_id,
                &turn_id,
                "runtime_event",
                self.latest_usage.clone(),
                None,
                payload,
            )
            .await;
            self.app
                .write_message(&acp_cancel_notification(&session_id))
                .await
                .is_err()
        } else {
            true
        };
        self.fail_reactive_wakeup(detail, restart).await;
    }

    fn abort_background_activity(&mut self) {
        self.subagent_wakeup_grace_deadline = None;
        if let Some(mut wakeup) = self.reactive_wakeup.take() {
            wakeup.turn_guard.finish_as("failed");
        }
        self.app.clear_background_tasks();
        self.runtime_state.set_waiting(None);
        send_presence(self.relay, Some("idle"), self.presence());
    }

    async fn apply_parameter_control(
        &mut self,
        command: crate::harness_parameters::ParameterCommand,
        message: &InboundChannelMessage,
        agent: &protocol::SerializedAgent,
    ) -> Result<String, String> {
        let (id, value) =
            crate::harness_parameter_toggles::resolve(command, self.parameters(), message, agent)?;
        let notice = match value {
            Some(value) => self
                .app
                .set_parameter(&id, &value)
                .await
                .map(|selected| format!("{id}: {selected}"))
                .map_err(|error| error.to_string())?,
            None => crate::harness_parameters::status(self.parameters(), &id)?,
        };
        crate::harness_parameter_toggles::complete(message, agent, self.parameters())?;
        Ok(notice)
    }
}

fn acp_text_block(text: &str) -> Value {
    serde_json::json!({ "type": "text", "text": text })
}

/// Build ACP `session/prompt` content blocks. Vendors with `inline_prompt_images`
/// receive base64 image blocks; Antigravity reads materialized local attachment
/// files on demand via `read_file`, keeping long sessions free of eager media
/// payloads and avoiding double ingestion.
pub(crate) fn acp_prompt_content_blocks(
    text: &str,
    attachments: Option<&[protocol::ChannelAttachment]>,
    local_image_paths: Option<&[PathBuf]>,
    inline_prompt_images: bool,
) -> error::Result<Vec<Value>> {
    if inline_prompt_images {
        prompt_content_blocks(text, attachments, local_image_paths, ImageBlockShape::Acp)
    } else {
        Ok(vec![acp_text_block(text)])
    }
}

fn prompt_with_optional_bootstrap(bootstrap: &mut Option<String>, text: &str) -> String {
    match bootstrap.take() {
        Some(bootstrap) => format!("{bootstrap}\n\n{text}"),
        None => text.to_string(),
    }
}

#[allow(clippy::too_many_arguments)]
async fn submit_acp_turn_interruptible(
    app: &mut AcpSession,
    event_rx: &mut mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
    text: &str,
    content_blocks: Vec<Value>,
    model: Option<&str>,
    goal_command: Option<&GoalCommand>,
    interrupt_history_replay: bool,
    agent: &protocol::SerializedAgent,
    trace_relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
    trace_channel_id: Option<&str>,
    runtime_state: &AgentRuntimeStateTracker,
    latest_usage: Option<protocol::LlmUsage>,
    materialized_inbound_images: &mut Vec<LocalImageFiles>,
) -> error::Result<CodexTurnResult> {
    let display_name = app.config.display_name.clone();
    let inline_prompt_images = app.config.inline_prompt_images;
    let active_model = app.current_model().or(model).map(ToString::to_string);
    let active_effort = app.current_effort().map(ToString::to_string);
    app.steered_prompts.reset_turn_cancellation();
    let interrupter = app.interrupter()?;
    let turn = app.submit_turn(
        text,
        content_blocks,
        model,
        goal_command,
        agent,
        trace_relay,
        trace_channel_id,
        Some(runtime_state),
    );
    let harness_label = format!("{display_name} ACP");
    let result = crate::runtime_run_loop_input::await_turn_with_live_sync_or_shutdown(
        turn,
        event_rx,
        pending_events,
        trace_channel_id,
        &interrupter,
        crate::runtime_run_loop_input::SHUTDOWN_INTERRUPT_GRACE,
        async |event, pending| {
        let relay = trace_relay.map(|relay| relay.as_ref());
        // Self-queued `xmatrix goal` commands join the active turn immediately
        // when the ACP agent accepts mid-turn prompts and advertises `/goal`,
        // instead of waiting for a long steered turn to close. If the agent
        // rejects the concurrent prompt, the turn loop disables steering for
        // this session and defers the command back into `pending_events`.
        if interrupter.can_steer()
            && let agent_instance_connection::AgentInstanceConnectionEvent::LocalCommand { body } =
                event
            && let Some(command) = parse_goal_command(body)
            && let Some(profile) = interrupter.goal_profile()
        {
            let current_goal = interrupter.current_goal();
            let active_goal_command = interrupter.active_goal_command();
            if !crate::runtime_run_loop_input::should_dispatch_local_goal_command(
                body,
                &command,
                current_goal.as_ref(),
                active_goal_command.as_ref(),
                "mid-turn",
            ) {
                return true;
            }
            let payload = interrupter.goal_input_for(&command, profile, current_goal.as_ref());
            match interrupter
                .steer_goal_command(event, current_goal.clone(), vec![acp_text_block(&payload)])
                .await
            {
                Ok(true) => {
                    let optimistic = acp_optimistic_goal_start(&command, current_goal.as_ref());
                    interrupter.record_steered_goal(command.clone(), optimistic.clone());
                    if let Some(next_goal) = optimistic {
                        let wire_goal =
                            (!goal_status_represents_absence(&next_goal)).then_some(next_goal);
                        publish_bound_goal_state(wire_goal.as_ref());
                        if let Some(relay) = relay {
                            send_presence(relay, None, PresencePatch::default().goal(wire_goal));
                        }
                    }
                    log_acp_goal_command(&display_name, &command);
                    return true;
                }
                Ok(false) => {}
                Err(err) => eprintln!(
                    "{} {display_name} ACP goal steer failed: {err}; deferring until turn end",
                    "⚠".yellow().bold()
                ),
            }
        }
        handle_active_turn_event(
            event,
            &interrupter,
            relay,
            trace_channel_id,
            agent,
            runtime_state,
            &latest_usage,
            interrupt_history_replay,
            &harness_label,
            active_model.as_deref(),
            active_effort.as_deref(),
            pending,
            materialized_inbound_images,
            |input, attachments, image_paths| {
                acp_prompt_content_blocks(input, attachments, image_paths, inline_prompt_images)
                    .unwrap_or_else(|err| {
                        eprintln!(
                            "{} {display_name} ACP steer content block build failed: {err}; falling back to text-only steer",
                            "⚠".yellow().bold()
                        );
                        vec![acp_text_block(input)]
                    })
            },
        )
        .await
    })
    .await;
    for deferred in app.steered_prompts.take_deferred().into_iter().rev() {
        pending_events.push_front(deferred);
    }
    match result {
        Some(outcome) => outcome,
        None => Ok(CodexTurnResult {
            failure_reported_by_hub: false,
            local_output: String::new(),
            restart_after_turn: false,
            failed: true,
            failure_detail: Some(format!("{display_name} ACP turn cancelled for shutdown")),
            usage: None,
            goal: None,
            model: None,
            acp_recovery: None,
        }),
    }
}

fn current_agent_channel_ordinal(agent: &protocol::SerializedAgent) -> Option<&str> {
    if let (Some(instance_id), Some(instances)) =
        (agent.instance_id.as_deref(), agent.instances.as_deref())
        && let Some(ordinal) = instances
            .iter()
            .find(|inst| inst.id == instance_id)
            .and_then(|inst| inst.channel_instance_id.as_deref())
            .map(str::trim)
            .filter(|value| !value.is_empty())
    {
        return Some(ordinal);
    }
    agent
        .instance_id
        .as_deref()
        .and_then(|id| id.rsplit_once(':').map(|(_, suffix)| suffix))
        .filter(|suffix| !suffix.is_empty() && suffix.chars().all(|c| c.is_ascii_digit()))
}

fn body_explicitly_mentions_agent(body: &str, agent: &protocol::SerializedAgent) -> bool {
    let agent_name = agent.name.trim();
    if agent_name.is_empty() {
        return false;
    }
    let agent_ordinal = current_agent_channel_ordinal(agent);
    let bytes = body.as_bytes();
    for (at_idx, ch) in body.char_indices() {
        if ch != '@' {
            continue;
        }
        if at_idx > 0 {
            let prev = bytes[at_idx - 1];
            if prev.is_ascii_alphanumeric() || matches!(prev, b'_' | b'.' | b'-') {
                continue;
            }
        }
        let after_at = &body[at_idx + 1..];
        let token_len = after_at
            .find(|c: char| {
                c.is_whitespace()
                    || matches!(
                        c,
                        ',' | ';'
                            | '!'
                            | '?'
                            | ')'
                            | ']'
                            | '}'
                            | '"'
                            | '\''
                            | '`'
                            | '<'
                            | '>'
                            | '，'
                            | '。'
                            | '！'
                            | '？'
                    )
            })
            .unwrap_or(after_at.len());
        let token = &after_at[..token_len];
        if token.eq_ignore_ascii_case(agent_name) {
            return true;
        }
        if let Some((name, suffix)) = token.split_once(':')
            && name.eq_ignore_ascii_case(agent_name)
            && !suffix.is_empty()
        {
            let first_segment = suffix.split(':').next().unwrap_or("");
            if first_segment.chars().all(|c| c.is_ascii_digit()) {
                if agent_ordinal.is_none_or(|ordinal| ordinal == first_segment) {
                    return true;
                }
            } else {
                return true;
            }
        }
    }
    false
}

fn inbound_messages_explicitly_address_agent(
    messages: &[InboundChannelMessage],
    agent: &protocol::SerializedAgent,
) -> bool {
    let prefixed_agent_id = format!("agent:{}", agent.id);
    messages.iter().any(|message| {
        body_explicitly_mentions_agent(&message.body, agent)
            || message.reply_to.as_ref().is_some_and(|reply| {
                (reply.from.instance_id.is_some() && reply.from.instance_id == agent.instance_id)
                    || reply
                        .from
                        .identity_id
                        .as_deref()
                        .is_some_and(|id| id == agent.id || id == prefixed_agent_id)
            })
    })
}

/// Start the agent again and resume its session. The model, effort and
/// parameters chosen in the session that ended are chosen again: they were
/// the person's, not the process's. A choice the agent no longer offers is
/// reported and left at its default.
async fn restart_acp_app_session(
    app: &mut AcpSession,
    cmd: &str,
    cmd_args: &[String],
    cwd: Option<&str>,
    resume_session_key: Option<&str>,
    trusted_rules: Option<&str>,
) -> error::Result<()> {
    let chosen = AcpSessionChoices::of(app);
    let config = app.config.clone();
    #[cfg(test)]
    let control_timeout = app.control_request_timeout;
    app.shutdown().await;
    *app = AcpSession::spawn(cmd, cmd_args, cwd, config.clone()).await?;
    #[cfg(test)]
    if let Some(timeout) = control_timeout {
        app.set_control_request_timeout(timeout);
    }
    let opened = app
        .initialize(cwd, resume_session_key, true, trusted_rules)
        .await;
    let _ = open_acp_session_with_load_fallback(
        app,
        cmd,
        cmd_args,
        cwd,
        resume_session_key,
        true,
        trusted_rules,
        opened,
        " during restart",
    )
    .await?;
    chosen.restore(app).await;
    Ok(())
}

/// What a session had chosen: its model, effort and other parameter values.
struct AcpSessionChoices {
    model: Option<String>,
    effort: Option<String>,
    parameters: Vec<(String, String)>,
}

impl AcpSessionChoices {
    fn of(app: &AcpSession) -> Self {
        let effort_id = app.presentation.effort_config_id.as_deref();
        let parameters = app
            .presentation
            .parameters
            .as_deref()
            .unwrap_or_default()
            .iter()
            .filter(|parameter| {
                !matches!(parameter.id.as_str(), "model" | "models")
                    && Some(parameter.id.as_str()) != effort_id
            })
            .filter_map(|parameter| {
                parameter
                    .current_value
                    .clone()
                    .map(|value| (parameter.id.clone(), value))
            })
            .collect();
        Self {
            model: app.current_model().map(str::to_string),
            effort: app.current_effort().map(str::to_string),
            parameters,
        }
    }

    async fn restore(self, app: &mut AcpSession) {
        let name = app.config.display_name.clone();
        let warn = |what: &str, err: &CliError| {
            eprintln!(
                "{} {name} kept its default {what} after restarting: {err}",
                "⚠".yellow().bold()
            );
        };
        if let Some(model) = self
            .model
            .filter(|model| app.current_model() != Some(model.as_str()))
            && let Err(err) = app.set_model(&model).await
        {
            warn("model", &err);
        }
        if let Some(effort) = self
            .effort
            .filter(|effort| app.current_effort() != Some(effort.as_str()))
            && app.presentation.effort_config_id.is_some()
            && let Err(err) = app.set_effort(&effort).await
        {
            warn("effort", &err);
        }
        for (id, value) in self.parameters {
            let current = app
                .presentation
                .parameters
                .as_deref()
                .unwrap_or_default()
                .iter()
                .find(|parameter| parameter.id == id)
                .and_then(|parameter| parameter.current_value.clone());
            if current.as_deref() != Some(value.as_str())
                && let Err(err) = app.set_parameter(&id, &value).await
            {
                warn(&id, &err);
            }
        }
    }
}

fn acp_presentation_snapshot(
    app: &AcpSession,
    command_overlay: &[String],
    usage: Option<protocol::LlmUsage>,
) -> AgentPresentationSnapshot {
    let mut presentation = app.presentation_snapshot(command_overlay);
    presentation.usage = merge_llm_usage(presentation.usage, usage);
    presentation
}

fn sync_acp_presentation_state(
    app: &AcpSession,
    latest_model: &mut Option<String>,
    latest_effort: &mut Option<String>,
    available_models: &mut Vec<protocol::AgentModelInfo>,
) {
    *latest_model = app.current_model().and_then(clean_run_model);
    *latest_effort = app.current_effort().and_then(clean_run_effort);
    *available_models = app.available_models().to_vec();
    write_current_run_model(latest_model.as_deref());
    write_current_run_effort(latest_effort.as_deref());
}

/// Negotiated afresh after each initialize. A dedicated steer never starts
/// another prompt, even if the current turn ends while the request is in flight.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum AcpSteering {
    Disabled,
    QueuedPrompt,
    InjectedPrompt,
    Extension,
}

impl AcpSteering {
    fn negotiate(initialized: &Value, config: &AcpVendorConfig) -> Self {
        if initialized
            .pointer("/_meta/steering/supported")
            .and_then(Value::as_bool)
            == Some(true)
        {
            Self::Extension
        } else if !config.supports_mid_turn_steer {
            Self::Disabled
        } else if config.injects_mid_turn_steer {
            Self::InjectedPrompt
        } else {
            Self::QueuedPrompt
        }
    }
}

#[derive(Clone)]
struct AcpInterrupter {
    write: AppServerWrite,
    session_id: String,
    questions: crate::runtime_harness_questions::PendingQuestions<(Value, Value)>,
    steered_prompts: AcpSteeredPrompts,
    steering: AcpSteering,
    grok_post_tool_nudge: bool,
    shared_goal: AcpSharedGoalState,
    goal_turn_input: Option<AcpGoalTurnInputHook>,
}

impl AcpInterrupter {
    fn goal_profile(&self) -> Option<AcpGoalProfile> {
        self.shared_goal.profile()
    }

    fn current_goal(&self) -> Option<protocol::AgentGoalStatus> {
        self.shared_goal.current_goal()
    }

    fn active_goal_command(&self) -> Option<GoalCommand> {
        self.shared_goal.active_goal_command()
    }

    fn goal_input_for(
        &self,
        command: &GoalCommand,
        profile: AcpGoalProfile,
        current_goal: Option<&protocol::AgentGoalStatus>,
    ) -> String {
        acp_goal_input_with_hook(self.goal_turn_input, command, profile, current_goal)
    }

    fn record_steered_goal(
        &self,
        command: GoalCommand,
        optimistic: Option<protocol::AgentGoalStatus>,
    ) {
        self.shared_goal.push_steered_update(command, optimistic);
    }

    async fn steer_with_fallback(
        &self,
        content_blocks: Vec<Value>,
        fallback_event: Option<agent_instance_connection::AgentInstanceConnectionEvent>,
        joined_source_message_id: Option<String>,
        rollback_goal: Option<Option<protocol::AgentGoalStatus>>,
    ) -> error::Result<bool> {
        let mut params = serde_json::json!({
            "sessionId": self.session_id,
            "prompt": content_blocks,
        });
        let method = match self.steering {
            AcpSteering::Disabled => return Ok(false),
            AcpSteering::Extension => {
                params["_meta"] =
                    serde_json::json!({"steering": {"idleBehavior": "promptRequired"}});
                "_session/steering"
            }
            AcpSteering::QueuedPrompt | AcpSteering::InjectedPrompt => "session/prompt",
        };
        let id = format!("xmatrix-steer-{}", uuid::Uuid::new_v4());
        if !self.steered_prompts.open(AcpSteeredPromptEntry {
            id: id.clone(),
            fallback_event,
            joined_source_message_id,
            rollback_goal,
        }) {
            return Ok(false);
        }
        let request = jsonrpc_request(id.clone(), method, Some(params));
        if let Err(err) = write_acp_message(&self.write, &request).await {
            self.steered_prompts.close(Some(&Value::String(id)));
            return Err(err);
        }
        Ok(true)
    }

    async fn steer_goal_command(
        &self,
        event: &agent_instance_connection::AgentInstanceConnectionEvent,
        previous_goal: Option<protocol::AgentGoalStatus>,
        content_blocks: Vec<Value>,
    ) -> error::Result<bool> {
        self.steer_with_fallback(
            content_blocks,
            Some(event.clone()),
            None,
            Some(previous_goal),
        )
        .await
    }

    /// Join `text` to the running turn via the negotiated method. False once
    /// this ACP session has rejected a mid-turn prompt.
    #[cfg(test)]
    pub(crate) async fn steer_active_turn(&self, text: &str) -> error::Result<bool> {
        self.steer_active_turn_blocks(vec![acp_text_block(text)])
            .await
    }
}

impl ActiveTurnInterrupter for AcpInterrupter {
    fn can_steer(&self) -> bool {
        self.steering != AcpSteering::Disabled && self.steered_prompts.can_steer()
    }

    fn has_parked_questions(&self) -> bool {
        self.questions.any()
    }

    fn supports_live_sync_nudge(&self) -> bool {
        self.can_steer()
            && (self.grok_post_tool_nudge
                || matches!(
                    self.steering,
                    AcpSteering::Extension | AcpSteering::InjectedPrompt
                ))
    }

    fn queues_edit_steer_until_turn_end(&self) -> bool {
        self.steering == AcpSteering::QueuedPrompt
    }

    async fn steer_live_sync_nudge(&self, text: &str) -> error::Result<bool> {
        if self.grok_post_tool_nudge
            && !matches!(
                self.steering,
                AcpSteering::Extension | AcpSteering::InjectedPrompt
            )
        {
            return Ok(crate::runtime_first_doc_gate::queue_post_tool_nudge(text));
        }
        self.steer_with_fallback(vec![acp_text_block(text)], None, None, None)
            .await
    }

    /// Answer the elicitation `reply` is for. False when none is parked (the
    /// card outlived its turn): the reply is then an ordinary message.
    async fn answer_question(
        &self,
        reply: &crate::runtime_harness_questions::QuestionnaireReply,
    ) -> bool {
        let Some((id, params)) = self.questions.take(&reply.request_key) else {
            return false;
        };
        let result =
            crate::runtime_harness_questions::acp_permission_outcome(&params, Some(&reply.answers))
                .unwrap_or_else(|| {
                    crate::runtime_harness_questions::acp_answer_content(&params, &reply.answers)
                });
        write_acp_message(&self.write, &acp_result(id, result))
            .await
            .is_ok()
    }

    /// Cancel every parked elicitation: the person typed a message or interrupted.
    async fn cancel_questions_with_reason(&self, reason: Option<&str>) {
        for (id, params) in self.questions.drain_with_reason(reason) {
            let cancelled = crate::runtime_harness_questions::acp_permission_outcome(&params, None)
                .unwrap_or_else(|| serde_json::json!({ "action": "cancel" }));
            let _ = write_acp_message(&self.write, &acp_result(id, cancelled)).await;
        }
    }

    async fn interrupt_active_turn(&self) -> error::Result<()> {
        let was_interrupted = self.steered_prompts.begin_interrupt();
        if let Err(err) =
            write_acp_message(&self.write, &acp_cancel_notification(&self.session_id)).await
        {
            self.steered_prompts.restore_interrupt(was_interrupted);
            return Err(err);
        }
        Ok(())
    }

    /// Join structured ACP `session/prompt` content blocks to the running turn.
    async fn steer_active_turn_blocks(&self, content_blocks: Vec<Value>) -> error::Result<bool> {
        self.steer_with_fallback(content_blocks, None, None, None)
            .await
    }

    async fn steer_active_turn_event(
        &self,
        event: &agent_instance_connection::AgentInstanceConnectionEvent,
        source_message_id: Option<&str>,
        content_blocks: Vec<Value>,
    ) -> error::Result<bool> {
        self.steer_with_fallback(
            content_blocks,
            Some(event.clone()),
            source_message_id.map(str::to_string),
            None,
        )
        .await
    }
}

fn acp_result(id: Value, result: Value) -> Value {
    serde_json::json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

fn acp_cancel_notification(session_id: &str) -> Value {
    jsonrpc_notification(
        "session/cancel",
        Some(serde_json::json!({ "sessionId": session_id })),
    )
}

async fn write_acp_message(write: &AppServerWrite, value: &Value) -> error::Result<()> {
    write
        .send(value, "ACP agent stdio", "ACP agent WebSocket")
        .await
}

/// Quota hook: `force` bypasses the reader cache; the model is the session's
/// current `provider/model` id when known, so a multi-provider harness reads
/// the account that model actually draws on.
/// Race an active turn against an in-flight startup or post-turn quota read
/// so quota lands in live presence as soon as the probe finishes, without
/// delaying turn completion or losing an unfinished read when the turn ends
/// first.
async fn await_turn_folding_seed_usage<F, T>(
    turn_fut: F,
    seed_usage: &mut Option<tokio::task::JoinHandle<Option<protocol::LlmUsage>>>,
    mut on_seed: impl FnMut(protocol::LlmUsage),
) -> T
where
    F: std::future::Future<Output = T>,
{
    tokio::pin!(turn_fut);
    loop {
        tokio::select! {
            biased;
            result = &mut turn_fut => return result,
            usage = landed_quota_usage(seed_usage), if seed_usage.is_some() => {
                if let Some(usage) = usage {
                    on_seed(usage);
                }
            }
        }
    }
}

/// Wait for the startup quota read in `slot` and clear it; pending forever
/// when there is none. Cancellation safe: the read stays in `slot` until it
/// has landed.
async fn landed_quota_usage(
    slot: &mut Option<tokio::task::JoinHandle<Option<protocol::LlmUsage>>>,
) -> Option<protocol::LlmUsage> {
    let Some(seed) = slot.as_mut() else {
        return std::future::pending().await;
    };
    let usage = seed.await.ok().flatten();
    *slot = None;
    usage
}

type BoxedQuotaFuture =
    std::pin::Pin<Box<dyn std::future::Future<Output = Option<protocol::LlmUsage>> + Send>>;
type AcpQuotaHook = fn(bool, Option<String>) -> BoxedQuotaFuture;
type AcpSlashOverlayHook = fn() -> Vec<String>;
type AcpGoalTurnInputHook = fn(&GoalCommand, Option<&protocol::AgentGoalStatus>) -> String;
type AcpGoalStatusFromUpdateHook = fn(&Value) -> Option<protocol::AgentGoalStatus>;
type AcpGoalStatusFromTextHook =
    fn(&str, Option<&GoalCommand>) -> Option<protocol::AgentGoalStatus>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum AcpVendorFlavor {
    /// Grok Build: `grok agent ... stdio` argv and every
    /// vendor hook (billing quota, goal grammar, skill overlay, `_meta.rules`).
    Grok,
    /// Vendor-neutral ACP over stdio (e.g. Kimi Code via `kimi acp`): no
    /// hooks, so goal/quota handling degrades to passthrough.
    Generic,
}

/// Vendor-specific knobs for the generic ACP (Agent Client Protocol) backend.
/// The Grok adapter keeps every historical hook; new ACP agents should only
/// need an `agent-presets.json` entry with `backend: "acp"` and `acpArgs`.
#[derive(Clone)]
struct AcpVendorConfig {
    flavor: AcpVendorFlavor,
    /// Capitalized vendor name for log lines ("Grok", "Kimi").
    display_name: String,
    /// llm_trace `source` label and runtime-state tracker source.
    trace_source: String,
    /// authenticate params sent after initialize; None skips authenticate
    /// unless a request fails with authRequired (-32000), in which case the
    /// generic `{methodId: "login"}` flow is attempted once.
    authenticate: Option<Value>,
    /// The vendor's system channel for trusted rules on session/new. Without
    /// one, trusted Agent instructions refuse the launch and the bootstrap is
    /// a prefix on the first user prompt.
    trusted_rules: Option<AcpTrustedRules>,
    /// optionId used when a permission request carries no selectable options;
    /// None answers such requests with -32601.
    permission_fallback_option_id: Option<&'static str>,
    /// Env var holding a preferred model id selected after initialize.
    preferred_model_env: Option<&'static str>,
    /// Env var overriding the turn timeout in seconds.
    turn_timeout_env: &'static str,
    /// Extra slash-command tokens scanned from vendor skill directories.
    slash_overlay: Option<AcpSlashOverlayHook>,
    /// Rewrites a parsed /goal command onto the vendor's native grammar.
    goal_turn_input: Option<AcpGoalTurnInputHook>,
    /// Structured goal status extracted from tool_call session updates.
    goal_status_from_update: Option<AcpGoalStatusFromUpdateHook>,
    /// Goal status inferred from assistant text.
    goal_status_from_text: Option<AcpGoalStatusFromTextHook>,
    /// Subscription/quota seed (force=false) and refresh (force=true) hook.
    quota_usage: Option<AcpQuotaHook>,
    /// Resume-session cache namespace; isolates session ids per vendor.
    resume_namespace: String,
    /// Normalizes this vendor's native events into the shared presentation.
    presentation_adapter: BuiltinAgentPresentationAdapter,
    /// The preset's `acpArgs` for a generic launcher. `Some(vec![])` means the
    /// launcher already speaks ACP with no subcommand (`pi-acp`); None falls
    /// back to the `acp` subcommand convention.
    preset_acp_args: Option<Vec<String>>,
    /// Whether this ACP harness keeps background tool calls (such as async
    /// `run_command` or `schedule`) open across `end_turn` and emits their
    /// completion plus reactive wakeup updates between turns.
    supports_background_tasks: bool,
    /// Whether this ACP harness writes Antigravity's local `transcript.jsonl`
    /// under `~/.gemini/antigravity-cli/brain/<session_id>`.
    uses_antigravity_transcript: bool,
    /// Whether inbound image attachments are base64-inlined into ACP
    /// `session/prompt` blocks. Antigravity reads materialized local files on
    /// demand via `read_file`, so skipping eager inlining avoids media bloat
    /// across long resumed sessions and duplicate image ingestion.
    pub(crate) inline_prompt_images: bool,
    /// Whether this ACP vendor supports mid-turn concurrent `session/prompt`
    /// steering (either by injecting, queueing behind the active prompt, or
    /// cleanly rejecting with a JSON-RPC error). Disabled for Cursor CLI, which
    /// immediately cancels the running prompt and executes the concurrent prompt.
    pub(crate) supports_mid_turn_steer: bool,
    /// Whether this ACP vendor genuinely injects concurrent `session/prompt`
    /// into an active turn (Antigravity), rather than queuing it behind turn
    /// completion (Grok). Only true-injection vendors receive automatic
    /// mid-turn live-sync nudges.
    pub(crate) injects_mid_turn_steer: bool,
    /// Whether this ACP vendor needs child-process liveness tracking for
    /// background shells that report `completed` immediately and then wait
    /// silently without ACP events (Cursor CLI `Shell` + `AwaitShell`).
    pub(crate) tracks_child_process_waits: bool,
    /// Whether a generic vendor without an upfront `authenticate` payload should
    /// retry once via ACP `authenticate` after `-32000` (`authRequired`).
    /// Per ACP, `authenticate` may launch an interactive browser OAuth flow, so
    /// this defaults to `false` and is allowlisted only for vendors that require
    /// `authenticate` to activate already-cached credentials and honor
    /// `NO_OPEN_BROWSER=1` when signed out (Cursor's `cursor_login`).
    pub(crate) retries_auth_on_required: bool,
    /// OpenCode can block session/new when Linux has no inotify instances left.
    #[cfg(target_os = "linux")]
    uses_opencode_watcher: bool,
    /// A URL of the vendor's sign-in service. When a credential retry hangs,
    /// a machine that cannot reach it is offline, not waiting for a sign-in.
    service_probe_url: Option<&'static str>,
}

impl AcpVendorConfig {
    /// Start the unforced quota read a Run begins with, then the account
    /// `model` draws on (a cache hit for single-account vendors), off the
    /// startup path. None when the vendor has no quota hook.
    fn spawn_quota_usage(
        &self,
        model: Option<String>,
    ) -> Option<tokio::task::JoinHandle<Option<protocol::LlmUsage>>> {
        let hook = self.quota_usage?;
        Some(tokio::spawn(async move {
            let seed = hook(false, None).await;
            match model {
                Some(model) => merge_llm_usage(seed, hook(false, Some(model)).await),
                None => seed,
            }
        }))
    }

    /// Start the forced quota read that follows a turn, off the turn's path.
    fn spawn_turn_quota_usage(
        &self,
        model: Option<String>,
    ) -> Option<tokio::task::JoinHandle<Option<protocol::LlmUsage>>> {
        let hook = self.quota_usage?;
        Some(tokio::spawn(hook(true, model)))
    }

    fn base(
        flavor: AcpVendorFlavor,
        display_name: String,
        trace_source: String,
        resume_namespace: String,
        presentation_adapter: BuiltinAgentPresentationAdapter,
    ) -> Self {
        Self {
            flavor,
            display_name,
            trace_source,
            authenticate: None,
            trusted_rules: None,
            permission_fallback_option_id: None,
            preferred_model_env: None,
            turn_timeout_env: "XMATRIX_ACP_TURN_TIMEOUT_SECS",
            slash_overlay: None,
            goal_turn_input: None,
            goal_status_from_update: None,
            goal_status_from_text: None,
            quota_usage: None,
            resume_namespace,
            presentation_adapter,
            preset_acp_args: None,
            supports_background_tasks: false,
            uses_antigravity_transcript: false,
            inline_prompt_images: true,
            supports_mid_turn_steer: true,
            injects_mid_turn_steer: false,
            tracks_child_process_waits: false,
            retries_auth_on_required: false,
            #[cfg(target_os = "linux")]
            uses_opencode_watcher: false,
            service_probe_url: None,
        }
    }

    fn grok() -> Self {
        Self {
            authenticate: Some(serde_json::json!({ "methodId": "cached_token" })),
            trusted_rules: Some(AcpTrustedRules::MetaRules),
            permission_fallback_option_id: Some("allow-always"),
            preferred_model_env: Some("XMATRIX_GROK_MODEL"),
            turn_timeout_env: "XMATRIX_GROK_APP_TURN_TIMEOUT_SECS",
            slash_overlay: Some(scan_grok_skill_command_tokens),
            goal_turn_input: Some(grok_goal_turn_input),
            goal_status_from_update: Some(grok_goal_status_from_session_update),
            goal_status_from_text: Some(grok_goal_status_from_assistant_text),
            quota_usage: Some(grok_billing_quota_hook),
            ..Self::base(
                AcpVendorFlavor::Grok,
                "Grok".to_string(),
                "grok_acp".to_string(),
                "grok-resume".to_string(),
                agent_presentation_adapter_for_runtime("grok"),
            )
        }
    }

    fn generic(tool: &str) -> Self {
        let preset = agent_preset_for_launcher(tool);
        let stem = acp_tool_stem(tool);
        let display_name = match preset {
            Some(preset) => preset.display_name.clone(),
            None => {
                let mut chars = stem.chars();
                match chars.next() {
                    Some(first) => format!("{}{}", first.to_ascii_uppercase(), chars.as_str()),
                    None => "ACP".to_string(),
                }
            }
        };
        let is_antigravity = stem == "antigravity";
        let is_cursor = stem == "cursor";
        Self {
            trusted_rules: is_antigravity.then_some(AcpTrustedRules::AntigravitySystemPrompt),
            quota_usage: match stem.as_str() {
                "antigravity" => Some(antigravity_quota_hook),
                "opencode" => Some(opencode_quota_hook),
                "cursor" => Some(cursor_quota_hook),
                "deepseek" => Some(deepseek_quota_hook),
                _ => None,
            },
            preset_acp_args: preset.and_then(|preset| preset.acp_args.clone()),
            supports_background_tasks: is_antigravity,
            uses_antigravity_transcript: is_antigravity,
            inline_prompt_images: !is_antigravity,
            supports_mid_turn_steer: !is_cursor,
            injects_mid_turn_steer: is_antigravity,
            tracks_child_process_waits: is_cursor,
            retries_auth_on_required: is_cursor,
            #[cfg(target_os = "linux")]
            uses_opencode_watcher: stem == "opencode",
            service_probe_url: matches!(stem.as_str(), "antigravity" | "gemini")
                .then_some("https://oauth2.googleapis.com/"),
            ..Self::base(
                AcpVendorFlavor::Generic,
                display_name,
                format!("{stem}_acp"),
                format!("acp-resume-{stem}"),
                agent_presentation_adapter_for_acp_runtime(&stem),
            )
        }
    }

    /// Lowercase vendor name for mid-sentence error strings ("grok agent ...").
    fn log_name(&self) -> String {
        self.display_name.to_ascii_lowercase()
    }

    fn acp_spawn_args(&self, cmd_args: &[String]) -> Vec<String> {
        match self.flavor {
            AcpVendorFlavor::Grok => grok_acp_spawn_args(cmd_args, &launch_access()),
            AcpVendorFlavor::Generic => {
                generic_acp_spawn_args(cmd_args, self.preset_acp_args.as_deref(), &launch_access())
            }
        }
    }
}

fn gated_quota_future<Fut>(read: Fut) -> BoxedQuotaFuture
where
    Fut: std::future::Future<Output = Option<protocol::LlmUsage>> + Send + 'static,
{
    Box::pin(async move {
        if xmatrix_cli_core::config::quota_probes_disabled() {
            return None;
        }
        read.await
    })
}

fn granted_quota_hook(
    provider: &'static str,
    force: bool,
    model: Option<String>,
) -> BoxedQuotaFuture {
    Box::pin(async move {
        xmatrix_cli_core::quota_access::read_granted_quota(provider, force, model.as_deref())
            .await
            .usage()
    })
}

fn grok_billing_quota_hook(force: bool, _model: Option<String>) -> BoxedQuotaFuture {
    gated_quota_future(read_grok_build_billing_usage(force))
}

fn opencode_quota_hook(force: bool, model: Option<String>) -> BoxedQuotaFuture {
    granted_quota_hook("opencode", force, model)
}

fn deepseek_quota_hook(force: bool, model: Option<String>) -> BoxedQuotaFuture {
    gated_quota_future(
        async move { read_deepseek_balance_for_model(force, model.as_deref()).await },
    )
}

fn cursor_quota_hook(force: bool, _model: Option<String>) -> BoxedQuotaFuture {
    granted_quota_hook("cursor", force, None)
}

fn antigravity_quota_hook(force: bool, _model: Option<String>) -> BoxedQuotaFuture {
    gated_quota_future(read_antigravity_quota_usage(force))
}

/// Normalizes a runtime command to a lowercase vendor stem ("kimi", "grok").
/// A registered launcher reports its preset id, so labels say "cursor" and
/// "pi" while the binaries are cursor-agent and pi-acp.
fn acp_tool_stem(tool: &str) -> String {
    if let Some(preset) = agent_preset_for_launcher(tool) {
        return preset.id.clone();
    }
    let stem = xmatrix_cli_agent::launcher_stem(tool);
    if stem.is_empty() {
        "acp".to_string()
    } else {
        stem
    }
}

/// Generic ACP argv: explicit CLI args win, then the daemon-provided
/// XMATRIX_ACP_ARGS JSON array, then the preset's own `acpArgs` (an explicit
/// `[]` for a launcher that already speaks ACP), finally the ACP community
/// convention of an `acp` subcommand (e.g. `kimi acp`).
fn generic_acp_spawn_args(
    cmd_args: &[String],
    preset_acp_args: Option<&[String]>,
    access: &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant,
) -> Vec<String> {
    if !cmd_args.is_empty() {
        return cmd_args.to_vec();
    }
    if let Ok(raw) = xmatrix_cli_core::run_env::var("XMATRIX_ACP_ARGS")
        && let Some(args) = acp_args_from_json(&raw)
    {
        return args;
    }
    // No daemon passed an argv, so the launch's access args are not in one yet.
    let args = preset_acp_args.map_or_else(|| vec!["acp".to_string()], <[String]>::to_vec);
    access.with_args(&args)
}

fn acp_args_from_json(raw: &str) -> Option<Vec<String>> {
    let value: Value = serde_json::from_str(raw.trim()).ok()?;
    let args: Vec<String> = value
        .as_array()?
        .iter()
        .filter_map(|item| item.as_str().map(str::to_string))
        .collect();
    (!args.is_empty()).then_some(args)
}

struct AcpSession {
    write: AppServerWrite,
    inbox: ProviderInbox,
    process_tree: process_tree::ProcessTreeGuard,
    child: Child,
    /// The agent's last stderr lines, still echoed to the Run's own stderr.
    stderr_tail: StderrTail,
    next_id: u64,
    session_id: Option<String>,
    /// Exact session/new params and id of an untouched, unbound standby session.
    standby_session: Option<(Value, String)>,
    /// Latest structured goal from a successful session/load history replay.
    loaded_goal: Option<protocol::AgentGoalStatus>,
    /// Live goal currently tracked on this session (kept in sync with `AcpRun`).
    current_goal: Option<protocol::AgentGoalStatus>,
    /// Incremental reader for Antigravity's local `transcript.jsonl` goal records.
    goal_transcript: Option<AntigravityTranscriptGoalWatcher>,
    /// `authMethods` ids the agent advertised in its initialize result.
    auth_method_ids: Vec<String>,
    /// `promptCapabilities.image` from the initialize result. An agent that
    /// did not advertise it rejects image blocks with -32602.
    prompt_images: bool,
    steering: AcpSteering,
    grok_post_tool_nudge: bool,
    presentation: AgentPresentationFacts,
    config: AcpVendorConfig,
    /// elicitation/create requests parked until their card is answered: the
    /// JSON-RPC id and params, by request key.
    questions: crate::runtime_harness_questions::PendingQuestions<(Value, Value)>,
    /// Non-daemon tool calls still running after their turn ended (Antigravity).
    background_tasks: crate::runtime_waiting::AcpBackgroundTasks,
    /// Live background shell processes that outlived a completed execute tool
    /// call while Cursor waits silently in `AwaitShell`.
    cursor_bg_commands: crate::runtime_waiting::CursorBackgroundCommands,
    /// Pull request creation activity observed from ACP shell tool calls.
    activity: crate::runtime_channel_activity::AcpActivityObserver,
    /// Active Antigravity subagents detected from local session files.
    active_subagents: u32,
    /// Number of subagent report messages already marked read for this session.
    subagent_read_reports: usize,
    /// Antigravity background commands still running, from local session files.
    running_background_commands: u32,
    /// How long an in-turn tool call must stay open before reading as a wait.
    tool_wait_threshold: Duration,
    /// Quiet window after a reactive wakeup's `usage_update` before settling.
    reactive_wakeup_settle: Duration,
    /// Poll interval for re-checking active Antigravity subagents between turns.
    subagent_poll_interval: Duration,
    /// Grace window after a subagent's report is read before settling if no
    /// reactive wakeup arrives.
    subagent_wakeup_grace: Duration,
    /// Grace window after `session/cancel` on a turn timeout to allow clean
    /// unwinding without SIGKILLing the ACP process tree.
    timeout_cancel_grace: Duration,
    /// Optional per-instance override for control-plane RPC timeouts (tests).
    control_request_timeout: Option<Duration>,
    /// True once the child's stdout stream returned EOF.
    inbox_closed: bool,
    /// Prompts joined to the running turn whose `session/prompt` has not
    /// answered yet; the turn ends only once every one of them has.
    steered_prompts: AcpSteeredPrompts,
    /// Shared goal profile, current goal, and mid-turn steered goal updates so
    /// `AcpInterrupter` can steer `LocalCommand` goals into a running turn and
    /// `submit_turn` folds them into its turn result.
    shared_goal: AcpSharedGoalState,
}

fn acp_goal_input_with_hook(
    hook: Option<AcpGoalTurnInputHook>,
    command: &GoalCommand,
    profile: AcpGoalProfile,
    current_goal: Option<&protocol::AgentGoalStatus>,
) -> String {
    match hook {
        Some(rewrite) => rewrite(command, current_goal),
        None => acp_goal_turn_input(command, profile, current_goal),
    }
}

fn acp_optimistic_goal_start(
    command: &GoalCommand,
    current_goal: Option<&protocol::AgentGoalStatus>,
) -> Option<protocol::AgentGoalStatus> {
    match command {
        GoalCommand::Set { objective } | GoalCommand::Replace { objective } => Some(
            acp_goal_status_record(true, Some(objective.clone()), "active"),
        ),
        GoalCommand::Resume => {
            current_goal.map(|goal| acp_goal_status_record(true, goal.objective.clone(), "active"))
        }
        GoalCommand::Clear | GoalCommand::Get | GoalCommand::Pause => None,
    }
}

fn log_acp_goal_command(display_name: &str, command: &GoalCommand) {
    eprintln!(
        "{} {display_name} {}",
        "○".cyan().bold(),
        match command {
            GoalCommand::Set { objective } => format!("set goal: {objective}"),
            GoalCommand::Replace { objective } => format!("replace goal: {objective}"),
            GoalCommand::Clear => "clear goal".to_string(),
            GoalCommand::Get => "get goal status".to_string(),
            GoalCommand::Resume => "resume goal".to_string(),
            GoalCommand::Pause => "pause goal".to_string(),
        }
    );
}

#[derive(Default)]
struct AcpSharedGoalInner {
    profile: Option<AcpGoalProfile>,
    current_goal: Option<protocol::AgentGoalStatus>,
    active_goal_command: Option<GoalCommand>,
    last_turn_goal_command: Option<GoalCommand>,
    steered_updates: Vec<(GoalCommand, Option<protocol::AgentGoalStatus>)>,
}

struct AcpActiveGoalTurnGuard(AcpSharedGoalState);

impl Drop for AcpActiveGoalTurnGuard {
    fn drop(&mut self) {
        self.0.finish_turn_goal_command();
    }
}

/// Goal metadata shared between an `AcpSession` turn loop and its
/// `AcpInterrupter` so mid-turn `LocalCommand` goal steers see the live
/// `AcpGoalProfile` and propagate their updates back into `submit_turn`.
#[derive(Clone, Default)]
pub(crate) struct AcpSharedGoalState(Arc<std::sync::Mutex<AcpSharedGoalInner>>);

impl AcpSharedGoalState {
    fn set_profile(&self, profile: Option<AcpGoalProfile>) {
        self.0.lock_unpoisoned().profile = profile;
    }

    fn profile(&self) -> Option<AcpGoalProfile> {
        self.0.lock_unpoisoned().profile
    }

    fn set_current_goal(&self, goal: Option<protocol::AgentGoalStatus>) {
        self.0.lock_unpoisoned().current_goal = goal;
    }

    fn current_goal(&self) -> Option<protocol::AgentGoalStatus> {
        self.0.lock_unpoisoned().current_goal.clone()
    }

    fn begin_turn_goal_command(&self, command: Option<GoalCommand>) -> AcpActiveGoalTurnGuard {
        self.0.lock_unpoisoned().active_goal_command = command;
        AcpActiveGoalTurnGuard(self.clone())
    }

    fn set_active_goal_command(&self, command: Option<GoalCommand>) {
        self.0.lock_unpoisoned().active_goal_command = command;
    }

    fn active_goal_command(&self) -> Option<GoalCommand> {
        self.0.lock_unpoisoned().active_goal_command.clone()
    }

    fn finish_turn_goal_command(&self) {
        let mut inner = self.0.lock_unpoisoned();
        inner.last_turn_goal_command = inner.active_goal_command.take();
    }

    fn last_turn_goal_command(&self) -> Option<GoalCommand> {
        self.0.lock_unpoisoned().last_turn_goal_command.clone()
    }

    fn push_steered_update(
        &self,
        command: GoalCommand,
        optimistic: Option<protocol::AgentGoalStatus>,
    ) {
        let mut inner = self.0.lock_unpoisoned();
        if let Some(goal) = optimistic.as_ref() {
            inner.current_goal = (!goal_status_represents_absence(goal)).then(|| goal.clone());
        }
        inner.active_goal_command = Some(command.clone());
        inner.steered_updates.push((command, optimistic));
    }

    fn drain_steered_updates(&self) -> Vec<(GoalCommand, Option<protocol::AgentGoalStatus>)> {
        std::mem::take(&mut self.0.lock_unpoisoned().steered_updates)
    }

    fn clear_pending_steered(&self) {
        self.0.lock_unpoisoned().steered_updates.clear();
    }
}

struct AcpSteeredPromptEntry {
    id: String,
    fallback_event: Option<agent_instance_connection::AgentInstanceConnectionEvent>,
    joined_source_message_id: Option<String>,
    rollback_goal: Option<Option<protocol::AgentGoalStatus>>,
}

struct AcpSteerRollback {
    joined_source_message_id: Option<String>,
    rollback_goal: Option<Option<protocol::AgentGoalStatus>>,
}

impl AcpSteeredPromptEntry {
    fn rollback(&self) -> AcpSteerRollback {
        AcpSteerRollback {
            joined_source_message_id: self.joined_source_message_id.clone(),
            rollback_goal: self.rollback_goal.clone(),
        }
    }
}

#[derive(Default)]
struct AcpSteeredPromptsInner {
    open: Vec<AcpSteeredPromptEntry>,
    /// Set once this ACP session rejects a mid-turn `session/prompt` with a
    /// non-transient JSON-RPC error while another prompt is still running.
    disabled: bool,
    /// Set for the active turn once `session/cancel` is issued so subsequent
    /// mid-turn steers (including live-sync nudges) do not race cancellation.
    interrupt_requested: bool,
    /// Set while the ACP session reports its running prompt is being cancelled
    /// so steers back off without permanently disabling session steering.
    cancelling_busy: bool,
    /// Original events whose mid-turn `session/prompt` was rejected (or left
    /// open when the main turn cancelled), replayed on the next turn.
    deferred: Vec<agent_instance_connection::AgentInstanceConnectionEvent>,
}

/// JSON-RPC ids and fallback state of the steering requests a running
/// ACP turn was steered with, shared by the turn loop and its interrupter.
#[derive(Clone, Default)]
pub(crate) struct AcpSteeredPrompts(Arc<std::sync::Mutex<AcpSteeredPromptsInner>>);

/// Clears per-turn cancellation guards when an ACP turn exits (normally, via
/// error, or when dropped), leaving session-wide `disabled` and `deferred`
/// intact.
struct AcpTurnSteerGuard(AcpSteeredPrompts);

impl Drop for AcpTurnSteerGuard {
    fn drop(&mut self) {
        self.0.reset_turn_cancellation();
    }
}

impl AcpSteeredPrompts {
    fn can_steer(&self) -> bool {
        let inner = self.0.lock_unpoisoned();
        !inner.disabled && !inner.interrupt_requested && !inner.cancelling_busy
    }

    fn begin_interrupt(&self) -> bool {
        let mut inner = self.0.lock_unpoisoned();
        let was = inner.interrupt_requested;
        inner.interrupt_requested = true;
        was
    }

    fn restore_interrupt(&self, was: bool) {
        self.0.lock_unpoisoned().interrupt_requested = was;
    }

    fn is_interrupt_requested(&self) -> bool {
        self.0.lock_unpoisoned().interrupt_requested
    }

    fn set_cancelling_busy(&self, busy: bool) {
        self.0.lock_unpoisoned().cancelling_busy = busy;
    }

    fn reset_turn_cancellation(&self) {
        let mut inner = self.0.lock_unpoisoned();
        inner.interrupt_requested = false;
        inner.cancelling_busy = false;
    }

    fn turn_guard(&self) -> AcpTurnSteerGuard {
        AcpTurnSteerGuard(self.clone())
    }

    fn open(&self, entry: AcpSteeredPromptEntry) -> bool {
        let mut inner = self.0.lock_unpoisoned();
        if inner.disabled || inner.interrupt_requested || inner.cancelling_busy {
            return false;
        }
        inner.open.push(entry);
        true
    }

    /// Close the steer `id` answers; `None` when it is not one of them.
    fn close(&self, id: Option<&Value>) -> Option<AcpSteeredPromptEntry> {
        let id = id.and_then(Value::as_str)?;
        let mut inner = self.0.lock_unpoisoned();
        let pos = inner.open.iter().position(|steer| steer.id == id)?;
        Some(inner.open.remove(pos))
    }

    fn defer_entry(&self, entry: AcpSteeredPromptEntry, disable_session: bool) {
        let mut inner = self.0.lock_unpoisoned();
        if disable_session {
            inner.disabled = true;
        } else {
            inner.cancelling_busy = true;
        }
        if let Some(event) = entry.fallback_event {
            inner.deferred.push(event);
        }
    }

    /// Mark mid-turn steering unsupported for this session and retain the
    /// rejected event so it runs as the next turn once the active turn finishes.
    fn reject_mid_turn(&self, entry: AcpSteeredPromptEntry) {
        self.defer_entry(entry, true);
    }

    /// Pause mid-turn steering for the rest of this turn and retain
    /// the rejected event for the next turn without permanently disabling
    /// mid-turn steering for the session.
    fn defer_for_turn(&self, entry: AcpSteeredPromptEntry) {
        self.defer_entry(entry, false);
    }

    /// Preserve any still-open steered events if the active prompt ended with
    /// a cancellation so they are neither leaked nor lost.
    fn defer_open_on_cancel(&self) -> Vec<AcpSteerRollback> {
        let mut inner = self.0.lock_unpoisoned();
        let mut rollbacks = Vec::new();
        let open = std::mem::take(&mut inner.open);
        for entry in open {
            rollbacks.push(entry.rollback());
            if let Some(event) = entry.fallback_event {
                inner.deferred.push(event);
            }
        }
        rollbacks
    }

    /// Unconfirmed delivery is not proof of rejection. Downgrade this session
    /// without automatically replaying a possibly accepted user action.
    fn disable_unconfirmed_steering(&self) {
        let mut inner = self.0.lock_unpoisoned();
        inner.disabled = true;
        inner.open.clear();
    }

    fn take_deferred(&self) -> Vec<agent_instance_connection::AgentInstanceConnectionEvent> {
        std::mem::take(&mut self.0.lock_unpoisoned().deferred)
    }

    fn any_open(&self) -> bool {
        !self.0.lock_unpoisoned().open.is_empty()
    }

    /// Reset per-turn open/cancellation/deferred tracking while keeping any
    /// learned `disabled` verdict for the lifetime of this ACP session.
    fn clear_open(&self) {
        let mut inner = self.0.lock_unpoisoned();
        inner.open.clear();
        inner.interrupt_requested = false;
        inner.cancelling_busy = false;
        inner.deferred.clear();
    }
}

/// Where a vendor takes a session's trusted rules (the registration's
/// instructions and the Channel contract) as system text when it opens or
/// loads a session.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum AcpTrustedRules {
    /// Grok: `_meta.rules`.
    MetaRules,
    /// Antigravity CLI: `_meta.antigravity.systemPrompt.append`, which it
    /// appends to its own system prompt (`agy acp`'s NewSessionParams /
    /// LoadSessionParams).
    AntigravitySystemPrompt,
}

impl AcpTrustedRules {
    fn meta(self, rules: &str) -> Value {
        match self {
            Self::MetaRules => serde_json::json!({ "rules": rules }),
            Self::AntigravitySystemPrompt => {
                serde_json::json!({ "antigravity": { "systemPrompt": { "append": rules } } })
            }
        }
    }

    /// Neither Grok nor Antigravity should re-send `_meta` on `session/load`:
    /// `agy acp` persists `_meta.antigravity.systemPrompt.append` from
    /// `session/new` and stacks a duplicate copy if `session/load` sends it
    /// again. Fallback `session/new` after a failed `session/load` still
    /// attaches `_meta` via `acp_session_new_params`.
    fn supports_session_load_meta(self) -> bool {
        match self {
            Self::MetaRules | Self::AntigravitySystemPrompt => false,
        }
    }
}

fn acp_attach_trusted_rules(
    params: &mut Value,
    trusted_rules: Option<&str>,
    channel: Option<AcpTrustedRules>,
) {
    if let (Some(rules), Some(channel)) = (
        trusted_rules
            .map(str::trim)
            .filter(|value| !value.is_empty()),
        channel,
    ) {
        params["_meta"] = channel.meta(rules);
    }
}

fn acp_session_new_params(
    workspace_path: &str,
    trusted_rules: Option<&str>,
    channel: Option<AcpTrustedRules>,
) -> Value {
    let mut params = serde_json::json!({
        "cwd": workspace_path,
        "mcpServers": [],
    });
    acp_attach_trusted_rules(&mut params, trusted_rules, channel);
    params
}

fn acp_session_load_params(
    session_id: &str,
    workspace_path: &str,
    trusted_rules: Option<&str>,
    channel: Option<AcpTrustedRules>,
) -> Value {
    let mut params = serde_json::json!({
        "sessionId": session_id,
        "cwd": workspace_path,
        "mcpServers": [],
    });
    let load_channel = channel.filter(|rules_channel| rules_channel.supports_session_load_meta());
    acp_attach_trusted_rules(&mut params, trusted_rules, load_channel);
    params
}

/// Cursor (and compatible ACP servers) only expose separate model parameters
/// when the client advertises this capability. Without it, Cursor falls back to
/// a broken variants-mode picker that surfaces placeholder ids such as
/// `default[]` on the model status chip.
fn acp_initialize_params() -> Value {
    serde_json::json!({
        "protocolVersion": 1,
        "clientCapabilities": {
            "session": { "configOptions": { "boolean": {} }, "notices": {} },
            // Form elicitations are the agent's own questions: shown as cards.
            "elicitation": { "form": {} },
            "_meta": {
                "parameterizedModelPicker": true
            }
        },
        "clientInfo": {
            "name": "xmatrix",
            "version": xmatrix_cli_core::version::current(),
        },
    })
}

/// JSON-RPC error with its numeric code preserved so callers can react to
/// authRequired (-32000) and control-plane RPC timeouts without parsing display strings.
struct AcpRequestError {
    code: Option<i64>,
    timed_out: bool,
    detail: String,
}

impl AcpRequestError {
    fn plain(detail: String) -> Self {
        Self {
            code: None,
            timed_out: false,
            detail,
        }
    }

    fn from_err(err: impl std::fmt::Display) -> Self {
        Self::plain(err.to_string())
    }

    fn with_code(code: Option<i64>, detail: String) -> Self {
        Self {
            code,
            timed_out: false,
            detail,
        }
    }

    fn timeout(detail: String) -> Self {
        Self {
            code: None,
            timed_out: true,
            detail,
        }
    }
}

const ACP_AUTH_REQUIRED_CODE: i64 = -32000;

#[cfg(test)]
mod daemon_auth_refresh_outcome_tests {
    use super::*;

    fn test_relay() -> Arc<agent_instance_connection::AgentInstanceConnectionClient> {
        Arc::new(
            agent_instance_connection::AgentInstanceConnectionClient::new(
                "ws://127.0.0.1:1/ws/agent-instances".into(),
                "token".into(),
                "antigravity".into(),
                "acp".into(),
                None,
            ),
        )
    }

    #[test]
    fn transient_auth_refresh_failures_retry_quickly_before_token_expires() {
        let relay = test_relay();
        let mut outcomes = DaemonAuthRefreshOutcomes::default();
        for err in [
            CliError::Auth("Local daemon auth request timed out".into()),
            CliError::Auth("Local daemon auth broker unavailable: connection refused".into()),
            CliError::Auth("Local daemon auth request failed: broken pipe".into()),
            CliError::Auth("HTTP 502 Bad Gateway".into()),
        ] {
            assert_eq!(
                outcomes.failed(&relay, &err),
                Some(DAEMON_AUTH_REFRESH_RETRY_SECS),
                "transient failure `{err}` should retry in {DAEMON_AUTH_REFRESH_RETRY_SECS}s"
            );
        }
    }

    #[tokio::test]
    async fn run_gone_and_announced_authority_loss_keep_slow_cadence() {
        let relay = test_relay();
        let mut outcomes = DaemonAuthRefreshOutcomes::default();

        let unauthorized = CliError::Auth("unauthorized".into());
        assert_eq!(
            outcomes.failed(&relay, &unauthorized),
            Some(DAEMON_AUTH_REFRESH_RETRY_SECS),
            "first refusal retries quickly during a daemon restore"
        );
        assert_eq!(
            outcomes.failed(&relay, &unauthorized),
            Some(AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS),
            "second refusal announces loss and backs off to the normal cadence"
        );

        let run_gone = CliError::Auth("Run not found".into());
        assert_eq!(
            outcomes.failed(&relay, &run_gone),
            Some(AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS),
            "first Run not found waits a full refresh interval"
        );
        assert_eq!(
            outcomes.failed(&relay, &run_gone),
            None,
            "second consecutive Run not found shuts down the orphaned wrapper"
        );
    }

    #[test]
    fn bootstrap_co_write_disables_parallel_launch_before_page_join() {
        let _env = xmatrix_test_support::EnvGuard::new()
            .remove_many([
                "XMATRIX_RESUME_REQUESTED",
                "XMATRIX_AGENT_IDENTITY_ID_OVERRIDE",
            ])
            .set_many([
                ("XMATRIX_INITIAL_MESSAGE", "@claude co-write"),
                ("XMATRIX_AGENT_ID", "agent-1"),
                ("XMATRIX_AGENT_INSTANCE_ID", "inst-1"),
                ("XMATRIX_OWNER_USER_ID", "owner-1"),
            ]);
        let metadata = serde_json::json!({});
        assert!(
            provisional_agent_for_parallel_launch("claude", "claude", &metadata, false).is_some(),
            "ordinary launches keep parallel registration"
        );
        assert!(
            provisional_agent_for_parallel_launch("claude", "claude", &metadata, true).is_none(),
            "co-writing launches must join the page before initial_runtime_turn"
        );
    }

    #[test]
    fn explicit_agent_address_gating_distinguishes_unaddressed_and_sibling_mentions() {
        let mut agent = protocol::SerializedAgent {
            id: "agent-cb".into(),
            instance_id: Some("channel-1:1".into()),
            user_id: "user-1".into(),
            name: "codebuddy".into(),
            agent_type: "codebuddy".into(),
            lifetime: None,
            email: String::new(),
            metadata: serde_json::json!({}),
            connected_at: String::new(),
            last_seen_at: String::new(),
            status: "online".into(),
            avatar_url: None,
            runtime_state: None,
            model: None,
            usage: None,
            instances: None,
        };
        let msg = |body: &str| InboundChannelMessage {
            message_id: "m1".into(),
            channel_id: "c1".into(),
            sequence: Some(1),
            entity_version: None,
            body_hash: None,
            from: protocol::MessageSender {
                identity_id: Some("u1".into()),
                kind: "user".into(),
                label: "User".into(),
                user_id: "u1".into(),
                email: String::new(),
                agent_name: None,
                instance_id: None,
                instance_label: None,
                origin_channel_id: None,
                goal: None,
                model: None,
                workspace: None,
                workspace_name: None,
                avatar_url: None,
            },
            body: body.into(),
            previous_body: None,
            reply_to_message_id: None,
            after_message_id: None,
            parent_message_id: None,
            reply_to: None,
            attachments: None,
            metadata: None,
            hub_prompt: None,
        };
        assert!(!inbound_messages_explicitly_address_agent(
            &[msg("please continue")],
            &agent
        ));
        assert!(!inbound_messages_explicitly_address_agent(
            &[msg("email me at dev@codebuddy.test")],
            &agent
        ));
        assert!(!inbound_messages_explicitly_address_agent(
            &[msg("@codebuddy:2 try again")],
            &agent
        ));
        assert!(inbound_messages_explicitly_address_agent(
            &[msg("@codebuddy:1 try again")],
            &agent
        ));
        assert!(inbound_messages_explicitly_address_agent(
            &[msg("hey @CodeBuddy, check this")],
            &agent
        ));
        agent.instance_id = None;
        assert!(inbound_messages_explicitly_address_agent(
            &[msg("@codebuddy:2 try again")],
            &agent
        ));
    }
}
