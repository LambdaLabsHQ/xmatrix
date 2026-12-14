"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
  const [sessionId, setSessionId] = useState(0);

  return (
    <>
      <button
        type="button"
        data-testid="public-history-trigger"
        onClick={() => {
          setSessionId((current) => current + 1);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <History className="size-3.5" aria-hidden="true" />
        <span>History</span>
      </button>
      {open && (
        <PublicPageHistorySession
          key={sessionId}
          sessionId={sessionId}
          {...props}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/**
 * Isolates each public history modal open in its own ephemeral `QueryClient`,
 * clearing cached revisions and bodies immediately on close so revoked or updated
 * public history is never flashed from a prior open.
 */
function PublicPageHistorySession(
  props: PublicPageHistoryTriggerProps & { readonly sessionId: number; readonly onClose: () => void },
) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            gcTime: 0,
            staleTime: 0,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => () => {
    queryClient.clear();
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <PublicPageHistoryModal {...props} />
    </QueryClientProvider>
  );
}

function PublicPageHistoryModal({
  kind,
  spaceId,
  targetId,
  publicId,
  headRevision,
  sessionId,
  onClose,
}: PublicPageHistoryTriggerProps & { readonly sessionId: number; readonly onClose: () => void }) {
  const [revokedDuringSession, setRevokedDuringSession] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const readRevisionBody = useCallback(
    (revision: number, signal?: AbortSignal) => {
      const request = kind === "channel"
        ? pageApi
            .publicChannelRevision({ publicId, spaceId, channelId: targetId }, revision, signal)
            .then((result) => result.body)
        : pageApi
            .publicPageRevision({ publicId, spaceId, pageId: targetId }, revision, signal)
            .then((result) => result.body);
      return request.catch((cause) => {
        if (signal?.aborted || (cause instanceof DOMException && cause.name === "AbortError")) {
          throw cause;
        }
        setRevokedDuringSession(true);
        throw cause;
      });
    },
    [kind, publicId, spaceId, targetId],
  );

  const source = useMemo<DocumentHistorySource>(
    () => ({
      domain: kind,
      cacheScope: ["public-history", kind, publicId ?? `${spaceId}:${targetId}`, headRevision, sessionId],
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
    [kind, publicId, spaceId, targetId, headRevision, sessionId, readRevisionBody],
  );

  const history = useDocumentHistory({
    open: true,
    headRevision: null,
    since: "oldest",
    source,
  });

  const unavailable = history.failed || revokedDuringSession;
  const setReplay = history.setReplay;
  useEffect(() => {
    if (unavailable) setReplay(null);
  }, [unavailable, setReplay]);

  const replayBase = useMemo(
    () => (history.since === null ? null : history.revisions.find((rev) => rev.revision === history.since) ?? null),
    [history.revisions, history.since],
  );
  const replayTicks = useMemo(
    () => [...history.news].sort((a, b) => a.revision - b.revision),
    [history.news],
  );
  const canReplay = Boolean(!unavailable && replayBase && replayTicks.length > 0);
  const isReplaying = Boolean(canReplay && history.replay);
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
          replayControls={canReplay}
          backLabel={backLabel}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-10">
        {unavailable ? (
          <p className="mx-auto max-w-3xl py-12 text-sm text-muted-foreground" role="alert">
            Version history is no longer publicly available for this {kind === "channel" ? "flow" : "page"}.
          </p>
        ) : history.loading ? (
          <p className="mx-auto max-w-3xl py-12 text-sm text-muted-foreground" role="status">
            Reading version history…
          </p>
        ) : history.revisions.length === 0 ? (
          <p className="mx-auto max-w-3xl py-12 text-sm text-muted-foreground" role="status">
            No version history yet.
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
