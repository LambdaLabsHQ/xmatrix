import type { Node as DocNode } from "prosemirror-model";
import { Plugin, type PluginKey } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";

export interface SelectionRange {
  readonly from: number;
  readonly to: number;
}

export interface CachedSelectionDecorationState<TEntry> {
  readonly entries: readonly TEntry[];
  readonly activeMask: string;
  readonly decorations: DecorationSet;
}

/**
 * Shared ProseMirror plugin factory for document decorations whose entries only
 * change on `tr.docChanged` and whose visual state only toggles when the caret
 * enters or leaves one of those entries. Reuses the exact `DecorationSet`
 * reference in O(1) whenever `entries` is empty or the active entry mask is
 * unchanged, eliminating full-document rescans on arrow-key navigation.
 */
export function createCachedSelectionDecorationPlugin<TEntry>(options: {
  readonly key: PluginKey<CachedSelectionDecorationState<TEntry>>;
  readonly collect: (doc: DocNode) => readonly TEntry[];
  readonly isActive: (entry: TEntry, selection: SelectionRange) => boolean;
  readonly build: (
    doc: DocNode,
    entries: readonly TEntry[],
    selection: SelectionRange | null,
  ) => DecorationSet;
}): Plugin<CachedSelectionDecorationState<TEntry>> {
  const { key, collect, isActive, build } = options;

  const computeMask = (entries: readonly TEntry[], selection: SelectionRange | null): string => {
    if (!selection || entries.length === 0) return "";
    let mask = "";
    for (let i = 0; i < entries.length; i += 1) {
      if (isActive(entries[i]!, selection)) {
        mask += mask ? `,${i}` : `${i}`;
      }
    }
    return mask;
  };

  return new Plugin<CachedSelectionDecorationState<TEntry>>({
    key,
    state: {
      // Frame 0 mounts with synthetic selection at doc start before `resolveInitialSelection` runs;
      // keep Read-mode parity on init (`selection = null`) so clicking to edit never jumps.
      init: (_config, state) => {
        const entries = collect(state.doc);
        return {
          entries,
          activeMask: "",
          decorations: build(state.doc, entries, null),
        };
      },
      apply: (tr, prev, _old, state) => {
        if (!tr.docChanged && !tr.selectionSet) return prev;
        const selection: SelectionRange = { from: state.selection.from, to: state.selection.to };
        if (!tr.docChanged) {
          if (prev.entries.length === 0) return prev;
          const nextMask = computeMask(prev.entries, selection);
          if (nextMask === prev.activeMask) return prev;
          return {
            entries: prev.entries,
            activeMask: nextMask,
            decorations: build(state.doc, prev.entries, selection),
          };
        }
        const entries = collect(state.doc);
        return {
          entries,
          activeMask: computeMask(entries, selection),
          decorations: build(state.doc, entries, selection),
        };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations ?? DecorationSet.empty,
    },
  });
}
