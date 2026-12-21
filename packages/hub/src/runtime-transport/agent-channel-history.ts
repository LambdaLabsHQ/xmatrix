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
  type ChannelMessage,
  type SerializedAgent,
  utf8ByteLength,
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
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import type { AgentChannelHistoryPort } from "./postgres-agent-instance-port";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<
  AgentInstanceClientMessage,
  { type: Type }
>;

const MAX_HISTORY_MESSAGES = 100;
/** One PostgreSQL history read returns at most this many messages. */
const MAX_READ_MESSAGES = 50;
/** historyLimit 0 still catches up after the stored cursor. */
const DEFAULT_CATCHUP_LIMIT = 50;
/** Max edited historical blocks fetched per page during join/reconnect catch-up. */
const DEFAULT_EDITED_CATCHUP_LIMIT = 50;
/** Upper bound on keyset pages drained during a single join/reconnect edit catch-up. */
const MAX_EDITED_CATCHUP_PAGES = 10;
/** Clock-skew margin applied when snapshot version filtering is exact. */
const EDIT_CATCHUP_CLOCK_SKEW_MS = 10_000;
const MAX_HISTORY_WINDOW_BYTES = 1024 * 1024;

/** Observability attached to join/replay outputs for channel_history_replayed. */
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

/** One bounded history read as the Agent, newest-bounded by exactly one cursor. */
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
  /** Ascending by sequence. */
  messages: readonly ChannelMessage[];
  /** The Channel's newest sequence, including facts that are not messages. */
  headSequence: number;
  /** This Agent's durable acknowledged sequence in the Channel. */
  ackedSequence: number;
  /** Monotonic Channel content revision when available from PostgreSQL. */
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

/**
 * An Agent Instance socket's view of Channel history. PostgreSQL is the only
 * source; this class owns the per-socket cursor, the durable ack floor, which
 * messages a replay hands over as work or as context, and the read bounds.
 */
export class AgentChannelHistory implements AgentChannelHistoryPort {
  private readonly active = new WeakMap<object, string>();
  /** Last joined or replayed sequence per Agent session and Channel. */
  private readonly cursors = new WeakMap<object, Map<string, number>>();
  /** Sessions whose initial-launch legacy edit fallback has already run. */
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
    const serverTime = new Date().toISOString();
    const output: AgentInstanceServerMessage[] = [{
      type: "channel_joined",
      requestId: message.requestId,
      channelId: message.channelId,
      agent: this.dependencies.serializeAgent(session),
      serverTime,
    }];
    const clientAfter = message.afterSequence === undefined
      ? undefined
      : sequence(message.afterSequence, "afterSequence");

    // The durable acknowledged sequence is the floor for every join shape. The
    // in-memory cursor below only lives as long as this socket, so without it a
    // new process — reconnect, reborn, live-update successor — would be served
    // the whole backlog it already acknowledged.
    const { tail, ackedFloor, contentRevision } = await this.head(session, message.channelId);
    const isFirstJoin = !this.consumedInitialJoin.has(session);
    this.consumedInitialJoin.add(session);

    // Explicit afterSequence + positive limit: load that history window.
    if (clientAfter !== undefined && requestedLimit > 0) {
      const storedCursor = Math.max(this.getCursor(session, message.channelId) ?? 0, ackedFloor);
      const effectiveAfter = Math.max(clientAfter, storedCursor);
      return this.joinAfterReplay(output, session, message, tail, contentRevision, {
        mode: "afterSequence",
        limit: requestedLimit,
        requestedAfterSequence: clientAfter,
        effectiveAfterSequence: effectiveAfter,
        isFirstJoin,
      });
    }

    // historyLimit 0 (reconnect zero-history): catch up after the stored cursor
    // without loading a large historical window.
    if (requestedLimit === 0) {
      const socketCursor = this.getCursor(session, message.channelId);
      // Nothing says this principal was ever owed anything here: no ack, no
      // socket cursor, no client read. "After 0" would be the channel's oldest
      // messages served as fresh tasks; a headless Instance reads the channel
      // into its own first prompt instead.
      if (clientAfter === undefined && socketCursor === undefined && ackedFloor === 0) {
        return output;
      }
      const storedCursor = Math.max(socketCursor ?? 0, ackedFloor);
      // The client's offer can only raise the floor, never rewind it: it is
      // what this process already holds — the history it read into its first
      // prompt, or what it acknowledged before a reconnect. Re-serving that as
      // catch-up turns hours-old `/kill all`, stops and summons into new work.
      const effectiveAfter = Math.max(Math.min(clientAfter ?? 0, tail), storedCursor);
      this.setCursor(session, message.channelId, effectiveAfter);
      return this.joinAfterReplay(output, session, message, tail, contentRevision, {
        mode: "join_catchup",
        limit: DEFAULT_CATCHUP_LIMIT,
        requestedAfterSequence: clientAfter ?? storedCursor,
        effectiveAfterSequence: effectiveAfter,
        isFirstJoin,
      });
    }

    // Join with a positive historyLimit for an agent that already acknowledged
    // part of this channel: it is a successor instance, not a newcomer, so it
    // only gets what it has not accepted yet.
    if (ackedFloor > 0) {
      const batch = await this.replayMessages(session, message.channelId, tail, {
        mode: "after",
        limit: requestedLimit,
        afterSequence: ackedFloor,
      }, {
        mode: "join_catchup",
        requestedAfterSequence: ackedFloor,
        effectiveAfterSequence: ackedFloor,
      });
      output.push(...batch);
      this.setCursor(session, message.channelId, ackedFloor);
      return Object.assign(output, { observability: batch.observability });
    }

    // Fresh join with positive historyLimit and no afterSequence: replay the latest
    // bounded window so the agent starts with the same channel context a Human UI
    // receives from focusChannel. For a thread this window includes its root.
    const batch = await this.replayMessages(session, message.channelId, tail, {
      mode: "latest",
      limit: requestedLimit,
    }, {
      mode: "join_birth",
      requestedAfterSequence: 0,
      effectiveAfterSequence: 0,
    });
    output.push(...batch);
    this.setCursor(session, message.channelId, tail);
    return Object.assign(output, { observability: batch.observability });
  }

  async leave(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"leave_channel">,
  ): Promise<AgentInstanceServerMessage> {
    assertRunChannelBinding(session, message.channelId);
    if (this.active.get(session) === message.channelId) this.active.delete(session);
    return {
      type: "channel_left",
      requestId: message.requestId,
      channelId: message.channelId,
      agent: this.dependencies.serializeAgent(session),
    };
  }

  async replay(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"replay_channel_history">,
  ): Promise<AgentChannelReplayBatch> {
    if (this.active.get(session) !== message.channelId) {
      throw new Error("Agent Instance is not active in the requested channel");
    }
    assertRunChannelBinding(session, message.channelId);
    const requestedLimit = historyLimit(message.historyLimit, true);
    // A missing afterSequence falls back to the stored join cursor, and a stale
    // client waterline cannot rewind below it. Acknowledged messages are never
    // replayed again, whichever cursor the reconnecting client offers.
    const { tail, ackedFloor, contentRevision } = await this.head(session, message.channelId);
    const storedCursor = this.getCursor(session, message.channelId);
    const clientAfter = message.afterSequence === undefined
      ? undefined
      : sequence(message.afterSequence, "afterSequence");
    if (clientAfter === undefined && storedCursor === undefined && ackedFloor === 0) return [];
    const effectiveAfter = Math.max(clientAfter ?? 0, storedCursor ?? 0, ackedFloor);
    // historyLimit 0 still catches up after the cursor.
    const catchUpLimit = requestedLimit === 0 ? DEFAULT_CATCHUP_LIMIT : requestedLimit;
    const batch = await this.replayMessages(session, message.channelId, tail, {
      mode: "after",
      limit: catchUpLimit,
      afterSequence: effectiveAfter,
    }, {
      mode: "afterSequence",
      requestedAfterSequence: clientAfter ?? storedCursor ?? ackedFloor,
      effectiveAfterSequence: effectiveAfter,
    });
    const editCatchup = await this.replayEditedMessages(
      session, message.channelId, effectiveAfter, contentRevision, message, false,
    );
    if (editCatchup.frames.length === 0 && !editCatchup.truncated) return batch;
    const observability = batch.observability && editCatchup.truncated
      ? { ...batch.observability, truncated: true }
      : batch.observability;
    return Object.assign([...batch, ...editCatchup.frames], { observability });
  }

  async history(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"get_channel_history">,
  ): Promise<AgentInstanceServerMessage> {
    assertRunChannelBinding(session, message.channelId);
    const query = historyQuery(message);
    const page = await this.read(session, message.channelId, query);
    return {
      type: "channel_history",
      requestId: message.requestId,
      channelId: message.channelId,
      messages: [...page.messages],
    };
  }

  private async joinAfterReplay(
    output: AgentInstanceServerMessage[],
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"join_channel">,
    tail: number,
    contentRevision: number | undefined,
    plan: {
      mode: "afterSequence" | "join_catchup";
      limit: number;
      requestedAfterSequence: number;
      effectiveAfterSequence: number;
      isFirstJoin: boolean;
    },
  ): Promise<AgentChannelReplayBatch> {
    const batch = await this.replayMessages(session, message.channelId, tail, {
      mode: "after",
      limit: plan.limit,
      afterSequence: plan.effectiveAfterSequence,
    }, {
      mode: plan.mode,
      requestedAfterSequence: plan.requestedAfterSequence,
      effectiveAfterSequence: plan.effectiveAfterSequence,
    });
    const editCatchup = await this.replayEditedMessages(
      session,
      message.channelId,
      plan.effectiveAfterSequence,
      contentRevision,
      message,
      plan.isFirstJoin,
    );
    if (output[0]?.type === "channel_joined") {
      if (editCatchup.truncated) {
        const { serverTime: _holdServerTime, ...joinedWithoutServerTime } = output[0];
        output[0] = {
          ...joinedWithoutServerTime,
          ...(editCatchup.frames.length > 0 ? { pendingEditCatchupCount: editCatchup.frames.length } : {}),
          ...(editCatchup.nextCursor ? { editCatchupCursor: editCatchup.nextCursor } : {}),
        };
      } else if (editCatchup.frames.length > 0) {
        output[0] = { ...output[0], pendingEditCatchupCount: editCatchup.frames.length };
      }
    }
    output.push(...batch, ...editCatchup.frames);
    const observability = batch.observability && editCatchup.truncated
      ? { ...batch.observability, truncated: true }
      : batch.observability;
    return Object.assign(output, { observability });
  }

  /** The Channel head and this Agent's ack floor, from a one-message read. */
  private async head(
    session: Readonly<AgentInstanceRuntimeSession>,
    channelId: string,
  ): Promise<{ tail: number; ackedFloor: number; contentRevision?: number }> {
    const page = await this.dependencies.read({ channelId, agentId: session.principal.agentId, limit: 1 });
    const tail = sequence(page.headSequence, "headSequence");
    return {
      tail,
      ackedFloor: Math.min(sequence(page.ackedSequence, "ackedSequence"), tail),
      ...(page.contentRevision !== undefined ? { contentRevision: page.contentRevision } : {}),
    };
  }

  /**
   * Catch up blocks at or below `effectiveAfter` that were edited in place
   * between the Run's launch-context snapshot (or last reconnect observation)
   * and this `join_channel` / `replay_channel_history`.
   *
   * Zero-cost fast path: when the client provides `afterContentRevision` and
   * PostgreSQL's `contentRevision` has not advanced, no extra query runs.
   */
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

    const initialCursor = parseValidEditCatchupCursor(watermark.editCatchupCursor);
    const allowRunFallback = isFirstJoin || initialCursor !== undefined;
    const runWatermark = !watermark.editedAfter && allowRunFallback
      ? session.run.initialJoinWatermark
      : undefined;
    const effectiveWatermark = runWatermark
      ? {
          afterContentRevision: watermark.afterContentRevision ?? runWatermark.contentRevision,
          editedAfter: runWatermark.snapshotAt,
          snapshotFromSequence: runWatermark.snapshotFromSequence,
          editedVersions: runWatermark.editedVersions,
        }
      : watermark;

    const clientAfterRevision = typeof effectiveWatermark.afterContentRevision === "number" &&
      Number.isSafeInteger(effectiveWatermark.afterContentRevision) && effectiveWatermark.afterContentRevision >= 0
      ? effectiveWatermark.afterContentRevision
      : undefined;
    if (!initialCursor &&
        clientAfterRevision !== undefined &&
        headContentRevision !== undefined &&
        headContentRevision <= clientAfterRevision) {
      return empty;
    }

    const clientEditedAfterMs = typeof effectiveWatermark.editedAfter === "string"
      ? Date.parse(effectiveWatermark.editedAfter)
      : Number.NaN;
    const hasExplicitSnapshot = Number.isFinite(clientEditedAfterMs);
    const fallbackSince = !hasExplicitSnapshot && allowRunFallback && typeof session.run.initialJoinSince === "string"
      ? session.run.initialJoinSince
      : (!hasExplicitSnapshot && initialCursor ? initialCursor.editedAt : undefined);
    const exactSinceMs = hasExplicitSnapshot
      ? clientEditedAfterMs
      : fallbackSince
        ? Date.parse(fallbackSince)
        : Number.NaN;
    if (!Number.isFinite(exactSinceMs)) return empty;

    const snapshotFromSeq = hasExplicitSnapshot &&
      typeof effectiveWatermark.snapshotFromSequence === "number" &&
      Number.isSafeInteger(effectiveWatermark.snapshotFromSequence) &&
      effectiveWatermark.snapshotFromSequence >= 0
      ? effectiveWatermark.snapshotFromSequence
      : undefined;
    const editedVersions = hasExplicitSnapshot &&
      effectiveWatermark.editedVersions &&
      typeof effectiveWatermark.editedVersions === "object" &&
      !Array.isArray(effectiveWatermark.editedVersions)
      ? effectiveWatermark.editedVersions
      : undefined;

    const querySinceMs = hasExplicitSnapshot
      ? Math.max(0, exactSinceMs - EDIT_CATCHUP_CLOCK_SKEW_MS)
      : exactSinceMs;
    const querySinceIso = new Date(querySinceMs).toISOString();

    const entries: AgentChannelEditedMessageEntry[] = [];
    let cursor: { readonly editedAt: string; readonly sequence: number } | undefined = initialCursor;
    let truncated = false;
    for (let pageIndex = 0; pageIndex < MAX_EDITED_CATCHUP_PAGES; pageIndex += 1) {
      const pageResult = await readEditedSince({
        channelId,
        agentId: session.principal.agentId,
        editedAfter: querySinceIso,
        maxSequence: effectiveAfter,
        limit: DEFAULT_EDITED_CATCHUP_LIMIT,
        ...(snapshotFromSeq !== undefined ? { snapshotFromSequence: snapshotFromSeq } : {}),
        ...(editedVersions !== undefined ? { editedVersions } : {}),
        ...(cursor ? { afterEditedAt: cursor.editedAt, afterSequence: cursor.sequence } : {}),
      });
      if (Array.isArray(pageResult)) {
        entries.push(...pageResult);
        break;
      }
      const page = pageResult as AgentChannelEditedPage;
      entries.push(...page.entries);
      if (!page.hasMore || !page.nextCursor) break;
      cursor = page.nextCursor;
      if (pageIndex === MAX_EDITED_CATCHUP_PAGES - 1) {
        truncated = true;
      }
    }
    if (entries.length === 0) {
      return { frames: [], truncated, ...(truncated && cursor ? { nextCursor: cursor } : {}) };
    }

    const recipient = {
      agentName: session.principal.agentName,
      instanceId: session.run.instanceId,
      agentId: session.principal.agentId,
      channelInstanceId: session.run.channelInstanceId,
    };
    const frames: AgentInstanceServerMessage[] = [];
    for (const entry of entries) {
      const current = channelMessage(entry.message);
      if (!current || !current.editedAt) continue;
      const editor = normalizeCatchupEditedBy(current.editedBy, current);
      const message = { ...current, editedAt: current.editedAt, ...(editor ? { editedBy: editor } : {}) };
      if (message.sequence !== undefined && message.sequence > effectiveAfter) continue;

      const currentVersion = typeof message.entityVersion === "number" &&
        Number.isSafeInteger(message.entityVersion) && message.entityVersion >= 1
        ? message.entityVersion
        : 1;
      const recordedVersion = editedVersions &&
        typeof editedVersions[message.messageId] === "number" &&
        Number.isSafeInteger(editedVersions[message.messageId]) &&
        editedVersions[message.messageId]! >= 1
        ? editedVersions[message.messageId]!
        : undefined;

      let seenVersion: number | undefined;
      if (snapshotFromSeq !== undefined && message.sequence !== undefined && message.sequence >= snapshotFromSeq) {
        seenVersion = recordedVersion ?? 1;
        if (currentVersion <= seenVersion) continue;
      } else if (recordedVersion !== undefined) {
        if (currentVersion <= recordedVersion) continue;
        seenVersion = recordedVersion;
      } else {
        const editedAtMs = Date.parse(message.editedAt);
        // When a launch snapshot exists (`snapshotFromSeq !== undefined`) and this block sits below
        // `snapshotFromSeq` without an entry in `editedVersions`, require strictly post-snapshot
        // `editedAtMs > exactSinceMs` so an already-shown older block never re-wakes.
        const useStrictCutoff = !hasExplicitSnapshot || snapshotFromSeq !== undefined;
        const cutoffMs = useStrictCutoff ? exactSinceMs : querySinceMs;
        if (!Number.isFinite(editedAtMs) || (useStrictCutoff ? editedAtMs <= cutoffMs : editedAtMs < cutoffMs)) continue;
      }

      const relay = crossChannelReplyRelay(message.metadata);
      if (relay?.replierInstanceId === session.run.instanceId) continue;

      const latestEditor = message.editedBy ?? message.from;
      const latestEditorAllowed =
        latestEditor.kind !== "app" &&
        latestEditor.kind !== "system" &&
        !(latestEditor.kind === "agent" && isOwnEditActor(latestEditor, session));
      if (!latestEditorAllowed && entry.notifyingEdits === undefined) continue;

      const resolvedWakes = resolveCatchupEditWakes(
        entry,
        message,
        recipient,
        session,
        currentVersion,
        seenVersion,
        exactSinceMs,
        hasExplicitSnapshot,
        snapshotFromSeq,
      );
      const intermediateUpdates = collectCatchupIntermediateUpdates(
        entry,
        message,
        session,
        currentVersion,
        seenVersion,
        exactSinceMs,
        hasExplicitSnapshot,
        snapshotFromSeq,
      );
      if (!latestEditorAllowed && intermediateUpdates.length === 0 && resolvedWakes.length === 0) continue;

      for (const updateMessage of intermediateUpdates) {
        frames.push({ type: "channel_message_updated", channelId, message: updateMessage });
      }
      if (latestEditorAllowed) {
        frames.push({ type: "channel_message_updated", channelId, message });
      }
      for (const resolvedWake of resolvedWakes) {
        const wakeMessage: ChannelMessage = {
          ...message,
          ...(resolvedWake.version !== currentVersion && resolvedWake.body !== null
            ? {
                body: resolvedWake.body,
                entityVersion: resolvedWake.version,
                ...(resolvedWake.editedAt ? { editedAt: resolvedWake.editedAt } : {}),
                ...(resolvedWake.bodyHash ? { bodyHash: resolvedWake.bodyHash } : {}),
              }
            : {}),
          ...(resolvedWake.editedBy ? { editedBy: resolvedWake.editedBy } : {}),
        };
        frames.push({
          type: "channel_message_received",
          message: wakeMessage,
          ackRequired: true,
          interruptRequested: true,
          ...(resolvedWake.version !== currentVersion ? { wakeEntityVersion: resolvedWake.version } : {}),
          ...(resolvedWake.steerAllowed ? { steerAllowed: true as const } : {}),
        });
      }
    }
    const wakes = frames.filter(frame => frame.type === "channel_message_received");
    const documents = await loadDocumentWindows(this.readDocumentWindows, channelId, recipient.agentId,
      wakes.map(frame => frame.message.messageId));
    for (const frame of wakes) {
      frame.prompt = renderAgentTurnMessage(frame.message,
        { ...recipient, document: documents.get(frame.message.messageId) }, new Date().toISOString());
    }
    return { frames, truncated, ...(truncated && cursor ? { nextCursor: cursor } : {}) };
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
        const position = typeof entry.position === "string" && entry.position.length > 0
          ? entry.position : defaultMessagePosition(current);
        const key = { position, messageId: entry.messageId };
        if (priorPosition && compareMessagePosition(key, priorPosition) <= 0) {
          throw new Error("Channel history message ordering is invalid");
        }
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
    metric: {
      mode: AgentChannelReplayObservability["mode"];
      requestedAfterSequence: number;
      effectiveAfterSequence: number;
    },
  ): Promise<AgentChannelReplayBatch> {
    const page = await this.read(session, channelId, {
      limit: query.limit,
      ...(query.afterSequence !== undefined ? { afterSequence: query.afterSequence } : {}),
    });
    const recipient = {
      agentName: session.principal.agentName,
      instanceId: session.run.instanceId,
      agentId: session.principal.agentId,
      channelInstanceId: session.run.channelInstanceId,
    };
    const frames = page.messages.flatMap((entry) => {
      if (entry.from.kind === "agent" &&
          (entry.from.identityId === session.principal.agentId ||
           (entry.from.userId === session.principal.ownerUserId &&
            entry.from.agentName === session.principal.agentName))) return [];
      // Same builder as live delivery, and the message travels nested: a replay
      // cannot describe a different message than the live frame for the same id.
      const message = channelMessage(entry);
      if (!message) return [];
      // This Instance's own reply relayed back from a cross-Channel link.
      const relay = crossChannelReplyRelay(message.metadata);
      if (relay?.replierInstanceId === session.run.instanceId) return [];
      // A relayed answer to another Instance's request is context here.
      const answerIsAnothers = !!relay?.requesterInstanceId &&
        relay.requesterInstanceId !== session.run.instanceId;
      // A join window is orientation, not a backlog of work: the reader is a
      // newcomer to this channel and nothing here was ever addressed to it as
      // work. Catch-up is the opposite — it is exactly the work the cursor
      // says this principal never received. A system fact is context in either.
      // Catch-up classifies exactly as live delivery does: a stop, `/kill all`,
      // handoff or reborn was carried out by the Hub when it was committed, so
      // replaying it as work hands a stale control command to the runtime.
      const deliveryIntent = metric.mode === "join_birth" || answerIsAnothers
        ? "context" as const
        : agentChannelMessageDeliveryIntent(message, recipient);
      // Whether catch-up cancels the running turn is Hub's to say, exactly as
      // for live delivery: the same message must not steer differently
      // because a reconnect, not live fanout, carried it.
      return [{
        type: "channel_history_replay" as const,
        message,
        prompt: "",
        ackRequired: true,
        ...(deliveryIntent === "context" ? { deliveryIntent } : {}),
        ...(metric.mode === "join_birth" ? {} : {
          interruptRequested: deliveryIntent !== "context" && agentChannelMessageRequestsInterrupt(message, recipient),
          ...(deliveryIntent !== "context" && agentChannelMessageMaySteer(message, recipient)
            ? { steerAllowed: true as const }
            : {}),
        }),
      }];
    });
    const documents = await loadDocumentWindows(this.readDocumentWindows, channelId, recipient.agentId,
      frames.filter(frame => frame.deliveryIntent !== "context" && needsDocumentWindow(frame.message))
        .map(frame => frame.message.messageId));
    for (const frame of frames) {
      frame.prompt = renderAgentTurnMessage(frame.message,
        { ...recipient, document: documents.get(frame.message.messageId) }, new Date().toISOString());
    }
    const sequences = page.messages
      .map((entry) => entry.sequence)
      .filter((value): value is number => Number.isSafeInteger(value));
    // A full page stops at its newest message; anything shorter read through to
    // the head. Timeline sequences include facts that are not messages, so the
    // head, not the last message, is how far a short page saw.
    const readLimit = Math.min(query.limit, MAX_READ_MESSAGES);
    const seenThrough = query.mode === "after" && sequences.length >= readLimit && sequences.length > 0
      ? Math.max(...sequences)
      : tail;
    if (seenThrough > 0) this.setCursor(session, channelId, seenThrough);
    const replayedSequence = frames.length
      ? Math.max(...frames.map((frame) => frame.message.sequence ?? 0))
      : metric.effectiveAfterSequence;
    // Truncated when the window filled its limit and the channel head is still ahead.
    const truncated = frames.length >= query.limit && tail > replayedSequence;
    const observability: AgentChannelReplayObservability = {
      mode: metric.mode,
      limit: query.limit,
      entryCount: frames.length,
      afterSequence: metric.requestedAfterSequence,
      // The effective waterline used for the read; it may be clamped above a
      // stale client afterSequence.
      cursorSequence: metric.effectiveAfterSequence,
      effectiveAfterSequence: metric.effectiveAfterSequence,
      replayedSequence,
      tailSequence: tail,
      truncated,
    };
    return Object.assign(frames, { observability });
  }

  private setCursor(session: Readonly<AgentInstanceRuntimeSession>, channelId: string, value: number): void {
    let byChannel = this.cursors.get(session);
    if (!byChannel) {
      byChannel = new Map();
      this.cursors.set(session, byChannel);
    }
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

function isOwnEditActor(
  editor: ChannelMessage["from"],
  session: Readonly<AgentInstanceRuntimeSession>,
): boolean {
  if (editor.kind !== "agent") return false;
  const instanceId = typeof editor.instanceId === "string" ? editor.instanceId.trim() : "";
  if (instanceId) {
    return instanceId === session.run.instanceId;
  }
  const agentId = session.principal.agentId;
  return editor.identityId === agentId ||
    editor.identityId === `agent:${agentId}` ||
    (editor.userId === session.principal.ownerUserId && editor.agentName === session.principal.agentName);
}

function historyQuery(message: Message<"get_channel_history">): Omit<AgentChannelHistoryRead, "channelId" | "agentId"> {
  const limit = historyLimit(message.limit ?? 50, false);
  const order = message.order ?? "sequence";
  if (order !== "sequence" && order !== "position") {
    throw new Error("order must be sequence or position");
  }
  const selected = [
    message.before !== undefined,
    message.beforeSequence !== undefined,
    message.afterSequence !== undefined,
    message.beforePosition !== undefined,
    message.afterPosition !== undefined,
  ].filter(Boolean).length;
  if (selected > 1) throw new Error("Channel history accepts only one cursor bound");
  if (order === "position") {
    if (message.before !== undefined || message.beforeSequence !== undefined || message.afterSequence !== undefined) {
      throw new Error("Position order requires position cursors");
    }
    if ((message.beforeMessageId !== undefined && message.beforePosition === undefined) ||
        (message.afterMessageId !== undefined && message.afterPosition === undefined)) {
      throw new Error("Position tie-breaker requires matching position cursor");
    }
    if (message.beforePosition !== undefined) {
      if (!isValidMessagePosition(message.beforePosition)) throw new Error("beforePosition is invalid");
      if (message.beforeMessageId !== undefined && (typeof message.beforeMessageId !== "string" || !message.beforeMessageId.trim())) {
        throw new Error("beforeMessageId is invalid");
      }
      return {
        limit,
        order,
        beforePosition: message.beforePosition,
        ...(message.beforeMessageId ? { beforeMessageId: message.beforeMessageId.trim() } : {}),
      };
    }
    if (message.afterPosition !== undefined) {
      if (!isValidMessagePosition(message.afterPosition)) throw new Error("afterPosition is invalid");
      if (message.afterMessageId !== undefined && (typeof message.afterMessageId !== "string" || !message.afterMessageId.trim())) {
        throw new Error("afterMessageId is invalid");
      }
      return {
        limit,
        order,
        afterPosition: message.afterPosition,
        ...(message.afterMessageId ? { afterMessageId: message.afterMessageId.trim() } : {}),
      };
    }
    return { limit, order };
  }
  if (message.beforePosition !== undefined || message.afterPosition !== undefined ||
      message.beforeMessageId !== undefined || message.afterMessageId !== undefined) {
    throw new Error("Position cursors require order=position");
  }
  if (message.afterSequence !== undefined) {
    return { limit, afterSequence: sequence(message.afterSequence, "afterSequence") };
  }
  if (message.beforeSequence !== undefined) {
    return { limit, beforeSequence: sequence(message.beforeSequence, "beforeSequence") };
  }
  if (message.before !== undefined) {
    if (!Number.isFinite(Date.parse(message.before))) throw new Error("before is invalid");
    return { limit, before: message.before };
  }
  return { limit };
}

function parseValidEditCatchupCursor(
  value: { editedAt: string; sequence: number } | undefined,
): { readonly editedAt: string; readonly sequence: number } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const editedMs = typeof value.editedAt === "string" ? Date.parse(value.editedAt) : Number.NaN;
  if (!Number.isFinite(editedMs) || typeof value.sequence !== "number" ||
      !Number.isSafeInteger(value.sequence) || value.sequence < 0) {
    return undefined;
  }
  return { editedAt: new Date(editedMs).toISOString(), sequence: value.sequence };
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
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
  const existingLabel = nonEmptyString(raw.label);
  const isRawIdFallback = Boolean(existingLabel && (existingLabel === raw.userId || existingLabel === raw.identityId));
  if (existingLabel && !isRawIdFallback) return raw;
  const record = raw as unknown as Record<string, unknown>;
  const matched = matchesCatchupSender(raw, message.editedBy)
    ? message.editedBy
    : matchesCatchupSender(raw, message.from)
      ? message.from
      : undefined;
  const label =
    nonEmptyString(record.name) ??
    nonEmptyString(raw.instanceLabel) ??
    nonEmptyString(raw.agentName) ??
    nonEmptyString(matched?.label) ??
    existingLabel ??
    nonEmptyString(raw.email) ??
    nonEmptyString(raw.instanceId) ??
    nonEmptyString(raw.identityId) ??
    nonEmptyString(raw.userId) ??
    raw.kind;
  return { ...raw, label };
}

function isExcludedCatchupEditor(
  editor: ChannelMessage["editedBy"] | null | undefined,
  session: Readonly<AgentInstanceRuntimeSession>,
): boolean {
  if (!editor) return false;
  return editor.kind === "app" || editor.kind === "system" || (editor.kind === "agent" && isOwnEditActor(editor, session));
}

function isUnseenCatchupCandidate(
  candidate: AgentChannelEditedMessageNotifyVersion,
  seenVersion: number | undefined,
  exactSinceMs: number,
  useStrictOccurredCutoff: boolean,
): boolean {
  if (seenVersion !== undefined && candidate.version <= seenVersion) return false;
  if (useStrictOccurredCutoff) {
    const occurredMs = Date.parse(candidate.occurredAt);
    if (Number.isFinite(occurredMs) && occurredMs <= exactSinceMs) return false;
  }
  return true;
}

function collectCatchupIntermediateUpdates(
  entry: AgentChannelEditedMessageEntry,
  message: ChannelMessage,
  session: Readonly<AgentInstanceRuntimeSession>,
  currentVersion: number,
  seenVersion: number | undefined,
  exactSinceMs: number,
  hasExplicitSnapshot: boolean,
  snapshotFromSeq: number | undefined,
): ChannelMessage[] {
  if (entry.notifyingEdits === undefined) return [];
  const useStrictOccurredCutoff = seenVersion === undefined && (!hasExplicitSnapshot || snapshotFromSeq !== undefined);
  const updates: ChannelMessage[] = [];
  for (const candidate of entry.notifyingEdits) {
    if (candidate.version >= currentVersion) continue;
    if (!isUnseenCatchupCandidate(candidate, seenVersion, exactSinceMs, useStrictOccurredCutoff)) continue;
    if (typeof candidate.body !== "string") continue;
    const candidateEditor = normalizeCatchupEditedBy(candidate.editedBy, message);
    if (isExcludedCatchupEditor(candidateEditor, session)) continue;
    updates.push({
      ...message,
      body: candidate.body,
      entityVersion: candidate.version,
      ...(candidate.occurredAt ? { editedAt: candidate.occurredAt } : {}),
      ...(candidate.bodyHash ? { bodyHash: candidate.bodyHash } : {}),
      ...(candidateEditor ? { editedBy: candidateEditor } : {}),
    });
  }
  return updates;
}

function resolveCatchupEditWakes(
  entry: AgentChannelEditedMessageEntry,
  message: ChannelMessage,
  recipient: {
    agentName: string;
    instanceId: string;
    agentId: string;
    channelInstanceId?: string;
  },
  session: Readonly<AgentInstanceRuntimeSession>,
  currentVersion: number,
  seenVersion: number | undefined,
  exactSinceMs: number,
  hasExplicitSnapshot: boolean,
  snapshotFromSeq: number | undefined,
): Array<{
  version: number;
  steerAllowed: boolean;
  body: string | null;
  bodyHash: string | null;
  editedAt: string | null;
  editedBy: ChannelMessage["editedBy"] | null;
}> {
  if (entry.notifyingEdits !== undefined) {
    const useStrictOccurredCutoff = seenVersion === undefined && (!hasExplicitSnapshot || snapshotFromSeq !== undefined);
    const latestNotifying = entry.notifyingEdits[entry.notifyingEdits.length - 1];
    const latestNotifyingVersion = latestNotifying?.version ?? 0;
    const latestNotifyingBody = typeof latestNotifying?.body === "string" ? latestNotifying.body : message.body;
    const latestNotifyingMessage = latestNotifyingBody !== message.body
      ? { ...message, body: latestNotifyingBody }
      : message;
    const wakes: Array<{
      version: number;
      steerAllowed: boolean;
      body: string | null;
      bodyHash: string | null;
      editedAt: string | null;
      editedBy: ChannelMessage["editedBy"] | null;
    }> = [];
    for (const candidate of entry.notifyingEdits) {
      if (!isUnseenCatchupCandidate(candidate, seenVersion, exactSinceMs, useStrictOccurredCutoff)) continue;
      const normalizedEditor = normalizeCatchupEditedBy(candidate.editedBy, message);
      const candidateEditor =
        normalizedEditor ?? (candidate.version === currentVersion ? (message.editedBy ?? message.from) : null);
      if (isExcludedCatchupEditor(candidateEditor, session)) continue;
      const candidateBody = typeof candidate.body === "string" ? candidate.body : null;
      const candidateMessage: ChannelMessage = {
        ...message,
        ...(candidateBody !== null && candidateBody !== message.body ? { body: candidateBody } : {}),
        ...(candidateEditor ? { editedBy: candidateEditor } : {}),
      };
      if (!agentEditedMessageShouldWake(candidateMessage, recipient, candidate.mentionScope)) continue;
      // Only cancel an earlier DIRECTED `@name:N` assignment when a later notifying edit
      // replaces that mention in the body; an earlier plain/broadcast edit already owed to
      // peers is never erased by a subsequent directed edit.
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
    return wakes;
  }
  const wakeVersion = entry.notifyAgentsMaxVersion;
  if (wakeVersion === null) return [];
  if (seenVersion !== undefined && wakeVersion <= seenVersion) return [];
  if (!agentEditedMessageShouldWake(message, recipient, entry.notifyMentionScope)) return [];
  return [{
    version: wakeVersion,
    steerAllowed: agentEditedMessageMaySteer(message, recipient, entry.notifyMentionScope),
    body: null,
    bodyHash: null,
    editedAt: null,
    editedBy: null,
  }];
}

function historyLimit(value: number, allowZero: boolean): number {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1) || value > MAX_HISTORY_MESSAGES) {
    throw new Error(`Channel history limit must be between ${allowZero ? 0 : 1} and ${MAX_HISTORY_MESSAGES}`);
  }
  return value;
}

function sequence(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || Number(value) < 0) throw new Error(`${field} is invalid`);
  return Number(value);
}
