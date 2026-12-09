"use client";

import { useCallback, useEffect, useState } from "react";
import type { TimelineItem } from "@/components/dashboard/workspace-shell-message-model";
import { isCoEditableFlowRow, serializeFlowBlocksForCopy } from "./document-flow-continuity";

/**
 * Coordinates escalating `Mod-a` whole-Flow selection across prose blocks:
 * once active, highlights co-editable rows (`data-flow-all-selected`), serves
 * clean joined Markdown on `Cmd/Ctrl+C`, and clears on Escape or pointer click.
 */
export function useFlowAllSelection(
  rows: readonly TimelineItem[],
  channelId: string | null | undefined,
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
      if (event.key === "Escape") {
        event.preventDefault();
        setFlowAllSelected(false);
      }
    };
    const onPointerDown = () => setFlowAllSelected(false);
    const onCopy = (event: ClipboardEvent) => {
      const text = serializeFlowBlocksForCopy(rows.filter((row) => isCoEditableFlowRow(row)));
      if (!text || !event.clipboardData) return;
      event.preventDefault();
      event.clipboardData.setData("text/plain", text);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("copy", onCopy, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("copy", onCopy, true);
    };
  }, [flowAllSelected, rows]);

  return { flowAllSelected, selectAllFlow };
}
