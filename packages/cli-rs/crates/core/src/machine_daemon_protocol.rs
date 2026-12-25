use serde::{Deserialize, Serialize};

use crate::protocol::{AgentGoalStatus, ChannelAttachment, DaemonSpawnWorkspace};

wire_struct! {
    pub struct SerializedMachineDaemon {
        pub id: String,
        pub user_id: String,
        pub name: String,
        pub email: String,
        pub metadata: serde_json::Value,
        pub connected_at: String,
        pub last_seen_at: String,
        pub status: String,
        pub paused?: bool,
        pub paused_at?: String,
        pub paused_by?: String,
        pub machine_id?: String,
        pub hostname?: String,
        pub daemon_version?: String,
        pub cli_version?: String,
        pub app_version?: String,
    }

    pub struct MachineSpawnContext {
        pub requested_model?: String,
        pub preferred_model?: String,
        pub requested_effort?: String,
        pub checkout_repo?: String,
        pub requested_parameters?: std::collections::BTreeMap<String, String>,
        #[serde(deserialize_with = "crate::protocol::deserialize_optional_message_source")]
        pub initial_message_source?: crate::protocol::AgentRuntimeMessageSource,
        pub initial_message_author_kind?: String,
        pub goal?: AgentGoalStatus,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineStartupStep {
        pub phase: String,
        pub at_millis: u64,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineConnectionRetry {
        pub attempt: u32,
        pub kind?: String,
        pub next_attempt_at_millis?: u64,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineRunSnapshotItem {
        #[serde(deserialize_with = "crate::protocol::deserialize_optional_execution_snapshot")]
        pub task_execution?: crate::protocol::AgentRuntimeExecutionSnapshot,
        #[serde(deserialize_with = "crate::protocol::deserialize_optional_operation_failure")]
        pub operation_failure?: crate::protocol::AgentOperationFailure,
        pub wrapper_version?: String,
        pub startup_steps?[]: MachineStartupStep,
        pub connection_retry?: MachineConnectionRetry,
        pub status_phase?: String,
        pub wrapper_ready_at_millis?: u64,
        pub run_id?: String,
        pub execution_key?: String,
        pub agent_id?: String,
        pub agent_name?: String,
        pub pid?: u32,
    }

    pub struct MachineDaemonCommandLease {
        pub lease_owner: String,
        pub lease_generation: u64,
        pub entity_version: u64,
        pub daemon_epoch: u64,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MachineWorktreeDisposition {
    #[serde(rename = "retain")]
    Retain,
    #[serde(rename = "abandon")]
    Abandon,
}

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct MachineHandoffContextRequest {
        pub max_chars: usize,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineHandoffContextEntry {
        pub role: String,
        pub tool?: String,
        pub text: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineHandoffContext {
        pub format: String,
        pub harness?: String,
        pub session_id?: String,
        pub entries~: Vec<MachineHandoffContextEntry>,
        pub omitted_entries~: usize,
        pub error?: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineHandoffPackageOffer {
        pub transfer_id: String,
        pub source_machine_id: String,
        pub sender_public_key: String,
        pub access_token: String,
        pub direct_endpoints~: Vec<String>,
        pub package_sha256: String,
        pub package_bytes: u64,
        pub workspace_count~: usize,
        pub expires_at: String,
    }
}

impl MachineWorktreeDisposition {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Retain => "retain",
            Self::Abandon => "abandon",
        }
    }
}

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct AgentHarnessSpec {
        pub id: String,
        pub runtime: String,
        pub agent_type: String,
        pub backend: String,
        pub default_args~: Vec<String>,
        pub acp_args~: Option<Vec<String>>,
        pub launcher_names~: Vec<String>,
        pub classic_config_dirs~: Vec<String>,
        pub install_hint~: Option<String>,
    }

    #[derive(Default, PartialEq, Eq)]
    pub struct AgentAccessGrant {
        pub mode: String,
        pub args~: Vec<String>,
        pub env~: std::collections::BTreeMap<String, String>,
        pub session~: std::collections::BTreeMap<String, String>,
        pub approves_requests~: bool,
    }
}

impl AgentAccessGrant {
    pub fn with_args(&self, args: &[String]) -> Vec<String> {
        let mut all = args.to_vec();
        all.extend(self.args.iter().filter(|arg| !args.contains(arg)).cloned());
        all
    }
}

pub const MACHINE_SPAWN_INLINE_AUTH_CAPABILITY: &str = "machine_spawn_inline_auth_v1";
pub const MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY: &str =
    "machine_spawn_inline_launch_context_v1";

wire_struct! {
    pub struct MachineDaemonInlineSpawnAdmission {
        pub lease_until: String,
        pub token: String,
        pub expires_in~: Option<u64>,
        pub principal~: Option<serde_json::Value>,
    }
}

wire_enum! {
    pub enum MachineDaemonCommand (tag = "type") {
        MachineSpawnAgent {
            request_id: String,
            registration?: crate::agent_registration::RegistrationLaunchBinding,
            space_id: String,
            run_id~: Option<String>,
            instance_id~: Option<String>,
            launcher_id~: Option<String>,
            materializer_id~: Option<String>,
            execution_key~: Option<String>,
            launch_id~: Option<String>,
            workspace: DaemonSpawnWorkspace,
            management_space_id~: Option<String>,
            channel_id: String,
            runtime: String,
            runtime_args~: Option<Vec<String>>,
            agent_backend~: Option<String>,
            agent_preset_id~: Option<String>,
            harness?: AgentHarnessSpec,
            agent_acp_args~: Option<Vec<String>>,
            access?: AgentAccessGrant,
            agent_name: String,
            identity_id~: Option<String>,
            role_initial_prompt~: Option<String>,
            bootstrap_prompts~: Option<crate::bootstrap_prompts::BootstrapPrompts>,
            working_mode~: Option<String>,
            space_rules_page_id~: Option<String>,
            connected_apps~: Vec<String>,
            resume~: Option<bool>,
            resume_instance_id~: Option<String>,
            resume_session_key~: Option<String>,
            repo_identity~: Option<String>,
            repo_key_id~: Option<String>,
            slot_id~: Option<String>,
            resume_worktree_bootstrap~: Option<bool>,
            handoff_transfer~: Option<bool>,
            handoff_source_instance_id~: Option<String>,
            handoff_source_resume_session_key~: Option<String>,
            handoff_context~: Option<MachineHandoffContext>,
            handoff_package~: Option<MachineHandoffPackageOffer>,
            context~: Option<MachineSpawnContext>,
            goal~: Option<AgentGoalStatus>,
            run_worktree~: Option<bool>,
            remote_repo~: Option<String>,
            source_message_id~: Option<String>,
            prompt: String,
            attachments~: Option<Vec<ChannelAttachment>>,
            relay_lease~: Option<MachineDaemonCommandLease>,
            inline_admission~: Option<MachineDaemonInlineSpawnAdmission>,
            inline_launch_context~: Option<serde_json::Value>,
        },
        MachineStopAgent {
            request_id: String,
            run_id~: Option<String>,
            execution_key~: Option<String>,
            agent_id~: Option<String>,
            instance_id~: Option<String>,
            resume_session_key~: Option<String>,
            repo_identity~: Option<String>,
            repo_key_id~: Option<String>,
            slot_id~: Option<String>,
            pid~: Option<u32>,
            reason~: Option<String>,
            preserve_instance_for_reborn~: Option<bool>,
            worktree_disposition~: Option<MachineWorktreeDisposition>,
            handoff_context~: Option<MachineHandoffContextRequest>,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineRequestResolve {
            request_id~: Option<String>,
            daemon_request_id: String,
            decision: String,
            remember~: Option<serde_json::Value>,
            secret_grant_id~: Option<String>,
            resolved_by: String,
            resolved_by_label~: Option<String>,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineWorktreeCleanup {
            request_id: String,
            workspace: crate::protocol::WorkspaceRef,
            channel_id: String,
            scope_channel_id: String,
            worktree_path: String,
            branch~: Option<String>,
            base_ref~: Option<String>,
            reason: String,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineRecoverReply {
            request_id: String,
            run_id: String,
            instance_id: String,
            execution_key: String,
            channel_id: String,
            execution_id: String,
            message_id~: Option<String>,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineQuotaProbe {
            request_id: String,
            probe: MachineQuotaProbeRequest,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineHarnessAction {
            request_id: String,
            preset_id: String,
            action: HarnessAction,
            code~: Option<String>,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineTextTask {
            request_id: String,
            preset_id: String,
            instruction: String,
            input: String,
            model~: Option<String>,
            effort~: Option<String>,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineSleepAgent {
            request_id: String,
            run_id: String,
            execution_key: String,
            instance_id: String,
            idle_for_millis: u64,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineLogExcerpt {
            request_id: String,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineCodexVoice {
            request_id: String,
            session_id: String,
            action: String,
            sdp_offer~: Option<String>,
            voice~: Option<String>,
            instructions~: Option<String>,
            brain_instructions~: Option<String>,
            initial_items~: Option<Vec<MachineCodexVoiceInitialItem>>,
            dynamic_tools~: Option<Vec<MachineCodexVoiceDynamicTool>>,
            role~: Option<String>,
            text~: Option<String>,
            call_id~: Option<String>,
            success~: Option<bool>,
            after_seq~: Option<u64>,
            wait_ms~: Option<u64>,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
        MachineWorktreeAction {
            request_id: String,
            action: WorktreeAction,
            paths~: Option<Vec<String>>,
            relay_lease~: Option<MachineDaemonCommandLease>,
        },
    }
}

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct MachineLogExcerptOutcome {
        pub status: String,
        pub excerpt?: String,
        pub error?: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineCodexVoiceInitialItem {
        pub role: String,
        pub text: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineCodexVoiceDynamicTool {
        pub name: String,
        pub description: String,
        pub input_schema: serde_json::Value,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineCodexVoiceEvent {
        pub seq: u64,
        pub kind: String,
        pub text: String,
        pub item_id?: String,
        pub tool?: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineCodexVoiceOutcome {
        pub session_id: String,
        pub action: String,
        pub status: String,
        pub sdp_answer?: String,
        pub thread_id?: String,
        pub realtime_session_id?: String,
        pub events?: Vec<MachineCodexVoiceEvent>,
        pub next_seq?: u64,
        pub voices?: Vec<String>,
        pub default_voice?: String,
        pub error?: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineTextTaskOutcome {
        pub preset_id: String,
        pub status: String,
        pub text?: String,
        pub reason?: String,
    }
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
    Release,
    LoginStart,
    LoginStartAccount,
    LoginFinish,
    LoginCancel,
    Logout,
    Check,
    QuotaAccessOn,
    QuotaAccessOff,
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

wire_struct! {
    pub struct HarnessActionResult {
        pub preset_id: String,
        pub action: HarnessAction,
        pub status: HarnessActionStatus,
        pub exit_code?: i64,
        pub output_tail?: String,
        pub item?: serde_json::Value,
        pub inventory?: serde_json::Value,
        pub login?: HarnessLoginProgress,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HarnessLoginState {
    AwaitingUser,
    SignedIn,
    Failed,
    Cancelled,
}

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct HarnessLoginProgress {
        pub state: HarnessLoginState,
        pub flow?: String,
        pub verification_uri?: String,
        pub user_code?: String,
    }

    pub struct MachineQuotaProbeRequest {
        pub request_id: String,
        pub connection_epoch: u64,
        pub targets: Vec<MachineQuotaProbeTarget>,
        pub window_labels?false: bool,
        pub quota_account?false: bool,
        pub fresh?false: bool,
        pub account_balance?false: bool,
        pub account_verdict_only?false: bool,
        pub scoped_quota_usages?false: bool,
        pub access_grants?false: bool,
        pub reset_credits?false: bool,
    }

    pub struct MachineQuotaProbeTarget {
        pub target_id: String,
        pub configuration_digest: String,
    }

    pub struct MachineQuotaProbeResultProbe {
        pub request_id: String,
        pub connection_epoch: u64,
        pub results: Vec<MachineQuotaProbeTargetResult>,
    }

    pub struct MachineQuotaProbeTargetResult {
        pub target_id: String,
        pub configuration_digest: String,
        pub status: String,
        pub quota_source?: String,
        pub quota_observed_at?: String,
        pub quota_usages?[]: MachineQuotaProbeWindow,
        pub scoped_quota_usages?: Vec<MachineQuotaProbeWindow>,
        pub quota_account?: crate::protocol::LlmQuotaAccount,
        pub reason?: String,
    }

    pub struct MachineQuotaProbeWindow {
        pub percent: f64,
        pub reset_at?: String,
        pub label?: String,
        pub scope?: String,
    }
}

wire_enum! {
    /// Machine-local results and snapshots reported to the Hub.
    pub enum MachineDaemonReport (tag = "type") {
        MachineCommandAdmitted {
            request_id: String,
            control_id: String,
            launch_id?: String,
            channel_id?: String,
            admitted_at?: String,
            relay_lease: MachineDaemonCommandLease,
        },
        MachineQuotaProbeResult {
            request_id: String,
            probe: MachineQuotaProbeResultProbe,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineStandbyStatus {
            slots: Vec<MachineStandbySlotSummary>,
        },
        MachineHarnessActionResult {
            request_id: String,
            result: HarnessActionResult,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineTextTaskResult {
            request_id: String,
            result: MachineTextTaskOutcome,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineSleepResult {
            request_id: String,
            run_id: String,
            execution_key: String,
            instance_id: String,
            slept: bool,
            reason?: String,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineLogExcerptResult {
            request_id: String,
            result: MachineLogExcerptOutcome,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineCodexVoiceResult {
            request_id: String,
            result: MachineCodexVoiceOutcome,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineWorktreeActionResult {
            request_id: String,
            result: serde_json::Value,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineStopResult {
            request_id: String,
            run_id?: String,
            execution_key?: String,
            agent_id?: String,
            instance_id?: String,
            resume_session_key?: String,
            repo_identity?: String,
            repo_key_id?: String,
            slot_id?: String,
            worktree_disposition?: MachineWorktreeDisposition,
            ok: bool,
            pid?: u32,
            cleanup_reason?: String,
            error?: String,
            handoff_context?: MachineHandoffContext,
            handoff_package?: MachineHandoffPackageOffer,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineRequestResolve {
            request_id?: String,
            daemon_request_id: String,
            machine_id?: String,
            host_id?: String,
            decision: String,
            remember?: serde_json::Value,
        },
        MachineRequestResolveResult {
            request_id?: String,
            daemon_request_id: String,
            machine_id?: String,
            host_id?: String,
            ok: bool,
            status?: String,
            error?: String,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineRequestNotice {
            request_id?: String,
            channel_id: String,
            body: String,
            metadata: serde_json::Value,
        },
        MachineRunExited {
            #[serde(deserialize_with = "crate::protocol::deserialize_optional_execution_snapshot")]
            task_execution?: crate::protocol::AgentRuntimeExecutionSnapshot,
            #[serde(deserialize_with = "crate::protocol::deserialize_optional_operation_failure")]
            operation_failure?: crate::protocol::AgentOperationFailure,
            wrapper_version?: String,
            startup_steps?[]: MachineStartupStep,
            connection_retry?: MachineConnectionRetry,
            wrapper_ready_at_millis?: u64,
            request_id?: String,
            run_id?: String,
            execution_key?: String,
            agent_id?: String,
            agent_name?: String,
            pid?: u32,
            status?: String,
            exit_code?: i32,
            status_phase?: String,
            run_status_detail?: String,
            completed?: bool,
            delivered?: bool,
            stdout_log_path?: String,
            stderr_log_path?: String,
            rest_reason?: String,
        },
        MachineRunSnapshot {
            request_id?: String,
            snapshot_complete?: bool,
            registry_connection_epoch?: u64,
            registry_sequence?: u64,
            captured_at?: String,
            machine_resources?: serde_json::Value,
            machine_resource_history?[]: serde_json::Value,
            harness_inventory?: serde_json::Value,
            cli_update?: serde_json::Value,
            runs: Vec<MachineRunSnapshotItem>,
        },
        MachineSpawnResult {
            request_id: String,
            launch_id?: String,
            run_id?: String,
            execution_key?: String,
            instance_id?: String,
            machine_id: String,
            canonical_cwd: String,
            channel_id: String,
            agent_name: String,
            identity_id?: String,
            ok: bool,
            spawned_at?: String,
            registry_connection_epoch?: u64,
            registry_sequence?: u64,
            pid?: u32,
            error?: String,
            metadata?: serde_json::Value,
            relay_lease?: MachineDaemonCommandLease,
        },
        MachineSpawnAuthRequired {
            request_id: String,
            run_id?: String,
            channel_id: String,
            agent_name: String,
            identity_id?: String,
            verification_uri_complete: String,
            user_code: String,
            expires_in: u64,
        },
        MachineWorktreeCleanupResult {
            request_id: String,
            workspace: crate::protocol::WorkspaceRef,
            channel_id: String,
            scope_channel_id?: String,
            ok: bool,
            removed?: bool,
            needs_cleanup?: bool,
            error?: String,
            relay_lease?: MachineDaemonCommandLease,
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
            relay_lease?: MachineDaemonCommandLease,
        },
    }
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

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct MachineStandbySlotSummary {
        pub space_id?: String,
        pub harness: String,
        pub agent_name: String,
        pub agent_preset_id?: String,
        pub model?: String,
        pub effort?: String,
        pub phase: String,
        pub started_at?: String,
    }

    pub struct MachineDaemonWarmStandby {
        pub request_id: String,
        pub space_id: String,
        pub owner_user_id: String,
        pub machine_id: String,
        pub agent_name: String,
        pub runtime: String,
        pub runtime_args~: Option<Vec<String>>,
        pub agent_backend~: Option<String>,
        pub agent_preset_id~: Option<String>,
        pub harness?: AgentHarnessSpec,
        pub agent_acp_args~: Option<Vec<String>>,
        pub access?: AgentAccessGrant,
        pub role_initial_prompt~: Option<String>,
        pub bootstrap_prompts~: Option<crate::bootstrap_prompts::BootstrapPrompts>,
        pub working_mode~: Option<String>,
        pub space_rules_page_id~: Option<String>,
        pub connected_apps~: Option<Vec<String>>,
        pub requested_model~: Option<String>,
        pub requested_effort~: Option<String>,
        pub prewarm_inference~: bool,
    }
}

/// Report identities the daemon request broker gives its approval cards.
pub(crate) const MACHINE_REQUEST_NOTICE_REPORT_PREFIX: &str = "machine-request-notice:";

wire_struct! {
    #[derive(PartialEq, Eq)]
    pub struct MachineDaemonActivationConnect {
        pub mode: String,
        pub transaction_id: String,
        pub transaction_nonce: String,
        pub artifact_sha256: String,
        pub source_connection_epoch: u64,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineDaemonActivationReceipt {
        #[serde(rename = "type")]
        pub message_type: String,
        pub request_id: String,
        pub transaction_id: String,
        pub artifact_sha256: String,
        pub connection_epoch: u64,
        pub phase: String,
        pub receipt_id: String,
        pub run_set_digest?: String,
        pub expected_run_ids?: Vec<String>,
        pub prepared_receipt_id?: String,
        pub active_fenced_receipt_id?: String,
        pub active_receipt_id?: String,
    }

    #[derive(PartialEq, Eq)]
    pub struct MachineDaemonAdoptedRunEvidence {
        pub run_id: String,
        pub adoption_key_hash: String,
        pub wrapper_nonce: String,
        pub process_birth_id: String,
        pub executable_sha256?: String,
    }
}
