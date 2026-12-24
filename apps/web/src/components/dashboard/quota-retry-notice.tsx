"use client";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import {
  WEB_PROXY_ROUTES,
  type AgentQuotaRetry,
  type AgentQuotaRetryChoice,
  type CommandResultProblemHandoff,
} from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { xmatrixRawResponse } from "@/lib/query/api-client";
import { LiveWorkControlsContext } from "./live-work-mark";
import { ProblemCard } from "./problem-card";
import {
  cleanProviderFailureSummary,
  turnFailureSummary,
  type UsageLimitHandoffLiveState,
} from "./turn-failure";
import {
  InlineHandoffAction,
  UsageLimitHandoffNotice,
  formatAutoHandoffFailureCopy,
  formatQuotaResetUtc,
} from "./usage-limit-handoff";
/** Mounting only reads the offer. The author explicitly selects waiting;
 * the Hub's durable coordinator works even while every browser is closed. */
export function QuotaRetryNotice({
  id,
  channelId,
  body,
  handoff,
  handoffLiveState,
  sourceInstanceId,
  sourceAgent,
  sourceHarness,
  sourceMachineId,
  sourceOwnerUserId,
  resetsAt,
  onJumpToMessage,
  spaceId,
  token,
  userId,
  footerAction,
}: {
  id: string;
  channelId: string;
  body: string;
  handoff?: CommandResultProblemHandoff;
  handoffLiveState?: UsageLimitHandoffLiveState;
  sourceInstanceId?: string;
  sourceAgent?: string;
  sourceHarness?: string;
  sourceMachineId?: string;
  sourceOwnerUserId?: string;
  resetsAt?: string;
  onJumpToMessage?: (messageId: string) => void;
  spaceId: string | null;
  token: string | null;
  userId: string;
  footerAction?: ReactNode;
}) {
  const locale = useOnboardingLocale(spaceId, token, userId);
  const zh = locale === "zh";
  const copy = PROBLEM_COPY[locale];
  const controls = useContext(LiveWorkControlsContext);
  const [retry, setRetry] = useState<AgentQuotaRetry | null>(null);
  const [manualHandoff, setManualHandoff] = useState<CommandResultProblemHandoff | null>(null);
  const [readFailed, setFailed] = useState(false);
  const [readRevision, setReadRevision] = useState(0);
  const version = useRef(0);
  const url = WEB_PROXY_ROUTES.channel_quota_retry(channelId, id);
  const effectiveHandoff = handoff?.status === "handed_off" ? handoff : (manualHandoff ?? handoff);
  const reset = formatQuotaResetUtc(resetsAt, locale);
  const resetLabel = reset ? copy.quotaResets(reset) : undefined;
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      const current = ++version.current;
      try {
        const response = await xmatrixRawResponse(url, {
          cache: "no-store",
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!response.ok) throw new Error("Could not read quota retry");
        const value = (await response.json()) as AgentQuotaRetry;
        if (disposed || current !== version.current) return;
        setRetry(value);
        if (["offered", "waiting", "dispatching"].includes(value.state) && Date.parse(value.expiresAt) > Date.now())
          timer = setTimeout(() => void read(), 30000);
      } catch {
        if (!disposed) setFailed(true);
      }
    };
    void read();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [token, url, readRevision]);
  // A choice is one request: whether it is on its way and whether it failed are read from it. A failed read of
  // the offer is a note of its own.
  const choice = useMutation({
    mutationFn: async (action: AgentQuotaRetryChoice) => {
      const response = await xmatrixRawResponse(url, {
        method: "POST",
        cache: "no-store",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "content-type": "application/json",
        },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) throw new Error("Could not change quota retry");
      return (await response.json()) as AgentQuotaRetry;
    },
    onSuccess: (value) => setRetry(value),
    onSettled: () => {
      // Fence reads started while the choice was in flight and renew their
      // bounded polling loop, even if the previous read is still pending.
      version.current++;
      setReadRevision((revision) => revision + 1);
    },
  });
  const pending = choice.isPending;
  const failed = choice.isError || readFailed;
  const choose = (action: AgentQuotaRetryChoice) => {
    if (pending) return;
    version.current++;
    setFailed(false);
    choice.mutate(action);
  };
  if (effectiveHandoff && (effectiveHandoff.status === "handing_off" || effectiveHandoff.status === "handed_off")) {
    return (
      <UsageLimitHandoffNotice
        handoff={effectiveHandoff}
        liveState={handoffLiveState}
        agent={sourceAgent || effectiveHandoff.source || (zh ? "原 Agent" : "Agent")}
        sourceHarness={sourceHarness}
        body={body}
        resetLabel={resetLabel}
        locale={locale}
        detailsLabel={zh ? "详情" : "Details"}
        footerAction={footerAction}
        onJumpToMessage={onJumpToMessage}
      />
    );
  }
  const state = retry?.state;
  const waiting = state === "waiting" || state === "dispatching";
  const labels = {
    offered: zh ? "是否在额度恢复后自动重试？" : "Retry automatically when quota recovers?",
    waiting: zh ? "已排队，等待供应商额度恢复" : "Queued, waiting for provider quota",
    dispatching: zh ? "正在重试" : "Retrying",
    dispatched: zh ? "已提交重试" : "Retry submitted",
    cancelled: zh ? "已取消等待" : "Waiting cancelled",
    expired: zh ? "等待已过期，请重新检查任务" : "Waiting expired. Check the task before retrying",
    failed: zh ? "自动重试未能启动，请查看详情" : "Automatic retry could not start. Check Details",
  };
  const handoffFailureLine = effectiveHandoff?.status === "failed"
    ? formatAutoHandoffFailureCopy(effectiveHandoff.reasonCode, locale)
    : undefined;
  const baseExplanation = zh
    ? "立即重查会向供应商获取最新额度。有可用额度时继续任务，否则自动等待，最长 35 天。关掉网页后仍然有效，可随时取消等待。"
    : "Check now to get fresh quota from the provider. If quota is available, the task resumes. Otherwise it waits for up to 35 days, even with this page closed. You can cancel waiting.";
  const explanationParts = [handoffFailureLine, resetLabel, baseExplanation].filter(Boolean);
  const canInlineHandoff = Boolean(sourceInstanceId && sourceAgent && controls?.handoff && state !== "dispatched");
  const hasRetryActions = Boolean((retry?.canChoose && (state === "offered" || waiting)) || failed);
  return (
    <ProblemCard
      icon={<Clock className="size-[15px]" />}
      tone={state === "failed" ? "alert" : "attention"}
      title={cleanProviderFailureSummary(turnFailureSummary(body)) || (zh ? "供应商账号已达到用量上限" : "Provider account usage limit reached")}
      explanation={explanationParts.join(" ")}
      status={
        state
          ? {
              resolved: ["dispatched", "cancelled", "expired"].includes(state),
              label: labels[state],
            }
          : undefined
      }
      actions={
        hasRetryActions || canInlineHandoff ? (
          <>
            {canInlineHandoff && sourceInstanceId && sourceAgent ? (
              <InlineHandoffAction
                sourceInstanceId={sourceInstanceId}
                sourceAgent={sourceAgent}
                sourceHarness={sourceHarness}
                sourceMachineId={sourceMachineId}
                sourceOwnerUserId={sourceOwnerUserId}
                channelId={channelId}
                locale={locale}
                variant={state === "offered" ? "primary" : "secondary"}
                onHandedOff={(next) => setManualHandoff(next)}
              />
            ) : null}
            {retry?.canChoose && (state === "offered" || state === "waiting") && (
              <button
                type="button"
                className={actionClass({ variant: canInlineHandoff && state === "offered" ? "secondary" : "primary", size: "sm" })}
                disabled={pending}
                onClick={() => choose("check")}
              >
                {pending && choice.variables === "check"
                  ? (zh ? "正在重查额度…" : "Checking quota…")
                  : (zh ? "立即重查并重试" : "Check quota & retry now")}
              </button>
            )}
            {retry?.canChoose && state === "offered" && (
              <>
                <button
                  type="button"
                  className={actionClass({ variant: "secondary", size: "sm" })}
                  disabled={pending}
                  onClick={() => choose("wait")}
                >
                  {zh ? "额度恢复后自动重试" : "Retry when quota recovers"}
                </button>
                <button
                  type="button"
                  className={actionClass({ variant: "secondary", size: "sm" })}
                  disabled={pending}
                  onClick={() => choose("cancel")}
                >
                  {zh ? "暂不重试" : "Not now"}
                </button>
              </>
            )}
            {retry?.canChoose && waiting && (
              <button
                type="button"
                className={actionClass({ variant: "secondary", size: "sm" })}
                disabled={pending}
                onClick={() => choose("cancel")}
              >
                {zh ? "取消等待" : "Cancel waiting"}
              </button>
            )}
            {failed && (
              <span role="status" className="text-sm text-destructive">
                {zh ? "无法确认当前状态，请刷新后重试。" : "Couldn't confirm the current state. Refresh and try again."}
              </span>
            )}
          </>
        ) : undefined
      }
      footerAction={footerAction}
      detailsLabel={zh ? "详情" : "Details"}
      details={<pre className="whitespace-pre-wrap break-words text-xs">{[body,retry?.failureMessage].filter(Boolean).join("\n\n")}</pre>}
    />
  );
}
