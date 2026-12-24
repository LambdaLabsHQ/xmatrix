"use client";

import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ArrowRightLeft, ChevronRight, Loader2, X } from "lucide-react";
import {
  agentPresetById,
  agentPresetForLauncher,
  failureReasonCopy,
  type CommandResultProblemHandoff,
  type OnboardingLocale,
} from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { Face } from "./face";
import {
  buildHandoffSuccessorOptions,
  stripInstanceOrdinalSuffix,
  type HandoffSourceIdentity,
} from "./handoff-candidates";
import { HandoffTargetPicker } from "./handoff-target-picker";
import { LiveWorkControlsContext } from "./live-work-mark";
import { ProblemCard, ProblemDismissContext } from "./problem-card";
import type { UsageLimitHandoffLiveState } from "./turn-failure";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";

function resolveHarnessId(nameOrHarness: string | undefined): string | undefined {
  const raw = nameOrHarness?.trim();
  if (!raw) return undefined;
  const cleaned = stripInstanceOrdinalSuffix(raw);
  return agentPresetById(cleaned.toLowerCase())?.id
    ?? agentPresetForLauncher(cleaned)?.id
    ?? (cleaned.toLowerCase().includes("antigravity") ? "antigravity" : undefined);
}

/** Translate an auto-handoff refusal code into concise reader-facing copy without leaking raw codes. */
export function formatAutoHandoffFailureCopy(
  reasonCode: string | undefined,
  locale: OnboardingLocale,
): string {
  const zh = locale === "zh";
  const code = reasonCode?.trim() || "";
  if (
    code === "registration_quota_exhausted"
    || code === "handoff_kept_quota_exhausted"
    || code === "handoff_kept_placement_quota_exhausted"
  ) {
    return zh
      ? "已尝试自动交接，但当前其他可用 Agent 也已用完服务商额度。"
      : "Tried handing off automatically, but other available agents have also reached their quota.";
  }
  if (code === "registration_daemon_offline") {
    return zh
      ? "已尝试自动交接，但可以接手的电脑当前离线。"
      : "Tried handing off automatically, but the computer that could take over is offline.";
  }
  if (
    code === "registration_not_found"
    || code === "registration_harness_unavailable"
    || code === "registration_machine_not_auto_assigned"
    || code === "registration_directory_unavailable"
  ) {
    return zh
      ? "已尝试自动交接，但当前没有其他可接手的 Agent。"
      : "Tried handing off automatically, but no other agent was available to take over.";
  }
  if (code) {
    const translated = failureReasonCopy(code, locale, {
      en: "Tried handing off automatically, but another agent could not take over.",
      zh: "已尝试自动交接，但未能启动接手 Agent。",
    }).primary;
    return zh
      ? `已尝试自动交接，但未能完成：${translated}`
      : `Tried handing off automatically: ${translated}`;
  }
  return zh
    ? "已尝试自动交接，但当前未能找到可接手的 Agent。"
    : "Tried handing off automatically, but no agent could take over.";
}

export function formatQuotaResetUtc(resetsAt: string | undefined, locale: OnboardingLocale): string | undefined {
  if (!resetsAt || !Number.isFinite(Date.parse(resetsAt))) return undefined;
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(resetsAt)) + " UTC";
}

export function InlineHandoffAction({
  sourceInstanceId,
  sourceAgent,
  sourceHarness,
  sourceMachineId,
  sourceOwnerUserId,
  channelId,
  locale,
  variant = "primary",
  onHandedOff,
}: {
  sourceInstanceId: string;
  sourceAgent: string;
  sourceHarness?: string;
  sourceMachineId?: string;
  sourceOwnerUserId?: string;
  channelId?: string;
  locale: OnboardingLocale;
  variant?: "primary" | "secondary";
  onHandedOff?: (handoff: CommandResultProblemHandoff) => void;
}) {
  const controls = useContext(LiveWorkControlsContext);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const zh = locale === "zh";

  useEffect(() => {
    if (!open) return;
    return listenForOverlayDismissal((event) => {
      if (!(event.target instanceof Node && containerRef.current?.contains(event.target))) {
        setOpen(false);
      }
    }, () => setOpen(false));
  }, [open]);

  const sourceIdentity = useMemo<HandoffSourceIdentity>(() => ({
    harness: sourceHarness ?? resolveHarnessId(sourceAgent),
    ...(sourceMachineId ? { machineId: sourceMachineId } : {}),
    ...(sourceOwnerUserId ? { ownerUserId: sourceOwnerUserId } : {}),
  }), [sourceAgent, sourceHarness, sourceMachineId, sourceOwnerUserId]);

  const options = useMemo(
    () => buildHandoffSuccessorOptions(controls?.registrations, sourceIdentity),
    [controls?.registrations, sourceIdentity],
  );

  if (!controls?.handoff || !sourceInstanceId) return null;
  const handoffFn = controls.handoff;

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        data-testid="usage-limit-handoff-trigger"
        aria-expanded={open}
        className={actionClass({ variant, size: "sm" })}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
      >
        <ArrowRightLeft className="size-3.5" aria-hidden="true" />
        <span>{zh ? "交接给其他 Agent" : "Hand off to…"}</span>
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-[var(--z-popover,60)] mt-1.5 w-64">
          <PaperPopover
            role="dialog"
            aria-label={zh ? `将 ${sourceAgent} 交接给` : `Hand off ${sourceAgent} to`}
            className="p-2.5 text-left text-xs"
          >
            <HandoffTargetPicker
              sourceLabel={sourceAgent}
              options={options}
              onBack={() => setOpen(false)}
              onHandoff={async (successorAgent) => {
                const outcome = await handoffFn(sourceInstanceId, sourceAgent, channelId, successorAgent);
                if (!outcome || outcome.ok) {
                  const chosenOption = options.find((opt) => opt.agent === successorAgent);
                  const successorName = outcome?.agentName
                    ?? (successorAgent === "auto"
                      ? (zh ? "其他可用 Agent" : "another agent")
                      : (chosenOption?.label.replace(/^@/, "") || successorAgent));
                  const successorHarness = outcome?.successorHarness
                    ?? (successorAgent !== "auto" ? resolveHarnessId(successorAgent) : resolveHarnessId(successorName));
                  onHandedOff?.({
                    status: "handed_off",
                    mode: "manual",
                    source: sourceAgent,
                    successorName,
                    ...(successorHarness ? { successorHarness } : {}),
                    ...(outcome?.successorInstanceId ? { successorInstanceId: outcome.successorInstanceId } : {}),
                    ...(outcome?.successorMachine ? { successorMachine: outcome.successorMachine } : {}),
                    at: new Date().toISOString(),
                  });
                }
                return outcome ?? { ok: true };
              }}
              onComplete={() => setOpen(false)}
            />
          </PaperPopover>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Dedicated live-document warm-paper slip for a quota-reached Agent that is
 * actively handing off (`handing_off`) or has handed off (`handed_off`).
 *
 * Once the successor posts a reply in the Channel, the slip folds cleanly into
 * a single expandable trajectory line so the user always knows a handoff
 * happened without an open alert card interrupting reading.
 */
export function UsageLimitHandoffNotice({
  handoff,
  liveState,
  agent,
  sourceHarness,
  body,
  resetLabel,
  locale,
  detailsLabel,
  footerAction,
  onJumpToMessage,
}: {
  handoff: CommandResultProblemHandoff;
  liveState?: UsageLimitHandoffLiveState;
  agent: string;
  sourceHarness?: string;
  body: string;
  resetLabel?: string;
  locale: OnboardingLocale;
  detailsLabel: string;
  footerAction?: ReactNode;
  onJumpToMessage?: (messageId: string) => void;
}) {
  const controls = useContext(LiveWorkControlsContext);
  const dismiss = useContext(ProblemDismissContext);
  const zh = locale === "zh";
  const isAuto = handoff.mode !== "manual";
  const sourceLabel = agent || handoff.source || (zh ? "原 Agent" : "Agent");
  const resolvedSourceHarness = sourceHarness ?? resolveHarnessId(agent) ?? resolveHarnessId(handoff.source);
  const successorLabel = liveState?.successorDisplayName
    || handoff.successorName
    || (zh ? "其他可用 Agent" : "another agent");
  const successorHarness = liveState?.successorHarness
    ?? handoff.successorHarness
    ?? resolveHarnessId(successorLabel);
  const successorMachine = liveState?.successorMachine ?? handoff.successorMachine;
  const successorInstanceId = liveState?.successorInstanceId ?? handoff.successorInstanceId;
  const phase = liveState?.phase;
  const settled = handoff.status === "handed_off" && phase === "replied";

  if (handoff.status === "handing_off") {
    const title = zh
      ? `${sourceLabel} 额度已用尽，正在自动交接…`
      : `${sourceLabel} reached its quota — handing off…`;
    const statusText = zh
      ? `正在停止 ${handoff.source || sourceLabel} 并匹配其他可用 Agent 接手…`
      : `Stopping ${handoff.source || sourceLabel} and picking an available agent…`;
    return (
      <div data-testid="usage-limit-handoff-card" data-handoff-status="handing_off">
        <ProblemCard
          icon={<AnimatedIcon icon={Loader2} className="size-[15px] animate-spin" aria-hidden="true" />}
          tone="attention"
          title={title}
          explanation={resetLabel}
          status={{ resolved: false, label: statusText }}
          footerAction={footerAction}
          detailsLabel={detailsLabel}
          details={<pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{body}</pre>}
        />
      </div>
    );
  }

  const handedVerbZh = isAuto ? "已自动交接给" : "已交接给";
  const handedVerbEn = isAuto ? "auto-handed off to" : "handed off to";
  const title = zh
    ? `${sourceLabel} 额度已用尽，${handedVerbZh} ${successorLabel}`
    : `${sourceLabel} reached its quota — ${handedVerbEn} ${successorLabel}`;

  const statusInfo = (() => {
    switch (phase) {
      case "starting":
        return {
          resolved: false,
          label: zh
            ? `${successorLabel} 正在启动并接手任务…`
            : `${successorLabel} is starting and taking over…`,
        };
      case "working":
        return {
          resolved: true,
          label: zh
            ? `${successorLabel} 已接手，正在继续处理`
            : `${successorLabel} took over and is working`,
        };
      case "idle":
        return {
          resolved: true,
          label: zh
            ? `${successorLabel} 已接手并在线`
            : `${successorLabel} took over and is ready`,
        };
      case "replied":
        return {
          resolved: true,
          label: zh
            ? `${successorLabel} 已接手并继续回复`
            : `${successorLabel} took over and replied`,
        };
      default:
        return {
          resolved: true,
          label: zh
            ? `已将任务交给 ${successorLabel} 接手`
            : `Task handed off to ${successorLabel}`,
        };
    }
  })();

  const flowExplanation = (
    <span className="flex flex-col gap-1">
      <span className="inline-flex flex-wrap items-center gap-1.5 text-[12.5px] text-foreground/90">
        <span className="inline-flex items-center gap-1.5">
          <Face
            of={{
              kind: "agent",
              id: handoff.source || sourceLabel,
              name: sourceLabel,
              ...(resolvedSourceHarness ? { harness: resolvedSourceHarness } : {}),
            }}
            size="xs"
            shape="circle"
            showKindBadge={false}
            className="shrink-0 opacity-75"
          />
          <span className="text-muted-foreground">{sourceLabel}</span>
        </span>
        <ArrowRight className="size-3 shrink-0 text-muted-foreground/75" aria-hidden="true" />
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <Face
            of={{
              kind: "agent",
              id: successorInstanceId || successorLabel,
              name: successorLabel,
              ...(successorHarness ? { harness: successorHarness } : {}),
            }}
            size="xs"
            shape="circle"
            showKindBadge={false}
            className="shrink-0"
          />
          <span>{successorLabel}</span>
          {successorMachine ? (
            <span className="font-normal text-muted-foreground">· {successorMachine}</span>
          ) : null}
        </span>
      </span>
      {resetLabel ? (
        <span className="text-[12px] text-muted-foreground">{resetLabel}</span>
      ) : null}
    </span>
  );

  const canTrace = Boolean(liveState?.canOpenTrace && successorInstanceId && controls?.openTrace);
  const canJump = Boolean(liveState?.replyMessageId && onJumpToMessage);
  const actions = canTrace || canJump ? (
    <>
      {canJump ? (
        <button
          type="button"
          className={actionClass({ variant: "secondary", size: "sm" })}
          onClick={() => onJumpToMessage?.(liveState!.replyMessageId!)}
        >
          {zh ? "查看接手回复" : "View reply"}
        </button>
      ) : null}
      {canTrace ? (
        <button
          type="button"
          className={actionClass({ variant: "quiet", size: "sm" })}
          onClick={() => controls?.openTrace?.(successorInstanceId!)}
        >
          {zh ? "查看过程" : "Trace"}
        </button>
      ) : null}
    </>
  ) : undefined;

  const slip = (
    <div
      data-testid="usage-limit-handoff-card"
      data-handoff-status="handed_off"
      data-handoff-phase={phase ?? "offline"}
    >
      <ProblemCard
        icon={<ArrowRightLeft className="size-[15px]" aria-hidden="true" />}
        tone="attention"
        title={title}
        explanation={flowExplanation}
        status={statusInfo}
        actions={actions}
        footerAction={footerAction}
        detailsLabel={detailsLabel}
        details={<pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{body}</pre>}
      />
    </div>
  );

  if (settled) {
    const compactSummary = zh
      ? `${sourceLabel} 额度已用尽 · ${handedVerbZh} ${successorLabel}`
      : `${sourceLabel} reached its quota · ${isAuto ? "Auto-handed off to" : "Handed off to"} ${successorLabel}`;
    return (
      <details
        className="group/handoff-fold mt-0.5 w-full max-w-2xl text-[13px] text-muted-foreground"
        data-handoff-fold="settled"
      >
        <summary className="-ml-1.5 inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 rounded-[7px] px-1.5 py-1 text-[12.5px] leading-[1.4] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 shrink-0 transition-transform group-open/handoff-fold:rotate-90"
          />
          <ArrowRightLeft aria-hidden="true" className="size-3.5 shrink-0 opacity-70" />
          <span className="min-w-0 truncate">{compactSummary}</span>
          {dismiss ? (
            <button
              type="button"
              data-testid="problem-card-dismiss"
              className="ml-1 inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
              aria-label={dismiss.label}
              title={dismiss.label}
              disabled={dismiss.pending}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                dismiss.onDismiss();
              }}
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          ) : null}
        </summary>
        <div className="mt-1">{slip}</div>
      </details>
    );
  }

  return slip;
}
