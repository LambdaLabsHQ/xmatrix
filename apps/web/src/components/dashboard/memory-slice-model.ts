import {
  msmAdvanceSliceAfterSave,
  msmBuildSavePayload,
  msmCompactPreviewText,
  msmExtractEditedSlices,
  msmFinalizeSectionSlice,
  msmFindMemoryProseBlockRange,
  msmFormatSectionForSave,
  msmNormalizeMemoryMatchText,
  msmPrepareSectionSlice,
  msmReconcileSlice,
  msmResolveDiffFocusTexts,
  msmStripRedundantLeadingHeading,
} from "#mbt/memory_selection";
import { memorySliceFocusWindow } from "@xmatrix/core-mbt";
import { pageBlocks, pageSection, type PageEditGlimpse, type PageRichDiffEntry } from "@xmatrix/protocol";

/** Maximum initial live slices rendered inside a single PageEditCard before "+N more". */
export const MAX_VISIBLE_EDIT_SLICES = 3;

export interface MemorySliceOptions {
  /** Plain-text snippets from changed/added lines (e.g. from PageEditCard glimpses) to center the slice. */
  readonly focusTexts?: readonly string[];
  /** Allows slicing the depth-0 preamble before the first heading when `blockId === ""`. */
  readonly allowPreamble?: boolean;
  /** Hard cap on visible prose blocks inside the slice. */
  readonly maxBlocks?: number;
  /** Surrounding context blocks before/after focused blocks. */
  readonly contextBlocks?: number;
}

export interface MemorySectionSlice {
  /** Target section slug (`null` only for depth-0 preamble before the first heading). */
  readonly sectionId: string | null;
  readonly sectionTitle: string | null;
  readonly headingLine: string | null;
  /** Whether `editableMarkdown` starts at the section heading line (`sliceStart === sectionStart`). */
  readonly headingIncludedInEdit: boolean;
  /** Markdown rendered inside the Flow slice body. */
  readonly markdown: string;
  /** Exact source substring (`body.slice(sliceStart, sliceEnd)`) opened for lossless in-place editing. */
  readonly editableMarkdown: string;
  /** Character range of the enclosing `pageSection` (or preamble) in the full page body. */
  readonly sectionStart: number;
  readonly sectionEnd: number;
  /** Exact character range `[sliceStart, sliceEnd)` in the full page body represented by this slice. */
  readonly sliceStart: number;
  readonly sliceEnd: number;
  /** Number of prose blocks in this section omitted above the focused slice. */
  readonly omittedBefore: number;
  /** Number of prose blocks in this section omitted below the focused slice. */
  readonly omittedAfter: number;
  /** True when the Memory page has content outside this slice (other sections or omitted blocks). */
  readonly isPartialPage: boolean;
  /** True when the matched section contains only a heading with no body blocks. */
  readonly isEmptyBody: boolean;
}

export interface EditedMemorySliceTarget {
  readonly blockId: string;
  readonly sectionTitle: string | null;
  readonly focusTexts: readonly string[];
  readonly hasNonRemoval: boolean;
}

type MbtSliceShape = {
  readonly sectionId?: string;
  readonly sectionTitle?: string;
  readonly headingLine?: string;
  readonly headingIncludedInEdit: boolean;
  readonly markdown: string;
  readonly editableMarkdown: string;
  readonly sectionStart: number;
  readonly sectionEnd: number;
  readonly sliceStart: number;
  readonly sliceEnd: number;
  readonly omittedBefore: number;
  readonly omittedAfter: number;
  readonly isPartialPage: boolean;
  readonly isEmptyBody: boolean;
};

function toMbtSlice(slice: MemorySectionSlice): MbtSliceShape {
  return {
    ...slice,
    sectionId: slice.sectionId ?? undefined,
    sectionTitle: slice.sectionTitle ?? undefined,
    headingLine: slice.headingLine ?? undefined,
  };
}

function fromMbtSlice(slice: MbtSliceShape): MemorySectionSlice {
  return {
    ...slice,
    sectionId: slice.sectionId ?? null,
    sectionTitle: slice.sectionTitle ?? null,
    headingLine: slice.headingLine ?? null,
  };
}

/** Normalizes Markdown prose or rendered text into a lowercase plain-text comparison string. */
export function normalizeMemoryMatchText(text: string): string {
  return msmNormalizeMemoryMatchText(text);
}

/**
 * Locates the exact Markdown block span `[start, end)` inside `markdown` matching `queryText`,
 * so clicking a diff block inside a multi-block slice maps the caret into that exact block.
 */
export function findMemoryProseBlockRange(
  markdown: string,
  queryText: string,
): { readonly start: number; readonly end: number } | null {
  const found = msmFindMemoryProseBlockRange(markdown, queryText);
  return found ? { start: found.start, end: found.end } : null;
}

/**
 * Extracts focus snippets from rich diff entries for a target section (`targetSectionId` or `null`
 * for preamble).
 */
export function resolveMemoryDiffFocusTexts(
  entries: readonly PageRichDiffEntry[],
  targetSectionId: string | null,
  clickedEntryIndex?: number | null,
): readonly string[] | undefined {
  const res = msmResolveDiffFocusTexts(
    entries.map((e) => ({ blockId: e.blockId, kind: e.kind, plainText: e.plainText })),
    targetSectionId !== null,
    targetSectionId ?? "",
    typeof clickedEntryIndex === "number",
    typeof clickedEntryIndex === "number" ? clickedEntryIndex : -1,
  );
  return res.length > 0 ? res : undefined;
}

/**
 * Extracts a strictly scoped, bounded Memory section slice.
 *
 * Unlike legacy whole-page fallback, this function NEVER returns the entire page body when
 * `blockId` is null, empty (without `allowPreamble`), or missing from the document.
 * Long sections are bounded through Z3-proved `memorySliceFocusWindow`, preserving exact
 * character offsets `[sliceStart, sliceEnd)` inside `[sectionStart, sectionEnd)` for lossless saving.
 */
export function extractMemorySectionSlice(
  body: string,
  blockId: string | null,
  options?: MemorySliceOptions,
): MemorySectionSlice | null {
  if (blockId === null) return null;
  if (blockId === "" && !options?.allowPreamble) return null;

  const blocks = pageBlocks(body);
  const focusTexts = options?.focusTexts ? [...options.focusTexts] : [];
  const hasMaxBlocks = options?.maxBlocks !== undefined;
  const maxBlocks = options?.maxBlocks ?? 0;
  const hasContextBlocks = options?.contextBlocks !== undefined;
  const contextBlocks = options?.contextBlocks ?? 0;

  if (blockId === "") {
    const preamble = blocks.find((block) => block.id === "" && block.depth === 0);
    if (!preamble) return null;
    const prep = msmPrepareSectionSlice(
      body,
      true,
      "",
      "",
      0,
      preamble.start,
      preamble.end,
      preamble.start,
      preamble.end,
      focusTexts,
      hasMaxBlocks,
      maxBlocks,
      hasContextBlocks,
      contextBlocks,
    );
    if (!prep.ready) return null;
    const win = memorySliceFocusWindow({
      blockCount: prep.blockCount,
      focusStart: prep.focusStart,
      focusEnd: prep.focusEnd,
      contextBlocks: prep.contextBlocks,
      maxBlocks: prep.maxBlocks,
    });
    return fromMbtSlice(
      msmFinalizeSectionSlice(
        body,
        true,
        "",
        "",
        preamble.start,
        preamble.start,
        preamble.end,
        undefined,
        prep.proseBlocks,
        win.startBlock,
        win.endBlock,
        win.omittedBefore,
        win.omittedAfter,
      ),
    );
  }

  const block = blocks.find((candidate) => candidate.id === blockId);
  const section = pageSection(body, blockId);
  if (!block || !section) return null;

  const prep = msmPrepareSectionSlice(
    body,
    false,
    block.id,
    block.title,
    block.depth,
    block.start,
    block.end,
    section.start,
    section.end,
    focusTexts,
    hasMaxBlocks,
    maxBlocks,
    hasContextBlocks,
    contextBlocks,
  );
  if (prep.isEmptyBody && prep.emptySlice) {
    return fromMbtSlice(prep.emptySlice);
  }
  const win = memorySliceFocusWindow({
    blockCount: prep.blockCount,
    focusStart: prep.focusStart,
    focusEnd: prep.focusEnd,
    contextBlocks: prep.contextBlocks,
    maxBlocks: prep.maxBlocks,
  });
  return fromMbtSlice(
    msmFinalizeSectionSlice(
      body,
      false,
      block.id,
      block.title,
      block.start,
      section.start,
      section.end,
      prep.headingLine,
      prep.proseBlocks,
      win.startBlock,
      win.endBlock,
      win.omittedBefore,
      win.omittedAfter,
    ),
  );
}

/**
 * Guarantees a section edit retains its heading line so `PUT /pages/:pageId`
 * section replacement succeeds even if the author edits only the prose lines.
 */
export function formatMemorySectionForSave(headingLine: string | null, editedText: string): string {
  return msmFormatSectionForSave(headingLine ?? undefined, editedText);
}

/**
 * Reconstructs the lossless `PUT /pages/:pageId` payload for an in-place edit of a scoped slice.
 */
export function buildMemorySliceSavePayload(
  pageBody: string,
  slice: MemorySectionSlice,
  editedText: string,
): { readonly sectionId?: string; readonly body: string } {
  const res = msmBuildSavePayload(pageBody, toMbtSlice(slice), editedText);
  return res.sectionId !== undefined ? { sectionId: res.sectionId, body: res.body } : { body: res.body };
}

/**
 * Computes both the `PUT /pages/:pageId` payload and the updated local `(nextPageBody, nextSlice)`.
 */
export function advanceMemorySliceAfterSave(
  pageBody: string,
  slice: MemorySectionSlice,
  editedText: string,
): {
  readonly payload: { readonly sectionId?: string; readonly body: string };
  readonly nextPageBody: string;
  readonly nextSlice: MemorySectionSlice;
} {
  const res = msmAdvanceSliceAfterSave(pageBody, toMbtSlice(slice), editedText);
  return {
    payload:
      res.payload.sectionId !== undefined
        ? { sectionId: res.payload.sectionId, body: res.payload.body }
        : { body: res.payload.body },
    nextPageBody: res.nextPageBody,
    nextSlice: fromMbtSlice(res.nextSlice),
  };
}

/**
 * Re-anchors `nextSlice` against an authoritative `serverBody` returned by `PUT /pages/:pageId`.
 */
export function reconcileMemorySliceAgainstServerBody(
  serverBody: string,
  expectedPageBody: string,
  nextSlice: MemorySectionSlice,
): MemorySectionSlice | null {
  const sec = nextSlice.sectionId && serverBody !== expectedPageBody
    ? pageSection(serverBody, nextSlice.sectionId)
    : null;
  const res = msmReconcileSlice(
    serverBody,
    expectedPageBody,
    toMbtSlice(nextSlice),
    Boolean(sec),
    sec?.start ?? 0,
    sec?.end ?? 0,
  );
  return res ? fromMbtSlice(res) : null;
}

/**
 * Groups `PageEditGlimpse[]` by section `blockId` in page order.
 */
export function extractEditedMemorySlices(
  glimpses: readonly (PageEditGlimpse | PageRichDiffEntry)[],
): EditedMemorySliceTarget[] {
  const mbtInput = glimpses.map((glimpse) => {
    const lineText = glimpse.kind === "removed"
      ? ""
      : "plainText" in glimpse
        ? glimpse.plainText
        : glimpse.segments
          .filter((segment) => segment.change !== "removed")
          .map((segment) => segment.text)
          .join("");
    return {
      blockId: glimpse.blockId,
      section: glimpse.section || "",
      kind: glimpse.kind,
      lineText,
    };
  });
  return msmExtractEditedSlices(mbtInput).map((entry) => ({
    blockId: entry.blockId,
    sectionTitle: entry.sectionTitle ?? null,
    focusTexts: [...entry.focusTexts],
    hasNonRemoval: entry.hasNonRemoval,
  }));
}

/**
 * Drops a leading Markdown heading in display mode when the window header already
 * renders the exact same page title or section heading, preserving the raw heading for edits.
 */
export function stripRedundantLeadingHeading(
  markdown: string,
  pageTitle: string,
  sectionTitle: string | null,
): string {
  return msmStripRedundantLeadingHeading(markdown, pageTitle, sectionTitle ?? undefined);
}

export interface MemorySliceSaveQueue {
  /** Serializes saves one at a time, coalescing intermediate drafts into the latest queued draft. */
  enqueue(draft: string): Promise<void>;
  /** True while a save is running or another draft is queued behind it. */
  readonly busy: boolean;
  /** True when a newer draft is queued behind the currently running save. */
  readonly hasPending: boolean;
}

/**
 * Single-in-flight coalescing FIFO queue for Memory slice inline edits:
 * prevents concurrent pause + blur saves from racing with the same `headRevision`
 * or clearing optimistic UI state prematurely before the latest draft settles.
 */
export function createMemorySliceSaveQueue(
  execute: (draft: string) => Promise<void>,
): MemorySliceSaveQueue {
  let active = false;
  let pending: {
    draft: string;
    waiters: Array<{ resolve: () => void; reject: (error: unknown) => void }>;
  } | null = null;

  const drainNext = () => {
    const next = pending;
    if (!next) {
      active = false;
      return;
    }
    pending = null;
    void execute(next.draft).then(
      () => {
        for (const waiter of next.waiters) waiter.resolve();
        drainNext();
      },
      (error: unknown) => {
        for (const waiter of next.waiters) waiter.reject(error);
        drainNext();
      },
    );
  };

  return {
    get busy() {
      return active || pending !== null;
    },
    get hasPending() {
      return pending !== null;
    },
    enqueue(draft: string): Promise<void> {
      if (!active) {
        active = true;
        return new Promise<void>((resolve, reject) => {
          void execute(draft).then(
            () => {
              resolve();
              drainNext();
            },
            (error: unknown) => {
              reject(error);
              drainNext();
            },
          );
        });
      }
      return new Promise<void>((resolve, reject) => {
        if (pending) {
          pending.draft = draft;
          pending.waiters.push({ resolve, reject });
        } else {
          pending = { draft, waiters: [{ resolve, reject }] };
        }
      });
    },
  };
}

/**
 * Produces a concise plain-text preview for resting Memory transclusions inside
 * a Flow so embedded `page:<id>#<section>` slices stay 1–2 lines tall until
 * expanded or clicked to edit.
 */
export function compactMemoryPreviewText(markdown: string): {
  readonly text: string;
  readonly truncated: boolean;
} {
  const res = msmCompactPreviewText(markdown);
  return { text: res.text, truncated: res.truncated };
}
