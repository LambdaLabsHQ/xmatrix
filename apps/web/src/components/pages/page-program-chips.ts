import { nornRunBlock, type NornRequestOption, type PageProgramLineTrace, type PageProgramOpenCard, type PageProgramRequest, type PageProgramStatus } from "@xmatrix/protocol";
import { pageSchema } from "@xmatrix/protocol/page-document";
import { Decoration, DecorationSet } from "prosemirror-view";
import { formatInlineTraceSummary, lineRangeOffsets } from "@/lib/norn-trace-lines";
import { markForeignEditorUiRoot } from "@/components/document/editor-foreign-ui";
import { userErrorMessage } from "@/lib/user-facing-error";
import { pressOpens } from "./page-chip-press";
import { drawProgramBranches, drawProgramFlow } from "./program-flow";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";

export type AnswerPageProgramCard = (input: {
  channelId: string;
  requestRef: string;
  outcome: "answered" | "refused";
  text: string;
}) => Promise<string | undefined>;

/**
 * A page's programs are its code blocks tagged `norn run`. The block stays
 * text people edit. Joined under it, from the Hub, is the program's flow
 * (program-flow.ts): each request it made with its answer, what it waits for
 * now, what it does after that, and how it ended. A block that does not run
 * as written says why there, and the code is marked where. Pressing the flow
 * opens the conversation the program works in.
 */
export const programsKey = new PluginKey<{ programs: Map<string, PageProgramStatus>; decorations: DecorationSet }>("page-programs");

/** Where a problem that names its place (`3:14 …`) is in the block's text, to the end of that word. */
export function problemRange(source: string, problem: string | undefined): { from: number; to: number } | null {
  const place = /^(\d+):(\d+)\s/u.exec(problem ?? "");
  if (!place) return null;
  const lines = source.split("\n");
  const line = Number(place[1]) - 1, column = Number(place[2]) - 1;
  if (line >= lines.length || column > lines[line]!.length) return null;
  const from = lines.slice(0, line).reduce((sum, each) => sum + each.length + 1, 0) + column;
  const word = /^[\w@~]+|^\S/u.exec(source.slice(from))?.[0].length ?? 0;
  return word ? { from, to: from + word } : null;
}

function resolveInlineCardOptions(card: PageProgramOpenCard["card"]): NornRequestOption[] {
  if (card.richOptions?.length) return card.richOptions;
  if (card.verb === "confirm") return [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }];
  if (card.verb === "choose" && card.options.length > 0) {
    return card.options.map((value) => ({ value, label: value, ...(value.includes("(") ? { takesWords: true } : {}) }));
  }
  return [];
}

function drawProgramOpenCards(
  openCards: readonly PageProgramOpenCard[],
  openConversation: (conversationId: string) => void,
  onAnswerOpenCard?: AnswerPageProgramCard,
  locale: "en" | "zh" = "en",
): HTMLElement {
  const zh = locale === "zh";
  const list = markForeignEditorUiRoot(document.createElement("div"));
  list.className = "mt-2 flex flex-col gap-2";
  list.dataset.testid = "page-program-open-cards";
  const stopBubble = (event: Event) => event.stopPropagation();
  list.addEventListener("mousedown", stopBubble);
  list.addEventListener("keydown", stopBubble);

  for (const entry of openCards) {
    const { card } = entry;
    const slip = document.createElement("div");
    slip.className = "rounded-[10px] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_35%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-4 py-3 text-left";
    slip.dataset.pageOpenCard = card.ref;

    const topRow = document.createElement("div");
    topRow.className = "flex flex-wrap items-center justify-between gap-2";
    const meta = document.createElement("span");
    meta.className = "inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground";
    meta.textContent = card.header ?? card.about ?? (zh ? "待处理" : "Pending");
    topRow.append(meta);

    const openLink = document.createElement("button");
    openLink.type = "button";
    openLink.className = "text-[11.5px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer";
    openLink.textContent = zh ? "前往对话 ↗" : "Open flow ↗";
    openLink.addEventListener("click", (event) => {
      event.preventDefault();
      openConversation(entry.channelId);
    });
    topRow.append(openLink);
    slip.append(topRow);

    const headline = document.createElement("div");
    headline.className = "mt-1 text-[13.5px] font-bold leading-snug text-foreground";
    headline.textContent = card.text.trim().split(/\n[ \t]*\n/u)[0]?.trim() || card.text;
    slip.append(headline);

    const controls = document.createElement("div");
    controls.className = "mt-2 flex flex-col gap-1.5";
    const statusLine = document.createElement("div");
    statusLine.className = "hidden text-[12.5px] font-semibold";

    const submit = async (text: string, displayLabel?: string) => {
      if (!onAnswerOpenCard || !text.trim()) return;
      controls.querySelectorAll("button, input").forEach((el) => { (el as HTMLButtonElement | HTMLInputElement).disabled = true; });
      statusLine.className = "mt-1.5 text-[12px] font-semibold text-muted-foreground";
      statusLine.textContent = zh ? "正在提交…" : "Submitting…";
      try {
        const refusal = await onAnswerOpenCard({
          channelId: entry.channelId,
          requestRef: card.ref,
          outcome: "answered",
          text: text.trim(),
        });
        if (refusal) {
          controls.querySelectorAll("button, input").forEach((el) => { (el as HTMLButtonElement | HTMLInputElement).disabled = false; });
          statusLine.className = "mt-1.5 text-[12px] font-semibold text-destructive";
          statusLine.textContent = refusal;
        } else {
          controls.remove();
          statusLine.className = "mt-2 text-[12.5px] font-semibold text-foreground";
          statusLine.textContent = zh
            ? `✓ 已选定：${displayLabel ?? text.trim()}`
            : `✓ Selected: ${displayLabel ?? text.trim()}`;
        }
      } catch (err) {
        controls.querySelectorAll("button, input").forEach((el) => { (el as HTMLButtonElement | HTMLInputElement).disabled = false; });
        statusLine.className = "mt-1.5 text-[12px] font-semibold text-destructive";
        statusLine.textContent = userErrorMessage(err, "Couldn't send your answer") ?? "Couldn't send your answer";
      }
    };

    const options = resolveInlineCardOptions(card);
    if (onAnswerOpenCard && options.length > 0 && card.selectionMode !== "multiple" && !options.some((opt) => opt.takesWords)) {
      const btnRow = document.createElement("div");
      btnRow.className = "flex flex-wrap items-center gap-1.5";
      for (const opt of options) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = opt.recommended
          ? "inline-flex items-center gap-1 rounded-lg bg-foreground px-2.5 py-1 text-[12.5px] font-semibold text-background hover:opacity-90 cursor-pointer"
          : "inline-flex items-center gap-1 rounded-lg bg-foreground/[0.07] px-2.5 py-1 text-[12.5px] font-semibold text-foreground hover:bg-foreground/[0.12] cursor-pointer";
        btn.textContent = opt.recommended
          ? (zh ? `${opt.label} · 推荐` : `${opt.label} · Recommended`)
          : opt.label;
        if (opt.description) btn.title = opt.description;
        btn.addEventListener("click", () => { void submit(opt.value, opt.label); });
        btnRow.append(btn);
      }
      controls.append(btnRow);
    } else if (onAnswerOpenCard && options.length > 0 && card.selectionMode === "multiple") {
      const chosen = new Set<string>();
      const listEl = document.createElement("div");
      listEl.className = "flex flex-col gap-1";
      for (const opt of options) {
        const label = document.createElement("label");
        label.className = "flex items-center gap-2 text-[12.5px] font-medium text-foreground cursor-pointer";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.addEventListener("change", () => {
          if (box.checked) chosen.add(opt.value);
          else chosen.delete(opt.value);
        });
        const textSpan = document.createElement("span");
        textSpan.textContent = opt.description ? `${opt.label} — ${opt.description}` : opt.label;
        label.append(box, textSpan);
        listEl.append(label);
      }
      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.className = "mt-1 w-fit rounded-lg bg-foreground px-2.5 py-1 text-[12px] font-semibold text-background hover:opacity-90 cursor-pointer";
      confirmBtn.textContent = zh ? "确认选择" : "Confirm selection";
      confirmBtn.addEventListener("click", () => {
        if (chosen.size > 0) void submit([...chosen].join(", "));
      });
      controls.append(listEl, confirmBtn);
    } else if (onAnswerOpenCard) {
      const form = document.createElement("form");
      form.className = "flex items-center gap-2";
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = zh ? "直接在这里输入回答…" : "Type your answer here…";
      input.className = "h-7 min-w-0 flex-1 rounded-md border border-border bg-background/60 px-2 text-[12.5px] text-foreground caret-current placeholder:text-muted-foreground";
      const sendBtn = document.createElement("button");
      sendBtn.type = "submit";
      sendBtn.className = "rounded-md bg-foreground px-2.5 py-1 text-[12px] font-semibold text-background hover:opacity-90 cursor-pointer";
      sendBtn.textContent = zh ? "提交" : "Submit";
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (input.value.trim()) void submit(input.value);
      });
      form.append(input, sendBtn);
      controls.append(form);
    }

    slip.append(controls, statusLine);
    list.append(slip);
  }
  return list;
}

function steps(
  program: PageProgramStatus | undefined,
  openConversation: (conversationId: string) => void,
  onAnswerOpenCard?: AnswerPageProgramCard,
  locale: "en" | "zh" = "en",
): HTMLElement {
  const box = document.createElement("button");
  box.className = "page-program-steps";
  box.type = "button";
  markForeignEditorUiRoot(box);
  pressOpens(box, program?.channelId, "Open the conversation it works in", openConversation);
  box.append(drawProgramFlow(program, { compact: true }).root);
  const hasBranches = Boolean(program?.branches?.length);
  const hasOpenCards = Boolean(program?.openCards?.length);
  if (!hasBranches && !hasOpenCards) return box;
  const surface = markForeignEditorUiRoot(document.createElement("div"));
  surface.className = "block w-full";
  surface.append(box);
  if (hasBranches) surface.append(drawProgramBranches(program!.branches!, openConversation));
  if (hasOpenCards) surface.append(drawProgramOpenCards(program!.openCards!, openConversation, onAnswerOpenCard, locale));
  return surface;
}

/** Maps Hub program statuses by both program name and `blockIndex` so Memory and Flow blocks resolve identically. */
export function buildProgramsMap(programs: readonly PageProgramStatus[]): Map<string, PageProgramStatus> {
  const map = new Map<string, PageProgramStatus>();
  for (const program of programs) {
    if (program.name) map.set(program.name, program);
    if (typeof program.blockIndex === "number") {
      map.set(String(program.blockIndex), program);
    }
  }
  return map;
}

function traceLineClass(status: PageProgramLineTrace["status"]): string {
  if (status === "waiting" || status === "active") return "rounded-[3px] bg-primary/[0.11]";
  if (status === "failed") return "rounded-[3px] bg-destructive/[0.12]";
  if (status === "skipped" || status === "unreached") return "opacity-50";
  return "";
}

function drawInlineTraceWidget(
  entry: PageProgramLineTrace,
  requests: readonly PageProgramRequest[],
): HTMLElement {
  const pill = document.createElement("span");
  const toneClass = entry.status === "waiting" || entry.status === "active"
    ? "border-primary/28 bg-[color-mix(in_oklch,var(--primary)_9%,var(--app-panel-paper,var(--background)))] text-primary"
    : entry.status === "failed"
      ? "border-destructive/28 bg-[color-mix(in_oklch,var(--destructive)_8%,var(--app-panel-paper,var(--background)))] text-destructive"
      : "border-foreground/[0.085] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_16%,var(--app-panel-paper,var(--background)))] text-muted-foreground";
  pill.className = `ml-[1.2ch] inline-block rounded-[5px] border px-[6px] py-[0.5px] align-baseline text-[0.86em] leading-[1.45] shadow-[0_1px_0_oklch(0.3_0.04_60/0.06)] select-none pointer-events-none ${toneClass}`;
  pill.dataset.status = entry.status;
  pill.dataset.kind = entry.kind;
  pill.contentEditable = "false";
  const summary = formatInlineTraceSummary(entry, requests);
  if (!summary) return pill;
  const prefix = entry.status === "waiting" || entry.status === "active"
    ? "● "
    : entry.status === "failed"
      ? "✗ "
      : entry.kind === "return"
        ? "⇒ "
        : entry.kind === "loop"
          ? "↻ "
          : "✓ ";
  const parts = [`${prefix}${summary.primary}`];
  if (summary.shape) parts.push(summary.shape);
  if (summary.private) parts.push("🔒");
  if (summary.duration) parts.push(summary.duration);
  if (summary.hits) parts.push(`×${summary.hits}`);
  if (summary.note) parts.push(summary.note);
  pill.textContent = parts.join(" · ");
  return pill;
}

function chipDecorations(doc: DocNode, programs: Map<string, PageProgramStatus>,
  openConversation: (conversationId: string) => void,
  onAnswerOpenCard?: AnswerPageProgramCard,
  getLocale?: () => "en" | "zh"): DecorationSet {
  const locale = getLocale?.() ?? "en";
  const decorations: Decoration[] = [];
  let runIndex = 0;
  // Only a block at the top of the page is a program, as the Hub reads it.
  doc.forEach((node, pos) => {
    if (node.type !== pageSchema.nodes.code_block) return;
    const block = nornRunBlock(node.attrs.language);
    if (!block) return;
    const indexKey = String(runIndex);
    runIndex += 1;
    const program = programs.get(indexKey) ?? programs.get(block.name);
    // The block and its steps are one surface.
    decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: "page-program-code" }));
    const wrong = problemRange(node.textContent, program?.problem);
    if (wrong) decorations.push(Decoration.inline(pos + 1 + wrong.from, pos + 1 + wrong.to, { class: "page-program-wrong" }));
    if (program?.trace?.length) {
      for (const entry of program.trace) {
        const offsets = lineRangeOffsets(node.textContent, entry.startLine, entry.endLine);
        if (!offsets) continue;
        const lineClass = traceLineClass(entry.status);
        if (offsets.to > offsets.from && lineClass) {
          decorations.push(Decoration.inline(pos + 1 + offsets.from, pos + 1 + offsets.to, {
            class: lineClass,
          }));
        }
        const summary = formatInlineTraceSummary(entry, program.requests);
        if (summary) {
          const anchorOffsets = entry.anchorLine === entry.startLine
            ? offsets
            : lineRangeOffsets(node.textContent, entry.anchorLine, entry.anchorLine);
          if (anchorOffsets) {
            decorations.push(Decoration.widget(
              pos + 1 + anchorOffsets.anchorEnd,
              () => drawInlineTraceWidget(entry, program.requests),
              {
                side: 1,
                ignoreSelection: true,
                key: `trace:${indexKey}:${entry.anchorLine}:${entry.status}:${summary.primary}:${summary.shape ?? ""}:${summary.duration ?? ""}:${summary.note ?? ""}:${summary.hits ?? ""}`,
              },
            ));
          }
        }
      }
    }
    // Keep open request card DOM mounted across minute ticks so in-progress
    // freeform input / checkbox selections are never wiped while typing.
    const minuteBucket = program?.openCards?.length ? "interactive" : String(Math.floor(Date.now() / 60_000));
    decorations.push(Decoration.widget(pos + node.nodeSize, () => steps(program, openConversation, onAnswerOpenCard, locale),
      {
        side: -1,
        ignoreSelection: true,
        stopEvent: () => true,
        key: `program:${block.name}:${indexKey}:${locale}:${JSON.stringify(program ?? null)}:${minuteBucket}`,
      }));
  });
  return DecorationSet.create(doc, decorations);
}

/** Whether the page holds a program block: whether its programs are worth asking the Hub about. */
function holdsProgram(doc: DocNode): boolean {
  let found = false;
  doc.forEach((node) => {
    found ||= node.type === pageSchema.nodes.code_block && nornRunBlock(node.attrs.language) !== null;
  });
  return found;
}

export function programChips(
  openConversation: (conversationId: string) => void,
  onPresent: (present: boolean) => void,
  onAnswerOpenCard?: AnswerPageProgramCard,
  getLocale?: () => "en" | "zh",
): Plugin {
  return new Plugin({
    view(editor) {
      let present = holdsProgram(editor.state.doc);
      onPresent(present);
      return { update(view, previous) {
        if (view.state.doc === previous.doc) return;
        const now = holdsProgram(view.state.doc);
        if (now !== present) onPresent(present = now);
      } };
    },
    key: programsKey,
    state: {
      init: (_config, editor) => ({ programs: new Map<string, PageProgramStatus>(),
        decorations: chipDecorations(editor.doc, new Map(), openConversation, onAnswerOpenCard, getLocale) }),
      apply(tr, value, _old, editor) {
        const programs = (tr.getMeta(programsKey) as Map<string, PageProgramStatus> | undefined) ?? value.programs;
        if (programs === value.programs && !tr.docChanged) return value;
        return { programs, decorations: chipDecorations(editor.doc, programs, openConversation, onAnswerOpenCard, getLocale) };
      },
    },
    props: { decorations: (editor) => programsKey.getState(editor)?.decorations },
  });
}
