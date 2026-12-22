import { asRecord, bool, decodeRecord, lit, nonNegInt, oneOf, opt, posInt, trimmedStr } from "./codec.js";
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

const VALID_DOC_FLUSH_REASONS = [
  "pause",
  "blur",
  "shortcut",
  "navigate",
  "submit",
] as const;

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

const boundedId = (max = 300) => trimmedStr(max);
const optId = opt(boundedId(300));
const ticketLimit = (v: unknown) => {
  const n = posInt(v);
  return n !== undefined && n <= 200 ? n : undefined;
};

export function parseChannelDocumentYjsTicketRequest(
  value: unknown,
): ChannelDocumentYjsTicketRequest | undefined {
  if (value === undefined) return {};
  const decoded = decodeRecord(value, {
    document: opt(lit(CHANNEL_DOC_YJS_FRAGMENT)),
    limit: opt(ticketLimit),
    anchorBlockId: optId,
    focusBlockId: optId,
    beforePosition: optId,
    beforeMessageId: optId,
  });
  if (!decoded) return undefined;
  if ((decoded.anchorBlockId !== undefined) !== (decoded.focusBlockId !== undefined)) return undefined;
  if (decoded.beforeMessageId !== undefined && decoded.beforePosition === undefined) return undefined;
  if (decoded.anchorBlockId !== undefined && decoded.beforePosition !== undefined) return undefined;
  return decoded;
}

export function documentFlushId(value: unknown): string | undefined {
  return boundedId(200)(asRecord(value)?.opId);
}

export function parseChannelDocumentYjsFlushPayload(
  value: unknown,
): ChannelDocumentYjsFlushPayload | undefined {
  const decoded = decodeRecord(value, {
    reason: opt(oneOf(VALID_DOC_FLUSH_REASONS)),
    mode: opt(oneOf(["edit", "append"] as const)),
    blockId: optId,
    opId: opt(boundedId(200)),
    expectedContentRevision: opt(nonNegInt),
    invocationSelections: opt(asRecord),
    launch: opt(bool),
    wait: opt(bool),
  });
  if (!decoded || (decoded.blockId && decoded.mode !== "edit")) return undefined;
  return decoded;
}
