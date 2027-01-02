use std::{
    collections::{HashMap, HashSet, VecDeque},
    sync::{
        Arc, Mutex, RwLock,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant},
};

use tokio::sync::{Notify, mpsc, oneshot, watch};

use crate::agent_instance_delivery::{
    PROMPT_CARRIED_HISTORY, join_after_sequence, join_edit_watermark, registered_author_from,
};
pub use crate::agent_instance_delivery::{
    PromptCarriedHistory, record_prompt_carried_history_snapshot, take_context_evicted_count,
    take_context_for_next_turn,
};
use crate::agent_runtime_issue::RuntimeIssueTracker;
use crate::agent_trace_store::trace_timestamp_now;
use crate::backoff::Backoff;
use crate::error::{CliError, Result};
use crate::http;
use crate::protocol::*;
use crate::websocket::{
    TaskSlot, domain_connection_url, http_base_url as derive_http_base_url, with_runtime_owner,
};

#[path = "agent_instance_connection_io.rs"]
mod io;
pub(crate) use io::now_ms;
use io::*;

const HEARTBEAT_INTERVAL_MS: u64 = 60_000;
const HEARTBEAT_RETRY_BASE_MS: u64 = 500;
const HEARTBEAT_RETRY_MAX_MS: u64 = 4_000;
const HEARTBEAT_TIMEOUT_MS: u64 = 90_000;
/// The Relay Runtime answers this exact frame itself (its WebSocket
/// auto-response, shared with the web's heartbeat) without waking the Durable
/// Object that owns this socket. It must match the Hub's `HUMAN_HEARTBEAT_PING`
/// byte for byte.
pub(crate) const EDGE_HEARTBEAT_FRAME: &str = r#"{"type":"ping","requestId":"web-heartbeat"}"#;
const TRACE_REAP_INTERVAL_MS: u64 = HEARTBEAT_INTERVAL_MS;
const CONNECT_TIMEOUT_MS: u64 = 15_000;
const REGISTER_RESPONSE_TIMEOUT_SECS: u64 = 20;
const WS_SEND_TIMEOUT: Duration = Duration::from_secs(10);
const REQUEST_TIMEOUT_MS: u64 = 30_000;
const WRITE_CHANNEL_CAPACITY: usize = 256;
const LIVE_OUTPUT_WRITER_HEADROOM: usize = WRITE_CHANNEL_CAPACITY / 2;
const LIVE_OUTPUT_WANT_MAX_MS: u64 = 5 * 60_000;
const LIVE_OUTPUT_WANT_MAX_CHANNELS: usize = 16;

const RECONNECT_BASE: Duration = Duration::from_secs(1);
const RECONNECT_MAX: Duration = Duration::from_secs(30);
const CLIENT_NETWORK_SAMPLE_MAX_CHANNELS: usize = 1;
const CLIENT_NETWORK_SAMPLE_FAILURE_LOG_INTERVAL_MS: u64 = 60_000;
static LAST_CLIENT_NETWORK_SAMPLE_FAILURE_LOG_MS: AtomicU64 = AtomicU64::new(0);
const CHANNEL_ATTACHMENT_PRODUCT_MEDIA_MAX_BYTES: u64 = crate::private_upload::BLOB_MAX_BYTES;
const CHANNEL_ATTACHMENT_PRODUCT_MEDIA_NOT_FOUND_RETRY_MS: [u64; 2] = [100, 250];
const CHANNEL_DELIVERY_DEDUP_CAPACITY: usize = 1_024;

#[derive(Debug, Clone, Default)]
pub(super) struct AgentPresenceSnapshot {
    pub(super) status: Option<String>,
    pub(super) activity: Option<String>,
    pub(super) files: Option<Vec<String>>,
    pub(super) intent: Option<String>,
    pub(super) git_branch: Option<String>,
    pub(super) capabilities: Option<Vec<String>>,
    pub(super) runtime_state: Option<AgentRuntimeState>,
    pub(super) goal: Option<Option<AgentGoalStatus>>,
    pub(super) model: Option<String>,
    pub(super) models: Option<Vec<AgentModelInfo>>,
    pub(super) effort: Option<String>,
    pub(super) pending_model: Option<Option<String>>,
    pub(super) pending_effort: Option<Option<String>>,
    pub(super) commands: Option<Vec<AgentInstanceCommand>>,
    pub(super) parameters: Option<Vec<HarnessParameter>>,
    pub(super) status_chips: Option<Vec<AgentStatusChip>>,
    pub(super) usage: Option<LlmUsage>,
    pub(super) runtime_issue: RuntimeIssueTracker,
    pub(super) issue_dirty: bool,
    pub(super) issue_projected: bool,
}

macro_rules! merge_present_fields {
    ($dst:expr => $($field:ident),+ $(,)?) => {
        $(merge_present(&mut $dst.$field, $field);)+
    };
    ($dst:expr, $src:expr => $($field:ident),+ $(,)?) => {
        $(merge_present(&mut $dst.$field, &$src.$field);)+
    };
}

impl AgentPresenceSnapshot {
    fn model_chip_value(&self) -> Option<&str> {
        self.status_chips
            .as_deref()?
            .iter()
            .find(|chip| chip.id.eq_ignore_ascii_case("model"))
            .and_then(|chip| chip.value.as_deref())
    }

    fn observe_issue_in_place(
        &mut self,
        write_tx: &Mutex<Option<mpsc::Sender<String>>>,
        observe: impl FnOnce(&mut RuntimeIssueTracker),
    ) {
        let previous = self.runtime_issue.public_state();
        observe(&mut self.runtime_issue);
        self.issue_dirty |= previous != self.runtime_issue.public_state();
        self.publish_issue(write_tx);
    }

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
            pending_model,
            pending_effort,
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
        let previous_model = self.model.clone();
        let previous_model_label = self.model_chip_value().map(str::to_string);

        merge_present_fields!(
            self => status, activity, files, intent, git_branch, capabilities
        );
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
        merge_present_fields!(
            self => goal, model, models, effort, pending_model, pending_effort, commands, parameters
        );
        let model_changed = self.model != previous_model;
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
                .and_then(trimmed_non_empty)
                .unwrap_or(model)
                .to_string();
        }
        keep_existing
            .then(|| existing_label.and_then(trimmed_non_empty))
            .flatten()
            .unwrap_or(model)
            .to_string()
    }

    fn reconcile_model_chip(&mut self, model_changed: bool, previous_model_label: Option<&str>) {
        let Some(model) = self.model.as_deref().and_then(trimmed_non_empty) else {
            return;
        };
        let incoming = self.model_chip_value();
        let fallback = if !model_changed
            && let Some(prev) = previous_model_label
            && incoming.is_none_or(|label| label == model)
        {
            Some(prev)
        } else {
            incoming
        };
        let resolved = self.resolved_model_label(model, true, fallback);
        if let Some(chip) = self.status_chips.as_mut().and_then(|chips| {
            chips
                .iter_mut()
                .find(|c| c.id.eq_ignore_ascii_case("model"))
        }) {
            chip.value = Some(resolved);
        }
    }

    fn refresh_model_effort_chips(
        &mut self,
        model_changed: bool,
        previous_model_label: Option<&str>,
    ) {
        let explicitly_managed = self.status_chips.is_some();
        let mut chips: Vec<_> = self
            .status_chips
            .take()
            .unwrap_or_default()
            .into_iter()
            .filter(|c| c.id != "model" && c.id != "effort")
            .collect();
        let chip = |id: &str, label: &str, value: String| AgentStatusChip {
            id: id.into(),
            label: label.into(),
            value: Some(value),
            ..Default::default()
        };
        if let Some(model) = self.model.as_deref().and_then(trimmed_non_empty) {
            chips.push(chip(
                "model",
                "Model",
                self.resolved_model_label(model, !model_changed, previous_model_label),
            ));
        }
        if let Some(effort) = self.effort.as_deref().filter(|v| !v.trim().is_empty()) {
            chips.push(chip("effort", "Effort", effort.into()));
        }
        self.status_chips = (explicitly_managed || !chips.is_empty()).then_some(chips);
    }

    pub(super) fn message(&self) -> AgentInstanceClientMessage {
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
            pending_model: self.pending_model.clone(),
            pending_effort: self.pending_effort.clone(),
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

    pub(super) fn publish_issue(&mut self, write_tx: &Mutex<Option<mpsc::Sender<String>>>) {
        if !self.issue_dirty {
            return;
        }
        self.issue_projected = true;
        // Only public runtime state is pushed. Trace text stays host-local;
        // unrelated presence fields and provider samples are not republished.
        let mut payload = serde_json::json!({ "type": "presence_update" });
        if let Some(state) = self.project_runtime_state()
            && let Ok(value) = serde_json::to_value(state)
        {
            payload["runtimeState"] = value;
        }
        if let Ok(writer) = write_tx.lock()
            && let Some(writer) = writer.as_ref()
            && writer.try_send(payload.to_string()).is_ok()
        {
            self.issue_dirty = false;
        }
    }
}

fn trimmed_non_empty(value: &str) -> Option<&str> {
    let trimmed = value.trim();
    (!trimmed.is_empty()).then_some(trimmed)
}

fn merge_present<T: Clone>(current: &mut Option<T>, incoming: &Option<T>) {
    if let Some(incoming) = incoming {
        *current = Some(incoming.clone());
    }
}

fn quota_observation_regresses(current: &LlmUsage, incoming: &LlmUsage) -> bool {
    let observed = |u: &LlmUsage| {
        u.quota_observed_at
            .as_deref()
            .and_then(crate::instant::parse_rfc3339)
    };
    match (observed(current), observed(incoming)) {
        (Some(cur), Some(inc)) => inc < cur,
        (Some(_), None) => true,
        _ => false,
    }
}

fn merge_usage(current: &mut Option<LlmUsage>, incoming: &LlmUsage) {
    let cur = current.get_or_insert_with(LlmUsage::default);
    merge_present_fields!(
        cur, incoming =>
        input_tokens, output_tokens, total_tokens,
        context_used_tokens, context_window_tokens, context_usage_percent,
        cached_input_tokens, cache_creation_input_tokens, cache_read_input_tokens,
        reasoning_tokens, tool_call_count, cost_usd
    );
    if incoming.has_account_quota() && !quota_observation_regresses(cur, incoming) {
        cur.replace_quota(incoming);
    }
}

pub(crate) fn derive_connection_url(hub_url: &str) -> String {
    domain_connection_url(hub_url, "/ws/agent-instances")
}

pub fn derive_connection_url_for_owner(hub_url: &str, owner_user_id: &str) -> String {
    with_runtime_owner(derive_connection_url(hub_url), owner_user_id)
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
    /// turns instead of racing its own in-flight turn.
    LocalCommand { body: String },
    /// A page this instance co-writes asks it something (the runtime's page
    /// co-write bridge), through the same stream so it lands between turns.
    PageCoWrite(crate::page_co_write::PageCoWriteEvent),
    /// A model or effort switch queued while a turn was busy (already acked to Hub
    /// with `queued: true`); applied at the next turn boundary before going idle.
    QueuedControlSwitch {
        switch_request_id: String,
        kind: String,
        value: String,
    },
    /// A standalone turn interrupt whose harness cancel was already issued during
    /// the active turn; settled after any queued control switches land.
    SettledTurnInterrupt {
        request_id: String,
        execution_id: Option<String>,
    },
}

#[derive(Debug)]
pub struct ChannelAttachmentDownload {
    pub bytes: Vec<u8>,
    pub mime_type: String,
}

struct PendingRequestGuard<'a> {
    io: &'a Arc<SessionIo>,
    request_id: String,
}

impl Drop for PendingRequestGuard<'_> {
    fn drop(&mut self) {
        if let Ok(mut reports) = self.io.unanswered_reports.lock() {
            reports.retain(|(request_id, _)| request_id != &self.request_id);
        }
        if let Ok(mut pending) = self.io.pending.try_lock() {
            pending.remove(&self.request_id);
        } else if let Ok(runtime) = tokio::runtime::Handle::try_current() {
            let io = self.io.clone();
            let request_id = self.request_id.clone();
            runtime.spawn(async move {
                if let Ok(mut pending) =
                    tokio::time::timeout(Duration::from_secs(1), io.pending.lock()).await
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
        if !crate::telemetry_consent::telemetry_allowed_now(&self.hub_base_url, &token).await {
            return;
        }
        let url = with_route(&self.hub_base_url, HubRoutes::AGENT_RUN_TURN_TIMING);
        let _ =
            http::request_json::<serde_json::Value>(&url, "POST", Some(&token), Some(timing)).await;
    }
}

/// Payload for `AgentInstanceConnectionClient::close_block_stream`.
#[derive(Debug, Clone)]
pub struct BlockStreamCloseRequest {
    pub channel_id: String,
    pub block_id: String,
    pub final_body: Option<String>,
    pub final_reply_execution_id: Option<String>,
    pub launch: Option<bool>,
    pub wait: Option<bool>,
    pub read_through_sequence: Option<u64>,
}

/// Authoritative checkpoint receipt returned by the Hub on `block_stream_close`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BlockStreamCloseOutcome {
    pub entity_version: Option<u64>,
    pub sequence: Option<u64>,
    pub body: Option<String>,
    pub notice: Option<String>,
}

/// Distinguishes Hub business refusals (`ok: false`) from transient transport errors
/// so the runtime can fall back to HTTP only when the socket dropped mid-stream.
#[derive(Debug)]
pub enum BlockStreamCloseError {
    Refused { code: Option<String>, error: String },
    Transport(CliError),
}

#[derive(Default)]
pub(super) struct LiveOutputLink {
    pub(super) generation: u64,
    pub(super) wanted_until: HashMap<String, Instant>,
    pub(super) seq: u64,
    pub(super) rejected_block_stream_opens: HashMap<(String, String), String>,
}

impl LiveOutputLink {
    pub(super) fn on_generation(&mut self, generation: u64) -> &mut Self {
        if self.generation != generation {
            *self = Self {
                generation,
                ..Self::default()
            };
        }
        self
    }

    pub(super) fn wanted(&self, channel_id: &str, now: Instant) -> bool {
        self.wanted_until
            .get(channel_id)
            .is_some_and(|until| now < *until)
    }
}

pub(super) fn note_live_output_wanted(
    link: &Mutex<LiveOutputLink>,
    generation: u64,
    channel_id: String,
    for_ms: u64,
) {
    let Ok(mut link) = link.lock() else {
        return;
    };
    let now = Instant::now();
    let link = link.on_generation(generation);
    link.wanted_until.retain(|_, until| now < *until);
    if link.wanted_until.len() >= LIVE_OUTPUT_WANT_MAX_CHANNELS
        && !link.wanted_until.contains_key(&channel_id)
    {
        return;
    }
    let lasts = Duration::from_millis(for_ms.min(LIVE_OUTPUT_WANT_MAX_MS));
    link.wanted_until.insert(channel_id, now + lasts);
}

pub(super) fn note_block_stream_open_rejected(
    link: &Mutex<LiveOutputLink>,
    generation: u64,
    channel_id: String,
    block_id: String,
    reason: String,
) {
    let Ok(mut link) = link.lock() else {
        return;
    };
    let link = link.on_generation(generation);
    if link.rejected_block_stream_opens.len() >= 128 {
        link.rejected_block_stream_opens.clear();
    }
    link.rejected_block_stream_opens
        .insert((channel_id, block_id), reason);
}

struct PendingInlineJoin {
    channel_id: String,
    request_id: String,
    response_rx: oneshot::Receiver<AgentInstanceServerMessage>,
}

pub struct AgentInstanceConnectionClient {
    relay_url: String,
    token: Arc<RwLock<String>>,
    token_updated_tx: watch::Sender<u64>,
    auth_refresh_notify: Arc<Notify>,
    agent_id: RwLock<Option<String>>,
    agent_name: RwLock<String>,
    agent_type: String,
    metadata: RwLock<Option<serde_json::Value>>,
    runtime_capabilities: Arc<RwLock<Vec<String>>>,
    initial_join_channel: Option<(String, u32)>,
    pending_inline_join: Mutex<Option<PendingInlineJoin>>,
    pub event_rx: Option<mpsc::UnboundedReceiver<AgentInstanceConnectionEvent>>,
    io: Arc<SessionIo>,
    trace_reap_handle: TaskSlot,
    reconnect_handle: TaskSlot,
    history_channels: Arc<Mutex<HashSet<String>>>,
    hub_capabilities: Arc<RwLock<Vec<String>>>,
    pending_acks: Arc<Mutex<VecDeque<AgentInstanceClientMessage>>>,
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
        let agent_id = crate::config::non_empty_env("XMATRIX_AGENT_IDENTITY_ID_OVERRIDE");
        let instance_resume_key = instance_resume_key(
            &relay_url,
            agent_id.as_deref(),
            &agent_name,
            &agent_type,
            metadata.as_ref(),
        );
        let (token_updated_tx, _) = watch::channel(0_u64);
        Self {
            relay_url,
            token: Arc::new(RwLock::new(token)),
            token_updated_tx,
            auth_refresh_notify: Arc::new(Notify::new()),
            agent_id: RwLock::new(agent_id),
            agent_name: RwLock::new(agent_name),
            agent_type,
            metadata: RwLock::new(metadata),
            runtime_capabilities: Arc::new(RwLock::new(Vec::new())),
            initial_join_channel: None,
            pending_inline_join: Mutex::new(None),
            event_rx: Some(event_rx),
            io: Arc::new(SessionIo::new(event_tx, instance_resume_key)),
            trace_reap_handle: TaskSlot::default(),
            reconnect_handle: TaskSlot::default(),
            history_channels: Arc::new(Mutex::new(HashSet::new())),
            hub_capabilities: Arc::new(RwLock::new(Vec::new())),
            pending_acks: Arc::new(Mutex::new(VecDeque::new())),
        }
    }

    pub fn set_runtime_capabilities(&mut self, capabilities: Vec<String>) {
        self.update_runtime_capabilities(capabilities);
    }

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

    pub fn page_co_write_connector(&self) -> crate::page_co_write::PageCoWriteConnector {
        crate::page_co_write::PageCoWriteConnector::new(self.relay_url.clone(), self.token.clone())
    }

    pub fn local_event_sender(&self) -> mpsc::UnboundedSender<AgentInstanceConnectionEvent> {
        self.io.event_tx.clone()
    }

    pub fn prebind_trace_session(&self, agent: &SerializedAgent) {
        if let Ok(mut store) = self.io.trace_store.lock() {
            store.bind_session(agent, now_ms());
        }
    }

    /// Connect to the relay and register. Returns (agent, online_agents) on success.
    /// Spawns background tasks for reading, heartbeat, and auto-reconnection.
    pub async fn register(&self) -> Result<(SerializedAgent, Vec<SerializedAgent>)> {
        self.reconnect_handle.abort();
        self.io.intentional_close.store(false, Ordering::Release);
        self.io.disconnect_generation.store(0, Ordering::Release);
        if let Ok(mut metadata) = self.metadata.write() {
            *metadata = metadata_with_persisted_previous_instance_id(
                metadata.clone(),
                self.io.instance_resume_key.as_deref(),
            );
        }
        let (agent, peers) = self.connect_and_register_inner().await?;
        if let Ok(mut agent_id) = self.agent_id.write() {
            *agent_id = Some(agent.id.clone());
        }
        if let Ok(mut agent_name) = self.agent_name.write() {
            *agent_name = agent.name.clone();
        }
        if let Ok(mut metadata) = self.metadata.write() {
            *metadata = metadata_with_previous_instance_id(metadata.clone(), &agent);
        }
        self.io.bind_registered_agent(&agent);
        self.start_trace_reaper();
        self.spawn_reconnect_supervisor();
        Ok((agent, peers))
    }

    fn read_token(&self) -> Result<String> {
        self.token
            .read()
            .map(|token| token.clone())
            .map_err(|_| CliError::Relay("Auth token state poisoned".into()))
    }

    async fn connect_and_register_inner(&self) -> Result<(SerializedAgent, Vec<SerializedAgent>)> {
        let generation_id = self.io.generation.fetch_add(1, Ordering::AcqRel) + 1;

        self.io.abort_io_tasks();
        if let Ok(mut slot) = self.io.write_tx.lock() {
            *slot = None;
        }
        self.io.pending.lock().await.clear();

        let (write, read, server_msg, inline_join) =
            open_and_register_socket(&self.relay_url, || {
                self.io
                    .last_server_activity_ms
                    .store(now_ms(), Ordering::Release);
                let token = self
                    .read_token()
                    .map_err(|err| HandshakeFailure::failed("auth_token_state_poisoned", err))?;
                if let Ok(mut slot) = self.pending_inline_join.lock() {
                    *slot = None;
                }
                self.connection_message_json(token)
                    .map_err(|err| HandshakeFailure::failed("register_serialize_failed", err))
            })
            .await
            .map_err(|failure| failure.error)?;

        let registration = match server_msg {
            AgentInstanceServerMessage::AgentInstanceConnected {
                agent,
                peers,
                hub_capabilities,
                ..
            } => {
                store_hub_capabilities(&self.hub_capabilities, hub_capabilities);
                (agent, peers)
            }
            AgentInstanceServerMessage::ShutdownRequested { reason } => {
                let message = shutdown_requested_error_message(reason.as_deref());
                self.io.terminate_on_shutdown(reason);
                return Err(CliError::Relay(message));
            }
            AgentInstanceServerMessage::Error {
                message, failure, ..
            } => return Err(agent_operation_error(message, failure)),
            _ => return Err(CliError::Relay("Unexpected first message".into())),
        };

        if let Ok(mut store) = self.io.trace_store.lock() {
            store.bind_session(&registration.0, now_ms());
        }
        if let Ok(mut author) = self.io.registered_author.lock() {
            *author = registered_author_from(&registration.0);
        }
        if let Some(join) = inline_join
            && self.hub_accepts(AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY)
            && let Some(request_id) = join.request_id
        {
            advance_channel_waterline(
                &self.io.channel_waterlines,
                join.channel_id.clone(),
                join.after_sequence,
            );
            let (tx, rx) = oneshot::channel();
            self.io.pending.lock().await.insert(request_id.clone(), tx);
            if let Ok(mut slot) = self.pending_inline_join.lock() {
                *slot = Some(PendingInlineJoin {
                    channel_id: join.channel_id,
                    request_id,
                    response_rx: rx,
                });
            }
        }

        self.io.install(write, read, generation_id)?;
        self.io.live_output_notify.notify_waiters();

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
        let join_channel = self
            .initial_join_channel
            .as_ref()
            .map(|(channel_id, history_limit)| {
                let (after_sequence, edit_watermark) =
                    initial_join_watermarks(channel_id, *history_limit);
                AgentInstanceInlineJoinChannel {
                    request_id: Some(format!("inline-join-{}", uuid::Uuid::new_v4())),
                    channel_id: channel_id.clone(),
                    history_limit: *history_limit,
                    after_sequence,
                    edit_watermark,
                }
            });
        let (identity_id, name, run_context) = self.current_registration_identity();
        let json = serialize_connect_message(
            token,
            identity_id,
            name,
            self.agent_type.clone(),
            current,
            run_context,
            join_channel.clone(),
        )?;
        Ok((json, join_channel))
    }

    fn spawn_reconnect_supervisor(&self) {
        self.reconnect_handle.abort();

        let relay_url = self.relay_url.clone();
        let token = self.token.clone();
        let mut token_updated_rx = self.token_updated_tx.subscribe();
        let auth_refresh_notify = self.auth_refresh_notify.clone();
        let (mut agent_id, mut agent_name, mut metadata) = self.current_registration_identity();
        let agent_type = self.agent_type.clone();
        let runtime_capabilities = self.runtime_capabilities.clone();
        let history_channels = self.history_channels.clone();
        let pending_acks = self.pending_acks.clone();
        let hub_capabilities = self.hub_capabilities.clone();
        let io = self.io.clone();

        let handle = tokio::spawn(async move {
            let mut backoff = Backoff::new(RECONNECT_BASE, RECONNECT_MAX);
            let mut connected_at: Option<Instant> = None;
            let mut refused_token: Option<String> = None;
            let emit_reconnect = |network_state: &'static str,
                                  result: &'static str,
                                  latency_ms: Option<u64>,
                                  reconnect_attempt: u32,
                                  last_server_activity_age_ms: u64,
                                  reason: &'static str| {
                emit_client_network_samples(
                    &relay_url,
                    &token,
                    &history_channels,
                    ClientNetworkSample {
                        mode: "reconnect",
                        network_state,
                        result,
                        latency_ms,
                        reconnect_attempt: Some(reconnect_attempt),
                        last_server_activity_age_ms: Some(last_server_activity_age_ms),
                        reason: Some(reason),
                    },
                );
            };
            loop {
                io.disconnect_notify.notified().await;
                if io.intentional_close.load(Ordering::Acquire) {
                    return;
                }
                let signal_gen = io.disconnect_generation.load(Ordering::Acquire);
                if signal_gen == 0 || signal_gen != io.generation.load(Ordering::Acquire) {
                    continue;
                }

                if let Ok(mut slot) = io.write_tx.lock() {
                    *slot = None;
                }
                io.pending.lock().await.clear();
                io.abort_io_tasks();
                io.disconnect_generation.store(0, Ordering::Release);
                clear_pending_join_edit_cursors(&io.channel_edit_cursors);
                let last_activity_age_ms =
                    now_ms().saturating_sub(io.last_server_activity_ms.load(Ordering::Acquire));
                emit_reconnect(
                    "reconnecting",
                    "failed",
                    None,
                    0,
                    last_activity_age_ms,
                    "disconnect_detected",
                );

                if let Some(at) = connected_at.take() {
                    backoff.reset_if_healthy(at.elapsed());
                }
                let mut reconnect_attempt: u32 = 0;
                let mut skip_next_backoff = false;
                let mut used_immediate_auth_retry = false;
                let reconnect_started_ms = now_ms();

                loop {
                    if io.intentional_close.load(Ordering::Acquire) {
                        return;
                    }
                    if let Some(refused) = refused_token.as_deref() {
                        if !wait_for_fresh_token(&token, &mut token_updated_rx, &io, refused).await
                        {
                            return;
                        }
                        refused_token = None;
                        backoff = Backoff::new(RECONNECT_BASE, RECONNECT_MAX);
                        if !used_immediate_auth_retry {
                            used_immediate_auth_retry = true;
                            skip_next_backoff = true;
                        }
                    }
                    reconnect_attempt = reconnect_attempt.saturating_add(1);
                    if !std::mem::take(&mut skip_next_backoff) {
                        backoff.wait().await;
                        if io.intentional_close.load(Ordering::Acquire) {
                            return;
                        }
                    }

                    let new_gen = io.generation.fetch_add(1, Ordering::AcqRel) + 1;
                    io.last_server_activity_ms
                        .store(now_ms(), Ordering::Release);

                    let (write, read, server_msg, token_value) =
                        match open_and_register_socket(&relay_url, || {
                            let token_value = token
                                .read()
                                .map_err(|_| {
                                    HandshakeFailure::failed(
                                        "auth_token_state_poisoned",
                                        CliError::Relay("Auth token state poisoned".into()),
                                    )
                                })?
                                .clone();
                            let current_capabilities = runtime_capabilities
                                .read()
                                .map(|guard| guard.clone())
                                .unwrap_or_default();
                            let json = serialize_connect_message(
                                token_value.clone(),
                                agent_id.clone(),
                                agent_name.clone(),
                                agent_type.clone(),
                                current_capabilities,
                                metadata.clone(),
                                None,
                            )
                            .map_err(|err| {
                                HandshakeFailure::failed("register_serialize_failed", err)
                            })?;
                            Ok((json, token_value))
                        })
                        .await
                        {
                            Ok(connected) => connected,
                            Err(HandshakeFailure {
                                error: CliError::UpgradeRequired(message),
                                ..
                            }) => {
                                io.stop_with_reason(message);
                                return;
                            }
                            Err(failure) => {
                                emit_reconnect(
                                    "reconnecting",
                                    failure.outcome,
                                    None,
                                    reconnect_attempt,
                                    last_activity_age_ms,
                                    failure.reason,
                                );
                                continue;
                            }
                        };

                    let registration = match server_msg {
                        AgentInstanceServerMessage::AgentInstanceConnected {
                            agent,
                            peers,
                            hub_capabilities: advertised,
                            ..
                        } => {
                            store_hub_capabilities(&hub_capabilities, advertised);
                            (agent, peers)
                        }
                        AgentInstanceServerMessage::ShutdownRequested { reason } => {
                            io.terminate_on_shutdown(reason);
                            return;
                        }
                        rejection if terminal_reconnect_rejection(&rejection).is_some() => {
                            emit_reconnect(
                                "offline",
                                "failed",
                                None,
                                reconnect_attempt,
                                last_activity_age_ms,
                                "terminal_registration_rejection",
                            );
                            io.terminate_on_shutdown(terminal_reconnect_rejection(&rejection));
                            return;
                        }
                        rejected => {
                            let is_credential_invalid = matches!(
                                &rejected,
                                AgentInstanceServerMessage::Error {
                                    failure: Some(failure),
                                    ..
                                } if failure.code == "agent_run_credential_invalid"
                            );
                            if is_credential_invalid {
                                let current = token.read().ok().map(|guard| guard.clone());
                                if current.as_deref() == Some(token_value.as_str()) {
                                    if refused_token.as_deref() != Some(token_value.as_str()) {
                                        refused_token = Some(token_value);
                                        auth_refresh_notify.notify_one();
                                    }
                                } else {
                                    // A fresher token was already installed while this dial was in flight.
                                    refused_token = None;
                                    backoff = Backoff::new(RECONNECT_BASE, RECONNECT_MAX);
                                    if !used_immediate_auth_retry {
                                        used_immediate_auth_retry = true;
                                        skip_next_backoff = true;
                                    }
                                }
                            }
                            emit_reconnect(
                                "reconnecting",
                                "failed",
                                None,
                                reconnect_attempt,
                                last_activity_age_ms,
                                "unexpected_registration_response",
                            );
                            continue;
                        }
                    };

                    let (agent, peers) = registration;
                    io.bind_registered_agent(&agent);
                    io.last_server_activity_ms
                        .store(now_ms(), Ordering::Release);
                    io.disconnect_generation.store(0, Ordering::Release);
                    let Ok(new_write_tx) = io.install(write, read, new_gen) else {
                        emit_reconnect(
                            "reconnecting",
                            "failed",
                            None,
                            reconnect_attempt,
                            last_activity_age_ms,
                            "presence_replay_failed",
                        );
                        continue;
                    };

                    agent_id = Some(agent.id.clone());
                    agent_name = agent.name.clone();
                    metadata = metadata_with_previous_instance_id(metadata, &agent);

                    flush_pending_acks(&pending_acks, &new_write_tx);
                    replay_last_channel_acks(&io.last_channel_acks, &new_write_tx);
                    replay_unanswered_reports(&io.unanswered_reports, &new_write_tx);
                    send_reconnect_channel_catchups(
                        &io,
                        &history_channels,
                        &hub_capabilities,
                        &new_write_tx,
                    );

                    let _ = io.event_tx.send(AgentInstanceConnectionEvent::Reconnected {
                        agent,
                        agents: peers,
                    });
                    emit_reconnect(
                        "online",
                        "success",
                        Some(now_ms().saturating_sub(reconnect_started_ms)),
                        reconnect_attempt,
                        last_activity_age_ms,
                        "reconnected",
                    );

                    refused_token = None;
                    connected_at = Some(Instant::now());
                    break;
                }
            }
        });

        self.reconnect_handle.replace(handle);
    }

    pub async fn graceful_disconnect(&self) -> Result<()> {
        self.io.intentional_close.store(true, Ordering::Release);
        self.io.disconnect_notify.notify_one();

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
                Err(err) => last_error = Some(err),
            }
        }

        self.disconnect();
        Err(last_error.unwrap_or_else(|| CliError::Relay("Failed to unregister".into())))
    }

    pub fn disconnect(&self) {
        terminate_trace_store(&self.io.trace_store, None);
        self.io.intentional_close.store(true, Ordering::Release);
        self.io.disconnect_notify.notify_one();
        self.io.abort_io_tasks();
        self.trace_reap_handle.abort();
        self.reconnect_handle.abort();
        if let Ok(mut slot) = self.io.write_tx.lock() {
            *slot = None;
        }
        if let Ok(mut guard) = self.io.pending.try_lock() {
            guard.clear();
        }
    }

    fn start_trace_reaper(&self) {
        self.trace_reap_handle
            .replace(spawn_trace_reaper(self.io.clone(), now_ms));
    }

    pub(crate) fn write_tx_clone(&self) -> Option<mpsc::Sender<String>> {
        self.io.write_tx.lock().ok().and_then(|slot| slot.clone())
    }

    pub fn is_connected(&self) -> bool {
        self.write_tx_clone().is_some()
    }

    pub fn update_auth_token(&self, token: String) -> Result<()> {
        *self
            .token
            .write()
            .map_err(|_| CliError::Relay("Auth token state poisoned".into()))? = token;
        self.token_updated_tx
            .send_modify(|generation| *generation = generation.wrapping_add(1));
        Ok(())
    }

    pub async fn auth_refresh_requested(&self) {
        self.auth_refresh_notify.notified().await;
    }

    pub fn request_auth_refresh(&self) {
        self.auth_refresh_notify.notify_one();
    }

    pub fn auth_refresh_handle(&self) -> Arc<Notify> {
        self.auth_refresh_notify.clone()
    }

    pub fn allow_attachment_download_channel(&self, channel_id: &str) {
        let channel_id = channel_id.trim();
        if channel_id.is_empty() {
            return;
        }
        if let Ok(mut history) = self.history_channels.lock() {
            history.insert(channel_id.to_string());
        }
    }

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
        if !self
            .history_channels
            .lock()
            .is_ok_and(|c| c.contains(channel_id))
        {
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
        let token = self.read_token()?;
        let url = with_route(
            &derive_http_base_url(&self.relay_url),
            HubRoutes::MESSAGE_ATTACHMENT_PRODUCT_MEDIA,
        );
        let client = http::client_for(http::ClientComponent::Daemon)?;
        let body = serde_json::json!({
            "channelId": channel_id, "messageId": message_id, "attachmentId": attachment_id,
        });
        let mut attempt = 0usize;
        let response = loop {
            let response = client
                .post(&url)
                .bearer_auth(&token)
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .header(reqwest::header::CACHE_CONTROL, "no-store")
                .json(&body)
                .send()
                .await?;
            if response.status() != reqwest::StatusCode::NOT_FOUND
                || attempt >= CHANNEL_ATTACHMENT_PRODUCT_MEDIA_NOT_FOUND_RETRY_MS.len()
            {
                break response;
            }
            tokio::time::sleep(Duration::from_millis(
                CHANNEL_ATTACHMENT_PRODUCT_MEDIA_NOT_FOUND_RETRY_MS[attempt],
            ))
            .await;
            attempt += 1;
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
        expect_server_ok(response, "Unexpected join_channel response", |msg| {
            matches!(msg, AgentInstanceServerMessage::ChannelJoined { .. }).then(|| {
                if let Ok(mut history) = self.history_channels.lock() {
                    history.insert(channel_id);
                }
                emit_client_network_samples(
                    &self.relay_url,
                    &self.token,
                    &self.history_channels,
                    ClientNetworkSample {
                        mode: "initial",
                        network_state: "online",
                        result: "success",
                        reason: Some("channel_joined"),
                        ..Default::default()
                    },
                );
            })
        })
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
                io: &self.io,
                request_id: pending.request_id,
            };
            if let Ok(Ok(response)) = tokio::time::timeout(
                Duration::from_millis(REQUEST_TIMEOUT_MS),
                pending.response_rx,
            )
            .await
            {
                return self.finish_join_channel_response(channel_id, response);
            }
        }
        let (after_sequence, edit_watermark) = initial_join_watermarks(&channel_id, history_limit);
        advance_channel_waterline(
            &self.io.channel_waterlines,
            channel_id.clone(),
            after_sequence,
        );
        let response = self
            .request(AgentInstanceClientMessage::JoinChannel {
                request_id: None,
                channel_id: channel_id.clone(),
                history_limit,
                after_sequence,
                edit_watermark,
            })
            .await?;
        self.finish_join_channel_response(channel_id, response)
    }

    pub async fn send_channel_message(&self, channel_id: String, body: String) -> Result<()> {
        let response = self
            .request(authority_compatible_channel_message(
                channel_id.clone(),
                body,
            ))
            .await?;
        match response {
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
            other => expect_server_ok(other, "Unexpected channel_message response", |_| None),
        }
    }

    pub fn ack_channel_message(
        &self,
        message_id: String,
        channel_id: String,
        sequence: Option<u64>,
    ) -> Result<()> {
        if sequence.is_none() && is_inbox_instruction(&message_id) {
            return self.ack_agent_inbox(message_id, channel_id);
        }
        let ack = if self.hub_accepts(AGENT_DOCUMENT_EVENTS_CAPABILITY) {
            AgentInstanceClientMessage::ChannelDocumentAck {
                message_id,
                channel_id: channel_id.clone(),
                sequence,
            }
        } else {
            AgentInstanceClientMessage::ChannelMessageAck {
                message_id,
                channel_id: channel_id.clone(),
                sequence,
            }
        };
        remember_last_channel_ack(&self.io.last_channel_acks, &ack);
        if self.send(ack.clone()).is_err() {
            queue_pending_ack(&self.pending_acks, ack);
        }
        advance_channel_waterline(&self.io.channel_waterlines, channel_id, sequence);
        Ok(())
    }

    pub fn ack_agent_inbox(&self, inbox_id: String, channel_id: String) -> Result<()> {
        let ack = AgentInstanceClientMessage::AgentInboxAck {
            request_id: None,
            channel_id,
            inbox_id,
        };
        if self.send(ack.clone()).is_err() {
            queue_pending_ack(&self.pending_acks, ack);
        }
        Ok(())
    }

    pub fn send_message(&self, message: AgentInstanceClientMessage) -> Result<()> {
        self.send(message)
    }

    pub fn send_report(&self, request_id: String, report: AgentInstanceClientMessage) {
        remember_unanswered_report(&self.io.unanswered_reports, request_id, report.clone());
        let _ = self.send(report);
    }

    pub async fn commit_presence(&self, message: AgentInstanceClientMessage) -> Result<()> {
        if !matches!(message, AgentInstanceClientMessage::PresenceUpdate { .. }) {
            return Err(CliError::Relay("Expected a presence update".into()));
        }
        let response = self.request(message).await?;
        expect_server_ok(response, "Unexpected presence commit response", |msg| {
            matches!(msg, AgentInstanceServerMessage::Pong { .. }).then_some(())
        })
    }

    pub fn turn_timing_reporter(&self) -> TurnTimingReporter {
        TurnTimingReporter {
            hub_base_url: derive_http_base_url(&self.relay_url),
            token: self.token.clone(),
        }
    }

    pub fn live_output_wanted(&self, channel_id: &str) -> bool {
        let generation = self.connection_generation();
        self.io.live_output.lock().is_ok_and(|mut link| {
            link.on_generation(generation)
                .wanted(channel_id, Instant::now())
        })
    }

    pub fn live_output_wanted_notify(&self) -> Arc<Notify> {
        self.io.live_output_notify.clone()
    }

    pub fn send_live_output(&self, frame: LiveOutputFrame) -> bool {
        let generation = self.connection_generation();
        let Ok(mut link) = self.io.live_output.lock() else {
            return false;
        };
        let link = link.on_generation(generation);
        if !link.wanted(&frame.channel_id, Instant::now()) {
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

    pub fn hub_http_credential(&self) -> Option<(String, String)> {
        let token = self.token.read().ok()?.clone();
        Some((derive_http_base_url(&self.relay_url), token))
    }

    pub fn hub_accepts(&self, frame_type: &str) -> bool {
        self.hub_capabilities
            .read()
            .map(|capabilities| capabilities.iter().any(|value| value == frame_type))
            .unwrap_or(false)
    }

    pub fn connection_generation(&self) -> u64 {
        self.io.generation.load(Ordering::Acquire)
    }

    pub fn send_block_stream_frame(&self, message: AgentInstanceClientMessage) -> bool {
        if !self.hub_accepts(BLOCK_STREAM_V1_CAPABILITY) {
            return false;
        }
        self.send(message).is_ok()
    }

    pub fn take_block_stream_open_rejection(
        &self,
        channel_id: &str,
        block_id: &str,
    ) -> Option<String> {
        let mut link = self.io.live_output.lock().ok()?;
        if link.generation != self.connection_generation() {
            return None;
        }
        link.rejected_block_stream_opens
            .remove(&(channel_id.to_string(), block_id.to_string()))
    }

    pub async fn close_block_stream(
        &self,
        req: BlockStreamCloseRequest,
    ) -> std::result::Result<BlockStreamCloseOutcome, BlockStreamCloseError> {
        if !self.hub_accepts(BLOCK_STREAM_V1_CAPABILITY) {
            return Err(BlockStreamCloseError::Transport(CliError::Relay(
                "Hub does not advertise block_stream_v1".into(),
            )));
        }
        let message = AgentInstanceClientMessage::BlockStreamClose {
            request_id: String::new(),
            channel_id: req.channel_id,
            block_id: req.block_id,
            final_body: req.final_body,
            final_reply_execution_id: req.final_reply_execution_id,
            launch: req.launch,
            wait: req.wait,
            read_through_sequence: req.read_through_sequence,
            attachments: None,
            metadata: None,
        };
        let response = self
            .request_with_timeout(message, 45_000)
            .await
            .map_err(BlockStreamCloseError::Transport)?;
        match response {
            AgentInstanceServerMessage::BlockStreamResult {
                ok: true,
                entity_version,
                sequence,
                body,
                notice,
                ..
            } => Ok(BlockStreamCloseOutcome {
                entity_version,
                sequence,
                body,
                notice,
            }),
            AgentInstanceServerMessage::BlockStreamResult {
                ok: false,
                code,
                error,
                ..
            } => Err(BlockStreamCloseError::Refused {
                code,
                error: error.unwrap_or_else(|| "Hub rejected block_stream_close".into()),
            }),
            AgentInstanceServerMessage::Error {
                message, failure, ..
            } => Err(BlockStreamCloseError::Refused {
                code: failure.as_ref().map(|f| f.code.clone()),
                error: agent_operation_error(message, failure).to_string(),
            }),
            _ => Err(BlockStreamCloseError::Transport(CliError::Relay(
                "Unexpected block_stream_close response".into(),
            ))),
        }
    }

    async fn request(
        &self,
        message: AgentInstanceClientMessage,
    ) -> Result<AgentInstanceServerMessage> {
        self.request_with_timeout(message, REQUEST_TIMEOUT_MS).await
    }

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
        let generation = self.connection_generation();

        set_client_message_request_id(&mut message, &request_id);

        let (tx, rx) = oneshot::channel();
        self.io.pending.lock().await.insert(request_id.clone(), tx);
        let _pending_request = PendingRequestGuard {
            io: &self.io,
            request_id: request_id.clone(),
        };

        if matches!(message, AgentInstanceClientMessage::AgentTurnRetry { .. }) {
            remember_unanswered_report(
                &self.io.unanswered_reports,
                request_id.clone(),
                message.clone(),
            );
        }
        let sent = self.enqueue(message, presence_barrier.then_some(request_id.as_str()));
        if let Err(err) = sent {
            self.io.pending.lock().await.remove(&request_id);
            return Err(err);
        }

        match tokio::time::timeout(Duration::from_millis(timeout_ms), rx).await {
            Ok(Ok(_)) if presence_barrier && self.connection_generation() != generation => Err(
                CliError::RelayTransient("Connection changed before presence commit".into()),
            ),
            Ok(Ok(message)) => Ok(message),
            Ok(Err(_)) => Err(CliError::Relay("Response channel closed".into())),
            Err(_) => {
                self.io.pending.lock().await.remove(&request_id);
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
        let mut latest = if matches!(message, AgentInstanceClientMessage::PresenceUpdate { .. }) {
            Some(
                self.io
                    .latest_presence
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
                if let Ok(mut latest) = self.io.latest_presence.lock() {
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
                if let Ok(mut store) = self.io.trace_store.lock() {
                    store.record(channel_id, payload.clone(), id, at, now_ms());
                }
                if let Ok(mut latest) = self.io.latest_presence.lock() {
                    latest
                        .get_or_insert_with(AgentPresenceSnapshot::default)
                        .observe_issue_in_place(&self.io.write_tx, |tracker| {
                            tracker.observe_trace(channel_id, payload, now_ms());
                        });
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
                if let Ok(mut latest) = self.io.latest_presence.lock() {
                    latest
                        .get_or_insert_with(AgentPresenceSnapshot::default)
                        .observe_issue_in_place(&self.io.write_tx, |tracker| {
                            tracker.observe_failure(channel_id.as_deref(), now_ms());
                        });
                }
            }
            _ => {}
        }
    }
}

fn initial_join_watermarks(
    channel_id: &str,
    history_limit: u32,
) -> (Option<u64>, AgentInstanceJoinEditWatermark) {
    if history_limit != 0 {
        return (None, Default::default());
    }
    let carried = PROMPT_CARRIED_HISTORY.get();
    (
        join_after_sequence(channel_id, carried),
        join_edit_watermark(channel_id, carried),
    )
}

fn expect_server_ok<T>(
    response: AgentInstanceServerMessage,
    unexpected: &str,
    extract: impl FnOnce(&AgentInstanceServerMessage) -> Option<T>,
) -> Result<T> {
    if let Some(value) = extract(&response) {
        return Ok(value);
    }
    match response {
        AgentInstanceServerMessage::Error {
            message, failure, ..
        } => Err(agent_operation_error(message, failure)),
        _ => Err(CliError::Relay(unexpected.into())),
    }
}

fn set_client_message_request_id(message: &mut AgentInstanceClientMessage, request_id: &str) {
    match message {
        AgentInstanceClientMessage::AgentTurnRetry {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::Ping {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::Unregister {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::JoinChannel {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::LeaveChannel {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::GetChannelHistory {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::ChannelMessage {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::PresenceUpdate {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::BlockStreamOpen {
            request_id: rid, ..
        }
        | AgentInstanceClientMessage::BlockStreamAbort {
            request_id: rid, ..
        } => *rid = Some(request_id.to_string()),
        AgentInstanceClientMessage::BlockStreamClose {
            request_id: rid, ..
        } => *rid = request_id.to_string(),
        _ => {}
    }
}

fn prepare_presence_update(
    latest: &mut Option<AgentPresenceSnapshot>,
    message: &mut AgentInstanceClientMessage,
) {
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

const TERMINAL_RECONNECT_FAILURE_CODES: &[&str] = &[
    "agent_run_binding_mismatch",
    "agent_run_not_live",
    "agent_instance_not_live",
    "agent_connection_superseded",
    "run_not_found",
];

async fn wait_for_fresh_token(
    token: &RwLock<String>,
    token_updated_rx: &mut watch::Receiver<u64>,
    io: &SessionIo,
    refused: &str,
) -> bool {
    loop {
        if io.intentional_close.load(Ordering::Acquire) {
            return false;
        }
        let _ = token_updated_rx.borrow_and_update();
        let still_refused = token
            .read()
            .ok()
            .is_some_and(|guard| guard.as_str() == refused);
        if !still_refused {
            return true;
        }
        tokio::select! {
            changed = token_updated_rx.changed() => {
                if changed.is_err() {
                    return false;
                }
            }
            _ = io.disconnect_notify.notified() => {}
        }
    }
}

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
    edit_watermark: AgentInstanceJoinEditWatermark,
) -> AgentInstanceClientMessage {
    AgentInstanceClientMessage::JoinChannel {
        request_id: None,
        channel_id,
        history_limit: 0,
        after_sequence,
        edit_watermark,
    }
}

impl Drop for AgentInstanceConnectionClient {
    fn drop(&mut self) {
        self.disconnect();
    }
}

#[cfg(test)]
#[path = "tests/agent_instance_runtime_issue.rs"]
mod runtime_issue_tests;

#[cfg(test)]
#[path = "tests/agent_instance_connection.rs"]
pub(crate) mod tests;
