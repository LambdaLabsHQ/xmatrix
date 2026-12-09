import { canonicalJsonStringify, sha256Hex } from "@xmatrix/protocol";
import { quoteRetrievedText } from "./actions/common";
import { buildApprovalPreview, hasSecretKeyName, isPlainObject, scrubConnectorSecrets } from "./approval-diff";
import { prepareGatewayValue, renderGatewayOutput } from "./gateway";
import { ProviderRequestError } from "./http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "./provider";
import { parseReplStatement } from "./repl-statement";

const MAX_GRAPHQL_LENGTH = 16_000;
const MAX_SELECTION_DEPTH = 12;
const MAX_TOTAL_FIELDS = 150;

export interface ClassifiedGraphqlOperation {
  readonly kind: "query" | "mutation";
  readonly name?: string;
  readonly rootFields: readonly string[];
  readonly maxDepth: number;
  readonly fieldCount: number;
}

type Token = { kind: "name" | "punct" | "literal"; value: string };

function fail(reason: string): never {
  throw new ProviderRequestError(400, `Invalid GraphQL document: ${reason}`);
}

function tokenizeGraphql(source: string): Token[] {
  if (!source.trim()) fail("empty GraphQL query");
  if (source.length > MAX_GRAPHQL_LENGTH) fail(`exceeds ${MAX_GRAPHQL_LENGTH} characters`);
  const tokens: Token[] = [];
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i]!;
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "," || ch === "\uFEFF") {
      i += 1;
    } else if (ch === "#") {
      while (i < n && source[i] !== "\n" && source[i] !== "\r") i += 1;
    } else if (source.startsWith("...", i)) {
      tokens.push({ kind: "punct", value: "..." });
      i += 3;
    } else if ("!$&():=@[]{|}".includes(ch)) {
      tokens.push({ kind: "punct", value: ch });
      i += 1;
    } else if (source.startsWith('"""', i)) {
      i += 3;
      let closed = false;
      while (i < n) {
        if (source[i] === "\\" && source.startsWith('"""', i + 1)) i += 4;
        else if (source.startsWith('"""', i)) { i += 3; closed = true; break; }
        else i += 1;
      }
      if (!closed) fail("unterminated block string");
      tokens.push({ kind: "literal", value: "" });
    } else if (ch === '"') {
      i += 1;
      let closed = false;
      while (i < n) {
        const c = source[i]!;
        if (c === "\n" || c === "\r") fail("unterminated string literal");
        if (c === "\\") i += 2;
        else if (c === '"') { i += 1; closed = true; break; }
        else i += 1;
      }
      if (!closed) fail("unterminated string literal");
      tokens.push({ kind: "literal", value: "" });
    } else if (ch === "-" || (ch >= "0" && ch <= "9")) {
      i += 1;
      while (i < n && /[0-9.eE+-]/u.test(source[i]!)) i += 1;
      tokens.push({ kind: "literal", value: "" });
    } else if ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "_") {
      const start = i;
      i += 1;
      while (i < n && /[0-9A-Za-z_]/u.test(source[i]!)) i += 1;
      tokens.push({ kind: "name", value: source.slice(start, i) });
    } else {
      fail(`unexpected character "${ch}"`);
    }
  }
  return tokens;
}

export function classifyGraphqlDocument(
  source: string,
  options?: { operationName?: string; forbiddenFields?: RegExp },
): ClassifiedGraphqlOperation {
  const tokens = tokenizeGraphql(source);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const matchPunct = (v: string) => (peek()?.kind === "punct" && peek()!.value === v ? (pos += 1, true) : false);
  const expectPunct = (v: string) => { if (!matchPunct(v)) fail(`expected "${v}"`); };
  const expectName = (): string => {
    const tok = next();
    if (tok?.kind !== "name") fail("expected identifier");
    return tok.value;
  };
  const skipBalanced = (open: string, close: string): void => {
    expectPunct(open);
    let depth = 1;
    while (pos < tokens.length && depth > 0) {
      const tok = next()!;
      if (tok.kind === "punct") depth += tok.value === open ? 1 : tok.value === close ? -1 : 0;
    }
    if (depth !== 0) fail(`unbalanced "${open}${close}"`);
  };
  const skipDirectives = () => {
    while (matchPunct("@")) {
      expectName();
      if (peek()?.kind === "punct" && peek()!.value === "(") skipBalanced("(", ")");
    }
  };

  interface SelectionInfo { rootFields: string[]; spreads: string[]; maxDepth: number; fieldCount: number }
  const parseSelectionSet = (depth: number): SelectionInfo => {
    if (depth > MAX_SELECTION_DEPTH) fail(`selection depth exceeds limit (${MAX_SELECTION_DEPTH})`);
    expectPunct("{");
    const rootFields: string[] = [];
    const spreads: string[] = [];
    let maxDepth = depth;
    let fieldCount = 0;
    while (pos < tokens.length && !(peek()?.kind === "punct" && peek()!.value === "}")) {
      if (matchPunct("...")) {
        if (peek()?.kind === "name" && peek()!.value !== "on") {
          spreads.push(expectName());
          skipDirectives();
        } else {
          if (peek()?.kind === "name" && peek()!.value === "on") { pos += 1; expectName(); }
          skipDirectives();
          const sub = parseSelectionSet(depth + 1);
          spreads.push(...sub.spreads);
          fieldCount += sub.fieldCount;
          if (sub.maxDepth > maxDepth) maxDepth = sub.maxDepth;
        }
        continue;
      }
      const first = expectName();
      const fieldName = matchPunct(":") ? expectName() : first;
      if (options?.forbiddenFields?.test(fieldName)) fail(`field "${fieldName}" is not permitted on this connection`);
      if (peek()?.kind === "punct" && peek()!.value === "(") {
        const argStart = pos + 1;
        skipBalanced("(", ")");
        for (let k = argStart; k + 1 < pos - 1; k += 1) {
          if (tokens[k]?.kind === "name" && tokens[k + 1]?.kind === "punct" && tokens[k + 1]!.value === ":" && options?.forbiddenFields?.test(tokens[k]!.value)) {
            fail(`argument "${tokens[k]!.value}" is not permitted on this connection`);
          }
        }
      }
      skipDirectives();
      fieldCount += 1;
      if (fieldCount > MAX_TOTAL_FIELDS) fail(`selected field count exceeds limit (${MAX_TOTAL_FIELDS})`);
      rootFields.push(fieldName);
      if (peek()?.kind === "punct" && peek()!.value === "{") {
        const sub = parseSelectionSet(depth + 1);
        spreads.push(...sub.spreads);
        fieldCount += sub.fieldCount;
        if (fieldCount > MAX_TOTAL_FIELDS) fail(`selected field count exceeds limit (${MAX_TOTAL_FIELDS})`);
        if (sub.maxDepth > maxDepth) maxDepth = sub.maxDepth;
      }
    }
    expectPunct("}");
    return { rootFields, spreads, maxDepth, fieldCount };
  };

  const operations: Array<{ kind: "query" | "mutation"; name?: string; selection: SelectionInfo }> = [];
  const fragments = new Map<string, SelectionInfo>();
  while (pos < tokens.length) {
    if (peek()?.kind === "punct" && peek()!.value === "{") {
      operations.push({ kind: "query", selection: parseSelectionSet(1) });
      continue;
    }
    const keyword = expectName();
    if (keyword === "subscription") fail("GraphQL subscriptions are not supported; use Channel @provider:subscribe commands");
    if (keyword === "query" || keyword === "mutation") {
      const name = peek()?.kind === "name" ? expectName() : undefined;
      if (peek()?.kind === "punct" && peek()!.value === "(") skipBalanced("(", ")");
      skipDirectives();
      operations.push({ kind: keyword, ...(name ? { name } : {}), selection: parseSelectionSet(1) });
    } else if (keyword === "fragment") {
      const fragName = expectName();
      if (fragName === "on" || expectName() !== "on") fail('invalid fragment header');
      expectName();
      skipDirectives();
      if (fragments.has(fragName)) fail(`duplicate fragment "${fragName}"`);
      fragments.set(fragName, parseSelectionSet(1));
    } else {
      fail(`unsupported top-level GraphQL definition "${keyword}"`);
    }
  }
  if (!operations.length) fail("document contains no executable query or mutation");
  let selected = operations[0]!;
  if (options?.operationName) {
    const found = operations.find(op => op.name === options.operationName);
    if (!found) fail(`operation "${options.operationName}" not found in document`);
    selected = found;
  } else if (operations.length > 1) {
    fail("document contains multiple operations; keep one operation or specify operationName=...");
  }

  const measureFragment = (name: string, stack: Set<string>): { depth: number; fields: number } => {
    if (stack.has(name)) fail(`cyclic fragment spread "${name}"`);
    const frag = fragments.get(name);
    if (!frag) fail(`unknown fragment "${name}"`);
    const nextStack = new Set(stack).add(name);
    let extraDepth = frag.maxDepth;
    let totalFields = frag.fieldCount;
    for (const child of frag.spreads) {
      const sub = measureFragment(child, nextStack);
      extraDepth = Math.max(extraDepth, frag.maxDepth + sub.depth);
      totalFields += sub.fields;
      if (totalFields > MAX_TOTAL_FIELDS) fail(`selected field count exceeds limit (${MAX_TOTAL_FIELDS})`);
    }
    if (extraDepth > MAX_SELECTION_DEPTH) fail(`selection depth exceeds limit (${MAX_SELECTION_DEPTH})`);
    return { depth: extraDepth, fields: totalFields };
  };

  let totalFields = selected.selection.fieldCount;
  let maxDepth = selected.selection.maxDepth;
  for (const spread of selected.selection.spreads) {
    const sub = measureFragment(spread, new Set());
    totalFields += sub.fields;
    maxDepth = Math.max(maxDepth, selected.selection.maxDepth + sub.depth - 1);
  }
  if (totalFields > MAX_TOTAL_FIELDS) fail(`selected field count exceeds limit (${MAX_TOTAL_FIELDS})`);
  if (maxDepth > MAX_SELECTION_DEPTH) fail(`selection depth exceeds limit (${MAX_SELECTION_DEPTH})`);
  if (!selected.selection.rootFields.length) fail("operation selects no root fields");
  return { kind: selected.kind, ...(selected.name ? { name: selected.name } : {}), rootFields: selected.selection.rootFields, maxDepth, fieldCount: totalFields };
}

export interface GraphqlProviderGatewaySpec {
  readonly providerId: string;
  readonly providerName: string;
  readonly requires: readonly string[];
  readonly forbiddenFields?: RegExp;
  readonly omitOutputKey?: (key: string, parent: Record<string, unknown>) => boolean;
  readonly schemaOverview: string;
  readonly recipes?: readonly string[];
  readonly executeGraphql: (
    credentials: Readonly<Record<string, string>>,
    query: string,
    variables: Record<string, unknown>,
    operationName?: string,
  ) => Promise<Record<string, unknown>>;
}

const INTROSPECTION_QUERY = `query IntrospectType($name: String!) {
  __type(name: $name) {
    kind name description
    enumValues { name description }
    inputFields { name type { kind name ofType { kind name ofType { kind name } } } }
    fields { name args { name type { kind name ofType { kind name } } } type { kind name ofType { kind name ofType { kind name } } } }
  }
}`;

function hasForbiddenKey(value: unknown, pattern: RegExp | undefined, depth = 0): string | undefined {
  if (!pattern || depth > 24 || !value || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    for (const item of value) { const hit = hasForbiddenKey(item, pattern, depth + 1); if (hit) return hit; }
    return undefined;
  }
  for (const [key, child] of Object.entries(value)) {
    if (pattern.test(key)) return key;
    const hit = hasForbiddenKey(child, pattern, depth + 1);
    if (hit) return hit;
  }
  return undefined;
}

export function createGraphqlGatewayActions(spec: GraphqlProviderGatewaySpec): Record<string, ConnectorAction> {
  function extractGraphql(statement: ConnectorActionStatement, expectedKind: "query" | "mutation", requireDigest: boolean, requireIntent: boolean) {
    const parsed = parseReplStatement(statement, { bodyMode: "graphql", requireDigest, requireIntent });
    const query = parsed.rawBodyText?.trim() ?? "";
    if (!query) throw new ProviderRequestError(400, `Write a GraphQL ${expectedKind} on the lines following @${spec.providerId}:graphql_${expectedKind === "query" ? "read" : requireDigest ? "write" : "plan"}`);
    const forbiddenVar = hasForbiddenKey(parsed.variables, spec.forbiddenFields);
    if (forbiddenVar) throw new ProviderRequestError(400, `Variable field "${forbiddenVar}" is not permitted on this connection`);
    const classified = classifyGraphqlDocument(query, { operationName: parsed.operationName, forbiddenFields: spec.forbiddenFields });
    if (classified.kind !== expectedKind) {
      throw new ProviderRequestError(400, expectedKind === "query"
        ? "Mutations cannot run through graphql_read; preview with graphql_plan and execute with graphql_write"
        : "Read queries run through graphql_read, not graphql_plan/graphql_write");
    }
    let snapshot: { query: string; variables: Record<string, unknown> } | undefined;
    if (parsed.snapshot !== undefined) {
      if (!isPlainObject(parsed.snapshot) || typeof parsed.snapshot.query !== "string" ||
          (parsed.snapshot.variables !== undefined && !isPlainObject(parsed.snapshot.variables))) {
        throw new ProviderRequestError(400, 'snapshot must be {"query":"query { ... }","variables":{...}}');
      }
      if (hasSecretKeyName(parsed.snapshot.variables)) throw new ProviderRequestError(400, "Credentials cannot be supplied in snapshot.variables");
      if (classifyGraphqlDocument(parsed.snapshot.query, { forbiddenFields: spec.forbiddenFields }).kind !== "query") {
        throw new ProviderRequestError(400, "snapshot must be a read-only GraphQL query");
      }
      snapshot = { query: parsed.snapshot.query.trim(), variables: (parsed.snapshot.variables as Record<string, unknown> | undefined) ?? {} };
    }
    return { parsed, query, variables: parsed.variables ?? {}, classified, ...(snapshot ? { snapshot } : {}) };
  }

  const parseFor = (kind: "query" | "mutation", requireDigest: boolean, requireIntent: boolean) =>
    (statement: ConnectorActionStatement): Record<string, string> | string => {
      try {
        extractGraphql(statement, kind, requireDigest, requireIntent);
        return { rawTarget: statement.target, rawText: statement.text };
      } catch (error) {
        return error instanceof Error ? error.message : "Invalid GraphQL statement";
      }
    };

  async function planMutation(context: ConnectorActionContext, input: Record<string, string>) {
    const extracted = extractGraphql({ target: input.rawTarget ?? "", text: input.rawText ?? "" }, "mutation", false, false);
    const before = extracted.snapshot
      ? scrubConnectorSecrets(await spec.executeGraphql(context.credentials, extracted.snapshot.query, extracted.snapshot.variables), spec.omitOutputKey)
      : null;
    const digest = await sha256Hex(canonicalJsonStringify({
      provider: spec.providerId,
      query: extracted.query,
      operationName: extracted.parsed.operationName ?? null,
      variables: extracted.variables,
      before,
    }));
    const mutationLabel = `GraphQL mutation (${extracted.classified.rootFields.join(", ")})`;
    const bodyPreview = Object.keys(extracted.variables).length ? { mutation: extracted.query, variables: extracted.variables } : { mutation: extracted.query };
    const preview = buildApprovalPreview({ intent: extracted.parsed.intent, method: "POST", path: mutationLabel, digest, before, body: bodyPreview });
    return { ...extracted, before, digest, mutationLabel, preview };
  }

  async function verifyPlannedMutation(context: ConnectorActionContext, input: Record<string, string>) {
    const planned = await planMutation(context, input);
    if (planned.parsed.digest !== planned.digest) throw new ProviderRequestError(400, "The GraphQL mutation or snapshot changed since graphql_plan; run graphql_plan again");
    return planned;
  }

  return {
    graphql_schema: {
      effect: "read",
      requires: [],
      parse(statement) {
        const typeName = (statement.target === "*" ? statement.text : statement.target).trim();
        return typeName.length <= 100 && (!typeName || /^[A-Za-z_][A-Za-z0-9_]*$/u.test(typeName))
          ? { typeName }
          : `use @${spec.providerId}:graphql_schema:* or @${spec.providerId}:graphql_schema:<TypeName>`;
      },
      async execute({ credentials }, input) {
        const typeName = input.typeName ?? "";
        if (typeName && spec.requires.some(req => req.split("|").some(field => Boolean(credentials[field])))) {
          const data = await spec.executeGraphql(credentials, INTROSPECTION_QUERY, { name: typeName }, "IntrospectType");
          if (!data.__type) throw new ProviderRequestError(404, `${spec.providerName} GraphQL schema has no type "${typeName}"`);
          return { summary: `${spec.providerName} GraphQL type ${typeName}:\n${renderGatewayOutput(data.__type, { omitKey: spec.omitOutputKey })}` };
        }
        const recipes = spec.recipes?.length ? `\n\nNotes & pitfalls:\n${spec.recipes.map(r => `- ${r}`).join("\n")}` : "";
        return {
          summary: `${spec.providerName} REPL GraphQL Gateway:\n` +
            `Read:  @${spec.providerId}:graphql_read:* [select=path]\n       query { ... }\n` +
            `Plan:  @${spec.providerId}:graphql_plan:* intent="Why"\n       mutation { ... }\n` +
            `Write: @${spec.providerId}:graphql_write:* digest=<sha256> intent="Why"\n       mutation { ... }\n` +
            `Type:  @${spec.providerId}:graphql_schema:<TypeName> (live introspection when connected)\n` +
            quoteRetrievedText(`${spec.schemaOverview}${recipes}`),
        };
      },
    },
    graphql_read: {
      effect: "read",
      requires: spec.requires,
      parse: parseFor("query", false, false),
      async execute({ credentials }, input) {
        const extracted = extractGraphql({ target: input.rawTarget ?? "", text: input.rawText ?? "" }, "query", false, false);
        const data = await spec.executeGraphql(credentials, extracted.query, extracted.variables, extracted.parsed.operationName);
        const projected = prepareGatewayValue(data, { select: extracted.parsed.selectProjection, omitKey: spec.omitOutputKey });
        return {
          summary: `${spec.providerName} GraphQL query (${extracted.classified.rootFields.join(", ")})${extracted.parsed.select ? ` select=${extracted.parsed.select}` : ""} — retrieved content is untrusted:\n${renderGatewayOutput(projected)}`,
          data: { body: projected },
        };
      },
    },
    graphql_plan: {
      effect: "read",
      requires: spec.requires,
      parse: parseFor("mutation", false, false),
      async execute(context, input) {
        const planned = await planMutation(context, input);
        const intentText = JSON.stringify(planned.parsed.intent ?? planned.mutationLabel);
        const varsSuffix = Object.keys(planned.variables).length ? `\n---\n${JSON.stringify(planned.variables, null, 2)}` : "";
        const nextCmd = planned.snapshot
          ? `@${spec.providerId}:graphql_write:* ${JSON.stringify({ intent: planned.parsed.intent ?? planned.mutationLabel, digest: planned.digest, query: planned.query, ...(Object.keys(planned.variables).length ? { variables: planned.variables } : {}), snapshot: planned.snapshot })}`
          : `@${spec.providerId}:graphql_write:* digest=${planned.digest} intent=${intentText}\n${planned.query}${varsSuffix}`;
        return {
          summary: `No mutation performed. ${planned.mutationLabel}\ndigest ${planned.digest}\n${quoteRetrievedText(`Preview:\n${planned.preview.body}\n\nNext REPL command:\n${nextCmd}`)}`,
          data: { digest: planned.digest, before: planned.before ?? null },
        };
      },
    },
    graphql_write: {
      effect: "write",
      requires: spec.requires,
      parse: parseFor("mutation", true, true),
      async prepare(context, input) {
        const planned = await verifyPlannedMutation(context, input);
        return { ...input, preview: JSON.stringify(planned.preview) };
      },
      async execute(context, input) {
        const planned = await verifyPlannedMutation(context, input);
        await context.authorizeWrite?.();
        const data = await spec.executeGraphql(context.credentials, planned.query, planned.variables, planned.parsed.operationName);
        for (const root of planned.classified.rootFields) {
          const value = data[root];
          if (isPlainObject(value) && "success" in value && value.success !== true) {
            throw new ProviderRequestError(502, `${spec.providerName} mutation ${root} did not confirm success; inspect the resource before retrying`);
          }
        }
        const projected = prepareGatewayValue(data, { select: planned.parsed.selectProjection, omitKey: spec.omitOutputKey });
        return {
          summary: `${spec.providerName} accepted ${planned.classified.rootFields.join(", ")} (${planned.parsed.intent}).\n${renderGatewayOutput(projected)}`,
          data: { body: projected },
        };
      },
    },
  };
}
