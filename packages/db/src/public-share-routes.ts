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
    return { hasUpdate: true, slug: null };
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
    input.publicSlug ?? "",
    input.title,
    input.headRevision,
    input.version,
    input.updatedAt,
    input.spaceName,
    input.openToJoin,
    input.children.map((child) => [
      child.pageId,
      child.publicId ?? "",
      child.publicSlug ?? "",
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
    input.publicSlug ?? "",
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
  ): Promise<PublicShareRoute | null> {
    const publicId = typeof rawPublicId === "string" ? rawPublicId.trim().toLowerCase() : "";
    if (!isValidPublicShareId(publicId)) return null;
    const cached = this.directoryDatabase.placementHints?.getPublicShareRoute(kind, publicId);
    if (cached) return cached;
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
}
