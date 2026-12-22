import {
  relayRuntimeAdmitCell, relayRuntimeBoundedId, relayRuntimeParseAgentPresenceQueryJson,
  relayRuntimePlanCommittedEventJson, relayRuntimePlanHumanFanoutJson, relayRuntimeValidateAgentTraceQueryJson,
  relayRuntimeValidateControlSwitchJson, relayRuntimeValidateInboxWakeJson, relayRuntimeValidateMachineControlJson,
  relayRuntimeValidateObservableEventJson, relayRuntimeValidateSwitchContinuationJson,
  relayRuntimeValidateTurnInterruptJson, relayRuntimeValidateTurnRetryJson,
} from "#mbt/runtime_and_do_core";
import { BROWSER_READ_WAIT_MS, BrowserReadWaits } from "./browser-read";
import { runtimeDeliveryFetchIngress, withRuntimeDeliveryIngress } from "./runtime-transport/runtime-delivery-diagnostics";
import { MACHINE_DAEMON_RUN_WATCH_MS } from "./runtime-transport/machine-daemon-port";
import { TURN_RETRY_RUNTIME_PATH } from "./agent-turn-retry-policy";
import { plainDeliveryRecord as plainObject } from "./runtime-transport/delivery-record";
import { reportError, sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { transientDurableObjectFailure } from "./durable-object-failure";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { HUMAN_HEARTBEAT_PING, HUMAN_HEARTBEAT_PONG, parseBrowserReadAnswer, parseUnifiedBlockDiffFrame } from "@xmatrix/protocol";
import { parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery } from "./runtime-transport/channel-live-delivery";
import { DurableObject } from "cloudflare:workers";
import { observeCellEvent, observeDaemonControlWait, observeSocketClose } from "./do-wake-observation";
import {
  parseHumanChannelCatalogChangedMessage, parseHumanTraceAccessServerMessage,
  parseHumanWorkspaceResourceChangedMessage, WORKSPACE_RESOURCE_KINDS,
} from "@xmatrix/protocol/connections/human";
import type { Env } from "./types";
import {
  createRelayRuntimeProductAdapter, isProductHibernationAttachment, isRelayRuntimeProductConnectPath,
  RELAY_RUNTIME_AGENT_TRACE_TERMINATE_PATH, RELAY_RUNTIME_BLOCK_VIEW_FRAME_PATH, RELAY_RUNTIME_BROWSER_READ_ANSWER_PATH,
  RELAY_RUNTIME_BROWSER_READ_WAIT_PATH, RELAY_RUNTIME_CHANNEL_MESSAGE_PATH, RELAY_RUNTIME_CHANNEL_OBSERVABLE_EVENT_PATH,
  RELAY_RUNTIME_CLI_RELEASE_NOTICE_PATH, RELAY_RUNTIME_CLI_UPDATE_CHECK_PATH, RELAY_RUNTIME_HUMAN_OBSERVABLE_EVENT_PATH,
  RELAY_RUNTIME_MACHINE_DAEMON_CLAIM_PATH, RELAY_RUNTIME_MACHINE_DAEMON_DELIVER_PATH, RELAY_RUNTIME_MACHINE_DAEMON_WAIT_PATH,
  RELAY_RUNTIME_STANDBY_STATUS_PATH, RELAY_RUNTIME_WARM_STANDBY_PATH,
  type RelayRuntimeProductCallbackAdapter, type RelayRuntimeProductPortFactory,
} from "./runtime-transport/relay-runtime-product-adapter";
import type { HumanProjectionPublishResult } from "./connections/human/registry";
import { MachineDaemonWakeSignals } from "./machine-daemon-wake-signals";
import {
  isRelayRuntimeOwnerCell, RELAY_RUNTIME_CELL_HEADER, RELAY_RUNTIME_SELECTED_CELL,
  relayRuntimeOwnerCellName, type RelayRuntimeOwnerCell,
} from "./runtime-transport/runtime-cell-locator";
import type { RuntimeSocketAdmission } from "./runtime-transport/runtime-socket-admission";
import { runAsRuntimeCell, type RuntimeLiveDeliverySelf } from "./runtime-transport/runtime-principal-delivery";
import { RELAY_RUNTIME_HUMAN_PRESENCE_PATH } from "./runtime-transport/human-presence-fanout";
import {
  RELAY_RUNTIME_AGENT_CONTROL_SWITCH_PATH, RELAY_RUNTIME_AGENT_SWITCH_CONTINUATION_PATH,
  RELAY_RUNTIME_AGENT_TURN_INTERRUPT_PATH,
} from "./product-agent-model-effort";
import { RELAY_RUNTIME_AGENT_INBOX_WAKE_PATH } from "./agent-inbox";
import { RELAY_RUNTIME_AGENT_PRESENCE_PATH } from "./runtime-transport/agent-presence-snapshot";
import { readChannelAgentPresenceDelivery, RELAY_RUNTIME_CHANNEL_AGENT_PRESENCE_PATH } from "./runtime-transport/channel-agent-presence-delivery";
import {
  parseAgentAttentionDelivery, parseAgentChannelAnchorQuery,
  RELAY_RUNTIME_AGENT_ATTENTION_PATH, RELAY_RUNTIME_AGENT_CHANNEL_ANCHOR_PATH,
} from "./runtime-transport/agent-attention";
import { parseChannelLiveWatch } from "./runtime-transport/live-output-watches";
import { readInstanceLiveDelivery, RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH, RELAY_RUNTIME_INSTANCE_LIVE_PATH } from "./runtime-transport/live-output-delivery";
import { createProductionRelayRuntimeProductPortFactory } from "./runtime-transport/production-product-port-factory";
import { AGENT_HOST_TRACE_MAX_EVENTS, AGENT_HOST_TRACE_MAX_WAIT_MS, parseAgentHostTraceCursor, validAgentHostTraceSince } from "./agent-host-trace";
import { answerHarnessReleaseWatch, RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH } from "./harness-release-watch";
import { answerScheduledMinute, RELAY_RUNTIME_SCHEDULED_MINUTE_PATH } from "./scheduled-minute";
import { parseCliReleaseNotice } from "./cli-release-notice";
import { analyticsWorkerVersion } from "./analytics-sampling";
import { PageAssistantOutputReceiver, PAGE_ASSISTANT_OUTPUT_PATH } from "./page-assistant-output";
import { receivePageAssistantOutput } from "./page-assistant-output-runtime";
import {
  HandoffPipeBroker, RELAY_RUNTIME_HANDOFF_PIPE_CONNECT_PATH, RELAY_RUNTIME_HANDOFF_PIPE_REGISTER_PATH,
  RELAY_RUNTIME_HANDOFF_PIPE_REQUEST_PATH, RELAY_RUNTIME_HANDOFF_RELAY_PATH,
} from "./handoff-p2p-pipe";
import { shieldJson, unshieldValue } from "./mbt-json";

export const RELAY_RUNTIME_AGENT_TRACE_PATH = "/internal/product-trace/instance-events";
export { RELAY_RUNTIME_CHANNEL_MESSAGE_PATH, RELAY_RUNTIME_HUMAN_OBSERVABLE_EVENT_PATH };

const NO_STORE = { "cache-control": "no-store" };
const PRIVATE_NO_STORE = { "cache-control": "private, no-store" };
const RELAY_RUNTIME_OWNER_CELL_KEY = "runtime-owner-cell";

const jsonNoStore = (data: unknown, status = 200): Response => Response.json(data, { status, headers: NO_STORE });
const runtimeTransportUnavailable = (kind: "product" | "Human"): Response =>
  Response.json({ error: `Relay Runtime ${kind} transport is unavailable` }, { status: 503, ...(kind === "product" ? { headers: NO_STORE } : {}) });

function humanFanoutResponse(result: HumanProjectionPublishResult, label: string, failOnPartial = false): Response {
  const plan = JSON.parse(relayRuntimePlanHumanFanoutJson(label, result.accepted, result.accepted ? "" : result.reason, result.delivered, result.failed, failOnPartial)) as { status: number; body: Record<string, unknown> };
  return Response.json(plan.body, { status: plan.status });
}

async function answerMachineControl<T>(
  adapter: RelayRuntimeProductCallbackAdapter | undefined, value: T | undefined, invalid: string,
  run: (adapter: RelayRuntimeProductCallbackAdapter, value: T) => Promise<Record<string, unknown>>,
): Promise<Response> {
  if (value === undefined) return jsonNoStore({ error: invalid }, 400);
  return adapter ? jsonNoStore(await run(adapter, value)) : runtimeTransportUnavailable("product");
}

function relayRuntimeProductFactoryFromEnv(
  env: Env, scheduleBackground: (task: Promise<unknown>) => void,
  runtimeSelf: { cellName: () => string; fetch(request: Request): Promise<Response> }, storage: DurableObjectStorage,
): RelayRuntimeProductPortFactory | undefined {
  if (!env.RELAY_POSTGRES) return undefined;
  try { return createProductionRelayRuntimeProductPortFactory(env, { scheduleBackground, runtimeSelf, storage }); } catch { return undefined; }
}

export class RelayRuntimeLive extends DurableObject<Env> {
  private productAdapter: RelayRuntimeProductCallbackAdapter | undefined;
  private ownerCell: RelayRuntimeOwnerCell | undefined;
  private readonly deliverySelf: RuntimeLiveDeliverySelf = { cellName: RELAY_RUNTIME_SELECTED_CELL, fetch: (r) => this.fetch(r) };
  private readonly machineDaemonWakeSignals = new MachineDaemonWakeSignals();
  private readonly browserReads = new BrowserReadWaits();
  private readonly pageAssistantOutput = new PageAssistantOutputReceiver();
  private readonly handoffPipes = new HandoffPipeBroker();
  private eventsInFlight = 0;
  private lastEventEndedAt = Date.now();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(HUMAN_HEARTBEAT_PING, HUMAN_HEARTBEAT_PONG));
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get(RELAY_RUNTIME_OWNER_CELL_KEY);
      if (isRelayRuntimeOwnerCell(stored)) this.ownerCell = this.deliverySelf.cellName = stored;
      const productFactory = relayRuntimeProductFactoryFromEnv(env, (t) => ctx.waitUntil(t), { cellName: () => this.ownerCell ?? RELAY_RUNTIME_SELECTED_CELL, fetch: (r) => this.fetch(r) }, ctx.storage);
      this.productAdapter = productFactory ? createRelayRuntimeProductAdapter(ctx, productFactory, { admit: (u) => this.admit(u) }) : undefined;
      await this.productAdapter?.hydrateLiveWatches();
      for (const socket of this.ctx.getWebSockets()) {
        if (this.productAdapter?.owns(socket) || isProductHibernationAttachment(socket.deserializeAttachment())) continue;
        socket.close(1008, "Invalid hibernation attachment");
      }
    });
  }

  async fetch(request: Request): Promise<Response> {
    return this.asCell(runtimeDeliveryFetchIngress(request), async () => {
      this.settleSilentMachineDaemons();
      try { return await this.routeFetch(request); } catch (error) {
        try { reportError(error, { operation: "RelayRuntime.fetch" }); this.ctx.waitUntil(sendErrorReports()); } catch { /* ignore */ }
        throw error;
      }
    });
  }

  private async routeFetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    if (request.method === "POST" && pathname === PAGE_ASSISTANT_OUTPUT_PATH) {
      await this.learnOwnerCell(request.headers.get(RELAY_RUNTIME_CELL_HEADER));
      return receivePageAssistantOutput(request, this.env, this.ctx.storage, this.pageAssistantOutput);
    }
    if (isRelayRuntimeProductConnectPath(pathname)) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      await this.learnOwnerCell(request.headers.get(RELAY_RUNTIME_CELL_HEADER));
      return this.productAdapter.fetch(request);
    }
    if (request.method === "GET") return this.routeGet(request, url);
    if (request.method === "POST") return this.routePost(request, url);
    return Response.json({ error: "Not found", workerVersion: analyticsWorkerVersion(this.env) }, { status: 404 });
  }

  private routeGet(request: Request, url: URL): Response | Promise<Response> {
    const { pathname, searchParams: sp } = url;
    if (pathname === RELAY_RUNTIME_HUMAN_PRESENCE_PATH) return Response.json({ sessions: this.productAdapter?.liveHumanSessions() ?? [] }, { headers: PRIVATE_NO_STORE });
    if (pathname === RELAY_RUNTIME_AGENT_PRESENCE_PATH) {
      const parsed = JSON.parse(relayRuntimeParseAgentPresenceQueryJson(
        sp.has("agentId"), sp.get("agentId") ?? "", sp.has("runId"), sp.get("runId") ?? "",
        sp.has("instanceId"), sp.get("instanceId") ?? "", sp.has("channelId"), sp.get("channelId") ?? "",
      )) as { ok: boolean; filter?: Parameters<RelayRuntimeProductCallbackAdapter["liveAgentSessions"]>[0] };
      return parsed.ok ? Response.json({ sessions: this.productAdapter?.liveAgentSessions(parsed.filter) ?? [] }, { headers: PRIVATE_NO_STORE }) : jsonNoStore({ error: "Incomplete Agent presence binding" }, 400);
    }
    if (pathname === RELAY_RUNTIME_AGENT_TRACE_PATH) return this.handleAgentTraceGet(sp);
    if (pathname === RELAY_RUNTIME_HANDOFF_PIPE_REQUEST_PATH && sp.get("peek") === "1") {
      const tid = relayRuntimeBoundedId(sp.get("transferId") ?? "", 128);
      const ticket = tid ? this.handoffPipes.peekTicket(tid) : undefined;
      return ticket ? jsonNoStore(ticket) : Response.json({ error: "Handoff transfer not found" }, { status: 404 });
    }
    if (pathname === RELAY_RUNTIME_HANDOFF_PIPE_CONNECT_PATH) return this.handoffPipes.connect(request, (ws) => this.ctx.acceptWebSocket(ws));
    if (pathname === "/internal/health") return Response.json({ cellId: "cell-0", connections: this.ctx.getWebSockets().length, persistence: "hibernation-attachments-only" });
    return Response.json({ error: "Not found", workerVersion: analyticsWorkerVersion(this.env) }, { status: 404 });
  }

  private async handleAgentTraceGet(sp: URLSearchParams): Promise<Response> {
    if (!this.productAdapter) return Response.json({ availability: "unavailable", complete: false, events: [], reason: "host_offline" }, { headers: PRIVATE_NO_STORE });
    const maxEvents = Number(sp.get("limit") || "100"), receivedOrder = sp.get("order") === "received";
    const since = sp.get("since") || undefined, before = sp.get("before") || undefined;
    const waitMs = sp.has("waitMs") ? Number(sp.get("waitMs")) : undefined;
    const v = JSON.parse(relayRuntimeValidateAgentTraceQueryJson(
      sp.get("instanceId") ?? "", maxEvents, AGENT_HOST_TRACE_MAX_EVENTS, sp.has("order"), sp.get("order") ?? "",
      since !== undefined, since !== undefined && validAgentHostTraceSince(since, receivedOrder),
      before !== undefined, before !== undefined && parseAgentHostTraceCursor(before, receivedOrder) !== undefined,
      waitMs !== undefined, waitMs ?? 0, AGENT_HOST_TRACE_MAX_WAIT_MS,
    )) as { ok: boolean; instanceId?: string; receivedOrder?: boolean };
    if (!v.ok) return Response.json({ error: "Invalid Agent host trace request" }, { status: 400, headers: PRIVATE_NO_STORE });
    return Response.json(await this.productAdapter.requestAgentTraceHistory(v.instanceId!, { maxEvents, since, before, waitMs, receivedOrder: v.receivedOrder }), { headers: PRIVATE_NO_STORE });
  }

  private async routePost(request: Request, url: URL): Promise<Response> {
    const { pathname, searchParams } = url;
    const readJson = () => request.json<Record<string, unknown>>().catch(() => null);
    const machineScope = async <T extends { ok: boolean }>(kind: string) => {
      const body = await readJson();
      return { body, v: JSON.parse(relayRuntimeValidateMachineControlJson(kind, shieldJson(body).json)) as T };
    };
    if (pathname === TURN_RETRY_RUNTIME_PATH) {
      const body = await readJson();
      return relayRuntimeValidateTurnRetryJson(shieldJson(body).json)
        ? Response.json({ delivered: this.productAdapter?.deliverAgentTurnRetry(body as unknown as Parameters<RelayRuntimeProductCallbackAdapter["deliverAgentTurnRetry"]>[0]) ?? false })
        : Response.json({ error: "Invalid retry delivery" }, { status: 400 });
    }
    if (pathname === RELAY_RUNTIME_AGENT_SWITCH_CONTINUATION_PATH) {
      const { json, shielded } = shieldJson(await readJson());
      const v = unshieldValue(JSON.parse(relayRuntimeValidateSwitchContinuationJson(json)) as { ok: boolean; payload?: { channelId: string; instanceId: string; requestIds: string[]; prompt: string } }, shielded);
      return v.ok ? jsonNoStore({ delivered: this.productAdapter?.deliverSwitchContinuation(v.payload!) ?? false }) : jsonNoStore({ error: "Invalid switch continuation" }, 400);
    }
    if (pathname === RELAY_RUNTIME_AGENT_INBOX_WAKE_PATH) {
      const { json, shielded } = shieldJson(await readJson());
      const v = unshieldValue(JSON.parse(relayRuntimeValidateInboxWakeJson(json)) as { ok: boolean; payload?: Parameters<RelayRuntimeProductCallbackAdapter["deliverAgentInboxWake"]>[0] }, shielded);
      return v.ok ? jsonNoStore(this.productAdapter?.deliverAgentInboxWake(v.payload!) ?? { delivered: false, unsupported: false }) : jsonNoStore({ error: "Invalid Agent Inbox wake delivery" }, 400);
    }
    if (pathname === RELAY_RUNTIME_AGENT_CONTROL_SWITCH_PATH) {
      const { json, shielded } = shieldJson(await readJson());
      const v = unshieldValue(JSON.parse(relayRuntimeValidateControlSwitchJson(json)) as { ok: boolean; payload?: Parameters<RelayRuntimeProductCallbackAdapter["switchAgentInstanceControl"]>[0] }, shielded);
      if (!v.ok) return jsonNoStore({ error: "Invalid Agent Instance control switch request" }, 400);
      return jsonNoStore({ outcome: this.productAdapter ? await this.productAdapter.switchAgentInstanceControl(v.payload!) : { status: "no_instance" } });
    }
    if (pathname === RELAY_RUNTIME_AGENT_TURN_INTERRUPT_PATH) {
      const { json, shielded } = shieldJson(await readJson());
      const v = unshieldValue(JSON.parse(relayRuntimeValidateTurnInterruptJson(json)) as { ok: boolean; payload?: Parameters<RelayRuntimeProductCallbackAdapter["interruptAgentInstanceTurn"]>[0] }, shielded);
      if (!v.ok) return jsonNoStore({ error: "Invalid Agent Instance turn interrupt request" }, 400);
      return jsonNoStore({ outcomes: this.productAdapter ? await this.productAdapter.interruptAgentInstanceTurn(v.payload!) : [] });
    }
    if (pathname === RELAY_RUNTIME_AGENT_TRACE_TERMINATE_PATH) {
      const iid = relayRuntimeBoundedId(searchParams.get("instanceId") ?? "", 160);
      if (!iid) return jsonNoStore({ error: "Invalid Agent Instance trace terminal request" }, 400);
      const reason = searchParams.get("reason") === "ended_on_host" ? "Agent run ended on its authenticated host" : "Stopped from xMatrix web";
      return jsonNoStore({ ok: true, notified: this.productAdapter?.terminateAgentTraceSession(iid, reason) ?? false });
    }
    if (pathname === RELAY_RUNTIME_CHANNEL_MESSAGE_PATH) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      const body = await readJson();
      const agentDelivery = body && !Array.isArray(body) ? parseAgentChannelLiveDelivery(body) : undefined;
      const wantsHuman = Array.isArray(body?.recipientUserIds) && body.recipientUserIds.length > 0;
      const humanDelivery = wantsHuman && body ? parseHumanChannelLiveDelivery(body) : undefined;
      if (!agentDelivery || (wantsHuman && !humanDelivery)) return jsonNoStore({ error: "Invalid channel message delivery" }, 400);
      const agent = body!.instances === false ? { matched: 0, delivered: 0, interrupted: 0 } : await this.productAdapter.deliverAgentChannelMessage(agentDelivery);
      const human = humanDelivery ? this.productAdapter.deliverHumanChannelMessage(humanDelivery) : undefined;
      return jsonNoStore({ agent, ...(human !== undefined ? { human } : {}) });
    }
    if (pathname === RELAY_RUNTIME_BLOCK_VIEW_FRAME_PATH) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      const body = await readJson(), frame = parseUnifiedBlockDiffFrame(body?.frame);
      if (!frame || (frame.type !== "block_updated" && frame.type !== "block_placement_changed")) return jsonNoStore({ error: "Invalid block view frame delivery" }, 400);
      const ids = Array.isArray(body?.recipientUserIds) ? body.recipientUserIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0) : [];
      return jsonNoStore({ ok: true, delivered: this.productAdapter.deliverHumanBlockViewFrame(ids, frame) });
    }
    if (pathname === RELAY_RUNTIME_CHANNEL_AGENT_PRESENCE_PATH) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      const delivery = await readChannelAgentPresenceDelivery(request).catch(() => undefined);
      return delivery ? jsonNoStore({ ok: true, delivered: this.productAdapter.deliverChannelAgentPresence(delivery) }) : jsonNoStore({ error: "Invalid channel agent presence delivery" }, 400);
    }
    if (pathname === RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH) {
      const watch = parseChannelLiveWatch(await request.json().catch(() => undefined));
      return watch ? Response.json({ granted: this.productAdapter?.grantChannelLiveWatch(watch) ?? false }) : Response.json({ error: "Invalid Channel live watch" }, { status: 400 });
    }
    if (pathname === RELAY_RUNTIME_INSTANCE_LIVE_PATH) {
      const delivery = await readInstanceLiveDelivery(request).catch(() => undefined);
      return delivery ? jsonNoStore({ ok: true, delivered: this.productAdapter?.deliverInstanceLive(delivery) ?? 0 }) : Response.json({ error: "Invalid Instance live delivery" }, { status: 400 });
    }
    if (pathname === RELAY_RUNTIME_AGENT_ATTENTION_PATH) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      const delivery = parseAgentAttentionDelivery(await request.json().catch(() => undefined));
      return delivery ? jsonNoStore({ ok: true, updated: this.productAdapter.recordAgentAttention(delivery) }) : Response.json({ error: "Invalid Agent attention delivery" }, { status: 400 });
    }
    if (pathname === RELAY_RUNTIME_AGENT_CHANNEL_ANCHOR_PATH) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      const query = parseAgentChannelAnchorQuery(await request.json().catch(() => undefined));
      return query ? jsonNoStore({ anchor: this.productAdapter.agentChannelAnchor(query.instanceId, query.channelId) ?? null }) : Response.json({ error: "Invalid Agent channel anchor query" }, { status: 400 });
    }
    if (pathname === RELAY_RUNTIME_HUMAN_OBSERVABLE_EVENT_PATH || pathname === RELAY_RUNTIME_CHANNEL_OBSERVABLE_EVENT_PATH) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      const isChannel = pathname === RELAY_RUNTIME_CHANNEL_OBSERVABLE_EVENT_PATH, body = await readJson();
      const v = JSON.parse(relayRuntimeValidateObservableEventJson(isChannel, shieldJson(body).json)) as { ok: boolean; userId?: string; recipientUserIds?: string[] };
      if (!v.ok || !body) return jsonNoStore({ error: `Invalid ${isChannel ? "Channel" : "Human"} observable event delivery` }, 400);
      const event = body.event as import("@xmatrix/protocol").ObservabilityEvent;
      if (!isChannel) return jsonNoStore({ ok: true, delivered: this.productAdapter.deliverHumanObservableEvent(v.userId!, event) });
      let delivered = 0;
      for (const uid of v.recipientUserIds!) if (this.productAdapter.deliverHumanObservableEvent(uid, event)) delivered += 1;
      return jsonNoStore({ ok: true, delivered });
    }
    if (pathname === RELAY_RUNTIME_MACHINE_DAEMON_CLAIM_PATH) {
      const { v } = await machineScope<{ ok: boolean; ownerUserId?: string; machineId?: string; hostId?: string }>("claim");
      return answerMachineControl(this.productAdapter, v.ok ? v : undefined, "Invalid Machine Daemon claim scope", async (a, s) => {
        this.machineDaemonWakeSignals.wake(s.ownerUserId!, s.machineId!, s.hostId!);
        return await a.claimPendingMachineDaemonCommands({ ownerUserId: s.ownerUserId!, machineId: s.machineId!, hostId: s.hostId! }) as unknown as Record<string, unknown>;
      });
    }
    if (pathname === RELAY_RUNTIME_MACHINE_DAEMON_DELIVER_PATH) {
      const { body, v } = await machineScope<{ ok: boolean; ownerUserId?: string; machineId?: string; hostId?: string; connectionEpoch?: number }>("deliver");
      return answerMachineControl(this.productAdapter, v.ok ? v : undefined, "Invalid Machine Daemon deliver scope", async (a, s) => {
        this.machineDaemonWakeSignals.wake(s.ownerUserId!, s.machineId!, s.hostId!);
        return { ...await a.deliverPreparedMachineDaemonCommands({ ownerUserId: s.ownerUserId!, machineId: s.machineId!, hostId: s.hostId! }, { connectionEpoch: s.connectionEpoch!, commands: body!.commands as import("@xmatrix/protocol/connections/machine-daemon").MachineDaemonServerMessage[] }) };
      });
    }
    if (pathname === RELAY_RUNTIME_BROWSER_READ_WAIT_PATH) {
      if (!this.productAdapter) return runtimeTransportUnavailable("product");
      const { body, v } = await machineScope<{ ok: boolean }>("browser_read_wait");
      if (!v.ok || !body) return jsonNoStore({ error: "Invalid browser read" }, 400);
      const { ownerUserId, requestId, channelId, target, agentName } = body as Record<string, string>;
      const answer = this.browserReads.wait(requestId, ownerUserId, BROWSER_READ_WAIT_MS);
      if (!this.productAdapter.requestHumanBrowserRead(ownerUserId, { type: "browser_read_requested", requestId, channelId, target, agentName })) this.browserReads.answer(requestId, ownerUserId, { refusal: "offline" });
      return jsonNoStore({ answer: await answer });
    }
    if (pathname === RELAY_RUNTIME_BROWSER_READ_ANSWER_PATH) {
      const body = await readJson(), answer = parseBrowserReadAnswer(body?.answer);
      return typeof body?.ownerUserId === "string" && typeof body.requestId === "string" && answer
        ? jsonNoStore({ settled: this.browserReads.answer(body.requestId, body.ownerUserId, answer) })
        : jsonNoStore({ error: "Invalid browser read answer" }, 400);
    }
    if (pathname === RELAY_RUNTIME_MACHINE_DAEMON_WAIT_PATH) {
      const { v } = await machineScope<{ ok: boolean; ownerUserId?: string; machineId?: string; hostId?: string; waitMs?: number }>("wait");
      if (!v.ok) return jsonNoStore({ error: "Invalid Machine Daemon wait scope" }, 400);
      const started = Date.now();
      const clientVersion = this.productAdapter?.machineDaemonRouteClientVersion?.({ ownerUserId: v.ownerUserId!, machineId: v.machineId!, hostId: v.hostId! }) ?? null;
      const woken = await this.machineDaemonWakeSignals.wait(v.ownerUserId!, v.machineId!, v.hostId!, v.waitMs!);
      observeDaemonControlWait(this.env, { cell: this.cellLabel(), clientVersion, woken, durationMs: Date.now() - started });
      return jsonNoStore({ woken });
    }
    if (pathname === RELAY_RUNTIME_CLI_UPDATE_CHECK_PATH) {
      const { v } = await machineScope<{ ok: boolean; ownerUserId?: string; machineId?: string; hostId?: string; requestId?: string }>("cli_update");
      return answerMachineControl(this.productAdapter, v.ok ? v : undefined, "Invalid CLI update check scope", async (a, s) => ({ asked: await a.checkCliUpdate({ ownerUserId: s.ownerUserId!, machineId: s.machineId!, hostId: s.hostId! }, s.requestId!) }));
    }
    if (pathname === RELAY_RUNTIME_STANDBY_STATUS_PATH) {
      const { v } = await machineScope<{ ok: boolean; ownerUserId?: string; machineIds?: string[] }>("standby_status");
      return answerMachineControl(this.productAdapter, v.ok ? v : undefined, "Invalid standby status scope", async (a, s) => ({ machines: a.standbySlotsForOwner(s.ownerUserId!, s.machineIds) }));
    }
    if (pathname === RELAY_RUNTIME_WARM_STANDBY_PATH) {
      const { body, v } = await machineScope<{ ok: boolean; ownerUserId?: string; machineId?: string; hostId?: string }>("warm_standby");
      return answerMachineControl(this.productAdapter, v.ok ? v : undefined, "Invalid warm standby scope", async (a, s) => ({ warmed: await a.warmStandby({ ownerUserId: s.ownerUserId!, machineId: s.machineId!, hostId: s.hostId! }, body!.command as import("@xmatrix/protocol/connections/machine-daemon").MachineDaemonWarmStandbyCommand) }));
    }
    if (pathname === RELAY_RUNTIME_HANDOFF_RELAY_PATH) {
      const { v } = await machineScope<{ ok: boolean; ownerUserId?: string; machineId?: string; hostId?: string; transferId?: string; pipePath?: string; pipeToken?: string }>("handoff_relay");
      return answerMachineControl(this.productAdapter, v.ok ? v : undefined, "Invalid handoff relay signal scope", async (a, s) => ({ delivered: await a.notifyHandoffRelay({ ownerUserId: s.ownerUserId!, machineId: s.machineId!, hostId: s.hostId! }, { transferId: s.transferId!, pipePath: s.pipePath!, pipeToken: s.pipeToken! }) }));
    }
    if (pathname === RELAY_RUNTIME_HANDOFF_PIPE_REGISTER_PATH) return this.handoffPipes.register((await readJson()) ?? {});
    if (pathname === RELAY_RUNTIME_HANDOFF_PIPE_REQUEST_PATH) return this.handoffPipes.mintTokens((await readJson()) ?? {});
    if (pathname === RELAY_RUNTIME_CLI_RELEASE_NOTICE_PATH) {
      return answerMachineControl(this.productAdapter, parseCliReleaseNotice(await request.json().catch(() => null)), "Invalid CLI release notice", async (a, n) => ({ told: await a.noticeCliRelease(n) }));
    }
    if (pathname === RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH) return answerHarnessReleaseWatch(this.env);
    if (pathname === RELAY_RUNTIME_SCHEDULED_MINUTE_PATH) return answerScheduledMinute(this.env, request);
    if (pathname === "/internal/committed-event") return this.deliverCommittedEvent(request);
    return Response.json({ error: "Not found", workerVersion: analyticsWorkerVersion(this.env) }, { status: 404 });
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (this.handoffPipes?.handleMessage(socket, message)) return;
    return this.asCell("socket_message", async () => {
      this.settleSilentMachineDaemons(socket);
      if (!this.productAdapter?.owns(socket)) return void socket.close(1008, "Runtime accepts only product sockets");
      await this.productAdapter.webSocketMessage(socket, message);
    });
  }

  async webSocketClose(socket: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void> {
    if (this.handoffPipes?.handleClose(socket)) return;
    return this.asCell("socket_close", async () => {
      if (!this.productAdapter?.owns(socket)) return;
      observeSocketClose(this.env, { cell: this.cellLabel(), socketKind: this.productAdapter.socketKind?.(socket) ?? "other", ...(code !== undefined ? { code } : {}), ...(wasClean !== undefined ? { wasClean } : {}), ...(reason !== undefined ? { reason } : {}) });
      await this.productAdapter.webSocketClose(socket, code, reason, wasClean);
    });
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    if (this.handoffPipes?.handleClose(socket)) return;
    return this.asCell("socket_error", async () => {
      if (this.productAdapter?.owns(socket)) return void await this.productAdapter.webSocketError(socket);
      socket.close(1011, "Runtime socket error");
    });
  }

  private reportCellDiagnostic(event: string, error: unknown): void {
    try { captureServerErrorDiagnostic(event, error); this.ctx?.waitUntil?.(sendErrorReports()); } catch { /* ignore */ }
  }

  private settleSilentMachineDaemons(except?: WebSocket): void {
    try { this.productAdapter?.evictSilentMachineDaemons?.(except); } catch (error) { this.reportCellDiagnostic("relay_runtime.machine_daemon_silence_sweep", error); }
  }

  private async watchMachineDaemonRuns(): Promise<void> {
    try {
      if (!this.productAdapter?.machineDaemonRunNeedsWatch?.() || await this.ctx.storage.getAlarm() !== null) return;
      await this.ctx.storage.setAlarm(Date.now() + MACHINE_DAEMON_RUN_WATCH_MS);
    } catch (error) {
      if (transientDurableObjectFailure(error)) {
        return void console.warn("Machine Daemon Run watch could not be armed", { event: "relay_runtime.machine_daemon_watch", transient: true, name: error instanceof Error ? error.name : typeof error, message: error instanceof Error ? error.message.slice(0, 240) : String(error).slice(0, 240) });
      }
      this.reportCellDiagnostic("relay_runtime.machine_daemon_watch", error);
    }
  }

  async alarm(): Promise<void> {
    return this.asCell("alarm", async () => { this.settleSilentMachineDaemons(); await this.productAdapter?.drainSilentMachineDaemonEvictions?.(); });
  }

  private asCell<T>(ingress: Parameters<typeof withRuntimeDeliveryIngress>[0], operation: () => Promise<T>): Promise<T> {
    return withRuntimeDeliveryIngress(ingress, () => runAsRuntimeCell(this.deliverySelf, async () => {
      const started = Date.now(), sinceLastEventMs = this.eventsInFlight > 0 ? 0 : started - (this.lastEventEndedAt ?? started);
      this.eventsInFlight = (this.eventsInFlight ?? 0) + 1;
      try { return await operation(); } finally {
        await this.watchMachineDaemonRuns();
        this.eventsInFlight -= 1;
        this.lastEventEndedAt = Date.now();
        observeCellEvent(this.env, { cell: this.cellLabel(), ingress, durationMs: this.lastEventEndedAt - started, inFlight: this.eventsInFlight, sinceLastEventMs });
      }
    }));
  }

  private cellLabel(): string { try { return this.ctx.id.toString().slice(0, 16); } catch { return "unknown"; } }

  private async learnOwnerCell(header: string | null): Promise<void> {
    if (!isRelayRuntimeOwnerCell(header) || this.ownerCell === header) return;
    this.ownerCell = this.deliverySelf.cellName = header;
    await this.ctx.storage.put(RELAY_RUNTIME_OWNER_CELL_KEY, header);
  }

  private admit(ownerUserId: string): RuntimeSocketAdmission {
    return relayRuntimeAdmitCell(Boolean(this.ownerCell), this.ownerCell ?? "", this.ownerCell ? (relayRuntimeOwnerCellName(ownerUserId) ?? "") : "") as RuntimeSocketAdmission;
  }

  private async deliverCommittedEvent(request: Request): Promise<Response> {
    const encoded = await request.arrayBuffer();
    let payload: { event?: unknown } | null = null;
    if (encoded.byteLength > 0 && encoded.byteLength <= 64 * 1024) {
      try { payload = JSON.parse(new TextDecoder().decode(encoded)) as { event?: unknown }; } catch { payload = null; }
    }
    const catalogEv = payload ? parseHumanChannelCatalogChangedMessage(payload.event) : undefined;
    const workspaceEv = payload ? parseHumanWorkspaceResourceChangedMessage(payload.event) : undefined;
    const traceEv = payload ? parseHumanTraceAccessServerMessage(payload.event) : undefined;
    const rawRes = plainObject(payload?.event)?.resource;
    const plan = JSON.parse(relayRuntimePlanCommittedEventJson(
      encoded.byteLength, payload ? shieldJson(payload).json : "invalid",
      Boolean(catalogEv), catalogEv?.revision ?? 0, Boolean(workspaceEv), workspaceEv?.revision ?? 0,
      WORKSPACE_RESOURCE_KINDS.find((k) => k === rawRes) ?? "unknown",
      Boolean(traceEv), traceEv?.grant.version ?? 0, traceEv?.grant.ownerUserId ?? "", traceEv?.grant.viewerUserId ?? "",
    )) as { action: string; status?: number; error?: string; reason?: string; resource?: string; recipients?: string[] };
    if (plan.action === "error") return Response.json({ error: plan.error }, { status: plan.status ?? 400 });
    if (plan.action === "reject_workspace") return Response.json({ reason: plan.reason, resource: plan.resource, receiverVersion: analyticsWorkerVersion(this.env), error: "Invalid workspace resource committed event" }, { status: 400 });
    if (!this.productAdapter) return runtimeTransportUnavailable("Human");
    if (plan.action === "publish_catalog") return humanFanoutResponse(this.productAdapter.publishHumanChannelCatalogChanged(catalogEv!, plan.recipients!), "Channel catalog");
    if (plan.action === "publish_workspace") return humanFanoutResponse(this.productAdapter.publishHumanWorkspaceResourceChanged(workspaceEv!, plan.recipients!), "Workspace resource");
    return humanFanoutResponse(this.productAdapter.publishHumanTraceAccess(traceEv!), "Trace access", true);
  }
}
