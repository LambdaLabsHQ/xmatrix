import { parseMathMarkdownSource } from "@xmatrix/protocol";
import { setBounded } from "@/lib/bounded-collection";
import { importKatexLibrary, type KatexApi } from "@/components/document/katex-library-loader";

export type MathRenderResult =
  | { readonly ok: true; readonly html: string }
  | { readonly ok: false; readonly error: string };

export const MATH_MAX_SOURCE_CHARS = 16_000;
const MATH_CACHE_LIMIT = 512;

export const MATH_INLINE_CLASS =
  "xmatrix-math-inline inline max-w-full align-baseline [&_.katex]:text-[1.03em] [&_.katex]:leading-normal";

export const MATH_BLOCK_CLASS =
  "xmatrix-math-block my-3 block max-w-full overflow-x-auto overflow-y-hidden py-1 text-center [-webkit-overflow-scrolling:touch] overscroll-x-contain touch-pan-x touch-pan-y [scrollbar-width:thin] [scrollbar-color:color-mix(in_oklch,var(--foreground)_24%,transparent)_transparent] [&_.katex-display]:my-0! [&_.katex]:text-[1.06em]";

export const MATH_RAW_FALLBACK_CLASS =
  "font-mono text-[0.88em] text-muted-foreground";

const katexRuntime: {
  library: KatexApi | null;
  libraryPromise: Promise<KatexApi> | null;
  readonly htmlCache: Map<string, string>;
} = {
  library: null,
  libraryPromise: null,
  htmlCache: new Map(),
};

function cacheKey(tex: string, displayMode: boolean): string {
  return `${displayMode ? "D" : "I"}\u0000${tex}`;
}

export function normalizeMathSource(tex: string): string {
  return tex.replace(/\r\n?/gu, "\n").trim();
}

function renderWithLoadedKatex(katex: KatexApi, normalized: string, displayMode: boolean): MathRenderResult {
  try {
    const html = katex.renderToString(normalized, {
      displayMode,
      output: "htmlAndMathml",
      throwOnError: true,
      strict: false,
      trust: false,
      maxSize: 50,
      maxExpand: 1000,
    });
    setBounded(katexRuntime.htmlCache, cacheKey(normalized, displayMode), html, MATH_CACHE_LIMIT);
    return { ok: true, html };
  } catch {
    return { ok: false, error: "Could not render formula." };
  }
}

/**
 * Synchronously returns cached KaTeX HTML (or renders immediately if KaTeX is
 * already loaded in memory) so repeated formulas and Read <-> Edit handoffs
 * paint on Frame 1 with zero flicker.
 */
export function getCachedMathHtml(tex: string, displayMode: boolean): string | null {
  const normalized = normalizeMathSource(tex);
  if (!normalized || normalized.length > MATH_MAX_SOURCE_CHARS) return null;
  const key = cacheKey(normalized, displayMode);
  const cached = katexRuntime.htmlCache.get(key);
  if (cached !== undefined) {
    setBounded(katexRuntime.htmlCache, key, cached, MATH_CACHE_LIMIT);
    return cached;
  }
  if (katexRuntime.library) {
    const rendered = renderWithLoadedKatex(katexRuntime.library, normalized, displayMode);
    return rendered.ok ? rendered.html : null;
  }
  return null;
}

async function loadKatex(): Promise<KatexApi> {
  if (katexRuntime.library) return katexRuntime.library;
  katexRuntime.libraryPromise ??= importKatexLibrary()
    .then((katex) => {
      katexRuntime.library = katex;
      return katex;
    })
    .catch((error) => {
      katexRuntime.libraryPromise = null;
      throw error;
    });
  return katexRuntime.libraryPromise;
}

/**
 * Lazily loads KaTeX and renders `tex` to sanitized HTML+MathML with strict
 * `trust: false` and bounded macro expansion (`maxExpand: 1000`).
 */
export async function renderMathHtml(tex: string, displayMode: boolean): Promise<MathRenderResult> {
  const normalized = normalizeMathSource(tex);
  if (!normalized) {
    return { ok: false, error: "" };
  }
  if (normalized.length > MATH_MAX_SOURCE_CHARS) {
    return { ok: false, error: "Formula exceeds maximum render size." };
  }
  const cached = getCachedMathHtml(normalized, displayMode);
  if (cached !== null) {
    return { ok: true, html: cached };
  }
  try {
    const katex = await loadKatex();
    return renderWithLoadedKatex(katex, normalized, displayMode);
  } catch {
    return { ok: false, error: "Formula renderer is unavailable." };
  }
}

/**
 * Hydrates a DOM host element with rendered KaTeX HTML for `tex`, using a
 * synchronous cache hit when available and falling back cleanly to `rawFallback`
 * on syntax error. Returns a cancellation callback.
 */
export function hydrateMathElement(
  host: HTMLElement,
  tex: string,
  displayMode: boolean,
  rawFallback?: string,
): () => void {
  const normalized = normalizeMathSource(tex);
  const fallback = rawFallback ?? (displayMode ? `$$${tex}$$` : `$${tex}$`);
  if (!normalized) {
    host.textContent = fallback;
    host.dataset.mathState = "error";
    return () => {};
  }

  const cached = getCachedMathHtml(normalized, displayMode);
  if (cached !== null) {
    host.innerHTML = cached;
    host.dataset.mathState = "ready";
    return () => {};
  }

  let cancelled = false;
  host.textContent = fallback;
  host.dataset.mathState = "loading";
  void renderMathHtml(normalized, displayMode).then((result) => {
    if (cancelled) return;
    if (result.ok) {
      host.innerHTML = result.html;
      host.dataset.mathState = "ready";
    } else {
      host.textContent = fallback;
      host.dataset.mathState = "error";
    }
  });

  return () => {
    cancelled = true;
  };
}

/**
 * Upgrades static `pre[data-markdown]` and `code[data-markdown]` elements drawn
 * by `page-document-render.ts` into rendered KaTeX formulas, skipping diff-annotated
 * elements so History/Recent-diff views remain readable.
 */
export function renderDrawnMathElements(root: HTMLElement): () => void {
  const doc = root.ownerDocument;
  const cancels: Array<() => void> = [];

  for (const pre of Array.from(root.querySelectorAll<HTMLPreElement>("pre[data-markdown]"))) {
    if (pre.querySelector("ins, del, .page-diff-added, .page-diff-removed")) continue;
    const raw = pre.textContent ?? "";
    const parsed = parseMathMarkdownSource(raw, true);
    if (!parsed) continue;
    const host = doc.createElement("div");
    host.className = MATH_BLOCK_CLASS;
    host.dataset.mathFormula = "block";
    host.dataset.mathTex = parsed.tex;
    host.dataset.mathRaw = raw;
    pre.replaceWith(host);
    cancels.push(hydrateMathElement(host, parsed.tex, true, raw));
  }

  for (const code of Array.from(root.querySelectorAll<HTMLElement>("code[data-markdown]"))) {
    if (code.querySelector("ins, del, .page-diff-added, .page-diff-removed")) continue;
    const raw = code.textContent ?? "";
    const parsed = parseMathMarkdownSource(raw, false);
    if (!parsed) continue;
    const host = doc.createElement("span");
    host.className = MATH_INLINE_CLASS;
    host.dataset.mathFormula = "inline";
    host.dataset.mathTex = parsed.tex;
    host.dataset.mathRaw = raw;
    code.replaceWith(host);
    cancels.push(hydrateMathElement(host, parsed.tex, false, raw));
  }

  return () => {
    for (const cancel of cancels) cancel();
  };
}
