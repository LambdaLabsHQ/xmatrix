"use client";

import type { ReactNode } from "react";
import { BetweenHorizontalEnd, BetweenVerticalEnd, Columns3, MessageSquare, Rows3, Trash2 } from "lucide-react";
import type { ResolvedPos } from "prosemirror-model";
import type { Command, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable } from "prosemirror-tables";
import { PaperPopover } from "@/components/ui/material-surfaces";

export interface TableToolbarCoords {
  readonly left: number;
  readonly top: number;
}

/** A CellSelection has a separate range per cell, with the head cell first.
 * Never treat its first range alone as a single-cell comment target. */
export function commentableTableCell(selection: Selection): boolean {
  const { $from, $to, ranges } = selection;
  const role = $from.parent.type.spec.tableRole;
  return (role === "cell" || role === "header_cell")
    && ranges.length === 1 && $from.sameParent($to) && Boolean($from.parent.textContent.trim());
}

/** Measures the active table's top-left corner relative to `container`, or null outside a table. */
export function measureTableToolbarPosition(
  view: EditorView | null,
  container: HTMLElement | null,
  $pos?: ResolvedPos,
): TableToolbarCoords | null {
  if (!view || view.isDestroyed || !container) return null;
  const resolved = $pos ?? view.state.selection.$from;
  for (let depth = resolved.depth; depth > 0; depth -= 1) {
    if (resolved.node(depth).type.spec.tableRole !== "table") continue;
    const tableDom = view.nodeDOM(resolved.before(depth));
    if (!(tableDom instanceof HTMLElement)) return null;
    const box = container.getBoundingClientRect();
    const tableRect = tableDom.getBoundingClientRect();
    return { left: tableRect.left - box.left, top: tableRect.top - box.top };
  }
  return null;
}

function TableToolButton({
  label,
  disabled,
  onRun,
  children,
}: {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onRun: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={label}
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onRun}
      className="flex size-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}

/**
 * Unified floating table toolbar shared by both Memory (`PageEditor`) and Flow
 * (`LiveBlockEditor`). Floats above the table so it never shifts document layout
 * under the pointer.
 */
export function DocumentTableToolbar({
  position,
  cellComment,
  onRun,
  testId = "page-table-tools",
}: {
  readonly position: TableToolbarCoords;
  readonly cellComment?: { readonly enabled: boolean; readonly onClick: () => void };
  readonly onRun: (command: Command) => void;
  readonly testId?: string;
}) {
  return (
    <div
      className="absolute z-10 w-fit -translate-y-full"
      style={{ left: position.left, top: position.top - 6 }}
    >
      <PaperPopover
        role="toolbar"
        aria-label="Table"
        className="flex items-center"
        data-testid={testId}
      >
        {cellComment && (
          <TableToolButton label="Comment on cell" disabled={!cellComment.enabled} onRun={cellComment.onClick}>
            <MessageSquare />
          </TableToolButton>
        )}
        <TableToolButton label="Add a row below" onRun={() => onRun(addRowAfter)}>
          <BetweenHorizontalEnd />
        </TableToolButton>
        <TableToolButton label="Add a column to the right" onRun={() => onRun(addColumnAfter)}>
          <BetweenVerticalEnd />
        </TableToolButton>
        <TableToolButton label="Delete this row" onRun={() => onRun(deleteRow)}>
          <Rows3 />
        </TableToolButton>
        <TableToolButton label="Delete this column" onRun={() => onRun(deleteColumn)}>
          <Columns3 />
        </TableToolButton>
        <TableToolButton label="Delete the table" onRun={() => onRun(deleteTable)}>
          <Trash2 />
        </TableToolButton>
      </PaperPopover>
    </div>
  );
}
