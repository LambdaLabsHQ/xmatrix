import type { QueryResultRow } from "pg";
import {
  PUBLIC_SHARE_ID_ALPHABET,
  PUBLIC_SHARE_ID_LENGTH,
  isValidPublicShareId,
  normalizePublicSlug,
  sha256Hex,
  type PublicShareKind,
} from "@xmatrix/protocol";
import type { AuthorityDatabase } from "./contracts.js";
import { DatabaseContractError } from "./errors.js";
import { boundedDatabaseIdentifier } from "./identifiers.js";
import type { SpacePlacement } from "./placement.js";

export interface PublicShareRoute {
  readonly publicId: string;
  readonly kind: PublicShareKind;
  readonly spaceId: string;
  readonly targetId: string;
}

interface PublicShareRouteRow extends QueryResultRow {
  public_id: string;
  kind: PublicShareKind;
  space_id: string;
  target_id: string;
}

const MAX_MINT_ATTEMPTS = 6;
/** Largest multiple of 36 strictly <= 256 (36 * 7 = 252) to avoid modulo bias. */
const REJECTION_LIMIT = 252;

/** Cryptographically random 12-char lowercase base36 id (~62 bits of entropy, zero hyphens). */
export function generatePublicShareId(): string {
  const chars: string[] = [];
  const buf = new Uint8Array(PUBLIC_SHARE_ID_LENGTH * 2);
  while (chars.length < PUBLIC_SHARE_ID_LENGTH) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && chars.length < PUBLIC_SHARE_ID_LENGTH; i += 1) {
      const value = buf[i]!;
      if (value < REJECTION_LIMIT) {
        chars.push(PUBLIC_SHARE_ID_ALPHABET[value % PUBLIC_SHARE_ID_ALPHABET.length]!);
      }
    }
  }
  return chars.join("");
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { code?: unknown }).code === "23505");
}

/** Validates an optional custom public slug update, throwing via `invalid` when non-empty input has no ASCII slug. */
export function resolvePublicSlugUpdate(
  raw: string | null | undefined,
  invalid: (message: string) => Error,
): { readonly hasUpdate: boolean; readonly slug: string | null } {
  if (raw === undefined) return { hasUpdate: false, slug: null };
  if (raw === null || (typeof raw === "string" && raw.trim() === "")) {
    // Clearing a custom slug persists `""` (allowed by migration 0318) to explicitly lock the
    // canonical URL to bare `<publicId>` without re-deriving a slug from the title.
    return { hasUpdate: true, slug: "" };
  }
  if (typeof raw !== "string") {
    throw invalid("Custom URL slug must be a string or null");
  }
  const normalized = normalizePublicSlug(raw);
  if (!normalized) {
    throw invalid("Custom URL slug must use ASCII letters or numbers");
  }
  return { hasUpdate: true, slug: normalized };
}

export interface PublicShareHead {
  readonly publicId: string;
  readonly canonicalSegment: string;
  readonly etag: string;
}

export interface PublicPageEtagInput {
  readonly publicId: string | null;
  readonly publicSlug: string | null;
  readonly title: string;
  readonly headRevision: number;
  readonly version: number;
  readonly updatedAt: string;
  readonly spaceName: string;
  readonly openToJoin: boolean;
  readonly children: readonly {
    readonly pageId: string;
    readonly publicId: string | null;
    readonly publicSlug: string | null;
    readonly version: number;
    readonly headRevision: number;
  }[];
}

export interface PublicChannelEtagInput {
  readonly publicId: string | null;
  readonly publicSlug: string | null;
  readonly title: string;
  readonly version: number;
  readonly updatedAt: string;
  readonly spaceName: string;
  readonly messageCount: number;
  readonly versionSum: string;
  readonly maxSequence: number;
  readonly maxMessageUpdatedAt: string;
}

/** Deterministic strong ETag shared by public page `GET` and `HEAD` responses. */
export async function buildPublicPageEtag(input: PublicPageEtagInput): Promise<string> {
  const digest = await sha256Hex(JSON.stringify([
    1,
    input.publicId ?? "",
    input.publicSlug,
    input.title,
    input.headRevision,
    input.version,
    input.updatedAt,
    input.spaceName,
    input.openToJoin,
    input.children.map((child) => [
      child.pageId,
      child.publicId ?? "",
      child.publicSlug,
      child.version,
      child.headRevision,
    ]),
  ]));
  return `"p1-${digest.slice(0, 24)}"`;
}

/** Deterministic strong ETag shared by public channel `GET` and `HEAD` responses. */
export async function buildPublicChannelEtag(input: PublicChannelEtagInput): Promise<string> {
  const digest = await sha256Hex(JSON.stringify([
    1,
    input.publicId ?? "",
    input.publicSlug,
    input.title,
    input.version,
    input.updatedAt,
    input.spaceName,
    input.messageCount,
    input.versionSum,
    input.maxSequence,
    input.maxMessageUpdatedAt,
  ]));
  return `"f1-${digest.slice(0, 24)}"`;
}

/**
 * Global cross-shard directory for canonical public share links (`/p/<slug>-<publicId>`
 * and `/f/<slug>-<publicId>`). Routes an opaque `publicId` to `(spaceId, targetId)` in
 * one primary-key lookup; publication & access authorization always stay on the Space's
 * authoritative shard.
 */
export class PostgresPublicShareRouteDirectory {
  constructor(private readonly directoryDatabase: AuthorityDatabase) {}

  async resolve(
    context: { requestId: string; operation: string },
    kind: PublicShareKind,
    rawPublicId: string,
    options?: { bypassCache?: boolean },
  ): Promise<PublicShareRoute | null> {
    const publicId = typeof rawPublicId === "string" ? rawPublicId.trim().toLowerCase() : "";
    if (!isValidPublicShareId(publicId)) return null;
    if (options?.bypassCache) {
      this.directoryDatabase.placementHints?.forgetPublicShareRoute(kind, publicId);
    } else {
      const cached = this.directoryDatabase.placementHints?.getPublicShareRoute(kind, publicId);
      if (cached) return cached;
    }
    const resolved = await this.directoryDatabase.transaction({
      requestId: boundedDatabaseIdentifier(context.requestId, "requestId"),
      operation: context.operation,
      statement: "single_read",
    }, async (tx) => {
      const rows = await tx.query<PublicShareRouteRow>({
        name: "public_share_route_resolve_v1",
        text: `SELECT public_id, kind, space_id, target_id
          FROM control.public_share_routes
          WHERE public_id = $1 AND kind = $2
          LIMIT 1`,
        values: [publicId, kind],
        maxRows: 1,
      });
      const row = rows[0];
      if (!row) return null;
      return Object.freeze({
        publicId: row.public_id,
        kind: row.kind,
        spaceId: boundedDatabaseIdentifier(row.space_id, "spaceId"),
        targetId: boundedDatabaseIdentifier(row.target_id, "targetId"),
      });
    });
    if (resolved) {
      this.directoryDatabase.placementHints?.rememberPublicShareRoute(resolved);
    }
    return resolved;
  }

  private rememberRouteRow(row: PublicShareRouteRow): PublicShareRoute {
    const route = Object.freeze({
      publicId: row.public_id,
      kind: row.kind,
      spaceId: boundedDatabaseIdentifier(row.space_id, "spaceId"),
      targetId: boundedDatabaseIdentifier(row.target_id, "targetId"),
    });
    this.directoryDatabase.placementHints?.rememberPublicShareRoute(route);
    return route;
  }

  async resolveMany(
    context: { requestId: string; operation: string },
    kind: PublicShareKind,
    rawPublicIds: readonly string[],
  ): Promise<Map<string, PublicShareRoute>> {
    const result = new Map<string, PublicShareRoute>();
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const raw of rawPublicIds) {
      const publicId = typeof raw === "string" ? raw.trim().toLowerCase() : "";
      if (!isValidPublicShareId(publicId) || seen.has(publicId)) continue;
      seen.add(publicId);
      const cached = this.directoryDatabase.placementHints?.getPublicShareRoute(kind, publicId);
      if (cached) {
        result.set(publicId, cached);
      } else {
        missing.push(publicId);
      }
    }
    if (missing.length === 0) return result;
    const rows = await this.directoryDatabase.transaction({
      requestId: boundedDatabaseIdentifier(context.requestId, "requestId"),
      operation: context.operation,
      statement: "single_read",
    }, (tx) => tx.query<PublicShareRouteRow>({
      name: "public_share_route_resolve_many_v1",
      text: `SELECT public_id, kind, space_id, target_id
        FROM control.public_share_routes
        WHERE kind = $1 AND public_id = ANY($2::text[])
        LIMIT 100`,
      values: [kind, missing.slice(0, 100)],
      maxRows: 100,
    }));
    for (const row of rows) {
      const route = this.rememberRouteRow(row);
      result.set(route.publicId, route);
    }
    return result;
  }

  /**
   * Synchronizes `control.public_share_routes.space_id` after moving a Channel across Spaces,
   * preserving the immutable `publicId` and refreshing local placement hints so stale hints
   * or subsequent deletion of the source Space never break the moved Channel's short link.
   */
  async syncTargetSpace(
    context: { requestId: string; operation: string },
    input: {
      kind: PublicShareKind;
      targetIds: readonly string[];
      targetSpaceId: string;
      updatedAt?: string;
    },
  ): Promise<readonly PublicShareRoute[]> {
    const targetIds = [...new Set(input.targetIds.map((id) => boundedDatabaseIdentifier(id, "targetId")))];
    if (targetIds.length === 0) return [];
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const targetSpaceId = boundedDatabaseIdentifier(input.targetSpaceId, "spaceId");
    const updatedAt = input.updatedAt ?? new Date().toISOString();
    const rows = await this.directoryDatabase.transaction({
      requestId,
      operation: context.operation,
    }, async (tx) => {
      await tx.query({
        name: "public_share_route_sync_space_dedupe_v1",
        text: `DELETE FROM control.public_share_routes AS dst
          WHERE dst.kind = $1
            AND dst.space_id = $2
            AND dst.target_id = ANY($3::text[])
            AND EXISTS (
              SELECT 1 FROM control.public_share_routes AS src
              WHERE src.kind = dst.kind
                AND src.target_id = dst.target_id
                AND src.space_id <> $2
            )`,
        values: [input.kind, targetSpaceId, targetIds],
        maxRows: 0,
      });
      return tx.query<PublicShareRouteRow>({
        name: "public_share_route_sync_space_v1",
        text: `UPDATE control.public_share_routes
          SET space_id = $2, updated_at = $3
          WHERE kind = $1 AND target_id = ANY($4::text[]) AND space_id <> $2
          RETURNING public_id, kind, space_id, target_id`,
        values: [input.kind, targetSpaceId, updatedAt, targetIds],
        maxRows: Math.max(targetIds.length, 1),
      });
    });
    return rows.map((row) => this.rememberRouteRow(row));
  }

  /**
   * Idempotently ensures a single immutable `publicId` exists in the global route table
   * for `(kind, spaceId, targetId)`. Safe under concurrent callers and retries on the
   * vanishingly rare random-id collision.
   */
  async ensureRoute(
    context: { requestId: string; operation: string },
    input: {
      kind: PublicShareKind;
      spaceId: string;
      targetId: string;
      preferredPublicId?: string | null;
    },
  ): Promise<string> {
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const spaceId = boundedDatabaseIdentifier(input.spaceId, "spaceId");
    const targetId = boundedDatabaseIdentifier(input.targetId, "targetId");
    const preferred = isValidPublicShareId(input.preferredPublicId) ? input.preferredPublicId : null;

    for (let attempt = 0; attempt < MAX_MINT_ATTEMPTS; attempt += 1) {
      const candidate = attempt === 0 && preferred ? preferred : generatePublicShareId();
      try {
        const publicId = await this.directoryDatabase.transaction({
          requestId,
          operation: context.operation,
        }, async (tx) => {
          const rows = await tx.query<QueryResultRow & { public_id: string }>({
            name: "public_share_route_ensure_v1",
            text: `INSERT INTO control.public_share_routes (public_id, kind, space_id, target_id)
              VALUES ($1, $2, $3, $4)
              ON CONFLICT (kind, space_id, target_id)
              DO UPDATE SET updated_at = control.public_share_routes.updated_at
              RETURNING public_id`,
            values: [candidate, input.kind, spaceId, targetId],
            maxRows: 1,
          });
          return rows[0]?.public_id ?? null;
        });
        if (publicId && isValidPublicShareId(publicId)) {
          this.directoryDatabase.placementHints?.rememberPublicShareRoute(Object.freeze({
            publicId,
            kind: input.kind,
            spaceId,
            targetId,
          }));
          return publicId;
        }
      } catch (error) {
        if (isUniqueViolation(error) && attempt + 1 < MAX_MINT_ATTEMPTS) continue;
        throw error;
      }
    }
    throw new DatabaseContractError("Unable to mint a unique public share id");
  }

  /**
   * Idempotently ensures immutable `publicId`s for a batch of targets in one Space in a single
   * directory statement (with bounded collision retry). Used for lazy backfill of legacy private rows.
   */
  async ensureRoutes(
    context: { requestId: string; operation: string },
    input: {
      kind: PublicShareKind;
      spaceId: string;
      targetIds: readonly string[];
    },
  ): Promise<Map<string, string>> {
    const targetIds = [...new Set(input.targetIds.map((id) => boundedDatabaseIdentifier(id, "targetId")))];
    const result = new Map<string, string>();
    if (targetIds.length === 0) return result;
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const spaceId = boundedDatabaseIdentifier(input.spaceId, "spaceId");

    for (let attempt = 0; attempt < MAX_MINT_ATTEMPTS; attempt += 1) {
      const candidates = targetIds.map(() => generatePublicShareId());
      try {
        const rows = await this.directoryDatabase.transaction({
          requestId,
          operation: context.operation,
        }, (tx) => tx.query<PublicShareRouteRow>({
          name: "public_share_route_ensure_many_v1",
          text: `INSERT INTO control.public_share_routes (public_id, kind, space_id, target_id)
            SELECT v.public_id, $1, $2, v.target_id
            FROM unnest($3::text[], $4::text[]) AS v(public_id, target_id)
            ON CONFLICT (kind, space_id, target_id)
            DO UPDATE SET updated_at = control.public_share_routes.updated_at
            RETURNING public_id, kind, space_id, target_id`,
          values: [input.kind, spaceId, candidates, targetIds],
          maxRows: targetIds.length,
        }));
        for (const row of rows) {
          const route = this.rememberRouteRow(row);
          result.set(route.targetId, route.publicId);
        }
        return result;
      } catch (error) {
        if (isUniqueViolation(error) && attempt + 1 < MAX_MINT_ATTEMPTS) continue;
        throw error;
      }
    }
    throw new DatabaseContractError("Unable to mint unique public share ids");
  }
}

/**
 * Lazily batch-mints and persists `public_id` for legacy Channels whose `public_id` is still `NULL`,
 * mutating each matching serialized channel record in place. No-op when every channel already has an id.
 */
export async function hydrateMissingChannelPublicIds(
  database: AuthorityDatabase,
  routes: PostgresPublicShareRouteDirectory,
  input: {
    requestId: string;
    spaceId: string;
    channels: readonly Record<string, unknown>[];
    placement: Pick<SpacePlacement, "spaceId" | "shardId" | "placementEpoch">;
  },
): Promise<void> {
  const missingIds = input.channels
    .filter((ch) => !ch.publicId && typeof ch.id === "string")
    .map((ch) => ch.id as string);
  if (missingIds.length === 0 || typeof database?.transaction !== "function") return;
  try {
    const ensured = await routes.ensureRoutes(
      { requestId: input.requestId, operation: "channel.public_id.ensure_many" },
      { kind: "channel", spaceId: input.spaceId, targetIds: missingIds },
    );
    const entries = [...ensured.entries()];
    if (entries.length === 0) return;
    const persisted = await database.transaction({
      isolation: "serializable",
      requestId: boundedDatabaseIdentifier(input.requestId, "requestId"),
      operation: "channel.public_id.persist_batch",
      placement: input.placement,
    }, (tx) => tx.query<QueryResultRow & { channel_id: string; public_id: string | null }>({
      name: "channel_public_id_persist_batch_v1",
      text: `UPDATE data.channels AS c
        SET public_id = COALESCE(c.public_id, v.public_id)
        FROM unnest($2::text[], $3::text[]) AS v(channel_id, public_id)
        WHERE c.space_id = $1 AND c.channel_id = v.channel_id
        RETURNING c.channel_id, c.public_id`,
      values: [input.spaceId, entries.map(([id]) => id), entries.map(([, publicId]) => publicId)],
      maxRows: entries.length,
    }));
    const byId = new Map<string, string>(ensured);
    for (const row of persisted) {
      if (row.public_id) byId.set(row.channel_id, row.public_id);
    }
    for (const ch of input.channels) {
      if (!ch.publicId && typeof ch.id === "string") {
        const assigned = byId.get(ch.id);
        if (assigned) ch.publicId = assigned;
      }
    }
  } catch {
    // Non-fatal fallback when write is unavailable (e.g. read-only replica or mock DB).
  }
}
