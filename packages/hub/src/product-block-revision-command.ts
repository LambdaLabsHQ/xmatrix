import { MessageAuthorityError, type BlockRevisionRecord } from "@xmatrix/db";
import type { BlockRevisionCommand } from "@xmatrix/protocol";
import { mayBlockRevisionsBeEnabled } from "./block-revision-flag";
import { channelBlockHistory, channelBlockUndo } from "./channel-messages";
import { recordCommandResult } from "./command-result";
import type { AuthorityPrincipal } from "./product-message-command";
import type { Env } from "./types";

export interface BlockRevisionCommandInput {
  env: Env;
  channelId: string;
  messageId: string;
  actorUserId: string;
  senderKind: "user" | "agent" | "system";
  senderId: string;
  senderInstanceId?: string;
  command: BlockRevisionCommand;
}

export interface BlockRevisionCommandDependencies {
  history?: typeof channelBlockHistory;
  undo?: typeof channelBlockUndo;
  recordResult?: typeof recordCommandResult;
}

const REDACTED_REVISION_KINDS = new Set<string>(["recall", "delete", "purge"]);

function commandPrincipal(input: BlockRevisionCommandInput): AuthorityPrincipal {
  if (input.senderKind === "agent") {
    return {
      kind: "agent",
      id: input.senderInstanceId ?? input.senderId,
    };
  }
  return { kind: "user", id: input.actorUserId };
}

function shortSnippet(body: string | null | undefined): string {
  if (body === null || body === undefined) return "(redacted)";
  const flat = body.replace(/\s+/gu, " ").trim();
  if (!flat) return "(empty)";
  return flat.length > 72 ? `${flat.slice(0, 71)}…` : flat;
}

function formatRevisionLine(rev: BlockRevisionRecord, omitBody: boolean): string {
  const actor = rev.authors[0] ? `${rev.authors[0].kind}:${rev.authors[0].id}` : "unknown";
  const base = rev.basedOnRevision !== null ? ` <- v${rev.basedOnRevision}` : "";
  const header = `v${rev.revision} [${rev.kind}${base}] ${rev.updatedAt} (${actor})`;
  return omitBody ? header : `${header}: ${shortSnippet(rev.body)}`;
}

function formatHistoryReceipt(result: Awaited<ReturnType<typeof channelBlockHistory>>): {
  text: string;
  code: string;
} {
  if (result.revisions.length === 0) {
    return {
      code: "block_history_empty",
      text: `Block ${result.blockId} (v${result.currentVersion}): no edit revisions recorded yet.`,
    };
  }
  // Because command receipts are visible to every reader in the Channel, never
  // expose body text for currently recalled blocks or for any recall/delete/purge
  // revision and all revisions that preceded it.
  const hideAllBodies = result.recalledAt !== null;
  let maxRedactedRevision = -1;
  for (const rev of result.revisions) {
    if (REDACTED_REVISION_KINDS.has(rev.kind) && rev.revision > maxRedactedRevision) {
      maxRedactedRevision = rev.revision;
    }
  }
  const lines = result.revisions.map((rev) =>
    formatRevisionLine(rev, hideAllBodies || rev.revision <= maxRedactedRevision),
  );
  return {
    code: "block_history",
    text: `History for ${result.blockId} (current v${result.currentVersion}, showing ${result.revisions.length}):\n${lines.join("\n")}`,
  };
}

function formatCommandError(error: unknown, blockId: string): { text: string; code: string } {
  if (error instanceof MessageAuthorityError) {
    switch (error.code) {
      case "block_revisions_disabled":
        return {
          code: "block_revisions_disabled",
          text: "Block revision history is disabled for this Space.",
        };
      case "block_undo_conflict":
        return {
          code: "block_undo_conflict",
          text: `Undo conflict on ${blockId}: another edit landed concurrently. Run @x:history ${blockId} and retry.`,
        };
      case "block_undo_unavailable":
      case "block_revision_unrestorable":
        return { code: error.code, text: error.message };
      case "forbidden":
        return {
          code: "forbidden",
          text: `Permission denied on ${blockId}: ${error.message}.`,
        };
      case "message_not_found":
      case "channel_not_found":
        return {
          code: "block_not_found",
          text: `Block ${blockId} was not found in this Channel.`,
        };
      default:
        return { code: error.code, text: error.message };
    }
  }
  return {
    code: "block_revision_command_failed",
    text: `Could not complete block revision command for ${blockId}.`,
  };
}

/**
 * Execute a visible REPL block revision command (`@x:history` / `@x:undo` or
 * `/history` / `/undo`) and attach its receipt directly to the command block
 * via `recordCommandResult` (shared across CLI and Web with zero hidden buttons).
 */
export async function dispatchProductBlockRevisionCommand(
  input: BlockRevisionCommandInput,
  dependencies: BlockRevisionCommandDependencies = {},
): Promise<{ code: string; text: string }> {
  const record = dependencies.recordResult ?? recordCommandResult;
  const writeReceipt = async (note: { code: string; text: string }) => {
    await record(input.env, {
      channelId: input.channelId,
      messageId: input.messageId,
      key: `block-${input.command.kind}`,
      entry: { note },
    });
    return note;
  };

  if (input.senderKind === "system") {
    return writeReceipt({
      code: "block_revision_command_ignored",
      text: "System messages cannot execute block revision commands.",
    });
  }

  if (!mayBlockRevisionsBeEnabled(input.env)) {
    return writeReceipt({
      code: "block_revisions_disabled",
      text: "Block revision history is disabled in this environment.",
    });
  }

  const principal = commandPrincipal(input);
  try {
    if (input.command.kind === "history") {
      const result = await (dependencies.history ?? channelBlockHistory)(input.env, {
        channelId: input.channelId,
        blockId: input.command.blockId,
        principal,
        ...(input.command.limit !== undefined ? { limit: input.command.limit } : {}),
      });
      return await writeReceipt(formatHistoryReceipt(result));
    }

    const result = await (dependencies.undo ?? channelBlockUndo)(input.env, input.channelId, {
      commandId: `block-undo:${input.messageId}`.slice(0, 200),
      channelId: input.channelId,
      blockId: input.command.blockId,
      principal,
      ...(input.command.expectedVersion !== undefined
        ? { expectedEntityVersion: input.command.expectedVersion }
        : {}),
    });
    const restoredFrom = Number(result.restoredFromRevision ?? 0);
    const nextVersion = Number(result.entityVersion ?? 0);
    return await writeReceipt({
      code: "block_undo_restored",
      text: `Restored ${input.command.blockId} from v${restoredFrom} (now v${nextVersion}).`,
    });
  } catch (error) {
    return await writeReceipt(formatCommandError(error, input.command.blockId));
  }
}
