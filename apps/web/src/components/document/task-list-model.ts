/**
 * Pure shared model for rendering GFM task checklists as structured Plan Steps
 * cards identically across Flow Read, Flow Edit, and Memory Pages.
 *
 * Zero React / DOM / ProseMirror imports so it can be shared by React renderers,
 * ProseMirror NodeViews, static DOM serializers, and Node unit tests.
 */

export type TaskStepState = "done" | "active" | "pending";

export interface TaskListSummary {
  /** True when the list is a non-empty pure GFM task list (every direct item has boolean `checked`). */
  readonly isTaskList: boolean;
  /** Total number of direct task items in this list (`0` when not a task list). */
  readonly total: number;
  /** Number of checked direct task items. */
  readonly completed: number;
  /** Index of the currently executing step while an Agent is actively working on this block, or `null`. */
  readonly activeIndex: number | null;
  /** True when every task item in this list is checked. */
  readonly allCompleted: boolean;
  /** Integer percentage in `[0, 100]` for the header progress bar. */
  readonly progressPercent: number;
  /** Show the compact progress header strip for top-level multi-step plans (`>= 2` items). */
  readonly showHeader: boolean;
}

export interface SummarizeTaskItemsOptions {
  /** True when a live Agent is actively working on the enclosing document block. */
  readonly liveWorking?: boolean;
  /** Explicit unchecked item index to highlight as active (e.g., where the Agent caret sits). */
  readonly preferredActiveIndex?: number | null;
  /** True when this task list is nested inside another list item (suppresses nested card/header chrome). */
  readonly nested?: boolean;
}

/** Summarizes a `bullet_list`'s direct `list_item` checked attributes into a deterministic plan card state. */
export function summarizeTaskItems(
  checkedStates: readonly (boolean | null)[],
  options?: SummarizeTaskItemsOptions,
): TaskListSummary {
  const total = checkedStates.length;
  if (total === 0 || !checkedStates.every((value) => value === true || value === false)) {
    return {
      isTaskList: false,
      total: 0,
      completed: 0,
      activeIndex: null,
      allCompleted: false,
      progressPercent: 0,
      showHeader: false,
    };
  }

  let completed = 0;
  let firstUnchecked = -1;
  for (let i = 0; i < total; i += 1) {
    if (checkedStates[i] === true) {
      completed += 1;
    } else if (firstUnchecked === -1) {
      firstUnchecked = i;
    }
  }

  const allCompleted = completed === total;
  let activeIndex: number | null = null;
  if (!allCompleted && options?.liveWorking) {
    const preferred = options.preferredActiveIndex;
    if (
      typeof preferred === "number"
      && preferred >= 0
      && preferred < total
      && checkedStates[preferred] === false
    ) {
      activeIndex = preferred;
    } else if (firstUnchecked >= 0) {
      activeIndex = firstUnchecked;
    }
  }

  return {
    isTaskList: true,
    total,
    completed,
    activeIndex,
    allCompleted,
    progressPercent: Math.round((completed / total) * 100),
    showHeader: !options?.nested && total >= 2,
  };
}

/** Resolves the visual step state (`done` | `active` | `pending`) of one task row. */
export function resolveTaskStepState(
  checked: boolean,
  index: number,
  activeIndex: number | null,
): TaskStepState {
  if (checked) return "done";
  return activeIndex !== null && index === activeIndex ? "active" : "pending";
}

/** Header visual tone shared between Read React cards, Edit NodeViews, and static Pages. */
export function resolveTaskHeaderTone(summary: TaskListSummary): "done" | "active" | "idle" {
  if (summary.allCompleted) return "done";
  if (summary.activeIndex !== null) return "active";
  return "idle";
}

/** Concise editorial header label matching xMatrix's existing `Memory read` / `Started` chrome vocabulary. */
export function formatTaskHeaderLabel(summary: TaskListSummary): string {
  if (summary.allCompleted) return "Completed";
  if (summary.activeIndex !== null) return "In progress";
  return "Tasks";
}

/** Compact fraction counter rendered in tabular numerals (e.g. `1 / 4`). */
export function formatTaskFraction(summary: TaskListSummary): string {
  return `${summary.completed}/${summary.total}`;
}

export interface LiveTaskCursorEntry {
  readonly live?: boolean;
  readonly actorKind?: "agent" | "user";
  readonly editEndOffset?: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}

export interface LiveTaskCursorSignal {
  readonly liveWorking: boolean;
  /**
   * Explicit mid-block character offset (`0 <= offset < blockLength`) of a live
   * agent cursor, or `null` when absent or parked at the block tail.
   */
  readonly focusedAgentOffset: number | null;
}

/**
 * Derives whether a live Agent is working on a block and, if it is editing a
 * specific mid-block position (strictly before `blockLength`), that offset.
 * Default block-tail cursors (`offset >= blockLength` or omitted) stay `null`
 * so `summarizeTaskItems` highlights the first unchecked step rather than the
 * last item in the list.
 */
export function resolveLiveTaskCursorSignal(
  entries: readonly LiveTaskCursorEntry[],
  blockLength: number,
): LiveTaskCursorSignal {
  let liveWorking = false;
  let focusedAgentOffset: number | null = null;
  for (const entry of entries) {
    if (entry.live !== true || entry.actorKind !== "agent") continue;
    liveWorking = true;
    if (focusedAgentOffset !== null || blockLength <= 0) continue;
    const explicitOffset =
      typeof entry.editEndOffset === "number"
        ? entry.editEndOffset
        : typeof entry.selectionEnd === "number"
          ? entry.selectionEnd
          : typeof entry.selectionStart === "number"
            ? entry.selectionStart
            : undefined;
    if (typeof explicitOffset === "number" && explicitOffset >= 0 && explicitOffset < blockLength) {
      focusedAgentOffset = explicitOffset;
    }
  }
  return { liveWorking, focusedAgentOffset };
}

export interface TaskItemPosRange {
  readonly start: number;
  readonly end: number;
}

/** Maps a ProseMirror position inside a task list to its direct item index, or `null`. */
export function findFocusedTaskItemIndex(
  itemRanges: readonly TaskItemPosRange[],
  focusedPos: number | null,
): number | null {
  if (focusedPos === null) return null;
  for (let i = 0; i < itemRanges.length; i += 1) {
    const range = itemRanges[i]!;
    if (focusedPos >= range.start && focusedPos <= range.end) {
      return i;
    }
  }
  return null;
}
