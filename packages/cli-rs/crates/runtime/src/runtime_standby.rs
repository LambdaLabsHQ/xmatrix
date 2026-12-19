// A standby wrapper: started by the daemon before any Run exists, it brings
// its ACP harness up as far as a Run's own session (process, `initialize`, a
// warm-up session), then waits on stdin for the Run a launch claims it for.
// See `runtime_daemon_standby_pool.rs` for the daemon side and
// `xmatrix_cli_core::run_env` for how the slot's processes learn their Run.

/// The status a standby wrapper reports while it waits to be claimed.
const STANDBY_READY_PHASE: &str = "standby_ready";

/// This slot's `run_env::serve` endpoint, for the harness it starts.
static STANDBY_RUN_ENV_ENDPOINT: std::sync::OnceLock<(String, String)> = std::sync::OnceLock::new();

/// Point a harness this wrapper starts at the wrapper's Run endpoint, so its
/// `xmatrix` commands learn the Run the slot is claimed for.
fn apply_standby_run_env_endpoint(command: &mut tokio::process::Command) {
    #[cfg(windows)]
    runtime_windows_run_adoption::remove_bootstrap_env(command);
    if let Some((url, capability)) = STANDBY_RUN_ENV_ENDPOINT.get() {
        command
            .env(xmatrix_cli_core::run_env::RUN_ENV_URL_ENV, url)
            .env(xmatrix_cli_core::run_env::RUN_ENV_CAPABILITY_ENV, capability);
    }
}

/// The harness a standby wrapper started, for the Run that claims it.
static STANDBY_ACP_SESSION: std::sync::Mutex<Option<AcpSession>> = std::sync::Mutex::new(None);

/// The Claude process a standby wrapper started, for the Run that claims it.
static STANDBY_CLAUDE_STREAM: std::sync::Mutex<
    Option<crate::runtime_claude_stream_io::ClaudeStreamChild>,
> = std::sync::Mutex::new(None);

/// A prestarted Codex app-server and its cached catalogs, for the Run that
/// claims the slot.
struct StandbyCodexSession {
    app: CodexAppSession,
    parameter_schemas: crate::harness_parameters::CodexParameterSchemas,
    available_models: Vec<protocol::AgentModelInfo>,
    initial_usage: Option<protocol::LlmUsage>,
}

static STANDBY_CODEX_SESSION: std::sync::Mutex<Option<StandbyCodexSession>> =
    std::sync::Mutex::new(None);

/// The prestarted Codex app-server, once: the Run that claimed the slot takes it.
fn take_standby_codex_session() -> Option<StandbyCodexSession> {
    STANDBY_CODEX_SESSION.lock_unpoisoned()
        .take()
}

/// The prestarted Claude process, once.
pub(crate) fn take_standby_claude_stream()
-> Option<crate::runtime_claude_stream_io::ClaudeStreamChild> {
    STANDBY_CLAUDE_STREAM.lock_unpoisoned()
        .take()
}

/// The prestarted harness, once: the Run that claimed the slot takes it.
fn take_standby_acp_session() -> Option<AcpSession> {
    let mut app = STANDBY_ACP_SESSION.lock_unpoisoned().take()?;
    // The binding and an unexpected child exit can arrive together. In
    // that case let the bound Run start its normal cold process.
    matches!(app.child.try_wait(), Ok(None)).then_some(app)
}

/// The ACP vendor this wrapper serves, as `cmd_external_inner` will choose it.
fn standby_acp_config(tool: &str) -> Option<AcpVendorConfig> {
    if use_codex_app_backend(tool) {
        None
    } else if use_grok_app_backend(tool) {
        Some(AcpVendorConfig::grok())
    } else if use_acp_backend() {
        Some(AcpVendorConfig::generic(tool))
    } else {
        None
    }
}

/// Serve an unbound standby slot: start the harness, then wait for a Run.
/// True once a Run is installed (`xmatrix_cli_core::run_env::install`) and
/// the wrapper should go on as that Run; false when the daemon released the
/// slot (stdin closed) and the wrapper should exit.
async fn serve_standby_slot(cmd: &str, cmd_args: &[String]) -> error::Result<bool> {
    let tool = cmd.rsplit('/').next().unwrap_or(cmd);
    // The harness must not inherit the bootstrap pipe meant for this wrapper.
    #[cfg(windows)]
    runtime_windows_run_adoption::secure_standby_bootstrap_pipe()?;
    let capability = uuid::Uuid::new_v4().to_string();
    let url = xmatrix_cli_core::run_env::serve(capability.clone(), xmatrix_cli_core::run_env::bound)?;
    let _ = STANDBY_RUN_ENV_ENDPOINT.set((url, capability));
    let prepared = prepare_headless_spawn_cwd()?;
    let cwd = external_registration_cwd(prepared.as_deref())
        .map(|path| path.to_string_lossy().to_string());
    let prewarm_inference = env_flag("XMATRIX_STANDBY_PREWARM_INFERENCE");
    let mut acp = None;
    if let Some(config) = standby_acp_config(tool) {
        let mut app = AcpSession::spawn(cmd, cmd_args, cwd.as_deref(), config).await?;
        app.handshake().await?;
        if let Err(err) = app.warm_up_session(cwd.as_deref(), prewarm_inference).await {
            app.shutdown().await;
            return Err(err);
        }
        if app.child.try_wait()?.is_some() {
            return Err(CliError::Launch("ACP agent exited before binding".into()));
        }
        acp = Some(app);
    } else if env_flag("XMATRIX_CLAUDE_PRINT") {
        let standby_model = xmatrix_cli_core::run_env::var("XMATRIX_STANDBY_CLAUDE_MODEL")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());
        let standby_effort = xmatrix_cli_core::run_env::var("XMATRIX_STANDBY_CLAUDE_EFFORT")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());
        let launch = crate::runtime_claude_stream_io::ClaudeStreamLaunch {
            cmd,
            cmd_args,
            cwd: cwd.as_deref(),
            resume_id: None,
            model: standby_model.as_deref(),
            effort: standby_effort.as_deref(),
        };
        let mut child = crate::runtime_claude_stream_io::spawn_claude_stream_child(&launch)?;
        child.initialize_ahead().await;
        *STANDBY_CLAUDE_STREAM.lock_unpoisoned() = Some(child);
    } else if use_codex_app_backend(tool) {
        let mut app = CodexAppSession::spawn(cmd, cwd.as_deref(), None).await?;
        app.handshake().await?;
        let (parameter_schemas, initial_usage) = read_codex_startup_catalogs(&mut app, cmd).await;
        let available_models = read_codex_model_catalog(&mut app).await;
        if prewarm_inference {
            app.warm_up_inference(cwd.as_deref()).await;
        }
        *STANDBY_CODEX_SESSION.lock_unpoisoned() = Some(StandbyCodexSession {
            app,
            parameter_schemas,
            available_models,
            initial_usage,
        });
    } else {
        return Err(CliError::Launch("No standby harness available".into()));
    }
    // An idle ACP process can exit before its wrapper. Use a dedicated
    // reader for the single binding line so blocked stdin cannot hold the
    // Tokio runtime open after the child dies.
    let (send, binding) = tokio::sync::oneshot::channel();
    std::thread::Builder::new()
        .name("standby-binding".into())
        .spawn(move || {
            let mut line = String::new();
            let read = std::io::stdin().read_line(&mut line).map(|_| line);
            let _ = send.send(read);
        })?;
    write_current_run_status(STANDBY_READY_PHASE, false, None);
    let line = if let Some(app) = acp.as_mut() {
        tokio::select! {
            biased;
            value = binding => value,
            _ = app.child.wait() => return Ok(false),
        }
    } else {
        binding.await
    }
    .map_err(|_| CliError::Launch("Standby binding reader exited".into()))??;
    if line.is_empty() {
        if let Some(mut app) = acp {
            app.shutdown().await;
        }
        if let Some(mut codex) = take_standby_codex_session() {
            codex.app.shutdown().await;
        }
        drop(take_standby_claude_stream());
        return Ok(false);
    }
    let env: std::collections::BTreeMap<String, String> = serde_json::from_str(line.trim())
        .map_err(|err| CliError::Launch(format!("Standby slot binding is invalid: {err}")))?;
    if !env.contains_key("XMATRIX_RUN_ID") {
        return Err(CliError::Launch("Standby slot binding names no Run".into()));
    }
    if !xmatrix_cli_core::run_env::install(env) {
        return Err(CliError::Launch("Standby slot was already bound".into()));
    }
    // The daemon authorizes the claimed wrapper as it would a spawned one.
    #[cfg(windows)]
    runtime_windows_run_adoption::complete_wrapper_bootstrap()?;
    *STANDBY_ACP_SESSION.lock_unpoisoned() = acp;
    spawn_run_watchers();
    Ok(true)
}
