//! Per-run goal command inbox.
//!
//! Claude Code exposes `/goal` only as a command a *user* types; the model has
//! no tool, MCP surface, or SDK call that can set one (unlike Grok's
//! `update_goal` tool or Codex's native `thread/goal/*` RPCs). So an agent
//! running under Claude cannot give itself a goal the way the other runtimes
//! can, even though every part of our observation chain already works.
//!
//! This module closes that gap without a local control port. `xmatrix goal`
//! runs as a short-lived nested process inside the model's own turn, so it
//! cannot be answered synchronously: the wrapper is blocked inside that turn
//! and only reaches its delivery loop once the turn ends. Instead the nested
//! command appends one line to a per-run inbox file whose path the wrapper
//! exports to the runtime child, and the wrapper drains it between turns. Each
//! live instance owns its own file, so concurrent instances on one machine
//! never contend, and the wrapper's loop is the only reader — the ordering is
//! serial by construction.
//!
//! The wrapper publishes the goal it is actually working toward back into a
//! sibling state file so `xmatrix goal status` answers from local state
//! instead of waiting for a turn boundary.

use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;
use xmatrix_cli_args::GoalCliCommand;
use xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent;
use xmatrix_cli_core::error::{CliError, Result};
use xmatrix_cli_core::protocol;

/// Path of this live instance's goal inbox, exported by the wrapper onto the
/// runtime child so every nested `xmatrix` call inherits it.
pub(crate) const GOAL_INBOX_ENV: &str = "XMATRIX_AGENT_GOAL_INBOX";

/// Claude Code rejects conditions longer than this, so refuse them at the CLI
/// edge where the operator still sees the error.
pub(crate) const GOAL_CONDITION_MAX_CHARS: usize = 4_000;

pub(crate) const GOAL_ACTION_SET: &str = "set";
pub(crate) const GOAL_ACTION_CLEAR: &str = "clear";

/// One queued goal mutation. Serialized as a single JSON line so concurrent
/// appends from separate `xmatrix goal` processes stay whole.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub(crate) struct GoalInboxRecord {
    /// [`GOAL_ACTION_SET`] or [`GOAL_ACTION_CLEAR`].
    pub action: String,
    /// The completion condition; present for `set`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<String>,
    #[serde(default)]
    pub issued_at_millis: u64,
}

impl GoalInboxRecord {
    pub(crate) fn set(condition: &str, issued_at_millis: u64) -> Self {
        Self {
            action: GOAL_ACTION_SET.to_string(),
            condition: Some(condition.to_string()),
            issued_at_millis,
        }
    }

    pub(crate) fn clear(issued_at_millis: u64) -> Self {
        Self {
            action: GOAL_ACTION_CLEAR.to_string(),
            condition: None,
            issued_at_millis,
        }
    }

    /// The condition to hand a runtime, or `None` for a clear. Returns `None`
    /// for a `set` whose condition is missing or blank so a malformed line can
    /// never be mistaken for a clear.
    pub(crate) fn condition_for_set(&self) -> Option<&str> {
        if !self.action.eq_ignore_ascii_case(GOAL_ACTION_SET) {
            return None;
        }
        self.condition
            .as_deref()
            .map(str::trim)
            .filter(|condition| !condition.is_empty())
    }

    pub(crate) fn is_clear(&self) -> bool {
        self.action.eq_ignore_ascii_case(GOAL_ACTION_CLEAR)
    }
}

/// The goal the wrapper is actually working toward, published for `status`.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub(crate) struct GoalInboxState {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_reason: Option<String>,
    #[serde(default)]
    pub updated_at_millis: u64,
}

impl GoalInboxState {
    pub(crate) fn is_active(&self) -> bool {
        self.condition
            .as_deref()
            .map(str::trim)
            .is_some_and(|condition| !condition.is_empty())
    }
}

/// Inbox path for one live instance, under the same runs directory the daemon
/// already uses for run status markers.
pub(crate) fn goal_inbox_path(runs_dir: &Path, instance_id: &str) -> PathBuf {
    runs_dir.join(format!("{}.goal.jsonl", sanitize_id(instance_id)))
}

/// Sibling file holding the published goal state for the same instance.
pub(crate) fn goal_state_path(inbox_path: &Path) -> PathBuf {
    let mut path = inbox_path.to_path_buf();
    path.set_extension("state.json");
    path
}

/// Run ids and instance ids carry `:` separators, which are not path-safe on
/// Windows and awkward everywhere else.
fn sanitize_id(id: &str) -> String {
    id.chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
                ch
            } else {
                '-'
            }
        })
        .collect()
}

/// This process's inbox, when it was launched inside a managed agent run.
pub(crate) fn goal_inbox_path_from_env() -> Option<PathBuf> {
    xmatrix_cli_core::run_env::var_os(GOAL_INBOX_ENV)
        .map(PathBuf::from)
        .filter(|path| !path.as_os_str().is_empty())
        // A standby slot's harness started before its Run had an inbox; the
        // Run it was claimed for names it.
        .or_else(|| {
            std::env::var_os(xmatrix_cli_core::run_env::STANDBY_SLOT_ENV)
                .is_some()
                .then(goal_inbox_path_of_this_run)
                .flatten()
        })
}

/// Appends one queued mutation. `O_APPEND` keeps a single short line whole, so
/// two `xmatrix goal` processes racing inside one turn cannot interleave.
pub(crate) fn append_goal_command(path: &Path, record: &GoalInboxRecord) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut line = serde_json::to_string(record)
        .map_err(|err| std::io::Error::new(std::io::ErrorKind::InvalidData, err))?;
    line.push('\n');
    let mut file = private_append_file(path)?;
    file.write_all(line.as_bytes())?;
    file.flush()
}

pub(crate) fn write_goal_state(path: &Path, state: &GoalInboxState) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let bytes = serde_json::to_vec_pretty(state)
        .map_err(|err| std::io::Error::new(std::io::ErrorKind::InvalidData, err))?;
    // The reader is a short-lived nested command that tolerates a missing file,
    // so a plain truncating write is enough; no reader keeps an open handle.
    let mut file = private_truncating_file(path)?;
    file.write_all(&bytes)?;
    file.flush()
}

pub(crate) fn read_goal_state(path: &Path) -> Option<GoalInboxState> {
    let raw = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

#[cfg(unix)]
fn private_append_file(path: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .mode(0o600)
        .open(path)
}

#[cfg(not(unix))]
fn private_append_file(path: &Path) -> std::io::Result<std::fs::File> {
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
}

#[cfg(unix)]
fn private_truncating_file(path: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    std::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .mode(0o600)
        .open(path)
}

#[cfg(not(unix))]
fn private_truncating_file(path: &Path) -> std::io::Result<std::fs::File> {
    std::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(path)
}

/// How often the wrapper looks for a goal the model queued for itself. Steering
/// ACP runtimes apply queued goals mid-turn, so keep the poll responsive.
const GOAL_INBOX_POLL_INTERVAL: Duration = Duration::from_millis(300);

/// The canonical slash command for one queued record, so the wrapper reuses the
/// same `/goal` parsing and per-runtime rewriting that a channel-sent command
/// goes through instead of growing a second goal grammar.
pub(crate) fn goal_command_text(record: &GoalInboxRecord) -> Option<String> {
    if let Some(condition) = record.condition_for_set() {
        return Some(format!("/goal {condition}"));
    }
    record.is_clear().then(|| "/goal clear".to_string())
}

/// The inbox this wrapper owns, resolved once so the poller, the runtime child
/// it is exported to, and the published state file can never disagree.
static BOUND_GOAL_INBOX_PATH: OnceLock<Option<PathBuf>> = OnceLock::new();

/// Resolves and remembers this wrapper's inbox path. Returns `None` when the
/// process has no instance id to key one by, in which case `xmatrix goal` stays
/// unavailable rather than writing to a file nobody drains.
pub(crate) fn bind_goal_inbox_path(instance_id: Option<&str>) -> Option<PathBuf> {
    BOUND_GOAL_INBOX_PATH
        .get_or_init(|| goal_inbox_path_for_instance(instance_id))
        .clone()
}

/// The already-bound inbox path, for code that runs after [`bind_goal_inbox_path`]
/// (such as spawning the runtime child that must inherit it).
pub(crate) fn bound_goal_inbox_path() -> Option<PathBuf> {
    BOUND_GOAL_INBOX_PATH.get().cloned().flatten()
}

/// This live instance's inbox, keyed by instance id so concurrent instances of
/// the same agent on one machine never share a file.
/// The inbox of the instance this process runs as, from its environment, without
/// binding it: for a child started before [`bind_goal_inbox_path`] has run.
pub(crate) fn goal_inbox_path_of_this_run() -> Option<PathBuf> {
    goal_inbox_path_for_instance(None)
}

fn goal_inbox_path_for_instance(instance_id: Option<&str>) -> Option<PathBuf> {
    let instance_id = instance_id
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .map(str::to_string)
        .or_else(|| crate::non_empty_env("XMATRIX_AGENT_INSTANCE_ID"))?;
    Some(goal_inbox_path(
        &xmatrix_cli_core::config::config_dir().join("runs"),
        &instance_id,
    ))
}

/// Watches this instance's inbox and forwards each queued command into the
/// runtime's own event stream.
///
/// Delivering through the event queue (rather than acting on the file inline)
/// is what keeps this serial: the delivery loop already processes one event at
/// a time and parks anything that arrives mid-turn, so a goal the model set
/// during its turn is applied once that turn finishes.
pub(crate) fn spawn_goal_inbox_poller(
    path: PathBuf,
    events: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
) -> tokio::task::JoinHandle<()> {
    // Take the starting offset here, not inside the task: the spawned future
    // does not run until the caller next awaits, and anything appended in that
    // window would be skipped as "already applied".
    let mut watcher = GoalInboxWatcher::new(Some(path));
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(GOAL_INBOX_POLL_INTERVAL).await;
            for record in watcher.poll() {
                let Some(body) = goal_command_text(&record) else {
                    continue;
                };
                if events
                    .send(AgentInstanceConnectionEvent::LocalCommand { body })
                    .is_err()
                {
                    return;
                }
            }
        }
    })
}

/// Publishes the goal this wrapper is working toward so `xmatrix goal status`
/// answers from local state. A run with no bound inbox has no reader either, so
/// this is a no-op there.
pub fn publish_bound_goal_state(goal: Option<&protocol::AgentGoalStatus>) {
    let Some(inbox) = bound_goal_inbox_path() else {
        return;
    };
    let state = GoalInboxState {
        condition: goal.and_then(|goal| goal.objective.clone()),
        status: goal.and_then(|goal| goal.status.clone()),
        last_reason: goal.and_then(|goal| goal.reason.clone()),
        updated_at_millis: unix_millis_now(),
    };
    let _ = write_goal_state(&goal_state_path(&inbox), &state);
}

fn unix_millis_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or_default()
}

use crate::GoalCommand;
use crate::runtime_agent_goal_status::goal_status_represents_absence;

/// Whether a self-queued `LocalCommand` goal mutation should be dispatched to
/// the harness or dropped as redundant / self-echoing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum LocalGoalDispatchDecision {
    /// Forward the queued goal command to the harness.
    Dispatch,
    /// The target goal state already holds (e.g. clearing when no active or
    /// paused goal exists, or setting the exact already-active objective).
    SkipAlreadySatisfied,
    /// The current or immediately preceding turn was already executing this
    /// exact goal command, so the queued record is a self-echo from
    /// `⟦doc goal clear⟧` / `⟦doc goal set⟧` emitted while answering it.
    SkipSelfEcho,
}

impl LocalGoalDispatchDecision {
    pub(crate) const fn label(self) -> &'static str {
        match self {
            Self::Dispatch => "dispatch",
            Self::SkipAlreadySatisfied => "goal state already satisfied",
            Self::SkipSelfEcho => "self-echo of active/previous goal command",
        }
    }
}

/// Whether `goal` represents a live or paused goal that `/goal clear` actually
/// needs to cancel. Terminal states (`complete`, `completed`, `cleared`,
/// `cancelled`, `canceled`, `failed`, `none`) and `None` are already cleared.
pub(crate) fn goal_is_clearable(goal: Option<&protocol::AgentGoalStatus>) -> bool {
    let Some(goal) = goal else {
        return false;
    };
    if goal_status_represents_absence(goal) {
        return false;
    }
    if goal.active == Some(true) {
        return true;
    }
    let status = goal
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    if status.is_some_and(|s| s.eq_ignore_ascii_case("paused")) {
        return true;
    }
    if goal.active == Some(false) {
        return false;
    }
    let is_terminal_status = status.is_some_and(|s| {
        s.eq_ignore_ascii_case("complete")
            || s.eq_ignore_ascii_case("completed")
            || s.eq_ignore_ascii_case("cleared")
            || s.eq_ignore_ascii_case("cancelled")
            || s.eq_ignore_ascii_case("canceled")
            || s.eq_ignore_ascii_case("failed")
            || s.eq_ignore_ascii_case("none")
    });
    !is_terminal_status
        && goal
            .objective
            .as_deref()
            .map(str::trim)
            .is_some_and(|obj| !obj.is_empty())
}

fn goal_is_active_with_objective(
    goal: Option<&protocol::AgentGoalStatus>,
    objective: &str,
) -> bool {
    let wanted = objective.trim();
    !wanted.is_empty()
        && goal.is_some_and(|g| {
            g.active == Some(true) && g.objective.as_deref().map(str::trim) == Some(wanted)
        })
}

/// Single authoritative policy for deciding whether a self-queued
/// `LocalCommand` (`/goal ...` from the goal inbox) should run.
///
/// Prevents infinite self-triggering loops where an agent answers a `/goal clear`
/// (or `/goal <objective>`) turn by emitting `⟦doc goal clear⟧` (or
/// `⟦doc goal set⟧`), which writes to the goal inbox and otherwise spawns an
/// endless chain of identical turns every few seconds.
pub(crate) fn decide_local_goal_command(
    command: &GoalCommand,
    current_goal: Option<&protocol::AgentGoalStatus>,
    in_flight_or_last_goal_command: Option<&GoalCommand>,
) -> LocalGoalDispatchDecision {
    match command {
        GoalCommand::Clear => {
            if matches!(in_flight_or_last_goal_command, Some(GoalCommand::Clear)) {
                return LocalGoalDispatchDecision::SkipSelfEcho;
            }
            if !goal_is_clearable(current_goal) {
                return LocalGoalDispatchDecision::SkipAlreadySatisfied;
            }
            LocalGoalDispatchDecision::Dispatch
        }
        GoalCommand::Set { objective } | GoalCommand::Replace { objective } => {
            let wanted = objective.trim();
            if matches!(
                in_flight_or_last_goal_command,
                Some(GoalCommand::Set { objective: prev } | GoalCommand::Replace { objective: prev })
                    if prev.trim() == wanted
            ) {
                return LocalGoalDispatchDecision::SkipSelfEcho;
            }
            if goal_is_active_with_objective(current_goal, wanted) {
                return LocalGoalDispatchDecision::SkipAlreadySatisfied;
            }
            LocalGoalDispatchDecision::Dispatch
        }
        GoalCommand::Pause => {
            if matches!(in_flight_or_last_goal_command, Some(GoalCommand::Pause)) {
                return LocalGoalDispatchDecision::SkipSelfEcho;
            }
            if current_goal.is_none_or(|g| g.active != Some(true)) {
                return LocalGoalDispatchDecision::SkipAlreadySatisfied;
            }
            LocalGoalDispatchDecision::Dispatch
        }
        GoalCommand::Resume => {
            if matches!(in_flight_or_last_goal_command, Some(GoalCommand::Resume)) {
                return LocalGoalDispatchDecision::SkipSelfEcho;
            }
            if current_goal.is_some_and(|g| g.active == Some(true)) {
                return LocalGoalDispatchDecision::SkipAlreadySatisfied;
            }
            LocalGoalDispatchDecision::Dispatch
        }
        GoalCommand::Get => {
            if matches!(in_flight_or_last_goal_command, Some(GoalCommand::Get)) {
                return LocalGoalDispatchDecision::SkipSelfEcho;
            }
            LocalGoalDispatchDecision::Dispatch
        }
    }
}

/// The inbox this nested command must write to, or an error naming why this
/// process is not part of a managed agent run.
fn require_goal_inbox() -> Result<PathBuf> {
    goal_inbox_path_from_env().ok_or_else(|| {
        CliError::Launch(
            "`xmatrix goal` only works inside a live agent run started by an xMatrix wrapper \
             (no goal inbox is bound to this shell). A goal belongs to one running instance, \
             so there is nothing to set from an ordinary terminal."
                .to_string(),
        )
    })
}

/// Inbox used by marked `⟦doc goal set|clear⟧` controls executing inside the
/// wrapper process itself, preferring the wrapper's bound inbox before env.
fn require_marked_goal_inbox() -> Result<PathBuf> {
    bound_goal_inbox_path()
        .or_else(goal_inbox_path_from_env)
        .ok_or_else(|| {
            CliError::Launch(
                "`xmatrix goal` only works inside a live agent run started by an xMatrix wrapper \
                 (no goal inbox is bound to this shell). A goal belongs to one running instance, \
                 so there is nothing to set from an ordinary terminal."
                    .to_string(),
            )
        })
}

/// `xmatrix goal set|clear|status`.
///
/// `set` and `clear` are queued rather than applied: the wrapper is blocked
/// inside the very turn that runs this command, and only drains the inbox once
/// that turn ends. Say so in the output so the caller does not read the
/// immediate return as "the goal is already active".
pub(crate) fn enqueue_marked_goal_set(condition: &str) -> std::result::Result<String, String> {
    let condition = condition.trim();
    if condition.is_empty() {
        return Err("a goal needs a completion condition".into());
    }
    if condition.chars().count() > GOAL_CONDITION_MAX_CHARS {
        return Err(format!(
            "goal condition is limited to {GOAL_CONDITION_MAX_CHARS} characters (got {})",
            condition.chars().count()
        ));
    }
    let path = require_marked_goal_inbox().map_err(|err| err.to_string())?;
    append_goal_command(&path, &GoalInboxRecord::set(condition, unix_millis_now()))
        .map_err(|err| err.to_string())?;
    Ok(format!("queued goal: {condition}"))
}

pub(crate) fn enqueue_marked_goal_clear() -> std::result::Result<String, String> {
    let path = require_marked_goal_inbox().map_err(|err| err.to_string())?;
    append_goal_command(&path, &GoalInboxRecord::clear(unix_millis_now()))
        .map_err(|err| err.to_string())?;
    Ok("queued goal clear".into())
}

pub(crate) fn cmd_goal(command: GoalCliCommand) -> Result<()> {
    match command {
        GoalCliCommand::Status { json } => {
            let path = require_goal_inbox()?;
            let state = read_goal_state(&goal_state_path(&path)).unwrap_or_default();
            if json {
                println!("{}", serde_json::to_string_pretty(&state)?);
                return Ok(());
            }
            if !state.is_active() {
                println!("No goal set");
                return Ok(());
            }
            let condition = state.condition.as_deref().unwrap_or_default();
            match state.status.as_deref() {
                Some(status) => println!("Goal ({status}): {condition}"),
                None => println!("Goal: {condition}"),
            }
            if let Some(reason) = state.last_reason.as_deref().map(str::trim)
                && !reason.is_empty()
            {
                println!("Last check: {reason}");
            }
            Ok(())
        }
    }
}

/// Tails one instance's inbox from the wrapper's delivery loop.
///
/// Only whole lines are consumed, so a line still being flushed by a nested
/// `xmatrix goal` is re-read on the next poll instead of being parsed in half.
#[derive(Debug)]
pub(crate) struct GoalInboxWatcher {
    path: Option<PathBuf>,
    offset: u64,
}

impl GoalInboxWatcher {
    pub fn new(path: Option<PathBuf>) -> Self {
        // Anything already queued belongs to a previous wrapper generation:
        // start at the current end so a reborn instance does not replay goals
        // its predecessor already applied.
        let offset = path
            .as_ref()
            .and_then(|path| std::fs::metadata(path).ok())
            .map(|metadata| metadata.len())
            .unwrap_or(0);
        Self { path, offset }
    }

    /// Every command queued since the last poll, oldest first.
    pub(crate) fn poll(&mut self) -> Vec<GoalInboxRecord> {
        let Some(path) = self.path.as_ref() else {
            return Vec::new();
        };
        let Ok(mut file) = std::fs::File::open(path) else {
            return Vec::new();
        };
        // A truncated inbox (manual cleanup) would otherwise leave the offset
        // past the end and stall every later command.
        if let Ok(metadata) = file.metadata()
            && metadata.len() < self.offset
        {
            self.offset = 0;
        }
        if file.seek(SeekFrom::Start(self.offset)).is_err() {
            return Vec::new();
        }
        let mut appended = String::new();
        if std::io::Read::read_to_string(&mut file, &mut appended).is_err() {
            return Vec::new();
        }
        let Some(end) = appended.rfind('\n') else {
            return Vec::new();
        };
        let consumed = end + 1;
        self.offset += consumed as u64;
        appended[..consumed]
            .lines()
            .filter(|line| !line.trim().is_empty())
            .filter_map(|line| serde_json::from_str::<GoalInboxRecord>(line).ok())
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_test_support::TempDir;

    #[test]
    fn goal_inbox_watcher_ordering_preexisting_partial_lines_and_state_roundtrip() {
        let dir = TempDir::new("goal-inbox");

        // 1. Queued commands drain once in order.
        let order_path = goal_inbox_path(&dir, "instance:summon:abc");
        let mut w = GoalInboxWatcher::new(Some(order_path.clone()));
        assert!(w.poll().is_empty());
        append_goal_command(&order_path, &GoalInboxRecord::set("tests pass", 1)).unwrap();
        append_goal_command(&order_path, &GoalInboxRecord::clear(2)).unwrap();
        let drained = w.poll();
        assert_eq!(drained.len(), 2);
        assert_eq!(drained[0].condition_for_set(), Some("tests pass"));
        assert!(drained[1].is_clear() && w.poll().is_empty());

        // 2. New watcher skips preexisting commands.
        let reborn = goal_inbox_path(&dir, "instance:summon:def");
        append_goal_command(&reborn, &GoalInboxRecord::set("stale goal", 1)).unwrap();
        let mut w = GoalInboxWatcher::new(Some(reborn.clone()));
        assert!(w.poll().is_empty());
        append_goal_command(&reborn, &GoalInboxRecord::set("fresh goal", 2)).unwrap();
        let drained = w.poll();
        assert_eq!(drained.len(), 1);
        assert_eq!(drained[0].condition_for_set(), Some("fresh goal"));

        // 3. Partial lines are held until newline.
        let partial = goal_inbox_path(&dir, "instance:summon:ghi");
        let mut w = GoalInboxWatcher::new(Some(partial.clone()));
        let mut f = private_append_file(&partial).unwrap();
        f.write_all(br#"{"action":"set","condition":"half"#).unwrap();
        f.flush().unwrap();
        assert!(w.poll().is_empty());
        f.write_all(b"\",\"issued_at_millis\":1}\n").unwrap();
        f.flush().unwrap();
        assert_eq!(w.poll()[0].condition_for_set(), Some("half"));

        // 4. Blank set is not clear; state round-trips through sibling file.
        let blank = GoalInboxRecord {
            action: GOAL_ACTION_SET.into(),
            condition: Some("   ".into()),
            issued_at_millis: 1,
        };
        assert!(blank.condition_for_set().is_none() && !blank.is_clear());

        let state_path = goal_state_path(&goal_inbox_path(&dir, "instance:summon:jkl"));
        assert!(read_goal_state(&state_path).is_none());
        let state = GoalInboxState {
            condition: Some("tests pass".into()),
            status: Some("active".into()),
            last_reason: Some("two suites still failing".into()),
            updated_at_millis: 7,
        };
        write_goal_state(&state_path, &state).unwrap();
        assert_eq!(read_goal_state(&state_path), Some(state));
    }

    #[tokio::test]
    async fn poller_forwards_a_command_queued_after_it_started() {
        let dir = TempDir::new("goal-poller");
        let path = goal_inbox_path(&dir, "instance:poller:1");
        let (tx, mut rx) = mpsc::unbounded_channel();
        let handle = spawn_goal_inbox_poller(path.clone(), tx);
        append_goal_command(&path, &GoalInboxRecord::set("tests pass", 1)).unwrap();
        let ev = tokio::time::timeout(Duration::from_secs(5), rx.recv())
            .await
            .unwrap()
            .unwrap();
        assert!(matches!(ev, AgentInstanceConnectionEvent::LocalCommand { body } if body == "/goal tests pass"));
        handle.abort();
    }

    #[test]
    fn decide_local_goal_command_contract_matrix() {
        let st = |active: bool, objective: Option<&str>, status: &str| protocol::AgentGoalStatus {
            active: Some(active),
            objective: objective.map(str::to_string),
            status: Some(status.into()),
            ..Default::default()
        };
        let cleared = st(false, None, "cleared");
        let complete = st(false, Some("ship PR #513"), "complete");
        let failed = st(false, Some("ship PR #513"), "failed");
        let active_pr = st(true, Some("ship PR #513"), "active");
        let paused_pr = st(false, Some("ship PR #513"), "paused");
        let active_ci = st(true, Some("keep CI green"), "active");
        let paused_ci = st(false, Some("keep CI green"), "paused");
        let same_set = GoalCommand::Set { objective: "  keep CI green  ".into() };
        let diff_set = GoalCommand::Set { objective: "verify beta deploy".into() };

        use LocalGoalDispatchDecision::{Dispatch, SkipAlreadySatisfied, SkipSelfEcho};
        for (cmd, cur, echo, expected) in [
            (&GoalCommand::Clear, None, None, SkipAlreadySatisfied),
            (&GoalCommand::Clear, Some(&cleared), None, SkipAlreadySatisfied),
            (&GoalCommand::Clear, Some(&complete), None, SkipAlreadySatisfied),
            (&GoalCommand::Clear, Some(&failed), None, SkipAlreadySatisfied),
            (&GoalCommand::Clear, Some(&active_pr), None, Dispatch),
            (&GoalCommand::Clear, Some(&paused_pr), None, Dispatch),
            (&GoalCommand::Clear, Some(&active_pr), Some(&GoalCommand::Clear), SkipSelfEcho),
            (&same_set, None, None, Dispatch),
            (&same_set, Some(&paused_ci), None, Dispatch),
            (&same_set, Some(&active_ci), None, SkipAlreadySatisfied),
            (&same_set, None, Some(&same_set), SkipSelfEcho),
            (&diff_set, Some(&active_ci), Some(&same_set), Dispatch),
        ] {
            assert_eq!(decide_local_goal_command(cmd, cur, echo), expected);
        }
    }
}
