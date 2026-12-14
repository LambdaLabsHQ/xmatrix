import { patchTaskCheckbox } from "@xmatrix/core-mbt";
import { parseMarkdown } from "@xmatrix/protocol";
import type { Nodes } from "mdast";

export type TaskCheckboxEdit = { readonly baseBody: string; readonly body: string };

type Task = { readonly start: number; readonly end: number; readonly checked: boolean };
type Target =
  | { readonly kind: "passage"; readonly start: number }
  | { readonly kind: "serialized"; readonly index: number; readonly count: number };

/** Read views may omit entire folded lists. Only a complete serialization of
 * this same snapshot can use document order instead of an absolute offset. */
export function planTaskCheckboxEdit(baseBody: string, target: Target, wasChecked: boolean): TaskCheckboxEdit | null {
  const tasks: Task[] = [];
  const visit = (node: Nodes) => {
    if (node.type === "listItem" && typeof node.checked === "boolean") {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start !== undefined && end !== undefined) tasks.push({ start, end, checked: node.checked });
    }
    if ("children" in node) for (const child of node.children) visit(child);
  };
  visit(parseMarkdown(baseBody));
  const task = target.kind === "passage"
    ? tasks.find((item) => item.start === target.start)
    : tasks.length === target.count ? tasks[target.index] : undefined;
  if (!task || task.checked !== wasChecked) return null;
  const prefix = /^(?:[-*+]|\d+[.)])[ \t]+\[/u.exec(baseBody.slice(task.start, task.end));
  if (!prefix) return null;
  const body = patchTaskCheckbox(baseBody, task, task.start + prefix[0].length, wasChecked);
  return body === null ? null : { body, baseBody };
}

// React and ProseMirror may reuse a checkbox for another item between a press
// and release. Keep the immutable snapshot only for the lifetime of that box.
const pressed = new WeakMap<Element, string | object>();

export function rememberTaskPress(target: EventTarget | null, snapshot: string | object) {
  if (target instanceof Element && target.matches("[data-task-checkbox]")) pressed.set(target, snapshot);
}

export function taskPressMatches(box: Element, snapshot: string | object) {
  const prior = pressed.get(box);
  pressed.delete(box);
  return prior === undefined || prior === snapshot;
}

export function readTaskEdit(box: Element, baseBody: string, visibleBody: string) {
  if (!taskPressMatches(box, baseBody) || !baseBody.endsWith(visibleBody)) return null;
  // Source spans include the Markdown chunk's base offset. A folded discussion
  // may hide a prefix, which must stay in both the patch and its merge base.
  const span = box.parentElement?.getAttribute("data-comment-passage");
  if (!span || !/^\d+:\d+$/u.test(span)) return null;
  const relative = Number(span.split(":")[0]);
  if (relative >= visibleBody.length) return null;
  const start = relative + (baseBody.length - visibleBody.length);
  return planTaskCheckboxEdit(baseBody, { kind: "passage", start }, box.getAttribute("data-task-checkbox") === "checked");
}

export function serializedTaskEdit(root: HTMLElement, box: Element, baseBody: string) {
  if (!taskPressMatches(box, baseBody)) return null;
  const boxes = Array.from(root.querySelectorAll("[data-task-checkbox]"));
  const target = { kind: "serialized", index: boxes.indexOf(box), count: boxes.length } as const;
  return planTaskCheckboxEdit(baseBody, target, box.getAttribute("data-task-checkbox") === "checked");
}
