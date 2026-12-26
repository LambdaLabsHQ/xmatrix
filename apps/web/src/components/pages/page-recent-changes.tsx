"use client";

import { useMemo } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { useAuth } from "@/lib/auth-context";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { pageRevisionBodyQueryKey } from "@/lib/pages/page-document-query";
import { readCachedPageRevisionBody, writeCachedPageRevisionBody } from "@/lib/pages/page-presentation-cache";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { resolveRecentDiffBaselineRevision } from "./page-recent-changes-model";
import type { RecentDiffReport } from "./page-recent-diff";

export { pageRevisionBodyQueryKey };

/** Prefetch & query options for an immutable baseline revision body with 0-RTT memory & IndexedDB short-circuit. */
export function pageRecentDiffBaselinePrefetchOptions(
  userId: string | null,
  spaceId: string,
  pageId: string,
  token: string,
  baselineRevision: number,
) {
  return {
    ...flowLayoutRetention,
    queryKey: pageRevisionBodyQueryKey(userId, spaceId, pageId, baselineRevision),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ client, signal }: { client?: QueryClient; signal: AbortSignal }) => {
      const revDoc = client?.getQueryData<PageDocument>(
        xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "page-document-revision", [
          spaceId,
          pageId,
          baselineRevision,
        ]),
      );
      if (typeof revDoc?.body === "string") return revDoc.body;
      const cached = await readCachedPageRevisionBody(userId, spaceId, pageId, baselineRevision);
      if (cached !== null) return cached;
      const result = await pageApi.read(spaceId, pageId, token, baselineRevision, signal);
      void writeCachedPageRevisionBody(userId, spaceId, pageId, baselineRevision, result.page.body);
      return result.page.body;
    },
  };
}

/** Hydrates an already-cached immutable revision body from IndexedDB into React Query for 0-RTT diff paint. */
export async function hydrateCachedPageRevisionBody(
  queryClient: QueryClient,
  userId: string | null,
  spaceId: string,
  pageId: string,
  revision: number | null,
): Promise<string | null> {
  if (!userId || !spaceId || !pageId || revision === null || revision < 1) return null;
  const queryKey = pageRevisionBodyQueryKey(userId, spaceId, pageId, revision);
  const existing = queryClient.getQueryData<string>(queryKey);
  if (typeof existing === "string") return existing;
  const cached = await readCachedPageRevisionBody(userId, spaceId, pageId, revision);
  if (cached !== null && queryClient.getQueryData(queryKey) === undefined) {
    queryClient.setQueryData(queryKey, cached);
  }
  return cached;
}

export interface PageRecentDiffBaselineState {
  readonly baselineRevision: number | null;
  readonly unread: boolean;
  readonly body: string | null;
  readonly isLoading: boolean;
  readonly isError: boolean;
}

/**
 * Fetches the single immutable baseline revision body needed to overlay inline recent-change diffs
 * directly onto the live document (`visitSince` when unread, otherwise `headRevision - 1`).
 */
export function usePageRecentDiffBaseline({
  enabled,
  spaceId,
  pageId,
  token,
  headRevision,
  visitSince,
}: {
  readonly enabled: boolean;
  readonly spaceId: string | null;
  readonly pageId: string | null;
  readonly token: string;
  readonly headRevision: number | null;
  readonly visitSince: number | null;
}): PageRecentDiffBaselineState {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const { baselineRevision, unread } = useMemo(
    () => resolveRecentDiffBaselineRevision({ headRevision, visitSince }),
    [headRevision, visitSince],
  );

  const query = useQuery({
    ...pageRecentDiffBaselinePrefetchOptions(userId, spaceId ?? "", pageId ?? "", token, baselineRevision ?? 0),
    enabled: Boolean(enabled && spaceId && pageId && baselineRevision !== null),
  });

  return {
    baselineRevision,
    unread,
    body: typeof query.data === "string" ? query.data : null,
    isLoading: enabled && baselineRevision !== null && query.isPending,
    isError: enabled && baselineRevision !== null && query.isError,
  };
}

/**
 * Compact pure-paper floating diff stepper anchored at the top-right of the live document viewport:
 * shows only how many inline diffs exist (`1 / N`), `↑` / `↓` steppers, and `×` to hide the overlay.
 */
export function PageRecentDiffStepper({
  report,
  baselineRevision,
  unread,
  isLoading,
  isError,
  phone = false,
  onStep,
  onClose,
}: {
  readonly report: RecentDiffReport;
  readonly baselineRevision: number | null;
  readonly unread: boolean;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly phone?: boolean;
  readonly onStep: (delta: -1 | 1) => void;
  readonly onClose: () => void;
}) {
  const total = report.count;
  const label = isLoading
    ? "…"
    : isError
      ? "Error"
      : total > 0
        ? `${Math.min(report.current + 1, total)} / ${total}`
        : report.ready
          ? "0"
          : "…";
  const tooltip = baselineRevision !== null
    ? unread
      ? `Changes since your last visit (r${baselineRevision})`
      : `Changes since r${baselineRevision}`
    : "Recent changes";

  const controls = (
    <div
      role="region"
      aria-label="Recent changes navigation"
      data-testid="page-recent-diff-stepper"
      className={
        phone
          ? "inline-flex items-center gap-0.5 text-[12px] text-foreground"
          : "pointer-events-auto inline-flex items-center gap-0.5 rounded-[8px] border border-border/75 bg-[var(--app-panel-paper,var(--background))] py-0.5 pr-1 pl-2 text-[12px] text-foreground shadow-[0_1px_3px_oklch(0_0_0/0.06)]"
      }
    >
      {unread && (
        <span
          aria-label="New changes since your last visit"
          data-testid="page-recent-diff-unread"
          className="mr-1 size-[6px] shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
        />
      )}
      <span
        title={tooltip}
        data-testid="page-recent-diff-count"
        className="min-w-[2.25rem] pr-1 text-center font-[620] text-muted-foreground tabular-nums"
      >
        {label}
      </span>
      <button
        type="button"
        data-testid="page-recent-diff-prev"
        aria-label="Previous diff"
        title="Previous diff"
        disabled={total <= 1}
        onClick={() => onStep(-1)}
        className={actionClass({ variant: "quiet", size: "icon-sm" }, "cursor-pointer")}
      >
        <ChevronUp className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="page-recent-diff-next"
        aria-label="Next diff"
        title="Next diff"
        disabled={total <= 1}
        onClick={() => onStep(1)}
        className={actionClass({ variant: "quiet", size: "icon-sm" }, "cursor-pointer")}
      >
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="page-recent-diff-close"
        aria-label="Hide recent diffs"
        title="Hide diffs"
        onClick={onClose}
        className={actionClass({ variant: "quiet", size: "icon-sm" }, "cursor-pointer")}
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );

  if (phone) {
    return (
      <div
        className="flex shrink-0 items-center justify-end border-b border-border/45 bg-[var(--app-panel-paper,var(--background))] px-4 py-1"
        aria-live="polite"
      >
        {controls}
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none absolute top-3 right-4 z-20 flex justify-end"
      aria-live="polite"
    >
      {controls}
    </div>
  );
}
