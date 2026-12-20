"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import type { TimelineItem } from "@/components/dashboard/workspace-shell-message-model";
import { reportClipboardResult, writeSelectionClipboard } from "./selection-clipboard";
import { FOREIGN_EDITOR_UI_SELECTOR } from "./editor-foreign-ui";
import { documentProjection } from "./document-projection";
import { readDocumentWindow } from "./use-document-transactions";
import { isCoEditableFlowRow, readWholeFlowForCopy, serializeFlowBlocksForCopy } from "./document-flow-continuity";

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
  onBeforeSelectAll: () => void,
  history: { readonly hasOlder?: boolean; readonly token?: string | null },
) {
  const { hasOlder, token } = history;
  const [flowAllSelected, setFlowAllSelected] = useState(false);

  useEffect(() => {
    setFlowAllSelected(false);
  }, [channelId]);

  const selectAllFlow = useCallback((): boolean => {
    const hasProse = rows.some((row) => isCoEditableFlowRow(row));
    if (!hasProse) return false;
    onBeforeSelectAll();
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
    let pending: AbortController | undefined;
    const onCopy = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !event.isTrusted) return;
      if (isBypassedTarget(event.target) || isBypassedTarget(document.activeElement)) return;
      const projected = new Map<string, string>();
      for (const embed of container.current?.querySelectorAll("[data-memory-embed]") ?? []) {
        const row = embed.closest<HTMLElement>("[data-timeline-row-id]");
        const id = row?.dataset.timelineRowId;
        if (row && id && !projected.has(id)) projected.set(id, documentProjection(row).text);
      }
      if (hasOlder) {
        // Claim the clipboard synchronously while the browser still has user
        // activation. A rejected or cancelled read must never copy a suffix.
        event.preventDefault();
        event.stopPropagation();
        pending?.abort();
        if (!token || !channelId || !navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
          reportClipboardResult(document, "incomplete");
          return;
        }
        pending = new AbortController();
        const { signal } = pending;
        const copy = async () => {
          const blob = readWholeFlowForCopy(before =>
            readDocumentWindow(channelId, token, undefined, undefined, signal, before), rows, projected)
            .then(text => {
              signal.throwIfAborted();
              return new Blob([text], { type: "text/plain" });
            });
          // The browser can refuse permission before consuming the promise.
          void blob.catch(() => undefined);
          await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
        };
        void copy().then(
          () => { if (!signal.aborted) reportClipboardResult(document, "copied"); },
          () => { if (!signal.aborted) reportClipboardResult(document, "incomplete"); },
        );
        return;
      }
      const text = serializeFlowBlocksForCopy(rows.filter((row) => isCoEditableFlowRow(row)).map(row => ({
        body: projected.get(row.id) ?? row.body, recalledAt: row.recalledAt,
      })));
      if (!text) return;
      reportClipboardResult(document, writeSelectionClipboard(event, text) ? "copied" : "failed");
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("copy", onCopy, true);
    return () => {
      pending?.abort();
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("copy", onCopy, true);
    };
  }, [container, flowAllSelected, rows, hasOlder, channelId, token]);

  return { flowAllSelected, selectAllFlow };
}
