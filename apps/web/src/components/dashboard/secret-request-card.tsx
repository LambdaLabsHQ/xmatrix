"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { Check, KeyRound, Loader2, Settings2 } from "lucide-react";
import {
  HUB_ROUTES, parseSecretAccessRequestCard, parseSecretRequestCard, WEB_PROXY_ROUTES,
  type SecretAccessRequestCard, type SecretRequestCard,
} from "@xmatrix/protocol";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { userErrorMessage } from "@/lib/user-facing-error";
import { AskCard, AskError, HandleInSidePanelButton } from "./ask-card";
import { ActionButton } from "./request-card-primitives";

export function secretRequestMetadata(metadata: Record<string, unknown> | undefined): SecretRequestCard | null {
  return parseSecretRequestCard(metadata?.secretRequest);
}

export function secretAccessRequestMetadata(metadata: Record<string, unknown> | undefined): SecretAccessRequestCard | null {
  return parseSecretAccessRequestCard(metadata?.secretAccessRequest);
}

const ManageSecretsContext = createContext<(() => void) | null>(null);
export const ManageSecretsProvider = ManageSecretsContext.Provider;

function ManageSecretsButton() {
  const manageSecrets = useContext(ManageSecretsContext);
  return manageSecrets && <ActionButton variant="secondary" icon={Settings2} onClick={manageSecrets}>Manage</ActionButton>;
}

interface SecretRequestStatus {
  saved: boolean;
  readable: boolean;
  canApprove: boolean;
  envName?: string;
}

interface SecretAccessStatus {
  access: Map<string, { automatic: boolean; envName?: string }>;
  canApprove: boolean;
}

const SETTLED_STATUS_MS = 30_000;

function parseRequestStatus(payload: Record<string, unknown>): SecretRequestStatus {
  const secret = payload.secret as { envName?: unknown } | undefined;
  return {
    saved: payload.saved === true,
    readable: payload.readable === true,
    canApprove: payload.canApprove === true,
    ...(typeof secret?.envName === "string" ? { envName: secret.envName } : {}),
  };
}

function parseAccessStatus(payload: Record<string, unknown>): SecretAccessStatus {
  const rows = Array.isArray(payload.secrets) ? (payload.secrets as Array<Record<string, unknown>>) : [];
  return {
    canApprove: payload.canApprove === true,
    access: new Map(rows.filter((row) => typeof row.secretRef === "string").map((row) => [
      String(row.secretRef),
      { automatic: row.access === "auto", ...(typeof row.envName === "string" ? { envName: row.envName } : {}) },
    ])),
  };
}

function useSecretCardFlow<TStatus>({
  request, token, queryKey, parse, isSettled, buildFulfillBody, failureAction, onFulfilled,
}: {
  request: SecretRequestCard | SecretAccessRequestCard;
  token?: string | null;
  queryKey: readonly unknown[];
  parse: (payload: Record<string, unknown>) => TStatus;
  isSettled: (status: TStatus | undefined) => boolean;
  buildFulfillBody: (status: TStatus | undefined) => Record<string, unknown>;
  failureAction: Parameters<typeof userErrorMessage>[1];
  onFulfilled?: () => void;
}) {
  const queryClient = useQueryClient();
  const refs = "secretRefs" in request ? { secretRefs: request.secretRefs } : { secretRef: request.secretRef };
  const statusQuery = useQuery<TStatus>({
    queryKey,
    enabled: Boolean(token),
    retry: false,
    staleTime: (query) => (isSettled(query.state.data) ? SETTLED_STATUS_MS : 0),
    queryFn: ({ signal }) => xmatrixHubRead<Record<string, unknown>>({
      hubPath: HUB_ROUTES.secret_request_status, webUrl: WEB_PROXY_ROUTES.secret_request_status,
      token: token!, signal, method: "POST", body: { runId: request.runId, channelId: request.channelId, ...refs },
    }).then(parse),
  });
  const fulfill = useMutation({
    mutationFn: () => xmatrixApiRequest<Record<string, unknown>>({
      url: WEB_PROXY_ROUTES.secret_request_fulfill, token: token!, method: "POST", body: buildFulfillBody(statusQuery.data),
    }).then(parse),
    onSuccess: (next) => {
      onFulfilled?.();
      queryClient.setQueryData(queryKey, next);
    },
  });
  return {
    statusQuery,
    status: statusQuery.data,
    busy: fulfill.isPending,
    error: fulfill.error ? userErrorMessage(fulfill.error, failureAction) : null,
    submit: fulfill.mutate,
  };
}

function SecretAsk({
  who, kind, question, detail, settled, canApprove, query, error, list, onHandleInSidePanel, children,
}: {
  who?: string;
  kind: string;
  question: ReactNode;
  detail?: ReactNode;
  settled: string | false;
  canApprove: boolean | undefined;
  query: Pick<UseQueryResult<unknown>, "isLoading" | "error" | "refetch">;
  error: string | null;
  list?: ReactNode;
  onHandleInSidePanel?: () => void;
  children: ReactNode;
}) {
  return (
    <AskCard
      who={who || "An Agent"}
      kind={kind}
      icon={<KeyRound className="size-3.5" />}
      open={canApprove === true && !settled}
      question={question}
      detail={detail}
      status={settled ? { tone: "settled", label: settled }
        : canApprove === false && { tone: "secondary", label: "A Space admin answers" }}
    >
      {query.isLoading && <AnimatedIcon icon={Loader2} className="mt-2 flex size-3.5 animate-spin text-muted-foreground" />}
      <AskError error={error} loadError={query.error} action="Couldn't load this secret request" onRetry={() => void query.refetch()} />
      {list}
      {onHandleInSidePanel ? (
        canApprove && !settled ? <div className="mt-3"><HandleInSidePanelButton onClick={onHandleInSidePanel} /></div> : null
      ) : (
        canApprove && (settled ? <div className="mt-3"><ManageSecretsButton /></div> : children)
      )}
    </AskCard>
  );
}

export function SecretRequestCardView({ request, messageId, token, userId, onHandleInSidePanel }: {
  request: SecretRequestCard;
  messageId?: string;
  token?: string | null;
  userId: string;
  onHandleInSidePanel?: () => void;
}) {
  const [value, setValue] = useState("");
  const { statusQuery, status, busy, error, submit } = useSecretCardFlow<SecretRequestStatus>({
    request,
    token,
    queryKey: ["secret-request-status", userId, request.channelId, request.runId, request.secretRef],
    parse: parseRequestStatus,
    isSettled: (data) => Boolean(data?.readable),
    buildFulfillBody: () => ({ ...request, ...(messageId ? { messageId } : {}), ...(value.trim() ? { value } : {}) }),
    failureAction: "Couldn't save the secret",
    onFulfilled: () => setValue(""),
  });
  const needsValue = !status?.saved;
  const envName = status?.envName ?? request.envName;
  const reason = request.reason || request.description;
  return (
    <SecretAsk
      who={request.agentName}
      kind="Secret"
      settled={Boolean(status?.readable) && "In use"}
      canApprove={status && status.canApprove === true}
      query={statusQuery}
      error={error}
      onHandleInSidePanel={onHandleInSidePanel}
      question={<>
        {status ? <>{needsValue ? "Give" : "Let"} {request.agentName || "this Agent"} {needsValue ? "the secret" : "use the secret"}</>
          : "Secret request for"}{" "}
        <span className="font-mono text-[0.92em]">{request.secretRef}</span>{status && "?"}
      </>}
      detail={<>
        {envName && <>Set as <span className="font-mono">{envName}</span></>}
        {envName && reason && " · "}
        {reason && <>“{reason}”</>}
      </>}
    >
      <form className="mt-3 space-y-2" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <input
            id={`secret-request-${request.runId}-${request.secretRef}`}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={value}
            disabled={busy}
            onChange={(event) => setValue(event.target.value)}
            placeholder={needsValue ? "Paste the value here" : "New value (optional)"}
            className="h-7 min-w-40 flex-1 rounded-md border border-border px-2 font-mono text-xs text-foreground"
            aria-label={`Value for secret ${request.secretRef}`}
          />
          <ActionButton type="submit" busy={busy} disabled={busy || (needsValue && !value.trim())} icon={Check}>
            {needsValue ? "Save" : "Let it use this secret"}
          </ActionButton>
          <ManageSecretsButton />
        </div>
        <p className="text-xs text-muted-foreground">
          Stored encrypted in this Space&apos;s secrets. This Agent uses it right away and never sees it in chat.
        </p>
      </form>
    </SecretAsk>
  );
}

export function SecretAccessRequestCardView({ request, messageId, token, userId, onHandleInSidePanel }: {
  request: SecretAccessRequestCard;
  messageId?: string;
  token?: string | null;
  userId: string;
  onHandleInSidePanel?: () => void;
}) {
  const [declined, setDeclined] = useState<ReadonlySet<string>>(new Set());
  const { statusQuery, status, busy, error, submit } = useSecretCardFlow<SecretAccessStatus>({
    request,
    token,
    queryKey: ["secret-access-request-status", userId, request.channelId, request.runId, request.secretRefs],
    parse: parseAccessStatus,
    isSettled: (data) => request.secretRefs.every((ref) => data?.access.get(ref)?.automatic),
    buildFulfillBody: (data) => ({
      runId: request.runId,
      channelId: request.channelId,
      ...(messageId ? { messageId } : {}),
      secretRefs: request.secretRefs.filter((ref) => data?.access.get(ref)?.automatic === false && !declined.has(ref)),
    }),
    failureAction: "Couldn't change these secrets",
  });
  const canApprove = status?.canApprove === true;
  const asking = request.secretRefs.filter((ref) => status?.access.get(ref)?.automatic === false);
  const chosen = asking.filter((ref) => !declined.has(ref));
  const done = Boolean(status) && asking.length === 0;
  const lone = request.secretRefs.length === 1 ? request.secretRefs[0] : undefined;
  return (
    <SecretAsk
      who={request.agentName}
      kind="Secret access"
      settled={done && "Automatic"}
      canApprove={status && canApprove}
      query={statusQuery}
      error={error}
      onHandleInSidePanel={onHandleInSidePanel}
      question={lone
        ? <>Let Agents read <span className="font-mono text-[0.92em]">{lone}</span> without asking?</>
        : `Let Agents read these ${request.secretRefs.length} secrets without asking?`}
      detail={request.reason && <>“{request.reason}”</>}
      list={status && !lone && (done ? (
        <details className="mt-2 text-[13px]">
          <summary className="cursor-pointer text-muted-foreground">{request.secretRefs.length} secrets</summary>
          <ul className="mt-1 space-y-0.5 font-mono [overflow-wrap:anywhere]">
            {request.secretRefs.map((ref) => <li key={ref}>{ref}</li>)}
          </ul>
        </details>
      ) : onHandleInSidePanel ? (
        <ul className="mt-2 space-y-0.5 text-[13px] font-mono [overflow-wrap:anywhere]">
          {request.secretRefs.map((ref) => <li key={ref}>{ref}</li>)}
        </ul>
      ) : (
        <ul className="mt-2 space-y-1">
          {request.secretRefs.map((ref) => {
            const held = status.access.get(ref);
            return (
              <li key={ref}>
                <label className="flex min-w-0 items-start gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-3.5 shrink-0"
                    checked={held?.automatic === true || (held !== undefined && !declined.has(ref))}
                    disabled={busy || !canApprove || held?.automatic !== false}
                    onChange={(event) => setDeclined((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.delete(ref);
                      else next.add(ref);
                      return next;
                    })}
                    aria-label={`Read ${ref} without asking`}
                  />
                  <span className="min-w-0 font-mono text-foreground [overflow-wrap:anywhere]">{ref}</span>
                  {held?.automatic !== false && (
                    <span className="shrink-0 text-muted-foreground">
                      {held ? "Already automatic" : "Not saved in this Space"}
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      ))}
    >
      <div className="mt-3 space-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ActionButton busy={busy} disabled={busy || chosen.length === 0} onClick={() => void submit()} icon={Check}>
            {chosen.length === 1 ? "Let Agents read it without asking" : `Let Agents read these ${chosen.length} without asking`}
          </ActionButton>
          <ManageSecretsButton />
        </div>
        <p className="text-xs text-muted-foreground">
          Any Agent in this Space then reads a ticked secret when it needs it, with no card. Change it back in Space settings.
        </p>
      </div>
    </SecretAsk>
  );
}
