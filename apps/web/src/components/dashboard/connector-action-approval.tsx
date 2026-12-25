"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Send, X } from "lucide-react";
import { APP_CONNECTOR_PROVIDER_MANIFESTS, HUB_ROUTES, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { userErrorMessage } from "@/lib/user-facing-error";
import { AskCard, HandleInSidePanelButton } from "./ask-card";
import { CalendarEventPreview, calendarApprovalQuestion, calendarEventDraft, type CalendarEventDraft } from "./calendar-event-preview";
import { refetchUnlessHumanPush } from "./workspace-resource-push";
import { usePostPaintScopeReady } from "./use-post-paint-scope-ready";

interface ActionApproval {
  requestId: string;
  channelId: string;
  providerId: string;
  actionId: string;
  requestedBy: string;
  preview: Record<string, string>;
  expiresAt: string;
}

function queryKey(userId: string, channelId?: string) { return ["connector-action-approvals", userId, channelId]; }

/**
 * The requests waiting in one Channel for this admin's answer. The Hub
 * announces a request staged or answered (`connector_action_requests`), so an
 * open Channel reads the list then, and on a timer only while the socket is down.
 */
export function useConnectorActionApprovals(userId: string, channelId: string | undefined,
  token: string | null | undefined, enabled: boolean): ActionApproval[] {
  const postPaintReady = usePostPaintScopeReady(channelId, Boolean(enabled && token && channelId && userId));
  const query = useQuery({
    queryKey: queryKey(userId, channelId), enabled: postPaintReady, staleTime: 60_000, retry: false,
    refetchInterval: () => refetchUnlessHumanPush(10_000),
    refetchOnWindowFocus: true,
    queryFn: ({ signal }) => xmatrixHubRead<{ requests: ActionApproval[] }>({
      hubPath: HUB_ROUTES.channel_connector_action_requests(channelId!),
      webUrl: WEB_PROXY_ROUTES.channel_connector_action_requests(channelId!),
      token: token!,
      signal,
    }).then(result => result.requests ?? []),
  });
  return query.data ?? [];
}

/** Preview is fetched as a current admin, never taken from a message's caller-controlled metadata. */
export function ConnectorActionApproval({ request, token, userId, onHandleInSidePanel }: {
  request: ActionApproval;
  token: string | null | undefined;
  userId: string;
  onHandleInSidePanel?: () => void;
}) {
  const queryClient = useQueryClient();
  // The decision is one request: whether it is on its way, how it failed and what it settled as are read from it.
  const decision = useMutation({
    mutationFn: (answer: "allow" | "disallow") => xmatrixApiRequest<{ request: { status: string } }>({
      url: WEB_PROXY_ROUTES.channel_connector_action_request(request.channelId, request.requestId),
      token: token!, method: "POST", body: { decision: answer },
    }),
    onSuccess: (_data, answer) => {
      void queryClient.invalidateQueries({ queryKey: queryKey(userId, request.channelId) });
      if (answer === "allow") {
        window.setTimeout(() => {
          void getDesktopBridge()?.requestStoreReview?.().catch(() => undefined);
        }, 1_500);
      }
    },
  });
  const busy = decision.isPending;
  const error = decision.error ? userErrorMessage(decision.error, "Couldn't record your decision") : null;
  const settled = decision.data?.request.status ?? null;
  const decide = decision.mutate;
  const app = APP_CONNECTOR_PROVIDER_MANIFESTS.find(manifest => manifest.id === request.providerId);
  let calendar: CalendarEventDraft | null = null;
  let previewError: string | null = app ? null : `This web version does not know the app ${request.providerId}; reload to update it`;
  if (app && request.providerId === "googlecalendar") {
    const parsed = calendarEventDraft(request.preview);
    if ("problem" in parsed) previewError = parsed.problem; else calendar = parsed;
  }
  const question = calendar ? calendarApprovalQuestion(calendar)
    : request.providerId === "gmail" ? "Send this email?" : `Allow ${app?.name ?? request.providerId} ${request.actionId}?`;
  return (
    <AskCard who={app?.name ?? request.providerId} kind="Action approval" icon={<Send className="size-3.5" />}
      open={!settled} question={question}
      detail="Your answer covers this request only. The next request asks again."
      status={settled ? { tone: "settled", label: settled } : null}>
      {calendar ? <CalendarEventPreview draft={calendar} /> : previewError ? null : <>
        <dl className="mt-2 space-y-1 text-sm">
          {Object.entries(request.preview).filter(([key]) => key !== "body" && key !== "text").map(([key, value]) => (
            <div key={key}><dt className="inline font-semibold capitalize">{key}: </dt><dd className="inline [overflow-wrap:anywhere]">{value}</dd></div>
          ))}
        </dl>
        <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{request.preview.body ?? request.preview.text}</pre>
      </>}
      {previewError && <p role="alert" className="mt-2 text-xs text-destructive">{previewError}. Disallow it and ask the Agent again.</p>}
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {!settled && (onHandleInSidePanel ? (
        <div className="mt-3">
          <HandleInSidePanelButton onClick={onHandleInSidePanel} />
        </div>
      ) : <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy || Boolean(previewError)} onClick={() => void decide("allow")} className={actionClass({ variant: "primary", size: "sm" })}>
          {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Allow once
        </button>
        <button type="button" disabled={busy} onClick={() => void decide("disallow")} className={actionClass({ variant: "secondary", size: "sm" })}>
          <X className="size-3.5" /> Disallow
        </button>
      </div>)}
    </AskCard>
  );
}
