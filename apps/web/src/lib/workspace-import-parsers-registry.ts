import type { DocxMarkdownConverter, WorkspaceSourceParserMap } from "./workspace-import-client";

/**
 * Registry binding protocol parsers to client-side file/folder unpacking.
 * Knowledge parsers (Obsidian, Evernote, Docs/.docx) and Chat/Agent parsers
 * (Slack, Raft, Multica, T3, Orca) plug in here once merged from their branches.
 */
export const WORKSPACE_SOURCE_PARSERS: WorkspaceSourceParserMap = {};

export const WORKSPACE_DOCX_TO_MARKDOWN: DocxMarkdownConverter | undefined = undefined;
