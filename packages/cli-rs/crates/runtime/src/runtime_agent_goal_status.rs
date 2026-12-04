// Reading an agent's goal state back out of what it said: session updates,
// assistant text, and transcripts on disk.

use std::io::Seek;
use std::io::SeekFrom;
use std::path::Path;
use std::path::PathBuf;

use serde_json::Value;

use crate::runtime_claude_turn::claude_transcript_cwd;
use crate::runtime_claude_turn::normalize_cwd_for_compare;
use crate::{GoalCommand, config, protocol, unix_millis_now};

/// Goal control grammar derived from an ACP harness's live
/// `available_commands_update` `/goal` entry (never from a hardcoded vendor table).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub(crate) struct AcpGoalProfile {
    pub(crate) supports_status: bool,
    pub(crate) supports_pause: bool,
    pub(crate) supports_resume: bool,
    pub(crate) native_clear_slash: bool,
}

impl AcpGoalProfile {
    /// Full slash grammar used by harnesses whose `/goal` advertises status,
    /// pause, resume, and clear (also Grok's pre-enumeration baseline).
    pub(crate) const fn full() -> Self {
        Self {
            supports_status: true,
            supports_pause: true,
            supports_resume: true,
            native_clear_slash: true,
        }
    }

    /// Exact `goal` / `goal.*` capability tokens this profile backs.
    pub(crate) fn capabilities(self) -> Vec<String> {
        let mut caps = vec![
            "goal".to_string(),
            "goal.set".to_string(),
            "goal.clear".to_string(),
        ];
        if self.supports_status {
            caps.push("goal.get".to_string());
        }
        if self.supports_pause {
            caps.push("goal.pause".to_string());
        }
        if self.supports_resume {
            caps.push("goal.resume".to_string());
        }
        caps
    }
}

fn text_has_ascii_word(text: &str, word: &str) -> bool {
    text.split(|ch: char| !ch.is_ascii_alphanumeric() && ch != '_' && ch != '-')
        .any(|token| token.eq_ignore_ascii_case(word))
}

/// Derives an ACP harness's `/goal` sub-control profile from the live
/// `availableCommands` array. Returns `None` when the harness does not
/// advertise `/goal`.
pub(crate) fn acp_goal_profile_from_available_commands(commands: &Value) -> Option<AcpGoalProfile> {
    let goal_entry = commands.as_array()?.iter().find(|entry| {
        entry
            .get("name")
            .or_else(|| entry.get("token"))
            .and_then(Value::as_str)
            .map(|raw| raw.trim().trim_start_matches('/'))
            .is_some_and(|name| name.eq_ignore_ascii_case("goal"))
    })?;

    // When `input.hint` is present (e.g. Grok's "<objective> | status | pause |
    // resume | clear"), treat it as the authoritative argument grammar; fall
    // back to `description` (e.g. Kilo's "/goal <objective> or pause, resume,
    // clear", Antigravity's "Run until the specified goal is completely finished.").
    let hint = goal_entry
        .get("input")
        .and_then(|input| input.get("hint").or(Some(input)))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let source = hint.unwrap_or_else(|| {
        goal_entry
            .get("description")
            .and_then(Value::as_str)
            .unwrap_or("")
    });

    Some(AcpGoalProfile {
        supports_status: text_has_ascii_word(source, "status")
            || text_has_ascii_word(source, "get"),
        supports_pause: text_has_ascii_word(source, "pause"),
        supports_resume: text_has_ascii_word(source, "resume"),
        native_clear_slash: text_has_ascii_word(source, "clear"),
    })
}

/// Rewrites a parsed `/goal` command onto an ACP harness's advertised grammar.
pub(crate) fn acp_goal_turn_input(
    command: &GoalCommand,
    profile: AcpGoalProfile,
    latest_goal: Option<&protocol::AgentGoalStatus>,
) -> String {
    match command {
        GoalCommand::Set { objective } | GoalCommand::Replace { objective } => {
            format!("/goal {objective}")
        }
        GoalCommand::Clear => {
            if profile.native_clear_slash {
                "/goal clear".to_string()
            } else {
                "Stop and cancel the current goal.".to_string()
            }
        }
        GoalCommand::Pause => {
            if profile.supports_pause {
                "/goal pause".to_string()
            } else if profile.supports_status {
                "/goal status".to_string()
            } else {
                "Report the current status of the active goal without changing it.".to_string()
            }
        }
        GoalCommand::Resume => {
            if profile.supports_resume {
                "/goal resume".to_string()
            } else if let Some(objective) = latest_goal
                .and_then(|goal| goal.objective.as_deref())
                .map(str::trim)
                .filter(|objective| !objective.is_empty())
            {
                format!("/goal {objective}")
            } else {
                "/goal".to_string()
            }
        }
        GoalCommand::Get => {
            if profile.supports_status {
                "/goal status".to_string()
            } else {
                "Report the current status of the active goal without changing it.".to_string()
            }
        }
    }
}

fn is_goal_tool_name(name_lower: &str) -> bool {
    let trimmed = name_lower.trim();
    if trimmed.is_empty() {
        return false;
    }
    matches!(
        trimmed,
        "goal"
            | "update_goal"
            | "set_goal"
            | "clear_goal"
            | "pause_goal"
            | "resume_goal"
            | "complete_goal"
            | "goal_status"
            | "get_goal"
    ) || trimmed.starts_with("goal_")
        || trimmed.ends_with("_goal")
        || trimmed.contains("update_goal")
}

fn goal_status_from_structured_payload(
    name_l: &str,
    raw: &Value,
) -> Option<protocol::AgentGoalStatus> {
    let raw_text = raw.as_str().unwrap_or("").to_string();
    let objective = raw
        .get("objective")
        .or_else(|| raw.get("goal"))
        .or_else(|| raw.get("condition"))
        .or_else(|| raw.get("message"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| (!raw_text.is_empty()).then_some(raw_text));

    let status = raw
        .get("status")
        .or_else(|| raw.get("state"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.to_ascii_lowercase())
        .or_else(|| {
            if name_l.contains("complete") {
                Some("completed".to_string())
            } else if name_l.contains("pause") {
                Some("paused".to_string())
            } else if name_l.contains("clear") || name_l.contains("cancel") {
                Some("cleared".to_string())
            } else {
                None
            }
        });

    let active = raw
        .get("active")
        .and_then(Value::as_bool)
        .or_else(|| match status.as_deref() {
            Some("completed" | "complete" | "cleared" | "cancelled" | "canceled" | "failed" | "paused") => {
                Some(false)
            }
            Some("active" | "running" | "in_progress" | "blocked") => Some(true),
            _ if is_goal_tool_name(name_l) => Some(true),
            _ => None,
        });

    if objective.is_none() && status.is_none() && active.is_none() {
        return None;
    }

    let reason = raw
        .get("reason")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    let next_action = raw
        .get("nextAction")
        .or_else(|| raw.get("next_action"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    let iteration_count = raw
        .get("iterationCount")
        .or_else(|| raw.get("iteration_count"))
        .and_then(Value::as_u64);

    Some(protocol::AgentGoalStatus {
        active,
        objective,
        status,
        updated_at: Some(unix_millis_now().to_string()),
        reason,
        next_action,
        iteration_count,
        ..Default::default()
    })
}

/// Best-effort parse of ACP session/tool updates into `AgentGoalStatus` across
/// all ACP harnesses (Grok's `update_goal` tool, other harnesses' `*_goal`
/// tools, and direct `goal_update` / `goal_status` notifications).
pub(crate) fn acp_goal_status_from_session_update(
    update: &Value,
) -> Option<protocol::AgentGoalStatus> {
    let session_update = update
        .get("sessionUpdate")
        .or_else(|| update.get("session_update"))
        .and_then(Value::as_str)?;
    if matches!(
        session_update,
        "goal_update" | "goal_status" | "session_goal_update"
    ) {
        let payload = update.get("goal").unwrap_or(update);
        return goal_status_from_structured_payload("goal", payload);
    }
    if !matches!(session_update, "tool_call" | "tool_call_update") {
        return None;
    }
    let name = update
        .get("name")
        .or_else(|| update.get("toolName"))
        .or_else(|| update.get("title"))
        .or_else(|| update.get("kind"))
        .and_then(Value::as_str)
        .unwrap_or("");
    let title = update.get("title").and_then(Value::as_str).unwrap_or("");
    let name_l = name.to_ascii_lowercase();
    let title_l = title.to_ascii_lowercase();
    let goal_tool = is_goal_tool_name(&name_l) || is_goal_tool_name(&title_l);

    let raw = update
        .get("rawInput")
        .or_else(|| update.get("input"))
        .or_else(|| update.get("rawOutput"))
        .or_else(|| update.get("content"))
        .cloned()
        .unwrap_or(Value::Null);
    let structured_goal = raw.is_object()
        && raw.get("status").and_then(Value::as_str).is_some_and(|s| {
            matches!(
                s.to_ascii_lowercase().as_str(),
                "active" | "completed" | "complete" | "paused" | "cleared" | "failed"
            )
        })
        && (raw.get("objective").is_some() || raw.get("goal").is_some());
    if !goal_tool && !structured_goal {
        return None;
    }
    let effective_name = if is_goal_tool_name(&name_l) {
        &name_l
    } else {
        &title_l
    };
    goal_status_from_structured_payload(effective_name, &raw)
}

pub(crate) fn grok_goal_status_from_session_update(
    update: &Value,
) -> Option<protocol::AgentGoalStatus> {
    acp_goal_status_from_session_update(update)
}

/// Finds the last unquoted occurrence of `marker` in `text`, ignoring inline
/// code spans like `` `<!-- GOAL_COMPLETE -->` `` so prose explaining the
/// marker never triggers a false goal transition.
fn rfind_unquoted_marker(text: &str, marker: &str) -> Option<usize> {
    let bytes = text.as_bytes();
    let mut search_end = text.len();
    while let Some(pos) = text[..search_end].rfind(marker) {
        let before = bytes[..pos].last().copied();
        let after = bytes[pos + marker.len()..].first().copied();
        if before != Some(b'`') && after != Some(b'`') {
            return Some(pos);
        }
        search_end = pos;
    }
    None
}

pub(crate) fn acp_goal_status_record(
    active: bool,
    objective: Option<String>,
    status: &str,
) -> protocol::AgentGoalStatus {
    protocol::AgentGoalStatus {
        active: Some(active),
        objective,
        status: Some(status.to_string()),
        updated_at: Some(unix_millis_now().to_string()),
        ..Default::default()
    }
}

/// Antigravity-style HTML sentinel markers that signal persistent-goal completion
/// or cancellation in raw assistant output.
pub(crate) const GOAL_COMPLETE_SENTINEL: &str = "<!-- GOAL_COMPLETE -->";
pub(crate) const GOAL_CANCELLED_SENTINEL: &str = "<!-- GOAL_CANCELLED -->";
pub(crate) const GOAL_SENTINELS: [&str; 2] = [GOAL_COMPLETE_SENTINEL, GOAL_CANCELLED_SENTINEL];

/// Extracts goal completion or cancellation from Antigravity-style HTML
/// sentinel markers (`<!-- GOAL_COMPLETE -->` / `<!-- GOAL_CANCELLED -->`).
/// Only active when a goal is in progress (or a goal command was issued), so
/// ordinary non-goal chat never fabricates a goal badge.
pub(crate) fn acp_goal_status_from_sentinel_markers(
    text: &str,
    current_goal: Option<&protocol::AgentGoalStatus>,
) -> Option<protocol::AgentGoalStatus> {
    let complete_pos = rfind_unquoted_marker(text, GOAL_COMPLETE_SENTINEL);
    let cancelled_pos = rfind_unquoted_marker(text, GOAL_CANCELLED_SENTINEL);
    if let Some(c) = complete_pos
        && cancelled_pos.is_none_or(|x| c > x)
    {
        let mut goal = acp_goal_status_record(
            false,
            current_goal.and_then(|goal| goal.objective.clone()),
            "complete",
        );
        goal.iteration_count = current_goal.and_then(|goal| goal.iteration_count);
        return Some(goal);
    }
    cancelled_pos.map(|_| acp_goal_status_record(false, None, "cleared"))
}

pub(crate) fn acp_goal_status_from_assistant_text(
    text: &str,
    command: Option<&GoalCommand>,
    current_goal: Option<&protocol::AgentGoalStatus>,
) -> Option<protocol::AgentGoalStatus> {
    let text = text.trim();
    if text.is_empty() {
        return None;
    }
    let goal_in_flight = command.is_some()
        || current_goal.is_some_and(|goal| goal.active == Some(true));
    if goal_in_flight
        && let Some(marker_status) = acp_goal_status_from_sentinel_markers(text, current_goal)
    {
        return Some(marker_status);
    }
    let lower = text.to_ascii_lowercase();
    // Control-command acks: prefer command context when we know what we sent.
    if matches!(command, Some(GoalCommand::Clear))
        || lower.contains("goal cleared")
        || lower.starts_with("cleared goal")
        || lower.contains("goal cancelled")
        || lower.contains("goal canceled")
    {
        return Some(protocol::AgentGoalStatus {
            active: Some(false),
            objective: None,
            status: Some("cleared".to_string()),
            updated_at: Some(unix_millis_now().to_string()),
            ..Default::default()
        });
    }
    if matches!(command, Some(GoalCommand::Pause)) || lower.contains("goal paused") {
        return Some(protocol::AgentGoalStatus {
            active: Some(false),
            objective: current_goal.and_then(|goal| goal.objective.clone()),
            status: Some("paused".to_string()),
            updated_at: Some(unix_millis_now().to_string()),
            ..Default::default()
        });
    }
    if lower.contains("no goal") || lower.contains("no active goal") {
        return Some(protocol::AgentGoalStatus {
            active: Some(false),
            objective: None,
            status: None,
            updated_at: Some(unix_millis_now().to_string()),
            ..Default::default()
        });
    }
    None
}

pub(crate) fn grok_goal_status_from_assistant_text(
    text: &str,
    command: Option<&GoalCommand>,
) -> Option<protocol::AgentGoalStatus> {
    acp_goal_status_from_assistant_text(text, command, None)
}

fn extract_antigravity_goal_objective(user_input_content: &str) -> Option<String> {
    let request = user_input_content
        .split_once("<USER_REQUEST>")
        .and_then(|(_, rest)| rest.split_once("</USER_REQUEST>"))
        .map(|(body, _)| body)
        .unwrap_or(user_input_content);
    // Find `/goal` token in the request (may follow a channel message header).
    let after_goal = request
        .split_once("/goal")
        .map(|(_, rest)| rest)
        .unwrap_or(request);
    // Strip trailing duplicated `/goal` that Antigravity appends when `/goal`
    // appears mid-line, and strip any trailing xMatrix execution-ref footer.
    let trimmed = after_goal
        .trim()
        .strip_suffix("/goal")
        .unwrap_or(after_goal.trim())
        .trim();
    let trimmed = trimmed
        .split("xMatrix execution reference:")
        .next()
        .unwrap_or(trimmed)
        .trim();
    (!trimmed.is_empty()).then(|| trimmed.chars().take(512).collect())
}

fn extract_antigravity_stop_hook_continuation(
    system_content: &str,
) -> (Option<u64>, Option<String>) {
    let continuation = system_content
        .lines()
        .find_map(|line| line.trim().strip_prefix("Continuation:"))
        .map(str::trim)
        .map(|rest| rest.trim_start_matches('#'))
        .and_then(|digits| digits.parse::<u64>().ok());
    let original_request = system_content
        .split_once("Original request:")
        .map(|(_, rest)| {
            rest.split("</SYSTEM_MESSAGE>")
                .next()
                .unwrap_or(rest)
                .trim()
        })
        .filter(|value| !value.is_empty())
        .map(|value| value.chars().take(512).collect());
    (continuation, original_request)
}

/// Incrementally follows an Antigravity conversation's local `transcript.jsonl`
/// (`<brain>/<session_id>/.system_generated/logs/transcript.jsonl`) for `/goal`
/// activation, stop-hook continuations, and completion/cancellation markers.
/// Mirrors `ClaudeTranscriptWatcher` so resumed sessions and in-body `/goal`
/// invocations report authoritative goal status even though `agy acp` emits no
/// dedicated goal `session/update`.
pub(crate) struct AntigravityTranscriptGoalWatcher {
    brain_dir: PathBuf,
    session_id: Option<String>,
    transcript_path: Option<PathBuf>,
    offset: u64,
    latest: Option<protocol::AgentGoalStatus>,
}

impl AntigravityTranscriptGoalWatcher {
    pub(crate) fn new(brain_dir: PathBuf) -> Self {
        Self {
            brain_dir,
            session_id: None,
            transcript_path: None,
            offset: 0,
            latest: None,
        }
    }

    pub(crate) fn current(&self) -> Option<&protocol::AgentGoalStatus> {
        self.latest.as_ref()
    }

    /// Reads newly appended lines from `transcript.jsonl`. Returns `true` when
    /// the observed goal state changed.
    pub(crate) fn poll(&mut self, session_id: Option<&str>) -> bool {
        let Some(session_id) = session_id.map(str::trim).filter(|value| !value.is_empty()) else {
            return false;
        };
        if self.session_id.as_deref() != Some(session_id) {
            self.session_id = Some(session_id.to_string());
            self.transcript_path = Some(
                self.brain_dir
                    .join(session_id)
                    .join(".system_generated")
                    .join("logs")
                    .join("transcript.jsonl"),
            );
            self.offset = 0;
            self.latest = None;
        }
        let Some(path) = self.transcript_path.as_ref() else {
            return false;
        };
        let Ok(mut file) = std::fs::File::open(path) else {
            return false;
        };
        if file.seek(SeekFrom::Start(self.offset)).is_err() {
            return false;
        }
        let mut appended = String::new();
        if std::io::Read::read_to_string(&mut file, &mut appended).is_err() {
            return false;
        }
        let consumed = match appended.rfind('\n') {
            Some(end) => end + 1,
            None => return false,
        };
        self.offset += consumed as u64;
        let mut changed = false;
        for line in appended[..consumed].lines() {
            let has_goal_cmd = line.contains("/goal is a [Slash Command]");
            let has_stop_hook = line.contains("Stop hook blocked termination:");
            let has_marker =
                line.contains("GOAL_COMPLETE") || line.contains("GOAL_CANCELLED");
            if !has_goal_cmd && !has_stop_hook && !has_marker {
                continue;
            }
            let Ok(value) = serde_json::from_str::<Value>(line) else {
                continue;
            };
            let record_type = value.get("type").and_then(Value::as_str).unwrap_or("");
            let content = value.get("content").and_then(Value::as_str).unwrap_or("");
            match record_type {
                "USER_INPUT" if content.contains("/goal is a [Slash Command]") => {
                    let objective = extract_antigravity_goal_objective(content);
                    self.latest = Some(protocol::AgentGoalStatus {
                        active: Some(true),
                        objective,
                        status: Some("active".to_string()),
                        updated_at: Some(unix_millis_now().to_string()),
                        ..Default::default()
                    });
                    changed = true;
                }
                "SYSTEM_MESSAGE" if content.contains("Stop hook blocked termination:") => {
                    let (continuation, original_request) =
                        extract_antigravity_stop_hook_continuation(content);
                    let objective = self
                        .latest
                        .as_ref()
                        .and_then(|goal| goal.objective.clone())
                        .or(original_request);
                    let reason = continuation.map(|n| format!("Continuation #{n}"));
                    self.latest = Some(protocol::AgentGoalStatus {
                        active: Some(true),
                        objective,
                        status: Some("active".to_string()),
                        updated_at: Some(unix_millis_now().to_string()),
                        reason,
                        iteration_count: continuation,
                        ..Default::default()
                    });
                    changed = true;
                }
                "PLANNER_RESPONSE"
                    if self
                        .latest
                        .as_ref()
                        .is_some_and(|goal| goal.active == Some(true)) =>
                {
                    if let Some(status) =
                        acp_goal_status_from_sentinel_markers(content, self.latest.as_ref())
                    {
                        self.latest = Some(status);
                        changed = true;
                    }
                }
                _ => {}
            }
        }
        changed
    }
}

/// Parses one Claude transcript line into a goal status. Claude's goal
/// evaluator appends `{"type":"attachment","attachment":{"type":"goal_status",
/// "met":bool,"condition":…,"reason":…}}` records to the session transcript
/// after each evaluation (stream-json stdout carries no goal events as of
/// 2.1.199, so the transcript is the only structured source).
pub(crate) fn claude_goal_status_from_transcript_line(
    value: &Value,
) -> Option<protocol::AgentGoalStatus> {
    let attachment = value.get("attachment")?;
    if attachment.get("type").and_then(Value::as_str) != Some("goal_status") {
        return None;
    }
    let met = attachment.get("met").and_then(Value::as_bool)?;
    let objective = attachment
        .get("condition")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    Some(protocol::AgentGoalStatus {
        active: Some(!met),
        objective,
        status: Some(if met { "complete" } else { "active" }.to_string()),
        updated_at: Some(unix_millis_now().to_string()),
        reason: attachment
            .get("reason")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string),
        next_action: attachment
            .get("nextAction")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string),
        ..Default::default()
    })
}

/// Derives a goal status from the ack text Claude returns for the pure
/// control commands (bare `/goal` and `/goal clear`), which never reach the
/// evaluator and so never write a transcript `goal_status` record:
/// `Goal active: <condition> (<state>)`, `Goal cleared: <condition>`,
/// `No goal set. …`. Only called on turns we submitted as goal commands, so
/// prefix matching cannot misfire on ordinary model output.
pub fn claude_goal_status_from_result_text(text: &str) -> Option<protocol::AgentGoalStatus> {
    let text = text.trim();
    if let Some(rest) = text.strip_prefix("Goal active:") {
        // Drop the trailing parenthesized evaluator state, e.g. "(not yet
        // evaluated)"; keep the raw text when the shape is unexpected.
        let objective = match rest.rsplit_once(" (") {
            Some((condition, state)) if state.ends_with(')') => condition,
            _ => rest,
        };
        let objective = objective.trim();
        return Some(protocol::AgentGoalStatus {
            active: Some(true),
            objective: (!objective.is_empty()).then(|| objective.to_string()),
            status: Some("active".to_string()),
            updated_at: Some(unix_millis_now().to_string()),
            ..Default::default()
        });
    }
    if let Some(rest) = text.strip_prefix("Goal cleared") {
        let objective = rest.trim_start_matches(':').trim();
        return Some(protocol::AgentGoalStatus {
            active: Some(false),
            objective: (!objective.is_empty()).then(|| objective.to_string()),
            status: Some("cleared".to_string()),
            updated_at: Some(unix_millis_now().to_string()),
            ..Default::default()
        });
    }
    if text.starts_with("No goal set") {
        return Some(protocol::AgentGoalStatus {
            active: Some(false),
            objective: None,
            status: None,
            updated_at: Some(unix_millis_now().to_string()),
            ..Default::default()
        });
    }
    None
}

/// Locates the transcript file for a session id, verifying it belongs to
/// `cwd` the same way resume validation does (Claude keys the store by cwd;
/// an id can shadow an unrelated conversation from another directory).
pub(crate) fn find_claude_transcript(session_id: &str, cwd: &Path) -> Option<PathBuf> {
    let root = config::claude_projects_dir()?;
    let file_name = format!("{session_id}.jsonl");
    let entries = std::fs::read_dir(&root).ok()?;
    let want = normalize_cwd_for_compare(&cwd.to_string_lossy());
    for entry in entries.flatten() {
        let candidate = entry.path().join(&file_name);
        if !candidate.is_file() {
            continue;
        }
        if let Some(session_cwd) = claude_transcript_cwd(&candidate)
            && normalize_cwd_for_compare(&session_cwd).eq_ignore_ascii_case(&want)
        {
            return Some(candidate);
        }
    }
    None
}

/// What one poll of the transcript learned. Two facts ride the same read
/// because they arrive in the same file and re-reading it twice is how the
/// two views of one turn start disagreeing.
#[derive(Debug, Default)]
pub(crate) struct ClaudeTranscriptPoll {
    /// The goal changed and callers should republish it.
    pub(crate) goal_changed: bool,
    /// The reasoning effort the newest assistant record ran at, when the turn
    /// appended one.
    pub(crate) effort: Option<String>,
}

/// The reasoning effort an `assistant` transcript record ran at.
///
/// Only `assistant` records carry it, and only when the model supports
/// reasoning effort at all — a Haiku session records none, so a missing field
/// leaves the last known level standing rather than clearing it.
fn claude_effort_from_transcript_line(value: &Value) -> Option<String> {
    if value.get("type").and_then(Value::as_str) != Some("assistant") {
        return None;
    }
    value
        .get("effort")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|effort| !effort.is_empty())
        .map(|effort| effort.chars().take(64).collect())
}

/// Whether an attachment record switches ultracode on or off.
fn claude_ultracode_from_transcript_line(value: &Value) -> Option<bool> {
    if value.get("type").and_then(Value::as_str) != Some("attachment") {
        return None;
    }
    match value.pointer("/attachment/type").and_then(Value::as_str)? {
        "ultra_effort_enter" => Some(true),
        "ultra_effort_exit" => Some(false),
        _ => None,
    }
}

/// Incrementally follows the session transcript for the two facts a turn
/// writes there and nowhere else: `goal_status` records — the claude-print
/// counterpart of the codex `thread/goal/updated` capture — and the
/// reasoning effort stamped on every `assistant` record.
///
/// Ultracode is the one level the records do not name: its turns record
/// `xhigh`, and only the `ultra_effort_enter`/`ultra_effort_exit` attachments
/// written when it is switched on or off say it is in force (2.1.310, for both
/// `--effort ultracode` and a live `apply_flag_settings` switch). The watcher
/// carries that state across polls and reports `ultracode` while it holds.
///
/// The effort has no other source. `system/init` carries none, the stdout
/// `assistant` frame carries none, and `apply_flag_settings` answers a bare
/// `success`; the transcript is the only place Claude states the level a turn
/// actually ran at, which is why it is read here rather than assumed from
/// whatever this runtime last pinned (verified against 2.1.273: an unpinned
/// sonnet session records `high`, and a session launched `--effort high` then
/// switched to `max` records `max`).
///
/// Goals are polled at turn boundaries; the stream reader also reads effort
/// on model-bearing frames before tools can publish a reply. Each cursor
/// remembers a byte offset per transcript so each
/// poll only reads what the turn appended. The first poll of a transcript
/// reads it from the start, which also restores the goal badge after a
/// `--resume` respawn (the surviving records are in the resumed file).
pub(crate) struct ClaudeTranscriptWatcher {
    cwd: PathBuf,
    session_id: Option<String>,
    transcript_path: Option<PathBuf>,
    offset: u64,
    latest: Option<protocol::AgentGoalStatus>,
    ultracode: bool,
}

impl ClaudeTranscriptWatcher {
    /// `initial` is the goal a spawn context carried in, so a resumed instance
    /// shows its objective before the first turn produces one. It arrives here
    /// rather than being assigned afterwards: the watcher owns this state, and
    /// a caller reaching in to set it is how the two drift apart.
    pub fn new(cwd: Option<&str>, initial: Option<protocol::AgentGoalStatus>) -> Self {
        let cwd = cwd
            .map(PathBuf::from)
            .or_else(|| std::env::current_dir().ok())
            .unwrap_or_default();
        Self {
            cwd,
            session_id: None,
            transcript_path: None,
            offset: 0,
            latest: initial,
            ultracode: false,
        }
    }

    /// A watcher already bound to a known transcript, so a test can exercise
    /// polling without going through session discovery first.
    #[cfg(test)]
    pub(crate) fn bound_to(cwd: PathBuf, session_id: &str, transcript: PathBuf) -> Self {
        Self {
            cwd,
            session_id: Some(session_id.to_string()),
            transcript_path: Some(transcript),
            offset: 0,
            latest: None,
            ultracode: false,
        }
    }

    /// Whether discovery has bound this watcher to a transcript yet.
    #[cfg(test)]
    pub(crate) fn has_transcript(&self) -> bool {
        self.transcript_path.is_some()
    }

    /// The goal as last observed, for callers that report or attach it.
    pub fn current(&self) -> Option<&protocol::AgentGoalStatus> {
        self.latest.as_ref()
    }

    /// Reads whatever the turn appended: `goal_status` records and the effort
    /// on `assistant` records. A session-id change (fresh spawn or resume
    /// fork) re-runs transcript discovery and restarts from the top of the
    /// new file.
    pub(crate) fn poll(&mut self, session_id: Option<&str>) -> ClaudeTranscriptPoll {
        let mut poll = ClaudeTranscriptPoll::default();
        let Some(session_id) = session_id.map(str::trim).filter(|value| !value.is_empty()) else {
            return poll;
        };
        if self.session_id.as_deref() != Some(session_id) {
            self.session_id = Some(session_id.to_string());
            self.transcript_path = None;
            self.offset = 0;
            self.ultracode = false;
        }
        if self.transcript_path.is_none() {
            self.transcript_path = find_claude_transcript(session_id, &self.cwd);
        }
        let Some(path) = self.transcript_path.as_ref() else {
            return poll;
        };
        let Ok(mut file) = std::fs::File::open(path) else {
            return poll;
        };
        if file.seek(SeekFrom::Start(self.offset)).is_err() {
            return poll;
        }
        let mut appended = String::new();
        if std::io::Read::read_to_string(&mut file, &mut appended).is_err() {
            // Mid-write UTF-8 boundary or transient read failure: retry the
            // same range on the next poll.
            return poll;
        }
        // Only consume complete lines; a partially flushed trailing line is
        // re-read next poll.
        let consumed = match appended.rfind('\n') {
            Some(end) => end + 1,
            None => return poll,
        };
        self.offset += consumed as u64;
        for line in appended[..consumed].lines() {
            // Cheap substring gates before paying for a parse: this runs
            // over every line the turn appended, most of which are none.
            let goal_line = line.contains("\"goal_status\"");
            let assistant_line = line.contains("\"effort\"");
            let ultra_line = line.contains("\"ultra_effort_");
            if !goal_line && !assistant_line && !ultra_line {
                continue;
            }
            let Ok(value) = serde_json::from_str::<Value>(line) else {
                continue;
            };
            if goal_line && let Some(goal) = claude_goal_status_from_transcript_line(&value) {
                self.latest = Some(goal);
                poll.goal_changed = true;
            }
            if ultra_line && let Some(on) = claude_ultracode_from_transcript_line(&value) {
                self.ultracode = on;
            }
            // Last write wins: a turn appends one assistant record per API
            // block, and the newest is the level in force now.
            if let Some(effort) = claude_effort_from_transcript_line(&value) {
                poll.effort = Some(if self.ultracode {
                    "ultracode".to_string()
                } else {
                    effort
                });
            }
        }
        poll
    }

    /// Applies a status derived outside the transcript (control-command ack
    /// text), which supersedes whatever the transcript last said.
    pub fn apply(&mut self, goal: protocol::AgentGoalStatus) {
        self.latest = Some(goal);
    }

    pub(crate) fn clear(&mut self) {
        self.latest = None;
    }
}

pub fn goal_status_represents_absence(goal: &protocol::AgentGoalStatus) -> bool {
    goal.active == Some(false)
        && goal
            .objective
            .as_deref()
            .map(str::trim)
            .is_none_or(str::is_empty)
        && goal.status.as_deref().is_none_or(|status| {
            status.trim().is_empty()
                || status.eq_ignore_ascii_case("none")
                || status.eq_ignore_ascii_case("cleared")
        })
}
