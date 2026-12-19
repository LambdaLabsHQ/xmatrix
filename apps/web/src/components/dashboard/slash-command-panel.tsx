"use client";

import { presenceStatusLabel } from "./workspace-shell-presence";
import { Pin, SlashSquare, Wrench } from "lucide-react";
import {
  CompletionOptionButton,
  stopTouchPropagation,
} from "@/components/dashboard/completion-option-button";
import { Face } from "@/components/dashboard/face";
import { ListSectionLabel } from "@/components/dashboard/list-section-heading";
import { SLASH_STAGE_MARKS } from "@/components/dashboard/mention-category-label";
import type {
  SlashCommandCandidate,
  SlashCommandTarget,
  SlashCompletionStage,
} from "@/components/dashboard/slash-complete";

function commandIcon(action: SlashCommandCandidate["action"]) {
  if (action?.startsWith("agent-goal-")) return <Pin className="size-3.5" />;
  if (action === "agent-model-switch" || action === "agent-effort-switch") {
    return <Wrench className="size-3.5" />;
  }
  return <SlashSquare className="size-3.5" />;
}

function targetCountLabel(count: number): string {
  return count === 1 ? "1 instance" : `${count} instances`;
}

/**
 * The slash-first palette: commands the channel's live instances accept, then
 * which instance runs the one that was picked. Both stages render the same
 * full-bleed paper rows and section labels as the mention panel.
 */
export function SlashCommandPanel({
  stage,
  stageLabel,
  commands,
  targets,
  activeIndex,
  panelPlacement = "above",
  optionRef,
  listRef,
  onSelectCommand,
  onSelectTarget,
}: {
  stage: SlashCompletionStage;
  stageLabel: string;
  commands: SlashCommandCandidate[];
  targets: SlashCommandTarget[];
  activeIndex: number;
  panelPlacement?: "above" | "below" | "popover";
  optionRef: (index: number) => (node: HTMLElement | null) => void;
  listRef: (node: HTMLDivElement | null) => void;
  onSelectCommand: (command: SlashCommandCandidate) => void;
  onSelectTarget: (target: SlashCommandTarget) => void;
}) {
  const count = stage === "command" ? commands.length : targets.length;
  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={stageLabel}
      className={`app-mention-suggestions relative! inset-auto! m-0! w-full! ${
        panelPlacement === "popover"
          ? "max-h-[min(var(--app-composer-panel-max-height,22.5rem),22.5rem,52dvh)]! py-1.5"
          : `max-h-[min(var(--app-composer-panel-max-height,40rem),40rem,calc(100dvh-var(--app-safe-area-top,0px)-var(--app-safe-area-bottom,0px)-7rem))]! py-1.5 ${panelPlacement === "below" ? "border-t" : "border-b"} border-foreground/[0.08]`
      } overflow-y-auto! [-webkit-overflow-scrolling:touch] overscroll-y-contain touch-pan-y`}
      onTouchStart={stopTouchPropagation}
      onTouchMove={stopTouchPropagation}
    >
      <div className="app-mention-category app-mention-category-heading flex items-center px-3 pt-0.5 pb-1.5 [&_.app-list-section-label]:px-[7px] [&_.app-list-section-label]:py-[2px] [&_.app-list-section-label]:text-[11.5px] [&_.app-list-section-label]:font-semibold [&_.app-list-section-label]:leading-[1.35]">
        <ListSectionLabel
          label={stageLabel}
          count={count > 0 ? count : undefined}
          mark={SLASH_STAGE_MARKS[stage]}
        />
      </div>
      {stage === "command"
        ? commands.map((command, index) => (
            <CompletionOptionButton
              key={command.id}
              optionRef={optionRef(index)}
              selected={index === activeIndex}
              onSelect={() => onSelectCommand(command)}
              className="min-h-10"
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-foreground/[0.065] text-foreground/65 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]">
                {commandIcon(command.action)}
              </span>
              <span className="min-w-0 flex-1 truncate">
                <span className="block truncate font-medium tracking-[-0.005em] text-foreground">
                  {command.token}
                  <span className="ml-1.5 font-normal text-foreground/55">{command.label}</span>
                </span>
                <span className="block truncate text-[12px] text-foreground/55">
                  {command.description || `Run ${command.token} on a live instance`}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {command.targets.some((target) => target.local) && (
                  <span className="rounded-[5px] bg-[color-mix(in_oklch,oklch(45%_0.11_255)_12%,transparent)] px-1.5 py-[1px] text-[10.5px] font-medium leading-[1.45] text-[oklch(45%_0.11_255)]">
                    this machine
                  </span>
                )}
                <span className="rounded-[5px] bg-foreground/[0.07] px-1.5 py-[1px] text-[10.5px] font-medium leading-[1.45] text-foreground/65 tabular-nums">
                  {targetCountLabel(command.targets.length)}
                </span>
              </span>
            </CompletionOptionButton>
          ))
        : targets.map((target, index) => (
            <CompletionOptionButton
              key={target.instanceId}
              optionRef={optionRef(index)}
              selected={index === activeIndex}
              onSelect={() => onSelectTarget(target)}
              className="min-h-9"
            >
              <Face of={target.face} size="xs" shape="circle" glass={false} className="app-usage-face" />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium tracking-[-0.005em] text-foreground">{target.label}</span>
                <span className="ml-1.5 text-[12px] text-foreground/55">@{target.mention}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {target.local && (
                  <span className="rounded-[5px] bg-[color-mix(in_oklch,oklch(45%_0.11_255)_12%,transparent)] px-1.5 py-[1px] text-[10.5px] font-medium leading-[1.45] text-[oklch(45%_0.11_255)]">
                    this machine
                  </span>
                )}
                <span className="rounded-[5px] bg-foreground/[0.07] px-1.5 py-[1px] text-[10.5px] font-medium leading-[1.45] text-foreground/65">
                  {presenceStatusLabel(target)}
                </span>
              </span>
            </CompletionOptionButton>
          ))}
    </div>
  );
}
