import { isOperationalMentionStart, nonOperationalMentionRanges } from "./operational-mention-context.js";

/**
 * Visible REPL block-revision commands shared by CLI and Web (Phase 2).
 *
 * Supported forms (whole-message control commands, ignored inside code/quotes):
 *   - `@x:history <blockId> [limit:<N>]` / `@xmatrix:history <blockId> [limit:<N>]` / `/history <blockId> [limit:<N>]`
 *   - `@x:undo <blockId> [v<N>|version:<N>]` / `@xmatrix:undo <blockId> [v<N>|version:<N>]` / `/undo <blockId> [v<N>|version:<N>]`
 */
export type BlockRevisionCommand =
  | { kind: "history"; blockId: string; limit?: number }
  | { kind: "undo"; blockId: string; expectedVersion?: number };

const HISTORY_PATTERN =
  /^\s*(?:[@＠](?:x|xmatrix):history|\/history)\s+([^\s]{1,300})(?:\s+(?:limit:)?(\d{1,3}))?\s*$/iu;

const UNDO_PATTERN =
  /^\s*(?:[@＠](?:x|xmatrix):undo|\/undo)\s+([^\s]{1,300})(?:\s+(?:v|version:)(\d{1,12}))?\s*$/iu;

const MAX_HISTORY_LIMIT = 50;

function firstNonWhitespaceOffset(body: string): number {
  const match = /\S/u.exec(body);
  return match ? match.index : -1;
}

/**
 * Parse a visible REPL `@x:history` / `@x:undo` (or `/history` / `/undo`)
 * block-revision command. Returns `undefined` for ordinary prose or commands
 * inside code fences / quotes.
 */
export function parseBlockRevisionCommand(body: string): BlockRevisionCommand | undefined {
  if (!body || body.length > 2048) return undefined;
  const start = firstNonWhitespaceOffset(body);
  if (start < 0) return undefined;
  if (!isOperationalMentionStart(start, nonOperationalMentionRanges(body))) return undefined;

  const history = HISTORY_PATTERN.exec(body);
  if (history) {
    const blockId = history[1]!.trim();
    if (!blockId) return undefined;
    if (history[2] !== undefined) {
      const parsed = Number(history[2]);
      if (!Number.isSafeInteger(parsed) || parsed < 1) return undefined;
      return { kind: "history", blockId, limit: Math.min(parsed, MAX_HISTORY_LIMIT) };
    }
    return { kind: "history", blockId };
  }

  const undo = UNDO_PATTERN.exec(body);
  if (undo) {
    const blockId = undo[1]!.trim();
    if (!blockId) return undefined;
    if (undo[2] !== undefined) {
      const parsed = Number(undo[2]);
      if (!Number.isSafeInteger(parsed) || parsed < 1) return undefined;
      return { kind: "undo", blockId, expectedVersion: parsed };
    }
    return { kind: "undo", blockId };
  }

  return undefined;
}
