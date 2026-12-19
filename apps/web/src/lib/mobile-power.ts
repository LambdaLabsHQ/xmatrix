/** Shared by the app and frame workers. iPad desktop mode reports MacIntel,
 * and some Android browsers only expose Linux in navigator.platform. */
export function mobilePlatform(): "ios" | "android" | undefined {
  const shell = typeof document !== "undefined" ? document.documentElement?.getAttribute?.("data-desktop-platform") : null;
  if (shell === "ios" || shell === "android") return shell;
  if (typeof navigator === "undefined") return undefined;
  const data = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const platform = data?.platform || navigator.platform || "";
  if (/^android/iu.test(platform) || /\bAndroid\b/iu.test(navigator.userAgent)) return "android";
  if (/^(ios|iphone|ipad|ipod)/iu.test(platform) || /\b(iPhone|iPad|iPod)\b/iu.test(navigator.userAgent)
    || (platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  return undefined;
}
