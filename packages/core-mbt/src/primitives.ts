import type * as MoonBit from "../generated/moonbit.d.ts";

export const INT32_MIN = -2_147_483_648;
export const INT32_MAX = 2_147_483_647;
export const INT64_MIN = -9_223_372_036_854_775_808n;
export const INT64_MAX = 9_223_372_036_854_775_807n;

export const clampInt = (v: number, min = INT32_MIN, max = INT32_MAX, fallback = min): number => {
  if (!Number.isFinite(v)) return fallback;
  const truncated = Math.trunc(v);
  return truncated < min ? min : truncated > max ? max : truncated;
};

export const clampBi64 = (v: bigint, min = INT64_MIN, max = INT64_MAX): MoonBit.Int64 =>
  (v < min ? min : v > max ? max : v) as MoonBit.Int64;

export const clampI64 = (v: number, min = INT64_MIN, max = INT64_MAX, fallback = 0n): MoonBit.Int64 => {
  if (!Number.isFinite(v)) {
    return clampBi64(fallback, min, max);
  }
  const truncated = Math.trunc(v);
  const big = BigInt(truncated);
  return clampBi64(big, min, max);
};

export const i64 = (v: number): MoonBit.Int64 => clampI64(v, INT64_MIN, INT64_MAX, 0n);
export const bi64 = (v: bigint): MoonBit.Int64 => clampBi64(v, INT64_MIN, INT64_MAX);
export const num = (v: bigint): number => Number(BigInt.asIntN(64, v));
export const int = (v: number): number => clampInt(v, INT32_MIN, INT32_MAX, 0);
export const nat = (v: number): number => clampInt(v, 0, INT32_MAX, 0);

export function toUtf16Codes(text: string): number[] {
  const codes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    codes.push(text.charCodeAt(i));
  }
  return codes;
}
