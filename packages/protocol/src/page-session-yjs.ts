import {
  parseUnifiedBlockDiffFrame,
  type BlockPlacementChangedDiffFrame,
  type BlockUpdatedDiffFrame,
} from "./blocks.js";
import { WIRE_CONTRACTS } from "./wire-contracts.js";

/** Subprotocol prefix shared by Hub `PageSessionDO` and Web `PageLiveSession`. */
export const PAGE_SESSION_SUBPROTOCOL_PREFIX = WIRE_CONTRACTS.pageSession.subprotocolPrefix;

export const PAGE_MESSAGE_SYNC = 0;
export const PAGE_MESSAGE_AWARENESS = 1;
/** Server -> client JSON notices: session handshake, committed revisions, errors, cross-container diffs. */
export const PAGE_MESSAGE_NOTICE = 2;
/** WebSocket close code when the server rebuilt a fresh Y.Doc lineage and clients must remount a fresh Y.Doc. */
export const PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE = WIRE_CONTRACTS.pageSession.lineageResetCloseCode;
/** Internal Y.Map key storing server-managed metadata inside a Page Y.Doc. */
export const PAGE_SESSION_META_MAP = "__xmatrix_meta";

export interface PagePresenceState {
  /** Who: a person by their account, so others draw their own face; an Agent by the conversation it works from. */
  user?: {
    name: string;
    color: string;
    kind?: "user" | "agent";
    id?: string;
    harness?: string | null;
    conversationId?: string | null;
  };
  /** A person views or edits; an Agent co-writing live watches, thinks, writes or waits for someone. */
  activity?: "viewing" | "editing" | "watching" | "thinking" | "writing" | "waiting";
  block?: string;
  /** An Agent co-writing live: its note to the people on the page, while it lasts. */
  say?: string;
  /** Ten minutes in a hidden tab. */
  idle?: boolean;
  /** An Agent co-writing live: its last change can still be taken back. */
  undo?: boolean;
  /** An Agent co-writing live: when it began what it is doing now (ms). */
  since?: number;
  /** Server wall-clock timestamp (ms) when the Agent's awareness was last updated. */
  updatedAt?: number;
  /** Recent Agent writes with their timestamps (ms), used for ink highlights and freshness. */
  wrote?: ReadonlyArray<{ from?: unknown; to?: unknown; at?: number }>;
  /** An Agent co-writing live: its last answer went quiet and was given up. */
  stalled?: boolean;
}

export type PageSessionNotice =
  | { type: "session"; headRevision: number | null; canEdit: boolean; docEpoch?: string }
  | { type: "session-reset"; reason?: string; docEpoch?: string }
  | { type: "committed"; revision: number; headRevision: number; author?: string }
  | { type: "suggestion"; revision: number; author: string }
  | { type: "access"; canEdit?: boolean; canRead?: boolean }
  | { type: "error"; code: string }
  | { type: "block_updated"; frame: BlockUpdatedDiffFrame }
  | { type: "block_placement_changed"; frame: BlockPlacementChangedDiffFrame }
  /** The session's document has arrived; the editor shows the live page from here on. */
  | { type: "synced" }
  /** This person changed the document; it reaches the session over the socket, or on reconnect. */
  | { type: "local-edit" }
  /**
   * The page this session's document started was made, on this person's first write. When `seeded`,
   * the page's session holds this same document, and this one goes on as its live session.
   */
  | { type: "made"; pageId: string; seeded: boolean };

function isFiniteInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

/** Validates and parses a wire JSON `PAGE_MESSAGE_NOTICE` payload from Hub. */
export function parsePageSessionNotice(raw: string): PageSessionNotice | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  switch (record.type) {
    case "session":
      if ((record.headRevision !== null && !isFiniteInt(record.headRevision)) || typeof record.canEdit !== "boolean") {
        return null;
      }
      return {
        type: "session",
        headRevision: record.headRevision,
        canEdit: record.canEdit,
        ...(typeof record.docEpoch === "string" && record.docEpoch.length > 0 ? { docEpoch: record.docEpoch } : {}),
      };
    case "session-reset":
      return {
        type: "session-reset",
        ...(typeof record.reason === "string" && record.reason.length > 0 ? { reason: record.reason } : {}),
        ...(typeof record.docEpoch === "string" && record.docEpoch.length > 0 ? { docEpoch: record.docEpoch } : {}),
      };
    case "committed":
      if (!isFiniteInt(record.revision) || !isFiniteInt(record.headRevision)) return null;
      return {
        type: "committed",
        revision: record.revision,
        headRevision: record.headRevision,
        ...(typeof record.author === "string" ? { author: record.author } : {}),
      };
    case "suggestion":
      if (!isFiniteInt(record.revision) || typeof record.author !== "string") return null;
      return { type: "suggestion", revision: record.revision, author: record.author };
    case "access":
      return {
        type: "access",
        ...(typeof record.canEdit === "boolean" ? { canEdit: record.canEdit } : {}),
        ...(typeof record.canRead === "boolean" ? { canRead: record.canRead } : {}),
      };
    case "error":
      if (typeof record.code !== "string" || !record.code) return null;
      return { type: "error", code: record.code };
    case "block_updated": {
      const frame = parseUnifiedBlockDiffFrame(record.frame);
      return frame?.type === "block_updated" ? { type: "block_updated", frame } : null;
    }
    case "block_placement_changed": {
      const frame = parseUnifiedBlockDiffFrame(record.frame);
      return frame?.type === "block_placement_changed" ? { type: "block_placement_changed", frame } : null;
    }
    default:
      return null;
  }
}
