import type { QueryResultRow } from "pg";
import {
  parseNaturalInstanceId,
  type PageCursorTrailEntry,
  type PageCursorTrailScope,
  type PageCursorTrailVerb,
} from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";

export const MAX_CURSOR_TRAIL_BATCH = 20;
export const MAX_CURSOR_TRAIL_LIST = 200;
export const DEFAULT_CURSOR_TRAIL_LIST = 120;
const MAX_CURSOR_TRAIL_CANDIDATE_PAGES = 500;

export interface InsertPageCursorTrailInput {
  readonly spaceId: string;
  readonly conversationId: string;
  readonly pageId: string;
  readonly blockId?: string;
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly actorName?: string;
  readonly verb: PageCursorTrailVerb;
  readonly scope: PageCursorTrailScope;
  readonly revision?: number | null;
  readonly baseRevision?: number | null;
  readonly charOffset?: number | null;
  readonly charEnd?: number | null;
  readonly focusText?: string | null;
  readonly createdAt?: string;
}

interface PageCursorTrailRow extends QueryResultRow {
  event_id: string;
  conversation_id: string;
  page_id: string;
  block_id: string;
  actor_kind: "agent" | "user";
  actor_id: string;
  actor_name: string;
  verb: PageCursorTrailVerb;
  scope: PageCursorTrailScope;
  revision: string | number | null;
  base_revision: string | number | null;
  char_offset: number | null;
  char_end: number | null;
  focus_text: string | null;
  created_at: Date | string;
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function clampString(value: string | null | undefined, max: number): string {
  if (!value) return "";
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/**
 * Formats an Agent cursor-trail actor label with its channel instance ordinal
 * (e.g. `claude` + `<channelId>:2` -> `claude:2`) so multi-Agent reads stay
 * attributable per instance without duplicating or mutating human names.
 */
export function formatCursorTrailActorName(input: {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly actorName: string | null | undefined;
}): string {
  const trimmedName = clampString(input.actorName, 200);
  if (input.actorKind !== "agent") return trimmedName;
  const parsed = parseNaturalInstanceId(input.actorId);
  if (!parsed) return trimmedName;
  const suffix = `:${parsed.channelInstanceId}`;
  if (!trimmedName) return clampString(input.actorId, 200);
  if (trimmedName.endsWith(suffix)) return trimmedName;
  return clampString(`${trimmedName}${suffix}`, 200);
}

function normalizeFocusText(value: string | null | undefined): string | null {
  if (!value) return null;
  const single = value.replace(/\s+/gu, " ").trim();
  if (!single) return null;
  return single.length > 500 ? single.slice(0, 500) : single;
}

function validInt(value: number | null | undefined, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

/** Inserts one or more bounded Memory cursor trail rows inside an existing transaction. */
export async function insertPageCursorTrailInTx(
  tx: DatabaseTransaction,
  entries: readonly InsertPageCursorTrailInput[],
): Promise<number> {
  if (entries.length === 0) return 0;
  const boundedEntries = entries.slice(0, MAX_CURSOR_TRAIL_BATCH);
  let inserted = 0;
  for (const item of boundedEntries) {
    const spaceId = clampString(item.spaceId, 300);
    const conversationId = clampString(item.conversationId, 300);
    const pageId = clampString(item.pageId, 300);
    const actorId = clampString(item.actorId, 300);
    if (!spaceId || !conversationId || !pageId || !actorId) continue;
    const blockId = clampString(item.blockId, 300);
    const actorName = formatCursorTrailActorName({
      actorKind: item.actorKind,
      actorId,
      actorName: item.actorName,
    });
    const revision = validInt(item.revision, 1, Number.MAX_SAFE_INTEGER);
    const baseRevision = validInt(item.baseRevision, 0, Number.MAX_SAFE_INTEGER);
    const charOffset = validInt(item.charOffset, 0, 10_000_000);
    const rawCharEnd = validInt(item.charEnd, 0, 10_000_000);
    const charEnd = rawCharEnd !== null && (charOffset === null || rawCharEnd >= charOffset) ? rawCharEnd : null;
    const focusText = normalizeFocusText(item.focusText);
    const createdAt = item.createdAt ?? new Date().toISOString();
    await tx.query({
      name: "page_cursor_trail_insert_v1",
      text: `INSERT INTO data.page_cursor_trail (
          space_id, event_id, conversation_id, page_id, block_id,
          actor_kind, actor_id, actor_name, verb, scope,
          revision, base_revision, char_offset, char_end, focus_text, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      values: [
        spaceId,
        crypto.randomUUID(),
        conversationId,
        pageId,
        blockId,
        item.actorKind,
        actorId,
        actorName,
        item.verb,
        item.scope,
        revision,
        baseRevision,
        charOffset,
        charEnd,
        focusText,
        createdAt,
      ],
      maxRows: 0,
    });
    inserted += 1;
  }
  return inserted;
}

/**
 * Lists distinct non-unlinked `page_id`s present in a conversation's cursor trail
 * so callers can scope `accessibleTree` strictly to those candidate pages instead
 * of scanning every page in the Space.
 */
export async function listConversationCursorTrailCandidatePageIdsInTx(
  tx: DatabaseTransaction,
  input: { readonly spaceId: string; readonly conversationId: string },
): Promise<string[]> {
  const rows = await tx.query<QueryResultRow & { page_id: string }>({
    name: "page_cursor_trail_candidate_pages_v1",
    text: `SELECT DISTINCT t.page_id
      FROM data.page_cursor_trail t
      WHERE t.space_id = $1
        AND t.conversation_id = $2
        AND NOT EXISTS (
          SELECT 1 FROM data.page_unlinks u
          WHERE u.space_id = t.space_id AND u.conversation_id = t.conversation_id AND u.page_id = t.page_id
        )
      LIMIT $3`,
    values: [input.spaceId, input.conversationId, MAX_CURSOR_TRAIL_CANDIDATE_PAGES],
    maxRows: MAX_CURSOR_TRAIL_CANDIDATE_PAGES,
  });
  return rows.map((row) => row.page_id);
}

/**
 * Lists authorized Memory cursor trail events for a Flow conversation, strictly scoped
 * to pages in the caller's `accessiblePages` map and excluding explicitly unlinked pages.
 */
export async function listConversationCursorTrailInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly conversationId: string;
    readonly accessiblePages: ReadonlyMap<string, { readonly title: string; readonly headRevision: number }>;
    readonly limit?: number;
  },
): Promise<PageCursorTrailEntry[]> {
  if (input.accessiblePages.size === 0) return [];
  const limit = Math.max(
    1,
    Math.min(MAX_CURSOR_TRAIL_LIST, Math.floor(input.limit ?? DEFAULT_CURSOR_TRAIL_LIST)),
  );
  const pageIds = [...input.accessiblePages.keys()];
  const rows = await tx.query<PageCursorTrailRow>({
    name: "page_cursor_trail_list_by_conversation_v1",
    text: `SELECT t.event_id, t.conversation_id, t.page_id, t.block_id,
        t.actor_kind, t.actor_id, t.actor_name, t.verb, t.scope,
        t.revision::text, t.base_revision::text, t.char_offset, t.char_end,
        t.focus_text, t.created_at
      FROM data.page_cursor_trail t
      WHERE t.space_id = $1
        AND t.conversation_id = $2
        AND t.page_id = ANY($3::text[])
        AND NOT EXISTS (
          SELECT 1 FROM data.page_unlinks u
          WHERE u.space_id = t.space_id AND u.conversation_id = t.conversation_id AND u.page_id = t.page_id
        )
      ORDER BY t.created_at DESC, t.event_id DESC
      LIMIT $4`,
    values: [input.spaceId, input.conversationId, pageIds, limit],
    maxRows: limit,
  });
  return [...rows]
    .reverse()
    .map((row) => {
      const pageMeta = input.accessiblePages.get(row.page_id)!;
      return {
        eventId: row.event_id,
        conversationId: row.conversation_id,
        pageId: row.page_id,
        pageTitle: pageMeta.title,
        headRevision: pageMeta.headRevision,
        blockId: row.block_id,
        actorKind: row.actor_kind,
        actorId: row.actor_id,
        actorName: formatCursorTrailActorName({
          actorKind: row.actor_kind,
          actorId: row.actor_id,
          actorName: row.actor_name,
        }),
        verb: row.verb,
        scope: row.scope,
        revision: row.revision === null ? null : Number(row.revision),
        baseRevision: row.base_revision === null ? null : Number(row.base_revision),
        charOffset: row.char_offset,
        charEnd: row.char_end,
        focusText: row.focus_text,
        createdAt: iso(row.created_at),
      };
    });
}
