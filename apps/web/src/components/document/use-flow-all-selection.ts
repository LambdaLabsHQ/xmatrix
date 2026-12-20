"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import type { TimelineItem } from "@/components/dashboard/workspace-shell-message-model";
import { reportClipboardResult, writeSelectionClipboard } from "./selection-clipboard";
import { FOREIGN_EDITOR_UI_SELECTOR } from "./editor-foreign-ui";
import { documentProjection } from "./document-projection";
import { isCoEditableFlowRow, serializeFlowBlocksForCopy } from "./document-flow-continuity";

const FLOW_ALL_BYPASS_SELECTOR =
  `input, textarea, select, [role='dialog'], [role='alertdialog'], ${FOREIGN_EDITOR_UI_SELECTOR}`;

function isBypassedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  const el = target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement;
  return Boolean(el?.closest(FLOW_ALL_BYPASS_SELECTOR));
}

/**
 * Coordinates escalating `Mod-a` whole-Flow selection across prose blocks:
 * once active, highlights co-editable rows (`data-flow-all-selected`), serves
 * clean joined Markdown on `Cmd/Ctrl+C`, and clears on Escape or pointer click.
 */
export function useFlowAllSelection(
  rows: readonly TimelineItem[],
  channelId: string | null | undefined,
  container: RefObject<HTMLElement | null>,
  onBeforeSelectAll?: () => void,
) {
  const [flowAllSelected, setFlowAllSelected] = useState(false);

  useEffect(() => {
    setFlowAllSelected(false);
  }, [channelId]);

  const selectAllFlow = useCallback((): boolean => {
    const hasProse = rows.some((row) => isCoEditableFlowRow(row));
    if (!hasProse) return false;
    onBeforeSelectAll?.();
    setFlowAllSelected(true);
    return true;
  }, [onBeforeSelectAll, rows]);

  useEffect(() => {
    if (!flowAllSelected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isBypassedTarget(event.target) || isBypassedTarget(document.activeElement)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setFlowAllSelected(false);
      }
    };
    const onPointerDown = () => setFlowAllSelected(false);
    const onCopy = (event: ClipboardEvent) => {
      if (isBypassedTarget(event.target) || isBypassedTarget(document.activeElement)) return;
      const projected = new Map<string, string>();
      for (const embed of container.current?.querySelectorAll("[data-memory-embed]") ?? []) {
        const row = embed.closest<HTMLElement>("[data-timeline-row-id]");
        const id = row?.dataset.timelineRowId;
        if (row && id && !projected.has(id)) projected.set(id, documentProjection(row).text);
      }
      const text = serializeFlowBlocksForCopy(rows.filter((row) => isCoEditableFlowRow(row)).map(row => ({
        body: projected.get(row.id) ?? row.body, recalledAt: row.recalledAt,
      })));
      if (!text || event.defaultPrevented || !event.isTrusted) return;
      reportClipboardResult(document, writeSelectionClipboard(event, text) ? "copied" : "failed");
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("copy", onCopy, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("copy", onCopy, true);
    };
  }, [container, flowAllSelected, rows]);

  return { flowAllSelected, selectAllFlow };
}
