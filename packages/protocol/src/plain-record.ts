/** `value` as a field map when it is a non-array object, else undefined. */
export function plainRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return plainRecord(value) !== undefined;
}

const MBT_JSON_SENTINEL = "\u0000$xm";
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const SHIELDED_SURROGATE_RE = /[\uE000-\uE7FF]/g;

/**
 * Bijectively map unpaired UTF-16 surrogates (`0xD800..0xDFFF`) to single-unit
 * BMP Private Use Area code units (`0xE000..0xE7FF`) so MoonBit's strict UTF-8
 * `@json.parse` accepts strings sliced mid-surrogate-pair while preserving exact
 * UTF-16 `.length` invariants (`expectedText.length === to - from`).
 */
export function shieldLoneSurrogatesInString(text: string): { readonly text: string; readonly shielded: boolean } {
  if (!LONE_SURROGATE_RE.test(text)) return { text, shielded: false };
  LONE_SURROGATE_RE.lastIndex = 0;
  return {
    text: text.replace(LONE_SURROGATE_RE, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x0800)),
    shielded: true,
  };
}

export function unshieldLoneSurrogatesInValue<T>(value: T): T {
  if (typeof value === "string") {
    if (!SHIELDED_SURROGATE_RE.test(value)) return value;
    SHIELDED_SURROGATE_RE.lastIndex = 0;
    return value.replace(SHIELDED_SURROGATE_RE, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x0800)) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => unshieldLoneSurrogatesInValue(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const cleanKey = unshieldLoneSurrogatesInValue(k);
      out[cleanKey] = unshieldLoneSurrogatesInValue(v);
    }
    return out as T;
  }
  return value;
}

export function encodeTrackedMbtSentinelJson(value: unknown): { readonly raw: string; readonly shielded: boolean } {
  let shielded = false;
  try {
    const raw =
      JSON.stringify({ v: value }, function (this: Record<string, unknown>, k, val) {
        if (k && this[k] instanceof Date) return { [MBT_JSON_SENTINEL]: "d" };
        if (val === undefined) return { [MBT_JSON_SENTINEL]: "u" };
        if (typeof val === "number" && !Number.isFinite(val)) return { [MBT_JSON_SENTINEL]: "n" };
        if (typeof val === "string") {
          const res = shieldLoneSurrogatesInString(val);
          if (res.shielded) shielded = true;
          return res.text;
        }
        return typeof val === "bigint" || typeof val === "function" || typeof val === "symbol"
          ? { [MBT_JSON_SENTINEL]: "x" }
          : val;
      }) ?? "";
    return { raw, shielded };
  } catch {
    return { raw: "", shielded: false };
  }
}

export function encodeMbtSentinelJson(value: unknown): string {
  return encodeTrackedMbtSentinelJson(value).raw;
}
