import { readActiveGlideOffset } from "../dashboard/use-working-cursor";
import { layoutOffscreenCursorOffsets } from "../dashboard/working-cursor-state";

interface FlagAnchor {
  readonly flag: HTMLElement;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

const GAP = 6;

/** Keep the caret at its text position. Only move the labels when they collide. */
function placeRow(row: FlagAnchor[], left: number, width: number) {
  const limit = Math.max(0, Math.floor((width + GAP) / row.length) - GAP);
  const { offsets } = layoutOffscreenCursorOffsets(row.map(({ x, width }, index) => ({
    key: String(index),
    anchorX: x - left + 6.5,
    width: Math.min(limit, width),
  })), width, { gapPx: GAP });
  row.forEach(({ flag, x }, index) => {
    const offset = (offsets.get(String(index)) ?? 0) + left - x;
    for (const [key, value] of [["--cursor-flag-left", offset], ["--cursor-flag-limit", limit]] as const) {
      const px = `${value}px`;
      if (flag.style.getPropertyValue(key) !== px) flag.style.setProperty(key, px);
    }
  });
}

/**
 * One read pass per surface, including portal and Yjs widgets. The live
 * collection avoids walking the document when there are no collaborators.
 * Don't observe style writes or schedule work on ordinary vertical scroll.
 */
export function observeFloatingCursorFlags(scope: HTMLElement): () => void {
  const flags = scope.getElementsByClassName("ProseMirror-yjs-cursor-label");
  let frame = 0;
  const observed = new Set<HTMLElement>();
  const layout = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    for (const flag of observed) {
      if (scope.contains(flag)) continue;
      resize.unobserve(flag);
      observed.delete(flag);
    }
    if (!flags.length) return;
    const bounds = scope.getBoundingClientRect();
    const left = bounds.left + scope.clientLeft + GAP;
    const right = left + scope.clientWidth - 2 * GAP;
    if (right <= left) return;
    const rows: { clip: Element | null; flags: FlagAnchor[]; left: number; width: number }[] = [];
    for (const flag of Array.from(flags)) {
      const caret = flag.parentElement;
      if (!(flag instanceof HTMLElement) || !caret?.hasAttribute("data-working-cursor-caret")) continue;
      if (!observed.has(flag)) {
        observed.add(flag);
        resize.observe(flag);
      }
      const rect = caret.getBoundingClientRect();
      if (!rect.height) continue;
      const { dx, dy } = readActiveGlideOffset(caret);
      const y = rect.top - dy;
      const entry = { flag, x: rect.left - dx, y, width: flag.getBoundingClientRect().width };
      const clip = caret.closest(".message-table-scroll, pre");
      const row = rows.find(line => line.clip === clip && Math.abs(line.flags[0]!.y - y) < 4);
      if (row) {
        row.flags.push(entry);
      } else {
        const port = clip?.getBoundingClientRect();
        const start = port ? Math.max(left, port.left + GAP) : left;
        const end = port ? Math.min(right, port.right - GAP) : right;
        if (end > start) rows.push({ clip, flags: [entry], left: start, width: end - start });
      }
    }
    for (const row of rows) placeRow(row.flags, row.left, row.width);
  };
  const schedule = () => {
    if (!frame && (observed.size || flags.length)) frame = requestAnimationFrame(layout);
  };
  const resize = new ResizeObserver(schedule);
  resize.observe(scope);
  const mutations = new MutationObserver(records => {
    // A label can grow in the same frame as another collaborator appears.
    // Pack them before the next paint, even when a frame is already queued.
    if (flags.length !== observed.size || (flags.length && records.some(({ target }) =>
      (target instanceof Element ? target : target.parentElement)?.closest("[data-working-cursor-flag]"),
    ))) layout();
    else schedule();
  });
  mutations.observe(scope, { childList: true, characterData: true, subtree: true });
  const onScroll = (event: Event) => {
    if (event.target instanceof Element && event.target.matches(".message-table-scroll, pre")) schedule();
  };
  scope.addEventListener("scroll", onScroll, { capture: true, passive: true });
  schedule();
  return () => {
    if (frame) cancelAnimationFrame(frame);
    scope.removeEventListener("scroll", onScroll, true);
    mutations.disconnect();
    resize.disconnect();
  };
}
