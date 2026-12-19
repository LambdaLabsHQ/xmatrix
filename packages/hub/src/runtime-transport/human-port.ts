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
  HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
  inferClientReleaseChannel,
  isNonDocumentRuntimeRecord,
  normalizeClientPlatform,
  parseLiveBlockDraftInput,
  parseWorkingPresenceInput,
  type ClientPlatform,
  type ClientReleaseChannel,
  type LiveBlockDraftInput,
  type WorkingPresenceInput,
} from "@xmatrix/protocol";
import type { ChannelLiveOutputFrame } from "./live-output-watches";
import {
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE,
  HUMAN_AUTH_INVALID_FAILURE_CODE,
  HUMAN_AUTH_REQUIRED_CLOSE_CODE,
  evaluateClientCompatibility,
  type ClientCompatibilityDecision,
} from "@xmatrix/protocol";
import {
  channelMessage,
  type ChannelMessageFrameInput,
} from "./channel-message-frame";
import { isChannelMessageUpdate } from "./channel-update-delivery";

import {
  HumanConnectionController,
  type HumanConnectionPort,
} from "../connections/human/controller";
import type { HumanProjectionPublishResult, HumanProjectionSender, HumanProjectionSession } from "../connections/human/registry";
import { publishHumanChannelCatalogChangedToSessions, publishHumanTraceAccessToSessions, publishHumanWorkspaceResourceChangedToSessions } from "../connections/human/registry";
import { RuntimeSocketState } from "./ordered-socket-dispatch";
import { iosHubMobileFanoutPolicy } from "@xmatrix/core-mbt";
import { HumanPresenceDigests } from "./human-presence-digest";
import { RuntimeClientOperationError } from "./runtime-operation-failure";
import {
  parseHumanHibernationAttachment,
  serializeHumanHibernationAttachment,
  type HumanHibernationAttachment,
} from "./human-hibernation";
import {
  liveHumanSessionSnapshots,
  type LiveHumanSessionSnapshot,
} from "./human-live-presence";
import { admissionGate, closedIfRefused, refuseConnect, RuntimeSocketRefused, type RuntimeSocketAdmit } from "./runtime-socket-admission";

type Message<Type extends HumanClientMessage["type"]> = Extract<
  HumanClientMessage,
  { type: Type }
>;
type HumanUser = Extract<HumanServerMessage, { type: "human_connected" }>["user"];
type AuthorityOutput = HumanServerMessage | readonly HumanServerMessage[] | undefined;
/** RFC 6455 "Try Again Later": the server could not finish the handshake right now. */
const TRY_AGAIN_LATER_CLOSE_CODE = 1013;
/** How long a refused sign-in's socket stays open, bounding how fast a client that redials only on close can retry. */
const REFUSED_SIGN_IN_CLOSE_DELAY_MS = 30_000;

/** Mobile clients (iOS/Android) show one surface at a time with no desktop sidebar. */
function isMobileHumanSession(session: HumanRuntimeSession): boolean {
  return session.platform === "ios" || session.platform === "android";
}

/** User-level observable events that remain relevant on mobile even outside the focused channel. */
function isMobileGlobalAttentionEvent(type: string | undefined): boolean {
  return type === "channel_mention"
    || type === "channel_attention_updated"
    || type === "agent_spawn_started"
    || type === "agent_spawn_finished";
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
  /** Coarse normalized platform enum (`macos | windows | linux | ios | android`), never raw fingerprints. */
  platform?: ClientPlatform;
  clientVersion?: string;
  /** Coarse release track (`stable | beta | dev`) for ephemeral session alignment only. */
  releaseChannel?: ClientReleaseChannel;
  clientProtocolVersion?: number;
  /** The client takes Agent presence for conversations it is not showing as a once-a-second digest. */
  presenceDigest?: true;
  /** The client reads `presenceCoverage`, so it may be sent Channel snapshots that speak only for Agents. */
  presenceCoverage?: true;
  /** Self-contained Instance facts and separate transient work frames. */
  instanceRecords?: true;
  /** The Chrome extension's side panel: it reads pages for the person's Agents (browser-read.ts). */
  browserRead?: true;
  /** The client shows what the Agents of the Channel it is showing write, as they write it. */
  instanceLive?: true;
  /** The client consumes unified `working_presence` frames (Agents and Humans). */
  workingPresence?: true;
  /** The client consumes character-exact `working_presence` spans (`charOffset`/`charEnd`). */
  workingPresenceCharSpan?: true;
  /** The client consumes real-time transient `channel_live_block_draft` frames. */
  liveBlockDraft?: true;
  /** The client consumes unified monotonic `channel_block_state` frames (`block_stream_v1`). */
  blockStream?: true;
}

/**
 * Abstract typed Authority boundary. Concrete HTTP/DO dispatch belongs to the
 * Worker composition root; this transport cannot obtain or fall back to a
 * legacy authority binding.
 */
export interface HumanSocketBackend {
  /**
   * `admit` is called once the credential names its account, before anything
   * is counted or written, and throws when this cell may not hold the socket.
   */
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

/**
 * A person opened a Channel on one socket: `send` reaches that socket, which
 * a newly opened app shows the Channel's Agents from at once, not at their
 * next report. It runs beside the socket's frames, never ahead of the next.
 */
export type HumanChannelFocusHandler = (input: {
  userId: string;
  channelId: string;
  send: (message: HumanServerMessage) => void;
  /** Present when the focused socket shows live output: reuses the focus read to start the watch at once. */
  grantLiveWatch?: (input: { spaceId: string; instanceOwnerUserIds: readonly string[]; canWrite?: boolean }) => void;
}) => Promise<void>;

/**
 * A person asks to watch what a Channel's Agents write. Resolves true once the
 * watch is granted, false when this person may not read the Channel; the
 * handler decides that against the authority each time it is asked.
 */
export type HumanChannelLiveWatchHandler = (input: { userId: string; channelId: string }) => Promise<boolean>;

/** A person reports their working cursor in a Channel; Hub binds `actor` from the authenticated user. */
export type HumanWorkingPresenceHandler = (input: {
  userId: string;
  userName?: string;
  channelId: string;
  presence: WorkingPresenceInput;
}) => Promise<boolean>;

/** A person streams a real-time transient block draft; Hub binds `actor` from the authenticated user. */
export type HumanLiveBlockDraftHandler = (input: {
  userId: string;
  userName?: string;
  channelId: string;
  draft: LiveBlockDraftInput;
}) => Promise<"ok" | "not_found" | "forbidden">;

/** Pure-Authority transport adapter for `/ws/humans`. */
export class HumanRuntimeTransport {
  readonly controller: HumanConnectionController;
  private readonly backend: HumanSocketBackend;
  private readonly sockets: RuntimeSocketState<HumanRuntimeSession, HumanServerMessage>;
  private readonly refusedSignInCloseDelayMs: number;
  private readonly admit?: RuntimeSocketAdmit;
  private readonly onChannelFocus?: HumanChannelFocusHandler;
  private readonly onChannelLiveWatch?: HumanChannelLiveWatchHandler;
  private readonly onHumanWorkingPresence?: HumanWorkingPresenceHandler;
  private readonly onHumanLiveBlockDraft?: HumanLiveBlockDraftHandler;
  private readonly onHumanDisconnected?: (userId: string) => void;
  private readonly onFocusLiveWatch?: (input: {
    userId: string;
    channelId: string;
    spaceId: string;
    instanceOwnerUserIds: readonly string[];
    canWrite?: boolean;
    send?: (message: HumanServerMessage) => void;
    skipLocalReplay?: boolean;
  }) => void;
  private readonly onFastFocusReplay?: (input: {
    userId: string;
    channelId: string;
    send: (message: HumanServerMessage) => void;
  }) => boolean;
  /** Each socket's latest focus: what a focus started is shown only while it is still the latest. */
  private readonly focuses = new WeakMap<WebSocket, object>();
  /** Sockets whose persisted hibernation attachment changed on the last frame. */
  private readonly dirtyAttachments = new WeakSet<WebSocket>();
  private readonly presenceDigests = new HumanPresenceDigests((socket, message) => {
    if (this.sockets.get(socket)) this.sockets.send(socket, message);
  });
  private readonly projectionSender: HumanProjectionSender = (socket, message) => {
    this.sockets.send(socket, message);
    return true;
  };

  constructor(backend: HumanSocketBackend, options?: {
    refusedSignInCloseDelayMs?: number;
    /** Whether this cell may hold a socket of the account it authenticated as. */
    admit?: RuntimeSocketAdmit;
    onChannelFocus?: HumanChannelFocusHandler;
    onChannelLiveWatch?: HumanChannelLiveWatchHandler;
    onHumanWorkingPresence?: HumanWorkingPresenceHandler;
    onHumanLiveBlockDraft?: HumanLiveBlockDraftHandler;
    onHumanDisconnected?: (userId: string) => void;
    onFocusLiveWatch?: (input: {
      userId: string;
      channelId: string;
      spaceId: string;
      instanceOwnerUserIds: readonly string[];
      canWrite?: boolean;
      send?: (message: HumanServerMessage) => void;
      skipLocalReplay?: boolean;
    }) => void;
    onFastFocusReplay?: (input: {
      userId: string;
      channelId: string;
      send: (message: HumanServerMessage) => void;
    }) => boolean;
  }) {
    this.backend = backend;
    this.refusedSignInCloseDelayMs = options?.refusedSignInCloseDelayMs ?? REFUSED_SIGN_IN_CLOSE_DELAY_MS;
    this.admit = options?.admit;
    this.onChannelFocus = options?.onChannelFocus;
    this.onChannelLiveWatch = options?.onChannelLiveWatch;
    this.onHumanWorkingPresence = options?.onHumanWorkingPresence;
    this.onHumanLiveBlockDraft = options?.onHumanLiveBlockDraft;
    this.onHumanDisconnected = options?.onHumanDisconnected;
    this.onFocusLiveWatch = options?.onFocusLiveWatch;
    this.onFastFocusReplay = options?.onFastFocusReplay;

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
      ping: (ws, requestId) => {
        this.sockets.sendOutput(ws, {
          type: "pong",
          requestId,
          ts: new Date().toISOString(),
        });
      },
    };
    this.controller = new HumanConnectionController(port);
  }

  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }
  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    return this.sockets.ordered.run(ws, "frame", () => this.controller.handleFrame(ws, frame));
  }
  handleClose(ws: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void> {
    return this.sockets.ordered.run(ws, "close", () => this.controller.socket.handleClose(ws, code, reason, wasClean), false);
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
    const compatibility = humanSessionCompatibility(attachment.session);
    if (!compatibility.compatible) {
      ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
      return true;
    }
    if (closedIfRefused(ws, this.admit, attachment.session.user.id)) return true;
    this.sockets.restore(ws, attachment.session);
    return true;
  }
  publishTraceAccess(message: HumanTraceAccessServerMessage): HumanProjectionPublishResult {
    const sessions = Array.from(this.sockets.entries(), ([socket, session]) =>
      [socket, { userId: session.user.id }] as const);
    return publishHumanTraceAccessToSessions({ message }, sessions, (socket, outbound) => {
      this.sockets.send(socket, outbound);
      return true;
    });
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
  /**
   * An Agent's status report for one conversation. A socket showing that
   * conversation, or one that cannot take digests, gets the Agent card and the
   * whole Channel at once, as before. Every other socket of the user gets only
   * the card, in its next once-a-second `presence_digest`, where a newer card
   * for the same Agent and Instances replaces it. Many working Agents then
   * cost each such socket one frame a second, not one per report.
   */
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
        // Z3-proved mobile fanout policy: drop unfocused presence completely while
        // focused inside a channel (0 bytes, 0 radio wakeups); coalesce at 5s on Flow list.
        const fanout = iosHubMobileFanoutPolicy({
          isMobile: isMobileHumanSession(session),
          hasFocusedChannel: session.focusedChannelId !== null,
          sameChannel: false,
          isEditOnlyUpdate: false,
          isUserAttentionEvent: false,
        });
        if (!fanout.deliverUnfocusedPresence) continue;
        this.presenceDigests.add(socket, card.agent, fanout.digestIntervalMs);
      }
    }
    return delivered;
  }

  /**
   * A Channel snapshot from an Agent presence change. It speaks only for the
   * Channel's Agents, so only a socket that reads `presenceCoverage` takes it;
   * any other would read it as the people having left, and learns the change
   * from the Agent's card instead.
   */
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
        const focused = message.activities.filter(activity => activity.channelId === session.focusedChannelId);
        const fanout = iosHubMobileFanoutPolicy({
          isMobile: isMobileHumanSession(session),
          hasFocusedChannel: session.focusedChannelId !== null,
          sameChannel: false,
          isEditOnlyUpdate: false,
          isUserAttentionEvent: false,
        });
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
      if (message.type === "instance_records" && isMobileHumanSession(session) && session.focusedChannelId !== null) {
        // Z3-proved mobile fanout policy: a phone inside one Channel takes no other
        // Channel's Instance facts (0 bytes, 0 radio wakeups); returning to the list
        // reconciles them once over HTTP.
        const fanout = iosHubMobileFanoutPolicy({
          isMobile: true,
          hasFocusedChannel: true,
          sameChannel: false,
          isEditOnlyUpdate: false,
          isUserAttentionEvent: false,
        });
        if (!fanout.deliverUnfocusedPresence) {
          const focused = message.records.filter(record => record.channelId === session.focusedChannelId);
          if (focused.length === 0) continue;
          this.sockets.send(socket, focused.length === message.records.length ? message : { ...message, records: focused });
          delivered = true;
          continue;
        }
      }
      if (message.type === "observable_event" && message.event.channelId) {
        const fanout = iosHubMobileFanoutPolicy({
          isMobile: isMobileHumanSession(session),
          hasFocusedChannel: session.focusedChannelId !== null,
          sameChannel: message.event.channelId === session.focusedChannelId,
          isEditOnlyUpdate: false,
          isUserAttentionEvent: isMobileGlobalAttentionEvent(message.event.type),
        });
        if (!fanout.deliverObservableEvent) continue;
      }
      this.sockets.send(socket, message);
      delivered = true;
    }
    return delivered;
  }

  /**
   * Live output and working-cursor frames for one person holding a current watch.
   * Each frame goes only to a socket that declared the matching capability and
   * shows the frame's Channel now.
   */
  deliverInstanceLive(userId: string, frames: readonly ChannelLiveOutputFrame[]): number {
    let delivered = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.user.id !== userId || session.focusedChannelId === null) continue;
      for (const frame of frames) {
        if (frame.channelId !== session.focusedChannelId) continue;
        if (frame.type === "instance_live" && !session.instanceLive) continue;
        if (frame.type === "working_presence" && !session.workingPresence) continue;
        if (frame.type === "channel_live_block_draft" && !session.liveBlockDraft) continue;
        if (frame.type === "channel_block_state" && !session.blockStream) continue;
        try {
          this.sockets.send(socket, frame);
          delivered += 1;
        } catch {
          // A closing socket misses what was being written; nothing is owed to it.
        }
      }
    }
    return delivered;
  }

  /**
   * CORE_ACTIVE live fanout for committed channel messages. Recipients are the
   * exact user ids Authority authorized for the channel (Room sendToChannelUserSubscribers).
   */
  deliverChannelMessage(input: HumanChannelLiveDeliveryInput): HumanChannelLiveDeliveryResult {
    const rawMetadata = input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata)
      ? (input.metadata as Record<string, unknown>)
      : undefined;
    if (isNonDocumentRuntimeRecord({
      messageId: typeof input.messageId === "string" ? input.messageId : undefined,
      body: typeof input.body === "string" ? input.body : undefined,
      metadata: rawMetadata,
    })) {
      return { matched: 0, delivered: 0 };
    }
    if (!humanChannelDeliveryFrame(input)) return { matched: 0, delivered: 0 };
    const recipientUserIds = new Set(
      (Array.isArray(input.recipientUserIds) ? input.recipientUserIds : [])
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        .map((id) => id.trim()),
    );
    let matched = 0;
    let delivered = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (!recipientUserIds.has(session.user.id)) continue;
      matched += 1;
      try {
        const outbound = humanChannelDeliveryFrame(input, session.user.id)!;
        // Z3-proved mobile fanout policy: edit/move updates carry zero notifications
        // and zero unread state, so drop unfocused Markdown edit bodies on mobile.
        const isEditOnlyUpdate =
          outbound.type === "channel_message_updated"
          && !outbound.message.deletedAt
          && !outbound.message.recalledAt;
        if (isEditOnlyUpdate) {
          const fanout = iosHubMobileFanoutPolicy({
            isMobile: isMobileHumanSession(session),
            hasFocusedChannel: session.focusedChannelId !== null,
            sameChannel: outbound.channelId === session.focusedChannelId,
            isEditOnlyUpdate: true,
            isUserAttentionEvent: false,
          });
          if (!fanout.deliverMessageUpdate) continue;
        }
        this.sockets.send(socket, outbound);
        delivered += 1;
      } catch {
        // Best-effort live fanout; offline sockets drop without failing the commit path.
      }
    }
    return { matched, delivered };
  }

  private async connect(ws: WebSocket, message: HumanConnectMessage): Promise<void> {
    const compatibility = humanMessageCompatibility(message);
    if (!compatibility.compatible) {
      const upgradeMessage = compatibility.error || "Client upgrade required";
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: upgradeMessage });
      this.sockets.remove(ws);
      ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
      return;
    }
    try {
      const admit = admissionGate(this.admit);
      const authentication = await this.backend.authenticate(message, admit);
      assertAuthentication(message, authentication);
      admit(authentication.user.id);
      const now = new Date().toISOString();
      const device = message.device && typeof message.device === "object" && !Array.isArray(message.device)
        ? message.device as Record<string, unknown>
        : {};
      const deviceClient = typeof device.client === "string" ? device.client.trim() : "";
      const deviceLabel = typeof device.label === "string" ? device.label.trim() : "";
      const platform = normalizeClientPlatform(device.platform);
      const clientVersion = typeof device.version === "string" ? device.version.trim() : "";
      const releaseChannel = inferClientReleaseChannel(clientVersion, device.releaseChannel);
      const clientProtocolVersion = Number(device.protocolVersion);
      const presenceDigest = Array.isArray(device.capabilities) &&
        device.capabilities.includes(HUMAN_CLIENT_PRESENCE_DIGEST);
      const presenceCoverage = Array.isArray(device.capabilities) &&
        device.capabilities.includes(HUMAN_CLIENT_PRESENCE_COVERAGE);
      const instanceRecords = Array.isArray(device.capabilities) && device.capabilities.includes(HUMAN_CLIENT_INSTANCE_RECORDS);
      const browserRead = Array.isArray(device.capabilities) && device.capabilities.includes(HUMAN_CLIENT_BROWSER_READ);
      const instanceLive = Array.isArray(device.capabilities) && device.capabilities.includes(HUMAN_CLIENT_INSTANCE_LIVE);
      const workingPresence = Array.isArray(device.capabilities) && device.capabilities.includes(HUMAN_CLIENT_WORKING_PRESENCE);
      const workingPresenceCharSpan = Array.isArray(device.capabilities) &&
        device.capabilities.includes(HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN);
      const liveBlockDraft = Array.isArray(device.capabilities) && device.capabilities.includes(HUMAN_CLIENT_LIVE_BLOCK_DRAFT);
      const blockStream = Array.isArray(device.capabilities) && device.capabilities.includes(BLOCK_STREAM_V1_CAPABILITY);
      const session: HumanRuntimeSession = {
        user: authentication.user,
        connectedAt: now,
        lastSeenAt: now,
        focusedChannelId: null,
        ...(deviceClient ? { deviceClient } : {}),
        ...(deviceLabel ? { deviceLabel } : {}),
        ...(platform ? { platform } : {}),
        ...(clientVersion ? { clientVersion } : {}),
        ...(releaseChannel ? { releaseChannel } : {}),
        ...(Number.isSafeInteger(clientProtocolVersion) ? { clientProtocolVersion } : {}),
        ...(presenceDigest ? { presenceDigest: true as const } : {}),
        ...(presenceCoverage ? { presenceCoverage: true as const } : {}),
        ...(instanceRecords ? { instanceRecords: true as const } : {}),
        ...(browserRead ? { browserRead: true as const } : {}),
        ...(instanceLive ? { instanceLive: true as const } : {}),
        ...(workingPresence ? { workingPresence: true as const } : {}),
        ...(workingPresenceCharSpan ? { workingPresenceCharSpan: true as const } : {}),
        ...(liveBlockDraft ? { liveBlockDraft: true as const } : {}),
        ...(blockStream ? { blockStream: true as const } : {}),
      };
      this.sockets.establish(ws, session, authentication.connected);
      this.dirtyAttachments.add(ws);
      // Pure-Authority does not host live agent_list inventory (that is REST/profile
      // authority). Still emit an empty agent_list so clients finish handshake
      // the same way they did on RelayRoom and do not wait forever for peers.
      this.sockets.send(ws, {
        type: "agent_list",
        requestId: message.requestId,
        agents: [],
      });
    } catch (error) {
      if (error instanceof RuntimeSocketRefused) {
        return refuseConnect(this.sockets, ws, message.requestId, error.admission, "Could not connect this session");
      }
      this.sockets.sendFailure(ws, message.requestId, error, "Could not connect this session");
      const code = error instanceof RuntimeClientOperationError ? error.failure.code : undefined;
      if (code === HUMAN_AUTH_INVALID_FAILURE_CODE) {
        // Names the client build, so a client that keeps redialling a refused token can be found.
        console.warn("Human sign-in refused", { diagnosticId: (error as RuntimeClientOperationError).failure.diagnosticId, ...refusedClient(message.device) });
        // The same token would be refused again: close so the client renews it before redialling.
        this.holdRefusedSocket(ws, HUMAN_AUTH_REQUIRED_CLOSE_CODE, "Sign in again");
      } else if (code === "human_rate_limited") {
        this.holdRefusedSocket(ws, TRY_AGAIN_LATER_CLOSE_CODE, "Try again later");
      } else if (!this.sockets.get(ws)) {
        // Not left open unauthenticated: the client redials with backoff and the same token.
        ws.close(TRY_AGAIN_LATER_CLOSE_CODE, "Try again later");
      }
    }
  }

  /**
   * Current clients act on the error frame at once. A client that only redials
   * on close (an old bundle left open) is held here, so it cannot loop faster.
   */
  private holdRefusedSocket(ws: WebSocket, closeCode: number, reason: string): void {
    this.sockets.remove(ws);
    const close = () => ws.close(closeCode, reason);
    if (this.refusedSignInCloseDelayMs > 0) setTimeout(close, this.refusedSignInCloseDelayMs);
    else close();
  }

  private async focusChannel(ws: WebSocket, message: Message<"user_focus_channel">): Promise<void> {
    const session = this.sockets.get(ws);
    if (!session) return this.sockets.sendUnauthenticated(ws, message.requestId, "Human");
    if (message.channelId !== null && (typeof message.channelId !== "string" || !message.channelId.trim())) {
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: "channelId must be a non-empty string or null" });
      return;
    }
    if (message.historyLimit !== undefined &&
        (!Number.isSafeInteger(message.historyLimit) ||
          message.historyLimit < 1 || message.historyLimit > 50)) {
      this.sockets.sendOutput(ws, {
        type: "error",
        requestId: message.requestId,
        message: "historyLimit must be an integer between 1 and 50",
      });
      return;
    }
    if (message.order !== undefined && message.order !== "sequence" && message.order !== "position") {
      this.sockets.sendOutput(ws, {
        type: "error",
        requestId: message.requestId,
        message: "order must be sequence or position",
      });
      return;
    }
    if (message.knownContentRevision !== undefined &&
        (!Number.isSafeInteger(message.knownContentRevision) || message.knownContentRevision < 0)) {
      this.sockets.sendOutput(ws, {
        type: "error",
        requestId: message.requestId,
        message: "knownContentRevision must be a non-negative safe integer",
      });
      return;
    }
    if (message.knownHeadSequence !== undefined &&
        (!Number.isSafeInteger(message.knownHeadSequence) || message.knownHeadSequence < 0)) {
      this.sockets.sendOutput(ws, {
        type: "error",
        requestId: message.requestId,
        message: "knownHeadSequence must be a non-negative safe integer",
      });
      return;
    }
    const previousFocusedChannelId = session.focusedChannelId;
    const nextFocusedChannelId = message.channelId;
    const focus = {};
    this.focuses.set(ws, focus);
    const sameFocus = previousFocusedChannelId === nextFocusedChannelId;
    const wantsLive = Boolean(session.instanceLive || session.workingPresence || session.liveBlockDraft || session.blockStream);
    const promoteAuthorizedFocus = () => {
      if (this.focuses.get(ws) !== focus || nextFocusedChannelId === null) return;
      if (session.focusedChannelId !== nextFocusedChannelId) {
        session.focusedChannelId = nextFocusedChannelId;
        if (isMobileHumanSession(session)) {
          this.presenceDigests.discard(ws);
        }
        this.dirtyAttachments.add(ws);
      }
    };
    const sendIfCurrent = (outbound: HumanServerMessage) => {
      const active = this.sockets.get(ws);
      if (this.focuses.get(ws) === focus && active && humanSessionAcceptsFrame(active, outbound)) {
        this.sockets.send(ws, outbound);
      }
    };
    try {
      // 0ms fast-path: if this cell already holds an unexpired, non-invalidated local
      // authorization for `(userId, nextFocusedChannelId)`, replay in-memory cursor
      // snapshots immediately before awaiting PostgreSQL history.
      const replayedLocally = nextFocusedChannelId !== null && wantsLive && this.onFastFocusReplay
        ? this.onFastFocusReplay({ userId: session.user.id, channelId: nextFocusedChannelId, send: sendIfCurrent })
        : false;
      if (replayedLocally) {
        // Authorization is already verified in-cell: promote `focusedChannelId` before
        // awaiting PostgreSQL history so live `channel_block_state` deltas arriving
        // right after snapshot replay are delivered instead of dropped during the RTT.
        promoteAuthorizedFocus();
      }
      // Start agent/watch authorization in parallel with history instead of serially
      // after it; on same-channel re-focus (e.g. SharedWorker reuse on reload), still
      // replay when the local fast-path did not already satisfy it.
      if (nextFocusedChannelId !== null && (!sameFocus || !replayedLocally)) {
        this.showChannelAgents(
          ws,
          focus,
          session.user.id,
          nextFocusedChannelId,
          wantsLive,
          replayedLocally,
          promoteAuthorizedFocus,
        );
      }
      const output = await this.backend.focusChannel(session, message, sendIfCurrent);
      if (session.focusedChannelId !== nextFocusedChannelId) {
        session.focusedChannelId = nextFocusedChannelId;
        if (isMobileHumanSession(session) && nextFocusedChannelId !== null) {
          this.presenceDigests.discard(ws);
        }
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

  private channelRequestContext(
    ws: WebSocket,
    message: { requestId?: string; channelId: unknown },
  ): { session: HumanRuntimeSession; channelId: string; refuse: (text: string) => void } | undefined {
    const session = this.sockets.get(ws);
    if (!session) {
      this.sockets.sendUnauthenticated(ws, message.requestId, "Human");
      return undefined;
    }
    const refuse = (text: string) => {
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: text });
    };
    const channelId = typeof message.channelId === "string" ? message.channelId.trim() : "";
    if (!channelId || channelId.length > 180) {
      refuse("channelId must be a non-empty string");
      return undefined;
    }
    return { session, channelId, refuse };
  }

  /**
   * Grants or renews this person's watch of a Channel's live output. Nothing
   * is answered when it is granted: the frames are the answer. A person who
   * may not read the Channel is told what an unknown Channel is told.
   */
  private async watchChannelLive(ws: WebSocket, message: Message<"user_watch_channel_live">): Promise<void> {
    const ctx = this.channelRequestContext(ws, message);
    if (!ctx) return;
    // A watch costs a read and a request to each cell holding the Channel's
    // Agents; a socket that could not show the frames is not granted one.
    if ((!ctx.session.instanceLive && !ctx.session.workingPresence && !ctx.session.liveBlockDraft && !ctx.session.blockStream) || !this.onChannelLiveWatch) {
      return ctx.refuse("Live output is not available on this connection");
    }
    try {
      if (!(await this.onChannelLiveWatch({ userId: ctx.session.user.id, channelId: ctx.channelId }))) {
        ctx.refuse("Channel not found");
      }
    } catch (error) {
      this.sockets.sendFailure(ws, message.requestId, error, "Could not watch this Channel");
    }
  }

  /** Accepts a Human's working cursor update; Hub stamps actor from the authenticated session. */
  private async workingPresence(ws: WebSocket, message: Message<"user_working_presence">): Promise<void> {
    const ctx = this.channelRequestContext(ws, message);
    if (!ctx) return;
    const presence = parseWorkingPresenceInput(message.presence);
    if (!presence) return ctx.refuse("Invalid working presence payload");
    if (!this.onHumanWorkingPresence) return ctx.refuse("Working presence is not available on this connection");
    try {
      if (!(await this.onHumanWorkingPresence({
        userId: ctx.session.user.id,
        ...(ctx.session.user.name ? { userName: ctx.session.user.name } : {}),
        channelId: ctx.channelId,
        presence,
      }))) {
        ctx.refuse("Channel not found");
      }
    } catch (error) {
      this.sockets.sendFailure(ws, message.requestId, error, "Could not update working presence");
    }
  }

  /** Accepts a Human's transient live block draft; Hub stamps actor from the authenticated session. */
  private async liveBlockDraft(ws: WebSocket, message: Message<"user_live_block_draft">): Promise<void> {
    const ctx = this.channelRequestContext(ws, message);
    if (!ctx) return;
    const draft = parseLiveBlockDraftInput(message.draft);
    if (!draft) return ctx.refuse("Invalid live block draft payload");
    if (!this.onHumanLiveBlockDraft) return ctx.refuse("Live block drafts are not available on this connection");
    try {
      const outcome = await this.onHumanLiveBlockDraft({
        userId: ctx.session.user.id,
        ...(ctx.session.user.name ? { userName: ctx.session.user.name } : {}),
        channelId: ctx.channelId,
        draft,
      });
      if (outcome === "not_found") ctx.refuse("Channel not found");
      else if (outcome === "forbidden") ctx.refuse("Write access is required to edit this Channel");
    } catch (error) {
      this.sockets.sendFailure(ws, message.requestId, error, "Could not update live block draft");
    }
  }

  /**
   * The Channel just opened on `ws`, its Agents as they are now. A card that
   * arrives once the socket has moved on (another focus, or closed) is dropped.
   */
  private showChannelAgents(
    ws: WebSocket,
    focus: object,
    userId: string,
    channelId: string,
    instanceLive: boolean,
    skipLocalReplay = false,
    onWatchAuthorized?: () => void,
  ): void {
    if (!this.onChannelFocus) return;
    const current = () => this.focuses.get(ws) === focus && this.sockets.get(ws) !== undefined;
    const send = (message: HumanServerMessage) => {
      const session = this.sockets.get(ws);
      if (current() && session && humanSessionAcceptsFrame(session, message)) this.sockets.send(ws, message);
    };
    void this.onChannelFocus({
      userId,
      channelId,
      send,
      ...(instanceLive && this.onFocusLiveWatch ? {
        grantLiveWatch: ({ spaceId, instanceOwnerUserIds, canWrite }) => {
          if (current()) {
            onWatchAuthorized?.();
            this.onFocusLiveWatch!({
              userId,
              channelId,
              spaceId,
              instanceOwnerUserIds,
              ...(canWrite !== undefined ? { canWrite } : {}),
              send,
              ...(skipLocalReplay ? { skipLocalReplay: true } : {}),
            });
          }
        },
      } : {}),
    })
      .catch((error: unknown) => {
        console.warn("Agents of a focused Channel could not be shown", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      });
  }

  private async handleDisconnected(
    session: Readonly<HumanRuntimeSession>,
    details: { code?: number; reason?: string; wasClean?: boolean },
  ): Promise<void> {
    if (this.onHumanDisconnected) {
      let hasAnotherSocket = false;
      for (const [, active] of this.sockets.entries()) {
        if (active.user.id === session.user.id) {
          hasAnotherSocket = true;
          break;
        }
      }
      if (!hasAnotherSocket) this.onHumanDisconnected(session.user.id);
    }
    await this.backend.disconnected(session, details);
  }

}

export function humanMessageCompatibility(
  message: HumanConnectMessage,
): ClientCompatibilityDecision {
  return evaluateClientCompatibility(humanCompatibilityIdentity(
    message.device?.client,
    message.device?.version,
    message.device?.protocolVersion,
    message.device?.platform,
  ));
}

export function humanSessionCompatibility(
  session: Readonly<HumanRuntimeSession>,
): ClientCompatibilityDecision {
  return evaluateClientCompatibility(humanCompatibilityIdentity(
    session.deviceClient,
    session.clientVersion,
    session.clientProtocolVersion,
    session.platform,
  ));
}

function humanCompatibilityIdentity(
  client: unknown,
  version: unknown,
  protocolVersion: unknown,
  platform: unknown,
): unknown {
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

/**
 * Build the live frame for one committed channel message.
 *
 * The message itself is framed by the shared builder, so a human reader sees
 * exactly what an Instance and a history read see. Only `clientMessageId` is
 * added here: it correlates the frame with the sender's optimistic row.
 */
export function humanChannelDeliveryFrame(
  input: HumanChannelLiveDeliveryInput,
  recipientUserId?: string,
): Extract<HumanServerMessage, { type: "channel_message_received" | "channel_message_updated" }> | undefined {
  const message = channelMessage(input);
  const recipients = (Array.isArray(input.recipientUserIds) ? input.recipientUserIds : [])
    .filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  if (!message || recipients.length === 0) return undefined;
  if (input.deliveryKind === "update") {
    // A tombstone, or an edit: the message as it now reads, newer than any copy a reader holds.
    if (!isChannelMessageUpdate(message)) return undefined;
    const rawAuthority = input.contentAuthority;
    const contentAuthority =
      rawAuthority &&
      rawAuthority.protocolVersion === 1 &&
      Number.isSafeInteger(rawAuthority.contentRevision) &&
      rawAuthority.contentRevision >= 0
        ? { protocolVersion: 1, contentRevision: rawAuthority.contentRevision }
        : undefined;
    return {
      type: "channel_message_updated",
      channelId: message.channelId,
      message,
      ...(contentAuthority ? { contentAuthority } : {}),
    };
  }
  const clientMessageId = typeof input.clientMessageId === "string"
    ? input.clientMessageId.trim()
    : "";
  const notification = recipientUserId
    ? input.recipientNotifications?.find((entry) => entry.userId === recipientUserId)?.notification
    : undefined;
  return {
    type: "channel_message_received",
    message,
    ...(clientMessageId ? { clientMessageId } : {}),
    ...(notification ? { notification } : {}),
  };
}

/**
 * Message fields come from the shared frame input, so a field the commit path
 * sends can never be missing from this type and silently dropped — which is what
 * happened to attachments, invisible to the compiler because the call site
 * builds this object with conditional spreads.
 */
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

/** The self-reported client fields of a refused connect, bounded for a log line. */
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
  // A page read goes only to a client that reads pages: the desktop app or a Web tab would leave the Agent waiting.
  if (message.type === "browser_read_requested") return session.browserRead === true;
  if (message.type === "working_presence") return session.workingPresence === true;
  if (message.type === "channel_live_block_draft") return session.liveBlockDraft === true;
  if (message.type === "channel_block_state") return session.blockStream === true;
  return message.type !== "instance_records" && message.type !== "instance_activity" || session.instanceRecords === true;
}
