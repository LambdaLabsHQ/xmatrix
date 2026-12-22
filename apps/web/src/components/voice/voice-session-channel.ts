import {
  decideVoiceBlockPlacement,
  deriveVoiceBlockSummary,
  formatAutoLaunchMention,
  machineMentionValue,
  parseVoiceAction,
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
import type { VoiceActiveSurface, VoiceChannelMessageEntry } from "./space-voice-context";
import { stripVoiceDirectives } from "./viewport-bridge";

export type { VoiceFinalReplyAction, VoiceHandoffPayload, VoiceHandoffSurfaceRef };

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
  readonly executionState?:
    | "accepted"
    | "running"
    | "completed"
    | "failed"
    | "interrupted"
    | "unknown";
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
  }) => Promise<{ messageId?: string; entityVersion?: number; sequence?: number }>;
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
  fetchHandoffReceipt?: (
    channelId: string,
    sourceMessageId: string,
    signal?: AbortSignal,
  ) => Promise<VoiceHandoffReceipt | null>;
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
const EXPLICIT_MENTION_RE = /(?:^|[\s([{"'「『（])[@＠][a-zA-Z0-9][a-zA-Z0-9._-]*(?::[1-9]\d*)?/u;

export function parseVoiceFinalReplyAction(raw: unknown): VoiceFinalReplyAction | null {
  return parseVoiceAction(raw) ?? null;
}

export function buildVoiceHandoffSurface(input: {
  mode: VoiceSessionMode;
  activeSurface: VoiceActiveSurface;
  anchoredChannel?: VoiceSessionChannelInfo | null;
}): VoiceHandoffSurfaceRef | undefined {
  const { activeSurface, mode, anchoredChannel } = input;
  if (activeSurface.kind !== "channel" && activeSurface.kind !== "page") return undefined;
  const id = activeSurface.id?.trim();
  if (!id || activeSurface.isRestricted) return undefined;
  if (
    mode === "channel" &&
    anchoredChannel &&
    activeSurface.kind === "channel" &&
    id === anchoredChannel.id
  ) {
    return undefined;
  }
  return { kind: activeSurface.kind, id };
}

function parseSummonLabels(summon: string | null): { agentLabel?: string; machineLabel?: string } {
  if (!summon) return {};
  const trimmed = summon.trim();
  const agent = /^@([a-zA-Z0-9._-]+(?::[1-9]\d*)?)/u.exec(trimmed)?.[1];
  const machineMatch = /\bmachine:(?:"([^"]+)"|([^\s]+))/u.exec(trimmed);
  const machineLabel = (machineMatch?.[1] ?? machineMatch?.[2])?.trim() || undefined;
  return {
    ...(agent && agent !== "auto" ? { agentLabel: agent } : {}),
    ...(machineLabel ? { machineLabel } : {}),
  };
}

function formatRegistrationSummon(reg: AgentRegistrationSummary): string {
  const machine = machineMentionValue(reg.key.machineId, reg.machineName);
  return formatAutoLaunchMention({ harness: reg.key.harness, ...(machine ? { machine } : {}) }, true);
}

export function selectVoiceBackingAgentSummon(input: {
  registrations?: readonly AgentRegistrationSummary[];
  userId?: string | null;
  voiceMachineId?: string | null;
  voiceMachineName?: string | null;
}): string {
  const eligible = (input.registrations ?? []).filter(
    (r) => r.state === "enabled" && r.routingReady && r.live?.machine.online !== false,
  );
  const owned = input.userId ? eligible.filter((r) => r.key.ownerUserId === input.userId) : [];
  const isCodex = (r: AgentRegistrationSummary) => r.key.harness.toLowerCase() === "codex";
  const onMachine = (r: AgentRegistrationSummary) =>
    Boolean(input.voiceMachineId && r.key.machineId === input.voiceMachineId);
  const best =
    owned.find((r) => onMachine(r) && isCodex(r)) ??
    owned.find(onMachine) ??
    owned.find(isCodex) ??
    owned[0];
  return best ? formatRegistrationSummon(best) : "@auto";
}

export function selectChannelActiveAgentSummon(
  messages: readonly VoiceChannelMessageEntry[],
): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg || msg.isActivity || msg.kind !== "agent") continue;
    const rawName = (msg.agentName || msg.author || "").trim();
    if (!rawName || /\s/u.test(rawName)) continue;
    const ordinal = /:([1-9]\d*)$/u.exec(msg.instanceId?.trim() ?? "")?.[1];
    return ordinal ? `@${rawName}:${ordinal}` : `@${rawName}`;
  }
  return null;
}

export function selectChannelVoiceAgentSummon(input: {
  task: string;
  channelActiveAgentSummon?: string | null;
  registrations?: readonly AgentRegistrationSummary[];
  userId?: string | null;
  voiceMachineId?: string | null;
  voiceMachineName?: string | null;
}): string | null {
  if (EXPLICIT_MENTION_RE.test(input.task)) return null;
  return input.channelActiveAgentSummon?.trim() || selectVoiceBackingAgentSummon(input);
}

export function formatVoiceTranscriptBlock(
  turns: readonly VoiceTranscriptTurn[],
  maxChars = MAX_TRANSCRIPT_BLOCK_CHARS,
): string {
  const header = "**Voice transcript**";
  const lines: string[] = [];
  for (const turn of turns) {
    const cleaned = turn.text.replace(/\s+/gu, " ").trim();
    if (cleaned) lines.push(`- **${turn.role === "user" ? "You" : "Voice"}**: ${cleaned}`);
  }
  if (lines.length === 0) return header;
  const full = `${header}\n\n${lines.join("\n")}`;
  if (full.length <= maxChars) return full;

  const kept: string[] = [];
  let total = header.length + 34;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]!;
    if (total + line.length + 1 > maxChars && kept.length > 0) break;
    kept.unshift(line);
    total += line.length + 1;
  }
  return `${header}\n\n- _… earlier turns omitted_\n${kept.join("\n")}`;
}

export function formatVoiceChannelTaskBody(input: {
  summon: string | null;
  task: string;
}): string {
  const intent = input.task.trim();
  const summon = input.summon?.trim();
  return summon ? `${summon}\n\n${intent}` : intent;
}

export function formatAgentReplyForSpeech(rawBody: string, maxChars = 1_100): string {
  // Strip directives BEFORE markdown underscores so `[[end_call]]` cannot degrade to `[[endcall]]`.
  const withoutFences = rawBody.replace(/```[\s\S]*?```/gu, " [code omitted] ");
  const stripped = unwrapMarkdownLinks(stripVoiceDirectives(withoutFences))
    .replace(/^#{1,6}\s+/gmu, "")
    .replace(/[*_`~>]+/gu, "")
    .replace(/\r?\n+/gu, " ")
    .replace(/\s{2,}/gu, " ")
    .trim();
  if (!stripped) return "";
  return stripped.length <= maxChars ? stripped : `${stripped.slice(0, maxChars - 1).trimEnd()}…`;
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
  private readonly createRequestKey = crypto.randomUUID();
  private transcriptMessageId: string | null = null;
  private transcriptSequence?: number;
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
    this.callId = config.callId || crypto.randomUUID();
    this.voiceMachineId = config.voiceMachineId ?? null;
    this.voiceMachineName = config.voiceMachineName ?? null;
    this.pollIntervalMs = config.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.maxBusyPollMs = config.maxBusyPollMs ?? DEFAULT_MAX_BUSY_POLL_MS;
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
    return this.handoffs.map((r) => ({ ...r }));
  }

  setAnchorMessageId(messageId: string | null): void {
    this.explicitAnchorMessageId = messageId?.trim() || null;
  }

  setVoiceMachine(machine: { machineId: string; machineName: string }): void {
    this.voiceMachineId = machine.machineId;
    this.voiceMachineName = machine.machineName;
  }

  flush(): Promise<void> {
    return this.writeChain;
  }

  private emitHandoffs(): void {
    this.config.onHandoffsChange?.(this.handoffs.map((r) => ({ ...r })));
  }

  private upsertHandoffRecord(record: VoiceHandoffRecord): void {
    const idx = this.handoffs.findIndex((item) => item.handoffId === record.handoffId);
    if (idx >= 0) this.handoffs[idx] = record;
    else this.handoffs.push(record);
    this.emitHandoffs();
  }

  private updateHandoffRecord(
    handoffId: string,
    patch: Partial<
      Omit<VoiceHandoffRecord, "handoffId" | "callId" | "voiceBlockId" | "intent" | "createdAt">
    >,
  ): void {
    const idx = this.handoffs.findIndex((item) => item.handoffId === handoffId);
    if (idx < 0) return;
    this.handoffs[idx] = { ...this.handoffs[idx]!, ...patch, updatedAt: this.now() };
    this.emitHandoffs();
  }

  private supersedeActiveHandoffs(exceptHandoffId: string): void {
    let changed = false;
    const now = this.now();
    for (let i = 0; i < this.handoffs.length; i += 1) {
      const item = this.handoffs[i]!;
      if (
        item.handoffId !== exceptHandoffId &&
        (item.status === "dispatched" || item.status === "running" || item.status === "needs_input")
      ) {
        this.handoffs[i] = { ...item, status: "superseded", updatedAt: now };
        changed = true;
      }
    }
    if (changed) this.emitHandoffs();
  }

  private setActiveVoiceBlockId(nextId: string | null): void {
    if (this.transcriptMessageId === nextId) return;
    this.transcriptMessageId = nextId;
    this.config.onActiveVoiceBlockChange?.(nextId);
  }

  private isOpenChannelWriteAllowed(): boolean {
    return this.config.canWriteToOpenChannel ? this.config.canWriteToOpenChannel() : true;
  }

  private isTargetChannelWriteAllowed(): boolean {
    return (
      (this.mode === "channel" && Boolean(this.channel?.isRestricted)) ||
      this.isOpenChannelWriteAllowed()
    );
  }

  private isBlockedByRestricted(surface: VoiceActiveSurface): boolean {
    return this.mode === "channel"
      ? !this.isTargetChannelWriteAllowed()
      : !this.isOpenChannelWriteAllowed() || Boolean(surface.isRestricted);
  }

  private buildSealFold(
    turns: readonly VoiceTranscriptTurn[],
    segmentIndex: number,
    startedAtMs: number,
    messageId?: string | null,
  ): BlockFold {
    const durationMs = startedAtMs > 0 ? Math.max(0, this.now() - startedAtMs) : 0;
    const hasUserTurn = turns.some((t) => t.role === "user" && t.text.trim().length > 0);
    let summaryTurns: readonly VoiceTranscriptTurn[] = turns;
    if (!hasUserTurn && messageId) {
      const handoff = [...this.handoffs]
        .reverse()
        .find((item) => item.voiceBlockId === messageId && item.intent.trim().length > 0);
      if (handoff) summaryTurns = [{ role: "user", text: handoff.intent }, ...turns];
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
    this.ensureChannelPromise ??= this.config
      .createChannel({
        spaceId: this.config.spaceId,
        memberName: this.config.memberName,
        body: seedText.replace(/\s+/gu, " ").trim().slice(0, 140) || "Voice session",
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
    return this.ensureChannelPromise;
  }

  private async patchSealFold(input: {
    channelId: string;
    messageId: string;
    body: string;
    entityVersion: number | null;
    turns: readonly VoiceTranscriptTurn[];
    segmentIndex: number;
    startedAtMs: number;
  }): Promise<void> {
    try {
      await this.config.patchMessage({
        channelId: input.channelId,
        messageId: input.messageId,
        body: input.body,
        baseBody: input.body,
        ...(input.entityVersion !== null ? { expectedEntityVersion: input.entityVersion } : {}),
        fold: this.buildSealFold(input.turns, input.segmentIndex, input.startedAtMs, input.messageId),
      });
    } catch {
      // Best-effort fold on seal.
    }
  }

  private clearActiveTranscriptState(): void {
    this.setActiveVoiceBlockId(null);
    this.transcriptEntityVersion = null;
    this.lastPostedTranscriptBody = null;
    this.transcriptAnchorMessageId = null;
  }

  private async sealCurrentTranscriptBlockLocked(channelId: string): Promise<void> {
    if (this.transcriptMessageId && this.lastPostedTranscriptBody) {
      await this.patchSealFold({
        channelId,
        messageId: this.transcriptMessageId,
        body: this.lastPostedTranscriptBody,
        entityVersion: this.transcriptEntityVersion,
        turns: this.transcriptTurns.slice(
          this.transcriptSegmentStartIndex,
          this.persistedTranscriptTurnCount,
        ),
        segmentIndex: Math.max(1, this.transcriptSegmentIndex),
        startedAtMs: this.transcriptSegmentStartedAt,
      });
    }
    this.clearActiveTranscriptState();
  }

  private async postFreshTranscriptBlock(
    channelId: string,
    turnCount: number,
    options: { segmentIndex: number; startedAtMs: number; underMessageId?: string },
  ): Promise<void> {
    const body = formatVoiceTranscriptBlock(
      this.transcriptTurns.slice(this.transcriptSegmentStartIndex, turnCount),
    );
    const meta: VoiceBlockMetadata = {
      callId: this.callId,
      mode: this.mode,
      segmentIndex: options.segmentIndex,
      startedAt: new Date(options.startedAtMs).toISOString(),
      ...(options.underMessageId ? { anchorMessageId: options.underMessageId } : {}),
      ...(this.config.memberName?.trim() ? { participantName: this.config.memberName.trim() } : {}),
    };
    const posted = await this.config.postMessage({
      channelId,
      body,
      launch: false,
      ...(options.underMessageId ? { underMessageId: options.underMessageId } : {}),
      metadata: { [VOICE_BLOCK_METADATA_KEY]: meta },
    });
    if (!posted.messageId) return;
    this.transcriptSegmentIndex = options.segmentIndex;
    this.transcriptSegmentStartedAt = options.startedAtMs;
    this.transcriptLastTurnAt = options.startedAtMs;
    this.transcriptAnchorMessageId = options.underMessageId ?? null;
    this.externalWriteSinceActiveBlock = false;
    this.transcriptSequence = posted.sequence;
    this.setActiveVoiceBlockId(posted.messageId);
    this.transcriptEntityVersion =
      typeof posted.entityVersion === "number" && posted.entityVersion >= 1
        ? posted.entityVersion
        : 1;
    this.lastPostedTranscriptBody = body;
    this.persistedTranscriptTurnCount = turnCount;
    this.ownMessageIds.add(posted.messageId);
  }

  private async flushTranscriptLocked(seedText: string): Promise<VoiceSessionChannelInfo | null> {
    if (!this.isTargetChannelWriteAllowed()) return null;
    const channel = await this.ensureChannelLocked(seedText);
    if (!channel || this.disposed) return null;
    const nowMs = this.now();
    const turnCount = this.transcriptTurns.length;
    const decision = decideVoiceBlockPlacement({
      activeBlock: this.transcriptMessageId
        ? {
            messageId: this.transcriptMessageId,
            segmentIndex: Math.max(1, this.transcriptSegmentIndex),
            lastTurnAt: this.transcriptLastTurnAt || this.transcriptSegmentStartedAt || nowMs,
            anchorMessageId: this.transcriptAnchorMessageId,
          }
        : null,
      externalWriteSinceActiveBlock: this.externalWriteSinceActiveBlock,
      explicitAnchorMessageId: this.explicitAnchorMessageId,
      nowMs,
      ...(this.config.silenceSplitMs !== undefined
        ? { silenceSplitMs: this.config.silenceSplitMs }
        : {}),
    });

    if (decision.action === "seal_and_create" || decision.action === "create_new") {
      if (decision.action === "seal_and_create") {
        await this.sealCurrentTranscriptBlockLocked(channel.id);
        this.transcriptSegmentStartIndex = Math.min(
          this.persistedTranscriptTurnCount,
          Math.max(0, turnCount - 1),
        );
      }
      await this.postFreshTranscriptBlock(channel.id, turnCount, {
        segmentIndex:
          decision.action === "seal_and_create" ? decision.nextSegmentIndex : decision.segmentIndex,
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
        ...(this.lastPostedTranscriptBody !== null
          ? { baseBody: this.lastPostedTranscriptBody }
          : {}),
        ...(this.transcriptEntityVersion !== null
          ? { expectedEntityVersion: this.transcriptEntityVersion }
          : {}),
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
      const candidate =
        error && typeof error === "object" ? (error as { status?: unknown; code?: unknown }) : null;
      const isConflict =
        candidate !== null &&
        (candidate.status === 409 ||
          candidate.code === "message_version_conflict" ||
          candidate.code === "message_edit_conflict");
      if (!isConflict) throw error;
      this.clearActiveTranscriptState();
      this.transcriptSegmentStartIndex = Math.min(
        this.persistedTranscriptTurnCount,
        Math.max(0, turnCount - 1),
      );
      await this.postFreshTranscriptBlock(channel.id, turnCount, {
        segmentIndex: Math.max(1, this.transcriptSegmentIndex) + 1,
        startedAtMs: nowMs,
        ...(this.explicitAnchorMessageId ? { underMessageId: this.explicitAnchorMessageId } : {}),
      });
    }
    return channel;
  }

  sealActiveTranscriptBlock(): Promise<void> {
    const snap = {
      channelId: this.channel?.id,
      messageId: this.transcriptMessageId,
      body: this.lastPostedTranscriptBody,
      entityVersion: this.transcriptEntityVersion,
      segmentIndex: Math.max(1, this.transcriptSegmentIndex),
      startedAtMs: this.transcriptSegmentStartedAt,
      turns: this.transcriptTurns.slice(
        this.transcriptSegmentStartIndex,
        this.persistedTranscriptTurnCount,
      ),
    };
    return this.enqueueWrite(async () => {
      if (this.channel && this.transcriptMessageId) {
        await this.sealCurrentTranscriptBlockLocked(this.channel.id);
        return;
      }
      if (snap.channelId && snap.messageId && snap.body) {
        await this.patchSealFold({
          channelId: snap.channelId,
          messageId: snap.messageId,
          body: snap.body,
          entityVersion: snap.entityVersion,
          turns: snap.turns,
          segmentIndex: snap.segmentIndex,
          startedAtMs: snap.startedAtMs,
        });
      }
    });
  }

  recordTranscript(role: "user" | "assistant", rawText: string): Promise<void> {
    const text = rawText.replace(/\s+/gu, " ").trim();
    if (!text || this.disposed || !this.isTargetChannelWriteAllowed()) return Promise.resolve();
    return this.enqueueWrite(async () => {
      if (this.disposed || !this.isTargetChannelWriteAllowed()) return;
      if (role === "user") this.hasUserSpoken = true;
      this.transcriptTurns.push({ role, text });
      // Buffer opening greeting until human speaks or delegates so accidental clicks leave zero clutter.
      if (
        role === "assistant" &&
        !this.hasUserSpoken &&
        !this.transcriptMessageId &&
        (this.mode === "channel" || (!this.channel && !this.ensureChannelPromise))
      ) {
        return;
      }
      try {
        await this.flushTranscriptLocked(text);
      } catch {
        // Best-effort transcript logging.
      }
    });
  }

  private resolveHandoffId(itemId?: string, retryHandoffId?: string): string {
    if (retryHandoffId) return retryHandoffId;
    if (!itemId) return crypto.randomUUID();
    const existing = this.itemIdToHandoffId.get(itemId);
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    this.itemIdToHandoffId.set(itemId, fresh);
    return fresh;
  }

  delegateTask(
    rawTask: string,
    activeSurface?: VoiceActiveSurface,
    options?: VoiceDelegateTaskOptions,
  ): Promise<{
    dispatched: boolean;
    handoffId?: string;
    channel: VoiceSessionChannelInfo | null;
    summary: string;
  }> {
    const task = rawTask.trim();
    if (!task || this.disposed) {
      return Promise.resolve({ dispatched: false, channel: this.getChannel(), summary: "" });
    }
    const surface = activeSurface ?? this.config.getActiveSurface();
    if (this.isBlockedByRestricted(surface)) {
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

    const handoffId = this.resolveHandoffId(itemId, options?.retryHandoffId?.trim() || undefined);
    if (itemId) this.inFlightItemIds.add(itemId);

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
        if (this.isBlockedByRestricted(surface)) {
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

        const prior = this.handoffs.find((item) => item.handoffId === handoffId);
        const voiceBlockId = prior?.voiceBlockId ?? this.transcriptMessageId;
        const summonInput = {
          registrations: this.config.getRegistrations?.(),
          userId: this.config.userId,
          voiceMachineId: this.voiceMachineId,
          voiceMachineName: this.voiceMachineName,
        };
        const summon = prior
          ? prior.summon ?? null
          : this.agentLaunched
            ? null
            : this.mode === "channel"
              ? selectChannelVoiceAgentSummon({
                  task,
                  channelActiveAgentSummon: this.config.getChannelActiveAgentSummon?.(),
                  ...summonInput,
                })
              : selectVoiceBackingAgentSummon(summonInput);

        const intent = prior?.intent ?? task;
        const previousHandoffId = prior
          ? prior.previousHandoffId
          : this.lastDispatchedHandoffId ?? undefined;
        const handoffSurface = prior
          ? prior.surface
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
        const lastKnownAgent =
          summonLabels.agentLabel ??
          prior?.agentLabel ??
          [...this.handoffs].reverse().find((i) => i.agentLabel)?.agentLabel;
        const lastKnownMachine =
          summonLabels.machineLabel ??
          prior?.machineLabel ??
          [...this.handoffs].reverse().find((i) => i.machineLabel)?.machineLabel ??
          this.voiceMachineName ??
          undefined;

        this.upsertHandoffRecord({
          handoffId,
          callId: this.callId,
          voiceBlockId,
          intent,
          status: "dispatched",
          ...(previousHandoffId ? { previousHandoffId } : {}),
          ...(summon ? { summon } : {}),
          ...(handoffSurface ? { surface: handoffSurface } : {}),
          ...(lastKnownAgent ? { agentLabel: lastKnownAgent } : {}),
          ...(lastKnownMachine ? { machineLabel: lastKnownMachine } : {}),
          createdAt: prior?.createdAt ?? now,
          updatedAt: now,
        });

        try {
          const posted = await this.config.postMessage({
            channelId: channel.id,
            body: formatVoiceChannelTaskBody({ summon, task: intent }),
            launch: true,
            clientMessageId: handoffId,
            voiceHandoff,
          });
          const effectiveId = posted.messageId?.trim() || handoffId;
          this.ownMessageIds.add(handoffId);
          this.ownMessageIds.add(effectiveId);
          this.agentLaunched = true;
          this.lastDispatchedHandoffId = effectiveId;
          if (itemId) this.dispatchedItemIds.add(itemId);
          if (effectiveId !== handoffId) {
            const idx = this.handoffs.findIndex((i) => i.handoffId === handoffId);
            if (idx >= 0) {
              this.handoffs[idx] = {
                ...this.handoffs[idx]!,
                handoffId: effectiveId,
                updatedAt: this.now(),
              };
              this.emitHandoffs();
            }
          }
          if (!signal.aborted) {
            this.pendingTaskId = effectiveId;
            this.busySinceAt = this.now();
            this.startSafetyPoll();
            this.config.onStatusLabel?.(`Thinking: Voice Agent working in #${channel.name}…`);
          }
          return {
            dispatched: true,
            handoffId: effectiveId,
            channel: { ...channel },
            summary: "Task submitted. Wait silently for the final result.",
          };
        } catch (error) {
          const reason =
            error instanceof Error && error.message ? error.message : "failed to send task";
          this.updateHandoffRecord(handoffId, { status: "failed", errorMessage: reason });
          this.config.onStatusLabel?.("Voice Agent dispatch failed");
          return {
            dispatched: false,
            handoffId,
            channel: this.getChannel(),
            summary: `Could not hand the task to the backing Agent (${reason}).`,
          };
        }
      } finally {
        if (itemId) this.inFlightItemIds.delete(itemId);
      }
    });
  }

  retryHandoff(handoffId: string): Promise<{
    dispatched: boolean;
    handoffId?: string;
    channel: VoiceSessionChannelInfo | null;
    summary: string;
  }> {
    const existing = this.handoffs.find((item) => item.handoffId === handoffId);
    if (!existing || existing.status !== "failed") {
      return Promise.resolve({ dispatched: false, channel: this.getChannel(), summary: "" });
    }
    return this.delegateTask(existing.intent, undefined, { retryHandoffId: existing.handoffId });
  }

  handleLiveEvent(event: SpaceLiveEvent): void {
    if (this.disposed || !this.channel) return;
    if (event.kind === "channel_invocations_changed") {
      if (event.channelId === this.channel.id) void this.checkAuthoritativeFinalReply();
      return;
    }
    if (event.kind === "agent_instance_state") {
      if (event.channelId !== this.channel.id) return;
      if (event.status === "busy" || event.status === "starting") {
        if (this.pendingTaskId) {
          this.updateHandoffRecord(this.pendingTaskId, {
            status: "running",
            ...(event.agentName ? { agentLabel: event.agentName } : {}),
          });
        }
      } else {
        void this.checkAuthoritativeFinalReply();
      }
      return;
    }
    if (event.kind !== "channel_message" || event.channelId !== this.channel.id) return;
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
      const id = await this.config.fetchFinalReplyMessageId(channelId, sourceMessageId, signal);
      return id ? { finalReplyMessageId: id } : null;
    }
    return null;
  }

  private async checkAuthoritativeFinalReply(): Promise<boolean> {
    if (this.disposed || !this.channel || !this.pendingTaskId) return false;
    if (this.receiptCheckInFlight) {
      this.receiptCheckQueued = true;
      return false;
    }
    this.receiptCheckInFlight = true;
    const channelId = this.channel.id;
    const taskId = this.pendingTaskId;
    const { signal } = this.replyLifetime;
    try {
      const receipt = await this.loadHandoffReceipt(channelId, taskId, signal);
      if (signal.aborted || !receipt || this.pendingTaskId !== taskId) return false;

      const receiptAgent = receipt.agentName?.trim() || receipt.targetHarness?.trim() || undefined;
      const receiptMachine = receipt.hostName?.trim() || undefined;
      const receiptPhase = receipt.phase?.trim() || undefined;

      if (
        !receipt.finalReplyMessageId &&
        (receipt.executionState === "failed" ||
          receipt.launchState === "failed" ||
          Boolean(receipt.errorMessage))
      ) {
        this.pendingTaskId = null;
        this.stopSafetyPoll();
        this.updateHandoffRecord(taskId, {
          status: "failed",
          errorMessage: receipt.errorMessage?.trim() || "Voice Agent execution failed",
          ...(receiptAgent ? { agentLabel: receiptAgent } : {}),
          ...(receiptMachine ? { machineLabel: receiptMachine } : {}),
        });
        this.config.onStatusLabel?.("Voice Agent failed");
        return true;
      }

      if (!receipt.finalReplyMessageId) {
        const nextStatus: VoiceHandoffStatus | undefined =
          receipt.executionState === "running" ||
          receipt.launchState === "connected" ||
          receipt.launchState === "spawned"
            ? "running"
            : undefined;
        if (nextStatus || receiptAgent || receiptMachine || receiptPhase) {
          this.updateHandoffRecord(taskId, {
            ...(nextStatus ? { status: nextStatus } : {}),
            ...(receiptAgent ? { agentLabel: receiptAgent } : {}),
            ...(receiptMachine ? { machineLabel: receiptMachine } : {}),
            ...(receiptPhase ? { phaseLabel: receiptPhase } : {}),
          });
        }
        return false;
      }

      const finalId = receipt.finalReplyMessageId;
      let message = this.observedAgentMessages.get(finalId);
      if (!message) {
        const history = await this.config.fetchHistory(channelId, 16, signal);
        if (signal.aborted || this.pendingTaskId !== taskId) return false;
        const found = history.find((e) => e.id === finalId && !e.isActivity);
        if (found?.body.trim()) {
          message = { author: found.author || "Agent", body: found.body.trim() };
          this.observedAgentMessages.set(finalId, message);
        }
      }
      if (!message) return false;

      const voiceAction = parseVoiceFinalReplyAction(receipt.voiceAction);
      const stillActive = receipt.executionState === "accepted" || receipt.executionState === "running";
      if (stillActive && voiceAction && voiceAction.handoffId !== taskId) return false;
      const shouldEndCall = Boolean(
        voiceAction?.kind === "end_call" &&
          voiceAction.callId === this.callId &&
          voiceAction.handoffId === taskId,
      );

      this.pendingTaskId = null;
      this.stopSafetyPoll();
      this.updateHandoffRecord(taskId, {
        status: "completed",
        finalReplyMessageId: finalId,
        errorMessage: undefined,
        ...(receiptAgent
          ? { agentLabel: receiptAgent }
          : message.author
            ? { agentLabel: message.author }
            : {}),
        ...(receiptMachine ? { machineLabel: receiptMachine } : {}),
      });
      this.announceAgentReply(finalId, message.author, message.body, taskId, shouldEndCall);
      return true;
    } catch {
      return false;
    } finally {
      this.receiptCheckInFlight = false;
      const rerun = this.receiptCheckQueued && !this.disposed && Boolean(this.pendingTaskId);
      this.receiptCheckQueued = false;
      if (rerun) void this.checkAuthoritativeFinalReply();
    }
  }

  private observeChannelMessage(
    message: VoiceChannelMessageEntry,
    isOwnMessage: boolean,
    change: "created" | "edited" = "created",
  ): void {
    if (this.disposed || !this.channel || this.ownMessageIds.has(message.id) || message.isActivity) {
      return;
    }
    if (
      this.transcriptMessageId &&
      this.transcriptSequence !== undefined &&
      message.sequence !== undefined &&
      message.sequence <= this.transcriptSequence
    ) {
      return;
    }
    const body = message.body.trim();
    if (!body) return;

    if (change === "created" && this.transcriptMessageId && message.id !== this.transcriptMessageId) {
      this.externalWriteSinceActiveBlock = true;
    }
    if (
      this.mode === "channel" &&
      !isOwnMessage &&
      this.syncedChannelDocSnapshots.get(message.id) !== body
    ) {
      this.syncedChannelDocSnapshots.set(message.id, body);
      this.config.onChannelDocumentUpdate?.(message);
    }
    if (isOwnMessage) return;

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
    this.observedAgentMessages.set(message.id, { author: message.author || "Agent", body });
    if (this.announcedSnapshots.get(message.id) === body || !this.pendingTaskId) return;
    const progress = formatAgentReplyForSpeech(body, 96);
    this.updateHandoffRecord(this.pendingTaskId, {
      status: "running",
      ...(message.agentName || message.author
        ? { agentLabel: message.agentName || message.author }
        : {}),
      phaseLabel: progress || undefined,
    });
    this.config.onStatusLabel?.(
      progress ? `Thinking: ${progress}` : "Thinking: Voice Agent working…",
    );
    void this.checkAuthoritativeFinalReply();
  }

  private announceAgentReply(
    messageId: string,
    author: string,
    body: string,
    handoffId: string,
    shouldEndCall: boolean,
  ): void {
    if (this.disposed || !this.channel || this.announcedSnapshots.get(messageId) === body) return;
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
    if (!this.pollTimer) return;
    clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  private async runSafetyPollTick(): Promise<void> {
    if (this.disposed || !this.pendingTaskId || !this.channel || this.pollInFlight) return;
    if (Date.now() - this.busySinceAt > this.maxBusyPollMs) {
      this.pendingTaskId = null;
      this.replyLifetime.abort();
      this.stopSafetyPoll();
      return;
    }
    const { signal } = this.replyLifetime;
    this.pollInFlight = true;
    try {
      if ((await this.checkAuthoritativeFinalReply()) || signal.aborted || !this.pendingTaskId) {
        return;
      }
      const messages = await this.config.fetchHistory(this.channel.id, 16, signal);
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

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.setActiveVoiceBlockId(null);
    this.replyLifetime.abort();
    this.stopSafetyPoll();
  }
}
