"use client";

import { useState } from "react";
import { ArrowRight, Bot, Check, ChevronDown, Loader2, Sparkles } from "lucide-react";
import {
  standbyCollaboratorKeyEquals,
  type OnboardingLocale,
  type SpaceStandbyCollaborator,
  type StandbyCollaboratorState,
} from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { cn } from "@/lib/utils";
import { Face } from "./face";

function statusLabel(state: StandbyCollaboratorState, locale: OnboardingLocale): string {
  if (locale === "zh") {
    if (state === "ready") return "已待命";
    if (state === "warming") return "正在就位…";
    return "在线待命";
  }
  if (state === "ready") return "Ready";
  if (state === "warming") return "Warming up…";
  return "Standing by";
}

function statusMeta(collaborator: SpaceStandbyCollaborator): string | null {
  const parts = [collaborator.machineName, collaborator.model].filter((item): item is string => Boolean(item?.trim()));
  return parts.length > 0 ? parts.join(" · ") : null;
}

function StandbyStatusPill({
  state,
  locale,
}: {
  readonly state: StandbyCollaboratorState;
  readonly locale: OnboardingLocale;
}) {
  return (
    <span
      data-standby-state={state}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none",
        state === "ready" && "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
        state === "warming" && "bg-amber-500/12 text-amber-700 dark:text-amber-400",
        state === "online" && "bg-foreground/[0.06] text-muted-foreground",
      )}
    >
      {state === "warming" ? (
        <AnimatedIcon icon={Loader2} className="size-2.5 animate-spin" />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            state === "ready" ? "bg-emerald-500" : "bg-emerald-500/75",
          )}
        />
      )}
      {statusLabel(state, locale)}
    </span>
  );
}

/**
 * Live standby AI collaborator row + switcher rendered inside `DraftFlowDetailsDrawer`
 * right below the human author, so every new Flow opens with a real AI waiting.
 */
export function DraftStandbyCollaboratorSection({
  locale,
  collaborator,
  candidates,
  loading,
  switching,
  onSelectCollaborator,
  onConnectAgent,
}: {
  readonly locale: OnboardingLocale;
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly onSelectCollaborator?: (candidate: SpaceStandbyCollaborator) => void;
  readonly onConnectAgent?: () => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const canSwitch = Boolean(onSelectCollaborator && candidates.length > 1);

  if (loading && !collaborator) {
    return (
      <div
        data-testid="draft-standby-loading"
        className="flex items-center gap-2 rounded-lg px-1.5 py-2 text-[12px] text-muted-foreground"
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted/80">
          <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin text-muted-foreground" />
        </span>
        <span className="truncate">
          {locale === "zh" ? "正在安排待命 AI…" : "Preparing standby AI…"}
        </span>
      </div>
    );
  }

  if (!collaborator) {
    return (
      <div
        data-testid="draft-standby-empty"
        className="mt-1.5 rounded-lg border border-dashed border-border/80 bg-muted/30 p-3"
      >
        <div className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/45 text-muted-foreground">
            <Bot className="size-3.5" aria-hidden="true" />
          </span>
          <span className="text-[12px] font-semibold text-foreground">
            {locale === "zh" ? "AI 协作者待接入" : "AI collaborator not connected"}
          </span>
        </div>
        <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
          {locale === "zh"
            ? "把电脑上的 Agent 带进来，打开 Flow 就会坐在这里等你开写。"
            : "Bring an agent from your computer and it will wait right here whenever you open a flow."}
        </p>
        {onConnectAgent && (
          <button
            type="button"
            onClick={onConnectAgent}
            className={actionClass({ variant: "primary", size: "sm" }, "mt-2.5 w-full justify-center")}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            {locale === "zh" ? "接入我的 Agent" : "Bring your agents in"}
          </button>
        )}
      </div>
    );
  }

  const meta = statusMeta(collaborator);

  return (
    <div data-testid="draft-standby-collaborator" className="mt-1">
      <div className="rounded-lg bg-foreground/[0.035] p-2">
        <div className="flex items-center gap-2">
          <Face
            of={{ kind: "agent", name: collaborator.agentName, harness: collaborator.harness }}
            size="xs"
            status={collaborator.standbyState === "warming" ? "starting" : "online"}
            className="shrink-0"
          />
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground">
            @{collaborator.agentName}
          </span>
          <StandbyStatusPill state={collaborator.standbyState} locale={locale} />
        </div>
        {meta && (
          <p className="mt-1 truncate pl-7 text-[11px] text-muted-foreground" title={meta}>
            {meta}
          </p>
        )}
        <div className="mt-1.5 flex items-center justify-between gap-2 pl-7">
          <span className="text-[11px] text-muted-foreground">
            {locale === "zh" ? "写下内容即自动接手" : "Replies as soon as you write"}
          </span>
          {canSwitch && (
            <button
              type="button"
              disabled={switching}
              onClick={() => setPickerOpen((open) => !open)}
              data-testid="draft-standby-switch"
              className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            >
              {locale === "zh" ? "换一位" : "Switch"}
              <ChevronDown
                className={cn("size-3 transition-transform", pickerOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {pickerOpen && canSwitch && (
        <div
          role="listbox"
          aria-label={locale === "zh" ? "选择待命 AI 协作者" : "Choose standby AI collaborator"}
          data-testid="draft-standby-picker"
          className="mt-1.5 space-y-0.5 rounded-lg border border-border/70 bg-background p-1"
        >
          {candidates.map((candidate) => {
            const selected = standbyCollaboratorKeyEquals(candidate, collaborator);
            const candidateMeta = statusMeta(candidate);
            return (
              <button
                key={`${candidate.ownerUserId}:${candidate.machineId}:${candidate.harness}`}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelectCollaborator?.(candidate);
                  setPickerOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors",
                  selected ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.04]",
                )}
              >
                <Face
                  of={{ kind: "agent", name: candidate.agentName, harness: candidate.harness }}
                  size="xs"
                  status={candidate.standbyState === "warming" ? "starting" : "online"}
                  className="shrink-0"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-foreground">
                    @{candidate.agentName}
                  </span>
                  {candidateMeta && (
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {candidateMeta}
                    </span>
                  )}
                </span>
                {selected ? (
                  <Check className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
                ) : (
                  <StandbyStatusPill state={candidate.standbyState} locale={locale} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Compact collaborator strip rendered inside `# New flow` when the wide right
 * details rail is not docked (< 1280px desktop and mobile), keeping the "1 AI
 * is already waiting here" presence visible on every viewport.
 */
export function DraftStandbyCollaboratorBar({
  locale,
  collaborator,
  candidates,
  loading,
  switching,
  onSelectCollaborator,
  onConnectAgent,
  className,
}: {
  readonly locale: OnboardingLocale;
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly onSelectCollaborator?: (candidate: SpaceStandbyCollaborator) => void;
  readonly onConnectAgent?: () => void;
  readonly className?: string;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const canSwitch = Boolean(onSelectCollaborator && candidates.length > 1);

  if (loading && !collaborator) return null;

  return (
    <div data-testid="draft-standby-bar" className={cn("relative", className)}>
      {collaborator ? (
        <div className="flex flex-wrap items-center gap-2 py-1 text-[12px]">
          <Face
            of={{ kind: "agent", name: collaborator.agentName, harness: collaborator.harness }}
            size="xs"
            status={collaborator.standbyState === "warming" ? "starting" : "online"}
            className="shrink-0"
          />
          <span className="font-semibold text-foreground">@{collaborator.agentName}</span>
          <StandbyStatusPill state={collaborator.standbyState} locale={locale} />
          {collaborator.machineName && (
            <span className="hidden text-muted-foreground sm:inline">
              · {collaborator.machineName}
            </span>
          )}
          {canSwitch && (
            <button
              type="button"
              disabled={switching}
              onClick={() => setPickerOpen((open) => !open)}
              className="ml-auto inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
            >
              {locale === "zh" ? "换一位协作者" : "Switch AI"}
              <ChevronDown
                className={cn("size-3 transition-transform", pickerOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border/75 bg-muted/25 px-3 py-2 text-[12px]">
          <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
            <Bot className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {locale === "zh"
                ? "还没有 AI 协作者待命，接入后打开 Flow 就会坐在这里等你"
                : "No AI collaborator waiting yet — bring an agent in from your computer"}
            </span>
          </span>
          {onConnectAgent && (
            <button
              type="button"
              onClick={onConnectAgent}
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-foreground hover:underline"
            >
              {locale === "zh" ? "接入 Agent" : "Connect"}
              <ArrowRight className="size-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {pickerOpen && collaborator && canSwitch && (
        <div
          role="listbox"
          aria-label={locale === "zh" ? "选择待命 AI 协作者" : "Choose standby AI collaborator"}
          className="mt-1 space-y-0.5 rounded-lg border border-border/80 bg-background p-1 shadow-sm"
        >
          {candidates.map((candidate) => {
            const selected = standbyCollaboratorKeyEquals(candidate, collaborator);
            const meta = statusMeta(candidate);
            return (
              <button
                key={`${candidate.ownerUserId}:${candidate.machineId}:${candidate.harness}`}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelectCollaborator?.(candidate);
                  setPickerOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors",
                  selected ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.04]",
                )}
              >
                <Face
                  of={{ kind: "agent", name: candidate.agentName, harness: candidate.harness }}
                  size="xs"
                  status={candidate.standbyState === "warming" ? "starting" : "online"}
                  className="shrink-0"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-foreground">
                    @{candidate.agentName}
                  </span>
                  {meta && <span className="block truncate text-[11px] text-muted-foreground">{meta}</span>}
                </span>
                {selected ? (
                  <Check className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
                ) : (
                  <StandbyStatusPill state={candidate.standbyState} locale={locale} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
