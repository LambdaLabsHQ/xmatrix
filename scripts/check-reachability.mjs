#!/usr/bin/env node
import { spawn } from "node:child_process";
import process from "node:process";

function runKnip(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("pnpm", ["exec", "knip", ...args], {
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
