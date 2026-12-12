"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { History } from "lucide-react";
import type { PublicShareKind } from "@xmatrix/protocol";
import {
  PageHistoryBar,
  PageHistoryDocument,
  PageHistoryRail,
  PageRewindColumn,
  useDocumentHistory,
  type DocumentHistorySource,
} from "@/components/pages/page-history";
import { PageReplayStage } from "@/components/pages/page-replay";
import { pageApi } from "@/lib/pages/page-client";

export interface PublicPageHistoryTriggerProps {
  readonly kind: PublicShareKind;
  readonly spaceId: string;
  readonly targetId: string;
  readonly publicId?: string | null;
  readonly headRevision: number;
}

/**
 * Interactive read-only version history viewer for published Pages and Flows where the author
 * explicitly opted in (`publicHistoryEnabled === true`). Fetches revisions lazily on open from
 * fail-closed public history routes; never rendered when public history is disabled.
 */
export function PublicPageHistoryTrigger(props: PublicPageHistoryTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-testid="public-history-trigger"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <History className="size-3.5" aria-hidden="true" />
        <span>History</span>
      </button>
      {open && <PublicPageHistoryModal {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function PublicPageHistoryModal({
  kind,
  spaceId,
  targetId,
  publicId,
  headRevision,
  onClose,
}: PublicPageHistoryTriggerProps & { readonly onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const readRevisionBody = useCallback(
    (revision: number, signal?: AbortSignal) => {
      if (kind === "channel") {
        return pageApi
          .publicChannelRevision({ publicId, spaceId, channelId: targetId }, revision, signal)
          .then((result) => result.body);
      }
      return pageApi
        .publicPageRevision({ publicId, spaceId, pageId: targetId }, revision, signal)
        .then((result) => result.body);
    },
    [kind, publicId, spaceId, targetId],
  );

  const source = useMemo<DocumentHistorySource>(
    () => ({
      domain: kind,
      cacheScope: ["public-history", kind, publicId ?? `${spaceId}:${targetId}`, headRevision],
      listRevisions: (signal) => {
        if (kind === "channel") {
          return pageApi
            .publicChannelHistory({ publicId, spaceId, channelId: targetId }, signal)
            .then((result) => result.revisions);
        }
        return pageApi
          .publicPageHistory({ publicId, spaceId, pageId: targetId }, signal)
          .then((result) => result.revisions);
      },
      readRevision: (revision, signal) => readRevisionBody(revision, signal),
    }),
    [kind, publicId, spaceId, targetId, headRevision, readRevisionBody],
  );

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
  const backLabel = kind === "channel" ? "Back to the flow" : "Back to the page";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Version history"
      data-testid="public-history-viewer"
      className="fixed inset-0 z-50 flex flex-col bg-[var(--app-panel-paper)] text-foreground"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/60 px-4 py-2">
        <PageHistoryBar
          history={history}
          canEdit={false}
          onClose={onClose}
          replayControls
          backLabel={backLabel}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-10">
        {history.failed ? (
          <p className="mx-auto max-w-3xl py-12 text-sm text-muted-foreground" role="alert">
            Version history is no longer publicly available for this {kind === "channel" ? "flow" : "page"}.
          </p>
        ) : history.revisions.length === 0 ? (
          <p className="mx-auto max-w-3xl py-12 text-sm text-muted-foreground" role="status">
            Reading version history…
          </p>
        ) : (
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:flex-row md:items-start md:gap-8">
            <div className="min-w-0 flex-1">
              <div className="md:hidden">
                {!isReplaying && (
                  <PageHistoryRail
                    history={history}
                    fold
                    conversationName={() => null}
                    onOpenConversation={() => {}}
                  />
                )}
              </div>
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
            <aside className="hidden w-64 shrink-0 md:block" aria-label="Revisions">
              <div className="sticky top-0">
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
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
