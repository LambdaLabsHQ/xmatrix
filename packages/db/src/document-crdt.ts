import { PAGE_DOCUMENT_FRAGMENT, reanchorCommentSpan, type InlineCommentRange, type PageLinkAnchor } from "@xmatrix/protocol";
import {
  documentPassageTransform, markdownToPageDocSources, pageSchema, passageOfSourceRange, sourceRangeOfPassage, type TreePassage,
} from "@xmatrix/protocol/page-document";
import { absolutePositionToRelativePosition, initProseMirrorDoc, relativePositionToAbsolutePosition, updateYFragment } from "y-prosemirror";
import * as Y from "yjs";

type Source = ReturnType<typeof markdownToPageDocSources>;
type Bound = NonNullable<TreePassage["relative"]>;
export type TreeEdit = { from: number; to: number; insert: string; expected?: string };

function writeTree(fragment: Y.XmlFragment, target: Source["doc"]) {
  const doc = fragment.doc!;
  doc.transact(() => updateYFragment(doc, fragment, target, { mapping: new Map(), isOMark: new Map() }));
}

/** Only server-owned bytes ever enter this document. The raw Markdown is the
 * lossless interchange view. Its parser supplies source spans, not identities. */
export interface DocumentCrdt {
  source: Source;
  epoch: string;
  locate(relative: Bound): { range: InlineCommentRange; passage: TreePassage } | null;
  bind(passage: TreePassage): TreePassage;
  pinPrevious?(range: InlineCommentRange): TreePassage | undefined;
  pin(range: InlineCommentRange): TreePassage | undefined;
  encode(): Uint8Array;
  advance(next: string, edits?: readonly TreeEdit[]): DocumentCrdt;
}

export function openDocumentCrdt(markdown: string, state?: Uint8Array | null): DocumentCrdt {
  const source = markdownToPageDocSources(markdown);
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
  if (state?.length) Y.applyUpdate(doc, state);
  const meta = doc.getMap<string>("document");
  if (!meta.has("epoch")) {
    meta.set("epoch", crypto.randomUUID());
    writeTree(fragment, source.doc);
  }
  const epoch = meta.get("epoch")!;
  const tree = initProseMirrorDoc(fragment, pageSchema);
  if (!tree.doc.eq(source.doc)) {
    // An older writer can still commit during a rolling deployment. Never use
    // the stale lineage to interpret the new revision's numeric coordinates.
    if (state?.length) return openDocumentCrdt(markdown);
    throw new Error("Document import did not preserve the editor tree");
  }
  function position(pos: number) {
    return absolutePositionToRelativePosition(pos, fragment, tree.mapping);
  }
  function bind(passage: TreePassage): TreePassage {
    const left = position(passage.from);
    const right = position(passage.to);
    const at = Y.createAbsolutePositionFromRelativePosition(right, doc);
    const end = at?.type instanceof Y.XmlText && at.index > 0
      ? Y.createRelativePositionFromTypeIndex(at.type, at.index, -1) : right;
    return { ...passage, relative: {
      epoch, from: Y.relativePositionToJSON(left), to: Y.relativePositionToJSON(end),
    } };
  }
  function locate(relative: Bound) {
    if (relative.epoch !== epoch) return null;
    const absolute = (p: unknown) => relativePositionToAbsolutePosition(
      doc, fragment, Y.createRelativePositionFromJSON(p), tree.mapping,
    );
    const from = absolute(relative.from);
    const to = absolute(relative.to);
    if (from === null || to === null || from >= to) return null;
    const range = sourceRangeOfPassage(source, from, to);
    return range && { range, passage: { kind: "tree" as const, from, to, relative } };
  }
  return {
    source, epoch, locate, bind,
    encode: () => Y.encodeStateAsUpdate(doc),
    pin(range: InlineCommentRange) {
      const passage = passageOfSourceRange(source, range);
      return passage ? bind(passage) : undefined;
    },
    /** A position-bearing operation cuts the exact Yjs items first. A tree
     * reconciliation then applies marks, changed node types and block splits. */
    advance(next: string, edits: readonly TreeEdit[] = []) {
      const target = markdownToPageDocSources(next);
      // Pre-upgrade annotations are bound against the unmodified tree. Decode
      // it lazily only when a comment still lacks persistent endpoints.
      const original = state?.length ? state : Y.encodeStateAsUpdate(doc);
      let prior: DocumentCrdt | undefined;
      const spans = edits.filter(edit => edit.from >= 0 && edit.from <= edit.to && edit.to <= tree.doc.content.size
        && (edit.expected === undefined || tree.doc.textBetween(edit.from, edit.to) === edit.expected)).map(edit => ({
        edit, start: Y.createAbsolutePositionFromRelativePosition(position(edit.from), doc),
        end: Y.createAbsolutePositionFromRelativePosition(position(edit.to), doc),
      }));
      doc.transact(() => {
        for (const { edit, start, end } of spans.sort((a, b) => b.edit.from - a.edit.from)) {
          if (!start || !end || start.type !== end.type || !(start.type instanceof Y.XmlText)) continue;
          if (end.index > start.index) start.type.delete(start.index, end.index - start.index);
          if (edit.insert) start.type.insert(start.index, edit.insert);
        }
      });
      writeTree(fragment, target.doc);
      const result = openDocumentCrdt(next, Y.encodeStateAsUpdate(doc));
      result.pinPrevious = range => {
        prior ??= openDocumentCrdt(markdown, original);
        return prior.pin(range);
      };
      return result;
    },
  };
}


type Transaction = import("./contracts.js").DatabaseTransaction;
type FlowKey = { spaceId: string; channelId: string; blockId: string };

/** The channel revision lock always precedes a block lock. These bytes never
 * enter a message payload, browser history, agent export or public share. */
export async function flowDocumentInTx(tx: Transaction, key: FlowKey, body: string) {
  const [row] = await tx.query<{ crdt_state: Uint8Array | null }>({
    name: "document_crdt_lock_v1",
    text: `SELECT crdt_state FROM data.channel_document_blocks
      WHERE space_id=$1 AND channel_id=$2 AND block_id=$3 FOR UPDATE`,
    values: [key.spaceId, key.channelId, key.blockId], maxRows: 1,
  });
  return openDocumentCrdt(body, row?.crdt_state);
}

export async function saveFlowDocumentInTx(tx: Transaction, key: FlowKey, document: DocumentCrdt) {
  await tx.query({
    name: "document_crdt_save_v1",
    text: `UPDATE data.channel_document_blocks SET crdt_state=$4
      WHERE space_id=$1 AND channel_id=$2 AND block_id=$3 AND archived_at IS NULL`,
    values: [key.spaceId, key.channelId, key.blockId, document.encode()], maxRows: 0,
  });
}

export function sourceEdit(document: DocumentCrdt, start: number, end: number, insert: string) {
  if (start === end && insert && !insert.includes("\n")) {
    const at = document.source.sources.indexOf(start);
    const pos = at < 0 ? document.source.ends.lastIndexOf(start) + 1 : at;
    if (pos > 0) return { from: pos, to: pos, insert };
  }
  const selected = passageOfSourceRange(document.source, { start, end });
  if (!selected) return undefined;
  const { from, to } = selected;
  const bounds = sourceRangeOfPassage(document.source, from, to);
  return bounds?.start === start && bounds.end === end && !insert.includes("\n")
    ? { from, to, insert } : undefined;
}

/** A source-only rewrite can erase the only distinction between two equal
 * occurrences. Without item evidence, neither alignment can be preferred. */
export function ambiguousSplice(before: string, after: string, range: InlineCommentRange) {
  if (before.length === after.length) return false;
  const length = Math.min(before.length, after.length);
  let prefix = 0;
  let suffix = 0;
  while (prefix < length && before[prefix] === after[prefix]) prefix++;
  while (suffix < length && before.at(-1 - suffix) === after.at(-1 - suffix)) suffix++;
  return prefix + suffix > length && range.start < prefix + Math.max(0, before.length - after.length)
    && range.end > length - suffix;
}


export type RevisionChange = {
  previousBody: string; nextBody: string; document?: DocumentCrdt; exact?: boolean;
};

/** A surviving item owns its location. A collapsed pair cannot authorize a
 * quote match. Only an explicit replacement can carry an edited selection. */
export function passageTransition({ previousBody, nextBody, document, exact }: RevisionChange) {
  let projection: ReturnType<typeof documentPassageTransform> | undefined;
  return (range: InlineCommentRange, saved?: PageLinkAnchor["passage"]) => {
    if (saved?.kind === "detached" || range.end <= range.start) return null;
    if (!exact && ambiguousSplice(previousBody, nextBody, range)) return null;
    const relative = saved?.relative?.epoch === document?.epoch && saved?.relative
      ? saved.relative : document?.pinPrevious?.(range)?.relative;
    if (relative && document?.epoch === relative.epoch) {
      const current = document.locate(relative);
      if (current) {
        const { from, to } = current.passage;
        return { ...current, text: document.source.doc.textBetween(from, to, " ", " ").trim() };
      }
      if (exact) return null;
    }
    projection ??= documentPassageTransform(previousBody, nextBody);
    const mapped = projection(range, saved);
    if (mapped) {
      if (relative && document?.epoch === relative.epoch && mapped.preserved) return null;
      return { ...mapped, passage: document?.bind(mapped.passage) ?? mapped.passage };
    }
    if (mapped === null || saved) return null;
    // Older CLI selections sometimes include delimiters with no tree slot.
    const moved = reanchorCommentSpan({ previousBody, nextBody, range });
    return moved.range ? { range: moved.range, passage: document?.pin(moved.range), text: moved.quote } : null;
  };
}
