/**
 * A virtualized timeline has many more target ids than mounted elements.
 * Keep small groups direct. When large groups need a missing row,
 * comment or relocated caret, walk this scroll root once per measurement.
 * The lookup never outlives that synchronous read of the DOM.
 */
function indexMountedElements(root: HTMLElement) {
  const rows = new Map<string, HTMLElement>();
  const cards = new Map<string, HTMLElement>();
  const entries = new Map<string, HTMLElement>();
  const carets = new Map<string, HTMLElement>();
  const remember = (map: Map<string, HTMLElement>, id: string | undefined, el: HTMLElement) => {
    if (id !== undefined && !map.has(id)) map.set(id, el);
  };
  for (const el of root.querySelectorAll<HTMLElement>(
    "[data-timeline-row-id], [data-comment-card-id], [data-comment-entry-id], [data-cursor-actor-key]",
  )) {
    remember(rows, el.dataset.timelineRowId, el);
    remember(cards, el.dataset.commentCardId, el);
    remember(entries, el.dataset.commentEntryId, el);
    remember(carets, el.dataset.cursorActorKey, el);
  }
  return { rows, cards, entries, carets };
}

// Building four maps costs more than a few targeted selectors. In Chromium
// with 40 mounted rows a shared scan pays off above 32 unmounted targets.
const DIRECT_LOOKUP_LIMIT = 32;

export function cursorElementLookup(root: HTMLElement, targetCount: number) {
  const direct = targetCount <= DIRECT_LOOKUP_LIMIT && typeof CSS !== "undefined" && typeof CSS.escape === "function";
  let mounted: ReturnType<typeof indexMountedElements> | undefined;
  const index = () => (mounted ??= indexMountedElements(root));
  const block = (blockId: string) => {
    const message = root.ownerDocument.getElementById(`message:${blockId}`);
    if (message && root.contains(message)) return message;
    if (direct) {
      const id = CSS.escape(blockId);
      return root.querySelector<HTMLElement>(`[data-timeline-row-id="${id}"]`)
        ?? root.querySelector<HTMLElement>(`[data-comment-card-id="${id}"]`)
        ?? root.querySelector<HTMLElement>(`[data-comment-entry-id="${id}"]`);
    }
    const { rows, cards, entries } = index();
    return rows.get(blockId) ?? cards.get(blockId) ?? entries.get(blockId) ?? null;
  };
  const caret = (blockEl: HTMLElement | null, actorKey: string) => {
    // While a cursor moves, prefer the caret in the requested block over
    // the first occurrence elsewhere in the timeline.
    const first = mounted?.carets.get(actorKey);
    if (mounted && (!first || !blockEl || blockEl.contains(first))) return first ?? null;
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      const selector = `[data-cursor-actor-key="${CSS.escape(actorKey)}"]`;
      const local = blockEl?.querySelector<HTMLElement>(selector);
      if (local) return local;
      if (direct) return root.querySelector<HTMLElement>(selector);
    } else if (blockEl) {
      const local = Array.from(blockEl.querySelectorAll<HTMLElement>("[data-cursor-actor-key]"))
        .find((el) => el.dataset.cursorActorKey === actorKey);
      if (local) return local;
    }
    return index().carets.get(actorKey) ?? null;
  };
  return { block, caret };
}
