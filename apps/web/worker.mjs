import { createNativeWebWorker } from "./worker/api-router.mjs";
import fallbackHandler from "./src/web/handler.tsx";
import { reportWorkerError } from "./src/instrumentation.ts";

// The deployment supplies secrets and service bindings at runtime. Only
// public origins and the browser release channel are build inputs.
const publicConfig = {
  NEXT_PUBLIC_XMATRIX_HUB_URL: process.env.NEXT_PUBLIC_XMATRIX_HUB_URL,
  NEXT_PUBLIC_AUTH_BASE_URL: process.env.NEXT_PUBLIC_AUTH_BASE_URL,
  NEXT_PUBLIC_LEGACY_HUB_ORIGINS: process.env.NEXT_PUBLIC_LEGACY_HUB_ORIGINS,
  NEXT_PUBLIC_XMATRIX_WEB_CHANNEL: process.env.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
};
const worker = createNativeWebWorker({ fallbackHandler });
export default {
  async fetch(request, env, ctx) {
    try {
      return await worker.fetch(request, { ...publicConfig, ...env }, ctx);
    } catch (error) {
      ctx?.waitUntil?.(reportWorkerError(error));
      throw error;
    }
  },
};
