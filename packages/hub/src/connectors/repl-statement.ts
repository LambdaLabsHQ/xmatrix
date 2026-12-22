import {
  parseModifierLineJson,
  parseReplStatementJson,
  parseReplTargetJson,
} from "#mbt/doc_connectors";
import { shieldLoneSurrogatesInString, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
import { ProviderRequestError } from "./http";
import type { ConnectorActionStatement } from "./provider";
import { parseSelectProjection, type SelectProjection } from "./select-projection";

export interface ParsedReplTarget {
  readonly raw: string;
  readonly account?: string;
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly resource: string;
  readonly inlineQuery: [string, string][];
}

export interface ParsedReplStatement {
  readonly target: ParsedReplTarget;
  readonly pathParams?: Record<string, unknown>;
  readonly query: Record<string, unknown>;
  readonly body?: unknown;
  readonly rawBodyText?: string;
  readonly variables?: Record<string, unknown>;
  readonly operationName?: string;
  readonly snapshot?: unknown;
  readonly select?: string;
  readonly selectProjection?: SelectProjection;
  readonly intent?: string;
  readonly digest?: string;
  readonly extraEnvelope: Record<string, unknown>;
}

export interface ParseReplStatementOptions {
  readonly allowAccountPrefix?: boolean;
  readonly bodyMode?: "json" | "graphql";
  readonly extraEnvelopeKeys?: readonly string[];
  readonly requireIntent?: boolean;
  readonly requireDigest?: boolean;
  readonly allowCredentialsInBody?: boolean;
}

/** @testonly */
export function parseReplTarget(rawTarget: string, options?: { allowAccountPrefix?: boolean }): ParsedReplTarget {
  const shielded = shieldLoneSurrogatesInString(rawTarget);
  const parsed = JSON.parse(
    parseReplTargetJson(shielded.text, Boolean(options?.allowAccountPrefix)),
  ) as { ok: true; target: ParsedReplTarget } | { ok: false; error: string };
  if (!parsed.ok) throw new ProviderRequestError(400, parsed.error);
  return shielded.shielded ? unshieldLoneSurrogatesInValue(parsed.target) : parsed.target;
}

export function parseModifierLine(line: string): Record<string, string> | undefined {
  const shielded = shieldLoneSurrogatesInString(line);
  const parsed = JSON.parse(parseModifierLineJson(shielded.text)) as
    | { ok: true; present: false }
    | { ok: true; present: true; modifiers: Record<string, string> }
    | { ok: false; error: string };
  if (!parsed.ok) throw new ProviderRequestError(400, parsed.error);
  if (!parsed.present) return undefined;
  return shielded.shielded ? unshieldLoneSurrogatesInValue(parsed.modifiers) : parsed.modifiers;
}

export function parseReplStatement(
  statement: ConnectorActionStatement,
  options: ParseReplStatementOptions = {},
): ParsedReplStatement {
  const targetSh = shieldLoneSurrogatesInString(statement.target);
  const textSh = shieldLoneSurrogatesInString(statement.text);
  const parsed = JSON.parse(
    parseReplStatementJson(
      targetSh.text,
      textSh.text,
      Boolean(options.allowAccountPrefix),
      options.bodyMode === "graphql",
      JSON.stringify(options.extraEnvelopeKeys ?? []),
      Boolean(options.requireIntent),
      Boolean(options.requireDigest),
      Boolean(options.allowCredentialsInBody),
    ),
  ) as { ok: true; statement: ParsedReplStatement } | { ok: false; error: string };
  if (!parsed.ok) throw new ProviderRequestError(400, parsed.error);
  const result = targetSh.shielded || textSh.shielded
    ? unshieldLoneSurrogatesInValue(parsed.statement)
    : parsed.statement;
  return result.select ? { ...result, selectProjection: parseSelectProjection(result.select) } : result;
}
