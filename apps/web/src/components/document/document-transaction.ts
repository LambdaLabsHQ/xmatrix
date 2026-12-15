import { PluginKey, type Command, type EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * Only ProseMirror knows which transactions passed all filters, including
 * plugin appends. Publish their effects once, after the view accepts the
 * entire batch. A rejected DOM edit can still need a redraw of the old state.
 */
export function applyDocumentTransaction(
  view: Pick<EditorView, "isDestroyed" | "state" | "updateState">,
  transaction: Transaction,
): {
  readonly before: EditorState;
  readonly next: EditorState;
  readonly transactions: readonly Transaction[];
  readonly docChanged: boolean;
  readonly selectionSet: boolean;
  readonly storedMarksSet: boolean;
} | null {
  // A queued Yjs awareness update can outlive its editor.
  if (view.isDestroyed) return null;
  const before = view.state;
  const { state: next, transactions } = before.applyTransaction(transaction);
  view.updateState(next);
  if (!transactions.length || view.isDestroyed) return null;
  return {
    before,
    next,
    transactions,
    docChanged: transactions.some((tr) => tr.docChanged),
    selectionSet: transactions.some((tr) => tr.selectionSet),
    storedMarksSet: transactions.some((tr) => tr.storedMarksSet),
  };
}

// Explicit application commands have no dependency on a browser event.
const commandKey = new PluginKey<symbol>("xmatrix.tcb.kernelWritePlan");
const commandSeal = Symbol("documentCommand");

export function sealDocumentCommand(tr: Transaction): Transaction {
  return tr.setMeta(commandKey, commandSeal);
}

export function isDocumentCommand(tr: Transaction): boolean {
  return tr.getMeta(commandKey) === commandSeal;
}

export function sealKeymapCommands(
  bindings: Record<string, Command>,
): Record<string, Command> {
  const sealed: Record<string, Command> = {};
  for (const [key, cmd] of Object.entries(bindings)) {
    sealed[key] = (state, dispatch, view) =>
      cmd(
        state,
        dispatch ? (tr) => dispatch(sealDocumentCommand(tr)) : undefined,
        view,
      );
  }
  return sealed;
}
