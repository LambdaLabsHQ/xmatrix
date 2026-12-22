import { trimOuterChar } from "@xmatrix/core-mbt";
import {
  planPageBlockDiff,
  type IncomingPageBlock,
  type PageBlockKind,
  type StoredPageBlock,
} from "@xmatrix/db";
import {
  mergePageConverging,
  PAGE_DOCUMENT_FRAGMENT,
  reassemblePageMarkdownFromBlocks,
  splitPageMarkdownToBlocks,
  type PageMarkdownBlock,
} from "@xmatrix/protocol";
import {
  canonicalPageMarkdown,
  markdownToPageDoc,
  pageDocToMarkdown,
  pageSchema,
  preserveLiveEmptyParagraphs,
} from "@xmatrix/protocol/page-document";
import { updateYFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as Y from "yjs";

/**
 * Phase 3b-2 per-block `Y.Doc` sharding engine for `RelayPageSession`.
 *
 * Maintains one isolated `Y.Doc` per active block (`blockId`) of a
 * `storage_mode = 'blocks'` Page so that:
 *   - DO persistence (`block:<blockId>`) encodes and writes ONLY dirty blocks
 *     instead of re-encoding a monolithic whole-page Yjs blob on every edit;
 *   - Long pages never breach Cloudflare DO's 128 KiB per-key storage limit;
 *   - External single-block edits (e.g. Phase 4 `xmatrix block edit` or linked
 *     Channel edits) update or three-way merge ONLY the target block's `Y.Doc`
 *     without clobbering uncommitted human edits in neighboring blocks;
 *   - Existing whole-page Web/Mobile/Co-Writer Yjs clients remain 100%
 *     wire-compatible.
 */

export const BLOCK_SHARD_STORAGE_PREFIX = "block:";
export const BLOCK_SHARD_CHUNK_STORAGE_PREFIX = "blockChunk:";
export const BLOCK_MANIFEST_CHUNK_STORAGE_PREFIX = "manifestChunk:";
export const DEFAULT_MONOLITHIC_UPDATE_LIMIT_BYTES = 96 * 1024;
export const DOC_UPDATE_CHUNK_STORAGE_PREFIX = "docChunk:";
export const BASE_BODY_CHUNK_STORAGE_PREFIX = "baseBodyChunk:";
export const DOC_UPDATE_CHUNK_SIZE_BYTES = 64 * 1024;
export const MAX_INLINE_BLOCK_SHARD_BYTES = 64 * 1024;
export const MAX_INLINE_BLOCK_MANIFEST_BYTES = 32 * 1024;
const PENDING_SHARD_PREFIX = "pending:";

export function splitBytesIntoChunks(
  bytes: Uint8Array,
  chunkSize = DOC_UPDATE_CHUNK_SIZE_BYTES,
): Uint8Array[] {
  if (bytes.byteLength === 0) return [];
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
    chunks.push(bytes.slice(offset, Math.min(offset + chunkSize, bytes.byteLength)));
  }
  return chunks;
}

export function concatByteChunks(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export interface PageBlockShardMeta {
  blockId: string;
  entityVersion: number;
  contentHash: string;
  position: string;
  localSequence: number;
  headingSlug: string | null;
  blockKind: PageBlockKind;
}

export interface PersistedBlockShard extends PageBlockShardMeta {
  /** Committed baseline markdown for this block (used for block-level 3-way merge after DO hibernation). */
  baseBody: string;
  /** Yjs state update for this single block's `Y.Doc`. */
  update: Uint8Array;
}

export interface BlockShardManifest {
  order: string[];
  meta: Record<string, PageBlockShardMeta>;
}

export interface BlockShardPersistDelta {
  manifest: BlockShardManifest;
  dirtyShards: PersistedBlockShard[];
  removedBlockIds: string[];
}

export interface ExternalBlockEditInput {
  blockId: string;
  entityVersion: number;
  contentHash: string;
  body: string;
  authorLabel: string;
}

export interface ExternalBlockEditOutcome {
  applied: boolean;
  reason?: "unknown_block" | "stale_version" | "shards_out_of_sync";
  mergedBody?: string;
  hadConflict?: boolean;
  wholeMarkdown?: string;
}

export interface BlockShardPersistSnapshot {
  readonly delta: BlockShardPersistDelta;
  readonly shardGens: ReadonlyMap<string, number>;
}

interface LiveBlockShard {
  meta: PageBlockShardMeta;
  doc: Y.Doc;
  fragment: Y.XmlFragment;
  baseBody: string;
  currentBody: string;
  bodyHash: string;
  dirtyPersist: boolean;
  dirtyGen: number;
}

export function normalizeBlockBody(body: string): string {
  return trimOuterChar(body.replace(/\r\n?/gu, "\n"), "\n");
}

export function canonicalBlockBody(body: string): string {
  return normalizeBlockBody(canonicalPageMarkdown(body));
}

function fastBodyFingerprint(body: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < body.length; i++) {
    const code = body.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b) >>> 0;
  }
  return `f:${body.length}:${h1.toString(16)}:${h2.toString(16)}`;
}

export function writeShardFragment(fragment: Y.XmlFragment, body: string, origin: unknown): void {
  const doc = fragment.doc;
  if (!doc) return;
  const rawTarget = markdownToPageDoc(body);
  let target = rawTarget;
  if (fragment.length > 0) {
    const current = yXmlFragmentToProseMirrorRootNode(fragment, pageSchema);
    if (normalizeBlockBody(pageDocToMarkdown(current)) === normalizeBlockBody(pageDocToMarkdown(rawTarget))) {
      return;
    }
    target = preserveLiveEmptyParagraphs(current, rawTarget);
  }
  const meta = { mapping: new Map(), isOMark: new Map() };
  doc.transact(() => updateYFragment(doc, fragment, target, meta), origin);
}

export function readShardFragment(fragment: Y.XmlFragment): string {
  if (fragment.length === 0) return "";
  return normalizeBlockBody(pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema)));
}

function toIncomingBlock(block: PageMarkdownBlock): IncomingPageBlock {
  const body = normalizeBlockBody(block.body);
  const blockKind: PageBlockKind =
    block.nodeType === "heading" ? "heading" : block.nornKind !== null ? "program" : "prose";
  return {
    body,
    contentHash: fastBodyFingerprint(body),
    blockKind,
    headingSlug: block.headingSlug && block.headingSlug.length > 200
      ? block.headingSlug.slice(0, 200)
      : block.headingSlug,
    nornName: block.nornName,
  };
}

export class PageBlockShardStore {
  private readonly shards = new Map<string, LiveBlockShard>();
  private order: string[] = [];
  private readonly pendingRemoved = new Set<string>();
  private nextLocalSequence = 1;

  get size(): number {
    return this.shards.size;
  }

  get blockOrder(): readonly string[] {
    return this.order;
  }

  get dirtyPersistCount(): number {
    let count = 0;
    for (const shard of this.shards.values()) if (shard.dirtyPersist) count++;
    return count;
  }

  getShardBody(blockId: string): string | null {
    return this.shards.get(blockId)?.currentBody ?? null;
  }

  getShardMeta(blockId: string): PageBlockShardMeta | null {
    const shard = this.shards.get(blockId);
    return shard ? { ...shard.meta } : null;
  }

  /** Replace all in-memory shards from authoritative PostgreSQL active blocks. */
  seedFromBlocks(blocks: readonly StoredPageBlock[]): void {
    for (const existingId of this.shards.keys()) {
      this.pendingRemoved.add(existingId);
    }
    this.clearLiveShards();
    this.order = [];
    this.nextLocalSequence = 1;
    for (const block of blocks) {
      const body = normalizeBlockBody(block.body);
      const shard = this.createShard(
        {
          blockId: block.blockId,
          entityVersion: block.entityVersion,
          contentHash: block.contentHash,
          position: block.position,
          localSequence: block.localSequence,
          headingSlug: block.headingSlug,
          blockKind: block.blockKind,
        },
        body,
        body,
        true,
      );
      this.shards.set(block.blockId, shard);
      this.pendingRemoved.delete(block.blockId);
      this.order.push(block.blockId);
      if (block.localSequence >= this.nextLocalSequence) {
        this.nextLocalSequence = block.localSequence + 1;
      }
    }
  }

  /**
   * Restore per-block `Y.Doc` shards from DO storage (`manifest` + `block:<id>` records).
   * Returns `false` if any referenced shard is missing so the caller can fall back to PostgreSQL.
   */
  restoreFromPersisted(
    manifest: BlockShardManifest,
    persisted: ReadonlyMap<string, PersistedBlockShard>,
  ): boolean {
    if (!Array.isArray(manifest.order)) return false;
    const loaded: Array<{ id: string; record: PersistedBlockShard }> = [];
    for (const blockId of manifest.order) {
      const record = persisted.get(blockId);
      if (!record || !(record.update instanceof Uint8Array)) return false;
      loaded.push({ id: blockId, record });
    }
    this.clearLiveShards();
    this.pendingRemoved.clear();
    this.order = [];
    this.nextLocalSequence = 1;
    for (const { id, record } of loaded) {
      const doc = new Y.Doc();
      const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
      if (record.update.byteLength > 0) {
        Y.applyUpdate(doc, record.update, "load");
      }
      const currentBody = readShardFragment(fragment);
      const baseBody = normalizeBlockBody(record.baseBody);
      this.shards.set(id, {
        meta: {
          blockId: id,
          entityVersion: record.entityVersion,
          contentHash: record.contentHash,
          position: record.position,
          localSequence: record.localSequence,
          headingSlug: record.headingSlug,
          blockKind: record.blockKind,
        },
        doc,
        fragment,
        baseBody,
        currentBody,
        bodyHash: fastBodyFingerprint(currentBody),
        dirtyPersist: false,
        dirtyGen: 0,
      });
      this.order.push(id);
      if (record.localSequence >= this.nextLocalSequence) {
        this.nextLocalSequence = record.localSequence + 1;
      }
    }
    return true;
  }

  /** Reassemble canonical whole-page Markdown from ordered per-block `Y.Doc` shards. */
  reassembleMarkdown(): string {
    const ordered: Array<{ body: string }> = [];
    for (const id of this.order) {
      const shard = this.shards.get(id);
      if (shard) ordered.push({ body: shard.currentBody });
    }
    return canonicalPageMarkdown(reassemblePageMarkdownFromBlocks(ordered));
  }

  /**
   * Project a whole-page Markdown snapshot (from live human typing, Agent `submitEdit`,
   * or Co-Writer streaming) onto per-block `Y.Doc` shards. Only blocks whose content
   * changed execute a Yjs transaction and are marked dirty for DO persistence.
   */
  syncFromWholeMarkdown(
    markdown: string,
    origin: unknown,
  ): {
    changedBlockIds: string[];
    createdBlockIds: string[];
    removedBlockIds: string[];
    reordered: boolean;
  } | null {
    let split: PageMarkdownBlock[];
    try {
      split = splitPageMarkdownToBlocks(markdown);
    } catch {
      return null;
    }
    const reassembled = reassemblePageMarkdownFromBlocks(split);
    if (canonicalPageMarkdown(reassembled) !== canonicalPageMarkdown(markdown)) {
      return null;
    }

    const existing: StoredPageBlock[] = this.order
      .map((id) => this.shards.get(id))
      .filter((s): s is LiveBlockShard => s !== undefined)
      .map((s) => ({
        blockId: s.meta.blockId,
        position: s.meta.position,
        localSequence: s.meta.localSequence,
        headingSlug: s.meta.headingSlug,
        entityVersion: s.meta.entityVersion,
        blockKind: s.meta.blockKind,
        contentHash: s.bodyHash,
        body: s.currentBody,
      }));
    const incoming = split.map(toIncomingBlock);
    const plan = planPageBlockDiff(existing, incoming, () => `${PENDING_SHARD_PREFIX}${crypto.randomUUID()}`);

    const changedBlockIds: string[] = [];
    const createdBlockIds: string[] = [];

    for (const edited of plan.edited) {
      const shard = this.shards.get(edited.blockId);
      if (!shard) continue;
      writeShardFragment(shard.fragment, edited.body, origin);
      shard.currentBody = edited.body;
      shard.bodyHash = edited.contentHash;
      shard.meta.blockKind = edited.blockKind;
      shard.meta.position = edited.position;
      shard.meta.headingSlug = edited.headingSlug;
      shard.dirtyPersist = true;
      shard.dirtyGen += 1;
      changedBlockIds.push(edited.blockId);
    }

    for (const moved of plan.placementUpdates) {
      const shard = this.shards.get(moved.blockId);
      if (!shard) continue;
      shard.meta.position = moved.position;
      shard.meta.headingSlug = moved.headingSlug;
      shard.dirtyPersist = true;
      shard.dirtyGen += 1;
    }

    for (const created of plan.created) {
      const shard = this.createShard(
        {
          blockId: created.blockId,
          entityVersion: 1,
          contentHash: created.contentHash,
          position: created.position,
          localSequence: this.nextLocalSequence++,
          headingSlug: created.headingSlug,
          blockKind: created.blockKind,
        },
        "",
        created.body,
        true,
      );
      this.shards.set(created.blockId, shard);
      this.pendingRemoved.delete(created.blockId);
      createdBlockIds.push(created.blockId);
    }

    for (const removedId of plan.removedBlockIds) {
      const shard = this.shards.get(removedId);
      if (shard) {
        shard.doc.destroy();
        this.shards.delete(removedId);
        this.pendingRemoved.add(removedId);
      }
    }

    const nextOrder = plan.orderedBlocks.map((entry) => entry.blockId);
    const reordered =
      nextOrder.length !== this.order.length ||
      nextOrder.some((id, idx) => this.order[idx] !== id);
    this.order = nextOrder;

    return {
      changedBlockIds,
      createdBlockIds,
      removedBlockIds: plan.removedBlockIds,
      reordered,
    };
  }

  /**
   * Reconcile in-memory shards against authoritative PostgreSQL `StoredPageBlock[]`
   * right after a `storage_mode = 'blocks'` commit, promoting `pending:*` shard IDs
   * to their committed `blockId`s while preserving each block's `Y.Doc` identity.
   */
  reconcileCommittedBlocks(committed: readonly StoredPageBlock[]): void {
    const nextShards = new Map<string, LiveBlockShard>();
    const nextOrder: string[] = [];
    const consumedOldIds = new Set<string>();
    const pendingByHash = new Map<string, LiveBlockShard[]>();

    for (const [id, shard] of this.shards) {
      if (id.startsWith(PENDING_SHARD_PREFIX)) {
        const list = pendingByHash.get(shard.bodyHash) ?? [];
        list.push(shard);
        pendingByHash.set(shard.bodyHash, list);
      }
    }

    for (const block of committed) {
      const body = normalizeBlockBody(block.body);
      const bodyHash = fastBodyFingerprint(body);
      let shard = this.shards.get(block.blockId);
      let promotedFromPending = false;
      if (!shard) {
        const pendingQueue = pendingByHash.get(bodyHash);
        const pending = pendingQueue?.shift();
        if (pending) {
          consumedOldIds.add(pending.meta.blockId);
          this.pendingRemoved.add(pending.meta.blockId);
          shard = pending;
          promotedFromPending = true;
        }
      } else {
        consumedOldIds.add(block.blockId);
      }

      if (shard) {
        const metaChanged =
          promotedFromPending ||
          shard.meta.entityVersion !== block.entityVersion ||
          shard.meta.contentHash !== block.contentHash ||
          shard.meta.position !== block.position ||
          shard.meta.headingSlug !== block.headingSlug ||
          shard.baseBody !== body;
        if (shard.currentBody !== body) {
          writeShardFragment(shard.fragment, body, "commit-reconcile");
          shard.currentBody = body;
          shard.bodyHash = bodyHash;
        }
        shard.baseBody = body;
        shard.meta = {
          blockId: block.blockId,
          entityVersion: block.entityVersion,
          contentHash: block.contentHash,
          position: block.position,
          localSequence: block.localSequence,
          headingSlug: block.headingSlug,
          blockKind: block.blockKind,
        };
        if (metaChanged) {
          shard.dirtyPersist = true;
          shard.dirtyGen += 1;
        }
        nextShards.set(block.blockId, shard);
      } else {
        nextShards.set(
          block.blockId,
          this.createShard(
            {
              blockId: block.blockId,
              entityVersion: block.entityVersion,
              contentHash: block.contentHash,
              position: block.position,
              localSequence: block.localSequence,
              headingSlug: block.headingSlug,
              blockKind: block.blockKind,
            },
            body,
            body,
            true,
          ),
        );
      }
      this.pendingRemoved.delete(block.blockId);
      nextOrder.push(block.blockId);
      if (block.localSequence >= this.nextLocalSequence) {
        this.nextLocalSequence = block.localSequence + 1;
      }
    }

    for (const [oldId, shard] of this.shards) {
      if (!consumedOldIds.has(oldId)) {
        shard.doc.destroy();
        this.pendingRemoved.add(oldId);
      }
    }
    this.shards.clear();
    for (const [id, shard] of nextShards) this.shards.set(id, shard);
    this.order = nextOrder;
  }

  /**
   * Apply a single-block external edit (e.g. Phase 4 `xmatrix block edit` or
   * Channel-originated edit) directly to the target block's `Y.Doc` shard.
   * Unrelated blocks with uncommitted human edits remain completely untouched.
   */
  applyExternalBlockEdit(input: ExternalBlockEditInput): ExternalBlockEditOutcome {
    const shard = this.shards.get(input.blockId);
    if (!shard) return { applied: false, reason: "unknown_block" };
    if (input.entityVersion <= shard.meta.entityVersion) {
      return { applied: false, reason: "stale_version" };
    }
    const incomingBody = normalizeBlockBody(input.body);
    let mergedBody = incomingBody;
    const hasLiveDivergence =
      shard.currentBody !== shard.baseBody
      && shard.currentBody !== canonicalBlockBody(shard.baseBody);
    if (hasLiveDivergence) {
      const merged = mergePageConverging(
        `${shard.baseBody}\n`,
        `${shard.currentBody}\n`,
        `${incomingBody}\n`,
        "ours",
      );
      mergedBody = normalizeBlockBody(merged.text);
    }
    writeShardFragment(shard.fragment, mergedBody, "external-block");
    shard.baseBody = incomingBody;
    shard.currentBody = mergedBody;
    shard.bodyHash = fastBodyFingerprint(mergedBody);
    shard.meta.entityVersion = input.entityVersion;
    shard.meta.contentHash = input.contentHash;
    shard.dirtyPersist = true;
    shard.dirtyGen += 1;
    return {
      applied: true,
      mergedBody,
      hadConflict: false,
      wholeMarkdown: this.reassembleMarkdown(),
    };
  }

  /** Build the current compact manifest (without Yjs payloads). */
  snapshotManifest(): BlockShardManifest {
    const meta: Record<string, PageBlockShardMeta> = {};
    for (const id of this.order) {
      const shard = this.shards.get(id);
      if (shard) meta[id] = { ...shard.meta };
    }
    return { order: [...this.order], meta };
  }

  /**
   * Snapshot dirty per-block `Y.Doc` updates WITHOUT clearing dirty flags until
   * `ackPersistDelta()` confirms DO storage succeeded (Phase 3 durability).
   */
  peekPersistDelta(): BlockShardPersistSnapshot {
    const dirtyShards: PersistedBlockShard[] = [];
    const shardGens = new Map<string, number>();
    for (const id of this.order) {
      const shard = this.shards.get(id);
      if (!shard || !shard.dirtyPersist) continue;
      dirtyShards.push({
        ...shard.meta,
        baseBody: shard.baseBody,
        update: Y.encodeStateAsUpdate(shard.doc),
      });
      shardGens.set(id, shard.dirtyGen);
    }
    const removedBlockIds = [...this.pendingRemoved];
    return {
      delta: {
        manifest: this.snapshotManifest(),
        dirtyShards,
        removedBlockIds,
      },
      shardGens,
    };
  }

  /** Clear dirty flags ONLY for shards that did not advance during async persistence. */
  ackPersistDelta(snapshot: BlockShardPersistSnapshot): void {
    for (const [id, gen] of snapshot.shardGens.entries()) {
      const shard = this.shards.get(id);
      if (shard && shard.dirtyGen === gen) {
        shard.dirtyPersist = false;
      }
    }
    for (const id of snapshot.delta.removedBlockIds) {
      this.pendingRemoved.delete(id);
    }
  }

  /**
   * Drain ONLY dirty per-block `Y.Doc` updates and removed block IDs for
   * incremental DO storage persistence (`block:<blockId>`).
   */
  takePersistDelta(): BlockShardPersistDelta {
    const snapshot = this.peekPersistDelta();
    this.ackPersistDelta(snapshot);
    return snapshot.delta;
  }

  destroy(): void {
    this.clearLiveShards();
    this.order = [];
    this.pendingRemoved.clear();
  }

  private createShard(
    meta: PageBlockShardMeta,
    baseBody: string,
    currentBody: string,
    dirtyPersist: boolean,
  ): LiveBlockShard {
    const doc = new Y.Doc();
    const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
    if (currentBody.length > 0) {
      writeShardFragment(fragment, currentBody, "load");
    }
    return {
      meta,
      doc,
      fragment,
      baseBody,
      currentBody,
      bodyHash: fastBodyFingerprint(currentBody),
      dirtyPersist,
      dirtyGen: dirtyPersist ? 1 : 0,
    };
  }

  private clearLiveShards(): void {
    for (const shard of this.shards.values()) shard.doc.destroy();
    this.shards.clear();
  }
}
