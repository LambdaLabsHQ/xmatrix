import {
  CHANNEL_DOCUMENT_SEPARATOR,
  compareMessagePosition,
  effectiveBlockPosition,
  type PageAuthor,
  type PageRevision,
} from "@xmatrix/protocol";
import { isVisibleDocumentChunk, type StorageChunkInput } from "./channel-document-adapter";

export const MAX_CHANNEL_DOCUMENT_REVISIONS = 100;

export interface ChannelDocumentHistoryMessage extends StorageChunkInput {
  readonly sentAt?: string;
  readonly editedAt?: string | null;
  readonly entityVersion?: number;
  readonly from?: {
    readonly kind?: string;
    readonly id?: string;
    readonly name?: string;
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

interface TimelineMutation {
  readonly blockId: string;
  readonly atMs: number;
  readonly createdAt: string;
  readonly kind: PageRevision["kind"];
  readonly authors: readonly PageAuthor[];
  readonly body: string | null;
  readonly orderHint: number;
}

function normalizeAuthorKind(kind: string | undefined): PageAuthor["kind"] {
  if (kind === "agent") return "agent";
  return "user";
}

function messageAuthorOf(message: ChannelDocumentHistoryMessage): PageAuthor {
  const kind = normalizeAuthorKind(message.from?.kind);
  const id = (message.from?.instanceId || message.from?.id || "unknown").trim() || "unknown";
  const label = (message.from?.name || id).trim() || id;
  return { kind, id, label };
}

function blockRevisionAuthorsOf(
  rev: ChannelBlockRevisionInput,
  fallback: PageAuthor,
): readonly PageAuthor[] {
  if (!rev.authors.length) return [fallback];
  return rev.authors.map((author) => ({
    kind: normalizeAuthorKind(author.kind),
    id: author.id || fallback.id,
    label: (author.label || author.id || fallback.label).trim() || fallback.label,
  }));
}

function mapRevisionKind(kind: string): PageRevision["kind"] {
  if (kind === "restore") return "restore";
  if (kind === "purge" || kind === "recall" || kind === "delete") return "purge";
  return "edit";
}

function parseTimeMs(iso: string | null | undefined, fallback: number): number {
  if (!iso) return fallback;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function joinOrderedBodies(
  orderedBlockIds: readonly string[],
  state: ReadonlyMap<string, string>,
): string {
  const parts: string[] = [];
  for (const id of orderedBlockIds) {
    const body = state.get(id);
    if (body !== undefined && body.trim().length > 0) {
      parts.push(body);
    }
  }
  return parts.join(CHANNEL_DOCUMENT_SEPARATOR);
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
    return {
      headRevision: 0,
      revisions: [],
      snapshotBody: () => null,
    };
  }

  const orderedBlockIds = visible.map((message) => message.messageId);
  const mutations: TimelineMutation[] = [];

  visible.forEach((message, index) => {
    const fallbackAuthor = messageAuthorOf(message);
    const createdIso = message.sentAt || new Date(0).toISOString();
    const createdMs = parseTimeMs(createdIso, index);
    const blockRevs = blockRevisionsByMessageId.get(message.messageId);

    if (blockRevs && blockRevs.length > 0) {
      const sorted = [...blockRevs].sort((a, b) => a.revision - b.revision);
      for (const rev of sorted) {
        if (typeof rev.body !== "string") continue;
        const ts = rev.updatedAt || rev.createdAt || createdIso;
        mutations.push({
          blockId: message.messageId,
          atMs: parseTimeMs(ts, createdMs + rev.revision),
          createdAt: ts,
          kind: mapRevisionKind(rev.kind),
          authors: blockRevisionAuthorsOf(rev, fallbackAuthor),
          body: rev.body,
          orderHint: index * 1000 + rev.revision,
        });
      }
      // Ensure final persisted body is represented if head moved past stored revisions.
      const lastRecordedBody = sorted[sorted.length - 1]?.body;
      if (lastRecordedBody !== message.body) {
        const ts = message.editedAt || createdIso;
        mutations.push({
          blockId: message.messageId,
          atMs: parseTimeMs(ts, createdMs + 999),
          createdAt: ts,
          kind: "edit",
          authors: [fallbackAuthor],
          body: message.body,
          orderHint: index * 1000 + 999,
        });
      }
      return;
    }

    mutations.push({
      blockId: message.messageId,
      atMs: createdMs,
      createdAt: createdIso,
      kind: "edit",
      authors: [fallbackAuthor],
      body: message.body,
      orderHint: index * 1000,
    });
  });

  mutations.sort((a, b) => (a.atMs !== b.atMs ? a.atMs - b.atMs : a.orderHint - b.orderHint));

  // If history exceeds the cap, fold the oldest prefix into revision 1 so every
  // remaining step stays fast and bounded while preserving exact document text.
  const baseState = new Map<string, string>();
  let startIndex = 0;
  if (mutations.length > MAX_CHANNEL_DOCUMENT_REVISIONS) {
    startIndex = mutations.length - MAX_CHANNEL_DOCUMENT_REVISIONS;
    for (let i = 0; i < startIndex; i += 1) {
      const m = mutations[i]!;
      if (m.body === null) baseState.delete(m.blockId);
      else baseState.set(m.blockId, m.body);
    }
  }

  const running = new Map<string, string>(baseState);
  const snapshots: Array<{ readonly body: string; readonly createdAt: string }> = [];
  const revisionsAsc: PageRevision[] = [];

  for (let i = startIndex; i < mutations.length; i += 1) {
    const mutation = mutations[i]!;
    if (mutation.body === null) running.delete(mutation.blockId);
    else running.set(mutation.blockId, mutation.body);
    const revNumber = revisionsAsc.length + 1;
    const body = joinOrderedBodies(orderedBlockIds, running);
    snapshots.push({ body, createdAt: mutation.createdAt });
    revisionsAsc.push({
      revision: revNumber,
      kind: mutation.kind,
      basedOnRevision: revNumber > 1 ? revNumber - 1 : null,
      authors: [...mutation.authors],
      createdAt: mutation.createdAt,
      conversationIds: [],
    });
  }

  const revisions = [...revisionsAsc].reverse();
  return {
    headRevision: revisionsAsc.length,
    revisions,
    snapshotBody: (revision: number) => {
      if (!Number.isSafeInteger(revision) || revision < 1 || revision > snapshots.length) return null;
      return snapshots[revision - 1] ?? null;
    },
  };
}
