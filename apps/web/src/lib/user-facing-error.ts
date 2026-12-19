import { isCancelledError } from "@tanstack/react-query";
import type { ClientDefectAction } from "@xmatrix/protocol";

import { reportClientDefect } from "./client-defect-report";
import { getDesktopBridge } from "./desktop/bridge";
import { XMatrixApiError, isTransientFailure } from "./query/api-client";
import { isMessageSendDeadlineError } from "./relay-v2/message-send-deadline";

/**
 * The one translation from a failure to what a person reads
 * (docs/architecture/client-resilience.md, "Showing a failure"). Raw exception
 * text never reaches the screen: a browser or JavaScript error is a defect and
 * shows a generic sentence, a generic Hub rejection shows its category in plain
 * words, and a specific Hub rejection or a recognized native precondition
 * keeps its domain owner's reason.
 */
export interface UserFacingError {
  /** The action that failed, then why and what to do: whole sentences. */
  message: string;
  /** Whether trying the same thing again can succeed. */
  retryable: boolean;
  /** Whether the person needs to sign in again before trying again. */
  requiresSignIn?: boolean;
  /** The Hub's error code, for a person reporting the problem. */
  reference?: string;
  /** The Hub's report of this failure, which finds its log. */
  report?: string;
}

/**
 * A sentence written for a person by client code: a precondition the person can
 * fix ("Sign in before inviting members") or an outcome the client checked.
 * Any other Error is a defect, and its text stays in the console.
 */
export class UserFacingProblem extends Error {
  constructor(
    message: string,
    readonly retryable = false,
    readonly requiresSignIn = false,
  ) {
    super(message);
    this.name = "UserFacingProblem";
  }
}

/**
 * Codes the Hub uses for many unrelated rules; their messages are written for
 * developers, so the status category speaks instead. A body without a code
 * (a permission refusal, a route's own answer) keeps its sentence.
 */
const GENERIC_CODES = new Set([
  "forbidden", "not_authenticated", "conflict", "version_conflict",
  "idempotency_conflict", "idempotency_mismatch", "not_found", "internal_error",
]);

/** How Electron's `ipcRenderer.invoke` reports an error the desktop main process threw. */
const DESKTOP_IPC_ERROR = /^Error invoking remote method '[^']+': (?:[A-Za-z]*Error: )?(.+)$/su;

const OFFLINE = "Check your connection and try again.";
const BUSY = "xMatrix is busy right now. Try again in a moment.";
const STILL_OFFLINE = "xMatrix still can't be reached after several tries. Check your connection.";
const STILL_UNAVAILABLE = "xMatrix is still unavailable after several tries. Try again later, and report it if it keeps happening.";
const DEFECT = "Something went wrong on our side. Try again, and report it if it keeps happening.";
const CLIENT_DEFECT = "Something went wrong. Try again, and report it if it keeps happening.";

// Existing iOS shells send their own purchase preconditions as plain strings.
// Recognize only these fixed refusals, at their purchase action and iOS boundary;
// arbitrary native errors still reach the defect report below.
const IOS_PURCHASE_BINDING_REFUSALS = new Set([
  "Your App Store subscription is bound to another Space. Rebinding is not supported.",
  "This App Store purchase history belongs to another Space. Restore it there; rebinding is not supported.",
]);

/** Whether the failure is the caller ending its own request: not a failure to show. */
export function isAbort(error: unknown): boolean {
  return isCancelledError(error) || (
    (error instanceof DOMException || error instanceof Error) &&
    (error.name === "AbortError" || error.name === "CancelledError")
  );
}

function sentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const capital = trimmed[0].toUpperCase() + trimmed.slice(1);
  return /[.!?。！？]$/u.test(capital) ? capital : `${capital}.`;
}

export const SESSION_ENDED_REASON = "Your session has ended. Sign in again.";

/** Whether a rendered user-facing error message indicates the session ended and needs sign-in. */
export function isSessionEndedMessage(message: unknown): boolean {
  return typeof message === "string" && message.includes(SESSION_ENDED_REASON);
}

function apiReason(error: XMatrixApiError): { reason: string; retryable: boolean; requiresSignIn?: boolean } {
  if (error.persistent && isTransientFailure(error)) {
    return { reason: error.status === 0 ? STILL_OFFLINE : STILL_UNAVAILABLE, retryable: true };
  }
  if (error.status === 0) return { reason: OFFLINE, retryable: true };
  if (error.status === 504) return { reason: "xMatrix took too long to answer. Try again.", retryable: true };
  if (isTransientFailure(error)) return { reason: BUSY, retryable: true };
  if (error.status >= 500) return { reason: DEFECT, retryable: true };
  if (error.status === 401) return { reason: SESSION_ENDED_REASON, retryable: false, requiresSignIn: true };
  if (!GENERIC_CODES.has(error.code) && readable(error)) return { reason: sentence(error.message), retryable: error.status === 409 };
  if (error.status === 403) return { reason: "You don't have permission to do this.", retryable: false };
  if (error.status === 404) return { reason: "It may have been deleted, or you no longer have access.", retryable: false };
  if (error.status === 409) return { reason: "It changed in the meantime. Refresh and try again.", retryable: true };
  if (error.status === 413) return { reason: "It is too large.", retryable: false };
  return { reason: readable(error) ? sentence(error.message) : DEFECT, retryable: false };
}

/** A Hub message that is a sentence, not a bare code or the transport's own placeholder. */
function readable(error: XMatrixApiError): boolean {
  const message = error.message.trim();
  return Boolean(message) && message !== error.code && !/^[a-z0-9_.-]+$/u.test(message) &&
    !/^Request failed \(\d+\)$/u.test(message);
}

/**
 * `action` names what failed as a sentence, such as "Couldn't load transfer
 * proposals", from the closed set a defect report may carry. `specific` shows
 * a more specific sentence for the same action, such as the app's own name.
 * Returns null for a request its own caller cancelled.
 */
export function describeError(error: unknown, action: ClientDefectAction,
  specific: string = action): UserFacingError | null {
  if (error === null || error === undefined || isAbort(error)) return null;
  const headline = sentence(specific);
  if (error instanceof XMatrixApiError) {
    const { reason, retryable, requiresSignIn } = apiReason(error);
    const reference = error.code !== "request_failed" ? error.code : error.status ? `HTTP ${error.status}` : undefined;
    return {
      message: `${headline} ${reason}`,
      retryable,
      ...(requiresSignIn ? { requiresSignIn: true } : {}),
      ...(reference ? { reference } : {}),
      ...(error.reference ? { report: error.reference } : {}),
    };
  }
  if (error instanceof UserFacingProblem) {
    const body = sentence(error.message);
    const message = body.startsWith(headline) ? body : `${headline} ${body}`;
    return {
      message,
      retryable: error.retryable,
      ...(error.requiresSignIn ? { requiresSignIn: true } : {}),
    };
  }
  if (action === "Couldn't complete the purchase" && getDesktopBridge()?.client === "ios" &&
      error instanceof Error && IOS_PURCHASE_BINDING_REFUSALS.has(error.message)) {
    return { message: `${headline} Your App Store subscription belongs to another Space. Open the original Space to manage or restore it. Purchases cannot be moved between Spaces.`, retryable: false };
  }
  if (error instanceof Error && error.name === "TimeoutError") {
    return { message: `${headline} xMatrix took too long to answer. Try again.`, retryable: true };
  }
  // The desktop app's main process words its refusals for people; Electron wraps them.
  const desktop = error instanceof Error ? DESKTOP_IPC_ERROR.exec(error.message) : null;
  if (desktop?.[1]) return { message: `${headline} ${sentence(desktop[1])}`, retryable: true };
  // A message send that passed its deadline is an outcome, not a defect: the
  // append may well have committed, and retrying reuses one clientMessageId so
  // it cannot post twice. Reporting it as a browser defect (XMATRIX-WEB-1S)
  // asserts more than the client knows.
  if (isMessageSendDeadlineError(error)) {
    return {
      message: "Couldn't confirm the message was sent. It may or may not have been written; sending it again is safe.",
      retryable: true,
    };
  }
  console.error(`[xmatrix] ${action}`, error);
  reportClientDefect(action, error);
  return { message: `${headline} ${CLIENT_DEFECT}`, retryable: true };
}

/** `describeError` as the one string a component keeps in state; null when nothing should show. */
export function userErrorMessage(error: unknown, action: ClientDefectAction, specific?: string): string | null {
  return describeError(error, action, specific)?.message ?? null;
}
