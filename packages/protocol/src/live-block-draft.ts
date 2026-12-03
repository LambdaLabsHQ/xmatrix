import {
  liveDraftValidAnchors,
  liveDraftValidOffsets,
  liveDraftValidTimestamps,
} from "@xmatrix/core-mbt";
import { hasControlCharacter } from "./field-validation.js";
import { utf8ByteLength } from "./hex.js";
import { isPlainRecord } from "./plain-record.js";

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

function boundedToken(value: unknown, maxChars: number): string | undefined {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) return undefined;
  return [...value].length <= maxChars && !hasControlCharacter(value) ? value : undefined;
}

function parseOptionalAnchor(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  const valid = boundedToken(value, BLOCK_ID_MAX_CHARS);
  return valid ?? null;
}

/** Strictly validates an untrusted client `LiveBlockDraftInput` payload. */
export function parseLiveBlockDraftInput(value: unknown): LiveBlockDraftInput | undefined {
  if (!isPlainRecord(value)) return undefined;
  const draftId = boundedToken(value.draftId, DRAFT_ID_MAX_CHARS);
  const mode = value.mode;
  const body = value.body;
  const caretOffset = value.caretOffset;
  const active = value.active;
  if (!draftId || (mode !== "edit" && mode !== "insert") || typeof body !== "string" ||
      utf8ByteLength(body) > LIVE_BLOCK_DRAFT_MAX_BODY_BYTES || typeof active !== "boolean" ||
      typeof caretOffset !== "number" || !Number.isSafeInteger(caretOffset)) {
    return undefined;
  }
  const rawSelectionStart = value.selectionStart;
  const rawSelectionEnd = value.selectionEnd;
  let selectionStart: number | undefined;
  let selectionEnd: number | undefined;
  if (rawSelectionStart !== undefined || rawSelectionEnd !== undefined) {
    if (typeof rawSelectionStart !== "number" || !Number.isSafeInteger(rawSelectionStart) ||
        typeof rawSelectionEnd !== "number" || !Number.isSafeInteger(rawSelectionEnd)) {
      return undefined;
    }
    selectionStart = rawSelectionStart;
    selectionEnd = rawSelectionEnd;
  }
  if (!liveDraftValidOffsets({ bodyLen: body.length, caret: caretOffset, selectionStart, selectionEnd })) {
    return undefined;
  }
  const blockId = parseOptionalAnchor(value.blockId);
  const afterBlockId = parseOptionalAnchor(value.afterBlockId);
  const underBlockId = parseOptionalAnchor(value.underBlockId);
  if (blockId === null || afterBlockId === null || underBlockId === null) return undefined;
  if (!liveDraftValidAnchors({
    isEdit: mode === "edit",
    hasBlock: blockId !== undefined,
    hasAfter: afterBlockId !== undefined,
    hasUnder: underBlockId !== undefined,
  })) {
    return undefined;
  }
  return {
    draftId,
    mode,
    ...(blockId !== undefined ? { blockId } : {}),
    ...(afterBlockId !== undefined ? { afterBlockId } : {}),
    ...(underBlockId !== undefined ? { underBlockId } : {}),
    body,
    caretOffset,
    ...(selectionStart !== undefined && selectionEnd !== undefined ? { selectionStart, selectionEnd } : {}),
    active,
  };
}

/** Strictly validates a full `LiveBlockDraftRecord` across cells and on Human clients. */
export function parseLiveBlockDraftRecord(value: unknown): LiveBlockDraftRecord | undefined {
  if (!isPlainRecord(value) || !isPlainRecord(value.actor)) return undefined;
  const { kind, id, name: rawName } = value.actor;
  if (kind !== "user") return undefined;
  const actorId = boundedToken(id, DRAFT_ID_MAX_CHARS);
  if (!actorId) return undefined;
  let actorName: string | undefined;
  if (rawName !== undefined) {
    actorName = boundedToken(rawName, ACTOR_NAME_MAX_CHARS);
    if (!actorName) return undefined;
  }
  const input = parseLiveBlockDraftInput(value);
  if (!input) return undefined;
  const updatedAt = value.updatedAt;
  if (typeof updatedAt !== "number" || !Number.isSafeInteger(updatedAt)) {
    return undefined;
  }
  const rawCreatedAt = value.createdAt;
  let createdAt: number | undefined;
  if (rawCreatedAt !== undefined) {
    if (typeof rawCreatedAt !== "number" || !Number.isSafeInteger(rawCreatedAt)) {
      return undefined;
    }
    createdAt = rawCreatedAt;
  }
  const rawExpiresAt = value.expiresAt;
  let expiresAt: number | undefined;
  if (rawExpiresAt !== undefined) {
    if (typeof rawExpiresAt !== "number" || !Number.isSafeInteger(rawExpiresAt)) {
      return undefined;
    }
    expiresAt = rawExpiresAt;
  }
  if (!liveDraftValidTimestamps({ active: input.active, updatedAt, createdAt, expiresAt })) {
    return undefined;
  }
  return {
    ...input,
    actor: { kind: "user", id: actorId, ...(actorName ? { name: actorName } : {}) },
    ...(createdAt !== undefined ? { createdAt } : {}),
    updatedAt,
    ...(expiresAt !== undefined ? { expiresAt } : {}),
  };
}
