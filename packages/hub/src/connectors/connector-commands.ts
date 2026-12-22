import { AppControlError, SLACK_WORKSPACE_TAKEN } from "@xmatrix/db";
import { appReviewSetupCapability } from "./app-store-connect-review-setup";
import { appleCommerceStatusCapability } from "./app-store-connect-commerce";
import { agentRegistrationOf } from "./agent-caller";
import { teamsActionCapability } from "./teams-native";
import { dingtalkActionCapability } from "./dingtalk-native";
import { telegramActionCapability } from "./telegram-native";
import { wecomActionCapability } from "./wecom-native";
import { connectorActionPolicy, isXDurableAction, PRIVATE_CONNECTOR_RESULT, sha256Hex, utf8ByteLength, type ConnectorResultVisibility,
  type ConnectorActionPolicy } from "@xmatrix/protocol";
import { getAppConnectorProvider } from "../app-connectors";
import { parseActionCommand } from "./action-parse";
import { connectorActionCatalog } from "./action-catalog";
import { commandResult, commandScope, publishCommandStatus, withExecution, withExecutionOutcome } from "./command-support";
import { connectionCredentialGrant, credentialRenewal } from "./connection-credentials";
import { discordActionCapability } from "./discord-native";
import { feishuActionCapability } from "./feishu-native";
import { googleChatActionCapability } from "./googlechat-native";
import { connectorPermissionRepository, connectorActionRequestRepository, connectorCredentialRepository, connectorIngressUrl, connectorMailSnapshotLeaseRepository } from "./credentials";
import { ConnectorRemedy, ProviderRequestError, providerTimeout } from "./http";
import { notifyWorkspaceResource } from "../workspace-resource-notification";
import type { Env } from "../types";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionResult, ConnectorCommandHandler, ConnectorCommandInput, ConnectorSubscriptionSync } from "./provider";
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
import type { XExecutingUpload, XUploadOutcome } from "@xmatrix/db";

/*
 * A provider's Channel commands (docs/design/connector-platform.md §3.3, §3.5):
 * subscriptions for event providers, one outbound action per message, and the
 * connection permission. Every read runs; writes follow read/ask/write.
 * The uncached mode is checked at execution and immediately before mutation.
 */

/** One connection mode, read uncached for every execution and immediately before writes. */
export async function connectionActionPolicy(env: Env, input: { connectionId: string; providerId: string; actionId: string }): Promise<ConnectorActionPolicy> {
  const manifest = getAppConnectorProvider(input.providerId);
  const action = manifest?.actions.find(action => action.id === input.actionId);
  if (!manifest || !action?.effect) return "disallow";
  if (action.effect === "read") return "allow";
  const mode = await connectorPermissionRepository(env).mode({ requestId: crypto.randomUUID(), connectionId: input.connectionId })
    ?? manifest.defaultPermission ?? "write";
  return mode === "read" ? "disallow" : mode === "ask" ? "ask" : "allow";
}

/** Legacy callers that cannot ask must refuse ask as well as disallow. */
export function actionRefusal(input: { actionId: string; mode: ConnectorActionPolicy | "deny" | null;
  }): string | undefined {
  const mode = input.mode === null ? "allow" : connectorActionPolicy(input.mode) ?? "disallow";
  return mode === "disallow" ? `${input.actionId} is denied by this app permission`
    : mode === "ask" ? `${input.actionId} needs approval of this request by a Space admin` : undefined;
}

export async function connectionActionRefusal(env: Env, input: { connectionId: string; providerId: string; actionId: string }): Promise<string | undefined> {
  return actionRefusal({ actionId: input.actionId, mode: await connectionActionPolicy(env, input) });
}

export function connectorCommands(providerId: string,
  actions: Readonly<Record<string, ConnectorAction>> = {}, subscriptions?: ConnectorSubscriptionSync): ConnectorCommandHandler {
  const catalog = connectorActionCatalog(providerId, actions);
  const accepts = (body: string) => {
    if (isConnectorSubscriptionCommand(providerId, body)) return true;
    const parsed = parseActionCommand(providerId, body);
    return Boolean(parsed && catalog.has(parsed.actionId));
  };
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
        if (parsed && action) {
          lines.push(await runAction(providerId, input, parsed.actionId, action, parsed.statement));
        }
      }
      await publishCommandStatus(manifest, input, lines);
    },
  };
}

/** The fix a failure names, when the Hub worded it. */
function remedyOf(error: unknown) {
  return error instanceof ConnectorRemedy ? error.fix : undefined;
}

/** What a private call's failure records: the Hub's own next step, or the mask
 * when the failure may carry what the provider returned. */
export function privateFailure(error: unknown): string {
  return error instanceof ConnectorRemedy ? error.message : PRIVATE_CONNECTOR_RESULT;
}

type AppConnectionCheck = NonNullable<Parameters<typeof commandScope>[2]>;
let installedAppConnectionCheck: AppConnectionCheck | undefined;

/* The check reaches this file again through the provider registry, and the Worker bundle loads
 * internal modules statically only. So the registry, which every command runs through, installs it. */
export function installAppConnectionCheck(check: AppConnectionCheck): void {
  installedAppConnectionCheck = check;
}

const checkAppConnection: AppConnectionCheck = (env, check) => {
  if (!installedAppConnectionCheck) throw new Error("connectors/registry.ts has not installed the app connection check");
  return installedAppConnectionCheck(env, check);
};

/** A synchronous read returns the original result to its caller. Recorded
 * private calls give execution history a fixed mask rather than an excerpt. */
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
    const refusal = actionRefusal({ actionId, mode: await connectionActionPolicy(input.env, {
      providerId, connectionId: scope.connectionId, actionId }) });
    if (refusal) throw new ConnectorRemedy(403, refusal);
  };
  const execute = async () => {
    await authorize();
    const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorize,
      `call:${input.messageId}`);
    if (typeof context === "string") throw new ConnectorRemedy(403, context);
    let result: ConnectorActionResult;
    try { result = await action.execute(context, parsed); }
    // Provider errors can contain the same private values as successes.
    // Recheck the Run, connection and policy before either leaves the executor.
    finally { await authorize(); }
    if (utf8ByteLength(JSON.stringify(result)) > 256 * 1024) {
      throw new ProviderRequestError(413, "Connector result is too large; narrow the request");
    }
    return result;
  };
  let result: ConnectorActionResult | undefined, failure: unknown;
  await withExecution(manifest, input, scope, { id: actionId, label: entry.definition.label, key: "",
    ...(action.effect === "read" ? { retry: resultVisibility } : {}) }, async () => {
    try {
      result = await execute();
      return { status: "completed", summary: resultVisibility === "private" ? PRIVATE_CONNECTOR_RESULT
        : `${result.summary}${result.url ? ` — ${result.url}` : ""}` };
    } catch (error) {
      failure = providerTimeout(error) ?? error;
      return { status: failure instanceof ProviderRequestError && failure.status === 403 ? "blocked" : "failed",
        summary: resultVisibility === "private" ? privateFailure(failure)
          : failure instanceof ProviderRequestError ? failure.message : "The connector call failed", remedy: remedyOf(failure) };
    }
  });
  if (!result) throw failure;
  return result;
}

export interface ConnectorActionOutcome {
  status: "completed" | "failed" | "blocked";
  receipt: string;
}

/** Runs one action a Human admin approved, posts its receipt in the Channel, and returns structured status + receipt. */
export async function runConnectorAction(providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  approved?: { requestId: string; prepared: Record<string, string> }): Promise<ConnectorActionOutcome> {
  const manifest = getAppConnectorProvider(providerId);
  if (!manifest) return { status: "failed", receipt: `${providerId} ${actionId}: failed; unknown connector.` };
  const outcome = await runActionOutcome(providerId, input, actionId, action, statement, approved);
  await publishCommandStatus(manifest, input, [outcome.receipt], outcome.entry ? { entries: [outcome.entry] } : {});
  return { status: outcome.status, receipt: outcome.receipt };
}

/** How an action a Norn program performed ended, as the program reads it. */
export type ProgramActionOutcome = { done: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> } } | { blocked: string } | { failed: string };
type ProgramActionExecutor = (providerId: string, actionId: string) => ConnectorAction | undefined;
type ProgramActionSettlement = (env: Env, input: { channelId: string; requestRef: string; outcome: ProgramActionOutcome }) => Promise<void>;
let installedActionExecutors: ProgramActionExecutor | undefined;
let installedProgramActionOutcome: ProgramActionSettlement | undefined;

/* The durable executor runs any provider's action for a Norn program, and tells the program how it ended. Both
 * reach this file again: the providers through the registry, the program through the Norn host. As with the app
 * connection check, each installs its part once it is loaded, so this file imports neither. */
export function installActionExecutors(lookup: ProgramActionExecutor): void {
  installedActionExecutors = lookup;
}
export function installProgramActionOutcome(settle: ProgramActionSettlement): void {
  installedProgramActionOutcome = settle;
}
/** The executor of one action of a connected app, as its provider installs it. */
export function actionExecutor(providerId: string, actionId: string): ConnectorAction | undefined {
  if (!installedActionExecutors) throw new Error("connectors/registry.ts has not installed the action executors");
  return installedActionExecutors(providerId, actionId);
}

/**
 * Only the durable executor dispatches a consumed request: an X video action,
 * or an action a Norn program performs, which runs with its own provider's
 * executor. What a completed action gave back is kept beside its receipt, for
 * a program that reads it as its answer.
 */
export async function executeDurableXUpload(env: Env, job: XExecutingUpload): Promise<{
  status: "completed" | "failed" | "blocked"; receipt: string; result?: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> };
}> {
  const { request, payload } = job;
  const action = request.nornPerformRef ? actionExecutor(request.providerId, request.actionId) : X_ACTIONS[request.actionId];
  if (!action) return { status: "blocked", receipt: `${request.providerId} ${request.actionId}: blocked; the action is no longer available.` };
  let result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> } | undefined;
  const outcome = await runActionOutcome(request.providerId, { env, channelId: request.channelId,
    actorUserId: request.requestedBy, messageId: `${payload.messageId}:upload-result`,
    commandMessageId: payload.messageId, body: "", senderKind: payload.senderKind, senderId: payload.senderId },
  request.actionId, action, payload.statement,
  { requestId: request.requestId, prepared: payload.prepared, onResult: given => { result = given; } });
  return { status: outcome.status, receipt: outcome.receipt, ...(outcome.status === "completed" && result ? { result } : {}) };
}

/**
 * The persisted outcome is retried with one canonical append identity. A
 * program has its answer first; its receipt in the conversation follows, and
 * a repeat of either changes nothing.
 */
export async function publishDurableXUploadReceipt(env: Env, outcome: XUploadOutcome): Promise<void> {
  const { request, payload } = outcome;
  if (request.nornPerformRef) {
    if (!installedProgramActionOutcome) throw new Error("norn-programs.ts has not installed the program action outcome");
    await installedProgramActionOutcome(env, { channelId: request.channelId, requestRef: request.nornPerformRef,
      outcome: outcome.status === "completed" ? { done: outcome.result ?? { summary: outcome.receipt } }
        : outcome.status === "blocked" ? { blocked: outcome.receipt } : { failed: outcome.receipt } });
  }
  await publishCommandStatus(getAppConnectorProvider(request.providerId)!, { env, channelId: request.channelId,
    actorUserId: request.requestedBy, messageId: `${payload.messageId}:upload-result`,
    // A program's action was asked for in xMatrix's own delivery message, which takes no reply: its receipt stands by itself.
    commandMessageId: request.nornPerformRef ? null : payload.messageId, body: "", senderKind: payload.senderKind, senderId: payload.senderId },
  [outcome.receipt]);
}

async function runAction(providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  approved?: { requestId: string; prepared: Record<string, string>;
    onResult?: (result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> }) => void }): Promise<string> {
  return (await runActionOutcome(providerId, input, actionId, action, statement, approved)).receipt;
}

async function runActionOutcome(providerId: string, input: ConnectorCommandInput, actionId: string,
  action: ConnectorAction, statement: Parameters<ConnectorAction["parse"]>[0],
  approved?: { requestId: string; prepared: Record<string, string>;
    /** Told what the action gave back when it completed, before it is worded as a receipt. */
    onResult?: (result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> }) => void }): Promise<ConnectorActionOutcome & { entry?: import("@xmatrix/protocol").ConnectorReceiptEntry }> {
  const manifest = getAppConnectorProvider(providerId)!;
  const entry = manifest.actions.find((candidate) => candidate.id === actionId);
  const label = entry?.label ?? actionId;
  const result = (status: "completed" | "failed" | "blocked", summary: string): ConnectorActionOutcome & { entry: import("@xmatrix/protocol").ConnectorReceiptEntry } => ({
    status,
    receipt: commandResult(manifest.name, actionId, { status, summary }),
    entry: { subject: label, status, detail: summary, private: false },
  });
  const parsed = approved?.prepared ?? action.parse(statement);
  if (typeof parsed === "string") return result("failed", parsed);
  // Its result would be published to everyone who reads the Channel.
  if (action.callerOnly) return result("blocked", `its result is for the caller alone; run it with xmatrix call "@${providerId}:${actionId}:…"`);
  const scope = await commandScope(manifest, input, checkAppConnection);
  if (typeof scope === "string") return result("blocked", scope);
  const policyInput = { providerId, connectionId: scope.connectionId, actionId };
  const mode = await connectionActionPolicy(input.env, policyInput);
  const requestId = `action-request:${await sha256Hex(JSON.stringify([scope.connectionId, input.channelId, input.messageId, actionId]))}`;
  const durableUpload = isXDurableAction(providerId, actionId);
  if (!approved && action.effect === "write") {
    const staged = await connectorActionRequestRepository(input.env).find(requestId, scope.connectionId, input.channelId, input.actorUserId);
    if (staged) {
      if (durableUpload && staged.status === "executing") {
        await enqueueXUpload(input.env, { requestId, spaceId: scope.spaceId, channelId: input.channelId });
        return { status: "blocked", receipt: `${manifest.name} ${actionId}: queued; request ${requestId}; its result will reply in this Channel.` };
      }
      return { status: "blocked", receipt: approvalReceipt(manifest.name, actionId, staged) };
    }
  }
  const authorizeWrite = async () => {
    const liveScope = await commandScope(manifest, input);
    if (typeof liveScope === "string" || liveScope.spaceId !== scope.spaceId || liveScope.connectionId !== scope.connectionId) {
      throw new ProviderRequestError(409, `${manifest.name} Channel access changed before posting`);
    }
    // A request a person approved runs under "ask"; one the permission itself admitted runs only while it still does.
    const byPerson = approved
      ? (await connectorActionRequestRepository(input.env).authorize(approved.requestId, scope.connectionId, input.channelId)).decidedByPerson : false;
    const changed = await connectionActionPolicy(input.env, policyInput);
    if (changed === "disallow" || (changed === "ask" && !byPerson)) {
      throw new ProviderRequestError(403, actionRefusal({ actionId, mode: changed })!);
    }
  };
  if (!approved && (mode === "ask" || (durableUpload && mode === "allow"))) {
    try {
      const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorizeWrite);
      if (typeof context === "string") return result("blocked", context);
      const prepared = action.prepare ? await action.prepare(context, parsed) : parsed;
      const preview = actionPreview(providerId, actionId, prepared, statement);
      const request = await connectorActionRequestRepository(input.env).create({ requestId,
        connectionId: scope.connectionId, channelId: input.channelId, providerId, actionId, requestedBy: input.actorUserId,
        payload: { messageId: input.messageId, senderKind: input.senderKind ?? "user", senderId: input.senderId,
          statement, prepared, preview } });
      if (durableUpload && mode === "allow") {
        const ref = { requestId, spaceId: scope.spaceId, channelId: input.channelId };
        await connectorActionRequestRepository(input.env).startAllowed({ ...ref, actorUserId: input.actorUserId });
        await enqueueXUpload(input.env, ref);
        return { status: "blocked", receipt: `${manifest.name} ${actionId}: queued; request ${requestId}; its result will reply in this Channel.` };
      }
      await announceActionRequests(input.env, scope.spaceId, input.channelId);
      return { status: "blocked", receipt: approvalReceipt(manifest.name, actionId, request) };
    } catch (error) {
      const shared = actionAuthorityFailure(error);
      if (shared) return result("blocked", shared);
      if (error instanceof ConnectorRemedy && error.status === 403) return result("blocked", error.message);
      return result("failed", error instanceof ProviderRequestError ? error.message : "could not create an approval request");
    }
  }
  return withExecutionOutcome(manifest, input, scope, { id: actionId, label, key: "",
    ...(action.effect === "read" && !approved ? { retry: "public" as const } : {}) }, async () => {
    if (mode === "disallow") return { status: "blocked", summary: actionRefusal({ actionId, mode })! };
    try {
      const context = await actionContext(providerId, input, scope.spaceId, actionId, action, authorizeWrite,
        approved?.requestId ?? input.commandMessageId ?? input.messageId);
      if (typeof context === "string") return { status: "blocked", summary: context };
      await authorizeWrite();
      try {
        const result = await action.execute(context, parsed);
        const boundedData = result.data && utf8ByteLength(JSON.stringify(result.data)) <= 32 * 1024
          ? result.data
          : result.data ? { body: null } : undefined;
        approved?.onResult?.({ summary: result.summary, ...(result.url ? { url: result.url } : {}), ...(boundedData ? { data: boundedData } : {}) });
        const summary = result.url ? `${result.summary} — ${result.url}` : result.summary;
        return { status: "completed", summary: `${summary}${context.x?.billingSummary?.() ? `\n${context.x.billingSummary()}` : ""}` };
      } catch (error) {
        const authority = actionAuthorityFailure(error);
        if (authority) return { status: "blocked", summary: authority };
        const reason = error instanceof ProviderRequestError ? error.message
          : providerTimeout(error)?.message ?? "the provider call failed";
        return { status: "failed", remedy: remedyOf(error), summary: reason +
          (context.x?.billingSummary?.() ? `\n${context.x.billingSummary()}` : "") };
      }
    } catch (error) {
      const shared = actionAuthorityFailure(error);
      if (shared) return { status: "blocked", summary: shared };
      if (error instanceof ProviderRequestError) return { status: error instanceof ConnectorRemedy && error.status === 403 ? "blocked" : "failed",
        summary: error.message, remedy: remedyOf(error) };
      return { status: "failed", summary: providerTimeout(error)?.message ?? "the provider call failed" };
    }
  });
}

function clipPreview(text: string | undefined, max = 1_000): string {
  if (!text) return "";
  return text.length <= max ? text : `${text.slice(0, max)}… (${text.length} chars)`;
}

function xActionPreview(actionId: string, prepared: Record<string, string>): Record<string, string> {
  if (actionId === "accounts") {
    return { account: "Connected X accounts owned by the requesting member", text: "List handles and account IDs" };
  }
  const account = `@${prepared.accountUsername} (X account ${prepared.accountId})`;
  if (actionId === "edit_post") {
    return { account, editPost: prepared.postId ?? "", text: clipPreview(prepared.text) };
  }
  if (actionId === "delete_post") {
    return { account, deletePost: prepared.postId ?? "" };
  }
  if (actionId === "thread") {
    let previewText = "";
    try {
      const posts = JSON.parse(prepared.threadPosts ?? "[]") as { text: string; media?: unknown[] }[];
      previewText = posts.map((post, index) => `${index + 1}. ${clipPreview(post.text, 240)}${post.media?.length ? ` [${post.media.length} media]` : ""}`).join("\n");
    } catch { previewText = ""; }
    return {
      account,
      posts: prepared.postCount ?? "0",
      ...(prepared.mediaCount ? { mediaCount: prepared.mediaCount } : {}),
      ...(prepared.replyTo ? { replyTo: prepared.replyTo } : {}),
      text: clipPreview(previewText, 1_200),
    };
  }
  if (actionId === "draft_article" || actionId === "publish_article") {
    if (prepared.draftId) return { account, draftId: prepared.draftId };
    return {
      account,
      title: prepared.title ?? "",
      ...(prepared.mediaCount ? { media: prepared.mediaCount } : prepared.imageCount ? { images: prepared.imageCount } : {}),
      markdown: clipPreview(prepared.markdown, 1_000),
    };
  }
  return {
    account,
    text: clipPreview(prepared.text),
    ...(prepared.postId ? { quotedPost: prepared.postId } : {}),
    ...(prepared.replyTo ? { replyTo: prepared.replyTo } : {}),
    ...(prepared.mediaReceipt ? { media: "Media from this account and Channel's approved upload receipt" } : {}),
    ...(prepared.mediaReceipts ? { media: "Uploaded media receipts from this account and Channel" } : {}),
    ...(prepared.mediaNames ? { mediaCount: prepared.mediaCount ?? "1", files: clipPreview(prepared.mediaNames, 300) } : {}),
    ...(prepared.sourceName ? { filename: prepared.sourceName, bytes: prepared.sourceSize!,
      sha256: prepared.sourceHash!, attachment: `${prepared.messageId}/${prepared.attachmentId}` } : {}),
  };
}

/** What an admin is shown of a request before answering it: the frozen account, recipient and content. */
function actionPreview(providerId: string, actionId: string, prepared: Record<string, string>,
  statement: Parameters<ConnectorAction["parse"]>[0]): Record<string, string> {
  return prepared.preview
    ? JSON.parse(prepared.preview) as Record<string, string>
    : providerId === "gmail"
    ? gmailPreview(prepared)
    : providerId === "x"
    ? xActionPreview(actionId, prepared)
    : providerId === "cloudflare" && actionId === "put_worker_secret"
    ? { worker: prepared.script ?? statement.target, secret: prepared.name ?? "", value: `<redacted, ${(prepared.value ?? "").length} chars>` }
    : providerId === "cloudflare" && actionId === "send_email"
    ? { account: prepared.accountName ? `${prepared.accountName} (${prepared.account})` : prepared.account ?? "",
      from: prepared.from ?? "", to: prepared.to ?? "", ...(prepared.replyTo ? { replyTo: prepared.replyTo } : {}),
      subject: prepared.subject ?? "", body: prepared.body ?? "" }
    : { target: statement.target, text: statement.text };
}

/**
 * Stages an action a Norn program prepared (docs/architecture/norn-host.md
 * "Asking a connected app"): parsed and frozen as a Channel command's is, and
 * held. Under "ask" a Space admin answers it in Pending approvals; under
 * "write" the permission admits it. Either way nothing runs until the program
 * performs it. `messageId` is the program's own delivery message, so a repeat
 * stages nothing twice.
 */
export async function stageHeldAction(env: Env, input: { channelId: string; actorUserId: string; messageId: string;
  providerId: string; actionId: string; action: ConnectorAction; statement: Parameters<ConnectorAction["parse"]>[0]; heldFor: string }):
  Promise<{ status: "pending" | "approved"; requestId: string } | { status: "blocked" | "failed"; reason: string }> {
  const manifest = getAppConnectorProvider(input.providerId);
  if (!manifest) return { status: "failed", reason: `unknown connector ${input.providerId}` };
  const { providerId, actionId, action, statement } = input;
  const command: ConnectorCommandInput = { env, channelId: input.channelId, actorUserId: input.actorUserId, messageId: input.messageId,
    commandMessageId: input.messageId, body: "", senderKind: "user" };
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
    const context = await actionContext(providerId, command, scope.spaceId, actionId, action, async () => {
      throw new ProviderRequestError(403, "Preparing an action writes nothing");
    });
    if (typeof context === "string") return { status: "blocked", reason: context };
    const prepared = action.prepare ? await action.prepare(context, parsed) : parsed;
    const request = await repository.create({ requestId, connectionId: scope.connectionId, channelId: input.channelId, providerId,
      actionId, requestedBy: input.actorUserId, heldFor: input.heldFor,
      payload: { messageId: input.messageId, senderKind: "user", statement, prepared,
        preview: { ...actionPreview(providerId, actionId, prepared, statement), runs: "When its program performs it, not when you answer" } } });
    if (request.status === "pending" && mode === "allow") {
      await repository.admitHeld({ requestId, spaceId: scope.spaceId, channelId: input.channelId });
      return { status: "approved", requestId };
    }
    if (request.status === "pending") await announceActionRequests(env, scope.spaceId, input.channelId);
    return request.status === "pending" || request.status === "approved" ? { status: request.status, requestId }
      : { status: "blocked", reason: `its approval request is ${request.status}` };
  } catch (error) {
    const shared = actionAuthorityFailure(error);
    if (shared) return { status: "blocked", reason: shared };
    if (error instanceof ConnectorRemedy && error.status === 403) return { status: "blocked", reason: error.message };
    return { status: "failed", reason: error instanceof ProviderRequestError ? error.message : "could not prepare the action" };
  }
}

/** Why a prepared action cannot run now, in the fixed words of a lost authority; undefined for any other failure. */
export const heldAuthorityFailure = (error: unknown): string | undefined => actionAuthorityFailure(error);

/** Local authority refusals use fixed recovery copy, never arbitrary exception text. */
function actionAuthorityFailure(error: unknown): string | undefined {
  if (!(error instanceof AppControlError)) return undefined;
  if (error.code === SLACK_WORKSPACE_TAKEN) return error.message;
  if (["action_request_scope_changed", "credential_changed"].includes(error.code)) {
    return "The connected account or credentials changed; review the current connection and request a new approval.";
  }
  if (["action_request_not_executing", "action_request_expired"].includes(error.code)) {
    return "This approval is no longer executable; review the current connection and request a new approval.";
  }
  if (error.code === "action_request_forbidden") {
    return "Current access no longer permits this approval; a Space admin must review it.";
  }
  return undefined;
}

/** A Channel's pending requests changed: its admins' open Channels read the list again instead of polling it. */
export function announceActionRequests(env: Env, spaceId: string, channelId: string): Promise<void> {
  return notifyWorkspaceResource(env, { spaceId, resource: "connector_action_requests", channelId });
}

function approvalReceipt(name: string, actionId: string, request: { requestId: string; status: string }): string {
  return `${name} ${actionId}: ${request.status === "pending" ? "awaiting approval" : request.status}; ` +
    `request ${request.requestId}; a Space admin answers pending requests in this channel's Pending approvals. ` +
    "Approval covers this request only; repeating this command never sends it again.";
}

async function actionContext(providerId: string, input: ConnectorCommandInput, spaceId: string,
  actionId: string, action: ConnectorAction, authorizeWrite: () => Promise<void>,
  billingKey = `prepare:${input.messageId}`): Promise<ConnectorActionContext | string> {
  const googleChat = providerId === "googlechat" && actionId === "post"
    ? await googleChatActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const discord = providerId === "discord" && actionId === "post"
    ? await discordActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const feishu = providerId === "feishu" && actionId === "send"
    ? await feishuActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const telegram = providerId === "telegram" && actionId === "send"
    ? await telegramActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const wecom = providerId === "wecom" && actionId === "send"
    ? await wecomActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const teams = providerId === "teams" && actionId === "post"
    ? await teamsActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const dingtalk = providerId === "dingtalk" && ["read", "send"].includes(actionId)
    ? await dingtalkActionCapability(input.env, spaceId, authorizeWrite) : undefined;
  const x = providerId === "x" ? xActionCapability(input.env, { spaceId, channelId: input.channelId,
    actorUserId: input.actorUserId, action: actionId, authorizeWrite }) : undefined;
  const stripe = providerId === "stripe" ? stripeActionCapability(input.env, { spaceId, channelId: input.channelId,
    actorUserId: input.actorUserId }) : undefined;
  const xMedia = x && input.env.RELAY_PAYLOAD_BUCKET ? createXMediaCapability({ spaceId, channelId: input.channelId,
    actorUserId: input.actorUserId, x, authorizeWrite, bucket: input.env.RELAY_PAYLOAD_BUCKET,
    receiptSecret: input.env.RELAY_R2_CAPABILITY_HMAC_SECRET,
    attachmentAuthority: request => postgresMessageAttachmentAuthorityRequest(input.env, request) }) : undefined;
  const appleCommerce = providerId === "appstoreconnect" && actionId === "commerce_status"
    ? appleCommerceStatusCapability(input.env,{spaceId,channelId:input.channelId,userId:input.actorUserId}) : undefined;
  const appReviewSetup = providerId === "appstoreconnect" && actionId === "set_review_setup"
    ? appReviewSetupCapability(()=>connectorCredentialRepository(input.env).resolve({requestId:crypto.randomUUID(),spaceId,providerId}),authorizeWrite):undefined;
  const native = appReviewSetup || appleCommerce || teams || googleChat || discord || feishu || telegram || wecom || dingtalk || x || stripe;
  const grant = native ? undefined : await connectionCredentialGrant(input.env, spaceId, providerId);
  const credentials = grant?.values ?? {};
  /* `a|b` requires either field: a pasted token or the one OAuth issued. */
  const missing = native ? [] : action.requires.filter((field) => !field.split("|").some((name) => credentials[name]));
  if (missing.length > 0) {
    // One field a person types is replaced where the failure shows; anything else comes from connecting again.
    const typed = (getAppConnectorProvider(providerId)!.credentials ?? []).find((field) =>
      field.id === missing[0] && !field.generated && !field.managed);
    throw new ConnectorRemedy(403, `save ${missing.join(", ")} in Apps → ${getAppConnectorProvider(providerId)!.name} → Credentials`,
      missing.length === 1 && typed ? { kind: "credential", field: typed.id } : { kind: "reconnect" });
  }
  const instanceId = input.senderKind === "agent" ? input.senderId : undefined;
  const caller = { userId: input.actorUserId,
    ...(instanceId ? { agent: () => agentRegistrationOf(input.env, { ownerUserId: input.actorUserId, instanceId }) } : {}) };
  const saveCredentials = grant ? credentialRenewal(input.env, spaceId, providerId, grant.version) : undefined;
  const usage = upstreamMeter(input.env, { spaceId, connector: providerId, action: actionId });
  const mailSnapshot = providerId === "gmail" && ["send_draft", "send", "reply"].includes(actionId)
    && input.env.ATTACHMENT_BUCKET && input.env.HUB_URL
    ? mailSnapshotLinks(input.env.ATTACHMENT_BUCKET, input.env.HUB_URL, Date.now, {
      leases: connectorMailSnapshotLeaseRepository(input.env),
      commandId: billingKey,
    }) : undefined;
  const mailAttachments = providerId === "gmail" ? commandMailAttachments(actionId, input) : undefined;
  const files = providerId === "googleplay" && ["api_plan", "api_write"].includes(actionId) ? commandFiles(input) : undefined;
  const egress = providerEgress(input.env, providerId);
  const googlePlayStorageScope = providerId === "googleplay" && actionId === "store_reports" && googlePlayStorageScopeEnabled(input.env);
  const gcpWebhookIngressUrl = providerId === "gcp" && actionId === "create_notification_channel"
    ? () => {
      const origin = input.env.HUB_URL?.trim();
      if (!origin || !credentials.ingressKey || !credentials.webhookSecret) {
        throw new ConnectorRemedy(409, "Google Cloud Monitoring ingress is not configured; generate the Monitoring webhook token in Apps → Google Cloud first");
      }
      const url = new URL(connectorIngressUrl(origin, "gcp", spaceId, credentials.ingressKey));
      url.searchParams.set("auth_token", credentials.webhookSecret);
      return url.toString();
    }
    : undefined;
  return { credentials, ...(googlePlayStorageScope ? { googlePlayStorageScope: true } : {}), ...(gcpWebhookIngressUrl ? { gcpWebhookIngressUrl } : {}), ...(egress ? { egress } : {}), caller, authorizeWrite, usage, ...(appReviewSetup ? {appReviewSetup}:{}), ...(appleCommerce ? {appleCommerce}:{}), ...(mailSnapshot ? { mailSnapshot } : {}), ...(mailAttachments ? { mailAttachments } : {}), ...(files ? { commandFiles: files } : {}), ...(saveCredentials ? { saveCredentials } : {}), ...(teams ? { teams } : {}), ...(googleChat ? { googleChat } : {}),
    ...(discord ? { discord } : {}), ...(feishu ? { feishu } : {}), ...(telegram ? { telegram } : {}),
    ...(wecom ? { wecom } : {}), ...(dingtalk ? { dingtalk } : {}), ...(x ? { x } : {}), ...(xMedia ? { xMedia } : {}), ...(stripe ? { stripe } : {}) };
}
