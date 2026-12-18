import { copyFile, mkdir, open, readdir, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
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

/**
 * Reads the trailing deflate-raw blockmap byte length embedded by
 * electron-builder in AppImage files (4-byte big-endian UInt32 at EOF).
 * Returns undefined if the file carries no valid embedded blockmap.
 */
async function readEmbeddedBlockMapSize(filePath, fileSize) {
  if (fileSize <= 4) return undefined;
  const handle = await open(filePath, "r");
  try {
    const sizeBuf = Buffer.allocUnsafe(4);
    await handle.read(sizeBuf, 0, 4, fileSize - 4);
    const blockMapSize = sizeBuf.readUInt32BE(0);
    if (blockMapSize === 0 || blockMapSize > fileSize - 4 || blockMapSize > 16 * 1024 * 1024) {
      return undefined;
    }
    const payload = Buffer.allocUnsafe(blockMapSize);
    await handle.read(payload, 0, blockMapSize, fileSize - 4 - blockMapSize);
    const parsed = JSON.parse(inflateRawSync(payload).toString("utf8"));
    return parsed && typeof parsed === "object" && Array.isArray(parsed.files) ? blockMapSize : undefined;
  } catch {
    return undefined;
  } finally {
    await handle.close();
  }
}

function formatSingleFileUpdaterManifest({ version, fileName, size, sha512, blockMapSize, releaseDate }) {
  return [
    `version: ${version}`,
    "files:",
    `  - url: ${fileName}`,
    `    sha512: ${sha512}`,
    `    size: ${size}`,
    ...(blockMapSize ? [`    blockMapSize: ${blockMapSize}`] : []),
    `path: ${fileName}`,
    `sha512: ${sha512}`,
    `releaseDate: '${releaseDate}'`,
    "",
  ].join("\n");
}

/**
 * Stages a single-architecture desktop installer, its sidecar or embedded
 * blockmap, optional extra files (such as a Linux tarball), and its
 * `electron-updater` YAML manifest.
 */
export async function stageSinglePlatformDesktopRelease({
  sourceDirectory,
  stageDirectory,
  version,
  primary,
  extras = [],
  manifestName,
  embeddedBlockmap = false,
}) {
  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`Invalid desktop version: ${version}`);
  }

  const sourceRoot = path.resolve(sourceDirectory);
  const stageRoot = path.resolve(stageDirectory);
  const entries = await readdir(sourceRoot, { withFileTypes: true });

  const sourcePrimary = findSingleFile(entries, primary.match, primary.label, sourceRoot);
  const sourceBlockmap = `${sourcePrimary}.blockmap`;
  if (!embeddedBlockmap) {
    await stat(sourceBlockmap);
  }

  const resolvedExtras = extras.map((extra) => ({
    source: findSingleFile(entries, extra.match, extra.label, sourceRoot),
    name: extra.targetName(version),
  }));

  await rm(stageRoot, { recursive: true, force: true });
  await mkdir(stageRoot, { recursive: true });

  const primaryName = primary.targetName(version);
  const primaryPath = path.join(stageRoot, primaryName);
  await moveFile(sourcePrimary, primaryPath);
  const stagedNames = [primaryName];
  if (!embeddedBlockmap) {
    const blockmapName = `${primaryName}.blockmap`;
    await moveFile(sourceBlockmap, path.join(stageRoot, blockmapName));
    stagedNames.push(blockmapName);
  }

  for (const extra of resolvedExtras) {
    await moveFile(extra.source, path.join(stageRoot, extra.name));
    stagedNames.push(extra.name);
  }

  const [primaryMetadata, primaryHashes] = await Promise.all([
    stat(primaryPath),
    digestFile(primaryPath, ["sha512"]),
  ]);
  const blockMapSize = embeddedBlockmap
    ? await readEmbeddedBlockMapSize(primaryPath, primaryMetadata.size)
    : undefined;
  await writeFile(
    path.join(stageRoot, manifestName),
    formatSingleFileUpdaterManifest({
      version,
      fileName: primaryName,
      size: primaryMetadata.size,
      sha512: primaryHashes.sha512.toString("base64"),
      blockMapSize,
      releaseDate: new Date().toISOString(),
    }),
  );
  stagedNames.push(manifestName);

  return stagedNames;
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
