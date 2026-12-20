/**
 * Pure helpers for reconciling client-side `attachment:<uploadId>` inline media
 * references against canonical persisted `attachment:<1..N>` references during
 * per-block CRDT sessions and PostgreSQL collaborative edits.
 */

const CANONICAL_ATTACHMENT_PLACE = /^[1-9][0-9]*$/u;
const INLINE_ATTACHMENT_IMAGE = /!\[((?:[^\]\\\n]|\\.)*)\]\(attachment:([^\s()]+)\)/gu;
const FENCE_OPEN = /^\s{0,3}(`{3,}|~{3,})/u;

interface AttachmentRefMatch {
  readonly start: number;
  readonly end: number;
  readonly alt: string;
  readonly ref: string;
  readonly isCanonical: boolean;
}

/**
 * Finds all `![alt](attachment:<ref>)` occurrences outside fenced code blocks
 * and inline code spans, preserving exact UTF-16 offsets in `markdown`.
 */
function findAttachmentRefMatches(markdown: string): AttachmentRefMatch[] {
  if (!markdown.includes("](attachment:")) return [];
  const matches: AttachmentRefMatch[] = [];
  const lines = markdown.split("\n");
  let offset = 0;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const lineStart = offset;
    offset += line.length + 1;

    if (fenceLen > 0) {
      const closeRe = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLen},}\\s*$`, "u");
      if (closeRe.test(line)) {
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }

    const openMatch = FENCE_OPEN.exec(line);
    if (openMatch) {
      const marker = openMatch[1]!;
      const rest = line.slice(openMatch[0].length);
      if (marker[0] !== "`" || !rest.includes("`")) {
        fenceChar = marker[0]!;
        fenceLen = marker.length;
        continue;
      }
    }

    if (!line.includes("](attachment:")) continue;

    // Track inline code spans on this line so `![a](attachment:tmp)` stays literal.
    const codeSpans: Array<[number, number]> = [];
    let cursor = 0;
    while (cursor < line.length) {
      if (line[cursor] === "`") {
        let ticks = 1;
        while (cursor + ticks < line.length && line[cursor + ticks] === "`") ticks += 1;
        const closeMarker = "`".repeat(ticks);
        let searchFrom = cursor + ticks;
        let closedAt = -1;
        while (searchFrom < line.length) {
          const found = line.indexOf(closeMarker, searchFrom);
          if (found < 0) break;
          const prevTick = found > 0 && line[found - 1] === "`";
          const nextTick = found + ticks < line.length && line[found + ticks] === "`";
          if (!prevTick && !nextTick) {
            closedAt = found + ticks;
            break;
          }
          searchFrom = found + 1;
        }
        if (closedAt > 0) {
          codeSpans.push([cursor, closedAt]);
          cursor = closedAt;
          continue;
        }
        cursor += ticks;
        continue;
      }
      cursor += 1;
    }

    const inCodeSpan = (index: number): boolean =>
      codeSpans.some(([from, to]) => index >= from && index < to);

    INLINE_ATTACHMENT_IMAGE.lastIndex = 0;
    for (let m = INLINE_ATTACHMENT_IMAGE.exec(line); m; m = INLINE_ATTACHMENT_IMAGE.exec(line)) {
      if (inCodeSpan(m.index)) continue;
      const alt = m[1] ?? "";
      const ref = m[2] ?? "";
      matches.push({
        start: lineStart + m.index,
        end: lineStart + m.index + m[0].length,
        alt,
        ref,
        isCanonical: CANONICAL_ATTACHMENT_PLACE.test(ref),
      });
    }
  }
  return matches;
}

function applyReplacements(
  markdown: string,
  replacements: ReadonlyArray<{ readonly start: number; readonly end: number; readonly text: string }>,
): string {
  if (replacements.length === 0) return markdown;
  let out = "";
  let cursor = 0;
  for (const rep of replacements) {
    if (rep.start < cursor) continue;
    out += markdown.slice(cursor, rep.start) + rep.text;
    cursor = rep.end;
  }
  out += markdown.slice(cursor);
  return out;
}

/**
 * True when `liveBody` introduces a client-only non-numeric `attachment:<id>`
 * reference (pending or freshly uploaded UUID) that was not already committed.
 * Such drafts must wait for the authoritative attachment+PATCH commit instead
 * of being flushed raw to PostgreSQL by an idle timer or socket disconnect.
 */
export function hasNewUnresolvedAttachmentRef(committedBody: string, liveBody: string): boolean {
  if (!liveBody.includes("](attachment:")) return false;
  const committedUnresolved = new Set(
    findAttachmentRefMatches(committedBody)
      .filter((m) => !m.isCanonical)
      .map((m) => m.ref),
  );
  return findAttachmentRefMatches(liveBody).some(
    (m) => !m.isCanonical && !committedUnresolved.has(m.ref),
  );
}

/**
 * Rewrites newly added unresolved `![alt](attachment:<uuid>)` references in
 * `localBody` to their matching canonical `![alt](attachment:<N>)` references
 * from `incomingBody`, so an external HTTP attachment commit converges cleanly
 * with the live `Y.Doc` without false conflicts or re-dirtying with raw UUIDs.
 */
export function reconcileUnresolvedAttachmentRefs(
  baseBody: string,
  localBody: string,
  incomingBody: string,
): string {
  if (!localBody.includes("](attachment:") || !incomingBody.includes("](attachment:")) {
    return localBody;
  }
  const baseMatches = findAttachmentRefMatches(baseBody);
  const baseUnresolved = new Set(baseMatches.filter((m) => !m.isCanonical).map((m) => m.ref));
  const baseCanonicalCounts = new Map<string, number>();
  for (const m of baseMatches) {
    if (!m.isCanonical) continue;
    const key = `${m.alt}\0${m.ref}`;
    baseCanonicalCounts.set(key, (baseCanonicalCounts.get(key) ?? 0) + 1);
  }

  const newCanonicalByAlt = new Map<string, string[]>();
  const newCanonicalAll: Array<{ alt: string; ref: string }> = [];
  for (const m of findAttachmentRefMatches(incomingBody)) {
    if (!m.isCanonical) continue;
    const key = `${m.alt}\0${m.ref}`;
    const existingCount = baseCanonicalCounts.get(key) ?? 0;
    if (existingCount > 0) {
      baseCanonicalCounts.set(key, existingCount - 1);
      continue;
    }
    const queue = newCanonicalByAlt.get(m.alt);
    if (queue) queue.push(m.ref);
    else newCanonicalByAlt.set(m.alt, [m.ref]);
    newCanonicalAll.push({ alt: m.alt, ref: m.ref });
  }
  if (newCanonicalAll.length === 0) return localBody;

  const localUnresolved = findAttachmentRefMatches(localBody).filter(
    (m) => !m.isCanonical && !baseUnresolved.has(m.ref),
  );
  if (localUnresolved.length === 0) return localBody;

  const boundRef = new Map<string, string>();
  const replacements: Array<{ start: number; end: number; text: string }> = [];
  const remainingUnresolved: AttachmentRefMatch[] = [];
  const usedIncoming = new Set<number>();

  for (const match of localUnresolved) {
    const already = boundRef.get(match.ref);
    if (already) {
      replacements.push({ start: match.start, end: match.end, text: `![${match.alt}](attachment:${already})` });
      continue;
    }
    const queue = newCanonicalByAlt.get(match.alt);
    const nextPlace = queue?.shift();
    if (nextPlace) {
      boundRef.set(match.ref, nextPlace);
      const idx = newCanonicalAll.findIndex(
        (entry, i) => !usedIncoming.has(i) && entry.alt === match.alt && entry.ref === nextPlace,
      );
      if (idx >= 0) usedIncoming.add(idx);
      replacements.push({ start: match.start, end: match.end, text: `![${match.alt}](attachment:${nextPlace})` });
    } else {
      remainingUnresolved.push(match);
    }
  }

  const remainingCanonical = newCanonicalAll.filter((_, i) => !usedIncoming.has(i));
  const orderedRemainingRefs: string[] = [];
  for (const match of remainingUnresolved) {
    if (!orderedRemainingRefs.includes(match.ref)) {
      orderedRemainingRefs.push(match.ref);
    }
  }
  if (orderedRemainingRefs.length > 0 && orderedRemainingRefs.length === remainingCanonical.length) {
    const fallbackByRef = new Map<string, string>();
    for (let i = 0; i < orderedRemainingRefs.length; i += 1) {
      fallbackByRef.set(orderedRemainingRefs[i]!, remainingCanonical[i]!.ref);
    }
    for (const match of remainingUnresolved) {
      const fallbackPlace = fallbackByRef.get(match.ref);
      if (fallbackPlace) {
        replacements.push({ start: match.start, end: match.end, text: `![${match.alt}](attachment:${fallbackPlace})` });
      }
    }
  }

  replacements.sort((a, b) => a.start - b.start);
  return applyReplacements(localBody, replacements);
}

/**
 * Rewrites any `![alt](attachment:<attachmentId>)` in `body` whose `<attachmentId>`
 * matches an attachment in `attachments` into its canonical 1-based `attachment:<N>`
 * reference.
 */
export function canonicalizeAttachmentRefsByList(
  body: string,
  attachments: readonly unknown[],
): string {
  if (!body.includes("](attachment:") || attachments.length === 0) return body;
  const placeById = new Map<string, string>();
  for (let i = 0; i < attachments.length; i += 1) {
    const item = attachments[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const id = (item as { id?: unknown }).id;
    if (typeof id === "string" && id && !CANONICAL_ATTACHMENT_PLACE.test(id) && !placeById.has(id)) {
      placeById.set(id, String(i + 1));
    }
  }
  if (placeById.size === 0) return body;

  const replacements: Array<{ start: number; end: number; text: string }> = [];
  for (const match of findAttachmentRefMatches(body)) {
    if (match.isCanonical) continue;
    const place = placeById.get(match.ref);
    if (!place) continue;
    replacements.push({
      start: match.start,
      end: match.end,
      text: `![${match.alt}](attachment:${place})`,
    });
  }
  return applyReplacements(body, replacements);
}

/**
 * Remaps canonical 1-based `![alt](attachment:<oldSlot>)` references outside
 * fenced/inline code according to `slotMap` when chunks merge or earlier
 * attachments are removed inside a unified document transaction.
 */
export function remapAttachmentSlotRefs(
  body: string,
  slotMap: ReadonlyMap<number, number>,
  start = 0,
  end = body.length,
): string {
  const slice = body.slice(start, end);
  if (!slice.includes("](attachment:") || slotMap.size === 0) return slice;
  const replacements: Array<{ start: number; end: number; text: string }> = [];
  for (const match of findAttachmentRefMatches(body)) {
    if (!match.isCanonical || match.start < start || match.end > end) continue;
    const oldSlot = Number(match.ref);
    const newSlot = slotMap.get(oldSlot);
    if (newSlot === undefined || newSlot === oldSlot) continue;
    replacements.push({
      start: match.start - start,
      end: match.end - start,
      text: `![${match.alt}](attachment:${newSlot})`,
    });
  }
  return applyReplacements(slice, replacements);
}
