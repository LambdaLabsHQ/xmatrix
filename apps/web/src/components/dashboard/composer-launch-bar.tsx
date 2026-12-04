"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Sparkles, X } from "lucide-react";
import {
  agentPresetForLauncher,
  launchFailureCopy,
  type SpaceLaunchPreviewResponse,
} from "@xmatrix/protocol";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import { IntentInk } from "./agent-work-intent";
import { useFace } from "./face";
import { avatarImageSrc } from "./identity-avatar";
import {
  LAUNCH_AGENT_MENU_NAME_CLASS,
  LAUNCH_AGENT_MENU_NOTE_CLASS,
  LAUNCH_AGENT_MENU_ROW_CLASS,
  LAUNCH_AGENT_MENU_RULE_CLASS,
} from "./launch-agent-menu";
import { useAnchoredMenuDismiss } from "./use-overlay-dismiss";
import {
  composerLaunchOptions,
  type ComposerLaunchIntent,
  type ComposerLaunchOptions,
  type ComposerLaunchOverrides,
} from "./composer-launch-preview";
import type { SentLaunchDecision } from "./sent-launch-decision";

type MenuField = "harness" | "model" | "effort" | "machine" | "workspace";

const TOKEN_BUTTON_CLASS =
  "inline-flex h-6 items-center gap-1 rounded-md border-0 bg-transparent px-1.5 font-medium text-foreground/80 transition-colors duration-150 hover:bg-foreground/[0.07] hover:text-foreground aria-expanded:bg-foreground/[0.08] aria-expanded:text-foreground";
export const LAUNCH_ACTION_BUTTON_CLASS =
  "inline-flex h-6 items-center gap-0.5 rounded-md border-0 bg-transparent px-1.5 font-medium text-foreground/55 transition-colors duration-150 hover:bg-foreground/[0.07] hover:text-foreground";
const BAR_CLASS =
  "composer-launch-bar flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-border/45 px-3 py-1.5 text-[13px] text-muted-foreground";

/** Reuses the Instance card's feathered light-beam shimmer while Jev is deciding. */
export function ShimmerText({ text, active, className }: { text: string; active: boolean; className?: string }) {
  if (!active) return <span className={className}>{text}</span>;
  return (
    <span className={cn("app-agent-work-intent inline-flex min-w-0 max-w-full items-center gap-2.5", className)}>
      <IntentInk text={text} animated />
    </span>
  );
}

export function HarnessMark({ harness, displayName }: { harness?: string; displayName?: string }) {
  const face = useFace({ kind: "agent", name: displayName ?? harness ?? "Agent", harness });
  const icon = harness ? avatarImageSrc(face.imageUrl) : undefined;
  if (!harness) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- xMatrix's own small mark while deciding.
      <img src="/brand/xmatrix-management-icon.png" alt="" aria-hidden="true" className="size-4 shrink-0 rounded-full object-cover" />
    );
  }
  return icon
    // eslint-disable-next-line @next/next/no-img-element -- small harness preset icon, matching summon chips.
    ? <img src={icon} alt="" aria-hidden="true" className="size-4 shrink-0 rounded-full object-cover" />
    : <span aria-hidden="true" className="size-4 shrink-0 rounded-full bg-foreground/15" />;
}

export function LaunchFieldPopover({
  anchor,
  label,
  panelPlacement,
  onClose,
  children,
}: {
  anchor: HTMLElement;
  label: string;
  panelPlacement: "above" | "below";
  onClose: () => void;
  children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useAnchoredMenuDismiss(anchor, popup, onClose);
  useEffect(() => {
    popup.current?.querySelector<HTMLElement>("[role='menuitemradio'], [role='menuitem']")?.focus({ preventScroll: true });
  }, []);
  const place = anchor.getBoundingClientRect();
  const viewport = window.visualViewport?.height ?? window.innerHeight;
  const preferAbove = panelPlacement === "above" ? place.top >= 180 : place.bottom + 180 > viewport - 12;
  const maxHeight = Math.max(140, Math.min(280, preferAbove ? place.top - 16 : viewport - place.bottom - 16));
  const left = Math.max(12, Math.min(place.left, window.innerWidth - 252));
  return createPortal(
    <PaperPopover
      ref={popup}
      role="menu"
      aria-label={label}
      className="xmatrix-app launch-agent-menu fixed z-[var(--z-popover)] flex w-60 max-w-[calc(100vw-1.5rem)] flex-col overflow-y-auto py-1"
      style={{
        ...(preferAbove ? { bottom: window.innerHeight - place.top + 6 } : { top: place.bottom + 6 }),
        left,
        maxHeight,
      }}
    >
      {children}
    </PaperPopover>,
    anchor.ownerDocument.body,
  );
}

export function MenuRow({
  label,
  note,
  active,
  leading,
  disabled,
  onSelect,
}: {
  label: string;
  note?: string;
  active?: boolean;
  leading?: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={Boolean(active)}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onSelect}
      className={cn(LAUNCH_AGENT_MENU_ROW_CLASS, disabled && "opacity-50")}
    >
      {leading}
      <span className={LAUNCH_AGENT_MENU_NAME_CLASS}>{label}</span>
      {note && <span className={LAUNCH_AGENT_MENU_NOTE_CLASS}>{note}</span>}
      {active && <Check aria-hidden="true" className="size-3.5 shrink-0 text-foreground" />}
    </button>
  );
}

function LaunchTokenButton({
  expanded,
  title,
  leading,
  label,
  shimmer = false,
  labelClassName,
  onOpen,
}: {
  expanded: boolean;
  title?: string;
  leading?: ReactNode;
  label: string;
  shimmer?: boolean;
  labelClassName?: string;
  onOpen: (target: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      className={TOKEN_BUTTON_CLASS}
      aria-haspopup="menu"
      aria-expanded={expanded}
      title={title}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => onOpen(event.currentTarget)}
    >
      {leading}
      <ShimmerText text={label} active={shimmer} className={labelClassName} />
      <ChevronDown aria-hidden="true" className="size-3 opacity-50" />
    </button>
  );
}

/**
 * Quiet single-row live Jev launch decision bar inside the composer.
 * Starts immediately as the user types with the same feathered shimmer effect
 * as Instance work cards, shows Jev's live harness + parameter picks, and lets
 * the user edit any field or decline auto-start in one click.
 */
export function ComposerLaunchBar({
  intent,
  preview,
  loading,
  overrides,
  options,
  panelPlacement = "above",
  className,
  onUpdateOverrides,
  onRestoreFocus,
}: {
  intent: ComposerLaunchIntent | null;
  preview: SpaceLaunchPreviewResponse | null;
  loading: boolean;
  overrides: ComposerLaunchOverrides;
  options: ComposerLaunchOptions;
  panelPlacement?: "above" | "below";
  className?: string;
  onUpdateOverrides: (patch: Partial<ComposerLaunchOverrides>) => void;
  onRestoreFocus?: () => void;
}) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
  const [openMenu, setOpenMenu] = useState<{ field: MenuField; anchor: HTMLElement } | null>(null);
  const closeMenu = useCallback(() => {
    setOpenMenu(null);
    onRestoreFocus?.();
  }, [onRestoreFocus]);

  useEffect(() => {
    if (!intent) setOpenMenu(null);
  }, [intent]);

  if (!intent || options.harnesses.length === 0) return null;

  const isNewConv = intent.mode === "new-conversation";
  const selection = preview?.decision === "summon" ? preview.selection : undefined;

  const harnessPinned = overrides.harness !== undefined || Boolean(intent.writtenTags.harness);
  const machinePinned = overrides.machine !== undefined || Boolean(intent.writtenTags.machine);
  const modelPinned = overrides.model !== undefined || Boolean(intent.writtenTags.model);
  const effortPinned = overrides.effort !== undefined || Boolean(intent.writtenTags.effort);
  const workspacePinned = overrides.repo !== undefined || overrides.pwd !== undefined
    || Boolean(intent.writtenTags.repo || intent.writtenTags.pwd);

  const activeHarness = overrides.harness ?? intent.writtenTags.harness ?? selection?.harness;
  const harnessOption = activeHarness ? options.harnesses.find(item => item.harness === activeHarness) : undefined;
  const harnessName = harnessOption?.displayName
    ?? (activeHarness ? agentPresetForLauncher(activeHarness)?.displayName ?? activeHarness : undefined);

  const activeMachine = overrides.machine ?? intent.writtenTags.machine
    ?? (selection ? (selection.machineName || selection.machineId) : undefined);
  const machineOption = activeMachine
    ? options.machines.find(item => item.value === activeMachine || item.machineId === activeMachine)
    : undefined;
  const machineLabel = machineOption?.label ?? (selection?.machineName ?? activeMachine);

  const activeModel = overrides.model !== undefined
    ? overrides.model
    : (intent.writtenTags.model ?? selection?.model);
  const activeModelLabel = activeModel
    ? activeModel
    : (selection?.defaultModel || options.runtimeDefaultModelLabel)
      ? `${zh ? "默认" : "Default"} (${selection?.defaultModel ?? options.runtimeDefaultModelLabel})`
      : (zh ? "默认模型" : "Default model");

  const activeEffort = overrides.effort ?? intent.writtenTags.effort ?? selection?.effort;
  const activeRepo = overrides.repo ?? intent.writtenTags.repo ?? (!overrides.pwd && !intent.writtenTags.pwd ? selection?.repo : undefined);
  const activePwd = overrides.pwd ?? intent.writtenTags.pwd ?? (!activeRepo ? selection?.pwd : undefined);
  const activeWorkspaceLabel = activeRepo ?? (activePwd ? activePwd.split(/[\\/]/u).filter(Boolean).at(-1) ?? activePwd : undefined);

  const toggleMenu = (field: MenuField, target: HTMLElement) => {
    setOpenMenu(current => (current?.field === field ? null : { field, anchor: target }));
  };
  const applyAndClose = (patch: Partial<ComposerLaunchOverrides>) => {
    onUpdateOverrides(patch);
    setOpenMenu(null);
    onRestoreFocus?.();
  };

  const hasManualPin = Boolean(
    overrides.harness !== undefined || overrides.model !== undefined || overrides.effort !== undefined ||
    overrides.machine !== undefined || overrides.repo !== undefined || overrides.pwd !== undefined,
  );
  const isNoStart = isNewConv && (overrides.disabled === true || (!hasManualPin && !loading && preview?.decision === "conversation"));
  const isUnavailable = !isNoStart && !hasManualPin && !loading && preview?.decision === "unavailable";

  const showModel = Boolean(activeHarness && (options.models.length > 0 || activeModel || selection?.defaultModel));
  const showEffort = Boolean(activeHarness && (options.efforts.length > 0 || activeEffort));
  const showMachine = Boolean(activeHarness && (options.machines.length > 1 || activeMachine));
  const showWorkspace = Boolean(activeWorkspaceLabel || (activeHarness && options.workspaces.length > 0 && (overrides.repo !== undefined || overrides.pwd !== undefined)));

  const stateAttr = isNoStart ? "none" : isUnavailable ? "unavailable" : activeHarness ? "ready" : "loading";

  return (
    <div
      className={cn(BAR_CLASS, className)}
      data-testid="composer-launch-bar"
      data-state={stateAttr}
      data-working={loading || undefined}
      role="group"
      aria-label={zh ? "启动判定" : "Launch selection"}
    >
      {isNoStart ? (
        <>
          <span>
            {overrides.disabled
              ? (zh ? "不启动 Agent" : "Won't start an Agent")
              : (zh ? "判定为普通对话，不启动 Agent" : "Read as conversation · No Agent")}
          </span>
          <LaunchTokenButton
            expanded={openMenu?.field === "harness"}
            label={zh ? "选择 Agent" : "Ask an Agent"}
            onOpen={(target) => toggleMenu("harness", target)}
          />
          {overrides.disabled && (
            <button
              type="button"
              className={LAUNCH_ACTION_BUTTON_CLASS}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onUpdateOverrides({ disabled: false })}
            >
              {zh ? "恢复自动判定" : "Auto"}
            </button>
          )}
        </>
      ) : isUnavailable && preview?.decision === "unavailable" ? (
        <>
          <span className="truncate">{launchFailureCopy(preview.code, locale)}</span>
          <LaunchTokenButton
            expanded={openMenu?.field === "harness"}
            label={zh ? "手动选择" : "Pick one"}
            onOpen={(target) => toggleMenu("harness", target)}
          />
        </>
      ) : !activeHarness ? (
        <>
          <span className="inline-flex min-w-0 items-center gap-2 pl-0.5 text-foreground">
            <HarnessMark />
            <ShimmerText
              text={zh ? "正在选择 Agent 与参数…" : "Choosing Agent & parameters…"}
              active
              className="font-medium"
            />
          </span>
          <span className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              className={LAUNCH_ACTION_BUTTON_CLASS}
              aria-haspopup="menu"
              aria-expanded={openMenu?.field === "harness"}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => toggleMenu("harness", event.currentTarget)}
            >
              {zh ? "手动选" : "Pick"}
            </button>
            {isNewConv && (
              <button
                type="button"
                className={LAUNCH_ACTION_BUTTON_CLASS}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onUpdateOverrides({ disabled: true })}
              >
                {zh ? "不启动" : "Don't start"}
              </button>
            )}
          </span>
        </>
      ) : (
        <>
          <LaunchTokenButton
            expanded={openMenu?.field === "harness"}
            title={zh ? "切换 Agent" : "Change Agent"}
            leading={<HarnessMark harness={activeHarness} displayName={harnessName} />}
            label={harnessName ?? (zh ? "自动" : "Auto")}
            shimmer={loading && !harnessPinned}
            labelClassName="max-w-[10rem] truncate font-semibold text-foreground"
            onOpen={(target) => toggleMenu("harness", target)}
          />
          {showModel && (
            <LaunchTokenButton
              expanded={openMenu?.field === "model"}
              title={zh ? "切换模型" : "Change model"}
              label={activeModelLabel}
              shimmer={loading && !modelPinned}
              labelClassName="max-w-[11rem] truncate text-foreground/85"
              onOpen={(target) => toggleMenu("model", target)}
            />
          )}
          {showEffort && (
            <LaunchTokenButton
              expanded={openMenu?.field === "effort"}
              title={zh ? "切换思考强度 (effort)" : "Change reasoning effort"}
              label={activeEffort ? `effort:${activeEffort}` : (zh ? "effort:默认" : "effort:default")}
              shimmer={loading && !effortPinned}
              labelClassName="text-foreground/85"
              onOpen={(target) => toggleMenu("effort", target)}
            />
          )}
          {showMachine && (
            <LaunchTokenButton
              expanded={openMenu?.field === "machine"}
              title={zh ? "切换运行机器" : "Change machine"}
              label={machineLabel ?? (zh ? "自动选机器" : "Auto machine")}
              shimmer={loading && !machinePinned}
              labelClassName="max-w-[9rem] truncate text-foreground/85"
              onOpen={(target) => toggleMenu("machine", target)}
            />
          )}
          {showWorkspace && (
            <LaunchTokenButton
              expanded={openMenu?.field === "workspace"}
              title={zh ? "切换仓库或目录" : "Change repository or directory"}
              label={activeWorkspaceLabel ?? (zh ? "自动目录" : "Auto workspace")}
              shimmer={loading && !workspacePinned}
              labelClassName="max-w-[10rem] truncate text-foreground/85"
              onOpen={(target) => toggleMenu("workspace", target)}
            />
          )}
          {isNewConv && (
            <button
              type="button"
              className={cn(LAUNCH_ACTION_BUTTON_CLASS, "ml-auto")}
              title={zh ? "发送时不自动启动 Agent" : "Send without starting an Agent"}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onUpdateOverrides({ disabled: true })}
            >
              <X aria-hidden="true" className="size-3" />
              <span>{zh ? "不启动" : "Don't start"}</span>
            </button>
          )}
        </>
      )}

      {openMenu?.field === "harness" && (
        <LaunchFieldPopover anchor={openMenu.anchor} label={zh ? "选择 Agent" : "Choose Agent"} panelPlacement={panelPlacement} onClose={closeMenu}>
          {!isNoStart && !isUnavailable && (
            <>
              <MenuRow
                label={zh ? "自动（Jev 选择）" : "Auto (xMatrix picks)"}
                active={overrides.harness === undefined && !intent.writtenTags.harness}
                leading={<Sparkles aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
                onSelect={() => applyAndClose({ harness: undefined })}
              />
              <span aria-hidden="true" className={LAUNCH_AGENT_MENU_RULE_CLASS} />
            </>
          )}
          {options.harnesses.map(item => (
            <MenuRow
              key={item.harness}
              label={item.displayName}
              active={!isNoStart && activeHarness === item.harness && harnessPinned}
              note={selection?.harness === item.harness
                ? (zh ? "Jev 推荐" : "Jev pick")
                : !item.online ? (zh ? "离线" : "Offline") : undefined}
              leading={<HarnessMark harness={item.harness} displayName={item.displayName} />}
              onSelect={() => applyAndClose({ disabled: false, harness: item.harness })}
            />
          ))}
          {isNewConv && !isNoStart && (
            <>
              <span aria-hidden="true" className={LAUNCH_AGENT_MENU_RULE_CLASS} />
              <MenuRow
                label={zh ? "不启动 Agent" : "Don't start an Agent"}
                leading={<X aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
                onSelect={() => applyAndClose({ disabled: true })}
              />
            </>
          )}
        </LaunchFieldPopover>
      )}

      {openMenu?.field === "model" && (
        <LaunchFieldPopover anchor={openMenu.anchor} label={zh ? "选择模型" : "Choose model"} panelPlacement={panelPlacement} onClose={closeMenu}>
          <MenuRow
            label={zh ? "自动（Jev 选择）" : "Auto (xMatrix picks)"}
            active={overrides.model === undefined}
            onSelect={() => applyAndClose({ model: undefined })}
          />
          {options.offersRuntimeDefaultModel && (
            <MenuRow
              label={options.runtimeDefaultModelLabel
                ? `${zh ? "运行时默认" : "Runtime default"} (${options.runtimeDefaultModelLabel})`
                : (zh ? "运行时默认" : "Runtime default")}
              active={overrides.model === ""}
              onSelect={() => applyAndClose({ model: "" })}
            />
          )}
          {options.models.length > 0 && <span aria-hidden="true" className={LAUNCH_AGENT_MENU_RULE_CLASS} />}
          {options.models.map(item => (
            <MenuRow
              key={item.value}
              label={item.label}
              active={activeModel === item.value}
              note={selection?.model === item.value ? (zh ? "Jev 推荐" : "Jev pick") : item.isDefault ? (zh ? "默认" : "Default") : undefined}
              onSelect={() => applyAndClose({ model: item.value })}
            />
          ))}
        </LaunchFieldPopover>
      )}

      {openMenu?.field === "effort" && (
        <LaunchFieldPopover anchor={openMenu.anchor} label={zh ? "选择思考强度" : "Choose effort"} panelPlacement={panelPlacement} onClose={closeMenu}>
          <MenuRow
            label={zh ? "自动（默认）" : "Auto (default)"}
            active={overrides.effort === undefined && !activeEffort}
            onSelect={() => applyAndClose({ effort: undefined })}
          />
          {options.efforts.length > 0 && <span aria-hidden="true" className={LAUNCH_AGENT_MENU_RULE_CLASS} />}
          {options.efforts.map(item => (
            <MenuRow
              key={item.value}
              label={item.value}
              active={activeEffort === item.value}
              note={selection?.effort === item.value ? (zh ? "Jev 推荐" : "Jev pick") : undefined}
              onSelect={() => applyAndClose({ effort: item.value })}
            />
          ))}
        </LaunchFieldPopover>
      )}

      {openMenu?.field === "machine" && (
        <LaunchFieldPopover anchor={openMenu.anchor} label={zh ? "选择机器" : "Choose machine"} panelPlacement={panelPlacement} onClose={closeMenu}>
          <MenuRow
            label={zh ? "自动（按负载与配额）" : "Auto (best headroom)"}
            active={overrides.machine === undefined}
            onSelect={() => applyAndClose({ machine: undefined })}
          />
          {options.machines.length > 0 && <span aria-hidden="true" className={LAUNCH_AGENT_MENU_RULE_CLASS} />}
          {options.machines.map(item => (
            <MenuRow
              key={item.machineId}
              label={item.label}
              active={activeMachine === item.value || activeMachine === item.machineId}
              note={selection?.machineId === item.machineId
                ? (zh ? "Jev 推荐" : "Jev pick")
                : !item.online ? (zh ? "离线" : "Offline") : undefined}
              onSelect={() => applyAndClose({ machine: item.value })}
            />
          ))}
        </LaunchFieldPopover>
      )}

      {openMenu?.field === "workspace" && (
        <LaunchFieldPopover anchor={openMenu.anchor} label={zh ? "选择工作位置" : "Choose workspace"} panelPlacement={panelPlacement} onClose={closeMenu}>
          <MenuRow
            label={zh ? "自动（托管目录）" : "Auto (managed dir)"}
            active={overrides.repo === undefined && overrides.pwd === undefined}
            onSelect={() => applyAndClose({ repo: undefined, pwd: undefined })}
          />
          {options.workspaces.length > 0 && <span aria-hidden="true" className={LAUNCH_AGENT_MENU_RULE_CLASS} />}
          {options.workspaces.map(item => (
            <MenuRow
              key={`${item.kind}:${item.value}:${item.machine ?? ""}`}
              label={item.label}
              active={item.kind === "repo" ? activeRepo === item.value : activePwd === item.value}
              note={item.kind === "repo" ? "repo" : item.machine}
              onSelect={() => applyAndClose(item.kind === "repo"
                ? { repo: item.value, pwd: undefined }
                : { pwd: item.value, repo: undefined, ...(item.machine ? { machine: item.machine } : {}) })}
            />
          ))}
        </LaunchFieldPopover>
      )}
    </div>
  );
}

/**
 * Post-send continuation of the composer's live Jev decision when the user hits
 * Send before Jev has finished. Shares the exact same `IntentInk` shimmer look
 * and picker actions so pre-send and post-send form one seamless system.
 */
export function PendingLaunchDecisionLine({ decision }: { decision: SentLaunchDecision }) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
  const state = useSyncExternalStore(decision.subscribe, decision.state, decision.state);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const options = useMemo(
    () => composerLaunchOptions(decision.registrations, decision.targets, {}),
    [decision.registrations, decision.targets],
  );
  const closeMenu = useCallback(() => {
    setMenuAnchor(null);
    decision.releaseHold();
  }, [decision]);

  useEffect(() => () => { decision.releaseHold(); }, [decision]);

  if (state.status === "declined" || state.status === "failed") return null;

  const isNewConv = decision.intent.mode === "new-conversation";
  const pickedHarness = state.overrides.harness
    ?? (state.preview?.decision === "summon" ? state.preview.selection.harness : undefined);
  const pickedName = pickedHarness
    ? options.harnesses.find(item => item.harness === pickedHarness)?.displayName
      ?? agentPresetForLauncher(pickedHarness)?.displayName
      ?? pickedHarness
    : undefined;
  const starting = state.status === "ready" && Boolean(pickedHarness);

  return (
    <div
      className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-muted-foreground"
      data-testid="pending-launch-decision"
      data-state={state.status}
      data-working
      role={starting ? "status" : "group"}
      aria-label={zh ? "启动判定" : "Launch selection"}
    >
      <span className="inline-flex min-w-0 items-center gap-2 text-foreground">
        <HarnessMark harness={starting ? pickedHarness : undefined} displayName={pickedName} />
        <ShimmerText
          text={starting
            ? (zh ? `${pickedName} 正在启动…` : `${pickedName} is starting…`)
            : (zh ? "正在选择 Agent 与参数…" : "Choosing Agent & parameters…")}
          active
          className="font-medium"
        />
      </span>
      {!starting && options.harnesses.length > 0 && (
        <button
          type="button"
          className={LAUNCH_ACTION_BUTTON_CLASS}
          aria-haspopup="menu"
          aria-expanded={menuAnchor !== null}
          onClick={(event) => {
            if (menuAnchor) {
              closeMenu();
            } else {
              decision.hold();
              setMenuAnchor(event.currentTarget);
            }
          }}
        >
          {zh ? "手动选" : "Pick"}
        </button>
      )}
      {!starting && isNewConv && (
        <button
          type="button"
          className={LAUNCH_ACTION_BUTTON_CLASS}
          onClick={() => {
            setMenuAnchor(null);
            decision.override({ disabled: true });
          }}
        >
          {zh ? "不启动" : "Don't start"}
        </button>
      )}
      {menuAnchor && !starting && (
        <LaunchFieldPopover anchor={menuAnchor} label={zh ? "选择 Agent" : "Choose Agent"} panelPlacement="below" onClose={closeMenu}>
          {options.harnesses.map(item => (
            <MenuRow
              key={item.harness}
              label={item.displayName}
              note={pickedHarness === item.harness
                ? (zh ? "Jev 推荐" : "Jev pick")
                : !item.online ? (zh ? "离线" : "Offline") : undefined}
              leading={<HarnessMark harness={item.harness} displayName={item.displayName} />}
              onSelect={() => {
                setMenuAnchor(null);
                decision.override({ disabled: false, harness: item.harness });
              }}
            />
          ))}
          {isNewConv && (
            <>
              <span aria-hidden="true" className={LAUNCH_AGENT_MENU_RULE_CLASS} />
              <MenuRow
                label={zh ? "不启动 Agent" : "Don't start an Agent"}
                leading={<X aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
                onSelect={() => {
                  setMenuAnchor(null);
                  decision.override({ disabled: true });
                }}
              />
            </>
          )}
        </LaunchFieldPopover>
      )}
    </div>
  );
}
