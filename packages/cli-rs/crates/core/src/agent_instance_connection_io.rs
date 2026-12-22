fn shutdown_requested_error_message(reason: Option<&str>) -> String {
    reason
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| format!("Shutdown requested by server: {value}"))
        .unwrap_or_else(|| "Shutdown requested by server".to_string())
}

/// A reconnect to a different Hub replaces what the previous one accepted.
fn store_hub_capabilities(store: &Arc<RwLock<Vec<String>>>, advertised: Option<Vec<String>>) {
    if let Ok(mut capabilities) = store.write() {
        *capabilities = advertised.unwrap_or_default();
    }
}

fn terminate_trace_store(store: &Arc<Mutex<AgentHostTraceStore>>, instance_id: Option<&str>) {
    if let Ok(mut store) = store.lock() {
        store.terminate(instance_id);
    }
}

fn install_connected_writer(
    slot: &Arc<Mutex<Option<mpsc::Sender<String>>>>,
    latest_presence: &Arc<Mutex<Option<AgentPresenceSnapshot>>>,
    writer: mpsc::Sender<String>,
) -> Result<()> {
    // Keep the presentation lock until the writer becomes visible. Outbound
    // presence updates acquire this lock before reading `slot`, so an update
    // races either before this replay or after it, never into the gap.
    let latest = latest_presence
        .lock()
        .map_err(|_| CliError::Relay("Agent presence replay state poisoned".into()))?;
    if let Some(snapshot) = latest.as_ref() {
        let json = serde_json::to_string(&snapshot.message())?;
        writer
            .try_send(json)
            .map_err(|_| CliError::RelayTransient("Agent presence replay failed".into()))?;
    }
    *slot
        .lock()
        .map_err(|_| CliError::Relay("Write channel state poisoned".into()))? = Some(writer);
    Ok(())
}

fn spawn_trace_reaper<F>(
    trace_store: Arc<Mutex<AgentHostTraceStore>>,
    intentional_close: Arc<std::sync::atomic::AtomicBool>,
    latest_presence: Arc<Mutex<Option<AgentPresenceSnapshot>>>,
    write_tx: Arc<Mutex<Option<mpsc::Sender<String>>>>,
    now: F,
) -> tokio::task::JoinHandle<()>
where
    F: Fn() -> u64 + Send + Sync + 'static,
{
    tokio::spawn(async move {
        let mut interval =
            tokio::time::interval(std::time::Duration::from_millis(TRACE_REAP_INTERVAL_MS));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            if intentional_close.load(std::sync::atomic::Ordering::Acquire) {
                return;
            }
            if let Ok(mut store) = trace_store.lock() {
                store.reap_expired(now());
            }
            if let Ok(mut latest) = latest_presence.lock()
                && let Some(snapshot) = latest.as_mut()
            {
                let previous = snapshot.runtime_issue.public_state();
                snapshot.runtime_issue.tick(now());
                snapshot.issue_dirty |= previous != snapshot.runtime_issue.public_state();
                snapshot.publish_issue(&write_tx);
            }
        }
    })
}

// ── Free functions for spawning tasks ────────────────────────────────────────
// These are used by both initial registration and reconnection to avoid
// duplicating the reader/ping task logic.

type WsRead = futures_util::stream::SplitStream<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
>;
type WsWrite = futures_util::stream::SplitSink<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
    Message,
>;
type WsStream =
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>;

async fn connect_with_timeout(relay_url: &str) -> Result<WsStream> {
    let request = http::websocket_request(relay_url, http::ClientComponent::Daemon).await?;
    match tokio::time::timeout(
        std::time::Duration::from_millis(CONNECT_TIMEOUT_MS),
        crate::websocket::connect(request),
    )
    .await
    {
        Ok(Ok(stream)) => Ok(stream),
        Ok(Err(err)) => Err(err),
        Err(_) => Err(CliError::Relay(format!(
            "WebSocket handshake timed out after {CONNECT_TIMEOUT_MS}ms"
        ))),
    }
}

async fn send_ws_text_with_timeout(write: &mut WsWrite, text: String) -> Result<()> {
    match tokio::time::timeout(
        std::time::Duration::from_millis(WS_SEND_TIMEOUT_MS),
        write.send(Message::Text(text.into())),
    )
    .await
    {
        Ok(Ok(())) => Ok(()),
        Ok(Err(err)) => Err(CliError::Relay(format!("WebSocket write failed: {err}"))),
        Err(_) => Err(CliError::Relay(format!(
            "WebSocket write timed out after {WS_SEND_TIMEOUT_MS}ms"
        ))),
    }
}

fn replace_task_handle(
    slot: &Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    handle: tokio::task::JoinHandle<()>,
) {
    if let Ok(mut guard) = slot.lock() {
        if let Some(previous) = guard.take() {
            previous.abort();
        }
        *guard = Some(handle);
    } else {
        handle.abort();
    }
}

fn abort_task_handle(slot: &Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>) {
    if let Ok(mut guard) = slot.lock()
        && let Some(handle) = guard.take()
    {
        handle.abort();
    }
}

fn signal_disconnect(
    generation_id: u64,
    generation: &std::sync::Arc<std::sync::atomic::AtomicU64>,
    intentional_close: &std::sync::Arc<std::sync::atomic::AtomicBool>,
    disconnect_notify: &std::sync::Arc<Notify>,
    disconnect_generation: &std::sync::Arc<std::sync::atomic::AtomicU64>,
    event_tx: &mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    reason: String,
) {
    if generation.load(std::sync::atomic::Ordering::Acquire) != generation_id
        || intentional_close.load(std::sync::atomic::Ordering::Acquire)
    {
        return;
    }

    let previous = disconnect_generation.swap(generation_id, std::sync::atomic::Ordering::AcqRel);
    if previous == generation_id {
        return;
    }
    let _ = event_tx.send(AgentInstanceConnectionEvent::Disconnected { reason });
    disconnect_notify.notify_one();
}

#[derive(Clone)]
struct ConnectionSignals {
    generation: std::sync::Arc<std::sync::atomic::AtomicU64>,
    intentional_close: std::sync::Arc<std::sync::atomic::AtomicBool>,
    disconnect_notify: std::sync::Arc<Notify>,
    disconnect_generation: std::sync::Arc<std::sync::atomic::AtomicU64>,
}

fn serialize_connect_message(
    token: String,
    identity_id: Option<String>,
    name: String,
    agent_type: String,
    current_capabilities: Vec<String>,
    run_context: Option<serde_json::Value>,
    join_channel: Option<AgentInstanceInlineJoinChannel>,
) -> Result<String> {
    let capabilities = (!current_capabilities.is_empty()).then_some(current_capabilities);
    let client_version = crate::version::current();
    Ok(serde_json::to_string(&AgentInstanceConnectMessage {
        message_type: "agent_instance_connect",
        request_id: None,
        token,
        identity_id,
        name,
        runtime: AgentInstanceRuntimeIdentity {
            kind: agent_type,
            client_version: Some(client_version.into()),
            release_channel: crate::protocol::infer_release_channel(client_version),
            platform: crate::protocol::coarse_client_platform(),
            protocol_version: http::CLIENT_COMPATIBILITY_PROTOCOL_VERSION,
            capabilities,
        },
        run_context,
        join_channel,
    })?)
}

#[derive(Default, Clone, Debug)]
struct ChannelEditCursorState {
    joined: bool,
    truncated: bool,
    confirmed: Option<(i128, String)>,
    pending_join: Option<(i128, String, usize)>,
    pending_continuation: Option<(crate::protocol::EditCatchupCursor, usize)>,
}

#[derive(Clone)]
struct AgentSessionIoHandles {
    write_tx: Arc<Mutex<Option<mpsc::Sender<String>>>>,
    latest_presence: Arc<Mutex<Option<AgentPresenceSnapshot>>>,
    writer_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    read_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    ping_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    signals: ConnectionSignals,
    event_tx: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    pending: Arc<tokio::sync::Mutex<HashMap<String, oneshot::Sender<AgentInstanceServerMessage>>>>,
    last_server_activity_ms: Arc<AtomicU64>,
    channel_waterlines: Arc<Mutex<HashMap<String, u64>>>,
    channel_edit_cursors: Arc<Mutex<HashMap<String, ChannelEditCursorState>>>,
    last_channel_acks: Arc<Mutex<HashMap<String, AgentInstanceClientMessage>>>,
    unanswered_reports: UnansweredReports,
    instance_resume_key: Option<String>,
    trace_store: Arc<Mutex<AgentHostTraceStore>>,
    registered_author: Arc<Mutex<Option<RegisteredAuthor>>>,
    channel_deliveries: Arc<Mutex<ChannelDeliveryDeduper>>,
    live_output: Arc<Mutex<LiveOutputLink>>,
    live_output_notify: Arc<Notify>,
}

struct HandshakeFailure {
    outcome: &'static str,
    reason: &'static str,
    error: CliError,
}

impl HandshakeFailure {
    fn failed(reason: &'static str, error: CliError) -> Self {
        Self { outcome: "failed", reason, error }
    }

    fn timeout(error: CliError) -> Self {
        Self { outcome: "timeout", reason: "registration_response_timeout", error }
    }
}

async fn open_and_register_socket<T>(
    relay_url: &str,
    build_register: impl FnOnce() -> std::result::Result<(String, T), HandshakeFailure>,
) -> std::result::Result<(WsWrite, WsRead, AgentInstanceServerMessage, T), HandshakeFailure> {
    let ws_stream = connect_with_timeout(relay_url)
        .await
        .map_err(|err| HandshakeFailure::failed("websocket_connect_failed", err))?;
    let (mut write, mut read) = ws_stream.split();
    let (json, extra) = build_register()?;
    send_ws_text_with_timeout(&mut write, json)
        .await
        .map_err(|err| HandshakeFailure::failed("register_send_failed", err))?;
    let first_msg = match tokio::time::timeout(
        std::time::Duration::from_secs(REGISTER_RESPONSE_TIMEOUT_SECS),
        read.next(),
    )
    .await
    {
        Ok(Some(Ok(msg))) => msg,
        Ok(Some(Err(err))) => {
            return Err(HandshakeFailure::timeout(CliError::Relay(format!(
                "Read error: {err}"
            ))));
        }
        Ok(None) => {
            return Err(HandshakeFailure::timeout(CliError::Relay(
                "Connection closed before registration".into(),
            )));
        }
        Err(_) => {
            return Err(HandshakeFailure::timeout(
                crate::error::AgentOperationError {
                    message: "Timed out waiting for registration response".into(),
                    failure: AgentOperationFailure {
                        code: "relay.registration_timeout".into(),
                        stage: "relay.await_confirmation".into(),
                        origin_stage: None,
                        retryable: true,
                        diagnostic_id: format!("diag_{}", uuid::Uuid::new_v4()),
                    },
                }
                .into(),
            ));
        }
    };
    let text = first_msg
        .into_text()
        .map_err(|e| HandshakeFailure::failed("registration_non_text_message", CliError::Relay(format!("Non-text message: {e}"))))?;
    let server_msg = serde_json::from_str::<AgentInstanceServerMessage>(&text)
        .map_err(|e| HandshakeFailure::failed("unexpected_registration_response", CliError::Relay(format!("Parse error: {e}"))))?;
    Ok((write, read, server_msg, extra))
}

impl AgentSessionIoHandles {
    fn shutdown(&self, message: AgentInstanceServerMessage) {
        self.signals
            .intentional_close
            .store(true, std::sync::atomic::Ordering::Release);
        clear_persisted_instance_id(self.instance_resume_key.as_deref());
        terminate_trace_store(&self.trace_store, None);
        let _ = self
            .event_tx
            .send(AgentInstanceConnectionEvent::Server(message));
    }

    fn terminate_on_shutdown(&self, reason: Option<String>) {
        self.shutdown(AgentInstanceServerMessage::ShutdownRequested { reason });
    }

    fn install(&self, write: WsWrite, read: WsRead, generation_id: u64) -> Result<mpsc::Sender<String>> {
        let (write_tx, write_rx) = mpsc::channel::<String>(WRITE_CHANNEL_CAPACITY);
        replace_task_handle(
            &self.writer_handle,
            spawn_writer(
                write,
                write_rx,
                generation_id,
                self.signals.clone(),
                self.event_tx.clone(),
            ),
        );
        if let Err(err) =
            install_connected_writer(&self.write_tx, &self.latest_presence, write_tx.clone())
        {
            abort_task_handle(&self.writer_handle);
            return Err(err);
        }
        replace_task_handle(
            &self.read_handle,
            spawn_reader(
                read,
                ReaderContext {
                    generation_id,
                    io: self.clone(),
                    trace_waits: Arc::default(),
                    write_tx: write_tx.clone(),
                    spawn_initial_message_id: spawn_initial_message_id(),
                },
            ),
        );
        replace_task_handle(
            &self.ping_handle,
            spawn_ping(
                write_tx.clone(),
                generation_id,
                self.last_server_activity_ms.clone(),
                self.signals.clone(),
                self.event_tx.clone(),
            ),
        );
        Ok(write_tx)
    }
}

impl ConnectionSignals {
    fn disconnect(
        &self,
        generation_id: u64,
        events: &mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
        reason: String,
    ) {
        signal_disconnect(
            generation_id,
            &self.generation,
            &self.intentional_close,
            &self.disconnect_notify,
            &self.disconnect_generation,
            events,
            reason,
        );
    }
}

fn spawn_writer(
    mut write: WsWrite,
    mut write_rx: mpsc::Receiver<String>,
    generation_id: u64,
    signals: ConnectionSignals,
    event_tx: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        while let Some(msg) = write_rx.recv().await {
            if signals
                .generation
                .load(std::sync::atomic::Ordering::Acquire)
                != generation_id
            {
                return;
            }
            let result = tokio::time::timeout(
                std::time::Duration::from_millis(WS_SEND_TIMEOUT_MS),
                write.send(Message::Text(msg.into())),
            )
            .await;
            match result {
                Ok(Ok(())) => {}
                Ok(Err(err)) => {
                    signals.disconnect(
                        generation_id,
                        &event_tx,
                        format!("WebSocket write failed: {err}"),
                    );
                    return;
                }
                Err(_) => {
                    signals.disconnect(
                        generation_id,
                        &event_tx,
                        format!("WebSocket write timed out after {WS_SEND_TIMEOUT_MS}ms"),
                    );
                    return;
                }
            }
        }
    })
}

async fn send_trace_history_response(
    write_tx: &mpsc::Sender<String>,
    response: &AgentInstanceClientMessage,
) -> bool {
    let Ok(json) = serde_json::to_string(response) else {
        return false;
    };
    write_tx.send(json).await.is_ok()
}

struct ReaderContext {
    generation_id: u64,
    io: AgentSessionIoHandles,
    /// Trace reads currently waiting for a newer event on this reader.
    trace_waits: Arc<std::sync::atomic::AtomicUsize>,
    write_tx: mpsc::Sender<String>,
    /// Set for daemon-spawned runs; see `spawn_initial_message_id`.
    spawn_initial_message_id: Option<String>,
}

impl std::ops::Deref for ReaderContext {
    type Target = AgentSessionIoHandles;

    fn deref(&self) -> &Self::Target {
        &self.io
    }
}

impl ReaderContext {
    fn acknowledge_channel_delivery(&self, message: &ChannelMessage) {
        let ack = if is_inbox_instruction(&message.message_id) && message.sequence.is_none() {
            AgentInstanceClientMessage::AgentInboxAck {
                request_id: None,
                inbox_id: message.message_id.clone(),
                channel_id: message.channel_id.clone(),
            }
        } else {
            AgentInstanceClientMessage::ChannelMessageAck {
                message_id: message.message_id.clone(),
                channel_id: message.channel_id.clone(),
                sequence: message.sequence,
            }
        };
        remember_last_channel_ack(&self.last_channel_acks, &ack);
        if let Ok(json) = serde_json::to_string(&ack) {
            let _ = self.write_tx.try_send(json);
        }
        advance_channel_waterline(
            &self.channel_waterlines,
            message.channel_id.clone(),
            message.sequence,
        );
    }
}

#[derive(Default)]
struct ChannelDeliveryDeduper {
    keys: HashSet<(String, String, u64)>,
    order: VecDeque<(String, String, u64)>,
}

impl ChannelDeliveryDeduper {
    /// Returns false when this process already handed the exact committed
    /// message revision (`channel_id`, `message_id`, `entity_version`) to its
    /// runtime. A reconnect's catch-up replays the same revision so it is
    /// dropped, while a later in-place edit of the same `message_id` carries a
    /// higher `entity_version` and starts a new turn.
    fn accept(&mut self, server_msg: &AgentInstanceServerMessage) -> bool {
        let key = match server_msg {
            AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => (
                message.channel_id.clone(),
                message.message_id.clone(),
                message.entity_version.unwrap_or(1),
            ),
            _ => return true,
        };
        if !self.keys.insert(key.clone()) {
            return false;
        }
        self.order.push_back(key);
        if self.order.len() > CHANNEL_DELIVERY_DEDUP_CAPACITY
            && let Some(expired) = self.order.pop_front()
        {
            self.keys.remove(&expired);
        }
        true
    }
}

fn spawn_reader(mut read: WsRead, ctx: ReaderContext) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        while let Some(result) = read.next().await {
            if ctx
                .signals
                .generation
                .load(std::sync::atomic::Ordering::Acquire)
                != ctx.generation_id
            {
                return;
            }
            let msg = match result {
                Ok(m) => m,
                Err(_) => break,
            };
            let text = match msg {
                Message::Text(text) => text.to_string(),
                Message::Close(frame) => {
                    let reason = frame
                        .as_ref()
                        .map(|frame| frame.reason.to_string())
                        .unwrap_or_default();
                    if http::is_upgrade_required_close(frame.as_ref()) {
                        ctx.signals
                            .intentional_close
                            .store(true, std::sync::atomic::Ordering::Release);
                        let message = if reason.is_empty() {
                            "This xMatrix daemon must be updated before reconnecting.".into()
                        } else {
                            reason
                        };
                        let _ = ctx.event_tx.send(AgentInstanceConnectionEvent::Server(
                            AgentInstanceServerMessage::ShutdownRequested {
                                reason: Some(message),
                            },
                        ));
                        return;
                    }
                    if is_remote_shutdown_close_reason(&reason) {
                        ctx.shutdown(AgentInstanceServerMessage::ShutdownRequested {
                            reason: Some(reason),
                        });
                        return;
                    }
                    break;
                }
                _ => continue,
            };
            ctx.last_server_activity_ms
                .store(now_ms(), std::sync::atomic::Ordering::Release);
            let server_msg: AgentInstanceServerMessage = match serde_json::from_str(&text) {
                Ok(m) => m,
                Err(_) => continue,
            };
            let Some(server_msg) = runtime_instruction(server_msg) else {
                continue;
            };
            if let Some((cont_channel_id, cont_cursor)) =
                remember_channel_edit_cursor(&ctx.channel_edit_cursors, &server_msg)
            {
                send_edit_catchup_continuation(
                    &ctx.write_tx,
                    &ctx.channel_waterlines,
                    &ctx.channel_edit_cursors,
                    cont_channel_id,
                    cont_cursor,
                );
            }
            // A poisoned window delivers: a duplicate turn is better than a lost message.
            let first_delivery = match ctx.channel_deliveries.lock() {
                Ok(mut deliveries) => deliveries.accept(&server_msg),
                Err(_) => true,
            };
            if !first_delivery {
                // A lost inbox ack is not covered by the document waterline.
                if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &server_msg
                    && is_inbox_instruction(&message.message_id)
                {
                    ctx.acknowledge_channel_delivery(message);
                }
                continue;
            }
            if let AgentInstanceServerMessage::Error {
                request_id,
                failure,
                ..
            } = &server_msg
                && hub_restarting(failure.as_ref())
            {
                if let Some(request_id) = request_id {
                    let mut guard = ctx.pending.lock().await;
                    if let Some(tx) = guard.remove(request_id) {
                        let _ = tx.send(server_msg.clone());
                    }
                } else {
                    let _ = ctx
                        .event_tx
                        .send(AgentInstanceConnectionEvent::Server(server_msg.clone()));
                }
                break;
            }
            if let AgentInstanceServerMessage::TraceHistoryRequested {
                received_order,
                request_id,
                instance_id,
                max_events,
                since,
                before,
                max_bytes,
                wait_ms,
            } = &server_msg
            {
                let read = TraceHistoryRead {
                    received_order: received_order.unwrap_or(false),
                    request_id: request_id.clone(),
                    instance_id: instance_id.clone(),
                    max_events: *max_events as usize,
                    max_bytes: max_bytes.map(|bytes| bytes as usize),
                    since: since.clone(),
                    before: before.clone(),
                };
                // Only a live `since` delta waits; paging and head reads answer now.
                let wait = wait_ms
                    .filter(|_| since.is_some() && before.is_none())
                    .map(|ms| {
                        std::time::Duration::from_millis(u64::from(
                            ms.min(TRACE_HISTORY_MAX_WAIT_MS),
                        ))
                    })
                    .filter(|wait| !wait.is_zero());
                match wait {
                    Some(wait) if try_start_trace_wait(&ctx.trace_waits) => {
                        let store = ctx.trace_store.clone();
                        let write_tx = ctx.write_tx.clone();
                        let waits = ctx.trace_waits.clone();
                        tokio::spawn(async move {
                            let history = wait_for_trace_history(&store, &read, wait).await;
                            waits.fetch_sub(1, std::sync::atomic::Ordering::AcqRel);
                            let _ = send_trace_history_response(&write_tx, &read.response(history))
                                .await;
                        });
                    }
                    _ => {
                        let history = read_trace_history(&ctx.trace_store, &read);
                        let _ = send_trace_history_response(&ctx.write_tx, &read.response(history))
                            .await;
                    }
                }
                continue;
            }
            if let AgentInstanceServerMessage::LiveOutputWanted { channel_id, for_ms } = server_msg
            {
                note_live_output_wanted(&ctx.live_output, ctx.generation_id, channel_id, for_ms);
                ctx.live_output_notify.notify_waiters();
                continue;
            }
            if let AgentInstanceServerMessage::ChannelMessageUpdated {
                channel_id,
                message,
            } = &server_msg
            {
                let own_author = ctx
                    .registered_author
                    .lock()
                    .ok()
                    .and_then(|author| author.clone());
                keep_updated_block_for_next_turn(channel_id, message, own_author.as_ref());
                continue;
            }
            if matches!(
                &server_msg,
                AgentInstanceServerMessage::ShutdownRequested { .. }
            ) {
                ctx.shutdown(server_msg);
                return;
            }
            // Both frame kinds are unpacked here: a summon echo reaches this
            // instance as history replay, never as live delivery.
            if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } = &server_msg
            {
                let channel_id = &message.channel_id;
                let own_author = ctx
                    .registered_author
                    .lock()
                    .ok()
                    .and_then(|author| author.clone());
                // Only the exact waiting report may consume a recovery
                // permit, including when an inbox wake is replayed.
                if let Some(retry) = channel_turn_retry(message)
                    && retry.expires_at > now_ms()
                    && own_author
                        .as_ref()
                        .is_some_and(|author| author.is_instance(&retry.instance_id))
                {
                    let matches_report =
                        ctx.unanswered_reports.lock().ok().is_some_and(|reports| {
                            reports.iter().any(|(id, report)| {
                                id == &retry.request_id
                                    && matches!(report,
                            AgentInstanceClientMessage::AgentTurnRetry { operation_id, action, .. }
                                if operation_id == &retry.operation_id && action == "failed")
                            })
                        });
                    if matches_report {
                        let waiting = ctx.pending.lock().await.remove(&retry.request_id);
                        if let Some(waiting) = waiting
                            && waiting.send(server_msg.clone()).is_ok()
                        {
                            ctx.acknowledge_channel_delivery(message);
                            continue;
                        }
                    }
                }
                // A switch continuation for this Instance reaches its run
                // loop, which runs it only while it still owes that turn.
                let own_continuation = channel_switch_continuation(message).is_some_and(|c| {
                    own_author
                        .as_ref()
                        .is_some_and(|author| author.is_instance(&c.instance_id))
                });
                if !own_continuation
                    && delivery_is_acknowledged_and_dropped(
                        &server_msg,
                        own_author.as_ref(),
                        ctx.spawn_initial_message_id.as_deref(),
                    )
                {
                    let waterline = ctx
                        .channel_waterlines
                        .lock()
                        .ok()
                        .and_then(|waterlines| waterlines.get(channel_id).copied());
                    keep_context_for_next_turn(
                        &server_msg,
                        own_author.as_ref(),
                        ctx.spawn_initial_message_id.as_deref(),
                        waterline,
                    );
                    // Ack it so the hub's durable cursor still advances;
                    // otherwise reconnect replay would resurrect it forever.
                    ctx.acknowledge_channel_delivery(message);
                    continue;
                }
                if !own_continuation && !accept_or_deduplicate_edit_wake(&server_msg) {
                    ctx.acknowledge_channel_delivery(message);
                    continue;
                }
            }
            remember_channel_waterline(&ctx.channel_waterlines, &server_msg);
            settle_unanswered_report(&ctx.unanswered_reports, &server_msg);

            let request_id = server_message_request_id(&server_msg);
            if let Some(rid) = request_id {
                let mut guard = ctx.pending.lock().await;
                if let Some(tx) = guard.remove(&rid) {
                    let _ = tx.send(server_msg);
                }
                continue;
            }

            if let AgentInstanceServerMessage::BlockStreamResult {
                ref channel_id,
                ref block_id,
                ref action,
                ok: false,
                ref code,
                ref error,
                ..
            } = server_msg
                && action == "open"
            {
                let reason = error
                    .clone()
                    .or_else(|| code.clone())
                    .unwrap_or_else(|| "block_stream_open_rejected".to_string());
                note_block_stream_open_rejected(
                    &ctx.live_output,
                    ctx.generation_id,
                    channel_id.clone(),
                    block_id.clone(),
                    reason,
                );
                ctx.live_output_notify.notify_one();
                continue;
            }

            let _ = ctx
                .event_tx
                .send(AgentInstanceConnectionEvent::Server(server_msg));
        }

        // Connection lost
        if ctx
            .signals
            .generation
            .load(std::sync::atomic::Ordering::Acquire)
            == ctx.generation_id
            && !ctx
                .signals
                .intentional_close
                .load(std::sync::atomic::Ordering::Acquire)
        {
            signal_disconnect(
                ctx.generation_id,
                &ctx.signals.generation,
                &ctx.signals.intentional_close,
                &ctx.signals.disconnect_notify,
                &ctx.signals.disconnect_generation,
                &ctx.event_tx,
                "WebSocket read stream ended".into(),
            );
        }
    })
}

/// Build a message that Relay authority can persist without weakening its append
/// contract. Recipient acknowledgement is a live-delivery concern and is not
/// represented by the Authority append command.
fn authority_compatible_channel_message(
    channel_id: String,
    body: String,
) -> AgentInstanceClientMessage {
    AgentInstanceClientMessage::ChannelMessage {
        request_id: None,
        channel_id,
        body,
        // TODO(reply): expose a CLI/app-server reply path that can pass
        // the inbound message id back as `replyToMessageId`.
        reply_to_message_id: None,
        app_mentions: None,
        metadata: None,
    }
}

fn server_message_request_id(server_msg: &AgentInstanceServerMessage) -> Option<String> {
    match server_msg {
        AgentInstanceServerMessage::AgentTurnRetryDecision { request_id, .. } => {
            Some(request_id.clone())
        }
        AgentInstanceServerMessage::Error { request_id, .. } => request_id.clone(),
        AgentInstanceServerMessage::Pong { request_id, .. } => request_id.clone(),
        AgentInstanceServerMessage::Unregistered { request_id, .. } => request_id.clone(),
        AgentInstanceServerMessage::ChannelJoined { request_id, .. } => request_id.clone(),
        AgentInstanceServerMessage::ChannelLeft { request_id, .. } => request_id.clone(),
        AgentInstanceServerMessage::ChannelHistory { request_id, .. } => request_id.clone(),
        AgentInstanceServerMessage::ChannelMessageDispatched { request_id, .. } => {
            request_id.clone()
        }
        AgentInstanceServerMessage::BlockStreamResult { request_id, .. } => request_id.clone(),
        _ => None,
    }
}

fn remember_channel_waterline(
    channel_waterlines: &Arc<Mutex<HashMap<String, u64>>>,
    server_msg: &AgentInstanceServerMessage,
) {
    let update = match server_msg {
        AgentInstanceServerMessage::ChannelHistory {
            channel_id,
            messages,
            ..
        } => messages
            .iter()
            .filter_map(|message| message.sequence)
            .max()
            .map(|sequence| (channel_id.clone(), sequence)),
        _ => None,
    };
    let Some((channel_id, sequence)) = update else {
        return;
    };
    advance_channel_waterline(channel_waterlines, channel_id, Some(sequence));
}

fn commit_confirmed_edit_cursor(state: &mut ChannelEditCursorState, nanos: i128, raw: String) {
    match state.confirmed {
        Some((existing, _)) if nanos <= existing => {}
        _ => {
            state.confirmed = Some((nanos, raw));
        }
    }
}

fn advance_channel_edit_cursor(
    channel_edit_cursors: &Arc<Mutex<HashMap<String, ChannelEditCursorState>>>,
    channel_id: &str,
    server_ts: Option<&str>,
    is_edit_catchup_frame: bool,
) -> Option<(String, crate::protocol::EditCatchupCursor)> {
    let parsed = server_ts
        .map(str::trim)
        .filter(|ts| !ts.is_empty())
        .and_then(|raw| crate::instant::parse_rfc3339_nanos(raw).map(|nanos| (nanos, raw.to_string())));
    let Ok(mut cursors) = channel_edit_cursors.lock() else {
        return None;
    };
    let state = cursors.entry(channel_id.to_string()).or_default();
    if is_edit_catchup_frame
        && let Some((cursor, remaining)) = state.pending_continuation.clone()
    {
        if remaining <= 1 {
            state.pending_continuation = None;
            return Some((channel_id.to_string(), cursor));
        }
        state.pending_continuation = Some((cursor, remaining - 1));
        return None;
    }
    // Freeze `confirmed` until `channel_joined` confirms this connection's join
    // and any pending or truncated edit catch-up batch has finished delivering.
    if !state.joined || state.truncated {
        return None;
    }
    if let Some((join_nanos, join_ts, remaining)) = state.pending_join.clone() {
        if !is_edit_catchup_frame {
            return None;
        }
        if remaining <= 1 {
            state.pending_join = None;
            commit_confirmed_edit_cursor(state, join_nanos, join_ts);
            if let Some((nanos, raw)) = parsed {
                commit_confirmed_edit_cursor(state, nanos, raw);
            }
        } else {
            state.pending_join = Some((join_nanos, join_ts, remaining - 1));
        }
        return None;
    }
    if let Some((nanos, raw)) = parsed {
        commit_confirmed_edit_cursor(state, nanos, raw);
    }
    None
}

fn clear_pending_join_edit_cursors(
    channel_edit_cursors: &Arc<Mutex<HashMap<String, ChannelEditCursorState>>>,
) {
    if let Ok(mut cursors) = channel_edit_cursors.lock() {
        for state in cursors.values_mut() {
            state.joined = false;
            state.pending_join = None;
            state.pending_continuation = None;
        }
    }
}

fn send_edit_catchup_continuation(
    write_tx: &mpsc::Sender<String>,
    channel_waterlines: &Arc<Mutex<HashMap<String, u64>>>,
    channel_edit_cursors: &Arc<Mutex<HashMap<String, ChannelEditCursorState>>>,
    channel_id: String,
    cursor: crate::protocol::EditCatchupCursor,
) {
    let after_sequence = channel_waterlines
        .lock()
        .ok()
        .and_then(|waterlines| waterlines.get(&channel_id).copied())
        .or_else(|| join_after_sequence(&channel_id, PROMPT_CARRIED_HISTORY.get()));
    let mut edit_watermark = channel_edit_cursors
        .lock()
        .ok()
        .and_then(|cursors| {
            cursors
                .get(&channel_id)
                .and_then(|state| state.confirmed.as_ref())
                .map(|(_, ts)| crate::protocol::AgentInstanceJoinEditWatermark {
                    edited_after: Some(ts.clone()),
                    ..Default::default()
                })
        })
        .unwrap_or_else(|| join_edit_watermark(&channel_id, PROMPT_CARRIED_HISTORY.get()));
    edit_watermark.edit_catchup_cursor = Some(cursor);
    let msg = AgentInstanceClientMessage::JoinChannel {
        request_id: Some(format!("edit-catchup-{}", uuid::Uuid::new_v4())),
        channel_id,
        history_limit: 0,
        after_sequence,
        edit_watermark,
    };
    if let Ok(json) = serde_json::to_string(&msg)
        && let Err(mpsc::error::TrySendError::Full(json)) = write_tx.try_send(json)
    {
        let write_tx = write_tx.clone();
        tokio::spawn(async move {
            let _ = write_tx.send(json).await;
        });
    }
}

fn remember_channel_edit_cursor(
    channel_edit_cursors: &Arc<Mutex<HashMap<String, ChannelEditCursorState>>>,
    server_msg: &AgentInstanceServerMessage,
) -> Option<(String, crate::protocol::EditCatchupCursor)> {
    match server_msg {
        AgentInstanceServerMessage::ChannelJoined {
            channel_id,
            server_time,
            pending_edit_catchup_count,
            edit_catchup_cursor,
            ..
        } => {
            let Ok(mut cursors) = channel_edit_cursors.lock() else {
                return None;
            };
            let state = cursors.entry(channel_id.clone()).or_default();
            state.joined = true;
            let pending = pending_edit_catchup_count.unwrap_or(0);
            if let Some(cursor) = edit_catchup_cursor.clone() {
                // Batch hit the Hub's per-batch page cap: hold `confirmed` and
                // request the next page over the same socket once this batch's
                // frames arrive (or immediately when 0 frames survived filtering).
                state.truncated = true;
                state.pending_join = None;
                if pending == 0 {
                    state.pending_continuation = None;
                    return Some((channel_id.clone(), cursor));
                }
                state.pending_continuation = Some((cursor, pending));
                return None;
            }
            state.truncated = false;
            state.pending_continuation = None;
            let Some(raw) = server_time.as_deref().map(str::trim).filter(|ts| !ts.is_empty()) else {
                state.pending_join = None;
                return None;
            };
            let nanos = crate::instant::parse_rfc3339_nanos(raw)?;
            if pending > 0 {
                // Hold advancing `confirmed` until every follow-up edit catch-up frame
                // actually arrives; disconnecting before delivery keeps the prior cursor.
                state.pending_join = Some((nanos, raw.to_string(), pending));
            } else {
                state.pending_join = None;
                commit_confirmed_edit_cursor(state, nanos, raw.to_string());
            }
            None
        }
        AgentInstanceServerMessage::ChannelMessageUpdated {
            channel_id,
            message,
        } => advance_channel_edit_cursor(
            channel_edit_cursors,
            channel_id,
            message.edited_at.as_deref().or(Some(message.sent_at.as_str())),
            true,
        ),
        AgentInstanceServerMessage::ChannelMessageReceived { message, .. } => {
            advance_channel_edit_cursor(
                channel_edit_cursors,
                &message.channel_id,
                message.edited_at.as_deref().or(Some(message.sent_at.as_str())),
                message.edited_at.is_some(),
            )
        }
        AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => {
            advance_channel_edit_cursor(
                channel_edit_cursors,
                &message.channel_id,
                message.edited_at.as_deref().or(Some(message.sent_at.as_str())),
                false,
            )
        }
        AgentInstanceServerMessage::ChannelHistory {
            channel_id,
            messages,
            ..
        } => {
            for message in messages {
                let _ = advance_channel_edit_cursor(
                    channel_edit_cursors,
                    channel_id,
                    message.edited_at.as_deref().or(Some(message.sent_at.as_str())),
                    false,
                );
            }
            None
        }
        _ => None,
    }
}

/// Records the newest ack per channel so a reconnect can replay it.
///
/// Only a strictly greater sequence replaces the stored ack: acks for a channel
/// are not ordered against each other once several are in flight, and a stale
/// one must not overwrite a newer mark.
fn remember_last_channel_ack(
    last_channel_acks: &Arc<Mutex<HashMap<String, AgentInstanceClientMessage>>>,
    ack: &AgentInstanceClientMessage,
) {
    let AgentInstanceClientMessage::ChannelMessageAck {
        channel_id,
        sequence,
        ..
    } = ack
    else {
        return;
    };
    // Authority folds acks by sequence, so one without a sequence cannot move the
    // cursor and is not worth replaying.
    let Some(sequence) = *sequence else {
        return;
    };
    let Ok(mut acks) = last_channel_acks.lock() else {
        return;
    };
    let newer = match acks.get(channel_id) {
        Some(AgentInstanceClientMessage::ChannelMessageAck {
            sequence: Some(stored),
            ..
        }) => sequence > *stored,
        _ => true,
    };
    if newer {
        acks.insert(channel_id.clone(), ack.clone());
    }
}

/// Replays the newest ack per channel onto a freshly connected writer.
///
/// Returns how many were sent so a test can prove the convergence happened.
fn replay_last_channel_acks(
    last_channel_acks: &Arc<Mutex<HashMap<String, AgentInstanceClientMessage>>>,
    write_tx: &mpsc::Sender<String>,
) -> usize {
    let acks: Vec<AgentInstanceClientMessage> = match last_channel_acks.lock() {
        Ok(acks) => acks.values().cloned().collect(),
        Err(_) => return 0,
    };
    let mut sent = 0;
    for ack in acks {
        // Kept on failure rather than dropped: the next reconnect replays it
        // again, and Authority discards it as soon as the cursor is already ahead.
        if let Ok(json) = serde_json::to_string(&ack)
            && write_tx.try_send(json).is_ok()
        {
            sent += 1;
        }
    }
    sent
}

/// Bounded so a long outage cannot grow the queue without limit; the hub's
/// durable cursor still recovers anything evicted here.
const PENDING_ACK_LIMIT: usize = 512;

fn queue_pending_ack(
    pending_acks: &Arc<Mutex<VecDeque<AgentInstanceClientMessage>>>,
    ack: AgentInstanceClientMessage,
) {
    let Ok(mut queue) = pending_acks.lock() else {
        return;
    };
    if queue.len() >= PENDING_ACK_LIMIT {
        queue.pop_front();
    }
    queue.push_back(ack);
}

type UnansweredReports = Arc<Mutex<VecDeque<(String, AgentInstanceClientMessage)>>>;

/// A Run reports rarely; a Hub that never answers must not grow this.
const UNANSWERED_REPORT_LIMIT: usize = 64;

fn remember_unanswered_report(
    reports: &UnansweredReports,
    request_id: String,
    report: AgentInstanceClientMessage,
) {
    let Ok(mut queue) = reports.lock() else {
        return;
    };
    if let AgentInstanceClientMessage::ChannelActivity {
        message_id: Some(work_id),
        activity: crate::protocol::ChannelActivity::Work { .. },
        ..
    } = &report
    {
        // A newer checkpoint or final commit supersedes any earlier queued snapshot
        // of the same work span, so reconnects replay only the latest state.
        queue.retain(|(_, existing)| {
            !matches!(
                existing,
                AgentInstanceClientMessage::ChannelActivity {
                    message_id: Some(other_id),
                    activity: crate::protocol::ChannelActivity::Work { .. },
                    ..
                } if other_id == work_id
            )
        });
    }
    if queue.len() >= UNANSWERED_REPORT_LIMIT {
        queue.pop_front();
    }
    queue.push_back((request_id, report));
}

/// The Hub answered a report: it is settled, unless the Hub failed in a way it
/// says to try again, which the next connection does.
fn settle_unanswered_report(reports: &UnansweredReports, answer: &AgentInstanceServerMessage) {
    let Some(request_id) = server_message_request_id(answer) else {
        return;
    };
    if matches!(
        answer,
        AgentInstanceServerMessage::Error { failure: Some(failure), .. } if failure.retryable
    ) {
        return;
    }
    if let Ok(mut queue) = reports.lock() {
        queue.retain(|(unanswered, _)| *unanswered != request_id);
    }
}

/// Sends every unanswered report again on a freshly connected writer.
fn replay_unanswered_reports(
    reports: &UnansweredReports,
    write_tx: &mpsc::Sender<String>,
) -> usize {
    let unanswered: Vec<AgentInstanceClientMessage> = match reports.lock() {
        Ok(queue) => queue.iter().map(|(_, report)| report.clone()).collect(),
        Err(_) => return 0,
    };
    unanswered
        .iter()
        .filter_map(|report| serde_json::to_string(report).ok())
        .filter(|json| write_tx.try_send(json.clone()).is_ok())
        .count()
}

/// Replays queued acks onto a freshly connected writer, oldest first, so the
/// hub's channel cursor catches up before catch-up replay is requested.
fn flush_pending_acks(
    pending_acks: &Arc<Mutex<VecDeque<AgentInstanceClientMessage>>>,
    write_tx: &mpsc::Sender<String>,
) -> usize {
    let queued: Vec<AgentInstanceClientMessage> = match pending_acks.lock() {
        Ok(mut queue) => queue.drain(..).collect(),
        Err(_) => return 0,
    };
    let mut flushed = 0;
    for (index, ack) in queued.iter().enumerate() {
        let Ok(json) = serde_json::to_string(ack) else {
            continue;
        };
        if write_tx.try_send(json).is_err() {
            // The replacement writer is already saturated or gone: keep the
            // remaining acks for the next reconnect rather than losing them.
            if let Ok(mut queue) = pending_acks.lock() {
                for pending in queued[index..].iter().rev() {
                    queue.push_front(pending.clone());
                }
            }
            break;
        }
        flushed += 1;
    }
    flushed
}

fn advance_channel_waterline(
    channel_waterlines: &Arc<Mutex<HashMap<String, u64>>>,
    channel_id: String,
    sequence: Option<u64>,
) {
    let Some(sequence) = sequence else {
        return;
    };
    if let Ok(mut waterlines) = channel_waterlines.lock() {
        let current = waterlines.entry(channel_id).or_insert(0);
        *current = (*current).max(sequence);
    }
}

fn is_remote_shutdown_close_reason(reason: &str) -> bool {
    reason.starts_with("Stopped from xMatrix") || reason == "Session expired"
}

fn metadata_with_previous_instance_id(
    metadata: Option<serde_json::Value>,
    agent: &SerializedAgent,
) -> Option<serde_json::Value> {
    let Some(instance_id) = agent.instance_id.as_ref() else {
        return metadata;
    };
    metadata_with_previous_instance_id_value(metadata, instance_id)
}

fn metadata_with_persisted_previous_instance_id(
    metadata: Option<serde_json::Value>,
    resume_key: Option<&str>,
) -> Option<serde_json::Value> {
    if metadata_string(metadata.as_ref(), "previousInstanceId").is_some() {
        return metadata;
    }
    let Some(instance_id) = load_persisted_instance_id(resume_key) else {
        return metadata;
    };
    metadata_with_previous_instance_id_value(metadata, &instance_id)
}

fn metadata_with_previous_instance_id_value(
    metadata: Option<serde_json::Value>,
    instance_id: &str,
) -> Option<serde_json::Value> {
    let instance_id = instance_id.trim();
    if instance_id.is_empty() {
        return metadata;
    }
    let mut metadata = metadata.unwrap_or_else(|| serde_json::json!({}));
    if let serde_json::Value::Object(object) = &mut metadata {
        object.insert(
            "previousInstanceId".to_string(),
            serde_json::Value::String(instance_id.to_string()),
        );
        Some(metadata)
    } else {
        Some(serde_json::json!({ "previousInstanceId": instance_id }))
    }
}

fn metadata_string(metadata: Option<&serde_json::Value>, key: &str) -> Option<String> {
    let value = metadata?.as_object()?.get(key)?;
    value
        .as_str()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn instance_resume_key(
    relay_url: &str,
    agent_id: Option<&str>,
    agent_name: &str,
    agent_type: &str,
    metadata: Option<&serde_json::Value>,
) -> Option<String> {
    instance_resume_key_with_headless(
        relay_url,
        agent_id,
        agent_name,
        agent_type,
        metadata,
        crate::run_env::var("XMATRIX_HEADLESS").ok().is_some(),
    )
}

fn instance_resume_key_with_headless(
    relay_url: &str,
    agent_id: Option<&str>,
    agent_name: &str,
    agent_type: &str,
    metadata: Option<&serde_json::Value>,
    headless: bool,
) -> Option<String> {
    if headless {
        return None;
    }
    let channel_id = metadata_string(metadata, "autoJoinChannelId");
    let workspace = metadata_string(metadata, "workspaceCwd")
        .or_else(|| metadata_string(metadata, "cwd"))
        .or_else(|| metadata_string(metadata, "canonicalCwd"));
    let machine_id = metadata_string(metadata, "machineId")?;
    let identity = agent_id
        .map(str::to_string)
        .unwrap_or_else(|| format!("{agent_type}:{agent_name}"));
    Some(
        [
            relay_url.trim().to_string(),
            identity,
            channel_id.unwrap_or_default(),
            workspace.unwrap_or_default(),
            machine_id,
        ]
        .join("\0"),
    )
}

fn instance_resume_path(key: &str) -> PathBuf {
    let mut digest = 0xcbf29ce484222325u64;
    for byte in key.as_bytes() {
        digest ^= u64::from(*byte);
        digest = digest.wrapping_mul(0x100000001b3);
    }
    config::config_dir()
        .join("instance-resume")
        .join(format!("{digest:016x}.instance"))
}

fn load_persisted_instance_id(key: Option<&str>) -> Option<String> {
    let key = key?.trim();
    if key.is_empty() {
        return None;
    }
    std::fs::read_to_string(instance_resume_path(key))
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn save_persisted_instance_id(key: Option<&str>, instance_id: Option<&str>) {
    let Some(key) = key.map(str::trim).filter(|value| !value.is_empty()) else {
        return;
    };
    let Some(instance_id) = instance_id.map(str::trim).filter(|value| !value.is_empty()) else {
        return;
    };
    let path = instance_resume_path(key);
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(path, instance_id);
}

fn clear_persisted_instance_id(key: Option<&str>) {
    let Some(key) = key.map(str::trim).filter(|value| !value.is_empty()) else {
        return;
    };
    let _ = std::fs::remove_file(instance_resume_path(key));
}

fn spawn_ping(
    write_tx: mpsc::Sender<String>,
    generation_id: u64,
    last_server_activity_ms: std::sync::Arc<std::sync::atomic::AtomicU64>,
    signals: ConnectionSignals,
    event_tx: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let mut next_delay_ms = HEARTBEAT_INTERVAL_MS;
        let mut awaiting_since_ms: Option<u64> = None;

        loop {
            tokio::time::sleep(std::time::Duration::from_millis(next_delay_ms)).await;

            if signals
                .generation
                .load(std::sync::atomic::Ordering::Acquire)
                != generation_id
            {
                return;
            }

            let last_activity_ms =
                last_server_activity_ms.load(std::sync::atomic::Ordering::Acquire);
            let silence_ms = now_ms().saturating_sub(last_activity_ms);

            if silence_ms >= HEARTBEAT_TIMEOUT_MS {
                // Heartbeat timeout — connection is dead
                signals.disconnect(
                    generation_id,
                    &event_tx,
                    format!("No server activity for {silence_ms}ms"),
                );
                return;
            }

            if let Some(waiting_since_ms) = awaiting_since_ms
                && last_activity_ms > waiting_since_ms
            {
                awaiting_since_ms = None;
                next_delay_ms = HEARTBEAT_INTERVAL_MS;
                continue;
            }

            if write_tx.try_send(EDGE_HEARTBEAT_FRAME.to_string()).is_err() {
                signals.disconnect(generation_id, &event_tx, "Write channel closed".into());
                return;
            }

            awaiting_since_ms = Some(last_activity_ms);
            next_delay_ms = match awaiting_since_ms {
                Some(_) if next_delay_ms >= HEARTBEAT_INTERVAL_MS => HEARTBEAT_RETRY_BASE_MS,
                Some(_) => (next_delay_ms.saturating_mul(2)).min(HEARTBEAT_RETRY_MAX_MS),
                None => HEARTBEAT_INTERVAL_MS,
            };
        }
    })
}

fn emit_client_network_samples(
    relay_url: &str,
    token: &Arc<RwLock<String>>,
    history_channels: &Arc<Mutex<HashSet<String>>>,
    mode: &'static str,
    network_state: &'static str,
    result: &'static str,
    latency_ms: Option<u64>,
    reconnect_attempt: Option<u32>,
    last_server_activity_age_ms: Option<u64>,
    // A code this file names (`websocket_connect_failed`), never an error's own
    // text: the Hub refuses any other reason (protocol diagnostic-events).
    reason: Option<&'static str>,
) {
    // Connected again: possibly a new network and country, so the next
    // send asks the Hub afresh.
    if network_state == "online" {
        crate::telemetry_consent::invalidate_consent();
    }
    let channels: Vec<String> = history_channels
        .lock()
        .map(|history| {
            history
                .iter()
                .take(CLIENT_NETWORK_SAMPLE_MAX_CHANNELS)
                .cloned()
                .collect()
        })
        .unwrap_or_default();
    if channels.is_empty() {
        return;
    }

    let token_value = match token.read() {
        Ok(token) => token.clone(),
        Err(_) => return,
    };
    let url = with_route(
        &derive_http_base_url(relay_url),
        HubRoutes::OBSERVABLE_CLIENT_METRICS,
    );

    let hub_base_url = derive_http_base_url(relay_url);
    tokio::spawn(async move {
        // Decided before anything leaves the machine (telemetry_consent.rs).
        if !crate::telemetry_consent::telemetry_allowed_now(&hub_base_url, &token_value).await {
            return;
        }
        for channel_id in channels {
            let mut body = serde_json::json!({
                "clientKind": "cli",
                "mode": mode,
                "networkState": network_state,
                "result": result,
                "channelId": channel_id,
            });
            if let Some(latency_ms) = latency_ms {
                body["latencyMs"] = serde_json::json!(latency_ms);
            }
            if let Some(reconnect_attempt) = reconnect_attempt {
                body["reconnectAttempt"] = serde_json::json!(reconnect_attempt);
            }
            if let Some(last_server_activity_age_ms) = last_server_activity_age_ms {
                body["lastServerActivityAgeMs"] = serde_json::json!(last_server_activity_age_ms);
            }
            if let Some(reason) = reason {
                body["reason"] = serde_json::json!(reason);
            }

            if http::request_json::<serde_json::Value>(&url, "POST", Some(&token_value), Some(body))
                .await
                .is_err()
            {
                let now = now_ms();
                if should_log_client_network_sample_failure(
                    now,
                    &LAST_CLIENT_NETWORK_SAMPLE_FAILURE_LOG_MS,
                ) {
                    eprintln!(
                        "{} xMatrix client network telemetry upload failed; later failures are suppressed for 60s",
                        trace_timestamp_now()
                    );
                }
            }
        }
    });
}

fn should_log_client_network_sample_failure(now_ms: u64, last_log_ms: &AtomicU64) -> bool {
    let last = last_log_ms.load(Ordering::Relaxed);
    now_ms.saturating_sub(last) >= CLIENT_NETWORK_SAMPLE_FAILURE_LOG_INTERVAL_MS
        && last_log_ms
            .compare_exchange(last, now_ms, Ordering::Relaxed, Ordering::Relaxed)
            .is_ok()
}

pub(crate) fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}


fn agent_operation_error(
    message: String,
    failure: Option<crate::protocol::AgentOperationFailure>,
) -> CliError {
    match failure {
        Some(failure) => crate::error::AgentOperationError { message, failure }.into(),
        None => CliError::Relay(message),
    }
}
