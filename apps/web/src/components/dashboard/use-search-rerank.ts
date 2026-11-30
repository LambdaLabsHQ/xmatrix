"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  SearchRerankUnavailable, type SearchRerankCandidate, type SearchRerankReading,
} from "./workspace-search-rank";

/** Asks Jev once the reader pauses, so typing does not spend a call per key. */
const RERANK_AFTER_MS = 300;
/** Past this the ranked results simply stay as they are. */
const DEADLINE_MS = 1_500;

export type WorkspaceSearchRerank = {
  spaceId: string;
  rerank: (query: string, candidates: readonly SearchRerankCandidate[], signal: AbortSignal) =>
    Promise<SearchRerankReading>;
};

const readingKey = (key: string) => ["search-rerank", key] as const;
const unavailableKey = (spaceId: string) => ["search-rerank-unavailable", spaceId] as const;

/**
 * Jev's reading of the current search, or null while there is none: before the
 * pause, while it is asked, after a failure or timeout, and in a Space not on Pro.
 */
export function useSearchRerank(rerank: WorkspaceSearchRerank | undefined, query: string,
  candidates: readonly SearchRerankCandidate[], enabled: boolean): SearchRerankReading | null {
  const queryClient = useQueryClient();
  const text = query.trim();
  const active = enabled && !!rerank && !!text && candidates.length >= 2
    && !queryClient.getQueryData<boolean>(unavailableKey(rerank.spaceId));
  const key = active ? JSON.stringify([rerank.spaceId, text.toLocaleLowerCase(),
    candidates.map((candidate) => [candidate.key, candidate.title])]) : "";
  const [current, setCurrent] = useState<{ key: string; reading: SearchRerankReading } | null>(null);
  const latest = useRef({ rerank, text, candidates });
  latest.current = { rerank, text, candidates };

  useEffect(() => {
    if (!key) return;
    const cached = queryClient.getQueryData<SearchRerankReading>(readingKey(key));
    if (cached) {
      setCurrent({ key, reading: cached });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const { rerank: ask, text: asked, candidates: shown } = latest.current;
      if (!ask) return;
      const deadline = window.setTimeout(() => controller.abort(), DEADLINE_MS);
      void ask.rerank(asked, shown, controller.signal).then((reading) => {
        queryClient.setQueryData(readingKey(key), reading);
        if (!controller.signal.aborted) setCurrent({ key, reading });
      }, (error: unknown) => {
        if (error instanceof SearchRerankUnavailable) queryClient.setQueryData(unavailableKey(ask.spaceId), true);
      }).finally(() => window.clearTimeout(deadline));
    }, RERANK_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, queryClient]);

  return key && current?.key === key ? current.reading : (key ? queryClient.getQueryData<SearchRerankReading>(readingKey(key)) ?? null : null);
}
