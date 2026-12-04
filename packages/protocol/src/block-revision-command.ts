import { matchInteractionGrammar } from "./message-interaction-grammar.js";
import { isOperationalMentionStart, nonOperationalMentionRanges } from "./operational-mention-context.js";

/**
 * Visible REPL block-revision commands shared by CLI and Web (Phase 2).
 * Backed by `block.history.v1` and `block.undo.v1` in `message-interaction-grammar.json`.
 *
 * Supported forms (whole-message control commands, ignored inside code/quotes):
 *   - `@x:history <blockId> [limit:<N>]` / `@xmatrix:history <blockId> [limit:<N>]` / `/history <blockId> [limit:<N>]`
 *   - `@x:undo <blockId> [v<N>|version:<N>]` / `@xmatrix:undo <blockId> [v<N>|version:<N>]` / `/undo <blockId> [v<N>|version:<N>]`
 */
export type BlockRevisionCommand =
  | { kind: "history"; blockId: string; limit?: number }
  | { kind: "undo"; blockId: string; expectedVersion?: number };

const LIMIT_TOKEN_RE = /^(?:limit:)?(\d{1,3})$/iu;
const VERSION_TOKEN_RE = /^(?:v|version:)(\d{1,12})$/iu;
const MAX_HISTORY_LIMIT = 50;

/**
 * Parse a visible REPL `@x:history` / `@x:undo` (or `/history` / `/undo`)
 * block-revision command. Returns `undefined` for ordinary prose or commands
 * inside code fences / quotes.
 */
export function parseBlockRevisionCommand(body: string): BlockRevisionCommand | undefined {
  if (!body || body.length > 2048) return undefined;

  const history = matchInteractionGrammar("block.history.v1", body)[0];
  if (history && isOperationalMentionStart(history.start, nonOperationalMentionRanges(body))) {
    const blockId = history.arguments.blockId?.trim();
    if (!blockId || blockId.length > 300) return undefined;
    const rawLimit = history.arguments.limit;
    if (rawLimit !== undefined) {
      const limitMatch = LIMIT_TOKEN_RE.exec(rawLimit);
      if (!limitMatch) return undefined;
      const parsed = Number(limitMatch[1]);
      if (!Number.isSafeInteger(parsed) || parsed < 1) return undefined;
      return { kind: "history", blockId, limit: Math.min(parsed, MAX_HISTORY_LIMIT) };
    }
    return { kind: "history", blockId };
  }

  const undo = matchInteractionGrammar("block.undo.v1", body)[0];
  if (undo && isOperationalMentionStart(undo.start, nonOperationalMentionRanges(body))) {
    const blockId = undo.arguments.blockId?.trim();
    if (!blockId || blockId.length > 300) return undefined;
    const rawVersion = undo.arguments.version;
    if (rawVersion !== undefined) {
      const versionMatch = VERSION_TOKEN_RE.exec(rawVersion);
      if (!versionMatch) return undefined;
      const parsed = Number(versionMatch[1]);
      if (!Number.isSafeInteger(parsed) || parsed < 1) return undefined;
      return { kind: "undo", blockId, expectedVersion: parsed };
    }
    return { kind: "undo", blockId };
  }

  return undefined;
}
