import { normalizeNotionPosixPath, type NotionExportFileEntry } from "@xmatrix/protocol";

/**
 * Pure client-side ZIP reader for Notion Markdown & CSV exports.
 * Supports:
 * - Stored (method 0) and Deflate (method 8 via `DecompressionStream("deflate-raw")`)
 * - Full UTF-8 filenames (Chinese / Japanese / Korean / emoji)
 * - Notion's nested multi-part ZIP format (outer `.zip` containing `Part-1.zip`, `Part-2.zip`...)
 * - Direct multi-file selection (`Part-1.zip` + `Part-2.zip`)
 */

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const MAX_NESTED_ZIP_DEPTH = 3;
const MAX_ENTRIES = 12_000;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 512 * 1024 * 1024;
const EXPORT_WRAPPER_DIR = /^(?:Export-[0-9a-f-]+|ExportBlock-[0-9a-f-]+)(?:-Part-\d+)?$/iu;

export interface UnpackedNotionExport {
  readonly entries: readonly NotionExportFileEntry[];
  readonly binaryByPath: ReadonlyMap<string, Uint8Array>;
  readonly warnings: readonly string[];
  readonly zipCount: number;
}

function readUint16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function readUint32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function findEocdOffset(bytes: Uint8Array): number {
  const minOffset = Math.max(0, bytes.byteLength - 65_557);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (readUint32(view, i) === EOCD_SIGNATURE) {
      const commentLen = readUint16(view, i + 20);
      if (i + 22 + commentLen === bytes.byteLength) return i;
    }
  }
  return -1;
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser does not support DecompressionStream for ZIP unpacking");
  }
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  void writer.write(new Uint8Array(compressed)).then(() => writer.close(), () => {});
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

export interface RawZipFile {
  readonly path: string;
  readonly bytes: Uint8Array;
}

export async function extractZipBuffer(bytes: Uint8Array): Promise<RawZipFile[]> {
  const eocdOffset = findEocdOffset(bytes);
  if (eocdOffset < 0) throw new Error("Not a valid ZIP archive (missing End of Central Directory)");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const cdSize = readUint32(view, eocdOffset + 12);
  const cdOffset = readUint32(view, eocdOffset + 16);
  const cdEnd = cdOffset + cdSize;
  if (cdEnd > bytes.byteLength) throw new Error("Corrupted ZIP central directory");

  const decoder = new TextDecoder("utf-8", { fatal: false });
  const files: RawZipFile[] = [];
  let offset = cdOffset;

  while (offset + 46 <= cdEnd) {
    if (readUint32(view, offset) !== CD_SIGNATURE) break;
    const method = readUint16(view, offset + 10);
    const compressedSize = readUint32(view, offset + 20);
    const nameLen = readUint16(view, offset + 28);
    const extraLen = readUint16(view, offset + 30);
    const commentLen = readUint16(view, offset + 32);
    const localHeaderOffset = readUint32(view, offset + 42);

    const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLen);
    const rawName = decoder.decode(nameBytes);
    offset += 46 + nameLen + extraLen + commentLen;

    if (rawName.endsWith("/")) continue;
    const cleanPath = normalizeNotionPosixPath(rawName);
    if (!cleanPath || cleanPath.split("/").some((seg) => seg === "__MACOSX" || seg === ".DS_Store")) continue;

    if (localHeaderOffset + 30 > bytes.byteLength || readUint32(view, localHeaderOffset) !== LOCAL_SIGNATURE) {
      throw new Error(`Corrupted ZIP entry header for ${cleanPath}`);
    }
    const localNameLen = readUint16(view, localHeaderOffset + 26);
    const localExtraLen = readUint16(view, localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.byteLength) throw new Error(`Truncated ZIP entry payload for ${cleanPath}`);

    const compressed = bytes.subarray(dataStart, dataEnd);
    let data: Uint8Array;
    if (method === 0) {
      data = compressed.slice();
    } else if (method === 8) {
      data = await inflateRaw(compressed);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for ${cleanPath}`);
    }
    files.push({ path: cleanPath, bytes: data });
  }
  return files;
}

function stripExportWrapperPrefix(files: readonly RawZipFile[]): RawZipFile[] {
  if (files.length === 0) return [];
  const topSegments = new Set(files.map((f) => f.path.split("/")[0]!));
  if (topSegments.size === 1) {
    const sole = [...topSegments][0]!;
    if (EXPORT_WRAPPER_DIR.test(sole) && files.every((f) => f.path.includes("/"))) {
      return files.map((f) => ({ path: f.path.slice(sole.length + 1), bytes: f.bytes }));
    }
  }
  return [...files];
}

/**
 * Unpacks one or more Notion export `.zip` archives (including nested multi-part ZIPs) into
 * unified Markdown/CSV text entries and a binary attachment map.
 */
export async function unpackNotionZipBuffers(
  archives: readonly { readonly name: string; readonly bytes: Uint8Array }[],
): Promise<UnpackedNotionExport> {
  const entriesByPath = new Map<string, NotionExportFileEntry>();
  const binaryByPath = new Map<string, Uint8Array>();
  const warnings: string[] = [];
  const state = { totalBytes: 0, totalFiles: 0, zipCount: 0 };
  const utf8 = new TextDecoder("utf-8", { fatal: false });

  const processZip = async (archiveName: string, bytes: Uint8Array, depth: number): Promise<void> => {
    state.zipCount++;
    const extracted = stripExportWrapperPrefix(await extractZipBuffer(bytes));
    for (const file of extracted) {
      const lower = file.path.toLowerCase();
      if (lower.endsWith(".zip") && depth < MAX_NESTED_ZIP_DEPTH) {
        try {
          await processZip(file.path, file.bytes, depth + 1);
          continue;
        } catch (error) {
          // Not a nested Notion part zip — keep as a regular binary attachment!
          warnings.push(
            `Kept "${file.path}" as binary attachment (${error instanceof Error ? error.message : "not a Notion zip"})`,
          );
        }
      }
      state.totalFiles++;
      state.totalBytes += file.bytes.byteLength;
      if (state.totalFiles > MAX_ENTRIES) {
        throw new Error(`Notion export exceeds the ${MAX_ENTRIES} file safety limit`);
      }
      if (state.totalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
        throw new Error("Notion export exceeds the 512 MiB unpacked safety limit");
      }
      if (/\.(?:md|markdown|csv)$/iu.test(file.path)) {
        entriesByPath.set(file.path.toLowerCase(), {
          path: file.path,
          text: utf8.decode(file.bytes),
        });
      } else {
        entriesByPath.set(file.path.toLowerCase(), { path: file.path });
        binaryByPath.set(file.path, file.bytes);
      }
    }
    if (extracted.length === 0) {
      warnings.push(`Archive "${archiveName}" was empty`);
    }
  };

  for (const archive of archives) {
    await processZip(archive.name, archive.bytes, 0);
  }

  return {
    entries: [...entriesByPath.values()],
    binaryByPath,
    warnings,
    zipCount: state.zipCount,
  };
}

/** Convenience wrapper accepting browser `File` objects. */
export async function unpackNotionZipFiles(files: readonly File[]): Promise<UnpackedNotionExport> {
  const archives = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );
  return unpackNotionZipBuffers(archives);
}
