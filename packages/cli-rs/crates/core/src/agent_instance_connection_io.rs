use std::{
    collections::{HashMap, HashSet, VecDeque},
    path::PathBuf,
    sync::{
        Arc, Mutex, RwLock,
        atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering},
    },
    time::Duration,
};

use futures_util::StreamExt;
use tokio::sync::{Notify, mpsc, oneshot};
use tokio_tungstenite::tungstenite::Message;

use crate::agent_instance_delivery::{
    PROMPT_CARRIED_HISTORY, RegisteredAuthor, accept_or_deduplicate_edit_wake,
    delivery_is_acknowledged_and_dropped, join_after_sequence, join_edit_watermark,
    keep_context_for_next_turn, keep_updated_block_for_next_turn, spawn_initial_message_id,
};
use crate::agent_trace_read::{
    TRACE_HISTORY_MAX_WAIT_MS, TraceHistoryRead, read_trace_history, try_start_trace_wait,
    wait_for_trace_history,
};
use crate::agent_trace_store::{AgentHostTraceStore, trace_timestamp_now};
use crate::config;
use crate::error::{CliError, Result};
use crate::http;
use crate::websocket::{
    self, ClientWebSocket, TaskSlot, TimedWrite, hub_restarting, upgrade_required_close_reason,
};

use super::*;

pub(super) type UnansweredReports = Mutex<VecDeque<(String, AgentInstanceClientMessage)>>;
type WsRead = futures_util::stream::SplitStream<ClientWebSocket>;
type WsWrite = futures_util::stream::SplitSink<ClientWebSocket, Message>;

const PENDING_ACK_LIMIT: usize = 512;
const UNANSWERED_REPORT_LIMIT: usize = 64;

#[derive(Default, Clone, Debug)]
pub(super) struct ChannelEditCursorState {
    pub(super) joined: bool,
    pub(super) truncated: bool,
    pub(super) confirmed: Option<(i128, String)>,
    pub(super) pending_join: Option<(i128, String, usize)>,
    pub(super) pending_continuation: Option<(EditCatchupCursor, usize)>,
}

/// Shared runtime state owned by one `AgentInstanceConnectionClient` and cloned
/// via a single `Arc<SessionIo>` into the writer, reader, ping, reaper, and
/// reconnect supervisor tasks.
pub(super) struct SessionIo {
    pub(super) write_tx: Mutex<Option<mpsc::Sender<String>>>,
    pub(super) event_tx: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    pub(super) pending:
        tokio::sync::Mutex<HashMap<String, oneshot::Sender<AgentInstanceServerMessage>>>,
    pub(super) last_server_activity_ms: AtomicU64,
    pub(super) generation: AtomicU64,
    pub(super) disconnect_notify: Notify,
    pub(super) disconnect_generation: AtomicU64,
    pub(super) intentional_close: AtomicBool,
    pub(super) writer_handle: TaskSlot,
    pub(super) read_handle: TaskSlot,
    pub(super) ping_handle: TaskSlot,
    pub(super) channel_waterlines: Mutex<HashMap<String, u64>>,
    pub(super) channel_edit_cursors: Mutex<HashMap<String, ChannelEditCursorState>>,
    pub(super) latest_presence: Mutex<Option<AgentPresenceSnapshot>>,
    pub(super) trace_store: Mutex<AgentHostTraceStore>,
    pub(super) registered_author: Mutex<Option<RegisteredAuthor>>,
    pub(super) last_channel_acks: Mutex<HashMap<String, AgentInstanceClientMessage>>,
    pub(super) unanswered_reports: UnansweredReports,
    pub(super) channel_deliveries: Mutex<ChannelDeliveryDeduper>,
    pub(super) live_output: Mutex<LiveOutputLink>,
    pub(super) live_output_notify: Arc<Notify>,
    pub(super) instance_resume_key: Option<String>,
}

impl SessionIo {
    pub(super) fn new(
        event_tx: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
        instance_resume_key: Option<String>,
    ) -> Self {
        Self {
            write_tx: Mutex::new(None),
            event_tx,
            pending: tokio::sync::Mutex::new(HashMap::new()),
            last_server_activity_ms: AtomicU64::new(now_ms()),
            generation: AtomicU64::new(0),
            disconnect_notify: Notify::new(),
            disconnect_generation: AtomicU64::new(0),
            intentional_close: AtomicBool::new(false),
            writer_handle: TaskSlot::default(),
            read_handle: TaskSlot::default(),
            ping_handle: TaskSlot::default(),
            channel_waterlines: Mutex::new(HashMap::new()),
            channel_edit_cursors: Mutex::new(HashMap::new()),
            latest_presence: Mutex::new(None),
            trace_store: Mutex::new(AgentHostTraceStore::default()),
            registered_author: Mutex::new(None),
            last_channel_acks: Mutex::new(HashMap::new()),
            unanswered_reports: Mutex::new(VecDeque::new()),
            channel_deliveries: Mutex::new(ChannelDeliveryDeduper::default()),
            live_output: Mutex::new(LiveOutputLink::default()),
            live_output_notify: Arc::new(Notify::new()),
            instance_resume_key,
        }
    }

    pub(super) fn abort_io_tasks(&self) {
        self.writer_handle.abort();
        self.ping_handle.abort();
        self.read_handle.abort();
    }

    pub(super) fn signal_disconnect(&self, generation_id: u64, reason: String) {
        signal_disconnect_raw(
            generation_id,
            &self.generation,
            &self.intentional_close,
            &self.disconnect_notify,
            &self.disconnect_generation,
            &self.event_tx,
            reason,
        );
    }

    pub(super) fn stop_with_reason(&self, reason: String) {
        self.intentional_close.store(true, Ordering::Release);
        let _ = self.event_tx.send(AgentInstanceConnectionEvent::Server(
            AgentInstanceServerMessage::ShutdownRequested {
                reason: Some(reason),
            },
        ));
    }

    pub(super) fn bind_registered_agent(&self, agent: &SerializedAgent) {
        if let Ok(mut store) = self.trace_store.lock() {
            store.bind_session(agent, now_ms());
        }
        if let Ok(mut author) = self.registered_author.lock() {
            *author = crate::agent_instance_delivery::registered_author_from(agent);
        }
        save_persisted_instance_id(
            self.instance_resume_key.as_deref(),
            agent.instance_id.as_deref(),
        );
    }

    pub(super) fn shutdown(&self, message: AgentInstanceServerMessage) {
        self.intentional_close.store(true, Ordering::Release);
        clear_persisted_instance_id(self.instance_resume_key.as_deref());
        terminate_trace_store(&self.trace_store, None);
        let _ = self
            .event_tx
            .send(AgentInstanceConnectionEvent::Server(message));
    }

    pub(super) fn terminate_on_shutdown(&self, reason: Option<String>) {
        self.shutdown(AgentInstanceServerMessage::ShutdownRequested { reason });
    }

    pub(super) fn install(
        self: &Arc<Self>,
        write: WsWrite,
        read: WsRead,
        generation_id: u64,
    ) -> Result<mpsc::Sender<String>> {
        let (write_tx, write_rx) = mpsc::channel::<String>(WRITE_CHANNEL_CAPACITY);
        self.writer_handle
            .replace(spawn_writer(write, write_rx, generation_id, self.clone()));
        if let Err(err) =
            install_connected_writer(&self.write_tx, &self.latest_presence, write_tx.clone())
        {
            self.writer_handle.abort();
            return Err(err);
        }
        self.read_handle.replace(spawn_reader(
            read,
            ReaderContext {
                generation_id,
                io: self.clone(),
                trace_waits: Arc::default(),
                write_tx: write_tx.clone(),
                spawn_initial_message_id: spawn_initial_message_id(),
            },
        ));
        self.ping_handle
            .replace(spawn_ping(write_tx.clone(), generation_id, self.clone()));
        Ok(write_tx)
    }
}

pub(super) fn shutdown_requested_error_message(reason: Option<&str>) -> String {
    reason
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| format!("Shutdown requested by server: {value}"))
        .unwrap_or_else(|| "Shutdown requested by server".to_string())
}

pub(super) fn store_hub_capabilities(
    store: &Arc<RwLock<Vec<String>>>,
    advertised: Option<Vec<String>>,
) {
    if let Ok(mut capabilities) = store.write() {
        *capabilities = advertised.unwrap_or_default();
    }
}

pub(super) fn terminate_trace_store(store: &Mutex<AgentHostTraceStore>, instance_id: Option<&str>) {
    if let Ok(mut store) = store.lock() {
        store.terminate(instance_id);
    }
}

pub(super) fn install_connected_writer(
    slot: &Mutex<Option<mpsc::Sender<String>>>,
    latest_presence: &Mutex<Option<AgentPresenceSnapshot>>,
    writer: mpsc::Sender<String>,
) -> Result<()> {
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

pub(super) fn spawn_trace_reaper<F>(io: Arc<SessionIo>, now: F) -> tokio::task::JoinHandle<()>
where
    F: Fn() -> u64 + Send + Sync + 'static,
{
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_millis(TRACE_REAP_INTERVAL_MS));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            if io.intentional_close.load(Ordering::Acquire) {
                return;
            }
            if let Ok(mut store) = io.trace_store.lock() {
                store.reap_expired(now());
            }
            if let Ok(mut latest) = io.latest_presence.lock()
                && let Some(snapshot) = latest.as_mut()
            {
                snapshot.observe_issue_in_place(&io.write_tx, |tracker| tracker.tick(now()));
            }
        }
    })
}

pub(super) fn signal_disconnect_raw(
    generation_id: u64,
    generation: &AtomicU64,
    intentional_close: &AtomicBool,
    disconnect_notify: &Notify,
    disconnect_generation: &AtomicU64,
    event_tx: &mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    reason: String,
) {
    if generation.load(Ordering::Acquire) != generation_id
        || intentional_close.load(Ordering::Acquire)
    {
        return;
    }
    if disconnect_generation.swap(generation_id, Ordering::AcqRel) == generation_id {
        return;
    }
    let _ = event_tx.send(AgentInstanceConnectionEvent::Disconnected { reason });
    disconnect_notify.notify_one();
}

pub(super) fn serialize_connect_message(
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
            release_channel: infer_release_channel(client_version),
            platform: coarse_client_platform(),
            protocol_version: http::CLIENT_COMPATIBILITY_PROTOCOL_VERSION,
            capabilities,
        },
        run_context,
        join_channel,
    })?)
}

pub(super) struct HandshakeFailure {
    pub(super) outcome: &'static str,
    pub(super) reason: &'static str,
    pub(super) error: CliError,
}

impl HandshakeFailure {
    pub(super) fn failed(reason: &'static str, error: CliError) -> Self {
        Self {
            outcome: "failed",
            reason,
            error,
        }
    }

    fn timeout(error: CliError) -> Self {
        Self {
            outcome: "timeout",
            reason: "registration_response_timeout",
            error,
        }
    }
}

pub(super) async fn open_and_register_socket<T>(
    relay_url: &str,
    build_register: impl FnOnce() -> std::result::Result<(String, T), HandshakeFailure>,
) -> std::result::Result<(WsWrite, WsRead, AgentInstanceServerMessage, T), HandshakeFailure> {
    let ws_stream = match websocket::connect_endpoint(
        relay_url,
        http::ClientComponent::Daemon,
        Duration::from_millis(CONNECT_TIMEOUT_MS),
    )
    .await
    {
        Ok(Ok(stream)) => stream,
        Ok(Err(err)) => return Err(HandshakeFailure::failed("websocket_connect_failed", err)),
        Err(_) => {
            return Err(HandshakeFailure::failed(
                "websocket_connect_failed",
                CliError::Relay(format!(
                    "WebSocket handshake timed out after {CONNECT_TIMEOUT_MS}ms"
                )),
            ));
        }
    };
    let (mut write, mut read) = ws_stream.split();
    let (json, extra) = build_register()?;
    websocket::send_frame_with_timeout(
        &mut write,
        Message::Text(json.into()),
        WS_SEND_TIMEOUT,
        "WebSocket",
    )
    .await
    .map_err(|err| HandshakeFailure::failed("register_send_failed", CliError::Relay(err)))?;
    let first_msg = match tokio::time::timeout(
        Duration::from_secs(REGISTER_RESPONSE_TIMEOUT_SECS),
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
    let text = first_msg.into_text().map_err(|e| {
        HandshakeFailure::failed(
            "registration_non_text_message",
            CliError::Relay(format!("Non-text message: {e}")),
        )
    })?;
    let server_msg = serde_json::from_str::<AgentInstanceServerMessage>(&text).map_err(|e| {
        HandshakeFailure::failed(
            "unexpected_registration_response",
            CliError::Relay(format!("Parse error: {e}")),
        )
    })?;
    Ok((write, read, server_msg, extra))
}

fn spawn_writer(
    write: WsWrite,
    write_rx: mpsc::Receiver<String>,
    generation_id: u64,
    io: Arc<SessionIo>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let gen_ref = &io.generation;
        if let Err(reason) = websocket::run_timed_ws_writer(
            write,
            write_rx,
            WS_SEND_TIMEOUT,
            "WebSocket",
            false,
            || gen_ref.load(Ordering::Acquire) == generation_id,
            |msg| TimedWrite::from(Message::Text(msg.into())),
        )
        .await
        {
            io.signal_disconnect(generation_id, reason);
        }
    })
}

pub(super) async fn send_trace_history_response(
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
    io: Arc<SessionIo>,
    trace_waits: Arc<AtomicUsize>,
    write_tx: mpsc::Sender<String>,
    spawn_initial_message_id: Option<String>,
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
        remember_last_channel_ack(&self.io.last_channel_acks, &ack);
        if let Ok(json) = serde_json::to_string(&ack) {
            let _ = self.write_tx.try_send(json);
        }
        advance_channel_waterline(
            &self.io.channel_waterlines,
            message.channel_id.clone(),
            message.sequence,
        );
    }
}

#[derive(Default)]
pub(super) struct ChannelDeliveryDeduper {
    keys: HashSet<(String, String, u64)>,
    order: VecDeque<(String, String, u64)>,
}

impl ChannelDeliveryDeduper {
    pub(super) fn accept(&mut self, server_msg: &AgentInstanceServerMessage) -> bool {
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
        let io = &ctx.io;
        while let Some(result) = read.next().await {
            if io.generation.load(Ordering::Acquire) != ctx.generation_id {
                return;
            }
            let Ok(msg) = result else {
                break;
            };
            let text = match msg {
                Message::Text(text) => text.to_string(),
                Message::Close(frame) => {
                    if let Some(message) = upgrade_required_close_reason(
                        frame.as_ref(),
                        "This xMatrix daemon must be updated before reconnecting.",
                    ) {
                        io.stop_with_reason(message);
                        return;
                    }
                    let reason = frame
                        .as_ref()
                        .map(|frame| frame.reason.to_string())
                        .unwrap_or_default();
                    if is_remote_shutdown_close_reason(&reason) {
                        io.terminate_on_shutdown(Some(reason));
                        return;
                    }
                    break;
                }
                _ => continue,
            };
            io.last_server_activity_ms
                .store(now_ms(), Ordering::Release);
            let Ok(server_msg) = serde_json::from_str::<AgentInstanceServerMessage>(&text) else {
                continue;
            };
            let Some(server_msg) = runtime_instruction(server_msg) else {
                continue;
            };
            if let Some((cont_channel_id, cont_cursor)) =
                remember_channel_edit_cursor(&io.channel_edit_cursors, &server_msg)
            {
                send_edit_catchup_continuation(
                    &ctx.write_tx,
                    &io.channel_waterlines,
                    &io.channel_edit_cursors,
                    cont_channel_id,
                    cont_cursor,
                );
            }
            let first_delivery = io
                .channel_deliveries
                .lock()
                .map_or(true, |mut deliveries| deliveries.accept(&server_msg));
            if !first_delivery {
                if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } =
                    &server_msg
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
                    if let Some(tx) = io.pending.lock().await.remove(request_id) {
                        let _ = tx.send(server_msg.clone());
                    }
                } else {
                    let _ = io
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
                let wait = wait_ms
                    .filter(|_| since.is_some() && before.is_none())
                    .map(|ms| Duration::from_millis(u64::from(ms.min(TRACE_HISTORY_MAX_WAIT_MS))))
                    .filter(|wait| !wait.is_zero());
                match wait {
                    Some(wait) if try_start_trace_wait(&ctx.trace_waits) => {
                        let io = io.clone();
                        let write_tx = ctx.write_tx.clone();
                        let waits = ctx.trace_waits.clone();
                        tokio::spawn(async move {
                            let history =
                                wait_for_trace_history(&io.trace_store, &read, wait).await;
                            waits.fetch_sub(1, Ordering::AcqRel);
                            let _ = send_trace_history_response(&write_tx, &read.response(history))
                                .await;
                        });
                    }
                    _ => {
                        let history = read_trace_history(&io.trace_store, &read);
                        let _ = send_trace_history_response(&ctx.write_tx, &read.response(history))
                            .await;
                    }
                }
                continue;
            }
            if let AgentInstanceServerMessage::LiveOutputWanted { channel_id, for_ms } = server_msg
            {
                note_live_output_wanted(&io.live_output, ctx.generation_id, channel_id, for_ms);
                io.live_output_notify.notify_waiters();
                continue;
            }
            if let AgentInstanceServerMessage::ChannelMessageUpdated {
                channel_id,
                message,
            } = &server_msg
            {
                let own_author = io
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
                io.shutdown(server_msg);
                return;
            }
            if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } = &server_msg
            {
                let channel_id = &message.channel_id;
                let own_author = io
                    .registered_author
                    .lock()
                    .ok()
                    .and_then(|author| author.clone());
                if let Some(retry) = channel_turn_retry(message)
                    && retry.expires_at > now_ms()
                    && own_author
                        .as_ref()
                        .is_some_and(|author| author.is_instance(&retry.instance_id))
                {
                    let matches_report = io.unanswered_reports.lock().ok().is_some_and(|reports| {
                        reports.iter().any(|(id, report)| {
                            id == &retry.request_id
                                && matches!(report,
                                    AgentInstanceClientMessage::AgentTurnRetry { operation_id, action, .. }
                                    if operation_id == &retry.operation_id && action == "failed")
                        })
                    });
                    if matches_report
                        && let Some(waiting) = io.pending.lock().await.remove(&retry.request_id)
                        && waiting.send(server_msg.clone()).is_ok()
                    {
                        ctx.acknowledge_channel_delivery(message);
                        continue;
                    }
                }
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
                    let waterline = io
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
                    ctx.acknowledge_channel_delivery(message);
                    continue;
                }
                if !own_continuation && !accept_or_deduplicate_edit_wake(&server_msg) {
                    ctx.acknowledge_channel_delivery(message);
                    continue;
                }
            }
            remember_channel_waterline(&io.channel_waterlines, &server_msg);
            settle_unanswered_report(&io.unanswered_reports, &server_msg);

            if let Some(rid) = server_message_request_id(&server_msg) {
                if let Some(tx) = io.pending.lock().await.remove(&rid) {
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
                    &io.live_output,
                    ctx.generation_id,
                    channel_id.clone(),
                    block_id.clone(),
                    reason,
                );
                io.live_output_notify.notify_one();
                continue;
            }

            let _ = io
                .event_tx
                .send(AgentInstanceConnectionEvent::Server(server_msg));
        }

        io.signal_disconnect(ctx.generation_id, "WebSocket read stream ended".into());
    })
}

fn confirmed_or_carried_edit_watermark(
    channel_edit_cursors: &Mutex<HashMap<String, ChannelEditCursorState>>,
    channel_id: &str,
) -> AgentInstanceJoinEditWatermark {
    channel_edit_cursors
        .lock()
        .ok()
        .and_then(|cursors| {
            cursors
                .get(channel_id)
                .and_then(|state| state.confirmed.as_ref())
                .map(|(_, ts)| AgentInstanceJoinEditWatermark {
                    edited_after: Some(ts.clone()),
                    ..Default::default()
                })
        })
        .unwrap_or_else(|| join_edit_watermark(channel_id, PROMPT_CARRIED_HISTORY.get()))
}

pub(super) fn send_reconnect_channel_catchups(
    io: &SessionIo,
    history_channels: &Mutex<HashSet<String>>,
    hub_capabilities: &RwLock<Vec<String>>,
    new_write_tx: &mpsc::Sender<String>,
) {
    let channels_for_catchup: Vec<String> = history_channels
        .lock()
        .map(|set| set.iter().cloned().collect())
        .unwrap_or_default();
    let supports_edit_catchup = hub_capabilities.read().ok().is_some_and(|caps| {
        caps.iter()
            .any(|cap| cap == AGENT_JOIN_EDIT_CATCHUP_CAPABILITY)
    });
    for channel_id in channels_for_catchup {
        let after_sequence = io
            .channel_waterlines
            .lock()
            .ok()
            .and_then(|waterlines| waterlines.get(&channel_id).copied());
        let edit_watermark = if supports_edit_catchup {
            confirmed_or_carried_edit_watermark(&io.channel_edit_cursors, &channel_id)
        } else {
            AgentInstanceJoinEditWatermark::default()
        };
        let msg = reconnect_channel_catchup_message(channel_id, after_sequence, edit_watermark);
        if let Ok(json) = serde_json::to_string(&msg) {
            let _ = new_write_tx.try_send(json);
        }
    }
}

pub(super) fn authority_compatible_channel_message(
    channel_id: String,
    body: String,
) -> AgentInstanceClientMessage {
    AgentInstanceClientMessage::ChannelMessage {
        request_id: None,
        channel_id,
        body,
        reply_to_message_id: None,
        app_mentions: None,
        metadata: None,
    }
}

pub(super) fn server_message_request_id(server_msg: &AgentInstanceServerMessage) -> Option<String> {
    match server_msg {
        AgentInstanceServerMessage::AgentTurnRetryDecision { request_id, .. } => {
            Some(request_id.clone())
        }
        AgentInstanceServerMessage::Error { request_id, .. }
        | AgentInstanceServerMessage::Pong { request_id, .. }
        | AgentInstanceServerMessage::Unregistered { request_id, .. }
        | AgentInstanceServerMessage::ChannelJoined { request_id, .. }
        | AgentInstanceServerMessage::ChannelLeft { request_id, .. }
        | AgentInstanceServerMessage::ChannelHistory { request_id, .. }
        | AgentInstanceServerMessage::ChannelMessageDispatched { request_id, .. }
        | AgentInstanceServerMessage::BlockStreamResult { request_id, .. } => request_id.clone(),
        _ => None,
    }
}

pub(super) fn remember_channel_waterline(
    channel_waterlines: &Mutex<HashMap<String, u64>>,
    server_msg: &AgentInstanceServerMessage,
) {
    let AgentInstanceServerMessage::ChannelHistory {
        channel_id,
        messages,
        ..
    } = server_msg
    else {
        return;
    };
    let sequence = messages.iter().filter_map(|message| message.sequence).max();
    advance_channel_waterline(channel_waterlines, channel_id.clone(), sequence);
}

fn commit_confirmed_edit_cursor(state: &mut ChannelEditCursorState, nanos: i128, raw: String) {
    if !matches!(state.confirmed, Some((existing, _)) if nanos <= existing) {
        state.confirmed = Some((nanos, raw));
    }
}

fn advance_channel_edit_cursor(
    channel_edit_cursors: &Mutex<HashMap<String, ChannelEditCursorState>>,
    channel_id: &str,
    server_ts: Option<&str>,
    is_edit_catchup_frame: bool,
) -> Option<(String, EditCatchupCursor)> {
    let parsed = server_ts
        .map(str::trim)
        .filter(|ts| !ts.is_empty())
        .and_then(|raw| {
            crate::instant::parse_rfc3339_nanos(raw).map(|nanos| (nanos, raw.to_string()))
        });
    let Ok(mut cursors) = channel_edit_cursors.lock() else {
        return None;
    };
    let state = cursors.entry(channel_id.to_string()).or_default();
    if is_edit_catchup_frame && let Some((cursor, remaining)) = state.pending_continuation.clone() {
        if remaining <= 1 {
            state.pending_continuation = None;
            return Some((channel_id.to_string(), cursor));
        }
        state.pending_continuation = Some((cursor, remaining - 1));
        return None;
    }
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

pub(super) fn clear_pending_join_edit_cursors(
    channel_edit_cursors: &Mutex<HashMap<String, ChannelEditCursorState>>,
) {
    if let Ok(mut cursors) = channel_edit_cursors.lock() {
        for state in cursors.values_mut() {
            state.joined = false;
            state.pending_join = None;
            state.pending_continuation = None;
        }
    }
}

pub(super) fn send_edit_catchup_continuation(
    write_tx: &mpsc::Sender<String>,
    channel_waterlines: &Mutex<HashMap<String, u64>>,
    channel_edit_cursors: &Mutex<HashMap<String, ChannelEditCursorState>>,
    channel_id: String,
    cursor: EditCatchupCursor,
) {
    let after_sequence = channel_waterlines
        .lock()
        .ok()
        .and_then(|waterlines| waterlines.get(&channel_id).copied())
        .or_else(|| join_after_sequence(&channel_id, PROMPT_CARRIED_HISTORY.get()));
    let mut edit_watermark = confirmed_or_carried_edit_watermark(channel_edit_cursors, &channel_id);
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

pub(super) fn remember_channel_edit_cursor(
    channel_edit_cursors: &Mutex<HashMap<String, ChannelEditCursorState>>,
    server_msg: &AgentInstanceServerMessage,
) -> Option<(String, EditCatchupCursor)> {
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
            let Some(raw) = server_time
                .as_deref()
                .map(str::trim)
                .filter(|ts| !ts.is_empty())
            else {
                state.pending_join = None;
                return None;
            };
            let nanos = crate::instant::parse_rfc3339_nanos(raw)?;
            if pending > 0 {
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
            message_edit_ts(message),
            true,
        ),
        AgentInstanceServerMessage::ChannelMessageReceived { message, .. } => {
            advance_channel_edit_cursor(
                channel_edit_cursors,
                &message.channel_id,
                message_edit_ts(message),
                message.edited_at.is_some(),
            )
        }
        AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => {
            advance_channel_edit_cursor(
                channel_edit_cursors,
                &message.channel_id,
                message_edit_ts(message),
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
                    message_edit_ts(message),
                    false,
                );
            }
            None
        }
        _ => None,
    }
}

fn message_edit_ts(message: &ChannelMessage) -> Option<&str> {
    message
        .edited_at
        .as_deref()
        .or(Some(message.sent_at.as_str()))
}

pub(super) fn remember_last_channel_ack(
    last_channel_acks: &Mutex<HashMap<String, AgentInstanceClientMessage>>,
    ack: &AgentInstanceClientMessage,
) {
    let AgentInstanceClientMessage::ChannelMessageAck {
        channel_id,
        sequence: Some(sequence),
        ..
    } = ack
    else {
        return;
    };
    let Ok(mut acks) = last_channel_acks.lock() else {
        return;
    };
    let newer = match acks.get(channel_id) {
        Some(AgentInstanceClientMessage::ChannelMessageAck {
            sequence: Some(stored),
            ..
        }) => *sequence > *stored,
        _ => true,
    };
    if newer {
        acks.insert(channel_id.clone(), ack.clone());
    }
}

fn replay_serialized_frames<'a>(
    frames: impl Iterator<Item = &'a AgentInstanceClientMessage>,
    write_tx: &mpsc::Sender<String>,
) -> usize {
    frames
        .filter_map(|frame| serde_json::to_string(frame).ok())
        .filter(|json| write_tx.try_send(json.clone()).is_ok())
        .count()
}

pub(super) fn replay_last_channel_acks(
    last_channel_acks: &Mutex<HashMap<String, AgentInstanceClientMessage>>,
    write_tx: &mpsc::Sender<String>,
) -> usize {
    let acks: Vec<_> = last_channel_acks
        .lock()
        .map(|acks| acks.values().cloned().collect())
        .unwrap_or_default();
    replay_serialized_frames(acks.iter(), write_tx)
}

pub(super) fn queue_pending_ack(
    pending_acks: &Mutex<VecDeque<AgentInstanceClientMessage>>,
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

pub(super) fn remember_unanswered_report(
    reports: &UnansweredReports,
    request_id: String,
    report: AgentInstanceClientMessage,
) {
    let Ok(mut queue) = reports.lock() else {
        return;
    };
    if let AgentInstanceClientMessage::ChannelActivity {
        message_id: Some(work_id),
        activity: ChannelActivity::Work { .. },
        ..
    } = &report
    {
        queue.retain(|(_, existing)| {
            !matches!(
                existing,
                AgentInstanceClientMessage::ChannelActivity {
                    message_id: Some(other_id),
                    activity: ChannelActivity::Work { .. },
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

pub(super) fn settle_unanswered_report(
    reports: &UnansweredReports,
    answer: &AgentInstanceServerMessage,
) {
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

pub(super) fn replay_unanswered_reports(
    reports: &UnansweredReports,
    write_tx: &mpsc::Sender<String>,
) -> usize {
    let unanswered: Vec<_> = reports
        .lock()
        .map(|queue| queue.iter().map(|(_, report)| report.clone()).collect())
        .unwrap_or_default();
    replay_serialized_frames(unanswered.iter(), write_tx)
}

pub(super) fn flush_pending_acks(
    pending_acks: &Mutex<VecDeque<AgentInstanceClientMessage>>,
    write_tx: &mpsc::Sender<String>,
) -> usize {
    let queued: Vec<_> = match pending_acks.lock() {
        Ok(mut queue) => queue.drain(..).collect(),
        Err(_) => return 0,
    };
    let mut flushed = 0;
    for (index, ack) in queued.iter().enumerate() {
        let Ok(json) = serde_json::to_string(ack) else {
            continue;
        };
        if write_tx.try_send(json).is_err() {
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

pub(super) fn advance_channel_waterline(
    channel_waterlines: &Mutex<HashMap<String, u64>>,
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

pub(super) fn is_remote_shutdown_close_reason(reason: &str) -> bool {
    reason.starts_with("Stopped from xMatrix") || reason == "Session expired"
}

pub(super) fn metadata_with_previous_instance_id(
    metadata: Option<serde_json::Value>,
    agent: &SerializedAgent,
) -> Option<serde_json::Value> {
    let Some(instance_id) = agent.instance_id.as_ref() else {
        return metadata;
    };
    metadata_with_previous_instance_id_value(metadata, instance_id)
}

pub(super) fn metadata_with_persisted_previous_instance_id(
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

pub(super) fn metadata_with_previous_instance_id_value(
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
    metadata?
        .as_object()?
        .get(key)?
        .as_str()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

pub(super) fn instance_resume_key(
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

pub(super) fn instance_resume_key_with_headless(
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

fn resume_path_for(key: Option<&str>) -> Option<PathBuf> {
    let key = key.map(str::trim).filter(|value| !value.is_empty())?;
    let mut digest = 0xcbf29ce484222325u64;
    for byte in key.as_bytes() {
        digest ^= u64::from(*byte);
        digest = digest.wrapping_mul(0x100000001b3);
    }
    Some(
        config::config_dir()
            .join("instance-resume")
            .join(format!("{digest:016x}.instance")),
    )
}

fn load_persisted_instance_id(key: Option<&str>) -> Option<String> {
    std::fs::read_to_string(resume_path_for(key)?)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

pub(super) fn save_persisted_instance_id(key: Option<&str>, instance_id: Option<&str>) {
    let (Some(path), Some(instance_id)) = (
        resume_path_for(key),
        instance_id.map(str::trim).filter(|value| !value.is_empty()),
    ) else {
        return;
    };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(path, instance_id);
}

fn clear_persisted_instance_id(key: Option<&str>) {
    if let Some(path) = resume_path_for(key) {
        let _ = std::fs::remove_file(path);
    }
}

pub(super) fn spawn_ping(
    write_tx: mpsc::Sender<String>,
    generation_id: u64,
    io: Arc<SessionIo>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let mut next_delay_ms = HEARTBEAT_INTERVAL_MS;
        let mut awaiting_since_ms: Option<u64> = None;

        loop {
            tokio::time::sleep(Duration::from_millis(next_delay_ms)).await;
            if io.generation.load(Ordering::Acquire) != generation_id {
                return;
            }
            let last_activity_ms = io.last_server_activity_ms.load(Ordering::Acquire);
            let silence_ms = now_ms().saturating_sub(last_activity_ms);
            if silence_ms >= HEARTBEAT_TIMEOUT_MS {
                io.signal_disconnect(
                    generation_id,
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
                io.signal_disconnect(generation_id, "Write channel closed".into());
                return;
            }
            awaiting_since_ms = Some(last_activity_ms);
            next_delay_ms = if next_delay_ms >= HEARTBEAT_INTERVAL_MS {
                HEARTBEAT_RETRY_BASE_MS
            } else {
                (next_delay_ms.saturating_mul(2)).min(HEARTBEAT_RETRY_MAX_MS)
            };
        }
    })
}

#[derive(Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct ClientNetworkSample {
    pub(super) mode: &'static str,
    pub(super) network_state: &'static str,
    pub(super) result: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) latency_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) reconnect_attempt: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) last_server_activity_age_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) reason: Option<&'static str>,
}

pub(super) fn emit_client_network_samples(
    relay_url: &str,
    token: &Arc<RwLock<String>>,
    history_channels: &Arc<Mutex<HashSet<String>>>,
    sample: ClientNetworkSample,
) {
    if sample.network_state == "online" {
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
    let (false, Ok(token_value)) = (channels.is_empty(), token.read().map(|t| t.clone())) else {
        return;
    };
    let hub_base_url = derive_http_base_url(relay_url);
    let url = with_route(&hub_base_url, HubRoutes::OBSERVABLE_CLIENT_METRICS);

    tokio::spawn(async move {
        if !crate::telemetry_consent::telemetry_allowed_now(&hub_base_url, &token_value).await {
            return;
        }
        let Ok(base) = serde_json::to_value(&sample) else {
            return;
        };
        for channel_id in channels {
            let mut body = base.clone();
            body["clientKind"] = serde_json::json!("cli");
            body["channelId"] = serde_json::json!(channel_id);
            if http::request_json::<serde_json::Value>(&url, "POST", Some(&token_value), Some(body))
                .await
                .is_err()
                && should_log_client_network_sample_failure(
                    now_ms(),
                    &LAST_CLIENT_NETWORK_SAMPLE_FAILURE_LOG_MS,
                )
            {
                eprintln!(
                    "{} xMatrix client network telemetry upload failed; later failures are suppressed for 60s",
                    trace_timestamp_now()
                );
            }
        }
    });
}

pub(super) fn should_log_client_network_sample_failure(
    now_ms: u64,
    last_log_ms: &AtomicU64,
) -> bool {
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

pub(super) fn agent_operation_error(
    message: String,
    failure: Option<AgentOperationFailure>,
) -> CliError {
    match failure {
        Some(failure) => crate::error::AgentOperationError { message, failure }.into(),
        None => CliError::Relay(message),
    }
}
