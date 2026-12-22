import {
  machineDaemonCleanCapabilitiesJson, machineDaemonPlanCatalogHealJson, machineDaemonPlanDeliverPreparedGate,
  machineDaemonPlanDispatchGateJson, machineDaemonPlanDispatchPostJson, machineDaemonPlanEvictSilentJson,
  machineDaemonPlanRehydrateRouteJson, machineDaemonPlanResolveSoleRouteJson, machineDaemonPlanStandbySlotsJson,
  machineDaemonRouteKey as mbtMachineDaemonRouteKey, machineDaemonSameRouteIdentity,
  machineDaemonShouldPersistOffline, machineDaemonValidateConnectBinding,
} from "#mbt/runtime_and_do_core";
import { AGENT_BOOTSTRAP_PROMPTS, AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS, BOOTSTRAP_PROMPT_TEXTS_CAPABILITY } from "../agent-bootstrap";
import {
  type MachineDaemonActivationReceipt, type MachineDaemonCliReleaseNotice, type MachineDaemonClientMessage,
  type MachineDaemonCommandCompletionAcked, type MachineDaemonConnectMessage, type MachineDaemonServerMessage,
  type MachineDaemonWarmStandbyCommand,
} from "@xmatrix/protocol/connections/machine-daemon";
import {
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, cliReleaseChannelOf, cliReleaseSupersedes,
  MACHINE_CLI_RELEASE_CAPABILITY, MACHINE_CLI_UPDATE_CHECK_CAPABILITY, MACHINE_HANDOFF_P2P_CAPABILITY,
  MACHINE_WARM_STANDBY_CAPABILITY, parseMachineStandbySlots, withMachineSpawnHarness, type MachineStandbySlotSummary,
} from "@xmatrix/protocol";
import { decodeMachineDaemonConnectionInput, MachineDaemonConnectionController, type MachineDaemonConnectionPort } from "../connections/machine-daemon/controller";
import { RuntimeClientOperationError, supersededMachineDaemonConnection } from "./runtime-operation-failure";
import { isWebSocketOpen, RuntimeSocketState } from "./ordered-socket-dispatch";
import { admissionGate, closedIfRefused, daemonClientCompatibility as machineDaemonCompatibility, refuseConnect, RuntimeSocketRefused, type RuntimeSocketAdmit } from "./runtime-socket-admission";
import { MACHINE_DAEMON_CATALOG_HEAL_INTERVAL_MS, parseMachineDaemonHibernationAttachment, serializeMachineDaemonHibernationAttachment, type MachineDaemonHibernationAttachment } from "./machine-daemon-hibernation";
import { machineDaemonDeliverable } from "./machine-daemon-deliverable";
import { shieldJson } from "../mbt-json";

type Message<Type extends MachineDaemonClientMessage["type"]> = Extract<MachineDaemonClientMessage, { type: Type }>;
type ExecutableMachineDaemonMessage = Exclude<MachineDaemonClientMessage, MachineDaemonConnectMessage | Message<"ping"> | Message<"refresh_auth">>;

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
export const MACHINE_DAEMON_FAILURE_COPY = {
  connect: "The Hub could not complete this Machine Daemon connect",
  report: "The Hub could not complete this Machine Daemon report",
  refresh: "The Hub could not complete this Machine Daemon credential refresh",
} as const;

export { machineDaemonCompatibility };
export type MachineDaemonEdgeHeartbeatAt = (ws: WebSocket) => Date | null | undefined;
export interface MachineDaemonAuthorityPrincipal { ownerUserId: string; ownerEmail: string; machineId: string; hostId: string; hostName?: string; hostname?: string }
export interface MachineDaemonAuthorityAuthentication { principal: MachineDaemonAuthorityPrincipal; connected: Extract<MachineDaemonServerMessage, { type: "machine_daemon_connected" }> }
export interface MachineDaemonRuntimeSession {
  principal: MachineDaemonAuthorityPrincipal; connectionEpoch: number; displayName: string; clientVersion?: string; clientProtocolVersion?: number;
  capabilities: readonly string[]; machineMetadata: Readonly<Record<string, unknown>>; connectedAt: string; lastSeenAt: string;
  activationPhase?: MachineDaemonActivationReceipt["phase"]; catalogHealNotBefore?: string; standbySlots?: readonly MachineStandbySlotSummary[];
}
export interface MachineDaemonRouteIdentity { ownerUserId: string; machineId: string; hostId: string }
export interface MachineDaemonClaimWakeResult { matched: number; delivered: number; owners: number; healed: boolean; deliverable: boolean }
export interface MachineDaemonDeliverPreparedResult extends MachineDaemonClaimWakeResult { epochMismatch: boolean }
export interface MachineDaemonSocketBackend {
  authenticate(message: MachineDaemonConnectMessage, admit?: (ownerUserId: string) => void): Promise<MachineDaemonAuthorityAuthentication>;
  refresh(token: string, session: Readonly<MachineDaemonRuntimeSession>): Promise<MachineDaemonAuthorityPrincipal>;
  execute(session: Readonly<MachineDaemonRuntimeSession>, message: ExecutableMachineDaemonMessage, sendDeferredCompletion?: (reply: MachineDaemonCommandCompletionAcked) => Promise<void>): Promise<MachineDaemonServerMessage | readonly MachineDaemonServerMessage[] | undefined>;
  connected?(session: Readonly<MachineDaemonRuntimeSession>, deliver: (message: MachineDaemonServerMessage) => Promise<void>): void | Promise<void>;
  claimPending?(session: Readonly<MachineDaemonRuntimeSession>, deliver: (message: MachineDaemonServerMessage) => Promise<void>): Promise<number>;
  recordDeliveredCommands?(session: Readonly<MachineDaemonRuntimeSession>, commands: readonly MachineDaemonServerMessage[]): void;
  disconnected(session: Readonly<MachineDaemonRuntimeSession>, details: { code?: number; reason?: string; wasClean?: boolean }): void | Promise<void>;
  confirmOnline?(session: Readonly<MachineDaemonRuntimeSession>): Promise<void>;
}

type RouteCloseReason = typeof MACHINE_DAEMON_ROUTE_CLOSE[keyof typeof MACHINE_DAEMON_ROUTE_CLOSE];
class MachineDaemonDeliveryBindingLost extends Error {}

export const shouldPersistMachineDaemonOfflineAfterEvict = (close: { code: number }, remainingOwners: number): boolean => machineDaemonShouldPersistOffline(close.code, remainingOwners);
export const sameRouteIdentity = (l: MachineDaemonRouteIdentity, r: MachineDaemonRouteIdentity): boolean => machineDaemonSameRouteIdentity(l.ownerUserId, l.machineId, r.ownerUserId, r.machineId);
export const machineDaemonRouteKey = (id: MachineDaemonRouteIdentity): string => mbtMachineDaemonRouteKey(id.ownerUserId, id.machineId);
const claimWakeResult = (r: Omit<MachineDaemonClaimWakeResult, "deliverable">): MachineDaemonClaimWakeResult => ({ ...r, deliverable: machineDaemonDeliverable(r) });
const parseMs = (iso: string): number => Date.parse(iso) || 0;

export class MachineDaemonRuntimeTransport {
  readonly controller: MachineDaemonConnectionController;
  private readonly sockets: RuntimeSocketState<MachineDaemonRuntimeSession, MachineDaemonServerMessage>;
  private readonly pendingEvictionTasks = new Set<Promise<void>>();

  constructor(
    private readonly backend: MachineDaemonSocketBackend,
    private readonly onConfirmedInstanceStop?: (instanceId: string) => void,
    private readonly onRouteReachabilityChange?: (identity: MachineDaemonRouteIdentity) => void | Promise<void>,
    private readonly admit?: RuntimeSocketAdmit,
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {
    this.sockets = new RuntimeSocketState(
      "Machine Daemon",
      (requestId, message, failure) => ({ type: "error", requestId, message, ...(failure ? { failure } : {}) }),
      async (session, details) => { try { await this.backend.disconnected(session, details); } finally { await this.routeReachabilityChanged(session.principal); } },
    );
    const port: MachineDaemonConnectionPort = {
      ...this.sockets.endpointPort(),
      connect: (ws, message) => this.sockets.ordered.schedule(this.connect(ws, message)),
      ping: (ws, requestId) => this.sockets.sendOutput(ws, { type: "pong", requestId, ts: new Date().toISOString() }),
      refreshAuth: (ws, message) => this.sockets.ordered.schedule(this.refresh(ws, message)),
      dispatch: (ws, message) => this.sockets.ordered.schedule(this.dispatch(ws, message)),
    };
    this.controller = new MachineDaemonConnectionController(port);
  }

  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    const input = decodeMachineDaemonConnectionInput(frame, this.controller.socket.isConnected(ws));
    if (input.ok && input.message.type === "ping") { this.controller.handleFrame(ws, frame); this.scheduleCatalogHeal(ws); return Promise.resolve(); }
    this.scheduleCatalogHeal(ws);
    return this.sockets.ordered.run(ws, input.ok ? input.message.type : "frame", () => this.controller.handleFrame(ws, frame));
  }

  private scheduleCatalogHeal(ws: WebSocket): void {
    const confirm = this.backend.confirmOnline, session = this.sockets.get(ws);
    const plan = JSON.parse(machineDaemonPlanCatalogHealJson(
      Boolean(confirm), Boolean(session), Boolean(session?.activationPhase), Boolean(session?.catalogHealNotBefore),
      session?.catalogHealNotBefore ? Date.parse(session.catalogHealNotBefore) : 0, Date.now(), MACHINE_DAEMON_CATALOG_HEAL_INTERVAL_MS,
    )) as { shouldHeal: boolean; nextNotBeforeMs?: number };
    if (!plan.shouldHeal || !confirm || !session) return;
    session.catalogHealNotBefore = new Date(plan.nextNotBeforeMs!).toISOString();
    const healTask = confirm(session).then(() => {
      if (this.sockets.get(ws) !== session) return this.backend.disconnected(session, { code: MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver.code, reason: "catalog heal lost its socket", wasClean: false });
    }).catch((e: unknown) => {
      delete session.catalogHealNotBefore;
      console.warn("Machine Daemon catalog heal failed", { ownerUserId: session.principal.ownerUserId, machineId: session.principal.machineId, error: e instanceof Error ? e.message : String(e) });
    });
    this.keepAlive?.(healTask);
    void healTask;
  }

  isRouteReachable(identity: MachineDaemonRouteIdentity): boolean {
    for (const [ws, s] of this.sockets.entries()) if (sameRouteIdentity(s.principal, identity) && isWebSocketOpen(ws)) return true;
    return false;
  }

  liveRouteClientVersion(identity: MachineDaemonRouteIdentity): string | null {
    for (const [ws, s] of this.sockets.entries()) if (sameRouteIdentity(s.principal, identity) && isWebSocketOpen(ws)) return s.clientVersion ?? "";
    return null;
  }

  evictSilent(heartbeatAt: MachineDaemonEdgeHeartbeatAt, options: { now?: number; except?: WebSocket } = {}): number {
    const entries = Array.from(this.sockets.entries());
    const candidates = entries.map(([ws, s], index) => {
      if (ws === options.except || s.activationPhase || !s.capabilities.includes(MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY)) return { index, skip: true };
      try { return { index, skip: false, answeredMs: heartbeatAt(ws)?.getTime() ?? 0, connectedMs: parseMs(s.connectedAt) }; } catch { return { index, skip: true }; }
    });
    const toEvict = JSON.parse(machineDaemonPlanEvictSilentJson(JSON.stringify(candidates), options.now ?? Date.now(), MACHINE_DAEMON_EDGE_SILENCE_MS)) as number[];
    for (const idx of toEvict) this.evictRouteSocket(entries[idx]![0], MACHINE_DAEMON_ROUTE_CLOSE.silentHeartbeat);
    return toEvict.length;
  }

  edgeHeartbeatRoutes(): MachineDaemonRouteIdentity[] {
    return [...this.sockets.entries()].filter(([, s]) => !s.activationPhase && s.capabilities.includes(MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY)).map(([, s]) => s.principal);
  }

  async drainPendingEvictions(): Promise<void> { if (this.pendingEvictionTasks.size > 0) await Promise.allSettled(this.pendingEvictionTasks); }

  private trackEvictionTask(task: Promise<void>): void {
    const settled = task.catch(() => undefined).finally(() => { this.pendingEvictionTasks.delete(settled); });
    this.pendingEvictionTasks.add(settled);
    this.keepAlive?.(settled);
  }

  private routeReachabilityChanged(id: MachineDaemonRouteIdentity): Promise<void> {
    if (!this.onRouteReachabilityChange) return Promise.resolve();
    try {
      const r = this.onRouteReachabilityChange({ ownerUserId: id.ownerUserId, machineId: id.machineId, hostId: id.hostId });
      return r ? Promise.resolve(r).catch((e: unknown) => console.error("Machine Daemon reachability fanout failed", e)) : Promise.resolve();
    } catch (e) { console.error("Machine Daemon reachability fanout failed", e); return Promise.resolve(); }
  }

  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }
  session(ws: WebSocket): Readonly<MachineDaemonRuntimeSession> | undefined { return this.sockets.get(ws); }
  hibernationAttachment(ws: WebSocket): MachineDaemonHibernationAttachment | undefined {
    const s = this.sockets.get(ws);
    return s && !s.activationPhase ? serializeMachineDaemonHibernationAttachment(s) : undefined;
  }

  rehydrate(ws: WebSocket, value: unknown): boolean {
    const att = parseMachineDaemonHibernationAttachment(value);
    if (!att) return false;
    if (!machineDaemonCompatibility(att.session.clientVersion, att.session.clientProtocolVersion).compatible) { ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required"); return true; }
    if (closedIfRefused(ws, this.admit, att.session.principal.ownerUserId)) return true;
    const peers = [...this.sockets.entries()].filter(([s, sess]) => s !== ws && sameRouteIdentity(sess.principal, att.session.principal)).map(([, sess]) => ({ seenMs: parseMs(sess.lastSeenAt), connMs: parseMs(sess.connectedAt) }));
    const plan = JSON.parse(machineDaemonPlanRehydrateRouteJson(parseMs(att.session.lastSeenAt), parseMs(att.session.connectedAt), JSON.stringify(peers))) as { action: string };
    if (plan.action === "evict_incoming") { this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.replacedByRehydrate); return true; }
    this.installSoleRouteOwner(ws, att.session, MACHINE_DAEMON_ROUTE_CLOSE.replacedByRehydrate);
    this.sockets.restore(ws, att.session);
    return true;
  }

  handleClose(ws: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void> {
    return this.sockets.ordered.run(ws, "close", () => this.controller.socket.handleClose(ws, code, reason, wasClean), false);
  }

  async noticeCliRelease(notice: MachineDaemonCliReleaseNotice): Promise<number> {
    const behind = [...this.sockets.entries()].filter(([ws, s]) => {
      const running = s.machineMetadata.xmatrixDaemonVersion;
      return isWebSocketOpen(ws) && s.capabilities.includes(MACHINE_CLI_RELEASE_CAPABILITY) && typeof running === "string" && cliReleaseChannelOf(running) === notice.channel && cliReleaseSupersedes(notice.version, running);
    });
    let told = 0;
    await Promise.all(behind.map(([ws, s]) => this.sockets.ordered.enqueue(ws, "cli_release_notice", async () => { if (this.sockets.get(ws) === s) { this.sockets.send(ws, notice); told += 1; } }, true)));
    return told;
  }

  async checkCliUpdate(identity: MachineDaemonRouteIdentity, requestId: string): Promise<boolean> {
    return Boolean(this.resolveSoleRoute(identity).owner?.[1].capabilities.includes(MACHINE_CLI_UPDATE_CHECK_CAPABILITY)) && (await this.deliver(identity, { type: "machine_cli_update_check", requestId }) > 0);
  }

  async notifyHandoffRelay(identity: MachineDaemonRouteIdentity, signal: { transferId: string; pipePath: string; pipeToken: string }): Promise<boolean> {
    return Boolean(this.resolveSoleRoute(identity).owner?.[1].capabilities.includes(MACHINE_HANDOFF_P2P_CAPABILITY)) && (await this.deliver(identity, { type: "machine_handoff_relay", ...signal }) > 0);
  }

  standbySlotsForOwner(ownerUserId: string, machineIds?: readonly string[]): Record<string, { warmCapable: boolean; slots: MachineStandbySlotSummary[] }> {
    const sessions = [...this.sockets.entries()].map(([ws, s]) => ({
      hasActivationPhase: Boolean(s.activationPhase), isOpen: isWebSocketOpen(ws), ownerUserId: s.principal.ownerUserId,
      machineId: s.principal.machineId, connectionEpoch: s.connectionEpoch, warmCapable: s.capabilities.includes(MACHINE_WARM_STANDBY_CAPABILITY), slots: s.standbySlots ?? [],
    }));
    return JSON.parse(machineDaemonPlanStandbySlotsJson(shieldJson(sessions).json, ownerUserId, JSON.stringify(machineIds ?? []))) as Record<string, { warmCapable: boolean; slots: MachineStandbySlotSummary[] }>;
  }

  async warmStandby(identity: MachineDaemonRouteIdentity, command: MachineDaemonWarmStandbyCommand): Promise<boolean> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner?.[1].capabilities.includes(MACHINE_WARM_STANDBY_CAPABILITY)) return false;
    const decorated = withMachineSpawnHarness({
      ...command,
      bootstrapPrompts: route.owner[1].capabilities.includes(BOOTSTRAP_PROMPT_TEXTS_CAPABILITY) ? AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS : AGENT_BOOTSTRAP_PROMPTS,
    }) as MachineDaemonWarmStandbyCommand;
    return await this.deliver(identity, decorated) > 0;
  }

  async deliver(identity: MachineDaemonRouteIdentity, message: MachineDaemonServerMessage): Promise<number> {
    const route = this.resolveSoleRoute(identity);
    if (!route.owner) return 0;
    const [ws, session] = route.owner;
    await this.sockets.ordered.enqueue(ws, "deliver", async () => { if (this.sockets.get(ws) === session) this.sockets.send(ws, message); }, true);
    return this.sockets.get(ws) === session ? 1 : 0;
  }

  async claimPending(identity: MachineDaemonRouteIdentity): Promise<MachineDaemonClaimWakeResult> {
    const route = this.resolveSoleRoute(identity);
    if (route.healed) console.error("Machine Daemon route ownership self-healed before claim", { ...identity, matched: route.matched });
    if (!route.owner || !this.backend.claimPending) return claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: route.healed });
    const [ws, session] = route.owner;
    if (!isWebSocketOpen(ws)) { this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver); return claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: true }); }
    let delivered = 0;
    try {
      await this.sockets.ordered.enqueue(ws, "claim_pending", async () => {
        if (this.sockets.get(ws) !== session || !this.backend.claimPending) return;
        if (!isWebSocketOpen(ws)) return void this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
        delivered = await this.backend.claimPending(session, async (msg) => { this.sendForSession(ws, session, msg); });
        if (delivered > 0) session.lastSeenAt = new Date().toISOString();
      }, true);
    } catch { this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver); return claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: true }); }
    return claimWakeResult({ matched: route.matched, delivered, owners: this.sockets.get(ws) === session ? 1 : 0, healed: route.healed });
  }

  async deliverPrepared(identity: MachineDaemonRouteIdentity, input: { connectionEpoch: number; commands: readonly MachineDaemonServerMessage[] }): Promise<MachineDaemonDeliverPreparedResult> {
    const route = this.resolveSoleRoute(identity);
    if (route.healed) console.error("Machine Daemon route ownership self-healed before direct deliver", { ...identity, matched: route.matched });
    const gate = machineDaemonPlanDeliverPreparedGate(Boolean(route.owner), route.owner ? isWebSocketOpen(route.owner[0]) : false, route.owner ? route.owner[1].connectionEpoch : 0, input.connectionEpoch);
    if (gate === "no_owner") return { epochMismatch: false, ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: route.healed }) };
    const [ws, session] = route.owner!;
    if (gate === "evict_closed") { this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver); return { epochMismatch: false, ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 0, healed: true }) }; }
    if (gate === "epoch_mismatch") return { epochMismatch: true, ...claimWakeResult({ matched: route.matched, delivered: 0, owners: 1, healed: route.healed }) };
    let delivered = 0, healed = route.healed, epochMismatch = false;
    await this.sockets.ordered.enqueue(ws, "deliver_preleased", async () => {
      if (this.sockets.get(ws) !== session) return;
      const inner = machineDaemonPlanDeliverPreparedGate(true, isWebSocketOpen(ws), session.connectionEpoch, input.connectionEpoch);
      if (inner === "evict_closed") { this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver); healed = true; return; }
      if (inner === "epoch_mismatch") { epochMismatch = true; return; }
      this.backend.recordDeliveredCommands?.(session, input.commands);
      for (const cmd of input.commands) {
        try { this.sendForSession(ws, session, cmd); delivered += 1; } catch { this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver); healed = true; break; }
      }
      if (delivered > 0) session.lastSeenAt = new Date().toISOString();
    }, true);
    return { epochMismatch, ...claimWakeResult({ matched: route.matched, delivered, owners: this.sockets.get(ws) === session ? 1 : 0, healed }) };
  }

  private async connect(ws: WebSocket, message: MachineDaemonConnectMessage): Promise<void> {
    const compatibility = machineDaemonCompatibility(message.clientVersion, message.protocolVersion);
    if (!compatibility.compatible) {
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: compatibility.error ?? "Client upgrade required" });
      this.sockets.remove(ws);
      return void ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
    }
    await this.sockets.answerOperation(ws, message.requestId, MACHINE_DAEMON_FAILURE_COPY.connect, async () => {
      const admit = admissionGate(this.admit);
      let auth: MachineDaemonAuthorityAuthentication;
      try { auth = await this.backend.authenticate(message, admit); admit(auth.principal.ownerUserId); } catch (error) {
        if (!(error instanceof RuntimeSocketRefused)) throw error;
        return void refuseConnect(this.sockets, ws, message.requestId, error.admission, MACHINE_DAEMON_FAILURE_COPY.connect);
      }
      if (!machineDaemonValidateConnectBinding(
        message.token, message.displayName, message.machineId ?? "",
        auth.principal.ownerUserId, auth.principal.ownerEmail, auth.principal.machineId,
        auth.connected.daemon.userId ?? "", auth.connected.daemon.email ?? "", auth.connected.daemon.machineId ?? "",
      )) throw new RuntimeClientOperationError("machine_credential_mismatch");
      const now = new Date().toISOString();
      const session: MachineDaemonRuntimeSession = {
        principal: auth.principal, connectionEpoch: auth.connected.connectionEpoch, displayName: message.displayName.trim(),
        clientVersion: message.clientVersion?.trim() || undefined, clientProtocolVersion: message.protocolVersion,
        capabilities: Object.freeze(JSON.parse(machineDaemonCleanCapabilitiesJson(JSON.stringify(message.capabilities ?? []))) as string[]),
        machineMetadata: Object.freeze({ ...message.machineMetadata }), lastSeenAt: now, connectedAt: now,
        ...(auth.connected.activation && auth.connected.activation.phase !== "stable_granted" ? { activationPhase: auth.connected.activation.phase } : {}),
      };
      this.sockets.establish(ws, session, auth.connected);
      this.trackEvictionTask(this.routeReachabilityChanged(session.principal));
      if (!session.activationPhase) { this.installSoleRouteOwner(ws, session, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect); await this.catchUpReverseDelivery(ws, session); }
    });
  }

  private async dispatch(ws: WebSocket, message: ExecutableMachineDaemonMessage): Promise<void> {
    const requestId = "requestId" in message ? message.requestId : undefined;
    let superseded = false;
    await this.sockets.authenticatedOperation(ws, requestId, "Machine Daemon", MACHINE_DAEMON_FAILURE_COPY.report, async (session) => {
      const gate = JSON.parse(machineDaemonPlanDispatchGateJson(Boolean(session.activationPhase), message.type)) as { action: string; code?: "machine_activation_fenced" | "machine_activation_context_required"; needsDeferredCompletion?: boolean };
      if (gate.action === "error") throw new RuntimeClientOperationError(gate.code!);
      if (gate.action === "standby_status" && message.type === "machine_standby_status") { session.standbySlots = Object.freeze(parseMachineStandbySlots(message.slots)); session.lastSeenAt = new Date().toISOString(); return; }
      const sendDeferred = gate.needsDeferredCompletion ? (reply: MachineDaemonCommandCompletionAcked) => this.sockets.answerOperation(ws, reply.requestId, MACHINE_DAEMON_FAILURE_COPY.report, () => { if (this.sockets.get(ws) === session) this.sockets.sendOutput(ws, reply); }) : undefined;
      const output = await this.backend.execute(session, message, sendDeferred).catch((e: unknown) => { superseded = supersededMachineDaemonConnection(e); throw e; });
      const delivered = this.sockets.sendOutput(ws, output);
      const receipt = (output === undefined ? [] : Array.isArray(output) ? output : [output]).find((m) => m.type === "machine_activation_receipt") as MachineDaemonActivationReceipt | undefined;
      const post = JSON.parse(machineDaemonPlanDispatchPostJson(
        delivered, message.type, message.type === "machine_run_snapshot" && message.snapshotComplete === true,
        message.type === "machine_stop_result" && message.ok === true,
        message.type === "machine_stop_result" && typeof message.instanceId === "string" ? message.instanceId : "",
        Boolean(receipt), receipt?.phase ?? "", Boolean(session.activationPhase),
      )) as { setPhase: string; clearPhase: boolean; installSoleAndCatchup: boolean; removeSocket: boolean; catchupAfter: boolean; confirmedStopInstanceId: string };
      if (post.setPhase) session.activationPhase = post.setPhase as MachineDaemonActivationReceipt["phase"];
      if (post.clearPhase) session.activationPhase = undefined;
      if (post.installSoleAndCatchup) { this.installSoleRouteOwner(ws, session, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect); await this.catchUpReverseDelivery(ws, session); }
      if (post.removeSocket) this.sockets.remove(ws); else if (post.catchupAfter) await this.catchUpReverseDelivery(ws, session);
      if (post.confirmedStopInstanceId) this.onConfirmedInstanceStop?.(post.confirmedStopInstanceId);
    });
    if (superseded && this.sockets.has(ws)) this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.replacedByConnect);
  }

  private async refresh(ws: WebSocket, message: Message<"refresh_auth">): Promise<void> {
    await this.sockets.authenticatedOperation(ws, message.requestId, "Machine Daemon", MACHINE_DAEMON_FAILURE_COPY.refresh, async (session) => {
      const principal = await this.backend.refresh(message.token, session);
      if (!sameRouteIdentity(session.principal, principal)) throw new RuntimeClientOperationError("machine_credential_mismatch");
      session.principal = { ...principal, hostId: session.principal.hostId, hostName: session.principal.hostName };
      this.sockets.authenticationRefreshed(ws, session, (ts) => ({ type: "auth_refreshed", requestId: message.requestId, ts }));
    });
  }

  private async catchUpReverseDelivery(ws: WebSocket, session: MachineDaemonRuntimeSession): Promise<void> {
    try { await this.backend.connected?.(session, async (msg) => this.sendForSession(ws, session, msg)); } catch (error) {
      if (!(error instanceof MachineDaemonDeliveryBindingLost)) throw error;
      const current = this.sockets.get(ws) === session;
      if (current) this.evictRouteSocket(ws, MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver);
      console.warn("Machine Daemon catch-up lost its delivery binding", { reason: current ? "closed" : "replaced" });
    }
  }

  private sendForSession(ws: WebSocket, session: Readonly<MachineDaemonRuntimeSession>, message: MachineDaemonServerMessage): void {
    if (this.sockets.get(ws) !== session || !isWebSocketOpen(ws)) throw new MachineDaemonDeliveryBindingLost("Machine Daemon reverse delivery binding was lost");
    this.sockets.send(ws, message);
  }

  private installSoleRouteOwner(keep: WebSocket, session: Readonly<MachineDaemonRuntimeSession>, close: RouteCloseReason): void {
    for (const [sock, sess] of Array.from(this.sockets.entries())) if (sock !== keep && sameRouteIdentity(sess.principal, session.principal)) this.evictRouteSocket(sock, close);
  }

  private resolveSoleRoute(identity: MachineDaemonRouteIdentity): { matched: number; healed: boolean; owner?: [WebSocket, MachineDaemonRuntimeSession] } {
    const candidates = [...this.sockets.entries()].filter(([, s]) => !s.activationPhase && sameRouteIdentity(s.principal, identity));
    const plan = JSON.parse(machineDaemonPlanResolveSoleRouteJson(JSON.stringify(candidates.map(([, s], index) => ({ index, seenMs: parseMs(s.lastSeenAt), connMs: parseMs(s.connectedAt) }))))) as { matched: number; healed: boolean; winnerIndex: number; evictIndices: number[] };
    if (plan.winnerIndex < 0) return { matched: 0, healed: false };
    for (const idx of plan.evictIndices) this.evictRouteSocket(candidates[idx]![0], MACHINE_DAEMON_ROUTE_CLOSE.selfHealedDuplicate);
    const winner = candidates[plan.winnerIndex]!;
    return { matched: plan.matched, healed: plan.healed, owner: this.sockets.get(winner[0]) === winner[1] ? winner : undefined };
  }

  private evictRouteSocket(ws: WebSocket, close: RouteCloseReason): void {
    const session = this.sockets.get(ws);
    this.sockets.remove(ws);
    try { ws.serializeAttachment?.(null); } catch { /* best-effort */ }
    ws.close(close.code, close.reason);
    let remaining = 0;
    if (session) for (const [, o] of this.sockets.entries()) if (!o.activationPhase && sameRouteIdentity(o.principal, session.principal)) remaining += 1;
    if (session && shouldPersistMachineDaemonOfflineAfterEvict(close, remaining)) {
      this.trackEvictionTask(Promise.allSettled([
        Promise.resolve(this.backend.disconnected(session, { code: close.code, reason: close.reason, wasClean: false })),
        this.routeReachabilityChanged(session.principal),
      ]).then(() => undefined));
    }
  }
}
