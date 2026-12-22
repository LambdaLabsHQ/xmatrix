import {
  classifyApiError,
  classifyNonApiError,
  formatUserFacingProblem,
  isAbortErrorName,
  isSessionEndedMessage as mbtIsSessionEndedMessage,
} from "#mbt/lib_core";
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

/** Whether the failure is the caller ending its own request: not a failure to show. */
export function isAbort(error: unknown): boolean {
  return isCancelledError(error) || (
    (error instanceof DOMException || error instanceof Error) &&
    isAbortErrorName(error.name)
  );
}

export const SESSION_ENDED_REASON = "Your session has ended. Sign in again.";

/** Whether a rendered user-facing error message indicates the session ended and needs sign-in. */
export function isSessionEndedMessage(message: unknown): boolean {
  return typeof message === "string" && mbtIsSessionEndedMessage(message);
}

function toUserFacingError(raw: {
  readonly message: string;
  readonly retryable: boolean;
  readonly requiresSignIn: boolean;
  readonly reference?: string;
  readonly report?: string;
}): UserFacingError {
  return {
    message: raw.message,
    retryable: raw.retryable,
    ...(raw.requiresSignIn ? { requiresSignIn: true } : {}),
    ...(raw.reference ? { reference: raw.reference } : {}),
    ...(raw.report ? { report: raw.report } : {}),
  };
}

/**
 * `action` names what failed as a sentence, such as "Couldn't load transfer
 * proposals", from the closed set a defect report may carry. `specific` shows
 * a more specific sentence for the same action, such as the app's own name.
 * Returns null for a request its own caller cancelled.
 */
export function describeError(
  error: unknown,
  action: ClientDefectAction,
  specific: string = action,
): UserFacingError | null {
  if (error === null || error === undefined || isAbort(error)) return null;
  if (error instanceof XMatrixApiError) {
    return toUserFacingError(
      classifyApiError(
        error.status,
        error.code,
        error.message,
        Boolean(error.persistent),
        isTransientFailure(error),
        error.reference ?? "",
        specific,
      ),
    );
  }
  if (error instanceof UserFacingProblem) {
    return toUserFacingError(
      formatUserFacingProblem(error.message, specific, error.retryable, error.requiresSignIn),
    );
  }
  const isErrorInstance = error instanceof Error;
  const decision = classifyNonApiError(
    action,
    specific,
    getDesktopBridge()?.client === "ios",
    isErrorInstance,
    isErrorInstance ? error.name : "",
    isErrorInstance ? error.message : "",
    isMessageSendDeadlineError(error),
  );
  if (decision.isDefect) {
    console.error(`[xmatrix] ${action}`, error);
    reportClientDefect(action, error);
  }
  return toUserFacingError(decision.error);
}

/** `describeError` as the one string a component keeps in state; null when nothing should show. */
export function userErrorMessage(error: unknown, action: ClientDefectAction, specific?: string): string | null {
  return describeError(error, action, specific)?.message ?? null;
}
