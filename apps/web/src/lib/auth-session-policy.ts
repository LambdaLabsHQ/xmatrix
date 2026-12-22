import {
  pemAccessTokenNeedsRefresh,
  pemIsTransientAuthStatus,
  pemIsTransientNetworkSessionError,
  pemJwtExpiresAtSeconds,
  pemShouldApplySessionRead,
  pemShouldRefreshAuthSessionState,
} from "#mbt/page_editor_models";

/** How long one session read may take before it counts as unanswered. */
export const SESSION_READ_TIMEOUT_MS = 15_000;

export const AUTH_SESSION_REFRESH_MARGIN_SECONDS = 5 * 60;

export interface RefreshableAuthSession {
  access_token?: string;
  expires_at?: number;
}

export interface RefreshableAuthState {
  session: RefreshableAuthSession | null;
  user: unknown | null;
  loading: boolean;
}

export function isTransientAuthStatus(status: number | undefined): boolean {
  return pemIsTransientAuthStatus(status);
}

export function shouldRefreshAuthSessionState(
  state: RefreshableAuthState,
  nowSeconds = Math.floor(Date.now() / 1000),
  refreshMarginSeconds = AUTH_SESSION_REFRESH_MARGIN_SECONDS
): boolean {
  const token = state.session?.access_token;
  const expiresAt = (token ? jwtExpiresAtSeconds(token) : undefined) ?? state.session?.expires_at;
  return pemShouldRefreshAuthSessionState(
    state.loading,
    Boolean(state.session),
    Boolean(state.user),
    Boolean(token?.trim()),
    Boolean(expiresAt) && Number.isFinite(expiresAt),
    expiresAt ?? 0,
    nowSeconds,
    refreshMarginSeconds,
  );
}

export function jwtExpiresAtSeconds(token: string): number | undefined {
  return pemJwtExpiresAtSeconds(token)?.value;
}

/**
 * Whether an access token JWT is expired or within the proactive refresh margin.
 * Non-JWT tokens without an `exp` claim return false so callers still verify them.
 */
export function accessTokenNeedsRefresh(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  refreshMarginSeconds = AUTH_SESSION_REFRESH_MARGIN_SECONDS,
): boolean {
  return pemAccessTokenNeedsRefresh(token, nowSeconds, refreshMarginSeconds);
}

/**
 * Chromium reports a dead connection as `TypeError: Failed to fetch`.
 * Safari uses `Load failed`. Firefox uses `NetworkError when attempting to
 * fetch resource`. None of those are logout.
 */
export function isTransientNetworkSessionError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return pemIsTransientNetworkSessionError(error.name, error.message);
}

/**
 * A later empty session read is not logout. Wake, missing cookies, and a
 * native-session blip must keep the live in-memory session until a successful
 * authenticated read replaces it or the user signs out.
 */
export function shouldApplySessionRead(input: {
  currentSession: unknown;
  nextSession: unknown;
}): boolean {
  return pemShouldApplySessionRead(Boolean(input.currentSession), Boolean(input.nextSession));
}
