import { spawn } from "node:child_process";
import { isCliMain } from "../../../scripts/cli-entrypoint.mjs";

import { WEB_E2E_FIXTURE_ENV } from "./fixture-env.mjs";

// The development server loads the same fixtures as the browser suite.
const WEB_E2E_DEV_PORT = 4612;

if (isCliMain(import.meta.url)) {
  const port = process.argv[2] ?? String(WEB_E2E_DEV_PORT);
  const server = spawn(process.platform === "win32" ? "pnpm.cmd" : "pnpm", ["dev", "-p", port], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...WEB_E2E_FIXTURE_ENV },
  });
  server.on("exit", (code) => { process.exitCode = code ?? 1; });
}
