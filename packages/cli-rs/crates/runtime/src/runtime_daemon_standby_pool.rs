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
    /// The shape of `command`, when a slot could serve it: an ACP harness or
    /// Claude Code, starting fresh work. Only a launch into an xMatrix-managed
    /// directory asks: the slot's own managed directory becomes its Run's,
    /// which is what lets Claude Code, which takes its project directory
    /// when it starts, be started before its Run.
    fn of(command: &std::process::Command) -> Option<Self> {
        let mut env = BTreeMap::new();
        for (key, value) in command.get_envs() {
            env.insert(key.to_os_string(), value.map(std::ffi::OsStr::to_os_string));
        }
        let set = |key: &str| env.get(std::ffi::OsStr::new(key)).is_some_and(Option::is_some);
        if !(set("XMATRIX_ACP")
            || set("XMATRIX_GROK_APP")
            || set("XMATRIX_CLAUDE_PRINT")
            || set("XMATRIX_CODEX_APP"))
        {
            return None;
        }
        if STANDBY_EXCLUDING_ENV.iter().any(|key| set(key)) {
            return None;
        }
        for key in STANDBY_PER_RUN_ENV {
            env.remove(std::ffi::OsStr::new(key));
        }
        Some(Self {
            program: command.get_program().to_os_string(),
            args: command.get_args().map(std::ffi::OsStr::to_os_string).collect(),
            env,
        })
    }

    /// Whether a waiting slot of this shape runs `preset`'s harness.
    fn matches_preset(&self, preset: &xmatrix_cli_agent::AgentPreset) -> bool {
        if let Some(Some(id)) = self.env.get(std::ffi::OsStr::new("XMATRIX_AGENT_PRESET_ID")) {
            return id == preset.id.as_str();
        }
        let has_env = |key: &str| {
            self.env
                .get(std::ffi::OsStr::new(key))
                .is_some_and(Option::is_some)
        };
        if (preset.id == "codex" && has_env("XMATRIX_CODEX_APP"))
            || (preset.id == "claude" && has_env("XMATRIX_CLAUDE_PRINT"))
            || (preset.id == "grok" && has_env("XMATRIX_GROK_APP"))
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
            key.starts_with("XMATRIX_").then(|| (key.to_string(), value.to_string()))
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
        let env_str = |key: &str| {
            shape
                .env
                .get(std::ffi::OsStr::new(key))
                .and_then(|v| v.as_deref())
                .and_then(std::ffi::OsStr::to_str)
                .map(str::trim)
                .filter(|v| !v.is_empty())
                .map(str::to_string)
        };
        let space_id = env_str("XMATRIX_AGENT_REGISTRATION").and_then(|raw| {
            serde_json::from_str::<serde_json::Value>(&raw)
                .ok()
                .and_then(|v| {
                    v.get("spaceId")
                        .or_else(|| v.get("space_id"))
                        .and_then(serde_json::Value::as_str)
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string)
                })
        });
        let preset_id = env_str("XMATRIX_AGENT_PRESET_ID");
        let harness = preset_id
            .clone()
            .or_else(|| {
                if env_str("XMATRIX_CODEX_APP").is_some() {
                    Some("codex".to_string())
                } else if env_str("XMATRIX_CLAUDE_PRINT").is_some() {
                    Some("claude".to_string())
                } else if env_str("XMATRIX_GROK_APP").is_some() {
                    Some("grok".to_string())
                } else {
                    env_str("XMATRIX_SPAWN_RUNTIME")
                }
            })
            .unwrap_or_else(|| "agent".to_string());
        let agent_name = env_str("XMATRIX_AGENT_NAME")
            .or_else(|| env_str("XMATRIX_AGENT_NAME_OVERRIDE"))
            .unwrap_or_else(|| harness.clone());
        Self {
            space_id,
            harness,
            agent_name,
            agent_preset_id: preset_id,
            model: env_str("XMATRIX_STANDBY_CLAUDE_MODEL"),
            effort: env_str("XMATRIX_STANDBY_CLAUDE_EFFORT"),
            started_at: unix_millis_now().to_string(),
        }
    }
}

struct StandbySlot {
    shape: StandbyShape,
    meta: StandbySlotMeta,
    prewarm_inference: bool,
    /// The xMatrix-managed directory the slot works in, and its Run will.
    cwd: PathBuf,
    child: std::process::Child,
    stdin: std::process::ChildStdin,
    files: DaemonRunFiles,
    started: Instant,
    #[cfg(windows)]
    bootstrap: (xmatrix_windows_continuity::InheritedControlPipe, String),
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
static STANDBY_POOL_GENERATION: std::sync::atomic::AtomicU64 =
    std::sync::atomic::AtomicU64::new(0);

fn set_standby_status_relay(relay: Option<SharedMachineDaemonConnection>) {
    *STANDBY_STATUS_RELAY.lock_unpoisoned() = relay;
    publish_standby_status_now();
}

fn standby_slot_is_ready(status_file_path: &Path) -> bool {
    let Ok(raw) = std::fs::read_to_string(status_file_path) else {
        return false;
    };
    let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return false;
    };
    value.get("phase").and_then(serde_json::Value::as_str) == Some(STANDBY_READY_PHASE)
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

fn watch_standby_slot_readiness(status_file_path: PathBuf) {
    let Ok(handle) = tokio::runtime::Handle::try_current() else {
        return;
    };
    handle.spawn(async move {
        let mut ready_published = false;
        for _ in 0..240 {
            tokio::time::sleep(Duration::from_millis(150)).await;
            let tracked = {
                let mut pool = STANDBY_POOL.lock_unpoisoned();
                let before = pool.slots.len();
                prune_standby_slots(&mut pool.slots);
                let pruned = pool.slots.len() != before;
                let still_present = pool
                    .slots
                    .iter()
                    .any(|slot| slot.files.status_file_path == status_file_path);
                (still_present, pruned)
            };
            if !tracked.0 {
                publish_standby_status_now();
                return;
            }
            if standby_slot_is_ready(&status_file_path) {
                publish_standby_status_now();
                ready_published = true;
                break;
            }
            if tracked.1 {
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
            let still_present = {
                let mut pool = STANDBY_POOL.lock_unpoisoned();
                let before = pool.slots.len();
                prune_standby_slots(&mut pool.slots);
                let present = pool
                    .slots
                    .iter()
                    .any(|slot| slot.files.status_file_path == status_file_path);
                if pool.slots.len() != before {
                    drop(pool);
                    publish_standby_status_now();
                    if !present {
                        return;
                    }
                    continue;
                }
                present
            };
            if !still_present {
                publish_standby_status_now();
                return;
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
    for mut slot in removed {
        let _ = slot.child.kill();
        let _ = slot.child.wait();
        let _ = std::fs::remove_dir_all(&slot.cwd);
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
        if alive && !fresh {
            let _ = slot.child.kill();
            let _ = slot.child.wait();
        }
        if !(alive && fresh) {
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
        // Never queue a live first user message behind an unfinished static
        // `ready` pre-inference turn; claim prewarmed slots only once ready.
        let index = pool.slots.iter().position(|slot| {
            &slot.shape == shape
                && (!slot.prewarm_inference || standby_slot_is_ready(&slot.files.status_file_path))
        })?;
        pool.slots.swap_remove(index)
    };
    // The Run works in the slot's managed directory, where its harness is.
    let cwd = slot.cwd.display().to_string();
    run_env.insert("XMATRIX_SPAWN_CWD".into(), cwd.clone());
    run_env.insert(run_worktree::SPAWN_WORKSPACE_CWD_ENV.into(), cwd);
    let mut line = serde_json::to_string(&run_env).ok()?;
    line.push('\n');
    if slot.stdin.write_all(line.as_bytes()).and_then(|()| slot.stdin.flush()).is_err() {
        let _ = slot.child.kill();
        let _ = slot.child.wait();
        return None;
    }
    drop(slot.stdin);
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
            let _ = slot.child.kill();
            let _ = slot.child.wait();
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
                eprintln!("{} standby slot not authorized: {err}", "⚠".yellow().bold());
                let _ = slot.child.kill();
                let _ = slot.child.wait();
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
                eprintln!("{} standby slot not started: {err}", "⚠".yellow().bold());
            }
        });
    });
}

/// Proactively warm one standby slot requested by the Hub when a person opens
/// a new Flow or switches the Flow's standby collaborator.
fn warm_standby_slot_now(
    shape: StandbyShape,
    meta: StandbySlotMeta,
    prewarm_inference: bool,
) {
    if !standby_pool_enabled() {
        return;
    }
    let generation = STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst);
    tokio::task::spawn_blocking(move || {
        if generation != STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst) {
            return;
        }
        if let Err(err) = start_standby_slot(shape, generation, Some(meta), prewarm_inference, true) {
            eprintln!("{} proactive standby slot not started: {err}", "⚠".yellow().bold());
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
    if let Some(mut old) = evicted {
        let _ = old.child.kill();
        let _ = old.child.wait();
        let _ = std::fs::remove_dir_all(&old.cwd);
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
    if prewarm_inference {
        command.env("XMATRIX_STANDBY_PREWARM_INFERENCE", "1");
    } else {
        command.env_remove("XMATRIX_STANDBY_PREWARM_INFERENCE");
    }
    let meta = meta_override.unwrap_or_else(|| StandbySlotMeta::from_shape(&shape));
    // A Windows wrapper is authorized over this pipe once claimed.
    #[cfg(windows)]
    let mut bootstrap = {
        let control = xmatrix_windows_continuity::InheritedControlPipe::create().map_err(
            |error| CliError::Launch(format!("standby bootstrap pipe creation failed: {error}")),
        )?;
        let nonce = uuid::Uuid::new_v4().simple().to_string();
        control
            .child_handles()
            .map_err(|error| {
                CliError::Launch(format!("standby bootstrap handles are unavailable: {error}"))
            })?
            .apply(&mut command);
        command.env("XMATRIX_RUN_BOOTSTRAP_NONCE", &nonce);
        (control, nonce)
    };
    detach_daemon_child_process(&mut command);
    let mut child = command
        .spawn()
        .map_err(|err| CliError::Launch(format!("standby slot spawn failed: {err}")))?;
    #[cfg(windows)]
    bootstrap.0.release_child_handles();
    let Some(stdin) = child.stdin.take() else {
        let _ = child.kill();
        let _ = child.wait();
        return Err(CliError::Launch("standby slot has no stdin".into()));
    };
    let mut pool = STANDBY_POOL.lock_unpoisoned();
    if let Some(reserved_shape) = inflight_guard.disarm() {
        StandbyInflightGuard::release_from(&mut pool, &reserved_shape);
    }
    if STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst) != generation {
        drop(pool);
        drop(stdin);
        let _ = child.kill();
        let _ = child.wait();
        let _ = std::fs::remove_dir_all(&cwd);
        return Ok(());
    }
    let status_file_path = files.status_file_path.clone();
    pool.slots.push(StandbySlot {
        shape,
        meta,
        prewarm_inference,
        cwd,
        child,
        stdin,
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
    let runtime = cmd.runtime.as_str();
    let agent_name = cmd.agent_name.as_str();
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

    let auto_update = runtime_daemon_harness_policy::spawn_auto_update_overrides(
        agent_preset_id.as_deref(),
        agent_backend.as_deref(),
        &daemon_isolated_runtime_args(runtime, &raw_runtime_args)?,
        &raw_acp_args,
    );
    let runtime_args = auto_update.runtime_args;
    let mut local_env = apply_authoritative_agent_execution_env(
        apply_spawn_connected_apps(
            apply_spawn_space_rules(
                apply_spawn_working_mode(
                    apply_spawn_initial_prompt(BTreeMap::new(), cmd.role_initial_prompt.as_deref()),
                    cmd.working_mode.as_deref(),
                )?,
                cmd.space_rules_page_id.as_deref(),
            )?,
            &connected_apps,
        )?,
        agent_backend.as_deref(),
        agent_preset_id.as_deref(),
        &auto_update.acp_args,
    )?;
    local_env = apply_spawn_bootstrap_prompts(local_env, cmd.bootstrap_prompts.as_ref())?;
    local_env.extend(auto_update.env);
    if let Some(access) = access.as_ref() {
        local_env = apply_spawn_access(local_env, access)?;
    }
    let harness_key = agent_preset_id.as_deref().unwrap_or(runtime).to_string();
    let registration_key = xmatrix_cli_core::agent_registration::SpaceAgentRegistrationKey {
        space_id: cmd.space_id.clone(),
        owner_user_id: cmd.owner_user_id.clone(),
        machine_id: cmd.machine_id.clone(),
        harness: harness_key.clone(),
    };
    local_env.insert(
        "XMATRIX_AGENT_REGISTRATION".into(),
        serde_json::to_string(&registration_key)?,
    );
    let mut command = std::process::Command::new(exe);
    clear_spawn_inherited_env(&mut command);
    command
        .arg(runtime)
        .args(&runtime_args)
        .env("XMATRIX_HUB_URL", hub_url)
        .env("XMATRIX_HEADLESS", "1")
        .env("XMATRIX_AGENT_NAME_OVERRIDE", agent_name)
        .env("XMATRIX_AGENT_NAME", agent_name)
        .env("XMATRIX_SPAWN_RUNTIME", runtime);
    if let Some(profile_id) = config::active_profile_context().map(|profile| profile.id) {
        command.env("XMATRIX_RUN_PROFILE_ID", profile_id.as_str());
    }
    apply_spawn_local_and_backend_env(
        &mut command,
        runtime,
        &runtime_args,
        &auto_update.remove_env,
        &local_env,
        &cmd.owner_user_id,
        exe,
    )?;
    apply_standby_claude_model_effort_env(
        &mut command,
        cmd.requested_model.as_deref(),
        cmd.requested_effort.as_deref(),
    );
    if let Some(url) = auth_broker_url {
        command.env(DAEMON_AUTH_URL_ENV, url);
    } else {
        command.env_remove(DAEMON_AUTH_URL_ENV);
    }
    command.env_remove(DAEMON_AUTH_CAPABILITY_ENV);
    command.env_remove(git_credential::GIT_CREDENTIAL_CAPABILITY_ENV);
    if let Some(url) = request_broker_url {
        command.env(DAEMON_REQUEST_URL_ENV, url);
    } else {
        command.env_remove(DAEMON_REQUEST_URL_ENV);
    }
    command.env_remove(DAEMON_REQUEST_CAPABILITY_ENV);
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

    /// Serializes tests that mutate the process-global `STANDBY_POOL` while
    /// preserving multi-threaded concurrency inside each test case.
    static STANDBY_POOL_TEST_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    #[test]
    fn consumed_slot_refills_without_competing_with_a_cold_boot() {
        assert_eq!(standby_refill_delay(true), Duration::ZERO);
        assert_eq!(standby_refill_delay(false), STANDBY_REFILL_DELAY);
    }

    fn acp_command(run_id: &str, channel: &str) -> std::process::Command {
        let mut command = std::process::Command::new("/bin/sh");
        command
            .args(["-c", "true"])
            .env("XMATRIX_ACP", "1")
            .env("XMATRIX_AGENT_NAME", "antigravity")
            .env("XMATRIX_RUN_ID", run_id)
            .env("XMATRIX_AGENT_ID", format!("{channel}:{run_id}"))
            .env("XMATRIX_AGENT_IDENTITY_ID_OVERRIDE", format!("{channel}:{run_id}"))
            .env("XMATRIX_AUTO_JOIN_CHANNEL_ID", channel)
            .env("XMATRIX_RESUME_SESSION_KEY", format!("resume:{run_id}"))
            .env("XMATRIX_SPAWN_CWD", format!("/managed/{run_id}"))
            .env(runtime_wake_metrics::RUN_SPAWNED_AT_ENV, run_id.len().to_string())
            .env(DAEMON_AUTH_CAPABILITY_ENV, format!("cap-{run_id}"))
            .env_remove("XMATRIX_TOKEN")
            .current_dir(std::env::temp_dir().join(run_id.replace(':', "-")));
        command
    }

    #[test]
    fn launches_differing_only_in_their_run_share_a_shape() {
        // Each fresh launch has its own identity, resume key and directory.
        let first = StandbyShape::of(&acp_command("run:1", "channel-a")).expect("acp");
        let second = StandbyShape::of(&acp_command("run:22", "channel-b")).expect("acp");
        assert_eq!(first, second);
        assert!(!first.env.contains_key(std::ffi::OsStr::new("XMATRIX_RUN_ID")));
        assert!(!first.env.contains_key(std::ffi::OsStr::new(DAEMON_AUTH_CAPABILITY_ENV)));
        // A removal is part of the shape too.
        assert_eq!(first.env.get(std::ffi::OsStr::new("XMATRIX_TOKEN")), Some(&None));

        let mut other = acp_command("run:3", "channel-a");
        other.env("XMATRIX_AGENT_ACCESS", "ask");
        assert_ne!(StandbyShape::of(&other), Some(first));
    }

    #[test]
    fn continuing_work_and_non_acp_harnesses_never_use_a_slot() {
        assert!(StandbyShape::of(&acp_command("run:1", "channel-a")).is_some());
        let mut resumed = acp_command("run:1", "channel-a");
        resumed.env("XMATRIX_RESUME_REQUESTED", "1");
        assert!(StandbyShape::of(&resumed).is_none());
        let mut handoff = acp_command("run:1", "channel-a");
        handoff.env("XMATRIX_HANDOFF_SESSION_DIR", "/tmp/handoff");
        assert!(StandbyShape::of(&handoff).is_none());
        let mut codex = std::process::Command::new("/bin/sh");
        codex.env("XMATRIX_CODEX_APP", "1").env("XMATRIX_RUN_ID", "run:1");
        assert!(StandbyShape::of(&codex).is_some());
        let mut pty = std::process::Command::new("/bin/sh");
        pty.env("XMATRIX_RUN_ID", "run:1");
        assert!(StandbyShape::of(&pty).is_none());
        let mut claude = std::process::Command::new("/bin/sh");
        claude.env("XMATRIX_CLAUDE_PRINT", "1").env("XMATRIX_RUN_ID", "run:1");
        assert!(StandbyShape::of(&claude).is_some());
    }

    #[test]
    fn a_slot_is_handed_only_its_runs_xmatrix_environment() {
        let mut command = acp_command("run:1", "channel-a");
        command.env("PATH", "/usr/bin");
        let env = standby_run_env(&command);
        assert_eq!(env.get("XMATRIX_RUN_ID").map(String::as_str), Some("run:1"));
        assert!(!env.contains_key("PATH"));
        assert!(!env.contains_key("XMATRIX_TOKEN"));
    }

    #[cfg(unix)]
    fn push_unix_test_slot(
        dir: &Path,
        shell_cmd: &str,
        agent_name: Option<&str>,
        prewarm_inference: bool,
    ) -> (StandbyShape, DaemonRunFiles) {
        let mut template = std::process::Command::new("/bin/sh");
        template.args(["-c", shell_cmd]).env("XMATRIX_ACP", "1");
        if let Some(name) = agent_name {
            template.env("XMATRIX_AGENT_NAME", name);
        }
        let shape = StandbyShape::of(&template).unwrap();
        let files = DaemonRunFiles {
            status_file_path: dir.join("slot.status.json"),
            stdout_log_path: dir.join("slot.out.log"),
            stderr_log_path: dir.join("slot.err.log"),
        };
        let mut slot_command = std::process::Command::new(&shape.program);
        slot_command
            .args(&shape.args)
            .stdin(std::process::Stdio::piped());
        let mut child = slot_command.spawn().unwrap();
        let stdin = child.stdin.take().unwrap();
        STANDBY_POOL.lock().unwrap().slots.push(StandbySlot {
            shape: shape.clone(),
            meta: StandbySlotMeta::from_shape(&shape),
            prewarm_inference,
            cwd: dir.join("slot-cwd"),
            child,
            stdin,
            files: files.clone(),
            started: Instant::now(),
        });
        (shape, files)
    }

    #[cfg(unix)]
    #[test]
    fn a_claimed_slot_receives_its_run_on_stdin() {
        let _guard = STANDBY_POOL_TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let dir = std::env::temp_dir().join(format!("xm-standby-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let received = dir.join("received");
        let (shape, _) = push_unix_test_slot(
            &dir,
            &format!("read line; printf '%s' \"$line\" > '{}'", received.display()),
            None,
            false,
        );

        let mut launch = std::process::Command::new("/bin/sh");
        launch
            .args(shape.args.clone())
            .env("XMATRIX_ACP", "1")
            .env("XMATRIX_RUN_ID", "run:claimed");
        let mut child = claim_standby_slot(&shape, &launch, None).expect("claimed").child;
        assert!(child.wait().unwrap().success());
        let line = std::fs::read_to_string(&received).unwrap();
        let env: BTreeMap<String, String> = serde_json::from_str(&line).unwrap();
        assert_eq!(env.get("XMATRIX_RUN_ID").map(String::as_str), Some("run:claimed"));
        // The Run works where the slot's harness already is.
        let slot_cwd = dir.join("slot-cwd").display().to_string();
        assert_eq!(env.get("XMATRIX_SPAWN_CWD"), Some(&slot_cwd));
        assert!(
            !STANDBY_POOL.lock().unwrap().slots.iter().any(|slot| slot.shape == shape),
            "a claimed slot leaves the pool"
        );
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn standby_shape_matches_its_preset_by_preset_id_backend_or_launcher() {
        let antigravity = xmatrix_cli_agent::agent_preset_by_id("antigravity").unwrap();
        let claude = xmatrix_cli_agent::agent_preset_by_id("claude").unwrap();
        let codex = xmatrix_cli_agent::agent_preset_by_id("codex").unwrap();

        let mut agy_cmd = acp_command("run:1", "channel-a");
        agy_cmd.env("XMATRIX_AGENT_PRESET_ID", "antigravity");
        let agy_shape = StandbyShape::of(&agy_cmd).unwrap();
        assert!(agy_shape.matches_preset(antigravity));
        assert!(!agy_shape.matches_preset(claude));

        let mut claude_cmd = std::process::Command::new("/bin/sh");
        claude_cmd
            .args(["claude"])
            .env("XMATRIX_CLAUDE_PRINT", "1");
        let claude_shape = StandbyShape::of(&claude_cmd).unwrap();
        assert!(claude_shape.matches_preset(claude));
        assert!(!claude_shape.matches_preset(codex));

        let mut codex_cmd = std::process::Command::new("/bin/sh");
        codex_cmd.args(["codex"]).env("XMATRIX_CODEX_APP", "1");
        let codex_shape = StandbyShape::of(&codex_cmd).unwrap();
        assert!(codex_shape.matches_preset(codex));
        assert!(!codex_shape.matches_preset(claude));
    }

    #[cfg(unix)]
    #[test]
    fn prewarm_inference_slot_is_not_claimed_until_standby_ready() {
        let _guard = STANDBY_POOL_TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let dir = std::env::temp_dir().join(format!("xm-standby-prewarm-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let (shape, files) = push_unix_test_slot(&dir, "read line", Some("prewarm-test"), true);

        let mut launch = std::process::Command::new("/bin/sh");
        launch
            .args(shape.args.clone())
            .env("XMATRIX_ACP", "1")
            .env("XMATRIX_AGENT_NAME", "prewarm-test")
            .env("XMATRIX_RUN_ID", "run:live-1");
        // While static pre-inference is still running (no standby_ready status),
        // claiming must skip this slot so the user's message never blocks behind it.
        assert!(claim_standby_slot(&shape, &launch, None).is_none());

        // Once the wrapper finishes prewarm and marks standby_ready, claim succeeds.
        std::fs::write(
            &files.status_file_path,
            serde_json::json!({ "phase": STANDBY_READY_PHASE }).to_string(),
        )
        .unwrap();
        let mut claimed = claim_standby_slot(&shape, &launch, None)
            .expect("ready prewarm slot must be claimable")
            .child;
        assert!(claimed.wait().unwrap().success());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn warm_standby_applies_harness_defaults_and_access_args() {
        let _guard = STANDBY_POOL_TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let harness = xmatrix_cli_core::machine_daemon_connection::AgentHarnessSpec {
            id: "claude".into(),
            agent_type: "claude".into(),
            backend: "claude-print".into(),
            runtime: "claude".into(),
            default_args: vec!["--verbose".into()],
            acp_args: None,
            launcher_names: vec!["claude".into()],
            classic_config_dirs: vec![],
            install_hint: None,
        };
        let access = xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant {
            mode: "full".into(),
            args: vec!["--dangerously-skip-permissions".into()],
            env: BTreeMap::new(),
            session: BTreeMap::new(),
            approves_requests: true,
        };
        let cmd = xmatrix_cli_core::machine_daemon_connection::MachineDaemonWarmStandby {
            request_id: "warm-1".into(),
            space_id: "space-1".into(),
            owner_user_id: "user-1".into(),
            machine_id: "machine-1".into(),
            agent_name: "claude".into(),
            runtime: "claude".into(),
            runtime_args: None,
            agent_backend: None,
            agent_preset_id: Some("claude".into()),
            harness: Some(harness),
            agent_acp_args: None,
            access: Some(access),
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
        let (built, harness_key) =
            build_warm_standby_command("https://hub.example", &cmd, None, None, &exe).unwrap();
        assert_eq!(harness_key, "claude");
        let shape = StandbyShape::of(&built).expect("claude shape");
        assert!(shape
            .args
            .iter()
            .any(|arg| arg == "--dangerously-skip-permissions"));
        assert!(shape.args.iter().any(|arg| arg == "--verbose"));
        assert_eq!(
            shape
                .env
                .get(std::ffi::OsStr::new("XMATRIX_CLAUDE_PRINT"))
                .and_then(|v| v.as_deref()),
            Some(std::ffi::OsStr::new("1"))
        );
        let meta = StandbySlotMeta::from_shape(&shape);
        assert_eq!(meta.space_id.as_deref(), Some("space-1"));
        assert_eq!(meta.model.as_deref(), Some("claude-sonnet-4-6"));
        assert_eq!(meta.effort.as_deref(), Some("medium"));

        // Different Claude model/effort must produce distinct shapes so a
        // passive default refill never blocks warming another model/effort.
        let mut passive_cmd = cmd.clone();
        passive_cmd.requested_model = None;
        passive_cmd.requested_effort = None;
        let (passive_built, _) =
            build_warm_standby_command("https://hub.example", &passive_cmd, None, None, &exe)
                .unwrap();
        let passive_shape = StandbyShape::of(&passive_built).expect("passive claude shape");

        let mut switched_cmd = cmd;
        switched_cmd.requested_model = Some("claude-opus-4-6".into());
        switched_cmd.requested_effort = Some("high".into());
        let (switched_built, _) =
            build_warm_standby_command("https://hub.example", &switched_cmd, None, None, &exe)
                .unwrap();
        let switched_shape = StandbyShape::of(&switched_built).expect("switched claude shape");

        assert_ne!(shape, switched_shape);
        assert_ne!(passive_shape, switched_shape);
        let passive_guard = match reserve_standby_slot(&passive_shape, false) {
            StandbyReservation::Reserved { guard, .. } => guard,
            _ => panic!("passive slot should reserve cleanly"),
        };
        let switched_guard = match reserve_standby_slot(&switched_shape, true) {
            StandbyReservation::Reserved { guard, .. } => guard,
            _ => panic!("switched model/effort slot must not be blocked by passive slot"),
        };
        drop(switched_guard);
        drop(passive_guard);
    }

    #[test]
    fn concurrent_reservations_deduplicate_same_shape_and_enforce_pool_limit() {
        let _guard = STANDBY_POOL_TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let mut cmd = acp_command("run:1", "channel-a");
        cmd.env("XMATRIX_AGENT_NAME", "concurrent-dedupe-test");
        let shape = StandbyShape::of(&cmd).expect("acp shape");
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(8));
        let reserved = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let mut handles = Vec::new();
        for _ in 0..8 {
            let b = barrier.clone();
            let s = shape.clone();
            let count = reserved.clone();
            handles.push(std::thread::spawn(move || {
                b.wait();
                let res = reserve_standby_slot(&s, true);
                if let StandbyReservation::Reserved { guard, .. } = res {
                    count.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                    std::thread::sleep(Duration::from_millis(30));
                    drop(guard);
                }
            }));
        }
        for handle in handles {
            handle.join().unwrap();
        }
        assert_eq!(
            reserved.load(std::sync::atomic::Ordering::SeqCst),
            1,
            "8 concurrent warm-ups of the same shape must reserve exactly 1 slot"
        );

        // Distinct shapes also respect STANDBY_POOL_LIMIT (3) while inflight.
        let mut guards = Vec::new();
        let mut distinct_reserved = 0;
        for idx in 0..5 {
            let mut c = acp_command("run:1", "channel-a");
            c.env("XMATRIX_AGENT_NAME", format!("limit-test-{idx}"));
            let s = StandbyShape::of(&c).expect("shape");
            if let StandbyReservation::Reserved { guard, .. } = reserve_standby_slot(&s, true) {
                distinct_reserved += 1;
                guards.push(guard);
            }
        }
        assert_eq!(distinct_reserved, STANDBY_POOL_LIMIT);
        drop(guards);
    }
}
