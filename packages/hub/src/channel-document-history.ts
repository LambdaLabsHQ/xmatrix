import { buildChannelDocumentHistoryJson } from "#mbt/doc_connectors";
import {
  compareMessagePosition,
  effectiveBlockPosition,
  unshieldLoneSurrogatesInValue,
  type PageRevision,
} from "@xmatrix/protocol";
import { isVisibleDocumentChunk, type StorageChunkInput } from "./channel-document-adapter";
import { shieldJson } from "./mbt-json";

export interface ChannelDocumentHistoryMessage extends StorageChunkInput {
  readonly sentAt?: string;
  readonly editedAt?: string | null;
  readonly entityVersion?: number;
  readonly from?: {
    readonly kind?: string;
    readonly id?: string;
    readonly name?: string;
    readonly label?: string;
    readonly instanceId?: string;
  } | null;
}

export interface ChannelBlockRevisionInput {
  readonly revision: number;
  readonly kind: string;
  readonly body?: string | null;
  readonly authors: readonly {
    readonly kind: string;
    readonly id: string;
    readonly label?: string;
  }[];
  readonly createdAt: string;
  readonly updatedAt?: string;
}

export interface ChannelDocumentHistorySnapshot {
  readonly headRevision: number;
  readonly revisions: readonly PageRevision[];
  readonly snapshotBody: (revision: number) => { readonly body: string; readonly createdAt: string } | null;
}

/**
 * Projects a Flow's visible document chunks and optional per-block revision
 * history into chronological document revisions + Markdown snapshots matching
 * Memory's `PageRevision` model for unified History & Replay (M3A).
 */
export function buildChannelDocumentHistory(
  messages: readonly ChannelDocumentHistoryMessage[],
  blockRevisionsByMessageId: ReadonlyMap<string, readonly ChannelBlockRevisionInput[]> = new Map(),
): ChannelDocumentHistorySnapshot {
  const visible = messages
    .filter((message) => isVisibleDocumentChunk(message) && message.body.trim().length > 0)
    .sort((a, b) => compareMessagePosition(
      { position: effectiveBlockPosition(a) ?? "", messageId: a.messageId },
      { position: effectiveBlockPosition(b) ?? "", messageId: b.messageId },
    ));

  if (visible.length === 0) {
    return { headRevision: 0, revisions: [], snapshotBody: () => null };
  }

  const revsObj: Record<string, readonly ChannelBlockRevisionInput[]> = {};
  for (const [k, v] of blockRevisionsByMessageId) revsObj[k] = v;

  const visibleSh = shieldJson(visible, "[]");
  const revsSh = shieldJson(revsObj, "{}");
  const shielded = visibleSh.shielded || revsSh.shielded;
  const raw = buildChannelDocumentHistoryJson(visibleSh.json, revsSh.json);
  const parsed = JSON.parse(raw) as {
    headRevision: number;
    revisions: PageRevision[];
    snapshots: Array<{ readonly body: string; readonly createdAt: string }>;
  };
  const result = shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
  const snapshots = result.snapshots;
  return {
    headRevision: result.headRevision,
    revisions: result.revisions,
    snapshotBody: (revision: number) => {
      if (!Number.isSafeInteger(revision) || revision < 1 || revision > snapshots.length) return null;
      return snapshots[revision - 1] ?? null;
    },
  };
}
