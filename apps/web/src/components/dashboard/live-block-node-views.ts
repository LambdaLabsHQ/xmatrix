import {
  lbnvAttachmentIdFromSrc,
  lbnvIsAttachmentPictureRow,
  lbnvNormalizeCodeLanguage,
  lbnvPlanCodeBlockSync,
  lbnvPlanImageRender,
} from "#mbt/component_engines";
import { channelMediaHash, mediaPlace, type MediaFile } from "./inline-attachments";
import {
  channelEditMediaFrameMode, channelEditMediaSurfaceState, type ChannelEditMediaSurfaceState,
  tableCanScrollHorizontally, tableClampScrollLeft, tableRevealCaretScroll, tableScrollWrapperTabIndex,
} from "@xmatrix/core-mbt";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, TextSelection, type EditorState } from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";
import { codeLanguageLabel } from "./code-highlight";
import { codeBlockFoldKey, type DocumentBlockFoldStore } from "@/components/document/block-fold-store";
import { isFlowMediaDragClickSuppressed, resolveMediaPointerStopEvent } from "@/components/document/flow-media-selection";
import { hydrateMermaidCanvasElement, isMermaidLanguage, normalizeMermaidSource } from "@/components/document/mermaid-renderer";
import {
  CODE_BLOCK_CARD_BASE_CLASS, CODE_BLOCK_CARD_STANDALONE_RADIUS, CODE_BLOCK_CODE_BASE_CLASS,
  CODE_BLOCK_CODE_UNWRAPPED_CLASS, CODE_BLOCK_CODE_WRAPPED_CLASS, CODE_BLOCK_COLLAPSED_WRAP_CLASS,
  CODE_BLOCK_FADE_CLASS, CODE_BLOCK_MERMAID_CANVAS_CLASS, CODE_BLOCK_MERMAID_ERROR_CLASS,
  CODE_BLOCK_PRE_BASE_CLASS, CODE_BLOCK_PRE_PADDING_NORMAL, countCodeLines, createCodeBlockExpandDom,
  createCodeBlockHeaderDom, LONG_CODE_LINE_THRESHOLD, shouldCollapseLongCode, syncCodeBlockExpandDom,
  syncCodeBlockHeaderDom, type CodeBlockExpandDomRefs, type CodeBlockHeaderDomRefs,
} from "@/components/document/code-block-frame";
import {
  formatMediaDownloadProgress, MEDIA_DOWNLOAD_PROGRESS_BAR_CLASS, MEDIA_DOWNLOAD_PROGRESS_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_DETAIL_CLASS, MEDIA_DOWNLOAD_PROGRESS_HEADING_CLASS, MEDIA_DOWNLOAD_PROGRESS_TRACK_CLASS,
  MEDIA_IMAGE_LOADING_LABEL, MEDIA_IMAGE_LOADING_SKELETON_CLASS, MEDIA_UNAVAILABLE_CLASS, MEDIA_UNAVAILABLE_TEXT,
  MEDIA_VIDEO_DOWNLOAD_LABEL, MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS, MESSAGE_MEDIA_REMOVE_BUTTON_CLASS,
  MESSAGE_MEDIA_UPLOAD_BAR_CLASS, MESSAGE_MEDIA_UPLOAD_OVERLAY_CLASS, MESSAGE_MEDIA_UPLOAD_PILL_CLASS,
  MESSAGE_MEDIA_UPLOAD_TRACK_CLASS, MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS, messageVideoAspectStyle,
  type MediaDownloadProgressSnapshot,
} from "./message-media-frame";

export interface LiveBlockImageProgress { readonly label: string; readonly pct: number; readonly measured: boolean }
export interface LiveBlockResolvedImage {
  readonly galleryId?: string; readonly url?: string; readonly poster?: string; readonly name?: string;
  readonly kind?: "image" | "video"; readonly width?: number; readonly height?: number;
  readonly removable?: boolean; readonly progress?: LiveBlockImageProgress;
  readonly downloadProgress?: MediaDownloadProgressSnapshot; readonly loadFailed?: boolean;
}
export type LiveBlockMediaPortalTarget =
  | { readonly kind: "attachment"; readonly refId: string }
  | { readonly kind: "markdown_image"; readonly src: string; readonly alt: string };
export interface LiveBlockImageResolver {
  readonly resolve: (src: string, alt: string) => LiveBlockResolvedImage | null;
  readonly onOpen?: (galleryId: string) => void;
  readonly onRemove?: (src: string, pos: number) => void;
  readonly onVideoMetadata?: (src: string, dimensions: { width: number; height: number }) => void;
  readonly canRenderViaPortal?: (refId: string) => boolean;
  readonly canRenderMarkdownImageViaPortal?: (src: string) => boolean;
}
export interface LiveBlockMediaPortalHost {
  readonly mount: (element: HTMLElement, target: LiveBlockMediaPortalTarget) => void;
  readonly unmount: (element: HTMLElement) => void;
}
export interface LiveBlockImageViewHandle { readonly refresh: () => void }

const IMAGE_RING_RADIUS = 15;
const IMAGE_RING_CIRCUMFERENCE = 2 * Math.PI * IMAGE_RING_RADIUS;
const NATURAL_IMAGE_CLASS =
  "group/img message-markdown-image relative mt-2 inline-block max-w-full align-top [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary";
const PORTAL_ATT_CLASS =
  "message-picture block max-w-full min-w-0 [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary";
const PORTAL_MD_CLASS =
  "inline-block max-w-full align-top [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary";

export function releaseMediaElement(element: HTMLMediaElement | null | undefined): void {
  if (!element) return;
  try { element.pause?.(); } catch {}
  element.removeAttribute?.("src");
  try { element.load?.(); } catch {}
}

/** Returns the document position of the enclosing table node around `selection.$from` (or `$head`), or `-1`. */
export function findEnclosingTablePos(state: EditorState, useHead = false): number {
  const $pos = useHead ? state.selection.$head : state.selection.$from;
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.spec.tableRole === "table") return $pos.before(depth);
  }
  return -1;
}

export function attachmentIdFromImageSrc(src: string): string | null {
  const id = lbnvAttachmentIdFromSrc(src, Boolean(channelMediaHash(src)));
  return id || null;
}

export function inlineImageAttachmentIdsOfDoc(doc: DocNode, uploads?: readonly MediaFile[]): Set<string> {
  const ids = new Set<string>();
  doc.descendants((node) => {
    for (const mark of node.marks) {
      const href = mark.type.name === "link" && mark.attrs.href;
      if (typeof href === "string" && channelMediaHash(href)) ids.add(href);
    }
    if (node.type.name !== "image") return true;
    const id = attachmentIdFromImageSrc(String(node.attrs.src ?? ""));
    if (id) ids.add(mediaPlace(uploads, id, node.attrs.alt)?.id ?? id);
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
  private portalHost: HTMLSpanElement | null = null;
  private portalKey: string | null = null;
  private mediaEl: HTMLImageElement | HTMLVideoElement | null = null;
  private openBtn: HTMLButtonElement | null = null;
  private lastUrl: string | undefined;
  private lastFallbackText: string | undefined;
  private lastSurfaceState: ChannelEditMediaSurfaceState | null = null;
  private downloadProgressRefs: { root: HTMLSpanElement; heading: HTMLSpanElement; bar: HTMLSpanElement; detail: HTMLSpanElement } | null = null;
  private overlayEl: HTMLDivElement | null = null;
  private overlayRefs: { svg: SVGSVGElement | null; progressCircle: SVGCircleElement | null; pill: HTMLSpanElement; bar: HTMLDivElement } | null = null;
  private removeBtn: HTMLButtonElement | null = null;
  private lastRemovable = false;
  private lastFrame: "natural" | "image_tile" | "video" | null = null;

  constructor(node: DocNode, view: EditorView, getPos: () => number | undefined, getResolver: () => LiveBlockImageResolver, registry?: Set<LiveBlockImageViewHandle>, portals?: LiveBlockMediaPortalHost) {
    this.node = node; this.view = view; this.getPos = getPos; this.getResolver = getResolver; this.registry = registry; this.portals = portals;
    this.dom = document.createElement("span");
    this.dom.contentEditable = "false";
    this.dom.dataset.testid = "live-block-inline-image";
    this.registry?.add(this);
    this.render();
  }

  refresh(): void { this.render(); }

  private detachPortalHost(): void {
    const host = this.portalHost;
    if (host) {
      this.portalHost = null;
      this.portals?.unmount(host);
      host.remove();
    }
    this.portalKey = null;
  }

  private resetBody(): void {
    if (this.mediaEl instanceof HTMLVideoElement) releaseMediaElement(this.mediaEl);
    this.dom.replaceChildren();
    this.mediaEl = null; this.openBtn = null; this.downloadProgressRefs = null;
    this.overlayEl = null; this.overlayRefs = null; this.removeBtn = null;
    this.lastRemovable = false; this.lastUrl = undefined; this.lastFallbackText = undefined;
  }

  private render(): void {
    const rawSrc = String(this.node.attrs.src ?? "");
    const rawAlt = String(this.node.attrs.alt ?? "");
    const refId = attachmentIdFromImageSrc(rawSrc);
    const isAttachment = refId !== null;
    const resolver = this.getResolver();
    const canPortalAtt = Boolean(isAttachment && this.portals && resolver.canRenderViaPortal?.(refId));
    const canPortalMd = Boolean(!isAttachment && this.portals && resolver.canRenderMarkdownImageViaPortal?.(rawSrc));
    const resolved = isAttachment && !canPortalAtt ? resolver.resolve(rawSrc, rawAlt) : null;
    const galleryId = resolved?.galleryId ?? refId;
    const isVideo = isAttachment && resolved?.kind === "video";
    const layoutMode = channelEditMediaFrameMode(true, isAttachment, isVideo);
    const effectiveUrl = isAttachment ? resolved?.url : rawSrc;
    const progress = resolved?.progress;
    const surfaceState = channelEditMediaSurfaceState(true, isAttachment, isVideo, Boolean(effectiveUrl), Boolean(resolved?.loadFailed));

    const plan = JSON.parse(lbnvPlanImageRender(JSON.stringify({
      rawSrc, rawAlt, refId: refId ?? "", hasPortals: Boolean(this.portals),
      canRenderViaPortal: canPortalAtt, canRenderMarkdownViaPortal: canPortalMd, portalKey: this.portalKey ?? "",
      isVideo, layoutMode, surfaceState, effectiveUrl: effectiveUrl ?? "", resolvedName: resolved?.name ?? "",
      hasProgress: Boolean(progress), progressPct: progress?.pct ?? 0, progressMeasured: Boolean(progress?.measured),
      removable: Boolean(resolved?.removable), lastFrame: this.lastFrame ?? "", lastSurfaceState: this.lastSurfaceState ?? "",
      lastUrl: this.lastUrl ?? "", lastFallbackText: this.lastFallbackText ?? "", lastRemovable: this.lastRemovable,
      hasMediaEl: Boolean(this.mediaEl), mediaIsVideo: this.mediaEl instanceof HTMLVideoElement,
      hasDownloadRefs: Boolean(this.downloadProgressRefs), hasRemoveBtn: Boolean(this.removeBtn),
    }))) as {
      mode: "portal_attachment" | "portal_markdown" | "inline";
      portalKey?: string; resetBody?: boolean; mountPortal?: boolean; unmountPortal?: boolean;
      frameChanged?: boolean; testId: string; label?: string; surfaceAction?: string;
      pct?: number; dashOffset?: number; barWidth?: number; removeAction?: string;
    };

    this.dom.dataset.attachmentSrc = rawSrc;
    this.dom.dataset.testid = plan.testId;
    if (plan.mode === "portal_attachment" || plan.mode === "portal_markdown") {
      if (plan.resetBody) { this.resetBody(); this.lastSurfaceState = null; this.lastFrame = null; this.dom.style.removeProperty("--message-video-aspect"); }
      const cls = plan.mode === "portal_attachment" ? PORTAL_ATT_CLASS : PORTAL_MD_CLASS;
      if (this.dom.className !== cls) this.dom.className = cls;
      if (!this.portalHost) {
        const host = document.createElement("span");
        host.className = "contents";
        host.dataset.liveBlockMediaPortalHost = "true";
        this.dom.append(host);
        this.portalHost = host;
      }
      if (plan.mountPortal) {
        this.portalKey = plan.portalKey!;
        this.portals?.mount(this.portalHost, plan.mode === "portal_attachment" ? { kind: "attachment", refId: refId! } : { kind: "markdown_image", src: rawSrc, alt: rawAlt });
      }
      return;
    }
    if (plan.unmountPortal || this.portalHost) { this.detachPortalHost(); }
    if (plan.frameChanged) {
      this.dom.className = layoutMode === "natural" ? NATURAL_IMAGE_CLASS : layoutMode === "video" ? MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS : MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS;
      this.lastFrame = layoutMode; this.lastUrl = undefined; this.lastSurfaceState = null; this.downloadProgressRefs = null; this.mediaEl = null;
    }
    const aspect = layoutMode === "video" ? messageVideoAspectStyle(resolved?.width, resolved?.height) : null;
    if (aspect) Object.assign(this.dom.style, aspect); else this.dom.style.removeProperty("--message-video-aspect");

    const label = plan.label!;
    if (plan.surfaceAction === "mount_video") {
      this.resetBody();
      const video = document.createElement("video");
      video.src = effectiveUrl!; if (resolved?.poster) video.poster = resolved.poster;
      video.controls = !progress; video.playsInline = true; video.preload = "metadata"; video.muted = Boolean(progress); video.draggable = false;
      video.className = "absolute inset-0 block h-full w-full bg-black object-contain";
      if (label) video.setAttribute("aria-label", label);
      video.addEventListener("loadedmetadata", () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) this.getResolver().onVideoMetadata?.(String(this.node.attrs.src ?? ""), { width: video.videoWidth, height: video.videoHeight });
      }, { once: true });
      this.dom.append(video); this.mediaEl = video; this.lastUrl = effectiveUrl; this.lastSurfaceState = "media";
    } else if (plan.surfaceAction === "mount_image") {
      this.resetBody();
      const img = document.createElement("img");
      img.src = effectiveUrl!; img.alt = label; img.draggable = false;
      img.className = layoutMode === "natural" ? "block max-h-[28rem] max-w-full object-contain" : "block aspect-square w-full rounded-[inherit] bg-transparent object-cover";
      if (layoutMode === "image_tile" && galleryId && resolver.onOpen) {
        const openBtn = document.createElement("button");
        openBtn.type = "button"; openBtn.className = "block h-full w-full cursor-zoom-in";
        openBtn.setAttribute("aria-label", `Open ${label}`); openBtn.dataset.lightboxOrigin = galleryId;
        openBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (!isFlowMediaDragClickSuppressed()) this.getResolver().onOpen?.(openBtn.dataset.lightboxOrigin ?? galleryId); });
        openBtn.append(img); this.dom.append(openBtn); this.openBtn = openBtn;
      } else { this.dom.append(img); this.openBtn = null; }
      this.mediaEl = img; this.lastUrl = effectiveUrl; this.lastSurfaceState = "media";
    } else if (plan.surfaceAction === "update_image" && this.mediaEl instanceof HTMLImageElement) {
      if (this.mediaEl.alt !== label) { this.mediaEl.alt = label; this.openBtn?.setAttribute("aria-label", `Open ${label}`); }
      if (this.openBtn && galleryId && this.openBtn.dataset.lightboxOrigin !== galleryId) this.openBtn.dataset.lightboxOrigin = galleryId;
      this.lastSurfaceState = "media";
    } else if (plan.surfaceAction === "update_video" && this.mediaEl instanceof HTMLVideoElement) {
      this.mediaEl.controls = !progress; this.mediaEl.muted = Boolean(progress);
      if (resolved?.poster && this.mediaEl.poster !== resolved.poster) this.mediaEl.poster = resolved.poster;
      this.lastSurfaceState = "media";
    } else if (plan.surfaceAction === "mount_download" || plan.surfaceAction === "update_download") {
      if (plan.surfaceAction === "mount_download") {
        this.resetBody();
        const root = document.createElement("span");
        root.setAttribute("role", "progressbar"); root.setAttribute("aria-label", MEDIA_VIDEO_DOWNLOAD_LABEL); root.setAttribute("aria-valuemin", "0"); root.setAttribute("aria-valuemax", "100");
        root.className = `${MEDIA_DOWNLOAD_PROGRESS_CLASS} absolute inset-0 text-white/90`;
        const heading = document.createElement("span"); heading.className = MEDIA_DOWNLOAD_PROGRESS_HEADING_CLASS;
        const track = document.createElement("span"); track.className = MEDIA_DOWNLOAD_PROGRESS_TRACK_CLASS;
        const bar = document.createElement("span"); bar.className = MEDIA_DOWNLOAD_PROGRESS_BAR_CLASS; track.append(bar);
        const detail = document.createElement("span"); detail.className = MEDIA_DOWNLOAD_PROGRESS_DETAIL_CLASS;
        root.append(heading, track, detail); this.dom.append(root);
        this.downloadProgressRefs = { root, heading, bar, detail }; this.lastSurfaceState = "download_progress";
      }
      const pLabel = resolved?.downloadProgress ? MEDIA_VIDEO_DOWNLOAD_LABEL : "Loading video";
      const fmt = formatMediaDownloadProgress(pLabel, resolved?.downloadProgress);
      const { root, heading, bar, detail } = this.downloadProgressRefs!;
      root.setAttribute("aria-label", pLabel); heading.textContent = fmt.heading;
      if (fmt.percent === null) { root.removeAttribute("aria-valuenow"); bar.dataset.indeterminate = "true"; bar.style.removeProperty("width"); }
      else { root.setAttribute("aria-valuenow", String(fmt.percent)); delete bar.dataset.indeterminate; bar.style.width = `${fmt.percent}%`; }
      if (fmt.detail) { root.setAttribute("aria-valuetext", fmt.detail); detail.textContent = fmt.detail; detail.style.display = ""; }
      else { root.removeAttribute("aria-valuetext"); detail.textContent = ""; detail.style.display = "none"; }
    } else if (plan.surfaceAction === "mount_unavailable") {
      this.resetBody();
      const notice = document.createElement("span");
      notice.className = MEDIA_UNAVAILABLE_CLASS; notice.dataset.state = "failed"; notice.setAttribute("role", "status"); notice.textContent = MEDIA_UNAVAILABLE_TEXT;
      this.dom.append(notice); this.lastSurfaceState = "unavailable";
    } else if (plan.surfaceAction === "mount_skeleton") {
      this.resetBody();
      const skel = document.createElement("span");
      skel.className = MEDIA_IMAGE_LOADING_SKELETON_CLASS; skel.setAttribute("role", "status"); skel.setAttribute("aria-label", MEDIA_IMAGE_LOADING_LABEL);
      this.dom.append(skel); this.lastSurfaceState = "loading_skeleton";
    } else if (plan.surfaceAction === "mount_fallback") {
      this.resetBody(); this.lastFallbackText = label;
      const fb = document.createElement("span");
      fb.dataset.testid = "live-block-media-placeholder";
      fb.className = isVideo ? "absolute inset-0 flex items-center justify-center bg-black/80 px-2.5 text-center text-xs text-white/70" : "flex aspect-square w-full items-center justify-center bg-muted px-2.5 py-1.5 text-center text-xs text-muted-foreground";
      fb.textContent = label; this.dom.append(fb); this.lastSurfaceState = "fallback_label";
    }

    if (progress) {
      if (!this.overlayEl || !this.overlayRefs) {
        const overlay = document.createElement("div");
        overlay.setAttribute("role", "progressbar"); overlay.setAttribute("aria-valuemin", "0"); overlay.setAttribute("aria-valuemax", "100");
        overlay.dataset.testid = "live-block-uploading"; overlay.className = MESSAGE_MEDIA_UPLOAD_OVERLAY_CLASS;
        let svg: SVGSVGElement | null = null;
        let progressCircle: SVGCircleElement | null = null;
        if (typeof document.createElementNS === "function") {
          const ns = "http://www.w3.org/2000/svg";
          svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 36 36"); svg.setAttribute("aria-hidden", "true");
          const mkCircle = (extra: Record<string, string>) => {
            const c = document.createElementNS(ns, "circle");
            for (const [k, v] of Object.entries({ cx: "18", cy: "18", r: String(IMAGE_RING_RADIUS), fill: "none", stroke: "currentColor", "stroke-width": "3", ...extra })) c.setAttribute(k, v);
            return c;
          };
          progressCircle = mkCircle({ "stroke-linecap": "round", transform: "rotate(-90 18 18)", "stroke-dasharray": String(IMAGE_RING_CIRCUMFERENCE) });
          svg.append(mkCircle({ "stroke-opacity": "0.3" }), progressCircle);
          overlay.append(svg);
        }
        const pill = document.createElement("span"); pill.className = MESSAGE_MEDIA_UPLOAD_PILL_CLASS;
        const track = document.createElement("div"); track.className = MESSAGE_MEDIA_UPLOAD_TRACK_CLASS;
        const bar = document.createElement("div"); bar.className = MESSAGE_MEDIA_UPLOAD_BAR_CLASS; track.append(bar);
        overlay.append(pill, track); this.dom.append(overlay);
        this.overlayEl = overlay; this.overlayRefs = { svg, progressCircle, pill, bar };
      }
      this.overlayEl.setAttribute("aria-label", `${progress.label} ${label}`);
      if (progress.measured) this.overlayEl.setAttribute("aria-valuenow", String(plan.pct!)); else this.overlayEl.removeAttribute("aria-valuenow");
      this.overlayRefs.svg?.setAttribute("class", progress.measured ? "size-8" : "size-8 animate-spin");
      this.overlayRefs.progressCircle?.setAttribute("stroke-dashoffset", String(plan.dashOffset!));
      if (this.overlayRefs.pill.textContent !== progress.label) this.overlayRefs.pill.textContent = progress.label;
      this.overlayRefs.bar.style.width = `${plan.barWidth!}%`;
    } else if (this.overlayEl) { this.overlayEl.remove(); this.overlayEl = null; this.overlayRefs = null; }

    if (plan.removeAction === "mount") {
      const remove = document.createElement("button");
      remove.type = "button"; remove.className = `${MESSAGE_MEDIA_REMOVE_BUTTON_CLASS} opacity-100 sm:opacity-0 sm:group-hover/img:opacity-100 sm:group-focus-within/img:opacity-100`;
      remove.setAttribute("aria-label", `Remove ${label}`);
      remove.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
      remove.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
      remove.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        if (!e.isTrusted || this.view.isDestroyed || !this.view.editable) return;
        const pos = this.getPos();
        if (pos !== undefined) this.getResolver().onRemove?.(String(this.node.attrs.src ?? ""), pos);
      });
      this.dom.append(remove); this.removeBtn = remove; this.lastRemovable = true;
    } else if (plan.removeAction === "remove") { this.removeBtn?.remove(); this.removeBtn = null; this.lastRemovable = false; }
    else if (plan.removeAction === "update_label") this.removeBtn?.setAttribute("aria-label", `Remove ${label}`);
  }

  update(node: DocNode): boolean { if (node.type !== this.node.type) return false; this.node = node; this.render(); return true; }
  destroy(): void {
    if (this.mediaEl instanceof HTMLVideoElement) { releaseMediaElement(this.mediaEl); this.mediaEl = null; }
    this.openBtn = null; this.overlayEl = null; this.overlayRefs = null;
    if (this.portalHost !== null || this.portalKey !== null) { this.detachPortalHost(); }
    this.registry?.delete(this);
  }
  stopEvent(event: Event): boolean {
    const ptr = resolveMediaPointerStopEvent(event);
    if (ptr !== null) return ptr;
    const isMedia = (typeof HTMLVideoElement !== "undefined" && event.target instanceof HTMLVideoElement) || (this.portalKey !== null && typeof HTMLAudioElement !== "undefined" && event.target instanceof HTMLAudioElement);
    if (isMedia) return true;
    return event.target instanceof Element && Boolean(event.target.closest(this.portalKey !== null ? "button, a, video, audio, [role='button'], .media-download-progress, [data-inline-edit-bypass]" : "button"));
  }
  ignoreMutation(): boolean { return true; }
}

export function liveBlockImageView(getResolver: () => LiveBlockImageResolver, registry?: Set<LiveBlockImageViewHandle>, portals?: LiveBlockMediaPortalHost) {
  return (node: DocNode, view: EditorView, getPos: () => number | undefined): NodeView => new LiveBlockImageNodeView(node, view, getPos, getResolver, registry, portals);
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

  constructor(node: DocNode, getFoldStore?: () => DocumentBlockFoldStore | undefined, options?: { readonly view?: EditorView; readonly getPos?: () => number | undefined; readonly mermaidOnly?: boolean }) {
    this.node = node; this.view = options?.view; this.getPos = options?.getPos; this.mermaidOnly = Boolean(options?.mermaidOnly); this.getFoldStore = getFoldStore;
    const language = lbnvNormalizeCodeLanguage(typeof node.attrs.language === "string" ? node.attrs.language : "");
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
        this.mermaidError = null; this.showMermaidSource = !this.showMermaidSource;
        const s = this.getFoldStore?.();
        if (s) { if (this.showMermaidSource) s.sourceViewMermaidBlocks.add(this.foldKey); else s.sourceViewMermaidBlocks.delete(this.foldKey); }
        this.syncPresentation();
        if (this.showMermaidSource && this.view && !this.view.isDestroyed && this.view.editable && this.getPos) {
          const pos = this.getPos();
          if (typeof pos === "number") {
            try {
              this.view.dispatch(this.view.state.tr.setSelection(TextSelection.create(this.view.state.doc, Math.min(pos + 1 + this.node.content.size, this.view.state.doc.content.size))));
              this.view.focus();
            } catch {}
          }
        }
      },
      onToggleWrap: () => {
        this.wrapped = !this.wrapped;
        const s = this.getFoldStore?.();
        if (s) { if (this.wrapped) s.wrappedCodeBlocks.add(this.foldKey); else s.wrappedCodeBlocks.delete(this.foldKey); }
        this.syncPresentation();
      },
      onCopy: () => {
        const raw = (this.node.textContent ?? "").replace(/\n$/u, "");
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) void navigator.clipboard.writeText(raw).catch(() => undefined);
        this.copied = true; this.syncPresentation();
        if (this.copiedTimer !== null) window.clearTimeout(this.copiedTimer);
        this.copiedTimer = window.setTimeout(() => { this.copiedTimer = null; this.copied = false; this.syncPresentation(); }, 1400);
      },
    });
    this.bodyWrap = document.createElement("div");
    this.preEl = document.createElement("pre");
    this.preEl.className = `${CODE_BLOCK_PRE_BASE_CLASS} ${CODE_BLOCK_PRE_PADDING_NORMAL}`;
    this.contentDOM = document.createElement("code");
    this.preEl.append(this.contentDOM); this.bodyWrap.append(this.preEl); this.dom.append(this.headerRefs.header, this.bodyWrap);
    this.syncPresentation();
  }

  private ensureMermaidElements() {
    const insertBeforeBody = (el: HTMLElement) => { if (!el.parentNode) { if (typeof this.dom.insertBefore === "function") this.dom.insertBefore(el, this.bodyWrap); else this.dom.append(el); } };
    if (!this.mermaidCanvas) {
      const c = document.createElement("div");
      c.className = CODE_BLOCK_MERMAID_CANVAS_CLASS; c.contentEditable = "false"; c.dataset.inlineEditBypass = "true"; c.dataset.mermaidCanvas = "true";
      this.mermaidCanvas = c;
    }
    if (!this.mermaidErrorBanner) {
      const b = document.createElement("div");
      b.className = CODE_BLOCK_MERMAID_ERROR_CLASS; b.contentEditable = "false"; b.dataset.inlineEditBypass = "true"; b.setAttribute("role", "status"); b.hidden = true;
      this.mermaidErrorBanner = b;
    }
    insertBeforeBody(this.mermaidCanvas); insertBeforeBody(this.mermaidErrorBanner);
    return { canvas: this.mermaidCanvas, errorBanner: this.mermaidErrorBanner };
  }

  private teardownMermaidElements(): void {
    this.cancelMermaidRender?.(); this.cancelMermaidRender = null; this.lastRenderedMermaidSource = null; this.mermaidError = null;
    this.mermaidCanvas?.remove(); this.mermaidCanvas = null;
    this.mermaidErrorBanner?.remove(); this.mermaidErrorBanner = null;
  }

  private syncPresentation(): void {
    const language = lbnvNormalizeCodeLanguage(typeof this.node.attrs.language === "string" ? this.node.attrs.language : "");
    const text = (this.node.textContent ?? "").replace(/\n$/u, "");
    const lineCount = countCodeLines(text);
    const label = codeLanguageLabel(language);
    const isMermaid = isMermaidLanguage(language);
    const normalizedMermaid = isMermaid ? normalizeMermaidSource(text) : "";
    const plan = JSON.parse(lbnvPlanCodeBlockSync(JSON.stringify({
      isMermaid, normalizedMermaid, showMermaidSource: this.showMermaidSource, mermaidError: this.mermaidError ?? "",
      lastRenderedMermaidSource: this.lastRenderedMermaidSource ?? "", lineCount, longThreshold: LONG_CODE_LINE_THRESHOLD,
      shouldCollapseLong: shouldCollapseLongCode({ lineCount, hasTrace: false, userExpanded: this.expanded, caretInside: false }),
    }))) as { headerShowMermaidSource: boolean; startMermaidRender: boolean; canvasHidden: boolean; errorHidden: boolean; bodyHidden: boolean; isCollapsibleLong: boolean; isCollapsedLong: boolean };

    if (language) { this.dom.dataset.language = language; this.dom.dataset.languageLabel = label.name; this.preEl.dataset.language = language; }
    else { delete this.dom.dataset.language; delete this.dom.dataset.languageLabel; delete this.preEl.dataset.language; }
    if (isMermaid) this.dom.dataset.mermaid = "true"; else delete this.dom.dataset.mermaid;

    syncCodeBlockHeaderDom(this.headerRefs, {
      language, displayName: label.name, kind: label.kind, lineCount, wrapped: this.wrapped, copied: this.copied,
      isMermaid, showMermaidSource: plan.headerShowMermaidSource,
    });

    if (isMermaid) {
      const { canvas, errorBanner } = this.ensureMermaidElements();
      if (plan.startMermaidRender) {
        this.cancelMermaidRender?.(); this.lastRenderedMermaidSource = normalizedMermaid; this.mermaidError = null;
        let inSync = true;
        this.cancelMermaidRender = hydrateMermaidCanvasElement(canvas, normalizedMermaid, {
          onRendered: () => { this.mermaidError = null; if (!inSync) this.syncPresentation(); },
          onError: (msg) => { this.mermaidError = msg || "Unable to render diagram"; if (!inSync) this.syncPresentation(); },
        });
        inSync = false;
      }
      const hasErr = Boolean(this.mermaidError);
      canvas.hidden = plan.canvasHidden || hasErr;
      errorBanner.hidden = plan.errorHidden && !hasErr;
      errorBanner.textContent = hasErr ? (this.mermaidError ?? "") : "";
      this.bodyWrap.hidden = plan.bodyHidden && !hasErr;
    } else { this.teardownMermaidElements(); this.bodyWrap.hidden = false; }

    this.contentDOM.className = `${CODE_BLOCK_CODE_BASE_CLASS} ${this.wrapped ? CODE_BLOCK_CODE_WRAPPED_CLASS : CODE_BLOCK_CODE_UNWRAPPED_CLASS}`;
    this.bodyWrap.className = plan.isCollapsedLong ? CODE_BLOCK_COLLAPSED_WRAP_CLASS : "";
    if (plan.isCollapsedLong && !this.fadeEl) {
      const fade = document.createElement("div"); fade.setAttribute("aria-hidden", "true"); fade.contentEditable = "false"; fade.className = CODE_BLOCK_FADE_CLASS;
      this.bodyWrap.append(fade); this.fadeEl = fade;
    } else if (!plan.isCollapsedLong && this.fadeEl) { this.fadeEl.remove(); this.fadeEl = null; }

    if (plan.isCollapsibleLong) {
      if (!this.expandRefs) {
        this.expandRefs = createCodeBlockExpandDom(document, () => {
          this.expanded = !this.expanded;
          const s = this.getFoldStore?.();
          if (s) { if (this.expanded) s.expandedCodeBlocks.add(this.foldKey); else s.expandedCodeBlocks.delete(this.foldKey); }
          this.syncPresentation();
        });
        this.dom.append(this.expandRefs.button);
      }
      syncCodeBlockExpandDom(this.expandRefs, lineCount, this.expanded);
    } else if (this.expandRefs) { this.expandRefs.button.remove(); this.expandRefs = null; }
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const nextLang = lbnvNormalizeCodeLanguage(typeof node.attrs.language === "string" ? node.attrs.language : "");
    if (this.mermaidOnly && !isMermaidLanguage(nextLang)) return false;
    this.node = node;
    const nextKey = codeBlockFoldKey(nextLang, (node.textContent ?? "").replace(/\n$/u, ""));
    if (nextKey !== this.foldKey) {
      const s = this.getFoldStore?.();
      if (s) {
        if (this.expanded) { s.expandedCodeBlocks.delete(this.foldKey); s.expandedCodeBlocks.add(nextKey); }
        if (this.wrapped) { s.wrappedCodeBlocks.delete(this.foldKey); s.wrappedCodeBlocks.add(nextKey); }
        if (this.showMermaidSource) { s.sourceViewMermaidBlocks.delete(this.foldKey); s.sourceViewMermaidBlocks.add(nextKey); }
      }
      this.foldKey = nextKey;
    }
    this.syncPresentation();
    return true;
  }

  destroy(): void {
    this.cancelMermaidRender?.(); this.cancelMermaidRender = null;
    if (this.copiedTimer !== null) { window.clearTimeout(this.copiedTimer); this.copiedTimer = null; }
  }
  stopEvent(event: Event): boolean {
    const t = event.target instanceof Node ? event.target : null;
    return Boolean(t && (this.headerRefs.header.contains(t) || this.mermaidCanvas?.contains(t) || this.mermaidErrorBanner?.contains(t) || this.expandRefs?.button.contains(t)));
  }
  ignoreMutation(m: MutationRecord | { type: string; target: Node }): boolean {
    const t = m.target;
    for (const el of [this.headerRefs.header, this.mermaidCanvas, this.mermaidErrorBanner, this.expandRefs?.button, this.fadeEl]) {
      if (el && (el === t || el.contains(t))) return true;
    }
    return m.type === "attributes" && (t === this.dom || t === this.bodyWrap || t === this.preEl || t === this.contentDOM);
  }
}

class PlainPageCodeBlockNodeView implements NodeView {
  dom: HTMLPreElement;
  contentDOM: HTMLElement;
  private node: DocNode;
  constructor(node: DocNode) {
    this.node = node; this.dom = document.createElement("pre"); this.contentDOM = document.createElement("code");
    this.dom.append(this.contentDOM); this.syncLanguage(node);
  }
  private syncLanguage(node: DocNode): void {
    const raw = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    if (raw) this.dom.dataset.language = raw; else delete this.dom.dataset.language;
  }
  update(node: DocNode): boolean {
    if (node.type !== this.node.type || isMermaidLanguage(lbnvNormalizeCodeLanguage(typeof node.attrs.language === "string" ? node.attrs.language : ""))) return false;
    this.node = node; this.syncLanguage(node); return true;
  }
  ignoreMutation(m: MutationRecord | { type: string; target: Node }): boolean {
    return m.type === "attributes" && (m.target === this.dom || m.target === this.contentDOM);
  }
}

export function liveBlockCodeBlockView(getFoldStore?: () => DocumentBlockFoldStore | undefined) {
  return (node: DocNode, view?: EditorView, getPos?: () => number | undefined): NodeView => new LiveBlockCodeBlockNodeView(node, getFoldStore, { view, getPos });
}

export function pageMermaidCodeBlockView() {
  return (node: DocNode, view: EditorView, getPos: () => number | undefined): NodeView =>
    isMermaidLanguage(lbnvNormalizeCodeLanguage(typeof node.attrs.language === "string" ? node.attrs.language : ""))
      ? new LiveBlockCodeBlockNodeView(node, undefined, { view, getPos, mermaidOnly: true })
      : new PlainPageCodeBlockNodeView(node);
}

export function isAttachmentPictureRowParagraph(node: DocNode): boolean {
  const kinds: string[] = [];
  for (let i = 0; i < node.childCount; i += 1) {
    const child = node.child(i);
    if (child.type.name === "image" && attachmentIdFromImageSrc(String(child.attrs.src ?? ""))) kinds.push("attachment_image");
    else if (child.type.name === "hard_break") kinds.push("hard_break");
    else if (child.isText && !(child.text ?? "").trim()) kinds.push("blank_text");
    else kinds.push("other");
  }
  return lbnvIsAttachmentPictureRow(node.type.name, kinds);
}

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
    this.dom = document.createElement("div"); this.dom.className = MESSAGE_TABLE_SCROLL_CLASS_NAME;
    const tabIndex = tableScrollWrapperTabIndex(true);
    if (tabIndex !== undefined) this.dom.tabIndex = tabIndex;
    this.table = document.createElement("table"); this.table.className = MESSAGE_TABLE_CLASS_NAME;
    const tbody = document.createElement("tbody"); this.table.append(tbody); this.dom.append(this.table); this.contentDOM = tbody;
  }
  update(node: DocNode): boolean { return node.type.name === "table"; }
  ignoreMutation(m: MutationRecord | { type: string; target: Node }): boolean { return m.type === "attributes" && (m.target === this.dom || m.target === this.table); }
}

export function liveBlockTableView(): (node: DocNode) => NodeView { return () => new LiveBlockTableNodeView(); }
export function captureTableScrollOffsets(root: ParentNode | null | undefined): number[] {
  return root ? Array.from(root.querySelectorAll<HTMLElement>(".message-table-scroll"), (el) => el.scrollLeft) : [];
}

export function restoreTableScrollOffsets(root: ParentNode | null | undefined, offsets: readonly number[] | null | undefined): void {
  if (!root || !offsets?.length) return;
  const scrollers = root.querySelectorAll<HTMLElement>(".message-table-scroll");
  for (let i = 0; i < Math.min(scrollers.length, offsets.length); i += 1) {
    const scroller = scrollers[i]; const desired = offsets[i];
    if (scroller && desired !== undefined && desired > 0) scroller.scrollLeft = tableClampScrollLeft(desired, scroller.scrollWidth, scroller.clientWidth);
  }
}

export function revealCaretInHorizontalTable(view: EditorView): void {
  if (view.isDestroyed || !view.hasFocus()) return;
  const { $head } = view.state.selection;
  let insideTable = false;
  for (let depth = $head.depth; depth > 0; depth -= 1) if ($head.node(depth).type.spec.tableRole === "table") { insideTable = true; break; }
  if (!insideTable) return;
  try {
    const { node } = view.domAtPos($head.pos);
    const scroller = (node instanceof HTMLElement ? node : node.parentElement)?.closest<HTMLElement>(".message-table-scroll");
    if (!scroller || !view.dom.contains(scroller) || !tableCanScrollHorizontally(scroller.scrollWidth, scroller.clientWidth)) return;
    const coords = view.coordsAtPos($head.pos);
    const rect = scroller.getBoundingClientRect();
    const caretLeft = scroller.scrollLeft + (coords.left - rect.left);
    const nextScrollLeft = tableRevealCaretScroll({
      scrollLeft: scroller.scrollLeft, clientWidth: scroller.clientWidth, scrollWidth: scroller.scrollWidth,
      caretLeft, caretRight: Math.max(caretLeft, scroller.scrollLeft + (coords.right - rect.left)), marginPx: TABLE_CARET_REVEAL_MARGIN_PX,
    });
    if (Math.abs(nextScrollLeft - scroller.scrollLeft) > 0.5) scroller.scrollLeft = nextScrollLeft;
  } catch {}
}

export function tableHorizontalScrollPlugin(): Plugin {
  return new Plugin({
    view: () => ({
      update(view, prevState) {
        if (view.hasFocus() && (view.state.doc !== prevState.doc || !view.state.selection.eq(prevState.selection))) revealCaretInHorizontalTable(view);
      },
    }),
  });
}
