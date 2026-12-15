import { readScopedStorage, writeScopedStorage } from "@/lib/user-space-local-state";

const DESKTOP_SIDEBAR_WIDTH_STORAGE_KEY = "xmatrix:desktop-sidebar-width";

/**
 * A desktop row is not just a name: it carries agent presence chips, an unread
 * count and a create action, so the name gets whatever is left. Measured on
 * `product-design` (14 chars, an ordinary name), the label stops clipping at
 * 352 and still clips at 288 — this is the compromise, wide enough that a
 * normal name survives the common case without eating a third of a 1280 laptop.
 */
export const DESKTOP_SIDEBAR_DEFAULT_WIDTH_PX = 320;

export const DESKTOP_SIDEBAR_MIN_WIDTH_PX = 224;

export const DESKTOP_SIDEBAR_MAX_WIDTH_PX = 420;

export function clampDesktopSidebarWidth(value: number): number {
  return Math.max(DESKTOP_SIDEBAR_MIN_WIDTH_PX, Math.min(DESKTOP_SIDEBAR_MAX_WIDTH_PX, Math.round(value)));
}

export function readStoredDesktopSidebarWidth(): number {
  // Read the raw string first. `Number(null)` and `Number("")` are both 0, and
  // 0 is finite, so coercing before the absent check sent every sidebar the
  // user had never dragged through the clamp and out at the *minimum* width.
  // The default was unreachable: only a stored value could ever produce it.
  const stored = readScopedStorage(DESKTOP_SIDEBAR_WIDTH_STORAGE_KEY);
  if (stored === null || stored.trim() === "") return DESKTOP_SIDEBAR_DEFAULT_WIDTH_PX;
  const parsed = Number(stored);
  return Number.isFinite(parsed) ? clampDesktopSidebarWidth(parsed) : DESKTOP_SIDEBAR_DEFAULT_WIDTH_PX;
}

export function saveDesktopSidebarWidth(width: number) {
  writeScopedStorage(DESKTOP_SIDEBAR_WIDTH_STORAGE_KEY, String(width));
}
