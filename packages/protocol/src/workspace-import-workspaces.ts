import {
  parseMulticaExportMbt,
  parseOrcaExportMbt,
  parseRaftExportMbt,
  parseSlackExportMbt,
  parseT3ExportMbt,
} from "#mbt/workspace_import";
import {
  type ParsedWorkspaceImport,
  toParsedWorkspaceImport,
  type WorkspaceImportRawFile,
} from "./workspace-import-types.js";

export function parseSlackExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Slack Workspace",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("slack", parseSlackExportMbt(files, defaultWorkspaceName));
}

export function parseRaftExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Raft Workspace",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("raft", parseRaftExportMbt(files, defaultWorkspaceName));
}

export function parseMulticaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Multica Workspace",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("multica", parseMulticaExportMbt(files, defaultWorkspaceName));
}

export function parseT3Export(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "T3 Workspace",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("t3", parseT3ExportMbt(files, defaultWorkspaceName));
}

export function parseOrcaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Orca Workspace",
): ParsedWorkspaceImport {
  return toParsedWorkspaceImport("orca", parseOrcaExportMbt(files, defaultWorkspaceName));
}
