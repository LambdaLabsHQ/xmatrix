import { pendingBlockCommands, type WrittenBlockCommand } from "@xmatrix/protocol";
import type { Node as DocNode } from "prosemirror-model";
import { Decoration } from "prosemirror-view";

/**
 * The commands of a live block that are written but not landed, split by how
 * the editor draws them: inline commands (`@agent k:v`, handoffs,
 * `@provider:action`) keep their highlight and switch it to the editing look;
 * ` ```norn ` / ` ```collaborators ` fences get the editing look on the block.
 * Prose is never a command, so it is never held: it lands on its own.
 */
export interface LiveBlockCommandState {
  readonly inline: readonly WrittenBlockCommand[];
  readonly fences: readonly WrittenBlockCommand[];
}

const NO_COMMANDS: LiveBlockCommandState = { inline: [], fences: [] };

export function liveBlockCommandState(landedMarkdown: string, currentMarkdown: string): LiveBlockCommandState {
  if (!currentMarkdown.includes("@") && !currentMarkdown.includes("＠")
    && !currentMarkdown.includes("```") && !currentMarkdown.includes("~~~")) {
    return NO_COMMANDS;
  }
  const pending = pendingBlockCommands(landedMarkdown, currentMarkdown);
  if (pending.length === 0) return NO_COMMANDS;
  return {
    inline: pending.filter((command) => command.kind !== "norn" && command.kind !== "collaborators"),
    fences: pending.filter((command) => command.kind === "norn" || command.kind === "collaborators"),
  };
}

/** The editing look of a command block that has not landed: a dashed ink outline around the block. */
export const COMMAND_EDITING_BLOCK_CLASS =
  "app-command-editing-block outline outline-1 outline-dashed outline-offset-2 outline-[color-mix(in_oklab,var(--primary)_55%,transparent)] rounded-[10px]";

const LAND_HINT_CLASS =
  "app-command-land-hint ms-[0.4em] text-[0.82em] font-medium select-none pointer-events-none text-[color-mix(in_oklab,var(--muted-foreground)_70%,transparent)]";

function fenceBody(markdown: string, command: WrittenBlockCommand): string {
  const lines = markdown.slice(command.start, command.end).split(/\r?\n/u);
  return lines.slice(1, -1).join("\n").trim();
}

/**
 * Node decorations over the code blocks whose fence has not landed: a code
 * block is matched by its fence kind and body, as the Markdown writes it.
 */
export function commandFenceDecorations(
  doc: DocNode,
  markdown: string,
  fences: readonly WrittenBlockCommand[],
): Decoration[] {
  if (fences.length === 0) return [];
  const remaining = fences.map((command) => ({ kind: command.kind, body: fenceBody(markdown, command) }));
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "code_block") return true;
    const language = String(node.attrs.language ?? "").trim().toLowerCase();
    const kind = /^norn(?:\s|$)/u.test(language) ? "norn" : /^collaborators(?:\s|$)/u.test(language) ? "collaborators" : null;
    if (!kind) return false;
    const body = node.textContent.trim();
    const index = remaining.findIndex((item) => item.kind === kind && item.body === body);
    if (index < 0) return false;
    remaining.splice(index, 1);
    decorations.push(Decoration.node(pos, pos + node.nodeSize, {
      class: COMMAND_EDITING_BLOCK_CLASS,
      "data-command-state": "editing",
    }));
    return false;
  });
  return decorations;
}

/**
 * Whether `↵` lands the block instead of splitting it: the caret stands in a
 * text line (never inside a code block, where `↵` writes a new line) and an
 * inline command on that line has not landed. Offsets are mapped by `posOf`.
 */
export function caretLineHoldsEditingCommand(
  caret: { readonly lineStart: number; readonly lineEnd: number; readonly inCode: boolean },
  inline: readonly WrittenBlockCommand[],
  posOf: (offset: number) => number,
): boolean {
  if (caret.inCode || inline.length === 0) return false;
  return inline.some((command) => {
    const from = posOf(command.start);
    const to = posOf(command.end);
    return from <= caret.lineEnd && caret.lineStart <= to;
  });
}

/** Faint `↵` at the end of the caret's line while it holds an editing command: the key that lands it. */
export function landHintDecoration(
  caret: { readonly lineStart: number; readonly lineEnd: number; readonly inCode: boolean },
  inline: readonly WrittenBlockCommand[],
  posOf: (offset: number) => number,
): Decoration | null {
  if (!caretLineHoldsEditingCommand(caret, inline, posOf)) return null;
  const at = caret.lineEnd;
  return Decoration.widget(at, () => {
    const hint = document.createElement("span");
    hint.className = LAND_HINT_CLASS;
    hint.setAttribute("aria-hidden", "true");
    hint.setAttribute("contenteditable", "false");
    hint.setAttribute("data-testid", "live-block-command-land-hint");
    hint.textContent = "↵";
    return hint;
  }, { side: 1, key: `land-hint-${at}`, ignoreSelection: true });
}
