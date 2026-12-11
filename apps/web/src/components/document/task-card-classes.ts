/**
 * Single Source of Truth utility classes for the Editorial Plan Steps Card
 * and velocity-locked streaming opacity chunks.
 *
 * Shared verbatim across Flow Read (`TaskPlanCard`), Flow/Page Edit
 * (`BulletListView` / `task-card-dom.ts`), and Static/Public Pages
 * (`page-document-render.ts`) with ZERO new global stylesheet rules.
 */
import type { TaskStepState } from "./task-list-model";

export const STREAM_CHUNK_CLASS =
  "xmatrix-stream-chunk animate-[xmatrix-stream-fade-in_var(--stream-fade-ms,175ms)_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none";

export const TASK_CARD_CLASS =
  "page-task-card mt-2.5 first:mt-0 overflow-hidden rounded-[12px] [border:1px_solid_color-mix(in_oklch,var(--foreground)_9%,transparent)] dark:[border:1px_solid_color-mix(in_oklch,var(--foreground)_12%,transparent)] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_5.5%,var(--app-panel-paper,var(--background)))] dark:bg-[color-mix(in_oklch,var(--foreground)_4%,var(--app-panel-paper,var(--background)))] [box-shadow:0_1px_2px_color-mix(in_oklch,var(--foreground)_4%,transparent)] dark:[box-shadow:0_1px_3px_oklch(0_0_0/0.22)]";

export const TASK_HEADER_CLASS =
  "page-task-header flex min-h-[36px] items-center justify-between gap-2.5 px-3 py-1.5 md:px-3.5 select-none bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_9.5%,var(--app-panel-paper,var(--background)))] dark:bg-[color-mix(in_oklch,var(--foreground)_6.5%,var(--app-panel-paper,var(--background)))] [box-shadow:inset_0_-1px_0_color-mix(in_oklch,var(--foreground)_6.5%,transparent)] data-[collapsed=true]:[box-shadow:none]";

export const TASK_HEADER_MAIN_CLASS =
  "page-task-header-main flex min-w-0 flex-1 items-center gap-[7px]";

export const TASK_HEADER_ICON_CLASS =
  "page-task-header-icon inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground data-[state=done]:bg-[color-mix(in_oklch,var(--code-ink-string,oklch(0.45_0.1_145))_14%,transparent)] data-[state=done]:text-[var(--code-ink-string,oklch(0.45_0.1_145))] dark:data-[state=done]:text-[oklch(0.66_0.12_145)] data-[state=active]:text-[var(--m-ink-attention,oklch(0.46_0.11_66))] dark:data-[state=active]:text-[oklch(0.75_0.12_72)]";

export const TASK_HEADER_SPINNER_CLASS =
  "page-task-header-spinner inline-block size-[13px] rounded-full [border:1.75px_solid_color-mix(in_oklch,var(--m-ink-attention,oklch(0.46_0.11_66))_24%,transparent)] [border-top-color:var(--m-ink-attention,oklch(0.46_0.11_66))] [border-right-color:var(--m-ink-attention,oklch(0.46_0.11_66))] dark:[border-top-color:oklch(0.75_0.12_72)] dark:[border-right-color:oklch(0.75_0.12_72)] animate-[page-task-spin_1.05s_linear_infinite] motion-reduce:animate-none";

export const TASK_HEADER_LABEL_CLASS =
  "page-task-header-label whitespace-nowrap text-[12px] font-semibold tracking-[0.01em] text-[color-mix(in_oklch,var(--foreground)_82%,transparent)]";

export const TASK_HEADER_PREVIEW_CLASS =
  "page-task-header-preview min-w-0 truncate pl-1.5 text-[12px] text-muted-foreground [box-shadow:inset_1px_0_0_color-mix(in_oklch,var(--foreground)_8%,transparent)]";

export const TASK_HEADER_META_CLASS =
  "page-task-header-meta flex shrink-0 items-center gap-2";

export const TASK_PROGRESS_TRACK_CLASS =
  "page-task-progress-track inline-flex h-[4px] w-[44px] md:w-[56px] overflow-hidden rounded-full bg-[color-mix(in_oklch,var(--foreground)_10%,transparent)]";

export const TASK_PROGRESS_FILL_CLASS =
  "page-task-progress-fill h-full rounded-full bg-[color-mix(in_oklch,var(--foreground)_56%,transparent)] transition-[width,background-color] duration-300 ease-out data-[state=active]:bg-[var(--m-ink-attention,oklch(0.46_0.11_66))] dark:data-[state=active]:bg-[oklch(0.75_0.12_72)] data-[state=done]:bg-[var(--code-ink-string,oklch(0.45_0.1_145))] dark:data-[state=done]:bg-[oklch(0.66_0.12_145)]";

export const TASK_COUNTER_CLASS =
  "page-task-counter text-[11.5px] font-semibold tabular-nums text-muted-foreground data-[state=done]:text-[var(--code-ink-string,oklch(0.45_0.1_145))] dark:data-[state=done]:text-[oklch(0.66_0.12_145)]";

export const TASK_TOGGLE_CLASS =
  "page-task-toggle -mr-1 inline-flex size-[22px] cursor-pointer items-center justify-center rounded-[6px] border-0 bg-transparent text-muted-foreground transition-[background-color,color,transform] duration-150 hover:bg-[color-mix(in_oklch,var(--foreground)_7%,transparent)] hover:text-foreground data-[collapsed=true]:-rotate-90";

export const TASK_LIST_CLASS =
  "page-task-list m-0! p-0! list-none! [&>li.page-task]:m-0! [&>li.page-task]:px-3 [&>li.page-task]:py-2.5 md:[&>li.page-task]:px-3.5 [&>li.page-task]:gap-2.5 md:[&>li.page-task]:gap-[11px] [&>li.page-task]:transition-[background-color] [&>li.page-task]:duration-150 [&>li.page-task:hover]:bg-[color-mix(in_oklch,var(--foreground)_2.5%,transparent)] [&>li.page-task+li.page-task]:mt-0! [&>li.page-task+li.page-task]:[box-shadow:inset_0_1px_0_color-mix(in_oklch,var(--foreground)_6.5%,transparent)] [&>li.page-task>div]:text-[0.94em] [&>li.page-task>div]:leading-[1.56] [&>li.page-task[data-step-state=active]]:bg-[color-mix(in_oklch,var(--m-ink-attention,oklch(0.46_0.11_66))_6%,transparent)] dark:[&>li.page-task[data-step-state=active]]:bg-[color-mix(in_oklch,oklch(0.75_0.12_72)_9.5%,transparent)] [&>li.page-task[data-step-state=active]]:[box-shadow:inset_2.5px_0_0_var(--m-ink-attention,oklch(0.46_0.11_66)),inset_0_1px_0_color-mix(in_oklch,var(--foreground)_6.5%,transparent)] [&>li.page-task[data-step-state=active]:first-child]:[box-shadow:inset_2.5px_0_0_var(--m-ink-attention,oklch(0.46_0.11_66))]";

export const TASK_LIST_HAS_ACTIVE_CLASS =
  "[&>li.page-task[data-step-state=pending]>div]:text-[color-mix(in_oklch,var(--foreground)_80%,transparent)]";

export const TASK_SUBLIST_CLASS =
  "page-task-list page-task-sublist mt-1.5! pl-[1.4em]! list-none! [&>li.page-task]:-ml-[1.4em]! [&>li.page-task]:py-0.5 [&>li.page-task>input]:size-[1em]!";

export function taskCheckboxClass(stepState: TaskStepState): string | undefined {
  if (stepState !== "active") return undefined;
  return "[border-width:1.75px]! [border-color:color-mix(in_oklch,var(--m-ink-attention,oklch(0.46_0.11_66))_22%,transparent)]! [border-top-color:var(--m-ink-attention,oklch(0.46_0.11_66))]! [border-right-color:var(--m-ink-attention,oklch(0.46_0.11_66))]! dark:[border-top-color:oklch(0.75_0.12_72)]! dark:[border-right-color:oklch(0.75_0.12_72)]! bg-transparent! animate-[page-task-spin_1.05s_linear_infinite] hover:[animation-play-state:paused] motion-reduce:animate-none motion-reduce:[border-color:var(--m-ink-attention,oklch(0.46_0.11_66))]!";
}
