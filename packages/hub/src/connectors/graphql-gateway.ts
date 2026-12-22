import {
  graphql_check_mutation_response, graphql_classify_document, graphql_format_plan_summary,
  graphql_format_schema_overview, graphql_parse_schema_target, graphql_validate_extract,
} from "#mbt/connectors_core";
import { canonicalJsonStringify, sha256Hex } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import { buildApprovalPreview, hasSecretKeyName, scrubConnectorSecrets } from "./approval-diff";
import { prepareGatewayValue, renderGatewayOutput } from "./gateway";
import { ProviderRequestError } from "./http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "./provider";
import { parseReplStatement } from "./repl-statement";

export interface ClassifiedGraphqlOperation {
  readonly kind: "query" | "mutation"; readonly name?: string;
  readonly rootFields: readonly string[]; readonly maxDepth: number; readonly fieldCount: number;
}

function checkForbiddenTokens(checked: Array<{ kind: string; name: string }>, forbiddenFields?: RegExp): void {
  if (!forbiddenFields) return;
  for (const item of checked) {
    if (forbiddenFields.test(item.name)) throw new ProviderRequestError(400, `Invalid GraphQL document: ${item.kind} "${item.name}" is not permitted on this connection`);
  }
}

/** @testonly */
export function classifyGraphqlDocument(source: string, options?: { operationName?: string; forbiddenFields?: RegExp }): ClassifiedGraphqlOperation {
  const res = graphql_classify_document(source, options?.operationName ?? "");
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
  const parsed = JSON.parse(res.payload_json) as ClassifiedGraphqlOperation & { checked: Array<{ kind: string; name: string }> };
  checkForbiddenTokens(parsed.checked, options?.forbiddenFields);
  return { kind: parsed.kind, ...(parsed.name ? { name: parsed.name } : {}), rootFields: parsed.rootFields, maxDepth: parsed.maxDepth, fieldCount: parsed.fieldCount };
}

export interface GraphqlProviderGatewaySpec {
  readonly providerId: string; readonly providerName: string; readonly requires: readonly string[];
  readonly forbiddenFields?: RegExp; readonly omitOutputKey?: (key: string, parent: Record<string, unknown>) => boolean;
  readonly schemaOverview: string; readonly recipes?: readonly string[];
  readonly executeGraphql: (credentials: Readonly<Record<string, string>>, query: string, variables: Record<string, unknown>, operationName?: string) => Promise<Record<string, unknown>>;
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
  if (Array.isArray(value)) { for (const item of value) { const hit = hasForbiddenKey(item, pattern, depth + 1); if (hit) return hit; } return undefined; }
  for (const [key, child] of Object.entries(value)) { if (pattern.test(key)) return key; const hit = hasForbiddenKey(child, pattern, depth + 1); if (hit) return hit; }
  return undefined;
}

export function createGraphqlGatewayActions(spec: GraphqlProviderGatewaySpec): Record<string, ConnectorAction> {
  function extractGraphql(statement: ConnectorActionStatement, expectedKind: "query" | "mutation", requireDigest: boolean, requireIntent: boolean) {
    const parsed = parseReplStatement(statement, { bodyMode: "graphql", requireDigest, requireIntent });
    const forbiddenVar = hasForbiddenKey(parsed.variables, spec.forbiddenFields);
    if (forbiddenVar) throw new ProviderRequestError(400, `Variable field "${forbiddenVar}" is not permitted on this connection`);
    const { json, shielded } = shieldJson({
      providerId: spec.providerId, expectedKind, requireDigest,
      rawBodyText: parsed.rawBodyText ?? "", operationName: parsed.operationName ?? "",
      ...(parsed.snapshot !== undefined ? { snapshot: parsed.snapshot } : {}),
    });
    const res = graphql_validate_extract(json);
    if (!res.ok) throw new ProviderRequestError(res.status, res.error);
    const out = unshieldValue(JSON.parse(res.payload_json) as {
      query: string; classified: ClassifiedGraphqlOperation & { checked: Array<{ kind: string; name: string }> };
      snapshot?: { query: string; variables: Record<string, unknown> }; snapshotChecked?: Array<{ kind: string; name: string }>;
    }, shielded);
    checkForbiddenTokens(out.classified.checked, spec.forbiddenFields);
    if (out.snapshot) {
      if (hasSecretKeyName(out.snapshot.variables)) throw new ProviderRequestError(400, "Credentials cannot be supplied in snapshot.variables");
      checkForbiddenTokens(out.snapshotChecked ?? [], spec.forbiddenFields);
    }
    return { parsed, query: out.query, variables: parsed.variables ?? {}, classified: out.classified, ...(out.snapshot ? { snapshot: out.snapshot } : {}) };
  }

  const parseFor = (kind: "query" | "mutation", requireDigest: boolean, requireIntent: boolean) => (statement: ConnectorActionStatement): Record<string, string> | string => {
    try { extractGraphql(statement, kind, requireDigest, requireIntent); return { rawTarget: statement.target, rawText: statement.text }; }
    catch (error) { return error instanceof Error ? error.message : "Invalid GraphQL statement"; }
  };

  async function planMutation(context: ConnectorActionContext, input: Record<string, string>) {
    const extracted = extractGraphql({ target: input.rawTarget ?? "", text: input.rawText ?? "" }, "mutation", false, false);
    const before = extracted.snapshot ? scrubConnectorSecrets(await spec.executeGraphql(context.credentials, extracted.snapshot.query, extracted.snapshot.variables), spec.omitOutputKey) : null;
    const digest = await sha256Hex(canonicalJsonStringify({ provider: spec.providerId, query: extracted.query, operationName: extracted.parsed.operationName ?? null, variables: extracted.variables, before }));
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
      effect: "read", requires: [],
      parse(statement) {
        const res = graphql_parse_schema_target(spec.providerId, statement.target, statement.text);
        return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
      },
      async execute({ credentials }, input) {
        const typeName = input.typeName ?? "";
        if (typeName && spec.requires.some(req => req.split("|").some(field => Boolean(credentials[field])))) {
          const data = await spec.executeGraphql(credentials, INTROSPECTION_QUERY, { name: typeName }, "IntrospectType");
          if (!data.__type) throw new ProviderRequestError(404, `${spec.providerName} GraphQL schema has no type "${typeName}"`);
          return { summary: `${spec.providerName} GraphQL type ${typeName}:\n${renderGatewayOutput(data.__type, { omitKey: spec.omitOutputKey })}` };
        }
        return { summary: graphql_format_schema_overview(spec.providerId, spec.providerName, spec.schemaOverview, JSON.stringify(spec.recipes ?? [])) };
      },
    },
    graphql_read: {
      effect: "read", requires: spec.requires, parse: parseFor("query", false, false),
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
      effect: "read", requires: spec.requires, parse: parseFor("mutation", false, false),
      async execute(context, input) {
        const planned = await planMutation(context, input), hasVars = Object.keys(planned.variables).length > 0;
        const { json, shielded } = shieldJson({
          providerId: spec.providerId, mutationLabel: planned.mutationLabel, digest: planned.digest,
          previewBody: planned.preview.body, intent: planned.parsed.intent ?? "", query: planned.query,
          varsPretty: hasVars ? JSON.stringify(planned.variables, null, 2) : "", hasSnapshot: Boolean(planned.snapshot),
          snapshotCmdJson: planned.snapshot ? JSON.stringify({
            intent: planned.parsed.intent ?? planned.mutationLabel, digest: planned.digest, query: planned.query,
            ...(hasVars ? { variables: planned.variables } : {}), snapshot: planned.snapshot,
          }) : "",
        });
        return { summary: unshieldValue(graphql_format_plan_summary(json), shielded), data: { digest: planned.digest, before: planned.before ?? null } };
      },
    },
    graphql_write: {
      effect: "write", requires: spec.requires, parse: parseFor("mutation", true, true),
      async prepare(context, input) { return { ...input, preview: JSON.stringify((await verifyPlannedMutation(context, input)).preview) }; },
      async execute(context, input) {
        const planned = await verifyPlannedMutation(context, input);
        await context.authorizeWrite?.();
        const data = await spec.executeGraphql(context.credentials, planned.query, planned.variables, planned.parsed.operationName);
        const check = graphql_check_mutation_response(spec.providerName, JSON.stringify(planned.classified.rootFields), shieldJson(data).json);
        if (!check.ok) throw new ProviderRequestError(check.status, check.error);
        const projected = prepareGatewayValue(data, { select: planned.parsed.selectProjection, omitKey: spec.omitOutputKey });
        return { summary: `${spec.providerName} accepted ${planned.classified.rootFields.join(", ")} (${planned.parsed.intent}).\n${renderGatewayOutput(projected)}`, data: { body: projected } };
      },
    },
  };
}
