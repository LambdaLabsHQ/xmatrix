"use client";

import type { PageEditorProps } from "@/components/pages/page-editor";
import { createSyncComponentLoader, useLoadedSyncComponent } from "./sync-component-loader";

type PageEditorModule = typeof import("@/components/pages/page-editor");

const documentEditorLoader = createSyncComponentLoader<PageEditorModule, PageEditorProps>(
  () => import("@/components/pages/page-editor"),
  (mod) => mod.PageEditor,
);

/** Preloads the unified document editor chunk ahead of first interaction. */
export function preloadDocumentEditor(): Promise<PageEditorModule> {
  return documentEditorLoader.preload();
}

/**
 * Synchronously mounts the preloaded document editor with zero `next/dynamic`
 * or React Suspense frame once the chunk is cached (matching `LazyLiveBlockEditor`).
 */
export function LazyDocumentEditor(props: PageEditorProps) {
  const Loaded = useLoadedSyncComponent(documentEditorLoader);
  if (!Loaded) return null;
  return <Loaded {...props} />;
}
