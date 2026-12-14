import {
  channelEditMediaFrameMode,
  channelEditMediaSurfaceState,
  type ChannelEditMediaSurfaceState,
  tableCanScrollHorizontally,
  tableClampScrollLeft,
  tableRevealCaretScroll,
  tableScrollWrapperTabIndex,
} from "@xmatrix/core-mbt";
import { parseMarkdown } from "@xmatrix/protocol";
import type { Nodes } from "mdast";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "prosemirror-view";
import { codeLanguageLabel } from "./code-highlight";
import { codeBlockFoldKey, type DocumentBlockFoldStore } from "@/components/document/block-fold-store";
import {
  hydrateMermaidCanvasElement,
  isMermaidLanguage,
  normalizeMermaidSource,
} from "@/components/document/mermaid-renderer";
import {
  CODE_BLOCK_CARD_BASE_CLASS,
  CODE_BLOCK_CARD_STANDALONE_RADIUS,
  CODE_BLOCK_CODE_BASE_CLASS,
  CODE_BLOCK_CODE_UNWRAPPED_CLASS,
  CODE_BLOCK_CODE_WRAPPED_CLASS,
  CODE_BLOCK_COLLAPSED_WRAP_CLASS,
  CODE_BLOCK_FADE_CLASS,
  CODE_BLOCK_MERMAID_CANVAS_CLASS,
  CODE_BLOCK_MERMAID_ERROR_CLASS,
  CODE_BLOCK_PRE_BASE_CLASS,
  CODE_BLOCK_PRE_PADDING_NORMAL,
  countCodeLines,
  createCodeBlockExpandDom,
  createCodeBlockHeaderDom,
  LONG_CODE_LINE_THRESHOLD,
  shouldCollapseLongCode,
  syncCodeBlockExpandDom,
  syncCodeBlockHeaderDom,
  type CodeBlockExpandDomRefs,
  type CodeBlockHeaderDomRefs,
} from "@/components/document/code-block-frame";
import {
  formatMediaDownloadProgress,
  MEDIA_DOWNLOAD_PROGRESS_BAR_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_DETAIL_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_HEADING_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_TRACK_CLASS,
  MEDIA_IMAGE_LOADING_LABEL,
  MEDIA_IMAGE_LOADING_SKELETON_CLASS,
  MEDIA_UNAVAILABLE_CLASS,
  MEDIA_UNAVAILABLE_TEXT,
  MEDIA_VIDEO_DOWNLOAD_LABEL,
  MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS,
  MESSAGE_MEDIA_REMOVE_BUTTON_CLASS,
  MESSAGE_MEDIA_UPLOAD_BAR_CLASS,
  MESSAGE_MEDIA_UPLOAD_OVERLAY_CLASS,
  MESSAGE_MEDIA_UPLOAD_PILL_CLASS,
  MESSAGE_MEDIA_UPLOAD_TRACK_CLASS,
  MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS,
  messageVideoAspectStyle,
  type MediaDownloadProgressSnapshot,
} from "./message-media-frame";

export interface LiveBlockImageProgress {
  readonly label: string;
  readonly pct: number;
  readonly measured: boolean;
}

export interface LiveBlockResolvedImage {
  readonly url?: string;
  readonly poster?: string;
  readonly name?: string;
  /** Same document frame for image tiles and video players. */
  readonly kind?: "image" | "video";
  readonly width?: number;
  readonly height?: number;
  readonly removable?: boolean;
  readonly progress?: LiveBlockImageProgress;
  readonly downloadProgress?: MediaDownloadProgressSnapshot;
  readonly loadFailed?: boolean;
}

export type LiveBlockMediaPortalTarget =
  | { readonly kind: "attachment"; readonly refId: string }
  | { readonly kind: "markdown_image"; readonly src: string; readonly alt: string };

export interface LiveBlockImageResolver {
  readonly resolve: (src: string) => LiveBlockResolvedImage | null;
  readonly onOpen?: (src: string) => void;
  readonly onRemove?: (src: string) => void;
  /** Called once decoded metadata arrives on a mounted preview `<video>` so no second decoder is needed. */
  readonly onVideoMetadata?: (src: string, dimensions: { width: number; height: number }) => void;
  /**
   * True when the host editor renders this existing committed attachment
   * through the exact same React renderer as Read mode (via portal).
   */
  readonly canRenderViaPortal?: (refId: string) => boolean;
  /**
   * True when the host editor renders this external markdown image (`https://...`)
   * through Read mode's exact `<MessageMarkdownImage>` component (via portal).
   */
  readonly canRenderMarkdownImageViaPortal?: (src: string) => boolean;
}

/**
 * Releases native WebKit/AVFoundation media decoder pipelines and frame buffers
 * before a `<video>`/`<audio>` element is removed from the DOM or its blob URL
 * is revoked. Detaching a `<video>` without clearing `src` and calling `load()`
 * leaves hardware decoder buffers alive on iOS WKWebView until lazy GC.
 */
export function releaseMediaElement(element: HTMLMediaElement | null | undefined): void {
  if (!element) return;
  try {
    element.pause?.();
  } catch {
    // Ignore pause errors in detached or synthetic environments.
  }
  element.removeAttribute?.("src");
  try {
    element.load?.();
  } catch {
    // Ignore load errors in detached or synthetic environments.
  }
}

export interface LiveBlockMediaPortalHost {
  readonly mount: (element: HTMLElement, target: LiveBlockMediaPortalTarget) => void;
  readonly unmount: (element: HTMLElement) => void;
}

export interface LiveBlockImageViewHandle {
  readonly refresh: () => void;
}

const ATTACHMENT_SRC_PATTERN = /^attachment:([^\s()]+)$/u;
const IMAGE_RING_RADIUS = 15;
const IMAGE_RING_CIRCUMFERENCE = 2 * Math.PI * IMAGE_RING_RADIUS;
const NATURAL_IMAGE_CLASS =
  "group/img message-markdown-image relative mt-2 inline-block max-w-full align-top [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary";

export function attachmentIdFromImageSrc(src: string): string | null {
  const match = ATTACHMENT_SRC_PATTERN.exec(src);
  return match ? match[1] ?? null : null;
}

/**
 * Collects all `attachment:<id>` references currently present as ProseMirror
 * `image` nodes inside `doc` (images and inlined videos share this path).
 */
export function inlineImageAttachmentIdsOfDoc(doc: DocNode): Set<string> {
  const ids = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name !== "image") return true;
    const id = attachmentIdFromImageSrc(String(node.attrs.src ?? ""));
    if (id) ids.add(id);
    return true;
  });
  return ids;
}

class LiveBlockImageNodeView implements NodeView, LiveBlockImageViewHandle {
  dom: HTMLElement;
  private node: DocNode;
  private view: EditorView;
  private getPos: () => number | undefined;
  private getResolver: () => LiveBlockImageResolver;
  private registry?: Set<LiveBlockImageViewHandle>;
  private portals?: LiveBlockMediaPortalHost;
  private portalKey: string | null = null;
  private mediaEl: HTMLImageElement | HTMLVideoElement | null = null;
  private openBtn: HTMLButtonElement | null = null;
  private lastUrl: string | undefined = undefined;
  private lastFallbackText: string | undefined = undefined;
  private lastSurfaceState: ChannelEditMediaSurfaceState | null = null;
  private downloadProgressRefs: {
    root: HTMLSpanElement;
    heading: HTMLSpanElement;
    bar: HTMLSpanElement;
    detail: HTMLSpanElement;
  } | null = null;
  private overlayEl: HTMLDivElement | null = null;
  private overlayRefs: {
    svg: SVGSVGElement | null;
    progressCircle: SVGCircleElement | null;
    pill: HTMLSpanElement;
    bar: HTMLDivElement;
  } | null = null;
  private removeBtn: HTMLButtonElement | null = null;
  private lastRemovable = false;
  private lastFrame: "natural" | "image_tile" | "video" | null = null;

  constructor(
    node: DocNode,
    view: EditorView,
    getPos: () => number | undefined,
    getResolver: () => LiveBlockImageResolver,
    registry?: Set<LiveBlockImageViewHandle>,
    portals?: LiveBlockMediaPortalHost,
  ) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.getResolver = getResolver;
    this.registry = registry;
    this.portals = portals;
    this.dom = document.createElement("span");
    this.dom.contentEditable = "false";
    this.dom.dataset.testid = "live-block-inline-image";
    this.registry?.add(this);
    this.render();
  }

  refresh(): void {
    this.render();
  }

  private resetBody(): void {
    if (this.mediaEl instanceof HTMLVideoElement) {
      releaseMediaElement(this.mediaEl);
    }
    this.dom.replaceChildren();
    this.mediaEl = null;
    this.openBtn = null;
    this.downloadProgressRefs = null;
    this.overlayEl = null;
    this.overlayRefs = null;
    this.removeBtn = null;
    this.lastRemovable = false;
    this.lastUrl = undefined;
    this.lastFallbackText = undefined;
  }

  private mountPortalHost(
    target: LiveBlockMediaPortalTarget,
    portalKey: string,
    hostClassName: string,
    testId: string,
    rawSrc: string,
  ): void {
    this.dom.dataset.attachmentSrc = rawSrc;
    this.dom.dataset.testid = testId;
    if (this.portalKey === null) {
      this.resetBody();
      this.lastSurfaceState = null;
      this.lastFrame = null;
      this.dom.style.removeProperty("--message-video-aspect");
    }
    if (this.dom.className !== hostClassName) {
      this.dom.className = hostClassName;
    }
    if (this.portalKey !== portalKey) {
      this.portalKey = portalKey;
      this.portals?.mount(this.dom, target);
    }
  }

  private render(): void {
    const rawSrc = String(this.node.attrs.src ?? "");
    const rawAlt = String(this.node.attrs.alt ?? "");
    const refId = attachmentIdFromImageSrc(rawSrc);
    const isAttachment = refId !== null;
    const resolver = this.getResolver();
    if (isAttachment && this.portals && resolver.canRenderViaPortal?.(refId)) {
      this.mountPortalHost(
        { kind: "attachment", refId },
        `attachment:${refId}`,
        "message-picture block max-w-full min-w-0 [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary",
        "live-block-portal-attachment",
        rawSrc,
      );
      return;
    }
    if (!isAttachment && this.portals && resolver.canRenderMarkdownImageViaPortal?.(rawSrc)) {
      this.mountPortalHost(
        { kind: "markdown_image", src: rawSrc, alt: rawAlt },
        `markdown_image:${rawSrc}\u0000${rawAlt}`,
        "inline-block max-w-full align-top [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary",
        "live-block-portal-markdown-image",
        rawSrc,
      );
      return;
    }
    if (this.portalKey !== null) {
      this.portals?.unmount(this.dom);
      this.portalKey = null;
    }
    const resolved = isAttachment ? resolver.resolve(rawSrc) : null;
    const isVideo = isAttachment && resolved?.kind === "video";
    const layoutMode = channelEditMediaFrameMode(true, isAttachment, isVideo);
    const effectiveUrl = isAttachment ? resolved?.url : rawSrc;
    const label = resolved?.name || rawAlt || (isVideo ? "video" : "image");
    const progress = resolved?.progress;
    const removable = Boolean(resolved?.removable);
    const surfaceState = channelEditMediaSurfaceState(
      true,
      isAttachment,
      isVideo,
      Boolean(effectiveUrl),
      Boolean(resolved?.loadFailed),
    );
    this.dom.dataset.attachmentSrc = rawSrc;
    this.dom.dataset.testid = isVideo ? "live-block-inline-video" : "live-block-inline-image";
    if (isVideo && progress) this.dom.dataset.testid = "live-block-upload-placeholder";

    if (this.lastFrame !== layoutMode) {
      // Read/edit/paste share one frame: natural markdown images, 12rem tiles, or MessageVideoAttachment.
      this.dom.className = layoutMode === "natural"
        ? NATURAL_IMAGE_CLASS
        : layoutMode === "video"
          ? MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS
          : MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS;
      this.lastFrame = layoutMode;
      this.lastUrl = undefined;
      this.lastSurfaceState = null;
      this.downloadProgressRefs = null;
      this.mediaEl = null;
    }

    if (layoutMode === "video") {
      const aspect = messageVideoAspectStyle(resolved?.width, resolved?.height);
      if (aspect) Object.assign(this.dom.style, aspect);
      else this.dom.style.removeProperty("--message-video-aspect");
    } else {
      this.dom.style.removeProperty("--message-video-aspect");
    }

    // Keep the same <img>/<video>/progressbar mounted across progress ticks and
    // pending→uploaded id handoff so the browser never flashes or swaps labels.
    if (surfaceState === "media" && effectiveUrl) {
      const needsMedia = !this.mediaEl
        || this.lastSurfaceState !== "media"
        || this.lastUrl !== effectiveUrl
        || (isVideo ? !(this.mediaEl instanceof HTMLVideoElement) : !(this.mediaEl instanceof HTMLImageElement));
      if (needsMedia) {
        this.resetBody();
        if (isVideo) {
          const video = document.createElement("video");
          video.src = effectiveUrl;
          if (resolved?.poster) video.poster = resolved.poster;
          video.controls = !progress;
          video.playsInline = true;
          video.preload = "metadata";
          video.muted = Boolean(progress);
          video.draggable = false;
          video.className = "absolute inset-0 block h-full w-full bg-black object-contain";
          if (label) video.setAttribute("aria-label", label);
          video.addEventListener("loadedmetadata", () => {
            if (video.videoWidth > 0 && video.videoHeight > 0) {
              this.getResolver().onVideoMetadata?.(String(this.node.attrs.src ?? ""), {
                width: video.videoWidth,
                height: video.videoHeight,
              });
            }
          }, { once: true });
          this.dom.append(video);
          this.mediaEl = video;
        } else {
          const img = document.createElement("img");
          img.src = effectiveUrl;
          img.alt = label;
          img.draggable = false;
          img.className = layoutMode === "natural"
            ? "block max-h-[28rem] max-w-full object-contain"
            : "block aspect-square w-full rounded-[inherit] bg-transparent object-cover";
          if (layoutMode === "image_tile" && refId && resolver.onOpen) {
            const openBtn = document.createElement("button");
            openBtn.type = "button";
            openBtn.className = "block h-full w-full cursor-zoom-in";
            openBtn.setAttribute("aria-label", `Open ${label}`);
            openBtn.dataset.lightboxOrigin = refId;
            openBtn.addEventListener("mousedown", (event) => {
              event.preventDefault();
              event.stopPropagation();
            });
            openBtn.addEventListener("click", (event) => {
              event.preventDefault();
              event.stopPropagation();
              this.getResolver().onOpen?.(String(this.node.attrs.src ?? ""));
            });
            openBtn.append(img);
            this.dom.append(openBtn);
            this.openBtn = openBtn;
          } else {
            this.dom.append(img);
            this.openBtn = null;
          }
          this.mediaEl = img;
        }
        this.lastUrl = effectiveUrl;
      } else if (this.mediaEl instanceof HTMLImageElement) {
        if (this.mediaEl.alt !== label) {
          this.mediaEl.alt = label;
          if (this.openBtn) {
            this.openBtn.setAttribute("aria-label", `Open ${label}`);
          }
        }
        if (this.openBtn && refId && this.openBtn.dataset.lightboxOrigin !== refId) {
          this.openBtn.dataset.lightboxOrigin = refId;
        }
      } else if (this.mediaEl instanceof HTMLVideoElement) {
        this.mediaEl.controls = !progress;
        this.mediaEl.muted = Boolean(progress);
        if (resolved?.poster && this.mediaEl.poster !== resolved.poster) {
          this.mediaEl.poster = resolved.poster;
        }
      }
      this.lastSurfaceState = "media";
    } else if (surfaceState === "download_progress") {
      if (this.lastSurfaceState !== "download_progress" || !this.downloadProgressRefs) {
        this.resetBody();
        const root = document.createElement("span");
        root.setAttribute("role", "progressbar");
        root.setAttribute("aria-label", MEDIA_VIDEO_DOWNLOAD_LABEL);
        root.setAttribute("aria-valuemin", "0");
        root.setAttribute("aria-valuemax", "100");
        root.className = `${MEDIA_DOWNLOAD_PROGRESS_CLASS} absolute inset-0 text-white/90`;
        const heading = document.createElement("span");
        heading.className = MEDIA_DOWNLOAD_PROGRESS_HEADING_CLASS;
        const track = document.createElement("span");
        track.className = MEDIA_DOWNLOAD_PROGRESS_TRACK_CLASS;
        const bar = document.createElement("span");
        bar.className = MEDIA_DOWNLOAD_PROGRESS_BAR_CLASS;
        track.append(bar);
        const detail = document.createElement("span");
        detail.className = MEDIA_DOWNLOAD_PROGRESS_DETAIL_CLASS;
        root.append(heading, track, detail);
        this.dom.append(root);
        this.downloadProgressRefs = { root, heading, bar, detail };
        this.lastSurfaceState = "download_progress";
      }
      const progressLabel = resolved?.downloadProgress ? MEDIA_VIDEO_DOWNLOAD_LABEL : "Loading video";
      const formatted = formatMediaDownloadProgress(progressLabel, resolved?.downloadProgress);
      const { root, heading, bar, detail } = this.downloadProgressRefs;
      root.setAttribute("aria-label", progressLabel);
      heading.textContent = formatted.heading;
      if (formatted.percent === null) {
        root.removeAttribute("aria-valuenow");
        bar.dataset.indeterminate = "true";
        bar.style.removeProperty("width");
      } else {
        root.setAttribute("aria-valuenow", String(formatted.percent));
        delete bar.dataset.indeterminate;
        bar.style.width = `${formatted.percent}%`;
      }
      if (formatted.detail) {
        root.setAttribute("aria-valuetext", formatted.detail);
        detail.textContent = formatted.detail;
        detail.style.display = "";
      } else {
        root.removeAttribute("aria-valuetext");
        detail.textContent = "";
        detail.style.display = "none";
      }
    } else if (surfaceState === "unavailable") {
      if (this.lastSurfaceState !== "unavailable") {
        this.resetBody();
        const notice = document.createElement("span");
        notice.className = MEDIA_UNAVAILABLE_CLASS;
        notice.dataset.state = "failed";
        notice.setAttribute("role", "status");
        notice.textContent = MEDIA_UNAVAILABLE_TEXT;
        this.dom.append(notice);
        this.lastSurfaceState = "unavailable";
      }
    } else if (surfaceState === "loading_skeleton") {
      if (this.lastSurfaceState !== "loading_skeleton") {
        this.resetBody();
        const skeleton = document.createElement("span");
        skeleton.className = MEDIA_IMAGE_LOADING_SKELETON_CLASS;
        skeleton.setAttribute("role", "status");
        skeleton.setAttribute("aria-label", MEDIA_IMAGE_LOADING_LABEL);
        this.dom.append(skeleton);
        this.lastSurfaceState = "loading_skeleton";
      }
    } else if (this.lastSurfaceState !== "fallback_label" || this.lastFallbackText !== label) {
      this.resetBody();
      this.lastFallbackText = label;
      const fallback = document.createElement("span");
      fallback.dataset.testid = "live-block-media-placeholder";
      fallback.className = isVideo
        ? "absolute inset-0 flex items-center justify-center bg-black/80 px-2.5 text-center text-xs text-white/70"
        : "flex aspect-square w-full items-center justify-center bg-muted px-2.5 py-1.5 text-center text-xs text-muted-foreground";
      fallback.textContent = label;
      this.dom.append(fallback);
      this.lastSurfaceState = "fallback_label";
    }

    if (progress) {
      if (!this.overlayEl || !this.overlayRefs) {
        const overlay = document.createElement("div");
        overlay.setAttribute("role", "progressbar");
        overlay.setAttribute("aria-valuemin", "0");
        overlay.setAttribute("aria-valuemax", "100");
        overlay.dataset.testid = "live-block-uploading";
        overlay.className = MESSAGE_MEDIA_UPLOAD_OVERLAY_CLASS;
        let svg: SVGSVGElement | null = null;
        let progressCircle: SVGCircleElement | null = null;
        if (typeof document.createElementNS === "function") {
          const SVG_NS = "http://www.w3.org/2000/svg";
          svg = document.createElementNS(SVG_NS, "svg");
          svg.setAttribute("viewBox", "0 0 36 36");
          svg.setAttribute("aria-hidden", "true");
          const trackCircle = document.createElementNS(SVG_NS, "circle");
          trackCircle.setAttribute("cx", "18");
          trackCircle.setAttribute("cy", "18");
          trackCircle.setAttribute("r", String(IMAGE_RING_RADIUS));
          trackCircle.setAttribute("fill", "none");
          trackCircle.setAttribute("stroke", "currentColor");
          trackCircle.setAttribute("stroke-opacity", "0.3");
          trackCircle.setAttribute("stroke-width", "3");
          progressCircle = document.createElementNS(SVG_NS, "circle");
          progressCircle.setAttribute("cx", "18");
          progressCircle.setAttribute("cy", "18");
          progressCircle.setAttribute("r", String(IMAGE_RING_RADIUS));
          progressCircle.setAttribute("fill", "none");
          progressCircle.setAttribute("stroke", "currentColor");
          progressCircle.setAttribute("stroke-width", "3");
          progressCircle.setAttribute("stroke-linecap", "round");
          progressCircle.setAttribute("transform", "rotate(-90 18 18)");
          progressCircle.setAttribute("stroke-dasharray", String(IMAGE_RING_CIRCUMFERENCE));
          svg.append(trackCircle, progressCircle);
          overlay.append(svg);
        }
        const pill = document.createElement("span");
        pill.className = MESSAGE_MEDIA_UPLOAD_PILL_CLASS;
        const track = document.createElement("div");
        track.className = MESSAGE_MEDIA_UPLOAD_TRACK_CLASS;
        const bar = document.createElement("div");
        bar.className = MESSAGE_MEDIA_UPLOAD_BAR_CLASS;
        track.append(bar);
        overlay.append(pill, track);
        this.dom.append(overlay);
        this.overlayEl = overlay;
        this.overlayRefs = { svg, progressCircle, pill, bar };
      }
      const pct = Math.max(0, Math.min(100, Math.round(progress.pct)));
      this.overlayEl.setAttribute("aria-label", `${progress.label} ${label}`);
      if (progress.measured) {
        this.overlayEl.setAttribute("aria-valuenow", String(pct));
      } else {
        this.overlayEl.removeAttribute("aria-valuenow");
      }
      const dashOffset = IMAGE_RING_CIRCUMFERENCE * (1 - (progress.measured ? pct : 25) / 100);
      const barWidth = progress.measured ? pct : 15;
      const { svg, progressCircle, pill, bar } = this.overlayRefs;
      if (svg) {
        svg.setAttribute("class", progress.measured ? "size-8" : "size-8 animate-spin");
      }
      if (progressCircle) {
        progressCircle.setAttribute("stroke-dashoffset", String(dashOffset));
      }
      if (pill.textContent !== progress.label) {
        pill.textContent = progress.label;
      }
      bar.style.width = `${barWidth}%`;
    } else if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
      this.overlayRefs = null;
    }

    if (removable && (!this.removeBtn || !this.lastRemovable)) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = `${MESSAGE_MEDIA_REMOVE_BUTTON_CLASS} opacity-100 sm:opacity-0 sm:group-hover/img:opacity-100 sm:group-focus-within/img:opacity-100`;
      remove.setAttribute("aria-label", `Remove ${label}`);
      remove.innerHTML =
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
      remove.addEventListener("mousedown", (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const currentSrc = String(this.node.attrs.src ?? "");
        const pos = this.getPos();
        if (pos !== undefined && !this.view.isDestroyed) {
          this.view.dispatch(this.view.state.tr.delete(pos, pos + this.node.nodeSize));
        }
        this.getResolver().onRemove?.(currentSrc);
      });
      this.dom.append(remove);
      this.removeBtn = remove;
      this.lastRemovable = true;
    } else if (!removable && this.removeBtn) {
      this.removeBtn.remove();
      this.removeBtn = null;
      this.lastRemovable = false;
    } else if (this.removeBtn) {
      this.removeBtn.setAttribute("aria-label", `Remove ${label}`);
    }
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }

  destroy(): void {
    if (this.mediaEl instanceof HTMLVideoElement) {
      releaseMediaElement(this.mediaEl);
      this.mediaEl = null;
    }
    this.openBtn = null;
    this.overlayEl = null;
    this.overlayRefs = null;
    if (this.portalKey !== null) {
      this.portals?.unmount(this.dom);
      this.portalKey = null;
    }
    this.registry?.delete(this);
  }

  stopEvent(event: Event): boolean {
    if (this.portalKey !== null) {
      if (
        (typeof HTMLVideoElement !== "undefined" && event.target instanceof HTMLVideoElement)
        || (typeof HTMLAudioElement !== "undefined" && event.target instanceof HTMLAudioElement)
      ) {
        return true;
      }
      return event.target instanceof Element && Boolean(
        event.target.closest("button, a, video, audio, [role='button'], .media-download-progress, [data-inline-edit-bypass]"),
      );
    }
    if (typeof HTMLVideoElement !== "undefined" && event.target instanceof HTMLVideoElement) return true;
    return event.target instanceof Element && Boolean(event.target.closest("button"));
  }

  ignoreMutation(): boolean {
    return true;
  }
}

export function liveBlockImageView(
  getResolver: () => LiveBlockImageResolver,
  registry?: Set<LiveBlockImageViewHandle>,
  portals?: LiveBlockMediaPortalHost,
): (node: DocNode, view: EditorView, getPos: () => number | undefined) => NodeView {
  return (node, view, getPos) => new LiveBlockImageNodeView(node, view, getPos, getResolver, registry, portals);
}

class LiveBlockCodeBlockNodeView implements NodeView {
  dom: HTMLDivElement;
  contentDOM: HTMLElement;
  private node: DocNode;
  private view?: EditorView;
  private getPos?: () => number | undefined;
  private readonly mermaidOnly: boolean;
  private headerRefs: CodeBlockHeaderDomRefs;
  private mermaidCanvas: HTMLDivElement | null = null;
  private mermaidErrorBanner: HTMLDivElement | null = null;
  private bodyWrap: HTMLDivElement;
  private preEl: HTMLPreElement;
  private fadeEl: HTMLDivElement | null = null;
  private expandRefs: CodeBlockExpandDomRefs | null = null;
  private foldKey: string;
  private wrapped: boolean;
  private expanded: boolean;
  private showMermaidSource: boolean;
  private mermaidError: string | null = null;
  private lastRenderedMermaidSource: string | null = null;
  private cancelMermaidRender: (() => void) | null = null;
  private copied = false;
  private copiedTimer: number | null = null;
  private getFoldStore?: () => DocumentBlockFoldStore | undefined;

  constructor(
    node: DocNode,
    getFoldStore?: () => DocumentBlockFoldStore | undefined,
    options?: {
      readonly view?: EditorView;
      readonly getPos?: () => number | undefined;
      readonly mermaidOnly?: boolean;
    },
  ) {
    this.node = node;
    this.view = options?.view;
    this.getPos = options?.getPos;
    this.mermaidOnly = Boolean(options?.mermaidOnly);
    this.getFoldStore = getFoldStore;
    const language = this.normalizedLanguage(node);
    const text = (node.textContent ?? "").replace(/\n$/u, "");
    this.foldKey = codeBlockFoldKey(language, text);
    const store = this.getFoldStore?.();
    this.wrapped = Boolean(store?.wrappedCodeBlocks.has(this.foldKey));
    this.expanded = Boolean(store?.expandedCodeBlocks.has(this.foldKey));
    this.showMermaidSource = !normalizeMermaidSource(text) || Boolean(store?.sourceViewMermaidBlocks.has(this.foldKey));

    this.dom = document.createElement("div");
    this.dom.className = `${CODE_BLOCK_CARD_BASE_CLASS} ${CODE_BLOCK_CARD_STANDALONE_RADIUS}`;

    this.headerRefs = createCodeBlockHeaderDom(document, {
      onToggleMode: () => {
        this.mermaidError = null;
        this.showMermaidSource = !this.showMermaidSource;
        const currentStore = this.getFoldStore?.();
        if (currentStore) {
          if (this.showMermaidSource) currentStore.sourceViewMermaidBlocks.add(this.foldKey);
          else currentStore.sourceViewMermaidBlocks.delete(this.foldKey);
        }
        this.syncPresentation();
        if (this.showMermaidSource && this.view && !this.view.isDestroyed && this.view.editable && this.getPos) {
          const pos = this.getPos();
          if (typeof pos === "number") {
            const targetPos = Math.min(pos + 1 + this.node.content.size, this.view.state.doc.content.size);
            try {
              this.view.dispatch(
                this.view.state.tr.setSelection(TextSelection.create(this.view.state.doc, targetPos)),
              );
              this.view.focus();
            } catch {
              // Ignore transient selection errors if node moved concurrently.
            }
          }
        }
      },
      onToggleWrap: () => {
        this.wrapped = !this.wrapped;
        const currentStore = this.getFoldStore?.();
        if (currentStore) {
          if (this.wrapped) currentStore.wrappedCodeBlocks.add(this.foldKey);
          else currentStore.wrappedCodeBlocks.delete(this.foldKey);
        }
        this.syncPresentation();
      },
      onCopy: () => {
        const raw = (this.node.textContent ?? "").replace(/\n$/u, "");
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(raw).catch(() => undefined);
        }
        this.copied = true;
        this.syncPresentation();
        if (this.copiedTimer !== null) window.clearTimeout(this.copiedTimer);
        this.copiedTimer = window.setTimeout(() => {
          this.copiedTimer = null;
          this.copied = false;
          this.syncPresentation();
        }, 1400);
      },
    });

    this.bodyWrap = document.createElement("div");
    this.preEl = document.createElement("pre");
    this.preEl.className = `${CODE_BLOCK_PRE_BASE_CLASS} ${CODE_BLOCK_PRE_PADDING_NORMAL}`;
    this.contentDOM = document.createElement("code");
    this.preEl.append(this.contentDOM);
    this.bodyWrap.append(this.preEl);

    this.dom.append(this.headerRefs.header, this.bodyWrap);
    this.syncPresentation();
  }

  private normalizedLanguage(node: DocNode): string {
    const rawInfo = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    return /^([A-Za-z0-9_+-]+)/u.exec(rawInfo)?.[1] ?? "";
  }

  private ensureMermaidElements(): { canvas: HTMLDivElement; errorBanner: HTMLDivElement } {
    if (!this.mermaidCanvas) {
      const canvas = document.createElement("div");
      canvas.className = CODE_BLOCK_MERMAID_CANVAS_CLASS;
      canvas.contentEditable = "false";
      canvas.dataset.inlineEditBypass = "true";
      canvas.dataset.mermaidCanvas = "true";
      this.mermaidCanvas = canvas;
    }
    if (!this.mermaidErrorBanner) {
      const banner = document.createElement("div");
      banner.className = CODE_BLOCK_MERMAID_ERROR_CLASS;
      banner.contentEditable = "false";
      banner.dataset.inlineEditBypass = "true";
      banner.setAttribute("role", "status");
      banner.hidden = true;
      this.mermaidErrorBanner = banner;
    }
    if (!this.mermaidCanvas.parentNode) {
      if (typeof this.dom.insertBefore === "function") {
        this.dom.insertBefore(this.mermaidCanvas, this.bodyWrap);
      } else {
        this.dom.append(this.mermaidCanvas);
      }
    }
    if (!this.mermaidErrorBanner.parentNode) {
      if (typeof this.dom.insertBefore === "function") {
        this.dom.insertBefore(this.mermaidErrorBanner, this.bodyWrap);
      } else {
        this.dom.append(this.mermaidErrorBanner);
      }
    }
    return { canvas: this.mermaidCanvas, errorBanner: this.mermaidErrorBanner };
  }

  private teardownMermaidElements(): void {
    this.cancelMermaidRender?.();
    this.cancelMermaidRender = null;
    this.lastRenderedMermaidSource = null;
    this.mermaidError = null;
    if (this.mermaidCanvas) {
      this.mermaidCanvas.remove();
      this.mermaidCanvas = null;
    }
    if (this.mermaidErrorBanner) {
      this.mermaidErrorBanner.remove();
      this.mermaidErrorBanner = null;
    }
  }

  private syncPresentation(): void {
    const language = this.normalizedLanguage(this.node);
    const text = (this.node.textContent ?? "").replace(/\n$/u, "");
    const lineCount = countCodeLines(text);
    const label = codeLanguageLabel(language);
    const isMermaid = isMermaidLanguage(language);
    const normalizedMermaid = isMermaid ? normalizeMermaidSource(text) : "";
    const effectiveShowSource = !isMermaid || this.showMermaidSource || !normalizedMermaid;
    const showingDiagram = isMermaid && !effectiveShowSource && !this.mermaidError;

    if (language) {
      this.dom.dataset.language = language;
      this.dom.dataset.languageLabel = label.name;
      this.preEl.dataset.language = language;
    } else {
      delete this.dom.dataset.language;
      delete this.dom.dataset.languageLabel;
      delete this.preEl.dataset.language;
    }
    if (isMermaid) {
      this.dom.dataset.mermaid = "true";
    } else {
      delete this.dom.dataset.mermaid;
    }

    syncCodeBlockHeaderDom(this.headerRefs, {
      language,
      displayName: label.name,
      kind: label.kind,
      lineCount,
      wrapped: this.wrapped,
      copied: this.copied,
      isMermaid,
      showMermaidSource: effectiveShowSource || Boolean(this.mermaidError),
    });

    if (isMermaid) {
      const { canvas, errorBanner } = this.ensureMermaidElements();
      if (!effectiveShowSource) {
        if (this.lastRenderedMermaidSource !== normalizedMermaid) {
          this.cancelMermaidRender?.();
          this.lastRenderedMermaidSource = normalizedMermaid;
          this.mermaidError = null;
          let inSync = true;
          this.cancelMermaidRender = hydrateMermaidCanvasElement(canvas, normalizedMermaid, {
            onRendered: () => {
              this.mermaidError = null;
              if (!inSync) this.syncPresentation();
            },
            onError: (message) => {
              this.mermaidError = message || "Unable to render diagram";
              if (!inSync) this.syncPresentation();
            },
          });
          inSync = false;
        }
        const showError = Boolean(this.mermaidError);
        canvas.hidden = showError;
        errorBanner.hidden = !showError;
        errorBanner.textContent = showError ? (this.mermaidError ?? "") : "";
        this.bodyWrap.hidden = !showError;
      } else {
        canvas.hidden = true;
        errorBanner.hidden = true;
        errorBanner.textContent = "";
        this.bodyWrap.hidden = false;
      }
    } else {
      this.teardownMermaidElements();
      this.bodyWrap.hidden = false;
    }

    this.contentDOM.className = `${CODE_BLOCK_CODE_BASE_CLASS} ${
      this.wrapped ? CODE_BLOCK_CODE_WRAPPED_CLASS : CODE_BLOCK_CODE_UNWRAPPED_CLASS
    }`;

    const isCollapsibleLong = !showingDiagram && lineCount > LONG_CODE_LINE_THRESHOLD;
    const isCollapsedLong = !showingDiagram && shouldCollapseLongCode({
      lineCount,
      hasTrace: false,
      userExpanded: this.expanded,
      caretInside: false,
    });

    this.bodyWrap.className = isCollapsedLong ? CODE_BLOCK_COLLAPSED_WRAP_CLASS : "";
    if (isCollapsedLong) {
      if (!this.fadeEl) {
        const fade = document.createElement("div");
        fade.setAttribute("aria-hidden", "true");
        fade.contentEditable = "false";
        fade.className = CODE_BLOCK_FADE_CLASS;
        this.bodyWrap.append(fade);
        this.fadeEl = fade;
      }
    } else if (this.fadeEl) {
      this.fadeEl.remove();
      this.fadeEl = null;
    }

    if (isCollapsibleLong) {
      if (!this.expandRefs) {
        this.expandRefs = createCodeBlockExpandDom(document, () => {
          this.expanded = !this.expanded;
          const store = this.getFoldStore?.();
          if (store) {
            if (this.expanded) store.expandedCodeBlocks.add(this.foldKey);
            else store.expandedCodeBlocks.delete(this.foldKey);
          }
          this.syncPresentation();
        });
        this.dom.append(this.expandRefs.button);
      }
      syncCodeBlockExpandDom(this.expandRefs, lineCount, this.expanded);
    } else if (this.expandRefs) {
      this.expandRefs.button.remove();
      this.expandRefs = null;
    }
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const nextLanguage = this.normalizedLanguage(node);
    if (this.mermaidOnly && !isMermaidLanguage(nextLanguage)) return false;
    this.node = node;
    const nextText = (node.textContent ?? "").replace(/\n$/u, "");
    const nextKey = codeBlockFoldKey(nextLanguage, nextText);
    if (nextKey !== this.foldKey) {
      const store = this.getFoldStore?.();
      if (store) {
        if (this.expanded) {
          store.expandedCodeBlocks.delete(this.foldKey);
          store.expandedCodeBlocks.add(nextKey);
        }
        if (this.wrapped) {
          store.wrappedCodeBlocks.delete(this.foldKey);
          store.wrappedCodeBlocks.add(nextKey);
        }
        if (this.showMermaidSource) {
          store.sourceViewMermaidBlocks.delete(this.foldKey);
          store.sourceViewMermaidBlocks.add(nextKey);
        }
      }
      this.foldKey = nextKey;
    }
    this.syncPresentation();
    return true;
  }

  destroy(): void {
    this.cancelMermaidRender?.();
    this.cancelMermaidRender = null;
    if (this.copiedTimer !== null) {
      window.clearTimeout(this.copiedTimer);
      this.copiedTimer = null;
    }
  }

  stopEvent(event: Event): boolean {
    const target = event.target instanceof Node ? event.target : null;
    if (!target) return false;
    if (this.headerRefs.header.contains(target)) return true;
    if (this.mermaidCanvas?.contains(target)) return true;
    if (this.mermaidErrorBanner?.contains(target)) return true;
    if (this.expandRefs?.button.contains(target)) return true;
    return false;
  }

  ignoreMutation(mutation: MutationRecord | { type: string; target: Node }): boolean {
    const target = mutation.target;
    if (this.headerRefs.header === target || this.headerRefs.header.contains(target)) return true;
    if (this.mermaidCanvas && (this.mermaidCanvas === target || this.mermaidCanvas.contains(target))) return true;
    if (this.mermaidErrorBanner && (this.mermaidErrorBanner === target || this.mermaidErrorBanner.contains(target))) return true;
    if (this.expandRefs && (this.expandRefs.button === target || this.expandRefs.button.contains(target))) return true;
    if (this.fadeEl && (this.fadeEl === target || this.fadeEl.contains(target))) return true;
    return mutation.type === "attributes" && (target === this.dom || target === this.bodyWrap || target === this.preEl || target === this.contentDOM);
  }
}

class PlainPageCodeBlockNodeView implements NodeView {
  dom: HTMLPreElement;
  contentDOM: HTMLElement;
  private node: DocNode;

  constructor(node: DocNode) {
    this.node = node;
    this.dom = document.createElement("pre");
    this.contentDOM = document.createElement("code");
    this.dom.append(this.contentDOM);
    this.syncLanguage(node);
  }

  private syncLanguage(node: DocNode): void {
    const rawInfo = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    if (rawInfo) this.dom.dataset.language = rawInfo;
    else delete this.dom.dataset.language;
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const rawInfo = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    const lang = /^([A-Za-z0-9_+-]+)/u.exec(rawInfo)?.[1] ?? "";
    if (isMermaidLanguage(lang)) return false;
    this.node = node;
    this.syncLanguage(node);
    return true;
  }

  ignoreMutation(mutation: MutationRecord | { type: string; target: Node }): boolean {
    return mutation.type === "attributes" && (mutation.target === this.dom || mutation.target === this.contentDOM);
  }
}

export function liveBlockCodeBlockView(
  getFoldStore?: () => DocumentBlockFoldStore | undefined,
): (node: DocNode, view?: EditorView, getPos?: () => number | undefined) => NodeView {
  return (node, view, getPos) => new LiveBlockCodeBlockNodeView(node, getFoldStore, { view, getPos });
}

/**
 * Memory Page `code_block` NodeView: renders `mermaid` fences with the shared
 * interactive Mermaid card while keeping every other language as plain `<pre><code>`
 * for 0px parity with `PageDocumentStatic`.
 */
export function pageMermaidCodeBlockView(): (
  node: DocNode,
  view: EditorView,
  getPos: () => number | undefined,
) => NodeView {
  return (node, view, getPos) => {
    const rawInfo = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    const lang = /^([A-Za-z0-9_+-]+)/u.exec(rawInfo)?.[1] ?? "";
    if (isMermaidLanguage(lang)) {
      return new LiveBlockCodeBlockNodeView(node, undefined, { view, getPos, mermaidOnly: true });
    }
    return new PlainPageCodeBlockNodeView(node);
  };
}

const PICTURE_ROW_KEY = new PluginKey<DecorationSet>("live-block-picture-row");

/**
 * Matches read-mode `pictureRow()` in `inline-pictures.tsx`: a paragraph whose
 * inline children are exclusively `attachment:<n>` images (plus optional
 * whitespace or hard breaks) renders as a horizontal `.message-picture-row`.
 */
export function isAttachmentPictureRowParagraph(node: DocNode): boolean {
  if (node.type.name !== "paragraph" || node.childCount === 0) return false;
  let pictures = 0;
  for (let i = 0; i < node.childCount; i += 1) {
    const child = node.child(i);
    if (child.type.name === "image" && ATTACHMENT_SRC_PATTERN.test(String(child.attrs.src ?? ""))) {
      pictures += 1;
    } else if (child.type.name === "hard_break") {
      continue;
    } else if (child.isText && !(child.text ?? "").trim()) {
      continue;
    } else {
      return false;
    }
  }
  return pictures > 0;
}

function buildPictureRowDecorations(doc: DocNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "paragraph") {
      if (isAttachmentPictureRowParagraph(node)) {
        decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: "message-picture-row" }));
      }
      return false;
    }
    return true;
  });
  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

export function liveBlockPictureRowDecorations(): Plugin {
  return new Plugin<DecorationSet>({
    key: PICTURE_ROW_KEY,
    state: {
      init: (_config, state) => buildPictureRowDecorations(state.doc),
      apply: (tr, set, _old, state) => (tr.docChanged ? buildPictureRowDecorations(state.doc) : set),
    },
    props: {
      decorations: (state) => PICTURE_ROW_KEY.getState(state) ?? DecorationSet.empty,
    },
  });
}

/**
 * Channel/Page Markdown tables share one horizontal scrollport contract across
 * Channel view mode, Channel `LiveBlockEditor`, Page live editor, Page static
 * render/history/diff, and Public Page. Explicit `table-auto` + `overflow-visible`
 * + `min-w-max` guarantees natural content-fitted columns and a real horizontal
 * scrollport in both read and `contenteditable` edit modes (0px layout jump).
 */
export const MESSAGE_TABLE_SCROLL_CLASS_NAME =
  "message-table-scroll mt-3 max-w-full min-w-0 w-full overflow-x-auto [-webkit-overflow-scrolling:touch] overscroll-x-contain touch-pan-x touch-pan-y first:mt-0 [scrollbar-width:thin] [scrollbar-color:color-mix(in_oklch,var(--foreground)_24%,transparent)_transparent]";

export const MESSAGE_TABLE_CLASS_NAME =
  "message-table table-auto w-full min-w-max overflow-visible border-collapse text-left text-[0.95em] [overflow-wrap:normal] break-normal [&_:is(th,td)]:relative [&_:is(th,td)]:box-border [&_:is(th,td)]:align-top [&_:is(th,td)]:max-w-[24rem] [&_:is(th,td)]:whitespace-pre-wrap [&_:is(th,td):is(.page-cell-short,[data-short-cell])]:whitespace-nowrap! [&_:is(th,td):last-child]:pr-0 [&_tbody_tr:last-child>td]:border-b-0 [&_th]:bg-[color-mix(in_oklch,var(--foreground)_2.8%,transparent)] [&_tbody_tr]:transition-[background-color] [&_tbody_tr]:duration-120 [&_tbody_tr:hover>td]:bg-[color-mix(in_oklch,var(--foreground)_2.2%,transparent)]";

export const TABLE_CARET_REVEAL_MARGIN_PX = 24;

class LiveBlockTableNodeView implements NodeView {
  dom: HTMLDivElement;
  table: HTMLTableElement;
  contentDOM: HTMLElement;

  constructor() {
    this.dom = document.createElement("div");
    this.dom.className = MESSAGE_TABLE_SCROLL_CLASS_NAME;
    // Inside `contenteditable` ProseMirror editors, MoonBit `tableScrollWrapperTabIndex(true)`
    // omits `tabIndex` so the wrapper never steals focus away from the active caret/cell.
    const tabIndex = tableScrollWrapperTabIndex(true);
    if (tabIndex !== undefined) {
      this.dom.tabIndex = tabIndex;
    }
    this.table = document.createElement("table");
    this.table.className = MESSAGE_TABLE_CLASS_NAME;
    const tbody = document.createElement("tbody");
    this.table.append(tbody);
    this.dom.append(this.table);
    this.contentDOM = tbody;
  }

  update(node: DocNode): boolean {
    return node.type.name === "table";
  }

  ignoreMutation(mutation: MutationRecord | { type: string; target: Node }): boolean {
    return mutation.type === "attributes" && (mutation.target === this.dom || mutation.target === this.table);
  }
}

export function liveBlockTableView(): (node: DocNode) => NodeView {
  return () => new LiveBlockTableNodeView();
}

/** Captures current horizontal `scrollLeft` of every `.message-table-scroll` under `root`. */
export function captureTableScrollOffsets(root: ParentNode | null | undefined): number[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(".message-table-scroll"), (el) => el.scrollLeft);
}

/** Restores captured horizontal `scrollLeft` offsets using the Z3-proved MoonBit clamp. */
export function restoreTableScrollOffsets(
  root: ParentNode | null | undefined,
  offsets: readonly number[] | null | undefined,
): void {
  if (!root || !offsets || offsets.length === 0) return;
  const scrollers = root.querySelectorAll<HTMLElement>(".message-table-scroll");
  const count = Math.min(scrollers.length, offsets.length);
  for (let i = 0; i < count; i += 1) {
    const scroller = scrollers[i];
    const desired = offsets[i];
    if (!scroller || desired === undefined || desired <= 0) continue;
    scroller.scrollLeft = tableClampScrollLeft(desired, scroller.scrollWidth, scroller.clientWidth);
  }
}

/**
 * Reveals the active ProseMirror caret inside an enclosing `.message-table-scroll`
 * via MoonBit `tableRevealCaretScroll`. Strictly idempotent when the caret already
 * sits inside the visible scrollport window, so user trackpad/wheel/touch scrolling
 * is never fought or snapped back.
 */
export function revealCaretInHorizontalTable(view: EditorView): void {
  if (view.isDestroyed || !view.hasFocus()) return;
  const { $head } = view.state.selection;
  let insideTable = false;
  for (let depth = $head.depth; depth > 0; depth -= 1) {
    if ($head.node(depth).type.spec.tableRole === "table") {
      insideTable = true;
      break;
    }
  }
  if (!insideTable) return;
  try {
    const head = $head.pos;
    const { node } = view.domAtPos(head);
    const el = node instanceof HTMLElement ? node : node.parentElement;
    const scroller = el?.closest<HTMLElement>(".message-table-scroll");
    if (!scroller || !view.dom.contains(scroller)) return;
    if (!tableCanScrollHorizontally(scroller.scrollWidth, scroller.clientWidth)) return;
    const coords = view.coordsAtPos(head);
    const rect = scroller.getBoundingClientRect();
    const caretLeftInContent = scroller.scrollLeft + (coords.left - rect.left);
    const caretRightInContent = scroller.scrollLeft + (coords.right - rect.left);
    const nextScrollLeft = tableRevealCaretScroll({
      scrollLeft: scroller.scrollLeft,
      clientWidth: scroller.clientWidth,
      scrollWidth: scroller.scrollWidth,
      caretLeft: caretLeftInContent,
      caretRight: Math.max(caretLeftInContent, caretRightInContent),
      marginPx: TABLE_CARET_REVEAL_MARGIN_PX,
    });
    if (Math.abs(nextScrollLeft - scroller.scrollLeft) > 0.5) {
      scroller.scrollLeft = nextScrollLeft;
    }
  } catch {
    // Ignore transient selection positions during document mounts/updates.
  }
}

/**
 * Shared ProseMirror plugin (used by both Channel `LiveBlockEditor` and Page
 * editor) that keeps the active caret horizontally visible inside wide tables
 * whenever the user moves selection or edits inside a cell, without ever
 * interfering with manual horizontal scrolling.
 */
export function tableHorizontalScrollPlugin(): Plugin {
  return new Plugin({
    view: () => ({
      update(view, prevState) {
        if (!view.hasFocus()) return;
        if (view.state.doc === prevState.doc && view.state.selection.eq(prevState.selection)) return;
        revealCaretInHorizontalTable(view);
      },
    }),
  });
}

/**
 * Toggles the `checkboxIndex`-th GFM task list item (`[ ]` <-> `[x]`) in
 * `markdown` using the shared mdast tree so code fences and literal text are
 * never altered. Returns null when the index does not match a task item.
 */
export function toggleMarkdownTaskCheckbox(markdown: string, checkboxIndex: number): string | null {
  if (checkboxIndex < 0 || !markdown) return null;
  const tree = parseMarkdown(markdown);
  const taskLines: Array<{ line: number; checked: boolean }> = [];
  const visit = (node: Nodes) => {
    if (node.type === "listItem" && typeof node.checked === "boolean" && node.position) {
      taskLines.push({ line: node.position.start.line - 1, checked: node.checked });
    }
    if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  };
  visit(tree);

  const target = taskLines[checkboxIndex];
  if (!target) return null;
  const lines = markdown.split("\n");
  const rawLine = lines[target.line];
  if (rawLine === undefined) return null;
  const match = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/u.exec(rawLine);
  if (!match) return null;
  const nextMark = target.checked ? " " : "x";
  lines[target.line] = `${match[1]}${nextMark}${match[3]}${rawLine.slice(match[0].length)}`;
  return lines.join("\n");
}
