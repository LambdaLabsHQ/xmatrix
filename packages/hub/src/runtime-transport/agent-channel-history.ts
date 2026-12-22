import {
  agentHistoryBuildQueryJson,
  agentHistoryIsExcludedEditorJson,
  agentHistoryIsUnseenCandidate,
  agentHistoryNormalizeEditedByJson,
  agentHistoryPatchJoinedFrameJson,
  agentHistoryPlanEditCatchupInitJson,
  agentHistoryPlanEditEntryGateJson,
  agentHistoryPlanJoinJson,
  agentHistoryPlanReplayJson,
  agentHistoryPlanReplayMetricsJson,
  agentHistoryValidateBinding,
  agentHistoryValidateLimit,
  agentHistoryValidatePageJson,
  agentHistoryValidateSequence,
} from "#mbt/runtime_and_do_core";
import type { AgentInstanceClientMessage, AgentInstanceServerMessage } from "@xmatrix/protocol/connections/agent-instance";
import { loadDocumentWindows, needsDocumentWindow, renderAgentTurnMessage, type ReadDocumentWindows } from "../agent-turn-message";
import {
  compareMessagePosition, crossChannelReplyRelay, defaultMessagePosition, isValidMessagePosition,
  utf8ByteLength, type ChannelMessage, type SerializedAgent,
} from "@xmatrix/protocol";
import {
  agentChannelMessageDeliveryIntent, agentChannelMessageMaySteer, agentChannelMessageRequestsInterrupt,
  agentEditedMessageMaySteer, agentEditedMessageShouldWake, channelMessage, hasExactInstanceMention,
} from "./channel-message-frame";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import type { AgentChannelHistoryPort } from "./postgres-agent-instance-port";
import { shieldJson, unshieldValue } from "../mbt-json";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<AgentInstanceClientMessage, { type: Type }>;

const MAX_READ_MESSAGES = 50;
const DEFAULT_EDITED_CATCHUP_LIMIT = 50;
const MAX_EDITED_CATCHUP_PAGES = 10;

export type AgentChannelReplayObservability = {
  mode: "join_catchup" | "afterSequence" | "join_birth";
  limit: number; entryCount: number; afterSequence: number; cursorSequence: number;
  effectiveAfterSequence: number; replayedSequence: number; tailSequence: number; truncated: boolean;
};

export type AgentChannelReplayBatch = readonly AgentInstanceServerMessage[] & { readonly observability?: AgentChannelReplayObservability };

export interface AgentChannelHistoryRead {
  channelId: string; agentId: string; limit: number; afterSequence?: number; beforeSequence?: number;
  before?: string; order?: "sequence" | "position"; beforePosition?: string; beforeMessageId?: string;
  afterPosition?: string; afterMessageId?: string;
}

export interface AgentChannelHistoryPage {
  messages: readonly ChannelMessage[]; headSequence: number; ackedSequence: number; contentRevision?: number;
}

export interface AgentChannelEditedMessageNotifyVersion {
  version: number; mentionScope: string | null; occurredAt: string; body?: string | null;
  bodyHash?: string | null; editedBy?: ChannelMessage["editedBy"] | null;
}

export interface AgentChannelEditedMessageEntry {
  message: ChannelMessage; notifyAgentsMaxVersion: number | null;
  notifyMentionScope?: string | null; notifyingEdits?: readonly AgentChannelEditedMessageNotifyVersion[];
}

export interface AgentChannelEditedPage {
  readonly entries: readonly AgentChannelEditedMessageEntry[];
  readonly hasMore: boolean;
  readonly nextCursor?: { readonly editedAt: string; readonly sequence: number };
}

export type ReadAgentChannelEditedSince = (read: {
  channelId: string; agentId: string; editedAfter: string; maxSequence: number; limit: number;
  snapshotFromSequence?: number; editedVersions?: Record<string, number>; afterEditedAt?: string; afterSequence?: number;
}) => Promise<readonly AgentChannelEditedMessageEntry[] | AgentChannelEditedPage>;

export type ReadAgentChannelHistory = (read: AgentChannelHistoryRead) => Promise<AgentChannelHistoryPage>;
type ReplayQuery = { mode: "latest" | "after"; limit: number; afterSequence?: number };

function assertLimit(value: number, allowZero: boolean): number {
  const err = agentHistoryValidateLimit(value, allowZero);
  if (err) throw new Error(err);
  return value;
}

function assertSeq(value: unknown, field: string): number {
  const err = agentHistoryValidateSequence(typeof value === "number", typeof value === "number" ? value : 0, field);
  if (err) throw new Error(err);
  return value as number;
}

function assertBinding(session: Readonly<AgentInstanceRuntimeSession>, channelId: string): void {
  const err = agentHistoryValidateBinding(channelId, session.principal.channelId, session.run.channelId);
  if (err) throw new Error(err);
}

function normalizeEditedBy(raw: ChannelMessage["editedBy"] | null | undefined, message: ChannelMessage): ChannelMessage["editedBy"] | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const sRaw = shieldJson(raw), sEd = shieldJson(message.editedBy ?? null), sFrom = shieldJson(message.from ?? null);
  const parsed = JSON.parse(agentHistoryNormalizeEditedByJson(sRaw.json, sEd.json, sFrom.json)) as ChannelMessage["editedBy"] | null;
  return (sRaw.shielded || sEd.shielded || sFrom.shielded) ? unshieldValue(parsed) : parsed;
}

function isExcludedEditor(editor: ChannelMessage["editedBy"] | null | undefined, session: Readonly<AgentInstanceRuntimeSession>): boolean {
  if (!editor) return false;
  return agentHistoryIsExcludedEditorJson(
    shieldJson(editor).json, session.run.instanceId, session.principal.agentId,
    session.principal.ownerUserId, session.principal.agentName,
  );
}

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

  get readDocumentWindows() { return this.dependencies.readDocumentWindows; }

  async join(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"join_channel">): Promise<AgentChannelReplayBatch> {
    const requestedLimit = assertLimit(message.historyLimit, true);
    assertBinding(session, message.channelId);
    this.active.set(session, message.channelId);
    const output: AgentInstanceServerMessage[] = [{
      type: "channel_joined", requestId: message.requestId, channelId: message.channelId,
      agent: this.dependencies.serializeAgent(session), serverTime: new Date().toISOString(),
    }];
    const clientAfter = message.afterSequence === undefined ? undefined : assertSeq(message.afterSequence, "afterSequence");
    const { tail, ackedFloor, contentRevision } = await this.head(session, message.channelId);
    const isFirstJoin = !this.consumedInitialJoin.has(session);
    this.consumedInitialJoin.add(session);
    const socketCursor = this.getCursor(session, message.channelId);
    const plan = JSON.parse(agentHistoryPlanJoinJson(
      requestedLimit, clientAfter !== undefined, clientAfter ?? 0,
      socketCursor !== undefined, socketCursor ?? 0, tail, ackedFloor,
    )) as {
      action: string; mode?: "afterSequence" | "join_catchup" | "join_birth"; limit?: number;
      requestedAfter?: number; effectiveAfter?: number; setCursorBefore?: boolean; cursorBefore?: number; cursorAfter?: number;
    };
    if (plan.action === "return_joined_only") return output;
    if (plan.action === "join_after_replay") {
      if (plan.setCursorBefore) this.setCursor(session, message.channelId, plan.cursorBefore!);
      return this.joinAfterReplay(output, session, message, tail, contentRevision, {
        mode: plan.mode as "afterSequence" | "join_catchup", limit: plan.limit!,
        requestedAfterSequence: plan.requestedAfter!, effectiveAfterSequence: plan.effectiveAfter!, isFirstJoin,
      });
    }
    const query: ReplayQuery = plan.action === "acked_catchup"
      ? { mode: "after", limit: plan.limit!, afterSequence: plan.effectiveAfter! }
      : { mode: "latest", limit: plan.limit! };
    const batch = await this.replayMessages(session, message.channelId, tail, query, {
      mode: plan.mode!, requestedAfterSequence: plan.requestedAfter!, effectiveAfterSequence: plan.effectiveAfter!,
    });
    output.push(...batch);
    this.setCursor(session, message.channelId, plan.cursorAfter!);
    return Object.assign(output, { observability: batch.observability });
  }

  async leave(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"leave_channel">): Promise<AgentInstanceServerMessage> {
    assertBinding(session, message.channelId);
    if (this.active.get(session) === message.channelId) this.active.delete(session);
    return { type: "channel_left", requestId: message.requestId, channelId: message.channelId, agent: this.dependencies.serializeAgent(session) };
  }

  async replay(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"replay_channel_history">): Promise<AgentChannelReplayBatch> {
    if (this.active.get(session) !== message.channelId) throw new Error("Agent Instance is not active in the requested channel");
    assertBinding(session, message.channelId);
    const requestedLimit = assertLimit(message.historyLimit, true);
    const { tail, ackedFloor, contentRevision } = await this.head(session, message.channelId);
    const storedCursor = this.getCursor(session, message.channelId);
    const clientAfter = message.afterSequence === undefined ? undefined : assertSeq(message.afterSequence, "afterSequence");
    const plan = JSON.parse(agentHistoryPlanReplayJson(
      requestedLimit, clientAfter !== undefined, clientAfter ?? 0, storedCursor !== undefined, storedCursor ?? 0, ackedFloor,
    )) as { empty: boolean; limit?: number; requestedAfter?: number; effectiveAfter?: number };
    if (plan.empty) return [];
    const batch = await this.replayMessages(session, message.channelId, tail, {
      mode: "after", limit: plan.limit!, afterSequence: plan.effectiveAfter!,
    }, { mode: "afterSequence", requestedAfterSequence: plan.requestedAfter!, effectiveAfterSequence: plan.effectiveAfter! });
    const editCatchup = await this.replayEditedMessages(session, message.channelId, plan.effectiveAfter!, contentRevision, message, false);
    if (editCatchup.frames.length === 0 && !editCatchup.truncated) return batch;
    const observability = batch.observability && editCatchup.truncated ? { ...batch.observability, truncated: true } : batch.observability;
    return Object.assign([...batch, ...editCatchup.frames], { observability });
  }

  async history(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"get_channel_history">): Promise<AgentInstanceServerMessage> {
    assertBinding(session, message.channelId);
    const built = JSON.parse(agentHistoryBuildQueryJson(
      shieldJson(message).json,
      typeof message.beforePosition === "string" && isValidMessagePosition(message.beforePosition),
      typeof message.afterPosition === "string" && isValidMessagePosition(message.afterPosition),
      typeof message.before === "string" && Number.isFinite(Date.parse(message.before)),
    )) as { ok: boolean; error?: string; query?: Omit<AgentChannelHistoryRead, "channelId" | "agentId"> };
    if (!built.ok) throw new Error(built.error ?? "Invalid channel history request");
    const page = await this.read(session, message.channelId, built.query!);
    return { type: "channel_history", requestId: message.requestId, channelId: message.channelId, messages: [...page.messages] };
  }

  private async joinAfterReplay(
    output: AgentInstanceServerMessage[], session: Readonly<AgentInstanceRuntimeSession>, message: Message<"join_channel">,
    tail: number, contentRevision: number | undefined,
    plan: { mode: "afterSequence" | "join_catchup"; limit: number; requestedAfterSequence: number; effectiveAfterSequence: number; isFirstJoin: boolean },
  ): Promise<AgentChannelReplayBatch> {
    const batch = await this.replayMessages(session, message.channelId, tail, {
      mode: "after", limit: plan.limit, afterSequence: plan.effectiveAfterSequence,
    }, { mode: plan.mode, requestedAfterSequence: plan.requestedAfterSequence, effectiveAfterSequence: plan.effectiveAfterSequence });
    const editCatchup = await this.replayEditedMessages(session, message.channelId, plan.effectiveAfterSequence, contentRevision, message, plan.isFirstJoin);
    if (output[0]?.type === "channel_joined") {
      const sJ = shieldJson(output[0]);
      output[0] = unshieldValue(JSON.parse(agentHistoryPatchJoinedFrameJson(
        sJ.json, editCatchup.frames.length, editCatchup.truncated, Boolean(editCatchup.nextCursor), JSON.stringify(editCatchup.nextCursor ?? null),
      )) as AgentInstanceServerMessage, sJ.shielded);
    }
    output.push(...batch, ...editCatchup.frames);
    const observability = batch.observability && editCatchup.truncated ? { ...batch.observability, truncated: true } : batch.observability;
    return Object.assign(output, { observability });
  }

  private async head(session: Readonly<AgentInstanceRuntimeSession>, channelId: string): Promise<{ tail: number; ackedFloor: number; contentRevision?: number }> {
    const page = await this.dependencies.read({ channelId, agentId: session.principal.agentId, limit: 1 });
    const tail = assertSeq(page.headSequence, "headSequence");
    return {
      tail, ackedFloor: Math.min(assertSeq(page.ackedSequence, "ackedSequence"), tail),
      ...(page.contentRevision !== undefined ? { contentRevision: page.contentRevision } : {}),
    };
  }

  private async replayEditedMessages(
    session: Readonly<AgentInstanceRuntimeSession>, channelId: string, effectiveAfter: number, headContentRevision: number | undefined,
    watermark: { afterContentRevision?: number; editedAfter?: string; snapshotFromSequence?: number; editedVersions?: Record<string, number>; editCatchupCursor?: { editedAt: string; sequence: number } },
    isFirstJoin: boolean,
  ): Promise<{ frames: AgentInstanceServerMessage[]; truncated: boolean; nextCursor?: { readonly editedAt: string; readonly sequence: number } }> {
    const empty = { frames: [], truncated: false };
    const readEditedSince = this.dependencies.readEditedSince;
    if (!readEditedSince || effectiveAfter <= 0) return empty;
    const rawCur = watermark.editCatchupCursor;
    const curMs = rawCur && typeof rawCur.editedAt === "string" ? Date.parse(rawCur.editedAt) : Number.NaN;
    const initialCursor = rawCur && Number.isFinite(curMs) && typeof rawCur.sequence === "number" && Number.isSafeInteger(rawCur.sequence) && rawCur.sequence >= 0
      ? { editedAt: new Date(curMs).toISOString(), sequence: rawCur.sequence } : undefined;
    const allowRunFallback = isFirstJoin || initialCursor !== undefined;
    const runWm = !watermark.editedAfter && allowRunFallback ? session.run.initialJoinWatermark : undefined;
    const effWm = runWm ? {
      afterContentRevision: watermark.afterContentRevision ?? runWm.contentRevision, editedAfter: runWm.snapshotAt,
      snapshotFromSequence: runWm.snapshotFromSequence, editedVersions: runWm.editedVersions,
    } : watermark;
    const clientEditedMs = typeof effWm.editedAfter === "string" ? Date.parse(effWm.editedAfter) : Number.NaN;
    const fallbackMs = allowRunFallback && typeof session.run.initialJoinSince === "string" ? Date.parse(session.run.initialJoinSince) : Number.NaN;
    const rawEv = effWm.editedVersions && typeof effWm.editedVersions === "object" && !Array.isArray(effWm.editedVersions) ? effWm.editedVersions : undefined;
    const init = JSON.parse(agentHistoryPlanEditCatchupInitJson(
      effectiveAfter, headContentRevision !== undefined, headContentRevision ?? 0,
      initialCursor !== undefined, initialCursor ? curMs : 0,
      typeof effWm.afterContentRevision === "number", typeof effWm.afterContentRevision === "number" ? effWm.afterContentRevision : 0,
      Number.isFinite(clientEditedMs), Number.isFinite(clientEditedMs) ? clientEditedMs : 0,
      Number.isFinite(fallbackMs), Number.isFinite(fallbackMs) ? fallbackMs : 0,
      typeof effWm.snapshotFromSequence === "number", typeof effWm.snapshotFromSequence === "number" ? effWm.snapshotFromSequence : 0,
      rawEv !== undefined,
    )) as { skip: boolean; hasExplicitSnapshot?: boolean; exactSinceMs?: number; querySinceMs?: number; hasSnapshotFromSeq?: boolean; snapshotFromSeq?: number; useEditedVersions?: boolean };
    if (init.skip) return empty;
    const editedVersions = init.useEditedVersions ? rawEv : undefined;
    const snapshotFromSeq = init.hasSnapshotFromSeq ? init.snapshotFromSeq : undefined;
    const querySinceIso = new Date(init.querySinceMs!).toISOString();
    const entries: AgentChannelEditedMessageEntry[] = [];
    let cursor = initialCursor, truncated = false;
    for (let pageIndex = 0; pageIndex < MAX_EDITED_CATCHUP_PAGES; pageIndex += 1) {
      const pageResult = await readEditedSince({
        channelId, agentId: session.principal.agentId, editedAfter: querySinceIso, maxSequence: effectiveAfter, limit: DEFAULT_EDITED_CATCHUP_LIMIT,
        ...(snapshotFromSeq !== undefined ? { snapshotFromSequence: snapshotFromSeq } : {}),
        ...(editedVersions !== undefined ? { editedVersions } : {}),
        ...(cursor ? { afterEditedAt: cursor.editedAt, afterSequence: cursor.sequence } : {}),
      });
      if (Array.isArray(pageResult)) { entries.push(...pageResult); break; }
      const page = pageResult as AgentChannelEditedPage;
      entries.push(...page.entries);
      if (!page.hasMore || !page.nextCursor) break;
      cursor = page.nextCursor;
      if (pageIndex === MAX_EDITED_CATCHUP_PAGES - 1) truncated = true;
    }
    if (entries.length === 0) return { frames: [], truncated, ...(truncated && cursor ? { nextCursor: cursor } : {}) };

    const recipient = { agentName: session.principal.agentName, instanceId: session.run.instanceId, agentId: session.principal.agentId, channelInstanceId: session.run.channelInstanceId };
    const frames: AgentInstanceServerMessage[] = [];
    for (const entry of entries) {
      const current = channelMessage(entry.message);
      if (!current || !current.editedAt) continue;
      const editor = normalizeEditedBy(current.editedBy, current);
      const message = { ...current, editedAt: current.editedAt, ...(editor ? { editedBy: editor } : {}) };
      const currentVer = typeof message.entityVersion === "number" && Number.isSafeInteger(message.entityVersion) && message.entityVersion >= 1 ? message.entityVersion : 1;
      const rawRecVer = editedVersions?.[message.messageId];
      const recVer = typeof rawRecVer === "number" && Number.isSafeInteger(rawRecVer) && rawRecVer >= 1 ? rawRecVer : undefined;
      const editedAtMs = Date.parse(message.editedAt);
      const latestAllowed = !isExcludedEditor(message.editedBy ?? message.from, session);
      const gate = JSON.parse(agentHistoryPlanEditEntryGateJson(
        message.sequence !== undefined, message.sequence ?? 0, effectiveAfter, currentVer,
        recVer !== undefined, recVer ?? 0, snapshotFromSeq !== undefined, snapshotFromSeq ?? 0,
        Boolean(init.hasExplicitSnapshot), Number.isFinite(editedAtMs), Number.isFinite(editedAtMs) ? editedAtMs : 0,
        init.exactSinceMs!, init.querySinceMs!, crossChannelReplyRelay(message.metadata)?.replierInstanceId === session.run.instanceId,
        latestAllowed, entry.notifyingEdits !== undefined,
      )) as { skip: boolean; hasSeenVersion?: boolean; seenVersion?: number; useStrictOccurredCutoff?: boolean };
      if (gate.skip) continue;

      const isUnseen = (c: AgentChannelEditedMessageNotifyVersion) => {
        const ms = Date.parse(c.occurredAt);
        return agentHistoryIsUnseenCandidate(c.version, Boolean(gate.hasSeenVersion), gate.seenVersion ?? 0, Number.isFinite(ms), Number.isFinite(ms) ? ms : 0, init.exactSinceMs!, Boolean(gate.useStrictOccurredCutoff));
      };
      const intermediates: ChannelMessage[] = [];
      const wakes: Array<{ version: number; steerAllowed: boolean; body: string | null; bodyHash: string | null; editedAt: string | null; editedBy: ChannelMessage["editedBy"] | null }> = [];
      if (entry.notifyingEdits !== undefined) {
        const latestN = entry.notifyingEdits[entry.notifyingEdits.length - 1];
        const latestNVer = latestN?.version ?? 0;
        const latestNBody = typeof latestN?.body === "string" ? latestN.body : message.body;
        const latestNMsg = latestNBody !== message.body ? { ...message, body: latestNBody } : message;
        for (const c of entry.notifyingEdits) {
          if (!isUnseen(c)) continue;
          const normEd = normalizeEditedBy(c.editedBy, message);
          const candEd = normEd ?? (c.version === currentVer ? (message.editedBy ?? message.from) : null);
          if (c.version < currentVer && typeof c.body === "string" && !isExcludedEditor(normEd, session)) {
            intermediates.push({ ...message, body: c.body, entityVersion: c.version, ...(c.occurredAt ? { editedAt: c.occurredAt } : {}), ...(c.bodyHash ? { bodyHash: c.bodyHash } : {}), ...(normEd ? { editedBy: normEd } : {}) });
          }
          if (isExcludedEditor(candEd, session)) continue;
          const candBody = typeof c.body === "string" ? c.body : null;
          const candMsg: ChannelMessage = { ...message, ...(candBody !== null && candBody !== message.body ? { body: candBody } : {}), ...(candEd ? { editedBy: candEd } : {}) };
          if (!agentEditedMessageShouldWake(candMsg, recipient, c.mentionScope)) continue;
          if (c.version < latestNVer && typeof c.mentionScope === "string" && hasExactInstanceMention(c.mentionScope) && !agentEditedMessageShouldWake(latestNMsg, recipient, latestNBody)) continue;
          wakes.push({ version: c.version, steerAllowed: agentEditedMessageMaySteer(candMsg, recipient, c.mentionScope), body: candBody, bodyHash: typeof c.bodyHash === "string" ? c.bodyHash : null, editedAt: typeof c.occurredAt === "string" && c.occurredAt ? c.occurredAt : null, editedBy: normEd });
        }
      } else if (entry.notifyAgentsMaxVersion !== null && (!gate.hasSeenVersion || entry.notifyAgentsMaxVersion > gate.seenVersion!) && agentEditedMessageShouldWake(message, recipient, entry.notifyMentionScope)) {
        wakes.push({ version: entry.notifyAgentsMaxVersion, steerAllowed: agentEditedMessageMaySteer(message, recipient, entry.notifyMentionScope), body: null, bodyHash: null, editedAt: null, editedBy: null });
      }
      if (!latestAllowed && intermediates.length === 0 && wakes.length === 0) continue;
      for (const u of intermediates) frames.push({ type: "channel_message_updated", channelId, message: u });
      if (latestAllowed) frames.push({ type: "channel_message_updated", channelId, message });
      for (const w of wakes) {
        const wakeMessage: ChannelMessage = {
          ...message,
          ...(w.version !== currentVer && w.body !== null ? { body: w.body, entityVersion: w.version, ...(w.editedAt ? { editedAt: w.editedAt } : {}), ...(w.bodyHash ? { bodyHash: w.bodyHash } : {}) } : {}),
          ...(w.editedBy ? { editedBy: w.editedBy } : {}),
        };
        frames.push({
          type: "channel_message_received", message: wakeMessage, ackRequired: true, interruptRequested: true,
          ...(w.version !== currentVer ? { wakeEntityVersion: w.version } : {}), ...(w.steerAllowed ? { steerAllowed: true as const } : {}),
        });
      }
    }
    const wakeFrames = frames.filter(f => f.type === "channel_message_received");
    const documents = await loadDocumentWindows(this.readDocumentWindows, channelId, recipient.agentId, wakeFrames.map(f => f.message.messageId));
    for (const f of wakeFrames) f.prompt = renderAgentTurnMessage(f.message, { ...recipient, document: documents.get(f.message.messageId) }, new Date().toISOString());
    return { frames, truncated, ...(truncated && cursor ? { nextCursor: cursor } : {}) };
  }

  private async read(
    session: Readonly<AgentInstanceRuntimeSession>, channelId: string, query: Omit<AgentChannelHistoryRead, "channelId" | "agentId">,
  ): Promise<AgentChannelHistoryPage> {
    const limit = Math.min(query.limit, MAX_READ_MESSAGES);
    const page = await this.dependencies.read({ ...query, limit, channelId, agentId: session.principal.agentId });
    let positionOrderValid = true;
    if (query.order === "position") {
      let priorPos: { position: string; messageId: string } | undefined;
      for (const e of page.messages) {
        const pos = typeof e?.position === "string" && e.position.length > 0 ? e.position : defaultMessagePosition(Number(e?.sequence ?? 0));
        const key = { position: pos, messageId: e?.messageId ?? "" };
        if (priorPos && compareMessagePosition(key, priorPos) <= 0) { positionOrderValid = false; break; }
        priorPos = key;
      }
    }
    const err = agentHistoryValidatePageJson(
      channelId, limit, query.order ?? "sequence",
      JSON.stringify(page.messages.map(m => ({ channelId: m?.channelId, sequence: m?.sequence }))),
      positionOrderValid, utf8ByteLength(JSON.stringify(page.messages)),
    );
    if (err) throw new Error(err);
    return page;
  }

  private async replayMessages(
    session: Readonly<AgentInstanceRuntimeSession>, channelId: string, tail: number, query: ReplayQuery,
    metric: { mode: AgentChannelReplayObservability["mode"]; requestedAfterSequence: number; effectiveAfterSequence: number },
  ): Promise<AgentChannelReplayBatch> {
    const page = await this.read(session, channelId, { limit: query.limit, ...(query.afterSequence !== undefined ? { afterSequence: query.afterSequence } : {}) });
    const recipient = { agentName: session.principal.agentName, instanceId: session.run.instanceId, agentId: session.principal.agentId, channelInstanceId: session.run.channelInstanceId };
    const frames = page.messages.flatMap((entry) => {
      if (entry.from.kind === "agent" && (entry.from.identityId === session.principal.agentId || (entry.from.userId === session.principal.ownerUserId && entry.from.agentName === session.principal.agentName))) return [];
      const message = channelMessage(entry);
      if (!message) return [];
      const relay = crossChannelReplyRelay(message.metadata);
      if (relay?.replierInstanceId === session.run.instanceId) return [];
      const answerIsAnothers = Boolean(relay?.requesterInstanceId && relay.requesterInstanceId !== session.run.instanceId);
      const deliveryIntent = metric.mode === "join_birth" || answerIsAnothers ? "context" as const : agentChannelMessageDeliveryIntent(message, recipient);
      return [{
        type: "channel_history_replay" as const, message, prompt: "", ackRequired: true,
        ...(deliveryIntent === "context" ? { deliveryIntent } : {}),
        ...(metric.mode === "join_birth" ? {} : {
          interruptRequested: deliveryIntent !== "context" && agentChannelMessageRequestsInterrupt(message, recipient),
          ...(deliveryIntent !== "context" && agentChannelMessageMaySteer(message, recipient) ? { steerAllowed: true as const } : {}),
        }),
      }];
    });
    const documents = await loadDocumentWindows(this.readDocumentWindows, channelId, recipient.agentId,
      frames.filter(f => f.deliveryIntent !== "context" && needsDocumentWindow(f.message)).map(f => f.message.messageId));
    for (const f of frames) f.prompt = renderAgentTurnMessage(f.message, { ...recipient, document: documents.get(f.message.messageId) }, new Date().toISOString());
    const maxFrameSeq = frames.length ? Math.max(...frames.map(f => f.message.sequence ?? 0)) : 0;
    const metrics = JSON.parse(agentHistoryPlanReplayMetricsJson(
      query.mode, query.limit, frames.length, JSON.stringify(page.messages.map(e => e.sequence)),
      frames.length > 0, maxFrameSeq, tail, metric.mode, metric.requestedAfterSequence, metric.effectiveAfterSequence,
    )) as { seenThrough: number; observability: AgentChannelReplayObservability };
    if (metrics.seenThrough > 0) this.setCursor(session, channelId, metrics.seenThrough);
    return Object.assign(frames, { observability: metrics.observability });
  }

  private setCursor(session: Readonly<AgentInstanceRuntimeSession>, channelId: string, value: number): void {
    let byChannel = this.cursors.get(session);
    if (!byChannel) { byChannel = new Map(); this.cursors.set(session, byChannel); }
    byChannel.set(channelId, value);
  }

  private getCursor(session: Readonly<AgentInstanceRuntimeSession>, channelId: string): number | undefined {
    return this.cursors.get(session)?.get(channelId);
  }
}
