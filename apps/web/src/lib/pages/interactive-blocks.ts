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

const MAX_COMPARE_ROWS = 100;
const MAX_COMPARE_COLS = 12;
const MAX_CHECKLIST_ITEMS = 50;
const MAX_CALC_INPUTS = 12;
const MAX_CALC_OUTPUTS = 8;
const MAX_FAQ_ITEMS = 30;
const MAX_POLL_OPTIONS = 8;
const MAX_EXPR_TOKENS = 128;

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/u, "").replace(/\|$/u, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isSeparatorRow(cells: readonly string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/u.test(cell.trim()));
}

/** Parses a `xmatrix-compare` fenced block containing an optional `title:` and a GFM pipe table. */
export function parseCompareBlock(raw: string): CompareBlockData | null {
  const lines = raw.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  let title: string | null = null;
  const tableLines: string[] = [];
  for (const line of lines) {
    if (!tableLines.length && !title && /^title\s*:/iu.test(line)) {
      title = line.replace(/^title\s*:/iu, "").trim() || null;
      continue;
    }
    if (line.includes("|")) {
      tableLines.push(line);
    }
  }
  if (tableLines.length < 2) return null;
  const headers = splitTableRow(tableLines[0]!).slice(0, MAX_COMPARE_COLS);
  if (headers.length < 2 || headers.every((h) => !h)) return null;
  const second = splitTableRow(tableLines[1]!);
  const startIdx = isSeparatorRow(second) ? 2 : 1;
  const rows: string[][] = [];
  for (let i = startIdx; i < tableLines.length && rows.length < MAX_COMPARE_ROWS; i += 1) {
    const cells = splitTableRow(tableLines[i]!).slice(0, headers.length);
    if (cells.length === 0 || isSeparatorRow(cells)) continue;
    while (cells.length < headers.length) cells.push("");
    rows.push(cells);
  }
  if (rows.length === 0) return null;
  return { title, headers, rows };
}

/** Parses a `xmatrix-checklist` fenced block with optional `title:` and `- [ ]` / `- [x]` items. */
export function parseChecklistBlock(raw: string): ChecklistBlockData | null {
  const lines = raw.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  let title: string | null = null;
  const items: ChecklistItemData[] = [];
  for (const line of lines) {
    if (!items.length && !title && /^title\s*:/iu.test(line)) {
      title = line.replace(/^title\s*:/iu, "").trim() || null;
      continue;
    }
    const match = /^(?:[-*]|\d+\.)\s+\[([ xX])\]\s+(.+)$/u.exec(line);
    if (match && items.length < MAX_CHECKLIST_ITEMS) {
      items.push({ checked: match[1]!.toLowerCase() === "x", text: match[2]!.trim() });
    }
  }
  if (items.length === 0) return null;
  return { title, items };
}

type CalcToken =
  | { kind: "num"; value: number }
  | { kind: "ident"; name: string }
  | { kind: "op"; op: "+" | "-" | "*" | "/" }
  | { kind: "lparen" }
  | { kind: "rparen" };

function tokenizeFormula(expr: string): CalcToken[] | null {
  const tokens: CalcToken[] = [];
  let i = 0;
  while (i < expr.length) {
    if (tokens.length >= MAX_EXPR_TOKENS) return null;
    const ch = expr[i]!;
    if (/\s/u.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      tokens.push({ kind: "op", op: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen" });
      i += 1;
      continue;
    }
    if (/[0-9.]/u.test(ch)) {
      let end = i;
      while (end < expr.length && /[0-9.]/u.test(expr[end]!)) end += 1;
      const num = Number(expr.slice(i, end));
      if (!Number.isFinite(num)) return null;
      tokens.push({ kind: "num", value: num });
      i = end;
      continue;
    }
    if (/[a-zA-Z_]/u.test(ch)) {
      let end = i;
      while (end < expr.length && /[a-zA-Z0-9_]/u.test(expr[end]!)) end += 1;
      tokens.push({ kind: "ident", name: expr.slice(i, end) });
      i = end;
      continue;
    }
    return null;
  }
  return tokens.length > 0 ? tokens : null;
}

/**
 * Evaluates a safe arithmetic expression (`+`, `-`, `*`, `/`, parentheses, numbers, named variables)
 * without `eval` or `Function`. Returns `null` on syntax error, unknown identifier, or non-finite result.
 */
export function evaluateCalcFormula(expr: string, vars: Readonly<Record<string, number>>): number | null {
  const tokens = tokenizeFormula(expr);
  if (!tokens) return null;
  let pos = 0;

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok?.kind !== "op" || (tok.op !== "+" && tok.op !== "-")) break;
      pos += 1;
      const right = parseTerm();
      if (right === null) return null;
      left = tok.op === "+" ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseUnary();
    if (left === null) return null;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok?.kind !== "op" || (tok.op !== "*" && tok.op !== "/")) break;
      pos += 1;
      const right = parseUnary();
      if (right === null) return null;
      if (tok.op === "/") {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parseUnary = (): number | null => {
    const tok = tokens[pos];
    if (tok?.kind === "op" && (tok.op === "+" || tok.op === "-")) {
      pos += 1;
      const inner = parseUnary();
      if (inner === null) return null;
      return tok.op === "-" ? -inner : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    const tok = tokens[pos];
    if (!tok) return null;
    if (tok.kind === "num") {
      pos += 1;
      return tok.value;
    }
    if (tok.kind === "ident") {
      pos += 1;
      if (!Object.hasOwn(vars, tok.name)) return null;
      const value = vars[tok.name];
      return typeof value === "number" && Number.isFinite(value) ? value : null;
    }
    if (tok.kind === "lparen") {
      pos += 1;
      const inner = parseExpr();
      if (inner === null || tokens[pos]?.kind !== "rparen") return null;
      pos += 1;
      return inner;
    }
    return null;
  };

  const result = parseExpr();
  return result !== null && pos === tokens.length && Number.isFinite(result) ? result : null;
}

/**
 * Parses a `xmatrix-calc` block:
 *   title: Optional title
 *   input agents: Active Agents = 4 (1..20, step 1)
 *   output monthly: Monthly spend = agents * 50 ($/mo)
 */
export function parseCalcBlock(raw: string): CalcBlockData | null {
  const lines = raw.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  let title: string | null = null;
  const inputs: CalcInputDef[] = [];
  const outputs: CalcOutputDef[] = [];

  for (const line of lines) {
    if (!title && !inputs.length && !outputs.length && /^title\s*:/iu.test(line)) {
      title = line.replace(/^title\s*:/iu, "").trim() || null;
      continue;
    }
    const inMatch = /^input\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([^=]+)=\s*(-?\d+(?:\.\d+)?)\s*(?:\(\s*(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)(?:\s*,\s*step\s+(\d+(?:\.\d+)?))?\s*\))?$/iu.exec(line);
    if (inMatch && inputs.length < MAX_CALC_INPUTS) {
      const name = inMatch[1]!;
      const label = inMatch[2]!.trim();
      const defaultValue = Number(inMatch[3]);
      const min = inMatch[4] !== undefined ? Number(inMatch[4]) : Math.min(0, defaultValue);
      const max = inMatch[5] !== undefined ? Number(inMatch[5]) : Math.max(100, defaultValue * 4);
      const step = inMatch[6] !== undefined ? Number(inMatch[6]) : (Number.isInteger(defaultValue) ? 1 : 0.1);
      if (label && Number.isFinite(defaultValue) && Number.isFinite(min) && Number.isFinite(max) && max > min && step > 0) {
        inputs.push({ name, label, defaultValue: Math.min(max, Math.max(min, defaultValue)), min, max, step });
      }
      continue;
    }
    const outMatch = /^output\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([^=]+)=\s*(.+?)(?:\s+\(([^()]{1,24})\))?$/iu.exec(line);
    if (outMatch && outputs.length < MAX_CALC_OUTPUTS) {
      const name = outMatch[1]!;
      const label = outMatch[2]!.trim();
      const expr = outMatch[3]!.trim();
      const unit = outMatch[4]?.trim() || null;
      if (label && expr) {
        outputs.push({ name, label, expr, unit });
      }
    }
  }
  if (inputs.length === 0 || outputs.length === 0) return null;
  const defaults = Object.fromEntries(inputs.map((item) => [item.name, item.defaultValue]));
  const validOutputs = outputs.filter((out) => evaluateCalcFormula(out.expr, defaults) !== null);
  if (validOutputs.length === 0) return null;
  return { title, inputs, outputs: validOutputs };
}

/** Parses a `xmatrix-faq` block with `Q:` / `A:` pairs. */
export function parseFaqBlock(raw: string): FaqBlockData | null {
  const lines = raw.split(/\r?\n/u);
  let title: string | null = null;
  const items: FaqItemData[] = [];
  let currentQ: string | null = null;
  let currentA: string[] = [];

  const flush = () => {
    const q = currentQ?.trim();
    const a = currentA.join("\n").trim();
    if (q && a && items.length < MAX_FAQ_ITEMS) {
      items.push({ question: q, answer: a });
    }
    currentQ = null;
    currentA = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!title && !currentQ && items.length === 0 && /^title\s*:/iu.test(trimmed)) {
      title = trimmed.replace(/^title\s*:/iu, "").trim() || null;
      continue;
    }
    if (/^Q\s*[:：]/iu.test(trimmed)) {
      flush();
      currentQ = trimmed.replace(/^Q\s*[:：]/iu, "").trim();
      continue;
    }
    if (/^A\s*[:：]/iu.test(trimmed)) {
      currentA.push(trimmed.replace(/^A\s*[:：]/iu, "").trim());
      continue;
    }
    if (currentQ && currentA.length > 0 && trimmed) {
      currentA.push(trimmed);
    }
  }
  flush();
  return items.length > 0 ? { title, items } : null;
}

/** Extracts all `xmatrix-faq` Q&A items across a Markdown body for `FAQPage` JSON-LD. */
export function extractPublicPageFaqs(body: string): readonly FaqItemData[] {
  const fenceRe = /```xmatrix-faq[^\n]*\n([\s\S]*?)```/giu;
  const all: FaqItemData[] = [];
  for (const match of body.matchAll(fenceRe)) {
    const parsed = parseFaqBlock(match[1] ?? "");
    if (!parsed) continue;
    for (const item of parsed.items) {
      if (all.length >= MAX_FAQ_ITEMS) return all;
      all.push(item);
    }
  }
  return all;
}

function stablePollId(question: string): string {
  let hash = 2166136261;
  for (let i = 0; i < question.length; i += 1) {
    hash ^= question.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `poll-${(hash >>> 0).toString(36)}`;
}

/** Parses a `xmatrix-poll` block with optional `id:`, `question:`, and `- option` bullets. */
export function parsePollBlock(raw: string): PollBlockData | null {
  const lines = raw.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  let id = "";
  let question = "";
  const options: string[] = [];
  for (const line of lines) {
    if (!id && /^id\s*:/iu.test(line)) {
      id = line.replace(/^id\s*:/iu, "").trim().toLowerCase().replace(/[^a-z0-9_-]/gu, "").slice(0, 48);
      continue;
    }
    if (!question && /^question\s*:/iu.test(line)) {
      question = line.replace(/^question\s*:/iu, "").trim();
      continue;
    }
    const optMatch = /^(?:[-*]|\d+\.)\s+(.+)$/u.exec(line);
    if (optMatch && options.length < MAX_POLL_OPTIONS) {
      const opt = optMatch[1]!.trim().slice(0, 120);
      if (opt) options.push(opt);
    }
  }
  if (!question || options.length < 2) return null;
  return { id: id || stablePollId(question), question, options };
}
