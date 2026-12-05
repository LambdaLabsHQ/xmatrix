import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  agentFailureEvidence,
  replacePageSection,
} from "../dist/index.js";
import { sanitizeMachineFailureDetail } from "../dist/machine-failure-detail.js";

const protocolSrcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");

function listSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) listSourceFiles(fullPath, out);
    else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) out.push(fullPath);
  }
  return out;
}

const BANNED_REDOS_PATTERNS = [
  {
    name: "Markdown image regex (use Z3-verified stripMarkdownImages / replaceMarkdownBracketTargets)",
    pattern: /\/!\\\[[^\n/]*\\\]\\\([^\n/]*\\\)\/[dgimsuvy]*/u,
  },
  {
    name: "Unanchored trailing whitespace regex `/\\s*$/` (use Z3-verified trimJsWhitespaceEndIndex)",
    pattern: /\/\\s\*\$\/[dgimsuvy]*/u,
  },
  {
    name: "Adjacent whitespace quantifiers separated by optional delimiter `\\s*[:=]?\\s*`",
    pattern: /\\s\*\[[:=]{2}\]\?\\s\*/u,
  },
  {
    name: "Polynomial `norn...run` line regex (use Z3-verified hasNornRunLine)",
    pattern: /\\bnorn\\b\[\^\\n\]\*\\brun\\b/u,
  },
  {
    name: "Unanchored `\\s*` delimiter split regex (use Z3-verified nornSplitAnswerTokens)",
    pattern: /\.split\(\/\\s\*/u,
  },
];

test("protocol source files do not re-introduce banned polynomial ReDoS regex patterns", () => {
  const violations = [];
  for (const file of listSourceFiles(protocolSrcDir)) {
    const rel = path.relative(protocolSrcDir, file);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, idx) => {
      for (const rule of BANNED_REDOS_PATTERNS) {
        if (rule.pattern.test(line)) {
          violations.push(`${rel}:${idx + 1}: ${rule.name}`);
        }
      }
    });
  }
  assert.deepEqual(violations, [], `Found banned polynomial ReDoS pattern(s):\n${violations.join("\n")}`);
});

test("proactively hardened protocol parsers stay O(n) on 25k adversarial payloads", () => {
  const spaces = " ".repeat(25_000);
  const start = performance.now();

  const updated = replacePageSection(`# Intro\n\n${spaces}x`, "intro", "# Intro\n\nok");
  assert.equal(updated, "# Intro\n\nok");

  const evidence = agentFailureEvidence(`status${spaces}x exit code${spaces}y`);
  assert.deepEqual(evidence.httpStatuses, []);
  assert.deepEqual(evidence.exitCodes, []);

  const sanitized = sanitizeMachineFailureDetail(`${"a".repeat(25_000)}token${spaces}x`, 200);
  assert.ok(sanitized.endsWith("..."));

  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 500, `expected linear-time protocol parsing, took ${elapsedMs.toFixed(1)}ms`);
});
