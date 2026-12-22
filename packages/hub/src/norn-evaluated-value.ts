import {
  extractActionBindingsJson,
  extractAppRequestEffectJson,
  nornValueToEvaluatedValueJson,
  summarizeNornValueShapeJson,
} from "#mbt/norn_core";
import type { EvaluatedValue, PageProgramRequestEffect } from "@xmatrix/protocol";
import type { LedgerRequest } from "./vendor/norn/runtime/ledger";
import type { Value } from "./vendor/norn/runtime/value";
import { shieldJson, unshieldValue } from "./mbt-json";

/** Unwraps top-level `Answered(v)` so interpreter cells render the underlying typed value directly. */
/** @testonly */
export function unwrapAnsweredValue(value: Value): Value {
  if (value.type === "variant" && value.name === "Answered" && value.args.length === 1) {
    return value.args[0]!;
  }
  return value;
}

/** Converts a Norn runtime `Value` into a bounded, protocol-safe `EvaluatedValue`. */
export function nornValueToEvaluatedValue(raw: Value): EvaluatedValue {
  const { json, shielded } = shieldJson(raw);
  const parsed = JSON.parse(nornValueToEvaluatedValueJson(json)) as EvaluatedValue;
  return shielded ? unshieldValue(parsed) : parsed;
}

/**
 * Privacy-safe data shape summary for a settled connector action reply (`Value`).
 * Inspects only container arity/type (e.g. `list<20>`, `record(4)`, `ok`) — never raw field contents.
 */
/** @testonly */
export function summarizeNornValueShape(replyValue: Value): string | undefined {
  const { json } = shieldJson(replyValue);
  const shape = summarizeNornValueShapeJson(json);
  return shape.length > 0 ? shape : undefined;
}

/**
 * Extracts `let <binding> = Actions.(read|prepare|perform)(...)` binding names in source order
 * so multi-step Norn cells can attribute each I/O effect back to its variable binding.
 */
export function extractActionBindings(source: string): Array<{ verb: "read" | "prepare" | "perform"; binding: string }> {
  return JSON.parse(extractActionBindingsJson(source)) as Array<{ verb: "read" | "prepare" | "perform"; binding: string }>;
}

/** Builds privacy-safe structured REPL effect metadata for a Norn app action request. */
export function extractAppRequestEffect(
  request: LedgerRequest,
  appName: string,
  binding?: string,
): PageProgramRequestEffect | undefined {
  const { json, shielded } = shieldJson(request);
  const raw = extractAppRequestEffectJson(json, appName, binding !== undefined, binding ?? "");
  if (!raw) return undefined;
  const parsed = JSON.parse(raw) as PageProgramRequestEffect;
  return shielded ? unshieldValue(parsed) : parsed;
}
