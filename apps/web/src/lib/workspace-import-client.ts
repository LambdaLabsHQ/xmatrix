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
  readonly mediaPaths?: readonly string[];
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
      documentXml: utf8.decode(docEntry.bytes),
      relsXml: relsEntry ? utf8.decode(relsEntry.bytes) : undefined,
      mediaPrefix: relativeMediaPrefix,
      mediaFiles,
    };
  } catch {
    return null;
  }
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

  const pushEntry = async (rawPath: string, bytes: Uint8Array, zipDepth: number): Promise<void> => {
    const cleanPath = normalizeNotionPosixPath(rawPath);
    if (shouldSkipPath(cleanPath)) return;
    const lower = cleanPath.toLowerCase();

    if (lower.endsWith(".zip") && zipDepth < 2) {
      try {
        const inner = await extractZipBuffer(bytes);
        if (inner.length === 0) {
          warnings.push(`Archive "${cleanPath}" was empty`);
          return;
        }
        for (const item of inner) {
          await pushEntry(item.path, item.bytes, zipDepth + 1);
        }
        return;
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

    if (lower.endsWith(".docx") && options.docxToMarkdown) {
      const docx = await unpackDocxBytes(cleanPath, bytes, utf8);
      if (docx) {
        const mediaPaths = new Set<string>();
        const lastSlash = cleanPath.lastIndexOf("/");
        const dirPrefix = lastSlash >= 0 ? `${cleanPath.slice(0, lastSlash)}/` : "";
        for (const [mediaPath, mediaBytes] of docx.mediaFiles) {
          binaryByPath.set(mediaPath, mediaBytes);
          const relMediaPath = dirPrefix && mediaPath.startsWith(dirPrefix)
            ? mediaPath.slice(dirPrefix.length)
            : mediaPath;
          mediaPaths.add(relMediaPath);
          rawFiles.push({ path: mediaPath, bytes: mediaBytes });
        }
        const markdown = options.docxToMarkdown({
          documentXml: docx.documentXml,
          relsXml: docx.relsXml,
          mediaPrefix: docx.mediaPrefix,
          mediaPaths: [...mediaPaths],
        });
        rawFiles.push({
          path: cleanPath.replace(/\.docx$/iu, ".md"),
          text: markdown,
        });
        return;
      }
      warnings.push(`Could not parse "${cleanPath}" as a Word/Google Docs .docx file; kept as attachment`);
    }

    if (TEXT_EXTENSION_RE.test(cleanPath)) {
      rawFiles.push({ path: cleanPath, text: utf8.decode(bytes), bytes });
      return;
    }

    rawFiles.push({ path: cleanPath, bytes });
    binaryByPath.set(cleanPath, bytes);
  };

  for (const file of files) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath?.trim();
    const path = rel || file.name;
    const bytes = new Uint8Array(await file.arrayBuffer());
    await pushEntry(path, bytes, 0);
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
