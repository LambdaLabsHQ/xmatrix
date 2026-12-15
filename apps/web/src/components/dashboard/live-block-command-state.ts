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

export interface PendingCommandAction {
  readonly kind: "inline" | "deleted" | "fence";
  readonly shortcutGlyph: "↵" | "⌘↵";
}

export interface PendingCommandActionCopy {
  readonly desktopConfirmLabel: string;
  readonly touchConfirmLabel: string;
  readonly cancelLabel: string;
  readonly tone: "primary" | "destructive";
}

/**
 * Pure summary of whether the current block holds an unlanded declarative
 * command (`@agent`, `@provider:action`, removed command, or pending `norn` /
 * `collaborators` fence) that should surface the block-footer confirmation bar.
 *
 * Rendering confirmation controls in the block footer rather than inline at
 * `caret.lineEnd` keeps touch and mouse taps near the text caret physically
 * separated from execution confirmation and avoids colliding with the floating
 * collaborator cursor flag.
 */
export function resolvePendingCommandAction(
  commands: LiveBlockCommandState,
): PendingCommandAction | null {
  if (commands.inline.length > 0) {
    return { kind: "inline", shortcutGlyph: "↵" };
  }
  if (commands.hasDeletedCommand) {
    return { kind: "deleted", shortcutGlyph: "↵" };
  }
  if (commands.fences.length > 0) {
    return { kind: "fence", shortcutGlyph: "⌘↵" };
  }
  return null;
}

export function pendingCommandActionCopy(
  action: PendingCommandAction,
  locale: "zh" | "en",
): PendingCommandActionCopy {
  const tone = action.kind === "deleted" ? "destructive" : "primary";
  if (locale === "zh") {
    const touchConfirmLabel =
      action.kind === "deleted"
        ? "确认移除"
        : action.kind === "fence"
          ? "应用更改"
          : "确认执行";
    const desktopShort =
      action.kind === "deleted"
        ? "确认移除"
        : action.kind === "fence"
          ? "应用"
          : "确认";
    return {
      desktopConfirmLabel: `${action.shortcutGlyph} ${desktopShort}`,
      touchConfirmLabel,
      cancelLabel: "取消",
      tone,
    };
  }
  const touchConfirmLabel =
    action.kind === "deleted"
      ? "Confirm removal"
      : action.kind === "fence"
        ? "Apply"
        : "Confirm";
  return {
    desktopConfirmLabel: `${action.shortcutGlyph} ${touchConfirmLabel}`,
    touchConfirmLabel,
    cancelLabel: "Cancel",
    tone,
  };
}
