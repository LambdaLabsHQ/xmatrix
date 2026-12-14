"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileArchive, FolderPlus, Layers, Loader2, RefreshCw, Upload } from "lucide-react";
import type {
  NotionDiscoveredItem,
  NotionMigrationAccessMode,
  NotionMigrationConflictPolicy,
  SerializedSpace,
} from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { Input } from "@/components/ui/input";
import { noticeClass, statusInkClass } from "@/components/ui/status-tone";
import {
  discoverAllNotionItems,
  previewNotionExportFiles,
  runNotionApiMigration,
  runNotionExportMigration,
  type NotionMigrationProgress,
} from "@/lib/notion-migration-client";
import type { UnpackedNotionExport } from "@/lib/notion-zip-reader";
import { userErrorMessage } from "@/lib/user-facing-error";
import { spaceRoleFor } from "./workspace-shell-recovered";

type SourceTab = "api" | "zip";
type TargetMode = "new_space" | "existing_space";

export function NotionMigrationPanel({
  token,
  userId,
  spaces,
  defaultSourceSpaceId,
  defaultTargetSpaceId,
  defaultSourceTab,
  defaultTargetMode = "new_space",
  onOpenSpacePages,
}: {
  readonly token?: string;
  readonly userId: string;
  readonly spaces: readonly SerializedSpace[];
  /** Space whose connected Notion integration is pre-selected for online API import. */
  readonly defaultSourceSpaceId?: string;
  readonly defaultTargetSpaceId?: string;
  readonly defaultSourceTab?: SourceTab;
  readonly defaultTargetMode?: TargetMode;
  readonly onOpenSpacePages?: (space: SerializedSpace) => void;
}) {
  const adminSpaces = spaces.filter((s) => {
    const role = spaceRoleFor(s, userId);
    return role === "owner" || role === "admin";
  });

  const [sourceTab, setSourceTab] = useState<SourceTab>(defaultSourceTab ?? (defaultSourceSpaceId ? "api" : "zip"));
  const [apiAuthMode, setApiAuthMode] = useState<"connector" | "token">(defaultSourceSpaceId ? "connector" : "token");
  const [sourceSpaceId, setSourceSpaceId] = useState<string>(defaultSourceSpaceId ?? adminSpaces[0]?.id ?? "");
  const [notionToken, setNotionToken] = useState("");
  const [discovered, setDiscovered] = useState<{ workspaceName: string | null; items: readonly NotionDiscoveredItem[] } | null>(null);
  const [discovering, setDiscovering] = useState(false);

  const [zipPreview, setZipPreview] = useState<{
    unpacked: UnpackedNotionExport;
    workspaceName: string;
    pageCount: number;
    databaseCount: number;
    assetCount: number;
    fileNames: string[];
  } | null>(null);
  const [parsingZip, setParsingZip] = useState(false);

  const [targetMode, setTargetMode] = useState<TargetMode>(defaultTargetMode);
  const [newSpaceName, setNewSpaceName] = useState("");
  const [targetSpaceId, setTargetSpaceId] = useState<string>(defaultTargetSpaceId ?? adminSpaces[0]?.id ?? "");
  const [wrapInRootTitle, setWrapInRootTitle] = useState("");
  const [accessMode, setAccessMode] = useState<NotionMigrationAccessMode>("open");
  const [onDuplicate, setOnDuplicate] = useState<NotionMigrationConflictPolicy>("skip");

  // Stable idempotency key per migration attempt so retrying after a network drop returns to the same new Space.
  const importKeyRef = useRef<string>(crypto.randomUUID());
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<NotionMigrationProgress | null>(null);

  const selectedTargetSpace = adminSpaces.find((s) => s.id === targetSpaceId);
  const targetIsShared = targetMode === "existing_space" && (selectedTargetSpace?.members.length ?? 0) > 1;

  function resetSessionKey() {
    importKeyRef.current = crypto.randomUUID();
  }

  async function handleZipFiles(fileList: FileList | null) {
    const files = fileList ? Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith(".zip")) : [];
    if (files.length === 0) return;
    setParsingZip(true);
    setError(null);
    setProgress(null);
    resetSessionKey();
    try {
      const preview = await previewNotionExportFiles(files);
      setZipPreview({ ...preview, fileNames: files.map((f) => f.name) });
      if (!newSpaceName.trim()) setNewSpaceName(preview.workspaceName);
      if (targetMode === "existing_space" && !wrapInRootTitle.trim()) setWrapInRootTitle(preview.workspaceName);
    } catch (err) {
      setZipPreview(null);
      setError(userErrorMessage(err, "That didn't work"));
    } finally {
      setParsingZip(false);
    }
  }

  async function handleDiscover() {
    if (!token || discovering) return;
    setDiscovering(true);
    setError(null);
    setProgress(null);
    resetSessionKey();
    try {
      const result = await discoverAllNotionItems({
        token,
        sourceSpaceId: apiAuthMode === "connector" ? sourceSpaceId : undefined,
        notionToken: apiAuthMode === "token" ? notionToken.trim() : undefined,
      });
      setDiscovered(result);
      if (result.items.length === 0) {
        setError("No Notion pages or databases are shared with this integration yet. Share pages with your integration in Notion and scan again.");
      } else if (result.workspaceName && !newSpaceName.trim()) {
        setNewSpaceName(result.workspaceName);
      }
    } catch (err) {
      setDiscovered(null);
      setError(userErrorMessage(err, "That didn't work"));
    } finally {
      setDiscovering(false);
    }
  }

  async function handleRun(retrySameKey: boolean) {
    if (!token || running) return;
    if (!retrySameKey && progress?.phase === "done" && progress.failed.length === 0) {
      resetSessionKey();
    }
    const repairSourceKeys = retrySameKey && progress?.failed.length
      ? new Set(progress.failed.map((f) => f.sourceKey).filter((k): k is string => Boolean(k)))
      : undefined;
    const targetConfig = {
      mode: targetMode,
      spaceName: targetMode === "new_space" ? (newSpaceName.trim() || zipPreview?.workspaceName || discovered?.workspaceName || "Notion Workspace") : undefined,
      importKey: importKeyRef.current,
      spaceId: targetMode === "existing_space" ? targetSpaceId : undefined,
      parentPageId: null,
      wrapInRootTitle: targetMode === "existing_space" && wrapInRootTitle.trim() ? wrapInRootTitle.trim() : undefined,
      accessMode: targetMode === "existing_space" ? accessMode : "open",
      onDuplicate,
      ...(repairSourceKeys && repairSourceKeys.size > 0 ? { repairSourceKeys } : {}),
    };

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setError(null);

    try {
      if (sourceTab === "zip") {
        if (!zipPreview) {
          setError("Choose one or more Notion Markdown & CSV .zip export files first.");
          return;
        }
        await runNotionExportMigration({
          token,
          unpacked: zipPreview.unpacked,
          defaultWorkspaceName: zipPreview.workspaceName,
          target: targetConfig,
          onProgress: setProgress,
          signal: controller.signal,
        });
      } else {
        let scan = discovered;
        if (!scan) {
          scan = await discoverAllNotionItems({
            token,
            sourceSpaceId: apiAuthMode === "connector" ? sourceSpaceId : undefined,
            notionToken: apiAuthMode === "token" ? notionToken.trim() : undefined,
            signal: controller.signal,
          });
          setDiscovered(scan);
        }
        if (scan.items.length === 0) {
          setError("No authorized Notion pages or databases were found.");
          return;
        }
        await runNotionApiMigration({
          token,
          sourceSpaceId: apiAuthMode === "connector" ? sourceSpaceId : undefined,
          notionToken: apiAuthMode === "token" ? notionToken.trim() : undefined,
          initialItems: scan.items,
          workspaceName: scan.workspaceName,
          target: targetConfig,
          onProgress: setProgress,
          signal: controller.signal,
        });
      }
    } catch (err) {
      setError(userErrorMessage(err, "That didn't work"));
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  }

  const canStart = Boolean(token) && !running && !parsingZip && !discovering && (
    sourceTab === "zip"
      ? Boolean(zipPreview && zipPreview.pageCount > 0)
      : (apiAuthMode === "connector" ? Boolean(sourceSpaceId) : notionToken.trim().length > 0)
  ) && (targetMode === "new_space" || Boolean(targetSpaceId));

  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.processed / progress.total) * 100)) : 0;

  return (
    <div className="space-y-5" data-testid="notion-migration-panel">
      {/* Source Mode Switch */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => { setSourceTab("api"); setError(null); }}
          className={actionClass({ variant: sourceTab === "api" ? "primary" : "secondary", size: "sm" })}
          disabled={running}
        >
          <Layers className="size-3.5" />
          Connected Notion (API)
        </button>
        <button
          type="button"
          onClick={() => { setSourceTab("zip"); setError(null); }}
          className={actionClass({ variant: sourceTab === "zip" ? "primary" : "secondary", size: "sm" })}
          disabled={running}
        >
          <FileArchive className="size-3.5" />
          Notion Export (.zip)
        </button>
      </div>

      {/* Source Input */}
      {sourceTab === "zip" ? (
        <div className="space-y-3 rounded-lg border border-border/70 bg-background/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Notion Markdown &amp; CSV Export (.zip)</p>
              <p className="text-xs text-muted-foreground">
                In Notion: Settings → Export all workspace content → Markdown &amp; CSV. Nested or split Part ZIPs are supported.
              </p>
            </div>
            <button
              type="button"
              disabled={running || parsingZip}
              onClick={() => fileInputRef.current?.click()}
              className={actionClass({ variant: "secondary", size: "sm" })}
            >
              {parsingZip ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
              {zipPreview ? "Choose different ZIP" : "Select .zip file(s)"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,application/zip"
              multiple
              className="hidden"
              data-testid="notion-export-zip-input"
              onChange={(event) => void handleZipFiles(event.target.files)}
            />
          </div>
          {zipPreview ? (
            <div className="rounded-md bg-muted/40 px-3 py-2 text-xs text-foreground">
              <span className="font-medium">{zipPreview.workspaceName}</span>
              {" · "}
              {zipPreview.pageCount} pages
              {zipPreview.databaseCount > 0 ? ` (${zipPreview.databaseCount} databases)` : ""}
              {zipPreview.assetCount > 0 ? ` · ${zipPreview.assetCount} attachments` : ""}
              {zipPreview.unpacked.zipCount > 1 ? ` · ${zipPreview.unpacked.zipCount} ZIP archives merged` : ""}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border border-border/70 bg-background/60 p-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {adminSpaces.length > 0 ? (
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="notion-api-auth"
                  checked={apiAuthMode === "connector"}
                  disabled={running}
                  onChange={() => { setApiAuthMode("connector"); setDiscovered(null); }}
                />
                Use Space&apos;s Notion connection
              </label>
            ) : null}
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                name="notion-api-auth"
                checked={apiAuthMode === "token"}
                disabled={running}
                onChange={() => { setApiAuthMode("token"); setDiscovered(null); }}
              />
              Use Notion integration token
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {apiAuthMode === "connector" && adminSpaces.length > 0 ? (
              <select
                value={sourceSpaceId}
                disabled={running || discovering}
                onChange={(event) => { setSourceSpaceId(event.target.value); setDiscovered(null); }}
                aria-label="Source Space with Notion connection"
                className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-3 text-sm"
              >
                {adminSpaces.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            ) : (
              <Input
                type="password"
                value={notionToken}
                disabled={running || discovering}
                onChange={(event) => { setNotionToken(event.target.value); setDiscovered(null); }}
                placeholder="ntn_... or secret_..."
                aria-label="Notion integration token"
                className="h-9 min-w-0 flex-1 font-mono text-xs"
              />
            )}
            <button
              type="button"
              disabled={running || discovering || (apiAuthMode === "connector" ? !sourceSpaceId : !notionToken.trim())}
              onClick={() => void handleDiscover()}
              className={actionClass({ variant: "secondary", size: "sm" })}
            >
              {discovering ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              Scan Notion
            </button>
          </div>

          {discovered ? (
            <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-foreground">
              <span className="font-medium">{discovered.workspaceName || "Notion workspace"}</span>
              {" · "}
              {discovered.items.length} items found via search (nested child pages and database rows are also traversed automatically during import).
            </p>
          ) : null}
        </div>
      )}

      {/* Destination: New Space OR Merge into Existing Space */}
      <div className="space-y-3 rounded-lg border border-border/70 bg-background/60 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Destination</p>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="notion-target-mode"
              checked={targetMode === "new_space"}
              disabled={running}
              onChange={() => { setTargetMode("new_space"); resetSessionKey(); }}
            />
            Import into a new Space
          </label>
          {adminSpaces.length > 0 ? (
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="notion-target-mode"
                checked={targetMode === "existing_space"}
                disabled={running}
                onChange={() => { setTargetMode("existing_space"); resetSessionKey(); }}
              />
              Merge into an existing Space
            </label>
          ) : null}
        </div>

        {targetMode === "new_space" ? (
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground" htmlFor="notion-new-space-name">New Space name</label>
            <Input
              id="notion-new-space-name"
              value={newSpaceName}
              disabled={running}
              onChange={(event) => setNewSpaceName(event.target.value)}
              placeholder={zipPreview?.workspaceName || discovered?.workspaceName || "My Notion Space"}
              className="h-9 text-sm"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="notion-existing-space">Target Space</label>
                <select
                  id="notion-existing-space"
                  value={targetSpaceId}
                  disabled={running}
                  onChange={(event) => setTargetSpaceId(event.target.value)}
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
                >
                  {adminSpaces.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="notion-wrap-root">Optional wrapper root page</label>
                <Input
                  id="notion-wrap-root"
                  value={wrapInRootTitle}
                  disabled={running}
                  onChange={(event) => setWrapInRootTitle(event.target.value)}
                  placeholder="Leave empty to merge at top level"
                  className="h-9 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="notion-visibility">Imported page visibility</label>
                <select
                  id="notion-visibility"
                  value={accessMode}
                  disabled={running}
                  onChange={(event) => setAccessMode(event.target.value === "restricted" ? "restricted" : "open")}
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
                >
                  <option value="open">Open to Space members</option>
                  <option value="restricted">Restricted to me only (recommended for private exports)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="notion-duplicate-policy">If previously imported</label>
                <select
                  id="notion-duplicate-policy"
                  value={onDuplicate}
                  disabled={running}
                  onChange={(event) => setOnDuplicate(event.target.value === "update" ? "update" : "skip")}
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
                >
                  <option value="skip">Skip already imported pages</option>
                  <option value="update">Update changed pages (keeps history)</option>
                </select>
              </div>
            </div>

            {targetIsShared && accessMode === "open" ? (
              <p className={noticeClass("attention", "flex items-start gap-2 text-xs")}>
                <AlertTriangle className={statusInkClass("attention", "mt-0.5 size-3.5 shrink-0")} />
                <span>
                  This Space has multiple members. Notion full exports may include private teamspaces; switch visibility to{" "}
                  <strong>Restricted to me only</strong> if you want to review imported pages before sharing.
                </span>
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!canStart}
          onClick={() => void handleRun(false)}
          className={actionClass({ variant: "primary" })}
          data-testid="notion-migration-start-btn"
        >
          {running ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <FolderPlus className="size-4" />}
          {running
            ? "Importing…"
            : targetMode === "new_space"
              ? "Import into new Space"
              : "Merge into Space"}
        </button>
        {running ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className={actionClass({ variant: "secondary" })}
          >
            Cancel
          </button>
        ) : null}
        {!running && progress && (progress.failed.length > 0 || error) ? (
          <button
            type="button"
            onClick={() => void handleRun(true)}
            className={actionClass({ variant: "secondary" })}
            data-testid="notion-migration-retry-btn"
          >
            <RefreshCw className="size-4" />
            Retry into same Space
          </button>
        ) : null}
        {!running && progress?.targetSpace && onOpenSpacePages ? (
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
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">{error}</p>
      ) : null}

      {/* Progress & Honest Summary */}
      {progress ? (
        <div className="space-y-2 rounded-lg border border-border/70 bg-muted/30 p-3 text-xs" data-testid="notion-migration-progress">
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
        </div>
      ) : null}
    </div>
  );
}
