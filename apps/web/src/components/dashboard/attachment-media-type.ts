import { playableMediaKind } from "@xmatrix/protocol";

/** Whether a plain HTTPS link names a file that plays as video or audio. */
export function directMediaLink(href: string): "video" | "audio" | null {
  try {
    const url = new URL(href);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return playableMediaKind("", decodeURIComponent(url.pathname));
  } catch {
    return null;
  }
}

export function isSafeRichTextHref(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function isSafeMessageImageSrc(src: string): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  if (src.startsWith("blob:") || src.startsWith("data:image/")) return true;
  return isSafeRichTextHref(src);
}
