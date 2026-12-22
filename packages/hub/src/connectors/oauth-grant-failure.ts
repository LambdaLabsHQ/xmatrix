import {
  buildOAuthDiagnosticPayloadJson,
  connectorOAuthFailureMetadataJson,
  diagnoseGoogleGrantValidationJson,
} from "#mbt/doc_connectors";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { serverCodeFailure } from "../server-code-failure";

export const GOOGLE_GRANT_VALIDATION_REASONS = [
  "invalid_expires_in", "invalid_token_type", "missing_refresh_token",
  "missing_scope", "missing_required_scope", "duplicate_scope", "unexpected_scope",
] as const;

export type GoogleGrantValidationReason = typeof GOOGLE_GRANT_VALIDATION_REASONS[number];

export interface GoogleGrantValidationDiagnostic {
  providerId: string;
  phase: "initial" | "refresh";
  reasons: GoogleGrantValidationReason[];
  tokenType: "bearer" | "other" | "missing";
  expiresIn: "valid" | "non_positive" | "too_long" | "invalid";
  refreshToken: "present" | "missing";
  grantedScopeCount: number;
  missingRequiredCount: number;
  unexpectedScopeCount: number;
  unexpectedScopes: string[];
  granularConsentIncomplete: boolean;
}

const diagnostics = new WeakMap<object, GoogleGrantValidationDiagnostic>();

export function diagnoseGoogleGrantValidation(input: {
  providerId: string; initial: boolean; primaryScope: string; payload: Record<string, unknown>;
  allowedScopes: readonly string[]; requiredScopes: readonly string[];
}): GoogleGrantValidationDiagnostic | undefined {
  const result = diagnoseGoogleGrantValidationJson(
    input.providerId, input.initial, input.primaryScope,
    encodeMbtSentinelJson(input.payload), JSON.stringify(input.allowedScopes), JSON.stringify(input.requiredScopes),
  );
  return result ? unshieldLoneSurrogatesInValue(JSON.parse(result) as GoogleGrantValidationDiagnostic) : undefined;
}

export function attachGoogleGrantValidationDiagnostic<T extends object>(error: T, diagnostic: GoogleGrantValidationDiagnostic): T {
  diagnostics.set(error, diagnostic);
  return error;
}

export const googleGrantValidationDiagnostic = (error: unknown): GoogleGrantValidationDiagnostic | undefined =>
  error && typeof error === "object" ? diagnostics.get(error) : undefined;

export function reportConnectorOAuthCallbackFailure(providerId: string, error: unknown): void {
  const diagnostic = googleGrantValidationDiagnostic(error);
  const payloadJson = buildOAuthDiagnosticPayloadJson(providerId, diagnostic !== undefined, diagnostic ? JSON.stringify(diagnostic) : "");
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
    ...(diagnostic ? { fingerprint: ["connector-oauth-callback", String(payload.provider), diagnostic.phase, ...diagnostic.reasons] } : {}),
  });
  console.warn(
    "Connector OAuth callback failed", providerId,
    providerId === "discord" ? "installation rejected" : error instanceof Error ? error.message : "unknown", payload,
  );
}

export const connectorOAuthFailureMetadata = (extra: Record<string, unknown>): string[] =>
  JSON.parse(connectorOAuthFailureMetadataJson(encodeMbtSentinelJson(extra))) as string[];
