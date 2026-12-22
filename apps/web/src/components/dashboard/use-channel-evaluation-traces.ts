"use client";

import { useQuery } from "@tanstack/react-query";
import {
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  type BlockEvaluationTraceRecord,
  type ChannelEvaluationTracesResponse,
} from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { channelEvaluationTracesQueryKey } from "./channel-open-bundle-cache";
import { usePostPaintScopeReady } from "./use-post-paint-scope-ready";

const EMPTY_TRACES: readonly BlockEvaluationTraceRecord[] = [];

export function useChannelEvaluationTraces(
  channelId: string | undefined,
  token: string | null | undefined,
  enabled = true,
): readonly BlockEvaluationTraceRecord[] {
  const { user } = useAuth();
  const userId = user?.id ?? "anonymous";
  const postPaintReady = usePostPaintScopeReady(channelId, Boolean(enabled && channelId && token));
  const query = useQuery({
    queryKey: channelEvaluationTracesQueryKey(userId, channelId ?? ""),
    enabled: postPaintReady,
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      xmatrixHubRead<ChannelEvaluationTracesResponse>({
        hubPath: HUB_ROUTES.channel_evaluation_traces(channelId!),
        webUrl: WEB_PROXY_ROUTES.channel_evaluation_traces(channelId!),
        token: token ?? "",
        signal,
      }).then((result) => (Array.isArray(result?.traces) ? result.traces : [])),
  });
  return query.data ?? EMPTY_TRACES;
}
