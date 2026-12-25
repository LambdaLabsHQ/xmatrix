import { machineDaemonContractConstants } from "#mbt/runtime_contracts";
import type {
  MachineHandoffContext, MachineHandoffContextRequest, MachineHandoffPackageOffer,
} from "../handoff-export.js";
import type { AgentWorkingMode } from "../agent-registration-configuration.js";
import type { AgentHarnessSpec, AgentRuntimeExecutionEvidence } from "../authority-foundation.js";
import type { RoutingQuotaProbeRequest, RoutingQuotaProbeResponse } from "../agent-routing-quota-probe.js";
import type {
  AgentGoalStatus,
  AgentSandboxMode,
  ChannelAttachment,
  MachineRequestRememberPolicy,
  SerializedMachineDaemon,
  WorkspaceRef,
} from "../authority.js";
import type {
  MachineRequestNoticeAcceptedMessage,
  MachineRequestNoticeMessage,
} from "../machine-request-review.js";
import type { MachineStandbySlotSummary } from "../standby-collaborator.js";

/** First message accepted by the Machine Daemon control-plane endpoint. */
export interface MachineDaemonConnectMessage {
  type: "machine_daemon_connect";
  requestId?: string;
  token: string;
  displayName: string;
  machineId: string;
  /** Operating-system computer name; never an identity or routing key. */
  hostname?: string;
  /** Legacy observation accepted until the supported client cutover. */
  hostId?: string;
  hostName?: string;
  clientVersion?: string;
  protocolVersion?: number;
  capabilities?: string[];
  machineMetadata?: Record<string, unknown>;
  activation?: MachineDaemonActivationConnect;
  /** SHA-256 of the harness registry text this daemon holds from the Hub; the Hub resends it only when it differs. */
  harnessRegistrySha256?: string;
}

export interface MachineDaemonActivationConnect {
  mode: "recovering" | "rollback";
  transactionId: string;
  transactionNonce: string;
  artifactSha256: string;
  sourceConnectionEpoch: number;
}

export interface MachineDaemonActivationPrepare {
  type: "machine_activation_prepare";
  requestId: string;
  transactionId: string;
  artifactSha256: string;
  connectionEpoch: number;
  runSetDigest: string;
  expectedRunIds: string[];
  adoptedRunIds: string[];
  naturalTerminalRunIds: string[];
  adoptedRuns: MachineDaemonAdoptedRunEvidence[];
}

export interface MachineDaemonActivationBegin {
  type: "machine_activation_begin";
  requestId: string;
  transactionId: string;
  transactionNonce: string;
  artifactSha256: string;
  sourceConnectionEpoch: number;
}

export interface MachineDaemonAdoptedRunEvidence {
  runId: string;
  adoptionKeyHash: string;
  wrapperNonce: string;
  processBirthId: string;
  /** Sent by CLIs that still hash the wrapper executable; the Run's birth
   * identity, nonce and adoption key already bind the process. */
  executableSha256?: string;
}

export interface MachineDaemonActivationAdvance {
  type: "machine_activation_advance";
  requestId: string;
  transactionId: string;
  artifactSha256: string;
  connectionEpoch: number;
  phase: "active_fenced" | "active" | "stable_granted" | "abort";
  receiptId?: string;
}

export interface MachineDaemonActivationReceipt {
  type: "machine_activation_receipt";
  requestId: string;
  transactionId: string;
  artifactSha256: string;
  connectionEpoch: number;
  phase: "recovering" | "activation_prepared" | "active_fenced" | "active" | "stable_granted" | "aborted";
  receiptId: string;
  runSetDigest?: string;
  /** Hub-authoritative live Run set captured at Recovering admission. */
  expectedRunIds?: string[];
  preparedReceiptId?: string;
  activeFencedReceiptId?: string;
  activeReceiptId?: string;
}

export interface MachineDaemonSpawnContext {
  /** Exact routed model, enforced before the first task by supporting adapters. */
  requestedModel?: string;
  requestedEffort?: string;
  requestedParameters?: Record<string, string>;
  /** Publication frozen by Message/Runtime authority when the launch is prepared. */
  initialMessageSource?: import("../authority-foundation.js").AgentRuntimeMessageSource;
  /** Effective author kind (`user`, `agent`, `system`) of the initial launch message (or summoned target for `xmatrix-summon:*`), frozen by DB authority. */
  initialMessageAuthorKind?: "user" | "agent" | "system";
  /** State captured from the previous live Run when this spawn resumes. */
  goal?: AgentGoalStatus;
}

/**
 * A daemon launch location has no opaque workspace id. Registered directories
 * are identified by machineId + canonicalCwd; managed launches carry the
 * daemon-local managedKey instead.
 */
export interface MachineDaemonSpawnWorkspace {
  managedKey?: string;
  ownerUserId: string;
  machineId: string;
  hostId: string;
  hostName?: string;
  canonicalCwd: string;
  displayName: string;
  runtimesSeen: string[];
  boundChannelIds: string[];
  visibility: "private" | "channel" | "space";
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
  metadata?: Record<string, unknown>;
}

/** Opaque Authority lease evidence. Echo only on matching completion or spawn-lease renewal. */
export interface MachineDaemonCommandLease {
  leaseOwner: string;
  leaseGeneration: number;
  entityVersion: number;
  daemonEpoch: number;
}

/** Closed worktree lifecycle intent carried by an exact daemon stop command. */
export type MachineWorktreeDisposition = "retain" | "abandon";

/**
 * Daemon capability: Hub may attach a freshly authorized `inlineAdmission`
 * (leaseUntil + Run JWT + principal) directly to pushed `machine_spawn_agent`
 * frames, eliminating the daemon's `POST /api/daemon/command-admit-authorize`
 * round trip. Never persisted in PostgreSQL; omitted on refusal so the daemon
 * falls back to the HTTP preflight and receives the exact error.
 */
const MACHINE_DAEMON_CONTRACTS = machineDaemonContractConstants();

export const MACHINE_SPAWN_INLINE_AUTH_CAPABILITY = MACHINE_DAEMON_CONTRACTS.spawn_inline_auth_capability;

/**
 * Daemon capability: alongside `inlineAdmission`, Hub may attach a bounded
 * `inlineLaunchContext` (matching `GET /api/channels/:id/launch-context`) on
 * non-resume `machine_spawn_agent` push frames so the wrapper skips its cold
 * HTTP launch-context round trip.
 */
export const MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY = MACHINE_DAEMON_CONTRACTS.spawn_inline_launch_context_capability;

export interface MachineDaemonInlineSpawnAdmission {
  leaseUntil: string;
  token: string;
  expiresIn: number;
  principal: Record<string, unknown>;
}

export interface MachineDaemonInlineLaunchContext {
  text?: string;
  throughSequence?: number;
  contentRevision?: number;
  snapshotAt?: string;
  snapshotFromSequence?: number;
  editedVersions?: Record<string, number>;
  startedFor?: import("../channel-message.js").ChannelMessage;
  startedForPrompt?: string;
  coWrite?: { version: 1; spaceId: string; pageId: string; active: boolean };
}

export interface MachineDaemonSpawnCommand {
  type: "machine_spawn_agent";
  requestId: string;
  /** Hub-authoritative registration Space; required for every Run route. */
  spaceId: string;
  runId?: string;
  /** Durable Instance identity bound to this exact host process. */
  instanceId?: string;
  launcherId?: string;
  materializerId?: string;
  executionKey?: string;
  /** Durable launch correlation; ignored by legacy daemons. */
  launchId?: string;
  workspace: MachineDaemonSpawnWorkspace;
  managementSpaceId?: string;
  channelId: string;
  runtime: string;
  runtimeArgs?: string[];
  /** Server-authoritative execution adapter selected from the registration. */
  agentBackend?: "codex-app" | "claude-print" | "grok-acp" | "acp" | "pty";
  /** Presentation/config preset identity; legacy daemons may ignore it. */
  agentPresetId?: string;
  /** The Hub's harness preset for this spawn. The daemon uses it instead of
      any preset of its own; legacy daemons ignore it. */
  harness?: AgentHarnessSpec;
  /** Generic ACP subcommand when runtimeArgs do not already provide one. */
  agentAcpArgs?: string[];
  /** Closed host-request review policy copied from the registration. */
  /** Always "off": a daemon released before the sandbox was retired sandboxes a
   * Run unless told otherwise. Current daemons ignore it. */
  sandboxMode?: AgentSandboxMode;
  agentName: string;
  identityId?: string;
  /** The registration's own `instructions`, delivered as the Run's trusted
      initial prompt. The wire name predates the retired Agent Role feature;
      daemons of every version read it, so it keeps this spelling. */
  roleInitialPrompt?: string;
  /** Official Hub text. Legacy daemons ignore this additive versioned field. */
  bootstrapPrompts?: import("../agent-bootstrap.js").AgentBootstrapPrompts;
  /** The registration's working mode; absent means autonomous. */
  workingMode?: AgentWorkingMode;
  /** The Space's rules page (its governance page). The Agent reads it on
   * demand; the launch carries only its id. */
  spaceRulesPageId?: string;
  /** Names of the apps connected to the Space that an Agent can act in. The
   * launch prompt names them; the Agent reads their commands on demand. */
  connectedApps?: string[];
  resume?: boolean;
  resumeInstanceId?: string;
  resumeSessionKey?: string;
  /** Exact retained repo-pool authority. Absent means this is a legacy reborn. */
  repoIdentity?: string;
  repoKeyId?: string;
  slotId?: string;
  /**
   * The historical run predates durable session/worktree identity. The daemon
   * may create one new isolated worktree for this explicit migration only.
   */
  resumeWorktreeBootstrap?: boolean;
  /** Transfer a retained pool slot to a new writer without reset. */
  handoffTransfer?: boolean;
  handoffSourceInstanceId?: string;
  handoffSourceResumeSessionKey?: string;
  /** A handoff predecessor's conversation; the daemon writes it out for the successor. */
  handoffContext?: MachineHandoffContext;
  /** Opaque P2P E2EE workspace package offer; the successor daemon pulls the encrypted archive directly. */
  handoffPackage?: MachineHandoffPackageOffer;
  context?: MachineDaemonSpawnContext;
  /** @deprecated use context.goal. */
  goal?: AgentGoalStatus;
  runWorktree?: boolean;
  remoteRepo?: string;
  prompt: string;
  attachments?: ChannelAttachment[];
  relayLease?: MachineDaemonCommandLease;
  /** Transient push-only spawn authorization; never stored in PostgreSQL. */
  inlineAdmission?: MachineDaemonInlineSpawnAdmission;
  /** Transient push-only channel launch context; omitted when oversized or unavailable. */
  inlineLaunchContext?: MachineDaemonInlineLaunchContext;
}

export interface MachineDaemonSpawnAuthRequiredReport {
  type: "machine_spawn_auth_required";
  requestId: string;
  runId?: string;
  channelId: string;
  agentName: string;
  identityId?: string;
  verificationUriComplete: string;
  userCode: string;
  expiresIn: number;
}

export interface MachineDaemonSpawnResultReport {
  type: "machine_spawn_result";
  requestId: string;
  launchId?: string;
  runId?: string;
  executionKey?: string;
  instanceId?: string;
  machineId: string;
  canonicalCwd: string;
  channelId: string;
  agentName: string;
  identityId?: string;
  ok: boolean;
  /** Daemon wall-clock time captured immediately after the OS spawn result. */
  spawnedAt?: string;
  /** Active daemon connection that admitted this process into the local registry. */
  registryConnectionEpoch?: number;
  /** Monotonic registry barrier assigned after the process became locally durable. */
  registrySequence?: number;
  pid?: number;
  error?: string;
  metadata?: Record<string, unknown>;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonRunExitedReport {
  taskExecution?: { execution?: AgentRuntimeExecutionEvidence; recentExecutions?: AgentRuntimeExecutionEvidence[] };
  operationFailure?: import("../runtime-operation-failure.js").RuntimeOperationFailure;
  wrapperVersion?: string;
  startupSteps?: Array<{ phase: string; atMillis: number }>;
  connectionRetry?: { attempt: number; kind?: "registration" | "channel_join" | "credential_refresh"; nextAttemptAtMillis?: number };
  wrapperReadyAtMillis?: number;
  type: "machine_run_exited";
  requestId?: string;
  runId?: string;
  executionKey?: string;
  agentId?: string;
  agentName?: string;
  pid?: number;
  status?: string;
  exitCode?: number;
  statusPhase?: string;
  runStatusDetail?: string;
  completed?: boolean;
  /** Legacy wrapper hint; never a Channel commit receipt or execution-success requirement. */
  delivered?: boolean;
  stdoutLogPath?: string;
  stderrLogPath?: string;
  /**
   * The daemon ended this idle Run itself so its Instance sleeps until the next
   * Channel message (docs/instance-sleep.md). Absent for every other exit.
   */
  restReason?: "sleeping";
}

export interface MachineDaemonRunSnapshotItem {
  taskExecution?: { execution?: AgentRuntimeExecutionEvidence; recentExecutions?: AgentRuntimeExecutionEvidence[] };
  operationFailure?: import("../runtime-operation-failure.js").RuntimeOperationFailure;
  wrapperVersion?: string;
  /** Bounded first-observed startup checkpoints from this wrapper process. */
  startupSteps?: Array<{ phase: string; atMillis: number }>;
  connectionRetry?: { attempt: number; kind?: "registration" | "channel_join" | "credential_refresh"; nextAttemptAtMillis?: number };
  /** Presentation evidence from the daemon-owned status sidecar. */
  statusPhase?: string;
  wrapperReadyAtMillis?: number;
  runId?: string;
  executionKey?: string;
  agentId?: string;
  agentName?: string;
  pid?: number;
}

export interface MachineDaemonRunSnapshotReport {
  type: "machine_run_snapshot";
  requestId?: string;
  snapshotComplete?: boolean;
  /** Active daemon connection at snapshot capture. */
  registryConnectionEpoch?: number;
  /** Monotonic registry barrier captured while the registry lock was held. */
  registrySequence?: number;
  /** Diagnostic wall-clock timestamp; ordering is defined by registrySequence. */
  capturedAt?: string;
  machineResources?: import("../agent-routing.js").MachineResourceObservation;
  /**
   * Minute samples the daemon kept since its last report (the latest per
   * minute, at most 120), batched onto a report it sends anyway. Older Hubs
   * ignore this field.
   */
  machineResourceHistory?: import("../agent-routing.js").MachineResourceObservation[];
  /** Additive, bounded observation; older Hubs ignore this field. */
  harnessInventory?: import("../harness-management.js").HarnessInventory;
  /** What the daemon's CLI update is doing; from a daemon declaring `machine_cli_update_check_v1`. */
  cliUpdate?: MachineCliUpdateStatus;
  runs: MachineDaemonRunSnapshotItem[];
}

export interface MachineDaemonStopCommand {
  type: "machine_stop_agent";
  requestId: string;
  runId?: string;
  executionKey?: string;
  agentId?: string;
  instanceId?: string;
  /** Durable session/worktree identity; required for an abandon authority. */
  resumeSessionKey?: string;
  /** Credential-free canonical repo identity used to locate the retained pool manifest. */
  repoIdentity?: string;
  repoKeyId?: string;
  slotId?: string;
  pid?: number;
  reason?: string;
  /** The stopped Instance id remains reusable by one acknowledged reborn. */
  preserveInstanceForReborn?: boolean;
  /** Missing is legacy-compatible retain. Only explicit abandon may return a pooled slot. */
  worktreeDisposition?: MachineWorktreeDisposition;
  /** Export the stopped Run's conversation for a handoff successor. */
  handoffContext?: MachineHandoffContextRequest;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonStopResultReport {
  type: "machine_stop_result";
  requestId: string;
  runId?: string;
  executionKey?: string;
  agentId?: string;
  instanceId?: string;
  resumeSessionKey?: string;
  repoIdentity?: string;
  repoKeyId?: string;
  slotId?: string;
  /** Echoes the closed lifecycle intent that was actually applied. */
  worktreeDisposition?: MachineWorktreeDisposition;
  ok: boolean;
  pid?: number;
  /** Stable, non-sensitive host outcome; omitted by legacy daemons. */
  cleanupReason?: "process_terminated" | "already_absent";
  error?: string;
  /** The conversation a stop's `handoffContext` asked for; omitted by daemons that predate it. */
  handoffContext?: MachineHandoffContext;
  /** Opaque P2P E2EE workspace package offer created by a daemon declaring `machine_handoff_p2p_v1`. */
  handoffPackage?: MachineHandoffPackageOffer;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonRecoverReplyCommand {
  type: "machine_recover_reply";
  requestId: string;
  runId: string;
  instanceId: string;
  executionKey: string;
  channelId: string;
  executionId: string;
  messageId?: string;
  relayLease?: MachineDaemonCommandLease;
}
export interface MachineDaemonRecoverReplyResultReport extends Omit<MachineDaemonRecoverReplyCommand, "type" | "messageId"> {
  type: "machine_recover_reply_result";
  ok: boolean;
  result: {
    status: "committed" | "selection_required" | "unavailable";
    messageId?: string;
    candidates?: Array<{ messageId: string; createdAt: number }>;
    code?: string;
  };
}

export interface MachineDaemonWorktreeCleanupCommand {
  type: "machine_worktree_cleanup";
  requestId: string;
  workspace: WorkspaceRef;
  channelId: string;
  scopeChannelId: string;
  worktreePath: string;
  branch?: string;
  baseRef?: string;
  reason: "channel-deleted" | "channel-archived";
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonWorktreeCleanupResultReport {
  type: "machine_worktree_cleanup_result";
  requestId: string;
  workspace: WorkspaceRef;
  channelId: string;
  scopeChannelId?: string;
  ok: boolean;
  removed?: boolean;
  needsCleanup?: boolean;
  error?: string;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonRequestResolveCommand {
  type: "machine_request_resolve";
  requestId?: string;
  daemonRequestId: string;
  decision: "approve" | "deny";
  remember?: MachineRequestRememberPolicy;
  secretGrantId?: string;
  resolvedBy: string;
  resolvedByLabel?: string;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonRequestResolveResultReport {
  type: "machine_request_resolve_result";
  requestId?: string;
  daemonRequestId: string;
  machineId?: string;
  hostId?: string;
  ok: boolean;
  status?: string;
  error?: string;
  relayLease?: MachineDaemonCommandLease;
}

/** Live-socket lease proof. HTTP `/api/daemon/command-lease/renew` is fallback only. */
export interface MachineDaemonCommandLeaseRenew {
  type: "machine_command_lease_renew";
  requestId: string;
  /** Spawn/stop control id that owns the lease. */
  controlId: string;
  /**
   * HTTP fallback admission carries the durable Launch identity while using
   * the same fenced lease-renewal authority as the socket acknowledgement.
   */
  launchId?: string;
  channelId?: string;
  relayLease: MachineDaemonCommandLease;
}

export interface MachineDaemonCommandLeaseRenewed {
  type: "machine_command_lease_renewed";
  requestId: string;
  controlId: string;
  leaseUntil: string;
}

/** Persisted in the daemon effect journal before any host side effect. */
export interface MachineDaemonCommandAdmitted {
  type: "machine_command_admitted";
  requestId: string;
  controlId: string;
  launchId?: string;
  channelId?: string;
  /** Daemon wall-clock time captured after the effect journal became durable. */
  admittedAt?: string;
  relayLease: MachineDaemonCommandLease;
}

export interface MachineDaemonCommandAdmissionAcked {
  type: "machine_command_admission_acked";
  requestId: string;
  controlId: string;
  leaseUntil: string;
}

export interface MachineDaemonCommandCompletionAcked {
  type: "machine_command_completion_acked";
  requestId: string;
  controlId: string;
}

/** Additive receipt: terminal Run authority and downstream finalization succeeded. */
export interface MachineDaemonRunReportAcked {
  type: "machine_run_report_acked";
  requestId: string;
  runId: string;
}

/**
 * Additive receipt: a partial Run snapshot committed. It is the daemon's minute
 * report, so answering it lets that report prove the Hub still holds the
 * session; the daemon's own session probe, which wakes the Relay Runtime, is
 * then rarely needed. Older daemons ignore it.
 */
export interface MachineDaemonRunSnapshotAcked {
  type: "machine_run_snapshot_acked";
}

export interface MachineDaemonQuotaProbeCommand {
  type: "machine_quota_probe";
  requestId: string;
  probe: RoutingQuotaProbeRequest;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonHarnessActionCommand {
  type: "machine_harness_action";
  requestId: string;
  presetId: string;
  action: import("../harness-management.js").HarnessAction;
  /** Only on `login_finish`. */
  code?: string;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonHarnessActionResultReport {
  type: "machine_harness_action_result";
  requestId: string;
  result: import("../harness-management.js").HarnessActionResult;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonWorktreeActionCommand {
  type: "machine_worktree_action";
  requestId: string;
  action: import("../worktree-management.js").WorktreeAction;
  /** Only on `reclaim`. */
  paths?: string[];
  relayLease?: MachineDaemonCommandLease;
}

/** The capability a daemon advertises when it puts a Run to sleep on the Hub's word. */
export const MACHINE_SLEEP_CAPABILITY = MACHINE_DAEMON_CONTRACTS.sleep_capability;

/** The capability a daemon advertises when it updates itself on a CLI release notice. */
export const MACHINE_CLI_RELEASE_CAPABILITY = MACHINE_DAEMON_CONTRACTS.cli_release_capability;

/** The CLI release channels: a stable `X.Y.Z` follows `stable`, a beta `X.Y.Z-beta.N` follows `dev`. */
export type CliReleaseChannel = "stable" | "dev";

/**
 * The newest CLI release of a channel, pushed to a daemon that follows that
 * channel and runs an older version. Not a command: nothing is claimed or
 * answered. The daemon reads its channel's release feed itself and updates
 * through its own self-update path; a notice it cannot act on is dropped and
 * repeated on the Hub's next pass while the daemon is still behind.
 */
export interface MachineDaemonCliReleaseNotice {
  type: "machine_cli_release";
  channel: CliReleaseChannel;
  version: string;
}

/**
 * The capability a daemon advertises when it checks for a CLI update on the
 * Hub's `machine_cli_update_check` and reports what that check is doing
 * (`MachineRunSnapshot.cliUpdate`).
 */
export const MACHINE_CLI_UPDATE_CHECK_CAPABILITY = MACHINE_DAEMON_CONTRACTS.cli_update_check_capability;

/**
 * A person is looking at this daemon's version and it may be behind: check the
 * channel's release feed now and install a newer release if there is one. Not
 * a command: nothing is claimed or answered beyond the daemon's `cliUpdate`
 * report. Requests that arrive while a check runs join that check.
 */
export interface MachineDaemonCliUpdateCheck {
  type: "machine_cli_update_check";
  requestId: string;
}

/**
 * What the daemon's own CLI update is doing, as it reports it: `checking` the
 * feed, `installing` `version`, `current` (the feed names nothing newer) or
 * `failed` with the exact `error`. A daemon that restarts on the new version
 * reconnects with fresh metadata, so no state outlives the process it
 * describes.
 */
export type MachineCliUpdateState = "checking" | "installing" | "current" | "failed";
export interface MachineCliUpdateStatus {
  state: MachineCliUpdateState;
  /** The release being installed (`installing`), or the version found current. */
  version?: string;
  /** Why the update did not happen (`failed`). */
  error?: string;
  /** When the daemon (or, for a requested check, the Hub) recorded this state. */
  at: string;
}

/**
 * `POST /api/machine-daemons/cli-update-check` `{ machineId }`: the owner's
 * view saw this Machine's CLI behind and asks its daemon to check now.
 * `checking`: the daemon was asked, or a check asked within the last minute is
 * still the latest word (`coalesced`); follow `cliUpdate` on the Machine read.
 * Otherwise no daemon was asked, and the outcome says why: `offline`,
 * `unsupported` (the daemon, `daemonVersion`, predates update checks or does
 * not hold this Machine's update authority) or `self_update_disabled`.
 */
export type MachineCliUpdateCheckOutcome = "checking" | "offline" | "unsupported" | "self_update_disabled";
export interface MachineCliUpdateCheckResponse {
  outcome: MachineCliUpdateCheckOutcome;
  coalesced?: boolean;
  daemonVersion?: string;
  cliUpdate?: MachineCliUpdateStatus;
}

/** A request within this long of the last one joins it instead of asking the daemon again. */
export const MACHINE_CLI_UPDATE_CHECK_COALESCE_MS = MACHINE_DAEMON_CONTRACTS.cli_update_check_coalesce_ms;

/**
 * The Hub decided a resting Run has been idle long enough to sleep
 * (docs/instance-sleep.md). The daemon verifies its own facts first: the Run
 * still rests, with no task execution, background task or other activity for
 * at least `idleForMillis` by its own clock; only then does it end the process
 * as a sleep, whose exit report leaves the Instance `sleeping`. Otherwise it
 * declines.
 */
export interface MachineDaemonSleepCommand {
  type: "machine_sleep_agent";
  requestId: string;
  runId: string;
  executionKey: string;
  instanceId: string;
  /** How long the Hub has seen the Run resting: a duration, so clocks need not agree. */
  idleForMillis: number;
  relayLease?: MachineDaemonCommandLease;
}

/** Whether the daemon put the Run to sleep, or why it declined. */
export interface MachineDaemonSleepResultReport {
  type: "machine_sleep_result";
  requestId: string;
  runId: string;
  executionKey: string;
  instanceId: string;
  slept: boolean;
  /** Why it declined: `not_idle`, `not_running` or `not_resumable`. */
  reason?: string;
  relayLease?: MachineDaemonCommandLease;
}

/**
 * The owner asks for a redacted recent tail of this daemon's own log, to
 * preview before handing a conversation to support. The daemon reads and
 * redacts it on the machine.
 */
export interface MachineDaemonLogExcerptCommand {
  type: "machine_log_excerpt";
  requestId: string;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonLogExcerptResultReport {
  type: "machine_log_excerpt_result";
  requestId: string;
  result: import("../support-handoff.js").LogExcerptResult;
  relayLease?: MachineDaemonCommandLease;
}

/**
 * Full-duplex Codex voice signaling or sideband context step routed to the
 * signed-in owner's own online Machine running Codex.
 */
export interface MachineDaemonCodexVoiceCommand {
  type: "machine_codex_voice";
  requestId: string;
  sessionId: string;
  action: import("../codex-voice.js").CodexVoiceAction;
  sdpOffer?: string;
  voice?: string;
  instructions?: string;
  brainInstructions?: string;
  dynamicTools?: import("../codex-voice.js").CodexVoiceDynamicTool[];
  initialItems?: import("../codex-voice.js").CodexVoiceInitialItem[];
  role?: import("../codex-voice.js").CodexVoiceRole;
  callId?: string;
  success?: boolean;
  text?: string;
  afterSeq?: number;
  waitMs?: number;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonCodexVoiceResultReport {
  type: "machine_codex_voice_result";
  requestId: string;
  result: import("../codex-voice.js").CodexVoiceResult;
  relayLease?: MachineDaemonCommandLease;
}

/** One bounded piece of text work for a fresh, tool-less harness process. */
export interface MachineDaemonTextTaskCommand {
  type: "machine_text_task";
  requestId: string;
  presetId: string;
  instruction: string;
  input: string;
  model?: string;
  effort?: string;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonTextTaskResultReport {
  type: "machine_text_task_result";
  requestId: string;
  result: import("../text-task.js").TextTaskResult;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonWorktreeActionResultReport {
  type: "machine_worktree_action_result";
  requestId: string;
  result: import("../worktree-management.js").WorktreeActionResult;
  relayLease?: MachineDaemonCommandLease;
}

export interface MachineDaemonQuotaProbeResultReport {
  type: "machine_quota_probe_result";
  requestId: string;
  probe: RoutingQuotaProbeResponse;
  relayLease?: MachineDaemonCommandLease;
}

/**
 * Transient hint asking an online daemon to proactively warm one standby slot
 * matching the Space registration's managed launch shape. Only an explicit
 * prewarmInference request permits a static model turn.
 * Not a durable command: nothing is claimed or persisted; the daemon reports
 * live slot readiness via `machine_standby_status`.
 */
export interface MachineDaemonWarmStandbyCommand {
  type: "machine_warm_standby";
  requestId: string;
  spaceId: string;
  ownerUserId: string;
  machineId: string;
  agentName: string;
  runtime: string;
  runtimeArgs?: string[];
  agentBackend?: "codex-app" | "claude-print" | "grok-acp" | "acp" | "pty";
  agentPresetId?: string;
  harness?: AgentHarnessSpec;
  agentAcpArgs?: string[];
  access?: import("../authority.js").AgentAccessGrant;
  roleInitialPrompt?: string;
  bootstrapPrompts?: import("../agent-bootstrap.js").AgentBootstrapPrompts;
  workingMode?: AgentWorkingMode;
  spaceRulesPageId?: string;
  connectedApps?: string[];
  requestedModel?: string;
  requestedEffort?: string;
  /** Run one isolated static `ready` warm-up turn (zero user/space text) when supported. */
  prewarmInference?: boolean;
}

/**
 * Live standby pool inventory pushed by a daemon whenever a slot starts
 * warming, becomes `ready`, is claimed, or is discarded. Held on the daemon's
 * Runtime socket attachment rather than PostgreSQL.
 */
export interface MachineDaemonStandbyStatusReport {
  type: "machine_standby_status";
  slots: MachineStandbySlotSummary[];
}

export type MachineDaemonClientMessage =
  | MachineDaemonSleepResultReport
  | MachineDaemonLogExcerptResultReport
  | MachineDaemonCodexVoiceResultReport
  | MachineDaemonHarnessActionResultReport
  | MachineDaemonWorktreeActionResultReport
  | MachineDaemonTextTaskResultReport
  | MachineDaemonQuotaProbeResultReport
  | MachineDaemonStandbyStatusReport
  | MachineDaemonConnectMessage
  | { type: "ping"; requestId?: string }
  | { type: "refresh_auth"; requestId?: string; token: string }
  | { type: "unregister"; requestId?: string }
  | MachineDaemonSpawnAuthRequiredReport
  | MachineDaemonSpawnResultReport
  | MachineDaemonRunExitedReport
  | MachineDaemonRunSnapshotReport
  | MachineDaemonStopResultReport
  | MachineDaemonRequestResolveResultReport
  | MachineRequestNoticeMessage
  | MachineDaemonWorktreeCleanupResultReport
  | MachineDaemonRecoverReplyResultReport
  | MachineDaemonCommandLeaseRenew
  | MachineDaemonCommandAdmitted
  | MachineDaemonActivationBegin
  | MachineDaemonActivationPrepare
  | MachineDaemonActivationAdvance;

type MachineDaemonError = { requestId?: string; message: string; failure?: import("../runtime-operation-failure.js").RuntimeOperationFailure } & { type: "error" };
type MachineDaemonPong = { ts: string; requestId?: string } & { type: "pong" };
type MachineDaemonAuthRefreshed = { ts: string; requestId?: string } & {
  type: "auth_refreshed";
};
type MachineDaemonUnregistered = { requestId?: string } & { type: "unregistered" };
type MachineDaemonShutdown = { reason?: string } & { type: "shutdown_requested" };

/**
 * Transient wake telling the source daemon to attach to an ephemeral
 * zero-storage E2EE rendezvous WebSocket pipe because direct P2P TCP could not
 * reach it through NAT/firewall. Not persisted; never carries plaintext.
 */
export interface MachineDaemonHandoffRelayCommand {
  type: "machine_handoff_relay";
  transferId: string;
  pipePath: string;
  pipeToken: string;
}

export type MachineDaemonServerMessage =
  | MachineDaemonSleepCommand
  | MachineDaemonLogExcerptCommand
  | MachineDaemonCodexVoiceCommand
  | MachineDaemonHarnessActionCommand
  | MachineDaemonWorktreeActionCommand
  | MachineDaemonTextTaskCommand
  | MachineDaemonQuotaProbeCommand
  | MachineDaemonError
  | MachineDaemonPong
  | MachineDaemonAuthRefreshed
  | MachineDaemonUnregistered
  | MachineDaemonShutdown
  | MachineDaemonCliReleaseNotice
  | MachineDaemonCliUpdateCheck
  | MachineDaemonWarmStandbyCommand
  | MachineDaemonHandoffRelayCommand
  | { type: "machine_daemon_connected"; daemon: SerializedMachineDaemon; connectionEpoch: number; activation?: MachineDaemonActivationReceipt;
      /** The Hub's harness registry (`agent-presets.json` text), for a daemon declaring `hub_harness_registry_v1`. */
      harnessRegistry?: string }
  | MachineDaemonSpawnCommand
  | MachineDaemonStopCommand
  | MachineDaemonRequestResolveCommand
  | MachineDaemonRequestResolveResultReport
  | MachineRequestNoticeAcceptedMessage
  | MachineDaemonWorktreeCleanupCommand
  | MachineDaemonRecoverReplyCommand
  | MachineDaemonCommandLeaseRenewed
  | MachineDaemonCommandAdmissionAcked
  | MachineDaemonCommandCompletionAcked
  | MachineDaemonRunReportAcked
  | MachineDaemonRunSnapshotAcked
  | MachineDaemonActivationReceipt;
