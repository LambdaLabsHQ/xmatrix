import {
  addConsoleInstrumentationHandler,
  captureConsoleIntegration,
  captureEvent,
  captureException,
  createStackParser,
  createTransport,
  dedupeIntegration,
  flush,
  getGlobalScope,
  getClient,
  isError,
  linkedErrorsIntegration,
  rewriteFramesIntegration,
  setCurrentClient,
  type ErrorEvent,
  type EventHint,
  type StackFrame,
} from "@sentry/core";
import { nodeStackLineParser, ServerRuntimeClient } from "@sentry/core/server";
import type { ChannelSwitchTimingReport } from "./startup-timing.js";
import { isDiagnosticId } from "./diagnostic-events.js";
import { isCodeIdentifierList, serverErrorReport } from "./error-report-contract.js";

/** Where a Worker reports errors: the deployment's DSN and release. */
export type ErrorReportingTarget = {
  dsn: string | undefined;
  release: string | undefined;
  component: "hub" | "web";
  /** Errors that belong to the caller, never the server (for example a closed response stream). */
  ignore?: (error: unknown) => boolean;
};

let reporting = false;
const workerStackParser = createStackParser(nodeStackLineParser());
const consoleCaptureBoundaries = new WeakMap<object, Error>();

/**
 * A Worker names its bundled module bare (`index.js`). The release uploads that
 * bundle's source map under `app:///`, so a bare frame is reported there and
 * resolves to `src/`; paths with a scheme or a root are left as they are.
 */
export function bundleFrame(frame: StackFrame): StackFrame {
  const filename = frame.filename;
  if (!filename || filename.startsWith("/") || /^[a-z][a-z0-9+.-]*:/iu.test(filename)) return frame;
  return { ...frame, filename: `app:///${filename}`, abs_path: `app:///${filename}` };
}

const CONSOLE_LINE_LIMIT = 400;

function scalar(value: unknown): string | undefined {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? String(value) : undefined;
}

/**
 * A logged fact that may title a report: a number, true/false, an opaque id or
 * a list of code identifiers (`origin=load,Store.refresh`), never prose.
 */
function fact(value: unknown): string | undefined {
  return typeof value === "number" || typeof value === "boolean" || isDiagnosticId(value) || isCodeIdentifierList(value)
    ? String(value) : undefined;
}

/**
 * One logged line as its report's title. A Worker logs a sentence and an
 * object of facts (`console.error("… rejection", { code, status })`); joined
 * as strings the object reads `[object Object]`, so every failure logged under
 * one sentence looked the same. The object's fields that are numbers,
 * true/false or opaque ids are spelled out instead; text fields and nested
 * values are not reported (error-report-contract.ts).
 */
export function consoleLine(args: readonly unknown[]): string {
  const parts = args.map((arg) => {
    if (!arg || typeof arg !== "object" || Array.isArray(arg)) return scalar(arg) ?? "";
    return Object.entries(arg).map(([key, value]) => {
      const text = Array.isArray(value)
        ? value.map(fact).filter((item) => item !== undefined).join(",") : fact(value);
      return text === undefined || text === "" ? "" : `${key}=${text}`;
    }).filter(Boolean).join(" ");
  });
  return parts.filter(Boolean).join(" ").slice(0, CONSOLE_LINE_LIMIT);
}

/**
 * Platform/RPC errors may have no originating stack. Keep the SDK's synchronous
 * capture boundary in that case, explicitly labeled so it cannot be mistaken
 * for the failed storage/delivery call. beforeSend runs after frame rewriting.
 */
function prepareErrorReport(event: ErrorEvent, hint: EventHint): ErrorEvent {
  const exception = event.exception?.values?.[0];
  const boundary = isError(hint.originalException)
    ? consoleCaptureBoundaries.get(hint.originalException) ?? hint.syntheticException : hint.syntheticException;
  if (exception && !exception.stacktrace?.frames?.length && boundary?.stack) {
    const frames = workerStackParser(boundary.stack, 1).map(bundleFrame);
    if (frames.length) {
      exception.stacktrace = { frames };
      exception.mechanism = {
        type: "generic",
        ...exception.mechanism,
        data: { ...exception.mechanism?.data, stack_origin: "capture_boundary" },
      };
    }
  }
  const args = event.extra?.arguments;
  if (event.logger !== "console" || !Array.isArray(args) || !args.some((arg) => arg && typeof arg === "object")) {
    return event;
  }
  const line = consoleLine(args);
  if (!line) return event;
  if (event.message !== undefined) event.message = line;
  const logged = event.exception?.values;
  if (logged?.length === 1 && logged[0]!.mechanism?.synthetic) logged[0]!.value = line;
  return event;
}

/**
 * Opens error reporting for this Worker isolate; without a DSN nothing is
 * ever sent. A report carries the error's class and scrubbed message, its
 * stack, the component, the release and the operation and ids its reporter
 * named (`serverErrorReport`). Nothing instruments bindings, requests or
 * callers, and only `console.error` lines are reported, as the failures the
 * Worker logged.
 */
export function startErrorReporting({ dsn, release, component, ignore }: ErrorReportingTarget): void {
  if (!dsn || reporting) return;
  const dedupe = dedupeIntegration();
  const client = new ServerRuntimeClient({
    dsn,
    release,
    environment: "production",
    platform: "javascript",
    runtime: { name: "cloudflare" },
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    stackParser: workerStackParser,
    // The report leaves as the contract's allowlisted shape, its text scrubbed.
    beforeSend: (event, hint) => ignore?.(hint.originalException)
      ? null
      : serverErrorReport(prepareErrorReport(event, hint)),
    integrations: [
      {
        ...dedupe,
        // Adjacent equal measurements are separate occurrences. Keep normal
        // SDK deduplication for exceptions and duplicate console captures.
        processEvent(event, hint, client) {
          return event.logger === "channel-switch" ? event : dedupe.processEvent!(event, hint, client);
        },
      },
      linkedErrorsIntegration(),
      rewriteFramesIntegration({ iteratee: bundleFrame }),
      {
        name: "StacklessConsoleBoundary",
        setup(client) {
          // Capture before the SDK's scope wrappers consume the runtime's stack
          // depth budget. Weak keys neither retain errors nor mix concurrent logs.
          addConsoleInstrumentationHandler(({ args, level }) => {
            if (level !== "error" || getClient() !== client) return;
            const error = args.find(isError);
            if (error && !workerStackParser(error.stack ?? "", 1).length) {
              consoleCaptureBoundaries.set(error, new Error("Console capture boundary"));
            }
          });
        },
      },
      captureConsoleIntegration({ levels: ["error"] }),
    ],
    transport: (options) => createTransport(options, async ({ body }) => {
      const response = await fetch(options.url, { method: "POST", body: body as BodyInit });
      return {
        statusCode: response.status,
        headers: {
          "retry-after": response.headers.get("retry-after"),
          "x-sentry-rate-limits": response.headers.get("x-sentry-rate-limits"),
        },
      };
    }),
  });
  getGlobalScope().setTag("component", component);
  setCurrentClient(client);
  client.init();
  reporting = true;
}

/**
 * What a boundary was doing when it failed: the operation (a route template or
 * a task name) and the opaque ids it acted on. Never content, never a person.
 */
export type ErrorReportContext = {
  operation: string;
  ids?: Record<string, string>;
  /** Code-defined grouping for boundaries whose stackless causes otherwise deduplicate. */
  fingerprint?: readonly string[];
};

/**
 * Reports a failure the Worker answers or logs instead of rethrowing, and
 * returns the report's id so the answer can quote it; none when not reporting.
 */
export function reportError(error: unknown, context?: ErrorReportContext): string | undefined {
  if (!reporting) return undefined;
  return captureException(error, context
    ? { tags: { operation: context.operation }, extra: context.ids ?? {},
      ...(context.fingerprint ? { fingerprint: [...context.fingerprint] } : {}) }
    : undefined);
}

/** A completed switch can stall without throwing. Only parsed timing fields
 * leave this boundary, and every cohort shares one low-cardinality issue. */
export function reportChannelSwitchStall(report: ChannelSwitchTimingReport): void {
  if (!reporting || report.visibleMs < 1_000) return;
  captureEvent({
    level: "warning",
    logger: "channel-switch",
    message: "ChannelSwitchStall",
    fingerprint: ["channel-switch-stall"],
    tags: { operation: "channel_switch_timing" },
    extra: {
      device: report.device,
      cache: report.cache,
      visibleMs: report.visibleMs,
      messagesMs: report.messagesMs,
      scale: report.scale,
      appVersion: report.appVersion,
    },
  });
}

/** Updates the active error-reporting client's release tag at runtime (for content-addressed prebuilt Workers). */
export function setErrorReportingRelease(release: string | undefined): void {
  const trimmed = typeof release === "string" ? release.trim() : "";
  if (!reporting || !trimmed) return;
  const client = getClient();
  if (client) client.getOptions().release = trimmed;
}

/** Settles once the reports raised so far are sent; a Worker waits on it after answering. */
export function sendErrorReports(): Promise<unknown> {
  return reporting ? flush(2000) : Promise.resolve();
}
