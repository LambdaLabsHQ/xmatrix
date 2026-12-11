/**
 * Shared DOM builder for `.page-task-header` used by both ProseMirror Edit
 * (`BulletListView`) and static/public Page serialization (`page-document-render.ts`).
 * Shares the exact Tailwind utility classes from `task-card-classes.ts` with
 * Read-mode `TaskPlanCard` (`task-plan-card.tsx`) for 0px Read <-> Edit parity.
 */
import {
  TASK_COUNTER_CLASS,
  TASK_HEADER_CLASS,
  TASK_HEADER_ICON_CLASS,
  TASK_HEADER_LABEL_CLASS,
  TASK_HEADER_MAIN_CLASS,
  TASK_HEADER_META_CLASS,
  TASK_PROGRESS_FILL_CLASS,
  TASK_PROGRESS_TRACK_CLASS,
} from "./task-card-classes";
import {
  formatTaskFraction,
  formatTaskHeaderLabel,
  resolveTaskHeaderTone,
  type TaskListSummary,
} from "./task-list-model";

const SVG_NS = "http://www.w3.org/2000/svg";

function buildHeaderSvg(doc: Document, done: boolean): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  if (done) {
    svg.setAttribute("class", "size-3 stroke-[2.5]");
    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M20 6 9 17l-5-5");
    svg.append(path);
  } else {
    svg.setAttribute("class", "size-3.5 stroke-[2]");
    for (const d of ["m3 17 2 2 4-4", "m3 7 2 2 4-4", "M13 6h8", "M13 12h8", "M13 18h8"]) {
      const path = doc.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      svg.append(path);
    }
  }
  return svg;
}

export interface TaskCardHeaderRefs {
  readonly header: HTMLDivElement;
  readonly icon: HTMLSpanElement;
  readonly label: HTMLSpanElement;
  readonly track: HTMLSpanElement;
  readonly fill: HTMLSpanElement;
  readonly counter: HTMLSpanElement;
  lastTone?: string;
}

export function createTaskCardHeaderDom(doc: Document, summary: TaskListSummary): TaskCardHeaderRefs {
  const header = doc.createElement("div");
  header.className = TASK_HEADER_CLASS;
  header.contentEditable = "false";

  const main = doc.createElement("div");
  main.className = TASK_HEADER_MAIN_CLASS;
  const icon = doc.createElement("span");
  icon.className = TASK_HEADER_ICON_CLASS;
  icon.setAttribute("aria-hidden", "true");
  const label = doc.createElement("span");
  label.className = TASK_HEADER_LABEL_CLASS;
  main.append(icon, label);

  const meta = doc.createElement("div");
  meta.className = TASK_HEADER_META_CLASS;
  const track = doc.createElement("span");
  track.className = TASK_PROGRESS_TRACK_CLASS;
  track.setAttribute("role", "progressbar");
  const fill = doc.createElement("span");
  fill.className = TASK_PROGRESS_FILL_CLASS;
  track.append(fill);
  const counter = doc.createElement("span");
  counter.className = TASK_COUNTER_CLASS;
  meta.append(track, counter);

  header.append(main, meta);
  const refs: TaskCardHeaderRefs = { header, icon, label, track, fill, counter };
  syncTaskCardHeaderDom(refs, summary);
  return refs;
}

export function syncTaskCardHeaderDom(refs: TaskCardHeaderRefs, summary: TaskListSummary): void {
  const tone = resolveTaskHeaderTone(summary);
  refs.header.dataset.taskTone = tone;
  refs.icon.dataset.state = tone;
  if (refs.lastTone !== tone) {
    refs.icon.replaceChildren(buildHeaderSvg(refs.icon.ownerDocument, tone === "done"));
    refs.lastTone = tone;
  }
  refs.label.textContent = formatTaskHeaderLabel(summary);
  refs.fill.dataset.state = tone;
  refs.fill.style.width = `${summary.progressPercent}%`;
  refs.track.setAttribute("aria-valuemin", "0");
  refs.track.setAttribute("aria-valuemax", String(summary.total));
  refs.track.setAttribute("aria-valuenow", String(summary.completed));
  refs.track.setAttribute("aria-label", `Completed ${summary.completed} of ${summary.total} steps`);
  refs.counter.dataset.state = tone;
  refs.counter.textContent = formatTaskFraction(summary);
}
