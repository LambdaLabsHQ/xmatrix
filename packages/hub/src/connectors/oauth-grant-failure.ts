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
const PROVIDER_PATTERN = /^[a-z0-9_-]{1,40}$/u;
const SAFE_SCOPE_HINT = /^(?:openid|email|profile|unrecognized|[a-z0-9._-]{1,64})$/u;
const GOOGLE_AUTH_SCOPE_PREFIX = "https://www.googleapis.com/auth/";
const MAX_UNEXPECTED_SCOPE_HINTS = 4;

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

function safeGoogleScopeHint(scope: string): string {
  if (scope === "openid" || scope === "email" || scope === "profile") return scope;
  if (scope.startsWith(GOOGLE_AUTH_SCOPE_PREFIX)) {
    const suffix = scope.slice(GOOGLE_AUTH_SCOPE_PREFIX.length);
    if (/^[a-z0-9._-]{1,64}$/u.test(suffix)) return suffix;
  }
  return "unrecognized";
}

function boundedCount(value: number): number {
  return Math.max(0, Math.min(50, Math.trunc(value)));
}

export function diagnoseGoogleGrantValidation(input: {
  providerId: string;
  initial: boolean;
  primaryScope: string;
  payload: Record<string, unknown>;
  allowedScopes: readonly string[];
  requiredScopes: readonly string[];
}): GoogleGrantValidationDiagnostic | undefined {
  const { providerId, initial, primaryScope, payload, allowedScopes, requiredScopes } = input;
  const expires = Number(payload.expires_in);
  const expiresIn: typeof EXPIRES_STATES[number] = !Number.isFinite(expires)
    ? "invalid"
    : expires <= 0
      ? "non_positive"
      : expires > 86_400
        ? "too_long"
        : "valid";
  const tokenType: typeof TOKEN_TYPES[number] = typeof payload.token_type !== "string" || !payload.token_type
    ? "missing"
    : payload.token_type.toLowerCase() === "bearer"
      ? "bearer"
      : "other";
  const refreshToken: typeof REFRESH_STATES[number] = typeof payload.refresh_token === "string" && payload.refresh_token
    ? "present"
    : "missing";
  const rawScopes = typeof payload.scope === "string" ? payload.scope.split(/\s+/u).filter(Boolean) : [];
  const checkScopes = initial || payload.scope !== undefined;
  const unexpectedRaw = checkScopes ? rawScopes.filter(value => !allowedScopes.includes(value)) : [];
  const enforceAllRequired = initial || providerId !== "googlesearchconsole";
  const requiredSet = new Set([primaryScope, ...(enforceAllRequired ? requiredScopes : [])]);
  const missingRequired = checkScopes ? [...requiredSet].filter(value => !rawScopes.includes(value)) : [];
  const hasDuplicates = checkScopes && new Set(rawScopes).size !== rawScopes.length;

  const reasons: GoogleGrantValidationReason[] = [];
  if (expiresIn !== "valid") reasons.push("invalid_expires_in");
  if (tokenType !== "bearer") reasons.push("invalid_token_type");
  if (initial && refreshToken !== "present") reasons.push("missing_refresh_token");
  if (checkScopes) {
    if (typeof payload.scope !== "string" || rawScopes.length === 0) reasons.push("missing_scope");
    else if (missingRequired.length > 0) reasons.push("missing_required_scope");
    if (hasDuplicates) reasons.push("duplicate_scope");
    if (unexpectedRaw.length > 0) reasons.push("unexpected_scope");
  }
  if (reasons.length === 0) return undefined;

  const unexpectedScopes = [...new Set(unexpectedRaw.map(safeGoogleScopeHint))].slice(0, MAX_UNEXPECTED_SCOPE_HINTS);
  const granularConsentIncomplete = initial
    && reasons.length === 1
    && reasons[0] === "missing_required_scope"
    && rawScopes.length > 0
    && unexpectedRaw.length === 0
    && !hasDuplicates
    && refreshToken === "present"
    && tokenType === "bearer"
    && expiresIn === "valid";

  return {
    providerId: PROVIDER_PATTERN.test(providerId) ? providerId : "unknown",
    phase: initial ? "initial" : "refresh",
    reasons,
    tokenType,
    expiresIn,
    refreshToken,
    grantedScopeCount: boundedCount(rawScopes.length),
    missingRequiredCount: boundedCount(missingRequired.length),
    unexpectedScopeCount: boundedCount(unexpectedRaw.length),
    unexpectedScopes,
    granularConsentIncomplete,
  };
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

function diagnosticPayload(providerId: string, diagnostic?: GoogleGrantValidationDiagnostic): Record<string, unknown> {
  const safeProvider = PROVIDER_PATTERN.test(providerId) ? providerId : "unknown";
  if (!diagnostic) return { provider: safeProvider };
  return {
    provider: safeProvider,
    phase: diagnostic.phase,
    reasons: diagnostic.reasons,
    tokenType: diagnostic.tokenType,
    expiresIn: diagnostic.expiresIn,
    refreshToken: diagnostic.refreshToken,
    grantedScopes: diagnostic.grantedScopeCount,
    missingRequired: diagnostic.missingRequiredCount,
    unexpectedCount: diagnostic.unexpectedScopeCount,
    ...(diagnostic.unexpectedScopes.length > 0 ? { unexpectedScopes: diagnostic.unexpectedScopes } : {}),
  };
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
  const payload = diagnosticPayload(providerId, diagnostic);
  if (diagnostic?.granularConsentIncomplete) {
    console.warn("Connector OAuth callback incomplete user consent", payload);
    return;
  }
  const reportedError = providerId === "discord"
    ? serverCodeFailure(error, "ConnectorOAuthCallbackError", "Connector OAuth callback failed (discord): installation rejected")
    : error;
  reportError(reportedError, {
    operation: "connector.oauth.callback",
    ids: { connector_oauth_failure: JSON.stringify(payload) },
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

function validBoundedCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 50 ? value : undefined;
}

/** A Sentry event is untrusted; expose only the finite OAuth callback diagnosis this boundary emits. */
export function connectorOAuthFailureMetadata(extra: Record<string, unknown>): string[] {
  const raw = extra.connector_oauth_failure;
  if (typeof raw !== "string" || !raw || raw.length > 2_048) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const data = parsed as Record<string, unknown>;
  const provider = data.provider;
  if (typeof provider !== "string" || !PROVIDER_PATTERN.test(provider)) return [];
  const fields: string[] = [`provider=${provider}`];
  if (data.phase !== undefined || data.reasons !== undefined) {
    if (!PHASES.some(value => value === data.phase) || !Array.isArray(data.reasons) ||
        data.reasons.length === 0 || data.reasons.length > GOOGLE_GRANT_VALIDATION_REASONS.length ||
        !data.reasons.every(reason => GOOGLE_GRANT_VALIDATION_REASONS.some(allowed => allowed === reason))) {
      return [];
    }
    const granted = validBoundedCount(data.grantedScopes);
    const missingRequired = validBoundedCount(data.missingRequired);
    const unexpected = validBoundedCount(data.unexpectedCount);
    if (!TOKEN_TYPES.some(value => value === data.tokenType) ||
        !EXPIRES_STATES.some(value => value === data.expiresIn) ||
        !REFRESH_STATES.some(value => value === data.refreshToken) ||
        granted === undefined || missingRequired === undefined || unexpected === undefined) {
      return [];
    }
    fields.push(
      `phase=${data.phase}`,
      `reasons=${(data.reasons as string[]).join(",")}`,
      `token_type=${data.tokenType}`,
      `expires_in=${data.expiresIn}`,
      `refresh_token=${data.refreshToken}`,
      `granted_scopes=${granted}`,
      `missing_required=${missingRequired}`,
      `unexpected=${unexpected}`,
    );
    if (data.unexpectedScopes !== undefined) {
      if (!Array.isArray(data.unexpectedScopes) || data.unexpectedScopes.length === 0 ||
          data.unexpectedScopes.length > MAX_UNEXPECTED_SCOPE_HINTS ||
          !data.unexpectedScopes.every(hint => typeof hint === "string" && SAFE_SCOPE_HINT.test(hint))) {
        return [];
      }
      fields.push(`unexpected_scopes=${(data.unexpectedScopes as string[]).join(",")}`);
    }
  }
  return [`Connector OAuth callback failure: ${fields.join(" · ")}`];
}
