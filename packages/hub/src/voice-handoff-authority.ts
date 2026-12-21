import { PostgresPageRepository } from "@xmatrix/db";
import type { VoiceHandoff } from "@xmatrix/protocol";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { postgresReadVoiceSource } from "./postgres-message-authority";
import { getChannel } from "./space-reads";
import type { Env } from "./types";
import { resolveVoiceFinalWithSource, voiceHandoffMetadata } from "./voice-handoff";
import type { AuthorityPrincipal } from "./product-message-command";

export async function authorizeVoiceHandoff(env: Env, channelId: string, userId: string, task: VoiceHandoff) {
  const principal = { kind: "user" as const, id: userId };
  return voiceHandoffMetadata(task, userId,
    blockId => postgresReadVoiceSource(env, { channelId, principal, blockId }),
    async (spaceId, surface) => {
      if (surface.kind === "page") {
        const pages = new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
          applicationName: "xmatrix-voice-page", statementTimeoutMs: 5000, transactionTimeoutMs: 10000, lockTimeoutMs: 2000,
        }), pageRepositoryOptions(env));
        return pages.isOpenToSpace({ requestId: crypto.randomUUID(), spaceId, principal, pageId: surface.id });
      }
      const { channel } = await getChannel(env, { principal, spaceId, channelId: surface.id, includeQuota: false });
      return (channel as { mode?: string }).mode === "open";
    });
}

export async function resolveVoiceFinal(env: Env, channelId: string, principal: AuthorityPrincipal,
  body: string, executionId: unknown) {
  return resolveVoiceFinalWithSource(body, executionId, principal.kind,
    blockId => postgresReadVoiceSource(env, { channelId, principal, blockId }));
}
