"use client";

import { useEffect, useMemo, useState, type ComponentPropsWithoutRef } from "react";
import {
  MATH_BLOCK_CLASS,
  MATH_INLINE_CLASS,
  MATH_RAW_FALLBACK_CLASS,
  getCachedMathHtml,
  normalizeMathSource,
  renderMathHtml,
} from "./math-renderer";

interface MathFormulaState {
  readonly key: string;
  readonly html: string | null;
  readonly failed: boolean;
}

/**
 * Renders inline (`$...$`) or display (`$$...$$`) LaTeX math via lazy-loaded
 * KaTeX with synchronous cache reuse and clean raw-source fallback on error or
 * before hydration.
 */
export function MathFormula({
  tex,
  displayMode,
  raw,
  className,
}: {
  readonly tex: string;
  readonly displayMode: boolean;
  readonly raw?: string;
  readonly className?: string;
}) {
  const normalized = normalizeMathSource(tex);
  const fallback = raw ?? (displayMode ? `$$${tex}$$` : `$${tex}$`);
  const renderKey = `${displayMode ? "D" : "I"}:${normalized}`;
  const cachedHtml = useMemo(() => getCachedMathHtml(normalized, displayMode), [normalized, displayMode]);
  const [rendered, setRendered] = useState<MathFormulaState>({
    key: "",
    html: null,
    failed: false,
  });

  useEffect(() => {
    if (!normalized || cachedHtml !== null) return;
    let cancelled = false;
    void renderMathHtml(normalized, displayMode).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setRendered({ key: renderKey, html: result.html, failed: false });
      } else {
        setRendered({ key: renderKey, html: null, failed: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cachedHtml, displayMode, normalized, renderKey]);

  const activeHtml = cachedHtml ?? (rendered.key === renderKey ? rendered.html : null);
  const isError = cachedHtml === null && rendered.key === renderKey && rendered.failed;
  const baseClass = displayMode ? MATH_BLOCK_CLASS : MATH_INLINE_CLASS;
  const combinedClass = className ? `${baseClass} ${className}` : baseClass;
  const formulaAttr = displayMode ? "block" : "inline";

  if (activeHtml) {
    if (displayMode) {
      return (
        <div
          className={combinedClass}
          data-math-formula={formulaAttr}
          data-math-state="ready"
          dangerouslySetInnerHTML={{ __html: activeHtml }}
        />
      );
    }
    return (
      <span
        className={combinedClass}
        data-math-formula={formulaAttr}
        data-math-state="ready"
        dangerouslySetInnerHTML={{ __html: activeHtml }}
      />
    );
  }

  if (displayMode) {
    return (
      <div
        className={`${combinedClass} ${MATH_RAW_FALLBACK_CLASS}`}
        data-math-formula={formulaAttr}
        data-math-state={isError ? "error" : "loading"}
      >
        {fallback}
      </div>
    );
  }

  return (
    <span
      className={`${combinedClass} ${MATH_RAW_FALLBACK_CLASS}`}
      data-math-formula={formulaAttr}
      data-math-state={isError ? "error" : "loading"}
    >
      {fallback}
    </span>
  );
}

type MathElementProps<T extends "pre" | "code"> = ComponentPropsWithoutRef<T> & {
  "data-math-formula"?: string;
  "data-math-raw"?: string;
};

/**
 * `code` override for `react-markdown` surfaces (Public Pages and User Guide):
 * renders inline math emitted by `remarkMath` via `<MathFormula>` while passing
 * ordinary code spans through unchanged.
 */
export function MathMarkdownCode({
  children,
  "data-math-formula": mathKind,
  "data-math-raw": raw,
  ...props
}: MathElementProps<"code">) {
  if (mathKind === "inline") {
    const tex = typeof children === "string" ? children : Array.isArray(children) ? children.join("") : "";
    if (tex.trim()) {
      return <MathFormula tex={tex} displayMode={false} raw={raw} />;
    }
  }
  return <code {...props}>{children}</code>;
}
