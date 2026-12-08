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
 * - Persists all spoken dialogue by patching one living transcript block in
 *   place without `notifyAgents`, so chitchat never wakes or spams the Agent.
 * - Routes any Space read/write/action request verbatim into the Voice Channel
 *   to a real xMatrix Agent Run (`launch: true`), which natively owns full
 *   `xmatrix` CLI capabilities (create channels, create/edit/move Pages,
 *   search Space, summon peers, connectors, repos, Norn confirmation cards).
 * - Watches live WebSocket events + `instance_records` turn-completion signals
 *   (with a bounded safety-net poll) and delivers concise conclusions back for
 *   proactive voice playback.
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
  onChannelReady?: (channel: VoiceSessionChannelInfo) => void;
  onStatusLabel?: (label: string) => void;
  onAgentReply: (payload: VoiceAgentReplyPayload) => void;
  onAgentQuestion: (payload: VoiceAgentQuestionPayload) => void;
  idleFlushMs?: number;
  replySettleMs?: number;
  progressSettleMs?: number;
  pollIntervalMs?: number;
  maxBusyPollMs?: number;
}

const DEFAULT_IDLE_FLUSH_MS = 250;
const DEFAULT_REPLY_SETTLE_MS = 4_500;
const DEFAULT_PROGRESS_SETTLE_MS = 22_000;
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

/** Formats an observed live Agent Instance handle (e.g. `@codex:1`) for follow-up routing. */
export function formatVoiceAgentInstanceMention(input: {
  agentName?: string | null;
  instanceId?: string | null;
  channelInstanceId?: string | null;
}): string | null {
  const rawChannelInstance = input.channelInstanceId?.trim();
  if (rawChannelInstance) {
    const clean = rawChannelInstance.replace(/^[@＠]+/u, "");
    if (/^[a-zA-Z0-9_-]+:\d+$/u.test(clean)) {
      return `@${clean}`;
    }
  }
  const agentName = input.agentName?.trim().replace(/^[@＠]+/u, "");
  const instanceId = input.instanceId?.trim();
  if (agentName && instanceId) {
    const ordinalMatch = /:(\d+)$/u.exec(instanceId);
    if (ordinalMatch && /^[a-zA-Z0-9_-]+$/u.test(agentName)) {
      return `@${agentName}:${ordinalMatch[1]}`;
    }
  }
  return null;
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
  const surfaceContext =
    input.activeSurface.kind === "page"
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
  private readonly progressSettleMs: number;
  private readonly pollIntervalMs: number;
  private readonly maxBusyPollMs: number;

  private channel: VoiceSessionChannelInfo | null = null;
  private ensureChannelPromise: Promise<VoiceSessionChannelInfo | null> | null = null;
  private readonly createRequestKey: string;
  private transcriptMessageId: string | null = null;
  private readonly transcriptTurns: VoiceTranscriptTurn[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  private agentLaunched = false;
  private observedAgentHandle: string | null = null;
  private agentInstanceBusy = false;
  private awaitingReply = false;
  private busySinceAt = 0;
  private lastTaskKey = "";
  private lastTaskAt = 0;

  private readonly ownMessageIds = new Set<string>();
  private readonly announcedSnapshots = new Map<string, string>();
  private pendingCandidate: {
    messageId: string;
    author: string;
    body: string;
  } | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollInFlight = false;
  private readonly abortController = new AbortController();
  private disposed = false;

  constructor(config: VoiceSessionChannelBridgeConfig) {
    this.config = config;
    this.idleFlushMs = config.idleFlushMs ?? DEFAULT_IDLE_FLUSH_MS;
    this.replySettleMs = config.replySettleMs ?? DEFAULT_REPLY_SETTLE_MS;
    this.progressSettleMs = config.progressSettleMs ?? DEFAULT_PROGRESS_SETTLE_MS;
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
   */
  recordTranscript(role: "user" | "assistant", rawText: string): Promise<void> {
    const text = rawText.replace(/\s+/gu, " ").trim();
    if (!text || this.disposed) return Promise.resolve();
    return this.enqueueWrite(async () => {
      if (this.disposed) return;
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
   * in this session's open Voice Channel (`launch: true`).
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
        // Always establish the living transcript block with `launch: false` BEFORE
        // launching any Agent so future transcript patches never wake the Agent.
        if (!this.transcriptMessageId) {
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

        const summon = this.observedAgentHandle
          ? this.observedAgentHandle
          : !this.agentLaunched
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
        }
        this.agentLaunched = true;
        this.awaitingReply = true;
        this.busySinceAt = Date.now();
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

    if (event.kind === "agent_instance_state") {
      if (event.channelId !== this.channel.id) return;
      const handle = formatVoiceAgentInstanceMention({
        agentName: event.agentName,
        instanceId: event.instanceId,
        channelInstanceId: event.channelInstanceId,
      });
      if (handle) this.observedAgentHandle = handle;

      const isBusy = event.status === "busy" || event.status === "starting";
      this.agentInstanceBusy = isBusy;
      if (!isBusy && this.pendingCandidate) {
        this.scheduleFlush(this.idleFlushMs);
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

    const handle = formatVoiceAgentInstanceMention({
      agentName: message.agentName ?? message.author,
      instanceId: message.instanceId,
    });
    if (handle) this.observedAgentHandle = handle;

    if (this.announcedSnapshots.get(message.id) === body) return;

    this.pendingCandidate = {
      messageId: message.id,
      author: message.author || "Agent",
      body,
    };

    const looksInProgress = looksLikeInProgressAgentBlock(body);
    if (looksInProgress || this.agentInstanceBusy) {
      this.config.onStatusLabel?.(summarizeProgressLine(body));
    }

    const delayMs =
      !this.agentInstanceBusy && !looksInProgress
        ? this.replySettleMs
        : this.progressSettleMs;
    this.scheduleFlush(delayMs);
  }

  private scheduleFlush(delayMs: number): void {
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
    if (this.disposed || !this.channel || !this.pendingCandidate) return;
    const candidate = this.pendingCandidate;
    this.pendingCandidate = null;

    if (this.announcedSnapshots.get(candidate.messageId) === candidate.body) {
      return;
    }
    this.announcedSnapshots.set(candidate.messageId, candidate.body);
    this.awaitingReply = false;
    this.stopSafetyPoll();
    this.config.onStatusLabel?.(`Replied in #${this.channel.name}`);

    const spokenText = formatAgentReplyForSpeech(candidate.body);
    if (!spokenText) return;
    this.config.onAgentReply({
      channelId: this.channel.id,
      channelName: this.channel.name,
      messageId: candidate.messageId,
      agentLabel: candidate.author,
      rawBody: candidate.body,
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
