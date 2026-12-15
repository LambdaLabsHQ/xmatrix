// Pure error/session recovery helpers shared by the Chrome extension side panel
// and unit tests. Keeps transient IPC/network failures from falsely signing out
// or unmounting the live editor iframe (losing unsent drafts).

export function isAuthErrorLike(value) {
  if (!value) return false;
  if (typeof value === "object" && value.code === "signed_out") return true;
  const text = typeof value === "string"
    ? value
    : typeof value === "object" && typeof value.error === "string"
      ? value.error
      : value instanceof Error
        ? value.message
        : "";
  return /\b(?:sign in|signed out|session (?:has )?ended|unauthorized|401)\b/iu.test(text);
}

/**
 * Classifies the outcome of `ask("session", ...)` so transient SW/network
 * failures never spoof a `signed-out` message to the embedded app.
 */
export function classifySessionResult({ session, error } = {}) {
  if (!error) {
    return session
      ? { kind: "session", session }
      : { kind: "signed-out" };
  }
  return isAuthErrorLike(error) ? { kind: "signed-out" } : { kind: "transient", error };
}

/**
 * Decides how the side panel should present a signed-out state:
 * - When the embedded app is already mounted and the person did NOT explicitly
 *   click Sign out, keep the iframe mounted (preserving any unsent draft) and
 *   show the non-destructive `#session-expired-bar` above it.
 * - Otherwise show the full-panel sign-in / signing-in view.
 */
export function decideSignedOutPresentation({ appLoaded, explicitSignOut, signIn }) {
  if (appLoaded && !explicitSignOut) {
    if (signIn?.error) {
      return {
        keepAppMounted: true,
        barTitle: "Sign-in didn’t finish",
        barDetail: signIn.error,
        actionLabel: "Start again",
        actionDisabled: false,
        showCancel: true,
        userCode: "",
      };
    }
    if (signIn) {
      return {
        keepAppMounted: true,
        barTitle: "Approve sign-in in the new tab",
        barDetail: "Your draft stays here and unlocks once approved.",
        actionLabel: "Waiting…",
        actionDisabled: true,
        showCancel: true,
        userCode: signIn.userCode ?? "",
      };
    }
    return {
      keepAppMounted: true,
      barTitle: "Your session has ended",
      barDetail: "Sign in in a new tab to keep working — your draft stays here.",
      actionLabel: "Sign in",
      actionDisabled: false,
      showCancel: false,
      userCode: "",
    };
  }
  return {
    keepAppMounted: false,
    view: signIn ? "view-signing-in" : "view-signed-out",
  };
}
