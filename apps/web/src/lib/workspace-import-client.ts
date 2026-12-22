import * as rlm from "#mbt/relay_and_lib_models";
import {
  normalizeNotionPosixPath, parseNotionExportEntries, WORKSPACE_IMPORT_SOURCES,
  type ParsedWorkspaceImport, type WorkspaceImportRawFile, type WorkspaceImportSourceId,
} from "@xmatrix/protocol";
import { extractZipBuffer, unpackNotionZipFiles } from "./notion-zip-reader";

const MAX_IMPORT_ENTRIES = 12_000;
const MAX_IMPORT_BYTES = 512 * 1024 * 1024;

export interface WorkspaceImportPreview {
  readonly sourceId: WorkspaceImportSourceId; readonly sourceLabel: string; readonly parsed: ParsedWorkspaceImport;
  readonly binaryByPath: ReadonlyMap<string, Uint8Array>; readonly warnings: readonly string[];
  readonly workspaceName: string; readonly pageCount: number; readonly databaseCount: number;
  readonly assetCount: number; readonly sampleTitles: readonly string[];
}
export interface WorkspaceImportDocxPackage {
  readonly path: string; readonly pageDir: string; readonly documentXml: string;
  readonly relsXml?: string; readonly mediaPrefix: string; readonly mediaFiles: ReadonlyMap<string, Uint8Array>;
}
export type WorkspaceSourceParserMap = Partial<Record<WorkspaceImportSourceId, (files: readonly WorkspaceImportRawFile[], defaultWorkspaceName: string) => ParsedWorkspaceImport>>;
export type DocxMarkdownConverter = (input: { readonly documentXml: string; readonly relsXml?: string; readonly mediaPrefix?: string; readonly pageDir?: string; readonly mediaPaths?: ReadonlySet<string> | readonly string[] }) => string;

async function unpackDocxBytes(cleanPath: string, bytes: Uint8Array, utf8: TextDecoder): Promise<WorkspaceImportDocxPackage | null> {
  try {
    const extracted = await extractZipBuffer(bytes);
    const plan = rlm.mpPlanDocxMedia(cleanPath, extracted.map((e) => e.path));
    if (!plan.valid) return null;
    const mediaFiles = new Map<string, Uint8Array>();
    for (let i = 0; i < plan.media_indices.length; i += 1) mediaFiles.set(plan.media_target_paths[i]!, extracted[plan.media_indices[i]!]!.bytes);
    return {
      path: cleanPath, pageDir: plan.page_dir, documentXml: utf8.decode(extracted[plan.doc_index]!.bytes),
      relsXml: plan.rels_index >= 0 ? utf8.decode(extracted[plan.rels_index]!.bytes) : undefined,
      mediaPrefix: plan.storage_media_prefix, mediaFiles,
    };
  } catch { return null; }
}

export async function unpackWorkspaceImportFiles(
  files: readonly File[],
  options: { readonly docxToMarkdown?: DocxMarkdownConverter } = {},
): Promise<{ readonly rawFiles: readonly WorkspaceImportRawFile[]; readonly binaryByPath: Map<string, Uint8Array>; readonly warnings: string[] }> {
  const rawFiles: WorkspaceImportRawFile[] = [];
  const binaryByPath = new Map<string, Uint8Array>();
  const warnings: string[] = [];
  const utf8 = new TextDecoder("utf-8", { fatal: false });
  const stats = { count: 0, totalBytes: 0 };

  const collectEntries = async (rawPath: string, bytes: Uint8Array, zipDepth: number, target: Array<{ path: string; bytes: Uint8Array }>): Promise<boolean> => {
    const cleanPath = normalizeNotionPosixPath(rawPath);
    if (rlm.mpShouldSkipImportPath(cleanPath)) return false;
    if (cleanPath.toLowerCase().endsWith(".zip") && zipDepth < 2) {
      try {
        const inner = await extractZipBuffer(bytes);
        if (inner.length === 0) { warnings.push(`Archive "${cleanPath}" was empty`); return true; }
        for (const item of inner) await collectEntries(item.path, item.bytes, zipDepth + 1, target);
        return true;
      } catch (err) { warnings.push(`Kept "${cleanPath}" as binary attachment (${err instanceof Error ? err.message : "invalid zip"})`); }
    }
    stats.count += 1;
    stats.totalBytes += bytes.byteLength;
    const limitErr = rlm.mpCheckImportLimits(stats.count, stats.totalBytes, MAX_IMPORT_ENTRIES, MAX_IMPORT_BYTES);
    if (limitErr) throw new Error(limitErr);
    target.push({ path: cleanPath, bytes });
    return false;
  };

  const bucketIsZip: boolean[] = [], bucketStems: string[] = [], bucketCounts: number[] = [];
  const flatEntries: Array<{ path: string; bytes: Uint8Array }> = [];
  for (const file of files) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath?.trim();
    const entries: Array<{ path: string; bytes: Uint8Array }> = [];
    const isZip = await collectEntries(rel || file.name, new Uint8Array(await file.arrayBuffer()), 0, entries);
    bucketIsZip.push(isZip);
    bucketStems.push(normalizeNotionPosixPath(file.name.replace(/\.zip$/iu, "").trim() || "archive") || "archive");
    bucketCounts.push(entries.length);
    flatEntries.push(...entries);
  }

  const finalPaths = rlm.mpPlanBucketEntryPaths(bucketIsZip, bucketStems, bucketCounts, flatEntries.map((e) => e.path));
  for (let i = 0; i < flatEntries.length; i += 1) {
    const cleanPath = finalPaths[i]!;
    const bytes = flatEntries[i]!.bytes;
    if (cleanPath.toLowerCase().endsWith(".docx") && options.docxToMarkdown) {
      const docx = await unpackDocxBytes(cleanPath, bytes, utf8);
      if (docx) {
        const mediaPaths: string[] = [];
        for (const [mp, mb] of docx.mediaFiles) { binaryByPath.set(mp, mb); mediaPaths.push(mp); rawFiles.push({ path: mp, bytes: mb }); }
        rawFiles.push({ path: cleanPath, text: options.docxToMarkdown({ documentXml: docx.documentXml, relsXml: docx.relsXml, mediaPrefix: docx.mediaPrefix, pageDir: docx.pageDir, mediaPaths }) });
        continue;
      }
      warnings.push(`Could not parse "${cleanPath}" as a Word/Google Docs .docx file; kept as attachment`);
    }
    if (rlm.mpIsImportTextPath(cleanPath)) rawFiles.push({ path: cleanPath, text: utf8.decode(bytes), bytes });
    else rawFiles.push({ path: cleanPath, bytes });
    binaryByPath.set(cleanPath, bytes);
  }
  return { rawFiles, binaryByPath, warnings };
}

export function workspaceImportSourceLabel(sourceId: WorkspaceImportSourceId): string {
  return WORKSPACE_IMPORT_SOURCES.find((source) => source.id === sourceId)?.label ?? sourceId;
}

function buildPreview(sourceId: WorkspaceImportSourceId, sourceLabel: string, parsed: ParsedWorkspaceImport, binaryByPath: ReadonlyMap<string, Uint8Array>, warnings: readonly string[], defaultName: string): WorkspaceImportPreview {
  const databaseCount = parsed.pages.filter((page) => page.sourceKind === "database").length;
  return {
    sourceId, sourceLabel, parsed, binaryByPath, warnings, workspaceName: parsed.workspaceName || defaultName,
    pageCount: parsed.pages.length - databaseCount, databaseCount, assetCount: parsed.assetPaths.length,
    sampleTitles: parsed.pages.slice(0, 6).map((page) => page.title),
  };
}

export async function previewWorkspaceImportFiles(
  sourceId: WorkspaceImportSourceId,
  files: readonly File[],
  parsers: WorkspaceSourceParserMap = {},
  docxToMarkdown?: DocxMarkdownConverter,
): Promise<WorkspaceImportPreview> {
  const sourceLabel = workspaceImportSourceLabel(sourceId);
  const first = files[0];
  const defaultName = first
    ? rlm.mpDefaultWorkspaceName((first as File & { webkitRelativePath?: string }).webkitRelativePath ?? "", first.name, `${sourceLabel} Workspace`)
    : `${sourceLabel} Workspace`;
  if (sourceId === "notion") {
    const unpacked = await unpackNotionZipFiles(files);
    const notionParsed = parseNotionExportEntries(unpacked.entries, defaultName);
    if (notionParsed.pages.length === 0) throw new Error("No Markdown or CSV pages were found in the Notion export");
    return buildPreview(sourceId, sourceLabel, { ...notionParsed, sourceId: "notion", warnings: unpacked.warnings }, unpacked.binaryByPath, unpacked.warnings, defaultName);
  }
  const parser = parsers[sourceId];
  if (!parser) throw new Error(`${sourceLabel} parser is not registered`);
  const { rawFiles, binaryByPath, warnings } = await unpackWorkspaceImportFiles(files, { docxToMarkdown: sourceId === "docs" ? docxToMarkdown : undefined });
  const parsed = parser(rawFiles, defaultName);
  if (parsed.pages.length === 0) throw new Error(`No importable pages were found in the ${sourceLabel} export`);
  const mergedBinaries = new Map<string, Uint8Array>(binaryByPath);
  if (parsed.extractedBinaries) for (const [p, b] of parsed.extractedBinaries) mergedBinaries.set(p, b);
  return buildPreview(sourceId, sourceLabel, parsed, mergedBinaries, [...warnings, ...(parsed.warnings ?? [])], defaultName);
}
