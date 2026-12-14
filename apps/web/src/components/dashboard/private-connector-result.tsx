"use client";

import { useCallback, useRef, useState } from "react";
import { channelBlockRevealPolicy } from "@xmatrix/core-mbt";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import {
  PRIVATE_CONNECTOR_RESULT_GC_TIME_MS,
  PRIVATE_CONNECTOR_RESULT_STALE_TIME_MS,
  privateConnectorResultQueryKey,
  readPrivateConnectorResult,
  type PrivateConnectorResultState,
} from "@/lib/private-connector-result";
import { parseGmailMessage } from "@/lib/gmail-message";
import { GmailMessageCard } from "./gmail-message-card";
import { parseConnectorReceiptValue } from "@/lib/evaluated-value";
import { ConnectorResultLinkAction } from "./connector-result-link";
import { ValueInspector } from "./value-inspector";
import { RichMessageContent } from "./workspace-shell-rich-message";

/** Private values never enter the shared message model, quote/selection actions or Markdown media. */
export function PrivateConnectorResult({ channelId, messageId, ownerUserId, ownerName, token, compact = false }: {
  channelId: string; messageId: string; ownerUserId: string; token: string | null;
  /** Who else may read it, when the reader knows them by name. */
  ownerName?: string;
  /** One line of a list: the original as plain text, then who can see it. */
  compact?: boolean;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const owns = Boolean(user?.id && user.id === ownerUserId);
  const [manualRetryCount, setManualRetryCount] = useState(0);
  const query = useQuery<PrivateConnectorResultState>({
    queryKey: privateConnectorResultQueryKey(user?.id ?? "anonymous", channelId, messageId),
    enabled: Boolean(owns && token),
    staleTime: PRIVATE_CONNECTOR_RESULT_STALE_TIME_MS,
    gcTime: PRIVATE_CONNECTOR_RESULT_GC_TIME_MS,
    retry: false,
    queryFn: ({ signal }) => readPrivateConnectorResult(queryClient, {
      userId: user!.id,
      token: token!,
      channelId,
      messageId,
      signal,
    }),
  });

  // Z3-proved per-block reveal & late-arrival isolation: once a private result
  // has revealed a terminal state (ok or unavailable/failed), a late background
  // arrival under the same message never silently expands layout unless the
  // reader explicitly triggers Retry.
  const revealKey = `${channelId}:${messageId}`;
  const revealedRef = useRef<{
    key: string;
    revealed: boolean;
    retryVersion: number;
    detail: string | undefined;
    unavailable: boolean;
  }>({ key: revealKey, revealed: false, retryVersion: 0, detail: undefined, unavailable: false });
  if (revealedRef.current.key !== revealKey) {
    revealedRef.current = { key: revealKey, revealed: false, retryVersion: manualRetryCount, detail: undefined, unavailable: false };
  }

  const rawDetail = owns && query.data?.status === "ok" ? query.data.detail : undefined;
  const rawUnavailable = owns && (query.isError || query.data?.status === "unavailable");
  const isManualRetry = manualRetryCount > revealedRef.current.retryVersion;
  const decision = channelBlockRevealPolicy({
    alreadyRevealed: revealedRef.current.revealed,
    layoutDepsReady: !owns || rawDetail !== undefined,
    depFailedOrTimedOut: rawUnavailable,
    // The compact log still displays the result. Freezing its loading
    // placeholder would prevent the first response from ever appearing.
    isCollapsedDetail: false,
    revealedBlockVersion: 1,
    incomingBlockVersion: 1,
    revealedStreamProgress: 0,
    incomingStreamProgress: 0,
    isManualRetry,
  });
  if (decision.allowLayoutMutation) {
    revealedRef.current = {
      key: revealKey,
      revealed: decision.nextRevealed,
      retryVersion: manualRetryCount,
      detail: rawDetail,
      unavailable: rawUnavailable,
    };
  }
  const detail = revealedRef.current.revealed ? revealedRef.current.detail : rawDetail;
  const unavailable = revealedRef.current.revealed ? revealedRef.current.unavailable : rawUnavailable;

  const handleRetry = useCallback(() => {
    setManualRetryCount((count) => count + 1);
    void query.refetch();
  }, [query]);

  const email = detail === undefined ? undefined : parseGmailMessage(detail);
  const parsed = detail === undefined || email ? undefined : parseConnectorReceiptValue(detail);
  if (compact) return <>
    {detail !== undefined ? <span className="block whitespace-pre-wrap" data-testid="private-connector-result">
      {email ? `${email.subject || "(no subject)"} — ${email.fromName || email.fromAddress}` : detail}</span>
      : owns ? <span className="block">{unavailable ? "Private result is unavailable" : "Loading private result…"}</span> : null}
    <span className="flex items-center gap-1 text-[12px]"><Lock aria-hidden="true" className="size-3" />
      {owns ? "Only you can see this result" : `Only ${ownerName ?? "its owner"} can see this result`}</span>
  </>;
  return <div>
    {email && <div data-testid="private-connector-result"><GmailMessageCard message={email} /></div>}
    {/* Once the original is shown, the header's lock says who can see it; only a missing original needs words. */}
    {detail === undefined && (
      <p className="app-connector-receipt-private mt-[3px] flex items-center gap-1.5 pl-[22px] text-[12.5px] text-muted-foreground">
        <Lock aria-hidden="true" className="size-3 flex-none" />
        <span>
          {owns
            ? unavailable ? "Private result is unavailable" : "Loading private result…"
            : `Private result · visible to ${ownerName ?? "its owner"} and the Agent that ran it`}
        </span>
        {owns && unavailable && (
          <button
            type="button"
            data-testid="private-connector-result-retry"
            onClick={(event) => {
              event.stopPropagation();
              handleRetry();
            }}
            className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-foreground/80 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <RefreshCw className="size-3" aria-hidden="true" />
            Retry
          </button>
        )}
      </p>
    )}
    {parsed && <div className="app-connector-receipt-detail mt-[3px] pl-[22px] [overflow-wrap:anywhere]">
      <div data-testid="private-connector-result" className="max-h-80 overflow-auto [overflow-wrap:anywhere]">
        {parsed.evaluated ? (
          <ValueInspector evaluated={parsed.evaluated} />
        ) : (
          <RichMessageContent body={parsed.strippedText} allowExternalMedia={false} />
        )}
      </div>
      {parsed.link && <ConnectorResultLinkAction link={parsed.link} />}
    </div>}
  </div>;
}
