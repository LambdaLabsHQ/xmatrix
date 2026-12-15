import {
  normalizeNotionPosixPath,
  parseNotionExportEntries,
  WORKSPACE_IMPORT_SOURCES,
  type ParsedWorkspaceImport,
  type WorkspaceImportRawFile,
  type WorkspaceImportSourceId,
} from "@xmatrix/protocol";
import { extractZipBuffer, unpackNotionZipFiles } from "./notion-zip-reader";

const MAX_IMPORT_ENTRIES = 12_000;
const MAX_IMPORT_BYTES = 512 * 1024 * 1024;
const TEXT_EXTENSION_RE = /\.(?:md|markdown|txt|csv|tsv|html|htm|enex|xml|json|jsonl|ndjson|yaml|yml)$/iu;
const SKIPPED_SEGMENT_RE = /^(?:__MACOSX|\.DS_Store|\.git)$/u;

export interface WorkspaceImportPreview {
  readonly sourceId: WorkspaceImportSourceId;
  readonly sourceLabel: string;
  readonly parsed: ParsedWorkspaceImport;
  readonly binaryByPath: ReadonlyMap<string, Uint8Array>;
  readonly warnings: readonly string[];
  readonly workspaceName: string;
  readonly pageCount: number;
  readonly databaseCount: number;
  readonly assetCount: number;
  readonly sampleTitles: readonly string[];
}

export interface WorkspaceImportDocxPackage {
  readonly path: string;
  readonly pageDir: string;
  readonly documentXml: string;
  readonly relsXml?: string;
  readonly mediaPrefix: string;
  readonly mediaFiles: ReadonlyMap<string, Uint8Array>;
}

export type WorkspaceSourceParserMap = Partial<
  Record<
    WorkspaceImportSourceId,
    (files: readonly WorkspaceImportRawFile[], defaultWorkspaceName: string) => ParsedWorkspaceImport
  >
>;

export type DocxMarkdownConverter = (input: {
  readonly documentXml: string;
  readonly relsXml?: string;
  readonly mediaPrefix?: string;
  readonly pageDir?: string;
  readonly mediaPaths?: ReadonlySet<string> | readonly string[];
}) => string;

function defaultWorkspaceNameFromFiles(files: readonly File[], fallback: string): string {
  const first = files[0];
  if (!first) return fallback;
  const rel = (first as File & { webkitRelativePath?: string }).webkitRelativePath?.trim();
  if (rel && rel.includes("/")) {
    const root = rel.split("/")[0]?.trim();
    if (root) return root;
  }
  const stripped = first.name
    .replace(/\.(?:zip|enex|docx|json|jsonl|csv|html|htm|md|markdown|txt|sqlite|sqlite3|db)$/iu, "")
    .replace(/-Part-\d+$/iu, "")
    .trim();
  return stripped || fallback;
}

function shouldSkipPath(cleanPath: string): boolean {
  if (!cleanPath) return true;
  return cleanPath.split("/").some((segment) => SKIPPED_SEGMENT_RE.test(segment));
}

async function unpackDocxBytes(
  cleanPath: string,
  bytes: Uint8Array,
  utf8: TextDecoder,
): Promise<WorkspaceImportDocxPackage | null> {
  try {
    const extracted = await extractZipBuffer(bytes);
    const byLower = new Map(extracted.map((entry) => [entry.path.toLowerCase(), entry]));
    const docEntry = byLower.get("word/document.xml");
    if (!docEntry) return null;
    const relsEntry = byLower.get("word/_rels/document.xml.rels");
    const lastSlash = cleanPath.lastIndexOf("/");
    const dirPrefix = lastSlash >= 0 ? cleanPath.slice(0, lastSlash) : "";
    const fileBase = (lastSlash >= 0 ? cleanPath.slice(lastSlash + 1) : cleanPath).replace(/\.docx$/iu, "");
    const relativeMediaPrefix = `${fileBase}__media`;
    const storageMediaPrefix = dirPrefix ? `${dirPrefix}/${relativeMediaPrefix}` : relativeMediaPrefix;
    const mediaFiles = new Map<string, Uint8Array>();
    for (const entry of extracted) {
      if (entry.path.toLowerCase().startsWith("word/media/")) {
        const sub = entry.path.slice("word/".length);
        mediaFiles.set(`${storageMediaPrefix}/${sub}`, entry.bytes);
      }
    }
    return {
      path: cleanPath,
      pageDir: dirPrefix,
      documentXml: utf8.decode(docEntry.bytes),
      relsXml: relsEntry ? utf8.decode(relsEntry.bytes) : undefined,
      mediaPrefix: storageMediaPrefix,
      mediaFiles,
    };
  } catch {
    return null;
  }
}

interface UnpackedInputBucket {
  readonly isZip: boolean;
  readonly archiveStem: string;
  readonly entries: Array<{ path: string; bytes: Uint8Array }>;
}

function disambiguateFilePath(path: string, seenLower: Set<string>): string {
  if (!seenLower.has(path.toLowerCase())) return path;
  const slash = path.lastIndexOf("/");
  const dir = slash >= 0 ? path.slice(0, slash + 1) : "";
  const file = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = file.lastIndexOf(".");
  const stem = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot) : "";
  let n = 2;
  let candidate = `${dir}${stem} (${n})${ext}`;
  while (seenLower.has(candidate.toLowerCase())) {
    n++;
    candidate = `${dir}${stem} (${n})${ext}`;
  }
  return candidate;
}

/**
 * Unpacks browser `File` objects (direct files, folders with `webkitRelativePath`,
 * `.zip` archives, and `.docx` OOXML containers) into normalized `WorkspaceImportRawFile`
 * entries plus a binary attachment map.
 */
export async function unpackWorkspaceImportFiles(
  files: readonly File[],
  options: {
    readonly docxToMarkdown?: DocxMarkdownConverter;
  } = {},
): Promise<{
  readonly rawFiles: readonly WorkspaceImportRawFile[];
  readonly binaryByPath: Map<string, Uint8Array>;
  readonly warnings: string[];
}> {
  const rawFiles: WorkspaceImportRawFile[] = [];
  const binaryByPath = new Map<string, Uint8Array>();
  const warnings: string[] = [];
  const utf8 = new TextDecoder("utf-8", { fatal: false });
  const stats = { count: 0, totalBytes: 0 };

  const collectEntries = async (
    rawPath: string,
    bytes: Uint8Array,
    zipDepth: number,
    target: Array<{ path: string; bytes: Uint8Array }>,
  ): Promise<boolean> => {
    const cleanPath = normalizeNotionPosixPath(rawPath);
    if (shouldSkipPath(cleanPath)) return false;
    const lower = cleanPath.toLowerCase();

    if (lower.endsWith(".zip") && zipDepth < 2) {
      try {
        const inner = await extractZipBuffer(bytes);
        if (inner.length === 0) {
          warnings.push(`Archive "${cleanPath}" was empty`);
          return true;
        }
        for (const item of inner) {
          await collectEntries(item.path, item.bytes, zipDepth + 1, target);
        }
        return true;
      } catch (err) {
        warnings.push(
          `Kept "${cleanPath}" as binary attachment (${err instanceof Error ? err.message : "invalid zip"})`,
        );
      }
    }

    stats.count++;
    stats.totalBytes += bytes.byteLength;
    if (stats.count > MAX_IMPORT_ENTRIES) {
      throw new Error(`Import exceeds the ${MAX_IMPORT_ENTRIES} file safety limit`);
    }
    if (stats.totalBytes > MAX_IMPORT_BYTES) {
      throw new Error("Import exceeds the 512 MiB unpacked safety limit");
    }
    target.push({ path: cleanPath, bytes });
    return false;
  };

  // Phase 1: unpack each top-level input into its own bucket so multi-ZIP collisions can be detected.
  const buckets: UnpackedInputBucket[] = [];
  for (const file of files) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath?.trim();
    const path = rel || file.name;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entries: Array<{ path: string; bytes: Uint8Array }> = [];
    const isZip = await collectEntries(path, bytes, 0, entries);
    const stem = file.name.replace(/\.zip$/iu, "").trim() || "archive";
    buckets.push({ isZip, archiveStem: stem, entries });
  }

  // Phase 2: if any path appears in multiple inputs, namespace colliding ZIPs by archive stem
  // so sibling README.md / photo.png / Delivery.docx files never overwrite each other.
  const pathBucketCount = new Map<string, number>();
  for (const bucket of buckets) {
    const bucketUnique = new Set(bucket.entries.map((entry) => entry.path.toLowerCase()));
    for (const lowerPath of bucketUnique) {
      pathBucketCount.set(lowerPath, (pathBucketCount.get(lowerPath) ?? 0) + 1);
    }
  }
  const usedZipPrefixes = new Set<string>();
  const seenFinalPaths = new Set<string>();

  for (const bucket of buckets) {
    const hasCollision = bucket.entries.some((entry) => (pathBucketCount.get(entry.path.toLowerCase()) ?? 0) > 1);
    let zipPrefix = "";
    if (bucket.isZip && hasCollision) {
      let candidate = normalizeNotionPosixPath(bucket.archiveStem) || "archive";
      let n = 2;
      while (usedZipPrefixes.has(candidate.toLowerCase())) {
        candidate = `${normalizeNotionPosixPath(bucket.archiveStem) || "archive"} (${n})`;
        n++;
      }
      usedZipPrefixes.add(candidate.toLowerCase());
      zipPrefix = candidate;
    }

    for (const entry of bucket.entries) {
      const candidatePath = zipPrefix ? `${zipPrefix}/${entry.path}` : entry.path;
      const cleanPath = disambiguateFilePath(candidatePath, seenFinalPaths);
      seenFinalPaths.add(cleanPath.toLowerCase());
      const lower = cleanPath.toLowerCase();

      if (lower.endsWith(".docx") && options.docxToMarkdown) {
        const docx = await unpackDocxBytes(cleanPath, entry.bytes, utf8);
        if (docx) {
          const mediaPaths: string[] = [];
          for (const [mediaPath, mediaBytes] of docx.mediaFiles) {
            binaryByPath.set(mediaPath, mediaBytes);
            mediaPaths.push(mediaPath);
            rawFiles.push({ path: mediaPath, bytes: mediaBytes });
          }
          const markdown = options.docxToMarkdown({
            documentXml: docx.documentXml,
            relsXml: docx.relsXml,
            mediaPrefix: docx.mediaPrefix,
            pageDir: docx.pageDir,
            mediaPaths,
          });
          // Keep original `.docx` path as unique identifier and link alias so
          // `Delivery.docx` and `Delivery.md` selected together never collide.
          rawFiles.push({
            path: cleanPath,
            text: markdown,
          });
          continue;
        }
        warnings.push(`Could not parse "${cleanPath}" as a Word/Google Docs .docx file; kept as attachment`);
      }

      if (TEXT_EXTENSION_RE.test(cleanPath)) {
        rawFiles.push({ path: cleanPath, text: utf8.decode(entry.bytes), bytes: entry.bytes });
        // Retain original bytes for text formats (e.g. .csv, .txt) that may be linked as attachments.
        binaryByPath.set(cleanPath, entry.bytes);
        continue;
      }

      rawFiles.push({ path: cleanPath, bytes: entry.bytes });
      binaryByPath.set(cleanPath, entry.bytes);
    }
  }

  return { rawFiles, binaryByPath, warnings };
}

export function workspaceImportSourceLabel(sourceId: WorkspaceImportSourceId): string {
  return WORKSPACE_IMPORT_SOURCES.find((source) => source.id === sourceId)?.label ?? sourceId;
}

/**
 * Unpacks and runs a read-only preview parse for any supported workspace import source.
 * Creates ZERO Spaces and writes ZERO pages.
 */
export async function previewWorkspaceImportFiles(
  sourceId: WorkspaceImportSourceId,
  files: readonly File[],
  parsers: WorkspaceSourceParserMap = {},
  docxToMarkdown?: DocxMarkdownConverter,
): Promise<WorkspaceImportPreview> {
  const sourceLabel = workspaceImportSourceLabel(sourceId);
  const defaultName = defaultWorkspaceNameFromFiles(files, `${sourceLabel} Workspace`);

  if (sourceId === "notion") {
    const unpacked = await unpackNotionZipFiles(files);
    const notionParsed = parseNotionExportEntries(unpacked.entries, defaultName);
    if (notionParsed.pages.length === 0) {
      throw new Error("No Markdown or CSV pages were found in the Notion export");
    }
    const parsed: ParsedWorkspaceImport = {
      ...notionParsed,
      sourceId: "notion",
      warnings: unpacked.warnings,
    };
    const databaseCount = parsed.pages.filter((page) => page.sourceKind === "database").length;
    return {
      sourceId,
      sourceLabel,
      parsed,
      binaryByPath: unpacked.binaryByPath,
      warnings: unpacked.warnings,
      workspaceName: parsed.workspaceName,
      pageCount: parsed.pages.length - databaseCount,
      databaseCount,
      assetCount: parsed.assetPaths.length,
      sampleTitles: parsed.pages.slice(0, 6).map((page) => page.title),
    };
  }

  const parser = parsers[sourceId];
  if (!parser) {
    throw new Error(`${sourceLabel} parser is not registered`);
  }

  const { rawFiles, binaryByPath, warnings } = await unpackWorkspaceImportFiles(files, {
    docxToMarkdown: sourceId === "docs" ? docxToMarkdown : undefined,
  });
  const parsed = parser(rawFiles, defaultName);
  if (parsed.pages.length === 0) {
    throw new Error(`No importable pages were found in the ${sourceLabel} export`);
  }

  const mergedBinaries = new Map<string, Uint8Array>(binaryByPath);
  if (parsed.extractedBinaries) {
    for (const [assetPath, bytes] of parsed.extractedBinaries) {
      mergedBinaries.set(assetPath, bytes);
    }
  }
  const allWarnings = [...warnings, ...(parsed.warnings ?? [])];
  const databaseCount = parsed.pages.filter((page) => page.sourceKind === "database").length;
  return {
    sourceId,
    sourceLabel,
    parsed,
    binaryByPath: mergedBinaries,
    warnings: allWarnings,
    workspaceName: parsed.workspaceName || defaultName,
    pageCount: parsed.pages.length - databaseCount,
    databaseCount,
    assetCount: parsed.assetPaths.length,
    sampleTitles: parsed.pages.slice(0, 6).map((page) => page.title),
  };
}
