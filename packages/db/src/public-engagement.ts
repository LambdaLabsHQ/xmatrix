import type { QueryResultRow } from "pg";
import { isValidPublicShareId, type PublicShareKind } from "@xmatrix/protocol";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { DatabaseContractError } from "./errors.js";
import { boundedDatabaseIdentifier } from "./identifiers.js";
import { storedIso } from "./stored-values.js";

export interface PublicPollSummary {
  readonly counts: readonly number[]; readonly total: number; readonly viewerOption: number | null;
}
export interface PublicEngagementComment {
  readonly id: string; readonly authorName: string; readonly body: string; readonly createdAt: string;
}
export interface PublicEngagementRead {
  readonly reactions: { readonly helpful: number; readonly insightful: number };
  readonly viewerReactions: readonly string[];
  readonly polls: Readonly<Record<string, PublicPollSummary>>;
  readonly comments: readonly PublicEngagementComment[];
}

const VALID_REACTIONS = new Set(["helpful", "insightful"]);
const MAX_COMMENTS_RETURNED = 50;

function sanitizeToken(raw: string, pattern: RegExp, label: string): string {
  const clean = raw.trim().toLowerCase();
  if (!pattern.test(clean)) throw new DatabaseContractError(label);
  return clean;
}
const sanitizePollId = (raw: string) => sanitizeToken(raw, /^[a-z0-9_-]{1,48}$/u, "Invalid poll identifier");
const sanitizeFingerprint = (raw: string) => sanitizeToken(raw, /^[a-f0-9]{16,64}$/u, "Invalid viewer fingerprint");

/** Control-plane persistence for interactive public page engagement (poll votes, reactions, comments). */
export class PostgresPublicEngagementRepository {
  constructor(private readonly database: AuthorityDatabase) {}

  private run<T>(
    input: { readonly requestId: string; readonly publicId: string },
    operation: string,
    fn: (tx: DatabaseTransaction) => Promise<T>,
    singleRead = false,
  ): Promise<T> {
    if (!isValidPublicShareId(input.publicId)) throw new DatabaseContractError("Invalid public share id");
    return this.database.transaction({
      requestId: boundedDatabaseIdentifier(input.requestId, "requestId"),
      operation: `public.engagement.${operation}`,
      ...(singleRead ? { statement: "single_read" as const } : {}),
    }, fn);
  }

  async read(input: {
    readonly requestId: string; readonly kind: PublicShareKind; readonly publicId: string; readonly viewerHash?: string | null;
  }): Promise<PublicEngagementRead> {
    const viewerHash = input.viewerHash ? sanitizeFingerprint(input.viewerHash) : null;
    return this.run(input, "read", async (tx) => {
      const reactionRows = await tx.query<QueryResultRow & { reaction: string; cnt: string | number }>({
        name: "public_engagement_reactions_v1",
        text: "SELECT reaction, COUNT(*)::int AS cnt FROM control.public_page_reactions WHERE kind = $1 AND public_id = $2 GROUP BY reaction",
        values: [input.kind, input.publicId], maxRows: 8,
      });
      let helpful = 0, insightful = 0;
      for (const row of reactionRows) {
        if (row.reaction === "helpful") helpful = Number(row.cnt) || 0;
        if (row.reaction === "insightful") insightful = Number(row.cnt) || 0;
      }
      const viewerReactions = viewerHash ? (await tx.query<QueryResultRow & { reaction: string }>({
        name: "public_engagement_viewer_reactions_v1",
        text: "SELECT reaction FROM control.public_page_reactions WHERE kind = $1 AND public_id = $2 AND viewer_hash = $3",
        values: [input.kind, input.publicId, viewerHash], maxRows: 8,
      })).map((r) => r.reaction) : [];
      const pollRows = await tx.query<QueryResultRow & { poll_id: string; option_index: number; cnt: string | number }>({
        name: "public_engagement_poll_counts_v1",
        text: "SELECT poll_id, option_index, COUNT(*)::int AS cnt FROM control.public_page_poll_votes WHERE kind = $1 AND public_id = $2 GROUP BY poll_id, option_index",
        values: [input.kind, input.publicId], maxRows: 200,
      });
      const viewerVotes = new Map<string, number>();
      if (viewerHash) {
        const ownVotes = await tx.query<QueryResultRow & { poll_id: string; option_index: number }>({
          name: "public_engagement_viewer_votes_v1",
          text: "SELECT poll_id, option_index FROM control.public_page_poll_votes WHERE kind = $1 AND public_id = $2 AND viewer_hash = $3",
          values: [input.kind, input.publicId, viewerHash], maxRows: 50,
        });
        for (const row of ownVotes) viewerVotes.set(row.poll_id, Number(row.option_index));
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
        polls[pollId] = { counts, total: counts.reduce((acc, n) => acc + n, 0), viewerOption: viewerVotes.get(pollId) ?? null };
      }
      const commentRows = await tx.query<QueryResultRow & {
        comment_id: string; author_name: string; body: string; created_at: Date | string;
      }>({
        name: "public_engagement_comments_list_v1",
        text: `SELECT comment_id, author_name, body, created_at FROM control.public_page_comments
          WHERE kind = $1 AND public_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC, comment_id DESC LIMIT $3`,
        values: [input.kind, input.publicId, MAX_COMMENTS_RETURNED], maxRows: MAX_COMMENTS_RETURNED,
      });
      return {
        reactions: { helpful, insightful }, viewerReactions, polls,
        comments: commentRows.map((row) => ({
          id: row.comment_id, authorName: row.author_name, body: row.body, createdAt: storedIso(row.created_at),
        })),
      };
    }, true);
  }

  async toggleReaction(input: {
    readonly requestId: string; readonly kind: PublicShareKind; readonly publicId: string;
    readonly reaction: string; readonly viewerHash: string;
  }): Promise<{ readonly active: boolean }> {
    if (!VALID_REACTIONS.has(input.reaction)) throw new DatabaseContractError("Invalid reaction");
    const viewerHash = sanitizeFingerprint(input.viewerHash);
    return this.run(input, "react", async (tx) => {
      const removed = await tx.query({
        name: "public_engagement_reaction_delete_v1",
        text: "DELETE FROM control.public_page_reactions WHERE kind = $1 AND public_id = $2 AND reaction = $3 AND viewer_hash = $4 RETURNING viewer_hash",
        values: [input.kind, input.publicId, input.reaction, viewerHash], maxRows: 1,
      });
      if (removed.length > 0) return { active: false };
      await tx.query({
        name: "public_engagement_reaction_insert_v1",
        text: "INSERT INTO control.public_page_reactions (kind, public_id, reaction, viewer_hash) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
        values: [input.kind, input.publicId, input.reaction, viewerHash], maxRows: 0,
      });
      return { active: true };
    });
  }

  async votePoll(input: {
    readonly requestId: string; readonly kind: PublicShareKind; readonly publicId: string;
    readonly pollId: string; readonly optionIndex: number; readonly viewerHash: string;
  }): Promise<void> {
    if (!Number.isInteger(input.optionIndex) || input.optionIndex < 0 || input.optionIndex >= 8) {
      throw new DatabaseContractError("Invalid poll option");
    }
    const pollId = sanitizePollId(input.pollId), viewerHash = sanitizeFingerprint(input.viewerHash);
    await this.run(input, "vote", (tx) => tx.query({
      name: "public_engagement_poll_vote_v1",
      text: `INSERT INTO control.public_page_poll_votes (kind, public_id, poll_id, viewer_hash, option_index, updated_at)
        VALUES ($1, $2, $3, $4, $5, clock_timestamp())
        ON CONFLICT (kind, public_id, poll_id, viewer_hash)
        DO UPDATE SET option_index = EXCLUDED.option_index, updated_at = clock_timestamp()`,
      values: [input.kind, input.publicId, pollId, viewerHash, input.optionIndex], maxRows: 0,
    }));
  }

  async addComment(input: {
    readonly requestId: string; readonly kind: PublicShareKind; readonly publicId: string;
    readonly authorName: string; readonly body: string; readonly viewerHash: string;
  }): Promise<PublicEngagementComment> {
    const viewerHash = sanitizeFingerprint(input.viewerHash);
    const authorName = input.authorName.replace(/\s+/gu, " ").trim().slice(0, 60) || "Reader";
    const body = input.body.trim();
    if (!body || [...body].length > 600) throw new DatabaseContractError("Comment must be 1 to 600 characters");
    const commentId = crypto.randomUUID();
    return this.run(input, "comment.add", async (tx) => {
      const recent = await tx.query<QueryResultRow & { cnt: string | number }>({
        name: "public_engagement_comment_rate_v1",
        text: `SELECT COUNT(*)::int AS cnt FROM control.public_page_comments
          WHERE kind = $1 AND public_id = $2 AND viewer_hash = $3 AND created_at > clock_timestamp() - interval '10 minutes'`,
        values: [input.kind, input.publicId, viewerHash], maxRows: 1,
      });
      if ((Number(recent[0]?.cnt) || 0) >= 5) {
        throw new DatabaseContractError("Too many comments recently; please wait a few minutes");
      }
      const rows = await tx.query<QueryResultRow & { created_at: Date | string }>({
        name: "public_engagement_comment_insert_v1",
        text: "INSERT INTO control.public_page_comments (comment_id, kind, public_id, author_name, body, viewer_hash) VALUES ($1, $2, $3, $4, $5, $6) RETURNING created_at",
        values: [commentId, input.kind, input.publicId, authorName, body, viewerHash], maxRows: 1,
      });
      return { id: commentId, authorName, body, createdAt: rows[0]?.created_at ? storedIso(rows[0].created_at) : new Date().toISOString() };
    });
  }
}
