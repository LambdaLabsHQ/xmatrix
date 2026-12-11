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

const VALID_FLUSH_REASONS = new Set<ChannelBlockYjsFlushReason>([
  "pause",
  "blur",
  "shortcut",
  "split",
  "navigate",
]);

export interface ChannelBlockYjsFlushPayload {
  readonly notifyAgents: boolean;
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
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  if (raw.notifyAgents !== undefined && typeof raw.notifyAgents !== "boolean") return undefined;
  let reason: ChannelBlockYjsFlushReason | undefined;
  if (raw.reason !== undefined) {
    if (typeof raw.reason !== "string" || !VALID_FLUSH_REASONS.has(raw.reason as ChannelBlockYjsFlushReason)) {
      return undefined;
    }
    reason = raw.reason as ChannelBlockYjsFlushReason;
  }
  if (
    raw.invocationSelections !== undefined &&
    (typeof raw.invocationSelections !== "object" ||
      raw.invocationSelections === null ||
      Array.isArray(raw.invocationSelections))
  ) {
    return undefined;
  }
  let commandId: string | undefined;
  if (raw.commandId !== undefined) {
    if (typeof raw.commandId !== "string") return undefined;
    const trimmed = raw.commandId.trim();
    if (!trimmed || trimmed.length > 120) return undefined;
    commandId = trimmed;
  }
  let expectedEntityVersion: number | undefined;
  if (raw.expectedEntityVersion !== undefined) {
    if (
      typeof raw.expectedEntityVersion !== "number"
      || !Number.isSafeInteger(raw.expectedEntityVersion)
      || raw.expectedEntityVersion < 1
    ) {
      return undefined;
    }
    expectedEntityVersion = raw.expectedEntityVersion;
  }
  let recoveryOpIds: string[] | undefined;
  if (raw.recoveryOpIds !== undefined) {
    if (!Array.isArray(raw.recoveryOpIds) || raw.recoveryOpIds.length > 64) {
      return undefined;
    }
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const item of raw.recoveryOpIds) {
      if (typeof item !== "string") return undefined;
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > 200) return undefined;
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        normalized.push(trimmed);
      }
    }
    recoveryOpIds = normalized;
  }
  return {
    notifyAgents: raw.notifyAgents === true,
    ...(reason ? { reason } : {}),
    ...(raw.invocationSelections !== undefined ? { invocationSelections: raw.invocationSelections } : {}),
    ...(commandId !== undefined ? { commandId } : {}),
    ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
    ...(recoveryOpIds !== undefined ? { recoveryOpIds } : {}),
  };
}
