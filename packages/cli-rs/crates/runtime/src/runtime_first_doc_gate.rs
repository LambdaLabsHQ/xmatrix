//! Shared first-public-doc `PreToolUse` gate for all xMatrix harnesses.
//!
//! When a human sends a complete request to an Agent, tools must not execute
//! before the Agent emits its first public `⟦doc …⟧ … ⟦/doc⟧` sentence in the
//! Channel. The wrapper owns a single per-process JSON state file exported via
//! [`FIRST_DOC_GATE_ENV`], armed on human `turn_started`, unlocked immediately
//! when `runtime_live_output` observes a valid closed Channel `⟦doc …⟧` (or
//! Channel control), and disarmed when the turn ends.
//!
//! Harness hooks are thin process-scoped shims that invoke
//! `xmatrix first-doc-gate --format <grok|agy|claude|codex|raw>` without
//! modifying user repositories, global harness configs, or folder trust stores.

use std::fs::{self, OpenOptions};
use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::{CliError, error};

/// Path to the active wrapper process's first-doc gate JSON state file.
pub(crate) const FIRST_DOC_GATE_ENV: &str = "XMATRIX_FIRST_DOC_GATE_PATH";
/// Opt-out switch (`0` / `false`) for tests or emergency bypass.
pub(crate) const FIRST_DOC_GATE_DISABLE_ENV: &str = "XMATRIX_FIRST_DOC_GATE";

/// Maximum distinct LLM denial rounds before marking the turn exhausted.
/// Exhaustion NEVER fails open: the hook keeps denying while the wrapper fails
/// the turn cleanly with an actionable retryable error.
pub(crate) const DEFAULT_MAX_DENY_ROUNDS: u32 = 2;
/// Parallel tool calls emitted in the same LLM step arrive within milliseconds
/// of each other; coalesce denials within this window into a single round.
pub(crate) const PARALLEL_TOOL_COALESCE_MS: u64 = 1_000;
/// Polling cadence while waiting for an in-flight same-turn `⟦doc⟧` unlock.
const GRACE_POLL_STEP_MS: u64 = 15;
/// File-lock wait bound when concurrent parallel hook invocations update state.
const LOCK_WAIT_LIMIT_MS: u64 = 1_500;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum GateHookFormat {
    Grok,
    Antigravity,
    Claude,
    Codex,
    Raw,
}

impl GateHookFormat {
    pub(crate) fn parse(raw: &str) -> error::Result<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "grok" => Ok(Self::Grok),
            "agy" | "antigravity" => Ok(Self::Antigravity),
            "claude" | "claude_code" | "claude-code" => Ok(Self::Claude),
            "codex" => Ok(Self::Codex),
            "raw" | "opencode" => Ok(Self::Raw),
            other => Err(CliError::Launch(format!(
                "unsupported first-doc-gate format '{other}' (expected grok, agy, claude, codex, or raw)"
            ))),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FirstDocGateState {
    pub(crate) version: u32,
    pub(crate) active: bool,
    pub(crate) unlocked: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) channel_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) target_hint: Option<String>,
    #[serde(default)]
    pub(crate) deny_rounds: u32,
    #[serde(default)]
    pub(crate) deny_calls: u32,
    #[serde(default)]
    pub(crate) last_deny_at_ms: u64,
    #[serde(default = "default_max_deny_rounds")]
    pub(crate) max_deny_rounds: u32,
    #[serde(default)]
    pub(crate) exhausted: bool,
    #[serde(default)]
    pub(crate) updated_at_ms: u64,
}

fn default_max_deny_rounds() -> u32 {
    DEFAULT_MAX_DENY_ROUNDS
}

impl Default for FirstDocGateState {
    fn default() -> Self {
        Self {
            version: 1,
            active: false,
            unlocked: false,
            channel_id: None,
            target_hint: None,
            deny_rounds: 0,
            deny_calls: 0,
            last_deny_at_ms: 0,
            max_deny_rounds: DEFAULT_MAX_DENY_ROUNDS,
            exhausted: false,
            updated_at_ms: now_unix_ms(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum GateDecision {
    Allow,
    Deny { reason: String, exhausted: bool },
}

/// Process-scoped temporary directory holding the harness hook bundle (deleted
/// automatically when the child session drops).
#[cfg(test)]
#[derive(Debug)]
pub(crate) struct FirstDocGateBundleGuard {
    root: PathBuf,
}

#[cfg(test)]
impl FirstDocGateBundleGuard {
    pub(crate) fn path(&self) -> &Path {
        &self.root
    }
}

#[cfg(test)]
impl Drop for FirstDocGateBundleGuard {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

#[derive(Debug)]
struct ProcessGateHandle {
    dir: PathBuf,
    gate_path: PathBuf,
    grok_plugin_dir: Option<PathBuf>,
    agy_add_dir: Option<PathBuf>,
    claude_settings_path: Option<PathBuf>,
}

static PROCESS_GATE: OnceLock<Mutex<Option<ProcessGateHandle>>> = OnceLock::new();

fn process_gate_slot() -> &'static Mutex<Option<ProcessGateHandle>> {
    PROCESS_GATE.get_or_init(|| Mutex::new(None))
}

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub(crate) fn gate_enabled() -> bool {
    match xmatrix_cli_core::run_env::var(FIRST_DOC_GATE_DISABLE_ENV) {
        Ok(raw) => !matches!(
            raw.trim().to_ascii_lowercase().as_str(),
            "0" | "false" | "off" | "no"
        ),
        Err(_) => true,
    }
}

fn create_private_temp_dir(prefix: &str) -> error::Result<PathBuf> {
    let dir = std::env::temp_dir().join(format!(
        "{prefix}-{}-{}",
        std::process::id(),
        uuid::Uuid::new_v4()
    ));
    fs::create_dir_all(&dir).map_err(|err| {
        CliError::Launch(format!(
            "Failed to create first-doc gate directory '{}': {err}",
            dir.display()
        ))
    })?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt as _;
        let _ = fs::set_permissions(&dir, fs::Permissions::from_mode(0o700));
    }
    Ok(dir)
}

/// Lazily creates this wrapper process's shared gate JSON file and returns its
/// path for passing via [`FIRST_DOC_GATE_ENV`]. Safe for both cold launches and
/// standby pool slots (the file starts disarmed and is armed per human turn).
pub(crate) fn ensure_process_gate_path() -> Option<PathBuf> {
    if !gate_enabled() {
        return None;
    }
    let mut slot = process_gate_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if let Some(existing) = slot.as_ref() {
        return Some(existing.gate_path.clone());
    }
    let dir = create_private_temp_dir("xmatrix-first-doc-gate").ok()?;
    let gate_path = dir.join("gate.json");
    if write_state_atomic(&gate_path, &FirstDocGateState::default()).is_err() {
        let _ = fs::remove_dir_all(&dir);
        return None;
    }
    *slot = Some(ProcessGateHandle {
        dir,
        gate_path: gate_path.clone(),
        grok_plugin_dir: None,
        agy_add_dir: None,
        claude_settings_path: None,
    });
    Some(gate_path)
}

/// Returns a stable, process-scoped Grok `--plugin-dir` inside this wrapper's
/// private gate directory (safe for both cold launches and standby slots).
pub(crate) fn process_grok_plugin_dir() -> Option<PathBuf> {
    let _ = ensure_process_gate_path()?;
    let exe = current_xmatrix_exe()?;
    let mut slot = process_gate_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let handle = slot.as_mut()?;
    if let Some(existing) = handle.grok_plugin_dir.as_ref() {
        return Some(existing.clone());
    }
    let root = handle.dir.join("grok-plugin");
    let hooks_dir = root.join("hooks");
    fs::create_dir_all(&hooks_dir).ok()?;
    let payload = grok_hooks_payload(&exe);
    write_json_file(&hooks_dir.join("hooks.json"), &payload).ok()?;
    handle.grok_plugin_dir = Some(root.clone());
    Some(root)
}

/// Returns a stable, process-scoped Antigravity `--add-dir` root inside this
/// wrapper's private gate directory (contains only `.agents/hooks.json`).
pub(crate) fn process_antigravity_add_dir() -> Option<PathBuf> {
    let _ = ensure_process_gate_path()?;
    let exe = current_xmatrix_exe()?;
    let mut slot = process_gate_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let handle = slot.as_mut()?;
    if let Some(existing) = handle.agy_add_dir.as_ref() {
        return Some(existing.clone());
    }
    let root = handle.dir.join("agy-root");
    let agents_dir = root.join(".agents");
    fs::create_dir_all(&agents_dir).ok()?;
    let payload = antigravity_hooks_payload(&exe);
    write_json_file(&agents_dir.join("hooks.json"), &payload).ok()?;
    handle.agy_add_dir = Some(root.clone());
    Some(root)
}

/// Returns a stable, process-scoped Claude `--settings` JSON path inside this
/// wrapper's private gate directory (deterministic across standby adoption).
pub(crate) fn process_claude_settings_path() -> Option<PathBuf> {
    let _ = ensure_process_gate_path()?;
    let exe = current_xmatrix_exe()?;
    let mut slot = process_gate_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let handle = slot.as_mut()?;
    if let Some(existing) = handle.claude_settings_path.as_ref() {
        return Some(existing.clone());
    }
    let settings_path = handle.dir.join("claude-settings.json");
    let payload = claude_settings_payload(&exe);
    write_json_file(&settings_path, &payload).ok()?;
    handle.claude_settings_path = Some(settings_path.clone());
    Some(settings_path)
}

/// Remove this wrapper process's temporary gate directory on exit.
pub(crate) fn cleanup_process_gate() {
    let mut slot = process_gate_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if let Some(handle) = slot.take() {
        let _ = fs::remove_dir_all(&handle.dir);
    }
}

fn current_process_gate_path() -> Option<PathBuf> {
    process_gate_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        .map(|handle| handle.gate_path.clone())
}

/// Arm the first-doc gate at the start of a human-triggered marked-reply turn.
pub(crate) fn arm_turn(channel_id: &str, target_hint: Option<String>) {
    let Some(path) = current_process_gate_path() else {
        return;
    };
    let next = FirstDocGateState {
        version: 1,
        active: true,
        unlocked: false,
        channel_id: Some(channel_id.to_string()),
        target_hint: target_hint.filter(|hint| !hint.trim().is_empty()),
        deny_rounds: 0,
        deny_calls: 0,
        last_deny_at_ms: 0,
        max_deny_rounds: DEFAULT_MAX_DENY_ROUNDS,
        exhausted: false,
        updated_at_ms: now_unix_ms(),
    };
    let _ = with_gate_lock(&path, || write_state_atomic(&path, &next));
}

/// Immediately unlock the active turn once a valid closed Channel `⟦doc …⟧`
/// (or Channel control) has been observed by `runtime_live_output`.
pub(crate) fn unlock_turn(channel_id: &str) {
    let Some(path) = current_process_gate_path() else {
        return;
    };
    let _ = with_gate_lock(&path, || {
        let mut state = read_state(&path).unwrap_or_default();
        if !state.active {
            return Ok(());
        }
        if state
            .channel_id
            .as_deref()
            .is_some_and(|id| id != channel_id)
        {
            return Ok(());
        }
        if state.unlocked && !state.exhausted {
            return Ok(());
        }
        state.unlocked = true;
        state.exhausted = false;
        state.updated_at_ms = now_unix_ms();
        write_state_atomic(&path, &state)
    });
}

/// Disarm the gate when the turn finishes, cancels, interrupts, or fails.
pub(crate) fn disarm_turn(channel_id: &str) {
    let Some(path) = current_process_gate_path() else {
        return;
    };
    let _ = with_gate_lock(&path, || {
        let mut state = read_state(&path).unwrap_or_default();
        if !state.active {
            return Ok(());
        }
        if state
            .channel_id
            .as_deref()
            .is_some_and(|id| id != channel_id)
        {
            return Ok(());
        }
        state.active = false;
        state.unlocked = false;
        state.exhausted = false;
        state.updated_at_ms = now_unix_ms();
        write_state_atomic(&path, &state)
    });
}

/// Returns true when the current turn's gate has exceeded its denial rounds
/// without receiving a public `⟦doc …⟧` sentence.
pub(crate) fn is_exhausted(channel_id: Option<&str>) -> bool {
    let Some(path) = current_process_gate_path() else {
        return false;
    };
    let Ok(state) = read_state(&path) else {
        return false;
    };
    state.active
        && !state.unlocked
        && state.exhausted
        && channel_id.is_none_or(|cid| state.channel_id.as_deref() == Some(cid))
}

/// Actionable retryable failure message when the model repeatedly attempted
/// tool calls without writing a visible first sentence inside `⟦doc …⟧`.
pub(crate) fn exhausted_failure_detail(
    display_name: &str,
    channel_id: Option<&str>,
) -> Option<String> {
    if !is_exhausted(channel_id) {
        return None;
    }
    Some(format!(
        "{display_name} repeatedly tried to run tools before writing a visible first sentence inside `⟦doc …⟧ … ⟦/doc⟧`; tool execution stayed blocked. Retry the message or switch to another Agent."
    ))
}

/// Format a human-readable deny instruction telling the model exactly how to
/// satisfy the first-doc gate before retrying its tool call.
pub(crate) fn deny_reason_for_state(state: &FirstDocGateState) -> String {
    let target = state
        .target_hint
        .as_deref()
        .map(str::trim)
        .filter(|hint| !hint.is_empty())
        .unwrap_or("under:#seq");
    if state.exhausted {
        format!(
            "xMatrix first-doc gate exhausted: you repeatedly attempted to run tools without writing a visible first sentence inside `⟦doc {target}⟧…⟦/doc⟧`. Tool execution remains blocked."
        )
    } else {
        format!(
            "xMatrix first-doc gate: before running tools on a human request, write one concise public sentence inside `⟦doc {target}⟧…⟦/doc⟧` stating your judgment or what you will check (plain text outside `⟦doc⟧` stays local and is invisible in the Channel). Emit that `⟦doc {target}⟧…⟦/doc⟧` block first, then retry the tool call."
        )
    }
}

/// Evaluate a `PreToolUse` / `execute.before` check against `gate_path`,
/// waiting up to `grace_ms` for a same-turn `⟦doc …⟧` unlock to land before
/// recording a denial.
pub(crate) fn evaluate_gate_file(gate_path: &Path, grace_ms: u64) -> error::Result<GateDecision> {
    let Ok(initial) = read_state(gate_path) else {
        return Ok(GateDecision::Allow);
    };
    if !initial.active || initial.unlocked {
        return Ok(GateDecision::Allow);
    }

    if grace_ms > 0 {
        let deadline = Instant::now() + Duration::from_millis(grace_ms);
        while Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(GRACE_POLL_STEP_MS));
            match read_state(gate_path) {
                Ok(latest) if !latest.active || latest.unlocked => {
                    return Ok(GateDecision::Allow);
                }
                Err(_) => return Ok(GateDecision::Allow),
                Ok(_) => {}
            }
        }
    }

    let mut final_state = FirstDocGateState::default();
    let mut allowed = false;
    with_gate_lock(gate_path, || {
        let Ok(mut state) = read_state(gate_path) else {
            allowed = true;
            return Ok(());
        };
        if !state.active || state.unlocked {
            allowed = true;
            return Ok(());
        }
        let now = now_unix_ms();
        let new_round = state.deny_rounds == 0
            || now.saturating_sub(state.last_deny_at_ms) >= PARALLEL_TOOL_COALESCE_MS;
        if new_round {
            state.deny_rounds = state.deny_rounds.saturating_add(1);
        }
        state.deny_calls = state.deny_calls.saturating_add(1);
        state.last_deny_at_ms = now;
        state.updated_at_ms = now;
        if state.deny_rounds > state.max_deny_rounds.max(1) {
            state.exhausted = true;
        }
        write_state_atomic(gate_path, &state)?;
        final_state = state;
        Ok(())
    })?;

    if allowed {
        return Ok(GateDecision::Allow);
    }

    Ok(GateDecision::Deny {
        reason: deny_reason_for_state(&final_state),
        exhausted: final_state.exhausted,
    })
}

/// Serialize a [`GateDecision`] in the target harness's hook output contract.
pub(crate) fn format_decision_json(
    format: GateHookFormat,
    decision: &GateDecision,
) -> serde_json::Value {
    match (format, decision) {
        (GateHookFormat::Grok | GateHookFormat::Antigravity, GateDecision::Allow) => {
            serde_json::json!({ "decision": "allow" })
        }
        (GateHookFormat::Grok | GateHookFormat::Antigravity, GateDecision::Deny { reason, .. }) => {
            serde_json::json!({
                "decision": "deny",
                "reason": reason,
            })
        }
        (GateHookFormat::Claude | GateHookFormat::Codex, GateDecision::Allow) => {
            // Return an empty object so Claude/Codex preserve their normal
            // permission prompt flow instead of explicitly auto-approving tools.
            serde_json::json!({})
        }
        (GateHookFormat::Claude | GateHookFormat::Codex, GateDecision::Deny { reason, .. }) => {
            serde_json::json!({
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": reason,
                }
            })
        }
        (GateHookFormat::Raw, GateDecision::Allow) => serde_json::json!({ "allow": true }),
        (GateHookFormat::Raw, GateDecision::Deny { reason, exhausted }) => serde_json::json!({
            "allow": false,
            "reason": reason,
            "exhausted": exhausted,
        }),
    }
}

/// CLI entrypoint for `xmatrix first-doc-gate --format <...>`.
pub(crate) fn cmd_first_doc_gate(
    format_raw: &str,
    gate_override: Option<&str>,
    grace_ms: u64,
) -> error::Result<()> {
    let format = GateHookFormat::parse(format_raw)?;
    let gate_path = gate_override
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::var_os(FIRST_DOC_GATE_ENV).map(PathBuf::from));
    let decision = match gate_path {
        Some(path) => evaluate_gate_file(&path, grace_ms)?,
        None => GateDecision::Allow,
    };
    let output = format_decision_json(format, &decision);
    println!("{output}");
    Ok(())
}

fn current_xmatrix_exe() -> Option<PathBuf> {
    std::env::current_exe().ok()
}

fn shell_quote_exe(exe: &Path) -> String {
    let raw = exe.to_string_lossy();
    #[cfg(windows)]
    {
        format!("\"{}\"", raw.replace('"', "\\\""))
    }
    #[cfg(not(windows))]
    {
        format!("'{}'", raw.replace('\'', "'\\''"))
    }
}

fn hook_command_line(exe: &Path, format_arg: &str) -> String {
    format!(
        "{} first-doc-gate --format {format_arg}",
        shell_quote_exe(exe)
    )
}

fn grok_hooks_payload(exe: &Path) -> serde_json::Value {
    serde_json::json!({
        "hooks": {
            "PreToolUse": [
                {
                    "matcher": "*",
                    "hooks": [
                        {
                            "type": "command",
                            "command": hook_command_line(exe, "grok"),
                            "timeout": 10
                        }
                    ]
                }
            ]
        }
    })
}

fn antigravity_hooks_payload(exe: &Path) -> serde_json::Value {
    serde_json::json!({
        "xmatrix-first-doc-gate": {
            "PreToolUse": [
                {
                    "matcher": "*",
                    "hooks": [
                        {
                            "type": "command",
                            "command": hook_command_line(exe, "agy"),
                            "timeout": 10
                        }
                    ]
                }
            ]
        }
    })
}

fn claude_settings_payload(exe: &Path) -> serde_json::Value {
    serde_json::json!({
        "hooks": {
            "PreToolUse": [
                {
                    "matcher": "*",
                    "hooks": [
                        {
                            "type": "command",
                            "command": hook_command_line(exe, "claude"),
                            "timeout": 10
                        }
                    ]
                }
            ]
        }
    })
}

/// Process-scoped Grok plugin directory (`--plugin-dir <dir>`) containing
/// `hooks/hooks.json` with a `PreToolUse` command hook.
#[cfg(test)]
pub(crate) fn prepare_grok_plugin_bundle(
    exe_override: Option<&Path>,
) -> Option<FirstDocGateBundleGuard> {
    if !gate_enabled() {
        return None;
    }
    let exe = exe_override
        .map(Path::to_path_buf)
        .or_else(current_xmatrix_exe)?;
    let root = create_private_temp_dir("xmatrix-grok-gate-plugin").ok()?;
    let hooks_dir = root.join("hooks");
    if fs::create_dir_all(&hooks_dir).is_err() {
        let _ = fs::remove_dir_all(&root);
        return None;
    }
    let payload = grok_hooks_payload(&exe);
    if write_json_file(&hooks_dir.join("hooks.json"), &payload).is_err() {
        let _ = fs::remove_dir_all(&root);
        return None;
    }
    Some(FirstDocGateBundleGuard { root })
}

/// Process-scoped Antigravity customization root (`--add-dir <dir>`) containing
/// `.agents/hooks.json` with a `PreToolUse` command hook.
#[cfg(test)]
pub(crate) fn prepare_antigravity_add_dir_bundle(
    exe_override: Option<&Path>,
) -> Option<FirstDocGateBundleGuard> {
    if !gate_enabled() {
        return None;
    }
    let exe = exe_override
        .map(Path::to_path_buf)
        .or_else(current_xmatrix_exe)?;
    let root = create_private_temp_dir("xmatrix-agy-gate-root").ok()?;
    let agents_dir = root.join(".agents");
    if fs::create_dir_all(&agents_dir).is_err() {
        let _ = fs::remove_dir_all(&root);
        return None;
    }
    let payload = antigravity_hooks_payload(&exe);
    if write_json_file(&agents_dir.join("hooks.json"), &payload).is_err() {
        let _ = fs::remove_dir_all(&root);
        return None;
    }
    Some(FirstDocGateBundleGuard { root })
}

/// Process-scoped Claude Code settings file (`--settings <path>`) with
/// `hooks.PreToolUse`.
#[cfg(test)]
pub(crate) fn prepare_claude_settings_bundle(
    exe_override: Option<&Path>,
) -> Option<(FirstDocGateBundleGuard, PathBuf)> {
    if !gate_enabled() {
        return None;
    }
    let exe = exe_override
        .map(Path::to_path_buf)
        .or_else(current_xmatrix_exe)?;
    let root = create_private_temp_dir("xmatrix-claude-gate-settings").ok()?;
    let settings_path = root.join("settings.json");
    let payload = claude_settings_payload(&exe);
    if write_json_file(&settings_path, &payload).is_err() {
        let _ = fs::remove_dir_all(&root);
        return None;
    }
    Some((FirstDocGateBundleGuard { root }, settings_path))
}

/// Insert `--plugin-dir <dir>` before `stdio` (or append if absent) in Grok
/// ACP argv without disturbing existing flags.
pub(crate) fn inject_grok_plugin_dir_arg(args: &mut Vec<String>, plugin_dir: &Path) {
    let dir_str = plugin_dir.to_string_lossy().into_owned();
    let idx = args
        .iter()
        .position(|arg| arg == "stdio")
        .unwrap_or(args.len());
    args.splice(idx..idx, ["--plugin-dir".to_string(), dir_str]);
}

/// Append `--add-dir <dir>` to Antigravity ACP argv.
pub(crate) fn inject_antigravity_add_dir_arg(args: &mut Vec<String>, add_dir: &Path) {
    args.push("--add-dir".to_string());
    args.push(add_dir.to_string_lossy().into_owned());
}

/// True when `cmd` refers to the real harness binary (not a mock test script
/// like `node`, `sh`, or `python3`), so unit tests with fake stdio binaries
/// never receive unexpected CLI flags.
pub(crate) fn is_real_vendor_launcher(cmd: &str, expected_stem: &str) -> bool {
    let stem = xmatrix_cli_agent::launcher_stem(cmd);
    stem == expected_stem
        || (expected_stem == "antigravity" && stem == "agy")
        || (expected_stem == "claude" && matches!(stem.as_str(), "claude" | "claude_code"))
}

/// Decide whether a cold-start `XMATRIX_INITIAL_MESSAGE` came from a human user
/// (excluding system, norn, scheduled, GitHub/app, page-update, and agent turns).
pub(crate) fn initial_message_is_human(prompt: &str, message_id: Option<&str>) -> bool {
    let Some(id) = message_id.map(str::trim).filter(|id| !id.is_empty()) else {
        return false;
    };
    const NON_HUMAN_PREFIXES: &[&str] = &[
        "system:",
        "norn:",
        "scheduled-message:",
        "app:",
        "page-update:",
        "turn-failure:",
        "activity:",
        "instruction:",
    ];
    if NON_HUMAN_PREFIXES
        .iter()
        .any(|prefix| id.starts_with(prefix))
    {
        return false;
    }
    let first_line = prompt
        .lines()
        .find(|line| !line.trim().is_empty())
        .unwrap_or("");
    first_line.starts_with("xMatrix channel ")
        && (first_line.contains(" [user]:") || first_line.contains(" [user] editedBy="))
}

fn read_state(path: &Path) -> error::Result<FirstDocGateState> {
    let raw = fs::read_to_string(path).map_err(|err| {
        CliError::Launch(format!(
            "Failed to read first-doc gate '{}': {err}",
            path.display()
        ))
    })?;
    serde_json::from_str(&raw).map_err(|err| {
        CliError::Launch(format!(
            "Failed to parse first-doc gate '{}': {err}",
            path.display()
        ))
    })
}

fn write_json_file(path: &Path, value: &serde_json::Value) -> error::Result<()> {
    let bytes = serde_json::to_vec_pretty(value)
        .map_err(|err| CliError::Launch(format!("Failed to serialize gate hook JSON: {err}")))?;
    let mut file = OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(path)
        .map_err(|err| CliError::Launch(format!("Failed to write '{}': {err}", path.display())))?;
    file.write_all(&bytes)
        .map_err(|err| CliError::Launch(format!("Failed to write '{}': {err}", path.display())))?;
    Ok(())
}

fn write_state_atomic(path: &Path, state: &FirstDocGateState) -> error::Result<()> {
    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    let tmp = parent.join(format!(
        ".gate-{}-{}.tmp",
        std::process::id(),
        uuid::Uuid::new_v4()
    ));
    let bytes = serde_json::to_vec(state)
        .map_err(|err| CliError::Launch(format!("Failed to serialize first-doc gate: {err}")))?;
    let write_res = (|| -> std::io::Result<()> {
        let mut f = OpenOptions::new().create_new(true).write(true).open(&tmp)?;
        f.write_all(&bytes)?;
        f.sync_all()?;
        Ok(())
    })();
    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp);
        return Err(CliError::Launch(format!(
            "Failed to write first-doc gate '{}': {err}",
            path.display()
        )));
    }
    if let Err(err) = fs::rename(&tmp, path) {
        let _ = fs::remove_file(&tmp);
        return Err(CliError::Launch(format!(
            "Failed to replace first-doc gate '{}': {err}",
            path.display()
        )));
    }
    Ok(())
}

fn with_gate_lock<T>(gate_path: &Path, f: impl FnOnce() -> error::Result<T>) -> error::Result<T> {
    let lock_path = gate_path.with_extension("lock");
    let deadline = Instant::now() + Duration::from_millis(LOCK_WAIT_LIMIT_MS);
    let mut acquired = false;
    loop {
        match OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&lock_path)
        {
            Ok(_) => {
                acquired = true;
                break;
            }
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => {
                // Reclaim stale locks left behind by a killed hook process.
                if let Ok(meta) = fs::metadata(&lock_path)
                    && let Ok(modified) = meta.modified()
                    && modified.elapsed().unwrap_or_default() > Duration::from_secs(5)
                {
                    let _ = fs::remove_file(&lock_path);
                    continue;
                }
                if Instant::now() >= deadline {
                    break;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            Err(_) => break,
        }
    }
    let result = f();
    if acquired {
        let _ = fs::remove_file(&lock_path);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inactive_and_unlocked_states_allow_immediately() {
        let dir = create_private_temp_dir("xm-gate-unit-allow").unwrap();
        let path = dir.join("gate.json");
        write_state_atomic(&path, &FirstDocGateState::default()).unwrap();
        assert_eq!(evaluate_gate_file(&path, 50).unwrap(), GateDecision::Allow);

        let mut unlocked = FirstDocGateState {
            active: true,
            unlocked: true,
            ..Default::default()
        };
        write_state_atomic(&path, &unlocked).unwrap();
        assert_eq!(evaluate_gate_file(&path, 50).unwrap(), GateDecision::Allow);

        // Missing file also allows cleanly.
        unlocked.active = false;
        let _ = fs::remove_file(&path);
        assert_eq!(evaluate_gate_file(&path, 0).unwrap(), GateDecision::Allow);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn parallel_denies_coalesce_and_exhaustion_stays_fail_closed() {
        let dir = create_private_temp_dir("xm-gate-unit-deny").unwrap();
        let path = dir.join("gate.json");
        let state = FirstDocGateState {
            active: true,
            unlocked: false,
            channel_id: Some("ch-1".into()),
            target_hint: Some("under:msg-42".into()),
            max_deny_rounds: 2,
            ..Default::default()
        };
        write_state_atomic(&path, &state).unwrap();

        // Three parallel tool calls in round 1 stay in deny_rounds == 1.
        for _ in 0..3 {
            match evaluate_gate_file(&path, 0).unwrap() {
                GateDecision::Deny { reason, exhausted } => {
                    assert!(reason.contains("⟦doc under:msg-42⟧"));
                    assert!(!exhausted);
                }
                GateDecision::Allow => panic!("expected deny"),
            }
        }
        let s1 = read_state(&path).unwrap();
        assert_eq!(s1.deny_rounds, 1);
        assert_eq!(s1.deny_calls, 3);
        assert!(!s1.exhausted);

        // Simulate next LLM round (>1s later): round 2 still denies without exhausting.
        let mut s2 = s1;
        s2.last_deny_at_ms = s2.last_deny_at_ms.saturating_sub(2_000);
        write_state_atomic(&path, &s2).unwrap();
        match evaluate_gate_file(&path, 0).unwrap() {
            GateDecision::Deny { exhausted, .. } => assert!(!exhausted),
            GateDecision::Allow => panic!("expected deny on round 2"),
        }
        assert_eq!(read_state(&path).unwrap().deny_rounds, 2);

        // Round 3 exceeds max_deny_rounds=2: STILL denies (never fails open) and marks exhausted.
        let mut s3 = read_state(&path).unwrap();
        s3.last_deny_at_ms = s3.last_deny_at_ms.saturating_sub(2_000);
        write_state_atomic(&path, &s3).unwrap();
        match evaluate_gate_file(&path, 0).unwrap() {
            GateDecision::Deny { reason, exhausted } => {
                assert!(exhausted);
                assert!(reason.contains("exhausted"));
            }
            GateDecision::Allow => panic!("exhaustion must remain fail-closed"),
        }
        assert!(read_state(&path).unwrap().exhausted);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn grace_window_catches_same_turn_unlock_race() {
        let dir = create_private_temp_dir("xm-gate-unit-grace").unwrap();
        let path = dir.join("gate.json");
        let state = FirstDocGateState {
            active: true,
            unlocked: false,
            channel_id: Some("ch-race".into()),
            ..Default::default()
        };
        write_state_atomic(&path, &state).unwrap();

        let unlock_path = path.clone();
        let handle = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(45));
            let mut s = read_state(&unlock_path).unwrap();
            s.unlocked = true;
            write_state_atomic(&unlock_path, &s).unwrap();
        });

        let decision = evaluate_gate_file(&path, 350).unwrap();
        handle.join().unwrap();
        assert_eq!(decision, GateDecision::Allow);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn output_formats_and_bundles_match_harness_contracts() {
        let deny = GateDecision::Deny {
            reason: "write doc first".into(),
            exhausted: false,
        };
        assert_eq!(
            format_decision_json(GateHookFormat::Grok, &deny),
            serde_json::json!({"decision": "deny", "reason": "write doc first"})
        );
        assert_eq!(
            format_decision_json(GateHookFormat::Antigravity, &GateDecision::Allow),
            serde_json::json!({"decision": "allow"})
        );
        assert_eq!(
            format_decision_json(GateHookFormat::Claude, &deny)["hookSpecificOutput"]["permissionDecision"],
            "deny"
        );
        assert_eq!(
            format_decision_json(GateHookFormat::Claude, &GateDecision::Allow),
            serde_json::json!({})
        );
        assert_eq!(
            format_decision_json(GateHookFormat::Codex, &GateDecision::Allow),
            serde_json::json!({})
        );
        assert_eq!(
            format_decision_json(GateHookFormat::Raw, &deny),
            serde_json::json!({"allow": false, "reason": "write doc first", "exhausted": false})
        );

        let fake_exe = Path::new("/usr/local/bin/xmatrix");
        let grok_bundle = prepare_grok_plugin_bundle(Some(fake_exe)).unwrap();
        let grok_hooks: serde_json::Value = serde_json::from_str(
            &fs::read_to_string(grok_bundle.path().join("hooks/hooks.json")).unwrap(),
        )
        .unwrap();
        assert!(
            grok_hooks["hooks"]["PreToolUse"][0]["hooks"][0]["command"]
                .as_str()
                .unwrap()
                .contains("first-doc-gate --format grok")
        );

        let agy_bundle = prepare_antigravity_add_dir_bundle(Some(fake_exe)).unwrap();
        let agy_hooks: serde_json::Value = serde_json::from_str(
            &fs::read_to_string(agy_bundle.path().join(".agents/hooks.json")).unwrap(),
        )
        .unwrap();
        assert!(
            agy_hooks["xmatrix-first-doc-gate"]["PreToolUse"][0]["hooks"][0]["command"]
                .as_str()
                .unwrap()
                .contains("first-doc-gate --format agy")
        );

        let (_claude_guard, claude_path) = prepare_claude_settings_bundle(Some(fake_exe)).unwrap();
        let claude_hooks: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&claude_path).unwrap()).unwrap();
        assert!(
            claude_hooks["hooks"]["PreToolUse"][0]["hooks"][0]["command"]
                .as_str()
                .unwrap()
                .contains("first-doc-gate --format claude")
        );
    }

    #[test]
    fn initial_message_human_detection_filters_non_human_sources() {
        assert!(initial_message_is_human(
            "xMatrix channel ch-1 #4 messageId=m1 deliveredAt=2026-12-23T21:00:00Z from Daniel [user]:hello",
            Some("m1")
        ));
        assert!(!initial_message_is_human(
            "xMatrix channel ch-1 #4 messageId=m1 deliveredAt=2026-12-23T21:00:00Z from codex:1 [agent]:hello",
            Some("m1")
        ));
        assert!(!initial_message_is_human(
            "xMatrix channel ch-1 #4 messageId=norn:1 deliveredAt=2026-12-23T21:00:00Z from Daniel [user]:hello",
            Some("norn:1")
        ));
        assert!(!initial_message_is_human("plain text", Some("m1")));
    }

    #[test]
    fn grok_plugin_dir_inserts_before_stdio() {
        let mut args = vec!["agent".into(), "--always-approve".into(), "stdio".into()];
        inject_grok_plugin_dir_arg(&mut args, Path::new("/tmp/p"));
        assert_eq!(
            args,
            vec![
                "agent",
                "--always-approve",
                "--plugin-dir",
                "/tmp/p",
                "stdio"
            ]
        );
    }
}
