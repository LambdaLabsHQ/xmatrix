import { agentFailureEvidence, agentFailureStatusLines, safeAgentFailureDetail } from "./agent-failure-detail.js";

export * from "./agent-status-tags.js";
import type { AgentStatusChip } from "./agent-status-tags.js";
import type {
  AgentSkill,
  LlmUsage,
} from "./authority-runtime.js";
import type { AgentLifetime } from "./authority-routes.js";

import { AGENT_PRESETS, agentPresetForLauncher } from "./agent-presets.js";
import type { AutoLaunchTags } from "./agent-auto-mention.js";
import type { OpaqueErrorCode, OpaqueFailureReason } from "./opaque-error-code.js";
import { agentFaceUrl } from "./faces.js";

export {
  AGENT_PRESETS,
  REFUSED_AGENT_HARNESSES,
  agentAccessGrant,
  agentAccessModes,
  REGISTRATION_ACCESS_ASK_CAPABILITY,
  REGISTRATION_ACCESS_ASK_CODEX_CAPABILITY,
  registrationAccessAskCapability,
  agentHarnessSpec,
  agentLaunchExecutable,
  withMachineSpawnHarness,
  agentPresetById,
  agentPresetForLauncher,
  normalizeAgentPresetRuntime,
  refusedAgentHarness,
  refusedAgentHarnessMessage,
  type AgentAccessGrant,
  type AgentAccessMode,
  type AgentHarnessSpec,
  type AgentPreset,
  type AgentPresetBackend,
  type AgentPresetId,
  type RefusedAgentHarness,
} from "./agent-presets.js";

export function agentAvatarUrlFromMetadata(
  metadata: Record<string, unknown> | undefined | null,
  agentType?: string | null
): string | undefined {
  const avatarValue = metadataStringValue(metadata, "avatarUrl") ?? metadataStringValue(metadata, "avatar_url");
  if (avatarValue) {
    return avatarValue;
  }

  const candidates = [
    metadataStringValue(metadata, "presetId"),
    metadataStringValue(metadata, "preset_id"),
    metadataStringValue(metadata, "tool"),
    metadataStringValue(metadata, "backend"),
    agentType?.trim(),
  ].filter((value): value is string => Boolean(value));

  for (const candidate of candidates) {
    // A shared backend (`acp`, `pty`) names no vendor; only dedicated
    // adapters identify their harness by backend alone.
    const preset =
      agentPresetForLauncher(candidate) ??
      AGENT_PRESETS.find(
        (item) => item.backend === candidate && item.backend !== "acp" && item.backend !== "pty",
      );
    const face = agentFaceUrl(preset?.id);
    if (face) return face;
  }

  return undefined;
}

function metadataStringValue(
  metadata: Record<string, unknown> | undefined | null,
  key: string
): string | undefined {
  if (!metadata || !(key in metadata)) return undefined;
  const value = metadata[key];
  return typeof value === "string" ? value.trim() : undefined;
}

export {
  APP_SIGN_IN_FINISH_PATH,
  DEFAULT_HUB_URL,
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  type AgentLifetime,
  type AuthProvider,
  type AuthResponse,
  type AuthUser,
} from "./authority-routes.js";

/**
 * The statuses an Agent Instance holds while its transport is live.
 *
 * `busy` and `idle` exist only in the Hub's live session — `data.instances.status`
 * is written as `online` or `offline` and never as either of them — so "is this
 * Instance live" is membership in this set, never `status === "online"`. The set
 * used to be respelled at every call site as an array, a `Set`, a union type and
 * a SQL `IN` list; the type, the predicates and the SQL below all read from here.
 */
export const LIVE_AGENT_STATUSES = ["online", "busy", "idle"] as const;
export type LiveAgentStatus = (typeof LIVE_AGENT_STATUSES)[number];

/** Every status an Instance can hold, live or not. */
export const AGENT_STATUSES = [...LIVE_AGENT_STATUSES, "offline"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export function isLiveAgentStatus(value: unknown): value is LiveAgentStatus {
  return typeof value === "string" &&
    (LIVE_AGENT_STATUSES as readonly string[]).includes(value);
}

export function isAgentStatus(value: unknown): value is AgentStatus {
  return typeof value === "string" &&
    (AGENT_STATUSES as readonly string[]).includes(value);
}

/** `... AND i.status IN (${LIVE_AGENT_STATUS_SQL})` — the same set as the predicate. */
export const LIVE_AGENT_STATUS_SQL = LIVE_AGENT_STATUSES
  .map((status) => `'${status}'`)
  .join(",");

/**
 * Why an offline Instance still belongs to its Channel (docs/instance-sleep.md).
 * `sleeping` and `interrupted` Instances are woken by the next message in their
 * Channel; `waking` is either of them while its wake is in progress;
 * `wake_failed` is one whose wake failed (`restReason` says why), which only an
 * explicit `:reborn` resumes. A stopped Instance has no rest state here: it has
 * left the Channel.
 */
export const AGENT_INSTANCE_RESTS = ["sleeping", "interrupted", "waking", "wake_failed"] as const;
export type AgentInstanceRest = (typeof AGENT_INSTANCE_RESTS)[number];

export function isAgentInstanceRest(value: unknown): value is AgentInstanceRest {
  return typeof value === "string" &&
    (AGENT_INSTANCE_RESTS as readonly string[]).includes(value);
}

/**
 * Rest states an ordinary `@<name>:<instance>` message can wake. `wake_failed`
 * and stopped (`offline` with no rest) need an explicit `:reborn` and are
 * excluded from peer rosters, 400 hints, and the `@` menu's in-conversation list.
 */
export const ADDRESSABLE_AGENT_INSTANCE_RESTS = ["sleeping", "interrupted", "waking"] as const;

export function isAddressableAgentInstance(
  instance: { status?: unknown; rest?: unknown },
): boolean {
  return isLiveAgentStatus(instance.status) ||
    (typeof instance.rest === "string" &&
      (ADDRESSABLE_AGENT_INSTANCE_RESTS as readonly string[]).includes(instance.rest));
}

/**
 * Why a connected Instance is projected `offline`. `machine_offline`: the
 * Instance's own socket is open, but the Machine Daemon that hosts its Run is
 * not (disconnected or failed delivery), so
 * nothing it is sent is acted on until that machine returns. It is a presence
 * projection only: it changes no membership, access or Run state. A resting
 * Instance carries it as its `rest_reason` once a message could not wake it
 * because its machine is offline; the machine's reconnect wakes it.
 */
export const AGENT_INSTANCE_OFFLINE_REASONS = ["machine_offline"] as const;
export type AgentInstanceOfflineReason = (typeof AGENT_INSTANCE_OFFLINE_REASONS)[number];

export function isAgentInstanceOfflineReason(value: unknown): value is AgentInstanceOfflineReason {
  return typeof value === "string" &&
    (AGENT_INSTANCE_OFFLINE_REASONS as readonly string[]).includes(value);
}

/**
 * An Instance the Channel still shows: live, offline and resting, or offline
 * because its machine is. Both offline cases keep `status: "offline"`, so
 * clients that predate `rest` or `offlineReason` treat them as gone, never as
 * idle.
 */
export function isChannelResidentInstance(
  instance: { status?: unknown; rest?: unknown; offlineReason?: unknown },
): boolean {
  return isLiveAgentStatus(instance.status) ||
    (instance.status === "offline" &&
      (isAgentInstanceRest(instance.rest) || isAgentInstanceOfflineReason(instance.offlineReason)));
}
export type AgentRuntimeWorkStatus = "idle" | "running";
/** Reported execution evidence; the receiving authority must validate each source. */
export interface AgentRuntimeMessageSource {
  channelId: string;
  messageId: string;
  sequence: number;
  entityVersion: number;
  bodyHash: string;
}
export interface AgentRuntimeExecutionEvidence {
  executionId: string;
  revision: number;
  sourceCount: number;
  sources: AgentRuntimeMessageSource[];
  state: "accepted" | "running" | "completed" | "failed" | "interrupted" | "unknown";
  inputDisposition?: "pending" | "submitted" | "resumed_existing";
  startedAtMillis: number;
  updatedAtMillis: number;
  finishedAtMillis?: number;
}
/**
 * What an Instance with work in hand is waiting on while its model produces
 * nothing (docs/design/agent-status.md). The runtime declares it; clients
 * present it and never derive it from traces.
 *
 * `tool`: a tool call (a command, a CI watch, a network request) has run past
 * the runtime's threshold without returning. `background`: the turn ended,
 * but background tasks it started are still running and will start the next
 * turn when they finish.
 */
export const AGENT_RUNTIME_WAITING_KINDS = ["tool", "background"] as const;
export type AgentRuntimeWaitingKind = (typeof AGENT_RUNTIME_WAITING_KINDS)[number];

export function isAgentRuntimeWaitingKind(value: unknown): value is AgentRuntimeWaitingKind {
  return typeof value === "string" &&
    (AGENT_RUNTIME_WAITING_KINDS as readonly string[]).includes(value);
}
export interface AgentRuntimeWaiting {
  kind: AgentRuntimeWaitingKind;
  /**
   * What it waits on, as the harness says it: a tool call's own description,
   * else its command, URL, query or tool name. An older runtime also put the
   * background count here as text ("2 tasks").
   */
  label?: string;
  /** For background tasks, how many are still running; clients word it. */
  count?: number;
  /**
   * The rest of what the harness says: the command under a described call,
   * or each background task's description.
   */
  details?: string[];
  /** When the wait began. */
  sinceMillis: number;
}
export interface AgentRuntimeState {
  status: AgentRuntimeWorkStatus;
  source?: string;
  activeChannelId?: string;
  activeMessageId?: string;
  activeThreadId?: string;
  activeTurnId?: string;
  startedAtMillis?: number;
  updatedAtMillis?: number;
  execution?: AgentRuntimeExecutionEvidence;
  recentExecutions?: AgentRuntimeExecutionEvidence[];
  waiting?: AgentRuntimeWaiting;
  /** Host-reported execution symptoms, shared by every harness. No raw diagnostics. */
  issue?: AgentRuntimeIssue;
  /** An advisory is separate from execution state, even at error severity. */
  notice?: AgentRuntimeNotice;
}

export const AGENT_RUNTIME_ISSUE_KINDS = ["retrying", "failed", "stalled"] as const;
export type AgentRuntimeIssueKind = (typeof AGENT_RUNTIME_ISSUE_KINDS)[number];
export function isAgentRuntimeIssueKind(value: unknown): value is AgentRuntimeIssueKind {
  return typeof value === "string" && (AGENT_RUNTIME_ISSUE_KINDS as readonly string[]).includes(value);
}
export interface AgentRuntimeIssue {
  kind: AgentRuntimeIssueKind;
  /** The first retry/failure, or the last progress for a stalled turn. */
  sinceMillis: number;
}

export const AGENT_RUNTIME_NOTICE_SEVERITIES = ["info", "warning", "error", "unknown"] as const;
export type AgentRuntimeNoticeSeverity = (typeof AGENT_RUNTIME_NOTICE_SEVERITIES)[number];
export function isAgentRuntimeNoticeSeverity(value: unknown): value is AgentRuntimeNoticeSeverity {
  return typeof value === "string" && (AGENT_RUNTIME_NOTICE_SEVERITIES as readonly string[]).includes(value);
}
/** Public presence carries a safe summary; the supplied text stays in the host trace. */
export interface AgentRuntimeNotice {
  severity: AgentRuntimeNoticeSeverity;
  sinceMillis: number;
}
export type AgentLifecycleLayer = "transport" | "application" | "process";
export type AgentLifecycleStatus =
  | "online"
  | "offline"
  | "reconnecting"
  | "reconnected"
  | "stale"
  | "failed"
  | "exited"
  | "blocked"
  | "stopped";
export type AgentLifecycleReason =
  | "heartbeat_timeout"
  | "reconnecting"
  | "reconnected"
  | "websocket_closed"
  | "websocket_send_failed"
  | "replaced_by_new_connection"
  | "replaced_by_reconnect"
  | "shutdown_requested"
  | "kill_blocked"
  | "token_refresh_failed"
  | "codex_timeout"
  | "app_server_exited"
  | "agent_exited"
  | "stopped"
  | "turn_failed"
  | "usage_limited"
  | "harness_signed_out"
  | "background_tasks_interrupted"
  | "unknown";

/** Canonical application-layer signal that a provider turn failed. Hub persists the channel notice. */
export const AGENT_TURN_FAILURE_LIFECYCLE_LAYER: AgentLifecycleLayer = "application";
export const AGENT_TURN_FAILURE_LIFECYCLE_STATUS: AgentLifecycleStatus = "failed";
export const AGENT_TURN_FAILURE_LIFECYCLE_REASON: AgentLifecycleReason = "turn_failed";
/** A turn failure because the provider account's usage limit is used up. */
export const AGENT_USAGE_LIMIT_LIFECYCLE_REASON: AgentLifecycleReason = "usage_limited";
/** A turn failure because the harness's own sign-in is missing or expired on its Machine. */
export const AGENT_SIGNED_OUT_LIFECYCLE_REASON: AgentLifecycleReason = "harness_signed_out";

const AGENT_TURN_FAILURE_DETAIL_MAX_CHARS = 600;

export function isAgentTurnFailureLifecycle(message: {
  layer?: string | null;
  status?: string | null;
  reason?: string | null;
}): boolean {
  return message.layer === AGENT_TURN_FAILURE_LIFECYCLE_LAYER
    && message.status === AGENT_TURN_FAILURE_LIFECYCLE_STATUS
    && (message.reason === AGENT_TURN_FAILURE_LIFECYCLE_REASON || message.reason === AGENT_USAGE_LIMIT_LIFECYCLE_REASON
      || message.reason === AGENT_SIGNED_OUT_LIFECYCLE_REASON);
}

/** The turn failed because the provider account's usage limit is used up. */
export function isAgentUsageLimitLifecycle(message: {
  layer?: string | null;
  status?: string | null;
  reason?: string | null;
}): boolean {
  return isAgentTurnFailureLifecycle(message) && message.reason === AGENT_USAGE_LIMIT_LIFECYCLE_REASON;
}

/**
 * A turn failure whose provider error says the account's usage limit or quota
 * or prepaid balance is used up. Hub reads this from the original error, so every host that
 * reports a failed turn gets the same handoff. Plain rate limiting (`429`,
 * "rate limit", "overloaded") is retried by the provider CLIs and is not a
 * usage limit.
 */
const SCOPED_BILLING_REFUSAL_PHRASES = [
  // Cursor CLI refuses non-Auto (API) models with this message while Auto
  // stays included on the same account.
  "add a payment method to continue",
] as const;

const ACCOUNT_BILLING_REFUSAL_PHRASES = [
  // A prepaid API account with nothing left (DeepSeek and Moonshot "Insufficient Balance",
  // OpenRouter "Insufficient credits", Anthropic "credit balance is too low").
  "insufficient balance", "insufficient credits", "credit balance is too low", "余额不足",
  ...SCOPED_BILLING_REFUSAL_PHRASES,
] as const;

/**
 * Whether a failed turn's provider error refuses the harness's own credential:
 * a sign-in that expired, or an API key that is missing or not accepted. Hub
 * reads it from the original error, so every host's failures are judged alike
 * (a host may report these as plain turn failures). Vendors' wording, as
 * observed: Claude Code "OAuth session expired" / "Please run /login", Codex
 * "Not logged in", Qwen Code "Missing API key", DeepSeek Harness "Authentication
 * Fails, Your api key: ****ABCD is invalid" and "no API key for provider route".
 * Claude Code's bare "Failed to authenticate" is a step, not a cause (a network
 * block in front of the API reads the same), so it alone does not count.
 */
export function isHarnessCredentialRefusalError(error: string | undefined | null): boolean {
  const lower = (error ?? "").toLowerCase();
  return HARNESS_CREDENTIAL_REFUSAL_PHRASES.some((phrase) => lower.includes(phrase)) ||
    /\bapi key\b[^\n]{0,40}\bis invalid\b/u.test(lower);
}

const HARNESS_CREDENTIAL_REFUSAL_PHRASES = [
  "api error: 401", "oauth session expired", "oauth token has expired", "not logged in", "please run /login",
  "run `claude /login`", "invalid api key", "missing api key", "no api key for", "authentication fails",
  "authentication_error", "authentication required", "login required", "401 unauthorized",
] as const;

/** Whether a provider error refuses billing/payment until fixed (no time-based reset). */
export function isAccountBillingRefusalError(error: string | undefined | null): boolean {
  const lower = (error ?? "").toLowerCase();
  return ACCOUNT_BILLING_REFUSAL_PHRASES.some((phrase) => lower.includes(phrase));
}

/** Whether a billing refusal can apply to one model's quota scope alone
 * (e.g. Cursor's `API` pool requiring a payment method while `Auto` runs
 * included) rather than an empty prepaid account balance. */
export function isScopedBillingRefusalError(error: string | undefined | null): boolean {
  const lower = (error ?? "").toLowerCase();
  return SCOPED_BILLING_REFUSAL_PHRASES.some((phrase) => lower.includes(phrase));
}

export function agentUsageLimitFromError(error: string | undefined | null): { resetsAt?: string } | undefined {
  const lower = (error ?? "").toLowerCase();
  const limited = ["usage limit", "usage_limit", "usagelimitexceeded", "hit your limit", "hit your session limit",
    "hit your weekly limit", "insufficient_quota", "exceeded your current quota", "quota exceeded",
    // Gemini CLI on a personal account: "You have exhausted your daily quota on this model."
    "exhausted your daily quota",
    // ConnectRPC / gRPC resource exhaustion surfaced as a terminal turn failure
    // (e.g. Cursor ACP `Internal error | code=-32603 | [resource_exhausted] Error`,
    // Google/gRPC `RESOURCE_EXHAUSTED`) after the harness's own retries failed.
    "resource_exhausted", "resource exhausted",
    ...ACCOUNT_BILLING_REFUSAL_PHRASES]
    .some((phrase) => lower.includes(phrase))
    || ((lower.includes("limit reached") || lower.includes("quota reached")) && lower.includes("reset"));
  if (!limited) return undefined;
  // Claude Code's legacy result text `Claude AI usage limit reached|<unix seconds>`.
  const seconds = /usage limit reached\|(\d{1,12})/u.exec(error ?? "")?.[1];
  const reset = seconds ? new Date(Number(seconds) * 1000) : undefined;
  return reset && Number.isFinite(reset.getTime()) ? { resetsAt: reset.toISOString().replace(/\.000Z$/u, "Z") } : {};
}

export function boundAgentTurnFailureDetail(detail: string | undefined | null): string {
  const compact = (detail ?? "").replace(/\s+/gu, " ").trim();
  if (!compact) return "";
  return Array.from(compact).slice(0, AGENT_TURN_FAILURE_DETAIL_MAX_CHARS).join("");
}

export function agentTurnFailureNoticeBody(input: {
  agentName: string;
  detail?: string | null;
}): string {
  const name = input.agentName.trim() || "agent";
  const detail = boundAgentTurnFailureDetail(safeAgentFailureDetail(input.detail));
  const cause = detail
    ? `xMatrix could not complete this ${name} turn: ${detail}`
    : `xMatrix could not complete this ${name} turn.`;
  return [cause, ...(!detail ? ["The harness supplied no error detail."] : []),
    ...agentFailureStatusLines(agentFailureEvidence(input.detail))].join("\n");
}

export interface AgentLifecycleSnapshot {
  presence?: AgentLifecycleStatus;
  run?: AgentLifecycleStatus;
  process?: AgentLifecycleStatus;
}

export interface SerializedAgent {
  id: string;
  /** Retained compatibility address, independent of the display label. */
  addressName?: string;
  /**
   * Globally unique live instance id. Present only when serialization is scoped
   * to one concrete channel-active session.
   */
  instanceId?: string;
  /**
   * Per-channel ordinal used only for channel-visible addressing such as
   * `@agent:1`. It is not an instance identity and must not key traces,
   * controls, storage, or cross-channel relations.
   */
  channelInstanceId?: string;
  userId: string;
  name: string;
  type: string;
  lifetime: AgentLifetime;
  email: string;
  metadata: Record<string, unknown>;
  connectedAt: string;
  lastSeenAt: string;
  status: AgentStatus;
  /** Set only with `status: "offline"`: a live Instance whose machine is unreachable, or a
   * resting one (`sleeping`/`interrupted`) a message could not wake because its machine is
   * offline; that one wakes when the machine reconnects. */
  offlineReason?: AgentInstanceOfflineReason;
  avatarUrl?: string;
  activity?: string;
  files?: string[];
  intent?: string;
  runtimeState?: AgentRuntimeState;
  model?: string;
  usage?: LlmUsage;
  skills?: AgentSkill[];
  instances?: SerializedAgentInstance[];
}

export interface SerializedMachineDaemon {
  id: string;
  userId: string;
  name: string;
  email: string;
  metadata: Record<string, unknown>;
  connectedAt: string;
  lastSeenAt: string;
  status: AgentStatus;
  activity?: string;
  machineId?: string;
  /** The owner's name for this Machine; data, not identity. */
  machineName?: string;
  /** For a WSL distribution, the Machine id of its Windows host. */
  parentMachineId?: string;
  /** Its owner keeps it out of automatic assignment; absent, it takes part. */
  autoAssign?: false;
  /** Agent Runs starting or running on this Machine. */
  activeRuns?: number;
  /**
   * Set while this online daemon has left work unanswered: since when a command
   * sent to it has waited unclaimed, or a lease it held has lapsed, past a
   * minute. `status` and `lastSeenAt` follow connection events only, so this is
   * the evidence that an "online" route is not actually responding. Presence
   * only; absent from Hubs that predate it.
   */
  unansweredSince?: string;
  /**
   * Set while this online daemon recently failed a `codex_voice` `start` within
   * the breaker window with no newer `ready` start since. Presence only.
   */
  codexVoiceFailedAt?: string;
  /** Latest operating-system computer name; an observation, never identity. */
  hostname?: string;
  hostId?: string;
  hostName?: string;
  daemonVersion?: string;
  cliVersion?: string;
  appVersion?: string;
}

/**
 * Provider-neutral live presentation produced by an Agent runtime adapter.
 *
 * Every runtime family maps its native events into this contract before the
 * snapshot reaches Hub/Web. Omitted fields mean "not authoritatively
 * reported"; consumers and adapters must not invent vendor defaults. Dynamic
 * vendor labels belong in `statusChips` instead of new fixed fields.
 */
export interface AgentPresentationSnapshot {
  /** Choices observed by the exact runtime; [] clears a removed catalog. */
  parameters?: import("./harness-parameters.js").HarnessParameter[];
  model?: string;
  models?: AgentModelInfo[];
  /** Currently selected reasoning effort, when reported by the runtime. */
  effort?: string;
  /** Model queued while busy to take effect at the next turn boundary. */
  pendingModel?: string;
  /** Reasoning effort queued while busy to take effect at the next turn boundary. */
  pendingEffort?: string;
  /** Commands advertised by the exact live runtime plus its reviewed catalog. */
  commands?: AgentInstanceCommand[];
  /** Extensible runtime labels captured into immutable message headers. */
  statusChips?: AgentStatusChip[];
  /** Token, context, cost, and quota facts reported by the runtime/provider. */
  usage?: LlmUsage;
}

/** Runtime-owned display and capability observations, independent of Instance identity.
 * Add presentation fields here so durable normalization must account for them. */
export interface AgentInstancePresentation extends AgentPresentationSnapshot {
  clientVersion?: string;
  hostName?: string;
  workspace?: WorkspaceRef;
  workspaceName?: string;
  /** Ref from which the daemon materialized this Run worktree. */
  runWorktreeBaseRef?: string;
  /** Temporary work fields travel only on the live activity stream. */
  activity?: string;
  files?: string[];
  intent?: string;
  gitBranch?: string;
  runtimeState?: AgentRuntimeState;
  capabilities?: string[];
  goal?: AgentGoalStatus;
  modelsObservedAt?: string;
  parametersObservedAt?: string;
}

export interface SerializedAgentInstance extends AgentInstancePresentation {
  /** Globally unique Instance id, used for traces, controls and storage. */
  id: string;
  /** Channel-local ordinal for addresses such as `@agent:1`. */
  channelInstanceId?: string;
  /** An ordinal is addressable only inside this Channel. */
  channelId?: string;
  label: string;
  connectedAt: string;
  lastSeenAt: string;
  status: AgentStatus;
  /** An offline, resting Instance remains its Channel's and wakes on a message. */
  rest?: AgentInstanceRest;
  /** The failure reported with `rest: "wake_failed"`. */
  restReason?: OpaqueFailureReason;
  /** A live Instance's Machine is unreachable. */
  offlineReason?: AgentInstanceOfflineReason;
  machineId?: string;
  /** Mutable OS observation; never selects or authorizes a Machine. */
  hostname?: string;
  hostId?: string;
  cwd?: string;
  /** Repository admitted for this Run, for display only. */
  repository?: string;
  /** The Run started in its xMatrix-managed working directory: no repository
   * and no directory of the person's, so there is nothing to name until it
   * checks one out. */
  managedWorkspace?: true;
  /** Repositories this Run checked out itself (`xmatrix repo checkout`), in
   * the order it first asked for them. Only ever grows while the Instance's
   * version stands, so a longer list is the newer one. For display only. */
  checkedOutRepositories?: string[];
  /** Legacy wire field; current runtime discovery uses commands and capabilities. */
  skills?: AgentSkill[];
}

/**
 * How a runtime-advertised slash command should be handled by Hub.
 * - `passthrough` (default): deliver `@agent:n /cmd ...` as the leading slash
 *   command to the underlying agent (no Hub interception).
 * - `typed`: Hub intercepts into a known control path (`/model`, `/effort`,
 *   `/goal`, …) instead of forwarding as an LLM prompt.
 */
export type AgentInstanceCommandMode = "passthrough" | "typed";

/**
 * Runtime-advertised instance slash command for Composer completion and
 * optional typed control routing.
 */
export interface AgentInstanceCommand {
  /** Command token including leading slash, e.g. `/effort`. */
  token: string;
  label: string;
  description?: string;
  mode?: AgentInstanceCommandMode;
  /**
   * Named dynamic argument source for the next segment after the command.
   * When omitted and freeform is not set, the command has no completable args.
   */
  argumentSource?: "agent-models" | "agent-efforts";
  /** When true, remaining text after the command is free-form. */
  freeform?: boolean;
}

/**
 * One status chip rendered in live instance UI and agent message headers.
 * Values are snapshots; historical messages keep the chips captured at send.
 */
export interface AgentGoalStatus {
  active?: boolean;
  objective?: string;
  status?: string;
  updatedAt?: string;
  reason?: string;
  nextAction?: string;
  tokensUsed?: number;
  timeUsedSeconds?: number;
  iterationCount?: number;
  contextUsed?: number;
  toolCallCount?: number;
}

export interface AgentModelReasoningEffort {
  reasoningEffort: string;
  description?: string;
}

export interface AgentModelInfo {
  id: string;
  model: string;
  /** Other selectors and display names the runtime lists for this same model
   * (Claude's `opus` beside `default`), kept when the catalog collapses them. */
  aliases?: string[];
  displayName?: string;
  description?: string;
  hidden?: boolean;
  isDefault?: boolean;
  defaultReasoningEffort?: string;
  supportedReasoningEfforts?: AgentModelReasoningEffort[];
  inputModalities?: string[];
  supportsPersonality?: boolean;
  upgrade?: string;
  /** The `scope`s of the provider's scoped quota windows that constrain this
   * model (Claude's family, `Fable`; Cursor's pool, `Auto` or `API`). Kept
   * apart from the names a person selects a model by. */
  quotaScopes?: string[];
}

export type WorkspaceVisibility = "private" | "channel" | "space";

export interface WorkspaceRef {
  machineId: string;
  canonicalCwd: string;
}

export interface SerializedWorkspace extends WorkspaceRef {
  ownerUserId: string;
  hostId: string;
  hostName?: string;
  hostname?: string;
  canonicalCwd: string;
  displayName: string;
  repoRoot?: string;
  gitRemote?: string;
  gitBranch?: string;
  runtimesSeen: string[];
  boundChannelIds: string[];
  visibility: WorkspaceVisibility;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
  metadata?: Record<string, unknown>;
}

/**
 * The statuses a Run holds until it has exited: it still owns its Instance and
 * workspace, so "is this Run active" is membership in this set. Like
 * {@link LIVE_AGENT_STATUSES}, the type, the predicate and the SQL read from here.
 */
export const ACTIVE_RUN_STATUSES = ["starting", "running", "stopping"] as const;
export type ActiveRunStatus = (typeof ACTIVE_RUN_STATUSES)[number];

/**
 * The statuses a Run holds once it has exited. Like {@link ACTIVE_RUN_STATUSES},
 * the type, the predicate and the SQL read from here, so callers never respell it.
 */
export const TERMINAL_RUN_STATUSES = ["stopped", "failed", "exited", "completed"] as const;
export type TerminalRunStatus = (typeof TERMINAL_RUN_STATUSES)[number];

/** Every status a Run can hold, active or not. */
export const RUN_STATUSES = [...ACTIVE_RUN_STATUSES, ...TERMINAL_RUN_STATUSES] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export function isActiveRunStatus(value: unknown): value is ActiveRunStatus {
  return typeof value === "string" &&
    (ACTIVE_RUN_STATUSES as readonly string[]).includes(value);
}

export function isTerminalRunStatus(value: unknown): value is TerminalRunStatus {
  return typeof value === "string" &&
    (TERMINAL_RUN_STATUSES as readonly string[]).includes(value);
}

export function isRunStatus(value: unknown): value is RunStatus {
  return typeof value === "string" &&
    (RUN_STATUSES as readonly string[]).includes(value);
}

/** `... AND r.status IN (${ACTIVE_RUN_STATUS_SQL})` — the same set as the predicate. */
export const ACTIVE_RUN_STATUS_SQL = ACTIVE_RUN_STATUSES
  .map((status) => `'${status}'`)
  .join(",");

/** `... AND r.status IN (${TERMINAL_RUN_STATUS_SQL})` — the same set as the predicate. */
export const TERMINAL_RUN_STATUS_SQL = TERMINAL_RUN_STATUSES
  .map((status) => `'${status}'`)
  .join(",");

/** Kept only for the spawn field older daemons read; Agents no longer run in a local sandbox. */
export type AgentSandboxMode = "off";

export type MachineRequestRememberPolicy = "once" | "instance" | "exact" | { prefixLen: number };

/** An environment variable name a secret can be injected as. */
export const SECRET_ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,119}$/u;

/** How a Space secret reaches an Agent Run: `auto` to any live Run in the
 * Space whenever it asks; `ask` only after a Space admin approves that Run on
 * a card in its Channel. Nothing is injected when a Run starts. */
export const SPACE_SECRET_ACCESS = ["auto", "ask"] as const;
export type SpaceSecretAccess = (typeof SPACE_SECRET_ACCESS)[number];

export function isSpaceSecretAccess(value: unknown): value is SpaceSecretAccess {
  return value === "auto" || value === "ask";
}

/** A secret of a Space, as its members see it; the value is never included. */
export interface SpaceSecretEntry {
  secretRef: string;
  envName: string;
  description?: string;
  access: SpaceSecretAccess;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

/** A card an Agent posts in its Channel for a Space secret it may not read yet. */
export const SECRET_REQUEST_MESSAGE_KIND = "xmatrix.system.secret-request";

/** What a secret request card asks for; the value is typed on the card and
 * never carried here. `envName` is the Agent's suggestion for a secret the
 * Space does not hold yet; a saved secret keeps its own. */
export interface SecretRequestCard {
  secretRef: string;
  envName?: string;
  description?: string;
  reason?: string;
  agentName?: string;
  runId: string;
  channelId: string;
}

/** The trusted `secretRequest` metadata of a card, or null. */
export function parseSecretRequestCard(value: unknown): SecretRequestCard | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const text = (field: string, max: number) => typeof row[field] === "string" && (row[field] as string).trim() &&
    (row[field] as string).length <= max ? (row[field] as string).trim() : undefined;
  const secretRef = text("secretRef", 160), envName = text("envName", 120);
  const runId = text("runId", 300), channelId = text("channelId", 200);
  if (!secretRef || (envName && !SECRET_ENV_NAME_PATTERN.test(envName)) || !runId || !channelId) return null;
  const optional = (field: string, max: number) => { const item = text(field, max); return item ? { [field]: item } : {}; };
  return { secretRef, ...(envName ? { envName } : {}), ...optional("description", 600), ...optional("reason", 600),
    ...optional("agentName", 120), runId, channelId };
}

/** A card an Agent posts asking that Space secrets be read without asking each time. */
export const SECRET_ACCESS_REQUEST_MESSAGE_KIND = "xmatrix.system.secret-access-request";

/** The most secrets one such card names. */
export const SECRET_ACCESS_REQUEST_MAX = 100;

/** What a secret access card asks: that each named secret become `auto`. A
 * Space admin chooses which of them, on the card; the Agent changes nothing. */
export interface SecretAccessRequestCard {
  secretRefs: string[];
  reason?: string;
  agentName?: string;
  runId: string;
  channelId: string;
}

/** The trusted `secretAccessRequest` metadata of a card, or null. */
export function parseSecretAccessRequestCard(value: unknown): SecretAccessRequestCard | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const text = (item: unknown, max: number) => typeof item === "string" && item.trim() && item.length <= max
    ? item.trim() : undefined;
  const listed = Array.isArray(row.secretRefs) ? row.secretRefs.map((item) => text(item, 160)) : [];
  const secretRefs = [...new Set(listed.filter((item): item is string => item !== undefined))];
  const runId = text(row.runId, 300), channelId = text(row.channelId, 200);
  if (!secretRefs.length || secretRefs.length !== listed.length || secretRefs.length > SECRET_ACCESS_REQUEST_MAX ||
      !runId || !channelId) return null;
  const reason = text(row.reason, 600), agentName = text(row.agentName, 120);
  return { secretRefs, ...(reason ? { reason } : {}), ...(agentName ? { agentName } : {}), runId, channelId };
}

/** One repo the Channel's Space is authorized to launch an Agent into. */
export interface LaunchTargetRepo {
  /** The reference a mention carries, e.g. `owner/repo`. */
  value: string;
  private: boolean;
  /** GitHub project purpose; optional on older Hubs or repositories without one. */
  description?: string;
}

/**
 * Why a Space has no repo targets. Selection asks exactly what the machine's
 * credential mint asks — a configured connector for this Channel's Space — so a
 * repo offered here is a repo the run can actually be given a token for.
 */
export type LaunchTargetRepoStatus = "authorized" | "not-connected" | "unavailable";

/**
 * The launch targets of one Space, already authorized.
 *
 * Repos come from the Space; registered directories are local paths and are
 * returned only for the caller. The two lists are disjoint by
 * construction, so no client re-derives a repo from a directory.
 */
export interface SpaceLaunchTargetsResponse {
  spaceId: string;
  repos: LaunchTargetRepo[];
  repoStatus: LaunchTargetRepoStatus;
  /** Present when `repoStatus` is not `authorized`. */
  repoStatusDetail?: string;
  workspaces: SerializedWorkspace[];
}

/**
 * Read-only launch preview requested while composing a message. Evaluates
 * against the Space's authorized registrations (and optional Channel context)
 * without allocating a Run, writing a message, or storing decision evidence.
 */
export interface SpaceLaunchPreviewRequest {
  body: string;
  channelId?: string;
  askToStart?: boolean;
  tags?: AutoLaunchTags;
}

export interface SpaceLaunchPreviewSelection {
  harness: string;
  machineId: string;
  machineName?: string;
  model?: string;
  defaultModel?: string;
  useRuntimeDefaultModel?: boolean;
  effort?: string;
  repo?: string;
  pwd?: string;
  parameters?: Record<string, string>;
  source: "jev" | "deterministic";
}

export type SpaceLaunchPreviewResponse =
  | { spaceId: string; decision: "summon"; selection: SpaceLaunchPreviewSelection }
  | { spaceId: string; decision: "conversation" }
  | { spaceId: string; decision: "unavailable"; code: OpaqueErrorCode };
