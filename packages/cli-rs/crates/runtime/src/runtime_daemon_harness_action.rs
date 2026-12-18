//! Owner-approved work on one harness (`machine_harness_action`, and the local
//! `xmatrix harness` CLI). A request names only a preset and an action; the
//! argv always comes from the registry compiled into this binary.
use std::collections::BTreeSet;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio::io::{AsyncRead, AsyncReadExt};
use xmatrix_cli_agent::management::{
    AutoUpdateBehavior, AutoUpdateControl, HarnessCommand, HarnessManagement,
};
use xmatrix_cli_agent::{AgentPreset, agent_preset_by_id, agent_presets};
use xmatrix_cli_core::error::{CliError, Result};
use xmatrix_cli_core::machine_daemon_connection::{
    HarnessAction, HarnessActionResult, HarnessActionStatus,
};
use xmatrix_cli_core::quota_access;

use crate::runtime_daemon_harness_inventory::{
    LatestRead, ResolveProgramError, harness_command, inventory, probe, read_latest_release,
    read_latest_version, resolve_launcher, resolve_recipe_program, resolve_recipe_program_checked,
};
use crate::runtime_daemon_harness_policy::{
    HarnessPolicy, daemon_runs_updates, schedules_updates, set_json_control,
};

/// Mirrors `HARNESS_ACTION_TIMEOUT_MS` in the protocol package.
const ACTION_TIMEOUT: Duration = Duration::from_secs(15 * 60);
/// A native settings command only flips one switch.
const CONTROL_TIMEOUT: Duration = Duration::from_secs(2 * 60);
/// Output still draining after the process exited belongs to a detached
/// descendant; wait this long for it, then stop reading.
const OUTPUT_DRAIN_GRACE: Duration = Duration::from_secs(2);
/// Combined output retained while running; only its sanitized tail is reported.
const OUTPUT_KEEP: usize = 16 * 1024;
/// Mirrors `OUTPUT_TAIL_MAX`; bytes also bound the protocol's UTF-16 length.
const OUTPUT_TAIL_MAX: usize = 4 * 1024;
const BUSY_MESSAGE: &str = "another action on this harness is running";

/// The connect-metadata platform name; omitted on any other target.
pub(crate) fn daemon_platform() -> Option<&'static str> {
    if cfg!(target_os = "linux") {
        Some("linux")
    } else if cfg!(target_os = "macos") {
        Some("macos")
    } else if cfg!(windows) {
        Some("windows")
    } else {
        None
    }
}

/// Last bytes of combined output with control characters (except newline and
/// tab) removed, cut on a character boundary.
pub(crate) fn output_tail(bytes: &[u8]) -> String {
    let cleaned: String = String::from_utf8_lossy(bytes)
        .chars()
        .filter(|c| matches!(c, '\n' | '\t') || !c.is_control())
        .collect();
    let mut start = cleaned.len().saturating_sub(OUTPUT_TAIL_MAX);
    while !cleaned.is_char_boundary(start) {
        start += 1;
    }
    cleaned[start..].to_string()
}

struct TailBuffer(Vec<u8>);

impl TailBuffer {
    fn push(&mut self, chunk: &[u8]) {
        self.0.extend_from_slice(chunk);
        if self.0.len() > 2 * OUTPUT_KEEP {
            let excess = self.0.len() - OUTPUT_KEEP;
            self.0.drain(..excess);
        }
    }

    fn tail(&self) -> &[u8] {
        &self.0[self.0.len().saturating_sub(OUTPUT_KEEP)..]
    }
}

/// Detect non-interactive confirmation prompts that hang headless updaters
/// (e.g. OpenCode's `@clack/prompts` "Install anyways?" prompt under Bun when
/// stdin is `/dev/null`).
fn detect_interactive_prompt_hang(bytes: &[u8]) -> bool {
    let text = output_tail(bytes);
    text.contains("may be managed by a package manager") && text.contains("Install anyways?")
}

async fn pump(
    mut reader: impl AsyncRead + Unpin,
    buffer: Arc<Mutex<TailBuffer>>,
    prompt_hang: Arc<tokio::sync::Notify>,
) {
    let mut chunk = [0u8; 4096];
    let mut notified = false;
    while let Ok(read) = reader.read(&mut chunk).await {
        if read == 0 {
            return;
        }
        let should_notify = if let Ok(mut buffer) = buffer.lock() {
            buffer.push(&chunk[..read]);
            !notified && detect_interactive_prompt_hang(buffer.tail())
        } else {
            false
        };
        if should_notify {
            notified = true;
            prompt_hang.notify_one();
        }
    }
}

#[derive(Debug)]
struct RunOutcome {
    exit_code: Option<i32>,
    timed_out: bool,
    prompt_hung: bool,
    output: Vec<u8>,
}

/// Run one registry argv: bounded output, a hard deadline that ends the whole
/// process tree, and nothing read from stdin.
async fn run_bounded(
    preset_id: &str,
    recipe: &HarnessCommand,
    timeout: Duration,
) -> std::result::Result<RunOutcome, String> {
    let program = match resolve_recipe_program_checked(preset_id, &recipe.command) {
        Ok(program) => program,
        Err(ResolveProgramError::ToolNotFound { ref command }) => {
            let stem = xmatrix_cli_agent::launcher_stem(command);
            if stem.eq_ignore_ascii_case("npm") {
                crate::runtime_daemon_harness_native::ensure_managed_npm()
                    .await
                    .map_err(|error| {
                        format!(
                            "Required tool `npm` was not found on PATH and automatic Node.js setup failed: {error}"
                        )
                    })?
            } else if stem.eq_ignore_ascii_case("bun") {
                crate::runtime_daemon_harness_native::ensure_managed_bun()
                    .await
                    .map_err(|error| {
                        format!(
                            "Required tool `bun` was not found on PATH and automatic Bun setup failed: {error}"
                        )
                    })?
            } else if stem.eq_ignore_ascii_case("uv") {
                crate::runtime_daemon_harness_native::ensure_managed_uv()
                    .await
                    .map_err(|error| {
                        format!(
                            "Required tool `uv` was not found on PATH and automatic uv setup failed: {error}"
                        )
                    })?
            } else {
                return Err(ResolveProgramError::ToolNotFound {
                    command: command.clone(),
                }
                .to_string());
            }
        }
        Err(error) => return Err(error.to_string()),
    };
    let mut command = harness_command(&program, &recipe.args);
    command.env("CI", "1").env("NONINTERACTIVE", "1");
    let mut child = command
        .spawn()
        .map_err(|error| format!("could not start {}: {error}", recipe.command))?;
    let mut tree = crate::process_tree::ProcessTreeGuard::bind_tokio_child(&child)
        .map_err(|error| format!("could not guard {}: {error}", recipe.command))?;
    let buffer = Arc::new(Mutex::new(TailBuffer(Vec::new())));
    let prompt_hang = Arc::new(tokio::sync::Notify::new());
    let mut pumps = Vec::new();
    if let Some(stdout) = child.stdout.take() {
        pumps.push(tokio::spawn(pump(stdout, buffer.clone(), prompt_hang.clone())));
    }
    if let Some(stderr) = child.stderr.take() {
        pumps.push(tokio::spawn(pump(stderr, buffer.clone(), prompt_hang.clone())));
    }
    let (exit_code, timed_out, prompt_hung) = tokio::select! {
        waited = tokio::time::timeout(timeout, child.wait()) => match waited {
            Ok(Ok(status)) => (status.code(), false, false),
            Ok(Err(_)) => (None, false, false),
            Err(_) => {
                let _ = tree.terminate();
                let _ = child.kill().await;
                (None, true, false)
            }
        },
        _ = prompt_hang.notified() => {
            if let Ok(Ok(status)) = tokio::time::timeout(Duration::from_millis(250), child.wait()).await {
                (status.code(), false, false)
            } else {
                let _ = tree.terminate();
                let _ = child.kill().await;
                (None, false, true)
            }
        }
    };
    let drain = futures_util::future::join_all(pumps.iter_mut());
    if tokio::time::timeout(OUTPUT_DRAIN_GRACE, drain)
        .await
        .is_err()
    {
        pumps.iter().for_each(tokio::task::JoinHandle::abort);
    }
    let output = buffer
        .lock()
        .map(|buffer| buffer.tail().to_vec())
        .unwrap_or_default();
    Ok(RunOutcome {
        exit_code,
        timed_out,
        prompt_hung,
        output,
    })
}

pub(crate) fn result(
    preset_id: &str,
    action: HarnessAction,
    status: HarnessActionStatus,
) -> HarnessActionResult {
    HarnessActionResult {
        preset_id: preset_id.to_string(),
        action,
        status,
        exit_code: None,
        output_tail: None,
        item: None,
        inventory: None,
        login: None,
    }
}

pub(crate) fn with_tail(mut result: HarnessActionResult, text: &str) -> HarnessActionResult {
    let tail = output_tail(text.as_bytes());
    result.output_tail = (!tail.is_empty()).then_some(tail);
    result
}

fn verify_uninstalled(
    preset_id: &str,
    mut outcome: HarnessActionResult,
    launcher: Option<&std::path::Path>,
) -> HarnessActionResult {
    if outcome.status == HarnessActionStatus::Succeeded
        && let Some(path) = launcher
    {
        outcome.status = HarnessActionStatus::Failed;
        let message = format!(
            "Uninstall completed, but {preset_id} is still available at {}. Remove it using the installer or package manager that installed it, then retry.",
            path.display()
        );
        let combined = match outcome.output_tail.as_deref() {
            Some(existing) if !existing.is_empty() => format!("{existing}\n{message}"),
            _ => message,
        };
        return with_tail(outcome, &combined);
    }
    outcome
}

pub(crate) async fn run_recipe(
    preset_id: &str,
    action: HarnessAction,
    recipe: &HarnessCommand,
    timeout: Duration,
) -> HarnessActionResult {
    match run_bounded(preset_id, recipe, timeout).await {
        Err(error) => with_tail(
            result(preset_id, action, HarnessActionStatus::Failed),
            &error,
        ),
        Ok(outcome) => {
            let status = if outcome.exit_code == Some(0) && !outcome.timed_out && !outcome.prompt_hung {
                HarnessActionStatus::Succeeded
            } else {
                HarnessActionStatus::Failed
            };
            let mut output = outcome.output;
            if outcome.timed_out {
                output.extend_from_slice(
                    format!("\n[stopped after {} seconds]", timeout.as_secs()).as_bytes(),
                );
            } else if outcome.prompt_hung {
                output.extend_from_slice(
                    b"\n[stopped: interactive confirmation prompt in non-interactive mode]",
                );
            }
            let mut result = result(preset_id, action, status);
            result.exit_code = outcome.exit_code.map(i64::from);
            let tail = output_tail(&output);
            result.output_tail = (!tail.is_empty()).then_some(tail);
            result
        }
    }
}

/// Process-local busy set; a cross-process file lock covers the daemon and a
/// local CLI acting on the same harness.
static BUSY_PRESETS: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
static RUNNING_REQUESTS: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());

struct Claim {
    set: &'static Mutex<BTreeSet<String>>,
    key: String,
    _file: Option<std::fs::File>,
}

impl Drop for Claim {
    fn drop(&mut self) {
        if let Ok(mut set) = self.set.lock() {
            set.remove(&self.key);
        }
    }
}

fn claim(set: &'static Mutex<BTreeSet<String>>, key: &str) -> Option<Claim> {
    set.lock().ok()?.insert(key.to_string()).then(|| Claim {
        set,
        key: key.to_string(),
        _file: None,
    })
}

fn try_lock_preset(preset_id: &str) -> Option<Claim> {
    use fs2::FileExt as _;
    let mut claim = claim(&BUSY_PRESETS, preset_id)?;
    let directory = xmatrix_cli_core::config::config_dir().join("harness-locks");
    let file = std::fs::create_dir_all(&directory).and_then(|()| {
        std::fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(directory.join(format!("{preset_id}.lock")))
    });
    // Cross-process exclusion is required; do not execute if it cannot be held.
    let file = file.ok()?;
    file.try_lock_exclusive().ok()?;
    claim._file = Some(file);
    Some(claim)
}

/// One running execution per Hub request id; a redelivery that arrives while
/// it runs is ignored instead of starting the recipe again.
pub(crate) struct RequestClaim(#[allow(dead_code)] Claim);

pub(crate) fn claim_request(request_id: &str) -> Option<RequestClaim> {
    claim(&RUNNING_REQUESTS, request_id).map(RequestClaim)
}

/// Persist a start fence before a mutating recipe. A daemon crash must not
/// turn a redelivery into a second installation with an unknown first outcome.
pub(crate) fn begin_request_once(request_id: &str) -> std::result::Result<(), String> {
    begin_request_in(
        &xmatrix_cli_core::config::config_dir().join("harness-action-starts"),
        request_id,
        1024,
    )
}

fn begin_request_in(
    directory: &std::path::Path,
    request_id: &str,
    limit: usize,
) -> std::result::Result<(), String> {
    use fs2::FileExt;
    use sha2::{Digest, Sha256};
    use std::io::Write;
    std::fs::create_dir_all(directory).map_err(|_| "cannot persist harness execution fence")?;
    let lock = std::fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(directory.join("guard.lock"))
        .map_err(|_| "cannot hold harness execution fence")?;
    lock.try_lock_exclusive()
        .map_err(|_| "cannot hold harness execution fence")?;
    // Explicitly unlock even if a concurrently forked child briefly inherits the
    // open descriptor before exec. Closing our descriptor alone can retain flock.
    struct FenceLock(std::fs::File);
    impl Drop for FenceLock {
        fn drop(&mut self) {
            let _ = fs2::FileExt::unlock(&self.0);
        }
    }
    let _lock = FenceLock(lock);
    let digest = crate::lowercase_hex(&Sha256::digest(request_id.as_bytes()));
    let path = directory.join(format!("{digest}.json"));
    let mut retained = 0;
    for (scanned, entry) in std::fs::read_dir(directory)
        .map_err(|_| "cannot read harness execution fences")?
        .enumerate()
    {
        if scanned >= 2048 {
            return Err("harness execution fence scan capacity reached".into());
        }
        let entry = entry.map_err(|_| "cannot read harness execution fences")?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let Some(stem) = name.strip_suffix(".json") else {
            continue;
        };
        if stem.len() != 64 || !stem.bytes().all(|b| b.is_ascii_hexdigit()) {
            continue;
        }
        let metadata = entry
            .metadata()
            .map_err(|_| "cannot inspect harness execution fence")?;
        if metadata
            .modified()
            .ok()
            .and_then(|time| time.elapsed().ok())
            .is_some_and(|age| age > Duration::from_secs(30 * 24 * 3600))
        {
            std::fs::remove_file(entry.path())
                .map_err(|_| "cannot expire harness execution fence")?;
        } else {
            retained += 1;
            if retained > limit {
                return Err("harness execution fence capacity reached".into());
            }
        }
    }
    if path.exists() {
        return Err("A prior attempt may be running or interrupted; inspect the harness before issuing a new request".into());
    }
    if retained >= limit {
        return Err("harness execution fence capacity reached".into());
    }
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|_| "cannot persist harness execution fence")?;
    file.write_all(b"{\"started\":true}\n")
        .and_then(|()| file.sync_all())
        .map_err(|_| "cannot persist harness execution fence".to_string())
}

pub(crate) fn refused_request(
    preset_id: &str,
    action: HarnessAction,
    reason: &str,
) -> HarnessActionResult {
    with_tail(
        result(preset_id, action, HarnessActionStatus::Failed),
        reason,
    )
}

pub(crate) fn registry_preset(preset_id: &str) -> Option<&'static AgentPreset> {
    agent_preset_by_id(preset_id).filter(|preset| preset.id == preset_id)
}

async fn set_auto_update(preset: &AgentPreset, enabled: bool) -> HarnessActionResult {
    let action = if enabled {
        HarnessAction::AutoUpdateOn
    } else {
        HarnessAction::AutoUpdateOff
    };
    let Some(management) = preset
        .management
        .as_ref()
        .filter(|m| m.auto_update.behavior != AutoUpdateBehavior::Unsupported)
    else {
        return result(&preset.id, action, HarnessActionStatus::Unsupported);
    };
    // The daemon's own schedule is a mechanism; so are launch-time switches.
    let mut applied = schedules_updates(management);
    let mut notes = Vec::new();
    let mut failed = false;
    let mut exit_code = None;
    let home = xmatrix_cli_agent::user_home_dir();
    for control in &management.auto_update.controls {
        match control {
            AutoUpdateControl::Env { key, .. } => {
                applied = true;
                notes.push(format!("{key} is applied when xMatrix starts this harness"));
            }
            AutoUpdateControl::Flag { disabled } => {
                applied = true;
                notes.push(format!(
                    "{disabled} is applied when xMatrix starts this harness"
                ));
            }
            AutoUpdateControl::Json(file) => {
                match home
                    .as_deref()
                    .ok_or_else(|| "home directory is unavailable".to_string())
                    .and_then(|home| set_json_control(file, enabled, home))
                {
                    Ok(path) => {
                        applied = true;
                        notes.push(format!("set {} in {}", file.key, path.display()));
                    }
                    Err(error) => {
                        failed = true;
                        notes.push(error);
                    }
                }
            }
            AutoUpdateControl::Toml(file) => {
                notes.push(format!(
                    "{} (TOML) is not supported by this daemon",
                    file.path
                ));
            }
            AutoUpdateControl::Command { enable, disable } => {
                let recipe = if enabled { enable } else { disable };
                let outcome = run_recipe(&preset.id, action, recipe, CONTROL_TIMEOUT).await;
                exit_code = outcome.exit_code;
                if outcome.status == HarnessActionStatus::Succeeded {
                    applied = true;
                } else {
                    failed = true;
                }
                notes.extend(outcome.output_tail);
            }
        }
    }
    let status = if failed {
        HarnessActionStatus::Failed
    } else if !applied {
        HarnessActionStatus::Unsupported
    } else {
        match HarnessPolicy::record(&HarnessPolicy::path(), &preset.id, enabled) {
            Ok(()) => HarnessActionStatus::Succeeded,
            Err(error) => {
                notes.push(error);
                HarnessActionStatus::Failed
            }
        }
    };
    let mut result = with_tail(result(&preset.id, action, status), &notes.join("\n"));
    result.exit_code = exit_code;
    result
}

/// An install that exits 0 is only a success if xMatrix can now find the
/// launcher. npm puts global binaries in its own prefix, which a node install
/// under the home directory (or a service-manager PATH) does not cover; link
/// the launcher into `~/.local/bin`, which both inventory and Runs search,
/// and otherwise say where it went instead of reporting success.
async fn verify_launcher(
    preset: &AgentPreset,
    recipe: &HarnessCommand,
    mut outcome: HarnessActionResult,
) -> HarnessActionResult {
    if outcome.status != HarnessActionStatus::Succeeded {
        return outcome;
    }
    if resolve_launcher(preset).is_some() {
        return verify_launcher_runs(preset, outcome).await;
    }
    let mut note = format!(
        "{} finished, but xMatrix cannot find {} on this machine's PATH.",
        recipe.command, preset.display_name
    );
    let global_bin = if xmatrix_cli_agent::launcher_stem(&recipe.command) == "npm" {
        npm_global_bin(&preset.id, recipe).await
    } else {
        None
    };
    match (&global_bin, dirs::home_dir()) {
        (Some(bin), Some(home)) => {
            match link_launcher(preset, bin, &home.join(".local").join("bin")) {
                Ok(Some(link)) => {
                    note = format!("Linked {} to {}.", link.display(), bin.display());
                }
                Ok(None) => {
                    note.push_str(&format!(
                        " npm installs global commands in {}.",
                        bin.display()
                    ));
                }
                Err(error) => note.push_str(&format!(" {error}")),
            }
        }
        (Some(bin), None) => {
            note.push_str(&format!(
                " npm installs global commands in {}.",
                bin.display()
            ));
        }
        _ => {}
    }
    if resolve_launcher(preset).is_none() {
        outcome.status = HarnessActionStatus::Failed;
        note.push_str(" Add that directory to PATH, then refresh.");
    }
    let mut tail = outcome.output_tail.take().unwrap_or_default();
    if !tail.is_empty() {
        tail.push('\n');
    }
    tail.push_str(&note);
    with_tail(outcome, &tail)
}

/// A launcher that is there but cannot answer its own version (an npm
/// install whose postinstall never put the real binary in place, a binary
/// the OS kills) would fail every Run: the install did not succeed.
async fn verify_launcher_runs(
    preset: &AgentPreset,
    mut outcome: HarnessActionResult,
) -> HarnessActionResult {
    let probe = crate::runtime_daemon_harness_inventory::probe_launcher(preset).await;
    let Some(why) = (match probe.probe_status {
        "failed" => Some("exited with an error"),
        "timeout" => Some("did not answer within 5 seconds"),
        _ => None,
    }) else {
        return outcome;
    };
    let version = preset
        .management
        .as_ref()
        .and_then(|management| management.version.as_ref())
        .map(|recipe| {
            std::iter::once(recipe.command.as_str())
                .chain(recipe.args.iter().map(String::as_str))
                .collect::<Vec<_>>()
                .join(" ")
        })
        .unwrap_or_else(|| preset.runtime.clone());
    outcome.status = HarnessActionStatus::Failed;
    let mut tail = outcome.output_tail.take().unwrap_or_default();
    if !tail.is_empty() {
        tail.push('\n');
    }
    tail.push_str(&format!(
        "{} is installed but `{version}` {why}, so it cannot start. Reinstall it, then refresh.",
        preset.display_name
    ));
    with_tail(outcome, &tail)
}

/// npm's global command directory: `<prefix>/bin` on Unix, the prefix itself
/// on Windows.
async fn npm_global_bin(preset_id: &str, recipe: &HarnessCommand) -> Option<std::path::PathBuf> {
    let npm = resolve_recipe_program(preset_id, &recipe.command)?;
    let output = tokio::time::timeout(
        CONTROL_TIMEOUT,
        harness_command(&npm, &["prefix", "-g"]).output(),
    )
    .await
    .ok()?
    .ok()?;
    if !output.status.success() {
        return None;
    }
    let prefix = std::str::from_utf8(&output.stdout).ok()?.trim();
    if prefix.is_empty() || prefix.lines().count() != 1 {
        return None;
    }
    let prefix = std::path::PathBuf::from(prefix);
    if !prefix.is_absolute() {
        return None;
    }
    Some(if cfg!(windows) {
        prefix
    } else {
        prefix.join("bin")
    })
}

/// Link the preset's first launcher found in `source` into `target`. Never
/// replaces an existing entry; `Ok(None)` when there is nothing to link.
fn link_launcher(
    preset: &AgentPreset,
    source: &std::path::Path,
    target: &std::path::Path,
) -> std::result::Result<Option<std::path::PathBuf>, String> {
    #[cfg(unix)]
    {
        for name in preset
            .launcher_names
            .iter()
            .filter(|name| !name.contains('.'))
        {
            let binary = source.join(name);
            if !binary.is_file() {
                continue;
            }
            let link = target.join(name);
            if link.symlink_metadata().is_ok() {
                return Ok(None);
            }
            std::fs::create_dir_all(target)
                .and_then(|()| std::os::unix::fs::symlink(&binary, &link))
                .map_err(|error| format!("Could not link {}: {error}.", link.display()))?;
            return Ok(Some(link));
        }
        Ok(None)
    }
    #[cfg(not(unix))]
    {
        let _ = (preset, source, target);
        Ok(None)
    }
}

pub(crate) async fn probed_item(preset: &AgentPreset) -> Option<serde_json::Value> {
    serde_json::to_value(probe(preset, &HarnessPolicy::load()).await).ok()
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum HomebrewPackage {
    Formula(String),
    Cask(String),
}

fn is_valid_homebrew_token(token: &str) -> bool {
    !token.is_empty()
        && !token.starts_with('-')
        && token
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'@' | b'+'))
}

fn normal_path_components(path: &std::path::Path) -> Vec<String> {
    path.components()
        .filter_map(|component| match component {
            std::path::Component::Normal(part) => part.to_str().map(str::to_string),
            _ => None,
        })
        .collect()
}

/// Detect whether a resolved launcher belongs to a Homebrew Cellar formula or
/// Caskroom cask so automatic updates run `brew upgrade` instead of colliding
/// with Homebrew-managed symlinks in `/opt/homebrew/bin` (`npm error EEXIST`).
fn detect_homebrew_package_from_path(path: &std::path::Path) -> Option<HomebrewPackage> {
    let components = normal_path_components(path);
    for index in 0..components.len().saturating_sub(1) {
        let dir = components[index].as_str();
        let pkg = components[index + 1].as_str();
        if !is_valid_homebrew_token(pkg) {
            continue;
        }
        let has_brew_prefix = index >= 1
            && matches!(
                components[index - 1].as_str(),
                "homebrew" | "local" | ".linuxbrew" | "Homebrew"
            );
        if !has_brew_prefix {
            continue;
        }
        if dir == "Cellar" {
            return Some(HomebrewPackage::Formula(pkg.to_string()));
        }
        if dir == "Caskroom" {
            return Some(HomebrewPackage::Cask(pkg.to_string()));
        }
    }
    None
}

fn detect_homebrew_package(launcher: &std::path::Path) -> Option<HomebrewPackage> {
    if let Some(found) = detect_homebrew_package_from_path(launcher) {
        return Some(found);
    }
    let canonical = std::fs::canonicalize(launcher).ok()?;
    detect_homebrew_package_from_path(&canonical)
}

fn homebrew_upgrade_recipe(package: &HomebrewPackage) -> HarnessCommand {
    match package {
        HomebrewPackage::Formula(formula) => HarnessCommand {
            command: "brew".into(),
            args: vec!["upgrade".into(), formula.clone()],
        },
        HomebrewPackage::Cask(cask) => HarnessCommand {
            command: "brew".into(),
            args: vec!["upgrade".into(), "--cask".into(), cask.clone()],
        },
    }
}

fn homebrew_uninstall_recipe(package: &HomebrewPackage) -> HarnessCommand {
    match package {
        HomebrewPackage::Formula(formula) => HarnessCommand {
            command: "brew".into(),
            args: vec!["uninstall".into(), formula.clone()],
        },
        HomebrewPackage::Cask(cask) => HarnessCommand {
            command: "brew".into(),
            args: vec!["uninstall".into(), "--cask".into(), cask.clone()],
        },
    }
}

async fn run_codex_uninstall(preset: &AgentPreset, recipe: &HarnessCommand) -> HarnessActionResult {
    let removed_native = match crate::runtime_daemon_harness_native::uninstall_codex_native() {
        Ok(removed) => removed,
        Err(error) => {
            return with_tail(
                result(&preset.id, HarnessAction::Uninstall, HarnessActionStatus::Failed),
                &error,
            );
        }
    };
    let mut launcher = resolve_launcher(preset);
    if launcher.is_none() {
        let mut ok = result(&preset.id, HarnessAction::Uninstall, HarnessActionStatus::Succeeded);
        ok.exit_code = Some(0);
        return with_tail(
            ok,
            if removed_native {
                "Removed xMatrix-managed Codex installation."
            } else {
                "Codex is already not installed."
            },
        );
    }
    if let Some(package) = launcher.as_deref().and_then(detect_homebrew_package)
        && resolve_recipe_program(&preset.id, "brew").is_some()
    {
        let brew_recipe = homebrew_uninstall_recipe(&package);
        let outcome = run_recipe(&preset.id, HarnessAction::Uninstall, &brew_recipe, ACTION_TIMEOUT).await;
        if outcome.status != HarnessActionStatus::Succeeded {
            return outcome;
        }
        launcher = resolve_launcher(preset);
        if launcher.is_none() {
            return outcome;
        }
    }
    let mut last_outcome: Option<HarnessActionResult> = None;
    if resolve_recipe_program(&preset.id, "npm").is_some() {
        let outcome = run_recipe(&preset.id, HarnessAction::Uninstall, recipe, ACTION_TIMEOUT).await;
        if outcome.status != HarnessActionStatus::Succeeded {
            return outcome;
        }
        launcher = resolve_launcher(preset);
        if launcher.is_none() {
            return outcome;
        }
        last_outcome = Some(outcome);
    }
    if let Some(remaining) = launcher.as_deref()
        && detect_homebrew_package(remaining).is_none()
    {
        match crate::runtime_daemon_harness_native::uninstall_unix_user_local_codex(remaining) {
            Err(error) => {
                return with_tail(
                    result(&preset.id, HarnessAction::Uninstall, HarnessActionStatus::Failed),
                    &error,
                );
            }
            Ok(Some(removed_path)) => {
                let mut ok =
                    result(&preset.id, HarnessAction::Uninstall, HarnessActionStatus::Succeeded);
                ok.exit_code = Some(0);
                return with_tail(
                    ok,
                    &format!("Removed standalone Codex binary at {}.", removed_path.display()),
                );
            }
            Ok(None) => {}
        }
    }
    if let Some(outcome) = last_outcome {
        return outcome;
    }
    let mut ok = result(&preset.id, HarnessAction::Uninstall, HarnessActionStatus::Succeeded);
    ok.exit_code = Some(0);
    if removed_native {
        with_tail(ok, "Removed xMatrix-managed Codex installation.")
    } else {
        ok
    }
}

async fn run_uninstall_with_fallback(
    preset: &AgentPreset,
    recipe: &HarnessCommand,
) -> HarnessActionResult {
    if let Some(package) = resolve_launcher(preset)
        .as_deref()
        .and_then(detect_homebrew_package)
        && resolve_recipe_program(&preset.id, "brew").is_some()
    {
        let brew_recipe = homebrew_uninstall_recipe(&package);
        return run_recipe(&preset.id, HarnessAction::Uninstall, &brew_recipe, ACTION_TIMEOUT).await;
    }
    run_recipe(&preset.id, HarnessAction::Uninstall, recipe, ACTION_TIMEOUT).await
}

/// Detect third-party runtime/package managers (such as `orbit10`, Nix, or
/// Guix) whose managed OpenCode installations cannot be self-upgraded and would
/// otherwise block on an interactive "Install anyways?" prompt.
fn detect_opencode_external_manager_from_path(path: &std::path::Path) -> Option<&'static str> {
    let components = normal_path_components(path);
    if components.iter().any(|part| part.eq_ignore_ascii_case("orbit10")) {
        return Some("orbit10");
    }
    for window in components.windows(2) {
        if window[0] == "nix" && window[1] == "store" {
            return Some("nix");
        }
        if window[0] == "gnu" && window[1] == "store" {
            return Some("guix");
        }
    }
    None
}

fn detect_opencode_external_manager(
    launcher: &std::path::Path,
) -> Option<(&'static str, std::path::PathBuf)> {
    if let Some(manager) = detect_opencode_external_manager_from_path(launcher) {
        return Some((manager, launcher.to_path_buf()));
    }
    let canonical = std::fs::canonicalize(launcher).ok()?;
    detect_opencode_external_manager_from_path(&canonical).map(|manager| (manager, canonical))
}

/// Detect curl-installed OpenCode binaries (`$HOME/.opencode/bin/opencode`) so
/// older 1.x builds whose self-updater fails on v2 upgrades or GitHub API rate
/// limits can fall back cleanly to OpenCode's official v2 installer in place.
fn detect_opencode_curl_install_from_path(path: &std::path::Path) -> bool {
    normal_path_components(path)
        .windows(2)
        .any(|window| window[0] == ".opencode" && window[1] == "bin")
}

fn detect_opencode_curl_install(launcher: &std::path::Path) -> bool {
    if detect_opencode_curl_install_from_path(launcher) {
        return true;
    }
    std::fs::canonicalize(launcher)
        .ok()
        .is_some_and(|canonical| detect_opencode_curl_install_from_path(&canonical))
}

#[cfg(unix)]
fn opencode_curl_v2_install_recipe() -> HarnessCommand {
    HarnessCommand {
        command: "bash".into(),
        args: vec![
            "-c".into(),
            "curl -fsSL https://opencode.ai/v2/install | bash -s -- --no-modify-path".into(),
        ],
    }
}

/// Cursor's `cursor-agent update` exits 1 when the machine is not signed in
/// (`[unauthenticated] Error`) or on older builds whose self-updater endpoint
/// fails silently. Falling back to Cursor's official installer recipe upgrades
/// the binary in place without requiring sign-in.
fn should_fallback_update_to_install(
    preset_id: &str,
    outcome: &HarnessActionResult,
    has_install_recipe: bool,
) -> bool {
    preset_id == "cursor"
        && has_install_recipe
        && outcome.status == HarnessActionStatus::Failed
        && outcome.exit_code.is_some()
}

fn should_fallback_opencode_curl_to_v2_install(
    preset_id: &str,
    launcher: Option<&std::path::Path>,
    outcome: &HarnessActionResult,
) -> bool {
    cfg!(unix)
        && preset_id == "opencode"
        && outcome.status == HarnessActionStatus::Failed
        && outcome.exit_code.is_some()
        && launcher.is_some_and(detect_opencode_curl_install)
}

async fn run_update_with_fallback(
    preset: &AgentPreset,
    management: &HarnessManagement,
    recipe: &HarnessCommand,
) -> HarnessActionResult {
    let launcher = resolve_launcher(preset);
    if let Some(package) = launcher.as_deref().and_then(detect_homebrew_package)
        && resolve_recipe_program(&preset.id, "brew").is_some()
    {
        let brew_recipe = homebrew_upgrade_recipe(&package);
        let outcome = run_recipe(&preset.id, HarnessAction::Update, &brew_recipe, ACTION_TIMEOUT).await;
        return verify_launcher(preset, &brew_recipe, outcome).await;
    }
    if preset.id == "opencode"
        && let Some((manager, managed_path)) =
            launcher.as_deref().and_then(detect_opencode_external_manager)
    {
        return with_tail(
            result(&preset.id, HarnessAction::Update, HarnessActionStatus::Failed),
            &format!(
                "opencode is managed by {manager} ({}); update it through {manager}",
                managed_path.display()
            ),
        );
    }
    let outcome = run_recipe(&preset.id, HarnessAction::Update, recipe, ACTION_TIMEOUT).await;
    let fallback_recipe: Option<HarnessCommand> = if should_fallback_update_to_install(
        &preset.id,
        &outcome,
        management.install.current().is_some(),
    ) {
        management.install.current().cloned()
    } else if should_fallback_opencode_curl_to_v2_install(
        &preset.id,
        launcher.as_deref(),
        &outcome,
    ) {
        #[cfg(unix)]
        {
            Some(opencode_curl_v2_install_recipe())
        }
        #[cfg(not(unix))]
        {
            None
        }
    } else {
        None
    };
    if let Some(install_recipe) = fallback_recipe {
        let fallback =
            run_recipe(&preset.id, HarnessAction::Update, &install_recipe, ACTION_TIMEOUT).await;
        let mut verified = verify_launcher(preset, &install_recipe, fallback).await;
        if verified.status != HarnessActionStatus::Succeeded {
            let mut combined = outcome.output_tail.unwrap_or_default();
            if let Some(fallback_tail) = verified.output_tail.take() {
                if !combined.is_empty() {
                    combined.push_str("\n[installer fallback]\n");
                }
                combined.push_str(&fallback_tail);
            }
            verified = with_tail(verified, &combined);
        }
        return verified;
    }
    verify_launcher(preset, recipe, outcome).await
}

/// The shared executor: unknown presets and missing platform recipes are
/// `unsupported`; every completed action re-probes its preset.
pub(crate) async fn execute(preset_id: &str, action: HarnessAction) -> HarnessActionResult {
    if matches!(
        action,
        HarnessAction::LoginStart
            | HarnessAction::LoginStartAccount
            | HarnessAction::LoginFinish
            | HarnessAction::LoginCancel
            | HarnessAction::Logout
    ) {
        return crate::runtime_daemon_harness_login::execute(preset_id, action, None).await;
    }
    let preset = registry_preset(preset_id);
    if action == HarnessAction::Release {
        // Only the daemon knows which Runs are live; a local call assumes one may be.
        return release(preset_id, true).await;
    }
    if action == HarnessAction::Check {
        // Its owner is looking at this harness now: ask its program, not a
        // probe from hours ago. A status-less ACP harness is started the way a
        // launch starts it; any other is asked by its status command.
        let Some(preset) = preset else {
            return result(preset_id, action, HarnessActionStatus::Unsupported);
        };
        crate::runtime_daemon_harness_inventory::refresh_readiness_of(preset).await;
        let mut checked = result(preset_id, action, HarnessActionStatus::Succeeded);
        checked.item = probed_item(preset).await;
        return checked;
    }
    if matches!(
        action,
        HarnessAction::QuotaAccessOn | HarnessAction::QuotaAccessOff
    ) {
        return set_quota_access(preset_id, action, preset).await;
    }
    if action == HarnessAction::QuotaReset {
        let key = uuid::Uuid::new_v4().to_string();
        return execute_quota_reset(preset_id, &key).await;
    }
    if action == HarnessAction::Refresh {
        for preset in agent_presets() {
            read_latest_version(preset).await;
        }
        // Global refresh stays lightweight: it probes binary paths, versions,
        // and explicit status commands without eagerly spawning status-less
        // ACP servers (use `HarnessAction::Check` to probe one on demand).
        let inventory = inventory().await;
        let mut result = result(preset_id, action, HarnessActionStatus::Succeeded);
        result.item = preset.and_then(|preset| {
            inventory["items"]
                .as_array()?
                .iter()
                .find(|item| item["id"] == preset.id.as_str())
                .cloned()
        });
        result.inventory = Some(inventory);
        return result;
    }
    let Some((preset, management)) =
        preset.and_then(|preset| Some((preset, preset.management.as_ref()?)))
    else {
        return result(preset_id, action, HarnessActionStatus::Unsupported);
    };
    let recipe = match action {
        HarnessAction::Install => management.install.current(),
        HarnessAction::Update => management.update.current(),
        HarnessAction::Uninstall => management.uninstall.current(),
        _ => None,
    };
    let supported = match action {
        HarnessAction::Install | HarnessAction::Update | HarnessAction::Uninstall => {
            recipe.is_some()
        }
        _ => management.auto_update.behavior != AutoUpdateBehavior::Unsupported,
    };
    let mut result = if !supported {
        result(preset_id, action, HarnessActionStatus::Unsupported)
    } else if let Some(_lock) = try_lock_preset(&preset.id) {
        match (action, recipe) {
            (HarnessAction::Install, Some(_)) if preset.id == "codex" => {
                let outcome =
                    crate::runtime_daemon_harness_native::install_or_update_codex_native(action)
                        .await;
                if outcome.status == HarnessActionStatus::Succeeded {
                    verify_launcher_runs(preset, outcome).await
                } else {
                    outcome
                }
            }
            (HarnessAction::Update, Some(_recipe))
                if preset.id == "codex"
                    && (resolve_launcher(preset).is_some_and(|launcher| {
                        crate::runtime_daemon_harness_native::is_managed_codex_launcher(&launcher)
                    }) || resolve_recipe_program("codex", "npm").is_none()) =>
            {
                let outcome =
                    crate::runtime_daemon_harness_native::install_or_update_codex_native(action)
                        .await;
                if outcome.status == HarnessActionStatus::Succeeded {
                    verify_launcher_runs(preset, outcome).await
                } else {
                    outcome
                }
            }
            (HarnessAction::Uninstall, Some(recipe)) if preset.id == "codex" => {
                run_codex_uninstall(preset, recipe).await
            }
            (HarnessAction::Install, Some(recipe)) => {
                let outcome = run_recipe(preset_id, action, recipe, ACTION_TIMEOUT).await;
                verify_launcher(preset, recipe, outcome).await
            }
            (HarnessAction::Update, Some(recipe)) => {
                run_update_with_fallback(preset, management, recipe).await
            }
            (HarnessAction::Uninstall, Some(recipe)) => {
                run_uninstall_with_fallback(preset, recipe).await
            }
            (_, Some(recipe)) => run_recipe(preset_id, action, recipe, ACTION_TIMEOUT).await,
            (HarnessAction::AutoUpdateOn, _) => set_auto_update(preset, true).await,
            (HarnessAction::AutoUpdateOff, _) => set_auto_update(preset, false).await,
            _ => result(preset_id, action, HarnessActionStatus::Unsupported),
        }
    } else {
        with_tail(
            result(preset_id, action, HarnessActionStatus::Failed),
            BUSY_MESSAGE,
        )
    };
    result.item = probed_item(preset).await;
    if action == HarnessAction::Uninstall {
        result = verify_uninstalled(&preset.id, result, resolve_launcher(preset).as_deref());
    }
    result
}

/// The owner allows (or stops) reading this harness's local sign-in on this
/// machine to show its quota. Allowing reads once at once, so the grant binds
/// to the sign-in present now; the answer carries the re-probed item, whose
/// `quotaAccess` is how the Hub learns the new state.
async fn set_quota_access(
    preset_id: &str,
    action: HarnessAction,
    preset: Option<&'static AgentPreset>,
) -> HarnessActionResult {
    let on = action == HarnessAction::QuotaAccessOn;
    let Some(preset) = preset else {
        return result(preset_id, action, HarnessActionStatus::Unsupported);
    };
    let mut answer = match quota_access::set_quota_access(preset_id, on).await {
        Err(error) => {
            let unsupported = quota_access::quota_access_provider(preset_id).is_none();
            let status = if unsupported {
                HarnessActionStatus::Unsupported
            } else {
                HarnessActionStatus::Failed
            };
            with_tail(result(preset_id, action, status), &error.to_string())
        }
        Ok(state) => {
            if state == quota_access::QuotaAccess::Granted {
                quota_access::read_granted_quota(preset_id, true, None).await;
            }
            result(preset_id, action, HarnessActionStatus::Succeeded)
        }
    };
    answer.item = probed_item(preset).await;
    answer
}

/// Redeem one earned quota-reset credit for `preset_id` (currently Codex) using
/// `request_id` as the idempotency key so retries never consume a second credit.
pub(crate) async fn execute_quota_reset(preset_id: &str, request_id: &str) -> HarnessActionResult {
    let action = HarnessAction::QuotaReset;
    let Some(preset) = agent_presets().iter().find(|p| p.id == preset_id) else {
        return result(preset_id, action, HarnessActionStatus::Unsupported);
    };
    let supported = preset
        .management
        .as_ref()
        .is_some_and(|management| management.quota_reset)
        && preset.id == "codex";
    if !supported {
        return result(preset_id, action, HarnessActionStatus::Unsupported);
    }
    let Some(_lock) = try_lock_preset(&preset.id) else {
        return with_tail(
            result(preset_id, action, HarnessActionStatus::Failed),
            BUSY_MESSAGE,
        );
    };
    let idempotency_key = request_id.strip_prefix("harness:").unwrap_or(request_id);
    let mut answer =
        match xmatrix_harness::quota::codex::consume_codex_reset_credit(None, idempotency_key).await
        {
            Ok(xmatrix_harness::quota::codex::CodexResetCreditOutcome::Reset) => with_tail(
                result(preset_id, action, HarnessActionStatus::Succeeded),
                "Quota reset applied.",
            ),
            Ok(xmatrix_harness::quota::codex::CodexResetCreditOutcome::AlreadyRedeemed) => {
                with_tail(
                    result(preset_id, action, HarnessActionStatus::Succeeded),
                    "Quota reset was already applied.",
                )
            }
            Ok(xmatrix_harness::quota::codex::CodexResetCreditOutcome::NothingToReset) => {
                with_tail(
                    result(preset_id, action, HarnessActionStatus::Failed),
                    "No rate-limit window is currently eligible to reset.",
                )
            }
            Ok(xmatrix_harness::quota::codex::CodexResetCreditOutcome::NoCredit) => with_tail(
                result(preset_id, action, HarnessActionStatus::Failed),
                "No reset credits are available on this account.",
            ),
            Err(xmatrix_harness::quota::codex::CodexResetCreditError::Unsupported(message)) => {
                with_tail(
                    result(preset_id, action, HarnessActionStatus::Unsupported),
                    &message,
                )
            }
            Err(xmatrix_harness::quota::codex::CodexResetCreditError::Failed(message)) => {
                with_tail(
                    result(preset_id, action, HarnessActionStatus::Failed),
                    &message,
                )
            }
        };
    answer.item = probed_item(preset).await;
    answer
}

/// `HarnessInventory` JSON from a local probe; no Hub involved.
pub async fn local_inventory() -> Result<serde_json::Value> {
    Ok(inventory().await)
}

/// `HarnessActionResult` JSON through the shared executor, without a Hub lease.
pub async fn apply_local(preset_id: &str, action: &str) -> Result<serde_json::Value> {
    let action = HarnessAction::parse(action)
        .ok_or_else(|| CliError::Launch(format!("Unknown harness action `{action}`")))?;
    Ok(serde_json::to_value(execute(preset_id, action).await)?)
}

/// Hub saw the preset's registry publish a version, or, for a preset with no
/// registry, a day passed. The daemon owns the harness's updates whenever its
/// automatic-update switch shows on, and converges the installed version: it
/// reads the registry itself (Hub never names a version) and runs the update
/// recipe when the installed version differs, or always for a preset without a
/// registry, whose own update command decides. A harness whose updater replaces
/// itself beside live sessions updates at once; any other waits while a Run of
/// it is live (`harness_busy`). Nothing is remembered: Hub tells the daemon
/// again until the inventory reports the latest version installed, so a
/// restart, a failure or a busy harness is retried on a later notice.
pub(crate) async fn release(preset_id: &str, harness_busy: bool) -> HarnessActionResult {
    let action = HarnessAction::Release;
    let Some(preset) = registry_preset(preset_id) else {
        return result(preset_id, action, HarnessActionStatus::Unsupported);
    };
    let Some(management) = preset
        .management
        .as_ref()
        .filter(|management| management.update.current().is_some())
    else {
        return result(&preset.id, action, HarnessActionStatus::Unsupported);
    };
    let latest = match &management.latest {
        None => None,
        Some(_) => match read_latest_release(preset).await {
            LatestRead::Ready(version) => Some(version),
            LatestRead::PendingPlatformPackage => {
                let mut pending = with_tail(
                    result(&preset.id, action, HarnessActionStatus::Succeeded),
                    "waiting for this platform's package to publish",
                );
                pending.item = probed_item(preset).await;
                return pending;
            }
            LatestRead::Unavailable => {
                let mut failed = with_tail(
                    result(&preset.id, action, HarnessActionStatus::Failed),
                    "the registry did not answer",
                );
                failed.item = probed_item(preset).await;
                return failed;
            }
        },
    };
    let mut outcome = apply_release(preset, management, latest.as_deref(), harness_busy).await;
    outcome.item = probed_item(preset).await;
    outcome
}

fn should_apply_release(
    owned: bool,
    installed: bool,
    version: Option<&str>,
    probe_status: &str,
    latest: Option<&str>,
) -> bool {
    if !owned || !installed {
        return false;
    }
    if version.is_none() {
        return probe_status == "failed";
    }
    latest.is_none_or(|latest| version != Some(latest))
}

async fn apply_release(
    preset: &'static AgentPreset,
    management: &HarnessManagement,
    latest: Option<&str>,
    harness_busy: bool,
) -> HarnessActionResult {
    let action = HarnessAction::Release;
    let policy = HarnessPolicy::load();
    let probed = probe(preset, &policy).await;
    let owned = daemon_runs_updates(preset, &policy) && resolve_launcher(preset).is_some();
    if !should_apply_release(
        owned,
        probed.installed,
        probed.version.as_deref(),
        probed.probe_status,
        latest,
    ) {
        return result(&preset.id, action, HarnessActionStatus::Succeeded);
    }
    let Some(recipe) = management.update.current() else {
        return result(&preset.id, action, HarnessActionStatus::Succeeded);
    };
    if harness_busy && !management.auto_update.interactive_only {
        return with_tail(
            result(&preset.id, action, HarnessActionStatus::Succeeded),
            "update waits until no Run of this harness is live",
        );
    }
    let Some(_lock) = try_lock_preset(&preset.id) else {
        return with_tail(
            result(&preset.id, action, HarnessActionStatus::Failed),
            BUSY_MESSAGE,
        );
    };
    let update = run_update_with_fallback(preset, management, recipe).await;
    eprintln!(
        "Automatic {} update {:?} (exit {:?})",
        preset.id, update.status, update.exit_code
    );
    HarnessActionResult { action, ..update }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The Hub and Web offer the grant for presets whose registry entry says
    /// `quotaRead: sign_in_grant`; the daemon gates exactly the readers that
    /// need one. A preset the UI offers but the daemon cannot grant, or one
    /// read under a grant the UI never offers, would leave its quota unknown
    /// with no way to allow it.
    #[test]
    fn the_registry_offers_a_grant_exactly_where_the_daemon_needs_one() {
        let offered: BTreeSet<&str> = agent_presets()
            .iter()
            .filter(|preset| {
                preset.management.as_ref().and_then(|m| m.quota_read)
                    == Some(xmatrix_cli_agent::management::QuotaRead::SignInGrant)
            })
            .map(|preset| preset.id.as_str())
            .collect();
        let gated: BTreeSet<&str> = quota_access::quota_access_harnesses().collect();
        assert_eq!(offered, gated);
        assert!(gated.contains("cursor") && gated.contains("opencode"));
    }

    /// The Web offers OpenCode's grant only where the daemon reports one, and
    /// says which releases need it: the registry's `quotaReadBefore` is the
    /// release whose usage-limits route the reader asks instead.
    #[test]
    fn opencode_needs_the_grant_exactly_before_its_usage_limits_release() {
        let before = agent_presets()
            .iter()
            .find(|preset| preset.id == "opencode")
            .and_then(|preset| preset.management.as_ref()?.quota_read_before.clone())
            .expect("opencode names the release that reports its own quota");
        assert_eq!(
            xmatrix_harness::quota::parse_cli_semver(&before),
            Some(xmatrix_harness::quota::opencode::MIN_USAGE_LIMITS_CLI_VERSION)
        );
        for preset in agent_presets()
            .iter()
            .filter(|preset| preset.id != "opencode")
        {
            assert!(
                preset
                    .management
                    .as_ref()
                    .is_none_or(|management| management.quota_read_before.is_none()),
                "{}",
                preset.id
            );
        }
    }

    #[tokio::test]
    async fn a_preset_read_without_a_grant_refuses_one() {
        let answer = execute("codex", HarnessAction::QuotaAccessOn).await;
        assert_eq!(answer.status, HarnessActionStatus::Unsupported);
    }

    #[test]
    #[cfg(unix)]
    fn npm_launcher_is_linked_once_and_never_replaces_an_existing_entry() {
        use std::os::unix::fs::PermissionsExt;
        let root = std::env::temp_dir().join(format!("xmatrix-npm-link-{}", uuid::Uuid::new_v4()));
        let global = root.join("opt").join("node").join("bin");
        let local = root.join(".local").join("bin");
        std::fs::create_dir_all(&global).unwrap();
        let preset = agent_presets().iter().find(|p| p.id == "codex").unwrap();
        assert_eq!(link_launcher(preset, &global, &local), Ok(None));
        let binary = global.join("codex");
        std::fs::write(&binary, b"fixture").unwrap();
        std::fs::set_permissions(&binary, std::fs::Permissions::from_mode(0o755)).unwrap();
        let link = local.join("codex");
        assert_eq!(
            link_launcher(preset, &global, &local),
            Ok(Some(link.clone()))
        );
        assert_eq!(std::fs::read_link(&link).unwrap(), binary);
        // A second install, or a launcher the person placed there, is left alone.
        assert_eq!(link_launcher(preset, &global, &local), Ok(None));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn output_tail_strips_controls_and_keeps_the_last_four_kib() {
        assert_eq!(
            output_tail(b"ok\x1b[31m red\x07\r\n\tnext\x00\x7f"),
            "ok[31m red\n\tnext"
        );
        let long = format!("{}{}", "a".repeat(10_000), "é".repeat(3_000));
        let tail = output_tail(long.as_bytes());
        assert!(tail.len() <= OUTPUT_TAIL_MAX);
        assert!(tail.encode_utf16().count() <= OUTPUT_TAIL_MAX);
        assert!(tail.ends_with('é') && tail.chars().all(|c| c == 'é'));
        assert_eq!(output_tail(&[0xff, b'x']), "\u{fffd}x");
        let mut buffer = TailBuffer(Vec::new());
        for _ in 0..100 {
            buffer.push(&[b'x'; 1000]);
        }
        buffer.push(b"END");
        assert!(buffer.0.len() <= 2 * OUTPUT_KEEP);
        assert_eq!(buffer.tail().len(), OUTPUT_KEEP);
        assert!(buffer.tail().ends_with(b"END"));
    }

    #[tokio::test]
    async fn unknown_presets_and_missing_recipes_are_unsupported() {
        for (preset, action) in [
            ("no-such-harness", HarnessAction::Install),
            ("CODEX", HarnessAction::Update),
            ("zcode", HarnessAction::Install),
            ("custom", HarnessAction::Update),
            ("zcode", HarnessAction::AutoUpdateOff),
            ("grok", HarnessAction::Uninstall),
            // No update recipe: nothing a release could run.
            ("zcode", HarnessAction::Release),
            ("no-such-harness", HarnessAction::Release),
        ] {
            let result = execute(preset, action).await;
            assert_eq!(result.status, HarnessActionStatus::Unsupported, "{preset}");
            assert!(result.exit_code.is_none() && result.output_tail.is_none());
        }
        // Cursor updates itself and documents no switch: nothing to change.
        let cursor = set_auto_update(agent_preset_by_id("cursor").unwrap(), false).await;
        assert_eq!(cursor.status, HarnessActionStatus::Unsupported);
        // The compiled registry has a recipe for this platform where expected.
        let codex = registry_preset("codex")
            .unwrap()
            .management
            .as_ref()
            .unwrap();
        assert_eq!(codex.install.current().unwrap().command, "npm");
        assert!(registry_preset("zcode").is_none());
    }

    #[test]
    fn a_second_action_on_the_same_preset_is_refused_while_one_runs() {
        let id = format!("test-{}", uuid::Uuid::new_v4());
        let first = claim(&BUSY_PRESETS, &id).unwrap();
        assert!(claim(&BUSY_PRESETS, &id).is_none());
        drop(first);
        assert!(claim(&BUSY_PRESETS, &id).is_some());
        let request = claim_request(&id).unwrap();
        assert!(claim_request(&id).is_none());
        drop(request);
        assert!(claim_request(&id).is_some());
    }

    #[tokio::test]
    async fn bounded_runner_reports_exit_output_and_deadline() {
        let shell = if cfg!(windows) { "powershell" } else { "sh" };
        let recipe = |script: &str| HarnessCommand {
            command: shell.into(),
            args: if cfg!(windows) {
                vec!["-NoProfile".into(), "-Command".into(), script.into()]
            } else {
                vec!["-c".into(), script.into()]
            },
        };
        let ok = run_recipe(
            "t",
            HarnessAction::Update,
            &recipe("echo installed; exit 0"),
            ACTION_TIMEOUT,
        )
        .await;
        assert_eq!(ok.status, HarnessActionStatus::Succeeded);
        assert_eq!(ok.exit_code, Some(0));
        assert!(ok.output_tail.unwrap().contains("installed"));
        let failed = run_recipe(
            "t",
            HarnessAction::Update,
            &recipe(if cfg!(windows) {
                "[Console]::Error.WriteLine('nope'); exit 3"
            } else {
                "echo nope 1>&2; exit 3"
            }),
            ACTION_TIMEOUT,
        )
        .await;
        assert_eq!(failed.status, HarnessActionStatus::Failed);
        assert_eq!(failed.exit_code, Some(3));
        assert!(failed.output_tail.unwrap().contains("nope"));
        let slow = run_recipe(
            "t",
            HarnessAction::Update,
            &recipe(if cfg!(windows) {
                "Start-Sleep -Seconds 30"
            } else {
                "sleep 30"
            }),
            Duration::from_millis(300),
        )
        .await;
        assert_eq!(slow.status, HarnessActionStatus::Failed);
        assert!(slow.exit_code.is_none());
        assert!(slow.output_tail.unwrap().contains("stopped after"));
        let missing = run_recipe(
            "t",
            HarnessAction::Install,
            &HarnessCommand {
                command: "xmatrix-no-such-installer-5c1e".into(),
                args: vec![],
            },
            ACTION_TIMEOUT,
        )
        .await;
        assert_eq!(missing.status, HarnessActionStatus::Failed);
        assert!(
            missing
                .output_tail
                .unwrap()
                .starts_with("Required tool `xmatrix-no-such-installer-5c1e` was not found")
        );
    }

    #[tokio::test]
    async fn unknown_actions_error() {
        let error = HarnessAction::parse("purge");
        assert!(error.is_none());
        if !xmatrix_cli_channel::running_inside_agent_execution_context() {
            assert!(apply_local("codex", "purge").await.is_err());
        }
    }

    #[test]
    fn start_fence_survives_restart_and_fails_closed_at_capacity() {
        let directory =
            std::env::temp_dir().join(format!("xmatrix-harness-start-{}", uuid::Uuid::new_v4()));
        begin_request_in(&directory, "harness:one", 2).unwrap();
        // No live in-memory claim remains, but the same request cannot execute again.
        assert!(
            begin_request_in(&directory, "harness:one", 2)
                .unwrap_err()
                .contains("prior attempt")
        );
        begin_request_in(&directory, "harness:two", 2).unwrap();
        assert!(
            begin_request_in(&directory, "harness:three", 2)
                .unwrap_err()
                .contains("capacity")
        );
        let blocked = directory.join("not-a-directory");
        std::fs::write(&blocked, b"blocked").unwrap();
        assert!(begin_request_in(&blocked, "harness:four", 2).is_err());
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn platform_metadata_names_the_compiled_target() {
        let platform = daemon_platform();
        if cfg!(target_os = "linux") {
            assert_eq!(platform, Some("linux"));
        }
        assert!(matches!(
            platform,
            None | Some("linux" | "macos" | "windows")
        ));
    }

    #[test]
    fn automatic_release_repairs_failed_install_without_looping_on_unrecognized_probes() {
        assert!(should_apply_release(
            true,
            true,
            Some("0.172.0"),
            "ok",
            Some("0.173.0")
        ));
        assert!(!should_apply_release(
            true,
            true,
            Some("0.173.0"),
            "ok",
            Some("0.173.0")
        ));
        assert!(should_apply_release(
            true,
            true,
            Some("0.173.0"),
            "ok",
            None
        ));
        // A broken install (e.g. missing optional platform binary) has no version and probe_status == "failed".
        assert!(should_apply_release(
            true,
            true,
            None,
            "failed",
            Some("0.173.0")
        ));
        assert!(!should_apply_release(
            true,
            true,
            None,
            "unrecognized",
            Some("0.173.0")
        ));
        assert!(!should_apply_release(
            true,
            true,
            None,
            "timeout",
            Some("0.173.0")
        ));
        assert!(!should_apply_release(
            true,
            false,
            None,
            "failed",
            Some("0.173.0")
        ));
        assert!(!should_apply_release(
            false,
            true,
            None,
            "failed",
            Some("0.173.0")
        ));
    }

    #[test]
    fn cursor_update_nonzero_exit_falls_back_to_official_installer_only() {
        let mut failed_exit_1 = result("cursor", HarnessAction::Update, HarnessActionStatus::Failed);
        failed_exit_1.exit_code = Some(1);
        assert!(should_fallback_update_to_install(
            "cursor",
            &failed_exit_1,
            true
        ));
        assert!(!should_fallback_update_to_install(
            "cursor",
            &failed_exit_1,
            false
        ));
        assert!(!should_fallback_update_to_install(
            "codex",
            &failed_exit_1,
            true
        ));

        let timed_out = result("cursor", HarnessAction::Update, HarnessActionStatus::Failed);
        assert!(!should_fallback_update_to_install("cursor", &timed_out, true));

        let mut ok = result(
            "cursor",
            HarnessAction::Update,
            HarnessActionStatus::Succeeded,
        );
        ok.exit_code = Some(0);
        assert!(!should_fallback_update_to_install("cursor", &ok, true));
    }

    #[test]
    fn homebrew_launcher_detection_identifies_cellar_formulas_and_caskroom_casks() {
        assert_eq!(
            detect_homebrew_package_from_path(std::path::Path::new(
                "/opt/homebrew/Cellar/gemini-cli/0.68.0/libexec/bin/gemini"
            )),
            Some(HomebrewPackage::Formula("gemini-cli".into()))
        );
        assert_eq!(
            detect_homebrew_package_from_path(std::path::Path::new(
                "/opt/homebrew/Caskroom/copilot-cli/1.2.3/copilot"
            )),
            Some(HomebrewPackage::Cask("copilot-cli".into()))
        );
        assert_eq!(
            detect_homebrew_package_from_path(std::path::Path::new(
                "/usr/local/Cellar/opencode/1.19.0/bin/opencode"
            )),
            Some(HomebrewPackage::Formula("opencode".into()))
        );
        assert_eq!(
            detect_homebrew_package_from_path(std::path::Path::new(
                "/home/linuxbrew/.linuxbrew/Cellar/gemini-cli/0.70.0/bin/gemini"
            )),
            Some(HomebrewPackage::Formula("gemini-cli".into()))
        );
        // Non-Homebrew paths and flag-like/unsafe package names must never match.
        assert_eq!(
            detect_homebrew_package_from_path(std::path::Path::new("/usr/local/bin/gemini")),
            None
        );
        assert_eq!(
            detect_homebrew_package_from_path(std::path::Path::new(
                "/opt/homebrew/Cellar/--bad/1.0.0/bin/gemini"
            )),
            None
        );
        assert_eq!(
            homebrew_upgrade_recipe(&HomebrewPackage::Formula("gemini-cli".into())),
            HarnessCommand {
                command: "brew".into(),
                args: vec!["upgrade".into(), "gemini-cli".into()],
            }
        );
        assert_eq!(
            homebrew_upgrade_recipe(&HomebrewPackage::Cask("copilot-cli".into())),
            HarnessCommand {
                command: "brew".into(),
                args: vec!["upgrade".into(), "--cask".into(), "copilot-cli".into()],
            }
        );
    }

    #[test]
    #[cfg(unix)]
    fn homebrew_launcher_detection_follows_bin_symlinks_into_cellar() {
        let root = std::env::temp_dir().join(format!("xmatrix-brew-detect-{}", uuid::Uuid::new_v4()));
        let bin_dir = root.join("homebrew").join("bin");
        let target_dir = root
            .join("homebrew")
            .join("Cellar")
            .join("gemini-cli")
            .join("0.68.0")
            .join("bin");
        std::fs::create_dir_all(&bin_dir).unwrap();
        std::fs::create_dir_all(&target_dir).unwrap();
        let target = target_dir.join("gemini");
        std::fs::write(&target, b"#!/bin/sh\n").unwrap();
        let symlink = bin_dir.join("gemini");
        std::os::unix::fs::symlink(&target, &symlink).unwrap();
        assert_eq!(
            detect_homebrew_package(&symlink),
            Some(HomebrewPackage::Formula("gemini-cli".into()))
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn opencode_external_manager_and_curl_install_detection() {
        assert_eq!(
            detect_opencode_external_manager_from_path(std::path::Path::new(
                "/Users/apple/.local/share/orbit10/runtime/opencode-1.19.4"
            )),
            Some("orbit10")
        );
        assert_eq!(
            detect_opencode_external_manager_from_path(std::path::Path::new(
                "/nix/store/abc123-opencode-1.19.4/bin/opencode"
            )),
            Some("nix")
        );
        assert_eq!(
            detect_opencode_external_manager_from_path(std::path::Path::new(
                "/Users/minimax/.opencode/bin/opencode"
            )),
            None
        );

        assert!(detect_opencode_curl_install_from_path(std::path::Path::new(
            "/Users/minimax/.opencode/bin/opencode"
        )));
        assert!(!detect_opencode_curl_install_from_path(std::path::Path::new(
            "/Users/apple/.local/share/orbit10/runtime/opencode-1.19.4"
        )));
        assert!(!detect_opencode_curl_install_from_path(std::path::Path::new(
            "/usr/local/bin/opencode"
        )));

        let mut failed_exit_1 = result("opencode", HarnessAction::Update, HarnessActionStatus::Failed);
        failed_exit_1.exit_code = Some(1);
        assert_eq!(
            should_fallback_opencode_curl_to_v2_install(
                "opencode",
                Some(std::path::Path::new("/Users/minimax/.opencode/bin/opencode")),
                &failed_exit_1
            ),
            cfg!(unix)
        );
        assert!(!should_fallback_opencode_curl_to_v2_install(
            "opencode",
            Some(std::path::Path::new("/Users/apple/.local/bin/opencode")),
            &failed_exit_1
        ));
        let hung = result("opencode", HarnessAction::Update, HarnessActionStatus::Failed);
        assert!(!should_fallback_opencode_curl_to_v2_install(
            "opencode",
            Some(std::path::Path::new("/Users/minimax/.opencode/bin/opencode")),
            &hung
        ));
    }

    #[test]
    fn interactive_prompt_hang_detector_matches_opencode_package_manager_prompt() {
        let prompt = b"\x1b[31m\xe2\x96\xa0\x1b[39m  opencode is installed to /Users/apple/.local/share/orbit10/runtime/opencode-1.19.4 and may be managed by a package manager\n\x1b[36m\xe2\x97\x86\x1b[39m  Install anyways?\n  Yes / No\n";
        assert!(detect_interactive_prompt_hang(prompt));
        assert!(!detect_interactive_prompt_hang(b"Using method: curl\nFrom 1.18.18 -> 2.5.1\n"));
    }

    #[tokio::test]
    #[cfg(unix)]
    async fn bounded_runner_aborts_interactive_prompt_hang_without_waiting_for_timeout() {
        let recipe = HarnessCommand {
            command: "sh".into(),
            args: vec![
                "-c".into(),
                "printf 'opencode is installed to /tmp/orbit10/opencode and may be managed by a package manager\\nInstall anyways?\\n'; sleep 30".into(),
            ],
        };
        let started = std::time::Instant::now();
        let outcome = run_recipe(
            "opencode",
            HarnessAction::Update,
            &recipe,
            Duration::from_secs(30),
        )
        .await;
        assert!(
            started.elapsed() < Duration::from_secs(5),
            "should abort interactive prompt hang quickly, elapsed {:?}",
            started.elapsed()
        );
        assert_eq!(outcome.status, HarnessActionStatus::Failed);
        assert!(outcome.exit_code.is_none());
        assert!(
            outcome
                .output_tail
                .unwrap_or_default()
                .contains("interactive confirmation prompt")
        );
    }
}
