/**
 * Pictures are blocks of what is written (Daniel 2026-11-03: 图片嵌在正文里，有顺序，可以多个，一行可以多个). In a
 * draft each picture is a line `![name](attachment:<id>)` naming the composer's attachment; pictures on adjacent
 * lines are one row. Sending writes each as the message's own attachment by its place among them
 * (`attachment:1` is the first), so the words need no rewriting once uploads land, and leaves a blank line
 * around each row so it is its own paragraph. A message draws the pictures it names where they were put; any
 * attachment it does not name stays under its words, as every attachment did before.
 */

import { trimTrailingNewlines } from "@xmatrix/core-mbt";
import { parseMarkdown } from "@xmatrix/protocol";
import type { Nodes } from "mdast";

/** A picture's line in a draft or a message: its name and what it points at. */
const PICTURE_LINE = /^!\[((?:[^\]\\\n]|\\.)*)\]\(attachment:([^\s()]+)\)$/u;

export type DraftPicture = { line: number; name: string; ref: string };

function pictureOfLine(line: string): { name: string; ref: string } | null {
  const match = PICTURE_LINE.exec(line);
  return match ? { name: match[1]!.replace(/\\([[\]\\])/gu, "$1"), ref: match[2]! } : null;
}

function visitImages(text: string, onImage: (node: Extract<Nodes, { type: "image" }>) => void) {
  const visit = (node: Nodes) => {
    if (node.type === "image") onImage(node);
    if ("children" in node) for (const child of node.children) visit(child);
  };
  visit(parseMarkdown(text));
}

/** On unmount only discard images whose upload cannot finish. Keep literal
 * examples, committed images and every other part of the original Markdown. */
export function withoutPendingPictures(text: string, pending: ReadonlyMap<string, unknown>): string {
  if (!pending.size || !text.includes("](attachment:")) return text;
  const kept: string[] = [];
  let cursor = 0;
  visitImages(text, ({ url, position }) => {
    if (!url.startsWith("attachment:") || !pending.has(url.slice("attachment:".length))) return;
    const start = position?.start.offset;
    const end = position?.end.offset;
    if (start === undefined || end === undefined) return;
    kept.push(text.slice(cursor, start));
    cursor = end;
  });
  if (!cursor) return text;
  kept.push(text.slice(cursor));
  return kept.join("").replace(/\n{3,}/gu, "\n\n").trim();
}

/** The pictures a draft holds, by line (one or more attachment pictures on a picture-only line). */
export function draftPictures(text: string): DraftPicture[] {
  if (!text.includes("](attachment:")) return [];
  const lines = text.split("\n");
  const candidatesByLine = new Map<number, Array<{ startCol: number; endCol: number; name: string; ref: string }>>();
  visitImages(text, ({ position }) => {
    if (!position) return;
    const { start, end } = position;
    if (end.line !== start.line) return;
    const lineIdx = start.line - 1;
    const line = lines[lineIdx];
    if (line === undefined) return;
    const raw = line.slice(start.column - 1, end.column - 1);
    const picture = pictureOfLine(raw);
    if (!picture) return;
    const entry = { startCol: start.column - 1, endCol: end.column - 1, ...picture };
    const list = candidatesByLine.get(lineIdx);
    if (list) list.push(entry);
    else candidatesByLine.set(lineIdx, [entry]);
  });
  const pictures: DraftPicture[] = [];
  for (const [lineIdx, entries] of candidatesByLine) {
    const line = lines[lineIdx]!;
    // Only whole-line picture rows (one or more pictures separated only by spaces) are editable blocks.
    if (entries.length === 0 || entries[0]!.startCol !== 0 || entries.at(-1)!.endCol !== line.length) continue;
    let cursor = 0;
    let onlyPictures = true;
    for (const entry of entries) {
      if (entry.startCol < cursor || !/^[ \t]*$/u.test(line.slice(cursor, entry.startCol))) {
        onlyPictures = false;
        break;
      }
      cursor = entry.endCol;
    }
    if (!onlyPictures) continue;
    for (const entry of entries) {
      pictures.push({ line: lineIdx, name: entry.name, ref: entry.ref });
    }
  }
  return pictures;
}

export function pictureLine(name: string, ref: string): string {
  return `![${name.replace(/\s+/gu, " ").replace(/[[\]\\]/gu, "\\$&")}](attachment:${ref})`;
}

/**
 * The draft as it is sent: each picture by its place among the message's attachments, a picture whose file is no
 * longer there dropped, and each row of pictures a paragraph of its own. Selections keep pointing at the same text.
 */
export function sentPictures<T extends { start: number; end: number }>(draft: { body: string; selections: T[] },
  placeOf: (ref: string) => number | undefined): { body: string; selections: T[] } {
  if (!draft.body.includes("](attachment:")) return draft;
  const lines = draft.body.split("\n");
  const picturesByLine = new Map<number, DraftPicture[]>();
  for (const picture of draftPictures(draft.body)) {
    const list = picturesByLine.get(picture.line);
    if (list) list.push(picture);
    else picturesByLine.set(picture.line, [picture]);
  }
  const out: string[] = [];
  const moved: { from: number; to: number; delta: number }[] = [];
  let source = 0;
  let written = 0;
  let previous: "picture" | "text" | "blank" | null = null;
  for (const [index, line] of lines.entries()) {
    const linePictures = picturesByLine.get(index);
    const placed = linePictures
      ? linePictures.flatMap((picture) => {
          const place = placeOf(picture.ref);
          return place ? [pictureLine(picture.name, String(place))] : [];
        })
      : null;
    const kind = placed ? (placed.length > 0 ? "picture" : null) : line.trim() ? "text" : "blank";
    if (kind) {
      // A row and the words beside it are separate paragraphs.
      if (previous && previous !== "blank" && kind !== "blank" && (previous === "picture") !== (kind === "picture")) {
        out.push("");
        written += 1;
      }
      const next = kind === "picture" ? placed!.join("") : line;
      moved.push({ from: source, to: source + line.length, delta: written - source });
      out.push(next);
      written += next.length + 1;
      previous = kind;
    }
    source += line.length + 1;
  }
  const shift = (offset: number) => {
    const span = moved.find((entry) => offset >= entry.from && offset <= entry.to);
    return offset + (span?.delta ?? 0);
  };
  // The line left to write on after the last pictures is not part of the message.
  return { body: trimTrailingNewlines(out.join("\n")), selections: draft.selections.map((selection) =>
    ({ ...selection, start: shift(selection.start), end: shift(selection.end) })) };
}

/**
 * Counts how many of a message's `1..attachmentCount` slots are NOT referenced
 * inline as `![...](attachment:<N>)` inside `body` (i.e. rendered below the
 * message prose as unplaced attachments).
 */
export function countUnplacedAttachments(body: string, attachmentCount: number): number {
  if (attachmentCount <= 0) return 0;
  if (!body.includes("](attachment:")) return attachmentCount;
  const placed = new Set<number>();
  visitImages(body, ({ url }) => {
    if (!url.startsWith("attachment:")) return;
    const ref = url.slice("attachment:".length);
    if (!/^[1-9][0-9]*$/u.test(ref)) return;
    const idx = Number(ref);
    if (idx >= 1 && idx <= attachmentCount) placed.add(idx);
  });
  return Math.max(0, attachmentCount - placed.size);
}

/** True when at least one attachment is not placed inline inside `body`. */
export function hasUnplacedAttachments(body: string, attachmentCount: number): boolean {
  return countUnplacedAttachments(body, attachmentCount) > 0;
}
