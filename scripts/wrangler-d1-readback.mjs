/**
 * Parse a JSON payload from `wrangler --json` stdout that may carry leading
 * notices (e.g. proxy notices) or trailing timing/status lines.
 *
 * Each candidate offset is read to its balanced closing bracket and parsed
 * alone, and accepted only when it satisfies the caller's shape predicate.
 */

/** Parse the first balanced JSON value whose shape the caller recognizes. */
export function parseWranglerJsonValue(raw, accepts) {
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new Error("wrangler produced no output to read back");
  }

  for (let start = 0; start < raw.length; start += 1) {
    if (raw[start] !== "[" && raw[start] !== "{") continue;
    const end = balancedEnd(raw, start);
    if (end < 0) continue;

    let parsed;
    try {
      parsed = JSON.parse(raw.slice(start, end));
    } catch {
      continue;
    }
    if (accepts(parsed)) return parsed;
  }

  throw new Error("no wrangler JSON payload found in output");
}

/** Index just past the bracket that closes the one at `start`, or -1. */
function balancedEnd(raw, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < raw.length; index += 1) {
    const character = raw[index];

    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }

    if (character === '"') inString = true;
    else if (character === "[" || character === "{") depth += 1;
    else if (character === "]" || character === "}") {
      depth -= 1;
      if (depth === 0) return index + 1;
      if (depth < 0) return -1;
    }
  }
  return -1;
}
