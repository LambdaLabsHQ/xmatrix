const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

// R2 is the transport fixture; manifest and download handlers stay real.
const objects = new Map();
function pointer(component, channel, version, files) {
  const prefix = `releases/${component}-v${version}`;
  const entries = files.map(([name, content]) => {
    const key = `${prefix}/${name}`;
    objects.set(key, content);
    return { name, key, size: Buffer.byteLength(content), sha256: createHash("sha256").update(content).digest("hex") };
  });
  objects.set(`channels/${component}/${channel}.json`, JSON.stringify({
    schemaVersion: 1, component, channel, releaseTag: `${component}-v${version}`, prefix, files: entries,
    commitSha: "a".repeat(40), runId: "123", publishedAt: "2026-11-02T13:00:00Z",
  }));
}
pointer("desktop", "stable", "3.1.0", [["latest-mac.yml", "version: 3.1.0\n"], ["latest.yml", "version: 3.1.0\n"], ["latest-linux.yml", "version: 3.1.0\n"], ["xMatrix-3.1.0-arm64.zip", "stable installer"], ["xMatrix-3.1.0-x64.AppImage", "stable appimage"], ["xMatrix-3.1.0-x64.tar.gz", "stable tarball"]]);
pointer("desktop", "dev", "3.1.1-beta.1", [["latest-mac.yml", "version: 3.1.1-beta.1\n"], ["latest.yml", "version: 3.1.1-beta.1\n"], ["latest-linux.yml", "version: 3.1.1-beta.1\n"], ["xMatrix-3.1.1-beta.1-arm64.zip", "beta installer"], ["xMatrix-3.1.1-beta.1-arm64.zip.blockmap", "beta blockmap"], ["xMatrix-3.1.1-beta.1-x64.exe", "beta installer"], ["xMatrix-3.1.1-beta.1-x64.AppImage", "beta appimage"], ["xMatrix-3.1.1-beta.1-x64.AppImage.blockmap", "beta appimage blockmap"], ["xMatrix-3.1.1-beta.1-x64.tar.gz", "beta tarball"]]);
pointer("cli", "stable", "3.1.0", [["xmatrix-linux-x64", "cli"]]);
pointer("android", "stable", "1.2.0", [["xmatrix.apk", "android"]]);
const { createNativeWebWorker } = require("../../worker/api-router.mjs");
const worker = createNativeWebWorker();
function download(url) {
  return worker.fetch(new Request(url), { RELEASE_ASSETS: {
    async get(key) {
      const content = objects.get(key);
      return content === undefined ? null : { body: new Response(content).body, size: Buffer.byteLength(content),
        httpEtag: '"fixture"', writeHttpMetadata(headers) { headers.set("content-type", "application/octet-stream"); } };
    },
  } });
}

test("stable Desktop manifests link to the exact bytes they advertise, while legacy metadata stays dev", async (t) => {
  for (const [name, path] of [["dedicated", "/api/desktop/releases/latest"], ["aggregate", "/api/releases/latest"]]) {
    await t.test(name, async () => {
      const response = await download(`https://xmatrix.sh${path}`);
      assert.equal(response.status, 200);
      const result = await response.json();
      const manifest = name === "aggregate" ? result.releases.desktop : result;
      assert.equal(manifest.version, "3.1.0");
      for (const asset of manifest.assets) {
        const fetched = await download(asset.browser_download_url);
        assert.equal(fetched.status, 200);
        const bytes = Buffer.from(await fetched.arrayBuffer());
        if (asset.name.endsWith(".yml")) assert.equal(bytes.toString(), "version: 3.1.0\n");
        assert.equal(bytes.length, asset.size);
        assert.equal(createHash("sha256").update(bytes).digest("hex"), asset.sha256);
      }
    });
  }
  const oldFeed = await download("https://xmatrix.sh/api/desktop/releases/latest-mac.yml");
  assert.equal(await oldFeed.text(), "version: 3.1.1-beta.1\n");
  for (const [alias, expected] of [
    ["/api/desktop/releases/stable/latest-x64.AppImage", "stable appimage"],
    ["/api/desktop/releases/stable/latest-x64.tar.gz", "stable tarball"],
    ["/api/desktop/releases/dev/latest-x64.AppImage", "beta appimage"],
    ["/api/desktop/releases/dev/latest-x64.tar.gz", "beta tarball"],
  ]) {
    const res = await download(`https://xmatrix.sh${alias}`);
    assert.equal(res.status, 200, alias);
    assert.equal(await res.text(), expected, alias);
  }
});


test("legacy metadata can download its beta files, while versioned stable files stay stable", async () => {
  for (const [name, expected] of [
    ["xMatrix-3.1.1-beta.1-arm64.zip", "beta installer"],
    ["xMatrix-3.1.1-beta.1-arm64.zip.blockmap", "beta blockmap"],
    ["xMatrix-3.1.1-beta.1-x64.exe", "beta installer"],
    ["xMatrix-3.1.1-beta.1-x64.AppImage", "beta appimage"],
    ["xMatrix-3.1.1-beta.1-x64.AppImage.blockmap", "beta appimage blockmap"],
    ["xMatrix-3.1.0-arm64.zip", "stable installer"],
    ["xMatrix-3.1.0-x64.AppImage", "stable appimage"],
  ]) {
    const response = await download(`https://xmatrix.sh/api/desktop/releases/${name}`);
    assert.equal(response.status, 200, name);
    assert.equal(await response.text(), expected, name);
  }
});
