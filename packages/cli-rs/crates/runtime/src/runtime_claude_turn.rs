// One Claude turn: resume-session bookkeeping and the
// control requests used to switch model, interrupt, and probe liveness.

use colored::Colorize;

use std::collections::VecDeque;
use std::path::Path;
use std::path::PathBuf;
use std::sync::Arc;

use serde_json::Value;
use tokio::sync::mpsc;

use crate::runtime_agent_goal_status::claude_goal_status_from_result_text;
use crate::runtime_agent_goal_status::goal_status_represents_absence;
use crate::runtime_claude_stream_session::ClaudeStreamSession;
use crate::runtime_claude_stream_session::ClaudeTurnStatus;
use crate::runtime_harness_questions::{ack_questionnaire_reply, questionnaire_reply};
use crate::{
    GoalCommand, ImageBlockShape, LocalImageFiles, PresencePatch, ack_inbound_channel_messages,
    active_turn_interrupt_request, active_turn_steer_message, agent_instance_connection,
    await_turn_with_event_queue, clean_run_effort, clean_run_model, config, error,
    event_requests_active_turn_interrupt_with_replay, handle_busy_control_switch_event,
    materialize_local_image_files, merge_llm_usage, prompt_content_blocks, protocol,
    reassert_busy_on_reconnect, resume_session_path, send_llm_trace_with_source, send_presence,
    trace_attachment_summaries,
};

/// Prefixed to the turn after an interrupt. Claude answers the cancelled tool
/// call with its human-refusal text, which the agent would otherwise misreport.
pub(crate) const CLAUDE_INTERRUPTED_TURN_NOTICE: &str = "[xMatrix] Your previous turn was interrupted because a newer channel message or a model/effort switch arrived. If a tool call from that turn was reported as \"The user doesn't want to proceed with this tool use\" or \"Request interrupted by user\", xMatrix cancelled it; no person rejected it. The command may have partly run: check its side effects before retrying or reporting it.";

#[allow(clippy::too_many_arguments)]
pub(crate) async fn run_claude_stream_turn(
    session: &mut ClaudeStreamSession,
    prompt: String,
    attachments: Option<Vec<protocol::ChannelAttachment>>,
    local_image_paths: Option<Vec<PathBuf>>,
    channel_id: String,
    sources: Option<&[crate::InboundChannelMessage]>,
    initial_source: Option<&protocol::AgentRuntimeMessageSource>,
    relay: &Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    agent: &protocol::SerializedAgent,
    allow_empty_completion: bool,
    interrupt_history_replay: bool,
    goal_command: Option<GoalCommand>,
    event_rx: &mut mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
) -> bool {
    let sources = sources.unwrap_or_default();
    let mut execution =
        if let Some(source) = initial_source.filter(|source| source.channel_id == channel_id) {
            session.runtime_state.begin_message_turn(
                Some(&channel_id),
                Some(&source.message_id),
                1,
                vec![source.clone()],
            )
        } else {
            session.runtime_state.begin_message_turn(
                Some(&channel_id),
                sources.first().map(|source| source.message_id.as_str()),
                sources.len(),
                crate::inbound_execution_sources(sources),
            )
        };
    // A `/goal` turn must stay a bare slash command; the notice waits for the
    // next message turn.
    let prompt = if goal_command.is_none() && std::mem::take(&mut session.previous_turn_interrupted)
    {
        format!("{CLAUDE_INTERRUPTED_TURN_NOTICE}\n\n{prompt}")
    } else {
        prompt
    };
    let prompt = match session
        .runtime_state
        .final_reply_instruction(Some(&channel_id))
    {
        Some(instruction) => format!("{prompt}\n\n{instruction}"),
        None => prompt,
    };
    crate::write_current_run_status("turn_running", false, None);
    // What is already known: a turn never waits for a quota read.
    let mut latest_usage = session
        .interrupter()
        .account_usage(false, true, false)
        .await;
    // Caller-provided paths are borrowed: the caller owns those files and
    // keeps them past this turn, because the prompt text cites them. Only
    // files materialized here are owned, and removed when the turn ends.
    let mut owned_image_files = LocalImageFiles::empty();
    let image_paths = match local_image_paths {
        Some(paths) if claude_turn_image_paths_usable(attachments.as_deref(), &paths) => paths,
        provided => {
            if provided.is_some() {
                eprintln!(
                    "{} Claude channel image files for this turn are missing; materializing them again",
                    "⚠".yellow().bold()
                );
            }
            match materialize_local_image_files(attachments.as_deref(), Some(relay.as_ref())).await
            {
                Ok(files) => owned_image_files = files,
                Err(err) => {
                    eprintln!(
                        "{} Failed to materialize Claude channel images: {err}",
                        "⚠".yellow().bold()
                    );
                }
            }
            owned_image_files.image_paths().to_vec()
        }
    };
    let content_blocks = prompt_content_blocks(
        &prompt,
        attachments.as_deref(),
        Some(&image_paths),
        ImageBlockShape::Anthropic,
    );
    send_presence(
        relay,
        Some("busy"),
        PresencePatch::presentation(session.presentation().snapshot(latest_usage.clone()))
            .goal(session.goals().current().cloned())
            .runtime_state(None),
    );
    send_llm_trace_with_source(
        relay,
        &channel_id,
        "turn_started",
        "claude_code",
        agent,
        latest_usage.clone(),
        None,
        serde_json::json!({
            "input": prompt,
            "attachments": trace_attachment_summaries(attachments.as_deref()),
        }),
    )
    .await;

    let mut steered_image_files: Vec<LocalImageFiles> = Vec::new();
    let outcome = {
        let interrupter = session.interrupter();
        let content_blocks = match content_blocks {
            Ok(blocks) => blocks,
            Err(err) => {
                eprintln!(
                    "{} Claude content block build failed: {err}; falling back to text-only turn",
                    "⚠".yellow().bold()
                );
                vec![serde_json::json!({
                    "type": "text",
                    "text": prompt,
                })]
            }
        };
        let runtime_state = session.runtime_state.clone();
        let active_presentation = session.presentation();
        let active_model = active_presentation.current_model;
        let active_effort = active_presentation.current_effort;
        crate::runtime_turn_timing::record_prompt_sent();
        let turn = session.submit_turn(&prompt, content_blocks, &channel_id);
        await_turn_with_event_queue(turn, event_rx, pending_events, async |event, pending| {
            if reassert_busy_on_reconnect(event, Some(relay), Some(&channel_id), || {
                PresencePatch::usage(latest_usage.clone())
                    .runtime_state(Some(runtime_state.snapshot()))
            }) {
                return true;
            }
            if handle_busy_control_switch_event(
                Some(relay.as_ref()),
                event,
                active_model.as_deref(),
                active_effort.as_deref(),
                pending,
            ) {
                return true;
            }
            if let Some(interrupt_request_id) =
                active_turn_interrupt_request(event, Some(&channel_id))
            {
                interrupter
                    .cancel_questions_with_reason(Some("interrupted"))
                    .await;
                if let Err(err) = interrupter.interrupt_active_turn().await {
                    eprintln!(
                        "{} claude stream interrupt failed: {err}",
                        "⚠".yellow().bold()
                    );
                }
                pending.push_back(
                    agent_instance_connection::AgentInstanceConnectionEvent::SettledTurnInterrupt {
                        request_id: interrupt_request_id,
                        execution_id: None,
                    },
                );
                return true;
            }
            // A card answer goes to the question Claude waits on, and the
            // turn carries on.
            if let Some(reply) = questionnaire_reply(event)
                && interrupter.answer_question(&reply).await
            {
                ack_questionnaire_reply(relay, &reply);
                return true;
            }
            // A Human message that does not @-address this Instance joins the
            // turn instead of cutting it short; if Claude cannot take it now
            // it interrupts, as every message once did.
            if let Some(message) =
                active_turn_steer_message(event, Some(&channel_id), agent, interrupt_history_replay)
            {
                // A question card Claude waits on is superseded by the message.
                interrupter.cancel_questions().await;
                let (input, inbound_images) = crate::prepare_steered_turn_input(
                    &message,
                    agent,
                    Some(relay.as_ref()),
                    &runtime_state,
                )
                .await;
                let steer_blocks = match prompt_content_blocks(
                    &input,
                    message.attachments.as_deref(),
                    inbound_images.as_ref().map(LocalImageFiles::image_paths),
                    ImageBlockShape::Anthropic,
                ) {
                    Ok(blocks) => blocks,
                    Err(err) => {
                        eprintln!(
                            "{} Claude steer content block build failed: {err}; falling back to text-only steer",
                            "⚠".yellow().bold()
                        );
                        vec![serde_json::json!({ "type": "text", "text": input })]
                    }
                };
                if let Some(files) = inbound_images.filter(|files| !files.paths().is_empty()) {
                    steered_image_files.push(files);
                }
                match interrupter.steer_active_turn_blocks(steer_blocks).await {
                    Ok(true) => {
                        ack_inbound_channel_messages(relay, std::slice::from_ref(&message));
                        return true;
                    }
                    Ok(false) => {}
                    Err(err) => eprintln!(
                        "{} claude stream steer failed: {err}; interrupting instead",
                        "⚠".yellow().bold()
                    ),
                }
            }
            if event_requests_active_turn_interrupt_with_replay(
                event,
                Some(&channel_id),
                Some(agent.id.as_str()),
                interrupt_history_replay,
            ) {
                interrupter.cancel_questions().await;
                if let Err(err) = interrupter.interrupt_active_turn().await {
                    eprintln!(
                        "{} claude stream interrupt failed: {err}",
                        "⚠".yellow().bold()
                    );
                }
            }
            false
        })
        .await
    };

    let turn_completed = matches!(&outcome.status, ClaudeTurnStatus::Completed);
    let execution_state = match &outcome.status {
        ClaudeTurnStatus::Completed => "completed",
        ClaudeTurnStatus::Failed => "failed",
        ClaudeTurnStatus::TransportFailed => "unknown",
        ClaudeTurnStatus::Interrupted => "interrupted",
    };
    // This wrapper interrupted the turn because a newer channel message
    // superseded it; that message is the next turn. It closes as cancelled,
    // not failed: the channel gets no "could not complete" notice, and
    // Claude's abort diagnostics are not an error message.
    let turn_interrupted = matches!(&outcome.status, ClaudeTurnStatus::Interrupted);
    session.previous_turn_interrupted |= turn_interrupted;
    session.last_turn_interrupted = turn_interrupted;
    execution.finish_as(execution_state);
    let (body, turn_usage) = match outcome.status {
        ClaudeTurnStatus::Completed if !outcome.answer.trim().is_empty() => {
            (outcome.answer, outcome.usage)
        }
        ClaudeTurnStatus::Completed if allow_empty_completion => (String::new(), outcome.usage),
        ClaudeTurnStatus::Completed => (
            "Claude returned an empty response.".to_string(),
            outcome.usage,
        ),
        // The persistent process died mid-turn; `answer` already carries a
        // human-readable explanation (interrupted / indeterminate). Surface it
        // verbatim — the session resumes from the saved id on the next turn.
        ClaudeTurnStatus::Failed | ClaudeTurnStatus::TransportFailed => {
            (outcome.answer, outcome.usage)
        }
        ClaudeTurnStatus::Interrupted => (String::new(), outcome.usage),
    };
    // The complete reading a usage limit was told from, the newest there is.
    let mut limit_reading = None;
    if turn_interrupted {
        crate::write_current_run_status("turn_interrupted", false, None);
    } else if !turn_completed {
        let detail = if body.trim().is_empty() {
            "Claude stream turn failed".to_string()
        } else {
            body.clone()
        };
        // Told before it is reported: Hub holds only what the limit used up.
        let usage_limit = match outcome.usage_limit {
            Some(limit) => Some(
                crate::runtime_usage_limit::resolve_claude_usage_limit(
                    limit,
                    &session.interrupter(),
                )
                .await,
            ),
            None => None,
        };
        limit_reading = usage_limit.as_ref().and_then(|limit| limit.usage.clone());
        crate::report_turn_failure_with_usage_limit(
            relay.as_ref(),
            Some(&channel_id),
            agent,
            &detail,
            execution_state == "unknown",
            usage_limit,
        );
    } else {
        crate::write_current_run_status("turn_completed", true, None);
    }

    latest_usage = merge_llm_usage(latest_usage, turn_usage);
    // Force a refresh after the turn so presence reflects post-turn windows when available.
    let post_turn = match limit_reading {
        Some(reading) => Some(reading),
        None => session.interrupter().account_usage(true, true, false).await,
    };
    latest_usage = merge_llm_usage(latest_usage, post_turn);

    if turn_completed && !body.trim().is_empty() {
        eprintln!("{body}");
    }
    send_llm_trace_with_source(
        relay,
        &channel_id,
        if turn_completed {
            "turn_completed"
        } else if turn_interrupted {
            "turn_cancelled"
        } else {
            "turn_failed"
        },
        "claude_code",
        agent,
        latest_usage.clone(),
        None,
        if turn_interrupted {
            serde_json::json!({
                "reason": "Interrupted by a newer channel message or model switch",
                "executionState": execution_state,
            })
        } else {
            serde_json::json!({ "text": body, "executionState": execution_state })
        },
    )
    .await;
    // Pick up whatever the turn wrote to the transcript — the goal the
    // evaluator recorded and the reasoning effort the model ran at — then,
    // for the control commands that never reach the evaluator, the ack text
    // of this goal turn.
    let mut goal_changed = session.poll_transcript();
    if matches!(goal_command, Some(GoalCommand::Clear)) && turn_completed {
        if claude_goal_status_from_result_text(&body).is_some_and(|goal| {
            goal.status
                .as_deref()
                .is_some_and(|status| status.eq_ignore_ascii_case("cleared"))
                || goal_status_represents_absence(&goal)
        }) {
            session.goals_mut().clear();
            goal_changed = true;
        }
    } else if matches!(goal_command, Some(GoalCommand::Get))
        && let Some(goal) = claude_goal_status_from_result_text(&body)
    {
        if goal_status_represents_absence(&goal) {
            session.goals_mut().clear();
        } else {
            session.goals_mut().apply(goal);
        }
        goal_changed = true;
    }
    if goal_changed {
        crate::publish_bound_goal_state(session.goals().current());
        send_llm_trace_with_source(
            relay,
            &channel_id,
            "goal_updated",
            "claude_code",
            agent,
            latest_usage.clone(),
            None,
            serde_json::json!({ "claudeGoal": session.goals().current() }),
        )
        .await;
    }
    // Report `idle` (not `online`) at turn end, which is also what the presence
    // heartbeat reports between turns — the two must not disagree.
    //
    // This used to cite a hub-side `flushBusyAgentBacklog` that released queued
    // channel messages on the busy->idle edge. No such function exists anywhere
    // in the repo any more, and nothing in the hub keys delivery off that edge,
    // so that rationale is gone rather than merely renamed.
    // Background tasks the turn left running are still waited on
    // (docs/design/agent-status.md); without them the report omits the state.
    send_presence(
        relay,
        Some("idle"),
        PresencePatch::presentation(session.presentation().snapshot(latest_usage))
            .goal(session.goals().current().cloned())
            .runtime_state(session.runtime_state.waiting_snapshot()),
    );
    turn_completed
}

/// Whether caller-provided image files can back this turn's image blocks.
/// Content blocks pair the turn's image attachments with the paths by
/// position, so the paths must be exactly this turn's images, one per image
/// attachment, and still on disk. Anything else (a stale list, a file removed
/// since it was written) is re-materialized from the attachments instead of
/// silently dropping every image.
pub(crate) fn claude_turn_image_paths_usable(
    attachments: Option<&[protocol::ChannelAttachment]>,
    paths: &[PathBuf],
) -> bool {
    let images = attachments
        .unwrap_or_default()
        .iter()
        .filter(|attachment| attachment.kind == "image")
        .count();
    images == paths.len() && paths.iter().all(|path| path.is_file())
}

pub(crate) fn claude_resume_session_path(key: &str) -> PathBuf {
    resume_session_path("claude-resume", key)
}

/// Where a Claude resume session transcript was found relative to the working
/// directory we are about to launch in.
pub(crate) enum ResumeSessionLocation {
    /// A transcript for the session exists and its recorded cwd matches ours.
    InCwd,
    /// A transcript exists but under a *different* working directory.
    Elsewhere(String),
    /// No transcript for this session id exists anywhere in the store.
    Missing,
}

/// Normalize a path string for cross-platform comparison: unify separators and
/// drop a trailing slash. (Claude records cwd as the literal launch path.)
pub(crate) fn normalize_cwd_for_compare(path: &str) -> String {
    path.trim()
        .replace('\\', "/")
        .trim_end_matches('/')
        .to_string()
}

/// Read the `cwd` recorded inside a Claude transcript file. The first few lines
/// may be queue-operation markers without a cwd, so scan a bounded prefix.
pub(crate) fn claude_transcript_cwd(path: &Path) -> Option<String> {
    let file = std::fs::File::open(path).ok()?;
    let reader = std::io::BufReader::new(file);
    for line in std::io::BufRead::lines(reader)
        .map_while(Result::ok)
        .take(200)
    {
        if !line.contains("\"cwd\"") {
            continue;
        }
        if let Ok(value) = serde_json::from_str::<Value>(&line)
            && let Some(cwd) = value.get("cwd").and_then(Value::as_str)
        {
            let cwd = cwd.trim();
            if !cwd.is_empty() {
                return Some(cwd.to_string());
            }
        }
    }
    None
}

/// Whether a child exit status reports death by signal (an external kill)
/// rather than a normal exit. Windows has no signal exits, so only Unix can
/// report true; crash exit codes still take the normal recovery path.
pub(crate) fn exit_status_signal_terminated(status: std::process::ExitStatus) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::process::ExitStatusExt;
        status.signal().is_some()
    }
    #[cfg(not(unix))]
    {
        let _ = status;
        false
    }
}

/// Decide whether a Claude `--resume` session id belongs to `cwd`. Claude looks
/// up `--resume <id>` in the transcript store keyed by the *current* working
/// directory; resuming an id whose transcript lives under another cwd silently
/// drags in an unrelated conversation (or fails to find it). We verify ownership
/// by locating `<id>.jsonl` under the projects store and comparing its recorded
/// cwd to ours.
pub(crate) fn locate_claude_resume_session(resume_id: &str, cwd: &Path) -> ResumeSessionLocation {
    let Some(root) = config::claude_projects_dir() else {
        return ResumeSessionLocation::Missing;
    };
    let file_name = format!("{resume_id}.jsonl");
    let Ok(entries) = std::fs::read_dir(&root) else {
        return ResumeSessionLocation::Missing;
    };
    let want = normalize_cwd_for_compare(&cwd.to_string_lossy());
    let mut found_elsewhere: Option<String> = None;
    for entry in entries.flatten() {
        let candidate = entry.path().join(&file_name);
        if !candidate.is_file() {
            continue;
        }
        match claude_transcript_cwd(&candidate) {
            Some(session_cwd) => {
                if normalize_cwd_for_compare(&session_cwd).eq_ignore_ascii_case(&want) {
                    return ResumeSessionLocation::InCwd;
                }
                found_elsewhere = Some(session_cwd);
            }
            // No cwd field recorded yet — fall back to the project dir as the hint.
            None => found_elsewhere = Some(entry.path().display().to_string()),
        }
    }
    match found_elsewhere {
        Some(other) => ResumeSessionLocation::Elsewhere(other),
        None => ResumeSessionLocation::Missing,
    }
}

/// How to continue once a reborn is refused: a new Instance, in the tag syntax
/// that replaced the retired `:new` / `:once` launch suffixes.
const CLAUDE_REBORN_NEW_INSTANCE_HINT: &str = "Start a new Instance instead, for example \
     `@claude repo:<owner/repo>` or `@claude pwd:\"<registered directory>\"`.";

/// Why a Claude reborn cannot resume `resume_id` from `cwd`, or `None` when the
/// session's transcript was recorded in exactly this directory. Claude resolves
/// `--resume` per cwd, so a session recorded elsewhere would splice in an
/// unrelated conversation (or none). The daemon asks this before it spawns and
/// the stream session asks it again before `--resume`; neither loosens it.
pub(crate) fn claude_reborn_resume_refusal(resume_id: &str, cwd: &Path) -> Option<String> {
    match locate_claude_resume_session(resume_id, cwd) {
        ResumeSessionLocation::InCwd => None,
        ResumeSessionLocation::Elsewhere(other) => {
            // A pooled checkout is only this Instance's while its slot still
            // binds the session; once the pool gives it to another session
            // (or evicts it) the conversation has nowhere left to resume.
            let cause = if crate::repo_pool::default_repo_pools_root()
                .is_ok_and(|root| Path::new(&other).starts_with(root))
            {
                "That repository-pool checkout was reclaimed for another session, so the \
                 conversation has nowhere left to resume."
            } else {
                "Its working directory has since changed."
            };
            Some(format!(
                "Refusing to reborn: this Instance's conversation (Claude session {resume_id}) \
                 was recorded in {other}, but it would now start in {}. {cause} Resuming here \
                 would splice in an unrelated conversation. {CLAUDE_REBORN_NEW_INSTANCE_HINT}",
                cwd.display()
            ))
        }
        ResumeSessionLocation::Missing => Some(format!(
            "Refusing to reborn: no Claude transcript for session {resume_id} exists under the \
             projects store for {}. {CLAUDE_REBORN_NEW_INSTANCE_HINT}",
            cwd.display()
        )),
    }
}

/// Remove the persisted resume id when it still names `session_id`, so a later
/// `:reborn` cannot resume a retired session. A different id on disk belongs to
/// a newer session and stays.
pub(crate) fn clear_claude_resume_session_id(key: Option<&str>, session_id: Option<&str>) {
    let Some(session_id) = session_id else {
        return;
    };
    if load_claude_resume_session_id(key).as_deref() != Some(session_id) {
        return;
    }
    if let Some(key) = key.map(str::trim).filter(|value| !value.is_empty()) {
        let _ = std::fs::remove_file(claude_resume_session_path(key));
    }
}

pub(crate) fn load_claude_resume_session_id(key: Option<&str>) -> Option<String> {
    crate::load_resume_session_id("claude-resume", key)
}

pub(crate) fn save_claude_resume_session_id(
    key: Option<&str>,
    session_id: Option<&str>,
) -> error::Result<()> {
    crate::save_resume_session_id("claude-resume", "Claude", key, session_id)
}

/// The reasoning effort in force at launch, if anything pinned one.
///
/// Claude never reports its live effort back: `system/init` has no effort
/// field and `apply_flag_settings` answers with a bare `success`, so what this
/// runtime itself pinned is the only effort it can honestly report. `None`
/// means the account/model default is in force and no chip is shown, rather
/// than a guessed vendor default.
///
/// `CLAUDE_CODE_EFFORT_LEVEL` is read first because the CLI says it outranks
/// the flag ("CLAUDE_CODE_EFFORT_LEVEL overrides effort for this session").
pub(crate) fn claude_initial_effort_from_args(cmd_args: &[String]) -> Option<String> {
    if let Some(effort) = xmatrix_cli_core::run_env::var("CLAUDE_CODE_EFFORT_LEVEL")
        .ok()
        .as_deref()
        .and_then(clean_run_effort)
    {
        return Some(effort);
    }
    let mut iter = cmd_args.iter();
    while let Some(arg) = iter.next() {
        if arg == "--effort" {
            return iter.next().map(String::as_str).and_then(clean_run_effort);
        }
        if let Some(value) = arg.strip_prefix("--effort=") {
            return clean_run_effort(value);
        }
    }
    None
}

/// The launcher's own args may already pin a model (`--model sonnet` /
/// `--model=sonnet`); use it to seed the reported model before the first
/// stream event reveals the resolved id.
pub(crate) fn claude_initial_model_from_args(cmd_args: &[String]) -> Option<String> {
    let mut iter = cmd_args.iter();
    while let Some(arg) = iter.next() {
        if arg == "--model" {
            return iter.next().map(String::as_str).and_then(clean_run_model);
        }
        if let Some(value) = arg.strip_prefix("--model=") {
            return clean_run_model(value);
        }
    }
    None
}

/// One line of stream-json stdin asking the live process to change its
/// reasoning effort. `apply_flag_settings` is the only runtime control Claude
/// exposes for effort (2.1.273, verified against a live stream-json session).
///
/// Unlike `set_model` it is **not** a validator: an unrecognized level is
/// answered `success` just like a real one, so the catalog check in
/// `ClaudeStreamSession::select_effort` is the only thing standing between a
/// typo and a silently ignored switch.
pub(crate) fn claude_apply_effort_control_request(request_id: &str, effort: &str) -> Value {
    serde_json::json!({
        "type": "control_request",
        "request_id": request_id,
        "request": {
            "subtype": "apply_flag_settings",
            "settings": { "effortLevel": effort },
        },
    })
}

/// One line of stream-json stdin asking the live process to switch models.
/// Claude validates the value itself and answers with a `control_response`
/// keyed by `request_id`.
pub(crate) fn claude_set_model_control_request(request_id: &str, model: &str) -> Value {
    serde_json::json!({
        "type": "control_request",
        "request_id": request_id,
        "request": { "subtype": "set_model", "model": model },
    })
}

pub(crate) fn claude_interrupt_control_request(request_id: &str) -> Value {
    serde_json::json!({
        "type": "control_request",
        "request_id": request_id,
        "request": {
            "subtype": "interrupt",
        },
    })
}

/// Side-effect-free watchdog liveness probe. Unsupported subtypes still get an
/// immediate error response from a healthy Claude event loop.
pub(crate) fn claude_liveness_probe_control_request(request_id: &str) -> Value {
    serde_json::json!({
        "type": "control_request",
        "request_id": request_id,
        "request": {
            "subtype": "status",
        },
    })
}

/// A `can_use_tool` request: with `--dangerously-skip-permissions` Claude asks
/// only for tools that need a person (AskUserQuestion), and an
/// AskUserQuestion is parked for its card. In full access every other tool is
/// allowed as is, so the permission prompt tool changes nothing else. In
/// `ask` Claude runs without that flag and asks before each tool that needs
/// permission: the request is parked for a permission card, except a plain
/// `xmatrix` command, which is how the Agent speaks in its Channel.
pub(crate) enum ClaudeToolPermission {
    Ask {
        request_id: String,
        tool_use_id: String,
        input: Value,
    },
    Permit {
        request_id: String,
        tool_use_id: String,
        /// What it wants to do, for the card.
        what: String,
        input: Value,
    },
    Allow(Value),
}

/// `approves`: the launch's access grant answers permission requests with allow.
pub(crate) fn claude_tool_permission(
    value: &Value,
    approves: bool,
) -> Option<ClaudeToolPermission> {
    if value.get("type").and_then(Value::as_str) != Some("control_request")
        || value.pointer("/request/subtype").and_then(Value::as_str) != Some("can_use_tool")
    {
        return None;
    }
    let request_id = value.get("request_id").and_then(Value::as_str)?.to_string();
    let request = value.get("request")?;
    let input = request.get("input").cloned().unwrap_or(Value::Null);
    if request.get("tool_name").and_then(Value::as_str) == Some("AskUserQuestion") {
        let tool_use_id = request
            .get("tool_use_id")
            .and_then(Value::as_str)
            .unwrap_or(&request_id)
            .to_string();
        return Some(ClaudeToolPermission::Ask {
            request_id,
            tool_use_id,
            input,
        });
    }
    let tool = request
        .get("tool_name")
        .and_then(Value::as_str)
        .unwrap_or("tool");
    let command = (tool == "Bash")
        .then(|| input.get("command").and_then(Value::as_str))
        .flatten();
    if approves || command.is_some_and(crate::runtime_harness_questions::is_plain_xmatrix_command) {
        return Some(ClaudeToolPermission::Allow(claude_permission_response(
            &request_id,
            Ok(input),
        )));
    }
    let what = match command {
        Some(command) => format!("Run: {command}"),
        None => format!(
            "{tool}: {}",
            ["file_path", "path", "url", "pattern", "query"]
                .iter()
                .find_map(|field| input.get(field).and_then(Value::as_str))
                .map(str::to_string)
                .unwrap_or_else(|| input.to_string())
        ),
    };
    Some(ClaudeToolPermission::Permit {
        tool_use_id: request
            .get("tool_use_id")
            .and_then(Value::as_str)
            .unwrap_or(&request_id)
            .to_string(),
        request_id,
        what,
        input,
    })
}

/// The answer to a `can_use_tool` request: run with `input`, or refuse with
/// a message the model reads.
pub(crate) fn claude_permission_response(request_id: &str, decision: Result<Value, &str>) -> Value {
    let decision = match decision {
        Ok(input) => serde_json::json!({ "behavior": "allow", "updatedInput": input }),
        Err(message) => serde_json::json!({ "behavior": "deny", "message": message }),
    };
    serde_json::json!({
        "type": "control_response",
        "response": { "subtype": "success", "request_id": request_id, "response": decision },
    })
}

/// The request a `control_cancel_request` withdraws (Claude gave up waiting).
pub(crate) fn claude_cancelled_control_request(value: &Value) -> Option<&str> {
    (value.get("type").and_then(Value::as_str) == Some("control_cancel_request"))
        .then(|| value.get("request_id").and_then(Value::as_str))
        .flatten()
}

/// The answer to a `control_request` the CLI sends *us* on stdout, matching
/// what the official Agent SDK sends when the host registered no handler
/// (`@anthropic-ai/claude-agent-sdk` 0.3.281). Unanswered, such a request
/// parks the turn: the CLI keeps answering the liveness probe, so the
/// watchdog never recovers it.
///
/// - `elicitation` (an MCP server asking for input) is declined.
/// - `request_user_dialog` is left unanswered: the protocol forbids answering
///   a dialog kind the host never declared, and the CLI cancels it itself.
/// - Anything else gets the SDK's `Unsupported control request subtype` error.
pub(crate) fn claude_inbound_control_response(value: &Value) -> Option<Value> {
    if value.get("type").and_then(Value::as_str) != Some("control_request") {
        return None;
    }
    let request_id = value.get("request_id").and_then(Value::as_str)?;
    let subtype = value
        .get("request")
        .and_then(|request| request.get("subtype"))
        .and_then(Value::as_str)
        .unwrap_or_default();
    let response = match subtype {
        "request_user_dialog" => return None,
        "elicitation" => serde_json::json!({
            "subtype": "success",
            "request_id": request_id,
            "response": { "action": "decline" },
        }),
        _ => serde_json::json!({
            "subtype": "error",
            "request_id": request_id,
            "error": format!("Unsupported control request subtype: {subtype}"),
        }),
    };
    Some(serde_json::json!({ "type": "control_response", "response": response }))
}

/// Whether a `result` closes a turn the CLI started by itself rather than one
/// we submitted: Claude stamps `origin` (e.g. `{"kind":"task-notification"}`
/// when a background task finished) only on those (2.1.280, observed).
pub(crate) fn claude_result_is_cli_originated(result: &Value) -> bool {
    result
        .pointer("/origin/kind")
        .and_then(Value::as_str)
        .is_some_and(|kind| kind != "human")
}

/// Parses a stdout `control_response` line into its request id and outcome.
pub(crate) fn claude_control_response_outcome(
    value: &Value,
) -> Option<(String, Result<(), String>)> {
    if value.get("type").and_then(Value::as_str) != Some("control_response") {
        return None;
    }
    let response = value.get("response")?;
    let request_id = response
        .get("request_id")
        .and_then(Value::as_str)?
        .to_string();
    let outcome = match response.get("subtype").and_then(Value::as_str) {
        Some("success") => Ok(()),
        _ => Err(response
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("Claude rejected the control request")
            .to_string()),
    };
    Some((request_id, outcome))
}

#[cfg(test)]
mod permission_tests {
    use super::*;

    fn request(tool: &str, input: Value) -> Value {
        serde_json::json!({ "type": "control_request", "request_id": "r1",
            "request": { "subtype": "can_use_tool", "tool_name": tool, "tool_use_id": "t1", "input": input } })
    }

    #[test]
    fn ask_access_parks_a_tool_for_its_permission_card_and_full_access_allows_it() {
        let bash = request("Bash", serde_json::json!({ "command": "rm -rf build" }));
        // Full access: the grant answers for the person.
        assert!(matches!(
            claude_tool_permission(&bash, true),
            Some(ClaudeToolPermission::Allow(_))
        ));
        // Ask: a person answers, shown what would run.
        let Some(ClaudeToolPermission::Permit {
            request_id,
            tool_use_id,
            what,
            input,
        }) = claude_tool_permission(&bash, false)
        else {
            panic!("a tool that needs permission is parked for its card");
        };
        assert_eq!(
            (request_id.as_str(), tool_use_id.as_str(), what.as_str()),
            ("r1", "t1", "Run: rm -rf build")
        );
        assert_eq!(input["command"], "rm -rf build");
        let edit = request(
            "Edit",
            serde_json::json!({ "file_path": "/etc/hosts", "old_string": "a" }),
        );
        assert!(matches!(claude_tool_permission(&edit, false),
            Some(ClaudeToolPermission::Permit { what, .. }) if what == "Edit: /etc/hosts"));
        // The Agent's own Channel commands are not asked about; a question for
        // its person is a question in either mode.
        let send = request(
            "Bash",
            serde_json::json!({ "command": "xmatrix send c --file /tmp/r.md" }),
        );
        assert!(matches!(
            claude_tool_permission(&send, false),
            Some(ClaudeToolPermission::Allow(_))
        ));
        let question = request("AskUserQuestion", serde_json::json!({ "questions": [] }));
        for approves in [true, false] {
            assert!(matches!(
                claude_tool_permission(&question, approves),
                Some(ClaudeToolPermission::Ask { .. })
            ));
        }
    }
}
