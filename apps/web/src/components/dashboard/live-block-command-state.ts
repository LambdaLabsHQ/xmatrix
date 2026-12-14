import { diffBlockCommands, type WrittenBlockCommand } from "@xmatrix/protocol";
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
  /** True when one or more landed commands were deleted outright without replacement. */
  readonly hasDeletedCommand: boolean;
}

const NO_COMMANDS: LiveBlockCommandState = { inline: [], fences: [], hasDeletedCommand: false };

function mayContainCommandSyntax(markdown: string): boolean {
  return markdown.includes("@")
    || markdown.includes("＠")
    || markdown.includes("```")
    || markdown.includes("~~~");
}

export function liveBlockCommandState(landedMarkdown: string, currentMarkdown: string): LiveBlockCommandState {
  if (!mayContainCommandSyntax(currentMarkdown) && !mayContainCommandSyntax(landedMarkdown)) {
    return NO_COMMANDS;
  }
  const diff = diffBlockCommands(landedMarkdown, currentMarkdown);
  const hasDeletedCommand = diff.deleted.length > 0;
  if (diff.pending.length === 0 && !hasDeletedCommand) return NO_COMMANDS;
  return {
    inline: diff.pending.filter((command) => command.kind !== "norn" && command.kind !== "collaborators"),
    fences: diff.pending.filter((command) => command.kind === "norn" || command.kind === "collaborators"),
    hasDeletedCommand,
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

function fenceKindOfLanguage(language: string | undefined): "norn" | "collaborators" | null {
  const normalized = String(language ?? "").trim().toLowerCase();
  if (/^norn(?:\s|$)/u.test(normalized)) return "norn";
  if (/^collaborators(?:\s|$)/u.test(normalized)) return "collaborators";
  return null;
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
    const kind = fenceKindOfLanguage(node.attrs.language);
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

export interface LiveBlockCaretLine {
  readonly lineStart: number;
  readonly lineEnd: number;
  readonly inCode: boolean;
  readonly codeLanguage?: string;
  readonly codeText?: string;
}

/**
 * Whether `↵` lands the block instead of splitting it: the caret stands in a
 * text line (never inside a code block, where `↵` writes a new line) and either
 * an inline command on that line has not landed or a landed command was deleted
 * outright and awaits explicit confirmation. Offsets are mapped by `posOf`.
 */
export function caretLineHoldsEditingCommand(
  caret: LiveBlockCaretLine,
  inline: readonly WrittenBlockCommand[],
  posOf: (offset: number) => number,
  hasDeletedCommand = false,
): boolean {
  if (caret.inCode) return false;
  if (hasDeletedCommand) return true;
  if (inline.length === 0) return false;
  return inline.some((command) => {
    const from = posOf(command.start);
    const to = posOf(command.end);
    return from <= caret.lineEnd && caret.lineStart <= to;
  });
}

function caretInsidePendingFence(
  caret: LiveBlockCaretLine,
  markdown: string,
  fences: readonly WrittenBlockCommand[],
): boolean {
  if (!caret.inCode || fences.length === 0) return false;
  const kind = fenceKindOfLanguage(caret.codeLanguage);
  if (!kind) return false;
  const body = (caret.codeText ?? "").trim();
  return fences.some((command) => command.kind === kind && fenceBody(markdown, command) === body);
}

export interface LandHintActions {
  readonly onConfirm?: () => void;
  readonly onCancel?: () => void;
  readonly locale?: "zh" | "en";
}

/**
 * Confirmation hint at the end of the caret's line while it holds an editing or
 * deleted declarative command (`↵`), or a pending `norn`/`collaborators` code
 * fence (`⌘↵`). When interactive callbacks are supplied by `LiveBlockEditor`,
 * renders compact clickable Confirm / Cancel buttons right beside the dashed
 * command highlight so declarative side effects are explicit and reversible.
 */
export function landHintDecoration(
  caret: LiveBlockCaretLine,
  commandsOrInline: readonly WrittenBlockCommand[] | LiveBlockCommandState,
  posOf: (offset: number) => number,
  markdown = "",
  actions?: LandHintActions,
): Decoration | null {
  const isState = "inline" in commandsOrInline;
  const inline = isState ? commandsOrInline.inline : commandsOrInline;
  const fences = isState ? commandsOrInline.fences : [];
  const hasDeletedCommand = isState ? commandsOrInline.hasDeletedCommand : false;
  let glyph: string | null = null;
  let kind: "inline" | "deleted" | "fence" | null = null;
  if (caretLineHoldsEditingCommand(caret, inline, posOf, hasDeletedCommand)) {
    glyph = "↵";
    kind = hasDeletedCommand && inline.length === 0 ? "deleted" : "inline";
  } else if (caretInsidePendingFence(caret, markdown, fences)) {
    glyph = "⌘↵";
    kind = "fence";
  }
  if (!glyph || !kind) return null;
  const at = caret.lineEnd;
  const label = glyph;
  const interactive = Boolean(actions?.onConfirm || actions?.onCancel);
  const locale = actions?.locale ?? "en";
  return Decoration.widget(at, () => {
    if (!interactive) {
      const hint = document.createElement("span");
      hint.className = LAND_HINT_CLASS;
      hint.setAttribute("aria-hidden", "true");
      hint.setAttribute("contenteditable", "false");
      hint.setAttribute("data-testid", "live-block-command-land-hint");
      hint.textContent = label;
      return hint;
    }
    const bar = document.createElement("span");
    bar.className =
      "app-command-land-hint ms-[0.45em] inline-flex items-center gap-1 align-baseline select-none text-[11px] font-medium leading-tight";
    bar.setAttribute("contenteditable", "false");
    bar.setAttribute("data-testid", "live-block-command-land-hint");
    bar.addEventListener("mousedown", (event) => event.preventDefault());

    if (actions?.onConfirm) {
      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.setAttribute("data-testid", "live-block-command-confirm");
      confirmBtn.className =
        kind === "deleted"
          ? "inline-flex cursor-pointer items-center gap-0.5 rounded-[5px] bg-[color-mix(in_oklab,var(--destructive)_14%,transparent)] px-1.5 py-0.5 text-[11px] font-semibold text-destructive transition-colors hover:bg-[color-mix(in_oklab,var(--destructive)_22%,transparent)]"
          : "inline-flex cursor-pointer items-center gap-0.5 rounded-[5px] bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] px-1.5 py-0.5 text-[11px] font-semibold text-primary transition-colors hover:bg-[color-mix(in_oklab,var(--primary)_22%,transparent)]";
      const confirmCopy =
        locale === "zh"
          ? kind === "deleted"
            ? `${label} 确认移除`
            : kind === "fence"
              ? `${label} 应用`
              : `${label} 确认`
          : kind === "deleted"
            ? `${label} Confirm removal`
            : kind === "fence"
              ? `${label} Apply`
              : `${label} Confirm`;
      confirmBtn.textContent = confirmCopy;
      confirmBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        actions.onConfirm?.();
      });
      bar.appendChild(confirmBtn);
    }

    if (actions?.onCancel) {
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.setAttribute("data-testid", "live-block-command-cancel");
      cancelBtn.className =
        "inline-flex cursor-pointer items-center rounded-[5px] px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground";
      cancelBtn.textContent = locale === "zh" ? "取消" : "Cancel";
      cancelBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        actions.onCancel?.();
      });
      bar.appendChild(cancelBtn);
    }

    return bar;
  }, {
    side: 1,
    key: `land-hint-${kind}-${label}-${at}-${interactive ? locale : "static"}`,
    ignoreSelection: true,
    ...(interactive ? { stopEvent: () => true } : {}),
  });
}
