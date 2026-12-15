import type * as MoonBit from "../generated/moonbit.d.ts";

export const i64 = (v: number): MoonBit.Int64 => BigInt(Math.trunc(v)) as MoonBit.Int64;
export const bi64 = (v: bigint): MoonBit.Int64 => v as MoonBit.Int64;
export const num = (v: bigint): number => Number(BigInt.asIntN(64, v));
export const int = (v: number): number => Math.trunc(v);
export const nat = (v: number): number => Math.max(0, Math.trunc(v));

export function toUtf16Codes(text: string): number[] {
  const codes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    codes.push(text.charCodeAt(i));
  }
  return codes;
}
