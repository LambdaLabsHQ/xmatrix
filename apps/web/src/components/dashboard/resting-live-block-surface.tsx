"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
import { pageSchema } from "@xmatrix/protocol/page-document";
import { DOMSerializer, type Node as DocNode } from "prosemirror-model";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { codeBlockFoldKey, useDocumentBlockFoldStore } from "@/components/document/block-fold-store";
import {
  getCachedMermaidSvg,
  hydrateMermaidCanvasElement,
  isMermaidLanguage,
  normalizeMermaidSource,
} from "@/components/document/mermaid-renderer";
import type { CollaborativeCursorNodeOptions } from "@/components/pages/collaborative-cursor";
import {
  LiveBlockCollaborativeCursorPortals,
  LiveBlockCollaborativeCursorRegistry,
  toPrimaryCollaborativeCursorOptions,
} from "./live-block-collaborative-decorations";
import type { RichMessageCollaborativeCursor } from "./workspace-shell-rich-message";
import {
  ATTRIBUTED_QUOTE_BODY_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS,
  classifyAttributedQuoteSource,
  isSafeAttributionHref,
  matchAttributionPrefix,
} from "@/components/document/attributed-quote-model";
import {
  createAttributedQuoteIconDom,
  createAttributedQuoteSuffixDom,
} from "@/components/document/attributed-quote-dom";
import {
  CALLOUT_CARD_BASE_CLASS,
  CALLOUT_CARD_TONE_CLASS,
  CALLOUT_HEADER_BASE_CLASS,
  CALLOUT_HEADER_TONE_CLASS,
  parseCalloutMarker,
} from "@/components/document/callout-model";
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
import {
  TASK_CARD_CLASS,
  TASK_LIST_CLASS,
  TASK_SUBLIST_CLASS,
  taskCheckboxClass,
} from "@/components/document/task-card-classes";
import { createTaskCardHeaderDom } from "@/components/document/task-card-dom";
import { resolveTaskHeaderTone, summarizeTaskItems } from "@/components/document/task-list-model";
import { markShortCells } from "@/components/pages/page-table-cells";
import {
  codeLanguageLabel,
  highlightCode,
  loadHighlighter,
  loadedHighlighter,
} from "./code-highlight";
import { armPointerDownEditIntent, clearPointerDownEditIntent, isCrossDocumentPointerIntent, resolveMarkdownCaretOffsetInSlice } from "./live-block-dom-helpers";
import { editableMarkdownOf } from "./live-block-editor-helpers";
import { buildInitialDoc } from "./live-block-editor-utils";
import {
  MESSAGE_TABLE_CLASS_NAME,
  MESSAGE_TABLE_SCROLL_CLASS_NAME,
  toggleMarkdownTaskCheckbox,
} from "./live-block-node-views";
import type { LiveBlockCaretTarget, LiveBlockEditorProps } from "./live-block-editor";

const CHANNEL_REF_HINT_RE = /(?:^|[\s(])#(?!#)(?=[a-zA-Z0-9_-])/u;

/**
 * Pure predicate deciding whether an unfocused persistent Flow edit block can render
 * via the lightweight `pageSchema` DOMSerializer resting surface instead of mounting
 * a full ProseMirror `EditorView` + 22 plugins while scrolling or switching Flows.
 *
 * Any block with mentions, page/channel refs, attachments/images, GitHub embeds,
 * Norn programs, inline comments, active cursors, or explicit focus/dirty state mounts
 * `LiveBlockEditorActive` immediately with zero behavioral change.
 */
export function canRenderBodyAsRestingSurface(body: string): boolean {
  if (body.includes("@") || body.includes("＠")) return false;
  if (body.includes("[[") || body.includes("page:") || body.includes("attachment:") || body.includes("![")) {
    return false;
  }
  if (body.includes("github.com/")) return false;
  if (body.includes("```norn")) return false;
  if (CHANNEL_REF_HINT_RE.test(body)) return false;
  return true;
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

/**
 * True when `cursor` (and any `extraCursors`) are non-streaming trailing cursors
 * with no mid-block offsets or selections, so `RestingLiveBlockSurface` can mount
 * `<PageCollaborativeCursor>` directly at the end of the last textblock without
 * instantiating a full ProseMirror `EditorView`.
 */
export function canRenderTrailingCollaborativeCursor(
  cursor: RichMessageCollaborativeCursor | undefined,
  body: string,
): boolean {
  if (!cursor) return true;
  if (cursor.extraSelections && cursor.extraSelections.length > 0) return false;
  if (body.includes("```") || body.includes("- [") || body.includes("|")) return false;
  if (!isTrailingCursorEntry(cursor, body.length)) return false;
  if (cursor.extraCursors) {
    for (const extra of cursor.extraCursors) {
      if (!isTrailingCursorEntry(extra, body.length)) return false;
    }
  }
  return true;
}

export function canUseRestingLiveBlockSurface(props: LiveBlockEditorProps): boolean {
  if (!props.persistent || props.mode !== "edit" || props.autoFocus !== false) return false;
  if (props.initialDirty || props.focusRequest) return false;
  if (props.collaborativeSelections?.length || props.externalCursors?.length) {
    return false;
  }
  if (!canRenderTrailingCollaborativeCursor(props.collaborativeCursor, props.initialBody)) {
    return false;
  }
  if (props.commentAnchors?.length || props.programs?.length) return false;
  if (props.inlineEmbeds) return false;
  if (props.existingAttachments?.length) return false;
  return canRenderBodyAsRestingSurface(props.initialBody);
}

const restingSerializer = new DOMSerializer(
  {
    ...DOMSerializer.nodesFromSchema(pageSchema),
    list_item: (node: DocNode) => {
      const checked = node.attrs.checked as boolean | null;
      if (checked === null) {
        return ["li", { class: "", "data-checked": "" }, ["div", 0]];
      }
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

function docHasCodeBlock(doc: DocNode): boolean {
  const cached = restingHasCodeCache.get(doc);
  if (cached !== undefined) return cached;
  let found = false;
  doc.descendants((node) => {
    if (found) return false;
    if (node.type === pageSchema.nodes.code_block) {
      found = true;
      return false;
    }
    return !node.isTextblock;
  });
  restingHasCodeCache.set(doc, found);
  return found;
}

function normalizedFenceLanguage(raw: string): string {
  const trimmed = raw.trim();
  return /^([A-Za-z0-9_+-]+)/u.exec(trimmed)?.[1] ?? "";
}

function decorateRestingCodeBlocks(target: HTMLElement, hljs: ReturnType<typeof loadedHighlighter>): void {
  const doc = target.ownerDocument;
  const pres = Array.from(target.querySelectorAll("pre"));
  for (const pre of pres) {
    const code = pre.firstElementChild?.tagName === "CODE" ? (pre.firstElementChild as HTMLElement) : null;
    if (!code) continue;
    const rawLang = pre.getAttribute("data-language") ?? code.getAttribute("data-language") ?? "";
    const language = normalizedFenceLanguage(rawLang);
    const rawText = (code.textContent ?? "").replace(/\n$/u, "");
    const lineCount = countCodeLines(rawText);
    const label = codeLanguageLabel(language);
    const isMermaid = isMermaidLanguage(language) && Boolean(normalizeMermaidSource(rawText));

    const card = doc.createElement("div");
    card.className = `${CODE_BLOCK_CARD_BASE_CLASS} ${CODE_BLOCK_CARD_STANDALONE_RADIUS}`;
    if (language) {
      card.dataset.language = language;
      card.dataset.languageLabel = label.name;
    }
    if (isMermaid) {
      card.dataset.mermaid = "true";
    }

    const headerRefs = createCodeBlockHeaderDom(doc, { onToggleWrap: () => {}, onCopy: () => {} });
    syncCodeBlockHeaderDom(headerRefs, {
      language,
      displayName: label.name,
      kind: label.kind,
      lineCount,
      wrapped: false,
      copied: false,
      isMermaid,
      showMermaidSource: false,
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
    if (hljs) {
      const highlighted = highlightCode(hljs, code.textContent ?? "", language);
      if (highlighted !== null) codeEl.innerHTML = highlighted;
      else codeEl.textContent = code.textContent ?? "";
    } else {
      codeEl.textContent = code.textContent ?? "";
    }
    preEl.append(codeEl);
    bodyWrap.append(preEl);

    const isCollapsibleLong = !isMermaid && lineCount > LONG_CODE_LINE_THRESHOLD;
    const isCollapsedLong = !isMermaid && shouldCollapseLongCode({
      lineCount,
      hasTrace: false,
      userExpanded: false,
      caretInside: false,
    });
    if (isCollapsedLong) {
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

function decorateRestingTaskLists(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const ul of Array.from(target.querySelectorAll("ul"))) {
    if (ul.parentElement?.classList.contains("page-task-card")) continue;
    const directItems = Array.from(ul.children).filter((child): child is HTMLLIElement => child.tagName === "LI");
    const states = directItems.map((li) => {
      if (!li.classList.contains("page-task")) return null;
      return li.dataset.checked === "true" ? true : li.dataset.checked === "false" ? false : null;
    });
    const nested = Boolean(ul.parentElement?.closest("li"));
    const summary = summarizeTaskItems(states, { nested });
    if (!summary.isTaskList) continue;
    if (nested) {
      ul.className = TASK_SUBLIST_CLASS;
      continue;
    }
    const tone = resolveTaskHeaderTone(summary);
    const card = doc.createElement("div");
    card.className = TASK_CARD_CLASS;
    card.dataset.taskCard = "true";
    card.dataset.taskTone = tone;
    if (summary.showHeader) {
      card.append(createTaskCardHeaderDom(doc, summary).header);
    }
    ul.className = TASK_LIST_CLASS;
    ul.parentNode?.insertBefore(card, ul);
    card.append(ul);
  }
}

function decorateRestingCallouts(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const bq of Array.from(target.querySelectorAll("blockquote"))) {
    const firstP = bq.firstElementChild;
    if (!firstP || firstP.tagName !== "P") continue;
    const firstNode = firstP.firstChild;
    if (!firstNode || firstNode.nodeType !== 3) continue;
    const parsed = parseCalloutMarker(firstNode.textContent ?? "");
    if (!parsed) continue;
    if (parsed.remainder) {
      firstNode.textContent = parsed.remainder;
    } else {
      firstNode.remove();
      if (firstP.firstChild instanceof HTMLElement && firstP.firstChild.tagName === "BR") {
        firstP.firstChild.remove();
      }
      if (!firstP.firstChild) firstP.remove();
    }
    const aside = doc.createElement("aside");
    aside.dataset.callout = parsed.kind;
    aside.className = `${CALLOUT_CARD_BASE_CLASS} ${CALLOUT_CARD_TONE_CLASS[parsed.kind]}`;
    const header = doc.createElement("div");
    header.className = `${CALLOUT_HEADER_BASE_CLASS} ${CALLOUT_HEADER_TONE_CLASS[parsed.kind]}`;
    header.textContent = parsed.label;
    const body = doc.createElement("div");
    body.className = "[&>*:first-child]:mt-0";
    while (bq.firstChild) body.append(bq.firstChild);
    aside.append(header, body);
    bq.replaceWith(aside);
  }
}

function decorateRestingAttributedQuotes(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const bq of Array.from(target.querySelectorAll("blockquote"))) {
    const next = bq.nextElementSibling;
    if (!next || next.tagName !== "P") continue;
    const nodes = Array.from(next.childNodes);
    if (nodes.length < 2) continue;
    const first = nodes[0];
    const second = nodes[1];
    if (!first || first.nodeType !== 3 || matchAttributionPrefix(first.textContent ?? "") === null) continue;
    if (!second || !(second instanceof HTMLAnchorElement)) continue;
    const href = second.getAttribute("href") ?? "";
    if (!isSafeAttributionHref(href)) continue;
    let extraContent = false;
    for (let i = 2; i < nodes.length; i += 1) {
      const tail = nodes[i]!;
      if (tail.nodeType === 3 && !(tail.textContent ?? "").trim()) continue;
      extraContent = true;
      break;
    }
    if (extraContent) continue;
    const label = (second.textContent ?? "").replace(/\s+/gu, " ").trim();
    if (!label) continue;

    const source = classifyAttributedQuoteSource(href, label);
    bq.dataset.attributedQuote = "body";
    bq.className = bq.className ? `${bq.className} ${ATTRIBUTED_QUOTE_BODY_CLASS}` : ATTRIBUTED_QUOTE_BODY_CLASS;
    (next as HTMLElement).dataset.attributedQuote = "source";
    (next as HTMLElement).dataset.attributedQuoteKind = source.kind;
    next.className = ATTRIBUTED_QUOTE_SOURCE_CLASS;

    const anchor = doc.createElement("a");
    anchor.href = source.href;
    anchor.title = source.tooltip;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.className = ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS;
    anchor.append(createAttributedQuoteIconDom(doc, source.kind));

    const titleSpan = doc.createElement("span");
    titleSpan.className = ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS;
    while (second.firstChild) titleSpan.append(second.firstChild);
    anchor.append(titleSpan);

    const suffix = createAttributedQuoteSuffixDom(doc, source);
    if (suffix) anchor.append(suffix);
    next.replaceChildren(anchor);
  }
}

export function renderRestingBlockHtml(doc: DocNode): string {
  if (typeof document === "undefined") return "";
  const hljs = loadedHighlighter();
  const cache = hljs ? restingHighlightedHtmlCache : restingPlainHtmlCache;
  const cached = cache.get(doc);
  if (cached !== undefined) return cached;

  const container = document.createElement("div");
  const fragment = restingSerializer.serializeFragment(doc.content, { document });
  container.appendChild(fragment);
  for (const block of container.querySelectorAll("p, h1, h2, h3, h4, h5, h6")) {
    if (!block.firstChild) {
      const br = document.createElement("br");
      br.className = "ProseMirror-trailingBreak";
      block.append(br);
    }
  }
  decorateRestingCodeBlocks(container, hljs);
  decorateRestingTaskLists(container);
  decorateRestingCallouts(container);
  decorateRestingAttributedQuotes(container);
  markShortCells(container);

  const html = container.innerHTML;
  cache.set(doc, html);
  return html;
}

function resolveDomSelectionRangeInMarkdown(
  root: HTMLElement,
  markdown: string,
  range: Range,
): { readonly start: number; readonly end: number } | null {
  try {
    const startBefore = root.ownerDocument.createRange();
    startBefore.selectNodeContents(root);
    startBefore.setEnd(range.startContainer, range.startOffset);
    const startAfter = root.ownerDocument.createRange();
    startAfter.selectNodeContents(root);
    startAfter.setStart(range.startContainer, range.startOffset);
    const start = resolveMarkdownCaretOffsetInSlice(
      markdown,
      0,
      markdown.length,
      startBefore.toString(),
      startAfter.toString(),
    );

    const endBefore = root.ownerDocument.createRange();
    endBefore.selectNodeContents(root);
    endBefore.setEnd(range.endContainer, range.endOffset);
    const endAfter = root.ownerDocument.createRange();
    endAfter.selectNodeContents(root);
    endAfter.setStart(range.endContainer, range.endOffset);
    const end = resolveMarkdownCaretOffsetInSlice(
      markdown,
      0,
      markdown.length,
      endBefore.toString(),
      endAfter.toString(),
    );
    return { start, end: Math.max(start, end) };
  } catch {
    return null;
  }
}

function findLastRestingTextblock(root: HTMLElement): HTMLElement {
  let current: HTMLElement = root;
  for (let depth = 0; depth < 8; depth += 1) {
    const last = current.lastElementChild;
    if (!(last instanceof HTMLElement)) break;
    const tag = last.tagName;
    if (tag === "P" || /^H[1-6]$/u.test(tag)) return last;
    if (tag === "UL" || tag === "OL" || tag === "LI" || tag === "BLOCKQUOTE" || tag === "DIV") {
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
  const specs: RestingTrailingCursorSpec[] = [];
  const primaryKey = cursor.actorKey ?? `${cursor.actorKind}:${cursor.label ?? "primary"}`;
  specs.push({
    key: primaryKey,
    options: toPrimaryCollaborativeCursorOptions(cursor, textOffset, resolvedBlockId),
  });
  for (let i = 0; i < (cursor.extraCursors?.length ?? 0); i += 1) {
    const extra = cursor.extraCursors![i]!;
    const extraKey = extra.actorKey ?? `extra:${i}:${extra.label ?? ""}`;
    specs.push({
      key: extraKey,
      options: { ...extra, blockId: extra.blockId ?? resolvedBlockId, textOffset },
    });
  }
  return specs;
}

function isAppleContextMenuCtrlClick(event: ReactMouseEvent<HTMLDivElement>): boolean {
  return event.ctrlKey && typeof navigator !== "undefined" && /Mac|iPhone|iPad/iu.test(navigator.platform || navigator.userAgent);
}

export function RestingLiveBlockSurface({
  draftId,
  blockId,
  initialBody,
  ariaLabel,
  className,
  collaborativeCursor,
  onPromote,
  onCommit,
  onOpenInternalAppLink,
}: {
  readonly draftId: string;
  readonly blockId?: string;
  readonly initialBody: string;
  readonly ariaLabel?: string;
  readonly className: string;
  readonly collaborativeCursor?: RichMessageCollaborativeCursor;
  readonly onPromote: (caret?: LiveBlockCaretTarget) => void;
  readonly onCommit: LiveBlockEditorProps["onCommit"];
  readonly onOpenInternalAppLink?: (href: string) => boolean;
}) {
  const documentSessionPool = useDocumentSessionPool();
  const foldStore = useDocumentBlockFoldStore();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef<{ readonly x: number; readonly y: number; readonly inBlock: boolean } | null>(null);
  const nonPrimaryPointerDownRef = useRef(false);
  const [hljsReadyTick, setHljsReadyTick] = useState(0);
  const [collabCursorRegistry] = useState(() => new LiveBlockCollaborativeCursorRegistry());
  const mountedCursorHostsRef = useRef(new Map<string, HTMLSpanElement>());

  const doc = useMemo(
    () => buildInitialDoc(initialBody, documentSessionPool?.pool ?? null),
    [initialBody, documentSessionPool],
  );
  const hasCode = useMemo(() => docHasCodeBlock(doc), [doc]);
  const html = useMemo(() => {
    void hljsReadyTick;
    return renderRestingBlockHtml(doc);
  }, [doc, hljsReadyTick]);

  const trailingCursorSpecs = useMemo(
    () => collectRestingTrailingCursorSpecs(collaborativeCursor, initialBody.length, blockId),
    [blockId, collaborativeCursor, initialBody.length],
  );

  useLayoutEffect(() => {
    const root = rootRef.current;
    const mountedHosts = mountedCursorHostsRef.current;
    if (!root || trailingCursorSpecs.length === 0) {
      if (mountedHosts.size > 0) {
        for (const host of mountedHosts.values()) host.remove();
        mountedHosts.clear();
        collabCursorRegistry.commit(new Set());
      }
      return;
    }
    const targetBlock = findLastRestingTextblock(root);
    const trailingBreak = targetBlock.lastElementChild?.classList.contains("ProseMirror-trailingBreak")
      ? targetBlock.lastElementChild
      : null;
    const activeKeys = new Set<string>();
    for (const spec of trailingCursorSpecs) {
      activeKeys.add(spec.key);
      const host = collabCursorRegistry.ensureHost(spec.key, spec.options);
      if (spec.options.actorKey) {
        if (host.dataset.cursorActorKey !== spec.options.actorKey) host.dataset.cursorActorKey = spec.options.actorKey;
      } else if (host.dataset.cursorActorKey !== undefined) {
        delete host.dataset.cursorActorKey;
      }
      if (host.parentElement !== targetBlock) {
        if (trailingBreak && trailingBreak.parentElement === targetBlock) {
          targetBlock.insertBefore(host, trailingBreak);
        } else {
          targetBlock.appendChild(host);
        }
      }
      mountedHosts.set(spec.key, host);
    }
    for (const [key, host] of Array.from(mountedHosts.entries())) {
      if (!activeKeys.has(key)) {
        host.remove();
        mountedHosts.delete(key);
      }
    }
    collabCursorRegistry.commit(activeKeys);
  }, [collabCursorRegistry, html, trailingCursorSpecs]);

  useEffect(() => {
    const mountedHosts = mountedCursorHostsRef.current;
    return () => {
      for (const host of mountedHosts.values()) host.remove();
      mountedHosts.clear();
    };
  }, []);

  useEffect(() => {
    if (!hasCode || loadedHighlighter()) return;
    let alive = true;
    void loadHighlighter().then(() => {
      if (alive) setHljsReadyTick((v) => v + 1);
    });
    return () => {
      alive = false;
    };
  }, [hasCode]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !hasCode) return;
    const cards = Array.from(root.querySelectorAll<HTMLElement>('.message-code-block[data-mermaid="true"]'));
    if (cards.length === 0) return;
    const cancels: Array<() => void> = [];
    for (const card of cards) {
      const canvas = card.querySelector<HTMLElement>("[data-resting-mermaid-canvas]");
      const errorBanner = card.querySelector<HTMLElement>("[data-resting-mermaid-error]");
      const bodyWrap = card.querySelector<HTMLElement>("[data-resting-code-body]");
      const modeBtn = card.querySelector<HTMLButtonElement>('[data-resting-code-action="mermaid-toggle"]');
      const wrapBtn = card.querySelector<HTMLButtonElement>('[data-resting-code-action="wrap"]');
      const rawText = (card.querySelector("pre > code")?.textContent ?? "").replace(/\n$/u, "");
      const language = card.dataset.language ?? "mermaid";
      const foldKey = codeBlockFoldKey(language, rawText);
      const showSource = Boolean(foldStore?.sourceViewMermaidBlocks.has(foldKey));
      if (!canvas || !bodyWrap) continue;

      const applyMode = (sourceVisible: boolean, errorMessage: string | null) => {
        const displaySource = sourceVisible || Boolean(errorMessage);
        canvas.hidden = displaySource;
        bodyWrap.hidden = !displaySource;
        if (errorBanner) {
          errorBanner.hidden = !errorMessage || sourceVisible;
          errorBanner.textContent = errorMessage && !sourceVisible ? errorMessage : "";
        }
        if (modeBtn) {
          syncMermaidModeButtonDom(modeBtn, displaySource);
        }
        if (wrapBtn) wrapBtn.hidden = !displaySource;
      };

      applyMode(showSource, null);
      if (!showSource && canvas.dataset.mermaidState !== "ready") {
        cancels.push(
          hydrateMermaidCanvasElement(canvas, rawText, {
            onRendered: () => applyMode(Boolean(foldStore?.sourceViewMermaidBlocks.has(foldKey)), null),
            onError: (message) =>
              applyMode(Boolean(foldStore?.sourceViewMermaidBlocks.has(foldKey)), message || "Unable to render diagram"),
          }),
        );
      }
    }
    return () => {
      for (const cancel of cancels) cancel();
    };
  }, [foldStore, hasCode, html]);

  const clearNonPrimaryPointer = () => {
    nonPrimaryPointerDownRef.current = false;
  };

  const handlePointerDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || isAppleContextMenuCtrlClick(event)) {
      // Right-click / middle-click / macOS Ctrl+click on a `tabIndex={0}` resting
      // block focuses the root before `contextmenu`; suppress edit promotion for
      // this pointer gesture only, clearing on `focus`/`contextmenu`/`pointerup`/
      // `pointercancel`/`blur` so subsequent keyboard Tab navigation still promotes.
      nonPrimaryPointerDownRef.current = true;
      pointerDownRef.current = null;
      return;
    }
    nonPrimaryPointerDownRef.current = false;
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
    if (target?.closest("a[href], button, [data-task-checkbox], [data-resting-code-action], [data-resting-mermaid-canvas], [data-working-cursor-caret]")) {
      return;
    }

    const sel = root.ownerDocument.defaultView?.getSelection?.();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const anchorIn = Boolean(sel.anchorNode && root.contains(sel.anchorNode));
      const focusIn = Boolean(sel.focusNode && root.contains(sel.focusNode));
      // Cross-block selection spans another block: stay resting so `useFlowSelectionDelete`
      // owns the multi-block selection & deletion natively.
      if (!anchorIn || !focusIn) return;
      const range = sel.getRangeAt(0);
      const md = editableMarkdownOf(doc);
      const offsets = resolveDomSelectionRangeInMarkdown(root, md, range);
      if (offsets && offsets.end > offsets.start) {
        onPromote({ kind: "range", start: offsets.start, end: offsets.end });
        return;
      }
    }

    if (down?.inBlock) {
      onPromote({ kind: "coords", left: event.clientX, top: event.clientY });
    }
  };

  const handleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (!root || event.button !== 0 || isAppleContextMenuCtrlClick(event)) return;
    // A remote reflow can move a different document under a held finger.
    // Match the persistent editor's cross-document click guard before promotion.
    if (isCrossDocumentPointerIntent(draftId, root.ownerDocument)) {
      event.preventDefault();
      event.stopPropagation();
      clearPointerDownEditIntent(root.ownerDocument);
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest("[data-working-cursor-caret]")) return;

    const codeBtn = target.closest<HTMLElement>("[data-resting-code-action]");
    if (codeBtn && root.contains(codeBtn)) {
      const action = codeBtn.dataset.restingCodeAction;
      event.preventDefault();
      event.stopPropagation();
      if (action === "copy") {
        const card = codeBtn.closest(".message-code-block");
        const raw = (card?.querySelector("pre > code")?.textContent ?? "").replace(/\n$/u, "");
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(raw).catch(() => undefined);
        }
        return;
      }
      if (action === "mermaid-toggle") {
        const card = codeBtn.closest<HTMLElement>(".message-code-block");
        if (card) {
          const canvas = card.querySelector<HTMLElement>("[data-resting-mermaid-canvas]");
          const errorBanner = card.querySelector<HTMLElement>("[data-resting-mermaid-error]");
          const bodyWrap = card.querySelector<HTMLElement>("[data-resting-code-body]");
          const wrapBtn = card.querySelector<HTMLButtonElement>('[data-resting-code-action="wrap"]');
          const raw = (card.querySelector("pre > code")?.textContent ?? "").replace(/\n$/u, "");
          const language = card.dataset.language ?? "mermaid";
          const foldKey = codeBlockFoldKey(language, raw);
          const nextShowSource = Boolean(bodyWrap?.hidden);
          if (foldStore) {
            if (nextShowSource) foldStore.sourceViewMermaidBlocks.add(foldKey);
            else foldStore.sourceViewMermaidBlocks.delete(foldKey);
          }
          if (canvas) canvas.hidden = nextShowSource;
          if (bodyWrap) bodyWrap.hidden = !nextShowSource;
          if (errorBanner) errorBanner.hidden = true;
          if (wrapBtn) wrapBtn.hidden = !nextShowSource;
          syncMermaidModeButtonDom(codeBtn as HTMLButtonElement, nextShowSource);
          if (!nextShowSource && canvas && canvas.dataset.mermaidState !== "ready") {
            hydrateMermaidCanvasElement(canvas, raw);
          }
        }
        return;
      }
      onPromote({ kind: "coords", left: event.clientX, top: event.clientY });
      return;
    }

    if (target.closest("[data-resting-mermaid-canvas]")) {
      return;
    }

    const taskBox = target.closest("[data-task-checkbox]");
    if (taskBox && root.contains(taskBox)) {
      const boxes = Array.from(root.querySelectorAll("[data-task-checkbox]"));
      const checkboxIndex = boxes.indexOf(taskBox);
      if (checkboxIndex >= 0) {
        const md = editableMarkdownOf(doc);
        const nextBody = toggleMarkdownTaskCheckbox(md, checkboxIndex);
        if (nextBody && nextBody !== md) {
          event.preventDefault();
          event.stopPropagation();
          void onCommit(nextBody, { reason: "pause", notifyAgents: true });
          return;
        }
      }
    }

    const anchor = target.closest<HTMLAnchorElement>("a[href]");
    if (anchor && root.contains(anchor)) {
      event.preventDefault();
      if (!root.ownerDocument.getSelection()?.isCollapsed) return;
      if (!["http:", "https:", "mailto:", "tel:"].includes(anchor.protocol)) return;
      if (onOpenInternalAppLink?.(anchor.href)) return;
      window.open(anchor.href, "_blank", "noopener,noreferrer");
      return;
    }

    // Touch / programmatic click fallback when `mouseup` did not already promote.
    const sel = root.ownerDocument.defaultView?.getSelection?.();
    if (sel && !sel.isCollapsed) {
      const anchorIn = Boolean(sel.anchorNode && root.contains(sel.anchorNode));
      const focusIn = Boolean(sel.focusNode && root.contains(sel.focusNode));
      if (!anchorIn || !focusIn) return;
    }
    onPromote({ kind: "coords", left: event.clientX, top: event.clientY });
  };

  const handleFocus = (event: ReactFocusEvent<HTMLDivElement>) => {
    if (event.target !== rootRef.current) return;
    if (nonPrimaryPointerDownRef.current) {
      nonPrimaryPointerDownRef.current = false;
      return;
    }
    // Pointer click promotes in `mouseup`/`click` with exact coordinates; keyboard focus promotes immediately.
    if (pointerDownRef.current?.inBlock) return;
    onPromote({ kind: "end" });
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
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
            // Touch browsers synthesize mousedown at the release coordinates,
            // before click. Do not let its default focus promote a shifted embed.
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
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <LiveBlockCollaborativeCursorPortals registry={collabCursorRegistry} />
      </div>
    </div>
  );
}
