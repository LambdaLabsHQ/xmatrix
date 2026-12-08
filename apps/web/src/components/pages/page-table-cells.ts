import { tableCellIsShort } from "@xmatrix/core-mbt";

/**
 * A table's columns fit what they hold, so a long cell would squeeze its
 * short neighbours until "10/28 三" or "16:00 租板" broke in two. A cell
 * about as wide as a date or a time keeps to one line; longer cells wrap.
 * CJK characters count double, as they are drawn about twice as wide.
 *
 * Backed by the Z3-proved MoonBit classifier `table_cell_is_short_codes`
 * in `packages/core-mbt/mbt/table_scroll_and_cursor.mbt` so Channel view,
 * Channel edit, Page live editor, Page static render, and Public Page all
 * share one identical classification rule.
 */
export function isShortCell(text: string): boolean {
  return tableCellIsShort(text);
}

export const SHORT_CELL_CLASS = "page-cell-short";

/** The same for a page drawn without the editor. */
export function markShortCells(target: HTMLElement) {
  for (const cell of target.querySelectorAll("td, th")) {
    if (isShortCell(cell.textContent ?? "")) cell.classList.add(SHORT_CELL_CLASS);
  }
}
