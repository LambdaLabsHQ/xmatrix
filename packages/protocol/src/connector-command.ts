import { isOperationalMentionStart, nonOperationalMentionRanges } from "./operational-mention-context.js";
import { matchInteractionGrammar } from "./message-interaction-grammar.js";
import { CONNECTOR_MANIFESTS_BY_ID, type AppConnectorProviderManifest } from "./app-connector-manifests.js";

export interface ParsedConnectorActionCommand {
  actionId: string;
  statement: { target: string; text: string };
}

/** Provider names are values, never interpolated into a regular expression.
 * The syntax belongs to the protocol; action validation belongs to the provider. */
export function parseConnectorActionCommand(providerId: string, body: string): ParsedConnectorActionCommand | undefined {
  const written = parseConnectorStatement(body, providerId);
  if (!written) return undefined;
  return { actionId: written.invocation.action, statement: written.statement };
}

/** What a connector accepts as a command: its admin `policy`, subscriptions
 * when it delivers events, then every action its manifest declares. */
export function connectorOperationIds(manifest: AppConnectorProviderManifest | undefined): string[] {
  return [...new Set(["policy", ...(manifest?.events ? ["subscribe", "unsubscribe"] : []),
    ...(manifest?.actions.map(action => action.id) ?? [])])];
}

/** The command a message is, as the spans of its body that write it: the
 * whole first-line statement, the `@provider:action[:target]` command inside
 * it, and where its target sits. Offsets are into the body. */
export interface ConnectorInvocation {
  start: number; end: number; text: string;
  /** End of `@provider:action[:target]`; the arguments written after it follow. */
  commandEnd: number;
  target?: { start: number; end: number };
  provider: string; action: string;
}

const connectorInvocationCache = new Map<string, ConnectorInvocation | null>();
const CONNECTOR_INVOCATION_CACHE_MAX = 512;

function cloneConnectorInvocation(inv: ConnectorInvocation): ConnectorInvocation {
  return inv.target ? { ...inv, target: { ...inv.target } } : { ...inv };
}

/** A message is a connector command when its first line is one for a
 * connector the protocol knows: the same reading the Hub runs it by. */
export function parseConnectorInvocation(body: string): ConnectorInvocation | undefined {
  if (!body) return undefined;
  const cached = connectorInvocationCache.get(body);
  if (cached !== undefined) {
    return cached === null ? undefined : cloneConnectorInvocation(cached);
  }
  const written = parseConnectorStatement(body);
  let resolved: ConnectorInvocation | null = null;
  if (written) {
    const { invocation } = written;
    const manifest = CONNECTOR_MANIFESTS_BY_ID.get(invocation.provider);
    if (manifest && connectorOperationIds(manifest).includes(invocation.action)) {
      resolved = invocation;
    }
  }
  if (body.length <= 2048) {
    if (connectorInvocationCache.size >= CONNECTOR_INVOCATION_CACHE_MAX) {
      const oldest = connectorInvocationCache.keys().next().value;
      if (oldest !== undefined) connectorInvocationCache.delete(oldest);
    }
    connectorInvocationCache.set(body, resolved ? cloneConnectorInvocation(resolved) : null);
  }
  return resolved ?? undefined;
}

/**
 * A connector command still being written on the message's first line
 * (`@github:`, `@github:create_iss`): the provider is one the protocol knows,
 * nothing follows the action word yet, and that word names no operation of
 * the connector but begins one. Such a line must never land on a pause.
 */
export function hasIncompleteConnectorCommand(body: string): boolean {
  if (incompleteConnectorHead(body) !== undefined) return true;
  // `@github:create_issue:` names a target it has not written yet.
  const written = parseConnectorInvocation(body);
  return written !== undefined && written.target === undefined
    && body.slice(written.start, written.commandEnd).trimEnd().endsWith(":");
}

/** A statement's first line: where it starts past leading whitespace and zero-width characters. */
function firstStatementLine(body: string): { lineStart: number; newline: number; line: string } | undefined {
  const lineStart = body.search(/[^\s\u200B-\u200D\uFEFF]/u);
  if (lineStart < 0) return undefined;
  const firstCode = body.charCodeAt(lineStart);
  if (firstCode !== 0x40 && firstCode !== 0xff20) return undefined;
  const newline = body.indexOf("\n", lineStart);
  return { lineStart, newline, line: body.slice(lineStart, newline < 0 ? undefined : newline).trimEnd() };
}

/** Where the half-written connector command of `hasIncompleteConnectorCommand` stands in the body. */
export function incompleteConnectorHead(body: string): { start: number; end: number } | undefined {
  const first = firstStatementLine(body);
  if (!first) return undefined;
  const { lineStart, line } = first;
  const match = /^[@＠][\u200B-\u200D\uFEFF]*([A-Za-z0-9_-]+):([A-Za-z0-9_.-]*)$/u.exec(line);
  if (!match) return undefined;
  const provider = match[1]!.toLowerCase();
  const manifest = CONNECTOR_MANIFESTS_BY_ID.get(provider);
  if (!manifest) return undefined;
  const word = match[2]!.toLowerCase();
  const operations = connectorOperationIds(manifest);
  if (operations.includes(word)) return undefined;
  return operations.some(operation => operation.startsWith(word))
    ? { start: lineStart, end: lineStart + line.length }
    : undefined;
}

/** The one reading of a connector statement: its first line, where zero-width
 * characters before or right after the `@` (an escape Agents write so the text
 * does not summon) are invisible, and its offsets are into the body as written. */
function parseConnectorStatement(body: string, providerId?: string): { invocation: ConnectorInvocation; statement: ParsedConnectorActionCommand["statement"] } | undefined {
  const first = firstStatementLine(body);
  if (!first) return undefined;
  const { lineStart, newline, line } = first;
  const escape = /^[@＠]([\u200B-\u200D\uFEFF]*)/u.exec(line)?.[1]?.length ?? 0;
  const match = matchInteractionGrammar("connector.action.v1", line.slice(0, 1) + line.slice(1 + escape))[0];
  if (!match || (providerId !== undefined && match.arguments.provider!.toLowerCase() !== providerId.toLowerCase())) return undefined;
  const start = lineStart + match.start;
  // Parsing the whole body as Markdown is the expensive check; it runs only
  // once the first line reads as a command. Only the first statement line (and
  // any leading whitespace before it) can put the opening `@` inside a literal
  // context; multiline JSON/GraphQL/Markdown payloads on later lines cannot
  // quote line 1 and must not fail-close a valid command.
  const firstLineScope = newline < 0 ? body : body.slice(0, newline);
  const prevBreak = Math.max(
    firstLineScope.lastIndexOf("\n", start - 1),
    firstLineScope.lastIndexOf("\r", start - 1),
  );
  const lineIndent = firstLineScope.slice(prevBreak + 1, start);
  const restOfFirstLine = firstLineScope.slice(start + 1);
  // Fast path: when `@` sits at column 0..3 of the first non-whitespace line
  // (plain ASCII spaces only, no tab or 4-space indented code block) and line 1
  // has no autolink/entity trigger that could produce an unpositioned literal
  // or fail-close the line, `start` is provably operational without invoking
  // the full micromark/mdast parser on every folded connector-call row.
  const provablyOperationalStart =
    match.start === 0
    && escape === 0
    && lineIndent.length < 4
    && !/[^ ]/u.test(lineIndent)
    && !/(?:https?:\/\/|www\.|@|&#?[A-Za-z0-9]+;)/iu.test(restOfFirstLine);
  if (!provablyOperationalStart && !isOperationalMentionStart(start, nonOperationalMentionRanges(firstLineScope))) return undefined;
  const { provider, action, target, text: argumentsText } = match.arguments;
  // Past the `@`, a match offset reads `escape` characters later in the body.
  const at = (offset: number) => lineStart + (offset > match.start ? offset + escape : offset);
  const end = at(match.end);
  const commandEnd = at(match.end - (argumentsText?.length ?? 0));
  const command = body.slice(start, commandEnd).trimEnd();
  const rest = newline < 0 ? [] : body.slice(newline + 1).trimEnd().split(/\r?\n/u);
  return { invocation: { start, end, text: body.slice(start, end), commandEnd: start + command.length,
    ...(target ? { target: { start: start + command.length - target.length, end: start + command.length } } : {}),
    provider: provider!.toLowerCase(), action: action!.toLowerCase() },
  statement: { target: target ?? "", text: [argumentsText?.trim() ?? "", ...rest].join("\n").trim() } };
}
