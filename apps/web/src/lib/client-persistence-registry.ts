"use client";

import { clearPersistedDraftBook } from "@/components/dashboard/composer-draft-algebra";
import { clearCachedPinRecordsForUser } from "@/components/dashboard/channel-pins-client";
import { clearFlowChanges, flowChangesTabStorage } from "@/components/dashboard/flow-edit-outbox";
import { releaseMessageAttachmentMediaStores } from "@/components/dashboard/message-attachment-media-store";
import {
  CHANNEL_MENTION_CLEARED_STORAGE_PREFIX,
  CHANNEL_READ_COUNTS_STORAGE_PREFIX,
  WORKING_SPACE_STORAGE_PREFIX,
} from "@/components/dashboard/workspace-shell-constants";
import { browserTailCacheNamespace } from "@/components/dashboard/workspace-shell-helpers";
import { faceDirectory } from "@/lib/faces/face-directory";
import {
  clearCachedPagePresentationData,
  closeCachedPagePresentationStore,
} from "@/lib/pages/page-presentation-cache";
import { clearProductMessageAttachmentMediaCache } from "@/lib/relay-v2/product-message-attachment-media";
import { ProductTailCacheStore } from "@/lib/relay-v2/product-tail-cache-store";
import { postSharedWorkspaceControlEvent } from "@/lib/relay-v2/shared-workspace-broadcast";
import { listScopedStorageKeys, removeScopedStorage } from "@/lib/user-space-local-state";

/**
 * Single registry of every client-side persistence prefix that holds user or
 * workspace state (Guardrail P0#1: Fail-Closed Client Persistence & Account Switching).
 */
export const CLIENT_USER_LOCAL_STORAGE_PREFIXES = [
  WORKING_SPACE_STORAGE_PREFIX,
  "xmatrix:last-conversation:",
  CHANNEL_READ_COUNTS_STORAGE_PREFIX,
  CHANNEL_MENTION_CLEARED_STORAGE_PREFIX,
  "xmatrix.faces.v1:",
] as const;

const USER_SPACE_LOCAL_STATE_PREFIX = "xmatrix:user-space:";
const SETUP_INTENT_SESSION_KEY = "xmatrix:setup-intent";

/**
 * Synchronously purges all localStorage / sessionStorage mirrors and in-memory
 * singletons for `userId` (or all known user namespaces when `userId` is omitted).
 * Safe to invoke inside React render transitions (`XMatrixQueryProvider`) before
 * the next account's tree mounts.
 */
export function purgeSyncClientUserStorage(userId?: string | null): void {
  const target = userId?.trim() || null;
  ProductTailCacheStore.clearStartupMirrors(target);
  clearPersistedDraftBook(target);
  clearCachedPinRecordsForUser(target);
  faceDirectory.clear();
  closeCachedPagePresentationStore();
  releaseMessageAttachmentMediaStores();

  for (const prefix of CLIENT_USER_LOCAL_STORAGE_PREFIXES) {
    if (target) {
      removeScopedStorage(`${prefix}${target}`);
      for (const key of listScopedStorageKeys(`${prefix}${target}:`)) {
        removeScopedStorage(key);
      }
    } else {
      for (const key of listScopedStorageKeys(prefix)) {
        removeScopedStorage(key);
      }
    }
  }

  for (const key of listScopedStorageKeys(USER_SPACE_LOCAL_STATE_PREFIX)) {
    if (!target) {
      removeScopedStorage(key);
      continue;
    }
    try {
      const tuple = JSON.parse(key.slice(USER_SPACE_LOCAL_STATE_PREFIX.length)) as unknown;
      if (Array.isArray(tuple) && tuple[1] === target) {
        removeScopedStorage(key);
      }
    } catch {
      // Leave unrelated malformed keys untouched unless purging all accounts.
    }
  }

  try {
    flowChangesTabStorage()?.removeItem(SETUP_INTENT_SESSION_KEY);
  } catch {
    // sessionStorage may be disabled in sandboxed frames.
  }
}

/**
 * Durably purges every browser persistence layer (localStorage mirrors, sessionStorage,
 * IndexedDB product tail/page cache, flow edit outbox, attachment media cache, and
 * cross-tab broadcast) for `userId`.
 */
export async function purgeAllClientDeviceData(
  userId?: string | null,
  options: { broadcast?: boolean; activeStore?: ProductTailCacheStore | null } = {},
): Promise<void> {
  const target = userId?.trim() || null;
  purgeSyncClientUserStorage(target);
  if (target && options.broadcast !== false) {
    postSharedWorkspaceControlEvent(browserTailCacheNamespace(target), {
      type: "account-purge",
      userId: target,
    });
  }
  await Promise.allSettled([
    options.activeStore
      ? options.activeStore.clearAll()
      : clearCachedPagePresentationData(target),
    clearFlowChanges(target),
    clearProductMessageAttachmentMediaCache(),
  ]);
}
