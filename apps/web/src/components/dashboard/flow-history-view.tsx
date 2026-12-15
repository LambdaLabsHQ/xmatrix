"use client";

import { useCallback, useMemo, useState } from "react";
import { DocumentHeaderFrame } from "@/components/document/document-header";
import { WorkspaceHistoryNav } from "./workspace-nav-controls";
import {
  PageHistoryBar,
  PageHistoryDocument,
  PageHistoryRail,
  PageRewindColumn,
  PageRewindDock,
  useDocumentHistory,
  type DocumentHistorySource,
} from "@/components/pages/page-history";
import { PageReplayStage } from "@/components/pages/page-replay";
import { useOptionalAuthUserId } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { cn } from "@/lib/utils";

import { readLegacyFlowDrafts } from "./legacy-flow-drafts";

export interface FlowHistoryViewProps {
  readonly spaceId: string | null | undefined;
  readonly channelId: string;
  readonly token: string;
  readonly revisionKey: string | number;
  readonly phone: boolean;
  readonly onClose: () => void;
}

/**
 * Unified Version History & animated Replay view for Flows (M3A), reusing the
 * exact same proofreader diff, brass margin gutter, version rail, and Replay
 * stage engine as Memory Pages.
 */
export function FlowHistoryView({
  channelId,
  spaceId,
  token,
  revisionKey,
  phone,
  onClose,
}: FlowHistoryViewProps) {
  const userId = useOptionalAuthUserId();
  const readRevisionBody = useCallback(
    (revision: number, signal?: AbortSignal) =>
      pageApi.channelDocumentRevision(channelId, token, revision, signal).then((result) => result.body),
    [channelId, token],
  );

  const source = useMemo<DocumentHistorySource>(
    () => ({
      domain: "channel",
      cacheScope: [channelId, revisionKey],
      listRevisions: (signal) =>
        pageApi.channelDocumentHistory(channelId, token, signal).then((result) => result.revisions),
      readRevision: (revision, signal) => readRevisionBody(revision, signal),
    }),
    [channelId, revisionKey, token, readRevisionBody],
  );

  // Use revision 1 as the baseline so Replay plays the Flow's evolution out of the box.
  const history = useDocumentHistory({
    open: true,
    headRevision: null,
    since: 1,
    source,
  });

  const replayBase = useMemo(
    () => history.revisions.find((rev) => rev.revision === 1) ?? null,
    [history.revisions],
  );
  const replayTicks = useMemo(
    () => [...history.news].sort((a, b) => a.revision - b.revision),
    [history.news],
  );
  const isReplaying = Boolean(history.replay && replayBase && replayTicks.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="flow-history-view">
      <DocumentHeaderFrame
        className={phone ? "flex shrink-0 flex-wrap items-center gap-1.5 px-[var(--mobile-content-inset,1.75rem)] py-1" : undefined}
        testId="flow-history-controls"
        left={
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {!phone && <WorkspaceHistoryNav />}
            <PageHistoryBar
              history={history}
              canEdit={false}
              onClose={onClose}
              replayControls={!phone}
              backLabel="Back to the flow"
            />
          </div>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-10">
        {!history.loading && !history.failed && userId && spaceId && (
          <LocalFlowDrafts key={JSON.stringify([userId, spaceId, channelId])} userId={userId} spaceId={spaceId} channelId={channelId} />
        )}
        {history.revisions.length === 0 && !history.failed ? (
          <p className="text-sm text-muted-foreground" role="status">
            {history.loading ? "Reading the flow’s history…" : "No versions yet."}
          </p>
        ) : (
          <div className={cn("mx-auto flex w-full max-w-5xl items-start gap-8", phone && "flex-col gap-4")}>
            <div className="min-w-0 flex-1">
              {phone && !isReplaying && (
                <PageHistoryRail
                  history={history}
                  fold
                  conversationName={() => null}
                  onOpenConversation={() => {}}
                />
              )}
              {isReplaying ? (
                <PageReplayStage
                  readRevision={(revision) => readRevisionBody(revision)}
                  since={replayBase!}
                  ticks={replayTicks}
                  paused={Boolean(history.replay?.paused)}
                  speed={history.speed}
                  onProgress={(pos) => history.setReplay((current) => (current ? { ...current, ...pos } : current))}
                  onDone={() => history.setReplay(null)}
                />
              ) : (
                <PageHistoryDocument history={history} />
              )}
            </div>
            {!phone && (
              <aside className="sticky top-4 w-60 shrink-0">
                {isReplaying ? (
                  <PageRewindColumn history={history} />
                ) : (
                  <PageHistoryRail
                    history={history}
                    fold={false}
                    conversationName={() => null}
                    onOpenConversation={() => {}}
                  />
                )}
              </aside>
            )}
          </div>
        )}
      </div>
      {phone && isReplaying && (
        <div className="shrink-0 border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur max-md:backdrop-blur-none pointer-coarse:backdrop-blur-none">
          <PageRewindDock history={history} />
        </div>
      )}
    </div>
  );
}

function LocalFlowDrafts(scope: { userId: string; spaceId: string; channelId: string }) {
  const [drafts] = useState(() => readLegacyFlowDrafts(scope));
  const [open, setOpen] = useState(false);
  if (!drafts.length) return null;
  return (
    <details className="mx-auto mb-6 max-w-5xl text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Local drafts on this device</summary>
      {open && (
        <>
          <p className="mt-2 text-muted-foreground">
            An earlier version saved these drafts in this browser. Check the current Flow before copying any missing text.
          </p>
          {drafts.map((draft) => (
            <pre key={draft.id} className="mt-3 max-h-60 select-text overflow-auto whitespace-pre-wrap break-words border-l-2 border-border pl-3 font-sans">
              {draft.text}
            </pre>
          ))}
        </>
      )}
    </details>
  );
}
