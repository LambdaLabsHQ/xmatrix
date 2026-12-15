import { requestEmbedSignIn } from "./extension-embed";

export interface ErrorSignInWindow {
  readonly location: {
    readonly pathname: string;
    readonly search: string;
    readonly hash: string;
    assign(url: string): void;
  };
  open(url?: string, target?: string, features?: string): { opener: unknown } | null;
}

/** Builds a `/login` destination that returns to the current page after sign-in. */
export function buildErrorSignInHref(
  win: Pick<ErrorSignInWindow, "location"> | undefined = typeof window === "undefined" ? undefined : window,
): string {
  if (!win) return "/login";
  const path = `${win.location.pathname}${win.location.search}${win.location.hash}`;
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/login")) return "/login";
  return `/login?next=${encodeURIComponent(path)}`;
}

/**
 * Starts sign-in recovery from an error surface:
 * - Inside the Chrome extension side panel, asks the host panel to sign in in
 *   place so the embedded editor and draft stay mounted.
 * - In a browser tab with `preserveDraft`, opens `/login` in a new tab WITHOUT
 *   passing `"noopener,noreferrer"` in the features string (HTML spec forces
 *   `window.open` with `noopener`/`noreferrer` to return `null` even when the
 *   tab opens, which would falsely trigger the same-tab fallback and destroy
 *   the draft), then clears `opened.opener = null` on the returned handle.
 * - Falls back to `location.assign` only when `preserveDraft` is false or the
 *   browser actually blocked the popup (`opened === null`).
 */
export function triggerErrorSignIn(
  options?: { preserveDraft?: boolean },
  deps: {
    readonly win?: ErrorSignInWindow;
    readonly requestEmbed?: () => boolean;
  } = {},
): void {
  const win = deps.win ?? (typeof window === "undefined" ? undefined : window);
  if (!win) return;
  const requestEmbed = deps.requestEmbed ?? requestEmbedSignIn;
  if (requestEmbed()) return;
  const href = buildErrorSignInHref(win);
  if (options?.preserveDraft) {
    const opened = win.open(href, "_blank");
    if (opened) {
      try {
        opened.opener = null;
      } catch {
        /* cross-origin or frozen opener */
      }
      return;
    }
  }
  win.location.assign(href);
}
