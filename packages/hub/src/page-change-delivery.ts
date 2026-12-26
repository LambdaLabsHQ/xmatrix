import { wakeRestingAgentsForBlockChange } from "./unified-block-wake";
import {
  createDocumentWorkDispatcher,
  planDocumentWork,
  type DocumentWorkEvent,
} from "./document-work-dispatch";
import { PostgresPageRepository, type PagePrincipal } from "@xmatrix/db";
import {
  addressesInstance,
  existingInstanceMentionScanner,
  filterOperationalMentions,
  pageChangedBlocks,
  pageReferenceToken,
} from "@xmatrix/protocol";
import {
  addedSummonTexts,
  deliverChannelMessage,
  selectRestingWakePlanFromScope,
  type EditNotifyInstanceCandidate,
  type EditRestingWakePlan,
} from "./channel-messages";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { tellPageCoWriter } from "./page-co-write-instruction";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import {
  postgresMessageHistory,
  postgresMessageLiveAgentPresence,
  postgresMessageLiveAudience,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import { dispatchProductMessageAppend } from "./product-message-append";
import { dispatchRegistrationLaunchesAfterMessage } from "./registration-launch-dispatch";
import { hasBroadcastMention } from "./runtime-transport/channel-message-frame";
import { createChannel, getChannel } from "./spaces";
import type { Env } from "./types";

const MAX_LINKED_CONVERSATIONS = 12;
const MAX_DIFF_LINES = 8;
const MAX_DIFF_CHARS = 800;
const RECENT_SUMMON_DEDUP_MS = 60_000;

export interface PageEditDeliveryAnalysis {
  readonly hasContentChange: boolean;
  readonly changedBlockIds: readonly string[];
  readonly addedLines: readonly string[];
  readonly addedExactMentions: readonly string[];
  readonly addedBroadcastMention: boolean;
  readonly addedSummons: readonly string[];
}

function exactOperationalMentions(body: string): string[] {
  const raw = [...body.matchAll(existingInstanceMentionScanner())].map((match) => {
    const token = match[1]!;
    const start = match.index! + match[0].length - token.length - 1;
    return { start, end: start + token.length + 1, text: `@${token}` };
  });
  return filterOperationalMentions(body, raw).map((item) => item.text);
}

/**
 * Pure diff analyzer for a Human Page commit: identifies changed sections,
 * concise newly added/edited lines, and newly introduced operational `@`
 * mentions (exact `@name:N`, `@all`, and new-instance summons like `@harness`,
 * `@auto`, or launch conditions).
 */
export function analyzePageEditForDelivery(
  previousBody: string,
  nextBody: string,
): PageEditDeliveryAnalysis {
  const prev = previousBody ?? "";
  const next = nextBody ?? "";
  if (prev === next) {
    return {
      hasContentChange: false,
      changedBlockIds: [],
      addedLines: [],
      addedExactMentions: [],
      addedBroadcastMention: false,
      addedSummons: [],
    };
  }

  const changedBlockIds = pageChangedBlocks(prev, next).filter(Boolean);

  const prevLineCounts = new Map<string, number>();
  for (const rawLine of prev.split(/\r?\n/u)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    prevLineCounts.set(trimmed, (prevLineCounts.get(trimmed) ?? 0) + 1);
  }
  const addedLines: string[] = [];
  let charBudget = 0;
  for (const rawLine of next.split(/\r?\n/u)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const prevCount = prevLineCounts.get(trimmed) ?? 0;
    if (prevCount > 0) {
      prevLineCounts.set(trimmed, prevCount - 1);
      continue;
    }
    if (addedLines.length >= MAX_DIFF_LINES || charBudget >= MAX_DIFF_CHARS) break;
    const clipped = trimmed.length > 220 ? `${trimmed.slice(0, 217)}…` : trimmed;
    addedLines.push(clipped);
    charBudget += clipped.length + 2;
  }

  const prevExactCounts = new Map<string, number>();
  for (const token of exactOperationalMentions(prev)) {
    const key = token.toLowerCase();
    prevExactCounts.set(key, (prevExactCounts.get(key) ?? 0) + 1);
  }
  const addedExactMentions: string[] = [];
  for (const token of exactOperationalMentions(next)) {
    const key = token.toLowerCase();
    const prevCount = prevExactCounts.get(key) ?? 0;
    if (prevCount > 0) {
      prevExactCounts.set(key, prevCount - 1);
    } else {
      addedExactMentions.push(token);
    }
  }

  const addedBroadcastMention = hasBroadcastMention(next) && !hasBroadcastMention(prev);
  const addedSummons = addedSummonTexts(prev, next);

  return {
    hasContentChange: prev.trim() !== next.trim(),
    changedBlockIds,
    addedLines,
    addedExactMentions,
    addedBroadcastMention,
    addedSummons,
  };
}

/**
 * Resolves the deduplicated target conversation list for a Page edit, placing
 * explicit `sourceConversationIds` (e.g. the host Flow where an embedded Memory
 * slice was edited) first before active `page_links`.
 */
export function resolvePageEditTargetConversations(
  sourceConversationIds: readonly string[] | undefined,
  linkedConversationIds: readonly string[],
): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  const combined = sourceConversationIds
    ? [...sourceConversationIds, ...linkedConversationIds]
    : linkedConversationIds;
  for (const raw of combined) {
    const id = typeof raw === "string" ? raw.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ordered.push(id);
    if (ordered.length >= MAX_LINKED_CONVERSATIONS) break;
  }
  return ordered;
}

/**
 * Decides which resting (sleeping/interrupted) Agent Instances in a target Flow
 * should wake when a Human edits a Memory page or an embedded Memory block inside
 * that Flow, sharing the exact Channel edit resting-wake policy.
 */
export function selectPageEditRestingWakePlan(
  analysis: PageEditDeliveryAnalysis,
  instanceRecords: readonly EditNotifyInstanceCandidate[],
): EditRestingWakePlan {
  const exactMentionText = analysis.addedExactMentions.join(" ");
  return selectRestingWakePlanFromScope(instanceRecords, {
    hasBroadcast: analysis.addedBroadcastMention,
    hasExact: analysis.addedExactMentions.length > 0,
    hasNewInstanceSummon: analysis.addedSummons.length > 0,
    matchesRecord: (record) =>
      Boolean(exactMentionText) &&
      addressesInstance(exactMentionText, {
        names: [record.agentName, record.registrationPresentation?.displayName],
        ordinal: record.channelInstanceId,
      }),
  });
}

/**
 * Pure wake-scope policy for a Page edit delivered to a candidate conversation:
 * - Agent-authored Page edits deliver passive `channel_message_updated` context to live peers
 *   and NEVER auto-wake peers without an explicit `@mention`/`@all` (preventing cross-Flow
 *   agent-to-agent edit storms).
 * - When a Human edits an embedded Memory block inside specific Flow(s) (`hasExplicitSourceFlows`),
 *   unmentioned edits actively wake ONLY those source Flow(s) (live or resting), while other
 *   currently-live linked Flows receive passive non-waking `channel_message_updated` awareness
 *   (and resting historical Flows stay asleep unless explicitly `@mentioned`/`@all`).
 * - Standalone Page edits (`!hasExplicitSourceFlows`) wake live linked Agents as before, while
 *   resting/sleeping historical Agents only wake on explicit `@mention`/`@all`.
 */
export function pageEditConversationWakePolicy(input: {
  readonly actorKind: "user" | "agent";
  readonly hasExplicitSourceFlows: boolean;
  readonly isSourceFlow: boolean;
  readonly hasExplicitMentionOrBroadcast: boolean;
  readonly hasAddedSummons: boolean;
}): {
  readonly wakeLiveUnmentioned: boolean;
  readonly allowRestingWake: boolean;
  readonly deliverPassiveUpdateToLive: boolean;
} {
  const unmentionedPlan = planDocumentWork({
    surface: "page_edit",
    actorKind: input.actorKind,
    hasBroadcast: false,
    hasExactTarget: false,
    hasNewSummon: input.hasAddedSummons,
    hasExplicitSourceFlows: input.hasExplicitSourceFlows,
    isSourceFlow: input.isSourceFlow,
  });
  const effectivePlan = planDocumentWork({
    surface: "page_edit",
    actorKind: input.actorKind,
    hasBroadcast: input.hasExplicitMentionOrBroadcast,
    hasExactTarget: false,
    hasNewSummon: input.hasAddedSummons,
    hasExplicitSourceFlows: input.hasExplicitSourceFlows,
    isSourceFlow: input.isSourceFlow,
  });
  return {
    wakeLiveUnmentioned: unmentionedPlan.liveAudience === "all_eligible",
    allowRestingWake:
      effectivePlan.restingAudience !== "none" ||
      (input.actorKind === "user" && input.hasExplicitSourceFlows && input.isSourceFlow),
    deliverPassiveUpdateToLive: effectivePlan.deliverPassiveLive,
  };
}

export function formatPageEditUpdateBody(input: {
  pageId: string;
  pageTitle: string;
  revision: number;
  editorLabel: string;
  analysis: PageEditDeliveryAnalysis;
}): string {
  const firstBlockId = input.analysis.changedBlockIds[0] ?? null;
  const ref = pageReferenceToken(input.pageId, firstBlockId);
  const sections = input.analysis.changedBlockIds.length > 0
    ? ` (sections: ${input.analysis.changedBlockIds.slice(0, 4).map((id) => `#${id}`).join(", ")})`
    : "";
  const header = `[Page "${input.pageTitle || "Untitled"}" (${ref}) updated to r${input.revision} by ${input.editorLabel}${sections}]`;
  if (input.analysis.addedLines.length === 0) return header;
  const excerpt = input.analysis.addedLines.map((line) => `> ${line}`).join("\n");
  return `${header}\n${excerpt}`;
}

function pageRepository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, {
      applicationName: "xmatrix-page-change-delivery",
      connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
      statementTimeoutMs: 5_000,
      transactionTimeoutMs: 10_000,
      lockTimeoutMs: 2_000,
    }),
    pageRepositoryOptions(env),
  );
}

/**
 * Delivers a Human's committed Page changes and newly added `@` mentions to
 * live Agents in linked conversations — and launches newly summoned Agents
 * (`@harness`, `@auto`, launch conditions) that were typed directly into the
 * Page without clicking a dropdown menu.
 *
 * - Ordinary page edits deliver zero-spam `channel_message_updated` frames
 *   ONLY to Agent cells (`recipientUserIds: []`), so human timelines stay clean.
 * - Newly added `@name:N` or `@all` mentions wake the matching live Instance(s)
 *   in linked conversations immediately.
 * - Newly added new-instance summons (`@antigravity`, `@claude machine:...`,
 *   `@auto`) launch in an active linked/co-writing conversation (or create one
 *   if none exists), deduplicated against recent frontend summons.
 */
export async function deliverPageEditToLinkedAgents(
  env: Env,
  input: {
    spaceId: string;
    pageId: string;
    pageTitle: string;
    restricted?: boolean;
    revision: number;
    previousBody: string;
    nextBody: string;
    principal:
      | { kind: "user"; id: string; label: string }
      | {
          kind: "agent";
          id: string;
          label: string;
          runProof?: { runId: string; instanceId: string; executionKey: string };
          ownerUserId?: string;
          conversationId?: string;
        };
    connectedCoWriterConversationIds?: readonly string[];
    /**
     * Explicit source Flow(s) where the edit originated (for example editing an
     * embedded Memory slice inside a Flow). Delivered ahead of `page_links` and
     * checked fail-closed against conversation reader membership.
     */
    sourceConversationIds?: readonly string[];
    /** True when the commit originated from a live Yjs WebSocket turn (where co-writers already woke). */
    fromLiveSocket?: boolean;
    updatedAt: string;
  },
): Promise<{
  notifiedConversations: number;
  wokenInstanceIds: string[];
  dispatchedSummons: string[];
}> {
  const analysis = analyzePageEditForDelivery(input.previousBody, input.nextBody);
  const hasChange =
    analysis.hasContentChange ||
    analysis.changedBlockIds.length > 0 ||
    analysis.addedLines.length > 0 ||
    analysis.addedExactMentions.length > 0 ||
    analysis.addedBroadcastMention ||
    analysis.addedSummons.length > 0;
  if (!hasChange) {
    return { notifiedConversations: 0, wokenInstanceIds: [], dispatchedSummons: [] };
  }

  const repo = pageRepository(env);
  const editorInstanceId = input.principal.kind === "agent"
    ? input.principal.runProof?.instanceId?.trim() || undefined
    : undefined;
  const actorPrincipal: PagePrincipal = input.principal.kind === "agent" && input.principal.runProof
    ? {
        kind: "agent",
        id: input.principal.id,
        label: input.principal.label,
        runProof: input.principal.runProof,
      }
    : {
        kind: "user",
        id: input.principal.kind === "agent" && input.principal.ownerUserId
          ? input.principal.ownerUserId
          : input.principal.id,
        label: input.principal.label,
      };
  const normalizedSourceIds = [
    ...new Set((input.sourceConversationIds ?? []).map((id) => (typeof id === "string" ? id.trim() : "")).filter(Boolean)),
  ];
  const sourceSet = new Set(normalizedSourceIds);
  const hasExplicitSourceFlows = normalizedSourceIds.length > 0;

  let linkedConversationIds: string[] = [];
  try {
    const listed = await repo.links({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      pageId: input.pageId,
      principal: actorPrincipal,
    });
    linkedConversationIds = listed.links
      .filter((link) => link.resolvedAt === null)
      .map((link) => link.conversationId);
  } catch {
    linkedConversationIds = [];
  }

  const linkedSet = new Set(linkedConversationIds);
  let activeConversationIds = resolvePageEditTargetConversations(
    normalizedSourceIds,
    linkedConversationIds,
  );
  // Audience containment: edits to an effectively restricted Page must never deliver
  // excerpts or summon text into an `open` Flow.
  if (input.restricted && activeConversationIds.length > 0) {
    const channelActorPrincipal = actorPrincipal.kind === "user"
      ? { kind: "user" as const, id: actorPrincipal.id }
      : { kind: "user" as const, id: (input.principal.kind === "agent" ? input.principal.ownerUserId : undefined) ?? input.principal.id };
    const checked = await Promise.all(activeConversationIds.map(async (conversationId) => {
      const resp = await getChannel(env, {
        channelId: conversationId,
        spaceId: input.spaceId,
        principal: channelActorPrincipal,
        includeQuota: false,
      }).catch(() => null);
      const mode = (resp?.channel as { mode?: unknown } | undefined)?.mode;
      return mode === "closed" ? conversationId : null;
    }));
    activeConversationIds = checked.filter((id): id is string => id !== null);
  }
  if (activeConversationIds.length === 0 && !(input.principal.kind === "user" && analysis.addedSummons.length > 0)) {
    return { notifiedConversations: 0, wokenInstanceIds: [], dispatchedSummons: [] };
  }

  const connectedCoWriters = new Set(input.connectedCoWriterConversationIds ?? []);
  const exactMentionText = analysis.addedExactMentions.join(" ");
  const updateBody = formatPageEditUpdateBody({
    pageId: input.pageId,
    pageTitle: input.pageTitle,
    revision: input.revision,
    editorLabel: input.principal.label,
    analysis,
  });

  const wokenInstanceIds = new Set<string>();
  let notifiedConversations = 0;

  const conversationAudience = await withPostgresMessageRequestScope(env, async (scope) => {
    const entries = await Promise.all(activeConversationIds.map(async (conversationId) => {
      const [presence, audience] = await Promise.all([
        postgresMessageLiveAgentPresence(env, conversationId, scope).catch(() => undefined),
        postgresMessageLiveAudience(env, conversationId, scope).catch(() => undefined),
      ]);
      return [conversationId, { presence, audience }] as const;
    }));
    return new Map(entries);
  }).catch(() => new Map<string, {
    presence: Awaited<ReturnType<typeof postgresMessageLiveAgentPresence>> | undefined;
    audience: Awaited<ReturnType<typeof postgresMessageLiveAudience>> | undefined;
  }>());

  await Promise.all(activeConversationIds.map(async (conversationId) => {
    const loaded = conversationAudience.get(conversationId);
    const presence = loaded?.presence;
    const audience = loaded?.audience;
    if (!presence) return;

      // Fail-closed: if this conversation came from `sourceConversationIds` rather than
      // an already-authorized `page_links` entry, verify the actor can read the conversation.
      if (!linkedSet.has(conversationId)) {
        const authorized = input.principal.kind === "user"
          ? presence.recipientUserIds.includes(input.principal.id)
          : input.principal.conversationId === conversationId
            || Boolean(input.principal.ownerUserId && presence.recipientUserIds.includes(input.principal.ownerUserId));
        if (!authorized) return;
      }

      const wakePolicy = pageEditConversationWakePolicy({
        actorKind: input.principal.kind,
        hasExplicitSourceFlows,
        isSourceFlow: sourceSet.has(conversationId),
        hasExplicitMentionOrBroadcast:
          analysis.addedBroadcastMention || analysis.addedExactMentions.length > 0,
        hasAddedSummons: analysis.addedSummons.length > 0,
      });
      const liveInstances = presence.instanceRecords.filter(
        (record) =>
          record.status !== "offline" &&
          !(typeof record.offlineReason === "string" && record.offlineReason.trim()) &&
          (!editorInstanceId || record.id !== editorInstanceId),
      );

      let convNotified = false;
      const dispatchConversation = createDocumentWorkDispatcher<
        DocumentWorkEvent & { readonly surface: "page_edit" }
      >({
        deliverLive: async (_event, plan) => {
          if (liveInstances.length === 0 || !audience || audience.instanceOwnerUserIds.length === 0) {
            return [];
          }
          const wakeAll = plan.liveAudience === "all_eligible";
          const wakeIds = plan.liveAudience === "targeted_only"
            ? liveInstances
                .filter((record) =>
                  Boolean(exactMentionText) &&
                  addressesInstance(exactMentionText, {
                    names: [record.agentName, record.registrationPresentation?.displayName],
                    ordinal: record.channelInstanceId,
                  }),
                )
                .map((record) => record.id)
            : [];

          // Live WebSocket co-writers already receive real-time PageCoWriter turns when edits
          // arrive over the page socket; HTTP/Flow embedded edits still wake the Flow's live Agent.
          const skipForLiveCoWriter =
            input.fromLiveSocket === true &&
            connectedCoWriters.has(conversationId) &&
            !analysis.addedBroadcastMention &&
            wakeIds.length === 0;

          if (skipForLiveCoWriter || (!wakeAll && wakeIds.length === 0 && !wakePolicy.deliverPassiveUpdateToLive)) {
            return [];
          }
          const delivery = await deliverChannelMessage(
            env,
            {
              messageId: `page-update:${input.pageId}`,
              channelId: conversationId,
              sequence: Math.max(1, input.revision),
              entityVersion: Math.max(2, input.revision),
              body: updateBody,
              from: input.principal.kind === "agent"
                ? {
                    kind: "agent",
                    agentId: input.principal.id,
                    identityId: input.principal.id,
                    ...(editorInstanceId ? { instanceId: editorInstanceId } : {}),
                    label: input.principal.label,
                  }
                : {
                    kind: "user",
                    userId: input.principal.id,
                    label: input.principal.label,
                  },
              sentAt: input.updatedAt,
              editedAt: input.updatedAt,
              deliveryKind: "update",
              ...(wakeAll ? { wakeAllLiveAgents: true } : {}),
              ...(!wakeAll && wakeIds.length > 0 ? { wakeSubscriberInstanceIds: wakeIds } : {}),
            },
            {
              recipientUserIds: [],
              recipientNotifications: [],
              instanceOwnerUserIds: audience.instanceOwnerUserIds,
            },
          ).catch(() => undefined);

          if (!delivery) return [];
          convNotified = true;
          return delivery.wokenInstanceIds;
        },
        wakeResting: async (_event, _plan, liveDeliveredIds) => {
          if (!wakePolicy.allowRestingWake) return [];
          const restingPlan = selectPageEditRestingWakePlan(analysis, presence.instanceRecords);
          if (restingPlan.mode === "none") return [];
          const restingWokenIds = await wakeRestingAgentsForBlockChange(env, {
            channelId: conversationId,
            messageId: `page-update:${input.pageId}`,
            entityVersion: Math.max(2, input.revision),
            body: updateBody,
            plan: restingPlan,
            wokenLiveInstanceIds: liveDeliveredIds,
          });
          if (restingWokenIds.length > 0) convNotified = true;
          return restingWokenIds;
        },
      });

      const dispatched = await dispatchConversation({
        surface: "page_edit",
        actorKind: input.principal.kind,
        hasBroadcast: analysis.addedBroadcastMention,
        hasExactTarget: analysis.addedExactMentions.length > 0,
        hasNewSummon: analysis.addedSummons.length > 0,
        hasExplicitSourceFlows,
        isSourceFlow: sourceSet.has(conversationId),
      });
      for (const id of dispatched.liveDeliveredIds) wokenInstanceIds.add(id);
      for (const id of dispatched.restingWokenIds) wokenInstanceIds.add(id);

      if (convNotified) {
        notifiedConversations += 1;
      }
    })).catch(() => undefined);

  const dispatchedSummons: string[] = [];
  if (input.principal.kind === "user" && analysis.addedSummons.length > 0) {
    const nowMs = Date.now();
    const recentBodies: string[] = [];
    for (const conversationId of activeConversationIds.slice(0, 4)) {
      const history = await postgresMessageHistory(env, {
        channelId: conversationId,
        limit: 5,
        principal: { kind: "user", id: input.principal.id },
      }).catch(() => undefined);
      const messages = Array.isArray(history?.messages) ? history.messages : [];
      for (const raw of messages) {
        if (!raw || typeof raw !== "object") continue;
        const msg = raw as { body?: unknown; sentAt?: unknown };
        if (typeof msg.body !== "string" || typeof msg.sentAt !== "string") continue;
        const ageMs = nowMs - Date.parse(msg.sentAt);
        if (Number.isFinite(ageMs) && ageMs >= -5_000 && ageMs <= RECENT_SUMMON_DEDUP_MS && msg.body.includes(`page:${input.pageId}`)) {
          recentBodies.push(msg.body.toLowerCase());
        }
      }
    }

    const pendingSummons = analysis.addedSummons.filter((summon) => {
      const lowered = summon.toLowerCase();
      const head = lowered.split(/\s+/u)[0] ?? lowered;
      return !recentBodies.some((body) => body.includes(lowered) || (head.startsWith("@") && body.includes(head)));
    });

    if (pendingSummons.length > 0) {
      let targetConversationId = activeConversationIds[0] ?? null;
      const firstBlockId = analysis.changedBlockIds[0] ?? null;
      if (!targetConversationId) {
        const createdChannelId = crypto.randomUUID();
        try {
          await createChannel(env, {
            commandId: `page-summon-channel:${input.pageId}:r${input.revision}`.slice(0, 200),
            channelId: createdChannelId,
            spaceId: input.spaceId,
            name: `Co-writing ${input.pageTitle || "Untitled"}`.slice(0, 120),
            mode: input.restricted ? "closed" : "open",
            principal: { kind: "user", id: input.principal.id },
            metadata: { fromPageId: input.pageId },
          });
          await repo.link({
            requestId: crypto.randomUUID(),
            spaceId: input.spaceId,
            pageId: input.pageId,
            conversationId: createdChannelId,
            ...(firstBlockId ? { blockId: firstBlockId } : {}),
            source: "manual",
            principal: actorPrincipal,
          });
          await repo.startCoWriting({
            requestId: crypto.randomUUID(),
            spaceId: input.spaceId,
            pageId: input.pageId,
            conversationId: createdChannelId,
            principal: actorPrincipal,
          });
          await tellPageCoWriter(env, {
            spaceId: input.spaceId,
            pageId: input.pageId,
            conversationId: createdChannelId,
            userId: input.principal.id,
            active: true,
          });
          targetConversationId = createdChannelId;
        } catch (error) {
          console.warn("Page summon conversation creation failed", {
            pageId: input.pageId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      if (targetConversationId) {
        const ref = pageReferenceToken(input.pageId, firstBlockId);
        const excerpt = analysis.addedLines.length > 0
          ? `\n\n${analysis.addedLines.map((line) => `> ${line}`).join("\n")}`
          : "";
        const summonBody = `${pendingSummons.join(" ")} ${ref}${excerpt}`;
        const messageId = `page-summon:${input.pageId}:r${input.revision}`;
        try {
          const response = await dispatchProductMessageAppend(env, targetConversationId, {
            commandId: `page-summon:${input.pageId}:r${input.revision}`.slice(0, 200),
            messageId,
            channelId: targetConversationId,
            body: summonBody,
            principal: { kind: "user", id: input.principal.id },
            launch: true,
          });
          if (response.ok) {
            await dispatchRegistrationLaunchesAfterMessage({
              env,
              channelId: targetConversationId,
              messageId,
              body: summonBody,
              actorUserId: input.principal.id,
            });
            dispatchedSummons.push(...pendingSummons);
          }
        } catch (error) {
          console.warn("Page summon delivery failed", {
            pageId: input.pageId,
            conversationId: targetConversationId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
  }

  return {
    notifiedConversations,
    wokenInstanceIds: [...wokenInstanceIds],
    dispatchedSummons,
  };
}
