import { WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { SESSION_READ_TIMEOUT_MS } from "../auth-session-policy";
import { xmatrixRawResponse } from "../query/api-client";

function read(force: boolean) {
  const path = WEB_PROXY_ROUTES.native_session;
  return xmatrixRawResponse(force ? path + "?forceRefresh=1" : path, {
    cache: "no-store",
    signal: AbortSignal.timeout(SESSION_READ_TIMEOUT_MS),
  });
}

/**
 * One document, one consumer. The small launch module and React can arrive
 * in either order. Never retain a response for a subsequent sign-in or retry.
 */
function documentSessionRead() {
  let pending: Promise<Response> | undefined;
  let consumed = false;
  return {
    start() {
      if (consumed || pending) return;
      pending = read(false);
      // AuthProvider handles the original rejection when it takes the read.
      void pending.catch(() => undefined);
      window.setTimeout(() => { pending = undefined; }, SESSION_READ_TIMEOUT_MS);
    },
    take(force = false) {
      consumed = true;
      const inlined = typeof window !== "undefined"
        ? Reflect.get(window, "__xmatrixNativeSessionRead") as Promise<Response> | undefined
        : undefined;
      if (typeof window !== "undefined") Reflect.deleteProperty(window, "__xmatrixNativeSessionRead");
      const first = pending ?? inlined;
      pending = undefined;
      return (!force && first) || read(force);
    },
  };
}

export const nativeSessionRead = documentSessionRead();
