import {
  defaultDeleteFilter,
  defaultProtectedNodes,
  ySyncPluginKey,
} from "y-prosemirror";
import * as Y from "yjs";

/**
 * Shared `Y.UndoManager` factory for collaborative ProseMirror editors (Pages
 * and Channel live blocks). Ensures consistent `ySyncPluginKey` origin scoping,
 * `addToHistory !== false` filtering, and `defaultProtectedNodes` delete safety.
 */
export function createSharedYjsUndoManager(
  fragment: Y.XmlFragment,
  options?: { readonly captureTimeout?: number },
): Y.UndoManager {
  return new Y.UndoManager(fragment, {
    ...(options?.captureTimeout !== undefined ? { captureTimeout: options.captureTimeout } : {}),
    trackedOrigins: new Set<unknown>([ySyncPluginKey]),
    captureTransaction: (transaction) => transaction.meta.get("addToHistory") !== false,
    deleteFilter: (item) => defaultDeleteFilter(item, defaultProtectedNodes),
  });
}
