import { isClientDisconnect } from "./error-noise";
import { currentWebRelease } from "./web-release-meta";
import { getRuntimeEnvVar } from "./worker-request-context";

/**
 * The web Worker's error reporting, started on first use. `register()` in
 * instrumentation.ts does not reach every server bundle's copy of the
 * reporter (a route handler answered `reference: null` with a DSN set), so
 * every server caller starts it here; starting is idempotent. A build without
 * a DSN (local, self-hosted) reports nothing.
 */
export async function webErrorReporting() {
  const dsn = getRuntimeEnvVar("XMATRIX_SENTRY_DSN") || getRuntimeEnvVar("NEXT_PUBLIC_SENTRY_DSN");
  if (!dsn) return null;
  const reporting = await import("@xmatrix/protocol/error-reporting");
  reporting.startErrorReporting({
    dsn,
    release: getRuntimeEnvVar("XMATRIX_SENTRY_RELEASE") || currentWebRelease() || undefined,
    component: "web",
    ignore: isClientDisconnect,
  });
  return reporting;
}
