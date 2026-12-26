//! Shared first-public-doc `PreToolUse` gate for all xMatrix harnesses.
//!
//! When a human sends a complete request to an Agent, tools must not execute
//! before the Agent emits its first public `⟦doc …⟧ … ⟦/doc⟧` sentence in the
//! Channel. The wrapper owns a single per-process JSON state file exported via
//! [`FIRST_DOC_GATE_ENV`], armed on human `turn_started`, unlocked immediately
//! when `runtime_live_output` observes a valid closed Channel `⟦doc …⟧` (or
//! comment reply), and disarmed when the turn ends.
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
    GrokPostTool,
    Antigravity,
    Claude,
    Codex,
    Raw,
}

impl GateHookFormat {
    pub(crate) fn parse(raw: &str) -> error::Result<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "grok" => Ok(Self::Grok),
            "grok-post-tool" | "grok_post_tool" => Ok(Self::GrokPostTool),
            "agy" | "antigravity" => Ok(Self::Antigravity),
            "claude" | "claude_code" | "claude-code" => Ok(Self::Claude),
            "codex" => Ok(Self::Codex),
            "raw" | "opencode" => Ok(Self::Raw),
            other => Err(CliError::Launch(format!(
                "unsupported first-doc-gate format '{other}' (expected grok, grok-post-tool, agy, claude, codex, or raw)"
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
    /// Pending ephemeral `[xMatrix live-sync]` reminder delivered once via
    /// Grok's `PostToolUse` hook `additionalContext`. Never holds queued user
    /// messages (those remain on the ACP prompt queue to avoid duplicates).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) pending_nudge: Option<String>,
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
            pending_nudge: None,
            updated_at_ms: now_unix_ms(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum GateDecision {
    Allow,
    Deny { reason: String, exhausted: bool },
}

#[derive(Debug)]
struct ProcessGateHandle {
    dir: PathBuf,
    gate_path: PathBuf,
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
    });
    Some(gate_path)
}

/// Return the launcher path. Reuse the same bundle across standby adoption.
fn install_hook_bundle(dir: &Path, exe: &Path, format: GateHookFormat) -> Option<PathBuf> {
    let (root, file, namespace, name) = match format {
        GateHookFormat::Grok => ("grok-plugin", "hooks/hooks.json", "hooks", "grok"),
        GateHookFormat::Antigravity => (
            "agy-root",
            ".agents/hooks.json",
            "xmatrix-first-doc-gate",
            "agy",
        ),
        GateHookFormat::Claude => ("claude-settings.json", "", "hooks", "claude"),
        _ => return None,
    };
    let root = dir.join(root);
    let path = if file.is_empty() {
        root.clone()
    } else {
        root.join(file)
    };
    if !path.exists() {
        fs::create_dir_all(path.parent()?).ok()?;
        let mut events = serde_json::Map::new();
        events.insert(
            "PreToolUse".to_string(),
            serde_json::json!([{
                "matcher": "*",
                "hooks": [{
                    "type": "command",
                    "command": hook_command_line(exe, name),
                    "timeout": 10,
                }],
            }]),
        );
        if format == GateHookFormat::Grok {
            events.insert(
                "PostToolUse".to_string(),
                serde_json::json!([{
                    "matcher": "*",
                    "hooks": [{
                        "type": "command",
                        "command": hook_command_line(exe, "grok-post-tool"),
                        "timeout": 10,
                    }],
                }]),
            );
        }
        let payload = serde_json::json!({ (namespace): serde_json::Value::Object(events) });
        write_json_file(&path, &payload).ok()?;
    }
    Some(root)
}

fn process_bundle(format: GateHookFormat) -> Option<PathBuf> {
    ensure_process_gate_path()?;
    let exe = std::env::current_exe().ok()?;
    let slot = process_gate_slot()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    install_hook_bundle(&slot.as_ref()?.dir, &exe, format)
}

pub(crate) fn process_grok_plugin_dir() -> Option<PathBuf> {
    process_bundle(GateHookFormat::Grok)
}

pub(crate) fn process_antigravity_add_dir() -> Option<PathBuf> {
    process_bundle(GateHookFormat::Antigravity)
}

pub(crate) fn process_claude_settings_path() -> Option<PathBuf> {
    process_bundle(GateHookFormat::Claude)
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
        pending_nudge: None,
        updated_at_ms: now_unix_ms(),
    };
    let _ = with_gate_lock(&path, || write_state_atomic(&path, &next));
}

/// Queue an ephemeral `[xMatrix live-sync]` reminder for Grok's next
/// `PostToolUse` hook invocation (replaces any unconsumed prior reminder).
/// Returns `false` if this process has no gate file or the text is empty.
pub(crate) fn queue_post_tool_nudge(text: &str) -> bool {
    current_process_gate_path().is_some_and(|path| queue_reminder(&path, text))
}

fn queue_reminder(path: &Path, text: &str) -> bool {
    let trimmed = text.trim();
    if !trimmed.starts_with("[xMatrix live-sync] ") {
        return false;
    }
    with_gate_lock(path, || {
        let mut state = read_state(path)?;
        // A late timer must never recreate a gate or wake an unrelated turn.
        if !state.active || state.channel_id.is_none() || state.exhausted {
            return Ok(false);
        }
        state.pending_nudge = Some(trimmed.to_string());
        state.updated_at_ms = now_unix_ms();
        write_state_atomic(path, &state)?;
        Ok(true)
    })
    .unwrap_or(false)
}

/// Atomically consume a queued Grok `PostToolUse` live-sync reminder so it is
/// injected at most once.
pub(crate) fn take_post_tool_nudge(gate_path: &Path) -> error::Result<Option<String>> {
    let Ok(initial) = read_state(gate_path) else {
        return Ok(None);
    };
    if !initial.active || initial.pending_nudge.is_none() {
        return Ok(None);
    }
    with_gate_lock(gate_path, || {
        let mut state = read_state(gate_path)?;
        if !state.active || state.exhausted {
            return Ok(None);
        }
        let taken = state
            .pending_nudge
            .take()
            .filter(|s| s.starts_with("[xMatrix live-sync] "));
        if taken.is_some() {
            state.updated_at_ms = now_unix_ms();
            write_state_atomic(gate_path, &state)?;
        }
        Ok(taken)
    })
}

pub(crate) fn format_grok_post_tool_nudge_json(nudge: &str) -> serde_json::Value {
    serde_json::json!({
        "hookSpecificOutput": {
            "hookEventName": "PostToolUse",
            "additionalContext": nudge,
        }
    })
}

/// A closed public contribution unlocks tools. Turn termination disarms
/// the check even if the agent deliberately stayed silent.
pub(crate) fn unlock_turn(channel_id: &str) {
    finish_gate(channel_id, true);
}

pub(crate) fn disarm_turn(channel_id: &str) {
    finish_gate(channel_id, false);
}

fn finish_gate(channel_id: &str, unlocked: bool) {
    let Some(path) = current_process_gate_path() else {
        return;
    };
    let _ = with_gate_lock(&path, || {
        let mut state = read_state(&path)?;
        let channel_matches = state.channel_id.as_deref() == Some(channel_id);
        let gate_changes =
            state.active && channel_matches && !(unlocked && state.unlocked && !state.exhausted);
        let clear_nudge = state.pending_nudge.is_some()
            && (!unlocked || state.channel_id.is_none() || channel_matches);
        if !gate_changes && !clear_nudge {
            return Ok(());
        }
        if gate_changes {
            state.active = unlocked;
            state.unlocked = unlocked;
            state.exhausted = false;
        }
        if clear_nudge {
            state.pending_nudge = None;
        }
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

    let grace_ms = grace_ms.min(1_500);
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
        (GateHookFormat::GrokPostTool, _) => serde_json::json!({}),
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
    if format == GateHookFormat::GrokPostTool {
        let output = match gate_path
            .as_deref()
            .and_then(|path| take_post_tool_nudge(path).ok().flatten())
        {
            Some(nudge) => format_grok_post_tool_nudge_json(&nudge),
            None => serde_json::json!({}),
        };
        println!("{output}");
        return Ok(());
    }
    let decision = match gate_path {
        Some(path) => evaluate_gate_file(&path, grace_ms)?,
        None => GateDecision::Allow,
    };
    let output = format_decision_json(format, &decision);
    println!("{output}");
    Ok(())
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

pub(crate) fn hook_command_line(exe: &Path, format_arg: &str) -> String {
    format!(
        "{} first-doc-gate --format {format_arg}",
        shell_quote_exe(exe)
    )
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

/// Decide whether a cold-start or resumed `XMATRIX_INITIAL_MESSAGE` came from a
/// human user (excluding system, norn, scheduled, GitHub/app, page-update, and
/// agent turns).
#[cfg(test)]
pub(crate) fn initial_message_is_human(prompt: &str, message_id: Option<&str>) -> bool {
    initial_message_is_human_with_author(prompt, message_id, None)
}

/// Decide whether a launch message came from a human user. Uses the Hub-framed
/// turn header when present; falls back to the DB-frozen `author_kind` when
/// `launch-context` was skipped (e.g. `resume: true` resting wakes) or
/// unavailable, provided the message carries non-empty body text.
pub(crate) fn initial_message_is_human_with_author(
    prompt: &str,
    message_id: Option<&str>,
    author_kind: Option<&str>,
) -> bool {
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
    if first_line.starts_with("xMatrix channel ") {
        // A quoted user header inside an agent's body must not arm the check.
        return first_line
            .split_once(" from ")
            .and_then(|(_, author)| author.split_once(" ["))
            .is_some_and(|(_, tag)| {
                tag.starts_with("user]:") || tag.starts_with("user] editedBy=")
            });
    }
    !first_line.is_empty()
        && author_kind.is_some_and(|kind| kind.trim().eq_ignore_ascii_case("user"))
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
    if !acquired {
        return Err(CliError::Launch(
            "First-doc gate lock unavailable".to_owned(),
        ));
    }
    let result = f();
    let _ = fs::remove_file(&lock_path);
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
        let dir = create_private_temp_dir("gate-test").unwrap();
        for (format, path, namespace, name) in [
            (GateHookFormat::Grok, "hooks/hooks.json", "hooks", "grok"),
            (
                GateHookFormat::Antigravity,
                ".agents/hooks.json",
                "xmatrix-first-doc-gate",
                "agy",
            ),
            (GateHookFormat::Claude, "", "hooks", "claude"),
        ] {
            let root = install_hook_bundle(&dir, fake_exe, format).unwrap();
            assert_eq!(
                install_hook_bundle(&dir, fake_exe, format),
                Some(root.clone())
            );
            let file = if path.is_empty() {
                root
            } else {
                root.join(path)
            };
            let doc: serde_json::Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
            assert_eq!(
                doc[namespace]["PreToolUse"][0]["hooks"][0]["command"],
                hook_command_line(fake_exe, name)
            );
            if format == GateHookFormat::Grok {
                assert_eq!(
                    doc[namespace]["PostToolUse"][0]["hooks"][0]["command"],
                    hook_command_line(fake_exe, "grok-post-tool")
                );
            }
        }
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn grok_post_tool_nudge_delivers_once_and_formats_additional_context() {
        let dir = create_private_temp_dir("xm-gate-unit-nudge").unwrap();
        let path = dir.join("gate.json");
        let state = FirstDocGateState {
            active: true,
            unlocked: true,
            channel_id: Some("ch-grok".into()),

            ..Default::default()
        };
        write_state_atomic(&path, &state).unwrap();

        let reminder = "[xMatrix live-sync] share progress inside ⟦doc⟧";
        assert!(!queue_reminder(&path, "ordinary queued follow-up"));
        assert!(queue_reminder(&path, reminder));
        let first = take_post_tool_nudge(&path).unwrap();
        assert_eq!(
            first.as_deref(),
            Some("[xMatrix live-sync] share progress inside ⟦doc⟧")
        );
        // Second call sees empty state: delivered at most once.
        assert_eq!(take_post_tool_nudge(&path).unwrap(), None);
        // Gate active/unlocked state was preserved untouched.
        let after = read_state(&path).unwrap();
        assert!(after.active && after.unlocked && after.pending_nudge.is_none());

        let inactive = FirstDocGateState {
            active: false,
            ..after
        };
        write_state_atomic(&path, &inactive).unwrap();
        assert!(!queue_reminder(&path, reminder));
        assert!(take_post_tool_nudge(&path).unwrap().is_none());
        let payload = format_grok_post_tool_nudge_json("reminder text");
        assert_eq!(
            payload,
            serde_json::json!({
                "hookSpecificOutput": {
                    "hookEventName": "PostToolUse",
                    "additionalContext": "reminder text",
                }
            })
        );
        let _ = fs::remove_dir_all(&dir);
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
        // Resumed wakes (and launch-context fallbacks) have raw body text and rely on DB-frozen author_kind.
        assert!(initial_message_is_human_with_author(
            "plain text",
            Some("m1"),
            Some("user")
        ));
        assert!(!initial_message_is_human_with_author(
            "   \n  ",
            Some("m1"),
            Some("user")
        ));
        assert!(!initial_message_is_human_with_author(
            "plain text",
            Some("m1"),
            Some("agent")
        ));
        assert!(!initial_message_is_human_with_author(
            "plain text",
            Some("norn:1"),
            Some("user")
        ));
        assert!(!initial_message_is_human_with_author(
            "xMatrix channel ch-1 #4 messageId=m1 deliveredAt=2026-12-23T21:00:00Z from codex:1 [agent]:hello",
            Some("m1"),
            Some("user")
        ));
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
