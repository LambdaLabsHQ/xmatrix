"use client";

import { extensionEmbedParent } from "@/lib/extension-embed";

const APP_SHELL_SW_PATH = "/push-sw.js";

/**
 * Registers the shared app-shell + push Service Worker once the window has
 * settled, so repeat opens of `/app*` serve HTML and immutable chunks straight
 * from local Cache Storage (0-RTT) while revalidating in the background.
 */
export function registerAppShellServiceWorker(): void {
  if (typeof window === "undefined") return;
  if (!window.isSecureContext || extensionEmbedParent() || !("serviceWorker" in navigator)) return;

  const register = () => {
    const firstVisit = !navigator.serviceWorker.controller;
    void navigator.serviceWorker.register(APP_SHELL_SW_PATH, { scope: "/", updateViaCache: "none" })
      .then(async () => {
        // The first navigation preceded registration, so no fetch event
        // could have prepared the local copy for the next launch.
        if (firstVisit) (await navigator.serviceWorker.ready).active?.postMessage({ type: "PREPARE_APP" });
      }).catch(() => undefined);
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
