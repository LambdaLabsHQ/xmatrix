import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { reportError } from "@xmatrix/protocol/error-reporting";

const COOKIE_RESULTS = ["missing", "invalid", "different", "matching", "unavailable"] as const;
type CookieResult = typeof COOKIE_RESULTS[number];

export function logBetterAuthConsole(level: string, message: string, ...args: unknown[]): void {
  if (level === "error") console.error(message, ...args);
  else if (level === "warn") console.warn(message, ...args);
  else console.log(message, ...args);
}

/** One instance per HTTP request; never retain state, cookie values or caller identities. */
export function oauthStateDiagnostic(): { plugin: BetterAuthPlugin; logger: NonNullable<BetterAuthOptions["logger"]> } {
  let evidence: Record<string, string> | undefined;
  return {
    plugin: {
      id: "xmatrix-oauth-state-diagnostic",
      hooks: { before: [{
        matcher: ctx => ctx.path === "/callback/:id" &&
          (ctx.params?.id === "google" || ctx.params?.id === "github"),
        handler: createAuthMiddleware(async ctx => {
          const body = ctx.body && typeof ctx.body === "object" ? ctx.body as Record<string, unknown> : undefined;
          const state = ctx.query?.state || body?.state;
          const code = ctx.query?.code || body?.code;
          const providerError = ctx.query?.error || body?.error;
          let cookie: CookieResult = "unavailable";
          try {
            // Use the authentication library's own configured name and verifier.
            const name = ctx.context.createAuthCookie("state").name;
            if (!ctx.getCookie(name)) cookie = "missing";
            else {
              const signed = await ctx.getSignedCookie(name, ctx.context.secret);
              cookie = !signed ? "invalid" : signed === state ? "matching" : "different";
            }
          } catch { /* Optional evidence must never change authentication. */ }
          evidence = {
            oauth_provider: ctx.params?.id === "github" ? "github" : "google",
            oauth_state_cookie: cookie,
            oauth_state_present: String(Boolean(state)),
            oauth_code_present: String(Boolean(code)),
            oauth_error_present: String(Boolean(providerError)),
          };
        }),
      }] },
    },
    logger: { log(level, message, ...args: unknown[]) {
      const error = args.find((arg): arg is Error => arg instanceof Error);
      if (level === "error" && message === "Failed to parse state" && evidence) {
        if (error?.message === "State mismatch: State not persisted correctly") {
          // Preserve the original exception, with one report rather than a second console capture.
          reportError(error, { operation: "auth.oauth-state", ids: evidence });
          console.warn("OAuth browser state rejected", evidence);
          return;
        }
        if (error?.message === "State not found in OAuth callback") {
          if (evidence.oauth_state_present === "false" &&
              evidence.oauth_code_present === "false" &&
              evidence.oauth_error_present === "false") {
            // A bare callback hit carries no OAuth parameters at all (direct navigation, crawler,
            // or probe). Better Auth still redirects to /login?error=state_not_found and metrics
            // count it, so warn without raising a server defect.
            console.warn("OAuth callback missing parameters", evidence);
            return;
          }
          reportError(error, { operation: "auth.oauth-state", ids: evidence });
          console.warn("OAuth callback missing state", evidence);
          return;
        }
      }
      logBetterAuthConsole(level, message, ...args);
    } },
  };
}

/** The connector accepts only this fixed diagnostic, never arbitrary OAuth context. */
export function oauthStateMetadata(extra: Record<string, unknown>): string[] {
  const { oauth_provider: provider, oauth_state_cookie: cookie, oauth_state_present: state,
    oauth_code_present: code, oauth_error_present: error } = extra;
  if (provider !== "google" && provider !== "github" || !COOKIE_RESULTS.some(value => value === cookie) ||
      ![state, code, error].every(value => value === "true" || value === "false")) return [];
  return [`OAuth browser state: ${provider} · cookie=${cookie} · state=${state} · code=${code} · error=${error}`];
}
