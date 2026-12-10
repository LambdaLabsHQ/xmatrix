import type { BlockRevisionKind } from "@xmatrix/protocol";

export interface CoEditActorIdentity {
  readonly kind?: string;
  readonly userId?: string;
  readonly identityId?: string;
  readonly instanceId?: string;
  readonly label?: string;
  readonly agentName?: string;
}

export interface CoEditBlockAuthorInfo {
  readonly senderKind?: "agent" | "app" | "user" | "system";
  readonly senderId?: string;
  readonly senderInstanceId?: string;
  readonly author?: string;
  readonly editedAt?: string;
  readonly editedBy?: CoEditActorIdentity;
}

export interface ChannelBlockRevisionAuthor {
  kind: "user" | "agent" | "system";
  id: string;
  label?: string;
}

export interface ChannelBlockRevisionEntry {
  revision: number;
  kind: BlockRevisionKind;
  basedOnRevision: number | null;
  authors: readonly ChannelBlockRevisionAuthor[];
  body: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelBlockRevisionsPayload {
  blockId: string;
  channelId: string;
  currentVersion: number;
  recalledAt: string | null;
  revisions: readonly ChannelBlockRevisionEntry[];
}

export function normalizeUserActorId(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("user:") ? trimmed.slice("user:".length).trim() : trimmed;
}

function normalizeActorLabel(raw: string | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

/**
 * True when two `editedBy` descriptors identify the same human collaborator.
 * Used to keep a single pre-edit baseline across consecutive Yjs/save flushes
 * while a human is inserting an inline question or critique into someone else's block.
 */
export function isSameHumanEditor(
  a: CoEditActorIdentity | undefined,
  b: CoEditActorIdentity | undefined,
): boolean {
  if (!a || !b || a.kind !== "user" || b.kind !== "user") return false;
  const idA = normalizeUserActorId(a.userId || a.identityId);
  const idB = normalizeUserActorId(b.userId || b.identityId);
  if (idA && idB) return idA === idB;
  const labelA = normalizeActorLabel(a.label);
  const labelB = normalizeActorLabel(b.label);
  return Boolean(labelA && labelB && labelA === labelB);
}

/**
 * True when a block's latest edit was made by a human (`editedBy.kind === "user"`)
 * who is NOT the original creator of the block (e.g. a human inserting an inline
 * question into an Agent's block or another human's block).
 */
export function isPendingHumanCoEdit(block: CoEditBlockAuthorInfo): boolean {
  if (!block.editedAt || !block.editedBy) return false;
  if (block.editedBy.kind !== "user") return false;
  if (block.senderKind === "agent") return true;
  if (block.senderKind !== "user") return false;
  const senderUserId = normalizeUserActorId(block.senderId);
  const editorUserId = normalizeUserActorId(block.editedBy.userId || block.editedBy.identityId);
  if (senderUserId && editorUserId) return senderUserId !== editorUserId;
  const senderLabel = normalizeActorLabel(block.author);
  const editorLabel = normalizeActorLabel(block.editedBy.label);
  if (senderLabel && editorLabel) return senderLabel !== editorLabel;
  return false;
}

interface TextSpan {
  readonly start: number;
  readonly end: number;
}

interface IndexedLine {
  readonly text: string;
  readonly trimmed: string;
  readonly start: number;
  readonly end: number;
}

function trimNonWhitespaceSpan(source: string, start: number, end: number): TextSpan | null {
  let s = Math.max(0, start);
  let e = Math.min(source.length, end);
  while (s < e && /\s/u.test(source[s]!)) s += 1;
  while (e > s && /\s/u.test(source[e - 1]!)) e -= 1;
  return s < e ? { start: s, end: e } : null;
}

function splitIndexedLines(text: string, baseOffset: number): IndexedLine[] {
  const lines: IndexedLine[] = [];
  let cursor = 0;
  while (cursor <= text.length) {
    const nl = text.indexOf("\n", cursor);
    const end = nl < 0 ? text.length : nl;
    const lineText = text.slice(cursor, end);
    lines.push({
      text: lineText,
      trimmed: lineText.trim(),
      start: baseOffset + cursor,
      end: baseOffset + end,
    });
    if (nl < 0) break;
    cursor = nl + 1;
  }
  return lines;
}

/**
 * Computes UTF-16 surrogate-pair-safe common prefix and suffix lengths between
 * `before` and `after` in O(n) time.
 */
export function commonAffixLengths(
  before: string,
  after: string,
): { readonly prefix: number; readonly suffix: number } {
  const minLen = Math.min(before.length, after.length);
  let prefix = 0;
  while (prefix < minLen && before.charCodeAt(prefix) === after.charCodeAt(prefix)) {
    prefix += 1;
  }
  if (prefix > 0 && prefix < after.length) {
    const code = after.charCodeAt(prefix);
    if (code >= 0xdc00 && code <= 0xdfff) prefix -= 1;
  }

  let suffix = 0;
  const maxSuffix = minLen - prefix;
  while (
    suffix < maxSuffix &&
    before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)
  ) {
    suffix += 1;
  }
  if (suffix > 0 && after.length - suffix < after.length) {
    const code = after.charCodeAt(after.length - suffix);
    if (code >= 0xdc00 && code <= 0xdfff) suffix -= 1;
  }
  return { prefix, suffix };
}

function inlineInsertedSpan(prevLine: string, currLine: IndexedLine, fullBody: string): TextSpan | null {
  const { prefix, suffix } = commonAffixLengths(prevLine, currLine.text);
  const endInLine = currLine.text.length - suffix;
  if (endInLine <= prefix) return null;
  return trimNonWhitespaceSpan(fullBody, currLine.start + prefix, currLine.start + endInLine);
}

/**
 * Extracts exact raw Markdown `[start, end)` spans newly inserted or modified in
 * `currentBody` relative to `previousBody`, ignoring pure deletions and whitespace-only
 * Markdown canonicalization (such as blank lines added around lists by ProseMirror).
 */
export function extractCoEditInsertedRanges(
  previousBody: string | undefined,
  currentBody: string,
): TextSpan[] {
  if (!previousBody || !currentBody || previousBody === currentBody) return [];
  if (previousBody.trim().length === 0) return [];

  const { prefix, suffix } = commonAffixLengths(previousBody, currentBody);

  const currMidEnd = currentBody.length - suffix;
  const prevMidEnd = previousBody.length - suffix;
  if (currMidEnd <= prefix) return [];

  const prevMid = previousBody.slice(prefix, prevMidEnd);
  const currMid = currentBody.slice(prefix, currMidEnd);

  if (prevMid.length === 0) {
    const single = trimNonWhitespaceSpan(currentBody, prefix, currMidEnd);
    return single ? [single] : [];
  }

  const prevLines = splitIndexedLines(prevMid, prefix);
  const currLines = splitIndexedLines(currMid, prefix);

  if (prevLines.length * currLines.length > 160_000) {
    const fallback = trimNonWhitespaceSpan(currentBody, prefix, currMidEnd);
    return fallback ? [fallback] : [];
  }

  const prevNonEmpty = prevLines.filter((line) => line.trimmed.length > 0);
  const currNonEmpty = currLines.filter((line) => line.trimmed.length > 0);
  if (currNonEmpty.length === 0) return [];

  const n = prevNonEmpty.length;
  const m = currNonEmpty.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    const prevKey = prevNonEmpty[i]!.trimmed;
    for (let j = m - 1; j >= 0; j -= 1) {
      if (prevKey === currNonEmpty[j]!.trimmed) {
        row[j] = nextRow[j + 1]! + 1;
      } else {
        row[j] = nextRow[j]! >= row[j + 1]! ? nextRow[j]! : row[j + 1]!;
      }
    }
  }

  const anchors: Array<{ readonly prevIdx: number; readonly currIdx: number }> = [];
  let pi = 0;
  let cj = 0;
  while (pi < n && cj < m) {
    if (prevNonEmpty[pi]!.trimmed === currNonEmpty[cj]!.trimmed) {
      anchors.push({ prevIdx: pi, currIdx: cj });
      pi += 1;
      cj += 1;
    } else if (dp[pi + 1]![cj]! >= dp[pi]![cj + 1]!) {
      pi += 1;
    } else {
      cj += 1;
    }
  }
  anchors.push({ prevIdx: n, currIdx: m });

  const spans: TextSpan[] = [];
  let prevCursor = 0;
  let currCursor = 0;
  for (const anchor of anchors) {
    const prevGap = prevNonEmpty.slice(prevCursor, anchor.prevIdx);
    const currGap = currNonEmpty.slice(currCursor, anchor.currIdx);
    prevCursor = anchor.prevIdx + 1;
    currCursor = anchor.currIdx + 1;
    if (currGap.length === 0) continue;

    if (prevGap.length === 0) {
      for (const line of currGap) {
        const span = trimNonWhitespaceSpan(currentBody, line.start, line.end);
        if (span) spans.push(span);
      }
      continue;
    }

    const pairedCount = Math.min(prevGap.length, currGap.length);
    for (let k = 0; k < pairedCount; k += 1) {
      const span = inlineInsertedSpan(prevGap[k]!.text, currGap[k]!, currentBody);
      if (span) spans.push(span);
    }
    for (let k = pairedCount; k < currGap.length; k += 1) {
      const line = currGap[k]!;
      const span = trimNonWhitespaceSpan(currentBody, line.start, line.end);
      if (span) spans.push(span);
    }
  }

  return spans;
}

function walkRevisionBaseline(
  sorted: readonly ChannelBlockRevisionEntry[],
  latest: ChannelBlockRevisionEntry,
  shouldStepPast: (prev: ChannelBlockRevisionEntry) => boolean,
): ChannelBlockRevisionEntry | undefined {
  const byRevision = new Map(sorted.map((entry) => [entry.revision, entry]));
  let baseline: ChannelBlockRevisionEntry | undefined;
  let cursor: ChannelBlockRevisionEntry | undefined = latest;
  const visited = new Set<number>();

  while (cursor && !visited.has(cursor.revision)) {
    visited.add(cursor.revision);
    const prev: ChannelBlockRevisionEntry | undefined = cursor.basedOnRevision !== null
      ? byRevision.get(cursor.basedOnRevision)
      : sorted.find((entry) => entry.revision < cursor!.revision);
    if (!prev || prev.body === null) break;
    baseline = prev;
    if (!shouldStepPast(prev)) break;
    cursor = prev;
  }
  return baseline;
}

function revisionAuthoredByHuman(
  entry: ChannelBlockRevisionEntry,
  editor: CoEditActorIdentity,
): boolean {
  if (entry.kind !== "edit" || entry.authors.length === 0) return false;
  return entry.authors.every((author) =>
    isSameHumanEditor(
      { kind: author.kind, userId: author.id, identityId: author.id, label: author.label },
      editor,
    ),
  );
}

/**
 * Resolves the pre-streak baseline body before consecutive edits by `editedBy`
 * from `/revisions`, used to restore unreduced cross-author inline co-edit traces
 * after a page reload.
 */
export function resolveCoEditBaselineBody(
  payload: Pick<ChannelBlockRevisionsPayload, "revisions"> | null | undefined,
  currentBody: string,
  editedBy: CoEditActorIdentity | undefined,
): string | null {
  if (!editedBy || editedBy.kind !== "user") return null;
  if (!payload || !Array.isArray(payload.revisions) || payload.revisions.length === 0) return null;
  const sorted = [...payload.revisions].sort((a, b) => b.revision - a.revision);
  const latest = sorted[0];
  if (!latest || !revisionAuthoredByHuman(latest, editedBy)) return null;

  const baseline = walkRevisionBaseline(sorted, latest, (prev) => revisionAuthoredByHuman(prev, editedBy));

  if (!baseline || baseline.body === null || baseline.body === currentBody) return null;
  return baseline.body;
}
