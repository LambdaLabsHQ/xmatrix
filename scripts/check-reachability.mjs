#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";

const require = createRequire(import.meta.url);

function resolveKnipBin() {
  try {
    const entry = require.resolve("knip");
    const candidate = path.resolve(path.dirname(entry), "../bin/knip.js");
    if (existsSync(candidate)) return candidate;
  } catch {
    // Fall back to pnpm exec when invoked outside an installed workspace root.
  }
  return null;
}

const knipBin = resolveKnipBin();

function runKnip(args) {
  return new Promise((resolve, reject) => {
    const command = knipBin ? process.execPath : "pnpm";
    const commandArgs = knipBin ? [knipBin, ...args] : ["exec", "knip", ...args];
    const child = spawn(command, commandArgs, {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.stderr.on("data", (chunk) => chunks.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, output: Buffer.concat(chunks).toString("utf8") }));
  });
}

const results = await Promise.all([
  runKnip(["--reporter", "compact"]),
  runKnip(["--production", "--include", "exports", "--reporter", "compact"]),
]);

for (const result of results) {
  if (result.output) process.stdout.write(result.output);
}
process.exit(results.every((result) => result.code === 0) ? 0 : 1);
