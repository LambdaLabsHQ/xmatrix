"use client";

import { useEffect, useSyncExternalStore, type ComponentType } from "react";
import type {
  LiveBlockCaretTarget,
  LiveBlockCommitMeta,
  LiveBlockCompletionContext,
  LiveBlockCrdtSessionConfig,
  LiveBlockEditorProps,
} from "./live-block-editor";

export type {
  LiveBlockCaretTarget,
  LiveBlockCommitMeta,
  LiveBlockCompletionContext,
  LiveBlockCrdtSessionConfig,
  LiveBlockEditorProps,
};

type LiveBlockEditorModule = typeof import("./live-block-editor");

function createLiveBlockChunkLoader() {
  let loaded: ComponentType<LiveBlockEditorProps> | null = null;
  let pending: Promise<LiveBlockEditorModule> | null = null;
  const listeners = new Set<() => void>();

  return {
    preload(): Promise<LiveBlockEditorModule> {
      if (!pending) {
        pending = import("./live-block-editor")
          .then((mod) => {
            loaded = mod.LiveBlockEditor;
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
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isReady(): boolean {
      return loaded !== null;
    },
    getComponent(): ComponentType<LiveBlockEditorProps> | null {
      return loaded;
    },
  };
}

const liveBlockChunkLoader = createLiveBlockChunkLoader();

/** Begins fetching the ProseMirror/Yjs live block editor chunk ahead of first interaction. */
export function preloadLiveBlockEditor(): Promise<LiveBlockEditorModule> {
  return liveBlockChunkLoader.preload();
}

/**
 * Reactive readiness flag for the lazy `LiveBlockEditor` chunk.
 * Paired with `channelEditSurfaceMode` (`@xmatrix/core-mbt`) so clicking an
 * existing block never unmounts Read mode into a collapsed `min-h-[28px]` stub
 * while the editor chunk is still loading.
 */
export function useLiveBlockEditorReady(): boolean {
  return useSyncExternalStore(
    liveBlockChunkLoader.subscribe,
    liveBlockChunkLoader.isReady,
    () => false,
  );
}

function useLiveBlockEditorComponent(): ComponentType<LiveBlockEditorProps> | null {
  return useSyncExternalStore(
    liveBlockChunkLoader.subscribe,
    liveBlockChunkLoader.getComponent,
    () => null,
  );
}

/**
 * Synchronously mounts the preloaded `LiveBlockEditor` with zero React suspense
 * / `next/dynamic` placeholder frame once the chunk is ready.
 */
export function LazyLiveBlockEditor(props: LiveBlockEditorProps) {
  const Loaded = useLiveBlockEditorComponent();
  useEffect(() => {
    if (!Loaded) {
      void preloadLiveBlockEditor();
    }
  }, [Loaded]);

  if (!Loaded) {
    return (
      <div
        className="app-live-block-editor min-h-[28px] outline-none pb-0"
        data-live-block-editor-loading="true"
        aria-hidden="true"
      />
    );
  }
  return <Loaded {...props} />;
}
