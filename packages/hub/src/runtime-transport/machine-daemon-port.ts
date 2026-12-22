import { AGENT_BOOTSTRAP_PROMPTS, AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS, BOOTSTRAP_PROMPT_TEXTS_CAPABILITY } from "../agent-bootstrap";
import {
  type MachineDaemonActivationReceipt,
  type MachineDaemonCliReleaseNotice,
  type MachineDaemonClientMessage,
  type MachineDaemonCommandCompletionAcked,
  type MachineDaemonConnectMessage,
  type MachineDaemonServerMessage,
  type MachineDaemonWarmStandbyCommand,
} from "@xmatrix/protocol/connections/machine-daemon";
import {
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE,
  cliReleaseChannelOf,
  cliReleaseSupersedes,
  MACHINE_CLI_RELEASE_CAPABILITY,
  MACHINE_CLI_UPDATE_CHECK_CAPABILITY,
  MACHINE_HANDOFF_P2P_CAPABILITY,
  MACHINE_WARM_STANDBY_CAPABILITY,
  parseMachineStandbySlots,
  withMachineSpawnHarness,
  type MachineStandbySlotSummary,
} from "@xmatrix/protocol";

import {
  decodeMachineDaemonConnectionInput,
  MachineDaemonConnectionController,
  type MachineDaemonConnectionPort,
} from "../connections/machine-daemon/controller";
import { RuntimeClientOperationError, supersededMachineDaemonConnection } from "./runtime-operation-failure";
import { isWebSocketOpen, RuntimeSocketState } from "./ordered-socket-dispatch";
import {
  admissionGate,
  closedIfRefused,
  daemonClientCompatibility as machineDaemonCompatibility,
  refuseConnect,
  RuntimeSocketRefused,
  type RuntimeSocketAdmit,
} from "./runtime-socket-admission";
import {
  MACHINE_DAEMON_CATALOG_HEAL_INTERVAL_MS,
  parseMachineDaemonHibernationAttachment,
  serializeMachineDaemonHibernationAttachment,
  type MachineDaemonHibernationAttachment,
} from "./machine-daemon-hibernation";
import { machineDaemonDeliverable } from "./machine-daemon-deliverable";

type Message<Type extends MachineDaemonClientMessage["type"]> = Extract<
  MachineDaemonClientMessage,
  { type: Type }
>;

type ExecutableMachineDaemonMessage = Exclude<
  MachineDaemonClientMessage,
  MachineDaemonConnectMessage | Message<"ping"> | Message<"refresh_auth">
>;

/** Close codes reserved for Machine Daemon route ownership changes. */
export const MACHINE_DAEMON_ROUTE_CLOSE = Object.freeze({
  replacedByConnect: Object.freeze({
    code: 4001,
    reason: "Replaced by a newer Machine Daemon connection",
  }),
  replacedByRehydrate: Object.freeze({
    code: 4001,
    reason: "Replaced by Machine Daemon route hibernation restore",
  }),
  selfHealedDuplicate: Object.freeze({
    code: 4002,
    reason: "Duplicate Machine Daemon route self-healed",
  }),
  /* Never 4003: that is CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, which tells a daemon
     to stop reconnecting until it is updated. A failed delivery must reconnect. */
  failedDeliver: Object.freeze({
    code: 4004,
    reason: "Machine Daemon reverse delivery failed",
  }),
  silentHeartbeat: Object.freeze({
    code: 4005,
    reason: "Machine Daemon edge heartbeat went silent",
  }),
});

/**
 * A daemon with this capability writes the edge heartbeat
 * (`HUMAN_HEARTBEAT_PING`) every {@link MACHINE_DAEMON_EDGE_HEARTBEAT_MS}. The
 * platform answers it without waking the Runtime and remembers when it last
 * did, so liveness is read from that timestamp instead of from frames that
 * wake the object.
 */
export const MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY = "machine_daemon_edge_heartbeat_v1";
export const MACHINE_DAEMON_EDGE_HEARTBEAT_MS = 15_000;
/** Three missed edge heartbeats: the socket is gone even though nothing closed it. */
export const MACHINE_DAEMON_EDGE_SILENCE_MS = 3 * MACHINE_DAEMON_EDGE_HEARTBEAT_MS;
/**
 * While a machine has a Run, nothing else may wake its cell: the person is
 * waiting on a reply. The cell then checks its daemons this often, and stops
 * once no Run is left, so an idle machine is still watched by events alone.
 */
export const MACHINE_DAEMON_RUN_WATCH_MS = 30_000;

/** When the platform last auto-answered this socket's edge heartbeat, if ever. */
export type MachineDaemonEdgeHeartbeatAt = (ws: WebSocket) => Date | null | undefined;

export interface MachineDaemonAuthorityPrincipal {
  ownerUserId: string;
  ownerEmail: string;
  machineId: string;
  hostId: string;
  hostName?: string;
  hostname?: string;
}

export interface MachineDaemonAuthorityAuthentication {
  principal: MachineDaemonAuthorityPrincipal;
  connected: Extract<MachineDaemonServerMessage, { type: "machine_daemon_connected" }>;
}

export interface MachineDaemonRuntimeSession {
  principal: MachineDaemonAuthorityPrincipal;
  connectionEpoch: number;
  displayName: string;
  clientVersion?: string;
  clientProtocolVersion?: number;
  capabilities: readonly string[];
  machineMetadata: Readonly<Record<string, unknown>>;
  connectedAt: string;
  lastSeenAt: string;
  /** Present only while a replacement daemon is fenced from route ownership. */
  activationPhase?: MachineDaemonActivationReceipt["phase"];
  /**
   * When this socket may next correct a catalog row that says offline. It rides
   * the hibernation attachment: waking the object for a frame is not by itself a
   * reason to read the catalog again.
   */
  catalogHealNotBefore?: string;
  /** Live standby slots reported by the daemon over this socket. */
  standbySlots?: readonly MachineStandbySlotSummary[];
}

export interface MachineDaemonRouteIdentity {
  ownerUserId: string;
  machineId: string;
  hostId: string;
}

export interface MachineDaemonClaimWakeResult {
  /** Raw sockets matching the route before sole-owner healing. */
  matched: number;
  /** Commands successfully claimed and written to the sole live socket. */
  delivered: number;
  /** Always 0 or 1 after the route-ownership invariant is applied. */
  owners: number;
  /** True when more than one socket was found for the route and extras were closed. */
  healed: boolean;
  /** True when at least one command was written onto the sole live socket. */
  deliverable: boolean;
}

export interface MachineDaemonDeliverPreparedResult extends MachineDaemonClaimWakeResult {
  /** True when the sole live socket had already advanced past the leased epoch. */
  epochMismatch: boolean;
}

export interface MachineDaemonSocketBackend {
  /**
   * `admit` is called once the credential names the machine's owner, before
   * the connect advances the epoch or wakes anything, and throws when this
   * cell may not hold the socket.
   */
  authenticate(message: MachineDaemonConnectMessage, admit?: (ownerUserId: string) => void): Promise<MachineDaemonAuthorityAuthentication>;
  refresh(
    token: string,
    session: Readonly<MachineDaemonRuntimeSession>,
  ): Promise<MachineDaemonAuthorityPrincipal>;
  execute(
    session: Readonly<MachineDaemonRuntimeSession>,
    message: ExecutableMachineDaemonMessage,
    sendDeferredCompletion?: (reply: MachineDaemonCommandCompletionAcked) => Promise<void>,
  ): Promise<MachineDaemonServerMessage | readonly MachineDaemonServerMessage[] | undefined>;
  connected?(
    session: Readonly<MachineDaemonRuntimeSession>,
    deliver: (message: MachineDaemonServerMessage) => Promise<void>,
  ): void | Promise<void>;
  claimPending?(
    session: Readonly<MachineDaemonRuntimeSession>,
    deliver: (message: MachineDaemonServerMessage) => Promise<void>,
  ): Promise<number>;
  /** Register leases and Run routes for commands prepared on the Worker before direct WS write. */
  recordDeliveredCommands?(
    session: Readonly<MachineDaemonRuntimeSession>,
    commands: readonly MachineDaemonServerMessage[],
  ): void;
  disconnected(
    session: Readonly<MachineDaemonRuntimeSession>,
    details: { code?: number; reason?: string; wasClean?: boolean },
  ): void | Promise<void>;
  /**
   * A live socket is proof this connection is online. Catalog offline left
   * behind by a missed wake is corrected without replacing the socket.
   */
  confirmOnline?(session: Readonly<MachineDaemonRuntimeSession>): Promise<void>;
}

type RouteCloseReason =
  | typeof MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect
  | typeof MACHINE_DAEMON_ROUTE_CLOSE.replacedByRehydrate
  | typeof MACHINE_DAEMON_ROUTE_CLOSE.selfHealedDuplicate
  | typeof MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver
  | typeof MACHINE_DAEMON_ROUTE_CLOSE.silentHeartbeat;

/** A reverse claim outlived its exact socket binding; never a client request. */
class MachineDaemonDeliveryBindingLost extends Error {}

/**
 * Pure Authority composition for `/ws/machine-daemons`.
 *
 * Credential verification and Authority persistence are injected through one
 * domain-specific port. The transport owns only bounded frame dispatch and
 * ephemeral sessions; it has no RelayRoom fallback or storage authority.
 *
 * Invariant: at most one reverse-delivery owner per
 * `(ownerUserId, machineId)`. Connect, hibernation rehydrate, deliver,
 * and claim-wake all share that sole-owner rule so a zombie hibernated socket
 * cannot lease Authority commands away from the live daemon. Rehydration restores
 * route ownership only; it never starts background work inside the Runtime DO.
 */
export class MachineDaemonRuntimeTransport {
  readonly controller: MachineDaemonConnectionController;
  private readonly sockets: RuntimeSocketState<MachineDaemonRuntimeSession, MachineDaemonServerMessage>;
  private readonly backend: MachineDaemonSocketBackend;
  private readonly pendingEvictionTasks = new Set<Promise<void>>();

  constructor(
    backend: MachineDaemonSocketBackend,
    private readonly onConfirmedInstanceStop?: (instanceId: string) => void,
    /**
     * A route may have changed between reachable and unreachable. Presence
     * only: callers re-read {@link isRouteReachable}; nothing here is authority.
     */
    private readonly onRouteReachabilityChange?: (identity: MachineDaemonRouteIdentity) => void | Promise<void>,
    /** Whether this cell may hold a socket of the machine owner a daemon authenticated as. */
    private readonly admit?: RuntimeSocketAdmit,
    /** Registers background eviction/catalog-heal tasks with `ctx.waitUntil` so hibernation never truncates them. */
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {
    this.backend = backend;

    this.sockets = new RuntimeSocketState(
      "Machine Daemon",
      (requestId, message, failure) => ({ type: "error", requestId, message, ...(failure ? { failure } : {}) }),
      async (session, details) => {
        try {
          await this.backend.disconnected(session, details);
        } finally {
          await this.routeReachabilityChanged(session.principal);
        }
      },
    );

    const port: MachineDaemonConnectionPort = {
      ...this.sockets.endpointPort(),
      connect: (ws, message) => this.sockets.ordered.schedule(this.connect(ws, message)),
      ping: (ws, requestId) => {
        this.sockets.sendOutput(ws, {
          type: "pong", requestId, ts: new Date().toISOString(),
        });
      },
      refreshAuth: (ws, message) => this.sockets.ordered.schedule(this.refresh(ws, message)),
      dispatch: (ws, message) => this.sockets.ordered.schedule(this.dispatch(ws, message)),
    };
    this.controller = new MachineDaemonConnectionController(port);
  }

  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    // Liveness must not wait for Authority I/O: an ordinary ordered operation
    // may take longer than the daemon's probe timeout. Only authenticated ping
    // frames bypass ordering; the controller still checks the live session and
    // records activity. Every control and lifecycle operation stays ordered.
    const input = decodeMachineDaemonConnectionInput(frame, this.controller.socket.isConnected(ws));
    if (input.ok && input.message.type === "ping") {
      this.controller.handleFrame(ws, frame);
      this.scheduleCatalogHeal(ws);
      return Promise.resolve();
    }
    this.scheduleCatalogHeal(ws);
    return this.sockets.ordered.run(ws, input.ok ? input.message.type : "frame",
      () => this.controller.handleFrame(ws, frame));
  }

  /**
   * The socket is attached, so this connection is online even if a missed
   * wake wrote the catalog offline. The pong and the caller's frame are not
   * delayed on the catalog write. A heal that finishes after the socket is
   * gone unregisters that same generation, so it cannot resurrect a replaced
   * connection. One check per interval is enough: each wake would otherwise
   * cost a catalog transaction that almost always finds the row already online.
   * An edge-heartbeat daemon rarely wakes this object at all; its catalog can
   * only go offline with its socket closed (failed delivery or silence evict),
   * after which it reconnects.
   */
  private scheduleCatalogHeal(ws: WebSocket): void {
    const confirm = this.backend.confirmOnline;
    if (!confirm) return;
    const session = this.sockets.get(ws);
    if (!session || session.activationPhase) return;
    const now = Date.now();
    if (session.catalogHealNotBefore && Date.parse(session.catalogHealNotBefore) > now) return;
    session.catalogHealNotBefore = new Date(now + MACHINE_DAEMON_CATALOG_HEAL_INTERVAL_MS).toISOString();
    const healTask = confirm(session).then(() => {
      if (this.sockets.get(ws) === session) return;
      return this.backend.disconnected(session, {
        code: MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver.code,
        reason: "catalog heal lost its socket",
        wasClean: false,
      });
    }).catch((error: unknown) => {
      // The socket's next frame tries again.
      delete session.catalogHealNotBefore;
      console.warn("Machine Daemon catalog heal failed", {
        ownerUserId: session.principal.ownerUserId,
        machineId: session.principal.machineId,
        error: error instanceof Error ? error.message : String(error),
      });
    });
    this.keepAlive?.(healTask);
    void healTask;
  }

  /**
   * Reachability follows the exact live socket route. Silence is observational:
   * idle hibernated daemons do not need to wake Runtime to stay reachable.
   * Connect, close and delivery failure publish route changes to Instance views.
   * This is presence only; `data.machine_daemons` owns the durable route record.
   */
  isRouteReachable(identity: MachineDaemonRouteIdentity): boolean {
    for (const [ws, session] of this.sockets.entries()) {
      if (sameRouteIdentity(session.principal, identity) && isWebSocketOpen(ws)) return true;
    }
    return false;
  }

  /**
   * The CLI version of the live socket on this route: null when no socket is
   * open, "" when it named no version. Observation only (do-wake-observation.ts).
   */
  liveRouteClientVersion(identity: MachineDaemonRouteIdentity): string | null {
    for (const [ws, session] of this.sockets.entries()) {
      if (sameRouteIdentity(session.principal, identity) && isWebSocketOpen(ws)) return session.clientVersion ?? "";
    }
    return null;
  }

  /**
   * Close every edge-heartbeat daemon whose last answered heartbeat is older
   * than {@link MACHINE_DAEMON_EDGE_SILENCE_MS}. A clean close already reached
   * `handleClose`; this finds the socket that vanished without one. It runs on
   * whatever event wakes this object (a dispatch, a person connecting, any
   * frame), never on a timer: the read that needs liveness settles it, and an
   * idle machine costs nothing. The offline it persists is fenced to this
   * connection, and a daemon that was in fact alive just reconnects.
   */
  evictSilent(heartbeatAt: MachineDaemonEdgeHeartbeatAt, options: { now?: number; except?: WebSocket } = {}): number {
    const now = options.now ?? Date.now();
    let evicted = 0;
    for (const [ws, session] of Array.from(this.sockets.entries())) {
      // The socket whose own frame woke this object is plainly alive.
      if (ws === options.except || session.activationPhase || !session.capabilities.includes(MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY)) continue;
      let answered: number | undefined;
      try {
        answered = heartbeatAt(ws)?.getTime();
      } catch {
        continue;
      }
      const last = Math.max(answered ?? 0, Date.parse(session.connectedAt) || 0);
      if (now - last <= MACHINE_DAEMON_EDGE_SILENCE_MS) continue;
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.silentHeartbeat);
      evicted += 1;
    }
    return evicted;
  }

  /** Routes of the live daemons whose silence {@link evictSilent} can judge. */
  edgeHeartbeatRoutes(): MachineDaemonRouteIdentity[] {
    const routes: MachineDaemonRouteIdentity[] = [];
    for (const [, session] of this.sockets.entries()) {
      if (session.activationPhase || !session.capabilities.includes(MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY)) continue;
      routes.push(session.principal);
    }
    return routes;
  }

  /** Awaits any in-flight silence/delivery eviction offline persistence & reprojection tasks. */
  async drainPendingEvictions(): Promise<void> {
    if (this.pendingEvictionTasks.size === 0) return;
    await Promise.allSettled(this.pendingEvictionTasks);
  }

  private trackEvictionTask(task: Promise<void>): void {
    const settled = task.catch(() => undefined).finally(() => {
      this.pendingEvictionTasks.delete(settled);
    });
    this.pendingEvictionTasks.add(settled);
    this.keepAlive?.(settled);
  }

  private routeReachabilityChanged(identity: MachineDaemonRouteIdentity): Promise<void> {
    if (!this.onRouteReachabilityChange) return Promise.resolve();
    try {
      const result = this.onRouteReachabilityChange({
        ownerUserId: identity.ownerUserId,
        machineId: identity.machineId,
        hostId: identity.hostId,
      });
      return result
        ? Promise.resolve(result).catch((error: unknown) => {
            console.error("Machine Daemon reachability fanout failed", error);
          })
        : Promise.resolve();
    } catch (error) {
      // Presence fanout must never fail the daemon frame or close that caused it.
      console.error("Machine Daemon reachability fanout failed", error);
      return Promise.resolve();
    }
  }
  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }
  session(ws: WebSocket): Readonly<MachineDaemonRuntimeSession> | undefined {
    return this.sockets.get(ws);
  }

  hibernationAttachment(ws: WebSocket): MachineDaemonHibernationAttachment | undefined {
    const session = this.sockets.get(ws);
    return session && !session.activationPhase
      ? serializeMachineDaemonHibernationAttachment(session)
      : undefined;
  }

  /**
   * Restore a hibernated session as the sole reverse-delivery owner for its
   * machine route. Sibling hibernated sockets for the same route are closed
   * without Authority unregister so they cannot re-lease spawn intents.
   *
   * When a newer owner is already restored, the incoming older attachment is
   * discarded (attachment order from `getWebSockets()` is not trusted).
   */
  rehydrate(ws: WebSocket, value: unknown): boolean {
    const attachment = parseMachineDaemonHibernationAttachment(value);
    if (!attachment) return false;
    if (!machineDaemonCompatibility(
      attachment.session.clientVersion,
      attachment.session.clientProtocolVersion,
    ).compatible) {
      ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
      return true;
    }
    // A socket this cell may not hold is closed before it takes a route.
    if (closedIfRefused(ws, this.admit, attachment.session.principal.ownerUserId)) return true;
    const peers = [...this.sockets.entries()].filter(([socket, session]) =>
      socket !== ws && sameRouteIdentity(session.principal, attachment.session.principal)
    );
    const newestPeer = peers
      .map(([, session]) => session)
      .sort((left, right) => compareRouteRecency(right, left))[0];
    if (newestPeer && compareRouteRecency(newestPeer, attachment.session) > 0) {
      // Already restored a fresher owner for this route — drop the zombie.
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.replacedByRehydrate);
      return true;
    }
    this.installSoleRouteOwner(
      ws,
      attachment.session,
      MACHINE_DAEMON_ROUTE_CLOSE.replacedByRehydrate,
    );
    this.sockets.restore(ws, attachment.session);
    return true;
  }

  handleClose(
    ws: WebSocket,
    code?: number,
    reason?: string,
    wasClean?: boolean,
  ): Promise<void> {
    return this.sockets.ordered.run(
      ws,
      "close",
      () => this.controller.socket.handleClose(ws, code, reason, wasClean),
      false,
    );
  }

  /**
   * Pushes a CLI release to every daemon in this cell that follows its channel,
   * runs an older version and said it updates on such a notice. The send joins
   * each socket's queue like any other frame. Returns how many were told.
   */
  async noticeCliRelease(notice: MachineDaemonCliReleaseNotice): Promise<number> {
    const behind = [...this.sockets.entries()].filter(([ws, session]) => {
      const running = session.machineMetadata.xmatrixDaemonVersion;
      return isWebSocketOpen(ws) && session.capabilities.includes(MACHINE_CLI_RELEASE_CAPABILITY) &&
        typeof running === "string" && cliReleaseChannelOf(running) === notice.channel &&
        cliReleaseSupersedes(notice.version, running);
    });
    let told = 0;
    await Promise.all(behind.map(([ws, session]) => this.sockets.ordered.enqueue(ws, "cli_release_notice", async () => {
      if (this.sockets.get(ws) !== session) return;
      this.sockets.send(ws, notice);
      told += 1;
    }, true)));
    return told;
  }

  /**
   * Asks one Machine's daemon to check for a CLI update now. Only the route's
   * sole live owner that declared update checks is asked; returns whether it
   * was. Not a command: the daemon answers through its `cliUpdate` report.
   */
  async checkCliUpdate(identity: MachineDaemonRouteIdentity, requestId: string): Promise<boolean> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner || !route.owner[1].capabilities.includes(MACHINE_CLI_UPDATE_CHECK_CAPABILITY)) return false;
    return await this.deliver(identity, { type: "machine_cli_update_check", requestId }) > 0;
  }

  /** Transient wake telling the source daemon to join a zero-storage E2EE handoff pipe. */
  async notifyHandoffRelay(
    identity: MachineDaemonRouteIdentity,
    signal: { transferId: string; pipePath: string; pipeToken: string },
  ): Promise<boolean> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner || !route.owner[1].capabilities.includes(MACHINE_HANDOFF_P2P_CAPABILITY)) return false;
    return await this.deliver(identity, { type: "machine_handoff_relay", ...signal }) > 0;
  }

  /** Read live standby slots and warm capability across an owner's connected machines. */
  standbySlotsForOwner(
    ownerUserId: string,
    machineIds?: readonly string[],
  ): Record<string, { warmCapable: boolean; slots: MachineStandbySlotSummary[] }> {
    const filter = machineIds && machineIds.length > 0 ? new Set(machineIds) : null;
    const byMachine: Record<string, { warmCapable: boolean; slots: MachineStandbySlotSummary[]; epoch: number }> = {};
    for (const [ws, session] of this.sockets.entries()) {
      if (session.activationPhase || !isWebSocketOpen(ws)) continue;
      if (session.principal.ownerUserId !== ownerUserId) continue;
      const machineId = session.principal.machineId;
      if (filter && !filter.has(machineId)) continue;
      const prev = byMachine[machineId];
      if (prev && prev.epoch > session.connectionEpoch) continue;
      byMachine[machineId] = {
        warmCapable: session.capabilities.includes(MACHINE_WARM_STANDBY_CAPABILITY),
        slots: session.standbySlots ? [...session.standbySlots] : [],
        epoch: session.connectionEpoch,
      };
    }
    const result: Record<string, { warmCapable: boolean; slots: MachineStandbySlotSummary[] }> = {};
    for (const [machineId, entry] of Object.entries(byMachine)) {
      result[machineId] = { warmCapable: entry.warmCapable, slots: entry.slots };
    }
    return result;
  }

  /** Transient hint asking one online daemon to warm a standby slot. */
  async warmStandby(
    identity: MachineDaemonRouteIdentity,
    command: MachineDaemonWarmStandbyCommand,
  ): Promise<boolean> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner || !route.owner[1].capabilities.includes(MACHINE_WARM_STANDBY_CAPABILITY)) return false;
    const [, session] = route.owner;
    const decorated = withMachineSpawnHarness({
      ...command,
      bootstrapPrompts: session.capabilities.includes(BOOTSTRAP_PROMPT_TEXTS_CAPABILITY)
        ? AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS
        : AGENT_BOOTSTRAP_PROMPTS,
    }) as MachineDaemonWarmStandbyCommand;
    return await this.deliver(identity, decorated) > 0;
  }

  /**
   * Authority-owned reverse commands use the sole enrolled machine owner.
   * The send joins the same per-socket queue as inbound frames so a command
   * cannot overtake handshake, refresh, unregister, or close processing.
   */
  async deliver(
    identity: MachineDaemonRouteIdentity,
    message: MachineDaemonServerMessage,
  ): Promise<number> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner) return 0;
    const [ws, session] = route.owner;
    await this.sockets.ordered.enqueue(ws, "deliver", async () => {
      if (this.sockets.get(ws) !== session) return;
      this.sockets.send(ws, message);
    }, true);
    return this.sockets.get(ws) === session ? 1 : 0;
  }

  /**
   * Claim pending Authority commands for the sole live owner of this machine route.
   * Duplicate sockets are healed before claim so only one lease owner exists.
   */
  async claimPending(identity: MachineDaemonRouteIdentity): Promise<MachineDaemonClaimWakeResult> {
    const route = this.resolveSoleRoute(identity);
    if (route.healed) {
      console.error("Machine Daemon route ownership self-healed before claim", {
        ownerUserId: identity.ownerUserId,
        machineId: identity.machineId,
        hostId: identity.hostId,
        matched: route.matched,
      });
    }
    if (!route.owner || !this.backend.claimPending) {
      return claimWakeResult({
        matched: route.matched,
        delivered: 0,
        owners: 0,
        healed: route.healed,
      });
    }
    const [ws, session] = route.owner;
    // Half-open sockets can still appear in ownership maps while the live
    // daemon cannot read frames. Evict before leasing so reconnect catch-up
    // can rebind. Failed send is the same eviction: one truth, then reconnect.
    if (!isWebSocketOpen(ws)) {
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      return claimWakeResult({
        matched: route.matched,
        delivered: 0,
        owners: 0,
        healed: true,
      });
    }
    let delivered = 0;
    try {
      await this.sockets.ordered.enqueue(ws, "claim_pending", async () => {
        if (this.sockets.get(ws) !== session || !this.backend.claimPending) return;
        if (!isWebSocketOpen(ws)) {
          this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
          return;
        }
        delivered = await this.backend.claimPending(session, async (message) => {
          this.sendForSession(ws, session, message);
        });
        if (delivered > 0) session.lastSeenAt = new Date().toISOString();
      }, true);
    } catch {
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      return claimWakeResult({
        matched: route.matched,
        delivered: 0,
        owners: 0,
        healed: true,
      });
    }
    return claimWakeResult({
      matched: route.matched,
      delivered,
      owners: this.sockets.get(ws) === session ? 1 : 0,
      healed: route.healed,
    });
  }

  /**
   * Write pre-leased, pre-enriched commands straight onto the sole live socket
   * without touching PostgreSQL from this Runtime cell. If the socket is gone
   * or has already advanced past `connectionEpoch`, nothing is written and the
   * Worker releases any unsent leases beside the database.
   */
  async deliverPrepared(
    identity: MachineDaemonRouteIdentity,
    input: { connectionEpoch: number; commands: readonly MachineDaemonServerMessage[] },
  ): Promise<MachineDaemonDeliverPreparedResult> {
    const route = this.resolveSoleRoute(identity);
    if (route.healed) {
      console.error("Machine Daemon route ownership self-healed before direct deliver", {
        ownerUserId: identity.ownerUserId,
        machineId: identity.machineId,
        hostId: identity.hostId,
        matched: route.matched,
      });
    }
    if (!route.owner) {
      return {
        epochMismatch: false,
        ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: route.healed }),
      };
    }
    const [ws, session] = route.owner;
    if (!isWebSocketOpen(ws)) {
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      return {
        epochMismatch: false,
        ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: true }),
      };
    }
    if (session.connectionEpoch !== input.connectionEpoch) {
      return {
        epochMismatch: true,
        ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 1, healed: route.healed }),
      };
    }
    let delivered = 0;
    let healed = route.healed;
    let epochMismatch = false;
    await this.sockets.ordered.enqueue(ws, "deliver_preleased", async () => {
      if (this.sockets.get(ws) !== session) return;
      if (!isWebSocketOpen(ws)) {
        this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
        healed = true;
        return;
      }
      if (session.connectionEpoch !== input.connectionEpoch) {
        epochMismatch = true;
        return;
      }
      this.backend.recordDeliveredCommands?.(session, input.commands);
      for (const command of input.commands) {
        try {
          this.sendForSession(ws, session, command);
          delivered += 1;
        } catch {
          this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
          healed = true;
          break;
        }
      }
      if (delivered > 0) session.lastSeenAt = new Date().toISOString();
    }, true);
    return {
      epochMismatch,
      ...claimWakeResult({
        matched: route.matched,
        delivered,
        owners: this.sockets.get(ws) === session ? 1 : 0,
        healed,
      }),
    };
  }

  private async connect(ws: WebSocket, message: MachineDaemonConnectMessage): Promise<void> {
    const compatibility = machineDaemonCompatibility(
      message.clientVersion,
      message.protocolVersion,
    );
    if (!compatibility.compatible) {
      const upgradeMessage = compatibility.error ?? "Client upgrade required";
      const rejection = { type: "error" as const, requestId: message.requestId, message: upgradeMessage };
      this.sockets.sendOutput(ws, rejection);
      this.sockets.remove(ws);
      ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
      return;
    }
    await this.sockets.answerOperation(ws, message.requestId, MACHINE_DAEMON_FAILURE_COPY.connect, async () => {
      const admit = admissionGate(this.admit);
      let authentication: MachineDaemonAuthorityAuthentication;
      try {
        authentication = await this.backend.authenticate(message, admit);
        admit(authentication.principal.ownerUserId);
      } catch (error) {
        if (!(error instanceof RuntimeSocketRefused)) throw error;
        refuseConnect(this.sockets, ws, message.requestId, error.admission, MACHINE_DAEMON_FAILURE_COPY.connect);
        return;
      }
      assertMachineBinding(message, authentication);
      const now = new Date().toISOString();
      const session: MachineDaemonRuntimeSession = {
        principal: authentication.principal,
        connectionEpoch: authentication.connected.connectionEpoch,
        displayName: message.displayName.trim(),
        clientVersion: cleanOptional(message.clientVersion),
        clientProtocolVersion: message.protocolVersion,
        capabilities: cleanCapabilities(message.capabilities),
        machineMetadata: cleanMetadata(message.machineMetadata),
        lastSeenAt: now,
        connectedAt: now,
        ...(authentication.connected.activation &&
          authentication.connected.activation.phase !== "stable_granted"
          ? { activationPhase: authentication.connected.activation.phase }
          : {}),
      };
      this.sockets.establish(ws, session, authentication.connected);
      this.trackEvictionTask(this.routeReachabilityChanged(session.principal));
      if (!session.activationPhase) {
        // A normal authenticated connection owns the route immediately. A
        // recovering candidate stays invisible until StableGranted.
        this.installSoleRouteOwner(ws, session, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect);
        await this.catchUpReverseDelivery(ws, session);
      }
    });
  }

  private async dispatch(ws: WebSocket, message: ExecutableMachineDaemonMessage): Promise<void> {
    const requestId = "requestId" in message ? message.requestId : undefined;
    let superseded = false;
    await this.sockets.authenticatedOperation(ws, requestId, "Machine Daemon", MACHINE_DAEMON_FAILURE_COPY.report, async (session) => {
      const activationMessage = message.type === "machine_activation_prepare" ||
        message.type === "machine_activation_advance";
      if (session.activationPhase && !activationMessage) {
        throw new RuntimeClientOperationError("machine_activation_fenced");
      }
      if (!session.activationPhase && activationMessage) {
        throw new RuntimeClientOperationError("machine_activation_context_required");
      }
      if (message.type === "machine_standby_status") {
        session.standbySlots = Object.freeze(parseMachineStandbySlots(message.slots));
        session.lastSeenAt = new Date().toISOString();
        return;
      }
      const sendDeferredCompletion = message.type === "machine_text_task_result"
        ? (reply: MachineDaemonCommandCompletionAcked) => this.sockets.answerOperation(
          ws, reply.requestId, MACHINE_DAEMON_FAILURE_COPY.report, () => {
            if (this.sockets.get(ws) === session) this.sockets.sendOutput(ws, reply);
          })
        : undefined;
      const output = await this.backend.execute(session, message, sendDeferredCompletion).catch((error: unknown) => {
        superseded = supersededMachineDaemonConnection(error);
        throw error;
      });
      const delivered = this.sockets.sendOutput(ws, output);
      if (delivered) {
        const receipt = activationReceiptFromOutput(output);
        if (receipt) session.activationPhase = receipt.phase;
        if (receipt?.phase === "stable_granted" || receipt?.phase === "aborted") {
          session.activationPhase = undefined;
          this.installSoleRouteOwner(ws, session, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect);
          await this.catchUpReverseDelivery(ws, session);
        }
      }
      if (message.type === "unregister") this.sockets.remove(ws);
      else if (
        delivered &&
        !session.activationPhase &&
        (message.type === "machine_run_exited" ||
          message.type === "machine_stop_result" ||
          message.type === "machine_run_snapshot" && message.snapshotComplete === true)
      ) {
        // Work issued while these reports were applied is claimed on this same
        // frame, which avoids a Runtime→Runtime wake fetch that would deadlock
        // the isolate. Activation and other inbound frames must not catch-up
        // here: StableGranted already does that once.
        await this.catchUpReverseDelivery(ws, session);
      }
      if (
        message.type === "machine_stop_result" &&
        message.ok === true &&
        typeof message.instanceId === "string" &&
        message.instanceId.trim()
      ) {
        this.onConfirmedInstanceStop?.(message.instanceId.trim());
      }
    });
    // Nothing this connection sends can pass the epoch fence again. Close it as
    // the replaced connection it is; the newer one keeps the route online.
    if (superseded && this.sockets.has(ws)) {
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect);
    }
  }

  private async refresh(ws: WebSocket, message: Message<"refresh_auth">): Promise<void> {
    await this.sockets.authenticatedOperation(ws, message.requestId, "Machine Daemon", MACHINE_DAEMON_FAILURE_COPY.refresh, async (session) => {
      const principal = await this.backend.refresh(message.token, session);
      assertSamePrincipal(session.principal, principal);
      session.principal = { ...principal, hostId: session.principal.hostId, hostName: session.principal.hostName };
      this.sockets.authenticationRefreshed(ws, session,
        (ts) => ({ type: "auth_refreshed", requestId: message.requestId, ts }));
    });
  }

  /** Perform the single catch-up claim attached to a fresh authenticated connect. */
  private async catchUpReverseDelivery(
    ws: WebSocket,
    session: MachineDaemonRuntimeSession,
  ): Promise<void> {
    // Connect already runs inside this socket's ordered frame. Enqueuing the
    // delivery behind that same frame would deadlock it while awaiting itself.
    try {
      await this.backend.connected?.(session, async (message) => this.sendForSession(ws, session, message));
    } catch (error) {
      if (!(error instanceof MachineDaemonDeliveryBindingLost)) throw error;
      // The backend has attempted to release the unsent batch. A replaced socket already
      // lost its route: do not unregister its successor or answer its old
      // connect frame. A closed current owner must leave presence too.
      const current = this.sockets.get(ws) === session;
      if (current) this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      console.warn("Machine Daemon catch-up lost its delivery binding", {
        reason: current ? "closed" : "replaced",
      });
    }
  }

  private sendForSession(ws: WebSocket, session: Readonly<MachineDaemonRuntimeSession>, message: MachineDaemonServerMessage): void {
    if (this.sockets.get(ws) !== session || !isWebSocketOpen(ws)) {
      throw new MachineDaemonDeliveryBindingLost("Machine Daemon reverse delivery binding was lost");
    }
    this.sockets.send(ws, message);
  }

  /**
   * Close every other authenticated socket for the same control-plane route.
   * Does not call Authority disconnect: the route remains enrolled under the
   * surviving owner. `remove` before `close` so the late close callback does
   * not unregister the live principal.
   */
  private installSoleRouteOwner(
    keep: WebSocket,
    session: Readonly<MachineDaemonRuntimeSession>,
    close: RouteCloseReason,
  ): void {
    for (const [existingSocket, existingSession] of Array.from(this.sockets.entries())) {
      if (existingSocket === keep) continue;
      if (!sameRouteIdentity(existingSession.principal, session.principal)) continue;
      this.evictRouteSocket(existingSocket, close);
    }
  }

  /**
   * Resolve the single reverse-delivery owner for a route. If duplicates
   * still exist (for example from a race between rehydrate and connect), keep
   * the most recently seen session and close the rest before any claim.
   */
  private resolveSoleRoute(identity: MachineDaemonRouteIdentity): {
    matched: number;
    healed: boolean;
    owner?: [WebSocket, MachineDaemonRuntimeSession];
  } {
    const candidates = [...this.sockets.entries()].filter(([, session]) =>
      !session.activationPhase && sameRouteIdentity(session.principal, identity)
    );
    if (candidates.length === 0) {
      return { matched: 0, healed: false };
    }
    if (candidates.length === 1) {
      return { matched: 1, healed: false, owner: candidates[0] };
    }
    candidates.sort((left, right) => compareRouteRecency(right[1], left[1]));
    const winner = candidates[0]!;
    for (const [socket] of candidates.slice(1)) {
      this.evictRouteSocket(socket, MACHINE_DAEMON_ROUTE_CLOSE.selfHealedDuplicate);
    }
    return {
      matched: candidates.length,
      healed: true,
      owner: this.sockets.get(winner[0]) === winner[1] ? winner : undefined,
    };
  }

  private evictRouteSocket(ws: WebSocket, close: RouteCloseReason): void {
    const session = this.sockets.get(ws);
    this.sockets.remove(ws);
    try {
      // Drop hibernation attachment so a later DO wake cannot resurrect this
      // zombie as a second claimer for the same machine route.
      ws.serializeAttachment?.(null);
    } catch {
      // Attachment clearing is best-effort; close still demotes the socket.
    }
    ws.close(close.code, close.reason);
    // remove() before close so a late close cannot unregister a surviving
    // owner. That also means handleClose finds no session and never persists
    // offline. A failedDeliver eviction of the last owner must persist, or
    // catalog stays hollow-online while reverse delivery is gone.
    if (
      session &&
      shouldPersistMachineDaemonOfflineAfterEvict(close, this.remainingRouteOwners(session.principal))
    ) {
      const task = Promise.allSettled([
        Promise.resolve(this.backend.disconnected(session, {
          code: close.code,
          reason: close.reason,
          wasClean: false,
        })),
        this.routeReachabilityChanged(session.principal),
      ]).then(() => undefined);
      this.trackEvictionTask(task);
    }
  }

  private remainingRouteOwners(identity: MachineDaemonRouteIdentity): number {
    let owners = 0;
    for (const [, owner] of this.sockets.entries()) {
      if (!owner.activationPhase && sameRouteIdentity(owner.principal, identity)) owners += 1;
    }
    return owners;
  }
}

export function shouldPersistMachineDaemonOfflineAfterEvict(
  close: { code: number },
  remainingOwners: number,
): boolean {
  return (close.code === MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver.code ||
    close.code === MACHINE_DAEMON_ROUTE_CLOSE.silentHeartbeat.code) && remainingOwners === 0;
}

function activationReceiptFromOutput(
  output: MachineDaemonServerMessage | readonly MachineDaemonServerMessage[] | undefined,
): MachineDaemonActivationReceipt | undefined {
  const messages = output === undefined ? [] : Array.isArray(output) ? output : [output];
  return messages.find((message) => message.type === "machine_activation_receipt") as
    MachineDaemonActivationReceipt | undefined;
}

export { machineDaemonCompatibility };

function compareRouteRecency(
  left: Readonly<MachineDaemonRuntimeSession>,
  right: Readonly<MachineDaemonRuntimeSession>,
): number {
  const leftSeen = Date.parse(left.lastSeenAt) || 0;
  const rightSeen = Date.parse(right.lastSeenAt) || 0;
  if (leftSeen !== rightSeen) return leftSeen - rightSeen;
  const leftConnected = Date.parse(left.connectedAt) || 0;
  const rightConnected = Date.parse(right.connectedAt) || 0;
  return leftConnected - rightConnected;
}

/**
 * What a daemon reads when one of its own frames fails for a reason that has no
 * public copy. Each names the operation that failed: the earlier single line,
 * "Workstation request could not be completed", read on a daemon as a request
 * meant for a machine called Workstation. The cause is in the frame's
 * `failure.code` and `failure.diagnosticId`.
 */
export const MACHINE_DAEMON_FAILURE_COPY = {
  connect: "The Hub could not complete this Machine Daemon connect",
  report: "The Hub could not complete this Machine Daemon report",
  refresh: "The Hub could not complete this Machine Daemon credential refresh",
} as const;

function assertMachineBinding(
  message: MachineDaemonConnectMessage,
  authentication: MachineDaemonAuthorityAuthentication,
): void {
  const principal = authentication.principal;
  const daemon = authentication.connected.daemon;
  if (!message.token.trim() || !message.displayName.trim() ||
      message.machineId.trim() !== principal.machineId ||
      daemon.userId !== principal.ownerUserId || daemon.email !== principal.ownerEmail ||
      daemon.machineId !== principal.machineId) {
    throw new RuntimeClientOperationError("machine_credential_mismatch");
  }
}

function assertSamePrincipal(
  expected: MachineDaemonAuthorityPrincipal,
  actual: MachineDaemonAuthorityPrincipal,
): void {
  if (!sameRouteIdentity(expected, actual)) {
    throw new RuntimeClientOperationError("machine_credential_mismatch");
  }
}

export function sameRouteIdentity(
  left: MachineDaemonRouteIdentity,
  right: MachineDaemonRouteIdentity,
): boolean {
  return left.ownerUserId === right.ownerUserId &&
    left.machineId === right.machineId;
}

/** Map key for per-route state; equal exactly when `sameRouteIdentity` holds. */
export function machineDaemonRouteKey(identity: MachineDaemonRouteIdentity): string {
  return JSON.stringify([identity.ownerUserId, identity.machineId]);
}

function cleanOptional(value: string | undefined): string | undefined {
  const clean = value?.trim();
  return clean || undefined;
}

function cleanCapabilities(value: readonly string[] | undefined): readonly string[] {
  return Object.freeze(Array.from(new Set(
    (value ?? []).map((item) => item.trim()).filter(Boolean),
  )).sort());
}

function cleanMetadata(value: Record<string, unknown> | undefined): Readonly<Record<string, unknown>> {
  return Object.freeze({ ...value });
}

function claimWakeResult(
  result: Omit<MachineDaemonClaimWakeResult, "deliverable">,
): MachineDaemonClaimWakeResult {
  return {
    ...result,
    deliverable: machineDaemonDeliverable(result),
  };
}
