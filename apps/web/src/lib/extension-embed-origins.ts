/**
 * The xMatrix Chrome extension (apps/chrome-extension), which packages the
 * app and shows it in its side panel. Its ID is fixed by the Chrome Web Store
 * item's key, which the unpacked development build carries too. The app
 * behaves as the panel's app (extension-embed.ts) only in a page of this
 * origin that this origin frames.
 */
export const EXTENSION_ID = "kaickfjmldmlelnfijaahialjpnebnak";

export const EXTENSION_EMBED_ORIGINS: readonly string[] = [
  `chrome-extension://${EXTENSION_ID}`,
];

/** The extension origin this app is packaged in and framed by, or null when it is not in the side panel. */
export function extensionEmbedParent(): string | null {
  if (typeof window === "undefined" || window.parent === window) return null;
  const origin = window.location?.ancestorOrigins?.[0];
  return origin && origin === window.location.origin && EXTENSION_EMBED_ORIGINS.includes(origin) ? origin : null;
}
