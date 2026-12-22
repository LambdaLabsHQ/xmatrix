import { applySelectProjectionJson, parseSelectProjectionJson } from "#mbt/runtime_policies";
import { shieldJson, unshieldValue } from "../mbt-json";
import { ProviderRequestError } from "./http";

const SELECT_UNDEF_SENTINEL = "\uE000xmatrix_select_undef\uE001";

export interface SelectStep { readonly key: string; readonly array: boolean }
export interface SelectField { readonly alias: string; readonly hasAlias?: boolean; readonly steps: readonly SelectStep[];
  readonly children?: readonly SelectField[] }
export interface SelectProjection { readonly fields: readonly SelectField[]; readonly singleValue: boolean; readonly rootArray?: boolean }

export function parseSelectProjection(expression: string): SelectProjection {
  const res = parseSelectProjectionJson(expression);
  if (!res.ok) throw new ProviderRequestError(400, res.error);
  return JSON.parse(res.projectionJson) as SelectProjection;
}

function mapTree(value: unknown, encode: boolean): unknown {
  if (!encode && value === SELECT_UNDEF_SENTINEL) return undefined;
  if (Array.isArray(value)) return value.map(item => (encode && item === undefined ? SELECT_UNDEF_SENTINEL : mapTree(item, encode)));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!encode || v !== undefined) out[k] = mapTree(v, encode);
    }
    return out;
  }
  return value;
}

export function applySelectProjection(value: unknown, projection: SelectProjection): unknown {
  if (value === undefined) return undefined;
  const shieldedVal = shieldJson(mapTree(value, true)), shieldedProj = shieldJson(projection);
  const res = applySelectProjectionJson(shieldedVal.json, shieldedProj.json);
  if (res.isUndefined) return undefined;
  return mapTree(unshieldValue(JSON.parse(res.valueJson) as unknown, shieldedVal.shielded || shieldedProj.shielded), false);
}
