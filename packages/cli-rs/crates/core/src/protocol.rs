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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: String,
    pub email: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthResponse {
    pub token: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub refresh_token: Option<String>,
    pub user: AuthUser,
    pub hub_url: String,
    pub relay_url: String,
}

// ── Serialized Models ────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedAgent {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub instance_id: Option<String>,
    pub user_id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub agent_type: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub lifetime: Option<String>,
    pub email: String,
    pub metadata: serde_json::Value,
    pub connected_at: String,
    pub last_seen_at: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub avatar_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub runtime_state: Option<AgentRuntimeState>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub usage: Option<LlmUsage>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub instances: Option<Vec<SerializedAgentInstance>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedAgentInstance {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub channel_instance_id: Option<String>,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub client_version: Option<String>,
    pub connected_at: String,
    pub last_seen_at: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub rest: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub machine_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub host_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub host_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub cwd: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub workspace: Option<WorkspaceRef>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub workspace_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub git_branch: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub runtime_state: Option<AgentRuntimeState>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub capabilities: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub goal: Option<AgentGoalStatus>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub models: Option<Vec<AgentModelInfo>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub effort: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub commands: Option<Vec<AgentInstanceCommand>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub parameters: Option<Vec<HarnessParameter>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub status_chips: Option<Vec<AgentStatusChip>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub usage: Option<LlmUsage>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HarnessParameter {
    pub id: String,
    pub label: String,
    pub options: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub kind: Option<HarnessParameterKind>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub category: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub choices: Option<Vec<HarnessParameterChoice>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub notice: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub alias_of: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub current_value: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HarnessParameterChoice {
    pub value: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub label: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub description: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum HarnessParameterKind {
    Boolean,
    Enum,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentInstanceCommand {
    pub token: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub argument_source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub freeform: Option<bool>,
}

/// One tag the runtime declares about itself. Clients render what they are
/// given; time-varying facts travel as numbers (`percent`, `reset_at`) so the
/// client can format them fresh instead of showing a stale rendered string.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AgentStatusChip {
    pub id: String,
    pub label: String,
    /// Display value. Meter-only tags (quota windows, context) omit it.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub value: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub source: Option<String>,
    /// 0-100 fill for meter tags.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub percent: Option<f64>,
    /// Instant this window resets; the client formats it relative to now.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reset_at: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentGoalStatus {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub active: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub objective: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub updated_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub next_action: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tokens_used: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub time_used_seconds: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub iteration_count: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub context_used: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool_call_count: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentModelReasoningEffort {
    pub reasoning_effort: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub description: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentModelInfo {
    pub id: String,
    pub model: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub display_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub hidden: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub is_default: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub default_reasoning_effort: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub supported_reasoning_efforts: Option<Vec<AgentModelReasoningEffort>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub input_modalities: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub supports_personality: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub upgrade: Option<String>,
    /// The `scope`s of the provider's scoped quota windows that constrain this
    /// model (Claude's model family, `"Fable"`; Cursor's pool, `"Auto"` or
    /// `"API"`). Kept apart from the names a person selects a model by.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub quota_scopes: Option<Vec<String>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeState {
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub active_channel_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub active_message_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub active_thread_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub active_turn_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub started_at_millis: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub updated_at_millis: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub execution: Option<AgentRuntimeExecutionEvidence>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub recent_executions: Vec<AgentRuntimeExecutionEvidence>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub waiting: Option<AgentRuntimeWaiting>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub issue: Option<AgentRuntimeIssue>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub notice: Option<AgentRuntimeNotice>,
}

/// A host-reported execution symptom shared by every harness. Raw diagnostics
/// remain in the host trace instead of being copied into public presence.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeIssue {
    pub kind: AgentRuntimeIssueKind,
    pub since_millis: u64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AgentRuntimeIssueKind {
    Retrying,
    Failed,
    Stalled,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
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
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeWaiting {
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub label: Option<String>,
    /// For background tasks, how many are still running; clients word it.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub count: Option<u32>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub details: Vec<String>,
    pub since_millis: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeMessageSource {
    pub channel_id: String,
    pub message_id: String,
    pub sequence: u64,
    pub entity_version: u64,
    pub body_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeExecutionEvidence {
    pub execution_id: String,
    pub revision: u64,
    pub source_count: u32,
    pub sources: Vec<AgentRuntimeMessageSource>,
    pub state: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub input_disposition: Option<String>,
    pub started_at_millis: u64,
    pub updated_at_millis: u64,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub finished_at_millis: Option<u64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeExecutionSnapshot {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub execution: Option<AgentRuntimeExecutionEvidence>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub recent_executions: Vec<AgentRuntimeExecutionEvidence>,
}

/// Optional observation data must not break older lifecycle/status readers.
pub fn deserialize_optional_execution_snapshot<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Option<AgentRuntimeExecutionSnapshot>, D::Error> {
    let value = serde_json::Value::deserialize(deserializer)?;
    Ok(serde_json::from_value(value).ok())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceRef {
    pub machine_id: String,
    pub canonical_cwd: String,
}

/// Shared registered/spawn location fields. Wire keys remain flattened; each
/// containing record retains its own defaults for runtime and channel arrays.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceLocation {
    pub owner_user_id: String,
    pub machine_id: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub hostname: Option<String>,
    pub canonical_cwd: String,
    pub display_name: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub repo_root: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub git_remote: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub git_branch: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedWorkspace {
    #[serde(flatten)]
    pub location: WorkspaceLocation,
    pub runtimes_seen: Vec<String>,
    pub bound_channel_ids: Vec<String>,
    pub visibility: String,
    pub created_at: String,
    pub updated_at: String,
    pub last_seen_at: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub metadata: Option<serde_json::Value>,
}

/// Daemon spawn location. Registered directories use machine_id +
/// canonical_cwd as their natural identity; managed_key names a daemon-local
/// managed directory. No opaque workspace id crosses the spawn boundary.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DaemonSpawnWorkspace {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub managed_key: Option<String>,
    #[serde(flatten)]
    pub location: WorkspaceLocation,
    #[serde(default)]
    pub runtimes_seen: Vec<String>,
    #[serde(default)]
    pub bound_channel_ids: Vec<String>,
    pub visibility: String,
    pub created_at: String,
    pub updated_at: String,
    pub last_seen_at: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub metadata: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageSender {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub identity_id: Option<String>,
    /// Serialized sender role: `user`, `agent`, or `app`.
    pub kind: String,
    pub label: String,
    #[serde(default)]
    pub user_id: String,
    #[serde(default)]
    pub email: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub agent_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub instance_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub instance_label: Option<String>,
    /// The Channel an Agent Run belongs to, set only when it wrote outside it
    /// (a cross-Channel link). `label` and `instance_label` are ordinals there.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub origin_channel_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub goal: Option<AgentGoalStatus>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub workspace: Option<WorkspaceRef>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub workspace_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub avatar_url: Option<String>,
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

/// Hub-written Channel instruction. The message body is the only retry input;
/// provider thread/turn identifiers remain private in the failure report.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelTurnRetry {
    pub version: u8,
    pub state: String,
    pub request_id: String,
    pub operation_id: String,
    pub attempt_token: String,
    pub instance_id: String,
    pub expires_at: u64,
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

pub fn channel_turn_retry(message: &ChannelMessage) -> Option<ChannelTurnRetry> {
    let metadata = hub_instruction_metadata(message)?;
    let retry: ChannelTurnRetry =
        serde_json::from_value(metadata["xmatrixTurnRetry"].clone()).ok()?;
    (retry.version == 1
        && retry.state == "issued"
        && instruction_instance_id(&retry.instance_id)
        && [&retry.request_id, &retry.operation_id, &retry.attempt_token]
            .iter()
            .all(|id| instruction_token(id)))
    .then_some(retry)
}

/// Hub-written instruction that the Agent in this conversation co-write a page
/// live (docs/design/pages-live-document.md §4.2): join the page's live session
/// as its co-writer while `active`, and leave it once not. It names no
/// Instance: the conversation is the co-writing, so its Agent answers it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelPageCoWrite {
    pub version: u8,
    pub space_id: String,
    pub page_id: String,
    pub active: bool,
}

pub fn channel_page_co_write(message: &ChannelMessage) -> Option<ChannelPageCoWrite> {
    let metadata = hub_instruction_metadata(message)?;
    let co_write: ChannelPageCoWrite =
        serde_json::from_value(metadata["xmatrixPageCoWrite"].clone()).ok()?;
    (co_write.version == 1
        && instruction_token(&co_write.space_id)
        && instruction_token(&co_write.page_id))
    .then_some(co_write)
}

/// Hub-written instruction that one Instance continue the turn a live switch
/// cancelled. The body is the continuation input; only the named Instance,
/// still waiting on one of the named switches, runs it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelSwitchContinuation {
    pub version: u8,
    pub instance_id: String,
    pub request_ids: Vec<String>,
}

pub fn channel_switch_continuation(message: &ChannelMessage) -> Option<ChannelSwitchContinuation> {
    let metadata = hub_instruction_metadata(message)?;
    let continuation: ChannelSwitchContinuation =
        serde_json::from_value(metadata["xmatrixSwitchContinuation"].clone()).ok()?;
    (continuation.version == 1
        && switch_continuation_names_valid(&continuation.instance_id, &continuation.request_ids))
    .then_some(continuation)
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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelMessage {
    pub message_id: String,
    pub channel_id: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub sequence: Option<u64>,
    /// Effective Base-62 fractional sort key for document-order reads (`order=position`),
    /// compared bytewise (`COLLATE "C"`), with `message_id` breaking ties.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub position: Option<String>,
    /// Structural parent block id set by `under:<messageId>` (or inherited by `after:<childId>`).
    /// Capped at one nesting level; independent of `reply_to_message_id`, which records
    /// conversational provenance rather than document hierarchy.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub parent_message_id: Option<String>,
    /// Write-time anchor block id specified when this block was inserted via `after:<messageId>`.
    /// Recorded once at write time and never updated if later blocks are inserted between the
    /// anchor and this block — do not treat it as the live immediate predecessor.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub after_message_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub entity_version: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub body_hash: Option<String>,
    pub from: MessageSender,
    pub body: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_to_message_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_to: Option<ChannelReplyContext>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub attachments: Option<Vec<ChannelAttachment>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub app_mentions: Option<Vec<ChannelAppMention>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub metadata: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub mention_read_statuses: Option<Vec<ChannelMentionReadStatus>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reactions: Option<Vec<ChannelReaction>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub edited_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub edited_by: Option<MessageSender>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub previous_body: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub moved_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub moved_by: Option<MessageSender>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub recalled_at: Option<String>,
    /// A permanent-deletion tombstone, without payload or task-source evidence.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub deleted_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub recalled_by: Option<MessageSender>,
    /// What the Hub recorded this message's commands came to (`/model`,
    /// `/effort`, stop notes). Kept as the Hub wrote it: a reader prints it.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub command_result: Option<serde_json::Value>,
    pub sent_at: String,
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

/// One sanitized tool step recorded in a committed work activity entry.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkActivityStep {
    pub tool: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub diff: Option<String>,
    pub at: String,
}

/// A fact a Run's runtime observed about its own work, reported with
/// `channel_activity` and kept in the timeline as a compact entry.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum ChannelActivity {
    PullRequest {
        url: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        repository: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        number: Option<u64>,
    },
    Work {
        started_at: String,
        ended_at: String,
        steps: Vec<WorkActivityStep>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        in_progress: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        evaluation_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        turn_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        subject_block_id: Option<String>,
    },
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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelAppMention {
    pub token: String,
    pub app_id: String,
    pub app_name: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub action_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub action_label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelMentionReadStatus {
    pub target_id: String,
    pub target_kind: String,
    pub label: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub read_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub read_sequence: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelReactionActor {
    pub identity_id: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelReaction {
    pub emoji: String,
    pub reactors: Vec<ChannelReactionActor>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelReplyContext {
    pub message_id: String,
    pub from: MessageSender,
    pub body_preview: String,
    pub sent_at: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub recalled_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelAttachment {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub mime_type: String,
    pub size: u64,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub channel_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub message_id: Option<String>,
    #[serde(default)]
    pub data_url: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchRecipient {
    pub id: String,
    pub name: String,
    pub online: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpaceMember {
    pub user_id: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub email: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub name: Option<String>,
    pub role: String,
    pub joined_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedSpace {
    pub id: String,
    pub name: String,
    pub owner_id: String,
    pub members: Vec<SpaceMember>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub metadata: Option<serde_json::Value>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedChannel {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub space_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub topic: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub summary: Option<String>,
    /// Who wrote `summary`, when, and how far into the conversation it reaches.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub summary_source: Option<ChannelSummarySource>,
    pub mode: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub message_count: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub member_presence: Option<HashMap<String, ChannelMemberPresence>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub metadata: Option<serde_json::Value>,
    pub created_by: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub created_by_agent: Option<SerializedChannelCreatorAgent>,
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelSummarySource {
    pub author: ChannelSummaryAuthor,
    pub generated_at: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub through_sequence: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelSummaryAuthor {
    pub kind: String,
    /// Only `run` authors carry one. Since the Hub writes summaries as a text
    /// task (`kind: "task"`), the author has no Run; requiring this field made
    /// every channel-list read fail once any listed channel had such a summary.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub run_id: Option<String>,
    pub agent_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedChannelCreatorAgent {
    pub identity_id: String,
    pub agent_name: String,
    pub user_id: String,
    pub email: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub instance_id: Option<String>,
}

// memory-fabric: annotation types
// Generic "target × namespace × opaque payload" record on a channel.
// Hub never parses payload.

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnotationTarget {
    pub kind: String, // "channel" | "message" | "message_range"
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub message_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub start_sequence: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub end_sequence: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedAnnotation {
    pub id: String,
    /// Absent on the PostgreSQL authority, which answers for one Channel.
    #[serde(default)]
    pub channel_id: String,
    pub namespace: String,
    pub target: AnnotationTarget,
    pub payload: serde_json::Value,
    #[serde(alias = "authorUserId", default)]
    pub author: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub author_label: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateAnnotationRequest {
    pub namespace: String,
    pub target: AnnotationTarget,
    pub payload: serde_json::Value,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnotationEnvelope {
    pub annotation: SerializedAnnotation,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListAnnotationsResponse {
    pub annotations: Vec<SerializedAnnotation>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelMemberPresence {
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub focused: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub label: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub email: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub avatar_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub last_seen_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub activity: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub files: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub intent: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub runtime_state: Option<AgentRuntimeState>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub usage: Option<LlmUsage>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub instances: Option<Vec<SerializedAgentInstance>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentLifecycleSnapshot {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub presence: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub run: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub process: Option<String>,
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
    if core_nums.len() != 3 || core_nums.iter().any(|p| p.is_empty() || !p.bytes().all(|b| b.is_ascii_digit())) {
        return None;
    }
    match prerelease {
        None => Some("stable".into()),
        Some(tag) => {
            let first = tag.split('.').next().unwrap_or("").to_ascii_lowercase();
            if first == "beta" || first.starts_with("beta") || first == "rc" || first.starts_with("rc") {
                Some("beta".into())
            } else {
                Some("dev".into())
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AgentInstanceRuntimeIdentity {
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub client_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub release_channel: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub platform: Option<String>,
    pub protocol_version: u32,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub capabilities: Option<Vec<String>>,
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

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct EditCatchupCursor {
    pub edited_at: String,
    pub sequence: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentInstanceJoinEditWatermark {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub after_content_revision: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub edited_after: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub snapshot_from_sequence: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub edited_versions: Option<std::collections::BTreeMap<String, u64>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub edit_catchup_cursor: Option<EditCatchupCursor>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AgentInstanceInlineJoinChannel {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub request_id: Option<String>,
    pub channel_id: String,
    pub history_limit: u32,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub after_sequence: Option<u64>,
    #[serde(flatten)]
    pub edit_watermark: AgentInstanceJoinEditWatermark,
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

/// Optional placement metadata for unpersisted new blocks (`BlockStreamPlacement` in protocol/block-stream.ts).
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlockStreamPlacement {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub after_message_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub under_message_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_to_message_id: Option<String>,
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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkingPresenceWaitingOn {
    pub kind: WorkingPresenceWaitingKind,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub id: Option<String>,
}

/// Unified working-cursor presence payload attached to `LiveOutputFrame`.
/// Hub binds `actor` from the authenticated Instance session.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkingPresenceInput {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub block_id: Option<String>,
    pub verb: String,
    /// Already-sanitized single-line target/context (never raw command lines or unredacted paths).
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub object: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub waiting_on: Option<WorkingPresenceWaitingOn>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub since: Option<u64>,
}

/// What one Instance is writing now. Never stored and never a trace: it
/// reaches only the people watching the Channel. The connection numbers each
/// frame it writes (`seq`), so that is not part of what a runtime fills in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveOutputFrame {
    pub channel_id: String,
    /// One run of text; a new id starts a new text.
    pub segment_id: String,
    pub state: LiveOutputState,
    /// Text added to the segment since the previous frame.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub append: Option<String>,
    /// With `tool`: the tool's name only, never its input or output.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool_name: Option<String>,
    /// With `tool`: sanitized short target (file path, command summary, search query).
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool_detail: Option<String>,
    /// With `tool`: sanitized unified diff for a file modification.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool_diff: Option<String>,
    /// Pre-allocated message id for the current work span; committed as a `work` activity entry when the span finishes.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub work_message_id: Option<String>,
    /// Channel block/message id this live work anchors to (e.g. a block being edited in place).
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub anchor_message_id: Option<String>,
    /// Epoch milliseconds when the current live phase (`thinking`, `writing`, or current `tool`) began.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub phase_since: Option<u64>,
    /// Unified working-cursor presence (`{ blockId, verb, object, waitingOn, since }`).
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub working_presence: Option<WorkingPresenceInput>,
    /// The segment is a reply that becomes a Channel message with this id.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_message_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_to_message_id: Option<String>,
    /// Explicit `after:<id>` placement for a streaming reply, matching commit.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_after_message_id: Option<String>,
    /// Explicit `under:<id>` placement for a streaming reply, matching commit.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_under_message_id: Option<String>,
    /// Existing block id being updated in place (`edit:<id>` or coalesced progress).
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub edit_message_id: Option<String>,
    /// With `edit_message_id`: `"replace"` or `"append"`.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub edit_mode: Option<String>,
    /// The reply was given up and no message will come.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reply_abandoned: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum AgentInstanceClientMessage {
    Ping {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
    },
    RefreshAuth {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        token: String,
    },
    Unregister {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
    },
    JoinChannel {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        history_limit: u32,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        after_sequence: Option<u64>,
        #[serde(flatten)]
        edit_watermark: AgentInstanceJoinEditWatermark,
    },
    ReplayChannelHistory {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        history_limit: u32,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        after_sequence: Option<u64>,
        #[serde(flatten)]
        edit_watermark: AgentInstanceJoinEditWatermark,
    },
    LeaveChannel {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
    },
    GetChannelHistory {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        limit: Option<u32>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        before: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        after_sequence: Option<u64>,
    },
    ChannelMessage {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        body: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reply_to_message_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        app_mentions: Option<Vec<ChannelAppMention>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        metadata: Option<serde_json::Value>,
    },
    /// A fact this Run's runtime observed about its own work. The Hub writes
    /// the entry and delivers it as context, never as work.
    ChannelActivity {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        message_id: Option<String>,
        activity: ChannelActivity,
    },
    ChannelMessageAck {
        message_id: String,
        channel_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        sequence: Option<u64>,
    },
    /// Acknowledges one durable Agent Inbox runtime wake consumed by this Instance.
    AgentInboxAck {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        inbox_id: String,
    },
    PresenceUpdate {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        status: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        activity: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        files: Option<Vec<String>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        intent: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        git_branch: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        capabilities: Option<Vec<String>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        runtime_state: Option<Box<AgentRuntimeState>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        goal: Option<Option<AgentGoalStatus>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        model: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        models: Option<Vec<AgentModelInfo>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        effort: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pending_model: Option<Option<String>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pending_effort: Option<Option<String>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        commands: Option<Vec<AgentInstanceCommand>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        parameters: Option<Vec<HarnessParameter>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        status_chips: Option<Vec<AgentStatusChip>>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        usage: Option<Box<LlmUsage>>,
    },
    AgentModelSwitchResult {
        request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        model: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
        /// The switch cancelled a turn that was running; Hub decides its continuation.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        interrupted_turn: Option<bool>,
        /// The Instance was busy: selection was queued for the next turn boundary.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        queued: Option<bool>,
    },
    AgentEffortSwitchResult {
        request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        effort: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
        /// The switch cancelled a turn that was running; Hub decides its continuation.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        interrupted_turn: Option<bool>,
        /// The Instance was busy: selection was queued for the next turn boundary.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        queued: Option<bool>,
    },
    AgentTurnInterruptResult {
        request_id: String,
        outcome: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        execution_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
    },
    AgentControlSwitchApplied {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        switch_request_id: String,
        kind: String,
        selected: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        current: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
    },
    AgentTurnRetry {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        operation_id: String,
        action: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        thread_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        turn_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        safe_to_continue: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error_message: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        attempt_token: Option<String>,
    },
    /// What a `/config` or `/fast` control did, as facts; Hub words the notice.
    AgentParameterControlResult {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        /// The control message this answers.
        source_message_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        parameter: Option<String>,
        /// `query`, `select` or `toggle`.
        action: String,
        /// The parameter's value as the session holds it after the control.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        current: Option<String>,
        /// A retained selection the provider has not confirmed yet.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pending: Option<String>,
        #[serde(skip_serializing_if = "Vec::is_empty", default)]
        choices: Vec<String>,
        /// The provider's own note on the parameter (cooldown, disabled).
        #[serde(skip_serializing_if = "Option::is_none", default)]
        notice: Option<String>,
        /// The original error when the control failed.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
    },
    /// The harness withdrew a question it asked on a card; Hub settles the card.
    HarnessQuestionClosed {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        /// The request id the card was posted with, which names its message.
        card_request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
    },
    AgentLifecycle {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        channel_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        agent_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        instance_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        agent_name: Option<String>,
        layer: String,
        status: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        detail: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        snapshot: Option<AgentLifecycleSnapshot>,
        /// RFC 3339 time a `usage_limited` provider account resets, when known.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        resets_at: Option<String>,
        /// What a `usage_limited` failure used up: `account`, the `scope` of
        /// one scoped quota window (`"Fable"`), or `unresolved`.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        quota_scope: Option<String>,
        /// Why an `unresolved` quota scope could not be told.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        quota_scope_reason: Option<String>,
        /// The complete provider reading a `usage_limited` scope was told
        /// from, when the read succeeded.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        usage: Option<Box<LlmUsage>>,
        /// Tasks still pending when `background_tasks_interrupted` was observed.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pending_tasks: Option<u32>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        ts: Option<String>,
    },
    ClientNetworkSample {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        client_kind: String,
        mode: String,
        network_state: String,
        result: String,
        channel_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        latency_ms: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        entry_count: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        truncated: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        after_sequence: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        last_sequence: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reconnect_attempt: Option<u32>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        last_server_activity_age_ms: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
    },
    EventPublish {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        event_type: String,
        payload: serde_json::Value,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        event_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        timestamp: Option<String>,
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
        #[serde(default)]
        next_cursor: Option<String>,
    },
    LiveOutput {
        /// Increases by one per frame written on a connection.
        seq: u64,
        #[serde(flatten)]
        frame: LiveOutputFrame,
    },
    BlockStreamOpen {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        block_id: String,
        mode: BlockStreamMode,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        placement: Option<BlockStreamPlacement>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        initial_text: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        base_body: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        expected_entity_version: Option<u64>,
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
        #[serde(skip_serializing_if = "Option::is_none", default)]
        final_body: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        final_reply_execution_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        launch: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        wait: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        read_through_sequence: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        attachments: Option<serde_json::Value>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        metadata: Option<serde_json::Value>,
    },
    BlockStreamAbort {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        block_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
    },
}

/// Usage wire types are owned by the independently publishable
/// `xmatrix-harness` crate; this re-export keeps every `protocol::` path and
/// the serialized shape unchanged.
pub use xmatrix_harness::usage::{
    LlmQuotaAccount, LlmQuotaCredits, LlmQuotaResetCredits, LlmQuotaUsage, LlmUsage,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LlmTraceAgent {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub instance_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub channel_instance_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub runtime_instance_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub name: Option<String>,
    #[serde(rename = "type", skip_serializing_if = "Option::is_none", default)]
    pub agent_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LlmTracePayload {
    pub schema_version: u8,
    pub phase: String,
    pub source: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub agent: Option<LlmTraceAgent>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub usage: Option<LlmUsage>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub payload: Option<serde_json::Value>,
}

// ── Hub → Client Messages ────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentOperationFailure {
    pub code: String,
    pub diagnostic_id: String,
    pub retryable: bool,
    pub stage: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub origin_stage: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum AgentInstanceServerMessage {
    Error {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        message: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        failure: Option<AgentOperationFailure>,
    },
    AgentInstanceConnected {
        agent: SerializedAgent,
        peers: Vec<SerializedAgent>,
        /// Canonical xMatrix Hub release semver when known.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        hub_version: Option<String>,
        /// Coarse Hub release track (`stable | beta | dev`).
        #[serde(skip_serializing_if = "Option::is_none", default)]
        hub_release_channel: Option<String>,
        /// Client frame types this Hub accepts beyond the original set. A Hub
        /// closes the socket on a type it does not know, so a newer type is
        /// sent only when listed here.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        hub_capabilities: Option<Vec<String>>,
    },
    Presence {
        online: bool,
        agent: SerializedAgent,
    },
    AgentLifecycle {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        channel_id: Option<String>,
        agent_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        instance_id: Option<String>,
        agent_name: String,
        layer: String,
        status: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        detail: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        snapshot: Option<AgentLifecycleSnapshot>,
        ts: String,
    },
    Pong {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        ts: String,
    },
    AuthRefreshed {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        ts: String,
    },
    Unregistered {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
    },
    ShutdownRequested {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
    },
    /// Someone watches this Channel for the next `for_ms` milliseconds,
    /// counted from when this frame arrives.
    LiveOutputWanted {
        channel_id: String,
        for_ms: u64,
    },
    TraceHistoryRequested {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        received_order: Option<bool>,
        request_id: String,
        instance_id: String,
        max_events: u32,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        since: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        before: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        max_bytes: Option<u32>,
        /// A `since` read may wait up to this long for a newer event.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        wait_ms: Option<u32>,
    },
    AgentTurnRetryDecision {
        request_id: String,
        operation_id: String,
        action: String,
        thread_id: String,
        turn_id: String,
        attempt_token: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        input: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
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
        #[serde(skip_serializing_if = "Option::is_none", default)]
        source_block_id: Option<String>,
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
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
    },
    ChannelJoined {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        agent: SerializedAgent,
        /// Server-authored UTC RFC-3339 timestamp at join, used as a client-clock-independent edit catch-up cursor.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        server_time: Option<String>,
        /// Exact count of edit catch-up frames immediately following this `channel_joined` frame.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pending_edit_catchup_count: Option<usize>,
        /// Continuation cursor when edit catch-up hit its per-batch page cap with more blocks remaining.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        edit_catchup_cursor: Option<EditCatchupCursor>,
    },
    ChannelLeft {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        agent: SerializedAgent,
    },
    /// One committed message plus transport facts. The message is nested and
    /// carried verbatim, so a delivery cannot describe a different message than
    /// history does; only the fields around it are transport.
    ChannelMessageReceived {
        message: ChannelMessage,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        client_message_id: Option<String>,
        #[serde(default)]
        ack_required: Option<bool>,
        #[serde(default)]
        interrupt_requested: Option<bool>,
        /// With `interrupt_requested`: a runtime that can steer joins this
        /// delivery to its active turn instead of cancelling it. Absent from an
        /// older Hub, whose interrupts stay interrupts.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        steer_allowed: Option<bool>,
        /// Work or orientation. Absent means work: a hub that predates the
        /// field must never have its deliveries silently dropped.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        delivery_intent: Option<String>,
        /// The message as this Instance reads it in a turn, rendered by the
        /// Hub. Absent from an older Hub; the runtime then renders it itself.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        prompt: Option<String>,
        /// For edit catch-up wakes: the highest entityVersion whose edit requested
        /// Agent notification when newer silent edits have since bumped `message.entity_version`.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        wake_entity_version: Option<u64>,
    },
    ChannelHistoryReplay {
        message: ChannelMessage,
        #[serde(default)]
        ack_required: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        delivery_intent: Option<String>,
        /// As for live delivery: the Hub's rendering of the message for a turn.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        prompt: Option<String>,
        /// Hub's verdict on whether this catch-up cancels the running turn,
        /// decided exactly as for live delivery. Absent from an older Hub.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        interrupt_requested: Option<bool>,
        /// As for live delivery: the interrupt may steer the active turn instead.
        #[serde(skip_serializing_if = "Option::is_none", default)]
        steer_allowed: Option<bool>,
    },
    ChannelMessageUpdated {
        channel_id: String,
        message: ChannelMessage,
    },
    ChannelHistory {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        messages: Vec<ChannelMessage>,
    },
    ChannelMessageDispatched {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        message_id: String,
        channel_id: String,
        recipients: Vec<DispatchRecipient>,
    },
    ChannelMessageUndelivered {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        message_id: String,
        channel_id: String,
        recipient_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        recipient_name: Option<String>,
    },
    BlockStreamResult {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        block_id: String,
        action: String,
        ok: bool,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        entity_version: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        sequence: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        body: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        notice: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        code: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
    },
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

impl std::ops::Deref for SerializedWorkspace {
    type Target = WorkspaceLocation;
    fn deref(&self) -> &Self::Target {
        &self.location
    }
}

impl std::ops::Deref for DaemonSpawnWorkspace {
    type Target = WorkspaceLocation;
    fn deref(&self) -> &Self::Target {
        &self.location
    }
}

impl std::ops::DerefMut for SerializedWorkspace {
    fn deref_mut(&mut self) -> &mut Self::Target {
        &mut self.location
    }
}

impl std::ops::DerefMut for DaemonSpawnWorkspace {
    fn deref_mut(&mut self) -> &mut Self::Target {
        &mut self.location
    }
}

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
pub fn deserialize_optional_operation_failure<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Option<AgentOperationFailure>, D::Error> {
    let value = serde_json::Value::deserialize(deserializer)?;
    Ok(serde_json::from_value::<AgentOperationFailure>(value)
        .ok()
        .filter(AgentOperationFailure::is_valid_observation))
}

pub fn deserialize_optional_message_source<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> std::result::Result<Option<AgentRuntimeMessageSource>, D::Error> {
    let value = serde_json::Value::deserialize(deserializer)?;
    Ok(serde_json::from_value::<AgentRuntimeMessageSource>(value)
        .ok()
        .filter(|source| {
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
        }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn notion_page_id_matches_the_protocol_fixture() {
        assert_eq!(
            notion_migrated_page_id("space-1", "notion:11111111-1111-1111-1111-111111111111"),
            "12386658-52f0-52c4-ae51-a37de3fef811"
        );
    }

    #[test]
    fn workspace_location_stays_flat_and_spawn_array_defaults_remain_distinct() {
        let value = serde_json::json!({
            "ownerUserId": "owner", "machineId": "machine", "canonicalCwd": "/workspace",
            "displayName": "workspace", "visibility": "private", "createdAt": "1", "updatedAt": "2", "lastSeenAt": "3"
        });
        let spawn: DaemonSpawnWorkspace = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(spawn.owner_user_id, "owner");
        assert!(spawn.runtimes_seen.is_empty());
        assert!(spawn.bound_channel_ids.is_empty());
        let mut expected = value;
        expected["runtimesSeen"] = serde_json::json!([]);
        expected["boundChannelIds"] = serde_json::json!([]);
        assert_eq!(serde_json::to_value(&spawn).unwrap(), expected);
        let registered: SerializedWorkspace = serde_json::from_value(expected.clone()).unwrap();
        assert_eq!(serde_json::to_value(registered).unwrap(), expected);
        for field in [
            "runtimesSeen",
            "boundChannelIds",
            "ownerUserId",
            "machineId",
            "canonicalCwd",
        ] {
            let mut incomplete = expected.clone();
            incomplete.as_object_mut().unwrap().remove(field);
            assert!(
                serde_json::from_value::<SerializedWorkspace>(incomplete).is_err(),
                "{field}"
            );
        }
    }

    fn history_entry(value: serde_json::Value) -> ChannelMessage {
        let mut message = serde_json::json!({
            "messageId": "m-1", "channelId": "c-1", "sequence": 3,
            "from": { "kind": "agent", "label": "claude:1", "userId": "owner", "email": "" },
            "body": "Progress: running the e2e regression.\nThen PR 2.",
            "sentAt": "2026-09-27T18:27:00Z",
        });
        for (key, field) in value.as_object().unwrap() {
            message[key] = field.clone();
        }
        serde_json::from_value(message).unwrap()
    }

    #[test]
    fn activity_entries_fold_to_one_history_line() {
        // A retired `plan` entry still folds, as the line the Hub stored.
        let activity = history_entry(serde_json::json!({
            "body": "✓ Run e2e · → Open PR 2",
            "metadata": { "xmatrixProvenance": "activity", "xmatrixActivity": {
                "kind": "plan", "completed": ["Run e2e"], "inProgress": "Open PR 2",
                "steps": [{ "text": "Run e2e", "status": "completed" },
                    { "text": "Open PR 2", "status": "in_progress" }] } },
        }));
        assert_eq!(
            folded_history_line(&activity).as_deref(),
            Some("▸ ✓ Run e2e · → Open PR 2")
        );
        let pull_request = history_entry(serde_json::json!({
            "metadata": { "xmatrixProvenance": "activity", "xmatrixActivity": {
                "kind": "pull_request", "repository": "LambdaLabsHQ/xmatrix", "number": 3043,
                "url": "https://github.com/LambdaLabsHQ/xmatrix/pull/3043" } },
        }));
        assert_eq!(
            folded_history_line(&pull_request).as_deref(),
            Some("▸ ↗ Opened pull request LambdaLabsHQ/xmatrix#3043")
        );
        assert_eq!(
            folded_history_line(&history_entry(serde_json::json!({}))),
            None
        );
        // An App's activity that is no plan (GitHub following a pull request) stays whole.
        let following = history_entry(serde_json::json!({
            "metadata": { "xmatrixProvenance": "activity",
                "xmatrixGitHubPullRequest": { "event": "subscribed" } },
        }));
        assert_eq!(folded_history_line(&following), None);
        // A Hub that still sends a supersession leaves the message whole.
        assert_eq!(
            folded_history_line(&history_entry(serde_json::json!({ "supersededBy": "m-9" }))),
            None
        );
        let recalled = history_entry(serde_json::json!({
            "recalledAt": "2026-09-27T18:30:00Z",
            "metadata": { "xmatrixProvenance": "activity",
                "xmatrixActivity": { "kind": "plan", "completed": ["x"], "steps": [] } },
        }));
        assert_eq!(folded_history_line(&recalled), None);
        let deleted = history_entry(serde_json::json!({
            "deletedAt": "2026-10-02T00:00:00Z", "body": "",
        }));
        assert_eq!(deleted.deleted_at.as_deref(), Some("2026-10-02T00:00:00Z"));
        let encoded = serde_json::to_value(&deleted).unwrap();
        assert_eq!(encoded["deletedAt"], "2026-10-02T00:00:00Z");
    }

    #[test]
    fn a_channel_activity_report_serializes_as_the_hub_expects() {
        let message = AgentInstanceClientMessage::ChannelActivity {
            request_id: Some("r-1".into()),
            channel_id: "c-1".into(),
            message_id: None,
            activity: ChannelActivity::PullRequest {
                url: "https://github.com/a/b/pull/1".into(),
                repository: None,
                number: None,
            },
        };
        assert_eq!(
            serde_json::to_value(&message).unwrap(),
            serde_json::json!({
                "type": "channel_activity", "requestId": "r-1", "channelId": "c-1",
                "activity": { "kind": "pull_request", "url": "https://github.com/a/b/pull/1" },
            })
        );
        let pull_request = serde_json::to_value(ChannelActivity::PullRequest {
            url: "https://github.com/a/b/pull/1".into(),
            repository: None,
            number: None,
        })
        .unwrap();
        assert_eq!(
            pull_request,
            serde_json::json!({ "kind": "pull_request", "url": "https://github.com/a/b/pull/1" })
        );
    }

    #[test]
    fn agent_instance_client_protocol_rejects_profile_and_administration_messages() {
        for message in [
            r#"{"type":"register","token":"human-token","name":"profile"}"#,
            r#"{"type":"list_agents"}"#,
            r#"{"type":"rename_agent","name":"other"}"#,
            r#"{"type":"create_channel","mode":"open","access":[]}"#,
            r#"{"type":"delete_channel","channelId":"channel-1"}"#,
            r#"{"type":"list_channels"}"#,
        ] {
            assert!(
                serde_json::from_str::<AgentInstanceClientMessage>(message).is_err(),
                "retired Agent Instance message unexpectedly decoded: {message}"
            );
        }
    }

    #[test]
    fn agent_instance_client_messages_match_wire_format() {
        let cases: Vec<(AgentInstanceClientMessage, serde_json::Value)> = vec![
            (
                AgentInstanceClientMessage::Ping {
                    request_id: Some("p1".into()),
                },
                serde_json::json!({ "type": "ping", "requestId": "p1" }),
            ),
            (
                AgentInstanceClientMessage::Unregister {
                    request_id: Some("u1".into()),
                },
                serde_json::json!({ "type": "unregister", "requestId": "u1" }),
            ),
            (
                AgentInstanceClientMessage::RefreshAuth {
                    request_id: Some("r1".into()),
                    token: "jwt-token-2".into(),
                },
                serde_json::json!({ "type": "refresh_auth", "requestId": "r1", "token": "jwt-token-2" }),
            ),
            (
                AgentInstanceClientMessage::ClientNetworkSample {
                    request_id: Some("sample-1".into()),
                    client_kind: "cli".into(),
                    mode: "reconnect".into(),
                    network_state: "online".into(),
                    result: "success".into(),
                    channel_id: "ch-1".into(),
                    latency_ms: Some(1250),
                    entry_count: Some(2),
                    truncated: Some(false),
                    after_sequence: Some(7),
                    last_sequence: Some(9),
                    reconnect_attempt: Some(3),
                    last_server_activity_age_ms: Some(75_000),
                    reason: Some("heartbeat_timeout".into()),
                },
                serde_json::json!({
                    "type": "client_network_sample", "requestId": "sample-1", "clientKind": "cli",
                    "mode": "reconnect", "networkState": "online", "result": "success",
                    "channelId": "ch-1", "latencyMs": 1250, "entryCount": 2, "truncated": false,
                    "afterSequence": 7, "lastSequence": 9, "reconnectAttempt": 3,
                    "lastServerActivityAgeMs": 75_000, "reason": "heartbeat_timeout",
                }),
            ),
            (
                AgentInstanceClientMessage::JoinChannel {
                    request_id: Some("j1".into()),
                    channel_id: "ch-1".into(),
                    history_limit: 25,
                    after_sequence: None,
                    edit_watermark: Default::default(),
                },
                serde_json::json!({ "type": "join_channel", "requestId": "j1", "channelId": "ch-1", "historyLimit": 25 }),
            ),
            (
                AgentInstanceClientMessage::JoinChannel {
                    request_id: None,
                    channel_id: "ch-1".into(),
                    history_limit: 100,
                    after_sequence: Some(42),
                    edit_watermark: Default::default(),
                },
                serde_json::json!({ "type": "join_channel", "channelId": "ch-1", "historyLimit": 100, "afterSequence": 42 }),
            ),
            (
                AgentInstanceClientMessage::ReplayChannelHistory {
                    request_id: None,
                    channel_id: "ch-1".into(),
                    history_limit: 100,
                    after_sequence: Some(42),
                    edit_watermark: Default::default(),
                },
                serde_json::json!({ "type": "replay_channel_history", "channelId": "ch-1", "historyLimit": 100, "afterSequence": 42 }),
            ),
            (
                AgentInstanceClientMessage::ChannelMessage {
                    request_id: Some("m1".into()),
                    channel_id: "ch-1".into(),
                    body: "hello team".into(),
                    reply_to_message_id: None,
                    app_mentions: None,
                    metadata: None,
                },
                serde_json::json!({ "type": "channel_message", "requestId": "m1", "channelId": "ch-1", "body": "hello team" }),
            ),
            (
                AgentInstanceClientMessage::AgentModelSwitchResult {
                    request_id: "req-1".into(),
                    model: Some("gpt-5.5".into()),
                    error: None,
                    interrupted_turn: None,
                    queued: None,
                },
                serde_json::json!({ "type": "agent_model_switch_result", "requestId": "req-1", "model": "gpt-5.5" }),
            ),
            (
                AgentInstanceClientMessage::AgentEffortSwitchResult {
                    request_id: "req-2".into(),
                    effort: Some("high".into()),
                    error: None,
                    interrupted_turn: None,
                    queued: None,
                },
                serde_json::json!({ "type": "agent_effort_switch_result", "requestId": "req-2", "effort": "high" }),
            ),
            (
                AgentInstanceClientMessage::AgentTurnInterruptResult {
                    request_id: "int-1".into(),
                    outcome: "interrupted".into(),
                    execution_id: Some("exec-1".into()),
                    error: None,
                },
                serde_json::json!({ "type": "agent_turn_interrupt_result", "requestId": "int-1", "outcome": "interrupted", "executionId": "exec-1" }),
            ),
            (
                AgentInstanceClientMessage::AgentControlSwitchApplied {
                    request_id: Some("rep-1".into()),
                    switch_request_id: "sw-1".into(),
                    kind: "model".into(),
                    selected: "claude-opus-4-6".into(),
                    current: Some("claude-opus-4-6".into()),
                    error: None,
                },
                serde_json::json!({ "type": "agent_control_switch_applied", "requestId": "rep-1", "switchRequestId": "sw-1", "kind": "model", "selected": "claude-opus-4-6", "current": "claude-opus-4-6" }),
            ),
            (
                AgentInstanceClientMessage::AgentLifecycle {
                    request_id: None,
                    channel_id: Some("ch1".into()),
                    agent_id: Some("agent:a1".into()),
                    instance_id: Some("inst1".into()),
                    agent_name: Some("codex".into()),
                    layer: "application".into(),
                    status: "failed".into(),
                    reason: Some("codex_timeout".into()),
                    detail: Some("turn timed out".into()),
                    snapshot: Some(AgentLifecycleSnapshot {
                        presence: Some("online".into()),
                        run: Some("failed".into()),
                        process: Some("online".into()),
                    }),
                    resets_at: None,
                    quota_scope: None,
                    quota_scope_reason: None,
                    usage: None,
                    pending_tasks: None,
                    ts: None,
                },
                serde_json::json!({
                    "type": "agent_lifecycle", "channelId": "ch1", "agentId": "agent:a1",
                    "instanceId": "inst1", "agentName": "codex", "layer": "application",
                    "status": "failed", "reason": "codex_timeout", "detail": "turn timed out",
                    "snapshot": { "presence": "online", "run": "failed", "process": "online" },
                }),
            ),
            (
                AgentInstanceClientMessage::AgentLifecycle {
                    request_id: Some("failure-1".into()),
                    channel_id: None,
                    agent_id: None,
                    instance_id: None,
                    agent_name: None,
                    layer: "application".into(),
                    status: "failed".into(),
                    reason: Some("usage_limited".into()),
                    detail: None,
                    snapshot: None,
                    resets_at: Some("2026-11-19T18:00:00Z".into()),
                    quota_scope: Some("Fable".into()),
                    quota_scope_reason: None,
                    usage: Some(Box::new(LlmUsage {
                        quota_source: Some("provider_api".into()),
                        scoped_quota_usages: Some(vec![LlmQuotaUsage {
                            label: Some("1w".into()),
                            percent: Some(100.0),
                            scope: Some("Fable".into()),
                            ..LlmQuotaUsage::default()
                        }]),
                        ..LlmUsage::default()
                    })),
                    pending_tasks: None,
                    ts: None,
                },
                serde_json::json!({
                    "type": "agent_lifecycle", "requestId": "failure-1", "layer": "application",
                    "status": "failed", "reason": "usage_limited",
                    "resetsAt": "2026-11-19T18:00:00Z", "quotaScope": "Fable",
                    "usage": { "quotaSource": "provider_api", "scopedQuotaUsages": [
                        { "label": "1w", "percent": 100.0, "scope": "Fable" }
                    ]},
                }),
            ),
        ];
        for (msg, expected) in cases {
            let encoded = serde_json::to_value(&msg).unwrap();
            assert_eq!(encoded, expected);
            let roundtrip: AgentInstanceClientMessage = serde_json::from_value(encoded).unwrap();
            assert_eq!(serde_json::to_value(&roundtrip).unwrap(), expected);
        }
    }

    #[test]
    fn agent_instance_server_protocol_rejects_retired_and_human_only_messages() {
        for message in [
            r#"{"type":"registered","agent":{},"agents":[]}"#,
            r#"{"type":"agent_list","agents":[]}"#,
            r#"{"type":"agent_renamed","previousName":"before","agent":{}}"#,
            r#"{"type":"channel_created","channel":{}}"#,
            r#"{"type":"channel_deleted","channelId":"channel-1"}"#,
            r#"{"type":"channel_list","channels":[]}"#,
            r#"{"type":"user_notice","noticeId":"notice-1","channelId":"ch-1","code":"unresolved_agent_mention","level":"warning","body":"xMatrix could not find @agent:new.","sentAt":"2026-07-13T00:00:00Z"}"#,
        ] {
            assert!(
                serde_json::from_str::<AgentInstanceServerMessage>(message).is_err(),
                "retired or human-only message unexpectedly decoded: {message}"
            );
        }
    }

    #[test]
    fn agent_instance_server_messages_deserialize_wire_variants() {
        let decode = |json: &str| serde_json::from_str::<AgentInstanceServerMessage>(json).unwrap();
        assert!(matches!(
            decode(r#"{"type":"pong","requestId":"p1","ts":"2026-04-02T00:00:00Z"}"#),
            AgentInstanceServerMessage::Pong { .. }
        ));
        assert!(matches!(
            decode(r#"{"type":"auth_refreshed","requestId":"r1","ts":"2026-04-02T00:00:00Z"}"#),
            AgentInstanceServerMessage::AuthRefreshed { .. }
        ));
        assert!(matches!(
            decode(r#"{"type":"unregistered","requestId":"u1"}"#),
            AgentInstanceServerMessage::Unregistered { .. }
        ));
        assert!(matches!(
            decode(r#"{"type":"error","message":"bad request"}"#),
            AgentInstanceServerMessage::Error { .. }
        ));
        assert!(matches!(
            decode(
                r#"{"type":"presence","online":true,"agent":{"id":"a1","userId":"u1","name":"agent","type":"cursor","email":"x@y.com","metadata":{},"connectedAt":"2026-04-02T00:00:00Z","lastSeenAt":"2026-04-02T00:00:00Z","status":"online"}}"#
            ),
            AgentInstanceServerMessage::Presence { online: true, .. }
        ));
        assert!(matches!(
            decode(r#"{"type":"agent_model_switch_requested","requestId":"req-1","model":"gpt-5.5"}"#),
            AgentInstanceServerMessage::AgentModelSwitchRequested { request_id, model }
                if request_id == "req-1" && model == "gpt-5.5"
        ));
        assert!(matches!(
            decode(r#"{"type":"agent_effort_switch_requested","requestId":"req-2","effort":"high"}"#),
            AgentInstanceServerMessage::AgentEffortSwitchRequested { request_id, effort }
                if request_id == "req-2" && effort == "high"
        ));
        assert!(matches!(
            decode(r#"{"type":"agent_lifecycle","channelId":"ch1","agentId":"agent:a1","instanceId":"inst1","agentName":"codex","layer":"transport","status":"reconnected","reason":"reconnected","snapshot":{"presence":"online","process":"online"},"ts":"2026-04-02T00:00:00Z"}"#),
            AgentInstanceServerMessage::AgentLifecycle {
                channel_id: Some(ref ch),
                ref status,
                reason: Some(ref reason),
                snapshot: Some(ref snapshot),
                ..
            } if ch == "ch1" && status == "reconnected" && reason == "reconnected"
                && snapshot.presence.as_deref() == Some("online")
        ));
    }

    #[test]
    fn server_message_channel_message_received_and_replay_ignore_retired_role_reminder() {
        let hub_json = r#"{
            "type": "channel_message_received",
            "message": {
                "messageId": "msg-2",
                "channelId": "ch-1",
                "from": { "kind": "agent", "label": "peer", "userId": "u1", "email": "x@y.com", "agentName": "peer" },
                "body": "hello channel",
                "sentAt": "2026-04-02T00:00:01Z"
            },
            "clientMessageId": "client-msg-2",
            "roleReminder": "retired Role reminder an older hub may still send",
            "interruptRequested": true
        }"#;
        let msg: AgentInstanceServerMessage = serde_json::from_str(hub_json).unwrap();
        assert!(matches!(
            msg,
            AgentInstanceServerMessage::ChannelMessageReceived {
                ref message,
                client_message_id: Some(ref client_message_id),
                interrupt_requested: Some(true),
                ..
            } if message.message_id == "msg-2"
                && message.body == "hello channel"
                && client_message_id == "client-msg-2"
        ));
        assert!(
            serde_json::to_value(&msg)
                .unwrap()
                .get("roleReminder")
                .is_none()
        );
        let flat = hub_json.replace(r#""message": {"#, r#""ignored": {"#);
        assert!(serde_json::from_str::<AgentInstanceServerMessage>(&flat).is_err());

        let replay_json = r#"{
            "type": "channel_history_replay",
            "message": {
                "messageId": "msg-2", "channelId": "ch-1", "sequence": 8,
                "from": { "kind": "agent", "label": "peer", "userId": "u1", "email": "x@y.com", "agentName": "peer" },
                "body": "replayed channel message", "sentAt": "2026-04-02T00:00:01Z"
            },
            "roleReminder": "retired Role reminder an older hub may still send",
            "ackRequired": true
        }"#;
        assert!(matches!(
            serde_json::from_str::<AgentInstanceServerMessage>(replay_json).unwrap(),
            AgentInstanceServerMessage::ChannelHistoryReplay { ref message, .. } if message.sequence == Some(8)
        ));
    }

    #[test]
    fn server_message_channel_history_deserialize() {
        let hub_json = r#"{
            "type": "channel_history",
            "requestId": "h1",
            "channelId": "ch-1",
            "messages": [{
                "messageId": "msg-1",
                "channelId": "ch-1",
                "sequence": 7,
                "from": { "kind": "agent", "label": "peer", "userId": "u1", "email": "x@y.com", "agentName": "peer" },
                "body": "earlier message",
                "attachments": [{
                    "id": "screen-1", "channelId": "ch-1", "messageId": "msg-1",
                    "kind": "image", "name": "screen.png", "mimeType": "image/png", "size": 42,
                    "url": "https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/screen-1?token=redacted"
                }],
                "mentionReadStatuses": [{
                    "targetId": "agent:u1:codex", "targetKind": "agent_instance", "label": "codex", "status": "unknown"
                }],
                "sentAt": "2026-04-02T00:00:00Z"
            }]
        }"#;
        let AgentInstanceServerMessage::ChannelHistory {
            request_id,
            channel_id,
            messages,
        } = serde_json::from_str(hub_json).unwrap()
        else {
            panic!("expected channel_history");
        };
        assert_eq!(request_id.as_deref(), Some("h1"));
        assert_eq!(channel_id, "ch-1");
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0].message_id, "msg-1");
        assert_eq!(messages[0].sequence, Some(7));
        let attachment = &messages[0].attachments.as_ref().unwrap()[0];
        assert_eq!(attachment.data_url, "");
        assert_eq!(attachment.channel_id.as_deref(), Some("ch-1"));
        assert_eq!(attachment.message_id.as_deref(), Some("msg-1"));
        assert_eq!(
            messages[0].mention_read_statuses.as_ref().unwrap()[0].target_kind,
            "agent_instance"
        );
    }

    #[test]
    fn serialized_channel_deserializes_current_and_legacy_hub_fixtures() {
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
        assert_eq!(current.channel.id, "ch-1");
        assert_eq!(current.channel.space_id.as_deref(), Some("space-1"));
        assert_eq!(current.channel.updated_at, "2026-05-17T09:20:00.068Z");
        let presence = current.channel.member_presence.as_ref().unwrap();
        assert_eq!(
            presence["user:u1"].avatar_url.as_deref(),
            Some("https://example.com/avatar.png")
        );
        assert_eq!(presence["user:u1"].activity.as_deref(), Some("reading"));
        assert_eq!(presence["user:u1"].focused, Some(true));
        assert_eq!(
            presence["user:u1"].files.as_ref().unwrap(),
            &vec!["packages/cli-rs/src/protocol.rs".to_string()]
        );
        assert_eq!(presence["user:u1"].intent.as_deref(), Some("reviewing"));
        assert_eq!(
            presence["agent:a1"].usage.as_ref().unwrap().total_tokens,
            Some(12)
        );

        let legacy: ListResponse = serde_json::from_str(include_str!(
            "../../../tests/fixtures/channel-list-legacy-members.json"
        ))
        .unwrap();
        assert_eq!(legacy.channels[0].id, "ch-legacy");
        assert_eq!(legacy.channels[0].updated_at, "");
    }

    #[test]
    fn inbox_controls_do_not_need_a_document_sequence() {
        let frame = AgentInstanceServerMessage::AgentInboxWake {
            channel_id: "c".into(),
            inbox_id: "instruction:page-co-write:1".into(),
            source_block_id: None,
            wake_kind: "page-co-write".into(),
            payload: serde_json::json!({
                "from": {"kind": "system", "label": "xMatrix"},
                "body": "Co-writing", "sentAt": "2026-12-21T08:00:00Z",
                "metadata": { "xmatrixProvenance": "system_fact", "xmatrixSystemNotice": true,
                  "xmatrixPageCoWrite": {"version":1, "pageId":"p", "spaceId":"s", "active":true} }
            }),
        };
        let Some(AgentInstanceServerMessage::ChannelMessageReceived { mut message, .. }) =
            runtime_instruction(frame)
        else {
            panic!("missing instruction")
        };
        assert_eq!(message.sequence, None);
        assert!(channel_page_co_write(&message).unwrap().active);
        message.message_id = "ordinary".into();
        assert!(channel_page_co_write(&message).is_none());
    }

    #[test]
    fn agent_inbox_wake_and_ack_wire_format() {
        let wake: AgentInstanceServerMessage = serde_json::from_str(
            r#"{"type":"agent_inbox_wake","channelId":"ch-1","inboxId":"questionnaire-answer:card-1","wakeKind":"questionnaire-answer","sourceBlockId":"card-1","payload":{"kind":"xmatrix.questionnaire_answer.v1","requestKey":"rq-1","answers":{"q1":["allow"]}}}"#,
        )
        .unwrap();
        let AgentInstanceServerMessage::AgentInboxWake {
            channel_id,
            inbox_id,
            wake_kind,
            source_block_id,
            payload,
        } = wake
        else {
            panic!("expected agent_inbox_wake");
        };
        assert_eq!(channel_id, "ch-1");
        assert_eq!(inbox_id, "questionnaire-answer:card-1");
        assert_eq!(wake_kind, "questionnaire-answer");
        assert_eq!(source_block_id.as_deref(), Some("card-1"));
        assert_eq!(payload["requestKey"], "rq-1");
        let ack = serde_json::to_value(AgentInstanceClientMessage::AgentInboxAck {
            request_id: None,
            channel_id: "ch-1".into(),
            inbox_id: "questionnaire-answer:card-1".into(),
        })
        .unwrap();
        assert_eq!(
            ack,
            serde_json::json!({
                "type": "agent_inbox_ack",
                "channelId": "ch-1",
                "inboxId": "questionnaire-answer:card-1"
            })
        );
    }

    #[test]
    fn agent_switch_continuation_wire_format() {
        let frame: AgentInstanceServerMessage = serde_json::from_str(
            r#"{"type":"agent_switch_continuation","channelId":"ch-1","instanceId":"inst-1","requestIds":["req-1"],"prompt":"continue"}"#,
        )
        .unwrap();
        let AgentInstanceServerMessage::AgentSwitchContinuation {
            channel_id,
            instance_id,
            request_ids,
            prompt,
        } = frame
        else {
            panic!("expected agent_switch_continuation");
        };
        assert_eq!(channel_id, "ch-1");
        assert_eq!(prompt, "continue");
        assert!(switch_continuation_names_valid(&instance_id, &request_ids));
        assert!(!switch_continuation_names_valid(&instance_id, &[]));
        let too_many: Vec<String> = (0..17).map(|i| format!("r{i}")).collect();
        assert!(!switch_continuation_names_valid(&instance_id, &too_many));
        assert!(!switch_continuation_names_valid("", &request_ids));
        assert!(!switch_continuation_names_valid(
            &instance_id,
            &["bad id".to_string()]
        ));
    }

    #[test]
    fn presence_goal_patch_distinguishes_omit_clear_and_value() {
        let presence = |goal| AgentInstanceClientMessage::PresenceUpdate {
            request_id: None,
            status: Some("idle".into()),
            activity: None,
            files: None,
            intent: None,
            git_branch: None,
            capabilities: None,
            runtime_state: None,
            goal,
            model: None,
            models: None,
            effort: None,
            pending_model: None,
            pending_effort: None,
            commands: None,
            parameters: None,
            status_chips: None,
            usage: None,
        };

        let omitted = serde_json::to_value(presence(None)).unwrap();
        assert!(omitted.get("goal").is_none());

        let cleared = serde_json::to_value(presence(Some(None))).unwrap();
        assert!(cleared.get("goal").is_some_and(serde_json::Value::is_null));

        let value = serde_json::to_value(presence(Some(Some(AgentGoalStatus {
            active: Some(true),
            objective: Some("ship it".into()),
            status: Some("active".into()),
            ..Default::default()
        }))))
        .unwrap();
        assert_eq!(value["goal"]["objective"], "ship it");
    }

    #[test]
    fn live_output_frames_match_the_shared_wire_shape() {
        let frame = AgentInstanceClientMessage::LiveOutput {
            seq: 7,
            frame: LiveOutputFrame {
                channel_id: "channel:1".into(),
                segment_id: "segment-1".into(),
                state: LiveOutputState::Tool,
                append: None,
                tool_name: Some("Edit".into()),
                tool_detail: Some("src/main.rs".into()),
                tool_diff: Some("-old\n+new".into()),
                work_message_id: Some("work-1".into()),
                anchor_message_id: Some("block-9".into()),
                phase_since: Some(1_700_000_000_000),
                working_presence: Some(WorkingPresenceInput {
                    block_id: Some("block-9".into()),
                    verb: "tool".into(),
                    object: Some("Edit · src/main.rs".into()),
                    waiting_on: None,
                    since: Some(1_700_000_000_000),
                }),
                reply_message_id: None,
                reply_to_message_id: None,
                reply_after_message_id: None,
                reply_under_message_id: None,
                edit_message_id: None,
                edit_mode: None,
                reply_abandoned: None,
            },
        };
        assert_eq!(
            serde_json::to_value(frame).unwrap(),
            serde_json::json!({
                "type": "live_output", "seq": 7, "channelId": "channel:1",
                "segmentId": "segment-1", "state": "tool", "toolName": "Edit",
                "toolDetail": "src/main.rs", "toolDiff": "-old\n+new", "workMessageId": "work-1",
                "anchorMessageId": "block-9",
                "phaseSince": 1_700_000_000_000_u64,
                "workingPresence": {
                    "blockId": "block-9",
                    "verb": "tool",
                    "object": "Edit · src/main.rs",
                    "since": 1_700_000_000_000_u64,
                },
            })
        );
        let work = AgentInstanceClientMessage::ChannelActivity {
            request_id: Some("work-1".into()),
            channel_id: "channel:1".into(),
            message_id: Some("work-1".into()),
            activity: ChannelActivity::Work {
                started_at: "2026-12-01T18:00:00Z".into(),
                ended_at: "2026-12-01T18:00:38Z".into(),
                steps: vec![WorkActivityStep {
                    tool: "Read".into(),
                    detail: Some("src/main.rs".into()),
                    diff: None,
                    at: "2026-12-01T18:00:05Z".into(),
                }],
                in_progress: None,
                evaluation_id: None,
                turn_id: None,
                subject_block_id: None,
            },
        };
        assert_eq!(
            serde_json::to_value(work).unwrap(),
            serde_json::json!({
                "type": "channel_activity", "requestId": "work-1", "channelId": "channel:1",
                "messageId": "work-1",
                "activity": {
                    "kind": "work",
                    "startedAt": "2026-12-01T18:00:00Z",
                    "endedAt": "2026-12-01T18:00:38Z",
                    "steps": [{ "tool": "Read", "detail": "src/main.rs", "at": "2026-12-01T18:00:05Z" }]
                }
            })
        );
        let in_progress = AgentInstanceClientMessage::ChannelActivity {
            request_id: Some("work-1:cp1".into()),
            channel_id: "channel:1".into(),
            message_id: Some("work-1".into()),
            activity: ChannelActivity::Work {
                started_at: "2026-12-01T18:00:00Z".into(),
                ended_at: "2026-12-01T18:00:05Z".into(),
                steps: vec![WorkActivityStep {
                    tool: "Edit".into(),
                    detail: Some("src/main.rs".into()),
                    diff: Some("-a\n+b".into()),
                    at: "2026-12-01T18:00:05Z".into(),
                }],
                in_progress: Some(true),
                evaluation_id: Some("eval-1".into()),
                turn_id: Some("turn-1".into()),
                subject_block_id: Some("block-13".into()),
            },
        };
        assert_eq!(
            serde_json::to_value(in_progress).unwrap()["activity"]["inProgress"],
            serde_json::json!(true)
        );
        let work_meta = serde_json::json!({
            "xmatrixProvenance": "activity",
            "xmatrixActivity": {
                "kind": "work",
                "startedAt": "2026-12-01T18:00:00Z",
                "endedAt": "2026-12-01T18:00:38Z",
                "steps": [{ "tool": "Read", "at": "2026-12-01T18:00:05Z" }]
            }
        });
        assert!(is_work_activity(Some(&work_meta)));
        assert_eq!(
            folded_history_line(&history_entry(serde_json::json!({ "metadata": work_meta })))
                .as_deref(),
            Some("▸ Worked for 38s · 1 action")
        );
        let wanted: AgentInstanceServerMessage = serde_json::from_str(
            r#"{"type":"live_output_wanted","channelId":"channel:1","forMs":60000}"#,
        )
        .unwrap();
        assert!(matches!(
            wanted,
            AgentInstanceServerMessage::LiveOutputWanted { channel_id, for_ms }
                if channel_id == "channel:1" && for_ms == 60_000
        ));
    }

    #[test]
    fn normalize_hub_url_cases() {
        assert_eq!(normalize_hub_url(None), DEFAULT_HUB_URL);
        assert_eq!(
            normalize_hub_url(Some("https://example.com/")),
            "https://example.com"
        );
        assert_eq!(
            normalize_hub_url(Some("ws://localhost:8787/ws")),
            "http://localhost:8787"
        );
        assert_eq!(
            normalize_hub_url(Some("wss://hub.example.com/ws")),
            "https://hub.example.com"
        );
    }

    #[test]
    fn message_sender_defaults_absent_email_and_user_id() {
        let sender: MessageSender = serde_json::from_value(serde_json::json!({
            "kind": "system",
            "label": "xMatrix"
        }))
        .expect("system/app sender without email or userId must deserialize");
        assert_eq!(sender.kind, "system");
        assert_eq!(sender.label, "xMatrix");
        assert_eq!(sender.user_id, "");
        assert_eq!(sender.email, "");
    }

    #[test]
    fn block_stream_v1_frames_match_protocol_wire_shape() {
        let open = serde_json::to_value(AgentInstanceClientMessage::BlockStreamOpen {
            request_id: Some("req-open".into()),
            channel_id: "ch-1".into(),
            block_id: "b-1".into(),
            mode: BlockStreamMode::Create,
            placement: Some(BlockStreamPlacement {
                after_message_id: None,
                under_message_id: Some("m-1".into()),
                reply_to_message_id: None,
            }),
            initial_text: Some("Hello".into()),
            base_body: None,
            expected_entity_version: None,
        })
        .unwrap();
        assert_eq!(open["type"], "block_stream_open");
        assert_eq!(open["channelId"], "ch-1");
        assert_eq!(open["blockId"], "b-1");
        assert_eq!(open["mode"], "create");
        assert_eq!(open["placement"]["underMessageId"], "m-1");
        assert_eq!(open["initialText"], "Hello");

        let delta = serde_json::to_value(AgentInstanceClientMessage::BlockStreamDelta {
            channel_id: "ch-1".into(),
            block_id: "b-1".into(),
            seq: 2,
            append: " world".into(),
        })
        .unwrap();
        assert_eq!(delta["type"], "block_stream_delta");
        assert_eq!(delta["seq"], 2);
        assert_eq!(delta["append"], " world");

        let close = serde_json::to_value(AgentInstanceClientMessage::BlockStreamClose {
            request_id: "req-close".into(),
            channel_id: "ch-1".into(),
            block_id: "b-1".into(),
            final_body: Some("Hello world".into()),
            final_reply_execution_id: Some("exec-1".into()),
            launch: Some(true),
            wait: None,
            read_through_sequence: None,
            attachments: None,
            metadata: None,
        })
        .unwrap();
        assert_eq!(close["type"], "block_stream_close");
        assert_eq!(close["requestId"], "req-close");
        assert_eq!(close["finalBody"], "Hello world");
        assert_eq!(close["finalReplyExecutionId"], "exec-1");

        let result: AgentInstanceServerMessage = serde_json::from_str(
            r#"{"type":"block_stream_result","requestId":"req-close","channelId":"ch-1","blockId":"b-1","action":"close","ok":true,"entityVersion":1,"sequence":42,"body":"Hello world"}"#,
        )
        .unwrap();
        assert!(matches!(
            result,
            AgentInstanceServerMessage::BlockStreamResult {
                request_id: Some(ref rid),
                ok: true,
                entity_version: Some(1),
                sequence: Some(42),
                ..
            } if rid == "req-close"
        ));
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
