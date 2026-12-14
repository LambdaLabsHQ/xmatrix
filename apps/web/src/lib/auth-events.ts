import { decodeUnverifiedJwtClaims } from "./jwt-claims";

/**
 * Dispatched when the Hub refuses the session token, from a socket (4401) or
 * an HTTP 401 to a request that carried it; the auth provider renews it.
 */
export const AUTH_TOKEN_REJECTED_EVENT = "xmatrix:auth-token-rejected";

/** A 401 to a request that sent the bearer token: the token, not the request, is stale. */
export function noteRejectedToken(status: number, sentToken: boolean): void {
  if (status !== 401 || !sentToken || typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_TOKEN_REJECTED_EVENT));
}

/**
 * Live session token bridge registered by `AuthProvider` for this window.
 * Lets the shared Hub transport upgrade stale JWT closures in 0 ms and
 * coalesce concurrent expiry/401 renewals into one single-flight refresh.
 */
export interface LiveSessionTokenBridge {
  getToken: () => string | null;
  renewToken: (rejectedToken: string, options: { forceRefresh: boolean }) => Promise<string | null>;
}

const liveBridges = new WeakMap<object, LiveSessionTokenBridge>();

export function registerLiveSessionTokenBridge(bridge: LiveSessionTokenBridge): () => void {
  if (typeof window === "undefined") return () => {};
  const win = window;
  liveBridges.set(win, bridge);
  return () => {
    if (liveBridges.get(win) === bridge) liveBridges.delete(win);
  };
}

function jwtSubjectAndExp(token: string | null | undefined): { sub: string; exp: number } | null {
  const trimmed = token?.trim();
  if (!trimmed) return null;
  const claims = decodeUnverifiedJwtClaims(trimmed);
  const sub = typeof claims?.sub === "string" ? claims.sub.trim() : "";
  const exp = typeof claims?.exp === "number" && Number.isFinite(claims.exp) ? claims.exp : undefined;
  if (!sub || exp === undefined) return null;
  return { sub, exp };
}

/**
 * Returns `candidateToken` only when it is a distinct, unexpired JWT naming the
 * exact same `sub` as `callerToken`, and never older than `callerToken`.
 * Account isolation holds unconditionally: an explicit token for one user is
 * never switched to another user, and opaque/mock tokens stay untouched.
 */
export function sameSubjectReplacementJwt(
  callerToken: string,
  candidateToken: string | null | undefined,
  options: { requireStrictlyLaterExp?: boolean; nowSeconds?: number } = {},
): string | null {
  const candidate = candidateToken?.trim();
  if (!candidate || candidate === callerToken.trim()) return null;
  const callerClaims = jwtSubjectAndExp(callerToken);
  const candidateClaims = jwtSubjectAndExp(candidate);
  if (!callerClaims || !candidateClaims || callerClaims.sub !== candidateClaims.sub) return null;
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (candidateClaims.exp - nowSeconds < 1) return null;
  if (options.requireStrictlyLaterExp !== false) {
    if (candidateClaims.exp <= callerClaims.exp) return null;
  } else if (candidateClaims.exp < callerClaims.exp) {
    return null;
  }
  return candidate;
}

/** Upgrades a stale JWT closure to `AuthProvider`'s fresher same-subject JWT when available. */
export function resolveLiveSessionToken(callerToken: string, nowSeconds?: number): string {
  if (typeof window === "undefined") return callerToken;
  const bridge = liveBridges.get(window);
  if (!bridge) return callerToken;
  return sameSubjectReplacementJwt(callerToken, bridge.getToken(), {
    requireStrictlyLaterExp: true,
    nowSeconds,
  }) ?? callerToken;
}

function awaitWithSignal<T>(promise: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => { signal.removeEventListener("abort", onAbort); resolve(value); },
      (error) => { signal.removeEventListener("abort", onAbort); reject(error); },
    );
  });
}

/**
 * Asks `AuthProvider` for a single-flight replacement JWT without cancelling
 * the shared renewal if one caller's AbortSignal fires.
 */
export async function renewLiveSessionToken(
  rejectedToken: string,
  options: { forceRefresh: boolean; nowSeconds?: number },
  signal?: AbortSignal | null,
): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const bridge = liveBridges.get(window);
  if (!bridge) return null;
  const checkOpts = {
    requireStrictlyLaterExp: !options.forceRefresh,
    nowSeconds: options.nowSeconds,
  };
  const alreadyFresh = sameSubjectReplacementJwt(rejectedToken, bridge.getToken(), checkOpts);
  if (alreadyFresh) return alreadyFresh;
  const renewed = await awaitWithSignal(
    bridge.renewToken(rejectedToken, { forceRefresh: options.forceRefresh }).catch(() => null),
    signal,
  );
  return sameSubjectReplacementJwt(rejectedToken, renewed, checkOpts);
}

/**
 * Single-flight session token renewer owned by `AuthProvider`.
 *
 * - Same-subject fresher tokens already in memory return immediately (0 network).
 * - Expired tokens first check the non-forced session path (letting Cloudflare Edge
 *   `tryServeFastNativeSession` answer in <1 ms when another tab already refreshed the
 *   HttpOnly cookie) and only escalate to `forceRefresh: true` if still stale.
 * - Cooldown applies only after a completed forced refresh, never after a transient error.
 */
export function createSessionTokenRenewer(deps: {
  getCurrentToken: () => string | null;
  loadSession: (options: { forceRefresh: boolean }) => Promise<string | null>;
  isTransientError: (error: unknown) => boolean;
  now?: () => number;
  forceRefreshCooldownMs?: number;
}): (rejectedToken: string, options: { forceRefresh: boolean }) => Promise<string | null> {
  const now = deps.now ?? (() => Date.now());
  const cooldownMs = deps.forceRefreshCooldownMs ?? 10_000;
  let inFlight: { forceRefresh: boolean; promise: Promise<string | null> } | null = null;
  let lastForceRefreshSuccessAt = -Infinity;

  const runLoad = (forceRefresh: boolean): Promise<string | null> =>
    deps.loadSession({ forceRefresh }).then(
      (token) => {
        if (forceRefresh) lastForceRefreshSuccessAt = now();
        return token;
      },
      (error) => {
        if (!deps.isTransientError(error) && forceRefresh) {
          lastForceRefreshSuccessAt = now();
        }
        return null;
      },
    );

  return async function renewToken(rejectedToken, options): Promise<string | null> {
    const matches = (candidate: string | null | undefined, requireStrictlyLaterExp: boolean): string | null => {
      const nowSeconds = Math.floor(now() / 1000);
      if (!rejectedToken.trim()) return candidate?.trim() || null;
      return sameSubjectReplacementJwt(rejectedToken, candidate, { requireStrictlyLaterExp, nowSeconds });
    };

    const existing = matches(deps.getCurrentToken(), !options.forceRefresh);
    if (existing) return existing;

    // Concurrent callers share one complete renewal pipeline (including non-forced -> forced
    // escalation), so every waiter sees the final outcome and transient errors never cascade.
    if (inFlight) {
      const shared = inFlight;
      const token = await shared.promise;
      const fromShared = matches(token ?? deps.getCurrentToken(), !options.forceRefresh);
      if (fromShared) return fromShared;
      if (!options.forceRefresh || shared.forceRefresh) return null;
      if (inFlight) {
        const joined = await inFlight.promise;
        return matches(joined ?? deps.getCurrentToken(), false);
      }
    }

    const attempt = { forceRefresh: options.forceRefresh, promise: null as unknown as Promise<string | null> };
    attempt.promise = (async () => {
      if (!options.forceRefresh) {
        const nonForced = await runLoad(false);
        const upgraded = matches(nonForced ?? deps.getCurrentToken(), true);
        if (upgraded) return upgraded;
      }
      if (now() - lastForceRefreshSuccessAt < cooldownMs) {
        return matches(deps.getCurrentToken(), false);
      }
      attempt.forceRefresh = true;
      const forced = await runLoad(true);
      return forced ?? deps.getCurrentToken();
    })().finally(() => {
      if (inFlight === attempt) inFlight = null;
    });
    inFlight = attempt;

    const result = await attempt.promise;
    return matches(result ?? deps.getCurrentToken(), !options.forceRefresh);
  };
}
