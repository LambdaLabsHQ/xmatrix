import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { gitHubFileReferenceFrom, gitHubFileReferenceHref, gitHubFileReferences, gitHubFileUrl, isDuplicatedFullPageCorruption, mergePageConverging, mergePageText, mergePageWords, pageBlockAt, pageBlocks, pageChangeGist, pageChangedBlocks, pageHeadingSlug, pageOutline, pageRemovedSections, pageSection, parseGitHubFileReference, replacePageSection } from "../dist/index.js";

const page = `Intro line
# Relay Storage
Status: in progress

## Goals
- ship

\`\`\`md
# not a heading
\`\`\`

## Goals
again
`;

test("page titles trim only their specified edge characters", async () => {
  const { pageTitleLine } = await import("../dist/index.js");
  for (const [body, title] of [
    ["# \t A\tB \t\r\n", "A\tB"],
    ["# \rA\r \n", "\rA"],
    ["# \u00a0A\u00a0 \n", "\u00a0A\u00a0"],
    ["# \u2003A\u2003 \n", "\u2003A\u2003"],
    ["# A ##\t\r\n", "A ##"],
    ["# \t\r\t \n", ""],
    ["#\n# Second\n", ""],
  ]) assert.equal(pageTitleLine(body)?.title, title, JSON.stringify(body));
});

test("page title parsing finishes on long whitespace and malformed fences", () => {
  // Each input fits the Page body's 256 KiB limit. Isolate the operation so
  // a backtracking regression cannot hang the runner; include startup in the bound.
  const entrypoint = new URL("../dist/index.js", import.meta.url);
  const script = [
    'import assert from "node:assert/strict";',
    "const { pageTitleLine } = await import(" + JSON.stringify(entrypoint.href) + ");",
    'const tabs = "\\t".repeat(131_072);',
    'assert.equal(pageTitleLine("# \\tA" + tabs + "Z \\t\\r").title, "A" + tabs + "Z");',
    'for (const marker of [String.fromCharCode(96), "~"]) {',
    '  const malformed = marker.repeat(131_072) + "x\\u2028y";',
    '  assert.equal(pageTitleLine(malformed + "\\n# Next").title, "Next");',
    '}',
  ].join("\n");
  execFileSync(process.execPath, ["--input-type=module", "--eval", script], { timeout: 10_000 });
});

test("blocks are headings with GitHub-style unique slugs; fenced code is not a heading", () => {
  assert.equal(pageHeadingSlug("Relay: Storage & Sync!"), "relay-storage--sync");
  assert.equal(pageHeadingSlug("现状 Status"), "现状-status");
  assert.deepEqual(pageBlocks(page).map((block) => [block.id, block.depth]),
    [["", 0], ["relay-storage", 1], ["goals", 2], ["goals-1", 2]]);
  const goals = pageBlocks(page)[2];
  assert.match(page.slice(goals.start, goals.end), /^## Goals\n- ship\n\n```md\n# not a heading\n```\n\n$/u);
  assert.equal(pageBlockAt(page, page.indexOf("Status:")), "relay-storage");
  assert.equal(pageBlockAt(page, 0), "");
});

test("changed blocks name only the sections whose text differs", () => {
  const after = page.replace("- ship", "- shipped");
  assert.deepEqual(pageChangedBlocks(page, after), ["goals"]);
  assert.deepEqual(pageChangedBlocks(page, page.replace("## Goals\nagain\n", "")), ["goals-1"]);
});

test("removed sections are the top headings an edit took out, not deeper ones or ones it kept", () => {
  const before = "# Plan\n\n## Goals\n\n### Detail\n\nx\n\n## Risks\n\n## Owners\n";
  assert.deepEqual(pageRemovedSections(before, "# Plan\n\n## Goals\n"), ["Risks", "Owners"]);
  assert.deepEqual(pageRemovedSections(before, before.replace("### Detail\n\nx\n\n", "")), []);
  assert.deepEqual(pageRemovedSections(before, `${before}\n## New\n`), []);
});

test("three-way merge combines separate edits and refuses overlapping ones", () => {
  const base = "# A\nstatus: old\n\n# B\nnotes\n";
  const ours = "# A\nstatus: new\n\n# B\nnotes\n";
  const theirs = "# A\nstatus: old\n\n# B\nnotes\nmore notes\n";
  assert.deepEqual(mergePageText(base, ours, theirs), { ok: true, text: "# A\nstatus: new\n\n# B\nnotes\nmore notes\n" });
  assert.deepEqual(mergePageText(base, ours, "# A\nstatus: other\n\n# B\nnotes\n"), { ok: false, conflicts: 1 });
  assert.deepEqual(mergePageText(base, ours, ours), { ok: true, text: ours });
  assert.deepEqual(mergePageText(base, base, theirs), { ok: true, text: theirs });
});

test("page references are page links or page: ids, deduplicated and bounded", async () => {
  const { pageReferencesIn } = await import("../dist/index.js");
  const id = "0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e";
  assert.deepEqual(pageReferencesIn(`see https://xmatrix.sh/app/lambda/pages?page=${id} and page:${id.toUpperCase()}`), [id]);
  assert.deepEqual(pageReferencesIn("no pages here, page:not-an-id"), []);
});

test("typed page: spans keep an optional revision for inline chips", async () => {
  const { pageReferenceSpans, loneMessageReference } = await import("../dist/index.js");
  const id = "0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e";
  assert.deepEqual(pageReferenceSpans(`updated page:${id} (r6): done`), [{
    pageId: id, blockId: null, revision: 6, start: 8, end: 8 + `page:${id} (r6)`.length, text: `page:${id} (r6)`,
  }]);
  assert.equal(loneMessageReference(`page:${id}`)?.pageId, id);
  assert.equal(loneMessageReference(`page:${id} (r3)`)?.revision, 3);
  assert.equal(loneMessageReference(`see page:${id}`), null);
});

test("a change's gist is the first text it added, as a reader sees it, in the section it is in", () => {
  const before = "# Plan\nIntro\n\n## Status\n| Item | State |\n| --- | --- |\n| Relay | open |\n";
  assert.deepEqual(pageChangeGist(before,
    before + "- **Sentry** native install [passed](https://example.com) at `18:06`\n"),
  { blockId: "status", gist: "Sentry native install passed at 18:06" });
  assert.deepEqual(pageChangeGist(before, before.replace("| Relay | open |", "| Relay | done |")),
    { blockId: "status", gist: "Relay · done" }, "a table row reads as its cells");
  assert.deepEqual(pageChangeGist(before, before.replace("## Status", "## Next\n\n## Status")),
    { blockId: "next", gist: null }, "a heading alone is no gist; its section is the one changed");
  assert.deepEqual(pageChangeGist(before, before.replace("Intro\n", "")), { blockId: "plan", gist: null },
    "a change that only removed text names its section and has no gist");
  assert.deepEqual(pageChangeGist("Lead\n", "Lead\n> quoted *line*\n"), { blockId: "", gist: "quoted line" });
  assert.deepEqual(pageChangeGist(before, before + "```\ncode line\n```\n"), { blockId: "status", gist: null },
    "code is not a gist");
  assert.equal(pageChangeGist("", "x".repeat(400)).gist.length, 160);
});

test("a GitHub file embed names one file of a repository, on its default branch unless pinned", () => {
  const prompt = { repository: "LambdaLabsHQ/xmatrix", path: "docs/prompts/bootstrap.md", ref: null };
  assert.equal(gitHubFileReferenceHref(prompt), "xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md");
  assert.deepEqual(parseGitHubFileReference(gitHubFileReferenceHref(prompt)), prompt);
  const pinned = { repository: "o/r", path: "dir with space/a(1).md", ref: "release/1.0" };
  const href = gitHubFileReferenceHref(pinned);
  assert.equal(href, "xmatrix:github-file/o/r/dir%20with%20space/a%281%29.md?ref=release%2F1.0");
  assert.deepEqual(parseGitHubFileReference(href), pinned, "a pinned ref and an encoded path come back as written");

  for (const invalid of ["xmatrix:github-file/o/r", "xmatrix:github-file/o/r/../secret", "xmatrix:github-file/o/r/a//b",
    "xmatrix:github-file/-o/r/a.md", "xmatrix:github-file/o/r/a.md?path=x", "xmatrix:github-file/o/r/a.md?ref=..%2Fx",
    "xmatrix:github-file/o/r/%E0%A4%A", "xmatrix:automation/a-1", "https://github.com/o/r/blob/main/a.md"]) {
    assert.equal(parseGitHubFileReference(invalid), null, invalid);
  }
});

test("a GitHub file link becomes an embed of the same file at the same ref", () => {
  assert.deepEqual(gitHubFileReferenceFrom(" https://github.com/LambdaLabsHQ/xmatrix/blob/main/docs/prompts/bootstrap.md "),
    { repository: "LambdaLabsHQ/xmatrix", path: "docs/prompts/bootstrap.md", ref: "main" });
  assert.deepEqual(gitHubFileReferenceFrom("https://github.com/o/r/blob/0123abc/dir%20x/a.md#L3"),
    { repository: "o/r", path: "dir x/a.md", ref: "0123abc" });
  assert.deepEqual(gitHubFileReferenceFrom("xmatrix:github-file/o/r/a.md"), { repository: "o/r", path: "a.md", ref: null });
  for (const other of ["https://github.com/o/r/tree/main/docs", "https://github.com/o/r/blob/main",
    "http://github.com/o/r/blob/main/a.md", "https://gitlab.com/o/r/blob/main/a.md", "docs/a.md", ""]) {
    assert.equal(gitHubFileReferenceFrom(other), null, other);
  }
  assert.equal(gitHubFileUrl({ repository: "o/r", path: "dir x/a.md", ref: null }),
    "https://github.com/o/r/blob/HEAD/dir%20x/a.md", "the default branch opens as HEAD");
  assert.equal(gitHubFileUrl({ repository: "o/r", path: "a.md", ref: "release/1.0" }),
    "https://github.com/o/r/blob/release/1.0/a.md");
});

test("a page's GitHub file embeds are read from its prose, each once, in canonical form", () => {
  const page = "# Prompts\n\n[bootstrap.md](xmatrix:github-file/o/r/docs/bootstrap.md)\n\n" +
    "```\n[x](xmatrix:github-file/o/r/in-code.md)\n```\n\n`[y](xmatrix:github-file/o/r/inline.md)` and " +
    "[again](xmatrix:github-file/o/r/docs/bootstrap.md \"title\") [pinned](xmatrix:github-file/o/r/a%2Eb.md?ref=v1)\n" +
    "[broken](xmatrix:github-file/o/r/../x.md) [automation](xmatrix:automation/a-1)\n";
  assert.deepEqual(gitHubFileReferences(page), [
    "xmatrix:github-file/o/r/docs/bootstrap.md",
    "xmatrix:github-file/o/r/a.b.md?ref=v1",
  ]);
});

test("a word merge combines changes to neighbouring lines and to different words of one line", () => {
  const base = "# Launch\n\n- Web · Claude · in progress\n- Mobile · Codex · in progress\n";
  const claude = base.replace("Web · Claude · in progress", "Web · Claude · merged, live in v1.0.464");
  const codex = base.replace("Mobile · Codex · in progress", "Mobile · Codex · merged, TestFlight 2.4");
  assert.equal(mergePageText(base, claude, codex).ok, false, "whole lines collide when they touch");
  assert.deepEqual(mergePageWords(base, claude, codex),
    { ok: true, text: "# Launch\n\n- Web · Claude · merged, live in v1.0.464\n- Mobile · Codex · merged, TestFlight 2.4\n" });
  const line = "In progress on Friday\n";
  assert.deepEqual(mergePageWords(line, "Now: In progress on Friday\n", "In progress on Friday behind one switch\n"),
    { ok: true, text: "Now: In progress on Friday behind one switch\n" });
});

test("a word merge keeps what one side only added beside the other side's change of the same words", () => {
  const base = "Status: in progress\n";
  const person = "Status: in progresses\n";
  const agent = "Status: in progress and shipped\n";
  assert.equal(mergePageWords(base, person, agent).ok, false, "without a preference, the same words conflict");
  assert.deepEqual(mergePageWords(base, person, agent, "ours"), { ok: true, text: "Status: in progresses and shipped\n" });
  assert.deepEqual(mergePageWords("a c\n", "a b c\n", "a x c\n", "ours"), { ok: true, text: "a b x c\n" },
    "both inserting at one place keep both, the preferred side first");
  assert.deepEqual(mergePageWords("a b c\n", "a B c\n", "a X c\n", "theirs"), { ok: true, text: "a X c\n" },
    "a true collision takes the preferred side");
  assert.deepEqual(mergePageWords("会议 开始\n", "会议马上开始\n", "会议 开始了\n"), { ok: true, text: "会议马上开始了\n" },
    "CJK merges character by character");
});

test("monotonic continuations converge cleanly without emitting Concurrent edit blocks", () => {
  const base = "当前\n";
  const mid = "当前 web/hub\n";
  const full = "当前 web/hub 加载异常慢 @antigravity machine:dev-box\n";
  // Exact regression: continued typing arriving with stale baseBody converges cleanly in both orders.
  assert.deepEqual(mergePageWords(base, mid, full), { ok: true, text: full });
  assert.deepEqual(mergePageWords(base, full, mid), { ok: true, text: full });
  assert.deepEqual(mergePageConverging(base, mid, full, "theirs"), { text: full, overlaps: 0 });
  assert.deepEqual(mergePageConverging(base, full, mid, "theirs"), { text: full, overlaps: 0 });
  assert.deepEqual(mergePageWords(base, mid, full, "ours"), { ok: true, text: full },
    "prefer mode must not duplicate shared prefix continuation");

  // Mid-word auto-commit continuation, multi-line continuation, anchored mid-sentence insertion, and monotonic backspace.
  assert.deepEqual(mergePageConverging("当前\n", "当前 web/h\n", "当前 web/hub 加载异常慢\n", "theirs"),
    { text: "当前 web/hub 加载异常慢\n", overlaps: 0 });
  assert.deepEqual(mergePageConverging("当前\n", "当前 web/hub\n", "当前 web/hub\n\n加载异常慢 @antigravity\n", "theirs"),
    { text: "当前 web/hub\n\n加载异常慢 @antigravity\n", overlaps: 0 });
  assert.deepEqual(mergePageConverging("当前\n", "当前 web/hub 异常慢\n", "当前 web/hub 加载异常慢 @antigravity\n", "theirs"),
    { text: "当前 web/hub 加载异常慢 @antigravity\n", overlaps: 0 });
  assert.deepEqual(mergePageConverging("当前 webhub\n", "当前 webh\n", "当前 w\n", "theirs"),
    { text: "当前 w\n", overlaps: 0 });
  assert.deepEqual(mergePageConverging("web/hub\n", "当前 web/hub\n", "现在 当前 web/hub\n", "theirs"),
    { text: "现在 当前 web/hub\n", overlaps: 0 });

  // Genuinely diverging edits, deletion-vs-extension, and surrogate-pair emojis converge cleanly
  // with ZERO `[Concurrent edit ...]` markers injected into document prose.
  const keepBaseVsReplace = mergePageConverging("Status: in progress\n", "Status: shipped\n", "Status: in progress and shipped\n", "ours");
  assert.equal(keepBaseVsReplace.overlaps, 1);
  assert.equal(keepBaseVsReplace.text, "Status: shipped and shipped\n");
  assert.doesNotMatch(keepBaseVsReplace.text, /Concurrent edit/u);

  const deleteVsExtend = mergePageConverging("Shipped\n", "\n", "Shipped later\n", "ours");
  assert.equal(deleteVsExtend.overlaps, 1);
  assert.equal(deleteVsExtend.text, "\n");
  assert.doesNotMatch(deleteVsExtend.text, /Concurrent edit|removed this block/u);

  const deleteVsExtendIncoming = mergePageConverging("Shipped\n", "Shipped later\n", "\n", "theirs");
  assert.equal(deleteVsExtendIncoming.overlaps, 1);
  assert.equal(deleteVsExtendIncoming.text, "\n");
  assert.doesNotMatch(deleteVsExtendIncoming.text, /Concurrent edit|removed this block/u);

  const cjkDeletionAndRewrite = mergePageConverging(
    "旧段落内容\n\n优化方案\n",
    "旧段落内容补充\n\n优化缓存\n",
    "优化缓存的话，我们是不是可以进一步降低成本，提高加价来提高利润，同时对客户价格还下降\n",
    "theirs",
  );
  assert.doesNotMatch(cjkDeletionAndRewrite.text, /Concurrent edit|removed this block/u);
  assert.match(cjkDeletionAndRewrite.text, /优化缓存的话，我们是不是可以进一步降低成本/u);

  const emojiDiverge = mergePageConverging("当前 😀\n", "当前 🚀\n", "当前 🔥\n", "theirs");
  assert.equal(emojiDiverge.overlaps, 1);
  assert.equal(emojiDiverge.text, "当前 🔥\n");
  assert.doesNotMatch(emojiDiverge.text, /Concurrent edit/u);

  // Overlapping word replacement resolves deterministically to prefer without conflict banners.
  const replaced = mergePageConverging("Status: in progress\n", "Status: shipped\n", "Status: blocked\n", "theirs");
  assert.equal(replaced.overlaps, 1);
  assert.equal(replaced.text, "Status: blocked\n");
  assert.doesNotMatch(replaced.text, /Concurrent edit/u);

  // Fenced code blocks stay balanced on overlapping edits.
  const fenceMerge = mergePageConverging(
    "```ts\nconst a = 1;\n```\n",
    "```ts\nconst a = 2;\n```\n",
    "```ts\nconst a = 3;\n```\n",
    "theirs",
  );
  assert.equal((fenceMerge.text.match(/^```/gmu) ?? []).length % 2, 0);
  assert.doesNotMatch(fenceMerge.text, /Concurrent edit/u);
});

test("static invariant: no runtime source in protocol, hub, or web can emit Concurrent edit markers", () => {
  const repoRoot = path.resolve(import.meta.dirname, "../../..");
  const roots = [
    path.join(repoRoot, "packages/protocol/src"),
    path.join(repoRoot, "packages/hub/src"),
    path.join(repoRoot, "apps/web/src"),
  ];
  const forbidden = /["'`](?:[^"'`]*\[Concurrent edit\b|[^"'`]*Concurrent edit by\b|[^"'`]*removed this block\])/u;
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else if (/\.(?:ts|tsx|js|mjs|cjs)$/u.test(entry) && !entry.includes(".test.")) {
        const text = readFileSync(full, "utf8");
        if (forbidden.test(text)) offenders.push(path.relative(repoRoot, full));
      }
    }
  };
  for (const root of roots) walk(root);
  assert.deepEqual(offenders, [], `Forbidden conflict marker literals found in: ${offenders.join(", ")}`);
});

test("an edit reads as the lines it touched, words marked where they stand", async () => {
  const { pageEditGlimpses } = await import("../dist/index.js");
  const before = "# 巴厘岛\n\n## 预算\n\n每月预算 1.5 万人民币。\n\n待定。\n";
  const after = "# 巴厘岛\n\n## 预算\n\n每月预算 2 万人民币。\n\n## 住宿\n\n- 乌布 **Alaya** 民宿\n";
  assert.deepEqual(pageEditGlimpses(before, after), [
    { blockId: "预算", section: "预算", kind: "changed", segments: [
      { text: "每月预算 " }, { text: "1.5", change: "removed" }, { text: "2", change: "added" }, { text: " 万人民币。" }] },
    { blockId: "预算", section: "预算", kind: "removed", segments: [{ text: "待定。", change: "removed" }] },
    { blockId: "住宿", section: "住宿", kind: "added", segments: [{ text: "乌布 Alaya 民宿", change: "added" }] },
  ]);
});

test("unchanged text and syntax-only changes show nothing", async () => {
  const { pageEditGlimpses } = await import("../dist/index.js");
  assert.deepEqual(pageEditGlimpses("a\n\nb\n", "a\n\nb\n"), []);
  assert.deepEqual(pageEditGlimpses("- item\n", "* item\n"), []);
  assert.deepEqual(pageEditGlimpses("keep\n\ngone line\n", "keep\n").map((glimpse) => glimpse.kind), ["removed"]);
});

test("a small edit in a long Memory line keeps the unchanged edges out of the word diff budget", async () => {
  const { pageEditGlimpses } = await import("../dist/index.js");
  const prefix = "保留原文。".repeat(720);
  const suffix = "周末照常开放。".repeat(130);
  const read = (text) => pageEditGlimpses(prefix + "北京" + suffix, prefix + text + suffix);
  assert.deepEqual(read("上海").map(({ segments }) => segments), [[
    { text: prefix }, { text: "北京", change: "removed" }, { text: "上海", change: "added" }, { text: suffix },
  ]]);
  assert.deepEqual(read("北京南").map(({ segments }) => segments), [[
    { text: prefix + "北京" }, { text: "南", change: "added" }, { text: suffix },
  ]]);
  assert.deepEqual(pageEditGlimpses("你".repeat(4000), "他".repeat(4000)).map((line) => line.kind), ["removed", "added"]);
});

test("pageEditGlimpses pairs reordered paragraphs, coalesces tiny islands, and marks heavy rewrites with replacedText", async () => {
  const { pageEditGlimpses } = await import("../dist/index.js");

  // 1. Reordered paragraphs inside a section: pure move is suppressed, edited move pairs as changed.
  const reorderBefore = [
    "## 状态",
    "",
    "- 界面与壳层：左侧上 Flow 下 Memory，详情抽屉已统一。",
    "- 中间不变段落。",
    "- 会话底座：共用 WarmSessionLruPool 缓存与热切机制。",
    "",
  ].join("\n");
  const reorderAfter = [
    "## 状态",
    "",
    "- 会话底座：共用 WarmSessionLruPool 缓存与热切机制。",
    "- 中间不变段落。",
    "- 界面与壳层：左侧上 Flow 下 Memory，详情抽屉与顶栏已统一。",
    "",
  ].join("\n");
  const reordered = pageEditGlimpses(reorderBefore, reorderAfter);
  assert.equal(reordered.length, 1);
  assert.equal(reordered[0].kind, "changed");
  assert.equal(reordered[0].replacedText, undefined);
  assert.ok(reordered[0].segments.some((seg) => seg.change === "added" && seg.text.includes("与顶栏")));

  // 2. Semantic island coalescing avoids fractured single-character islands (`前端正[式][在推]进[入]`).
  const island = pageEditGlimpses("## 进度\n\n前端正式进入单一文档合一。\n", "## 进度\n\n前端正在推进单一文档合一。\n");
  assert.equal(island.length, 1);
  assert.deepEqual(island[0].segments, [
    { text: "前端正" },
    { text: "式进入", change: "removed" },
    { text: "在推进", change: "added" },
    { text: "单一文档合一。" },
  ]);

  // 3. Heavy rewrite / reordered clauses pair into one `changed` glimpse carrying `replacedText`.
  const rewriteBefore = "## 演进\n\n- **前端合一 M2（待推进）**：将 Memory 与 Flow 正文合并，直接承接异质活块（PR/CI 事实卡、Norn 审批卡）与协作者控制，并在两边统一具备跨段连续编辑、共写建议与活程序块。\n";
  const rewriteAfter = "## 演进\n\n- **前端合一 M2 余项**：继续收敛剩余单侧能力——包括跨段连续编辑、活程序块与共写建议模式，以及在 Memory 承接协作者控制与异质活块（PR/CI 事实卡、Norn 审批卡）。\n";
  const rewritten = pageEditGlimpses(rewriteBefore, rewriteAfter);
  assert.equal(rewritten.length, 1);
  assert.equal(rewritten[0].kind, "changed");
  assert.ok(rewritten[0].replacedText?.startsWith("前端合一 M2（待推进）"));
  assert.deepEqual(rewritten[0].segments, [{
    text: "前端合一 M2 余项：继续收敛剩余单侧能力——包括跨段连续编辑、活程序块与共写建议模式，以及在 Memory 承接协作者控制与异质活块（PR/CI 事实卡、Norn 审批卡）。",
    change: "added",
  }]);

  // 4. Inline backtick code spans preserve angle-bracket placeholders like <#seq|id|self>.
  const codePlaceholders = pageEditGlimpses(
    "## Contract\n\nOld line.\n",
    "## Contract\n\n- Supports `⟦doc comment:<#seq|id|self> quote:\"…\"⟧` and `<pageId>`.\n",
  );
  assert.ok(
    codePlaceholders.some((g) => g.segments.some((s) => s.text.includes("<#seq|id|self>") && s.text.includes("<pageId>"))),
    "angle-bracket tokens inside backticks must not be stripped as HTML tags",
  );
});

test("a section is its heading and everything under it, up to the next heading of its depth", () => {
  const text = "lead\n\n# Plan\n\n## Now\n\nship\n\n### Risks\n\nnone\n\n## Next\n\nrest\n";
  const slice = (id) => { const section = pageSection(text, id); return text.slice(section.start, section.end); };
  assert.equal(slice("now"), "## Now\n\nship\n\n### Risks\n\nnone\n\n");
  assert.equal(slice("risks"), "### Risks\n\nnone\n\n");
  assert.equal(slice("next"), "## Next\n\nrest\n");
  assert.equal(slice(""), "lead\n\n");
  assert.equal(slice("plan"), text.slice(text.indexOf("# Plan")));
  assert.equal(pageSection(text, "absent"), null);
  assert.deepEqual(pageOutline(text).map((entry) => [entry.id, entry.depth, entry.chars]),
    [["", 0], ["plan", 1], ["now", 2], ["risks", 3], ["next", 2]].map(([id, depth]) => [id, depth, slice(id).length]));
});

test("rewriting a section leaves every other character of the page as it was", () => {
  const text = "# Plan\n\n## Now\n\nship\n\n## Next\n\nrest\n";
  assert.equal(replacePageSection(text, "now", "## Now\n\nshipped on Friday\n\n\n"),
    "# Plan\n\n## Now\n\nshipped on Friday\n\n## Next\n\nrest\n");
  assert.equal(replacePageSection(text, "next", "## Later\n\nmore"), "# Plan\n\n## Now\n\nship\n\n## Later\n\nmore\n");
  assert.equal(replacePageSection("# Plan\n## Now\nship", "now", "## Now\ndone"), "# Plan\n## Now\ndone");
  assert.equal(replacePageSection(text, "absent", "x"), null);
  // A heading inside fenced code is not a section, so it cannot be addressed or cut at.
  const fenced = "# A\n\n```\n## not a heading\n```\n\n## B\n\nb\n";
  assert.equal(pageSection(fenced, "not-a-heading"), null);
  assert.equal(replacePageSection(fenced, "b", "## B\n\nc"), "# A\n\n```\n## not a heading\n```\n\n## B\n\nc\n");
});

test("mergePageConverging and mergePageWords stay bounded on huge CJK overlapping rewrites", () => {
  const section = Array.from({ length: 120 }, (_, i) => `- 第${i}条记录：这是一段包含中文与标识 ${i} 的正文内容。\n`).join("");
  const base = `${section}${section}${section}${section}`;
  const ours = `${base}${section}`;
  const theirs = section;
  const startedAt = Date.now();
  const merged = mergePageConverging(base, ours, theirs, "theirs");
  const elapsedMs = Date.now() - startedAt;
  assert.equal(merged.text, theirs);
  assert.ok(merged.overlaps >= 1);
  assert.ok(elapsedMs < 2_000, `oversized CJK merge took ${elapsedMs}ms`);
  assert.deepEqual(mergePageWords(base, ours, theirs), { ok: false, conflicts: 1 });
  assert.deepEqual(mergePageWords(base, ours, theirs, "ours"), { ok: true, text: ours });
});

test("isDuplicatedFullPageCorruption flags pre-#2920 full-page doubling without false positives on real edits", () => {
  const uniqueBase = [
    "# NomadCafe",
    "",
    ...Array.from({ length: 40 }, (_, i) => `- Entry ${i + 1}: distinctive record about city #${i + 1} with wifi and outlets details.`),
    "",
  ].join("\n");
  assert.ok(uniqueBase.length > 2_048);

  // Exact and near-exact full-document duplications (e.g. foreign Y.Doc lineage merge) are detected.
  assert.equal(isDuplicatedFullPageCorruption(uniqueBase, `${uniqueBase}\n${uniqueBase}`), true);
  const slightlyEditedCopy = uniqueBase.replace("Entry 1:", "Entry 1 (updated):");
  assert.equal(isDuplicatedFullPageCorruption(uniqueBase, `${uniqueBase}\n${slightlyEditedCopy}`), true);

  // Legitimate large additions with brand-new content are NOT flagged.
  const brandNewAdditions = Array.from({ length: 60 }, (_, i) => `- Brand new section item ${i + 1}: fresh notes from today's release.`).join("\n");
  assert.equal(isDuplicatedFullPageCorruption(uniqueBase, `${uniqueBase}\n${brandNewAdditions}`), false);

  // Copying a single small section inside a large page is NOT flagged.
  const partialCopy = uniqueBase.split("\n").slice(0, 10).join("\n");
  assert.equal(isDuplicatedFullPageCorruption(uniqueBase, `${uniqueBase}\n${partialCopy}`), false);

  // Tiny pages under the minimum threshold are NOT flagged.
  const tiny = "# Short\n\n- just a small note line here\n";
  assert.equal(isDuplicatedFullPageCorruption(tiny, `${tiny}\n${tiny}`), false);
});

test("sanitizePageTitle strips markdown image embeds without affecting plain titles", async () => {
  const { sanitizePageTitle } = await import("../dist/index.js");
  assert.equal(
    sanitizePageTitle("![image.png](xmatrix:page-media/7e8316e96f600ffaa6624f95ffb3cae2ae566c289906bf5bc7c7156b17f23378.png)"),
    null,
  );
  assert.equal(
    sanitizePageTitle("![a](xmatrix:page-media/1.png)  ![b](https://example.com/2.png)"),
    null,
  );
  assert.equal(
    sanitizePageTitle("![icon.png](xmatrix:page-media/1.png)  Mobile   Design "),
    "Mobile Design",
  );
  assert.equal(sanitizePageTitle("  设计规范  "), "设计规范");
  assert.equal(sanitizePageTitle("   "), null);
  assert.equal(sanitizePageTitle(null), null);
  assert.equal(sanitizePageTitle(undefined), null);
});
