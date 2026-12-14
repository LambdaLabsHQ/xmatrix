/**
 * Pure parser and formatter for reactive downstream superseded-fold blocks.
 *
 * When an upstream edit invalidates an entire downstream block, an Agent wraps
 * it with a leading fenced ` ```superseded ` header while keeping the original
 * block body verbatim below. Clients render it as a compact 1-line expandable
 * row while preserving full content and 1-click revision Undo.
 */

export interface SupersededBlock {
  readonly by: string | null;
  readonly reason: string;
  readonly originalBody: string;
}

const SUPERSEDED_OPEN_RE = /^\s*```superseded[ \t]*\r?\n/u;
const SUPERSEDED_CLOSE_RE = /\r?\n```[ \t]*(?:\r?\n|$)/u;

export function parseSupersededBlock(body: string): SupersededBlock | null {
  if (!body) return null;
  const openMatch = SUPERSEDED_OPEN_RE.exec(body);
  if (!openMatch) return null;
  const afterOpen = body.slice(openMatch[0].length);
  const closeMatch = SUPERSEDED_CLOSE_RE.exec(afterOpen);
  if (!closeMatch || closeMatch.index === undefined) return null;

  const headerText = afterOpen.slice(0, closeMatch.index);
  const originalBody = afterOpen.slice(closeMatch.index + closeMatch[0].length);
  let by: string | null = null;
  let reason = "";

  for (const rawLine of headerText.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "by" && value) by = value;
    else if (key === "reason" && value) reason = value;
  }

  return {
    by,
    reason: reason || "Superseded by upstream edit",
    originalBody,
  };
}
