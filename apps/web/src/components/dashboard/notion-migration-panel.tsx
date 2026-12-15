"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  FolderPlus,
  Layers,
  Loader2,
  RefreshCw,
  Upload,
} from "lucide-react";
import {
  APP_VIEW_SELECTION_FIELDS,
  WORKSPACE_IMPORT_SOURCES,
  type NotionDiscoveredItem,
  type NotionMigrationAccessMode,
  type NotionMigrationConflictPolicy,
  type SerializedSpace,
  type WorkspaceImportSourceDescriptor,
  type WorkspaceImportSourceId,
} from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { Input } from "@/components/ui/input";
import { noticeClass, statusInkClass } from "@/components/ui/status-tone";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import {
  clearPendingNotionImportSession,
  discoverAllNotionItems,
  readPendingNotionImportSession,
  runNotionApiMigration,
  runNotionExportMigration,
  startNotionImportOAuth,
  type NotionMigrationProgress,
  type PendingNotionImportSession,
} from "@/lib/notion-migration-client";
import {
  previewWorkspaceImportFiles,
  type WorkspaceImportPreview,
} from "@/lib/workspace-import-client";
import {
  WORKSPACE_DOCX_TO_MARKDOWN,
  WORKSPACE_SOURCE_PARSERS,
} from "@/lib/workspace-import-parsers-registry";
import { userErrorMessage } from "@/lib/user-facing-error";
import { appRouteInfo } from "./workspace-shell-navigation";
import { spaceRoleFor } from "./workspace-shell-recovered";

type DestinationChoice = "new_space" | "existing_space" | null;

type PreparedImportSource =
  | {
    readonly kind: "oauth";
    readonly sourceId: "notion";
    readonly sourceLabel: "Notion";
    readonly session: PendingNotionImportSession;
    readonly workspaceName: string;
    readonly items: readonly NotionDiscoveredItem[];
    readonly pageCount: number;
    readonly databaseCount: number;
    readonly sampleTitles: readonly string[];
    readonly warnings: readonly string[];
  }
  | {
    readonly kind: "export";
    readonly preview: WorkspaceImportPreview;
    readonly workspaceName: string;
  };

const SOURCE_GUIDANCE: Partial<Record<WorkspaceImportSourceId, string>> = {
  t3: "Select your ~/.t3/userdata folder (statev2.sqlite / state.sqlite), or a T3 Chat threads-export.json / CSV file.",
  slack: "Upload a Slack workspace export .zip containing channels.json, users.json, and daily channel folders.",
  multica: "Upload a Multica issue list .csv, CLI JSON export, or workspace Markdown archive.",
  orca: "Upload Orca CLI conversation JSON, worktree review JSON, or exported Markdown notes.",
  raft: "Upload Raft workspace JSON or Markdown export files.",
};

function hasNotionImportQueryFlag(flag: "cancelled" | "ready"): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URL(window.location.href).searchParams.get("notionImport") === flag;
  } catch {
    return false;
  }
}

function stripNotionImportQueryParam(flag: "cancelled" | "ready"): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get("notionImport") !== flag) return;
    url.searchParams.delete("notionImport");
    const search = url.searchParams.toString();
    window.history.replaceState(window.history.state, "", `${url.pathname}${search ? `?${search}` : ""}${url.hash}`);
  } catch {
    // Ignore history errors in restricted frames.
  }
}

export function WorkspaceImportPanel({
  token,
  userId,
  spaces,
  mode = "all",
  returnView = "import",
  returnSelection,
  onOpenSpacePages,
}: {
  readonly token?: string;
  readonly userId: string;
  readonly spaces: readonly SerializedSpace[];
  readonly mode?: "all" | "notion";
  readonly returnView?: "import" | "apps";
  readonly returnSelection?: string;
  readonly onOpenSpacePages?: (space: SerializedSpace) => void;
}) {
  // Top-level imports into an existing Space require owner or admin authority.
  const writableSpaces = spaces.filter((s) => {
    const role = spaceRoleFor(s, userId);
    return role === "owner" || role === "admin";
  });

  const [selectedSourceId, setSelectedSourceId] = useState<WorkspaceImportSourceId>("notion");
  const [authorizing, setAuthorizing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanLabel, setScanLabel] = useState("Reading authorized Notion pages…");
  const [cancelledNotice, setCancelledNotice] = useState<boolean>(() => hasNotionImportQueryFlag("cancelled"));
  const [source, setSource] = useState<PreparedImportSource | null>(null);
  const [emptyAuthMessage, setEmptyAuthMessage] = useState<string | null>(null);

  // Destination is chosen strictly AFTER content is authorized/loaded — never pre-selected
  // to the current Space and never auto-creating a Space before the user clicks Import.
  const [destination, setDestination] = useState<DestinationChoice>(null);
  const [newSpaceName, setNewSpaceName] = useState("");
  const [targetSpaceId, setTargetSpaceId] = useState("");
  const [wrapInRootTitle, setWrapInRootTitle] = useState("");
  const [accessMode, setAccessMode] = useState<NotionMigrationAccessMode>("open");
  const [onDuplicate, setOnDuplicate] = useState<NotionMigrationConflictPolicy>("skip");

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<NotionMigrationProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const importKeyRef = useRef<string>(`import-web-${crypto.randomUUID()}`);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const actionPanelRef = useRef<HTMLDivElement | null>(null);
  const hydratedSessionRef = useRef<string | null>(null);

  const activeDescriptor: WorkspaceImportSourceDescriptor =
    WORKSPACE_IMPORT_SOURCES.find((item) => item.id === (mode === "notion" ? "notion" : selectedSourceId))
    ?? WORKSPACE_IMPORT_SOURCES[0]!;

  const resetSessionKey = () => {
    importKeyRef.current = `import-web-${crypto.randomUUID()}`;
  };

  function resetToIdle() {
    abortRef.current?.abort();
    abortRef.current = null;
    clearPendingNotionImportSession(userId);
    hydratedSessionRef.current = null;
    setScanning(false);
    setRunning(false);
    setSource(null);
    setEmptyAuthMessage(null);
    setDestination(null);
    setNewSpaceName("");
    setTargetSpaceId("");
    setWrapInRootTitle("");
    setProgress(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (folderInputRef.current) folderInputRef.current.value = "";
    resetSessionKey();
  }

  // Consume the one-shot cancellation flag after mount so React StrictMode /
  // concurrent re-renders never lose the notice before commit.
  useEffect(() => {
    if (!hasNotionImportQueryFlag("cancelled")) return;
    setCancelledNotice(true);
    stripNotionImportQueryParam("cancelled");
  }, []);

  // On mount (or after returning from Notion OAuth), automatically load a read-only preview
  // from the user-scoped sealed session — without creating any Space.
  useEffect(() => {
    if (!token || !userId) return;
    stripNotionImportQueryParam("ready");
    const pending = readPendingNotionImportSession(userId);
    if (!pending || hydratedSessionRef.current === pending.importSession) return;
    hydratedSessionRef.current = pending.importSession;

    const controller = new AbortController();
    abortRef.current = controller;
    setCancelledNotice(false);
    setError(null);
    setEmptyAuthMessage(null);
    setProgress(null);
    setDestination(null);
    setTargetSpaceId("");
    setScanning(true);
    setScanLabel("Reading selected Notion pages…");

    void discoverAllNotionItems({
      token,
      importSession: pending.importSession,
      signal: controller.signal,
      onPage: (count) => setScanLabel(`Reading selected Notion pages (${count} found)…`),
    }).then((result) => {
      if (controller.signal.aborted) return;
      const wsName = result.workspaceName || pending.workspaceName || "Notion Workspace";
      if (result.items.length === 0) {
        clearPendingNotionImportSession(userId);
        setSource(null);
        setEmptyAuthMessage("No Notion pages were selected during authorization. Click Import from Notion to select pages.");
        return;
      }
      const databaseCount = result.items.filter((item) => item.kind === "database").length;
      const pageCount = result.items.length - databaseCount;
      setSource({
        kind: "oauth",
        sourceId: "notion",
        sourceLabel: "Notion",
        session: pending,
        workspaceName: wsName,
        items: result.items,
        pageCount,
        databaseCount,
        sampleTitles: result.items.slice(0, 6).map((item) => item.title),
        warnings: [],
      });
      setNewSpaceName(wsName);
      resetSessionKey();
    }).catch((err: unknown) => {
      if (controller.signal.aborted) return;
      clearPendingNotionImportSession(userId);
      hydratedSessionRef.current = null;
      setError(userErrorMessage(err, "That didn't work"));
    }).finally(() => {
      if (abortRef.current === controller) abortRef.current = null;
      setScanning(false);
    });

    return () => {
      controller.abort();
    };
  }, [token, userId]);

  async function handleStartNotionOAuth() {
    if (!token || authorizing || scanning || running) return;
    setAuthorizing(true);
    setCancelledNotice(false);
    setEmptyAuthMessage(null);
    setError(null);
    try {
      const desktop = getDesktopBridge();
      const currentRoute = appRouteInfo(`${window.location.pathname}${window.location.search}`);
      const returnUrl = new URL(
        currentRoute.spaceKey ? window.location.pathname : "/app",
        window.location.origin,
      );
      if (!currentRoute.spaceKey) {
        returnUrl.searchParams.set("view", returnView);
      }
      if (returnView === "apps" && returnSelection) {
        returnUrl.searchParams.set(APP_VIEW_SELECTION_FIELDS.apps, returnSelection);
      }
      const returnPath = `${returnUrl.pathname}${returnUrl.search}`;
      const { url } = await startNotionImportOAuth({
        token,
        returnOrigin: window.location.origin,
        returnPath,
        ...(desktop ? { returnTo: "desktop" as const } : {}),
      });
      if (desktop) {
        await desktop.openExternal(url);
        setAuthorizing(false);
      } else {
        window.location.assign(url);
      }
    } catch (err) {
      setError(userErrorMessage(err, "That didn't work"));
      setAuthorizing(false);
    }
  }

  async function handleExportFiles(files: FileList | null, sourceId: WorkspaceImportSourceId) {
    if (!files || files.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const descriptor = WORKSPACE_IMPORT_SOURCES.find((item) => item.id === sourceId) ?? activeDescriptor;
    setCancelledNotice(false);
    setEmptyAuthMessage(null);
    setError(null);
    setProgress(null);
    setDestination(null);
    setTargetSpaceId("");
    setScanning(true);
    setScanLabel(`Reading ${descriptor.label} export…`);
    clearPendingNotionImportSession(userId);
    resetSessionKey();
    try {
      const preview = await previewWorkspaceImportFiles(
        sourceId,
        [...files],
        WORKSPACE_SOURCE_PARSERS,
        WORKSPACE_DOCX_TO_MARKDOWN,
      );
      if (controller.signal.aborted || abortRef.current !== controller) return;
      setSource({
        kind: "export",
        preview,
        workspaceName: preview.workspaceName,
      });
      setNewSpaceName(preview.workspaceName);
    } catch (err) {
      if (controller.signal.aborted || abortRef.current !== controller) return;
      setSource(null);
      setError(userErrorMessage(err, "That didn't work"));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setScanning(false);
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (folderInputRef.current) folderInputRef.current.value = "";
    }
  }

  async function handleRunImport(retrySameKey: boolean) {
    if (!token || !source || !destination || running) return;
    if (destination === "existing_space" && !targetSpaceId) return;
    if (!retrySameKey && progress?.phase === "done" && progress.failed.length === 0) {
      resetSessionKey();
    }
    const repairSourceKeys = retrySameKey && progress?.failed.length
      ? new Set(progress.failed.map((f) => f.sourceKey).filter((k): k is string => Boolean(k)))
      : undefined;

    const targetConfig = {
      mode: destination,
      spaceName: destination === "new_space"
        ? (newSpaceName.trim() || source.workspaceName || "Notion Workspace")
        : undefined,
      importKey: importKeyRef.current,
      spaceId: destination === "existing_space" ? targetSpaceId : undefined,
      parentPageId: null,
      wrapInRootTitle: destination === "existing_space" && wrapInRootTitle.trim()
        ? wrapInRootTitle.trim()
        : undefined,
      accessMode: destination === "existing_space" ? accessMode : ("open" as const),
      onDuplicate,
      ...(repairSourceKeys && repairSourceKeys.size > 0 ? { repairSourceKeys } : {}),
    };

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setError(null);

    try {
      const finalProgress = source.kind === "export"
        ? await runNotionExportMigration({
          token,
          parsed: source.preview.parsed,
          binaryByPath: source.preview.binaryByPath,
          warnings: source.preview.warnings,
          sourceLabel: source.preview.sourceLabel,
          defaultWorkspaceName: source.workspaceName,
          target: targetConfig,
          onProgress: setProgress,
          signal: controller.signal,
        })
        : await runNotionApiMigration({
          token,
          importSession: source.session.importSession,
          initialItems: source.items,
          workspaceName: source.workspaceName,
          target: targetConfig,
          onProgress: setProgress,
          signal: controller.signal,
        });
      if (finalProgress.failed.length === 0) {
        clearPendingNotionImportSession(userId);
      }
    } catch (err) {
      setError(userErrorMessage(err, "That didn't work"));
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  }

  const selectedExistingSpace = writableSpaces.find((s) => s.id === targetSpaceId) ?? null;
  const targetIsShared = Boolean(selectedExistingSpace && selectedExistingSpace.members.length > 1);
  const canStartImport = Boolean(token) && Boolean(source) && !running && !scanning && (
    destination === "new_space"
      ? newSpaceName.trim().length > 0
      : destination === "existing_space"
        ? Boolean(targetSpaceId)
        : false
  );
  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.processed / progress.total) * 100)) : 0;

  const knowledgeSources = WORKSPACE_IMPORT_SOURCES.filter((item) => item.category === "knowledge");
  const chatAndAgentSources = WORKSPACE_IMPORT_SOURCES.filter((item) => item.category === "chat_and_agents");

  const renderSourceGroup = (heading: string, items: readonly WorkspaceImportSourceDescriptor[]) => (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{heading}</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const selected = activeDescriptor.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setSelectedSourceId(item.id);
                setError(null);
                window.requestAnimationFrame(() => {
                  actionPanelRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
                });
              }}
              data-testid={`import-source-${item.id}`}
              className={`flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                selected
                  ? "border-foreground bg-muted/40"
                  : "border-border/80 hover:border-foreground/40"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">{item.label}</span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {item.authKind === "oauth_or_file" ? "OAuth · File" : "Export file"}
                </span>
              </div>
              <span className="text-xs leading-snug text-muted-foreground">{item.summary}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-4" data-testid="notion-migration-panel">
      <input
        ref={fileInputRef}
        type="file"
        accept={activeDescriptor.acceptedExtensions}
        multiple
        disabled={running || scanning}
        onChange={(event) => void handleExportFiles(event.target.files, activeDescriptor.id)}
        className="sr-only"
        data-testid="notion-zip-file-input"
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        disabled={running || scanning}
        onChange={(event) => void handleExportFiles(event.target.files, activeDescriptor.id)}
        className="sr-only"
        data-testid="import-folder-input"
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
      />

      {/* Stage 1: Space-independent source selection — action bar stays visible above the fold on mobile */}
      {!source && !scanning ? (
        <div className="space-y-4" data-testid="notion-import-idle">
          <div ref={actionPanelRef} className="scroll-mt-[calc(var(--mobile-topbar-space,3.75rem)+0.75rem)] md:scroll-mt-6">
            {activeDescriptor.id === "notion" ? (
              <div className={mode === "all" ? "space-y-2.5 rounded-lg border border-border/70 bg-muted/20 p-3.5" : "space-y-3"}>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!token || authorizing}
                    onClick={() => void handleStartNotionOAuth()}
                    className={actionClass({ variant: "primary" })}
                    data-testid="notion-import-connect-btn"
                  >
                    {authorizing ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <Layers className="size-4" />}
                    {authorizing ? "Opening Notion…" : "Import from Notion"}
                  </button>
                </div>
                <div>
                  <button
                    type="button"
                    disabled={!token || authorizing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    data-testid="notion-import-zip-trigger"
                  >
                    <Upload className="size-3.5" />
                    Or upload a Notion .zip export
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-border/70 bg-muted/20 p-3.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!token}
                    onClick={() => fileInputRef.current?.click()}
                    className={actionClass({ variant: "primary" })}
                    data-testid="import-choose-files-btn"
                  >
                    <Upload className="size-4" />
                    Choose {activeDescriptor.label} export file
                  </button>
                  {activeDescriptor.supportsFolder ? (
                    <button
                      type="button"
                      disabled={!token}
                      onClick={() => folderInputRef.current?.click()}
                      className={actionClass({ variant: "secondary" })}
                      data-testid="import-choose-folder-btn"
                    >
                      <FolderOpen className="size-4" />
                      Choose folder
                    </button>
                  ) : null}
                </div>
                {SOURCE_GUIDANCE[activeDescriptor.id] ? (
                  <p className="text-xs text-muted-foreground">{SOURCE_GUIDANCE[activeDescriptor.id]}</p>
                ) : null}
              </div>
            )}
          </div>

          {cancelledNotice ? (
            <p className={noticeClass("settled", "text-xs")} data-testid="notion-import-cancelled-notice">
              Notion authorization was cancelled. No Space was created.
            </p>
          ) : null}
          {emptyAuthMessage ? (
            <p className={noticeClass("attention", "text-xs")} data-testid="notion-import-empty-notice">
              {emptyAuthMessage}
            </p>
          ) : null}

          {mode === "all" ? (
            <div className="space-y-4">
              {renderSourceGroup("Knowledge & docs", knowledgeSources)}
              {renderSourceGroup("Chat & agent workspaces", chatAndAgentSources)}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Stage 2: Read-only preview scan (zero Space created) */}
      {scanning ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-4 py-3 text-sm" data-testid="notion-import-scanning">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AnimatedIcon icon={Loader2} className="size-4 animate-spin text-muted-foreground" />
            {scanLabel}
          </span>
          <button
            type="button"
            onClick={resetToIdle}
            className={actionClass({ variant: "secondary" })}
          >
            Cancel
          </button>
        </div>
      ) : null}

      {/* Stage 3: Preview ready -> User explicitly chooses destination (side-by-side, no preselection) */}
      {source && !scanning && !progress ? (
        <div className="space-y-4 rounded-lg border border-border/70 p-4" data-testid="notion-import-preview">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-foreground">{source.workspaceName}</p>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {source.kind === "export" ? source.preview.sourceLabel : source.sourceLabel}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {source.kind === "export"
                  ? `${source.preview.pageCount} page(s), ${source.preview.databaseCount} table(s), and ${source.preview.assetCount} attachment(s) ready to import.`
                  : `${source.pageCount} page(s) and ${source.databaseCount} database(s) authorized. Nested child pages and database rows will also be included.`}
              </p>
              {(source.kind === "export" ? source.preview.sampleTitles : source.sampleTitles).length > 0 ? (
                <p className="text-[11px] text-muted-foreground/80">
                  Preview: {(source.kind === "export" ? source.preview.sampleTitles : source.sampleTitles).join(" · ")}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={resetToIdle}
              className="text-xs text-muted-foreground hover:text-foreground hover:underline"
              data-testid="notion-migration-cancel-preview-btn"
            >
              Cancel
            </button>
          </div>

          {source.kind === "export" && source.preview.warnings.length > 0 ? (
            <div
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
              role="status"
              data-testid="import-preview-warnings"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <ul className="space-y-0.5">
                  {source.preview.warnings.slice(0, 6).map((warning, idx) => (
                    <li key={`${idx}-${warning}`}>{warning}</li>
                  ))}
                  {source.preview.warnings.length > 6 ? (
                    <li>…and {source.preview.warnings.length - 6} more warning(s)</li>
                  ) : null}
                </ul>
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Choose where to import</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={destination === "new_space"}
                onClick={() => setDestination("new_space")}
                data-testid="notion-dest-new-space"
                className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors ${
                  destination === "new_space"
                    ? "border-foreground bg-muted/40"
                    : "border-border/80 hover:border-foreground/40"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <FolderPlus className="size-4" />
                  Create a new Space
                </span>
                <span className="text-xs text-muted-foreground">
                  Import into a brand-new xMatrix Space.
                </span>
              </button>

              <button
                type="button"
                disabled={writableSpaces.length === 0}
                aria-pressed={destination === "existing_space"}
                onClick={() => setDestination("existing_space")}
                data-testid="notion-dest-existing-space"
                className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  destination === "existing_space"
                    ? "border-foreground bg-muted/40"
                    : "border-border/80 hover:border-foreground/40"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Layers className="size-4" />
                  Merge into an existing Space
                </span>
                <span className="text-xs text-muted-foreground">
                  {writableSpaces.length > 0
                    ? "Add pages into a Space without altering existing content."
                    : spaces.length > 0
                      ? "Requires an existing Space where you are an owner or admin."
                      : "No existing Spaces yet."}
                </span>
              </button>
            </div>
          </div>

          {destination === "new_space" ? (
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="notion-new-space-name">
                New Space name
              </label>
              <Input
                id="notion-new-space-name"
                value={newSpaceName}
                onChange={(event) => setNewSpaceName(event.target.value)}
                placeholder="Notion Workspace"
                data-testid="notion-new-space-name-input"
              />
            </div>
          ) : null}

          {destination === "existing_space" ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="notion-target-space">
                  Target Space
                </label>
                <select
                  id="notion-target-space"
                  value={targetSpaceId}
                  onChange={(event) => setTargetSpaceId(event.target.value)}
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
                  data-testid="notion-target-space-select"
                >
                  <option value="">Choose a Space…</option>
                  {writableSpaces.map((space) => (
                    <option key={space.id} value={space.id}>{space.name}</option>
                  ))}
                </select>
              </div>

              <details className="rounded-md border border-border/60 px-3 py-2 text-xs">
                <summary className="cursor-pointer font-medium text-muted-foreground">
                  Merge options
                </summary>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground" htmlFor="notion-wrap-root">
                      Optional root folder page
                    </label>
                    <Input
                      id="notion-wrap-root"
                      value={wrapInRootTitle}
                      onChange={(event) => setWrapInRootTitle(event.target.value)}
                      placeholder="Leave blank to place at top level"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground" htmlFor="notion-duplicate-policy">
                      If already imported
                    </label>
                    <select
                      id="notion-duplicate-policy"
                      value={onDuplicate}
                      onChange={(event) => setOnDuplicate(event.target.value === "update" ? "update" : "skip")}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
                    >
                      <option value="skip">Skip already imported pages</option>
                      <option value="update">Update changed pages (keeps history)</option>
                    </select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-muted-foreground" htmlFor="notion-access-mode">
                      Imported page visibility
                    </label>
                    <select
                      id="notion-access-mode"
                      value={accessMode}
                      onChange={(event) => setAccessMode(event.target.value === "restricted" ? "restricted" : "open")}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
                    >
                      <option value="open">Open to Space members</option>
                      <option value="restricted">Restricted to me only (private review first)</option>
                    </select>
                  </div>
                </div>
              </details>

              {targetIsShared && accessMode === "open" ? (
                <p className={noticeClass("attention", "flex items-start gap-2 text-xs")}>
                  <AlertTriangle className={statusInkClass("attention", "mt-0.5 size-3.5 shrink-0")} />
                  <span>
                    This Space has multiple members. Switch visibility under <strong>Merge options</strong> to{" "}
                    <strong>Restricted to me only</strong> if you want to review imported pages before sharing.
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!canStartImport}
              onClick={() => void handleRunImport(false)}
              className={actionClass({ variant: "primary" })}
              data-testid="notion-migration-start-btn"
            >
              <FolderPlus className="size-4" />
              {destination === "existing_space" ? "Merge into Space" : "Import"}
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">{error}</p>
      ) : null}

      {/* Stage 4: Progress & Honest Summary */}
      {progress ? (
        <div className="space-y-3 rounded-lg border border-border/70 bg-muted/30 p-3.5 text-xs" data-testid="notion-migration-progress">
          <div className="flex items-center justify-between gap-2">
            <span className={noticeClass(progress.failed.length > 0 ? "attention" : "settled", "font-medium")}>
              {progress.detail}
            </span>
            <span className="tabular-nums text-muted-foreground">{progress.processed}/{progress.total} ({pct}%)</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
            <span>Created: <strong className="text-foreground">{progress.created}</strong></span>
            <span>Updated: <strong className="text-foreground">{progress.updated}</strong></span>
            <span>Skipped: <strong className="text-foreground">{progress.skipped + progress.unchanged}</strong></span>
            <span>Attachments: <strong className="text-foreground">{progress.mediaUploaded}</strong></span>
            {progress.discoveredViaTraversal > 0 ? (
              <span>Extra via traversal: <strong className="text-foreground">{progress.discoveredViaTraversal}</strong></span>
            ) : null}
            {progress.failed.length > 0 ? (
              <span className="text-destructive">Failed: <strong>{progress.failed.length}</strong></span>
            ) : null}
          </div>
          {progress.warnings.length > 0 ? (
            <details className="pt-1">
              <summary className={statusInkClass("attention", "cursor-pointer font-medium")}>
                {progress.warnings.length} warning(s)
              </summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                {progress.warnings.slice(0, 20).map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            </details>
          ) : null}
          {progress.failed.length > 0 ? (
            <details open className="pt-1">
              <summary className="cursor-pointer font-medium text-destructive">
                {progress.failed.length} failed item(s)
              </summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-destructive">
                {progress.failed.slice(0, 20).map((f) => (
                  <li key={f.key}><strong>{f.title}</strong>: {f.error}</li>
                ))}
              </ul>
            </details>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {running ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className={actionClass({ variant: "secondary" })}
              >
                Cancel
              </button>
            ) : null}
            {!running && (progress.failed.length > 0 || error) ? (
              <button
                type="button"
                onClick={() => void handleRunImport(true)}
                className={actionClass({ variant: "secondary" })}
                data-testid="notion-migration-retry-btn"
              >
                <RefreshCw className="size-4" />
                Retry into same Space
              </button>
            ) : null}
            {!running && progress.targetSpace && onOpenSpacePages ? (
              <button
                type="button"
                onClick={() => onOpenSpacePages(progress.targetSpace!)}
                className={actionClass({ variant: "primary" })}
                data-testid="notion-migration-open-space-btn"
              >
                <CheckCircle2 className="size-4" />
                Open {progress.targetSpace.name}
              </button>
            ) : null}
            {!running ? (
              <button
                type="button"
                onClick={resetToIdle}
                className={actionClass({ variant: "secondary" })}
              >
                Import another
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Single-source Notion wrapper used inside Apps → Notion. */
export function NotionMigrationPanel(props: {
  readonly token?: string;
  readonly userId: string;
  readonly spaces: readonly SerializedSpace[];
  readonly returnView?: "import" | "apps";
  readonly returnSelection?: string;
  readonly onOpenSpacePages?: (space: SerializedSpace) => void;
}) {
  return <WorkspaceImportPanel {...props} mode="notion" returnView={props.returnView ?? "apps"} />;
}
