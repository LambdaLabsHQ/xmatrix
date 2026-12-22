import type { ParsedNotionExport, ParsedNotionExportPage } from "./notion-migration.js";

/**
 * Shared contract for multi-source workspace imports into xMatrix Spaces.
 * Every source parser converts raw archive/folder/export files into a normalized
 * `ParsedWorkspaceImport` tree so preview, link rewriting, binary attachment upload,
 * destination choice (new Space vs merge), and batched commits share one pipeline.
 */

export type WorkspaceImportSourceId =
  | "notion"
  | "obsidian"
  | "evernote"
  | "docs"
  | "slack"
  | "raft"
  | "multica"
  | "t3"
  | "orca";

export type WorkspaceImportAuthKind = "oauth_or_file" | "file";

export interface WorkspaceImportSourceDescriptor {
  readonly id: WorkspaceImportSourceId;
  readonly label: string;
  readonly category: "knowledge" | "chat_and_agents";
  readonly authKind: WorkspaceImportAuthKind;
  readonly acceptedExtensions: string;
  readonly supportsFolder: boolean;
  readonly summary: string;
}

export const WORKSPACE_IMPORT_SOURCES: readonly WorkspaceImportSourceDescriptor[] = [
  {
    id: "notion",
    label: "Notion",
    category: "knowledge",
    authKind: "oauth_or_file",
    acceptedExtensions: ".zip,application/zip",
    supportsFolder: false,
    summary: "Direct Notion OAuth or Markdown & CSV .zip export",
  },
  {
    id: "obsidian",
    label: "Obsidian",
    category: "knowledge",
    authKind: "file",
    acceptedExtensions: ".zip,.md,.markdown",
    supportsFolder: true,
    summary: "Vault .zip or folder (.md, [[wikilinks]], ![[embeds]])",
  },
  {
    id: "evernote",
    label: "Evernote",
    category: "knowledge",
    authKind: "file",
    acceptedExtensions: ".enex,.zip",
    supportsFolder: false,
    summary: ".enex notebook export (notes, checklists, embedded files)",
  },
  {
    id: "docs",
    label: "Docs & Markdown",
    category: "knowledge",
    authKind: "file",
    acceptedExtensions: ".docx,.html,.htm,.md,.markdown,.txt,.csv,.zip",
    supportsFolder: true,
    summary: "Google Docs / Word (.docx), HTML, Markdown, CSV, or folder",
  },
  {
    id: "slack",
    label: "Slack",
    category: "chat_and_agents",
    authKind: "file",
    acceptedExtensions: ".zip,.json",
    supportsFolder: true,
    summary: "Workspace export .zip (channels, chronological threads, replies)",
  },
  {
    id: "raft",
    label: "Raft",
    category: "chat_and_agents",
    authKind: "file",
    acceptedExtensions: ".zip,.json,.md,.markdown",
    supportsFolder: true,
    summary: "Raft workspace JSON / Markdown export (channels, notes, memory)",
  },
  {
    id: "multica",
    label: "Multica",
    category: "chat_and_agents",
    authKind: "file",
    acceptedExtensions: ".zip,.csv,.json,.md,.markdown",
    supportsFolder: true,
    summary: "Multica issue list CSV, CLI JSON, or Markdown export",
  },
  {
    id: "t3",
    label: "T3",
    category: "chat_and_agents",
    authKind: "file",
    acceptedExtensions: ".zip,.sqlite,.sqlite3,.db,.json,.jsonl,.csv,.md,.markdown",
    supportsFolder: true,
    summary: "T3 Code userdata folder / state.sqlite, or T3 Chat threads JSON",
  },
  {
    id: "orca",
    label: "Orca",
    category: "chat_and_agents",
    authKind: "file",
    acceptedExtensions: ".zip,.json,.md,.markdown",
    supportsFolder: true,
    summary: "Orca worktree JSON, review notes, plans, and chat Markdown",
  },
];

export interface WorkspaceImportRawFile {
  /** Normalized POSIX relative path (forward slashes, no leading slash). */
  readonly path: string;
  /** Decoded UTF-8 text for text/Markdown/HTML/XML/JSON/CSV files. */
  readonly text?: string;
  /** Raw bytes for binary attachments or container formats like `.docx`. */
  readonly bytes?: Uint8Array;
}

export interface ParsedWorkspaceImport extends ParsedNotionExport {
  readonly sourceId: WorkspaceImportSourceId;
  /** Binary attachments extracted by the parser (e.g. Evernote base64 resources, `.docx` media). */
  readonly extractedBinaries?: ReadonlyMap<string, Uint8Array>;
  /** Non-fatal parser warnings surfaced in preview/progress. */
  readonly warnings?: readonly string[];
}

export interface RawWorkspaceImportResult {
  readonly workspaceName: string;
  readonly pages: readonly {
    readonly sourceKey: string;
    readonly parentSourceKey?: string;
    readonly exportPath: string;
    readonly title: string;
    readonly rawBody: string;
    readonly sourceKind: string;
    readonly aliasPaths: readonly string[];
  }[];
  readonly assetPaths: readonly string[];
  readonly extractedBinaries: readonly { readonly path: string; readonly bytes: Uint8Array }[];
  readonly warnings: readonly string[];
}

export function toParsedWorkspaceImport(
  sourceId: WorkspaceImportSourceId,
  raw: RawWorkspaceImportResult,
  includeBinaries = false,
): ParsedWorkspaceImport {
  const pages: ParsedNotionExportPage[] = raw.pages.map((page) => ({
    sourceKey: page.sourceKey,
    notionId: null,
    parentSourceKey: page.parentSourceKey ?? null,
    exportPath: page.exportPath,
    title: page.title,
    rawBody: page.rawBody,
    sourceKind: page.sourceKind as ParsedNotionExportPage["sourceKind"],
    aliasPaths: [...page.aliasPaths],
  }));
  const extractedBinaries =
    includeBinaries && raw.extractedBinaries.length > 0
      ? new Map(raw.extractedBinaries.map((entry) => [entry.path, entry.bytes]))
      : undefined;
  return {
    sourceId,
    workspaceName: raw.workspaceName,
    pages,
    assetPaths: [...raw.assetPaths],
    ...(extractedBinaries ? { extractedBinaries } : {}),
    ...(raw.warnings.length > 0 ? { warnings: [...raw.warnings] } : {}),
  };
}
