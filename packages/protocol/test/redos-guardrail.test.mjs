import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  trailingAsciiSpaces,
  trimAsciiSpacesEnd,
  trimJsWhitespaceEnd,
  trimOuterChar,
  trimTrailingChar,
  trimTrailingChars,
  trimTrailingNewlines,
} from "@xmatrix/core-mbt";
import {
  agentFailureEvidence,
  compactMessageBodyPreview,
  deriveDefaultBlockFoldSummary,
  extractChannelDocumentOutline,
  extractLiveOverviewDigest,
  extractNotionIdFromUrl,
  extractShareShortLinkMatches,
  genericConnectorEventCard,
  inlinePreviewSegments,
  landedCommandProjection,
  launchRejectionNoticeOf,
  legacyConnectorEventCard,
  replacePageSection,
  rewriteNotionMarkdownLinks,
  slugifyChannelDocumentHeading,
  stripNotionIdSuffix,
  unwrapMarkdownLinks,
} from "../dist/index.js";
import { launchConditionWords } from "../dist/launch-condition-syntax.js";
import { sanitizeMachineFailureDetail } from "../dist/machine-failure-detail.js";
import {
  extractFirstMarkdownH1,
  extractFrontmatterTitle,
  htmlToMarkdown,
  parseGenericDocsExport,
} from "../dist/workspace-import-knowledge.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const scannedSourceDirs = [
  path.join(repoRoot, "packages/protocol/src"),
  path.join(repoRoot, "packages/hub/src"),
  path.join(repoRoot, "apps/web/src"),
];

function listSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) listSourceFiles(fullPath, out);
    else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".d.ts") &&
      !entry.name.includes(".test.") &&
      !entry.name.includes(".spec.")
    ) {
      out.push(fullPath);
    }
  }
  return out;
}

const BANNED_REDOS_PATTERNS = [
  {
    name: "Backtracking Markdown image regex with `[^\\]]` (use Z3-verified stripMarkdownImages / replaceMarkdownBracketTargets or non-overlapping `[^[\\]]`)",
    pattern: /\/!\\\[[^/\n]*\[\^\\\]\][^/\n]*\\\]\\\([^/\n]*\\\)\/[dgimsuvy]*/u,
  },
  {
    name: "Backtracking Markdown link regex with `[^\\]]` (use Z3-verified unwrapMarkdownLinks / replaceMarkdownBracketTargets)",
    pattern: /\/\\\[[^/\n]*\[\^\\\]\][^/\n]*\\\]\\\([^/\n]*\\\)\/[dgimsuvy]*/u,
  },
  {
    name: "Unanchored trailing whitespace/newline regex `/\\s[+*]$/`, `/[ \\t][+*]$/`, `/\\n[+*]$/` (use Z3-verified trim helpers from @xmatrix/core-mbt)",
    pattern: /\/(?:\^[^/\n]+[+*]\|)?(?:\\[snrtv]|\[[ \t\\r\\n]+\])[+*]\$\/[dgimsuvy]*/u,
  },
  {
    name: "Unanchored leading/trailing hyphen or slash strip regex `/^-+|-+$/`, `/-+$/`, `/\\/+$/`, `/[\\\\/]+$/` (use Z3-verified trimOuterChar/trimTrailingChar(s) from @xmatrix/core-mbt)",
    pattern: /\/(?:\^(?:-|\\\\?\/)[+*]\|)?(?:-|\\\\?\/|\[[\\/]{2,3}\])[+*]\$\/[dgimsuvy]*/u,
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
  {
    name: "Polynomial `\\s+[\\s\\S]+?\\s+` sandwiched quantifier regex (use linear prefix/suffix parsing)",
    pattern: /\\s[+*][^/\n]*\[\\s\\S\][+*]\?[^/\n]*\\s[+*]/u,
  },
  {
    name: "Unanchored trailing character-class regex `/[...]+$/` (use linear trimEnd from @xmatrix/protocol)",
    pattern: /(?<![^(\s,=:;])\/\[[^\]/\n]+\][+*]\$\/[dgimsuvy]*/u,
  },
  {
    name: "Unanchored trailing URL regex `/https?:\\/\\/\\S+$/` (scan last whitespace-separated token linearly)",
    pattern: /(?<![^(\s,=:;])\/https\?:\\\/\\\/\\S[+*]\$\/[dgimsuvy]*/u,
  },
  {
    name: "Unanchored trailing single-char/digit strip regex `/_+$/`, `/\\*+$/`, `/\\.+$/`, `/\\d+$/` (use trimTrailingChar or a linear tail scan)",
    pattern: /(?<![^(\s,=:;])\/(?:\\?[_\-/*.\\]|\\d)[+*]\$\/[dgimsuvy]*/u,
  },
  {
    name: "Single-pass HTML/XML tag strip regex `.replace(/<[^>]+>/, ...)` (use stripHtmlTags from @xmatrix/protocol or direct DOM/Yjs tree traversal)",
    pattern: /\.replace\(\s*\/<\[\^>\][+*]\/[dgimsuvy]*/u,
  },
  {
    name: "Backtracking ATX heading regex with overlapping `[ \\t]+(.+?)[ \\t]*#*$` (use linear parseAtxHeadingLine / scanMarkdownHeadingLine)",
    pattern: /#\{1,6\}[^/\n]*\[ \\t\]\+\(\.\+\?\)\[ \\t\]\*#\*\$/u,
  },
];

test("protocol, hub, and web source files do not re-introduce banned polynomial ReDoS regex patterns", () => {
  const violations = [];
  for (const sourceDir of scannedSourceDirs) {
    for (const file of listSourceFiles(sourceDir)) {
      const rel = path.relative(repoRoot, file);
      const lines = fs.readFileSync(file, "utf8").split("\n");
      lines.forEach((line, idx) => {
        for (const rule of BANNED_REDOS_PATTERNS) {
          if (rule.pattern.test(line)) {
            violations.push(`${rel}:${idx + 1}: ${rule.name}`);
          }
        }
      });
    }
  }
  assert.deepEqual(violations, [], `Found banned polynomial ReDoS pattern(s):\n${violations.join("\n")}`);
});

test("proactively hardened protocol parsers and Z3 trim helpers stay O(n) on 25k adversarial payloads", () => {
  const spaces = " ".repeat(25_000);
  const tabs = "\t".repeat(25_000);
  const newlines = "\n".repeat(25_000);
  const start = performance.now();
  const startCpu = process.cpuUsage();

  const updated = replacePageSection(`# Intro\n\n${spaces}x`, "intro", "# Intro\n\nok");
  assert.equal(updated, "# Intro\n\nok");

  assert.equal(landedCommandProjection("", `hello${tabs}@codex model:opus`), "hello");
  assert.equal(launchRejectionNoticeOf(undefined, `Agent launch failed:\t${tabs}`), null);
  assert.equal(launchRejectionNoticeOf(undefined, `Agent launch failed: Not allowed (bad_code)`)?.code, "bad_code");
  const connectorCard = genericConnectorEventCard({
    providerId: "vercel",
    providerLabel: "Vercel",
    title: "Deployment",
    details: [`Key:${tabs}\n`, `A${tabs}→${tabs}B`],
  });
  assert.equal(connectorCard.title.en, "Deployment");
  assert.equal(legacyConnectorEventCard("app:vercel", `**Vercel** — ${tabs}a\rx`), undefined);
  assert.equal(compactMessageBodyPreview(`--- | ---${tabs}x`), "--- | --- x");
  assert.equal(inlinePreviewSegments(`# a${tabs}x`).length, 1);
  assert.equal(extractShareShortLinkMatches(`https://xmatrix.page/p/abc123def456${".".repeat(25_000)}x`, "page").length, 0);
  assert.equal(extractNotionIdFromUrl("http://notion.so/".repeat(2_000)), null);
  assert.equal(stripNotionIdSuffix(`${tabs}x`).notionId, null);
  assert.equal(
    rewriteNotionMarkdownLinks(`${"[\\".repeat(5_000)} ${"[]((".repeat(5_000)}`, {
      currentPath: "Doc.md",
      pageIdByExportPath: new Map(),
      pageIdByNotionId: new Map(),
    }).rewrittenLinks,
    0,
  );
  assert.equal(trimJsWhitespaceEnd(`${tabs}x`), `${tabs}x`);
  assert.equal(trimJsWhitespaceEnd(`x${tabs}`), "x");
  assert.equal(trimAsciiSpacesEnd(`${spaces}x`), `${spaces}x`);
  assert.equal(trimAsciiSpacesEnd(`x\n${spaces}`), "x\n");
  assert.equal(trailingAsciiSpaces(`${spaces}x`), "");
  assert.equal(trailingAsciiSpaces(`x \t`), " \t");
  assert.equal(trimTrailingNewlines(`${newlines}x`), `${newlines}x`);
  assert.equal(trimTrailingNewlines(`x ${newlines}`), "x ");

  const hyphens = "-".repeat(25_000);
  assert.equal(slugifyChannelDocumentHeading(`a${hyphens}b`), "a-b");
  assert.equal(slugifyChannelDocumentHeading(`${hyphens}`), "section");
  assert.equal(trimOuterChar(`${hyphens}x${hyphens}`, "-"), "x");
  assert.equal(trimTrailingChar(`https://example.com${"/".repeat(25_000)}`, "/"), "https://example.com");
  assert.equal(trimTrailingChars(`C:${"\\/".repeat(12_500)}`, "/", "\\"), "C:");

  const evidence = agentFailureEvidence(`status${spaces}x exit code${spaces}y`);
  assert.deepEqual(evidence.httpStatuses, []);
  assert.deepEqual(evidence.exitCodes, []);

  const sanitized = sanitizeMachineFailureDetail(`${"a".repeat(25_000)}token${spaces}x`, 200);
  assert.ok(sanitized.endsWith("..."));

  const underscores = "_".repeat(25_000);
  const underscorePrefix = [...launchConditionWords(`_@codex model:${underscores}x_`, 7, 1)];
  assert.equal(underscorePrefix.length, 1);
  assert.equal(underscorePrefix[0]?.rawValue, `${underscores}x`);
  const underscoreSuffix = [...launchConditionWords(`_@codex model:opus${underscores}`, 7, 1)];
  assert.equal(underscoreSuffix.length, 1);
  assert.equal(underscoreSuffix[0]?.rawValue, "opus");
  assert.equal(underscoreSuffix[0]?.itemEnd, 18);

  assert.equal(extractFrontmatterTitle(`title:${tabs}`), null);
  assert.equal(extractFirstMarkdownH1(`#\t${tabs}`), null);
  assert.equal(htmlToMarkdown(`<p>${"<".repeat(25_000)}</p>`), "");
  assert.equal(
    parseGenericDocsExport([{ path: "a.md", text: `${"![](".repeat(5_000)} ${"[[".repeat(5_000)}` }]).pages.length,
    1,
  );
  const badLinks = `[${"[\\".repeat(5_000)} [\\](${"[(](".repeat(5_000)}`;
  assert.equal(unwrapMarkdownLinks("[ok](https://example.com) tail"), "ok tail");
  assert.equal(unwrapMarkdownLinks(badLinks), badLinks);
  assert.ok(deriveDefaultBlockFoldSummary(badLinks).length > 0);
  assert.ok(
    extractLiveOverviewDigest([
      { body: `#${tabs}\n*${tabs}x\n- **)**${tabs}x\n- ${badLinks}`, sentAt: "2026-12-18T08:00:00.000Z" },
    ]),
  );
  assert.deepEqual(extractChannelDocumentOutline(`#${tabs}\n# ${"##".repeat(12_500)}`), []);

  const elapsedMs = performance.now() - start;
  const cpuUsage = process.cpuUsage(startCpu);
  const cpuMs = (cpuUsage.user + cpuUsage.system) / 1_000;
  // Measure thread/process CPU time so sibling CI workers (e.g. Z3/test pools on
  // 4-vCPU hosted runners) preempting wall-clock time do not cause false flakes,
  // while keeping a wall-clock safety bound against hangs.
  const cpuBudgetMs = process.env.NODE_V8_COVERAGE ? 3_000 : 1_500;
  const wallBudgetMs = process.env.NODE_V8_COVERAGE ? 15_000 : 10_000;
  assert.ok(
    cpuMs < cpuBudgetMs && elapsedMs < wallBudgetMs,
    `expected linear-time protocol parsing, took cpu=${cpuMs.toFixed(1)}ms wall=${elapsedMs.toFixed(1)}ms`,
  );
});
