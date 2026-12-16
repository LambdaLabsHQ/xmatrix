/**
 * Single Source of Truth for live-document block pitch, row padding, tail trigger,
 * and editor placeholder typography across Flow (Read / Resting / Live Edit / Insert / Tail)
 * and Memory Pages (`.page-document`: 15px, line-height 1.65, 8px paragraph rhythm).
 *
 * By construction, none of these constants accept author identity,
 * continuation flags, focus state, or editor hydration state — eliminating
 * speaker-switch and Read-vs-Edit spacing drift structurally.
 */

/** Uniform vertical padding for every document block row and live slot:
    `pb-0.5` (2px) + `pt-1` (4px) + `.rich-message` `mt-0.5` (2px) = `8px`,
    matching `.page-document` and intra-block paragraph rhythm identically. */
export const DOCUMENT_BLOCK_ROW_PADDING_CLASS = "pt-1 pb-0.5";

/** Tail click-to-write trigger top padding:
    `pb-0.5` (2px on previous row) + `pt-1.5` (6px) = `8px`,
    yielding strictly 0px vertical shift when swapping into `document-tail-slot`. */
export const DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS = "pt-1.5";

/** Shared quiet placeholder text rhythm inside `document-tail-trigger`. */
export const DOCUMENT_TAIL_TRIGGER_TEXT_CLASS =
  "app-document-placeholder block min-w-0 flex-1 text-[15px] leading-[1.65] text-muted-foreground/45 select-none";

/** Mobile/touch attach icon beside the tail trigger: 32px hit area with `-my-1`
    (effective layout height 24px <= 24.75px text line box) so hit-target chrome
    stays decoupled from text line-box geometry (0px vertical bleed). */
export const DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS =
  "-my-1 -mr-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground/50 transition-colors hover:bg-muted/60 hover:text-foreground";

/** Shared empty-block placeholder overlay inside `LiveBlockEditor`, matching
    `RICH_MESSAGE_CLASS_NAME` (`mt-0.5 text-[15px] leading-[1.65]`). */
export const DOCUMENT_EDITOR_PLACEHOLDER_CLASS =
  "app-document-placeholder pointer-events-none absolute inset-x-0 top-0 mt-0.5 text-[15px] leading-[1.65] text-muted-foreground/45 select-none";
