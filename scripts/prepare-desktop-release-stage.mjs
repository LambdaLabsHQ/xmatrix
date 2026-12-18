import { copyFile, mkdir, readdir, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { runCliMain } from "./cli-entrypoint.mjs";
import { digestFile } from "./file-digests.mjs";

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/u;

async function moveFile(source, destination) {
  try {
    await rename(source, destination);
  } catch (error) {
    if (error?.code !== "EXDEV") throw error;
    await copyFile(source, destination);
    await unlink(source);
  }
}

function findSingleFile(entries, predicate, label, sourceRoot) {
  const matches = entries.filter((entry) => entry.isFile() && predicate(entry.name));
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one ${label} in ${sourceRoot}; found ${matches.length}`);
  }
  return path.join(sourceRoot, matches[0].name);
}

function formatSingleFileUpdaterManifest({ version, fileName, size, sha512, releaseDate }) {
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

/**
 * Stages a single-architecture desktop installer + blockmap, optional extra
 * files (such as a Linux tarball), and its `electron-updater` YAML manifest.
 */
export async function stageSinglePlatformDesktopRelease({
  sourceDirectory,
  stageDirectory,
  version,
  primary,
  extras = [],
  manifestName,
}) {
  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`Invalid desktop version: ${version}`);
  }

  const sourceRoot = path.resolve(sourceDirectory);
  const stageRoot = path.resolve(stageDirectory);
  const entries = await readdir(sourceRoot, { withFileTypes: true });

  const sourcePrimary = findSingleFile(entries, primary.match, primary.label, sourceRoot);
  const sourceBlockmap = `${sourcePrimary}.blockmap`;
  await stat(sourceBlockmap);

  const resolvedExtras = extras.map((extra) => ({
    source: findSingleFile(entries, extra.match, extra.label, sourceRoot),
    name: extra.targetName(version),
  }));

  await rm(stageRoot, { recursive: true, force: true });
  await mkdir(stageRoot, { recursive: true });

  const primaryName = primary.targetName(version);
  const blockmapName = `${primaryName}.blockmap`;
  const primaryPath = path.join(stageRoot, primaryName);
  await moveFile(sourcePrimary, primaryPath);
  await moveFile(sourceBlockmap, path.join(stageRoot, blockmapName));

  for (const extra of resolvedExtras) {
    await moveFile(extra.source, path.join(stageRoot, extra.name));
  }

  const [primaryMetadata, primaryHashes] = await Promise.all([
    stat(primaryPath),
    digestFile(primaryPath, ["sha512"]),
  ]);
  await writeFile(
    path.join(stageRoot, manifestName),
    formatSingleFileUpdaterManifest({
      version,
      fileName: primaryName,
      size: primaryMetadata.size,
      sha512: primaryHashes.sha512.toString("base64"),
      releaseDate: new Date().toISOString(),
    }),
  );

  return [primaryName, blockmapName, ...resolvedExtras.map((extra) => extra.name), manifestName];
}

export async function runPrepareDesktopReleaseCli(moduleUrl, scriptPath, prepare) {
  await runCliMain(
    moduleUrl,
    async () => {
      const [sourceDirectory, stageDirectory, version] = process.argv.slice(2);
      if (!sourceDirectory || !stageDirectory || !version) {
        throw new Error(`Usage: node ${scriptPath} <source-directory> <stage-directory> <version>`);
      }
      const assets = await prepare({ sourceDirectory, stageDirectory, version });
      process.stdout.write(`${JSON.stringify(assets)}\n`);
    },
    { errorStack: true },
  );
}
