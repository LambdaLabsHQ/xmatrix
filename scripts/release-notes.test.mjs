import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
  appleTextLength,
  appStoreReleaseNotes,
  authoredReleaseNotes,
  composeReleaseNoteParts,
  composeReleaseNotes,
  generatedBetaReleaseNotes,
  githubRetryDelayMs,
  isReleaseNotesDocPath,
  plainStoreText,
  playStoreReleaseNotes,
  validateReleaseNotePart,
  validateReleaseNotePaths,
} from "./release-notes.mjs";

// These protect publication content and its transaction boundary. The train's
// repository test separately proves that notes must be in the candidate tree.
test("stable notes live in per-surface files under docs/releases/<version>/ and compose cleanly by surface", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "xmatrix-notes-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.throws(() => authoredReleaseNotes(root, "1.2.0"), /Missing release notes/u);

  const dir = path.join(root, "docs/releases/1.2.0");
  mkdirSync(dir, { recursive: true });
  assert.throws(() => authoredReleaseNotes(root, "1.2.0"), /Missing release notes/u);

  // Reject disallowed filenames, H1 banners, control markers, and oversized content.
  assert.throws(() => validateReleaseNotePart("1.2.0", "random.md", "Changes."), /Unsupported release notes part/u);
  for (const invalid of ["", "# xMatrix 1.2.0\n\nBanner", "<!-- xmatrix-release-transaction:1:1 -->", "x".repeat(32_769)]) {
    assert.throws(() => validateReleaseNotePart("1.2.0", "web.md", invalid), /must (?:contain|not start)/u);
  }
  assert.throws(
    () => composeReleaseNoteParts("1.2.0", { "ios.md": "a".repeat(20_000), "web.md": "b".repeat(20_000) }),
    /total size exceeds 32 KiB/u,
  );

  writeFileSync(path.join(dir, "summary.md"), "Live document workspace across mobile and web.\n");
  writeFileSync(path.join(dir, "ios.md"), "- **Native picker.** Use `<account>` with [docs](https://xmatrix.page/docs).\n");
  writeFileSync(path.join(dir, "android.md"), "- Faster APK asset serving and Play Billing cleanup.\n");
  writeFileSync(path.join(dir, "web.md"), "- Cleaner workspace search.\n");
  writeFileSync(path.join(dir, "cli.md"), "- Lighter channel lookup.\n");
  writeFileSync(path.join(dir, "hub.md"), "## Hub and automation (already live)\n\n- Faster snapshots.\n");
  writeFileSync(path.join(dir, "notes.md"), "## Known limitations\n\n- Windows CLI binaries are not yet Authenticode-signed.\n");

  const full = authoredReleaseNotes(root, "1.2.0");
  assert.match(full, /^Live document workspace across mobile and web\.\n\n## iOS\n\n- \*\*Native picker\.\*\*/u);
  assert.match(full, /## Android\n\n- Faster APK asset serving/u);
  assert.match(full, /## Website\n\n- Cleaner workspace search\./u);
  assert.match(full, /## CLI and daemon\n\n- Lighter channel lookup\./u);
  assert.match(full, /## Hub and automation \(already live\)\n\n- Faster snapshots\./u);
  assert.match(full, /## Known limitations\n\n- Windows CLI binaries/u);

  // iOS App Store surface composes ONLY ios.md + web.md as plain text.
  const iosNotes = appStoreReleaseNotes(root, "1.2.0");
  assert.match(iosNotes, /^iOS\n\n- Native picker\. Use ‹account› with docs \(https:\/\/xmatrix\.page\/docs\)\./u);
  assert.match(iosNotes, /Website\n\n- Cleaner workspace search\./u);
  assert.doesNotMatch(iosNotes, /Android|APK|Play Billing|CLI and daemon|Hub and automation|Authenticode-signed|[<>`]|\*\*/u);
  assert.ok(iosNotes.endsWith("\n\nFull release notes: https://xmatrix.page/releases/1.2.0"));

  // Google Play surface composes ONLY android.md + web.md as plain text.
  const playNotes = playStoreReleaseNotes(root, "1.2.0");
  assert.match(playNotes, /^Android\n\n- Faster APK asset serving and Play Billing cleanup\./u);
  assert.match(playNotes, /Website\n\n- Cleaner workspace search\./u);
  assert.doesNotMatch(playNotes, /Native picker|CLI and daemon|Hub and automation|Authenticode-signed/u);

  assert.equal(plainStoreText("Keep a - list, 2 * 3 and a_b."), "Keep a - list, 2 * 3 and a_b.");

  // Reject unexpected files inside docs/releases/<version>/.
  writeFileSync(path.join(dir, "extra.md"), "- Unexpected.\n");
  assert.throws(() => authoredReleaseNotes(root, "1.2.0"), /Unsupported release notes entry/u);
  rmSync(path.join(dir, "extra.md"));

  // Apple 4,000-char CRLF truncation boundary.
  const bigDir = path.join(root, "docs/releases/1.2.1");
  mkdirSync(bigDir, { recursive: true });
  writeFileSync(path.join(bigDir, "ios.md"), "界".repeat(5000));
  const storeNotes = appStoreReleaseNotes(root, "1.2.1");
  assert.equal(appleTextLength(storeNotes), 4000);
  assert.ok(storeNotes.endsWith("…\n\nFull release notes: https://xmatrix.page/releases/1.2.1"));

  writeFileSync(path.join(bigDir, "ios.md"), Array.from({ length: 40 }, () => `Use <account> ${"a".repeat(86)}`).join("\n"));
  const multilineNotes = appStoreReleaseNotes(root, "1.2.1");
  assert.equal(appleTextLength(multilineNotes) <= 4000, true, `appleTextLength=${appleTextLength(multilineNotes)}`);
  assert.equal(/[<>]/u.test(multilineNotes), false);

  assert.throws(() => authoredReleaseNotes(root, "../../outside"), /version/iu);
});

test("beta generation bypasses stale release lists and names the previous published version, excluding newer versions and drafts", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  global.fetch = async (url, options) => {
    const request = new URL(url);
    if (request.pathname.endsWith("/releases")) {
      // An intermediary can retain the old first-page response even after a
      // newer beta is published. Its old baseline expands the whole history.
      const fresh = request.searchParams.has("_xmatrix_read") &&
        options.headers["Cache-Control"] === "no-cache" && options.cache === "no-store";
      if (!fresh) return Response.json([{ tag_name: "xmatrix-v1.0.0" }]);
      return Response.json([
        { tag_name: "xmatrix-v1.1.1-beta.9" }, { tag_name: "xmatrix-v1.1.1-beta.2" },
        { tag_name: "xmatrix-v1.1.1-beta.3", draft: true }, { tag_name: "xmatrix-v1.1.0" }, { tag_name: "cli-dev" },
      ]);
    }
    assert.equal(url, "https://api.github.com/repos/LambdaLabsHQ/xmatrix/releases/generate-notes");
    assert.deepEqual(JSON.parse(options.body), { tag_name: "xmatrix-v1.1.1-beta.4", previous_tag_name: "xmatrix-v1.1.1-beta.2" });
    return Response.json({ body: "Changes since the previous beta." });
  };
  assert.equal(await generatedBetaReleaseNotes({ repository: "LambdaLabsHQ/xmatrix", tag: "xmatrix-v1.1.1-beta.4", token: "test" }), "Changes since the previous beta.");
});

test("a throttled 403 is retried instead of failing the receipt", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  let calls = 0;
  const sleeps = [];
  global.fetch = async (url) => {
    calls += 1;
    if (new URL(url).pathname.endsWith("/releases")) {
      if (calls === 1) {
        return Response.json({ message: "You have exceeded a secondary rate limit." }, {
          status: 403,
          headers: { "retry-after": "1" },
        });
      }
      return Response.json([{ tag_name: "xmatrix-v1.1.1-beta.2" }]);
    }
    return Response.json({ body: "Notes recovered after throttling." });
  };
  assert.equal(await generatedBetaReleaseNotes({
    repository: "LambdaLabsHQ/xmatrix",
    tag: "xmatrix-v1.1.1-beta.4",
    token: "test",
    sleep: async (ms) => { sleeps.push(ms); },
  }), "Notes recovered after throttling.");
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [1_000]);
});

test("a permission 403 fails the receipt immediately without retrying", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return Response.json({ message: "Resource not accessible by integration" }, { status: 403 });
  };
  await assert.rejects(generatedBetaReleaseNotes({
    repository: "LambdaLabsHQ/xmatrix",
    tag: "xmatrix-v1.1.1-beta.4",
    token: "test",
    sleep: async () => { throw new Error("a permission refusal must not sleep"); },
  }), /Reading release notes failed \(403\): .*Resource not accessible/u);
  assert.equal(calls, 1);
});

test("a 403 whose primary allowance is spent waits for the published reset", () => {
  const reset = Math.ceil((Date.now() + 5_000) / 1_000);
  const delay = githubRetryDelayMs(new Response("", {
    status: 403,
    headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) },
  }), "", 0);
  assert.ok(delay >= 1_000 && delay <= 6_000, `delay ${delay}`);
});

test("publication keeps authored changes before the receipt and rejects forged control metadata", () => {
  assert.equal(composeReleaseNotes({ notes: "A useful change.", receipt: "Exact production evidence." }),
    "<!-- xmatrix-release-notes:v1 -->\nA useful change.\n\n## Deployment receipt\n\nExact production evidence.");
  for (const notes of ["", "<!-- xmatrix-release-transaction:other:1 -->", "x".repeat(100_001)]) {
    assert.throws(() => composeReleaseNotes({ notes, receipt: "receipt" }), /bounded text/u);
  }
});

test("isReleaseNotesDocPath allowlists only release-notes Markdown under docs/releases/", () => {
  for (const allowed of [
    "docs/releases/README.md",
    "docs/releases/4.16.0.md",
    "docs/releases/5.1.17/web.md",
    "docs/releases/5.1.17/summary.md",
    "docs/releases/5.1.17/notes.md",
    "./docs/releases/5.1.17/cli.md",
    "docs\\releases\\5.1.17\\ios.md",
  ]) {
    assert.equal(isReleaseNotesDocPath(allowed), true, allowed);
  }
  for (const refused of [
    "docs/releases/5.1.17/unknown.md",
    "docs/releases/5.1.17/script.mjs",
    "docs/releases/5.1.17-beta.1/web.md",
    "docs/releases/extra.md",
    "docs/releases/5.1.17/nested/web.md",
    "docs/guide/getting-started.md",
    "scripts/release-notes.mjs",
  ]) {
    assert.equal(isReleaseNotesDocPath(refused), false, refused);
  }
});

test("validateReleaseNotePaths validates touched version directories and fails closed on invalid files", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "xmatrix-notes-paths-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "docs/releases/5.2.0"), { recursive: true });
  writeFileSync(path.join(root, "docs/releases/5.2.0/web.md"), "- Faster release notes PRs.\n");

  assert.deepEqual(
    validateReleaseNotePaths(root, [
      "docs/releases/README.md",
      "docs/releases/5.2.0/web.md",
      "docs/releases/5.1.99/web.md",
      "apps/web/src/app.tsx",
    ]),
    ["5.2.0"],
  );

  writeFileSync(path.join(root, "docs/releases/5.2.0/web.md"), "# Bad H1\n\nNope.\n");
  assert.throws(
    () => validateReleaseNotePaths(root, ["docs/releases/5.2.0/web.md"]),
    /must not start with a top-level '# ' heading/u,
  );

  writeFileSync(path.join(root, "docs/releases/5.2.0/web.md"), "- Valid again.\n");
  writeFileSync(path.join(root, "docs/releases/unexpected.mjs"), "console.log(1);\n");
  assert.throws(
    () => validateReleaseNotePaths(root, ["docs/releases/unexpected.mjs"]),
    /Unsupported release notes file/u,
  );
});
