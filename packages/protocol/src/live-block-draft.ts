import {
  liveDraftValidAnchors,
  liveDraftValidOffsets,
  liveDraftValidTimestamps,
} from "@xmatrix/core-mbt";
import { asRecord, bool, decodeRecord, lit, oneOf, opt, str } from "./codec.js";
import { hasControlCharacter } from "./field-validation.js";

/** Soft expiry for transient Human live block drafts without keystroke/heartbeat refresh. */
export const LIVE_BLOCK_DRAFT_TTL_MS = 15_000;
/** Maximum UTF-8 byte size of a transient live block draft body (matches committed message limit). */
export const LIVE_BLOCK_DRAFT_MAX_BODY_BYTES = 64 * 1024;
export const LIVE_BLOCK_DRAFT_MODES = ["edit", "insert"] as const;
export type LiveBlockDraftMode = (typeof LIVE_BLOCK_DRAFT_MODES)[number];

const DRAFT_ID_MAX_CHARS = 200;
const BLOCK_ID_MAX_CHARS = 300;
const ACTOR_NAME_MAX_CHARS = 120;

/** Authenticated Human authoring a live transient block draft; always Hub-stamped. */
export interface LiveBlockDraftActor {
  kind: "user";
  id: string;
  name?: string;
}

/**
 * Client-supplied fields of a real-time Channel block typing frame (`user_live_block_draft`).
 * Transient only: never written to PostgreSQL and never wakes Agent Instances.
 */
export interface LiveBlockDraftInput {
  /** Stable id for this draft stream (per actor within the Channel). */
  draftId: string;
  /** `"edit"` modifies an existing committed block; `"insert"` drafts a new block in place. */
  mode: LiveBlockDraftMode;
  /** Target committed block id when `mode === "edit"`. Forbidden when `mode === "insert"`. */
  blockId?: string;
  /** Preceding committed block id when `mode === "insert"`. Mutually exclusive with `underBlockId`. */
  afterBlockId?: string;
  /** Parent committed block id when `mode === "insert"`. Mutually exclusive with `afterBlockId`. */
  underBlockId?: string;
  /** Full transient draft body currently being edited (UTF-8 <= 64 KiB). */
  body: string;
  /** Caret UTF-16 code unit offset inside `body` (`0 <= caretOffset <= body.length`). */
  caretOffset: number;
  /** Optional selection start UTF-16 offset (`0 <= selectionStart <= selectionEnd <= body.length`). */
  selectionStart?: number;
  /** Optional selection end UTF-16 offset; must be provided together with `selectionStart`. */
  selectionEnd?: number;
  /** `true` while actively typing; `false` clears/dismisses this draft immediately. */
  active: boolean;
}

/**
 * Hub-relayed transient live block draft (`channel_live_block_draft`) delivered to watching
 * Human clients holding `HUMAN_CLIENT_LIVE_BLOCK_DRAFT`.
 */
export interface LiveBlockDraftRecord extends LiveBlockDraftInput {
  actor: LiveBlockDraftActor;
  /** Epoch milliseconds when this draft stream was first opened (stable sort tie-breaker). */
  createdAt?: number;
  /** Epoch milliseconds when Hub processed this draft frame. */
  updatedAt: number;
  /** Soft-expiry epoch milliseconds when `active === true`; absent when `active === false`. */
  expiresAt?: number;
}

export function liveBlockDraftKey(actorId: string, draftId: string): string {
  return `user:${actorId}:${draftId}`;
}

const safeInt = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isSafeInteger(v) ? v : undefined;
const boundedToken = (maxChars: number) => (v: unknown): string | undefined =>
  typeof v === "string" && v.length > 0 && v.trim() === v && [...v].length <= maxChars && !hasControlCharacter(v)
    ? v : undefined;
const draftBodyDec = str(undefined, { allowEmpty: true, maxBytes: LIVE_BLOCK_DRAFT_MAX_BODY_BYTES });
const anchorToken = boundedToken(BLOCK_ID_MAX_CHARS);
const draftModeDec = oneOf(LIVE_BLOCK_DRAFT_MODES);
const actorDec = (v: unknown): LiveBlockDraftActor | undefined =>
  decodeRecord(v, { kind: lit("user"), id: boundedToken(DRAFT_ID_MAX_CHARS), name: opt(boundedToken(ACTOR_NAME_MAX_CHARS)) });

/** Strictly validates an untrusted client `LiveBlockDraftInput` payload. */
export function parseLiveBlockDraftInput(value: unknown): LiveBlockDraftInput | undefined {
  const p = decodeRecord(value, {
    draftId: boundedToken(DRAFT_ID_MAX_CHARS),
    mode: draftModeDec,
    blockId: opt(anchorToken),
    afterBlockId: opt(anchorToken),
    underBlockId: opt(anchorToken),
    body: draftBodyDec,
    caretOffset: safeInt,
    selectionStart: opt(safeInt),
    selectionEnd: opt(safeInt),
    active: bool,
  });
  if (!p) return undefined;
  if ((p.selectionStart !== undefined) !== (p.selectionEnd !== undefined)) return undefined;
  if (!liveDraftValidOffsets({ bodyLen: p.body.length, caret: p.caretOffset, selectionStart: p.selectionStart, selectionEnd: p.selectionEnd })) {
    return undefined;
  }
  if (!liveDraftValidAnchors({
    isEdit: p.mode === "edit",
    hasBlock: p.blockId !== undefined,
    hasAfter: p.afterBlockId !== undefined,
    hasUnder: p.underBlockId !== undefined,
  })) {
    return undefined;
  }
  return p;
}

/** Strictly validates a full `LiveBlockDraftRecord` across cells and on Human clients. */
export function parseLiveBlockDraftRecord(value: unknown): LiveBlockDraftRecord | undefined {
  const raw = asRecord(value);
  const input = parseLiveBlockDraftInput(raw);
  const meta = input ? decodeRecord(raw, { actor: actorDec, createdAt: opt(safeInt), updatedAt: safeInt, expiresAt: opt(safeInt) }) : undefined;
  if (!input || !meta) return undefined;
  if (!liveDraftValidTimestamps({ active: input.active, updatedAt: meta.updatedAt, createdAt: meta.createdAt, expiresAt: meta.expiresAt })) {
    return undefined;
  }
  return { ...input, ...meta };
}
