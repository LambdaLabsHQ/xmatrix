#!/usr/bin/env node
/**
 * Builds, tests, and formally verifies `packages/core-mbt` via MoonBit (`moon prove` + Z3),
 * and synchronizes or drift-checks the deterministic ESM output under `packages/core-mbt/generated/`.
 *
 * Modes:
 *   --write : compile, prove, test, and write `packages/core-mbt/generated/core.mjs` + `.d.ts`
 *   --check : compile, prove, test, and fail if `packages/core-mbt/generated/` drifts from `.mbt` source
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mbtDir = path.join(rootDir, "packages/core-mbt/mbt");
const generatedDir = path.join(rootDir, "packages/core-mbt/generated");
const buildOutDir = path.join(mbtDir, "_build/js/release/build");

const ARTIFACTS = [
  ["core.js", "core.js"],
  ["core.d.ts", "core.d.ts"],
  ["moonbit.d.ts", "moonbit.d.ts"],
];

function moonEnv() {
  const home = process.env.HOME || "";
  const extraPaths = [
    path.join(home, ".moon/bin"),
    path.join(home, ".local/bin"),
  ].filter(Boolean);
  const currentPath = process.env.PATH || "";
  return {
    ...process.env,
    PATH: [...extraPaths, currentPath].join(path.delimiter),
  };
}

function runMoon(args) {
  execFileSync("moon", args, {
    cwd: mbtDir,
    env: moonEnv(),
    stdio: "inherit",
  });
}

function normalizeText(raw) {
  return raw.replace(/\r\n/gu, "\n");
}

function main() {
  const writeMode = process.argv.includes("--write");
  const checkMode = process.argv.includes("--check") || !writeMode;

  runMoon(["check", "--deny-warn"]);
  runMoon(["test"]);
  runMoon(["prove", "--deny-warn"]);
  runMoon(["build", "--target", "js", "--release"]);

  fs.mkdirSync(generatedDir, { recursive: true });
  const drifted = [];
  for (const [srcName, dstName] of ARTIFACTS) {
    const srcPath = path.join(buildOutDir, srcName);
    const dstPath = path.join(generatedDir, dstName);
    let content = normalizeText(fs.readFileSync(srcPath, "utf8"));
    if (dstName === "core.js") {
      content = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${content}`;
    } else if (dstName === "core.d.ts") {
      content = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${content}`;
    }
    if (writeMode) {
      fs.writeFileSync(dstPath, content, "utf8");
    } else if (checkMode) {
      const existing = fs.existsSync(dstPath) ? normalizeText(fs.readFileSync(dstPath, "utf8")) : null;
      if (existing !== content) drifted.push(path.relative(rootDir, dstPath));
    }
  }

  if (drifted.length > 0) {
    console.error("MoonBit generated artifacts are out of date:");
    for (const file of drifted) console.error(`  - ${file}`);
    console.error("Run `pnpm run moon:build` to regenerate from packages/core-mbt/mbt.");
    process.exit(1);
  }

  console.log(writeMode ? "OK: MoonBit core proved and generated artifacts updated." : "OK: MoonBit core proved with zero generated artifact drift.");
}

main();
