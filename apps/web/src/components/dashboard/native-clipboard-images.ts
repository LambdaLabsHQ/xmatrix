import { attachmentKind } from "@xmatrix/protocol";
import type { DesktopBridge, DesktopClipboardImage } from "@/lib/desktop/bridge";

const BASE64_DATA_URL_RE = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/u;
const SINGLE_HTTP_URL_RE = /^https?:\/\/\S+$/iu;

export type DecodedClipboardImageResult = {
  readonly file: File | null;
  readonly error?: string;
};

/**
 * Decodes a native-bridge `data:<mime>;base64,...` clipboard image directly
 * into a browser `File` without issuing a `fetch(dataUrl)` request.
 */
export function decodeClipboardImageDataUrl(image: DesktopClipboardImage): DecodedClipboardImageResult {
  if (!image.mimeType?.startsWith("image/")) {
    return { file: null };
  }
  if (attachmentKind(image.mimeType) !== "image") {
    return { file: null, error: "Only PNG, JPEG, WebP, and GIF images are supported." };
  }
  const match = BASE64_DATA_URL_RE.exec(image.dataUrl ?? "");
  if (!match) {
    return { file: null, error: "Failed to read the pasted image." };
  }
  try {
    const raw = atob(match[2]!.replace(/\s+/gu, ""));
    if (raw.length === 0) {
      return { file: null, error: "Failed to read the pasted image." };
    }
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
      bytes[i] = raw.charCodeAt(i);
    }
    return {
      file: new File([bytes], image.name || "pasted-image", { type: image.mimeType }),
    };
  } catch {
    return { file: null, error: "Failed to read the pasted image." };
  }
}

/**
 * True when a `paste` event whose `DataTransfer` yielded no browser `File`s
 * could still correspond to an OS clipboard image on iOS `WKWebView` / desktop
 * native bridges (e.g. Photos/screenshot copy with empty `text/plain`, or
 * Safari "Copy Image" with `<img>` HTML / `text/uri-list`). Ordinary plain or
 * rich text pastes return `false` so ProseMirror keeps synchronous formatting.
 */
export function shouldQueryNativeClipboardImages(
  clipboardData: Pick<DataTransfer, "types" | "getData"> | null | undefined,
): boolean {
  if (!clipboardData) return true;
  const plainText = (
    (typeof clipboardData.getData === "function" ? clipboardData.getData("text/plain") : "")
    || (typeof clipboardData.getData === "function" ? clipboardData.getData("text") : "")
  ).trim();
  if (!plainText) return true;

  const types = Array.from(clipboardData.types ?? []);
  if (types.some((type) => type === "Files" || type.startsWith("image/"))) {
    return true;
  }
  const htmlText = typeof clipboardData.getData === "function" ? clipboardData.getData("text/html") : "";
  if (htmlText && /<img\b/iu.test(htmlText)) {
    return true;
  }
  if (types.includes("text/uri-list") && SINGLE_HTTP_URL_RE.test(plainText)) {
    return true;
  }
  return false;
}

/**
 * Reads pasted images from the iOS/desktop native bridge (`UIPasteboard` /
 * Electron `clipboard`) and converts them into standard `File` instances.
 */
export async function readNativeClipboardImageFiles(
  bridge: Pick<DesktopBridge, "getClipboardImages"> | null | undefined,
): Promise<{ readonly files: File[]; readonly error?: string }> {
  if (!bridge?.getClipboardImages) return { files: [] };
  let nativeImages: DesktopClipboardImage[];
  try {
    nativeImages = await bridge.getClipboardImages();
  } catch {
    return { files: [] };
  }
  if (!Array.isArray(nativeImages) || nativeImages.length === 0) {
    return { files: [] };
  }
  const files: File[] = [];
  let firstError: string | undefined;
  for (const image of nativeImages) {
    const decoded = decodeClipboardImageDataUrl(image);
    if (decoded.file) {
      files.push(decoded.file);
    } else if (decoded.error && !firstError) {
      firstError = decoded.error;
    }
  }
  return files.length > 0 ? { files } : { files, ...(firstError ? { error: firstError } : {}) };
}
