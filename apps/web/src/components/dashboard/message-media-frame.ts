import type { CSSProperties } from "react";

/**
 * Single visual contract for Channel image/video attachments across paste,
 * upload-in-progress, edit, and read. Composer draft chips must reuse these
 * classes — do not invent a second tile size, radius, fill, or shadow.
 *
 * Edit variants only add selection outline (and `group/img` for the remove
 * control). They must extend the read class string — never restate the box.
 *
 * `shadow-none!` / transparent fill / no glass filter are required on the
 * shared class: unlayered app chrome historically painted glass on
 * `.message-image-attachment`, and a plain `shadow-none` loses to that.
 */
export const MESSAGE_IMAGE_SIZE_CLASS = "w-[min(12rem,100%)]";

export const MESSAGE_IMAGE_ATTACHMENT_CLASS =
  `message-image-attachment relative block ${MESSAGE_IMAGE_SIZE_CLASS} overflow-hidden rounded-[0.75rem] border border-border bg-transparent! text-left shadow-none! backdrop-filter-none! [-webkit-backdrop-filter:none]! before:content-none after:content-none [&_img]:block [&_img]:rounded-[inherit] [&_img]:bg-transparent [&_img]:opacity-100 [&_img]:filter-none`;

/** Edit-mode tile: identical box to read; selection outline only. */
export const MESSAGE_IMAGE_ATTACHMENT_EDIT_CLASS =
  `group/img ${MESSAGE_IMAGE_ATTACHMENT_CLASS} [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary`;

export const MESSAGE_VIDEO_ATTACHMENT_CLASS =
  "message-video-attachment relative overflow-hidden border border-border [--message-video-aspect:1.777778] [--message-video-max-height:28rem] [aspect-ratio:var(--message-video-aspect)] w-[min(100%,calc(var(--message-video-max-height)*var(--message-video-aspect)))] max-w-full max-h-[var(--message-video-max-height)] min-w-[min(100%,10rem)] min-h-24 rounded-[0.75rem]! bg-black! shadow-none! backdrop-filter-none! before:content-none after:content-none [&_video]:block [&_video]:opacity-100 [&_video]:filter-none [&_.app-attachment-placeholder]:bg-white/[0.08] [&_.app-attachment-placeholder]:text-white/70 [&>.app-media-skeleton]:absolute! [&>.app-media-skeleton]:inset-0! [&>.app-media-skeleton]:size-full! [&>.app-media-skeleton]:min-h-0!";

export const MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS =
  `${MESSAGE_VIDEO_ATTACHMENT_CLASS} [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary`;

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
