"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2, Sparkles, X } from "lucide-react";
import {
  agentPresetForLauncher,
  launchRejectionCause,
  type SpaceLaunchPreviewResponse,
} from "@xmatrix/protocol";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import { useFace } from "./face";
import { avatarImageSrc } from "./identity-avatar";
import { useAnchoredMenuDismiss } from "./use-overlay-dismiss";
import type {
  ComposerLaunchIntent,
  ComposerLaunchOptions,
  ComposerLaunchOverrides,
} from "./composer-launch-preview";

type MenuField = "harness" | "model" | "effort" | "machine" | "workspace";

const TOKEN_BUTTON_CLASS =
  "inline-flex h-6 items-center gap-1 rounded-md border-0 bg-foreground/[0.05] px-1.5 font-medium text-foreground/80 transition-colors duration-150 hover:bg-foreground/10 hover:text-foreground aria-expanded:bg-foreground/10 aria-expanded:text-foreground";
const ACTION_BUTTON_CLASS =
  "inline-flex h-6 items-center gap-0.5 rounded-md border-0 bg-transparent px-1.5 font-medium text-foreground/60 transition-colors duration-150 hover:bg-foreground/[0.07] hover:text-foreground";
const BAR_CLASS =
  "composer-launch-bar flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-border/50 px-3 py-1.5 text-[12.5px] text-muted-foreground";

function HarnessMark({ harness, displayName }: { harness?: string; displayName?: string }) {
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

function LaunchFieldPopover({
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

function MenuRow({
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
      className={cn("launch-agent-menu-row", disabled && "opacity-50")}
    >
      {leading}
      <span className="launch-agent-menu-name">{label}</span>
      {note && <span className="launch-agent-menu-note">{note}</span>}
      {active && <Check aria-hidden="true" className="size-3.5 shrink-0 text-foreground" />}
    </button>
  );
}

function LaunchTokenButton({
  expanded,
  title,
  leading,
  label,
  labelClassName,
  onOpen,
}: {
  expanded: boolean;
  title?: string;
  leading?: ReactNode;
  label: string;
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
      <span className={labelClassName}>{label}</span>
      <ChevronDown aria-hidden="true" className="size-3 opacity-60" />
    </button>
  );
}

/**
 * Quiet single-row live Jev launch decision bar inside the composer.
 * Shows Jev's live harness + parameter picks as the user types, lets the user
 * modify any parameter or decline auto-start in one click, and never nests a
 * second liquid-glass surface inside the composer capsule.
 */
export function ComposerLaunchBar({
  intent,
  preview,
  loading,
  overrides,
  options,
  panelPlacement = "above",
  onUpdateOverrides,
  onRestoreFocus,
}: {
  intent: ComposerLaunchIntent | null;
  preview: SpaceLaunchPreviewResponse | null;
  loading: boolean;
  overrides: ComposerLaunchOverrides;
  options: ComposerLaunchOptions;
  panelPlacement?: "above" | "below";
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
      className={BAR_CLASS}
      data-testid="composer-launch-bar"
      data-state={stateAttr}
      data-loading={loading || undefined}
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
              className={ACTION_BUTTON_CLASS}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onUpdateOverrides({ disabled: false })}
            >
              {zh ? "恢复自动判定" : "Auto"}
            </button>
          )}
        </>
      ) : isUnavailable && preview?.decision === "unavailable" ? (
        <>
          <span className="truncate">{launchRejectionCause(preview.code, locale) ?? preview.code}</span>
          <LaunchTokenButton
            expanded={openMenu?.field === "harness"}
            label={zh ? "手动选择" : "Pick one"}
            onOpen={(target) => toggleMenu("harness", target)}
          />
        </>
      ) : loading && !activeHarness ? (
        <>
          <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
          <span>{zh ? "正在判定 Agent 与参数…" : "Choosing Agent & parameters…"}</span>
          <button
            type="button"
            className={cn(ACTION_BUTTON_CLASS, "ml-auto")}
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
              className={ACTION_BUTTON_CLASS}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onUpdateOverrides({ disabled: true })}
            >
              {zh ? "不启动" : "Don't start"}
            </button>
          )}
        </>
      ) : (
        <>
          <LaunchTokenButton
            expanded={openMenu?.field === "harness"}
            title={zh ? "切换 Agent" : "Change Agent"}
            leading={<HarnessMark harness={activeHarness} displayName={harnessName} />}
            label={harnessName ?? (zh ? "自动" : "Auto")}
            labelClassName="max-w-[10rem] truncate font-semibold text-foreground"
            onOpen={(target) => toggleMenu("harness", target)}
          />
          {showModel && (
            <LaunchTokenButton
              expanded={openMenu?.field === "model"}
              title={zh ? "切换模型" : "Change model"}
              label={activeModelLabel}
              labelClassName="max-w-[11rem] truncate"
              onOpen={(target) => toggleMenu("model", target)}
            />
          )}
          {showEffort && (
            <LaunchTokenButton
              expanded={openMenu?.field === "effort"}
              title={zh ? "切换思考强度 (effort)" : "Change reasoning effort"}
              label={activeEffort ? `effort:${activeEffort}` : (zh ? "effort:默认" : "effort:default")}
              onOpen={(target) => toggleMenu("effort", target)}
            />
          )}
          {showMachine && (
            <LaunchTokenButton
              expanded={openMenu?.field === "machine"}
              title={zh ? "切换运行机器" : "Change machine"}
              label={machineLabel ?? (zh ? "自动选机器" : "Auto machine")}
              labelClassName="max-w-[9rem] truncate"
              onOpen={(target) => toggleMenu("machine", target)}
            />
          )}
          {showWorkspace && (
            <LaunchTokenButton
              expanded={openMenu?.field === "workspace"}
              title={zh ? "切换仓库或目录" : "Change repository or directory"}
              label={activeWorkspaceLabel ?? (zh ? "自动目录" : "Auto workspace")}
              labelClassName="max-w-[10rem] truncate"
              onOpen={(target) => toggleMenu("workspace", target)}
            />
          )}
          <span className="ml-auto flex items-center gap-1.5">
            {loading && (
              <Loader2 aria-label={zh ? "更新判定中" : "Updating"} className="size-3 shrink-0 animate-spin text-muted-foreground" />
            )}
            {isNewConv && (
              <button
                type="button"
                className={ACTION_BUTTON_CLASS}
                title={zh ? "发送时不自动启动 Agent" : "Send without starting an Agent"}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onUpdateOverrides({ disabled: true })}
              >
                <X aria-hidden="true" className="size-3" />
                <span>{zh ? "不启动" : "Don't start"}</span>
              </button>
            )}
          </span>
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
              <span aria-hidden="true" className="launch-agent-menu-rule" />
            </>
          )}
          {options.harnesses.map(item => (
            <MenuRow
              key={item.harness}
              label={item.displayName}
              active={!isNoStart && activeHarness === item.harness && (overrides.harness === item.harness || Boolean(intent.writtenTags.harness))}
              note={selection?.harness === item.harness
                ? (zh ? "Jev 推荐" : "Jev pick")
                : !item.online ? (zh ? "离线" : "Offline") : undefined}
              leading={<HarnessMark harness={item.harness} displayName={item.displayName} />}
              onSelect={() => applyAndClose({ disabled: false, harness: item.harness })}
            />
          ))}
          {isNewConv && !isNoStart && (
            <>
              <span aria-hidden="true" className="launch-agent-menu-rule" />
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
          {options.models.length > 0 && <span aria-hidden="true" className="launch-agent-menu-rule" />}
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
          {options.efforts.length > 0 && <span aria-hidden="true" className="launch-agent-menu-rule" />}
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
          {options.machines.length > 0 && <span aria-hidden="true" className="launch-agent-menu-rule" />}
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
          {options.workspaces.length > 0 && <span aria-hidden="true" className="launch-agent-menu-rule" />}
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
