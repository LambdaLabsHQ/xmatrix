import {
  flmAssignEntries,
  flmResolveOwnerMessageId,
} from "#mbt/memory_selection";
import { messageReferenceSpans, type PageLink } from "@xmatrix/protocol";
import { memoryEmbedTargetKey } from "./message-memory-embeds-model";

export interface FlowLinkedMemoryCandidate {
  readonly pageId: string;
  readonly blockId: string;
  readonly source?: PageLink["source"];
  readonly quote: string | null;
  readonly createdAt: string;
  readonly lastSeenAt: string;
}

export interface FlowLinkedMemoryMessage {
  readonly id: string;
  readonly sentAt: string;
  readonly editedAt?: string | null;
  readonly body: string;
  readonly recalled?: boolean;
  readonly isAgent?: boolean;
  readonly senderInstanceId?: string | null;
  readonly editedPageIds?: readonly string[];
  readonly embeddedKeys?: readonly string[];
  /** False for folded connector calls or synthetic slips that cannot host Flow Memory cards. */
  readonly canOwnMemory?: boolean;
}

export interface FlowMemoryOwnerResolutionOptions {
  /** True while older history above the loaded window has not been fetched yet. */
  readonly hasOlderMessages?: boolean;
  /** Explicit lower timestamp bound (ms) for the loaded history window. */
  readonly windowStartMs?: number | null;
}

export interface FlowLinkedMemoryAssignment<T extends FlowLinkedMemoryCandidate> {
  readonly headerEntries: readonly T[];
  readonly byMessageId: ReadonlyMap<string, readonly T[]>;
}

export function parseFlowMemoryIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

type TimedFlowMemoryMessage = {
  readonly message: FlowLinkedMemoryMessage;
  readonly sentAtMs: number | null;
};

function toMbtTimedMessages(timedMessages: readonly TimedFlowMemoryMessage[]) {
  return timedMessages.map((item) => {
    const editedAtMs = parseFlowMemoryIsoMs(item.message.editedAt);
    return {
      id: item.message.id,
      hasSentAtMs: item.sentAtMs !== null,
      sentAtMs: item.sentAtMs ?? 0,
      hasEditedAtMs: editedAtMs !== null,
      editedAtMs: editedAtMs ?? 0,
      isAgent: Boolean(item.message.isAgent),
      senderInstanceId: item.message.senderInstanceId ?? "",
      canOwnMemory: item.message.canOwnMemory !== false,
    };
  });
}

/** @testonly */
export function resolveFlowMemoryOwnerMessageId(
  timestampMs: number | null,
  timedMessages: readonly TimedFlowMemoryMessage[],
  lastMessageId: string | null,
  actor?: { readonly kind: "agent" | "user"; readonly id: string } | null,
  options?: FlowMemoryOwnerResolutionOptions,
): string | null {
  const res = flmResolveOwnerMessageId(
    timestampMs !== null,
    timestampMs ?? 0,
    toMbtTimedMessages(timedMessages),
    lastMessageId ?? undefined,
    actor?.kind ?? "",
    actor?.id ?? "",
    Boolean(options?.hasOlderMessages),
    options?.windowStartMs !== undefined,
    options?.windowStartMs !== undefined && options.windowStartMs !== null,
    options?.windowStartMs ?? 0,
  );
  return res ?? null;
}

/**
 * Places a Flow's linked/read Memory entries directly inside the Flow document stream
 * (replacing both the retired top bookmark bar and the Channel Details Memory card):
 *
 * - Deduplicates against Memory pages already rendered inline via `PageEditCard` or
 *   explicit `page:<id>` / `page:<id>#<section>` prose references, while keeping a
 *   section-scoped link when that specific section has not been embedded or edited yet.
 * - Attaches open discussion anchors created before the first message (or any link in
 *   an empty Flow) to the top of the scrollable Flow document (`headerEntries`).
 * - Attaches in-conversation reads/links (e.g. `xmatrix page read`, `page link`, Jev)
 *   directly beneath the Agent (or human) turn block that touched them.
 */
export function assignFlowLinkedMemoryEntries<T extends FlowLinkedMemoryCandidate>(
  entries: readonly T[],
  messages: readonly FlowLinkedMemoryMessage[],
  options?: {
    readonly excludePageId?: string | null;
    readonly hasOlderMessages?: boolean;
  },
): FlowLinkedMemoryAssignment<T> {
  const activeMessages = messages.filter((message) => !message.recalled);
  const editedPageIds: string[] = [];
  const referencedPageIds: string[] = [];
  const embeddedSectionKeys: string[] = [];

  for (const message of activeMessages) {
    if (message.editedPageIds) {
      for (const pageId of message.editedPageIds) editedPageIds.push(pageId);
    }
    if (message.embeddedKeys) {
      for (const key of message.embeddedKeys) embeddedSectionKeys.push(key);
    }
    if (message.body) {
      for (const span of messageReferenceSpans(message.body)) {
        if (span.kind !== "page") continue;
        referencedPageIds.push(span.pageId);
      }
    }
  }

  const timedMessages = activeMessages.map((message) => ({
    message,
    sentAtMs: parseFlowMemoryIsoMs(message.sentAt),
  }));

  const mbtEntries = entries.map((entry) => {
    const trimmedBlockId = entry.blockId.trim();
    const linkTime = parseFlowMemoryIsoMs(entry.createdAt) ?? parseFlowMemoryIsoMs(entry.lastSeenAt);
    return {
      pageId: entry.pageId,
      blockId: entry.blockId,
      hasQuote: Boolean(entry.quote),
      hasLinkTimeMs: linkTime !== null,
      linkTimeMs: linkTime ?? 0,
      embeddedKey: trimmedBlockId ? memoryEmbedTargetKey(entry.pageId, trimmedBlockId) : "",
    };
  });

  const assigned = flmAssignEntries(
    mbtEntries,
    toMbtTimedMessages(timedMessages),
    editedPageIds,
    referencedPageIds,
    embeddedSectionKeys,
    options?.excludePageId ?? undefined,
    Boolean(options?.hasOlderMessages),
  );

  const headerEntries = assigned.headerIndices.map((idx) => entries[idx]!);
  const byMessageId = new Map<string, T[]>();
  for (const bucket of assigned.buckets) {
    byMessageId.set(
      bucket.messageId,
      bucket.entryIndices.map((idx) => entries[idx]!),
    );
  }
  return { headerEntries, byMessageId };
}
