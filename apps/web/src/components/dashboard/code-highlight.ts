"use client";

import { useEffect, useMemo, useState } from "react";
import type { HLJSApi } from "highlight.js";
import { setBounded } from "@/lib/bounded-collection";

// highlight.js and its grammars load after the first code block appears, so a conversation without code never
// downloads them; a block draws as plain ink until they arrive and then takes its colours in place.
const loaderState: {
  core: HLJSApi | null;
  coreLoading: Promise<HLJSApi> | null;
  highlighter: HLJSApi | null;
  loading: Promise<HLJSApi> | null;
  languages: Map<string, Promise<void>>;
  detectedLoading: Promise<void> | null;
} = {
  core: null,
  coreLoading: null,
  highlighter: null,
  loading: null,
  languages: new Map(),
  detectedLoading: null,
};
const highlightCache = new Map<string, string | null>();
const HIGHLIGHT_CACHE_LIMIT = 256;

const GRAMMARS = {
  bash: () => import("highlight.js/lib/languages/bash"),
  c: () => import("highlight.js/lib/languages/c"),
  cpp: () => import("highlight.js/lib/languages/cpp"),
  css: () => import("highlight.js/lib/languages/css"),
  diff: () => import("highlight.js/lib/languages/diff"),
  dockerfile: () => import("highlight.js/lib/languages/dockerfile"),
  go: () => import("highlight.js/lib/languages/go"),
  ini: () => import("highlight.js/lib/languages/ini"),
  java: () => import("highlight.js/lib/languages/java"),
  javascript: () => import("highlight.js/lib/languages/javascript"),
  json: () => import("highlight.js/lib/languages/json"),
  kotlin: () => import("highlight.js/lib/languages/kotlin"),
  markdown: () => import("highlight.js/lib/languages/markdown"),
  norn: () => import("./norn-grammar"),
  php: () => import("highlight.js/lib/languages/php"),
  python: () => import("highlight.js/lib/languages/python"),
  ruby: () => import("highlight.js/lib/languages/ruby"),
  rust: () => import("highlight.js/lib/languages/rust"),
  shell: () => import("highlight.js/lib/languages/shell"),
  sql: () => import("highlight.js/lib/languages/sql"),
  swift: () => import("highlight.js/lib/languages/swift"),
  typescript: () => import("highlight.js/lib/languages/typescript"),
  xml: () => import("highlight.js/lib/languages/xml"),
  yaml: () => import("highlight.js/lib/languages/yaml"),
};

type GrammarName = keyof typeof GRAMMARS;

const LANGUAGE_TO_GRAMMAR: Record<string, GrammarName> = {
  bash: "bash", sh: "bash", zsh: "bash",
  shell: "shell", console: "shell", shellsession: "shell",
  c: "c", h: "c",
  cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", "c++": "cpp",
  css: "css",
  diff: "diff", patch: "diff",
  dockerfile: "dockerfile", docker: "dockerfile",
  go: "go", golang: "go",
  ini: "ini", toml: "ini",
  java: "java",
  javascript: "javascript", js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
  json: "json", jsonc: "json",
  kotlin: "kotlin", kt: "kotlin", kts: "kotlin",
  markdown: "markdown", md: "markdown",
  norn: "norn",
  php: "php",
  python: "python", py: "python",
  ruby: "ruby", rb: "ruby",
  rust: "rust", rs: "rust",
  sql: "sql",
  swift: "swift",
  typescript: "typescript", ts: "typescript", tsx: "typescript", mts: "typescript", cts: "typescript",
  xml: "xml", html: "xml", xhtml: "xml", svg: "xml",
  yaml: "yaml", yml: "yaml",
};

// A fence that names no language is coloured only when one of these clearly claims it; a table, a log or prose
// in a fence stays plain ink rather than taking a guess's colours.
const DETECTED: GrammarName[] = ["bash", "json", "typescript", "python", "yaml", "sql", "diff", "swift", "rust", "go", "css", "xml"];
const DETECTION_RELEVANCE = 4;
const AUTO_DETECT_MAX_CHARS = 4_000;
const SYNC_HIGHLIGHT_MAX_CHARS = 8_000;

async function loadCore(): Promise<HLJSApi> {
  if (loaderState.core) return loaderState.core;
  loaderState.coreLoading ??= import("highlight.js/lib/core")
    .then(({ default: hljs }) => {
      loaderState.core = hljs;
      return hljs;
    })
    .catch((error) => {
      loaderState.coreLoading = null;
      throw error;
    });
  return loaderState.coreLoading;
}

async function ensureGrammar(hljs: HLJSApi, name: GrammarName): Promise<void> {
  if (hljs.getLanguage(name)) return;
  let pending = loaderState.languages.get(name);
  if (!pending) {
    pending = GRAMMARS[name]()
      .then(({ default: grammar }) => {
        if (!hljs.getLanguage(name)) hljs.registerLanguage(name, grammar);
      })
      .catch((error) => {
        loaderState.languages.delete(name);
        throw error;
      });
    loaderState.languages.set(name, pending);
  }
  await pending;
}

async function loadHighlighterForLanguage(language: string): Promise<HLJSApi | null> {
  const key = language.trim().toLowerCase();
  if (key) {
    const grammar = LANGUAGE_TO_GRAMMAR[key];
    if (!grammar) return null;
    const hljs = await loadCore();
    await ensureGrammar(hljs, grammar);
    return hljs;
  }
  const hljs = await loadCore();
  loaderState.detectedLoading ??= Promise.all(DETECTED.map((name) => ensureGrammar(hljs, name)))
    .then(() => undefined)
    .catch((error) => {
      loaderState.detectedLoading = null;
      throw error;
    });
  await loaderState.detectedLoading;
  return hljs;
}

/** highlight.js once all grammars have loaded, else null. */
export function loadedHighlighter(): HLJSApi | null {
  return loaderState.highlighter;
}

export function loadHighlighter(): Promise<HLJSApi> {
  loaderState.loading ??= (async () => {
    const hljs = await loadCore();
    await Promise.all((Object.keys(GRAMMARS) as GrammarName[]).map((name) => ensureGrammar(hljs, name)));
    loaderState.highlighter = hljs;
    return hljs;
  })().catch((error) => {
    loaderState.loading = null;
    throw error;
  });
  return loaderState.loading;
}

export function highlightCode(hljs: HLJSApi, text: string, language: string): string | null {
  // Pure deterministic cache keyed by language + source text so scrolling code
  // blocks in and out of virtualized timelines does not re-parse grammars.
  const cacheable = text.length <= 24_000;
  const cacheKey = cacheable ? `${language}\u0000${text}` : "";
  if (cacheable) {
    const cached = highlightCache.get(cacheKey);
    if (cached !== undefined) {
      setBounded(highlightCache, cacheKey, cached, HIGHLIGHT_CACHE_LIMIT);
      return cached;
    }
  }
  let result: string | null;
  if (language) {
    result = hljs.getLanguage(language) ? hljs.highlight(text, { language, ignoreIllegals: true }).value : null;
  } else if (text.length > AUTO_DETECT_MAX_CHARS) {
    result = null;
  } else {
    const detected = hljs.highlightAuto(text, DETECTED);
    result = detected.relevance >= DETECTION_RELEVANCE ? detected.value : null;
  }
  if (cacheable) setBounded(highlightCache, cacheKey, result, HIGHLIGHT_CACHE_LIMIT);
  return result;
}

export type CodeInkRun = { from: number; to: number; className: string };

/** The coloured runs of a highlighted text as offsets into it, for an editor that draws them as decorations. */
export function highlightRuns(hljs: HLJSApi, text: string, language: string): CodeInkRun[] | null {
  const html = highlightCode(hljs, text, language);
  if (html === null) return null;
  const template = document.createElement("template");
  template.innerHTML = html;
  const runs: CodeInkRun[] = [];
  let offset = 0;
  const walk = (node: Node, className: string) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const length = child.textContent?.length ?? 0;
        if (className && length) runs.push({ from: offset, to: offset + length, className });
        offset += length;
      } else if (child instanceof Element) {
        walk(child, [className, child.className].filter(Boolean).join(" "));
      }
    }
  };
  walk(template.content, "");
  return runs;
}

/** The block's highlighted markup (escaped by highlight.js), or null while loading or when nothing claims it. */
export function useHighlightedCode(text: string, language: string): string | null {
  const [loadedLanguage, setLoadedLanguage] = useState<string | null>(null);
  const [deferredHighlight, setDeferredHighlight] = useState<{ readonly cacheKey: string; readonly value: string | null } | null>(null);
  const key = language.trim().toLowerCase();
  const grammar = key ? LANGUAGE_TO_GRAMMAR[key] : undefined;
  const skipAutoDetect = !key && text.length > AUTO_DETECT_MAX_CHARS;
  const currentCore = loaderState.core;
  const ready = Boolean(
    !skipAutoDetect && currentCore && (key ? (grammar ? currentCore.getLanguage(grammar) : false) : DETECTED.every((name) => currentCore.getLanguage(name))),
  );
  const needsLoad = !skipAutoDetect && !ready && (!key || Boolean(grammar));
  useEffect(() => {
    if (!needsLoad) return;
    let live = true;
    void loadHighlighterForLanguage(language)
      .then((loaded) => {
        if (live && loaded) setLoadedLanguage(key || "*");
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key, language, needsLoad]);
  const activeReady = !skipAutoDetect && (ready || loadedLanguage === (key || "*"));
  const resolvedLang = key ? (grammar ?? "") : "";
  const cacheKey = `${resolvedLang}\u0000${text}`;
  const shouldDefer = activeReady && !highlightCache.has(cacheKey) && (!key || text.length > SYNC_HIGHLIGHT_MAX_CHARS);

  useEffect(() => {
    if (!shouldDefer) return;
    const hljs = loaderState.core;
    if (!hljs) return;
    if (key && (!grammar || !hljs.getLanguage(grammar))) return;
    if (!key && !DETECTED.every((name) => hljs.getLanguage(name))) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      const value = highlightCode(hljs, text, resolvedLang);
      if (!cancelled) setDeferredHighlight({ cacheKey, value });
    };
    const idleApi = typeof window !== "undefined"
      ? (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void })
      : null;
    if (idleApi?.requestIdleCallback) {
      const id = idleApi.requestIdleCallback(run, { timeout: 120 });
      return () => {
        cancelled = true;
        idleApi.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(run, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cacheKey, grammar, key, resolvedLang, shouldDefer, text]);

  return useMemo(() => {
    if (!activeReady) return null;
    if (shouldDefer) {
      return deferredHighlight?.cacheKey === cacheKey ? deferredHighlight.value : null;
    }
    const hljs = loaderState.core;
    if (!hljs) return null;
    if (key) {
      if (!grammar || !hljs.getLanguage(grammar)) return null;
      return highlightCode(hljs, text, grammar);
    }
    if (!DETECTED.every((name) => hljs.getLanguage(name))) return null;
    return highlightCode(hljs, text, "");
  }, [activeReady, cacheKey, deferredHighlight, grammar, key, shouldDefer, text]);
}

const LANGUAGE_NAMES: Record<string, string> = {
  bash: "Bash", sh: "Shell", shell: "Shell", zsh: "Zsh", console: "Terminal", shellsession: "Terminal",
  js: "JavaScript", javascript: "JavaScript", jsx: "JSX", ts: "TypeScript", typescript: "TypeScript", tsx: "TSX",
  json: "JSON", jsonc: "JSON", yaml: "YAML", yml: "YAML", toml: "TOML", ini: "INI",
  py: "Python", python: "Python", rb: "Ruby", ruby: "Ruby", go: "Go", golang: "Go", rs: "Rust", rust: "Rust",
  swift: "Swift", kotlin: "Kotlin", kt: "Kotlin", java: "Java", c: "C", cpp: "C++", php: "PHP",
  sql: "SQL", diff: "Diff", patch: "Diff", css: "CSS", html: "HTML", xml: "XML", svg: "SVG",
  md: "Markdown", markdown: "Markdown", mermaid: "Mermaid", mmd: "Mermaid", norn: "Norn", dockerfile: "Dockerfile", docker: "Dockerfile", text: "Text", txt: "Text",
};
const TERMINAL_LANGUAGES = new Set(["bash", "sh", "shell", "zsh", "console", "shellsession", "powershell", "ps1", "fish"]);
const DATA_LANGUAGES = new Set(["json", "jsonc", "yaml", "yml", "toml", "ini"]);
const DIAGRAM_LANGUAGES = new Set(["mermaid", "mmd"]);

/** How a fence's language reads above its code: a proper name, and whether it is a terminal, data, diagram, or source. */
export function codeLanguageLabel(language: string): { name: string; kind: "terminal" | "data" | "diagram" | "source" } {
  const key = language.toLowerCase();
  const kind = TERMINAL_LANGUAGES.has(key)
    ? "terminal"
    : DATA_LANGUAGES.has(key)
      ? "data"
      : DIAGRAM_LANGUAGES.has(key)
        ? "diagram"
        : "source";
  return { name: LANGUAGE_NAMES[key] ?? language, kind };
}
