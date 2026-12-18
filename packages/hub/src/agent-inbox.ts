import { PostgresAgentInboxRepository, type AuthorityDatabase, type DatabasePlacementContext } from "@xmatrix/db";
import { extractAgentInboxWakeSpec, plainRecord } from "@xmatrix/protocol";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import type { Env } from "./types";

export interface MirrorAgentInboxWakeDependencies {
  database?: AuthorityDatabase;
  enqueue?: (input: Parameters<PostgresAgentInboxRepository["enqueue"]>[0]) => Promise<{ inserted: boolean }>;
}

/**
 * Persists Agent-only runtime coordination wakes into `data.agent_inbox` at the
 * single Hub append boundary so runtime inbox state lives in its own table
 * independent of Document Blocks.
 */
export async function mirrorAgentInboxWake(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly command: Record<string, unknown>;
    readonly placement?: DatabasePlacementContext;
  },
  dependencies: MirrorAgentInboxWakeDependencies = {},
): Promise<boolean> {
  const residual = plainRecord(input.command.residual);
  const appMetadata = plainRecord(residual?.appMetadata);
  const replyToMessageId = typeof residual?.replyToMessageId === "string"
    ? residual.replyToMessageId
    : typeof input.command.replyToMessageId === "string"
      ? input.command.replyToMessageId
      : null;
  const spec = extractAgentInboxWakeSpec({ metadata: appMetadata, replyToMessageId });
  if (!spec) return false;
  const inboxId = typeof input.command.messageId === "string" && input.command.messageId.trim()
    ? input.command.messageId.trim().slice(0, 300)
    : "";
  if (!inboxId) return false;
  const body = typeof input.command.body === "string" ? input.command.body : "";
  const requestId = `agent-inbox:${inboxId}`.slice(0, 200);
  const enqueue = dependencies.enqueue ?? ((entry) => {
    const database = dependencies.database ?? createPostgresAuthorityDatabase(env, {
      applicationName: "xmatrix-agent-inbox",
      statementTimeoutMs: 2_000,
      transactionTimeoutMs: 4_000,
      lockTimeoutMs: 1_000,
    });
    return new PostgresAgentInboxRepository(database).enqueue(entry);
  });
  await enqueue({
    requestId,
    spaceId: input.spaceId,
    channelId: input.channelId,
    inboxId,
    targetInstanceId: spec.targetInstanceId,
    wakeKind: spec.wakeKind,
    sourceBlockId: spec.sourceBlockId,
    body,
    payload: appMetadata ?? {},
    ...(input.placement ? { placement: input.placement } : {}),
  });
  return true;
}
