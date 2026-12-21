import { wakeRestingInstances } from "./registration-launch-dispatch";
import type { Env } from "./types";

/** One work audience for a committed block, independent of process state.
 * The runtime delivers the row itself to all connected readers. */
export type BlockWorkAudience =
  | { mode: "none" }
  | { mode: "all" }
  | { mode: "targets"; instanceIds: readonly string[] };

export function blockWorkFields(audience: BlockWorkAudience) {
  if (audience.mode === "all") return { wakeAllLiveAgents: true };
  return { wakeSubscriberInstanceIds: audience.mode === "targets" ? audience.instanceIds : [] };
}

/** PostgreSQL selects only eligible sleeping/interrupted Instances. A live
 * receipt from one peer says nothing about the others in the same Channel. */
export async function wakeRestingAgentsForBlockChange(
  env: Env,
  input: {
    channelId: string;
    messageId: string;
    entityVersion: number;
    body: string;
    actorUserId?: string;
    plan: BlockWorkAudience;
    wokenLiveInstanceIds?: readonly string[];
  },
): Promise<string[]> {
  if (input.plan.mode === "none") return [];
  const { channelId, messageId, entityVersion, actorUserId } = input;
  const live = new Set(input.wokenLiveInstanceIds);
  const targets = input.plan.mode === "all" ? [undefined]
    : [...new Set(input.plan.instanceIds)].filter(id => id.trim() && !live.has(id));
  const woken = new Set<string>();
  for (const targetInstanceId of targets) {
    const resumed = await wakeRestingInstances(env, {
      commandId: `block-wake:v${entityVersion}:${messageId}:${targetInstanceId ?? "all"}`.slice(0, 200),
      channelId,
      sourceMessageId: messageId,
      sourceEntityVersion: entityVersion,
      // An Instance can fall asleep between its socket receipt and this
      // query. Exclude recipients before SQL applies the broadcast limit.
      ...(targetInstanceId ? { targetInstanceId } : live.size ? { excludeInstanceIds: [...live] } : {}),
      ...(actorUserId ? { actorUserId } : {}),
      prompt: input.body,
    }).catch((error: unknown) => {
      console.warn("Block delivery to resting Instances failed", {
        channelId, messageId, entityVersion, targetInstanceId,
        error: error instanceof Error ? error.name : "unknown",
      });
      return undefined;
    });
    for (const { instanceId } of resumed?.woken ?? []) woken.add(instanceId);
  }
  return [...woken];
}
