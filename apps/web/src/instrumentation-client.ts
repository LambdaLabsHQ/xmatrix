import { clientErrorReport } from "@xmatrix/protocol";

import { diagnosticsMaySendNow, isDiagnosticsEnabled, subscribeDiagnosticsPreference } from "./lib/diagnostics-preference";
import { isBrowserNoticeReport, isStaleBuild, onErrorEventFacts } from "./lib/error-noise";
import { carrySignupSourceAcrossOwnLinks } from "./lib/signup-source";
import { currentWebRelease } from "./lib/web-release-meta";

// Read where this visit came from before any client-side navigation moves the URL.
carrySignupSourceAcrossOwnLinks();

// The Desktop and iOS apps load this same Web app, so this also reports their
// page errors once the signed-in user opts in. Unauthenticated marketing and
// legal pages never load Sentry, and builds without a DSN report nothing.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Only signed-in app routes may initialize browser Sentry. */
const isSignedInAppRoute = () => {
  const pathname = typeof window === "undefined" ? "" : window.location.pathname;
  return pathname === "/app" || pathname.startsWith("/app/");
};

/** Uncaught errors held before reporting loads, plus the latest onerror for GlobalHandlers enrichment (XMATRIX-WEB-17). */
const onErrorBuffer: {
  early: { error: unknown; facts: ReturnType<typeof onErrorEventFacts> }[];
  latest: { at: number; error: unknown; facts: ReturnType<typeof onErrorEventFacts> } | null;
} = { early: [], latest: null };

const holdError = (event: ErrorEvent) => {
  onErrorBuffer.early.push({ error: event.error ?? event.message, facts: onErrorEventFacts(event) });
};
const holdRejection = (event: PromiseRejectionEvent) => {
  onErrorBuffer.early.push({ error: event.reason, facts: onErrorEventFacts({ error: event.reason }) });
};

/** Capture-phase remember so beforeSend can attach extras GlobalHandlers omits (XMATRIX-WEB-17). */
const rememberOnError = (event: ErrorEvent) => {
  onErrorBuffer.latest = {
    at: Date.now(),
    error: event.error ?? event.message,
    facts: onErrorEventFacts(event),
  };
};

function sameHeldError(held: unknown, original: unknown): boolean {
  if (held === original) return true;
  if (held == null || original == null) return held == null && original == null;
  if (typeof held === "string" && typeof original === "string") return held === original;
  return false;
}

let initialized = false;

// Error reporting is not part of the first screen: it loads once the page has
// loaded and the browser is idle. What fails before then is held here and sent
// when it starts, through the same filters as everything after.
async function startErrorReporting(dsn: string) {
  const { captureException, init } = await import("@sentry/browser");
  init({
    dsn,
    release: currentWebRelease() || undefined,
    environment: "production",
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    tracesSampleRate: 0,
    // A report never carries breadcrumbs (clicks, console lines, URLs), so none are collected.
    integrations: (defaults) => defaults.filter((integration) => integration.name !== "Breadcrumbs" && integration.name !== "Console"),
    initialScope: { tags: { component: "web" } },
    async beforeSend(event, hint) {
      if (!isSignedInAppRoute()) return null;
      // A reload fixes a stale build, and the failure screen offers it; neither is a defect to report.
      if (isStaleBuild(hint.originalException) || isBrowserNoticeReport(hint.originalException, event)) return null;
      // Decided per report, against a current answer from the Hub: a switch
      // turned off, or a move into a country that needs consent, stops it.
      if (!await diagnosticsMaySendNow()) return null;
      const recent = onErrorBuffer.latest;
      if (recent && Date.now() - recent.at < 2_000 && sameHeldError(recent.error, hint.originalException)) {
        event.extra = { ...recent.facts, ...event.extra };
        onErrorBuffer.latest = null;
      }
      // The error's class, code and stack locations only: never what it said (protocol error-report-contract).
      return clientErrorReport(event, hint.originalException);
    },
  });
  removeEventListener("error", holdError);
  removeEventListener("unhandledrejection", holdRejection);
  // Keep observing after init so GlobalHandlers reports get the same extras.
  addEventListener("error", rememberOnError, true);
  for (const held of onErrorBuffer.early.splice(0)) {
    // `mechanism` and `extra` are exclusive on this capture call. The location
    // is capture context, which is what a later report shows.
    captureException(held.error, {
      mechanism: { type: "onerror", handled: false },
      ...(Object.keys(held.facts).length > 0 ? { captureContext: { extra: held.facts } } : {}),
    });
  }
}

function maybeStartErrorReporting() {
  if (initialized || !dsn || !isSignedInAppRoute() || !isDiagnosticsEnabled()) return;
  initialized = true;
  addEventListener("error", holdError);
  addEventListener("unhandledrejection", holdRejection);
  // A stale build cannot load the chunk; the page offers a reload for that.
  const load = () => void startErrorReporting(dsn).catch(() => undefined);
  // Safari, and so the iOS app, has no idle callback.
  const start = () => "requestIdleCallback" in window ? requestIdleCallback(load, { timeout: 2_000 }) : setTimeout(load, 1);
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}

if (dsn && typeof window !== "undefined") {
  maybeStartErrorReporting();
  subscribeDiagnosticsPreference(maybeStartErrorReporting);
}
