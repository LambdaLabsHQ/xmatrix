import { preconnect } from "react-dom";
import { authBaseUrl } from "@/lib/auth-base-url";
import { xmatrixHubOrigin } from "@/lib/query/api-client";

/** Open the session and Hub connection pools while the app scripts download. */
export function HubPreconnect() {
  const hub = xmatrixHubOrigin();
  try {
    const { origin, protocol } = new URL(authBaseUrl());
    if (origin !== hub && (protocol === "https:" || protocol === "http:")) {
      preconnect(origin, { crossOrigin: "use-credentials" });
    }
  } catch {
    // An invalid optional hint must not prevent the app shell from rendering.
  }
  if (/^https?:\/\//u.test(hub)) {
    preconnect(hub, { crossOrigin: "use-credentials" });
    preconnect(hub, { crossOrigin: "anonymous" });
  }
  return null;
}
