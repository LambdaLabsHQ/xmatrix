import { PAGE_MEDIA_TYPES, pageMediaReference, parsePageFile, parsePageMedia } from "@xmatrix/protocol";
import { RELAY_V2_BLOB_MAX_BYTES } from "@xmatrix/protocol/relay-v2/message-attachment";
import { pageSchema } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { sha256BlobWithPartStates, type PreparedBlobHash } from "@/lib/relay-v2/message-attachment-upload-client";
import { sealDocumentCommand } from "../document/document-transaction";
import { isMediaControlHit, resolveMediaPointerStopEvent } from "../document/flow-media-selection";
import { releaseMediaElement } from "../dashboard/live-block-node-views";
import {
  readNativeClipboardImageFiles,
  shouldQueryNativeClipboardImages,
} from "../dashboard/native-clipboard-images";
import {
  addPendingMediaPlaceholders, attachRemovePendingMediaMeta, buildPageMediaInsertTransaction,
  buildPendingMediaDecorations, findPendingMediaPlaceholder, isSelectionAtPendingMedia, pageMediaOwnKey,
  pageMediaOwnSpec, removePendingMediaPlaceholder, resolvePendingMediaTarget, retainPageMedia,
  updatePendingMediaProgress, type LocalMedia, type PendingMediaPlaceholder,
} from "./page-media-own";

export { pageMediaOwnKey };
export type { LocalMedia };

/**
 * Images and videos pasted or dropped into a page. The file is uploaded into
 * the Space's private storage and the page's text gets a markdown image,
 * `![name](xmatrix:page-media/<sha-256>.<ext>)`; the page draws it from the
 * Hub, as whoever reads it, and a video as a player.
 */

/** Where the page reads a file it shows (`<sha-256>.<ext>`); none when it cannot be read here. */
export type PageMediaUrl = (file: string) => string | undefined;

/** Uploads a file into the page and keeps it there; rejects with what went wrong. */
export type UploadPageMedia = (
  file: File,
  onProgress: (percent: number) => void,
  precomputedHash?: PreparedBlobHash,
) => Promise<void>;

/** One reading a page's media is drawn from, local files first. */
export interface PageMediaSource {
  url: PageMediaUrl;
  local?: (file: string) => LocalMedia | undefined;
}

const SHOWN_TYPES = new Set<string>(Object.values(PAGE_MEDIA_TYPES));
/** `accept` attribute for `<input type="file">` picking inline page images and videos. */
export const PAGE_MEDIA_ACCEPT = `image/*,video/*,${Object.keys(PAGE_MEDIA_TYPES).map((ext) => `.${ext}`).join(",")}`;
const SUPPORTED_MEDIA_MESSAGE = "Pages support PNG, JPEG, GIF, WebP, AVIF, MP4, WebM, and MOV files.";
/** A file another writer has only just pasted is still uploading; it is read again a few times. */
const UNSAVED_RETRY_MS = [2_000, 4_000, 8_000, 15_000, 30_000, 60_000];

const mediaElementCleanups = new WeakMap<HTMLElement, () => void>();

/**
 * Resolves a downloadable `xmatrix:page-file/<sha256>.<ext>` attachment link to
 * the authenticated `/files/:file` endpoint and a safe download filename.
 */
export function resolvePageFileDownloadHref(
  rawHref: string,
  mediaUrl: PageMediaUrl | undefined,
  label?: string | null,
): { readonly href: string; readonly filename: string } | null {
  if (!mediaUrl) return null;
  const parsed = parsePageFile(rawHref);
  if (!parsed) return null;
  const base = mediaUrl(parsed.file);
  if (!base) return null;
  const fileEndpoint = base.replace(/\/media\/([^/?#]+)$/u, "/files/$1");
  const trimmedLabel = label?.trim() ?? "";
  const dotIndex = parsed.file.lastIndexOf(".");
  const dotExt = dotIndex >= 0 ? parsed.file.slice(dotIndex) : "";
  const filename = trimmedLabel
    ? (dotExt && !trimmedLabel.toLowerCase().endsWith(dotExt) ? `${trimmedLabel}${dotExt}` : trimmedLabel)
    : parsed.file;
  const href = trimmedLabel ? `${fileEndpoint}?name=${encodeURIComponent(filename)}` : fileEndpoint;
  return { href, filename };
}

/**
 * The element a page shows a file as: an image, or a video with its controls.
 * A file not readable yet is tried again, a bounded number of times.
 */
export function pageMediaElement(src: string, alt: string, source: PageMediaSource | undefined): HTMLElement | null {
  const media = parsePageMedia(src);
  if (!media) return null;
  const frame = document.createElement("span");
  frame.className = "page-media";
  frame.contentEditable = "false";
  frame.dataset.testid = "page-media";
  const element = media.video ? document.createElement("video") : document.createElement("img");
  if (element instanceof HTMLVideoElement) {
    element.controls = true;
    element.preload = "metadata";
    element.playsInline = true;
    if (alt) element.title = alt;
  } else {
    element.alt = alt;
    element.draggable = false;
  }
  frame.append(element);
  const local = source?.local?.(media.file);
  const remote = source?.url(media.file);
  let cleanupLocal: (() => void) | undefined;
  let retryTimer: number | undefined;
  if (local) {
    element.src = local.url;
    const progress = () => {
      if (local.progress === null) delete frame.dataset.uploading;
      else frame.dataset.uploading = String(local.progress);
    };
    progress();
    local.listeners.add(progress);
    cleanupLocal = () => { local.listeners.delete(progress); };
  } else if (remote) {
    let attempt = 0;
    frame.dataset.state = "loading";
    const loaded = () => { frame.dataset.state = "ready"; };
    element.addEventListener(element instanceof HTMLVideoElement ? "loadedmetadata" : "load", loaded);
    element.addEventListener("error", () => {
      const delay = UNSAVED_RETRY_MS[attempt++];
      if (delay === undefined || !frame.isConnected) {
        frame.dataset.state = "missing";
        return;
      }
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined;
        if (frame.isConnected) element.src = `${remote}?attempt=${attempt}`;
      }, delay);
    });
    element.src = remote;
  } else {
    frame.dataset.state = "missing";
  }
  mediaElementCleanups.set(frame, () => {
    cleanupLocal?.();
    if (retryTimer !== undefined) {
      window.clearTimeout(retryTimer);
      retryTimer = undefined;
    }
    if (element instanceof HTMLVideoElement) {
      releaseMediaElement(element);
    }
  });
  return frame;
}

/** An image node as the page draws it: its pasted file from the Hub, any other image as written. */
class ImageView implements NodeView {
  dom: HTMLElement;

  constructor(private node: DocNode, source: PageMediaSource | undefined) {
    const src = node.attrs.src as string;
    const alt = node.attrs.alt as string;
    this.dom = pageMediaElement(src, alt, source) ?? Object.assign(document.createElement("img"),
      { src, alt, ...(node.attrs.title ? { title: node.attrs.title as string } : {}) });
  }

  update(node: DocNode) {
    return node.type === this.node.type && node.attrs.src === this.node.attrs.src && node.attrs.alt === this.node.attrs.alt
      && node.attrs.title === this.node.attrs.title;
  }

  destroy() {
    mediaElementCleanups.get(this.dom)?.();
    mediaElementCleanups.delete(this.dom);
  }

  /** Keep native `<video controls>` transport interactive while letting marquee drags pass through. */
  stopEvent(event: Event) {
    const pointerDecision = resolveMediaPointerStopEvent(event);
    if (pointerDecision !== null) return pointerDecision;
    return isMediaControlHit(event.target);
  }

  ignoreMutation() {
    return true;
  }
}

export function imageView(source: () => PageMediaSource | undefined): (node: DocNode) => NodeView {
  return (node: DocNode) => new ImageView(node, source());
}

const MIME_ALIASES: Readonly<Record<string, string>> = {
  "image/jpg": "image/jpeg",
};

function resolvePageMediaFile(file: File): File | null {
  const rawType = (file.type || "").trim().toLowerCase();
  const normalized = MIME_ALIASES[rawType] ?? rawType;
  if (SHOWN_TYPES.has(normalized)) {
    return normalized === file.type
      ? file
      : new File([file], file.name || "image", { type: normalized, lastModified: file.lastModified });
  }
  const extMatch = /\.([a-z0-9]+)$/iu.exec(file.name || "");
  const ext = extMatch?.[1]?.toLowerCase() ?? "";
  const inferred = ext && Object.hasOwn(PAGE_MEDIA_TYPES, ext) ? PAGE_MEDIA_TYPES[ext]! : "";
  if (inferred && SHOWN_TYPES.has(inferred)) {
    return new File([file], file.name || `image.${ext}`, { type: inferred, lastModified: file.lastModified });
  }
  return null;
}

function mediaFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const raw: File[] = [];
  if (data.items && data.items.length > 0) {
    for (let index = 0; index < data.items.length; index += 1) {
      const item = data.items[index];
      if (!item || (item.kind && item.kind !== "file")) continue;
      const file = item.getAsFile ? item.getAsFile() : null;
      if (file) raw.push(file);
    }
  }
  if (raw.length === 0 && data.files && data.files.length > 0) {
    for (let index = 0; index < data.files.length; index += 1) {
      const file = data.files[index];
      if (file) raw.push(file);
    }
  }
  const resolved: File[] = [];
  for (const file of raw) {
    const normalized = resolvePageMediaFile(file);
    if (normalized) resolved.push(normalized);
  }
  return resolved;
}

export type PageMediaInsertAt = number | null | "end";

export interface PageMediaInsertOptions {
  upload: () => UploadPageMedia | undefined;
  local: Map<string, LocalMedia>;
  onFailure: (message: string) => void;
  /** When true (explicit file-picker upload), report unsupported selections instead of ignoring them silently. */
  reportUnsupported?: boolean;
}

/**
 * Uploads one or more image/video files into a page and places them inline at
 * the caret, at an explicit document position, or in a new trailing paragraph.
 */
export async function insertPageMediaFiles(
  view: EditorView,
  rawFiles: readonly File[],
  at: PageMediaInsertAt,
  input: PageMediaInsertOptions,
): Promise<void> {
  const upload = input.upload();
  if (!upload || rawFiles.length === 0) return;
  const resolved: File[] = [];
  let unsupportedCount = 0;
  for (const file of rawFiles) {
    const normalized = resolvePageMediaFile(file);
    if (normalized) resolved.push(normalized);
    else unsupportedCount += 1;
  }
  if (unsupportedCount > 0 && input.reportUnsupported) {
    input.onFailure(SUPPORTED_MEDIA_MESSAGE);
  }
  if (!resolved.length) return;
  const accepted = resolved.filter((file) => {
    if (file.size <= RELAY_V2_BLOB_MAX_BYTES) return true;
    input.onFailure(`${file.name || "The file"} is larger than ${RELAY_V2_BLOB_MAX_BYTES / 1024 ** 3} GB.`);
    return false;
  });
  if (!accepted.length || view.isDestroyed) return;
  const target = resolvePendingMediaTarget(view.state.doc, view.state.selection, at);
  const pendingItems = accepted.map((file) => {
    const id = crypto.randomUUID();
    const previewUrl = URL.createObjectURL(file);
    const placeholder: PendingMediaPlaceholder = {
      id,
      pos: target.pos,
      ...(target.atEnd ? { atEnd: true } : {}),
      name: file.name || "",
      previewUrl,
      video: file.type.startsWith("video/"),
      progress: 0,
    };
    return { id, file, previewUrl, placeholder };
  });
  // Keep unuploaded media strictly in local L0 decorations mapped through `tr.mapping`;
  // never mutate L3 `Y.Doc` until the upload succeeds.
  view.dispatch(addPendingMediaPlaceholders(view.state, pendingItems.map((item) => item.placeholder), target.selectionPos));
  if (!view.isDestroyed && view.editable) {
    if (!view.hasFocus()) {
      view.dom.focus({ preventScroll: true });
      view.focus();
    }
    recommitFocusedSelection(view.dom);
  }

  await Promise.all(pendingItems.map(async ({ id, file, previewUrl }) => {
    let previewTransferred = false;
    try {
      const precomputedHash = await sha256BlobWithPartStates(file);
      const src = pageMediaReference(precomputedHash.contentHash, file.type);
      const parsed = src ? parsePageMedia(src) : null;
      if (!src || !parsed) {
        throw new Error(SUPPORTED_MEDIA_MESSAGE);
      }
      await upload(file, (percent) => {
        if (!view.isDestroyed) {
          view.dispatch(updatePendingMediaProgress(view.state, id, percent));
        }
      }, precomputedHash);
      if (view.isDestroyed) return;
      const retained = retainPageMedia(input.local, parsed.file, () => {
        previewTransferred = true;
        return previewUrl;
      });
      retained.progress = null;
      for (const listener of retained.listeners) listener();
      retained.listeners.clear();
      const mapped = findPendingMediaPlaceholder(view.state, id);
      const targetAt: PageMediaInsertAt = mapped
        ? (mapped.atEnd ? "end" : mapped.pos)
        : at;
      const preserveMovedSelection = Boolean(mapped) && !isSelectionAtPendingMedia(view.state, mapped!);
      const imageNode = pageSchema.nodes.image.create({ src, alt: file.name || "" });
      const { tr } = buildPageMediaInsertTransaction(view.state, [imageNode], targetAt, { preserveMovedSelection });
      attachRemovePendingMediaMeta(tr, id);
      view.dispatch(sealDocumentCommand(tr.scrollIntoView()));
      if (!preserveMovedSelection && !view.isDestroyed && view.hasFocus()) {
        recommitFocusedSelection(view.dom);
      }
    } catch (error: unknown) {
      input.onFailure(`${file.name || "The file"} could not be uploaded${
        error instanceof Error && error.message ? `: ${error.message}` : "."}`);
      if (!view.isDestroyed) {
        view.dispatch(removePendingMediaPlaceholder(view.state, id));
      }
    } finally {
      if (!previewTransferred) URL.revokeObjectURL(previewUrl);
    }
  }));
}

/**
 * Pasting or dropping images and videos uploads them into the page: each renders
 * locally as an L0 uploading placeholder until the Hub accepts the blob, then commits
 * into the shared Y.Doc at its mapped position. Failed uploads leave Y.Doc untouched.
 */
export function pageMediaPaste(input: {
  upload: () => UploadPageMedia | undefined;
  local: Map<string, LocalMedia>;
  onFailure: (message: string) => void;
}): Plugin {
  const unread = () => input.onFailure("The file could not be read.");
  return new Plugin({
    key: pageMediaOwnKey,
    state: pageMediaOwnSpec(),
    props: {
      decorations(state) {
        return buildPendingMediaDecorations(state);
      },
      handlePaste(view, event) {
        if (!view.editable || view.state.selection.$from.parent.type.spec.code) return false;
        const files = mediaFiles(event.clipboardData);
        if (!files.length) {
          const bridge = getDesktopBridge();
          if (!bridge?.getClipboardImages || !shouldQueryNativeClipboardImages(event.clipboardData)) {
            return false;
          }
          const fallbackPlainText = event.clipboardData
            ? (event.clipboardData.getData("text/plain") || event.clipboardData.getData("text"))
            : "";
          event.preventDefault();
          void readNativeClipboardImageFiles(bridge).then(({ files: nativeFiles, error }) => {
            if (view.isDestroyed) return;
            if (nativeFiles.length > 0) {
              insertPageMediaFiles(view, nativeFiles, null, input).catch(unread);
              return;
            }
            if (error) {
              input.onFailure(error);
              return;
            }
            if (fallbackPlainText) {
              const { from, to } = view.state.selection;
              view.dispatch(sealDocumentCommand(view.state.tr.insertText(fallbackPlainText, from, to)));
            }
          });
          return true;
        }
        // Copying files can also copy their names as text; any other text is what is pasted.
        const text = event.clipboardData?.getData("text/plain").trim() ?? "";
        const names = new Set(files.map((file) => file.name));
        if (text && !text.split(/\r?\n/u).every((line) => names.has(line.trim()))) return false;
        event.preventDefault();
        insertPageMediaFiles(view, files, null, input).catch(unread);
        return true;
      },
      handleDrop(view, event) {
        const files = mediaFiles((event as DragEvent).dataTransfer);
        if (!files.length || !view.editable) return false;
        const at = view.posAtCoords({ left: (event as DragEvent).clientX, top: (event as DragEvent).clientY });
        if (!at) return false;
        event.preventDefault();
        insertPageMediaFiles(view, files, at.pos, input).catch(unread);
        return true;
      },
    },
  });
}
