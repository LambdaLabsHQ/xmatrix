use serde::{Deserialize, Serialize};

use crate::protocol::{AgentGoalStatus, ChannelAttachment, DaemonSpawnWorkspace};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerializedMachineDaemon {
    pub id: String,
    pub user_id: String,
    pub name: String,
    pub email: String,
    pub metadata: serde_json::Value,
    pub connected_at: String,
    pub last_seen_at: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub paused: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub paused_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub paused_by: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub machine_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub hostname: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub daemon_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub cli_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub app_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineSpawnContext {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub requested_model: Option<String>,
    /// On the runtime's default model: a model from the runtime's own catalog
    /// to start on instead, as a live `/model` would switch to it. It is not an
    /// admitted model resource, so it never comes from the registration binding.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub preferred_model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub requested_effort: Option<String>,
    /// A summon naming a repository that starts in a managed directory
    /// (`managed_repo_launch_v1`): the repository the Run checks out first.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub checkout_repo: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub requested_parameters: Option<std::collections::BTreeMap<String, String>>,
    #[serde(
        skip_serializing_if = "Option::is_none",
        default,
        deserialize_with = "crate::protocol::deserialize_optional_message_source"
    )]
    pub initial_message_source: Option<crate::protocol::AgentRuntimeMessageSource>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub goal: Option<AgentGoalStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineStartupStep {
    pub phase: String,
    pub at_millis: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineConnectionRetry {
    pub attempt: u32,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub kind: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub next_attempt_at_millis: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineRunSnapshotItem {
    #[serde(
        skip_serializing_if = "Option::is_none",
        default,
        deserialize_with = "crate::protocol::deserialize_optional_execution_snapshot"
    )]
    pub task_execution: Option<crate::protocol::AgentRuntimeExecutionSnapshot>,
    #[serde(
        skip_serializing_if = "Option::is_none",
        default,
        deserialize_with = "crate::protocol::deserialize_optional_operation_failure"
    )]
    pub operation_failure: Option<crate::protocol::AgentOperationFailure>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub wrapper_version: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub startup_steps: Vec<MachineStartupStep>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub connection_retry: Option<MachineConnectionRetry>,
    /// Safe presentation evidence; never a grant or Run lifecycle command.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub status_phase: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub wrapper_ready_at_millis: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub run_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub execution_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub agent_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub agent_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub pid: Option<u32>,
}

/// Exact Authority lease evidence. Hosts may echo it on the matching completion and,
/// for spawn commands, lease renewal so Runtime can recover across hibernation
/// without weakening the lease fence.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineDaemonCommandLease {
    pub lease_owner: String,
    pub lease_generation: u64,
    pub entity_version: u64,
    pub daemon_epoch: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MachineWorktreeDisposition {
    #[serde(rename = "retain")]
    Retain,
    #[serde(rename = "abandon")]
    Abandon,
}

/// A handoff stop's request for the source's conversation, so a successor
/// of any harness or model can read what the predecessor saw and did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineHandoffContextRequest {
    /// The most text the exported entries may carry, summed over entries.
    pub max_chars: usize,
}

/// One turn of a predecessor's conversation in a harness-neutral form: the
/// vendor's tool-call blocks, reasoning and signatures are not carried.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineHandoffContextEntry {
    /// `summary` (what the harness compacted away), `user`, `assistant`,
    /// `tool_call` or `tool_result`.
    pub role: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool: Option<String>,
    pub text: String,
}

/// The predecessor's conversation as its machine exported it on a handoff
/// stop; the Hub hands it to the successor's spawn unchanged.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineHandoffContext {
    /// `xmatrix.handoff-context.v1`.
    pub format: String,
    /// `claude`, `codex` or `grok`; absent when no session was found.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub harness: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub session_id: Option<String>,
    #[serde(default)]
    pub entries: Vec<MachineHandoffContextEntry>,
    /// Entries left out to stay within the request's size.
    #[serde(default)]
    pub omitted_entries: usize,
    /// Why there is no conversation, when there is none.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub error: Option<String>,
}

/// Opaque offer returned on a handoff stop and forwarded to the successor's
/// spawn. Carries zero source code, diffs, filenames, or branch names: only
/// what the successor needs to pull the E2EE-encrypted package peer-to-peer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineHandoffPackageOffer {
    pub transfer_id: String,
    pub source_machine_id: String,
    /// Source machine's ephemeral X25519 public key (base64, 32 bytes).
    pub sender_public_key: String,
    /// Single-use peer authentication token (base64, 32 bytes).
    pub access_token: String,
    /// Direct TCP candidate addresses (`ip:port`) offered by the source machine.
    #[serde(default)]
    pub direct_endpoints: Vec<String>,
    /// Plaintext archive SHA-256 hex verified end-to-end after decryption.
    pub package_sha256: String,
    /// Plaintext archive size in bytes.
    pub package_bytes: u64,
    /// Number of repositories packaged.
    #[serde(default)]
    pub workspace_count: usize,
    /// ISO-8601 expiry timestamp after which the source discards the package.
    pub expires_at: String,
}

impl MachineWorktreeDisposition {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Retain => "retain",
            Self::Abandon => "abandon",
        }
    }
}

/// The launch-relevant slice of a harness preset, as the Hub sends it on
/// every spawn (`agentHarnessSpec` in `@xmatrix/protocol`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentHarnessSpec {
    pub id: String,
    pub runtime: String,
    pub agent_type: String,
    pub backend: String,
    #[serde(default)]
    pub default_args: Vec<String>,
    #[serde(default)]
    pub acp_args: Option<Vec<String>>,
    #[serde(default)]
    pub launcher_names: Vec<String>,
    #[serde(default)]
    pub classic_config_dirs: Vec<String>,
    #[serde(default)]
    pub install_hint: Option<String>,
}

/// Exactly what one launch adds for its access mode (`AgentAccessGrant` in
/// `@xmatrix/protocol`): the Hub resolves it from the harness preset and the
/// mode the machine's owner confirmed, and the owner is shown the same data.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentAccessGrant {
    /// `full` or `ask`.
    pub mode: String,
    /// Joined to the launcher's argv.
    #[serde(default)]
    pub args: Vec<String>,
    /// Set on the harness process.
    #[serde(default)]
    pub env: std::collections::BTreeMap<String, String>,
    /// Sent when the harness's native session starts.
    #[serde(default)]
    pub session: std::collections::BTreeMap<String, String>,
    /// xMatrix answers the harness's permission requests with allow.
    #[serde(default)]
    pub approves_requests: bool,
}

impl AgentAccessGrant {
    /// `args` followed by this grant's, none repeated.
    pub fn with_args(&self, args: &[String]) -> Vec<String> {
        let mut all = args.to_vec();
        all.extend(self.args.iter().filter(|arg| !args.contains(arg)).cloned());
        all
    }
}

/// Daemon capability: Hub may attach a freshly authorized `inlineAdmission`
/// directly to pushed `machine_spawn_agent` frames, eliminating the daemon's
/// `POST /api/daemon/command-admit-authorize` round trip.
pub const MACHINE_SPAWN_INLINE_AUTH_CAPABILITY: &str = "machine_spawn_inline_auth_v1";

/// Daemon capability: alongside `inlineAdmission`, Hub may attach a bounded
/// `inlineLaunchContext` on non-resume `machine_spawn_agent` push frames so the
/// wrapper skips its cold HTTP launch-context round trip.
pub const MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY: &str =
    "machine_spawn_inline_launch_context_v1";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineDaemonInlineSpawnAdmission {
    pub lease_until: String,
    pub token: String,
    #[serde(default)]
    pub expires_in: Option<u64>,
    #[serde(default)]
    pub principal: Option<serde_json::Value>,
}

/// Hub control intents understood by a Machine Daemon.
///
/// This protocol contains no Human presence or Agent Instance channel
/// lifecycle messages. A Machine Daemon owns only machine-local control-plane
/// work: spawn, stop, privileged-request resolution, and worktree cleanup.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum MachineDaemonCommand {
    MachineSpawnAgent {
        request_id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        registration: Option<crate::agent_registration::RegistrationLaunchBinding>,
        space_id: String,
        #[serde(default)]
        run_id: Option<String>,
        #[serde(default)]
        instance_id: Option<String>,
        #[serde(default)]
        launcher_id: Option<String>,
        #[serde(default)]
        materializer_id: Option<String>,
        #[serde(default)]
        execution_key: Option<String>,
        #[serde(default)]
        launch_id: Option<String>,
        workspace: DaemonSpawnWorkspace,
        #[serde(default)]
        management_space_id: Option<String>,
        channel_id: String,
        runtime: String,
        #[serde(default)]
        runtime_args: Option<Vec<String>>,
        #[serde(default)]
        agent_backend: Option<String>,
        #[serde(default)]
        agent_preset_id: Option<String>,
        /// The Hub's harness preset. The Hub is the only preset authority.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        harness: Option<AgentHarnessSpec>,
        #[serde(default)]
        agent_acp_args: Option<Vec<String>>,
        /// What this launch adds for its access mode. A Hub that predates the
        /// grant sends none, and the launch is the preset's full access.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        access: Option<AgentAccessGrant>,
        agent_name: String,
        #[serde(default)]
        identity_id: Option<String>,
        /// The registration's own instructions, delivered as the trusted
        /// initial prompt. The wire name predates the retired Role feature and
        /// is kept so older Hubs and daemons still agree on it. The retired
        /// `roleReminder`, `roleSkills`, `roleAppRequirements`, and
        /// `agentAvatarUrl` (the Role avatar) are not declared; this enum does
        /// not deny unknown fields, so an older Hub that still sends them is
        /// ignored rather than rejected.
        #[serde(default)]
        role_initial_prompt: Option<String>,
        /// Official Hub prompt documents; unknown fields are ignored by old daemons.
        #[serde(default)]
        bootstrap_prompts: Option<crate::bootstrap_prompts::BootstrapPrompts>,
        /// The registration's working mode, `autonomous` or `cautious`.
        /// Absent means autonomous, which is also what an older Hub gets.
        #[serde(default)]
        working_mode: Option<String>,
        /// The Space's rules page, which the Agent reads on demand.
        #[serde(default)]
        space_rules_page_id: Option<String>,
        /// Names of the apps connected to the Space, for the launch prompt.
        #[serde(default)]
        connected_apps: Vec<String>,
        #[serde(default)]
        resume: Option<bool>,
        #[serde(default)]
        resume_instance_id: Option<String>,
        #[serde(default)]
        resume_session_key: Option<String>,
        #[serde(default)]
        repo_identity: Option<String>,
        #[serde(default)]
        repo_key_id: Option<String>,
        #[serde(default)]
        slot_id: Option<String>,
        #[serde(default)]
        resume_worktree_bootstrap: Option<bool>,
        #[serde(default)]
        handoff_transfer: Option<bool>,
        #[serde(default)]
        handoff_source_instance_id: Option<String>,
        #[serde(default)]
        handoff_source_resume_session_key: Option<String>,
        /// The predecessor's conversation, exported by its machine as it
        /// stopped for this handoff.
        #[serde(default)]
        handoff_context: Option<MachineHandoffContext>,
        /// Opaque P2P E2EE workspace package offer from the source machine.
        #[serde(default)]
        handoff_package: Option<MachineHandoffPackageOffer>,
        #[serde(default)]
        context: Option<MachineSpawnContext>,
        #[serde(default)]
        goal: Option<AgentGoalStatus>,
        #[serde(default)]
        run_worktree: Option<bool>,
        #[serde(default)]
        remote_repo: Option<String>,
        /// Channel message that summoned this run. The prompt carries its text,
        /// so live delivery never acknowledges it; the wrapper acks this id once
        /// instead of replaying the message on every reconnect catch-up.
        #[serde(default)]
        source_message_id: Option<String>,
        prompt: String,
        #[serde(default)]
        attachments: Option<Vec<ChannelAttachment>>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
        #[serde(default)]
        inline_admission: Option<MachineDaemonInlineSpawnAdmission>,
        #[serde(default)]
        inline_launch_context: Option<serde_json::Value>,
    },
    MachineStopAgent {
        request_id: String,
        #[serde(default)]
        run_id: Option<String>,
        #[serde(default)]
        execution_key: Option<String>,
        #[serde(default)]
        agent_id: Option<String>,
        #[serde(default)]
        instance_id: Option<String>,
        #[serde(default)]
        resume_session_key: Option<String>,
        #[serde(default)]
        repo_identity: Option<String>,
        #[serde(default)]
        repo_key_id: Option<String>,
        #[serde(default)]
        slot_id: Option<String>,
        #[serde(default)]
        pid: Option<u32>,
        #[serde(default)]
        reason: Option<String>,
        #[serde(default)]
        preserve_instance_for_reborn: Option<bool>,
        #[serde(default)]
        worktree_disposition: Option<MachineWorktreeDisposition>,
        #[serde(default)]
        handoff_context: Option<MachineHandoffContextRequest>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineRequestResolve {
        #[serde(default)]
        request_id: Option<String>,
        daemon_request_id: String,
        decision: String,
        #[serde(default)]
        remember: Option<serde_json::Value>,
        #[serde(default)]
        secret_grant_id: Option<String>,
        resolved_by: String,
        #[serde(default)]
        resolved_by_label: Option<String>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineWorktreeCleanup {
        request_id: String,
        workspace: crate::protocol::WorkspaceRef,
        channel_id: String,
        scope_channel_id: String,
        worktree_path: String,
        #[serde(default)]
        branch: Option<String>,
        #[serde(default)]
        base_ref: Option<String>,
        reason: String,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineRecoverReply {
        request_id: String,
        run_id: String,
        instance_id: String,
        execution_key: String,
        channel_id: String,
        execution_id: String,
        #[serde(default)]
        message_id: Option<String>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineQuotaProbe {
        request_id: String,
        probe: MachineQuotaProbeRequest,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// Owner-approved work on one harness. It names only a preset and an
    /// action; the daemon runs the recipe compiled into it, never argv from Hub.
    MachineHarnessAction {
        request_id: String,
        preset_id: String,
        action: HarnessAction,
        /// Only on `login_finish`: the code the sign-in page showed the owner.
        #[serde(default)]
        code: Option<String>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// One bounded piece of text work for a harness: an instruction and the
    /// text it is about. The daemon starts the harness fresh, with no token,
    /// no tools and no channel, and reports the one piece of text it answers.
    MachineTextTask {
        request_id: String,
        preset_id: String,
        instruction: String,
        input: String,
        #[serde(default)]
        model: Option<String>,
        #[serde(default)]
        effort: Option<String>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// The Hub decided a resting Run has been idle long enough to sleep. The
    /// daemon verifies its own facts first: the Run still rests, with no task
    /// execution, background task or other activity for at least
    /// `idle_for_millis` by its own clock; only then does it end the process
    /// as a sleep. Otherwise it declines.
    MachineSleepAgent {
        request_id: String,
        run_id: String,
        execution_key: String,
        instance_id: String,
        idle_for_millis: u64,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// The owner asks for a recent tail of this daemon's own log, redacted on
    /// this machine, to preview before handing a conversation to support.
    MachineLogExcerpt {
        request_id: String,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// Full-duplex live voice over this Machine's local Codex subscription
    /// (`codex app-server` `thread/realtime/*` with WebRTC transport).
    MachineCodexVoice {
        request_id: String,
        session_id: String,
        action: String,
        #[serde(default)]
        sdp_offer: Option<String>,
        #[serde(default)]
        voice: Option<String>,
        #[serde(default)]
        instructions: Option<String>,
        #[serde(default)]
        brain_instructions: Option<String>,
        #[serde(default)]
        initial_items: Option<Vec<MachineCodexVoiceInitialItem>>,
        #[serde(default)]
        dynamic_tools: Option<Vec<MachineCodexVoiceDynamicTool>>,
        #[serde(default)]
        role: Option<String>,
        #[serde(default)]
        text: Option<String>,
        #[serde(default)]
        call_id: Option<String>,
        #[serde(default)]
        success: Option<bool>,
        #[serde(default)]
        after_seq: Option<u64>,
        #[serde(default)]
        wait_ms: Option<u64>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// The owner lists or reclaims the git worktrees on this Machine. Paths
    /// name trees from a listing; the daemon reclaims only trees it finds
    /// registered with git itself, behind its own gates.
    MachineWorktreeAction {
        request_id: String,
        action: WorktreeAction,
        /// Only on `reclaim`.
        #[serde(default)]
        paths: Option<Vec<String>>,
        #[serde(default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
}

/// The protocol's `LogExcerptResult`: `succeeded` with the redacted tail, or
/// `failed` with why.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineLogExcerptOutcome {
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub excerpt: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub error: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineCodexVoiceInitialItem {
    pub role: String,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineCodexVoiceDynamicTool {
    pub name: String,
    pub description: String,
    pub input_schema: serde_json::Value,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineCodexVoiceEvent {
    pub seq: u64,
    pub kind: String,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub item_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool: Option<String>,
}

/// The protocol's `CodexVoiceResult`: `ready` with WebRTC SDP answer,
/// `sent` for sideband context appends, `events` for sideband realtime events,
/// `voices` for the native Codex voice catalog, `stopped` for cleanup, or `failed`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineCodexVoiceOutcome {
    pub session_id: String,
    pub action: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub sdp_answer: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub thread_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub realtime_session_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub events: Option<Vec<MachineCodexVoiceEvent>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub next_seq: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub voices: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub default_voice: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub error: Option<String>,
}

/// What became of a `machine_text_task`: `completed` with the harness's
/// answer, `unavailable` when this Machine cannot run it, or `failed`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineTextTaskOutcome {
    pub preset_id: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WorktreeAction {
    List,
    Reclaim,
    AutoReclaimOn,
    AutoReclaimOff,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HarnessAction {
    Install,
    Update,
    Uninstall,
    AutoUpdateOn,
    AutoUpdateOff,
    Refresh,
    /// The preset's registry published a version this daemon has not seen.
    Release,
    /// Run the preset's official sign-in and answer with its URL and code.
    LoginStart,
    /// Connect the harness account rather than its third-party provider.
    LoginStartAccount,
    /// Hand the running sign-in the owner's code, if any, and wait for it.
    LoginFinish,
    LoginCancel,
    /// Run the preset's official non-interactive sign-out command and re-probe.
    Logout,
    /// Ask this one preset's program, now, whether it is installed and signed
    /// in, and answer with what it says. Nothing is changed or remembered.
    Check,
    /// Allow reading this harness's local sign-in on this machine to show its
    /// quota (a harness with no official quota interface), or stop it.
    QuotaAccessOn,
    QuotaAccessOff,
    /// Redeem one earned quota-reset credit through the harness's official
    /// protocol (Codex `account/rateLimitResetCredit/consume`).
    QuotaReset,
}

impl HarnessAction {
    xmatrix_action_names::harness_action_names!(
        LoginStart => "login_start",
        LoginStartAccount => "login_start_account",
        LoginFinish => "login_finish",
        LoginCancel => "login_cancel",
        Logout => "logout",
        Check => "check",
        QuotaAccessOn => "quota_access_on",
        QuotaAccessOff => "quota_access_off",
        QuotaReset => "quota_reset",
    );

    pub fn parse(value: &str) -> Option<Self> {
        serde_json::from_value(serde_json::Value::String(value.to_string())).ok()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HarnessActionStatus {
    Succeeded,
    Failed,
    Unsupported,
}

/// `item` and `inventory` are bounded harness inventory observations.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HarnessActionResult {
    pub preset_id: String,
    pub action: HarnessAction,
    pub status: HarnessActionStatus,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub exit_code: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub output_tail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub item: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub inventory: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub login: Option<HarnessLoginProgress>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HarnessLoginState {
    AwaitingUser,
    SignedIn,
    Failed,
    Cancelled,
}

/// Where a remote sign-in stands; the URL and code exist only while it waits.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HarnessLoginProgress {
    pub state: HarnessLoginState,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub flow: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub verification_uri: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub user_code: Option<String>,
}

/// A bounded, read-only request for the quota facts of idle local Profiles.
///
/// The daemon resolves each target strictly by local Profile id, reads the
/// provider quota that a spawn of that Profile would use, and echoes the
/// target's `configuration_digest` unchanged. It never starts a Run.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineQuotaProbeRequest {
    pub request_id: String,
    pub connection_epoch: u64,
    pub targets: Vec<MachineQuotaProbeTarget>,
    /// The Hub accepts a `label` on each window only when it sets this.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub window_labels: bool,
    /// The Hub accepts a result's `quotaAccount` only when it sets this.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub quota_account: bool,
    /// The probe checks a refusal: read the provider now rather than answer
    /// from a recent cached reading, which could only repeat what refused.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub fresh: bool,
    /// The Hub accepts an observed result with no windows (a prepaid account:
    /// only its balance and currency) only when it sets this.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub account_balance: bool,
    /// Accept a positive provider account verdict while plan windows are absent.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub account_verdict_only: bool,
    /// The Hub accepts a result's `scopedQuotaUsages` (windows that constrain
    /// only the models of their `scope`) only when it sets this; it then also
    /// accepts an observed result whose only windows are scoped.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub scoped_quota_usages: bool,
    /// The Hub accepts the reason `not_granted` (a harness read only under its
    /// owner's grant on this machine has none) only when it sets this.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub access_grants: bool,
    /// The Hub accepts `quotaAccount.resetCredits` only when it sets this.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub reset_credits: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineQuotaProbeTarget {
    /// The harness to read, as `registration:<harness>`.
    pub target_id: String,
    pub configuration_digest: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineQuotaProbeResultProbe {
    pub request_id: String,
    pub connection_epoch: u64,
    pub results: Vec<MachineQuotaProbeTargetResult>,
}

/// One target's outcome. `status` is `observed` or `unavailable`; an
/// `unavailable` result carries a `reason` and never fabricated numbers.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineQuotaProbeTargetResult {
    pub target_id: String,
    pub configuration_digest: String,
    pub status: String,
    /// The quota authority that produced the windows, e.g. `provider_api`.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub quota_source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub quota_observed_at: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub quota_usages: Vec<MachineQuotaProbeWindow>,
    /// Windows that constrain only the models of their `scope`, sent only
    /// when the probe asked for them. Present, even empty, on a reading that
    /// states them completely.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub scoped_quota_usages: Option<Vec<MachineQuotaProbeWindow>>,
    /// Whether the provider still serves the account, sent only when the
    /// probe asked for it.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub quota_account: Option<crate::protocol::LlmQuotaAccount>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineQuotaProbeWindow {
    pub percent: f64,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub reset_at: Option<String>,
    /// The provider's name for the window (`5h`, `1w`), sent only when the
    /// probe asked for window labels.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub label: Option<String>,
    /// The provider's name for what a scoped window constrains (`"Fable"`);
    /// only in `scoped_quota_usages`.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub scope: Option<String>,
}

/// Machine-local results and snapshots reported to the Hub.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum MachineDaemonReport {
    MachineCommandAdmitted {
        request_id: String,
        control_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        launch_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        channel_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        admitted_at: Option<String>,
        relay_lease: MachineDaemonCommandLease,
    },
    MachineQuotaProbeResult {
        request_id: String,
        probe: MachineQuotaProbeResultProbe,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineStandbyStatus {
        slots: Vec<MachineStandbySlotSummary>,
    },
    MachineHarnessActionResult {
        request_id: String,
        result: HarnessActionResult,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineTextTaskResult {
        request_id: String,
        result: MachineTextTaskOutcome,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// Whether the daemon put the Run to sleep, or why it declined.
    MachineSleepResult {
        request_id: String,
        run_id: String,
        execution_key: String,
        instance_id: String,
        slept: bool,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        reason: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineLogExcerptResult {
        request_id: String,
        result: MachineLogExcerptOutcome,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineCodexVoiceResult {
        request_id: String,
        result: MachineCodexVoiceOutcome,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    /// The protocol's `WorktreeActionResult`, built by the repo-pool inventory.
    MachineWorktreeActionResult {
        request_id: String,
        result: serde_json::Value,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineStopResult {
        request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        run_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        execution_key: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        agent_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        instance_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        resume_session_key: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        repo_identity: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        repo_key_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        slot_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        worktree_disposition: Option<MachineWorktreeDisposition>,
        ok: bool,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pid: Option<u32>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        cleanup_reason: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        handoff_context: Option<MachineHandoffContext>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        handoff_package: Option<MachineHandoffPackageOffer>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineRequestResolve {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        daemon_request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        machine_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        host_id: Option<String>,
        decision: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        remember: Option<serde_json::Value>,
    },
    MachineRequestResolveResult {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        daemon_request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        machine_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        host_id: Option<String>,
        ok: bool,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        status: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineRequestNotice {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        channel_id: String,
        body: String,
        metadata: serde_json::Value,
    },
    MachineRunExited {
        #[serde(
            skip_serializing_if = "Option::is_none",
            default,
            deserialize_with = "crate::protocol::deserialize_optional_execution_snapshot"
        )]
        task_execution: Option<crate::protocol::AgentRuntimeExecutionSnapshot>,
        #[serde(
            skip_serializing_if = "Option::is_none",
            default,
            deserialize_with = "crate::protocol::deserialize_optional_operation_failure"
        )]
        operation_failure: Option<crate::protocol::AgentOperationFailure>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        wrapper_version: Option<String>,
        #[serde(skip_serializing_if = "Vec::is_empty", default)]
        startup_steps: Vec<MachineStartupStep>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        connection_retry: Option<MachineConnectionRetry>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        wrapper_ready_at_millis: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        run_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        execution_key: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        agent_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        agent_name: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pid: Option<u32>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        status: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        exit_code: Option<i32>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        status_phase: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        run_status_detail: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        completed: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        delivered: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        stdout_log_path: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        stderr_log_path: Option<String>,
        /// `sleeping` when the daemon ended this idle Run so its Instance rests
        /// until the next Channel message (docs/instance-sleep.md §2).
        #[serde(skip_serializing_if = "Option::is_none", default)]
        rest_reason: Option<String>,
    },
    MachineRunSnapshot {
        #[serde(skip_serializing_if = "Option::is_none", default)]
        request_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        snapshot_complete: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        registry_connection_epoch: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        registry_sequence: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        captured_at: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        machine_resources: Option<serde_json::Value>,
        /// Minute samples kept since the last report, batched onto this one.
        #[serde(skip_serializing_if = "Vec::is_empty", default)]
        machine_resource_history: Vec<serde_json::Value>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        harness_inventory: Option<serde_json::Value>,
        /// What this daemon's own CLI update is doing (`MachineCliUpdateStatus`).
        #[serde(skip_serializing_if = "Option::is_none", default)]
        cli_update: Option<serde_json::Value>,
        runs: Vec<MachineRunSnapshotItem>,
    },
    MachineSpawnResult {
        request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        launch_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        run_id: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        execution_key: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        instance_id: Option<String>,
        machine_id: String,
        canonical_cwd: String,
        channel_id: String,
        agent_name: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        identity_id: Option<String>,
        ok: bool,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        spawned_at: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        registry_connection_epoch: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        registry_sequence: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        pid: Option<u32>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        metadata: Option<serde_json::Value>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineSpawnAuthRequired {
        request_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        run_id: Option<String>,
        channel_id: String,
        agent_name: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        identity_id: Option<String>,
        verification_uri_complete: String,
        user_code: String,
        expires_in: u64,
    },
    MachineWorktreeCleanupResult {
        request_id: String,
        workspace: crate::protocol::WorkspaceRef,
        channel_id: String,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        scope_channel_id: Option<String>,
        ok: bool,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        removed: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        needs_cleanup: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        error: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
    MachineRecoverReplyResult {
        request_id: String,
        run_id: String,
        instance_id: String,
        execution_key: String,
        channel_id: String,
        execution_id: String,
        ok: bool,
        result: serde_json::Value,
        #[serde(skip_serializing_if = "Option::is_none", default)]
        relay_lease: Option<MachineDaemonCommandLease>,
    },
}

impl MachineDaemonCommand {
    pub fn relay_lease(&self) -> Option<&MachineDaemonCommandLease> {
        match self {
            Self::MachineSpawnAgent { relay_lease, .. }
            | Self::MachineStopAgent { relay_lease, .. }
            | Self::MachineRequestResolve { relay_lease, .. }
            | Self::MachineRecoverReply { relay_lease, .. }
            | Self::MachineWorktreeCleanup { relay_lease, .. }
            | Self::MachineQuotaProbe { relay_lease, .. }
            | Self::MachineHarnessAction { relay_lease, .. }
            | Self::MachineTextTask { relay_lease, .. }
            | Self::MachineSleepAgent { relay_lease, .. }
            | Self::MachineLogExcerpt { relay_lease, .. }
            | Self::MachineCodexVoice { relay_lease, .. }
            | Self::MachineWorktreeAction { relay_lease, .. } => relay_lease.as_ref(),
        }
    }
}

#[derive(Debug, Clone)]
pub enum MachineDaemonConnectionEvent {
    Command(MachineDaemonCommand),
    ActivationReceipt(MachineDaemonActivationReceipt),
    CommandCompletionAcked {
        control_id: String,
    },
    /// Every authenticated socket, including the first one after enrollment.
    Connected {
        daemon: SerializedMachineDaemon,
        epoch: u64,
    },
    Disconnected {
        reason: String,
    },
    /// `correlation` names the rejected frame and Hub's diagnostic id, when
    /// Hub sent them, so a log line can be matched to its request.
    Error {
        message: String,
        correlation: Option<String>,
        terminal_request_id: Option<String>,
    },
    /// Hub's verdict on one approval-card report. `request_id` is the report
    /// identity (`machine-request-notice:<daemon request id>:<phase>`); the
    /// result is the persisted card message id or the rejection message.
    RequestNoticeDelivery {
        request_id: String,
        result: std::result::Result<String, String>,
    },
    ShutdownRequested {
        reason: Option<String>,
    },
    /// Hub's word that `channel` (`stable` or `dev`) has a newer CLI release
    /// than this daemon reported. Not a command: nothing is claimed or
    /// answered; the daemon reads its own release feed before updating.
    /// The owner's view asked this daemon to check for a CLI update now.
    CliUpdateCheck {
        request_id: String,
    },
    CliRelease {
        channel: String,
        version: String,
    },
    /// Hub woke this source daemon to join a zero-storage E2EE rendezvous pipe
    /// because the successor could not connect directly via TCP.
    HandoffRelay {
        transfer_id: String,
        pipe_path: String,
        pipe_token: String,
    },
    /// Hub asked this daemon to proactively warm one matching standby slot.
    WarmStandby(Box<MachineDaemonWarmStandby>),
}

pub const MACHINE_WARM_STANDBY_CAPABILITY: &str = "machine_warm_standby_v1";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineStandbySlotSummary {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub space_id: Option<String>,
    pub harness: String,
    pub agent_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub agent_preset_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effort: Option<String>,
    pub phase: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineDaemonWarmStandby {
    pub request_id: String,
    pub space_id: String,
    pub owner_user_id: String,
    pub machine_id: String,
    pub agent_name: String,
    pub runtime: String,
    #[serde(default)]
    pub runtime_args: Option<Vec<String>>,
    #[serde(default)]
    pub agent_backend: Option<String>,
    #[serde(default)]
    pub agent_preset_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub harness: Option<AgentHarnessSpec>,
    #[serde(default)]
    pub agent_acp_args: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub access: Option<AgentAccessGrant>,
    #[serde(default)]
    pub role_initial_prompt: Option<String>,
    #[serde(default)]
    pub bootstrap_prompts: Option<crate::bootstrap_prompts::BootstrapPrompts>,
    #[serde(default)]
    pub working_mode: Option<String>,
    #[serde(default)]
    pub space_rules_page_id: Option<String>,
    #[serde(default)]
    pub connected_apps: Option<Vec<String>>,
    #[serde(default)]
    pub requested_model: Option<String>,
    #[serde(default)]
    pub requested_effort: Option<String>,
    #[serde(default)]
    pub prewarm_inference: bool,
}

/// Report identities the daemon request broker gives its approval cards.
pub(crate) const MACHINE_REQUEST_NOTICE_REPORT_PREFIX: &str = "machine-request-notice:";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineDaemonActivationConnect {
    pub mode: String,
    pub transaction_id: String,
    pub transaction_nonce: String,
    pub artifact_sha256: String,
    pub source_connection_epoch: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineDaemonActivationReceipt {
    #[serde(rename = "type")]
    pub message_type: String,
    pub request_id: String,
    pub transaction_id: String,
    pub artifact_sha256: String,
    pub connection_epoch: u64,
    pub phase: String,
    pub receipt_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run_set_digest: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expected_run_ids: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prepared_receipt_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_fenced_receipt_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_receipt_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MachineDaemonAdoptedRunEvidence {
    pub run_id: String,
    pub adoption_key_hash: String,
    pub wrapper_nonce: String,
    pub process_birth_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub executable_sha256: Option<String>,
}

