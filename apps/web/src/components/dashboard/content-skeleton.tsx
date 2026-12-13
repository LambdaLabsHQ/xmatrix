"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { setBounded } from "@/lib/bounded-collection";
import { cn } from "@/lib/utils";
import { ListSectionHeading, RECENT_SECTION } from "./list-section-heading";
import {
  CHANNEL_CHAT_ROW_CLASS_NAME,
  CHANNEL_ROW_HASH_CLASS_NAME,
  CHANNEL_ROW_NAME_CLASS_NAME,
  CHANNEL_ROW_PREVIEW_CLASS_NAME,
  CHANNEL_ROW_PREVIEW_LINE_CLASS_NAME,
  CHANNEL_ROW_TIME_CLASS_NAME,
  CHANNEL_ROW_TITLE_CLASS_NAME,
  CHANNEL_ROW_TITLE_LINE_CLASS_NAME,
  LIST_ROW_CLASS_NAME,
  LIST_ROW_COPY_CLASS_NAME,
  LIST_ROW_LEADING_CLASS_NAME,
  LIST_ROW_LEADING_TWO_LINE_CLASS_NAME,
  LIST_ROW_META_CLASS_NAME,
  LIST_ROW_TITLE_CLASS_NAME,
  LIST_ROW_TITLE_LINE_CLASS_NAME,
  LIST_SKELETON_ICON_MARK_CLASS_NAME,
  UNIFIED_FLOW_ROW_CLASS_NAME,
} from "./row-frames";

const LINE_WIDTHS = ["long", "medium"] as const;
const LIST_SKELETON_ROWS = [
  ["9rem", "62%"],
  ["6.5rem", "44%"],
  ["10.5rem", "70%"],
  ["7.5rem", "38%"],
  ["8.5rem", "56%"],
  ["6rem", "48%"],
  ["9.5rem", "66%"],
  ["7rem", "40%"],
] as const;

/** Inline bar occupying the text slot of its host line without altering line height. */
export function SkeletonBar({
  width,
  className,
}: {
  width?: string;
  className?: string;
}) {
  return (
    <span
      className={cn("app-skeleton-bar", className)}
      style={width ? { width } : undefined}
      aria-hidden="true"
    />
  );
}

/** Matte circular placeholder matching an avatar or round badge slot. */
export function SkeletonCircle({ className }: { className?: string }) {
  return <span className={cn("app-skeleton-circle rounded-full!", className)} aria-hidden="true" />;
}

/** Stacked text bars for a panel that has nothing to show yet. */
export function ContentSkeleton({
  label,
  lines = 4,
  className,
}: {
  label: string;
  lines?: number;
  className?: string;
}) {
  return (
    <div className={cn("app-content-skeleton flex flex-col gap-[0.65rem]", className)} role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className="app-content-skeleton-line h-[0.625rem] max-w-full data-[width=long]:w-[min(100%,18rem)] data-[width=medium]:w-[min(72%,13rem)] data-[width=short]:w-[min(42%,8rem)]"
          data-width={index === lines - 1 ? "short" : LINE_WIDTHS[index % LINE_WIDTHS.length]}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

/** Placeholder rows inside a list row's own boxes (row-frames): only the
 *  mark, the title and the line under it are bars. `mark={false}` for rows
 *  that are text alone. Outside a list column, zero the row's insets. */
export function ListSkeleton({
  label,
  rows = 4,
  mark = true,
  className,
}: {
  label: string;
  rows?: number;
  mark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("app-list-skeleton pointer-events-none", className)} role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => {
        const [title, meta] = LIST_SKELETON_ROWS[index % LIST_SKELETON_ROWS.length];
        return (
          <div key={index} className={LIST_ROW_CLASS_NAME} aria-hidden="true">
            {mark && (
              <span className={cn(LIST_ROW_LEADING_CLASS_NAME, LIST_ROW_LEADING_TWO_LINE_CLASS_NAME)}>
                <span className={LIST_SKELETON_ICON_MARK_CLASS_NAME} />
              </span>
            )}
            <span className={LIST_ROW_COPY_CLASS_NAME}>
              <span className={LIST_ROW_TITLE_LINE_CLASS_NAME}>
                <span className={LIST_ROW_TITLE_CLASS_NAME}><SkeletonBar width={title} /></span>
              </span>
              <span className={LIST_ROW_META_CLASS_NAME}><SkeletonBar width={meta} /></span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** A fast empty fetch should not paint a skeleton. Under this, the skeleton
 *  appears after the content would already have arrived, so the flash is the
 *  slower experience. */
export const EMPTY_SURFACE_SKELETON_DELAY_MS = 300;

/** True only after an empty surface has stayed empty and loading past the delay.
 *  Starts false so the first paint matches the server and a sub-delay fetch
 *  never shows the skeleton. */
export function useEmptySurfaceSkeleton(
  emptyAndLoading: boolean,
  delayMs = EMPTY_SURFACE_SKELETON_DELAY_MS,
): boolean {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!emptyAndLoading) {
      setShow(false);
      return;
    }
    const timer = window.setTimeout(() => setShow(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [emptyAndLoading, delayMs]);
  return show;
}

/** The conversation list while its catalog is still arriving: placeholder
 *  rows inside a conversation row's own boxes (row-frames). Only the name,
 *  the time and the preview are bars. The section heading keeps its place but
 *  is not shown: which sections the list has is part of what has not arrived
 *  yet, and the rows must not move when it does. */
export function ChannelListSkeleton({
  label = "Loading channels",
  rows = LIST_SKELETON_ROWS.length,
  unifiedDesktop = false,
}: {
  label?: string;
  rows?: number;
  unifiedDesktop?: boolean;
}) {
  return (
    <div className="app-list-skeleton pointer-events-none" role="status" aria-label={label}>
      <div aria-hidden="true">
        {!unifiedDesktop && (
          <div className="invisible">
            <ListSectionHeading {...RECENT_SECTION} />
          </div>
        )}
        {LIST_SKELETON_ROWS.slice(0, rows).map(([title, preview], index) => (
          <div key={index} className={cn(CHANNEL_CHAT_ROW_CLASS_NAME, unifiedDesktop && UNIFIED_FLOW_ROW_CLASS_NAME, "flex w-full")}>
            <span className={CHANNEL_ROW_TITLE_LINE_CLASS_NAME}>
              <span className={CHANNEL_ROW_TITLE_CLASS_NAME}>
                {!unifiedDesktop && <span className={CHANNEL_ROW_HASH_CLASS_NAME}>#</span>}
                <span className={CHANNEL_ROW_NAME_CLASS_NAME}><span className="app-skeleton-bar" style={{ width: title }} /></span>
              </span>
              <span className={CHANNEL_ROW_TIME_CLASS_NAME}><span className="app-skeleton-bar" style={{ width: "1.25rem" }} /></span>
            </span>
            <span className={CHANNEL_ROW_PREVIEW_LINE_CLASS_NAME}>
              <span className={CHANNEL_ROW_PREVIEW_CLASS_NAME}><span className="app-skeleton-bar" style={{ width: preview }} /></span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A matte block in the shape of the thing that is still loading. No icon. */
export function MediaSkeleton({
  label,
  className,
  announce = true,
}: {
  label?: string;
  className?: string;
  announce?: boolean;
}) {
  return (
    <span
      className={cn("app-media-skeleton min-h-24 w-full", className)}
      {...(announce && label
        ? { role: "status" as const, "aria-label": label }
        : { "aria-hidden": true as const })}
    />
  );
}

/**
 * An image that occupies its box with a skeleton until pixels arrive.
 * The element stays invisible while loading so the browser's broken-image
 * glyph never flashes in its place.
 */
/* Faces this document has already shown, held so the browser keeps them
   decoded. An unmounted <img> lets its image be collected, and the next mount
   (opening another Channel) must fetch it again — a network round trip for
   revalidated static icons — behind a skeleton. A held image stays in the
   memory cache, so a remount is complete before its first paint. Faces are
   few and small; attachments do not ask to be retained. */
const RETAINED_IMAGES_LIMIT = 200;
const MOBILE_RETAINED_IMAGES_LIMIT = 48;
const retainedImages = new Map<string, HTMLImageElement>();

function retainedImagesBudget(): number {
  return typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false)
    ? MOBILE_RETAINED_IMAGES_LIMIT
    : RETAINED_IMAGES_LIMIT;
}

/** Local `blob:` and `data:` image URLs already live in browser memory — never flash a network skeleton over them. */
function isLocalInstantImageSrc(src: string): boolean {
  return src.startsWith("blob:") || src.startsWith("data:");
}

export function LoadingImage({
  src,
  alt,
  className,
  skeletonClassName,
  fallback,
  announce = true,
  retain = false,
  draggable,
  referrerPolicy,
  onContextMenu,
}: {
  src: string;
  alt: string;
  className?: string;
  skeletonClassName?: string;
  fallback?: ReactNode;
  announce?: boolean;
  /** Keep the loaded image decoded for the rest of the session (avatars). */
  retain?: boolean;
  draggable?: boolean;
  referrerPolicy?: "no-referrer" | "origin";
  onContextMenu?: (event: MouseEvent<HTMLImageElement>) => void;
}) {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const instantLocal = isLocalInstantImageSrc(src);
  const [phase, setPhase] = useState<"loading" | "ready" | "failed">(
    () => (instantLocal || retainedImages.has(src)) ? "ready" : "loading"
  );
  const loaded = (image: HTMLImageElement) => {
    setPhase("ready");
    if (retain) setBounded(retainedImages, src, image, retainedImagesBudget());
  };

  useEffect(() => {
    if (isLocalInstantImageSrc(src)) {
      setPhase("ready");
      return;
    }
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      setPhase("ready");
      return;
    }
    setPhase(retainedImages.has(src) ? "ready" : "loading");
  }, [src]);

  if (!src) {
    return (
      <MediaSkeleton
        label="Loading image"
        className={cn("app-media-skeleton-image aspect-square min-h-0", skeletonClassName)}
        announce={announce}
      />
    );
  }

  return (
    <span className="app-loading-image relative block size-full max-w-full has-[>.app-media-skeleton]:h-auto [&>.app-media-skeleton-image]:max-h-[min(18rem,70vh)]">
      {phase === "loading" && (
        <MediaSkeleton
          label="Loading image"
          className={cn(skeletonClassName ?? "app-media-skeleton-image aspect-square min-h-0")}
          announce={announce}
        />
      )}
      {phase === "failed" ? (
        <span className="app-loading-image-fallback flex size-full items-center justify-center">
          {fallback ?? <span className="app-media-unavailable flex min-h-24 w-full items-center justify-center p-3 text-center text-sm text-muted-foreground" role="status">Attachment unavailable</span>}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- Relay, attachment, and local object URLs are not static assets.
        <img
          ref={(node) => {
            imageRef.current = node;
            if (node?.complete && node.naturalWidth > 0) loaded(node);
          }}
          src={src}
          alt={phase === "ready" ? alt : ""}
          loading={retain || instantLocal ? "eager" : "lazy"}
          decoding={instantLocal ? "sync" : "async"}
          draggable={draggable}
          referrerPolicy={referrerPolicy}
          onContextMenu={onContextMenu}
          className={cn(className, phase !== "ready" && "app-loading-image-pending pointer-events-none! absolute! inset-0! m-0! size-full! max-h-none! text-transparent! opacity-0!")}
          onLoad={(event) => loaded(event.currentTarget)}
          onError={() => setPhase("failed")}
        />
      )}
    </span>
  );
}
