import {
  formatAutoLaunchMention,
  machineMentionValue,
  type AgentRegistrationSummary,
} from "@xmatrix/protocol";
import type { SpaceLiveEvent } from "./space-live-events";
import type {
  VoiceActiveSurface,
  VoiceChannelMessageEntry,
} from "./space-voice-context";

/**
 * Per-call open Voice Channel & real xMatrix Agent Brain 2 coordinator.
 *
 * Keeps voice completely decoupled from bespoke per-action Space tools:
 * - Lazily creates one regular `open` Channel on the first spoken turn or task
 *   delegation (no clutter on accidental mic clicks).
 * - Persists spoken dialogue into one living transcript block via `launch: false`
 *   and silent `PATCH` (no `notifyAgents`) strictly when no restricted Page or
 *   closed Channel context is in scope (P0#2 privacy boundary).
 * - Routes any Space read/write/action request verbatim into the Voice Channel
 *   to a real xMatrix Agent Run: first task launches with the resolved `@agent`
 *   summon (`start`), and follow-up tasks send plain messages (`steer`) so an
 *   active turn merges the follow-up instead of getting interrupted by `@instance`.
 * - Speaks ONLY authoritative finalized replies (`execution.finalReply.messageId`
 *   or post-idle non-progress messages) and Norn confirmation cards, NEVER
 *   speaking intermediate progress blocks while the Agent is still `busy`.
 */

export interface VoiceSessionChannelInfo {
  id: string;
  name: string;
}

export interface VoiceTranscriptTurn {
  role: "user" | "assistant";
  text: string;
}

export interface VoiceAgentReplyPayload {
  channelId: string;
  channelName: string;
  messageId: string;
  agentLabel: string;
  rawBody: string;
  spokenText: string;
}

export interface VoiceAgentQuestionPayload {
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
  voiceMachineId?: string | null;
  voiceMachineName?: string | null;
  getRegistrations?: () => readonly AgentRegistrationSummary[];
  getActiveSurface: () => VoiceActiveSurface;
  /**
   * P0#2 privacy gate: returns false whenever the voice session has loaded
   * restricted Page or closed Channel context, preventing spoken transcripts
   * derived from restricted material from being written into an open Channel.
   */
  canRecordPublicTranscript?: () => boolean;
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
  }) => Promise<{ messageId?: string }>;
  patchMessage: (input: {
    channelId: string;
    messageId: string;
    body: string;
  }) => Promise<void>;
  fetchHistory: (
    channelId: string,
    limit: number,
    signal?: AbortSignal,
  ) => Promise<VoiceChannelMessageEntry[]>;
  /**
   * Authoritative execution receipt lookup (`execution.finalReply.messageId`)
   * from the Channel's invocation records so Voice speaks only the true final
   * reply block for the dispatched task.
   */
  fetchFinalReplyMessageId?: (
    channelId: string,
    sourceMessageId: string,
    signal?: AbortSignal,
  ) => Promise<string | null>;
  onChannelReady?: (channel: VoiceSessionChannelInfo) => void;
  onStatusLabel?: (label: string) => void;
  onAgentReply: (payload: VoiceAgentReplyPayload) => void;
  onAgentQuestion: (payload: VoiceAgentQuestionPayload) => void;
  idleFlushMs?: number;
  replySettleMs?: number;
  pollIntervalMs?: number;
  maxBusyPollMs?: number;
}

const DEFAULT_IDLE_FLUSH_MS = 250;
const DEFAULT_REPLY_SETTLE_MS = 4_500;
const DEFAULT_POLL_INTERVAL_MS = 6_000;
const DEFAULT_MAX_BUSY_POLL_MS = 180_000;
const MAX_TRANSCRIPT_BLOCK_CHARS = 12_000;
const DUPLICATE_TASK_WINDOW_MS = 2_500;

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

/** Formats a delegated voice task posted to the Voice Channel for the backing xMatrix Agent. */
export function formatVoiceChannelTaskBody(input: {
  summon: string | null;
  spaceName: string;
  activeSurface: VoiceActiveSurface;
  task: string;
}): string {
  const surfaceContext = input.activeSurface.isRestricted
    ? input.activeSurface.kind === "page"
      ? "Restricted Page (verify access via xmatrix)"
      : "Private Channel (verify access via xmatrix)"
    : input.activeSurface.kind === "page"
      ? `Page "${input.activeSurface.title}" (page:${input.activeSurface.id})`
      : input.activeSurface.kind === "channel"
        ? `Channel #${input.activeSurface.title} (channel:${input.activeSurface.id})`
        : `Space "${input.spaceName || input.activeSurface.title}"`;
  const lines: string[] = [];
  if (input.summon) {
    lines.push(input.summon);
  }
  lines.push(
    `[Voice task · Space: ${input.spaceName || "Workspace"} | Viewing: ${surfaceContext}]`,
    "",
    input.task.trim(),
    "",
    "(The Voice companion will read your final reply aloud to the user. Execute directly in this Space with xmatrix CLI and reply concisely in the user's language.)",
  );
  return lines.join("\n");
}

/** Heuristic for detecting an intermediate Agent progress block that is still being edited. */
export function looksLikeInProgressAgentBlock(body: string): boolean {
  const firstLine = body
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .find(Boolean);
  if (!firstLine) return false;
  return /^(?:#{1,4}\s*)?\*{0,2}\s*(?:进度|进展|处理中|正在|Progress|Working|Status|In progress)\s*[：:]/iu.test(
    firstLine,
  );
}

/** Strips noisy markdown/code syntax so proactive voice playback sounds natural and concise. */
export function formatAgentReplyForSpeech(rawBody: string, maxChars = 1_100): string {
  const withoutFences = rawBody.replace(/```[\s\S]*?```/gu, " [code omitted] ");
  const unwrappedLinks = withoutFences.replace(/\[([^\]]+)\]\((?:[^)]+)\)/gu, "$1");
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
  private readonly idleFlushMs: number;
  private readonly replySettleMs: number;
  private readonly pollIntervalMs: number;
  private readonly maxBusyPollMs: number;

  private channel: VoiceSessionChannelInfo | null = null;
  private ensureChannelPromise: Promise<VoiceSessionChannelInfo | null> | null = null;
  private readonly createRequestKey: string;
  private transcriptMessageId: string | null = null;
  private readonly transcriptTurns: VoiceTranscriptTurn[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  private agentLaunched = false;
  private agentInstanceBusy = false;
  private awaitingReply = false;
  private busySinceAt = 0;
  private lastDispatchedTaskMessageId: string | null = null;
  private lastTaskKey = "";
  private lastTaskAt = 0;

  private readonly ownMessageIds = new Set<string>();
  private readonly announcedSnapshots = new Map<string, string>();
  private readonly observedAgentMessages = new Map<string, { author: string; body: string }>();
  private pendingCandidate: {
    messageId: string;
    author: string;
    body: string;
  } | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollInFlight = false;
  private receiptCheckInFlight = false;
  private readonly abortController = new AbortController();
  private disposed = false;

  constructor(config: VoiceSessionChannelBridgeConfig) {
    this.config = config;
    this.idleFlushMs = config.idleFlushMs ?? DEFAULT_IDLE_FLUSH_MS;
    this.replySettleMs = config.replySettleMs ?? DEFAULT_REPLY_SETTLE_MS;
    this.pollIntervalMs = config.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.maxBusyPollMs = config.maxBusyPollMs ?? DEFAULT_MAX_BUSY_POLL_MS;
    this.createRequestKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `voice-ch-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  getChannel(): VoiceSessionChannelInfo | null {
    return this.channel ? { ...this.channel } : null;
  }

  syncChannelName(nextName: string): void {
    const trimmed = nextName.trim();
    if (!this.channel || !trimmed || this.channel.name === trimmed) return;
    this.channel = { ...this.channel, name: trimmed };
    this.config.onChannelReady?.({ ...this.channel });
  }

  private isPublicTranscriptAllowed(): boolean {
    return this.config.canRecordPublicTranscript ? this.config.canRecordPublicTranscript() : true;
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
    if (this.disposed) return null;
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

  private async flushTranscriptLocked(seedText: string): Promise<VoiceSessionChannelInfo | null> {
    const channel = await this.ensureChannelLocked(seedText);
    if (!channel || this.disposed) return null;
    const body = formatVoiceTranscriptBlock(this.transcriptTurns);
    if (!this.transcriptMessageId) {
      const posted = await this.config.postMessage({
        channelId: channel.id,
        body,
        launch: false,
      });
      if (posted.messageId) {
        this.transcriptMessageId = posted.messageId;
        this.ownMessageIds.add(posted.messageId);
      }
      return channel;
    }
    await this.config.patchMessage({
      channelId: channel.id,
      messageId: this.transcriptMessageId,
      body,
    });
    return channel;
  }

  /**
   * Lazily records a spoken user or assistant turn into the Voice Channel's
   * living transcript block. Uses `launch: false` for the initial block and
   * silent `PATCH`es afterward so pure chitchat never wakes the backing Agent.
   * Skips writing to the open Voice Channel whenever restricted/closed context
   * is active (P0#2 privacy boundary).
   */
  recordTranscript(role: "user" | "assistant", rawText: string): Promise<void> {
    const text = rawText.replace(/\s+/gu, " ").trim();
    if (!text || this.disposed || !this.isPublicTranscriptAllowed()) {
      return Promise.resolve();
    }
    return this.enqueueWrite(async () => {
      if (this.disposed || !this.isPublicTranscriptAllowed()) return;
      this.transcriptTurns.push({ role, text });
      try {
        await this.flushTranscriptLocked(text);
      } catch {
        // Best-effort transcript logging; never break the active voice call.
      }
    });
  }

  /**
   * Delegates a natural-language task directly to the real xMatrix Agent Run
   * in this session's open Voice Channel. The first delegation includes the
   * resolved `@agent` summon (`start`); subsequent delegations send plain
   * follow-up messages so active runs merge/steer instead of interrupting.
   */
  delegateTask(
    rawTask: string,
    activeSurface?: VoiceActiveSurface,
  ): Promise<{ dispatched: boolean; channel: VoiceSessionChannelInfo | null; summary: string }> {
    const task = rawTask.trim();
    if (!task || this.disposed) {
      return Promise.resolve({ dispatched: false, channel: this.getChannel(), summary: "" });
    }
    const now = Date.now();
    const dedupeKey = task.toLowerCase();
    if (dedupeKey === this.lastTaskKey && now - this.lastTaskAt < DUPLICATE_TASK_WINDOW_MS) {
      return Promise.resolve({
        dispatched: false,
        channel: this.getChannel(),
        summary: "That request was already handed to the backing Agent.",
      });
    }
    this.lastTaskKey = dedupeKey;
    this.lastTaskAt = now;

    return this.enqueueWrite(async () => {
      if (this.disposed) {
        return { dispatched: false, channel: this.getChannel(), summary: "" };
      }
      try {
        // Establish the living transcript block with `launch: false` BEFORE
        // launching any Agent (when public transcripts are allowed) so future
        // transcript patches never wake the Agent.
        if (!this.transcriptMessageId && this.isPublicTranscriptAllowed()) {
          if (this.transcriptTurns.length === 0) {
            this.transcriptTurns.push({ role: "user", text: task });
          }
          const ch = await this.flushTranscriptLocked(task);
          if (!ch) {
            return {
              dispatched: false,
              channel: null,
              summary: "Could not create the Voice channel for the backing Agent.",
            };
          }
        }
        const channel = await this.ensureChannelLocked(task);
        if (!channel || this.disposed) {
          return {
            dispatched: false,
            channel: null,
            summary: "Could not create the Voice channel for the backing Agent.",
          };
        }

        const summon = !this.agentLaunched
          ? selectVoiceBackingAgentSummon({
              registrations: this.config.getRegistrations?.(),
              userId: this.config.userId,
              voiceMachineId: this.config.voiceMachineId,
              voiceMachineName: this.config.voiceMachineName,
            })
          : null;

        const body = formatVoiceChannelTaskBody({
          summon,
          spaceName: this.config.spaceName,
          activeSurface: activeSurface ?? this.config.getActiveSurface(),
          task,
        });

        const posted = await this.config.postMessage({
          channelId: channel.id,
          body,
          launch: true,
        });
        if (posted.messageId) {
          this.ownMessageIds.add(posted.messageId);
          this.lastDispatchedTaskMessageId = posted.messageId;
        }
        this.agentLaunched = true;
        this.awaitingReply = true;
        this.busySinceAt = Date.now();
        this.clearPendingCandidate();
        this.startSafetyPoll();
        this.config.onStatusLabel?.(`Thinking: Voice Agent working in #${channel.name}…`);

        return {
          dispatched: true,
          channel: { ...channel },
          summary: `Handed off to the real xMatrix Agent in #${channel.name}. I will speak the result automatically as soon as it finishes.`,
        };
      } catch (error) {
        const reason = error instanceof Error && error.message ? error.message : "failed to send task";
        this.config.onStatusLabel?.("Voice Agent dispatch failed");
        return {
          dispatched: false,
          channel: this.getChannel(),
          summary: `Could not hand the task to the backing Agent (${reason}).`,
        };
      }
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
      this.agentInstanceBusy = isBusy;
      if (isBusy) {
        // Cancel any pending fallback flush while the Agent is actively running.
        if (this.settleTimer) {
          clearTimeout(this.settleTimer);
          this.settleTimer = null;
        }
      } else {
        void this.handleAgentBecameIdle();
      }
      return;
    }

    if (event.kind !== "channel_message") return;
    if (event.channelId !== this.channel.id) return;
    if (event.channelName && event.channelName !== event.channelId) {
      this.syncChannelName(event.channelName);
    }
    this.observeChannelMessage(event.message, event.isOwnMessage);
  }

  private async handleAgentBecameIdle(): Promise<void> {
    if (this.disposed || !this.channel) return;
    const resolvedByReceipt = await this.checkAuthoritativeFinalReply();
    if (resolvedByReceipt || this.disposed || this.agentInstanceBusy) return;
    if (this.pendingCandidate && !looksLikeInProgressAgentBlock(this.pendingCandidate.body)) {
      this.scheduleFlush(this.idleFlushMs);
    }
  }

  private async checkAuthoritativeFinalReply(): Promise<boolean> {
    if (
      this.disposed ||
      !this.channel ||
      !this.lastDispatchedTaskMessageId ||
      !this.config.fetchFinalReplyMessageId ||
      this.receiptCheckInFlight
    ) {
      return false;
    }
    this.receiptCheckInFlight = true;
    const channelId = this.channel.id;
    const taskMessageId = this.lastDispatchedTaskMessageId;
    try {
      const finalMessageId = await this.config.fetchFinalReplyMessageId(
        channelId,
        taskMessageId,
        this.abortController.signal,
      );
      if (this.disposed || !finalMessageId || !this.channel || this.channel.id !== channelId) {
        return false;
      }
      let message = this.observedAgentMessages.get(finalMessageId);
      if (!message) {
        const history = await this.config.fetchHistory(channelId, 16, this.abortController.signal);
        if (this.disposed) return false;
        const found = history.find((entry) => entry.id === finalMessageId && !entry.isActivity);
        if (found && found.body.trim()) {
          message = { author: found.author || "Agent", body: found.body.trim() };
          this.observedAgentMessages.set(finalMessageId, message);
        }
      }
      if (!message) return false;
      this.announceAgentReply(finalMessageId, message.author, message.body);
      return true;
    } catch {
      return false;
    } finally {
      this.receiptCheckInFlight = false;
    }
  }

  private observeChannelMessage(
    message: VoiceChannelMessageEntry,
    isOwnMessage: boolean,
  ): void {
    if (this.disposed || !this.channel) return;
    if (isOwnMessage || this.ownMessageIds.has(message.id)) return;
    if (message.isActivity) return;

    const body = message.body.trim();
    if (!body) return;

    // Norn ask / confirm / choose cards posted by the backing Agent need immediate voice attention.
    if (message.isNornCard || message.id.startsWith("norn:")) {
      if (this.announcedSnapshots.get(message.id) === body) return;
      this.announcedSnapshots.set(message.id, body);
      this.clearPendingCandidate();
      this.awaitingReply = false;
      this.stopSafetyPoll();
      this.config.onStatusLabel?.(`Needs your input in #${this.channel.name}`);
      const spokenText = formatAgentReplyForSpeech(body, 600);
      if (spokenText) {
        this.config.onAgentQuestion({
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

    const looksInProgress = looksLikeInProgressAgentBlock(body);
    this.pendingCandidate = {
      messageId: message.id,
      author: message.author || "Agent",
      body,
    };

    // Never arm a fallback speech timer while the Agent is actively busy or
    // writing an explicit progress block; only update the quiet status pill.
    if (this.agentInstanceBusy || looksInProgress) {
      if (this.settleTimer) {
        clearTimeout(this.settleTimer);
        this.settleTimer = null;
      }
      this.config.onStatusLabel?.(summarizeProgressLine(body));
      return;
    }

    // When authoritative invocation receipts are available, check them first;
    // otherwise settle cleanly after replySettleMs.
    if (this.config.fetchFinalReplyMessageId && this.lastDispatchedTaskMessageId) {
      void this.checkAuthoritativeFinalReply().then((resolved) => {
        if (!resolved && !this.disposed && !this.agentInstanceBusy && this.pendingCandidate) {
          this.scheduleFlush(this.replySettleMs);
        }
      });
      return;
    }

    this.scheduleFlush(this.replySettleMs);
  }

  private scheduleFlush(delayMs: number): void {
    if (this.agentInstanceBusy) return;
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      this.flushPendingCandidate();
    }, delayMs);
  }

  private clearPendingCandidate(): void {
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    this.pendingCandidate = null;
  }

  private flushPendingCandidate(): void {
    if (this.disposed || !this.channel || !this.pendingCandidate || this.agentInstanceBusy) {
      return;
    }
    const candidate = this.pendingCandidate;
    if (looksLikeInProgressAgentBlock(candidate.body)) return;
    this.pendingCandidate = null;
    this.announceAgentReply(candidate.messageId, candidate.author, candidate.body);
  }

  private announceAgentReply(messageId: string, author: string, body: string): void {
    if (this.disposed || !this.channel) return;
    if (this.announcedSnapshots.get(messageId) === body) return;
    this.announcedSnapshots.set(messageId, body);
    this.clearPendingCandidate();
    this.awaitingReply = false;
    this.stopSafetyPoll();
    this.config.onStatusLabel?.(`Replied in #${this.channel.name}`);

    const spokenText = formatAgentReplyForSpeech(body);
    if (!spokenText) return;
    this.config.onAgentReply({
      channelId: this.channel.id,
      channelName: this.channel.name,
      messageId,
      agentLabel: author,
      rawBody: body,
      spokenText,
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
    if (this.disposed || !this.awaitingReply || !this.channel || this.pollInFlight) {
      return;
    }
    if (Date.now() - this.busySinceAt > this.maxBusyPollMs) {
      this.awaitingReply = false;
      this.stopSafetyPoll();
      return;
    }
    this.pollInFlight = true;
    try {
      const resolvedByReceipt = await this.checkAuthoritativeFinalReply();
      if (resolvedByReceipt || this.disposed) return;

      const messages = await this.config.fetchHistory(
        this.channel.id,
        16,
        this.abortController.signal,
      );
      if (this.disposed) return;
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
    this.abortController.abort();
    this.clearPendingCandidate();
    this.stopSafetyPoll();
  }
}
