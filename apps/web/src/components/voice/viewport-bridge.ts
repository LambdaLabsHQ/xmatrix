/**
 * Shared viewport reader & controller for Codex Live Voice.
 *
 * Reads the currently visible document surface (Channel timeline or Page
 * article) directly from rendered DOM landmarks so voice stays decoupled from
 * editor/timeline internals and yields immediately on manual user scrolling.
 */

export type VoiceContainerKind = "channel" | "page";

export interface ViewportBlockSummary {
  index: number;
  id: string;
  kind: "heading" | "message" | "ask" | "block";
  author?: string;
  excerpt: string;
}

export interface ViewportSnapshot {
  containerKind: VoiceContainerKind;
  containerId: string;
  containerTitle: string;
  scrollPercent: number;
  totalBlocks: number;
  visibleBlocks: ViewportBlockSummary[];
  outline: Array<{ index: number; id: string; label: string }>;
  pendingAsks: ViewportBlockSummary[];
}

export type VoiceDirective =
  | { kind: "scroll"; direction: "up" | "down"; amount: "small" | "half" | "page" }
  | { kind: "focus"; target: string }
  | { kind: "back" }
  | { kind: "pending" }
  | { kind: "send"; text: string };

const VOICE_FOCUS_ATTR = "data-voice-focus";
const MAX_EXCERPT_CHARS = 160;
const MAX_VISIBLE_BLOCKS = 8;
const MAX_OUTLINE_ITEMS = 16;
const MAX_PENDING_ASKS = 4;

interface IndexedBlock {
  element: HTMLElement;
  summary: ViewportBlockSummary;
}

function compactText(raw: string | null | undefined, maxChars: number): string {
  const normalized = (raw ?? "").replace(/\s+/g, " ").trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, maxChars - 1)}…`;
}

export function findActiveScrollRoot(containerKind: VoiceContainerKind): HTMLElement | null {
  if (typeof document === "undefined") return null;
  if (containerKind === "channel") {
    return document.querySelector<HTMLElement>(".app-message-timeline");
  }
  return (
    document.querySelector<HTMLElement>(".app-page-article") ??
    document.querySelector<HTMLElement>(".app-mobile-page-article")
  );
}

function collectIndexedBlocks(containerKind: VoiceContainerKind, root: HTMLElement): IndexedBlock[] {
  const blocks: IndexedBlock[] = [];
  if (containerKind === "channel") {
    const candidates = root.querySelectorAll<HTMLElement>("[data-message-id], .app-message-row");
    const seen = new Set<HTMLElement>();
    candidates.forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      const text = compactText(el.textContent, MAX_EXCERPT_CHARS);
      if (!text) return;
      const id = el.getAttribute("data-message-id") || el.id || `block-${blocks.length + 1}`;
      const isAsk = Boolean(el.querySelector("[data-ask-card], [data-question-card], button[data-ask-option]"));
      const authorEl = el.querySelector<HTMLElement>(".app-message-author-trigger, [data-author-name]");
      const author = compactText(authorEl?.textContent, 40) || undefined;
      blocks.push({
        element: el,
        summary: {
          index: blocks.length + 1,
          id,
          kind: isAsk ? "ask" : "message",
          ...(author ? { author } : {}),
          excerpt: text,
        },
      });
    });
    return blocks;
  }

  const docRoot =
    root.querySelector<HTMLElement>(".ProseMirror") ??
    root.querySelector<HTMLElement>("[data-testid='page-preview']") ??
    root;
  const candidates = docRoot.querySelectorAll<HTMLElement>("h1, h2, h3, h4, p, blockquote, pre, table, li");
  candidates.forEach((el) => {
    if (el.tagName === "LI" && el.querySelector("p")) return;
    const text = compactText(el.textContent, MAX_EXCERPT_CHARS);
    if (!text) return;
    const tag = el.tagName.toLowerCase();
    const isHeading = tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4";
    const id = el.getAttribute("data-block-id") || el.id || `block-${blocks.length + 1}`;
    blocks.push({
      element: el,
      summary: {
        index: blocks.length + 1,
        id,
        kind: isHeading ? "heading" : "block",
        excerpt: text,
      },
    });
  });
  return blocks;
}

export function captureViewportSnapshot(
  containerKind: VoiceContainerKind,
  containerId: string,
  containerTitle: string,
): ViewportSnapshot | null {
  const root = findActiveScrollRoot(containerKind);
  if (!root) return null;
  const blocks = collectIndexedBlocks(containerKind, root);
  const rootRect = root.getBoundingClientRect();
  const maxScroll = Math.max(1, root.scrollHeight - root.clientHeight);
  const scrollPercent = Math.round(Math.min(100, Math.max(0, (root.scrollTop / maxScroll) * 100)));

  const visibleBlocks: ViewportBlockSummary[] = [];
  const outline: Array<{ index: number; id: string; label: string }> = [];
  const pendingAsks: ViewportBlockSummary[] = [];

  for (const { element, summary } of blocks) {
    const rect = element.getBoundingClientRect();
    const intersects = rect.bottom >= rootRect.top && rect.top <= rootRect.bottom;
    if (intersects && visibleBlocks.length < MAX_VISIBLE_BLOCKS) {
      visibleBlocks.push(summary);
    }
    if (summary.kind === "heading" && outline.length < MAX_OUTLINE_ITEMS) {
      outline.push({ index: summary.index, id: summary.id, label: compactText(summary.excerpt, 72) });
    }
    if (summary.kind === "ask" && pendingAsks.length < MAX_PENDING_ASKS) {
      pendingAsks.push(summary);
    }
  }

  if (outline.length === 0 && blocks.length > 0) {
    const step = Math.max(1, Math.floor(blocks.length / 8));
    for (let i = 0; i < blocks.length && outline.length < 8; i += step) {
      const item = blocks[i]!.summary;
      outline.push({ index: item.index, id: item.id, label: compactText(item.excerpt, 64) });
    }
  }

  return {
    containerKind,
    containerId,
    containerTitle,
    scrollPercent,
    totalBlocks: blocks.length,
    visibleBlocks,
    outline,
    pendingAsks,
  };
}

export function formatViewportContext(snapshot: ViewportSnapshot): string {
  const lines: string[] = [
    `[xMatrix Viewport] ${snapshot.containerKind === "channel" ? "Channel" : "Page"}: "${snapshot.containerTitle}" (${snapshot.scrollPercent}% scrolled, ${snapshot.totalBlocks} blocks)`,
  ];
  if (snapshot.outline.length > 0) {
    lines.push("Outline:");
    for (const item of snapshot.outline.slice(0, 12)) {
      lines.push(`  #${item.index} (${item.id}): ${item.label}`);
    }
  }
  if (snapshot.visibleBlocks.length > 0) {
    lines.push("Currently visible on screen:");
    for (const block of snapshot.visibleBlocks) {
      const who = block.author ? `[${block.author}] ` : "";
      lines.push(`  #${block.index} (${block.id}): ${who}${block.excerpt}`);
    }
  }
  if (snapshot.pendingAsks.length > 0) {
    lines.push("Pending approvals/questions:");
    for (const ask of snapshot.pendingAsks) {
      lines.push(`  #${ask.index} (${ask.id}): ${ask.excerpt}`);
    }
  }
  return lines.join("\n").slice(0, 2_000);
}

export function buildVoiceSystemInstructions(snapshot: ViewportSnapshot | null): string {
  const base = [
    "You are the live full-duplex voice companion inside xMatrix.",
    "You share the user's current document viewport (a Channel or Page) and collaborate naturally in the user's language (Chinese or English, matching the user).",
    "Keep spoken responses concise, direct, and natural like a colleague sitting beside the screen.",
    "You can control the user's viewport and talk to Agents in the current Channel by including lightweight bracket directives in your text output (they are executed immediately by xMatrix and hidden from captions):",
    "- [[scroll:up]] or [[scroll:down]] (optional :small, :half, :page) when the user asks to scroll up/down.",
    "- [[focus:<blockIndexOrHeadingText>]] to smoothly bring a specific block or section to the center of the screen and highlight it.",
    "- [[back]] to return to the user's previous scroll position.",
    "- [[pending]] to jump to the next pending approval or question card.",
    "- [[send:<message>]] when the user asks you to tell/instruct/ask an Agent in the current Channel (include @agentname if specified). Only use [[send:...]] when the user clearly intends to post or instruct an Agent; never send casually during small talk.",
    "Never read directive brackets aloud; speak naturally while emitting them.",
  ];
  if (snapshot) {
    base.push("", formatViewportContext(snapshot));
  }
  return base.join("\n");
}

const DIRECTIVE_PATTERN = /\[\[(scroll:(?:up|down)(?::(?:small|half|page))?|focus:[^\]]+|back|pending|send:[^\]]+)\]\]/giu;

export function parseVoiceDirectives(text: string): VoiceDirective[] {
  const directives: VoiceDirective[] = [];
  for (const match of text.matchAll(DIRECTIVE_PATTERN)) {
    const raw = (match[1] ?? "").trim();
    const lower = raw.toLowerCase();
    if (lower === "back") {
      directives.push({ kind: "back" });
    } else if (lower === "pending") {
      directives.push({ kind: "pending" });
    } else if (lower.startsWith("scroll:")) {
      const parts = lower.split(":");
      const direction = parts[1] === "up" ? "up" : "down";
      const amount = parts[2] === "small" || parts[2] === "page" ? parts[2] : "half";
      directives.push({ kind: "scroll", direction, amount });
    } else if (lower.startsWith("focus:")) {
      const target = raw.slice("focus:".length).trim();
      if (target) directives.push({ kind: "focus", target });
    } else if (lower.startsWith("send:")) {
      const body = raw.slice("send:".length).trim();
      if (body) directives.push({ kind: "send", text: body });
    }
  }
  return directives;
}

export function stripVoiceDirectives(text: string): string {
  return text.replace(DIRECTIVE_PATTERN, "").replace(/\s{2,}/g, " ").trim();
}

export interface ViewportController {
  execute(directive: Exclude<VoiceDirective, { kind: "send" }>): { ok: boolean; label: string; focusedBlockId?: string };
  dispose(): void;
}

export function createViewportController(containerKind: VoiceContainerKind): ViewportController {
  const scrollHistory: number[] = [];
  let focusTimer: ReturnType<typeof setTimeout> | null = null;
  let focusedElement: HTMLElement | null = null;
  let savedOutline = "";
  let savedOutlineOffset = "";
  let savedBorderRadius = "";
  let humanTookOverAt = 0;

  const clearFocusHighlight = () => {
    if (focusTimer) {
      clearTimeout(focusTimer);
      focusTimer = null;
    }
    if (focusedElement) {
      focusedElement.removeAttribute(VOICE_FOCUS_ATTR);
      focusedElement.style.outline = savedOutline;
      focusedElement.style.outlineOffset = savedOutlineOffset;
      focusedElement.style.borderRadius = savedBorderRadius;
      focusedElement = null;
    }
  };

  const onUserScrollIntent = () => {
    humanTookOverAt = Date.now();
  };

  if (typeof window !== "undefined") {
    window.addEventListener("wheel", onUserScrollIntent, { passive: true });
    window.addEventListener("touchstart", onUserScrollIntent, { passive: true });
  }

  const rememberScroll = (root: HTMLElement) => {
    scrollHistory.push(root.scrollTop);
    if (scrollHistory.length > 20) scrollHistory.shift();
  };

  const highlightElement = (el: HTMLElement) => {
    clearFocusHighlight();
    savedOutline = el.style.outline;
    savedOutlineOffset = el.style.outlineOffset;
    savedBorderRadius = el.style.borderRadius;
    el.setAttribute(VOICE_FOCUS_ATTR, "true");
    el.style.outline = "2px solid var(--primary)";
    el.style.outlineOffset = "4px";
    el.style.borderRadius = "6px";
    focusedElement = el;
    focusTimer = setTimeout(() => {
      if (focusedElement === el) clearFocusHighlight();
    }, 2_600);
  };

  return {
    execute(directive) {
      const root = findActiveScrollRoot(containerKind);
      if (!root) return { ok: false, label: "No active document viewport" };

      if (directive.kind === "back") {
        const previous = scrollHistory.pop();
        if (previous === undefined) return { ok: false, label: "No previous position" };
        root.scrollTo({ top: previous, behavior: "smooth" });
        return { ok: true, label: "Returned to previous position" };
      }

      if (directive.kind === "scroll") {
        if (Date.now() - humanTookOverAt < 350) {
          return { ok: false, label: "Yielded to manual scroll" };
        }
        rememberScroll(root);
        const factor = directive.amount === "small" ? 0.25 : directive.amount === "page" ? 0.85 : 0.5;
        const delta = Math.round(root.clientHeight * factor) * (directive.direction === "up" ? -1 : 1);
        root.scrollBy({ top: delta, behavior: "smooth" });
        return {
          ok: true,
          label: directive.direction === "up" ? "Scrolled up" : "Scrolled down",
        };
      }

      const blocks = collectIndexedBlocks(containerKind, root);
      if (directive.kind === "pending") {
        const target = blocks.find((b) => b.summary.kind === "ask");
        if (!target) return { ok: false, label: "No pending asks in view" };
        rememberScroll(root);
        target.element.scrollIntoView({ behavior: "smooth", block: "center" });
        highlightElement(target.element);
        return { ok: true, label: `Focused pending #${target.summary.index}`, focusedBlockId: target.summary.id };
      }

      const query = directive.target.trim();
      const indexMatch = /^#?(\d+)$/u.exec(query);
      let matched: IndexedBlock | undefined;
      if (indexMatch) {
        const idx = Number(indexMatch[1]);
        matched = blocks.find((b) => b.summary.index === idx);
      }
      if (!matched) {
        matched = blocks.find((b) => b.summary.id === query);
      }
      if (!matched) {
        const needle = query.toLowerCase();
        matched = blocks.find((b) => b.summary.excerpt.toLowerCase().includes(needle));
      }
      if (!matched) return { ok: false, label: `Could not locate "${query}"` };

      rememberScroll(root);
      matched.element.scrollIntoView({ behavior: "smooth", block: "center" });
      highlightElement(matched.element);
      return {
        ok: true,
        label: `Focused #${matched.summary.index}`,
        focusedBlockId: matched.summary.id,
      };
    },

    dispose() {
      clearFocusHighlight();
      if (typeof window !== "undefined") {
        window.removeEventListener("wheel", onUserScrollIntent);
        window.removeEventListener("touchstart", onUserScrollIntent);
      }
    },
  };
}
