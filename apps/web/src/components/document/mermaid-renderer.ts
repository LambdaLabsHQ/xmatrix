import { setBounded } from "@/lib/bounded-collection";
import { codeLanguageLabel } from "@/components/dashboard/code-highlight";
import { importMermaidLibrary, type MermaidApi } from "@/components/document/mermaid-library-loader";
import {
  CODE_BLOCK_CARD_BASE_CLASS,
  CODE_BLOCK_CARD_STANDALONE_RADIUS,
  CODE_BLOCK_CODE_BASE_CLASS,
  CODE_BLOCK_CODE_UNWRAPPED_CLASS,
  CODE_BLOCK_CODE_WRAPPED_CLASS,
  CODE_BLOCK_MERMAID_CANVAS_CLASS,
  CODE_BLOCK_MERMAID_ERROR_CLASS,
  CODE_BLOCK_PRE_BASE_CLASS,
  CODE_BLOCK_PRE_PADDING_NORMAL,
  countCodeLines,
  createCodeBlockHeaderDom,
  syncCodeBlockHeaderDom,
} from "./code-block-frame";

export type MermaidRenderResult =
  | { readonly ok: true; readonly svg: string }
  | { readonly ok: false; readonly error: string };

export const MERMAID_MAX_SOURCE_CHARS = 64_000;
const MERMAID_CACHE_LIMIT = 128;

const MERMAID_LANGUAGES = new Set(["mermaid", "mmd"]);

const MERMAID_FONT_FAMILY =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';

interface CachedMermaidEntry {
  readonly baseId: string;
  readonly svg: string;
}

// Pure deterministic client-side Mermaid loader & SVG cache keyed solely by
// diagram source text (no account, Space, or conversation state), mirroring
// `code-highlight.ts`.
const mermaidRuntime: {
  libraryPromise: Promise<MermaidApi> | null;
  renderQueue: Promise<void>;
  renderSeq: number;
  mountSeq: number;
  readonly svgCache: Map<string, CachedMermaidEntry>;
  readonly inFlightRenders: Map<string, Promise<MermaidRenderResult>>;
} = {
  libraryPromise: null,
  renderQueue: Promise.resolve(),
  renderSeq: 0,
  mountSeq: 0,
  svgCache: new Map(),
  inFlightRenders: new Map(),
};

/** Returns true when a Markdown fence language names a Mermaid diagram. */
export function isMermaidLanguage(language: string): boolean {
  return MERMAID_LANGUAGES.has(language.trim().toLowerCase());
}

/** Normalizes Mermaid source text for stable caching and rendering. */
export function normalizeMermaidSource(source: string): string {
  return source.replace(/\r\n/gu, "\n").trim();
}

function nextUniqueSvgId(prefix: "xm-mmd" | "xm-mmd-i"): string {
  if (prefix === "xm-mmd") {
    mermaidRuntime.renderSeq += 1;
    return `${prefix}-${mermaidRuntime.renderSeq}`;
  }
  mermaidRuntime.mountSeq += 1;
  return `${prefix}-${mermaidRuntime.mountSeq}`;
}

function instantiateCachedSvg(entry: CachedMermaidEntry): string {
  const uniqueId = nextUniqueSvgId("xm-mmd-i");
  return entry.svg.replaceAll(entry.baseId, uniqueId);
}

/** Synchronously returns a uniquely scoped SVG if `source` was already rendered. */
export function getCachedMermaidSvg(source: string): string | null {
  const normalized = normalizeMermaidSource(source);
  if (!normalized) return null;
  const cached = mermaidRuntime.svgCache.get(normalized);
  if (!cached) return null;
  setBounded(mermaidRuntime.svgCache, normalized, cached, MERMAID_CACHE_LIMIT);
  return instantiateCachedSvg(cached);
}

async function loadMermaid(): Promise<MermaidApi> {
  mermaidRuntime.libraryPromise ??= importMermaidLibrary()
    .then((mermaid) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: "base",
        fontFamily: MERMAID_FONT_FAMILY,
        themeVariables: {
          background: "transparent",
          fontFamily: MERMAID_FONT_FAMILY,
          fontSize: "13px",
          primaryColor: "#efeae2",
          primaryTextColor: "#2d231b",
          primaryBorderColor: "#c4b9aa",
          secondaryColor: "#f4f0e9",
          secondaryTextColor: "#2d231b",
          secondaryBorderColor: "#d4cabd",
          tertiaryColor: "#eae3d8",
          tertiaryTextColor: "#2d231b",
          tertiaryBorderColor: "#c4b9aa",
          lineColor: "#726354",
          textColor: "#2d231b",
          mainBkg: "#efeae2",
          nodeBorder: "#c4b9aa",
          clusterBkg: "#f5f1ea",
          clusterBorder: "#d4cabd",
          titleColor: "#2d231b",
          edgeLabelBackground: "#f7f4ef",
          actorBkg: "#efeae2",
          actorBorder: "#c4b9aa",
          actorTextColor: "#2d231b",
          signalColor: "#5a4c3e",
          signalTextColor: "#2d231b",
          labelBoxBkgColor: "#f4f0e9",
          labelBoxBorderColor: "#d4cabd",
          labelTextColor: "#2d231b",
          noteBkgColor: "#f7f0e2",
          noteBorderColor: "#d9c7a3",
          noteTextColor: "#3a2e22",
          xyChart: {
            backgroundColor: "transparent",
            titleColor: "#2d231b",
            xAxisTitleColor: "#5a4c3e",
            xAxisLabelColor: "#5a4c3e",
            xAxisTickColor: "#b8aea0",
            xAxisLineColor: "#b8aea0",
            yAxisTitleColor: "#5a4c3e",
            yAxisLabelColor: "#5a4c3e",
            yAxisTickColor: "#b8aea0",
            yAxisLineColor: "#b8aea0",
            plotColorPalette: "#9a5b2c,#3b6e8c,#4b7a57,#8b4a6b,#6f5b99,#b5832d",
          },
        },
        flowchart: { useMaxWidth: true, htmlLabels: true, curve: "basis" },
        sequence: { useMaxWidth: true },
        gantt: { useMaxWidth: true },
        xyChart: { useMaxWidth: true },
      });
      return mermaid;
    })
    .catch((error) => {
      mermaidRuntime.libraryPromise = null;
      throw error;
    });
  return mermaidRuntime.libraryPromise;
}

const MERMAID_SYNTAX_ERROR_TEXT = "Could not render Mermaid diagram — showing source.";

/**
 * Lazily loads Mermaid in the browser and renders `source` to sanitized SVG.
 * Concurrent calls are serialized to prevent Mermaid DOM/layout interference,
 * and successful outputs are stored in a bounded LRU cache.
 */
export async function renderMermaidSvg(source: string): Promise<MermaidRenderResult> {
  const normalized = normalizeMermaidSource(source);
  if (!normalized) {
    return { ok: false, error: "" };
  }
  if (normalized.length > MERMAID_MAX_SOURCE_CHARS) {
    return { ok: false, error: "Diagram exceeds maximum render size." };
  }
  if (typeof window === "undefined" || typeof document === "undefined" || !document.body) {
    return { ok: false, error: "Mermaid rendering requires a browser environment." };
  }

  const cached = getCachedMermaidSvg(normalized);
  if (cached !== null) {
    return { ok: true, svg: cached };
  }

  const existing = mermaidRuntime.inFlightRenders.get(normalized);
  if (existing) {
    const result = await existing;
    if (!result.ok) return result;
    const fresh = getCachedMermaidSvg(normalized);
    return { ok: true, svg: fresh ?? result.svg };
  }

  const task = new Promise<MermaidRenderResult>((resolve) => {
    mermaidRuntime.renderQueue = mermaidRuntime.renderQueue
      .then(async () => {
        const recheck = getCachedMermaidSvg(normalized);
        if (recheck !== null) {
          resolve({ ok: true, svg: recheck });
          return;
        }
        const renderId = nextUniqueSvgId("xm-mmd");
        const scratch = document.createElement("div");
        scratch.setAttribute("aria-hidden", "true");
        scratch.style.cssText =
          "position:fixed;left:-99999px;top:0;width:960px;visibility:hidden;pointer-events:none;overflow:hidden;";
        document.body.append(scratch);
        try {
          const mermaid = await loadMermaid();
          const { svg } = await mermaid.render(renderId, normalized, scratch);
          const entry: CachedMermaidEntry = { baseId: renderId, svg };
          setBounded(mermaidRuntime.svgCache, normalized, entry, MERMAID_CACHE_LIMIT);
          resolve({ ok: true, svg: instantiateCachedSvg(entry) });
        } catch {
          resolve({ ok: false, error: MERMAID_SYNTAX_ERROR_TEXT });
        } finally {
          scratch.remove();
          document.getElementById(`d${renderId}`)?.remove();
          document.getElementById(renderId)?.remove();
        }
      })
      .catch(() => {
        resolve({ ok: false, error: MERMAID_SYNTAX_ERROR_TEXT });
      });
  });

  mermaidRuntime.inFlightRenders.set(normalized, task);
  try {
    return await task;
  } finally {
    mermaidRuntime.inFlightRenders.delete(normalized);
  }
}

/**
 * Hydrates a DOM canvas element with the rendered Mermaid SVG for `source`.
 * Uses a synchronous cache hit when available and returns a cancellation callback.
 */
export function hydrateMermaidCanvasElement(
  host: HTMLElement,
  source: string,
  options?: {
    readonly onRendered?: () => void;
    readonly onError?: (error: string) => void;
  },
): () => void {
  const normalized = normalizeMermaidSource(source);
  if (!normalized) {
    host.replaceChildren();
    delete host.dataset.mermaidState;
    return () => {};
  }

  const cached = getCachedMermaidSvg(normalized);
  if (cached !== null) {
    host.innerHTML = cached;
    host.dataset.mermaidState = "ready";
    options?.onRendered?.();
    return () => {};
  }

  let cancelled = false;
  host.dataset.mermaidState = "loading";
  void renderMermaidSvg(normalized).then((result) => {
    if (cancelled) return;
    if (result.ok) {
      host.innerHTML = result.svg;
      host.dataset.mermaidState = "ready";
      options?.onRendered?.();
    } else {
      host.dataset.mermaidState = "error";
      options?.onError?.(result.error);
    }
  });

  return () => {
    cancelled = true;
  };
}

/**
 * Upgrades static `<pre data-language="mermaid"><code>` blocks drawn by
 * `page-document-render.ts` into the shared warm-paper Mermaid card with
 * Diagram/Code toggle and Copy control, skipping diff-annotated blocks.
 */
export function renderDrawnMermaidBlocks(root: HTMLElement): void {
  const doc = root.ownerDocument;
  const pres = Array.from(root.querySelectorAll<HTMLPreElement>("pre[data-language]"));
  for (const pre of pres) {
    if (pre.closest(".message-code-block")) continue;
    const rawInfo = pre.dataset.language ?? "";
    const language = /^([A-Za-z0-9_+-]+)/u.exec(rawInfo.trim())?.[1] ?? "";
    if (!isMermaidLanguage(language)) continue;
    if (pre.querySelector("ins, del, .page-diff-added, .page-diff-removed")) continue;

    const code = pre.firstElementChild?.tagName === "CODE" ? (pre.firstElementChild as HTMLElement) : null;
    if (!code) continue;
    const rawText = (code.textContent ?? "").replace(/\n$/u, "");
    if (!normalizeMermaidSource(rawText)) continue;

    const lineCount = countCodeLines(rawText);
    const label = codeLanguageLabel(language);
    let showSource = false;
    let wrapped = false;
    let copied = false;
    let copiedTimer: number | null = null;
    let renderError: string | null = null;

    const card = doc.createElement("div");
    card.className = `${CODE_BLOCK_CARD_BASE_CLASS} ${CODE_BLOCK_CARD_STANDALONE_RADIUS}`;
    card.dataset.language = language;
    card.dataset.languageLabel = label.name;
    card.dataset.mermaid = "true";

    const canvas = doc.createElement("div");
    canvas.className = CODE_BLOCK_MERMAID_CANVAS_CLASS;
    canvas.dataset.mermaidCanvas = "true";

    const errorBanner = doc.createElement("div");
    errorBanner.className = CODE_BLOCK_MERMAID_ERROR_CLASS;
    errorBanner.hidden = true;

    const preEl = doc.createElement("pre");
    preEl.className = `${CODE_BLOCK_PRE_BASE_CLASS} ${CODE_BLOCK_PRE_PADDING_NORMAL}`;
    preEl.dataset.language = language;
    const codeEl = doc.createElement("code");
    codeEl.className = `${CODE_BLOCK_CODE_BASE_CLASS} ${CODE_BLOCK_CODE_UNWRAPPED_CLASS}`;
    codeEl.textContent = rawText;
    preEl.append(codeEl);

    const sync = () => {
      const displaySource = showSource || Boolean(renderError);
      syncCodeBlockHeaderDom(headerRefs, {
        language,
        displayName: label.name,
        kind: label.kind,
        lineCount,
        wrapped,
        copied,
        isMermaid: true,
        showMermaidSource: displaySource,
      });
      canvas.hidden = displaySource;
      preEl.hidden = !displaySource;
      if (renderError && !showSource) {
        errorBanner.hidden = false;
        errorBanner.textContent = renderError;
      } else {
        errorBanner.hidden = true;
        errorBanner.textContent = "";
      }
      codeEl.className = `${CODE_BLOCK_CODE_BASE_CLASS} ${
        wrapped ? CODE_BLOCK_CODE_WRAPPED_CLASS : CODE_BLOCK_CODE_UNWRAPPED_CLASS
      }`;
    };

    const headerRefs = createCodeBlockHeaderDom(doc, {
      onToggleMode: () => {
        renderError = null;
        showSource = !showSource;
        sync();
      },
      onToggleWrap: () => {
        wrapped = !wrapped;
        sync();
      },
      onCopy: () => {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(rawText).catch(() => undefined);
        }
        copied = true;
        sync();
        if (copiedTimer !== null) window.clearTimeout(copiedTimer);
        copiedTimer = window.setTimeout(() => {
          copiedTimer = null;
          copied = false;
          sync();
        }, 1400);
      },
    });

    card.append(headerRefs.header, canvas, errorBanner, preEl);
    pre.replaceWith(card);
    sync();

    hydrateMermaidCanvasElement(canvas, rawText, {
      onRendered: () => {
        renderError = null;
        sync();
      },
      onError: (message) => {
        renderError = message || "Unable to render diagram";
        sync();
      },
    });
  }
}
