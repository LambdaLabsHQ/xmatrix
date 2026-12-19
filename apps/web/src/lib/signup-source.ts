import {
  SIGNUP_SOURCE_HOST_PARAM,
  canCarrySignupSourceOnReturn,
  hasExplicitSignupSource,
  isOwnSignupSourceHost,
  signupSourceOfVisit,
  withSignupSource,
  type SignupSource,
} from "@xmatrix/protocol";

/*
 * Where this visit came from (packages/protocol/src/signup-source.ts), so a new
 * account can say which channel brought it. Held in page memory only: nothing
 * is written to the device. Read once, when the first page of the visit loads,
 * because the referrer and the landing URL are only true then; multi-document
 * navigation carries the answer across our own links in the URL.
 */
let visit: SignupSource | null = null;

/** This visit's source, read on first use from the page it started on. */
export function currentSignupSource(): SignupSource | null {
  if (visit) return visit;
  if (typeof window === "undefined") return null;
  visit = signupSourceOfVisit(window.location.href, document.referrer);
  return visit;
}

/** `url` carrying this visit's source, for a sign-in that returns to a new page. */
export function withCurrentSignupSource(url: string): string {
  const source = currentSignupSource();
  return source ? withSignupSource(url, source) : url;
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
 */
export function carrySignupSourceAcrossOwnLinks(): void {
  if (typeof window === "undefined") return;
  currentSignupSource();
  const carry = (event: Event) => {
    const source = currentSignupSource();
    if (!source) return;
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
    if (!shouldCarrySignupSourceToLink(currentUrl, targetUrl, source)) return;
    anchor.href = withSignupSource(anchor.href, source);
  };
  document.addEventListener("click", carry, { capture: true });
  document.addEventListener("auxclick", carry, { capture: true });
}

function onAppRoute(pathname: string): boolean {
  return pathname === "/app" || pathname.startsWith("/app/");
}
