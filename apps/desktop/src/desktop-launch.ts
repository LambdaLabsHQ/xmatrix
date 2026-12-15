import type { BrowserWindow } from "electron";

/** Longest the startup window stays hidden waiting for its first paint. */
const WINDOW_SHOW_DEADLINE_MS = 1_500;

export function loadDesktopWindow(window: BrowserWindow, startUrl: string, openedFrom: BrowserWindow | null) {
  void window.loadURL(startUrl).catch(() => undefined);
  // A person opening another window should see it in the same turn as
  // navigation starts, even when the server hasn't sent the first byte.
  if (openedFrom) {
    window.show();
    return;
  }

  // Cold start can wait briefly for the first frame. Showing for any reason
  // (including a load failure) ends the wait so a late paint can't steal focus.
  const show = () => window.show();
  const deadline = setTimeout(show, WINDOW_SHOW_DEADLINE_MS);
  const cancel = () => {
    clearTimeout(deadline);
    window.off("ready-to-show", show);
    window.off("closed", cancel);
    window.off("show", cancel);
  };
  window.once("ready-to-show", show);
  window.once("show", cancel);
  window.once("closed", cancel);
}

/** Match the production origins hinted by HubPreconnect. */
export function startupOrigins(startUrl: string): Set<string> {
  const origins = new Set<string>();
  try {
    const page = new URL(startUrl);
    if (page.protocol === "https:" || page.protocol === "http:") origins.add(page.origin);
    if (page.protocol === "https:") {
      origins.add("https://hub.xmatrix.page");
      origins.add("https://auth.xmatrix.page");
    }
  } catch {
    // The window handles a bad start URL.
  }
  return origins;
}

/** Process-relative durations only. A reload or another window has no cold start. */
export class DesktopLaunchClock {
  private owner?: number;
  private processToNavigation?: number;
  private windowShown?: number;
  private readonly elapsed: () => number;

  constructor(elapsed = () => Math.round(process.uptime() * 1_000)) {
    this.elapsed = elapsed;
  }

  claim(id: number) {
    if (this.owner !== undefined || this.processToNavigation !== undefined) return false;
    this.owner = id;
    return true;
  }

  navigated() {
    if (this.processToNavigation !== undefined) this.owner = undefined;
    this.processToNavigation = this.elapsed();
  }

  shown() {
    this.windowShown ??= this.elapsed();
  }

  read(id: number) {
    return this.owner === id && this.processToNavigation !== undefined
      ? { processToNavigation: this.processToNavigation, windowShown: this.windowShown }
      : null;
  }
}
