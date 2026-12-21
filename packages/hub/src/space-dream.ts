import {
  dueSpaceDreamCandidates,
  PageControlError,
  PostgresPageRepository,
  readDeletedConversations,
  RegistrationAccessError,
  renamedPageBody,
  SPACE_DREAM_OPEN_SCOPE,
  SpaceControlError,
  XMATRIX_SYSTEM_AUTHOR_ID,
  type PagePrincipal,
  type SpaceDreamSnapshotPage,
} from "@xmatrix/db";
import {
  sliceCodeUnitsSafe,
  SPACE_DREAM_CHANNEL_CREATED_BY,
  SPACE_DREAM_CHANNEL_TITLE,
  utf8ByteLength,
  type ChannelMemberPresence,
  type SpaceDreamFlowLink,
  type SpaceDreamProposal,
  type SpaceDreamProposalResolution,
  type SpaceDreamRead,
  type SpaceDreamRecord,
  type SpaceDreamReport,
  type TextTaskResult,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import { deliverTargetedAgentWorkMessage } from "./channel-messages";
import { withTargetedDeliveryFallback } from "./document-work-dispatch";
import { recordCommandResult } from "./command-result";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { pageDatabaseOptions, sessionCall, sessionPrincipal } from "./page-session-client";
import { runningPageNornPrograms } from "./norn-page-programs";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase, createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import { XMATRIX_MESSAGE_SENDER_SNAPSHOT } from "./postgres-message-authority";
import { dispatchProductMessageAppend } from "./product-message-append";
import { findReusableChannelInstance, precheckRegistrationInput, wakeRestingInstances } from "./registration-launch-dispatch";
import { runPrincipalOf } from "./run-principal";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import {
  analyzeSpaceDreamEntropy,
  buildSpaceDreamFlowPrompt,
  canManageSpaceDreamRules,
  countActiveDreamAgents,
  evaluateSpaceDreamProposalGuard,
  evaluateSpaceDreamSchedule,
  formatDreamRunMessage,
  isExpectedDreamRegistrationRefusal,
  isTrulyEmptyPageBody,
  mapDreamRegistrationError,
  mergeDeterministicDreamProposals,
  parseSpaceDreamAnswer,
  resolveSpaceDreamRulesPage,
  SPACE_DREAM_BASELINE_PROMPT,
  SPACE_DREAM_MIN_INTERVAL_MS,
  SPACE_DREAM_RETRY_BACKOFF_MS,
  SPACE_DREAM_STALE_RUNNING_MS,
  spaceDreamChannelId,
  spaceDreamRequest,
  spaceDreamTreeHash,
  withSpaceDreamRulesPageId,
  type SpaceDreamEntropyAnalysis,
} from "./space-dream-policy";
import { spaceLanguage } from "./space-language";
import { getChannel, getSpace, updateSpace } from "./spaces";
import { launchConversationAgent, openConversation } from "./system-conversation";
import { textTaskMachines } from "./text-task-machines";
import type { Env } from "./types";

const DREAM_INPUT_MAX_BYTES = 180 * 1024;
const DUE_DREAM_SPACES_PER_PASS = 5;
const DREAM_CHANNEL_MAX_EPOCHS = 10;
const DREAM_LAUNCH_GRACE_MS = 15_000;

function dreamPages(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, pageDatabaseOptions),
    pageRepositoryOptions(env),
  );
}

/** Picks the first deterministic channel candidate that has not been deleted in this Space. */
export async function resolveFirstUndeletedChannelId(
  env: Env,
  spaceId: string,
  candidates: readonly string[],
): Promise<string> {
  const db = createPostgresAuthorityDatabase(env, pageDatabaseOptions);
  const deleted = await readDeletedConversations(db, {
    requestId: crypto.randomUUID(),
    spaceId,
    channelIds: [...candidates],
  }).catch(() => new Set<string>());
  return candidates.find((id) => !deleted.has(id)) ?? candidates[candidates.length - 1]!;
}

/** Resolves the Space's active reusable Memory Dream Flow ID, advancing past any deleted channel. */
async function resolveActiveSpaceDreamChannelId(env: Env, spaceId: string): Promise<string> {
  const candidates = await Promise.all(
    Array.from({ length: DREAM_CHANNEL_MAX_EPOCHS }, (_, epoch) => spaceDreamChannelId(spaceId, epoch)),
  );
  return resolveFirstUndeletedChannelId(env, spaceId, candidates);
}

async function readDreamChannelState(
  env: Env,
  spaceId: string,
  channelId: string,
  userId: string,
): Promise<{ readonly exists: boolean; readonly activeAgentCount: number }> {
  try {
    const found = await getChannel(env, {
      channelId,
      spaceId,
      principal: { kind: "user", id: userId },
      includeQuota: false,
    });
    const channel = found.channel as { memberPresence?: Record<string, ChannelMemberPresence> } | undefined;
    return {
      exists: true,
      activeAgentCount: countActiveDreamAgents(channel?.memberPresence),
    };
  } catch {
    return { exists: false, activeAgentCount: 0 };
  }
}

function buildDreamPathMap(pages: readonly SpaceDreamSnapshotPage[]): Map<string, string> {
  const byId = new Map(pages.map((p) => [p.pageId, p]));
  const paths = new Map<string, string>();
  for (const page of pages) {
    const chain: string[] = [];
    const seen = new Set<string>();
    let cur: SpaceDreamSnapshotPage | undefined = page;
    while (cur && !seen.has(cur.pageId) && chain.length < 8) {
      seen.add(cur.pageId);
      chain.unshift(cur.title || "Untitled");
      cur = cur.parentPageId ? byId.get(cur.parentPageId) : undefined;
    }
    paths.set(page.pageId, chain.join(" › "));
  }
  return paths;
}

export function buildSpaceDreamInput(
  pages: readonly SpaceDreamSnapshotPage[],
  entropy: SpaceDreamEntropyAnalysis,
  nowIso: string,
): string {
  const paths = buildDreamPathMap(pages);
  const byId = new Map(pages.map((p) => [p.pageId, p]));
  const labelOf = (id: string) => {
    const p = byId.get(id);
    return p ? `${id} (${paths.get(id) ?? p.title})` : id;
  };

  const signals: string[] = [];
  if (entropy.emptyOrphanPageIds.length > 0) {
    signals.push(`- Empty leaf pages (eligible for delete_empty): ${entropy.emptyOrphanPageIds.map(labelOf).join("; ")}`);
  }
  if (entropy.untitledPageIds.length > 0) {
    signals.push(`- Untitled or image-titled pages: ${entropy.untitledPageIds.map(labelOf).join("; ")}`);
  }
  if (entropy.bloatedPageIds.length > 0) {
    signals.push(`- Bloated pages (>=25K chars): ${entropy.bloatedPageIds.map((id) => `${labelOf(id)} [${byId.get(id)?.charLength ?? 0} chars]`).join("; ")}`);
  }
  if (entropy.duplicateClusters.length > 0) {
    signals.push(`- Duplicate title clusters: ${entropy.duplicateClusters.map((g) => `[${g.map(labelOf).join(" | ")}]`).join("; ")}`);
  }
  if (entropy.stalePageIds.length > 0) {
    signals.push(`- Stale (>14d) pages with pending markers: ${entropy.stalePageIds.map(labelOf).join("; ")}`);
  }
  if (entropy.spentOneShotByPage.size > 0) {
    const spent = [...entropy.spentOneShotByPage.entries()]
      .map(([id, names]) => `${labelOf(id)} [${names.join(", ")}]`)
      .join("; ");
    signals.push(`- Spent one-shot Norn fences (completed/failed, still on page; safe to strip after live verify): ${spent}`);
  }

  const header = [
    `<dream-context now="${nowIso}" pageCount="${entropy.metrics.pageCount}" totalChars="${entropy.metrics.totalChars}" />`,
    "",
    "<entropy-signals>",
    ...(signals.length > 0 ? signals : ["- None detected deterministically."]),
    "</entropy-signals>",
    "",
    "<memory-tree>",
  ].join("\n");

  const lines: string[] = [];
  let usedBytes = utf8ByteLength(header) + 32;
  for (const page of pages) {
    const updatedDay = page.updatedAt.slice(0, 10);
    const flags: string[] = [];
    if (page.governance) flags.push("governance");
    if (page.agentSuggestOnly) flags.push("suggest-only");
    if (page.hasChildren) flags.push("has-children");
    const flagText = flags.length > 0 ? ` [${flags.join(",")}]` : "";
    const detail = page.summary
      ? page.summary
      : page.bodyPreview.replace(/\s+/gu, " ").trim().slice(0, 220) || "(empty)";
    const entry = `- ${page.pageId} | parent:${page.parentPageId ?? "root"} | ${paths.get(page.pageId) ?? page.title} | r${page.headRevision} | ${page.charLength} chars | ${updatedDay}${flagText}\n  ${detail}`;
    const size = utf8ByteLength(entry) + 1;
    if (usedBytes + size > DREAM_INPUT_MAX_BYTES) break;
    lines.push(entry);
    usedBytes += size;
  }

  return `${header}\n${lines.join("\n")}\n</memory-tree>`;
}

function filterDreamForReader(dream: SpaceDreamRecord, readablePageIds: ReadonlySet<string>): SpaceDreamRecord {
  if (!dream.report) return dream;
  const findings = dream.report.findings
    .map((finding) => ({ ...finding, pages: finding.pages.filter((id) => readablePageIds.has(id)) }))
    .filter((finding) => finding.pages.length > 0);
  const proposals = dream.report.proposals
    .filter((proposal) => readablePageIds.has(proposal.targetPageId))
    .map((proposal) => ({
      ...proposal,
      sourcePageIds: proposal.sourcePageIds.filter((id) => readablePageIds.has(id)),
      ...(proposal.suggestedParentPageId && !readablePageIds.has(proposal.suggestedParentPageId)
        ? { suggestedParentPageId: undefined }
        : {}),
    }));
  return {
    ...dream,
    report: {
      lead: dream.report.lead,
      findings,
      proposals,
    },
  };
}

async function loadDreamContext(repo: PostgresPageRepository, spaceId: string, userId: string, nowMs: number) {
  const principal: PagePrincipal = { kind: "user", id: userId };
  const [{ pages }, stored] = await Promise.all([
    repo.dreamSnapshot({ requestId: crypto.randomUUID(), spaceId, principal }),
    repo.latestDream({
      requestId: crypto.randomUUID(),
      spaceId,
      scope: SPACE_DREAM_OPEN_SCOPE,
      retryWindowMs: SPACE_DREAM_RETRY_BACKOFF_MS,
    }),
  ]);
  const readableIds = new Set(pages.map((p) => p.pageId));
  const currentHash = await spaceDreamTreeHash(pages);
  const entropy = analyzeSpaceDreamEntropy(pages, nowMs);
  return { pages, stored, readableIds, currentHash, entropy };
}

interface DreamSpaceSnapshot {
  readonly ownerId?: unknown;
  readonly metadata?: unknown;
  readonly members?: ReadonlyArray<{ readonly userId?: unknown; readonly role?: unknown }>;
}

async function loadDreamFlowContext(
  env: Env,
  repo: PostgresPageRepository,
  spaceId: string,
  userId: string,
  nowMs: number,
) {
  const channelId = await resolveActiveSpaceDreamChannelId(env, spaceId);
  const [context, channelState, space] = await Promise.all([
    loadDreamContext(repo, spaceId, userId, nowMs),
    readDreamChannelState(env, spaceId, channelId, userId),
    getSpace(env, {
      spaceId,
      principal: { kind: "user", id: userId },
    }).catch(() => undefined) as Promise<DreamSpaceSnapshot | undefined>,
  ]);
  const rulesPage = resolveSpaceDreamRulesPage(space?.metadata, context.pages);
  const canManageRules = canManageSpaceDreamRules(space, userId);
  return { ...context, channelId, channelState, space, rulesPage, canManageRules };
}

/** Reads the Space's current Memory Dream status and Flow linkage, scoped to open readable pages. */
export async function readSpaceDream(
  env: Env,
  input: { readonly spaceId: string; readonly userId: string },
): Promise<SpaceDreamRead> {
  const repo = dreamPages(env);
  const nowMs = Date.now();
  const { stored, readableIds, currentHash, entropy, channelId, channelState, rulesPage, canManageRules } =
    await loadDreamFlowContext(env, repo, input.spaceId, input.userId, nowMs);
  const flowLink: SpaceDreamFlowLink = {
    channelId,
    channelExists: channelState.exists,
    activeAgentCount: channelState.activeAgentCount,
    baselinePrompt: SPACE_DREAM_BASELINE_PROMPT,
    rulesPageId: rulesPage?.pageId ?? null,
    rulesPageTitle: rulesPage?.title ?? null,
    canManageRules,
  };

  if (!stored.latest) {
    return { state: "none", metrics: entropy.metrics, ...flowLink };
  }
  const latest = filterDreamForReader(stored.latest, readableIds);
  const earlier = stored.earlierDone ? filterDreamForReader(stored.earlierDone, readableIds) : null;

  if (channelState.activeAgentCount > 0) {
    return {
      state: "running",
      dream: latest,
      earlier: latest.state === "done" ? latest : earlier,
      ...flowLink,
    };
  }

  if (latest.state === "running") {
    const stale = Date.parse(latest.startedAt) + SPACE_DREAM_STALE_RUNNING_MS < nowMs;
    if (!stale) {
      return { state: "running", dream: latest, earlier, ...flowLink };
    }
    if (earlier) {
      return { state: "done", dream: earlier, behind: earlier.treeHash !== currentHash, ...flowLink };
    }
    return { state: "none", metrics: entropy.metrics, ...flowLink };
  }
  if (latest.state === "done") {
    return { state: "done", dream: latest, behind: latest.treeHash !== currentHash, ...flowLink };
  }
  return { state: "failed", dream: latest, earlier, ...flowLink };
}

/**
 * Triggers a Space-wide Memory Dream consolidation pass inside the Space's
 * reusable `Memory Dream` Flow, gated by the Z3-proved `memory_dream_schedule_decision`.
 */
export async function triggerSpaceDream(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly userId: string;
    readonly triggerKind: "scheduled" | "manual";
    readonly nowMs?: number;
  },
): Promise<{ readonly started: boolean; readonly read: SpaceDreamRead }> {
  const repo = dreamPages(env);
  const nowMs = input.nowMs ?? Date.now();
  const { pages, stored, readableIds, currentHash, entropy, channelId, channelState, space, rulesPage, canManageRules } =
    await loadDreamFlowContext(env, repo, input.spaceId, input.userId, nowMs);

  const lastCompleted = stored.latest?.state === "done" ? stored.latest : stored.earlierDone;
  const recentlyLaunched = Boolean(
    lastCompleted && nowMs - Date.parse(lastCompleted.startedAt) < DREAM_LAUNCH_GRACE_MS,
  );
  const hasInFlight = Boolean(
    channelState.activeAgentCount > 0
    || recentlyLaunched
    || (
      stored.latest?.state === "running"
      && Date.parse(stored.latest.startedAt) + SPACE_DREAM_STALE_RUNNING_MS >= nowMs
    ),
  );
  const treeChanged = !lastCompleted || lastCompleted.treeHash !== currentHash;
  const elapsedSinceLastMs = lastCompleted
    ? Math.max(0, nowMs - Date.parse(lastCompleted.startedAt))
    : SPACE_DREAM_MIN_INTERVAL_MS;
  const retryBackoffElapsed = !stored.latest || stored.latest.state !== "failed"
    || nowMs - Date.parse(stored.latest.updatedAt) >= SPACE_DREAM_RETRY_BACKOFF_MS;

  const schedule = evaluateSpaceDreamSchedule({
    pageCount: pages.length,
    treeChanged,
    elapsedSinceLastMs,
    hasInFlight,
    manualTrigger: input.triggerKind === "manual",
    failedAttempts: stored.recentFailures,
    retryBackoffElapsed,
  });

  if (schedule !== "run_dream") {
    return {
      started: false,
      read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }),
    };
  }

  // Avoid creating an empty Dream Flow during background scheduled passes when no machine is online.
  if (input.triggerKind === "scheduled" && !channelState.exists) {
    let hasOnlineMachine = false;
    for await (const _candidate of textTaskMachines(env, input.spaceId, "space-dream")) {
      hasOnlineMachine = true;
      break;
    }
    if (!hasOnlineMachine) {
      return {
        started: false,
        read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }),
      };
    }
  }

  await openConversation(env, {
    spaceId: input.spaceId,
    channelId,
    name: SPACE_DREAM_CHANNEL_TITLE,
    mode: "open",
    metadata: { createdBy: SPACE_DREAM_CHANNEL_CREATED_BY, spaceDreamScope: SPACE_DREAM_OPEN_SCOPE },
    userId: input.userId,
  });

  const language = spaceLanguage(space?.metadata);
  const nowIso = new Date(nowMs).toISOString();
  const dreamId = crypto.randomUUID();
  const dreamMessageId = `space-dream:${dreamId}`;
  const commandId = `space-dream:${dreamId}`;
  const snapshotInput = buildSpaceDreamInput(pages, entropy, nowIso);
  const flowPrompt = buildSpaceDreamFlowPrompt({
    dreamMessageId,
    triggerKind: input.triggerKind,
    language,
    snapshotInput,
    rulesPage,
  });

  // Reuse an idle or resting Agent already in the Memory Dream Flow when available
  // (`@auto?` / `reuse:idle` semantics); only precheck a fresh launch when none exists.
  const reusable = await findReusableChannelInstance(env, {
    commandId: `space-dream-reuse:${dreamId}`.slice(0, 200),
    channelId,
    actorUserId: input.userId,
    policy: "idle",
  }).catch((error: unknown) => {
    captureServerErrorDiagnostic("space_dream.find_reusable_instance", error, {
      spaceId: input.spaceId,
      channelId,
      dreamId,
    });
    return undefined;
  });

  if (!reusable) {
    // Verify an authorized online Agent can accept this Dream before appending a trigger block.
    try {
      await precheckRegistrationInput(env, {
        commandId,
        actorUserId: input.userId,
        channelId,
        body: flowPrompt,
      });
    } catch (error) {
      if (error instanceof RegistrationAccessError) {
        if (input.triggerKind === "manual") {
          throw mapDreamRegistrationError(error);
        }
        if (isExpectedDreamRegistrationRefusal(error)) {
          return {
            started: false,
            read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }),
          };
        }
      }
      throw error;
    }
  }

  const started = await repo.startDream({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    dreamId,
    scope: SPACE_DREAM_OPEN_SCOPE,
    triggerKind: input.triggerKind,
    requestedByUserId: input.userId,
    treeHash: currentHash,
    pageCount: pages.length,
    metrics: entropy.metrics,
    staleAfterMs: SPACE_DREAM_STALE_RUNNING_MS,
  });

  if (!started.started || !started.dream) {
    const earlier = stored.earlierDone ? filterDreamForReader(stored.earlierDone, readableIds) : null;
    if (started.dream) {
      return {
        started: false,
        read: {
          state: "running",
          dream: filterDreamForReader(started.dream, readableIds),
          earlier,
          channelId,
          channelExists: true,
          activeAgentCount: channelState.activeAgentCount,
          baselinePrompt: SPACE_DREAM_BASELINE_PROMPT,
          rulesPageId: rulesPage?.pageId ?? null,
          rulesPageTitle: rulesPage?.title ?? null,
          canManageRules,
        },
      };
    }
    return {
      started: false,
      read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }),
    };
  }

  try {
    const launchFresh = async () => {
      // Route and launch the Agent before appending the visible run header so
      // failed launches (e.g. routing, quota, or offline machine errors) never
      // leave orphan empty Memory Dream headers in the Flow.
      await launchConversationAgent(env, input.userId, {
        channelId,
        commandId,
        body: flowPrompt,
        initialMessageId: dreamMessageId,
        presentationMessageId: dreamMessageId,
        runMetadata: {
          sourceMention: "@auto?",
          routedAs: "space_dream",
          dreamId,
          triggerKind: input.triggerKind,
          treeHash: currentHash,
        },
      });
    };
    const appendDreamHeader = async (): Promise<{ sequence: number; committedAt: string }> => {
      const appendResp = await dispatchProductMessageAppend(env, channelId, {
        commandId: `space-dream-msg:${dreamId}`.slice(0, 200),
        messageId: dreamMessageId,
        channelId,
        principal: { kind: "user", id: input.userId },
        xmatrixAuthor: true,
        body: formatDreamRunMessage({
          nowIso,
          triggerKind: input.triggerKind,
          metrics: entropy.metrics,
          language,
          rulesPage,
        }),
        // Mark as system_fact so appending the header never broadcasts work to
        // unrelated live peers in the Flow (prevents dual-agent races).
        residual: {
          appMetadata: {
            xmatrixProvenance: "system_fact",
          },
        },
      });
      if (!appendResp.ok) {
        throw new PageControlError("dream_flow_append_failed", appendResp.status, "Could not append Memory Dream run block.");
      }
      const committed = await appendResp.json().catch(() => ({})) as {
        sequence?: unknown;
        committedAt?: unknown;
        message?: { sequence?: unknown; sentAt?: unknown };
      };
      const seq = Number(committed.sequence ?? committed.message?.sequence ?? 1);
      const sentAt = typeof committed.committedAt === "string"
        ? committed.committedAt
        : typeof committed.message?.sentAt === "string"
          ? committed.message.sentAt
          : nowIso;
      return { sequence: Number.isSafeInteger(seq) && seq >= 1 ? seq : 1, committedAt: sentAt };
    };
    const recordDreamReuse = async (target: NonNullable<typeof reusable>) => {
      await recordCommandResult(env, {
        channelId,
        messageId: dreamMessageId,
        key: "reuse",
        entry: {
          reusedInstances: [{
            sourceMention: "@auto?",
            instanceId: target.instanceId,
            agentName: target.agentName,
            ...(target.harness ? { harness: target.harness } : {}),
            channelInstanceId: String(target.channelInstanceId),
            mode: target.mode,
          }],
        },
      }).catch(() => undefined);
    };

    if (reusable?.mode === "resting") {
      const wake = await wakeRestingInstances(env, {
        commandId: `space-dream-wake:${dreamId}`.slice(0, 200),
        channelId,
        sourceMessageId: dreamMessageId,
        targetInstanceId: reusable.instanceId,
        prompt: flowPrompt,
        actorUserId: input.userId,
      });
      if (wake.woken.length > 0) {
        await appendDreamHeader();
        await recordDreamReuse(reusable);
      } else {
        await launchFresh();
        await appendDreamHeader();
      }
    } else if (reusable?.mode === "live") {
      const deliverLiveDream = withTargetedDeliveryFallback<typeof reusable>({
        allowFreshFallback: true,
        deliverLive: async (target) => {
          const { sequence, committedAt } = await appendDreamHeader();
          const { delivered } = await deliverTargetedAgentWorkMessage(env, {
            channelId,
            messageId: dreamMessageId,
            sequence,
            body: flowPrompt,
            from: productMessageSenderPresentation(XMATRIX_MESSAGE_SENDER_SNAPSHOT, "system", XMATRIX_SYSTEM_AUTHOR_ID),
            sentAt: committedAt,
            instanceId: target.instanceId,
            ownerUserId: target.ownerUserId,
          });
          return delivered
            ? { status: "delivered_live", receiptVerified: true, instanceId: target.instanceId }
            : { status: "socket_absent", receiptVerified: true };
        },
        wakeResting: async () => [],
        onFreshFallback: async () => {
          await launchFresh();
        },
      });
      const outcome = await deliverLiveDream(reusable);
      if (outcome.status === "delivered_live") {
        await recordDreamReuse(reusable);
      }
    } else {
      await launchFresh();
      await appendDreamHeader();
    }
    await repo.recordDream({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      dreamId,
      report: { lead: null, findings: [], proposals: [] },
    });
  } catch (error) {
    await repo.recordDream({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      dreamId,
      report: null,
      errorText: error instanceof Error ? sliceCodeUnitsSafe(error.message, 400) : "dream_dispatch_failed",
    }).catch(() => undefined);
    if (error instanceof RegistrationAccessError) {
      if (input.triggerKind === "manual") {
        throw mapDreamRegistrationError(error);
      }
      if (isExpectedDreamRegistrationRefusal(error)) {
        return {
          started: false,
          read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }),
        };
      }
    }
    throw error;
  }

  const earlier = stored.earlierDone ? filterDreamForReader(stored.earlierDone, readableIds) : null;
  return {
    started: true,
    read: {
      state: "running",
      dream: filterDreamForReader(started.dream, readableIds),
      earlier,
      channelId,
      channelExists: true,
      activeAgentCount: Math.max(1, channelState.activeAgentCount),
      baselinePrompt: SPACE_DREAM_BASELINE_PROMPT,
      rulesPageId: rulesPage?.pageId ?? null,
      rulesPageTitle: rulesPage?.title ?? null,
      canManageRules,
    },
  };
}

/**
 * Sets or clears the Space's open Memory Page holding additive custom Memory Dream rules.
 * Enforces Space owner/admin authorization via `updateSpace` and rejects `restricted` pages
 * so open Memory Dream never crosses the privacy boundary.
 */
export async function setSpaceDreamRulesPage(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly userId: string;
    readonly pageId: string | null;
  },
): Promise<SpaceDreamRead> {
  const repo = dreamPages(env);
  const principal: PagePrincipal = { kind: "user", id: input.userId };
  const normalizedPageId = typeof input.pageId === "string" && input.pageId.trim()
    ? input.pageId.trim()
    : null;

  if (normalizedPageId) {
    const { page } = await repo.read({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      pageId: normalizedPageId,
      principal,
    });
    if (page.accessMode !== "open") {
      throw new PageControlError(
        "dream_rules_must_be_open",
        403,
        "Memory Dream custom rules must be an open Memory page.",
      );
    }
  }

  try {
    const space = await getSpace(env, {
      spaceId: input.spaceId,
      principal: { kind: "user", id: input.userId },
    }) as DreamSpaceSnapshot;
    const nextMetadata = withSpaceDreamRulesPageId(space.metadata, normalizedPageId);
    await updateSpace(env, {
      commandId: `space-dream-rules:${crypto.randomUUID()}`,
      actorUserId: input.userId,
      at: new Date().toISOString(),
      spaceId: input.spaceId,
      metadata: nextMetadata,
    });
  } catch (error) {
    if (error instanceof SpaceControlError) {
      throw new PageControlError(error.code, error.status, error.message);
    }
    throw error;
  }

  if (normalizedPageId) {
    const channelId = await resolveActiveSpaceDreamChannelId(env, input.spaceId);
    const channelState = await readDreamChannelState(env, input.spaceId, channelId, input.userId);
    if (channelState.exists) {
      await repo.link({
        requestId: crypto.randomUUID(),
        spaceId: input.spaceId,
        principal,
        conversationId: channelId,
        pageId: normalizedPageId,
        source: "manual",
      }).catch(() => undefined);
    }
  }

  return readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId });
}

/** Handles the completed text-task answer from a Space Machine running Memory Dream. */
export async function spaceDreamAnswered(
  env: Env,
  task: { readonly requestId: string; readonly result: TextTaskResult; readonly ownerUserId: string },
): Promise<void> {
  const parsedRequest = spaceDreamRequest(task.requestId);
  if (!parsedRequest) return;

  const repo = dreamPages(env);
  if (task.result.status !== "completed" || !task.result.text) {
    await repo.recordDream({
      requestId: crypto.randomUUID(),
      spaceId: parsedRequest.spaceId,
      dreamId: parsedRequest.dreamId,
      report: null,
      errorText: `text_task_${task.result.status}`,
    });
    return;
  }

  const owner: PagePrincipal = { kind: "user", id: task.ownerUserId };
  const [{ pages }, space] = await Promise.all([
    repo.dreamSnapshot({
      requestId: crypto.randomUUID(),
      spaceId: parsedRequest.spaceId,
      principal: owner,
    }),
    getSpace(env, { spaceId: parsedRequest.spaceId, principal: owner })
      .catch(() => undefined) as Promise<{ metadata?: unknown } | undefined>,
  ]);

  const validPageIds = new Set(pages.map((p) => p.pageId));
  const parsedReport = parseSpaceDreamAnswer(task.result.text, validPageIds);
  if (!parsedReport) {
    await repo.recordDream({
      requestId: crypto.randomUUID(),
      spaceId: parsedRequest.spaceId,
      dreamId: parsedRequest.dreamId,
      report: null,
      errorText: "dream_answer_unparseable",
    });
    return;
  }

  const entropy = analyzeSpaceDreamEntropy(pages, Date.now());
  const language: "zh" | "en" = spaceLanguage(space?.metadata) === "zh" ? "zh" : "en";
  const report: SpaceDreamReport = mergeDeterministicDreamProposals(parsedReport, pages, entropy, language);

  await repo.recordDream({
    requestId: crypto.randomUUID(),
    spaceId: parsedRequest.spaceId,
    dreamId: parsedRequest.dreamId,
    report,
  });
}

async function loadDoneDreamProposal(
  repo: PostgresPageRepository,
  spaceId: string,
  dreamId: string,
  proposalId: string,
): Promise<{ readonly dream: SpaceDreamRecord; readonly proposal: SpaceDreamProposal }> {
  const dream = await repo.readDreamById({ requestId: crypto.randomUUID(), spaceId, dreamId });
  if (!dream || dream.state !== "done" || !dream.report) {
    throw new PageControlError("dream_not_found", 404);
  }
  const proposal = dream.report.proposals.find((item) => item.id === proposalId);
  if (!proposal) throw new PageControlError("dream_proposal_not_found", 404);
  return { dream, proposal };
}

async function saveDreamProposalResolution(
  repo: PostgresPageRepository,
  spaceId: string,
  dreamId: string,
  proposalId: string,
  resolution: SpaceDreamProposalResolution,
): Promise<{ readonly dream: SpaceDreamRecord }> {
  const updated = await repo.setDreamProposalState({
    requestId: crypto.randomUUID(),
    spaceId,
    dreamId,
    proposalId,
    resolution,
  });
  if (!updated) throw new PageControlError("dream_not_found", 404);
  return { dream: updated };
}

/**
 * Applies a direct Space Dream proposal (`delete_empty`, `rename_page`, or `reparent_page`)
 * under live re-verification and the Z3-proved `memory_dream_proposal_guard`.
 */
export async function applySpaceDreamProposal(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly dreamId: string;
    readonly proposalId: string;
    readonly authUser: AuthUser;
  },
): Promise<{ readonly dream: SpaceDreamRecord }> {
  const caller = runPrincipalOf(input.authUser);
  if (caller.kind !== "user") {
    throw new PageControlError("page_overview_human_only", 403);
  }
  const repo = dreamPages(env);
  const { dream, proposal } = await loadDoneDreamProposal(repo, input.spaceId, input.dreamId, input.proposalId);

  const [{ page: target }, { pages: treePages }] = await Promise.all([
    repo.read({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      pageId: proposal.targetPageId,
      principal: caller,
    }),
    repo.tree({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      principal: caller,
    }),
  ]);

  const targetHasChildren = treePages.some((p) => p.parentPageId === target.pageId);
  // Completed one-shot fences still on the page are not "running"; only live programs block delete_empty.
  const targetHasRunningPrograms = (await runningPageNornPrograms(env, {
    spaceId: input.spaceId,
    pageId: target.pageId,
  })).length > 0;
  const targetIsTrulyEmpty = isTrulyEmptyPageBody(target.body, target.body.length);
  const targetIsRestricted = target.accessMode === "restricted";

  let parentAccessWidens = false;
  if (proposal.kind === "reparent_page") {
    const nextParentId = proposal.suggestedParentPageId ?? null;
    if (nextParentId) {
      const nextParent = treePages.find((p) => p.pageId === nextParentId);
      if (!nextParent) {
        throw new PageControlError("page_not_found", 404, "Suggested parent page no longer exists.");
      }
      parentAccessWidens = targetIsRestricted && nextParent.accessMode === "open";
    } else {
      parentAccessWidens = targetIsRestricted;
    }
  }

  const guard = evaluateSpaceDreamProposalGuard({
    kind: proposal.kind,
    targetCanEdit: target.canEdit,
    targetIsGovernance: Boolean(target.governance),
    targetAgentSuggestOnly: target.agentSuggestOnly,
    targetIsRestricted,
    dreamScopeIsOpen: dream.scope === SPACE_DREAM_OPEN_SCOPE,
    targetHasChildren,
    targetHasRunningPrograms,
    targetIsTrulyEmpty,
    parentAccessWidens,
  });

  if (guard === "block_unauthorized") {
    throw new PageControlError("dream_proposal_unauthorized", 403, "You do not have edit access to this page.");
  }
  if (guard === "block_privacy_boundary") {
    throw new PageControlError("dream_proposal_privacy_blocked", 403, "Blocked by Memory privacy boundary.");
  }
  if (guard === "block_destructive_precondition") {
    throw new PageControlError(
      "dream_proposal_precondition_failed",
      409,
      "Page is no longer empty, has child pages, or contains a Norn program.",
    );
  }
  if (guard === "require_agent_consolidation") {
    throw new PageControlError(
      "dream_proposal_requires_agent",
      409,
      "This proposal requires Agent consolidation rather than direct overwrite.",
    );
  }

  const sessPrincipal = sessionPrincipal(input.authUser);
  let note: string | undefined;

  if (proposal.kind === "delete_empty") {
    const resp = await sessionCall(env, input.spaceId, target.pageId, "/internal/remove", {
      principal: sessPrincipal,
    });
    if (!resp.ok) {
      throw new PageControlError("dream_apply_failed", resp.status, "Could not delete the empty page.");
    }
    note = "Deleted empty page";
  } else if (proposal.kind === "rename_page") {
    const nextTitle = proposal.suggestedTitle?.trim();
    if (!nextTitle) throw new PageControlError("invalid_request", 400, "Missing suggestedTitle");
    const nextBody = renamedPageBody(target.body, nextTitle);
    const resp = await sessionCall(env, input.spaceId, target.pageId, "/internal/edit", {
      principal: sessPrincipal,
      baseRevision: target.headRevision,
      body: nextBody,
    });
    if (!resp.ok) {
      throw new PageControlError("dream_apply_failed", resp.status, "Could not rename the page.");
    }
    note = `Renamed to ${nextTitle}`;
  } else if (proposal.kind === "reparent_page") {
    await repo.update({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      pageId: target.pageId,
      principal: caller,
      parentPageId: proposal.suggestedParentPageId ?? null,
    });
    note = "Moved page in tree";
  }

  return saveDreamProposalResolution(repo, input.spaceId, input.dreamId, input.proposalId, {
    status: "applied",
    at: new Date().toISOString(),
    byUserId: caller.id,
    ...(note ? { note } : {}),
  });
}

/** Records a proposal as delegated to a consolidation Flow or dismissed by a Space member. */
export async function markSpaceDreamProposal(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly dreamId: string;
    readonly proposalId: string;
    readonly userId: string;
    readonly status: "delegated" | "dismissed";
    readonly conversationId?: string;
    readonly note?: string;
  },
): Promise<{ readonly dream: SpaceDreamRecord }> {
  const repo = dreamPages(env);
  // Verify the caller is a member of this Space with read access to its tree.
  await repo.tree({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    principal: { kind: "user", id: input.userId },
  });
  await loadDoneDreamProposal(repo, input.spaceId, input.dreamId, input.proposalId);
  return saveDreamProposalResolution(repo, input.spaceId, input.dreamId, input.proposalId, {
    status: input.status,
    at: new Date().toISOString(),
    byUserId: input.userId,
    ...(input.conversationId ? { conversationId: input.conversationId.slice(0, 120) } : {}),
    ...(input.note ? { note: input.note.slice(0, 240) } : {}),
  });
}

/**
 * Hourly background pass (scheduled-minute.ts): dispatches Space Dream consolidation
 * for active Spaces whose open Memory tree changed and cleared the 24h interval.
 */
export async function runDueSpaceDreams(
  env: Env,
  ports: {
    readonly shards?: ReturnType<typeof createPostgresAuthorityFleet>["physicalShards"];
    readonly listDue?: typeof dueSpaceDreamCandidates;
    readonly trigger?: typeof triggerSpaceDream;
  } = {},
): Promise<void> {
  const errors: unknown[] = [];
  const shards = ports.shards ?? createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-space-dream",
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000,
    lockTimeoutMs: 2_000,
  }).physicalShards;
  const listDue = ports.listDue ?? dueSpaceDreamCandidates;
  const trigger = ports.trigger ?? triggerSpaceDream;
  for (const shard of shards) {
    try {
      const due = await listDue(shard.database, {
        requestId: crypto.randomUUID(),
        shardId: shard.shardId,
        limit: DUE_DREAM_SPACES_PER_PASS,
        minIntervalMs: SPACE_DREAM_MIN_INTERVAL_MS,
      });
      for (const candidate of due) {
        try {
          await trigger(env, {
            spaceId: candidate.spaceId,
            userId: candidate.readerUserId,
            triggerKind: "scheduled",
          });
        } catch (error) {
          if (error instanceof PageControlError || isExpectedDreamRegistrationRefusal(error)) continue;
          errors.push(error);
        }
      }
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, "Due Space Dreams did not all dispatch");
  }
}
