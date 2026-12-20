/**
 * Single Source of Truth for fenced code block layout, header bar, line-wrap,
 * copy control, and >26-line collapse behavior shared verbatim across:
 *   - Flow Read (`MarkdownCodeBlock` in `page-doc-react-renderer.tsx`)
 *   - Flow / Memory Edit (`LiveBlockCodeBlockNodeView` in `live-block-node-views.ts`)
 *   - CSS Cascade Level 5 parity verifier (`channel-edit-layout-parity.test.cjs`)
 */
import { channelEditCodeBlockCollapsed } from "@xmatrix/core-mbt";

export type CodeLanguageKind = "terminal" | "data" | "diagram" | "source";

export const LONG_CODE_LINE_THRESHOLD = 26;

export const CODE_BLOCK_CARD_BASE_CLASS =
  "app-paper-card message-code-block group/code relative mt-2.5 w-full min-w-0 max-w-full overflow-hidden border-0! shadow-none! bg-[color-mix(in_oklch,var(--foreground)_4%,var(--app-panel-paper,oklch(0.976_0.005_85)))]! first:mt-0";

export const CODE_BLOCK_CARD_STANDALONE_RADIUS = "rounded-[10px]!";
export const CODE_BLOCK_CARD_PROGRAM_RADIUS = "rounded-t-[10px]! rounded-b-none!";

export const CODE_BLOCK_HEADER_CLASS =
  "flex min-h-[30px] min-w-0 items-center justify-between gap-2 bg-transparent px-3.5 py-1 [box-shadow:inset_0_-1px_0_color-mix(in_oklch,var(--foreground)_5.5%,transparent)]";

export const CODE_BLOCK_LANGUAGE_CLASS =
  "message-code-language flex min-w-0 items-center gap-1.5 font-sans text-[12px] font-semibold leading-4 text-muted-foreground p-0";

export const CODE_BLOCK_LINE_COUNT_CLASS =
  "shrink-0 font-mono text-[10.5px] tabular-nums text-muted-foreground/75 select-none";

export const CODE_BLOCK_WRAP_BUTTON_BASE_CLASS =
  "inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-[5px]! transition";

export const CODE_BLOCK_WRAP_BUTTON_ACTIVE_CLASS = "bg-foreground/[0.09] text-foreground";
export const CODE_BLOCK_WRAP_BUTTON_IDLE_CLASS =
  "text-muted-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground";

export const CODE_BLOCK_COPY_BUTTON_CLASS =
  "message-code-copy inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-[5px]! px-1.5 text-[11px] font-medium text-muted-foreground/85 transition hover:bg-foreground/[0.07] hover:text-foreground";

export const CODE_BLOCK_MODE_BUTTON_CLASS =
  "message-code-mode inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-[5px]! px-1.5 text-[11px] font-medium text-muted-foreground/85 transition hover:bg-foreground/[0.07] hover:text-foreground";

export const CODE_BLOCK_MERMAID_CANVAS_CLASS =
  "message-mermaid-canvas flex w-full min-w-0 justify-center overflow-x-auto px-4 py-4 [-webkit-overflow-scrolling:touch] overscroll-x-contain touch-pan-x touch-pan-y [scrollbar-width:thin] [scrollbar-color:color-mix(in_oklch,var(--foreground)_24%,transparent)_transparent] [&_svg]:block [&_svg]:h-auto [&_svg]:max-w-full";

export const CODE_BLOCK_MERMAID_ERROR_CLASS =
  "flex items-center gap-1.5 px-3.5 pt-2.5 pb-0.5 text-[11.5px] font-medium text-destructive/90";

export const CODE_BLOCK_COLLAPSED_WRAP_CLASS = "relative max-h-[26rem] overflow-hidden";

export const CODE_BLOCK_PRE_BASE_CLASS =
  "message-code-scroll m-0! w-full max-w-full overflow-x-auto border-0! rounded-none! bg-transparent! shadow-none! text-xs leading-5 whitespace-pre [-webkit-overflow-scrolling:touch] overscroll-x-contain touch-pan-x touch-pan-y [scrollbar-width:thin] [scrollbar-color:color-mix(in_oklch,var(--foreground)_24%,transparent)_transparent]";

export const CODE_BLOCK_PRE_PADDING_NORMAL = "px-3.5 py-2.5";
export const CODE_BLOCK_PRE_PADDING_TRACE = "px-0 py-1.5";

export const CODE_BLOCK_CODE_BASE_CLASS =
  "block border-0! rounded-none! bg-transparent! p-0 pr-3.5! shadow-none! font-mono text-inherit leading-inherit";

export const CODE_BLOCK_CODE_UNWRAPPED_CLASS = "min-w-max whitespace-pre";
export const CODE_BLOCK_CODE_WRAPPED_CLASS = "whitespace-pre-wrap break-words";

export const CODE_BLOCK_FADE_CLASS =
  "pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[color-mix(in_oklch,var(--foreground)_4%,var(--app-panel-paper,oklch(0.976_0.005_85)))] to-transparent";

export const CODE_BLOCK_EXPAND_BUTTON_CLASS =
  "flex w-full cursor-pointer items-center justify-center gap-1.5 bg-transparent py-1.5 text-[11.5px] font-medium text-muted-foreground transition hover:bg-[color-mix(in_oklch,var(--foreground)_3%,transparent)] hover:text-foreground [box-shadow:inset_0_1px_0_color-mix(in_oklch,var(--foreground)_5.5%,transparent)]";

export function countCodeLines(text: string): number {
  return text ? text.split("\n").length : 0;
}

export function shouldCollapseLongCode(input: {
  readonly lineCount: number;
  readonly hasTrace: boolean;
  readonly userExpanded: boolean;
  readonly caretInside: boolean;
}): boolean {
  return channelEditCodeBlockCollapsed({
    lineCount: input.lineCount,
    threshold: LONG_CODE_LINE_THRESHOLD,
    hasTrace: input.hasTrace,
    userExpanded: input.userExpanded,
    caretInside: input.caretInside,
  });
}

const SVG_NS = "http://www.w3.org/2000/svg";

export function buildDocumentIconSvg(
  doc: Document,
  className: string,
  paths: readonly string[],
  options?: { readonly circle?: { readonly cx: string; readonly cy: string; readonly r: string } },
): HTMLElement | SVGSVGElement {
  if (typeof doc.createElementNS !== "function") {
    const fallback = doc.createElement("span");
    fallback.className = className;
    fallback.setAttribute("aria-hidden", "true");
    return fallback;
  }
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  if (options?.circle) {
    const circle = doc.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", options.circle.cx);
    circle.setAttribute("cy", options.circle.cy);
    circle.setAttribute("r", options.circle.r);
    svg.append(circle);
  }
  for (const d of paths) {
    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

const LANG_ICON_PATHS: Record<CodeLanguageKind, readonly string[]> = {
  terminal: ["m4 17 6-6-6-6", "M12 19h8"],
  data: [
    "M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1",
    "M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1",
  ],
  diagram: [
    "M3 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z",
    "M7 11v4a2 2 0 0 0 2 2h4",
    "M13 15a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2Z",
  ],
  source: [
    "M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4",
    "M14 2v4a2 2 0 0 0 2 2h4",
    "m5 12-3 3 3 3",
    "m9 18 3-3-3-3",
  ],
};

const CODE_ICON_PATHS = ["m16 18 6-6-6-6", "m8 6-6 6 6 6"];
const EYE_ICON_PATHS = [
  "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
];
const EYE_ICON_CIRCLE = { cx: "12", cy: "12", r: "3" } as const;

const WRAP_ICON_PATHS = [
  "M3 6h18",
  "M3 12h15a3 3 0 1 1 0 6h-4",
  "m16 16-2 2 2 2",
  "M3 18h7",
];

export const COPY_ICON_PATHS = [
  "M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z",
  "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
];

export const CHECK_ICON_PATHS = ["M20 6 9 17l-5-5"];
const CHEVRON_DOWN_PATHS = ["m6 9 6 6 6-6"];

export interface CodeBlockHeaderDomRefs {
  readonly header: HTMLDivElement;
  readonly iconSlot: HTMLSpanElement;
  readonly labelSpan: HTMLSpanElement;
  readonly lineCountSpan: HTMLSpanElement;
  readonly modeButton: HTMLButtonElement;
  readonly wrapButton: HTMLButtonElement;
  readonly copyButton: HTMLButtonElement;
  lastKind?: CodeLanguageKind;
}

export function createCodeBlockHeaderDom(
  doc: Document,
  handlers: {
    readonly onToggleWrap: () => void;
    readonly onCopy: () => void;
    readonly onToggleMode?: () => void;
  },
): CodeBlockHeaderDomRefs {
  const header = doc.createElement("div");
  header.className = CODE_BLOCK_HEADER_CLASS;
  header.contentEditable = "false";
  header.dataset.inlineEditBypass = "true";

  const left = doc.createElement("div");
  left.className = "flex min-w-0 items-center gap-2";

  const langBox = doc.createElement("div");
  langBox.className = CODE_BLOCK_LANGUAGE_CLASS;
  const iconSlot = doc.createElement("span");
  iconSlot.className = "inline-flex shrink-0 items-center";
  const labelSpan = doc.createElement("span");
  labelSpan.className = "truncate";
  langBox.append(iconSlot, labelSpan);

  const lineCountSpan = doc.createElement("span");
  lineCountSpan.className = CODE_BLOCK_LINE_COUNT_CLASS;
  lineCountSpan.hidden = true;

  left.append(langBox, lineCountSpan);

  const right = doc.createElement("div");
  right.className = "flex shrink-0 items-center gap-0.5";

  const modeButton = doc.createElement("button");
  modeButton.type = "button";
  modeButton.className = CODE_BLOCK_MODE_BUTTON_CLASS;
  modeButton.hidden = true;
  modeButton.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  modeButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handlers.onToggleMode?.();
  });

  const wrapButton = doc.createElement("button");
  wrapButton.type = "button";
  wrapButton.className = `${CODE_BLOCK_WRAP_BUTTON_BASE_CLASS} ${CODE_BLOCK_WRAP_BUTTON_IDLE_CLASS}`;
  wrapButton.title = "Wrap long lines";
  wrapButton.setAttribute("aria-label", "Wrap long lines");
  wrapButton.setAttribute("aria-pressed", "false");
  wrapButton.append(buildDocumentIconSvg(doc, "size-3.5", WRAP_ICON_PATHS));
  wrapButton.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  wrapButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handlers.onToggleWrap();
  });

  const copyButton = doc.createElement("button");
  copyButton.type = "button";
  copyButton.className = CODE_BLOCK_COPY_BUTTON_CLASS;
  copyButton.title = "Copy code";
  copyButton.setAttribute("aria-label", "Copy code");
  copyButton.append(buildDocumentIconSvg(doc, "size-3.5", COPY_ICON_PATHS));
  copyButton.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  copyButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handlers.onCopy();
  });

  right.append(modeButton, wrapButton, copyButton);
  header.append(left, right);

  return { header, iconSlot, labelSpan, lineCountSpan, modeButton, wrapButton, copyButton };
}

export function syncMermaidModeButtonDom(
  modeButton: HTMLButtonElement,
  showSource: boolean,
): void {
  const doc = modeButton.ownerDocument ?? document;
  const modeLabel = showSource ? "Diagram" : "Code";
  const modeTitle = showSource ? "Show rendered diagram" : "View Mermaid source";
  modeButton.title = modeTitle;
  modeButton.setAttribute("aria-label", modeTitle);
  modeButton.setAttribute("aria-pressed", showSource ? "true" : "false");
  const modeIcon = showSource
    ? buildDocumentIconSvg(doc, "size-3.5", EYE_ICON_PATHS, { circle: EYE_ICON_CIRCLE })
    : buildDocumentIconSvg(doc, "size-3.5", CODE_ICON_PATHS);
  const modeText = doc.createElement("span");
  modeText.textContent = modeLabel;
  modeButton.replaceChildren(modeIcon, modeText);
}

export function syncCodeBlockHeaderDom(
  refs: CodeBlockHeaderDomRefs,
  state: {
    readonly language: string;
    readonly displayName: string;
    readonly kind: CodeLanguageKind;
    readonly lineCount: number;
    readonly wrapped: boolean;
    readonly copied: boolean;
    readonly isMermaid?: boolean;
    readonly showMermaidSource?: boolean;
  },
): void {
  const doc = refs.header.ownerDocument ?? document;
  if (refs.lastKind !== state.kind) {
    refs.iconSlot.replaceChildren(
      buildDocumentIconSvg(doc, "size-3.5 shrink-0 opacity-80", LANG_ICON_PATHS[state.kind]),
    );
    refs.lastKind = state.kind;
  }
  refs.labelSpan.textContent = state.language ? state.displayName : "Code";
  const showingDiagram = Boolean(state.isMermaid && !state.showMermaidSource);
  if (!showingDiagram && state.lineCount >= 12) {
    refs.lineCountSpan.hidden = false;
    refs.lineCountSpan.textContent = `${state.lineCount} lines`;
  } else {
    refs.lineCountSpan.hidden = true;
    refs.lineCountSpan.textContent = "";
  }

  if (state.isMermaid) {
    refs.modeButton.hidden = false;
    syncMermaidModeButtonDom(refs.modeButton, Boolean(state.showMermaidSource));
  } else {
    refs.modeButton.hidden = true;
  }

  refs.wrapButton.hidden = showingDiagram;
  refs.wrapButton.className = `${CODE_BLOCK_WRAP_BUTTON_BASE_CLASS} ${
    state.wrapped ? CODE_BLOCK_WRAP_BUTTON_ACTIVE_CLASS : CODE_BLOCK_WRAP_BUTTON_IDLE_CLASS
  }`;
  refs.wrapButton.title = state.wrapped ? "Disable line wrap" : "Wrap long lines";
  refs.wrapButton.setAttribute("aria-label", state.wrapped ? "Disable line wrap" : "Wrap long lines");
  refs.wrapButton.setAttribute("aria-pressed", state.wrapped ? "true" : "false");

  refs.copyButton.title = state.copied ? "Copied" : "Copy code";
  refs.copyButton.setAttribute("aria-label", state.copied ? "Copied" : "Copy code");
  if (state.copied) {
    const checkSvg = buildDocumentIconSvg(
      doc,
      "size-3.5 text-[var(--code-ink-string,oklch(0.45_0.1_145))]",
      CHECK_ICON_PATHS,
    );
    const copiedLabel = doc.createElement("span");
    copiedLabel.className = "hidden sm:inline";
    copiedLabel.textContent = "Copied";
    refs.copyButton.replaceChildren(checkSvg, copiedLabel);
  } else {
    refs.copyButton.replaceChildren(buildDocumentIconSvg(doc, "size-3.5", COPY_ICON_PATHS));
  }
}

export interface CodeBlockExpandDomRefs {
  readonly button: HTMLButtonElement;
  readonly chevron: HTMLElement | SVGSVGElement;
  readonly textSpan: HTMLSpanElement;
}

export function createCodeBlockExpandDom(
  doc: Document,
  onToggle: () => void,
): CodeBlockExpandDomRefs {
  const button = doc.createElement("button");
  button.type = "button";
  button.contentEditable = "false";
  button.dataset.inlineEditBypass = "true";
  button.className = CODE_BLOCK_EXPAND_BUTTON_CLASS;
  const chevron = buildDocumentIconSvg(doc, "size-3.5 transition-transform duration-150", CHEVRON_DOWN_PATHS);
  const textSpan = doc.createElement("span");
  button.append(chevron, textSpan);
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onToggle();
  });
  return { button, chevron, textSpan };
}

export function syncCodeBlockExpandDom(
  refs: CodeBlockExpandDomRefs,
  lineCount: number,
  expanded: boolean,
): void {
  refs.chevron.setAttribute(
    "class",
    `size-3.5 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`,
  );
  refs.textSpan.textContent = expanded ? "Collapse code" : `Show all ${lineCount} lines`;
}
