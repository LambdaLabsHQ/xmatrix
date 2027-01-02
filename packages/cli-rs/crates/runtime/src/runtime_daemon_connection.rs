fn parse_http_socket_addr(url: &str, label: &str) -> Result<std::net::SocketAddr, String> {
    let address = url
        .trim()
        .trim_end_matches('/')
        .strip_prefix("http://")
        .filter(|addr| !addr.contains('/') && !addr.is_empty())
        .ok_or_else(|| format!("invalid {label} URL"))?;
    address
        .parse::<std::net::SocketAddr>()
        .map_err(|err| format!("invalid {label} address: {err}"))
}

fn daemon_auth_broker_reachable(url: &str) -> Result<(), String> {
    let address = parse_http_socket_addr(url, "broker")?;
    std::net::TcpStream::connect_timeout(&address, Duration::from_millis(250))
        .map(|_| ())
        .map_err(|err| err.to_string())
}

enum CommandResultDispatch {
    Execute(String),
    Replay {
        control_id: String,
        report: MachineDaemonReport,
    },
}

fn rebind_replayed_command_result(
    mut report: MachineDaemonReport,
    command: &MachineDaemonCommand,
) -> error::Result<MachineDaemonReport> {
    let Some(current_lease) = command.relay_lease().cloned() else {
        return Ok(report);
    };
    let mut value = serde_json::to_value(&report)?;
    let object = value.as_object_mut().ok_or_else(|| {
        CliError::Launch("Committed daemon command result is not an object".into())
    })?;
    object.insert("relayLease".into(), serde_json::to_value(current_lease)?);
    if object.get("type").and_then(Value::as_str) == Some("machine_spawn_result")
        && object.get("ok").and_then(Value::as_bool) == Some(true)
    {
        // The durable result proves that the physical effect happened. The
        // newly claimed lease proves that this daemon epoch is now authorized
        // to reconcile it. Clear the old registry stamp so the transport can
        // record fresh current-epoch evidence instead of replaying a stale
        // connection fence.
        object.remove("registryConnectionEpoch");
        object.remove("registrySequence");
    }
    report = serde_json::from_value(value)?;
    Ok(report)
}

fn command_admission_report(command: &MachineDaemonCommand) -> error::Result<MachineDaemonReport> {
    let control_id = polled_daemon_command_control_id(command)
        .ok_or_else(|| CliError::Launch("Machine request resolution has no control ID".into()))?
        .to_string();
    let (launch_id, channel_id) = match command {
        MachineDaemonCommand::MachineSpawnAgent {
            launch_id,
            channel_id,
            ..
        } => (launch_id.clone(), Some(channel_id.clone())),
        MachineDaemonCommand::MachineRecoverReply { channel_id, .. }
        | MachineDaemonCommand::MachineWorktreeCleanup { channel_id, .. } => {
            (None, Some(channel_id.clone()))
        }
        _ => (None, None),
    };
    let relay_lease = command.relay_lease().cloned().ok_or_else(|| {
        CliError::Launch("Machine command admission has no Authority lease".into())
    })?;
    Ok(MachineDaemonReport::MachineCommandAdmitted {
        request_id: format!("admit:{control_id}"),
        control_id,
        launch_id,
        channel_id,
        admitted_at: Some(daemon_event_at_rfc3339()),
        relay_lease,
    })
}

/// Counts one spawn command from receipt until its task ends.
struct SpawnCommandInFlight(Arc<std::sync::atomic::AtomicUsize>);

impl SpawnCommandInFlight {
    fn enter(counter: &Arc<std::sync::atomic::AtomicUsize>) -> Self {
        counter.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        Self(counter.clone())
    }
}

impl Drop for SpawnCommandInFlight {
    fn drop(&mut self) {
        self.0.fetch_sub(1, std::sync::atomic::Ordering::SeqCst);
    }
}

/// RAII in-flight deduplication guard keyed by `control_id` across ALL daemon
/// command types so Hub redeliveries while a long-running command is executing
/// never spawn concurrent duplicate tasks (`D5-10`).
struct InFlightDaemonCommand {
    set: Arc<std::sync::Mutex<HashSet<String>>>,
    control_id: String,
}

impl InFlightDaemonCommand {
    fn try_enter(set: &Arc<std::sync::Mutex<HashSet<String>>>, control_id: String) -> Option<Self> {
        let mut guard = set.lock_unpoisoned();
        if !guard.insert(control_id.clone()) {
            return None;
        }
        Some(Self {
            set: set.clone(),
            control_id,
        })
    }
}

impl Drop for InFlightDaemonCommand {
    fn drop(&mut self) {
        self.set.lock_unpoisoned().remove(&self.control_id);
    }
}

/// Longest a self-update handoff waits for spawn commands already received.
const SPAWN_HANDOFF_WAIT: std::time::Duration = std::time::Duration::from_secs(90);

/// Let spawn commands this daemon already received start their process before
/// it exits for a self-update; the successor would otherwise see them only on
/// redelivery, a minute or more later. Bounded, so a stuck spawn cannot pin an
/// old daemon: whatever is left is redelivered to the successor, which runs an
/// unexecuted command.
async fn wait_for_spawn_commands_before_handoff(counter: &std::sync::atomic::AtomicUsize) {
    let deadline = tokio::time::Instant::now() + SPAWN_HANDOFF_WAIT;
    while counter.load(std::sync::atomic::Ordering::SeqCst) > 0
        && tokio::time::Instant::now() < deadline
    {
        tokio::time::sleep(std::time::Duration::from_millis(250)).await;
    }
}

/// A delivered command either runs, under Hub's admission, or is answered
/// with the result this daemon finished and Hub has not confirmed. The stored
/// result is answered under the lease this delivery carries.
fn dispatch_daemon_command(
    results: &DaemonCommandResults,
    command: &MachineDaemonCommand,
) -> error::Result<CommandResultDispatch> {
    let control_id = polled_daemon_command_control_id(command)
        .ok_or_else(|| CliError::Launch("Daemon command has no control ID".into()))?
        .to_string();
    let Some(result) = results.unconfirmed(&control_id) else {
        return Ok(CommandResultDispatch::Execute(control_id));
    };
    match serde_json::from_value(result)
        .map_err(CliError::from)
        .and_then(|report| rebind_replayed_command_result(report, command))
    {
        Ok(report) => Ok(CommandResultDispatch::Replay { control_id, report }),
        Err(error) => {
            daemon_warn!(
                "unconfirmed result of daemon command {control_id} is unusable ({error}); running the command again"
            );
            results.confirmed(&control_id);
            Ok(CommandResultDispatch::Execute(control_id))
        }
    }
}

/// Keep a finished command's result until Hub confirms it.
fn keep_command_result(
    results: &DaemonCommandResults,
    control_id: &str,
    report: &MachineDaemonReport,
) {
    let kept = serde_json::to_value(report)
        .map_err(|error| error.to_string())
        .and_then(|value| results.keep(control_id, &value));
    if let Err(error) = kept {
        daemon_warn!("result of daemon command {control_id} was not kept for redelivery: {error}");
    }
}

fn send_command_result(
    results: &DaemonCommandResults,
    control_id: &str,
    relay: &SharedMachineDaemonConnection,
    report: MachineDaemonReport,
) -> error::Result<()> {
    let report = relay.bind_registry_causality(report)?;
    keep_command_result(results, control_id, &report);
    relay.send_report(report)
}

async fn admit_deferred_daemon_command(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    command: &MachineDaemonCommand,
) -> error::Result<()> {
    admit_pushed_daemon_command(hub_url, relay, command)
        .await
        .inspect_err(|error| daemon_warn!("failed to admit daemon command: {error}"))
}

struct DeferredDaemonCommandContext {
    hub_url: String,
    relay: SharedMachineDaemonConnection,
}

fn spawn_admitted_daemon_command<F, Fut>(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    command_results: &DaemonCommandResults,
    control_id: String,
    in_flight_guard: InFlightDaemonCommand,
    command: MachineDaemonCommand,
    failure_label: &'static str,
    execute: F,
) -> tokio::task::JoinHandle<()>
where
    F: FnOnce(DeferredDaemonCommandContext, MachineDaemonCommand) -> Fut + Send + 'static,
    Fut: std::future::Future<Output = Option<MachineDaemonReport>> + Send + 'static,
{
    let context = DeferredDaemonCommandContext {
        hub_url: hub_url.to_string(),
        relay: relay.clone(),
    };
    let relay = relay.clone();
    let command_results = command_results.clone();
    config::spawn_daemon_task(async move {
        let _in_flight_guard = in_flight_guard;
        if admit_deferred_daemon_command(&context.hub_url, &context.relay, &command)
            .await
            .is_err()
        {
            return;
        }
        if let Some(report) = execute(context, command).await
            && let Err(error) = send_command_result(&command_results, &control_id, &relay, report)
        {
            daemon_warn!("failed to {failure_label}: {error}");
        }
    })
}

/// Renew an owner action's lease while it runs; `None` when it cannot be held.
async fn hold_owner_action_lease(
    context: &DeferredDaemonCommandContext,
    request_id: &str,
    lease: Option<&MachineDaemonCommandLease>,
    label: &str,
) -> Option<DaemonCommandLeaseHeartbeat> {
    let lease = lease?;
    let heartbeat = match context.relay.machine_credential() {
        Ok(credential) => {
            DaemonCommandLeaseHeartbeat::start(
                &context.hub_url,
                &credential,
                context.relay.clone(),
                request_id,
                lease,
                false,
                DaemonSpawnDelivery::Socket,
            )
            .await
        }
        Err(error) => Err(error),
    };
    heartbeat
        .inspect_err(|error| daemon_warn!("{label} lease could not be held: {error}"))
        .ok()
}

/// The single-file effect journal this store replaced. Its unconfirmed
/// results are not carried over: Hub delivers those commands again.
fn remove_retired_command_effect_journal() {
    let state = config::config_dir();
    let Ok(entries) = std::fs::read_dir(&state) else {
        return;
    };
    for entry in entries.flatten() {
        if entry
            .file_name()
            .to_str()
            .is_some_and(|name| name.starts_with("daemon-command-effects-v1.json"))
        {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

fn replay_unconfirmed_command_results(
    results: &DaemonCommandResults,
    relay: &SharedMachineDaemonConnection,
) -> error::Result<usize> {
    let mut count = 0;
    for value in results.all_unconfirmed() {
        // A lease names the connection epoch that claimed it, and Hub accepts
        // a completion only from that epoch. A result kept under an earlier
        // connection is refused as a stale lease every time, so resending it
        // on each reconnect only repeats the 409. Hub either redelivers the
        // command, whose replay rebinds this result to the new lease, or has
        // already settled it.
        if !completion_lease_is_current(&value, |epoch| relay.owns_connection_epoch(epoch)) {
            // A quota probe is bound to a single connection epoch: Hub never
            // redelivers or accepts it on a later connection, so drop it now.
            if runtime_daemon_command_results::is_quota_probe_result(&value)
                && let Some(control_id) = value.str_field("requestId")
            {
                results.confirmed(control_id);
            }
            continue;
        }
        let Ok(report) = serde_json::from_value(value) else {
            continue;
        };
        relay.send_report(report)?;
        count += 1;
    }
    Ok(count)
}

fn completion_lease_is_current(result: &Value, owns_epoch: impl Fn(u64) -> bool) -> bool {
    result
        .pointer("/relayLease/daemonEpoch")
        .and_then(Value::as_u64)
        .is_none_or(owns_epoch)
}

#[cfg(windows)]
struct SupervisorControlSession {
    pipe: xmatrix_windows_continuity::InheritedControlPipe,
    nonce: String,
    send_sequence: u64,
    receive_guard: xmatrix_windows_continuity::ReplayGuard,
}

#[cfg(not(windows))]
type SupervisorControlSession = ();

#[cfg(windows)]
fn daemon_activation_from_env() -> error::Result<Option<MachineDaemonActivationConnect>> {
    const TRANSACTION: &str = "XMATRIX_DAEMON_ACTIVATION_TRANSACTION_ID";
    const ARTIFACT: &str = "XMATRIX_DAEMON_ACTIVATION_ARTIFACT_SHA256";
    const SOURCE_EPOCH: &str = "XMATRIX_DAEMON_ACTIVATION_SOURCE_EPOCH";
    let Some(transaction_id) = xmatrix_cli_core::run_env::var(TRANSACTION).ok() else {
        if xmatrix_cli_core::run_env::var_os(ARTIFACT).is_some()
            || xmatrix_cli_core::run_env::var_os(SOURCE_EPOCH).is_some()
        {
            return Err(CliError::Launch(
                "Incomplete Supervisor daemon activation environment".into(),
            ));
        }
        return Ok(None);
    };
    let transaction_nonce = xmatrix_cli_core::run_env::var("XMATRIX_SUPERVISOR_TRANSACTION_NONCE")
        .map_err(|_| CliError::Launch("Daemon activation nonce is missing".into()))?;
    let artifact_sha256 = xmatrix_cli_core::run_env::var(ARTIFACT)
        .map_err(|_| CliError::Launch("Daemon activation artifact digest is missing".into()))?;
    let source_connection_epoch = xmatrix_cli_core::run_env::var(SOURCE_EPOCH)
        .map_err(|_| CliError::Launch("Daemon activation source epoch is missing".into()))?
        .parse::<u64>()
        .map_err(|_| CliError::Launch("Daemon activation source epoch is invalid".into()))?;
    if transaction_id.trim().is_empty()
        || transaction_nonce.len() < 32
        || artifact_sha256.len() != 64
        || !artifact_sha256
            .bytes()
            .all(|value| value.is_ascii_hexdigit())
        || source_connection_epoch == 0
    {
        return Err(CliError::Launch(
            "Supervisor daemon activation identity is invalid".into(),
        ));
    }
    let mode = xmatrix_cli_core::run_env::var("XMATRIX_DAEMON_ACTIVATION_MODE")
        .ok()
        .filter(|value| value == "rollback")
        .unwrap_or_else(|| "recovering".into());
    Ok(Some(MachineDaemonActivationConnect {
        mode,
        transaction_id,
        transaction_nonce,
        artifact_sha256: artifact_sha256.to_ascii_lowercase(),
        source_connection_epoch,
    }))
}

#[cfg(not(windows))]
fn daemon_activation_from_env() -> error::Result<Option<MachineDaemonActivationConnect>> {
    Ok(None)
}

struct DaemonActorControl {
    generation: u64,
    shutdown: tokio::sync::watch::Sender<bool>,
    task: tokio::task::JoinHandle<()>,
}

impl Drop for DaemonActorControl {
    fn drop(&mut self) {
        let _ = self.shutdown.send(true);
        self.task.abort();
    }
}

struct DaemonActorCompletion {
    generation: u64,
    outcome: Result<DaemonRuntimeExit, String>,
}

#[derive(Debug, Eq, PartialEq)]
enum DaemonRuntimeExit {
    LocalShutdown,
    HubShutdown(Option<String>),
    NameRequired,
    UpdateHandoff,
}

type SharedSupervisorControl = Arc<AsyncMutex<Option<SupervisorControlSession>>>;

async fn cmd_daemon(hub_url: &str, token_override: Option<&str>) -> error::Result<()> {
    xmatrix_cli_core::daemon_log::stamp_diagnostics();
    #[cfg(windows)]
    if xmatrix_cli_core::run_env::var("XMATRIX_DAEMON_PREFLIGHT")
        .ok()
        .as_deref()
        == Some("1")
    {
        let executable = std::fs::canonicalize(std::env::current_exe()?)?;
        let metadata = std::fs::metadata(&executable)?;
        if !metadata.is_file() || metadata.len() == 0 || !config::config_dir().is_absolute() {
            return Err(CliError::Launch(
                "Windows daemon preflight rejected its executable or state root".into(),
            ));
        }
        return Ok(());
    }
    http::mark_process_as_daemon();
    #[cfg(windows)]
    let mut supervisor_control = connect_supervisor_control()?;
    #[cfg(not(windows))]
    let supervisor_control: Option<SupervisorControlSession> = None;
    let activation = daemon_activation_from_env()?;
    let _daemon_lock = acquire_daemon_lock(daemon_restart_waits_for_lock())?;
    let hub_origin = config::normalized_hub_origin(hub_url);
    let tracker = DaemonStateTracker::new(config::config_dir(), hub_origin.clone());
    let (_daemon_control, mut control_rx) = DaemonControlServer::spawn(tracker.clone()).await?;
    #[cfg(windows)]
    acknowledge_supervisor(&mut supervisor_control)?;
    #[cfg(target_os = "macos")]
    let _daemon_log_rotation_handle = spawn_macos_daemon_log_rotation_task();
    #[cfg(not(windows))]
    {
        seal_daemon_update_recovery(&tracker)?;
        if daemon_self_update_and_restart_if_needed(&hub_origin, token_override, "startup")
            .await
            .is_some()
        {
            return Ok(());
        }
    }

    let supervisor_control: SharedSupervisorControl = Arc::new(AsyncMutex::new(supervisor_control));
    let token_override = token_override.map(str::to_string);
    let (completion_tx, mut completion_rx) = mpsc::channel::<DaemonActorCompletion>(16);
    let mut next_generation = 1_u64;
    let spawn_actor = |generation, activation| {
        spawn_daemon_actor(
            hub_origin.clone(),
            generation,
            token_override.clone(),
            activation,
            supervisor_control.clone(),
            tracker.clone(),
            completion_tx.clone(),
        )
    };
    let mut actor: Option<DaemonActorControl> = Some(spawn_actor(next_generation, activation));
    next_generation = next_generation.saturating_add(1);
    let mut restart_attempts = 0_u32;
    let mut restart_after: Option<tokio::time::Instant> = None;
    let mut restart_requested = false;
    loop {
        tokio::select! {
            command = control_rx.recv() => {
                let Some(DaemonRestartCommand { only_if_idle, response }) = command else {
                    return Err(CliError::Launch("Daemon control command channel closed".into()));
                };
                let result = (|| -> error::Result<()> {
                    // Another window may already have woken the actor since
                    // the status check. Never drain it for a conditional wake.
                    if let Some(expected) = only_if_idle
                        && (actor.is_some() || tracker.snapshot()?.lifecycle != expected)
                    {
                        return Ok(());
                    }
                    restart_after = None;
                    restart_attempts = 0;
                    if let Some(current) = actor.as_ref() {
                        restart_requested = true;
                        let _ = current.shutdown.send(true);
                        tracker.set_state(
                            DaemonLifecycleState::Draining,
                            Some("restart requested by local control".into()),
                        )?;
                    } else {
                        actor = Some(spawn_actor(next_generation, None));
                        next_generation = next_generation.saturating_add(1);
                    }
                    persist_daemon_ready_state(&tracker)
                })()
                .and_then(|()| tracker.control_response());
                let _ = response.send(result);
            }
            completion = completion_rx.recv() => {
                let Some(completion) = completion else {
                    return Err(CliError::Launch("Daemon runtime completion channel closed".into()));
                };
                let is_current = actor
                    .as_ref()
                    .is_some_and(|current| current.generation == completion.generation);
                if !is_current {
                    continue;
                }
                let shutdown_requested = actor
                    .as_ref()
                    .is_some_and(|current| *current.shutdown.borrow());
                actor = None;
                match completion.outcome {
                    Ok(DaemonRuntimeExit::UpdateHandoff) => return Ok(()),
                    Ok(DaemonRuntimeExit::HubShutdown(reason)) => {
                        tracker.set_state(
                            DaemonLifecycleState::Disabled,
                            Some(reason.unwrap_or_else(|| "stopped from xMatrix".into())),
                        )?;
                        persist_daemon_ready_state(&tracker)?;
                        continue;
                    }
                    Ok(DaemonRuntimeExit::NameRequired) if !restart_requested => {
                        // Reopening a session cannot give this computer a name.
                        // A successful foreground setup wakes this idle supervisor.
                        tracker.set_state(
                            DaemonLifecycleState::NameRequired,
                            Some(xmatrix_cli_core::machine_naming::NAME_REQUIRED_ADVICE.into()),
                        )?;
                        persist_daemon_ready_state(&tracker)?;
                    }
                    outcome => {
                        if std::mem::take(&mut restart_requested) {
                            tracker.set_state(
                                DaemonLifecycleState::Starting,
                                Some("restart requested by local control".into()),
                            )?;
                            actor = Some(spawn_actor(next_generation, None));
                            next_generation = next_generation.saturating_add(1);
                            persist_daemon_ready_state(&tracker)?;
                            continue;
                        }
                        restart_attempts = restart_attempts.saturating_add(1);
                        let delay_secs =
                            1_u64.checked_shl(restart_attempts.min(6)).unwrap_or(64).min(60);
                        restart_after =
                            Some(tokio::time::Instant::now() + Duration::from_secs(delay_secs));
                        tracker.set_state(
                            DaemonLifecycleState::Backoff,
                            match outcome {
                                Err(error) => Some(bounded_daemon_status_detail(&error)),
                                Ok(DaemonRuntimeExit::LocalShutdown) if !shutdown_requested => {
                                    Some("daemon runtime stopped unexpectedly".into())
                                }
                                _ => None,
                            },
                        )?;
                        persist_daemon_ready_state(&tracker)?;
                    }
                }
            }
            _ = async {
                match restart_after {
                    Some(deadline) => tokio::time::sleep_until(deadline).await,
                    None => std::future::pending().await,
                }
            } => {
                restart_after = None;
                if actor.is_none() {
                    actor = Some(spawn_actor(next_generation, None));
                    next_generation = next_generation.saturating_add(1);
                    persist_daemon_ready_state(&tracker)?;
                }
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn spawn_daemon_actor(
    hub_origin: String,
    generation: u64,
    token_override: Option<String>,
    activation: Option<MachineDaemonActivationConnect>,
    supervisor_control: SharedSupervisorControl,
    tracker: DaemonStateTracker,
    completion_tx: mpsc::Sender<DaemonActorCompletion>,
) -> DaemonActorControl {
    let (shutdown_tx, shutdown_rx) = tokio::sync::watch::channel(false);
    let task = tokio::spawn(async move {
        let tasks = config::DaemonTaskSet::new();
        let outcome = config::scope_daemon_tasks(
            tasks.clone(),
            run_daemon_runtime(
                hub_origin,
                token_override,
                activation,
                supervisor_control,
                tracker,
                shutdown_rx,
            ),
        )
        .await;
        // The runtime owns its brokers, maintenance loops and report retries.
        // A restart that left them running handed the successor a served
        // `auth-broker.sock` it could not bind and a second reconciler on the
        // same registry file; every Run spawned after that failed auth.
        let cancelled = tasks.abort_all().await;
        if cancelled > 0 {
            daemon_info!("daemon runtime stopped; cancelled {cancelled} background task(s)");
        }
        let _ = completion_tx
            .send(DaemonActorCompletion {
                generation,
                outcome: outcome.map_err(|error| error.to_string()),
            })
            .await;
    });
    DaemonActorControl {
        generation,
        shutdown: shutdown_tx,
        task,
    }
}

async fn run_daemon_runtime(
    hub_origin: String,
    token_override: Option<String>,
    activation: Option<MachineDaemonActivationConnect>,
    supervisor_control: SharedSupervisorControl,
    tracker: DaemonStateTracker,
    mut shutdown: tokio::sync::watch::Receiver<bool>,
) -> error::Result<DaemonRuntimeExit> {
    loop {
        if *shutdown.borrow() {
            return Ok(DaemonRuntimeExit::LocalShutdown);
        }
        tracker.set_state(
            DaemonLifecycleState::Starting,
            Some("Opening a daemon session with the Hub".into()),
        )?;
        let session_source_before = saved_daemon_session_source(&hub_origin).await;
        let connected = {
            let mut supervisor = supervisor_control.lock().await;
            cmd_daemon_connected(
                &hub_origin,
                token_override.as_deref(),
                supervisor.as_mut(),
                activation.clone(),
                &tracker,
                &mut shutdown,
            )
            .await
        };
        match connected {
            Ok(_) if *shutdown.borrow() => return Ok(DaemonRuntimeExit::LocalShutdown),
            Ok(exit) => return Ok(exit),
            Err(CliError::MachineNameRequired) => return Ok(DaemonRuntimeExit::NameRequired),
            Err(err) if token_override.is_none() && daemon_spawn_needs_remote_login(&err) => {
                tracker.set_state(
                    DaemonLifecycleState::Degraded,
                    Some("login required".into()),
                )?;
                tokio::select! {
                    _ = wait_for_saved_daemon_session_change(&hub_origin, session_source_before) => {}
                    changed = shutdown.changed() => {
                        if changed.is_ok() && *shutdown.borrow() {
                            return Ok(DaemonRuntimeExit::LocalShutdown);
                        }
                    }
                }
            }
            Err(err) => {
                tracker.set_state(
                    DaemonLifecycleState::Degraded,
                    Some(bounded_daemon_status_detail(&err.to_string())),
                )?;
                return Err(err);
            }
        }
    }
}

fn bounded_daemon_status_detail(value: &str) -> String {
    value.chars().take(240).collect()
}

/// How long the control connection may stay down before this profile's runtime
/// is rebuilt. The connection actor redials by itself for as long as it takes;
/// this is the outer bound for what it cannot repair from inside, such as a
/// saved session, broker or journal that went stale with the outage. The
/// daemon host restarts the runtime in this process, so the bound holds with
/// or without a service manager.
const CONTROL_OFFLINE_RUNTIME_RESTART: Duration = Duration::from_secs(10 * 60);

/// Resolves once the control connection has been down for the restart bound,
/// and never while it is up. Armed by a disconnect and disarmed by a reconnect,
/// so nothing polls the connection.
async fn control_offline_deadline(offline_since: Option<tokio::time::Instant>) {
    match offline_since {
        Some(since) => tokio::time::sleep_until(since + CONTROL_OFFLINE_RUNTIME_RESTART).await,
        None => std::future::pending().await,
    }
}

#[cfg(windows)]
fn connect_supervisor_control() -> error::Result<Option<SupervisorControlSession>> {
    if xmatrix_cli_core::run_env::var_os(xmatrix_windows_continuity::CONTROL_PROTOCOL_ENV).is_none()
    {
        return Ok(None);
    }
    let pipe = xmatrix_windows_continuity::connect_inherited_control_pipe().map_err(|error| {
        CliError::Launch(format!(
            "Daemon inherited Supervisor pipe is invalid: {error}"
        ))
    })?;
    let nonce =
        xmatrix_cli_core::run_env::var("XMATRIX_SUPERVISOR_TRANSACTION_NONCE").map_err(|_| {
            CliError::Launch("Supervisor-launched daemon is missing its transaction nonce".into())
        })?;
    let receive_guard =
        xmatrix_windows_continuity::ReplayGuard::new(nonce.clone()).map_err(|error| {
            CliError::Launch(format!(
                "Daemon Supervisor replay guard is invalid: {error}"
            ))
        })?;
    Ok(Some(SupervisorControlSession {
        pipe,
        nonce,
        send_sequence: 1,
        receive_guard,
    }))
}

#[cfg(windows)]
fn acknowledge_supervisor(control: &mut Option<SupervisorControlSession>) -> error::Result<()> {
    let Some(control) = control.as_mut() else {
        return Ok(());
    };
    control
        .pipe
        .send(&xmatrix_windows_continuity::ControlMessage::Hello {
            protocol_major: xmatrix_windows_continuity::SUPERVISOR_PROTOCOL_MAJOR,
            nonce: control.nonce.clone(),
        })
        .map_err(|error| {
            CliError::Launch(format!(
                "Daemon could not acknowledge its inherited Supervisor pipe: {error}"
            ))
        })
}

#[cfg(windows)]
impl SupervisorControlSession {
    fn send(&mut self, message: xmatrix_windows_continuity::ControlMessage) -> error::Result<()> {
        let frame = xmatrix_windows_continuity::AuthenticatedControlFrame {
            protocol_major: xmatrix_windows_continuity::SUPERVISOR_PROTOCOL_MAJOR,
            sequence: self.send_sequence,
            nonce: self.nonce.clone(),
            message,
        };
        self.pipe.send_authenticated(&frame).map_err(|error| {
            CliError::Launch(format!("Daemon Supervisor control write failed: {error}"))
        })?;
        self.send_sequence = self.send_sequence.saturating_add(1);
        Ok(())
    }

    fn checked_message(
        &mut self,
        received: Result<
            xmatrix_windows_continuity::AuthenticatedControlFrame,
            xmatrix_windows_continuity::ContinuityError,
        >,
    ) -> error::Result<xmatrix_windows_continuity::ControlMessage> {
        let frame = received.map_err(|error| {
            CliError::Launch(format!("Daemon Supervisor control read failed: {error}"))
        })?;
        self.receive_guard.validate(&frame).map_err(|error| {
            CliError::Launch(format!(
                "Daemon Supervisor control replay rejected: {error}"
            ))
        })?;
        Ok(frame.message)
    }

    fn receive(&mut self) -> error::Result<xmatrix_windows_continuity::ControlMessage> {
        let received = self.pipe.receive_authenticated();
        self.checked_message(received)
    }

    fn receive_timeout(
        &mut self,
        timeout: Duration,
    ) -> error::Result<xmatrix_windows_continuity::ControlMessage> {
        let mut pipe = self.pipe.try_clone().map_err(|error| {
            CliError::Launch(format!("Daemon Supervisor pipe clone failed: {error}"))
        })?;
        let (send, receive) = std::sync::mpsc::sync_channel(1);
        std::thread::Builder::new()
            .name("xmatrix-supervisor-control-read".into())
            .spawn(move || {
                let _ = send.send(pipe.receive_authenticated());
            })
            .map_err(|error| {
                CliError::Launch(format!("Daemon Supervisor control reader failed: {error}"))
            })?;
        let received = receive
            .recv_timeout(timeout)
            .map_err(|_| CliError::Launch("Daemon Supervisor control response timed out".into()))?;
        self.checked_message(received)
    }
}

#[cfg(windows)]
fn validate_activation_receipt(
    receipt: &MachineDaemonActivationReceipt,
    activation: &MachineDaemonActivationConnect,
) -> error::Result<()> {
    if receipt.message_type != "machine_activation_receipt"
        || receipt.transaction_id != activation.transaction_id
        || receipt.artifact_sha256 != activation.artifact_sha256
        || receipt.connection_epoch == 0
        || receipt.receipt_id.trim().is_empty()
    {
        return Err(CliError::Launch(
            "Hub activation receipt does not match the exact Supervisor transaction".into(),
        ));
    }
    Ok(())
}

#[cfg(windows)]
fn send_activation_receipt_to_supervisor(
    control: &mut SupervisorControlSession,
    activation: &MachineDaemonActivationConnect,
    receipt: &MachineDaemonActivationReceipt,
) -> error::Result<()> {
    validate_activation_receipt(receipt, activation)?;
    control.send(
        xmatrix_windows_continuity::ControlMessage::HubActivationReceipt {
            transaction_id: activation.transaction_id.clone(),
            nonce: activation.transaction_nonce.clone(),
            hub_epoch: receipt.connection_epoch,
            phase: receipt.phase.clone(),
            receipt_id: receipt.receipt_id.clone(),
            run_set_digest: receipt.run_set_digest.clone(),
            prepared_receipt_id: receipt.prepared_receipt_id.clone(),
            active_fenced_receipt_id: receipt.active_fenced_receipt_id.clone(),
            active_receipt_id: receipt.active_receipt_id.clone(),
        },
    )
}

#[cfg(windows)]
fn challenge_managed_run_adoption(
    managed: &DaemonRunChild,
    run_id: &str,
    transaction_id: &str,
    transaction_nonce: &str,
    request_broker: Option<&DaemonRequestBroker>,
    verify_registry_identity: bool,
) -> error::Result<xmatrix_windows_continuity::RunEvidence> {
    let status_path = managed
        .status_file_path
        .as_deref()
        .ok_or_else(|| CliError::Launch(format!("Run {run_id} has no v2 adoption sidecar")))?;
    let evidence = runtime_windows_run_adoption::read_evidence(status_path)?;
    if verify_registry_identity
        && (evidence.pid != managed.pid
            || evidence.execution_key != managed.execution_key.as_deref().unwrap_or_default()
            || evidence.instance_id != managed.instance_id.as_deref().unwrap_or_default())
    {
        return Err(CliError::Launch(format!(
            "Run {run_id} sidecar identity conflicts with the recovered registry"
        )));
    }
    runtime_windows_run_adoption::challenge(
        &evidence,
        transaction_id,
        transaction_nonce,
        run_broker_rotation(managed, request_broker),
    )?;
    Ok(evidence)
}

#[cfg(windows)]
async fn complete_daemon_activation(
    relay: &MachineDaemonConnectionClient,
    registry: &DaemonRunRegistry,
    request_broker: Option<&DaemonRequestBroker>,
    supervisor_control: Option<&mut SupervisorControlSession>,
    activation: Option<&MachineDaemonActivationConnect>,
) -> error::Result<()> {
    let Some(control) = supervisor_control else {
        if activation.is_some() {
            return Err(CliError::Launch(
                "Recovering daemon has no inherited Supervisor authority".into(),
            ));
        }
        return Ok(());
    };
    let Some(activation) = activation else {
        let epoch = relay.connection_epoch().ok_or_else(|| {
            CliError::RelayTransient("Stable daemon has no authenticated Hub epoch".into())
        })?;
        return control
            .send(xmatrix_windows_continuity::ControlMessage::StableReady { hub_epoch: epoch });
    };
    let mut receipt = relay.activation_receipt().ok_or_else(|| {
        CliError::Launch("Recovering daemon did not receive a Hub activation receipt".into())
    })?;
    validate_activation_receipt(&receipt, activation)?;
    if receipt.phase == "recovering" {
        let expected = receipt.expected_run_ids.clone().ok_or_else(|| {
            CliError::Launch("Hub recovery receipt omitted its authoritative Run set".into())
        })?;
        let expected_set: std::collections::BTreeSet<_> = expected.iter().cloned().collect();
        let (adopted_run_ids, adopted_runs) = {
            let guard = registry.lock().await;
            if guard
                .values()
                .filter_map(|run| run.run_id.as_ref())
                .any(|run_id| !expected_set.contains(run_id))
            {
                drop(guard);
                let _ = relay
                    .advance_activation_at_epoch(
                        activation.transaction_id.clone(),
                        activation.artifact_sha256.clone(),
                        receipt.connection_epoch,
                        "abort",
                    )
                    .await;
                control.send(xmatrix_windows_continuity::ControlMessage::FailClosed {
                    transaction_id: Some(activation.transaction_id.clone()),
                    reason: "local wrapper is absent from the Hub-authoritative Run set".into(),
                })?;
                return Err(CliError::Launch(
                    "Windows Run recovery found a local wrapper outside Hub authority".into(),
                ));
            }
            let mut adopted_run_ids = Vec::new();
            let mut adopted_runs = Vec::new();
            for run_id in &expected {
                let Some(managed) = guard
                    .values()
                    .find(|m| m.run_id.as_deref() == Some(run_id.as_str()))
                else {
                    continue;
                };
                let evidence = challenge_managed_run_adoption(
                    managed,
                    run_id,
                    &activation.transaction_id,
                    &activation.transaction_nonce,
                    request_broker,
                    true,
                )?;
                adopted_run_ids.push(run_id.clone());
                adopted_runs.push(MachineDaemonAdoptedRunEvidence {
                    run_id: run_id.clone(),
                    adoption_key_hash: evidence.adoption_key_hash,
                    wrapper_nonce: evidence.wrapper_nonce,
                    process_birth_id: evidence.process_birth_id.to_string(),
                    executable_sha256: evidence.executable_sha256,
                });
            }
            (adopted_run_ids, adopted_runs)
        };
        let adopted_set: std::collections::BTreeSet<_> = adopted_run_ids.iter().cloned().collect();
        let natural_terminal_run_ids = expected
            .iter()
            .filter(|run_id| !adopted_set.contains(*run_id))
            .cloned()
            .collect();
        let run_set_digest = receipt.run_set_digest.clone().ok_or_else(|| {
            CliError::Launch("Hub recovery receipt omitted its Run-set digest".into())
        })?;
        receipt = relay
            .prepare_activation(
                activation.transaction_id.clone(),
                activation.artifact_sha256.clone(),
                run_set_digest,
                expected,
                adopted_run_ids,
                natural_terminal_run_ids,
                adopted_runs,
            )
            .await?;
    }
    for (current_phase, next_phase, required_ack) in [
        (
            "activation_prepared",
            "active_fenced",
            Some("local_committed"),
        ),
        ("active_fenced", "active", None),
        ("active", "stable_granted", Some("stable_granted")),
    ] {
        if receipt.phase != current_phase {
            continue;
        }
        send_activation_receipt_to_supervisor(control, activation, &receipt)?;
        if let Some(ack_kind) = required_ack {
            use xmatrix_windows_continuity::ControlMessage;
            let matched = match (ack_kind, control.receive()?) {
                (
                    "local_committed",
                    ControlMessage::LocalCommitted {
                        transaction_id,
                        nonce,
                    },
                )
                | (
                    "stable_granted",
                    ControlMessage::StableGranted {
                        transaction_id,
                        nonce,
                    },
                ) => {
                    transaction_id == activation.transaction_id
                        && nonce == activation.transaction_nonce
                }
                _ => false,
            };
            if !matched {
                let msg = if ack_kind == "local_committed" {
                    "Supervisor did not bind local commit to this activation"
                } else {
                    "Supervisor did not grant Stable for this activation"
                };
                return Err(CliError::Launch(msg.into()));
            }
        }
        receipt = relay
            .advance_activation(
                activation.transaction_id.clone(),
                activation.artifact_sha256.clone(),
                next_phase,
            )
            .await?;
    }
    if receipt.phase != "stable_granted" {
        return Err(CliError::Launch(format!(
            "Windows daemon activation stopped in unexpected Hub phase {}",
            receipt.phase
        )));
    }
    send_activation_receipt_to_supervisor(control, activation, &receipt)
}

#[cfg(windows)]
fn run_broker_rotation(
    managed: &DaemonRunChild,
    request_broker: Option<&DaemonRequestBroker>,
) -> runtime_windows_run_adoption::BrokerRotation {
    runtime_windows_run_adoption::BrokerRotation {
        auth: managed._auth_grant.as_ref().map(|grant| {
            runtime_windows_run_adoption::BrokerTarget {
                url: grant.url.clone(),
                capability: grant.broker_capability().to_string(),
            }
        }),
        request: request_broker.and_then(|broker| {
            managed.request_capability.as_ref().map(|capability| {
                runtime_windows_run_adoption::BrokerTarget {
                    url: broker.url.clone(),
                    capability: capability.clone(),
                }
            })
        }),
    }
}

#[cfg(windows)]
fn validate_windows_drain_receipt(
    receipt: &MachineDaemonActivationReceipt,
    activation: &MachineDaemonActivationConnect,
    local: &std::collections::BTreeSet<String>,
) -> error::Result<String> {
    validate_activation_receipt(receipt, activation)?;
    let expected = receipt
        .expected_run_ids
        .as_ref()
        .ok_or_else(|| CliError::Launch("Hub drain receipt omitted its exact Run set".into()))?;
    let expected_set: std::collections::BTreeSet<_> = expected.iter().cloned().collect();
    if local != &expected_set {
        return Err(CliError::Launch(
            "Hub and local Run sets differ before drain; activation remains fenced".into(),
        ));
    }
    receipt
        .run_set_digest
        .clone()
        .ok_or_else(|| CliError::Launch("Hub drain receipt omitted its Run-set digest".into()))
}

#[cfg(windows)]
async fn handoff_windows_daemon_candidate(
    relay: &SharedMachineDaemonConnection,
    registry: &DaemonRunRegistry,
    request_broker: Option<&DaemonRequestBroker>,
    control: &mut SupervisorControlSession,
    candidate: WindowsStagedDaemonCandidate,
) -> error::Result<()> {
    let source_hub_epoch = relay.connection_epoch().ok_or_else(|| {
        CliError::RelayTransient("Daemon update has no active source Hub epoch".into())
    })?;
    let transaction_id = uuid::Uuid::new_v4().to_string();
    let transaction_nonce = uuid::Uuid::new_v4().simple().to_string();
    let (local, generation_pins) = {
        let guard = registry.lock().await;
        let mut local = std::collections::BTreeSet::new();
        let mut pins = std::collections::BTreeSet::new();
        for managed in guard.values() {
            let Some(run_id) = managed.run_id.as_ref() else {
                continue;
            };
            let evidence = challenge_managed_run_adoption(
                managed,
                run_id,
                &transaction_id,
                &transaction_nonce,
                request_broker,
                false,
            )?;
            let generation = evidence
                .executable_path
                .parent()
                .and_then(std::path::Path::file_name)
                .and_then(|value| value.to_str())
                .ok_or_else(|| CliError::Launch("Run generation pin is invalid".into()))?;
            local.insert(run_id.clone());
            pins.insert(generation.to_string());
        }
        (local, pins)
    };
    let artifact_sha256 = candidate.artifact.sha256.clone();
    control.send(xmatrix_windows_continuity::ControlMessage::StageCandidate {
        transaction_id: transaction_id.clone(),
        nonce: transaction_nonce.clone(),
        source_hub_epoch,
        artifact: candidate.artifact,
    })?;
    match control.receive_timeout(Duration::from_secs(60))? {
        xmatrix_windows_continuity::ControlMessage::BeginDrain {
            transaction_id: received_transaction,
            nonce: received_nonce,
        } if received_transaction == transaction_id && received_nonce == transaction_nonce => {}
        xmatrix_windows_continuity::ControlMessage::FailClosed { reason, .. } => {
            return Err(CliError::Launch(format!(
                "Supervisor rejected candidate: {reason}"
            )));
        }
        _ => return Err(CliError::Launch("Supervisor drain grant is invalid".into())),
    }
    let receipt = match relay
        .begin_activation(
            transaction_id.clone(),
            transaction_nonce.clone(),
            artifact_sha256.clone(),
        )
        .await
    {
        Ok(receipt) => receipt,
        Err(error) => {
            abort_supervisor_drain(control, &transaction_id, &transaction_nonce, &error);
            return Err(error);
        }
    };
    let provisional_epoch = receipt.connection_epoch;
    let activation = MachineDaemonActivationConnect {
        mode: "recovering".into(),
        transaction_id: transaction_id.clone(),
        transaction_nonce: transaction_nonce.clone(),
        artifact_sha256,
        source_connection_epoch: source_hub_epoch,
    };
    let run_set_digest = match validate_windows_drain_receipt(&receipt, &activation, &local) {
        Ok(digest) => digest,
        Err(error) => {
            abort_windows_daemon_activation(relay, control, &activation, provisional_epoch, &error)
                .await;
            return Err(error);
        }
    };
    control.send(xmatrix_windows_continuity::ControlMessage::DrainReady {
        transaction_id: transaction_id.clone(),
        nonce: transaction_nonce.clone(),
        run_set_digest,
        generation_pins,
    })?;
    match control.receive_timeout(Duration::from_secs(30))? {
        xmatrix_windows_continuity::ControlMessage::CommitExit {
            transaction_id: received_transaction,
            nonce: received_nonce,
        } if received_transaction == transaction_id && received_nonce == transaction_nonce => {
            Ok(())
        }
        _ => Err(CliError::Launch(
            "Supervisor CommitExit evidence is invalid".into(),
        )),
    }
}

#[cfg(windows)]
async fn abort_windows_daemon_activation(
    relay: &SharedMachineDaemonConnection,
    control: &mut SupervisorControlSession,
    activation: &MachineDaemonActivationConnect,
    provisional_epoch: u64,
    error: &CliError,
) {
    let _ = relay
        .advance_activation_at_epoch(
            activation.transaction_id.clone(),
            activation.artifact_sha256.clone(),
            provisional_epoch,
            "abort",
        )
        .await;
    abort_supervisor_drain(
        control,
        &activation.transaction_id,
        &activation.transaction_nonce,
        error,
    );
}

#[cfg(windows)]
fn abort_supervisor_drain(
    control: &mut SupervisorControlSession,
    transaction_id: &str,
    transaction_nonce: &str,
    error: &CliError,
) {
    let _ = control.send(xmatrix_windows_continuity::ControlMessage::AbortDrain {
        transaction_id: transaction_id.to_string(),
        nonce: transaction_nonce.to_string(),
        reason: error.to_string(),
    });
    let _ = control.receive_timeout(Duration::from_secs(10));
}

#[cfg(not(windows))]
async fn complete_daemon_activation(
    _relay: &MachineDaemonConnectionClient,
    _registry: &DaemonRunRegistry,
    _request_broker: Option<&DaemonRequestBroker>,
    _supervisor_control: Option<&mut SupervisorControlSession>,
    _activation: Option<&MachineDaemonActivationConnect>,
) -> error::Result<()> {
    Ok(())
}

async fn saved_daemon_session_source(hub_url: &str) -> Option<DaemonSessionSource> {
    config::load_session_for_hub(hub_url)
        .await
        .as_ref()
        .map(DaemonSessionSource::from_saved_session)
}

async fn wait_for_saved_daemon_session_change(
    hub_url: &str,
    baseline: Option<DaemonSessionSource>,
) {
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        if saved_daemon_session_source(hub_url).await != baseline || Instant::now() >= deadline {
            return;
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
}

async fn register_long_lived_relay(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    label: &str,
    refresh_daemon_auth: bool,
) -> error::Result<(protocol::SerializedAgent, Vec<protocol::SerializedAgent>)> {
    let mut attempt: u32 = 0;
    let mut backoff = long_lived_register_backoff();
    // Wall-clock deadlines: the Hub's token expires while the computer sleeps,
    // and `Instant` on macOS does not advance then.
    let mut next_daemon_auth_refresh = refresh_daemon_auth.then(|| {
        std::time::SystemTime::now() + Duration::from_secs(AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS)
    });
    // A refused credential is refreshed and registration tried once more; a
    // second refusal with a fresh one is the failure it says.
    let mut refreshed_after_refusal = false;
    loop {
        if next_daemon_auth_refresh.is_some_and(|deadline| std::time::SystemTime::now() >= deadline)
        {
            match resolve_local_daemon_auth_token_for_refresh().await {
                Ok(Some(token)) => {
                    relay.update_auth_token(token)?;
                    next_daemon_auth_refresh = Some(
                        std::time::SystemTime::now()
                            + Duration::from_secs(AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS),
                    );
                }
                Ok(None) => {
                    next_daemon_auth_refresh = None;
                }
                Err(err) => {
                    let detail = format!(
                        "{label} initial relay registration could not refresh its run credential: {err}"
                    );
                    write_current_run_error_status("relay_auth_refresh_retrying", false, &err);
                    daemon_warn!("{detail}");
                    next_daemon_auth_refresh = Some(
                        std::time::SystemTime::now()
                            + Duration::from_secs(DAEMON_AUTH_REFRESH_RETRY_SECS),
                    );
                }
            }
        }

        match relay.register().await {
            Ok(registered) => return Ok(registered),
            Err(err)
                if refresh_daemon_auth
                    && !refreshed_after_refusal
                    && is_refused_run_credential(&err) =>
            {
                refreshed_after_refusal = true;
                daemon_warn!("{label} run credential was refused ({err}); refreshing it");
                next_daemon_auth_refresh = Some(std::time::SystemTime::now());
            }
            Err(err)
                if is_retryable_initial_register_error(&err)
                    || is_bounded_retryable_session_register_error(&err, attempt) =>
            {
                attempt = attempt.saturating_add(1);
                write_current_run_error_status("relay_register_retrying", false, &err);
                wait_long_lived_register_retry(
                    &mut backoff,
                    attempt,
                    &format!("{label} relay registration failed ({err})"),
                    true,
                )
                .await;
            }
            Err(err) => return Err(err),
        }
    }
}

async fn register_long_lived_machine_daemon(
    connection: &mut MachineDaemonConnectionClient,
) -> error::Result<SerializedMachineDaemon> {
    let mut attempt: u32 = 0;
    let mut backoff = long_lived_register_backoff();

    loop {
        match connection.register().await {
            Ok(daemon) => return Ok(daemon),
            Err(err) if is_retryable_initial_register_error(&err) => {
                attempt = attempt.saturating_add(1);
                wait_long_lived_register_retry(
                    &mut backoff,
                    attempt,
                    &format!("machine daemon connection failed ({err})"),
                    false,
                )
                .await;
            }
            Err(err) => return Err(err),
        }
    }
}

fn operation_retryable_or(err: &CliError, fallback: impl FnOnce(&CliError, &str) -> bool) -> bool {
    if let Some(failure) = err.operation_failure() {
        return failure.retryable;
    }
    fallback(err, &err.to_string().to_ascii_lowercase())
}

/// The Hub refused the run credential itself, as when it expired while the
/// computer slept: a fresh one from the daemon may be accepted.
fn is_refused_run_credential(err: &CliError) -> bool {
    err.operation_failure()
        .is_some_and(|failure| failure.code == "agent_run_credential_invalid")
}

fn is_retryable_initial_register_error(err: &CliError) -> bool {
    operation_retryable_or(err, |err, message| {
        err.is_transient()
            || matches!(err, CliError::RelayTransient(_) | CliError::Request(_))
            || [
                "error sending request",
                "websocket handshake failed",
                "websocket handshake timed out",
                "websocket write failed",
                "websocket write timed out",
                "read error:",
                "connection closed before registration",
                "timed out waiting for registration response",
            ]
            .iter()
            .any(|needle| message.contains(needle))
    })
}

const INITIAL_REGISTER_GENERIC_SESSION_RETRY_LIMIT: u32 = 6;

fn is_bounded_retryable_session_register_error(err: &CliError, attempt: u32) -> bool {
    attempt < INITIAL_REGISTER_GENERIC_SESSION_RETRY_LIMIT
        && err.operation_failure().is_none()
        && err
            .to_string()
            .to_ascii_lowercase()
            .contains("agent session request could not be completed")
}

async fn join_long_lived_initial_channel(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    channel_id: String,
    history_limit: u32,
) -> error::Result<()> {
    let mut attempt: u32 = 0;
    let mut backoff = long_lived_register_backoff();

    loop {
        match relay.join_channel(channel_id.clone(), history_limit).await {
            Ok(()) => {
                daemon_ok!("Joined channel {}", channel_id.dimmed());
                return Ok(());
            }
            Err(err) if is_retryable_relay_operation_error(&err) => {
                attempt = attempt.saturating_add(1);
                write_current_run_error_status("channel_join_retrying", false, &err);
                let delay = backoff.next_delay();
                let sleep_ms = u64::try_from(delay.as_millis()).unwrap_or(u64::MAX);
                write_current_connection_retry(attempt, sleep_ms);
                daemon_warn!(
                    "initial channel join failed ({err}); retrying when the relay is back, \
                     within {}ms (attempt {})",
                    sleep_ms,
                    attempt
                );
                wait_for_relay_or_delay(|| relay.is_connected(), delay).await;
            }
            Err(err) => return Err(err),
        }
    }
}

/// How often a join waiting on the relay looks at its connection.
const RELAY_RECONNECT_POLL: Duration = Duration::from_millis(25);

/// Wait before retrying an operation the relay dropped. The failure usually
/// is the connection going away, and a retry sent before the client has
/// reconnected and re-registered only fails again and spends the next, longer
/// backoff (a first join lost 6.35s to three of them). So once the relay is
/// seen down, the wait ends the moment it is back (`connected` is true only
/// after re-registration), and lasts until then, bounded by the backoff
/// ceiling. A relay that stays up throughout is waited on for `delay` as
/// before.
async fn wait_for_relay_or_delay(connected: impl Fn() -> bool, delay: Duration) {
    let started = tokio::time::Instant::now();
    let mut seen_down = false;
    loop {
        let up = connected();
        if up && seen_down {
            return;
        }
        seen_down |= !up;
        let waited = started.elapsed();
        if (up && waited >= delay) || waited >= LONG_LIVED_REGISTER_RETRY_MAX.max(delay) {
            return;
        }
        tokio::time::sleep(RELAY_RECONNECT_POLL).await;
    }
}

fn is_retryable_relay_operation_error(err: &CliError) -> bool {
    operation_retryable_or(err, |err, message| {
        matches!(err, CliError::RelayTransient(_))
            || message.contains("response channel closed")
            || message.contains("response timed out")
    })
}

fn long_lived_register_backoff() -> xmatrix_cli_core::backoff::Backoff {
    xmatrix_cli_core::backoff::Backoff::new(
        LONG_LIVED_REGISTER_RETRY_BASE,
        LONG_LIVED_REGISTER_RETRY_MAX,
    )
}

async fn wait_long_lived_register_retry(
    backoff: &mut xmatrix_cli_core::backoff::Backoff,
    attempt: u32,
    failure: &str,
    record_connection_retry: bool,
) {
    let delay = backoff.next_delay();
    let sleep_ms = u64::try_from(delay.as_millis()).unwrap_or(u64::MAX);
    if record_connection_retry {
        write_current_connection_retry(attempt, sleep_ms);
    }
    daemon_warn!(
        "{failure}; retrying in {}ms (attempt {})",
        sleep_ms,
        attempt
    );
    tokio::time::sleep(delay).await;
}

fn current_time_millis() -> Option<u64> {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .ok()
        .map(|duration| duration.as_millis() as u64)
}

/// One connection of the daemon. Its own session (exchanged for it) ends with
/// it, including when the supervisor must wait for the owner to name this
/// Machine. A retry exchanges a fresh session.
async fn cmd_daemon_connected(
    hub_url: &str,
    token_override: Option<&str>,
    supervisor_control: Option<&mut SupervisorControlSession>,
    activation: Option<MachineDaemonActivationConnect>,
    tracker: &DaemonStateTracker,
    shutdown: &mut tokio::sync::watch::Receiver<bool>,
) -> error::Result<DaemonRuntimeExit> {
    let token_override = token_override.map(str::to_string);
    let daemon_session = resolve_daemon_session_state(hub_url, token_override.as_deref()).await?;
    let result = run_daemon_connection(
        hub_url,
        token_override,
        supervisor_control,
        activation,
        tracker,
        shutdown,
        daemon_session.clone(),
    )
    .await;
    if let Some(state) = daemon_session.as_ref() {
        let ended = state.read().await.session.clone();
        end_daemon_session(ended).await;
    }
    result
}

/// Everything this daemon can do, sent once on connect.
pub(crate) const DAEMON_CAPABILITIES: &[&str] = &[
    "agent:spawn_in_workspace",
    "pty:headless",
    "machine_command_admission_ack_v1",
    xmatrix_cli_core::machine_daemon_connection::MACHINE_SPAWN_INLINE_AUTH_CAPABILITY,
    xmatrix_cli_core::machine_daemon_connection::MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY,
    xmatrix_cli_core::machine_daemon_connection::MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY,
    "machine_run_snapshot_causal_v1",
    "machine_routing_model_v1",
    "machine_routing_effort_v1",
    "machine_routing_parameters_v1",
    "registration_launch_v1",
    "registration_launch_v2",
    "registration_launch_v3",
    "registration_model_default_v1",
    "registration_optional_model_v1",
    "registration_default_effort_v1",
    "registration_native_model_v1",
    "registration_access_ask_v1",
    "registration_access_ask_codex_v1",
    "registration_managed_v1",
    "run_repo_checkout_v1",
    "managed_repo_launch_v1",
    "reply_recovery_v1",
    "machine_quota_probe_v2",
    "machine_harness_inventory_v1",
    "machine_harness_action_v1",
    "machine_text_task_v1",
    "machine_text_task_extended_v1",
    "machine_text_task_v2",
    "machine_sleep_agent_v1",
    "machine_harness_cursor_launcher_v1",
    "machine_harness_uninstall_v1",
    "machine_harness_release_v1",
    "machine_harness_login_v1",
    "machine_harness_login_account_v1",
    "machine_harness_login_start_cancel_v1",
    "machine_harness_logout_v1",
    "machine_harness_check_v1",
    "machine_harness_quota_access_v1",
    "machine_harness_quota_reset_v1",
    "machine_handoff_p2p_v1",
    "machine_worktree_action_v1",
    "machine_log_excerpt_v1",
    "machine_codex_voice_v1",
    "bootstrap_prompt_texts_v1",
    xmatrix_cli_core::hub_harness_registry::CAPABILITY,
    xmatrix_cli_core::machine_daemon_connection::MACHINE_WARM_STANDBY_CAPABILITY,
];

fn build_daemon_connect_metadata(
    machine_id: &str,
    parent_machine_id: Option<String>,
    daemon_capabilities: &[String],
) -> serde_json::Value {
    let mut metadata = serde_json::json!({
        "kind": "daemon",
        "xmatrixDaemonVersion": xmatrix_cli_core::version::current(),
        "xmatrixCliVersion": xmatrix_cli_core::version::current(),
        "machineId": machine_id,
        "hostname": observed_hostname(),
        "capabilities": daemon_capabilities,
    });
    for (key, value) in [
        (
            "platform",
            runtime_daemon_harness_action::daemon_platform().map(str::to_string),
        ),
        (
            "daemonServiceManager",
            xmatrix_cli_update::recorded_daemon_service_manager(),
        ),
        ("parentMachineId", parent_machine_id),
        (
            "xmatrixAppVersion",
            xmatrix_cli_core::run_env::var("XMATRIX_APP_VERSION")
                .ok()
                .filter(|v| !v.trim().is_empty()),
        ),
    ] {
        if let Some(value) = value {
            metadata[key] = serde_json::json!(value);
        }
    }
    if let Some(watchdog) = xmatrix_cli_update::recorded_daemon_watchdog() {
        metadata["watchdog"] = serde_json::json!(watchdog);
    }
    metadata
}

async fn execute_admitted_daemon_command(
    context: DeferredDaemonCommandContext,
    broker: Option<DaemonRequestBroker>,
    run_registry: DaemonRunRegistry,
    command: MachineDaemonCommand,
) -> Option<MachineDaemonReport> {
    match command {
        MachineDaemonCommand::MachineRecoverReply { .. } => {
            runtime_reply_recovery::execute(broker.as_ref(), command)
                .await
                .ok()
        }
        MachineDaemonCommand::MachineRequestResolve {
            request_id,
            daemon_request_id,
            relay_lease,
            ..
        } => Some(MachineDaemonReport::MachineRequestResolveResult {
            request_id,
            daemon_request_id,
            machine_id: broker.as_ref().and_then(|b| b.machine_id.clone()),
            host_id: None,
            ok: false,
            status: None,
            error: Some("This xMatrix daemon no longer runs approved host commands".to_string()),
            relay_lease,
        }),
        MachineDaemonCommand::MachineWorktreeCleanup {
            request_id,
            workspace,
            channel_id,
            scope_channel_id,
            worktree_path,
            relay_lease,
            ..
        } => {
            let result = match (
                std::fs::canonicalize(&worktree_path),
                std::fs::canonicalize(run_worktree::run_worktrees_root()),
            ) {
                (Ok(path), Ok(managed_root)) if path.starts_with(&managed_root) => {
                    run_worktree::reclaim_run_worktree(&path, true).await
                }
                _ => Err("cleanup target is outside the managed Run worktree root".into()),
            };
            let (ok, removed, needs_cleanup, error) = match result {
                Ok(needs_snapshot) => (true, Some(true), Some(needs_snapshot), None),
                Err(error) => (false, Some(false), Some(true), Some(error)),
            };
            Some(MachineDaemonReport::MachineWorktreeCleanupResult {
                request_id,
                workspace,
                channel_id,
                scope_channel_id: Some(scope_channel_id),
                ok,
                removed,
                needs_cleanup,
                error,
                relay_lease,
            })
        }
        MachineDaemonCommand::MachineQuotaProbe {
            request_id,
            probe,
            relay_lease,
        } => Some(
            runtime_daemon_quota_probe::execute_machine_quota_probe(request_id, probe, relay_lease)
                .await,
        ),
        MachineDaemonCommand::MachineHarnessAction {
            request_id,
            preset_id,
            action,
            code,
            relay_lease,
        } => {
            let _in_flight = runtime_daemon_harness_action::claim_request(&request_id)?;
            let _heartbeat = hold_owner_action_lease(
                &context,
                &request_id,
                relay_lease.as_ref(),
                "harness action",
            )
            .await?;
            use machine_daemon_connection::HarnessAction;
            let result = match action {
                HarnessAction::LoginStart
                | HarnessAction::LoginStartAccount
                | HarnessAction::LoginFinish
                | HarnessAction::LoginCancel
                | HarnessAction::Logout => {
                    crate::runtime_daemon_harness_login::execute(
                        &preset_id,
                        action,
                        code.as_deref(),
                    )
                    .await
                }
                HarnessAction::Release => {
                    let busy = harness_has_live_run(&run_registry, &preset_id).await;
                    runtime_daemon_harness_action::release(&preset_id, busy).await
                }
                HarnessAction::QuotaReset => {
                    runtime_daemon_harness_action::execute_quota_reset(&preset_id, &request_id)
                        .await
                }
                HarnessAction::Refresh
                | HarnessAction::Check
                | HarnessAction::QuotaAccessOn
                | HarnessAction::QuotaAccessOff => {
                    runtime_daemon_harness_action::execute(&preset_id, action).await
                }
                _ => match runtime_daemon_harness_action::begin_request_once(&request_id) {
                    Ok(()) => runtime_daemon_harness_action::execute(&preset_id, action).await,
                    Err(reason) => {
                        runtime_daemon_harness_action::refused_request(&preset_id, action, &reason)
                    }
                },
            };
            if let Some(inventory) = result.inventory.clone() {
                if let Err(error) = context.relay.report_harness_inventory(inventory) {
                    eprintln!("Harness inventory report deferred: {error}");
                }
            } else if let Some(item) = result.item.clone()
                && let Err(error) = context.relay.record_harness_inventory_item(item)
            {
                eprintln!("Harness inventory cache update skipped: {error}");
            }
            Some(MachineDaemonReport::MachineHarnessActionResult {
                request_id,
                result,
                relay_lease,
            })
        }
        MachineDaemonCommand::MachineTextTask {
            request_id,
            preset_id,
            instruction,
            input,
            model,
            effort,
            relay_lease,
        } => {
            let _in_flight = runtime_daemon_harness_action::claim_request(&request_id)?;
            let _heartbeat =
                hold_owner_action_lease(&context, &request_id, relay_lease.as_ref(), "text task")
                    .await?;
            let result = crate::runtime_daemon_text_task::execute(
                &request_id,
                &preset_id,
                &instruction,
                &input,
                model.as_deref(),
                effort.as_deref(),
            )
            .await;
            Some(MachineDaemonReport::MachineTextTaskResult {
                request_id,
                result,
                relay_lease,
            })
        }
        MachineDaemonCommand::MachineSleepAgent {
            request_id,
            run_id,
            execution_key,
            instance_id,
            idle_for_millis,
            relay_lease,
        } => {
            let declined = crate::sleep_daemon_child_on_hub_word(
                &run_registry,
                &run_id,
                &execution_key,
                &instance_id,
                std::time::Duration::from_millis(idle_for_millis),
            )
            .await
            .err();
            Some(MachineDaemonReport::MachineSleepResult {
                request_id,
                run_id,
                execution_key,
                instance_id,
                slept: declined.is_none(),
                reason: declined.map(str::to_string),
                relay_lease,
            })
        }
        MachineDaemonCommand::MachineLogExcerpt {
            request_id,
            relay_lease,
        } => {
            let result = crate::runtime_daemon_log_excerpt::read_redacted_daemon_log().await;
            Some(MachineDaemonReport::MachineLogExcerptResult {
                request_id,
                result,
                relay_lease,
            })
        }
        MachineDaemonCommand::MachineCodexVoice {
            request_id,
            session_id,
            action,
            sdp_offer,
            voice,
            instructions,
            brain_instructions,
            initial_items,
            dynamic_tools,
            role,
            text,
            call_id,
            success,
            after_seq,
            wait_ms,
            relay_lease,
        } => {
            let result = crate::runtime_daemon_codex_voice::execute(
                crate::runtime_daemon_codex_voice::CodexVoiceExecuteInput {
                    session_id,
                    action,
                    sdp_offer,
                    voice,
                    instructions,
                    brain_instructions,
                    initial_items,
                    dynamic_tools,
                    role,
                    text,
                    call_id,
                    success,
                    after_seq,
                    wait_ms,
                },
            )
            .await;
            Some(MachineDaemonReport::MachineCodexVoiceResult {
                request_id,
                result,
                relay_lease,
            })
        }
        MachineDaemonCommand::MachineWorktreeAction {
            request_id,
            action,
            paths,
            relay_lease,
        } => {
            let _heartbeat = hold_owner_action_lease(
                &context,
                &request_id,
                relay_lease.as_ref(),
                "worktree action",
            )
            .await?;
            use machine_daemon_connection::WorktreeAction;
            use xmatrix_repo_pool::machine_worktree_actions::{
                WorktreeActionKind, execute_worktree_action,
            };
            let kind = match action {
                WorktreeAction::List => WorktreeActionKind::List,
                WorktreeAction::Reclaim => WorktreeActionKind::Reclaim,
                WorktreeAction::AutoReclaimOn => WorktreeActionKind::AutoReclaimOn,
                WorktreeAction::AutoReclaimOff => WorktreeActionKind::AutoReclaimOff,
            };
            let live_cwds = live_registry_cwds(&run_registry).await;
            let result =
                execute_worktree_action(kind, paths.as_deref().unwrap_or_default(), &live_cwds)
                    .await;
            Some(MachineDaemonReport::MachineWorktreeActionResult {
                request_id,
                result,
                relay_lease,
            })
        }
        MachineDaemonCommand::MachineSpawnAgent { .. }
        | MachineDaemonCommand::MachineStopAgent { .. } => None,
    }
}

#[allow(clippy::too_many_arguments)]
async fn run_daemon_connection(
    hub_url: &str,
    token_override: Option<String>,
    mut supervisor_control: Option<&mut SupervisorControlSession>,
    activation: Option<MachineDaemonActivationConnect>,
    tracker: &DaemonStateTracker,
    shutdown: &mut tokio::sync::watch::Receiver<bool>,
    daemon_session: Option<DaemonSessionState>,
) -> error::Result<DaemonRuntimeExit> {
    let token =
        current_daemon_access_token(token_override.as_deref(), daemon_session.as_ref()).await?;
    let owner_user_id = match daemon_session.as_ref() {
        Some(state) => state.read().await.session.user.id.clone(),
        None => config::load_session_for_hub(hub_url)
            .await
            .map(|session| session.user.id)
            .ok_or_else(|| {
                CliError::Auth(
                    "The daemon needs a login to identify its Machine. Run: xmatrix login".into(),
                )
            })?,
    };
    let relay_url =
        machine_daemon_connection::derive_connection_url_for_owner(hub_url, &owner_user_id);
    let machine_identity = config::machine_identity_for_owner(&owner_user_id).await?;
    let machine_id = machine_identity.machine_id.clone();
    let host_id = observed_hostname();
    let daemon_name = build_daemon_name(&host_id);
    let cli_release_capability =
        (!daemon_self_update_disabled()).then_some(CLI_RELEASE_NOTICE_CAPABILITY);
    let daemon_capabilities: Vec<String> = DAEMON_CAPABILITIES
        .iter()
        .copied()
        .chain(cli_release_capability)
        .chain(Some(CLI_UPDATE_CHECK_CAPABILITY))
        .map(str::to_string)
        .collect();
    let metadata = build_daemon_connect_metadata(
        &machine_id,
        machine_identity.parent_machine_id,
        &daemon_capabilities,
    );

    let mut relay = MachineDaemonConnectionClient::new(
        relay_url,
        token.clone(),
        daemon_name,
        machine_id.clone(),
        host_id.clone(),
        Some(metadata),
        daemon_capabilities.clone(),
    );
    if let Some(activation) = activation.clone() {
        relay.set_activation(activation);
    }
    let starting = |detail: &str| -> error::Result<()> {
        tracker.set_state(DaemonLifecycleState::Starting, Some(detail.into()))
    };
    starting("Checking the Machine name and requesting enrollment")?;
    // A daemon restart must interrupt even the very first enrollment. The
    // client owns the pending dial and cmd_daemon_connected ends the session.
    tokio::select! {
        biased;
        _ = shutdown.wait_for(|stop| *stop) => return Ok(DaemonRuntimeExit::LocalShutdown),
        registered = register_long_lived_machine_daemon(&mut relay) => { registered?; }
    }
    starting("Machine enrolled. Waiting for the Hub to confirm the connection")?;
    let _sleep_guard = MacosSleepGuard::acquire("xMatrix daemon");

    let mut event_rx = relay.event_rx.take().unwrap();
    let relay = Arc::new(relay);
    let command_results =
        DaemonCommandResults::new(config::config_dir().join("daemon-command-results"));
    remove_retired_command_effect_journal();
    crate::runtime_machine_network::configure(hub_url.to_string());
    let run_registry: DaemonRunRegistry = Arc::new(AsyncMutex::new(HashMap::new()));
    let handoff_p2p = runtime_handoff_p2p::HandoffTransferServer::new();
    let auth_broker =
        spawn_daemon_auth_broker(hub_url.to_string(), daemon_session.clone(), relay.clone())
            .await?;
    let request_broker = spawn_daemon_request_broker(
        hub_url.to_string(),
        Some(machine_id.clone()),
        auth_broker.as_ref(),
        run_registry.clone(),
        relay.clone(),
    )
    .await?;
    let spawn_inflight: DaemonSpawnInflight = Arc::new(AsyncMutex::new(HashSet::new()));
    let in_flight_commands: Arc<std::sync::Mutex<HashSet<String>>> =
        Arc::new(std::sync::Mutex::new(HashSet::new()));
    // Spawn commands between receipt and a started (or refused) process. A
    // self-update handoff waits for these, so a summon is not dropped halfway.
    let spawn_commands_in_flight = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    rehydrate_daemon_run_registry(&run_registry, auth_broker.as_ref(), request_broker.as_ref())
        .await;
    #[cfg_attr(
        not(windows),
        expect(
            clippy::needless_option_as_deref,
            reason = "the Windows self-update handoff uses supervisor_control after activation"
        )
    )]
    let activation_control = supervisor_control.as_deref_mut();
    complete_daemon_activation(
        &relay,
        &run_registry,
        request_broker.as_ref(),
        activation_control,
        activation.as_ref(),
    )
    .await?;
    let daemon_auth_refresh_requested = Arc::new(tokio::sync::Notify::new());
    set_standby_status_relay(Some(relay.clone()));
    let _daemon_auth_refresh_handle = spawn_daemon_auth_refresh_task(
        relay.clone(),
        daemon_session.clone(),
        daemon_auth_refresh_requested.clone(),
    );
    let _run_handoff_handle = spawn_daemon_run_handoff_task(run_registry.clone());
    // The Hub's CLI release notices wake the self-update task.
    let cli_release_notices = Arc::new(tokio::sync::Notify::new());
    let cli_update_gate = DaemonCliUpdateGate::default();
    let mut self_update_rx = spawn_daemon_self_update_task(
        hub_url.to_string(),
        token_override.clone(),
        run_registry.clone(),
        relay.clone(),
        tracker.clone(),
        cli_release_notices.clone(),
        cli_update_gate.clone(),
    );
    remove_idle_management_workspaces(&run_registry).await;
    let _execution_reporter =
        runtime_execution_outbox::spawn_reporter(hub_url.to_string(), relay.clone());
    let _child_monitor_handle = spawn_daemon_child_monitor(
        run_registry.clone(),
        relay.clone(),
        auth_broker.clone(),
        request_broker.clone(),
    );
    let spawn_runtime = DaemonSpawnRuntime {
        hub_url: hub_url.to_string(),
        token_override: token_override.clone(),
        daemon_session: daemon_session.clone(),
        auth_broker: auth_broker.clone(),
        request_broker: request_broker.clone(),
        machine_id: machine_id.clone(),
        host_id: host_id.clone(),
        run_registry: run_registry.clone(),
        spawn_inflight: spawn_inflight.clone(),
        relay: relay.clone(),
        command_results: command_results.clone(),
        handoff_p2p: handoff_p2p.clone(),
    };
    let _spawn_intent_poll_handle = spawn_daemon_spawn_intent_poll_task(spawn_runtime.clone());
    if let Err(err) = persist_daemon_ready_state(tracker) {
        daemon_warn!("failed to publish daemon ready state: {err}");
    }
    let run_report_maintenance_active = Arc::new(AtomicBool::new(false));
    // A probe completed after the connect frame was sent but before the
    // handshake was acknowledged would be cached until the next reconnect.
    // Start one periodic task on the first live connection.
    let mut inventory_report = None;
    let mut control_offline_since: Option<tokio::time::Instant> = None;
    let exit = loop {
        tokio::select! {
            changed = shutdown.changed() => {
                if changed.is_err() || *shutdown.borrow() {
                    relay.disconnect();
                    break DaemonRuntimeExit::LocalShutdown;
                }
            }
            _ = control_offline_deadline(control_offline_since) => {
                let minutes = CONTROL_OFFLINE_RUNTIME_RESTART.as_secs() / 60;
                daemon_warn!("daemon control connection stayed offline for {minutes} minutes; restarting this profile runtime"
                );
                relay.disconnect();
                return Err(CliError::RelayTransient(format!(
                    "Machine Daemon control connection stayed offline for {minutes} minutes"
                )));
            }
            event = event_rx.recv() => {
                let Some(event) = event else {
                    return Err(CliError::Launch(
                        "Daemon ProfileRuntime event channel closed unexpectedly".into(),
                    ));
                };
                let command_dispatch = if let MachineDaemonConnectionEvent::Command(command) = &event {
                    match dispatch_daemon_command(&command_results, command) {
                        // Admission is a Hub round trip that must finish
                        // inside the pushed command's lease. Every command
                        // arm below awaits it on its own task, so this
                        // socket loop never queues a batch (a `/kill all`
                        // is one stop per Instance) behind one slow
                        // acknowledgement until the later leases expire.
                        Ok(CommandResultDispatch::Execute(control_id)) => {
                            let Some(guard) =
                                InFlightDaemonCommand::try_enter(&in_flight_commands, control_id.clone())
                            else {
                                continue;
                            };
                            Some((control_id, guard))
                        }
                        Ok(CommandResultDispatch::Replay { control_id, report }) => {
                            if let Err(error) =
                                send_command_result(&command_results, &control_id, &relay, report)
                            {
                                daemon_warn!("failed to replay unconfirmed daemon command result: {error}");
                            }
                            continue;
                        }
                        Err(error) => {
                            daemon_warn!("daemon command has no control ID: {error}");
                            continue;
                        }
                    }
                } else {
                    None
                };
                match event {
                    MachineDaemonConnectionEvent::Command(command @ MachineDaemonCommand::MachineSpawnAgent { .. }) => {
                        let runtime = spawn_runtime.clone();
                        let (control_id, command_guard) =
                            command_dispatch.expect("command has a control ID");
                        let in_flight = SpawnCommandInFlight::enter(&spawn_commands_in_flight);
                        config::spawn_daemon_task(async move {
                            let _command_guard = command_guard;
                            let _in_flight = in_flight;
                            let DaemonSpawnRuntime { hub_url, relay, command_results, .. } = &runtime;
                            let admission =
                                admit_daemon_spawn_command(hub_url, relay, None, &command).await;
                            let Some(intent) = DaemonSpawnRequest::from_command(command) else {
                                return;
                            };
                            let initial_agent_token = match admission {
                                Ok(DaemonSpawnAdmission::Authorized(token)) => {
                                    (!token.is_empty()).then_some(token)
                                }
                                Ok(DaemonSpawnAdmission::Rejected(error)) => {
                                    let report = daemon_spawn_result_message(
                                        false, None, None, Some(error), None, &intent,
                                    );
                                    if let Err(report_error) = send_command_result(
                                        command_results, &control_id, relay, report,
                                    ) {
                                        daemon_warn!("failed to report terminal daemon admission: {report_error}"
                                        );
                                    }
                                    return;
                                }
                                Err(error) => {
                                    daemon_warn!("failed to admit daemon spawn command: {error}"
                                    );
                                    return;
                                }
                            };
                            if let Some((label, report)) = execute_claimed_or_deduped_daemon_spawn(
                                &runtime,
                                &intent,
                                initial_agent_token,
                                DaemonSpawnDelivery::Socket,
                                true,
                            )
                            .await
                                && let Err(err) = send_command_result(
                                    command_results,
                                    &control_id,
                                    relay,
                                    report,
                                )
                            {
                                daemon_warn!("failed to {label}; keeping daemon online: {err}"
                                );
                            }
                        });
                    }
                    MachineDaemonConnectionEvent::Command(command @ MachineDaemonCommand::MachineStopAgent { .. }) => {
                        let hub_url = hub_url.to_string();
                        let relay = relay.clone();
                        let run_registry = run_registry.clone();
                        let command_results = command_results.clone();
                        let handoff_p2p = handoff_p2p.clone();
                        let own_machine_id = machine_id.clone();
                        let (control_id, command_guard) =
                            command_dispatch.expect("command has a control ID");
                        config::spawn_daemon_task(async move {
                            let _command_guard = command_guard;
                            let Some(request) = DaemonStopRequest::from_command(command.clone()) else {
                                return;
                            };
                            let audited_run = request.run_id.as_deref().unwrap_or("unknown").to_string();
                            let export_source = request.export_source(&run_registry).await;
                            let stop = || request.stop(&run_registry);
                            // A stop asks a local process to die and is
                            // idempotent: a redelivered stop answers
                            // `already_absent`. The kill therefore never waits
                            // for admission; the two run together. Abandon
                            // also returns the repo pool slot to Authority,
                            // which needs a live lease, so it admits first.
                            let abandon = daemon_worktree_disposition(request.worktree_disposition.as_ref())
                                == MachineWorktreeDisposition::Abandon;
                            let (admission, result) = if abandon {
                                let admission =
                                    admit_deferred_daemon_command(&hub_url, &relay, &command).await;
                                if admission.is_err() {
                                    (admission, None)
                                } else {
                                    (admission, Some(stop().await))
                                }
                            } else {
                                let (admission, result) = tokio::join!(
                                    admit_deferred_daemon_command(&hub_url, &relay, &command),
                                    stop()
                                );
                                (admission, Some(result))
                            };
                            if let Err(error) = admission {
                                // The registry audit is where a stop that never
                                // reached Authority must be visible; stderr
                                // alone hid this for hours. Hub re-leases the
                                // command and its redelivery reports the result.
                                append_daemon_registry_audit(&format!(
                                    "stop_admission_failed run={audited_run} pid={:?} error={error} outcome={}",
                                    request.pid,
                                    match &result {
                                        None => "not_attempted".to_string(),
                                        Some(Ok((_, cleanup_reason))) => cleanup_reason.to_string(),
                                        Some(Err(error)) => format!("error:{error}"),
                                    }
                                ));
                                return;
                            }
                            let Some(result) = result else {
                                return;
                            };
                            // Resolve retained disk authority only after the stop:
                            // never hold the pool lock while awaiting registry work.
                            let report = finalize_daemon_stop_report(
                                request,
                                result,
                                export_source,
                                &handoff_p2p,
                                &own_machine_id,
                            )
                            .await;
                            if let Err(err) = send_command_result(
                                &command_results,
                                &control_id,
                                &relay,
                                report,
                            ) {
                                daemon_warn!("failed to send daemon stop result; keeping daemon online: {err}"
                                );
                            }
                        });
                    }
                    MachineDaemonConnectionEvent::Command(command) => {
                        let Some((control_id, command_guard)) = command_dispatch else { continue; };
                        let failure_label = match &command {
                            MachineDaemonCommand::MachineRecoverReply { .. } => "send reply recovery result",
                            MachineDaemonCommand::MachineRequestResolve { .. } => {
                                if request_broker.is_none() { continue; }
                                "send daemon request resolve result"
                            }
                            MachineDaemonCommand::MachineWorktreeCleanup { .. } => "report worktree cleanup",
                            MachineDaemonCommand::MachineQuotaProbe { .. } => "report quota probe result",
                            MachineDaemonCommand::MachineHarnessAction { .. } => "report harness action result",
                            MachineDaemonCommand::MachineTextTask { .. } => "report text task result",
                            MachineDaemonCommand::MachineSleepAgent { .. } => "report sleep result",
                            MachineDaemonCommand::MachineLogExcerpt { .. } => "report log excerpt",
                            MachineDaemonCommand::MachineCodexVoice { .. } => "report codex voice result",
                            MachineDaemonCommand::MachineWorktreeAction { .. } => "report worktree action result",
                            MachineDaemonCommand::MachineSpawnAgent { .. }
                            | MachineDaemonCommand::MachineStopAgent { .. } => continue,
                        };
                        let broker = request_broker.clone();
                        let run_registry = run_registry.clone();
                        spawn_admitted_daemon_command(
                            hub_url,
                            &relay,
                            &command_results,
                            control_id,
                            command_guard,
                            command,
                            failure_label,
                            move |context, command| {
                                execute_admitted_daemon_command(context, broker, run_registry, command)
                            },
                        );
                    }
                    MachineDaemonConnectionEvent::Disconnected { reason } => {
                        if daemon_enrollment_auth_rejected(&reason) {
                            daemon_auth_refresh_requested.notify_one();
                        }
                        daemon_warn!("daemon disconnected: {reason}");
                        control_offline_since.get_or_insert_with(tokio::time::Instant::now);
                        tracker.set_state(
                            DaemonLifecycleState::Reconnecting,
                            Some(bounded_daemon_status_detail(&reason)),
                        )?;
                        persist_daemon_ready_state(tracker)?;
                    }
                    MachineDaemonConnectionEvent::Connected { daemon, epoch } => {
                        // Broker startup may have outlived the first socket.
                        if relay.connection_epoch() != Some(epoch) {
                            continue;
                        }
                        control_offline_since = None;
                        daemon_ok!("xMatrix daemon online as {} ({})",
                            daemon.name,
                            daemon.id.dimmed()
                        );
                        inventory_report.get_or_insert_with(||
                            runtime_daemon_harness_inventory::spawn_inventory_report(relay.clone()));
                        tracker.set_state(DaemonLifecycleState::Ready, None)?;
                        persist_daemon_ready_state(tracker)?;
                        if let Err(error) = replay_unconfirmed_command_results(
                            &command_results,
                            &relay,
                        ) {
                            daemon_warn!("failed to replay unconfirmed daemon command results: {error}"
                            );
                        }
                        // Reconnect must return to the command loop immediately:
                        // one stale terminal report can wait 30 seconds for Hub,
                        // longer than the short admission lease on a new command.
                        // Keep recovery best-effort and single-flight so repeated
                        // reconnects cannot multiply the backlog.
                        spawn_daemon_run_report_maintenance(
                            run_registry.clone(),
                            relay.clone(),
                            auth_broker.clone(),
                            request_broker.clone(),
                            run_report_maintenance_active.clone(),
                        );
                    }
                    MachineDaemonConnectionEvent::ShutdownRequested { reason } => {
                        let detail = reason
                            .clone()
                            .unwrap_or_else(|| "stopped from xMatrix".to_string());
                        daemon_info!("daemon shutdown requested: {}",
                            detail
                        );
                        relay.disconnect();
                        break DaemonRuntimeExit::HubShutdown(reason);
                    }
                    MachineDaemonConnectionEvent::Error { message, correlation, terminal_request_id } => {
                        if let Some(control_id) = terminal_request_id {
                            command_results.drop_if_quota_probe(&control_id);
                        }
                        match correlation {
                            Some(correlation) => daemon_warn!("daemon control message rejected: {message} ({correlation})"
                            ),
                            None => daemon_warn!("daemon control message rejected: {message}"),
                        }
                    }
                    MachineDaemonConnectionEvent::RequestNoticeDelivery { .. } => {}
                    MachineDaemonConnectionEvent::CliUpdateCheck { request_id } => {
                        daemon_info!("xMatrix asked for a CLI update check ({request_id}); checking"
                        );
                        cli_update_gate.request(&cli_release_notices, &relay);
                    }
                    MachineDaemonConnectionEvent::WarmStandby(cmd) => {
                        let hub_url = hub_url.to_string();
                        let auth_url = auth_broker.as_ref().map(|broker| broker.url.clone());
                        let req_url = request_broker.as_ref().map(|broker| broker.url.clone());
                        config::spawn_daemon_task(async move {
                            if let Err(error) = warm_standby_from_hub(
                                &hub_url,
                                &cmd,
                                auth_url.as_deref(),
                                req_url.as_deref(),
                            ) {
                                daemon_warn!("standby warm request {} skipped: {error}",
                                    cmd.request_id
                                );
                            }
                        });
                    }
                    MachineDaemonConnectionEvent::HandoffRelay {
                        transfer_id,
                        pipe_path,
                        pipe_token,
                    } => {
                        let handoff_p2p = handoff_p2p.clone();
                        let hub_url = hub_url.to_string();
                        config::spawn_daemon_task(async move {
                            if let Err(error) = handoff_p2p
                                .serve_via_relay(&hub_url, &transfer_id, &pipe_path, &pipe_token)
                                .await
                            {
                                daemon_warn!("E2EE handoff relay transfer {transfer_id} failed: {error}"
                                );
                            }
                        });
                    }
                    MachineDaemonConnectionEvent::CliRelease { channel, version } => {
                        if cli_release_notice_applies(
                            &channel,
                            &version,
                            xmatrix_cli_core::version::current(),
                        ) {
                            daemon_info!("Hub announced xMatrix CLI {version} on the {channel} channel; updating"
                            );
                            cli_release_notices.notify_one();
                        }
                    }
                    MachineDaemonConnectionEvent::CommandCompletionAcked { control_id } => {
                        command_results.confirmed(&control_id);
                    }
                    _ => {}
                }
            }
            update = self_update_rx.recv() => {
                let Some(update) = update else {
                    continue;
                };
                match update {
                    DaemonSelfUpdateOutcome::Restart(installed) => {
                        wait_for_spawn_commands_before_handoff(&spawn_commands_in_flight).await;
                        daemon_ok!("daemon self-update restarted version {}; exiting old daemon",
                            installed.latest_version
                        );
                        relay.disconnect();
                        break DaemonRuntimeExit::UpdateHandoff;
                    }
                    #[cfg(windows)]
                    DaemonSelfUpdateOutcome::WindowsCandidate(candidate) => {
                        wait_for_spawn_commands_before_handoff(&spawn_commands_in_flight).await;
                        let Some(control) = supervisor_control.as_deref_mut() else {
                            daemon_warn!("staged Windows candidate has no Supervisor control pipe");
                            continue;
                        };
                        if let Err(error) = handoff_windows_daemon_candidate(
                            &relay,
                            &run_registry,
                            request_broker.as_ref(),
                            control,
                            candidate,
                        ).await {
                            daemon_warn!("Windows daemon handoff deferred: {error}");
                            continue;
                        }
                        relay.disconnect();
                        break DaemonRuntimeExit::UpdateHandoff;
                    }
                }
            }
        }
    };

    Ok(exit)
}

/// Ends a daemon session nothing will use again, briefly: a Hub that cannot
/// answer must not hold up the daemon, and the session expires on its own.
async fn end_daemon_session(session: CliSession) {
    let _ = tokio::time::timeout(Duration::from_secs(3), auth::end_hub_session(&session)).await;
}

fn daemon_access_token_from_saved_session(session: &CliSession) -> String {
    session.token.clone()
}

fn daemon_session_from_exchange(
    response: protocol::AuthResponse,
    expires_at: String,
) -> CliSession {
    CliSession {
        token: response.token,
        refresh_token: response.refresh_token,
        user: response.user,
        hub_url: response.hub_url,
        relay_url: response.relay_url,
        updated_at: config::unix_now_secs().to_string(),
        expires_at,
    }
}

fn new_daemon_session_state(
    session: CliSession,
    source: Option<DaemonSessionSource>,
) -> DaemonSessionState {
    Arc::new(RwLock::new(DaemonSessionValue {
        session,
        source,
        generation: 0,
        saved_session_reload_gate: Arc::new(AsyncMutex::new(())),
    }))
}

async fn resolve_daemon_session_state(
    hub_url: &str,
    token_override: Option<&str>,
) -> error::Result<Option<DaemonSessionState>> {
    if let Some(token) = token_override {
        return match auth::exchange_instance_session(hub_url, token).await {
            Ok(response) => {
                let expires_at = config::unix_now_secs()
                    .saturating_add(config::SESSION_MAX_AGE_SECS)
                    .to_string();
                Ok(Some(new_daemon_session_state(
                    daemon_session_from_exchange(response, expires_at),
                    None,
                )))
            }
            Err(err) => {
                daemon_warn!(
                    "daemon explicit-token session exchange failed; using non-refreshable token: {err}"
                );
                Ok(None)
            }
        };
    }

    let session = resolve_cli_session_for_hub(None, hub_url)
        .await
        .and_then(|session| {
            session.ok_or_else(|| CliError::Auth("Not logged in. Run: xmatrix login".into()))
        })?;
    let source = DaemonSessionSource::from_saved_session(&session);
    let response = auth::exchange_instance_session(&session.hub_url, &session.token).await?;
    Ok(Some(new_daemon_session_state(
        daemon_session_from_exchange(response, session.expires_at),
        Some(source),
    )))
}

async fn current_daemon_access_token(
    token_override: Option<&str>,
    session_state: Option<&DaemonSessionState>,
) -> error::Result<String> {
    if let Some(session_state) = session_state {
        let state = session_state.read().await;
        return Ok(daemon_access_token_from_saved_session(&state.session));
    }

    if let Some(token) = token_override {
        return Ok(token.to_string());
    }

    Err(CliError::Auth("Not logged in. Run: xmatrix login".into()))
}

enum DaemonSessionReloadResult {
    Reloaded,
    AlreadyCurrent,
}

impl DaemonSessionReloadResult {
    fn reloaded(&self) -> bool {
        matches!(self, Self::Reloaded)
    }
}

fn saved_daemon_session_source_is_newer(
    current: Option<&DaemonSessionSource>,
    candidate: &DaemonSessionSource,
) -> bool {
    let Some(current) = current else {
        return true;
    };
    if current.hub_url != candidate.hub_url || current.user_id != candidate.user_id {
        return false;
    }
    if candidate.updated_at < current.updated_at || candidate.expires_at < current.expires_at {
        return false;
    }
    candidate != current
}

fn install_refreshed_daemon_session_if_current(
    state: &mut DaemonSessionValue,
    expected_generation: u64,
    refreshed: CliSession,
) -> bool {
    if state.generation != expected_generation {
        return false;
    }
    state.session = refreshed;
    state.generation = state.generation.saturating_add(1);
    true
}

async fn reload_daemon_session_from_saved_session(
    hub_url: &str,
    session_state: &DaemonSessionState,
    relay: &SharedMachineDaemonConnection,
) -> error::Result<DaemonSessionReloadResult> {
    // A single saved credential must mint at most one daemon session. Without
    // this gate, concurrent Desktop/CLI sync requests can both exchange before
    // either source fingerprint is installed, leaking an unused server session.
    let reload_gate = session_state.read().await.saved_session_reload_gate.clone();
    let _reload_guard = reload_gate.lock().await;

    let saved = config::load_session_for_hub(hub_url)
        .await
        .ok_or_else(|| CliError::Auth("Not logged in. Run: xmatrix login".into()))?;
    ensure_session_not_expired(&saved)?;

    let candidate_source = DaemonSessionSource::from_saved_session(&saved);
    let current = session_state.read().await.clone();
    let expected_hub = normalize_hub_url(Some(hub_url));
    if candidate_source.hub_url != expected_hub
        || normalize_hub_url(Some(&current.session.hub_url)) != expected_hub
    {
        return Err(CliError::Auth(
            "Saved login belongs to a different xMatrix Hub than the running daemon".into(),
        ));
    }
    if saved.user.id != current.session.user.id {
        return Err(CliError::DaemonOwnerChanged);
    }
    if !saved_daemon_session_source_is_newer(current.source.as_ref(), &candidate_source) {
        if let Err(err) = synchronize_daemon_relay_auth(relay, session_state).await {
            daemon_warn!(
                "daemon session is current but relay auth resync failed; reconnect will retry the current token: {err}"
            );
        }
        return Ok(DaemonSessionReloadResult::AlreadyCurrent);
    }

    // Exchange the saved CLI credential instead of sharing its refresh token
    // with the daemon. This keeps refresh rotation and logout boundaries
    // independent across the CLI/Desktop and the long-running daemon.
    let response = auth::exchange_instance_session(&saved.hub_url, &saved.token).await?;
    if normalize_hub_url(Some(&response.hub_url)) != expected_hub {
        return Err(CliError::Auth(
            "Daemon session exchange returned a different xMatrix Hub".into(),
        ));
    }
    if response.user.id != current.session.user.id {
        return Err(CliError::Auth(
            "Daemon session exchange returned a different user".into(),
        ));
    }
    let daemon_session = daemon_session_from_exchange(response, saved.expires_at);

    let (result, unused) = {
        let mut guard = session_state.write().await;
        if guard.session.user.id != daemon_session.user.id
            || !saved_daemon_session_source_is_newer(guard.source.as_ref(), &candidate_source)
        {
            (DaemonSessionReloadResult::AlreadyCurrent, daemon_session)
        } else {
            let generation = guard.generation.saturating_add(1);
            let saved_session_reload_gate = guard.saved_session_reload_gate.clone();
            let replaced = std::mem::replace(
                &mut *guard,
                DaemonSessionValue {
                    session: daemon_session,
                    source: Some(candidate_source),
                    generation,
                    saved_session_reload_gate,
                },
            );
            (DaemonSessionReloadResult::Reloaded, replaced.session)
        }
    };

    if let Err(err) = synchronize_daemon_relay_auth(relay, session_state).await {
        daemon_warn!(
            "daemon session synchronized but relay auth delivery failed; reconnect will use the current session: {err}"
        );
    }
    // Whichever session lost (the one replaced, or the fresh one a concurrent reload made
    // redundant) is used by nothing now, so it ends rather than lingering until it expires.
    tokio::spawn(end_daemon_session(unused));
    Ok(result)
}

fn daemon_enrollment_auth_rejected(reason: &str) -> bool {
    reason.starts_with("Machine Daemon credential enrollment failed:")
        && reason.contains("Invalid or expired auth token")
}

async fn wait_for_machine_daemon_session_refresh(requested: &tokio::sync::Notify, sleep_secs: u64) {
    tokio::select! {
        _ = tokio::time::sleep(Duration::from_secs(sleep_secs)) => {}
        _ = requested.notified() => {}
    }
}

fn spawn_daemon_auth_refresh_task(
    relay: SharedMachineDaemonConnection,
    session_state: Option<DaemonSessionState>,
    requested: Arc<tokio::sync::Notify>,
) -> tokio::task::JoinHandle<()> {
    config::spawn_daemon_task(async move {
        let Some(session_state) = session_state else {
            return;
        };

        loop {
            let snapshot = session_state.read().await.clone();
            let session = snapshot.session.clone();
            let expires_at = session.expires_at.parse::<u64>().unwrap_or(0);
            let now = config::unix_now_secs();
            if expires_at <= now {
                match reload_daemon_session_from_saved_session(
                    &session.hub_url,
                    &session_state,
                    &relay,
                )
                .await
                {
                    Ok(DaemonSessionReloadResult::Reloaded) => continue,
                    Ok(DaemonSessionReloadResult::AlreadyCurrent) => {}
                    Err(err) => daemon_warn!("daemon saved-session recovery failed: {err}"),
                }
                daemon_warn!(
                    "daemon session reached 7-day limit; remote launches will request browser login in the channel"
                );
                tokio::time::sleep(Duration::from_secs(60)).await;
                continue;
            }

            let sleep_secs = connected_token_refresh_sleep_secs(&session, now);
            // Resume after sleep or a network outage can leave the access token
            // expired while the independent seven-day session is still valid.
            // Coalesce enrollment refusals and wake the existing refresh owner.
            wait_for_machine_daemon_session_refresh(&requested, sleep_secs).await;

            let snapshot = session_state.read().await.clone();
            let session = snapshot.session.clone();
            if ensure_session_not_expired(&session).is_err() {
                continue;
            }

            if session.refresh_token.is_none() {
                continue;
            }

            let refreshed = match auth::refresh_session_in_memory(&session).await {
                Ok(saved) => saved,
                Err(err) => {
                    daemon_warn!("daemon token refresh failed: {err}");
                    if let Err(reload_err) = reload_daemon_session_from_saved_session(
                        &session.hub_url,
                        &session_state,
                        &relay,
                    )
                    .await
                    {
                        daemon_warn!("daemon saved-session recovery failed: {reload_err}");
                    }
                    tokio::time::sleep(Duration::from_secs(SESSION_REFRESH_RETRY_DELAY_SECS)).await;
                    continue;
                }
            };

            let installed = {
                let mut guard = session_state.write().await;
                install_refreshed_daemon_session_if_current(
                    &mut guard,
                    snapshot.generation,
                    refreshed.clone(),
                )
            };

            if !installed {
                continue;
            }

            if let Err(err) = synchronize_daemon_relay_auth(&relay, &session_state).await {
                daemon_warn!("daemon token refresh delivery failed: {err}");
            }
        }
    })
}

async fn synchronize_daemon_relay_auth(
    relay: &SharedMachineDaemonConnection,
    session_state: &DaemonSessionState,
) -> error::Result<()> {
    loop {
        let snapshot = session_state.read().await.clone();
        let delivery = {
            let relay = relay.clone();
            relay.refresh_auth(snapshot.session.token.clone()).await
        };
        let current = session_state.read().await;
        let delivery_is_current = current.generation == snapshot.generation
            && current.session.token == snapshot.session.token;
        drop(current);
        match delivery {
            Ok(()) if delivery_is_current => return Ok(()),
            Ok(()) => continue,
            Err(_) if !delivery_is_current => continue,
            Err(err) => return Err(err),
        }
    }
}

/// Keep a local listener serving after an accept error.
///
/// Accept fails for reasons that pass: a peer that reset before it was
/// accepted, or the process briefly out of file descriptors. The broker loops
/// used to end on the first such error, which left the daemon running with no
/// broker behind its advertised address: every Agent on the machine was then
/// refused `xmatrix` commands and Git credentials until someone restarted it.
pub(crate) async fn survive_accept_error(listener: &str, error: std::io::Error) {
    eprintln!("⚠ {listener} accept failed, still listening: {error}");
    tokio::time::sleep(Duration::from_millis(100)).await;
}

fn bind_daemon_broker_tcp(
    label: &str,
) -> error::Result<(tokio::net::TcpListener, std::net::SocketAddr)> {
    let std_listener = std::net::TcpListener::bind("127.0.0.1:0")
        .map_err(|err| launch_err!("Failed to bind {label}: {err}"))?;
    std_listener
        .set_nonblocking(true)
        .map_err(|err| launch_err!("Failed to configure {label}: {err}"))?;
    let addr = std_listener
        .local_addr()
        .map_err(|err| launch_err!("Failed to read {label} addr: {err}"))?;
    let listener = tokio::net::TcpListener::from_std(std_listener)
        .map_err(|err| launch_err!("Failed to start {label}: {err}"))?;
    Ok((listener, addr))
}

#[cfg(unix)]
async fn spawn_daemon_broker_unix_socket<F, Fut>(
    socket_name: &str,
    accept_label: &'static str,
    record_field: fn(&mut xmatrix_cli_core::daemon_record::DaemonRecord, Option<String>),
    handler: F,
) where
    F: Fn(tokio::net::UnixStream) -> Fut + Send + Sync + 'static,
    Fut: std::future::Future<Output = ()> + Send + 'static,
{
    match crate::runtime_daemon_socket::bind_daemon_socket(socket_name).await {
        Ok(bound) => {
            let path = bound.path.display().to_string();
            if let Err(error) = xmatrix_cli_core::daemon_record::update_record(|record| {
                record_field(record, Some(path.clone()))
            }) {
                eprintln!("⚠ daemon record could not record the {socket_name} socket: {error}");
            }
            let handler = Arc::new(handler);
            config::spawn_daemon_task(async move {
                let bound = bound;
                loop {
                    let stream = match bound.listener.accept().await {
                        Ok((stream, _)) => stream,
                        Err(error) => {
                            survive_accept_error(accept_label, error).await;
                            continue;
                        }
                    };
                    if !crate::runtime_daemon_socket::peer_is_owner(&stream) {
                        continue;
                    }
                    let handler = handler.clone();
                    config::spawn_daemon_task(async move {
                        handler(stream).await;
                    });
                }
            });
        }
        Err(error) => {
            eprintln!("⚠ daemon {socket_name} socket unavailable, TCP only: {error}");
            if let Err(error) =
                xmatrix_cli_core::daemon_record::update_record(|record| record_field(record, None))
            {
                eprintln!("⚠ daemon record could not drop the {socket_name} socket: {error}");
            }
        }
    }
}

fn spawn_daemon_broker_tcp_loop<F, Fut>(
    listener: tokio::net::TcpListener,
    accept_label: &'static str,
    handler: F,
) where
    F: Fn(tokio::net::TcpStream) -> Fut + Send + Sync + 'static,
    Fut: std::future::Future<Output = ()> + Send + 'static,
{
    let handler = Arc::new(handler);
    config::spawn_daemon_task(async move {
        loop {
            let stream = match listener.accept().await {
                Ok((stream, _)) => stream,
                Err(error) => {
                    survive_accept_error(accept_label, error).await;
                    continue;
                }
            };
            let handler = handler.clone();
            config::spawn_daemon_task(async move {
                handler(stream).await;
            });
        }
    });
}

#[derive(Clone)]
struct DaemonAuthBrokerHandler {
    session_state: Option<DaemonSessionState>,
    hub_url: String,
    capabilities: Arc<Mutex<HashMap<String, DaemonAgentAuthGrantState>>>,
    git_credentials: DaemonGitCredentialGrants,
    session_reload_capability: String,
    relay: SharedMachineDaemonConnection,
}

async fn spawn_daemon_auth_broker(
    hub_url: String,
    session_state: Option<DaemonSessionState>,
    relay: SharedMachineDaemonConnection,
) -> error::Result<Option<DaemonAuthBroker>> {
    let (listener, addr) = bind_daemon_broker_tcp("daemon auth broker")?;
    let capabilities = Arc::new(Mutex::new(HashMap::new()));
    let git_credentials: DaemonGitCredentialGrants = Arc::new(Mutex::new(HashMap::new()));
    let broker = DaemonAuthBroker {
        url: format!("http://{addr}"),
        session_reload_capability: uuid::Uuid::new_v4().to_string(),
        capabilities: capabilities.clone(),
        git_credentials: git_credentials.clone(),
    };
    persist_daemon_auth_broker_state(&broker.url, &broker.session_reload_capability);
    let state = DaemonAuthBrokerHandler {
        session_state,
        hub_url,
        capabilities,
        git_credentials,
        session_reload_capability: broker.session_reload_capability.clone(),
        relay,
    };

    #[cfg(unix)]
    {
        let socket_state = state.clone();
        spawn_daemon_broker_unix_socket(
            "auth-broker",
            "auth broker socket",
            |record, path| record.auth_broker_socket = path,
            move |stream| handle_daemon_auth_broker_request(stream, socket_state.clone()),
        )
        .await;
    }

    spawn_daemon_broker_tcp_loop(listener, "auth broker", move |stream| {
        handle_daemon_auth_broker_request(stream, state.clone())
    });

    Ok(Some(broker))
}

const UNAUTHORIZED_JSON: &str = r#"{"error":"unauthorized"}"#;

fn json_result_response(
    result: error::Result<Value>,
    error_status: &'static str,
) -> (&'static str, String) {
    match result {
        Ok(value) => ("200 OK", value.to_string()),
        Err(error) => (
            error_status,
            serde_json::json!({ "error": error.to_string() }).to_string(),
        ),
    }
}

async fn handle_daemon_auth_broker_request<
    S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin,
>(
    mut stream: S,
    state: DaemonAuthBrokerHandler,
) {
    let Ok(request) = xmatrix_cli_core::local_http_response::read_local_http_request(
        &mut stream,
        16 * 1024,
        64 * 1024,
        Duration::from_secs(5),
        false,
    )
    .await
    else {
        return;
    };
    let (status, body) = route_daemon_auth_broker_request(&request, state).await;
    write_daemon_auth_broker_response(&mut stream, status, &body).await;
}

async fn route_daemon_auth_broker_request(
    request: &DaemonLocalHttpRequest,
    state: DaemonAuthBrokerHandler,
) -> (&'static str, String) {
    let DaemonAuthBrokerHandler {
        session_state,
        hub_url,
        capabilities,
        git_credentials,
        session_reload_capability,
        relay,
    } = state;
    let reload_authorized = || {
        request
            .header(daemon_auth::SESSION_RELOAD_CAPABILITY_HEADER)
            .is_some_and(|value| value == session_reload_capability)
    };
    match (request.method.as_str(), request.path.as_str()) {
        ("POST", daemon_auth::ENVIRONMENT_SWITCH_STOP_PATH) => {
            if !reload_authorized() {
                return ("401 Unauthorized", UNAUTHORIZED_JSON.into());
            }
            (
                "410 Gone",
                r#"{"error":"environment switching no longer stops the shared daemon; use profile control"}"#.into(),
            )
        }
        ("POST", path @ (daemon_auth::SESSION_OWNER_PATH | daemon_auth::SESSION_RELOAD_PATH)) => {
            if !reload_authorized() {
                return ("401 Unauthorized", UNAUTHORIZED_JSON.into());
            }
            let Some(session_state) = session_state.as_ref() else {
                return if path == daemon_auth::SESSION_OWNER_PATH {
                    (
                        "404 Not Found",
                        r#"{"error":"running daemon has no active session"}"#.into(),
                    )
                } else {
                    (
                        "409 Conflict",
                        r#"{"error":"running daemon has no reloadable session"}"#.into(),
                    )
                };
            };
            let active_runs = || capabilities.lock().map(|grants| grants.len()).unwrap_or(0);
            if path == daemon_auth::SESSION_OWNER_PATH {
                let user_id = session_state.read().await.session.user.id.clone();
                return (
                    "200 OK",
                    serde_json::json!({ "userId": user_id, "activeRuns": active_runs() })
                        .to_string(),
                );
            }
            let result = reload_daemon_session_from_saved_session(&hub_url, session_state, &relay)
                .await
                .map(|result| serde_json::json!({ "reloaded": result.reloaded() }));
            if matches!(result, Err(CliError::DaemonOwnerChanged)) {
                let active_runs = active_runs();
                daemon_warn!(
                    "daemon session reload refused: active owner differs (active_runs={active_runs})"
                );
                let body = if active_runs == 0 {
                    serde_json::json!({
                        "code": daemon_auth::IDLE_OWNER_CHANGED,
                        "error": CliError::DaemonOwnerChanged.to_string(),
                    })
                } else {
                    serde_json::json!({
                        "code": daemon_auth::BUSY_OWNER_CHANGED,
                        "activeRuns": active_runs,
                        "error": CliError::DaemonOwnerBusy { active_runs }.to_string(),
                    })
                };
                ("409 Conflict", body.to_string())
            } else {
                json_result_response(result, "409 Conflict")
            }
        }
        ("POST", git_credential::GIT_CREDENTIAL_PATH) => {
            route_git_credential_request(request, &hub_url, &relay, &git_credentials).await
        }
        ("GET", xmatrix_cli_core::run_env::RUN_ENV_PATH) => {
            let capability = request
                .header(DAEMON_AUTH_CAPABILITY_ENV)
                .or_else(|| request.header(xmatrix_cli_core::run_env::RUN_ENV_CAPABILITY_HEADER));
            match capability.and_then(|cap| daemon_agent_run_env(&capabilities, cap)) {
                Some(env) => (
                    "200 OK",
                    serde_json::to_string(env.as_ref()).unwrap_or_else(|_| "{}".into()),
                ),
                None => ("401 Unauthorized", UNAUTHORIZED_JSON.into()),
            }
        }
        ("GET", "/auth/token") => {
            let capability = request
                .header(DAEMON_AUTH_CAPABILITY_ENV)
                .or_else(|| request.header("x-xmatrix-auth-capability"));
            let Some((context, reusable_token)) =
                capability.and_then(|cap| take_daemon_agent_auth_grant(&capabilities, cap))
            else {
                return ("401 Unauthorized", UNAUTHORIZED_JSON.into());
            };
            if let Some(token) = reusable_token {
                return ("200 OK", serde_json::json!({ "token": token }).to_string());
            }
            let result = mint_daemon_agent_run_token(&hub_url, &relay, &context)
                .await
                .inspect(|token| {
                    if let Some(cap) = capability {
                        hold_daemon_agent_run_token(&capabilities, cap, &context, token);
                    }
                })
                .map(|token| serde_json::json!({ "token": token }));
            json_result_response(result, "401 Unauthorized")
        }
        _ => ("404 Not Found", r#"{"error":"not found"}"#.into()),
    }
}

#[derive(Deserialize)]
struct BrokerTokenResponse {
    token: String,
}

async fn route_git_credential_request(
    request: &DaemonLocalHttpRequest,
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    git_credentials: &DaemonGitCredentialGrants,
) -> (&'static str, String) {
    let Some(capability) = request.header(git_credential::GIT_CREDENTIAL_CAPABILITY_HEADER) else {
        return ("401 Unauthorized", UNAUTHORIZED_JSON.into());
    };
    let repository = serde_json::from_slice::<GitCredentialRequestBody>(&request.body)
        .ok()
        .map(|body| body.repository)
        .unwrap_or_default();
    let repository = repository.trim();
    if repository.is_empty() {
        return (
            "400 Bad Request",
            r#"{"error":"repository is required"}"#.into(),
        );
    }
    let Some(grant) = resolve_git_credential_grant(git_credentials, capability, repository) else {
        return ("403 Forbidden", r#"{"error":"forbidden"}"#.into());
    };
    let result = mint_repository_token(hub_url, relay, &grant)
        .await
        .map(|token| serde_json::json!({ "token": token }));
    json_result_response(result, "409 Conflict")
}

#[derive(serde::Deserialize)]
struct GitCredentialRequestBody {
    #[serde(default)]
    repository: String,
}

fn repository_token_request(grant: &DaemonGitCredentialGrantState) -> serde_json::Value {
    serde_json::json!({
        "channelId": grant.channel_id,
        "repository": grant.repository,
        "runId": grant.run_id,
        "executionKey": grant.execution_key,
    })
}

async fn mint_repository_token(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    grant: &DaemonGitCredentialGrantState,
) -> error::Result<String> {
    mint_repository_token_with_options(hub_url, relay, grant, false).await
}

async fn mint_repository_token_deferred(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    grant: &DaemonGitCredentialGrantState,
) -> error::Result<String> {
    mint_repository_token_with_options(hub_url, relay, grant, true).await
}

async fn mint_repository_token_with_options(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    grant: &DaemonGitCredentialGrantState,
    defer_checkout_record: bool,
) -> error::Result<String> {
    let machine_credential = relay.machine_credential()?;
    let mut payload = repository_token_request(grant);
    if defer_checkout_record {
        payload["deferCheckoutRecord"] = serde_json::json!(true);
    }
    let response: BrokerTokenResponse = http::request_json(
        &with_route(hub_url, HubRoutes::MACHINE_DAEMON_GITHUB_REPOSITORY_TOKEN),
        "POST",
        Some(&machine_credential),
        Some(payload),
    )
    .await?;
    Ok(response.token)
}

/// Reports a completed local `xmatrix repo checkout` (GitHub or non-GitHub)
/// to Hub after `checkout_for_session_at` succeeds (`D5-13`).
async fn confirm_run_checkout(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    channel_id: &str,
    run_id: &str,
    execution_key: &str,
    repository: &str,
) {
    let Ok(machine_credential) = relay.machine_credential() else {
        return;
    };
    let payload = serde_json::json!({
        "channelId": channel_id,
        "runId": run_id,
        "executionKey": execution_key,
        "repository": repository,
    });
    let result: error::Result<serde_json::Value> = http::request_json(
        &with_route(hub_url, HubRoutes::MACHINE_DAEMON_RUN_CHECKOUT),
        "POST",
        Some(&machine_credential),
        Some(payload),
    )
    .await;
    if let Err(error) = result {
        append_daemon_registry_audit(&format!(
            "repo_checkout_confirm_failed run={run_id} repo={repository} error={error}"
        ));
    }
}

async fn mint_daemon_agent_run_token(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    context: &DaemonAgentAuthContext,
) -> error::Result<String> {
    let machine_credential = relay.machine_credential()?;
    mint_agent_run_token_with_machine_credential(hub_url, &machine_credential, context).await
}

async fn mint_agent_run_token_with_machine_credential(
    hub_url: &str,
    machine_credential: &str,
    context: &DaemonAgentAuthContext,
) -> error::Result<String> {
    let response: BrokerTokenResponse = http::request_json(
        &with_route(hub_url, HubRoutes::MACHINE_DAEMON_AGENT_RUN_TOKEN),
        "POST",
        Some(machine_credential),
        Some(serde_json::to_value(context)?),
    )
    .await?;
    Ok(response.token)
}

async fn write_daemon_auth_broker_response<
    S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin,
>(
    stream: &mut S,
    status: &str,
    body: &str,
) {
    xmatrix_cli_core::local_http_response::write_local_http_json_response(
        stream, status, body, true, false,
    )
    .await;
}

#[cfg(test)]
mod repository_token_request_tests {
    use super::*;

    #[test]
    fn a_repository_token_request_names_its_run() {
        let grant = DaemonGitCredentialGrantState {
            channel_id: "channel-1".to_string(),
            run_id: "run-1".to_string(),
            execution_key: "execution-1".to_string(),
            repository: "owner/repo".to_string(),
        };
        assert_eq!(
            repository_token_request(&grant),
            serde_json::json!({
                "channelId": "channel-1",
                "repository": "owner/repo",
                "runId": "run-1",
                "executionKey": "execution-1",
            })
        );
    }
}

#[cfg(test)]
mod daemon_capability_tests {
    use super::*;

    #[test]
    fn the_hub_hears_every_launch_capability_it_gates_on() {
        // The Hub offers and applies a summon's model only to a daemon that
        // advertises these; each must reach it in the one connect list.
        for capability in [
            "registration_launch_v3",
            "registration_default_effort_v1",
            "registration_native_model_v1",
            "registration_access_ask_v1",
            "registration_access_ask_codex_v1",
            "registration_managed_v1",
            "run_repo_checkout_v1",
            "managed_repo_launch_v1",
        ] {
            assert!(DAEMON_CAPABILITIES.contains(&capability), "{capability}");
        }
        let unique: std::collections::HashSet<_> = DAEMON_CAPABILITIES.iter().collect();
        assert_eq!(unique.len(), DAEMON_CAPABILITIES.len());
    }
}
