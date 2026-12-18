import { deflateRawSync } from "node:zlib";
import { assert, fs, os, path, test } from "./script-test-fixture.mjs";
import { prepareLinuxDesktopRelease } from "./prepare-linux-desktop-release.mjs";

function makeEmbeddedAppImage() {
  const body = Buffer.from("appimage-payload");
  const blockmap = deflateRawSync(Buffer.from(JSON.stringify({ version: "2", files: [] })));
  const trailer = Buffer.alloc(4);
  trailer.writeUInt32BE(blockmap.length, 0);
  return { bytes: Buffer.concat([body, blockmap, trailer]), blockMapSize: blockmap.length };
}

function makeTempBuildDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-linux-stage-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, "in");
  fs.mkdirSync(input);
  const { bytes, blockMapSize } = makeEmbeddedAppImage();
  // electron-builder emits x86_64 for Linux AppImage with an embedded blockmap (no sidecar .blockmap).
  fs.writeFileSync(path.join(input, "xMatrix-5.1.28-x86_64.AppImage"), bytes);
  fs.writeFileSync(path.join(input, "xMatrix-5.1.28-x64.tar.gz"), "tarball-bytes");
  return { sourceDirectory: input, stageDirectory: path.join(dir, "out"), blockMapSize };
}

test("stages normalized Linux x64 assets with embedded blockMapSize in latest-linux.yml", async (t) => {
  const { blockMapSize, ...dirs } = makeTempBuildDir(t);
  const staged = await prepareLinuxDesktopRelease({ ...dirs, version: "5.1.28" });
  assert.deepEqual(staged, [
    "xMatrix-5.1.28-x64.AppImage",
    "xMatrix-5.1.28-x64.tar.gz",
    "latest-linux.yml",
  ]);
  const manifest = fs.readFileSync(path.join(dirs.stageDirectory, "latest-linux.yml"), "utf8");
  assert.ok(manifest.includes("url: xMatrix-5.1.28-x64.AppImage"));
  assert.ok(manifest.includes("path: xMatrix-5.1.28-x64.AppImage"));
  assert.ok(manifest.includes(`blockMapSize: ${blockMapSize}`));
});

test("rejects duplicate Linux AppImage outputs", async (t) => {
  const dirs = makeTempBuildDir(t);
  fs.writeFileSync(path.join(dirs.sourceDirectory, "extra.AppImage"), "dup");
  await assert.rejects(
    prepareLinuxDesktopRelease({ ...dirs, version: "5.1.28" }),
    /Expected exactly one Linux AppImage/u,
  );
});
