import type * as SentryBrowser from "@sentry/browser";
import { clientErrorReport } from "@xmatrix/protocol";

import { reportClientDefectWithReference } from "./client-defect-report";
import { diagnosticsMaySendNow, isDiagnosticsEnabled, subscribeDiagnosticsPreference } from "./diagnostics-preference";
import {
  isBrowserNotice,
  isBrowserNoticeReport,
  isSignedInAppRoute,
  isStaleBuild,
  onErrorEventFacts,
  redactAppShellLocation,
  rejectionEventFacts,
  screenFailureEventFacts,
} from "./error-noise";
import { XMatrixApiError, xmatrixApiRequest, xmatrixRawResponse } from "./query/api-client";
import { currentWebBuildId, currentWebRelease } from "./web-release-meta";

export { isSignedInAppRoute };

type HeldFacts = ReturnType<typeof onErrorEventFacts>;
type BrowserSentryIntegration = Parameters<typeof SentryBrowser.addIntegration>[0];
type BrowserSentryClient = {
  on?: (
    hook: "afterSendEvent",
    callback: (event: SentryBrowser.Event, sendResponse: { statusCode?: number }) => void,
  ) => (() => void) | void;
};
type BrowserSentryModule = Pick<typeof SentryBrowser, "captureException" | "init"> & {
  getClient?: () => BrowserSentryClient | undefined;
  flush?: (timeout?: number) => PromiseLike<boolean>;
};
type DeliveryOutcome = "sent" | "policy-dropped" | "failed";

export type ScreenErrorBoundaryKind = "route" | "global";

const MAX_EARLY_ERRORS = 20;
const MAX_TRACKED_DELIVERIES = 50;
const DEFAULT_DELIVERY_TIMEOUT_MS = 5_000;
const RESOURCE_ERROR_COOLDOWN_MS = 60_000;
const RESOURCE_ERROR_MAX_REPORTS = 5;
const LIVE_BUILD_CHECK_TIMEOUT_MS = 5_000;
const LIVE_BUILD_CHECK_TTL_MS = 10_000;
const DIAGNOSTIC_CODE_RE = /^[a-z][a-z0-9_]{1,63}$/u;

export type LiveBuildCheckResult =
  | { status: "current" }
  | { status: "stale" }
  | { status: "http_error"; httpStatus: number }
  | { status: "network_error" };

export type ResourceAssetCheckResult =
  | { status: "ok" }
  | { status: "stale" }
  | { status: "bad_mime"; httpStatus: number }
  | { status: "http_error"; httpStatus: number }
  | { status: "network_error" };

function isResourceLoadError(error: unknown): error is Error {
  return error instanceof Error && error.name === "ResourceLoadError";
}

function isVersionedStaticAsset(script: unknown): boolean {
  if (typeof script !== "string" || !script) return false;
  try {
    const pathname = script.startsWith("/") ? script : new URL(script).pathname;
    return /^\/(?:assets|_astro|static\/mermaid)\//u.test(pathname);
  } catch {
    return false;
  }
}

function hasExpectedStaticAssetMime(pathname: string, contentType: string | null): boolean {
  const mime = (contentType ?? "").split(";", 1)[0].trim().toLowerCase();
  if (pathname.endsWith(".css")) return mime === "text/css";
  if (pathname.endsWith(".js") || pathname.endsWith(".mjs")) {
    return mime === "text/javascript" || mime === "application/javascript" || mime === "application/x-javascript";
  }
  return mime !== "text/html";
}

/**
 * Probes a failed versioned static asset directly via `HEAD` (bypassing browser
 * HTTP cache and GET-only Service Worker interception) to distinguish genuine
 * live-build defects from transient transport/preload aborts and split-version
 * edge propagation where `/api/web-build` still hits the previous Worker isolate
 * (XMATRIX-WEB-1R).
 */
export async function probeVersionedResourceAsset(
  script: string,
  currentBuildId: string,
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
): Promise<ResourceAssetCheckResult> {
  let pathname = "";
  try {
    pathname = script.startsWith("/") ? script : new URL(script).pathname;
  } catch {
    return { status: "network_error" };
  }
  if (!isVersionedStaticAsset(pathname)) {
    return { status: "network_error" };
  }
  const assetUrl = script;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_BUILD_CHECK_TIMEOUT_MS);
  try {
    const response = fetchImpl
      ? await fetchImpl(assetUrl, {
        method: "HEAD",
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      })
      : await xmatrixRawResponse(assetUrl, {
        method: "HEAD",
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      });
    const responseBuildId = response.headers.get("x-xmatrix-build-id")?.trim() ?? "";
    if (response.status === 404 && currentBuildId && responseBuildId && responseBuildId !== currentBuildId) {
      return { status: "stale" };
    }
    if (!response.ok) {
      return { status: "http_error", httpStatus: response.status };
    }
    if (!hasExpectedStaticAssetMime(pathname, response.headers.get("content-type"))) {
      return { status: "bad_mime", httpStatus: response.status };
    }
    return { status: "ok" };
  } catch {
    return { status: "network_error" };
  } finally {
    clearTimeout(timer);
  }
}

async function defaultCheckLiveBuild(currentBuildId: string): Promise<LiveBuildCheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_BUILD_CHECK_TIMEOUT_MS);
  try {
    const payload = await xmatrixApiRequest<{ buildId?: unknown }>({
      url: "/api/web-build",
      signal: controller.signal,
    });
    const latest = typeof payload?.buildId === "string" ? payload.buildId.trim() : "";
    if (latest && latest !== currentBuildId) return { status: "stale" };
    return { status: "current" };
  } catch (error) {
    if (error instanceof SyntaxError) return { status: "current" };
    if (error instanceof XMatrixApiError && error.status >= 100 && error.status <= 599) {
      return { status: "http_error", httpStatus: error.status };
    }
    return { status: "network_error" };
  } finally {
    clearTimeout(timer);
  }
}

function extractFirstPartyResourceFailure(
  target: EventTarget | null | undefined,
  origin: string | null,
): { tag: "SCRIPT" | "LINK"; script: string; code: "resource_script_load_failed" | "resource_link_load_failed" } | null {
  if (!origin || !target || typeof target !== "object" || !("tagName" in target)) return null;
  const tag = String((target as { tagName?: unknown }).tagName ?? "").toUpperCase();
  if (tag !== "SCRIPT" && tag !== "LINK") return null;
  const raw = tag === "SCRIPT" ? (target as { src?: unknown }).src : (target as { href?: unknown }).href;
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = new URL(raw, origin);
    if (parsed.origin !== origin) return null;
    const script = redactAppShellLocation(`${parsed.origin}${parsed.pathname}`);
    return {
      tag,
      script,
      code: tag === "SCRIPT" ? "resource_script_load_failed" : "resource_link_load_failed",
    };
  } catch {
    return null;
  }
}

function isScreenErrorBoundaryEvent(event: SentryBrowser.Event): boolean {
  if (event.exception?.values?.some((value) => value.mechanism?.type === "react.error_boundary")) {
    return true;
  }
  const operation = event.tags?.operation;
  return operation === "screen.route_error" || operation === "screen.global_error";
}

/**
 * Keeps Sentry's default `Dedupe` integration active for noisy global error
 * loops while never dropping explicit React error-boundary reports:
 * clicking "Try again" and hitting the same crash again in the same tab must
 * still reach Sentry so the displayed `Reference:` matches a real event.
 */
function bypassDedupeForScreenBoundary(integration: BrowserSentryIntegration): BrowserSentryIntegration {
  const processEvent = integration.processEvent;
  if (!processEvent) return integration;
  return {
    ...integration,
    processEvent(event, hint, client) {
      if (isScreenErrorBoundaryEvent(event)) return event;
      return processEvent.call(integration, event, hint, client);
    },
  };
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
  buildId?: () => string;
  checkLiveBuild?: (currentBuildId: string) => Promise<LiveBuildCheckResult>;
  probeResourceAsset?: (script: string, currentBuildId: string) => Promise<ResourceAssetCheckResult>;
  isSignedInRoute?: () => boolean;
  isEnabled?: () => boolean;
  maySendNow?: () => Promise<boolean>;
  subscribePreference?: (listener: () => void) => () => void;
  loadSentry?: () => Promise<BrowserSentryModule>;
  reportFallbackDefect?: (error: unknown) => Promise<string | null>;
  now?: () => number;
  origin?: () => string | null;
  isOnline?: () => boolean;
  serviceWorkerTarget?: Pick<EventTarget, "addEventListener"> | null;
  target?: Pick<Window, "addEventListener" | "removeEventListener"> | null;
  scheduleIdle?: (callback: () => void) => void;
  deliveryTimeoutMs?: number;
}

/**
 * Single owner for browser Sentry lifecycle and React error boundary
 * reporting. Keeps marketing and legal routes free of Sentry, enforces the
 * diagnostics consent gate and protocol allowlist on every report, and falls
 * back to same-origin `/api/client-defects` when browser Sentry is unavailable
 * or outside `/app`.
 */
export function createBrowserErrorReporting(deps: BrowserErrorReportingDeps = {}) {
  const dsn = deps.dsn !== undefined ? deps.dsn : process.env.NEXT_PUBLIC_SENTRY_DSN;
  const release = deps.release ?? (() => currentWebRelease() || undefined);
  const currentBuildId = deps.buildId ?? currentWebBuildId;
  const checkLiveBuild = deps.checkLiveBuild ?? defaultCheckLiveBuild;
  const probeResourceAsset = deps.probeResourceAsset ?? probeVersionedResourceAsset;
  const isSignedInRoute = deps.isSignedInRoute ?? (() => isSignedInAppRoute());
  const isEnabled = deps.isEnabled ?? isDiagnosticsEnabled;
  const maySendNow = deps.maySendNow ?? diagnosticsMaySendNow;
  const subscribePreference = deps.subscribePreference ?? subscribeDiagnosticsPreference;
  const loadSentry = deps.loadSentry ?? (() => import("@sentry/browser"));
  const reportFallbackDefect = deps.reportFallbackDefect
    ?? ((error: unknown) => reportClientDefectWithReference("Couldn't show this screen", error));
  const now = deps.now ?? Date.now;
  const currentOrigin = deps.origin ?? (() => (typeof window === "undefined" ? null : window.location.origin));
  const isOnline = deps.isOnline ?? (() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  const serviceWorkerTarget = (): Pick<EventTarget, "addEventListener"> | null =>
    deps.serviceWorkerTarget !== undefined
      ? deps.serviceWorkerTarget
      : (typeof navigator !== "undefined" && "serviceWorker" in navigator ? navigator.serviceWorker : null);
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
    early: { error: unknown; facts: HeldFacts; operation?: string; mechanismType?: string }[];
    latest: { at: number; error: unknown; facts: HeldFacts } | null;
    latestRejection: { at: number; error: unknown; facts: HeldFacts } | null;
  } = { early: [], latest: null, latestRejection: null };

  const boundaryEventIds = new WeakMap<object, Promise<string | null>>();
  const capturedExceptionEventIds = new WeakMap<object, string>();
  const resourceErrorScripts = new WeakMap<object, string>();
  const deliveryTimeoutMs = deps.deliveryTimeoutMs ?? DEFAULT_DELIVERY_TIMEOUT_MS;
  const deliveryOutcomes = new Map<string, DeliveryOutcome>();
  const deliveryWaiters = new Map<string, Set<(outcome: DeliveryOutcome) => void>>();
  const resourceErrorSentAt = new Map<string, number>();

  let earlyHoldInstalled = false;
  let resourceListenerInstalled = false;
  let swListenerInstalled = false;
  let unloading = false;
  let confirmedStaleBuild = false;
  let liveBuildCheckCache: { at: number; result: LiveBuildCheckResult } | null = null;
  let liveBuildCheckInFlight: Promise<LiveBuildCheckResult> | null = null;
  let resourceErrorCount = 0;
  let idleScheduled = false;
  let booted = false;
  let sentryLoaded: BrowserSentryModule | null = null;
  let sentryPromise: Promise<BrowserSentryModule | null> | null = null;

  const settleDelivery = (eventId: string, outcome: DeliveryOutcome) => {
    if (!eventId || deliveryOutcomes.has(eventId)) return;
    if (deliveryOutcomes.size >= MAX_TRACKED_DELIVERIES) {
      const oldest = deliveryOutcomes.keys().next().value;
      if (oldest !== undefined) deliveryOutcomes.delete(oldest);
    }
    deliveryOutcomes.set(eventId, outcome);
    const waiters = deliveryWaiters.get(eventId);
    if (waiters) {
      deliveryWaiters.delete(eventId);
      for (const resolve of waiters) resolve(outcome);
    }
  };

  const awaitDelivery = (eventId: string, sentry: BrowserSentryModule): Promise<DeliveryOutcome> => {
    const known = deliveryOutcomes.get(eventId);
    if (known) return Promise.resolve(known);
    return new Promise<DeliveryOutcome>((resolve) => {
      let settled = false;
      const finish = (outcome: DeliveryOutcome) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const set = deliveryWaiters.get(eventId);
        set?.delete(finish);
        if (set && set.size === 0) deliveryWaiters.delete(eventId);
        resolve(outcome);
      };
      let set = deliveryWaiters.get(eventId);
      if (!set) {
        set = new Set();
        deliveryWaiters.set(eventId, set);
      }
      set.add(finish);
      const timer = setTimeout(() => {
        settleDelivery(eventId, "failed");
      }, deliveryTimeoutMs);
      if (typeof sentry.flush === "function") {
        void Promise.resolve(sentry.flush(deliveryTimeoutMs)).then(
          async () => {
            // `sendEnvelope(...).then(() => client.emit("afterSendEvent", ...))` settles on the
            // microtask right after transport.flush resolves; yield before treating as dropped.
            await Promise.resolve();
            await Promise.resolve();
            settleDelivery(eventId, "failed");
          },
          () => {
            settleDelivery(eventId, "failed");
          },
        );
      }
    });
  };

  const pushEarly = (error: unknown, facts: HeldFacts, extra?: { operation?: string; mechanismType?: string }) => {
    if (onErrorBuffer.early.length >= MAX_EARLY_ERRORS) return;
    onErrorBuffer.early.push({ error, facts, ...extra });
  };

  const holdError = (event: ErrorEvent) => {
    pushEarly(event.error ?? event.message, onErrorEventFacts(event));
  };

  const onPageHide = () => {
    unloading = true;
  };

  const onPageShow = () => {
    unloading = false;
  };

  const verifyLiveBuild = (): Promise<LiveBuildCheckResult | null> => {
    const embedded = currentBuildId().trim();
    if (!embedded) return Promise.resolve(null);
    if (confirmedStaleBuild) return Promise.resolve({ status: "stale" });
    if (liveBuildCheckCache && now() - liveBuildCheckCache.at < LIVE_BUILD_CHECK_TTL_MS) {
      return Promise.resolve(liveBuildCheckCache.result);
    }
    if (liveBuildCheckInFlight) return liveBuildCheckInFlight;
    const pending = Promise.resolve()
      .then(() => checkLiveBuild(embedded))
      .catch((): LiveBuildCheckResult => ({ status: "network_error" }))
      .then((result) => {
        if (result.status === "stale") confirmedStaleBuild = true;
        liveBuildCheckCache = { at: now(), result };
        return result;
      })
      .finally(() => {
        if (liveBuildCheckInFlight === pending) liveBuildCheckInFlight = null;
      });
    liveBuildCheckInFlight = pending;
    return pending;
  };

  const onResourceError = (event: Event) => {
    if (unloading || !isSignedInRoute() || !isOnline() || resourceErrorCount >= RESOURCE_ERROR_MAX_REPORTS) return;
    const failed = extractFirstPartyResourceFailure(event.target, currentOrigin());
    if (!failed) return;
    const key = `${failed.tag}|${failed.script}`;
    const ts = now();
    if (ts - (resourceErrorSentAt.get(key) ?? 0) < RESOURCE_ERROR_COOLDOWN_MS) return;
    resourceErrorSentAt.set(key, ts);
    resourceErrorCount += 1;
    const err = Object.assign(new Error(), { name: "ResourceLoadError", code: failed.code });
    resourceErrorScripts.set(err, failed.script);
    const facts: HeldFacts = { script: failed.script, resourceTag: failed.tag, hasError: true, emptyMessage: true, messageLen: 0 };
    if (sentryLoaded) {
      sentryLoaded.captureException(err, {
        mechanism: { type: "resource_load", handled: true },
        captureContext: { tags: { operation: "resource.load" }, extra: facts },
      });
    } else {
      pushEarly(err, facts, { operation: "resource.load", mechanismType: "resource_load" });
    }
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

  const onServiceWorkerMessage = (event: Event) => {
    const data: unknown = (event as MessageEvent).data;
    if (!data || typeof data !== "object" || (data as { type?: unknown }).type !== "SW_ERROR") return;
    const kind = typeof (data as { kind?: unknown }).kind === "string" ? (data as { kind: string }).kind : "sw_fetch_failed";
    const path = typeof (data as { path?: unknown }).path === "string" ? (data as { path: string }).path : "";
    void reportServiceWorkerError({ kind, path });
  };

  const installEarlyHold = () => {
    const target = eventTarget();
    if (!target) return;
    if (!resourceListenerInstalled) {
      resourceListenerInstalled = true;
      target.addEventListener("error", onResourceError, true);
      target.addEventListener("pagehide", onPageHide);
      target.addEventListener("pageshow", onPageShow);
    }
    if (!swListenerInstalled) {
      const sw = serviceWorkerTarget();
      if (sw) {
        swListenerInstalled = true;
        sw.addEventListener("message", onServiceWorkerMessage);
      }
    }
    if (earlyHoldInstalled || sentryPromise) return;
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
          integrations: (defaults) => defaults
            .filter((integration) => integration.name !== "Breadcrumbs" && integration.name !== "Console")
            .map((integration) => (integration.name === "Dedupe" ? bypassDedupeForScreenBoundary(integration) : integration)),
          initialScope: { tags: { component: "web" } },
          async beforeSend(event, hint) {
            const eventId = typeof event.event_id === "string" && event.event_id ? event.event_id : null;
            if (eventId && hint.originalException && typeof hint.originalException === "object") {
              capturedExceptionEventIds.set(hint.originalException, eventId);
            }
            if (!isSignedInRoute()) {
              if (eventId) settleDelivery(eventId, "policy-dropped");
              return null;
            }
            // A reload fixes a stale build, and the failure screen offers it; neither is a defect to report.
            if (isStaleBuild(hint.originalException) || isBrowserNoticeReport(hint.originalException, event)) {
              if (eventId) settleDelivery(eventId, "policy-dropped");
              return null;
            }
            // Decided per report, against a current answer from the Hub: a switch
            // turned off, or a move into a country that needs consent, stops it.
            if (!await maySendNow()) {
              if (eventId) settleDelivery(eventId, "policy-dropped");
              return null;
            }
            // A stale build's `/assets/` chunks disappear on the next deploy,
            // and page unload / offline drops abort in-flight `<script>`/`<link>` loads
            // without being a live-build defect (XMATRIX-WEB-1M, XMATRIX-WEB-1R).
            if (isResourceLoadError(hint.originalException)) {
              if (unloading || !isOnline()) {
                if (eventId) settleDelivery(eventId, "policy-dropped");
                return null;
              }
              const resourceScript = typeof event.extra?.script === "string"
                ? event.extra.script
                : resourceErrorScripts.get(hint.originalException);
              const versionedAsset = isVersionedStaticAsset(resourceScript);
              const buildResult = await verifyLiveBuild();
              if (buildResult) {
                if (
                  buildResult.status === "network_error" ||
                  (buildResult.status === "stale" && versionedAsset)
                ) {
                  if (eventId) settleDelivery(eventId, "policy-dropped");
                  return null;
                }
                event.extra = {
                  ...event.extra,
                  buildCheck: buildResult.status,
                  ...(buildResult.status === "http_error" ? { buildCheckStatus: buildResult.httpStatus } : {}),
                };
              }
              if (versionedAsset && buildResult?.status === "current" && typeof resourceScript === "string" && resourceScript) {
                const embedded = currentBuildId().trim();
                const assetResult = await Promise.resolve()
                  .then(() => probeResourceAsset(resourceScript, embedded))
                  .catch((): ResourceAssetCheckResult => ({ status: "network_error" }));
                if (assetResult.status === "stale") {
                  confirmedStaleBuild = true;
                  if (eventId) settleDelivery(eventId, "policy-dropped");
                  return null;
                }
                if (assetResult.status === "ok" || assetResult.status === "network_error") {
                  if (eventId) settleDelivery(eventId, "policy-dropped");
                  return null;
                }
                event.extra = {
                  ...event.extra,
                  assetCheck: assetResult.status,
                  assetCheckStatus: assetResult.httpStatus,
                };
              }
            }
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
            const report = clientErrorReport(event, hint.originalException);
            if (!report) {
              if (eventId) settleDelivery(eventId, "policy-dropped");
              return null;
            }
            return report;
          },
        });
        const client = sentry.getClient?.();
        client?.on?.("afterSendEvent", (event, response) => {
          const eventId = typeof event.event_id === "string" && event.event_id ? event.event_id : null;
          if (!eventId) return;
          const statusCode = response?.statusCode;
          const ok = typeof statusCode === "number" && statusCode >= 200 && statusCode < 300;
          settleDelivery(eventId, ok ? "sent" : "failed");
        });
        sentryLoaded = sentry;
        const target = eventTarget();
        if (target) {
          if (earlyHoldInstalled) {
            target.removeEventListener("error", holdError);
            target.removeEventListener("unhandledrejection", holdRejection);
            earlyHoldInstalled = false;
          }
          if (!resourceListenerInstalled) {
            resourceListenerInstalled = true;
            target.addEventListener("error", onResourceError, true);
            target.addEventListener("pagehide", onPageHide);
            target.addEventListener("pageshow", onPageShow);
          }
          // Keep observing after init so GlobalHandlers reports get the same extras.
          target.addEventListener("error", rememberOnError, true);
          target.addEventListener("unhandledrejection", rememberRejection, true);
        }
        for (const held of onErrorBuffer.early.splice(0)) {
          // `mechanism` and `extra` are exclusive on this capture call. The location
          // is capture context, which is what a later report shows.
          const mechanismType = held.mechanismType ?? (held.facts.rejection ? "onunhandledrejection" : "onerror");
          sentry.captureException(held.error, {
            mechanism: { type: mechanismType, handled: Boolean(held.mechanismType) },
            captureContext: {
              ...(held.operation ? { tags: { operation: held.operation } } : {}),
              ...(Object.keys(held.facts).length > 0 ? { extra: held.facts } : {}),
            },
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
   * Reports a React error boundary crash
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
          // If GlobalHandlers already captured this exact Error instance, reuse its real delivery
          // rather than calling captureException (whose already-caught check would return an unsent UUID).
          const existingEventId = dedupeKey ? capturedExceptionEventIds.get(dedupeKey) : undefined;
          if (existingEventId) {
            const outcome = await awaitDelivery(existingEventId, sentry);
            if (outcome === "sent") return existingEventId;
            if (outcome === "policy-dropped") {
              if (dedupeKey) boundaryEventIds.delete(dedupeKey);
              return null;
            }
            return reportFallbackDefect(error);
          }

          const canVerifyDelivery = Boolean(sentry.getClient?.()?.on);
          const eventId = sentry.captureException(error, {
            mechanism: { type: "react.error_boundary", handled: true },
            captureContext: {
              tags: { operation },
              extra: screenFailureEventFacts(error, boundary),
            },
          });
          if (typeof eventId === "string" && eventId.length > 0) {
            if (!canVerifyDelivery) return eventId;
            const outcome = await awaitDelivery(eventId, sentry);
            if (outcome === "sent") return eventId;
            if (outcome === "policy-dropped") {
              if (dedupeKey) boundaryEventIds.delete(dedupeKey);
              return null;
            }
            const concurrentEventId = dedupeKey ? capturedExceptionEventIds.get(dedupeKey) : undefined;
            if (concurrentEventId && concurrentEventId !== eventId) {
              const concurrentOutcome = await awaitDelivery(concurrentEventId, sentry);
              if (concurrentOutcome === "sent") return concurrentEventId;
              if (concurrentOutcome === "policy-dropped") {
                if (dedupeKey) boundaryEventIds.delete(dedupeKey);
                return null;
              }
            }
            // Browser Sentry dropped or failed to deliver (e.g. adblocker, network block,
            // or an event processor drop): fall back to same-origin `/api/client-defects`.
          }
        }
      }
      return reportFallbackDefect(error);
    })();

    if (dedupeKey) boundaryEventIds.set(dedupeKey, pending);
    return pending;
  };

  /**
   * Reports a persistent Service Worker fetch/navigation failure relayed from
   * `/push-sw.js` through the privacy-preserving `clientErrorReport` contract.
   */
  const reportServiceWorkerError = async (input: { kind?: string; path?: string }): Promise<string | null> => {
    if (!dsn || !isSignedInRoute() || !isOnline()) return null;
    if (!await maySendNow()) return null;
    const sentry = await ensureBrowserSentry();
    if (!sentry) return null;
    const rawKind = typeof input.kind === "string" ? input.kind : "";
    const code = DIAGNOSTIC_CODE_RE.test(rawKind) ? rawKind : "sw_fetch_failed";
    const rawPath = typeof input.path === "string" ? input.path.replace(/[?#].*$/su, "").slice(0, 300) : "";
    const script = rawPath ? redactAppShellLocation(rawPath) : undefined;
    const err = Object.assign(new Error(), { name: "ServiceWorkerError", code });
    const eventId = sentry.captureException(err, {
      mechanism: { type: "service_worker", handled: true },
      captureContext: {
        tags: { operation: "sw.fetch" },
        ...(script ? { extra: { script } } : {}),
      },
    });
    return typeof eventId === "string" && eventId.length > 0 ? eventId : null;
  };

  return {
    init,
    ensureBrowserSentry,
    reportScreenRenderError,
    reportServiceWorkerError,
  };
}

const browserErrorReporting = createBrowserErrorReporting();

export const initBrowserErrorReporting = browserErrorReporting.init;
export const reportScreenRenderError = browserErrorReporting.reportScreenRenderError;
export const reportServiceWorkerError = browserErrorReporting.reportServiceWorkerError;
