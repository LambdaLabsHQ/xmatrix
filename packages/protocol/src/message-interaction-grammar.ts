import grammar from "./message-interaction-grammar.json" with { type: "json" };
import {
  MENTION_BASE_OPEN_CHAR_SOURCE,
  MENTION_BASE_CLOSE_CHAR_SOURCE,
  isMentionCloseBoundary,
  isMentionOpenBoundary,
} from "./mention-boundary.js";

/** A finite grammar vocabulary. Descriptors reference rules; they never supply
 * regular expressions or executable parsers. The JSON is also consumed by CLI. */
export type InteractionGrammarTerm =
  | { type: "literal"; values: readonly string[] }
  | { type: "argument"; name: string; format: keyof typeof ARGUMENT_FORMATS }
  | { type: "space" }
  | { type: "optional"; terms: readonly InteractionGrammarTerm[] };
export interface InteractionGrammarRule {
  id: string;
  operation: string;
  mode: "line" | "message" | "mention";
  terms: readonly InteractionGrammarTerm[];
  boundary?: "mention";
  retired?: boolean;
}

const ARGUMENT_FORMATS = grammar.argumentFormats;

export const MESSAGE_INTERACTION_LIMITS = Object.freeze(grammar.limits);
export const INTERACTION_LAUNCH_FIELDS = Object.freeze(grammar.launchFields);
export const INTERACTION_CONDITION_FIELDS_SOURCE =
  `${grammar.launchFields.filter((field: string) => field !== "parameters").join("|")}|param\\.[a-zA-Z][a-zA-Z0-9_.-]{0,63}|fast`;

function literal(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function compileTerms(terms: readonly InteractionGrammarTerm[], names: Set<string>, depth = 0): string {
  if (depth > MESSAGE_INTERACTION_LIMITS.depth || terms.length > MESSAGE_INTERACTION_LIMITS.terms) {
    throw new Error("Interaction grammar exceeds its limits");
  }
  return terms.map(term => {
    switch (term.type) {
      case "literal":
        if (!term.values.length || term.values.length > 16 || term.values.some(value => !value || value.length > 128)) {
          throw new Error("Invalid interaction literal");
        }
        return `(?:${term.values.map(literal).join("|")})`;
      case "space": return "\\s+";
      case "optional": return `(?:${compileTerms(term.terms, names, depth + 1)})?`;
      case "argument": {
        if (!/^[a-z][a-zA-Z]{0,31}$/u.test(term.name) || names.has(term.name) ||
            !Object.hasOwn(ARGUMENT_FORMATS, term.format)) throw new Error("Invalid interaction argument");
        names.add(term.name);
        return `(?<${term.name}>${ARGUMENT_FORMATS[term.format]})`;
      }
      default: throw new Error("Unknown interaction grammar term");
    }
  }).join("");
}

function compileLiteralPrecheck(terms: readonly InteractionGrammarTerm[]): (body: string) => boolean {
  const checks: Array<(body: string) => boolean> = [];
  for (const term of terms) {
    if (term.type !== "literal") continue;
    const values = term.values;
    if (values.every((v) => !/\p{L}/u.test(v))) {
      if (values.length === 1) {
        const only = values[0]!;
        checks.push((body) => body.includes(only));
      } else if (values.length === 2) {
        const [a, b] = [values[0]!, values[1]!];
        checks.push((body) => body.includes(a) || body.includes(b));
      } else {
        checks.push((body) => values.some((v) => body.includes(v)));
      }
    } else {
      const fastRe = new RegExp(values.map(literal).join("|"), "iu");
      checks.push((body) => fastRe.test(body));
    }
  }
  if (checks.length === 0) return () => true;
  if (checks.length === 1) return checks[0]!;
  return (body) => {
    for (let i = 0; i < checks.length; i += 1) {
      if (!checks[i]!(body)) return false;
    }
    return true;
  };
}

// This cast is confined to the checked-in, validated grammar artifact. Public
// target catalogs cannot introduce new grammar or change this table.
const RULES = grammar.rules as InteractionGrammarRule[];
const COMPILED = new Map(RULES.map((rule) => {
  const source = compileTerms(rule.terms, new Set());
  const pattern = rule.mode === "mention"
    ? new RegExp(`(?<invocation>${source})`, "giu")
    : new RegExp(`^\\s*(?<invocation>${source})\\s*$`, "iu");
  const precheck = compileLiteralPrecheck(rule.terms);
  return [rule.id, { rule, source, pattern, precheck }] as const;
}));

export function interactionGrammarRule(id: string): InteractionGrammarRule | undefined {
  const rule = COMPILED.get(id)?.rule;
  return rule ? structuredClone(rule) : undefined;
}

export function isRetiredInteractionRule(id: string): boolean {
  return COMPILED.get(id)?.rule.retired === true;
}

export interface InteractionGrammarMatch {
  start: number;
  end: number;
  arguments: Record<string, string>;
}

/** Offsets always refer to the original UTF-16 body. Markdown eligibility is
 * applied by the caller using the shared operational-context parser. */
export function matchInteractionGrammar(id: string, body: string): InteractionGrammarMatch[] {
  if (!body || body.length > MESSAGE_INTERACTION_LIMITS.bodyLength) return [];
  const compiled = COMPILED.get(id);
  if (!compiled || !compiled.precheck(body)) return [];
  const { rule, pattern } = compiled;
  const matches: InteractionGrammarMatch[] = [];
  for (const match of rule.mode === "mention" ? body.matchAll(pattern) : [pattern.exec(body)]) {
    if (!match?.groups) continue;
    const { invocation, ...args } = match.groups;
    const start = match.index! + match[0].indexOf(invocation!);
    const end = start + invocation!.length;
    if (rule.mode === "mention") {
      if (!isMentionOpenBoundary(body, start) || !isMentionCloseBoundary(body, end)) continue;
    }
    matches.push({ start, end,
      arguments: Object.fromEntries(Object.entries(args).filter((entry): entry is [string, string] => entry[1] !== undefined)) });
  }
  return matches;
}

/** Compatibility scanner for existing mention consumers. Capture 1 remains
 * the @-less target; its syntax is compiled from the protocol table. */
export function interactionMentionScanner(id: string): RegExp {
  const rule = COMPILED.get(id)?.rule;
  if (!rule || rule.mode !== "mention") throw new Error("Not a mention grammar");
  const source = compileTerms(rule.terms.slice(1), new Set());
  return new RegExp(`(?:^|[${MENTION_BASE_OPEN_CHAR_SOURCE}*_])[@＠](${source})(?=[${MENTION_BASE_CLOSE_CHAR_SOURCE}*_]|$)`, "giu");
}
