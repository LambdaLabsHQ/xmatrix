/** `value` as a field map when it is a non-array object, else undefined. */
export function plainRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return plainRecord(value) !== undefined;
}

const MBT_JSON_SENTINEL = "\u0000$xm";

export function encodeMbtSentinelJson(value: unknown): string {
  try {
    return (
      JSON.stringify({ v: value }, function (this: Record<string, unknown>, k, val) {
        if (k && this[k] instanceof Date) return { [MBT_JSON_SENTINEL]: "d" };
        if (val === undefined) return { [MBT_JSON_SENTINEL]: "u" };
        if (typeof val === "number" && !Number.isFinite(val)) return { [MBT_JSON_SENTINEL]: "n" };
        return typeof val === "bigint" || typeof val === "function" || typeof val === "symbol"
          ? { [MBT_JSON_SENTINEL]: "x" }
          : val;
      }) ?? ""
    );
  } catch {
    return "";
  }
}
