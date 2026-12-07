import type * as SentryBrowser from "@sentry/browser";
import { clientErrorReport } from "@xmatrix/protocol";

import { reportClientDefectWithReference } from "./client-defect-report";
import { diagnosticsMaySendNow, isDiagnosticsEnabled, subscribeDiagnosticsPreference } from "./diagnostics-preference";
import {
  isBrowserNotice,
  isBrowserNoticeReport,
  isStaleBuild,
  onErrorEventFacts,
  rejectionEventFacts,
  screenFailureEventFacts,
} from "./error-noise";
import { currentWebRelease } from "./web-release-meta";

type HeldFacts = ReturnType<typeof onErrorEventFacts>;
type BrowserSentryModule = Pick<typeof SentryBrowser, "captureException" | "init">;

export type ScreenErrorBoundaryKind = "route" | "global";

const MAX_EARLY_ERRORS = 20;

/** Only signed-in app routes may initialize browser Sentry. */
export function isSignedInAppRoute(pathname?: string): boolean {
  const path = pathname ?? (typeof window === "undefined" ? "" : window.location.pathname);
  return path === "/app" || path.startsWith("/app/");
}

function sameHeldError(held: unknown, original: unknown): boolean {
  if (held === original) return true;
  if (held == null || original == null) return held == null && original == null;
  if (typeof held === "string" && typeof original === "string") return held === original;
  return false;
}

export interface BrowserErrorReportingDeps {
  dsn?: string;
  release?: () => string | undefined;
  isSignedInRoute?: () => boolean;
  isEnabled?: () => boolean;
  maySendNow?: () => Promise<boolean>;
  subscribePreference?: (listener: () => void) => () => void;
  loadSentry?: () => Promise<BrowserSentryModule>;
  reportFallbackDefect?: (error: unknown) => Promise<string | null>;
  now?: () => number;
  target?: Pick<Window, "addEventListener" | "removeEventListener"> | null;
  scheduleIdle?: (callback: () => void) => void;
}

/**
 * Single owner for browser Sentry lifecycle and React / Next.js error boundary
 * reporting. Keeps marketing and legal routes free of Sentry, enforces the
 * diagnostics consent gate and protocol allowlist on every report, and falls
 * back to same-origin `/api/client-defects` when browser Sentry is unavailable
 * or outside `/app`.
 */
export function createBrowserErrorReporting(deps: BrowserErrorReportingDeps = {}) {
  const dsn = deps.dsn !== undefined ? deps.dsn : process.env.NEXT_PUBLIC_SENTRY_DSN;
  const release = deps.release ?? (() => currentWebRelease() || undefined);
  const isSignedInRoute = deps.isSignedInRoute ?? (() => isSignedInAppRoute());
  const isEnabled = deps.isEnabled ?? isDiagnosticsEnabled;
  const maySendNow = deps.maySendNow ?? diagnosticsMaySendNow;
  const subscribePreference = deps.subscribePreference ?? subscribeDiagnosticsPreference;
  const loadSentry = deps.loadSentry ?? (() => import("@sentry/browser"));
  const reportFallbackDefect = deps.reportFallbackDefect
    ?? ((error: unknown) => reportClientDefectWithReference("Couldn't show this screen", error));
  const now = deps.now ?? Date.now;
  const eventTarget = (): Pick<Window, "addEventListener" | "removeEventListener"> | null =>
    deps.target !== undefined ? deps.target : (typeof window === "undefined" ? null : window);
  const scheduleIdle = deps.scheduleIdle ?? ((load: () => void) => {
    // Safari, and so the iOS app, has no idle callback.
    const start = () => "requestIdleCallback" in window ? requestIdleCallback(load, { timeout: 2_000 }) : setTimeout(load, 1);
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
  });

  // Uncaught errors held before reporting loads, plus latest onerror/rejection for GlobalHandlers enrichment (XMATRIX-WEB-17, XMATRIX-WEB-19).
  const onErrorBuffer: {
    early: { error: unknown; facts: HeldFacts }[];
    latest: { at: number; error: unknown; facts: HeldFacts } | null;
    latestRejection: { at: number; error: unknown; facts: HeldFacts } | null;
  } = { early: [], latest: null, latestRejection: null };

  const boundaryEventIds = new WeakMap<object, Promise<string | null>>();

  let earlyHoldInstalled = false;
  let idleScheduled = false;
  let booted = false;
  let sentryPromise: Promise<BrowserSentryModule | null> | null = null;

  const pushEarly = (error: unknown, facts: HeldFacts) => {
    if (onErrorBuffer.early.length >= MAX_EARLY_ERRORS) return;
    onErrorBuffer.early.push({ error, facts });
  };

  const holdError = (event: ErrorEvent) => {
    pushEarly(event.error ?? event.message, onErrorEventFacts(event));
  };

  const holdRejection = (event: PromiseRejectionEvent) => {
    pushEarly(event.reason, rejectionEventFacts(event.reason));
  };

  /** Capture-phase remember so beforeSend can attach extras GlobalHandlers omits (XMATRIX-WEB-17). */
  const rememberOnError = (event: ErrorEvent) => {
    onErrorBuffer.latest = {
      at: now(),
      error: event.error ?? event.message,
      facts: onErrorEventFacts(event),
    };
  };

  /** Capture-phase remember for unhandledrejection (XMATRIX-WEB-19). */
  const rememberRejection = (event: PromiseRejectionEvent) => {
    onErrorBuffer.latestRejection = {
      at: now(),
      error: event.reason,
      facts: rejectionEventFacts(event.reason),
    };
  };

  const installEarlyHold = () => {
    if (earlyHoldInstalled || sentryPromise) return;
    const target = eventTarget();
    if (!target) return;
    earlyHoldInstalled = true;
    target.addEventListener("error", holdError);
    target.addEventListener("unhandledrejection", holdRejection);
  };

  const ensureBrowserSentry = (): Promise<BrowserSentryModule | null> => {
    if (!dsn || !isSignedInRoute()) return Promise.resolve(null);
    if (sentryPromise) return sentryPromise;
    const pending = (async (): Promise<BrowserSentryModule | null> => {
      try {
        const sentry = await loadSentry();
        sentry.init({
          dsn,
          release: release(),
          environment: "production",
          dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
          tracesSampleRate: 0,
          // A report never carries breadcrumbs (clicks, console lines, URLs), so none are collected.
          integrations: (defaults) => defaults.filter((integration) => integration.name !== "Breadcrumbs" && integration.name !== "Console"),
          initialScope: { tags: { component: "web" } },
          async beforeSend(event, hint) {
            if (!isSignedInRoute()) return null;
            // A reload fixes a stale build, and the failure screen offers it; neither is a defect to report.
            if (isStaleBuild(hint.originalException) || isBrowserNoticeReport(hint.originalException, event)) return null;
            // Decided per report, against a current answer from the Hub: a switch
            // turned off, or a move into a country that needs consent, stops it.
            if (!await maySendNow()) return null;
            const recent = onErrorBuffer.latest;
            if (recent && now() - recent.at < 2_000 && sameHeldError(recent.error, hint.originalException)) {
              event.extra = { ...recent.facts, ...event.extra };
              onErrorBuffer.latest = null;
            } else {
              const recentRejection = onErrorBuffer.latestRejection;
              if (recentRejection && now() - recentRejection.at < 2_000
                && sameHeldError(recentRejection.error, hint.originalException)) {
                event.extra = { ...recentRejection.facts, ...event.extra };
                onErrorBuffer.latestRejection = null;
              }
            }
            // Always stamp stack shape from the report itself when extras omit it (XMATRIX-WEB-19).
            const frames = event.exception?.values?.[0]?.stacktrace?.frames;
            const frameCount = Array.isArray(frames) ? Math.min(frames.length, 50) : 0;
            if (event.extra?.emptyStack === undefined) {
              event.extra = { emptyStack: frameCount === 0, stackFrames: frameCount, ...event.extra };
            }
            // The error's class, code and stack locations only: never what it said (protocol error-report-contract).
            return clientErrorReport(event, hint.originalException);
          },
        });
        const target = eventTarget();
        if (target) {
          if (earlyHoldInstalled) {
            target.removeEventListener("error", holdError);
            target.removeEventListener("unhandledrejection", holdRejection);
            earlyHoldInstalled = false;
          }
          // Keep observing after init so GlobalHandlers reports get the same extras.
          target.addEventListener("error", rememberOnError, true);
          target.addEventListener("unhandledrejection", rememberRejection, true);
        }
        for (const held of onErrorBuffer.early.splice(0)) {
          // `mechanism` and `extra` are exclusive on this capture call. The location
          // is capture context, which is what a later report shows.
          sentry.captureException(held.error, {
            mechanism: { type: held.facts.rejection ? "onunhandledrejection" : "onerror", handled: false },
            ...(Object.keys(held.facts).length > 0 ? { captureContext: { extra: held.facts } } : {}),
          });
        }
        return sentry;
      } catch {
        sentryPromise = null;
        return null;
      }
    })();
    sentryPromise = pending;
    return pending;
  };

  const maybeStartErrorReporting = () => {
    if (!dsn || !isSignedInRoute()) return;
    // Hold uncaught boot-time errors in local memory only; nothing loads or leaves until consent allows it.
    installEarlyHold();
    if (idleScheduled || sentryPromise || !isEnabled()) return;
    idleScheduled = true;
    // Error reporting is not part of the first screen: it loads once the page has
    // loaded and the browser is idle. What fails before then is held here and sent
    // when it starts, through the same filters as everything after.
    scheduleIdle(() => void ensureBrowserSentry());
  };

  const init = () => {
    if (booted || !dsn || !eventTarget()) return;
    booted = true;
    maybeStartErrorReporting();
    subscribePreference(maybeStartErrorReporting);
  };

  /**
   * Reports a React / Next.js error boundary crash (`error.tsx`, `global-error.tsx`)
   * once per Error instance and resolves to its Sentry reference id when reported.
   *
   * React error boundaries swallow render errors before `window.onerror` fires, so
   * GlobalHandlers never see them. Reporting directly via `@sentry/browser` keeps
   * `debug_meta` for TypeScript source-map resolution; when browser Sentry is
   * unavailable (or outside `/app`), it falls back to same-origin `/api/client-defects`.
   */
  const reportScreenRenderError = (
    error: Error & { digest?: string },
    options?: { boundary?: ScreenErrorBoundaryKind },
  ): Promise<string | null> => {
    if (!eventTarget() || isStaleBuild(error) || isBrowserNotice(error)) {
      return Promise.resolve(null);
    }
    const dedupeKey = error && typeof error === "object" ? error : null;
    if (dedupeKey) {
      const existing = boundaryEventIds.get(dedupeKey);
      if (existing) return existing;
    }

    const boundary: ScreenErrorBoundaryKind = options?.boundary ?? "route";
    const operation = boundary === "global" ? "screen.global_error" : "screen.route_error";

    const pending = (async (): Promise<string | null> => {
      const allowed = await maySendNow();
      if (!allowed) {
        if (dedupeKey) boundaryEventIds.delete(dedupeKey);
        return null;
      }
      if (dsn && isSignedInRoute()) {
        const sentry = await ensureBrowserSentry();
        if (sentry) {
          const eventId = sentry.captureException(error, {
            mechanism: { type: "react.error_boundary", handled: true },
            captureContext: {
              tags: { operation },
              extra: screenFailureEventFacts(error, boundary),
            },
          });
          if (typeof eventId === "string" && eventId.length > 0) return eventId;
        }
      }
      return reportFallbackDefect(error);
    })();

    if (dedupeKey) boundaryEventIds.set(dedupeKey, pending);
    return pending;
  };

  return {
    init,
    ensureBrowserSentry,
    reportScreenRenderError,
  };
}

const browserErrorReporting = createBrowserErrorReporting();

export const initBrowserErrorReporting = browserErrorReporting.init;
export const reportScreenRenderError = browserErrorReporting.reportScreenRenderError;
