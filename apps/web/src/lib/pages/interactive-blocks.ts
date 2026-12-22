import {
  evaluateCalcFormula as mbtEvaluateCalcFormula,
  extractPublicPageFaqs as mbtExtractPublicPageFaqs,
  parseCalcBlock as mbtParseCalcBlock,
  parseChecklistBlock as mbtParseChecklistBlock,
  parseCompareBlock as mbtParseCompareBlock,
  parseFaqBlock as mbtParseFaqBlock,
  parsePollBlock as mbtParsePollBlock,
} from "#mbt/lib_core";

/**
 * Pure parsers and safe arithmetic evaluator for interactive SEO blocks inside public Pages and Flows:
 * - `xmatrix-compare`: filterable & sortable comparison table (SSR renders full semantic `<table>`)
 * - `xmatrix-checklist`: interactive progress-tracked checklist (SSR renders full semantic list)
 * - `xmatrix-calc`: declarative slider/number calculator with a zero-`eval` recursive-descent parser
 * - `xmatrix-faq`: collapsible FAQ accordion that also feeds `FAQPage` JSON-LD
 * - `xmatrix-poll`: reader poll backed by server-persisted engagement counts
 */

export interface CompareBlockData {
  readonly title: string | null;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface ChecklistItemData {
  readonly text: string;
  readonly checked: boolean;
}

export interface ChecklistBlockData {
  readonly title: string | null;
  readonly items: readonly ChecklistItemData[];
}

export interface CalcInputDef {
  readonly name: string;
  readonly label: string;
  readonly defaultValue: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface CalcOutputDef {
  readonly name: string;
  readonly label: string;
  readonly expr: string;
  readonly unit: string | null;
}

export interface CalcBlockData {
  readonly title: string | null;
  readonly inputs: readonly CalcInputDef[];
  readonly outputs: readonly CalcOutputDef[];
}

export interface FaqItemData {
  readonly question: string;
  readonly answer: string;
}

export interface FaqBlockData {
  readonly title: string | null;
  readonly items: readonly FaqItemData[];
}

export interface PollBlockData {
  readonly id: string;
  readonly question: string;
  readonly options: readonly string[];
}

/** Parses a `xmatrix-compare` fenced block containing an optional `title:` and a GFM pipe table. */
export function parseCompareBlock(raw: string): CompareBlockData | null {
  const parsed = mbtParseCompareBlock(raw);
  if (!parsed) return null;
  return {
    title: parsed.title ?? null,
    headers: [...parsed.headers],
    rows: parsed.rows.map((row) => [...row]),
  };
}

/** Parses a `xmatrix-checklist` fenced block with optional `title:` and `- [ ]` / `- [x]` items. */
export function parseChecklistBlock(raw: string): ChecklistBlockData | null {
  const parsed = mbtParseChecklistBlock(raw);
  if (!parsed) return null;
  return {
    title: parsed.title ?? null,
    items: parsed.items.map((item) => ({ text: item.text, checked: item.checked })),
  };
}

/**
 * Evaluates a safe arithmetic expression (`+`, `-`, `*`, `/`, parentheses, numbers, named variables)
 * without `eval` or `Function`. Returns `null` on syntax error, unknown identifier, or non-finite result.
 */
export function evaluateCalcFormula(expr: string, vars: Readonly<Record<string, number>>): number | null {
  const entries: { name: string; value: number }[] = [];
  for (const key of Object.keys(vars)) {
    const val = vars[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      entries.push({ name: key, value: val });
    }
  }
  const result = mbtEvaluateCalcFormula(expr, entries);
  return result.ok ? result.value : null;
}

/**
 * Parses a `xmatrix-calc` block:
 *   title: Optional title
 *   input agents: Active Agents = 4 (1..20, step 1)
 *   output monthly: Monthly spend = agents * 50 ($/mo)
 */
export function parseCalcBlock(raw: string): CalcBlockData | null {
  const parsed = mbtParseCalcBlock(raw);
  if (!parsed) return null;
  return {
    title: parsed.title ?? null,
    inputs: parsed.inputs.map((inp) => ({
      name: inp.name,
      label: inp.label,
      defaultValue: inp.defaultValue,
      min: inp.min,
      max: inp.max,
      step: inp.step,
    })),
    outputs: parsed.outputs.map((out) => ({
      name: out.name,
      label: out.label,
      expr: out.expr,
      unit: out.unit ?? null,
    })),
  };
}

/** Parses a `xmatrix-faq` block with `Q:` / `A:` pairs. */
export function parseFaqBlock(raw: string): FaqBlockData | null {
  const parsed = mbtParseFaqBlock(raw);
  if (!parsed) return null;
  return {
    title: parsed.title ?? null,
    items: parsed.items.map((item) => ({ question: item.question, answer: item.answer })),
  };
}

/** Extracts all `xmatrix-faq` Q&A items across a Markdown body for `FAQPage` JSON-LD. */
/** @testonly */
export function extractPublicPageFaqs(body: string): readonly FaqItemData[] {
  return mbtExtractPublicPageFaqs(body).map((item) => ({ question: item.question, answer: item.answer }));
}

/** Parses a `xmatrix-poll` block with optional `id:`, `question:`, and `- option` bullets. */
export function parsePollBlock(raw: string): PollBlockData | null {
  const parsed = mbtParsePollBlock(raw);
  if (!parsed) return null;
  return {
    id: parsed.id,
    question: parsed.question,
    options: [...parsed.options],
  };
}
