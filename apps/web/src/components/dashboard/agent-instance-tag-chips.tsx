"use client";

/* The live instance's tags.
 *
 * When `onSelectTagOption` is wired (Collaborators rail & mobile sheet),
 * clicking an editable `model` or `effort` chip opens a warm borderless
 * `PaperPopover` directly beside the chip and declaratively reconciles the
 * attribute — updating the live instance AND rewriting its expression in place
 * at its birthplace in the document (zero imperative `/model` or `/effort`
 * commands appended to the Channel).
 *
 * Queued next-turn switches (`pendingModel` / `pendingEffort`) read straight
 * from the instance presentation and show `current → next` on the tag until
 * the turn boundary clears them.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2 } from "lucide-react";
import type { SerializedAgentInstance } from "@xmatrix/protocol";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";
import {
  agentInstancePendingTagValue,
  agentInstanceTagEdits,
  agentInstanceTagPrefillCommand,
  type AgentInstanceTagEdit,
} from "./agent-instance-tag-edits";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { StatusChipBadge, type StatusChip } from "./workspace-shell-recovered";

export interface AgentInstanceTagSelection {
  readonly chipId: "model" | "effort";
  readonly value: string;
}

const POPOVER_MAX_WIDTH = 260;

export function AgentInstanceTagChips({
  instance,
  chips,
  mention,
  onSelectTagOption,
  onPrefillCommand,
  onAfterPrefill,
}: {
  instance: SerializedAgentInstance;
  chips: StatusChip[];
  /** `@agent:<n>`, the address the instance carries in this Channel. */
  mention?: string;
  /**
   * Declarative reconciler callback: updates `model` / `effort` on the live
   * instance and rewrites its birthplace expression in place in the document.
   */
  onSelectTagOption?: (selection: AgentInstanceTagSelection) => void | Promise<void>;
  /** Legacy fallback only when `onSelectTagOption` is not supplied. */
  onPrefillCommand?: (commandPrefix: string) => void;
  onAfterPrefill?: () => void;
}) {
  const declarativeMode = Boolean(onSelectTagOption);
  const editable = declarativeMode || Boolean(mention && onPrefillCommand);
  const edits = useMemo(
    () => (editable ? agentInstanceTagEdits(instance) : []),
    [editable, instance],
  );

  const [openChipId, setOpenChipId] = useState<"model" | "effort" | null>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [savingValue, setSavingValue] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const triggerRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverPosition, setPopoverPosition] = useState<{ left: number; top: number } | null>(null);

  const openEdit: AgentInstanceTagEdit | undefined = openChipId
    ? edits.find((candidate) => candidate.chipId === openChipId)
    : undefined;

  useEffect(() => {
    setOpenChipId(null);
    setErrorMessage(null);
    setSavingValue(null);
  }, [instance.id]);

  useEffect(() => {
    if (!openChipId) return;
    return listenForOverlayDismissal(
      (event) => {
        const target = event.target;
        if (!(target instanceof Node)) {
          setOpenChipId(null);
          return;
        }
        if (popoverRef.current?.contains(target)) return;
        const trigger = triggerRefs.current.get(openChipId);
        if (trigger?.contains(target)) return;
        setOpenChipId(null);
      },
      () => setOpenChipId(null),
    );
  }, [openChipId]);

  useLayoutEffect(() => {
    if (!openChipId || !anchorRect || !popoverRef.current || typeof window === "undefined") {
      setPopoverPosition(null);
      return;
    }
    const width = Math.min(popoverRef.current.offsetWidth || POPOVER_MAX_WIDTH, window.innerWidth - 16);
    const height = popoverRef.current.offsetHeight || 160;
    const left = Math.max(8, Math.min(anchorRect.left, window.innerWidth - width - 8));
    const fitsBelow = anchorRect.bottom + 6 + height <= window.innerHeight - 8;
    const top = fitsBelow
      ? anchorRect.bottom + 6
      : Math.max(8, anchorRect.top - height - 6);
    setPopoverPosition({ left, top });
  }, [openChipId, anchorRect, openEdit?.options.length, errorMessage]);

  const selectOption = async (chipId: "model" | "effort", value: string) => {
    if (!onSelectTagOption || savingValue) return;
    setSavingValue(value);
    setErrorMessage(null);
    try {
      await onSelectTagOption({ chipId, value });
      setOpenChipId(null);
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message.trim() ? error.message.trim() : `Couldn't update ${chipId}`);
    } finally {
      setSavingValue(null);
    }
  };

  return (
    <>
      {chips.map((chip) => {
        const edit = edits.find((candidate) => candidate.chipId === chip.id);
        const isDeclarativeChip = declarativeMode && edit && (edit.chipId === "model" || edit.chipId === "effort");
        const prefill = !declarativeMode && mention && edit ? agentInstanceTagPrefillCommand(mention, edit) : undefined;
        const pending = agentInstancePendingTagValue(instance, chip.id);
        const expanded = isDeclarativeChip ? openChipId === edit.chipId : undefined;

        const badge = (
          <StatusChipBadge
            chip={chip}
            pending={pending?.label}
            expanded={expanded}
            {...(isDeclarativeChip
              ? {
                  onToggleEditor: () => {
                    const nextId = edit.chipId as "model" | "effort";
                    setErrorMessage(null);
                    if (openChipId === nextId) {
                      setOpenChipId(null);
                      return;
                    }
                    const triggerEl = triggerRefs.current.get(nextId);
                    setAnchorRect(triggerEl ? triggerEl.getBoundingClientRect() : null);
                    setOpenChipId(nextId);
                  },
                }
              : prefill && onPrefillCommand
                ? {
                    onToggleEditor: () => {
                      onPrefillCommand(prefill);
                      onAfterPrefill?.();
                    },
                  }
                : {})}
          />
        );

        if (!isDeclarativeChip) {
          return <span key={chip.id} className="inline-flex">{badge}</span>;
        }

        return (
          <span
            key={chip.id}
            ref={(node) => {
              if (node) triggerRefs.current.set(edit.chipId, node);
              else triggerRefs.current.delete(edit.chipId);
            }}
            className="inline-flex"
            data-agent-tag-chip={edit.chipId}
          >
            {badge}
          </span>
        );
      })}
      {openChipId && openEdit && anchorRect && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              data-agent-tag-selector-popover={openChipId}
              className="xmatrix-app fixed z-[var(--z-popover,60)]"
              style={{
                left: popoverPosition?.left ?? anchorRect.left,
                top: popoverPosition?.top ?? anchorRect.bottom + 6,
                visibility: popoverPosition ? "visible" : "hidden",
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <PaperPopover
                role="listbox"
                aria-label={`Select ${openEdit.label.toLowerCase()}`}
                className="max-h-72 w-[min(16rem,calc(100vw-16px))] overflow-y-auto p-1 text-left text-xs"
              >
                <div className="px-2 py-1 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground/80">
                  {openEdit.chipId === "model" ? "Model" : "Effort"}
                </div>
                <div className="space-y-0.5">
                  {openEdit.options.map((option) => {
                    const pending = agentInstancePendingTagValue(instance, openEdit.chipId);
                    const effectiveCurrent = (pending?.raw ?? openEdit.current ?? "").trim().toLowerCase();
                    const isSelected = effectiveCurrent !== "" && effectiveCurrent === option.value.trim().toLowerCase();
                    const isSaving = savingValue === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-agent-tag-option={option.value}
                        disabled={Boolean(savingValue)}
                        onClick={() => {
                          if (isSelected) {
                            setOpenChipId(null);
                            return;
                          }
                          void selectOption(openChipId, option.value);
                        }}
                        className={cn(
                          "flex w-full items-start gap-2 rounded-[7px] px-2 py-1.5 text-left transition-colors hover:bg-foreground/[0.055] focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60",
                          isSelected && "bg-foreground/[0.045] font-medium text-foreground",
                        )}
                      >
                        <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
                          {isSaving ? (
                            <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
                          ) : isSelected ? (
                            <Check className="size-3 text-foreground" aria-hidden="true" />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] leading-4 text-foreground">
                            {option.label}
                          </span>
                          {option.description ? (
                            <span className="block truncate text-[10.5px] leading-4 text-muted-foreground">
                              {option.description}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {errorMessage ? (
                  <p role="alert" className="mt-1 px-2 py-1 text-[11px] leading-4 text-destructive">
                    {errorMessage}
                  </p>
                ) : null}
              </PaperPopover>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
