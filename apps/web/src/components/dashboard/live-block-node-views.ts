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
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "prosemirror-view";
import { codeLanguageLabel } from "./code-highlight";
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
  readonly onRemove?: (src: string) => void;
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
      this.dom.replaceChildren();
      this.mediaEl = null;
      this.downloadProgressRefs = null;
      this.overlayEl = null;
      this.removeBtn = null;
      this.lastRemovable = false;
      this.lastUrl = undefined;
      this.lastFallbackText = undefined;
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
        "message-picture block max-w-full [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary",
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

    const resetBody = () => {
      this.dom.replaceChildren();
      this.mediaEl = null;
      this.downloadProgressRefs = null;
      this.overlayEl = null;
      this.removeBtn = null;
      this.lastRemovable = false;
      this.lastUrl = undefined;
      this.lastFallbackText = undefined;
    };

    // Keep the same <img>/<video>/progressbar mounted across progress ticks and
    // pending→uploaded id handoff so the browser never flashes or swaps labels.
    if (surfaceState === "media" && effectiveUrl) {
      const needsMedia = !this.mediaEl
        || this.lastSurfaceState !== "media"
        || this.lastUrl !== effectiveUrl
        || (isVideo ? !(this.mediaEl instanceof HTMLVideoElement) : !(this.mediaEl instanceof HTMLImageElement));
      if (needsMedia) {
        resetBody();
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
          this.dom.append(img);
          this.mediaEl = img;
        }
        this.lastUrl = effectiveUrl;
      } else if (this.mediaEl instanceof HTMLImageElement && this.mediaEl.alt !== label) {
        this.mediaEl.alt = label;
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
        resetBody();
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
        resetBody();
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
        resetBody();
        const skeleton = document.createElement("span");
        skeleton.className = MEDIA_IMAGE_LOADING_SKELETON_CLASS;
        skeleton.setAttribute("role", "status");
        skeleton.setAttribute("aria-label", MEDIA_IMAGE_LOADING_LABEL);
        this.dom.append(skeleton);
        this.lastSurfaceState = "loading_skeleton";
      }
    } else if (this.lastSurfaceState !== "fallback_label" || this.lastFallbackText !== label) {
      resetBody();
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
      if (!this.overlayEl) {
        const overlay = document.createElement("div");
        overlay.setAttribute("role", "progressbar");
        overlay.setAttribute("aria-valuemin", "0");
        overlay.setAttribute("aria-valuemax", "100");
        overlay.dataset.testid = "live-block-uploading";
        overlay.className = MESSAGE_MEDIA_UPLOAD_OVERLAY_CLASS;
        this.dom.append(overlay);
        this.overlayEl = overlay;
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
      this.overlayEl.innerHTML =
        `<svg viewBox="0 0 36 36" class="size-8${progress.measured ? "" : " animate-spin"}" aria-hidden="true">` +
        `<circle cx="18" cy="18" r="${IMAGE_RING_RADIUS}" fill="none" stroke="currentColor" stroke-opacity="0.3" stroke-width="3"/>` +
        `<circle cx="18" cy="18" r="${IMAGE_RING_RADIUS}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" transform="rotate(-90 18 18)" stroke-dasharray="${IMAGE_RING_CIRCUMFERENCE}" stroke-dashoffset="${dashOffset}"/>` +
        `</svg>` +
        `<span class="${MESSAGE_MEDIA_UPLOAD_PILL_CLASS}">${progress.label}</span>` +
        `<div class="${MESSAGE_MEDIA_UPLOAD_TRACK_CLASS}"><div class="${MESSAGE_MEDIA_UPLOAD_BAR_CLASS}" style="width:${barWidth}%"></div></div>`;
    } else if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }

    if (removable && (!this.removeBtn || !this.lastRemovable)) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = `${MESSAGE_MEDIA_REMOVE_BUTTON_CLASS} opacity-0 group-hover/img:opacity-100 group-focus-within/img:opacity-100`;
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
    const language = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    if (language) {
      this.dom.dataset.language = language;
      this.dom.dataset.languageLabel = codeLanguageLabel(language).name;
    } else {
      delete this.dom.dataset.language;
      delete this.dom.dataset.languageLabel;
    }
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const prevLang = this.node.attrs.language;
    this.node = node;
    if (prevLang !== node.attrs.language) {
      this.syncLanguage(node);
    }
    return true;
  }
}

export function liveBlockCodeBlockView(): (node: DocNode) => NodeView {
  return (node) => new LiveBlockCodeBlockNodeView(node);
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
  "message-table table-auto w-full min-w-max overflow-visible border-collapse text-left text-[0.95em] [overflow-wrap:normal] break-normal [&_:is(th,td)]:relative [&_:is(th,td)]:box-border [&_:is(th,td)]:align-top [&_:is(th,td)]:max-w-[24rem] [&_:is(th,td)]:whitespace-pre-wrap [&_:is(th,td):is(.page-cell-short,[data-short-cell])]:whitespace-nowrap! [&_:is(th,td):last-child]:pr-0 [&_tbody_tr:last-child>td]:border-b-0";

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
  try {
    const head = view.state.selection.head;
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
