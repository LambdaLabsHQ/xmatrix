import type {
  HumanChannelCatalogChangedMessage, HumanClientMessage, HumanConnectMessage, HumanServerMessage,
  HumanTraceAccessServerMessage, HumanWorkspaceResourceChangedMessage,
} from "@xmatrix/protocol/connections/human";
import {
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, evaluateClientCompatibility, HUMAN_AUTH_INVALID_FAILURE_CODE,
  HUMAN_AUTH_REQUIRED_CLOSE_CODE, inferClientReleaseChannel, isNonDocumentRuntimeRecord,
  normalizeClientPlatform, parseLiveBlockDraftInput, parseWorkingPresenceInput,
  type ClientCompatibilityDecision, type ClientPlatform, type ClientReleaseChannel,
  type LiveBlockDraftInput, type WorkingPresenceInput,
} from "@xmatrix/protocol";
import type { ChannelLiveOutputFrame } from "./live-output-watches";
import {
  buildHumanRuntimeSessionJson, extractRecipientUserIdsMbt, humanCompatibilityComponentMbt,
  humanLiveFrameDeliverableMbt, humanSessionAcceptsFrameMbt, isMobileGlobalAttentionEventMbt,
  isMobileHumanPlatformMbt, planDeliverToUserActivitySplitJson, planHumanChannelDeliveryFrameJson,
  planHumanConnectFailureCloseMbt, planHumanDeliverRecordsFilterJson, planHumanLiveBlockDraftErrorMbt,
  refusedClientFieldsJson, validateFocusChannelMessageJson, validateHumanAuthenticationMbt,
  validateHumanChannelIdMbt,
} from "#mbt/runtime_transport_tail";
import { channelMessage, type ChannelMessageFrameInput } from "./channel-message-frame";
import { isChannelMessageUpdate } from "./channel-update-delivery";
import { HumanConnectionController, type HumanConnectionPort } from "../connections/human/controller";
import type { HumanProjectionPublishResult, HumanProjectionSender, HumanProjectionSession } from "../connections/human/registry";
import {
  publishHumanChannelCatalogChangedToSessions, publishHumanTraceAccessToSessions,
  publishHumanWorkspaceResourceChangedToSessions,
} from "../connections/human/registry";
import { RuntimeSocketState } from "./ordered-socket-dispatch";
import { iosHubMobileFanoutPolicy } from "@xmatrix/core-mbt";
import { HumanPresenceDigests } from "./human-presence-digest";
import { RuntimeClientOperationError } from "./runtime-operation-failure";
import { parseHumanHibernationAttachment, serializeHumanHibernationAttachment, type HumanHibernationAttachment } from "./human-hibernation";
import { liveHumanSessionSnapshots, type LiveHumanSessionSnapshot } from "./human-live-presence";
import { admissionGate, closedIfRefused, refuseConnect, RuntimeSocketRefused, type RuntimeSocketAdmit } from "./runtime-socket-admission";
import { shieldJson, unshieldValue } from "../mbt-json";

type Message<Type extends HumanClientMessage["type"]> = Extract<HumanClientMessage, { type: Type }>;
type HumanUser = Extract<HumanServerMessage, { type: "human_connected" }>["user"];
type AuthorityOutput = HumanServerMessage | readonly HumanServerMessage[] | undefined;
const REFUSED_SIGN_IN_CLOSE_DELAY_MS = 30_000;

function isMobileHumanSession(session: HumanRuntimeSession): boolean { return isMobileHumanPlatformMbt(session.platform ?? ""); }

function sessionCapsMask(session: HumanRuntimeSession): number {
  return (session.presenceDigest ? 1 : 0) | (session.presenceCoverage ? 2 : 0) | (session.instanceRecords ? 4 : 0)
    | (session.browserRead ? 8 : 0) | (session.instanceLive ? 16 : 0) | (session.workingPresence ? 32 : 0)
    | (session.workingPresenceCharSpan ? 64 : 0) | (session.liveBlockDraft ? 128 : 0) | (session.blockStream ? 256 : 0);
}

function unfocusedPresencePolicy(session: HumanRuntimeSession) {
  return iosHubMobileFanoutPolicy({
    isMobile: isMobileHumanSession(session), hasFocusedChannel: session.focusedChannelId !== null,
    sameChannel: false, isEditOnlyUpdate: false, isUserAttentionEvent: false,
  });
}

export interface HumanAuthorityAuthentication { user: HumanUser; connected: Extract<HumanServerMessage, { type: "human_connected" }> }

export interface HumanRuntimeSession {
  user: HumanUser; connectedAt: string; lastSeenAt: string; focusedChannelId: string | null;
  deviceClient?: string; deviceLabel?: string; platform?: ClientPlatform; clientVersion?: string;
  releaseChannel?: ClientReleaseChannel; clientProtocolVersion?: number;
  presenceDigest?: true; presenceCoverage?: true; instanceRecords?: true; browserRead?: true;
  instanceLive?: true; workingPresence?: true; workingPresenceCharSpan?: true; liveBlockDraft?: true; blockStream?: true;
}

export interface HumanSocketBackend {
  authenticate(message: HumanConnectMessage, admit?: (ownerUserId: string) => void): Promise<HumanAuthorityAuthentication>;
  focusChannel(session: Readonly<HumanRuntimeSession>, message: Message<"user_focus_channel">, sendExtra?: (message: HumanServerMessage) => void): Promise<AuthorityOutput>;
  disconnected(session: Readonly<HumanRuntimeSession>, details: { code?: number; reason?: string; wasClean?: boolean }): void | Promise<void>;
}

export type HumanChannelFocusHandler = (input: {
  userId: string; channelId: string; send: (message: HumanServerMessage) => void;
  grantLiveWatch?: (input: { spaceId: string; instanceOwnerUserIds: readonly string[]; canWrite?: boolean }) => void;
}) => Promise<void>;
export type HumanChannelLiveWatchHandler = (input: { userId: string; channelId: string }) => Promise<boolean>;
export type HumanWorkingPresenceHandler = (input: { userId: string; userName?: string; channelId: string; presence: WorkingPresenceInput }) => Promise<boolean>;
export type HumanLiveBlockDraftHandler = (input: { userId: string; userName?: string; channelId: string; draft: LiveBlockDraftInput }) => Promise<"ok" | "not_found" | "forbidden">;

type HumanTransportOptions = {
  refusedSignInCloseDelayMs?: number;
  admit?: RuntimeSocketAdmit;
  onChannelFocus?: HumanChannelFocusHandler;
  onChannelLiveWatch?: HumanChannelLiveWatchHandler;
  onHumanWorkingPresence?: HumanWorkingPresenceHandler;
  onHumanLiveBlockDraft?: HumanLiveBlockDraftHandler;
  onHumanDisconnected?: (userId: string) => void;
  onFocusLiveWatch?: (input: {
    userId: string; channelId: string; spaceId: string; instanceOwnerUserIds: readonly string[];
    canWrite?: boolean; send?: (message: HumanServerMessage) => void; skipLocalReplay?: boolean;
  }) => void;
  onFastFocusReplay?: (input: { userId: string; channelId: string; send: (message: HumanServerMessage) => void }) => boolean;
};

export class HumanRuntimeTransport {
  readonly controller: HumanConnectionController;
  private readonly backend: HumanSocketBackend;
  private readonly sockets: RuntimeSocketState<HumanRuntimeSession, HumanServerMessage>;
  private readonly opts: HumanTransportOptions;
  private readonly focuses = new WeakMap<WebSocket, object>();
  private readonly dirtyAttachments = new WeakSet<WebSocket>();
  private readonly presenceDigests = new HumanPresenceDigests((socket, message) => {
    if (this.sockets.get(socket)) this.sockets.send(socket, message);
  });
  private readonly projectionSender: HumanProjectionSender = (socket, message) => { this.sockets.send(socket, message); return true; };

  constructor(backend: HumanSocketBackend, options: HumanTransportOptions = {}) {
    this.backend = backend;
    this.opts = options;
    this.sockets = new RuntimeSocketState(
      "Human",
      (requestId, message, failure) => ({ type: "error", requestId, message, ...(failure ? { failure } : {}) }),
      (session, details) => this.handleDisconnected(session, details),
    );
    const port: HumanConnectionPort = {
      ...this.sockets.endpointPort(),
      connect: (ws, message) => this.sockets.ordered.schedule(this.connect(ws, message)),
      focusChannel: (ws, message) => this.sockets.ordered.schedule(this.focusChannel(ws, message)),
      watchChannelLive: (ws, message) => this.sockets.ordered.schedule(this.watchChannelLive(ws, message)),
      workingPresence: (ws, message) => this.sockets.ordered.schedule(this.workingPresence(ws, message)),
      liveBlockDraft: (ws, message) => this.sockets.ordered.schedule(this.liveBlockDraft(ws, message)),
      ping: (ws, requestId) => { this.sockets.sendOutput(ws, { type: "pong", requestId, ts: new Date().toISOString() }); },
    };
    this.controller = new HumanConnectionController(port);
  }

  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }
  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> { return this.sockets.ordered.run(ws, "frame", () => this.controller.handleFrame(ws, frame)); }
  handleClose(ws: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void> {
    return this.sockets.ordered.run(ws, "close", () => this.controller.socket.handleClose(ws, code, reason, wasClean), false);
  }
  session(ws: WebSocket): Readonly<HumanRuntimeSession> | undefined { return this.sockets.get(ws); }
  consumeAttachmentDirty(ws: WebSocket): boolean { return this.dirtyAttachments.delete(ws); }
  liveSessions(): readonly LiveHumanSessionSnapshot[] { return liveHumanSessionSnapshots(Array.from(this.sockets.entries(), ([, s]) => s)); }
  hibernationAttachment(ws: WebSocket): HumanHibernationAttachment | undefined {
    const s = this.sockets.get(ws);
    return s ? serializeHumanHibernationAttachment(s) : undefined;
  }
  rehydrate(ws: WebSocket, value: unknown): boolean {
    const attachment = parseHumanHibernationAttachment(value);
    if (!attachment) return false;
    if (!humanSessionCompatibility(attachment.session).compatible) { ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required"); return true; }
    if (closedIfRefused(ws, this.opts.admit, attachment.session.user.id)) return true;
    this.sockets.restore(ws, attachment.session);
    return true;
  }
  publishTraceAccess(message: HumanTraceAccessServerMessage): HumanProjectionPublishResult {
    return publishHumanTraceAccessToSessions({ message }, this.projectionSessions(), this.projectionSender);
  }
  publishChannelCatalogChanged(message: HumanChannelCatalogChangedMessage, recipientUserIds: readonly string[]): HumanProjectionPublishResult {
    return publishHumanChannelCatalogChangedToSessions({ message, recipientUserIds }, this.projectionSessions(), this.projectionSender);
  }
  publishWorkspaceResourceChanged(message: HumanWorkspaceResourceChangedMessage, recipientUserIds: readonly string[]): HumanProjectionPublishResult {
    return publishHumanWorkspaceResourceChangedToSessions({ message, recipientUserIds }, this.projectionSessions(), this.projectionSender);
  }
  private projectionSessions(): Array<readonly [WebSocket, HumanProjectionSession]> {
    return Array.from(this.sockets.entries(), ([socket, session]) => [socket, { userId: session.user.id }] as const);
  }

  deliverAgentPresence(
    userId: string, channelId: string,
    card: Extract<HumanServerMessage, { type: "enhanced_presence" }> | undefined,
    channel: Extract<HumanServerMessage, { type: "channel_updated" }> | undefined,
  ): boolean {
    let delivered = false;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.user.id !== userId) continue;
      delivered = true;
      if (!session.presenceDigest || session.focusedChannelId === channelId) {
        if (card) this.sockets.send(socket, card);
        if (channel && session.presenceCoverage) this.sockets.send(socket, channel);
      } else if (card) {
        const fanout = unfocusedPresencePolicy(session);
        if (fanout.deliverUnfocusedPresence) this.presenceDigests.add(socket, card.agent, fanout.digestIntervalMs);
      }
    }
    return delivered;
  }

  deliverPresenceChannel(userId: string, channel: Extract<HumanServerMessage, { type: "channel_updated" }>): boolean {
    let delivered = false;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.user.id !== userId || !session.presenceCoverage) continue;
      this.sockets.send(socket, channel);
      delivered = true;
    }
    return delivered;
  }

  deliverToUser(userId: string, message: HumanServerMessage): boolean {
    let delivered = false;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.user.id !== userId || !humanSessionAcceptsFrame(session, message)) continue;
      if (message.type === "instance_activity" && session.presenceDigest) {
        const enc = shieldJson(message.activities);
        const split = unshieldValue(
          JSON.parse(planDeliverToUserActivitySplitJson(enc.json, session.focusedChannelId !== null, session.focusedChannelId ?? "")) as {
            focused: typeof message.activities; unfocused: typeof message.activities;
          },
          enc.shielded,
        );
        const fanout = unfocusedPresencePolicy(session);
        if (fanout.deliverUnfocusedPresence) for (const a of split.unfocused) this.presenceDigests.addActivity(socket, a, fanout.digestIntervalMs);
        if (split.focused.length) { this.sockets.send(socket, { type: "instance_activity", activities: split.focused }); delivered = true; }
        else if (fanout.deliverUnfocusedPresence) delivered = true;
        continue;
      }
      if (message.type === "instance_records") {
        const fanout = unfocusedPresencePolicy(session);
        if (!fanout.deliverUnfocusedPresence) {
          const enc = shieldJson(message.records);
          const filtered = unshieldValue(
            JSON.parse(planHumanDeliverRecordsFilterJson(enc.json, session.focusedChannelId !== null, session.focusedChannelId ?? "")) as {
              empty: boolean; unchanged: boolean; records: typeof message.records;
            },
            enc.shielded,
          );
          if (filtered.empty) continue;
          this.sockets.send(socket, filtered.unchanged ? message : { ...message, records: filtered.records });
          delivered = true;
          continue;
        }
      }
      if (message.type === "observable_event" && message.event.channelId) {
        const fanout = iosHubMobileFanoutPolicy({
          isMobile: isMobileHumanSession(session), hasFocusedChannel: session.focusedChannelId !== null,
          sameChannel: message.event.channelId === session.focusedChannelId, isEditOnlyUpdate: false,
          isUserAttentionEvent: isMobileGlobalAttentionEventMbt(message.event.type ?? ""),
        });
        if (!fanout.deliverObservableEvent) continue;
      }
      this.sockets.send(socket, message);
      delivered = true;
    }
    return delivered;
  }

  deliverInstanceLive(userId: string, frames: readonly ChannelLiveOutputFrame[]): number {
    let delivered = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.user.id !== userId || session.focusedChannelId === null) continue;
      const mask = sessionCapsMask(session);
      for (const frame of frames) {
        if (!humanLiveFrameDeliverableMbt(true, session.focusedChannelId, mask, frame.type, frame.channelId)) continue;
        try { this.sockets.send(socket, frame); delivered += 1; } catch { /* closing */ }
      }
    }
    return delivered;
  }

  deliverChannelMessage(input: HumanChannelLiveDeliveryInput): HumanChannelLiveDeliveryResult {
    const rawMetadata = input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata)
      ? (input.metadata as Record<string, unknown>) : undefined;
    if (isNonDocumentRuntimeRecord({
      messageId: typeof input.messageId === "string" ? input.messageId : undefined,
      body: typeof input.body === "string" ? input.body : undefined, metadata: rawMetadata,
    }) || !humanChannelDeliveryFrame(input)) return { matched: 0, delivered: 0 };
    const recipientUserIds = new Set(extractRecipientUserIdsMbt(JSON.stringify(input.recipientUserIds ?? [])));
    let matched = 0;
    let delivered = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (!recipientUserIds.has(session.user.id)) continue;
      matched += 1;
      try {
        const outbound = humanChannelDeliveryFrame(input, session.user.id)!;
        if (outbound.type === "channel_message_updated" && !outbound.message.deletedAt && !outbound.message.recalledAt) {
          const fanout = iosHubMobileFanoutPolicy({
            isMobile: isMobileHumanSession(session), hasFocusedChannel: session.focusedChannelId !== null,
            sameChannel: outbound.channelId === session.focusedChannelId, isEditOnlyUpdate: true, isUserAttentionEvent: false,
          });
          if (!fanout.deliverMessageUpdate) continue;
        }
        this.sockets.send(socket, outbound);
        delivered += 1;
      } catch { /* best-effort */ }
    }
    return { matched, delivered };
  }

  private rejectIncompatibleClient(ws: WebSocket, requestId: string | undefined, error: string | undefined): void {
    this.sockets.sendOutput(ws, { type: "error", requestId, message: error || "Client upgrade required" });
    this.sockets.remove(ws);
    ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
  }

  private async connect(ws: WebSocket, message: HumanConnectMessage): Promise<void> {
    const compatibility = humanMessageCompatibility(message);
    if (!compatibility.compatible) return this.rejectIncompatibleClient(ws, message.requestId, compatibility.error);
    try {
      const admit = admissionGate(this.opts.admit);
      const authentication = await this.backend.authenticate(message, admit);
      if (!validateHumanAuthenticationMbt(
        message.token, authentication.connected.type, authentication.user?.id ?? "",
        authentication.connected.user?.id ?? "", message.requestId ?? "", authentication.connected.requestId ?? "",
      )) throw new Error("Human handshake does not match the authenticated Authority principal");
      admit(authentication.user.id);
      const device = message.device && typeof message.device === "object" && !Array.isArray(message.device)
        ? message.device as Record<string, unknown> : {};
      const uEnc = shieldJson(authentication.user);
      const dEnc = shieldJson(device);
      const session = unshieldValue(
        JSON.parse(buildHumanRuntimeSessionJson(
          uEnc.json, new Date().toISOString(), dEnc.json,
          normalizeClientPlatform(device.platform) ?? "",
          inferClientReleaseChannel(typeof device.version === "string" ? device.version.trim() : "", device.releaseChannel) ?? "",
        )) as HumanRuntimeSession,
        uEnc.shielded || dEnc.shielded,
      );
      this.sockets.establish(ws, session, authentication.connected);
      this.dirtyAttachments.add(ws);
      this.sockets.send(ws, { type: "agent_list", requestId: message.requestId, agents: [] });
    } catch (error) {
      if (error instanceof RuntimeSocketRefused) return refuseConnect(this.sockets, ws, message.requestId, error.admission, "Could not connect this session");
      this.sockets.sendFailure(ws, message.requestId, error, "Could not connect this session");
      const closePlan = planHumanConnectFailureCloseMbt(
        error instanceof RuntimeClientOperationError ? error.failure.code : "",
        HUMAN_AUTH_INVALID_FAILURE_CODE, HUMAN_AUTH_REQUIRED_CLOSE_CODE, Boolean(this.sockets.get(ws)),
      );
      if (closePlan.action === "hold_auth_invalid") {
        console.warn("Human sign-in refused", {
          diagnosticId: (error as RuntimeClientOperationError).failure.diagnosticId,
          ...(JSON.parse(refusedClientFieldsJson(JSON.stringify(message.device ?? null))) as Record<string, string>),
        });
        this.holdRefusedSocket(ws, closePlan.closeCode, closePlan.reason);
      } else if (closePlan.action === "hold") this.holdRefusedSocket(ws, closePlan.closeCode, closePlan.reason);
      else if (closePlan.action === "close") ws.close(closePlan.closeCode, closePlan.reason);
    }
  }

  private holdRefusedSocket(ws: WebSocket, closeCode: number, reason: string): void {
    this.sockets.remove(ws);
    const delay = this.opts.refusedSignInCloseDelayMs ?? REFUSED_SIGN_IN_CLOSE_DELAY_MS;
    if (delay > 0) setTimeout(() => ws.close(closeCode, reason), delay);
    else ws.close(closeCode, reason);
  }

  private async focusChannel(ws: WebSocket, message: Message<"user_focus_channel">): Promise<void> {
    const session = this.sockets.get(ws);
    if (!session) return this.sockets.sendUnauthenticated(ws, message.requestId, "Human");
    const valid = validateFocusChannelMessageJson(JSON.stringify({
      channelId: message.channelId,
      ...(message.historyLimit !== undefined ? { historyLimit: message.historyLimit } : {}),
      ...(message.order !== undefined ? { order: message.order } : {}),
      ...(message.knownContentRevision !== undefined ? { knownContentRevision: message.knownContentRevision } : {}),
      ...(message.knownHeadSequence !== undefined ? { knownHeadSequence: message.knownHeadSequence } : {}),
    }));
    if (!valid.ok) { this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: valid.error }); return; }
    const previousFocusedChannelId = session.focusedChannelId;
    const nextFocusedChannelId = message.channelId;
    const focus = {};
    this.focuses.set(ws, focus);
    const sameFocus = previousFocusedChannelId === nextFocusedChannelId;
    const wantsLive = Boolean(session.instanceLive || session.workingPresence || session.liveBlockDraft || session.blockStream);
    const promoteAuthorizedFocus = () => {
      if (this.focuses.get(ws) !== focus || nextFocusedChannelId === null || session.focusedChannelId === nextFocusedChannelId) return;
      session.focusedChannelId = nextFocusedChannelId;
      if (isMobileHumanSession(session)) this.presenceDigests.discard(ws);
      this.dirtyAttachments.add(ws);
    };
    const sendIfCurrent = (outbound: HumanServerMessage) => {
      const active = this.sockets.get(ws);
      if (this.focuses.get(ws) === focus && active && humanSessionAcceptsFrame(active, outbound)) this.sockets.send(ws, outbound);
    };
    try {
      const replayedLocally = nextFocusedChannelId !== null && wantsLive && this.opts.onFastFocusReplay
        ? this.opts.onFastFocusReplay({ userId: session.user.id, channelId: nextFocusedChannelId, send: sendIfCurrent }) : false;
      if (replayedLocally) promoteAuthorizedFocus();
      if (nextFocusedChannelId !== null && (!sameFocus || !replayedLocally)) {
        this.showChannelAgents(ws, focus, session.user.id, nextFocusedChannelId, wantsLive, replayedLocally, promoteAuthorizedFocus);
      }
      const output = await this.backend.focusChannel(session, message, sendIfCurrent);
      if (session.focusedChannelId !== nextFocusedChannelId) {
        session.focusedChannelId = nextFocusedChannelId;
        if (isMobileHumanSession(session) && nextFocusedChannelId !== null) this.presenceDigests.discard(ws);
        this.dirtyAttachments.add(ws);
      }
      this.sockets.sendOutput(ws, output);
    } catch (error) {
      if (this.focuses.get(ws) === focus) {
        this.focuses.delete(ws);
        if (!sameFocus && session.focusedChannelId === nextFocusedChannelId) {
          session.focusedChannelId = previousFocusedChannelId;
          this.dirtyAttachments.add(ws);
        }
      }
      this.sockets.sendFailure(ws, message.requestId, error, "Could not open this Channel");
    }
  }

  private channelRequestContext(ws: WebSocket, message: { requestId?: string; channelId: unknown }) {
    const session = this.sockets.get(ws);
    if (!session) { this.sockets.sendUnauthenticated(ws, message.requestId, "Human"); return undefined; }
    const refuse = (text: string) => { this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: text }); };
    const channelId = typeof message.channelId === "string" ? validateHumanChannelIdMbt(message.channelId) : "";
    if (!channelId) { refuse("channelId must be a non-empty string"); return undefined; }
    return { session, channelId, refuse };
  }

  private async watchChannelLive(ws: WebSocket, message: Message<"user_watch_channel_live">): Promise<void> {
    const ctx = this.channelRequestContext(ws, message);
    if (!ctx) return;
    if ((!ctx.session.instanceLive && !ctx.session.workingPresence && !ctx.session.liveBlockDraft && !ctx.session.blockStream) || !this.opts.onChannelLiveWatch) {
      return ctx.refuse("Live output is not available on this connection");
    }
    try { if (!(await this.opts.onChannelLiveWatch({ userId: ctx.session.user.id, channelId: ctx.channelId }))) ctx.refuse("Channel not found"); }
    catch (error) { this.sockets.sendFailure(ws, message.requestId, error, "Could not watch this Channel"); }
  }

  private async workingPresence(ws: WebSocket, message: Message<"user_working_presence">): Promise<void> {
    const ctx = this.channelRequestContext(ws, message);
    if (!ctx) return;
    const presence = parseWorkingPresenceInput(message.presence);
    if (!presence) return ctx.refuse("Invalid working presence payload");
    if (!this.opts.onHumanWorkingPresence) return ctx.refuse("Working presence is not available on this connection");
    try {
      if (!(await this.opts.onHumanWorkingPresence({
        userId: ctx.session.user.id, ...(ctx.session.user.name ? { userName: ctx.session.user.name } : {}), channelId: ctx.channelId, presence,
      }))) ctx.refuse("Channel not found");
    } catch (error) { this.sockets.sendFailure(ws, message.requestId, error, "Could not update working presence"); }
  }

  private async liveBlockDraft(ws: WebSocket, message: Message<"user_live_block_draft">): Promise<void> {
    const ctx = this.channelRequestContext(ws, message);
    if (!ctx) return;
    const draft = parseLiveBlockDraftInput(message.draft);
    if (!draft) return ctx.refuse("Invalid live block draft payload");
    if (!this.opts.onHumanLiveBlockDraft) return ctx.refuse("Live block drafts are not available on this connection");
    try {
      const err = planHumanLiveBlockDraftErrorMbt(await this.opts.onHumanLiveBlockDraft({
        userId: ctx.session.user.id, ...(ctx.session.user.name ? { userName: ctx.session.user.name } : {}), channelId: ctx.channelId, draft,
      }));
      if (err) ctx.refuse(err);
    } catch (error) { this.sockets.sendFailure(ws, message.requestId, error, "Could not update live block draft"); }
  }

  private showChannelAgents(
    ws: WebSocket, focus: object, userId: string, channelId: string, instanceLive: boolean, skipLocalReplay = false, onWatchAuthorized?: () => void,
  ): void {
    if (!this.opts.onChannelFocus) return;
    const current = () => this.focuses.get(ws) === focus && this.sockets.get(ws) !== undefined;
    const send = (message: HumanServerMessage) => {
      const session = this.sockets.get(ws);
      if (current() && session && humanSessionAcceptsFrame(session, message)) this.sockets.send(ws, message);
    };
    void this.opts.onChannelFocus({
      userId, channelId, send,
      ...(instanceLive && this.opts.onFocusLiveWatch ? {
        grantLiveWatch: ({ spaceId, instanceOwnerUserIds, canWrite }) => {
          if (!current()) return;
          onWatchAuthorized?.();
          this.opts.onFocusLiveWatch!({
            userId, channelId, spaceId, instanceOwnerUserIds,
            ...(canWrite !== undefined ? { canWrite } : {}), send, ...(skipLocalReplay ? { skipLocalReplay: true } : {}),
          });
        },
      } : {}),
    }).catch((error: unknown) => {
      console.warn("Agents of a focused Channel could not be shown", { errorCode: error instanceof Error ? error.name : "unknown" });
    });
  }

  private async handleDisconnected(session: Readonly<HumanRuntimeSession>, details: { code?: number; reason?: string; wasClean?: boolean }): Promise<void> {
    if (this.opts.onHumanDisconnected && !Array.from(this.sockets.entries()).some(([, active]) => active.user.id === session.user.id)) {
      this.opts.onHumanDisconnected(session.user.id);
    }
    await this.backend.disconnected(session, details);
  }
}

export function humanMessageCompatibility(message: HumanConnectMessage): ClientCompatibilityDecision {
  return evaluateClientCompatibility(humanCompatibilityIdentity(message.device?.client, message.device?.version, message.device?.protocolVersion, message.device?.platform));
}

export function humanSessionCompatibility(session: Readonly<HumanRuntimeSession>): ClientCompatibilityDecision {
  return evaluateClientCompatibility(humanCompatibilityIdentity(session.deviceClient, session.clientVersion, session.clientProtocolVersion, session.platform));
}

function humanCompatibilityIdentity(client: unknown, version: unknown, protocolVersion: unknown, platform: unknown): unknown {
  return { component: typeof client === "string" ? (humanCompatibilityComponentMbt(client) || undefined) : undefined, version, protocolVersion, platform };
}

export function humanChannelDeliveryFrame(
  input: HumanChannelLiveDeliveryInput, recipientUserId?: string,
): Extract<HumanServerMessage, { type: "channel_message_received" | "channel_message_updated" }> | undefined {
  const message = channelMessage(input);
  if (!message) return undefined;
  const inEnc = shieldJson(input);
  const msgEnc = shieldJson(message);
  const planned = unshieldValue(
    JSON.parse(planHumanChannelDeliveryFrameJson(inEnc.json, msgEnc.json, isChannelMessageUpdate(message), recipientUserId ?? "")) as
      | { ok: false } | { ok: true; frame: Extract<HumanServerMessage, { type: "channel_message_received" | "channel_message_updated" }> },
    inEnc.shielded || msgEnc.shielded,
  );
  return planned.ok ? planned.frame : undefined;
}

export type HumanChannelLiveDeliveryInput = ChannelMessageFrameInput & {
  deliveryKind?: "update";
  contentAuthority?: { protocolVersion: number; contentRevision: number };
  recipientUserIds: string[];
  recipientNotifications?: Array<{ userId: string; notification: import("@xmatrix/protocol").ChannelMessageNotification }>;
  clientMessageId?: string;
};
export type HumanChannelLiveDeliveryResult = { matched: number; delivered: number };

function humanSessionAcceptsFrame(session: HumanRuntimeSession, message: HumanServerMessage): boolean {
  return humanSessionAcceptsFrameMbt(sessionCapsMask(session), message.type);
}
