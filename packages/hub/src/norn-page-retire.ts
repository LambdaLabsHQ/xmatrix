import {
  listRetirableCompletedPageNorns,
  markNornProgramsRetiredFromPage,
  PageControlError,
  PostgresPageRepository,
  type AuthorityDatabase,
  type RetirableCompletedPageNorn,
} from "@xmatrix/db";
import { memoryNornAutoRetireDecision } from "@xmatrix/core-mbt";
import { listPageNornRunNames, removePageNornRunBlocks } from "@xmatrix/protocol";
import { sessionCall } from "./index-routes-pages";
import { nornBlocks } from "./norn-host";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import type { Env } from "./types";

/** Grace window so just-finished one-shots keep their completion fence visible. */
export const NORN_PAGE_RETIRE_GRACE_MS = 24 * 60 * 60 * 1000;
const RETIRE_PER_SHARD = 20;

function sourceMatchesLiveBlock(candidate: RetirableCompletedPageNorn, body: string): boolean {
  const block = nornBlocks(body).find((entry) => entry.name === candidate.pageName);
  return Boolean(block && block.source === candidate.source);
}

function elapsedMsSince(updatedAt: string, nowMs: number): number {
  const at = Date.parse(updatedAt);
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, nowMs - at);
}

/**
 * Deterministic hourly retirement of completed one-shot page Norn fences.
 * Uses Z3 `memory_norn_auto_retire_decision`; strips via `removePageNornRunBlocks`
 * through PageSession `/internal/edit` with `notifyAgents: false`.
 */
export async function retireCompletedPageNornPrograms(env: Env): Promise<void> {
  const errors: unknown[] = [];
  for (const shard of createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-norn-page-retire",
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000,
    lockTimeoutMs: 2_000,
  }).physicalShards) {
    try {
      const candidates = await listRetirableCompletedPageNorns(shard.database, {
        requestId: crypto.randomUUID(),
        shardId: shard.shardId,
        limit: RETIRE_PER_SHARD,
        graceMs: NORN_PAGE_RETIRE_GRACE_MS,
      });
      const byPage = new Map<string, RetirableCompletedPageNorn[]>();
      for (const candidate of candidates) {
        const key = `${candidate.spaceId}:${candidate.pageId}`;
        const list = byPage.get(key) ?? [];
        list.push(candidate);
        byPage.set(key, list);
      }
      for (const group of byPage.values()) {
        try {
          await retirePageGroup(env, shard.database, group);
        } catch (error) {
          errors.push(error);
        }
      }
    } catch (error) {
      errors.push(error);
    }
  }
  if (!errors.length) return;
  throw new AggregateError(
    errors,
    `Completed page Norn retirement failed (${errors.length} batch error${errors.length === 1 ? "" : "s"})`,
  );
}

async function retirePageGroup(
  env: Env,
  database: AuthorityDatabase,
  group: readonly RetirableCompletedPageNorn[],
): Promise<void> {
  const first = group[0];
  if (!first) return;
  const pages = new PostgresPageRepository(database, pageRepositoryOptions(env));
  const principal = { kind: "user" as const, id: first.authorityUserId };
  let page: Awaited<ReturnType<PostgresPageRepository["read"]>>["page"];
  try {
    ({ page } = await pages.read({
      requestId: crypto.randomUUID(),
      spaceId: first.spaceId,
      pageId: first.pageId,
      principal,
    }));
  } catch (error) {
    // Authority left / page gone: watermark so the due queue does not stick.
    if (error instanceof PageControlError && (error.status === 403 || error.status === 404)) {
      await markNornProgramsRetiredFromPage(database, {
        requestId: crypto.randomUUID(),
        spaceId: first.spaceId,
        programIds: group.map((c) => c.programId),
      });
      return;
    }
    throw error;
  }

  const nowMs = Date.now();
  const present = new Set(listPageNornRunNames(page.body));
  const retireNames = new Set<string>();
  const conversationIds: string[] = [];
  const markDone: string[] = [];

  for (const candidate of group) {
    if (!present.has(candidate.pageName)) {
      markDone.push(candidate.programId);
      continue;
    }
    const decision = memoryNornAutoRetireDecision({
      isPageProgram: true,
      stateCompleted: true,
      hasStopOrError: Boolean(candidate.stopReason || candidate.endedError),
      sourceMatches: sourceMatchesLiveBlock(candidate, page.body),
      isGovernance: candidate.governance || Boolean(page.governance),
      agentSuggestOnly: candidate.agentSuggestOnly || page.agentSuggestOnly,
      elapsedMs: elapsedMsSince(candidate.updatedAt, nowMs),
      graceMs: NORN_PAGE_RETIRE_GRACE_MS,
    });
    if (decision === "auto_retire") {
      retireNames.add(candidate.pageName);
      conversationIds.push(candidate.channelId);
      markDone.push(candidate.programId);
    } else if (decision === "keep" && !sourceMatchesLiveBlock(candidate, page.body)) {
      // Superseded source still listed somehow — drop from due queue.
      markDone.push(candidate.programId);
    }
    // defer_human: leave watermark unset so Dream/human can act; will rescan.
  }

  if (retireNames.size > 0) {
    const nextBody = removePageNornRunBlocks(page.body, retireNames);
    if (nextBody !== page.body) {
      const resp = await sessionCall(env, first.spaceId, first.pageId, "/internal/edit", {
        principal: {
          kind: "user",
          id: first.authorityUserId,
          label: "Norn auto-retire",
          system: true,
          authorId: "system:norn-auto-retire",
        },
        baseRevision: page.headRevision,
        body: nextBody,
        conversationIds: [...new Set(conversationIds)],
        notifyAgents: false,
      });
      if (!resp.ok && resp.status !== 409) {
        throw new Error(`Norn auto-retire edit failed (${resp.status}) on page:${first.pageId}`);
      }
      if (!resp.ok) return; // conflict: retry next hour without watermark
    }
  }

  if (markDone.length > 0) {
    await markNornProgramsRetiredFromPage(database, {
      requestId: crypto.randomUUID(),
      spaceId: first.spaceId,
      programIds: markDone,
    });
  }
}
