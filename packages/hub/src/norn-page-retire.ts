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
import { sessionCall } from "./page-session-client";
import { nornBlocks } from "./norn-host";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import type { Env } from "./types";

/** Grace window so just-finished one-shots keep their completion fence visible. */
export const NORN_PAGE_RETIRE_GRACE_MS = 24 * 60 * 60 * 1000;
const RETIRE_PER_SHARD = 20;
const MAX_RETIRE_PAGES_PER_SHARD = 10;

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
 * through PageSession `/internal/edit` as a system principal.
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
      let after: { updatedAt: string; spaceId: string; pageId: string; pageName: string } | undefined;
      for (let page = 0; page < MAX_RETIRE_PAGES_PER_SHARD; page++) {
        const candidates = await listRetirableCompletedPageNorns(shard.database, {
          requestId: crypto.randomUUID(),
          shardId: shard.shardId,
          limit: RETIRE_PER_SHARD,
          graceMs: NORN_PAGE_RETIRE_GRACE_MS,
          ...(after ? { after } : {}),
        });
        if (candidates.length === 0) break;
        const last = candidates[candidates.length - 1]!;
        after = {
          updatedAt: last.updatedAt,
          spaceId: last.spaceId,
          pageId: last.pageId,
          pageName: last.pageName,
        };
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
        if (candidates.length < RETIRE_PER_SHARD) break;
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
  // Try each distinct candidate authority so one departed user never cancels retirement of other authors' blocks.
  const distinctAuthorities = [...new Set(group.map((c) => c.authorityUserId))];
  let page: Awaited<ReturnType<PostgresPageRepository["read"]>>["page"] | undefined;
  let actingAuthorityUserId = first.authorityUserId;
  const departedAuthorities = new Set<string>();
  for (const authorityUserId of distinctAuthorities) {
    try {
      ({ page } = await pages.read({
        requestId: crypto.randomUUID(),
        spaceId: first.spaceId,
        pageId: first.pageId,
        principal: { kind: "user", id: authorityUserId },
      }));
      actingAuthorityUserId = authorityUserId;
      break;
    } catch (error) {
      if (error instanceof PageControlError && error.status === 404) {
        // Page itself is gone: watermark the whole group.
        await markNornProgramsRetiredFromPage(database, {
          requestId: crypto.randomUUID(),
          spaceId: first.spaceId,
          programIds: group.map((c) => c.programId),
        });
        return;
      }
      if (error instanceof PageControlError && error.status === 403) {
        departedAuthorities.add(authorityUserId);
        continue;
      }
      throw error;
    }
  }
  if (departedAuthorities.size > 0) {
    const departedIds = group.filter((c) => departedAuthorities.has(c.authorityUserId)).map((c) => c.programId);
    if (departedIds.length > 0) {
      await markNornProgramsRetiredFromPage(database, {
        requestId: crypto.randomUUID(),
        spaceId: first.spaceId,
        programIds: departedIds,
      });
    }
  }
  if (!page) return;
  const activeGroup = group.filter((c) => !departedAuthorities.has(c.authorityUserId));
  if (activeGroup.length === 0) return;

  const nowMs = Date.now();
  const present = new Set(listPageNornRunNames(page.body));
  const retireNames = new Set<string>();
  const conversationIds: string[] = [];
  const markDone: string[] = [];

  for (const candidate of activeGroup) {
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
    // defer_human: leave watermark unset so Dream/human can act; cursor paging advances past it.
  }

  if (retireNames.size > 0) {
    const nextBody = removePageNornRunBlocks(page.body, retireNames);
    if (nextBody !== page.body) {
      const resp = await sessionCall(env, first.spaceId, first.pageId, "/internal/edit", {
        principal: {
          kind: "user",
          id: actingAuthorityUserId,
          label: "Norn auto-retire",
          system: true,
          authorId: "system:norn-auto-retire",
        },
        baseRevision: page.headRevision,
        body: nextBody,
        conversationIds: [...new Set(conversationIds)],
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
