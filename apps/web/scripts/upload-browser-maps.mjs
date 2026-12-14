import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const assets = "dist/worker/assets";
function sentry(...args) {
  execFileSync(process.execPath, [require.resolve("@sentry/cli/bin/sentry-cli"), "sourcemaps", ...args, assets], { stdio: "inherit" });
}

try {
  if (process.env.SENTRY_AUTH_TOKEN) {
    sentry("inject");
    try {
      sentry("upload", "--release", process.argv[2] || process.env.XMATRIX_SENTRY_RELEASE);
    } catch {
      console.warn("::warning::Browser source maps were not uploaded to error reporting");
    }
  }
} finally {
  // All release paths, including an inline beta build after a prebuild miss.
  for (const name of readdirSync(assets, { recursive: true })) {
    if (name.endsWith(".map")) rmSync(join(assets, name));
  }
}
