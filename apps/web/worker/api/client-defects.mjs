import { parseClientDefectReport } from "@xmatrix/protocol";
import { getRuntimeEnvVar } from "../request-context.mjs";

const MAX_BODY_BYTES = 8_192;

function isClientDisconnect(error) {
  return error instanceof Error &&
    error.message === "failed to pipe response" &&
    error.cause instanceof Error &&
    error.cause.message === "Network connection lost.";
}

async function loadWebErrorReporting(env) {
  const dsn = (typeof env?.XMATRIX_SENTRY_DSN === "string" && env.XMATRIX_SENTRY_DSN.trim())
    || (typeof env?.NEXT_PUBLIC_SENTRY_DSN === "string" && env.NEXT_PUBLIC_SENTRY_DSN.trim())
    || getRuntimeEnvVar("XMATRIX_SENTRY_DSN")
    || getRuntimeEnvVar("NEXT_PUBLIC_SENTRY_DSN");
  if (!dsn) return null;

  const release = (typeof env?.XMATRIX_SENTRY_RELEASE === "string" && env.XMATRIX_SENTRY_RELEASE.trim())
    || getRuntimeEnvVar("XMATRIX_SENTRY_RELEASE")
    || getRuntimeEnvVar("NEXT_PUBLIC_SENTRY_RELEASE")
    || undefined;

  const reporting = await import("@xmatrix/protocol/error-reporting");
  reporting.startErrorReporting({
    dsn,
    release,
    component: "web",
    ignore: isClientDisconnect,
  });
  return reporting;
}

export async function handleClientDefectsRoute(request, url, env, ctx, options = {}) {
  if (request.method.toUpperCase() !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return new Response(null, { status: 403 });

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return new Response(null, { status: 413 });

  let report;
  try {
    report = parseClientDefectReport(JSON.parse(text));
  } catch {
    report = undefined;
  }
  if (!report) return new Response(null, { status: 400 });

  const reporting = options.reporting !== undefined ? options.reporting : await loadWebErrorReporting(env);
  if (!reporting) return Response.json({ reference: null }, { status: 202 });

  const defect = Object.assign(new Error(report.code ?? ""), report.code ? { code: report.code } : {});
  defect.name = report.name;
  defect.stack = `${defect.name}: ${defect.message}\n${report.stack}`;
  const reference = reporting.reportError(defect, { operation: `browser: ${report.action}` });
  if (typeof ctx?.waitUntil === "function") {
    ctx.waitUntil(reporting.sendErrorReports());
  }
  return Response.json({ reference: reference ?? null }, { status: 202 });
}
