/** Pure functional algebra for per-account, per-channel Composer drafts (`overChannel` guarantees isolation & freezing). */

import {
  draftClampCursor,
  draftNormalizeWriteTargetMode,
  draftPlanMentionInsert,
  draftPlanSendSplit,
  draftShouldClearReplyOnRecall,
} from "@xmatrix/core-mbt";
import {
  discussionHead, discussionHeadsIn, sameValue,
  type AgentInvocationSelection, type ChannelAttachment, type DiscussionSource,
} from "@xmatrix/protocol";
import { insertHandoffIntoDraft } from "./auto-launch-completion";
import {
  selectComposerInvocation, selectComposerReference, updateComposerInvocationDraft,
  type ComposerInvocationBinding, type ComposerInvocationDraft, type ComposerReferenceBinding,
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
  readonly writeTargetMode: "reply" | "under" | null;
  readonly discussionQuote: Readonly<DiscussionQuote> | null;
  readonly implicitWebQuote: Readonly<DiscussionQuote> | null;
};

export type DraftBook = { readonly accountId: AccountId | null; readonly drafts: ReadonlyMap<ChannelKey, ComposerDraft> };
export type SendCommitSnapshot = { readonly text?: string; readonly attachmentIds?: readonly string[] };

const EMPTY_ATTACHMENTS: readonly ChannelAttachment[] = Object.freeze([]);
const EMPTY_ALIASES: Readonly<Record<string, string>> = Object.freeze({});
const EMPTY_DRAFT: ComposerDraft = Object.freeze({
  text: "", cursor: 0, workspaceTarget: null, attachments: EMPTY_ATTACHMENTS,
  pictureAliases: EMPTY_ALIASES, replyTarget: null, writeTargetMode: null, discussionQuote: null, implicitWebQuote: null,
});

export const emptyDraft = (): ComposerDraft => EMPTY_DRAFT;
export const isDraftEmpty = (d: ComposerDraft): boolean =>
  !d.text.length && d.workspaceTarget === null && !d.attachments.length && !Object.keys(d.pictureAliases).length &&
  d.replyTarget === null && d.writeTargetMode === null && d.discussionQuote === null && d.implicitWebQuote === null;

const copyObj = <T>(v: T): T => (v && typeof v === "object" ? ({ ...(v as Record<string, unknown>) } as T) : v);
const freezeObj = <T>(v: T): T => (v && typeof v === "object" && !Object.isFrozen(v) ? Object.freeze(copyObj(v)) : v);
const cloneInv = (d: ComposerInvocationDraft | undefined): ComposerInvocationDraft | undefined =>
  d ? { body: d.body, bindings: d.bindings.map((b) => structuredClone(b)) } : undefined;

export function normalizeDraft(draft: ComposerDraft): ComposerDraft {
  if (isDraftEmpty(draft)) return emptyDraft();
  const inv = draft.invocationDraft?.bindings.length ? updateComposerInvocationDraft(cloneInv(draft.invocationDraft), draft.text) : undefined;
  const invocationDraft = inv?.bindings.length
    ? Object.freeze({ body: inv.body, bindings: Object.freeze(inv.bindings.map((b) => Object.freeze(b))) })
    : undefined;
  return Object.freeze({
    text: draft.text,
    cursor: draftClampCursor(draft.cursor, draft.text.length),
    ...(invocationDraft ? { invocationDraft } : {}),
    workspaceTarget: draft.workspaceTarget,
    attachments: draft.attachments.length ? Object.freeze(draft.attachments.map(freezeObj)) : EMPTY_ATTACHMENTS,
    pictureAliases: Object.keys(draft.pictureAliases).length ? Object.freeze({ ...draft.pictureAliases }) : EMPTY_ALIASES,
    replyTarget: draft.replyTarget ? freezeObj(draft.replyTarget) : null,
    writeTargetMode: draftNormalizeWriteTargetMode(Boolean(draft.replyTarget), draft.writeTargetMode),
    discussionQuote: draft.discussionQuote ? freezeObj(draft.discussionQuote) : null,
    implicitWebQuote: draft.implicitWebQuote ? freezeObj(draft.implicitWebQuote) : null,
  });
}

const detachDraft = (d: ComposerDraft): ComposerDraft => ({
  text: d.text, cursor: d.cursor, ...(d.invocationDraft ? { invocationDraft: cloneInv(d.invocationDraft) } : {}),
  workspaceTarget: d.workspaceTarget, attachments: d.attachments.map(copyObj), pictureAliases: { ...d.pictureAliases },
  replyTarget: d.replyTarget ? copyObj(d.replyTarget) : null,
  writeTargetMode: d.replyTarget ? (d.writeTargetMode ?? null) : null,
  discussionQuote: d.discussionQuote ? { ...d.discussionQuote } : null,
  implicitWebQuote: d.implicitWebQuote ? { ...d.implicitWebQuote } : null,
});

export const emptyDraftBook = (account: AccountId | null = null): DraftBook =>
  Object.freeze({ accountId: account, drafts: new Map<ChannelKey, ComposerDraft>() });
export const readChannel = (book: DraftBook, channel: ChannelKey | null | undefined): ComposerDraft =>
  (channel ? book.drafts.get(channel) : undefined) ?? emptyDraft();

/** Single channel-scoped lens combinator guaranteeing cross-channel isolation and `===` identity on untouched channels. */
export function overChannel(book: DraftBook, channel: ChannelKey, transform: (draft: ComposerDraft) => ComposerDraft): DraftBook {
  if (!channel) return book;
  const current = readChannel(book, channel);
  const normalized = normalizeDraft(transform(detachDraft(current)));
  const nextEmpty = isDraftEmpty(normalized);
  const hadEntry = book.drafts.has(channel);
  if ((nextEmpty && !hadEntry) || (!nextEmpty && hadEntry && sameValue(current, normalized))) return book;
  const nextDrafts = new Map(book.drafts);
  nextDrafts.delete(channel);
  if (!nextEmpty) nextDrafts.set(channel, normalized);
  return Object.freeze({ accountId: book.accountId, drafts: nextDrafts });
}

export const hasAnyDraftAttachments = (book: DraftBook): boolean =>
  [...book.drafts.values()].some((draft) => draft.attachments.length > 0);

// --- Pure text-block insertion primitives ---

export function insertQuoteIntoDraft(draft: string, cursor: number, quote: string, source: DiscussionSource): { value: string; cursor: number } {
  let caret = Math.max(0, Math.min(cursor, draft.length));
  for (const head of discussionHeadsIn(draft)) if (caret >= head.start && caret < head.end) caret = head.end;
  return putBlockInDraft(draft, caret, discussionHead(quote, source).split("\n").slice(0, -1), (lineAbove) => /^(?:>|— \[)/u.test(lineAbove));
}

export function insertMentionIntoDraft(draft: string, cursor: number, mention: string): { value: string; cursor: number } {
  const target = mention.trim().replace(/^[@＠]/u, "");
  if (!target) return { value: draft, cursor };
  const splitAt = draftClampCursor(cursor, draft.length);
  const before = draft.slice(0, splitAt);
  const needsSpace = Boolean(before && !/\s$/u.test(before));
  const plan = draftPlanMentionInsert({ draftLen: draft.length, cursor, targetLen: target.length, needsLeadingSpace: needsSpace });
  const insert = `${needsSpace ? " " : ""}@${target} `;
  return { value: `${before}${insert}${draft.slice(plan.splitAt)}`, cursor: plan.nextCursor };
}

// --- Pure Draft → Draft endomorphisms ---

export const patchDraft = (draft: ComposerDraft, patch: Partial<ComposerDraft>): ComposerDraft => normalizeDraft({ ...draft, ...patch });
export const editText = (draft: ComposerDraft, text: string, cursor = text.length): ComposerDraft => normalizeDraft({ ...draft, text, cursor });
export const selectInvocation = (draft: ComposerDraft, text: string, selected: AgentInvocationSelection, label?: string): ComposerDraft =>
  normalizeDraft({ ...draft, text, cursor: text.length, invocationDraft: selectComposerInvocation(cloneInv(draft.invocationDraft), text, selected, label) });
export const selectReference = (draft: ComposerDraft, text: string, selected: ComposerReferenceBinding): ComposerDraft =>
  normalizeDraft({ ...draft, text, cursor: text.length, invocationDraft: selectComposerReference(cloneInv(draft.invocationDraft), text, selected) });
export const applyHistoryEntry = (draft: ComposerDraft, body: string, bindings: readonly ComposerInvocationBinding[]): ComposerDraft =>
  normalizeDraft({ ...draft, text: body, cursor: body.length, invocationDraft: { body, bindings: bindings.map((b) => structuredClone(b)) } });

const applyInserted = (draft: ComposerDraft, next: { value: string; cursor: number }): ComposerDraft =>
  normalizeDraft({ ...draft, text: next.value, cursor: next.cursor, workspaceTarget: null });
export const insertQuote = (draft: ComposerDraft, quote: string, source: DiscussionSource): ComposerDraft =>
  applyInserted(draft, insertQuoteIntoDraft(draft.text, draft.cursor, quote, source));
export const insertMention = (draft: ComposerDraft, mention: string): ComposerDraft =>
  applyInserted(draft, insertMentionIntoDraft(draft.text, draft.cursor, mention));
export const insertHandoff = (draft: ComposerDraft, source: string): ComposerDraft =>
  applyInserted(draft, insertHandoffIntoDraft(draft.text, source));

export const aliasPicture = (draft: ComposerDraft, fromRef: string, toId: string): ComposerDraft =>
  !fromRef || !toId || draft.pictureAliases[fromRef] === toId
    ? draft : normalizeDraft({ ...draft, pictureAliases: { ...draft.pictureAliases, [fromRef]: toId } });

export function resolvePictureRef(draft: ComposerDraft, ref: string): string {
  let id = ref;
  for (let step = 0; step < 8 && Object.prototype.hasOwnProperty.call(draft.pictureAliases, id); step += 1) id = draft.pictureAliases[id]!;
  return id;
}

/** Clears `replyTarget` if and only if the recalled/deleted message is the reply target itself. */
export const reconcileRecalled = (draft: ComposerDraft, messageId: string): ComposerDraft =>
  draftShouldClearReplyOnRecall(Boolean(draft.replyTarget), draft.replyTarget?.messageId === messageId)
    ? normalizeDraft({ ...draft, replyTarget: null, writeTargetMode: null })
    : draft;

export function clearAllImplicitWebQuotes(book: DraftBook): DraftBook {
  let next = book;
  for (const [key, draft] of book.drafts) {
    if (draft.implicitWebQuote !== null) next = overChannel(next, key, (d) => patchDraft(d, { implicitWebQuote: null }));
  }
  return next;
}

/** Conservation split on send: partitions `draft` into `{ sent, remaining }` without dropping mid-send edits. */
export function splitDraftForSend(draft: ComposerDraft, snapshot?: SendCommitSnapshot) {
  const hasSnapshot = snapshot?.text !== undefined;
  const isPrefix = hasSnapshot && draft.text.startsWith(snapshot.text!);
  const plan = draftPlanSendSplit({
    draftLen: draft.text.length,
    cursor: draft.cursor,
    hasSnapshot,
    snapshotLen: snapshot?.text?.length ?? 0,
    isPrefix,
  });
  const remainingText = plan.remainingLen === 0 ? "" : draft.text.slice(plan.remainingOffset, plan.remainingOffset + plan.remainingLen);
  const remainingCursor = plan.remainingCursor;
  const sentIds = snapshot?.attachmentIds ? new Set(snapshot.attachmentIds) : null;
  const sentAttachments = sentIds ? Object.freeze(draft.attachments.filter((a) => sentIds.has(a.id))) : draft.attachments;
  const remainingAttachments = sentIds ? Object.freeze(draft.attachments.filter((a) => !sentIds.has(a.id))) : EMPTY_ATTACHMENTS;
  const sent = Object.freeze({
    text: snapshot?.text ?? draft.text, attachments: sentAttachments, workspaceTarget: draft.workspaceTarget,
    replyTarget: draft.replyTarget, discussionQuote: draft.discussionQuote, implicitWebQuote: draft.implicitWebQuote,
  });
  const remaining = !remainingText.length && !remainingAttachments.length ? EMPTY_DRAFT : normalizeDraft({
    ...EMPTY_DRAFT, text: remainingText, cursor: remainingCursor, invocationDraft: draft.invocationDraft,
    attachments: remainingAttachments, pictureAliases: remainingText.length ? draft.pictureAliases : EMPTY_ALIASES,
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

const isValidBinding = (v: unknown): v is ComposerInvocationBinding => {
  if (!v || typeof v !== "object") return false;
  const c = v as Record<string, unknown>;
  if (!Number.isSafeInteger(c.start) || !Number.isSafeInteger(c.end) || (c.start as number) < 0 ||
      (c.end as number) < (c.start as number) || typeof c.text !== "string") return false;
  return "reference" in c ? typeof c.reference === "string" : Boolean(c.target) && typeof c.target === "object";
};

function parsePersistedInvocation(value: unknown, text: string): ComposerInvocationDraft | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { body, bindings } = value as { body?: unknown; bindings?: unknown };
  if (typeof body !== "string" || !Array.isArray(bindings)) return undefined;
  const valid = bindings.filter(isValidBinding);
  if (!valid.length) return undefined;
  const normalized = updateComposerInvocationDraft({ body, bindings: valid }, text);
  return normalized.bindings.length ? normalized : undefined;
}

export function encodeDraftBook(book: DraftBook): string | null {
  const serializable: [string, { text: string; invocationDraft?: ComposerInvocationDraft; workspaceTarget: string | null }][] = [];
  for (const [channelId, draft] of book.drafts) {
    if (!channelId || (!draft.text.length && draft.workspaceTarget === null)) continue;
    const entry = {
      text: draft.text,
      ...(draft.invocationDraft?.bindings.length ? { invocationDraft: cloneInv(draft.invocationDraft) } : {}),
      workspaceTarget: draft.workspaceTarget,
    };
    if (JSON.stringify({ [channelId]: entry }).length <= MAX_PERSISTED_BYTES) serializable.push([channelId, entry]);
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
    if (!text.length && workspaceTarget === null) continue;
    const invocationDraft = parsePersistedInvocation(c.invocationDraft, text);
    drafts.set(channelKey(channelId), normalizeDraft({
      ...EMPTY_DRAFT, text, cursor: text.length, ...(invocationDraft ? { invocationDraft } : {}), workspaceTarget,
    }));
    if (drafts.size >= MAX_PERSISTED_DRAFTS) break;
  }
  return Object.freeze({ accountId: account, drafts });
}

export function mergeHydratedDraftBook(current: DraftBook, hydrated: DraftBook): DraftBook {
  let changed = false;
  const merged = new Map<ChannelKey, ComposerDraft>();
  for (const [key, draft] of hydrated.drafts) if (!current.drafts.has(key)) { merged.set(key, draft); changed = true; }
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
