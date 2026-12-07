import type { QueryClient } from "@tanstack/react-query";
import type {
  AgentInvocationQueryPage,
  ChannelOpenBundle,
  PageMessageEdit,
} from "@xmatrix/protocol";

const BUNDLE_SIDECAR_TTL_MS = 60_000;

interface CachedBundledLaunches {
  readonly receivedAt: number;
  readonly sourceMessageIds: readonly string[];
  readonly page: AgentInvocationQueryPage;
}

interface CachedBundledPageEdits {
  readonly receivedAt: number;
  readonly messageIds: readonly string[];
  readonly spaceId: string;
  readonly edits: readonly PageMessageEdit[];
}

function bundledLaunchesKey(userId: string, channelId: string) {
  return ["channel-open-bundle-launches", userId, channelId] as const;
}

function bundledPageEditsKey(userId: string, channelId: string) {
  return ["channel-open-bundle-page-edits", userId, channelId] as const;
}

/**
 * Hydrates React Query caches from a `channel_open_bundle` (delivered via WS
 * `user_focus_channel` or static-URL `POST /api/channels/open`), eliminating
 * redundant per-channel HTTP requests and CORS preflights on open/switch.
 */
export function applyChannelOpenBundleToCaches(
  queryClient: QueryClient,
  userId: string,
  bundle: ChannelOpenBundle | null | undefined,
): void {
  if (!bundle || !userId || !bundle.channelId) return;
  const { channelId } = bundle;
  const now = Date.now();

  if (Array.isArray(bundle.evaluationTraces)) {
    queryClient.setQueryData(
      ["channel-evaluation-traces", channelId],
      bundle.evaluationTraces,
      { updatedAt: now },
    );
  }

  if (Array.isArray(bundle.pendingCrossSpaceReads)) {
    const mapped = bundle.pendingCrossSpaceReads.flatMap((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
      const grant = raw as {
        id?: unknown;
        spaceId?: unknown;
        ownerUserId?: unknown;
        agentName?: unknown;
      };
      if (typeof grant.id !== "string" || typeof grant.spaceId !== "string" || typeof grant.ownerUserId !== "string") {
        return [];
      }
      const request = {
        grantId: grant.id,
        spaceId: grant.spaceId,
        ownerUserId: grant.ownerUserId,
        ...(typeof grant.agentName === "string" && grant.agentName ? { agentName: grant.agentName } : {}),
      };
      queryClient.setQueryData(
        ["cross-space-read-grant", userId, request.spaceId, request.grantId],
        raw,
        { updatedAt: now },
      );
      return [request];
    });
    queryClient.setQueryData(
      ["channel-pending-cross-space-reads", userId, channelId],
      mapped,
      { updatedAt: now },
    );
  }

  if (Array.isArray(bundle.connectorActionRequests)) {
    queryClient.setQueryData(
      ["connector-action-approvals", userId, channelId],
      bundle.connectorActionRequests,
      { updatedAt: now },
    );
  }

  if (bundle.outline && Array.isArray(bundle.outline.entries)) {
    queryClient.setQueryData(
      ["channel-outline", channelId],
      bundle.outline.entries,
      { updatedAt: now },
    );
  }

  if (bundle.agentLaunches && Array.isArray(bundle.agentLaunches.sourceMessageIds)) {
    queryClient.setQueryData<CachedBundledLaunches>(
      bundledLaunchesKey(userId, channelId),
      {
        receivedAt: now,
        sourceMessageIds: bundle.agentLaunches.sourceMessageIds,
        page: bundle.agentLaunches.page,
      },
      { updatedAt: now },
    );
  }

  if (bundle.pageEdits && Array.isArray(bundle.pageEdits.messageIds)) {
    queryClient.setQueryData<CachedBundledPageEdits>(
      bundledPageEditsKey(userId, channelId),
      {
        receivedAt: now,
        messageIds: bundle.pageEdits.messageIds,
        spaceId: bundle.pageEdits.spaceId,
        edits: Array.isArray(bundle.pageEdits.edits) ? (bundle.pageEdits.edits as PageMessageEdit[]) : [],
      },
      { updatedAt: now },
    );
  }
}

/** Returns a fresh bundled `AgentInvocationQueryPage` when 100% of `sourceMessageIds` were already fetched on open. */
export function readBundledAgentLaunches(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | undefined,
  sourceMessageIds: readonly string[],
): AgentInvocationQueryPage | undefined {
  if (!userId || !channelId || sourceMessageIds.length === 0) return undefined;
  const cached = queryClient.getQueryData<CachedBundledLaunches>(bundledLaunchesKey(userId, channelId));
  if (!cached || Date.now() - cached.receivedAt > BUNDLE_SIDECAR_TTL_MS) return undefined;
  const covered = new Set(cached.sourceMessageIds);
  if (!sourceMessageIds.every((id) => covered.has(id))) return undefined;
  return cached.page;
}

/** Returns fresh bundled page edits when 100% of `messageIds` were already fetched on open. */
export function readBundledPageEdits(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | null | undefined,
  messageIds: readonly string[],
): { edits: PageMessageEdit[] } | undefined {
  if (!userId || !channelId || messageIds.length === 0) return undefined;
  const cached = queryClient.getQueryData<CachedBundledPageEdits>(bundledPageEditsKey(userId, channelId));
  if (!cached || Date.now() - cached.receivedAt > BUNDLE_SIDECAR_TTL_MS) return undefined;
  const covered = new Set(cached.messageIds);
  if (!messageIds.every((id) => covered.has(id))) return undefined;
  const requested = new Set(messageIds);
  return {
    edits: cached.edits.filter((edit) => requested.has(edit.messageId)),
  };
}

/** Clears message-scoped sidecar bundle caches for `channelId` after a new or edited message arrives. */
export function invalidateChannelOpenBundleSidecars(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
): void {
  if (!userId || !channelId) return;
  queryClient.removeQueries({ queryKey: bundledLaunchesKey(userId, channelId), exact: true });
  queryClient.removeQueries({ queryKey: bundledPageEditsKey(userId, channelId), exact: true });
}
