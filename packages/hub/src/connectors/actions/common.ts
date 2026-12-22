import type { ConnectorAction, ConnectorActionContext, ConnectorActionResult, ConnectorActionStatement } from "../provider";

/* Shared validation and declarative builders for action statements. */

export const MAX_ACTION_TEXT = 4_000;

export function requireText(statement: ConnectorActionStatement): string | undefined {
  const value = statement.text.trim();
  return value && value.length <= MAX_ACTION_TEXT ? value : undefined;
}

/** The first line as a title and the rest as a body. */
export function titleAndBody(value: string): { title: string; body: string } {
  const [title = "", ...rest] = value.split(/\r?\n/u);
  return { title: title.trim().slice(0, 250), body: rest.join("\n").trim() };
}

/** Jira and Linear normalize a validated issue key before posting a comment. */
export function parseIssueComment(statement: ConnectorActionStatement, issue: RegExp, example: string) {
  if (!issue.test(statement.target)) return `name an issue: ${example}`;
  const text = requireText(statement);
  return text ? { issue: statement.target.toUpperCase(), text } : "write the comment after the issue";
}

/** Fence retrieved content so it cannot inject receipt formatting. */
export function quoteRetrievedText(value: string, maxCharacters = Infinity): string {
  if (value.length > maxCharacters) {
    value = value.slice(0, maxCharacters) + `\n[Output truncated at ${maxCharacters} characters; some retrieved content is omitted.]`;
  }
  const longest = (character: "`" | "~") => Math.max(0, ...Array.from(value.matchAll(
    character === "`" ? /`+/gu : /~+/gu), match => match[0].length));
  const backticks = longest("`");
  const tildes = longest("~");
  const fence = (backticks <= tildes ? "`" : "~").repeat(Math.max(3, Math.min(backticks, tildes) + 1));
  return `${fence}\n${value}\n${fence}`;
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function asRecordList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(asRecord) : [];
}

export function nonEmptyStr(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function finiteNum(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function parseKeyValues(raw: string): Map<string, string> | string {
  const tokens = raw.trim() ? raw.trim().split(/\s+/u) : [];
  const options = new Map<string, string>();
  for (const token of tokens) {
    const eq = token.indexOf("=");
    if (eq <= 0 || eq === token.length - 1) return `invalid option "${token}"; expected key=value`;
    const key = token.slice(0, eq).toLowerCase();
    if (options.has(key)) return `duplicate option "${key}"`;
    options.set(key, token.slice(eq + 1));
  }
  return options;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

export function makeAction(
  effect: "read" | "write",
  requires: readonly string[],
  parse: ConnectorAction["parse"],
  execute: (context: ConnectorActionContext, input: Record<string, string>) => Promise<ConnectorActionResult>,
  extra?: Pick<ConnectorAction, "prepare" | "callerOnly">,
): ConnectorAction {
  return { effect, requires, parse, execute, ...extra };
}
