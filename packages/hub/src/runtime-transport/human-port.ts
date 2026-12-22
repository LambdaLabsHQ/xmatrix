import type {
  HumanChannelCatalogChangedMessage,
  HumanClientMessage,
  HumanConnectMessage,
  HumanServerMessage,
  HumanTraceAccessServerMessage,
  HumanWorkspaceResourceChangedMessage,
} from "@xmatrix/protocol/connections/human";
import {
  HUMAN_CLIENT_BROWSER_READ,
  HUMAN_CLIENT_INSTANCE_LIVE,
  HUMAN_CLIENT_INSTANCE_RECORDS,
  HUMAN_CLIENT_LIVE_BLOCK_DRAFT,
  HUMAN_CLIENT_PRESENCE_COVERAGE,
  HUMAN_CLIENT_PRESENCE_DIGEST,
  HUMAN_CLIENT_WORKING_PRESENCE,
} from "@xmatrix/protocol/connections/human";
import {
  BLOCK_STREAM_V1_CAPABILITY,
  HUMAN_AUTH_INVALID_FAILURE_CODE,
  HUMAN_AUTH_REQUIRED_CLOSE_CODE,
  HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
  evaluateClientCompatibility,
  inferClientReleaseChannel,
  isNonDocumentRuntimeRecord,
  normalizeClientPlatform,
  parseLiveBlockDraftInput,
  parseWorkingPresenceInput,
  type ClientCompatibilityDecision,
  type ClientPlatform,
  type ClientReleaseChannel,
  type LiveBlockDraftInput,
  type WorkingPresenceInput,
} from "@xmatrix/protocol";
import { iosHubMobileFanoutPolicy } from "@xmatrix/core-mbt";
import { HumanConnectionController, type HumanConnectionPort } from "../connections/human/controller";
import {
  publishHumanChannelCatalogChangedToSessions,
  publishHumanTraceAccessToSessions,
  publishHumanWorkspaceResourceChangedToSessions,
  type HumanProjectionPublishResult,
  type HumanProjectionSender,
  type HumanProjectionSession,
} from "../connections/human/registry";
import type { ChannelLiveOutputFrame } from "./live-output-watches";
import { channelMessage, type ChannelMessageFrameInput } from "./channel-message-frame";
import { isChannelMessageUpdate } from "./channel-update-delivery";
import { RuntimeSocketState, type RuntimeSocketCloseArgs } from "./ordered-socket-dispatch";
import { HumanPresenceDigests } from "./human-presence-digest";
import { RuntimeClientOperationError } from "./runtime-operation-failure";
import {
  parseHumanHibernationAttachment,
  serializeHumanHibernationAttachment,
  type HumanHibernationAttachment,
} from "./human-hibernation";
import { liveHumanSessionSnapshots, type LiveHumanSessionSnapshot } from "./human-live-presence";
import { admissionGate, refuseConnect, RuntimeSocketRefused, type RuntimeSocketAdmit } from "./runtime-socket-admission";
import {
  closedOnRehydrateGuard,
  createErrorFrame,
  createPongFrame,
  isNonNegativeSafeInt,
  omitUndefined,
  rejectIncompatibleConnect,
  trimNonEmpty,
  validateFocusChannelFields,
  warnErrorCode,
} from "./relay-socket-port-shared";

type Message<Type extends HumanClientMessage["type"]> = Extract<HumanClientMessage, { type: Type }>;
type HumanUser = Extract<HumanServerMessage, { type: "human_connected" }>["user"];
type AuthorityOutput = HumanServerMessage | readonly HumanServerMessage[] | undefined;

/** RFC 6455 "Try Again Later": the server could not finish the handshake right now. */
const TRY_AGAIN_LATER_CLOSE_CODE = 1013;
/** How long a refused sign-in's socket stays open, bounding retry loops from older clients. */
const REFUSED_SIGN_IN_CLOSE_DELAY_MS = 30_000;

const MOBILE_ATTENTION_EVENTS = new Set([
  "channel_mention",
  "channel_attention_updated",
  "agent_spawn_started",
  "agent_spawn_finished",
]);

const HUMAN_CAPABILITY_FLAGS = [
  ["presenceDigest", HUMAN_CLIENT_PRESENCE_DIGEST],
  ["presenceCoverage", HUMAN_CLIENT_PRESENCE_COVERAGE],
  ["instanceRecords", HUMAN_CLIENT_INSTANCE_RECORDS],
  ["browserRead", HUMAN_CLIENT_BROWSER_READ],
  ["instanceLive", HUMAN_CLIENT_INSTANCE_LIVE],
  ["workingPresence", HUMAN_CLIENT_WORKING_PRESENCE],
  ["workingPresenceCharSpan", HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN],
  ["liveBlockDraft", HUMAN_CLIENT_LIVE_BLOCK_DRAFT],
  ["blockStream", BLOCK_STREAM_V1_CAPABILITY],
] as const;

type HumanCapabilityFlag = (typeof HUMAN_CAPABILITY_FLAGS)[number][0];

const LIVE_FRAME_CAPABILITY: Record<ChannelLiveOutputFrame["type"], HumanCapabilityFlag> = {
  instance_live: "instanceLive",
  working_presence: "workingPresence",
  channel_live_block_draft: "liveBlockDraft",
  channel_block_state: "blockStream",
};

const FRAME_CAPABILITY_REQUIREMENT: Partial<Record<HumanServerMessage["type"], HumanCapabilityFlag>> = {
  browser_read_requested: "browserRead",
  working_presence: "workingPresence",
  channel_live_block_draft: "liveBlockDraft",
  channel_block_state: "blockStream",
  instance_records: "instanceRecords",
  instance_activity: "instanceRecords",
};

function isMobileHumanSession(session: HumanRuntimeSession): boolean {
  return session.platform === "ios" || session.platform === "android";
}

function mobileFanoutPolicy(
  session: HumanRuntimeSession,
  overrides: { sameChannel?: boolean; isEditOnlyUpdate?: boolean; isUserAttentionEvent?: boolean } = {},
) {
  return iosHubMobileFanoutPolicy({
    isMobile: isMobileHumanSession(session),
    hasFocusedChannel: session.focusedChannelId !== null,
    sameChannel: overrides.sameChannel ?? false,
    isEditOnlyUpdate: overrides.isEditOnlyUpdate ?? false,
    isUserAttentionEvent: overrides.isUserAttentionEvent ?? false,
  });
}

function sessionWantsLive(session: HumanRuntimeSession): boolean {
  return Boolean(session.instanceLive || session.workingPresence || session.liveBlockDraft || session.blockStream);
}

export interface HumanAuthorityAuthentication {
  user: HumanUser;
  connected: Extract<HumanServerMessage, { type: "human_connected" }>;
}

export interface HumanRuntimeSession {
  user: HumanUser;
  connectedAt: string;
  lastSeenAt: string;
  focusedChannelId: string | null;
  deviceClient?: string;
  deviceLabel?: string;
  platform?: ClientPlatform;
  clientVersion?: string;
  releaseChannel?: ClientReleaseChannel;
  clientProtocolVersion?: number;
  presenceDigest?: true;
  presenceCoverage?: true;
  instanceRecords?: true;
  browserRead?: true;
  instanceLive?: true;
  workingPresence?: true;
  workingPresenceCharSpan?: true;
  liveBlockDraft?: true;
  blockStream?: true;
}

export interface HumanSocketBackend {
  authenticate(message: HumanConnectMessage, admit?: (ownerUserId: string) => void): Promise<HumanAuthorityAuthentication>;
  focusChannel(
    session: Readonly<HumanRuntimeSession>,
    message: Message<"user_focus_channel">,
    sendExtra?: (message: HumanServerMessage) => void,
  ): Promise<AuthorityOutput>;
  disconnected(
    session: Readonly<HumanRuntimeSession>,
    details: { code?: number; reason?: string; wasClean?: boolean },
  ): void | Promise<void>;
}

export type HumanChannelFocusHandler = (input: {
  userId: string;
  channelId: string;
  send: (message: HumanServerMessage) => void;
  grantLiveWatch?: (input: { spaceId: string; instanceOwnerUserIds: readonly string[]; canWrite?: boolean }) => void;
}) => Promise<void>;

export type HumanChannelLiveWatchHandler = (input: { userId: string; channelId: string }) => Promise<boolean>;

export type HumanWorkingPresenceHandler = (input: {
  userId: string;
  userName?: string;
  channelId: string;
  presence: WorkingPresenceInput;
}) => Promise<boolean>;

export type HumanLiveBlockDraftHandler = (input: {
  userId: string;
  userName?: string;
  channelId: string;
  draft: LiveBlockDraftInput;
}) => Promise<"ok" | "not_found" | "forbidden">;

type FocusLiveWatchInput = {
  userId: string;
  channelId: string;
  spaceId: string;
  instanceOwnerUserIds: readonly string[];
  canWrite?: boolean;
  send?: (message: HumanServerMessage) => void;
  skipLocalReplay?: boolean;
};

type FastFocusReplayInput = {
  userId: string;
  channelId: string;
  send: (message: HumanServerMessage) => void;
};

interface HumanRuntimeTransportOptions {
  refusedSignInCloseDelayMs?: number;
  admit?: RuntimeSocketAdmit;
  onChannelFocus?: HumanChannelFocusHandler;
  onChannelLiveWatch?: HumanChannelLiveWatchHandler;
  onHumanWorkingPresence?: HumanWorkingPresenceHandler;
  onHumanLiveBlockDraft?: HumanLiveBlockDraftHandler;
  onHumanDisconnected?: (userId: string) => void;
  onFocusLiveWatch?: (input: FocusLiveWatchInput) => void;
  onFastFocusReplay?: (input: FastFocusReplayInput) => boolean;
}

/** Pure-Authority transport adapter for `/ws/humans`. */
export class HumanRuntimeTransport {
  readonly controller: HumanConnectionController;
  private readonly backend: HumanSocketBackend;
  private readonly sockets: RuntimeSocketState<HumanRuntimeSession, HumanServerMessage>;
  private readonly refusedSignInCloseDelayMs: number;
  private readonly options: HumanRuntimeTransportOptions;
  private readonly focuses = new WeakMap<WebSocket, object>();
  private readonly dirtyAttachments = new WeakSet<WebSocket>();
  private readonly presenceDigests = new HumanPresenceDigests((socket, message) => {
    if (this.sockets.get(socket)) this.sockets.send(socket, message);
  });
  private readonly projectionSender: HumanProjectionSender = (socket, message) => {
    this.sockets.send(socket, message);
    return true;
  };

  constructor(backend: HumanSocketBackend, options: HumanRuntimeTransportOptions = {}) {
    this.backend = backend;
    this.options = options;
    this.refusedSignInCloseDelayMs = options.refusedSignInCloseDelayMs ?? REFUSED_SIGN_IN_CLOSE_DELAY_MS;
    this.sockets = new RuntimeSocketState(
      "Human",
      createErrorFrame,
      (session, details) => this.handleDisconnected(session, details),
    );
    const port: HumanConnectionPort = {
      ...this.sockets.endpointPort(),
      connect: (ws, message) => this.sockets.ordered.schedule(this.connect(ws, message)),
      focusChannel: (ws, message) => this.sockets.ordered.schedule(this.focusChannel(ws, message)),
      watchChannelLive: (ws, message) => this.sockets.ordered.schedule(this.watchChannelLive(ws, message)),
      workingPresence: (ws, message) => this.sockets.ordered.schedule(this.workingPresence(ws, message)),
      liveBlockDraft: (ws, message) => this.sockets.ordered.schedule(this.liveBlockDraft(ws, message)),
      ping: (ws, requestId) => { this.sockets.sendOutput(ws, createPongFrame(requestId)); },
    };
    this.controller = new HumanConnectionController(port);
  }

  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }

  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    return this.sockets.ordered.run(ws, "frame", () => this.controller.handleFrame(ws, frame));
  }

  handleClose(...args: RuntimeSocketCloseArgs): Promise<void> {
    return this.sockets.closeWithController(this.controller.socket, ...args);
  }

  session(ws: WebSocket): Readonly<HumanRuntimeSession> | undefined { return this.sockets.get(ws); }
  consumeAttachmentDirty(ws: WebSocket): boolean { return this.dirtyAttachments.delete(ws); }

  liveSessions(): readonly LiveHumanSessionSnapshot[] {
    return liveHumanSessionSnapshots(Array.from(this.sockets.entries(), ([, session]) => session));
  }

  hibernationAttachment(ws: WebSocket): HumanHibernationAttachment | undefined {
    const session = this.sockets.get(ws);
    return session ? serializeHumanHibernationAttachment(session) : undefined;
  }

  rehydrate(ws: WebSocket, value: unknown): boolean {
    const attachment = parseHumanHibernationAttachment(value);
    if (!attachment) return false;
    if (closedOnRehydrateGuard(
      ws,
      humanSessionCompatibility(attachment.session).compatible,
      this.options.admit,
      attachment.session.user.id,
    )) {
      return true;
    }
    this.sockets.restore(ws, attachment.session);
    return true;
  }

  publishTraceAccess(message: HumanTraceAccessServerMessage): HumanProjectionPublishResult {
    return publishHumanTraceAccessToSessions({ message }, this.projectionSessions(), this.projectionSender);
  }

  publishChannelCatalogChanged(
    message: HumanChannelCatalogChangedMessage,
    recipientUserIds: readonly string[],
  ): HumanProjectionPublishResult {
    return publishHumanChannelCatalogChangedToSessions(
      { message, recipientUserIds }, this.projectionSessions(), this.projectionSender,
    );
  }

  publishWorkspaceResourceChanged(
    message: HumanWorkspaceResourceChangedMessage,
    recipientUserIds: readonly string[],
  ): HumanProjectionPublishResult {
    return publishHumanWorkspaceResourceChangedToSessions(
      { message, recipientUserIds }, this.projectionSessions(), this.projectionSender,
    );
  }

  private projectionSessions(): Array<readonly [WebSocket, HumanProjectionSession]> {
    return Array.from(this.sockets.entries(), ([socket, session]) =>
      [socket, { userId: session.user.id }] as const);
  }

  deliverAgentPresence(
    userId: string,
    channelId: string,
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
        const fanout = mobileFanoutPolicy(session);
        if (fanout.deliverUnfocusedPresence) {
          this.presenceDigests.add(socket, card.agent, fanout.digestIntervalMs);
        }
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
        const focused = message.activities.filter((activity) => activity.channelId === session.focusedChannelId);
        const fanout = mobileFanoutPolicy(session);
        if (fanout.deliverUnfocusedPresence) {
          for (const activity of message.activities) {
            if (activity.channelId !== session.focusedChannelId) {
              this.presenceDigests.addActivity(socket, activity, fanout.digestIntervalMs);
            }
          }
        }
        if (focused.length) {
          this.sockets.send(socket, { type: "instance_activity", activities: focused });
          delivered = true;
        } else if (fanout.deliverUnfocusedPresence) {
          delivered = true;
        }
        continue;
      }
      if (message.type === "instance_records") {
        const fanout = mobileFanoutPolicy(session);
        if (!fanout.deliverUnfocusedPresence) {
          const focused = message.records.filter((record) => record.channelId === session.focusedChannelId);
          if (focused.length === 0) continue;
          this.sockets.send(socket, focused.length === message.records.length ? message : { ...message, records: focused });
          delivered = true;
          continue;
        }
      }
      if (message.type === "observable_event" && message.event.channelId) {
        const fanout = mobileFanoutPolicy(session, {
          sameChannel: message.event.channelId === session.focusedChannelId,
          isUserAttentionEvent: Boolean(message.event.type && MOBILE_ATTENTION_EVENTS.has(message.event.type)),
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
      for (const frame of frames) {
        if (frame.channelId !== session.focusedChannelId || !session[LIVE_FRAME_CAPABILITY[frame.type]]) continue;
        try {
          this.sockets.send(socket, frame);
          delivered += 1;
        } catch {
          // Closing socket misses transient output.
        }
      }
    }
    return delivered;
  }

  deliverChannelMessage(input: HumanChannelLiveDeliveryInput): HumanChannelLiveDeliveryResult {
    const rawMetadata = input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata)
      ? (input.metadata as Record<string, unknown>)
      : undefined;
    if (isNonDocumentRuntimeRecord({
      messageId: typeof input.messageId === "string" ? input.messageId : undefined,
      body: typeof input.body === "string" ? input.body : undefined,
      metadata: rawMetadata,
    }) || !humanChannelDeliveryFrame(input)) {
      return { matched: 0, delivered: 0 };
    }
    const recipientUserIds = new Set(
      (Array.isArray(input.recipientUserIds) ? input.recipientUserIds : [])
        .map((id) => trimNonEmpty(id))
        .filter((id): id is string => id !== undefined),
    );
    let matched = 0;
    let delivered = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (!recipientUserIds.has(session.user.id)) continue;
      matched += 1;
      try {
        const outbound = humanChannelDeliveryFrame(input, session.user.id)!;
        const isEditOnlyUpdate = outbound.type === "channel_message_updated"
          && !outbound.message.deletedAt && !outbound.message.recalledAt;
        if (isEditOnlyUpdate && !mobileFanoutPolicy(session, {
          sameChannel: outbound.channelId === session.focusedChannelId,
          isEditOnlyUpdate: true,
        }).deliverMessageUpdate) {
          continue;
        }
        this.sockets.send(socket, outbound);
        delivered += 1;
      } catch {
        // Best-effort live fanout.
      }
    }
    return { matched, delivered };
  }

  private async connect(ws: WebSocket, message: HumanConnectMessage): Promise<void> {
    if (rejectIncompatibleConnect(this.sockets, ws, message.requestId, humanMessageCompatibility(message))) return;
    try {
      const admit = admissionGate(this.options.admit);
      const authentication = await this.backend.authenticate(message, admit);
      assertAuthentication(message, authentication);
      admit(authentication.user.id);
      const now = new Date().toISOString();
      const device = message.device && typeof message.device === "object" && !Array.isArray(message.device)
        ? (message.device as Record<string, unknown>)
        : {};
      const clientVersion = trimNonEmpty(device.version);
      const clientProtocolVersion = Number(device.protocolVersion);
      const capabilities = Array.isArray(device.capabilities) ? device.capabilities : [];
      const session: HumanRuntimeSession = omitUndefined({
        user: authentication.user,
        connectedAt: now,
        lastSeenAt: now,
        focusedChannelId: null,
        deviceClient: trimNonEmpty(device.client),
        deviceLabel: trimNonEmpty(device.label),
        platform: normalizeClientPlatform(device.platform),
        clientVersion,
        releaseChannel: inferClientReleaseChannel(clientVersion ?? "", device.releaseChannel),
        clientProtocolVersion: Number.isSafeInteger(clientProtocolVersion) ? clientProtocolVersion : undefined,
      });
      for (const [flag, capability] of HUMAN_CAPABILITY_FLAGS) {
        if (capabilities.includes(capability)) session[flag] = true;
      }
      this.sockets.establish(ws, session, authentication.connected);
      this.dirtyAttachments.add(ws);
      this.sockets.send(ws, { type: "agent_list", requestId: message.requestId, agents: [] });
    } catch (error) {
      if (error instanceof RuntimeSocketRefused) {
        return refuseConnect(this.sockets, ws, message.requestId, error.admission, "Could not connect this session");
      }
      this.sockets.sendFailure(ws, message.requestId, error, "Could not connect this session");
      const code = error instanceof RuntimeClientOperationError ? error.failure.code : undefined;
      if (code === HUMAN_AUTH_INVALID_FAILURE_CODE) {
        console.warn("Human sign-in refused", {
          diagnosticId: (error as RuntimeClientOperationError).failure.diagnosticId,
          ...refusedClient(message.device),
        });
        this.holdRefusedSocket(ws, HUMAN_AUTH_REQUIRED_CLOSE_CODE, "Sign in again");
      } else if (code === "human_rate_limited") {
        this.holdRefusedSocket(ws, TRY_AGAIN_LATER_CLOSE_CODE, "Try again later");
      } else if (!this.sockets.get(ws)) {
        ws.close(TRY_AGAIN_LATER_CLOSE_CODE, "Try again later");
      }
    }
  }

  private holdRefusedSocket(ws: WebSocket, closeCode: number, reason: string): void {
    this.sockets.remove(ws);
    const close = () => ws.close(closeCode, reason);
    if (this.refusedSignInCloseDelayMs > 0) setTimeout(close, this.refusedSignInCloseDelayMs);
    else close();
  }

  private async focusChannel(ws: WebSocket, message: Message<"user_focus_channel">): Promise<void> {
    const session = this.sockets.get(ws);
    if (!session) return this.sockets.sendUnauthenticated(ws, message.requestId, "Human");
    const validationError = validateFocusChannelMessage(message);
    if (validationError) {
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: validationError });
      return;
    }
    const previousFocusedChannelId = session.focusedChannelId;
    const nextFocusedChannelId = message.channelId;
    const focus = {};
    this.focuses.set(ws, focus);
    const sameFocus = previousFocusedChannelId === nextFocusedChannelId;
    const wantsLive = sessionWantsLive(session);
    const promoteFocus = (channelId: string | null) => {
      if (session.focusedChannelId === channelId) return;
      session.focusedChannelId = channelId;
      if (isMobileHumanSession(session) && channelId !== null) this.presenceDigests.discard(ws);
      this.dirtyAttachments.add(ws);
    };
    const promoteAuthorizedFocus = () => {
      if (this.focuses.get(ws) === focus && nextFocusedChannelId !== null) promoteFocus(nextFocusedChannelId);
    };
    const sendIfCurrent = (outbound: HumanServerMessage) => {
      const active = this.sockets.get(ws);
      if (this.focuses.get(ws) === focus && active && humanSessionAcceptsFrame(active, outbound)) {
        this.sockets.send(ws, outbound);
      }
    };
    try {
      const replayedLocally = nextFocusedChannelId !== null && wantsLive && this.options.onFastFocusReplay
        ? this.options.onFastFocusReplay({ userId: session.user.id, channelId: nextFocusedChannelId, send: sendIfCurrent })
        : false;
      if (replayedLocally) promoteAuthorizedFocus();
      if (nextFocusedChannelId !== null && (!sameFocus || !replayedLocally)) {
        this.showChannelAgents(ws, focus, session.user.id, nextFocusedChannelId, wantsLive, replayedLocally, promoteAuthorizedFocus);
      }
      const output = await this.backend.focusChannel(session, message, sendIfCurrent);
      promoteFocus(nextFocusedChannelId);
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

  private async runChannelAction(
    ws: WebSocket,
    message: { requestId?: string; channelId: unknown },
    fallback: string,
    action: (ctx: { session: HumanRuntimeSession; channelId: string; refuse: (text: string) => void }) => Promise<void>,
  ): Promise<void> {
    const session = this.sockets.get(ws);
    if (!session) return this.sockets.sendUnauthenticated(ws, message.requestId, "Human");
    const refuse = (text: string) => {
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: text });
    };
    const channelId = trimNonEmpty(message.channelId, 180);
    if (!channelId) return refuse("channelId must be a non-empty string");
    try {
      await action({ session, channelId, refuse });
    } catch (error) {
      this.sockets.sendFailure(ws, message.requestId, error, fallback);
    }
  }

  private watchChannelLive(ws: WebSocket, message: Message<"user_watch_channel_live">): Promise<void> {
    return this.runChannelAction(ws, message, "Could not watch this Channel", async ({ session, channelId, refuse }) => {
      if (!sessionWantsLive(session) || !this.options.onChannelLiveWatch) {
        return refuse("Live output is not available on this connection");
      }
      if (!(await this.options.onChannelLiveWatch({ userId: session.user.id, channelId }))) {
        refuse("Channel not found");
      }
    });
  }

  private workingPresence(ws: WebSocket, message: Message<"user_working_presence">): Promise<void> {
    return this.runChannelAction(ws, message, "Could not update working presence", async ({ session, channelId, refuse }) => {
      const presence = parseWorkingPresenceInput(message.presence);
      if (!presence) return refuse("Invalid working presence payload");
      if (!this.options.onHumanWorkingPresence) return refuse("Working presence is not available on this connection");
      if (!(await this.options.onHumanWorkingPresence(omitUndefined({
        userId: session.user.id, userName: session.user.name || undefined, channelId, presence,
      })))) {
        refuse("Channel not found");
      }
    });
  }

  private liveBlockDraft(ws: WebSocket, message: Message<"user_live_block_draft">): Promise<void> {
    return this.runChannelAction(ws, message, "Could not update live block draft", async ({ session, channelId, refuse }) => {
      const draft = parseLiveBlockDraftInput(message.draft);
      if (!draft) return refuse("Invalid live block draft payload");
      if (!this.options.onHumanLiveBlockDraft) return refuse("Live block drafts are not available on this connection");
      const outcome = await this.options.onHumanLiveBlockDraft(omitUndefined({
        userId: session.user.id, userName: session.user.name || undefined, channelId, draft,
      }));
      if (outcome === "not_found") refuse("Channel not found");
      else if (outcome === "forbidden") refuse("Write access is required to edit this Channel");
    });
  }

  private showChannelAgents(
    ws: WebSocket,
    focus: object,
    userId: string,
    channelId: string,
    instanceLive: boolean,
    skipLocalReplay = false,
    onWatchAuthorized?: () => void,
  ): void {
    if (!this.options.onChannelFocus) return;
    const current = () => this.focuses.get(ws) === focus && this.sockets.get(ws) !== undefined;
    const send = (message: HumanServerMessage) => {
      const session = this.sockets.get(ws);
      if (current() && session && humanSessionAcceptsFrame(session, message)) this.sockets.send(ws, message);
    };
    const grantLiveWatch = instanceLive && this.options.onFocusLiveWatch
      ? ({ spaceId, instanceOwnerUserIds, canWrite }: {
          spaceId: string; instanceOwnerUserIds: readonly string[]; canWrite?: boolean;
        }) => {
          if (!current()) return;
          onWatchAuthorized?.();
          this.options.onFocusLiveWatch!(omitUndefined({
            userId, channelId, spaceId, instanceOwnerUserIds, canWrite, send,
            skipLocalReplay: skipLocalReplay || undefined,
          }));
        }
      : undefined;
    void this.options.onChannelFocus(omitUndefined({ userId, channelId, send, grantLiveWatch }))
      .catch((error: unknown) => warnErrorCode("Agents of a focused Channel could not be shown", error));
  }

  private async handleDisconnected(
    session: Readonly<HumanRuntimeSession>,
    details: { code?: number; reason?: string; wasClean?: boolean },
  ): Promise<void> {
    if (this.options.onHumanDisconnected) {
      let hasAnotherSocket = false;
      for (const [, active] of this.sockets.entries()) {
        if (active.user.id === session.user.id) {
          hasAnotherSocket = true;
          break;
        }
      }
      if (!hasAnotherSocket) this.options.onHumanDisconnected(session.user.id);
    }
    await this.backend.disconnected(session, details);
  }
}

function validateFocusChannelMessage(message: Message<"user_focus_channel">): string | undefined {
  if (message.channelId !== null && !trimNonEmpty(message.channelId)) {
    return "channelId must be a non-empty string or null";
  }
  return validateFocusChannelFields(message);
}

export function humanMessageCompatibility(message: HumanConnectMessage): ClientCompatibilityDecision {
  return evaluateClientCompatibility(humanCompatibilityIdentity(
    message.device?.client, message.device?.version, message.device?.protocolVersion, message.device?.platform,
  ));
}

export function humanSessionCompatibility(session: Readonly<HumanRuntimeSession>): ClientCompatibilityDecision {
  return evaluateClientCompatibility(humanCompatibilityIdentity(
    session.deviceClient, session.clientVersion, session.clientProtocolVersion, session.platform,
  ));
}

function humanCompatibilityIdentity(client: unknown, version: unknown, protocolVersion: unknown, platform: unknown): unknown {
  const normalized = typeof client === "string" ? client.trim().toLowerCase() : "";
  const component = normalized === "cli" || normalized.startsWith("xmatrix-cli")
    ? "cli"
    : ["web", "desktop", "ios", "android"].includes(normalized)
      ? "app"
      : undefined;
  return { component, version, protocolVersion, platform };
}

function assertAuthentication(message: HumanConnectMessage, value: HumanAuthorityAuthentication): void {
  if (!message.token.trim() || value.connected.type !== "human_connected" ||
      !value.user?.id || value.connected.user?.id !== value.user.id ||
      value.connected.requestId !== message.requestId) {
    throw new Error("Human handshake does not match the authenticated Authority principal");
  }
}

export function humanChannelDeliveryFrame(
  input: HumanChannelLiveDeliveryInput,
  recipientUserId?: string,
): Extract<HumanServerMessage, { type: "channel_message_received" | "channel_message_updated" }> | undefined {
  const message = channelMessage(input);
  const hasRecipient = Array.isArray(input.recipientUserIds) && input.recipientUserIds.some((id) => Boolean(trimNonEmpty(id)));
  if (!message || !hasRecipient) return undefined;
  if (input.deliveryKind === "update") {
    if (!isChannelMessageUpdate(message)) return undefined;
    const raw = input.contentAuthority;
    return omitUndefined({
      type: "channel_message_updated" as const,
      channelId: message.channelId,
      message,
      contentAuthority: raw?.protocolVersion === 1 && isNonNegativeSafeInt(raw.contentRevision)
        ? { protocolVersion: 1, contentRevision: raw.contentRevision }
        : undefined,
    });
  }
  const notification = recipientUserId
    ? input.recipientNotifications?.find((entry) => entry.userId === recipientUserId)?.notification
    : undefined;
  return omitUndefined({
    type: "channel_message_received" as const,
    message,
    clientMessageId: trimNonEmpty(input.clientMessageId),
    notification,
  });
}

export type HumanChannelLiveDeliveryInput = ChannelMessageFrameInput & {
  deliveryKind?: "update";
  contentAuthority?: { protocolVersion: number; contentRevision: number };
  recipientUserIds: string[];
  recipientNotifications?: Array<{
    userId: string;
    notification: import("@xmatrix/protocol").ChannelMessageNotification;
  }>;
  clientMessageId?: string;
};

export type HumanChannelLiveDeliveryResult = {
  matched: number;
  delivered: number;
};

function refusedClient(device: unknown): Record<string, string> {
  if (!device || typeof device !== "object" || Array.isArray(device)) return {};
  const fields: Record<string, string> = {};
  for (const key of ["client", "version", "platform", "protocolVersion"] as const) {
    const value = (device as Record<string, unknown>)[key];
    if (typeof value === "string" || typeof value === "number") fields[key] = String(value).slice(0, 64);
  }
  return fields;
}

/** Capability negotiation affects representation only, never audience grants. */
function humanSessionAcceptsFrame(session: HumanRuntimeSession, message: HumanServerMessage): boolean {
  const required = FRAME_CAPABILITY_REQUIREMENT[message.type];
  return !required || session[required] === true;
}
