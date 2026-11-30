/**
 * Pure functional algebra for per-account, per-channel Composer drafts.
 *
 * Zero React, zero DOM, zero ProseMirror, zero clock dependencies.
 * Every per-channel update passes through `overChannel(book, channel, fn)` which
 * freezes stored records, defends against in-place mutation, and preserves `===`
 * reference identity for untouched channels.
 */

import {
  discussionHead,
  discussionHeadsIn,
  sameValue,
  type AgentInvocationSelection,
  type ChannelAttachment,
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
import type { TimelineItem } from "./workspace-shell-message-model";

const STORAGE_PREFIX = "xmatrix:composer-drafts:v1:";
const MAX_PERSISTED_DRAFTS = 20;
const MAX_PERSISTED_BYTES = 64 * 1024;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type AccountId = string & { readonly __brand: "AccountId" };
export type ChannelKey = string & { readonly __brand: "ChannelKey" };

export const accountId = (value: string): AccountId => value as AccountId;
export const channelKey = (value: string): ChannelKey => value as ChannelKey;

export type ComposerDraft = {
  readonly text: string;
  readonly cursor: number;
  readonly invocationDraft?: ComposerInvocationDraft;
  readonly workspaceTarget: string | null;
  readonly attachments: readonly ChannelAttachment[];
  readonly pictureAliases: Readonly<Record<string, string>>;
  readonly replyTarget: TimelineItem | null;
  readonly discussionQuote: Readonly<DiscussionQuote> | null;
  readonly implicitWebQuote: Readonly<DiscussionQuote> | null;
};

export type DraftBook = {
  readonly accountId: AccountId | null;
  readonly drafts: ReadonlyMap<ChannelKey, ComposerDraft>;
};

export type SendCommitSnapshot = {
  readonly text?: string;
  readonly attachmentIds?: readonly string[];
};

type PersistedDraftRecord = {
  readonly text: string;
  readonly invocationDraft?: ComposerInvocationDraft;
  readonly workspaceTarget: string | null;
};

const EMPTY_ATTACHMENTS: readonly ChannelAttachment[] = Object.freeze([]);
const EMPTY_ALIASES: Readonly<Record<string, string>> = Object.freeze({});
const EMPTY_DRAFT: ComposerDraft = Object.freeze({
  text: "",
  cursor: 0,
  workspaceTarget: null,
  attachments: EMPTY_ATTACHMENTS,
  pictureAliases: EMPTY_ALIASES,
  replyTarget: null,
  discussionQuote: null,
  implicitWebQuote: null,
});

export const emptyDraft = (): ComposerDraft => EMPTY_DRAFT;

export function isDraftEmpty(draft: ComposerDraft): boolean {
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

const clampCursor = (cursor: number, length: number) =>
  Number.isFinite(cursor) ? Math.max(0, Math.min(Math.trunc(cursor), length)) : length;

const freezeRecord = <T>(value: T): T =>
  value && typeof value === "object" && !Object.isFrozen(value)
    ? (Object.freeze({ ...(value as Record<string, unknown>) }) as T)
    : value;

const cloneRecord = <T>(value: T): T =>
  value && typeof value === "object" ? ({ ...(value as Record<string, unknown>) } as T) : value;

function cloneInvocationDraft(draft: ComposerInvocationDraft | undefined): ComposerInvocationDraft | undefined {
  if (!draft) return undefined;
  return { body: draft.body, bindings: draft.bindings.map((b) => structuredClone(b)) };
}

function freezeInvocationDraft(draft: ComposerInvocationDraft | undefined, text: string): ComposerInvocationDraft | undefined {
  if (!draft || draft.bindings.length === 0) return undefined;
  const normalized = updateComposerInvocationDraft(cloneInvocationDraft(draft), text);
  if (normalized.bindings.length === 0) return undefined;
  return Object.freeze({
    body: normalized.body,
    bindings: Object.freeze(normalized.bindings.map((b) => Object.freeze(b))),
  });
}

export function normalizeDraft(draft: ComposerDraft): ComposerDraft {
  if (isDraftEmpty(draft)) return emptyDraft();
  const text = draft.text;
  const invocationDraft = freezeInvocationDraft(draft.invocationDraft, text);
  return Object.freeze({
    text,
    cursor: clampCursor(draft.cursor, text.length),
    ...(invocationDraft ? { invocationDraft } : {}),
    workspaceTarget: draft.workspaceTarget,
    attachments: draft.attachments.length === 0 ? EMPTY_ATTACHMENTS : Object.freeze(draft.attachments.map(freezeRecord)),
    pictureAliases: Object.keys(draft.pictureAliases).length === 0 ? EMPTY_ALIASES : Object.freeze({ ...draft.pictureAliases }),
    replyTarget: draft.replyTarget ? freezeRecord(draft.replyTarget) : null,
    discussionQuote: draft.discussionQuote ? freezeRecord(draft.discussionQuote) : null,
    implicitWebQuote: draft.implicitWebQuote ? freezeRecord(draft.implicitWebQuote) : null,
  });
}

function detachDraft(draft: ComposerDraft): ComposerDraft {
  const invocationDraft = cloneInvocationDraft(draft.invocationDraft);
  return {
    text: draft.text,
    cursor: draft.cursor,
    ...(invocationDraft ? { invocationDraft } : {}),
    workspaceTarget: draft.workspaceTarget,
    attachments: draft.attachments.map(cloneRecord),
    pictureAliases: { ...draft.pictureAliases },
    replyTarget: draft.replyTarget ? cloneRecord(draft.replyTarget) : null,
    discussionQuote: draft.discussionQuote ? { ...draft.discussionQuote } : null,
    implicitWebQuote: draft.implicitWebQuote ? { ...draft.implicitWebQuote } : null,
  };
}

export const emptyDraftBook = (account: AccountId | null = null): DraftBook =>
  Object.freeze({ accountId: account, drafts: new Map<ChannelKey, ComposerDraft>() });

export const readChannel = (book: DraftBook, channel: ChannelKey | null | undefined): ComposerDraft =>
  (channel ? book.drafts.get(channel) : undefined) ?? emptyDraft();

/** Single channel-scoped lens combinator guaranteeing cross-channel isolation and `===` identity on untouched channels. */
export function overChannel(
  book: DraftBook,
  channel: ChannelKey,
  transform: (draft: ComposerDraft) => ComposerDraft,
): DraftBook {
  if (!channel) return book;
  const current = readChannel(book, channel);
  const normalized = normalizeDraft(transform(detachDraft(current)));
  const nextEmpty = isDraftEmpty(normalized);
  const hadEntry = book.drafts.has(channel);
  if (nextEmpty && !hadEntry) return book;
  if (!nextEmpty && hadEntry && sameValue(current, normalized)) return book;

  const nextDrafts = new Map(book.drafts);
  nextDrafts.delete(channel);
  if (!nextEmpty) nextDrafts.set(channel, normalized);
  return Object.freeze({ accountId: book.accountId, drafts: nextDrafts });
}

export const hasAnyDraftAttachments = (book: DraftBook): boolean =>
  Array.from(book.drafts.values()).some((draft) => draft.attachments.length > 0);

// --- Pure text-block insertion primitives ---

export function insertQuoteIntoDraft(
  draft: string,
  cursor: number,
  quote: string,
  source: DiscussionSource,
): { value: string; cursor: number } {
  let caret = Math.max(0, Math.min(cursor, draft.length));
  for (const head of discussionHeadsIn(draft)) {
    if (caret >= head.start && caret < head.end) caret = head.end;
  }
  return putBlockInDraft(
    draft,
    caret,
    discussionHead(quote, source).split("\n").slice(0, -1),
    (lineAbove) => /^(?:>|— \[)/u.test(lineAbove),
  );
}

export function insertMentionIntoDraft(draft: string, cursor: number, mention: string): { value: string; cursor: number } {
  const target = mention.trim().replace(/^[@＠]/u, "");
  if (!target) return { value: draft, cursor };
  const bounded = Math.min(Math.max(cursor, 0), draft.length);
  const before = draft.slice(0, bounded);
  const insert = `${before && !/\s$/u.test(before) ? " " : ""}@${target} `;
  return { value: `${before}${insert}${draft.slice(bounded)}`, cursor: before.length + insert.length };
}

// --- Pure Draft → Draft endomorphisms ---

export const patchDraft = (draft: ComposerDraft, patch: Partial<ComposerDraft>): ComposerDraft =>
  normalizeDraft({ ...draft, ...patch });

export const editText = (draft: ComposerDraft, text: string, cursor = text.length): ComposerDraft =>
  normalizeDraft({ ...draft, text, cursor });

export const selectInvocation = (
  draft: ComposerDraft, text: string, selected: AgentInvocationSelection, label?: string,
): ComposerDraft =>
  normalizeDraft({
    ...draft,
    text,
    cursor: text.length,
    invocationDraft: selectComposerInvocation(cloneInvocationDraft(draft.invocationDraft), text, selected, label),
  });

export const selectReference = (
  draft: ComposerDraft, text: string, selected: ComposerReferenceBinding,
): ComposerDraft =>
  normalizeDraft({
    ...draft,
    text,
    cursor: text.length,
    invocationDraft: selectComposerReference(cloneInvocationDraft(draft.invocationDraft), text, selected),
  });

export const applyHistoryEntry = (
  draft: ComposerDraft, body: string, bindings: readonly ComposerInvocationBinding[],
): ComposerDraft =>
  normalizeDraft({ ...draft, text: body, cursor: body.length, invocationDraft: { body, bindings: bindings.map((b) => structuredClone(b)) } });

const applyInserted = (draft: ComposerDraft, next: { value: string; cursor: number }): ComposerDraft =>
  normalizeDraft({ ...draft, text: next.value, cursor: next.cursor, workspaceTarget: null });

export const insertQuote = (draft: ComposerDraft, quote: string, source: DiscussionSource): ComposerDraft =>
  applyInserted(draft, insertQuoteIntoDraft(draft.text, draft.cursor, quote, source));

export const insertMention = (draft: ComposerDraft, mention: string): ComposerDraft =>
  applyInserted(draft, insertMentionIntoDraft(draft.text, draft.cursor, mention));

export const insertHandoff = (draft: ComposerDraft, source: string): ComposerDraft =>
  applyInserted(draft, insertHandoffIntoDraft(draft.text, source));

export function aliasPicture(draft: ComposerDraft, fromRef: string, toId: string): ComposerDraft {
  if (!fromRef || !toId || draft.pictureAliases[fromRef] === toId) return draft;
  return normalizeDraft({ ...draft, pictureAliases: { ...draft.pictureAliases, [fromRef]: toId } });
}

export function resolvePictureRef(draft: ComposerDraft, ref: string): string {
  let id = ref;
  for (let step = 0; step < 8 && Object.prototype.hasOwnProperty.call(draft.pictureAliases, id); step += 1) {
    id = draft.pictureAliases[id]!;
  }
  return id;
}

/** Clears `replyTarget` if and only if the recalled/deleted message is the reply target itself. */
export const reconcileRecalled = (draft: ComposerDraft, messageId: string): ComposerDraft =>
  draft.replyTarget?.messageId === messageId ? normalizeDraft({ ...draft, replyTarget: null }) : draft;

export function clearAllImplicitWebQuotes(book: DraftBook): DraftBook {
  let next = book;
  for (const [key, draft] of book.drafts) {
    if (draft.implicitWebQuote !== null) next = overChannel(next, key, (d) => patchDraft(d, { implicitWebQuote: null }));
  }
  return next;
}

/**
 * Conservation split on send: partitions `draft` into `{ sent, remaining }`.
 * Strict conservation holds when `snapshot.text` is a prefix of `draft.text`;
 * if the user rewrote earlier text mid-send, live edits are kept intact rather than dropped.
 */
export function splitDraftForSend(draft: ComposerDraft, snapshot?: SendCommitSnapshot) {
  const isPrefix = snapshot?.text !== undefined && draft.text.startsWith(snapshot.text);
  const sentText = snapshot?.text ?? draft.text;
  const remainingText = snapshot?.text === undefined ? "" : isPrefix ? draft.text.slice(snapshot.text.length) : draft.text;
  const remainingCursor = snapshot?.text === undefined ? 0 : isPrefix ? Math.max(0, draft.cursor - snapshot.text.length) : draft.cursor;

  let sentAttachments: readonly ChannelAttachment[] = draft.attachments;
  let remainingAttachments: readonly ChannelAttachment[] = EMPTY_ATTACHMENTS;
  if (snapshot?.attachmentIds !== undefined) {
    const sentIds = new Set(snapshot.attachmentIds);
    sentAttachments = Object.freeze(draft.attachments.filter((a) => sentIds.has(a.id)));
    remainingAttachments = Object.freeze(draft.attachments.filter((a) => !sentIds.has(a.id)));
  }

  const sent = Object.freeze({
    text: sentText,
    attachments: sentAttachments,
    workspaceTarget: draft.workspaceTarget,
    replyTarget: draft.replyTarget,
    discussionQuote: draft.discussionQuote,
    implicitWebQuote: draft.implicitWebQuote,
  });
  const remaining =
    remainingText.length === 0 && remainingAttachments.length === 0
      ? EMPTY_DRAFT
      : normalizeDraft({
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

export const commitSent = (draft: ComposerDraft, snapshot?: SendCommitSnapshot): ComposerDraft =>
  splitDraftForSend(draft, snapshot).remaining;

// --- Pure persistence codec ---

function resolveStorage(userId: string | null | undefined, storage?: StorageLike | null) {
  if (!userId) return null;
  let target: StorageLike | null = storage ?? null;
  if (storage === undefined) {
    try { target = typeof window === "undefined" ? null : window.sessionStorage; } catch { return null; }
  }
  return target ? { key: `${STORAGE_PREFIX}${userId}`, target } : null;
}

function isValidBinding(value: unknown): value is ComposerInvocationBinding {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  if (!Number.isSafeInteger(c.start) || !Number.isSafeInteger(c.end) || (c.start as number) < 0 ||
      (c.end as number) < (c.start as number) || typeof c.text !== "string") return false;
  return "reference" in c ? typeof c.reference === "string" : Boolean(c.target) && typeof c.target === "object";
}

function parsePersistedInvocation(value: unknown, text: string): ComposerInvocationDraft | undefined {
  if (!value || typeof value !== "object") return undefined;
  const c = value as { body?: unknown; bindings?: unknown };
  if (typeof c.body !== "string" || !Array.isArray(c.bindings)) return undefined;
  const bindings = c.bindings.filter(isValidBinding);
  if (bindings.length === 0) return undefined;
  const normalized = updateComposerInvocationDraft({ body: c.body, bindings }, text);
  return normalized.bindings.length > 0 ? normalized : undefined;
}

export function encodeDraftBook(book: DraftBook): string | null {
  const serializable: [string, PersistedDraftRecord][] = [];
  for (const [channelId, draft] of book.drafts) {
    if (!channelId || (draft.text.length === 0 && draft.workspaceTarget === null)) continue;
    const entry: PersistedDraftRecord = {
      text: draft.text,
      ...(draft.invocationDraft?.bindings.length ? { invocationDraft: cloneInvocationDraft(draft.invocationDraft) } : {}),
      workspaceTarget: draft.workspaceTarget,
    };
    // Skip any single oversized draft so it never forces other channels out of the budget.
    if (JSON.stringify({ [channelId]: entry }).length > MAX_PERSISTED_BYTES) continue;
    serializable.push([channelId, entry]);
  }
  const recent = serializable.slice(-MAX_PERSISTED_DRAFTS);
  for (let start = 0; start < recent.length; start += 1) {
    const serialized = JSON.stringify(Object.fromEntries(recent.slice(start)));
    if (serialized.length <= MAX_PERSISTED_BYTES) return serialized;
  }
  return null;
}

export function decodeDraftBook(account: AccountId | null, raw: string | null | undefined): DraftBook {
  if (!raw) return emptyDraftBook(account);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return emptyDraftBook(account); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return emptyDraftBook(account);
  const drafts = new Map<ChannelKey, ComposerDraft>();
  for (const [channelId, entry] of Object.entries(parsed as Record<string, unknown>)) {
    if (!channelId || !entry || typeof entry !== "object") continue;
    const c = entry as Record<string, unknown>;
    const text = typeof c.text === "string" ? c.text : "";
    const workspaceTarget = typeof c.workspaceTarget === "string" ? c.workspaceTarget : null;
    if (text.length === 0 && workspaceTarget === null) continue;
    const invocationDraft = parsePersistedInvocation(c.invocationDraft, text);
    drafts.set(channelKey(channelId), normalizeDraft({
      ...EMPTY_DRAFT,
      text,
      cursor: text.length,
      ...(invocationDraft ? { invocationDraft } : {}),
      workspaceTarget,
    }));
    if (drafts.size >= MAX_PERSISTED_DRAFTS) break;
  }
  return Object.freeze({ accountId: account, drafts });
}

export function mergeHydratedDraftBook(current: DraftBook, hydrated: DraftBook): DraftBook {
  let changed = false;
  const merged = new Map<ChannelKey, ComposerDraft>();
  for (const [key, draft] of hydrated.drafts) {
    if (!current.drafts.has(key)) { merged.set(key, draft); changed = true; }
  }
  if (!changed) return current;
  for (const [key, draft] of current.drafts) merged.set(key, draft);
  return Object.freeze({ accountId: current.accountId, drafts: merged });
}

/** Account-isolated constructor: reads only `account`'s own storage slot. */
export function createDraftBook(account: AccountId | null, storage?: StorageLike | null): DraftBook {
  const resolved = resolveStorage(account, storage);
  if (!resolved) return emptyDraftBook(account);
  try { return decodeDraftBook(account, resolved.target.getItem(resolved.key)); } catch { return emptyDraftBook(account); }
}

export function persistDraftBook(book: DraftBook, storage?: StorageLike | null): void {
  const resolved = resolveStorage(book.accountId, storage);
  if (!resolved) return;
  const serialized = encodeDraftBook(book);
  try {
    if (serialized === null) resolved.target.removeItem(resolved.key);
    else resolved.target.setItem(resolved.key, serialized);
  } catch { /* quota / private browsing must not interrupt typing */ }
}

export const clearPersistedDraftBook = (userId: string | null | undefined, storage?: StorageLike | null): void =>
  persistDraftBook(emptyDraftBook(userId ? accountId(userId) : null), storage);
