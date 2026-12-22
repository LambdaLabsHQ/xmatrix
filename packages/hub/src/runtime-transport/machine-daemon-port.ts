import { AGENT_BOOTSTRAP_PROMPTS, AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS, BOOTSTRAP_PROMPT_TEXTS_CAPABILITY } from "../agent-bootstrap";
import type {
  MachineDaemonActivationReceipt,
  MachineDaemonCliReleaseNotice,
  MachineDaemonClientMessage,
  MachineDaemonCommandCompletionAcked,
  MachineDaemonConnectMessage,
  MachineDaemonServerMessage,
  MachineDaemonWarmStandbyCommand,
} from "@xmatrix/protocol/connections/machine-daemon";
import {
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
import { isWebSocketOpen, RuntimeSocketState, type RuntimeSocketCloseArgs } from "./ordered-socket-dispatch";
import {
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
import {
  authenticateWithAdmission,
  closedOnRehydrateGuard,
  createErrorFrame,
  orderedConnectionPort,
  rejectIncompatibleConnect,
  trimNonEmpty,
} from "./relay-socket-port-shared";

type Message<Type extends MachineDaemonClientMessage["type"]> = Extract<MachineDaemonClientMessage, { type: Type }>;
type ExecutableMachineDaemonMessage = Exclude<
  MachineDaemonClientMessage,
  MachineDaemonConnectMessage | Message<"ping"> | Message<"refresh_auth">
>;

/** Close codes reserved for Machine Daemon route ownership changes (never 4003). */
export const MACHINE_DAEMON_ROUTE_CLOSE = Object.freeze({
  replacedByConnect: Object.freeze({ code: 4001, reason: "Replaced by a newer Machine Daemon connection" }),
  replacedByRehydrate: Object.freeze({ code: 4001, reason: "Replaced by Machine Daemon route hibernation restore" }),
  selfHealedDuplicate: Object.freeze({ code: 4002, reason: "Duplicate Machine Daemon route self-healed" }),
  failedDeliver: Object.freeze({ code: 4004, reason: "Machine Daemon reverse delivery failed" }),
  silentHeartbeat: Object.freeze({ code: 4005, reason: "Machine Daemon edge heartbeat went silent" }),
});

export const MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY = "machine_daemon_edge_heartbeat_v1";
export const MACHINE_DAEMON_EDGE_HEARTBEAT_MS = 15_000;
export const MACHINE_DAEMON_EDGE_SILENCE_MS = 3 * MACHINE_DAEMON_EDGE_HEARTBEAT_MS;
export const MACHINE_DAEMON_RUN_WATCH_MS = 30_000;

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
  activationPhase?: MachineDaemonActivationReceipt["phase"];
  catalogHealNotBefore?: string;
  standbySlots?: readonly MachineStandbySlotSummary[];
}

export interface MachineDaemonRouteIdentity {
  ownerUserId: string;
  machineId: string;
  hostId: string;
}

export interface MachineDaemonClaimWakeResult {
  matched: number;
  delivered: number;
  owners: number;
  healed: boolean;
  deliverable: boolean;
}

export interface MachineDaemonDeliverPreparedResult extends MachineDaemonClaimWakeResult {
  epochMismatch: boolean;
}

export interface MachineDaemonSocketBackend {
  authenticate(message: MachineDaemonConnectMessage, admit?: (ownerUserId: string) => void): Promise<MachineDaemonAuthorityAuthentication>;
  refresh(token: string, session: Readonly<MachineDaemonRuntimeSession>): Promise<MachineDaemonAuthorityPrincipal>;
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
  recordDeliveredCommands?(
    session: Readonly<MachineDaemonRuntimeSession>,
    commands: readonly MachineDaemonServerMessage[],
  ): void;
  disconnected(
    session: Readonly<MachineDaemonRuntimeSession>,
    details: { code?: number; reason?: string; wasClean?: boolean },
  ): void | Promise<void>;
  confirmOnline?(session: Readonly<MachineDaemonRuntimeSession>): Promise<void>;
}

type RouteCloseReason = (typeof MACHINE_DAEMON_ROUTE_CLOSE)[keyof typeof MACHINE_DAEMON_ROUTE_CLOSE];

class MachineDaemonDeliveryBindingLost extends Error {}

/**
 * Pure Authority composition for `/ws/machine-daemons`.
 * Invariant: at most one reverse-delivery owner per `(ownerUserId, machineId)`.
 */
export class MachineDaemonRuntimeTransport {
  readonly controller: MachineDaemonConnectionController;
  private readonly sockets: RuntimeSocketState<MachineDaemonRuntimeSession, MachineDaemonServerMessage>;
  private readonly backend: MachineDaemonSocketBackend;
  private readonly pendingEvictionTasks = new Set<Promise<void>>();

  constructor(
    backend: MachineDaemonSocketBackend,
    private readonly onConfirmedInstanceStop?: (instanceId: string) => void,
    private readonly onRouteReachabilityChange?: (identity: MachineDaemonRouteIdentity) => void | Promise<void>,
    private readonly admit?: RuntimeSocketAdmit,
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {
    this.backend = backend;
    this.sockets = new RuntimeSocketState(
      "Machine Daemon",
      createErrorFrame,
      async (session, details) => {
        try {
          await this.backend.disconnected(session, details);
        } finally {
          await this.routeReachabilityChanged(session.principal);
        }
      },
    );
    const port: MachineDaemonConnectionPort = {
      ...orderedConnectionPort(this.sockets, this.connect.bind(this), this.refresh.bind(this)),
      dispatch: (ws, message) => this.sockets.ordered.schedule(this.dispatch(ws, message)),
    };
    this.controller = new MachineDaemonConnectionController(port);
  }

  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    const input = decodeMachineDaemonConnectionInput(frame, this.controller.socket.isConnected(ws));
    if (input.ok && input.message.type === "ping") {
      this.controller.handleFrame(ws, frame);
      this.scheduleCatalogHeal(ws);
      return Promise.resolve();
    }
    this.scheduleCatalogHeal(ws);
    return this.sockets.ordered.run(
      ws,
      input.ok ? input.message.type : "frame",
      () => this.controller.handleFrame(ws, frame),
    );
  }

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

  isRouteReachable(identity: MachineDaemonRouteIdentity): boolean {
    return this.findOpenRouteSession(identity) !== undefined;
  }

  liveRouteClientVersion(identity: MachineDaemonRouteIdentity): string | null {
    const session = this.findOpenRouteSession(identity);
    return session ? (session.clientVersion ?? "") : null;
  }

  private findOpenRouteSession(identity: MachineDaemonRouteIdentity): MachineDaemonRuntimeSession | undefined {
    for (const [ws, session] of this.sockets.entries()) {
      if (sameRouteIdentity(session.principal, identity) && isWebSocketOpen(ws)) return session;
    }
    return undefined;
  }

  private isEdgeHeartbeatSession(session: Readonly<MachineDaemonRuntimeSession>): boolean {
    return !session.activationPhase && session.capabilities.includes(MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY);
  }

  evictSilent(heartbeatAt: MachineDaemonEdgeHeartbeatAt, options: { now?: number; except?: WebSocket } = {}): number {
    const now = options.now ?? Date.now();
    let evicted = 0;
    for (const [ws, session] of Array.from(this.sockets.entries())) {
      if (ws === options.except || !this.isEdgeHeartbeatSession(session)) continue;
      let answered: number | undefined;
      try { answered = heartbeatAt(ws)?.getTime(); } catch { continue; }
      const last = Math.max(answered ?? 0, Date.parse(session.connectedAt) || 0);
      if (now - last <= MACHINE_DAEMON_EDGE_SILENCE_MS) continue;
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.silentHeartbeat);
      evicted += 1;
    }
    return evicted;
  }

  edgeHeartbeatRoutes(): MachineDaemonRouteIdentity[] {
    return [...this.sockets.entries()]
      .filter(([, session]) => this.isEdgeHeartbeatSession(session))
      .map(([, session]) => session.principal);
  }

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
    return Promise.resolve()
      .then(() => this.onRouteReachabilityChange!({
        ownerUserId: identity.ownerUserId, machineId: identity.machineId, hostId: identity.hostId,
      }))
      .catch((error: unknown) => console.error("Machine Daemon reachability fanout failed", error));
  }

  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }
  session(ws: WebSocket): Readonly<MachineDaemonRuntimeSession> | undefined { return this.sockets.get(ws); }

  hibernationAttachment(ws: WebSocket): MachineDaemonHibernationAttachment | undefined {
    const session = this.sockets.get(ws);
    return session && !session.activationPhase ? serializeMachineDaemonHibernationAttachment(session) : undefined;
  }

  rehydrate(ws: WebSocket, value: unknown): boolean {
    const attachment = parseMachineDaemonHibernationAttachment(value);
    if (!attachment) return false;
    const compatible = machineDaemonCompatibility(
      attachment.session.clientVersion,
      attachment.session.clientProtocolVersion,
    ).compatible;
    if (closedOnRehydrateGuard(ws, compatible, this.admit, attachment.session.principal.ownerUserId)) return true;
    const newestPeer = [...this.sockets.entries()]
      .filter(([socket, session]) => socket !== ws && sameRouteIdentity(session.principal, attachment.session.principal))
      .map(([, session]) => session)
      .sort((left, right) => compareRouteRecency(right, left))[0];
    if (newestPeer && compareRouteRecency(newestPeer, attachment.session) > 0) {
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.replacedByRehydrate);
      return true;
    }
    this.installSoleRouteOwner(ws, attachment.session, MACHINE_DAEMON_ROUTE_CLOSE.replacedByRehydrate);
    this.sockets.restore(ws, attachment.session);
    return true;
  }

  handleClose(...args: RuntimeSocketCloseArgs): Promise<void> {
    return this.sockets.closeWithController(this.controller.socket, ...args);
  }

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

  private async deliverIfCapable(
    identity: MachineDaemonRouteIdentity,
    capability: string,
    buildMessage: (session: Readonly<MachineDaemonRuntimeSession>) => MachineDaemonServerMessage,
  ): Promise<boolean> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner || !route.owner[1].capabilities.includes(capability)) return false;
    return (await this.deliver(identity, buildMessage(route.owner[1]))) > 0;
  }

  checkCliUpdate(identity: MachineDaemonRouteIdentity, requestId: string): Promise<boolean> {
    return this.deliverIfCapable(identity, MACHINE_CLI_UPDATE_CHECK_CAPABILITY, () => ({
      type: "machine_cli_update_check",
      requestId,
    }));
  }

  notifyHandoffRelay(
    identity: MachineDaemonRouteIdentity,
    signal: { transferId: string; pipePath: string; pipeToken: string },
  ): Promise<boolean> {
    return this.deliverIfCapable(identity, MACHINE_HANDOFF_P2P_CAPABILITY, () => ({
      type: "machine_handoff_relay",
      ...signal,
    }));
  }

  standbySlotsForOwner(
    ownerUserId: string,
    machineIds?: readonly string[],
  ): Record<string, { warmCapable: boolean; slots: MachineStandbySlotSummary[] }> {
    const filter = machineIds && machineIds.length > 0 ? new Set(machineIds) : null;
    const byMachine: Record<string, { warmCapable: boolean; slots: MachineStandbySlotSummary[]; epoch: number }> = {};
    for (const [ws, session] of this.sockets.entries()) {
      if (session.activationPhase || !isWebSocketOpen(ws) || session.principal.ownerUserId !== ownerUserId) continue;
      const machineId = session.principal.machineId;
      if (filter && !filter.has(machineId)) continue;
      if (byMachine[machineId] && byMachine[machineId].epoch > session.connectionEpoch) continue;
      byMachine[machineId] = {
        warmCapable: session.capabilities.includes(MACHINE_WARM_STANDBY_CAPABILITY),
        slots: session.standbySlots ? [...session.standbySlots] : [],
        epoch: session.connectionEpoch,
      };
    }
    return Object.fromEntries(
      Object.entries(byMachine).map(([id, { warmCapable, slots }]) => [id, { warmCapable, slots }]),
    );
  }

  warmStandby(identity: MachineDaemonRouteIdentity, command: MachineDaemonWarmStandbyCommand): Promise<boolean> {
    return this.deliverIfCapable(identity, MACHINE_WARM_STANDBY_CAPABILITY, (session) =>
      withMachineSpawnHarness({
        ...command,
        bootstrapPrompts: session.capabilities.includes(BOOTSTRAP_PROMPT_TEXTS_CAPABILITY)
          ? AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS
          : AGENT_BOOTSTRAP_PROMPTS,
      }) as MachineDaemonWarmStandbyCommand);
  }

  async deliver(identity: MachineDaemonRouteIdentity, message: MachineDaemonServerMessage): Promise<number> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner) return 0;
    const [ws, session] = route.owner;
    await this.sockets.ordered.enqueue(ws, "deliver", async () => {
      if (this.sockets.get(ws) !== session) return;
      this.sockets.send(ws, message);
    }, true);
    return this.sockets.get(ws) === session ? 1 : 0;
  }

  private resolveOpenSoleRoute(identity: MachineDaemonRouteIdentity, contextLabel: string): {
    matched: number;
    healed: boolean;
    owner?: [WebSocket, MachineDaemonRuntimeSession];
  } {
    const route = this.resolveSoleRoute(identity);
    if (route.healed) {
      console.error(`Machine Daemon route ownership self-healed before ${contextLabel}`, {
        ownerUserId: identity.ownerUserId,
        machineId: identity.machineId,
        hostId: identity.hostId,
        matched: route.matched,
      });
    }
    if (route.owner && !isWebSocketOpen(route.owner[0])) {
      this.evictRouteSocket(route.owner[0], MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      return { matched: route.matched, healed: true };
    }
    return route;
  }

  private async runOnOpenSoleRoute(
    identity: MachineDaemonRouteIdentity,
    label: string,
    kind: "claim_pending" | "deliver_preleased",
    expectedEpoch: number | undefined,
    work: (ws: WebSocket, session: MachineDaemonRuntimeSession) => Promise<{ delivered: number; healed?: boolean }>,
  ): Promise<MachineDaemonDeliverPreparedResult> {
    const route = this.resolveOpenSoleRoute(identity, label);
    if (!route.owner) {
      return { epochMismatch: false, ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: route.healed }) };
    }
    const [ws, session] = route.owner;
    if (expectedEpoch !== undefined && session.connectionEpoch !== expectedEpoch) {
      return { epochMismatch: true, ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 1, healed: route.healed }) };
    }
    let delivered = 0;
    let healed = route.healed;
    let epochMismatch = false;
    try {
      await this.sockets.ordered.enqueue(ws, kind, async () => {
        if (this.sockets.get(ws) !== session) return;
        if (!isWebSocketOpen(ws)) {
          this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
          healed = true;
          return;
        }
        if (expectedEpoch !== undefined && session.connectionEpoch !== expectedEpoch) {
          epochMismatch = true;
          return;
        }
        const outcome = await work(ws, session);
        delivered = outcome.delivered;
        if (outcome.healed) healed = true;
        if (delivered > 0) session.lastSeenAt = new Date().toISOString();
      }, true);
    } catch {
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      return { epochMismatch: false, ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: true }) };
    }
    return {
      epochMismatch,
      ...claimWakeResult({ matched: route.matched, delivered, owners: this.sockets.get(ws) === session ? 1 : 0, healed }),
    };
  }

  async claimPending(identity: MachineDaemonRouteIdentity): Promise<MachineDaemonClaimWakeResult> {
    if (!this.backend.claimPending) {
      const route = this.resolveOpenSoleRoute(identity, "claim");
      return claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: route.healed });
    }
    const { epochMismatch: _m, ...result } = await this.runOnOpenSoleRoute(
      identity, "claim", "claim_pending", undefined,
      async (ws, session) => ({
        delivered: await this.backend.claimPending!(session, async (message) => this.sendForSession(ws, session, message)),
      }),
    );
    return result;
  }

  deliverPrepared(
    identity: MachineDaemonRouteIdentity,
    input: { connectionEpoch: number; commands: readonly MachineDaemonServerMessage[] },
  ): Promise<MachineDaemonDeliverPreparedResult> {
    return this.runOnOpenSoleRoute(identity, "direct deliver", "deliver_preleased", input.connectionEpoch, async (ws, session) => {
      this.backend.recordDeliveredCommands?.(session, input.commands);
      let delivered = 0;
      for (const command of input.commands) {
        try {
          this.sendForSession(ws, session, command);
          delivered += 1;
        } catch {
          this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
          return { delivered, healed: true };
        }
      }
      return { delivered };
    });
  }

  private async connect(ws: WebSocket, message: MachineDaemonConnectMessage): Promise<void> {
    if (rejectIncompatibleConnect(
      this.sockets,
      ws,
      message.requestId,
      machineDaemonCompatibility(message.clientVersion, message.protocolVersion),
    )) {
      return;
    }
    await this.sockets.answerOperation(ws, message.requestId, MACHINE_DAEMON_FAILURE_COPY.connect, async () => {
      let authentication: MachineDaemonAuthorityAuthentication;
      try {
        authentication = await authenticateWithAdmission(
          this.admit,
          (gate) => this.backend.authenticate(message, gate),
          (auth) => auth.principal.ownerUserId,
        );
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
        clientVersion: trimNonEmpty(message.clientVersion),
        clientProtocolVersion: message.protocolVersion,
        capabilities: Object.freeze(Array.from(new Set((message.capabilities ?? []).map((item) => item.trim()).filter(Boolean))).sort()),
        machineMetadata: Object.freeze({ ...message.machineMetadata }),
        lastSeenAt: now,
        connectedAt: now,
        ...(authentication.connected.activation && authentication.connected.activation.phase !== "stable_granted"
          ? { activationPhase: authentication.connected.activation.phase }
          : {}),
      };
      this.sockets.establish(ws, session, authentication.connected);
      this.trackEvictionTask(this.routeReachabilityChanged(session.principal));
      if (!session.activationPhase) {
        this.installSoleRouteOwner(ws, session, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect);
        await this.catchUpReverseDelivery(ws, session);
      }
    });
  }

  private async dispatch(ws: WebSocket, message: ExecutableMachineDaemonMessage): Promise<void> {
    const requestId = "requestId" in message ? message.requestId : undefined;
    let superseded = false;
    await this.sockets.authenticatedOperation(ws, requestId, "Machine Daemon", MACHINE_DAEMON_FAILURE_COPY.report, async (session) => {
      const activationMessage = message.type === "machine_activation_prepare" || message.type === "machine_activation_advance";
      if (session.activationPhase && !activationMessage) throw new RuntimeClientOperationError("machine_activation_fenced");
      if (!session.activationPhase && activationMessage) throw new RuntimeClientOperationError("machine_activation_context_required");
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
          (message.type === "machine_run_snapshot" && message.snapshotComplete === true))
      ) {
        await this.catchUpReverseDelivery(ws, session);
      }
      if (message.type === "machine_stop_result" && message.ok === true) {
        const stoppedId = trimNonEmpty(message.instanceId);
        if (stoppedId) this.onConfirmedInstanceStop?.(stoppedId);
      }
    });
    if (superseded && this.sockets.has(ws)) {
      this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect);
    }
  }

  private async refresh(ws: WebSocket, message: Message<"refresh_auth">): Promise<void> {
    await this.sockets.authenticatedOperation(ws, message.requestId, "Machine Daemon", MACHINE_DAEMON_FAILURE_COPY.refresh, async (session) => {
      const principal = await this.backend.refresh(message.token, session);
      if (!sameRouteIdentity(session.principal, principal)) {
        throw new RuntimeClientOperationError("machine_credential_mismatch");
      }
      session.principal = { ...principal, hostId: session.principal.hostId, hostName: session.principal.hostName };
      this.sockets.authenticationRefreshed(ws, session, (ts) => ({ type: "auth_refreshed", requestId: message.requestId, ts }));
    });
  }

  private async catchUpReverseDelivery(ws: WebSocket, session: MachineDaemonRuntimeSession): Promise<void> {
    try {
      await this.backend.connected?.(session, async (message) => this.sendForSession(ws, session, message));
    } catch (error) {
      if (!(error instanceof MachineDaemonDeliveryBindingLost)) throw error;
      const current = this.sockets.get(ws) === session;
      if (current) this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      console.warn("Machine Daemon catch-up lost its delivery binding", { reason: current ? "closed" : "replaced" });
    }
  }

  private sendForSession(ws: WebSocket, session: Readonly<MachineDaemonRuntimeSession>, message: MachineDaemonServerMessage): void {
    if (this.sockets.get(ws) !== session || !isWebSocketOpen(ws)) {
      throw new MachineDaemonDeliveryBindingLost("Machine Daemon reverse delivery binding was lost");
    }
    this.sockets.send(ws, message);
  }

  private installSoleRouteOwner(
    keep: WebSocket,
    session: Readonly<MachineDaemonRuntimeSession>,
    close: RouteCloseReason,
  ): void {
    for (const [existingSocket, existingSession] of Array.from(this.sockets.entries())) {
      if (existingSocket !== keep && sameRouteIdentity(existingSession.principal, session.principal)) {
        this.evictRouteSocket(existingSocket, close);
      }
    }
  }

  private routeOwners(identity: MachineDaemonRouteIdentity): Array<[WebSocket, MachineDaemonRuntimeSession]> {
    return [...this.sockets.entries()].filter(([, session]) => !session.activationPhase && sameRouteIdentity(session.principal, identity));
  }

  private resolveSoleRoute(identity: MachineDaemonRouteIdentity): {
    matched: number;
    healed: boolean;
    owner?: [WebSocket, MachineDaemonRuntimeSession];
  } {
    const candidates = this.routeOwners(identity);
    if (candidates.length === 0) return { matched: 0, healed: false };
    if (candidates.length === 1) return { matched: 1, healed: false, owner: candidates[0] };
    candidates.sort((left, right) => compareRouteRecency(right[1], left[1]));
    const winner = candidates[0]!;
    for (const [socket] of candidates.slice(1)) this.evictRouteSocket(socket, MACHINE_DAEMON_ROUTE_CLOSE.selfHealedDuplicate);
    return { matched: candidates.length, healed: true, owner: this.sockets.get(winner[0]) === winner[1] ? winner : undefined };
  }

  private evictRouteSocket(ws: WebSocket, close: RouteCloseReason): void {
    const session = this.sockets.get(ws);
    this.sockets.remove(ws);
    try { ws.serializeAttachment?.(null); } catch { /* Best-effort attachment clear. */ }
    ws.close(close.code, close.reason);
    if (session && shouldPersistMachineDaemonOfflineAfterEvict(close, this.routeOwners(session.principal).length)) {
      this.trackEvictionTask(Promise.allSettled([
        Promise.resolve(this.backend.disconnected(session, { code: close.code, reason: close.reason, wasClean: false })),
        this.routeReachabilityChanged(session.principal),
      ]).then(() => undefined));
    }
  }
}

export function shouldPersistMachineDaemonOfflineAfterEvict(close: { code: number }, remainingOwners: number): boolean {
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
  const seenDelta = (Date.parse(left.lastSeenAt) || 0) - (Date.parse(right.lastSeenAt) || 0);
  return seenDelta !== 0 ? seenDelta : (Date.parse(left.connectedAt) || 0) - (Date.parse(right.connectedAt) || 0);
}

export const MACHINE_DAEMON_FAILURE_COPY = {
  connect: "The Hub could not complete this Machine Daemon connect",
  report: "The Hub could not complete this Machine Daemon report",
  refresh: "The Hub could not complete this Machine Daemon credential refresh",
} as const;

function assertMachineBinding(
  message: MachineDaemonConnectMessage,
  authentication: MachineDaemonAuthorityAuthentication,
): void {
  const { principal, connected: { daemon } } = authentication;
  if (!message.token.trim() || !message.displayName.trim() ||
      message.machineId.trim() !== principal.machineId ||
      daemon.userId !== principal.ownerUserId || daemon.email !== principal.ownerEmail ||
      daemon.machineId !== principal.machineId) {
    throw new RuntimeClientOperationError("machine_credential_mismatch");
  }
}

export function sameRouteIdentity(
  left: MachineDaemonRouteIdentity,
  right: MachineDaemonRouteIdentity,
): boolean {
  return left.ownerUserId === right.ownerUserId && left.machineId === right.machineId;
}

export function machineDaemonRouteKey(identity: MachineDaemonRouteIdentity): string {
  return JSON.stringify([identity.ownerUserId, identity.machineId]);
}

function claimWakeResult(result: Omit<MachineDaemonClaimWakeResult, "deliverable">): MachineDaemonClaimWakeResult {
  return { ...result, deliverable: machineDaemonDeliverable(result) };
}
