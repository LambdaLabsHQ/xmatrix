#!/usr/bin/env node
// Skip redundant workspace dependency rebuilds inside `prebuild` / `pretypecheck`
// when Turborepo (`TURBO_HASH`) has already satisfied `dependsOn: ["^build"]`
// and the dependency's build output is present. Direct `pnpm --filter ...` runs
// outside Turbo still build the dependency as usual.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const [pkgName, expectedOutput] = process.argv.slice(2);
if (!pkgName) {
  console.error("Usage: node scripts/ensure-workspace-dep-build.mjs <workspace-package> [expected-output-rel-path]");
  process.exit(2);
}

const repoRoot = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const outputPresent = expectedOutput ? existsSync(path.join(repoRoot, expectedOutput)) : true;
if (process.env.TURBO_HASH && outputPresent) {
  process.exit(0);
}

const result = spawnSync("pnpm", ["--filter", pkgName, "build"], {
  cwd: repoRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
