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
 * - Enforces a strict fail-closed P0#2 audience boundary (`canWriteToOpenChannel`):
 *   if the voice session has loaded any restricted Page or closed Channel context,
 *   no open Channel is created and no title, transcript, or model-generated task
 *   body is written to an open Channel.
 * - Persists spoken dialogue into one living transcript block via `launch: false`
 *   and silent `PATCH` (no `notifyAgents`) so chitchat never wakes the Agent.
 * - Routes natural-language Space tasks verbatim into the Voice Channel to a
 *   real xMatrix Agent Run: first task launches with `@agent` (`start`), and
 *   follow-up tasks send plain messages (`steer`) so active runs merge instead
 *   of getting interrupted by `@instance`.
 * - Speaks ONLY the authoritative finalized reply named by the Hub invocation
 *   receipt (`execution.finalReply.messageId`) plus Norn question/confirm cards,
 *   never mistaking intermediate progress edits for final replies even on `idle`.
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
  signal: AbortSignal;
  channelId: string;
  channelName: string;
  messageId: string;
  agentLabel: string;
  rawBody: string;
  spokenText: string;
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
  voiceMachineId?: string | null;
  voiceMachineName?: string | null;
  getRegistrations?: () => readonly AgentRegistrationSummary[];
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
  }) => Promise<{ messageId?: string; entityVersion?: number }>;
  patchMessage: (input: {
    channelId: string;
    messageId: string;
    body: string;
    baseBody?: string;
    expectedEntityVersion?: number;
  }) => Promise<{ entityVersion?: number } | void>;
  fetchHistory: (
    channelId: string,
    limit: number,
    signal?: AbortSignal,
  ) => Promise<VoiceChannelMessageEntry[]>;
  /**
   * Authoritative execution receipt lookup (`execution.finalReply.messageId`)
   * from the Channel's invocation records so Voice speaks strictly the true
   * final reply for the dispatched task.
   */
  fetchFinalReplyMessageId: (
    channelId: string,
    sourceMessageId: string,
    signal?: AbortSignal,
  ) => Promise<string | null>;
  onChannelReady?: (channel: VoiceSessionChannelInfo) => void;
  onStatusLabel?: (label: string) => void;
  onAgentReply: (payload: VoiceAgentReplyPayload) => void;
  onAgentQuestion: (payload: VoiceAgentQuestionPayload) => void;
  pollIntervalMs?: number;
  maxBusyPollMs?: number;
}

const DEFAULT_POLL_INTERVAL_MS = 5_000;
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
    "(The Voice companion will read your final reply aloud to the user. Execute directly in this Space with xmatrix CLI, and publish your final answer as a dedicated new final block in the user's language. Lead with the outcome in one or two short, natural sentences. Keep detailed evidence in the Channel. Use your usual tools and approvals. If the user is wrapping up or asking to hang up this voice call, reply with just a very short goodbye plus [[end_call]] — e.g. \"拜拜！[[end_call]]\" or \"Bye! [[end_call]]\" — without narrating hanging up, so the client says goodbye once and ends the call right after.)",
  );
  return lines.join("\n");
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
  private transcriptSegmentStartIndex = 0;
  private persistedTranscriptTurnCount = 0;
  private readonly transcriptTurns: VoiceTranscriptTurn[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  private agentLaunched = false;
  private replyLifetime = new AbortController();
  private busySinceAt = 0;
  private pendingTaskId: string | null = null;
  private lastTaskKey = "";
  private lastTaskAt = 0;

  private readonly ownMessageIds = new Set<string>();
  private readonly announcedSnapshots = new Map<string, string>();
  private readonly observedAgentMessages = new Map<string, { author: string; body: string }>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollInFlight = false;
  private receiptCheckInFlight = false;
  private receiptCheckQueued = false;
  private disposed = false;

  constructor(config: VoiceSessionChannelBridgeConfig) {
    this.config = config;
    this.voiceMachineId = config.voiceMachineId ?? null;
    this.voiceMachineName = config.voiceMachineName ?? null;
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
    if (this.disposed || !this.isOpenChannelWriteAllowed()) return null;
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

  private async postFreshTranscriptBlock(
    channelId: string,
    body: string,
    persistedTurnCount: number,
  ): Promise<void> {
    const posted = await this.config.postMessage({
      channelId,
      body,
      launch: false,
    });
    if (posted.messageId) {
      this.transcriptMessageId = posted.messageId;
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
    if (!this.isOpenChannelWriteAllowed()) return null;
    const channel = await this.ensureChannelLocked(seedText);
    if (!channel || this.disposed) return null;
    const turnCount = this.transcriptTurns.length;
    const body = formatVoiceTranscriptBlock(
      this.transcriptTurns.slice(this.transcriptSegmentStartIndex, turnCount),
    );
    if (!this.transcriptMessageId) {
      await this.postFreshTranscriptBlock(channel.id, body, turnCount);
      return channel;
    }
    try {
      const patched = await this.config.patchMessage({
        channelId: channel.id,
        messageId: this.transcriptMessageId,
        body,
        ...(this.lastPostedTranscriptBody !== null ? { baseBody: this.lastPostedTranscriptBody } : {}),
        ...(this.transcriptEntityVersion !== null ? { expectedEntityVersion: this.transcriptEntityVersion } : {}),
      });
      this.lastPostedTranscriptBody = body;
      this.persistedTranscriptTurnCount = turnCount;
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
      this.transcriptMessageId = null;
      this.transcriptEntityVersion = null;
      this.lastPostedTranscriptBody = null;
      this.transcriptSegmentStartIndex = Math.min(
        this.persistedTranscriptTurnCount,
        Math.max(0, turnCount - 1),
      );
      const continuationBody = formatVoiceTranscriptBlock(
        this.transcriptTurns.slice(this.transcriptSegmentStartIndex, turnCount),
      );
      await this.postFreshTranscriptBlock(channel.id, continuationBody, turnCount);
    }
    return channel;
  }

  /**
   * Lazily records a spoken user or assistant turn into the Voice Channel's
   * living transcript block. Uses `launch: false` for the initial block and
   * silent `PATCH`es afterward so pure chitchat never wakes the backing Agent.
   * Refuses fail-closed whenever restricted/closed context is active (P0#2).
   */
  recordTranscript(role: "user" | "assistant", rawText: string): Promise<void> {
    const text = rawText.replace(/\s+/gu, " ").trim();
    if (!text || this.disposed || !this.isOpenChannelWriteAllowed()) {
      return Promise.resolve();
    }
    return this.enqueueWrite(async () => {
      if (this.disposed || !this.isOpenChannelWriteAllowed()) return;
      this.transcriptTurns.push({ role, text });
      // Buffer an opening assistant greeting until the human speaks or delegates a
      // task so accidental clicks do not create empty open Voice Channels and the
      // channel title seeds from the user's real topic.
      if (role === "assistant" && !this.channel && !this.ensureChannelPromise) {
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
   * in this session's open Voice Channel. Refuses fail-closed when restricted
   * Page or closed Channel context is in scope so model-generated text and
   * channel titles can never leak restricted facts into an open Flow (P0#2).
   */
  delegateTask(
    rawTask: string,
    activeSurface?: VoiceActiveSurface,
  ): Promise<{ dispatched: boolean; channel: VoiceSessionChannelInfo | null; summary: string }> {
    const task = rawTask.trim();
    if (!task || this.disposed) {
      return Promise.resolve({ dispatched: false, channel: this.getChannel(), summary: "" });
    }
    const surface = activeSurface ?? this.config.getActiveSurface();
    if (!this.isOpenChannelWriteAllowed() || surface.isRestricted) {
      this.config.onStatusLabel?.("Open-channel write paused (restricted context)");
      return Promise.resolve({
        dispatched: false,
        channel: this.getChannel(),
        summary:
          "Blocked posting to an open Voice channel because restricted Page or private Channel context is active in this call. Start a fresh voice call on an open view or perform the edit inside the restricted surface.",
      });
    }

    const now = Date.now();
    const dedupeKey = task.toLowerCase();
    if (dedupeKey === this.lastTaskKey && now - this.lastTaskAt < DUPLICATE_TASK_WINDOW_MS) {
      return Promise.resolve({
        dispatched: false,
        channel: this.getChannel(),
        summary: "",
      });
    }
    this.lastTaskKey = dedupeKey;
    this.lastTaskAt = now;
    // A steer supersedes even a result already waiting for a pause in the call.
    // Let the serialized Channel writes finish, but retire the old receipt immediately.
    this.replyLifetime.abort();
    this.replyLifetime = new AbortController();
    const { signal } = this.replyLifetime;
    this.pendingTaskId = null;
    this.stopSafetyPoll();

    return this.enqueueWrite(async () => {
      if (this.disposed) {
        return { dispatched: false, channel: this.getChannel(), summary: "" };
      }
      if (!this.isOpenChannelWriteAllowed() || surface.isRestricted) {
        this.config.onStatusLabel?.("Open-channel write paused (restricted context)");
        return {
          dispatched: false,
          channel: this.getChannel(),
          summary:
            "Blocked posting to an open Voice channel because restricted Page or private Channel context is active in this call.",
        };
      }
      try {
        // Establish the living transcript block with `launch: false` BEFORE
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

        const summon = !this.agentLaunched
          ? selectVoiceBackingAgentSummon({
              registrations: this.config.getRegistrations?.(),
              userId: this.config.userId,
              voiceMachineId: this.voiceMachineId,
              voiceMachineName: this.voiceMachineName,
            })
          : null;

        const body = formatVoiceChannelTaskBody({
          summon,
          spaceName: this.config.spaceName,
          activeSurface: surface,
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
        if (!signal.aborted && posted.messageId) {
          this.pendingTaskId = posted.messageId;
          this.busySinceAt = Date.now();
          this.startSafetyPoll();
          this.config.onStatusLabel?.(`Thinking: Voice Agent working in #${channel.name}…`);
        }

        return {
          dispatched: true,
          channel: { ...channel },
          summary: "Task submitted. Wait silently for the final result.",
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
      if (!isBusy) {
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
    this.observeChannelMessage(event.message, event.isOwnMessage);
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
      const finalMessageId = await this.config.fetchFinalReplyMessageId(
        channelId,
        taskMessageId,
        signal,
      );
      if (signal.aborted || !finalMessageId || this.pendingTaskId !== taskMessageId) {
        return false;
      }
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
      this.pendingTaskId = null;
      this.stopSafetyPoll();
      this.announceAgentReply(finalMessageId, message.author, message.body);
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
  ): void {
    if (this.disposed || !this.channel) return;
    if (isOwnMessage || this.ownMessageIds.has(message.id)) return;
    if (message.isActivity) return;

    const body = message.body.trim();
    if (!body) return;

    // Norn ask / confirm / choose cards posted by the backing Agent keep an independent immediate speech path.
    if (message.isNornCard || message.id.startsWith("norn:")) {
      if (this.announcedSnapshots.get(message.id) === body) return;
      this.announcedSnapshots.set(message.id, body);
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
      this.config.onStatusLabel?.(summarizeProgressLine(body));
      void this.checkAuthoritativeFinalReply();
    }
  }

  private announceAgentReply(messageId: string, author: string, body: string): void {
    if (this.disposed || !this.channel) return;
    if (this.announcedSnapshots.get(messageId) === body) return;
    this.announcedSnapshots.set(messageId, body);
    this.config.onStatusLabel?.(`Replied in #${this.channel.name}`);

    const spokenText = formatAgentReplyForSpeech(body);
    if (!spokenText) return;
    this.config.onAgentReply({
      signal: this.replyLifetime.signal,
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
    this.replyLifetime.abort();
    this.stopSafetyPoll();
  }
}
