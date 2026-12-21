import { PAGE_DOCUMENT_FRAGMENT, reanchorCommentSpan, type InlineCommentRange, type PageLinkAnchor } from "@xmatrix/protocol";
import {
  ambiguousSplice, documentPassageTransform, editorOperationTransform, markdownToPageDocSources,
  pageSchema, passageOfSourceRange, retainedInlinePassage, sourceRangeOfPassage, type TreePassage,
} from "@xmatrix/protocol/page-document";
import { absolutePositionToRelativePosition, initProseMirrorDoc, relativePositionToAbsolutePosition, updateYFragment } from "y-prosemirror";
import * as Y from "yjs";
import { MessageAuthorityError } from "./message-authority-error.js";

type Source = ReturnType<typeof markdownToPageDocSources>;
type Bound = NonNullable<TreePassage["relative"]>;
type TextEdit = { from: number; to: number; insert: string; expected?: string };
type StructureEdit = { removed: number[][]; added: number[][] };
export type TreeEdit = TextEdit | StructureEdit;

function sameEndpoint(a: Bound["from"], b: Bound["from"]) {
  return Y.compareRelativePositions(Y.createRelativePositionFromJSON(a), Y.createRelativePositionFromJSON(b));
}

function parentAt(root: Y.XmlFragment, path: number[]) {
  let parent = root;
  for (const index of path.slice(0, -1)) {
    const child = parent.get(index);
    if (!(child instanceof Y.XmlElement)) return undefined;
    parent = child;
  }
  return parent;
}

function pathOrder(a: number[], b: number[]) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i]! - b[i]!;
  }
  return a.length - b.length;
}

function applyStructure(root: Y.XmlFragment, next: Source, changes: StructureEdit) {
  for (const path of changes.removed.slice().sort(pathOrder).reverse()) {
    const parent = parentAt(root, path);
    const index = path.at(-1)!;
    if (parent?.get(index) instanceof Y.XmlElement) parent.delete(index, 1);
  }
  if (!changes.added.length) return;
  const target = new Y.Doc().getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
  writeTree(target, next.doc);
  for (const path of changes.added.slice().sort(pathOrder)) {
    const parent = parentAt(root, path);
    const index = path.at(-1)!;
    const node = parentAt(target, path)?.get(index);
    if (parent && index <= parent.length && node instanceof Y.XmlElement) parent.insert(index, [node.clone()]);
  }
}

function writeTree(fragment: Y.XmlFragment, target: Source["doc"]) {
  const doc = fragment.doc!;
  doc.transact(() => updateYFragment(doc, fragment, target, { mapping: new Map(), isOMark: new Map() }));
}

/** Only server-owned bytes ever enter this document. The raw Markdown is the
 * lossless interchange view. Its parser supplies source spans, not identities. */
export interface DocumentCrdt {
  markdown: string;
  source: Source;
  epoch: string;
  locate(relative: Bound): { range: InlineCommentRange; passage: TreePassage } | null;
  locatePrevious?(relative: Bound): ReturnType<DocumentCrdt["locate"]> | "ambiguous";
  bind(passage: TreePassage): TreePassage;
  operationRange?: ReturnType<typeof editorOperationTransform>;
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
    markdown, source, epoch, locate, bind,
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
      const text = edits.filter((edit): edit is TextEdit => "from" in edit);
      const spans = text.filter(edit => edit.from >= 0 && edit.from <= edit.to && edit.to <= tree.doc.content.size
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
        const structural = edits.filter((edit): edit is StructureEdit => "removed" in edit);
        if (structural.length) applyStructure(fragment, target, {
          removed: structural.flatMap(edit => edit.removed), added: structural.flatMap(edit => edit.added),
        });
      });
      writeTree(fragment, target.doc);
      const result = openDocumentCrdt(next, Y.encodeStateAsUpdate(doc));
      if (text.length === edits.length) result.operationRange = editorOperationTransform(source, target, text);
      const previous = () => prior ??= openDocumentCrdt(markdown, original);
      result.pinPrevious = range => previous().pin(range);
      let transfer: ReturnType<typeof retainedInlinePassage> | undefined;
      result.locatePrevious = relative => {
        const current = result.locate(relative);
        // Relative positions can resolve beside a tombstone. Re-bind both
        // ends to distinguish surviving items from their former neighbours.
        if (current) {
          const endpoints = result.bind(current.passage).relative!;
          if (sameEndpoint(relative.from, endpoints.from) && sameEndpoint(relative.to, endpoints.to)) return current;
        }
        const old = previous().locate(relative);
        if (!old) return current;
        transfer ??= retainedInlinePassage(source, target);
        const moved = transfer(old.passage);
        if (moved === "ambiguous") return moved;
        if (!moved) return current;
        const passage = result.bind(moved.passage);
        // A surviving sibling already has an identity in the original tree.
        // Never adopt it when the selected occurrence itself was removed.
        if (!passage.relative || previous().locate(passage.relative)) return current;
        return { range: moved.range, passage };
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
  const rows = await tx.query({
    name: "document_crdt_save_v2",
    text: `WITH saved AS (
      UPDATE data.channel_document_blocks SET crdt_state=$4
      WHERE space_id=$1 AND channel_id=$2 AND block_id=$3 AND archived_at IS NULL
      RETURNING block_id
    ), seeded AS (
      INSERT INTO data.channel_document_blocks
        (space_id,channel_id,block_id,position,legacy_sequence,block_kind,body,entity_version,
         author_kind,author_id,attachments_json,created_at,updated_at,crdt_state)
      SELECT m.space_id,m.channel_id,m.message_id,COALESCE(m.position,lpad(m.timeline_sequence::text,19,'0')),
        m.timeline_sequence,CASE WHEN m.message_kind='xmatrix.message.text' THEN 'prose' ELSE m.message_kind END,
        $5,m.entity_version,m.author_kind,m.author_id,m.attachments_json,m.created_at,m.updated_at,$4
      FROM data.messages m WHERE m.space_id=$1 AND m.channel_id=$2 AND m.message_id=$3
        AND m.container_kind='channel' AND m.recalled_at IS NULL AND m.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM saved)
      ON CONFLICT DO NOTHING RETURNING block_id
    ) SELECT block_id FROM saved UNION ALL SELECT block_id FROM seeded`,
    values: [key.spaceId, key.channelId, key.blockId, document.encode(), document.markdown], maxRows: 1,
  });
  if (!rows.length) throw new MessageAuthorityError("revision_conflict", 409, "Document carrier changed during save.");
}

/** A range covering complete siblings includes their invisible delimiters.
 * Address the highest covered subtree in the same child order as XmlFragment.
 * Descent stops at textblocks, whose marks can split a single XmlText. */
function coveredSubtrees(source: Source, start: number, end: number) {
  const paths: number[][] = [];
  function visit(parent: Source["doc"], base: number, path: number[]) {
    parent.forEach((child, offset, index) => {
      const from = base + offset;
      const range = sourceRangeOfPassage(source, from, from + child.nodeSize);
      if (!range || range.end <= start || range.start >= end) return;
      if (range.start >= start && range.end <= end) paths.push([...path, index]);
      else if (!child.isTextblock && !child.isLeaf) visit(child, from + 1, [...path, index]);
    });
  }
  visit(source.doc, 0, []);
  return paths;
}

/** Each input range addresses the original text. Removed nodes belong to
 * that tree, while inserted paths must address the single final tree. */
export function sourceEdits(document: DocumentCrdt, nextMarkdown: string,
  changes: readonly { from: number; to: number; insert: string }[]): TreeEdit[] {
  let delta = 0;
  let target: Source | undefined;
  const edits: TreeEdit[] = [];
  for (const { from, to, insert } of changes.slice().sort((a, b) => a.from - b.from || a.to - b.to)) {
    const at = from + delta;
    delta += insert.length - (to - from);
    if (!insert && document.markdown.slice(from, to).includes("\n")) {
      const removed = coveredSubtrees(document.source, from, to);
      if (removed.length) {
        edits.push({ removed, added: [] });
        continue;
      }
    }
    if (from === to && insert.includes("\n") && nextMarkdown.slice(at, at + insert.length) === insert) {
      target ??= markdownToPageDocSources(nextMarkdown);
      const added = coveredSubtrees(target, at, at + insert.length);
      if (added.length) edits.push({ removed: [], added });
      continue;
    }
    const edit = textEdit(document, from, to, insert);
    if (edit) edits.push(edit);
  }
  return edits;
}

function textEdit(document: DocumentCrdt, start: number, end: number, insert: string): TextEdit | undefined {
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

export type RevisionChange = {
  previousBody: string; nextBody: string; document?: DocumentCrdt; exact?: boolean;
};

/** A surviving item owns its location. A collapsed pair cannot authorize a
 * quote match. Only an explicit replacement can carry an edited selection. */
export function passageTransition({ previousBody, nextBody, document, exact }: RevisionChange) {
  let projection: ReturnType<typeof documentPassageTransform> | undefined;
  return (range: InlineCommentRange, saved?: PageLinkAnchor["passage"]) => {
    if (saved?.kind === "detached" || range.end <= range.start) return null;
    const operation = document?.operationRange?.(range);
    if (operation === null) return null;
    if (operation && document) {
      const passage = document.pin(operation);
      if (passage) return { range: operation, passage,
        text: document.source.doc.textBetween(passage.from, passage.to, " ", " ").trim() };
    }
    if (!exact && ambiguousSplice(previousBody, nextBody, range)) return null;
    const relative = saved?.relative?.epoch === document?.epoch && saved?.relative
      ? saved.relative : document?.pinPrevious?.(range)?.relative;
    if (relative && document?.epoch === relative.epoch) {
      const current = (document.locatePrevious ?? document.locate)(relative);
      if (current === "ambiguous") return null;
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
