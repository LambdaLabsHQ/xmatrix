/**
 * Single Source of Truth utility classes for the Editorial Paper Plan Steps Slip
 * and velocity-locked streaming opacity chunks.
 *
 * Strictly follows xMatrix's flat warm-paper slip language (aligned with AskCard,
 * ProblemCard, PullRequestSlip, and blockquote): 10px rounded borderless paper
 * slip, zero drop shadow, zero shaded header band, zero horizontal divider-line
 * grid, zero left vertical accent rail, and hairline-fused nested receipts.
 *
 * Shared verbatim across Flow Read (`TaskPlanCard`), Flow/Page Edit
 * (`BulletListView` / `task-card-dom.ts`), and Static/Public Pages
 * (`page-document-render.ts`) with ZERO new global stylesheet rules.
 */
import type { TaskStepState } from "./task-list-model";

export const STREAM_CHUNK_CLASS =
  "xmatrix-stream-chunk animate-[xmatrix-stream-fade-in_var(--stream-fade-ms,175ms)_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none";

export const TASK_CARD_CLASS =
  "app-paper-card page-task-card mt-2.5 first:mt-0 min-w-0 rounded-[10px] border-0 shadow-none bg-[color-mix(in_oklch,var(--foreground)_3.2%,var(--app-panel-paper,oklch(0.976_0.005_85)))] data-[task-tone=active]:bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_7.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-4 py-3 md:px-[18px] md:py-3.5 data-[collapsed=true]:py-2.5 transition-[background-color] duration-300 ease-out";

export const TASK_HEADER_CLASS =
  "page-task-header mb-2.5 data-[collapsed=true]:mb-0 flex min-h-[22px] items-center justify-between gap-3 bg-transparent select-none";

export const TASK_HEADER_MAIN_CLASS =
  "page-task-header-main flex min-w-0 flex-1 items-center gap-2";

export const TASK_HEADER_ICON_CLASS =
  "page-task-header-icon inline-flex size-3.5 shrink-0 items-center justify-center text-[var(--app-panel-ink-faint,var(--muted-foreground))] data-[state=done]:text-[var(--code-ink-string,oklch(0.45_0.1_145))] data-[state=active]:text-[var(--m-ink-attention,oklch(0.42_0.11_66))]";

export const TASK_HEADER_ACTIVE_DOT_CLASS =
  "page-task-header-dot inline-block size-1.5 rounded-full bg-[var(--m-ink-attention,oklch(0.42_0.11_66))] animate-pulse motion-reduce:animate-none";

export const TASK_HEADER_IDLE_DOT_CLASS =
  "page-task-header-dot inline-block size-[5px] rounded-full bg-[color-mix(in_oklch,var(--foreground)_28%,transparent)]";

export const TASK_HEADER_LABEL_CLASS =
  "page-task-header-label whitespace-nowrap text-[12px] font-medium tracking-[0.01em] text-[var(--app-panel-ink-muted,var(--muted-foreground))] data-[state=active]:text-[var(--m-ink-attention,oklch(0.42_0.11_66))] data-[state=done]:text-[var(--code-ink-string,oklch(0.45_0.1_145))]";

export const TASK_HEADER_PREVIEW_CLASS =
  "page-task-header-preview min-w-0 truncate text-[12px] text-[var(--app-panel-ink-faint,var(--muted-foreground))]";

export const TASK_HEADER_META_CLASS =
  "page-task-header-meta flex shrink-0 items-center gap-2";

export const TASK_PROGRESS_TRACK_CLASS =
  "page-task-progress-track inline-flex h-[2px] w-[36px] md:w-[44px] overflow-hidden rounded-full bg-[color-mix(in_oklch,var(--foreground)_9%,transparent)]";

export const TASK_PROGRESS_FILL_CLASS =
  "page-task-progress-fill h-full rounded-full bg-[color-mix(in_oklch,var(--foreground)_38%,transparent)] transition-[width,background-color] duration-300 ease-out data-[state=active]:bg-[var(--m-ink-attention,oklch(0.42_0.11_66))] data-[state=done]:bg-[var(--code-ink-string,oklch(0.45_0.1_145))]";

export const TASK_COUNTER_CLASS =
  "page-task-counter text-[11.5px] font-medium tabular-nums text-[var(--app-panel-ink-faint,var(--muted-foreground))] data-[state=done]:text-[var(--code-ink-string,oklch(0.45_0.1_145))]";

export const TASK_TOGGLE_CLASS =
  "page-task-toggle -mr-1 inline-flex size-[22px] cursor-pointer items-center justify-center rounded-[6px] border-0 bg-transparent text-[var(--app-panel-ink-faint,var(--muted-foreground))] transition-[background-color,color,transform] duration-150 hover:bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] hover:text-foreground data-[collapsed=true]:-rotate-90";

export const TASK_LIST_CLASS =
  "page-task-list m-0! p-0! list-none! flex flex-col gap-2.5 [&>li.page-task]:m-0! [&>li.page-task]:p-0! [&>li.page-task]:gap-2.5 md:[&>li.page-task]:gap-3 [&>li.page-task+li.page-task]:mt-0! [&>li.page-task>div]:text-[0.94em] [&>li.page-task>div]:leading-[1.6] [&>li.page-task[data-checked=true]>div]:text-[color-mix(in_oklch,var(--foreground)_54%,transparent)] [&>li.page-task[data-checked=true]>div_strong]:font-semibold [&>li.page-task[data-checked=true]>div_strong]:text-[color-mix(in_oklch,var(--foreground)_68%,transparent)] [&>li.page-task[data-step-state=active]>div]:text-foreground [&_div.app-connector-receipt]:mt-2 [&_div.app-connector-receipt]:max-w-none [&_div.app-connector-receipt]:rounded-none [&_div.app-connector-receipt]:bg-transparent [&_div.app-connector-receipt]:px-0 [&_div.app-connector-receipt]:pt-2 [&_div.app-connector-receipt]:pb-0 [&_div.app-connector-receipt]:border-t [&_div.app-connector-receipt]:border-[color-mix(in_oklch,var(--foreground)_7%,transparent)]";

export const TASK_LIST_HAS_ACTIVE_CLASS =
  "[&>li.page-task[data-step-state=pending]>div]:text-[color-mix(in_oklch,var(--foreground)_74%,transparent)]";

export const TASK_SUBLIST_CLASS =
  "page-task-list page-task-sublist mt-1.5! pl-[1.4em]! list-none! [&>li.page-task]:-ml-[1.4em]! [&>li.page-task]:py-0.5 [&>li.page-task>input]:size-[1em]!";

export function taskCheckboxClass(stepState: TaskStepState): string | undefined {
  if (stepState !== "active") return undefined;
  return "[border-width:1.5px]! [border-color:color-mix(in_oklch,var(--m-ink-attention,oklch(0.42_0.11_66))_22%,transparent)]! [border-top-color:var(--m-ink-attention,oklch(0.42_0.11_66))]! [border-right-color:var(--m-ink-attention,oklch(0.42_0.11_66))]! bg-transparent! animate-[page-task-spin_1.15s_linear_infinite] hover:[animation-play-state:paused] motion-reduce:animate-none motion-reduce:[border-color:var(--m-ink-attention,oklch(0.42_0.11_66))]!";
}
