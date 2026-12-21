"use client";

import {
  createSyncComponentLoader,
  useLoadedSyncComponent,
  useSyncComponentReady,
} from "@/components/document/sync-component-loader";
import { cn } from "@/lib/utils";
import { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS } from "./document-prose-typography";
import { RICH_MESSAGE_CLASS_NAME, TAIL_ATTACHMENT_ROW_CLASS_NAME, TAIL_TOUCH_ATTACHMENT_CLASS_NAME } from "./row-frames";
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
    // A phone opens at the bottom of the document. Reserve the same line
    // and attachment row as the mounted editor before measuring its tail.
    if (props.mode === "insert" && (props.showAttachButton ?? true) && (props.onUploadFile || props.onUploadImage)) {
      return (
        <div data-live-block-editor-loading="true" aria-hidden="true">
          <div className={cn(LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS, RICH_MESSAGE_CLASS_NAME)}><p><br /></p></div>
          <div className={cn("flex", TAIL_ATTACHMENT_ROW_CLASS_NAME, props.showAttachButton !== true && TAIL_TOUCH_ATTACHMENT_CLASS_NAME)} />
        </div>
      );
    }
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
