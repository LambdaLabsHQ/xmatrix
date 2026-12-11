import {
  listRetirableCompletedPageNorns,
  PostgresPageRepository,
  type RetirableCompletedPageNorn,
} from "@xmatrix/db";
import { memoryNornAutoRetireDecision } from "@xmatrix/core-mbt";
import { removePageNornRunBlocks } from "@xmatrix/protocol";
import { sessionCall } from "./index-routes-pages";
import { nornBlocks } from "./norn-host";
import { createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import type { Env } from "./types";

/** Grace window so just-finished one-shots keep their completion fence visible. */
export const NORN_PAGE_RETIRE_GRACE_MS = 24 * 60 * 60 * 1000;
const RETIRE_PER_SHARD = 20;

function sourceMatchesLiveBlock(candidate: RetirableCompletedPageNorn, body: string): boolean {
  const block = nornBlocks(body).find((entry) => entry.name === candidate.pageName);
  return Boolean(block && block.source === candidate.source);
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
      // Group by page so one edit can strip multiple spent fences.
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
  if (errors.length > 0) {
    throw new AggregateError(errors, "Completed page Norn retirement did not finish");
  }
}

async function retirePageGroup(
  env: Env,
  database: Parameters<typeof listRetirableCompletedPageNorns>[0],
  group: readonly RetirableCompletedPageNorn[],
): Promise<void> {
  const first = group[0];
  if (!first) return;
  const pages = new PostgresPageRepository(database);
  const principal = { kind: "user" as const, id: first.authorityUserId };
  const { page } = await pages.read({
    requestId: crypto.randomUUID(),
    spaceId: first.spaceId,
    pageId: first.pageId,
    principal,
  });

  const retireNames = new Set<string>();
  const conversationIds: string[] = [];
  for (const candidate of group) {
    const decision = memoryNornAutoRetireDecision({
      isPageProgram: true,
      stateCompleted: true,
      hasStopOrError: false,
      sourceMatches: sourceMatchesLiveBlock(candidate, page.body),
      isGovernance: candidate.governance || Boolean(page.governance),
      agentSuggestOnly: candidate.agentSuggestOnly || page.agentSuggestOnly,
      graceElapsed: true,
    });
    if (decision === "auto_retire") {
      retireNames.add(candidate.pageName);
      conversationIds.push(candidate.channelId);
    }
  }
  if (retireNames.size === 0) return;

  const nextBody = removePageNornRunBlocks(page.body, retireNames);
  if (nextBody === page.body) return;

  const resp = await sessionCall(env, first.spaceId, first.pageId, "/internal/edit", {
    principal: {
      kind: "user",
      id: first.authorityUserId,
      label: "Norn auto-retire",
    },
    baseRevision: page.headRevision,
    body: nextBody,
    conversationIds: [...new Set(conversationIds)],
    notifyAgents: false,
  });
  if (!resp.ok && resp.status !== 409) {
    throw new Error(`Norn auto-retire edit failed (${resp.status}) on page:${first.pageId}`);
  }
}
