import {
  buildOAuthDiagnosticPayloadJson,
  connectorOAuthFailureMetadataJson,
  diagnoseGoogleGrantValidationJson,
} from "#mbt/doc_connectors";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { serverCodeFailure } from "../server-code-failure";

export const GOOGLE_GRANT_VALIDATION_REASONS = [
  "invalid_expires_in",
  "invalid_token_type",
  "missing_refresh_token",
  "missing_scope",
  "missing_required_scope",
  "duplicate_scope",
  "unexpected_scope",
] as const;

export type GoogleGrantValidationReason = typeof GOOGLE_GRANT_VALIDATION_REASONS[number];

const TOKEN_TYPES = ["bearer", "other", "missing"] as const;
const EXPIRES_STATES = ["valid", "non_positive", "too_long", "invalid"] as const;
const REFRESH_STATES = ["present", "missing"] as const;
const PHASES = ["initial", "refresh"] as const;

export interface GoogleGrantValidationDiagnostic {
  providerId: string;
  phase: typeof PHASES[number];
  reasons: GoogleGrantValidationReason[];
  tokenType: typeof TOKEN_TYPES[number];
  expiresIn: typeof EXPIRES_STATES[number];
  refreshToken: typeof REFRESH_STATES[number];
  grantedScopeCount: number;
  missingRequiredCount: number;
  unexpectedScopeCount: number;
  unexpectedScopes: string[];
  /**
   * True only on initial consent when Google returned a valid Bearer token,
   * valid expiry, refresh token, non-empty strictly allowed scopes without
   * duplicates, and omitted one or more required scopes — matching a user
   * leaving a required checkbox unchecked on Google's granular consent screen.
   */
  granularConsentIncomplete: boolean;
}

const diagnostics = new WeakMap<object, GoogleGrantValidationDiagnostic>();

export function diagnoseGoogleGrantValidation(input: {
  providerId: string;
  initial: boolean;
  primaryScope: string;
  payload: Record<string, unknown>;
  allowedScopes: readonly string[];
  requiredScopes: readonly string[];
}): GoogleGrantValidationDiagnostic | undefined {
  const result = diagnoseGoogleGrantValidationJson(
    input.providerId,
    input.initial,
    input.primaryScope,
    encodeMbtSentinelJson(input.payload),
    JSON.stringify(input.allowedScopes),
    JSON.stringify(input.requiredScopes),
  );
  if (!result) return undefined;
  return unshieldLoneSurrogatesInValue(JSON.parse(result) as GoogleGrantValidationDiagnostic);
}

export function attachGoogleGrantValidationDiagnostic<T extends object>(
  error: T,
  diagnostic: GoogleGrantValidationDiagnostic,
): T {
  diagnostics.set(error, diagnostic);
  return error;
}

export function googleGrantValidationDiagnostic(error: unknown): GoogleGrantValidationDiagnostic | undefined {
  return error && typeof error === "object" ? diagnostics.get(error) : undefined;
}

/**
 * Classifies and reports a connector OAuth callback failure.
 * Confirmed Google granular partial consent (user unchecked required permissions)
 * is an expected user refusal and logs a warning without raising a Sentry defect.
 * All other failures report the originating exception directly with bounded static
 * diagnostics instead of synthetic `console.error` captures.
 */
export function reportConnectorOAuthCallbackFailure(providerId: string, error: unknown): void {
  const diagnostic = googleGrantValidationDiagnostic(error);
  const payloadJson = buildOAuthDiagnosticPayloadJson(
    providerId,
    diagnostic !== undefined,
    diagnostic ? JSON.stringify(diagnostic) : "",
  );
  const payload = JSON.parse(payloadJson) as Record<string, unknown>;
  if (diagnostic?.granularConsentIncomplete) {
    console.warn("Connector OAuth callback incomplete user consent", payload);
    return;
  }
  const reportedError = providerId === "discord"
    ? serverCodeFailure(error, "ConnectorOAuthCallbackError", "Connector OAuth callback failed (discord): installation rejected")
    : error;
  reportError(reportedError, {
    operation: "connector.oauth.callback",
    ids: { connector_oauth_failure: payloadJson },
    ...(diagnostic
      ? { fingerprint: ["connector-oauth-callback", String(payload.provider), diagnostic.phase, ...diagnostic.reasons] }
      : {}),
  });
  console.warn(
    "Connector OAuth callback failed",
    providerId,
    providerId === "discord" ? "installation rejected" : error instanceof Error ? error.message : "unknown",
    payload,
  );
}

/** A Sentry event is untrusted; expose only the finite OAuth callback diagnosis this boundary emits. */
export function connectorOAuthFailureMetadata(extra: Record<string, unknown>): string[] {
  return JSON.parse(connectorOAuthFailureMetadataJson(encodeMbtSentinelJson(extra))) as string[];
}
