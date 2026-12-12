"use client";

import { reportServiceWorkerError } from "@/lib/browser-error-reporting";
import { extensionEmbedParent } from "@/lib/extension-embed";

const APP_SHELL_SW_PATH = "/push-sw.js";
let swErrorListenerAttached = false;

/**
 * Registers the shared app-shell + push Service Worker once the window has
 * settled, so repeat opens of `/app*` serve HTML and immutable chunks straight
 * from local Cache Storage (0-RTT) while revalidating in the background.
 */
export function registerAppShellServiceWorker(): void {
  if (typeof window === "undefined") return;
  if (!window.isSecureContext || extensionEmbedParent() || !("serviceWorker" in navigator)) return;

  if (!swErrorListenerAttached) {
    swErrorListenerAttached = true;
    navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
      const data: unknown = event.data;
      if (!data || typeof data !== "object" || (data as { type?: unknown }).type !== "SW_ERROR") return;
      const kind = typeof (data as { kind?: unknown }).kind === "string" ? (data as { kind: string }).kind : "sw_fetch_failed";
      const path = typeof (data as { path?: unknown }).path === "string" ? (data as { path: string }).path : "";
      void reportServiceWorkerError({ kind, path });
    });
  }

  const register = () => {
    void navigator.serviceWorker.register(APP_SHELL_SW_PATH, { scope: "/", updateViaCache: "none" }).catch(() => undefined);
  };
  const schedule = () => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === "function") {
      win.requestIdleCallback(register, { timeout: 2_000 });
    } else {
      window.setTimeout(register, 0);
    }
  };

  if (document.readyState === "complete") {
    schedule();
  } else {
    window.addEventListener("load", schedule, { once: true });
  }
}
