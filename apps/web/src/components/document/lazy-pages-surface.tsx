"use client";

import type { ComponentProps } from "react";
import { PageDocumentSkeleton } from "@/components/dashboard/view-skeletons";
import { createSyncComponentLoader, useLoadedSyncComponent } from "./sync-component-loader";

type PagesViewModule = typeof import("@/components/pages/pages-view");
export type PagesSurfaceProps = ComponentProps<PagesViewModule["PagesSurface"]>;

const pagesSurfaceLoader = createSyncComponentLoader<PagesViewModule, PagesSurfaceProps>(
  () => import("@/components/pages/pages-view"),
  (mod) => mod.PagesSurface,
);

/** Preloads the PagesSurface chunk ahead of first click so opening a Memory page renders on Frame 0. */
export function preloadPagesSurface(): Promise<PagesViewModule> {
  return pagesSurfaceLoader.preload();
}

/**
 * Synchronously mounts the preloaded `PagesSurface` with zero `next/dynamic` or React Suspense
 * frame once cached, falling back to `PageDocumentSkeleton` only on an uncached cold open.
 */
export function LazyPagesSurface(props: PagesSurfaceProps) {
  const Loaded = useLoadedSyncComponent(pagesSurfaceLoader);
  if (!Loaded) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <PageDocumentSkeleton />
      </div>
    );
  }
  return <Loaded {...props} />;
}
