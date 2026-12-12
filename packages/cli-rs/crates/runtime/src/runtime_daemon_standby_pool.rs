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

struct StandbySlot {
    shape: StandbyShape,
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

static STANDBY_SLOTS: std::sync::Mutex<Vec<StandbySlot>> = std::sync::Mutex::new(Vec::new());
/// Bumped whenever slots are discarded for an account change, so a slot whose
/// spawn raced with sign-in/sign-out never enters the pool with stale auth.
static STANDBY_POOL_GENERATION: std::sync::atomic::AtomicU64 =
    std::sync::atomic::AtomicU64::new(0);

/// Stop and remove every waiting standby slot running `preset`'s harness so
/// the next fresh Run picks up newly signed-in (or signed-out) credentials.
pub(crate) fn discard_standby_slots_for_preset(preset: &xmatrix_cli_agent::AgentPreset) -> usize {
    STANDBY_POOL_GENERATION.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
    let mut removed = Vec::new();
    {
        let mut slots = STANDBY_SLOTS.lock_unpoisoned();
        let mut index = 0;
        while index < slots.len() {
            if slots[index].shape.matches_preset(preset) {
                removed.push(slots.swap_remove(index));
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
    count
}

/// The names of the managed directories waiting slots work in.
fn standby_slot_dir_names() -> Vec<std::ffi::OsString> {
    STANDBY_SLOTS.lock_unpoisoned()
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
        let mut slots = STANDBY_SLOTS.lock_unpoisoned();
        prune_standby_slots(&mut slots);
        let index = slots.iter().position(|slot| &slot.shape == shape)?;
        slots.swap_remove(index)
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
            if let Err(err) = start_standby_slot(shape, generation) {
                eprintln!("{} standby slot not started: {err}", "⚠".yellow().bold());
            }
        });
    });
}

fn start_standby_slot(shape: StandbyShape, generation: u64) -> error::Result<()> {
    {
        let mut slots = STANDBY_SLOTS.lock_unpoisoned();
        prune_standby_slots(&mut slots);
        if slots.len() >= STANDBY_POOL_LIMIT || slots.iter().any(|slot| slot.shape == shape) {
            return Ok(());
        }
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
    let mut slots = STANDBY_SLOTS.lock_unpoisoned();
    if STANDBY_POOL_GENERATION.load(std::sync::atomic::Ordering::SeqCst) != generation {
        drop(slots);
        drop(stdin);
        let _ = child.kill();
        let _ = child.wait();
        let _ = std::fs::remove_dir_all(&cwd);
        return Ok(());
    }
    slots.push(StandbySlot {
        shape,
        cwd,
        child,
        stdin,
        files,
        started: Instant::now(),
        #[cfg(windows)]
        bootstrap,
    });
    Ok(())
}

#[cfg(test)]
mod standby_pool_tests {
    use super::*;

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
    #[test]
    fn a_claimed_slot_receives_its_run_on_stdin() {
        let dir = std::env::temp_dir().join(format!("xm-standby-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let received = dir.join("received");
        let mut template = std::process::Command::new("/bin/sh");
        template
            .args([
                "-c",
                &format!("read line; printf '%s' \"$line\" > '{}'", received.display()),
            ])
            .env("XMATRIX_ACP", "1");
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
        STANDBY_SLOTS.lock().unwrap().push(StandbySlot {
            shape: shape.clone(),
            cwd: dir.join("slot-cwd"),
            child,
            stdin,
            files,
            started: Instant::now(),
        });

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
            !STANDBY_SLOTS.lock().unwrap().iter().any(|slot| slot.shape == shape),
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
}
