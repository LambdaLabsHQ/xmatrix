import type { QueryResultRow } from "pg";
import {
  PUBLIC_SHARE_ID_ALPHABET,
  PUBLIC_SHARE_ID_LENGTH,
  isValidPublicShareId,
  normalizePublicSlug,
  sha256Hex,
  type PublicShareKind,
  type PublicSitemapEntry,
} from "@xmatrix/protocol";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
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
  readonly publicHistoryEnabled?: boolean;
  readonly summary?: string | null;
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
  readonly publicHistoryEnabled?: boolean;
  readonly messageCount: number;
  readonly versionSum: string;
  readonly maxSequence: number;
  readonly maxMessageUpdatedAt: string;
}

/** Deterministic strong ETag shared by public page `GET` and `HEAD` responses. */
export async function buildPublicPageEtag(input: PublicPageEtagInput): Promise<string> {
  const digest = await sha256Hex(JSON.stringify([
    2,
    input.publicId ?? "",
    input.publicSlug,
    input.title,
    input.headRevision,
    input.version,
    input.updatedAt,
    input.spaceName,
    input.openToJoin,
    Boolean(input.publicHistoryEnabled),
    input.summary ?? null,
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
    2,
    input.publicId ?? "",
    input.publicSlug,
    input.title,
    input.version,
    input.updatedAt,
    input.spaceName,
    Boolean(input.publicHistoryEnabled),
    input.messageCount,
    input.versionSum,
    input.maxSequence,
    input.maxMessageUpdatedAt,
  ]));
  return `"f1-${digest.slice(0, 24)}"`;
}

function channelSpaceOwnershipFenceSql(kindParam: string, spaceParam: string, targetExpr: string): string {
  return `(
    ${kindParam} <> 'channel'
    OR (
      NOT EXISTS (
        SELECT 1 FROM control.channel_space_routes AS cr
        WHERE cr.channel_id = ${targetExpr}
          AND (cr.state <> 'active' OR cr.space_id <> ${spaceParam})
      )
      AND NOT EXISTS (
        SELECT 1 FROM control.channel_space_directory AS cd
        WHERE cd.channel_id = ${targetExpr}
          AND cd.space_id <> ${spaceParam}
          AND NOT EXISTS (
            SELECT 1 FROM control.channel_space_routes AS cr2
            WHERE cr2.channel_id = cd.channel_id
          )
      )
    )
  )`;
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
   * Synchronizes `control.public_share_routes` after moving or mutating Channels across Spaces,
   * preserving each Channel's authoritative `publicId` from `data.channels`, cleaning up any
   * orphaned wrong-ID routes in old Spaces, and refreshing local placement hints.
   */
  async syncTargetSpace(
    context: { requestId: string; operation: string },
    input: {
      kind: PublicShareKind;
      targetSpaceId: string;
      targets: readonly { targetId: string; publicId?: string | null }[];
      updatedAt?: string;
    },
  ): Promise<readonly PublicShareRoute[]> {
    const deduped = new Map<string, string | null>();
    for (const target of input.targets) {
      const targetId = boundedDatabaseIdentifier(target.targetId, "targetId");
      const publicId = isValidPublicShareId(target.publicId) ? target.publicId : null;
      const existing = deduped.get(targetId);
      if (existing === undefined || (existing === null && publicId !== null)) {
        deduped.set(targetId, publicId);
      }
    }
    if (deduped.size === 0) return [];
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const targetSpaceId = boundedDatabaseIdentifier(input.targetSpaceId, "spaceId");
    const updatedAt = input.updatedAt ?? new Date().toISOString();

    const authTargetIds: string[] = [];
    const authPublicIds: string[] = [];
    const legacyTargetIds: string[] = [];
    for (const [targetId, publicId] of deduped) {
      if (publicId) {
        authTargetIds.push(targetId);
        authPublicIds.push(publicId);
      } else {
        legacyTargetIds.push(targetId);
      }
    }

    const { removed, updated } = await this.directoryDatabase.transaction({
      requestId,
      operation: context.operation,
    }, async (tx) => {
      const removedRows: { public_id: string; kind: PublicShareKind }[] = [];
      const updatedRows: PublicShareRouteRow[] = [];

      if (authTargetIds.length > 0) {
        const stale = await tx.query<QueryResultRow & { public_id: string; kind: PublicShareKind }>({
          name: "public_share_route_sync_auth_prune_v2",
          text: `DELETE FROM control.public_share_routes AS r
            USING unnest($3::text[], $4::text[]) AS v(target_id, public_id)
            WHERE r.kind = $1
              AND r.target_id = v.target_id
              AND r.public_id <> v.public_id
              AND ${channelSpaceOwnershipFenceSql("$1", "$2", "v.target_id")}
            RETURNING r.public_id, r.kind`,
          values: [input.kind, targetSpaceId, authTargetIds, authPublicIds],
          maxRows: Math.max(authTargetIds.length * 4, 16),
        });
        removedRows.push(...stale);

        const upserted = await tx.query<PublicShareRouteRow>({
          name: "public_share_route_sync_auth_upsert_v2",
          text: `INSERT INTO control.public_share_routes (public_id, kind, space_id, target_id, updated_at)
            SELECT v.public_id, $1, $2, v.target_id, $3
            FROM unnest($4::text[], $5::text[]) AS v(target_id, public_id)
            WHERE ${channelSpaceOwnershipFenceSql("$1", "$2", "v.target_id")}
            ON CONFLICT (public_id) DO UPDATE
              SET space_id = EXCLUDED.space_id,
                  target_id = EXCLUDED.target_id,
                  updated_at = EXCLUDED.updated_at
            RETURNING public_id, kind, space_id, target_id`,
          values: [input.kind, targetSpaceId, updatedAt, authTargetIds, authPublicIds],
          maxRows: authTargetIds.length,
        });
        updatedRows.push(...upserted);
      }

      if (legacyTargetIds.length > 0) {
        const staleLegacy = await tx.query<QueryResultRow & { public_id: string; kind: PublicShareKind }>({
          name: "public_share_route_sync_legacy_prune_v2",
          text: `DELETE FROM control.public_share_routes AS src
            WHERE src.kind = $1
              AND src.space_id <> $2
              AND src.target_id = ANY($3::text[])
              AND EXISTS (
                SELECT 1 FROM control.public_share_routes AS dst
                WHERE dst.kind = src.kind
                  AND dst.space_id = $2
                  AND dst.target_id = src.target_id
              )
              AND ${channelSpaceOwnershipFenceSql("$1", "$2", "src.target_id")}
            RETURNING src.public_id, src.kind`,
          values: [input.kind, targetSpaceId, legacyTargetIds],
          maxRows: Math.max(legacyTargetIds.length * 4, 16),
        });
        removedRows.push(...staleLegacy);

        const movedLegacy = await tx.query<PublicShareRouteRow>({
          name: "public_share_route_sync_space_v2",
          text: `UPDATE control.public_share_routes
            SET space_id = $2, updated_at = $3
            WHERE kind = $1 AND target_id = ANY($4::text[]) AND space_id <> $2
              AND ${channelSpaceOwnershipFenceSql("$1", "$2", "target_id")}
            RETURNING public_id, kind, space_id, target_id`,
          values: [input.kind, targetSpaceId, updatedAt, legacyTargetIds],
          maxRows: legacyTargetIds.length,
        });
        updatedRows.push(...movedLegacy);
      }

      return { removed: removedRows, updated: updatedRows };
    });

    for (const stale of removed) {
      this.directoryDatabase.placementHints?.forgetPublicShareRoute(stale.kind, stale.public_id);
    }
    return updated.map((row) => this.rememberRouteRow(row));
  }

  /**
   * Removes orphaned unpersisted routes created for a Space after a concurrent cross-Space move
   * or delete prevented the target row from persisting `public_id` in that Space.
   */
  async removeRoutesForSpace(
    context: { requestId: string; operation: string },
    input: {
      kind: PublicShareKind;
      spaceId: string;
      routes: readonly { targetId: string; publicId: string }[];
    },
  ): Promise<void> {
    if (input.routes.length === 0) return;
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const spaceId = boundedDatabaseIdentifier(input.spaceId, "spaceId");
    const targetIds = input.routes.map((entry) => boundedDatabaseIdentifier(entry.targetId, "targetId"));
    const publicIds = input.routes.map((entry) => entry.publicId);
    await this.directoryDatabase.transaction({
      requestId,
      operation: context.operation,
    }, (tx) => tx.query({
      name: "public_share_route_remove_orphans_v1",
      text: `DELETE FROM control.public_share_routes AS r
        USING unnest($3::text[], $4::text[]) AS v(target_id, public_id)
        WHERE r.kind = $1
          AND r.space_id = $2
          AND r.target_id = v.target_id
          AND r.public_id = v.public_id`,
      values: [input.kind, spaceId, targetIds, publicIds],
      maxRows: 0,
    }));
    for (const entry of input.routes) {
      this.directoryDatabase.placementHints?.forgetPublicShareRoute(input.kind, entry.publicId);
    }
  }

  /**
   * Reconciles route-directory rows against the actual `public_id`s persisted in the shard table:
   * deletes orphaned routes whose target moved/deleted (0 rows persisted) and repairs any target
   * where a concurrent writer persisted a different authoritative `public_id`.
   */
  async reconcilePersistedRoutes(
    context: { requestId: string; operation: string },
    input: {
      kind: PublicShareKind;
      spaceId: string;
      minted: ReadonlyMap<string, string>;
      persisted: ReadonlyMap<string, string>;
    },
  ): Promise<void> {
    const orphaned: { targetId: string; publicId: string }[] = [];
    const mismatched: { targetId: string; publicId: string }[] = [];
    for (const [targetId, mintedId] of input.minted) {
      const saved = input.persisted.get(targetId);
      if (!saved) {
        orphaned.push({ targetId, publicId: mintedId });
      } else if (saved !== mintedId) {
        mismatched.push({ targetId, publicId: saved });
      }
    }
    if (orphaned.length > 0) {
      await this.removeRoutesForSpace(
        { requestId: context.requestId, operation: `${context.operation}.remove_orphans` },
        { kind: input.kind, spaceId: input.spaceId, routes: orphaned },
      );
    }
    if (mismatched.length > 0) {
      await this.syncTargetSpace(
        { requestId: context.requestId, operation: `${context.operation}.reconcile` },
        { kind: input.kind, targetSpaceId: input.spaceId, targets: mismatched },
      );
    }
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

  /**
   * Synchronizes the sitemap publication state on `control.public_share_routes`.
   * Setting `publishedAt` to `null` immediately removes the entry from `/api/public/sitemap`.
   */
  async syncPublication(
    context: { requestId: string; operation: string },
    input: {
      kind: PublicShareKind;
      publicId: string;
      spaceId: string;
      targetId: string;
      publishedAt: string | null;
      canonicalSegment: string | null;
      contentUpdatedAt?: string | null;
    },
  ): Promise<void> {
    if (!isValidPublicShareId(input.publicId)) return;
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const spaceId = boundedDatabaseIdentifier(input.spaceId, "spaceId");
    const targetId = boundedDatabaseIdentifier(input.targetId, "targetId");
    const segment = input.publishedAt && input.canonicalSegment && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(input.canonicalSegment)
      ? input.canonicalSegment.slice(0, 80)
      : null;
    const publishedAt = segment ? input.publishedAt : null;
    const contentUpdatedAt = publishedAt ? (input.contentUpdatedAt ?? publishedAt) : null;
    await this.directoryDatabase.transaction({
      requestId,
      operation: context.operation,
    }, (tx) => tx.query({
      name: "public_share_route_sync_publication_v1",
      text: `UPDATE control.public_share_routes
        SET published_at = $5::timestamptz,
            canonical_segment = $6,
            content_updated_at = $7::timestamptz,
            updated_at = clock_timestamp()
        WHERE public_id = $1 AND kind = $2 AND space_id = $3 AND target_id = $4`,
      values: [input.publicId, input.kind, spaceId, targetId, publishedAt, segment, contentUpdatedAt],
      maxRows: 0,
    }));
  }

  private async withScopedTargets<T>(
    context: { requestId: string; operation: string },
    input: { kind: PublicShareKind; spaceId: string; targetIds: readonly string[] },
    run: (tx: DatabaseTransaction, scope: { kind: PublicShareKind; spaceId: string; targetIds: string[] }) => Promise<T>,
  ): Promise<T | undefined> {
    const targetIds = [...new Set(input.targetIds.map((id) => boundedDatabaseIdentifier(id, "targetId")))];
    if (targetIds.length === 0) return undefined;
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const spaceId = boundedDatabaseIdentifier(input.spaceId, "spaceId");
    return this.directoryDatabase.transaction(
      { requestId, operation: context.operation },
      (tx) => run(tx, { kind: input.kind, spaceId, targetIds }),
    );
  }

  private clearPublicationsSql(whereClause: string, returning = ""): string {
    return `UPDATE control.public_share_routes
      SET published_at = NULL,
          canonical_segment = NULL,
          content_updated_at = NULL,
          updated_at = clock_timestamp()
      WHERE ${whereClause} AND published_at IS NOT NULL${returning}`;
  }

  /** Clears sitemap publication entries for targets that were unpublished, restricted, or deleted. */
  async clearPublications(
    context: { requestId: string; operation: string },
    input: { kind: PublicShareKind; spaceId: string; targetIds: readonly string[] },
  ): Promise<void> {
    await this.withScopedTargets(context, input, (tx, scope) => tx.query({
      name: "public_share_route_clear_publications_v1",
      text: this.clearPublicationsSql("kind = $1 AND space_id = $2 AND target_id = ANY($3::text[])"),
      values: [scope.kind, scope.spaceId, scope.targetIds],
      maxRows: 0,
    }));
  }

  /** Clears all sitemap publications for a Space scheduled for deletion so public shares vanish immediately. */
  async clearSpacePublications(
    context: { requestId: string; operation: string },
    spaceIdValue: string,
  ): Promise<void> {
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const spaceId = boundedDatabaseIdentifier(spaceIdValue, "spaceId");
    const cleared = await this.directoryDatabase.transaction({
      requestId,
      operation: context.operation,
    }, (tx) => tx.query<QueryResultRow & { kind: PublicShareKind; public_id: string }>({
      name: "public_share_route_clear_space_publications_v1",
      text: this.clearPublicationsSql("space_id = $1", " RETURNING kind, public_id"),
      values: [spaceId],
      maxRows: 10_000,
    }));
    for (const row of cleared) {
      this.directoryDatabase.placementHints?.forgetPublicShareRoute(row.kind, row.public_id);
    }
  }

  /** Restores sitemap publications for published targets when a scheduled Space deletion is cancelled. */
  async restoreSpacePublications(
    context: { requestId: string; operation: string },
    input: {
      spaceId: string;
      targets: readonly {
        kind: PublicShareKind;
        targetId: string;
        publicId: string;
        canonicalSegment: string | null;
        publishedAt: string;
        contentUpdatedAt: string | null;
      }[];
    },
  ): Promise<void> {
    const valid = input.targets.filter((entry) => isValidPublicShareId(entry.publicId) && Boolean(entry.canonicalSegment));
    if (valid.length === 0) return;
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const spaceId = boundedDatabaseIdentifier(input.spaceId, "spaceId");
    await this.directoryDatabase.transaction({
      requestId,
      operation: context.operation,
    }, (tx) => tx.query({
      name: "public_share_route_restore_space_publications_v1",
      text: `UPDATE control.public_share_routes AS r
        SET published_at = v.published_at::timestamptz,
            canonical_segment = v.canonical_segment,
            content_updated_at = COALESCE(v.content_updated_at::timestamptz, v.published_at::timestamptz),
            updated_at = clock_timestamp()
        FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[])
          AS v(kind, target_id, public_id, canonical_segment, published_at, content_updated_at)
        WHERE r.space_id = $1 AND r.kind = v.kind AND r.target_id = v.target_id AND r.public_id = v.public_id`,
      values: [
        spaceId,
        valid.map((entry) => entry.kind),
        valid.map((entry) => entry.targetId),
        valid.map((entry) => entry.publicId),
        valid.map((entry) => entry.canonicalSegment),
        valid.map((entry) => entry.publishedAt),
        valid.map((entry) => entry.contentUpdatedAt ?? entry.publishedAt),
      ],
      maxRows: 0,
    }));
  }

  /** Atomically removes public share routes and all public engagement rows for deleted Pages or Channels. */
  async deleteRoutesAndEngagement(
    context: { requestId: string; operation: string },
    input: { kind: PublicShareKind; spaceId: string; targetIds: readonly string[] },
  ): Promise<void> {
    const removed = await this.withScopedTargets(context, input, async (tx, scope) => {
      const routes = await tx.query<QueryResultRow & { public_id: string }>({
        name: "public_share_route_delete_lookup_v1",
        text: `SELECT public_id FROM control.public_share_routes
          WHERE kind = $1 AND space_id = $2 AND target_id = ANY($3::text[])
          FOR UPDATE`,
        values: [scope.kind, scope.spaceId, scope.targetIds],
        maxRows: scope.targetIds.length,
      });
      const publicIds = routes.map((row) => row.public_id);
      if (publicIds.length > 0) {
        for (const table of ["control.public_page_reactions", "control.public_page_poll_votes", "control.public_page_comments"]) {
          await tx.query({
            name: `public_share_delete_${table.slice(8)}_v1`,
            text: `DELETE FROM ${table} WHERE kind = $1 AND public_id = ANY($2::text[])`,
            values: [scope.kind, publicIds],
            maxRows: 0,
          });
        }
        await tx.query({
          name: "public_share_route_delete_rows_v1",
          text: `DELETE FROM control.public_share_routes
            WHERE kind = $1 AND space_id = $2 AND target_id = ANY($3::text[])`,
          values: [scope.kind, scope.spaceId, scope.targetIds],
          maxRows: 0,
        });
      }
      return publicIds;
    });
    for (const publicId of removed ?? []) {
      this.directoryDatabase.placementHints?.forgetPublicShareRoute(input.kind, publicId);
    }
  }

  /** Returns bounded currently-published routes across all Spaces for `/api/public/sitemap`. */
  async listPublishedRoutes(
    context: { requestId: string; operation: string },
    input?: { limit?: number },
  ): Promise<readonly PublicSitemapEntry[]> {
    const requestId = boundedDatabaseIdentifier(context.requestId, "requestId");
    const limit = Math.max(1, Math.min(1000, Math.floor(input?.limit ?? 1000)));
    const rows = await this.directoryDatabase.transaction({
      requestId,
      operation: context.operation,
      statement: "single_read",
    }, (tx) => tx.query<QueryResultRow & {
      kind: PublicShareKind;
      public_id: string;
      canonical_segment: string;
      published_at: Date | string;
      content_updated_at: Date | string | null;
    }>({
      name: "public_share_route_list_published_v1",
      text: `SELECT kind, public_id, canonical_segment, published_at, content_updated_at
        FROM control.public_share_routes
        WHERE published_at IS NOT NULL AND canonical_segment IS NOT NULL
        ORDER BY content_updated_at DESC NULLS LAST, public_id ASC
        LIMIT $1`,
      values: [limit],
      maxRows: limit,
    }));
    return rows.map((row) => {
      const publishedAt = row.published_at instanceof Date ? row.published_at.toISOString() : String(row.published_at);
      const rawUpdated = row.content_updated_at ?? row.published_at;
      const updatedAt = rawUpdated instanceof Date ? rawUpdated.toISOString() : String(rawUpdated);
      return Object.freeze({
        kind: row.kind,
        publicId: row.public_id,
        canonicalSegment: row.canonical_segment,
        publishedAt,
        updatedAt,
      });
    });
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
    const persistedById = new Map<string, string>();
    for (const row of persisted) {
      if (row.public_id) persistedById.set(row.channel_id, row.public_id);
    }
    await routes.reconcilePersistedRoutes(
      { requestId: input.requestId, operation: "channel.public_route" },
      { kind: "channel", spaceId: input.spaceId, minted: ensured, persisted: persistedById },
    );
    for (const ch of input.channels) {
      if (!ch.publicId && typeof ch.id === "string") {
        const assigned = persistedById.get(ch.id);
        if (assigned) ch.publicId = assigned;
      }
    }
  } catch {
    // Non-fatal fallback when write is unavailable (e.g. read-only replica or mock DB).
  }
}
