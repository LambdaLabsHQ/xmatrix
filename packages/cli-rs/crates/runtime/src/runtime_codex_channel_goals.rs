/// How long a steer waits for Codex to accept it before the message interrupts.
const CODEX_STEER_RESPONSE_TIMEOUT_SECS: u64 = 10;

async fn quiesce_codex_interrupt<F: Future>(
    interrupter: &CodexAppInterrupter,
    turn: std::pin::Pin<&mut F>,
    timeout_secs: u64,
    phase: &str,
) -> Result<(), String> {
    match interrupter.begin_graceful_interrupt().await {
        Ok(Some(waiter)) => {
            let quiesce = async {
                tokio::select! {
                    _ = turn => Ok(()),
                    result = waiter.wait() => result,
                }
            };
            match tokio::time::timeout(Duration::from_secs(timeout_secs), quiesce).await {
                Ok(Ok(())) => Ok(()),
                Ok(Err(err)) => {
                    eprintln!(
                        "{} Codex turn interrupt was rejected ({phase}): {err}",
                        "⚠".yellow().bold()
                    );
                    Err(err.to_string())
                }
                Err(_) => {
                    eprintln!(
                        "{} Codex turn did not quiesce within {timeout_secs}s ({phase})",
                        "⚠".yellow().bold()
                    );
                    Err(format!("Codex turn did not quiesce within {timeout_secs}s"))
                }
            }
        }
        Ok(None) => Ok(()),
        Err(err) => {
            eprintln!(
                "{} Could not interrupt Codex turn ({phase}): {err}",
                "⚠".yellow().bold()
            );
            Err(err.to_string())
        }
    }
}

async fn submit_codex_turn_interruptible(
    app: &mut CodexAppSession,
    event_rx: &mut mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
    request: CodexTurnRequest<'_>,
) -> InterruptibleCodexTurn {
    let CodexTurnRequest {
        model,
        models,
        agent,
        trace_relay,
        trace_channel_id,
        interrupt_history_replay,
        runtime_state,
        ..
    } = request;
    let interrupter = app.interrupter();
    let turn = app.submit_turn(request);
    tokio::pin!(turn);
    let mut live_sync_tick = trace_channel_id.map(|_| {
        crate::runtime_live_sync::live_sync_interval(
            crate::runtime_live_sync::LIVE_SYNC_CHECK_INTERVAL,
        )
    });

    loop {
        tokio::select! {
            biased;
            result = &mut turn => {
                return InterruptibleCodexTurn::Completed(result);
            }
            _ = async {
                if let Some(interval) = live_sync_tick.as_mut() {
                    interval.tick().await;
                }
            }, if live_sync_tick.is_some() => {
                if let Some(channel_id) = trace_channel_id
                    && !interrupter.has_parked_questions()
                    && let Some(nudge) = crate::runtime_live_output::take_live_sync_nudge(channel_id)
                {
                    let _ = interrupter.begin_steer(&nudge).await;
                }
            }
            event = event_rx.recv() => {
                let Some(event) = event else {
                    return InterruptibleCodexTurn::EventStreamClosed;
                };
                match event {
                    agent_instance_connection::AgentInstanceConnectionEvent::Server(protocol::AgentInstanceServerMessage::ShutdownRequested { reason }) => {
                        let reason = reason.unwrap_or_else(|| "stopped from xMatrix".to_string());
                        let _ = quiesce_codex_interrupt(
                            &interrupter,
                            turn.as_mut(),
                            CODEX_SHUTDOWN_INTERRUPT_GRACE_SECS,
                            "before shutdown",
                        )
                        .await;
                        return InterruptibleCodexTurn::Shutdown(reason);
                    }
                    agent_instance_connection::AgentInstanceConnectionEvent::Disconnected { reason } => {
                        pending_events.push_back(agent_instance_connection::AgentInstanceConnectionEvent::Disconnected { reason });
                    }
                    agent_instance_connection::AgentInstanceConnectionEvent::Reconnected { agent: next_agent, .. } => {
                        if let (Some(relay), Some(channel_id)) = (trace_relay, trace_channel_id) {
                            send_agent_reconnected_lifecycle(relay, channel_id, &next_agent);
                            send_presence(
                                relay,
                                Some("busy"),
                                PresencePatch::presentation(model_catalog_presentation(
                                    model.map(str::to_string),
                                    models.to_vec(),
                                    None,
                                    None,
                                ))
                                .goal(None)
                                .runtime_state(
                                    runtime_state.map(AgentRuntimeStateTracker::snapshot),
                                ),
                            );
                        }
                        // This reconnect has been fully handled at the active-turn
                        // boundary. Replaying it after the turn would emit a second,
                        // stale idle snapshot for the same transport event.
                    }
                    other => {
                        if handle_busy_control_switch_event(
                            trace_relay.map(|relay| relay.as_ref()),
                            &other,
                            model,
                            None,
                            pending_events,
                        ) {
                            continue;
                        }
                        if let Some(interrupt_request_id) =
                            active_turn_interrupt_request(&other, trace_channel_id)
                        {
                            interrupter
                                .cancel_questions_with_reason(Some("interrupted"))
                                .await;
                            match quiesce_codex_interrupt(&interrupter, turn.as_mut(), 12, "turn interrupt").await {
                                Ok(()) => {
                                    pending_events.push_back(
                                        agent_instance_connection::AgentInstanceConnectionEvent::SettledTurnInterrupt {
                                            request_id: interrupt_request_id,
                                            execution_id: None,
                                        },
                                    );
                                }
                                Err(err) => {
                                    if let Some(relay) = trace_relay {
                                        let _ = relay.send_message(
                                            protocol::AgentInstanceClientMessage::AgentTurnInterruptResult {
                                                request_id: interrupt_request_id,
                                                outcome: "error".to_string(),
                                                execution_id: None,
                                                error: Some(err),
                                            },
                                        );
                                    }
                                }
                            }
                            return InterruptibleCodexTurn::Interrupted;
                        }
                        // A card answer goes to the question Codex waits on,
                        // and the turn carries on.
                        if let Some(reply) = crate::runtime_harness_questions::questionnaire_reply(&other)
                            && interrupter.answer_question(&reply).await
                        {
                            if let Some(relay) = trace_relay {
                                crate::runtime_harness_questions::ack_questionnaire_reply(relay, &reply);
                            }
                            continue;
                        }
                        // A Human message that does not @-address this Instance
                        // joins the turn. Only Codex accepting the steer means it
                        // has the message; otherwise it interrupts as before.
                        if let Some(message) = active_turn_steer_message(
                            &other,
                            trace_channel_id,
                            agent,
                            interrupt_history_replay,
                        ) {
                            interrupter.cancel_questions().await;
                            let instruction = runtime_state.and_then(|state| {
                                inbound_execution_sources(std::slice::from_ref(&message))
                                    .into_iter()
                                    .next()
                                    .and_then(|source| state.join_message_turn_source(source).0)
                            });
                            let edited_spec = message
                                .entity_version
                                .filter(|&version| version > 1)
                                .map(|version| (message.message_id.as_str(), version));
                            let input = steered_turn_input(
                                &message.prompt_text(agent, None),
                                instruction.as_deref(),
                                edited_spec,
                            );
                            let accepted = match interrupter.begin_steer(&input).await {
                                Ok(Some(mut accepted)) => {
                                    tokio::select! {
                                        biased;
                                        answer = tokio::time::timeout(
                                            Duration::from_secs(CODEX_STEER_RESPONSE_TIMEOUT_SECS),
                                            &mut accepted,
                                        ) => matches!(answer, Ok(Ok(Ok(())))),
                                        // The turn ended first. Codex can accept the steer
                                        // in the same read that ends the turn: then the
                                        // message is already in this turn. Otherwise it is
                                        // the next one.
                                        result = &mut turn => {
                                            if matches!(accepted.try_recv(), Ok(Ok(()))) {
                                                if let Some(relay) = trace_relay {
                                                    ack_inbound_channel_messages(relay, std::slice::from_ref(&message));
                                                }
                                            } else {
                                                pending_events.push_back(other);
                                            }
                                            return InterruptibleCodexTurn::Completed(result);
                                        }
                                    }
                                }
                                Ok(None) => false,
                                Err(err) => {
                                    eprintln!("{} codex steer failed: {err}; interrupting instead", "⚠".yellow().bold());
                                    false
                                }
                            };
                            if accepted {
                                if let Some(channel_id) = trace_channel_id {
                                    crate::runtime_live_output::note_external_steer(channel_id);
                                }
                                if let Some(relay) = trace_relay {
                                    ack_inbound_channel_messages(relay, std::slice::from_ref(&message));
                                }
                                continue;
                            }
                        }
                        if event_requests_active_turn_interrupt_with_replay(
                            &other,
                            trace_channel_id,
                            Some(agent.id.as_str()),
                            interrupt_history_replay,
                        ) {
                            interrupter.cancel_questions().await;
                            if let Err(err) = interrupter.interrupt_active_turn().await {
                                eprintln!("{} codex app-server interrupt failed: {err}", "⚠".yellow().bold());
                            }
                            pending_events.push_back(other);
                            return InterruptibleCodexTurn::Interrupted;
                        }
                        pending_events.push_back(other);
                    }
                }
            }
        }
    }
}

fn runtime_accepts_channel_delivery(bound_channel_id: Option<&str>, channel_id: &str) -> bool {
    let accepted = bound_channel_id.is_none_or(|bound| bound == channel_id);
    if !accepted {
        eprintln!(
            "{} Ignoring xMatrix delivery for channel {channel_id}; this runtime is bound to {}",
            "⚠".yellow().bold(),
            bound_channel_id.unwrap_or_default()
        );
    }
    accepted
}

/// Whether a delivery should cancel the turn that is running right now.
///
/// Hub decides, for live delivery (`interrupt_requested`) and catch-up replay
/// alike, so the same message means the same thing whichever hop carried it:
/// steering cancels, an ordinary Agent peer reply queues behind the active
/// turn, and a stop or switch the Hub already carried out is context. A replay
/// from a Hub that predates its verdict falls back to the older host rule
/// (replay interrupts unless an Agent wrote it).
///
/// This instance's own messages never interrupt it: they are filtered out of
/// live delivery but kept in replay as context, and an instance reconnecting
/// mid-turn must not cancel the turn that produced its own `xmatrix send`.
///
/// A live model/effort switch steers just as hard and cancels the turn too. It
/// does not arrive as a channel message: the hub delivers a control command as
/// `context` and dispatches the switch on its own `agent_*_switch_requested`
/// frame. The cancelled turn hands control back to the run loop, which applies
/// the switch and resumes the cancelled work on the new selection.
#[cfg(test)]
fn event_requests_active_turn_interrupt(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
    bound_channel_id: Option<&str>,
    own_identity_id: Option<&str>,
) -> bool {
    event_requests_active_turn_interrupt_with_replay(event, bound_channel_id, own_identity_id, true)
}

fn event_requests_active_turn_interrupt_with_replay(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
    bound_channel_id: Option<&str>,
    own_identity_id: Option<&str>,
    interrupt_history_replay: bool,
) -> bool {
    // A message Hub lets join the turn does not cancel it, whoever wrote it: a
    // runtime that cannot join it, or whose join failed, holds it for the next
    // turn. Only an @-address to this Instance (or a switch) cancels.
    !event_steer_allowed(event, interrupt_history_replay)
        && event_reaches_active_turn_with_replay(
            event,
            bound_channel_id,
            own_identity_id,
            interrupt_history_replay,
        )
}

/// Whether a delivery is work for the turn running here at all: a switch, the
/// co-written page's own request, or a channel message Hub marked as reaching
/// the turn that this instance did not write.
fn event_reaches_active_turn_with_replay(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
    bound_channel_id: Option<&str>,
    own_identity_id: Option<&str>,
    interrupt_history_replay: bool,
) -> bool {
    let (message, replayed, hub_verdict) = match event {
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::AgentModelSwitchRequested { .. }
            | protocol::AgentInstanceServerMessage::AgentEffortSwitchRequested { .. },
        ) => return true,
        // The page this conversation co-writes asks again, or someone edited what the Agent was
        // writing: the turn still running stops there. What became of words it wrote into a page
        // from the conversation waits for the turn to end.
        // Only a turn answering the page stops: the page's request is context to any other work,
        // which it would otherwise cut short every few seconds while people type. It waits for
        // that turn to end.
        agent_instance_connection::AgentInstanceConnectionEvent::PageCoWrite(request) => {
            return !matches!(request, xmatrix_cli_core::page_co_write::PageCoWriteEvent::Outcome { .. })
                && bound_channel_id.is_none_or(|bound| bound == request.channel_id())
                && crate::runtime_page_co_write::answering(request.channel_id());
        }
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived {
                message,
                interrupt_requested: Some(true),
                ..
            },
        ) => (message, false, None),
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelHistoryReplay {
                message,
                interrupt_requested,
                ..
            },
        ) if interrupt_history_replay => (message, true, *interrupt_requested),
        _ => return false,
    };
    event_reaches_active_turn(message, replayed, hub_verdict, bound_channel_id, own_identity_id)
}

/// Whether Hub lets this delivery join the running turn instead of cancelling it.
fn event_steer_allowed(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
    interrupt_history_replay: bool,
) -> bool {
    match event {
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived {
                steer_allowed: Some(true),
                interrupt_requested: Some(true),
                ..
            },
        ) => true,
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelHistoryReplay {
                steer_allowed: Some(true),
                ..
            },
        ) => interrupt_history_replay,
        _ => false,
    }
}

/// Whether a channel delivery is work for the turn running here at all: in its
/// Channel, not this instance's own, and Hub's verdict says it reaches the turn.
fn event_reaches_active_turn(
    message: &protocol::ChannelMessage,
    replayed: bool,
    hub_verdict: Option<bool>,
    bound_channel_id: Option<&str>,
    own_identity_id: Option<&str>,
) -> bool {
    if bound_channel_id.is_some_and(|bound| bound != message.channel_id) {
        return false;
    }
    let actor = message.edited_by.as_ref().unwrap_or(&message.from);
    let authored_here = actor.kind == "agent"
        && own_identity_id
            .is_some_and(|identity| actor.identity_id.as_deref() == Some(identity));
    if authored_here {
        return false;
    }
    // Hub decides catch-up exactly as it decides live delivery. Only a Hub
    // that predates that verdict leaves it to this host's older rule.
    hub_verdict.unwrap_or(!(replayed && actor.kind == "agent"))
}

/// The message a delivery may join to the running turn instead of cancelling
/// it: Hub allowed it (`steer_allowed`, any message that does not @-address
/// this Instance, whoever wrote it) and it reaches the turn. A slash command
/// keeps its own turn. `None` leaves the delivery to the interrupt rule.
fn active_turn_steer_message(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
    bound_channel_id: Option<&str>,
    agent: &protocol::SerializedAgent,
    interrupt_history_replay: bool,
) -> Option<InboundChannelMessage> {
    if !event_steer_allowed(event, interrupt_history_replay)
        || !event_reaches_active_turn_with_replay(
            event,
            bound_channel_id,
            Some(agent.id.as_str()),
            interrupt_history_replay,
        )
    {
        return None;
    }
    let message = inbound_channel_message_from_event(event.clone()).ok()?;
    (!is_instance_slash_passthrough_message(&message, agent)).then_some(message)
}

/// What the harness reads for a message joined to its running turn.
fn steered_turn_input(
    message_text: &str,
    final_reply_instruction: Option<&str>,
    edited_spec: Option<(&str, u64)>,
) -> String {
    let mut input = if let Some((message_id, version)) = edited_spec {
        format!(
            "[xMatrix edit v{version}] Block {message_id} changed while you were working. Use the edit to understand what the author changed or asked. Reconcile `{message_id}` in place via `patch:`, minimally update or supersede-fold only downstream blocks affected by this change (leave unaffected blocks untouched; do not insert mid-doc prose above later blocks), and put genuinely new progression at the tail via `append`.\n\n{message_text}"
        )
    } else {
        format!(
            "[xMatrix] This message arrived while you were working. It joins your current turn and did not interrupt it. If a person asked a question or changed direction, reflect it in the Channel document via `⟦doc …⟧` (`patch:self` / `edit:self` or the relevant `#seq`; `⟦status⟧` is cursor-only) and adjust your work accordingly.\n\n{message_text}"
        )
    };
    if let Some(instruction) = final_reply_instruction {
        input.push_str("\n\n");
        input.push_str(instruction);
    }
    input
}

/// Bind a steered message onto the running execution, materialize its inbound
/// attachments when present, and format the steered prompt text. Returns the
/// formatted prompt, any materialized images, and `Some(message_id)` only when
/// this steer newly appended `message_id` to the execution's source list (so
/// rollback never unjoins an already-bound source).
async fn prepare_steered_turn_input(
    message: &InboundChannelMessage,
    agent: &protocol::SerializedAgent,
    relay: Option<&agent_instance_connection::AgentInstanceConnectionClient>,
    runtime_state: &AgentRuntimeStateTracker,
) -> (String, Option<LocalImageFiles>, Option<String>) {
    let (instruction, newly_joined_source_id) = inbound_execution_sources(std::slice::from_ref(message))
        .into_iter()
        .next()
        .map(|source| {
            let msg_id = source.message_id.clone();
            let (instruction, added) = runtime_state.join_message_turn_source(source);
            (instruction, added.then_some(msg_id))
        })
        .unwrap_or((None, None));
    let inbound_images = if message
        .attachments
        .as_deref()
        .is_some_and(|items| !items.is_empty())
        && let Some(relay) = relay
    {
        Some(materialize_inbound_image_files(message.attachments.as_deref(), relay).await)
    } else {
        None
    };
    let edited_spec = message
        .entity_version
        .filter(|&version| version > 1)
        .map(|version| (message.message_id.as_str(), version));
    let input = steered_turn_input(
        &message.prompt_text(agent, inbound_images.as_ref()),
        instruction.as_deref(),
        edited_spec,
    );
    (input, inbound_images, newly_joined_source_id)
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum GoalCommand {
    Set {
        objective: String,
    },
    Replace {
        objective: String,
    },
    Clear,
    Get,
    Resume,
    /// Codex, Grok Build, and ZCode expose pause; Claude maps it to status.
    Pause,
}

/// Parses a verbatim `/goal` slash command into the runtime-neutral goal
/// action it should drive. Each backend then maps the action onto its own
/// goal mechanism: codex routes it to the dedicated `thread/goal/*`
/// app-server requests (codex wraps slash commands in turn input as plain
/// user messages), while claude rewrites it onto Claude Code's native
/// `/goal` grammar (see `claude_goal_turn_input`). Grok rewrites onto its
/// shell slash command (`grok_goal_turn_input`) and tracks progress via the
/// built-in `update_goal` tool.
///
/// `/goal <objective>` maps to a set, `/goal replace <objective>` replaces,
/// bare `/goal` plus `/goal get|status|show` refresh local state, and the
/// remaining controls map to clear, pause, or resume. Capability advertising
/// tells clients which subset the active backend implements.
/// Returns `None` only for input that is not an exact `/goal` command.
fn parse_goal_command(command: &str) -> Option<GoalCommand> {
    let rest = command.trim().strip_prefix("/goal")?;
    // The command name must be exactly "goal": the next character is either the
    // end of input or whitespace, so "/goalpost ..." is not a goal command.
    let arg = match rest.chars().next() {
        None => "",
        Some(c) if c.is_whitespace() => rest.trim(),
        Some(_) => return None,
    };
    if arg.is_empty() {
        return Some(GoalCommand::Get);
    }
    if let Some((verb, objective)) = arg.split_once(char::is_whitespace) {
        let objective = objective.trim();
        if verb.eq_ignore_ascii_case("replace") && !objective.is_empty() {
            return Some(GoalCommand::Replace {
                objective: objective.to_string(),
            });
        }
    }
    match arg.to_ascii_lowercase().as_str() {
        "clear" => Some(GoalCommand::Clear),
        "get" | "status" | "show" => Some(GoalCommand::Get),
        "resume" => Some(GoalCommand::Resume),
        "pause" => Some(GoalCommand::Pause),
        _ => Some(GoalCommand::Set {
            objective: arg.to_string(),
        }),
    }
}

fn codex_goal_turn_payload(command: &GoalCommand) -> Option<String> {
    match command {
        GoalCommand::Set { objective } | GoalCommand::Replace { objective } => {
            Some(objective.clone())
        }
        GoalCommand::Clear | GoalCommand::Get | GoalCommand::Resume | GoalCommand::Pause => None,
    }
}

const INITIAL_SPAWN_CONTEXT_ENV: &str = "XMATRIX_INITIAL_CONTEXT_JSON";

#[derive(Debug, Clone, serde::Deserialize, serde::Serialize)]
struct InitialSpawnContext {
    #[serde(
        rename = "requestedModel",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    requested_model: Option<String>,
    #[serde(
        rename = "requestedEffort",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    requested_effort: Option<String>,
    #[serde(
        rename = "requestedParameters",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    requested_parameters: Option<BTreeMap<String, String>>,
    #[serde(
        rename = "initialMessageSource",
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "xmatrix_cli_core::protocol::deserialize_optional_message_source"
    )]
    initial_message_source: Option<protocol::AgentRuntimeMessageSource>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    goal: Option<protocol::AgentGoalStatus>,
}

fn read_initial_spawn_context_from_env() -> Option<InitialSpawnContext> {
    let raw = non_empty_env(INITIAL_SPAWN_CONTEXT_ENV)?;
    parse_initial_spawn_context(&raw)
}

fn parse_initial_spawn_context(raw: &str) -> Option<InitialSpawnContext> {
    serde_json::from_str::<InitialSpawnContext>(raw).ok()
}

fn goal_resume_turn_payload(goal: Option<&protocol::AgentGoalStatus>) -> Option<String> {
    let objective = goal?.objective.as_deref()?.trim();
    if objective.is_empty() {
        return None;
    }
    Some(format!("Continue working on the current goal: {objective}"))
}

fn codex_resume_goal_objective(value: &Value) -> error::Result<String> {
    value
        .get("goal")
        .and_then(|goal| goal.get("objective"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|objective| !objective.is_empty())
        .map(str::to_string)
        .ok_or_else(|| {
            CliError::Launch("Cannot resume Codex goal without a current objective".into())
        })
}

fn goal_runtime_capabilities(tool: &str, cmd: &str, cmd_args: &[String]) -> Vec<String> {
    let mut capabilities = vec!["goal".to_string()];
    let operations: &[&str] = if use_codex_app_backend(tool) {
        &[
            "set",
            "get",
            "clear",
            "pause",
            "resume",
            "status",
            "token-budget",
            "metrics",
        ]
    } else if use_grok_app_backend(tool) {
        &["set", "get", "clear", "pause", "resume"]
    } else if use_acp_backend() {
        // Generic ACP harnesses derive their goal capabilities live from
        // `available_commands_update` once the session opens (P1#7): never
        // pre-advertise `/goal` for harnesses that do not offer it.
        return Vec::new();
    } else if env_flag("XMATRIX_HEADLESS")
        && (xmatrix_cli_core::run_env::var("XMATRIX_AGENT_BACKEND")
            .ok()
            .is_some_and(|backend| backend == "claude-print")
            || env_flag("XMATRIX_CLAUDE_PRINT")
            || uses_claude_code_runtime(tool, cmd, cmd_args))
    {
        &["set", "get", "clear", "resume", "verification"]
    } else {
        return Vec::new();
    };
    capabilities.extend(
        operations
            .iter()
            .map(|operation| format!("goal.{operation}")),
    );
    capabilities
}

fn codex_resume_goal_params(thread_id: &str, value: &Value) -> error::Result<Value> {
    codex_resume_goal_objective(value)?;
    // `thread/goal/set` is a partial update. Change only the status so the
    // persisted objective and its accumulated usage remain intact.
    Ok(serde_json::json!({
        "threadId": thread_id,
        "status": "active",
    }))
}

struct CodexGoalCommandOutcome {
    goal: Option<protocol::AgentGoalStatus>,
    applied: bool,
}

/// Applies a codex `/goal` command via the dedicated app-server request and
/// reports the outcome through the same presence/run-status/trace channels a
/// normal turn uses, so the goal mutation is observable from the hub.
async fn handle_codex_goal_command(
    app: &mut CodexAppSession,
    command: GoalCommand,
    relay: &Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    channel_id: &str,
    message_id: &str,
    agent: &protocol::SerializedAgent,
    usage: Option<protocol::LlmUsage>,
) -> CodexGoalCommandOutcome {
    let (action, outcome) = match &command {
        GoalCommand::Set { objective } => (
            format!("set goal: {objective}"),
            app.set_goal(objective).await,
        ),
        GoalCommand::Replace { objective } => (
            format!("replace goal: {objective}"),
            app.set_goal(objective).await,
        ),
        GoalCommand::Clear => ("clear goal".to_string(), app.clear_goal().await),
        GoalCommand::Get => ("get goal".to_string(), app.get_goal().await),
        GoalCommand::Resume => ("resume goal".to_string(), app.resume_goal().await),
        GoalCommand::Pause => ("pause goal".to_string(), app.pause_goal().await),
    };
    let mut next_goal: Option<protocol::AgentGoalStatus> = None;
    let mut applied = false;
    match outcome {
        Ok(value) => {
            applied = true;
            next_goal = codex_goal_status_from_get_response(&value);
            if next_goal.is_none() && !matches!(command, GoalCommand::Clear | GoalCommand::Get) {
                next_goal = Some(codex_goal_status_from_response(&command, &value));
            }
            eprintln!("{} Codex {action}", "○".cyan().bold());
            send_llm_trace(
                relay,
                channel_id,
                "goal_updated",
                agent,
                usage.clone(),
                None,
                serde_json::json!({ "codexGoal": value }),
            )
            .await;
            match command {
                GoalCommand::Set { .. } | GoalCommand::Replace { .. } | GoalCommand::Resume => {
                    write_current_run_status("turn_running", false, Some(message_id));
                }
                GoalCommand::Clear | GoalCommand::Get | GoalCommand::Pause => {
                    write_current_run_status("turn_completed", true, Some(message_id));
                }
            }
        }
        Err(err) => {
            let error_message = format!(
                "Codex {action} failed: {}",
                codex_turn_error_message(&err.to_string())
            );
            report_turn_failure(relay, Some(channel_id), agent, &error_message, false);
        }
    }
    if applied {
        send_presence(
            relay,
            Some("busy"),
            PresencePatch::usage(usage)
                .goal(next_goal.clone())
                .runtime_state(None),
        );
    } else {
        // An RPC error is not an authoritative goal mutation. Preserve the
        // last published goal instead of accidentally sending `goal: null`.
        send_presence(relay, Some("busy"), PresencePatch::usage(usage));
    }
    CodexGoalCommandOutcome {
        goal: next_goal,
        applied,
    }
}

fn codex_goal_status_from_response(
    command: &GoalCommand,
    value: &Value,
) -> protocol::AgentGoalStatus {
    let goal = value.get("goal").filter(|goal| goal.is_object());
    let objective = goal
        .and_then(|goal| goal.get("objective"))
        .and_then(Value::as_str)
        .map(str::to_string);
    let status = goal
        .and_then(|goal| goal.get("status"))
        .and_then(Value::as_str)
        .map(str::to_string);
    let active = match command {
        GoalCommand::Set { .. } | GoalCommand::Replace { .. } => Some(true),
        GoalCommand::Clear | GoalCommand::Pause => Some(false),
        GoalCommand::Get | GoalCommand::Resume => goal
            .and_then(|goal| goal.get("active"))
            .and_then(Value::as_bool)
            .or_else(|| {
                status.as_deref().map(|status| {
                    matches!(status.to_ascii_lowercase().as_str(), "active" | "blocked")
                })
            }),
    };

    protocol::AgentGoalStatus {
        active,
        objective,
        status,
        updated_at: Some(unix_millis_now().to_string()),
        ..Default::default()
    }
}

async fn refresh_codex_goal_status(
    app: &mut CodexAppSession,
) -> error::Result<Option<protocol::AgentGoalStatus>> {
    match app.get_goal().await {
        Ok(value) => Ok(codex_goal_status_from_get_response(&value)),
        Err(err) => {
            if xmatrix_cli_core::run_env::var("XMATRIX_CODEX_GOAL_DEBUG").is_ok() {
                eprintln!("{} codex goal refresh failed: {err}", "⚠".yellow().bold());
            }
            Err(err)
        }
    }
}

fn codex_goal_status_from_get_response(value: &Value) -> Option<protocol::AgentGoalStatus> {
    value
        .get("goal")
        .filter(|goal| goal.is_object())
        .map(codex_goal_status_from_value)
}

fn codex_goal_is_active(goal: Option<&protocol::AgentGoalStatus>) -> bool {
    goal.is_some_and(|goal| match goal.active {
        Some(active) => active,
        None => goal
            .status
            .as_deref()
            .is_some_and(|status| status.eq_ignore_ascii_case("active")),
    })
}

fn codex_goal_status_from_app_event(value: &Value) -> Option<protocol::AgentGoalStatus> {
    codex_goal_status_from_app_event_inner(value, false)
}

fn codex_goal_status_from_app_event_inner(
    value: &Value,
    allow_json_string: bool,
) -> Option<protocol::AgentGoalStatus> {
    match value {
        Value::Object(map) => {
            if let Some(goal) = map.get("goal").filter(|goal| goal.is_object()) {
                return Some(codex_goal_status_from_value(goal));
            }
            for (key, nested) in map {
                let nested_allows_json_string = matches!(key.as_str(), "output" | "result");
                if let Some(goal) =
                    codex_goal_status_from_app_event_inner(nested, nested_allows_json_string)
                {
                    return Some(goal);
                }
            }
            None
        }
        Value::Array(items) => items
            .iter()
            .find_map(|item| codex_goal_status_from_app_event_inner(item, allow_json_string)),
        Value::String(text) => {
            if !allow_json_string {
                return None;
            }
            let trimmed = text.trim();
            if !trimmed.starts_with('{') || !trimmed.contains("\"goal\"") {
                return None;
            }
            serde_json::from_str::<Value>(trimmed)
                .ok()
                .and_then(|parsed| codex_goal_status_from_app_event_inner(&parsed, false))
        }
        _ => None,
    }
}

fn codex_goal_status_from_value(goal: &Value) -> protocol::AgentGoalStatus {
    let objective = goal
        .get("objective")
        .and_then(Value::as_str)
        .map(str::to_string);
    let status = goal
        .get("status")
        .and_then(Value::as_str)
        .map(str::to_string);
    let active = goal.get("active").and_then(Value::as_bool).or_else(|| {
        status.as_deref().map(|value| {
            value.eq_ignore_ascii_case("active") || value.eq_ignore_ascii_case("in_progress")
        })
    });
    let updated_at = goal_updated_at(goal.get("updatedAt").or_else(|| goal.get("updated_at")));

    protocol::AgentGoalStatus {
        active,
        objective,
        status,
        updated_at,
        reason: goal
            .get("reason")
            .and_then(Value::as_str)
            .map(str::to_string),
        next_action: goal
            .get("nextAction")
            .and_then(Value::as_str)
            .map(str::to_string),
        tokens_used: goal.get("tokensUsed").and_then(Value::as_u64),
        time_used_seconds: goal.get("timeUsedSeconds").and_then(Value::as_u64),
        iteration_count: goal.get("iterationCount").and_then(Value::as_u64),
        context_used: goal.get("contextUsed").and_then(Value::as_u64),
        tool_call_count: goal.get("toolCallCount").and_then(Value::as_u64),
    }
}

fn codex_turn_input_items(
    text: &str,
    attachments: Option<&[protocol::ChannelAttachment]>,
    local_image_paths: Option<&[PathBuf]>,
) -> error::Result<Vec<Value>> {
    let text = redact_data_urls(text);
    let local_image_paths_are_authoritative = local_image_paths.is_some();
    let mut items = vec![serde_json::json!({
        "type": "text",
        "text": text,
        "text_elements": [],
    })];

    if let Some(attachments) = attachments {
        let mut local_image_index = 0usize;
        for attachment in attachments {
            if attachment.kind == "image" {
                let local_path = local_image_paths
                    .and_then(|paths| paths.get(local_image_index))
                    .cloned();
                if local_image_paths_are_authoritative {
                    local_image_index += 1;
                }
                if let Some(path) = local_path {
                    let bytes = std::fs::read(path).map_err(|err| {
                        CliError::Launch(format!(
                            "Failed to read local channel image attachment {}: {err}",
                            attachment.name
                        ))
                    })?;
                    items.push(serde_json::json!({
                        // Codex app-server exposes `localImage`, but the current
                        // standalone runtime forwards its path verbatim as an
                        // upstream `image_url`. A local filesystem path is not a
                        // valid image URL there. Use a validated data URL instead.
                        "type": "image",
                        "url": format!(
                            "data:{};base64,{}",
                            attachment.mime_type,
                            base64::engine::general_purpose::STANDARD.encode(bytes),
                        ),
                    }));
                } else if !local_image_paths_are_authoritative {
                    items.push(serde_json::json!({
                        "type": "image",
                        "url": if attachment.data_url.is_empty() {
                            attachment.url.as_deref().unwrap_or("")
                        } else {
                            attachment.data_url.as_str()
                        },
                    }));
                }
            }
        }
    }

    Ok(items)
}

fn codex_turn_text_with_unavailable_images(text: &str) -> String {
    format!(
        "{text}\n\n[xMatrix delivery notice: One or more image attachment bodies could not be read after xMatrix retried local retrieval. Continue with the text, do not claim to have inspected the unavailable image, and tell the user that the image could not be read.]"
    )
}

fn env_initial_message_source(
    channel_id: Option<&str>,
) -> Option<protocol::AgentRuntimeMessageSource> {
    let context = read_initial_spawn_context_from_env()?;
    let expected = xmatrix_cli_core::run_env::var("XMATRIX_INITIAL_MESSAGE_ID").ok()?;
    scoped_initial_message_source(context, channel_id, &expected)
}

fn scoped_initial_message_source(
    context: InitialSpawnContext,
    channel_id: Option<&str>,
    message_id: &str,
) -> Option<protocol::AgentRuntimeMessageSource> {
    let source = context.initial_message_source?;
    (Some(source.channel_id.as_str()) == channel_id && source.message_id == message_id)
        .then_some(source)
}
