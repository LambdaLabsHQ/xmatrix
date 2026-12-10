// Refresh what a host needs to check Norn programs and evaluate them against a
// request ledger. The source checkout is local; git reads the pinned revision.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const revision = "071ab292601705a832cc3b63c49054a0a0429b24";
const legacyV2StdRevision = "1976fc0837f22feb4f2688e31617e551e91e3c0c";
const legacyV1StdRevision = "38245c85e0afacad4ce937b6b84fa1d72442af9a";
const checkout = process.argv[2];
if (!checkout) throw new Error("Usage: node scripts/vendor-norn-core.mjs <norn-checkout>");
const root = fileURLToPath(new URL("../packages/hub/src/vendor/norn/", import.meta.url));
const git = (...args) => execFileSync("git", ["-C", resolve(checkout), ...args], { encoding: "utf8" });
// The whole frontend except the Node file reader and CLI-only formatting/printing tools.
const excludedFrontend = new Set([
  "frontend/check/node.ts",
  "frontend/fix.ts",
  "frontend/format.ts",
  "frontend/pretty.ts",
  "frontend/index.ts",
]);
const frontend = git("ls-tree", "-r", "--name-only", revision, "src/frontend").trim().split("\n")
  .map(path => path.slice("src/".length)).filter(file => !excludedFrontend.has(file));
// The evaluator and the ledger; not the simulated team or the browser entry.
const runtime = ["code", "continuation", "machine", "pattern", "value", "std", "sha256", "form", "ledger", "facts", "trace", "generated/ledger_core", "generated/env_core", "generated/fiber_core", "generated/decode_core", "generated/stream_core"].map(name => `runtime/${name}.ts`);
const files = [...frontend, ...runtime].sort();
// Each patch must find its text, so a refresh cannot silently drop one.
const patches = {
  "frontend/parser.ts": [
    ['  private noAnnotation(): void {\n    if (this.at(":")) this.fail("type annotations are not part of Norn v0: types are inferred (spec §4)");\n  }\n\n', "", "unused `noAnnotation` helper removed for Hub noUnusedLocals"],
  ],
  "runtime/continuation.ts": [
    ["...(carryover?.streams ?? {}),", "...carryover?.streams,", "redundant carryover spread fallback removed for Hub lint"],
    ["{ ...(w.streams ?? {}) };", "{ ...w.streams };", "redundant wait stream spread fallback removed for Hub lint"],
  ],
  "runtime/ledger.ts": [
    [", type TraceEvent, type TraceObserver } from \"./machine.js\";", ", type TraceObserver } from \"./machine.js\";", "unused `TraceEvent` import removed for Hub noUnusedLocals"],
  ],
  "runtime/machine.ts": [
    ["values: Value[], env: string): void {", "values: Value[], _env: string): void {", "unused parameter `env` renamed `_env`"],
  ],
  "runtime/std.ts": [
    ["const module: Statement", "const linkedModule: Statement", "local `module` renamed `linkedModule`"],
    ["[...types, module]", "[...types, linkedModule]", "its one use renamed with it"],
  ],
  "runtime/value.ts": [
    ['`${value.kind}\\"${value.value}\\"`', '`${value.kind}"${value.value}"`', 'redundant `\\"` escapes in a template literal written as `"`'],
  ],
};
rmSync(root, { recursive: true, force: true });
for (const file of [...files, "LICENSE"]) {
  const source = git("show", `${revision}:${file === "LICENSE" ? file : `src/${file}`}`);
  const destination = resolve(root, file);
  mkdirSync(dirname(destination), { recursive: true });
  let portable = source.replaceAll(/(from\s+"[^"]+)\.ts"/gu, '$1.js"');
  for (const [from, to] of patches[file] ?? []) {
    if (!portable.includes(from)) throw new Error(`${file} no longer contains: ${from}`);
    portable = portable.replace(from, to);
  }
  writeFileSync(destination, file === "LICENSE" ? source :
    `// Vendored from norn-lang/norn@${revision}; Apache-2.0. Regenerate with scripts/vendor-norn-core.mjs.\n` +
      portable);
}
// The standard library is Norn text; a host reads it as a module of its own.
// Retain v2 (`NORN_STD_LEGACY_V2`) and pre-#1961 v1 (`NORN_STD_LEGACY_V1`) snapshots
// so existing unmigrated v1/v2 ledgers keep checking cleanly across Hub upgrades.
writeFileSync(resolve(root, "std.ts"),
  `// Vendored from norn-lang/norn@${revision} (std/std.norn); Apache-2.0. Regenerate with scripts/vendor-norn-core.mjs.\n` +
    `/** The standard library, opened with \`open Std\`. */\nexport const NORN_STD = ${JSON.stringify(git("show", `${revision}:std/std.norn`))};\n` +
    `/** Legacy v2 standard library snapshot pinned for unmigrated v2 replay ledgers (norn-lang/norn@${legacyV2StdRevision}). */\nexport const NORN_STD_LEGACY_V2 = ${JSON.stringify(git("show", `${legacyV2StdRevision}:std/std.norn`))};\n` +
    `/** Pre-edition-1 standard library snapshot pinned for legacy v1 ledgers (norn-lang/norn@${legacyV1StdRevision}). */\nexport const NORN_STD_LEGACY_V1 = ${JSON.stringify(git("show", `${legacyV1StdRevision}:std/std.norn`))};\n`);
writeFileSync(resolve(root, "README.md"), `# Norn snapshot

Source: https://github.com/norn-lang/norn/tree/${revision}

Apache-2.0; see LICENSE. The parser, the checker, the compiler, the evaluator,
the serializable continuation runtime and the request ledger are included.
New programs suspend delimited continuations in the ledger without top-down
replay or \`~key\`; legacy v1/v2 replay ledgers remain supported for backward
compatibility.
The standard library's text is \`std.ts\`. The file reader
(\`frontend/check/node.ts\`), the simulated team, the browser entry and the
CLI are not included.
Refresh with \`node scripts/vendor-norn-core.mjs <local-norn-checkout>\`.

## Files

${files.map(file => `- \`${file}\``).join("\n")}

## Changes from upstream

Never edit these files by hand. The script applies every change:

- every file: a provenance header, and \`.ts\` import suffixes rewritten to \`.js\`
${Object.entries(patches).flatMap(([file, list]) => list.map(([, , why]) => `- \`${file}\`: ${why}`)).join("\n")}
`);
