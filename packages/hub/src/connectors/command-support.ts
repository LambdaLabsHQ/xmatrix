import { issueAgentInstruction } from "../agent-inbox";
import { ControlError } from "@xmatrix/db";
import { appResultRetentionNotice, CONNECTOR_RECEIPT_FIXES_KEY, connectorReceiptBody, connectorReceiptMessageId, plainRecord, PRIVATE_CONNECTOR_RESULT, utf8ByteLength } from "@xmatrix/protocol";
import { recordCommandResult } from "../command-result";
import type { AppConnectorProviderManifest, AppConnectorRemedy, ConnectorReceiptEntry, ConnectorResultVisibility } from "@xmatrix/protocol";
import { dispatchProductMessageAppend } from "../product-message-append";
import { appCommand, appRepository, CONNECTED_APPS_NEED_MEMBER, usableAppConnections } from "../apps";
import { getChannel } from "../space-reads";
import type { ConnectorCommandInput } from "./provider";
import { callingAgentOf } from "./agent-caller";

/* What every connector command needs around its own work: the Channel's
   Space connection, an execution record, and one receipt per message. */

export function record(value: unknown): Record<string, unknown> {
  return plainRecord(value) ?? {};
}

/** A refused Hub write keeps the Hub's own error contract: a lock timeout or
 * outage the message authority answered as a retryable 503 stays one for the
 * caller, instead of becoming an unexplained 500 it reports a second time. */
async function failure(operation: string, response: Response): Promise<Error> {
  const payload = record(await response.json().catch(() => ({})));
  const detail = typeof payload.error === "string" && payload.error.trim() ? `: ${payload.error.trim()}` : "";
  const message = `${operation} failed (${response.status})${detail}`;
  return typeof payload.code === "string" && typeof payload.retryable === "boolean"
    ? new ControlError(payload.code, response.status, message, payload.retryable)
    : new Error(message);
}

export interface CommandScope {
  principal: { kind: "user"; id: string };
  spaceId: string;
  connectionId: string;
}

async function channelSpace(manifest: AppConnectorProviderManifest, env: ConnectorCommandInput["env"],
  channelId: string, principal: { kind: "user"; id: string }): Promise<string> {
  const { channel } = await getChannel(env, { channelId, principal, includeQuota: false });
  const spaceId = record(channel).spaceId;
  if (typeof spaceId !== "string" || !spaceId) throw new Error(`${manifest.name} connector Channel has no Space`);
  return spaceId;
}

/** The Channel's Space and configured connection, or why the command is blocked. */
export async function commandScope(manifest: AppConnectorProviderManifest, input: ConnectorCommandInput,
  /** Asks the provider again and records the answer, as Check again in Apps does; refused unless the actor is a Space admin. */
  checkAppConnection?: (env: ConnectorCommandInput["env"], check: { spaceId: string; providerId: string; userId: string; commandId: string }) =>
    Promise<Record<string, unknown>>): Promise<CommandScope | string> {
  const principal = { kind: "user" as const, id: input.actorUserId };
  const spaceId = await channelSpace(manifest, input.env, input.channelId, principal);
  const listed = await usableAppConnections(input.env, { spaceId, channelId: input.channelId, actorUserId: input.actorUserId });
  if (!listed) return CONNECTED_APPS_NEED_MEMBER;
  const connection = listed.map(record).find((candidate) => candidate.providerId === manifest.id);
  if (!connection && manifest.builtIn) {
    const connectionId = await appRepository(input.env).ensureSpaceConnection({
      requestId: crypto.randomUUID(), spaceId, channelId: input.channelId, actorUserId: input.actorUserId,
    });
    return { principal, spaceId, connectionId };
  }
  if (!connection || connection.status !== "configured" || typeof connection.id !== "string") {
    if (connection?.status === "disconnected") return `${manifest.name} is disconnected in this Space; reconnect it in Apps → ${manifest.name}`;
    if (connection?.status === "error" && typeof connection.id === "string") {
      // The recorded failure may be over (an API enabled, a key restored). The command is the moment to find
      // out: a Space admin's command checks again, as Check again in Apps does, and goes on when it passes.
      const checked = await checkAppConnection?.(input.env, { spaceId, providerId: manifest.id, userId: input.actorUserId,
        commandId: `connector-command-check:${crypto.randomUUID()}` }).catch(() => undefined);
      if (checked?.ok === true) return { principal, spaceId, connectionId: connection.id };
      const reason = checked && typeof checked.message === "string" ? `: ${checked.message}` : "";
      return `${manifest.name} needs attention in this Space${reason}; check it in Apps → ${manifest.name}`;
    }
    return `connect ${manifest.name} to this Space first`;
  }
  return { principal, spaceId, connectionId: connection.id };
}

/** App authority fields are bounded in UTF-8 bytes, not JavaScript characters. */
function executionExcerpt(value: string, maximum: number): string {
  let excerpt = "", bytes = 0;
  for (const character of value.trim()) {
    const size = utf8ByteLength(character);
    if (bytes + size > maximum) break;
    excerpt += character;
    bytes += size;
  }
  return excerpt.trimEnd();
}

/** How a command ended; a fixable failure names its fix. */
export interface CommandOutcome {
  status: "completed" | "failed" | "blocked";
  summary: string;
  remedy?: AppConnectorRemedy;
}

/** A remedy as its execution stores it: `reconnect` or `credential:<field>`. */
function remedyCode(remedy: AppConnectorRemedy): string {
  return remedy.kind === "reconnect" ? "reconnect" : `credential:${remedy.field}`;
}

/** The Channel's receipt for one command: the action, its outcome and what it returned. */
export function commandResult(name: string, actionId: string, outcome: CommandOutcome): string {
  return `${name} ${actionId}: ${outcome.status}; ${outcome.summary}${/[.!?。`]$/u.test(outcome.summary.trimEnd()) ? "" : "."}`;
}

/** Structured execution result so callers never reverse-parse Markdown receipts. */
export interface ExecutionOutcome {
  status: CommandOutcome["status"];
  summary: string;
  receipt: string;
  entry: ConnectorReceiptEntry;
}

/** Records one execution, runs it, and finalizes it with its structured outcome + receipt. */
export async function withExecutionOutcome(
  manifest: AppConnectorProviderManifest,
  input: ConnectorCommandInput,
  scope: CommandScope,
  action: { id: string; label: string; key: string; retry?: ConnectorResultVisibility },
  run: () => Promise<CommandOutcome>,
): Promise<ExecutionOutcome> {
  const retryCommand = action.retry && input.body.trim() && utf8ByteLength(input.body.trim()) <= 4_000 ? input.body.trim() : undefined;
  const executionId = `app-execution:${input.messageId}${action.key}:${manifest.id}:${action.id}`.slice(0, 240);
  const agent = input.senderKind === "agent" && input.senderId
    ? await callingAgentOf(input.env, { ownerUserId: input.actorUserId, instanceId: input.senderId }) : undefined;
  await appCommand(input.env, "record-execution", {
    commandId: `product:${manifest.id}-record:${input.messageId}${action.key}`.slice(0, 200),
    executionId, connectionId: scope.connectionId, channelId: input.channelId, messageId: input.messageId,
    actionId: action.id, actionLabel: action.label.slice(0, 120), requestedByLabel: input.actorUserId,
    ...(retryCommand ? { retryCommand, resultVisibility: action.retry } : {}),
    ...(agent ? { requestedByAgent: agent.name, ...(agent.harness ? { requestedByAgentHarness: agent.harness } : {}) } : {}),
    principal: scope.principal,
  });
  const outcome = await run();
  await appCommand(input.env, "finalize-execution", {
    commandId: `product:${manifest.id}-finalize:${input.messageId}${action.key}`.slice(0, 200),
    executionId, expectedVersion: 1, status: outcome.status,
    ...(outcome.status === "completed"
      ? { resultSummary: executionExcerpt(outcome.summary, 1_000), resultChannelId: input.channelId }
      : { reason: executionExcerpt(outcome.summary, 500), ...(outcome.remedy ? { remedy: remedyCode(outcome.remedy) } : {}) }),
    principal: scope.principal,
  });
  if (outcome.status !== "completed" && outcome.remedy) {
    input.fixes?.push({ providerId: manifest.id, actionId: action.id, executionId, remedy: outcome.remedy });
  }
  const receipt = commandResult(manifest.name, action.id, outcome);
  const isPrivate = outcome.summary === PRIVATE_CONNECTOR_RESULT;
  return {
    status: outcome.status,
    summary: outcome.summary,
    receipt,
    entry: {
      subject: action.label || `${manifest.name} ${action.id}`,
      status: outcome.status,
      detail: isPrivate ? "" : outcome.summary,
      private: isPrivate,
    },
  };
}

/** Records one execution, runs it, and finalizes it with its receipt. A read
 * keeps its command and result visibility so the person can run it again. */
export async function withExecution(...args: Parameters<typeof withExecutionOutcome>): Promise<string> {
  return (await withExecutionOutcome(...args)).receipt;
}

/* Connector receipts belong to the invocation message that asked for them
   (`recordCommandResult`), never taking a separate document row for people.
   When an Agent wrote the invocation in a Channel message and needs async
   continuation (including across reconnect catch-up), Hub also appends an
   Agent-only durable wake in the Agent Inbox aimed strictly
   at the calling Instance. Standalone receipts without a source command message
   (`commandMessageId === null`) keep their fallback row. */
export async function publishCommandStatus(manifest: AppConnectorProviderManifest, input: ConnectorCommandInput,
  lines: readonly string[], options: { resumeRequester?: boolean; privateResultOwnerUserId?: string; entries?: readonly ConnectorReceiptEntry[] } = {}): Promise<void> {
  if (lines.length === 0) return;
  const retention = appResultRetentionNotice(manifest.id);
  const receiptId = connectorReceiptMessageId(input.messageId, manifest.id);
  // The notice continues the last entry, so the receipt keeps one entry per action.
  const body = connectorReceiptBody(retention ? [...lines.slice(0, -1), `${lines[lines.length - 1]}\n${retention}`] : lines);
  const ownerMessageId = input.commandMessageId === null ? undefined : (input.commandMessageId ?? input.messageId);

  if (ownerMessageId) {
    await recordCommandResult(input.env, {
      channelId: input.channelId,
      messageId: ownerMessageId,
      key: `connector:${receiptId}`.slice(0, 120),
      entry: {
        connectorReceipt: {
          id: receiptId,
          appId: manifest.id,
          appName: manifest.name,
          body,
          ...(options.entries?.length ? { entries: [...options.entries] } : {}),
          ...(options.privateResultOwnerUserId ? { privateOwnerUserId: options.privateResultOwnerUserId } : {}),
          ...(input.fixes?.length ? { fixes: input.fixes } : {}),
        },
      },
    });
    const needsAgentWake = options.resumeRequester !== false && input.senderKind === "agent" && Boolean(input.senderId);
    if (!needsAgentWake) return;
    await issueAgentInstruction(input.env, {
      channelId: input.channelId, actorUserId: input.actorUserId, key: receiptId, body,
      ownerUserId: options.privateResultOwnerUserId, sourceBlockId: ownerMessageId,
      metadata: {
        xmatrixProvenance: "system_fact",
        xmatrixConnectorReceiptWake: { version: 1, commandMessageId: ownerMessageId, receiptId, appId: manifest.id, appName: manifest.name },
        xmatrixConnectorRequesterInstanceId: input.senderId,
        ...(input.fixes?.length ? { [CONNECTOR_RECEIPT_FIXES_KEY]: input.fixes } : {}),
        ...(options.privateResultOwnerUserId ? { xmatrixPrivateConnectorResultOwner: options.privateResultOwnerUserId } : {}),
      },
    });
    return;
  }

  const response = await dispatchProductMessageAppend(input.env, input.channelId, {
    commandId: `product:${manifest.id}-status:${input.messageId}`.slice(0, 200),
    messageId: receiptId,
    channelId: input.channelId,
    body,
    // Paid X work is already charged before I/O. Its receipt must remain
    // publishable when that call used the final credit or was refused.
    ...(manifest.id === "x" ? { messageKind: "xmatrix.system.x_receipt" } : {}),
    principal: { kind: "user", id: input.actorUserId },
    appAuthorId: manifest.id,
    residual: { appMetadata: { xmatrixProvenance: "system_fact",
      ...(input.fixes?.length ? { [CONNECTOR_RECEIPT_FIXES_KEY]: input.fixes } : {}),
      ...(options.privateResultOwnerUserId ? { xmatrixPrivateConnectorResultOwner: options.privateResultOwnerUserId } : {}) } },
  });
  if (!response.ok) throw await failure(`${manifest.name} connector status`, response);
}
