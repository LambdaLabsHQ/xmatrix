import type { DingTalkEffectCoordinator,DingTalkCoordinationNativeProof,
  DingTalkInboundEffects,DingTalkInboundJob } from "@xmatrix/db";
import { EVENT_CARD_METADATA_KEY, genericConnectorEventCard } from "@xmatrix/protocol";
import { postgresMessageAppend } from "../postgres-message-authority";
import type { Env } from "../types";

/** Inactive explicit adapter. There is no path/native issuer, route, queue,
 * default verifier or recovery wake registered in production. */
export function createDingTalkCrossDatabaseEffects(input: { env: Env; coordinator: DingTalkEffectCoordinator;
  verifyNative: DingTalkInboundEffects["verifyNative"];
  nativeProof(job: DingTalkInboundJob,signal: AbortSignal): Promise<DingTalkCoordinationNativeProof>;
}): DingTalkInboundEffects {
  return { verifyNative: input.verifyNative,
    async append({ job },fence) {
      for (const destination of await input.coordinator.destinations(job)) {
        const proof=await input.nativeProof(job,fence.signal);
        await input.coordinator.execute({ job,destination,proof,signal: fence.signal,runTarget: async (database,authority,current) => {
          const card = genericConnectorEventCard({
            providerId: "dingtalk",
            providerLabel: "DingTalk",
            feature: "message.received",
            title: "DingTalk message",
            ...(current.candidate.text ? { excerpt: current.candidate.text.slice(0, 1_200) } : {}),
          });
          await postgresMessageAppend(input.env,destination.channelId,{ kind: "append-message",commandId: authority.effectId,
            messageId: authority.effectId,principal: { kind: "user",id: destination.authorityRootUserId },appAuthorId: "dingtalk",
            messageKind: "xmatrix.message.text",body: current.candidate.text,
            residual: { appMetadata: { [EVENT_CARD_METADATA_KEY]: card } } },
          { database,recoveryDatabase: database,spaceId: job.spaceId,dingtalkEffect: authority });
        } });
      }
    } };
}
