import { mergePageConverging, type ChannelAttachment, type ChannelMessage } from "@xmatrix/protocol";
import type { StorageLike } from "./composer-draft-algebra";
import { clearFlowChanges, flowChangesStorageKey, flowChangesTabStorage, flowEditOutbox } from "./flow-edit-outbox";
export { clearFlowChanges };

/** The last intent on each block includes earlier edits to the same text. */
export type FlowChange = Readonly<{
  channelId: string;
  messageId: string;
  baseBody: string;
  body: string;
  recoveryOpIds?: readonly string[];
  flushId?: string;
  addedFiles?: readonly ChannelAttachment[];
  recalledAt?: string;
  waitsForMerge?: boolean;
  commandId?: string;
  expectedEntityVersion?: number;
}>;

export type FlowFailure = "unconfirmed" | "temporary" | "conflict" | "denied" | "invalid" | "files" | "merge";
export type LocalFlowChange = FlowChange & Readonly<{
  op: string;
  status: "saving" | "failed";
  failure?: FlowFailure;
}>;

export function isAutoMergeableFlowFailure(failure: FlowFailure | undefined): boolean {
  return failure === undefined
    || failure === "temporary"
    || failure === "conflict"
    || failure === "unconfirmed"
    || failure === "merge";
}

export function flowFailure(status?: number, code?: string): FlowFailure {
  if (code === "document_unconfirmed") return "unconfirmed";
  if (code === "document_readonly" || code === "target_not_found" || code === "not_authenticated") return "denied";
  if (code === "document_range_too_large" || code === "invalid_flush" || code === "invalid_request") return "invalid";
  if (code === "revision_conflict" || code === "window_mismatch") return "conflict";
  if (status === 409 || status === 412 || code === "conflict") return "conflict";
  if (status === 401 || status === 403 || status === 404 || code === "forbidden" || code === "unauthorized") return "denied";
  if (status && status >= 400 && status < 500 && ![408, 425, 429].includes(status)) return "invalid";
  return "temporary";
}

const blockKey = (channel: string, block: string) => JSON.stringify([channel, block]);

function checkpoint(change: LocalFlowChange) {
  const { op, channelId, messageId, body, baseBody, recalledAt, commandId, expectedEntityVersion } = change;
  return { op, channelId, messageId, body, baseBody, recalledAt, commandId, expectedEntityVersion,
    recoveryOpIds: change.recoveryOpIds,
    failure: change.flushId && change.status === "saving" ? "unconfirmed"
      : change.waitsForMerge && change.status === "saving" ? "merge"
      : change.addedFiles?.length ? "files" : change.failure };
}

// A restart restores editable text. It never sends a command, repeats a
// notification or pretends an interrupted upload has been attached.
function resume(value: unknown): LocalFlowChange | undefined {
  if (!value || typeof value !== "object") return;
  const { op, channelId, messageId, body, baseBody, recalledAt, commandId, expectedEntityVersion,
    failure, recoveryOpIds } = value as Partial<LocalFlowChange>;
  if (!op || typeof op !== "string" || !channelId || !messageId || typeof channelId !== "string"
    || typeof messageId !== "string" || typeof body !== "string" || typeof baseBody !== "string") return;
  return Object.freeze({ op, channelId, messageId, body, baseBody, status: "failed" as const,
    failure: failure === "unconfirmed" || failure === "conflict" || failure === "denied" || failure === "invalid" || failure === "files" || failure === "merge"
      ? failure : "temporary",
    ...(typeof recalledAt === "string" && recalledAt && body === "" ? { recalledAt } : {}),
    ...(typeof commandId === "string" ? { commandId } : {}),
    ...(typeof expectedEntityVersion === "number" && Number.isSafeInteger(expectedEntityVersion)
      && expectedEntityVersion >= 1 ? { expectedEntityVersion } : {}),
    ...(Array.isArray(recoveryOpIds) && recoveryOpIds.every(id => typeof id === "string") ? { recoveryOpIds } : {}),
  });
}

export function createFlowEditMemory(account?: string | null, storage: StorageLike | null = flowChangesTabStorage(),
  outbox = account && typeof indexedDB !== "undefined" ? flowEditOutbox(account) : undefined) {
  const changes = new Map<string, LocalFlowChange>();
  const key = account ? flowChangesStorageKey(account) : undefined;
  let touched: Set<string> | undefined = outbox ? new Set() : undefined;
  function restore(entries: unknown[]) {
    const channels = new Set<string>();
    for (const entry of entries) {
      const change = resume(entry);
      if (!change) continue;
      const id = blockKey(change.channelId, change.messageId);
      if (changes.has(id) || touched?.has(id)) continue;
      changes.set(id, change);
      channels.add(change.channelId);
    }
    return channels;
  }
  if (key && storage) {
    try { restore(JSON.parse(storage.getItem(key) ?? "[]")); } catch { /* corrupt fallback */ }
  }
  // A blocked/disabled IndexedDB must never block an edit. Fall back to this
  // tab, without serializing the entire document on the normal write path.
  let useFallback = !outbox || changes.size > 0;
  function saveTab() {
    useFallback = true;
    if (!key || !storage) return;
    try {
      if (!changes.size) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify([...changes.values()].map(checkpoint)));
    } catch { /* The document stays in memory when storage is full. */ }
  }
  function save(id: string, change: LocalFlowChange) {
    touched?.add(id);
    changes.set(id, change);
    if (useFallback) saveTab();
    const persist = change.status === "saving" ? outbox?.put : outbox?.settle;
    void persist?.(id, change.op, checkpoint(change)).catch(saveTab);
  }
  const get = (channel: string, block: string) => changes.size ? changes.get(blockKey(channel, block)) : undefined;
  return {
    get,
    async recover() {
      if (!outbox || !touched) return [];
      try { return [...restore(await outbox.read())]; }
      catch { useFallback = true; return []; }
      finally { touched = undefined; }
    },
    forget(channel: string, block: string) {
      const id = blockKey(channel, block);
      const change = changes.get(id);
      if (!change) return false;
      touched?.add(id);
      changes.delete(id);
      if (useFallback) saveTab();
      void outbox?.settle(id, change.op).catch(saveTab);
      return true;
    },
    hasChanges: (channelId?: string) => {
      if (!channelId) return changes.size > 0;
      for (const change of changes.values()) if (change.channelId === channelId) return true;
      return false;
    },
    listChanges: (channelId?: string): readonly LocalFlowChange[] => {
      if (!changes.size) return [];
      const out: LocalFlowChange[] = [];
      for (const change of changes.values()) {
        if (!channelId || change.channelId === channelId) out.push(change);
      }
      return out;
    },
    publish(change: FlowChange) {
      const id = blockKey(change.channelId, change.messageId);
      const current = Object.freeze({ ...change, op: crypto.randomUUID(), status: "saving" as const, failure: undefined });
      save(id, current);
      return current;
    },
    fail(change: LocalFlowChange, failure: FlowFailure = "temporary") {
      if (get(change.channelId, change.messageId) !== change) return false;
      save(blockKey(change.channelId, change.messageId), Object.freeze({ ...change, status: "failed", failure }));
      return true;
    },
  };
}

/** Fold a pending edit onto the latest readable base with the same line/word
 * merge as the Hub. A real overlap stays visible and needs a human decision. */
export function rebaseFlowBody(change: FlowChange, remote: string) {
  if (change.recalledAt || remote === change.baseBody || remote === change.body) {
    return { body: change.body, conflict: false };
  }
  // The author can type and undo before the previous write returns. An
  // empty diff against the opening base must not reinstate the intervening text.
  if (change.body === change.baseBody) return { body: change.body, conflict: true };
  const merged = mergePageConverging(change.baseBody + "\n", remote + "\n", change.body + "\n", "theirs");
  return { body: merged.text.replace(/\n$/u, ""), conflict: merged.overlaps > 0 };
}

export function projectFlowChange(row: ChannelMessage, change: LocalFlowChange): ChannelMessage {
  if (row.recalledAt || row.deletedAt) return row;
  if (change.recalledAt) return Object.freeze({ ...row, body: "", recalledAt: change.recalledAt });
  const added = change.addedFiles?.filter(file => !row.attachments?.some(saved =>
    saved.id === file.id || (file.contentHash && saved.contentHash === file.contentHash)));
  return Object.freeze({
    ...row, body: rebaseFlowBody(change, row.body).body,
    ...(added?.length ? { attachments: [...(row.attachments ?? []), ...added] } : {}),
  });
}
