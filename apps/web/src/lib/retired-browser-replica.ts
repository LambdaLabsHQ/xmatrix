import { readScopedStorage, writeScopedStorage } from "./user-space-local-state";

/** IndexedDB databases and OPFS directories the retired browser Local Replica wrote. */
const RETIRED_DATABASE_PREFIX = "xmatrix-relay-v2-";
const RETIRED_DIRECTORIES = [
  "xmatrix-relay-v2-storage", "xmatrix-relay-v2-segment-temp", "xmatrix-relay-v2-media",
];
const CLEANED_STORAGE_KEY = "xmatrix.retired-replica-cleaned.v1";

/** Frees the storage of the retired browser Local Replica; history is read from the Hub. */
export async function removeRetiredBrowserReplica(): Promise<void> {
  if (readScopedStorage(CLEANED_STORAGE_KEY) === "1") return;
  if (typeof indexedDB !== "undefined" && typeof indexedDB.databases === "function") {
    const databases = await indexedDB.databases().catch(() => []);
    for (const { name } of databases) {
      if (name?.startsWith(RETIRED_DATABASE_PREFIX)) indexedDB.deleteDatabase(name);
    }
  }
  if (typeof navigator !== "undefined" && typeof navigator.storage?.getDirectory === "function") {
    const root = await navigator.storage.getDirectory().catch(() => undefined);
    for (const directory of RETIRED_DIRECTORIES) {
      await root?.removeEntry(directory, { recursive: true }).catch(() => undefined);
    }
  }
  writeScopedStorage(CLEANED_STORAGE_KEY, "1");
}
