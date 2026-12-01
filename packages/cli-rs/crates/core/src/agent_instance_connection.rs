use std::{
    collections::{HashMap, HashSet, VecDeque},
    path::PathBuf,
    sync::{
        Arc, Mutex, RwLock,
        atomic::{AtomicU64, Ordering},
    },
};

use futures_util::{SinkExt, StreamExt};
use tokio::sync::{Notify, mpsc, oneshot};
use tokio_tungstenite::tungstenite::Message;

use crate::agent_instance_delivery::{
    PROMPT_CARRIED_HISTORY, RegisteredAuthor, delivery_is_acknowledged_and_dropped,
    join_after_sequence, keep_context_for_next_turn, keep_updated_block_for_next_turn,
    registered_author_from, spawn_initial_message_id,
};
pub use crate::agent_instance_delivery::{
    PromptCarriedHistory, record_prompt_carried_history, take_context_evicted_count,
    take_context_for_next_turn,
};
use crate::agent_runtime_issue::RuntimeIssueTracker;
use crate::agent_trace_read::{
    TRACE_HISTORY_MAX_WAIT_MS, TraceHistoryRead, read_trace_history, try_start_trace_wait,
    wait_for_trace_history,
};
use crate::agent_trace_store::{AgentHostTraceStore, trace_timestamp_now};
use crate::backoff::Backoff;
use crate::config;
use crate::connection_error::hub_restarting;
use crate::error::{CliError, Result};
use crate::http;
use crate::protocol::*;
use crate::websocket::connection_host;

const HEARTBEAT_INTERVAL_MS: u64 = 60_000;
const HEARTBEAT_RETRY_BASE_MS: u64 = 500;
const HEARTBEAT_RETRY_MAX_MS: u64 = 4_000;
const HEARTBEAT_TIMEOUT_MS: u64 = 90_000;
/// The Relay Runtime answers this exact frame itself (its WebSocket
/// auto-response, shared with the web's heartbeat) without waking the Durable
/// Object that owns this socket. It must match the Hub's `HUMAN_HEARTBEAT_PING`
/// byte for byte. Its answer carries no `ts`, so it never parses as a reply:
/// like any server frame it only proves the socket, which is all this probe asks.
pub(crate) const EDGE_HEARTBEAT_FRAME: &str = r#"{"type":"ping","requestId":"web-heartbeat"}"#;
const TRACE_REAP_INTERVAL_MS: u64 = HEARTBEAT_INTERVAL_MS;
const CONNECT_TIMEOUT_MS: u64 = 15_000;
const REGISTER_RESPONSE_TIMEOUT_SECS: u64 = 20;
const WS_SEND_TIMEOUT_MS: u64 = 10_000;
const REQUEST_TIMEOUT_MS: u64 = 30_000;
const WRITE_CHANNEL_CAPACITY: usize = 256;
/// A live output frame is written only while the writer has this much room,
/// so what people watch can never crowd out a channel message, an ack or a
/// control frame; a frame that finds less is dropped.
const LIVE_OUTPUT_WRITER_HEADROOM: usize = WRITE_CHANNEL_CAPACITY / 2;
/// The longest one `live_output_wanted` lasts, whatever it asks for: a watch
/// that is not renewed ends, so a wrong duration cannot keep frames flowing.
const LIVE_OUTPUT_WANT_MAX_MS: u64 = 5 * 60_000;
/// More Channels than one Instance writes in; past it a new want is not kept.
const LIVE_OUTPUT_WANT_MAX_CHANNELS: usize = 16;

// Reconnection constants
const RECONNECT_BASE: std::time::Duration = std::time::Duration::from_secs(1);
const RECONNECT_MAX: std::time::Duration = std::time::Duration::from_secs(30);
const CLIENT_NETWORK_SAMPLE_MAX_CHANNELS: usize = 1;
const CLIENT_NETWORK_SAMPLE_FAILURE_LOG_INTERVAL_MS: u64 = 60_000;
static LAST_CLIENT_NETWORK_SAMPLE_FAILURE_LOG_MS: AtomicU64 = AtomicU64::new(0);
const CHANNEL_ATTACHMENT_PRODUCT_MEDIA_MAX_BYTES: u64 = crate::private_upload::BLOB_MAX_BYTES;
const CHANNEL_ATTACHMENT_PRODUCT_MEDIA_NOT_FOUND_RETRY_MS: [u64; 2] = [100, 250];
// Delivery is at-least-once: a retry can race the first successful frame, and
// a reconnect replays everything after the last ack, including what this
// process already holds. A bounded identity window of what it was handed keeps
// each message one runtime turn.
const CHANNEL_DELIVERY_DEDUP_CAPACITY: usize = 1_024;

#[derive(Debug, Clone, Default)]
struct AgentPresenceSnapshot {
    status: Option<String>,
    activity: Option<String>,
    files: Option<Vec<String>>,
    intent: Option<String>,
    git_branch: Option<String>,
    capabilities: Option<Vec<String>>,
    runtime_state: Option<AgentRuntimeState>,
    goal: Option<Option<AgentGoalStatus>>,
    model: Option<String>,
    models: Option<Vec<AgentModelInfo>>,
    effort: Option<String>,
    commands: Option<Vec<AgentInstanceCommand>>,
    parameters: Option<Vec<crate::protocol::HarnessParameter>>,
    status_chips: Option<Vec<AgentStatusChip>>,
    usage: Option<LlmUsage>,
    runtime_issue: RuntimeIssueTracker,
    issue_dirty: bool,
    issue_projected: bool,
}

impl AgentPresenceSnapshot {
    fn merge(&mut self, update: &AgentInstanceClientMessage) {
        let AgentInstanceClientMessage::PresenceUpdate {
            status,
            activity,
            files,
            intent,
            git_branch,
            capabilities,
            runtime_state,
            goal,
            model,
            models,
            effort,
            commands,
            parameters,
            status_chips,
            usage,
            ..
        } = update
        else {
            return;
        };

        let previous_status = self.status.clone();
        let previous_issue = self.runtime_issue.public_state();
        merge_present(&mut self.status, status);
        merge_present(&mut self.activity, activity);
        merge_present(&mut self.files, files);
        merge_present(&mut self.intent, intent);
        merge_present(&mut self.git_branch, git_branch);
        merge_present(&mut self.capabilities, capabilities);
        if runtime_state.is_some() {
            self.runtime_state = runtime_state.as_deref().cloned();
        } else if status.as_deref().is_some_and(|value| value != "busy") {
            self.runtime_state = None;
        }
        self.runtime_issue.observe_presence(
            previous_status.as_deref(),
            status.as_deref(),
            self.runtime_state.as_ref(),
            now_ms(),
        );
        self.issue_dirty |= previous_issue != self.runtime_issue.public_state();
        if goal.is_some() {
            self.goal = goal.clone();
        }
        let previous_model = self.model.clone();
        let previous_model_label = self
            .status_chips
            .as_deref()
            .and_then(|chips| {
                chips
                    .iter()
                    .find(|chip| chip.id.eq_ignore_ascii_case("model"))
            })
            .and_then(|chip| chip.value.clone());
        merge_present(&mut self.model, model);
        let model_changed = self.model != previous_model;
        merge_present(&mut self.models, models);
        merge_present(&mut self.effort, effort);
        merge_present(&mut self.commands, commands);
        merge_present(&mut self.parameters, parameters);
        if status_chips.is_some() {
            self.status_chips = status_chips.clone();
            if self.model.is_some() {
                self.reconcile_model_chip(model_changed, previous_model_label.as_deref());
            }
        } else if model.is_some() || models.is_some() || effort.is_some() {
            self.refresh_model_effort_chips(model_changed, previous_model_label.as_deref());
        }
        if let Some(usage) = usage {
            merge_usage(&mut self.usage, usage);
        }
    }

    fn resolved_model_label(
        &self,
        model: &str,
        keep_existing: bool,
        existing_label: Option<&str>,
    ) -> String {
        if let Some(models) = self.models.as_deref() {
            return models
                .iter()
                .find(|item| item.id == model)
                .and_then(|item| item.display_name.as_deref())
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .unwrap_or(model)
                .to_string();
        }
        if keep_existing
            && let Some(label) = existing_label
                .map(str::trim)
                .filter(|value| !value.is_empty())
        {
            return label.to_string();
        }
        model.to_string()
    }

    fn reconcile_model_chip(&mut self, model_changed: bool, previous_model_label: Option<&str>) {
        let Some(model) = self
            .model
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        else {
            return;
        };
        let incoming_label = self
            .status_chips
            .as_deref()
            .and_then(|chips| {
                chips
                    .iter()
                    .find(|chip| chip.id.eq_ignore_ascii_case("model"))
            })
            .and_then(|chip| chip.value.as_deref());
        let fallback_label = if !model_changed
            && let Some(prev) = previous_model_label
            && incoming_label.is_none_or(|label| label == model)
        {
            Some(prev)
        } else {
            incoming_label
        };
        let resolved = self.resolved_model_label(model, true, fallback_label);
        if let Some(chips) = self.status_chips.as_mut()
            && let Some(chip) = chips
                .iter_mut()
                .find(|chip| chip.id.eq_ignore_ascii_case("model"))
        {
            chip.value = Some(resolved);
        }
    }

    fn refresh_model_effort_chips(
        &mut self,
        model_changed: bool,
        previous_model_label: Option<&str>,
    ) {
        let explicitly_managed = self.status_chips.is_some();
        let mut chips = self
            .status_chips
            .take()
            .unwrap_or_default()
            .into_iter()
            .filter(|chip| chip.id != "model" && chip.id != "effort")
            .collect::<Vec<_>>();
        if let Some(model) = self
            .model
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            let value = self.resolved_model_label(model, !model_changed, previous_model_label);
            chips.push(AgentStatusChip {
                id: "model".into(),
                label: "Model".into(),
                value: Some(value),
                source: None,
                percent: None,
                reset_at: None,
            });
        }
        if let Some(effort) = self
            .effort
            .as_deref()
            .filter(|value| !value.trim().is_empty())
        {
            chips.push(AgentStatusChip {
                id: "effort".into(),
                label: "Effort".into(),
                value: Some(effort.into()),
                source: None,
                percent: None,
                reset_at: None,
            });
        }
        self.status_chips = if explicitly_managed || !chips.is_empty() {
            Some(chips)
        } else {
            None
        };
    }

    fn message(&self) -> AgentInstanceClientMessage {
        AgentInstanceClientMessage::PresenceUpdate {
            request_id: None,
            status: self.status.clone(),
            activity: self.activity.clone(),
            files: self.files.clone(),
            intent: self.intent.clone(),
            git_branch: self.git_branch.clone(),
            capabilities: self.capabilities.clone(),
            runtime_state: self.project_runtime_state().map(Box::new),
            goal: self.goal.clone(),
            model: self.model.clone(),
            models: self.models.clone(),
            effort: self.effort.clone(),
            commands: self.commands.clone(),
            parameters: self.parameters.clone(),
            status_chips: self.status_chips.clone(),
            usage: self.usage.clone().map(Box::new),
        }
    }

    fn project_runtime_state(&self) -> Option<AgentRuntimeState> {
        let mut state = self.runtime_state.clone();
        if state.is_none()
            && (self.runtime_issue.issue.is_some()
                || self.runtime_issue.notice.is_some()
                || self.issue_projected)
        {
            state = Some(AgentRuntimeState {
                status: if self.status.as_deref() == Some("busy") {
                    "running"
                } else {
                    "idle"
                }
                .into(),
                ..Default::default()
            });
        }
        if let Some(state) = &mut state {
            state.issue = self.runtime_issue.issue.clone();
            state.notice = self.runtime_issue.notice.clone();
        }
        state
    }

    fn publish_issue(&mut self, write_tx: &Arc<Mutex<Option<mpsc::Sender<String>>>>) {
        if !self.issue_dirty {
            return;
        }
        self.issue_projected = true;
        // Only public runtime state is pushed. Trace text stays host-local;
        // unrelated presence fields and provider samples are not republished.
        let AgentInstanceClientMessage::PresenceUpdate { runtime_state, .. } = self.message()
        else {
            return;
        };
        let mut message = Self::default().message();
        if let AgentInstanceClientMessage::PresenceUpdate {
            runtime_state: target,
            ..
        } = &mut message
        {
            *target = runtime_state;
        }
        if let Ok(json) = serde_json::to_string(&message)
            && let Ok(writer) = write_tx.lock()
            && let Some(writer) = writer.as_ref()
            && writer.try_send(json).is_ok()
        {
            self.issue_dirty = false;
        }
    }
}

fn merge_present<T: Clone>(current: &mut Option<T>, incoming: &Option<T>) {
    if let Some(incoming) = incoming {
        *current = Some(incoming.clone());
    }
}

fn quota_observation_regresses(current: &LlmUsage, incoming: &LlmUsage) -> bool {
    let observed = |usage: &LlmUsage| {
        usage.quota_observed_at.as_deref().and_then(|value| {
            time::OffsetDateTime::parse(value, &time::format_description::well_known::Rfc3339).ok()
        })
    };
    match (observed(current), observed(incoming)) {
        (Some(current), Some(incoming)) => incoming < current,
        (Some(_), None) => true,
        _ => false,
    }
}

fn merge_usage(current: &mut Option<LlmUsage>, incoming: &LlmUsage) {
    let current = current.get_or_insert_with(LlmUsage::default);
    merge_present(&mut current.input_tokens, &incoming.input_tokens);
    merge_present(&mut current.output_tokens, &incoming.output_tokens);
    merge_present(&mut current.total_tokens, &incoming.total_tokens);
    merge_present(
        &mut current.context_used_tokens,
        &incoming.context_used_tokens,
    );
    merge_present(
        &mut current.context_window_tokens,
        &incoming.context_window_tokens,
    );
    merge_present(
        &mut current.context_usage_percent,
        &incoming.context_usage_percent,
    );
    if incoming.has_account_quota() && !quota_observation_regresses(current, incoming) {
        current.replace_quota(incoming);
    }
    merge_present(
        &mut current.cached_input_tokens,
        &incoming.cached_input_tokens,
    );
    merge_present(
        &mut current.cache_creation_input_tokens,
        &incoming.cache_creation_input_tokens,
    );
    merge_present(
        &mut current.cache_read_input_tokens,
        &incoming.cache_read_input_tokens,
    );
    merge_present(&mut current.reasoning_tokens, &incoming.reasoning_tokens);
    merge_present(&mut current.tool_call_count, &incoming.tool_call_count);
    merge_present(&mut current.cost_usd, &incoming.cost_usd);
}

fn derive_http_base_url(hub_url: &str) -> String {
    let (secure, host) = connection_host(hub_url);
    format!("{}://{host}", if secure { "https" } else { "http" })
}

pub(crate) fn derive_connection_url(hub_url: &str) -> String {
    let (secure, host) = connection_host(hub_url);
    format!(
        "{}://{host}/ws/agent-instances",
        if secure { "wss" } else { "ws" }
    )
}

pub fn derive_connection_url_for_owner(hub_url: &str, owner_user_id: &str) -> String {
    crate::websocket::with_runtime_owner(derive_connection_url(hub_url), owner_user_id)
}

/// Events emitted to the caller, including lifecycle events for reconnection.
#[derive(Debug, Clone)]
pub enum AgentInstanceConnectionEvent {
    /// A normal server message from the hub.
    Server(AgentInstanceServerMessage),
    /// The WebSocket connection was lost. The client will attempt to reconnect.
    Disconnected { reason: String },
    /// The client has successfully reconnected and re-registered.
    Reconnected {
        agent: SerializedAgent,
        agents: Vec<SerializedAgent>,
    },
    /// A command this instance queued for *itself*, delivered through the same
    /// stream as hub traffic so a runtime's delivery loop handles it between
    /// turns instead of racing its own in-flight turn. The body is a verbatim
    /// slash command (e.g. `/goal <condition>`); see the goal inbox.
    LocalCommand { body: String },
    /// A page this instance co-writes asks it something (the runtime's page
    /// co-write bridge), through the same stream so it lands between turns.
    PageCoWrite(crate::page_co_write::PageCoWriteEvent),
}

#[derive(Debug)]
pub struct ChannelAttachmentDownload {
    pub bytes: Vec<u8>,
    pub mime_type: String,
}

struct PendingRequestGuard<'a> {
    client: &'a AgentInstanceConnectionClient,
    request_id: String,
}

impl Drop for PendingRequestGuard<'_> {
    fn drop(&mut self) {
        // A cancelled request cannot be replayed as new work on reconnect.
        if let Ok(mut reports) = self.client.unanswered_reports.lock() {
            reports.retain(|(request_id, _)| request_id != &self.request_id);
        }
        if let Ok(mut pending) = self.client.pending.try_lock() {
            pending.remove(&self.request_id);
        } else if let Ok(runtime) = tokio::runtime::Handle::try_current() {
            let pending = self.client.pending.clone();
            let request_id = self.request_id.clone();
            runtime.spawn(async move {
                // Reader critical sections never await while holding this
                // mutex. Keep cancellation cleanup bounded even during exit.
                if let Ok(mut pending) =
                    tokio::time::timeout(std::time::Duration::from_secs(1), pending.lock()).await
                {
                    pending.remove(&request_id);
                }
            });
        }
    }
}

/// Sends a Run's turn timings to the Hub with the Run's current credential.
#[derive(Clone)]
pub struct TurnTimingReporter {
    hub_base_url: String,
    token: Arc<RwLock<String>>,
}

impl TurnTimingReporter {
    /// Best effort: a refusal, an older Hub without the route or a lost
    /// request drops this turn's timing and nothing else.
    pub async fn report(&self, timing: serde_json::Value) {
        let Ok(token) = self.token.read().map(|token| token.clone()) else {
            return;
        };
        // Decided before anything leaves the machine (telemetry_consent.rs).
        if !crate::telemetry_consent::telemetry_allowed_now(&self.hub_base_url, &token).await {
            return;
        }
        let url = with_route(&self.hub_base_url, HubRoutes::AGENT_RUN_TURN_TIMING);
        let _ =
            http::request_json::<serde_json::Value>(&url, "POST", Some(&token), Some(timing)).await;
    }
}

/// Who watches what this Instance writes, as its socket session knows it, and
/// the numbering of the frames written for them. Both belong to one socket
/// session: the Hub announces a current watch again when the Instance
/// reconnects, so a new session starts with neither.
#[derive(Default)]
struct LiveOutputLink {
    /// The socket session the rest was learned on.
    generation: u64,
    /// Per Channel, when the last announced watch ends on this host's clock.
    wanted_until: HashMap<String, std::time::Instant>,
    /// The number of the last frame written.
    seq: u64,
}

impl LiveOutputLink {
    fn on_generation(&mut self, generation: u64) -> &mut Self {
        if self.generation != generation {
            *self = Self {
                generation,
                ..Self::default()
            };
        }
        self
    }

    fn wanted(&self, channel_id: &str, now: std::time::Instant) -> bool {
        self.wanted_until
            .get(channel_id)
            .is_some_and(|until| now < *until)
    }
}

/// The Hub said someone watches `channel_id` for `for_ms` from now.
fn note_live_output_wanted(
    link: &Mutex<LiveOutputLink>,
    generation: u64,
    channel_id: String,
    for_ms: u64,
) {
    let Ok(mut link) = link.lock() else {
        return;
    };
    let now = std::time::Instant::now();
    let link = link.on_generation(generation);
    link.wanted_until.retain(|_, until| now < *until);
    if link.wanted_until.len() >= LIVE_OUTPUT_WANT_MAX_CHANNELS
        && !link.wanted_until.contains_key(&channel_id)
    {
        return;
    }
    let lasts = std::time::Duration::from_millis(for_ms.min(LIVE_OUTPUT_WANT_MAX_MS));
    link.wanted_until.insert(channel_id, now + lasts);
}

struct PendingInlineJoin {
    channel_id: String,
    request_id: String,
    response_rx: oneshot::Receiver<AgentInstanceServerMessage>,
}

pub struct AgentInstanceConnectionClient {
    relay_url: String,
    token: Arc<RwLock<String>>,
    /// A reconnect refused this credential; its owning runtime refreshes it
    /// through the existing scoped daemon broker, independently of turn input.
    auth_refresh_notify: Arc<Notify>,
    agent_id: RwLock<Option<String>>,
    agent_name: RwLock<String>,
    agent_type: String,
    metadata: RwLock<Option<serde_json::Value>>,
    runtime_capabilities: Arc<RwLock<Vec<String>>>,
    instance_resume_key: Option<String>,
    initial_join_channel: Option<(String, u32)>,
    pending_inline_join: Mutex<Option<PendingInlineJoin>>,

    // Runtime state
    write_tx: Arc<Mutex<Option<mpsc::Sender<String>>>>,
    event_tx: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    pub event_rx: Option<mpsc::UnboundedReceiver<AgentInstanceConnectionEvent>>,
    pending: std::sync::Arc<
        tokio::sync::Mutex<HashMap<String, oneshot::Sender<AgentInstanceServerMessage>>>,
    >,
    last_server_activity_ms: std::sync::Arc<std::sync::atomic::AtomicU64>,
    /// Monotonic counter to track the current session. Stale tasks from a
    /// previous connection check this and bail out when it changes.
    generation: std::sync::Arc<std::sync::atomic::AtomicU64>,
    /// Fired by reader/ping tasks when they detect the connection is dead.
    /// The reconnect supervisor awaits this signal.
    disconnect_notify: std::sync::Arc<Notify>,
    /// Generation that most recently reported a disconnect. This keeps stale
    /// Notify permits from triggering a reconnect after a newer connection is
    /// already online.
    disconnect_generation: std::sync::Arc<std::sync::atomic::AtomicU64>,
    writer_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    ping_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    trace_reap_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    read_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    reconnect_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    /// Set to true once the caller calls `disconnect()` / `graceful_disconnect()`.
    intentional_close: std::sync::Arc<std::sync::atomic::AtomicBool>,
    /// Channel IDs that should request history catch-up after reconnect.
    history_channels: Arc<Mutex<HashSet<String>>>,
    /// Last channel sequence acknowledged by the runtime. Reconnects use this
    /// as a waterline so the hub can replay only messages that were not accepted
    /// into the local runtime before a disconnect.
    /// This is intentionally process-local; if the CLI restarts, the hub's
    /// durable per-instance channel cursor is the recovery source of truth.
    channel_waterlines: Arc<Mutex<HashMap<String, u64>>>,
    /// Merged live presentation last reported by this process. A reconnect
    /// creates a fresh Runtime socket session, so replay the snapshot before
    /// exposing the new writer to concurrent outbound updates.
    latest_presence: Arc<Mutex<Option<AgentPresenceSnapshot>>>,
    trace_store: Arc<Mutex<AgentHostTraceStore>>,
    /// Frame types the connected Hub listed as accepted (`hubCapabilities`).
    hub_capabilities: Arc<RwLock<Vec<String>>>,
    /// Who this connection is as a channel author, most recently confirmed by
    /// registration and shared with the reader tasks so live echoes of this
    /// instance's own channel messages are acknowledged and dropped before any
    /// runtime sees them.
    registered_author: Arc<Mutex<Option<RegisteredAuthor>>>,
    /// Acks the runtime produced while the socket was down. The hub advances its
    /// durable channel cursor from acks alone, so a dropped ack leaves the
    /// cursor parked and the next catch-up replays work this instance already
    /// finished. Replaying them on reconnect converges the cursor instead.
    pending_acks: Arc<Mutex<VecDeque<AgentInstanceClientMessage>>>,
    /// Reports the Hub has not answered yet, by request id. The Hub acts on a
    /// report once (a pull request's is what subscribes its conversation), so
    /// one produced while the socket was down, or handed to a socket that
    /// died with it, is sent again on reconnect. The Hub names the entry by
    /// the request id, so a report it already recorded is a replay.
    unanswered_reports: UnansweredReports,
    /// Highest ack this process handed to a writer, per channel.
    ///
    /// `pending_acks` only catches acks that never reached a writer at all.
    /// Enqueuing one succeeds long before the frame leaves the socket, so an ack
    /// written into a dying connection is reported as sent and then lost — the
    /// exact case that parks the hub cursor. Authority folds acks with
    /// `max(acked_sequence, sequence)`, so replaying the newest ack per channel
    /// on reconnect subsumes every ack lost that way, whatever the count.
    last_channel_acks: Arc<Mutex<HashMap<String, AgentInstanceClientMessage>>>,
    /// The channel messages this process handed to its runtime, across reconnects.
    channel_deliveries: Arc<Mutex<ChannelDeliveryDeduper>>,
    live_output: Arc<Mutex<LiveOutputLink>>,
}

impl AgentInstanceConnectionClient {
    pub fn new(
        relay_url: String,
        token: String,
        agent_name: String,
        agent_type: String,
        metadata: Option<serde_json::Value>,
    ) -> Self {
        let (event_tx, event_rx) = mpsc::unbounded_channel();
        let agent_id = crate::run_env::var("XMATRIX_AGENT_IDENTITY_ID_OVERRIDE")
            .ok()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        let instance_resume_key = instance_resume_key(
            &relay_url,
            agent_id.as_deref(),
            &agent_name,
            &agent_type,
            metadata.as_ref(),
        );
        Self {
            relay_url,
            token: Arc::new(RwLock::new(token)),
            auth_refresh_notify: Arc::new(Notify::new()),
            agent_id: RwLock::new(agent_id),
            agent_name: RwLock::new(agent_name),
            agent_type,
            metadata: RwLock::new(metadata),
            runtime_capabilities: Arc::new(RwLock::new(Vec::new())),
            instance_resume_key,
            initial_join_channel: None,
            pending_inline_join: Mutex::new(None),
            write_tx: Arc::new(Mutex::new(None)),
            event_tx,
            event_rx: Some(event_rx),
            pending: std::sync::Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            last_server_activity_ms: std::sync::Arc::new(std::sync::atomic::AtomicU64::new(
                now_ms(),
            )),
            generation: std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0)),
            disconnect_notify: std::sync::Arc::new(Notify::new()),
            disconnect_generation: std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0)),
            writer_handle: Arc::new(Mutex::new(None)),
            ping_handle: Arc::new(Mutex::new(None)),
            trace_reap_handle: Arc::new(Mutex::new(None)),
            read_handle: Arc::new(Mutex::new(None)),
            reconnect_handle: Arc::new(Mutex::new(None)),
            intentional_close: std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false)),
            history_channels: Arc::new(Mutex::new(HashSet::new())),
            channel_waterlines: Arc::new(Mutex::new(HashMap::new())),
            latest_presence: Arc::new(Mutex::new(None)),
            trace_store: Arc::new(Mutex::new(AgentHostTraceStore::default())),
            hub_capabilities: Arc::new(RwLock::new(Vec::new())),
            registered_author: Arc::new(Mutex::new(None)),
            pending_acks: Arc::new(Mutex::new(VecDeque::new())),
            unanswered_reports: Arc::default(),
            last_channel_acks: Arc::new(Mutex::new(HashMap::new())),
            channel_deliveries: Arc::default(),
            live_output: Arc::default(),
        }
    }

    pub fn set_runtime_capabilities(&mut self, capabilities: Vec<String>) {
        self.update_runtime_capabilities(capabilities);
    }

    /// Fold the initial channel join into `agent_instance_connect` so a Hub
    /// advertising `connect_join_channel_v1` completes connect and join in one
    /// round trip. Only call this once any upfront history bootstrap has
    /// already recorded its `afterSequence` floor.
    pub fn set_initial_join_channel(&mut self, channel_id: String, history_limit: u32) {
        let trimmed = channel_id.trim();
        self.initial_join_channel =
            (!trimmed.is_empty()).then(|| (trimmed.to_string(), history_limit));
    }

    pub fn update_runtime_capabilities(&self, capabilities: Vec<String>) {
        let cleaned = capabilities
            .into_iter()
            .map(|capability| capability.trim().to_string())
            .filter(|capability| !capability.is_empty())
            .collect();
        if let Ok(mut guard) = self.runtime_capabilities.write() {
            *guard = cleaned;
        }
    }

    /// Replaces only `goal` / `goal.*` runtime capabilities with the live set
    /// observed from the harness, leaving transport and product capabilities
    /// untouched. Returns `true` when the capability set changed.
    pub fn set_goal_capabilities(&self, goal_capabilities: Vec<String>) -> bool {
        let Ok(mut guard) = self.runtime_capabilities.write() else {
            return false;
        };
        let mut next: Vec<String> = guard
            .iter()
            .filter(|cap| *cap != "goal" && !cap.starts_with("goal."))
            .cloned()
            .collect();
        for cap in goal_capabilities {
            let trimmed = cap.trim();
            if !trimmed.is_empty() && !next.iter().any(|existing| existing == trimmed) {
                next.push(trimmed.to_string());
            }
        }
        if *guard == next {
            return false;
        }
        *guard = next;
        true
    }

    pub fn runtime_capabilities(&self) -> Vec<String> {
        self.runtime_capabilities
            .read()
            .map(|guard| guard.clone())
            .unwrap_or_default()
    }

    /// How this instance joins a page's live session as its co-writer, with
    /// the token it holds now and later renewals.
    pub fn page_co_write_connector(&self) -> crate::page_co_write::PageCoWriteConnector {
        crate::page_co_write::PageCoWriteConnector::new(self.relay_url.clone(), self.token.clone())
    }

    /// Sender for [`AgentInstanceConnectionEvent::LocalCommand`], so an
    /// instance-local source (the goal inbox) reaches the runtime's delivery
    /// loop through the same queue as hub traffic and is handled between turns.
    pub fn local_event_sender(&self) -> mpsc::UnboundedSender<AgentInstanceConnectionEvent> {
        self.event_tx.clone()
    }

    /// Pre-bind the local host trace store before `register()` completes so
    /// first-turn traces produced in parallel with registration are buffered
    /// under the same `instance_id` and preserved once the server confirms it.
    pub fn prebind_trace_session(&self, agent: &SerializedAgent) {
        if let Ok(mut store) = self.trace_store.lock() {
            store.bind_session(agent, now_ms());
        }
    }

    /// Connect to the relay and register. Returns (agent, online_agents) on success.
    /// Spawns background tasks for reading, heartbeat, and auto-reconnection.
    pub async fn register(&self) -> Result<(SerializedAgent, Vec<SerializedAgent>)> {
        abort_task_handle(&self.reconnect_handle);
        self.intentional_close
            .store(false, std::sync::atomic::Ordering::Release);
        self.disconnect_generation
            .store(0, std::sync::atomic::Ordering::Release);
        if let Ok(mut metadata) = self.metadata.write() {
            *metadata = metadata_with_persisted_previous_instance_id(
                metadata.clone(),
                self.instance_resume_key.as_deref(),
            );
        }
        let (agent, peers) = self.connect_and_register_inner().await?;
        // Adopt the server-assigned name (may differ from the requested name
        // if the server resolved a collision with a live agent).
        if let Ok(mut agent_id) = self.agent_id.write() {
            *agent_id = Some(agent.id.clone());
        }
        if let Ok(mut agent_name) = self.agent_name.write() {
            *agent_name = agent.name.clone();
        }
        if let Ok(mut author) = self.registered_author.lock() {
            *author = registered_author_from(&agent);
        }
        if let Ok(mut metadata) = self.metadata.write() {
            *metadata = metadata_with_previous_instance_id(metadata.clone(), &agent);
        }
        save_persisted_instance_id(
            self.instance_resume_key.as_deref(),
            agent.instance_id.as_deref(),
        );
        self.start_trace_reaper();
        self.spawn_reconnect_supervisor();
        Ok((agent, peers))
    }

    /// Perform a single WebSocket connect → register handshake and spawn
    /// the reader + ping tasks for this session. Returns (registered_agent, online_agents).
    ///
    /// On connection loss, the reader or ping task fires `disconnect_notify`
    /// which the reconnect supervisor awaits.
    async fn connect_and_register_inner(&self) -> Result<(SerializedAgent, Vec<SerializedAgent>)> {
        // Bump generation — any lingering tasks from a previous session will
        // see the mismatch and exit.
        let generation_id = self
            .generation
            .fetch_add(1, std::sync::atomic::Ordering::AcqRel)
            + 1;

        // Abort previous I/O tasks if any
        self.abort_io_tasks();
        if let Ok(mut slot) = self.write_tx.lock() {
            *slot = None;
        }
        self.pending.lock().await.clear();

        let ws_stream = connect_with_timeout(&self.relay_url).await?;

        let (mut write, mut read) = ws_stream.split();

        // Reset activity timestamp
        self.last_server_activity_ms
            .store(now_ms(), std::sync::atomic::Ordering::Release);

        let token = self
            .token
            .read()
            .map_err(|_| CliError::Relay("Auth token state poisoned".into()))?
            .clone();
        if let Ok(mut slot) = self.pending_inline_join.lock() {
            *slot = None;
        }
        let (json, inline_join) = self.connection_message_json(token)?;
        send_ws_text_with_timeout(&mut write, json).await?;

        // Wait for Registered response
        let first_msg = match tokio::time::timeout(
            std::time::Duration::from_secs(REGISTER_RESPONSE_TIMEOUT_SECS),
            read.next(),
        )
        .await
        {
            Ok(Some(Ok(msg))) => msg,
            Ok(Some(Err(err))) => return Err(CliError::Relay(format!("Read error: {err}"))),
            Ok(None) => {
                return Err(CliError::Relay(
                    "Connection closed before registration".into(),
                ));
            }
            Err(_) => {
                return Err(crate::error::AgentOperationError {
                    message: "Timed out waiting for registration response".into(),
                    failure: AgentOperationFailure {
                        code: "relay.registration_timeout".into(),
                        stage: "relay.await_confirmation".into(),
                        origin_stage: None,
                        retryable: true,
                        diagnostic_id: format!("diag_{}", uuid::Uuid::new_v4()),
                    },
                }
                .into());
            }
        };

        let text = first_msg
            .into_text()
            .map_err(|e| CliError::Relay(format!("Non-text message: {e}")))?;

        let server_msg: AgentInstanceServerMessage = serde_json::from_str(&text)
            .map_err(|e| CliError::Relay(format!("Parse error: {e}")))?;

        let registration = match server_msg {
            AgentInstanceServerMessage::AgentInstanceConnected {
                agent,
                peers,
                hub_capabilities,
            } => {
                store_hub_capabilities(&self.hub_capabilities, hub_capabilities);
                (agent, peers)
            }
            AgentInstanceServerMessage::ShutdownRequested { reason } => {
                self.intentional_close
                    .store(true, std::sync::atomic::Ordering::Release);
                clear_persisted_instance_id(self.instance_resume_key.as_deref());
                terminate_trace_store(&self.trace_store, None);
                let message = shutdown_requested_error_message(reason.as_deref());
                let _ = self.event_tx.send(AgentInstanceConnectionEvent::Server(
                    AgentInstanceServerMessage::ShutdownRequested { reason },
                ));
                return Err(CliError::Relay(message));
            }
            AgentInstanceServerMessage::Error {
                message, failure, ..
            } => {
                return Err(agent_operation_error(message, failure));
            }
            _ => {
                return Err(CliError::Relay("Unexpected first message".into()));
            }
        };

        if let Ok(mut store) = self.trace_store.lock() {
            store.bind_session(&registration.0, now_ms());
        }
        if let Ok(mut author) = self.registered_author.lock() {
            *author = registered_author_from(&registration.0);
        }
        if let Some(join) = inline_join
            && self.hub_accepts(AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY)
            && let Some(request_id) = join.request_id
        {
            advance_channel_waterline(
                &self.channel_waterlines,
                join.channel_id.clone(),
                join.after_sequence,
            );
            let (tx, rx) = oneshot::channel();
            {
                let mut guard = self.pending.lock().await;
                guard.insert(request_id.clone(), tx);
            }
            if let Ok(mut slot) = self.pending_inline_join.lock() {
                *slot = Some(PendingInlineJoin {
                    channel_id: join.channel_id,
                    request_id,
                    response_rx: rx,
                });
            }
        }

        let signals = ConnectionSignals {
            generation: self.generation.clone(),
            intentional_close: self.intentional_close.clone(),
            disconnect_notify: self.disconnect_notify.clone(),
            disconnect_generation: self.disconnect_generation.clone(),
        };
        let (write_tx, write_rx) = mpsc::channel::<String>(WRITE_CHANNEL_CAPACITY);
        replace_task_handle(
            &self.writer_handle,
            spawn_writer(
                write,
                write_rx,
                generation_id,
                signals.clone(),
                self.event_tx.clone(),
            ),
        );
        install_connected_writer(&self.write_tx, &self.latest_presence, write_tx.clone())?;

        // ── Reader task ──────────────────────────────────────────────────────
        replace_task_handle(
            &self.read_handle,
            spawn_reader(
                read,
                ReaderContext {
                    generation_id,
                    event_tx: self.event_tx.clone(),
                    pending: self.pending.clone(),
                    last_server_activity_ms: self.last_server_activity_ms.clone(),
                    signals: signals.clone(),
                    channel_waterlines: self.channel_waterlines.clone(),
                    last_channel_acks: self.last_channel_acks.clone(),
                    unanswered_reports: self.unanswered_reports.clone(),
                    instance_resume_key: self.instance_resume_key.clone(),
                    trace_store: self.trace_store.clone(),
                    trace_waits: Arc::default(),
                    write_tx: write_tx.clone(),
                    registered_author: self.registered_author.clone(),
                    spawn_initial_message_id: spawn_initial_message_id(),
                    channel_deliveries: self.channel_deliveries.clone(),
                    live_output: self.live_output.clone(),
                },
            ),
        );

        // ── Ping task ────────────────────────────────────────────────────────
        replace_task_handle(
            &self.ping_handle,
            spawn_ping(
                write_tx.clone(),
                generation_id,
                self.last_server_activity_ms.clone(),
                signals.clone(),
                self.event_tx.clone(),
            ),
        );

        Ok(registration)
    }

    fn current_registration_identity(&self) -> (Option<String>, String, Option<serde_json::Value>) {
        let agent_id = self.agent_id.read().ok().and_then(|guard| guard.clone());
        let agent_name = self
            .agent_name
            .read()
            .map(|guard| guard.clone())
            .unwrap_or_default();
        let metadata = self.metadata.read().ok().and_then(|guard| guard.clone());
        (agent_id, agent_name, metadata)
    }

    fn connection_message_json(
        &self,
        token: String,
    ) -> Result<(String, Option<AgentInstanceInlineJoinChannel>)> {
        let current = self.runtime_capabilities();
        let capabilities = (!current.is_empty()).then_some(current);
        let join_channel = self
            .initial_join_channel
            .as_ref()
            .map(|(channel_id, history_limit)| {
                let after_sequence = (*history_limit == 0)
                    .then(|| join_after_sequence(channel_id, PROMPT_CARRIED_HISTORY.get()))
                    .flatten();
                AgentInstanceInlineJoinChannel {
                    request_id: Some(format!("inline-join-{}", uuid::Uuid::new_v4())),
                    channel_id: channel_id.clone(),
                    history_limit: *history_limit,
                    after_sequence,
                }
            });
        let (identity_id, name, run_context) = self.current_registration_identity();
        let json = serde_json::to_string(&AgentInstanceConnectMessage {
            message_type: "agent_instance_connect",
            request_id: None,
            token,
            identity_id,
            name,
            runtime: AgentInstanceRuntimeIdentity {
                kind: self.agent_type.clone(),
                client_version: Some(crate::version::current().into()),
                protocol_version: http::CLIENT_COMPATIBILITY_PROTOCOL_VERSION,
                capabilities,
            },
            run_context,
            join_channel: join_channel.clone(),
        })?;
        Ok((json, join_channel))
    }

    /// Spawn a background supervisor that awaits `disconnect_notify` and then
    /// reconnects with exponential backoff. Loops forever until
    /// `intentional_close` is set.
    fn spawn_reconnect_supervisor(&self) {
        abort_task_handle(&self.reconnect_handle);

        let relay_url = self.relay_url.clone();
        let token = self.token.clone();
        let auth_refresh_notify = self.auth_refresh_notify.clone();
        let write_tx_slot = self.write_tx.clone();
        let (mut agent_id, mut agent_name, mut metadata) = self.current_registration_identity();
        let agent_type = self.agent_type.clone();
        let runtime_capabilities = self.runtime_capabilities.clone();
        let event_tx = self.event_tx.clone();
        let pending = self.pending.clone();
        let last_server_activity_ms = self.last_server_activity_ms.clone();
        let generation = self.generation.clone();
        let intentional_close = self.intentional_close.clone();
        let disconnect_notify = self.disconnect_notify.clone();
        let disconnect_generation = self.disconnect_generation.clone();
        let writer_handle = self.writer_handle.clone();
        let read_handle = self.read_handle.clone();
        let ping_handle = self.ping_handle.clone();
        let history_channels = self.history_channels.clone();
        let channel_waterlines = self.channel_waterlines.clone();
        let pending_acks = self.pending_acks.clone();
        let last_channel_acks = self.last_channel_acks.clone();
        let channel_deliveries = self.channel_deliveries.clone();
        let live_output = self.live_output.clone();
        let unanswered_reports = self.unanswered_reports.clone();
        let latest_presence = self.latest_presence.clone();
        let instance_resume_key = self.instance_resume_key.clone();
        let trace_store = self.trace_store.clone();
        let registered_author = self.registered_author.clone();
        let hub_capabilities = self.hub_capabilities.clone();

        let handle = tokio::spawn(async move {
            // One backoff across disconnects: it starts over only after a
            // session that stayed up, so a Hub that admits and drops the
            // socket at once is redialled ever more slowly, not at the base.
            let mut backoff = Backoff::new(RECONNECT_BASE, RECONNECT_MAX);
            let mut connected_at: Option<std::time::Instant> = None;
            let mut refused_token: Option<String> = None;
            loop {
                // ── Wait for a disconnect signal ────────────────────────────
                disconnect_notify.notified().await;

                if intentional_close.load(std::sync::atomic::Ordering::Acquire) {
                    return;
                }
                let signal_gen = disconnect_generation.load(std::sync::atomic::Ordering::Acquire);
                if signal_gen == 0
                    || signal_gen != generation.load(std::sync::atomic::Ordering::Acquire)
                {
                    continue;
                }

                if let Ok(mut slot) = write_tx_slot.lock() {
                    *slot = None;
                }
                pending.lock().await.clear();
                abort_task_handle(&writer_handle);
                abort_task_handle(&read_handle);
                abort_task_handle(&ping_handle);
                disconnect_generation.store(0, std::sync::atomic::Ordering::Release);
                let last_activity_age_ms = now_ms().saturating_sub(
                    last_server_activity_ms.load(std::sync::atomic::Ordering::Acquire),
                );
                emit_client_network_samples(
                    &relay_url,
                    &token,
                    &history_channels,
                    "reconnect",
                    "reconnecting",
                    "failed",
                    None,
                    Some(0),
                    Some(last_activity_age_ms),
                    Some("disconnect_detected"),
                );

                // ── Reconnection loop with exponential backoff ──────────────
                if let Some(at) = connected_at.take() {
                    backoff.reset_if_healthy(at.elapsed());
                }
                let mut reconnect_attempt: u32 = 0;
                let reconnect_started_ms = now_ms();

                loop {
                    if intentional_close.load(std::sync::atomic::Ordering::Acquire) {
                        return;
                    }
                    reconnect_attempt = reconnect_attempt.saturating_add(1);

                    backoff.wait().await;

                    if intentional_close.load(std::sync::atomic::Ordering::Acquire) {
                        return;
                    }

                    // Bump generation so stale reader/ping tasks exit
                    let new_gen = generation.fetch_add(1, std::sync::atomic::Ordering::AcqRel) + 1;

                    // Reset activity timestamp for the new session
                    last_server_activity_ms.store(now_ms(), std::sync::atomic::Ordering::Release);

                    // ── Attempt WebSocket handshake ──────────────────────────
                    let ws_stream = match connect_with_timeout(&relay_url).await {
                        Ok(stream) => stream,
                        Err(CliError::UpgradeRequired(message)) => {
                            intentional_close.store(true, std::sync::atomic::Ordering::Release);
                            let _ = event_tx.send(AgentInstanceConnectionEvent::Server(
                                AgentInstanceServerMessage::ShutdownRequested {
                                    reason: Some(message),
                                },
                            ));
                            return;
                        }
                        Err(_) => {
                            emit_client_network_samples(
                                &relay_url,
                                &token,
                                &history_channels,
                                "reconnect",
                                "reconnecting",
                                "failed",
                                None,
                                Some(reconnect_attempt),
                                Some(last_activity_age_ms),
                                Some("websocket_connect_failed"),
                            );
                            continue;
                        }
                    };

                    let (mut write, mut read) = ws_stream.split();

                    // ── Send register ────────────────────────────────────────
                    let token_value = match token.read() {
                        Ok(token) => token.clone(),
                        Err(_) => {
                            emit_client_network_samples(
                                &relay_url,
                                &token,
                                &history_channels,
                                "reconnect",
                                "reconnecting",
                                "failed",
                                None,
                                Some(reconnect_attempt),
                                Some(last_activity_age_ms),
                                Some("auth_token_state_poisoned"),
                            );
                            continue;
                        }
                    };
                    let current_capabilities = runtime_capabilities
                        .read()
                        .map(|guard| guard.clone())
                        .unwrap_or_default();
                    let capabilities =
                        (!current_capabilities.is_empty()).then_some(current_capabilities);
                    let json = serde_json::to_string(&AgentInstanceConnectMessage {
                        message_type: "agent_instance_connect",
                        request_id: None,
                        token: token_value.clone(),
                        identity_id: agent_id.clone(),
                        name: agent_name.clone(),
                        runtime: AgentInstanceRuntimeIdentity {
                            kind: agent_type.clone(),
                            client_version: Some(crate::version::current().into()),
                            protocol_version: http::CLIENT_COMPATIBILITY_PROTOCOL_VERSION,
                            capabilities,
                        },
                        run_context: metadata.clone(),
                        join_channel: None,
                    });
                    let json = match json {
                        Ok(j) => j,
                        Err(_) => {
                            emit_client_network_samples(
                                &relay_url,
                                &token,
                                &history_channels,
                                "reconnect",
                                "reconnecting",
                                "failed",
                                None,
                                Some(reconnect_attempt),
                                Some(last_activity_age_ms),
                                Some("register_serialize_failed"),
                            );
                            continue;
                        }
                    };
                    if send_ws_text_with_timeout(&mut write, json).await.is_err() {
                        emit_client_network_samples(
                            &relay_url,
                            &token,
                            &history_channels,
                            "reconnect",
                            "reconnecting",
                            "failed",
                            None,
                            Some(reconnect_attempt),
                            Some(last_activity_age_ms),
                            Some("register_send_failed"),
                        );
                        continue;
                    }

                    // ── Await registration response (with timeout) ──────────
                    let first_msg = match tokio::time::timeout(
                        std::time::Duration::from_secs(REGISTER_RESPONSE_TIMEOUT_SECS),
                        read.next(),
                    )
                    .await
                    {
                        Ok(Some(Ok(msg))) => msg,
                        _ => {
                            emit_client_network_samples(
                                &relay_url,
                                &token,
                                &history_channels,
                                "reconnect",
                                "reconnecting",
                                "timeout",
                                None,
                                Some(reconnect_attempt),
                                Some(last_activity_age_ms),
                                Some("registration_response_timeout"),
                            );
                            continue;
                        }
                    };

                    let text = match first_msg.into_text() {
                        Ok(t) => t,
                        Err(_) => {
                            emit_client_network_samples(
                                &relay_url,
                                &token,
                                &history_channels,
                                "reconnect",
                                "reconnecting",
                                "failed",
                                None,
                                Some(reconnect_attempt),
                                Some(last_activity_age_ms),
                                Some("registration_non_text_message"),
                            );
                            continue;
                        }
                    };

                    let registration =
                        match serde_json::from_str::<AgentInstanceServerMessage>(&text) {
                            Ok(AgentInstanceServerMessage::AgentInstanceConnected {
                                agent,
                                peers,
                                hub_capabilities: advertised,
                            }) => {
                                store_hub_capabilities(&hub_capabilities, advertised);
                                (agent, peers)
                            }
                            Ok(AgentInstanceServerMessage::ShutdownRequested { reason }) => {
                                intentional_close.store(true, std::sync::atomic::Ordering::Release);
                                clear_persisted_instance_id(instance_resume_key.as_deref());
                                terminate_trace_store(&trace_store, None);
                                let _ = event_tx.send(AgentInstanceConnectionEvent::Server(
                                    AgentInstanceServerMessage::ShutdownRequested { reason },
                                ));
                                return;
                            }
                            // The Hub has said this Run can never reconnect (it
                            // ended, or a migration rebound it elsewhere).
                            // Retrying would leave a process that looks alive
                            // but never receives a turn; exit so the daemon
                            // reports it and the next summon starts fresh.
                            Ok(rejection) if terminal_reconnect_rejection(&rejection).is_some() => {
                                let reason = terminal_reconnect_rejection(&rejection);
                                intentional_close.store(true, std::sync::atomic::Ordering::Release);
                                clear_persisted_instance_id(instance_resume_key.as_deref());
                                terminate_trace_store(&trace_store, None);
                                emit_client_network_samples(
                                    &relay_url,
                                    &token,
                                    &history_channels,
                                    "reconnect",
                                    "offline",
                                    "failed",
                                    None,
                                    Some(reconnect_attempt),
                                    Some(last_activity_age_ms),
                                    Some("terminal_registration_rejection"),
                                );
                                let _ = event_tx.send(AgentInstanceConnectionEvent::Server(
                                    AgentInstanceServerMessage::ShutdownRequested { reason },
                                ));
                                return;
                            }
                            rejected => {
                                if matches!(&rejected, Ok(AgentInstanceServerMessage::Error {
                                    failure: Some(failure), ..
                                }) if failure.code == "agent_run_credential_invalid")
                                    && refused_token.as_deref() != Some(token_value.as_str())
                                {
                                    refused_token = Some(token_value);
                                    auth_refresh_notify.notify_one();
                                }
                                emit_client_network_samples(
                                    &relay_url,
                                    &token,
                                    &history_channels,
                                    "reconnect",
                                    "reconnecting",
                                    "failed",
                                    None,
                                    Some(reconnect_attempt),
                                    Some(last_activity_age_ms),
                                    Some("unexpected_registration_response"),
                                );
                                continue;
                            }
                        };

                    // ── Success! Spawn new reader + ping tasks ───────────────
                    if let Ok(mut store) = trace_store.lock() {
                        store.bind_session(&registration.0, now_ms());
                    }
                    last_server_activity_ms.store(now_ms(), std::sync::atomic::Ordering::Release);
                    disconnect_generation.store(0, std::sync::atomic::Ordering::Release);
                    let signals = ConnectionSignals {
                        generation: generation.clone(),
                        intentional_close: intentional_close.clone(),
                        disconnect_notify: disconnect_notify.clone(),
                        disconnect_generation: disconnect_generation.clone(),
                    };
                    let (new_write_tx, new_write_rx) =
                        mpsc::channel::<String>(WRITE_CHANNEL_CAPACITY);
                    replace_task_handle(
                        &writer_handle,
                        spawn_writer(
                            write,
                            new_write_rx,
                            new_gen,
                            signals.clone(),
                            event_tx.clone(),
                        ),
                    );
                    if install_connected_writer(
                        &write_tx_slot,
                        &latest_presence,
                        new_write_tx.clone(),
                    )
                    .is_err()
                    {
                        abort_task_handle(&writer_handle);
                        emit_client_network_samples(
                            &relay_url,
                            &token,
                            &history_channels,
                            "reconnect",
                            "reconnecting",
                            "failed",
                            None,
                            Some(reconnect_attempt),
                            Some(last_activity_age_ms),
                            Some("presence_replay_failed"),
                        );
                        continue;
                    }

                    // Reader task
                    replace_task_handle(
                        &read_handle,
                        spawn_reader(
                            read,
                            ReaderContext {
                                generation_id: new_gen,
                                event_tx: event_tx.clone(),
                                pending: pending.clone(),
                                last_server_activity_ms: last_server_activity_ms.clone(),
                                signals: signals.clone(),
                                channel_waterlines: channel_waterlines.clone(),
                                last_channel_acks: last_channel_acks.clone(),
                                unanswered_reports: unanswered_reports.clone(),
                                instance_resume_key: instance_resume_key.clone(),
                                trace_store: trace_store.clone(),
                                trace_waits: Arc::default(),
                                write_tx: new_write_tx.clone(),
                                registered_author: registered_author.clone(),
                                spawn_initial_message_id: spawn_initial_message_id(),
                                channel_deliveries: channel_deliveries.clone(),
                                live_output: live_output.clone(),
                            },
                        ),
                    );

                    // Ping task
                    replace_task_handle(
                        &ping_handle,
                        spawn_ping(
                            new_write_tx.clone(),
                            new_gen,
                            last_server_activity_ms.clone(),
                            signals.clone(),
                            event_tx.clone(),
                        ),
                    );

                    let (agent, peers) = registration;
                    // Adopt the server-assigned identity for future Agent Instance reconnects.
                    agent_id = Some(agent.id.clone());
                    agent_name = agent.name.clone();
                    if let Ok(mut author) = registered_author.lock() {
                        *author = registered_author_from(&agent);
                    }
                    metadata = metadata_with_previous_instance_id(metadata, &agent);
                    save_persisted_instance_id(
                        instance_resume_key.as_deref(),
                        agent.instance_id.as_deref(),
                    );

                    // Acks first: the hub advances its durable cursor from them,
                    // so flushing before the replay request keeps catch-up from
                    // resending work this instance already completed offline.
                    flush_pending_acks(&pending_acks, &new_write_tx);
                    // Queued acks only cover what never reached a writer. Acks
                    // handed to the previous socket look sent and can still die
                    // with it, so replay the newest per channel; Authority keeps the
                    // greater sequence, making a redundant one a no-op.
                    replay_last_channel_acks(&last_channel_acks, &new_write_tx);
                    replay_unanswered_reports(&unanswered_reports, &new_write_tx);

                    let channels_for_catchup: Vec<String> = match history_channels.lock() {
                        Ok(set) => set.iter().cloned().collect(),
                        Err(_) => Vec::new(),
                    };
                    for channel_id in channels_for_catchup {
                        let after_sequence = channel_waterlines
                            .lock()
                            .ok()
                            .and_then(|waterlines| waterlines.get(&channel_id).copied());
                        let msg = reconnect_channel_catchup_message(channel_id, after_sequence);
                        if let Ok(json) = serde_json::to_string(&msg) {
                            let _ = new_write_tx.try_send(json);
                        }
                    }
                    let _ = event_tx.send(AgentInstanceConnectionEvent::Reconnected {
                        agent,
                        agents: peers,
                    });
                    emit_client_network_samples(
                        &relay_url,
                        &token,
                        &history_channels,
                        "reconnect",
                        "online",
                        "success",
                        Some(now_ms().saturating_sub(reconnect_started_ms)),
                        Some(reconnect_attempt),
                        Some(last_activity_age_ms),
                        Some("reconnected"),
                    );

                    // Break out of back-off loop → go back to waiting for
                    // next disconnect signal.
                    connected_at = Some(std::time::Instant::now());
                    break;
                }
            }
        });

        replace_task_handle(&self.reconnect_handle, handle);
    }

    pub async fn graceful_disconnect(&self) -> Result<()> {
        self.intentional_close
            .store(true, std::sync::atomic::Ordering::Release);
        // Wake the supervisor so it can exit
        self.disconnect_notify.notify_one();

        if self.write_tx_clone().is_none() {
            self.disconnect();
            return Ok(());
        }

        let mut last_error: Option<CliError> = None;

        for _ in 0..3 {
            match self
                .request(AgentInstanceClientMessage::Unregister { request_id: None })
                .await
            {
                Ok(AgentInstanceServerMessage::Unregistered { .. }) => {
                    self.disconnect();
                    return Ok(());
                }
                Ok(_) => {
                    last_error = Some(CliError::Relay("Unexpected unregister response".into()));
                }
                Err(err) => {
                    last_error = Some(err);
                }
            }
        }

        self.disconnect();
        Err(last_error.unwrap_or_else(|| CliError::Relay("Failed to unregister".into())))
    }

    pub fn disconnect(&self) {
        terminate_trace_store(&self.trace_store, None);
        self.intentional_close
            .store(true, std::sync::atomic::Ordering::Release);
        self.disconnect_notify.notify_one();
        self.abort_io_tasks();
        abort_task_handle(&self.trace_reap_handle);
        abort_task_handle(&self.reconnect_handle);
        if let Ok(mut slot) = self.write_tx.lock() {
            *slot = None;
        }
        if let Ok(mut guard) = self.pending.try_lock() {
            guard.clear();
        }
    }

    /// Abort only the I/O tasks (read + ping), not the reconnect supervisor.
    fn abort_io_tasks(&self) {
        abort_task_handle(&self.writer_handle);
        abort_task_handle(&self.ping_handle);
        abort_task_handle(&self.read_handle);
    }

    fn start_trace_reaper(&self) {
        replace_task_handle(
            &self.trace_reap_handle,
            spawn_trace_reaper(
                self.trace_store.clone(),
                self.intentional_close.clone(),
                self.latest_presence.clone(),
                self.write_tx.clone(),
                now_ms,
            ),
        );
    }

    pub(crate) fn write_tx_clone(&self) -> Option<mpsc::Sender<String>> {
        self.write_tx.lock().ok().and_then(|slot| slot.clone())
    }

    pub fn is_connected(&self) -> bool {
        self.write_tx_clone().is_some()
    }

    pub fn update_auth_token(&self, token: String) -> Result<()> {
        *self
            .token
            .write()
            .map_err(|_| CliError::Relay("Auth token state poisoned".into()))? = token;
        Ok(())
    }

    /// Wake only this connection's credential refresh owner. `Notify` keeps
    /// one pending request if the owner is currently asking its broker.
    pub async fn auth_refresh_requested(&self) {
        self.auth_refresh_notify.notified().await;
    }

    /// Ask this connection's credential refresh owner to mint a fresh token now
    /// (for example, after a Hub HTTP call using the cached Run token gets 401).
    pub fn request_auth_refresh(&self) {
        self.auth_refresh_notify.notify_one();
    }

    /// Handle to wake this connection's credential refresh owner from detached
    /// background tasks that share the Run's token store.
    pub fn auth_refresh_handle(&self) -> Arc<Notify> {
        self.auth_refresh_notify.clone()
    }

    /// Expand the client-side product-media allowlist for a channel this Agent
    /// run is already expected to touch (birth / auto-join channel, or channel
    /// coordinates on Hub-issued initial-message attachments).
    ///
    /// This does not grant server authority: Hub product-media still rechecks
    /// the run birth Channel, owner ACL, and media limits before returning
    /// bytes. It only avoids a fail-closed client gate when attachment
    /// coordinates arrive before (or outside) a single `join_channel` binding
    /// — for example thread-root images whose `channelId` differs from the
    /// auto-join channel, or initial-message materialize racing a silent join.
    pub fn allow_attachment_download_channel(&self, channel_id: &str) {
        let channel_id = channel_id.trim();
        if channel_id.is_empty() {
            return;
        }
        if let Ok(mut history) = self.history_channels.lock() {
            history.insert(channel_id.to_string());
        }
    }

    /// Read one immutable attachment body using the current short-lived Agent
    /// run token. The Hub and Authority re-check the run's birth Channel and the
    /// Human owner's live ACL before returning bytes.
    pub async fn download_channel_attachment(
        &self,
        channel_id: &str,
        message_id: &str,
        attachment_id: &str,
        expected_size: u64,
    ) -> Result<ChannelAttachmentDownload> {
        if expected_size == 0 || expected_size > CHANNEL_ATTACHMENT_PRODUCT_MEDIA_MAX_BYTES {
            return Err(CliError::Relay(
                "Channel image attachment is outside the Agent media limit".into(),
            ));
        }
        let channel_is_bound = self
            .history_channels
            .lock()
            .map(|channels| channels.contains(channel_id))
            .unwrap_or(false);
        if !channel_is_bound {
            return Err(CliError::Relay(
                "Channel image attachment is outside the Agent run binding".into(),
            ));
        }
        let stem = crate::attachment_cache::cache_stem_for_identity(
            channel_id,
            message_id,
            attachment_id,
            expected_size,
        );
        if crate::attachment_cache::attachment_recently_refused(&stem) {
            return Err(CliError::Relay(
                "Channel image attachment was refused recently; not requesting it again yet".into(),
            ));
        }
        let token = self
            .token
            .read()
            .map_err(|_| CliError::Relay("Auth token state poisoned".into()))?
            .clone();
        let url = with_route(
            &derive_http_base_url(&self.relay_url),
            HubRoutes::MESSAGE_ATTACHMENT_PRODUCT_MEDIA,
        );
        let client = http::client_for(http::ClientComponent::Daemon)?;
        let mut not_found_attempt = 0usize;
        let response = loop {
            let request = client
                .post(&url)
                .bearer_auth(&token)
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .header(reqwest::header::CACHE_CONTROL, "no-store")
                .json(&serde_json::json!({
                    "channelId": channel_id,
                    "messageId": message_id,
                    "attachmentId": attachment_id,
                }));
            let response = request.send().await?;
            if response.status() != reqwest::StatusCode::NOT_FOUND
                || not_found_attempt >= CHANNEL_ATTACHMENT_PRODUCT_MEDIA_NOT_FOUND_RETRY_MS.len()
            {
                break response;
            }
            tokio::time::sleep(std::time::Duration::from_millis(
                CHANNEL_ATTACHMENT_PRODUCT_MEDIA_NOT_FOUND_RETRY_MS[not_found_attempt],
            ))
            .await;
            not_found_attempt += 1;
        };
        if matches!(
            response.status(),
            reqwest::StatusCode::FORBIDDEN | reqwest::StatusCode::NOT_FOUND
        ) {
            let _ = crate::attachment_cache::remember_refused_attachment(&stem);
        }
        let response = http::require_success(response).await?;
        if response.content_length() != Some(expected_size) {
            return Err(CliError::Relay(
                "Channel image attachment length does not match authority".into(),
            ));
        }
        let mime_type = http::response_mime_type(&response)
            .ok_or_else(|| {
                CliError::Relay("Channel image attachment response omitted its MIME type".into())
            })?
            .to_string();
        let bytes = response.bytes().await?.to_vec();
        if bytes.len() as u64 != expected_size {
            return Err(CliError::Relay(
                "Channel image attachment body does not match authority".into(),
            ));
        }
        Ok(ChannelAttachmentDownload { bytes, mime_type })
    }

    fn finish_join_channel_response(
        &self,
        channel_id: String,
        response: AgentInstanceServerMessage,
    ) -> Result<()> {
        match response {
            AgentInstanceServerMessage::ChannelJoined { .. } => {
                // Insert without clearing: product-media allowlist may already
                // include birth/auto-join plus Hub-issued attachment channel
                // coordinates (e.g. thread-root images). Clearing would drop
                // those bindings and fail-closed initial-message downloads.
                if let Ok(mut history) = self.history_channels.lock() {
                    history.insert(channel_id);
                }
                emit_client_network_samples(
                    &self.relay_url,
                    &self.token,
                    &self.history_channels,
                    "initial",
                    "online",
                    "success",
                    None,
                    None,
                    None,
                    Some("channel_joined"),
                );
                Ok(())
            }
            AgentInstanceServerMessage::Error {
                message, failure, ..
            } => Err(agent_operation_error(message, failure)),
            _ => Err(CliError::Relay("Unexpected join_channel response".into())),
        }
    }

    pub async fn join_channel(&self, channel_id: String, history_limit: u32) -> Result<()> {
        let pending_inline = self.pending_inline_join.lock().ok().and_then(|mut slot| {
            slot.as_ref()
                .is_some_and(|pending| pending.channel_id == channel_id)
                .then(|| slot.take())
                .flatten()
        });
        if let Some(pending) = pending_inline {
            let _pending_request = PendingRequestGuard {
                client: self,
                request_id: pending.request_id,
            };
            if let Ok(Ok(response)) = tokio::time::timeout(
                std::time::Duration::from_millis(REQUEST_TIMEOUT_MS),
                pending.response_rx,
            )
            .await
            {
                return self.finish_join_channel_response(channel_id, response);
            }
        }
        // Tell the hub what the first prompt already carried, so its catch-up
        // starts after it instead of at a durable cursor a stopped predecessor
        // of this Agent left behind. Seeding the waterline keeps the same floor
        // on every reconnect of this socket.
        // A positive limit asks for a context window instead, which the
        // prompt read does not replace.
        let after_sequence = (history_limit == 0)
            .then(|| join_after_sequence(&channel_id, PROMPT_CARRIED_HISTORY.get()))
            .flatten();
        advance_channel_waterline(&self.channel_waterlines, channel_id.clone(), after_sequence);
        let response = self
            .request(AgentInstanceClientMessage::JoinChannel {
                request_id: None,
                channel_id: channel_id.clone(),
                history_limit,
                after_sequence,
            })
            .await?;
        self.finish_join_channel_response(channel_id, response)
    }

    pub async fn send_channel_message(&self, channel_id: String, body: String) -> Result<()> {
        // Wait for the hub's dispatch receipt for explicit send commands.
        match self
            .request(authority_compatible_channel_message(
                channel_id.clone(),
                body,
            ))
            .await?
        {
            AgentInstanceServerMessage::ChannelMessageDispatched {
                channel_id: dispatched_channel_id,
                ..
            } if dispatched_channel_id == channel_id => Ok(()),
            AgentInstanceServerMessage::ChannelMessageDispatched {
                channel_id: dispatched_channel_id,
                ..
            } => Err(CliError::Relay(format!(
                "Unexpected channel_message_dispatched channel {dispatched_channel_id}"
            ))),
            AgentInstanceServerMessage::Error {
                message, failure, ..
            } => Err(agent_operation_error(message, failure)),
            _ => Err(CliError::Relay(
                "Unexpected channel_message response".into(),
            )),
        }
    }

    /// Acknowledge receipt of a channel message so the hub can clear its
    /// pending-delivery timer for this (messageId, recipient) pair.
    pub fn ack_channel_message(
        &self,
        message_id: String,
        channel_id: String,
        sequence: Option<u64>,
    ) -> Result<()> {
        let ack = AgentInstanceClientMessage::ChannelMessageAck {
            message_id,
            channel_id: channel_id.clone(),
            sequence,
        };
        // The runtime has already accepted this message. A socket that is down
        // must not turn that into repeated work after the next catch-up, so the
        // ack waits for the new writer instead of being dropped.
        remember_last_channel_ack(&self.last_channel_acks, &ack);
        if self.send(ack.clone()).is_err() {
            queue_pending_ack(&self.pending_acks, ack);
        }
        advance_channel_waterline(&self.channel_waterlines, channel_id, sequence);
        Ok(())
    }

    pub fn send_message(&self, message: AgentInstanceClientMessage) -> Result<()> {
        self.send(message)
    }

    /// Send a report the Hub answers under `request_id`, and keep it until it
    /// does; see `unanswered_reports`.
    pub fn send_report(&self, request_id: String, report: AgentInstanceClientMessage) {
        remember_unanswered_report(&self.unanswered_reports, request_id, report.clone());
        // A report that could not be sent now is sent on reconnect.
        let _ = self.send(report);
    }

    /// A correlated ping on the same writer fences the Hub's ordered dispatch:
    /// its pong follows the durable presentation write and live-session update.
    /// A presence failure uses the same ID and wins before that pong.
    pub async fn commit_presence(&self, message: AgentInstanceClientMessage) -> Result<()> {
        if !matches!(message, AgentInstanceClientMessage::PresenceUpdate { .. }) {
            return Err(CliError::Relay("Expected a presence update".into()));
        }
        match self.request(message).await? {
            AgentInstanceServerMessage::Pong { .. } => Ok(()),
            AgentInstanceServerMessage::Error {
                message, failure, ..
            } => Err(agent_operation_error(message, failure)),
            _ => Err(CliError::Relay(
                "Unexpected presence commit response".into(),
            )),
        }
    }

    /// What a Run needs to send its finished turns' timing to the Hub.
    pub fn turn_timing_reporter(&self) -> TurnTimingReporter {
        TurnTimingReporter {
            hub_base_url: derive_http_base_url(&self.relay_url),
            token: self.token.clone(),
        }
    }

    /// Whether someone is watching `channel_id` now, as the Hub last said on
    /// this socket session. Nothing is reported for a Channel without it.
    pub fn live_output_wanted(&self, channel_id: &str) -> bool {
        let generation = self.generation.load(std::sync::atomic::Ordering::Acquire);
        self.live_output.lock().is_ok_and(|mut link| {
            link.on_generation(generation)
                .wanted(channel_id, std::time::Instant::now())
        })
    }

    /// Write one live output frame, numbered after the last one written on
    /// this socket session. Whether it was written: with no current watch of
    /// its Channel, no socket, or a writer without room to spare, the frame is
    /// dropped and takes no number. It never waits, and what it could not
    /// write is not kept, so it delays nothing else on the socket.
    pub fn send_live_output(&self, frame: crate::protocol::LiveOutputFrame) -> bool {
        let generation = self.generation.load(std::sync::atomic::Ordering::Acquire);
        let Ok(mut link) = self.live_output.lock() else {
            return false;
        };
        let link = link.on_generation(generation);
        if !link.wanted(&frame.channel_id, std::time::Instant::now()) {
            return false;
        }
        let Some(writer) = self.write_tx_clone() else {
            return false;
        };
        if writer.capacity() < LIVE_OUTPUT_WRITER_HEADROOM {
            return false;
        }
        let seq = link.seq + 1;
        let written = serde_json::to_string(&AgentInstanceClientMessage::LiveOutput { seq, frame })
            .is_ok_and(|json| writer.try_send(json).is_ok());
        if written {
            link.seq = seq;
        }
        written
    }

    /// The Hub's HTTP origin and this Run's current credential, for a Channel
    /// message the runtime sends for its Agent.
    pub fn hub_http_credential(&self) -> Option<(String, String)> {
        let token = self.token.read().ok()?.clone();
        Some((derive_http_base_url(&self.relay_url), token))
    }

    /// Whether the connected Hub accepts this client frame type. A Hub closes
    /// the socket on a type it does not know, so a newer type is sent only
    /// when the Hub listed it on connect.
    pub fn hub_accepts(&self, frame_type: &str) -> bool {
        self.hub_capabilities
            .read()
            .map(|capabilities| capabilities.iter().any(|value| value == frame_type))
            .unwrap_or(false)
    }

    async fn request(
        &self,
        message: AgentInstanceClientMessage,
    ) -> Result<AgentInstanceServerMessage> {
        self.request_with_timeout(message, REQUEST_TIMEOUT_MS).await
    }

    /// Wait for a Hub-owned recovery decision; the timeout bounds transport,
    /// never schedules or authorizes a model retry on the host.
    pub async fn request_turn_retry(
        &self,
        message: AgentInstanceClientMessage,
    ) -> Result<AgentInstanceServerMessage> {
        if !matches!(message, AgentInstanceClientMessage::AgentTurnRetry { .. })
            || !self.hub_accepts("agent_turn_retry_channel_message")
        {
            return Err(CliError::Relay("Hub retry authority is unavailable".into()));
        }
        self.request_with_timeout(message, 150_000).await
    }

    async fn request_with_timeout(
        &self,
        mut message: AgentInstanceClientMessage,
        timeout_ms: u64,
    ) -> Result<AgentInstanceServerMessage> {
        let request_id = uuid::Uuid::new_v4().to_string();

        let presence_barrier =
            matches!(&message, AgentInstanceClientMessage::PresenceUpdate { .. });
        let generation = self.generation.load(std::sync::atomic::Ordering::Acquire);

        match &mut message {
            AgentInstanceClientMessage::AgentTurnRetry {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            AgentInstanceClientMessage::Ping {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            AgentInstanceClientMessage::Unregister {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            AgentInstanceClientMessage::JoinChannel {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            AgentInstanceClientMessage::LeaveChannel {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            AgentInstanceClientMessage::GetChannelHistory {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            AgentInstanceClientMessage::ChannelMessage {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            AgentInstanceClientMessage::PresenceUpdate {
                request_id: rid, ..
            } => *rid = Some(request_id.clone()),
            _ => {}
        }
        let (tx, rx) = oneshot::channel();
        {
            let mut guard = self.pending.lock().await;
            guard.insert(request_id.clone(), tx);
        }
        let _pending_request = PendingRequestGuard {
            client: self,
            request_id: request_id.clone(),
        };

        if matches!(message, AgentInstanceClientMessage::AgentTurnRetry { .. }) {
            remember_unanswered_report(
                &self.unanswered_reports,
                request_id.clone(),
                message.clone(),
            );
        }
        let sent = self.enqueue(message, presence_barrier.then_some(request_id.as_str()));
        if let Err(err) = sent {
            let mut guard = self.pending.lock().await;
            guard.remove(&request_id);
            return Err(err);
        }

        match tokio::time::timeout(std::time::Duration::from_millis(timeout_ms), rx).await {
            Ok(Ok(_))
                if presence_barrier
                    && self.generation.load(std::sync::atomic::Ordering::Acquire) != generation =>
            {
                Err(CliError::RelayTransient(
                    "Connection changed before presence commit".into(),
                ))
            }
            Ok(Ok(message)) => Ok(message),
            Ok(Err(_)) => Err(CliError::Relay("Response channel closed".into())),
            Err(_) => {
                let mut guard = self.pending.lock().await;
                guard.remove(&request_id);
                Err(CliError::Relay(format!(
                    "Response timed out after {timeout_ms}ms"
                )))
            }
        }
    }

    fn send(&self, message: AgentInstanceClientMessage) -> Result<()> {
        self.enqueue(message, None)
    }

    fn enqueue(&self, mut message: AgentInstanceClientMessage, fence: Option<&str>) -> Result<()> {
        // Hold the same lock through preparation and enqueue as symptom edges
        // and reconnect replay. A racing older frame cannot clear a newer issue.
        let mut latest = if matches!(message, AgentInstanceClientMessage::PresenceUpdate { .. }) {
            Some(
                self.latest_presence
                    .lock()
                    .map_err(|_| CliError::Relay("Agent presence state poisoned".into()))?,
            )
        } else {
            None
        };
        if let Some(latest) = &mut latest {
            prepare_presence_update(latest, &mut message);
        } else {
            self.prepare_outbound_message(&mut message);
        }
        // LLM traces are retained by this Agent host and fetched only when a
        // Human opens the exact instance detail. Keeping them out of the
        // shared relay writer prevents trace volume from delaying channel
        // messages and control frames.
        if matches!(
            &message,
            AgentInstanceClientMessage::EventPublish { event_type, .. } if event_type == "llm_trace"
        ) {
            return Ok(());
        }
        let json = serde_json::to_string(&message)?;
        let writer = self
            .write_tx_clone()
            .ok_or_else(|| CliError::RelayTransient("Not connected".into()))?;
        writer
            .try_send(json)
            .map_err(|_| CliError::RelayTransient("Send failed".into()))?;
        if let Some(request_id) = fence {
            let ping = serde_json::to_string(&AgentInstanceClientMessage::Ping {
                request_id: Some(request_id.into()),
            })?;
            writer
                .try_send(ping)
                .map_err(|_| CliError::RelayTransient("Presence fence send failed".into()))?;
        }
        Ok(())
    }

    fn prepare_outbound_message(&self, message: &mut AgentInstanceClientMessage) {
        match message {
            AgentInstanceClientMessage::PresenceUpdate { .. } => {
                if let Ok(mut latest) = self.latest_presence.lock() {
                    prepare_presence_update(&mut latest, message);
                }
            }
            AgentInstanceClientMessage::EventPublish {
                channel_id,
                event_type,
                payload,
                event_id,
                timestamp,
                ..
            } if event_type == "llm_trace" => {
                let id = event_id
                    .get_or_insert_with(|| uuid::Uuid::new_v4().to_string())
                    .clone();
                let at = timestamp.get_or_insert_with(trace_timestamp_now).clone();
                if let Ok(mut store) = self.trace_store.lock() {
                    store.record(channel_id, payload.clone(), id, at, now_ms());
                }
                if let Ok(mut latest) = self.latest_presence.lock() {
                    let snapshot = latest.get_or_insert_with(AgentPresenceSnapshot::default);
                    let previous = snapshot.runtime_issue.public_state();
                    snapshot
                        .runtime_issue
                        .observe_trace(channel_id, payload, now_ms());
                    snapshot.issue_dirty |= previous != snapshot.runtime_issue.public_state();
                    snapshot.publish_issue(&self.write_tx);
                }
            }
            AgentInstanceClientMessage::AgentLifecycle {
                layer,
                status,
                reason,
                channel_id,
                ..
            } if layer == "application"
                && status == "failed"
                && matches!(reason.as_deref(), Some("turn_failed" | "usage_limited")) =>
            {
                if let Ok(mut latest) = self.latest_presence.lock() {
                    let snapshot = latest.get_or_insert_with(AgentPresenceSnapshot::default);
                    let previous = snapshot.runtime_issue.public_state();
                    snapshot
                        .runtime_issue
                        .observe_failure(channel_id.as_deref(), now_ms());
                    snapshot.issue_dirty |= previous != snapshot.runtime_issue.public_state();
                    snapshot.publish_issue(&self.write_tx);
                }
            }
            _ => {}
        }
    }
}

fn prepare_presence_update(
    latest: &mut Option<AgentPresenceSnapshot>,
    message: &mut AgentInstanceClientMessage,
) {
    // A long-running turn can still hold the quota it read at startup.
    if let AgentInstanceClientMessage::PresenceUpdate {
        usage: Some(incoming),
        ..
    } = message
        && latest
            .as_ref()
            .and_then(|s| s.usage.as_ref())
            .is_some_and(|current| quota_observation_regresses(current, incoming))
    {
        incoming.clear_quota();
    }
    let snapshot = latest.get_or_insert_with(AgentPresenceSnapshot::default);
    snapshot.merge(message);
    if let AgentInstanceClientMessage::PresenceUpdate { runtime_state, .. } = message
        && (runtime_state.is_some()
            || snapshot.runtime_issue.issue.is_some()
            || snapshot.runtime_issue.notice.is_some()
            || snapshot.issue_projected)
    {
        *runtime_state = snapshot.project_runtime_state().map(Box::new);
    }
}

#[cfg(test)]
#[path = "tests/agent_instance_runtime_issue.rs"]
mod runtime_issue_tests;

/// Hub failure codes that mean this Run's credential can never register
/// again: retrying cannot succeed, so the connection shuts down instead.
const TERMINAL_RECONNECT_FAILURE_CODES: &[&str] = &[
    "agent_run_binding_mismatch",
    "agent_run_not_live",
    "agent_instance_not_live",
    "agent_connection_superseded",
    "run_not_found",
];

fn terminal_reconnect_rejection(message: &AgentInstanceServerMessage) -> Option<String> {
    let AgentInstanceServerMessage::Error {
        message,
        failure: Some(failure),
        ..
    } = message
    else {
        return None;
    };
    if failure.retryable || !TERMINAL_RECONNECT_FAILURE_CODES.contains(&failure.code.as_str()) {
        return None;
    }
    Some(format!(
        "{message} ({}); this Agent Instance cannot reconnect",
        failure.code
    ))
}

fn reconnect_channel_catchup_message(
    channel_id: String,
    after_sequence: Option<u64>,
) -> AgentInstanceClientMessage {
    // A WebSocket reconnect creates a new Hub transport session. Re-establish
    // its active-channel binding before asking for catch-up; a replay-only
    // frame cannot inherit the prior session's in-memory join state.
    AgentInstanceClientMessage::JoinChannel {
        request_id: None,
        channel_id,
        history_limit: 0,
        after_sequence,
    }
}

impl Drop for AgentInstanceConnectionClient {
    fn drop(&mut self) {
        self.disconnect();
    }
}

include!("agent_instance_connection_io.rs");

#[cfg(test)]
#[path = "tests/agent_instance_connection.rs"]
pub(crate) mod tests;
