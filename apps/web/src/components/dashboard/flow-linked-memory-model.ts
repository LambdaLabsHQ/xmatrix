import { messageReferenceSpans } from "@xmatrix/protocol";
import { memoryEmbedTargetKey } from "./message-memory-embeds-model";

export interface FlowLinkedMemoryCandidate {
  readonly pageId: string;
  readonly blockId: string;
  readonly quote: string | null;
  readonly createdAt: string;
  readonly lastSeenAt: string;
}

export interface FlowLinkedMemoryMessage {
  readonly id: string;
  readonly sentAt: string;
  readonly body: string;
  readonly recalled?: boolean;
  readonly isAgent?: boolean;
  readonly senderInstanceId?: string | null;
  readonly editedPageIds?: readonly string[];
  readonly embeddedKeys?: readonly string[];
}

export interface FlowLinkedMemoryAssignment<T extends FlowLinkedMemoryCandidate> {
  readonly headerEntries: readonly T[];
  readonly byMessageId: ReadonlyMap<string, readonly T[]>;
}

const TIMESTAMP_MATCH_SLACK_MS = 5_000;
const DISCUSSION_HEAD_SLACK_MS = 60_000;

export function parseFlowMemoryIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

export function resolveFlowMemoryOwnerMessageId(
  timestampMs: number | null,
  timedMessages: readonly { readonly message: FlowLinkedMemoryMessage; readonly sentAtMs: number | null }[],
  lastMessageId: string | null,
  actor?: { readonly kind: "agent" | "user"; readonly id: string } | null,
): string | null {
  if (!lastMessageId) return null;
  if (actor?.kind === "agent" && actor.id.trim()) {
    const actorId = actor.id.trim();
    const sameInstanceMessages = timedMessages.filter(
      (item) => item.message.isAgent && item.message.senderInstanceId === actorId,
    );
    if (sameInstanceMessages.length > 0) {
      if (timestampMs !== null) {
        const followingSameInstance = sameInstanceMessages.find(
          (item) => item.sentAtMs !== null && item.sentAtMs >= timestampMs - TIMESTAMP_MATCH_SLACK_MS,
        );
        if (followingSameInstance) return followingSameInstance.message.id;
      }
      // When the same Agent instance edited its existing block in place or read after posting,
      // keep the attribution attached to that Agent's latest turn rather than a peer Agent's message.
      return sameInstanceMessages.at(-1)!.message.id;
    }
  }
  if (timestampMs !== null) {
    const agentOwner = timedMessages.find(
      (item) => item.message.isAgent && item.sentAtMs !== null && item.sentAtMs >= timestampMs - TIMESTAMP_MATCH_SLACK_MS,
    );
    if (agentOwner) return agentOwner.message.id;
    const anyOwner = timedMessages.find(
      (item) => item.sentAtMs !== null && item.sentAtMs >= timestampMs - TIMESTAMP_MATCH_SLACK_MS,
    );
    if (anyOwner) return anyOwner.message.id;
  }
  return lastMessageId;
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
  options?: { readonly excludePageId?: string | null },
): FlowLinkedMemoryAssignment<T> {
  const excludePageId = options?.excludePageId ?? null;
  const activeMessages = messages.filter((message) => !message.recalled);

  const editedPageIds = new Set<string>();
  const referencedPageIds = new Set<string>();
  const embeddedSectionKeys = new Set<string>();

  for (const message of activeMessages) {
    if (message.editedPageIds) {
      for (const pageId of message.editedPageIds) editedPageIds.add(pageId);
    }
    if (message.embeddedKeys) {
      for (const key of message.embeddedKeys) embeddedSectionKeys.add(key);
    }
    if (message.body) {
      for (const span of messageReferenceSpans(message.body)) {
        if (span.kind !== "page") continue;
        referencedPageIds.add(span.pageId);
        const blockId = span.blockId?.trim();
        if (blockId) {
          embeddedSectionKeys.add(memoryEmbedTargetKey(span.pageId, blockId));
        }
      }
    }
  }

  const headerEntries: T[] = [];
  const byMessageId = new Map<string, T[]>();

  const timedMessages = activeMessages.map((message) => ({
    message,
    sentAtMs: parseFlowMemoryIsoMs(message.sentAt),
  }));
  const firstMessageTime = timedMessages.find((item) => item.sentAtMs !== null)?.sentAtMs ?? null;
  const lastMessage = activeMessages.at(-1) ?? null;

  for (const entry of entries) {
    if (!entry.pageId || entry.pageId === excludePageId) continue;

    // Pages already rendered inline by a PageEditCard never need a second strip.
    if (editedPageIds.has(entry.pageId)) continue;

    const trimmedBlockId = entry.blockId.trim();
    if (trimmedBlockId) {
      const key = memoryEmbedTargetKey(entry.pageId, trimmedBlockId);
      if (embeddedSectionKeys.has(key)) continue;
    } else if (referencedPageIds.has(entry.pageId)) {
      continue;
    }

    if (!lastMessage) {
      headerEntries.push(entry);
      continue;
    }

    const linkTime = parseFlowMemoryIsoMs(entry.createdAt) ?? parseFlowMemoryIsoMs(entry.lastSeenAt);

    // A Page discussion anchored to a passage introduces the Flow at the top of the document stream.
    if (entry.quote && linkTime !== null && firstMessageTime !== null && linkTime <= firstMessageTime + DISCUSSION_HEAD_SLACK_MS) {
      headerEntries.push(entry);
      continue;
    }

    const targetId = resolveFlowMemoryOwnerMessageId(linkTime, timedMessages, lastMessage.id) ?? lastMessage.id;
    const bucket = byMessageId.get(targetId);
    if (bucket) {
      bucket.push(entry);
    } else {
      byMessageId.set(targetId, [entry]);
    }
  }

  return { headerEntries, byMessageId };
}
