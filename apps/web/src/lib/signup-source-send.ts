import { hasExplicitSignupSource, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { hasServerAdmittedAppCompatibility } from "@/lib/app-admission";
import { ensureAppCompatibilityAdmitted } from "@/lib/app-client-compatibility";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { currentSignupSource, waitForOpenTabSignupSource } from "@/lib/signup-source";

let sendState: "idle" | "in_flight" | "sent" = "idle";

/** How long after its creation an account's first pages still say where it came from (the Hub's window). */
const NEW_ACCOUNT_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Tells the Hub where a new account came from, once it succeeds per visit.
 * Whether the account is new comes from its own creation time, so it holds for
 * every way in: a Google or GitHub return, an email code or a passkey. The Hub
 * keeps it only for an account still new and without one, so a later visit
 * changes nothing. Native shells (Desktop / iOS / Android) carry no browser
 * referrer and leave the source unknown (NULL) rather than falsely recording
 * `direct`.
 *
 * Waits for client compatibility admission first so fresh browsers signing in
 * on `/login` do not race ahead of `APP_COMPATIBILITY_COOKIE` and get 426, and
 * leaves retries open on any non-2xx or transport failure.
 */
export function sendSignupSource(token: string, options: { accountCreatedAt?: string; newAccount: boolean }): void {
  if (sendState !== "idle") return;
  const created = options.accountCreatedAt ? Date.parse(options.accountCreatedAt) : Number.NaN;
  const isNew = options.newAccount || (Number.isFinite(created) && Date.now() - created < NEW_ACCOUNT_WINDOW_MS);
  if (!isNew) return;
  const source = currentSignupSource();
  if (!source) return;
  const isNative = Boolean(getDesktopBridge());
  if (isNative && !hasExplicitSignupSource(source)) return;
  sendState = "in_flight";
  const resolveSource = hasExplicitSignupSource(source) || isNative
    ? Promise.resolve(source)
    : waitForOpenTabSignupSource(120).then((resolved) => resolved ?? source);
  const ensureAdmitted = hasServerAdmittedAppCompatibility()
    ? Promise.resolve(true)
    : ensureAppCompatibilityAdmitted();
  void Promise.all([resolveSource, ensureAdmitted])
    .then(async ([resolved, admitted]) => {
      if (!resolved || (isNative && !hasExplicitSignupSource(resolved)) || !admitted) {
        if (sendState === "in_flight") sendState = "idle";
        return;
      }
      await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.me_signup_source, token, method: "POST", body: resolved });
      sendState = "sent";
    })
    .catch(() => {
      /* Knowing the source is never worth an error in front of a new person; keep retryable on next mount. */
      if (sendState === "in_flight") sendState = "idle";
    });
}

/** @testonly Resets the once-per-visit send guard. */
export function __resetSignupSourceSendForTests(): void {
  sendState = "idle";
}
