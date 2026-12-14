// Isolate the two compilation graphs. Neither the site nor the workspace
// imports the other one's entry, both feed a single Worker deployment.
import { spawn } from "node:child_process";
import { WEB_E2E_FIXTURE_ENV } from "../e2e/fixture-env.mjs";

const fixture = process.argv.includes("--fixture");
const compileOnly = process.argv.includes("--compile-only");
if (!fixture && Object.keys(WEB_E2E_FIXTURE_ENV).some(key => key !== "NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED" && process.env[key])) {
  throw new Error("Browser fixtures must use e2e:build");
}

function pnpm(...args) {
  return new Promise((resolve, reject) => {
    const proc = spawn("pnpm", args, {
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" },
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    proc.once("error", reject);
    proc.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`pnpm ${args.join(" ")} exited with ${signal ?? code}`));
    });
  });
}

// The fixture and quick builds run alongside the separate CI check task.
// Production can reuse it only with a matching web or web-check ledger hit.
await Promise.all([
  pnpm("exec", "vite", "build"),
  pnpm("exec", "astro", "build"),
  !fixture && !compileOnly && process.env.XMATRIX_WEB_BUILD_SKIP_CHECKS !== "1" && pnpm("check:ci"),
]);
await import("./build-worker.mjs");
