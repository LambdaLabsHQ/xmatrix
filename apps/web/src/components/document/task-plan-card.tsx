"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { taskListFoldKey, useDocumentBlockFoldStore } from "./block-fold-store";
import {
  TASK_CARD_CLASS,
  TASK_COUNTER_CLASS,
  TASK_HEADER_ACTIVE_DOT_CLASS,
  TASK_HEADER_CLASS,
  TASK_HEADER_ICON_CLASS,
  TASK_HEADER_LABEL_CLASS,
  TASK_HEADER_MAIN_CLASS,
  TASK_HEADER_META_CLASS,
  TASK_HEADER_PREVIEW_CLASS,
  TASK_LIST_CLASS,
  TASK_LIST_HAS_ACTIVE_CLASS,
  TASK_PROGRESS_FILL_CLASS,
  TASK_PROGRESS_TRACK_CLASS,
  TASK_SUBLIST_CLASS,
  TASK_TOGGLE_CLASS,
} from "./task-card-classes";
import {
  formatTaskFraction,
  formatTaskHeaderLabel,
  resolveTaskHeaderTone,
  resolveTaskStepState,
  summarizeTaskItems,
  type TaskStepState,
} from "./task-list-model";

export interface TaskPlanLiveContextValue {
  /** True when a live Agent is actively working on this document block. */
  readonly liveAgentWorking: boolean;
}

const DEFAULT_TASK_PLAN_LIVE: TaskPlanLiveContextValue = {
  liveAgentWorking: false,
};

const LIVE_WORKING_VALUE: TaskPlanLiveContextValue = {
  liveAgentWorking: true,
};

const TaskPlanLiveContext = createContext<TaskPlanLiveContextValue>(DEFAULT_TASK_PLAN_LIVE);

export function TaskPlanLiveProvider({
  liveAgentWorking,
  children,
}: {
  readonly liveAgentWorking: boolean;
  readonly children: ReactNode;
}) {
  return (
    <TaskPlanLiveContext.Provider value={liveAgentWorking ? LIVE_WORKING_VALUE : DEFAULT_TASK_PLAN_LIVE}>
      {children}
    </TaskPlanLiveContext.Provider>
  );
}

export interface TaskPlanItemDescriptor {
  readonly checked: boolean;
  readonly previewText: string;
  readonly hasActiveCursor?: boolean;
  readonly render: (stepState: TaskStepState) => ReactNode;
}

/**
 * Editorial Plan Steps Card rendered over standard GFM task lists (`- [ ]` / `- [x]`)
 * in Flow Read mode. Shares the exact utility classes of `BulletListView` in
 * ProseMirror Edit mode (`task-card-dom.ts`) and `page-document-render.ts`
 * for 0px Read <-> Edit layout parity.
 */
export function TaskPlanCard({
  items,
  nested = false,
}: {
  readonly items: readonly TaskPlanItemDescriptor[];
  readonly nested?: boolean;
}) {
  const { liveAgentWorking } = useContext(TaskPlanLiveContext);
  const foldStore = useDocumentBlockFoldStore();
  const foldKey = taskListFoldKey(items.map((item) => item.previewText));
  const [collapsed, setCollapsed] = useState(() => Boolean(foldStore?.collapsedTaskLists.has(foldKey)));

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (foldStore) {
        if (next) foldStore.collapsedTaskLists.add(foldKey);
        else foldStore.collapsedTaskLists.delete(foldKey);
      }
      return next;
    });
  };

  const preferredActiveIndex = items.findIndex((item) => item.hasActiveCursor && !item.checked);
  const summary = summarizeTaskItems(
    items.map((item) => item.checked),
    {
      liveWorking: liveAgentWorking,
      preferredActiveIndex: preferredActiveIndex >= 0 ? preferredActiveIndex : null,
      nested,
    },
  );

  if (nested) {
    return (
      <ul className={TASK_SUBLIST_CLASS}>
        {items.map((item, index) => item.render(resolveTaskStepState(item.checked, index, summary.activeIndex)))}
      </ul>
    );
  }

  const tone = resolveTaskHeaderTone(summary);
  const hasActive = summary.activeIndex !== null;
  const activePreview = hasActive
    ? items[summary.activeIndex!]?.previewText
    : items.find((item) => !item.checked)?.previewText;

  return (
    <div
      className={TASK_CARD_CLASS}
      data-task-card="true"
      data-task-tone={tone}
      data-has-active={hasActive ? "true" : undefined}
      data-collapsed={collapsed ? "true" : undefined}
    >
      {summary.showHeader ? (
        <div
          className={TASK_HEADER_CLASS}
          data-task-tone={tone}
          data-collapsed={collapsed ? "true" : undefined}
          data-inline-edit-bypass="true"
          onClick={(event) => event.stopPropagation()}
        >
          <div className={TASK_HEADER_MAIN_CLASS}>
            {tone !== "idle" ? (
              <span className={TASK_HEADER_ICON_CLASS} data-state={tone} aria-hidden="true">
                {tone === "done" ? (
                  <Check className="size-3 stroke-[2.5]" />
                ) : (
                  <span className={TASK_HEADER_ACTIVE_DOT_CLASS} />
                )}
              </span>
            ) : null}
            <span className={TASK_HEADER_LABEL_CLASS} data-state={tone}>
              {formatTaskHeaderLabel(summary)}
            </span>
            {collapsed && activePreview ? (
              <>
                <span aria-hidden="true" className="text-[var(--app-panel-ink-faint,var(--muted-foreground))] opacity-60">
                  ·
                </span>
                <span className={TASK_HEADER_PREVIEW_CLASS}>{activePreview}</span>
              </>
            ) : null}
          </div>
          <div className={TASK_HEADER_META_CLASS}>
            <span
              className={TASK_PROGRESS_TRACK_CLASS}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={summary.total}
              aria-valuenow={summary.completed}
              aria-label={`Completed ${summary.completed} of ${summary.total} steps`}
            >
              <span
                className={TASK_PROGRESS_FILL_CLASS}
                data-state={tone}
                style={{ width: `${summary.progressPercent}%` }}
              />
            </span>
            <span className={TASK_COUNTER_CLASS} data-state={tone}>
              {formatTaskFraction(summary)}
            </span>
            <button
              type="button"
              className={TASK_TOGGLE_CLASS}
              data-collapsed={collapsed ? "true" : undefined}
              data-inline-edit-bypass="true"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand steps" : "Collapse steps"}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                toggleCollapsed();
              }}
            >
              <ChevronDown className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}
      {!collapsed ? (
        <ul className={cn(TASK_LIST_CLASS, hasActive && TASK_LIST_HAS_ACTIVE_CLASS)}>
          {items.map((item, index) => item.render(resolveTaskStepState(item.checked, index, summary.activeIndex)))}
        </ul>
      ) : null}
    </div>
  );
}
