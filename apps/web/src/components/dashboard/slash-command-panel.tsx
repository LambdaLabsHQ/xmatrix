"use client";

import { Pin, SlashSquare, Wrench } from "lucide-react";
import {
  CompletionOptionButton,
  stopTouchPropagation,
} from "@/components/dashboard/completion-option-button";
import { Face } from "@/components/dashboard/face";
import type {
  SlashCommandCandidate,
  SlashCommandTarget,
  SlashCompletionStage,
} from "@/components/dashboard/slash-complete";

function commandIcon(action: SlashCommandCandidate["action"]) {
  if (action?.startsWith("agent-goal-")) return <Pin className="size-4" />;
  if (action === "agent-model-switch" || action === "agent-effort-switch") {
    return <Wrench className="size-4" />;
  }
  return <SlashSquare className="size-4" />;
}

function targetCountLabel(count: number): string {
  return count === 1 ? "1 instance" : `${count} instances`;
}

/**
 * The slash-first palette: commands the channel's live instances accept, then
 * which instance runs the one that was picked. Both stages render the same row
 * shape as the mention panel so the two feel like one surface.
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
  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={stageLabel}
      className={`app-mention-suggestions relative! inset-auto! m-0! w-full! ${
        panelPlacement === "popover"
          ? "max-h-[min(var(--app-composer-panel-max-height,19rem),19rem,45dvh)]! p-1.5"
          : `max-h-[min(var(--app-composer-panel-max-height,40rem),40rem,calc(100dvh-var(--app-safe-area-top,0px)-var(--app-safe-area-bottom,0px)-7rem))]! py-1 ${panelPlacement === "below" ? "border-t" : "border-b"} border-border/60`
      } overflow-y-auto! [-webkit-overflow-scrolling:touch] overscroll-y-contain touch-pan-y`}
      onTouchStart={stopTouchPropagation}
      onTouchMove={stopTouchPropagation}
    >
      <div className={panelPlacement === "popover"
        ? "px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-muted-foreground"
        : "border-b border-border/60 px-2 py-1.5 text-xs font-bold text-foreground/75"}>
        {stageLabel}
      </div>
      {stage === "command"
        ? commands.map((command, index) => (
            <CompletionOptionButton
              key={command.id}
              optionRef={optionRef(index)}
              selected={index === activeIndex}
              onSelect={() => onSelectCommand(command)}
              className="min-h-10 border-b border-border/30 last:border-b-0"
            >
              <span className="flex size-7 shrink-0 items-center justify-center text-foreground/45 [&_svg]:size-[18px] [&_svg]:stroke-[1.75]">
                {commandIcon(command.action)}
              </span>
              <span className="min-w-0 flex-1 truncate">
                <span className="block truncate font-semibold">
                  {command.token}
                  <span className="ml-1.5 font-normal text-foreground/55">{command.label}</span>
                </span>
                <span className="block truncate text-xs text-foreground/55">
                  {command.description || `Run ${command.token} on a live instance`}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {command.targets.some((target) => target.local) && (
                  <span className="rounded bg-primary/10 px-1.5 py-0 text-[10px] font-bold text-primary">
                    this machine
                  </span>
                )}
                <span className="rounded bg-muted/70 px-1.5 py-0 text-[10px] text-muted-foreground">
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
              className="min-h-10 border-b border-border/30 last:border-b-0"
            >
              <Face of={target.face} size="sm" shape="circle" />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold">{target.label}</span>
                <span className="ml-1.5 text-foreground/50">@{target.mention}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {target.local && (
                  <span className="rounded bg-primary/10 px-1.5 py-0 text-[10px] font-bold text-primary">
                    this machine
                  </span>
                )}
                <span className="rounded bg-muted/70 px-1.5 py-0 text-[10px] text-muted-foreground">
                  {target.status}
                </span>
              </span>
            </CompletionOptionButton>
          ))}
    </div>
  );
}
