import { PostgresPageRepository } from "@xmatrix/db";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import type { Env } from "./types";

/**
 * A page restricted itself or through an ancestor keeps the conversations that work for it closed.
 * Fails closed (`true`) when the page is absent from the reader's tree or depth exceeds the bound.
 */
export async function effectivelyRestricted(env: Env, spaceId: string, pageId: string, userId: string): Promise<boolean> {
  const repository = new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-automations", statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }));
  const { pages: tree } = await repository.tree({ requestId: crypto.randomUUID(),
    spaceId, principal: { kind: "user", id: userId } });
  const byId = new Map(tree.map((page) => [page.pageId, page]));
  const target = byId.get(pageId);
  if (!target) return true;
  if (typeof target.effectivelyRestricted === "boolean") return target.effectivelyRestricted;
  for (let page: typeof target | undefined = target, depth = 0; page; page = page.parentPageId
    ? byId.get(page.parentPageId) : undefined, depth++) {
    if (depth >= 64 || page.accessMode === "restricted") return true;
  }
  return false;
}
