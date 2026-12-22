import {
  extractFirstMarkdownH1 as extractFirstMarkdownH1Mbt,
  extractFrontmatterTitle as extractFrontmatterTitleMbt,
  htmlToMarkdown as htmlToMarkdownMbt,
  parseDocxXmlToMarkdownMbt,
  parseEvernoteExportMbt,
  parseGenericDocsExportMbt,
  parseObsidianExportMbt,
} from "#mbt/workspace_import";
import {
  type ParsedWorkspaceImport,
  toParsedWorkspaceImport,
  type WorkspaceImportRawFile,
} from "./workspace-import-types.js";

/**
 * Extracts `title:` from YAML frontmatter in O(n) time without backtracking.
 * @testonly
 */
export function extractFrontmatterTitle(yaml: string): string | null {
  return extractFrontmatterTitleMbt(yaml) ?? null;
}

/**
 * Extracts the first `# Heading` line in O(n) time without backtracking.
 * @testonly
 */
export function extractFirstMarkdownH1(markdown: string): {
  readonly title: string;
  readonly withoutLine: string;
} | null {
  return extractFirstMarkdownH1Mbt(markdown) ?? null;
}

/**
 * HTML subset → Markdown. Headings, lists, tables, checkboxes, panels, links, images.
 * @testonly
 */
export function htmlToMarkdown(html: string): string {
  return htmlToMarkdownMbt(html);
}

export function parseObsidianExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Obsidian",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("obsidian", parseObsidianExportMbt(files, defaultWorkspaceName), true);
}

export function parseEvernoteExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Evernote",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("evernote", parseEvernoteExportMbt(files, defaultWorkspaceName), true);
}

export function parseDocxXmlToMarkdown(input: {
  documentXml: string;
  relsXml?: string;
  mediaPrefix?: string;
  /** Directory of the `.docx` page. Image links are relative to this directory. */
  pageDir?: string;
  mediaPaths?: ReadonlySet<string> | readonly string[];
}): string {
  const mediaPaths = input.mediaPaths == null ? [] : [...input.mediaPaths];
  return parseDocxXmlToMarkdownMbt(
    input.documentXml,
    input.relsXml ?? "",
    input.mediaPrefix ?? "word",
    input.pageDir ?? "",
    mediaPaths,
  );
}

export function parseGenericDocsExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Documents",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("docs", parseGenericDocsExportMbt(files, defaultWorkspaceName), true);
}
