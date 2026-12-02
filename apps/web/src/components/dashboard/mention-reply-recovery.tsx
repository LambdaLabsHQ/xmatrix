"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SerializedAgentMessageExecution } from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { recoverReply, replyRecoveryError, type ReplyRecoveryResult } from "./reply-recovery-client";
import { formatZonedDateTime } from "./time-display";
import { userErrorMessage } from "@/lib/user-facing-error";

export function MentionReplyRecovery({ execution }: { execution: SerializedAgentMessageExecution }) {
  const { user, session } = useAuth();
  if (!user || !session?.access_token || !execution.recoveryAvailable || execution.finalReply) return null;
  return <RecoveryState key={`${execution.id}:${user.id}`} execution={execution} userId={user.id} token={session.access_token} />;
}

function RecoveryState({ execution, userId, token }: { execution: SerializedAgentMessageExecution; userId: string; token: string }) {
  const fetcher = useXMatrixQueryFetch(userId);
  const queries = useQueryClient();
  const active = useRef<AbortController | null>(null);
  const pending = useRef<{ requestId: string; messageId?: string } | null>(null);
  useEffect(() => () => { active.current?.abort(); pending.current = null; }, [execution.id, userId]);
  // The last answer stays shown while a retry is on its way: a choice among saved replies keeps its buttons.
  const [result, setResult] = useState<ReplyRecoveryResult | null>(null);
  // Recovery is one request: whether it is on its way and how it failed are read from it.
  const recovery = useMutation({
    mutationFn: async (asked: { requestId: string; messageId?: string }) => {
      const controller = new AbortController(); active.current = controller;
      const value = await recoverReply(fetcher, { channelId: execution.channelId, bindingId: execution.id, token, ...asked }, controller.signal);
      pending.current = null;
      if (value.status === "committed") await queries.invalidateQueries({ queryKey: ["agent-launches", execution.channelId, `user:${userId}`] });
      return value;
    },
    onSuccess: (value) => setResult(value),
  });
  const busy = recovery.isPending;
  const error = recovery.error ? userErrorMessage(recovery.error, "Couldn't confirm the recovery")
    : !busy && result?.status === "unavailable" ? replyRecoveryError(result.code) : null;
  function recover(messageId?: string) {
    if (!token || busy) return;
    if (!pending.current || pending.current.messageId !== messageId) pending.current = { requestId: crypto.randomUUID(), messageId };
    recovery.mutate(pending.current);
  }
  const retryClass = "app-invocation-retry mt-0 w-full border-0 px-3 py-[9px] rounded-lg bg-primary text-primary-foreground font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-wait pointer-coarse:min-h-[44px]";
  return <div className="app-invocation-reply-recovery mt-1 pt-2 grid gap-2" aria-busy={busy}>
    <p className="app-invocation-description m-0 text-muted-foreground [overflow-wrap:anywhere]">Recover the saved reply for this input. This does not start another turn.</p>
    {result?.status === "selection_required" ? <>
      <p className="app-invocation-description m-0 text-muted-foreground [overflow-wrap:anywhere]">Choose the saved reply to recover:</p>
      {result.candidates.map(candidate => <button key={candidate.messageId} type="button" className={retryClass}
        disabled={busy} onClick={() => recover(candidate.messageId)}>
        Reply from {formatZonedDateTime(new Date(candidate.createdAt * 1000).toISOString())}
      </button>)}
    </> : <button type="button" className={retryClass} disabled={busy || result?.status === "committed"}
      onClick={() => recover()}>{busy ? "Checking saved reply…" : result?.status === "committed" ? "Reply receipt confirmed" : "Recover saved reply"}</button>}
    {error && <p role="alert" className="app-invocation-action-error text-destructive">{error}</p>}
    {result?.status === "committed" && <p role="status" className="app-invocation-description m-0 text-muted-foreground [overflow-wrap:anywhere]">Publication confirmed. Updating this invocation’s status.</p>}
  </div>;
}
