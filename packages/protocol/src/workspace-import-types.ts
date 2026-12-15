import type { ParsedNotionExport } from "./notion-migration.js";

/**
 * Shared contract for multi-source workspace imports into xMatrix Spaces.
 * Every source parser converts raw archive/folder/export files into a normalized
 * `ParsedWorkspaceImport` tree so preview, link rewriting, binary attachment upload,
 * destination choice (new Space vs merge), and batched commits share one pipeline.
 */

export type WorkspaceImportSourceId =
  | "notion"
  | "obsidian"
  | "confluence"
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
    id: "confluence",
    label: "Confluence",
    category: "knowledge",
    authKind: "file",
    acceptedExtensions: ".zip,.html,.htm",
    supportsFolder: true,
    summary: "Space HTML .zip export (page tree, tables, attachments)",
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
    acceptedExtensions: ".zip,.json,.md,.markdown",
    supportsFolder: true,
    summary: "Multica workspace/CLI JSON & Markdown (projects, issues, threads, docs)",
  },
  {
    id: "t3",
    label: "T3",
    category: "chat_and_agents",
    authKind: "file",
    acceptedExtensions: ".zip,.json,.md,.markdown",
    supportsFolder: true,
    summary: "T3 Chat / T3 Code threads JSON & Markdown exports",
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
