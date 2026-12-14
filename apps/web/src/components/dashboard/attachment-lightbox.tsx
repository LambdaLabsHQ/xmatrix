"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import { useScopedEffect, useScopedLayoutEffect } from "@/lib/lifecycle/use-scope";
import { cn } from "@/lib/utils";
import { MediaSkeleton } from "./content-skeleton";
import { SLIDE_GAP, ZOOM_STEP, createImageViewer, type GalleryImage, type ImageViewerState } from "./image-viewer-controller";

export type { GalleryImage } from "./image-viewer-controller";

export const LIGHTBOX_BUTTON_CLASS =
  "flex items-center justify-center rounded-full! bg-black/55 text-white shadow-none backdrop-blur-none [mask-image:none]! [clip-path:none]! transition hover:bg-black/75";

/** Returns true when a keydown event is an unmodified Ctrl/Cmd+C outside editable inputs. */
export function isLightboxCopyImageShortcut(event: KeyboardEvent): boolean {
  if ((event.key !== "c" && event.key !== "C") || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
    return false;
  }
  return !(event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']"));
}

export function AttachmentLightbox({
  label, onRequestClose, actions, fullBleed = false, rootRef, backdropRef, chromeRef, children,
}: {
  label: string;
  onRequestClose: () => void;
  actions?: ReactNode;
  fullBleed?: boolean;
  rootRef?: Ref<HTMLDivElement>;
  backdropRef?: Ref<HTMLDivElement>;
  chromeRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  if (typeof document === "undefined") return null;
  const contain = (event: SyntheticEvent) => event.stopPropagation();
  const closeOnSurround = (event: SyntheticEvent) => {
    event.stopPropagation();
    if (!fullBleed && event.target === event.currentTarget) onRequestClose();
  };
  return createPortal(
    <div ref={rootRef} className="app-attachment-lightbox fixed inset-0 z-50 flex items-center justify-center p-3 text-white shadow-none [mask-image:none]! [clip-path:none]! sm:p-5"
      role="presentation" onMouseDown={closeOnSurround} onClick={contain} onPointerDown={contain} onPointerUp={contain}
      onTouchStart={contain} onTouchMove={contain} onTouchEnd={contain} onWheel={contain} onContextMenu={contain}
      onKeyDown={(event) => {
        contain(event);
        if (!fullBleed && event.key === "Escape") { event.preventDefault(); onRequestClose(); }
      }}>
      <div ref={backdropRef} aria-hidden="true" className="app-attachment-lightbox-backdrop pointer-events-none absolute inset-0 bg-black/40 backdrop-blur-[18px] [contain:strict] will-change-[opacity] max-md:bg-black/88 max-md:backdrop-blur-none pointer-coarse:bg-black/88 pointer-coarse:backdrop-blur-none" />
      <div role="dialog" aria-modal="true" aria-label={label} onMouseDown={closeOnSurround}
        className={cn("app-attachment-lightbox-dialog flex items-center justify-center overflow-visible! rounded-none! shadow-none backdrop-blur-none [mask-image:none]! [clip-path:none]!",
          fullBleed ? "absolute inset-0" : "relative h-full max-h-[94dvh] w-full max-w-[96vw] flex-col")}>
        {children}
        <div ref={chromeRef} className={cn("app-attachment-lightbox-chrome pointer-events-none absolute z-20 will-change-[opacity] *:pointer-events-auto",
          fullBleed ? "inset-3 sm:inset-5" : "inset-0")}>
          <button type="button" title="Close attachment" aria-label="Close attachment" autoFocus onClick={onRequestClose}
            className={cn("app-attachment-lightbox-close absolute right-1 top-1 size-10", LIGHTBOX_BUTTON_CLASS)}>
            <X className="size-5" />
          </button>
          {actions}
        </div>
      </div>
    </div>,
    document.body,
  );
}

type Slide = { key: string; image: GalleryImage; offset: -1 | 0 | 1 };

function gallerySlides(images: readonly GalleryImage[], index: number): Slide[] {
  const count = images.length;
  const current = images[index];
  if (!current) return [];
  if (count === 1) return [{ key: current.id, image: current, offset: 0 }];
  const previous = images[(index - 1 + count) % count];
  const next = images[(index + 1) % count];
  const twin = count === 2;
  return [
    { key: twin ? `previous:${previous.id}` : previous.id, image: previous, offset: -1 },
    { key: current.id, image: current, offset: 0 },
    { key: twin ? `next:${next.id}` : next.id, image: next, offset: 1 },
  ];
}

function GallerySlide({ slide, current, zoomed, register, onReady }: {
  slide: Slide;
  current: boolean;
  zoomed: boolean;
  register: (key: string, element: HTMLImageElement | null) => void;
  onReady: (key: string) => void;
}) {
  const { key, image, offset } = slide;
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [loadState, setLoadState] = useState<{ src: string | undefined; phase: "loading" | "ready" | "failed" }>({
    src: image.src, phase: "loading",
  });
  const phase = loadState.src === image.src ? loadState.phase : "loading";
  const setImage = useCallback((el: HTMLImageElement | null) => { imageRef.current = el; register(key, el); }, [key, register]);

  useLayoutEffect(() => {
    const el = imageRef.current;
    if (phase === "loading" && el?.complete && el.naturalWidth > 0) setLoadState({ src: image.src, phase: "ready" });
  }, [phase, image.src]);

  useLayoutEffect(() => { if (phase === "ready" && current) onReady(key); }, [phase, current, key, onReady]);

  return (
    <div className={cn("app-image-viewer-slide absolute inset-0 flex items-center justify-center overflow-hidden p-3 sm:p-5", current && "z-[1]")}
      style={offset === 0 ? undefined : { transform: `translate3d(calc(${offset} * (100% + ${SLIDE_GAP}px)), 0, 0)` }}
      aria-hidden={current ? undefined : true}>
      {phase === "loading" && <MediaSkeleton label="Loading image" announce={current} className="app-media-skeleton-stage h-[min(64vh,28rem)] min-h-0 w-[min(72vw,40rem)]" />}
      {phase === "failed" ? (
        <span className="app-media-unavailable flex min-h-24 w-full items-center justify-center p-3 text-center text-sm text-white" role="status">Attachment unavailable</span>
      ) : image.src ? (
        // eslint-disable-next-line @next/next/no-img-element -- Attachments are user-provided object and data URLs.
        <img ref={setImage} src={image.src} alt={phase === "ready" ? image.name : ""} draggable={false} decoding={current ? "sync" : "async"}
          onLoad={() => setLoadState({ src: image.src, phase: "ready" })}
          onError={() => setLoadState({ src: image.src, phase: "failed" })}
          className={cn("app-attachment-lightbox-image block max-h-full max-w-full select-none overflow-visible! rounded-none! bg-transparent object-contain shadow-none! backdrop-blur-none [mask-image:none]!",
            current && !zoomed && "cursor-zoom-in", phase !== "ready" && "app-loading-image-pending pointer-events-none! absolute! inset-0! m-0! size-full! max-h-none! text-transparent! opacity-0!")} />
      ) : null}
    </div>
  );
}

export function ImageGalleryLightbox({
  images, activeId, onActiveChange, onClose, originFor, actions,
}: ImageViewerState & { actions?: ReactNode }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const chromeRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const live = useRef<ImageViewerState>({ images, activeId, onActiveChange, onClose, originFor });
  const [imageElements] = useState(() => new Map<string, HTMLImageElement>());
  const [zoom, setZoom] = useState({ zoomed: false, percent: 100 });
  const [viewer] = useState(() => createImageViewer({
    viewport: () => viewportRef.current,
    track: () => trackRef.current,
    backdrop: () => backdropRef.current,
    chrome: () => chromeRef.current,
    images: imageElements,
    state: () => live.current,
    zoomChanged: setZoom,
  }));

  useLayoutEffect(() => { live.current = { images, activeId, onActiveChange, onClose, originFor }; });
  useLayoutEffect(() => { viewer.activeChanged(); }, [activeId, viewer]);
  useScopedLayoutEffect("visit", "image-viewer-life", (scope) => {
    viewer.mounted();
    scope.defer(() => viewer.dispose());
  }, [viewer]);

  useScopedEffect("visit", "image-gallery-lightbox", (scope) => {
    const root = rootRef.current;
    const viewport = viewportRef.current;
    if (!root || !viewport) return;
    const holdTouch = (e: TouchEvent) => e.preventDefault();
    scope.listen(viewport, "pointerdown", viewer.pointerDown);
    scope.listen(viewport, "pointermove", viewer.pointerMove);
    scope.listen(viewport, "pointerup", viewer.pointerUp);
    scope.listen(viewport, "pointercancel", viewer.pointerCancel);
    scope.listen(viewport, "touchmove", holdTouch as EventListener, { passive: false });
    scope.listen(root, "wheel", viewer.wheel, { passive: false });
    scope.listen(root, "gesturestart", viewer.safariGestureStart);
    scope.listen(root, "gesturechange", viewer.safariGestureChange);
    scope.listen(root, "gestureend", viewer.safariGestureEnd);
    scope.listen(document, "keydown", viewer.keyDown, true);
    const resize = new ResizeObserver(() => viewer.resized());
    resize.observe(viewport);
    scope.defer(() => resize.disconnect());
  }, [viewer]);

  const register = useCallback((key: string, el: HTMLImageElement | null) => {
    if (el) imageElements.set(key, el);
    else imageElements.delete(key);
  }, [imageElements]);

  const index = Math.max(0, images.findIndex((i) => i.id === activeId));
  const count = images.length;
  const slides = gallerySlides(images, index);

  return (
    <AttachmentLightbox label={images[index]?.name ?? "Image"} onRequestClose={viewer.requestClose} fullBleed
      rootRef={rootRef} backdropRef={backdropRef} chromeRef={chromeRef}
      actions={
        <>
          {actions}
          {count > 1 && (
            <>
              <button type="button" title="Previous image" aria-label="Previous image" onClick={() => viewer.navigate(-1)}
                className={cn("app-attachment-lightbox-previous absolute left-1 top-1/2 size-11 -translate-y-1/2", LIGHTBOX_BUTTON_CLASS)}>
                <ChevronLeft className="size-6" />
              </button>
              <button type="button" title="Next image" aria-label="Next image" onClick={() => viewer.navigate(1)}
                className={cn("app-attachment-lightbox-next absolute right-1 top-1/2 size-11 -translate-y-1/2", LIGHTBOX_BUTTON_CLASS)}>
                <ChevronRight className="size-6" />
              </button>
            </>
          )}
          <div className={cn(
            "app-image-viewer-toolbar absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/55 p-1 text-xs font-bold text-white shadow-lg",
            count < 2 && "pointer-coarse:hidden",
          )}>
            <div className="flex items-center gap-0.5 pointer-coarse:hidden">
              <button type="button" title="Zoom out" aria-label="Zoom out" disabled={!zoom.zoomed} onClick={() => viewer.zoomBy(1 / ZOOM_STEP)}
                className="flex size-8 items-center justify-center rounded-full transition hover:bg-white/15 disabled:pointer-events-none disabled:opacity-40">
                <Minus className="size-4" />
              </button>
              <button type="button" title={zoom.zoomed ? "Fit to screen" : "Actual size"}
                aria-label={zoom.zoomed ? `Zoom ${zoom.percent}%, fit to screen` : `Zoom ${zoom.percent}%, actual size`}
                onClick={viewer.toggleActualSize} className="h-8 min-w-14 rounded-full px-2 tabular-nums transition hover:bg-white/15">
                {zoom.percent}%
              </button>
              <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => viewer.zoomBy(ZOOM_STEP)}
                className="flex size-8 items-center justify-center rounded-full transition hover:bg-white/15">
                <Plus className="size-4" />
              </button>
            </div>
            {count > 1 && <span className="app-image-viewer-count px-2.5 tabular-nums">{index + 1} / {count}</span>}
          </div>
        </>
      }>
      <div ref={viewportRef} className={cn("app-attachment-lightbox-zoom fixed inset-0 overflow-hidden [contain:layout_style] touch-none select-none shadow-none backdrop-blur-none [mask-image:none]! [clip-path:none]!", zoom.zoomed && "cursor-grab active:cursor-grabbing")}>
        <div ref={trackRef} className="app-image-viewer-track absolute inset-0">
          {slides.map((slide) => (
            <GallerySlide key={slide.key} slide={slide} current={slide.offset === 0} zoomed={zoom.zoomed} register={register} onReady={viewer.imageReady} />
          ))}
        </div>
      </div>
    </AttachmentLightbox>
  );
}
