#!/usr/bin/env node
import { copyFile, mkdir, readdir, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { runCliMain } from "./cli-entrypoint.mjs";
import { digestFile } from "./file-digests.mjs";

async function moveFile(source, destination) {
  try {
    await rename(source, destination);
  } catch (error) {
    if (error?.code !== "EXDEV") throw error;
    await copyFile(source, destination);
    await unlink(source);
  }
}

function updaterManifest({ version, fileName, size, sha512, releaseDate }) {
  return [
    `version: ${version}`,
    "files:",
    `  - url: ${fileName}`,
    `    sha512: ${sha512}`,
    `    size: ${size}`,
    `path: ${fileName}`,
    `sha512: ${sha512}`,
    `releaseDate: '${releaseDate}'`,
    "",
  ].join("\n");
}

export async function prepareLinuxDesktopRelease({ sourceDirectory, stageDirectory, version }) {
  if (!/^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/u.test(version)) {
    throw new Error(`Invalid desktop version: ${version}`);
  }

  const sourceRoot = path.resolve(sourceDirectory);
  const stageRoot = path.resolve(stageDirectory);
  const entries = await readdir(sourceRoot, { withFileTypes: true });
  const appImages = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".AppImage"));
  if (appImages.length !== 1) {
    throw new Error(`Expected exactly one Linux AppImage in ${sourceRoot}; found ${appImages.length}`);
  }
  const tarballs = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".tar.gz"));
  if (tarballs.length !== 1) {
    throw new Error(`Expected exactly one Linux tar.gz archive in ${sourceRoot}; found ${tarballs.length}`);
  }

  const sourceAppImage = path.join(sourceRoot, appImages[0].name);
  const sourceBlockmap = `${sourceAppImage}.blockmap`;
  const sourceTarball = path.join(sourceRoot, tarballs[0].name);
  await stat(sourceBlockmap);

  await rm(stageRoot, { recursive: true, force: true });
  await mkdir(stageRoot, { recursive: true });

  // Normalize arch naming to `x64` (electron-builder emits `x86_64` for AppImage by default)
  // so versioned filenames and blockmap lookups match the macOS/Windows desktop contract.
  const appImageName = `xMatrix-${version}-x64.AppImage`;
  const blockmapName = `${appImageName}.blockmap`;
  const tarballName = `xMatrix-${version}-x64.tar.gz`;
  const appImagePath = path.join(stageRoot, appImageName);
  const blockmapPath = path.join(stageRoot, blockmapName);
  const tarballPath = path.join(stageRoot, tarballName);

  await moveFile(sourceAppImage, appImagePath);
  await moveFile(sourceBlockmap, blockmapPath);
  await moveFile(sourceTarball, tarballPath);

  const [appImageMetadata, appImageHashes] = await Promise.all([
    stat(appImagePath),
    digestFile(appImagePath, ["sha512"]),
  ]);
  const releaseDate = new Date().toISOString();
  const latestPath = path.join(stageRoot, "latest-linux.yml");
  await writeFile(
    latestPath,
    updaterManifest({
      version,
      fileName: appImageName,
      size: appImageMetadata.size,
      sha512: appImageHashes.sha512.toString("base64"),
      releaseDate,
    }),
  );

  return [appImageName, blockmapName, tarballName, "latest-linux.yml"];
}

async function main(argv) {
  const [sourceDirectory, stageDirectory, version] = argv;
  if (!sourceDirectory || !stageDirectory || !version) {
    throw new Error(
      "Usage: node scripts/prepare-linux-desktop-release.mjs <source-directory> <stage-directory> <version>",
    );
  }
  const assets = await prepareLinuxDesktopRelease({ sourceDirectory, stageDirectory, version });
  process.stdout.write(`${JSON.stringify(assets)}\n`);
}

await runCliMain(import.meta.url, () => main(process.argv.slice(2)), { errorStack: true });
