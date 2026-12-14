"use client";

import { useState } from "react";
import { ArrowRight, AtSign, Bot, Check, ChevronDown, Loader2, RefreshCw, Sparkles, WifiOff } from "lucide-react";
import {
  standbyCollaboratorKeyEquals,
  type OnboardingLocale,
  type SpaceStandbyCollaborator,
  type StandbyCollaboratorState,
} from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusChipClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import {
  buildStandbyQuerySnapshot,
  resolveDraftStandbyPanelState,
  type DraftStandbyPanelState,
  type SpaceAgentCatalogSnapshot,
} from "./draft-standby-state";
import { Face } from "./face";

const UNKNOWN_CATALOG: SpaceAgentCatalogSnapshot = { kind: "loading" };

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

function faceStatusForStandby(state: StandbyCollaboratorState): "waiting" | "online" {
  return state === "warming" ? "waiting" : "online";
}

function assertNever(value: never): never {
  throw new Error(`Unhandled DraftStandbyPanelState: ${JSON.stringify(value)}`);
}

function StandbyStatusPill({
  state,
  locale,
}: {
  readonly state: StandbyCollaboratorState;
  readonly locale: OnboardingLocale;
}) {
  const tone = state === "warming" ? "attention" : state === "ready" ? "settled" : "secondary";
  return (
    <span
      data-standby-state={state}
      className={statusChipClass(tone, "inline-flex shrink-0 items-center gap-1 text-[11px] font-medium leading-none")}
    >
      {state === "warming" ? (
        <AnimatedIcon icon={Loader2} className="size-2.5 animate-spin" />
      ) : null}
      {statusLabel(state, locale)}
    </span>
  );
}

function StandbyCandidatePicker({
  locale,
  collaborator,
  candidates,
  onSelect,
  testId,
  className,
  rowClassName,
}: {
  readonly locale: OnboardingLocale;
  readonly collaborator: SpaceStandbyCollaborator;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly onSelect: (candidate: SpaceStandbyCollaborator) => void;
  readonly testId?: string;
  readonly className?: string;
  readonly rowClassName: string;
}) {
  return (
    <div
      role="listbox"
      aria-label={locale === "zh" ? "选择待命 AI 协作者" : "Choose standby AI collaborator"}
      data-testid={testId}
      className={cn("space-y-0.5 border-t border-border/45 pt-1.5", className)}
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
            onClick={() => onSelect(candidate)}
            className={cn(
              rowClassName,
              selected ? "bg-foreground/[0.055]" : "hover:bg-foreground/[0.035]",
            )}
          >
            <Face
              of={{ kind: "agent", name: candidate.agentName, harness: candidate.harness }}
              size="xs"
              status={faceStatusForStandby(candidate.standbyState)}
              className="shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold leading-tight text-foreground">
                @{candidate.agentName}
              </span>
              {meta && (
                <span className="mt-0.5 block truncate text-[11px] leading-tight text-muted-foreground">
                  {meta}
                </span>
              )}
            </span>
            {selected ? (
              <span className="inline-flex size-4 shrink-0 items-center justify-end text-foreground" aria-hidden="true">
                <Check className="size-3.5" />
              </span>
            ) : (
              <StandbyStatusPill state={candidate.standbyState} locale={locale} />
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface DraftStandbyCollaboratorProps {
  readonly locale: OnboardingLocale;
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error?: boolean;
  readonly switchError?: boolean;
  readonly loaded?: boolean;
  /** Authoritative Space agent registration catalog snapshot; required to distinguish unconnected Spaces from offline or manual-only agents. */
  readonly catalog?: SpaceAgentCatalogSnapshot;
  readonly onSelectCollaborator?: (candidate: SpaceStandbyCollaborator) => void;
  readonly onRetry?: () => void;
  readonly onConnectAgent?: () => void;
}

function StandbyInlineAction({
  label,
  icon,
  onClick,
  testId,
  className,
}: {
  readonly label: string;
  readonly icon: React.ReactNode;
  readonly onClick: () => void;
  readonly testId?: string;
  readonly className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-foreground/[0.06]",
        className,
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function StandbyLoadError({
  locale,
  onRetry,
  compact,
}: {
  readonly locale: OnboardingLocale;
  readonly onRetry?: () => void;
  readonly compact?: boolean;
}) {
  return (
    <div
      data-testid="draft-standby-error"
      className={cn(
        "flex items-center justify-between gap-2 text-[12px] text-muted-foreground",
        compact ? "py-1.5" : "px-1.5 py-1.5",
      )}
    >
      <span className="min-w-0 truncate">
        {locale === "zh" ? "暂时无法获取待命 AI 状态" : "Couldn't check standby AI"}
      </span>
      {onRetry && (
        <StandbyInlineAction
          label={locale === "zh" ? "重试" : "Retry"}
          icon={<RefreshCw className="size-3" aria-hidden="true" />}
          onClick={onRetry}
          testId="draft-standby-retry"
          className="-mr-1.5"
        />
      )}
    </div>
  );
}

function resolveViewState(props: DraftStandbyCollaboratorProps): DraftStandbyPanelState {
  return resolveDraftStandbyPanelState({
    standby: buildStandbyQuerySnapshot({
      collaborator: props.collaborator,
      candidates: props.candidates,
      loading: props.loading,
      error: props.error ?? false,
      loaded: props.loaded ?? true,
    }),
    catalog: props.catalog ?? UNKNOWN_CATALOG,
    allowSwitch: Boolean(props.onSelectCollaborator),
  });
}

function RegisteredNoAutoStandbySection({
  state,
  locale,
  onRetry,
  onConnectAgent,
}: {
  readonly state: Extract<DraftStandbyPanelState, { kind: "manual_mention_only" | "registered_unavailable" }>;
  readonly locale: OnboardingLocale;
  readonly onRetry?: () => void;
  readonly onConnectAgent?: () => void;
}) {
  const manualOnly = state.kind === "manual_mention_only";
  const count = manualOnly ? state.manualOnlyOnlineCount : state.registeredCount;
  const title = manualOnly
    ? (locale === "zh" ? `已有 ${count} 位在线 AI（未开自动派工）` : `${count} online AI ${count === 1 ? "agent" : "agents"} (manual dispatch)`)
    : (locale === "zh" ? `已有 ${count} 位 AI（当前暂不可用）` : `${count} AI ${count === 1 ? "agent" : "agents"} unavailable`);
  const description = manualOnly
    ? (locale === "zh"
      ? "机器已关闭自动分配，可在「管理 Agent」开启，或指名机器召唤。"
      : "Auto-assign is off — enable it in Manage agents or target a specific machine.")
    : (locale === "zh"
      ? "当前没有可自动接单的在线 Agent，恢复可用后会自动回到待命位。"
      : "No registered agent can take the standby seat right now.");

  return (
    <div
      data-testid={manualOnly ? "draft-standby-manual-only" : "draft-standby-registered-unavailable"}
      className="px-1.5 py-1.5"
    >
      <div className="flex items-center gap-2">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-foreground/[0.05] text-muted-foreground">
          {manualOnly
            ? <AtSign className="size-3" aria-hidden="true" />
            : <WifiOff className="size-3" aria-hidden="true" />}
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground">
          {title}
        </span>
      </div>
      <p className="mt-1 pl-7 text-[11px] leading-relaxed text-muted-foreground">
        {description}
      </p>
      {(onRetry || onConnectAgent) && (
        <div className="mt-1.5 flex items-center gap-2 pl-7">
          {onRetry && (
            <StandbyInlineAction
              label={locale === "zh" ? "刷新" : "Refresh"}
              icon={<RefreshCw className="size-3" aria-hidden="true" />}
              onClick={onRetry}
              testId="draft-standby-refresh"
              className="-ml-1.5"
            />
          )}
          {onConnectAgent && (
            <StandbyInlineAction
              label={locale === "zh" ? "管理 Agent" : "Manage agents"}
              icon={<ArrowRight className="size-3 text-muted-foreground" aria-hidden="true" />}
              onClick={onConnectAgent}
              testId="draft-standby-manage"
              className={onRetry ? undefined : "-ml-1.5"}
            />
          )}
        </div>
      )}
    </div>
  );
}

function StandbySwitchTrigger({
  locale,
  variant,
  open,
  disabled,
  onToggle,
}: {
  readonly locale: OnboardingLocale;
  readonly variant: "rail" | "bar";
  readonly open: boolean;
  readonly disabled: boolean;
  readonly onToggle: () => void;
}) {
  const label = variant === "bar"
    ? (locale === "zh" ? "换一位协作者" : "Switch AI")
    : (locale === "zh" ? "换一位" : "Switch");
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      data-testid="draft-standby-switch"
      className={
        variant === "bar"
          ? "ml-auto -mr-2 inline-flex shrink-0 items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
          : "-mr-1.5 inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
      }
    >
      {label}
      <ChevronDown
        className={cn("size-3 transition-transform", open && "rotate-180")}
        aria-hidden="true"
      />
    </button>
  );
}

function StandbySwitchErrorAlert({
  locale,
  className,
}: {
  readonly locale: OnboardingLocale;
  readonly className: string;
}) {
  return (
    <p
      role="alert"
      data-testid="draft-standby-switch-error"
      className={cn("text-[11px] text-destructive", className)}
    >
      {locale === "zh" ? "切换协作者失败，已保留原人选" : "Couldn't switch collaborator"}
    </p>
  );
}

function StandbyActivePickerSlot({
  open,
  view,
  locale,
  variant,
  onSelect,
  onClose,
}: {
  readonly open: boolean;
  readonly view: Extract<DraftStandbyPanelState, { kind: "active" }>;
  readonly locale: OnboardingLocale;
  readonly variant: "rail" | "bar";
  readonly onSelect?: (candidate: SpaceStandbyCollaborator) => void;
  readonly onClose: () => void;
}) {
  if (!open || !view.canSwitch) return null;
  return (
    <StandbyCandidatePicker
      locale={locale}
      collaborator={view.collaborator}
      candidates={view.candidates}
      testId="draft-standby-picker"
      className={variant === "bar" ? "mt-1 border-b border-border/45 pb-1.5" : "mt-1"}
      rowClassName={
        variant === "bar"
          ? "-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors"
          : "flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors"
      }
      onSelect={(candidate) => {
        onSelect?.(candidate);
        onClose();
      }}
    />
  );
}

function StandbyActiveCollaborator({
  variant,
  view,
  locale,
  switching,
  switchError,
  className,
  onSelectCollaborator,
}: {
  readonly variant: "rail" | "bar";
  readonly view: Extract<DraftStandbyPanelState, { kind: "active" }>;
  readonly locale: OnboardingLocale;
  readonly switching: boolean;
  readonly switchError: boolean;
  readonly className?: string;
  readonly onSelectCollaborator?: (candidate: SpaceStandbyCollaborator) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const { collaborator, canSwitch } = view;
  const meta = statusMeta(collaborator);
  const togglePicker = () => setPickerOpen((open) => !open);
  const closePicker = () => setPickerOpen(false);
  const avatar = (
    <Face
      of={{ kind: "agent", name: collaborator.agentName, harness: collaborator.harness }}
      size="xs"
      status={faceStatusForStandby(collaborator.standbyState)}
      className="shrink-0"
    />
  );

  if (variant === "bar") {
    return (
      <div data-testid="draft-standby-bar" className={cn("relative", className)}>
        <div className="flex items-center gap-2 py-1.5 text-[12px]">
          {avatar}
          <span className="min-w-0 truncate font-semibold text-foreground">@{collaborator.agentName}</span>
          <StandbyStatusPill state={collaborator.standbyState} locale={locale} />
          {collaborator.machineName && (
            <span className="hidden truncate text-muted-foreground sm:inline">
              · {collaborator.machineName}
            </span>
          )}
          {canSwitch && (
            <StandbySwitchTrigger locale={locale} variant="bar" open={pickerOpen} disabled={switching} onToggle={togglePicker} />
          )}
        </div>
        {switchError && <StandbySwitchErrorAlert locale={locale} className="pb-1" />}
        <StandbyActivePickerSlot open={pickerOpen} view={view} locale={locale} variant="bar" onSelect={onSelectCollaborator} onClose={closePicker} />
      </div>
    );
  }

  return (
    <div data-testid="draft-standby-collaborator">
      <div className="px-1.5 py-1.5">
        <div className="flex items-center gap-2">
          {avatar}
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground">
            @{collaborator.agentName}
          </span>
          <StandbyStatusPill state={collaborator.standbyState} locale={locale} />
        </div>
        {meta && (
          <p className="mt-0.5 truncate pl-7 text-[11px] text-muted-foreground" title={meta}>
            {meta}
          </p>
        )}
        <div className="mt-1 flex items-center justify-between gap-2 pl-7">
          <span className="truncate text-[11px] text-muted-foreground">
            {locale === "zh" ? "写下内容即自动接手" : "Replies as soon as you write"}
          </span>
          {canSwitch && (
            <StandbySwitchTrigger locale={locale} variant="rail" open={pickerOpen} disabled={switching} onToggle={togglePicker} />
          )}
        </div>
        {switchError && <StandbySwitchErrorAlert locale={locale} className="mt-1 pl-7" />}
      </div>
      <StandbyActivePickerSlot open={pickerOpen} view={view} locale={locale} variant="rail" onSelect={onSelectCollaborator} onClose={closePicker} />
    </div>
  );
}

/**
 * Live standby AI collaborator row + switcher rendered inside `DraftFlowDetailsDrawer`
 * right below the human author, so every new Flow opens with a real AI waiting.
 */
export function DraftStandbyCollaboratorSection(props: DraftStandbyCollaboratorProps) {
  const { locale, switching, switchError = false, onSelectCollaborator, onRetry, onConnectAgent } = props;
  const view = resolveViewState(props);

  switch (view.kind) {
    case "hidden":
      return null;

    case "loading":
      return (
        <div
          data-testid="draft-standby-loading"
          className="flex items-center gap-2 px-1.5 py-1.5 text-[12px] text-muted-foreground"
        >
          <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-foreground/[0.05]">
            <AnimatedIcon icon={Loader2} className="size-3 animate-spin text-muted-foreground" />
          </span>
          <span className="truncate">
            {locale === "zh" ? "正在安排待命 AI…" : "Preparing standby AI…"}
          </span>
        </div>
      );

    case "error":
      return <StandbyLoadError locale={locale} onRetry={onRetry} />;

    case "manual_mention_only":
    case "registered_unavailable":
      return (
        <RegisteredNoAutoStandbySection
          state={view}
          locale={locale}
          onRetry={onRetry}
          onConnectAgent={onConnectAgent}
        />
      );

    case "unconnected":
      return (
        <div
          data-testid="draft-standby-empty"
          className="mt-1 border-t border-border/45 px-1.5 pt-2.5"
        >
          <div className="flex items-center gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-foreground/[0.05] text-muted-foreground">
              <Bot className="size-3.5" aria-hidden="true" />
            </span>
            <span className="text-[12px] font-semibold text-foreground">
              {locale === "zh" ? "AI 协作者待接入" : "AI collaborator not connected"}
            </span>
          </div>
          <p className="mt-1 pl-7 text-[11px] leading-relaxed text-muted-foreground">
            {locale === "zh"
              ? "把电脑上的 Agent 带进来，打开 Flow 就会坐在这里等你开写。"
              : "Bring an agent from your computer and it will wait right here whenever you open a flow."}
          </p>
          {onConnectAgent && (
            <div className="mt-1.5 pl-7">
              <button
                type="button"
                onClick={onConnectAgent}
                className="-ml-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[12px] font-semibold text-foreground transition-colors hover:bg-foreground/[0.06]"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                {locale === "zh" ? "接入我的 Agent" : "Bring your agents in"}
                <ArrowRight className="size-3 text-muted-foreground" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      );

    case "active":
      return (
        <StandbyActiveCollaborator
          variant="rail"
          view={view}
          locale={locale}
          switching={switching}
          switchError={switchError}
          onSelectCollaborator={onSelectCollaborator}
        />
      );

    default:
      return assertNever(view);
  }
}

/**
 * Compact collaborator strip rendered inside `# New flow` when the wide right
 * details rail is not docked (< 1280px desktop and mobile), keeping the "1 AI
 * is already waiting here" presence visible on every viewport.
 */
export function DraftStandbyCollaboratorBar(
  props: DraftStandbyCollaboratorProps & {
    readonly className?: string;
  },
) {
  const { locale, switching, switchError = false, onSelectCollaborator, onRetry, onConnectAgent, className } = props;
  const view = resolveViewState(props);

  switch (view.kind) {
    case "hidden":
    case "loading":
      return null;

    case "error":
      return (
        <div data-testid="draft-standby-bar" className={cn("relative", className)}>
          <StandbyLoadError locale={locale} onRetry={onRetry} compact />
        </div>
      );

    case "manual_mention_only":
    case "registered_unavailable": {
      const manualOnly = view.kind === "manual_mention_only";
      const count = manualOnly ? view.manualOnlyOnlineCount : view.registeredCount;
      const summary = manualOnly
        ? (locale === "zh" ? `已有 ${count} 位在线 AI（关闭了自动分配）` : `${count} online AI ${count === 1 ? "agent" : "agents"} (auto-assign off)`)
        : (locale === "zh" ? `已有 ${count} 位 AI，当前暂不可用` : `${count} AI agents currently unavailable`);
      return (
        <div data-testid="draft-standby-bar" className={cn("relative", className)}>
          <div
            data-testid={manualOnly ? "draft-standby-manual-only" : "draft-standby-registered-unavailable"}
            className="flex items-center justify-between gap-2 border-b border-border/45 py-1.5 text-[12px]"
          >
            <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
              {manualOnly
                ? <AtSign className="size-3.5 shrink-0" aria-hidden="true" />
                : <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />}
              <span className="truncate">{summary}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {onRetry && (
                <StandbyInlineAction
                  label={locale === "zh" ? "刷新" : "Refresh"}
                  icon={<RefreshCw className="size-3" aria-hidden="true" />}
                  onClick={onRetry}
                  testId="draft-standby-refresh"
                  className={!onConnectAgent ? "-mr-1.5" : undefined}
                />
              )}
              {onConnectAgent && (
                <StandbyInlineAction
                  label={locale === "zh" ? "管理" : "Manage"}
                  icon={<ArrowRight className="size-3 text-muted-foreground" aria-hidden="true" />}
                  onClick={onConnectAgent}
                  testId="draft-standby-manage"
                  className="-mr-1.5"
                />
              )}
            </span>
          </div>
        </div>
      );
    }

    case "unconnected":
      return (
        <div data-testid="draft-standby-bar" className={cn("relative", className)}>
          <div
            data-testid="draft-standby-empty"
            className="flex items-center justify-between gap-2 border-b border-border/45 py-1.5 text-[12px]"
          >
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
                className="-mr-1.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-foreground transition-colors hover:bg-foreground/[0.06]"
              >
                {locale === "zh" ? "接入 Agent" : "Connect"}
                <ArrowRight className="size-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      );

    case "active":
      return (
        <StandbyActiveCollaborator
          variant="bar"
          view={view}
          locale={locale}
          switching={switching}
          switchError={switchError}
          className={className}
          onSelectCollaborator={onSelectCollaborator}
        />
      );

    default:
      return assertNever(view);
  }
}
