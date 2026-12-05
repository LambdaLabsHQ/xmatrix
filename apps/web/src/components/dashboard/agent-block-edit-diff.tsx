"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  pageEditGlimpses,
  type BlockRevisionKind,
  type MessageSender,
  type PageEditSegment,
} from "@xmatrix/protocol";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { isSameHumanEditor, type CoEditActorIdentity } from "./collaborative-selection";

export interface ChannelBlockRevisionAuthor {
  kind: "user" | "agent" | "system";
  id: string;
  label?: string;
}

export interface ChannelBlockRevisionEntry {
  revision: number;
  kind: BlockRevisionKind;
  basedOnRevision: number | null;
  authors: readonly ChannelBlockRevisionAuthor[];
  body: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelBlockRevisionsPayload {
  blockId: string;
  channelId: string;
  currentVersion: number;
  recalledAt: string | null;
  revisions: readonly ChannelBlockRevisionEntry[];
}

export interface AgentEditDiffPair {
  beforeBody: string;
  afterBody: string;
  beforeRevision: number;
  afterRevision: number;
  targetRevision: number;
  expectedEntityVersion: number;
}

export interface BlockUndoOptions {
  targetRevision?: number;
  expectedEntityVersion?: number;
}

/**
 * Resolves the latest in-place edit (whether by a Human or an Agent) and its
 * pre-edit baseline from `data.block_revisions` history.
 *
 * - For chained Agent edits, walks back to the last non-agent baseline when
 *   present so a human reader sees the full cumulative Agent revision.
 * - For Human edits (or any other editor), compares against the immediate
 *   preceding revision so Human and Agent edits share identical diff visibility.
 * - Returns `null` when the latest revision is a restore/redaction or has no
 *   restorable prior snapshot.
 */
export function resolveAgentEditDiffPair(
  payload: Pick<ChannelBlockRevisionsPayload, "currentVersion" | "revisions"> | null | undefined,
  currentBody: string,
): AgentEditDiffPair | null {
  if (!payload || !Array.isArray(payload.revisions) || payload.revisions.length === 0) return null;
  const sorted = [...payload.revisions].sort((a, b) => b.revision - a.revision);
  const latest = sorted[0];
  if (!latest || latest.kind !== "edit") return null;
  const latestByAgent = latest.authors.some((author: ChannelBlockRevisionAuthor) => author.kind === "agent");

  const byRevision = new Map(sorted.map((entry) => [entry.revision, entry]));
  let baseline: ChannelBlockRevisionEntry | undefined;
  let cursor: ChannelBlockRevisionEntry | undefined = latest;
  const visited = new Set<number>();

  // Walk back past coalesced/chained Agent edits; for Human edits, step once to the prior revision.
  while (cursor && !visited.has(cursor.revision)) {
    visited.add(cursor.revision);
    const prev = cursor.basedOnRevision !== null
      ? byRevision.get(cursor.basedOnRevision)
      : sorted.find((entry) => entry.revision < cursor!.revision);
    if (!prev || prev.body === null) break;
    baseline = prev;
    if (!latestByAgent) break;
    const prevIsAgentEdit = prev.kind === "edit" && prev.authors.some((author: ChannelBlockRevisionAuthor) => author.kind === "agent");
    if (!prevIsAgentEdit) break;
    cursor = prev;
  }

  if (!baseline || baseline.body === null) return null;
  return {
    beforeBody: baseline.body,
    afterBody: latest.body ?? currentBody,
    beforeRevision: baseline.revision,
    afterRevision: latest.revision,
    targetRevision: baseline.revision,
    expectedEntityVersion: payload.currentVersion,
  };
}

function revisionAuthoredByHuman(
  entry: ChannelBlockRevisionEntry,
  editor: CoEditActorIdentity,
): boolean {
  if (entry.kind !== "edit" || entry.authors.length === 0) return false;
  return entry.authors.every((author) =>
    isSameHumanEditor(
      { kind: author.kind, userId: author.id, identityId: author.id, label: author.label },
      editor,
    ),
  );
}

/**
 * Resolves the pre-streak baseline body before consecutive edits by `editedBy`
 * from `/revisions`, used to restore unreduced cross-author inline co-edit traces
 * after a page reload without altering `AgentBlockEditDiff` undo semantics.
 */
export function resolveCoEditBaselineBody(
  payload: Pick<ChannelBlockRevisionsPayload, "revisions"> | null | undefined,
  currentBody: string,
  editedBy: CoEditActorIdentity | undefined,
): string | null {
  if (!editedBy || editedBy.kind !== "user") return null;
  if (!payload || !Array.isArray(payload.revisions) || payload.revisions.length === 0) return null;
  const sorted = [...payload.revisions].sort((a, b) => b.revision - a.revision);
  const latest = sorted[0];
  if (!latest || !revisionAuthoredByHuman(latest, editedBy)) return null;

  const byRevision = new Map(sorted.map((entry) => [entry.revision, entry]));
  let cursor: ChannelBlockRevisionEntry | undefined = latest;
  let baseline: ChannelBlockRevisionEntry | undefined;
  const visited = new Set<number>();

  while (cursor && !visited.has(cursor.revision)) {
    visited.add(cursor.revision);
    const prev = cursor.basedOnRevision !== null
      ? byRevision.get(cursor.basedOnRevision)
      : sorted.find((entry) => entry.revision < cursor!.revision);
    if (!prev || prev.body === null) break;
    baseline = prev;
    if (!revisionAuthoredByHuman(prev, editedBy)) break;
    cursor = prev;
  }

  if (!baseline || baseline.body === null || baseline.body === currentBody) return null;
  return baseline.body;
}

function editorDisplayName(editedBy: Pick<MessageSender, "kind" | "label" | "agentName">): string {
  const candidate = editedBy.label?.trim() || editedBy.agentName?.trim();
  return candidate || (editedBy.kind === "agent" ? "Agent" : "Editor");
}

function renderDiffSegments(segments: readonly PageEditSegment[]) {
  return segments.map((segment, index) => {
    if (segment.change === "added") {
      return (
        <ins
          key={index}
          className="no-underline border-b-[1.5px] border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_80%,transparent)] text-foreground [del+&]:ml-[0.28em]"
        >
          {segment.text}
        </ins>
      );
    }
    if (segment.change === "removed") {
      return (
        <del
          key={index}
          className="text-[var(--m-ink-secondary,var(--muted-foreground))] line-through decoration-current/55"
        >
          {segment.text}
        </del>
      );
    }
    return <span key={index}>{segment.text}</span>;
  });
}

/**
 * Lightweight pure-paper inline diff and one-click undo shown for any edited
 * block (Human or Agent alike). Uses live broadcast `livePreviousBody` for
 * instant zero-latency diffing and enriches with `/revisions` history when open.
 */
export function AgentBlockEditDiff({
  channelId,
  messageId,
  currentBody,
  livePreviousBody,
  entityVersion,
  editedBy,
  token,
  canUndo,
  onUndo,
}: {
  channelId: string;
  messageId: string;
  currentBody: string;
  livePreviousBody?: string;
  entityVersion?: number;
  editedBy: Pick<MessageSender, "kind" | "label" | "agentName">;
  token: string | null;
  canUndo: boolean;
  onUndo?: (options?: BlockUndoOptions) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<ChannelBlockRevisionsPayload | null>(null);

  useEffect(() => {
    setRevisions(null);
    setError(null);
  }, [currentBody, messageId]);

  const loadRevisions = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const payload = await xmatrixHubRead<ChannelBlockRevisionsPayload>({
        hubPath: `${HUB_ROUTES.channel_message_revisions(channelId, messageId)}?limit=10`,
        webUrl: `${WEB_PROXY_ROUTES.channel_message_revisions(channelId, messageId)}?limit=10`,
        token,
      });
      setRevisions(payload);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Couldn't load edit diff.");
    } finally {
      setLoading(false);
    }
  }, [channelId, messageId, token]);

  useEffect(() => {
    if (open && !revisions && !loading && !error) {
      void loadRevisions();
    }
  }, [error, loadRevisions, loading, open, revisions]);

  const handleToggleDiff = useCallback(() => {
    setOpen((wasOpen) => {
      const next = !wasOpen;
      if (next) setError(null);
      return next;
    });
  }, []);

  const revisionDiffPair = useMemo(
    () => resolveAgentEditDiffPair(revisions, currentBody),
    [currentBody, revisions],
  );
  const diffPair = useMemo<AgentEditDiffPair | null>(() => {
    if (revisionDiffPair) return revisionDiffPair;
    if (typeof livePreviousBody === "string" && livePreviousBody !== currentBody) {
      const afterRev = typeof entityVersion === "number" && entityVersion > 1 ? entityVersion : 2;
      return {
        beforeBody: livePreviousBody,
        afterBody: currentBody,
        beforeRevision: Math.max(1, afterRev - 1),
        afterRevision: afterRev,
        targetRevision: Math.max(1, afterRev - 1),
        expectedEntityVersion: afterRev,
      };
    }
    return null;
  }, [currentBody, entityVersion, livePreviousBody, revisionDiffPair]);
  const glimpses = useMemo(
    () => (diffPair ? pageEditGlimpses(diffPair.beforeBody, diffPair.afterBody) : []),
    [diffPair],
  );
  const addedCount = useMemo(() => glimpses.filter((item) => item.kind !== "removed").length, [glimpses]);
  const removedCount = useMemo(() => glimpses.filter((item) => item.kind !== "added").length, [glimpses]);

  const handleUndo = useCallback(async () => {
    if (!onUndo || undoing) return;
    setUndoing(true);
    setError(null);
    try {
      await onUndo(
        diffPair
          ? {
              targetRevision: diffPair.targetRevision,
              expectedEntityVersion: diffPair.expectedEntityVersion,
            }
          : undefined,
      );
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Couldn't undo agent edit.");
    } finally {
      setUndoing(false);
    }
  }, [diffPair, onUndo, undoing]);

  const editorLabel = editorDisplayName(editedBy);

  return (
    <div className="mt-1 select-none" data-testid="agent-block-edit-whisper">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-[1.4] text-muted-foreground">
        <span>Edited by {editorLabel}</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          data-action="toggle-agent-edit-diff"
          aria-expanded={open}
          onClick={handleToggleDiff}
          className="cursor-pointer font-medium text-muted-foreground underline-offset-2 transition hover:text-foreground hover:underline"
        >
          {open ? "Hide diff" : "View diff"}
        </button>
        {canUndo && onUndo && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              data-action="undo-agent-edit"
              disabled={undoing}
              onClick={() => void handleUndo()}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-muted-foreground underline-offset-2 transition hover:text-foreground hover:underline disabled:cursor-wait disabled:opacity-55"
            >
              <RotateCcw aria-hidden="true" className="size-3 shrink-0" />
              <span>{undoing ? "Undoing…" : "Undo"}</span>
            </button>
          </>
        )}
      </div>
      {error && !diffPair && (
        <p role="alert" className="mt-1 text-[12px] text-destructive">
          {error}
        </p>
      )}
      {open && (
        <div
          data-testid="agent-block-edit-diff"
          className="mt-1.5 border-l-2 border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_45%,transparent)] pl-3 text-[13.5px] leading-[1.6] select-text"
        >
          {loading && !diffPair ? (
            <p className="text-[12px] text-muted-foreground">Loading revision diff…</p>
          ) : diffPair ? (
            <>
              <div className="mb-1 flex items-center gap-2 text-[11.5px] text-muted-foreground tabular-nums">
                <span>v{diffPair.beforeRevision} → v{diffPair.afterRevision}</span>
                {addedCount > 0 && (
                  <span className="font-semibold text-[var(--m-ink-attention,var(--accent))]">+{addedCount}</span>
                )}
                {removedCount > 0 && <span className="font-semibold">−{removedCount}</span>}
              </div>
              {glimpses.length > 0 ? (
                <div className="space-y-1">
                  {glimpses.map((item, idx) => (
                    <div
                      key={idx}
                      data-diff-kind={item.kind}
                      className="break-words text-foreground"
                    >
                      {renderDiffSegments(item.segments)}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-muted-foreground">No visible text difference.</p>
              )}
            </>
          ) : !error ? (
            <p className="text-[12px] text-muted-foreground">Earlier revision text is unavailable.</p>
          ) : null}
        </div>
      )}
    </div>
  );
}
