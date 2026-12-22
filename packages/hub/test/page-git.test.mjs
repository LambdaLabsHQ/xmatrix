import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { pageGitHubFileReadGate, pageSectionEditGate } from "@xmatrix/core-mbt";
import {
  gitHubFileReferenceHref, gitHubFileReferences, pageOutline, pageSection,
  parseGitHubFileReference, replacePageSection, SettledCache,
} from "@xmatrix/protocol";
import { GITHUB_FILE_TEXT_LIMIT, GitHubFileError, readGitHubFile } from "../src/app-connectors.ts";
import { readEmbeddedGitHubFile } from "../src/embedded-github-file.ts";
import { buildPageHistory, commitFiles, commitParents, pagePaths, pageSlug, readPack, writePack } from "../src/page-git.ts";
import { inflateAt } from "../src/page-git-inflate.ts";
import { splitFrontmatter, unlinkPages } from "../src/page-okf.ts";
import { agentRunAllowed as allowed } from "./support/agent-run-routes.mjs";
import { githubAppEnv, githubConnection, jsonResponse, stubGitHubInstallation } from "./support/github-app.mjs";

const pages = [
  { pageId: "p-company", parentPageId: null, title: "Company", position: "V" },
  { pageId: "p-relay", parentPageId: "p-company", title: "Relay service", position: "V" },
  { pageId: "p-relay-2", parentPageId: "p-company", title: "Relay Service", position: "X" },
  { pageId: "p-notes", parentPageId: null, title: "笔记 / Notes", position: "X" },
];
const rev = (pageId, revision, body, createdAt, author = { kind: "user", id: "u1", label: "Yiming" }) =>
  ({ pageId, revision, body, authors: [author], conversationIds: ["c1"], createdAt });
const revisions = [
  rev("p-company", 1, "# Company\n\nWe build page:p-relay and page:p-hidden.\n", "2026-09-27T01:00:00.000Z"),
  rev("p-relay", 1, "# Relay\n\nDraft.\n", "2026-09-27T02:00:00.000Z"),
  rev("p-relay", 2, "# Relay\n\nShipped.\n", "2026-09-27T03:00:00.000Z", { kind: "agent", id: "space:c1:1", label: "claude" }),
  rev("p-notes", 1, "# Notes\n", "2026-09-27T04:00:00.000Z"),
  rev("p-hidden", 1, "# Secret\n", "2026-09-27T05:00:00.000Z"),
];
const bundle = { heading: "Acme", resource: (pageId) => `https://xmatrix.example/app/s1/pages?page=${pageId}` };

test("page paths, OKF frontmatter/links, deterministic git history, and delta pack round-trip", async () => {
  const paths = pagePaths(pages);
  assert.deepEqual(
    [paths.get("p-company").file, paths.get("p-company").dir, paths.get("p-relay").file, paths.get("p-relay-2").file, paths.get("p-notes").file, pageSlug("  ??? ")],
    ["company.md", "company/", "company/relay-service.md", "company/relay-service-p-relay-.md", "笔记-notes.md", "page"],
  );
  assert.equal(pagePaths([{ pageId: "p-index", parentPageId: null, title: "Index", position: "V" }]).get("p-index").file, "index-p-index.md");

  const first = await buildPageHistory(pages, revisions, bundle);
  const second = await buildPageHistory(pages, [...revisions].reverse(), bundle);
  assert.equal(first.head, second.head);

  const files = new Map([...commitFiles(first.head, (sha) => first.objects.get(sha))].map(([p, b]) => [p, new TextDecoder().decode(b)]));
  assert.match(files.get("company/relay-service.md"), /xmatrix_page: "p-relay"\nxmatrix_revision: 2\n---\n# Relay\n\nShipped\./u);
  assert.match(files.get("company.md"), /generated: \{ by: "human:u1", at: 2026-09-27T01:00:00\.000Z \}/u);
  const company = splitFrontmatter(files.get("company.md")).body;
  assert.equal(company, "# Company\n\nWe build [page:p-relay](/company/relay-service.md) and page:p-hidden.\n");
  const pageByFile = new Map([...paths].map(([pageId, place]) => [place.file, pageId]));
  assert.equal(unlinkPages(company, "company.md", pageByFile), "# Company\n\nWe build page:p-relay and page:p-hidden.\n");
  assert.equal(
    unlinkPages("Join [customers](customers.md#keys) and [orders](/tables/orders.md), see [docs](https://example.com/a.md) and [gone](../nope.md).", "tables/orders.md", new Map([["tables/orders.md", "p-orders"], ["tables/customers.md", "p-customers"]])),
    "Join [customers](page:p-customers#keys) and [orders](page:p-orders), see [docs](https://example.com/a.md) and [gone](../nope.md).",
  );
  assert.match(files.get("index.md"), /okf_version: "0\.2"[\s\S]*\* \[Company\]\(company\.md\)/u);
  assert.equal(files.get("company/index.md"), "# Company\n\n* [Relay service](relay-service.md) - Shipped.\n");
  for (const [p, text] of files) if (!p.endsWith("index.md")) assert.match(splitFrontmatter(text).frontmatter ?? "", /^type: \S/mu, p);

  const dir = mkdtempSync(path.join(tmpdir(), "page-git-"));
  const packDir = mkdtempSync(path.join(tmpdir(), "page-git-pack-"));
  try {
    const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      env: { ...process.env, GIT_AUTHOR_NAME: "A", GIT_AUTHOR_EMAIL: "a@x", GIT_COMMITTER_NAME: "A", GIT_COMMITTER_EMAIL: "a@x" },
    });
    execFileSync("git", ["init", "-q", "--bare", dir]);
    execFileSync("git", ["-C", dir, "index-pack", "--stdin"], { input: await writePack(first.objects) });
    git(dir, "update-ref", "refs/heads/main", first.head);
    assert.equal(git(dir, "fsck", "--strict", "--no-dangling").trim(), "");
    assert.deepEqual(git(dir, "log", "--format=%s|%an", "main").trim().split("\n"), ["笔记 / Notes r1|Yiming", "Relay service r2|claude", "Relay service r1|Yiming", "Company r1|Yiming"]);
    assert.equal(splitFrontmatter(git(dir, "show", "main:company/relay-service.md")).body, "# Relay\n\nShipped.\n");
    assert.doesNotMatch(git(dir, "log", "-p", "main"), /Secret/u);
    assert.match(git(dir, "log", "-1", "--format=%B", "main~1"), /xMatrix-Page: p-relay\nxMatrix-Revision: 2\nxMatrix-Conversation: c1/u);

    execFileSync("git", ["init", "-q", "-b", "main", packDir]);
    const long = "line of a long page\n".repeat(400);
    mkdirSync(path.join(packDir, "company"));
    writeFileSync(path.join(packDir, "company", "relay.md"), long);
    git(packDir, "add", "."); git(packDir, "commit", "-q", "-m", "one");
    writeFileSync(path.join(packDir, "company", "relay.md"), `${long}changed\n`);
    git(packDir, "add", "."); git(packDir, "commit", "-q", "-m", "two");
    const head = git(packDir, "rev-parse", "HEAD").trim();
    const pack = execFileSync("git", ["-C", packDir, "pack-objects", "--stdout", "--revs", "--delta-base-offset"], { input: `${head}\n` });
    const objects = await readPack(new Uint8Array(pack), new Map());
    assert.equal(objects.get(head).type, "commit");
    assert.equal(new TextDecoder().decode(commitFiles(head, (sha) => objects.get(sha)).get("company/relay.md")), `${long}changed\n`);
    assert.equal(commitParents(head, (sha) => objects.get(sha)).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(packDir, { recursive: true, force: true });
  }
});

test("inflateAt matches zlib across compression levels and reports concatenated stream ends", () => {
  const samples = [Buffer.alloc(0), Buffer.from("# Relay\n\nShipped.\n"), Buffer.from("页面 ".repeat(5000)), randomBytes(70_000), Buffer.concat([randomBytes(300), Buffer.from("abc".repeat(40_000))])];
  for (const level of [0, 1, 6, 9]) {
    const streams = samples.map((s) => deflateSync(s, { level }));
    const joined = Buffer.concat([...streams, Buffer.from("TRAILER")]);
    let at = 0;
    for (const [i, sample] of samples.entries()) {
      const { data, end } = inflateAt(joined, at);
      assert.deepEqual(Buffer.from(data), sample, `sample ${i} level ${level}`);
      assert.equal(end, at + streams[i].length);
      at = end;
    }
    assert.equal(joined.subarray(at).toString(), "TRAILER");
  }
});

test("page sections, formal gates, and embedded GitHub file reads enforce scope, truncation, and caching", async () => {
  // Formal gates exhaustive 8-state verification.
  for (const a of [false, true]) for (const b of [false, true]) for (const c of [false, true]) {
    assert.equal(pageSectionEditGate({ hasSectionId: a, hasHeadingLine: b, sectionFound: c }), a && !b ? "deny_heading_required" : !c ? "deny_section_not_found" : "allow");
    assert.equal(pageGitHubFileReadGate({ hasValidRef: a, isReferenced: b, hasConfiguredConnection: c }), !a ? "deny_invalid_ref" : !b ? "deny_not_referenced" : !c ? "deny_connection_required" : "allow");
  }

  const body = "# Relay\n\n## Status\n\nIn progress\n\n### Risks\n\nnone\n\n## Notes\n\n- none\n";
  assert.deepEqual(pageOutline(body).map((e) => [e.id, e.depth]), [["relay", 1], ["status", 2], ["risks", 3], ["notes", 2]]);
  const status = pageSection(body, "status");
  assert.equal(body.slice(status.start, status.end), "## Status\n\nIn progress\n\n### Risks\n\nnone\n\n");
  assert.equal(pageSection(body, "absent"), null);
  assert.equal(replacePageSection(body, "status", "## Status\n\nShipped\n\n### Risks\n\nnone\n"), "# Relay\n\n## Status\n\nShipped\n\n### Risks\n\nnone\n\n## Notes\n\n- none\n");
  assert.equal(replacePageSection(body, "absent", "## Absent\n\nx\n"), null);

  const ref = "xmatrix:github-file/acme/widgets/docs/prompt.md";
  const parsed = parseGitHubFileReference(ref);
  assert.deepEqual([parsed?.repository, parsed?.path, parseGitHubFileReference("https://github.com/acme/widgets")], ["acme/widgets", "docs/prompt.md", null]);
  const href = gitHubFileReferenceHref(parsed);
  assert.deepEqual([gitHubFileReferences(`[p](${ref})\n`).includes(href), gitHubFileReferences("None.\n").includes(href)], [true, false]);
  const cache = new SettledCache(8);
  let loads = 0;
  const load = (v) => cache.read(`conn\u0000${v}\u0000${href}`, 60_000, async () => `v${v}-${++loads}`);
  assert.deepEqual([await load(1), await load(1), await load(2), loads], ["v1-1", "v1-1", "v2-2", 2]);

  // Embedded GitHub file API & route contracts.
  const env = await githubAppEnv();
  const file = { owner: "LambdaLabsHQ", repo: "xmatrix", path: "docs/prompts/bootstrap.md", ref: null };
  const contentsUrl = "https://api.github.com/repos/LambdaLabsHQ/xmatrix/contents/docs/prompts/bootstrap.md";
  const mkContent = (text, extra = {}) => ({ type: "file", encoding: "base64", content: Buffer.from(text).toString("base64").replace(/(.{60})/gu, "$1\n"), size: Buffer.byteLength(text), sha: "abc123", html_url: "https://github.com/LambdaLabsHQ/xmatrix/blob/main/docs/prompts/bootstrap.md", ...extra });
  const read = async (handler, overrides = {}, perms = { contents: "read", metadata: "read" }, conn) => {
    const gh = stubGitHubInstallation(perms, handler);
    try { return { result: await readGitHubFile(env, conn ?? githubConnection(), { ...file, ...overrides }), calls: gh.calls }; }
    catch (error) { return { error, calls: gh.calls }; }
    finally { gh.restore(); }
  };

  const ok = await read((c) => c.url === contentsUrl ? jsonResponse(mkContent("# Prompt\n\nHello 你好\n")) : jsonResponse({}, 404));
  assert.deepEqual([ok.result.text, ok.result.truncated, ok.calls.find((c) => c.url.includes("/access_tokens")).body?.repositories], ["# Prompt\n\nHello 你好\n", false, ["xmatrix"]]);
  const pinned = await read((c) => c.url === `${contentsUrl}?ref=release%2F1.0` ? jsonResponse(mkContent("pinned")) : jsonResponse({}, 404), { ref: "release/1.0" });
  assert.deepEqual([pinned.result.text, pinned.result.ref], ["pinned", "release/1.0"]);
  assert.equal((await read(() => jsonResponse(mkContent("\u0000\u0001PNG")))).result.text, null);
  assert.equal((await read(() => jsonResponse({ ...mkContent(""), content: "", encoding: "none", size: 5_000_000 }))).result.text, null);
  const long = await read(() => jsonResponse(mkContent("x".repeat(GITHUB_FILE_TEXT_LIMIT + 10))));
  assert.deepEqual([long.result.text.length, long.result.truncated], [GITHUB_FILE_TEXT_LIMIT, true]);

  for (const [handler, perms, conn, code, status] of [
    [() => jsonResponse({ message: "Not Found" }, 404), undefined, undefined, "github_file_not_found", 404],
    [() => jsonResponse([{ type: "file", name: "a.md" }]), undefined, undefined, "github_file_not_a_file", 422],
    [() => jsonResponse({}, 500), undefined, undefined, "github_read_failed", 502],
    [() => jsonResponse(mkContent("x")), { metadata: "read" }, undefined, "github_repository_not_covered", 403],
    [() => jsonResponse(mkContent("secret")), { contents: "read" }, githubConnection({ metadata: { installationIds: ["999"] } }), "github_repository_not_covered", 403],
  ]) {
    const out = await read(handler, {}, perms, conn);
    assert.ok(out.error instanceof GitHubFileError);
    assert.deepEqual([out.error.code, out.error.status], [code, status]);
  }

  for (const [m, p, want] of [
    ["GET", "/api/spaces/space-1/pages/page-1/github-file", true],
    ["POST", "/api/spaces/space-1/pages/page-1/github-file", false],
    ["GET", "/api/channels/channel-1/github-file", true],
    ["POST", "/api/channels/channel-1/github-file", false],
  ]) assert.equal(allowed(m, p), want, `${m} ${p}`);

  const embedHref = "xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md";
  for (const [documentBody, rawHref, conn, wantStatus, wantCode] of [
    [`[b](${embedHref})`, "https://github.com/LambdaLabsHQ/xmatrix/blob/main/a.md", null, 400, "invalid_request"],
    ["No embed here.", embedHref, null, 404, "page_github_file_not_referenced"],
    [`[b](${embedHref})`, embedHref, null, 409, "github_connection_required"],
  ]) {
    const r = await readEmbeddedGitHubFile(env, { spaceId: "space-1", actorUserId: "user-1", documentBody, rawHref, containerLabel: "message" }, { findAppConnection: async () => conn });
    assert.deepEqual([r.ok, r.status, r.code], [false, wantStatus, wantCode]);
  }
  const resolved = await readEmbeddedGitHubFile(
    env,
    { spaceId: "space-1", actorUserId: "user-1", documentBody: `Check [b](${embedHref})`, rawHref: embedHref, containerLabel: "message" },
    { findAppConnection: async () => githubConnection({ id: "conn-msg", version: 1 }), readGitHubFile: async () => ({ repository: "LambdaLabsHQ/xmatrix", path: "docs/prompts/bootstrap.md", ref: null, sha: "def", size: 12, htmlUrl: "https://github.com/a", text: "# Embedded\n", truncated: false }) },
  );
  assert.deepEqual([resolved.ok, resolved.file?.text], [true, "# Embedded\n"]);
});
