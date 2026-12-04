"use client";

import dynamic from "next/dynamic";
import type {
  LiveBlockCaretTarget,
  LiveBlockCommitMeta,
  LiveBlockCompletionContext,
  LiveBlockCrdtSessionConfig,
  LiveBlockEditorProps,
  LiveBlockPromotionHandoff,
} from "./live-block-editor";

export type {
  LiveBlockCaretTarget,
  LiveBlockCommitMeta,
  LiveBlockCompletionContext,
  LiveBlockCrdtSessionConfig,
  LiveBlockEditorProps,
  LiveBlockPromotionHandoff,
};

/** Begins fetching the ProseMirror/Yjs live block editor chunk ahead of first interaction. */
export function preloadLiveBlockEditor(): Promise<typeof import("./live-block-editor")> {
  return import("./live-block-editor");
}

export const LazyLiveBlockEditor = dynamic<LiveBlockEditorProps>(
  () => preloadLiveBlockEditor().then((module) => module.LiveBlockEditor),
  {
    ssr: false,
    loading: () => (
      <div
        className="app-live-block-editor min-h-[28px] outline-none pb-0"
        data-live-block-editor-loading="true"
        aria-hidden="true"
      />
    ),
  },
);
