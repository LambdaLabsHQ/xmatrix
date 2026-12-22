// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtMarkdownH1Result {
  readonly title: string;
  readonly withoutLine: string;
}

export interface MbtWorkspaceImportBinary {
  readonly path: string;
  readonly bytes: Uint8Array;
}

export interface MbtWorkspaceImportPage {
  readonly sourceKey: string;
  readonly parentSourceKey?: string | undefined;
  readonly exportPath: string;
  readonly title: string;
  readonly rawBody: string;
  readonly sourceKind: string;
  readonly aliasPaths: string[];
}

export interface MbtWorkspaceImportRawFile {
  readonly path: string;
  readonly text?: string | undefined;
  readonly bytes?: Uint8Array | undefined;
}

export interface MbtWorkspaceImportResult {
  readonly workspaceName: string;
  readonly pages: MbtWorkspaceImportPage[];
  readonly assetPaths: string[];
  readonly extractedBinaries: MbtWorkspaceImportBinary[];
  readonly warnings: string[];
}

export function parseGenericDocsExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseDocxXmlToMarkdownMbt(document_xml: string, rels_xml: string, media_prefix: string, page_dir: string, media_paths: readonly string[]): string;

export function parseEvernoteExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseObsidianExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function htmlToMarkdown(html: string): string;

export function extractFirstMarkdownH1(markdown: string): MbtMarkdownH1Result | undefined;

export function extractFrontmatterTitle(yaml: string): string | undefined;

export function parseOrcaExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseT3ExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseMulticaExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseRaftExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseSlackExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;
