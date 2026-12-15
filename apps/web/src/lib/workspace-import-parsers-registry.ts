import {
  parseDocxXmlToMarkdown,
  parseEvernoteExport,
  parseGenericDocsExport,
  parseObsidianExport,
} from "@xmatrix/protocol";
import type { DocxMarkdownConverter, WorkspaceSourceParserMap } from "./workspace-import-client";

/**
 * Registry binding protocol parsers to client-side file/folder unpacking.
 * Chat & Agent workspace parsers (Slack, Raft, Multica, T3, Orca) plug in here
 * alongside Knowledge parsers once merged from `feat/import-workspace-parsers`.
 */
export const WORKSPACE_SOURCE_PARSERS: WorkspaceSourceParserMap = {
  obsidian: parseObsidianExport,
  evernote: parseEvernoteExport,
  docs: parseGenericDocsExport,
};

export const WORKSPACE_DOCX_TO_MARKDOWN: DocxMarkdownConverter = parseDocxXmlToMarkdown;
