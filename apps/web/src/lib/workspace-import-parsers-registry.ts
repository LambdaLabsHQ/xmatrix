import {
  parseDocxXmlToMarkdown,
  parseEvernoteExport,
  parseGenericDocsExport,
  parseMulticaExport,
  parseObsidianExport,
  parseOrcaExport,
  parseRaftExport,
  parseSlackExport,
  parseT3Export,
} from "@xmatrix/protocol";
import type { DocxMarkdownConverter, WorkspaceSourceParserMap } from "./workspace-import-client";

/**
 * Registry binding all 9 real protocol importers (Knowledge/Docs + Chat/Agent Workspaces)
 * to client-side file/folder unpacking.
 */
export const WORKSPACE_SOURCE_PARSERS: WorkspaceSourceParserMap = {
  obsidian: parseObsidianExport,
  evernote: parseEvernoteExport,
  docs: parseGenericDocsExport,
  slack: parseSlackExport,
  raft: parseRaftExport,
  multica: parseMulticaExport,
  t3: parseT3Export,
  orca: parseOrcaExport,
};

export const WORKSPACE_DOCX_TO_MARKDOWN: DocxMarkdownConverter = parseDocxXmlToMarkdown;
