import { arr, asRecord, decodeRecord, oneOf, opt, posInt, trimmedStr } from "./codec.js";
import { PAGE_DOCUMENT_FRAGMENT } from "./pages.js";

/**
 * Wire contract for Channel per-block Y.Doc CRDT sessions (Track D1).
 *
 * Uses the exact same `Y.XmlFragment` root (`"prosemirror"` / `pageSchema`)
 * and `y-protocols/sync` + `y-protocols/awareness` framing as Pages so Web
 * clients (`ySyncPlugin` + `yCursorPlugin` + `yUndoPlugin`) connect with one
 * unified editor engine across Channels and Pages.
 */

export const CHANNEL_BLOCK_YJS_FRAGMENT = PAGE_DOCUMENT_FRAGMENT;
export const CHANNEL_BLOCK_YJS_RECOVERY_OPS_MAP = "xmatrix_recovery_ops";
export const CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX = "xmatrix-channel-block-yjs-v1.";
export const CHANNEL_BLOCK_YJS_HEARTBEAT_PING = "ping";

/** Binary frame type prefix bytes (`lib0` varUint compatible). */
export const CHANNEL_BLOCK_YJS_MSG_SYNC = 0;
export const CHANNEL_BLOCK_YJS_MSG_AWARENESS = 1;
export const CHANNEL_BLOCK_YJS_MSG_NOTICE = 2;
export const CHANNEL_BLOCK_YJS_MSG_FLUSH = 3;

export type ChannelBlockYjsFlushReason =
  | "pause"
  | "blur"
  | "shortcut"
  | "split"
  | "navigate";

const VALID_FLUSH_REASONS = [
  "pause",
  "blur",
  "shortcut",
  "split",
  "navigate",
] as const;

export interface ChannelBlockYjsFlushPayload {
  readonly reason?: ChannelBlockYjsFlushReason;
  readonly invocationSelections?: unknown;
  readonly commandId?: string;
  readonly expectedEntityVersion?: number;
  readonly recoveryOpIds?: readonly string[];
}

export interface ChannelBlockYjsTicketResponse {
  readonly protocol: string;
  readonly socketPath: string;
  readonly canEdit: boolean;
  readonly entityVersion: number;
  readonly fragment: typeof CHANNEL_BLOCK_YJS_FRAGMENT;
  readonly heartbeat: typeof CHANNEL_BLOCK_YJS_HEARTBEAT_PING;
}

export type ChannelBlockYjsNotice =
  | {
      readonly type: "session";
      readonly channelId: string;
      readonly blockId: string;
      readonly canEdit: boolean;
      readonly entityVersion: number;
      readonly crdtEpoch?: string;
    }
  | {
      readonly type: "committed";
      readonly blockId: string;
      readonly entityVersion: number;
      readonly body: string;
      readonly editedAt: string;
      readonly editedBy?: Record<string, unknown>;
      readonly paragraphCoauthors?: readonly Record<string, unknown>[];
      readonly wokenInstanceIds?: readonly string[];
      readonly settledRecoveryOpIds?: readonly string[];
    }
  | {
      readonly type: "external_sync";
      readonly blockId: string;
      readonly entityVersion: number;
      readonly authorLabel: string;
      readonly hadConflict: boolean;
    }
  | {
      readonly type: "closed";
      readonly reason: "recalled" | "deleted" | "forbidden";
    }
  | {
      readonly type: "error";
      readonly code: string;
      readonly message: string;
      readonly settledRecoveryOpIds?: readonly string[];
      readonly rejectedIncomingBody?: string;
      readonly baseBody?: string;
      readonly currentBody?: string;
    };

export function channelBlockYjsSocketPath(channelId: string, blockId: string): string {
  return `/ws/channels/${encodeURIComponent(channelId)}/blocks/${encodeURIComponent(blockId)}/yjs`;
}

export function parseChannelBlockYjsFlushPayload(value: unknown): ChannelBlockYjsFlushPayload | undefined {
  const recoveryOpIds = (raw: unknown): string[] | undefined => {
    const items = arr(trimmedStr(200), { max: 64 })(raw);
    return items ? [...new Set(items)] : undefined;
  };
  return decodeRecord(value, {
    reason: opt(oneOf(VALID_FLUSH_REASONS)),
    invocationSelections: opt(asRecord),
    commandId: opt(trimmedStr(120)),
    expectedEntityVersion: opt(posInt),
    recoveryOpIds: opt(recoveryOpIds),
  });
}
