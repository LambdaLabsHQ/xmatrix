import type { QueryResultRow } from "pg";
import {
  canonicalPublicShareSegment,
  derivePublicSlugFromTitle,
  type ChannelGuestRecord,
  type ChannelSharingState,
  type ShareResolveResult,
} from "@xmatrix/protocol";
import { listStoredBlockRevisions } from "./block-revision-control.js";
import type { BlockRevisionRecord } from "./block-store.js";
import { channelCapabilityPredicate, requireChannelCapability } from "./channel-capability-policy.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { inActiveSpace, readInActiveSpace } from "./active-space.js";
import {
  PostgresPublicShareRouteDirectory,
  buildPublicChannelEtag,
  resolvePublicSlugUpdate,
  type PublicShareHead,
} from "./public-share-routes.js";
import { SpaceControlError } from "./space-control.js";

export type { ChannelGuestRecord, ChannelSharingState };

const MAX_CHANNEL_GUESTS = 50;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export interface ChannelReaderBlockRow {
  readonly messageId: string;
  readonly position: string | null;
  readonly sequence: number;
  readonly payloadBundleBase64: string;
  readonly authorKind: string;
  readonly authorId: string;
  readonly sentAt: string;
  readonly entityVersion?: number;
  readonly updatedAt?: string;
}

export interface ChannelPublicHistoryData {
  readonly spaceId: string;
  readonly channelId: string;
  readonly publicId: string | null;
  readonly blocks: readonly ChannelReaderBlockRow[];
  readonly blockRevisionsByMessageId: ReadonlyMap<string, readonly BlockRevisionRecord[]>;
}

export interface ChannelReaderMeta {
  readonly spaceId: string;
  readonly channelId: string;
  readonly publicId?: string | null;
  readonly publicSlug?: string | null;
  readonly publicHistoryEnabled?: boolean;
  readonly etag?: string;
  readonly canonicalSegment?: string;
  readonly spaceName: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly publishedAt: string | null;
  readonly role: "public" | "member" | "guest";
  readonly blocks: readonly ChannelReaderBlockRow[];
  /** True when the Flow exceeded the single-page payload safety budget and was truncated. */
  readonly truncated?: boolean;
}

interface ChannelShareRow extends QueryResultRow {
  channel_id: string;
  space_id: string;
  name: string;
  mode: string;
  published_at: Date | string | null;
  public_id?: string | null;
  public_slug?: string | null;
  public_history_enabled?: boolean | null;
  version?: string | number;
  agent_suggest_only: boolean;
  updated_at: Date | string;
}

interface GuestRow extends QueryResultRow {
  email: string;
  created_at: Date | string;
  opened_at: Date | string | null;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseGuestEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return email.length >= 3 && email.length <= 320 && EMAIL_PATTERN.test(email) ? email : null;
}

async function queryChannelWithSpace(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  requirePublic: boolean,
): Promise<(ChannelShareRow & { space_name: string }) | undefined> {
  const filter = requirePublic
    ? "c.mode = 'open' AND c.published_at IS NOT NULL"
    : "c.mode <> 'deleted'";
  const rows = await tx.query<ChannelShareRow & { space_name: string }>({
    name: requirePublic ? "channel_sharing_public_meta_v5" : "channel_sharing_shared_meta_v5",
    text: `SELECT c.channel_id, c.space_id, c.name, c.mode, c.published_at, c.public_id, c.public_slug,
        c.public_history_enabled, c.version, c.agent_suggest_only, c.updated_at, s.name AS space_name
      FROM data.channels c
      JOIN data.spaces s ON s.space_id = c.space_id
      WHERE c.space_id = $1 AND c.channel_id = $2 AND ${filter}
        AND NOT EXISTS (
          SELECT 1 FROM data.space_deletions sd
          WHERE sd.space_id = s.space_id AND sd.state <> 'restored'
        )
      LIMIT 1`,
    values: [spaceId, channelId],
    maxRows: 1,
  });
  return rows[0];
}

async function requireSharingAdmin(
  tx: DatabaseTransaction,
  spaceId: string,
  userId: string,
): Promise<void> {
  const [row] = await tx.query<QueryResultRow & { role: string }>({
    name: "channel_sharing_member_role_v1",
    text: "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1",
    values: [spaceId, userId],
    maxRows: 1,
  });
  if (!row) throw new SpaceControlError("channel_forbidden", 403, "Not a member of this Space");
  if (row.role !== "owner" && row.role !== "admin") {
    throw new SpaceControlError("channel_sharing_forbidden", 403, "Only Space owners and admins can manage sharing");
  }
}

async function loadChannelRow(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  lock = false,
): Promise<ChannelShareRow> {
  const [row] = await tx.query<ChannelShareRow>({
    name: lock ? "channel_sharing_channel_lock_v3" : "channel_sharing_channel_read_v3",
    text: `SELECT channel_id, space_id, name, mode, published_at, public_id, public_slug,
        public_history_enabled, agent_suggest_only, updated_at
      FROM data.channels
      WHERE space_id = $1 AND channel_id = $2 AND mode <> 'deleted'
      LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    values: [spaceId, channelId],
    maxRows: 1,
  });
  if (!row) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
  return row;
}

async function listGuests(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
): Promise<ChannelGuestRecord[]> {
  const rows = await tx.query<GuestRow>({
    name: "channel_guests_list_v1",
    text: `SELECT email, created_at, opened_at
      FROM data.channel_guests
      WHERE space_id = $1 AND channel_id = $2
      ORDER BY created_at ASC, email ASC`,
    values: [spaceId, channelId],
    maxRows: MAX_CHANNEL_GUESTS + 5,
  });
  return rows.map((row) => ({
    email: row.email,
    createdAt: toIsoString(row.created_at),
    openedAt: row.opened_at ? toIsoString(row.opened_at) : null,
  }));
}

interface ChannelMessagesStamp {
  readonly messageCount: number;
  readonly versionSum: string;
  readonly maxSequence: number;
  readonly maxMessageUpdatedAt: string;
}

async function readChannelMessagesStamp(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
): Promise<ChannelMessagesStamp> {
  const [row] = await tx.query<QueryResultRow & {
    msg_count: string | number;
    version_sum: string;
    max_seq: string | number;
    max_updated: Date | string | null;
  }>({
    name: "channel_sharing_messages_stamp_v2",
    text: `SELECT COUNT(*)::text AS msg_count,
        COALESCE(SUM(entity_version), 0)::text AS version_sum,
        COALESCE(MAX(timeline_sequence), 0)::text AS max_seq,
        MAX(updated_at) AS max_updated
      FROM data.messages
      WHERE space_id = $1 AND channel_id = $2
        AND COALESCE(container_kind, 'channel') = 'channel'
        AND deleted_at IS NULL AND recalled_at IS NULL
        AND message_kind = 'xmatrix.message.text'
        AND payload_bundle_base64 IS NOT NULL`,
    values: [spaceId, channelId],
    maxRows: 1,
  });
  return {
    messageCount: Number(row?.msg_count ?? 0),
    versionSum: String(row?.version_sum ?? "0"),
    maxSequence: Number(row?.max_seq ?? 0),
    maxMessageUpdatedAt: row?.max_updated ? toIsoString(row.max_updated) : "",
  };
}

const CHANNEL_READER_BATCH_SIZE = 500;
const CHANNEL_READER_MAX_PAYLOAD_BYTES = 16 * 1024 * 1024;
const MAX_SNAPSHOT_RETRIES = 3;

function stampsEqual(a: ChannelMessagesStamp, b: ChannelMessagesStamp): boolean {
  return (
    a.messageCount === b.messageCount
    && a.versionSum === b.versionSum
    && a.maxSequence === b.maxSequence
    && a.maxMessageUpdatedAt === b.maxMessageUpdatedAt
  );
}

interface ChannelBlocksReadResult {
  readonly blocks: ChannelReaderBlockRow[];
  readonly truncated: boolean;
}

interface ChannelReaderQueryRow extends QueryResultRow {
  message_id: string;
  position: string | null;
  timeline_sequence: string | number;
  payload_bundle_base64: string | null;
  author_kind: string;
  author_id: string;
  sent_at: Date | string;
  entity_version?: string | number | null;
  updated_at?: Date | string | null;
}

async function readChannelBlocks(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
): Promise<ChannelBlocksReadResult> {
  const out: ChannelReaderBlockRow[] = [];
  let totalPayloadBytes = 0;
  let hasCursor = false;
  let cursorEffectivePosition = "";
  let cursorSequence = 0;

  for (;;) {
    const rows: readonly (ChannelReaderQueryRow & { effective_position?: string })[] = await tx.query<ChannelReaderQueryRow & { effective_position?: string }>(hasCursor
      ? {
          name: "channel_sharing_reader_blocks_cursor_v3",
          text: `SELECT message_id, position,
              COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C" AS effective_position,
              timeline_sequence, payload_bundle_base64, author_kind, author_id, sent_at, entity_version, updated_at
            FROM data.messages
            WHERE space_id = $1 AND channel_id = $2
              AND COALESCE(container_kind, 'channel') = 'channel'
              AND deleted_at IS NULL AND recalled_at IS NULL
              AND message_kind = 'xmatrix.message.text'
              AND payload_bundle_base64 IS NOT NULL
              AND (
                (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") > ($3::text COLLATE "C")
                OR (
                  (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") = ($3::text COLLATE "C")
                  AND timeline_sequence > $4
                )
              )
            ORDER BY (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") ASC, timeline_sequence ASC
            LIMIT $5`,
          values: [spaceId, channelId, cursorEffectivePosition, cursorSequence, CHANNEL_READER_BATCH_SIZE],
          maxRows: CHANNEL_READER_BATCH_SIZE,
        }
      : {
          name: "channel_sharing_reader_blocks_first_v3",
          text: `SELECT message_id, position,
              COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C" AS effective_position,
              timeline_sequence, payload_bundle_base64, author_kind, author_id, sent_at, entity_version, updated_at
            FROM data.messages
            WHERE space_id = $1 AND channel_id = $2
              AND COALESCE(container_kind, 'channel') = 'channel'
              AND deleted_at IS NULL AND recalled_at IS NULL
              AND message_kind = 'xmatrix.message.text'
              AND payload_bundle_base64 IS NOT NULL
            ORDER BY (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") ASC, timeline_sequence ASC
            LIMIT $3`,
          values: [spaceId, channelId, CHANNEL_READER_BATCH_SIZE],
          maxRows: CHANNEL_READER_BATCH_SIZE,
        });
    for (const row of rows) {
      if (typeof row.payload_bundle_base64 !== "string" || row.payload_bundle_base64.length === 0) continue;
      totalPayloadBytes += row.payload_bundle_base64.length;
      if (totalPayloadBytes > CHANNEL_READER_MAX_PAYLOAD_BYTES && out.length > 0) {
        return { blocks: out, truncated: true };
      }
      out.push({
        messageId: String(row.message_id),
        position: row.position === null ? null : String(row.position),
        sequence: Number(row.timeline_sequence),
        payloadBundleBase64: String(row.payload_bundle_base64),
        authorKind: String(row.author_kind),
        authorId: String(row.author_id),
        sentAt: toIsoString(row.sent_at),
        ...(row.entity_version !== null && row.entity_version !== undefined
          ? { entityVersion: Number(row.entity_version) }
          : {}),
        ...(row.updated_at ? { updatedAt: toIsoString(row.updated_at) } : {}),
      });
    }
    if (rows.length < CHANNEL_READER_BATCH_SIZE) break;
    const last = rows[rows.length - 1]!;
    hasCursor = true;
    cursorEffectivePosition = String(
      last.effective_position ?? last.position ?? String(last.timeline_sequence).padStart(19, "0"),
    );
    cursorSequence = Number(last.timeline_sequence);
  }
  return { blocks: out, truncated: false };
}

function serializeSharing(row: ChannelShareRow, guests: readonly ChannelGuestRecord[]): ChannelSharingState {
  const mode = row.mode === "closed" ? "closed" : "open";
  const published = mode === "open" && row.published_at !== null;
  return {
    channelId: row.channel_id,
    spaceId: row.space_id,
    mode,
    published,
    publishedAt: published && row.published_at ? toIsoString(row.published_at) : null,
    publicId: row.public_id ?? null,
    publicSlug: row.public_slug ?? null,
    publicHistoryEnabled: published && row.public_history_enabled === true,
    agentSuggestOnly: Boolean(row.agent_suggest_only),
    guests,
  };
}

class ChannelSharingSpaceError extends SpaceControlError {
  constructor(code: string, status: number, message = code) {
    super(code, status, message);
  }
}

/**
 * Authority repository for Flow sharing, public publication (`/f/<space>/<channel>`),
 * external email guests, and Agent suggest-only mode (M3B).
 */
export class PostgresChannelSharingRepository {
  private readonly publicShareRoutes: PostgresPublicShareRouteDirectory;

  constructor(private readonly database: AuthorityDatabase) {
    this.publicShareRoutes = new PostgresPublicShareRouteDirectory(database);
  }

  private async ensureChannelPublicId(
    requestId: string,
    spaceId: string,
    channelId: string,
    existing?: string | null,
  ): Promise<string> {
    const minted = await this.publicShareRoutes.ensureRoute(
      { requestId, operation: "channel-sharing.public_route.ensure" },
      { kind: "channel", spaceId, targetId: channelId, preferredPublicId: existing },
    );
    if (existing === minted) return minted;
    const saved = await this.run(requestId, "channel-sharing.public_id.persist", spaceId, async (tx) => {
      const [row] = await tx.query<QueryResultRow & { public_id: string | null }>({
        name: "channel_sharing_public_id_persist_v1",
        text: `UPDATE data.channels SET public_id = COALESCE(public_id, $3)
          WHERE space_id = $1 AND channel_id = $2
          RETURNING public_id`,
        values: [spaceId, channelId, minted],
        maxRows: 1,
      });
      return row?.public_id ?? null;
    });
    await this.publicShareRoutes.reconcilePersistedRoutes(
      { requestId, operation: "channel-sharing.public_route" },
      {
        kind: "channel",
        spaceId,
        minted: new Map([[channelId, minted]]),
        persisted: saved ? new Map([[channelId, saved]]) : new Map(),
      },
    );
    if (!saved) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
    return saved;
  }

  private read<T>(
    requestId: string,
    operation: string,
    spaceId: string,
    fn: (tx: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    return readInActiveSpace(this.database, { requestId, operation, spaceId }, ChannelSharingSpaceError, fn);
  }

  private run<T>(
    requestId: string,
    operation: string,
    spaceId: string,
    fn: (tx: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    return inActiveSpace(this.database, { requestId, operation, spaceId }, ChannelSharingSpaceError, fn);
  }

  private async withEnsuredPublicId(
    requestId: string,
    state: ChannelSharingState,
  ): Promise<ChannelSharingState> {
    if (state.publicId) return state;
    const publicId = await this.ensureChannelPublicId(requestId, state.spaceId, state.channelId);
    return { ...state, publicId };
  }

  private async resolveChannelRoute<T>(
    requestId: string,
    operation: string,
    publicId: string,
    load: (route: { publicId: string; spaceId: string; targetId: string }) => Promise<T | null>,
  ): Promise<T | null> {
    const first = await this.publicShareRoutes.resolve({ requestId, operation }, "channel", publicId);
    if (!first) return null;
    let firstError: unknown = null;
    try {
      const loaded = await load(first);
      if (loaded !== null) return loaded;
    } catch (error) {
      // If the cached Space was deleted or moved (404), refresh from the directory before failing.
      if (error instanceof SpaceControlError && error.status === 404) {
        firstError = error;
      } else {
        throw error;
      }
    }
    // A cross-Space Flow move updates `control.public_share_routes.space_id`; retry once
    // bypassing the local placement-hint cache if the channel is no longer in the hinted Space.
    const refreshed = await this.publicShareRoutes.resolve(
      { requestId, operation: `${operation}.refresh` },
      "channel",
      publicId,
      { bypassCache: true },
    );
    if (!refreshed || refreshed.spaceId === first.spaceId) {
      if (firstError) return null;
      return null;
    }
    try {
      return await load(refreshed);
    } catch (error) {
      if (error instanceof SpaceControlError && error.status === 404) return null;
      throw error;
    }
  }

  async sharing(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly actorUserId: string;
  }): Promise<ChannelSharingState> {
    const state = await this.read(input.requestId, "channel-sharing.read", input.spaceId, async (tx) => {
      const [row] = await tx.query<ChannelShareRow & { role: string }>({
        name: "channel_sharing_authorized_read_v2",
        text: `SELECT c.channel_id, c.space_id, c.name, c.mode, c.published_at, c.public_id,
            c.public_slug, c.public_history_enabled, c.agent_suggest_only, c.updated_at, member.role
          FROM data.channels c
          JOIN data.space_members member ON member.space_id = c.space_id AND member.user_id = $3
          WHERE c.space_id = $1 AND c.channel_id = $2
            AND ${channelCapabilityPredicate({
              capability: "sharing_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$3",
            })}
          LIMIT 1`,
        values: [input.spaceId, input.channelId, input.actorUserId],
        maxRows: 1,
      });
      if (!row) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
      const guests = row.role === "owner" || row.role === "admin"
        ? await listGuests(tx, input.spaceId, input.channelId)
        : [];
      return serializeSharing(row, guests);
    });
    return this.withEnsuredPublicId(input.requestId, state);
  }

  async setPublication(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly actorUserId: string;
    readonly published?: boolean;
    readonly publicSlug?: string | null;
    readonly publicHistoryEnabled?: boolean;
  }): Promise<ChannelSharingState> {
    const { hasUpdate: hasSlugUpdate, slug: nextSlug } = resolvePublicSlugUpdate(
      input.publicSlug,
      (message) => new SpaceControlError("invalid_public_slug", 400, message),
    );
    const { state, channelName, updatedAt } = await this.run(input.requestId, "channel-sharing.publish", input.spaceId, async (tx) => {
      await requireSharingAdmin(tx, input.spaceId, input.actorUserId);
      const row = await loadChannelRow(tx, input.spaceId, input.channelId, true);
      const nextPublished = input.published ?? (row.mode === "open" && row.published_at !== null);
      if (nextPublished && row.mode !== "open") {
        throw new SpaceControlError("channel_restricted", 409, "A private channel cannot be published to anyone with the link");
      }
      if (input.publicHistoryEnabled === true && !nextPublished) {
        throw new SpaceControlError(
          "channel_history_requires_publication",
          409,
          "Publish the flow before making its version history public",
        );
      }
      const nextPublicHistory = !nextPublished
        ? false
        : input.publicHistoryEnabled !== undefined
          ? input.publicHistoryEnabled
          : row.public_history_enabled === true;
      // Lock the initial slug on first publication so later title edits keep the URL stable:
      // Latin titles lock their derived ASCII slug; non-Latin titles lock `""` (bare `<publicId>`).
      const lockInitialSlug = row.published_at === null && nextPublished && !hasSlugUpdate && row.public_slug === null;
      const writeSlug = hasSlugUpdate || lockInitialSlug;
      const effectiveSlug = hasSlugUpdate
        ? nextSlug
        : lockInitialSlug
          ? (derivePublicSlugFromTitle(row.name) ?? "")
          : null;
      const [updated] = await tx.query<ChannelShareRow>({
        name: "channel_sharing_set_publication_v3",
        text: `UPDATE data.channels
          SET published_at = CASE WHEN $3 THEN COALESCE(published_at, now()) ELSE NULL END,
              public_slug = CASE WHEN $4 THEN $5 ELSE public_slug END,
              public_history_enabled = $6,
              version = version + 1,
              updated_at = now()
          WHERE space_id = $1 AND channel_id = $2
          RETURNING channel_id, space_id, name, mode, published_at, public_id, public_slug,
            public_history_enabled, agent_suggest_only, updated_at`,
        values: [input.spaceId, input.channelId, nextPublished, writeSlug, effectiveSlug, nextPublicHistory],
        maxRows: 1,
      });
      const guests = await listGuests(tx, input.spaceId, input.channelId);
      return {
        state: serializeSharing(updated!, guests),
        channelName: updated!.name,
        updatedAt: toIsoString(updated!.updated_at),
      };
    });
    const ensured = await this.withEnsuredPublicId(input.requestId, state);
    if (ensured.publicId) {
      await this.publicShareRoutes.syncPublication(
        { requestId: input.requestId, operation: "channel-sharing.publish.sitemap_sync" },
        {
          kind: "channel",
          publicId: ensured.publicId,
          spaceId: input.spaceId,
          targetId: input.channelId,
          publishedAt: ensured.published ? ensured.publishedAt : null,
          canonicalSegment: ensured.published && ensured.publishedAt
            ? canonicalPublicShareSegment({
                publicId: ensured.publicId,
                publicSlug: ensured.publicSlug ?? null,
                title: channelName,
              })
            : null,
          contentUpdatedAt: updatedAt,
        },
      ).catch(() => {});
    }
    return ensured;
  }

  async setAgentSuggestOnly(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly actorUserId: string;
    readonly agentSuggestOnly: boolean;
  }): Promise<ChannelSharingState> {
    return this.run(input.requestId, "channel-sharing.suggest-only", input.spaceId, async (tx) => {
      const capability = "sharing_suggest_only_update";
      await requireChannelCapability(tx, {
        capability, spaceId: input.spaceId, channelId: input.channelId,
        principal: { kind: "user", id: input.actorUserId },
        error: ({ code, status, message }) => new SpaceControlError(code, status, message),
      });
      // Use a fresh snapshot for grants after acquiring the Channel lifecycle lock.
      const [updated] = await tx.query<ChannelShareRow & { role: string }>({
        name: "channel_sharing_set_suggest_only_v4",
        text: `UPDATE data.channels c
          SET agent_suggest_only = $3,
              version = c.version + 1,
              updated_at = now()
          FROM data.space_members member
          WHERE c.space_id = $1 AND c.channel_id = $2
            AND member.space_id = c.space_id AND member.user_id = $4
            AND ${channelCapabilityPredicate({
              capability, channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$4",
            })}
          RETURNING c.channel_id, c.space_id, c.name, c.mode, c.published_at, c.public_id,
            c.public_slug, c.public_history_enabled, c.agent_suggest_only, c.updated_at, member.role`,
        values: [input.spaceId, input.channelId, input.agentSuggestOnly, input.actorUserId],
        maxRows: 1,
      });
      if (!updated) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
      const guests = updated.role === "owner" || updated.role === "admin"
        ? await listGuests(tx, input.spaceId, input.channelId)
        : [];
      return serializeSharing(updated, guests);
    });
  }

  async addGuests(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly actorUserId: string;
    readonly emails: readonly string[];
  }): Promise<{
    readonly sharing: ChannelSharingState;
    readonly added: readonly string[];
    readonly spaceName: string;
    readonly title: string;
  }> {
    const normalized = [...new Set(input.emails.map(parseGuestEmail).filter((v): v is string => v !== null))];
    if (normalized.length === 0) {
      throw new SpaceControlError("invalid_email", 400, "Provide at least one valid email address");
    }
    const result = await this.run(input.requestId, "channel-sharing.add-guests", input.spaceId, async (tx) => {
      await requireSharingAdmin(tx, input.spaceId, input.actorUserId);
      const row = await loadChannelRow(tx, input.spaceId, input.channelId, true);
      const existing = await listGuests(tx, input.spaceId, input.channelId);
      const existingSet = new Set(existing.map((g) => g.email));
      const added: string[] = [];
      for (const email of normalized) {
        if (existingSet.has(email)) continue;
        await tx.query({
          name: "channel_guests_add_v1",
          text: `INSERT INTO data.channel_guests (space_id, channel_id, email, invited_by_user_id, created_at)
            VALUES ($1, $2, $3, $4, now())
            ON CONFLICT (space_id, channel_id, email) DO NOTHING`,
          values: [input.spaceId, input.channelId, email, input.actorUserId],
          maxRows: 0,
        });
        added.push(email);
      }
      const [countRow] = await tx.query<QueryResultRow & { n: number }>({
        name: "channel_guests_count_v1",
        text: "SELECT count(*)::int AS n FROM data.channel_guests WHERE space_id = $1 AND channel_id = $2",
        values: [input.spaceId, input.channelId],
        maxRows: 1,
      });
      if ((countRow?.n ?? 0) > MAX_CHANNEL_GUESTS) {
        throw new SpaceControlError("channel_guests_too_many", 409, `A channel is shared with at most ${MAX_CHANNEL_GUESTS} addresses`);
      }
      const [spaceRow] = await tx.query<QueryResultRow & { name: string }>({
        name: "channel_guests_space_v1",
        text: "SELECT name FROM data.spaces WHERE space_id = $1 LIMIT 1",
        values: [input.spaceId],
        maxRows: 1,
      });
      const guests = await listGuests(tx, input.spaceId, input.channelId);
      return {
        sharing: serializeSharing(row, guests),
        added,
        spaceName: spaceRow?.name ?? "xMatrix",
        title: row.name,
      };
    });
    const sharing = await this.withEnsuredPublicId(input.requestId, result.sharing);
    return { ...result, sharing };
  }

  async removeGuest(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly actorUserId: string;
    readonly email: string;
  }): Promise<ChannelSharingState> {
    const email = parseGuestEmail(input.email);
    if (!email) throw new SpaceControlError("invalid_email", 400, "Invalid guest email");
    return this.run(input.requestId, "channel-sharing.remove-guest", input.spaceId, async (tx) => {
      await requireSharingAdmin(tx, input.spaceId, input.actorUserId);
      const row = await loadChannelRow(tx, input.spaceId, input.channelId);
      await tx.query({
        name: "channel_guests_remove_v1",
        text: "DELETE FROM data.channel_guests WHERE space_id = $1 AND channel_id = $2 AND email = $3",
        values: [input.spaceId, input.channelId, email],
        maxRows: 0,
      });
      const guests = await listGuests(tx, input.spaceId, input.channelId);
      return serializeSharing(row, guests);
    });
  }

  private async readConsistentChannelBlocks(
    tx: DatabaseTransaction,
    spaceId: string,
    channelId: string,
  ): Promise<{ blocks: ChannelReaderBlockRow[]; truncated: boolean; stamp: ChannelMessagesStamp; consistent: boolean }> {
    let lastBlocks: ChannelReaderBlockRow[] = [];
    let lastTruncated = false;
    let lastStamp: ChannelMessagesStamp = { messageCount: 0, versionSum: "0", maxSequence: 0, maxMessageUpdatedAt: "" };
    for (let attempt = 0; attempt < MAX_SNAPSHOT_RETRIES; attempt += 1) {
      const before = await readChannelMessagesStamp(tx, spaceId, channelId);
      const { blocks, truncated } = await readChannelBlocks(tx, spaceId, channelId);
      const after = await readChannelMessagesStamp(tx, spaceId, channelId);
      lastBlocks = blocks;
      lastTruncated = truncated;
      lastStamp = after;
      if (stampsEqual(before, after)) {
        return { blocks, truncated, stamp: after, consistent: true };
      }
    }
    return { blocks: lastBlocks, truncated: lastTruncated, stamp: lastStamp, consistent: false };
  }

  private async assembleReaderMeta(
    tx: DatabaseTransaction,
    row: ChannelShareRow & { space_name: string },
    role: ChannelReaderMeta["role"],
  ): Promise<{ meta: ChannelReaderMeta; stamp: ChannelMessagesStamp; consistent: boolean }> {
    const { blocks, truncated, stamp, consistent } = await this.readConsistentChannelBlocks(
      tx,
      row.space_id,
      row.channel_id,
    );
    return {
      meta: {
        spaceId: row.space_id,
        channelId: row.channel_id,
        publicId: row.public_id ?? null,
        publicSlug: row.public_slug ?? null,
        publicHistoryEnabled: row.mode === "open" && row.published_at !== null && row.public_history_enabled === true,
        spaceName: row.space_name,
        title: row.name,
        updatedAt: toIsoString(row.updated_at),
        publishedAt: row.published_at ? toIsoString(row.published_at) : null,
        role,
        blocks,
        ...(truncated ? { truncated: true } : {}),
      },
      stamp,
      consistent,
    };
  }

  async readPublicMeta(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
  }): Promise<ChannelReaderMeta | null> {
    const loaded = await this.read(input.requestId, "channel-sharing.public-read", input.spaceId, async (tx) => {
      const row = await queryChannelWithSpace(tx, input.spaceId, input.channelId, true);
      if (!row) return null;
      const assembled = await this.assembleReaderMeta(tx, row, "public");
      return {
        meta: assembled.meta,
        version: Number(row.version ?? 0),
        stamp: assembled.stamp,
        consistent: assembled.consistent,
      };
    });
    if (!loaded) return null;
    const publicId = loaded.meta.publicId
      ?? await this.ensureChannelPublicId(input.requestId, input.spaceId, input.channelId);
    // Never emit a cacheable canonical ETag for a truncated or concurrently mutated snapshot.
    const etag = !loaded.meta.truncated && loaded.consistent
      ? await buildPublicChannelEtag({
          publicId,
          publicSlug: loaded.meta.publicSlug ?? null,
          title: loaded.meta.title,
          version: loaded.version,
          updatedAt: loaded.meta.updatedAt,
          spaceName: loaded.meta.spaceName,
          publicHistoryEnabled: loaded.meta.publicHistoryEnabled === true,
          ...loaded.stamp,
        })
      : undefined;
    const canonicalSegment = canonicalPublicShareSegment({
      publicId,
      publicSlug: loaded.meta.publicSlug ?? null,
      title: loaded.meta.title,
    });
    if (loaded.meta.publishedAt && canonicalSegment) {
      await this.publicShareRoutes.syncPublication(
        { requestId: input.requestId, operation: "channel-sharing.public-read.sitemap_sync" },
        {
          kind: "channel",
          publicId,
          spaceId: input.spaceId,
          targetId: input.channelId,
          publishedAt: loaded.meta.publishedAt,
          canonicalSegment,
          contentUpdatedAt: loaded.meta.updatedAt,
        },
      ).catch(() => {});
    }
    return { ...loaded.meta, publicId, ...(etag ? { etag } : {}), canonicalSegment };
  }

  async readPublicMetaByPublicId(input: {
    readonly requestId: string;
    readonly publicId: string;
  }): Promise<ChannelReaderMeta | null> {
    return this.resolveChannelRoute(
      input.requestId,
      "channel-sharing.public.resolve",
      input.publicId,
      async (route) => {
        const meta = await this.readPublicMeta({
          requestId: input.requestId,
          spaceId: route.spaceId,
          channelId: route.targetId,
        });
        return meta && meta.publicId === route.publicId ? meta : null;
      },
    );
  }

  /**
   * Lightweight authoritative metadata check for `HEAD /api/public/channels/:publicId`.
   * Produces the exact same strong ETag as `readPublicMetaByPublicId` without transferring
   * or decoding message payload bundles.
   */
  async readPublicHeadByPublicId(input: {
    readonly requestId: string;
    readonly publicId: string;
  }): Promise<PublicShareHead | null> {
    return this.resolveChannelRoute(
      input.requestId,
      "channel-sharing.public.head.resolve",
      input.publicId,
      (route) => this.read(input.requestId, "channel-sharing.public-head", route.spaceId, async (tx) => {
        const row = await queryChannelWithSpace(tx, route.spaceId, route.targetId, true);
        if (!row || row.public_id !== route.publicId) return null;
        const stamp = await readChannelMessagesStamp(tx, route.spaceId, route.targetId);
        const etag = await buildPublicChannelEtag({
          publicId: row.public_id,
          publicSlug: row.public_slug ?? null,
          title: row.name,
          version: Number(row.version ?? 0),
          updatedAt: toIsoString(row.updated_at),
          spaceName: row.space_name,
          publicHistoryEnabled: row.public_history_enabled === true,
          ...stamp,
        });
        const canonicalSegment = canonicalPublicShareSegment({
          publicId: row.public_id,
          publicSlug: row.public_slug ?? null,
          title: row.name,
        });
        return { publicId: row.public_id, canonicalSegment, etag };
      }),
    );
  }

  /**
   * Reads visible document blocks and per-block revision history for a published Flow ONLY when
   * `public_history_enabled = TRUE` and the Flow is open and published. Fails closed (`null`) otherwise.
   */
  async readPublicHistoryData(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
  }): Promise<ChannelPublicHistoryData | null> {
    return this.read(input.requestId, "channel-sharing.public-history", input.spaceId, async (tx) => {
      const row = await queryChannelWithSpace(tx, input.spaceId, input.channelId, true);
      if (!row || row.public_history_enabled !== true) return null;
      const { blocks } = await readChannelBlocks(tx, input.spaceId, input.channelId);
      const editedBlocks = blocks
        .filter((block) => (block.entityVersion ?? 1) > 1 || (block.updatedAt && block.updatedAt !== block.sentAt))
        .slice(-20);
      const blockRevisionsByMessageId = new Map<string, readonly BlockRevisionRecord[]>();
      for (const block of editedBlocks) {
        try {
          const revisions = (await listStoredBlockRevisions(tx, {
            spaceId: input.spaceId,
            blockId: block.messageId,
            limit: 20,
          })).filter((rev) => rev.kind !== "suggestion");
          if (revisions.length > 0) {
            blockRevisionsByMessageId.set(block.messageId, revisions);
          }
        } catch {
          // Block revisions may be empty or absent for older legacy messages.
        }
      }
      return {
        spaceId: row.space_id,
        channelId: row.channel_id,
        publicId: row.public_id ?? null,
        blocks,
        blockRevisionsByMessageId,
      };
    });
  }

  async readPublicHistoryDataByPublicId(input: {
    readonly requestId: string;
    readonly publicId: string;
  }): Promise<ChannelPublicHistoryData | null> {
    return this.resolveChannelRoute(
      input.requestId,
      "channel-sharing.public-history.resolve",
      input.publicId,
      async (route) => {
        const data = await this.readPublicHistoryData({
          requestId: input.requestId,
          spaceId: route.spaceId,
          channelId: route.targetId,
        });
        return data && data.publicId === route.publicId ? data : null;
      },
    );
  }

  async readSharedMetaByPublicId(input: {
    readonly requestId: string;
    readonly publicId: string;
    readonly userId: string;
    readonly email: string;
  }): Promise<ChannelReaderMeta | null> {
    return this.resolveChannelRoute(
      input.requestId,
      "channel-sharing.shared.resolve",
      input.publicId,
      async (route) => {
        const meta = await this.readSharedMeta({
          requestId: input.requestId,
          spaceId: route.spaceId,
          channelId: route.targetId,
          userId: input.userId,
          email: input.email,
        });
        if (!meta) return null;
        if (meta.publicId && meta.publicId !== route.publicId) return null;
        return { ...meta, publicId: route.publicId };
      },
    );
  }

  /**
   * Resolves a Flow's opaque 12-char `publicId` for an authenticated human or Agent Run,
   * authorizing against the channel's current Space ownership and returning `null` when
   * missing or unauthorized (never leaking existence).
   */
  async resolveByPublicId(input: {
    readonly requestId: string;
    readonly publicId: string;
    readonly principalKind: "user" | "agent";
    readonly principalId: string;
    readonly email?: string;
  }): Promise<ShareResolveResult | null> {
    const email = input.email ? parseGuestEmail(input.email) : null;
    return this.resolveChannelRoute(
      input.requestId,
      "channel-sharing.resolve",
      input.publicId,
      (route) => this.read(input.requestId, "channel-sharing.resolve-target", route.spaceId, async (tx) => {
        const row = await queryChannelWithSpace(tx, route.spaceId, route.targetId, false);
        if (!row) return null;
        if (row.public_id && row.public_id !== route.publicId) return null;
        const published = row.mode === "open" && row.published_at !== null;
        const [memberRead] = await tx.query<QueryResultRow & { can_read: boolean }>({
          name: "channel_sharing_resolve_capability_v1",
          text: `SELECT (${channelCapabilityPredicate({
              capability: "message_content_read",
              channelAlias: "c",
              principalKindSql: "$3",
              principalIdSql: "$4",
            })}) AS can_read
            FROM data.channels c
            WHERE c.space_id = $1 AND c.channel_id = $2
            LIMIT 1`,
          values: [route.spaceId, route.targetId, input.principalKind, input.principalId],
          maxRows: 1,
        });
        if (memberRead?.can_read === true) {
          return {
            kind: "channel",
            spaceId: route.spaceId,
            targetId: route.targetId,
            publicId: route.publicId,
            publicSlug: row.public_slug ?? null,
            published,
            audience: "member",
          };
        }
        if (input.principalKind === "user" && email) {
          const [guest] = await tx.query<QueryResultRow & { email: string }>({
            name: "channel_sharing_reader_guest_v1",
            text: "SELECT email FROM data.channel_guests WHERE space_id = $1 AND channel_id = $2 AND email = $3 LIMIT 1",
            values: [route.spaceId, route.targetId, email],
            maxRows: 1,
          });
          if (guest) {
            return {
              kind: "channel",
              spaceId: route.spaceId,
              targetId: route.targetId,
              publicId: route.publicId,
              publicSlug: row.public_slug ?? null,
              published,
              audience: "guest",
            };
          }
        }
        if (published) {
          return {
            kind: "channel",
            spaceId: route.spaceId,
            targetId: route.targetId,
            publicId: route.publicId,
            publicSlug: row.public_slug ?? null,
            published: true,
            audience: "public",
          };
        }
        return null;
      }),
    );
  }

  async readSharedMeta(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly userId: string;
    readonly email: string;
  }): Promise<ChannelReaderMeta | null> {
    const email = parseGuestEmail(input.email);
    return this.run(input.requestId, "channel-sharing.shared-read", input.spaceId, async (tx) => {
      const row = await queryChannelWithSpace(tx, input.spaceId, input.channelId, false);
      if (!row) return null;

      const buildMeta = async (role: ChannelReaderMeta["role"]) => (await this.assembleReaderMeta(tx, row, role)).meta;

      // 1. Space member check via shared Channel capability policy (`message_content_read`)
      const [memberRead] = await tx.query<QueryResultRow & { can_read: boolean }>({
        name: "channel_sharing_reader_capability_v1",
        text: `SELECT (${channelCapabilityPredicate({
            capability: "message_content_read",
            channelAlias: "c",
            principalKindSql: "$3",
            principalIdSql: "$4",
          })}) AS can_read
          FROM data.channels c
          WHERE c.space_id = $1 AND c.channel_id = $2
          LIMIT 1`,
        values: [input.spaceId, input.channelId, "user", input.userId],
        maxRows: 1,
      });
      if (memberRead?.can_read === true) {
        return buildMeta("member");
      }

      // 2. Public open channel
      if (row.mode === "open" && row.published_at !== null) {
        return buildMeta("public");
      }

      // 3. Invited external guest
      if (email) {
        const [guest] = await tx.query<QueryResultRow & { email: string }>({
          name: "channel_sharing_reader_guest_v1",
          text: "SELECT email FROM data.channel_guests WHERE space_id = $1 AND channel_id = $2 AND email = $3 LIMIT 1",
          values: [input.spaceId, input.channelId, email],
          maxRows: 1,
        });
        if (guest) {
          await tx.query({
            name: "channel_sharing_reader_guest_open_v1",
            text: "UPDATE data.channel_guests SET opened_at = now() WHERE space_id = $1 AND channel_id = $2 AND email = $3",
            values: [input.spaceId, input.channelId, email],
            maxRows: 0,
          });
          return buildMeta("guest");
        }
      }

      return null;
    });
  }
}
