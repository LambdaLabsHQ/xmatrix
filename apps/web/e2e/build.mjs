import { spawnSync } from "node:child_process";
import { isCliMain } from "../../../scripts/cli-entrypoint.mjs";

import { WEB_E2E_FIXTURE_ENV } from "./fixture-env.mjs";

// The production builder gets fixture inputs only in its isolated process.
export function runBrowserBuild({
  env = process.env,
  run = spawnSync,
} = {}) {
  const result = run(process.execPath, ["scripts/build-web.mjs", "--fixture"], {
    env: { ...env, ...WEB_E2E_FIXTURE_ENV },
    stdio: "inherit",
    windowsHide: true,
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (isCliMain(import.meta.url)) {
  process.exitCode = runBrowserBuild();
}
