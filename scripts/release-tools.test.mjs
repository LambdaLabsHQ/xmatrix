import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { deflateRawSync } from "node:zlib";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import { assert, fs, fsp, path, readRepoFile, rootDir, test, withTempDir, writeFixtureFiles } from "./script-test-fixture.mjs";
import { isGithubRateLimitBody } from "./github-rate-limit.mjs";
import { githubRead } from "./github-read.mjs";
import { readLiveWebBuild, stableWebRefusal, webRelease } from "./stable-web-compatibility.mjs";
import { renderAurPkgbuild, renderAurSrcinfo } from "./render-aur-pkgbuild.mjs";
import { runnerRetryDecision } from "./release-runner-retry.mjs";
import { verifyPackagedAppVersion } from "./desktop-app-version.mjs";
import { configureReleaseStorage, RELEASE_STORAGE } from "./configure-release-storage.mjs";
import { prepareWindowsDesktopRelease } from "./prepare-windows-desktop-release.mjs";
import { prepareLinuxDesktopRelease } from "./prepare-linux-desktop-release.mjs";
import { createReleaseAssetHandoff, verifyReleaseAssetHandoff } from "./release-asset-handoff.mjs";
import { verifyAndroidReleaseChecksums, verifyAndroidWebEntries } from "./android-release-assets.mjs";
import { pruneR2ReleaseAssets, RECENT_RELEASE_MS, selectPrunableReleases, STABLE_RELEASES_KEPT } from "./prune-r2-release-assets.mjs";
import { sampleChannels } from "./channel-release-sample.mjs";
import { releaseEvidence, releaseSwitchQuery } from "./channel-release-evidence.mjs";
import { releaseTag } from "./channel-release-probe.mjs";
import { verifyWebDeployment } from "./web-postdeploy-smoke.mjs";
import { cacheFamily, cachesToDelete } from "./prune-actions-caches.mjs";
import { downloadObjectS3 } from "./r2-release-store.mjs";
import { loadProfile, profileEnvironment, renderComponent, resolveProfile } from "./deploy-config.mjs";
import { assertWebRetry } from "./web-release-retry.mjs";
import { DEPENDS_ON, deferWaitingIntents, HOLD_MINUTES, releaseGroup, releaseMinutes, waitsFor } from "./release-dependencies.mjs";
import { COMPONENTS, normalizeScope } from "./release-train.mjs";

test("github-rate-limit and github-read distinguish rate limits, retry transient failures, and refuse bad evidence", async (t) => {
  for (const body of [
    JSON.stringify({ message: "API rate limit exceeded for installation." }),
    "You have exceeded a secondary rate limit.",
    "Your request was blocked due to abuse detection.",
  ]) assert.equal(isGithubRateLimitBody(403, body), true);
  for (const [status, body] of [
    [403, JSON.stringify({ message: "Resource not accessible by integration" })],
    [401, "API rate limit exceeded"],
    [403, undefined],
    [404, "Not Found"],
  ]) assert.equal(isGithubRateLimitBody(status, body), false);

  const bytes = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00]);
  let calls = 0;
  const m1 = t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://api.github.com/repos/owner/repo/actions/artifacts/7/zip");
    assert.ok(opts.signal instanceof AbortSignal);
    return ++calls === 1
      ? new Response(new ReadableStream({ start(c) { c.error(new TypeError("terminated")); } }))
      : new Response(bytes);
  });
  assert.deepEqual(await githubRead("/repos/owner/repo/actions/artifacts/7/zip", "token", { binary: true, delayMs: 1 }), bytes);
  assert.equal(calls, 2);
  m1.mock.restore();

  for (const status of [401, 403, 404, 429, 200]) {
    const m = t.mock.method(globalThis, "fetch", async () => new Response("invalid JSON", { status }));
    await assert.rejects(githubRead("/evidence", "token", { delayMs: 1 }), status === 200 ? /JSON/u : new RegExp(`: ${status}$`, "u"));
    assert.equal(m.mock.callCount(), 1);
    m.mock.restore();
  }
  const m503 = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 503 }));
  await assert.rejects(githubRead("/evidence", "token", { attempts: 3, delayMs: 1 }), /: 503$/u);
  assert.equal(m503.mock.callCount(), 3);
  m503.mock.restore();
});

test("stable-web-compatibility, web-release-retry, and render-aur-pkgbuild enforce version contracts", async () => {
  const policy = { protocolVersion: 2, minimumVersions: { app: "1.3.0" } };
  assert.equal(stableWebRefusal(policy, { version: "1.3.0", protocolVersion: 2 }), null);
  assert.equal(stableWebRefusal(policy, { version: "1.3.1-beta.6", protocolVersion: 2 }), null);
  assert.match(stableWebRefusal({ ...policy, protocolVersion: 3 }, { version: "1.3.0", protocolVersion: 2 }), /protocol 3, the stable Web 1\.3\.0 speaks 2/u);
  assert.match(stableWebRefusal({ ...policy, minimumVersions: { app: "1.3.1" } }, { version: "1.3.1-beta.6", protocolVersion: 2 }), /requires Web 1\.3\.1 or newer/u);

  const sha = "a".repeat(40);
  const prev = "b".repeat(40);
  const git = (tags) => (args) => args[0] === "tag" ? tags : JSON.stringify({ protocolVersion: 2 });
  assert.deepEqual(webRelease(sha, git("cli-v1.3.0\nxmatrix-v1.3.0\n")), { version: "1.3.0", protocolVersion: 2 });
  for (const [ref, tags, re] of [[sha, "", /not exactly one release tag/u], [sha, "xmatrix-v1.3.0\nxmatrix-v1.3.1-beta.1\n", /not exactly one release tag/u], ["not-a-commit", "xmatrix-v1.3.0\n", /is not a commit/u]]) {
    assert.throws(() => webRelease(ref, git(tags)), re);
  }

  const beta = "xmatrix-v5.1.14-beta.30";
  const wave = "xmatrix-v5.1.14+wave.2";
  assertWebRetry(beta, sha, { version: "5.1.14-beta.9", buildId: prev });
  assertWebRetry(beta, sha, { version: "5.1.14-beta.30", buildId: sha });
  assertWebRetry(wave, sha, { version: "5.1.13", buildId: prev });
  assertWebRetry(wave, sha, { version: "5.1.14", buildId: sha });
  for (const [tag, live, re] of [
    [beta, { version: "5.1.14-beta.31", buildId: prev }, /newer live Web/],
    [beta, { version: "5.1.14-beta.30", buildId: prev }, /Conflicting/],
    [beta, { version: "5.1.14-beta.29", buildId: sha }, /Conflicting/],
    [wave, { version: "5.1.15", buildId: prev }, /newer live Web/],
    [wave, { version: "5.1.14-beta.31", buildId: prev }, /live stable/],
    ...[null, {}, { buildId: prev }, { version: "5.1.13", buildId: prev }, { version: "invalid", buildId: prev }, { version: "5.1.14-beta.2", buildId: "short" }].map((l) => [beta, l, undefined]),
  ]) assert.throws(() => assertWebRetry(tag, sha, live), re);

  let readCalls = 0;
  const live = { version: "5.1.14-beta.31", buildId: prev };
  assert.deepEqual(
    await readLiveWebBuild("https://beta.example.org", {
      wait: async () => {},
      fetchImpl: async (url, opts) => {
        assert.equal(url.href, "https://beta.example.org/api/web-build");
        assert.equal(opts.redirect, "error");
        assert.equal(opts.cache, "no-store");
        return ++readCalls === 1 ? new Response(null, { status: 502 }) : Response.json(live);
      },
    }),
    live,
  );
  assert.equal(readCalls, 2);
  await assert.rejects(readLiveWebBuild("https://beta.example.org", { wait: async () => {}, fetchImpl: async () => new Response(null, { status: 503 }) }), /503/);

  const { web } = parseYaml(readRepoFile(".github/workflows/server-release.yml")).jobs;
  assert.equal(web.concurrency.group, "web-production-deploy");
  const deployIdx = web.steps.findIndex((s) => s.name === "Deploy tagged Web to production");
  assert.equal(web.steps[deployIdx - 1].if, "github.run_attempt > 1");
  assert.equal(web.steps[deployIdx - 1].run, 'node scripts/web-release-retry.mjs "$XMATRIX_APP_ORIGIN" "$GITHUB_REF_NAME" "$XMATRIX_DEPLOY_SHA"');
  assert.match(web.steps[deployIdx].run, /deploy-version[\s\S]*wrangler deploy/);

  const sha64 = "a".repeat(64);
  const pkgbuild = renderAurPkgbuild({ version: "5.1.28", sha256: sha64 });
  const srcinfo = renderAurSrcinfo({ version: "5.1.28", sha256: sha64 });
  for (const re of [/^pkgname=xmatrix-bin$/mu, /^pkgver=5\.1\.28$/mu, /^license=\('LicenseRef-FSL-1\.1-ALv2'\)$/mu, /xmatrix-desktop/u, new RegExp(`sha256sums=\\('${sha64}'\\)`, "u")]) {
    assert.match(pkgbuild, re);
  }
  assert.doesNotMatch(pkgbuild, /--no-sandbox|\/usr\/bin\/xmatrix"/u);
  assert.match(srcinfo, new RegExp(`^pkgbase = xmatrix-bin[\\s\\S]*\\tpkgver = 5\\.1\\.28[\\s\\S]*\\tsha256sums = ${sha64}[\\s\\S]*^pkgname = xmatrix-bin$`, "mu"));
  assert.throws(() => renderAurPkgbuild({ version: "5.1.28-beta.1", sha256: sha64 }), /stable semver/u);
  assert.throws(() => renderAurPkgbuild({ version: "5.1.28", sha256: "not-hex" }), /64-char hex/u);
});

test("release-runner-retry retries only stranded macOS stable jobs once", () => {
  const stranded = { name: "cli-build / build (aarch64-apple-darwin,x86_64-apple-darwin)", conclusion: "cancelled", runner_name: "", steps: [], labels: ["xcode-27"] };
  const built = { name: "cli-build / build (x86_64-unknown-linux-gnu)", conclusion: "success", runner_name: "GitHub Actions 1", steps: [{}], labels: ["ubuntu-24.04"] };
  const pub = { name: "cli", conclusion: "skipped", runner_name: "", steps: [], labels: [] };
  const rel = (o) => ({ tag: "xmatrix-v4.17.0", conclusion: "failure", attempt: 1, jobs: [built, stranded, pub], ...o });

  assert.equal(runnerRetryDecision(rel()).retry, true);
  for (const overrides of [
    { attempt: 2 },
    { tag: "xmatrix-v4.16.1-beta.28" },
    { jobs: [{ ...built, conclusion: "failure" }, stranded, pub] },
    { jobs: [built, { ...stranded, runner_name: "GitHub Actions 2", steps: [{}] }, pub] },
    { jobs: [{ ...stranded, labels: ["ubuntu-24.04"] }, pub] },
    { conclusion: "cancelled" },
  ]) assert.equal(runnerRetryDecision(rel(overrides)).retry, false);
});

test("desktop packaging, asar version verification, Windows/Linux staging, and CLI seed contracts", async () => {
  const requireFromBuilder = createRequire(fs.realpathSync(path.join(rootDir, "node_modules/electron-builder/package.json")));
  const { TraversalNodeModulesCollector } = requireFromBuilder("app-builder-lib/out/node-module-collector/traversalNodeModulesCollector.js");
  const { nodeModules } = await new TraversalNodeModulesCollector(path.join(rootDir, "apps/desktop")).getNodeModules({ packageName: "@xmatrix/desktop" });
  const findMod = (nodes, name) => nodes?.reduce((found, n) => found ?? (n.name === name ? n : findMod(n.dependencies, name)), undefined);
  const runtime = findMod(nodeModules, "builder-util-runtime");
  assert.equal(runtime?.version, "9.7.0");
  assert.equal(JSON.parse(fs.readFileSync(path.join(runtime.dir, "package.json"), "utf8")).version, "9.7.0");

  // CI skips the Electron binary. Exercise the protocol subset selected by
  // the desktop file patterns in isolation, without the workspace dist tree.
  await withTempDir("xmatrix-desktop-protocol-", async (dir) => {
    const { FileMatcher } = requireFromBuilder("app-builder-lib/out/fileMatcher.js");
    const app = path.join(rootDir, "apps/desktop");
    const { build } = JSON.parse(readRepoFile("apps/desktop/package.json"));
    const keep = new FileMatcher(app, dir, (value) => value, build.files).createFilter();
    const protocol = path.join("node_modules", "@xmatrix", "protocol");
    const target = path.join(dir, protocol);
    await fsp.mkdir(target, { recursive: true });
    await fsp.copyFile(path.join(app, protocol, "package.json"), path.join(target, "package.json"));
    await fsp.cp(path.join(app, protocol, "dist"), path.join(target, "dist"), {
      recursive: true,
      filter: (file) => {
        const stat = fs.statSync(file);
        return stat.isDirectory() || keep(file, stat);
      },
    });
    await fsp.symlink(path.join(rootDir, "packages/core-mbt"), path.join(target, "../core-mbt"), "junction");
    const packaged = createRequire(path.join(dir, "main.js"))("@xmatrix/protocol/desktop");
    assert.equal(packaged.parseReleaseChannel("5.1.38-beta.26"), "dev");
  });

  const asar = (files) => {
    let offset = 0;
    const entries = {};
    for (const [name, text] of Object.entries(files)) {
      entries[name] = { size: Buffer.byteLength(text), offset: String(offset) };
      offset += Buffer.byteLength(text);
    }
    const json = Buffer.from(JSON.stringify({ files: entries }));
    const padded = Math.ceil(json.length / 4) * 4;
    const header = Buffer.alloc(8 + padded);
    header.writeUInt32LE(4 + padded, 0);
    header.writeUInt32LE(json.length, 4);
    json.copy(header, 8);
    const size = Buffer.alloc(8);
    size.writeUInt32LE(4, 0);
    size.writeUInt32LE(header.length, 4);
    return Buffer.concat([size, header, ...Object.values(files).map((t) => Buffer.from(t))]);
  };
  await withTempDir("xmatrix-desktop-stage-", async (dir) => {
    const archive = path.join(dir, "app.asar");
    fs.writeFileSync(archive, asar({ "main.js": "console.log('xMatrix');\n", "package.json": JSON.stringify({ name: "@xmatrix/desktop", version: "1.0.606-beta.1" }) }));
    assert.equal(verifyPackagedAppVersion(archive, "1.0.606-beta.1"), "1.0.606-beta.1");
    assert.throws(() => verifyPackagedAppVersion(archive, "1.0.606-beta.10"), /runs as 1\.0\.606-beta\.1, not the release version/u);
    assert.throws(() => verifyPackagedAppVersion(archive, "1.0.606"), /not the release version 1\.0\.606/u);
    fs.writeFileSync(archive, asar({ "main.js": "x" }));
    assert.throws(() => verifyPackagedAppVersion(archive, "1.0.606"), /has no packed package\.json/u);

    const winIn = path.join(dir, "win-in");
    const winOut = path.join(dir, "win-out");
    await writeFixtureFiles(winIn, { "xMatrix-0.16.117-x64.exe": "installer-bytes", "xMatrix-0.16.117-x64.exe.blockmap": "blockmap-bytes" });
    const winAssets = await prepareWindowsDesktopRelease({ sourceDirectory: winIn, stageDirectory: winOut, version: "0.16.117" });
    assert.deepEqual(winAssets, ["xMatrix-0.16.117-x64.exe", "xMatrix-0.16.117-x64.exe.blockmap", "latest.yml"]);
    assert.match(await fsp.readFile(path.join(winOut, "latest.yml"), "utf8"), /version: 0\.16\.117[\s\S]*url: xMatrix-0\.16\.117-x64\.exe/u);
    const winInDup = path.join(dir, "win-in-dup");
    await writeFixtureFiles(winInDup, { "xMatrix-0.16.117-x64.exe": "installer-bytes", "xMatrix-0.16.117-x64.exe.blockmap": "blockmap-bytes", "second.exe": "other" });
    await assert.rejects(prepareWindowsDesktopRelease({ sourceDirectory: winInDup, stageDirectory: path.join(dir, "win-out-dup"), version: "0.16.117" }), /Expected exactly one Windows installer/u);

    const linIn = path.join(dir, "lin-in");
    const linOut = path.join(dir, "lin-out");
    const blockmap = deflateRawSync(Buffer.from(JSON.stringify({ version: "2", files: [] })));
    const trailer = Buffer.alloc(4);
    trailer.writeUInt32BE(blockmap.length, 0);
    await writeFixtureFiles(linIn, {
      "xMatrix-5.1.28-x86_64.AppImage": Buffer.concat([Buffer.from("appimage-payload"), blockmap, trailer]),
      "xMatrix-5.1.28-x64.tar.gz": "tarball-bytes",
    });
    assert.deepEqual(await prepareLinuxDesktopRelease({ sourceDirectory: linIn, stageDirectory: linOut, version: "5.1.28" }), ["xMatrix-5.1.28-x64.AppImage", "xMatrix-5.1.28-x64.tar.gz", "latest-linux.yml"]);
    const linManifest = fs.readFileSync(path.join(linOut, "latest-linux.yml"), "utf8");
    assert.ok(linManifest.includes("url: xMatrix-5.1.28-x64.AppImage") && linManifest.includes(`blockMapSize: ${blockmap.length}`));
    const linInDup = path.join(dir, "lin-in-dup");
    await writeFixtureFiles(linInDup, {
      "xMatrix-5.1.28-x86_64.AppImage": Buffer.concat([Buffer.from("appimage-payload"), blockmap, trailer]),
      "extra.AppImage": "dup",
    });
    await assert.rejects(prepareLinuxDesktopRelease({ sourceDirectory: linInDup, stageDirectory: path.join(dir, "lin-out-dup"), version: "5.1.28" }), /Expected exactly one Linux AppImage/u);
  });

  const desktopRelease = readRepoFile(".github/workflows/desktop-release.yml");
  const prodRelease = readRepoFile(".github/workflows/production-release.yml");
  const desktopPkg = JSON.parse(readRepoFile("apps/desktop/package.json"));
  const job = (wf, name, next) => wf.slice(wf.indexOf(`\n  ${name}:\n`), next ? wf.indexOf(`\n  ${next}:\n`) : wf.length);
  assert.match(prodRelease, /selected\.includes\("desktop"\) && !selected\.includes\("cli"\)/u);
  assert.match(job(prodRelease, "desktop", "android"), /needs: \[preflight, cli\][\s\S]*needs\.cli\.result == 'success'/u);
  for (const [jobName, nextJob, asset, seed, buildStep] of [
    ["release", "windows-release", "xmatrix-macos-$arch", "xmatrix", "name: Build signed macOS apps (arm64, x64)"],
    ["windows-release", "linux-release", "xmatrix-windows-x64.exe", "xmatrix.exe", "name: Build Windows installer"],
    ["linux-release", "publish-desktop-release", "xmatrix-linux-x64", "xmatrix", "name: Build Linux packages"],
  ]) {
    const sec = job(desktopRelease, jobName, nextJob);
    const step = sec.slice(sec.indexOf("name: Fetch the signed CLI seed for the App"), sec.indexOf(buildStep));
    assert.match(step, /r2-release-store\.mjs download-directory[\s\S]*--prefix "releases\/cli-v[\s\S]*--version[\s\S]*DESKTOP_VERSION/u);
    assert.ok(step.includes(asset) && (step.includes(`'${seed}'`) || step.includes(`/${seed}"`)));
  }
  assert.match(job(desktopRelease, "release", "windows-release"), /codesign --verify --strict/u);
  const seed = desktopPkg.build.extraResources.find((e) => e.from === "resources/cli");
  assert.deepEqual(seed?.filter, ["**/*", "!.gitkeep"]);
  assert.equal(desktopPkg.build.compression, "normal");
  assert.match(desktopRelease, /--win nsis --x64[^\n]*--config\.compression=maximum/u);
  assert.equal(desktopPkg.build.dmg?.format, "ULFO");
  for (const loc of ["en", "en-US", "zh_CN", "zh-CN", "zh_TW", "zh-TW", "ja", "ko", "es"]) assert.ok(desktopPkg.build.electronLanguages.includes(loc));
  for (const excl of ["!dist/**/*.map", "!node_modules/@sentry/**", "!node_modules/prosemirror-*/**"]) assert.ok(desktopPkg.build.files.includes(excl));
  assert.ok(fs.existsSync(path.join(rootDir, "apps/desktop/resources/cli/.gitkeep")));
});

test("release-asset-handoff, android-release-assets, and configure-release-storage verify digests and retention", async () => {
  const opts = { manifestName: "release-assets.json", label: "Test" };
  const names = ["xMatrix-0.16.12-x64.exe", "xMatrix-0.16.12-x64.exe.blockmap", "latest.yml"];
  await withTempDir("xmatrix-release-handoff-", async (dir) => {
    await writeFixtureFiles(dir, Object.fromEntries(names.map((n, i) => [n, `asset-${i}`])));
    const m = await createReleaseAssetHandoff(dir, names, opts);
    assert.equal(m.schema, 1);
    assert.deepEqual(m.assets.map((a) => a.name), names);
    await assert.doesNotReject(verifyReleaseAssetHandoff(dir, names, opts));
    await assert.rejects(createReleaseAssetHandoff(dir, ["../outside.exe"], opts), /Invalid handoff asset name/u);
    await fsp.writeFile(path.join(dir, names[0]), "tamper!");
    await assert.rejects(verifyReleaseAssetHandoff(dir, names, opts), /SHA-256 mismatch/u);
    await fsp.writeFile(path.join(dir, names[0]), "asset-0");
    await fsp.writeFile(path.join(dir, "unexpected.txt"), "unexpected");
    await assert.rejects(verifyReleaseAssetHandoff(dir, names, opts), /Unexpected Test handoff contents/u);
  });

  await withTempDir("android-release-verify-", async (dir) => {
    const digest = (s) => createHash("sha256").update(s).digest("hex");
    await writeFixtureFiles(dir, {
      "xMatrix-Android-0.16.279.apk": "apk-bytes",
      "xMatrix-Android-0.16.279.aab": "aab-bytes",
      "checksums.txt": `${digest("apk-bytes")}  xMatrix-Android-0.16.279.apk\n${digest("aab-bytes")}  xMatrix-Android-0.16.279.aab\n`,
    });
    assert.deepEqual(verifyAndroidReleaseChecksums(dir), ["xMatrix-Android-0.16.279.apk", "xMatrix-Android-0.16.279.aab"]);
    fs.writeFileSync(path.join(dir, "checksums.txt"), `${"0".repeat(64)}  xMatrix-Android-0.16.279.apk\n`);
    assert.throws(() => verifyAndroidReleaseChecksums(dir), /checksum mismatch/u);
    fs.unlinkSync(path.join(dir, "xMatrix-Android-0.16.279.apk"));
    assert.throws(() => verifyAndroidReleaseChecksums(dir), /asset missing/u);
  });
  const manifest = { immutableStaticAssets: ["assets/main.js", "_astro/site.css", "static/mermaid/chunk.mjs"] };
  const webAssets = ["xmatrix-android-web-manifest.json", "index.html", "docs.html", "download.html", "login.html", "app.html", "console.html", ...manifest.immutableStaticAssets];
  for (const bundle of [false, true]) {
    const entries = webAssets.map((n) => `${bundle ? "base/" : ""}assets/xmatrix-web/${n}`);
    verifyAndroidWebEntries(entries, manifest, bundle);
    assert.throws(() => verifyAndroidWebEntries(entries.filter((n) => !n.includes("/_astro/")), manifest, bundle), /missing Web assets .*_astro/u);
    assert.throws(() => verifyAndroidWebEntries(entries, manifest, !bundle), /missing/u);
  }

  const reqs = [];
  const cfg = new Map();
  await configureReleaseStorage({
    accountId: "account",
    token: "token",
    fetchImpl: async (url, o = {}) => {
      const method = o.method || "GET";
      const pathname = new URL(url).pathname.replace("/client/v4/accounts/account/r2", "");
      reqs.push({ method, pathname });
      let result = cfg.get(pathname);
      if (pathname === "/buckets" && method === "POST") result = JSON.parse(o.body);
      else if (pathname === "/buckets" && method === "GET") result = { buckets: [] };
      else if (method === "PUT") { cfg.set(pathname, JSON.parse(o.body)); result = {}; }
      return Response.json({ success: true, result });
    },
  });
  assert.equal(reqs.filter((r) => r.method === "POST").length, 2);
  assert.equal(reqs.filter((r) => r.method === "PUT").length, 4);
  assert.deepEqual(cfg.get("/buckets/xmatrix-release-assets/lock"), RELEASE_STORAGE["xmatrix-release-assets"].lock);
  assert.equal(RELEASE_STORAGE["xmatrix-release-receipts"].lifecycle.rules[0].deleteObjectsTransition.condition.maxAge, 90 * 24 * 60 * 60);
});

test("prune-r2-release-assets and prune-actions-caches enforce retention rules", async () => {
  const now = Date.parse("2026-11-13T00:00:00Z");
  const old = new Date(now - RECENT_RELEASE_MS - 1).toISOString();
  const recent = new Date(now - RECENT_RELEASE_MS + 60_000).toISOString();
  const rel = (tag, mod = old) => [{ key: `releases/${tag}/xmatrix-linux-x64`, last_modified: mod }, { key: `releases/${tag}/xmatrix-r2-manifest.json`, last_modified: mod }];
  const pruned = (objects, opts = {}) => selectPrunableReleases({ objects, currentPrefixes: opts.currentPrefixes ?? new Set(), prunableComponents: opts.prunableComponents ?? new Set(["cli", "desktop", "android"]), now }).map((i) => i.prefix.slice("releases/".length));

  const stable = Array.from({ length: STABLE_RELEASES_KEPT + 2 }, (_, i) => `cli-v1.${i + 1}.0`);
  assert.deepEqual(pruned(stable.flatMap((t) => rel(t))), ["cli-v1.1.0", "cli-v1.2.0"]);
  assert.deepEqual(pruned([...rel("cli-v4.0.0"), ...rel("cli-v4.0.1-beta.1"), ...rel("cli-v4.0.1-beta.2"), ...rel("cli-v4.0.1-beta.3", recent), ...rel("desktop-v4.0.1-beta.1")], { currentPrefixes: new Set(["releases/cli-v4.0.1-beta.2"]) }), ["cli-v4.0.1-beta.1", "desktop-v4.0.1-beta.1"]);
  assert.deepEqual(pruned([...rel("cli-v4.0.1-beta.1"), { key: "releases/cli-v4.0.1-beta.1/parts/linux/1-2/x", last_modified: recent }]), []);
  assert.deepEqual(pruned([...rel("android-v1.0.0-beta.1"), ...rel("cli-v1.0.0-rc.1"), ...rel("cli-v1.0.0-beta.1")], { prunableComponents: new Set(["cli"]) }), ["cli-v1.0.0-beta.1"]);

  const objs = rel("cli-v1.0.0-beta.1");
  const deletes = new Map();
  const deletedKeys = await pruneR2ReleaseAssets({
    accountId: "a",
    cloudflareToken: "t",
    now,
    retryDelayMs: 0,
    fetchImpl: async (url) => {
      const m = /channels\/(\w+)\/(\w+)\.json$/u.exec(url);
      if (m) return Response.json({ component: m[1], channel: m[2] === "dev" ? "dev" : "stable", prefix: `releases/${m[1]}-v9.0.0` });
      if (url.includes("/objects?")) return Response.json({ success: true, result: objs, result_info: { is_truncated: false } });
      const seen = (deletes.get(url) ?? 0) + 1;
      deletes.set(url, seen);
      return seen === 1 ? new Response("", { status: 502 }) : Response.json({ success: true, result: {} });
    },
  });
  assert.deepEqual(deletedKeys.sort(), objs.map((o) => o.key).sort());
  assert.ok([...deletes.values()].every((c) => c === 2));

  const sha = (d) => d.repeat(40);
  const dig = (d) => d.repeat(64);
  for (const [key, family] of [
    [`kache-Linux-rust-cli-${dig("f")}-${sha("a")}`, "kache-Linux-rust-cli"],
    [`kache-cli-release-v2-macos-x64-${dig("1")}-${sha("a")}`, "kache-cli-release-v2-macos-x64"],
    ["kache-bin-Linux-X64-v2.5.1", "kache-bin-Linux-X64-v2.5.1"],
    [`web-compiler-cache-prod-${dig("3")}-${sha("c")}`, "web-compiler-cache-prod"],
    [`turbo-Linux-hub-${sha("d")}`, "turbo-Linux-hub"],
    [`codeql-trap-1-2.27.6-javascript-${sha("e")}`, "codeql-trap-1-javascript"],
    [`playwright-Linux-${dig("4")}`, `playwright-Linux-${dig("4")}`],
  ]) assert.equal(cacheFamily(key), family);

  let cid = 1;
  const c = (key, ref, created, accessed = created) => ({ id: cid++, key, ref, created_at: created, last_accessed_at: accessed, size_in_bytes: 1 });
  const cNow = Date.parse("2026-10-06T21:00:00Z");
  const cDel = (list, prs = new Set()) => cachesToDelete(list, { openPullRequests: prs, now: cNow }).map(({ cache: e, reason }) => [e.key, e.ref, reason]).sort();
  assert.deepEqual(
    cDel([
      c(`turbo-Linux-hub-${sha("a")}`, "refs/heads/main", "2026-10-06T19:00:00Z"),
      c(`turbo-Linux-hub-${sha("b")}`, "refs/heads/main", "2026-10-06T20:00:00Z"),
      c(`codeql-trap-1-2.27.5-javascript-${sha("a")}`, "refs/heads/main", "2026-10-06T17:00:00Z"),
      c(`codeql-trap-1-2.27.6-javascript-${sha("b")}`, "refs/heads/main", "2026-10-06T19:00:00Z"),
      c("pnpm-store-Linux-abc", "refs/pull/3/merge", "2026-10-06T20:00:00Z"),
      c("playwright-Linux-x", "refs/heads/main", "2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z"),
    ], new Set([4])),
    [
      [`codeql-trap-1-2.27.5-javascript-${sha("a")}`, "refs/heads/main", "superseded"],
      ["playwright-Linux-x", "refs/heads/main", "unused for three days"],
      ["pnpm-store-Linux-abc", "refs/pull/3/merge", "closed pull request"],
      [`turbo-Linux-hub-${sha("a")}`, "refs/heads/main", "superseded"],
    ],
  );
});

test("channel-release uses bounded visible document spans and never exposes Channel content", async () => {
  const chId = (i) => `08c78995-bd09-999c-6885-${String(i).padStart(12, "0")}`;
  const row = (i, count, mode = "open", title = "Confidential") => [title.padEnd(24), mode.padEnd(8), String(count).padEnd(9), "-".padEnd(24), chId(i)].join(" ");
  const body = "📝".repeat(8) + "x";
  const view = {
    text: "a".repeat(3100) + "\n" + body + "\nprivate",
    blocks: [{ start: 0, end: 3100 }, { start: 3101, end: 3118 }, { start: 3119, end: 3126 }],
  };
  const rows = [row(0, 4), row(1, 400), row(2, 510), row(3, 8100), row(4, 11), row(5, 16, "closed")];
  const selected = [];
  const cli = async (args) => {
    if (args[0] === "channels") return rows.join("\n");
    const id = args[3];
    assert.deepEqual(args, ["channel", "doc", "read", id, "--limit", "44", "--json"]);
    assert.ok([0, 1, 2, 3, 4].some(i => id === chId(i)));
    selected.push(id);
    return JSON.stringify({ channelId: id, ...view });
  };
  const shapes = await sampleChannels("abcdef01", cli);
  assert.deepEqual(shapes[1], { count: 500, lengths: [2048, 32, 16] });
  rows.reverse();
  assert.deepEqual(await sampleChannels("abcdef01", cli), shapes);
  assert.deepEqual(selected.slice(0, 4), selected.slice(4));
  assert.deepEqual(shapes.slice(1).map((s) => s.count), [500, 5000, 50_000]);
  await assert.rejects(sampleChannels("not-a-build", assert.fail), /build ID/u);
  await assert.rejects(sampleChannels("abcdef01", async () => row(2, 88, "closed")), /No usable/u);

  const sample = raw => sampleChannels("abcdef01", async args => args[0] === "channels" ? row(0, 100) : raw);
  await assert.rejects(sample("private content"), { message: "Invalid Channel document JSON. No performance evidence." });
  await assert.rejects(sample(JSON.stringify({ channelId: chId(1), ...view })), /Invalid Channel document window/u);
  const full = n => JSON.stringify({
    channelId: chId(0), text: "x".repeat(n), blocks: Array.from({ length: n }, (_, start) => ({ start, end: start + 1 })),
  });
  assert.equal((await sample(full(44)))[0].lengths.length, 44);
  await assert.rejects(sample(full(45)), /Invalid Channel document window/u);
  for (const span of [{ start: 3126, end: 9999 }, { start: 100, end: 101 }]) {
    await assert.rejects(sample(JSON.stringify({ channelId: chId(0), ...view, blocks: [...view.blocks, span] })),
      /Invalid Channel document span/u);
  }
});

test("channel-release requires enough version-specific evidence for a budget verdict", () => {
  const ver = "5.1.33-beta.8";
  const pt = { device: "phone", client: ver, receiver: "5.1.32", cache: "hit", scale: "small", samples: "1", weight: "100", p50: "1200", p95: 1200, worst: 1200, slow: 100, stalls: 1 };
  assert.equal(releaseEvidence("web", ver, [pt]).cohorts[0].status, "insufficient");
  assert.deepEqual(releaseEvidence("hub", pt.receiver, [{ ...pt, samples: 5, p50: 30, p95: 50, slow: 5 }, { ...pt, samples: 10, cache: "preload", p50: 30, p95: 51 }]).cohorts.map((c) => c.status), ["within-budget", "over-budget"]);
  assert.equal(releaseEvidence("web", ver, [{ ...pt, event: "channel_switch_waiting", stage: "context" }]).waits[0].stage, "context");
  assert.equal(releaseTag(ver), "xmatrix-v5.1.33-beta.8");
  assert.match(releaseSwitchQuery("hub", [ver]), /blob12 IN/u);
  assert.throws(() => releaseSwitchQuery("web", [ver, "bad'input"]), /version/u);
});

test("web-postdeploy-smoke and r2-release-download verify live assets, retries, deadlines, and clean failure", async (t) => {
  const sha = "a".repeat(40);
  const files = ["/assets/workspace.js", "/assets/nested/lazy.js", "/_astro/site.js", "/_astro/site.css"];
  await withTempDir("web-deployment-", async (root) => {
    await writeFixtureFiles(root, Object.fromEntries([...files, "/assets/excluded.js.map"].map((f) => [f.slice(1), "fixture"])));
    const calls = new Map();
    const overrides = new Map();
    const server = createServer((req, res) => {
      const p = req.url;
      const n = (calls.get(p) ?? 0) + 1;
      calls.set(p, n);
      if (overrides.has(p)) return overrides.get(p)(res, n);
      if (p === "/api/web-build") return res.end(JSON.stringify({ buildId: sha }));
      if (p === "/app") return res.end(`<meta name="xmatrix-build-id" content="${sha}"><script type="module" src="/assets/workspace.js"></script>`);
      if (!files.includes(p)) return res.writeHead(404).end();
      res.setHeader("content-type", p.endsWith(".css") ? "text/css" : "text/javascript; charset=utf-8");
      res.end("content");
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const origin = `http://127.0.0.1:${server.address().port}`;
    let waited = 0;
    const verify = () => verifyWebDeployment(origin, sha, { assets: pathToFileURL(root + path.sep), wait: async (ms) => { waited += ms; } });

    overrides.set("/api/web-build", (res) => res.end(JSON.stringify({ buildId: "b".repeat(40) })));
    await assert.rejects(verify, /Expected build/u);
    assert.ok(!calls.has("/app") && waited <= 90_000);
    waited = 0;
    overrides.set("/api/web-build", (res) => res.end(JSON.stringify({ buildId: waited >= 45_000 ? sha : "b".repeat(40) })));
    overrides.set(files[1], (res, n) => n === 1 ? res.writeHead(500).end() : res.writeHead(200, { "content-type": "application/javascript" }).end("export {}"));
    assert.equal(await verify(), files.length);
    assert.ok(!calls.has("/assets/excluded.js.map"));
    overrides.delete("/api/web-build");
    overrides.set("/app", (res) => res.end("<html>old</html>"));
    await assert.rejects(verify, /Expected shell/u);
    overrides.delete("/app");
    overrides.set(files[1], (res) => res.writeHead(200, { "content-type": "text/html" }).end("<html></html>"));
    await assert.rejects(verify, /lazy\.js: Unexpected asset type/u);
  });

  const withS3 = async (handler, run) => withTempDir("xmatrix-s3-dl-", async (root) => {
    const server = createServer(handler);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      await run({
        bucket: "xmatrix-release-assets",
        key: "handoffs/desktop/123/1/macos/xMatrix.dmg",
        destination: path.join(root, "artifact.dmg"),
        timeoutMs: 2_000,
        configuration: { endpoint: `http://127.0.0.1:${server.address().port}`, region: "auto", forcePathStyle: true, credentials: { accessKeyId: "a", secretAccessKey: "s" }, maxAttempts: 1 },
      });
    } finally {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
    }
  });
  const bytes = Buffer.from([0, 1, 2, 255, 10]);
  await withS3((req, res) => { res.writeHead(200, { "Content-Length": bytes.length }); res.write(bytes.subarray(0, 2)); setImmediate(() => res.end(bytes.subarray(2))); }, async (fx) => {
    assert.equal(await downloadObjectS3(fx), true);
    assert.deepEqual(await fsp.readFile(fx.destination), bytes);
  });
  for (const [code, status, missing] of [["NoSuchKey", 404, true], ["NoSuchBucket", 404, false], ["AccessDenied", 403, false], ["NoSuchKey", 403, false]]) {
    await withS3((_req, res) => { res.writeHead(status, { "Content-Type": "application/xml" }); res.end(`<Error><Code>${code}</Code></Error>`); }, async (fx) => {
      await fsp.writeFile(fx.destination, "partial");
      const p = downloadObjectS3({ ...fx, allowMissing: true });
      if (missing) assert.equal(await p, false); else await assert.rejects(p);
      await assert.rejects(fsp.readFile(fx.destination), { code: "ENOENT" });
    });
  }
  for (const phase of ["headers", "body"]) {
    await withS3((_req, res) => { if (phase === "body") { res.writeHead(200, { "Content-Length": 100 }); res.write("partial"); } }, async (fx) => {
      await assert.rejects(downloadObjectS3({ ...fx, timeoutMs: 150 }), /timed out after 150ms/u);
      await assert.rejects(fsp.readFile(fx.destination), { code: "ENOENT" });
    });
  }
  await withS3((_req, res) => { res.writeHead(200, { "Content-Length": 100 }); res.write("truncated"); setImmediate(() => res.destroy()); }, async (fx) => {
    await assert.rejects(downloadObjectS3(fx));
    await assert.rejects(fsp.readFile(fx.destination), { code: "ENOENT" });
  });
});

test("production-deployment-config and cli-release-toolchain enforce production bindings and runner parity", async () => {
  const production = resolveProfile(await loadProfile("production"), {
    CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
    XMATRIX_HYPERDRIVE_ID: "11111111111111111111111111111111",
    XMATRIX_HYPERDRIVE_SHARD_1_ID: "22222222222222222222222222222222",
    XMATRIX_PLATFORM_ADMIN_EMAILS: "admin@example.com",
    XMATRIX_PLATFORM_ADMIN_SPACE_ID: "33333333-4444-4555-8666-777777777777",
    XMATRIX_RUNTIME_LOCATION_HINT: "apac",
  });
  const renderedHub = await renderComponent("hub", production);
  const hub = parseToml(renderedHub);
  const web = JSON.parse(await renderComponent("web", production));
  const beta = JSON.parse(await renderComponent("web-beta", production));

  assert.match(production.billing.hub, /\/packages\/billing-official\/src\/index\.ts$/u);
  assert.equal(hub.alias["@xmatrix/billing"], production.billing.hub);
  assert.doesNotMatch(renderedHub, /(?:^|[-._"])test(?:[-._"]|$)/u);
  assert.equal(hub.vars.AUTH_COOKIE_DOMAIN, ".xmatrix.page");
  assert.equal(hub.vars.RATE_LIMIT_ENFORCED, "true");
  assert.equal(hub.ratelimits, undefined);
  assert.equal(hub.durable_objects.bindings.find((e) => e.name === "RELAY_REQUEST_ALLOWANCE")?.class_name, "RelayRequestAllowance");
  assert.equal(hub.analytics_engine_datasets.find((e) => e.binding === "XMATRIX_USAGE_COST_AE")?.dataset, "xmatrix_usage_cost");
  assert.deepEqual(web.routes.map((r) => r.pattern), ["xmatrix.page", "dl-origin.xmatrix.page", "xmatrix.sh"]);
  assert.deepEqual(beta.routes.map((r) => r.pattern), ["dl-origin-beta.xmatrix.page", "beta.xmatrix.sh"]);
  assert.deepEqual(beta.services, [{ binding: "XMATRIX_HUB", service: "xmatrix-hub" }]);
  assert.equal(profileEnvironment(production, "web").NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.xmatrix.page");

  const readYml = (f) => parseYaml(readRepoFile(f));
  const compilerInstalls = (steps) => steps.flatMap((s) =>
    s.if === "runner.os == 'Windows'" ? []
      : s.uses?.startsWith("dtolnay/rust-toolchain@") ? [s]
        : s.uses?.startsWith("./") ? compilerInstalls(readYml(`${s.uses}/action.yml`).runs.steps) : [],
  );
  const [ciTc] = compilerInstalls(readYml(".github/workflows/ci.yml").jobs["rust-cli"].steps);
  const [relTc] = compilerInstalls(readYml(".github/workflows/cli-build.yml").jobs.build.steps);
  const [cacheTc] = compilerInstalls(readYml(".github/workflows/cli-release-cache.yml").jobs.warm.steps);
  assert.match(ciTc.uses, /@[a-f0-9]{40}$/u);
  assert.equal(relTc.uses, ciTc.uses);
  assert.equal(cacheTc.uses, ciTc.uses);
  assert.equal(relTc.with?.toolchain, ciTc.with?.toolchain);
  assert.equal(cacheTc.with?.toolchain, ciTc.with?.toolchain);

  const cliBuildSteps = readYml(".github/workflows/cli-build.yml").jobs.build.steps;
  assert.deepEqual(cliBuildSteps.filter((s) => s.shell === "bash" && !(typeof s.if === "string" && /runner\.os\s*(?:!=\s*'Windows'|==\s*'(?:Linux|macOS)')/u.test(s.if))), []);
  assert.deepEqual(cliBuildSteps.filter((s) => s.shell === "powershell" && typeof s.run === "string" && /\bnode\s+-e\s+'[^']*"/u.test(s.run)), []);
  for (const [file, jobName] of [[".github/workflows/cli-build.yml", "build"], [".github/workflows/cli-release-cache.yml", "warm"]]) {
    const mac = readYml(file).jobs[jobName].strategy.matrix.include.filter((e) => String(e.target).includes("apple-darwin"));
    assert.equal(mac.length, 1);
    assert.match(String(mac[0].runner), /xcode-27/u);
    assert.deepEqual(String(mac[0].target).split(",").map((x) => x.trim()).sort(), ["aarch64-apple-darwin", "x86_64-apple-darwin"]);
  }
});

test("release-dependencies orders component waits, concurrency groups, and train deferral", () => {
  const scopes = [];
  for (let mask = 1; mask < 1 << COMPONENTS.length; mask += 1) {
    const items = COMPONENTS.filter((_, i) => mask & (1 << i));
    try { scopes.push(normalizeScope(items.join(",")).join(",")); } catch {}
  }
  assert.deepEqual(Object.keys(DEPENDS_ON), [...COMPONENTS]);
  for (const [c, needs] of Object.entries(DEPENDS_ON)) {
    assert.ok(releaseMinutes(c) > 0 && needs.every((n) => COMPONENTS.includes(n) && n !== c));
    assert.equal(waitsFor(c, c), true);
  }
  for (const t of ["web", "cli", "android", "ios", "cli,desktop"]) assert.equal(waitsFor(t, "hub"), true);
  for (const t of ["android", "ios", "cli,desktop"]) assert.equal(waitsFor(t, "web"), true);
  assert.equal(waitsFor("cli,desktop", "cli"), true);
  for (const [a, b] of [["hub", "web"], ["hub", "cli,desktop,android,ios"], ["web", "cli"], ["cli", "web"], ["android", "ios"], ["ios", "cli,desktop"], ["cli", "android"]]) {
    assert.equal(waitsFor(a, b), false);
  }
  for (const bad of ["", "server", "hub,server", undefined]) {
    for (const s of scopes) assert.ok(waitsFor(s, bad) && waitsFor(bad, s));
  }

  const { concurrency } = parseYaml(readRepoFile(".github/workflows/production-release.yml"));
  const expr = concurrency.group.match(/\$\{\{\s*([\s\S]*?)\s*\}\}/u)[1];
  const evalGroup = new Function("inputs", "contains", "format", `return (${expr});`);
  const group = (scope) => evalGroup({ release_scope: scope }, (v, s) => v.includes(s), (t, ...vs) => t.replace(/\{(\d+)\}/gu, (_, i) => vs[Number(i)]));
  assert.equal(concurrency["cancel-in-progress"], false);
  const recovery = parseYaml(readRepoFile(".github/workflows/production-release-recovery.yml")).jobs.unlock.concurrency.group;
  for (const s of scopes) {
    assert.equal(group(s), releaseGroup(s));
    if (s.split(",").includes("hub")) assert.equal(group(s), recovery);
    for (const l of scopes) if (group(l) === group(s)) assert.ok(waitsFor(l, s) && waitsFor(s, l));
  }
  assert.equal(releaseGroup(""), recovery);

  const now = Date.parse("2026-10-25T10:00:00Z");
  const ago = (m) => new Date(now - m * 60_000).toISOString();
  const intents = [{ id: "1", scope: ["web"] }, { id: "2", scope: ["cli"] }, { id: "3", scope: ["hub"] }];
  const deferIds = (active) => deferWaitingIntents(intents, active, now).deferred.map((i) => i.id);
  assert.ok(releaseMinutes("cli") > HOLD_MINUTES && releaseMinutes("web") <= HOLD_MINUTES);
  assert.deepEqual(deferIds([{ scope: ["cli"], startedAt: ago(1) }]), ["2"]);
  assert.deepEqual(deferIds([{ scope: ["web"], startedAt: ago(1) }]), []);
  assert.deepEqual(deferIds([{ scope: ["cli"], startedAt: ago(10) }]), []);
  assert.deepEqual(deferIds([{ scope: ["hub"], startedAt: ago(0) }]), []);
  assert.deepEqual(deferIds([{ scope: ["hub", "cli"], startedAt: ago(0) }]), ["1", "2", "3"]);
  assert.deepEqual(deferIds([{ scope: [], startedAt: undefined }]), ["1", "2", "3"]);
  assert.deepEqual(deferWaitingIntents(intents, [], now).scope, ["hub", "web", "cli"]);
});
