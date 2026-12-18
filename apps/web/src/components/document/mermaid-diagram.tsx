"use client";

import { isValidElement, useEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Check, Code2, Copy, Eye, Workflow, WrapText } from "lucide-react";
import {
  CODE_BLOCK_CARD_BASE_CLASS,
  CODE_BLOCK_CARD_STANDALONE_RADIUS,
  CODE_BLOCK_CODE_BASE_CLASS,
  CODE_BLOCK_CODE_UNWRAPPED_CLASS,
  CODE_BLOCK_CODE_WRAPPED_CLASS,
  CODE_BLOCK_COPY_BUTTON_CLASS,
  CODE_BLOCK_HEADER_CLASS,
  CODE_BLOCK_LANGUAGE_CLASS,
  CODE_BLOCK_MERMAID_CANVAS_CLASS,
  CODE_BLOCK_MERMAID_ERROR_CLASS,
  CODE_BLOCK_MODE_BUTTON_CLASS,
  CODE_BLOCK_PRE_BASE_CLASS,
  CODE_BLOCK_PRE_PADDING_NORMAL,
  CODE_BLOCK_WRAP_BUTTON_ACTIVE_CLASS,
  CODE_BLOCK_WRAP_BUTTON_BASE_CLASS,
  CODE_BLOCK_WRAP_BUTTON_IDLE_CLASS,
} from "./code-block-frame";
import {
  getCachedMermaidSvg,
  isMermaidLanguage,
  normalizeMermaidSource,
  renderMermaidSvg,
} from "./mermaid-renderer";
import { MathFormula } from "./math-formula";

const MERMAID_STREAM_DEBOUNCE_MS = 180;

interface MermaidRenderState {
  readonly source: string;
  readonly svg: string | null;
  readonly error: string | null;
}

/**
 * Renders a Mermaid diagram to sanitized SVG with synchronous cache reuse,
 * streaming-safe debounce (preserving the last valid SVG while tokens arrive),
 * and graceful syntax-error fallback to raw source code.
 */
export function MermaidDiagram({
  source,
  fallbackCode,
}: {
  readonly source: string;
  readonly fallbackCode: ReactNode;
}) {
  const normalized = normalizeMermaidSource(source);
  const cachedSvg = useMemo(() => getCachedMermaidSvg(normalized), [normalized]);
  const [rendered, setRendered] = useState<MermaidRenderState>({
    source: "",
    svg: null,
    error: null,
  });
  const hasMountedOnceRef = useRef(false);

  useEffect(() => {
    if (!normalized || cachedSvg !== null) {
      hasMountedOnceRef.current = true;
      return;
    }

    let cancelled = false;
    const delay = hasMountedOnceRef.current ? MERMAID_STREAM_DEBOUNCE_MS : 0;
    hasMountedOnceRef.current = true;

    const run = () => {
      void renderMermaidSvg(normalized).then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setRendered({ source: normalized, svg: result.svg, error: null });
        } else {
          setRendered((prev) => ({
            source: normalized,
            svg: prev.svg,
            error: result.error || "Unable to render diagram",
          }));
        }
      });
    };

    if (delay === 0) {
      run();
      return () => {
        cancelled = true;
      };
    }

    const timer = window.setTimeout(run, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cachedSvg, normalized]);

  if (!normalized) {
    return <>{fallbackCode}</>;
  }

  const activeSvg = cachedSvg ?? rendered.svg;
  const activeError = cachedSvg !== null ? null : (rendered.source === normalized ? rendered.error : null);

  if (activeSvg) {
    return (
      <>
        <div
          className={CODE_BLOCK_MERMAID_CANVAS_CLASS}
          data-mermaid-canvas="true"
          data-mermaid-state="ready"
          dangerouslySetInnerHTML={{ __html: activeSvg }}
        />
        {activeError ? (
          <div className={CODE_BLOCK_MERMAID_ERROR_CLASS} role="status">
            <span>{activeError}</span>
          </div>
        ) : null}
      </>
    );
  }

  if (activeError) {
    return (
      <>
        <div className={CODE_BLOCK_MERMAID_ERROR_CLASS} role="status">
          <span>{activeError}</span>
        </div>
        {fallbackCode}
      </>
    );
  }

  return (
    <div
      className={`${CODE_BLOCK_MERMAID_CANVAS_CLASS} min-h-[7rem] items-center text-[12px] text-muted-foreground/75`}
      data-mermaid-canvas="true"
      data-mermaid-state="loading"
    >
      Rendering diagram…
    </div>
  );
}

function extractReactText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractReactText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractReactText(node.props.children);
  }
  return "";
}

function extractMermaidChild(children: ReactNode): { readonly language: string; readonly source: string } | null {
  const child = Array.isArray(children) ? children[0] : children;
  if (!isValidElement<{ className?: string; children?: ReactNode }>(child)) return null;
  const className = typeof child.props.className === "string" ? child.props.className : "";
  const match = /\blanguage-([A-Za-z0-9_+-]+)\b/u.exec(className);
  const language = match?.[1] ?? "";
  if (!isMermaidLanguage(language)) return null;
  return {
    language,
    source: extractReactText(child.props.children).replace(/\n$/u, ""),
  };
}

function MermaidStandaloneCard({
  language,
  source,
}: {
  readonly language: string;
  readonly source: string;
}) {
  const [showSource, setShowSource] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  async function handleCopy() {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(source).catch(() => undefined);
    }
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1400);
  }

  const codeFallback = (
    <pre className={`${CODE_BLOCK_PRE_BASE_CLASS} ${CODE_BLOCK_PRE_PADDING_NORMAL}`} tabIndex={0}>
      <code
        className={`${CODE_BLOCK_CODE_BASE_CLASS} ${
          wrapped ? CODE_BLOCK_CODE_WRAPPED_CLASS : CODE_BLOCK_CODE_UNWRAPPED_CLASS
        }`}
      >
        {source}
      </code>
    </pre>
  );

  return (
    <div
      className={`${CODE_BLOCK_CARD_BASE_CLASS} ${CODE_BLOCK_CARD_STANDALONE_RADIUS}`}
      data-language={language}
      data-mermaid="true"
    >
      <div className={CODE_BLOCK_HEADER_CLASS}>
        <div className={CODE_BLOCK_LANGUAGE_CLASS}>
          <Workflow aria-hidden className="size-3.5 shrink-0 opacity-80" />
          <span className="truncate">Mermaid</span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title={showSource ? "Show rendered diagram" : "View Mermaid source"}
            aria-label={showSource ? "Show rendered diagram" : "View Mermaid source"}
            aria-pressed={showSource}
            onClick={() => setShowSource((prev) => !prev)}
            className={CODE_BLOCK_MODE_BUTTON_CLASS}
          >
            {showSource ? <Eye className="size-3.5" /> : <Code2 className="size-3.5" />}
            <span>{showSource ? "Diagram" : "Code"}</span>
          </button>
          {showSource ? (
            <button
              type="button"
              title={wrapped ? "Disable line wrap" : "Wrap long lines"}
              aria-label={wrapped ? "Disable line wrap" : "Wrap long lines"}
              aria-pressed={wrapped}
              onClick={() => setWrapped((prev) => !prev)}
              className={`${CODE_BLOCK_WRAP_BUTTON_BASE_CLASS} ${
                wrapped ? CODE_BLOCK_WRAP_BUTTON_ACTIVE_CLASS : CODE_BLOCK_WRAP_BUTTON_IDLE_CLASS
              }`}
            >
              <WrapText className="size-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            title={copied ? "Copied" : "Copy code"}
            aria-label={copied ? "Copied" : "Copy code"}
            onClick={() => void handleCopy()}
            className={CODE_BLOCK_COPY_BUTTON_CLASS}
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-[var(--code-ink-string,oklch(0.45_0.1_145))]" />
                <span className="hidden sm:inline">Copied</span>
              </>
            ) : (
              <Copy className="size-3.5" />
            )}
          </button>
        </div>
      </div>
      {showSource ? codeFallback : <MermaidDiagram source={source} fallbackCode={codeFallback} />}
    </div>
  );
}

/**
 * Drop-in `pre` override for `react-markdown` surfaces (Public Pages and User
 * Guide docs): upgrades `mermaid` fences to the shared interactive diagram card
 * and `data-math-formula="block"` blocks to rendered KaTeX while passing every
 * other `<pre>` through unchanged.
 */
export function MermaidMarkdownPre({
  children,
  ...props
}: ComponentPropsWithoutRef<"pre"> & { "data-math-formula"?: string; "data-math-raw"?: string }) {
  if (props["data-math-formula"] === "block") {
    const tex = extractReactText(children);
    if (tex.trim()) {
      return <MathFormula tex={tex} displayMode raw={props["data-math-raw"]} />;
    }
  }
  const mermaid = extractMermaidChild(children);
  if (!mermaid) {
    return <pre {...props}>{children}</pre>;
  }
  return <MermaidStandaloneCard language={mermaid.language} source={mermaid.source} />;
}
