"use client";

import { useEffect, useSyncExternalStore, type ComponentType } from "react";

export interface SyncComponentLoader<TModule, TProps> {
  readonly preload: () => Promise<TModule>;
  readonly subscribe: (listener: () => void) => () => void;
  readonly isReady: () => boolean;
  readonly getComponent: () => ComponentType<TProps> | null;
}

/**
 * Shared synchronous chunk cache used by both `LazyLiveBlockEditor` and
 * `LazyDocumentEditor` so once a ProseMirror/Yjs editor bundle is preloaded,
 * subsequent mounts render on Frame 0 with zero `next/dynamic` or Suspense frame.
 */
export function createSyncComponentLoader<TModule, TProps>(
  loadModule: () => Promise<TModule>,
  pickComponent: (mod: TModule) => ComponentType<TProps>,
): SyncComponentLoader<TModule, TProps> {
  let loaded: ComponentType<TProps> | null = null;
  let pending: Promise<TModule> | null = null;
  const listeners = new Set<() => void>();

  return {
    preload(): Promise<TModule> {
      if (!pending) {
        pending = loadModule()
          .then((mod) => {
            loaded = pickComponent(mod);
            for (const listener of listeners) listener();
            return mod;
          })
          .catch((error) => {
            pending = null;
            throw error;
          });
      }
      return pending;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    isReady: () => loaded !== null,
    getComponent: () => loaded,
  };
}

/** Reactive readiness hook backed by a `SyncComponentLoader`. */
export function useSyncComponentReady<TModule, TProps>(
  loader: SyncComponentLoader<TModule, TProps>,
): boolean {
  return useSyncExternalStore(loader.subscribe, loader.isReady, () => false);
}

/** Subscribes to the cached component and triggers preloading on first mount if needed. */
export function useLoadedSyncComponent<TModule, TProps>(
  loader: SyncComponentLoader<TModule, TProps>,
): ComponentType<TProps> | null {
  const Loaded = useSyncExternalStore(loader.subscribe, loader.getComponent, () => null);
  useEffect(() => {
    if (!Loaded) {
      void loader.preload().catch(() => undefined);
    }
  }, [Loaded, loader]);
  return Loaded;
}
