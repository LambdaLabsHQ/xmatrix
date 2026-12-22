import { AppControlError, SLACK_WORKSPACE_TAKEN, type XExecutingUpload, type XUploadOutcome } from "@xmatrix/db";
import { appReviewSetupCapability } from "./app-store-connect-review-setup";
import { appleCommerceStatusCapability } from "./app-store-connect-commerce";
import { agentRegistrationOf } from "./agent-caller";
import { teamsActionCapability } from "./teams-native";
import { dingtalkActionCapability } from "./dingtalk-native";
import { telegramActionCapability } from "./telegram-native";
import { wecomActionCapability } from "./wecom-native";
import {
  connectorActionPolicy, isXDurableAction, PRIVATE_CONNECTOR_RESULT, sha256Hex, utf8ByteLength,
  type ConnectorActionPolicy, type ConnectorReceiptEntry, type ConnectorResultVisibility,
} from "@xmatrix/protocol";
import { getAppConnectorProvider } from "../app-connectors";
import { parseActionCommand } from "./action-parse";
import { connectorActionCatalog } from "./action-catalog";
import { commandResult, commandScope, publishCommandStatus, withExecution, withExecutionOutcome } from "./command-support";
import { connectionCredentialGrant, credentialRenewal } from "./connection-credentials";
import { discordActionCapability } from "./discord-native";
import { feishuActionCapability } from "./feishu-native";
import { googleChatActionCapability } from "./googlechat-native";
import {
  connectorActionRequestRepository, connectorCredentialRepository, connectorIngressUrl,
  connectorMailSnapshotLeaseRepository, connectorPermissionRepository,
} from "./credentials";
import { ConnectorRemedy, ProviderRequestError, providerTimeout } from "./http";
import { notifyWorkspaceResource } from "../workspace-resource-notification";
import type { Env } from "../types";
import type {
  ConnectorAction, ConnectorActionContext, ConnectorActionResult,
  ConnectorCommandHandler, ConnectorCommandInput, ConnectorSubscriptionSync,
} from "./provider";
import { runSubscriptionStatement } from "./subscription-command";
import { xActionCapability } from "./x-api";
import { stripeActionCapability } from "./stripe-accounts";
import { upstreamMeter } from "../usage-cost-metering";
import { createXMediaCapability } from "./x-media";
import { postgresMessageAttachmentAuthorityRequest } from "../postgres-message-attachment-authority";
import { connectorSubscriptionStatements, isConnectorSubscriptionCommand } from "./subscription-parse";
import { enqueueXUpload } from "./x-upload-executor-do";
import { X_ACTIONS } from "./actions/x";
import { gmailPreview } from "./actions/gmail";
import { mailSnapshotLinks } from "./mail-snapshot-link";
import { commandFiles, commandMailAttachments } from "./gmail-attachments";
import { googlePlayStorageScopeEnabled } from "./oauth";
import { providerEgress } from "./provider-egress";

export async function connectionActionPolicy(env: Env, input: { connectionId: string; providerId: string; actionId: string }): Promise<ConnectorActionPolicy> {
  const manifest = getAppConnectorProvider(input.providerId);
  const action = manifest?.actions.find(a => a.id === input.actionId);
  if (!manifest || !action?.effect) return "disallow";
  if (action.effect === "read") return "allow";
  const mode = await connectorPermissionRepository(env).mode({ requestId: crypto.randomUUID(), connectionId: input.connectionId })
    ?? manifest.defaultPermission ?? "write";
  return mode === "read" ? "disallow" : mode === "ask" ? "ask" : "allow";
}

export function actionRefusal(input: { actionId: string; mode: ConnectorActionPolicy | "deny" | null }): string | undefined {
  const mode = input.mode === null ? "allow" : connectorActionPolicy(input.mode) ?? "disallow";
  return mode === "disallow" ? `${input.actionId} is denied by this app permission`
    : mode === "ask" ? `${input.actionId} needs approval of this request by a Space admin` : undefined;
}

export async function connectionActionRefusal(env: Env, input: { connectionId: string; providerId: string; actionId: string }): Promise<string | undefined> {
  return actionRefusal({ actionId: input.actionId, mode: await connectionActionPolicy(env, input) });
}

export function connectorCommands(
  providerId: string,
  actions: Readonly<Record<string, ConnectorAction>> = {},
  subscriptions?: ConnectorSubscriptionSync,
): ConnectorCommandHandler {
  const catalog = connectorActionCatalog(providerId, actions);
  return {
    accepts: body => {
      if (isConnectorSubscriptionCommand(providerId, body)) return true;
      const parsed = parseActionCommand(providerId, body);
      return Boolean(parsed && catalog.has(parsed.actionId));
    },
    run: async input => {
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

const remedyOf = (error: unknown) => (error instanceof ConnectorRemedy ? error.fix : undefined);
export const privateFailure = (error: unknown): string => (error instanceof ConnectorRemedy ? error.message : PRIVATE_CONNECTOR_RESULT);

type AppConnectionCheck = NonNullable<Parameters<typeof commandScope>[2]>;
export type ProgramActionOutcome =
  | { done: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> } }
  | { blocked: string }
  | { failed: string };
type ProgramActionExecutor = (providerId: string, actionId: string) => ConnectorAction | undefined;
type ProgramActionSettlement = (env: Env, input: { channelId: string; requestRef: string; outcome: ProgramActionOutcome }) => Promise<void>;

let installedAppConnectionCheck: AppConnectionCheck | undefined;
let installedActionExecutors: ProgramActionExecutor | undefined;
let installedProgramActionOutcome: ProgramActionSettlement | undefined;

export const installAppConnectionCheck = (check: AppConnectionCheck): void => { installedAppConnectionCheck = check; };
export const installActionExecutors = (lookup: ProgramActionExecutor): void => { installedActionExecutors = lookup; };
export const installProgramActionOutcome = (settle: ProgramActionSettlement): void => { installedProgramActionOutcome = settle; };
export function actionExecutor(providerId: string, actionId: string): ConnectorAction | undefined {
  if (!installedActionExecutors) throw new Error("connectors/registry.ts has not installed the action executors");
  return installedActionExecutors(providerId, actionId);
}

const checkAppConnection: AppConnectionCheck = (env, check) => {
  if (!installedAppConnectionCheck) throw new Error("connectors/registry.ts has not installed the app connection check");
  return installedAppConnectionCheck(env, check);
};

export async function callConnectorRead(
  providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  authorizeCaller: () => Promise<void>, resultVisibility: ConnectorResultVisibility,
): Promise<ConnectorActionResult> {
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
  const execMeta = { id: actionId, label: entry.definition.label, key: "", ...(action.effect === "read" ? { retry: resultVisibility } : {}) };
  await withExecution(manifest, input, scope, execMeta, async () => {
    try {
      await authorize();
      const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorize, `call:${input.messageId}`);
      if (typeof context === "string") throw new ConnectorRemedy(403, context);
      let output: ConnectorActionResult;
      try { output = await action.execute(context, parsed); } finally { await authorize(); }
      if (utf8ByteLength(JSON.stringify(output)) > 256 * 1024) throw new ProviderRequestError(413, "Connector result is too large; narrow the request");
      result = output;
      const summary = resultVisibility === "private" ? PRIVATE_CONNECTOR_RESULT : `${output.summary}${output.url ? ` — ${output.url}` : ""}`;
      return { status: "completed", summary };
    } catch (error) {
      failure = providerTimeout(error) ?? error;
      const summary = resultVisibility === "private"
        ? privateFailure(failure)
        : failure instanceof ProviderRequestError ? failure.message : "The connector call failed";
      return { status: failure instanceof ProviderRequestError && failure.status === 403 ? "blocked" : "failed", summary, remedy: remedyOf(failure) };
    }
  });
  if (!result) throw failure;
  return result;
}

export interface ConnectorActionOutcome { status: "completed" | "failed" | "blocked"; receipt: string }

export async function runConnectorAction(
  providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  approved?: { requestId: string; prepared: Record<string, string> },
): Promise<ConnectorActionOutcome> {
  const manifest = getAppConnectorProvider(providerId);
  if (!manifest) return { status: "failed", receipt: `${providerId} ${actionId}: failed; unknown connector.` };
  const outcome = await runActionOutcome(providerId, input, actionId, action, statement, approved);
  await publishCommandStatus(manifest, input, [outcome.receipt], outcome.entry ? { entries: [outcome.entry] } : {});
  return { status: outcome.status, receipt: outcome.receipt };
}

export async function executeDurableXUpload(env: Env, job: XExecutingUpload): Promise<{
  status: "completed" | "failed" | "blocked"; receipt: string; result?: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> };
}> {
  const { request, payload } = job;
  const action = request.nornPerformRef ? actionExecutor(request.providerId, request.actionId) : X_ACTIONS[request.actionId];
  if (!action) return { status: "blocked", receipt: `${request.providerId} ${request.actionId}: blocked; the action is no longer available.` };
  let result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> } | undefined;
  const outcome = await runActionOutcome(
    request.providerId,
    { env, channelId: request.channelId, actorUserId: request.requestedBy, messageId: `${payload.messageId}:upload-result`,
      commandMessageId: payload.messageId, body: "", senderKind: payload.senderKind, senderId: payload.senderId },
    request.actionId, action, payload.statement,
    { requestId: request.requestId, prepared: payload.prepared, onResult: given => { result = given; } },
  );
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

const actionRequestId = async (connectionId: string, channelId: string, messageId: string, actionId: string): Promise<string> =>
  `action-request:${await sha256Hex(JSON.stringify([connectionId, channelId, messageId, actionId]))}`;

const queuedReceipt = (name: string, actionId: string, requestId: string) =>
  ({ status: "blocked" as const, receipt: `${name} ${actionId}: queued; request ${requestId}; its result will reply in this Channel.` });

function classifyFailure(error: unknown, fallback: string): { status: "blocked" | "failed"; summary: string; remedy?: ReturnType<typeof remedyOf> } {
  const authority = actionAuthorityFailure(error);
  if (authority) return { status: "blocked", summary: authority };
  if (error instanceof ProviderRequestError) {
    return { status: error instanceof ConnectorRemedy && error.status === 403 ? "blocked" : "failed", summary: error.message, remedy: remedyOf(error) };
  }
  return { status: "failed", summary: providerTimeout(error)?.message ?? fallback };
}

async function runActionOutcome(
  providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  approved?: { requestId: string; prepared: Record<string, string>; onResult?: (r: { summary: string; url?: string; data?: Readonly<Record<string,
    unknown>> }) => void },
): Promise<ConnectorActionOutcome & { entry?: ConnectorReceiptEntry }> {
  const manifest = getAppConnectorProvider(providerId)!, label = manifest.actions.find(c => c.id === actionId)?.label ?? actionId;
  const result = (status: "completed" | "failed" | "blocked", summary: string): ConnectorActionOutcome & { entry: ConnectorReceiptEntry } => ({
    status, receipt: commandResult(manifest.name, actionId, { status, summary }), entry: { subject: label, status, detail: summary, private: false },
  });
  const parsed = approved?.prepared ?? action.parse(statement);
  if (typeof parsed === "string") return result("failed", parsed);
  if (action.callerOnly) return result("blocked", `its result is for the caller alone; run it with xmatrix call "@${providerId}:${actionId}:…"`);
  const scope = await commandScope(manifest, input, checkAppConnection);
  if (typeof scope === "string") return result("blocked", scope);
  const policyInput = { providerId, connectionId: scope.connectionId, actionId };
  const mode = await connectionActionPolicy(input.env, policyInput);
  const requestId = await actionRequestId(scope.connectionId, input.channelId, input.messageId, actionId);
  const durableUpload = isXDurableAction(providerId, actionId);
  if (!approved && action.effect === "write") {
    const staged = await connectorActionRequestRepository(input.env).find(requestId, scope.connectionId, input.channelId, input.actorUserId);
    if (staged) {
      if (durableUpload && staged.status === "executing") {
        await enqueueXUpload(input.env, { requestId, spaceId: scope.spaceId, channelId: input.channelId });
        return queuedReceipt(manifest.name, actionId, requestId);
      }
      return { status: "blocked", receipt: approvalReceipt(manifest.name, actionId, staged) };
    }
  }
  const authorizeWrite = async () => {
    const liveScope = await commandScope(manifest, input);
    if (typeof liveScope === "string" || liveScope.spaceId !== scope.spaceId || liveScope.connectionId !== scope.connectionId) {
      throw new ProviderRequestError(409, `${manifest.name} Channel access changed before posting`);
    }
    const byPerson = approved
      ? (await connectorActionRequestRepository(input.env).authorize(approved.requestId, scope.connectionId, input.channelId)).decidedByPerson
      : false;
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
        payload: { messageId: input.messageId, senderKind: input.senderKind ?? "user", senderId: input.senderId,
          statement, prepared, preview: actionPreview(providerId, actionId, prepared, statement) },
      });
      if (durableUpload && mode === "allow") {
        const ref = { requestId, spaceId: scope.spaceId, channelId: input.channelId };
        await connectorActionRequestRepository(input.env).startAllowed({ ...ref, actorUserId: input.actorUserId });
        await enqueueXUpload(input.env, ref);
        return queuedReceipt(manifest.name, actionId, requestId);
      }
      await announceActionRequests(input.env, scope.spaceId, input.channelId);
      return { status: "blocked", receipt: approvalReceipt(manifest.name, actionId, request) };
    } catch (error) {
      const mapped = classifyFailure(error, "could not create an approval request");
      return result(mapped.status, mapped.summary);
    }
  }
  const execMeta = { id: actionId, label, key: "", ...(action.effect === "read" && !approved ? { retry: "public" as const } : {}) };
  return withExecutionOutcome(manifest, input, scope, execMeta, async () => {
    if (mode === "disallow") return { status: "blocked", summary: actionRefusal({ actionId, mode })! };
    let billingSuffix = "";
    try {
      const billingKey = approved?.requestId ?? input.commandMessageId ?? input.messageId;
      const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorizeWrite, billingKey);
      if (typeof context === "string") return { status: "blocked", summary: context };
      await authorizeWrite();
      try {
        const res = await action.execute(context, parsed);
        const boundedData = res.data && utf8ByteLength(JSON.stringify(res.data)) <= 32 * 1024 ? res.data : res.data ? { body: null } : undefined;
        approved?.onResult?.({ summary: res.summary, ...(res.url ? { url: res.url } : {}), ...(boundedData ? { data: boundedData } : {}) });
        billingSuffix = context.x?.billingSummary?.() ? `\n${context.x.billingSummary()}` : "";
        return { status: "completed", summary: `${res.url ? `${res.summary} — ${res.url}` : res.summary}${billingSuffix}` };
      } catch (error) {
        billingSuffix = context.x?.billingSummary?.() ? `\n${context.x.billingSummary()}` : "";
        const mapped = classifyFailure(error, "the provider call failed");
        return mapped.status === "blocked" ? { status: "blocked", summary: mapped.summary }
          : { status: "failed", remedy: mapped.remedy, summary: `${mapped.summary}${billingSuffix}` };
      }
    } catch (error) {
      return classifyFailure(error, "the provider call failed");
    }
  });
}

const clipPreview = (text: string | undefined, max = 1_000): string =>
  !text ? "" : text.length <= max ? text : `${text.slice(0, max)}… (${text.length} chars)`;

function xActionPreview(actionId: string, prepared: Record<string, string>): Record<string, string> {
  if (actionId === "accounts") return { account: "Connected X accounts owned by the requesting member", text: "List handles and account IDs" };
  const account = `@${prepared.accountUsername} (X account ${prepared.accountId})`;
  if (actionId === "edit_post") return { account, editPost: prepared.postId ?? "", text: clipPreview(prepared.text) };
  if (actionId === "delete_post") return { account, deletePost: prepared.postId ?? "" };
  if (actionId === "thread") {
    let previewText = "";
    try {
      const posts = JSON.parse(prepared.threadPosts ?? "[]") as { text: string; media?: unknown[] }[];
      previewText = posts.map((p, i) => `${i + 1}. ${clipPreview(p.text, 240)}${p.media?.length ? ` [${p.media.length} media]` : ""}`).join("\n");
    } catch { previewText = ""; }
    return {
      account, posts: prepared.postCount ?? "0", ...(prepared.mediaCount ? { mediaCount: prepared.mediaCount } : {}),
      ...(prepared.replyTo ? { replyTo: prepared.replyTo } : {}), text: clipPreview(previewText, 1_200),
    };
  }
  if (actionId === "draft_article" || actionId === "publish_article") {
    if (prepared.draftId) return { account, draftId: prepared.draftId };
    return {
      account, title: prepared.title ?? "",
      ...(prepared.mediaCount ? { media: prepared.mediaCount } : prepared.imageCount ? { images: prepared.imageCount } : {}),
      markdown: clipPreview(prepared.markdown, 1_000),
    };
  }
  return {
    account, text: clipPreview(prepared.text),
    ...(prepared.postId ? { quotedPost: prepared.postId } : {}), ...(prepared.replyTo ? { replyTo: prepared.replyTo } : {}),
    ...(prepared.mediaReceipt ? { media: "Media from this account and Channel's approved upload receipt" } : {}),
    ...(prepared.mediaReceipts ? { media: "Uploaded media receipts from this account and Channel" } : {}),
    ...(prepared.mediaNames ? { mediaCount: prepared.mediaCount ?? "1", files: clipPreview(prepared.mediaNames, 300) } : {}),
    ...(prepared.sourceName ? {
      filename: prepared.sourceName, bytes: prepared.sourceSize!, sha256: prepared.sourceHash!,
      attachment: `${prepared.messageId}/${prepared.attachmentId}`,
    } : {}),
  };
}

function actionPreview(
  providerId: string, actionId: string, prepared: Record<string, string>, statement: Parameters<ConnectorAction["parse"]>[0],
): Record<string, string> {
  if (prepared.preview) return JSON.parse(prepared.preview) as Record<string, string>;
  if (providerId === "gmail") return gmailPreview(prepared);
  if (providerId === "x") return xActionPreview(actionId, prepared);
  if (providerId === "cloudflare" && actionId === "put_worker_secret") {
    return { worker: prepared.script ?? statement.target, secret: prepared.name ?? "", value: `<redacted, ${(prepared.value ?? "").length} chars>` };
  }
  if (providerId === "cloudflare" && actionId === "send_email") {
    return {
      account: prepared.accountName ? `${prepared.accountName} (${prepared.account})` : prepared.account ?? "",
      from: prepared.from ?? "", to: prepared.to ?? "", ...(prepared.replyTo ? { replyTo: prepared.replyTo } : {}),
      subject: prepared.subject ?? "", body: prepared.body ?? "",
    };
  }
  return { target: statement.target, text: statement.text };
}

export async function stageHeldAction(env: Env, input: {
  channelId: string; actorUserId: string; messageId: string; providerId: string; actionId: string;
  action: ConnectorAction; statement: Parameters<ConnectorAction["parse"]>[0]; heldFor: string;
}): Promise<{ status: "pending" | "approved"; requestId: string } | { status: "blocked" | "failed"; reason: string }> {
  const manifest = getAppConnectorProvider(input.providerId);
  if (!manifest) return { status: "failed", reason: `unknown connector ${input.providerId}` };
  const { providerId, actionId, action, statement } = input;
  const command: ConnectorCommandInput = {
    env, channelId: input.channelId, actorUserId: input.actorUserId,
    messageId: input.messageId, commandMessageId: input.messageId, body: "", senderKind: "user",
  };
  const parsed = action.parse(statement);
  if (typeof parsed === "string") return { status: "failed", reason: parsed };
  if (action.callerOnly) return { status: "blocked", reason: "its result is for the caller alone, so a program cannot ask for it" };
  try {
    const scope = await commandScope(manifest, command, checkAppConnection);
    if (typeof scope === "string") return { status: "blocked", reason: scope };
    const mode = await connectionActionPolicy(env, { providerId, connectionId: scope.connectionId, actionId });
    if (mode === "disallow") return { status: "blocked", reason: actionRefusal({ actionId, mode })! };
    const requestId = await actionRequestId(scope.connectionId, input.channelId, input.messageId, actionId);
    const repository = connectorActionRequestRepository(env);
    const context = await actionContext(providerId, command, scope.spaceId, actionId, action, async () => {
      throw new ProviderRequestError(403, "Preparing an action writes nothing");
    });
    if (typeof context === "string") return { status: "blocked", reason: context };
    const prepared = action.prepare ? await action.prepare(context, parsed) : parsed;
    const request = await repository.create({
      requestId, connectionId: scope.connectionId, channelId: input.channelId, providerId, actionId,
      requestedBy: input.actorUserId, heldFor: input.heldFor,
      payload: {
        messageId: input.messageId, senderKind: "user", statement, prepared,
        preview: { ...actionPreview(providerId, actionId, prepared, statement), runs: "When its program performs it, not when you answer" },
      },
    });
    if (request.status === "pending" && mode === "allow") {
      await repository.admitHeld({ requestId, spaceId: scope.spaceId, channelId: input.channelId });
      return { status: "approved", requestId };
    }
    if (request.status === "pending") await announceActionRequests(env, scope.spaceId, input.channelId);
    return request.status === "pending" || request.status === "approved"
      ? { status: request.status, requestId } : { status: "blocked", reason: `its approval request is ${request.status}` };
  } catch (error) {
    const mapped = classifyFailure(error, "could not prepare the action");
    return { status: mapped.status, reason: mapped.summary };
  }
}

export const heldAuthorityFailure = (error: unknown): string | undefined => actionAuthorityFailure(error);

function actionAuthorityFailure(error: unknown): string | undefined {
  if (!(error instanceof AppControlError)) return undefined;
  if (error.code === SLACK_WORKSPACE_TAKEN) return error.message;
  if (["action_request_scope_changed", "credential_changed"].includes(error.code)) {
    return "The connected account or credentials changed; review the current connection and request a new approval.";
  }
  if (["action_request_not_executing", "action_request_expired"].includes(error.code)) {
    return "This approval is no longer executable; review the current connection and request a new approval.";
  }
  if (error.code === "action_request_forbidden") return "Current access no longer permits this approval; a Space admin must review it.";
  return undefined;
}

export const announceActionRequests = (env: Env, spaceId: string, channelId: string): Promise<void> =>
  notifyWorkspaceResource(env, { spaceId, resource: "connector_action_requests", channelId });

const approvalReceipt = (name: string, actionId: string, request: { requestId: string; status: string }): string =>
  `${name} ${actionId}: ${request.status === "pending" ? "awaiting approval" : request.status}; `
  + `request ${request.requestId}; a Space admin answers pending requests in this channel's Pending approvals. `
  + "Approval covers this request only; repeating this command never sends it again.";

async function actionContext(
  providerId: string, input: ConnectorCommandInput, spaceId: string,
  actionId: string, action: ConnectorAction, authorizeWrite: () => Promise<void>, billingKey = `prepare:${input.messageId}`,
): Promise<ConnectorActionContext | string> {
  const { env, channelId, actorUserId } = input;
  const nativeCap = <T>(p: string, a: string | readonly string[], fn: (e: Env, s: string, auth: () => Promise<void>) => Promise<T>) =>
    providerId === p && (typeof a === "string" ? actionId === a : a.includes(actionId)) ? fn(env, spaceId, authorizeWrite) : undefined;
  const x = providerId === "x" ? xActionCapability(env, { spaceId, channelId, actorUserId, action: actionId, authorizeWrite }) : undefined;
  const nativeFields: Partial<ConnectorActionContext> = {
    googleChat: await nativeCap("googlechat", "post", googleChatActionCapability),
    discord: await nativeCap("discord", "post", discordActionCapability),
    feishu: await nativeCap("feishu", "send", feishuActionCapability),
    telegram: await nativeCap("telegram", "send", telegramActionCapability),
    wecom: await nativeCap("wecom", "send", wecomActionCapability),
    teams: await nativeCap("teams", "post", teamsActionCapability),
    dingtalk: await nativeCap("dingtalk", ["read", "send"], dingtalkActionCapability),
    x,
    stripe: providerId === "stripe" ? stripeActionCapability(env, { spaceId, channelId, actorUserId }) : undefined,
    xMedia: x && env.RELAY_PAYLOAD_BUCKET ? createXMediaCapability({
      spaceId, channelId, actorUserId, x, authorizeWrite, bucket: env.RELAY_PAYLOAD_BUCKET,
      receiptSecret: env.RELAY_R2_CAPABILITY_HMAC_SECRET, attachmentAuthority: req => postgresMessageAttachmentAuthorityRequest(env, req),
    }) : undefined,
    appleCommerce: providerId === "appstoreconnect" && actionId === "commerce_status"
      ? appleCommerceStatusCapability(env, { spaceId, channelId, userId: actorUserId }) : undefined,
    appReviewSetup: providerId === "appstoreconnect" && actionId === "set_review_setup"
      ? appReviewSetupCapability(
        () => connectorCredentialRepository(env).resolve({ requestId: crypto.randomUUID(), spaceId, providerId }), authorizeWrite,
      ) : undefined,
  };
  const native = Object.values(nativeFields).some(Boolean);
  const grant = native ? undefined : await connectionCredentialGrant(env, spaceId, providerId);
  const credentials = grant?.values ?? {};
  const missing = native ? [] : action.requires.filter(f => !f.split("|").some(n => credentials[n]));
  if (missing.length > 0) {
    const manifest = getAppConnectorProvider(providerId)!;
    const typed = (manifest.credentials ?? []).find(f => f.id === missing[0] && !f.generated && !f.managed);
    throw new ConnectorRemedy(403, `save ${missing.join(", ")} in Apps → ${manifest.name} → Credentials`,
      missing.length === 1 && typed ? { kind: "credential", field: typed.id } : { kind: "reconnect" });
  }
  const instanceId = input.senderKind === "agent" ? input.senderId : undefined;
  const extras: Partial<ConnectorActionContext> = {
    ...nativeFields,
    googlePlayStorageScope: providerId === "googleplay" && actionId === "store_reports" && googlePlayStorageScopeEnabled(env) || undefined,
    egress: providerEgress(env, providerId),
    saveCredentials: grant ? credentialRenewal(env, spaceId, providerId, grant.version) : undefined,
    mailAttachments: providerId === "gmail" ? commandMailAttachments(actionId, input) : undefined,
    commandFiles: providerId === "googleplay" && ["api_plan", "api_write"].includes(actionId) ? commandFiles(input) : undefined,
    mailSnapshot: providerId === "gmail" && ["send_draft", "send", "reply"].includes(actionId) && env.ATTACHMENT_BUCKET && env.HUB_URL
      ? mailSnapshotLinks(env.ATTACHMENT_BUCKET, env.HUB_URL, Date.now, {
        leases: connectorMailSnapshotLeaseRepository(env), commandId: billingKey,
      }) : undefined,
    gcpWebhookIngressUrl: providerId === "gcp" && actionId === "create_notification_channel" ? () => {
      const origin = env.HUB_URL?.trim();
      if (!origin || !credentials.ingressKey || !credentials.webhookSecret) {
        throw new ConnectorRemedy(409,
          "Google Cloud Monitoring ingress is not configured; generate the Monitoring webhook token in Apps → Google Cloud first");
      }
      const url = new URL(connectorIngressUrl(origin, "gcp", spaceId, credentials.ingressKey));
      url.searchParams.set("auth_token", credentials.webhookSecret);
      return url.toString();
    } : undefined,
  };
  return {
    credentials, authorizeWrite, usage: upstreamMeter(env, { spaceId, connector: providerId, action: actionId }),
    caller: { userId: actorUserId, ...(instanceId ? { agent: () => agentRegistrationOf(env, { ownerUserId: actorUserId, instanceId }) } : {}) },
    ...Object.fromEntries(Object.entries(extras).filter(([, v]) => v !== undefined)),
  };
}
