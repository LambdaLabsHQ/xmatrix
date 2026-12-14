import { isClientDisconnect } from "./lib/error-noise";
import { webErrorReporting } from "./lib/server-error-reporting";

export async function reportWorkerError(error: unknown) {
  if (isClientDisconnect(error)) return;
  const reporting = await webErrorReporting();
  if (!reporting) return;
  reporting.reportError(error);
  await reporting.sendErrorReports();
}
