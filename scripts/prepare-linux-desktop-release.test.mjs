import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { prepareLinuxDesktopRelease } from "./prepare-linux-desktop-release.mjs";

async function withBuild(run) {
  const root = await mkdtemp(path.join(os.tmpdir(), "xmatrix-linux-release-"));
  const sourceDirectory = path.join(root, "build");
  const stageDirectory = path.join(root, "stage");
  try {
    await mkdir(sourceDirectory);
    // electron-builder emits x86_64 for Linux AppImage by default; verify normalization to x64.
    await writeFile(path.join(sourceDirectory, "xMatrix-5.1.28-x86_64.AppImage"), "appimage-bytes");
    await writeFile(path.join(sourceDirectory, "xMatrix-5.1.28-x86_64.AppImage.blockmap"), "blockmap-bytes");
    await writeFile(path.join(sourceDirectory, "xMatrix-5.1.28.tar.gz"), "tarball-bytes");
    await run({ sourceDirectory, stageDirectory });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("stages normalized Linux x64 assets with latest-linux.yml", async () => {
  await withBuild(async ({ sourceDirectory, stageDirectory }) => {
    const assets = await prepareLinuxDesktopRelease({ sourceDirectory, stageDirectory, version: "5.1.28" });
    assert.deepEqual(assets, [
      "xMatrix-5.1.28-x64.AppImage",
      "xMatrix-5.1.28-x64.AppImage.blockmap",
      "xMatrix-5.1.28-x64.tar.gz",
      "latest-linux.yml",
    ]);
    assert.deepEqual((await readdir(stageDirectory)).sort(), [...assets].sort());
    const updater = await readFile(path.join(stageDirectory, "latest-linux.yml"), "utf8");
    assert.match(updater, /version: 5\.1\.28/u);
    assert.match(updater, /url: xMatrix-5\.1\.28-x64\.AppImage/u);
    assert.match(updater, /path: xMatrix-5\.1\.28-x64\.AppImage/u);
  });
});

test("rejects missing or duplicate Linux AppImage outputs", async () => {
  await withBuild(async ({ sourceDirectory, stageDirectory }) => {
    await writeFile(path.join(sourceDirectory, "extra.AppImage"), "other");
    await assert.rejects(
      prepareLinuxDesktopRelease({ sourceDirectory, stageDirectory, version: "5.1.28" }),
      /Expected exactly one Linux AppImage/u,
    );
  });
});
