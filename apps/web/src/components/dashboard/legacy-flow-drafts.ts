import { listScopedStorageKeys, readScopedStorage, type UserSpaceLocalScope } from "@/lib/user-space-local-state";

// Older editors stored one entry per interrupted input or rejected save. An
// unconfirmed insert may already be in the document. Only offer a local copy,
// never replay it, acknowledge it or change storage shared with an older tab.
export function readLegacyFlowDrafts({ userId, spaceId, channelId }: UserSpaceLocalScope & { channelId: string }) {
  if (!userId || !spaceId || !channelId || userId === "me" || spaceId === "default" || channelId === "draft") return [];

  // The final item in the stored tuple is "channelId:blockId". Leave the
  // string and array open so the separator is part of the exact Flow prefix.
  const tuple = JSON.stringify(["tcb-orphaned-entry", userId, spaceId, channelId + ":"]);
  const prefix = "xmatrix:user-space:" + tuple.slice(0, -2);
  const drafts: { id: string; text: string; createdAt: number }[] = [];
  for (const key of listScopedStorageKeys(prefix)) {
    const raw = readScopedStorage(key);
    if (!raw) continue;
    try {
      const entry = JSON.parse(raw);
      if (typeof entry?.entryId !== "string" || !entry.entryId || !key.endsWith(`"]:${entry.entryId}`)) continue;
      if (entry.reason !== "anchor_deleted" && entry.reason !== "save_conflict_rejected") continue;
      const text = entry.reason === "save_conflict_rejected" && typeof entry.rejectedFullBody === "string"
        ? entry.rejectedFullBody : entry.text;
      if (typeof text !== "string" || !text) continue;
      drafts.push({ id: key, text, createdAt: Number.isFinite(entry.createdAt) ? entry.createdAt : 0 });
    } catch {
      // One unreadable record must not hide other drafts or be deleted.
    }
  }
  return drafts.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}
