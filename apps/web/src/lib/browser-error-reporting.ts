import * as rlm from "#mbt/relay_and_lib_models";
import type * as SentryBrowser from "@sentry/browser";
import { clientErrorReport } from "@xmatrix/protocol";
import { reportClientDefectWithReference } from "./client-defect-report";
import { diagnosticsMaySendNow, isDiagnosticsEnabled, subscribeDiagnosticsPreference } from "./diagnostics-preference";
import {
  isBrowserNotice, isBrowserNoticeReport, isSignedInAppRoute, isStaleBuild,
  onErrorEventFacts, redactAppShellLocation, rejectionEventFacts, screenFailureEventFacts,
} from "./error-noise";
import { XMatrixApiError, xmatrixApiRequest, xmatrixRawResponse } from "./query/api-client";
import { currentWebBuildId, currentWebRelease } from "./web-release-meta";

export { isSignedInAppRoute };

type HeldFacts = ReturnType<typeof onErrorEventFacts>;
type BrowserSentryIntegration = Parameters<typeof SentryBrowser.addIntegration>[0];
type BrowserSentryClient = { on?: (hook: "afterSendEvent", callback: (event: SentryBrowser.Event, sendResponse: { statusCode?: number }) => void) => (() => void) | void };
type BrowserSentryModule = Pick<typeof SentryBrowser, "captureException" | "init"> & { getClient?: () => BrowserSentryClient | undefined; flush?: (timeout?: number) => PromiseLike<boolean> };
type DeliveryOutcome = "sent" | "policy-dropped" | "failed";
export type ScreenErrorBoundaryKind = "route" | "global";
export type LiveBuildCheckResult = { status: "current" } | { status: "stale" } | { status: "http_error"; httpStatus: number } | { status: "network_error" };
export type ResourceAssetCheckResult = { status: "ok" } | { status: "stale" } | { status: "bad_mime"; httpStatus: number } | { status: "http_error"; httpStatus: number } | { status: "network_error" };

export interface BrowserErrorReportingDeps {
  dsn?: string; release?: () => string | undefined; buildId?: () => string;
  checkLiveBuild?: (currentBuildId: string) => Promise<LiveBuildCheckResult>;
  probeResourceAsset?: (script: string, currentBuildId: string) => Promise<ResourceAssetCheckResult>;
  isSignedInRoute?: () => boolean; isEnabled?: () => boolean; maySendNow?: () => Promise<boolean>;
  subscribePreference?: (listener: () => void) => () => void; loadSentry?: () => Promise<BrowserSentryModule>;
  reportFallbackDefect?: (error: unknown) => Promise<string | null>; now?: () => number; origin?: () => string | null;
  isOnline?: () => boolean; serviceWorkerTarget?: Pick<EventTarget, "addEventListener"> | null;
  target?: Pick<Window, "addEventListener" | "removeEventListener"> | null;
  scheduleIdle?: (callback: () => void) => void; deliveryTimeoutMs?: number;
}

const MAX_EARLY_ERRORS = 20;
const MAX_TRACKED_DELIVERIES = 50;
const DEFAULT_DELIVERY_TIMEOUT_MS = 5_000;
const LIVE_BUILD_CHECK_TIMEOUT_MS = 5_000;
const LIVE_BUILD_CHECK_TTL_MS = 10_000;

function extractPathname(script: unknown): string | null {
  if (typeof script !== "string" || !script) return null;
  try { return script.startsWith("/") ? script : new URL(script).pathname; } catch { return null; }
}

function isVersionedStaticAsset(script: unknown): boolean {
  const p = extractPathname(script);
  return p !== null && rlm.erIsVersionedStaticAssetPath(p);
}

export async function probeVersionedResourceAsset(
  script: string,
  currentBuildId: string,
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
): Promise<ResourceAssetCheckResult> {
  const pathname = extractPathname(script);
  if (!pathname || !rlm.erIsVersionedStaticAssetPath(pathname)) return { status: "network_error" };
  const assetUrl = script;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_BUILD_CHECK_TIMEOUT_MS);
  try {
    const response = fetchImpl
      ? await fetchImpl(assetUrl, { method: "HEAD", cache: "no-store", credentials: "same-origin", signal: controller.signal })
      : await xmatrixRawResponse(assetUrl, { method: "HEAD", cache: "no-store", credentials: "same-origin", signal: controller.signal });
    const c = rlm.erClassifyAssetProbeResponse(
      response.status, response.ok, currentBuildId,
      response.headers.get("x-xmatrix-build-id") ?? "", pathname, response.headers.get("content-type") ?? "",
    );
    if (c.status === "stale") return { status: "stale" };
    if (c.status === "http_error") return { status: "http_error", httpStatus: c.http_status };
    if (c.status === "bad_mime") return { status: "bad_mime", httpStatus: c.http_status };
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
    const payload = await xmatrixApiRequest<{ buildId?: unknown }>({ url: "/api/web-build", signal: controller.signal });
    return rlm.erClassifyLiveBuildPayload(currentBuildId, typeof payload?.buildId === "string" ? payload.buildId : "") === "stale"
      ? { status: "stale" } : { status: "current" };
  } catch (error) {
    if (error instanceof SyntaxError) return { status: "current" };
    if (error instanceof XMatrixApiError && error.status >= 100 && error.status <= 599) return { status: "http_error", httpStatus: error.status };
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
  const spec = rlm.erClassifyResourceTag(String((target as { tagName?: unknown }).tagName ?? ""));
  if (!spec.valid) return null;
  const raw = spec.tag === "SCRIPT" ? (target as { src?: unknown }).src : (target as { href?: unknown }).href;
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = new URL(raw, origin);
    if (parsed.origin !== origin) return null;
    return {
      tag: spec.tag as "SCRIPT" | "LINK",
      script: redactAppShellLocation(`${parsed.origin}${parsed.pathname}`),
      code: spec.code as "resource_script_load_failed" | "resource_link_load_failed",
    };
  } catch {
    return null;
  }
}

function bypassDedupeForScreenBoundary(integration: BrowserSentryIntegration): BrowserSentryIntegration {
  const processEvent = integration.processEvent;
  if (!processEvent) return integration;
  return {
    ...integration,
    processEvent(event, hint, client) {
      const hasMech = Boolean(event.exception?.values?.some((v) => v.mechanism?.type === "react.error_boundary"));
      if (rlm.erIsScreenBoundaryEvent(hasMech, typeof event.tags?.operation === "string" ? event.tags.operation : "")) return event;
      return processEvent.call(integration, event, hint, client);
    },
  };
}

function sameHeldError(held: unknown, original: unknown): boolean {
  if (held === original) return true;
  if (held == null || original == null) return held == null && original == null;
  return typeof held === "string" && typeof original === "string" && held === original;
}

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
  const reportFallbackDefect = deps.reportFallbackDefect ?? ((error: unknown) => reportClientDefectWithReference("Couldn't show this screen", error));
  const now = deps.now ?? Date.now;
  const currentOrigin = deps.origin ?? (() => (typeof window === "undefined" ? null : window.location.origin));
  const isOnline = deps.isOnline ?? (() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  const serviceWorkerTarget = () => deps.serviceWorkerTarget !== undefined
    ? deps.serviceWorkerTarget
    : (typeof navigator !== "undefined" && "serviceWorker" in navigator ? navigator.serviceWorker : null);
  const eventTarget = () => deps.target !== undefined ? deps.target : (typeof window === "undefined" ? null : window);
  const scheduleIdle = deps.scheduleIdle ?? ((load: () => void) => {
    const start = () => ("requestIdleCallback" in window ? requestIdleCallback(load, { timeout: 2_000 }) : setTimeout(load, 1));
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
  });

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
    if (waiters) { deliveryWaiters.delete(eventId); for (const resolve of waiters) resolve(outcome); }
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
      if (!set) { set = new Set(); deliveryWaiters.set(eventId, set); }
      set.add(finish);
      const timer = setTimeout(() => settleDelivery(eventId, "failed"), deliveryTimeoutMs);
      if (typeof sentry.flush === "function") {
        void Promise.resolve(sentry.flush(deliveryTimeoutMs)).then(async () => {
          await Promise.resolve();
          await Promise.resolve();
          settleDelivery(eventId, "failed");
        }, () => settleDelivery(eventId, "failed"));
      }
    });
  };

  const pushEarly = (error: unknown, facts: HeldFacts, extra?: { operation?: string; mechanismType?: string }) => {
    if (onErrorBuffer.early.length < MAX_EARLY_ERRORS) onErrorBuffer.early.push({ error, facts, ...extra });
  };
  const holdError = (event: ErrorEvent) => pushEarly(event.error ?? event.message, onErrorEventFacts(event));
  const holdRejection = (event: PromiseRejectionEvent) => pushEarly(event.reason, rejectionEventFacts(event.reason));
  const onPageHide = () => { unloading = true; };
  const onPageShow = () => { unloading = false; };
  const rememberOnError = (event: ErrorEvent) => { onErrorBuffer.latest = { at: now(), error: event.error ?? event.message, facts: onErrorEventFacts(event) }; };
  const rememberRejection = (event: PromiseRejectionEvent) => { onErrorBuffer.latestRejection = { at: now(), error: event.reason, facts: rejectionEventFacts(event.reason) }; };

  const verifyLiveBuild = (): Promise<LiveBuildCheckResult | null> => {
    const embedded = currentBuildId().trim();
    if (!embedded) return Promise.resolve(null);
    if (confirmedStaleBuild) return Promise.resolve({ status: "stale" });
    if (liveBuildCheckCache && rlm.erIsRecentWindow(liveBuildCheckCache.at, now(), LIVE_BUILD_CHECK_TTL_MS)) return Promise.resolve(liveBuildCheckCache.result);
    if (liveBuildCheckInFlight) return liveBuildCheckInFlight;
    const pending = Promise.resolve().then(() => checkLiveBuild(embedded))
      .catch((): LiveBuildCheckResult => ({ status: "network_error" }))
      .then((result) => {
        if (result.status === "stale") confirmedStaleBuild = true;
        liveBuildCheckCache = { at: now(), result };
        return result;
      })
      .finally(() => { if (liveBuildCheckInFlight === pending) liveBuildCheckInFlight = null; });
    liveBuildCheckInFlight = pending;
    return pending;
  };

  const onResourceError = (event: Event) => {
    const failed = extractFirstPartyResourceFailure(event.target, currentOrigin());
    if (!failed) return;
    const key = `${failed.tag}|${failed.script}`;
    const lastSent = resourceErrorSentAt.get(key);
    const ts = now();
    if (!rlm.erShouldAcceptResourceError(unloading, isSignedInRoute(), isOnline(), resourceErrorCount, lastSent !== undefined, lastSent ?? 0, ts)) return;
    resourceErrorSentAt.set(key, ts);
    resourceErrorCount += 1;
    const err = Object.assign(new Error(), { name: "ResourceLoadError", code: failed.code });
    resourceErrorScripts.set(err, failed.script);
    const facts: HeldFacts = { script: failed.script, resourceTag: failed.tag, hasError: true, emptyMessage: true, messageLen: 0 };
    if (sentryLoaded) sentryLoaded.captureException(err, { mechanism: { type: "resource_load", handled: true }, captureContext: { tags: { operation: "resource.load" }, extra: facts } });
    else pushEarly(err, facts, { operation: "resource.load", mechanismType: "resource_load" });
  };

  const onServiceWorkerMessage = (event: Event) => {
    const data = (event as MessageEvent).data as { type?: unknown; kind?: unknown; path?: unknown } | null;
    if (!data || typeof data !== "object" || data.type !== "SW_ERROR") return;
    void reportServiceWorkerError({ kind: typeof data.kind === "string" ? data.kind : "sw_fetch_failed", path: typeof data.path === "string" ? data.path : "" });
  };

  const ensureResourceListeners = (target: Pick<Window, "addEventListener" | "removeEventListener">) => {
    if (resourceListenerInstalled) return;
    resourceListenerInstalled = true;
    target.addEventListener("error", onResourceError, true);
    target.addEventListener("pagehide", onPageHide);
    target.addEventListener("pageshow", onPageShow);
  };

  const installEarlyHold = () => {
    const target = eventTarget();
    if (!target) return;
    ensureResourceListeners(target);
    if (!swListenerInstalled) {
      const sw = serviceWorkerTarget();
      if (sw) { swListenerInstalled = true; sw.addEventListener("message", onServiceWorkerMessage); }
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
          dsn, release: release(), environment: "production",
          dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
          tracesSampleRate: 0,
          integrations: (defaults) => defaults.filter((i) => i.name !== "Breadcrumbs" && i.name !== "Console").map((i) => (i.name === "Dedupe" ? bypassDedupeForScreenBoundary(i) : i)),
          initialScope: { tags: { component: "web" } },
          async beforeSend(event, hint) {
            const eventId = typeof event.event_id === "string" && event.event_id ? event.event_id : null;
            const drop = () => { if (eventId) settleDelivery(eventId, "policy-dropped"); return null; };
            if (eventId && hint.originalException && typeof hint.originalException === "object") capturedExceptionEventIds.set(hint.originalException, eventId);
            if (!isSignedInRoute() || isStaleBuild(hint.originalException) || isBrowserNoticeReport(hint.originalException, event) || !await maySendNow()) return drop();
            if (hint.originalException instanceof Error && hint.originalException.name === "ResourceLoadError") {
              if (unloading || !isOnline()) return drop();
              const resourceScript = typeof event.extra?.script === "string" ? event.extra.script : resourceErrorScripts.get(hint.originalException);
              const versionedAsset = isVersionedStaticAsset(resourceScript);
              const buildResult = await verifyLiveBuild();
              if (buildResult) {
                if (rlm.erShouldDropResourceByBuild(buildResult.status, versionedAsset)) return drop();
                event.extra = { ...event.extra, buildCheck: buildResult.status, ...(buildResult.status === "http_error" ? { buildCheckStatus: buildResult.httpStatus } : {}) };
              }
              if (versionedAsset && buildResult?.status === "current" && typeof resourceScript === "string" && resourceScript) {
                const assetResult = await Promise.resolve().then(() => probeResourceAsset(resourceScript, currentBuildId().trim())).catch((): ResourceAssetCheckResult => ({ status: "network_error" }));
                const outcome = rlm.erClassifyResourceProbeOutcome(assetResult.status);
                if (outcome === "drop_and_mark_stale") { confirmedStaleBuild = true; return drop(); }
                if (outcome === "drop") return drop();
                event.extra = { ...event.extra, assetCheck: assetResult.status, assetCheckStatus: (assetResult as { httpStatus: number }).httpStatus };
              }
            }
            const recent = onErrorBuffer.latest;
            const recentRej = onErrorBuffer.latestRejection;
            if (recent && rlm.erIsRecentWindow(recent.at, now(), 2_000) && sameHeldError(recent.error, hint.originalException)) {
              event.extra = { ...recent.facts, ...event.extra };
              onErrorBuffer.latest = null;
            } else if (recentRej && rlm.erIsRecentWindow(recentRej.at, now(), 2_000) && sameHeldError(recentRej.error, hint.originalException)) {
              event.extra = { ...recentRej.facts, ...event.extra };
              onErrorBuffer.latestRejection = null;
            }
            const frames = event.exception?.values?.[0]?.stacktrace?.frames;
            const frameCount = rlm.erClampStackFrames(Array.isArray(frames) ? frames.length : 0);
            if (event.extra?.emptyStack === undefined) event.extra = { emptyStack: frameCount === 0, stackFrames: frameCount, ...event.extra };
            return clientErrorReport(event, hint.originalException) ?? drop();
          },
        });
        sentry.getClient?.()?.on?.("afterSendEvent", (event, response) => {
          const eventId = typeof event.event_id === "string" && event.event_id ? event.event_id : null;
          if (!eventId) return;
          const sc = response?.statusCode;
          settleDelivery(eventId, rlm.erClassifyDeliveryStatus(typeof sc === "number", typeof sc === "number" ? sc : 0) as DeliveryOutcome);
        });
        sentryLoaded = sentry;
        const target = eventTarget();
        if (target) {
          if (earlyHoldInstalled) { target.removeEventListener("error", holdError); target.removeEventListener("unhandledrejection", holdRejection); earlyHoldInstalled = false; }
          ensureResourceListeners(target);
          target.addEventListener("error", rememberOnError, true);
          target.addEventListener("unhandledrejection", rememberRejection, true);
        }
        for (const held of onErrorBuffer.early.splice(0)) {
          sentry.captureException(held.error, {
            mechanism: { type: held.mechanismType ?? (held.facts.rejection ? "onunhandledrejection" : "onerror"), handled: Boolean(held.mechanismType) },
            captureContext: { ...(held.operation ? { tags: { operation: held.operation } } : {}), ...(Object.keys(held.facts).length > 0 ? { extra: held.facts } : {}) },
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
    installEarlyHold();
    if (idleScheduled || sentryPromise || !isEnabled()) return;
    idleScheduled = true;
    scheduleIdle(() => void ensureBrowserSentry());
  };

  const init = () => {
    if (booted || !dsn || !eventTarget()) return;
    booted = true;
    maybeStartErrorReporting();
    subscribePreference(maybeStartErrorReporting);
  };

  const resolveEventDelivery = async (eventId: string, sentry: BrowserSentryModule, dedupeKey: object | null): Promise<"fallback" | string | null> => {
    const decision = rlm.erDecideBoundaryDelivery(await awaitDelivery(eventId, sentry));
    if (decision === "return_id") return eventId;
    if (decision === "drop_null") { if (dedupeKey) boundaryEventIds.delete(dedupeKey); return null; }
    return "fallback";
  };

  const reportScreenRenderError = (
    error: Error & { digest?: string },
    options?: { boundary?: ScreenErrorBoundaryKind; componentStack?: string },
  ): Promise<string | null> => {
    if (!eventTarget() || isStaleBuild(error) || isBrowserNotice(error)) return Promise.resolve(null);
    const dedupeKey = error && typeof error === "object" ? error : null;
    if (dedupeKey) { const existing = boundaryEventIds.get(dedupeKey); if (existing) return existing; }
    const boundary: ScreenErrorBoundaryKind = options?.boundary ?? "route";
    const operation = boundary === "global" ? "screen.global_error" : "screen.route_error";
    const pending = (async (): Promise<string | null> => {
      if (!await maySendNow()) { if (dedupeKey) boundaryEventIds.delete(dedupeKey); return null; }
      if (dsn && isSignedInRoute()) {
        const sentry = await ensureBrowserSentry();
        if (sentry) {
          const existingId = dedupeKey ? capturedExceptionEventIds.get(dedupeKey) : undefined;
          if (existingId) {
            const res = await resolveEventDelivery(existingId, sentry, dedupeKey);
            return res === "fallback" ? reportFallbackDefect(error) : res;
          }
          const canVerifyDelivery = Boolean(sentry.getClient?.()?.on);
          const eventId = sentry.captureException(error, {
            mechanism: { type: "react.error_boundary", handled: true },
            captureContext: { tags: { operation }, extra: screenFailureEventFacts(error, boundary, options?.componentStack) },
          });
          if (typeof eventId === "string" && eventId.length > 0) {
            if (!canVerifyDelivery) return eventId;
            const res = await resolveEventDelivery(eventId, sentry, dedupeKey);
            if (res !== "fallback") return res;
            const concurrentId = dedupeKey ? capturedExceptionEventIds.get(dedupeKey) : undefined;
            if (concurrentId && concurrentId !== eventId) {
              const cRes = await resolveEventDelivery(concurrentId, sentry, dedupeKey);
              if (cRes !== "fallback") return cRes;
            }
          }
        }
      }
      return reportFallbackDefect(error);
    })();
    if (dedupeKey) boundaryEventIds.set(dedupeKey, pending);
    return pending;
  };

  const reportServiceWorkerError = async (input: { kind?: string; path?: string }): Promise<string | null> => {
    if (!dsn || !isSignedInRoute() || !isOnline() || !await maySendNow()) return null;
    const sentry = await ensureBrowserSentry();
    if (!sentry) return null;
    const norm = rlm.erNormalizeServiceWorkerError(typeof input.kind === "string" ? input.kind : "", typeof input.path === "string" ? input.path : "");
    const script = norm.stripped_path ? redactAppShellLocation(norm.stripped_path) : undefined;
    const eventId = sentry.captureException(Object.assign(new Error(), { name: "ServiceWorkerError", code: norm.code }), {
      mechanism: { type: "service_worker", handled: true },
      captureContext: { tags: { operation: "sw.fetch" }, ...(script ? { extra: { script } } : {}) },
    });
    return typeof eventId === "string" && eventId.length > 0 ? eventId : null;
  };

  return { init, ensureBrowserSentry, reportScreenRenderError, reportServiceWorkerError };
}

const browserErrorReporting = createBrowserErrorReporting();
export const initBrowserErrorReporting = browserErrorReporting.init;
export const reportScreenRenderError = browserErrorReporting.reportScreenRenderError;
export const reportServiceWorkerError = browserErrorReporting.reportServiceWorkerError;
