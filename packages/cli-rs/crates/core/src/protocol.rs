use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ── Constants ────────────────────────────────────────────────────────────────

pub const DEFAULT_HUB_URL: &str = "https://xmatrix-hub.xmatrix.sh";
pub(crate) const DEFAULT_WEB_URL: &str = "https://xmatrix.page";
pub struct HubRoutes;
impl HubRoutes {
    pub const NORN_REQUEST_ASK: &str = "/api/norn/requests/ask";
    pub const NORN_REQUEST_ANSWER: &str = "/api/norn/requests/answer";
    pub const NORN_REQUEST_DELEGATE: &str = "/api/norn/requests/delegate";
    pub const NORN_REQUEST_CALL_OFF: &str = "/api/norn/requests/call-off";
    pub(crate) const LOGIN: &str = "/api/auth/cli/login";
    pub(crate) const DEVICE_START: &str = "/api/auth/cli/device/start";
    pub const SETUP_INTENTS: &str = "/api/setup-intents";
    pub(crate) const DEVICE_TOKEN: &str = "/api/auth/cli/device/token";
    pub(crate) const REFRESH: &str = "/api/auth/refresh";
    pub(crate) const EXCHANGE_SESSION: &str = "/api/auth/cli/exchange-session";
    pub(crate) const SIGN_OUT: &str = "/api/auth/cli/sign-out";
    pub const ME: &str = "/api/auth/me";
    pub const ME_DIAGNOSTICS: &str = "/api/me/diagnostics";
    pub const AGENT_INSTANCES: &str = "/api/agent-instances";
    pub const MACHINE_DAEMONS: &str = "/api/machine-daemons";
    pub const MACHINES: &str = "/api/machines";
    pub(crate) const MACHINE_DAEMON_CREDENTIALS: &str = "/api/machine-daemon-credentials";
    pub const MACHINE_DAEMON_MIGRATION_FENCE: &str = "/api/machine-daemon/migration-fence";
    pub const MACHINE_DAEMON_WORKSPACES: &str = "/api/machine-daemon/workspaces";
    pub const MACHINE_DAEMON_AGENT_RUN_TOKEN: &str = "/api/machine-daemon/agent-runs/token";
    pub const MACHINE_DAEMON_GITHUB_REPOSITORY_TOKEN: &str =
        "/api/machine-daemon/github/repository-token";
    pub const MACHINE_DAEMON_RUN_CHECKOUT: &str = "/api/machine-daemon/runs/checkout";
    pub const MACHINE_DAEMON_HANDOFF_RELAY: &str = "/api/machine-daemon/handoff-relay";
    pub const MACHINE_DAEMON_HANDOFF_PIPE: &str = "/ws/handoff-pipe";
    pub const SECRETS: &str = "/api/secrets";
    pub const RUN_SECRETS: &str = "/api/run-secrets";
    pub const CONNECTOR_USAGE: &str = "/api/connectors/usage";
    pub const SECRET_REQUESTS: &str = "/api/secret-requests";
    pub const HARNESS_SIGN_IN_REQUESTS: &str = "/api/harness-sign-in-requests";
    pub const SETTINGS_REQUESTS: &str = "/api/settings-requests";
    pub const SETTINGS_REQUEST_STATUS: &str = "/api/settings-requests/status";
    pub const DAEMON_CONTROL: &str = "/api/daemon/control";
    pub const DAEMON_COMMAND_LEASE_RENEW: &str = "/api/daemon/command-lease/renew";
    pub const DAEMON_COMMAND_ADMIT_AUTHORIZE: &str = "/api/daemon/command-admit-authorize";
    pub const DAEMON_CONTROL_RESULT: &str = "/api/daemon/control-result";
    pub const WORKSPACES: &str = "/api/workspaces";
    pub const STATUS: &str = "/api/status";
    pub const SPACES: &str = "/api/spaces";
    pub const CHANNELS: &str = "/api/channels";
    pub const MESSAGE_ATTACHMENT_PRODUCT_MEDIA: &str =
        "/api/relay-v2/message-attachments/product-media";
    pub(crate) const OBSERVABLE_CLIENT_METRICS: &str = "/api/observable/client-metrics";
    pub(crate) const AGENT_RUN_TURN_TIMING: &str = "/api/agent-runs/turn-timing";
    pub const MIGRATIONS_SLACK: &str = "/api/migrations/slack";
    pub const SLACK_OAUTH_START: &str = "/api/migrations/slack/oauth/start";
    pub const SLACK_OAUTH_TOKEN: &str = "/api/migrations/slack/oauth/token";
    pub const MIGRATIONS_NOTION_PREPARE: &str = "/api/migrations/notion/prepare";
    pub const MIGRATIONS_NOTION_DISCOVER: &str = "/api/migrations/notion/discover";
    pub const MIGRATIONS_NOTION_SYNC_PAGES: &str = "/api/migrations/notion/sync-pages";
    pub const MIGRATIONS_NOTION_IMPORT_BATCH: &str = "/api/migrations/notion/import-batch";
    pub const MIGRATIONS_NOTION_MEDIA: &str = "/api/migrations/notion/media";
    pub const CROSS_SPACE_READ_REQUESTS: &str = "/api/cross-space-read/requests";
}

/// Deterministic UUIDv5-shaped xMatrix page ID for `(space_id, source_key)`, matching
/// `@xmatrix/protocol`'s `notionMigratedPageId` byte-for-byte.
pub fn notion_migrated_page_id(space_id: &str, source_key: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(format!("xmatrix-notion-migration:{space_id}:{source_key}").as_bytes());
    let mut digest = [0u8; 16];
    digest.copy_from_slice(&hasher.finalize()[..16]);
    digest[6] = (digest[6] & 0x0f) | 0x50;
    digest[8] = (digest[8] & 0x3f) | 0x80;
    uuid::Uuid::from_bytes(digest).to_string()
}

/// A machine owner's harness environment: its launch and confirmed access.
pub const AGENT_ENVIRONMENT_QUERY_ROUTE: &str = "/api/agent-environments/query";
pub const AGENT_ENVIRONMENT_COMMAND_ROUTE: &str = "/api/agent-environments/commands";

/// A Space's Agents: its registration catalog, one registration's details, and
/// the commands that change them.
pub fn space_agent_registrations_route(space_id: &str) -> String {
    format!(
        "/api/spaces/{}/agent-registrations",
        urlencoding::encode(space_id)
    )
}

pub fn space_agent_registration_query_route(space_id: &str) -> String {
    format!("{}/query", space_agent_registrations_route(space_id))
}

pub fn space_agent_registration_command_route(space_id: &str) -> String {
    format!("{}/commands", space_agent_registrations_route(space_id))
}

/// What the Space says each harness is for; routing reads it.
pub fn space_harness_profile_command_route(space_id: &str) -> String {
    format!("{}/profiles", space_agent_registrations_route(space_id))
}

/// Cross-Space read grants (docs/cross-space-read-grants.md), addressed by the
/// target Space that holds them.
pub fn cross_space_read_grant_route(space_id: &str, grant_id: &str) -> String {
    format!(
        "/api/spaces/{}/cross-space-read-grants/{}",
        urlencoding::encode(space_id),
        urlencoding::encode(grant_id)
    )
}

pub fn cross_space_read_grant_decision_route(space_id: &str, grant_id: &str) -> String {
    format!(
        "{}/decision",
        cross_space_read_grant_route(space_id, grant_id)
    )
}

/// The pages a conversation is linked to, whole, for the Run's mirror.
pub fn channel_pages_route(channel_id: &str) -> String {
    format!("/api/channels/{}/pages", urlencoding::encode(channel_id))
}

pub fn space_secrets_route(space_id: &str) -> String {
    format!("/api/spaces/{}/secrets", urlencoding::encode(space_id))
}

pub fn space_secret_route(space_id: &str, secret_ref: &str) -> String {
    format!(
        "{}/{}",
        space_secrets_route(space_id),
        urlencoding::encode(secret_ref)
    )
}

// memory-fabric: per-channel annotations
pub fn channel_annotations_route(channel_id: &str) -> String {
    format!(
        "/api/channels/{}/annotations",
        urlencoding::encode(channel_id)
    )
}

pub fn channel_annotation_route(channel_id: &str, annotation_id: &str) -> String {
    format!(
        "/api/channels/{}/annotations/{}",
        urlencoding::encode(channel_id),
        urlencoding::encode(annotation_id)
    )
}

pub fn channel_worktree_route(channel_id: &str) -> String {
    format!("/api/channels/{}/worktree", urlencoding::encode(channel_id))
}

/// Hub-owned client compatibility policy. Mirrors
/// `packages/protocol/src/client-compatibility.ts`; the values behind it stay
/// on the Hub so an upgrade hint never has to be hard-coded into a release.
pub const CLIENT_COMPATIBILITY_PATH: &str = "/api/client-compatibility";

// ── Auth ──────────────────────────────────────────────────────────────────────

wire_struct! {
    pub struct AuthUser {
        pub id: String,
        pub email: String,
        pub name?: String,
    }

    pub struct AuthResponse {
        pub token: String,
        pub refresh_token?: String,
        pub user: AuthUser,
        pub hub_url: String,
        pub relay_url: String,
    }
}

// ── Serialized Models ────────────────────────────────────────────────────────

wire_struct! {
    pub struct SerializedAgent {
        pub id: String,
        pub instance_id?: String,
        pub user_id: String,
        pub name: String,
        #[serde(rename = "type")]
        pub agent_type: String,
        pub lifetime?: String,
        pub email: String,
        pub metadata: serde_json::Value,
        pub connected_at: String,
        pub last_seen_at: String,
        pub status: String,
        pub avatar_url?: String,
        pub runtime_state?: AgentRuntimeState,
        pub model?: String,
        pub usage?: LlmUsage,
        pub instances?: Vec<SerializedAgentInstance>,
    }

    pub struct SerializedAgentInstance {
        pub id: String,
        pub channel_instance_id?: String,
        pub label: String,
        pub client_version?: String,
        pub connected_at: String,
        pub last_seen_at: String,
        pub status: String,
        pub rest?: String,
        pub machine_id?: String,
        pub host_id?: String,
        pub host_name?: String,
        pub cwd?: String,
        pub workspace?: WorkspaceRef,
        pub workspace_name?: String,
        pub git_branch?: String,
        pub runtime_state?: AgentRuntimeState,
        pub capabilities?: Vec<String>,
        pub goal?: AgentGoalStatus,
        pub model?: String,
        pub models?: Vec<AgentModelInfo>,
        pub effort?: String,
        pub commands?: Vec<AgentInstanceCommand>,
        pub parameters?: Vec<HarnessParameter>,
        pub status_chips?: Vec<AgentStatusChip>,
        pub usage?: LlmUsage,
    }

    #[derive(PartialEq, Eq)]
    pub struct HarnessParameter {
        pub id: String,
        pub label: String,
        pub options: Vec<String>,
        pub kind?: HarnessParameterKind,
        pub description?: String,
        pub category?: String,
        pub choices?: Vec<HarnessParameterChoice>,
        pub notice?: String,
        pub alias_of?: String,
        pub current_value?: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct HarnessParameterChoice {
        pub value: String,
        pub label?: String,
        pub description?: String,
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum HarnessParameterKind {
    Boolean,
    Enum,
}

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct AgentInstanceCommand {
        pub token: String,
        pub label: String,
        pub description?: String,
        pub mode?: String,
        pub argument_source?: String,
        pub freeform?: bool,
    }

    /// One tag the runtime declares about itself. Clients render what they are
    /// given; time-varying facts travel as numbers (`percent`, `reset_at`) so the
    /// client can format them fresh instead of showing a stale rendered string.
    #[derive(Default, PartialEq)]
    pub struct AgentStatusChip {
        pub id: String,
        pub label: String,
        /// Display value. Meter-only tags (quota windows, context) omit it.
        pub value?: String,
        pub source?: String,
        /// 0-100 fill for meter tags.
        pub percent?: f64,
        /// Instant this window resets; the client formats it relative to now.
        pub reset_at?: String,
    }

    #[derive(Default)]
    pub struct AgentGoalStatus {
        pub active?: bool,
        pub objective?: String,
        pub status?: String,
        pub updated_at?: String,
        pub reason?: String,
        pub next_action?: String,
        pub tokens_used?: u64,
        pub time_used_seconds?: u64,
        pub iteration_count?: u64,
        pub context_used?: u64,
        pub tool_call_count?: u64,
    }

    #[derive(PartialEq, Eq)]
    pub struct AgentModelReasoningEffort {
        pub reasoning_effort: String,
        pub description?: String,
    }

    #[derive(Default, PartialEq, Eq)]
    pub struct AgentModelInfo {
        pub id: String,
        pub model: String,
        pub display_name?: String,
        pub description?: String,
        pub hidden?: bool,
        pub is_default?: bool,
        pub default_reasoning_effort?: String,
        pub supported_reasoning_efforts?: Vec<AgentModelReasoningEffort>,
        pub input_modalities?: Vec<String>,
        pub supports_personality?: bool,
        pub upgrade?: String,
        /// The `scope`s of the provider's scoped quota windows that constrain this
        /// model (Claude's model family, `"Fable"`; Cursor's pool, `"Auto"` or
        /// `"API"`). Kept apart from the names a person selects a model by.
        pub quota_scopes?: Vec<String>,
    }

    #[derive(Default, PartialEq, Eq)]
    pub struct AgentRuntimeState {
        pub status: String,
        pub source?: String,
        pub active_channel_id?: String,
        pub active_message_id?: String,
        pub active_thread_id?: String,
        pub active_turn_id?: String,
        pub started_at_millis?: u64,
        pub updated_at_millis?: u64,
        pub execution?: AgentRuntimeExecutionEvidence,
        pub recent_executions?[]: AgentRuntimeExecutionEvidence,
        pub waiting?: AgentRuntimeWaiting,
        pub issue?: AgentRuntimeIssue,
        pub notice?: AgentRuntimeNotice,
    }

    /// A host-reported execution symptom shared by every harness. Raw diagnostics
    /// remain in the host trace instead of being copied into public presence.
    #[derive(PartialEq, Eq)]
    pub struct AgentRuntimeIssue {
        pub kind: AgentRuntimeIssueKind,
        pub since_millis: u64,
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AgentRuntimeIssueKind {
    Retrying,
    Failed,
    Stalled,
}

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct AgentRuntimeNotice {
        pub severity: String,
        pub since_millis: u64,
    }

    /// What an Instance with work in hand is waiting on while its model produces
    /// nothing (docs/design/agent-status.md). `kind` is `tool` (a tool call has run
    /// past the threshold without returning) or `background` (the turn ended with
    /// background tasks still running). `label` is what the harness says about the
    /// call (its description, else its command, URL, query or tool name) or the
    /// task count; `details` are the command under a described call, or each
    /// background task's description.
    #[derive(PartialEq, Eq)]
    pub struct AgentRuntimeWaiting {
        pub kind: String,
        pub label?: String,
        /// For background tasks, how many are still running; clients word it.
        pub count?: u32,
        pub details?[]: String,
        pub since_millis: u64,
    }

    #[derive(PartialEq, Eq)]
    pub struct AgentRuntimeMessageSource {
        pub channel_id: String,
        pub message_id: String,
        pub sequence: u64,
        pub entity_version: u64,
        pub body_hash: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct AgentRuntimeExecutionEvidence {
        pub execution_id: String,
        pub revision: u64,
        pub source_count: u32,
        pub sources: Vec<AgentRuntimeMessageSource>,
        pub state: String,
        pub input_disposition?: String,
        pub started_at_millis: u64,
        pub updated_at_millis: u64,
        pub finished_at_millis?: u64,
    }

    #[derive(Default, PartialEq, Eq)]
    pub struct AgentRuntimeExecutionSnapshot {
        pub execution?: AgentRuntimeExecutionEvidence,
        pub recent_executions?[]: AgentRuntimeExecutionEvidence,
    }
}

/// Optional observation data must not break older lifecycle/status readers.
pub fn deserialize_optional_execution_snapshot<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Option<AgentRuntimeExecutionSnapshot>, D::Error> {
    let value = serde_json::Value::deserialize(deserializer)?;
    Ok(serde_json::from_value(value).ok())
}

wire_struct! {
    pub struct WorkspaceRef {
        pub machine_id: String,
        pub canonical_cwd: String,
    }

    /// Shared registered/spawn location fields. Wire keys remain flattened; each
    /// containing record retains its own defaults for runtime and channel arrays.
    pub struct WorkspaceLocation {
        pub owner_user_id: String,
        pub machine_id: String,
        pub hostname?: String,
        pub canonical_cwd: String,
        pub display_name: String,
        pub repo_root?: String,
        pub git_remote?: String,
        pub git_branch?: String,
    }

    pub struct SerializedWorkspace {
        #[serde(flatten)]
        pub location: WorkspaceLocation,
        pub runtimes_seen: Vec<String>,
        pub bound_channel_ids: Vec<String>,
        pub visibility: String,
        pub created_at: String,
        pub updated_at: String,
        pub last_seen_at: String,
        pub metadata?: serde_json::Value,
    }

    /// Daemon spawn location. Registered directories use machine_id +
    /// canonical_cwd as their natural identity; managed_key names a daemon-local
    /// managed directory. No opaque workspace id crosses the spawn boundary.
    pub struct DaemonSpawnWorkspace {
        pub managed_key?: String,
        #[serde(flatten)]
        pub location: WorkspaceLocation,
        pub runtimes_seen~: Vec<String>,
        pub bound_channel_ids~: Vec<String>,
        pub visibility: String,
        pub created_at: String,
        pub updated_at: String,
        pub last_seen_at: String,
        pub metadata?: serde_json::Value,
    }

    pub struct MessageSender {
        pub identity_id?: String,
        /// Serialized sender role: `user`, `agent`, or `app`.
        pub kind: String,
        pub label: String,
        pub user_id~: String,
        pub email~: String,
        pub agent_name?: String,
        pub instance_id?: String,
        pub instance_label?: String,
        /// The Channel an Agent Run belongs to, set only when it wrote outside it
        /// (a cross-Channel link). `label` and `instance_label` are ordinals there.
        pub origin_channel_id?: String,
        pub goal?: AgentGoalStatus,
        pub model?: String,
        pub workspace?: WorkspaceRef,
        pub workspace_name?: String,
        pub avatar_url?: String,
    }
}

/// Where a relayed reply to a cross-Channel link was written. The Hub relays
/// the reply into the link's Channel under the link owner's authority and
/// records the answered Channel and message in metadata; an Agent answers back
/// there with `--reply-to` the source message.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CrossChannelReplySource {
    pub channel_id: String,
    pub message_id: Option<String>,
    /// `user` or `agent`: who answered, since the relay's own author is the
    /// link owner.
    pub replier_kind: Option<String>,
    /// The exact Instance that wrote the reply, when an Agent answered.
    pub replier_instance_id: Option<String>,
}

/// The page a person was looking at in Chrome when they wrote the message in
/// the xMatrix extension's side panel (`browserPage` metadata, protocol
/// browser-page.ts): its title, possibly empty, and its web address.
pub fn browser_page(metadata: Option<&serde_json::Value>) -> Option<(String, String)> {
    let page = metadata?.get("browserPage")?;
    let href = page.get("href")?.as_str()?.trim();
    let lower = href.to_ascii_lowercase();
    if href.len() > 2_000 || !(lower.starts_with("https://") || lower.starts_with("http://")) {
        return None;
    }
    let title = page
        .get("title")
        .and_then(|value| value.as_str())
        .map(|value| value.split_whitespace().collect::<Vec<_>>().join(" "))
        .unwrap_or_default();
    Some((title.chars().take(300).collect(), href.to_string()))
}

pub fn cross_channel_reply_source(
    metadata: Option<&serde_json::Value>,
) -> Option<CrossChannelReplySource> {
    let metadata = metadata?;
    if metadata.get("xmatrixProvenance")?.as_str()? != "cross_channel_reply" {
        return None;
    }
    let relayed = metadata.get("crossChannelReply")?;
    let text = |key: &str| {
        relayed
            .get(key)
            .and_then(|value| value.as_str())
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string)
    };
    let replier_kind = text("replierKind").filter(|kind| kind == "user" || kind == "agent");
    let replier_instance_id =
        text("replierInstanceId").filter(|_| replier_kind.as_deref() == Some("agent"));
    Some(CrossChannelReplySource {
        channel_id: text("sourceChannelId")?,
        message_id: text("sourceMessageId"),
        replier_kind,
        replier_instance_id,
    })
}

impl CrossChannelReplySource {
    /// The header suffix naming where the reply was written and how to answer.
    pub fn header_context(&self) -> String {
        match &self.message_id {
            Some(message_id) => format!(
                " replying in Channel {channel} to a cross-Channel request from this Channel (answer there in Channel {channel}, replying to messageId={message_id})",
                channel = self.channel_id
            ),
            None => format!(
                " replying in Channel {} to a cross-Channel request from this Channel",
                self.channel_id
            ),
        }
    }
}

wire_struct! {
    /// Hub-written Channel instruction. The message body is the only retry input;
    /// provider thread/turn identifiers remain private in the failure report.
    pub struct ChannelTurnRetry {
        pub version: u8,
        pub state: String,
        pub request_id: String,
        pub operation_id: String,
        pub attempt_token: String,
        pub instance_id: String,
        pub expires_at: u64,
    }
}

/// The metadata of an unedited Hub-written Channel instruction, whose body is
/// the input it carries.
fn hub_instruction_metadata(message: &ChannelMessage) -> Option<&serde_json::Value> {
    let metadata = message.metadata.as_ref()?;
    (message.from.kind == "system"
        && metadata["xmatrixProvenance"] == "system_fact"
        && metadata["xmatrixSystemNotice"] == true
        && (message.sequence.is_some_and(|sequence| sequence > 0)
            || (message.sequence.is_none() && is_inbox_instruction(&message.message_id)))
        && !message.body.is_empty()
        && message.body.len() <= 2_000
        && message.edited_at.is_none()
        && message.recalled_at.is_none()
        && message.deleted_at.is_none())
    .then_some(metadata)
}

fn instruction_instance_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 300
        && !id
            .bytes()
            .any(|byte| byte.is_ascii_whitespace() || byte.is_ascii_control())
}

fn instruction_token(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 160
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
}

fn hub_instruction_payload<T: serde::de::DeserializeOwned>(
    message: &ChannelMessage,
    key: &str,
    valid: impl FnOnce(&T) -> bool,
) -> Option<T> {
    let payload: T =
        serde_json::from_value(hub_instruction_metadata(message)?[key].clone()).ok()?;
    valid(&payload).then_some(payload)
}

pub fn channel_turn_retry(message: &ChannelMessage) -> Option<ChannelTurnRetry> {
    hub_instruction_payload(message, "xmatrixTurnRetry", |retry: &ChannelTurnRetry| {
        retry.version == 1
            && retry.state == "issued"
            && instruction_instance_id(&retry.instance_id)
            && [&retry.request_id, &retry.operation_id, &retry.attempt_token]
                .iter()
                .all(|id| instruction_token(id))
    })
}

wire_struct! {
    /// Hub-written instruction that the Agent in this conversation co-write a page
    /// live (docs/design/pages-live-document.md §4.2): join the page's live session
    /// as its co-writer while `active`, and leave it once not. It names no
    /// Instance: the conversation is the co-writing, so its Agent answers it.
    #[derive(PartialEq, Eq)]
    pub struct ChannelPageCoWrite {
        pub version: u8,
        pub space_id: String,
        pub page_id: String,
        pub active: bool,
    }
}

pub fn channel_page_co_write(message: &ChannelMessage) -> Option<ChannelPageCoWrite> {
    hub_instruction_payload(
        message,
        "xmatrixPageCoWrite",
        |co_write: &ChannelPageCoWrite| {
            co_write.version == 1
                && instruction_token(&co_write.space_id)
                && instruction_token(&co_write.page_id)
        },
    )
}

wire_struct! {
    /// Hub-written instruction that one Instance continue the turn a live switch
    /// cancelled. The body is the continuation input; only the named Instance,
    /// still waiting on one of the named switches, runs it.
    pub struct ChannelSwitchContinuation {
        pub version: u8,
        pub instance_id: String,
        pub request_ids: Vec<String>,
    }
}

pub fn channel_switch_continuation(message: &ChannelMessage) -> Option<ChannelSwitchContinuation> {
    hub_instruction_payload(
        message,
        "xmatrixSwitchContinuation",
        |c: &ChannelSwitchContinuation| {
            c.version == 1 && switch_continuation_names_valid(&c.instance_id, &c.request_ids)
        },
    )
}

/// Whether a switch continuation names one Instance and 1 to 16 switches in
/// the shape the Hub writes them, whether it came as Channel metadata or as an
/// `agent_switch_continuation` frame.
pub fn switch_continuation_names_valid(instance_id: &str, request_ids: &[String]) -> bool {
    instruction_instance_id(instance_id)
        && !request_ids.is_empty()
        && request_ids.len() <= 16
        && request_ids.iter().all(|id| instruction_token(id))
}

wire_struct! {
    pub struct ChannelMessage {
        pub message_id: String,
        pub channel_id: String,
        pub sequence?: u64,
        /// Effective Base-62 fractional sort key for document-order reads (`order=position`),
        /// compared bytewise (`COLLATE "C"`), with `message_id` breaking ties.
        pub position?: String,
        /// Structural parent block id set by `under:<messageId>` (or inherited by `after:<childId>`).
        /// Capped at one nesting level; independent of `reply_to_message_id`, which records
        /// conversational provenance rather than document hierarchy.
        pub parent_message_id?: String,
        /// Write-time anchor block id specified when this block was inserted via `after:<messageId>`.
        /// Recorded once at write time and never updated if later blocks are inserted between the
        /// anchor and this block — do not treat it as the live immediate predecessor.
        pub after_message_id?: String,
        pub entity_version?: u64,
        pub body_hash?: String,
        pub from: MessageSender,
        pub body: String,
        pub reply_to_message_id?: String,
        pub reply_to?: ChannelReplyContext,
        pub attachments?: Vec<ChannelAttachment>,
        pub app_mentions?: Vec<ChannelAppMention>,
        pub metadata?: serde_json::Value,
        pub mention_read_statuses?: Vec<ChannelMentionReadStatus>,
        pub reactions?: Vec<ChannelReaction>,
        pub edited_at?: String,
        pub edited_by?: MessageSender,
        pub previous_body?: String,
        pub moved_at?: String,
        pub moved_by?: MessageSender,
        pub recalled_at?: String,
        /// A permanent-deletion tombstone, without payload or task-source evidence.
        pub deleted_at?: String,
        pub recalled_by?: MessageSender,
        /// What the Hub recorded this message's commands came to (`/model`,
        /// `/effort`, stop notes). Kept as the Hub wrote it: a reader prints it.
        pub command_result?: serde_json::Value,
        pub sent_at: String,
    }
}

/// Inline `[after=<id>]` / `[under=<id>]` tags shown on mid-channel inserted blocks.
pub fn block_placement_tags(message: &ChannelMessage) -> String {
    let mut tags = String::new();
    if let Some(id) = message.after_message_id.as_deref() {
        tags.push_str(&format!(" [after={id}]"));
    }
    if let Some(id) = message.parent_message_id.as_deref() {
        tags.push_str(&format!(" [under={id}]"));
    }
    tags
}

/// Whether the message's latest non-tombstone mutation was a block move (rather than a body edit).
pub fn latest_mutation_is_move(message: &ChannelMessage) -> bool {
    match (message.moved_at.as_deref(), message.edited_at.as_deref()) {
        (Some(_), None) => true,
        (Some(moved), Some(edited)) => moved >= edited,
        _ => false,
    }
}

/// Metadata provenance of an activity entry (docs/design/conversation-activity.md).
pub(crate) const CHANNEL_ACTIVITY_PROVENANCE: &str = "activity";

/// Maximum steps stored in one committed work activity entry.
pub const WORK_ACTIVITY_MAX_STEPS: usize = 50;

/// Maximum sanitized diff characters stored on one committed work step.
pub const WORK_STEP_DIFF_MAX_CHARS: usize = 4_000;

/// Maximum total sanitized diff characters across all steps in one work entry.
pub const WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS: usize = 24_000;

wire_struct! {
    /// One sanitized tool step recorded in a committed work activity entry.
    #[derive(PartialEq, Eq)]
    pub struct WorkActivityStep {
        pub tool: String,
        pub detail?: String,
        pub diff?: String,
        pub at: String,
    }
}

wire_enum! {
    /// A fact a Run's runtime observed about its own work, reported with
    /// `channel_activity` and kept in the timeline as a compact entry.
    #[derive(PartialEq, Eq)]
    pub enum ChannelActivity (tag = "kind") {
        PullRequest {
            url: String,
            repository?: String,
            number?: u64,
        },
        Work {
            started_at: String,
            ended_at: String,
            steps: Vec<WorkActivityStep>,
            in_progress?: bool,
            evaluation_id?: String,
            turn_id?: String,
            subject_block_id?: String,
        },
    }
}

/// The activity an activity entry carries, from its metadata.
pub(crate) fn channel_activity_of(metadata: Option<&serde_json::Value>) -> Option<ChannelActivity> {
    let metadata = metadata?;
    if !is_channel_activity(Some(metadata)) {
        return None;
    }
    serde_json::from_value(metadata.get("xmatrixActivity")?.clone()).ok()
}

fn is_channel_activity(metadata: Option<&serde_json::Value>) -> bool {
    metadata
        .and_then(|metadata| metadata.get("xmatrixProvenance"))
        .and_then(serde_json::Value::as_str)
        == Some(CHANNEL_ACTIVITY_PROVENANCE)
}

fn activity_kind(metadata: Option<&serde_json::Value>) -> Option<&str> {
    if !is_channel_activity(metadata) {
        return None;
    }
    metadata?.get("xmatrixActivity")?.get("kind")?.as_str()
}

/// Whether a message is a committed runtime work summary (`kind: "work"`).
pub fn is_work_activity(metadata: Option<&serde_json::Value>) -> bool {
    activity_kind(metadata) == Some("work")
}

/// A runtime plan entry stored before plans were retired.
fn is_retired_plan(metadata: Option<&serde_json::Value>) -> bool {
    activity_kind(metadata) == Some("plan")
}

/// How history prints an entry nobody needs to read in full
/// (docs/design/conversation-activity.md §4.3): an activity entry as its line.
/// Order and the message id stay on the entry, so it can still be quoted or
/// replied to.
pub fn folded_history_line(message: &ChannelMessage) -> Option<String> {
    if message.recalled_at.is_some() {
        return None;
    }
    if let Some(activity) = channel_activity_of(message.metadata.as_ref()) {
        return Some(format!("▸ {}", channel_activity_line(&activity)));
    }
    // A retired runtime plan entry still folds, as the line the Hub stored.
    is_retired_plan(message.metadata.as_ref()).then(|| {
        format!(
            "▸ {}",
            message
                .body
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
        )
    })
}

/// One plain line for an activity entry, the same glyphs the web shows.
pub(crate) fn channel_activity_line(activity: &ChannelActivity) -> String {
    match activity {
        ChannelActivity::PullRequest {
            url,
            repository,
            number,
        } => match (repository, number) {
            (Some(repository), Some(number)) => {
                format!("↗ Opened pull request {repository}#{number}")
            }
            _ => format!("↗ Opened pull request {url}"),
        },
        ChannelActivity::Work {
            started_at,
            ended_at,
            steps,
            ..
        } => {
            let duration = format_work_duration(started_at, ended_at);
            match steps.len() {
                0 => format!("Worked for {duration}"),
                1 => format!("Worked for {duration} · 1 action"),
                count => format!("Worked for {duration} · {count} actions"),
            }
        }
    }
}

fn format_work_duration(started_at: &str, ended_at: &str) -> String {
    let format = &time::format_description::well_known::Rfc3339;
    let elapsed_secs = time::OffsetDateTime::parse(started_at, format)
        .ok()
        .zip(time::OffsetDateTime::parse(ended_at, format).ok())
        .map(|(start, end)| (end - start).whole_milliseconds().max(0))
        .map_or(1, |ms| ((ms + 500) / 1000).max(1));
    if elapsed_secs < 60 {
        return format!("{elapsed_secs}s");
    }
    let minutes = elapsed_secs / 60;
    let seconds = elapsed_secs % 60;
    if seconds == 0 {
        format!("{minutes}m")
    } else {
        format!("{minutes}m {seconds}s")
    }
}

wire_struct! {
    pub struct ChannelAppMention {
        pub token: String,
        pub app_id: String,
        pub app_name: String,
        pub status: String,
        pub action_id?: String,
        pub action_label?: String,
    }

    pub struct ChannelMentionReadStatus {
        pub target_id: String,
        pub target_kind: String,
        pub label: String,
        pub status: String,
        pub read_at?: String,
        pub read_sequence?: u64,
    }

    pub struct ChannelReactionActor {
        pub identity_id: String,
        pub label: String,
    }

    pub struct ChannelReaction {
        pub emoji: String,
        pub reactors: Vec<ChannelReactionActor>,
    }

    pub struct ChannelReplyContext {
        pub message_id: String,
        pub from: MessageSender,
        pub body_preview: String,
        pub sent_at: String,
        pub recalled_at?: String,
    }

    pub struct ChannelAttachment {
        pub id: String,
        pub kind: String,
        pub name: String,
        pub mime_type: String,
        pub size: u64,
        pub channel_id?: String,
        pub message_id?: String,
        pub data_url~: String,
        pub url?: String,
    }

    pub struct DispatchRecipient {
        pub id: String,
        pub name: String,
        pub online: bool,
    }

    pub struct SpaceMember {
        pub user_id: String,
        pub email?: String,
        pub name?: String,
        pub role: String,
        pub joined_at: String,
    }

    pub struct SerializedSpace {
        pub id: String,
        pub name: String,
        pub owner_id: String,
        pub members: Vec<SpaceMember>,
        pub metadata?: serde_json::Value,
        pub created_at: String,
        pub updated_at: String,
    }

    pub struct SerializedChannel {
        pub id: String,
        pub space_id?: String,
        pub name?: String,
        pub topic?: String,
        pub summary?: String,
        /// Who wrote `summary`, when, and how far into the conversation it reaches.
        pub summary_source?: ChannelSummarySource,
        pub mode: String,
        pub message_count?: u64,
        pub member_presence?: HashMap<String, ChannelMemberPresence>,
        pub metadata?: serde_json::Value,
        pub created_by: String,
        pub created_by_agent?: SerializedChannelCreatorAgent,
        pub created_at: String,
        pub updated_at~: String,
    }

    pub struct ChannelSummarySource {
        pub author: ChannelSummaryAuthor,
        pub generated_at: String,
        pub through_sequence?: u64,
    }

    pub struct ChannelSummaryAuthor {
        pub kind: String,
        /// Only `run` authors carry one. Since the Hub writes summaries as a text
        /// task (`kind: "task"`), the author has no Run; requiring this field made
        /// every channel-list read fail once any listed channel had such a summary.
        pub run_id?: String,
        pub agent_name: String,
    }

    pub struct SerializedChannelCreatorAgent {
        pub identity_id: String,
        pub agent_name: String,
        pub user_id: String,
        pub email: String,
        pub instance_id?: String,
    }
}

// memory-fabric: annotation types
// Generic "target × namespace × opaque payload" record on a channel.
// Hub never parses payload.

wire_struct! {
    pub struct AnnotationTarget {
        pub kind: String, // "channel" | "message" | "message_range"
        pub message_id?: String,
        pub start_sequence?: i64,
        pub end_sequence?: i64,
    }

    pub struct SerializedAnnotation {
        pub id: String,
        /// Absent on the PostgreSQL authority, which answers for one Channel.
        pub channel_id~: String,
        pub namespace: String,
        pub target: AnnotationTarget,
        pub payload: serde_json::Value,
        #[serde(alias = "authorUserId", default)]
        pub author: String,
        pub author_label?: String,
        pub created_at: String,
    }
    pub struct CreateAnnotationRequest {
        pub namespace: String,
        pub target: AnnotationTarget,
        pub payload: serde_json::Value,
    }

    pub struct AnnotationEnvelope {
        pub annotation: SerializedAnnotation,
    }

    pub struct ListAnnotationsResponse {
        pub annotations: Vec<SerializedAnnotation>,
    }
}

wire_struct! {
    pub struct ChannelMemberPresence {
        pub kind: String,
        pub status?: String,
        pub focused?: bool,
        pub label?: String,
        pub email?: String,
        pub avatar_url?: String,
        pub last_seen_at?: String,
        pub activity?: String,
        pub files?: Vec<String>,
        pub intent?: String,
        pub runtime_state?: AgentRuntimeState,
        pub usage?: LlmUsage,
        pub instances?: Vec<SerializedAgentInstance>,
    }

    pub struct AgentLifecycleSnapshot {
        pub presence?: String,
        pub run?: String,
        pub process?: String,
    }
}

// ── Client → Hub Messages ────────────────────────────────────────────────────

/// Coarse OS family sent in `agent_instance_connect.runtime.platform`
/// (`macos | windows | linux`). Never includes hostname, OS patch version,
/// username, or hardware identifiers.
pub fn coarse_client_platform() -> Option<String> {
    match std::env::consts::OS {
        "macos" => Some("macos".into()),
        "windows" => Some("windows".into()),
        "linux" | "freebsd" | "openbsd" => Some("linux".into()),
        _ => None,
    }
}

/// Coarse release track (`stable | beta | dev`) derived from canonical semver.
pub fn infer_release_channel(version: &str) -> Option<String> {
    let trimmed = version.trim();
    if trimmed.is_empty() {
        return None;
    }
    let without_build = trimmed.split('+').next().unwrap_or(trimmed);
    let mut parts = without_build.splitn(2, '-');
    let core = parts.next().unwrap_or("");
    let prerelease = parts.next();
    if core == "0.0.0" {
        return Some("dev".into());
    }
    let core_nums: Vec<&str> = core.split('.').collect();
    if core_nums.len() != 3
        || core_nums
            .iter()
            .any(|p| p.is_empty() || !p.bytes().all(|b| b.is_ascii_digit()))
    {
        return None;
    }
    match prerelease {
        None => Some("stable".into()),
        Some(tag) => {
            let first = tag.split('.').next().unwrap_or("").to_ascii_lowercase();
            if first == "beta"
                || first.starts_with("beta")
                || first == "rc"
                || first.starts_with("rc")
            {
                Some("beta".into())
            } else {
                Some("dev".into())
            }
        }
    }
}

wire_struct! {
    pub(crate) struct AgentInstanceRuntimeIdentity {
        pub kind: String,
        pub client_version?: String,
        pub release_channel?: String,
        pub platform?: String,
        pub protocol_version: u32,
        pub capabilities?: Vec<String>,
    }
}

/// Advertised in `agent_instance_connected.hubCapabilities` when the Hub honors
/// `agent_instance_connect.joinChannel` in the same round trip as connect.
pub const AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY: &str = "connect_join_channel_v1";
/// Advertised in `agent_instance_connected.hubCapabilities` when the Hub catches
/// up in-place edited blocks (`sequence <= afterSequence`) on `join_channel` and
/// `replay_channel_history` using snapshot revision/timestamp/version watermarks.
pub const AGENT_JOIN_EDIT_CATCHUP_CAPABILITY: &str = "join_edit_catchup_v1";
/// Hub serves blockless continuous Channel document read/patch/cursor routes.
pub const HUB_CAPABILITY_CHANNEL_DOCUMENT_V1: &str = "channel_document_v1";
/// Hub supports character-exact `working_presence` spans (`charOffset`/`charEnd`).
pub const HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1: &str = "working_presence_char_span_v1";

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct EditCatchupCursor {
        pub edited_at: String,
        pub sequence: u64,
    }

    #[derive(Default, PartialEq, Eq)]
    pub struct AgentInstanceJoinEditWatermark {
        pub after_content_revision?: u64,
        pub edited_after?: String,
        pub snapshot_from_sequence?: u64,
        pub edited_versions?: std::collections::BTreeMap<String, u64>,
        pub edit_catchup_cursor?: EditCatchupCursor,
    }
    #[derive(PartialEq, Eq)]
    pub(crate) struct AgentInstanceInlineJoinChannel {
        pub request_id?: String,
        pub channel_id: String,
        pub history_limit: u32,
        pub after_sequence?: u64,
        #[serde(flatten)]
        pub edit_watermark: AgentInstanceJoinEditWatermark,
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AgentInstanceConnectMessage {
    #[serde(rename = "type")]
    pub message_type: &'static str,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub request_id: Option<String>,
    pub token: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub identity_id: Option<String>,
    pub name: String,
    pub runtime: AgentInstanceRuntimeIdentity,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub run_context: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub join_channel: Option<AgentInstanceInlineJoinChannel>,
}

/// The runtime capability that says it reports what its Instance writes as it
/// writes; only then does the Hub send `live_output_wanted`
/// (`AGENT_RUNTIME_LIVE_OUTPUT` in protocol/connections/agent-instance.ts).
pub const AGENT_RUNTIME_LIVE_OUTPUT: &str = "live_output_v1";
/// (`AGENT_RUNTIME_TURN_INTERRUPT` in protocol/connections/agent-instance.ts).
pub const AGENT_RUNTIME_TURN_INTERRUPT: &str = "turn_interrupt_v1";
/// (`AGENT_RUNTIME_QUEUED_CONTROL_SWITCH` in protocol/connections/agent-instance.ts).
pub const AGENT_RUNTIME_QUEUED_CONTROL_SWITCH: &str = "queued_control_switch_v1";
/// Unified single-writer DO block streaming capability (`BLOCK_STREAM_V1_CAPABILITY` in protocol/block-stream.ts).
pub const BLOCK_STREAM_V1_CAPABILITY: &str = "block_stream_v1";
/// Wire schema version for daemon channel-history content authority caching (`wire-contracts.json`).
pub const HISTORY_CONTENT_PROTOCOL_VERSION: u64 = 1;
/// Runtime capability: consumes durable Agent Inbox wakes as typed frames
/// (`AGENT_INBOX_FRAME_CAPABILITY` in protocol/connections/agent-instance.ts).
pub const AGENT_INBOX_FRAME_CAPABILITY: &str = "agent_inbox_frame";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InboxInstructions {
    pub capability: String,
    id_prefix: String,
    kinds: HashMap<String, String>,
}
pub static INBOX_INSTRUCTIONS: std::sync::LazyLock<InboxInstructions> =
    std::sync::LazyLock::new(|| {
        serde_json::from_str(include_str!(
            "../../../../protocol/src/agent-inbox-instructions.json"
        ))
        .expect("embedded Agent Inbox contract")
    });

pub fn is_inbox_instruction(id: &str) -> bool {
    id.starts_with(&INBOX_INSTRUCTIONS.id_prefix)
}

/// Adapt once at socket ingress so retry rendezvous, co-writing, switches
/// and the harness queues consume their existing typed inputs. An inbox id
/// carries no publication evidence and never advances a document cursor.
pub(crate) fn runtime_instruction(
    frame: AgentInstanceServerMessage,
) -> Option<AgentInstanceServerMessage> {
    use AgentInstanceServerMessage::{AgentInboxWake, ChannelMessageReceived};
    let AgentInboxWake {
        channel_id,
        inbox_id,
        wake_kind,
        source_block_id,
        payload,
    } = frame
    else {
        return Some(frame);
    };
    if !is_inbox_instruction(&inbox_id) {
        return Some(AgentInboxWake {
            channel_id,
            inbox_id,
            wake_kind,
            source_block_id,
            payload,
        });
    }
    let mode = INBOX_INSTRUCTIONS.kinds.get(&wake_kind)?;
    let message: ChannelMessage = serde_json::from_value(serde_json::json!({
        "messageId": inbox_id, "channelId": channel_id, "replyToMessageId": source_block_id,
        "from": payload["from"], "metadata": payload["metadata"], "body": payload["body"],
        "sentAt": payload["sentAt"],
    }))
    .ok()?;
    let interrupt = payload["interruptRequested"] == true;
    Some(ChannelMessageReceived {
        prompt: Some(format!(
            "xMatrix {} [{}]: {}",
            message.from.label, wake_kind, message.body
        )),
        message,
        client_message_id: None,
        ack_required: Some(true),
        interrupt_requested: Some(interrupt),
        steer_allowed: Some(interrupt),
        delivery_intent: (mode == "control").then(|| "context".to_string()),
        wake_entity_version: None,
    })
}

/// Maximum characters per `block_stream_delta` chunk (`BLOCK_STREAM_DELTA_MAX_CHARS` in protocol/block-stream.ts).
pub const BLOCK_STREAM_DELTA_MAX_CHARS: usize = 8_000;
/// Maximum UTF-8 bytes per `block_stream_open` / `block_stream_close` body (`BLOCK_STREAM_BODY_MAX_BYTES` in protocol/block-stream.ts).
pub const BLOCK_STREAM_BODY_MAX_BYTES: usize = 64 * 1024;

/// Single-writer DO block stream mode (`BlockStreamMode` in protocol/block-stream.ts).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BlockStreamMode {
    Create,
    Replace,
    Append,
}

wire_struct! {
    /// Optional placement metadata for unpersisted new blocks (`BlockStreamPlacement` in protocol/block-stream.ts).
    #[derive(PartialEq, Eq, Default)]
    pub struct BlockStreamPlacement {
        pub after_message_id?: String,
        pub under_message_id?: String,
        pub reply_to_message_id?: String,
    }
}
/// A frame appends at most this many characters; longer text is split.
pub const LIVE_OUTPUT_APPEND_MAX_CHARS: usize = 4_000;
/// A tool detail carries at most this many sanitized single-line characters.
pub const LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS: usize = 160;
pub const LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS: usize = 4_000;

/// What an Instance is doing at this moment of its turn.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LiveOutputState {
    Thinking,
    Writing,
    Tool,
    Idle,
}

/// Structured wait target carried by `WorkingPresenceInput` when `verb == "waiting"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WorkingPresenceWaitingKind {
    User,
    Agent,
    Ci,
    External,
}

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct WorkingPresenceWaitingOn {
        pub kind: WorkingPresenceWaitingKind,
        pub id?: String,
    }

    /// Unified working-cursor presence payload attached to `LiveOutputFrame`.
    /// Hub binds `actor` from the authenticated Instance session.
    #[derive(PartialEq, Eq)]
    pub struct WorkingPresenceInput {
        pub block_id?: String,
        pub verb: String,
        /// Already-sanitized single-line target/context (never raw command lines or unredacted paths).
        pub object?: String,
        pub waiting_on?: WorkingPresenceWaitingOn,
        pub since?: u64,
    }

    /// What one Instance is writing now. Never stored and never a trace: it
    /// reaches only the people watching the Channel. The connection numbers each
    /// frame it writes (`seq`), so that is not part of what a runtime fills in.
    #[derive(PartialEq, Eq)]
    pub struct LiveOutputFrame {
        pub channel_id: String,
        /// One run of text; a new id starts a new text.
        pub segment_id: String,
        pub state: LiveOutputState,
        /// Text added to the segment since the previous frame.
        pub append?: String,
        /// With `tool`: the tool's name only, never its input or output.
        pub tool_name?: String,
        /// With `tool`: sanitized short target (file path, command summary, search query).
        pub tool_detail?: String,
        /// With `tool`: sanitized unified diff for a file modification.
        pub tool_diff?: String,
        /// Pre-allocated message id for the current work span; committed as a `work` activity entry when the span finishes.
        pub work_message_id?: String,
        /// Channel block/message id this live work anchors to (e.g. a block being edited in place).
        pub anchor_message_id?: String,
        /// Epoch milliseconds when the current live phase (`thinking`, `writing`, or current `tool`) began.
        pub phase_since?: u64,
        /// Unified working-cursor presence (`{ blockId, verb, object, waitingOn, since }`).
        pub working_presence?: WorkingPresenceInput,
        /// The segment is a reply that becomes a Channel message with this id.
        pub reply_message_id?: String,
        pub reply_to_message_id?: String,
        /// Explicit `after:<id>` placement for a streaming reply, matching commit.
        pub reply_after_message_id?: String,
        /// Explicit `under:<id>` placement for a streaming reply, matching commit.
        pub reply_under_message_id?: String,
        /// Existing block id being updated in place (`edit:<id>` or coalesced progress).
        pub edit_message_id?: String,
        /// With `edit_message_id`: `"replace"` or `"append"`.
        pub edit_mode?: String,
        /// The reply was given up and no message will come.
        pub reply_abandoned?: bool,
    }
}

wire_enum! {
    pub enum AgentInstanceClientMessage (tag = "type") {
        Ping {
            request_id?: String,
        },
        RefreshAuth {
            request_id?: String,
            token: String,
        },
        Unregister {
            request_id?: String,
        },
        JoinChannel {
            request_id?: String,
            channel_id: String,
            history_limit: u32,
            after_sequence?: u64,
            #[serde(flatten)]
            edit_watermark: AgentInstanceJoinEditWatermark,
        },
        ReplayChannelHistory {
            request_id?: String,
            channel_id: String,
            history_limit: u32,
            after_sequence?: u64,
            #[serde(flatten)]
            edit_watermark: AgentInstanceJoinEditWatermark,
        },
        LeaveChannel {
            request_id?: String,
            channel_id: String,
        },
        GetChannelHistory {
            request_id?: String,
            channel_id: String,
            limit?: u32,
            before?: String,
            after_sequence?: u64,
        },
        ChannelMessage {
            request_id?: String,
            channel_id: String,
            body: String,
            reply_to_message_id?: String,
            app_mentions?: Vec<ChannelAppMention>,
            metadata?: serde_json::Value,
        },
        /// A fact this Run's runtime observed about its own work. The Hub writes
        /// the entry and delivers it as context, never as work.
        ChannelActivity {
            request_id?: String,
            channel_id: String,
            message_id?: String,
            activity: ChannelActivity,
        },
        ChannelMessageAck {
            message_id: String,
            channel_id: String,
            sequence?: u64,
        },
        /// Acknowledges one durable Agent Inbox runtime wake consumed by this Instance.
        AgentInboxAck {
            request_id?: String,
            channel_id: String,
            inbox_id: String,
        },
        PresenceUpdate {
            request_id?: String,
            status?: String,
            activity?: String,
            files?: Vec<String>,
            intent?: String,
            git_branch?: String,
            capabilities?: Vec<String>,
            runtime_state?: Box<AgentRuntimeState>,
            goal?: Option<AgentGoalStatus>,
            model?: String,
            models?: Vec<AgentModelInfo>,
            effort?: String,
            pending_model?: Option<String>,
            pending_effort?: Option<String>,
            commands?: Vec<AgentInstanceCommand>,
            parameters?: Vec<HarnessParameter>,
            status_chips?: Vec<AgentStatusChip>,
            usage?: Box<LlmUsage>,
        },
        AgentModelSwitchResult {
            request_id: String,
            model?: String,
            error?: String,
            /// The switch cancelled a turn that was running; Hub decides its continuation.
            interrupted_turn?: bool,
            /// The Instance was busy: selection was queued for the next turn boundary.
            queued?: bool,
        },
        AgentEffortSwitchResult {
            request_id: String,
            effort?: String,
            error?: String,
            /// The switch cancelled a turn that was running; Hub decides its continuation.
            interrupted_turn?: bool,
            /// The Instance was busy: selection was queued for the next turn boundary.
            queued?: bool,
        },
        AgentTurnInterruptResult {
            request_id: String,
            outcome: String,
            execution_id?: String,
            error?: String,
        },
        AgentControlSwitchApplied {
            request_id?: String,
            switch_request_id: String,
            kind: String,
            selected: String,
            current?: String,
            error?: String,
        },
        AgentTurnRetry {
            request_id?: String,
            operation_id: String,
            action: String,
            thread_id?: String,
            turn_id?: String,
            safe_to_continue?: bool,
            error_message?: String,
            attempt_token?: String,
        },
        /// What a `/config` or `/fast` control did, as facts; Hub words the notice.
        AgentParameterControlResult {
            request_id?: String,
            channel_id: String,
            /// The control message this answers.
            source_message_id: String,
            parameter?: String,
            /// `query`, `select` or `toggle`.
            action: String,
            /// The parameter's value as the session holds it after the control.
            current?: String,
            /// A retained selection the provider has not confirmed yet.
            pending?: String,
            choices?[]: String,
            /// The provider's own note on the parameter (cooldown, disabled).
            notice?: String,
            /// The original error when the control failed.
            error?: String,
        },
        /// The harness withdrew a question it asked on a card; Hub settles the card.
        HarnessQuestionClosed {
            request_id?: String,
            channel_id: String,
            /// The request id the card was posted with, which names its message.
            card_request_id: String,
            reason?: String,
        },
        AgentLifecycle {
            request_id?: String,
            channel_id?: String,
            agent_id?: String,
            instance_id?: String,
            agent_name?: String,
            layer: String,
            status: String,
            reason?: String,
            detail?: String,
            snapshot?: AgentLifecycleSnapshot,
            /// RFC 3339 time a `usage_limited` provider account resets, when known.
            resets_at?: String,
            /// What a `usage_limited` failure used up: `account`, the `scope` of
            /// one scoped quota window (`"Fable"`), or `unresolved`.
            quota_scope?: String,
            /// Why an `unresolved` quota scope could not be told.
            quota_scope_reason?: String,
            /// The complete provider reading a `usage_limited` scope was told
            /// from, when the read succeeded.
            usage?: Box<LlmUsage>,
            /// Tasks still pending when `background_tasks_interrupted` was observed.
            pending_tasks?: u32,
            ts?: String,
        },
        ClientNetworkSample {
            request_id?: String,
            client_kind: String,
            mode: String,
            network_state: String,
            result: String,
            channel_id: String,
            latency_ms?: u64,
            entry_count?: u64,
            truncated?: bool,
            after_sequence?: u64,
            last_sequence?: u64,
            reconnect_attempt?: u32,
            last_server_activity_age_ms?: u64,
            reason?: String,
        },
        EventPublish {
            request_id?: String,
            channel_id: String,
            event_type: String,
            payload: serde_json::Value,
            event_id?: String,
            timestamp?: String,
        },
        TraceHistoryResult {
            request_id: String,
            instance_id: String,
            availability: String,
            complete: bool,
            events: Vec<crate::agent_trace_store::AgentHostTraceEvent>,
            /// Always serialized (null on the oldest page): its presence tells Hub
            /// this host pages, so a `before` read is never answered with the
            /// newest page by a host that ignored the cursor.
            next_cursor~: Option<String>,
        },
        LiveOutput {
            /// Increases by one per frame written on a connection.
            seq: u64,
            #[serde(flatten)]
            frame: LiveOutputFrame,
        },
        BlockStreamOpen {
            request_id?: String,
            channel_id: String,
            block_id: String,
            mode: BlockStreamMode,
            placement?: BlockStreamPlacement,
            initial_text?: String,
            base_body?: String,
            expected_entity_version?: u64,
        },
        BlockStreamDelta {
            channel_id: String,
            block_id: String,
            seq: u64,
            append: String,
        },
        BlockStreamClose {
            request_id: String,
            channel_id: String,
            block_id: String,
            final_body?: String,
            final_reply_execution_id?: String,
            launch?: bool,
            wait?: bool,
            read_through_sequence?: u64,
            attachments?: serde_json::Value,
            metadata?: serde_json::Value,
        },
        BlockStreamAbort {
            request_id?: String,
            channel_id: String,
            block_id: String,
            reason?: String,
        },
    }
}

/// Usage wire types are owned by the independently publishable
/// `xmatrix-harness` crate; this re-export keeps every `protocol::` path and
/// the serialized shape unchanged.
pub use xmatrix_harness::usage::{
    LlmQuotaAccount, LlmQuotaCredits, LlmQuotaResetCredits, LlmQuotaUsage, LlmUsage,
};

wire_struct! {
    pub struct LlmTraceAgent {
        pub id?: String,
        pub instance_id?: String,
        pub channel_instance_id?: String,
        pub runtime_instance_id?: String,
        pub name?: String,
        #[serde(rename = "type")]
        pub agent_type?: String,
    }

    pub struct LlmTracePayload {
        pub schema_version: u8,
        pub phase: String,
        pub source: String,
        pub agent?: LlmTraceAgent,
        pub model?: String,
        pub usage?: LlmUsage,
        pub payload?: serde_json::Value,
    }
}

// ── Hub → Client Messages ────────────────────────────────────────────────────

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct AgentOperationFailure {
        pub code: String,
        pub diagnostic_id: String,
        pub retryable: bool,
        pub stage: String,
        pub origin_stage?: String,
    }
}

wire_enum! {
    pub enum AgentInstanceServerMessage (tag = "type") {
        Error {
            request_id?: String,
            message: String,
            failure?: AgentOperationFailure,
        },
        AgentInstanceConnected {
            agent: SerializedAgent,
            peers: Vec<SerializedAgent>,
            /// Canonical xMatrix Hub release semver when known.
            hub_version?: String,
            /// Coarse Hub release track (`stable | beta | dev`).
            hub_release_channel?: String,
            /// Client frame types this Hub accepts beyond the original set. A Hub
            /// closes the socket on a type it does not know, so a newer type is
            /// sent only when listed here.
            hub_capabilities?: Vec<String>,
        },
        Presence {
            online: bool,
            agent: SerializedAgent,
        },
        AgentLifecycle {
            channel_id?: String,
            agent_id: String,
            instance_id?: String,
            agent_name: String,
            layer: String,
            status: String,
            reason?: String,
            detail?: String,
            snapshot?: AgentLifecycleSnapshot,
            ts: String,
        },
        Pong {
            request_id?: String,
            ts: String,
        },
        AuthRefreshed {
            request_id?: String,
            ts: String,
        },
        Unregistered {
            request_id?: String,
        },
        ShutdownRequested {
            reason?: String,
        },
        /// Someone watches this Channel for the next `for_ms` milliseconds,
        /// counted from when this frame arrives.
        LiveOutputWanted {
            channel_id: String,
            for_ms: u64,
        },
        TraceHistoryRequested {
            received_order?: bool,
            request_id: String,
            instance_id: String,
            max_events: u32,
            since?: String,
            before?: String,
            max_bytes?: u32,
            /// A `since` read may wait up to this long for a newer event.
            wait_ms?: u32,
        },
        AgentTurnRetryDecision {
            request_id: String,
            operation_id: String,
            action: String,
            thread_id: String,
            turn_id: String,
            attempt_token: String,
            input?: String,
            reason?: String,
        },
        /// The Hub's instruction that one Instance continue the turn a live
        /// switch cancelled, sent to that Instance alone: `prompt` is the input,
        /// and only an Instance still waiting on one of `request_ids` runs it.
        /// Sent only to a runtime advertising `switch_continuation_frame`.
        AgentSwitchContinuation {
            channel_id: String,
            instance_id: String,
            request_ids: Vec<String>,
            prompt: String,
        },
        /// A durable Agent Inbox wake (for example a questionnaire card answer),
        /// delivered to the targeted Instance instead of a Channel message. Sent
        /// only to a runtime advertising `agent_inbox_frame`.
        AgentInboxWake {
            channel_id: String,
            inbox_id: String,
            wake_kind: String,
            source_block_id?: String,
            payload: serde_json::Value,
        },
        AgentModelSwitchRequested {
            request_id: String,
            model: String,
        },
        AgentEffortSwitchRequested {
            request_id: String,
            effort: String,
        },
        AgentTurnInterruptRequested {
            request_id: String,
            channel_id: String,
            reason?: String,
        },
        ChannelJoined {
            request_id?: String,
            channel_id: String,
            agent: SerializedAgent,
            /// Server-authored UTC RFC-3339 timestamp at join, used as a client-clock-independent edit catch-up cursor.
            server_time?: String,
            /// Exact count of edit catch-up frames immediately following this `channel_joined` frame.
            pending_edit_catchup_count?: usize,
            /// Continuation cursor when edit catch-up hit its per-batch page cap with more blocks remaining.
            edit_catchup_cursor?: EditCatchupCursor,
        },
        ChannelLeft {
            request_id?: String,
            channel_id: String,
            agent: SerializedAgent,
        },
        /// One committed message plus transport facts. The message is nested and
        /// carried verbatim, so a delivery cannot describe a different message than
        /// history does; only the fields around it are transport.
        ChannelMessageReceived {
            message: ChannelMessage,
            client_message_id?: String,
            ack_required~: Option<bool>,
            interrupt_requested~: Option<bool>,
            /// With `interrupt_requested`: a runtime that can steer joins this
            /// delivery to its active turn instead of cancelling it. Absent from an
            /// older Hub, whose interrupts stay interrupts.
            steer_allowed?: bool,
            /// Work or orientation. Absent means work: a hub that predates the
            /// field must never have its deliveries silently dropped.
            delivery_intent?: String,
            /// The message as this Instance reads it in a turn, rendered by the
            /// Hub. Absent from an older Hub; the runtime then renders it itself.
            prompt?: String,
            /// For edit catch-up wakes: the highest entityVersion whose edit requested
            /// Agent notification when newer silent edits have since bumped `message.entity_version`.
            wake_entity_version?: u64,
        },
        ChannelHistoryReplay {
            message: ChannelMessage,
            ack_required~: Option<bool>,
            delivery_intent?: String,
            /// As for live delivery: the Hub's rendering of the message for a turn.
            prompt?: String,
            /// Hub's verdict on whether this catch-up cancels the running turn,
            /// decided exactly as for live delivery. Absent from an older Hub.
            interrupt_requested?: bool,
            /// As for live delivery: the interrupt may steer the active turn instead.
            steer_allowed?: bool,
        },
        ChannelMessageUpdated {
            channel_id: String,
            message: ChannelMessage,
        },
        ChannelHistory {
            request_id?: String,
            channel_id: String,
            messages: Vec<ChannelMessage>,
        },
        ChannelMessageDispatched {
            request_id?: String,
            message_id: String,
            channel_id: String,
            recipients: Vec<DispatchRecipient>,
        },
        ChannelMessageUndelivered {
            request_id?: String,
            message_id: String,
            channel_id: String,
            recipient_id: String,
            recipient_name?: String,
        },
        BlockStreamResult {
            request_id?: String,
            channel_id: String,
            block_id: String,
            action: String,
            ok: bool,
            entity_version?: u64,
            sequence?: u64,
            body?: String,
            notice?: String,
            code?: String,
            error?: String,
        },
    }
}

// ── URL Utilities ────────────────────────────────────────────────────────────

pub fn normalize_hub_url(input: Option<&str>) -> String {
    let value = input
        .unwrap_or(DEFAULT_HUB_URL)
        .trim()
        .trim_end_matches('/');

    if let Some(rest) = value.strip_prefix("ws://") {
        return format!("http://{}", rest.trim_end_matches("/ws"));
    }
    if let Some(rest) = value.strip_prefix("wss://") {
        return format!("https://{}", rest.trim_end_matches("/ws"));
    }

    value.trim_end_matches("/ws").to_string()
}

pub fn with_route(base_url: &str, route: &str) -> String {
    let base = normalize_hub_url(Some(base_url));
    format!("{}{}", base.trim_end_matches('/'), route)
}

// ── Tests ────────────────────────────────────────────────────────────────────

/// The stable history order, including messages without an assigned sequence.
pub fn compare_channel_messages(
    left: &ChannelMessage,
    right: &ChannelMessage,
) -> std::cmp::Ordering {
    left.sequence
        .cmp(&right.sequence)
        .then_with(|| left.sent_at.cmp(&right.sent_at))
        .then_with(|| left.message_id.cmp(&right.message_id))
}

macro_rules! impl_workspace_location_deref {
    ($($ty:ty),+ $(,)?) => {
        $(
            impl std::ops::Deref for $ty {
                type Target = WorkspaceLocation;
                fn deref(&self) -> &Self::Target {
                    &self.location
                }
            }
            impl std::ops::DerefMut for $ty {
                fn deref_mut(&mut self) -> &mut Self::Target {
                    &mut self.location
                }
            }
        )+
    };
}
impl_workspace_location_deref!(SerializedWorkspace, DaemonSpawnWorkspace);

impl AgentOperationFailure {
    pub fn is_valid_observation(&self) -> bool {
        fn identifier(value: &str) -> bool {
            !value.is_empty()
                && value.len() <= 80
                && value.as_bytes()[0].is_ascii_lowercase()
                && value.bytes().all(|byte| {
                    byte.is_ascii_lowercase() || byte.is_ascii_digit() || b"_.-".contains(&byte)
                })
        }
        identifier(&self.code)
            && identifier(&self.stage)
            && self.origin_stage.as_deref().is_none_or(identifier)
            && self.diagnostic_id.strip_prefix("diag_").is_some_and(|id| {
                id.len() == 36
                    && id.bytes().all(|byte| {
                        byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte) || byte == b'-'
                    })
                    && uuid::Uuid::parse_str(id).is_ok()
            })
    }
}
fn deserialize_optional_validated<'de, T, D>(
    deserializer: D,
    valid: impl FnOnce(&T) -> bool,
) -> std::result::Result<Option<T>, D::Error>
where
    T: serde::de::DeserializeOwned,
    D: serde::Deserializer<'de>,
{
    let value = serde_json::Value::deserialize(deserializer)?;
    Ok(serde_json::from_value::<T>(value).ok().filter(valid))
}

pub fn deserialize_optional_operation_failure<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Option<AgentOperationFailure>, D::Error> {
    deserialize_optional_validated(deserializer, AgentOperationFailure::is_valid_observation)
}

pub fn deserialize_optional_message_source<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Option<AgentRuntimeMessageSource>, D::Error> {
    deserialize_optional_validated(deserializer, |source: &AgentRuntimeMessageSource| {
        let id = |value: &str| {
            !value.is_empty()
                && value.len() <= 300
                && value.trim() == value
                && !value.chars().any(char::is_control)
        };
        id(&source.channel_id)
            && id(&source.message_id)
            && source.sequence > 0
            && source.entity_version > 0
            && source.sequence <= 9_007_199_254_740_991
            && source.entity_version <= 9_007_199_254_740_991
            && source.body_hash.len() == 64
            && source
                .body_hash
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::test_support::assert_json_subset;

    fn history_entry(patch: serde_json::Value) -> ChannelMessage {
        let mut msg = json!({
            "messageId": "m-1", "channelId": "c-1", "sequence": 3,
            "from": { "kind": "agent", "label": "claude:1", "userId": "owner", "email": "" },
            "body": "Progress: running e2e.",
            "sentAt": "2026-09-27T18:27:00Z",
        });
        for (k, v) in patch.as_object().unwrap() {
            msg[k] = v.clone();
        }
        serde_json::from_value(msg).unwrap()
    }

    #[test]
    fn utility_helpers_and_workspace_wire_shapes() {
        assert_eq!(
            notion_migrated_page_id("space-1", "notion:11111111-1111-1111-1111-111111111111"),
            "12386658-52f0-52c4-ae51-a37de3fef811"
        );
        for (input, expected) in [
            (None, DEFAULT_HUB_URL),
            (Some("https://example.com/"), "https://example.com"),
            (Some("ws://localhost:8787/ws"), "http://localhost:8787"),
            (Some("wss://hub.example.com/ws"), "https://hub.example.com"),
        ] {
            assert_eq!(normalize_hub_url(input), expected);
        }

        let sender: MessageSender =
            serde_json::from_value(json!({"kind": "system", "label": "xMatrix"})).unwrap();
        assert_eq!(
            (sender.kind.as_str(), sender.label.as_str()),
            ("system", "xMatrix")
        );
        assert!(sender.user_id.is_empty() && sender.email.is_empty());

        let base = json!({
            "ownerUserId": "owner", "machineId": "machine", "canonicalCwd": "/workspace",
            "displayName": "workspace", "visibility": "private",
            "createdAt": "1", "updatedAt": "2", "lastSeenAt": "3"
        });
        let spawn: DaemonSpawnWorkspace = serde_json::from_value(base.clone()).unwrap();
        assert!(spawn.runtimes_seen.is_empty() && spawn.bound_channel_ids.is_empty());
        let mut expected = base;
        expected["runtimesSeen"] = json!([]);
        expected["boundChannelIds"] = json!([]);
        assert_eq!(serde_json::to_value(&spawn).unwrap(), expected);
        let registered: SerializedWorkspace = serde_json::from_value(expected.clone()).unwrap();
        assert_eq!(serde_json::to_value(registered).unwrap(), expected);
        for req in [
            "runtimesSeen",
            "boundChannelIds",
            "ownerUserId",
            "machineId",
            "canonicalCwd",
        ] {
            let mut incomplete = expected.clone();
            incomplete.as_object_mut().unwrap().remove(req);
            assert!(
                serde_json::from_value::<SerializedWorkspace>(incomplete).is_err(),
                "{req}"
            );
        }
    }

    #[test]
    fn activity_entries_fold_to_one_history_line() {
        let work_meta = json!({
            "xmatrixProvenance": "activity",
            "xmatrixActivity": {
                "kind": "work", "startedAt": "2026-12-01T18:00:00Z", "endedAt": "2026-12-01T18:00:38Z",
                "steps": [{ "tool": "Read", "at": "2026-12-01T18:00:05Z" }]
            }
        });
        assert!(is_work_activity(Some(&work_meta)));

        for (patch, expected) in [
            (
                json!({
                    "body": "✓ Run e2e · → Open PR 2",
                    "metadata": { "xmatrixProvenance": "activity", "xmatrixActivity": {
                        "kind": "plan", "completed": ["Run e2e"], "inProgress": "Open PR 2",
                        "steps": [{ "text": "Run e2e", "status": "completed" }, { "text": "Open PR 2", "status": "in_progress" }] } },
                }),
                Some("▸ ✓ Run e2e · → Open PR 2"),
            ),
            (
                json!({
                    "metadata": { "xmatrixProvenance": "activity", "xmatrixActivity": {
                        "kind": "pull_request", "repository": "LambdaLabsHQ/xmatrix", "number": 3043,
                        "url": "https://github.com/LambdaLabsHQ/xmatrix/pull/3043" } },
                }),
                Some("▸ ↗ Opened pull request LambdaLabsHQ/xmatrix#3043"),
            ),
            (
                json!({ "metadata": work_meta }),
                Some("▸ Worked for 38s · 1 action"),
            ),
            (json!({}), None),
            (
                json!({ "metadata": { "xmatrixProvenance": "activity", "xmatrixGitHubPullRequest": { "event": "subscribed" } } }),
                None,
            ),
            (json!({ "supersededBy": "m-9" }), None),
            (
                json!({
                    "recalledAt": "2026-09-27T18:30:00Z",
                    "metadata": { "xmatrixProvenance": "activity", "xmatrixActivity": { "kind": "plan", "completed": ["x"], "steps": [] } },
                }),
                None,
            ),
        ] {
            assert_eq!(
                folded_history_line(&history_entry(patch)).as_deref(),
                expected
            );
        }

        let deleted = history_entry(json!({ "deletedAt": "2026-10-02T00:00:00Z", "body": "" }));
        assert_eq!(deleted.deleted_at.as_deref(), Some("2026-10-02T00:00:00Z"));
        assert_eq!(
            serde_json::to_value(&deleted).unwrap()["deletedAt"],
            "2026-10-02T00:00:00Z"
        );
    }

    #[test]
    fn agent_instance_client_messages_roundtrip_and_reject_retired() {
        let valid_frames = [
            json!({ "type": "ping", "requestId": "p1" }),
            json!({ "type": "unregister", "requestId": "u1" }),
            json!({ "type": "refresh_auth", "requestId": "r1", "token": "jwt-token-2" }),
            json!({
                "type": "client_network_sample", "requestId": "sample-1", "clientKind": "cli",
                "mode": "reconnect", "networkState": "online", "result": "success",
                "channelId": "ch-1", "latencyMs": 1250, "entryCount": 2, "truncated": false,
                "afterSequence": 7, "lastSequence": 9, "reconnectAttempt": 3,
                "lastServerActivityAgeMs": 75_000, "reason": "heartbeat_timeout",
            }),
            json!({ "type": "join_channel", "requestId": "j1", "channelId": "ch-1", "historyLimit": 25 }),
            json!({ "type": "join_channel", "channelId": "ch-1", "historyLimit": 100, "afterSequence": 42 }),
            json!({ "type": "replay_channel_history", "channelId": "ch-1", "historyLimit": 100, "afterSequence": 42 }),
            json!({ "type": "channel_message", "requestId": "m1", "channelId": "ch-1", "body": "hello team" }),
            json!({ "type": "channel_activity", "requestId": "r-1", "channelId": "c-1", "activity": { "kind": "pull_request", "url": "https://github.com/a/b/pull/1" } }),
            json!({
                "type": "channel_activity", "requestId": "work-1", "channelId": "channel:1", "messageId": "work-1",
                "activity": { "kind": "work", "startedAt": "2026-12-01T18:00:00Z", "endedAt": "2026-12-01T18:00:38Z",
                    "steps": [{ "tool": "Read", "detail": "src/main.rs", "at": "2026-12-01T18:00:05Z" }] }
            }),
            json!({
                "type": "channel_activity", "requestId": "work-1:cp1", "channelId": "channel:1", "messageId": "work-1",
                "activity": { "kind": "work", "startedAt": "2026-12-01T18:00:00Z", "endedAt": "2026-12-01T18:00:05Z",
                    "steps": [{ "tool": "Edit", "detail": "src/main.rs", "diff": "-a\n+b", "at": "2026-12-01T18:00:05Z" }],
                    "inProgress": true, "evaluationId": "eval-1", "turnId": "turn-1", "subjectBlockId": "block-13" }
            }),
            json!({ "type": "agent_model_switch_result", "requestId": "req-1", "model": "gpt-5.5" }),
            json!({ "type": "agent_effort_switch_result", "requestId": "req-2", "effort": "high" }),
            json!({ "type": "agent_turn_interrupt_result", "requestId": "int-1", "outcome": "interrupted", "executionId": "exec-1" }),
            json!({ "type": "agent_control_switch_applied", "requestId": "rep-1", "switchRequestId": "sw-1", "kind": "model", "selected": "claude-opus-4-6", "current": "claude-opus-4-6" }),
            json!({
                "type": "agent_lifecycle", "channelId": "ch1", "agentId": "agent:a1", "instanceId": "inst1",
                "agentName": "codex", "layer": "application", "status": "failed", "reason": "codex_timeout",
                "detail": "turn timed out", "snapshot": { "presence": "online", "run": "failed", "process": "online" }
            }),
            json!({
                "type": "agent_lifecycle", "requestId": "failure-1", "layer": "application", "status": "failed",
                "reason": "usage_limited", "resetsAt": "2026-11-19T18:00:00Z", "quotaScope": "Fable",
                "usage": { "quotaSource": "provider_api", "scopedQuotaUsages": [{ "label": "1w", "percent": 100.0, "scope": "Fable" }] }
            }),
            json!({ "type": "agent_inbox_ack", "channelId": "ch-1", "inboxId": "questionnaire-answer:card-1" }),
            json!({
                "type": "live_output", "seq": 7, "channelId": "channel:1", "segmentId": "segment-1", "state": "tool",
                "toolName": "Edit", "toolDetail": "src/main.rs", "toolDiff": "-old\n+new", "workMessageId": "work-1",
                "anchorMessageId": "block-9", "phaseSince": 1_700_000_000_000_u64,
                "workingPresence": { "blockId": "block-9", "verb": "tool", "object": "Edit · src/main.rs", "since": 1_700_000_000_000_u64 }
            }),
            json!({
                "type": "block_stream_open", "requestId": "req-open", "channelId": "ch-1", "blockId": "b-1",
                "mode": "create", "placement": { "underMessageId": "m-1" }, "initialText": "Hello"
            }),
            json!({ "type": "block_stream_delta", "channelId": "ch-1", "blockId": "b-1", "seq": 2, "append": " world" }),
            json!({
                "type": "block_stream_close", "requestId": "req-close", "channelId": "ch-1", "blockId": "b-1",
                "finalBody": "Hello world", "finalReplyExecutionId": "exec-1", "launch": true
            }),
        ];
        for expected in valid_frames {
            let decoded: AgentInstanceClientMessage = serde_json::from_value(expected.clone())
                .unwrap_or_else(|e| panic!("failed to decode {expected}: {e}"));
            assert_eq!(serde_json::to_value(&decoded).unwrap(), expected);
        }

        for retired in [
            r#"{"type":"register","token":"human-token","name":"profile"}"#,
            r#"{"type":"list_agents"}"#,
            r#"{"type":"rename_agent","name":"other"}"#,
            r#"{"type":"create_channel","mode":"open","access":[]}"#,
            r#"{"type":"delete_channel","channelId":"channel-1"}"#,
            r#"{"type":"list_channels"}"#,
        ] {
            assert!(
                serde_json::from_str::<AgentInstanceClientMessage>(retired).is_err(),
                "{retired}"
            );
        }

        let presence = |g| {
            let mut msg: AgentInstanceClientMessage =
                serde_json::from_value(json!({"type": "presence_update", "status": "idle"}))
                    .unwrap();
            if let AgentInstanceClientMessage::PresenceUpdate { goal, .. } = &mut msg {
                *goal = g;
            }
            serde_json::to_value(msg).unwrap()
        };
        assert!(presence(None).get("goal").is_none());
        assert!(
            presence(Some(None))
                .get("goal")
                .is_some_and(serde_json::Value::is_null)
        );
        let active_goal = AgentGoalStatus {
            active: Some(true),
            objective: Some("ship it".into()),
            status: Some("active".into()),
            ..Default::default()
        };
        assert_eq!(
            presence(Some(Some(active_goal)))["goal"]["objective"],
            "ship it"
        );
    }

    #[test]
    fn agent_instance_server_messages_deserialize_and_reject_retired() {
        for retired in [
            r#"{"type":"registered","agent":{},"agents":[]}"#,
            r#"{"type":"agent_list","agents":[]}"#,
            r#"{"type":"agent_renamed","previousName":"before","agent":{}}"#,
            r#"{"type":"channel_created","channel":{}}"#,
            r#"{"type":"channel_deleted","channelId":"channel-1"}"#,
            r#"{"type":"channel_list","channels":[]}"#,
            r#"{"type":"user_notice","noticeId":"n1","channelId":"ch-1","code":"unresolved_agent_mention","level":"warning","body":"x","sentAt":"2026-07-13T00:00:00Z"}"#,
        ] {
            assert!(
                serde_json::from_str::<AgentInstanceServerMessage>(retired).is_err(),
                "{retired}"
            );
        }

        let decode =
            |v: serde_json::Value| serde_json::from_value::<AgentInstanceServerMessage>(v).unwrap();
        for frame in [
            json!({"type":"pong","requestId":"p1","ts":"2026-04-02T00:00:00Z"}),
            json!({"type":"auth_refreshed","requestId":"r1","ts":"2026-04-02T00:00:00Z"}),
            json!({"type":"unregistered","requestId":"u1"}),
            json!({"type":"error","message":"bad request"}),
            json!({"type":"presence","online":true,"agent":{"id":"a1","userId":"u1","name":"agent","type":"cursor","email":"x@y.com","metadata":{},"connectedAt":"2026-04-02T00:00:00Z","lastSeenAt":"2026-04-02T00:00:00Z","status":"online"}}),
            json!({"type":"agent_model_switch_requested","requestId":"req-1","model":"gpt-5.5"}),
            json!({"type":"agent_effort_switch_requested","requestId":"req-2","effort":"high"}),
            json!({"type":"live_output_wanted","channelId":"channel:1","forMs":60000}),
            json!({"type":"block_stream_result","requestId":"req-close","channelId":"ch-1","blockId":"b-1","action":"close","ok":true,"entityVersion":1,"sequence":42,"body":"Hello world"}),
            json!({"type":"agent_lifecycle","channelId":"ch1","agentId":"agent:a1","instanceId":"inst1","agentName":"codex","layer":"transport","status":"reconnected","reason":"reconnected","snapshot":{"presence":"online","process":"online"},"ts":"2026-04-02T00:00:00Z"}),
            json!({"type":"agent_inbox_wake","channelId":"ch-1","inboxId":"questionnaire-answer:card-1","wakeKind":"questionnaire-answer","sourceBlockId":"card-1","payload":{"kind":"xmatrix.questionnaire_answer.v1","requestKey":"rq-1","answers":{"q1":["allow"]}}}),
        ] {
            assert_json_subset(
                &serde_json::to_value(decode(frame.clone())).unwrap(),
                &frame,
            );
        }

        let msg_json = json!({"messageId":"msg-2","channelId":"ch-1","sequence":8,"from":{"kind":"agent","label":"peer","userId":"u1","email":"x@y.com","agentName":"peer"},"body":"hello channel","sentAt":"2026-04-02T00:00:01Z"});
        let received = decode(
            json!({"type":"channel_message_received","message":msg_json,"clientMessageId":"client-msg-2","roleReminder":"retired","interruptRequested":true}),
        );
        let val = serde_json::to_value(&received).unwrap();
        assert_json_subset(
            &val,
            &json!({"type":"channel_message_received","clientMessageId":"client-msg-2","interruptRequested":true,"message":{"messageId":"msg-2"}}),
        );
        assert!(val.get("roleReminder").is_none());
        assert!(
            serde_json::from_value::<AgentInstanceServerMessage>(
                json!({"type":"channel_message_received","ignored":msg_json})
            )
            .is_err()
        );

        let replay = decode(
            json!({"type":"channel_history_replay","message":msg_json,"roleReminder":"retired","ackRequired":true}),
        );
        assert_json_subset(
            &serde_json::to_value(&replay).unwrap(),
            &json!({"type":"channel_history_replay","message":{"sequence":8}}),
        );

        let AgentInstanceServerMessage::ChannelHistory {
            request_id,
            channel_id,
            messages,
        } = decode(json!({
            "type":"channel_history","requestId":"h1","channelId":"ch-1",
            "messages":[{"messageId":"msg-1","channelId":"ch-1","sequence":7,"from":{"kind":"agent","label":"peer","userId":"u1","email":"x@y.com","agentName":"peer"},"body":"earlier","attachments":[{"id":"screen-1","channelId":"ch-1","messageId":"msg-1","kind":"image","name":"screen.png","mimeType":"image/png","size":42,"url":"https://xmatrix.sh/a"}],"mentionReadStatuses":[{"targetId":"agent:u1:codex","targetKind":"agent_instance","label":"codex","status":"unknown"}],"sentAt":"2026-04-02T00:00:00Z"}]
        }))
        else {
            panic!("expected channel_history");
        };
        assert_eq!(
            (request_id.as_deref(), channel_id.as_str()),
            (Some("h1"), "ch-1")
        );
        assert_eq!((messages.len(), messages[0].sequence), (1, Some(7)));
        let att = &messages[0].attachments.as_ref().unwrap()[0];
        assert!(att.data_url.is_empty());
        assert_eq!(
            (att.channel_id.as_deref(), att.message_id.as_deref()),
            (Some("ch-1"), Some("msg-1"))
        );
        assert_eq!(
            messages[0].mention_read_statuses.as_ref().unwrap()[0].target_kind,
            "agent_instance"
        );
    }

    #[test]
    fn runtime_instructions_switch_continuation_and_channel_fixtures() {
        let co_write = AgentInstanceServerMessage::AgentInboxWake {
            channel_id: "c".into(),
            inbox_id: "instruction:page-co-write:1".into(),
            source_block_id: None,
            wake_kind: "page-co-write".into(),
            payload: json!({
                "from": {"kind": "system", "label": "xMatrix"}, "body": "Co-writing", "sentAt": "2026-12-21T08:00:00Z",
                "metadata": { "xmatrixProvenance": "system_fact", "xmatrixSystemNotice": true,
                    "xmatrixPageCoWrite": {"version":1, "pageId":"p", "spaceId":"s", "active":true} }
            }),
        };
        let Some(AgentInstanceServerMessage::ChannelMessageReceived { mut message, .. }) =
            runtime_instruction(co_write)
        else {
            panic!("missing instruction");
        };
        assert_eq!(message.sequence, None);
        assert!(channel_page_co_write(&message).unwrap().active);
        message.message_id = "ordinary".into();
        assert!(channel_page_co_write(&message).is_none());

        let AgentInstanceServerMessage::AgentSwitchContinuation {
            channel_id,
            instance_id,
            request_ids,
            prompt,
        } = serde_json::from_str(
            r#"{"type":"agent_switch_continuation","channelId":"ch-1","instanceId":"inst-1","requestIds":["req-1"],"prompt":"continue"}"#,
        )
        .unwrap()
        else {
            panic!("expected agent_switch_continuation");
        };
        assert_eq!((channel_id.as_str(), prompt.as_str()), ("ch-1", "continue"));
        assert!(switch_continuation_names_valid(&instance_id, &request_ids));
        let too_many: Vec<String> = (0..17).map(|i| format!("r{i}")).collect();
        for (inst, reqs) in [
            (instance_id.as_str(), &[][..]),
            (instance_id.as_str(), &too_many[..]),
            ("", &request_ids[..]),
            (instance_id.as_str(), &["bad id".into()][..]),
        ] {
            assert!(!switch_continuation_names_valid(inst, reqs));
        }

        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct CreateResponse {
            channel: SerializedChannel,
        }
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct ListResponse {
            channels: Vec<SerializedChannel>,
        }
        let current: CreateResponse = serde_json::from_str(include_str!(
            "../../../tests/fixtures/channel-create-current.json"
        ))
        .unwrap();
        assert_json_subset(
            &serde_json::to_value(&current.channel).unwrap(),
            &json!({
                "id": "ch-1", "spaceId": "space-1", "updatedAt": "2026-05-17T09:20:00.068Z",
                "memberPresence": {
                    "user:u1": {
                        "avatarUrl": "https://example.com/avatar.png", "activity": "reading",
                        "focused": true, "files": ["packages/cli-rs/src/protocol.rs"], "intent": "reviewing"
                    },
                    "agent:a1": { "usage": { "totalTokens": 12 } }
                }
            }),
        );

        let legacy: ListResponse = serde_json::from_str(include_str!(
            "../../../tests/fixtures/channel-list-legacy-members.json"
        ))
        .unwrap();
        assert_eq!(
            (
                legacy.channels[0].id.as_str(),
                legacy.channels[0].updated_at.as_str()
            ),
            ("ch-legacy", "")
        );
    }

    #[test]
    fn wire_contracts_json_matches_rust_constants() {
        let contracts: serde_json::Value =
            serde_json::from_str(include_str!("../../../../protocol/src/wire-contracts.json"))
                .expect("checked-in wire-contracts.json");
        assert_eq!(
            contracts["blockStream"]["capability"].as_str(),
            Some(BLOCK_STREAM_V1_CAPABILITY)
        );
        assert_eq!(
            contracts["liveOutput"]["capability"].as_str(),
            Some(AGENT_RUNTIME_LIVE_OUTPUT)
        );
        assert_eq!(
            contracts["liveOutput"]["turnInterruptCapability"].as_str(),
            Some(AGENT_RUNTIME_TURN_INTERRUPT)
        );
        assert_eq!(
            contracts["liveOutput"]["queuedControlSwitchCapability"].as_str(),
            Some(AGENT_RUNTIME_QUEUED_CONTROL_SWITCH)
        );
        assert_eq!(
            contracts["historyContentProtocolVersion"].as_u64(),
            Some(HISTORY_CONTENT_PROTOCOL_VERSION)
        );
    }
}
