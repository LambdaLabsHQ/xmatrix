// What an Instance with work in hand waits on while its model produces nothing
// (docs/design/agent-status.md). A runtime feeds in the tool calls it sees open
// and close; the wait it reports is the oldest call still open past the
// threshold. It says what the harness itself says about the call, unchanged:
// the description the model gave it, else the command, URL, query or tool
// name; and between turns the descriptions of the background tasks.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, UNIX_EPOCH};

use serde_json::Value;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::protocol;

/// A tool call that has not returned after this long is a wait, not work.
pub(crate) const TOOL_WAIT_THRESHOLD: Duration = Duration::from_secs(15);

/// The longest label carried, in characters.
const LABEL_MAX_CHARS: usize = 160;
/// The longest detail (a command line, a task's description), in characters.
const DETAIL_MAX_CHARS: usize = 300;
/// The most details carried.
const DETAILS_MAX: usize = 4;

/// What one tool call waits on, as the harness put it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ToolWait {
    /// The call's description, or the command, URL, query or tool name.
    pub(crate) label: String,
    /// The command line, when the label is its description.
    pub(crate) details: Vec<String>,
}

struct OpenTool {
    wait: ToolWait,
    opened: Instant,
    opened_millis: u64,
}

/// The tool calls open in the current turn.
pub(crate) struct ToolWaits {
    open: HashMap<String, OpenTool>,
    threshold: Duration,
}

impl Default for ToolWaits {
    fn default() -> Self {
        Self::new(TOOL_WAIT_THRESHOLD)
    }
}

impl ToolWaits {
    pub fn new(threshold: Duration) -> Self {
        Self {
            open: HashMap::new(),
            threshold,
        }
    }

    /// A call opened; a repeated id keeps its first open time.
    pub(crate) fn open(&mut self, id: String, wait: ToolWait, now: Instant, now_millis: u64) {
        self.open.entry(id).or_insert(OpenTool {
            wait,
            opened: now,
            opened_millis: now_millis,
        });
    }

    /// Update an open call's wait description while keeping its original open
    /// time, or open it if it was not yet tracked.
    pub(crate) fn update(&mut self, id: String, wait: ToolWait, now: Instant, now_millis: u64) {
        self.open
            .entry(id)
            .and_modify(|entry| entry.wait = wait.clone())
            .or_insert(OpenTool {
                wait,
                opened: now,
                opened_millis: now_millis,
            });
    }

    pub(crate) fn close(&mut self, id: &str) {
        self.open.remove(id);
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.open.is_empty()
    }

    /// Whether a call other than those in `except` (long-running daemons the
    /// agent does not wait on) is still open.
    pub(crate) fn has_open_except(&self, except: &HashSet<String>) -> bool {
        self.open.keys().any(|id| !except.contains(id))
    }

    /// Whether a call other than those in `except` is still open and younger
    /// than `max_age`. Prevents a hung synchronous tool or missed terminal
    /// `tool_call_update` from extending a silent turn for the full 4h cap.
    pub(crate) fn has_fresh_open_except(
        &self,
        except: &HashSet<String>,
        now: Instant,
        max_age: Duration,
    ) -> bool {
        self.open.iter().any(|(id, tool)| {
            !except.contains(id) && now.saturating_duration_since(tool.opened) < max_age
        })
    }

    /// Drain still-open calls ordered oldest-first (used when a turn ends with
    /// background tasks still in progress).
    pub(crate) fn drain_open(&mut self) -> Vec<(String, ToolWait, u64)> {
        let mut entries: Vec<_> = self.open.drain().collect();
        entries
            .sort_by(|(id_a, a), (id_b, b)| a.opened.cmp(&b.opened).then_with(|| id_a.cmp(id_b)));
        entries
            .into_iter()
            .map(|(id, tool)| (id, tool.wait, tool.opened_millis))
            .collect()
    }

    /// The turn ended: whatever it left open is no longer waited on.
    pub(crate) fn clear(&mut self) {
        self.open.clear();
    }

    fn oldest(&self) -> Option<&OpenTool> {
        self.open.values().min_by_key(|tool| tool.opened)
    }

    /// When the oldest open call becomes a wait, while that is still ahead.
    pub(crate) fn deadline(&self, now: Instant) -> Option<Instant> {
        let deadline = self.oldest()?.opened + self.threshold;
        (deadline > now).then_some(deadline)
    }

    /// The wait at `now`: the oldest call open past the threshold.
    pub(crate) fn waiting(&self, now: Instant) -> Option<protocol::AgentRuntimeWaiting> {
        let tool = self
            .oldest()
            .filter(|tool| now.saturating_duration_since(tool.opened) >= self.threshold)?;
        Some(protocol::AgentRuntimeWaiting {
            kind: "tool".into(),
            count: None,
            label: Some(tool.wait.label.clone()),
            details: tool.wait.details.clone(),
            since_millis: tool.opened_millis,
        })
    }
}

/// Background tasks still running after their turn ended, with the
/// descriptions they were started with.
pub(crate) fn background_wait(
    count: u32,
    descriptions: &[&str],
    since_millis: u64,
) -> Option<protocol::AgentRuntimeWaiting> {
    (count > 0).then(|| protocol::AgentRuntimeWaiting {
        kind: "background".into(),
        // The fact; clients word it ("2 tasks").
        label: None,
        count: Some(count),
        details: descriptions
            .iter()
            .filter_map(|description| one_line(description, DETAIL_MAX_CHARS))
            .take(DETAILS_MAX)
            .collect(),
        since_millis,
    })
}

/// Text as it is shown: one line, trimmed, at most `max` characters; `None`
/// when nothing is left.
fn one_line(text: &str, max: usize) -> Option<String> {
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if line.is_empty() {
        return None;
    }
    if line.chars().count() <= max {
        return Some(line);
    }
    let cut: String = line.chars().take(max - 1).collect();
    Some(format!("{}…", cut.trim_end()))
}

/// The wait for a call: its description with the command under it, else the
/// first of `fallbacks` that says anything, else `name`.
fn tool_wait(
    description: Option<&str>,
    command: Option<&str>,
    fallbacks: &[Option<&str>],
    name: &str,
) -> ToolWait {
    let command_line = command.and_then(|command| one_line(command, DETAIL_MAX_CHARS));
    if let Some(label) = description.and_then(|description| one_line(description, LABEL_MAX_CHARS))
    {
        return ToolWait {
            label,
            details: command_line.into_iter().collect(),
        };
    }
    if let Some(label) = command.and_then(|command| one_line(command, LABEL_MAX_CHARS)) {
        // A command longer than a label keeps more of itself under it.
        let details = command_line
            .filter(|line| *line != label)
            .into_iter()
            .collect();
        return ToolWait { label, details };
    }
    let label = fallbacks
        .iter()
        .find_map(|text| text.and_then(|text| one_line(text, LABEL_MAX_CHARS)))
        .or_else(|| one_line(name, LABEL_MAX_CHARS))
        .unwrap_or_else(|| "a tool".into());
    ToolWait {
        label,
        details: Vec::new(),
    }
}

/// The wait for a Claude Code tool call, or `None` for a call that is never a
/// wait: a subagent (`Task`, `Agent`) is working, not waiting.
pub(crate) fn claude_tool_wait(tool: &str, input: &Value) -> Option<ToolWait> {
    if matches!(tool, "Task" | "Agent") {
        return None;
    }
    let text = |pointer: &str| input.pointer(pointer).and_then(Value::as_str);
    Some(tool_wait(
        text("/description"),
        text("/command"),
        &[text("/url"), text("/query"), text("/questions/0/question")],
        tool,
    ))
}

/// The wait for a Codex app-server thread item, or `None` for an item that is
/// never a wait: messages, reasoning, file edits, and subagent calls.
pub(crate) fn codex_item_wait(item: &Value) -> Option<ToolWait> {
    let kind = item.get("type").and_then(Value::as_str)?;
    let text = |key: &str| item.get(key).and_then(Value::as_str);
    match kind {
        "commandExecution" => {
            let command = crate::runtime_channel_activity::codex_command_text(item);
            Some(tool_wait(None, command.as_deref(), &[], kind))
        }
        "webSearch" => Some(tool_wait(None, None, &[text("query")], kind)),
        "mcpToolCall" | "dynamicToolCall" => {
            let name = [text("server"), text("tool")]
                .into_iter()
                .flatten()
                .collect::<Vec<_>>()
                .join(" ");
            Some(tool_wait(None, None, &[Some(name.as_str())], kind))
        }
        _ => None,
    }
}

/// Whether an ACP `tool_call` / `tool_call_update` status marks the call ended.
pub(crate) fn acp_tool_is_terminal(status: Option<&str>) -> bool {
    status.is_some_and(|raw| {
        matches!(
            raw.trim().to_ascii_lowercase().as_str(),
            "completed"
                | "failed"
                | "cancelled"
                | "canceled"
                | "error"
                | "done"
                | "succeeded"
                | "finished"
                | "rejected"
                | "aborted"
        )
    })
}

/// Whether an ACP tool call explicitly started a long-lived daemon process or
/// standing cron (`IsDaemon: true`), which the agent is not waiting on to end.
pub(crate) fn acp_tool_is_daemon(update: &Value) -> bool {
    let input = update.get("rawInput").or_else(|| update.get("args"));
    input.is_some_and(|input| {
        input.get("IsDaemon").and_then(Value::as_bool) == Some(true)
            || input.get("isDaemon").and_then(Value::as_bool) == Some(true)
    })
}

/// Whether an ACP `tool_call_update` carries tool metadata rather than only a
/// status change.
pub(crate) fn acp_tool_has_wait_metadata(update: &Value) -> bool {
    update.get("rawInput").is_some()
        || update.get("args").is_some()
        || update
            .get("title")
            .and_then(Value::as_str)
            .is_some_and(|text| !text.trim().is_empty())
        || update
            .get("name")
            .and_then(Value::as_str)
            .is_some_and(|text| !text.trim().is_empty())
}

pub(crate) fn acp_command_text(input: &Value) -> Option<String> {
    for key in ["CommandLine", "command", "cmd"] {
        match input.get(key) {
            Some(Value::String(command)) if !command.trim().is_empty() => {
                return Some(command.clone());
            }
            Some(Value::Array(words)) => {
                let joined = words
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join(" ");
                if !joined.trim().is_empty() {
                    return Some(joined);
                }
            }
            _ => {}
        }
    }
    None
}

/// The wait for an ACP `tool_call` / `tool_call_update` payload, or `None` for
/// a subagent call (a subagent is working, not waiting).
pub(crate) fn acp_tool_wait(update: &Value) -> Option<ToolWait> {
    let name = update.get("name").and_then(Value::as_str);
    if matches!(name, Some("Task" | "Agent" | "invoke_subagent")) {
        return None;
    }
    let title = update.get("title").and_then(Value::as_str);
    let input = update.get("rawInput").or_else(|| update.get("args"));
    let text = |pointer: &str| {
        input
            .and_then(|value| value.pointer(pointer))
            .and_then(Value::as_str)
    };
    let description = text("/toolSummary")
        .or_else(|| text("/description"))
        .or_else(|| text("/Description"));
    let command = input.and_then(acp_command_text);
    let fallback_name = name.or(title).unwrap_or("tool");
    Some(tool_wait(
        description,
        command.as_deref(),
        &[
            text("/url"),
            text("/query"),
            text("/Prompt"),
            text("/questions/0/question"),
            title,
        ],
        fallback_name,
    ))
}

#[derive(Debug, Clone)]
struct AcpBackgroundTask {
    description: String,
    opened_millis: u64,
}

/// Background tasks that outlived an ACP turn (for example Antigravity
/// background `run_command`, `schedule`, and `run_workflow` tool calls left
/// `in_progress` when `session/prompt` returned `end_turn`).
#[derive(Debug, Default)]
pub(crate) struct AcpBackgroundTasks {
    running: HashMap<String, AcpBackgroundTask>,
    since_millis: Option<u64>,
}

impl AcpBackgroundTasks {
    pub(crate) fn insert(&mut self, id: String, description: String, opened_millis: u64) {
        self.running.entry(id).or_insert(AcpBackgroundTask {
            description,
            opened_millis,
        });
        self.since_millis = Some(match self.since_millis {
            Some(existing) => existing.min(opened_millis),
            None => opened_millis,
        });
    }

    pub(crate) fn remove(&mut self, id: &str) -> bool {
        let removed = self.running.remove(id).is_some();
        if self.running.is_empty() {
            self.since_millis = None;
        }
        removed
    }

    pub(crate) fn clear(&mut self) {
        self.running.clear();
        self.since_millis = None;
    }

    /// Drop promoted tool entries that outlived `max_age` without ever
    /// receiving a terminal `tool_call_update` so ghost entries cannot
    /// permanently suppress turn timeouts or block daemon idle-run upgrades.
    pub(crate) fn prune_stale(&mut self, now_millis: u64, max_age: Duration) -> bool {
        if self.running.is_empty() {
            return false;
        }
        let max_age_millis = u64::try_from(max_age.as_millis()).unwrap_or(u64::MAX);
        let before = self.running.len();
        self.running
            .retain(|_, task| now_millis.saturating_sub(task.opened_millis) < max_age_millis);
        if self.running.len() == before {
            return false;
        }
        self.since_millis = self.running.values().map(|task| task.opened_millis).min();
        true
    }

    pub(crate) fn count(&self) -> u32 {
        self.running.len() as u32
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.running.is_empty()
    }

    pub(crate) fn waiting(&self) -> Option<protocol::AgentRuntimeWaiting> {
        let since_millis = self.since_millis?;
        let mut entries: Vec<_> = self.running.iter().collect();
        entries.sort_by(|(id_a, a), (id_b, b)| {
            a.opened_millis
                .cmp(&b.opened_millis)
                .then_with(|| id_a.cmp(id_b))
        });
        let descriptions: Vec<&str> = entries
            .iter()
            .map(|(_, task)| task.description.as_str())
            .collect();
        background_wait(self.count(), &descriptions, since_millis)
    }
}

#[derive(Debug, Clone)]
struct OpenExecuteTool {
    description: Option<String>,
    started_millis: u64,
    is_daemon: bool,
}

#[derive(Debug, Clone)]
struct TrackedChildCommand {
    pids: HashSet<u32>,
    description: String,
    started_millis: u64,
}

/// Tracks background shell commands that outlive a Cursor ACP `Shell` tool call.
///
/// Cursor CLI (`cursor-agent acp`) immediately reports `status: "completed"`
/// for background `Shell` calls (`block_until_ms: 0` or backgrounded after
/// timeout) and silently drops `AwaitShell` (`awaitToolCall`) without emitting
/// any ACP frames while waiting. Tracking descendant PIDs that appear during an
/// `execute` tool call and remain alive after its `completed` update lets
/// `AcpSession` report an honest `waiting` state and avoid false 5-minute
/// stall notices or 30-minute turn timeouts without being fooled by persistent
/// startup/MCP child processes.
#[derive(Debug, Default)]
pub(crate) struct CursorBackgroundCommands {
    enabled: bool,
    baseline_pids: HashSet<u32>,
    open_execute_tools: HashMap<String, OpenExecuteTool>,
    tracked: Vec<TrackedChildCommand>,
}

impl CursorBackgroundCommands {
    pub(crate) fn new(enabled: bool) -> Self {
        Self {
            enabled,
            ..Self::default()
        }
    }

    /// Snapshot pre-turn descendant PIDs strictly before `session/prompt` is
    /// written to stdin so no child spawned during the turn can leak into the
    /// baseline, while persistent startup/MCP children are always excluded.
    pub(crate) fn begin_turn(&mut self, child_pid: Option<u32>) {
        if !self.enabled {
            return;
        }
        self.begin_turn_with(|| {
            child_pid
                .map(xmatrix_process_tree::live_descendant_pids)
                .unwrap_or_default()
        });
    }

    fn begin_turn_with(&mut self, snapshot_pids: impl FnOnce() -> HashSet<u32>) {
        if !self.enabled {
            return;
        }
        self.open_execute_tools.clear();
        let now_pids = snapshot_pids();
        self.prune_dead(&now_pids);
        self.baseline_pids = now_pids;
    }

    pub(crate) fn observe_tool_update(
        &mut self,
        update: &Value,
        child_pid: Option<u32>,
        now_millis: u64,
    ) {
        if !self.enabled {
            return;
        }
        self.observe_tool_update_with(update, now_millis, || {
            child_pid
                .map(xmatrix_process_tree::live_descendant_pids)
                .unwrap_or_default()
        });
    }

    fn observe_tool_update_with(
        &mut self,
        update: &Value,
        now_millis: u64,
        snapshot_pids: impl FnOnce() -> HashSet<u32>,
    ) {
        if !self.enabled {
            return;
        }
        let Some(id) = update.get("toolCallId").and_then(Value::as_str) else {
            return;
        };
        let status = update.get("status").and_then(Value::as_str);
        if acp_tool_is_terminal(status) {
            let Some(tool) = self.open_execute_tools.remove(id) else {
                return;
            };
            let now_pids = snapshot_pids();
            self.prune_dead(&now_pids);
            let surviving: HashSet<u32> = now_pids
                .into_iter()
                .filter(|pid| {
                    !self.baseline_pids.contains(pid)
                        && !self.tracked.iter().any(|entry| entry.pids.contains(pid))
                })
                .collect();
            if tool.is_daemon {
                // Keep explicit daemon PIDs in the baseline so a later
                // non-daemon execute call in the same turn does not claim them.
                self.baseline_pids.extend(surviving);
                return;
            }
            if !surviving.is_empty() {
                self.tracked.push(TrackedChildCommand {
                    pids: surviving,
                    description: tool
                        .description
                        .unwrap_or_else(|| "Background command".into()),
                    started_millis: tool.started_millis,
                });
            }
            return;
        }
        if !self.open_execute_tools.contains_key(id) && !is_acp_execute_tool(update) {
            return;
        }
        let description = acp_execute_description(update);
        let is_daemon = acp_tool_is_daemon(update);
        self.open_execute_tools
            .entry(id.to_string())
            .and_modify(|entry| {
                if let Some(desc) = description.clone() {
                    entry.description = Some(desc);
                }
                entry.is_daemon |= is_daemon;
            })
            .or_insert(OpenExecuteTool {
                description,
                started_millis: now_millis,
                is_daemon,
            });
    }

    pub(crate) fn refresh(&mut self, child_pid: Option<u32>) -> bool {
        if !self.enabled || self.tracked.is_empty() {
            return false;
        }
        self.refresh_with(|| {
            child_pid
                .map(xmatrix_process_tree::live_descendant_pids)
                .unwrap_or_default()
        })
    }

    fn refresh_with(&mut self, snapshot_pids: impl FnOnce() -> HashSet<u32>) -> bool {
        if !self.enabled || self.tracked.is_empty() {
            return false;
        }
        let now_pids = snapshot_pids();
        self.prune_dead(&now_pids);
        !self.tracked.is_empty()
    }

    fn prune_dead(&mut self, live_pids: &HashSet<u32>) {
        for entry in &mut self.tracked {
            entry.pids.retain(|pid| live_pids.contains(pid));
        }
        self.tracked.retain(|entry| !entry.pids.is_empty());
    }

    pub(crate) fn has_running(&self) -> bool {
        self.enabled && !self.tracked.is_empty()
    }

    pub(crate) fn count(&self) -> u32 {
        if self.enabled {
            self.tracked.len() as u32
        } else {
            0
        }
    }

    pub(crate) fn waiting(&self) -> Option<protocol::AgentRuntimeWaiting> {
        if !self.enabled || self.tracked.is_empty() {
            return None;
        }
        let since_millis = self
            .tracked
            .iter()
            .map(|entry| entry.started_millis)
            .min()?;
        let descriptions: Vec<&str> = self
            .tracked
            .iter()
            .map(|entry| entry.description.as_str())
            .collect();
        background_wait(self.count(), &descriptions, since_millis)
    }

    pub(crate) fn clear_open_tools(&mut self) {
        self.open_execute_tools.clear();
    }

    pub(crate) fn clear(&mut self) {
        self.baseline_pids.clear();
        self.open_execute_tools.clear();
        self.tracked.clear();
    }
}

fn is_acp_execute_tool(update: &Value) -> bool {
    if update.get("kind").and_then(Value::as_str) == Some("execute") {
        return true;
    }
    if update
        .get("rawInput")
        .or_else(|| update.get("args"))
        .and_then(acp_command_text)
        .is_some()
    {
        return true;
    }
    update.get("title").and_then(Value::as_str) == Some("Terminal")
}

fn acp_execute_description(update: &Value) -> Option<String> {
    let input = update.get("rawInput").or_else(|| update.get("args"));
    if let Some(command) = input.and_then(acp_command_text) {
        return one_line(&command, DETAIL_MAX_CHARS);
    }
    let title = update.get("title").and_then(Value::as_str)?.trim();
    if title.is_empty() || title.eq_ignore_ascii_case("terminal") {
        return None;
    }
    let unwrapped = title
        .strip_prefix('`')
        .and_then(|s| s.strip_suffix('`'))
        .unwrap_or(title);
    one_line(unwrapped, DETAIL_MAX_CHARS)
}

/// Snapshot of direct Antigravity (`agy`) subagent activity for one ACP
/// session, read from `<app_data_dir>/brain/<session_id>/.system_generated/`.
///
/// Antigravity's ACP v1 server marks `invoke_subagent` `completed` as soon as
/// the subagent conversation is spawned and emits no ACP events while the
/// subagent runs. Its on-disk `.system_generated/subagents/*.json` and
/// parent/child `.system_generated/messages/*.json` files record the live
/// assignment/report state without touching `agy`'s shared SQLite summary DB.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub(crate) struct AntigravitySubagentState {
    /// Count of `SUBAGENT_STATE_ALIVE` subagents whose latest assignment from
    /// this session has not yet produced a read report back to the parent.
    pub(crate) active_count: u32,
    /// Number of report messages from alive subagents already marked read in
    /// the parent's `.system_generated/messages/read.json` (distinguishes a
    /// completed subagent about to wake the parent from a killed subagent).
    pub(crate) read_report_count: usize,
}

/// Resolve Antigravity's local brain directory (`$ANTIGRAVITY_APP_DATA_DIR/brain`
/// or `~/.gemini/antigravity-cli/brain`).
pub(crate) fn antigravity_brain_dir() -> Option<PathBuf> {
    if let Ok(app_data_dir) = xmatrix_cli_core::run_env::var("ANTIGRAVITY_APP_DATA_DIR") {
        let trimmed = app_data_dir.trim();
        if !trimmed.is_empty() {
            return Some(PathBuf::from(trimmed).join("brain"));
        }
    }
    Some(
        dirs::home_dir()?
            .join(".gemini")
            .join("antigravity-cli")
            .join("brain"),
    )
}

pub(crate) fn read_antigravity_subagent_state(
    brain_dir: &Path,
    session_id: &str,
) -> AntigravitySubagentState {
    read_antigravity_subagent_state_at(brain_dir, session_id, std::time::SystemTime::now())
}

fn read_antigravity_subagent_state_at(
    brain_dir: &Path,
    session_id: &str,
    now: std::time::SystemTime,
) -> AntigravitySubagentState {
    if session_id.trim().is_empty() {
        return AntigravitySubagentState::default();
    }
    let parent_sys = brain_dir.join(session_id).join(".system_generated");
    let alive_records = read_alive_subagent_records(&parent_sys.join("subagents"));
    if alive_records.is_empty() {
        return AntigravitySubagentState::default();
    }
    let parent_messages = parent_sys.join("messages");
    let alive_set: HashSet<&str> = alive_records.iter().map(|(id, _)| id.as_str()).collect();
    let (latest_reports, read_report_count) =
        read_parent_subagent_reports(&parent_messages, &alive_set);
    let restarted_at = read_antigravity_server_restart_nanos(&parent_messages);

    let mut active_count: u32 = 0;
    for (child_id, subagent_file_mtime) in &alive_records {
        let child_sys = brain_dir.join(child_id).join(".system_generated");
        let child_messages = child_sys.join("messages");
        if let Some(modified) = latest_subagent_activity_time(&child_sys, *subagent_file_mtime)
            && !is_fresh_after_restart(modified, now, restarted_at)
        {
            continue;
        }
        if dir_has_any_entry(&child_messages.join("undelivered")) {
            active_count = active_count.saturating_add(1);
            continue;
        }
        let Some(assigned_nanos) = read_latest_assignment_nanos(&child_messages, session_id) else {
            continue;
        };
        let still_active = match latest_reports.get(child_id.as_str()) {
            None => true,
            Some(&(reported_nanos, is_read)) => reported_nanos < assigned_nanos || !is_read,
        };
        if still_active {
            active_count = active_count.saturating_add(1);
        }
    }

    AntigravitySubagentState {
        active_count,
        read_report_count,
    }
}

/// Longest an ACP turn may stay silent because a command it started is still
/// running (an open tool call or a background command) before the turn
/// timeout applies again.
pub(crate) const SILENT_COMMAND_WAIT_MAX: Duration = Duration::from_secs(4 * 60 * 60);

/// A background command whose log has not changed for this long no longer
/// counts as running: a hung or silently killed task must not keep a turn open
/// for the full 4h `SILENT_COMMAND_WAIT_MAX` or block daemon idle-run upgrades.
/// Actively logging commands keep touching their task log mtime and still
/// outlive this window up to `SILENT_COMMAND_WAIT_MAX`.
pub(crate) const ANTIGRAVITY_TASK_STALE_AFTER: Duration = Duration::from_secs(45 * 60);

/// Bounded grace window while an Antigravity wakeup message sits in
/// `.system_generated/messages/undelivered/` waiting for `agy` to consume it
/// and resume model inference. Prevents a false timeout during the narrow gap
/// between a long background task finishing and the parent model waking up,
/// while refusing to hold the turn open indefinitely if `agy` is wedged.
pub(crate) const ANTIGRAVITY_UNDELIVERED_WAKEUP_GRACE: Duration = Duration::from_secs(90);

/// Local filesystem activity observed under Antigravity's
/// `<brain>/<session_id>/.system_generated/` directory without touching
/// Antigravity's SQLite state.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub(crate) struct AntigravityDiskActivity {
    /// Most recent modification time (unix nanos) across `logs/transcript.jsonl`,
    /// `logs/transcript_full.jsonl`, the `steps/` directory, and active task logs.
    pub(crate) latest_progress_nanos: Option<i128>,
    /// Whether `messages/undelivered/` currently holds a recent wakeup message
    /// (younger than [`ANTIGRAVITY_UNDELIVERED_WAKEUP_GRACE`]).
    pub(crate) has_recent_undelivered_wakeup: bool,
}

/// Observe local Antigravity disk progress and pending wakeup notifications
/// for `session_id`.
pub(crate) fn read_antigravity_disk_activity(
    brain_dir: &Path,
    session_id: &str,
) -> AntigravityDiskActivity {
    read_antigravity_disk_activity_at(brain_dir, session_id, std::time::SystemTime::now())
}

fn read_antigravity_disk_activity_at(
    brain_dir: &Path,
    session_id: &str,
    now: std::time::SystemTime,
) -> AntigravityDiskActivity {
    let session_id = session_id.trim();
    if session_id.is_empty() {
        return AntigravityDiskActivity::default();
    }
    let sys = brain_dir.join(session_id).join(".system_generated");
    let mut latest_progress_nanos: Option<i128> = None;
    observe_antigravity_session_mtimes(&sys, |modified| {
        if let Some(nanos) = modified_unix_nanos(modified) {
            latest_progress_nanos =
                Some(latest_progress_nanos.map_or(nanos, |prev| prev.max(nanos)));
        }
    });

    let mut has_recent_undelivered_wakeup = false;
    if let Ok(entries) = std::fs::read_dir(sys.join("messages").join("undelivered")) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) != Some("json") || !path.is_file() {
                continue;
            }
            let Ok(modified) = entry.metadata().and_then(|meta| meta.modified()) else {
                continue;
            };
            let within_grace = match now.duration_since(modified) {
                Ok(age) => age <= ANTIGRAVITY_UNDELIVERED_WAKEUP_GRACE,
                Err(_) => true,
            };
            if within_grace {
                has_recent_undelivered_wakeup = true;
                break;
            }
        }
    }

    AntigravityDiskActivity {
        latest_progress_nanos,
        has_recent_undelivered_wakeup,
    }
}

/// Background commands (`run_command` past `WaitMsBeforeAsync`) of this
/// Antigravity session that are still running.
///
/// Antigravity completes the ACP tool call as soon as the command moves to the
/// background and then keeps the turn open, silent, until the command's
/// "Task id … finished" message wakes the model. Every background command
/// writes `.system_generated/tasks/task-<step>.log`; its end is a message from
/// sender `<session>/task-<step>` under `.system_generated/messages` (or
/// `messages/undelivered`). A server restart stops every task without such a
/// message, so logs not written since the latest restart notice are ignored,
/// as are logs untouched for [`ANTIGRAVITY_TASK_STALE_AFTER`].
pub(crate) fn read_antigravity_running_task_count(brain_dir: &Path, session_id: &str) -> u32 {
    read_antigravity_running_task_count_at(brain_dir, session_id, std::time::SystemTime::now())
}

fn read_antigravity_running_task_count_at(
    brain_dir: &Path,
    session_id: &str,
    now: std::time::SystemTime,
) -> u32 {
    let session_id = session_id.trim();
    if session_id.is_empty() {
        return 0;
    }
    let sys = brain_dir.join(session_id).join(".system_generated");
    let Ok(entries) = std::fs::read_dir(sys.join("tasks")) else {
        return 0;
    };
    let mut logs: Vec<(String, std::time::SystemTime)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(task) = path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(|name| name.strip_suffix(".log"))
            .filter(|task| task.starts_with("task-"))
        else {
            continue;
        };
        let Some(modified) = entry.metadata().ok().and_then(|meta| meta.modified().ok()) else {
            continue;
        };
        logs.push((task.to_string(), modified));
    }
    if logs.is_empty() {
        return 0;
    }
    let sender_prefix = format!("{session_id}/");
    let mut finished: HashSet<String> = HashSet::new();
    let messages = sys.join("messages");
    let restarted_at = read_antigravity_server_restart_nanos(&messages);
    for dir in [messages.clone(), messages.join("undelivered")] {
        for_each_json_in_dir(&dir, true, |_, value| {
            let sender = value
                .get("sender")
                .and_then(Value::as_str)
                .unwrap_or_default();
            if let Some(task) = sender.strip_prefix(&sender_prefix) {
                finished.insert(task.to_string());
            }
        });
    }
    let running = logs
        .iter()
        .filter(|(task, modified)| {
            !finished.contains(task) && is_fresh_after_restart(*modified, now, restarted_at)
        })
        .count();
    u32::try_from(running).unwrap_or(u32::MAX)
}

fn for_each_json_in_dir(dir: &Path, skip_read_json: bool, mut visit: impl FnMut(&Path, Value)) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|ext| ext.to_str()) != Some("json")
            || (skip_read_json
                && path.file_name().and_then(|name| name.to_str()) == Some("read.json"))
            || !path.is_file()
        {
            continue;
        }
        let Ok(raw) = std::fs::read_to_string(&path) else {
            continue;
        };
        if let Ok(value) = serde_json::from_str::<Value>(&raw) {
            visit(&path, value);
        }
    }
}

fn read_alive_subagent_records(
    subagents_dir: &Path,
) -> Vec<(String, Option<std::time::SystemTime>)> {
    let mut records = Vec::new();
    for_each_json_in_dir(subagents_dir, false, |path, value| {
        if value.get("state").and_then(Value::as_str) != Some("SUBAGENT_STATE_ALIVE") {
            return;
        }
        if let Some(id) = value
            .get("conversationId")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|id| !id.is_empty())
        {
            let mtime = std::fs::metadata(path)
                .ok()
                .and_then(|meta| meta.modified().ok());
            records.push((id.to_string(), mtime));
        }
    });
    records
}

fn read_antigravity_server_restart_nanos(messages_dir: &Path) -> Option<i128> {
    let mut restarted_at: Option<i128> = None;
    for dir in [messages_dir.to_path_buf(), messages_dir.join("undelivered")] {
        for_each_json_in_dir(&dir, true, |path, value| {
            let sender = value
                .get("sender")
                .and_then(Value::as_str)
                .unwrap_or_default();
            if sender == "system"
                && value
                    .get("content")
                    .and_then(Value::as_str)
                    .is_some_and(|content| content.contains("stopped due to server restart"))
            {
                let ts = message_timestamp_nanos(&value, path);
                restarted_at = Some(restarted_at.map_or(ts, |prev| prev.max(ts)));
            }
        });
    }
    restarted_at
}

fn modified_unix_nanos(modified: std::time::SystemTime) -> Option<i128> {
    modified
        .duration_since(UNIX_EPOCH)
        .ok()
        .map(|duration| duration.as_nanos() as i128)
}

fn is_fresh_after_restart(
    modified: std::time::SystemTime,
    now: std::time::SystemTime,
    restarted_at: Option<i128>,
) -> bool {
    if now
        .duration_since(modified)
        .is_ok_and(|age| age > ANTIGRAVITY_TASK_STALE_AFTER)
    {
        return false;
    }
    let modified_nanos = modified_unix_nanos(modified).unwrap_or(0);
    restarted_at.is_none_or(|restart| modified_nanos > restart)
}

fn observe_antigravity_session_mtimes(sys: &Path, mut visit: impl FnMut(std::time::SystemTime)) {
    let mut observe_path = |path: &Path| {
        if let Some(modified) = std::fs::metadata(path)
            .ok()
            .and_then(|meta| meta.modified().ok())
        {
            visit(modified);
        }
    };
    observe_path(&sys.join("logs").join("transcript.jsonl"));
    observe_path(&sys.join("logs").join("transcript_full.jsonl"));
    observe_path(&sys.join("steps"));
    if let Ok(entries) = std::fs::read_dir(sys.join("tasks")) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path
                .file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("task-") && name.ends_with(".log"))
            {
                observe_path(&path);
            }
        }
    }
}

fn latest_subagent_activity_time(
    child_sys: &Path,
    subagent_file_mtime: Option<std::time::SystemTime>,
) -> Option<std::time::SystemTime> {
    let mut latest = subagent_file_mtime;
    observe_antigravity_session_mtimes(child_sys, |modified| {
        latest = Some(latest.map_or(modified, |prev| prev.max(modified)));
    });
    let child_messages = child_sys.join("messages");
    for dir in [child_messages.clone(), child_messages.join("undelivered")] {
        if let Ok(entries) = std::fs::read_dir(dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|ext| ext.to_str()) == Some("json")
                    && path.file_name().and_then(|name| name.to_str()) != Some("read.json")
                    && path.is_file()
                    && let Some(modified) =
                        entry.metadata().ok().and_then(|meta| meta.modified().ok())
                {
                    latest = Some(latest.map_or(modified, |prev| prev.max(modified)));
                }
            }
        }
    }
    latest
}

fn read_parent_subagent_reports<'a>(
    messages_dir: &Path,
    alive_ids: &HashSet<&'a str>,
) -> (HashMap<&'a str, (i128, bool)>, usize) {
    let read_ids = read_message_read_set(&messages_dir.join("read.json"));
    let mut latest: HashMap<&'a str, (i128, bool)> = HashMap::new();
    let mut report_count: usize = 0;
    for_each_json_in_dir(messages_dir, true, |path, value| {
        let Some(sender) = value.get("sender").and_then(Value::as_str) else {
            return;
        };
        let matched_child = if let Some(&child_id) = alive_ids.get(sender) {
            Some(child_id)
        } else if sender == "system" {
            let content = value
                .get("content")
                .and_then(Value::as_str)
                .unwrap_or_default();
            alive_ids
                .iter()
                .copied()
                .find(|child_id| content.contains(*child_id))
        } else {
            None
        };
        let Some(child_id) = matched_child else {
            return;
        };
        let ts_nanos = message_timestamp_nanos(&value, path);
        let is_read = value
            .get("id")
            .and_then(Value::as_str)
            .is_some_and(|id| read_ids.contains(id));
        if is_read {
            report_count += 1;
        }
        latest
            .entry(child_id)
            .and_modify(|existing| {
                if ts_nanos > existing.0 || (ts_nanos == existing.0 && !is_read) {
                    *existing = (ts_nanos, is_read);
                }
            })
            .or_insert((ts_nanos, is_read));
    });
    (latest, report_count)
}

fn read_latest_assignment_nanos(child_messages_dir: &Path, parent_id: &str) -> Option<i128> {
    let mut latest: Option<i128> = None;
    for_each_json_in_dir(child_messages_dir, true, |path, value| {
        if value.get("sender").and_then(Value::as_str) != Some(parent_id) {
            return;
        }
        let ts_nanos = message_timestamp_nanos(&value, path);
        latest = Some(match latest {
            Some(existing) => existing.max(ts_nanos),
            None => ts_nanos,
        });
    });
    latest
}

fn read_message_read_set(path: &Path) -> HashSet<String> {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return HashSet::new();
    };
    let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&raw) else {
        return HashSet::new();
    };
    map.into_iter()
        .filter_map(|(key, val)| (val.as_bool() == Some(true)).then_some(key))
        .collect()
}

fn dir_has_any_entry(dir: &Path) -> bool {
    std::fs::read_dir(dir)
        .ok()
        .and_then(|mut entries| entries.next())
        .is_some()
}

fn message_timestamp_nanos(value: &Value, path: &Path) -> i128 {
    if let Some(raw) = value.get("timestamp").and_then(Value::as_str)
        && let Ok(parsed) = OffsetDateTime::parse(raw.trim(), &Rfc3339)
    {
        return parsed.unix_timestamp_nanos();
    }
    std::fs::metadata(path)
        .ok()
        .and_then(|meta| meta.modified().ok())
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_nanos() as i128)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use xmatrix_test_support::TempDir;

    fn wait(label: &str) -> ToolWait {
        ToolWait {
            label: label.into(),
            details: Vec::new(),
        }
    }

    fn write_file(path: PathBuf, body: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, body).unwrap();
    }

    #[test]
    fn tool_waits_thresholds_ordering_updates_stale_and_turn_clearing() {
        let start = Instant::now();
        let mut waits = ToolWaits::default();
        assert_eq!(waits.deadline(start), None);
        waits.open(
            "old".into(),
            ToolWait {
                label: "Wait for CI".into(),
                details: vec!["gh pr checks 7 --watch".into()],
            },
            start,
            1_000,
        );
        waits.open(
            "new".into(),
            wait("git push"),
            start + Duration::from_secs(10),
            2_000,
        );
        waits.open(
            "old".into(),
            wait("ignored-dup"),
            start + Duration::from_secs(12),
            3_000,
        );
        assert_eq!(waits.deadline(start), Some(start + TOOL_WAIT_THRESHOLD));
        assert_eq!(waits.waiting(start + Duration::from_secs(14)), None);

        let w = waits.waiting(start + TOOL_WAIT_THRESHOLD).unwrap();
        assert_eq!(
            (w.kind.as_str(), w.label.as_deref(), w.since_millis),
            ("tool", Some("Wait for CI"), 1_000)
        );
        assert_eq!(w.details, ["gh pr checks 7 --watch"]);
        assert_eq!(waits.deadline(start + TOOL_WAIT_THRESHOLD), None);

        waits.update(
            "old".into(),
            wait("cargo test"),
            start + Duration::from_secs(16),
            4_000,
        );
        let updated = waits.waiting(start + Duration::from_secs(16)).unwrap();
        assert_eq!(
            (updated.label.as_deref(), updated.since_millis),
            (Some("cargo test"), 1_000)
        );

        waits.close("old");
        assert_eq!(waits.waiting(start + Duration::from_secs(20)), None);
        assert_eq!(
            waits.deadline(start + Duration::from_secs(20)),
            Some(start + Duration::from_secs(25))
        );
        waits.clear();
        assert!(waits.is_empty());

        // Fresh open check ignores daemons and stale calls.
        let daemons = HashSet::from(["daemon-1".to_string()]);
        waits.open("daemon-1".into(), wait("dev server"), start, 1);
        assert!(!waits.has_fresh_open_except(&daemons, start, ANTIGRAVITY_TASK_STALE_AFTER));
        waits.open("tool-1".into(), wait("slow test"), start, 2);
        assert!(waits.has_fresh_open_except(
            &daemons,
            start + ANTIGRAVITY_TASK_STALE_AFTER - Duration::from_secs(1),
            ANTIGRAVITY_TASK_STALE_AFTER
        ));
        assert!(!waits.has_fresh_open_except(
            &daemons,
            start + ANTIGRAVITY_TASK_STALE_AFTER,
            ANTIGRAVITY_TASK_STALE_AFTER
        ));

        // Turn end clears tool wait but preserves background wait; background_wait caps details at 4.
        let tracker = crate::AgentRuntimeStateTracker::new("test");
        let turn = tracker.begin_turn(Some("channel-1"), None);
        let ci = protocol::AgentRuntimeWaiting {
            count: None,
            kind: "tool".into(),
            label: Some("gh".into()),
            details: Vec::new(),
            since_millis: 5,
        };
        assert!(tracker.set_waiting(Some(ci.clone())) && !tracker.set_waiting(Some(ci)));
        drop(turn);
        assert!(tracker.waiting_snapshot().is_none());

        let turn = tracker.begin_turn(Some("channel-1"), None);
        assert!(tracker.set_waiting(background_wait(2, &[], 7)));
        drop(turn);
        let between = tracker.waiting_snapshot().unwrap();
        assert_eq!(
            (
                between.status.as_str(),
                between.waiting.and_then(|w| w.count)
            ),
            ("idle", Some(2))
        );

        assert_eq!(background_wait(0, &[], 5), None);
        let one = background_wait(1, &["Watch CI\n for  PR #3781"], 5).unwrap();
        assert_eq!(
            (
                one.kind.as_str(),
                one.count,
                one.label.as_deref(),
                one.since_millis
            ),
            ("background", Some(1), None, 5)
        );
        assert_eq!(one.details, ["Watch CI for PR #3781"]);
        let many = background_wait(6, &["", "a", "b", "c", "d", "e"], 5).unwrap();
        assert_eq!(many.count, Some(6));
        assert_eq!(many.details, ["a", "b", "c", "d"]);
    }

    #[test]
    fn harness_wait_extraction_and_acp_terminal_and_background_pruning() {
        for (tool, input, expected) in [
            (
                "Bash",
                json!({ "command": "gh pr checks 3591 --watch", "description": " Wait for CI " }),
                Some(ToolWait {
                    label: "Wait for CI".into(),
                    details: vec!["gh pr checks 3591 --watch".into()],
                }),
            ),
            (
                "Bash",
                json!({ "command": "cargo test" }),
                Some(wait("cargo test")),
            ),
            (
                "WebFetch",
                json!({ "url": "https://x.test/a", "prompt": "p" }),
                Some(wait("https://x.test/a")),
            ),
            (
                "WebSearch",
                json!({ "query": "rust select" }),
                Some(wait("rust select")),
            ),
            (
                "AskUserQuestion",
                json!({ "questions": [{ "question": "Merge now?" }] }),
                Some(wait("Merge now?")),
            ),
            (
                "mcp__server__tool",
                json!({}),
                Some(wait("mcp__server__tool")),
            ),
            ("Task", json!({}), None),
            ("Agent", json!({}), None),
        ] {
            assert_eq!(claude_tool_wait(tool, &input), expected, "{tool}");
        }
        let long = claude_tool_wait("Bash", &json!({ "command": "x".repeat(400) })).unwrap();
        assert_eq!(
            (
                long.label.chars().count(),
                long.label.ends_with('…'),
                long.details[0].chars().count()
            ),
            (LABEL_MAX_CHARS, true, DETAIL_MAX_CHARS)
        );

        for (item, expected) in [
            (
                json!({ "type": "commandExecution", "command": ["gh", "run", "watch", "7"] }),
                Some(wait("gh run watch 7")),
            ),
            (
                json!({ "type": "webSearch", "query": "q" }),
                Some(wait("q")),
            ),
            (
                json!({ "type": "mcpToolCall", "server": "github", "tool": "get_pr" }),
                Some(wait("github get_pr")),
            ),
            (json!({ "type": "agentMessage" }), None),
            (json!({ "type": "reasoning" }), None),
            (json!({ "type": "fileChange" }), None),
            (json!({ "type": "collabAgentToolCall" }), None),
        ] {
            assert_eq!(codex_item_wait(&item), expected, "{item}");
        }

        for (item, expected) in [
            (
                json!({ "name": "run_command", "title": "gh", "rawInput": { "CommandLine": "gh", "toolSummary": "Wait for CI" } }),
                Some(ToolWait {
                    label: "Wait for CI".into(),
                    details: vec!["gh".into()],
                }),
            ),
            (
                json!({ "name": "schedule", "rawInput": { "DurationSeconds": 300, "Prompt": "Check CI" } }),
                Some(wait("Check CI")),
            ),
            (
                json!({ "name": "run_workflow", "rawInput": { "Description": "Audit routes" } }),
                Some(wait("Audit routes")),
            ),
            (
                json!({ "title": "bash", "rawInput": { "command": "pnpm test" } }),
                Some(wait("pnpm test")),
            ),
            (
                json!({ "title": "Read repository files" }),
                Some(wait("Read repository files")),
            ),
            (json!({ "name": "invoke_subagent", "title": "sub" }), None),
            (json!({ "name": "Task", "title": "sub" }), None),
            (json!({ "name": "Agent", "title": "sub" }), None),
        ] {
            assert_eq!(acp_tool_wait(&item), expected, "{item}");
        }
        assert!(acp_tool_is_daemon(
            &json!({ "name": "run_command", "rawInput": { "IsDaemon": true } })
        ));
        assert!(!acp_tool_is_daemon(
            &json!({ "name": "run_command", "rawInput": { "IsDaemon": false } })
        ));

        for s in [
            "completed",
            "failed",
            "cancelled",
            "canceled",
            "error",
            "DONE",
            "Succeeded",
            "finished",
            "rejected",
            "aborted",
        ] {
            assert!(acp_tool_is_terminal(Some(s)), "{s}");
        }
        for s in [
            Some("pending"),
            Some("in_progress"),
            Some("running"),
            Some(""),
            None,
        ] {
            assert!(!acp_tool_is_terminal(s), "{s:?}");
        }

        let mut waits = ToolWaits::default();
        let now = Instant::now();
        waits.open("c1".into(), wait("cargo test"), now, 100);
        waits.open(
            "c2".into(),
            wait("Check PR CI"),
            now + Duration::from_secs(5),
            50_000,
        );
        let mut bg = AcpBackgroundTasks::default();
        for (id, w, opened) in waits.drain_open() {
            bg.insert(id, w.label, opened);
        }
        assert_eq!(
            bg.waiting().map(|w| (w.count, w.since_millis, w.details)),
            Some((
                Some(2),
                100,
                vec!["cargo test".into(), "Check PR CI".into()]
            ))
        );
        assert!(!bg.prune_stale(55_000, Duration::from_secs(60)));
        assert!(bg.prune_stale(62_000, Duration::from_secs(60)));
        assert_eq!(
            (bg.count(), bg.waiting().map(|w| w.since_millis)),
            (1, Some(50_000))
        );
        assert!(
            bg.prune_stale(120_000, Duration::from_secs(60))
                && bg.is_empty()
                && bg.waiting().is_none()
        );
    }

    #[test]
    fn antigravity_tasks_subagents_and_disk_activity_state_machines() {
        let dir = TempDir::new("xmatrix-agy-wait");
        let brain = dir.path().join("brain");
        let session = "parent-session";
        let sys = brain.join(session).join(".system_generated");
        let now = std::time::SystemTime::now();

        // 1. Background task logs, finish message, staleness, and restart notice.
        assert_eq!(
            read_antigravity_running_task_count_at(&brain, session, now),
            0
        );
        write_file(sys.join("tasks/task-39.log"), "");
        write_file(sys.join("tasks/task-64.log"), "");
        write_file(sys.join("tasks/notes.txt"), "");
        assert_eq!(
            read_antigravity_running_task_count_at(&brain, session, now),
            2
        );
        write_file(
            sys.join("messages/undelivered/m1.json"),
            &json!({ "id": "m1", "sender": format!("{session}/task-39"), "recipient": session, "timestamp": "2026-12-04T21:05:56Z", "content": format!("Task id \"{session}/task-39\" finished with result:") }).to_string(),
        );
        assert_eq!(
            read_antigravity_running_task_count_at(&brain, session, now),
            1
        );
        assert_eq!(
            read_antigravity_running_task_count_at(
                &brain,
                session,
                now + ANTIGRAVITY_TASK_STALE_AFTER + Duration::from_secs(60)
            ),
            0
        );
        write_file(
            sys.join("messages/m2.json"),
            &json!({ "id": "m2", "sender": "system", "recipient": session, "timestamp": "2999-01-01T00:00:00Z", "content": "[Notice] All your subagents and background tasks have been stopped due to server restart." }).to_string(),
        );
        assert_eq!(
            read_antigravity_running_task_count_at(&brain, session, now),
            0
        );
        std::fs::remove_file(sys.join("messages/m2.json")).unwrap();

        // 2. Subagent active / unread / read / idle / reactivated / killed / undelivered states.
        let (a, b) = ("child-a", "child-b");
        assert_eq!(
            read_antigravity_subagent_state(&brain, session),
            AntigravitySubagentState::default()
        );
        for c in [a, b] {
            write_file(
                sys.join(format!("subagents/{c}.json")),
                &json!({ "conversationId": c, "state": "SUBAGENT_STATE_ALIVE" }).to_string(),
            );
            write_file(brain.join(c).join(".system_generated/messages/assign-1.json"), &json!({ "id": "assign-1", "sender": session, "recipient": c, "timestamp": "2026-11-20T09:10:00Z" }).to_string());
        }
        assert_eq!(
            read_antigravity_subagent_state(&brain, session),
            AntigravitySubagentState {
                active_count: 2,
                read_report_count: 0
            }
        );
        write_file(sys.join("messages/rep-a1.json"), &json!({ "id": "rep-a1", "sender": a, "recipient": session, "timestamp": "2026-11-20T09:10:05Z", "content": "done" }).to_string());
        assert_eq!(
            read_antigravity_subagent_state(&brain, session).active_count,
            2
        );
        write_file(
            sys.join("messages/read.json"),
            &json!({ "rep-a1": true }).to_string(),
        );
        assert_eq!(
            read_antigravity_subagent_state(&brain, session),
            AntigravitySubagentState {
                active_count: 1,
                read_report_count: 1
            }
        );
        write_file(sys.join("messages/rep-b1.json"), &json!({ "id": "rep-b1", "sender": "system", "recipient": session, "timestamp": "2026-11-20T09:10:10Z", "content": format!("Subagent {b} has gone idle.") }).to_string());
        write_file(
            sys.join("messages/read.json"),
            &json!({ "rep-a1": true, "rep-b1": true }).to_string(),
        );
        assert_eq!(
            read_antigravity_subagent_state(&brain, session),
            AntigravitySubagentState {
                active_count: 0,
                read_report_count: 2
            }
        );
        write_file(brain.join(a).join(".system_generated/messages/assign-2.json"), &json!({ "id": "assign-2", "sender": session, "recipient": a, "timestamp": "2026-11-20T09:10:20Z" }).to_string());
        assert_eq!(
            read_antigravity_subagent_state(&brain, session).active_count,
            1
        );
        write_file(
            sys.join(format!("subagents/{a}.json")),
            &json!({ "conversationId": a, "state": "SUBAGENT_STATE_KILLED" }).to_string(),
        );
        assert_eq!(
            read_antigravity_subagent_state(&brain, session),
            AntigravitySubagentState {
                active_count: 0,
                read_report_count: 1
            }
        );
        write_file(
            brain
                .join(b)
                .join(".system_generated/messages/undelivered/u1.json"),
            &json!({ "id": "u1" }).to_string(),
        );
        assert_eq!(
            read_antigravity_subagent_state(&brain, session).active_count,
            1
        );

        // 3. Disk activity transcript progress + bounded undelivered wakeup grace.
        let s2 = "disk-session";
        let sys2 = brain.join(s2).join(".system_generated");
        assert_eq!(
            read_antigravity_disk_activity_at(&brain, s2, now),
            AntigravityDiskActivity::default()
        );
        write_file(sys2.join("logs/transcript.jsonl"), "{\"type\":\"STEP\"}\n");
        let after = read_antigravity_disk_activity_at(&brain, s2, now);
        assert!(after.latest_progress_nanos.is_some() && !after.has_recent_undelivered_wakeup);
        write_file(sys2.join("messages/undelivered/m1.json"), "{\"id\":\"m1\"}");
        assert!(read_antigravity_disk_activity_at(&brain, s2, now).has_recent_undelivered_wakeup);
        assert!(
            !read_antigravity_disk_activity_at(
                &brain,
                s2,
                now + ANTIGRAVITY_UNDELIVERED_WAKEUP_GRACE + Duration::from_secs(5)
            )
            .has_recent_undelivered_wakeup
        );
    }

    #[test]
    fn cursor_background_commands_track_surviving_pids_and_ignore_baseline_and_daemons() {
        let mut tracker = CursorBackgroundCommands::new(true);
        tracker.begin_turn_with(|| HashSet::from([100]));
        tracker.observe_tool_update_with(
            &json!({ "toolCallId": "c1", "kind": "execute", "status": "pending", "rawInput": {} }),
            1_000,
            || panic!("no snapshot"),
        );
        tracker.observe_tool_update_with(&json!({ "toolCallId": "c1", "rawInput": { "command": "xmatrix channel subscribe c pr --wait" } }), 1_001, || panic!("no snapshot"));
        tracker.observe_tool_update_with(
            &json!({ "toolCallId": "c1", "status": "completed" }),
            1_002,
            || HashSet::from([100, 200]),
        );
        let w = tracker.waiting().unwrap();
        assert_eq!(
            (w.kind.as_str(), w.count, w.since_millis),
            ("background", Some(1), 1_000)
        );
        assert_eq!(w.details, ["xmatrix channel subscribe c pr --wait"]);

        // Foreground command with no new surviving PID leaves count at 1; daemon PID 300 is ignored and never adopted.
        tracker.observe_tool_update_with(&json!({ "toolCallId": "c2", "kind": "execute", "status": "pending", "rawInput": { "command": "echo hi" } }), 2_000, || panic!("no snapshot"));
        tracker.observe_tool_update_with(
            &json!({ "toolCallId": "c2", "status": "completed" }),
            2_010,
            || HashSet::from([100, 200]),
        );
        assert_eq!(tracker.count(), 1);
        tracker.observe_tool_update_with(&json!({ "toolCallId": "d1", "kind": "execute", "status": "pending", "rawInput": { "command": "pnpm dev", "IsDaemon": true } }), 2_100, || panic!("no snapshot"));
        tracker.observe_tool_update_with(
            &json!({ "toolCallId": "d1", "status": "completed" }),
            2_110,
            || HashSet::from([100, 200, 300]),
        );
        assert_eq!(tracker.count(), 1);
        tracker.observe_tool_update_with(&json!({ "toolCallId": "c3", "kind": "execute", "status": "pending", "rawInput": { "command": "echo ok" } }), 2_200, || panic!("no snapshot"));
        tracker.observe_tool_update_with(
            &json!({ "toolCallId": "c3", "status": "completed" }),
            2_210,
            || HashSet::from([100, 200, 300]),
        );
        assert_eq!(tracker.count(), 1);
        assert!(!tracker.refresh_with(|| HashSet::from([100, 300])));
        assert!(!tracker.has_running() && tracker.waiting().is_none());
    }
}
