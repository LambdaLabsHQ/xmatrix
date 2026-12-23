import {
  shieldLoneSurrogatesInString,
  unshieldLoneSurrogatesInValue,
} from "@xmatrix/protocol";

const ESCAPED_LONE_SURROGATE_RE = /\\u[dD][89a-fA-F][0-9a-fA-F]{2}/;

export function shieldText(text: string): { text: string; shielded: boolean } {
  const res = shieldLoneSurrogatesInString(text);
  return { text: res.text, shielded: res.shielded };
}

export function unshieldText(text: string, shielded: boolean): string {
  return shielded ? unshieldLoneSurrogatesInValue(text) : text;
}

export function shieldJson(value: unknown, fallback = "null"): { json: string; shielded: boolean } {
  const fast = JSON.stringify(value);
  if (fast === undefined) return { json: fallback, shielded: false };
  if (fast.indexOf("\\ud") === -1 && fast.indexOf("\\uD") === -1) {
    return { json: fast, shielded: false };
  }
  if (!ESCAPED_LONE_SURROGATE_RE.test(fast)) {
    return { json: fast, shielded: false };
  }
  let shielded = false;
  const json = JSON.stringify(value, (_k, v) => {
    if (typeof v === "string") {
      const res = shieldLoneSurrogatesInString(v);
      if (res.shielded) {
        shielded = true;
        return res.text;
      }
    }
    return v;
  }) ?? fallback;
  return { json, shielded };
}

export function unshieldValue<T>(value: T, shielded = true): T {
  return shielded ? unshieldLoneSurrogatesInValue(value) : value;
}
