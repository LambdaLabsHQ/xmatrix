"use client";

import {
  createSyncComponentLoader,
  useLoadedSyncComponent,
  useSyncComponentReady,
} from "@/components/document/sync-component-loader";
import type {
  LiveBlockCaretTarget,
  LiveBlockCommitMeta,
  LiveBlockCompletionContext,
  LiveBlockCrdtSessionConfig,
  LiveBlockEditorProps,
  LiveBlockUploadHandle,
} from "./live-block-editor";

export type {
  LiveBlockCaretTarget,
  LiveBlockCommitMeta,
  LiveBlockCompletionContext,
  LiveBlockCrdtSessionConfig,
  LiveBlockEditorProps,
  LiveBlockUploadHandle,
};

type LiveBlockEditorModule = typeof import("./live-block-editor");

const liveBlockChunkLoader = createSyncComponentLoader<LiveBlockEditorModule, LiveBlockEditorProps>(
  () => import("./live-block-editor"),
  (mod) => mod.LiveBlockEditor,
);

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
  return useSyncComponentReady(liveBlockChunkLoader);
}

/**
 * Synchronously mounts the preloaded `LiveBlockEditor` with zero React suspense
 * / `next/dynamic` placeholder frame once the chunk is ready.
 */
export function LazyLiveBlockEditor(props: LiveBlockEditorProps) {
  const Loaded = useLoadedSyncComponent(liveBlockChunkLoader);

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
