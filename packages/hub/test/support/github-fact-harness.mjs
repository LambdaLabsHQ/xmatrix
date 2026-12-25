import {
  ControlError,
  MessageAuthorityError,
  PostgresNornProgramRepository,
  XMATRIX_SYSTEM_AUTHOR_ID,
} from "@xmatrix/db";
const db = {
  ControlError,
  MessageAuthorityError,
  PostgresNornProgramRepository,
  XMATRIX_SYSTEM_AUTHOR_ID,
};
import {
  SYSTEM_ANNOTATION_AUTHOR,
  addressesInstance,
  channelInstanceAddress,
  computeEditCursorSpan,
  diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates,
  isChannelResidentInstance,
  isNonDocumentRuntimeRecord,
  messagePublicationEvidence,
  parseConnectorInvocation,
  parseMessageInteraction,
  plainRecord,
  summonMentions,
} from "@xmatrix/protocol";
const protocol = {
  SYSTEM_ANNOTATION_AUTHOR,
  addressesInstance,
  channelInstanceAddress,
  computeEditCursorSpan,
  diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates,
  isChannelResidentInstance,
  isNonDocumentRuntimeRecord,
  messagePublicationEvidence,
  parseConnectorInvocation,
  parseMessageInteraction,
  plainRecord,
  summonMentions,
};
import * as connectorDelivery from "../../src/connector-message-delivery.ts";
import * as frame from "../../src/runtime-transport/channel-message-frame.ts";
import { loadCommonJsSourceModule } from "./commonjs-source-module.mjs";

/** Exercise the production append, fact and delivery paths. Only storage,
 * live transport receipts and the final registration call are simulated. */
export function createInMemoryGitHubFactStore({ wokenLiveInstanceIds = [], onUpdate, onAppend } = {}) {
  const blocks = new Map();
  const upserted = [], appended = [], woken = [], published = [];
  const updateCommandIds = [], appendCommandIds = [], aboutSchedules = [];
  const audience = { recipientUserIds: [], recipientNotifications: [], instanceOwnerUserIds: ["owner"] };
  const dependencies = {
    "@xmatrix/db": db,
    "@xmatrix/protocol": protocol,
    "./connector-message-delivery": connectorDelivery,
    "./message-sender-presentation": { productMessageSenderPresentation: snapshot => snapshot },
    "./runtime-transport/channel-message-frame": frame,
    "./channel-about-schedule": { scheduleChannelAbout: async (_env, input) => { aboutSchedules.push(input); } },
    "./channel-block-session-sync": {
      closeLiveChannelBlockSession: async () => undefined,
      notifyLiveChannelDocumentSessionExternalSync: async () => undefined,
      submitLiveChannelBlockExternalEdit: async () => ({ handled: false }),
      syncLiveChannelBlockEdit: async () => undefined,
      syncLiveChannelBlockMeta: async () => undefined,
    },
    "./billing-notice": { postBillingNotice: async () => {} },
    "./connectors/result-retention": { armAppResultRetention: async () => {} },
    "./registration-launch-dispatch": { wakeRestingInstances: async (_env, input) => {
      woken.push(input);
      return { woken: [], refused: [] };
    } },
    "./postgres-message-authority": {
      withPostgresMessageRequestScope: async (_env, run) => run({}),
      postgresMessageErrorResponse: (error) => { throw error; },
      postgresMessageRoute: async () => ({ spaceId: "space-1" }),
      postgresMessageLiveAudience: async () => audience,
      postgresMessageUpdateAppFact: async (_env, input) => {
        updateCommandIds.push(input.commandId);
        if (onUpdate) return onUpdate(input, updateCommandIds.length - 1);
        const key = input.channelId + ":" + input.messageId;
        const existing = blocks.get(key);
        if (!existing) return null;
        const outcome = input.merge(existing.appMetadata);
        const entityVersion = existing.entityVersion + (outcome.unchanged ? 0 : 1);
        const editedMessage = { ...existing, body: outcome.body, appMetadata: outcome.appMetadata, entityVersion };
        if (!outcome.unchanged) blocks.set(key, editedMessage);
        return { outcome, unchanged: outcome.unchanged, receipt: { entityVersion }, editedMessage };
      },
      postgresMessageAppend: async (_env, channelId, command) => {
        appendCommandIds.push(command.commandId);
        if (onAppend) return onAppend(command, appendCommandIds.length - 1);
        const { messageId, body } = command;
        const key = channelId + ":" + messageId;
        const reused = blocks.has(key);
        const senderSnapshot = command.xmatrixAuthor ? { kind: "system", identityId: "xmatrix" }
          : { kind: "app", identityId: command.appAuthorId };
        if (!reused) blocks.set(key, { channelId, messageId, body, entityVersion: 1, appMetadata: command.residual?.appMetadata });
        return { senderSnapshot, entityVersion: 1, sequence: 1, liveRouting: audience, reused };
      },
    },
    "./runtime-transport/runtime-principal-delivery": {
      deliverToAudience: async ({ request, onResponse }) => {
        const share = { instances: true, owner: "owner" };
        published.push(request(share));
        await onResponse?.(share, Response.json({ agent: { wokenInstanceIds: wokenLiveInstanceIds } }));
      },
      runtimeJsonRequest: (_url, payload) => payload,
    },
  };
  const resolveDep = id => dependencies[id] ?? {};
  const ready = (async () => {
    dependencies["./unified-block-wake"] = await loadCommonJsSourceModule(
      new URL("../../src/unified-block-wake.ts", import.meta.url),
      resolveDep,
    );
    const messages = dependencies["./channel-messages"] = await loadCommonJsSourceModule(
      new URL("../../src/channel-messages.ts", import.meta.url),
      resolveDep,
    );
    const product = await loadCommonJsSourceModule(
      new URL("../../src/product-message-append.ts", import.meta.url),
      resolveDep,
    );
    return { ...messages, ...product };
  })();
  const upsertFact = async (env, input) => {
    const result = await (await ready).upsertChannelGitHubFact(env, input);
    upserted.push({ ...input, ...result });
    return result;
  };
  const append = async (env, channelId, input) => {
    appended.push({ channelId, ...input });
    return (await ready).dispatchProductMessageAppend(env, channelId, input);
  };
  return { blocks, upserted, upsertFact, append, appended, woken, published, updateCommandIds, appendCommandIds, aboutSchedules,
    upsertChannelGitHubFact: upsertFact, upsertAppFact: async (...args) => (await ready).upsertChannelAppFact(...args) };
}
