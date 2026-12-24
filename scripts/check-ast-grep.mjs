#!/usr/bin/env node
/**
 * Direct runner for structural AST guardrails (`ast-grep`).
 *
 * Resolves `@ast-grep/cli`'s platform native binary directly so CI avoids
 * `pnpm run` startup overhead and double Node shim resolution per invocation,
 * while falling back cleanly to `pnpm exec ast-grep` when the native package
 * cannot be resolved directly.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import process from "node:process";
import { isCliMain } from "./cli-entrypoint.mjs";

const require = createRequire(import.meta.url);

export function resolveAstGrepInvocation() {
  try {
    const postinstall = require("@ast-grep/cli/postinstall.js");
    const binPath = typeof postinstall?.resolveBinaryPath === "function" ? postinstall.resolveBinaryPath() : null;
    if (binPath && existsSync(binPath)) {
      return { command: binPath, prefixArgs: [] };
    }
  } catch {
    // Fall back to pnpm exec when optional platform package is not directly resolvable.
  }
  return { command: "pnpm", prefixArgs: ["exec", "ast-grep"] };
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({
      code: code ?? 1,
      stdout: Buffer.concat(stdout).toString("utf8"),
      stderr: Buffer.concat(stderr).toString("utf8"),
    }));
  });
}

if (isCliMain(import.meta.url)) {
  const { command, prefixArgs } = resolveAstGrepInvocation();
  const [testRes, scanRes] = await Promise.all([
    runCommand(command, [...prefixArgs, "test", "--skip-snapshot-tests"]),
    runCommand(command, [...prefixArgs, "scan", "--error", "packages", "apps"]),
  ]);
  for (const res of [testRes, scanRes]) {
    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
  }
  process.exit(testRes.code === 0 && scanRes.code === 0 ? 0 : 1);
}
