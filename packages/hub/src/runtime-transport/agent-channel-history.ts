import type {
  AgentInstanceClientMessage,
  AgentInstanceServerMessage,
} from "@xmatrix/protocol/connections/agent-instance";
import { loadDocumentWindows, needsDocumentWindow, renderAgentTurnMessage, type ReadDocumentWindows } from "../agent-turn-message";
import {
  compareMessagePosition,
  crossChannelReplyRelay,
  defaultMessagePosition,
  isValidMessagePosition,
  utf8ByteLength,
  type ChannelMessage,
  type SerializedAgent,
} from "@xmatrix/protocol";
import {
  agentChannelMessageDeliveryIntent,
  agentChannelMessageMaySteer,
  agentChannelMessageRequestsInterrupt,
  agentEditedMessageMaySteer,
  agentEditedMessageShouldWake,
  channelMessage,
  hasExactInstanceMention,
} from "./channel-message-frame";
import { agentDeliveryRecipient, type AgentInstanceRuntimeSession } from "./agent-instance-port";
import type { AgentChannelHistoryPort } from "./postgres-agent-instance-port";
import {
  isNonNegativeSafeInt,
  isPositiveSafeInt,
  isValidIsoDate,
  omitUndefined,
  parseEditCatchupCursor,
  trimNonEmpty,
} from "./relay-socket-port-shared";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<AgentInstanceClientMessage, { type: Type }>;

const MAX_HISTORY_MESSAGES = 100;
const MAX_READ_MESSAGES = 50;
const DEFAULT_CATCHUP_LIMIT = 50;
const DEFAULT_EDITED_CATCHUP_LIMIT = 50;
const MAX_EDITED_CATCHUP_PAGES = 10;
const EDIT_CATCHUP_CLOCK_SKEW_MS = 10_000;
const MAX_HISTORY_WINDOW_BYTES = 1024 * 1024;

export type AgentChannelReplayObservability = {
  mode: "join_catchup" | "afterSequence" | "join_birth";
  limit: number;
  entryCount: number;
  afterSequence: number;
  cursorSequence: number;
  effectiveAfterSequence: number;
  replayedSequence: number;
  tailSequence: number;
  truncated: boolean;
};

export type AgentChannelReplayBatch = readonly AgentInstanceServerMessage[] & {
  readonly observability?: AgentChannelReplayObservability;
};

export interface AgentChannelHistoryRead {
  channelId: string;
  agentId: string;
  limit: number;
  afterSequence?: number;
  beforeSequence?: number;
  before?: string;
  order?: "sequence" | "position";
  beforePosition?: string;
  beforeMessageId?: string;
  afterPosition?: string;
  afterMessageId?: string;
}

export interface AgentChannelHistoryPage {
  messages: readonly ChannelMessage[];
  headSequence: number;
  ackedSequence: number;
  contentRevision?: number;
}

export interface AgentChannelEditedMessageNotifyVersion {
  version: number;
  mentionScope: string | null;
  occurredAt: string;
  body?: string | null;
  bodyHash?: string | null;
  editedBy?: ChannelMessage["editedBy"] | null;
}

export interface AgentChannelEditedMessageEntry {
  message: ChannelMessage;
  notifyAgentsMaxVersion: number | null;
  notifyMentionScope?: string | null;
  notifyingEdits?: readonly AgentChannelEditedMessageNotifyVersion[];
}

export interface AgentChannelEditedPage {
  readonly entries: readonly AgentChannelEditedMessageEntry[];
  readonly hasMore: boolean;
  readonly nextCursor?: { readonly editedAt: string; readonly sequence: number };
}

export type ReadAgentChannelEditedSince = (read: {
  channelId: string;
  agentId: string;
  editedAfter: string;
  maxSequence: number;
  limit: number;
  snapshotFromSequence?: number;
  editedVersions?: Record<string, number>;
  afterEditedAt?: string;
  afterSequence?: number;
}) => Promise<readonly AgentChannelEditedMessageEntry[] | AgentChannelEditedPage>;

export type ReadAgentChannelHistory = (read: AgentChannelHistoryRead) => Promise<AgentChannelHistoryPage>;

type ReplayQuery = { mode: "latest" | "after"; limit: number; afterSequence?: number };

/** An Agent Instance socket's view of Channel history, per-socket cursors, and ack floors. */
export class AgentChannelHistory implements AgentChannelHistoryPort {
  private readonly active = new WeakMap<object, string>();
  private readonly cursors = new WeakMap<object, Map<string, number>>();
  private readonly consumedInitialJoin = new WeakSet<object>();

  constructor(private readonly dependencies: {
    read: ReadAgentChannelHistory;
    readEditedSince?: ReadAgentChannelEditedSince;
    readDocumentWindows?: ReadDocumentWindows;
    serializeAgent(session: Readonly<AgentInstanceRuntimeSession>): SerializedAgent;
  }) {}

  get readDocumentWindows() {
    return this.dependencies.readDocumentWindows;
  }

  async join(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"join_channel">,
  ): Promise<AgentChannelReplayBatch> {
    const requestedLimit = historyLimit(message.historyLimit, true);
    assertRunChannelBinding(session, message.channelId);
    this.active.set(session, message.channelId);
    const output: AgentInstanceServerMessage[] = [{
      type: "channel_joined",
      requestId: message.requestId,
      channelId: message.channelId,
      agent: this.dependencies.serializeAgent(session),
      serverTime: new Date().toISOString(),
    }];
    const clientAfter = message.afterSequence === undefined ? undefined : sequence(message.afterSequence, "afterSequence");
    const { tail, ackedFloor, contentRevision } = await this.head(session, message.channelId);
    const isFirstJoin = !this.consumedInitialJoin.has(session);
    this.consumedInitialJoin.add(session);

    if (clientAfter !== undefined && requestedLimit > 0 || requestedLimit === 0) {
      const socketCursor = this.getCursor(session, message.channelId);
      if (requestedLimit === 0 && clientAfter === undefined && socketCursor === undefined && ackedFloor === 0) return output;
      const storedCursor = Math.max(socketCursor ?? 0, ackedFloor);
      const effectiveAfter = requestedLimit === 0
        ? Math.max(Math.min(clientAfter ?? 0, tail), storedCursor)
        : Math.max(clientAfter!, storedCursor);
      if (requestedLimit === 0) this.setCursor(session, message.channelId, effectiveAfter);
      return this.joinAfterReplay(output, session, message, tail, contentRevision, {
        mode: requestedLimit === 0 ? "join_catchup" : "afterSequence",
        limit: requestedLimit === 0 ? DEFAULT_CATCHUP_LIMIT : requestedLimit,
        requestedAfterSequence: clientAfter ?? storedCursor,
        effectiveAfterSequence: effectiveAfter,
        isFirstJoin,
      });
    }

    const isSuccessor = ackedFloor > 0;
    const batch = await this.replayMessages(
      session,
      message.channelId,
      tail,
      isSuccessor ? { mode: "after", limit: requestedLimit, afterSequence: ackedFloor } : { mode: "latest", limit: requestedLimit },
      isSuccessor
        ? { mode: "join_catchup", requestedAfterSequence: ackedFloor, effectiveAfterSequence: ackedFloor }
        : { mode: "join_birth", requestedAfterSequence: 0, effectiveAfterSequence: 0 },
    );
    output.push(...batch);
    this.setCursor(session, message.channelId, isSuccessor ? ackedFloor : tail);
    return Object.assign(output, { observability: batch.observability });
  }

  async leave(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"leave_channel">): Promise<AgentInstanceServerMessage> {
    assertRunChannelBinding(session, message.channelId);
    if (this.active.get(session) === message.channelId) this.active.delete(session);
    return { type: "channel_left", requestId: message.requestId, channelId: message.channelId, agent: this.dependencies.serializeAgent(session) };
  }

  async replay(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"replay_channel_history">): Promise<AgentChannelReplayBatch> {
    if (this.active.get(session) !== message.channelId) {
      throw new Error("Agent Instance is not active in the requested channel");
    }
    assertRunChannelBinding(session, message.channelId);
    const requestedLimit = historyLimit(message.historyLimit, true);
    const { tail, ackedFloor, contentRevision } = await this.head(session, message.channelId);
    const storedCursor = this.getCursor(session, message.channelId);
    const clientAfter = message.afterSequence === undefined ? undefined : sequence(message.afterSequence, "afterSequence");
    if (clientAfter === undefined && storedCursor === undefined && ackedFloor === 0) return [];
    const effectiveAfter = Math.max(clientAfter ?? 0, storedCursor ?? 0, ackedFloor);
    const batch = await this.replayMessages(session, message.channelId, tail,
      { mode: "after", limit: requestedLimit === 0 ? DEFAULT_CATCHUP_LIMIT : requestedLimit, afterSequence: effectiveAfter },
      { mode: "afterSequence", requestedAfterSequence: clientAfter ?? storedCursor ?? ackedFloor, effectiveAfterSequence: effectiveAfter });
    const editCatchup = await this.replayEditedMessages(session, message.channelId, effectiveAfter, contentRevision, message, false);
    if (editCatchup.frames.length === 0 && !editCatchup.truncated) return batch;
    return withEditCatchupObservability([...batch, ...editCatchup.frames], batch.observability, editCatchup.truncated);
  }

  async history(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"get_channel_history">): Promise<AgentInstanceServerMessage> {
    assertRunChannelBinding(session, message.channelId);
    const page = await this.read(session, message.channelId, historyQuery(message));
    return { type: "channel_history", requestId: message.requestId, channelId: message.channelId, messages: [...page.messages] };
  }

  private async joinAfterReplay(
    output: AgentInstanceServerMessage[],
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"join_channel">,
    tail: number,
    contentRevision: number | undefined,
    plan: { mode: "afterSequence" | "join_catchup"; limit: number; requestedAfterSequence: number; effectiveAfterSequence: number; isFirstJoin: boolean },
  ): Promise<AgentChannelReplayBatch> {
    const batch = await this.replayMessages(session, message.channelId, tail,
      { mode: "after", limit: plan.limit, afterSequence: plan.effectiveAfterSequence },
      { mode: plan.mode, requestedAfterSequence: plan.requestedAfterSequence, effectiveAfterSequence: plan.effectiveAfterSequence });
    const editCatchup = await this.replayEditedMessages(session, message.channelId, plan.effectiveAfterSequence, contentRevision, message, plan.isFirstJoin);
    if (output[0]?.type === "channel_joined") {
      const pending = editCatchup.frames.length > 0 ? { pendingEditCatchupCount: editCatchup.frames.length } : {};
      if (editCatchup.truncated) {
        const { serverTime: _holdServerTime, ...joinedBase } = output[0];
        output[0] = { ...joinedBase, ...pending, ...(editCatchup.nextCursor ? { editCatchupCursor: editCatchup.nextCursor } : {}) };
      } else if (editCatchup.frames.length > 0) {
        output[0] = { ...output[0], ...pending };
      }
    }
    output.push(...batch, ...editCatchup.frames);
    return withEditCatchupObservability(output, batch.observability, editCatchup.truncated);
  }

  private async head(session: Readonly<AgentInstanceRuntimeSession>, channelId: string) {
    const page = await this.dependencies.read({ channelId, agentId: session.principal.agentId, limit: 1 });
    const tail = sequence(page.headSequence, "headSequence");
    return {
      tail,
      ackedFloor: Math.min(sequence(page.ackedSequence, "ackedSequence"), tail),
      ...(page.contentRevision !== undefined ? { contentRevision: page.contentRevision } : {}),
    };
  }

  private async replayEditedMessages(
    session: Readonly<AgentInstanceRuntimeSession>,
    channelId: string,
    effectiveAfter: number,
    headContentRevision: number | undefined,
    watermark: {
      afterContentRevision?: number;
      editedAfter?: string;
      snapshotFromSequence?: number;
      editedVersions?: Record<string, number>;
      editCatchupCursor?: { editedAt: string; sequence: number };
    },
    isFirstJoin: boolean,
  ): Promise<{
    frames: AgentInstanceServerMessage[];
    truncated: boolean;
    nextCursor?: { readonly editedAt: string; readonly sequence: number };
  }> {
    const empty = { frames: [], truncated: false };
    const readEditedSince = this.dependencies.readEditedSince;
    if (!readEditedSince || effectiveAfter <= 0) return empty;

    const initialCursor = parseEditCatchupCursor(watermark.editCatchupCursor);
    const allowRunFallback = isFirstJoin || initialCursor !== undefined;
    const runWatermark = !watermark.editedAfter && allowRunFallback ? session.run.initialJoinWatermark : undefined;
    const effectiveWatermark = runWatermark
      ? {
          afterContentRevision: watermark.afterContentRevision ?? runWatermark.contentRevision,
          editedAfter: runWatermark.snapshotAt,
          snapshotFromSequence: runWatermark.snapshotFromSequence,
          editedVersions: runWatermark.editedVersions,
        }
      : watermark;

    const clientAfterRevision = isNonNegativeSafeInt(effectiveWatermark.afterContentRevision)
      ? effectiveWatermark.afterContentRevision
      : undefined;
    if (!initialCursor && clientAfterRevision !== undefined && headContentRevision !== undefined && headContentRevision <= clientAfterRevision) {
      return empty;
    }

    const clientEditedAfterMs = typeof effectiveWatermark.editedAfter === "string" ? Date.parse(effectiveWatermark.editedAfter) : Number.NaN;
    const hasExplicitSnapshot = Number.isFinite(clientEditedAfterMs);
    const fallbackSince = !hasExplicitSnapshot && allowRunFallback && typeof session.run.initialJoinSince === "string"
      ? session.run.initialJoinSince
      : (!hasExplicitSnapshot && initialCursor ? initialCursor.editedAt : undefined);
    const exactSinceMs = hasExplicitSnapshot ? clientEditedAfterMs : fallbackSince ? Date.parse(fallbackSince) : Number.NaN;
    if (!Number.isFinite(exactSinceMs)) return empty;

    const snapshotFromSeq = hasExplicitSnapshot && isNonNegativeSafeInt(effectiveWatermark.snapshotFromSequence)
      ? effectiveWatermark.snapshotFromSequence
      : undefined;
    const editedVersions = hasExplicitSnapshot && effectiveWatermark.editedVersions &&
      typeof effectiveWatermark.editedVersions === "object" && !Array.isArray(effectiveWatermark.editedVersions)
      ? effectiveWatermark.editedVersions
      : undefined;
    const querySinceMs = hasExplicitSnapshot ? Math.max(0, exactSinceMs - EDIT_CATCHUP_CLOCK_SKEW_MS) : exactSinceMs;
    const querySinceIso = new Date(querySinceMs).toISOString();

    const entries: AgentChannelEditedMessageEntry[] = [];
    let cursor: { readonly editedAt: string; readonly sequence: number } | undefined = initialCursor;
    let truncated = false;
    for (let pageIndex = 0; pageIndex < MAX_EDITED_CATCHUP_PAGES; pageIndex += 1) {
      const pageResult = await readEditedSince(omitUndefined({
        channelId,
        agentId: session.principal.agentId,
        editedAfter: querySinceIso,
        maxSequence: effectiveAfter,
        limit: DEFAULT_EDITED_CATCHUP_LIMIT,
        snapshotFromSequence: snapshotFromSeq,
        editedVersions,
        afterEditedAt: cursor?.editedAt,
        afterSequence: cursor?.sequence,
      }));
      if (Array.isArray(pageResult)) { entries.push(...pageResult); break; }
      const page = pageResult as AgentChannelEditedPage;
      entries.push(...page.entries);
      if (!page.hasMore || !page.nextCursor) break;
      cursor = page.nextCursor;
      if (pageIndex === MAX_EDITED_CATCHUP_PAGES - 1) truncated = true;
    }
    if (entries.length === 0) return omitUndefined({ frames: [], truncated, nextCursor: truncated ? cursor : undefined });

    const recipient = agentDeliveryRecipient(session);
    const frames: AgentInstanceServerMessage[] = [];
    for (const entry of entries) {
      const current = channelMessage(entry.message);
      if (!current || !current.editedAt) continue;
      const editor = normalizeCatchupEditedBy(current.editedBy, current);
      const message = { ...current, editedAt: current.editedAt, ...(editor ? { editedBy: editor } : {}) };
      if (message.sequence !== undefined && message.sequence > effectiveAfter) continue;

      const currentVersion = isPositiveSafeInt(message.entityVersion) ? message.entityVersion : 1;
      const rawRecorded = editedVersions?.[message.messageId];
      const recordedVersion = isPositiveSafeInt(rawRecorded) ? rawRecorded : undefined;

      let seenVersion: number | undefined;
      if (snapshotFromSeq !== undefined && message.sequence !== undefined && message.sequence >= snapshotFromSeq) {
        seenVersion = recordedVersion ?? 1;
        if (currentVersion <= seenVersion) continue;
      } else if (recordedVersion !== undefined) {
        if (currentVersion <= recordedVersion) continue;
        seenVersion = recordedVersion;
      } else {
        const editedAtMs = Date.parse(message.editedAt);
        const useStrictCutoff = !hasExplicitSnapshot || snapshotFromSeq !== undefined;
        const cutoffMs = useStrictCutoff ? exactSinceMs : querySinceMs;
        if (!Number.isFinite(editedAtMs) || (useStrictCutoff ? editedAtMs <= cutoffMs : editedAtMs < cutoffMs)) continue;
      }

      if (crossChannelReplyRelay(message.metadata)?.replierInstanceId === session.run.instanceId) continue;
      const latestEditor = message.editedBy ?? message.from;
      const latestEditorAllowed = !isExcludedCatchupEditor(latestEditor, session);
      if (!latestEditorAllowed && entry.notifyingEdits === undefined) continue;

      const { intermediateUpdates, wakes } = resolveCatchupUpdatesAndWakes(
        entry, message, recipient, session, currentVersion, seenVersion, exactSinceMs, hasExplicitSnapshot, snapshotFromSeq,
      );
      if (!latestEditorAllowed && intermediateUpdates.length === 0 && wakes.length === 0) continue;

      for (const updateMessage of intermediateUpdates) {
        frames.push({ type: "channel_message_updated", channelId, message: updateMessage });
      }
      if (latestEditorAllowed) frames.push({ type: "channel_message_updated", channelId, message });
      for (const wake of wakes) {
        const wakeMessage: ChannelMessage = omitUndefined({
          ...message,
          ...(wake.version !== currentVersion && wake.body !== null
            ? { body: wake.body, entityVersion: wake.version, editedAt: wake.editedAt || message.editedAt, bodyHash: wake.bodyHash || message.bodyHash }
            : {}),
          editedBy: wake.editedBy ?? message.editedBy,
        });
        frames.push(omitUndefined({
          type: "channel_message_received" as const,
          message: wakeMessage,
          ackRequired: true as const,
          interruptRequested: true as const,
          wakeEntityVersion: wake.version !== currentVersion ? wake.version : undefined,
          steerAllowed: wake.steerAllowed ? (true as const) : undefined,
        }));
      }
    }
    const wakeFrames = frames.filter((frame) => frame.type === "channel_message_received");
    const documents = await loadDocumentWindows(
      this.readDocumentWindows, channelId, recipient.agentId, wakeFrames.map((frame) => frame.message.messageId),
    );
    for (const frame of wakeFrames) {
      frame.prompt = renderAgentTurnMessage(frame.message, { ...recipient, document: documents.get(frame.message.messageId) }, new Date().toISOString());
    }
    return omitUndefined({ frames, truncated, nextCursor: truncated ? cursor : undefined });
  }

  private async read(
    session: Readonly<AgentInstanceRuntimeSession>,
    channelId: string,
    query: Omit<AgentChannelHistoryRead, "channelId" | "agentId">,
  ): Promise<AgentChannelHistoryPage> {
    const limit = Math.min(query.limit, MAX_READ_MESSAGES);
    const page = await this.dependencies.read({ ...query, limit, channelId, agentId: session.principal.agentId });
    if (page.messages.length > limit) throw new Error("Channel history limit exceeded");
    let prior = -1;
    let priorPosition: { position: string; messageId: string } | undefined;
    for (const entry of page.messages) {
      if (entry?.channelId !== channelId) throw new Error("Channel history message is outside the channel");
      const current = sequence(entry.sequence, "message.sequence");
      if (query.order === "position") {
        const position = typeof entry.position === "string" && entry.position.length > 0 ? entry.position : defaultMessagePosition(current);
        const key = { position, messageId: entry.messageId };
        if (priorPosition && compareMessagePosition(key, priorPosition) <= 0) throw new Error("Channel history message ordering is invalid");
        priorPosition = key;
      } else {
        if (current <= prior) throw new Error("Channel history message ordering is invalid");
        prior = current;
      }
    }
    if (utf8ByteLength(JSON.stringify(page.messages)) > MAX_HISTORY_WINDOW_BYTES) {
      throw new Error("Channel history window exceeds its byte bound");
    }
    return page;
  }

  private async replayMessages(
    session: Readonly<AgentInstanceRuntimeSession>,
    channelId: string,
    tail: number,
    query: ReplayQuery,
    metric: { mode: AgentChannelReplayObservability["mode"]; requestedAfterSequence: number; effectiveAfterSequence: number },
  ): Promise<AgentChannelReplayBatch> {
    const page = await this.read(session, channelId, omitUndefined({ limit: query.limit, afterSequence: query.afterSequence }));
    const recipient = agentDeliveryRecipient(session);
    const frames = page.messages.flatMap((entry) => {
      if (entry.from.kind === "agent" &&
          (entry.from.identityId === session.principal.agentId ||
           (entry.from.userId === session.principal.ownerUserId && entry.from.agentName === session.principal.agentName))) return [];
      const message = channelMessage(entry);
      if (!message) return [];
      const relay = crossChannelReplyRelay(message.metadata);
      if (relay?.replierInstanceId === session.run.instanceId) return [];
      const answerIsAnothers = !!relay?.requesterInstanceId && relay.requesterInstanceId !== session.run.instanceId;
      const deliveryIntent = metric.mode === "join_birth" || answerIsAnothers
        ? ("context" as const)
        : agentChannelMessageDeliveryIntent(message, recipient);
      return [{
        type: "channel_history_replay" as const,
        message,
        prompt: "",
        ackRequired: true,
        ...(deliveryIntent === "context" ? { deliveryIntent } : {}),
        ...(metric.mode === "join_birth" ? {} : {
          interruptRequested: deliveryIntent !== "context" && agentChannelMessageRequestsInterrupt(message, recipient),
          ...(deliveryIntent !== "context" && agentChannelMessageMaySteer(message, recipient) ? { steerAllowed: true as const } : {}),
        }),
      }];
    });
    const documents = await loadDocumentWindows(
      this.readDocumentWindows,
      channelId,
      recipient.agentId,
      frames.filter((frame) => frame.deliveryIntent !== "context" && needsDocumentWindow(frame.message)).map((frame) => frame.message.messageId),
    );
    for (const frame of frames) {
      frame.prompt = renderAgentTurnMessage(frame.message, { ...recipient, document: documents.get(frame.message.messageId) }, new Date().toISOString());
    }
    const sequences = page.messages.map((entry) => entry.sequence).filter((v): v is number => Number.isSafeInteger(v));
    const readLimit = Math.min(query.limit, MAX_READ_MESSAGES);
    const seenThrough = query.mode === "after" && sequences.length >= readLimit && sequences.length > 0 ? Math.max(...sequences) : tail;
    if (seenThrough > 0) this.setCursor(session, channelId, seenThrough);
    const replayedSequence = frames.length
      ? Math.max(...frames.map((frame) => frame.message.sequence ?? 0))
      : metric.effectiveAfterSequence;
    const observability: AgentChannelReplayObservability = {
      mode: metric.mode,
      limit: query.limit,
      entryCount: frames.length,
      afterSequence: metric.requestedAfterSequence,
      cursorSequence: metric.effectiveAfterSequence,
      effectiveAfterSequence: metric.effectiveAfterSequence,
      replayedSequence,
      tailSequence: tail,
      truncated: frames.length >= query.limit && tail > replayedSequence,
    };
    return Object.assign(frames, { observability });
  }

  private setCursor(session: Readonly<AgentInstanceRuntimeSession>, channelId: string, value: number): void {
    let byChannel = this.cursors.get(session);
    if (!byChannel) this.cursors.set(session, byChannel = new Map());
    byChannel.set(channelId, value);
  }

  private getCursor(session: Readonly<AgentInstanceRuntimeSession>, channelId: string): number | undefined {
    return this.cursors.get(session)?.get(channelId);
  }
}

function assertRunChannelBinding(session: Readonly<AgentInstanceRuntimeSession>, channelId: string): void {
  if (channelId !== session.principal.channelId || channelId !== session.run.channelId) {
    throw new Error("Channel history is outside the run binding");
  }
}

function isOwnEditActor(editor: ChannelMessage["from"], session: Readonly<AgentInstanceRuntimeSession>): boolean {
  if (editor.kind !== "agent") return false;
  const instanceId = trimNonEmpty(editor.instanceId);
  if (instanceId) return instanceId === session.run.instanceId;
  const agentId = session.principal.agentId;
  return editor.identityId === agentId || editor.identityId === `agent:${agentId}` ||
    (editor.userId === session.principal.ownerUserId && editor.agentName === session.principal.agentName);
}

function validatedPositionBound(
  position: string,
  messageId: string | undefined,
  posField: string,
  msgField: string,
): { position: string; messageId?: string } {
  if (!isValidMessagePosition(position)) throw new Error(`${posField} is invalid`);
  if (messageId !== undefined && !trimNonEmpty(messageId)) throw new Error(`${msgField} is invalid`);
  return { position, ...(messageId ? { messageId: messageId.trim() } : {}) };
}

function historyQuery(message: Message<"get_channel_history">): Omit<AgentChannelHistoryRead, "channelId" | "agentId"> {
  const limit = historyLimit(message.limit ?? 50, false);
  const order = message.order ?? "sequence";
  if (order !== "sequence" && order !== "position") throw new Error("order must be sequence or position");
  const cursors = [message.before, message.beforeSequence, message.afterSequence, message.beforePosition, message.afterPosition];
  if (cursors.filter((v) => v !== undefined).length > 1) throw new Error("Channel history accepts only one cursor bound");
  if (order === "position") {
    if (message.before !== undefined || message.beforeSequence !== undefined || message.afterSequence !== undefined) {
      throw new Error("Position order requires position cursors");
    }
    if ((message.beforeMessageId !== undefined && message.beforePosition === undefined) ||
        (message.afterMessageId !== undefined && message.afterPosition === undefined)) {
      throw new Error("Position tie-breaker requires matching position cursor");
    }
    const before = message.beforePosition !== undefined
      ? validatedPositionBound(message.beforePosition, message.beforeMessageId, "beforePosition", "beforeMessageId") : undefined;
    const after = message.afterPosition !== undefined
      ? validatedPositionBound(message.afterPosition, message.afterMessageId, "afterPosition", "afterMessageId") : undefined;
    return omitUndefined({
      limit, order,
      beforePosition: before?.position, beforeMessageId: before?.messageId,
      afterPosition: after?.position, afterMessageId: after?.messageId,
    });
  }
  if (message.beforePosition !== undefined || message.afterPosition !== undefined ||
      message.beforeMessageId !== undefined || message.afterMessageId !== undefined) {
    throw new Error("Position cursors require order=position");
  }
  if (message.before !== undefined && !isValidIsoDate(message.before)) throw new Error("before is invalid");
  return omitUndefined({
    limit,
    afterSequence: message.afterSequence !== undefined ? sequence(message.afterSequence, "afterSequence") : undefined,
    beforeSequence: message.beforeSequence !== undefined ? sequence(message.beforeSequence, "beforeSequence") : undefined,
    before: message.before,
  });
}

function withEditCatchupObservability(
  frames: AgentInstanceServerMessage[],
  observability: AgentChannelReplayObservability | undefined,
  truncated: boolean,
): AgentChannelReplayBatch {
  return Object.assign(frames, { observability: observability && truncated ? { ...observability, truncated: true } : observability });
}

function matchesCatchupSender(
  editor: NonNullable<ChannelMessage["editedBy"]>,
  sender: ChannelMessage["from"] | undefined,
): boolean {
  if (!sender || sender.kind !== editor.kind) return false;
  if (editor.kind === "user") {
    return Boolean(editor.userId && (sender.userId === editor.userId || sender.identityId === `user:${editor.userId}`));
  }
  if (editor.kind === "agent") {
    if (editor.instanceId && sender.instanceId) return sender.instanceId === editor.instanceId;
    return Boolean(editor.identityId && (sender.identityId === editor.identityId || sender.identityId === `agent:${editor.identityId}`));
  }
  return false;
}

function normalizeCatchupEditedBy(
  raw: ChannelMessage["editedBy"] | null | undefined,
  message: ChannelMessage,
): ChannelMessage["editedBy"] | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const existingLabel = trimNonEmpty(raw.label);
  if (existingLabel && existingLabel !== raw.userId && existingLabel !== raw.identityId) return raw;
  const record = raw as unknown as Record<string, unknown>;
  const matched = matchesCatchupSender(raw, message.editedBy) ? message.editedBy
    : matchesCatchupSender(raw, message.from) ? message.from : undefined;
  const label = trimNonEmpty(record.name) ?? trimNonEmpty(raw.instanceLabel) ?? trimNonEmpty(raw.agentName) ??
    trimNonEmpty(matched?.label) ?? existingLabel ?? trimNonEmpty(raw.email) ?? trimNonEmpty(raw.instanceId) ??
    trimNonEmpty(raw.identityId) ?? trimNonEmpty(raw.userId) ?? raw.kind;
  return { ...raw, label };
}

function isExcludedCatchupEditor(
  editor: ChannelMessage["editedBy"] | null | undefined,
  session: Readonly<AgentInstanceRuntimeSession>,
): boolean {
  return Boolean(editor && (editor.kind === "app" || editor.kind === "system" || (editor.kind === "agent" && isOwnEditActor(editor, session))));
}

type ResolvedCatchupWake = {
  version: number;
  steerAllowed: boolean;
  body: string | null;
  bodyHash: string | null;
  editedAt: string | null;
  editedBy: ChannelMessage["editedBy"] | null;
};

function resolveCatchupUpdatesAndWakes(
  entry: AgentChannelEditedMessageEntry,
  message: ChannelMessage,
  recipient: { agentName: string; instanceId: string; agentId: string; channelInstanceId?: string },
  session: Readonly<AgentInstanceRuntimeSession>,
  currentVersion: number,
  seenVersion: number | undefined,
  exactSinceMs: number,
  hasExplicitSnapshot: boolean,
  snapshotFromSeq: number | undefined,
): { intermediateUpdates: ChannelMessage[]; wakes: ResolvedCatchupWake[] } {
  const intermediateUpdates: ChannelMessage[] = [];
  const wakes: ResolvedCatchupWake[] = [];
  if (entry.notifyingEdits !== undefined) {
    const useStrictCutoff = seenVersion === undefined && (!hasExplicitSnapshot || snapshotFromSeq !== undefined);
    const latestNotifying = entry.notifyingEdits[entry.notifyingEdits.length - 1];
    const latestNotifyingVersion = latestNotifying?.version ?? 0;
    const latestNotifyingBody = typeof latestNotifying?.body === "string" ? latestNotifying.body : message.body;
    const latestNotifyingMessage = latestNotifyingBody !== message.body ? { ...message, body: latestNotifyingBody } : message;

    for (const candidate of entry.notifyingEdits) {
      if (seenVersion !== undefined && candidate.version <= seenVersion) continue;
      if (useStrictCutoff) {
        const occurredMs = Date.parse(candidate.occurredAt);
        if (Number.isFinite(occurredMs) && occurredMs <= exactSinceMs) continue;
      }
      const normalizedEditor = normalizeCatchupEditedBy(candidate.editedBy, message);
      if (candidate.version < currentVersion && typeof candidate.body === "string" && !isExcludedCatchupEditor(normalizedEditor, session)) {
        intermediateUpdates.push(omitUndefined({
          ...message,
          body: candidate.body,
          entityVersion: candidate.version,
          editedAt: candidate.occurredAt || message.editedAt,
          bodyHash: candidate.bodyHash || message.bodyHash,
          editedBy: normalizedEditor ?? message.editedBy,
        }));
      }
      const candidateEditor = normalizedEditor ?? (candidate.version === currentVersion ? (message.editedBy ?? message.from) : null);
      if (isExcludedCatchupEditor(candidateEditor, session)) continue;
      const candidateBody = typeof candidate.body === "string" ? candidate.body : null;
      const candidateMessage: ChannelMessage = {
        ...message,
        ...(candidateBody !== null && candidateBody !== message.body ? { body: candidateBody } : {}),
        ...(candidateEditor ? { editedBy: candidateEditor } : {}),
      };
      if (!agentEditedMessageShouldWake(candidateMessage, recipient, candidate.mentionScope)) continue;
      if (candidate.version < latestNotifyingVersion &&
          typeof candidate.mentionScope === "string" &&
          hasExactInstanceMention(candidate.mentionScope) &&
          !agentEditedMessageShouldWake(latestNotifyingMessage, recipient, latestNotifyingBody)) {
        continue;
      }
      wakes.push({
        version: candidate.version,
        steerAllowed: agentEditedMessageMaySteer(candidateMessage, recipient, candidate.mentionScope),
        body: candidateBody,
        bodyHash: typeof candidate.bodyHash === "string" ? candidate.bodyHash : null,
        editedAt: typeof candidate.occurredAt === "string" && candidate.occurredAt ? candidate.occurredAt : null,
        editedBy: normalizedEditor,
      });
    }
    return { intermediateUpdates, wakes };
  }
  const wakeVersion = entry.notifyAgentsMaxVersion;
  if (wakeVersion !== null && (seenVersion === undefined || wakeVersion > seenVersion) &&
      agentEditedMessageShouldWake(message, recipient, entry.notifyMentionScope)) {
    wakes.push({
      version: wakeVersion,
      steerAllowed: agentEditedMessageMaySteer(message, recipient, entry.notifyMentionScope),
      body: null,
      bodyHash: null,
      editedAt: null,
      editedBy: null,
    });
  }
  return { intermediateUpdates, wakes };
}

function historyLimit(value: number, allowZero: boolean): number {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1) || value > MAX_HISTORY_MESSAGES) {
    throw new Error(`Channel history limit must be between ${allowZero ? 0 : 1} and ${MAX_HISTORY_MESSAGES}`);
  }
  return value;
}

function sequence(value: unknown, field: string): number {
  if (!isNonNegativeSafeInt(value)) throw new Error(`${field} is invalid`);
  return value;
}
