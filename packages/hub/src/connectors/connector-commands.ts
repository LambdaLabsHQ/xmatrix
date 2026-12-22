import {
  cmd_action_authority_failure, cmd_action_preview, cmd_action_refusal, cmd_approval_receipt,
  cmd_check_missing_credentials, cmd_format_call_outcome, cmd_format_queued_receipt, cmd_resolve_action_policy,
} from "#mbt/connectors_core";
import { AppControlError, SLACK_WORKSPACE_TAKEN, type XExecutingUpload, type XUploadOutcome } from "@xmatrix/db";
import {
  connectorActionPolicy, isXDurableAction, PRIVATE_CONNECTOR_RESULT, sha256Hex, utf8ByteLength,
  type AppConnectorRemedy, type ConnectorActionPolicy, type ConnectorReceiptEntry, type ConnectorResultVisibility,
} from "@xmatrix/protocol";
import { getAppConnectorProvider } from "../app-connectors";
import { shieldJson, unshieldValue } from "../mbt-json";
import { postgresMessageAttachmentAuthorityRequest } from "../postgres-message-attachment-authority";
import type { Env } from "../types";
import { upstreamMeter } from "../usage-cost-metering";
import { notifyWorkspaceResource } from "../workspace-resource-notification";
import { connectorActionCatalog } from "./action-catalog";
import { parseActionCommand } from "./action-parse";
import { X_ACTIONS } from "./actions/x";
import { agentRegistrationOf } from "./agent-caller";
import { appleCommerceStatusCapability } from "./app-store-connect-commerce";
import { appReviewSetupCapability } from "./app-store-connect-review-setup";
import { commandResult, commandScope, publishCommandStatus, withExecution, withExecutionOutcome } from "./command-support";
import { connectionCredentialGrant, credentialRenewal } from "./connection-credentials";
import {
  connectorActionRequestRepository, connectorCredentialRepository, connectorIngressUrl,
  connectorMailSnapshotLeaseRepository, connectorPermissionRepository,
} from "./credentials";
import { dingtalkActionCapability } from "./dingtalk-native";
import { discordActionCapability } from "./discord-native";
import { feishuActionCapability } from "./feishu-native";
import { commandFiles, commandMailAttachments } from "./gmail-attachments";
import { googleChatActionCapability } from "./googlechat-native";
import { ConnectorRemedy, ProviderRequestError, providerTimeout } from "./http";
import { mailSnapshotLinks } from "./mail-snapshot-link";
import { googlePlayStorageScopeEnabled } from "./oauth";
import type {
  ConnectorAction, ConnectorActionContext, ConnectorActionResult,
  ConnectorCommandHandler, ConnectorCommandInput, ConnectorSubscriptionSync,
} from "./provider";
import { providerEgress } from "./provider-egress";
import { stripeActionCapability } from "./stripe-accounts";
import { runSubscriptionStatement } from "./subscription-command";
import { connectorSubscriptionStatements, isConnectorSubscriptionCommand } from "./subscription-parse";
import { teamsActionCapability } from "./teams-native";
import { telegramActionCapability } from "./telegram-native";
import { wecomActionCapability } from "./wecom-native";
import { xActionCapability } from "./x-api";
import { createXMediaCapability } from "./x-media";
import { enqueueXUpload } from "./x-upload-executor-do";

export async function connectionActionPolicy(env: Env, input: { connectionId: string; providerId: string; actionId: string }): Promise<ConnectorActionPolicy> {
  const manifest = getAppConnectorProvider(input.providerId);
  const effect = manifest?.actions.find(c => c.id === input.actionId)?.effect ?? "";
  const dbMode = manifest && effect && effect !== "read"
    ? (await connectorPermissionRepository(env).mode({ requestId: crypto.randomUUID(), connectionId: input.connectionId }) ?? "") : "";
  return cmd_resolve_action_policy(Boolean(manifest), effect, dbMode, manifest?.defaultPermission ?? "write") as ConnectorActionPolicy;
}

export function actionRefusal(input: { actionId: string; mode: ConnectorActionPolicy | "deny" | null }): string | undefined {
  return cmd_action_refusal(input.actionId, input.mode === null ? "allow" : connectorActionPolicy(input.mode) ?? "disallow") || undefined;
}

export async function connectionActionRefusal(env: Env, input: { connectionId: string; providerId: string; actionId: string }): Promise<string | undefined> {
  return actionRefusal({ actionId: input.actionId, mode: await connectionActionPolicy(env, input) });
}

export function connectorCommands(providerId: string,
  actions: Readonly<Record<string, ConnectorAction>> = {}, subscriptions?: ConnectorSubscriptionSync): ConnectorCommandHandler {
  const catalog = connectorActionCatalog(providerId, actions);
  const accepts = (body: string) => isConnectorSubscriptionCommand(providerId, body) || Boolean(parseActionCommand(providerId, body) && catalog.has(parseActionCommand(providerId, body)!.actionId));
  return {
    accepts,
    run: async (input) => {
      const manifest = getAppConnectorProvider(providerId);
      if (!manifest) return;
      input = { ...input, fixes: [] };
      const lines: string[] = [];
      if (manifest.events && isConnectorSubscriptionCommand(providerId, input.body)) {
        for (const [index, statement] of connectorSubscriptionStatements(manifest, input.body).entries()) {
          lines.push(await runSubscriptionStatement(manifest, input, statement, index === 0 ? "" : `:s${index}`, subscriptions));
        }
      } else {
        const parsed = parseActionCommand(providerId, input.body);
        const action = parsed ? catalog.get(parsed.actionId)?.executor : undefined;
        if (parsed && action) lines.push((await runActionOutcome(providerId, input, parsed.actionId, action, parsed.statement)).receipt);
      }
      await publishCommandStatus(manifest, input, lines);
    },
  };
}

const remedyOf = (error: unknown) => error instanceof ConnectorRemedy ? error.fix : undefined;
export function privateFailure(error: unknown): string { return error instanceof ConnectorRemedy ? error.message : PRIVATE_CONNECTOR_RESULT; }

type AppConnectionCheck = NonNullable<Parameters<typeof commandScope>[2]>;
let installedAppConnectionCheck: AppConnectionCheck | undefined;
export function installAppConnectionCheck(check: AppConnectionCheck): void { installedAppConnectionCheck = check; }
const checkAppConnection: AppConnectionCheck = (env, check) => {
  if (!installedAppConnectionCheck) throw new Error("connectors/registry.ts has not installed the app connection check");
  return installedAppConnectionCheck(env, check);
};

export async function callConnectorRead(providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  authorizeCaller: () => Promise<void>, resultVisibility: ConnectorResultVisibility): Promise<ConnectorActionResult> {
  const manifest = getAppConnectorProvider(providerId);
  const entry = connectorActionCatalog(providerId, { [actionId]: action }).get(actionId);
  if (!manifest || !entry || (action.effect !== "read" && !action.callerOnly)) {
    throw new ConnectorRemedy(403, "Private calls support declared read actions only; use a Channel command for writes");
  }
  const parsed = action.parse(statement);
  if (typeof parsed === "string") throw new ConnectorRemedy(400, parsed);
  const scope = await commandScope(manifest, input, checkAppConnection);
  if (typeof scope === "string") throw new ConnectorRemedy(403, scope);
  const authorize = async () => {
    await authorizeCaller();
    const live = await commandScope(manifest, input);
    if (typeof live === "string" || live.spaceId !== scope.spaceId || live.connectionId !== scope.connectionId) {
      throw new ConnectorRemedy(403, "Connector access changed during the private call");
    }
    const refusal = actionRefusal({ actionId, mode: await connectionActionPolicy(input.env, { providerId, connectionId: scope.connectionId, actionId }) });
    if (refusal) throw new ConnectorRemedy(403, refusal);
  };
  let result: ConnectorActionResult | undefined, failure: unknown;
  await withExecution(manifest, input, scope, { id: actionId, label: entry.definition.label, key: "", ...(action.effect === "read" ? { retry: resultVisibility } : {}) }, async () => {
    try {
      await authorize();
      const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorize, `call:${input.messageId}`);
      if (typeof context === "string") throw new ConnectorRemedy(403, context);
      try { result = await action.execute(context, parsed); }
      finally { await authorize(); }
      if (utf8ByteLength(JSON.stringify(result)) > 256 * 1024) throw new ProviderRequestError(413, "Connector result is too large; narrow the request");
      const out = JSON.parse(cmd_format_call_outcome(resultVisibility, true, result.summary, result.url ?? "", false, 0, false, "", PRIVATE_CONNECTOR_RESULT).payload_json) as { status: "completed"; summary: string };
      return out;
    } catch (error) {
      const err = providerTimeout(error) ?? error;
      failure = err;
      const prov = err instanceof ProviderRequestError ? err : undefined;
      const out = JSON.parse(cmd_format_call_outcome(
        resultVisibility, false, "", "", Boolean(prov), prov?.status ?? 0,
        err instanceof ConnectorRemedy, prov?.message ?? "", PRIVATE_CONNECTOR_RESULT,
      ).payload_json) as { status: "blocked" | "failed"; summary: string };
      return { ...out, remedy: remedyOf(err) };
    }
  });
  if (failure !== undefined) throw failure;
  if (!result) throw new ProviderRequestError(500, "Connector action returned no result");
  return result;
}

export interface ConnectorActionOutcome { status: "completed" | "failed" | "blocked"; receipt: string }

export async function runConnectorAction(providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  approved?: { requestId: string; prepared: Record<string, string> }): Promise<ConnectorActionOutcome> {
  const manifest = getAppConnectorProvider(providerId);
  if (!manifest) return { status: "failed", receipt: `${providerId} ${actionId}: failed; unknown connector.` };
  const outcome = await runActionOutcome(providerId, input, actionId, action, statement, approved);
  await publishCommandStatus(manifest, input, [outcome.receipt], outcome.entry ? { entries: [outcome.entry] } : {});
  return { status: outcome.status, receipt: outcome.receipt };
}

export type ProgramActionOutcome = { done: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> } } | { blocked: string } | { failed: string };
type ProgramActionExecutor = (providerId: string, actionId: string) => ConnectorAction | undefined;
type ProgramActionSettlement = (env: Env, input: { channelId: string; requestRef: string; outcome: ProgramActionOutcome }) => Promise<void>;
let installedActionExecutors: ProgramActionExecutor | undefined;
let installedProgramActionOutcome: ProgramActionSettlement | undefined;

export function installActionExecutors(lookup: ProgramActionExecutor): void { installedActionExecutors = lookup; }
export function installProgramActionOutcome(settle: ProgramActionSettlement): void { installedProgramActionOutcome = settle; }
export function actionExecutor(providerId: string, actionId: string): ConnectorAction | undefined {
  if (!installedActionExecutors) throw new Error("connectors/registry.ts has not installed the action executors");
  return installedActionExecutors(providerId, actionId);
}

export async function executeDurableXUpload(env: Env, job: XExecutingUpload): Promise<{
  status: "completed" | "failed" | "blocked"; receipt: string; result?: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> };
}> {
  const { request, payload } = job;
  const action = request.nornPerformRef ? actionExecutor(request.providerId, request.actionId) : X_ACTIONS[request.actionId];
  if (!action) return { status: "blocked", receipt: `${request.providerId} ${request.actionId}: blocked; the action is no longer available.` };
  let result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> } | undefined;
  const outcome = await runActionOutcome(request.providerId, {
    env, channelId: request.channelId, actorUserId: request.requestedBy, messageId: `${payload.messageId}:upload-result`,
    commandMessageId: payload.messageId, body: "", senderKind: payload.senderKind, senderId: payload.senderId,
  }, request.actionId, action, payload.statement, { requestId: request.requestId, prepared: payload.prepared, onResult: g => { result = g; } });
  return { status: outcome.status, receipt: outcome.receipt, ...(outcome.status === "completed" && result ? { result } : {}) };
}

export async function publishDurableXUploadReceipt(env: Env, outcome: XUploadOutcome): Promise<void> {
  const { request, payload } = outcome;
  if (request.nornPerformRef) {
    if (!installedProgramActionOutcome) throw new Error("norn-programs.ts has not installed the program action outcome");
    await installedProgramActionOutcome(env, {
      channelId: request.channelId, requestRef: request.nornPerformRef,
      outcome: outcome.status === "completed" ? { done: outcome.result ?? { summary: outcome.receipt } }
        : outcome.status === "blocked" ? { blocked: outcome.receipt } : { failed: outcome.receipt },
    });
  }
  await publishCommandStatus(getAppConnectorProvider(request.providerId)!, {
    env, channelId: request.channelId, actorUserId: request.requestedBy, messageId: `${payload.messageId}:upload-result`,
    commandMessageId: request.nornPerformRef ? null : payload.messageId, body: "", senderKind: payload.senderKind, senderId: payload.senderId,
  }, [outcome.receipt]);
}

async function runActionOutcome(providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  approved?: { requestId: string; prepared: Record<string, string>;
    onResult?: (result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> }) => void }): Promise<ConnectorActionOutcome & { entry?: ConnectorReceiptEntry }> {
  const manifest = getAppConnectorProvider(providerId)!, label = manifest.actions.find(c => c.id === actionId)?.label ?? actionId;
  const result = (status: "completed" | "failed" | "blocked", summary: string): ConnectorActionOutcome & { entry: ConnectorReceiptEntry } => ({
    status, receipt: commandResult(manifest.name, actionId, { status, summary }), entry: { subject: label, status, detail: summary, private: false },
  });
  const parsed = approved?.prepared ?? action.parse(statement);
  if (typeof parsed === "string") return result("failed", parsed);
  if (action.callerOnly) return result("blocked", `its result is for the caller alone; run it with xmatrix call "@${providerId}:${actionId}:…"`);
  const scope = await commandScope(manifest, input, checkAppConnection);
  if (typeof scope === "string") return result("blocked", scope);
  const policyInput = { providerId, connectionId: scope.connectionId, actionId }, mode = await connectionActionPolicy(input.env, policyInput);
  const requestId = `action-request:${await sha256Hex(JSON.stringify([scope.connectionId, input.channelId, input.messageId, actionId]))}`;
  const durableUpload = isXDurableAction(providerId, actionId);
  if (!approved && action.effect === "write") {
    const staged = await connectorActionRequestRepository(input.env).find(requestId, scope.connectionId, input.channelId, input.actorUserId);
    if (staged) {
      if (durableUpload && staged.status === "executing") {
        await enqueueXUpload(input.env, { requestId, spaceId: scope.spaceId, channelId: input.channelId });
        return { status: "blocked", receipt: cmd_format_queued_receipt(manifest.name, actionId, requestId) };
      }
      return { status: "blocked", receipt: cmd_approval_receipt(manifest.name, actionId, staged.requestId, staged.status) };
    }
  }
  const authorizeWrite = async () => {
    const liveScope = await commandScope(manifest, input);
    if (typeof liveScope === "string" || liveScope.spaceId !== scope.spaceId || liveScope.connectionId !== scope.connectionId) {
      throw new ProviderRequestError(409, `${manifest.name} Channel access changed before posting`);
    }
    const byPerson = approved ? (await connectorActionRequestRepository(input.env).authorize(approved.requestId, scope.connectionId, input.channelId)).decidedByPerson : false;
    const changed = await connectionActionPolicy(input.env, policyInput);
    if (changed === "disallow" || (changed === "ask" && !byPerson)) throw new ProviderRequestError(403, actionRefusal({ actionId, mode: changed })!);
  };
  if (!approved && (mode === "ask" || (durableUpload && mode === "allow"))) {
    try {
      const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorizeWrite);
      if (typeof context === "string") return result("blocked", context);
      const prepared = action.prepare ? await action.prepare(context, parsed) : parsed;
      const request = await connectorActionRequestRepository(input.env).create({
        requestId, connectionId: scope.connectionId, channelId: input.channelId, providerId, actionId, requestedBy: input.actorUserId,
        payload: { messageId: input.messageId, senderKind: input.senderKind ?? "user", senderId: input.senderId, statement, prepared, preview: actionPreview(providerId, actionId, prepared, statement) },
      });
      if (durableUpload && mode === "allow") {
        const ref = { requestId, spaceId: scope.spaceId, channelId: input.channelId };
        await connectorActionRequestRepository(input.env).startAllowed({ ...ref, actorUserId: input.actorUserId });
        await enqueueXUpload(input.env, ref);
        return { status: "blocked", receipt: cmd_format_queued_receipt(manifest.name, actionId, requestId) };
      }
      await announceActionRequests(input.env, scope.spaceId, input.channelId);
      return { status: "blocked", receipt: cmd_approval_receipt(manifest.name, actionId, request.requestId, request.status) };
    } catch (error) {
      const shared = actionAuthorityFailure(error);
      if (shared) return result("blocked", shared);
      if (error instanceof ConnectorRemedy && error.status === 403) return result("blocked", error.message);
      return result("failed", error instanceof ProviderRequestError ? error.message : "could not create an approval request");
    }
  }
  return withExecutionOutcome(manifest, input, scope, { id: actionId, label, key: "", ...(action.effect === "read" && !approved ? { retry: "public" as const } : {}) }, async () => {
    if (mode === "disallow") return { status: "blocked", summary: actionRefusal({ actionId, mode })! };
    try {
      const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorizeWrite, approved?.requestId ?? input.commandMessageId ?? input.messageId);
      if (typeof context === "string") return { status: "blocked", summary: context };
      await authorizeWrite();
      try {
        const out = await action.execute(context, parsed);
        const boundedData = out.data && utf8ByteLength(JSON.stringify(out.data)) <= 32 * 1024 ? out.data : out.data ? { body: null } : undefined;
        approved?.onResult?.({ summary: out.summary, ...(out.url ? { url: out.url } : {}), ...(boundedData ? { data: boundedData } : {}) });
        const summary = out.url ? `${out.summary} — ${out.url}` : out.summary;
        return { status: "completed", summary: `${summary}${context.x?.billingSummary?.() ? `\n${context.x.billingSummary()}` : ""}` };
      } catch (error) {
        const authority = actionAuthorityFailure(error);
        if (authority) return { status: "blocked", summary: authority };
        const reason = error instanceof ProviderRequestError ? error.message : providerTimeout(error)?.message ?? "the provider call failed";
        return { status: "failed", remedy: remedyOf(error), summary: reason + (context.x?.billingSummary?.() ? `\n${context.x.billingSummary()}` : "") };
      }
    } catch (error) {
      const shared = actionAuthorityFailure(error);
      if (shared) return { status: "blocked", summary: shared };
      if (error instanceof ProviderRequestError) return { status: error instanceof ConnectorRemedy && error.status === 403 ? "blocked" : "failed", summary: error.message, remedy: remedyOf(error) };
      return { status: "failed", summary: providerTimeout(error)?.message ?? "the provider call failed" };
    }
  });
}

function actionPreview(providerId: string, actionId: string, prepared: Record<string, string>, statement: Parameters<ConnectorAction["parse"]>[0]): Record<string, string> {
  const { json, shielded } = shieldJson(prepared);
  return unshieldValue(JSON.parse(cmd_action_preview(providerId, actionId, json, statement.target, statement.text)) as Record<string, string>, shielded);
}

export async function stageHeldAction(env: Env, input: { channelId: string; actorUserId: string; messageId: string;
  providerId: string; actionId: string; action: ConnectorAction; statement: Parameters<ConnectorAction["parse"]>[0]; heldFor: string }):
  Promise<{ status: "pending" | "approved"; requestId: string } | { status: "blocked" | "failed"; reason: string }> {
  const manifest = getAppConnectorProvider(input.providerId);
  if (!manifest) return { status: "failed", reason: `unknown connector ${input.providerId}` };
  const { providerId, actionId, action, statement } = input;
  const command: ConnectorCommandInput = { env, channelId: input.channelId, actorUserId: input.actorUserId, messageId: input.messageId, commandMessageId: input.messageId, body: "", senderKind: "user" };
  const parsed = action.parse(statement);
  if (typeof parsed === "string") return { status: "failed", reason: parsed };
  if (action.callerOnly) return { status: "blocked", reason: "its result is for the caller alone, so a program cannot ask for it" };
  try {
    const scope = await commandScope(manifest, command, checkAppConnection);
    if (typeof scope === "string") return { status: "blocked", reason: scope };
    const mode = await connectionActionPolicy(env, { providerId, connectionId: scope.connectionId, actionId });
    if (mode === "disallow") return { status: "blocked", reason: actionRefusal({ actionId, mode })! };
    const requestId = `action-request:${await sha256Hex(JSON.stringify([scope.connectionId, input.channelId, input.messageId, actionId]))}`;
    const repository = connectorActionRequestRepository(env);
    const context = await actionContext(providerId, command, scope.spaceId, actionId, action, async () => { throw new ProviderRequestError(403, "Preparing an action writes nothing"); });
    if (typeof context === "string") return { status: "blocked", reason: context };
    const prepared = action.prepare ? await action.prepare(context, parsed) : parsed;
    const request = await repository.create({
      requestId, connectionId: scope.connectionId, channelId: input.channelId, providerId, actionId, requestedBy: input.actorUserId, heldFor: input.heldFor,
      payload: { messageId: input.messageId, senderKind: "user", statement, prepared,
        preview: { ...actionPreview(providerId, actionId, prepared, statement), runs: "When its program performs it, not when you answer" } },
    });
    if (request.status === "pending" && mode === "allow") { await repository.admitHeld({ requestId, spaceId: scope.spaceId, channelId: input.channelId }); return { status: "approved", requestId }; }
    if (request.status === "pending") await announceActionRequests(env, scope.spaceId, input.channelId);
    return request.status === "pending" || request.status === "approved" ? { status: request.status, requestId } : { status: "blocked", reason: `its approval request is ${request.status}` };
  } catch (error) {
    const shared = actionAuthorityFailure(error);
    if (shared) return { status: "blocked", reason: shared };
    if (error instanceof ConnectorRemedy && error.status === 403) return { status: "blocked", reason: error.message };
    return { status: "failed", reason: error instanceof ProviderRequestError ? error.message : "could not prepare the action" };
  }
}

const actionAuthorityFailure = (error: unknown) => error instanceof AppControlError ? (cmd_action_authority_failure(error.code, error.message, SLACK_WORKSPACE_TAKEN) || undefined) : undefined;
export const heldAuthorityFailure = actionAuthorityFailure;
export const announceActionRequests = (env: Env, spaceId: string, channelId: string) => notifyWorkspaceResource(env, { spaceId, resource: "connector_action_requests", channelId });

async function actionContext(providerId: string, input: ConnectorCommandInput, spaceId: string,
  actionId: string, action: ConnectorAction, authorizeWrite: () => Promise<void>, billingKey = `prepare:${input.messageId}`): Promise<ConnectorActionContext | string> {
  const googleChat = providerId === "googlechat" && actionId === "post" ? await googleChatActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const discord = providerId === "discord" && actionId === "post" ? await discordActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const feishu = providerId === "feishu" && actionId === "send" ? await feishuActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const telegram = providerId === "telegram" && actionId === "send" ? await telegramActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const wecom = providerId === "wecom" && actionId === "send" ? await wecomActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const teams = providerId === "teams" && actionId === "post" ? await teamsActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const dingtalk = providerId === "dingtalk" && ["read", "send"].includes(actionId) ? await dingtalkActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const x = providerId === "x" ? xActionCapability(input.env, { spaceId, channelId: input.channelId, actorUserId: input.actorUserId, action: actionId, authorizeWrite }) : undefined;
  const stripe = providerId === "stripe" ? stripeActionCapability(input.env, { spaceId, channelId: input.channelId, actorUserId: input.actorUserId }) : undefined;
  const xMedia = x && input.env.RELAY_PAYLOAD_BUCKET ? createXMediaCapability({
    spaceId, channelId: input.channelId, actorUserId: input.actorUserId, x, authorizeWrite, bucket: input.env.RELAY_PAYLOAD_BUCKET,
    receiptSecret: input.env.RELAY_R2_CAPABILITY_HMAC_SECRET, attachmentAuthority: req => postgresMessageAttachmentAuthorityRequest(input.env, req),
  }) : undefined;
  const appleCommerce = providerId === "appstoreconnect" && actionId === "commerce_status" ? appleCommerceStatusCapability(input.env, { spaceId, channelId: input.channelId, userId: input.actorUserId }) : undefined;
  const appReviewSetup = providerId === "appstoreconnect" && actionId === "set_review_setup"
    ? appReviewSetupCapability(() => connectorCredentialRepository(input.env).resolve({ requestId: crypto.randomUUID(), spaceId, providerId }), authorizeWrite) : undefined;
  const native = appReviewSetup || appleCommerce || teams || googleChat || discord || feishu || telegram || wecom || dingtalk || x || stripe;
  const grant = native ? undefined : await connectionCredentialGrant(input.env, spaceId, providerId);
  const credentials = grant?.values ?? {};
  if (!native) {
    const manifest = getAppConnectorProvider(providerId)!;
    const check = cmd_check_missing_credentials(manifest.name, JSON.stringify(action.requires), shieldJson(credentials).json, JSON.stringify(manifest.credentials ?? []));
    if (!check.ok) throw new ConnectorRemedy(check.status, check.error, JSON.parse(check.payload_json) as AppConnectorRemedy);
  }
  const instanceId = input.senderKind === "agent" ? input.senderId : undefined;
  const caller = { userId: input.actorUserId, ...(instanceId ? { agent: () => agentRegistrationOf(input.env, { ownerUserId: input.actorUserId, instanceId }) } : {}) };
  const saveCredentials = grant ? credentialRenewal(input.env, spaceId, providerId, grant.version) : undefined;
  const usage = upstreamMeter(input.env, { spaceId, connector: providerId, action: actionId });
  const mailSnapshot = providerId === "gmail" && ["send_draft", "send", "reply"].includes(actionId) && input.env.ATTACHMENT_BUCKET && input.env.HUB_URL
    ? mailSnapshotLinks(input.env.ATTACHMENT_BUCKET, input.env.HUB_URL, Date.now, { leases: connectorMailSnapshotLeaseRepository(input.env), commandId: billingKey }) : undefined;
  const mailAttachments = providerId === "gmail" ? commandMailAttachments(actionId, input) : undefined;
  const files = providerId === "googleplay" && ["api_plan", "api_write"].includes(actionId) ? commandFiles(input) : undefined;
  const egress = providerEgress(input.env, providerId);
  const googlePlayStorageScope = providerId === "googleplay" && actionId === "store_reports" && googlePlayStorageScopeEnabled(input.env);
  const gcpWebhookIngressUrl = providerId === "gcp" && actionId === "create_notification_channel" ? () => {
    const origin = input.env.HUB_URL?.trim();
    if (!origin || !credentials.ingressKey || !credentials.webhookSecret) throw new ConnectorRemedy(409, "Google Cloud Monitoring ingress is not configured; generate the Monitoring webhook token in Apps → Google Cloud first");
    const url = new URL(connectorIngressUrl(origin, "gcp", spaceId, credentials.ingressKey));
    url.searchParams.set("auth_token", credentials.webhookSecret);
    return url.toString();
  } : undefined;
  return {
    credentials, ...(googlePlayStorageScope ? { googlePlayStorageScope: true } : {}), ...(gcpWebhookIngressUrl ? { gcpWebhookIngressUrl } : {}),
    ...(egress ? { egress } : {}), caller, authorizeWrite, usage, ...(appReviewSetup ? { appReviewSetup } : {}),
    ...(appleCommerce ? { appleCommerce } : {}), ...(mailSnapshot ? { mailSnapshot } : {}), ...(mailAttachments ? { mailAttachments } : {}),
    ...(files ? { commandFiles: files } : {}), ...(saveCredentials ? { saveCredentials } : {}), ...(teams ? { teams } : {}),
    ...(googleChat ? { googleChat } : {}), ...(discord ? { discord } : {}), ...(feishu ? { feishu } : {}), ...(telegram ? { telegram } : {}),
    ...(wecom ? { wecom } : {}), ...(dingtalk ? { dingtalk } : {}), ...(x ? { x } : {}), ...(xMedia ? { xMedia } : {}), ...(stripe ? { stripe } : {}),
  };
}
