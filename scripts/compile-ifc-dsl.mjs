#!/usr/bin/env node
/**
 * xMatrix Pure Unidirectional IFC-DSL Compiler (`scripts/compile-ifc-dsl.mjs`).
 *
 * Thin CLI & FFI shell delegating lexing, parsing, lattice/purity typechecking,
 * and deterministic MoonBit + Z3 codegen to `scripts/mbt/ci_and_gates_core`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { argv, exit } from "node:process";
import { fileURLToPath } from "node:url";

import { compileIfcDslJson } from "./generated/scripts_bundle.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_SRC = join(repoRoot, "packages/core-mbt/ifc/unidirectional_doc.ifc");
const DEFAULT_OUT = join(repoRoot, "packages/core-mbt/mbt/unidirectional_ifc_generated.mbt");

export const LEVEL_RANK = Object.freeze({ L0: 0, L1: 1, L2: 2, L3: 3 });

export class IfcCompileError extends Error {
  constructor(code, message, line = 0) {
    super(line > 0 ? `[${code}] line ${line}: ${message}` : `[${code}] ${message}`);
    this.name = "IfcCompileError";
    this.code = code;
    this.line = line;
  }
}

export function compileIfcDsl(source) {
  const res = JSON.parse(compileIfcDslJson(source));
  if (!res.ok) {
    throw new IfcCompileError(res.code, res.message, res.line ?? 0);
  }
  return { moonbit: res.moonbit, stateName: res.stateName, reducerCount: res.reducerCount };
}

function main() {
  const writeMode = argv.includes("--write");
  const checkMode = argv.includes("--check") || !writeMode;
  const source = readFileSync(DEFAULT_SRC, "utf8");
  const { moonbit } = compileIfcDsl(source);

  if (writeMode) {
    writeFileSync(DEFAULT_OUT, moonbit, "utf8");
    console.log(`OK: compiled ${DEFAULT_SRC.slice(repoRoot.length + 1)} -> ${DEFAULT_OUT.slice(repoRoot.length + 1)}`);
    return;
  }
  if (checkMode) {
    const existing = existsSync(DEFAULT_OUT) ? readFileSync(DEFAULT_OUT, "utf8").replace(/\r\n/gu, "\n") : null;
    if (existing !== moonbit) {
      console.error(`IFC-DSL generated artifact out of date: ${DEFAULT_OUT.slice(repoRoot.length + 1)}`);
      console.error("Run `node scripts/compile-ifc-dsl.mjs --write` to regenerate.");
      exit(1);
    }
    console.log("OK: IFC-DSL compiled cleanly with zero drift.");
  }
}

if (argv[1] && resolve(argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
