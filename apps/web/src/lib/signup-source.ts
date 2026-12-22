import {
  SIGNUP_SOURCE_HOST_PARAM,
  canCarrySignupSourceOnReturn,
  hasExplicitSignupSource,
  isOwnSignupSourceHost,
  parseSignupSource,
  signupSourceOfVisit,
  withSignupSource,
  type SignupSource,
} from "@xmatrix/protocol";

/** Same-origin, memory-only channel so an open landing tab can hand its source to a sign-in tab without writing cookies or storage. */
export const SIGNUP_SOURCE_BROADCAST_CHANNEL = "xmatrix:signup-source";

type SignupSourceRelayState = {
  visit: SignupSource | null;
  channel: BroadcastChannel | null;
  listeners: Set<(source: SignupSource) => void>;
  ownLinksWired: boolean;
};

/*
 * Where this visit came from (packages/protocol/src/signup-source.ts), so a new
 * account can say which channel brought it. Held in page memory only: nothing
 * is written to the device. Read once, when the first page of the visit loads,
 * because the referrer and the landing URL are only true then; multi-document
 * navigation carries the answer across our own links in the URL, and sibling
 * same-origin tabs may relay it in memory via BroadcastChannel while open.
 */
let relay: SignupSourceRelayState = {
  visit: null,
  channel: null,
  listeners: new Set(),
  ownLinksWired: false,
};

function adoptRelaySource(candidate: unknown): SignupSource | null {
  const parsed = parseSignupSource(candidate);
  if (!parsed || !hasExplicitSignupSource(parsed)) return null;
  if (relay.visit && hasExplicitSignupSource(relay.visit)) return null;
  relay.visit = parsed;
  for (const listener of relay.listeners) listener(parsed);
  return parsed;
}

function ensureSignupSourceBroadcast(): BroadcastChannel | null {
  if (relay.channel) return relay.channel;
  if (typeof window === "undefined" || typeof BroadcastChannel !== "function") return null;
  try {
    const channel = new BroadcastChannel(SIGNUP_SOURCE_BROADCAST_CHANNEL);
    channel.onmessage = (event: MessageEvent) => {
      const data = event?.data as { type?: unknown; source?: unknown } | null;
      if (!data || typeof data !== "object") return;
      if (data.type === "request") {
        const current = currentSignupSource();
        if (current && hasExplicitSignupSource(current)) {
          try { channel.postMessage({ type: "source", source: current }); } catch { /* ignore closed */ }
        }
        return;
      }
      if (data.type === "source") {
        adoptRelaySource(data.source);
      }
    };
    relay.channel = channel;
    return channel;
  } catch {
    return null;
  }
}

/** This visit's source, read on first use from the page it started on. */
export function currentSignupSource(): SignupSource | null {
  if (relay.visit) return relay.visit;
  if (typeof window === "undefined") return null;
  relay.visit = signupSourceOfVisit(window.location.href, document.referrer);
  return relay.visit;
}

/**
 * Asks any still-open same-origin tab in memory for an explicit signup source
 * before falling back to this tab's own source. Resolves immediately when this
 * tab already carries an explicit source or BroadcastChannel is unavailable.
 */
export function waitForOpenTabSignupSource(timeoutMs = 120): Promise<SignupSource | null> {
  const current = currentSignupSource();
  if (current && hasExplicitSignupSource(current)) return Promise.resolve(current);
  const channel = ensureSignupSourceBroadcast();
  if (!channel) return Promise.resolve(current);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (source: SignupSource | null) => {
      if (settled) return;
      settled = true;
      relay.listeners.delete(onSource);
      clearTimeout(timer);
      resolve(source);
    };
    const onSource = (source: SignupSource) => finish(source);
    relay.listeners.add(onSource);
    const timer = setTimeout(() => finish(currentSignupSource()), Math.max(0, timeoutMs));
    try {
      channel.postMessage({ type: "request" });
    } catch {
      finish(currentSignupSource());
    }
  });
}

/** `url` carrying this visit's source, for a sign-in that returns to a new page. */
export function withCurrentSignupSource(url: string): string {
  const source = currentSignupSource();
  if (!source) return url;
  if (url.startsWith("/") && !url.startsWith("//") && typeof window !== "undefined") {
    try {
      const carried = new URL(withSignupSource(new URL(url, window.location.origin).toString(), source));
      return `${carried.pathname}${carried.search}${carried.hash}`;
    } catch {
      return url;
    }
  }
  return withSignupSource(url, source);
}

/**
 * Adds the visit's source to a relative post-sign-in destination (`/app`,
 * `/billing`, `/console`, `/spaces/*`) before a full-document redirect.
 * Leaves external URLs and OAuth/device-code flows untouched.
 */
export function withCurrentSignupSourcePath(path: string): string {
  if (typeof window === "undefined") return path;
  let target: URL;
  try { target = new URL(path, window.location.origin); } catch { return path; }
  if (target.origin !== window.location.origin || !canCarrySignupSourceOnReturn(target.pathname)) {
    return path;
  }
  const carried = new URL(withCurrentSignupSource(target.toString()));
  return `${carried.pathname}${carried.search}${carried.hash}`;
}

/**
 * Whether an anchor click from `currentUrl` to `targetUrl` should carry the
 * visit's attribution across a full-document load. Direct visitors with no
 * tags keep clean marketing URLs; visits with an external referrer, `ref`,
 * `utm_*`, or paid-click network keep their source across marketing hops too.
 */
export function shouldCarrySignupSourceToLink(
  currentUrl: URL,
  targetUrl: URL,
  source: SignupSource,
): boolean {
  if (onAppRoute(currentUrl.pathname)) return false;
  if (!isOwnSignupSourceHost(targetUrl.hostname) || targetUrl.searchParams.has(SIGNUP_SOURCE_HOST_PARAM)) {
    return false;
  }
  if (targetUrl.pathname.startsWith("/api/")) return false;
  if (
    targetUrl.origin === currentUrl.origin
    && targetUrl.pathname === currentUrl.pathname
    && targetUrl.search === currentUrl.search
  ) {
    return false;
  }
  if (targetUrl.origin === currentUrl.origin) {
    const intoAccount = targetUrl.pathname === "/login"
      || targetUrl.pathname === "/login/password"
      || canCarrySignupSourceOnReturn(targetUrl.pathname);
    return intoAccount || hasExplicitSignupSource(source);
  }
  return true;
}

/**
 * A full page load would read our own page as the referrer and lose where the
 * visit began, so a link from one of our pages to another (across Astro
 * marketing pages, xmatrix.page to xmatrix.sh, or into /login) carries it in
 * the URL. The signed-in app keeps no visit to carry, so its links stay clean.
 * Also starts the same-origin in-memory BroadcastChannel relay so an open
 * landing tab can share its visit source with a sibling sign-in tab.
 */
export function carrySignupSourceAcrossOwnLinks(): void {
  if (typeof window === "undefined") return;
  const source = currentSignupSource();
  const channel = ensureSignupSourceBroadcast();
  if (channel && (!source || !hasExplicitSignupSource(source))) {
    try { channel.postMessage({ type: "request" }); } catch { /* ignore */ }
  }
  if (relay.ownLinksWired) return;
  relay.ownLinksWired = true;
  const carry = (event: Event) => {
    const current = currentSignupSource();
    if (!current) return;
    const anchor = (event.target as Element | null)?.closest?.("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    let currentUrl: URL;
    let targetUrl: URL;
    try {
      currentUrl = new URL(window.location.href);
      targetUrl = new URL(anchor.href);
    } catch {
      return;
    }
    if (!shouldCarrySignupSourceToLink(currentUrl, targetUrl, current)) return;
    anchor.href = withSignupSource(anchor.href, current);
  };
  document.addEventListener("click", carry, { capture: true });
  document.addEventListener("auxclick", carry, { capture: true });
}

/** @testonly Resets in-memory signup-source state and closes the BroadcastChannel. */
export function __resetSignupSourceForTests(): void {
  try { relay.channel?.close(); } catch { /* ignore */ }
  relay = {
    visit: null,
    channel: null,
    listeners: new Set(),
    ownLinksWired: false,
  };
}

function onAppRoute(pathname: string): boolean {
  return pathname === "/app" || pathname.startsWith("/app/");
}
