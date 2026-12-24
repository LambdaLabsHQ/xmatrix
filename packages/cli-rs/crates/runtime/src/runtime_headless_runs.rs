// Headless agent runs: the external CLI paths that execute a turn and
// report back, without the long-lived streaming session.

use colored::Colorize;

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::Mutex;
use std::sync::atomic::AtomicU32;
use std::sync::atomic::Ordering;
use std::time::Duration;

use tokio::sync::mpsc;

use crate::InboundChannelMessage;
use crate::runtime_agent_connection_lifecycle::emit_agent_connection_reconnected_lifecycle;
use crate::runtime_claude_stream_session::ClaudeStreamSession;
use crate::runtime_claude_turn::run_claude_stream_turn;
use crate::runtime_harness_questions::{ack_questionnaire_reply, inbound_questionnaire_reply};
use crate::runtime_trusted_role_prompt::claude_goal_turn_input;
use crate::{
    ChannelControlledRuntime, CliError, ExternalRun, HeadlessRuntimeBoundary, LocalImageFiles,
    PresencePatch, RunLoopEvents, RunLoopInput, ack_inbound_channel_messages,
    agent_instance_connection, ansi, append_windows_utf8_env, bind_goal_inbox_path,
    claude_stream_boundaries_from_line, clean_run_effort, combined_inbound_channel_attachments,
    combined_inbound_channel_prompt, default_downstream_kkp_flags, detect, env_flag, error,
    flush_headless_delivery_queue, format_incoming_channel_message_with_context,
    inject_remote_submission, kkp, materialize_inbound_image_files, parse_goal_command,
    process_tree, protocol, provider_subscription_quota_usage, pty, publish_bound_goal_state,
    read_initial_message_launch, read_initial_spawn_context_from_env, reply_to_current_agent,
    runtime_accepts_channel_delivery, send_presence, shell_wrap, slash_command_passthrough,
    spawn_goal_inbox_poller, uses_claude_code_runtime, write_current_run_model,
};

pub(crate) async fn run_headless_external(run: ExternalRun<'_>) -> error::Result<()> {
    let ExternalRun {
        tool,
        cmd,
        cmd_args,
        hub_url,
        cwd,
        relay,
        mut event_rx,
        agent,
    } = run;
    let (spawn_cmd, spawn_args) = shell_wrap(cmd, cmd_args);
    let cols = 120;
    let rows = 40;
    let mut agent_env = vec![
        ("XMATRIX_AGENT_NAME".to_string(), agent.name.clone()),
        ("XMATRIX_AGENT_ID".to_string(), agent.id.clone()),
        (
            "XMATRIX_AGENT_INSTANCE_ID".to_string(),
            agent.instance_id.clone().unwrap_or_default(),
        ),
    ];
    append_windows_utf8_env(&mut agent_env)?;
    let pty_wrapper = pty::PtyWrapper::spawn(&spawn_cmd, &spawn_args, cwd, &agent_env, cols, rows)?;

    // Z.ai Coding Plan: publish 5h+weekly (and MCP) quotas into presence when available.
    let latest_provider_usage = provider_subscription_quota_usage(tool, cmd, cmd_args, false).await;
    if latest_provider_usage.is_some() {
        send_presence(
            &relay,
            Some("online"),
            PresencePatch::usage(latest_provider_usage.clone()),
        );
    }

    let (pty_reader, pty_writer, _pty_master, mut child, _pty_slave) = pty_wrapper.take_reader();
    let mut process_tree =
        process_tree::guard_portable_pty_child(child.as_mut()).map_err(|err| {
            CliError::Pty(format!(
                "Failed to bind headless PTY child to its process tree: {err}"
            ))
        })?;
    let pty_writer = Arc::new(Mutex::new(pty_writer));
    let downstream_kkp_flags = Arc::new(AtomicU32::new(default_downstream_kkp_flags(tool)));
    let gated_delivery = uses_claude_code_runtime(tool, cmd, cmd_args);
    let debug_pty_log = env_flag("XMATRIX_DEBUG_PTY_LOG");
    let (runtime_boundary_tx, mut runtime_boundary_rx) =
        mpsc::unbounded_channel::<HeadlessRuntimeBoundary>();

    let read_flags = downstream_kkp_flags.clone();
    let read_boundary_tx = runtime_boundary_tx.clone();
    let read_handle = tokio::task::spawn_blocking(move || {
        let mut reader = pty_reader;
        let mut kkp_scanner = kkp::KkpScanner::new();
        let mut ansi_parser = ansi::AnsiParser::new();
        let mut detector = detect::OutputDetector::new();
        let mut line_buffer = String::new();
        let mut prompt_tail_reported = false;
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    for ctrl in kkp_scanner.scan(&buf[..n]) {
                        match ctrl {
                            kkp::KkpControl::Push(flags) | kkp::KkpControl::Set(flags) => {
                                read_flags.store(flags, Ordering::Relaxed);
                            }
                            kkp::KkpControl::Pop(_) => {
                                read_flags.store(0, Ordering::Relaxed);
                            }
                        }
                    }
                    let clean = ansi_parser.feed(&buf[..n]);
                    if clean.is_empty() {
                        continue;
                    }
                    if debug_pty_log {
                        eprintln!("xmatrix headless pty: {}", clean.escape_debug());
                    }

                    detector.feed(&clean);
                    let has_prompt_tail = detector.has_prompt_tail();
                    if has_prompt_tail && !prompt_tail_reported {
                        let _ = read_boundary_tx.send(HeadlessRuntimeBoundary::PromptIdle);
                    }
                    prompt_tail_reported = has_prompt_tail;

                    line_buffer.push_str(&clean);
                    while let Some(idx) = line_buffer.find('\n') {
                        let mut line = line_buffer.drain(..=idx).collect::<String>();
                        line = line.trim().to_string();
                        if line.is_empty() {
                            continue;
                        }
                        for boundary in claude_stream_boundaries_from_line(&line) {
                            let _ = read_boundary_tx.send(boundary);
                        }
                    }
                }
                Err(_) => break,
            }
        }
    });

    let mut launch = read_initial_message_launch(tool, &agent, hub_url, &relay, false).await?;
    let first_prompt = launch.take_first_prompt();
    let initial_message_attachment_files = launch.initial_message_attachment_files;
    let auto_join_channel_id = launch.auto_join_channel_id;
    let report_agent = agent.clone();
    let report_channel_id = auto_join_channel_id.clone();

    let (shutdown_tx, mut shutdown_rx) = mpsc::unbounded_channel::<String>();
    let relay_for_events = relay.clone();
    let pty_writer_for_events = pty_writer.clone();
    let flags_for_events = downstream_kkp_flags.clone();
    let relay_handle = tokio::spawn(async move {
        let mut pending_delivery = VecDeque::from_iter(first_prompt);
        let mut runtime_idle = !gated_delivery || pending_delivery.is_empty();
        let mut outstanding_tool_uses = 0usize;
        let mut runtime_boundary_open = true;
        let mut gated_delivery_fallback = tokio::time::interval(Duration::from_secs(3));
        gated_delivery_fallback.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        let mut materialized_inbound_images = vec![initial_message_attachment_files];

        loop {
            let mut flush_now = false;
            tokio::select! {
                event = event_rx.recv() => {
                    let Some(event) = event else { break; };
                    match event {
                        agent_instance_connection::AgentInstanceConnectionEvent::Server(
                            protocol::AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
                            | protocol::AgentInstanceServerMessage::ChannelHistoryReplay { message, .. },
                        ) => {
                            let protocol::ChannelMessage {
                                message_id, channel_id, sequence, from, body,
                                reply_to_message_id, reply_to, attachments, metadata, ..
                            } = message;
                            if !runtime_accepts_channel_delivery(auto_join_channel_id.as_deref(), &channel_id) {
                                continue;
                            }
                            let inbound_images =
                                materialize_inbound_image_files(attachments.as_deref(), &relay_for_events).await;
                            let attachment_free = attachments.as_deref().is_none_or(<[_]>::is_empty);
                            let passthrough = attachment_free
                                .then(|| slash_command_passthrough(&body, &agent))
                                .flatten();
                            if let Some(requested) = passthrough.and_then(crate::harness_parameters::command) {
                                let _ = relay_for_events.ack_channel_message(message_id.clone(), channel_id.clone(), sequence);
                                crate::harness_parameters::report_parameter_control(
                                    &relay_for_events, &channel_id, &message_id, &requested, &[], None,
                                    Err("This runtime does not advertise a parameter control interface".into()),
                                ).await;
                                continue;
                            }
                            let payload = passthrough.map(str::to_string).unwrap_or_else(|| {
                                format_incoming_channel_message_with_context(
                                    &channel_id, Some(&message_id), reply_to_message_id.as_deref(),
                                    reply_to.as_ref(), reply_to_current_agent(reply_to.as_ref(), &agent),
                                    &from, metadata.as_ref(), &body, attachments.as_deref(), Some(&inbound_images),
                                )
                            });
                            if !inbound_images.paths().is_empty() {
                                materialized_inbound_images.push(inbound_images);
                            }
                            if !gated_delivery || runtime_idle {
                                inject_remote_submission(&pty_writer_for_events, &flags_for_events, &payload).await;
                                if gated_delivery {
                                    runtime_idle = false;
                                }
                            } else {
                                pending_delivery.push_back(payload);
                            }
                            let _ = relay_for_events.ack_channel_message(message_id, channel_id, sequence);
                        }
                        agent_instance_connection::AgentInstanceConnectionEvent::Server(
                            protocol::AgentInstanceServerMessage::AgentTurnInterruptRequested { request_id, .. },
                        ) => {
                            let _ = relay_for_events.send_message(
                                protocol::AgentInstanceClientMessage::AgentTurnInterruptResult {
                                    request_id,
                                    outcome: "unsupported".into(),
                                    execution_id: None,
                                    error: Some(
                                        "Custom PTY backend does not support interrupting a turn; stop the instance from the Collaborators panel instead."
                                            .into(),
                                    ),
                                },
                            );
                        }
                        agent_instance_connection::AgentInstanceConnectionEvent::Server(
                            protocol::AgentInstanceServerMessage::ShutdownRequested { reason },
                        ) => {
                            let _ = shutdown_tx.send(reason.unwrap_or_else(|| "stopped from xMatrix".into()));
                            break;
                        }
                        _ => {}
                    }
                }
                _ = gated_delivery_fallback.tick(), if gated_delivery && !pending_delivery.is_empty() && !runtime_idle && outstanding_tool_uses == 0 => {
                    flush_now = true;
                }
                boundary = runtime_boundary_rx.recv(), if gated_delivery && runtime_boundary_open => {
                    let Some(boundary) = boundary else {
                        runtime_boundary_open = false;
                        continue;
                    };
                    match boundary {
                        HeadlessRuntimeBoundary::ClaudeToolUse => {
                            outstanding_tool_uses = outstanding_tool_uses.saturating_add(1);
                            runtime_idle = false;
                        }
                        HeadlessRuntimeBoundary::ClaudeToolResult => {
                            outstanding_tool_uses = outstanding_tool_uses.saturating_sub(1);
                            if outstanding_tool_uses == 0 {
                                runtime_idle = true;
                                flush_now = true;
                            }
                        }
                        HeadlessRuntimeBoundary::ClaudeResult | HeadlessRuntimeBoundary::PromptIdle => {
                            outstanding_tool_uses = 0;
                            runtime_idle = true;
                            flush_now = true;
                        }
                    }
                }
            }
            if flush_now
                && flush_headless_delivery_queue(
                    &mut pending_delivery,
                    &pty_writer_for_events,
                    &flags_for_events,
                )
                .await
            {
                runtime_idle = false;
            }
        }
    });

    let mut poll_child = tokio::time::interval(Duration::from_millis(200));
    poll_child.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut shutdown_requested = false;
    let wait_result = loop {
        tokio::select! {
            _ = poll_child.tick() => {
                if let Some(status) = child
                    .try_wait()
                    .map_err(|e| CliError::Pty(format!("child wait error: {e}")))?
                {
                    break Ok(status);
                }
            }
            reason = shutdown_rx.recv() => {
                shutdown_requested = true;
                if let Some(reason) = reason {
                    eprintln!("{} Shutdown requested: {reason}", "○".cyan().bold());
                }
                let _ = process_tree.terminate();
                let _ = child.kill();
                break child
                    .wait()
                    .map_err(|e| CliError::Pty(format!("child wait error: {e}")));
            }
        }
    };
    relay_handle.abort();
    read_handle.abort();
    let status = wait_result?;
    if !shutdown_requested && !status.success() {
        crate::report_turn_failure(
            relay.as_ref(),
            report_channel_id.as_deref(),
            &report_agent,
            &format!("Headless runtime exited: {status}"),
            false,
        );
    }
    relay.graceful_disconnect().await
}

/// The presentation a Claude switch reports once it lands. Model and effort
/// publish the very same snapshot — the chips read one catalog — so neither
/// arm builds its own.
/// Sent with `idle` between turns, so it carries a background wait in force.
fn claude_switch_presence(session: &ClaudeStreamSession) -> PresencePatch {
    PresencePatch::presentation(session.presentation().snapshot(None))
        .goal(session.goals().current().cloned())
        .runtime_state(session.runtime_state.waiting_snapshot())
}

pub(crate) async fn run_claude_print_external(run: ExternalRun<'_>) -> error::Result<()> {
    let ExternalRun {
        tool,
        cmd,
        cmd_args,
        hub_url,
        cwd,
        relay,
        event_rx,
        agent,
    } = run;
    let mut launch = read_initial_message_launch(tool, &agent, hub_url, &relay, true).await?;
    let has_initial_message = launch.initial_message.is_some();
    let first_prompt = launch.take_first_prompt();
    let initial_message_attachments = launch.initial_message_attachments;
    let initial_message_attachment_files = launch.initial_message_attachment_files;
    let auto_join_channel_id = launch.auto_join_channel_id;
    let resume_session_key = crate::non_empty_env("XMATRIX_RESUME_SESSION_KEY");
    let resume_requested = env_flag("XMATRIX_RESUME_REQUESTED");

    let spawn_ctx = read_initial_spawn_context_from_env();
    let requested_parameters = spawn_ctx
        .as_ref()
        .and_then(|context| context.requested_parameters.clone())
        .unwrap_or_default();
    let mut routed_args = cmd_args.to_vec();
    if let Some(model) = spawn_ctx
        .as_ref()
        .and_then(|context| context.requested_model.clone())
    {
        let mut skip_value = false;
        routed_args.retain(|arg| {
            if std::mem::take(&mut skip_value) {
                return false;
            }
            skip_value = arg == "--model";
            !skip_value && !arg.starts_with("--model=")
        });
        routed_args.extend(["--model".to_string(), model]);
    }
    let mut session = ClaudeStreamSession::new(
        cmd,
        &routed_args,
        cwd,
        resume_session_key.clone(),
        resume_requested,
        relay.clone(),
        agent.clone(),
        spawn_ctx.as_ref().and_then(|context| context.goal.clone()),
    );
    session.runtime_state = crate::AgentRuntimeStateTracker::for_current_run("claude_code");
    let requested_effort = spawn_ctx.and_then(|context| context.requested_effort);
    // Install termination signal handlers before spawning Claude so a SIGTERM
    // from `update-self` or a host stop always routes through `session.shutdown()`
    // instead of killing the wrapper and orphaning the child process group.
    let mut events = RunLoopEvents::new(event_rx, &relay, auto_join_channel_id.as_deref(), &agent);
    // Claude starts (or a standby slot's prestarted Claude is taken) and
    // reports its parameters here, as an ACP runtime starts: the same
    // startup steps, so a launch's runtime start is measured the same way.
    crate::write_current_run_status("runtime_starting", false, None);
    if let Err(error) = session.discover_parameters().await {
        if requested_effort.is_some() || !requested_parameters.is_empty() {
            return Err(CliError::Launch(error));
        }
        eprintln!("Claude parameter discovery unavailable: {error}");
    }
    if let Some(effort) = requested_effort {
        session
            .select_effort(&effort)
            .await
            .map_err(CliError::Launch)?;
    }
    if !requested_parameters.is_empty() {
        crate::runtime_run_loop_input::validate_startup_parameters(
            &session.presentation().parameters,
            &requested_parameters,
            |id| matches!(id, "model" | "effort"),
            "Use dedicated model/effort launch tags",
        )?;
        for (id, value) in requested_parameters {
            session
                .select_parameter(&id, &value)
                .await
                .map_err(CliError::Launch)?;
        }
    }
    crate::write_current_run_status("runtime_ready", false, None);
    // Claude Code exposes `/goal` only to a human typing it, so `xmatrix goal`
    // is how this runtime's own turn reaches it. Queued commands arrive as
    // ordinary events and are therefore applied between turns.
    if let Some(inbox) = bind_goal_inbox_path(agent.instance_id.as_deref()) {
        publish_bound_goal_state(session.goals().current());
        spawn_goal_inbox_poller(inbox, relay.local_event_sender());
    }

    // Advertise only the catalog the native process actually returned.
    // Missing discovery leaves controls unavailable instead of inventing
    // model aliases or reasoning levels before the first turn.
    let startup = session.presentation();
    if let Some(model) = startup.current_model.as_deref() {
        write_current_run_model(Some(model));
    }
    send_presence(
        &relay,
        Some("idle"),
        PresencePatch::presentation(session.presentation().snapshot(None))
            .goal(startup.goal.clone())
            .runtime_state(None),
    );
    // Quota is a property of the account, not of any turn: read it beside the
    // first turn, never ahead of it, so the instance carries its 5h/1w meters
    // without its start waiting on the provider. Without this the windows only
    // arrive once a first turn *finishes*, so a freshly summoned agent would
    // show an empty card until someone talks to it.
    let quota_relay = relay.clone();
    let quota_reader = session.interrupter();
    tokio::spawn(async move {
        if let Some(usage) = quota_reader.account_usage(false, true, true).await {
            send_presence(&quota_relay, None, PresencePatch::usage(Some(usage)));
        }
    });

    #[allow(clippy::too_many_arguments)]
    async fn run_and_end_turn(
        session: &mut ClaudeStreamSession,
        events: &mut RunLoopEvents<'_>,
        relay: &Arc<agent_instance_connection::AgentInstanceConnectionClient>,
        agent: &protocol::SerializedAgent,
        channel_id: String,
        prompt: String,
        attachments: Option<Vec<protocol::ChannelAttachment>>,
        image_paths: Option<Vec<PathBuf>>,
        sources: Option<&[InboundChannelMessage]>,
        initial_source: Option<&protocol::AgentRuntimeMessageSource>,
        allow_empty_and_replay: bool,
        goal_command: Option<crate::GoalCommand>,
    ) {
        run_claude_stream_turn(
            session,
            prompt,
            attachments,
            image_paths,
            channel_id.clone(),
            sources,
            initial_source,
            relay,
            agent,
            allow_empty_and_replay,
            allow_empty_and_replay,
            goal_command,
            &mut events.rx,
            &mut events.pending,
        )
        .await;
        events.turn_ended(&channel_id, session.last_turn_interrupted);
    }

    if !events.has_shutdown_requested()
        && let (Some(channel_id), Some(prompt)) = (auto_join_channel_id.clone(), first_prompt)
    {
        let initial_source = has_initial_message
            .then(|| crate::env_initial_message_source(Some(&channel_id)))
            .flatten();
        let initial_image_paths = (!initial_message_attachment_files.image_paths().is_empty())
            .then(|| initial_message_attachment_files.image_paths().to_vec());
        run_and_end_turn(
            &mut session,
            &mut events,
            &relay,
            &agent,
            channel_id,
            prompt,
            initial_message_attachments,
            initial_image_paths,
            None,
            initial_source.as_ref(),
            false,
            None,
        )
        .await;
    }

    let mut materialized_inbound_images: Vec<LocalImageFiles> =
        vec![initial_message_attachment_files];
    let mut last_turn_goal_command: Option<crate::GoalCommand> = None;
    while let Some(input) = events.next_input(&mut session).await {
        match input {
            RunLoopInput::Delivery {
                channel_id: primary_channel_id,
                messages: inbound_messages,
                passthrough,
            } => {
                let questions = session.interrupter();
                let mut unanswered = Vec::with_capacity(inbound_messages.len());
                for message in inbound_messages {
                    match inbound_questionnaire_reply(&message) {
                        Some(reply) if questions.answer_question(&reply).await => {
                            ack_questionnaire_reply(&relay, &reply);
                        }
                        _ => unanswered.push(message),
                    }
                }
                let inbound_messages = unanswered;
                if inbound_messages.is_empty() {
                    continue;
                }
                let goal_command = passthrough
                    .as_deref()
                    .and_then(parse_goal_command)
                    .filter(|_| session.goal_mapping_enabled());
                let mut turn_image_paths: Vec<PathBuf> = Vec::new();
                let prompt = match (&goal_command, passthrough) {
                    (Some(command), _) => {
                        claude_goal_turn_input(command, session.goals().current())
                    }
                    (None, Some(command)) => command,
                    (None, None) => {
                        let mut prompt_parts = Vec::with_capacity(inbound_messages.len());
                        for message in &inbound_messages {
                            let inbound_images = materialize_inbound_image_files(
                                message.attachments.as_deref(),
                                &relay,
                            )
                            .await;
                            prompt_parts.push(message.prompt_text(&agent, Some(&inbound_images)));
                            turn_image_paths.extend(inbound_images.image_paths().iter().cloned());
                            if !inbound_images.paths().is_empty() {
                                materialized_inbound_images.push(inbound_images);
                            }
                        }
                        combined_inbound_channel_prompt(prompt_parts)
                    }
                };
                let combined_attachments = combined_inbound_channel_attachments(&inbound_messages);
                let combined_image_paths =
                    (!turn_image_paths.is_empty()).then_some(turn_image_paths);
                ack_inbound_channel_messages(&relay, &inbound_messages);
                last_turn_goal_command = goal_command.clone();
                run_and_end_turn(
                    &mut session,
                    &mut events,
                    &relay,
                    &agent,
                    primary_channel_id,
                    prompt,
                    combined_attachments,
                    combined_image_paths,
                    Some(&inbound_messages),
                    None,
                    true,
                    goal_command,
                )
                .await;
            }
            RunLoopInput::Resume { channel_id, prompt } => {
                session.previous_turn_interrupted = false;
                last_turn_goal_command = None;
                run_and_end_turn(
                    &mut session,
                    &mut events,
                    &relay,
                    &agent,
                    channel_id,
                    prompt,
                    None,
                    None,
                    None,
                    None,
                    true,
                    None,
                )
                .await;
            }
            RunLoopInput::Event(event) => {
                let event = *event;
                let interrupter = session.interrupter();
                if crate::runtime_run_loop_input::handle_idle_questionnaire_event(
                    &event,
                    &relay,
                    |reply| async move { interrupter.answer_question(&reply).await },
                )
                .await
                {
                    continue;
                }
                match event {
                    agent_instance_connection::AgentInstanceConnectionEvent::LocalCommand {
                        body,
                    } => {
                        let (Some(command), Some(channel_id)) =
                            (parse_goal_command(&body), auto_join_channel_id.clone())
                        else {
                            eprintln!(
                                "{} Ignoring queued self-command `{body}`; this run has no bound channel",
                                "⚠".yellow().bold()
                            );
                            continue;
                        };
                        if !crate::runtime_run_loop_input::should_dispatch_local_goal_command(
                            &body,
                            &command,
                            session.goals().current(),
                            last_turn_goal_command.as_ref(),
                            "queued",
                        ) {
                            continue;
                        }
                        let prompt = claude_goal_turn_input(&command, session.goals().current());
                        last_turn_goal_command = Some(command.clone());
                        run_and_end_turn(
                            &mut session,
                            &mut events,
                            &relay,
                            &agent,
                            channel_id,
                            prompt,
                            None,
                            None,
                            None,
                            None,
                            false,
                            Some(command),
                        )
                        .await;
                    }
                    agent_instance_connection::AgentInstanceConnectionEvent::Reconnected {
                        agent: reconnected_agent,
                        ..
                    } => {
                        emit_agent_connection_reconnected_lifecycle(
                            &relay,
                            auto_join_channel_id.as_deref(),
                            &reconnected_agent,
                        );
                        let usage = session
                            .interrupter()
                            .account_usage(false, true, false)
                            .await;
                        send_presence(
                            &relay,
                            Some("idle"),
                            PresencePatch::presentation(session.presentation().snapshot(usage))
                                .goal(session.goals().current().cloned())
                                .runtime_state(Some(session.runtime_state.snapshot())),
                        );
                    }
                    agent_instance_connection::AgentInstanceConnectionEvent::Server(
                        protocol::AgentInstanceServerMessage::ShutdownRequested { .. },
                    ) => {
                        break;
                    }
                    _ => {}
                }
            }
        }
    }

    drop(materialized_inbound_images);
    session.shutdown().await;

    relay.graceful_disconnect().await
}

impl ChannelControlledRuntime for ClaudeStreamSession {
    async fn request_model_switch(&mut self, requested: &str) -> Result<String, String> {
        self.select_model(requested).await
    }

    async fn request_effort_switch(&mut self, requested: &str) -> Result<String, String> {
        let cleaned = clean_run_effort(requested);
        self.select_effort(cleaned.as_deref().unwrap_or(requested.trim()))
            .await
    }

    fn switch_presence(&self) -> PresencePatch {
        claude_switch_presence(self)
    }

    fn current_model(&self) -> Option<String> {
        self.presentation().current_model
    }

    fn current_effort(&self) -> Option<String> {
        self.presentation().current_effort
    }

    async fn parameter_control(
        &mut self,
        command: crate::harness_parameters::ParameterCommand,
        message: &InboundChannelMessage,
        agent: &protocol::SerializedAgent,
    ) -> Result<String, String> {
        self.discover_parameters().await?;
        let parameters = self.presentation().parameters;
        let (id, value) =
            crate::harness_parameter_toggles::resolve(command, &parameters, message, agent)?;
        let notice = match value {
            Some(value) => {
                crate::harness_parameters::validate(&parameters, &id, &value)?;
                match id.as_str() {
                    "model" => self
                        .select_model(&value)
                        .await
                        .map(|v| format!("Model: {v}")),
                    "effort" => self
                        .select_effort(&value)
                        .await
                        .map(|v| format!("Effort: {v}")),
                    _ => self.select_parameter(&id, &value).await,
                }?
            }
            None => crate::harness_parameters::status(&parameters, &id)?,
        };
        crate::harness_parameter_toggles::complete(message, agent, &parameters)?;
        Ok(notice)
    }

    fn parameter_presence(&self) -> PresencePatch {
        claude_switch_presence(self)
    }

    fn parameter_catalog(&self) -> Vec<protocol::HarnessParameter> {
        self.presentation().parameters
    }
}
