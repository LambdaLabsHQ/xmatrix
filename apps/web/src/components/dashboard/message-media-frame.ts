import type { CSSProperties } from "react";

/**
 * Single visual contract for Channel image/video attachments across paste,
 * upload-in-progress, edit, and read. Composer draft chips must reuse these
 * classes — do not invent a second tile size, radius, fill, or shadow.
 *
 * Edit variants only add `group/img` (for the hover remove control) and the
 * ProseMirror selection outline. They must extend the read class verbatim —
 * never restate the box or add per-callsite overrides.
 *
 * `shadow-none!` / transparent fill / no glass filter are required on the
 * shared class: unlayered app chrome historically painted glass on
 * `.message-image-attachment`, and a plain `shadow-none` loses to that.
 */
export const MESSAGE_IMAGE_SIZE_CLASS = "w-[min(12rem,100%)]";

export const MESSAGE_IMAGE_ATTACHMENT_CLASS =
  `message-image-attachment relative block ${MESSAGE_IMAGE_SIZE_CLASS} overflow-hidden rounded-[0.75rem] border border-border bg-transparent! text-left shadow-none! backdrop-filter-none! [-webkit-backdrop-filter:none]! before:content-none after:content-none [&_img]:block [&_img]:rounded-[inherit] [&_img]:bg-transparent [&_img]:opacity-100 [&_img]:filter-none`;

/** Edit-mode image tile: identical box to read; selection outline only. */
export const MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS =
  `group/img ${MESSAGE_IMAGE_ATTACHMENT_CLASS} [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary`;

export const MESSAGE_VIDEO_ATTACHMENT_CLASS =
  "message-video-attachment relative block overflow-hidden border border-border [--message-video-aspect:1.777778] [--message-video-max-height:28rem] [aspect-ratio:var(--message-video-aspect)] w-[min(100%,calc(var(--message-video-max-height)*var(--message-video-aspect)))] max-w-full max-h-[var(--message-video-max-height)] min-w-[min(100%,10rem)] min-h-24 rounded-[0.75rem]! bg-black! shadow-none! backdrop-filter-none! before:content-none after:content-none [&_video]:block [&_video]:opacity-100 [&_video]:filter-none [&_.app-attachment-placeholder]:bg-white/[0.08] [&_.app-attachment-placeholder]:text-white/70 [&>.app-media-skeleton]:absolute! [&>.app-media-skeleton]:inset-0! [&>.app-media-skeleton]:size-full! [&>.app-media-skeleton]:min-h-0!";

/** Edit-mode video frame: identical box to read, plus selection outline only. */
export const MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS =
  `group/img ${MESSAGE_VIDEO_ATTACHMENT_CLASS} [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary`;

/** Shared upload-in-progress overlay & remove control tokens across live editor and composer. */
export const MESSAGE_MEDIA_UPLOAD_OVERLAY_CLASS =
  "pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-black/45 px-2 text-white";

export const MESSAGE_MEDIA_UPLOAD_PILL_CLASS =
  "rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium tabular-nums";

export const MESSAGE_MEDIA_UPLOAD_TRACK_CLASS =
  "absolute inset-x-0 bottom-0 h-1 bg-white/20";

export const MESSAGE_MEDIA_UPLOAD_BAR_CLASS =
  "h-full bg-white transition-[width] duration-150";

export const MESSAGE_MEDIA_REMOVE_BUTTON_CLASS =
  "absolute right-1.5 top-1.5 z-20 inline-flex size-6 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white transition-opacity hover:bg-black/85";

export function messageVideoAspectStyle(
  width?: number,
  height?: number,
): CSSProperties | undefined {
  if (
    !width
    || !height
    || !Number.isFinite(width)
    || !Number.isFinite(height)
    || width <= 0
    || height <= 0
  ) {
    return undefined;
  }
  const ratio = Math.max(0.01, Math.min(100, width / height));
  return { "--message-video-aspect": String(Number(ratio.toFixed(6))) } as CSSProperties;
}
