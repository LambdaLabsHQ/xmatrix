"use client";

import {
  activatesDocumentLink, isDirectOpenDocumentLink, isExternalDocumentLinkProtocol,
  isOpenableDocumentLinkProtocol, resolveDocumentLinkHref, startLinkSelection,
} from "../document/document-link";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
import { pageSchema } from "@xmatrix/protocol/page-document";
import { parseMathMarkdownSource } from "@xmatrix/protocol";
import { DOMSerializer, type Node as DocNode } from "prosemirror-model";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { codeBlockFoldKey, useDocumentBlockFoldStore } from "@/components/document/block-fold-store";
import {
  getCachedMermaidSvg,
  hydrateMermaidCanvasElement,
  isMermaidLanguage,
  normalizeMermaidSource,
} from "@/components/document/mermaid-renderer";
import {
  MATH_BLOCK_CLASS,
  MATH_INLINE_CLASS,
  getCachedMathHtml,
  hydrateMathElement,
} from "@/components/document/math-renderer";
import type { CollaborativeCursorNodeOptions } from "@/components/pages/collaborative-cursor";
import {
  LiveBlockCollaborativeCursorPortals,
  LiveBlockCollaborativeCursorRegistry,
  toPrimaryCollaborativeCursorOptions,
} from "./live-block-collaborative-decorations";
import type { RichMessageCollaborativeCursor } from "./workspace-shell-rich-message";
import {
  decorateDocumentAttributedQuotes,
  decorateDocumentCallouts,
  decorateDocumentTaskLists,
} from "@/components/document/static-document-decorators";
import {
  CODE_BLOCK_CARD_BASE_CLASS,
  CODE_BLOCK_CARD_STANDALONE_RADIUS,
  CODE_BLOCK_CODE_BASE_CLASS,
  CODE_BLOCK_CODE_UNWRAPPED_CLASS,
  CODE_BLOCK_COLLAPSED_WRAP_CLASS,
  CODE_BLOCK_FADE_CLASS,
  CODE_BLOCK_MERMAID_CANVAS_CLASS,
  CODE_BLOCK_MERMAID_ERROR_CLASS,
  CODE_BLOCK_PRE_BASE_CLASS,
  CODE_BLOCK_PRE_PADDING_NORMAL,
  LONG_CODE_LINE_THRESHOLD,
  countCodeLines,
  createCodeBlockExpandDom,
  createCodeBlockHeaderDom,
  shouldCollapseLongCode,
  syncCodeBlockExpandDom,
  syncCodeBlockHeaderDom,
  syncMermaidModeButtonDom,
} from "@/components/document/code-block-frame";
import { copyQuote, decorateQuoteCopyButtons } from "../document/quote-copy";
import { taskCheckboxClass } from "@/components/document/task-card-classes";
import { markShortCells } from "@/components/pages/page-table-cells";
import {
  codeLanguageLabel,
  highlightCode,
  loadHighlighter,
  loadedHighlighter,
} from "./code-highlight";
import {
  armPointerDownEditIntent,
  clearPointerDownEditIntent,
  isAppleContextMenuCtrlClick,
  isCrossDocumentPointerIntent,
  resolveDomSelectionRangeInMarkdown,
} from "./live-block-dom-helpers";
import { editableMarkdownOf } from "./live-block-editor-helpers";
import { buildInitialDoc } from "./live-block-editor-utils";
import { MESSAGE_TABLE_CLASS_NAME, MESSAGE_TABLE_SCROLL_CLASS_NAME } from "./live-block-node-views";
import { rememberTaskPress, serializedTaskEdit } from "./task-checkbox-edit";
import type { LiveBlockCaretTarget, LiveBlockEditorProps } from "./live-block-editor";

const CHANNEL_REF_HINT_RE = /(?:^|[\s(])#(?!#)(?=[a-zA-Z0-9_-])/u;
const NON_RESTING_BODY_TOKENS = [
  "@", "＠", "[[", "page:", "channel:", "xmatrix:connector/", "attachment:", "![", "github.com/", "```norn",
] as const;
const RESTING_INTERACTIVE_TARGET =
  "a, button, [data-task-checkbox], [data-resting-code-action], [data-resting-mermaid-canvas], [data-working-cursor-caret]";
const RESTING_MATH_SPECS = [
  {
    selector: "pre[data-markdown]",
    displayMode: true,
    tag: "div",
    className: MATH_BLOCK_CLASS,
    kind: "block",
  },
  {
    selector: "code[data-markdown]",
    displayMode: false,
    tag: "span",
    className: MATH_INLINE_CLASS,
    kind: "inline",
  },
] as const;

export function canRenderBodyAsRestingSurface(body: string): boolean {
  return !NON_RESTING_BODY_TOKENS.some((tok) => body.includes(tok)) && !CHANNEL_REF_HINT_RE.test(body);
}

function isTrailingCursorEntry(
  entry: {
    readonly editStartOffset?: number;
    readonly editEndOffset?: number;
    readonly selectionStart?: number;
    readonly selectionEnd?: number;
    readonly streaming?: boolean;
    readonly typing?: boolean;
  },
  bodyLength: number,
): boolean {
  if (entry.streaming || entry.typing) return false;
  if (typeof entry.selectionStart === "number" || typeof entry.selectionEnd === "number") return false;
  if (typeof entry.editEndOffset === "number" && entry.editEndOffset < bodyLength) return false;
  if (typeof entry.editStartOffset === "number" && entry.editStartOffset < bodyLength) return false;
  return true;
}

export function canRenderTrailingCollaborativeCursor(
  cursor: RichMessageCollaborativeCursor | undefined,
  body: string,
): boolean {
  if (!cursor) return true;
  if (cursor.extraSelections?.length) return false;
  if (body.includes("```") || body.includes("- [") || body.includes("|")) return false;
  return isTrailingCursorEntry(cursor, body.length)
    && (cursor.extraCursors?.every((extra) => isTrailingCursorEntry(extra, body.length)) ?? true);
}

export function canUseRestingLiveBlockSurface(props: LiveBlockEditorProps): boolean {
  if (!props.persistent || props.mode !== "edit" || props.autoFocus !== false) return false;
  if (props.initialDirty || props.focusRequest || props.initialFiles?.length) return false;
  if (props.collaborativeSelections?.length || props.externalCursors?.length) return false;
  if (!canRenderTrailingCollaborativeCursor(props.collaborativeCursor, props.initialBody)) return false;
  if (props.commentAnchors?.length || props.programs?.length || props.inlineEmbeds || props.existingAttachments?.length) {
    return false;
  }
  return canRenderBodyAsRestingSurface(props.initialBody);
}

const restingSerializer = new DOMSerializer(
  {
    ...DOMSerializer.nodesFromSchema(pageSchema),
    list_item: (node: DocNode) => {
      const checked = node.attrs.checked as boolean | null;
      if (checked === null) return ["li", { class: "", "data-checked": "" }, ["div", 0]];
      const stepState = checked ? "done" : "pending";
      const checkboxClass = taskCheckboxClass(stepState);
      return [
        "li",
        { class: "page-task", "data-checked": String(checked), "data-step-state": stepState },
        [
          "input",
          {
            type: "checkbox",
            tabindex: "-1",
            "data-task-checkbox": checked ? "checked" : "unchecked",
            "data-step-state": stepState,
            ...(checkboxClass ? { class: checkboxClass } : {}),
            ...(checked ? { checked: "" } : {}),
          },
        ],
        ["div", 0],
      ];
    },
    table: () => {
      const tabIndex = tableScrollWrapperTabIndex(false);
      return [
        "div",
        {
          class: MESSAGE_TABLE_SCROLL_CLASS_NAME,
          ...(tabIndex !== undefined ? { tabindex: String(tabIndex) } : {}),
        },
        ["table", { class: MESSAGE_TABLE_CLASS_NAME }, ["tbody", 0]],
      ];
    },
  },
  DOMSerializer.marksFromSchema(pageSchema),
);

const restingPlainHtmlCache = new WeakMap<DocNode, string>();
const restingHighlightedHtmlCache = new WeakMap<DocNode, string>();
const restingHasCodeCache = new WeakMap<DocNode, boolean>();
const restingHasMathCache = new WeakMap<DocNode, boolean>();

function cachedDocHas(
  cache: WeakMap<DocNode, boolean>,
  doc: DocNode,
  match: (node: DocNode) => boolean,
  skipTextblocks = false,
): boolean {
  const cached = cache.get(doc);
  if (cached !== undefined) return cached;
  let found = false;
  doc.descendants((node) => {
    if (found) return false;
    if (match(node)) {
      found = true;
      return false;
    }
    return skipTextblocks ? !node.isTextblock : true;
  });
  cache.set(doc, found);
  return found;
}

const docHasMath = (doc: DocNode) => cachedDocHas(restingHasMathCache, doc, (node) =>
  (node.type === pageSchema.nodes.markdown && Boolean(parseMathMarkdownSource(node.textContent, true)))
  || (node.type === pageSchema.nodes.markdown_inline && Boolean(parseMathMarkdownSource(String(node.attrs.source ?? ""), false))),
);

const docHasCodeBlock = (doc: DocNode) =>
  cachedDocHas(restingHasCodeCache, doc, (node) => node.type === pageSchema.nodes.code_block, true);

function decorateRestingMathElements(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const spec of RESTING_MATH_SPECS) {
    for (const el of Array.from(target.querySelectorAll<HTMLElement>(spec.selector))) {
      const raw = el.textContent ?? "";
      const parsed = parseMathMarkdownSource(raw, spec.displayMode);
      if (!parsed) continue;
      const host = doc.createElement(spec.tag);
      host.className = spec.className;
      host.dataset.mathFormula = spec.kind;
      host.dataset.mathTex = parsed.tex;
      host.dataset.mathRaw = raw;
      const cached = getCachedMathHtml(parsed.tex, spec.displayMode);
      if (cached !== null) {
        host.innerHTML = cached;
        host.dataset.mathState = "ready";
      } else {
        host.textContent = raw;
        host.dataset.mathState = "loading";
      }
      el.replaceWith(host);
    }
  }
}

function normalizedFenceLanguage(raw: string): string {
  return /^([A-Za-z0-9_+-]+)/u.exec(raw.trim())?.[1] ?? "";
}

function decorateRestingCodeBlocks(target: HTMLElement, hljs: ReturnType<typeof loadedHighlighter>): void {
  const doc = target.ownerDocument;
  for (const pre of Array.from(target.querySelectorAll("pre"))) {
    const code = pre.firstElementChild?.tagName === "CODE" ? (pre.firstElementChild as HTMLElement) : null;
    if (!code) continue;
    const language = normalizedFenceLanguage(pre.getAttribute("data-language") ?? code.getAttribute("data-language") ?? "");
    const rawCode = code.textContent ?? "";
    const rawText = rawCode.replace(/\n$/u, "");
    const lineCount = countCodeLines(rawText);
    const label = codeLanguageLabel(language);
    const isMermaid = isMermaidLanguage(language) && Boolean(normalizeMermaidSource(rawText));

    const card = doc.createElement("div");
    card.className = `${CODE_BLOCK_CARD_BASE_CLASS} ${CODE_BLOCK_CARD_STANDALONE_RADIUS}`;
    if (language) {
      card.dataset.language = language;
      card.dataset.languageLabel = label.name;
    }
    if (isMermaid) card.dataset.mermaid = "true";

    const headerRefs = createCodeBlockHeaderDom(doc, { onToggleWrap: () => {}, onCopy: () => {} });
    syncCodeBlockHeaderDom(headerRefs, {
      language, displayName: label.name, kind: label.kind, lineCount,
      wrapped: false, copied: false, isMermaid, showMermaidSource: false,
    });
    headerRefs.copyButton.dataset.restingCodeAction = "copy";
    headerRefs.wrapButton.dataset.restingCodeAction = "wrap";
    headerRefs.modeButton.dataset.restingCodeAction = "mermaid-toggle";

    const bodyWrap = doc.createElement("div");
    bodyWrap.dataset.restingCodeBody = "true";
    const preEl = doc.createElement("pre");
    preEl.className = `${CODE_BLOCK_PRE_BASE_CLASS} ${CODE_BLOCK_PRE_PADDING_NORMAL}`;
    if (language) preEl.dataset.language = language;

    const codeEl = doc.createElement("code");
    codeEl.className = `${CODE_BLOCK_CODE_BASE_CLASS} ${CODE_BLOCK_CODE_UNWRAPPED_CLASS}`;
    const highlighted = hljs ? highlightCode(hljs, rawCode, language) : null;
    if (highlighted !== null) codeEl.innerHTML = highlighted;
    else codeEl.textContent = rawCode;
    preEl.append(codeEl);
    bodyWrap.append(preEl);

    const isCollapsibleLong = !isMermaid && lineCount > LONG_CODE_LINE_THRESHOLD;
    if (!isMermaid && shouldCollapseLongCode({
      lineCount,
      hasTrace: false,
      userExpanded: false,
      caretInside: false,
    })) {
      bodyWrap.className = CODE_BLOCK_COLLAPSED_WRAP_CLASS;
      const fade = doc.createElement("div");
      fade.setAttribute("aria-hidden", "true");
      fade.className = CODE_BLOCK_FADE_CLASS;
      bodyWrap.append(fade);
    }

    if (isMermaid) {
      const canvas = doc.createElement("div");
      canvas.className = CODE_BLOCK_MERMAID_CANVAS_CLASS;
      canvas.dataset.restingMermaidCanvas = "true";
      canvas.dataset.mermaidCanvas = "true";
      const cachedSvg = getCachedMermaidSvg(rawText);
      if (cachedSvg !== null) {
        canvas.innerHTML = cachedSvg;
        canvas.dataset.mermaidState = "ready";
      } else {
        canvas.dataset.mermaidState = "loading";
        canvas.textContent = "Rendering diagram…";
      }
      const errorBanner = doc.createElement("div");
      errorBanner.className = CODE_BLOCK_MERMAID_ERROR_CLASS;
      errorBanner.dataset.restingMermaidError = "true";
      errorBanner.hidden = true;
      bodyWrap.hidden = true;
      card.append(headerRefs.header, canvas, errorBanner, bodyWrap);
    } else {
      card.append(headerRefs.header, bodyWrap);
    }
    if (isCollapsibleLong) {
      const expandRefs = createCodeBlockExpandDom(doc, () => {});
      syncCodeBlockExpandDom(expandRefs, lineCount, false);
      expandRefs.button.dataset.restingCodeAction = "expand";
      card.append(expandRefs.button);
    }
    pre.replaceWith(card);
  }
}

function escapeRestingHtmlText(raw: string): string {
  return !raw.includes("&") && !raw.includes("<") && !raw.includes(">")
    ? raw
    : raw.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
}

export function renderRestingBlockHtml(doc: DocNode): string {
  if (typeof document === "undefined") return "";
  const hljs = loadedHighlighter();
  const cache = hljs ? restingHighlightedHtmlCache : restingPlainHtmlCache;
  const cached = cache.get(doc);
  if (cached !== undefined) return cached;

  if (doc.childCount === 1 && doc.firstChild?.type === pageSchema.nodes.paragraph) {
    const first = doc.firstChild;
    if (first.childCount === 0) {
      const emptyHtml = '<p><br class="ProseMirror-trailingBreak"></p>';
      cache.set(doc, emptyHtml);
      return emptyHtml;
    }
    const child = first.firstChild;
    if (first.childCount === 1 && child?.isText && child.marks.length === 0) {
      const plainHtml = `<p>${escapeRestingHtmlText(child.text ?? "")}</p>`;
      cache.set(doc, plainHtml);
      return plainHtml;
    }
  }

  const container = document.createElement("div");
  container.appendChild(restingSerializer.serializeFragment(doc.content, { document }));
  for (const block of container.querySelectorAll("p, h1, h2, h3, h4, h5, h6")) {
    if (!block.firstChild) {
      const br = document.createElement("br");
      br.className = "ProseMirror-trailingBreak";
      block.append(br);
    }
  }
  if (docHasCodeBlock(doc)) decorateRestingCodeBlocks(container, hljs);
  if (docHasMath(doc)) decorateRestingMathElements(container);
  if (container.querySelector("li.page-task")) decorateDocumentTaskLists(container);
  if (container.querySelector("blockquote")) {
    decorateDocumentCallouts(container);
    decorateDocumentAttributedQuotes(container);
    decorateQuoteCopyButtons(container);
  }
  if (container.querySelector("table")) markShortCells(container);

  const html = container.innerHTML;
  cache.set(doc, html);
  return html;
}

function findLastRestingTextblock(root: HTMLElement): HTMLElement {
  let current: HTMLElement = root;
  for (let depth = 0; depth < 8; depth += 1) {
    const last = current.lastElementChild;
    if (!(last instanceof HTMLElement)) break;
    if (last.tagName === "P" || /^H[1-6]$/u.test(last.tagName)) return last;
    if (["UL", "OL", "LI", "BLOCKQUOTE", "DIV"].includes(last.tagName)) {
      current = last;
      continue;
    }
    break;
  }
  return current;
}

interface RestingTrailingCursorSpec {
  readonly key: string;
  readonly options: CollaborativeCursorNodeOptions;
}

function collectRestingTrailingCursorSpecs(
  cursor: RichMessageCollaborativeCursor | undefined,
  textOffset: number,
  blockId?: string,
): readonly RestingTrailingCursorSpec[] {
  if (!cursor) return [];
  const resolvedBlockId = cursor.blockId ?? blockId;
  return [
    {
      key: cursor.actorKey ?? `${cursor.actorKind}:${cursor.label ?? "primary"}`,
      options: toPrimaryCollaborativeCursorOptions(cursor, textOffset, resolvedBlockId),
    },
    ...(cursor.extraCursors ?? []).map((extra, i) => ({
      key: extra.actorKey ?? `extra:${i}:${extra.label ?? ""}`,
      options: { ...extra, blockId: extra.blockId ?? resolvedBlockId, textOffset },
    })),
  ];
}

function queryMermaidCardParts(card: HTMLElement) {
  const rawText = (card.querySelector("pre > code")?.textContent ?? "").replace(/\n$/u, "");
  return {
    canvas: card.querySelector<HTMLElement>("[data-resting-mermaid-canvas]"),
    errorBanner: card.querySelector<HTMLElement>("[data-resting-mermaid-error]"),
    bodyWrap: card.querySelector<HTMLElement>("[data-resting-code-body]"),
    modeBtn: card.querySelector<HTMLButtonElement>('[data-resting-code-action="mermaid-toggle"]'),
    wrapBtn: card.querySelector<HTMLButtonElement>('[data-resting-code-action="wrap"]'),
    rawText,
    foldKey: codeBlockFoldKey(card.dataset.language ?? "mermaid", rawText),
  };
}

function applyMermaidCardMode(
  parts: ReturnType<typeof queryMermaidCardParts>,
  sourceVisible: boolean,
  errorMessage: string | null,
): void {
  const displaySource = sourceVisible || Boolean(errorMessage);
  if (parts.canvas) parts.canvas.hidden = displaySource;
  if (parts.bodyWrap) parts.bodyWrap.hidden = !displaySource;
  if (parts.errorBanner) {
    parts.errorBanner.hidden = !errorMessage || sourceVisible;
    parts.errorBanner.textContent = errorMessage && !sourceVisible ? errorMessage : "";
  }
  if (parts.modeBtn) syncMermaidModeButtonDom(parts.modeBtn, displaySource);
  if (parts.wrapBtn) parts.wrapBtn.hidden = !displaySource;
}

function getNonEmptyBlockSelection(root: HTMLElement): {
  readonly inBlock: boolean;
  readonly range: Range
} | null {
  const sel = root.ownerDocument.defaultView?.getSelection?.();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const inBlock = Boolean(sel.anchorNode && root.contains(sel.anchorNode) && sel.focusNode && root.contains(sel.focusNode));
  return { inBlock, range: sel.getRangeAt(0) };
}

export function RestingLiveBlockSurface({
  draftId,
  blockId,
  initialBody,
  ariaLabel,
  className,
  collaborativeCursor,
  onPromote,
  onTaskEdit,
  onOpenInternalAppLink,
}: {
  readonly draftId: string;
  readonly blockId?: string;
  readonly initialBody: string;
  readonly ariaLabel?: string;
  readonly className: string;
  readonly collaborativeCursor?: RichMessageCollaborativeCursor;
  readonly onPromote: (caret?: LiveBlockCaretTarget) => void;
  readonly onTaskEdit: NonNullable<LiveBlockEditorProps["onTaskEdit"]>;
  readonly onOpenInternalAppLink?: (href: string) => boolean;
}) {
  const documentSessionPool = useDocumentSessionPool();
  const foldStore = useDocumentBlockFoldStore();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef<{ readonly x: number; readonly y: number; readonly inBlock: boolean } | null>(null);
  const nonPrimaryPointerDownRef = useRef(false);
  const [hljsReadyTick, setHljsReadyTick] = useState(0);
  const collabCursorRegistryRef = useRef<LiveBlockCollaborativeCursorRegistry | null>(null);
  const mountedCursorHostsRef = useRef<Map<string, HTMLSpanElement> | null>(null);

  const doc = useMemo(
    () => buildInitialDoc(initialBody, documentSessionPool?.pool ?? null),
    [initialBody, documentSessionPool],
  );
  const hasCode = useMemo(() => docHasCodeBlock(doc), [doc]);
  const hasMath = useMemo(() => docHasMath(doc), [doc]);
  const html = useMemo(() => {
    void hljsReadyTick;
    return renderRestingBlockHtml(doc);
  }, [doc, hljsReadyTick]);
  const dangerousHtml = useMemo(() => ({ __html: html }), [html]);

  const trailingCursorSpecs = useMemo(
    () => collectRestingTrailingCursorSpecs(collaborativeCursor, initialBody.length, blockId),
    [blockId, collaborativeCursor, initialBody.length],
  );
  const activeCollabRegistry = trailingCursorSpecs.length > 0
    ? (collabCursorRegistryRef.current ??= new LiveBlockCollaborativeCursorRegistry())
    : collabCursorRegistryRef.current;

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || trailingCursorSpecs.length === 0) {
      const mountedHosts = mountedCursorHostsRef.current;
      if (mountedHosts?.size) {
        for (const host of mountedHosts.values()) host.remove();
        mountedHosts.clear();
        collabCursorRegistryRef.current?.commit(new Set());
      }
      return;
    }
    const registry = (collabCursorRegistryRef.current ??= new LiveBlockCollaborativeCursorRegistry());
    const mountedHosts = (mountedCursorHostsRef.current ??= new Map<string, HTMLSpanElement>());
    const targetBlock = findLastRestingTextblock(root);
    const trailingBreak = targetBlock.lastElementChild?.classList.contains("ProseMirror-trailingBreak")
      ? targetBlock.lastElementChild
      : null;
    const activeKeys = new Set<string>();
    for (const spec of trailingCursorSpecs) {
      activeKeys.add(spec.key);
      const host = registry.ensureHost(spec.key, spec.options);
      if (spec.options.actorKey) {
        if (host.dataset.cursorActorKey !== spec.options.actorKey) host.dataset.cursorActorKey = spec.options.actorKey;
      } else if (host.dataset.cursorActorKey !== undefined) {
        delete host.dataset.cursorActorKey;
      }
      if (host.parentElement !== targetBlock) {
        if (trailingBreak?.parentElement === targetBlock) targetBlock.insertBefore(host, trailingBreak);
        else targetBlock.appendChild(host);
      }
      mountedHosts.set(spec.key, host);
    }
    for (const [key, host] of Array.from(mountedHosts.entries())) {
      if (!activeKeys.has(key)) {
        host.remove();
        mountedHosts.delete(key);
      }
    }
    registry.commit(activeKeys);
  }, [html, trailingCursorSpecs]);

  useEffect(() => () => {
    const mountedHosts = mountedCursorHostsRef.current;
    if (!mountedHosts?.size) return;
    for (const host of mountedHosts.values()) host.remove();
    mountedHosts.clear();
  }, []);

  useEffect(() => {
    if (!hasCode || loadedHighlighter()) return;
    let alive = true;
    void loadHighlighter().then(() => { if (alive) setHljsReadyTick((v) => v + 1); });
    return () => { alive = false; };
  }, [hasCode]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !hasCode) return;
    const cancels: Array<() => void> = [];
    for (const card of Array.from(root.querySelectorAll<HTMLElement>('.message-code-block[data-mermaid="true"]'))) {
      const parts = queryMermaidCardParts(card);
      if (!parts.canvas || !parts.bodyWrap) continue;
      const showSource = Boolean(foldStore?.sourceViewMermaidBlocks.has(parts.foldKey));
      applyMermaidCardMode(parts, showSource, null);
      if (!showSource && parts.canvas.dataset.mermaidState !== "ready") {
        cancels.push(
          hydrateMermaidCanvasElement(parts.canvas, parts.rawText, {
            onRendered: () => applyMermaidCardMode(parts, Boolean(foldStore?.sourceViewMermaidBlocks.has(parts.foldKey)), null),
            onError: (msg) => applyMermaidCardMode(parts, Boolean(foldStore?.sourceViewMermaidBlocks.has(parts.foldKey)), msg || "Unable to render diagram"),
          }),
        );
      }
    }
    return () => { for (const cancel of cancels) cancel(); };
  }, [foldStore, hasCode, html]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !hasMath) return;
    const cancels: Array<() => void> = [];
    for (const host of Array.from(root.querySelectorAll<HTMLElement>("[data-math-formula][data-math-tex]"))) {
      if (host.dataset.mathState === "ready") continue;
      const tex = host.dataset.mathTex ?? "";
      cancels.push(hydrateMathElement(host, tex, host.dataset.mathFormula === "block", host.dataset.mathRaw ?? tex));
    }
    return () => { for (const cancel of cancels) cancel(); };
  }, [hasMath, html]);

  const clearNonPrimaryPointer = () => { nonPrimaryPointerDownRef.current = false; };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || isAppleContextMenuCtrlClick(event)) {
      nonPrimaryPointerDownRef.current = true;
      pointerDownRef.current = null;
      return;
    }
    nonPrimaryPointerDownRef.current = false;
    startLinkSelection(event.nativeEvent);
    rememberTaskPress(event.target, initialBody);
    pointerDownRef.current = { x: event.clientX, y: event.clientY, inBlock: true };
    armPointerDownEditIntent({
      targetKey: draftId, anchor: null, clientX: event.clientX, clientY: event.clientY,
    }, event.currentTarget.ownerDocument);
  };

  const handleMouseUp = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || isAppleContextMenuCtrlClick(event)) return;
    const root = rootRef.current;
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!root) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(RESTING_INTERACTIVE_TARGET)) return;

    const sel = getNonEmptyBlockSelection(root);
    if (sel) {
      if (!sel.inBlock) return;
      const offsets = resolveDomSelectionRangeInMarkdown(root, editableMarkdownOf(doc), sel.range);
      if (offsets && offsets.end > offsets.start) {
        onPromote({ kind: "range", start: offsets.start, end: offsets.end });
        return;
      }
    }
    if (down?.inBlock) onPromote({ kind: "coords", left: event.clientX, top: event.clientY });
  };

  const handleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (!root || event.button !== 0 || isAppleContextMenuCtrlClick(event)) return;
    if (isCrossDocumentPointerIntent(draftId, root.ownerDocument)) {
      event.preventDefault();
      event.stopPropagation();
      clearPointerDownEditIntent(root.ownerDocument);
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest("[data-working-cursor-caret]")) return;

    const quoteButton = target.closest<HTMLButtonElement>("button[data-quote-copy]");
    if (quoteButton && root.contains(quoteButton)) {
      event.stopPropagation();
      void copyQuote(quoteButton);
      return;
    }

    const codeBtn = target.closest<HTMLElement>("[data-resting-code-action]");
    if (codeBtn && root.contains(codeBtn)) {
      const action = codeBtn.dataset.restingCodeAction;
      event.preventDefault();
      event.stopPropagation();
      const card = codeBtn.closest<HTMLElement>(".message-code-block");
      if (action === "copy") {
        const raw = (card?.querySelector("pre > code")?.textContent ?? "").replace(/\n$/u, "");
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(raw).catch(() => undefined);
        }
        return;
      }
      if (action === "mermaid-toggle" && card) {
        const parts = queryMermaidCardParts(card);
        const nextShowSource = Boolean(parts.bodyWrap?.hidden);
        if (foldStore) {
          if (nextShowSource) foldStore.sourceViewMermaidBlocks.add(parts.foldKey);
          else foldStore.sourceViewMermaidBlocks.delete(parts.foldKey);
        }
        applyMermaidCardMode(parts, nextShowSource, null);
        if (!nextShowSource && parts.canvas && parts.canvas.dataset.mermaidState !== "ready") {
          hydrateMermaidCanvasElement(parts.canvas, parts.rawText);
        }
        return;
      }
      onPromote({ kind: "coords", left: event.clientX, top: event.clientY });
      return;
    }

    if (target.closest("[data-resting-mermaid-canvas]")) return;

    const taskBox = target.closest("[data-task-checkbox]");
    if (taskBox && root.contains(taskBox)) {
      event.preventDefault();
      event.stopPropagation();
      const edit = serializedTaskEdit(root, taskBox, initialBody);
      if (edit) onTaskEdit(edit);
      return;
    }

    const anchor = target.closest<HTMLAnchorElement>("a[href]");
    if (anchor && root.contains(anchor)) {
      event.preventDefault();
      if (!root.ownerDocument.getSelection()?.isCollapsed) return;
      if (!isDirectOpenDocumentLink(anchor) && !activatesDocumentLink(event.nativeEvent)) {
        onPromote({ kind: "coords", left: event.clientX, top: event.clientY });
        return;
      }
      if (!isOpenableDocumentLinkProtocol(anchor.protocol)) return;
      const targetHref = resolveDocumentLinkHref(anchor);
      if (onOpenInternalAppLink?.(targetHref)) return;
      if (isExternalDocumentLinkProtocol(anchor.protocol)) {
        window.open(anchor.href, "_blank", "noopener,noreferrer");
      }
      return;
    }

    const sel = getNonEmptyBlockSelection(root);
    if (sel && !sel.inBlock) return;
    onPromote({ kind: "coords", left: event.clientX, top: event.clientY });
  };

  const handleFocus = (event: ReactFocusEvent<HTMLDivElement>) => {
    if (event.target !== rootRef.current) return;
    if (rootRef.current.dataset.liveBlockFocusReturn === "true") {
      delete rootRef.current.dataset.liveBlockFocusReturn;
      return;
    }
    if (nonPrimaryPointerDownRef.current) {
      nonPrimaryPointerDownRef.current = false;
      return;
    }
    if (pointerDownRef.current?.inBlock) return;
    onPromote({ kind: "end" });
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("button, a[href]")) return;
    if (event.key === "Enter" || event.key === "Backspace" || event.key === "Delete") {
      onPromote({ kind: "end" });
    }
  };

  return (
    <div className="relative" data-testid="live-block-editor-shell">
      <div className="relative">
        <div
          ref={rootRef}
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          tabIndex={0}
          data-live-block-editor="edit"
          data-live-block-id={blockId}
          data-live-block-resting="true"
          className={className}
          onPointerDown={handlePointerDown}
          onPointerUp={clearNonPrimaryPointer}
          onPointerCancel={clearNonPrimaryPointer}
          onContextMenu={clearNonPrimaryPointer}
          onMouseDown={(event) => {
            if (event.button === 0 && isCrossDocumentPointerIntent(draftId, event.currentTarget.ownerDocument)) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onMouseUp={handleMouseUp}
          onClick={handleClick}
          onFocus={handleFocus}
          onBlur={clearNonPrimaryPointer}
          onKeyDown={handleKeyDown}
          dangerouslySetInnerHTML={dangerousHtml}
        />
        {activeCollabRegistry ? <LiveBlockCollaborativeCursorPortals registry={activeCollabRegistry} /> : null}
      </div>
    </div>
  );
}
