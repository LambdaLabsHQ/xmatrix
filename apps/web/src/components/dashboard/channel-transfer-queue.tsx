"use client";
import { actionClass } from "@/components/ui/action-tone";
import { memo } from "react";
import { ErrorNotice } from "@/components/ui/error-notice";
import { errorFromResponse, isTransientFailure, unexpectedResponse } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { userErrorMessage } from "@/lib/user-facing-error";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HUB_ROUTES, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { refetchUnlessHumanPush } from "./workspace-resource-push";
import { usePostPaintScopeReady } from "./use-post-paint-scope-ready";

type Proposal = {
  id: string; sourceSpaceId: string; targetSpaceId: string; channelId: string;
  sourceName: string; targetName: string; status: string; expiresAt: string;
  tree: { id: string; name: string }[]; lostUserIds: string[]; lostAgentIds: string[]; lostUsers?: { id: string; name: string }[];
  outbound: { userId: string } | null; inbound: { userId: string } | null;
  canAckOutbound: boolean; canAckInbound: boolean;
};

export const ChannelTransferQueue = memo(function ChannelTransferQueue({ token, userId, spaceId, channelId, enabled = true }: {
  token?: string | null; userId: string; spaceId: string; channelId?: string; enabled?: boolean;
}) {
  const client = useQueryClient();
  const fetch = useXMatrixQueryFetch(userId);
  const postPaintReady = usePostPaintScopeReady(
    `${spaceId}:${channelId ?? ""}`,
    Boolean(enabled && token && spaceId),
  );
  const query = useQuery({ queryKey: ["channel-transfers", userId, spaceId, channelId ?? ""],
    enabled: postPaintReady, staleTime: 60_000, refetchInterval: () => refetchUnlessHumanPush(15_000),
    queryFn: async ({ signal }) => {
      const querySuffix = channelId ? `?channelId=${encodeURIComponent(channelId)}` : "";
      const response = await xmatrixHubRead<{ proposals: Proposal[] }>({
        hubPath: `${HUB_ROUTES.space_channel_transfers(spaceId)}${querySuffix}`,
        webUrl: `${WEB_PROXY_ROUTES.space_channel_transfers(spaceId)}${querySuffix}`,
        token: token!,
        signal,
      });
      if (!response || !Array.isArray(response.proposals)) throw unexpectedResponse("Transfer proposals");
      return response.proposals;
    },
  });
  // A confirmation is one request, one at a time: whether it is on its way and how it failed are read from it.
  const confirming = useMutation({
    mutationFn: async ({ proposal, role }: { proposal: Proposal; role: "outbound" | "inbound" }) => {
      const response = await fetch(WEB_PROXY_ROUTES.channel_transfer_ack(proposal.sourceSpaceId, proposal.id), {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!response.ok) throw await errorFromResponse(response);
      await client.invalidateQueries({ queryKey: ["channel-transfers", userId] });
    },
  });
  const busy = confirming.isPending;
  const error = confirming.error ? userErrorMessage(confirming.error, "Couldn't confirm the transfer") : null;
  function acknowledge(proposal: Proposal, role: "outbound" | "inbound") {
    if (!busy) confirming.mutate({ proposal, role });
  }
  if (!enabled) return null;
  // A background poll that failed in passing retries on its own; it is not worth a panel.
  if (!query.data?.length && (!query.error || isTransientFailure(query.error))) return null;
  return <section aria-label="Channel transfer confirmations" className="max-h-80 overflow-auto border-b border-border p-3 text-sm">
    <h3 className="font-semibold">Channel transfers</h3>
    {error ? <p role="alert" className="text-destructive">{error}</p>
      : <ErrorNotice error={query.error} action="Couldn't load transfer proposals" onRetry={() => void query.refetch()} />}
    {query.data?.map((proposal) => {
      const expired = new Date(proposal.expiresAt).getTime() <= Date.now();
      return <article key={proposal.id} className="space-y-2 border-b border-border py-3 last:border-0">
        <p className="font-medium">{proposal.tree.find((item) => item.id === proposal.channelId)?.name} · {proposal.sourceName} → {proposal.targetName}</p>
        <details><summary>{proposal.tree.length} Channels · review access changes</summary>
          <ul>{proposal.tree.map((item) => <li key={item.id}>{item.name} <span className="text-muted-foreground">({item.id})</span></li>)}</ul>
          <p>People losing access: {(proposal.lostUsers?.map((person) => `${person.name} (${person.id})`) ?? proposal.lostUserIds).join(", ") || "None"}</p>
          <p>Agents losing access: {proposal.lostAgentIds.join(", ") || "None"}</p>
        </details>
        <p>Outbound: {proposal.outbound ? `confirmed by ${proposal.outbound.userId}` : "awaiting source admin"}. Inbound: {proposal.inbound ? `confirmed by ${proposal.inbound.userId}` : "awaiting target admin"}.</p>
        {proposal.status === "completed" ? <p>Transfer completed. <button className="underline" onClick={() => window.location.reload()}>Refresh channels</button></p>
          : expired ? <p>Expired. Create a new proposal.</p> : <div className="flex flex-wrap gap-2">
            {(["outbound", "inbound"] as const).map((role) => <button key={role} type="button"
              className={actionClass({ variant: "secondary", size: "md" })}
              disabled={Boolean(busy) || Boolean(proposal[role]) || !(role === "outbound" ? proposal.canAckOutbound : proposal.canAckInbound)}
              onClick={() => void acknowledge(proposal, role)}>
              {role === "outbound" ? "Confirm outbound" : "Confirm inbound"}
            </button>)}
            {proposal.outbound && proposal.inbound && <button type="button" disabled={Boolean(busy)}
              className={actionClass({ variant: "secondary", size: "md" })} onClick={() => void acknowledge(proposal,
                proposal.canAckOutbound ? "outbound" : "inbound")}>Retry confirmed transfer</button>}
          </div>}
      </article>;
    })}
  </section>;
});
