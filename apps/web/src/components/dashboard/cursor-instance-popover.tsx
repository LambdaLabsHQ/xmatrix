"use client";

import { memo, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Activity, ArrowRightLeft, AtSign, MessageSquare, PauseCircle, Square, User } from "lucide-react";
import type { ChannelActivity, FaceOf } from "@xmatrix/protocol";
import { channelPresenceInstances } from "@xmatrix/protocol";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { useNow } from "./agent-work-intent";
import { WorkFoldSteps } from "./conversation-activity-row";
import { Face } from "./face";
import { buildHandoffSuccessorOptions, type HandoffActionResult } from "./handoff-candidates";
import { HandoffTargetPicker } from "./handoff-target-picker";
import { LIVE_DOING, LiveWorkControlsContext, workElapsed } from "./live-work-mark";
import { useRealtimeChannel } from "./realtime-channels";
import { DiffStatSummary, sumStepDiffStats } from "./unified-diff-view";
import { useInstanceLiveProgress } from "./use-channel-live";
import { formatInstanceLiveProgress } from "./instance-live-state";
import { useOwnerHarnessAccount } from "./use-owner-harness-account";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { mergePersistedAndLiveSteps, workTallyLine } from "./work-activity-summary";
import { resolveWorkingCursorColor } from "./working-cursor-state";
import { memberPresence } from "./workspace-shell-presence";
import {
  computeMobilePaperAnchorLayout,
  MOBILE_CURSOR_AVATAR_SIZE_PX,
  type MobilePaperAnchorLayout,
} from "./mobile-cursor-rail-layout";
import { cn } from "@/lib/utils";

export interface CursorInstanceDetails {
  readonly actorKind?: "agent" | "user";
  readonly instanceId: string;
  readonly name: string;
  readonly face: FaceOf;
  readonly color?: string;
  readonly status?: string;
  readonly statusText?: string;
  readonly machine?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly gitBranch?: string;
  readonly goal?: string;
  readonly persistedWork?: Extract<ChannelActivity, { kind: "work" }>;
  readonly workMessageId?: string;
}

const POPOVER_WIDTH = 304;
const EDGE = 8;
const ACTION_BUTTON_CLASS =
  "inline-flex h-7 items-center gap-1 rounded-[7px] bg-foreground/[0.05] px-2 text-[11.5px] font-medium text-foreground hover:bg-foreground/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Compact instance-details popover opened when clicking an Agent's solid-color
 * collaborative cursor flag (active or parked/idle). Holds live work steps,
 * diff stats, metadata, and Trace / Mention / Interrupt / Handoff / Stop controls.
 */
export interface CursorPopoverMobileAnchor {
  readonly centerX: number;
  readonly centerY: number;
  readonly actorKey?: string;
}

export const CursorInstancePopover = memo(function CursorInstancePopover({
  channelId,
  point,
  mobileAnchor,
  details,
  onClose,
  onOpenConversation,
  onOpenProfile,
  onOpenTrace,
  onMention,
  onInterrupt,
  onHandoff,
}: {
  channelId?: string;
  point: { x: number; y: number };
  mobileAnchor?: CursorPopoverMobileAnchor;
  details: CursorInstanceDetails;
  onClose: () => void;
  onOpenConversation?: () => void;
  onOpenProfile?: () => void;
  onOpenTrace?: () => void;
  onMention?: () => void;
  onInterrupt?: () => void;
  onHandoff?: (successorAgent: string) => Promise<HandoffActionResult> | HandoffActionResult | void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const controls = useContext(LiveWorkControlsContext);
  const liveChannel = useRealtimeChannel(null, channelId ?? "");
  const liveInstance = channelPresenceInstances(liveChannel?.presence).find(
    (inst) => inst.id === details.instanceId,
  );
  const livePresence = liveChannel && liveInstance ? memberPresence(liveChannel, liveInstance.id) : undefined;
  const registration = livePresence?.kind === "agent" ? livePresence.registration : undefined;
  const account = useOwnerHarnessAccount({
    machineId: liveInstance?.machineId ?? registration?.machineId,
    harness: registration?.harness,
    ownerUserId: registration?.ownerUserId,
  });
  const rawProgress = useInstanceLiveProgress(details.instanceId);
  const movedOn = Boolean(
    details.persistedWork &&
    details.workMessageId &&
    rawProgress?.workMessageId &&
    rawProgress.workMessageId !== details.workMessageId,
  );
  const progress = movedOn ? undefined : rawProgress;
  const persistedSince = details.persistedWork ? Date.parse(details.persistedWork.startedAt) : Number.NaN;
  const since = Number.isFinite(persistedSince) ? persistedSince : progress?.since;
  const now = useNow(1000, since !== undefined && !movedOn);

  const liveSteps = (progress?.steps ?? []).map((entry) => ({
    tool: entry.tool,
    ...(entry.detail ? { detail: entry.detail } : {}),
    ...(entry.diff ? { diff: entry.diff } : {}),
    at: new Date(entry.at).toISOString(),
  }));
  const persistedSteps = details.persistedWork?.steps ?? [];
  const steps = details.persistedWork
    ? mergePersistedAndLiveSteps(persistedSteps, liveSteps)
    : liveSteps;
  const actions = Math.max(steps.length, progress?.actions ?? 0);
  const elapsed = since !== undefined && !movedOn ? workElapsed(now - since) : "";
  const runningTally = elapsed ? workTallyLine(elapsed, actions) : "";
  const isPhase = progress ? (progress.label === "Thinking" || progress.label === "Writing") : false;
  const diffSummary = sumStepDiffStats(steps);

  const [stopArmed, setStopArmed] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number; width: number } | null>(null);
  const [mobileLayout, setMobileLayout] = useState<MobilePaperAnchorLayout | null>(null);

  const detailsFaceHarness = details.face.kind === "agent" ? details.face.harness : null;
  const handoffOptions = useMemo(
    () => buildHandoffSuccessorOptions(controls?.registrations, {
      harness: registration?.harness ?? detailsFaceHarness,
      machineId: liveInstance?.machineId ?? registration?.machineId,
      ownerUserId: registration?.ownerUserId,
    }),
    [
      controls?.registrations,
      registration?.harness,
      detailsFaceHarness,
      liveInstance?.machineId,
      registration?.machineId,
      registration?.ownerUserId,
    ],
  );

  useLayoutEffect(() => {
    const height = ref.current?.offsetHeight ?? 160;
    if (mobileAnchor) {
      const next = computeMobilePaperAnchorLayout({
        anchorCenterX: mobileAnchor.centerX,
        anchorCenterY: mobileAnchor.centerY,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        popoverHeight: height,
      });
      setMobileLayout(next);
      setPosition({ left: next.left, top: next.top, width: next.width });
      return;
    }
    setMobileLayout(null);
    const width = Math.min(POPOVER_WIDTH, Math.max(220, window.innerWidth - EDGE * 2));
    const left = Math.max(EDGE, Math.min(point.x, window.innerWidth - width - EDGE));
    const below = point.y + 8 + height + EDGE <= window.innerHeight;
    setPosition({ left, top: below ? point.y + 8 : Math.max(EDGE, point.y - height - 8), width });
  }, [mobileAnchor, point.x, point.y, steps.length, handoffOpen]);

  const earRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const stopDismiss = listenForOverlayDismissal((event) => {
      if (event.target instanceof Node && (ref.current?.contains(event.target) || earRef.current?.contains(event.target))) return;
      onClose();
    }, onClose);
    let scrollArmed = false;
    const armScrollId = window.requestAnimationFrame(() => {
      scrollArmed = true;
    });
    const onScroll = (event: Event) => {
      if (!scrollArmed) return;
      if (event.target instanceof Node && ref.current?.contains(event.target)) return;
      onClose();
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onClose);
    return () => {
      window.cancelAnimationFrame(armScrollId);
      stopDismiss();
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  const locale = useReaderLocale();
  const isHuman = details.actorKind === "user";
  const status = isHuman ? details.status : (liveInstance?.status ?? details.status);
  const isBusy = !isHuman && (status === "busy" || status === "waiting" || Boolean(progress) || Boolean(details.persistedWork?.inProgress && !movedOn));
  const currentStep = isHuman ? undefined : formatInstanceLiveProgress(progress);
  const fallbackStatusLine = isHuman
    ? (details.statusText || (locale === "zh" ? (status === "idle" ? "在看" : "在线") : (status === "idle" ? "Viewing" : "Online")))
    : (details.statusText || (status === "busy" ? "Working" : status === "waiting" ? "Waiting" : "Idle"));
  const statusLine = currentStep && runningTally
    ? `${currentStep} · ${runningTally}`
    : currentStep || (!isHuman && runningTally ? `${fallbackStatusLine} · ${runningTally}` : fallbackStatusLine);
  const machine = isHuman ? undefined : (liveInstance?.hostname || liveInstance?.hostName || liveInstance?.machineId || details.machine);
  const model = isHuman ? undefined : (liveInstance?.model || details.model);
  const effort = isHuman ? undefined : (liveInstance?.effort || details.effort);
  const gitBranch = isHuman ? undefined : (liveInstance?.gitBranch || details.gitBranch);
  const goal = isHuman ? undefined : (liveInstance?.goal?.objective || details.goal);
  const metaPills = [machine, isHuman ? undefined : account, model, effort, gitBranch].filter(
    (entry): entry is string => Boolean(entry && entry.trim()),
  );
  const canStop = !isHuman && Boolean(controls && details.instanceId);
  const caretColor = details.color ?? resolveWorkingCursorColor({ kind: isHuman ? "user" : "agent", id: details.instanceId, name: details.name });
  const showSteps = !isHuman && (steps.length > 0 || (isBusy && isPhase && Boolean(progress)));
  const hasActions = Boolean(
    (isHuman && onOpenProfile)
    || (!isHuman && (onOpenConversation || onOpenTrace || onMention || (isBusy && onInterrupt) || onHandoff || canStop)),
  );

  const earFillClass =
    "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_35%,var(--app-panel-paper,oklch(0.976_0.005_85)))]";

  return createPortal(
    <>
      {mobileAnchor && mobileLayout && (
        <button
          ref={earRef}
          type="button"
          data-testid="cursor-popover-paper-ear"
          data-ear-placement={mobileLayout.placement}
          data-cursor-instance={details.instanceId}
          aria-label={`Close details for ${details.name}`}
          onClick={onClose}
          style={{
            left: mobileLayout.earLeft,
            top: mobileLayout.earTop,
            width: mobileLayout.earWidth,
            height: mobileLayout.earHeight,
          }}
          className={cn(
            "fixed z-[var(--z-popover,60)] cursor-pointer border-0 p-0 shadow-none focus-visible:outline-2 focus-visible:outline-primary [-webkit-tap-highlight-color:transparent]",
            earFillClass,
            mobileLayout.placement === "below"
              ? "rounded-t-[17px] rounded-b-none"
              : "rounded-b-[17px] rounded-t-none",
          )}
        >
          <span
            aria-hidden="true"
            style={{
              background: mobileLayout.placement === "below"
                ? "radial-gradient(circle at 0 0, transparent 10px, color-mix(in oklch, var(--app-wood-panel-base, oklch(0.83 0.07 76)) 35%, var(--app-panel-paper, oklch(0.976 0.005 85))) 10.5px)"
                : "radial-gradient(circle at 0 100%, transparent 10px, color-mix(in oklch, var(--app-wood-panel-base, oklch(0.83 0.07 76)) 35%, var(--app-panel-paper, oklch(0.976 0.005 85))) 10.5px)",
            }}
            className={cn(
              "pointer-events-none absolute -left-[10px] size-[10px]",
              mobileLayout.placement === "below" ? "bottom-[2px]" : "top-[2px]",
            )}
          />
          <span
            style={{
              left: Math.round(mobileAnchor.centerX - mobileLayout.earLeft - MOBILE_CURSOR_AVATAR_SIZE_PX / 2),
              top: Math.round(mobileAnchor.centerY - mobileLayout.earTop - MOBILE_CURSOR_AVATAR_SIZE_PX / 2),
              width: MOBILE_CURSOR_AVATAR_SIZE_PX,
              height: MOBILE_CURSOR_AVATAR_SIZE_PX,
              borderColor: caretColor,
            }}
            className="pointer-events-none absolute inline-flex items-center justify-center rounded-full border-2 bg-white shadow-none"
          >
            <Face
              of={details.face}
              size="xs"
              shape="circle"
              showKindBadge={false}
              glass={false}
              className="size-[18px]! shrink-0 rounded-full shadow-none [&_.identity-avatar-face]:!size-[18px]"
            />
          </span>
        </button>
      )}
      <div
        ref={ref}
        data-testid="cursor-instance-popover"
        data-cursor-instance={details.instanceId}
        data-mobile-anchor-placement={mobileLayout?.placement}
        className="fixed z-[var(--z-popover,60)]"
        style={{
          left: position?.left ?? point.x,
          top: position?.top ?? point.y,
          width: position?.width ?? POPOVER_WIDTH,
          visibility: position ? "visible" : "hidden",
        }}
      >
        <PaperPopover
          role="dialog"
          aria-label={`Details for ${details.name}`}
          className={cn(
            "space-y-2.5 p-3 text-left text-xs",
            mobileLayout?.placement === "below" && "rounded-tr-none",
            mobileLayout?.placement === "above" && "rounded-br-none",
          )}
        >
          <div className="flex items-center gap-2">
            <span
              style={mobileAnchor ? { borderColor: caretColor } : undefined}
              className={cn(
                "inline-flex shrink-0 items-center justify-center rounded-full",
                mobileAnchor && "size-[26px] border-2 bg-white p-[1.5px]",
              )}
            >
              <Face
                of={details.face}
                size={mobileAnchor ? "xs" : "sm"}
                shape="circle"
                showKindBadge={false}
                glass={false}
                className="shrink-0 shadow-none"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-[13px] font-semibold text-foreground">{details.name}</p>
                <DiffStatSummary added={diffSummary.added} removed={diffSummary.removed} />
              </div>
              <p className="truncate text-[11px] tabular-nums text-muted-foreground" title={statusLine}>
                {statusLine}
              </p>
            </div>
          </div>

        {showSteps && (
          <div
            data-testid="cursor-popover-work-steps"
            className="max-h-48 overflow-y-auto rounded-[8px] bg-foreground/[0.03] px-2 py-1.5"
          >
            <WorkFoldSteps
              steps={steps}
              activeStepIndex={isPhase ? -1 : steps.length - 1}
              {...(isPhase && progress ? { liveTail: progress.label } : {})}
              liveClassName={LIVE_DOING}
              liveCaretColor={caretColor}
            />
          </div>
        )}

        {goal && (
          <p className="line-clamp-2 rounded-[7px] bg-foreground/[0.04] px-2 py-1 text-[11px] leading-4 text-foreground/85">
            {goal}
          </p>
        )}

        {metaPills.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {metaPills.map((pill) => (
              <span
                key={pill}
                className="max-w-full truncate rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[10.5px] text-muted-foreground"
                title={pill}
              >
                {pill}
              </span>
            ))}
          </div>
        )}

        {handoffOpen && onHandoff && !isHuman ? (
          <HandoffTargetPicker
            sourceLabel={details.name}
            options={handoffOptions}
            onBack={() => setHandoffOpen(false)}
            onHandoff={onHandoff}
            onComplete={onClose}
          />
        ) : hasActions ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {([
            isHuman && onOpenProfile ? {
              key: "profile",
              icon: User,
              label: "Profile",
              run: onOpenProfile,
            } : null,
            !isHuman && onOpenConversation ? {
              key: "conversation",
              icon: MessageSquare,
              label: "Conversation",
              run: onOpenConversation,
            } : null,
            !isHuman && onOpenTrace ? {
              key: "trace",
              icon: Activity,
              label: "Trace",
              run: onOpenTrace,
            } : null,
            !isHuman && onMention ? { key: "mention", icon: AtSign, label: "Mention", run: onMention } : null,
            !isHuman && isBusy && onInterrupt ? {
              key: "interrupt",
              icon: PauseCircle,
              label: "Interrupt",
              run: onInterrupt,
            } : null,
          ].filter((item): item is NonNullable<typeof item> => item !== null)).map(({
            key,
            icon: Icon,
            label,
            run,
          }) => (
            <button
              key={key}
              type="button"
              className={ACTION_BUTTON_CLASS}
              onClick={() => {
                onClose();
                run();
              }}
            >
              <Icon className="size-3" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
          {!isHuman && onHandoff && (
            <button
              type="button"
              data-action="handoff"
              className={ACTION_BUTTON_CLASS}
              onClick={() => {
                setStopArmed(false);
                setHandoffOpen(true);
              }}
            >
              <ArrowRightLeft className="size-3" aria-hidden="true" />
              <span>Handoff</span>
            </button>
          )}
          {canStop && (
            <button
              type="button"
              className={ACTION_BUTTON_CLASS}
              onClick={() => {
                if (!stopArmed) {
                  setStopArmed(true);
                  return;
                }
                onClose();
                controls?.stop(details.instanceId);
              }}
            >
              <Square className="size-3" aria-hidden="true" />
              <span>{stopArmed ? "Confirm stop" : "Stop"}</span>
            </button>
          )}
        </div>
        ) : null}
        </PaperPopover>
      </div>
    </>,
    document.body,
  );
});
