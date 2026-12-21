/** Draft IDs and legacy slots resolve only in their own attachment list.
 * Committed media uses the same immutable content identity across paragraphs. */
import { trimTrailingNewlines } from "@xmatrix/core-mbt";
import { parseMarkdown, channelMediaReference, parseChannelMedia, channelFileReference, parseChannelFile, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import type { Nodes } from "mdast";

export type MediaFile = { readonly id: string; readonly contentHash?: string; readonly mimeType?: string; readonly name?: string };

export function channelMediaHash(src: string): string | undefined {
  return (parseChannelMedia(src) ?? parseChannelFile(src))?.contentHash;
}

export function channelMediaUrl(file: MediaFile | undefined) {
  return file?.contentHash && file.mimeType
    ? channelMediaReference(file.contentHash, file.mimeType) : undefined;
}

export function documentFileReference(file: MediaFile) {
  return channelMediaUrl(file) ?? (file.contentHash && file.mimeType
    ? channelFileReference(file.contentHash, file.mimeType, file.name) : undefined);
}

export function documentMediaUrl(channelId: string | undefined, src: string) {
  if (!channelId) return;
  const media = parseChannelMedia(src);
  if (media) return WEB_PROXY_ROUTES.channel_document_media(channelId, media.file);
  const file = parseChannelFile(src);
  if (file) return WEB_PROXY_ROUTES.channel_document_file(channelId, file.file);
}

export function mediaPlace<T extends MediaFile>(files: readonly T[] | undefined, place: number | string, name?: string) {
  if (!files?.length) return;
  if (typeof place === "number") return files[place - 1];
  const hash = channelMediaHash(place);
  if (!hash) return files.find(file => file.id === place);
  // The same bytes can be attached under different names. Prefer the node's
  // own binding but keep resolving a content reference with edited alt text.
  return (name && files.find(file => file.contentHash === hash && file.name === name))
    || files.find(file => file.contentHash === hash);
}

export function shownInline(places: ReadonlySet<number | string> | undefined, file: MediaFile, index: number) {
  return places?.has(index + 1) || (!!file.contentHash && places?.has(file.contentHash));
}

/** A picture's line in a draft or a message: its name and what it points at. */
const PICTURE_LINE = /^!\[((?:[^\]\\\n]|\\.)*)\]\(attachment:([^\s()]+)\)$/u;

export type DraftPicture = { line: number; name: string; ref: string };

function pictureOfLine(line: string): { name: string; ref: string } | null {
  const match = PICTURE_LINE.exec(line);
  return match ? { name: match[1]!.replace(/\\([[\]\\])/gu, "$1"), ref: match[2]! } : null;
}

function visitImages(text: string, onImage: (node: Extract<Nodes, { type: "image" | "link" }>) => void, includeFiles = false) {
  const visit = (node: Nodes) => {
    if (node.type === "image" || (includeFiles && node.type === "link" && parseChannelFile(node.url))) onImage(node);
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
  return `![${name.replace(/\s+/gu, " ").replace(/[[\]\\]/gu, "\\$&")}](${channelMediaHash(ref) ? ref : `attachment:${ref}`})`;
}

/**
 * The draft as it is sent: each picture by its place among the message's attachments, a picture whose file is no
 * longer there dropped, and each row of pictures a paragraph of its own. Selections keep pointing at the same text.
 */
export function sentPictures<T extends { start: number; end: number }>(draft: { body: string; selections: T[] },
  placeOf: (ref: string) => number | string | undefined): { body: string; selections: T[] } {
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

export function unplacedAttachments<T extends MediaFile>(body: string, files: readonly T[]) {
  if (!files.length || !body.includes("](")) return files;
  const placed = new Set<number | string>();
  visitImages(body, ({ url }) => {
    const hash = channelMediaHash(url);
    if (hash) placed.add(hash);
    else if (/^attachment:[1-9][0-9]*$/u.test(url)) placed.add(Number(url.slice(11)));
  }, true);
  return files.filter((file, index) => !shownInline(placed, file, index));
}

/** Delete an inline attachment only if every occurrence in this source was selected.
 * Resolve legacy slots before joining paragraphs, while their original order is known. */
export function removedInlineAttachments(body: string, files: readonly MediaFile[], from: number, to: number) {
  const selected = new Set<string>();
  const kept = new Set<string>();
  if (files.length && body.includes("](")) visitImages(body, ({ url, position }) => {
    const slot = /^attachment:([1-9][0-9]*)$/u.exec(url);
    const file = slot ? files[Number(slot[1]) - 1] : channelMediaHash(url) ? mediaPlace(files, url) : undefined;
    if (!file) return;
    const inside = position?.start.offset !== undefined && position.end.offset !== undefined
      && position.start.offset >= from && position.end.offset <= to;
    (inside ? selected : kept).add(file.id);
  }, true);
  return [...selected].filter(id => !kept.has(id));
}

export function countUnplacedAttachments(body: string, attachments: number | readonly MediaFile[]): number {
  return unplacedAttachments(body, typeof attachments === "number"
    ? Array.from({ length: attachments }, () => ({ id: "" })) : attachments).length;
}

export function hasUnplacedAttachments(body: string, attachmentCount: number | readonly MediaFile[]): boolean {
  return countUnplacedAttachments(body, attachmentCount) > 0;
}

/** Only a media token is atomic. Code examples with the same spelling remain text. */
export function mediaEdge(body: string, offset: number, forward: boolean) {
  if (!body.includes("](")) return offset;
  let result = offset;
  visitImages(body, ({ position }) => {
    const start = position?.start.offset;
    const end = position?.end.offset;
    if (start !== undefined && end !== undefined && start < offset && offset < end) result = forward ? end : start;
  }, true);
  return result;
}
