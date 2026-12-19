import {
  decideVoiceBlockPlacement,
  deriveVoiceBlockSummary,
  formatAutoLaunchMention,
  machineMentionValue,
  unwrapMarkdownLinks,
  VOICE_BLOCK_METADATA_KEY,
  type AgentRegistrationSummary,
  type BlockFold,
  type VoiceBlockMetadata,
  type VoiceSessionMode,
} from "@xmatrix/protocol";
import type {
  VoiceFinalReplyAction,
  VoiceHandoffPayload,
  VoiceHandoffSurfaceRef,
} from "./codex-voice-client";
import type { SpaceLiveEvent } from "./space-live-events";
import type {
  VoiceActiveSurface,
  VoiceChannelMessageEntry,
} from "./space-voice-context";
import { stripVoiceDirectives } from "./viewport-bridge";

export type {
  VoiceFinalReplyAction,
  VoiceHandoffPayload,
  VoiceHandoffSurfaceRef,
};

/**
 * Per-call open Voice Channel & real xMatrix Agent Brain 2 coordinator.
 *
 * Keeps voice completely decoupled from bespoke per-action Space tools and
 * keeps voice handoffs cleanly separated from Channel document prose:
 * - Lazily creates one regular `open` Channel on the first spoken turn or task
 *   delegation (no clutter on accidental mic clicks).
 * - Enforces a strict fail-closed P0#2 audience boundary (`canWriteToOpenChannel`):
 *   if the voice session has loaded any restricted Page or closed Channel context,
 *   no open Channel is created and no title, transcript, or handoff body is
 *   written to an open Channel.
 * - Persists spoken dialogue into one living transcript block via `launch: false`
 *   and versioned transcript checkpoints. Only delegated tasks start work.
 * - Dispatches natural-language tasks as runtime `voiceHandoff` records linked
 *   to the active `voiceBlockId` (`clientMessageId: handoffId`, stable UUID per
 *   delegation item), without inserting `[Voice task]` prose or splitting the
 *   living transcript block. First handoff includes `@agent` (`start`);
 *   follow-ups send intent only (`steer`).
 * - Speaks ONLY the authoritative finalized reply named by the Hub invocation
 *   receipt (`execution.finalReply.messageId`) plus Norn question/confirm cards,
 *   and triggers auto-hangup strictly on a matching structured
 *   `execution.finalReply.voiceAction` (`callId` + `handoffId`).
 */

export interface VoiceSessionChannelInfo {
  id: string;
  name: string;
  isRestricted?: boolean;
}

export interface VoiceTranscriptTurn {
  role: "user" | "assistant";
  text: string;
}

export type VoiceHandoffStatus =
  | "dispatched"
  | "running"
  | "needs_input"
  | "completed"
  | "failed"
  | "superseded";

export interface VoiceHandoffRecord {
  readonly handoffId: string;
  readonly callId: string;
  readonly voiceBlockId: string;
  readonly previousHandoffId?: string;
  readonly intent: string;
  readonly summon?: string;
  readonly surface?: VoiceHandoffSurfaceRef;
  readonly status: VoiceHandoffStatus;
  readonly agentLabel?: string;
  readonly machineLabel?: string;
  readonly phaseLabel?: string;
  readonly finalReplyMessageId?: string;
  readonly questionMessageId?: string;
  readonly errorMessage?: string;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface VoiceHandoffReceipt {
  readonly executionState?: "accepted" | "running" | "completed" | "failed" | "interrupted" | "unknown";
  readonly launchState?: string;
  readonly agentName?: string;
  readonly targetHarness?: string;
  readonly hostName?: string;
  readonly runId?: string;
  readonly instanceId?: string;
  readonly phase?: string;
  readonly errorMessage?: string;
  readonly finalReplyMessageId?: string | null;
  readonly voiceAction?: VoiceFinalReplyAction | null;
}

export interface VoiceDelegateTaskOptions {
  readonly itemId?: string;
  readonly retryHandoffId?: string;
  readonly surfaceOverride?: VoiceHandoffSurfaceRef;
  readonly previousHandoffIdOverride?: string;
}

export interface VoiceAgentReplyPayload {
  signal: AbortSignal;
  channelId: string;
  channelName: string;
  handoffId: string;
  messageId: string;
  agentLabel: string;
  rawBody: string;
  spokenText: string;
  shouldEndCall: boolean;
}

export interface VoiceAgentQuestionPayload {
  signal: AbortSignal;
  channelId: string;
  channelName: string;
  messageId: string;
  rawBody: string;
  spokenText: string;
}

export interface VoiceSessionChannelBridgeConfig {
  spaceId: string;
  spaceName: string;
  memberName: string;
  userId?: string | null;
  mode?: VoiceSessionMode;
  anchoredChannel?: VoiceSessionChannelInfo | null;
  callId?: string;
  silenceSplitMs?: number;
  now?: () => number;
  voiceMachineId?: string | null;
  voiceMachineName?: string | null;
  getRegistrations?: () => readonly AgentRegistrationSummary[];
  getChannelActiveAgentSummon?: () => string | null;
  getActiveSurface: () => VoiceActiveSurface;
  /**
   * P0#2 audience boundary: returns false whenever the voice session holds or
   * has touched restricted Page or closed Channel context, blocking ALL writes
   * (channel creation/title, transcripts, and model-generated task bodies) to
   * an open Voice Channel.
   */
  canWriteToOpenChannel?: () => boolean;
  createChannel: (input: {
    spaceId: string;
    memberName: string;
    body: string;
    requestKey: string;
  }) => Promise<VoiceSessionChannelInfo>;
  postMessage: (input: {
    channelId: string;
    body: string;
    launch: boolean;
    clientMessageId?: string;
    underMessageId?: string;
    metadata?: Record<string, unknown>;
    fold?: BlockFold;
    voiceHandoff?: VoiceHandoffPayload;
  }) => Promise<{ messageId?: string; entityVersion?: number }>;
  patchMessage: (input: {
    channelId: string;
    messageId: string;
    body: string;
    baseBody?: string;
    expectedEntityVersion?: number;
    fold?: BlockFold | null;
  }) => Promise<{ entityVersion?: number } | void>;
  fetchHistory: (
    channelId: string,
    limit: number,
    signal?: AbortSignal,
  ) => Promise<VoiceChannelMessageEntry[]>;
  /**
   * Authoritative execution receipt lookup (`execution.state`, `launches`,
   * `execution.finalReply.messageId`, and structured `voiceAction`) so Voice
   * reports real handoff progress, speaks strictly the finalized reply, and
   * hangs up only when `callId` and `handoffId` both match.
   */
  fetchHandoffReceipt?: (
    channelId: string,
    sourceMessageId: string,
    signal?: AbortSignal,
  ) => Promise<VoiceHandoffReceipt | null>;
  /**
   * Legacy single-field final reply lookup fallback used by older tests.
   */
  fetchFinalReplyMessageId?: (
    channelId: string,
    sourceMessageId: string,
    signal?: AbortSignal,
  ) => Promise<string | null>;
  onChannelReady?: (channel: VoiceSessionChannelInfo) => void;
  onActiveVoiceBlockChange?: (messageId: string | null) => void;
  onHandoffsChange?: (handoffs: readonly VoiceHandoffRecord[]) => void;
  onChannelDocumentUpdate?: (message: VoiceChannelMessageEntry) => void;
  onStatusLabel?: (label: string) => void;
  onAgentReply: (payload: VoiceAgentReplyPayload) => void;
  onAgentQuestion: (payload: VoiceAgentQuestionPayload) => void;
  pollIntervalMs?: number;
  maxBusyPollMs?: number;
}

const DEFAULT_POLL_INTERVAL_MS = 5_000;
const DEFAULT_MAX_BUSY_POLL_MS = 180_000;
const MAX_TRANSCRIPT_BLOCK_CHARS = 12_000;

function createCanonicalUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Validates structured `execution.finalReply.voiceAction` from Hub receipts. */
export function parseVoiceFinalReplyAction(raw: unknown): VoiceFinalReplyAction | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  if (candidate.kind !== "end_call") return null;
  const callId = typeof candidate.callId === "string" ? candidate.callId.trim() : "";
  const handoffId = typeof candidate.handoffId === "string" ? candidate.handoffId.trim() : "";
  if (!callId || !handoffId) return null;
  return { kind: "end_call", callId, handoffId };
}

/**
 * Resolves the optional `voiceHandoff.surface` reference per Hub contract:
 * - Global Space views omit `surface`.
 * - Channel Voice anchored to the currently viewed Channel omits `surface`.
 * - Restricted views outside the anchored Channel omit `surface`.
 * - Titles are never included; only `{ kind, id }` is sent so Hub enforces access.
 */
export function buildVoiceHandoffSurface(input: {
  mode: VoiceSessionMode;
  activeSurface: VoiceActiveSurface;
  anchoredChannel?: VoiceSessionChannelInfo | null;
}): VoiceHandoffSurfaceRef | undefined {
  const { activeSurface, mode, anchoredChannel } = input;
  if (activeSurface.kind !== "channel" && activeSurface.kind !== "page") {
    return undefined;
  }
  const id = activeSurface.id?.trim();
  if (!id) return undefined;
  if (mode === "channel" && anchoredChannel && activeSurface.kind === "channel" && id === anchoredChannel.id) {
    return undefined;
  }
  if (activeSurface.isRestricted) {
    return undefined;
  }
  return { kind: activeSurface.kind, id };
}

function parseSummonLabels(summon: string | null): { agentLabel?: string; machineLabel?: string } {
  if (!summon) return {};
  const trimmed = summon.trim();
  const agentMatch = /^@([a-zA-Z0-9._-]+(?::[1-9]\d*)?)/u.exec(trimmed);
  const machineMatch = /\bmachine:(?:"([^"]+)"|([^\s]+))/u.exec(trimmed);
  const agentLabel = agentMatch?.[1] && agentMatch[1] !== "auto" ? agentMatch[1] : undefined;
  const machineLabel = (machineMatch?.[1] ?? machineMatch?.[2])?.trim() || undefined;
  return {
    ...(agentLabel ? { agentLabel } : {}),
    ...(machineLabel ? { machineLabel } : {}),
  };
}

function isEligibleRegistration(reg: AgentRegistrationSummary): boolean {
  return (
    reg.state === "enabled" &&
    reg.routingReady &&
    reg.live?.machine.online !== false
  );
}

function formatRegistrationSummon(reg: AgentRegistrationSummary): string {
  const machine = machineMentionValue(reg.key.machineId, reg.machineName);
  return formatAutoLaunchMention(
    {
      harness: reg.key.harness,
      ...(machine ? { machine } : {}),
    },
    true,
  );
}

/**
 * Chooses the initial `@agent` launch mention for the Voice Channel's backing
 * xMatrix Agent Run, preferring the signed-in user's own online Codex
 * registration on the voice machine and falling back cleanly to `@auto`.
 */
export function selectVoiceBackingAgentSummon(input: {
  registrations?: readonly AgentRegistrationSummary[];
  userId?: string | null;
  voiceMachineId?: string | null;
  voiceMachineName?: string | null;
}): string {
  const eligible = (input.registrations ?? []).filter(isEligibleRegistration);
  const owned = input.userId
    ? eligible.filter((reg) => reg.key.ownerUserId === input.userId)
    : [];

  if (input.voiceMachineId) {
    const ownedCodexOnVoiceMachine = owned.find(
      (reg) =>
        reg.key.machineId === input.voiceMachineId &&
        reg.key.harness.toLowerCase() === "codex",
    );
    if (ownedCodexOnVoiceMachine) {
      return formatRegistrationSummon(ownedCodexOnVoiceMachine);
    }
    const ownedAnyOnVoiceMachine = owned.find(
      (reg) => reg.key.machineId === input.voiceMachineId,
    );
    if (ownedAnyOnVoiceMachine) {
      return formatRegistrationSummon(ownedAnyOnVoiceMachine);
    }
  }

  const ownedCodex = owned.find(
    (reg) => reg.key.harness.toLowerCase() === "codex",
  );
  if (ownedCodex) return formatRegistrationSummon(ownedCodex);

  if (owned[0]) return formatRegistrationSummon(owned[0]);

  return "@auto";
}

const EXPLICIT_MENTION_RE = /(?:^|[\s([{"'「『（])[@＠][a-zA-Z0-9][a-zA-Z0-9._-]*(?::[1-9]\d*)?/u;

/**
 * Derives an exact `@agentName:ordinal` summon from the most recent non-activity
 * Agent message in a Channel so Channel Voice naturally continues with that
 * Channel's active collaborator instead of spawning an unrelated Agent.
 */
export function selectChannelActiveAgentSummon(
  messages: readonly VoiceChannelMessageEntry[],
): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg || msg.isActivity || msg.kind !== "agent") continue;
    const rawName = (msg.agentName || msg.author || "").trim();
    if (!rawName || /\s/u.test(rawName)) continue;
    const instanceId = msg.instanceId?.trim() ?? "";
    const ordinalMatch = /:([1-9]\d*)$/u.exec(instanceId);
    if (ordinalMatch) {
      return `@${rawName}:${ordinalMatch[1]}`;
    }
    return `@${rawName}`;
  }
  return null;
}

/**
 * Resolves the summon mention for a delegated voice task in Channel Voice mode:
 * explicit user `@mentions` pass through untouched; otherwise prefer the
 * Channel's active Agent before falling back to the Space backing Agent selector.
 */
export function selectChannelVoiceAgentSummon(input: {
  task: string;
  channelActiveAgentSummon?: string | null;
  registrations?: readonly AgentRegistrationSummary[];
  userId?: string | null;
  voiceMachineId?: string | null;
  voiceMachineName?: string | null;
}): string | null {
  if (EXPLICIT_MENTION_RE.test(input.task)) return null;
  const active = input.channelActiveAgentSummon?.trim();
  if (active) return active;
  return selectVoiceBackingAgentSummon({
    registrations: input.registrations,
    userId: input.userId,
    voiceMachineId: input.voiceMachineId,
    voiceMachineName: input.voiceMachineName,
  });
}

/** Formats spoken conversation turns into one clean living Markdown transcript block. */
export function formatVoiceTranscriptBlock(
  turns: readonly VoiceTranscriptTurn[],
  maxChars = MAX_TRANSCRIPT_BLOCK_CHARS,
): string {
  const header = "**Voice transcript**";
  const lines: string[] = [];
  for (const turn of turns) {
    const cleaned = turn.text.replace(/\s+/gu, " ").trim();
    if (!cleaned) continue;
    const speaker = turn.role === "user" ? "You" : "Voice";
    lines.push(`- **${speaker}**: ${cleaned}`);
  }
  if (lines.length === 0) return header;

  let body = `${header}\n\n${lines.join("\n")}`;
  if (body.length <= maxChars) return body;

  const kept: string[] = [];
  let total = header.length + 34;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]!;
    if (total + line.length + 1 > maxChars && kept.length > 0) break;
    kept.unshift(line);
    total += line.length + 1;
  }
  body = `${header}\n\n- _… earlier turns omitted_\n${kept.join("\n")}`;
  return body;
}

/**
 * Formats a delegated voice handoff body:
 * - First handoff includes only the launch summon line plus the user's intent.
 * - Subsequent handoffs (steers/follow-ups) send only the user's intent.
 * Fixed voice delivery and hangup instructions are injected by Hub runtime,
 * never embedded into Channel prose.
 */
export function formatVoiceChannelTaskBody(input: {
  summon: string | null;
  task: string;
}): string {
  const intent = input.task.trim();
  const summon = input.summon?.trim();
  if (!summon) return intent;
  return `${summon}\n\n${intent}`;
}

/** Strips noisy markdown/code syntax and control directives so voice playback sounds natural. */
export function formatAgentReplyForSpeech(rawBody: string, maxChars = 1_100): string {
  const withoutFences = rawBody.replace(/```[\s\S]*?```/gu, " [code omitted] ");
  // Strip any residual voice directives BEFORE removing markdown underscores so
  // tokens such as `[[end_call]]` cannot degrade into `[[endcall]]`.
  const withoutDirectives = stripVoiceDirectives(withoutFences);
  const unwrappedLinks = unwrapMarkdownLinks(withoutDirectives);
  const strippedMarkdown = unwrappedLinks
    .replace(/^#{1,6}\s+/gmu, "")
    .replace(/[*_`~>]+/gu, "")
    .replace(/\r?\n+/gu, " ")
    .replace(/\s{2,}/gu, " ")
    .trim();
  if (!strippedMarkdown) return "";
  if (strippedMarkdown.length <= maxChars) return strippedMarkdown;
  return `${strippedMarkdown.slice(0, maxChars - 1).trimEnd()}…`;
}

function summarizeProgressLine(body: string): string {
  const clean = formatAgentReplyForSpeech(body, 96);
  return clean ? `Thinking: ${clean}` : "Thinking: Voice Agent working…";
}

export class VoiceSessionChannelBridge {
  private readonly config: VoiceSessionChannelBridgeConfig;
  private readonly mode: VoiceSessionMode;
  private readonly callId: string;
  private readonly now: () => number;
  private voiceMachineId: string | null;
  private voiceMachineName: string | null;
  private readonly pollIntervalMs: number;
  private readonly maxBusyPollMs: number;

  private channel: VoiceSessionChannelInfo | null = null;
  private ensureChannelPromise: Promise<VoiceSessionChannelInfo | null> | null = null;
  private readonly createRequestKey: string;
  private transcriptMessageId: string | null = null;
  private transcriptEntityVersion: number | null = null;
  private lastPostedTranscriptBody: string | null = null;
  private transcriptSegmentIndex = 0;
  private transcriptSegmentStartedAt = 0;
  private transcriptLastTurnAt = 0;
  private transcriptAnchorMessageId: string | null = null;
  private explicitAnchorMessageId: string | null = null;
  private externalWriteSinceActiveBlock = false;
  private hasUserSpoken = false;
  private transcriptSegmentStartIndex = 0;
  private persistedTranscriptTurnCount = 0;
  private readonly transcriptTurns: VoiceTranscriptTurn[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  private agentLaunched = false;
  private replyLifetime = new AbortController();
  private busySinceAt = 0;
  private pendingTaskId: string | null = null;
  private lastDispatchedHandoffId: string | null = null;
  private readonly itemIdToHandoffId = new Map<string, string>();
  private readonly dispatchedItemIds = new Set<string>();
  private readonly inFlightItemIds = new Set<string>();
  private readonly handoffs: VoiceHandoffRecord[] = [];

  private readonly ownMessageIds = new Set<string>();
  private readonly announcedSnapshots = new Map<string, string>();
  private readonly syncedChannelDocSnapshots = new Map<string, string>();
  private readonly observedAgentMessages = new Map<string, { author: string; body: string }>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollInFlight = false;
  private receiptCheckInFlight = false;
  private receiptCheckQueued = false;
  private disposed = false;

  constructor(config: VoiceSessionChannelBridgeConfig) {
    this.config = config;
    this.mode = config.mode === "channel" && config.anchoredChannel ? "channel" : "global";
    this.now = config.now ?? (() => Date.now());
    this.callId = config.callId || createCanonicalUuid();
    this.voiceMachineId = config.voiceMachineId ?? null;
    this.voiceMachineName = config.voiceMachineName ?? null;
    this.pollIntervalMs = config.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.maxBusyPollMs = config.maxBusyPollMs ?? DEFAULT_MAX_BUSY_POLL_MS;
    this.createRequestKey = createCanonicalUuid();
    if (this.mode === "channel" && config.anchoredChannel) {
      this.channel = {
        id: config.anchoredChannel.id,
        name: config.anchoredChannel.name || "Channel",
        ...(config.anchoredChannel.isRestricted !== undefined
          ? { isRestricted: config.anchoredChannel.isRestricted }
          : {}),
      };
    }
  }

  getCallId(): string {
    return this.callId;
  }

  getMode(): VoiceSessionMode {
    return this.mode;
  }

  getChannel(): VoiceSessionChannelInfo | null {
    return this.channel ? { ...this.channel } : null;
  }

  getActiveVoiceBlockId(): string | null {
    return this.transcriptMessageId;
  }

  getHandoffs(): readonly VoiceHandoffRecord[] {
    return this.handoffs.map((record) => ({ ...record }));
  }

  private emitHandoffs(): void {
    this.config.onHandoffsChange?.(this.handoffs.map((record) => ({ ...record })));
  }

  private upsertHandoffRecord(record: VoiceHandoffRecord): void {
    const idx = this.handoffs.findIndex((item) => item.handoffId === record.handoffId);
    if (idx >= 0) {
      this.handoffs[idx] = record;
    } else {
      this.handoffs.push(record);
    }
    this.emitHandoffs();
  }

  private updateHandoffRecord(
    handoffId: string,
    patch: Partial<Omit<VoiceHandoffRecord, "handoffId" | "callId" | "voiceBlockId" | "intent" | "createdAt">>,
  ): void {
    const idx = this.handoffs.findIndex((item) => item.handoffId === handoffId);
    if (idx < 0) return;
    const prev = this.handoffs[idx]!;
    this.handoffs[idx] = {
      ...prev,
      ...patch,
      updatedAt: this.now(),
    };
    this.emitHandoffs();
  }

  private supersedeActiveHandoffs(exceptHandoffId: string): void {
    let changed = false;
    const now = this.now();
    for (let i = 0; i < this.handoffs.length; i += 1) {
      const item = this.handoffs[i]!;
      if (item.handoffId === exceptHandoffId) continue;
      if (item.status === "dispatched" || item.status === "running" || item.status === "needs_input") {
        this.handoffs[i] = { ...item, status: "superseded", updatedAt: now };
        changed = true;
      }
    }
    if (changed) {
      this.emitHandoffs();
    }
  }

  setAnchorMessageId(messageId: string | null): void {
    this.explicitAnchorMessageId = messageId?.trim() || null;
  }

  private setActiveVoiceBlockId(nextId: string | null): void {
    if (this.transcriptMessageId === nextId) return;
    this.transcriptMessageId = nextId;
    this.config.onActiveVoiceBlockChange?.(nextId);
  }

  private isTargetChannelWriteAllowed(): boolean {
    if (this.mode === "channel" && this.channel?.isRestricted) {
      return true;
    }
    return this.isOpenChannelWriteAllowed();
  }

  private buildVoiceBlockMetadata(
    segmentIndex: number,
    startedAtMs: number,
    underMessageId?: string,
  ): Record<string, unknown> {
    const meta: VoiceBlockMetadata = {
      callId: this.callId,
      mode: this.mode,
      segmentIndex,
      startedAt: new Date(startedAtMs).toISOString(),
      ...(underMessageId ? { anchorMessageId: underMessageId } : {}),
      ...(this.config.memberName?.trim() ? { participantName: this.config.memberName.trim() } : {}),
    };
    return { [VOICE_BLOCK_METADATA_KEY]: meta };
  }

  private buildSealFold(
    turns: readonly VoiceTranscriptTurn[],
    segmentIndex: number,
    startedAtMs: number,
    messageId?: string | null,
  ): BlockFold {
    const durationMs = startedAtMs > 0 ? Math.max(0, this.now() - startedAtMs) : 0;
    const hasUserTurn = turns.some((turn) => turn.role === "user" && turn.text.trim().length > 0);
    let summaryTurns: readonly VoiceTranscriptTurn[] = turns;
    if (!hasUserTurn && messageId) {
      const blockHandoff = [...this.handoffs]
        .reverse()
        .find((item) => item.voiceBlockId === messageId && item.intent.trim().length > 0);
      if (blockHandoff) {
        summaryTurns = [{ role: "user", text: blockHandoff.intent }, ...turns];
      }
    }
    return {
      defaultCollapsed: true,
      kind: "voice",
      summary: deriveVoiceBlockSummary(summaryTurns, {
        segmentIndex,
        ...(durationMs >= 5_000 ? { durationMs } : {}),
      }),
    };
  }

  syncChannelName(nextName: string): void {
    const trimmed = nextName.trim();
    if (!this.channel || !trimmed || this.channel.name === trimmed) return;
    this.channel = { ...this.channel, name: trimmed };
    this.config.onChannelReady?.({ ...this.channel });
  }

  setVoiceMachine(machine: { machineId: string; machineName: string }): void {
    this.voiceMachineId = machine.machineId;
    this.voiceMachineName = machine.machineName;
  }

  private isOpenChannelWriteAllowed(): boolean {
    return this.config.canWriteToOpenChannel ? this.config.canWriteToOpenChannel() : true;
  }

  private enqueueWrite<T>(op: () => Promise<T>): Promise<T> {
    const next = this.writeChain.then(op, op);
    this.writeChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private async ensureChannelLocked(seedText: string): Promise<VoiceSessionChannelInfo | null> {
    if (this.disposed || !this.isTargetChannelWriteAllowed()) return null;
    if (this.channel) return this.channel;
    if (!this.ensureChannelPromise) {
      const seed = seedText.replace(/\s+/gu, " ").trim().slice(0, 140) || "Voice session";
      this.ensureChannelPromise = this.config
        .createChannel({
          spaceId: this.config.spaceId,
          memberName: this.config.memberName,
          body: seed,
          requestKey: this.createRequestKey,
        })
        .then((created) => {
          if (this.disposed) return null;
          this.channel = { id: created.id, name: created.name || "Voice" };
          this.config.onChannelReady?.({ ...this.channel });
          return this.channel;
        })
        .catch(() => {
          this.ensureChannelPromise = null;
          return null;
        });
    }
    return this.ensureChannelPromise;
  }

  private isTranscriptPatchConflict(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const candidate = error as { status?: unknown; code?: unknown };
    return (
      candidate.status === 409
      || candidate.code === "message_version_conflict"
      || candidate.code === "message_edit_conflict"
    );
  }

  private async sealCurrentTranscriptBlockLocked(channelId: string): Promise<void> {
    const messageId = this.transcriptMessageId;
    const body = this.lastPostedTranscriptBody;
    if (!messageId || !body) {
      this.setActiveVoiceBlockId(null);
      this.transcriptEntityVersion = null;
      this.lastPostedTranscriptBody = null;
      this.transcriptAnchorMessageId = null;
      return;
    }
    const sealedTurns = this.transcriptTurns.slice(
      this.transcriptSegmentStartIndex,
      this.persistedTranscriptTurnCount,
    );
    const fold = this.buildSealFold(
      sealedTurns,
      Math.max(1, this.transcriptSegmentIndex),
      this.transcriptSegmentStartedAt,
      messageId,
    );
    try {
      await this.config.patchMessage({
        channelId,
        messageId,
        body,
        baseBody: body,
        ...(this.transcriptEntityVersion !== null ? { expectedEntityVersion: this.transcriptEntityVersion } : {}),
        fold,
      });
    } catch {
      // Best-effort fold on seal (e.g. if a human edited the block concurrently, leave it intact).
    }
    this.setActiveVoiceBlockId(null);
    this.transcriptEntityVersion = null;
    this.lastPostedTranscriptBody = null;
    this.transcriptAnchorMessageId = null;
  }

  private async postFreshTranscriptBlock(
    channelId: string,
    body: string,
    persistedTurnCount: number,
    options: {
      segmentIndex: number;
      startedAtMs: number;
      underMessageId?: string;
    },
  ): Promise<void> {
    const posted = await this.config.postMessage({
      channelId,
      body,
      launch: false,
      ...(options.underMessageId ? { underMessageId: options.underMessageId } : {}),
      metadata: this.buildVoiceBlockMetadata(
        options.segmentIndex,
        options.startedAtMs,
        options.underMessageId,
      ),
    });
    if (posted.messageId) {
      this.transcriptSegmentIndex = options.segmentIndex;
      this.transcriptSegmentStartedAt = options.startedAtMs;
      this.transcriptLastTurnAt = options.startedAtMs;
      this.transcriptAnchorMessageId = options.underMessageId ?? null;
      this.externalWriteSinceActiveBlock = false;
      this.setActiveVoiceBlockId(posted.messageId);
      this.transcriptEntityVersion =
        typeof posted.entityVersion === "number" && posted.entityVersion >= 1
          ? posted.entityVersion
          : 1;
      this.lastPostedTranscriptBody = body;
      this.persistedTranscriptTurnCount = persistedTurnCount;
      this.ownMessageIds.add(posted.messageId);
    }
  }

  private async flushTranscriptLocked(seedText: string): Promise<VoiceSessionChannelInfo | null> {
    if (!this.isTargetChannelWriteAllowed()) return null;
    const channel = await this.ensureChannelLocked(seedText);
    if (!channel || this.disposed) return null;
    const nowMs = this.now();
    const turnCount = this.transcriptTurns.length;
    const activeBlock = this.transcriptMessageId
      ? {
          messageId: this.transcriptMessageId,
          segmentIndex: Math.max(1, this.transcriptSegmentIndex),
          lastTurnAt: this.transcriptLastTurnAt || this.transcriptSegmentStartedAt || nowMs,
          anchorMessageId: this.transcriptAnchorMessageId,
        }
      : null;

    const decision = decideVoiceBlockPlacement({
      activeBlock,
      externalWriteSinceActiveBlock: this.externalWriteSinceActiveBlock,
      explicitAnchorMessageId: this.explicitAnchorMessageId,
      nowMs,
      ...(this.config.silenceSplitMs !== undefined ? { silenceSplitMs: this.config.silenceSplitMs } : {}),
    });

    if (decision.action === "seal_and_create") {
      await this.sealCurrentTranscriptBlockLocked(channel.id);
      this.transcriptSegmentStartIndex = Math.min(
        this.persistedTranscriptTurnCount,
        Math.max(0, turnCount - 1),
      );
      const nextBody = formatVoiceTranscriptBlock(
        this.transcriptTurns.slice(this.transcriptSegmentStartIndex, turnCount),
      );
      await this.postFreshTranscriptBlock(channel.id, nextBody, turnCount, {
        segmentIndex: decision.nextSegmentIndex,
        startedAtMs: nowMs,
        ...(decision.underMessageId ? { underMessageId: decision.underMessageId } : {}),
      });
      return channel;
    }

    if (decision.action === "create_new") {
      const nextBody = formatVoiceTranscriptBlock(
        this.transcriptTurns.slice(this.transcriptSegmentStartIndex, turnCount),
      );
      await this.postFreshTranscriptBlock(channel.id, nextBody, turnCount, {
        segmentIndex: decision.segmentIndex,
        startedAtMs: nowMs,
        ...(decision.underMessageId ? { underMessageId: decision.underMessageId } : {}),
      });
      return channel;
    }

    const body = formatVoiceTranscriptBlock(
      this.transcriptTurns.slice(this.transcriptSegmentStartIndex, turnCount),
    );
    try {
      const patched = await this.config.patchMessage({
        channelId: channel.id,
        messageId: decision.messageId,
        body,
        ...(this.lastPostedTranscriptBody !== null ? { baseBody: this.lastPostedTranscriptBody } : {}),
        ...(this.transcriptEntityVersion !== null ? { expectedEntityVersion: this.transcriptEntityVersion } : {}),
      });
      this.lastPostedTranscriptBody = body;
      this.persistedTranscriptTurnCount = turnCount;
      this.transcriptLastTurnAt = nowMs;
      this.transcriptEntityVersion =
        patched && typeof patched.entityVersion === "number" && patched.entityVersion >= 1
          ? patched.entityVersion
          : this.transcriptEntityVersion !== null
            ? this.transcriptEntityVersion + 1
            : null;
    } catch (error) {
      if (!this.isTranscriptPatchConflict(error)) throw error;
      // Phase 3 Voice Seal: a human edited the living transcript block. Seal it untouched
      // and open a fresh continuation block carrying EVERY turn not yet persisted to the server
      // (including earlier turns whose PATCH failed transiently before this 409).
      this.setActiveVoiceBlockId(null);
      this.transcriptEntityVersion = null;
      this.lastPostedTranscriptBody = null;
      this.transcriptSegmentStartIndex = Math.min(
        this.persistedTranscriptTurnCount,
        Math.max(0, turnCount - 1),
      );
      const continuationBody = formatVoiceTranscriptBlock(
        this.transcriptTurns.slice(this.transcriptSegmentStartIndex, turnCount),
      );
      await this.postFreshTranscriptBlock(channel.id, continuationBody, turnCount, {
        segmentIndex: Math.max(1, this.transcriptSegmentIndex) + 1,
        startedAtMs: nowMs,
        ...(this.explicitAnchorMessageId ? { underMessageId: this.explicitAnchorMessageId } : {}),
      });
    }
    return channel;
  }

  /**
   * Seals and folds the currently active living transcript block when a call ends
   * so the Channel document settles cleanly into a 1-line collapsible Voice Block.
   */
  sealActiveTranscriptBlock(): Promise<void> {
    const channelId = this.channel?.id;
    const messageId = this.transcriptMessageId;
    const body = this.lastPostedTranscriptBody;
    const entityVersion = this.transcriptEntityVersion;
    const segmentIndex = Math.max(1, this.transcriptSegmentIndex);
    const startedAtMs = this.transcriptSegmentStartedAt;
    const sealedTurns = this.transcriptTurns.slice(
      this.transcriptSegmentStartIndex,
      this.persistedTranscriptTurnCount,
    );
    return this.enqueueWrite(async () => {
      if (this.channel && this.transcriptMessageId) {
        await this.sealCurrentTranscriptBlockLocked(this.channel.id);
        return;
      }
      if (!channelId || !messageId || !body) return;
      const fold = this.buildSealFold(sealedTurns, segmentIndex, startedAtMs, messageId);
      try {
        await this.config.patchMessage({
          channelId,
          messageId,
          body,
          baseBody: body,
          ...(entityVersion !== null ? { expectedEntityVersion: entityVersion } : {}),
          fold,
        });
      } catch {
        // Best-effort fold on teardown.
      }
    });
  }

  /**
   * Lazily records a spoken user or assistant turn into the Voice Channel's
   * living transcript block. Uses `launch: false` for the initial block and
   * silent `PATCH`es afterward so pure chitchat never wakes the backing Agent.
   * Refuses fail-closed whenever restricted/closed context is active for an open target (P0#2).
   */
  recordTranscript(role: "user" | "assistant", rawText: string): Promise<void> {
    const text = rawText.replace(/\s+/gu, " ").trim();
    if (!text || this.disposed || !this.isTargetChannelWriteAllowed()) {
      return Promise.resolve();
    }
    return this.enqueueWrite(async () => {
      if (this.disposed || !this.isTargetChannelWriteAllowed()) return;
      if (role === "user") {
        this.hasUserSpoken = true;
      }
      this.transcriptTurns.push({ role, text });
      // Buffer an opening assistant greeting until the human speaks or delegates a
      // task so accidental clicks do not create empty open Voice Channels or empty
      // transcript blocks in an anchored Channel.
      if (
        role === "assistant"
        && !this.hasUserSpoken
        && !this.transcriptMessageId
        && (this.mode === "channel" || (!this.channel && !this.ensureChannelPromise))
      ) {
        return;
      }
      try {
        await this.flushTranscriptLocked(text);
      } catch {
        // Best-effort transcript logging; never break the active voice call.
      }
    });
  }

  /**
   * Delegates a natural-language task directly to the real xMatrix Agent Run
   * via a runtime `voiceHandoff` record linked to the active Voice Block
   * (`clientMessageId: handoffId`), without writing `[Voice task]` prose into
   * the Channel document or splitting the living transcript block.
   * Refuses fail-closed when restricted Page or closed Channel context is in
   * scope for an open target (P0#2).
   */
  delegateTask(
    rawTask: string,
    activeSurface?: VoiceActiveSurface,
    options?: VoiceDelegateTaskOptions,
  ): Promise<{ dispatched: boolean; handoffId?: string; channel: VoiceSessionChannelInfo | null; summary: string }> {
    const task = rawTask.trim();
    if (!task || this.disposed) {
      return Promise.resolve({ dispatched: false, channel: this.getChannel(), summary: "" });
    }
    const surface = activeSurface ?? this.config.getActiveSurface();
    const blockedByRestrictedContext =
      this.mode === "channel"
        ? !this.isTargetChannelWriteAllowed()
        : !this.isOpenChannelWriteAllowed() || surface.isRestricted;
    if (blockedByRestrictedContext) {
      this.config.onStatusLabel?.("Open-channel write paused (restricted context)");
      return Promise.resolve({
        dispatched: false,
        channel: this.getChannel(),
        summary:
          "Blocked posting to an open Voice channel because restricted Page or private Channel context is active in this call. Start a fresh voice call on an open view or perform the edit inside the restricted surface.",
      });
    }

    const itemId = options?.itemId?.trim() || undefined;
    if (itemId && (this.dispatchedItemIds.has(itemId) || this.inFlightItemIds.has(itemId))) {
      return Promise.resolve({
        dispatched: false,
        handoffId: this.itemIdToHandoffId.get(itemId),
        channel: this.getChannel(),
        summary: "",
      });
    }

    const retryHandoffId = options?.retryHandoffId?.trim() || undefined;
    let handoffId: string;
    if (retryHandoffId) {
      handoffId = retryHandoffId;
    } else if (itemId) {
      const existingId = this.itemIdToHandoffId.get(itemId);
      if (existingId) {
        handoffId = existingId;
      } else {
        handoffId = createCanonicalUuid();
        this.itemIdToHandoffId.set(itemId, handoffId);
      }
    } else {
      handoffId = createCanonicalUuid();
    }

    if (itemId) {
      this.inFlightItemIds.add(itemId);
    }

    // A steer/new handoff supersedes even a result already waiting for a pause
    // in the call. Retire the old receipt immediately.
    this.replyLifetime.abort();
    this.replyLifetime = new AbortController();
    const { signal } = this.replyLifetime;
    this.pendingTaskId = null;
    this.stopSafetyPoll();
    this.supersedeActiveHandoffs(handoffId);

    return this.enqueueWrite(async () => {
      try {
        if (this.disposed) {
          return { dispatched: false, handoffId, channel: this.getChannel(), summary: "" };
        }
        const blockedNow =
          this.mode === "channel"
            ? !this.isTargetChannelWriteAllowed()
            : !this.isOpenChannelWriteAllowed() || surface.isRestricted;
        if (blockedNow) {
          this.config.onStatusLabel?.("Open-channel write paused (restricted context)");
          return {
            dispatched: false,
            handoffId,
            channel: this.getChannel(),
            summary:
              "Blocked posting to an open Voice channel because restricted Page or private Channel context is active in this call.",
          };
        }

        this.hasUserSpoken = true;
        // Establish the living transcript block with `launch: false` BEFORE
        // dispatching the runtime handoff so the handoff always anchors to a
        // real `voiceBlockId` and future transcript patches update it in place.
        if (!this.transcriptMessageId) {
          const ch = await this.flushTranscriptLocked(task);
          if (!ch || !this.transcriptMessageId) {
            return {
              dispatched: false,
              handoffId,
              channel: null,
              summary: "Could not create the Voice channel for the backing Agent.",
            };
          }
        }
        const channel = await this.ensureChannelLocked(task);
        if (!channel || this.disposed || !this.transcriptMessageId) {
          return {
            dispatched: false,
            handoffId,
            channel: null,
            summary: "Could not create the Voice channel for the backing Agent.",
          };
        }

        const voiceBlockId = this.transcriptMessageId;
        const summon =
          this.mode === "channel"
            ? !this.agentLaunched
              ? selectChannelVoiceAgentSummon({
                  task,
                  channelActiveAgentSummon: this.config.getChannelActiveAgentSummon?.(),
                  registrations: this.config.getRegistrations?.(),
                  userId: this.config.userId,
                  voiceMachineId: this.voiceMachineId,
                  voiceMachineName: this.voiceMachineName,
                })
              : null
            : !this.agentLaunched
              ? selectVoiceBackingAgentSummon({
                  registrations: this.config.getRegistrations?.(),
                  userId: this.config.userId,
                  voiceMachineId: this.voiceMachineId,
                  voiceMachineName: this.voiceMachineName,
                })
              : null;

        const body = formatVoiceChannelTaskBody({ summon, task });
        const previousHandoffId =
          options?.previousHandoffIdOverride !== undefined
            ? options.previousHandoffIdOverride || undefined
            : this.lastDispatchedHandoffId && this.lastDispatchedHandoffId !== handoffId
              ? this.lastDispatchedHandoffId
              : undefined;
        const handoffSurface =
          options?.surfaceOverride !== undefined
            ? options.surfaceOverride
            : buildVoiceHandoffSurface({
                mode: this.mode,
                activeSurface: surface,
                anchoredChannel: this.mode === "channel" ? channel : null,
              });
        const voiceHandoff: VoiceHandoffPayload = {
          callId: this.callId,
          voiceBlockId,
          ...(previousHandoffId ? { previousHandoffId } : {}),
          ...(handoffSurface ? { surface: handoffSurface } : {}),
        };

        const summonLabels = parseSummonLabels(summon);
        const now = this.now();
        const priorRecord = this.handoffs.find((item) => item.handoffId === handoffId);
        const lastKnownAgent =
          summonLabels.agentLabel
          ?? priorRecord?.agentLabel
          ?? [...this.handoffs].reverse().find((item) => item.agentLabel)?.agentLabel;
        const lastKnownMachine =
          summonLabels.machineLabel
          ?? priorRecord?.machineLabel
          ?? [...this.handoffs].reverse().find((item) => item.machineLabel)?.machineLabel
          ?? this.voiceMachineName
          ?? undefined;

        this.upsertHandoffRecord({
          handoffId,
          callId: this.callId,
          voiceBlockId,
          ...(previousHandoffId ? { previousHandoffId } : {}),
          intent: task,
          ...(summon ? { summon } : {}),
          ...(handoffSurface ? { surface: handoffSurface } : {}),
          status: "dispatched",
          ...(lastKnownAgent ? { agentLabel: lastKnownAgent } : {}),
          ...(lastKnownMachine ? { machineLabel: lastKnownMachine } : {}),
          createdAt: priorRecord?.createdAt ?? now,
          updatedAt: now,
        });

        try {
          const posted = await this.config.postMessage({
            channelId: channel.id,
            body,
            launch: true,
            clientMessageId: handoffId,
            voiceHandoff,
          });
          const effectiveHandoffId = posted.messageId?.trim() || handoffId;
          this.ownMessageIds.add(handoffId);
          this.ownMessageIds.add(effectiveHandoffId);
          // Voice handoffs are runtime records, NOT Channel document blocks, so
          // dispatching or steering a handoff never splits the active Voice Block.
          this.agentLaunched = true;
          this.lastDispatchedHandoffId = effectiveHandoffId;
          if (itemId) {
            this.dispatchedItemIds.add(itemId);
          }
          if (effectiveHandoffId !== handoffId) {
            const idx = this.handoffs.findIndex((item) => item.handoffId === handoffId);
            if (idx >= 0) {
              this.handoffs[idx] = {
                ...this.handoffs[idx]!,
                handoffId: effectiveHandoffId,
                updatedAt: this.now(),
              };
              this.emitHandoffs();
            }
          }
          if (!signal.aborted) {
            this.pendingTaskId = effectiveHandoffId;
            this.busySinceAt = this.now();
            this.startSafetyPoll();
            this.config.onStatusLabel?.(`Thinking: Voice Agent working in #${channel.name}…`);
          }

          return {
            dispatched: true,
            handoffId: effectiveHandoffId,
            channel: { ...channel },
            summary: "Task submitted. Wait silently for the final result.",
          };
        } catch (error) {
          const reason = error instanceof Error && error.message ? error.message : "failed to send task";
          this.updateHandoffRecord(handoffId, {
            status: "failed",
            errorMessage: reason,
          });
          this.config.onStatusLabel?.("Voice Agent dispatch failed");
          return {
            dispatched: false,
            handoffId,
            channel: this.getChannel(),
            summary: `Could not hand the task to the backing Agent (${reason}).`,
          };
        }
      } finally {
        if (itemId) {
          this.inFlightItemIds.delete(itemId);
        }
      }
    });
  }

  /** Retries a failed handoff using the same stable `handoffId` (`clientMessageId`). */
  retryHandoff(
    handoffId: string,
  ): Promise<{ dispatched: boolean; handoffId?: string; channel: VoiceSessionChannelInfo | null; summary: string }> {
    const existing = this.handoffs.find((item) => item.handoffId === handoffId);
    if (!existing || existing.status !== "failed") {
      return Promise.resolve({ dispatched: false, channel: this.getChannel(), summary: "" });
    }
    return this.delegateTask(existing.intent, undefined, {
      retryHandoffId: existing.handoffId,
      surfaceOverride: existing.surface,
      previousHandoffIdOverride: existing.previousHandoffId ?? "",
    });
  }

  handleLiveEvent(event: SpaceLiveEvent): void {
    if (this.disposed || !this.channel) return;

    if (event.kind === "channel_invocations_changed") {
      if (event.channelId !== this.channel.id) return;
      void this.checkAuthoritativeFinalReply();
      return;
    }

    if (event.kind === "agent_instance_state") {
      if (event.channelId !== this.channel.id) return;
      const isBusy = event.status === "busy" || event.status === "starting";
      if (isBusy && this.pendingTaskId) {
        this.updateHandoffRecord(this.pendingTaskId, {
          status: "running",
          ...(event.agentName ? { agentLabel: event.agentName } : {}),
        });
      } else if (!isBusy) {
        // Never guess finality from `idle` alone; re-check the authoritative invocation receipt.
        void this.checkAuthoritativeFinalReply();
      }
      return;
    }

    if (event.kind !== "channel_message") return;
    if (event.channelId !== this.channel.id) return;
    if (event.channelName && event.channelName !== event.channelId) {
      this.syncChannelName(event.channelName);
    }
    this.observeChannelMessage(event.message, event.isOwnMessage, event.change);
  }

  private async loadHandoffReceipt(
    channelId: string,
    sourceMessageId: string,
    signal: AbortSignal,
  ): Promise<VoiceHandoffReceipt | null> {
    if (this.config.fetchHandoffReceipt) {
      return this.config.fetchHandoffReceipt(channelId, sourceMessageId, signal);
    }
    if (this.config.fetchFinalReplyMessageId) {
      const finalReplyMessageId = await this.config.fetchFinalReplyMessageId(
        channelId,
        sourceMessageId,
        signal,
      );
      return finalReplyMessageId ? { finalReplyMessageId } : null;
    }
    return null;
  }

  private async checkAuthoritativeFinalReply(): Promise<boolean> {
    if (this.disposed || !this.channel || !this.pendingTaskId) {
      return false;
    }
    if (this.receiptCheckInFlight) {
      this.receiptCheckQueued = true;
      return false;
    }
    this.receiptCheckInFlight = true;
    const channelId = this.channel.id;
    const taskMessageId = this.pendingTaskId;
    const { signal } = this.replyLifetime;
    try {
      const receipt = await this.loadHandoffReceipt(channelId, taskMessageId, signal);
      if (signal.aborted || !receipt || this.pendingTaskId !== taskMessageId) {
        return false;
      }

      const receiptAgent = receipt.agentName?.trim() || receipt.targetHarness?.trim() || undefined;
      const receiptMachine = receipt.hostName?.trim() || undefined;
      const receiptPhase = receipt.phase?.trim() || undefined;

      const failed =
        !receipt.finalReplyMessageId &&
        (receipt.executionState === "failed"
          || receipt.launchState === "failed"
          || Boolean(receipt.errorMessage));
      if (failed) {
        const errorMessage = receipt.errorMessage?.trim() || "Voice Agent execution failed";
        this.pendingTaskId = null;
        this.stopSafetyPoll();
        this.updateHandoffRecord(taskMessageId, {
          status: "failed",
          errorMessage,
          ...(receiptAgent ? { agentLabel: receiptAgent } : {}),
          ...(receiptMachine ? { machineLabel: receiptMachine } : {}),
        });
        this.config.onStatusLabel?.("Voice Agent failed");
        return true;
      }

      if (!receipt.finalReplyMessageId) {
        const nextStatus: VoiceHandoffStatus | undefined =
          receipt.executionState === "running" || receipt.launchState === "connected" || receipt.launchState === "spawned"
            ? "running"
            : undefined;
        if (nextStatus || receiptAgent || receiptMachine || receiptPhase) {
          this.updateHandoffRecord(taskMessageId, {
            ...(nextStatus ? { status: nextStatus } : {}),
            ...(receiptAgent ? { agentLabel: receiptAgent } : {}),
            ...(receiptMachine ? { machineLabel: receiptMachine } : {}),
            ...(receiptPhase ? { phaseLabel: receiptPhase } : {}),
          });
        }
        return false;
      }

      const finalMessageId = receipt.finalReplyMessageId;
      let message = this.observedAgentMessages.get(finalMessageId);
      if (!message) {
        const history = await this.config.fetchHistory(channelId, 16, signal);
        if (signal.aborted || this.pendingTaskId !== taskMessageId) return false;
        const found = history.find((entry) => entry.id === finalMessageId && !entry.isActivity);
        if (found && found.body.trim()) {
          message = { author: found.author || "Agent", body: found.body.trim() };
          this.observedAgentMessages.set(finalMessageId, message);
        }
      }
      if (!message) return false;

      const voiceAction = parseVoiceFinalReplyAction(receipt.voiceAction);
      const shouldEndCall = Boolean(
        voiceAction
        && voiceAction.kind === "end_call"
        && voiceAction.callId === this.callId
        && voiceAction.handoffId === taskMessageId,
      );

      this.pendingTaskId = null;
      this.stopSafetyPoll();
      this.updateHandoffRecord(taskMessageId, {
        status: "completed",
        finalReplyMessageId: finalMessageId,
        errorMessage: undefined,
        ...(receiptAgent ? { agentLabel: receiptAgent } : message.author ? { agentLabel: message.author } : {}),
        ...(receiptMachine ? { machineLabel: receiptMachine } : {}),
      });
      this.announceAgentReply(finalMessageId, message.author, message.body, taskMessageId, shouldEndCall);
      return true;
    } catch {
      return false;
    } finally {
      this.receiptCheckInFlight = false;
      if (this.receiptCheckQueued && !this.disposed && this.pendingTaskId) {
        this.receiptCheckQueued = false;
        void this.checkAuthoritativeFinalReply();
      } else {
        this.receiptCheckQueued = false;
      }
    }
  }

  private observeChannelMessage(
    message: VoiceChannelMessageEntry,
    isOwnMessage: boolean,
    change: "created" | "edited" = "created",
  ): void {
    if (this.disposed || !this.channel) return;
    if (this.ownMessageIds.has(message.id)) return;
    if (message.isActivity) return;

    const body = message.body.trim();
    if (!body) return;

    // Any independent document block written after our active voice block (a
    // colleague's post, an Agent's published reply, a Norn question card, or
    // the user typing directly in the Channel) seals the active voice block on
    // the next spoken turn so causal reading order stays intact.
    if (change === "created" && this.transcriptMessageId && message.id !== this.transcriptMessageId) {
      this.externalWriteSinceActiveBlock = true;
    }

    if (this.mode === "channel" && !isOwnMessage && this.syncedChannelDocSnapshots.get(message.id) !== body) {
      this.syncedChannelDocSnapshots.set(message.id, body);
      this.config.onChannelDocumentUpdate?.(message);
    }

    if (isOwnMessage) return;

    // Norn ask / confirm / choose cards posted by the backing Agent keep an independent immediate speech path.
    if (message.isNornCard || message.id.startsWith("norn:")) {
      if (this.announcedSnapshots.get(message.id) === body) return;
      this.announcedSnapshots.set(message.id, body);
      if (this.pendingTaskId) {
        this.updateHandoffRecord(this.pendingTaskId, {
          status: "needs_input",
          questionMessageId: message.id,
        });
      }
      this.config.onStatusLabel?.(`Needs your input in #${this.channel.name}`);
      const spokenText = formatAgentReplyForSpeech(body, 600);
      if (spokenText) {
        this.config.onAgentQuestion({
          signal: this.replyLifetime.signal,
          channelId: this.channel.id,
          channelName: this.channel.name,
          messageId: message.id,
          rawBody: body,
          spokenText,
        });
      }
      return;
    }

    if (message.kind !== "agent") return;

    this.observedAgentMessages.set(message.id, {
      author: message.author || "Agent",
      body,
    });
    if (this.announcedSnapshots.get(message.id) === body) return;

    if (this.pendingTaskId) {
      this.updateHandoffRecord(this.pendingTaskId, {
        status: "running",
        ...(message.agentName || message.author ? { agentLabel: message.agentName || message.author } : {}),
        phaseLabel: formatAgentReplyForSpeech(body, 96) || undefined,
      });
      this.config.onStatusLabel?.(summarizeProgressLine(body));
      void this.checkAuthoritativeFinalReply();
    }
  }

  private announceAgentReply(
    messageId: string,
    author: string,
    body: string,
    handoffId: string,
    shouldEndCall: boolean,
  ): void {
    if (this.disposed || !this.channel) return;
    if (this.announcedSnapshots.get(messageId) === body) return;
    this.announcedSnapshots.set(messageId, body);
    this.config.onStatusLabel?.(`Replied in #${this.channel.name}`);

    const spokenText = formatAgentReplyForSpeech(body);
    if (!spokenText && !shouldEndCall) return;
    this.config.onAgentReply({
      signal: this.replyLifetime.signal,
      channelId: this.channel.id,
      channelName: this.channel.name,
      handoffId,
      messageId,
      agentLabel: author,
      rawBody: body,
      spokenText,
      shouldEndCall,
    });
  }

  private startSafetyPoll(): void {
    if (this.pollTimer || this.disposed) return;
    this.pollTimer = setInterval(() => {
      void this.runSafetyPollTick();
    }, this.pollIntervalMs);
  }

  private stopSafetyPoll(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async runSafetyPollTick(): Promise<void> {
    if (this.disposed || !this.pendingTaskId || !this.channel || this.pollInFlight) {
      return;
    }
    if (Date.now() - this.busySinceAt > this.maxBusyPollMs) {
      this.pendingTaskId = null;
      this.replyLifetime.abort();
      this.stopSafetyPoll();
      return;
    }
    const { signal } = this.replyLifetime;
    this.pollInFlight = true;
    try {
      const resolvedByReceipt = await this.checkAuthoritativeFinalReply();
      if (resolvedByReceipt || signal.aborted || !this.pendingTaskId) return;

      const messages = await this.config.fetchHistory(
        this.channel.id,
        16,
        signal,
      );
      if (signal.aborted || !this.pendingTaskId) return;
      for (const msg of messages) {
        const isOwn =
          this.ownMessageIds.has(msg.id) ||
          Boolean(this.config.userId && msg.authorUserId === this.config.userId);
        this.observeChannelMessage(msg, isOwn);
      }
    } catch {
      // Transient poll errors are ignored; WebSocket remains primary delivery.
    } finally {
      this.pollInFlight = false;
    }
  }

  flush(): Promise<void> {
    return this.writeChain;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.setActiveVoiceBlockId(null);
    this.replyLifetime.abort();
    this.stopSafetyPoll();
  }
}
