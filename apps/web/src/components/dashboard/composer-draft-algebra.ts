/**
 * Pure functional algebra for per-account, per-channel Composer drafts.
 *
 * Design principles:
 * - Zero React, zero DOM, zero ProseMirror, zero clock dependencies.
 * - `ComposerDraft` and `DraftBook` are deep-readonly immutable values.
 * - Lifecycle events (mount, unmount, channel switch, view switch, focus) do
 *   not exist as transformations here; the composer UI is a pure projection of
 *   `readChannel(book, channel)`.
 * - Every per-channel transformation is lifted through the single lens
 *   combinator `overChannel(book, channel, fn)`, which guarantees cross-channel
 *   isolation and strict reference identity for untouched channels.
 * - Every account's `DraftBook` is constructed solely from its own `AccountId`
 *   and storage key, never carrying fields from a previous account.
 */

import {
  discussionHead,
  discussionHeadsIn,
  type AgentInvocationSelection,
  type DiscussionSource,
} from "@xmatrix/protocol";
import { insertHandoffIntoDraft } from "./auto-launch-completion";
import {
  selectComposerInvocation,
  selectComposerReference,
  updateComposerInvocationDraft,
  type ComposerInvocationBinding,
  type ComposerInvocationDraft,
  type ComposerReferenceBinding,
} from "./composer-invocation-bindings";
import { putBlockInDraft } from "./inline-attachments";
import type { DiscussionQuote } from "./selection-discussion";

const COMPOSER_DRAFTS_STORAGE_PREFIX = "xmatrix:composer-drafts:v1:";
const MAX_PERSISTED_DRAFTS = 20;
const MAX_PERSISTED_DRAFTS_BYTES = 64 * 1024;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Nominal brand preventing accidental cross-account mixing at compile time. */
export type AccountId = string & { readonly __brand: "AccountId" };

/** Nominal brand requiring an explicit channel key for every channel operation. */
export type ChannelKey = string & { readonly __brand: "ChannelKey" };

export function accountId(value: string): AccountId {
  return value as AccountId;
}

export function channelKey(value: string): ChannelKey {
  return value as ChannelKey;
}

export type ReplyTargetRef = {
  readonly messageId?: string;
};

export type ReadonlyComposerInvocationDraft = {
  readonly body: string;
  readonly bindings: readonly Readonly<ComposerInvocationBinding>[];
};

export type ComposerDraft<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
> = {
  readonly text: string;
  readonly cursor: number;
  readonly invocationDraft?: ReadonlyComposerInvocationDraft;
  readonly workspaceTarget: string | null;
  readonly attachments: readonly TAttachment[];
  readonly pictureAliases: Readonly<Record<string, string>>;
  readonly replyTarget: TReply | null;
  readonly discussionQuote: Readonly<DiscussionQuote> | null;
  readonly implicitWebQuote: Readonly<DiscussionQuote> | null;
};

export type DraftBook<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
> = {
  readonly accountId: AccountId | null;
  readonly drafts: ReadonlyMap<ChannelKey, ComposerDraft<TAttachment, TReply>>;
};

export type PersistedDraftRecord = {
  readonly text: string;
  readonly invocationDraft?: ComposerInvocationDraft;
  readonly workspaceTarget: string | null;
};

export type SendCommitSnapshot = {
  readonly text?: string;
  readonly attachmentIds?: readonly string[];
};

export type SentDraftSlice<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
> = {
  readonly text: string;
  readonly attachments: readonly TAttachment[];
  readonly workspaceTarget: string | null;
  readonly replyTarget: TReply | null;
  readonly discussionQuote: Readonly<DiscussionQuote> | null;
  readonly implicitWebQuote: Readonly<DiscussionQuote> | null;
};

const EMPTY_ATTACHMENTS: readonly never[] = Object.freeze([]);
const EMPTY_ALIASES: Readonly<Record<string, string>> = Object.freeze({});

const EMPTY_DRAFT: ComposerDraft<never, ReplyTargetRef> = Object.freeze({
  text: "",
  cursor: 0,
  workspaceTarget: null,
  attachments: EMPTY_ATTACHMENTS,
  pictureAliases: EMPTY_ALIASES,
  replyTarget: null,
  discussionQuote: null,
  implicitWebQuote: null,
});

export function emptyDraft<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(): ComposerDraft<TAttachment, TReply> {
  return EMPTY_DRAFT as unknown as ComposerDraft<TAttachment, TReply>;
}

export function isDraftEmpty<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(draft: ComposerDraft<TAttachment, TReply>): boolean {
  return (
    draft.text.length === 0 &&
    draft.workspaceTarget === null &&
    draft.attachments.length === 0 &&
    Object.keys(draft.pictureAliases).length === 0 &&
    draft.replyTarget === null &&
    draft.discussionQuote === null &&
    draft.implicitWebQuote === null
  );
}

function clampCursor(cursor: number, textLength: number): number {
  if (!Number.isFinite(cursor)) return textLength;
  return Math.max(0, Math.min(Math.trunc(cursor), textLength));
}

function freezeInvocationDraft(
  draft: ComposerInvocationDraft | ReadonlyComposerInvocationDraft | undefined,
  text: string,
): ReadonlyComposerInvocationDraft | undefined {
  if (!draft || draft.bindings.length === 0) return undefined;
  const normalized = updateComposerInvocationDraft(
    {
      body: draft.body,
      bindings: draft.bindings.map((binding) => structuredClone(binding) as ComposerInvocationBinding),
    },
    text,
  );
  if (normalized.bindings.length === 0) return undefined;
  return Object.freeze({
    body: normalized.body,
    bindings: Object.freeze(normalized.bindings.map((binding) => Object.freeze(binding))),
  });
}

function freezeShallowRecord<T>(value: T): T {
  if (!value || typeof value !== "object") return value;
  if (Object.isFrozen(value)) return value;
  return Object.freeze({ ...(value as Record<string, unknown>) }) as T;
}

function cloneShallowRecord<T>(value: T): T {
  if (!value || typeof value !== "object") return value;
  return { ...(value as Record<string, unknown>) } as T;
}

function sameShallowObject(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const aRec = a as Record<string, unknown>;
  const bRec = b as Record<string, unknown>;
  const aKeys = Object.keys(aRec);
  const bKeys = Object.keys(bRec);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(bRec, key) || !Object.is(aRec[key], bRec[key])) {
      return false;
    }
  }
  return true;
}

function freezeQuote(quote: Readonly<DiscussionQuote> | null): Readonly<DiscussionQuote> | null {
  return quote ? freezeShallowRecord(quote) : null;
}

/**
 * Normalizes and freezes a `ComposerDraft`, enforcing cursor bounds,
 * invocation binding consistency, and container/element isolation from callers.
 */
export function normalizeDraft<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(draft: ComposerDraft<TAttachment, TReply>): ComposerDraft<TAttachment, TReply> {
  if (isDraftEmpty(draft)) return emptyDraft<TAttachment, TReply>();
  const text = draft.text;
  const cursor = clampCursor(draft.cursor, text.length);
  const invocationDraft = freezeInvocationDraft(draft.invocationDraft, text);
  const attachments =
    draft.attachments.length === 0
      ? (EMPTY_ATTACHMENTS as readonly TAttachment[])
      : Object.freeze(draft.attachments.map(freezeShallowRecord));
  const aliasKeys = Object.keys(draft.pictureAliases);
  const pictureAliases =
    aliasKeys.length === 0 ? EMPTY_ALIASES : Object.freeze({ ...draft.pictureAliases });
  return Object.freeze({
    text,
    cursor,
    ...(invocationDraft ? { invocationDraft } : {}),
    workspaceTarget: draft.workspaceTarget,
    attachments,
    pictureAliases,
    replyTarget: draft.replyTarget ? freezeShallowRecord(draft.replyTarget) : null,
    discussionQuote: freezeQuote(draft.discussionQuote),
    implicitWebQuote: freezeQuote(draft.implicitWebQuote),
  });
}

function detachDraftForTransform<
  TAttachment,
  TReply extends ReplyTargetRef,
>(draft: ComposerDraft<TAttachment, TReply>): ComposerDraft<TAttachment, TReply> {
  return {
    text: draft.text,
    cursor: draft.cursor,
    ...(draft.invocationDraft
      ? {
          invocationDraft: {
            body: draft.invocationDraft.body,
            bindings: draft.invocationDraft.bindings.map(
              (binding) => structuredClone(binding) as ComposerInvocationBinding,
            ),
          },
        }
      : {}),
    workspaceTarget: draft.workspaceTarget,
    attachments: draft.attachments.map(cloneShallowRecord),
    pictureAliases: { ...draft.pictureAliases },
    replyTarget: draft.replyTarget ? cloneShallowRecord(draft.replyTarget) : null,
    discussionQuote: draft.discussionQuote ? { ...draft.discussionQuote } : null,
    implicitWebQuote: draft.implicitWebQuote ? { ...draft.implicitWebQuote } : null,
  };
}

function sameRecord(a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>): boolean {
  return sameShallowObject(a, b);
}

function sameQuote(a: Readonly<DiscussionQuote> | null, b: Readonly<DiscussionQuote> | null): boolean {
  return sameShallowObject(a, b);
}

function sameInvocationDraft(
  a: ReadonlyComposerInvocationDraft | undefined,
  b: ReadonlyComposerInvocationDraft | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.body !== b.body || a.bindings.length !== b.bindings.length) return false;
  return JSON.stringify(a.bindings) === JSON.stringify(b.bindings);
}

function sameAttachments<TAttachment>(a: readonly TAttachment[], b: readonly TAttachment[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (!sameShallowObject(a[i], b[i])) return false;
  }
  return true;
}

export function sameDraft<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(a: ComposerDraft<TAttachment, TReply>, b: ComposerDraft<TAttachment, TReply>): boolean {
  if (a === b) return true;
  return (
    a.text === b.text &&
    a.cursor === b.cursor &&
    a.workspaceTarget === b.workspaceTarget &&
    sameShallowObject(a.replyTarget, b.replyTarget) &&
    sameInvocationDraft(a.invocationDraft, b.invocationDraft) &&
    sameAttachments(a.attachments, b.attachments) &&
    sameRecord(a.pictureAliases, b.pictureAliases) &&
    sameQuote(a.discussionQuote, b.discussionQuote) &&
    sameQuote(a.implicitWebQuote, b.implicitWebQuote)
  );
}

export function emptyDraftBook<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(account: AccountId | null = null): DraftBook<TAttachment, TReply> {
  return Object.freeze({
    accountId: account,
    drafts: new Map<ChannelKey, ComposerDraft<TAttachment, TReply>>(),
  });
}

export function readChannel<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  book: DraftBook<TAttachment, TReply>,
  channel: ChannelKey | null | undefined,
): ComposerDraft<TAttachment, TReply> {
  if (!channel) return emptyDraft<TAttachment, TReply>();
  return book.drafts.get(channel) ?? emptyDraft<TAttachment, TReply>();
}

/**
 * The single channel-scoped lens combinator.
 *
 * Isolation guarantees:
 * 1. `transform` receives a defensively detached snapshot of `channel`'s draft
 *    alone, so even an in-place mutation inside `transform` cannot corrupt
 *    `book` or any other channel.
 * 2. Every other channel in the returned `DraftBook` preserves strict (`===`)
 *    reference identity with `book`.
 * 3. No-op transforms return `book` unchanged (`===`).
 */
export function overChannel<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  book: DraftBook<TAttachment, TReply>,
  channel: ChannelKey,
  transform: (draft: ComposerDraft<TAttachment, TReply>) => ComposerDraft<TAttachment, TReply>,
): DraftBook<TAttachment, TReply> {
  if (!channel) return book;
  const current = readChannel(book, channel);
  const rawNext = transform(detachDraftForTransform(current));
  const normalized = normalizeDraft(rawNext);
  const nextIsEmpty = isDraftEmpty(normalized);
  const hadEntry = book.drafts.has(channel);

  if (nextIsEmpty && !hadEntry) return book;
  if (!nextIsEmpty && hadEntry && sameDraft(current, normalized)) return book;

  const nextDrafts = new Map(book.drafts);
  if (nextIsEmpty) {
    nextDrafts.delete(channel);
  } else {
    // Delete and re-insert so Map iteration order tracks recency for bounded persistence.
    nextDrafts.delete(channel);
    nextDrafts.set(channel, normalized);
  }
  return Object.freeze({
    accountId: book.accountId,
    drafts: nextDrafts,
  });
}

export function hasAnyDraftAttachments<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(book: DraftBook<TAttachment, TReply>): boolean {
  for (const draft of book.drafts.values()) {
    if (draft.attachments.length > 0) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Pure text-block insertion primitives (zero ProseMirror / DOM / React)
// ---------------------------------------------------------------------------

/** The draft with a quote put as a block on the line after the caret's, where writing goes on after it. */
export function insertQuoteIntoDraft(
  draft: string,
  cursor: number,
  quote: string,
  source: DiscussionSource,
): { value: string; cursor: number } {
  // A caret among a quote's own lines puts the new quote after that quote (and any right after it), which stays whole.
  let caret = Math.max(0, Math.min(cursor, draft.length));
  for (const head of discussionHeadsIn(draft)) {
    if (caret >= head.start && caret < head.end) caret = head.end;
  }
  // The head ends in the line to write on, which the block's placing makes when it is needed. A quoted line or
  // a quote's source right above would read as part of this quote, or lose its own end: a blank line parts them.
  return putBlockInDraft(
    draft,
    caret,
    discussionHead(quote, source).split("\n").slice(0, -1),
    (lineAbove) => /^(?:>|— \[)/u.test(lineAbove),
  );
}

/** Inserts `@<mention> ` at `cursor` with clean spacing. */
export function insertMentionIntoDraft(
  draft: string,
  cursor: number,
  mention: string,
): { value: string; cursor: number } {
  const target = mention.trim().replace(/^[@＠]/u, "");
  if (!target) return { value: draft, cursor };

  const boundedCursor = Math.min(Math.max(cursor, 0), draft.length);
  const beforeCursor = draft.slice(0, boundedCursor);
  const afterCursor = draft.slice(boundedCursor);
  const prefix = beforeCursor && !/\s$/u.test(beforeCursor) ? " " : "";
  const insert = `${prefix}@${target} `;
  return {
    value: `${beforeCursor}${insert}${afterCursor}`,
    cursor: beforeCursor.length + insert.length,
  };
}

// ---------------------------------------------------------------------------
// Pure Draft → Draft endomorphisms (composable, zero side effects)
// ---------------------------------------------------------------------------

export function editText<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  text: string,
  cursor?: number,
): ComposerDraft<TAttachment, TReply> {
  return normalizeDraft({
    ...draft,
    text,
    cursor: cursor === undefined ? text.length : cursor,
  });
}

export function setCursor<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  cursor: number,
): ComposerDraft<TAttachment, TReply> {
  const clamped = clampCursor(cursor, draft.text.length);
  if (clamped === draft.cursor) return draft;
  return normalizeDraft({ ...draft, cursor: clamped });
}

function cloneInvocationDraftOf<TAttachment, TReply extends ReplyTargetRef>(
  draft: ComposerDraft<TAttachment, TReply>,
): ComposerInvocationDraft | undefined {
  if (!draft.invocationDraft) return undefined;
  return {
    body: draft.invocationDraft.body,
    bindings: draft.invocationDraft.bindings.map(
      (binding) => structuredClone(binding) as ComposerInvocationBinding,
    ),
  };
}

export function selectInvocation<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  text: string,
  selected: AgentInvocationSelection,
  label?: string,
): ComposerDraft<TAttachment, TReply> {
  return normalizeDraft({
    ...draft,
    text,
    cursor: text.length,
    invocationDraft: selectComposerInvocation(cloneInvocationDraftOf(draft), text, selected, label),
  });
}

export function selectReference<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  text: string,
  selected: ComposerReferenceBinding,
): ComposerDraft<TAttachment, TReply> {
  return normalizeDraft({
    ...draft,
    text,
    cursor: text.length,
    invocationDraft: selectComposerReference(cloneInvocationDraftOf(draft), text, selected),
  });
}

export function applyHistoryEntry<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  body: string,
  bindings: readonly ComposerInvocationBinding[],
): ComposerDraft<TAttachment, TReply> {
  return normalizeDraft({
    ...draft,
    text: body,
    cursor: body.length,
    invocationDraft: { body, bindings: bindings.map((binding) => structuredClone(binding)) },
  });
}

export function insertQuote<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  quote: string,
  source: DiscussionSource,
): ComposerDraft<TAttachment, TReply> {
  const next = insertQuoteIntoDraft(draft.text, draft.cursor, quote, source);
  return normalizeDraft({
    ...draft,
    text: next.value,
    cursor: next.cursor,
    workspaceTarget: null,
  });
}

export function insertMention<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  mention: string,
): ComposerDraft<TAttachment, TReply> {
  const next = insertMentionIntoDraft(draft.text, draft.cursor, mention);
  return normalizeDraft({
    ...draft,
    text: next.value,
    cursor: next.cursor,
    workspaceTarget: null,
  });
}

export function insertHandoff<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  source: string,
): ComposerDraft<TAttachment, TReply> {
  const next = insertHandoffIntoDraft(draft.text, source);
  return normalizeDraft({
    ...draft,
    text: next.value,
    cursor: next.cursor,
    workspaceTarget: null,
  });
}

export function setWorkspaceTarget<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  workspaceTarget: string | null,
): ComposerDraft<TAttachment, TReply> {
  if (draft.workspaceTarget === workspaceTarget) return draft;
  return normalizeDraft({ ...draft, workspaceTarget });
}

export function setAttachments<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  next: readonly TAttachment[] | ((current: readonly TAttachment[]) => readonly TAttachment[]),
): ComposerDraft<TAttachment, TReply> {
  const resolved = typeof next === "function" ? next(draft.attachments) : next;
  return normalizeDraft({ ...draft, attachments: resolved });
}

export function aliasPicture<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  fromRef: string,
  toId: string,
): ComposerDraft<TAttachment, TReply> {
  if (!fromRef || !toId || draft.pictureAliases[fromRef] === toId) return draft;
  return normalizeDraft({
    ...draft,
    pictureAliases: { ...draft.pictureAliases, [fromRef]: toId },
  });
}

/** Resolves an inline picture reference through its alias chain (cycle-safe, max 8 hops). */
export function resolvePictureRef<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(draft: ComposerDraft<TAttachment, TReply>, ref: string): string {
  let id = ref;
  for (let step = 0; step < 8 && Object.prototype.hasOwnProperty.call(draft.pictureAliases, id); step += 1) {
    id = draft.pictureAliases[id]!;
  }
  return id;
}

export function setReplyTarget<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  replyTarget: TReply | null,
): ComposerDraft<TAttachment, TReply> {
  if (draft.replyTarget === replyTarget) return draft;
  return normalizeDraft({ ...draft, replyTarget });
}

/**
 * Clears `replyTarget` if and only if the recalled/deleted message is the
 * reply target itself.
 */
export function reconcileRecalled<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  messageId: string,
): ComposerDraft<TAttachment, TReply> {
  if (!draft.replyTarget || draft.replyTarget.messageId !== messageId) return draft;
  return normalizeDraft<TAttachment, TReply>({ ...draft, replyTarget: null });
}

export function setDiscussionQuote<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  discussionQuote: Readonly<DiscussionQuote> | null,
): ComposerDraft<TAttachment, TReply> {
  if (sameQuote(draft.discussionQuote, discussionQuote)) return draft;
  return normalizeDraft({ ...draft, discussionQuote });
}

export function setImplicitWebQuote<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  implicitWebQuote: Readonly<DiscussionQuote> | null,
): ComposerDraft<TAttachment, TReply> {
  if (sameQuote(draft.implicitWebQuote, implicitWebQuote)) return draft;
  return normalizeDraft({ ...draft, implicitWebQuote });
}

export function clearImplicitWebQuote<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(draft: ComposerDraft<TAttachment, TReply>): ComposerDraft<TAttachment, TReply> {
  return setImplicitWebQuote(draft, null);
}

export function clearAllImplicitWebQuotes<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(book: DraftBook<TAttachment, TReply>): DraftBook<TAttachment, TReply> {
  let next = book;
  for (const [key, draft] of book.drafts.entries()) {
    if (draft.implicitWebQuote !== null) {
      next = overChannel(next, key, clearImplicitWebQuote);
    }
  }
  return next;
}

function attachmentIdOf(attachment: unknown): string | undefined {
  if (attachment && typeof attachment === "object" && "id" in attachment) {
    const id = (attachment as { id?: unknown }).id;
    return typeof id === "string" ? id : undefined;
  }
  return undefined;
}

/**
 * Conservation split on send: partitions `draft` into `{ sent, remaining }`.
 *
 * - When `snapshot` is omitted: everything is sent, `remaining` is `emptyDraft()`.
 * - When `snapshot.text` is a prefix of `draft.text`: `sent.text + remaining.text === draft.text`,
 *   conserving any suffix typed during an async pre-send step (digest / quote prepend).
 * - When `snapshot.attachmentIds` is supplied: `sent.attachments` and `remaining.attachments`
 *   partition `draft.attachments` exactly without dropping attachments added mid-send.
 */
export function splitDraftForSend<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  snapshot?: SendCommitSnapshot,
): {
  readonly sent: SentDraftSlice<TAttachment, TReply>;
  readonly remaining: ComposerDraft<TAttachment, TReply>;
} {
  let sentText: string;
  let remainingText: string;
  let remainingCursor: number;

  if (snapshot?.text === undefined) {
    sentText = draft.text;
    remainingText = "";
    remainingCursor = 0;
  } else if (draft.text.startsWith(snapshot.text)) {
    sentText = snapshot.text;
    remainingText = draft.text.slice(snapshot.text.length);
    remainingCursor = Math.max(0, draft.cursor - snapshot.text.length);
  } else {
    // The user rewrote earlier text while send preparation was in flight: keep their live text intact.
    sentText = snapshot.text;
    remainingText = draft.text;
    remainingCursor = draft.cursor;
  }

  let sentAttachments: readonly TAttachment[];
  let remainingAttachments: readonly TAttachment[];
  if (snapshot?.attachmentIds === undefined) {
    sentAttachments = draft.attachments;
    remainingAttachments = EMPTY_ATTACHMENTS as readonly TAttachment[];
  } else {
    const sentIdSet = new Set(snapshot.attachmentIds);
    const sentList: TAttachment[] = [];
    const remainingList: TAttachment[] = [];
    for (const attachment of draft.attachments) {
      const id = attachmentIdOf(attachment);
      if (id !== undefined && sentIdSet.has(id)) {
        sentList.push(attachment);
      } else {
        remainingList.push(attachment);
      }
    }
    sentAttachments = Object.freeze(sentList);
    remainingAttachments = Object.freeze(remainingList);
  }

  const sent: SentDraftSlice<TAttachment, TReply> = Object.freeze({
    text: sentText,
    attachments: sentAttachments,
    workspaceTarget: draft.workspaceTarget,
    replyTarget: draft.replyTarget,
    discussionQuote: draft.discussionQuote,
    implicitWebQuote: draft.implicitWebQuote,
  });

  const remaining: ComposerDraft<TAttachment, TReply> =
    remainingText.length === 0 && remainingAttachments.length === 0
      ? emptyDraft<TAttachment, TReply>()
      : normalizeDraft<TAttachment, TReply>({
          text: remainingText,
          cursor: remainingCursor,
          invocationDraft: draft.invocationDraft,
          workspaceTarget: null,
          attachments: remainingAttachments,
          pictureAliases: remainingText.length > 0 ? draft.pictureAliases : EMPTY_ALIASES,
          replyTarget: null,
          discussionQuote: null,
          implicitWebQuote: null,
        });

  return Object.freeze({ sent, remaining });
}

/** Pure `Draft → Draft` commit after a send completes: returns the conserved `remaining` draft. */
export function commitSent<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  draft: ComposerDraft<TAttachment, TReply>,
  snapshot?: SendCommitSnapshot,
): ComposerDraft<TAttachment, TReply> {
  return splitDraftForSend(draft, snapshot).remaining;
}

// ---------------------------------------------------------------------------
// Pure persistence codec
// ---------------------------------------------------------------------------

function resolveDraftStorage(
  userId: string | null | undefined,
  storage?: StorageLike | null,
): { readonly key: string; readonly target: StorageLike } | null {
  if (!userId) return null;
  let target: StorageLike | null = storage ?? null;
  if (storage === undefined) {
    try {
      target = typeof window === "undefined" ? null : window.sessionStorage;
    } catch {
      return null;
    }
  }
  return target ? { key: `${COMPOSER_DRAFTS_STORAGE_PREFIX}${userId}`, target } : null;
}

function isValidInvocationBinding(value: unknown): value is ComposerInvocationBinding {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (
    !Number.isSafeInteger(candidate.start) ||
    !Number.isSafeInteger(candidate.end) ||
    (candidate.start as number) < 0 ||
    (candidate.end as number) < (candidate.start as number) ||
    typeof candidate.text !== "string"
  ) {
    return false;
  }
  if ("reference" in candidate) return typeof candidate.reference === "string";
  return "target" in candidate && Boolean(candidate.target) && typeof candidate.target === "object";
}

function parsePersistedInvocationDraft(value: unknown, text: string): ComposerInvocationDraft | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as { body?: unknown; bindings?: unknown };
  if (typeof candidate.body !== "string" || !Array.isArray(candidate.bindings)) return undefined;
  const bindings = candidate.bindings.filter(isValidInvocationBinding);
  if (bindings.length === 0) return undefined;
  const normalized = updateComposerInvocationDraft({ body: candidate.body, bindings }, text);
  return normalized.bindings.length > 0 ? normalized : undefined;
}

function encodePersistedDraftEntries(
  entries: Iterable<readonly [string, { readonly text: string; readonly invocationDraft?: ReadonlyComposerInvocationDraft; readonly workspaceTarget: string | null }]>,
): string | null {
  const serializable: [string, PersistedDraftRecord][] = [];
  for (const [channelId, draft] of entries) {
    if (!channelId || (draft.text.length === 0 && draft.workspaceTarget === null)) continue;
    const entry: PersistedDraftRecord = {
      text: draft.text,
      ...(draft.invocationDraft?.bindings.length
        ? {
            invocationDraft: {
              body: draft.invocationDraft.body,
              bindings: draft.invocationDraft.bindings.map(
                (binding) => structuredClone(binding) as ComposerInvocationBinding,
              ),
            },
          }
        : {}),
      workspaceTarget: draft.workspaceTarget,
    };
    // A draft too large to save on its own is skipped so trimming never drops other channels' drafts for it.
    if (JSON.stringify({ [channelId]: entry }).length > MAX_PERSISTED_DRAFTS_BYTES) continue;
    serializable.push([channelId, entry]);
  }
  const recent = serializable.slice(-MAX_PERSISTED_DRAFTS);
  if (recent.length === 0) return null;
  // Trim oldest entries until the serialized payload stays inside the byte budget.
  for (let start = 0; start < recent.length; start += 1) {
    const serialized = JSON.stringify(Object.fromEntries(recent.slice(start)));
    if (serialized.length <= MAX_PERSISTED_DRAFTS_BYTES) return serialized;
  }
  return null;
}

function decodePersistedDraftEntries(raw: string | null | undefined): [string, PersistedDraftRecord][] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const entries: [string, PersistedDraftRecord][] = [];
  for (const [channelId, entry] of Object.entries(parsed as Record<string, unknown>)) {
    if (!channelId || !entry || typeof entry !== "object") continue;
    const candidate = entry as Record<string, unknown>;
    const text = typeof candidate.text === "string" ? candidate.text : "";
    const workspaceTarget = typeof candidate.workspaceTarget === "string" ? candidate.workspaceTarget : null;
    if (text.length === 0 && workspaceTarget === null) continue;
    const invocationDraft = parsePersistedInvocationDraft(candidate.invocationDraft, text);
    entries.push([
      channelId,
      {
        text,
        ...(invocationDraft ? { invocationDraft } : {}),
        workspaceTarget,
      },
    ]);
    if (entries.length >= MAX_PERSISTED_DRAFTS) break;
  }
  return entries;
}

export function encodeDraftBook<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(book: DraftBook<TAttachment, TReply>): string | null {
  return encodePersistedDraftEntries(book.drafts.entries());
}

export function decodeDraftBook<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  account: AccountId | null,
  rawJson: string | null | undefined,
): DraftBook<TAttachment, TReply> {
  const entries = decodePersistedDraftEntries(rawJson);
  const drafts = new Map<ChannelKey, ComposerDraft<TAttachment, TReply>>();
  for (const [channelId, entry] of entries) {
    const key = channelKey(channelId);
    drafts.set(
      key,
      normalizeDraft({
        ...emptyDraft<TAttachment, TReply>(),
        text: entry.text,
        cursor: entry.text.length,
        ...(entry.invocationDraft ? { invocationDraft: entry.invocationDraft } : {}),
        workspaceTarget: entry.workspaceTarget,
      }),
    );
  }
  return Object.freeze({ accountId: account, drafts });
}

/**
 * Merges hydrated drafts into `current` without overwriting any channel that
 * already has live in-memory edits.
 */
export function mergeHydratedDraftBook<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  current: DraftBook<TAttachment, TReply>,
  hydrated: DraftBook<TAttachment, TReply>,
): DraftBook<TAttachment, TReply> {
  let changed = false;
  const merged = new Map<ChannelKey, ComposerDraft<TAttachment, TReply>>();
  for (const [key, draft] of hydrated.drafts.entries()) {
    if (!current.drafts.has(key)) {
      merged.set(key, draft);
      changed = true;
    }
  }
  if (!changed) return current;
  for (const [key, draft] of current.drafts.entries()) {
    merged.set(key, draft);
  }
  return Object.freeze({ accountId: current.accountId, drafts: merged });
}

/**
 * Account-isolated `DraftBook` constructor (Law #8): constructs a `DraftBook`
 * solely from `account` and its own storage slot, never taking another
 * account's state.
 */
export function createDraftBook<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(
  account: AccountId | null,
  storage?: StorageLike | null,
): DraftBook<TAttachment, TReply> {
  const resolved = resolveDraftStorage(account, storage);
  if (!resolved) return emptyDraftBook<TAttachment, TReply>(account);
  let raw: string | null = null;
  try {
    raw = resolved.target.getItem(resolved.key);
  } catch {
    return emptyDraftBook<TAttachment, TReply>(account);
  }
  return decodeDraftBook<TAttachment, TReply>(account, raw);
}

export function persistDraftBook<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(book: DraftBook<TAttachment, TReply>, storage?: StorageLike | null): void {
  const resolved = resolveDraftStorage(book.accountId, storage);
  if (!resolved) return;
  const serialized = encodeDraftBook(book);
  try {
    if (serialized === null) {
      resolved.target.removeItem(resolved.key);
    } else {
      resolved.target.setItem(resolved.key, serialized);
    }
  } catch {
    // Private browsing or quota limits must never interrupt typing.
  }
}

export function clearPersistedDraftBook(
  userId: string | null | undefined,
  storage?: StorageLike | null,
): void {
  persistDraftBook(emptyDraftBook(userId ? accountId(userId) : null), storage);
}
