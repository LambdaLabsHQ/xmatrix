/**
 * Unified resting-Agent wake helper for persisted block updates (`upsertChannelAppFact`,
 * live source blocks, and app fact transitions).
 *
 * Single evaluation rule: live Agents are woken via `deliverChannelMessage` first;
 * any target that was not awake online (either explicit subscribers or, when no
 * subscriber list is scoped, the Channel's resting resident Agents whenever zero
 * live instances woke) is automatically resumed through `wakeRestingInstances`.
 */
import { wakeRestingInstances } from "./registration-launch-dispatch";
import type { Env } from "./types";

export interface UnifiedBlockRestingWakeInput {
  readonly channelId: string;
  readonly messageId: string;
  readonly commandId: string;
  readonly wakeKey: string;
  readonly prompt: string;
  readonly subscriberInstanceIds?: readonly string[];
  readonly wokenLiveInstanceIds: readonly string[];
}

export async function wakeRestingAgentsForBlockChange(
  env: Env,
  input: UnifiedBlockRestingWakeInput,
  wakeResting: typeof wakeRestingInstances = wakeRestingInstances,
): Promise<string[]> {
  const wokenLive = new Set(input.wokenLiveInstanceIds);
  const subscribers = (input.subscriberInstanceIds ?? [])
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  const wokenResting: string[] = [];

  if (subscribers.length > 0) {
    const missing = [...new Set(subscribers)].filter((id) => !wokenLive.has(id));
    for (const targetInstanceId of missing) {
      const resumed = await wakeResting(env, {
        commandId: `block-wake:${input.commandId}:${targetInstanceId}`.slice(0, 200),
        channelId: input.channelId,
        sourceMessageId: input.messageId,
        targetInstanceId,
        wakeKey: `${input.wakeKey}:${targetInstanceId}`.slice(0, 160),
        prompt: input.prompt,
      }).catch((error: unknown) => {
        console.warn("Unified block resting wake failed for subscriber", {
          channelId: input.channelId,
          messageId: input.messageId,
          targetInstanceId,
          error: error instanceof Error ? error.message : String(error),
        });
        return undefined;
      });
      for (const entry of resumed?.woken ?? []) {
        if (!wokenResting.includes(entry.instanceId)) wokenResting.push(entry.instanceId);
      }
    }
    return wokenResting;
  }

  if (wokenLive.size > 0) {
    return wokenResting;
  }

  const resumed = await wakeResting(env, {
    commandId: `block-wake:${input.commandId}`.slice(0, 200),
    channelId: input.channelId,
    sourceMessageId: input.messageId,
    wakeKey: input.wakeKey.slice(0, 160),
    prompt: input.prompt,
  }).catch((error: unknown) => {
    console.warn("Unified block resting wake failed", {
      channelId: input.channelId,
      messageId: input.messageId,
      error: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  });
  for (const entry of resumed?.woken ?? []) {
    if (!wokenResting.includes(entry.instanceId)) wokenResting.push(entry.instanceId);
  }
  return wokenResting;
}
