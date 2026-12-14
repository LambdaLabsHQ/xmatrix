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

const TIMESTAMP_MATCH_SLACK_MS = 5_000;
const DISCUSSION_HEAD_SLACK_MS = 60_000;

export function parseFlowMemoryIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

type TimedFlowMemoryMessage = {
  readonly message: FlowLinkedMemoryMessage;
  readonly sentAtMs: number | null;
};

function coversFlowMemoryTimestamp(item: TimedFlowMemoryMessage, timestampMs: number): boolean {
  if (item.sentAtMs === null) return false;
  const editedAtMs = parseFlowMemoryIsoMs(item.message.editedAt);
  const endMs = editedAtMs !== null ? Math.max(item.sentAtMs, editedAtMs) : item.sentAtMs;
  return timestampMs >= item.sentAtMs - TIMESTAMP_MATCH_SLACK_MS
    && timestampMs <= endMs + TIMESTAMP_MATCH_SLACK_MS;
}

function hasInterveningHumanTurn(
  timestampMs: number,
  candidateSentAtMs: number,
  timedMessages: readonly TimedFlowMemoryMessage[],
): boolean {
  return timedMessages.some(
    (other) =>
      !other.message.isAgent
      && other.sentAtMs !== null
      && other.sentAtMs > timestampMs + TIMESTAMP_MATCH_SLACK_MS
      && other.sentAtMs < candidateSentAtMs,
  );
}

function lastPrecedingMessage(
  candidates: readonly TimedFlowMemoryMessage[],
  timestampMs: number,
): TimedFlowMemoryMessage | undefined {
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const item = candidates[i]!;
    if (item.sentAtMs !== null && item.sentAtMs < timestampMs) {
      return item;
    }
  }
  return undefined;
}

export function earliestFlowMemoryMessageMs(
  timedMessages: readonly TimedFlowMemoryMessage[],
): number | null {
  let earliest: number | null = null;
  for (const item of timedMessages) {
    if (item.sentAtMs !== null && (earliest === null || item.sentAtMs < earliest)) {
      earliest = item.sentAtMs;
    }
  }
  return earliest;
}

export function resolveFlowMemoryOwnerMessageId(
  timestampMs: number | null,
  timedMessages: readonly TimedFlowMemoryMessage[],
  lastMessageId: string | null,
  actor?: { readonly kind: "agent" | "user"; readonly id: string } | null,
  options?: FlowMemoryOwnerResolutionOptions,
): string | null {
  if (!lastMessageId) return null;
  const hasOlderMessages = Boolean(options?.hasOlderMessages);
  const ownerMessages = timedMessages.filter((item) => item.message.canOwnMemory !== false);
  if (ownerMessages.length === 0) {
    return timedMessages.length === 0 && !hasOlderMessages ? lastMessageId : null;
  }
  const fallbackLastId = ownerMessages.some((item) => item.message.id === lastMessageId)
    ? lastMessageId
    : ownerMessages.at(-1)!.message.id;
  const windowStartMs = options?.windowStartMs !== undefined
    ? options.windowStartMs
    : earliestFlowMemoryMessageMs(timedMessages);
  const beforeLoadedWindow = hasOlderMessages
    && (timestampMs === null || (windowStartMs !== null && timestampMs < windowStartMs - TIMESTAMP_MATCH_SLACK_MS));

  if (actor?.kind === "agent" && actor.id.trim()) {
    const actorId = actor.id.trim();
    const sameInstanceMessages = ownerMessages.filter(
      (item) => item.message.isAgent && item.message.senderInstanceId === actorId,
    );
    if (sameInstanceMessages.length > 0) {
      if (timestampMs !== null) {
        // An Agent editing its existing progress block in place owns every Memory touch
        // during `[sentAt - slack, editedAt + slack]` permanently, even after later turns arrive.
        const coveringSameInstance = sameInstanceMessages.find((item) => coversFlowMemoryTimestamp(item, timestampMs));
        if (coveringSameInstance) return coveringSameInstance.message.id;

        if (beforeLoadedWindow) return null;

        const followingSameInstance = sameInstanceMessages.find(
          (item) => item.sentAtMs !== null && item.sentAtMs >= timestampMs - TIMESTAMP_MATCH_SLACK_MS,
        );
        if (followingSameInstance && followingSameInstance.sentAtMs !== null) {
          const priorSameInstance = lastPrecedingMessage(sameInstanceMessages, timestampMs);
          if (hasInterveningHumanTurn(timestampMs, followingSameInstance.sentAtMs, timedMessages)) {
            if (priorSameInstance) return priorSameInstance.message.id;
            if (hasOlderMessages) return null;
          }
          return followingSameInstance.message.id;
        }
      }
      if (beforeLoadedWindow) return null;
      // When the same Agent instance edited its existing block in place or read after posting,
      // keep the attribution attached to that Agent's latest turn rather than a peer Agent's message.
      return sameInstanceMessages.at(-1)!.message.id;
    }
    if (hasOlderMessages) return null;
  }
  if (timestampMs !== null) {
    const coveringAgent = ownerMessages.find(
      (item) => item.message.isAgent && coversFlowMemoryTimestamp(item, timestampMs),
    );
    if (coveringAgent) return coveringAgent.message.id;
    const coveringAny = ownerMessages.find((item) => coversFlowMemoryTimestamp(item, timestampMs));
    if (coveringAny) return coveringAny.message.id;

    if (beforeLoadedWindow) return null;

    const agentMessages = ownerMessages.filter((item) => item.message.isAgent);
    const agentOwner = agentMessages.find(
      (item) => item.sentAtMs !== null && item.sentAtMs >= timestampMs - TIMESTAMP_MATCH_SLACK_MS,
    );
    if (agentOwner && agentOwner.sentAtMs !== null) {
      const priorAgent = lastPrecedingMessage(agentMessages, timestampMs);
      if (hasInterveningHumanTurn(timestampMs, agentOwner.sentAtMs, timedMessages)) {
        if (priorAgent) return priorAgent.message.id;
        if (hasOlderMessages) return null;
      }
      return agentOwner.message.id;
    }
    const anyOwner = ownerMessages.find(
      (item) => item.sentAtMs !== null && item.sentAtMs >= timestampMs - TIMESTAMP_MATCH_SLACK_MS,
    );
    if (anyOwner && anyOwner.sentAtMs !== null) {
      const priorAgent = lastPrecedingMessage(agentMessages, timestampMs);
      if (
        priorAgent
        && !anyOwner.message.isAgent
        && anyOwner.sentAtMs - timestampMs > DISCUSSION_HEAD_SLACK_MS
      ) {
        return priorAgent.message.id;
      }
      return anyOwner.message.id;
    }
  }
  if (beforeLoadedWindow) return null;
  return fallbackLastId;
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
  const excludePageId = options?.excludePageId ?? null;
  const hasOlderMessages = Boolean(options?.hasOlderMessages);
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
      }
    }
  }

  const headerEntries: T[] = [];
  const byMessageId = new Map<string, T[]>();

  const timedMessages = activeMessages.map((message) => ({
    message,
    sentAtMs: parseFlowMemoryIsoMs(message.sentAt),
  }));
  const windowStartMs = earliestFlowMemoryMessageMs(timedMessages);
  const firstMessageTime = timedMessages.find((item) => item.sentAtMs !== null)?.sentAtMs ?? null;
  const lastMessage = activeMessages.at(-1) ?? null;

  for (const entry of entries) {
    if (!entry.pageId || entry.pageId === excludePageId) continue;

    // Pages already rendered inline by a PageEditCard never need a second strip.
    if (!entry.quote && editedPageIds.has(entry.pageId)) continue;

    const trimmedBlockId = entry.blockId.trim();
    if (!entry.quote) {
      if (trimmedBlockId) {
        const key = memoryEmbedTargetKey(entry.pageId, trimmedBlockId);
        if (embeddedSectionKeys.has(key)) continue;
      } else if (referencedPageIds.has(entry.pageId)) {
        continue;
      }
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

    const targetId = resolveFlowMemoryOwnerMessageId(
      linkTime,
      timedMessages,
      lastMessage.id,
      undefined,
      { hasOlderMessages, windowStartMs },
    );
    if (!targetId) continue;
    const bucket = byMessageId.get(targetId);
    if (bucket) {
      bucket.push(entry);
    } else {
      byMessageId.set(targetId, [entry]);
    }
  }

  return { headerEntries, byMessageId };
}
