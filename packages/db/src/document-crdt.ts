import { PAGE_DOCUMENT_FRAGMENT, reanchorCommentSpan, type InlineCommentRange, type PageLinkAnchor } from "@xmatrix/protocol";
import {
  documentPassageTransform, editorOperationTransform, markdownToPageDocSources,
  pageSchema, passageOfSourceRange, sourceRangeOfPassage, type TreePassage,
} from "@xmatrix/protocol/page-document";
import { absolutePositionToRelativePosition, initProseMirrorDoc, relativePositionToAbsolutePosition, prosemirrorToYXmlFragment } from "y-prosemirror";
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
  const target = prosemirrorToYXmlFragment(next.doc, new Y.Doc().getXmlFragment(PAGE_DOCUMENT_FRAGMENT));
  for (const path of changes.added.slice().sort(pathOrder)) {
    const parent = parentAt(root, path);
    const index = path.at(-1)!;
    const node = parentAt(target, path)?.get(index);
    if (parent && index <= parent.length && node instanceof Y.XmlElement) parent.insert(index, [node.clone()]);
  }
}

/** Only server-owned bytes ever enter this document. The raw Markdown is the
 * lossless interchange view. Its parser supplies source spans, not identities. */
export interface DocumentCrdt {
  markdown: string;
  source: Source;
  epoch: string;
  locate(relative: Bound): { range: InlineCommentRange; passage: TreePassage } | null;
  move?: (range: InlineCommentRange, saved?: PageLinkAnchor["passage"]) => ReturnType<DocumentCrdt["locate"]> | undefined;
  bind(passage: TreePassage): TreePassage;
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
    prosemirrorToYXmlFragment(source.doc, fragment);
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
    const from = absolute(relative.from), to = absolute(relative.to);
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
      // Bind legacy ranges lazily against the original revision.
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
      prosemirrorToYXmlFragment(target.doc, fragment);
      const result = openDocumentCrdt(next, Y.encodeStateAsUpdate(doc));
      const replay = text.length === edits.length && editorOperationTransform(source, target, text);
      const previous = () => prior ??= openDocumentCrdt(markdown, original);
      let project: ReturnType<typeof documentPassageTransform> | undefined;
      result.move = (range, saved) => {
        if (range.end <= range.start || saved?.kind === "detached") return null;
        if (replay) {
          const moved = replay(range);
          if (moved === null) return null;
          const passage = moved && result.pin(moved);
          if (moved && passage) return { range: moved, passage };
        }
        // A snapshot reconciliation may reuse items by child index even
        // when their original content was deleted. Only operations prove
        // survival. All snapshot writers must project the previous range.
        if (edits.length) {
          const relative = saved?.relative ?? previous().pin(range)?.relative;
          const live = relative && result.locate(relative);
          if (live) {
            const endpoints = result.bind(live.passage).relative!;
            if (sameEndpoint(relative.from, endpoints.from) && sameEndpoint(relative.to, endpoints.to)) return live;
          }
        }
        project ??= documentPassageTransform(source, target);
        const moved = project(range, saved);
        if (!moved) return moved;
        const passage = result.bind(moved.passage);
        if (edits.length && (!moved.preserved || previous().locate(passage.relative!))) return null;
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

/** Locks and opens CRDT states for a set of edited blocks in one round trip. */
export async function flowDocumentsInTx(tx: Transaction, input: {
  spaceId: string; channelId: string; blocks: readonly { blockId: string; body: string }[];
}): Promise<Map<string, DocumentCrdt>> {
  const out = new Map<string, DocumentCrdt>();
  if (!input.blocks.length) return out;
  const blockIds = [...new Set(input.blocks.map(block => block.blockId))].sort((a, b) => a.localeCompare(b));
  const rows = await tx.query<{ block_id: string; crdt_state: Uint8Array | null }>({
    name: "document_crdt_lock_batch_v1",
    text: `SELECT block_id, crdt_state FROM data.channel_document_blocks
      WHERE space_id=$1 AND channel_id=$2 AND block_id=ANY($3::text[])
      ORDER BY block_id FOR UPDATE`,
    values: [input.spaceId, input.channelId, blockIds],
    maxRows: blockIds.length,
  });
  const stateById = new Map<string, Uint8Array | null>();
  for (const row of rows) stateById.set(String(row.block_id), row.crdt_state);
  for (const block of input.blocks) {
    out.set(block.blockId, openDocumentCrdt(block.body, stateById.get(block.blockId)));
  }
  return out;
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

/** Saves CRDT states for multiple edited blocks in one round trip. */
export async function saveFlowDocumentsInTx(tx: Transaction, input: {
  spaceId: string; channelId: string; entries: readonly { blockId: string; document: DocumentCrdt }[];
}): Promise<void> {
  if (!input.entries.length) return;
  if (input.entries.length === 1) {
    const entry = input.entries[0]!;
    await saveFlowDocumentInTx(tx, { spaceId: input.spaceId, channelId: input.channelId, blockId: entry.blockId }, entry.document);
    return;
  }
  const blockIds = input.entries.map(entry => entry.blockId);
  const states = input.entries.map(entry => Buffer.from(entry.document.encode()));
  const bodies = input.entries.map(entry => entry.document.markdown);
  const rows = await tx.query<{ block_id: string }>({
    name: "document_crdt_save_batch_v1",
    text: `WITH input_rows AS (
      SELECT block_id, crdt_state, body
      FROM unnest($3::text[], $4::bytea[], $5::text[]) AS t(block_id, crdt_state, body)
    ), saved AS (
      UPDATE data.channel_document_blocks b SET crdt_state = i.crdt_state
      FROM input_rows i
      WHERE b.space_id = $1 AND b.channel_id = $2 AND b.block_id = i.block_id
        AND b.archived_at IS NULL
      RETURNING b.block_id
    ), seeded AS (
      INSERT INTO data.channel_document_blocks
        (space_id,channel_id,block_id,position,legacy_sequence,block_kind,body,entity_version,
         author_kind,author_id,attachments_json,created_at,updated_at,crdt_state)
      SELECT m.space_id,m.channel_id,m.message_id,COALESCE(m.position,lpad(m.timeline_sequence::text,19,'0')),
        m.timeline_sequence,CASE WHEN m.message_kind='xmatrix.message.text' THEN 'prose' ELSE m.message_kind END,
        i.body,m.entity_version,m.author_kind,m.author_id,m.attachments_json,m.created_at,m.updated_at,i.crdt_state
      FROM input_rows i
      JOIN data.messages m
        ON m.space_id = $1 AND m.channel_id = $2 AND m.message_id = i.block_id
       AND m.container_kind = 'channel' AND m.recalled_at IS NULL AND m.deleted_at IS NULL
      WHERE NOT EXISTS (SELECT 1 FROM saved s WHERE s.block_id = i.block_id)
      ON CONFLICT DO NOTHING RETURNING block_id
    ) SELECT block_id FROM saved UNION ALL SELECT block_id FROM seeded`,
    values: [input.spaceId, input.channelId, blockIds, states, bodies],
    maxRows: input.entries.length,
  });
  if (rows.length !== input.entries.length) {
    throw new MessageAuthorityError("revision_conflict", 409, "Document carrier changed during save.");
  }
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
    if (insert.includes("\n")) continue;
    const { sources, ends } = document.source;
    const left = sources.indexOf(from), right = ends.lastIndexOf(to) + 1;
    const pos = left < 0 ? right : left;
    if (from === to && pos > 0) edits.push({ from: pos, to: pos, insert });
    else if (left >= 0 && right > left) edits.push({ from: left, to: right, insert });
  }
  return edits;
}

export type RevisionChange = {
  previousBody: string; nextBody: string; document?: DocumentCrdt;
};

export function passageTransition({ previousBody, nextBody, document }: RevisionChange) {
  const move = document?.move ?? documentPassageTransform(previousBody, nextBody);
  return (range: InlineCommentRange, saved?: PageLinkAnchor["passage"]) => {
    if (saved?.kind === "detached" || range.end <= range.start) return null;
    const result = move(range, saved);
    if (result) return { ...result, text: document
      ? document.source.doc.textBetween(result.passage.from, result.passage.to, " ", " ").trim()
      : nextBody.slice(result.range.start, result.range.end) };
    if (result === null || saved) return null;
    // Legacy CLI ranges may include delimiters without a tree position.
    const moved = reanchorCommentSpan({ previousBody, nextBody, range });
    return moved.range ? { range: moved.range, passage: document?.pin(moved.range), text: moved.quote } : null;
  };
}
