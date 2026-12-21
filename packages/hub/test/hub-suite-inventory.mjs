import { readdirSync } from "node:fs";

/**
 * Files excluded from the default Hub suite (still discoverable when
 * XMATRIX_HUB_TEST_CAMPAIGN=1 / --campaign). Empty after migration dual-path
 * retirement: legacy attachment-source campaign e2e was deleted with the mappers.
 */
export const HUB_SUITE_DEFAULT_EXCLUDES = Object.freeze([]);

/**
 * Pure HTTP + PostgreSQL E2Es that never open WebSockets or exercise Workerd
 * runtime specifics: run them in-process against the real Hono entrypoint,
 * real in-process Durable Objects, and real PostgreSQL instead of booting
 * Wrangler/Workerd child processes.
 */
export const HUB_IN_PROCESS_HTTP_E2E_FILES = new Set([
  "test/platform-admin-overview.e2e.mjs",
  "test/channel-family-authority.e2e.mjs",
  "test/authority-product-pagination.e2e.mjs",
  "test/channel-history-page-window.e2e.mjs",
  "test/secret-request-card.e2e.mjs",
  "test/app-sign-in.e2e.mjs",
  "test/mcp-server.e2e.mjs",
  "test/page-awareness.e2e.mjs",
]);

export function hubSuiteIncludesCampaign({
  env = process.env,
  argv = process.argv,
} = {}) {
  if (argv.includes("--campaign")) return true;
  const raw = env.XMATRIX_HUB_TEST_CAMPAIGN;
  return raw === "1" || raw === "true" || raw === "yes";
}

export function listHubSuiteFiles(testDir, {
  includeCampaign = hubSuiteIncludesCampaign(),
} = {}) {
  return readdirSync(testDir)
    .filter((file) => file.endsWith(".test.mjs") || file.endsWith(".e2e.mjs"))
    .filter((file) => includeCampaign || !HUB_SUITE_DEFAULT_EXCLUDES.includes(file))
    .sort();
}
