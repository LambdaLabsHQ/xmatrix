// The daemon's standby pool: for each ACP or Claude launch shape it has started, it
// keeps one wrapper waiting with its harness already up (`runtime_standby.rs`
// is that wrapper). A launch whose command matches a waiting slot claims it:
// the daemon hands the wrapper the Run's `XMATRIX_*` environment on stdin and
// adopts its process as the Run's, instead of spawning one. A waiting slot
// holds no broker capability: it gets the Run's with that environment.
//
// On Windows a slot is started with the bootstrap pipe a spawned Run's wrapper
// gets, and is authorized over it once claimed, as a spawned one is.

/// Tell a wrapper where to report its status and where its output goes.
fn apply_daemon_run_files_env(command: &mut std::process::Command, files: &DaemonRunFiles) {
    command
        .env(
            "XMATRIX_RUN_STATUS_FILE",
            files.status_file_path.display().to_string(),
        )
        .env(
            "XMATRIX_RUN_STDOUT_LOG",
            files.stdout_log_path.display().to_string(),
        )
        .env(
            "XMATRIX_RUN_STDERR_LOG",
            files.stderr_log_path.display().to_string(),
        );
}

/// Turns the pool off: every launch spawns its own wrapper.
const STANDBY_POOL_DISABLE_ENV: &str = "XMATRIX_DISABLE_STANDBY_POOL";
/// Waiting slots on this machine, across all launch shapes.
const STANDBY_POOL_LIMIT: usize = 3;
/// A slot nobody claimed for this long is stopped; the next launch of its
/// shape starts a new one.
const STANDBY_SLOT_IDLE_LIMIT: Duration = Duration::from_secs(30 * 60);
/// Give a cold launch a head start before booting a second harness.
/// A pool hit already has a running harness, so replenish it immediately.
const STANDBY_REFILL_DELAY: Duration = Duration::from_secs(10);

/// Environment a launch sets for its own Run alone: its identity, its
/// conversation, its files and its directory. The rest of its command
/// (program, arguments, environment) is its shape, which a slot must match
/// exactly. Every fresh launch sets all of these, so leaving one out here
/// makes every launch a shape of its own and no slot is ever claimed.
const STANDBY_PER_RUN_ENV: &[&str] = &[
    "XMATRIX_RUN_ID",
    "XMATRIX_AGENT_ID",
    "XMATRIX_AGENT_IDENTITY_ID_OVERRIDE",
    // The key a later reborn resumes this Run's session by; a fresh launch
    // has one too, so it names the Run, not continued work.
    "XMATRIX_RESUME_SESSION_KEY",
    // The Run's directory: the claimed wrapper enters it and opens its
    // session there (`prepare_headless_spawn_cwd`).
    "XMATRIX_SPAWN_CWD",
    // The repository a summon names, checked out by the Run itself.
    xmatrix_cli_core::bootstrap::CHECKOUT_REPO_ENV,
    "XMATRIX_EXECUTION_KEY",
    "XMATRIX_AGENT_INSTANCE_ID",
    "XMATRIX_AUTO_JOIN_CHANNEL_ID",
    "XMATRIX_INITIAL_MESSAGE",
    "XMATRIX_INITIAL_MESSAGE_ID",
    "XMATRIX_INITIAL_MESSAGE_ATTACHMENTS_FILE",
    "XMATRIX_INITIAL_MESSAGE_ATTACHMENTS_JSON",
    "XMATRIX_INITIAL_CONTEXT_JSON",
    "XMATRIX_INITIAL_GOAL_JSON",
    // A launch context the Hub sent inline with the launch (step 2).
    "XMATRIX_INITIAL_LAUNCH_CONTEXT_FILE",
    "XMATRIX_INITIAL_LAUNCH_CONTEXT_JSON",
    INITIAL_SPAWN_CONTEXT_ENV,
    "XMATRIX_LAUNCHER_ID",
    "XMATRIX_MATERIALIZER_ID",
    "XMATRIX_RUN_STATUS_FILE",
    "XMATRIX_RUN_STDOUT_LOG",
    "XMATRIX_RUN_STDERR_LOG",
    "XMATRIX_RUN_BOOTSTRAP_NONCE",
    runtime_wake_metrics::RUN_SPAWNED_AT_ENV,
    DAEMON_AUTH_CAPABILITY_ENV,
    DAEMON_REQUEST_CAPABILITY_ENV,
    git_credential::GIT_CREDENTIAL_CAPABILITY_ENV,
    run_worktree::RUN_WORKTREE_BASE_REF_ENV,
    run_worktree::SPAWN_WORKSPACE_MACHINE_ID_ENV,
    run_worktree::SPAWN_WORKSPACE_CWD_ENV,
    run_worktree::SPAWN_WORKSPACE_NAME_ENV,
];

/// A launch that carries one of these continues earlier work, which a slot
/// started for no one cannot: it always spawns.
const STANDBY_EXCLUDING_ENV: &[&str] = &[
    "XMATRIX_RESUME_REQUESTED",
    "XMATRIX_RESUME_INSTANCE_ID",
    "XMATRIX_HANDOFF_SESSION_DIR",
];

/// What a launch runs, apart from the Run it runs for.
#[derive(Clone, Debug, PartialEq, Eq)]
struct StandbyShape {
    program: std::ffi::OsString,
    args: Vec<std::ffi::OsString>,
    env: BTreeMap<std::ffi::OsString, Option<std::ffi::OsString>>,
}

impl StandbyShape {
    fn has_env(&self, key: &str) -> bool {
        self.env
            .get(std::ffi::OsStr::new(key))
            .is_some_and(Option::is_some)
    }

    fn env_str(&self, key: &str) -> Option<String> {
        self.env
            .get(std::ffi::OsStr::new(key))
            .and_then(|v| v.as_deref())
            .and_then(std::ffi::OsStr::to_str)
            .and_then(non_empty_trimmed)
            .map(str::to_string)
    }

    /// The shape of `command`, when a slot could serve it: an ACP harness or
    /// Claude Code, starting fresh work. Only a launch into an xMatrix-managed
    /// directory asks: the slot's own managed directory becomes its Run's,
    /// which is what lets Claude Code, which takes its project directory
    /// when it starts, be started before its Run.
    fn of(command: &std::process::Command) -> Option<Self> {
        let mut env: BTreeMap<_, _> = command
            .get_envs()
            .map(|(k, v)| (k.to_os_string(), v.map(std::ffi::OsStr::to_os_string)))
            .collect();
        let set = |key: &str| {
            env.get(std::ffi::OsStr::new(key))
                .is_some_and(Option::is_some)
        };
        if !["XMATRIX_ACP", "XMATRIX_GROK_APP", "XMATRIX_CLAUDE_PRINT", "XMATRIX_CODEX_APP"]
            .into_iter()
            .any(set)
            || STANDBY_EXCLUDING_ENV.iter().any(|key| set(key))
        {
            return None;
        }
        for key in STANDBY_PER_RUN_ENV {
            env.remove(std::ffi::OsStr::new(key));
        }
        Some(Self {
            program: command.get_program().to_os_string(),
            args: command
                .get_args()
                .map(std::ffi::OsStr::to_os_string)
                .collect(),
            env,
        })
    }

    /// Whether a waiting slot of this shape runs `preset`'s harness.
    fn matches_preset(&self, preset: &xmatrix_cli_agent::AgentPreset) -> bool {
        if let Some(Some(id)) = self
            .env
            .get(std::ffi::OsStr::new("XMATRIX_AGENT_PRESET_ID"))
        {
            return id == preset.id.as_str();
        }
        if (preset.id == "codex" && self.has_env("XMATRIX_CODEX_APP"))
            || (preset.id == "claude" && self.has_env("XMATRIX_CLAUDE_PRINT"))
            || (preset.id == "grok" && self.has_env("XMATRIX_GROK_APP"))
        {
            return true;
        }
        self.args
            .first()
            .and_then(|arg| arg.to_str())
            .map(xmatrix_cli_agent::launcher_stem)
            .is_some_and(|stem| {
                stem == xmatrix_cli_agent::launcher_stem(&preset.runtime)
                    || preset
                        .launcher_names
                        .iter()
                        .any(|name| stem == xmatrix_cli_agent::launcher_stem(name))
            })
    }
}

/// The `XMATRIX_*` environment a launch's command gives its Run: what a slot
/// claimed for it installs (`xmatrix_cli_core::run_env`).
fn standby_run_env(command: &std::process::Command) -> BTreeMap<String, String> {
    command
        .get_envs()
        .filter_map(|(key, value)| {
            let key = key.to_str()?;
            let value = value?.to_str()?;
            key.starts_with("XMATRIX_")
                .then(|| (key.to_string(), value.to_string()))
        })
        .collect()
}

struct StandbySlotMeta {
    space_id: Option<String>,
    harness: String,
    agent_name: String,
    agent_preset_id: Option<String>,
    model: Option<String>,
    effort: Option<String>,
    started_at: String,
}

impl StandbySlotMeta {
    fn from_shape(shape: &StandbyShape) -> Self {
        let space_id = shape.env_str("XMATRIX_AGENT_REGISTRATION").and_then(|raw| {
            serde_json::from_str::<serde_json::Value>(&raw)
                .ok()
                .and_then(|v| {
                    v.first_trimmed_str(&["spaceId", "space_id"])
                        .map(str::to_string)
                })
        });
        let preset_id = shape.env_str("XMATRIX_AGENT_PRESET_ID");
        let harness = preset_id
            .clone()
            .or_else(|| {
                [
                    ("XMATRIX_CODEX_APP", "codex"),
                    ("XMATRIX_CLAUDE_PRINT", "claude"),
                    ("XMATRIX_GROK_APP", "grok"),
                ]
                .into_iter()
                .find_map(|(k, v)| shape.env_str(k).map(|_| v.to_string()))
                .or_else(|| shape.env_str("XMATRIX_SPAWN_RUNTIME"))
            })
            .unwrap_or_else(|| "agent".to_string());
        let agent_name = shape
            .env_str("XMATRIX_AGENT_NAME")
            .or_else(|| shape.env_str("XMATRIX_AGENT_NAME_OVERRIDE"))
            .unwrap_or_else(|| harness.clone());
        Self {
            space_id,
            harness,
            agent_name,
            agent_preset_id: preset_id,
            model: shape.env_str("XMATRIX_STANDBY_CLAUDE_MODEL"),
            effort: shape.env_str("XMATRIX_STANDBY_CLAUDE_EFFORT"),
            started_at: unix_millis_now().to_string(),
        }
    }
}

/// How long a released standby wrapper gets to shut its harness down after
/// its stdin closes, before its whole process tree is terminated.
const STANDBY_RELEASE_GRACE: Duration = Duration::from_secs(5);

/// Stop a standby wrapper and everything it pre-started.
///
/// Closing the wrapper's stdin is its release signal, and a waiting wrapper
/// responds by shutting its harness down. Give that path a moment: OpenCode's
/// dedicated `serve --stdio` exits when ACP closes it, and Codex's app-server
/// is terminated by the wrapper. If the wrapper does not exit in time,
/// terminate its process tree too — including descendants that called
/// `setsid()` (OpenCode's `serve --stdio`), which a bare kill of the wrapper
/// would orphan to keep consuming memory and inotify instances.
fn stop_standby_process(
    child: &mut std::process::Child,
    stdin: Option<std::process::ChildStdin>,
) {
    stop_standby_process_within(child, stdin, STANDBY_RELEASE_GRACE);
}

fn stop_standby_process_within(
    child: &mut std::process::Child,
    stdin: Option<std::process::ChildStdin>,
    grace: Duration,
) {
    drop(stdin);
    let deadline = Instant::now() + grace;
    let mut exited = false;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => {
                exited = true;
                break;
            }
            Ok(None) if Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(25));
            }
            _ => break,
        }
    }
    let pid = child.id();
    // Capture detached sessions before the root dies: once it exits they
    // reparent to init/systemd and no longer appear under `pid`.
    let detached: std::collections::HashSet<u32> = if exited {
        std::collections::HashSet::new()
    } else {
        process_tree::live_descendant_pids(pid)
    };
    let _ = process_tree::terminate_process_tree(pid);
    for detached_pid in detached {
        if process_tree::process_alive(detached_pid) {
            let _ = process_tree::terminate_process_tree(detached_pid);
        }
    }
    if child.try_wait().ok().flatten().is_none() {
        let _ = child.kill();
    }
    let _ = child.wait();
}

struct StandbySlot {
    shape: StandbyShape,
    meta: StandbySlotMeta,
    /// The xMatrix-managed directory the slot works in, and its Run will.
    cwd: PathBuf,
    child: std::process::Child,
    stdin: Option<std::process::ChildStdin>,
    files: DaemonRunFiles,
    started: Instant,
    #[cfg(windows)]
    bootstrap: (xmatrix_windows_continuity::InheritedControlPipe, String),
}

impl StandbySlot {
    fn stop_and_cleanup(mut self) {
        stop_standby_process(&mut self.child, self.stdin.take());
        let _ = std::fs::remove_dir_all(&self.cwd);
    }
}

/// A slot claimed for a Run: its wrapper, now that Run's.
struct ClaimedStandbySlot {
    child: std::process::Child,
    /// The slot's managed directory, now its Run's.
    cwd: PathBuf,
    /// The claimed wrapper's adoption evidence, as a spawned one's.
    #[cfg(windows)]
    evidence: Option<xmatrix_windows_continuity::RunEvidence>,
}

struct StandbyPoolState {
    slots: Vec<StandbySlot>,
    /// Shapes currently being spawned, counted toward `STANDBY_POOL_LIMIT` and
    /// deduplicated atomically so concurrent warm-ups never spawn duplicates.
    inflight: Vec<StandbyShape>,
}

impl StandbyPoolState {
    const fn new() -> Self {
        Self {
            slots: Vec::new(),
            inflight: Vec::new(),
        }
    }
}

static STANDBY_POOL: std::sync::Mutex<StandbyPoolState> =
    std::sync::Mutex::new(StandbyPoolState::new());

struct StandbyInflightGuard {
    shape: Option<StandbyShape>,
}

impl StandbyInflightGuard {
    fn release_from(pool: &mut StandbyPoolState, shape: &StandbyShape) {
        if let Some(pos) = pool.inflight.iter().position(|item| item == shape) {
            pool.inflight.swap_remove(pos);
        }
    }

    fn disarm(&mut self) -> Option<StandbyShape> {
        self.shape.take()
    }
}

impl Drop for StandbyInflightGuard {
    fn drop(&mut self) {
        if let Some(shape) = self.shape.take() {
            let mut pool = STANDBY_POOL.lock_unpoisoned();
            Self::release_from(&mut pool, &shape);
        }
    }
}

enum StandbyReservation {
    AlreadyTracked,
    PoolFull,
    Reserved {
        guard: StandbyInflightGuard,
        evicted: Option<StandbySlot>,
    },
}

fn reserve_standby_slot(shape: &StandbyShape, evict_oldest_if_full: bool) -> StandbyReservation {
    let mut pool = STANDBY_POOL.lock_unpoisoned();
    prune_standby_slots(&mut pool.slots);
    if pool.slots.iter().any(|slot| &slot.shape == shape)
        || pool.inflight.iter().any(|item| item == shape)
    {
        return StandbyReservation::AlreadyTracked;
    }
    let mut evicted = None;
    if pool.slots.len() + pool.inflight.len() >= STANDBY_POOL_LIMIT {
        if !evict_oldest_if_full {
            return StandbyReservation::PoolFull;
        }
        if let Some((idx, _)) = pool
            .slots
            .iter()
            .enumerate()
            .min_by_key(|(_, slot)| slot.started)
        {
            evicted = Some(pool.slots.swap_remove(idx));
        } else {
            return StandbyReservation::PoolFull;
        }
    }
    pool.inflight.push(shape.clone());
    StandbyReservation::Reserved {
        guard: StandbyInflightGuard {
            shape: Some(shape.clone()),
        },
        evicted,
    }
}
/// Active daemon WebSocket connection used to push real-time standby pool state.
static STANDBY_STATUS_RELAY: std::sync::Mutex<Option<SharedMachineDaemonConnection>> =
    std::sync::Mutex::new(None);
/// Bumped whenever slots are discarded for an account change, so a slot whose
/// spawn raced with sign-in/sign-out never enters the pool with stale auth.
static STANDBY_POOL_GENERATION: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

fn set_standby_status_relay(relay: Option<SharedMachineDaemonConnection>) {
    *STANDBY_STATUS_RELAY.lock_unpoisoned() = relay;
    publish_standby_status_now();
}

fn standby_slot_is_ready(status_file_path: &Path) -> bool {
    read_daemon_json_file::<serde_json::Value>(status_file_path)
        .is_some_and(|v| v.str_field("phase") == Some(STANDBY_READY_PHASE))
}

fn current_standby_slot_summaries()
-> Vec<xmatrix_cli_core::machine_daemon_connection::MachineStandbySlotSummary> {
    let mut pool = STANDBY_POOL.lock_unpoisoned();
    prune_standby_slots(&mut pool.slots);
    pool.slots
        .iter()
        .map(|slot| {
            let phase = if standby_slot_is_ready(&slot.files.status_file_path) {
                "ready"
            } else {
                "warming"
            };
            xmatrix_cli_core::machine_daemon_connection::MachineStandbySlotSummary {
                space_id: slot.meta.space_id.clone(),
                harness: slot.meta.harness.clone(),
                agent_name: slot.meta.agent_name.clone(),
                agent_preset_id: slot.meta.agent_preset_id.clone(),
                model: slot.meta.model.clone(),
                effort: slot.meta.effort.clone(),
                phase: phase.to_string(),
                started_at: Some(slot.meta.started_at.clone()),
            }
        })
        .collect()
}

fn publish_standby_status_now() {
    let relay = STANDBY_STATUS_RELAY.lock_unpoisoned().clone();
    let Some(relay) = relay else {
        return;
    };
    let slots = current_standby_slot_summaries();
    let _ = relay.send_report(
        xmatrix_cli_core::machine_daemon_connection::MachineDaemonReport::MachineStandbyStatus {
            slots,
        },
    );
}

fn prune_and_track_standby_slot(status_file_path: &Path) -> (bool, bool) {
    let mut pool = STANDBY_POOL.lock_unpoisoned();
    let before = pool.slots.len();
    prune_standby_slots(&mut pool.slots);
    let pruned = pool.slots.len() != before;
    let present = pool
        .slots
        .iter()
        .any(|slot| slot.files.status_file_path == status_file_path);
    (present, pruned)
}

fn watch_standby_slot_readiness(status_file_path: PathBuf) {
    let Ok(handle) = tokio::runtime::Handle::try_current() else {
        return;
    };
    handle.spawn(async move {
        let mut ready_published = false;
        for _ in 0..240 {
            tokio::time::sleep(Duration::from_millis(150)).await;
            let (present, pruned) = prune_and_track_standby_slot(&status_file_path);
            if !present {
                publish_standby_status_now();
                return;
            }
            if standby_slot_is_ready(&status_file_path) {
                publish_standby_status_now();
                ready_published = true;
                break;
            }
            if pruned {
                publish_standby_status_now();
            }
        }
        if !ready_published {
            publish_standby_status_now();
        }
        // Keep watching until the slot is claimed, exits, or hits its idle TTL
        // so the Hub revokes readiness promptly instead of holding stale slots.
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let (present, pruned) = prune_and_track_standby_slot(&status_file_path);
            if pruned || !present {
                publish_standby_status_now();
                if !present {
                    return;
                }
            }
        }
    });
}

/// Stop and remove every waiting standby slot running `preset`'s harness so
/// the next fresh Run picks up newly signed-in (or signed-out) credentials.
pub(crate) fn discard_standby_slots_for_preset(preset: &xmatrix_cli_agent::AgentPreset) -> usize {
    STANDBY_POOL_GENERATION.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
    let mut removed = Vec::new();
    {
        let mut pool = STANDBY_POOL.lock_unpoisoned();
        let mut index = 0;
        while index < pool.slots.len() {
            if pool.slots[index].shape.matches_preset(preset) {
                removed.push(pool.slots.swap_remove(index));
            } else {
                index += 1;
            }
        }
    }
    let count = removed.len();
    for slot in removed {
        slot.stop_and_cleanup();
    }
    if count > 0 {
        publish_standby_status_now();
    }
    count
}

/// The names of the managed directories waiting slots work in.
fn standby_slot_dir_names() -> Vec<std::ffi::OsString> {
    STANDBY_POOL
        .lock_unpoisoned()
        .slots
        .iter()
        .filter_map(|slot| slot.cwd.file_name().map(ToOwned::to_owned))
        .collect()
}

fn standby_pool_enabled() -> bool {
    xmatrix_cli_core::run_env::var_os(STANDBY_POOL_DISABLE_ENV).is_none()
}

/// Drop slots whose wrapper exited, and stop slots idle too long.
fn prune_standby_slots(slots: &mut Vec<StandbySlot>) {
    let now = Instant::now();
    slots.retain_mut(|slot| {
        let alive = matches!(slot.child.try_wait(), Ok(None));
        let fresh = now.duration_since(slot.started) < STANDBY_SLOT_IDLE_LIMIT;
        if !(alive && fresh) {
            stop_standby_process(&mut slot.child, slot.stdin.take());
            let _ = std::fs::remove_dir_all(&slot.cwd);
        }
        alive && fresh
    });
}

/// Claim a waiting slot of `shape` for the Run `command` launches. Returns the
/// slot's wrapper, now serving that Run, or `None` when no slot can.
fn claim_standby_slot(
    shape: &StandbyShape,
    command: &std::process::Command,
    run_files: Option<&DaemonRunFiles>,
) -> Option<ClaimedStandbySlot> {
    use std::io::Write as _;
    let mut run_env = standby_run_env(command);
    run_env.contains_key("XMATRIX_RUN_ID").then_some(())?;
    let mut slot = {
        let mut pool = STANDBY_POOL.lock_unpoisoned();
        prune_standby_slots(&mut pool.slots);
        // Passive refills can also fail their handshake or session/new. A
        // launch may only bind a slot the daemon would publish as ready.
        let index = pool.slots.iter().position(|slot| {
            &slot.shape == shape && standby_slot_is_ready(&slot.files.status_file_path)
        })?;
        pool.slots.swap_remove(index)
    };
    // The Run works in the slot's managed directory, where its harness is.
    let cwd = slot.cwd.display().to_string();
    run_env.insert("XMATRIX_SPAWN_CWD".into(), cwd.clone());
    run_env.insert(run_worktree::SPAWN_WORKSPACE_CWD_ENV.into(), cwd);
    let mut line = serde_json::to_string(&run_env).ok()?;
    line.push('\n');
    let Some(mut stdin) = slot.stdin.take() else {
        stop_standby_process(&mut slot.child, None);
        return None;
    };
    if stdin
        .write_all(line.as_bytes())
        .and_then(|()| stdin.flush())
        .is_err()
    {
        stop_standby_process(&mut slot.child, Some(stdin));
        return None;
    }
    drop(stdin);
    // The wrapper now writes its status where the Run's are read; its output
    // keeps going to the slot's logs, which take the Run's names.
    if let Some(files) = run_files {
        let _ = std::fs::rename(&slot.files.stdout_log_path, &files.stdout_log_path);
        let _ = std::fs::rename(&slot.files.stderr_log_path, &files.stderr_log_path);
    }
    let _ = std::fs::remove_file(&slot.files.status_file_path);
    #[cfg(windows)]
    let evidence = {
        let (control, nonce) = slot.bootstrap;
        let ids = (
            run_env.get("XMATRIX_RUN_ID"),
            run_env.get("XMATRIX_EXECUTION_KEY"),
            run_env.get("XMATRIX_AGENT_INSTANCE_ID"),
            run_files,
        );
        let (Some(run_id), Some(execution_key), Some(instance_id), Some(files)) = ids else {
            stop_standby_process(&mut slot.child, None);
            return None;
        };
        match runtime_windows_run_adoption::authorize_spawned_wrapper(
            control,
            &nonce,
            slot.child.id(),
            run_id,
            execution_key,
            instance_id,
            &files.status_file_path,
        ) {
            Ok(evidence) => Some(evidence),
            Err(err) => {
                daemon_warn!("standby slot not authorized: {err}");
                stop_standby_process(&mut slot.child, None);
                return None;
            }
        }
    };
    Some(ClaimedStandbySlot {
        child: slot.child,
        cwd: slot.cwd,
        #[cfg(windows)]
        evidence,
    })
}

fn publish_after_claim(claimed: bool) {
    if claimed {
        publish_standby_status_now();
    }
}

fn standby_refill_delay(claimed: bool) -> Duration {
    if claimed {
        Duration::ZERO
    } else {
        STANDBY_REFILL_DELAY
    }
}

/// After a launch of `shape`, keep a slot of that shape waiting for the next.
fn refill_standby_slot_later(shape: StandbyShape, claimed: bool) {
    if !standby_pool_enabled() {
        return;
    }
    let delay = standby_refill_delay(claimed);
    let generation = STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst);
    tokio::spawn(async move {
        if !delay.is_zero() {
            tokio::time::sleep(delay).await;
        }
        tokio::task::spawn_blocking(move || {
            if generation != STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst) {
                return;
            }
            if let Err(err) = start_standby_slot(shape, generation, None, false, false) {
                daemon_warn!("standby slot not started: {err}");
            }
        });
    });
}

/// Proactively warm one standby slot requested by the Hub when a person opens
/// a new Flow or switches the Flow's standby collaborator.
fn warm_standby_slot_now(shape: StandbyShape, meta: StandbySlotMeta, prewarm_inference: bool) {
    if !standby_pool_enabled() {
        return;
    }
    let generation = STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst);
    tokio::task::spawn_blocking(move || {
        if generation != STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst) {
            return;
        }
        if let Err(err) = start_standby_slot(shape, generation, Some(meta), prewarm_inference, true)
        {
            daemon_warn!("proactive standby slot not started: {err}");
        }
    });
}

fn start_standby_slot(
    shape: StandbyShape,
    generation: u64,
    meta_override: Option<StandbySlotMeta>,
    prewarm_inference: bool,
    evict_oldest_if_full: bool,
) -> error::Result<()> {
    let (mut inflight_guard, evicted) = match reserve_standby_slot(&shape, evict_oldest_if_full) {
        StandbyReservation::AlreadyTracked => {
            publish_standby_status_now();
            return Ok(());
        }
        StandbyReservation::PoolFull => return Ok(()),
        StandbyReservation::Reserved { guard, evicted } => (guard, evicted),
    };
    if let Some(old) = evicted {
        old.stop_and_cleanup();
    }
    let slot_id = format!("standby-{}", uuid::Uuid::new_v4().simple());
    // Apart from Runs' files, so a slot that exits is never taken for a Run
    // that ended.
    let dir = daemon_run_log_dir().join("standby");
    std::fs::create_dir_all(&dir)?;
    let files = DaemonRunFiles {
        status_file_path: dir.join(format!("{slot_id}.status.json")),
        stdout_log_path: dir.join(format!("{slot_id}.out.log")),
        stderr_log_path: dir.join(format!("{slot_id}.err.log")),
    };
    // A slot works in a managed directory of its own, which becomes its
    // Run's when it is claimed.
    let cwd = daemon_management_root().join(&slot_id);
    std::fs::create_dir_all(&cwd)?;
    let mut command = std::process::Command::new(&shape.program);
    command.args(&shape.args).current_dir(&cwd);
    for (key, value) in &shape.env {
        match value {
            Some(value) => command.env(key, value),
            None => command.env_remove(key),
        };
    }
    for key in STANDBY_PER_RUN_ENV {
        command.env_remove(key);
    }
    apply_daemon_run_files_env(&mut command, &files);
    command
        .env("XMATRIX_SPAWN_CWD", &cwd)
        .env(run_worktree::SPAWN_WORKSPACE_CWD_ENV, &cwd);
    command
        .env(xmatrix_cli_core::run_env::STANDBY_SLOT_ENV, &slot_id)
        .stdin(std::process::Stdio::piped())
        .stdout(daemon_run_log_stdio(Some(&files.stdout_log_path)))
        .stderr(daemon_run_log_stdio(Some(&files.stderr_log_path)));
    set_or_remove_env(
        &mut command,
        "XMATRIX_STANDBY_PREWARM_INFERENCE",
        prewarm_inference.then_some("1"),
    );
    let meta = meta_override.unwrap_or_else(|| StandbySlotMeta::from_shape(&shape));
    // A Windows wrapper is authorized over this pipe once claimed.
    #[cfg(windows)]
    let mut bootstrap = create_windows_run_bootstrap(&mut command, "standby bootstrap")?;
    detach_daemon_child_process(&mut command);
    let mut child = command
        .spawn()
        .map_err(|err| launch_err!("standby slot spawn failed: {err}"))?;
    #[cfg(windows)]
    bootstrap.0.release_child_handles();
    let Some(stdin) = child.stdin.take() else {
        stop_standby_process(&mut child, None);
        return Err(CliError::Launch("standby slot has no stdin".into()));
    };
    let mut pool = STANDBY_POOL.lock_unpoisoned();
    if let Some(reserved_shape) = inflight_guard.disarm() {
        StandbyInflightGuard::release_from(&mut pool, &reserved_shape);
    }
    if STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst) != generation {
        drop(pool);
        stop_standby_process(&mut child, Some(stdin));
        let _ = std::fs::remove_dir_all(&cwd);
        return Ok(());
    }
    let status_file_path = files.status_file_path.clone();
    pool.slots.push(StandbySlot {
        shape,
        meta,
        cwd,
        child,
        stdin: Some(stdin),
        files,
        started: Instant::now(),
        #[cfg(windows)]
        bootstrap,
    });
    drop(pool);
    publish_standby_status_now();
    watch_standby_slot_readiness(status_file_path);
    Ok(())
}

fn build_warm_standby_command(
    hub_url: &str,
    cmd: &xmatrix_cli_core::machine_daemon_connection::MachineDaemonWarmStandby,
    auth_broker_url: Option<&str>,
    request_broker_url: Option<&str>,
    exe: &Path,
) -> error::Result<(std::process::Command, String)> {
    let mut raw_runtime_args = cmd.runtime_args.clone().unwrap_or_default();
    let mut agent_backend = cmd.agent_backend.clone();
    let mut agent_preset_id = cmd.agent_preset_id.clone();
    let mut raw_acp_args = cmd.agent_acp_args.clone().unwrap_or_default();
    let mut access = cmd.access.clone();
    if let Some(harness) = cmd.harness.as_ref() {
        resolve_harness_args_and_access(
            harness,
            &mut raw_runtime_args,
            &mut agent_backend,
            &mut agent_preset_id,
            &mut raw_acp_args,
            &mut access,
        );
    }
    let connected_apps = cmd.connected_apps.clone().unwrap_or_default();
    let harness_key = agent_preset_id
        .as_deref()
        .unwrap_or(&cmd.runtime)
        .to_string();
    let registration_key = xmatrix_cli_core::agent_registration::SpaceAgentRegistrationKey {
        space_id: cmd.space_id.clone(),
        owner_user_id: cmd.owner_user_id.clone(),
        machine_id: cmd.machine_id.clone(),
        harness: harness_key.clone(),
    };
    let spec = BaseAgentCommandSpec {
        runtime: &cmd.runtime,
        runtime_args: &raw_runtime_args,
        agent_backend: agent_backend.as_deref(),
        agent_preset_id: agent_preset_id.as_deref(),
        agent_acp_args: &raw_acp_args,
        access: access.as_ref(),
        role_initial_prompt: cmd.role_initial_prompt.as_deref(),
        bootstrap_prompts: cmd.bootstrap_prompts.as_ref(),
        working_mode: cmd.working_mode.as_deref(),
        space_rules_page_id: cmd.space_rules_page_id.as_deref(),
        connected_apps: &connected_apps,
        registration_key: &registration_key,
    };
    let prepared = prepare_base_agent_env(&spec)?;
    let mut command = build_base_agent_command(
        exe,
        hub_url,
        &cmd.runtime,
        &cmd.agent_name,
        &cmd.owner_user_id,
        &prepared,
        cmd.requested_model.as_deref(),
        cmd.requested_effort.as_deref(),
    )?;
    apply_broker_binding_env(
        &mut command,
        DAEMON_AUTH_URL_ENV,
        DAEMON_AUTH_CAPABILITY_ENV,
        auth_broker_url,
        None,
    );
    command.env_remove(git_credential::GIT_CREDENTIAL_CAPABILITY_ENV);
    apply_broker_binding_env(
        &mut command,
        DAEMON_REQUEST_URL_ENV,
        DAEMON_REQUEST_CAPABILITY_ENV,
        request_broker_url,
        None,
    );
    Ok((command, harness_key))
}

/// Build the exact managed launch shape for a Hub `machine_warm_standby` hint
/// and proactively warm a standby slot (including optional static `ready`
/// pre-inference when requested).
fn warm_standby_from_hub(
    hub_url: &str,
    cmd: &xmatrix_cli_core::machine_daemon_connection::MachineDaemonWarmStandby,
    auth_broker_url: Option<&str>,
    request_broker_url: Option<&str>,
) -> error::Result<()> {
    if !standby_pool_enabled() {
        return Ok(());
    }
    let preset_id = cmd
        .harness
        .as_ref()
        .map(|h| h.id.as_str())
        .or(cmd.agent_preset_id.as_deref());
    harness_launcher_preflight(preset_id, cmd.runtime.as_str(), None)?;
    let exe = headless_wrapper_executable()?;
    let (command, harness_key) =
        build_warm_standby_command(hub_url, cmd, auth_broker_url, request_broker_url, &exe)?;
    let Some(shape) = StandbyShape::of(&command) else {
        return Ok(());
    };
    let meta = StandbySlotMeta {
        space_id: Some(cmd.space_id.clone()),
        harness: harness_key,
        agent_name: cmd.agent_name.clone(),
        agent_preset_id: cmd
            .harness
            .as_ref()
            .map(|h| h.id.clone())
            .or_else(|| cmd.agent_preset_id.clone()),
        model: cmd.requested_model.clone(),
        effort: cmd.requested_effort.clone(),
        started_at: unix_millis_now().to_string(),
    };
    warm_standby_slot_now(shape, meta, cmd.prewarm_inference);
    Ok(())
}

#[cfg(test)]
mod standby_pool_tests {
    use super::*;

    static STANDBY_POOL_TEST_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    fn acp_command(run_id: &str, channel: &str) -> std::process::Command {
        let mut cmd = std::process::Command::new("/bin/sh");
        cmd.args(["-c", "true"])
            .env("XMATRIX_ACP", "1")
            .env("XMATRIX_AGENT_NAME", "antigravity")
            .env("XMATRIX_RUN_ID", run_id)
            .env("XMATRIX_AGENT_ID", format!("{channel}:{run_id}"))
            .env(
                "XMATRIX_AGENT_IDENTITY_ID_OVERRIDE",
                format!("{channel}:{run_id}"),
            )
            .env("XMATRIX_AUTO_JOIN_CHANNEL_ID", channel)
            .env("XMATRIX_RESUME_SESSION_KEY", format!("resume:{run_id}"))
            .env("XMATRIX_SPAWN_CWD", format!("/managed/{run_id}"))
            .env(
                runtime_wake_metrics::RUN_SPAWNED_AT_ENV,
                run_id.len().to_string(),
            )
            .env(DAEMON_AUTH_CAPABILITY_ENV, format!("cap-{run_id}"))
            .env_remove("XMATRIX_TOKEN")
            .current_dir(std::env::temp_dir().join(run_id.replace(':', "-")));
        cmd
    }

    #[test]
    fn standby_shape_gating_env_filtering_and_preset_matching() {
        assert_eq!(
            (standby_refill_delay(true), standby_refill_delay(false)),
            (Duration::ZERO, STANDBY_REFILL_DELAY)
        );
        let first = StandbyShape::of(&acp_command("run:1", "channel-a")).unwrap();
        assert_eq!(
            first,
            StandbyShape::of(&acp_command("run:22", "channel-b")).unwrap()
        );
        assert!(
            !first
                .env
                .contains_key(std::ffi::OsStr::new("XMATRIX_RUN_ID"))
                && !first
                    .env
                    .contains_key(std::ffi::OsStr::new(DAEMON_AUTH_CAPABILITY_ENV))
        );
        assert_eq!(
            first.env.get(std::ffi::OsStr::new("XMATRIX_TOKEN")),
            Some(&None)
        );
        let mut other = acp_command("run:3", "channel-a");
        other.env("XMATRIX_AGENT_ACCESS", "ask");
        assert_ne!(StandbyShape::of(&other), Some(first));

        // Continuing/handoff/plain-pty never use standby; codex & claude do.
        for (env_k, env_v, expected) in [
            ("XMATRIX_RESUME_REQUESTED", "1", false),
            ("XMATRIX_HANDOFF_SESSION_DIR", "/tmp/h", false),
        ] {
            let mut c = acp_command("run:1", "channel-a");
            c.env(env_k, env_v);
            assert_eq!(StandbyShape::of(&c).is_some(), expected);
        }
        let mut pty = std::process::Command::new("/bin/sh");
        pty.env("XMATRIX_RUN_ID", "run:1");
        assert!(StandbyShape::of(&pty).is_none());

        let mut env_cmd = acp_command("run:1", "channel-a");
        env_cmd.env("PATH", "/usr/bin");
        let env = standby_run_env(&env_cmd);
        assert!(
            env.get("XMATRIX_RUN_ID").map(String::as_str) == Some("run:1")
                && !env.contains_key("PATH")
                && !env.contains_key("XMATRIX_TOKEN")
        );

        let (agy, claude, codex) = (
            xmatrix_cli_agent::agent_preset_by_id("antigravity").unwrap(),
            xmatrix_cli_agent::agent_preset_by_id("claude").unwrap(),
            xmatrix_cli_agent::agent_preset_by_id("codex").unwrap(),
        );
        let mut agy_c = acp_command("run:1", "c");
        agy_c.env("XMATRIX_AGENT_PRESET_ID", "antigravity");
        let agy_s = StandbyShape::of(&agy_c).unwrap();
        assert!(agy_s.matches_preset(agy) && !agy_s.matches_preset(claude));
        let mut claude_c = std::process::Command::new("/bin/sh");
        claude_c.args(["claude"]).env("XMATRIX_CLAUDE_PRINT", "1");
        let claude_s = StandbyShape::of(&claude_c).unwrap();
        assert!(claude_s.matches_preset(claude) && !claude_s.matches_preset(codex));
        let mut codex_c = std::process::Command::new("/bin/sh");
        codex_c.args(["codex"]).env("XMATRIX_CODEX_APP", "1");
        let codex_s = StandbyShape::of(&codex_c).unwrap();
        assert!(codex_s.matches_preset(codex) && !codex_s.matches_preset(claude));
    }

    #[cfg(unix)]
    #[test]
    fn standby_slot_receives_its_run_on_stdin_only_after_ready() {
        let _guard = STANDBY_POOL_TEST_LOCK
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let dir = xmatrix_test_support::TempDir::new("standby");
        let received = dir.join("received");
        let mut tmpl = std::process::Command::new("/bin/sh");
        tmpl.args([
            "-c",
            &format!(
                "read line; printf '%s' \"$line\" > '{}'",
                received.display()
            ),
        ])
        .env("XMATRIX_ACP", "1");
        let shape = StandbyShape::of(&tmpl).unwrap();
        let files = DaemonRunFiles {
            status_file_path: dir.join("slot.status.json"),
            stdout_log_path: dir.join("slot.out.log"),
            stderr_log_path: dir.join("slot.err.log"),
        };
        let mut child = std::process::Command::new(&shape.program)
            .args(&shape.args)
            .stdin(std::process::Stdio::piped())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        STANDBY_POOL.lock().unwrap().slots.push(StandbySlot {
            shape: shape.clone(),
            meta: StandbySlotMeta::from_shape(&shape),
            cwd: dir.join("slot-cwd"),
            child,
            stdin: Some(stdin),
            files: files.clone(),
            started: Instant::now(),
        });
        let mut launch = std::process::Command::new("/bin/sh");
        launch
            .args(shape.args.clone())
            .env("XMATRIX_ACP", "1")
            .env("XMATRIX_RUN_ID", "run:claimed");
        assert!(claim_standby_slot(&shape, &launch, None).is_none());
        std::fs::write(
            &files.status_file_path,
            serde_json::json!({ "phase": STANDBY_READY_PHASE }).to_string(),
        )
        .unwrap();
        let mut claimed = claim_standby_slot(&shape, &launch, None).unwrap().child;
        assert!(claimed.wait().unwrap().success());
        let env: BTreeMap<String, String> =
            serde_json::from_str(&std::fs::read_to_string(&received).unwrap()).unwrap();
        assert_eq!(
            env.get("XMATRIX_RUN_ID").map(String::as_str),
            Some("run:claimed")
        );
        assert_eq!(
            env.get("XMATRIX_SPAWN_CWD"),
            Some(&dir.join("slot-cwd").display().to_string())
        );
        assert!(
            !STANDBY_POOL
                .lock()
                .unwrap()
                .slots
                .iter()
                .any(|s| s.shape == shape)
        );
    }

    #[test]
    fn warm_standby_shapes_deduplication_and_pool_limit() {
        let _guard = STANDBY_POOL_TEST_LOCK
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let mut cmd = xmatrix_cli_core::machine_daemon_connection::MachineDaemonWarmStandby {
            request_id: "warm-1".into(),
            space_id: "space-1".into(),
            owner_user_id: "u1".into(),
            machine_id: "m1".into(),
            agent_name: "claude".into(),
            runtime: "claude".into(),
            runtime_args: None,
            agent_backend: None,
            agent_preset_id: Some("claude".into()),
            harness: Some(
                xmatrix_cli_core::machine_daemon_connection::AgentHarnessSpec {
                    id: "claude".into(),
                    agent_type: "claude".into(),
                    backend: "claude-print".into(),
                    runtime: "claude".into(),
                    default_args: vec!["--verbose".into()],
                    acp_args: None,
                    launcher_names: vec!["claude".into()],
                    classic_config_dirs: vec![],
                    install_hint: None,
                },
            ),
            agent_acp_args: None,
            access: Some(
                xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant {
                    mode: "full".into(),
                    args: vec!["--dangerously-skip-permissions".into()],
                    env: BTreeMap::new(),
                    session: BTreeMap::new(),
                    approves_requests: true,
                },
            ),
            role_initial_prompt: None,
            bootstrap_prompts: None,
            working_mode: None,
            space_rules_page_id: None,
            connected_apps: None,
            requested_model: Some("claude-sonnet-4-6".into()),
            requested_effort: Some("medium".into()),
            prewarm_inference: true,
        };
        let exe = std::path::PathBuf::from("/usr/local/bin/xmatrix");
        let (built, key) =
            build_warm_standby_command("https://hub.example", &cmd, None, None, &exe).unwrap();
        assert_eq!(key, "claude");
        let shape = StandbyShape::of(&built).unwrap();
        assert!(
            shape
                .args
                .iter()
                .any(|a| a == "--dangerously-skip-permissions")
                && shape.args.iter().any(|a| a == "--verbose")
        );
        assert_eq!(
            shape
                .env
                .get(std::ffi::OsStr::new("XMATRIX_CLAUDE_PRINT"))
                .and_then(|v| v.as_deref()),
            Some(std::ffi::OsStr::new("1"))
        );
        let meta = StandbySlotMeta::from_shape(&shape);
        assert_eq!(
            (
                meta.space_id.as_deref(),
                meta.model.as_deref(),
                meta.effort.as_deref()
            ),
            (Some("space-1"), Some("claude-sonnet-4-6"), Some("medium"))
        );

        let mut passive = cmd.clone();
        passive.requested_model = None;
        passive.requested_effort = None;
        let passive_shape = StandbyShape::of(
            &build_warm_standby_command("https://hub.example", &passive, None, None, &exe)
                .unwrap()
                .0,
        )
        .unwrap();
        cmd.requested_model = Some("claude-opus-4-6".into());
        cmd.requested_effort = Some("high".into());
        let switched_shape = StandbyShape::of(
            &build_warm_standby_command("https://hub.example", &cmd, None, None, &exe)
                .unwrap()
                .0,
        )
        .unwrap();
        assert!(shape != switched_shape && passive_shape != switched_shape);
        let StandbyReservation::Reserved { guard: g1, .. } =
            reserve_standby_slot(&passive_shape, false)
        else {
            panic!("passive reserve")
        };
        let StandbyReservation::Reserved { guard: g2, .. } =
            reserve_standby_slot(&switched_shape, true)
        else {
            panic!("switched reserve")
        };
        drop((g2, g1));

        // 8 concurrent reservations of the same shape yield exactly 1; distinct shapes cap at STANDBY_POOL_LIMIT.
        let mut c = acp_command("run:1", "channel-a");
        c.env("XMATRIX_AGENT_NAME", "concurrent-dedupe-test");
        let s = StandbyShape::of(&c).unwrap();
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(8));
        let reserved = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let handles: Vec<_> = (0..8)
            .map(|_| {
                let (b, s, cnt) = (barrier.clone(), s.clone(), reserved.clone());
                std::thread::spawn(move || {
                    b.wait();
                    if let StandbyReservation::Reserved { guard, .. } =
                        reserve_standby_slot(&s, true)
                    {
                        cnt.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                        std::thread::sleep(Duration::from_millis(30));
                        drop(guard);
                    }
                })
            })
            .collect();
        for h in handles {
            h.join().unwrap();
        }
        assert_eq!(reserved.load(std::sync::atomic::Ordering::SeqCst), 1);

        let mut guards = Vec::new();
        for i in 0..5 {
            let mut c = acp_command("run:1", "channel-a");
            c.env("XMATRIX_AGENT_NAME", format!("limit-test-{i}"));
            if let StandbyReservation::Reserved { guard, .. } =
                reserve_standby_slot(&StandbyShape::of(&c).unwrap(), true)
            {
                guards.push(guard);
            }
        }
        assert_eq!(guards.len(), STANDBY_POOL_LIMIT);
    }

    #[cfg(unix)]
    #[test]
    fn standby_release_closes_stdin_for_a_graceful_wrapper_exit() {
        let dir = xmatrix_test_support::TempDir::new("standby-grace");
        let released = dir.join("released");
        let mut child = std::process::Command::new("/bin/sh")
            .args([
                "-c",
                &format!("read line; printf released > '{}'", released.display()),
            ])
            .stdin(std::process::Stdio::piped())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        stop_standby_process_within(&mut child, Some(stdin), Duration::from_secs(3));
        assert!(
            released.exists(),
            "wrapper must receive stdin EOF before any forced termination"
        );
    }

    #[cfg(unix)]
    #[test]
    #[ignore = "subprocess helper for detached standby descendant"]
    fn standby_detached_helper() {
        let Ok(pid_file) = std::env::var("XMATRIX_TEST_DETACHED_PID_FILE") else {
            return;
        };
        unsafe {
            libc::setsid();
        }
        std::fs::write(&pid_file, std::process::id().to_string()).unwrap();
        std::thread::sleep(Duration::from_secs(60));
    }

    #[cfg(unix)]
    #[test]
    fn standby_release_sweeps_a_descendant_that_detached_into_its_own_session() {
        let dir = xmatrix_test_support::TempDir::new("standby-detached");
        let pid_file = dir.join("detached.pid");
        let exe = std::env::current_exe().unwrap();
        let mut child = std::process::Command::new("/bin/sh")
            .args([
                "-c",
                &format!(
                    "'{}' --exact standby_pool_tests::standby_detached_helper --ignored & wait",
                    exe.display()
                ),
            ])
            .env("XMATRIX_TEST_DETACHED_PID_FILE", pid_file.display().to_string())
            .stdin(std::process::Stdio::piped())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        let deadline = Instant::now() + Duration::from_secs(5);
        while !pid_file.exists() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        let detached: u32 = std::fs::read_to_string(&pid_file)
            .unwrap()
            .trim()
            .parse()
            .unwrap();
        assert!(process_tree::process_alive(detached));
        let sid = unsafe { libc::getsid(detached as libc::pid_t) };
        assert_eq!(sid, detached as libc::pid_t, "helper must lead its own session");
        stop_standby_process_within(&mut child, Some(stdin), Duration::from_millis(100));
        let deadline = Instant::now() + Duration::from_secs(5);
        while process_tree::process_alive(detached) && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(
            !process_tree::process_alive(detached),
            "a wrapper's detached descendant must not be left orphaned"
        );
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn app_server_shutdown_sweeps_a_detached_descendant() {
        let dir = xmatrix_test_support::TempDir::new("app-server-detached");
        let pid_file = dir.join("detached.pid");
        let exe = std::env::current_exe().unwrap();
        let mut command = tokio::process::Command::new("/bin/sh");
        command
            .args([
                "-c",
                &format!(
                    "'{}' --exact standby_pool_tests::standby_detached_helper --ignored & wait",
                    exe.display()
                ),
            ])
            .env("XMATRIX_TEST_DETACHED_PID_FILE", pid_file.display().to_string())
            .stdin(std::process::Stdio::piped());
        process_tree::configure_tokio_process_tree(&mut command);
        let mut child = command.spawn().unwrap();
        let mut tree = process_tree::guard_tokio_child(&mut child).unwrap();
        let deadline = Instant::now() + Duration::from_secs(5);
        while !pid_file.exists() && Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        let detached: u32 = std::fs::read_to_string(&pid_file)
            .unwrap()
            .trim()
            .parse()
            .unwrap();
        assert!(process_tree::process_alive(detached));
        super::terminate_app_server(&mut tree, &mut child).await;
        let deadline = Instant::now() + Duration::from_secs(5);
        while process_tree::process_alive(detached) && Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        assert!(
            !process_tree::process_alive(detached),
            "shutdown must sweep a descendant that detached into its own session"
        );
    }
}
