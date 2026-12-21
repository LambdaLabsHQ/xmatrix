import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { absolutePositionToRelativePosition, relativePositionToAbsolutePosition, ySyncPluginKey } from "y-prosemirror";
import * as Y from "yjs";

function bindingOf(state: EditorState) {
  return ySyncPluginKey.getState(state)?.binding as
    { type: Y.XmlFragment; mapping: Map<unknown, unknown> } | undefined;
}

export function sharedPosition(state: EditorState, fragment: Y.XmlFragment, pos: number, end = false): unknown {
  const mapping = bindingOf(state)?.mapping;
  if (!mapping) return null;
  const point = absolutePositionToRelativePosition(pos, fragment, mapping as never);
  const at = end && fragment.doc ? Y.createAbsolutePositionFromRelativePosition(point, fragment.doc) : null;
  return Y.relativePositionToJSON(at?.type instanceof Y.XmlText && at.index > 0
    ? Y.createRelativePositionFromTypeIndex(at.type, at.index, -1) : point);
}

export function anchorPosition(state: EditorState, fragment: Y.XmlFragment, position: unknown): number | null {
  const mapping = bindingOf(state)?.mapping;
  if (!mapping || !fragment.doc) return null;
  try {
    const at = relativePositionToAbsolutePosition(fragment.doc, fragment, Y.createRelativePositionFromJSON(position),
      mapping as never);
    return at === null || at > state.doc.content.size ? null : at;
  } catch {
    return null;
  }
}

/** Only this live fragment can interpret these IDs. After a remount the
 * draft must use the revision-bound tree projection instead. */
export function followPassage(view: EditorView, from: number, to: number) {
  const fragment = bindingOf(view.state)?.type;
  if (!fragment?.doc) return undefined;
  const left = sharedPosition(view.state, fragment, from);
  const right = sharedPosition(view.state, fragment, to, true);
  return () => {
    if (view.isDestroyed || bindingOf(view.state)?.type !== fragment) return undefined;
    const start = anchorPosition(view.state, fragment, left);
    const end = anchorPosition(view.state, fragment, right);
    return start !== null && end !== null && start < end ? { doc: view.state.doc, from: start, to: end } : null;
  };
}
