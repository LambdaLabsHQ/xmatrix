import { isDiagnosticId, redactAppShellLocation } from "@xmatrix/protocol";

export { redactAppShellLocation };

/**
 * A deploy replaced the scripts this page was built against; only a reload fetches the new ones.
 * Besides a failed chunk fetch, webpack's own runtime can find a module id the loaded chunks no
 * longer define, and then fails calling it.
 */
export function isStaleBuild(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "ChunkLoadError" ||
    /Loading (?:CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/iu.test(error.message) ||
    (error instanceof TypeError && /reading 'call'/u.test(error.message) && /\/chunks\/webpack-/u.test(error.stack ?? ""));
}

/** Browser notices that are not page failures: ResizeObserver dropped a layout pass and will run it next frame. */
export function isBrowserNotice(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /^ResizeObserver loop (?:limit exceeded|completed with undelivered notifications)/u.test(message);
}

/**
 * Whether a report is a browser notice. The browser raises ResizeObserver's
 * notice as an error event without an Error, so Sentry's global handler
 * passes `null` as the original exception and builds the report from the
 * message alone (XMATRIX-WEB-7). Read the report's own exception too.
 */
export function isBrowserNoticeReport(originalException: unknown,
  event: { exception?: { values?: readonly { value?: string }[] } }): boolean {
  return isBrowserNotice(originalException) || isBrowserNotice(event.exception?.values?.[0]?.value);
}

/** Only signed-in app routes may initialize browser Sentry. */
export function isSignedInAppRoute(pathname?: string): boolean {
  const path = pathname ?? (typeof window === "undefined" ? "" : window.location.pathname);
  return path === "/app" || path.startsWith("/app/");
}

/**
 * Whether a script location is the soft-nav app shell route (not a real JS
 * chunk). Sentry often synthesizes a single frame from the document URL when
 * the thrown Error has no stack (XMATRIX-WEB-17).
 */
export function isAppShellRouteLocation(location: string): boolean {
  const path = location.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]+/iu, "");
  return /^\/app(?:\/|$)/u.test(path) && !/\.m?js$/iu.test(path);
}

/**
 * Where an error fired before reporting had loaded. The browser puts the
 * script on the event, not on a SyntaxError's stack (XMATRIX-WEB-10, XMATRIX-WEB-11).
 * A query or fragment can carry a one-time code, so neither is kept. App-shell
 * Space/Channel segments are redacted (XMATRIX-WEB-17).
 */
export function earlyScriptLocation(source: { filename?: string; lineno?: number; colno?: number }): {
  script?: string;
  line?: number;
  column?: number;
} {
  const raw = typeof source.filename === "string" ? source.filename.replace(/[?#].*$/u, "").slice(0, 300) : "";
  const line = Number.isInteger(source.lineno) && (source.lineno ?? 0) > 0 ? source.lineno : undefined;
  const column = Number.isInteger(source.colno) && (source.colno ?? 0) > 0 ? source.colno : undefined;
  return {
    ...(raw ? { script: redactAppShellLocation(raw) } : {}),
    ...(line !== undefined ? { line } : {}),
    ...(column !== undefined ? { column } : {}),
  };
}

const RESOURCE_TAG = /^[A-Za-z][A-Za-z0-9]{0,15}$/u;
const ERROR_NAME = /^[A-Za-z_$][\w$.]{0,79}$/u;

/**
 * Bounded facts from a browser `error` event for Sentry extras (no message
 * text). Used for early holds and for GlobalHandlers captures after reporting
 * has loaded (XMATRIX-WEB-17): script/line/column, whether an Error object was
 * present, empty message, message length, error class name, resource tagName,
 * and whether the location is an app-shell route frame.
 */
export function onErrorEventFacts(
  event: { filename?: string; lineno?: number; colno?: number; error?: unknown; message?: string; target?: EventTarget | null },
  originalException: unknown = event.error,
): Record<string, string | number | boolean> {
  const where = earlyScriptLocation(event);
  const error = originalException !== undefined ? originalException : event.error;
  const hasError = error instanceof Error;
  const message = hasError ? error.message : typeof error === "string" ? error : typeof event.message === "string" ? event.message : "";
  const facts: Record<string, string | number | boolean> = {
    ...where,
    hasError,
    emptyMessage: message.length === 0,
    messageLen: Math.min(message.length, 500),
  };
  if (hasError && ERROR_NAME.test(error.name)) facts.errorName = error.name;
  else if (typeof error === "string") facts.errorName = "string";
  else if (error == null) facts.errorName = "null";
  if (where.script && isAppShellRouteLocation(where.script)) facts.routeFrame = true;
  const target = event.target;
  if (target && typeof target === "object" && "tagName" in target) {
    const tag = String((target as { tagName?: unknown }).tagName ?? "");
    if (RESOURCE_TAG.test(tag)) facts.resourceTag = tag.toUpperCase();
  }
  return facts;
}

/** Count V8 (`at …`) and Gecko/WebKit (`fn@url:line:col`) stack frames without keeping any frame text. */
function stackFrameCount(error: Error): number {
  const stack = error.stack ?? "";
  let count = 0;
  for (const line of stack.split("\n")) {
    if (/^\s*at\s/u.test(line) || /@\S+:\d+/u.test(line)) count += 1;
  }
  return Math.min(count, 50);
}

/** First script URL from an Error stack without message text or query/fragment. */
function firstStackScriptLocation(error: Error): { script?: string; routeFrame?: true } {
  for (const line of (error.stack ?? "").split("\n")) {
    const match = /^\s*at\s/u.test(line)
      ? line.match(/\(([^)\s]+?)(?::\d+){1,2}\)|(?:at\s+)(\S+\.m?js(?:\?[^:\s]*)?)/u)
      : line.match(/@([^@\s]+?)(?::\d+){1,2}\s*$/u);
    const candidate = match?.[1] ?? match?.[2];
    if (!candidate) continue;
    const where = earlyScriptLocation({ filename: candidate });
    if (where.script) {
      return {
        script: where.script,
        ...(isAppShellRouteLocation(where.script) ? { routeFrame: true as const } : {}),
      };
    }
  }
  return {};
}

function attachErrorStackFacts(facts: Record<string, string | number | boolean>, error: unknown): void {
  if (error instanceof Error) {
    const frames = stackFrameCount(error);
    facts.stackFrames = frames;
    facts.emptyStack = frames === 0;
    const cause = error.cause;
    if (cause instanceof Error && ERROR_NAME.test(cause.name)) facts.causeName = cause.name;
    else if (cause == null) facts.hasCause = false;
    else facts.hasCause = true;
    const first = firstStackScriptLocation(error);
    if (first.script) facts.script = first.script;
    if (first.routeFrame) facts.routeFrame = true;
  } else {
    facts.emptyStack = true;
    facts.stackFrames = 0;
  }
}

/**
 * Bounded facts for an unhandledrejection (XMATRIX-WEB-19). GlobalHandlers
 * often report TimeoutError/AbortError with no frames and no script URL; these
 * extras say whether the reason was a DOMException, how many stack frames it
 * carried, and the cause class — still never the message text.
 */
export function rejectionEventFacts(reason: unknown): Record<string, string | number | boolean> {
  const facts = onErrorEventFacts({ error: reason }, reason);
  facts.rejection = true;
  const isDom = typeof DOMException !== "undefined" && reason instanceof DOMException;
  facts.domException = isDom;
  attachErrorStackFacts(facts, reason);
  return facts;
}

/**
 * Bounded facts for a React / Next.js error boundary crash (`error.tsx` /
 * `global-error.tsx`). Carries only boundary kind, digest presence/id, error
 * class, stack shape and redacted script location — never the error message.
 */
export function screenFailureEventFacts(
  error: Error & { digest?: string },
  boundary: "route" | "global",
): Record<string, string | number | boolean> {
  const facts = onErrorEventFacts({ error }, error);
  facts.boundary = boundary;
  facts.hasDigest = typeof error.digest === "string" && error.digest.length > 0;
  if (typeof error.digest === "string" && isDiagnosticId(error.digest)) {
    facts.digest = error.digest;
  }
  attachErrorStackFacts(facts, error);
  return facts;
}

/** The visitor went away while the Web was still streaming the page: nothing on our side failed. */
export function isClientDisconnect(error: unknown): boolean {
  return error instanceof Error && error.message === "failed to pipe response" &&
    error.cause instanceof Error && error.cause.message === "Network connection lost.";
}
