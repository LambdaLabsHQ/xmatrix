/** Shared in-memory `upsertFact` test double for GitHub webhook subscription tests. */
export function createInMemoryGitHubFactStore({ wokenLiveInstanceIds = [] } = {}) {
  const blocks = new Map();
  const upserted = [];
  const upsertFact = async (_env, input) => {
    const key = `${input.channelId}:${input.messageId}`;
    const existing = blocks.get(key);
    const outcome = input.merge(existing?.appMetadata);
    const mode = existing ? (outcome.unchanged ? "unchanged" : "edited") : "appended";
    if (!outcome.unchanged) {
      blocks.set(key, {
        channelId: input.channelId,
        messageId: input.messageId,
        body: outcome.body,
        appMetadata: outcome.appMetadata,
      });
    }
    upserted.push({
      channelId: input.channelId,
      messageId: input.messageId,
      mode,
      outcome,
      subscriberInstanceIds: input.subscriberInstanceIds,
      ...(input.underMessageId ? { underMessageId: input.underMessageId } : {}),
      ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}),
    });
    return {
      ok: true,
      mode,
      messageId: input.messageId,
      outcome,
      wokenLiveInstanceIds: outcome.terminal
        ? (input.subscriberInstanceIds ?? []).filter((id) => wokenLiveInstanceIds.includes(id))
        : [],
    };
  };
  return { blocks, upserted, upsertFact };
}
