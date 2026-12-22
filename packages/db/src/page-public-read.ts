import type { QueryResultRow } from "pg";
import { canonicalPublicShareSegment, type PageAuthor, type PageRevision } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import type { PostgresPublicShareRouteDirectory } from "./public-share-routes.js";

export type PublicTargetRow = QueryResultRow & {
  page_id: string;
  title: string | null;
  has_mirrored_body: boolean;
  head_revision: string | number;
  version: string | number;
  storage_mode: "legacy" | "blocks" | null;
  published_at: Date | string | null;
  updated_at: Date | string;
  summary: string | null;
  public_id: string | null;
  public_slug: string | null;
  public_history_enabled: boolean | null;
  space_name: string;
  open_to_join: boolean | null;
  body?: string | null;
  rev_revision?: string | number;
  rev_kind?: PageRevision["kind"];
  rev_authors_json?: PageAuthor[] | string | null;
  rev_conversation_ids?: string[] | null;
  rev_based_on_revision?: string | number | null;
  rev_created_at?: Date | string;
};

export function mapPublicChildMeta(
  children: readonly {
    page_id: string;
    public_id: string | null;
    public_slug: string | null;
    version: string | number;
    head_revision: string | number;
  }[],
) {
  return children.map((child) => ({
    pageId: child.page_id,
    publicId: child.public_id ?? null,
    publicSlug: child.public_slug ?? null,
    version: Number(child.version),
    headRevision: Number(child.head_revision),
  }));
}

/**
 * Loads a single page only when it is published and every ancestor up to root (within `maxDepth`)
 * is `access_mode = 'open'`. Fails closed (returns `undefined`) on unpublished, restricted, missing,
 * or cyclic chains.
 */
export async function loadPublicTargetRow(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  includeBody: boolean,
  maxDepth: number,
): Promise<PublicTargetRow | undefined> {
  const rows = await tx.query<PublicTargetRow>({
    name: includeBody ? "page_public_read_target_v4" : "page_public_head_target_v4",
    text: `WITH RECURSIVE chain AS (
        SELECT p.page_id, p.parent_page_id, p.access_mode, p.published_at, 0 AS depth
        FROM data.pages p
        WHERE p.space_id=$1 AND p.page_id=$2
        UNION ALL
        SELECT parent.page_id, parent.parent_page_id, parent.access_mode, parent.published_at, c.depth + 1
        FROM data.pages parent
        JOIN chain c ON parent.space_id=$1 AND parent.page_id=c.parent_page_id
        WHERE c.depth <= ${maxDepth}
      ),
      gate AS (
        SELECT
          BOOL_AND(access_mode <> 'restricted') AS all_open,
          MAX(depth) <= ${maxDepth} AS within_depth
        FROM chain
      )
      SELECT p.page_id, data.page_title(r.body) AS title,
        COALESCE(r.body <> '', false) AS has_mirrored_body,
        p.head_revision, p.version, p.storage_mode, p.published_at, p.updated_at, p.summary, p.public_id, p.public_slug,
        p.public_history_enabled,
        s.name AS space_name,
        (s.metadata_json->>'openParticipation')::boolean AS open_to_join${includeBody ? `,
        r.body, r.revision AS rev_revision, r.kind AS rev_kind,
        r.authors_json AS rev_authors_json, r.conversation_ids AS rev_conversation_ids,
        r.based_on_revision AS rev_based_on_revision, r.created_at AS rev_created_at` : ""}
      FROM data.pages p
      JOIN gate g ON g.all_open AND g.within_depth
      JOIN data.spaces s ON s.space_id=p.space_id
      JOIN data.page_revisions r
        ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
      WHERE p.space_id=$1 AND p.page_id=$2 AND p.published_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM data.space_deletions sd
          WHERE sd.space_id=s.space_id AND sd.state<>'restored'
        )
      LIMIT 1`,
    values: [spaceId, pageId], maxRows: 1,
  });
  return rows[0];
}

/** Collects page IDs in a newly restricted subtree so their sitemap entries can be cleared immediately. */
export async function queryRestrictedSubtreePageIds(
  tx: DatabaseTransaction,
  spaceId: string,
  rootPageId: string,
  maxDepth: number,
  maxPages: number,
): Promise<string[]> {
  const rows = await tx.query<QueryResultRow & { page_id: string }>({
    name: "page_restricted_subtree_ids_v1",
    text: `WITH RECURSIVE subtree(page_id, depth) AS (
        SELECT page_id, 0 FROM data.pages WHERE space_id=$1 AND page_id=$2
        UNION ALL
        SELECT p.page_id, s.depth + 1
        FROM data.pages p
        JOIN subtree s ON p.parent_page_id = s.page_id
        WHERE p.space_id=$1 AND s.depth < ${maxDepth}
      )
      SELECT page_id FROM subtree LIMIT ${maxPages + 1}`,
    values: [spaceId, rootPageId],
    maxRows: maxPages + 1,
  });
  return rows.map((entry) => entry.page_id);
}

/** Synchronizes a Page's publication state and canonical segment into `control.public_share_routes`. */
export async function syncPagePublicationRoute(
  routes: PostgresPublicShareRouteDirectory,
  input: {
    requestId: string;
    operation: string;
    spaceId: string;
    pageId: string;
    publicId: string | null | undefined;
    publicSlug: string | null | undefined;
    title: string;
    publishedAt: string | null | undefined;
    updatedAt: string;
    bestEffort?: boolean;
  },
): Promise<void> {
  if (!input.publicId) return;
  const canonicalSegment = input.publishedAt
    ? canonicalPublicShareSegment({
        publicId: input.publicId,
        publicSlug: input.publicSlug ?? null,
        title: input.title,
      })
    : null;
  const op = routes.syncPublication(
    { requestId: input.requestId, operation: input.operation },
    {
      kind: "page",
      publicId: input.publicId,
      spaceId: input.spaceId,
      targetId: input.pageId,
      publishedAt: input.publishedAt ?? null,
      canonicalSegment,
      contentUpdatedAt: input.updatedAt,
    },
  );
  if (input.bestEffort) {
    await op.catch(() => {});
  } else {
    await op;
  }
}
