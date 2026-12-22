import { attentionIsActiveVerb, cursorInkSpanBounds, workingPresenceBlockAnchorSlot, workingPresenceDerivedVerb } from "@xmatrix/core-mbt";
import { isPlainRecord } from "./plain-record.js";
import type { AgentRuntimeWaiting } from "./authority.js";

/** Maximum length of a working-presence `object` summary (already-sanitized single line, no control chars). */
export const WORKING_PRESENCE_OBJECT_MAX_CHARS = 160;
/**
 * Soft expiry for Human (`actor.kind === "user"`) working-presence records without refresh.
 * Never applied to Agent records: an Agent may wait on CI or approval for 20+ minutes and stays
 * present until its Run ends, is stopped, or the Instance disconnects.
 */
export const HUMAN_WORKING_PRESENCE_TTL_MS = 60_000;
const WORKING_PRESENCE_ID_MAX_CHARS = 200;
const WORKING_PRESENCE_NAME_MAX_CHARS = 120;
const WORKING_PRESENCE_VERB_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;
const CONTROL_CHAR = /\p{Cc}/u;

/**
 * Known verbs describing what an actor is doing on a block right now. `"idle"` clears the actor's
 * active presence.
 *
 * Forward-compatibility rule: receivers MUST accept any bounded unknown verb token and render it
 * as active working ("在干活") rather than dropping or failing, so adding future verbs (e.g. voice)
 * is never a breaking protocol change.
 */
export const WORKING_PRESENCE_VERBS = [
  "thinking",
  "writing",
  "editing",
  "tool",
  "waiting",
  "reading",
  "idle",
] as const;
export type KnownWorkingPresenceVerb = (typeof WORKING_PRESENCE_VERBS)[number];
export type WorkingPresenceVerb = KnownWorkingPresenceVerb | (string & {});

/** Structured target an actor is waiting on (`verb: "waiting"`), powering "waiting on you" cues. */
export const WORKING_PRESENCE_WAITING_KINDS = ["user", "agent", "ci", "external"] as const;
export type WorkingPresenceWaitingKind = (typeof WORKING_PRESENCE_WAITING_KINDS)[number];

export interface WorkingPresenceWaitingOn {
  kind: WorkingPresenceWaitingKind;
  /** Optional target userId, instanceId/agentName, or external run/PR identifier. */
  id?: string;
}

/** Who holds a working cursor: one active record per `(kind, id)` per Channel/Document. */
export interface WorkingPresenceActor {
  kind: "agent" | "user";
  /** Globally unique live Agent Instance id (for `agent`) or Human user id (for `user`). */
  id: string;
  /** Optional display label snapshot (e.g. `claude:7` or `Daniel`); resolved from presence when absent. */
  name?: string;
}

/**
 * Client-supplied fields of a working presence update. The Hub always binds `actor` from the
 * authenticated socket session and never trusts a spoofed actor.
 */
export interface WorkingPresenceInput {
  /**
   * Internal storage chunk id (`anchorMessageId` → active writing `replyMessageId` → `workMessageId`
   * → triggering `replyToMessageId`). Never a local unsaved draft id — when drafting a new block,
   * anchor to the preceding committed block id so other viewers can resolve it.
   */
  blockId?: string;
  /**
   * Optional target Memory page id when an Agent's live attention cursor has moved from
   * its host Flow onto a Memory page (`containerKind === "page"`). Allows the host Flow
   * to render the Agent's single live cursor directly inside the matching embedded Memory
   * window without drawing a duplicate cursor on Channel prose.
   */
  targetPageId?: string;
  /** Optional 0-based UTF-16 character offset within the addressed chunk for character-exact cursors. */
  charOffset?: number;
  /** Optional UTF-16 end character offset (`>= charOffset`) for an active character range. */
  charEnd?: number;
  verb: WorkingPresenceVerb;
  /**
   * Already-sanitized single-line target/context (reusing live-output `toolDetail` redaction —
   * never raw command lines, unredacted paths, or secrets, as this broadcasts to all watchers).
   */
  object?: string;
  /** Structured wait target when `verb === "waiting"`, mapped from `runtimeState.waiting`. */
  waitingOn?: WorkingPresenceWaitingOn;
  /**
   * Epoch milliseconds when the actor entered this current phase (`verb` + current `object`).
   * Resets whenever the phase changes (`reading -> thinking`, `tool -> thinking`, switching tools,
   * entering/leaving `waiting` or `idle`), while preserving `since` across same-phase enrichment.
   */
  since?: number;
}

/**
 * Unified live presence record shared by Agents and Humans across Channels and Pages.
 * One record per `(actor.kind, actor.id)` per Channel/Document; newer overwrites older,
 * and `verb: "idle"` clears it.
 */
export interface WorkingPresenceRecord {
  actor: WorkingPresenceActor;
  blockId?: string;
  targetPageId?: string;
  charOffset?: number;
  charEnd?: number;
  verb: WorkingPresenceVerb;
  object?: string;
  waitingOn?: WorkingPresenceWaitingOn;
  since: number;
}

export function workingPresenceActorKey(actor: Pick<WorkingPresenceActor, "kind" | "id">): string {
  return `${actor.kind}:${actor.id}`;
}

/** True when the verb represents active presence (including unknown future verbs). */
export function isActiveWorkingPresenceVerb(verb: string): boolean {
  return attentionIsActiveVerb(verb);
}

function boundedId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value || trimmed.length > WORKING_PRESENCE_ID_MAX_CHARS || CONTROL_CHAR.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

function boundedSingleLine(value: unknown, maxChars: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value || [...trimmed].length > maxChars || CONTROL_CHAR.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

function parseWaitingOn(value: unknown): WorkingPresenceWaitingOn | undefined {
  if (!isPlainRecord(value)) return undefined;
  const kind = value.kind;
  if (typeof kind !== "string" || !(WORKING_PRESENCE_WAITING_KINDS as readonly string[]).includes(kind)) {
    return undefined;
  }
  const rawId = value.id ?? undefined;
  if (rawId === undefined) {
    return { kind: kind as WorkingPresenceWaitingKind };
  }
  const id = boundedId(rawId);
  if (!id) return undefined;
  return { kind: kind as WorkingPresenceWaitingKind, id };
}

/**
 * Validates an untrusted client-provided `WorkingPresenceInput` payload.
 * Accepts unknown lowercase verb tokens for forward compatibility.
 */
export function parseWorkingPresenceInput(value: unknown): WorkingPresenceInput | undefined {
  if (!isPlainRecord(value)) return undefined;
  const verb = value.verb;
  if (typeof verb !== "string" || !WORKING_PRESENCE_VERB_PATTERN.test(verb)) {
    return undefined;
  }
  const rawBlockId = value.blockId ?? undefined;
  const rawTargetPageId = value.targetPageId ?? undefined;
  const rawCharOffset = value.charOffset ?? undefined;
  const rawCharEnd = value.charEnd ?? undefined;
  const rawObject = value.object ?? undefined;
  const rawWaitingOn = value.waitingOn ?? undefined;
  const rawSince = value.since ?? undefined;

  let blockId: string | undefined;
  if (rawBlockId !== undefined) {
    blockId = boundedId(rawBlockId);
    if (!blockId) return undefined;
  }
  let targetPageId: string | undefined;
  if (rawTargetPageId !== undefined) {
    targetPageId = boundedId(rawTargetPageId);
    if (!targetPageId) return undefined;
  }
  let charOffset: number | undefined;
  if (rawCharOffset !== undefined) {
    if (typeof rawCharOffset !== "number" || !Number.isSafeInteger(rawCharOffset) || rawCharOffset < 0 || rawCharOffset > 10_000_000) {
      return undefined;
    }
    charOffset = rawCharOffset;
  }
  let charEnd: number | undefined;
  if (rawCharEnd !== undefined) {
    if (typeof rawCharEnd !== "number" || !Number.isSafeInteger(rawCharEnd) || rawCharEnd < 0 || rawCharEnd > 10_000_000) {
      return undefined;
    }
    if (charOffset !== undefined && rawCharEnd < charOffset) return undefined;
    charEnd = rawCharEnd;
  }
  let object: string | undefined;
  if (rawObject !== undefined) {
    object = boundedSingleLine(rawObject, WORKING_PRESENCE_OBJECT_MAX_CHARS);
    if (!object) return undefined;
  }
  let waitingOn: WorkingPresenceWaitingOn | undefined;
  if (rawWaitingOn !== undefined) {
    waitingOn = parseWaitingOn(rawWaitingOn);
    if (!waitingOn) return undefined;
  }
  let since: number | undefined;
  if (rawSince !== undefined) {
    if (typeof rawSince !== "number" || !Number.isSafeInteger(rawSince) || rawSince < 0) {
      return undefined;
    }
    since = rawSince;
  }
  return {
    verb: verb as WorkingPresenceVerb,
    ...(blockId ? { blockId } : {}),
    ...(targetPageId ? { targetPageId } : {}),
    ...(charOffset !== undefined ? { charOffset } : {}),
    ...(charEnd !== undefined ? { charEnd } : {}),
    ...(object ? { object } : {}),
    ...(waitingOn ? { waitingOn } : {}),
    ...(since !== undefined ? { since } : {}),
  };
}

/** Validates a full `WorkingPresenceRecord` (as relayed by Hub to Human clients). */
export function parseWorkingPresenceRecord(value: unknown): WorkingPresenceRecord | undefined {
  if (!isPlainRecord(value) || !isPlainRecord(value.actor)) return undefined;
  const { kind, id, name: rawName } = value.actor;
  if (kind !== "agent" && kind !== "user") return undefined;
  const validId = boundedId(id);
  if (!validId) return undefined;
  let name: string | undefined;
  if (rawName !== undefined && rawName !== null) {
    name = boundedSingleLine(rawName, WORKING_PRESENCE_NAME_MAX_CHARS);
    if (!name) return undefined;
  }
  const input = parseWorkingPresenceInput(value);
  if (!input || input.since === undefined) return undefined;
  return {
    actor: { kind, id: validId, ...(name ? { name } : {}) },
    verb: input.verb,
    since: input.since,
    ...(input.blockId ? { blockId: input.blockId } : {}),
    ...(input.targetPageId ? { targetPageId: input.targetPageId } : {}),
    ...(input.charOffset !== undefined ? { charOffset: input.charOffset } : {}),
    ...(input.charEnd !== undefined ? { charEnd: input.charEnd } : {}),
    ...(input.object ? { object: input.object } : {}),
    ...(input.waitingOn ? { waitingOn: input.waitingOn } : {}),
  };
}

/**
 * Maps `AgentRuntimeState.waiting` to a `WorkingPresenceRecord` with structured `waitingOn`
 * so UI can highlight "waiting on you" exclusively for the waited-on person or distinguish CI/external waits.
 */
export function workingPresenceFromRuntimeWaiting(
  actor: WorkingPresenceActor,
  waiting: AgentRuntimeWaiting,
  options?: {
    blockId?: string;
    waitingOn?: WorkingPresenceWaitingOn;
    object?: string;
  },
): WorkingPresenceRecord {
  const rawLabel = options?.object?.trim()
    || waiting.label?.trim()
    || (waiting.kind === "background" && waiting.count && waiting.count > 0
      ? `${waiting.count} background ${waiting.count === 1 ? "task" : "tasks"}`
      : undefined);
  const looksCi = Boolean(rawLabel && /\b(ci|github|workflow|actions|checks?)\b/i.test(rawLabel));
  const waitingOn: WorkingPresenceWaitingOn = options?.waitingOn ?? { kind: looksCi ? "ci" : "external" };
  const boundedObject = rawLabel ? [...rawLabel].slice(0, WORKING_PRESENCE_OBJECT_MAX_CHARS).join("") : undefined;
  const resolvedBlockId = options?.blockId ? boundedId(options.blockId) : undefined;
  return {
    actor,
    verb: "waiting",
    waitingOn,
    since: waiting.sinceMillis,
    ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}),
    ...(boundedObject ? { object: boundedObject } : {}),
  };
}

/**
 * Derives a `WorkingPresenceRecord` from an Agent's `instance_live` frame so
 * existing runtimes and new runtimes feed one unified presence model.
 *
 * `blockId` priority: explicit `workingPresence.blockId` → `editMessageId` (in-place
 * edit stream) → `replyMessageId` when actively writing a new reply → `anchorMessageId`
 * → `replyMessageId` → `workMessageId` (growing work block) → `replyToMessageId`
 * (triggering message fallback).
 */
export function workingPresenceFromLiveFrame(
  frame: {
    instanceId: string;
    state: "thinking" | "writing" | "tool" | "idle";
    toolName?: string;
    toolDetail?: string;
    workMessageId?: string;
    anchorMessageId?: string;
    editMessageId?: string;
    replyMessageId?: string;
    replyToMessageId?: string;
    workingPresence?: WorkingPresenceInput;
  },
  fallbackSince: number,
  actorName?: string,
): WorkingPresenceRecord {
  const explicit = frame.workingPresence;
  const verb: WorkingPresenceVerb = explicit?.verb ?? workingPresenceDerivedVerb(
    frame.state, Boolean(frame.editMessageId), Boolean(frame.anchorMessageId), Boolean(frame.replyMessageId),
  );
  const active = isActiveWorkingPresenceVerb(verb);
  const slot = workingPresenceBlockAnchorSlot({
    hasExplicit: Boolean(explicit?.blockId),
    hasEdit: Boolean(frame.editMessageId),
    isWriting: frame.state === "writing",
    hasReply: Boolean(frame.replyMessageId),
    hasAnchor: Boolean(frame.anchorMessageId),
    hasWork: Boolean(frame.workMessageId),
    hasReplyTo: Boolean(frame.replyToMessageId),
  });
  const blockId =
    slot === "explicit" ? explicit?.blockId :
    slot === "edit" ? frame.editMessageId :
    slot === "reply_writing" || slot === "reply" ? frame.replyMessageId :
    slot === "anchor" ? frame.anchorMessageId :
    slot === "work" ? frame.workMessageId :
    slot === "reply_to" ? frame.replyToMessageId :
    undefined;
  const derivedObject = frame.state === "tool"
    ? [frame.toolName, frame.toolDetail].filter(Boolean).join(" · ") || undefined
    : undefined;
  const object = active ? explicit?.object ?? derivedObject : undefined;
  const boundedObject = object ? [...object.trim()].slice(0, WORKING_PRESENCE_OBJECT_MAX_CHARS).join("") : undefined;
  const waitingOn = active && verb === "waiting" ? explicit?.waitingOn : undefined;
  return {
    actor: { kind: "agent", id: frame.instanceId, ...(actorName ? { name: actorName } : {}) },
    verb,
    since: explicit?.since ?? fallbackSince,
    ...(blockId ? { blockId } : {}),
    ...(explicit?.charOffset !== undefined ? { charOffset: explicit.charOffset } : {}),
    ...(explicit?.charEnd !== undefined ? { charEnd: explicit.charEnd } : {}),
    ...(boundedObject ? { object: boundedObject } : {}),
    ...(waitingOn ? { waitingOn } : {}),
  };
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

/**
 * Derives the exact character offset where an in-place edit finished modifying
 * `nextBody` relative to `previousBody`, backed by Z3-proved `cursorInkSpanBounds`.
 * Returns a collapsed caret (`charOffset === charEnd`) at the changed span's end
 * (or at `nextBody.length` when creating / identical / appending at the tail).
 */
export function computeEditCursorSpan(
  previousBody: string | undefined,
  nextBody: string,
): { readonly charOffset: number; readonly charEnd: number } {
  if (!previousBody || previousBody === nextBody) {
    return { charOffset: nextBody.length, charEnd: nextBody.length };
  }
  const { prefix, suffix } = commonAffixLengths(previousBody, nextBody);
  const { end } = cursorInkSpanBounds(nextBody.length, prefix, suffix);
  return { charOffset: end, charEnd: end };
}
