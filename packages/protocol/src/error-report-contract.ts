import {
  clientErrorReportJson,
  isCodeIdentifierListJson,
  redactAppShellLocation as mbtRedactAppShellLocation,
  scrubDiagnosticText as mbtScrubDiagnosticText,
  serverErrorReportJson,
} from "#mbt/runtime_contracts";
import type { ErrorEvent } from "@sentry/core";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/**
 * Drop Space and Channel ids from an app-shell URL, path, or route-shaped
 * function name so a browser report never names which conversation was open
 * (XMATRIX-WEB-17). `/_next/` chunk URLs are unchanged.
 */
export function redactAppShellLocation(location: string): string {
  return mbtRedactAppShellLocation(location);
}

/** Whether a value lists code identifiers, such as a logged `origin` of function names. */
export const isCodeIdentifierList = (value: unknown): value is string =>
  isCodeIdentifierListJson(encodeMbtSentinelJson(value));

/**
 * A browser error report: the error's class, its code when it has one, and
 * the code locations of its stack. Nothing an error says is sent; a report
 * without an exception (a captured message) is not sent at all.
 */
export function clientErrorReport(event: ErrorEvent, originalException: unknown): ErrorEvent | null {
  const rawCode = originalException && typeof originalException === "object"
    ? (originalException as { code?: unknown }).code
    : undefined;
  const code = typeof rawCode === "string" ? rawCode : undefined;
  const res = clientErrorReportJson(encodeMbtSentinelJson(event), code);
  return res !== undefined ? unshieldLoneSurrogatesInValue(JSON.parse(res) as ErrorEvent) : null;
}

/**
 * Server text as it may leave: quoted values, Postgres key details, emails,
 * URL queries, paths under a home directory and anything shaped like a token
 * or key are replaced, and the text is bounded.
 * @testonly
 */
export function scrubDiagnosticText(text: string): string {
  return mbtScrubDiagnosticText(text);
}

/**
 * A Hub or Web Worker error report: the allowlisted shape, with the
 * server's own message and exception text scrubbed (`scrubDiagnosticText`).
 */
export function serverErrorReport(event: ErrorEvent): ErrorEvent {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(serverErrorReportJson(encodeMbtSentinelJson(event))) as ErrorEvent,
  );
}
