import {
  commonAffixLengths as mbtCommonAffixLengths,
  parseWorkingPresenceInputJson,
  parseWorkingPresenceRecordJson,
  workingPresenceActorKey as mbtWorkingPresenceActorKey,
  workingPresenceFromLiveFrameJson,
  workingPresenceFromRuntimeWaitingJson,
} from "#mbt/page_presence_contracts";
import { attentionIsActiveVerb, cursorInkSpanBounds, workingPresenceBlockAnchorSlot, workingPresenceDerivedVerb } from "@xmatrix/core-mbt";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";
import type { AgentRuntimeWaiting } from "./authority.js";

/** Maximum length of a working-presence `object` summary (already-sanitized single line, no control chars). */
export const WORKING_PRESENCE_OBJECT_MAX_CHARS = 160;
/**
 * Soft expiry for Human (`actor.kind === "user"`) working-presence records without refresh.
 * Never applied to Agent records: an Agent may wait on CI or approval for 20+ minutes and stays
 * present until its Run ends, is stopped, or the Instance disconnects.
 */
export const HUMAN_WORKING_PRESENCE_TTL_MS = 60_000;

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
  blockId?: string;
  targetPageId?: string;
  charOffset?: number;
  charEnd?: number;
  verb: WorkingPresenceVerb;
  object?: string;
  waitingOn?: WorkingPresenceWaitingOn;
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
  return mbtWorkingPresenceActorKey(actor.kind, actor.id);
}

/** True when the verb represents active presence (including unknown future verbs). */
export function isActiveWorkingPresenceVerb(verb: string): boolean {
  return attentionIsActiveVerb(verb);
}

/**
 * Validates an untrusted client-provided `WorkingPresenceInput` payload.
 * Accepts unknown lowercase verb tokens for forward compatibility.
 */
export function parseWorkingPresenceInput(value: unknown): WorkingPresenceInput | undefined {
  const raw = parseWorkingPresenceInputJson(encodeMbtSentinelJson(value));
  return raw !== undefined ? unshieldLoneSurrogatesInValue(JSON.parse(raw) as WorkingPresenceInput) : undefined;
}

/** Validates a full `WorkingPresenceRecord` (as relayed by Hub to Human clients). */
export function parseWorkingPresenceRecord(value: unknown): WorkingPresenceRecord | undefined {
  const raw = parseWorkingPresenceRecordJson(encodeMbtSentinelJson(value));
  return raw !== undefined ? unshieldLoneSurrogatesInValue(JSON.parse(raw) as WorkingPresenceRecord) : undefined;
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
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      workingPresenceFromRuntimeWaitingJson(
        encodeMbtSentinelJson(actor),
        encodeMbtSentinelJson(waiting),
        encodeMbtSentinelJson(options),
      ),
    ) as WorkingPresenceRecord,
  );
}

/**
 * Derives a `WorkingPresenceRecord` from an Agent's `instance_live` frame so
 * existing runtimes and new runtimes feed one unified presence model.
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
  const hasFallbackSince = typeof fallbackSince === "number" && Number.isFinite(fallbackSince);
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      workingPresenceFromLiveFrameJson(
        encodeMbtSentinelJson(frame),
        hasFallbackSince,
        hasFallbackSince ? fallbackSince : 0,
        actorName,
        verb,
        active,
        slot,
      ),
    ) as WorkingPresenceRecord,
  );
}

/**
 * Computes UTF-16 surrogate-pair-safe common prefix and suffix lengths between
 * `before` and `after` in O(n) time.
 */
export function commonAffixLengths(
  before: string,
  after: string,
): { readonly prefix: number; readonly suffix: number } {
  const { prefix, suffix } = mbtCommonAffixLengths(before, after);
  return { prefix, suffix };
}

/**
 * Derives the exact character offset where an in-place edit finished modifying
 * `nextBody` relative to `previousBody`, backed by Z3-proved `cursorInkSpanBounds`.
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
