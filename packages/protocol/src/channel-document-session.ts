import { PAGE_DOCUMENT_FRAGMENT } from "./pages.js";
import type {
  ChannelDocumentBlockSpan,
  DocumentTransactionFlowBlockUpdate,
  DocumentWindowToken,
} from "./channel-document.js";

/**
 * Wire contract for the unified Channel Document Y.Doc CRDT session
 * (`ChannelDocumentSession`, hosted inside `RelayPageSession` under disjoint
 * key `channel-doc\0<channelId>`).
 *
 * Uses the same `Y.XmlFragment("prosemirror")` root and `y-protocols/sync` +
 * `y-protocols/awareness` framing as Pages so Web clients connect with a single
 * continuous document collaborative editor across Flow and Memory.
 */

export const CHANNEL_DOC_YJS_FRAGMENT = PAGE_DOCUMENT_FRAGMENT;
export const CHANNEL_DOC_YJS_SECTION_NODE = "section";
export const CHANNEL_DOC_YJS_SECTION_DOC_NODE = "doc";
export const CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR = "blockId";
export const CHANNEL_DOC_YJS_SECTION_EDITABLE_ATTR = "editable";
export const CHANNEL_DOC_YJS_TAIL_BLOCK_ID = "";
export const CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX = "xmatrix-channel-doc-yjs-v1.";
export const CHANNEL_DOC_YJS_HEARTBEAT_PING = "ping";

/** Binary frame type prefix bytes (`lib0` varUint compatible). */
export const CHANNEL_DOC_YJS_MSG_SYNC = 0;
export const CHANNEL_DOC_YJS_MSG_AWARENESS = 1;
export const CHANNEL_DOC_YJS_MSG_NOTICE = 2;
export const CHANNEL_DOC_YJS_MSG_FLUSH = 3;

export type ChannelDocumentYjsFlushReason =
  | "pause"
  | "blur"
  | "shortcut"
  | "navigate"
  | "submit";

const VALID_DOC_FLUSH_REASONS = new Set<ChannelDocumentYjsFlushReason>([
  "pause",
  "blur",
  "shortcut",
  "navigate",
  "submit",
]);

export interface ChannelDocumentYjsTicketRequest {
  readonly document?: typeof CHANNEL_DOC_YJS_FRAGMENT;
  readonly limit?: number;
  readonly anchorBlockId?: string;
  readonly focusBlockId?: string;
  readonly beforePosition?: string;
  readonly beforeMessageId?: string;
}

export interface ChannelDocumentYjsFlushPayload {
  readonly reason?: ChannelDocumentYjsFlushReason;
  readonly mode?: "edit" | "append";
  /** Absent on v1 shared edits. New editors address one existing section. */
  readonly blockId?: string;
  readonly opId?: string;
  readonly expectedContentRevision?: number;
  readonly invocationSelections?: unknown;
  /** Optional launch/wait intent when submitting a new tail paragraph (replacing the tail composer). */
  readonly launch?: boolean;
  readonly wait?: boolean;
}

export interface ChannelDocumentYjsTicketResponse {
  readonly protocol: string;
  readonly socketPath: string;
  readonly windowScopeHash: string;
  readonly canEdit: boolean;
  readonly canAppend: boolean;
  readonly contentRevision: number;
  readonly hasOlder: boolean;
  readonly windowToken: DocumentWindowToken;
  readonly blocks: readonly ChannelDocumentBlockSpan[];
  readonly fragment: typeof CHANNEL_DOC_YJS_FRAGMENT;
  readonly heartbeat: typeof CHANNEL_DOC_YJS_HEARTBEAT_PING;
}

export type ChannelDocumentYjsNotice =
  | {
      readonly type: "session";
      readonly channelId: string;
      readonly windowScopeHash: string;
      readonly canEdit: boolean;
      readonly canAppend: boolean;
      readonly contentRevision: number;
      readonly hasOlder: boolean;
      readonly windowToken: DocumentWindowToken;
      readonly blocks: readonly ChannelDocumentBlockSpan[];
      readonly crdtEpoch?: string;
    }
  | {
      readonly type: "committed";
      readonly channelId: string;
      readonly opId?: string;
      readonly appendedBlockId?: string;
      readonly contentRevision: number;
      readonly windowToken: DocumentWindowToken;
      readonly blocks: readonly ChannelDocumentBlockSpan[];
      readonly updatedBlocks: readonly DocumentTransactionFlowBlockUpdate[];
      readonly removedBlockIds: readonly string[];
      readonly evictBlockIds: readonly string[];
      readonly editedAt: string;
      readonly editedBy?: Record<string, unknown>;
      readonly wokenInstanceIds?: readonly string[];
    }
  | {
      readonly type: "external_sync";
      readonly channelId: string;
      readonly contentRevision: number;
      readonly windowToken: DocumentWindowToken;
      readonly blocks: readonly ChannelDocumentBlockSpan[];
      readonly authorLabel: string;
      readonly hadConflict: boolean;
    }
  | {
      readonly type: "closed";
      readonly reason: "forbidden" | "deleted" | "not_found" | "lineage_reset";
    }
  | {
      // A distinct tag keeps pre-upgrade readers from failing *all* saves.
      // They time out this request independently and can still accept others.
      readonly type: "flush_error";
      readonly opId: string;
      readonly outcome: "rejected" | "unknown";
      readonly code: string;
      readonly message: string;
    }
  | {
      /** Legacy or frame-level diagnostic. Never a flush receipt. */
      readonly type: "error";
      readonly code: string;
      readonly message: string;
      readonly contentRevision?: number;
      readonly windowToken?: DocumentWindowToken;
    };

export function channelDocumentSessionSocketPath(
  channelId: string,
  windowScopeHash?: string,
): string {
  const base = `/ws/channels/${encodeURIComponent(channelId)}/document/session`;
  return windowScopeHash ? `${base}?scope=${encodeURIComponent(windowScopeHash)}` : base;
}

function parseOptionalBoundedId(raw: unknown): string | undefined | null {
  if (raw === undefined) return undefined;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) return null;
  return trimmed;
}

export function parseChannelDocumentYjsTicketRequest(
  value: unknown,
): ChannelDocumentYjsTicketRequest | undefined {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  if (raw.document !== undefined && raw.document !== CHANNEL_DOC_YJS_FRAGMENT) return undefined;
  let limit: number | undefined;
  if (raw.limit !== undefined) {
    if (
      typeof raw.limit !== "number"
      || !Number.isSafeInteger(raw.limit)
      || raw.limit < 1
      || raw.limit > 200
    ) {
      return undefined;
    }
    limit = raw.limit;
  }
  const anchorBlockId = parseOptionalBoundedId(raw.anchorBlockId);
  const focusBlockId = parseOptionalBoundedId(raw.focusBlockId);
  const beforePosition = parseOptionalBoundedId(raw.beforePosition);
  const beforeMessageId = parseOptionalBoundedId(raw.beforeMessageId);
  if (
    anchorBlockId === null
    || focusBlockId === null
    || beforePosition === null
    || beforeMessageId === null
  ) {
    return undefined;
  }
  if ((anchorBlockId !== undefined) !== (focusBlockId !== undefined)) return undefined;
  if (beforeMessageId !== undefined && beforePosition === undefined) return undefined;
  if (anchorBlockId !== undefined && beforePosition !== undefined) return undefined;
  return {
    ...(raw.document !== undefined ? { document: CHANNEL_DOC_YJS_FRAGMENT } : {}),
    ...(limit !== undefined ? { limit } : {}),
    ...(anchorBlockId !== undefined ? { anchorBlockId, focusBlockId: focusBlockId! } : {}),
    ...(beforePosition !== undefined ? { beforePosition } : {}),
    ...(beforeMessageId !== undefined ? { beforeMessageId } : {}),
  };
}

export function documentFlushId(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || !("opId" in value) || typeof value.opId !== "string") return;
  const id = value.opId.trim();
  return id && id.length <= 200 ? id : undefined;
}

export function parseChannelDocumentYjsFlushPayload(
  value: unknown,
): ChannelDocumentYjsFlushPayload | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  let reason: ChannelDocumentYjsFlushReason | undefined;
  if (raw.reason !== undefined) {
    if (
      typeof raw.reason !== "string"
      || !VALID_DOC_FLUSH_REASONS.has(raw.reason as ChannelDocumentYjsFlushReason)
    ) {
      return undefined;
    }
    reason = raw.reason as ChannelDocumentYjsFlushReason;
  }
  const opId = documentFlushId(raw);
  if (raw.opId !== undefined && !opId) return undefined;
  let expectedContentRevision: number | undefined;
  if (raw.expectedContentRevision !== undefined) {
    if (
      typeof raw.expectedContentRevision !== "number"
      || !Number.isSafeInteger(raw.expectedContentRevision)
      || raw.expectedContentRevision < 0
    ) {
      return undefined;
    }
    expectedContentRevision = raw.expectedContentRevision;
  }
  if (
    raw.invocationSelections !== undefined
    && (typeof raw.invocationSelections !== "object"
      || raw.invocationSelections === null
      || Array.isArray(raw.invocationSelections))
  ) {
    return undefined;
  }
  let mode: "edit" | "append" | undefined;
  if (raw.mode !== undefined) {
    if (raw.mode !== "edit" && raw.mode !== "append") return undefined;
    mode = raw.mode;
  }
  const blockId = parseOptionalBoundedId(raw.blockId);
  if (blockId === null || (blockId && mode !== "edit")) return undefined;
  if (raw.launch !== undefined && typeof raw.launch !== "boolean") return undefined;
  if (raw.wait !== undefined && typeof raw.wait !== "boolean") return undefined;
  return {
    ...(reason ? { reason } : {}),
    ...(mode ? { mode } : {}),
    ...(blockId ? { blockId } : {}),
    ...(opId ? { opId } : {}),
    ...(expectedContentRevision !== undefined ? { expectedContentRevision } : {}),
    ...(raw.invocationSelections !== undefined
      ? { invocationSelections: raw.invocationSelections }
      : {}),
    ...(raw.launch !== undefined ? { launch: raw.launch } : {}),
    ...(raw.wait !== undefined ? { wait: raw.wait } : {}),
  };
}
