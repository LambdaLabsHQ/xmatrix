// The input side shared by the channel-driven vendor run loops. Model and
// effort switch requests and parameter controls are answered here, so a loop
// only sees the channel batches it turns into prompts and the connection
// events it handles itself.

use std::collections::VecDeque;
use std::future::Future;

use colored::Colorize;
use tokio::sync::mpsc;
use tokio::sync::mpsc::error::TryRecvError;

use crate::harness_parameters::ParameterCommand;
use crate::{
    InboundChannelMessage, PresencePatch, TerminationSignals, ack_inbound_channel_messages,
    agent_instance_connection, emit_agent_connection_reconnected_lifecycle, error,
    is_channel_delivery_connection_event, is_interactive_channel_delivery_connection_event,
    next_agent_event_or_termination, next_channel_delivery, protocol, send_presence,
};

type ConnectionEvent = agent_instance_connection::AgentInstanceConnectionEvent;
use xmatrix_cli_core::page_co_write::PageCoWriteEvent;

/// How long an active streaming turn gets to settle after `ShutdownRequested`
/// before the wrapper aborts the turn future and tears down the child process.
pub(crate) const SHUTDOWN_INTERRUPT_GRACE: std::time::Duration = std::time::Duration::from_secs(2);

pub(crate) fn is_shutdown_requested_event(event: &ConnectionEvent) -> bool {
    matches!(
        event,
        ConnectionEvent::Server(protocol::AgentInstanceServerMessage::ShutdownRequested { .. })
    )
}

fn has_queued_event(
    rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending: &mut VecDeque<ConnectionEvent>,
    predicate: impl FnMut(&ConnectionEvent) -> bool,
) -> bool {
    while let Ok(event) = rx.try_recv() {
        pending.push_back(event);
    }
    pending.iter().any(predicate)
}

/// Drains already-arrived relay events into `pending` and reports whether a
/// `ShutdownRequested` frame is already waiting.
pub(crate) fn has_queued_shutdown(
    rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending: &mut VecDeque<ConnectionEvent>,
) -> bool {
    has_queued_event(rx, pending, is_shutdown_requested_event)
}

/// Drains already-arrived relay events into `pending` and reports whether any
/// interactive human/peer-Agent channel delivery is waiting (ignoring passive
/// app/webhook notifications so they do not suppress automatic recovery or
/// non-final inline-call continuation).
pub(crate) fn has_queued_interactive_channel_delivery(
    rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending: &mut VecDeque<ConnectionEvent>,
) -> bool {
    has_queued_event(rx, pending, is_interactive_channel_delivery_connection_event)
}

/// A runtime whose model, effort and harness parameters the channel controls.
pub(crate) trait ChannelControlledRuntime {
    /// Switch to the requested model, answering with what was selected.
    async fn request_model_switch(&mut self, requested: &str) -> Result<String, String>;

    /// Switch to the requested reasoning effort, answering with what was selected.
    async fn request_effort_switch(&mut self, requested: &str) -> Result<String, String>;

    /// The presence an accepted switch reports.
    fn switch_presence(&self) -> PresencePatch;

    /// Currently active model on the runtime, if known (used for refusal receipts).
    fn current_model(&self) -> Option<String> {
        None
    }

    /// Currently active reasoning effort on the runtime, if known.
    fn current_effort(&self) -> Option<String> {
        None
    }

    /// Apply or report the harness parameter a control message names.
    async fn parameter_control(
        &mut self,
        command: ParameterCommand,
        message: &InboundChannelMessage,
        agent: &protocol::SerializedAgent,
    ) -> Result<String, String>;

    /// The presence reported once a parameter control is answered.
    fn parameter_presence(&self) -> PresencePatch;

    /// The harness parameters as the session holds them now.
    fn parameter_catalog(&self) -> Vec<protocol::HarnessParameter>;

    /// A local selection still awaiting provider confirmation.
    fn pending_parameter_selection(&self, _id: &str) -> Option<String> {
        None
    }

    /// Wait for runtime-originated background activity (such as an ACP
    /// background task completing between channel turns). Must be cancellation
    /// safe so `next_input` can race it against incoming channel events.
    async fn next_background_ready(&mut self) -> bool {
        std::future::pending().await
    }

    /// Handle whatever `next_background_ready` made ready.
    async fn handle_background_ready(&mut self) {}
}

/// What a vendor run loop acts on next.
pub(crate) enum RunLoopInput {
    /// A channel batch for the runtime to turn into a prompt.
    Delivery {
        channel_id: String,
        messages: Vec<InboundChannelMessage>,
        /// The slash command a lone addressed message carries, if any.
        passthrough: Option<String>,
    },
    /// A model or effort switch cancelled the turn running in `channel_id`
    /// and nothing newer is waiting: the loop resumes that work with `prompt`
    /// in the same session, on the new selection.
    Resume { channel_id: String, prompt: String },
    /// A connection event the loop handles itself.
    Event(Box<ConnectionEvent>),
}

/// The input a resumed turn starts from.
///
/// Every harness needs some input to start inference, and the turn it resumes
/// ends on the harness's own record of the cancellation — Claude, for one,
/// writes the cancelled tool call as "the user doesn't want to proceed" —
/// which a model otherwise reads as a person rejecting its work and stops. So
/// the input says who cancelled it and why, and nothing else.
pub(crate) fn switch_resume_prompt(selections: &[String]) -> String {
    let cause = if selections.is_empty() {
        "for a model or effort switch, which was not applied".to_string()
    } else {
        format!(
            "so that the switch to {} took effect at once",
            selections.join(" and ")
        )
    };
    format!(
        "[xMatrix] xMatrix interrupted your previous turn {cause}; no person interrupted or \
rejected anything. A tool call cancelled by that interrupt may have partly run: check its side \
effects before retrying it. Continue the interrupted work from where it stopped. If it was \
already complete, end the turn without doing anything more."
    )
}

/// The connection events a run loop reads, with those queued while a turn ran.
pub(crate) struct RunLoopEvents<'a> {
    pub(crate) rx: mpsc::UnboundedReceiver<ConnectionEvent>,
    pub(crate) pending: VecDeque<ConnectionEvent>,
    relay: &'a agent_instance_connection::AgentInstanceConnectionClient,
    auto_join_channel_id: Option<&'a str>,
    agent: &'a protocol::SerializedAgent,
    watch_termination: bool,
    termination_signals: Option<TerminationSignals>,
    /// The channel whose last turn ended cancelled, until something answers it.
    interrupted_turn: Option<String>,
    /// The channel whose most recent turn completed, used to scope switch
    /// continuations after queued or immediate self-reconfigure switches.
    last_turn_channel_id: Option<String>,
    /// A resume owed to `interrupted_turn` once a switch landed, with what was
    /// selected. Only for a Hub that does not decide continuations.
    owed_resume: Option<(String, Vec<String>)>,
    /// The turn a switch cancelled or a settled switch awaiting a matching
    /// Hub `agent_switch_continuation` frame, keyed by channel and switch ids.
    awaiting_continuation: Option<(String, Vec<String>)>,
}

impl<'a> RunLoopEvents<'a> {
    pub(crate) fn with_termination(
        rx: mpsc::UnboundedReceiver<ConnectionEvent>,
        relay: &'a agent_instance_connection::AgentInstanceConnectionClient,
        auto_join_channel_id: Option<&'a str>,
        agent: &'a protocol::SerializedAgent,
        watch_termination: bool,
    ) -> Self {
        Self {
            rx,
            pending: VecDeque::new(),
            relay,
            auto_join_channel_id,
            agent,
            watch_termination,
            termination_signals: watch_termination.then(TerminationSignals::new),
            interrupted_turn: None,
            last_turn_channel_id: None,
            owed_resume: None,
            awaiting_continuation: None,
        }
    }

    /// Events for a loop that also ends on SIGTERM, SIGHUP or Ctrl-C.
    ///
    /// Signal handlers are installed eagerly so a SIGTERM sent before the loop
    /// first waits for input (for example during startup or an initial turn)
    /// cannot kill the wrapper before `shutdown()` tears down its child tree.
    pub fn new(
        rx: mpsc::UnboundedReceiver<ConnectionEvent>,
        relay: &'a agent_instance_connection::AgentInstanceConnectionClient,
        auto_join_channel_id: Option<&'a str>,
        agent: &'a protocol::SerializedAgent,
    ) -> Self {
        Self::with_termination(rx, relay, auto_join_channel_id, agent, true)
    }

    /// Record how the loop's last turn in `channel_id` ended. Only a cancelled
    /// turn can be resumed after a switch; any other outcome settles it.
    pub(crate) fn turn_ended(&mut self, channel_id: &str, interrupted: bool) {
        self.last_turn_channel_id = Some(channel_id.to_string());
        self.interrupted_turn = interrupted.then(|| channel_id.to_string());
    }

    /// Whether a newer channel delivery from a human or peer Agent is already
    /// queued locally (ignoring passive app/webhook notifications such as GitHub
    /// CI status updates so they do not suppress automatic ACP turn recovery).
    pub(crate) fn has_queued_interactive_channel_delivery(&mut self) -> bool {
        has_queued_interactive_channel_delivery(&mut self.rx, &mut self.pending)
    }

    /// Whether a `ShutdownRequested` frame has already arrived (for example
    /// when a parallel registration was refused because the launch was cancelled
    /// before the initial turn began).
    pub(crate) fn has_shutdown_requested(&mut self) -> bool {
        has_queued_shutdown(&mut self.rx, &mut self.pending)
    }

    /// The resume owed after a switch, once no other event is waiting. Waiting
    /// events go first: a newer message is the next turn by itself, and a
    /// switch already queued behind this one should land before the work
    /// resumes rather than cancel the resumed turn again.
    fn take_ready_resume(&mut self) -> Option<RunLoopInput> {
        self.owed_resume.as_ref()?;
        if self.pending.is_empty() {
            match self.rx.try_recv() {
                Ok(event) => self.pending.push_back(event),
                Err(TryRecvError::Empty) => {}
                Err(TryRecvError::Disconnected) => return None,
            }
        }
        if !self.pending.is_empty() {
            return None;
        }
        let (channel_id, selections) = self.owed_resume.take()?;
        Some(RunLoopInput::Resume {
            channel_id,
            prompt: switch_resume_prompt(&selections),
        })
    }

    /// The Hub's instruction to continue a turn a switch cancelled, when
    /// `event` is one for this Instance: an `agent_switch_continuation` frame,
    /// or, from an older Hub, a Channel message carrying it. It runs only while
    /// this loop still owes that turn (one of its switches is named) and no
    /// newer input waits; otherwise it is dropped (a Channel message is
    /// acknowledged first). `None` for any other event.
    fn continuation(&mut self, event: &ConnectionEvent) -> Option<Option<RunLoopInput>> {
        let (channel_id, request_ids, prompt) = match event {
            ConnectionEvent::Server(
                protocol::AgentInstanceServerMessage::AgentSwitchContinuation {
                    channel_id,
                    instance_id,
                    request_ids,
                    prompt,
                },
            ) => {
                // The frame is addressed to this Instance alone; anything else
                // about it is malformed or stale, and is no turn either way.
                if self.agent.instance_id.as_deref() != Some(instance_id.as_str())
                    || !protocol::switch_continuation_names_valid(instance_id, request_ids)
                {
                    return Some(None);
                }
                (channel_id, request_ids, prompt)
            }
            ConnectionEvent::Server(
                protocol::AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
                | protocol::AgentInstanceServerMessage::ChannelHistoryReplay { message, .. },
            ) => {
                let instruction = protocol::channel_switch_continuation(message)?;
                if self.agent.instance_id.as_deref() != Some(instruction.instance_id.as_str()) {
                    return None;
                }
                let _ = self.relay.ack_channel_message(
                    message.message_id.clone(),
                    message.channel_id.clone(),
                    message.sequence,
                );
                return Some(self.resume_if_owed(
                    &message.channel_id,
                    &instruction.request_ids,
                    &message.body,
                ));
            }
            _ => return None,
        };
        Some(self.resume_if_owed(channel_id, request_ids, prompt))
    }

    /// The resume a continuation names, while this loop still owes that turn
    /// in `channel_id` and no newer channel delivery waits.
    fn resume_if_owed(
        &mut self,
        channel_id: &str,
        request_ids: &[String],
        prompt: &str,
    ) -> Option<RunLoopInput> {
        let owed = self
            .awaiting_continuation
            .as_ref()
            .is_some_and(|(awaited, switches)| {
                awaited == channel_id && switches.iter().any(|id| request_ids.contains(id))
            });
        // Drain any already-buffered socket events so a newer channel message
        // sitting directly behind this continuation frame always supersedes it.
        while let Ok(event) = self.rx.try_recv() {
            self.pending.push_back(event);
        }
        let superseded = self
            .pending
            .iter()
            .any(is_channel_delivery_connection_event);
        if !owed || superseded {
            return None;
        }
        self.awaiting_continuation = None;
        Some(RunLoopInput::Resume {
            channel_id: channel_id.to_string(),
            prompt: prompt.to_string(),
        })
    }

    /// The Hub's instruction that this conversation co-write a page, or stop:
    /// acknowledged and acted on here; it is no turn. Whether `event` was one.
    fn page_co_write(&mut self, event: &ConnectionEvent) -> bool {
        let ConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            | protocol::AgentInstanceServerMessage::ChannelHistoryReplay { message, .. },
        ) = event
        else {
            return false;
        };
        let Some(instruction) = protocol::channel_page_co_write(message) else {
            return false;
        };
        let _ = self.relay.ack_channel_message(
            message.message_id.clone(),
            message.channel_id.clone(),
            message.sequence,
        );
        crate::runtime_page_co_write::follow(self.relay, &message.channel_id, &instruction, false);
        true
    }

    async fn next_event(&mut self) -> Option<ConnectionEvent> {
        if self.watch_termination {
            let signals = self
                .termination_signals
                .get_or_insert_with(TerminationSignals::new);
            return next_agent_event_or_termination(signals, &mut self.pending, &mut self.rx).await;
        }
        match self.pending.pop_front() {
            Some(event) => Some(event),
            None => self.rx.recv().await,
        }
    }

    /// Drain any busy-queued model/effort switches and standalone turn
    /// interrupts before taking the next input or checking `take_ready_resume`.
    /// Queued switches land first (model before effort) so an interrupted turn
    /// settles with the new model already active and `idle` presence published.
    async fn settle_turn_boundary<R: ChannelControlledRuntime>(&mut self, runtime: &mut R) {
        let mut queued_model: Option<(String, String)> = None;
        let mut queued_effort: Option<(String, String)> = None;
        let mut settled_interrupts: Vec<(String, Option<String>)> = Vec::new();
        let mut retained = VecDeque::with_capacity(self.pending.len());
        while let Some(event) = self.pending.pop_front() {
            match event {
                ConnectionEvent::QueuedControlSwitch {
                    switch_request_id,
                    kind,
                    value,
                } => {
                    if kind == "effort" {
                        queued_effort = Some((switch_request_id, value));
                    } else {
                        queued_model = Some((switch_request_id, value));
                    }
                }
                ConnectionEvent::SettledTurnInterrupt {
                    request_id,
                    execution_id,
                } => {
                    settled_interrupts.push((request_id, execution_id));
                }
                other => retained.push_back(other),
            }
        }
        self.pending = retained;

        let mut applied_any_switch = false;
        let mut applied_request_ids: Vec<String> = Vec::new();
        let mut any_switch_failed = false;
        for (is_model, queued) in [(true, queued_model), (false, queued_effort)] {
            if let Some((switch_request_id, requested)) = queued {
                applied_any_switch = true;
                if self
                    .commit_queued_switch(runtime, is_model, switch_request_id.clone(), requested)
                    .await
                {
                    applied_request_ids.push(switch_request_id);
                } else {
                    any_switch_failed = true;
                }
            }
        }
        if applied_any_switch || !settled_interrupts.is_empty() {
            send_presence(
                self.relay,
                Some("idle"),
                runtime
                    .switch_presence()
                    .pending_model_patch(Some(None))
                    .pending_effort_patch(Some(None)),
            );
        }
        if !settled_interrupts.is_empty() {
            // Standalone turn interrupt must never auto-resume the interrupted turn,
            // while preserving any newer queued channel messages in `self.pending`.
            self.interrupted_turn = None;
            self.owed_resume = None;
            self.awaiting_continuation = None;
            for (request_id, execution_id) in settled_interrupts {
                let _ = self.relay.send_message(
                    protocol::AgentInstanceClientMessage::AgentTurnInterruptResult {
                        request_id,
                        outcome: "interrupted".to_string(),
                        execution_id,
                        error: None,
                    },
                );
            }
        } else if applied_any_switch {
            if any_switch_failed {
                // Never auto-continue when any queued switch failed to apply.
                self.awaiting_continuation = None;
            } else if self.relay.hub_accepts(SWITCH_CONTINUATION)
                && !applied_request_ids.is_empty()
                && let Some(channel_id) = self
                    .last_turn_channel_id
                    .clone()
                    .or_else(|| self.auto_join_channel_id.map(str::to_string))
            {
                self.awaiting_continuation = Some((channel_id, applied_request_ids));
            }
        }
    }

    async fn commit_queued_switch<R: ChannelControlledRuntime>(
        &self,
        runtime: &mut R,
        is_model: bool,
        switch_request_id: String,
        requested: String,
    ) -> bool {
        let outcome = if is_model {
            runtime.request_model_switch(&requested).await
        } else {
            runtime.request_effort_switch(&requested).await
        };
        let succeeded = outcome.is_ok();
        let (current, error) = match outcome {
            Ok(selected) => {
                crate::write_current_run_status(
                    if is_model {
                        "model_selected"
                    } else {
                        "effort_selected"
                    },
                    false,
                    Some(&selected),
                );
                (Some(selected), None)
            }
            Err(err) => (
                if is_model {
                    runtime.current_model()
                } else {
                    runtime.current_effort()
                },
                Some(err),
            ),
        };
        if self
            .relay
            .hub_accepts(protocol::AGENT_RUNTIME_QUEUED_CONTROL_SWITCH)
        {
            let report_id = uuid::Uuid::new_v4().to_string();
            self.relay.send_report(
                report_id.clone(),
                protocol::AgentInstanceClientMessage::AgentControlSwitchApplied {
                    request_id: Some(report_id),
                    switch_request_id,
                    kind: if is_model { "model" } else { "effort" }.to_string(),
                    selected: requested,
                    current,
                    error,
                },
            );
        }
        succeeded
    }

    /// The next input for the loop, or `None` once the event stream closes or
    /// the process is asked to stop. Switch requests and parameter controls are
    /// answered on the way.
    pub(crate) async fn next_input<R: ChannelControlledRuntime>(
        &mut self,
        runtime: &mut R,
    ) -> Option<RunLoopInput> {
        let (relay, agent) = (self.relay, self.agent);
        loop {
            self.settle_turn_boundary(runtime).await;
            if let Some(resume) = self.take_ready_resume() {
                return Some(resume);
            }
            let raw_event = loop {
                if let Some(event) = self.pending.pop_front() {
                    break event;
                }
                let ready = tokio::select! {
                    event = self.next_event() => break event?,
                    ready = runtime.next_background_ready() => ready,
                };
                if ready {
                    runtime.handle_background_ready().await;
                }
            };
            let event = match raw_event {
                // The page this conversation co-writes asks for the Agent's next turn: it runs
                // as a resume of that conversation, whatever the harness. An interrupt that
                // arrives with no turn running has nothing to stop.
                ConnectionEvent::PageCoWrite(PageCoWriteEvent::Turn {
                    channel_id,
                    turn,
                    prompt,
                }) => {
                    // The page asked again while other work ran: only its newest ask is
                    // answered, since each one says how the page is now.
                    if self.pending.iter().any(|event| {
                        matches!(event, ConnectionEvent::PageCoWrite(PageCoWriteEvent::Turn {
                            channel_id: newer, ..
                        }) if *newer == channel_id)
                    }) {
                        continue;
                    }
                    crate::runtime_page_co_write::turn_queued(&channel_id, turn);
                    return Some(RunLoopInput::Resume { channel_id, prompt });
                }
                ConnectionEvent::PageCoWrite(PageCoWriteEvent::Interrupt { .. }) => continue,
                // What the Agent wrote into a page from this conversation did not all reach it:
                // it hears why, as the conversation's next turn.
                ConnectionEvent::PageCoWrite(PageCoWriteEvent::Outcome { channel_id, prompt }) => {
                    return Some(RunLoopInput::Resume { channel_id, prompt });
                }
                ConnectionEvent::Server(
                    protocol::AgentInstanceServerMessage::AgentTurnInterruptRequested {
                        request_id,
                        ..
                    },
                ) => {
                    let _ = relay.send_message(
                        protocol::AgentInstanceClientMessage::AgentTurnInterruptResult {
                            request_id,
                            outcome: "idle".to_string(),
                            execution_id: None,
                            error: None,
                        },
                    );
                    continue;
                }
                event => event,
            };
            if self.page_co_write(&event) {
                continue;
            }
            let interrupted = self.interrupted_turn.is_some();
            let event = match answer_switch_request(relay, runtime, event, interrupted).await {
                SwitchAnswer::NotASwitch(event) => *event,
                // The Hub decides whether the cancelled turn or self-reconfigure
                // continues and words its input; this loop accepts only a matching
                // request_id continuation frame.
                SwitchAnswer::Switched {
                    request_id,
                    selection,
                } if relay.hub_accepts(SWITCH_CONTINUATION) => {
                    if let Some(channel_id) = self.interrupted_turn.take() {
                        self.awaiting_continuation = Some((channel_id, vec![request_id]));
                    } else if let Some((_, switches)) = self.awaiting_continuation.as_mut() {
                        switches.push(request_id);
                    } else if selection.is_some()
                        && let Some(channel_id) = self
                            .last_turn_channel_id
                            .clone()
                            .or_else(|| self.auto_join_channel_id.map(str::to_string))
                    {
                        self.awaiting_continuation = Some((channel_id, vec![request_id]));
                    }
                    continue;
                }
                // A refused switch cancelled the turn all the same, so the
                // work resumes either way, on whatever is selected now.
                SwitchAnswer::Switched { selection, .. } => {
                    if let Some(channel_id) = self.interrupted_turn.take() {
                        self.owed_resume = Some((channel_id, Vec::new()));
                    }
                    if let (Some((_, selections)), Some(selection)) =
                        (self.owed_resume.as_mut(), selection)
                    {
                        selections.push(selection);
                    }
                    continue;
                }
            };
            if let Some(continuation) = self.continuation(&event) {
                match continuation {
                    Some(resume) => return Some(resume),
                    None => continue,
                }
            }
            if !is_channel_delivery_connection_event(&event) {
                return Some(RunLoopInput::Event(Box::new(event)));
            }
            let Some((channel_id, messages)) = next_channel_delivery(
                event,
                self.auto_join_channel_id,
                agent,
                &mut self.rx,
                &mut self.pending,
            )
            .await
            else {
                continue;
            };
            if let Some(command) = crate::single_message_parameter_control(&messages, agent) {
                let requested = command.clone();
                let outcome = runtime
                    .parameter_control(command, &messages[0], agent)
                    .await;
                ack_inbound_channel_messages(relay, &messages);
                send_presence(relay, Some("idle"), runtime.parameter_presence());
                crate::harness_parameters::report_parameter_control(
                    relay,
                    &channel_id,
                    &messages[0].message_id,
                    &requested,
                    &runtime.parameter_catalog(),
                    requested
                        .as_ref()
                        .ok()
                        .and_then(|(id, _)| runtime.pending_parameter_selection(id)),
                    outcome,
                )
                .await;
                continue;
            }
            let passthrough = crate::single_message_slash_passthrough(&messages, agent);
            // The newer message is the next turn; the cancelled one is not
            // resumed behind it.
            self.interrupted_turn = None;
            self.owed_resume = None;
            self.awaiting_continuation = None;
            return Some(RunLoopInput::Delivery {
                channel_id,
                messages,
                passthrough,
            });
        }
    }
}

enum SwitchAnswer {
    NotASwitch(Box<ConnectionEvent>),
    /// A switch was answered; carries what it selected, e.g. "model `x`",
    /// or nothing when it was refused, and the request it answered.
    Switched {
        selection: Option<String>,
        request_id: String,
    },
}

/// The Hub capability that decides and words a switch's continuation.
const SWITCH_CONTINUATION: &str = "switch_continuation";

/// The runtime capability that takes that continuation as an
/// `agent_switch_continuation` frame rather than a Channel message.
pub(crate) const SWITCH_CONTINUATION_FRAME: &str = "switch_continuation_frame";

fn switch_result_message(
    is_model: bool,
    request_id: String,
    selected: Option<String>,
    error: Option<String>,
    interrupted_turn: Option<bool>,
    queued: Option<bool>,
) -> protocol::AgentInstanceClientMessage {
    if is_model {
        protocol::AgentInstanceClientMessage::AgentModelSwitchResult {
            request_id,
            model: selected,
            error,
            interrupted_turn,
            queued,
        }
    } else {
        protocol::AgentInstanceClientMessage::AgentEffortSwitchResult {
            request_id,
            effort: selected,
            error,
            interrupted_turn,
            queued,
        }
    }
}

/// Answer a model or effort switch request; any other event is handed back.
///
/// Each runtime resolves the selection its own way and updates its own
/// presentation state, but what follows an accepted switch is one fact for all
/// of them: record the selection, report `idle` with the presence the switch
/// produced, then answer the request.
async fn answer_switch_request<R: ChannelControlledRuntime>(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    runtime: &mut R,
    event: ConnectionEvent,
    interrupted_turn: bool,
) -> SwitchAnswer {
    let (is_model, request_id, outcome) = match event {
        ConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::AgentModelSwitchRequested { request_id, model },
        ) => (true, request_id, runtime.request_model_switch(&model).await),
        ConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::AgentEffortSwitchRequested { request_id, effort },
        ) => (
            false,
            request_id,
            runtime.request_effort_switch(&effort).await,
        ),
        event => return SwitchAnswer::NotASwitch(Box::new(event)),
    };
    let (selected, error) = match outcome {
        Ok(selected) => {
            let status = if is_model {
                "model_selected"
            } else {
                "effort_selected"
            };
            crate::write_current_run_status(status, false, Some(&selected));
            send_presence(
                relay,
                Some("idle"),
                runtime
                    .switch_presence()
                    .pending_model_patch(if is_model { Some(None) } else { None })
                    .pending_effort_patch(if !is_model { Some(None) } else { None }),
            );
            (Some(selected), None)
        }
        Err(error) => (None, Some(error)),
    };
    let answer = SwitchAnswer::Switched {
        selection: selected
            .as_ref()
            .map(|selected| format!("{} `{selected}`", if is_model { "model" } else { "effort" })),
        request_id: request_id.clone(),
    };
    let interrupted_turn = interrupted_turn.then_some(true);
    let _ = relay.send_message(switch_result_message(
        is_model,
        request_id,
        selected,
        error,
        interrupted_turn,
        None,
    ));
    answer
}

/// Queue a model or effort switch arriving while a turn is active without
/// interrupting the turn (requires Hub `queued_control_switch_v1`).
///
/// Selecting the currently active value cancels any queued switch instead of
/// queuing a no-op. Returns `true` when the event was handled and consumed.
pub(crate) fn handle_busy_control_switch_event(
    relay: Option<&agent_instance_connection::AgentInstanceConnectionClient>,
    event: &ConnectionEvent,
    current_model: Option<&str>,
    current_effort: Option<&str>,
    pending_events: &mut VecDeque<ConnectionEvent>,
) -> bool {
    let Some(relay) = relay else {
        return false;
    };
    if !relay.hub_accepts(protocol::AGENT_RUNTIME_QUEUED_CONTROL_SWITCH) {
        return false;
    }
    let (is_model, request_id, value) = match event {
        ConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::AgentModelSwitchRequested { request_id, model },
        ) => (true, request_id.clone(), model.clone()),
        ConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::AgentEffortSwitchRequested { request_id, effort },
        ) => (false, request_id.clone(), effort.clone()),
        _ => return false,
    };
    let current = if is_model {
        current_model
    } else {
        current_effort
    };
    let cancels_pending = current.is_some_and(|active| active.eq_ignore_ascii_case(&value));
    let mut kept = VecDeque::with_capacity(pending_events.len());
    let mut dropped = Vec::new();
    while let Some(queued) = pending_events.pop_front() {
        let should_drop = matches!(
            &queued,
            ConnectionEvent::QueuedControlSwitch { kind, .. }
                if kind == "effort" || (is_model && kind == "model")
        );
        if should_drop {
            if let ConnectionEvent::QueuedControlSwitch {
                switch_request_id,
                kind,
                value: dropped_value,
            } = queued
            {
                dropped.push((switch_request_id, kind, dropped_value));
            }
        } else {
            kept.push_back(queued);
        }
    }
    *pending_events = kept;
    let drop_reason = if cancels_pending {
        "cancelled"
    } else {
        "superseded"
    };
    for (dropped_request_id, dropped_kind, dropped_value) in dropped {
        let retained = if dropped_kind == "model" {
            current_model
        } else {
            current_effort
        };
        let _ = relay.send_message(
            protocol::AgentInstanceClientMessage::AgentControlSwitchApplied {
                request_id: Some(format!("control-switch-dropped-{}", uuid::Uuid::new_v4())),
                switch_request_id: dropped_request_id,
                kind: dropped_kind,
                selected: dropped_value,
                current: retained.map(str::to_string),
                error: Some(drop_reason.to_string()),
            },
        );
    }
    let pending_value = (!cancels_pending).then(|| value.clone());
    let patch = if is_model {
        PresencePatch::default()
            .pending_model_patch(Some(pending_value))
            .pending_effort_patch(Some(None))
    } else {
        PresencePatch::default().pending_effort_patch(Some(pending_value))
    };
    send_presence(relay, Some("busy"), patch);
    if !cancels_pending {
        pending_events.push_back(ConnectionEvent::QueuedControlSwitch {
            switch_request_id: request_id.clone(),
            kind: if is_model { "model" } else { "effort" }.to_string(),
            value: value.clone(),
        });
    }
    let _ = relay.send_message(switch_result_message(
        is_model,
        request_id,
        Some(value),
        None,
        None,
        (!cancels_pending).then_some(true),
    ));
    true
}

/// Extract the request id if `event` is a standalone turn interrupt targeting
/// `bound_channel_id`.
pub(crate) fn active_turn_interrupt_request(
    event: &ConnectionEvent,
    bound_channel_id: Option<&str>,
) -> Option<String> {
    let ConnectionEvent::Server(
        protocol::AgentInstanceServerMessage::AgentTurnInterruptRequested {
            request_id,
            channel_id,
            ..
        },
    ) = event
    else {
        return None;
    };
    if bound_channel_id.is_some_and(|bound| bound != channel_id) {
        return None;
    }
    Some(request_id.clone())
}

/// Await a turn while relay events keep arriving, giving `on_event` mutable
/// access to `pending_events` so busy control switches and standalone turn
/// interrupts can record turn-boundary work without interrupting or losing
/// queued messages.
#[cfg(test)]
pub(crate) async fn await_turn_with_event_queue<T>(
    turn: impl Future<Output = T>,
    event_rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending_events: &mut VecDeque<ConnectionEvent>,
    on_event: impl AsyncFnMut(&ConnectionEvent, &mut VecDeque<ConnectionEvent>) -> bool,
) -> T {
    await_turn_with_event_queue_and_tick(
        turn,
        event_rx,
        pending_events,
        None,
        on_event,
        async || {},
    )
    .await
}

/// Await an active turn while also running a periodic live-sync watchdog tick
/// on runtimes that genuinely inject mid-turn steers (Antigravity ACP, Claude).
///
/// If a `ShutdownRequested` frame arrives (or is already queued), `on_event`
/// cancels the active turn and a bounded shutdown grace timer ensures a harness
/// that ignores cancel cannot keep running in the background; returns `None` if
/// the grace window expires before the turn settles.
pub(crate) async fn await_turn_with_live_sync_or_shutdown<T, I: ActiveTurnInterrupter>(
    turn: impl Future<Output = T>,
    event_rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending_events: &mut VecDeque<ConnectionEvent>,
    channel_id: Option<&str>,
    interrupter: &I,
    shutdown_grace: std::time::Duration,
    on_event: impl AsyncFnMut(&ConnectionEvent, &mut VecDeque<ConnectionEvent>) -> bool,
) -> Option<T> {
    let tick_interval = (channel_id.is_some() && interrupter.supports_live_sync_nudge())
        .then_some(crate::runtime_live_sync::LIVE_SYNC_CHECK_INTERVAL);
    await_turn_with_event_queue_tick_and_shutdown_grace(
        turn,
        event_rx,
        pending_events,
        tick_interval,
        Some(shutdown_grace),
        on_event,
        async || {
            let Some(channel_id) = channel_id else {
                return;
            };
            if !interrupter.supports_live_sync_nudge() || interrupter.has_parked_questions() {
                return;
            }
            if let Some(nudge) = crate::runtime_live_output::take_live_sync_nudge(channel_id) {
                let _ = interrupter.steer_live_sync_nudge(&nudge).await;
            }
        },
    )
    .await
}

#[cfg(test)]
async fn await_turn_with_event_queue_and_tick<T>(
    turn: impl Future<Output = T>,
    event_rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending_events: &mut VecDeque<ConnectionEvent>,
    tick_interval: Option<std::time::Duration>,
    on_event: impl AsyncFnMut(&ConnectionEvent, &mut VecDeque<ConnectionEvent>) -> bool,
    on_tick: impl AsyncFnMut(),
) -> T {
    await_turn_with_event_queue_tick_and_shutdown_grace(
        turn,
        event_rx,
        pending_events,
        tick_interval,
        None,
        on_event,
        on_tick,
    )
    .await
    .expect("unbounded turn await never expires without a shutdown grace duration")
}

async fn await_turn_with_event_queue_tick_and_shutdown_grace<T>(
    turn: impl Future<Output = T>,
    event_rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending_events: &mut VecDeque<ConnectionEvent>,
    tick_interval: Option<std::time::Duration>,
    shutdown_grace: Option<std::time::Duration>,
    mut on_event: impl AsyncFnMut(&ConnectionEvent, &mut VecDeque<ConnectionEvent>) -> bool,
    mut on_tick: impl AsyncFnMut(),
) -> Option<T> {
    tokio::pin!(turn);
    let mut relay_events_open = true;
    let mut ticker = tick_interval.map(crate::runtime_live_sync::live_sync_interval);
    let mut shutdown_deadline: Option<std::pin::Pin<Box<tokio::time::Sleep>>> =
        if pending_events.iter().any(is_shutdown_requested_event) {
            shutdown_grace.map(|grace| Box::pin(tokio::time::sleep(grace)))
        } else {
            None
        };
    loop {
        tokio::select! {
            biased;
            result = &mut turn => return Some(result),
            _ = async {
                if let Some(deadline) = shutdown_deadline.as_mut() {
                    deadline.await;
                }
            }, if shutdown_deadline.is_some() => {
                return None;
            }
            _ = async {
                if let Some(interval) = ticker.as_mut() {
                    interval.tick().await;
                }
            }, if ticker.is_some() => {
                let tick_work = on_tick();
                tokio::pin!(tick_work);
                tokio::select! {
                    biased;
                    () = &mut tick_work => {}
                    result = &mut turn => return Some(result),
                }
            }
            event = event_rx.recv(), if relay_events_open => match event {
                Some(event) => {
                    let is_shutdown = is_shutdown_requested_event(&event);
                    let (consumed, completed) = {
                        let handling = on_event(&event, pending_events);
                        tokio::pin!(handling);
                        tokio::select! {
                            biased;
                            consumed = &mut handling => (consumed, None),
                            result = &mut turn => (handling.await, Some(result)),
                        }
                    };
                    if !consumed {
                        pending_events.push_back(event);
                    }
                    if let Some(result) = completed {
                        return Some(result);
                    }
                    if is_shutdown && let Some(grace) = shutdown_grace {
                        shutdown_deadline.get_or_insert_with(|| Box::pin(tokio::time::sleep(grace)));
                    }
                }
                None => relay_events_open = false,
            },
        }
    }
}

/// Await a turn while relay events keep arriving.
#[cfg(test)]
pub(crate) async fn await_turn_with_events<T>(
    turn: impl Future<Output = T>,
    event_rx: &mut mpsc::UnboundedReceiver<ConnectionEvent>,
    pending_events: &mut VecDeque<ConnectionEvent>,
    mut on_event: impl AsyncFnMut(&ConnectionEvent) -> bool,
) -> T {
    await_turn_with_event_queue(turn, event_rx, pending_events, async |event, _| {
        on_event(event).await
    })
    .await
}

/// Re-registration resets the Hub's in-memory status to online, so a turn
/// whose connection comes back re-asserts `busy` once at that boundary;
/// unchanged state must not generate periodic presence traffic. Returns
/// whether `event` was that reconnect.
pub(crate) fn reassert_busy_on_reconnect(
    event: &ConnectionEvent,
    relay: Option<&agent_instance_connection::AgentInstanceConnectionClient>,
    channel_id: Option<&str>,
    busy: impl FnOnce() -> PresencePatch,
) -> bool {
    let ConnectionEvent::Reconnected {
        agent: reconnected_agent,
        ..
    } = event
    else {
        return false;
    };
    if let Some(relay) = relay {
        emit_agent_connection_reconnected_lifecycle(relay, channel_id, reconnected_agent);
        send_presence(relay, Some("busy"), busy());
    }
    true
}

/// Active-turn controls shared across streaming backends (Claude and ACP):
/// answering pending questions, steering a message into the running turn, and
/// interrupting the turn.
pub(crate) trait ActiveTurnInterrupter {
    fn can_steer(&self) -> bool {
        true
    }
    fn has_parked_questions(&self) -> bool {
        false
    }
    /// True only when steering genuinely injects into the running turn (not
    /// queued behind turn completion like Grok ACP), making internal live-sync
    /// nudges safe to send mid-turn.
    fn supports_live_sync_nudge(&self) -> bool {
        false
    }
    /// True when `steer_allowed` in-place block edits should stay queued in
    /// `pending` until the active turn ends rather than being pushed mid-turn
    /// into a backend that only queues concurrent prompts FIFO (e.g. Grok ACP).
    /// Keeping rapid auto-saved edits in `pending` avoids cancelling the active
    /// turn while letting `coalesce_same_block_edits` collapse them into a single diff.
    fn queues_edit_steer_until_turn_end(&self) -> bool {
        false
    }
    async fn steer_live_sync_nudge(&self, _text: &str) -> error::Result<bool> {
        Ok(false)
    }
    async fn answer_question(
        &self,
        reply: &crate::runtime_harness_questions::QuestionnaireReply,
    ) -> bool;
    async fn cancel_questions_with_reason(&self, reason: Option<&str>);
    async fn cancel_questions(&self) {
        self.cancel_questions_with_reason(None).await;
    }
    async fn steer_active_turn_blocks(&self, blocks: Vec<serde_json::Value>)
    -> error::Result<bool>;
    /// Steer an inbound event into the running turn, retaining enough context
    /// for backends whose steer fails asynchronously (such as ACP) to re-queue
    /// the original event on the next turn without losing it.
    async fn steer_active_turn_event(
        &self,
        _event: &ConnectionEvent,
        _source_message_id: Option<&str>,
        blocks: Vec<serde_json::Value>,
    ) -> error::Result<bool> {
        self.steer_active_turn_blocks(blocks).await
    }
    async fn interrupt_active_turn(&self) -> error::Result<()>;
}

fn event_is_block_edit(event: &ConnectionEvent) -> bool {
    matches!(
        event,
        ConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            | protocol::AgentInstanceServerMessage::ChannelHistoryReplay { message, .. }
        ) if message.edited_at.is_some()
    )
}

/// Handle a relay event arriving while a streaming turn is running: reconnect
/// busy re-assertion, busy-queued model/effort switches, standalone turn
/// interrupt, questionnaire reply, mid-turn message steering, and
/// active-turn interruption. Returns `true` when the event is consumed.
#[allow(clippy::too_many_arguments)]
pub(crate) async fn handle_active_turn_event<I: ActiveTurnInterrupter>(
    event: &ConnectionEvent,
    interrupter: &I,
    relay: Option<&agent_instance_connection::AgentInstanceConnectionClient>,
    channel_id: Option<&str>,
    agent: &protocol::SerializedAgent,
    runtime_state: &crate::AgentRuntimeStateTracker,
    latest_usage: &Option<protocol::LlmUsage>,
    interrupt_history_replay: bool,
    harness_label: &str,
    current_model: Option<&str>,
    current_effort: Option<&str>,
    pending: &mut VecDeque<ConnectionEvent>,
    materialized_inbound_images: &mut Vec<crate::LocalImageFiles>,
    build_steer_blocks: impl Fn(
        &str,
        Option<&[protocol::ChannelAttachment]>,
        Option<&[std::path::PathBuf]>,
    ) -> Vec<serde_json::Value>,
) -> bool {
    if is_shutdown_requested_event(event) {
        interrupter
            .cancel_questions_with_reason(Some("shutdown"))
            .await;
        if let Err(err) = interrupter.interrupt_active_turn().await {
            eprintln!(
                "{} {harness_label} shutdown interrupt failed: {err}",
                "⚠".yellow().bold()
            );
        }
        return false;
    }
    if reassert_busy_on_reconnect(event, relay, channel_id, || {
        PresencePatch::usage(latest_usage.clone()).runtime_state(Some(runtime_state.snapshot()))
    }) {
        return true;
    }
    if handle_busy_control_switch_event(relay, event, current_model, current_effort, pending) {
        return true;
    }
    if let Some(interrupt_request_id) = active_turn_interrupt_request(event, channel_id) {
        interrupter
            .cancel_questions_with_reason(Some("interrupted"))
            .await;
        match interrupter.interrupt_active_turn().await {
            Ok(()) => {
                pending.push_back(ConnectionEvent::SettledTurnInterrupt {
                    request_id: interrupt_request_id,
                    execution_id: None,
                });
            }
            Err(err) => {
                eprintln!(
                    "{} {harness_label} interrupt failed: {err}",
                    "⚠".yellow().bold()
                );
                if let Some(relay) = relay {
                    let _ = relay.send_message(
                        protocol::AgentInstanceClientMessage::AgentTurnInterruptResult {
                            request_id: interrupt_request_id,
                            outcome: "error".to_string(),
                            execution_id: None,
                            error: Some(err.to_string()),
                        },
                    );
                }
            }
        }
        return true;
    }
    if let Some(reply) = crate::runtime_harness_questions::questionnaire_reply(event) {
        let answered = interrupter.answer_question(&reply).await;
        if answered || reply.inbox_id.is_some() {
            if let Some(relay) = relay {
                crate::runtime_harness_questions::ack_questionnaire_reply(relay, &reply);
            }
            return true;
        }
    }
    if interrupter.supports_live_sync_nudge()
        && !interrupter.has_parked_questions()
        && let ConnectionEvent::PageCoWrite(
            xmatrix_cli_core::page_co_write::PageCoWriteEvent::Outcome {
                channel_id: outcome_channel,
                prompt,
            },
        ) = event
        && channel_id.is_none_or(|bound| bound == outcome_channel)
    {
        let steer_blocks = build_steer_blocks(prompt, None, None);
        match interrupter
            .steer_active_turn_event(event, None, steer_blocks)
            .await
        {
            Ok(true) => return true,
            Ok(false) => {}
            Err(err) => eprintln!(
                "{} {harness_label} local outcome steer failed: {err}; deferring until turn end",
                "⚠".yellow().bold()
            ),
        }
    }
    if interrupter.can_steer()
        && let Some(message) =
            crate::active_turn_steer_message(event, channel_id, agent, interrupt_history_replay)
    {
        interrupter.cancel_questions().await;
        if event_is_block_edit(event) && interrupter.queues_edit_steer_until_turn_end() {
            return false;
        }
        let (input, inbound_images, newly_joined_source_id) =
            crate::prepare_steered_turn_input(&message, agent, relay, runtime_state).await;
        let steer_blocks = build_steer_blocks(
            &input,
            message.attachments.as_deref(),
            inbound_images
                .as_ref()
                .map(crate::LocalImageFiles::image_paths),
        );
        if let Some(files) = inbound_images.filter(|files| !files.paths().is_empty()) {
            materialized_inbound_images.push(files);
        }
        match interrupter
            .steer_active_turn_event(event, newly_joined_source_id.as_deref(), steer_blocks)
            .await
        {
            Ok(true) => {
                if let Some(channel_id) = channel_id {
                    crate::runtime_live_output::note_external_steer(channel_id);
                }
                if let Some(relay) = relay {
                    crate::ack_inbound_channel_messages(relay, std::slice::from_ref(&message));
                }
                return true;
            }
            Ok(false) => {
                if let Some(msg_id) = newly_joined_source_id.as_deref() {
                    runtime_state.unjoin_message_turn_source(msg_id);
                }
            }
            Err(err) => {
                if let Some(msg_id) = newly_joined_source_id.as_deref() {
                    runtime_state.unjoin_message_turn_source(msg_id);
                }
                eprintln!(
                    "{} {harness_label} steer failed: {err}; interrupting instead",
                    "⚠".yellow().bold()
                );
            }
        }
    }
    if crate::event_requests_active_turn_interrupt_with_replay(
        event,
        channel_id,
        Some(agent.id.as_str()),
        interrupt_history_replay,
    ) {
        interrupter.cancel_questions().await;
        if let Err(err) = interrupter.interrupt_active_turn().await {
            eprintln!(
                "{} {harness_label} interrupt failed: {err}",
                "⚠".yellow().bold()
            );
        }
    }
    false
}

/// Shared gating for queued/mid-turn local `xmatrix goal` self-commands across
/// Claude and ACP run loops. Returns `true` when the command should be dispatched.
pub(crate) fn should_dispatch_local_goal_command(
    body: &str,
    command: &crate::GoalCommand,
    current_goal: Option<&protocol::AgentGoalStatus>,
    last_goal_command: Option<&crate::GoalCommand>,
    context_label: &str,
) -> bool {
    match crate::runtime_goal_inbox::decide_local_goal_command(
        command,
        current_goal,
        last_goal_command,
    ) {
        crate::runtime_goal_inbox::LocalGoalDispatchDecision::Dispatch => true,
        decision => {
            eprintln!(
                "{} Ignoring redundant {context_label} self-command `{body}` ({})",
                "○".cyan().bold(),
                decision.label()
            );
            false
        }
    }
}

/// Shared idle-loop questionnaire reply dispatch across Claude, Codex, and ACP.
/// Returns `true` when `event` carried a questionnaire reply that was consumed.
pub(crate) async fn handle_idle_questionnaire_event<Fut>(
    event: &ConnectionEvent,
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    answer: impl FnOnce(crate::runtime_harness_questions::QuestionnaireReply) -> Fut,
) -> bool
where
    Fut: Future<Output = bool>,
{
    let Some(reply) = crate::runtime_harness_questions::questionnaire_reply(event) else {
        return false;
    };
    let inbox = reply.inbox_id.is_some();
    let answered = answer(reply.clone()).await;
    if answered || inbox {
        crate::runtime_harness_questions::ack_questionnaire_reply(relay, &reply);
        return true;
    }
    false
}

/// Validate startup `requested_parameters` against a harness's advertised catalog,
/// rejecting reserved parameter IDs (e.g. `model`/`effort`) before mutating state.
pub(crate) fn validate_startup_parameters(
    catalog: &[protocol::HarnessParameter],
    requested: &std::collections::BTreeMap<String, String>,
    is_reserved: impl Fn(&str) -> bool,
    reserved_error: &str,
) -> error::Result<()> {
    for (id, value) in requested {
        if is_reserved(id) {
            return Err(crate::CliError::Launch(reserved_error.into()));
        }
        crate::harness_parameters::validate(catalog, id, value).map_err(crate::CliError::Launch)?;
    }
    Ok(())
}
