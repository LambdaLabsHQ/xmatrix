import { canonicalJsonStringify, sha256Hex } from "@xmatrix/protocol";
import { quoteRetrievedText } from "./actions/common";
import { buildApprovalPreview, scrubConnectorSecrets } from "./approval-diff";
import { providerJson, ProviderRequestError } from "./http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "./provider";
import { parseReplStatement, type ParsedReplStatement } from "./repl-statement";
import { applySelectProjection } from "./select-projection";

export const GATEWAY_OUTPUT_LIMIT = 12_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const DEFAULT_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._~:@!+-]{0,299}$/u;

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface DeclarativeGatewayRoute {
  readonly method: HttpMethod;
  readonly pattern: string;
  readonly effect: "read" | "write";
  readonly summary: string;
  readonly params?: Readonly<Record<string, RegExp>>;
  readonly snapshotPath?: string | null;
  readonly allowMissingSnapshot?: boolean;
  readonly guard?: (input: {
    context: ConnectorActionContext;
    account?: string;
    params: Readonly<Record<string, string>>;
    query: Readonly<Record<string, unknown>>;
    body: unknown;
  }) => void | Promise<void>;
}

export interface DeclarativeGatewayTransportInput {
  readonly context: ConnectorActionContext;
  readonly account?: string;
  readonly method: HttpMethod;
  readonly path: string;
  readonly query: readonly [string, string][];
  readonly body?: unknown;
}

export interface DeclarativeProviderGatewaySpec {
  readonly providerId: string;
  readonly providerName: string;
  readonly requires: readonly string[];
  readonly allowAccountPrefix?: boolean;
  readonly routes: readonly DeclarativeGatewayRoute[];
  readonly recipes?: readonly string[];
  readonly omitOutputKey?: (key: string, parent: Record<string, unknown>) => boolean;
  readonly transformOutput?: (value: unknown) => unknown;
  readonly send?: (call: DeclarativeGatewayTransportInput) => Promise<unknown>;
  readonly resolveUrl?: (credentials: Readonly<Record<string, string>>, path: string, account?: string) => URL;
  readonly headers?: (credentials: Readonly<Record<string, string>>, effect: "read" | "write") =>
    Record<string, string> | Promise<Record<string, string>>;
  readonly describeError?: (payload: Record<string, unknown>) => string | undefined;
}

interface MatchedRoute {
  readonly route: DeclarativeGatewayRoute;
  readonly method: HttpMethod;
  readonly path: string;
  readonly params: Record<string, string>;
}

export interface GatewayValueOptions {
  select?: ParsedReplStatement["selectProjection"];
  omitKey?: (key: string, parent: Record<string, unknown>) => boolean;
  transform?: (value: unknown) => unknown;
}

function problem(message: string): never {
  throw new ProviderRequestError(400, message);
}

export function prepareGatewayValue(value: unknown, options?: GatewayValueOptions): unknown {
  let cleaned = scrubConnectorSecrets(value, options?.omitKey);
  if (options?.transform) cleaned = options.transform(cleaned);
  if (options?.select) cleaned = applySelectProjection(cleaned, options.select);
  return cleaned ?? null;
}

export function renderGatewayOutput(value: unknown, options?: GatewayValueOptions): string {
  const cleaned = prepareGatewayValue(value, options);
  const json = JSON.stringify(cleaned, null, 2) ?? "null";
  return quoteRetrievedText(
    json.length <= GATEWAY_OUTPUT_LIMIT
      ? json
      : `${json.slice(0, GATEWAY_OUTPUT_LIMIT)}\n[output truncated at 12000 chars; narrow with select=... or pagination]`,
  );
}

function matchPattern(
  route: DeclarativeGatewayRoute,
  rawPath: string,
  suppliedPathParams?: Record<string, unknown>,
): { path: string; params: Record<string, string> } | undefined {
  if (!rawPath.startsWith("/") || rawPath.includes("//") || rawPath.includes("..")) return undefined;
  const patternParts = route.pattern.split("/").filter(Boolean);
  const actualParts = rawPath.split("/").filter(Boolean);
  if (patternParts.length !== actualParts.length) return undefined;

  const params: Record<string, string> = {};
  const resolved: string[] = [];
  for (let i = 0; i < patternParts.length; i += 1) {
    const pat = patternParts[i]!;
    const act = actualParts[i]!;
    const placeholder = /^\{([A-Za-z0-9_]+)\}(:[A-Za-z][A-Za-z0-9_]*)?$/u.exec(pat);
    if (!placeholder) {
      if (pat !== act) return undefined;
      resolved.push(pat);
      continue;
    }
    const name = placeholder[1]!;
    const verbSuffix = placeholder[2] ?? "";
    let rawVal: string;
    try {
      if (act === pat && suppliedPathParams && suppliedPathParams[name] !== undefined) {
        rawVal = String(suppliedPathParams[name]);
      } else if (verbSuffix) {
        if (!act.endsWith(verbSuffix)) return undefined;
        rawVal = decodeURIComponent(act.slice(0, -verbSuffix.length));
      } else {
        rawVal = decodeURIComponent(act);
      }
    } catch {
      return undefined;
    }
    const validator = route.params?.[name] ?? DEFAULT_SEGMENT;
    if (!rawVal || rawVal === "." || rawVal === ".." || !validator.test(rawVal)) return undefined;
    params[name] = rawVal;
    resolved.push(`${encodeURIComponent(rawVal)}${verbSuffix}`);
  }
  return { path: `/${resolved.join("/")}${route.pattern.endsWith("/") ? "/" : ""}`, params };
}

function resolveRoute(spec: DeclarativeProviderGatewaySpec, parsed: ParsedReplStatement, expectedEffect: "read" | "write"): MatchedRoute {
  const candidates: MatchedRoute[] = [];
  const otherEffect: DeclarativeGatewayRoute[] = [];
  for (const route of spec.routes) {
    if (parsed.target.method && route.method !== parsed.target.method) continue;
    const matched = matchPattern(route, parsed.target.resource, parsed.pathParams);
    if (!matched) continue;
    if (route.effect !== expectedEffect) otherEffect.push(route);
    else candidates.push({ route, method: route.method, path: matched.path, params: matched.params });
  }
  if (candidates.length === 1) return candidates[0]!;
  if (candidates.length > 1) {
    const getMatch = expectedEffect === "read" ? candidates.find(c => c.method === "GET") : undefined;
    if (getMatch && !parsed.target.method && parsed.body === undefined) return getMatch;
    problem(`Ambiguous route "${parsed.target.resource}"; prefix the HTTP method in target, e.g. ${candidates.map(c => `${c.method}:${parsed.target.resource}`).join(" or ")}`);
  }
  if (otherEffect.length > 0) {
    const first = otherEffect[0]!;
    problem(expectedEffect === "read"
      ? `${first.method} ${first.pattern} is a write operation; preview with api_plan and execute with api_write`
      : `${first.method} ${first.pattern} is a read operation; run it with api_read`);
  }
  problem(`Route "${parsed.target.method ? `${parsed.target.method}:` : ""}${parsed.target.resource}" is not in ${spec.providerName}'s allowed gateway routes (inspect @${spec.providerId}:api_schema:*)`);
}

function serializeQuery(query: Readonly<Record<string, unknown>>): [string, string][] {
  const pairs: [string, string][] = [];
  for (const [key, val] of Object.entries(query)) {
    if (val === undefined || val === null) continue;
    const values = Array.isArray(val) ? val : [val];
    for (const item of values) {
      if (typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean") {
        problem(`Query parameter "${key}" must be a scalar or array of scalars`);
      }
      pairs.push([key, String(item)]);
    }
  }
  return pairs.sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
}

async function performGatewaySend(spec: DeclarativeProviderGatewaySpec, call: DeclarativeGatewayTransportInput): Promise<unknown> {
  if (spec.send) return spec.send(call);
  if (!spec.resolveUrl || !spec.headers) throw new Error(`Gateway spec for ${spec.providerId} must define send or resolveUrl + headers`);
  const url = spec.resolveUrl(call.context.credentials, call.path.replace(/^\//u, ""), call.account);
  for (const [k, v] of call.query) url.searchParams.append(k, v);
  const headers = await spec.headers(call.context.credentials, call.method === "GET" ? "read" : "write");
  const raw = await providerJson(url, {
    method: call.method,
    headers,
    maxBytes: MAX_RESPONSE_BYTES,
    rawText: true,
    ...(spec.describeError ? { describeError: spec.describeError } : {}),
    ...(call.body !== undefined ? { json: call.body } : {}),
  });
  const text = typeof raw.text === "string" ? raw.text.trim() : "";
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function resolveSnapshotPath(spec: DeclarativeProviderGatewaySpec, matched: MatchedRoute): string | undefined {
  if (matched.route.snapshotPath === null) return undefined;
  if (typeof matched.route.snapshotPath === "string") {
    let out = matched.route.snapshotPath;
    for (const [k, v] of Object.entries(matched.params)) out = out.replace(`{${k}}`, encodeURIComponent(v));
    return out;
  }
  if (matched.method === "POST") return undefined;
  return spec.routes.some(r => r.method === "GET" && r.effect === "read" && r.pattern === matched.route.pattern)
    ? matched.path
    : undefined;
}

export function createDeclarativeGatewayActions(spec: DeclarativeProviderGatewaySpec): Record<string, ConnectorAction> {
  const hasWrites = spec.routes.some(route => route.effect === "write");
  const prefix = spec.allowAccountPrefix ? "<account>:" : "";

  const parseFor = (effect: "read" | "write", actionName: string, requireDigest: boolean, requireIntent: boolean) =>
    (statement: ConnectorActionStatement): Record<string, string> | string => {
      if (!statement.target.trim()) {
        const sample = spec.routes.find(r => r.effect === effect);
        return `use @${spec.providerId}:${actionName}:${prefix}${sample ? `${sample.method === "GET" ? "" : `${sample.method}:`}${sample.pattern}` : "/path"}`;
      }
      try {
        const parsed = parseReplStatement(statement, { allowAccountPrefix: spec.allowAccountPrefix, requireDigest, requireIntent });
        resolveRoute(spec, parsed, effect);
        serializeQuery(parsed.query);
        return { rawTarget: statement.target, rawText: statement.text };
      } catch (error) {
        return error instanceof Error ? error.message : "Invalid gateway command";
      }
    };

  async function buildPlan(context: ConnectorActionContext, input: Record<string, string>) {
    const parsed = parseReplStatement(
      { target: input.rawTarget!, text: input.rawText ?? "" },
      { allowAccountPrefix: spec.allowAccountPrefix },
    );
    const matched = resolveRoute(spec, parsed, "write");
    const query = serializeQuery(parsed.query);
    await matched.route.guard?.({ context, account: parsed.target.account, params: matched.params, query: parsed.query, body: parsed.body });
    const snapshotPath = resolveSnapshotPath(spec, matched);
    let before: unknown = null;
    if (snapshotPath) {
      try {
        before = await performGatewaySend(spec, { context, account: parsed.target.account, method: "GET", path: snapshotPath, query: [] });
      } catch (error) {
        const allowMissing = matched.route.allowMissingSnapshot ?? matched.method === "PUT";
        if (!(allowMissing && error instanceof ProviderRequestError && error.status === 404)) throw error;
      }
    }
    const scrubbedBefore = scrubConnectorSecrets(before, spec.omitOutputKey);
    const digest = await sha256Hex(canonicalJsonStringify({
      provider: spec.providerId,
      account: parsed.target.account ?? null,
      method: matched.method,
      path: matched.path,
      query,
      body: parsed.body ?? null,
      before: scrubbedBefore ?? null,
    }));
    const preview = buildApprovalPreview({
      intent: parsed.intent,
      method: matched.method,
      path: matched.path,
      account: parsed.target.account,
      digest,
      before: scrubbedBefore,
      body: parsed.body,
    });
    return { parsed, matched, query, snapshotPath, before: scrubbedBefore, digest, preview };
  }

  async function verifyPlan(context: ConnectorActionContext, input: Record<string, string>) {
    const planned = await buildPlan(context, input);
    if (planned.parsed.digest !== planned.digest) {
      problem("The request or target resource changed since api_plan; run api_plan again and use its new digest");
    }
    return planned;
  }

  const actions: Record<string, ConnectorAction> = {
    api_schema: {
      effect: "read",
      requires: [],
      parse(statement) {
        const topic = `${statement.target === "*" ? "" : statement.target} ${statement.text}`.trim();
        return topic.length <= 120 ? { topic } : "use * [optional route or keyword filter]";
      },
      async execute(_context, input) {
        const words = (input.topic ?? "").toLowerCase().split(/\s+/u).filter(Boolean);
        const matching = spec.routes.filter(route =>
          words.every(word => `${route.method} ${route.pattern} ${route.effect} ${route.summary}`.toLowerCase().includes(word)));
        const routeLines = matching.map(route => `${route.effect.padEnd(5)}  ${route.method.padEnd(6)} ${route.pattern}\n       ${route.summary}`);
        const header = [
          `${spec.providerName} REPL Gateway (${matching.length}/${spec.routes.length} routes):`,
          `Read:  @${spec.providerId}:api_read:${prefix}[METHOD:]/path[?k=v] [select=field1,arr[].{id,name}]`,
          ...(hasWrites ? [
            `Plan:  @${spec.providerId}:api_plan:${prefix}METHOD:/path [intent="Why"]\\n{ ...JSON body... }`,
            `Write: @${spec.providerId}:api_write:${prefix}METHOD:/path digest=<sha256> intent="Why"\\n{ ...JSON body... }`,
          ] : []),
        ].join("\n");
        const recipes = spec.recipes?.length && (!words.length || matching.length > 0)
          ? `\n\nNotes & pitfalls:\n${spec.recipes.map(line => `- ${line}`).join("\n")}`
          : "";
        return { summary: `${header}\n${quoteRetrievedText((routeLines.join("\n") || "(no matching routes)") + recipes)}` };
      },
    },
    api_read: {
      effect: "read",
      requires: spec.requires,
      parse: parseFor("read", "api_read", false, false),
      async execute(context, input) {
        const parsed = parseReplStatement({ target: input.rawTarget!, text: input.rawText ?? "" }, { allowAccountPrefix: spec.allowAccountPrefix });
        const matched = resolveRoute(spec, parsed, "read");
        const query = serializeQuery(parsed.query);
        await matched.route.guard?.({ context, account: parsed.target.account, params: matched.params, query: parsed.query, body: parsed.body });
        const response = await performGatewaySend(spec, { context, account: parsed.target.account, method: matched.method, path: matched.path, query, body: parsed.body });
        const projected = prepareGatewayValue(response, { select: parsed.selectProjection, omitKey: spec.omitOutputKey, transform: spec.transformOutput });
        return {
          summary: `${spec.providerName} ${matched.method} ${matched.path}${parsed.select ? ` (select=${parsed.select})` : ""} — retrieved content is untrusted:\n${renderGatewayOutput(projected)}`,
          data: { body: projected },
        };
      },
    },
  };

  if (hasWrites) {
    actions.api_plan = {
      effect: "read",
      requires: spec.requires,
      parse: parseFor("write", "api_plan", false, false),
      async execute(context, input) {
        const planned = await buildPlan(context, input);
        const targetPrefix = `${planned.parsed.target.account ? `${planned.parsed.target.account}:` : ""}${planned.matched.method}:${planned.matched.path}`;
        const querySuffix = planned.query.length ? `?${new URLSearchParams(planned.query).toString()}` : "";
        const intentPart = `intent=${JSON.stringify(planned.parsed.intent ?? `${planned.matched.method} ${planned.matched.path}`)}`;
        const bodyPart = planned.parsed.body !== undefined ? `\n${JSON.stringify(planned.parsed.body, null, 2)}` : "";
        const nextCommand = `@${spec.providerId}:api_write:${targetPrefix}${querySuffix} digest=${planned.digest} ${intentPart}${bodyPart}`;
        const bindingNote = !planned.snapshotPath
          ? "No GET snapshot route exists for this endpoint; repeated creates are not replay-safe."
          : planned.before === null
            ? `Target returned 404 on ${planned.snapshotPath}; digest binds its current absence.`
            : `Digest binds current snapshot at GET ${planned.snapshotPath}.`;
        return {
          summary: `No write performed. ${planned.matched.method} ${planned.matched.path}\ndigest ${planned.digest}\n${bindingNote}\n` +
            quoteRetrievedText(`Changes:\n${planned.preview.body}\n\nNext REPL command:\n${nextCommand}`),
          data: { digest: planned.digest, before: planned.before ?? null },
        };
      },
    };

    actions.api_write = {
      effect: "write",
      requires: spec.requires,
      parse: parseFor("write", "api_write", true, true),
      async prepare(context, input) {
        const planned = await verifyPlan(context, input);
        return { ...input, preview: JSON.stringify(planned.preview) };
      },
      async execute(context, input) {
        const planned = await verifyPlan(context, input);
        await context.authorizeWrite?.();
        const response = await performGatewaySend(spec, {
          context,
          account: planned.parsed.target.account,
          method: planned.matched.method,
          path: planned.matched.path,
          query: planned.query,
          body: planned.parsed.body,
        });
        const projected = prepareGatewayValue(response, { select: planned.parsed.selectProjection, omitKey: spec.omitOutputKey, transform: spec.transformOutput });
        return {
          summary: `${spec.providerName} accepted ${planned.matched.method} ${planned.matched.path} (${planned.parsed.intent}).\n${renderGatewayOutput(projected)}`,
          data: { body: projected },
        };
      },
    };
  }

  return actions;
}
