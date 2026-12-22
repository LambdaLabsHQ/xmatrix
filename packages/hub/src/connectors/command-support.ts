import { issueAgentInstruction } from "../agent-inbox";
import { ControlError } from "@xmatrix/db";
import {
  appResultRetentionNotice, CONNECTOR_RECEIPT_FIXES_KEY, connectorReceiptBody,
  connectorReceiptMessageId, plainRecord, PRIVATE_CONNECTOR_RESULT, utf8ByteLength,
  type AppConnectorProviderManifest, type AppConnectorRemedy, type ConnectorReceiptEntry, type ConnectorResultVisibility,
} from "@xmatrix/protocol";
import { recordCommandResult } from "../command-result";
import { dispatchProductMessageAppend } from "../product-message-append";
import { appCommand, appRepository, CONNECTED_APPS_NEED_MEMBER, usableAppConnections } from "../apps";
import { getChannel } from "../space-reads";
import type { ConnectorCommandInput } from "./provider";
import { callingAgentOf } from "./agent-caller";

export const record = (value: unknown): Record<string, unknown> => plainRecord(value) ?? {};

async function failure(operation: string, response: Response): Promise<Error> {
  const payload = record(await response.json().catch(() => ({})));
  const detail = typeof payload.error === "string" && payload.error.trim() ? `: ${payload.error.trim()}` : "";
  const message = `${operation} failed (${response.status})${detail}`;
  return typeof payload.code === "string" && typeof payload.retryable === "boolean"
    ? new ControlError(payload.code, response.status, message, payload.retryable)
    : new Error(message);
}

export interface CommandScope { principal: { kind: "user"; id: string }; spaceId: string; connectionId: string }
export interface CommandOutcome { status: "completed" | "failed" | "blocked"; summary: string; remedy?: AppConnectorRemedy }
export interface ExecutionOutcome { status: CommandOutcome["status"]; summary: string; receipt: string; entry: ConnectorReceiptEntry }

export async function commandScope(
  manifest: AppConnectorProviderManifest,
  input: ConnectorCommandInput,
  checkAppConnection?: (env: ConnectorCommandInput["env"], check: { spaceId: string; providerId: string; userId: string; commandId: string }) =>
    Promise<Record<string, unknown>>,
): Promise<CommandScope | string> {
  const principal = { kind: "user" as const, id: input.actorUserId };
  const { channel } = await getChannel(input.env, { channelId: input.channelId, principal, includeQuota: false });
  const spaceId = record(channel).spaceId;
  if (typeof spaceId !== "string" || !spaceId) throw new Error(`${manifest.name} connector Channel has no Space`);
  const listed = await usableAppConnections(input.env, { spaceId, channelId: input.channelId, actorUserId: input.actorUserId });
  if (!listed) return CONNECTED_APPS_NEED_MEMBER;
  const connection = listed.map(record).find(c => c.providerId === manifest.id);
  if (!connection && manifest.builtIn) {
    const connectionId = await appRepository(input.env).ensureSpaceConnection({
      requestId: crypto.randomUUID(), spaceId, channelId: input.channelId, actorUserId: input.actorUserId,
    });
    return { principal, spaceId, connectionId };
  }
  if (!connection || connection.status !== "configured" || typeof connection.id !== "string") {
    if (connection?.status === "disconnected") return `${manifest.name} is disconnected in this Space; reconnect it in Apps → ${manifest.name}`;
    if (connection?.status === "error" && typeof connection.id === "string") {
      const checked = await checkAppConnection?.(input.env, {
        spaceId, providerId: manifest.id, userId: input.actorUserId, commandId: `connector-command-check:${crypto.randomUUID()}`,
      }).catch(() => undefined);
      if (checked?.ok === true) return { principal, spaceId, connectionId: connection.id };
      const reason = checked && typeof checked.message === "string" ? `: ${checked.message}` : "";
      return `${manifest.name} needs attention in this Space${reason}; check it in Apps → ${manifest.name}`;
    }
    return `connect ${manifest.name} to this Space first`;
  }
  return { principal, spaceId, connectionId: connection.id };
}

function executionExcerpt(value: string, maximum: number): string {
  let excerpt = "", bytes = 0;
  for (const ch of value.trim()) {
    const size = utf8ByteLength(ch);
    if (bytes + size > maximum) break;
    excerpt += ch;
    bytes += size;
  }
  return excerpt.trimEnd();
}

export const commandResult = (name: string, actionId: string, outcome: CommandOutcome): string =>
  `${name} ${actionId}: ${outcome.status}; ${outcome.summary}${/[.!?。`]$/u.test(outcome.summary.trimEnd()) ? "" : "."}`;

export async function withExecutionOutcome(
  manifest: AppConnectorProviderManifest, input: ConnectorCommandInput, scope: CommandScope,
  action: { id: string; label: string; key: string; retry?: ConnectorResultVisibility },
  run: () => Promise<CommandOutcome>,
): Promise<ExecutionOutcome> {
  const trimmed = typeof input.body === "string" ? input.body.trim() : "";
  const retryCommand = action.retry && trimmed && utf8ByteLength(trimmed) <= 4_000 ? trimmed : undefined;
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
      : { reason: executionExcerpt(outcome.summary, 500),
        ...(outcome.remedy ? { remedy: outcome.remedy.kind === "reconnect" ? "reconnect" : `credential:${outcome.remedy.field}` } : {}) }),
    principal: scope.principal,
  });
  if (outcome.status !== "completed" && outcome.remedy) {
    input.fixes?.push({ providerId: manifest.id, actionId: action.id, executionId, remedy: outcome.remedy });
  }
  const receipt = commandResult(manifest.name, action.id, outcome), isPrivate = outcome.summary === PRIVATE_CONNECTOR_RESULT;
  return {
    status: outcome.status, summary: outcome.summary, receipt,
    entry: { subject: action.label || `${manifest.name} ${action.id}`, status: outcome.status, detail: isPrivate ? "" : outcome.summary, private: isPrivate },
  };
}

export const withExecution = async (...args: Parameters<typeof withExecutionOutcome>): Promise<string> =>
  (await withExecutionOutcome(...args)).receipt;

export async function publishCommandStatus(
  manifest: AppConnectorProviderManifest, input: ConnectorCommandInput, lines: readonly string[],
  options: { resumeRequester?: boolean; privateResultOwnerUserId?: string; entries?: readonly ConnectorReceiptEntry[] } = {},
): Promise<void> {
  if (!lines.length) return;
  const retention = appResultRetentionNotice(manifest.id), receiptId = connectorReceiptMessageId(input.messageId, manifest.id);
  const body = connectorReceiptBody(retention ? [...lines.slice(0, -1), `${lines[lines.length - 1]}\n${retention}`] : lines);
  const ownerMessageId = input.commandMessageId === null ? undefined : (input.commandMessageId ?? input.messageId);
  const sharedMeta = {
    xmatrixProvenance: "system_fact",
    ...(input.fixes?.length ? { [CONNECTOR_RECEIPT_FIXES_KEY]: input.fixes } : {}),
    ...(options.privateResultOwnerUserId ? { xmatrixPrivateConnectorResultOwner: options.privateResultOwnerUserId } : {}),
  };
  if (ownerMessageId) {
    await recordCommandResult(input.env, {
      channelId: input.channelId, messageId: ownerMessageId, key: `connector:${receiptId}`.slice(0, 120),
      entry: {
        connectorReceipt: {
          id: receiptId, appId: manifest.id, appName: manifest.name, body,
          ...(options.entries?.length ? { entries: [...options.entries] } : {}),
          ...(options.privateResultOwnerUserId ? { privateOwnerUserId: options.privateResultOwnerUserId } : {}),
          ...(input.fixes?.length ? { fixes: input.fixes } : {}),
        },
      },
    });
    if (options.resumeRequester !== false && input.senderKind === "agent" && input.senderId) {
      await issueAgentInstruction(input.env, {
        channelId: input.channelId, actorUserId: input.actorUserId, key: receiptId, body,
        ownerUserId: options.privateResultOwnerUserId, sourceBlockId: ownerMessageId,
        metadata: {
          ...sharedMeta,
          xmatrixConnectorReceiptWake: { version: 1, commandMessageId: ownerMessageId, receiptId, appId: manifest.id, appName: manifest.name },
          xmatrixConnectorRequesterInstanceId: input.senderId,
        },
      });
    }
    return;
  }
  const response = await dispatchProductMessageAppend(input.env, input.channelId, {
    commandId: `product:${manifest.id}-status:${input.messageId}`.slice(0, 200),
    messageId: receiptId, channelId: input.channelId, body,
    ...(manifest.id === "x" ? { messageKind: "xmatrix.system.x_receipt" } : {}),
    principal: { kind: "user", id: input.actorUserId }, appAuthorId: manifest.id,
    residual: { appMetadata: sharedMeta },
  });
  if (!response.ok) throw await failure(`${manifest.name} connector status`, response);
}
