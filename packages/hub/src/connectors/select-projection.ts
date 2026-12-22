import {
  applySelectProjectionJson,
  parseSelectProjectionJson,
} from "#mbt/runtime_policies";
import { shieldJson, unshieldValue } from "../mbt-json";
import { ProviderRequestError } from "./http";

const SELECT_UNDEF_SENTINEL = "\uE000xmatrix_select_undef\uE001";

export interface SelectStep {
  readonly key: string;
  readonly array: boolean;
}

export interface SelectField {
  readonly alias: string;
  readonly hasAlias?: boolean;
  readonly steps: readonly SelectStep[];
  readonly children?: readonly SelectField[];
}

export interface SelectProjection {
  readonly fields: readonly SelectField[];
  readonly singleValue: boolean;
  readonly rootArray?: boolean;
}

export function parseSelectProjection(expression: string): SelectProjection {
  const res = parseSelectProjectionJson(expression);
  if (!res.ok) throw new ProviderRequestError(400, res.error);
  return JSON.parse(res.projectionJson) as SelectProjection;
}

function restoreUndefinedSentinel(value: unknown): unknown {
  if (value === SELECT_UNDEF_SENTINEL) return undefined;
  if (Array.isArray(value)) return value.map(restoreUndefinedSentinel);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = restoreUndefinedSentinel(v);
    }
    return out;
  }
  return value;
}

function encodeUndefinedInArrays(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? SELECT_UNDEF_SENTINEL : encodeUndefinedInArrays(item)));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = encodeUndefinedInArrays(v);
    }
    return out;
  }
  return value;
}

export function applySelectProjection(value: unknown, projection: SelectProjection): unknown {
  if (value === undefined) return undefined;
  const shieldedVal = shieldJson(encodeUndefinedInArrays(value));
  const shieldedProj = shieldJson(projection);
  const res = applySelectProjectionJson(shieldedVal.json, shieldedProj.json);
  if (res.isUndefined) return undefined;
  const parsed = JSON.parse(res.valueJson) as unknown;
  const unshielded = unshieldValue(parsed, shieldedVal.shielded || shieldedProj.shielded);
  return restoreUndefinedSentinel(unshielded);
}
