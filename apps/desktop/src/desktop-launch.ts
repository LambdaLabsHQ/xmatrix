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
