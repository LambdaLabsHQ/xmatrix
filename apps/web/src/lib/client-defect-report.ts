import { diagnosticStackFrame, isDiagnosticCode, type ClientDefectAction } from "@xmatrix/protocol";

import { diagnosticsMaySendNow } from "./diagnostics-preference";
import { xmatrixRawResponse } from "./query/api-client";

/** The web Worker route that forwards a browser defect to error reporting. */
export const CLIENT_DEFECT_ROUTE = "/api/client-defects";

/** One page reports at most this many distinct defects; the rest are the same bug again. */
const PAGE_BUDGET = 10;
const reported = new Set<string>();

/**
 * Sends a browser defect — a failure `describeError` could only call
 * "something went wrong" — with what the person was doing, so it is found
 * without a screenshot. Never content: the error is its class, its code when
 * it has one and its stack's code locations; what it said, a URL or a body
 * never leave (protocol diagnostic-events).
 */
export function reportClientDefect(action: ClientDefectAction, error: unknown): void {
  void reportClientDefectWithReference(action, error);
}

/**
 * Same contract as `reportClientDefect`, resolving to the error-reporting
 * reference id the Worker issued when the report was accepted, or null when
 * diagnostics are off, deduplicated, budgeted, or not reporting.
 */
export async function reportClientDefectWithReference(
  action: ClientDefectAction,
  error: unknown,
): Promise<string | null> {
  if (typeof window === "undefined" || reported.size >= PAGE_BUDGET) return null;
  const name = error instanceof Error ? error.name : typeof error;
  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : undefined;
  const stack = error instanceof Error ? browserDefectStack(error) : "";
  const key = `${action}\n${name}\n${String(code)}\n${stack}`;
  if (reported.has(key)) return null;
  reported.add(key);
  const body = JSON.stringify({ action, name, ...(isDiagnosticCode(code) ? { code } : {}), stack });
  try {
    const send = await diagnosticsMaySendNow();
    if (!send) {
      reported.delete(key);
      return null;
    }
    const response = await xmatrixRawResponse(CLIENT_DEFECT_ROUTE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    });
    if (!response.ok) return null;
    const payload = (await response.json().catch(() => null)) as { reference?: unknown } | null;
    return typeof payload?.reference === "string" && payload.reference.length > 0 ? payload.reference : null;
  } catch {
    return null;
  }
}

/** Matches Chrome/Edge/V8 (`at fn (url:line:col)` or `at url:line:col`) frames without importing Sentry into the root bundle. */
const CHROME_FRAME = /^\s*at\s+(?:(?:async\s+)?(?<fn>[^\s(][^()]*?)\s+\((?<file1>.+?):(?<line1>\d+):(?<col1>\d+)\)|(?<file2>[^\s()]+):(?<line2>\d+):(?<col2>\d+))\s*$/u;
/** Matches Safari/WebKit and Firefox/Gecko (`fn@url:line:col` or `@url:line:col`) frames. */
const GECKO_FRAME = /^\s*(?<fn>[^@\s]*?)@(?<file>.+?):(?<line>\d+)(?::(?<col>\d+))?\s*$/u;

type ParsedFrame = { function?: string; filename: string; lineno: number; colno?: number };

function parseBrowserStackFrames(stack: string): ParsedFrame[] {
  const frames: ParsedFrame[] = [];
  for (const rawLine of stack.split("\n")) {
    const chrome = CHROME_FRAME.exec(rawLine);
    if (chrome?.groups) {
      const filename = chrome.groups.file1 ?? chrome.groups.file2;
      const lineno = Number(chrome.groups.line1 ?? chrome.groups.line2);
      const colno = Number(chrome.groups.col1 ?? chrome.groups.col2);
      if (filename && Number.isFinite(lineno)) {
        frames.push({
          ...(chrome.groups.fn ? { function: chrome.groups.fn.trim() } : {}),
          filename,
          lineno,
          ...(Number.isFinite(colno) ? { colno } : {}),
        });
      }
      continue;
    }
    const gecko = GECKO_FRAME.exec(rawLine);
    if (gecko?.groups) {
      const filename = gecko.groups.file;
      const lineno = Number(gecko.groups.line);
      const colno = gecko.groups.col ? Number(gecko.groups.col) : undefined;
      if (filename && Number.isFinite(lineno)) {
        frames.push({
          ...(gecko.groups.fn ? { function: gecko.groups.fn } : {}),
          filename,
          lineno,
          ...(colno !== undefined && Number.isFinite(colno) ? { colno } : {}),
        });
      }
    }
  }
  return frames;
}

/** Normalize browser frames for the Worker reporter's Node stack parser. */
function browserDefectStack(error: Error): string {
  const stack = error.stack ?? "";
  const frames = parseBrowserStackFrames(stack);
  if (frames.length) {
    return frames.slice(0, 15).map(diagnosticStackFrame).join("\n");
  }
  // An unparsed stack's lines may quote the message: none leave.
  return "";
}
