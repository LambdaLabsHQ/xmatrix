import type { QueryResultRow } from "pg";
import { isValidPublicShareId, type PublicShareKind } from "@xmatrix/protocol";
import type { AuthorityDatabase } from "./contracts.js";
import { DatabaseContractError } from "./errors.js";
import { boundedDatabaseIdentifier } from "./identifiers.js";

export interface PublicPollSummary {
  readonly counts: readonly number[];
  readonly total: number;
  readonly viewerOption: number | null;
}

export interface PublicEngagementComment {
  readonly id: string;
  readonly authorName: string;
  readonly body: string;
  readonly quote: string | null;
  readonly sectionHash: string | null;
  readonly createdAt: string;
}

export interface PublicEngagementRead {
  readonly reactions: { readonly helpful: number; readonly insightful: number };
  readonly viewerReactions: readonly string[];
  readonly polls: Readonly<Record<string, PublicPollSummary>>;
  readonly comments: readonly PublicEngagementComment[];
}

const VALID_REACTIONS = new Set(["helpful", "insightful"]);
const MAX_COMMENTS_RETURNED = 50;
const SECTION_HASH_RE = /^#section:[a-z0-9_~-]{1,100}$/u;

function sanitizeQuote(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.replace(/\s+/gu, " ").trim().slice(0, 300);
  return clean.length > 0 ? clean : null;
}

function sanitizeSectionHash(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim().toLowerCase();
  return SECTION_HASH_RE.test(clean) ? clean : null;
}

function sanitizePollId(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,48}$/u.test(clean)) {
    throw new DatabaseContractError("Invalid poll identifier");
  }
  return clean;
}

function sanitizeFingerprint(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!/^[a-f0-9]{16,64}$/u.test(clean)) {
    throw new DatabaseContractError("Invalid viewer fingerprint");
  }
  return clean;
}

/**
 * Control-plane persistence for interactive public page engagement (poll votes,
 * helpful/insightful reactions, and public reader Q&A comments), keyed by immutable
 * `(kind, public_id)` and strictly gated by the caller verifying live publication first.
 */
export class PostgresPublicEngagementRepository {
  constructor(private readonly database: AuthorityDatabase) {}

  async read(input: {
    readonly requestId: string;
    readonly kind: PublicShareKind;
    readonly publicId: string;
    readonly viewerHash?: string | null;
  }): Promise<PublicEngagementRead> {
    if (!isValidPublicShareId(input.publicId)) {
      throw new DatabaseContractError("Invalid public share id");
    }
    const requestId = boundedDatabaseIdentifier(input.requestId, "requestId");
    const viewerHash = input.viewerHash ? sanitizeFingerprint(input.viewerHash) : null;
    return this.database.transaction({
      requestId,
      operation: "public.engagement.read",
      statement: "single_read",
    }, async (tx) => {
      const rows = await tx.query<QueryResultRow & {
        reactions_json: readonly { reaction: string; cnt: string | number }[] | null;
        viewer_reactions_json: readonly string[] | null;
        polls_json: readonly { poll_id: string; option_index: number; cnt: string | number }[] | null;
        viewer_votes_json: readonly { poll_id: string; option_index: number }[] | null;
        comments_json: readonly {
          comment_id: string;
          author_name: string;
          body: string;
          quote?: string | null;
          section_hash?: string | null;
          created_at: Date | string;
        }[] | null;
      }>({
        name: "public_engagement_read_v2",
        text: `WITH reactions AS (
            SELECT reaction, COUNT(*)::int AS cnt
            FROM control.public_page_reactions
            WHERE kind = $1 AND public_id = $2
            GROUP BY reaction
            LIMIT 8
          ), viewer_reactions AS (
            SELECT reaction
            FROM control.public_page_reactions
            WHERE $3::text IS NOT NULL AND kind = $1 AND public_id = $2 AND viewer_hash = $3
            LIMIT 8
          ), polls AS (
            SELECT poll_id, option_index, COUNT(*)::int AS cnt
            FROM control.public_page_poll_votes
            WHERE kind = $1 AND public_id = $2
            GROUP BY poll_id, option_index
            LIMIT 200
          ), viewer_votes AS (
            SELECT poll_id, option_index
            FROM control.public_page_poll_votes
            WHERE $3::text IS NOT NULL AND kind = $1 AND public_id = $2 AND viewer_hash = $3
            LIMIT 50
          ), comments AS (
            SELECT comment_id, author_name, body, quote, section_hash, created_at
            FROM control.public_page_comments
            WHERE kind = $1 AND public_id = $2 AND deleted_at IS NULL
            ORDER BY created_at DESC, comment_id DESC
            LIMIT $4
          )
          SELECT
            COALESCE((SELECT jsonb_agg(jsonb_build_object('reaction', reaction, 'cnt', cnt)) FROM reactions), '[]'::jsonb) AS reactions_json,
            COALESCE((SELECT jsonb_agg(reaction) FROM viewer_reactions), '[]'::jsonb) AS viewer_reactions_json,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('poll_id', poll_id, 'option_index', option_index, 'cnt', cnt)) FROM polls), '[]'::jsonb) AS polls_json,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('poll_id', poll_id, 'option_index', option_index)) FROM viewer_votes), '[]'::jsonb) AS viewer_votes_json,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('comment_id', comment_id, 'author_name', author_name, 'body', body, 'quote', quote, 'section_hash', section_hash, 'created_at', created_at)) FROM comments), '[]'::jsonb) AS comments_json`,
        values: [input.kind, input.publicId, viewerHash, MAX_COMMENTS_RETURNED],
        maxRows: 1,
      });
      const snapshot = rows[0];
      const reactionRows = Array.isArray(snapshot?.reactions_json) ? snapshot.reactions_json : [];
      let helpful = 0;
      let insightful = 0;
      for (const row of reactionRows) {
        if (row.reaction === "helpful") helpful = Number(row.cnt) || 0;
        if (row.reaction === "insightful") insightful = Number(row.cnt) || 0;
      }

      const viewerReactions: string[] = Array.isArray(snapshot?.viewer_reactions_json)
        ? snapshot.viewer_reactions_json.map((reaction) => String(reaction))
        : [];

      const pollRows = Array.isArray(snapshot?.polls_json) ? snapshot.polls_json : [];
      const viewerVotes = new Map<string, number>();
      if (Array.isArray(snapshot?.viewer_votes_json)) {
        for (const row of snapshot.viewer_votes_json) {
          viewerVotes.set(row.poll_id, Number(row.option_index));
        }
      }

      const pollsByKey = new Map<string, number[]>();
      for (const row of pollRows) {
        const idx = Number(row.option_index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= 8) continue;
        const arr = pollsByKey.get(row.poll_id) ?? [];
        while (arr.length <= idx) arr.push(0);
        arr[idx] = Number(row.cnt) || 0;
        pollsByKey.set(row.poll_id, arr);
      }
      const polls: Record<string, PublicPollSummary> = {};
      for (const [pollId, counts] of pollsByKey) {
        const total = counts.reduce((acc, n) => acc + n, 0);
        polls[pollId] = { counts, total, viewerOption: viewerVotes.get(pollId) ?? null };
      }

      const commentRows = Array.isArray(snapshot?.comments_json) ? snapshot.comments_json : [];
      const comments: PublicEngagementComment[] = commentRows.map((row) => ({
        id: row.comment_id,
        authorName: row.author_name,
        body: row.body,
        quote: typeof row.quote === "string" && row.quote ? row.quote : null,
        sectionHash: typeof row.section_hash === "string" && row.section_hash ? row.section_hash : null,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      }));

      return {
        reactions: { helpful, insightful },
        viewerReactions,
        polls,
        comments,
      };
    });
  }

  async toggleReaction(input: {
    readonly requestId: string;
    readonly kind: PublicShareKind;
    readonly publicId: string;
    readonly reaction: string;
    readonly viewerHash: string;
  }): Promise<{ readonly active: boolean }> {
    if (!isValidPublicShareId(input.publicId)) throw new DatabaseContractError("Invalid public share id");
    if (!VALID_REACTIONS.has(input.reaction)) throw new DatabaseContractError("Invalid reaction");
    const requestId = boundedDatabaseIdentifier(input.requestId, "requestId");
    const viewerHash = sanitizeFingerprint(input.viewerHash);
    return this.database.transaction({ requestId, operation: "public.engagement.react" }, async (tx) => {
      const removed = await tx.query({
        name: "public_engagement_reaction_delete_v1",
        text: `DELETE FROM control.public_page_reactions
          WHERE kind = $1 AND public_id = $2 AND reaction = $3 AND viewer_hash = $4
          RETURNING viewer_hash`,
        values: [input.kind, input.publicId, input.reaction, viewerHash],
        maxRows: 1,
      });
      if (removed.length > 0) return { active: false };
      await tx.query({
        name: "public_engagement_reaction_insert_v1",
        text: `INSERT INTO control.public_page_reactions (kind, public_id, reaction, viewer_hash)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT DO NOTHING`,
        values: [input.kind, input.publicId, input.reaction, viewerHash],
        maxRows: 0,
      });
      return { active: true };
    });
  }

  async votePoll(input: {
    readonly requestId: string;
    readonly kind: PublicShareKind;
    readonly publicId: string;
    readonly pollId: string;
    readonly optionIndex: number;
    readonly viewerHash: string;
  }): Promise<void> {
    if (!isValidPublicShareId(input.publicId)) throw new DatabaseContractError("Invalid public share id");
    if (!Number.isInteger(input.optionIndex) || input.optionIndex < 0 || input.optionIndex >= 8) {
      throw new DatabaseContractError("Invalid poll option");
    }
    const requestId = boundedDatabaseIdentifier(input.requestId, "requestId");
    const pollId = sanitizePollId(input.pollId);
    const viewerHash = sanitizeFingerprint(input.viewerHash);
    await this.database.transaction({ requestId, operation: "public.engagement.vote" }, (tx) =>
      tx.query({
        name: "public_engagement_poll_vote_v1",
        text: `INSERT INTO control.public_page_poll_votes (kind, public_id, poll_id, viewer_hash, option_index, updated_at)
          VALUES ($1, $2, $3, $4, $5, clock_timestamp())
          ON CONFLICT (kind, public_id, poll_id, viewer_hash)
          DO UPDATE SET option_index = EXCLUDED.option_index, updated_at = clock_timestamp()`,
        values: [input.kind, input.publicId, pollId, viewerHash, input.optionIndex],
        maxRows: 0,
      }),
    );
  }

  async addComment(input: {
    readonly requestId: string;
    readonly kind: PublicShareKind;
    readonly publicId: string;
    readonly authorName: string;
    readonly body: string;
    readonly quote?: string | null;
    readonly sectionHash?: string | null;
    readonly viewerHash: string;
  }): Promise<PublicEngagementComment> {
    if (!isValidPublicShareId(input.publicId)) throw new DatabaseContractError("Invalid public share id");
    const requestId = boundedDatabaseIdentifier(input.requestId, "requestId");
    const viewerHash = sanitizeFingerprint(input.viewerHash);
    const authorName = input.authorName.replace(/\s+/gu, " ").trim().slice(0, 60) || "Reader";
    const body = input.body.trim();
    if (!body || [...body].length > 600) {
      throw new DatabaseContractError("Comment must be 1 to 600 characters");
    }
    const quote = sanitizeQuote(input.quote);
    const sectionHash = sanitizeSectionHash(input.sectionHash);
    const commentId = crypto.randomUUID();
    return this.database.transaction({ requestId, operation: "public.engagement.comment.add" }, async (tx) => {
      // Bound burst writes per visitor per public document (max 5 comments in 10 minutes).
      const recent = await tx.query<QueryResultRow & { cnt: string | number }>({
        name: "public_engagement_comment_rate_v1",
        text: `SELECT COUNT(*)::int AS cnt FROM control.public_page_comments
          WHERE kind = $1 AND public_id = $2 AND viewer_hash = $3
            AND created_at > clock_timestamp() - interval '10 minutes'`,
        values: [input.kind, input.publicId, viewerHash],
        maxRows: 1,
      });
      if ((Number(recent[0]?.cnt) || 0) >= 5) {
        throw new DatabaseContractError("Too many comments recently; please wait a few minutes");
      }
      const rows = await tx.query<QueryResultRow & { created_at: Date | string }>({
        name: "public_engagement_comment_insert_v2",
        text: `INSERT INTO control.public_page_comments (comment_id, kind, public_id, author_name, body, quote, section_hash, viewer_hash)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING created_at`,
        values: [commentId, input.kind, input.publicId, authorName, body, quote, sectionHash, viewerHash],
        maxRows: 1,
      });
      const createdAt = rows[0]?.created_at instanceof Date
        ? rows[0].created_at.toISOString()
        : String(rows[0]?.created_at ?? new Date().toISOString());
      return { id: commentId, authorName, body, quote, sectionHash, createdAt };
    });
  }
}
