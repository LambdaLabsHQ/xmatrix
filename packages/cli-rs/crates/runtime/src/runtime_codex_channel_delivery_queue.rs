#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum HeadlessRuntimeBoundary {
    PromptIdle,
    ClaudeToolUse,
    ClaudeToolResult,
    ClaudeResult,
}

fn claude_stream_boundaries_from_line(line: &str) -> Vec<HeadlessRuntimeBoundary> {
    let Ok(value) = serde_json::from_str::<Value>(line.trim()) else {
        return Vec::new();
    };

    match value.get("type").and_then(Value::as_str) {
        Some("assistant") => {
            let has_tool_use = value
                .get("message")
                .and_then(|message| message.get("content"))
                .and_then(Value::as_array)
                .map(|content| content.iter().any(claude_is_tool_use_block))
                .unwrap_or(false);
            if has_tool_use {
                vec![HeadlessRuntimeBoundary::ClaudeToolUse]
            } else {
                Vec::new()
            }
        }
        Some("user") => {
            let tool_results = value
                .get("message")
                .and_then(|message| message.get("content"))
                .and_then(Value::as_array)
                .map(|content| {
                    content
                        .iter()
                        .filter(|block| {
                            block.get("type").and_then(Value::as_str) == Some("tool_result")
                        })
                        .count()
                })
                .unwrap_or(0);
            vec![HeadlessRuntimeBoundary::ClaudeToolResult; tool_results]
        }
        Some("result") => vec![HeadlessRuntimeBoundary::ClaudeResult],
        _ => Vec::new(),
    }
}

async fn flush_headless_delivery_queue(
    pending: &mut VecDeque<String>,
    pty_writer: &Arc<Mutex<Box<dyn Write + Send>>>,
    downstream_kkp_flags: &Arc<AtomicU32>,
) -> bool {
    if pending.is_empty() {
        return false;
    }

    let mut payloads = Vec::with_capacity(pending.len());
    while let Some(payload) = pending.pop_front() {
        payloads.push(payload);
    }

    let payload = if payloads.len() == 1 {
        payloads.remove(0)
    } else {
        format!(
            "Buffered xMatrix messages delivered at a safe boundary:\n\n{}",
            payloads.join("\n---\n")
        )
    };
    inject_remote_submission(pty_writer, downstream_kkp_flags, &payload).await;
    true
}

struct InboundChannelMessage {
    message_id: String,
    channel_id: String,
    sequence: Option<u64>,
    entity_version: Option<u64>,
    body_hash: Option<String>,
    from: protocol::MessageSender,
    body: String,
    previous_body: Option<String>,
    reply_to_message_id: Option<String>,
    after_message_id: Option<String>,
    parent_message_id: Option<String>,
    reply_to: Option<protocol::ChannelReplyContext>,
    attachments: Option<Vec<protocol::ChannelAttachment>>,
    metadata: Option<serde_json::Value>,
    /// The Hub's rendering of this message for a turn (`prompt` on its frame).
    hub_prompt: Option<String>,
}

fn parse_inline_comment_target(body: &str) -> Option<&str> {
    let rest = body.strip_prefix("```comment")?;
    let rest = rest.trim_start_matches([' ', '\t']);
    let rest = rest
        .strip_prefix("\r\n")
        .or_else(|| rest.strip_prefix('\n'))?;
    let mut target = None;
    for line in rest.lines() {
        if line.trim() == "```" {
            return target;
        }
        if let Some((key, value)) = line.split_once(':')
            && key.trim().eq_ignore_ascii_case("target")
        {
            let value = value.trim();
            if !value.is_empty() {
                target = Some(value);
            }
        }
    }
    None
}

impl InboundChannelMessage {
    fn is_inline_comment_turn(&self) -> bool {
        parse_inline_comment_target(&self.body).is_some()
            || self.hub_prompt.as_deref().is_some_and(|prompt| {
                prompt.contains("[xMatrix document placement]") && prompt.contains("inline comment ")
            })
    }

    fn reply_anchor(&self) -> Option<crate::runtime_live_output::ReplyAnchor<'_>> {
        use crate::runtime_live_output::ReplyAnchor;
        let id = self.message_id.trim();
        if id.is_empty() || protocol::is_inbox_instruction(id) {
            return None;
        }
        if self.is_inline_comment_turn() || self.parent_message_id.is_some() {
            // `under` on a child appends to its parent's entire group; for inline
            // comments, `after:<id>` keeps a default `edit:self` inside the thread
            // instead of dumping it at the Channel tail.
            Some(ReplyAnchor::After(id))
        } else {
            Some(ReplyAnchor::Under(id))
        }
    }

    // Several independent fresh tail messages may share a turn. Revisions of
    // one passage must stay together even across the initial v1 -> v2 boundary.
    fn new_tail(&self) -> bool {
        self.parent_message_id.is_none()
            && self.after_message_id.is_none()
            && self.entity_version.unwrap_or(1) <= 1
    }

    /// This message as `agent` reads it in a turn prompt. The first message
    /// of a turn also carries what its channel saw as context since the last
    /// one, which is taken here so the run reads it once, and the run has
    /// now read its channel through the newest of them.
    fn prompt_text(
        &self,
        agent: &protocol::SerializedAgent,
        local_files: Option<&LocalImageFiles>,
    ) -> String {
        let mut text = match &self.hub_prompt {
            // The Hub wrote the message; this machine adds only where it put its files.
            Some(prompt) => format!(
                "{prompt}{}",
                local_copies_block(self.attachments.as_deref(), local_files)
            ),
            None => format_incoming_channel_message_delivered_at(
                xmatrix_cli_core::instant::now_utc_rfc3339().as_deref(),
                IncomingChannelMessage {
                    channel_label: &self.channel_id,
                    message_id: Some(&self.message_id),
                    reply_to_message_id: self.reply_to_message_id.as_deref(),
                    after_message_id: self.after_message_id.as_deref(),
                    parent_message_id: self.parent_message_id.as_deref(),
                    reply_to: self.reply_to.as_ref(),
                    reply_to_current_agent: reply_to_current_agent(self.reply_to.as_ref(), agent),
                    from: &self.from,
                    metadata: self.metadata.as_ref(),
                    body: &self.body,
                    attachments: self.attachments.as_deref(),
                    local_files,
                },
            ),
        };
        if let Some(prev) = self.previous_body.as_deref()
            && let Some(diff) =
                runtime_channel_history_bootstrap::format_compact_edit_diff(prev, &self.body)
        {
            text.push_str("\n\n[Edit diff]\n");
            text.push_str(&diff);
        }
        // Exclude the waking message itself when a prior `channel_message_updated`
        // for the same (or older) version landed right before this turn, while
        // preserving a strictly newer contextual edit (`entry.entity_version > self.entity_version`).
        let context: Vec<_> = agent_instance_connection::take_context_for_next_turn(&self.channel_id)
            .into_iter()
            .filter(|entry| {
                entry.message_id != self.message_id
                    || matches!(
                        (entry.entity_version, self.entity_version),
                        (Some(ctx_ver), Some(work_ver)) if ctx_ver > work_ver
                    )
            })
            .collect();
        let evicted = agent_instance_connection::take_context_evicted_count(&self.channel_id);
        let context = runtime_channel_history_bootstrap::render_channel_context_block_with_evictions(
            &self.channel_id,
            &context,
            xmatrix_cli_core::instant::now_utc_rfc3339().as_deref(),
            evicted,
        );
        if self.hub_prompt.is_none()
            && let Some(anchor) = self.reply_anchor()
        {
            if let Some(target_id) = parse_inline_comment_target(&self.body) {
                text.push_str(&format!(
                    "\n\n[xMatrix document placement] This message is inline comment {} on block {target_id}. ALWAYS reply inside the original comment thread using `⟦doc comment reply:{}⟧`, even when you also edit the main body or resolve it. Only update the main body when needed, and only at the relevant anchored spot (`⟦doc patch:{target_id}⟧` / `⟦doc edit:{target_id}⟧` or `⟦doc under:{target_id}⟧` — never `⟦doc append⟧` to unrelated body). If you changed the body, include a link to the changed location (`[label](#doc:{target_id})`, `#section:<slug>`, or `page:<id>#<section>`) in your comment reply; decide for yourself whether to mark `⟦doc comment resolve:{}⟧` — resolved comments and replies disappear from the document flow, so keep it open if the human should still read this thread, and resolve it once the outcome is in the main body or no further human action is needed. Check `xmatrix channel history {} --order position` if uncertain.",
                    self.message_id, self.message_id, self.message_id, self.channel_id
                ));
            } else {
                let (placement, source) = anchor.marker();
                text.push_str(&format!(
                    "\n\n[xMatrix document placement] Check current passages with xmatrix channel history {} --order position. Update affected passages in place when an earlier block changed. For new material here use ⟦doc {placement}:{source}⟧ (or append at the tail if newer turns already follow it); do not back-patch above newer turns.",
                    self.channel_id
                ));
            }
        }
        let text = match crate::runtime_marked_reply::take_receipts(&self.channel_id) {
            Some(receipts) => format!("{receipts}\n\n{text}"),
            None => text,
        };
        match context {
            Some(context) => format!("{context}\n\n{text}"),
            None => text,
        }
    }

}

/// One turn prompt for a delivered batch whose images stay as links.
fn inbound_channel_batch_prompt(
    messages: &[InboundChannelMessage],
    agent: &protocol::SerializedAgent,
) -> String {
    combined_inbound_channel_prompt(
        messages
            .iter()
            .map(|message| message.prompt_text(agent, None))
            .collect(),
    )
}

/// The message a batch's turn status and execution are recorded against.
fn primary_inbound_message_id(messages: &[InboundChannelMessage]) -> String {
    messages
        .first()
        .map(|message| message.message_id.clone())
        .unwrap_or_default()
}

fn ack_inbound_channel_messages(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    messages: &[InboundChannelMessage],
) {
    for message in messages {
        let _ = relay.ack_channel_message(
            message.message_id.clone(),
            message.channel_id.clone(),
            message.sequence,
        );
    }
}

fn inbound_channel_message_from_event(
    event: agent_instance_connection::AgentInstanceConnectionEvent,
) -> Result<InboundChannelMessage, agent_instance_connection::AgentInstanceConnectionEvent> {
    match event {
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived {
                message, prompt, ..
            }
            | protocol::AgentInstanceServerMessage::ChannelHistoryReplay {
                message, prompt, ..
            },
        ) => {
            // The frame carries the message nested; unpack it once here so the
            // delivery this runtime acts on is the message itself.
            let protocol::ChannelMessage {
                message_id,
                channel_id,
                sequence,
                entity_version,
                body_hash,
                from,
                body,
                previous_body,
                reply_to_message_id,
                after_message_id,
                parent_message_id,
                reply_to,
                mut attachments,
                metadata,
                ..
            } = message;
            if let Some(ref mut attachments) = attachments {
                for attachment in attachments {
                    if attachment.channel_id.is_none() {
                        attachment.channel_id = Some(channel_id.clone());
                    }
                    if attachment.message_id.is_none() {
                        attachment.message_id = Some(message_id.clone());
                    }
                }
            }
            crate::runtime_marked_reply::remember_channel_block(
                &channel_id,
                &message_id,
                sequence,
                Some(&body),
            );
            Ok(InboundChannelMessage {
                message_id,
                channel_id,
                sequence,
                entity_version,
                body_hash,
                from,
                body,
                previous_body,
                reply_to_message_id,
                after_message_id,
                parent_message_id,
                reply_to,
                attachments,
                metadata,
                hub_prompt: prompt.filter(|prompt| !prompt.trim().is_empty()),
            })
        }
        other => Err(other),
    }
}

enum ChannelDeliveryPrep {
    Continue,
    Ready {
        primary_channel_id: String,
        inbound_messages: Vec<InboundChannelMessage>,
    },
}

/// One channel-delivery ceremony for every vendor run loop: `None` when the
/// event carried nothing for this run, else the batch to deliver.
async fn next_channel_delivery(
    event: agent_instance_connection::AgentInstanceConnectionEvent,
    auto_join_channel_id: Option<&str>,
    agent: &protocol::SerializedAgent,
    event_rx: &mut mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
) -> Option<(String, Vec<InboundChannelMessage>)> {
    match prepare_channel_delivery_from_event(
        event,
        auto_join_channel_id,
        agent,
        event_rx,
        pending_events,
    )
    .await
    {
        ChannelDeliveryPrep::Continue => None,
        ChannelDeliveryPrep::Ready {
            primary_channel_id,
            inbound_messages,
        } => Some((primary_channel_id, inbound_messages)),
    }
}

fn is_channel_delivery_connection_event(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
) -> bool {
    matches!(
        event,
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived { .. }
                | protocol::AgentInstanceServerMessage::ChannelHistoryReplay { .. }
        )
    )
}

/// Whether a queued channel delivery comes from a person or another Agent
/// (rather than a passive app/integration notification such as GitHub CI/PR
/// webhooks). Only interactive deliveries should supersede automatic ACP
/// turn recovery; passive app updates stay queued for after recovery finishes.
fn is_interactive_channel_delivery_connection_event(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
) -> bool {
    match event {
        agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            | protocol::AgentInstanceServerMessage::ChannelHistoryReplay { message, .. },
        ) => {
            let kind = message.from.kind.trim();
            kind.eq_ignore_ascii_case("user") || kind.eq_ignore_ascii_case("agent")
        }
        _ => false,
    }
}

/// Shared accept / batch-drain prefix for vendor run loops.
async fn prepare_channel_delivery_batch(
    auto_join_channel_id: Option<&str>,
    agent: &protocol::SerializedAgent,
    event_rx: &mut mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
    seed: InboundChannelMessage,
) -> ChannelDeliveryPrep {
    if !runtime_accepts_channel_delivery(auto_join_channel_id, &seed.channel_id) {
        return ChannelDeliveryPrep::Continue;
    }
    let primary_channel_id = seed.channel_id.clone();
    let mut inbound_messages = vec![seed];
    drain_ready_inbound_channel_messages(
        event_rx,
        pending_events,
        &primary_channel_id,
        &mut inbound_messages,
        Some(agent),
    );
    crate::runtime_live_output::set_default_reply_anchor(
        Some(&primary_channel_id),
        inbound_messages
            .first()
            .and_then(InboundChannelMessage::reply_anchor),
    );
    crate::runtime_live_output::set_human_turn(
        Some(&primary_channel_id),
        is_human_prompt_batch(&inbound_messages),
    );
    ChannelDeliveryPrep::Ready {
        primary_channel_id,
        inbound_messages,
    }
}

fn is_human_prompt_batch(inbound_messages: &[InboundChannelMessage]) -> bool {
    inbound_messages.iter().any(|message| {
        message.from.kind.trim().eq_ignore_ascii_case("user")
            && !message.message_id.starts_with("system:")
            && !message.message_id.starts_with("norn:")
            && !message.message_id.starts_with("scheduled-message:")
    })
}

async fn prepare_channel_delivery_from_event(
    event: agent_instance_connection::AgentInstanceConnectionEvent,
    auto_join_channel_id: Option<&str>,
    agent: &protocol::SerializedAgent,
    event_rx: &mut mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
) -> ChannelDeliveryPrep {
    let seed = inbound_channel_message_from_event(event).expect("channel delivery event");
    prepare_channel_delivery_batch(auto_join_channel_id, agent, event_rx, pending_events, seed)
        .await
}

/// Inputs in one turn must share a reply location. An instance-directed slash
/// command also needs its own delivery because it bypasses normal prompting.
fn starts_new_delivery(
    messages: &[InboundChannelMessage],
    candidate: &InboundChannelMessage,
    passthrough_agent: Option<&protocol::SerializedAgent>,
) -> bool {
    if passthrough_agent.is_some_and(|agent| is_instance_slash_passthrough_message(candidate, agent)) {
        return true;
    }
    messages.iter().any(|prior| {
        prior.message_id != candidate.message_id && !(prior.new_tail() && candidate.new_tail())
    })
}

enum BatchDrainAction {
    Accepted,
    Boundary(agent_instance_connection::AgentInstanceConnectionEvent),
    Overflow(agent_instance_connection::AgentInstanceConnectionEvent),
    Skipped(agent_instance_connection::AgentInstanceConnectionEvent),
    NonMessage(agent_instance_connection::AgentInstanceConnectionEvent),
}

fn try_accept_batch_event(
    event: agent_instance_connection::AgentInstanceConnectionEvent,
    channel_id: &str,
    batch_max_messages: usize,
    messages: &mut Vec<InboundChannelMessage>,
    passthrough_agent: Option<&protocol::SerializedAgent>,
) -> BatchDrainAction {
    match inbound_channel_message_from_event(event.clone()) {
        Ok(message) if message.channel_id != channel_id => BatchDrainAction::Skipped(event),
        Ok(message)
            if messages.len() < batch_max_messages
                || can_coalesce_into_batch(messages, &message) =>
        {
            if starts_new_delivery(messages, &message, passthrough_agent) {
                BatchDrainAction::Boundary(event)
            } else {
                push_or_coalesce_same_block_edit(messages, message);
                BatchDrainAction::Accepted
            }
        }
        Ok(_) => BatchDrainAction::Overflow(event),
        Err(other) => BatchDrainAction::NonMessage(other),
    }
}

/// Drains queued events into the batch and returns true at a delivery boundary.
fn drain_pending_inbound_channel_messages(
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
    channel_id: &str,
    messages: &mut Vec<InboundChannelMessage>,
    passthrough_agent: Option<&protocol::SerializedAgent>,
) -> bool {
    let batch_max_messages = inbound_delivery_batch_max_messages();
    if pending_events.is_empty() {
        return false;
    }

    let mut restored = VecDeque::with_capacity(pending_events.len());
    let mut delivery_boundary = false;
    while let Some(event) = pending_events.pop_front() {
        if delivery_boundary {
            restored.push_back(event);
            continue;
        }
        match try_accept_batch_event(
            event,
            channel_id,
            batch_max_messages,
            messages,
            passthrough_agent,
        ) {
            BatchDrainAction::Accepted => {}
            BatchDrainAction::Boundary(event) => {
                delivery_boundary = true;
                restored.push_back(event);
            }
            BatchDrainAction::Overflow(event)
            | BatchDrainAction::Skipped(event)
            | BatchDrainAction::NonMessage(event) => restored.push_back(event),
        }
    }
    *pending_events = restored;
    delivery_boundary
}

fn drain_ready_inbound_channel_messages(
    event_rx: &mut mpsc::UnboundedReceiver<agent_instance_connection::AgentInstanceConnectionEvent>,
    pending_events: &mut VecDeque<agent_instance_connection::AgentInstanceConnectionEvent>,
    channel_id: &str,
    messages: &mut Vec<InboundChannelMessage>,
    passthrough_agent: Option<&protocol::SerializedAgent>,
) {
    let batch_max_messages = inbound_delivery_batch_max_messages();
    // An instance-directed slash command only fires the passthrough when it is
    // the sole message of its delivery (#569), so it never shares a batch: a
    // batch seeded with one takes no further messages, and draining stops in
    // front of one so it seeds the next delivery in arrival order.
    if passthrough_agent.is_some_and(|agent| {
        messages
            .iter()
            .any(|message| is_instance_slash_passthrough_message(message, agent))
    }) {
        return;
    }
    if drain_pending_inbound_channel_messages(
        pending_events,
        channel_id,
        messages,
        passthrough_agent,
    ) {
        coalesce_same_block_edits(messages);
        return;
    }

    while let Ok(event) = event_rx.try_recv() {
        match try_accept_batch_event(
            event,
            channel_id,
            batch_max_messages,
            messages,
            passthrough_agent,
        ) {
            BatchDrainAction::Accepted => {}
            BatchDrainAction::Skipped(event) => pending_events.push_back(event),
            BatchDrainAction::Boundary(event)
            | BatchDrainAction::Overflow(event)
            | BatchDrainAction::NonMessage(event) => {
                pending_events.push_back(event);
                break;
            }
        }
    }
    coalesce_same_block_edits(messages);
}

fn can_coalesce_into_batch(
    messages: &[InboundChannelMessage],
    candidate: &InboundChannelMessage,
) -> bool {
    !candidate.message_id.is_empty()
        && messages
            .iter()
            .any(|item| !item.message_id.is_empty() && item.message_id == candidate.message_id)
}

fn push_or_coalesce_same_block_edit(
    messages: &mut Vec<InboundChannelMessage>,
    incoming: InboundChannelMessage,
) {
    if !incoming.message_id.is_empty()
        && let Some(existing) = messages
            .iter_mut()
            .find(|item| !item.message_id.is_empty() && item.message_id == incoming.message_id)
    {
        let baseline = existing
            .previous_body
            .take()
            .unwrap_or_else(|| existing.body.clone());
        *existing = incoming;
        existing.previous_body = Some(baseline);
        return;
    }
    messages.push(incoming);
}

/// Coalesces multiple queued deliveries for the same `message_id` inside one
/// turn batch so rapid edits merge into a single combined diff (earliest
/// baseline -> latest body/version) instead of replaying stale intermediates.
fn coalesce_same_block_edits(messages: &mut Vec<InboundChannelMessage>) {
    if messages.len() < 2 {
        return;
    }
    let mut merged: Vec<InboundChannelMessage> = Vec::with_capacity(messages.len());
    for incoming in messages.drain(..) {
        push_or_coalesce_same_block_edit(&mut merged, incoming);
    }
    *messages = merged;
}

fn inbound_delivery_batch_max_messages() -> usize {
    inbound_delivery_batch_max_messages_from_env(
        xmatrix_cli_core::run_env::var(INBOUND_DELIVERY_BATCH_MAX_MESSAGES_ENV)
            .ok()
            .as_deref(),
    )
}

fn inbound_delivery_batch_max_messages_from_env(value: Option<&str>) -> usize {
    value
        .and_then(|value| value.trim().parse::<usize>().ok())
        .filter(|value| *value > 0)
        .unwrap_or(DEFAULT_INBOUND_DELIVERY_BATCH_MAX_MESSAGES)
        .min(100)
}

fn inbound_execution_sources(
    messages: &[InboundChannelMessage],
) -> Vec<protocol::AgentRuntimeMessageSource> {
    messages
        .iter()
        .filter_map(|message| {
            if [&message.channel_id, &message.message_id].iter().any(|id| {
                id.is_empty()
                    || id.len() > 300
                    || id.trim() != id.as_str()
                    || id.chars().any(char::is_control)
            }) {
                return None;
            }
            let sequence = message.sequence.filter(|value| *value > 0)?;
            let entity_version = message.entity_version.filter(|value| *value > 0)?;
            let body_hash = message.body_hash.as_ref().filter(|hash| {
                hash.len() == 64
                    && hash
                        .bytes()
                        .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
            })?;
            Some(protocol::AgentRuntimeMessageSource {
                channel_id: message.channel_id.clone(),
                message_id: message.message_id.clone(),
                sequence,
                entity_version,
                body_hash: body_hash.clone(),
            })
        })
        .collect()
}

fn combined_inbound_channel_attachments(
    messages: &[InboundChannelMessage],
) -> Option<Vec<protocol::ChannelAttachment>> {
    let attachments = messages
        .iter()
        .flat_map(|message| message.attachments.clone().unwrap_or_default())
        .collect::<Vec<_>>();
    (!attachments.is_empty()).then_some(attachments)
}

fn combined_inbound_channel_prompt(parts: Vec<String>) -> String {
    if parts.len() == 1 {
        parts.into_iter().next().unwrap_or_default()
    } else {
        format!(
            "Multiple xMatrix messages delivered together:\n\n{}",
            parts.join("\n---\n")
        )
    }
}

/// The attachments this machine read onto disk, after the Hub's rendering of
/// their message, which names them only by their links.
fn local_copies_block(
    attachments: Option<&[protocol::ChannelAttachment]>,
    local_files: Option<&LocalImageFiles>,
) -> String {
    let Some(files) = local_files else {
        return String::new();
    };
    let lines: String = attachments
        .unwrap_or_default()
        .iter()
        .filter_map(|attachment| {
            files
                .path_for(&attachment.id)
                .map(|path| format_attachment_prompt_line(attachment, Some(path)))
        })
        .collect();
    if lines.is_empty() {
        String::new()
    } else {
        format!("\n\nLocal copies:\n{}", lines.trim_end())
    }
}

fn redact_data_urls(input: &str) -> String {
    let mut output = String::with_capacity(input.len().min(4096));
    let mut cursor = 0;

    while let Some(relative_start) = input[cursor..].find("data:") {
        let start = cursor + relative_start;
        output.push_str(&input[cursor..start]);

        let end = input[start..]
            .char_indices()
            .find(|(_, ch)| {
                ch.is_whitespace() || matches!(ch, '"' | '\'' | ')' | ']' | '}' | '<' | '>')
            })
            .map(|(offset, _)| start + offset)
            .unwrap_or(input.len());
        let candidate = &input[start..end];

        if candidate.contains(";base64,") {
            output.push_str(&format!("[data URL redacted: {} chars]", candidate.len()));
        } else {
            output.push_str(candidate);
        }
        cursor = end;
    }

    output.push_str(&input[cursor..]);
    output
}

fn encode_submission_enter(flags: u32) -> &'static [u8] {
    if let Some(enter) = submission_enter_override() {
        return enter;
    }

    #[cfg(windows)]
    {
        let _ = flags;
        b"\n"
    }

    #[cfg(not(windows))]
    {
        kkp::encode_enter(flags)
    }
}

fn submission_enter_override() -> Option<&'static [u8]> {
    let value = xmatrix_cli_core::run_env::var("XMATRIX_SUBMISSION_ENTER").ok()?;
    match value.trim().to_ascii_lowercase().as_str() {
        "cr" => Some(b"\r"),
        "lf" => Some(b"\n"),
        "kkp" | "csi13u" => Some(b"\x1b[13u"),
        "csi13_1u" | "csi13;1u" => Some(b"\x1b[13;1u"),
        _ => None,
    }
}
