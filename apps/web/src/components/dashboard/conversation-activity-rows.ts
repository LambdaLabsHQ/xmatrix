import {
  carActorKey,
  carCoalesceContiguousAppFacts,
  carCollectAbsorbedFailureAlerts,
  carCollectAnchoredReplyTargets,
  carCollectConnectorReceipts,
  carCollectOwnedNornCards,
  carPlanConversationPass1,
  carPlanPass2Assembly,
  carPlanProseAbsorption,
  carSameTurn,
  carWorkflowRunIdKeyFromUrl,
} from "#mbt/dashboard_models";
import {
  evalTraceAttachSlot,
} from "@xmatrix/core-mbt";
import {
  channelActivityOf, CONNECTOR_RECEIPT_FIXES_KEY, connectorReceiptFixesOf,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY, GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY, githubPullRequestFactOf,
  isRetiredPlanActivity, legacyConnectorEventFactIdentity, messageExternalAppSource, NORN_ASK_MESSAGE_PREFIX,
  parseConnectorInvocation, parseConnectorReceipt, parseLegacyGitHubWorkflowRunBody, parseNornRequestCardMetadata,
  type ChannelActivity, type CommandResultConnectorReceipt, type GitHubPullRequestFact,
  type GitHubPullRequestLatestCi, type GitHubWorkflowRunFact,
  type GitHubWorkflowRunGroupEntry,
} from "@xmatrix/protocol";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import {
  connectorGroupProviderIds,
  connectorGroupReceiptUrls,
  extractMessageInlineEmbedRefs,
  githubSlipEntryMatchKeys,
  resolveWorkflowRunFact,
} from "./flow-inline-embeds-model";
import { resolveExplicitTraceSubjectBlockId } from "./proof-term-model";
import { agentProblemRows } from "./agent-problem-rows";
import { stalledTurnNoticeInfoOf } from "./turn-failure";
import { formatWorkingCursorElapsed } from "./working-cursor-state";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";

function exhaustive(value: never): never {
  throw new Error(`Unhandled GitHub fact: ${JSON.stringify(value)}`);
}

const NORN_RUN_BLOCK_PATTERN = /^(?:`{3,}|~{3,})[ \t]*norn(?:[ \t]+\d+(?:\.\d+)*)?[ \t]+run\b/mu;

export function timelineItemActivity(item: TimelineItem): ChannelActivity | undefined {
  return channelActivityOf(item.metadata);
}

export function timelineItemGitHubFact(item: TimelineItem): GitHubPullRequestFact | undefined {
  if (item.senderKind !== "app" || item.recalledAt) return undefined;
  return githubPullRequestFactOf(item.metadata);
}

type PullRequestRef = { repository: string; number: number; url: string };

export function timelineItemPullRequest(item: TimelineItem): PullRequestRef | undefined {
  if (!item.messageId || item.sendStatus || item.isEvent) return undefined;
  const activity = timelineItemActivity(item);
  if (activity?.kind === "pull_request" && !item.recalledAt) {
    return { repository: activity.repository, number: activity.number, url: activity.url };
  }
  const fact = timelineItemGitHubFact(item);
  if (!fact) return undefined;
  switch (fact.event) {
    case "status":
    case "subscribed":
    case "ci_passed":
    case "ci_failed":
    case "merged":
    case "closed":
      return { repository: fact.repository, number: fact.number, url: fact.url };
    case "reviewed":
    case "commented":
      return undefined;
    default:
      return exhaustive(fact);
  }
}

export function timelineItemWorkflowRun(item: TimelineItem): GitHubWorkflowRunFact | undefined {
  return resolveWorkflowRunFact(item);
}

function validIsoTimestamp(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && Number.isFinite(Date.parse(trimmed)) ? trimmed : undefined;
}

export function workflowRunEntryStartedAt(
  entry: Pick<GitHubWorkflowRunGroupEntry, "startedAt">,
  item: Pick<TimelineItem, "sentAt" | "editedAt">,
  totalRuns: number,
): string | undefined {
  return validIsoTimestamp(entry.startedAt)
    ?? (totalRuns <= 1 ? validIsoTimestamp(item.sentAt) : validIsoTimestamp(item.editedAt) ?? validIsoTimestamp(item.sentAt));
}

export function pullRequestRunningCiStartedAt(
  latestCi: Pick<GitHubPullRequestLatestCi, "startedAt"> | undefined,
  item: Pick<TimelineItem, "sentAt" | "editedAt">,
): string | undefined {
  return validIsoTimestamp(latestCi?.startedAt) ?? validIsoTimestamp(item.editedAt) ?? validIsoTimestamp(item.sentAt);
}

export function formatGitHubRunningElapsed(startedAt: string | undefined, nowMs: number): string | undefined {
  const valid = validIsoTimestamp(startedAt);
  if (!valid) return undefined;
  return formatWorkingCursorElapsed(Date.parse(valid), nowMs);
}

function pullRequestKey(ref: PullRequestRef): string {
  return `${ref.repository.toLowerCase()}#${ref.number}`;
}

function actorKey(item: TimelineItem): string | undefined {
  const k = carActorKey(item.senderId ?? "", item.senderKind ?? "", item.senderInstanceId ?? "");
  return k || undefined;
}

function nornCardAgentInstanceId(item: TimelineItem): string | undefined {
  if (!item.messageId?.startsWith("norn:")) return undefined;
  const norn = parseNornRequestCardMetadata(item.metadata);
  if (!norn || norn.holderKind !== "agent") return undefined;
  const resolution = item.commandNotices?.[0]?.nornResolution;
  return (resolution?.actorKind === "agent" && resolution.actorId ? resolution.actorId : undefined)
    ?? norn.holderInstanceId
    ?? undefined;
}

function matchesNornCardAgent(card: TimelineItem, traceItem: TimelineItem): boolean {
  if (traceItem.senderKind !== "agent") return false;
  const cardInstanceId = nornCardAgentInstanceId(card);
  if (!cardInstanceId) return false;
  return traceItem.senderInstanceId === cardInstanceId || traceItem.senderId === cardInstanceId;
}

function turnCompatOf(item: TimelineItem) {
  const ext = messageExternalAppSource(item.metadata);
  return {
    isEvent: Boolean(item.isEvent),
    extClientId: ext?.clientId ?? "",
    extName: ext?.name ?? "",
    isFailedOrUnconfirmed: item.sendStatus === "unconfirmed" || item.sendStatus === "failed",
    hasChromeBreaker: Boolean(item.provenance || item.linkOrigin || item.reservedSystemAgent),
    actorKey: carActorKey(item.senderId ?? "", item.senderKind ?? "", item.senderInstanceId ?? ""),
  };
}

/** @testonly */
export function continuesPrevious(previous: TimelineItem | undefined, item: TimelineItem): boolean {
  if (!previous) return false;
  return carSameTurn(turnCompatOf(previous), turnCompatOf(item));
}

function maxFoldSequence(items: readonly TimelineItem[]): number | undefined {
  let max: number | undefined;
  for (const item of items) {
    if (typeof item.sequence === "number" && Number.isFinite(item.sequence)) {
      max = max === undefined ? item.sequence : Math.max(max, item.sequence);
    }
  }
  return max;
}

function ownedConnectorReceiptItem(owner: TimelineItem, receipt: CommandResultConnectorReceipt): TimelineItem {
  return {
    id: `message:${receipt.id}`,
    messageId: receipt.id,
    body: receipt.body,
    author: receipt.appName,
    sentAt: receipt.at,
    face: { kind: "app", id: receipt.appId, name: receipt.appName },
    senderKind: "app",
    provenance: "system_fact",
    replyToMessageId: owner.messageId,
    metadata: {
      xmatrixProvenance: "system_fact",
      ...(receipt.privateOwnerUserId ? { xmatrixPrivateConnectorResultOwner: receipt.privateOwnerUserId } : {}),
      ...(receipt.fixes?.length ? { [CONNECTOR_RECEIPT_FIXES_KEY]: receipt.fixes } : {}),
    },
  };
}

function isFoldableConnectorCall(item: TimelineItem, commandsWithFix?: ReadonlySet<string>): boolean {
  if (item.senderKind === "app" || item.recalledAt || item.editedAt || item.isEvent || item.writing) return false;
  if (item.sendStatus === "unconfirmed" || item.sendStatus === "failed") return false;
  if (item.attachments?.length || (item.threadReplyCount && item.threadReplyCount > 0)) return false;
  if (item.provenance || item.linkOrigin || item.reservedSystemAgent) return false;
  if (item.messageId && commandsWithFix?.has(item.messageId)) return false;
  const invocation = parseConnectorInvocation(item.body);
  if (!invocation) return false;
  return item.body.slice(invocation.end).trim().length === 0
    || item.metadata?.xmatrixConnectorResultVisibility !== undefined;
}

function connectorCallsStretch(items: TimelineItem[]): TimelineItem {
  const first = items[0]!;
  const sequences = items
    .flatMap((item) => [item.sequence, ...(item.connectorResults ?? []).map((receipt) => receipt.sequence)])
    .filter((seq): seq is number => typeof seq === "number" && Number.isFinite(seq));
  return {
    ...first,
    id: `connector-calls:${first.id}`,
    ...(sequences.length > 0 ? { sequence: Math.max(...sequences) } : {}),
    folded: items,
    connectorCalls: items,
    connectorResults: undefined,
  };
}

export function isFoldOnlyTimelineRow(row: TimelineItem): boolean {
  if (row.connectorCalls?.length) return true;
  if (timelineItemPullRequest(row)) return true;
  if (row.connectorResults?.some((receipt) => connectorReceiptFixesOf(receipt.metadata).length > 0)) {
    return false;
  }
  return isFoldableConnectorCall(row);
}

function isReadOnlyConnectorTrace(item: TimelineItem, commandsWithFix: ReadonlySet<string>): boolean {
  return item.metadata?.xmatrixConnectorResultVisibility !== undefined
    && isFoldableConnectorCall(item, commandsWithFix);
}

function isWorkBlock(item: TimelineItem): boolean {
  return timelineItemActivity(item)?.kind === "work" && !item.recalledAt;
}

function stalledTurnStretchKey(item: TimelineItem): string {
  if (item.recalledAt || item.sendStatus || item.isEvent) return "";
  const info = stalledTurnNoticeInfoOf(item.metadata);
  if (!info) return "";
  if (info.instanceId) return `i:${info.instanceId}`;
  if (info.address) return `a:${info.address}`;
  return "legacy";
}

function stalledTurnStretch(items: TimelineItem[]): TimelineItem {
  const last = items[items.length - 1]!;
  const sequence = maxFoldSequence(items);
  return {
    ...last,
    ...(sequence !== undefined ? { sequence } : {}),
    folded: items,
    foldedStalledNotices: items,
  };
}

function anchorScanInputs(timeline: readonly TimelineItem[]) {
  return timeline.map((item, index) => ({
    index,
    messageId: item.messageId ?? "",
    parentMessageId: item.parentMessageId ?? "",
    replyTo: item.replyToMessageId ?? item.replyTo?.messageId ?? "",
    isRecalled: Boolean(item.recalledAt),
  }));
}

function appEventFactIdentity(item: TimelineItem): { key: string; rank?: number } | undefined {
  if (
    item.senderKind !== "app"
    || item.provenance === "system_fact"
    || item.recalledAt
    || item.isEvent
    || item.githubSlip
    || item.connectorCalls?.length
    || !item.senderId
  ) {
    return undefined;
  }
  const meta = item.metadata as Record<string, unknown> | undefined;
  const storedKey = typeof meta?.xmatrixFactKey === "string" && meta.xmatrixFactKey.trim()
    ? meta.xmatrixFactKey.trim()
    : undefined;
  if (storedKey) {
    const storedRank = typeof meta?.xmatrixFactRank === "number" && Number.isFinite(meta.xmatrixFactRank)
      ? meta.xmatrixFactRank
      : undefined;
    return { key: `${item.senderId}\0${storedKey}`, ...(storedRank !== undefined ? { rank: storedRank } : {}) };
  }
  const legacy = legacyConnectorEventFactIdentity(item.senderId, item.body);
  if (!legacy) return undefined;
  return {
    key: `${item.senderId}\0${legacy.factKey}`,
    ...(legacy.factRank !== undefined ? { rank: legacy.factRank } : {}),
  };
}

export function buildConversationRows(timeline: readonly TimelineItem[]): TimelineItem[] {
  // Pre-pass 1: connector receipts
  const receiptPlan = carCollectConnectorReceipts(
    timeline.map((item, index) => ({
      index,
      messageId: item.messageId ?? "",
      id: item.id,
      isApp: item.senderKind === "app",
      isSystemFact: item.provenance === "system_fact",
      isRecalled: Boolean(item.recalledAt),
      isEdited: Boolean(item.editedAt),
      hasParsedInvocation: !item.editedAt && Boolean(parseConnectorInvocation(item.body)),
      hasParsedReceipt: item.senderKind === "app" && item.provenance === "system_fact" && !item.recalledAt && Boolean(parseConnectorReceipt(item.body)),
      replyTo: item.replyToMessageId ?? item.replyTo?.messageId ?? "",
      hasReceiptFixes: connectorReceiptFixesOf(item.metadata).length > 0,
      ownedReceiptIds: (item.ownedConnectorReceipts ?? []).map((r) => r.id),
      ownedReceiptHasFixes: (item.ownedConnectorReceipts ?? []).map((r) => Boolean(r.fixes?.length)),
    })),
  );
  const connectorResults = new Map<string, TimelineItem[]>();
  for (const entry of receiptPlan.entries) {
    const item = timeline[entry.itemIndex]!;
    const receiptItem = entry.isOwned
      ? ownedConnectorReceiptItem(item, item.ownedConnectorReceipts![entry.ownedIndex]!)
      : item;
    const list = connectorResults.get(entry.commandMessageId);
    if (list) list.push(receiptItem);
    else connectorResults.set(entry.commandMessageId, [receiptItem]);
  }
  const drawnOnCommand = new Set<TimelineItem>(receiptPlan.absorbedIndices.map((idx) => timeline[idx]!));
  const commandsWithFix = new Set<string>(receiptPlan.commandsWithFix);

  // Pre-pass 2: owned Norn cards
  const scanItems = anchorScanInputs(timeline);
  const anchoredAll = carCollectAnchoredReplyTargets(scanItems, []);
  const nornPlan = carCollectOwnedNornCards(
    timeline.map((item, index) => ({
      index,
      messageId: item.messageId ?? "",
      replyTo: item.replyToMessageId ?? item.replyTo?.messageId ?? "",
      isRecalled: Boolean(item.recalledAt),
      isNornRunSource: Boolean(
        item.messageId
        && !item.messageId.startsWith(NORN_ASK_MESSAGE_PREFIX)
        && !item.messageId.startsWith("norn:")
        && !item.messageId.startsWith("norn-end:")
        && NORN_RUN_BLOCK_PATTERN.test(item.body),
      ),
      isNornCard: Boolean(item.messageId?.startsWith("norn:") && parseNornRequestCardMetadata(item.metadata)),
    })),
    anchoredAll,
  );
  const ownedNornCardsBySource = new Map<string, TimelineItem[]>();
  for (const link of nornPlan.links) {
    const card = timeline[link.cardIndex]!;
    const list = ownedNornCardsBySource.get(link.sourceMessageId);
    if (list) list.push(card);
    else ownedNornCardsBySource.set(link.sourceMessageId, [card]);
  }
  const drawnOnProgram = new Set<TimelineItem>(nornPlan.absorbedIndices.map((idx) => timeline[idx]!));

  // Pre-pass 3: historical GitHub failure alerts
  const anchoredForAlerts = carCollectAnchoredReplyTargets(scanItems, receiptPlan.absorbedIndices);
  const runIdKeysPerItem: string[][] = [];
  const alertScanItems = timeline.map((item, index) => {
    const prFact = timelineItemGitHubFact(item);
    const hasNonInteractivePrFact = Boolean(
      prFact && prFact.event !== "subscribed" && prFact.event !== "reviewed" && prFact.event !== "commented",
    );
    const runFact = timelineItemWorkflowRun(item);
    const runKeys: string[] = [];
    if (runFact) {
      if (runFact.kind === "group") {
        for (const e of runFact.runs) runKeys.push(String(e.runId));
      } else {
        const d = carWorkflowRunIdKeyFromUrl(runFact.run.url);
        if (d) runKeys.push(d);
        if (runFact.kind !== "completed") {
          const n = carWorkflowRunIdKeyFromUrl(runFact.replacedBy.url);
          if (n) runKeys.push(n);
        }
      }
    }
    runIdKeysPerItem.push(runKeys);
    return {
      index,
      messageId: item.messageId ?? "",
      replyTo: item.replyToMessageId ?? item.replyTo?.messageId ?? "",
      body: item.body,
      isApp: item.senderKind === "app",
      isRecalled: Boolean(item.recalledAt),
      isEvent: Boolean(item.isEvent),
      hasReactionsOrThread: Boolean(item.reactions?.length || (item.threadReplyCount && item.threadReplyCount > 0)),
      hasNonInteractivePrFact,
      prFactKey: prFact ? `${prFact.repository.toLowerCase()}#${prFact.number}` : "",
      workflowRunIds: [],
      hasLegacyRunFact: Boolean(item.messageId?.startsWith("app:github:alert:run:") && parseLegacyGitHubWorkflowRunBody(item.body)),
    };
  });
  const alertPlan = carCollectAbsorbedFailureAlerts(alertScanItems, anchoredForAlerts, runIdKeysPerItem);
  const absorbedAlerts = new Set<TimelineItem>(alertPlan.absorbedIndices.map((idx) => timeline[idx]!));
  const orphanFacts = new Map<TimelineItem, Record<string, unknown>>();
  for (const ci of alertPlan.orphanCiAlerts) {
    const fact: GitHubPullRequestFact = {
      repository: ci.fact.repository,
      number: ci.fact.number,
      url: ci.fact.url,
      event: "ci_failed",
      sha: ci.fact.sha,
      failed: ci.fact.failed.map((c) => (c.url ? { name: c.name, url: c.url } : { name: c.name })),
      more: ci.fact.more,
    };
    orphanFacts.set(timeline[ci.index]!, { [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: fact });
  }
  for (const idx of alertPlan.orphanRunIndices) {
    const parsedRun = parseLegacyGitHubWorkflowRunBody(timeline[idx]!.body);
    if (parsedRun) orphanFacts.set(timeline[idx]!, { [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: parsedRun });
  }

  const ignoredIndicesForFinal = alertPlan.absorbedIndices.length > 0
    ? [...receiptPlan.absorbedIndices, ...alertPlan.absorbedIndices]
    : [...receiptPlan.absorbedIndices];

  // Prepare filtered items after agentProblemRows + receipt/card/orphan enrichment
  const preparedItems: TimelineItem[] = [];
  const prRefsByPreparedIdx = new Map<number, PullRequestRef>();
  for (const listed of agentProblemRows(timeline)) {
    if (drawnOnCommand.has(listed) || drawnOnProgram.has(listed) || absorbedAlerts.has(listed)) continue;
    const results = listed.messageId ? connectorResults.get(listed.messageId) : undefined;
    const ownedCards = listed.messageId ? ownedNornCardsBySource.get(listed.messageId) : undefined;
    const syntheticFactMeta = orphanFacts.get(listed);
    const item = results || ownedCards || syntheticFactMeta
      ? {
          ...listed,
          ...(results ? { connectorResults: results } : {}),
          ...(ownedCards ? { ownedNornCards: ownedCards } : {}),
          ...(syntheticFactMeta ? { metadata: { ...listed.metadata, ...syntheticFactMeta } } : {}),
        }
      : listed;
    preparedItems.push(item);
  }

  const pass1Plan = carPlanConversationPass1(
    preparedItems.map((item, index) => {
      const pull = timelineItemPullRequest(item);
      if (pull) prRefsByPreparedIdx.set(index, pull);
      const workflowRun = timelineItemWorkflowRun(item);
      const ghFact = timelineItemGitHubFact(item);
      const prTitle = pull && ghFact && "title" in ghFact && ghFact.title ? ghFact.title : "";
      return {
        index,
        id: item.id,
        messageId: item.messageId ?? "",
        isRetired: Boolean(item.messageId) && isRetiredPlanActivity(item.metadata),
        isWork: isWorkBlock(item),
        isReadOnlyConnector: isReadOnlyConnectorTrace(item, commandsWithFix),
        stalledKey: stalledTurnStretchKey(item),
        isFoldableConnector: isFoldableConnectorCall(item, commandsWithFix),
        isWorkflowRun: Boolean(workflowRun),
        isGitHubSaid: Boolean(ghFact || workflowRun),
        hasPr: Boolean(pull),
        prKey: pull ? pullRequestKey(pull) : "",
        prTitle,
        turn: turnCompatOf(item),
      };
    }),
  );

  // Materialize Pass 1 rows
  const rows: TimelineItem[] = pass1Plan.rows.map((planRow) => {
    let row: TimelineItem;
    if (planRow.kind === "github_slip") {
      const stretchItems = planRow.itemIndices.map((idx) => preparedItems[idx]!);
      const entries: GitHubSlipEntry[] = planRow.slipEntries.map((e) => {
        if (!e.isPullRequest) {
          return { kind: "workflow_run", item: preparedItems[e.itemIndices[0]!]! };
        }
        const entryItems = e.itemIndices.map((idx) => preparedItems[idx]!);
        const ref = prRefsByPreparedIdx.get(e.itemIndices[0]!)!;
        return e.prTitle
          ? { kind: "pull_request", ref, items: entryItems, title: e.prTitle }
          : { kind: "pull_request", ref, items: entryItems };
      });
      row = githubSlipStretch(entries, stretchItems);
    } else if (planRow.kind === "connector_calls") {
      row = connectorCallsStretch(planRow.itemIndices.map((idx) => preparedItems[idx]!));
    } else if (planRow.kind === "stalled_stretch") {
      row = stalledTurnStretch(planRow.itemIndices.map((idx) => preparedItems[idx]!));
    } else {
      row = preparedItems[planRow.itemIndices[0]!]!;
    }
    return planRow.continuation ? { ...row, continuation: true } : row;
  });

  let assembledRows = rows;
  if (pass1Plan.pendingTraces.length > 0) {
    const hostIndexByMessageId = new Map<string, number>();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]!;
      if (row.messageId) hostIndexByMessageId.set(row.messageId, i);
      for (const child of row.folded ?? []) {
        if (child.messageId) hostIndexByMessageId.set(child.messageId, i);
      }
    }

    const explicitTargetIndexFor = (item: TimelineItem, traceActor: string | undefined): number | undefined => {
      const meta = item.metadata as Record<string, unknown> | undefined;
      const rawActivity = meta?.xmatrixActivity as Record<string, unknown> | undefined;
      const hasHardSubject = Boolean(
        (typeof rawActivity?.subjectBlockId === "string" && rawActivity.subjectBlockId.trim().length > 0)
        || (typeof meta?.subjectBlockId === "string" && meta.subjectBlockId.trim().length > 0),
      );
      const subjectId = resolveExplicitTraceSubjectBlockId(item);
      if (!subjectId) return undefined;
      const idx = hostIndexByMessageId.get(subjectId);
      if (idx === undefined) return undefined;
      if (hasHardSubject) return idx;
      const candidate = rows[idx];
      if (!candidate) return undefined;
      if (candidate.githubSlip) return idx;
      if ((traceActor && actorKey(candidate) === traceActor) || matchesNornCardAgent(candidate, item)) return idx;
      return undefined;
    };

    const decisions = pass1Plan.pendingTraces.map((trace) => {
      const traceItem = preparedItems[trace.itemIndex]!;
      const nextRow = rows[trace.hostIndex];
      const prevRow = trace.hostIndex > 0 ? rows[trace.hostIndex - 1] : undefined;
      const traceActor = actorKey(traceItem);
      const nextSameActor = Boolean(nextRow && !nextRow.githubSlip && traceActor && actorKey(nextRow) === traceActor);
      const prevNornSameActor = Boolean(prevRow && !prevRow.githubSlip && matchesNornCardAgent(prevRow, traceItem));
      const explicitHostIdx = explicitTargetIndexFor(traceItem, traceActor)
        ?? (prevNornSameActor && !nextSameActor ? trace.hostIndex - 1 : undefined);
      const slot = evalTraceAttachSlot({
        hasExplicitSubject: explicitHostIdx !== undefined,
        hasNextSameActor: nextSameActor,
        hasNextFact: Boolean(nextRow?.githubSlip),
        hasPrevSameActor: Boolean(prevRow && !prevRow.githubSlip && traceActor && actorKey(prevRow) === traceActor) || prevNornSameActor,
        hasPrevFact: Boolean(prevRow?.githubSlip),
      });
      return {
        kind: trace.kind,
        hostIndex: trace.hostIndex,
        itemIndex: trace.itemIndex,
        slot,
        explicitHostIdx: explicitHostIdx ?? -1,
        turn: turnCompatOf(traceItem),
      };
    });

    const pass2Slots = carPlanPass2Assembly(rows.length, decisions);
    assembledRows = pass2Slots.map((slot) => {
      if (slot.kind === "unanchored_connector") {
        return connectorCallsStretch(slot.itemIndices.map((idx) => preparedItems[idx]!));
      }
      if (slot.kind === "unanchored_work_single") {
        return { ...preparedItems[slot.itemIndices[0]!]!, continuation: true };
      }
      if (slot.kind === "unanchored_work_fold") {
        const workBatch = slot.itemIndices.map((idx) => preparedItems[idx]!);
        const first = workBatch[0]!;
        const last = workBatch[workBatch.length - 1]!;
        const sequence = maxFoldSequence(workBatch);
        return {
          ...last,
          id: `work-fold:${first.id}`,
          sentAt: first.sentAt,
          ...(sequence !== undefined ? { sequence } : {}),
          continuation: true,
          folded: workBatch,
          foldedWorkTraces: workBatch,
        };
      }
      const row = rows[slot.rowIndex]!;
      if (slot.attachedWorkIndices.length === 0 && slot.attachedConnectorIndices.length === 0) {
        return row;
      }
      return {
        ...row,
        ...(slot.attachedWorkIndices.length > 0
          ? { attachedWorkTraces: slot.attachedWorkIndices.map((idx) => preparedItems[idx]!) }
          : {}),
        ...(slot.attachedConnectorIndices.length > 0
          ? { attachedConnectorTraces: slot.attachedConnectorIndices.map((idx) => preparedItems[idx]!) }
          : {}),
      };
    });
  }

  // Pass 3: contiguous app-fact coalescing
  const anchoredFinal = new Set<string>(carCollectAnchoredReplyTargets(scanItems, ignoredIndicesForFinal));
  const coalescedRows = assembledRows.length < 2
    ? [...assembledRows]
    : carCoalesceContiguousAppFacts(
        assembledRows.map((row, index) => {
          const identity = !row.reactions?.length && !(row.messageId && anchoredFinal.has(row.messageId))
            ? appEventFactIdentity(row)
            : undefined;
          return {
            index,
            hasIdentity: Boolean(identity),
            factKey: identity?.key ?? "",
            hasRank: identity?.rank !== undefined,
            rank: identity?.rank ?? 0,
          };
        }),
      ).map((group) => {
        if (group.foldedIndices.length <= 1) return assembledRows[group.winnerIndex]!;
        const items = group.foldedIndices.map((idx) => assembledRows[idx]!);
        const first = items[0]!;
        const sequence = maxFoldSequence(items);
        return {
          ...assembledRows[group.winnerIndex]!,
          sentAt: first.sentAt,
          ...(sequence !== undefined ? { sequence } : {}),
          ...(first.continuation !== undefined ? { continuation: first.continuation } : {}),
          folded: items,
        };
      });

  // Pass 4: declarative inline prose absorption
  return absorbEmbeddedRowsIntoProse(coalescedRows, anchoredFinal, commandsWithFix);
}

function absorbEmbeddedRowsIntoProse(
  rows: readonly TimelineItem[],
  anchoredIds: ReadonlySet<string>,
  commandsWithFix: ReadonlySet<string>,
): TimelineItem[] {
  if (rows.length < 2) return [...rows];

  const plan = carPlanProseAbsorption(
    rows.map((row, index) => {
      const isProseCandidate = Boolean(
        row.messageId
        && row.senderKind !== "app"
        && !row.recalledAt
        && !row.isEvent
        && !row.githubSlip
        && !row.connectorCalls?.length
        && !row.foldedWorkTraces?.length
        && !row.foldedStalledNotices?.length
        && !isFoldableConnectorCall(row, commandsWithFix)
        && row.body.trim(),
      );
      const refs = isProseCandidate ? extractMessageInlineEmbedRefs(row.body) : undefined;
      const isGitHubSlip = Boolean(row.githubSlip?.length);
      const isConnectorGroup = Boolean(row.connectorCalls?.length);
      const isLoneWriteCall = !isConnectorGroup
        && isFoldableConnectorCall(row, commandsWithFix)
        && !isReadOnlyConnectorTrace(row, commandsWithFix);
      const calls = isConnectorGroup ? row.connectorCalls! : isLoneWriteCall ? [row] : [];
      const isAnchored = isGitHubSlip
        ? (row.folded ?? [row]).some((member) => Boolean(member.messageId && anchoredIds.has(member.messageId)))
        : calls.some((call) => Boolean(call.messageId && (anchoredIds.has(call.messageId) || commandsWithFix.has(call.messageId))));
      const isSettledConnector = calls.length > 0 && summarizeConnectorCalls(calls).statusKind === "settled";
      return {
        index,
        isProseCandidate,
        actorKey: carActorKey(row.senderId ?? "", row.senderKind ?? "", row.senderInstanceId ?? ""),
        proseGitHubKeys: refs ? [...refs.githubKeys] : [],
        proseConnectorProviders: refs ? [...refs.connectorProviders] : [],
        proseUrls: refs ? [...refs.urls] : [],
        isGitHubSlip,
        isAnchored,
        slipEntries: isGitHubSlip
          ? row.githubSlip!.map((entry) => ({ matchKeys: [...githubSlipEntryMatchKeys(entry)] }))
          : [],
        isConnectorGroup,
        isLoneWriteCall,
        connectorProviders: calls.length > 0 ? [...connectorGroupProviderIds(calls)] : [],
        isSettledConnector,
        connectorReceiptUrls: isSettledConnector ? [...connectorGroupReceiptUrls(calls)] : [],
      };
    }),
  );

  if (!plan.hasChanges) return [...rows];

  const droppedSet = new Set<number>(plan.droppedRowIndices);
  const remainingSlipsByRow = new Map<number, GitHubSlipEntry[]>();
  for (const rem of plan.remainingSlips) {
    const src = rows[rem.rowIndex]!;
    remainingSlipsByRow.set(rem.rowIndex, rem.entryIndices.map((idx) => src.githubSlip![idx]!));
  }
  const ownedGitHubByHost = new Map<number, GitHubSlipEntry[]>();
  for (const link of plan.ownedGitHub) {
    const entry = rows[link.sourceRowIndex]!.githubSlip![link.entryIndex]!;
    const list = ownedGitHubByHost.get(link.hostIndex) ?? [];
    list.push(entry);
    ownedGitHubByHost.set(link.hostIndex, list);
  }
  const ownedConnectorsByHost = new Map<number, TimelineItem[]>();
  for (const link of plan.ownedConnectors) {
    const src = rows[link.sourceRowIndex]!;
    const groupItem: TimelineItem = link.isGroupRow ? src : { ...src, connectorCalls: [src] };
    const list = ownedConnectorsByHost.get(link.hostIndex) ?? [];
    list.push(groupItem);
    ownedConnectorsByHost.set(link.hostIndex, list);
  }
  const transferredWorkByHost = new Map<number, TimelineItem[]>();
  const transferredConnectorsByHost = new Map<number, TimelineItem[]>();
  for (const t of plan.transfers) {
    const fromRow = rows[t.fromRowIndex]!;
    if (fromRow.attachedWorkTraces?.length) {
      const list = transferredWorkByHost.get(t.toHostIndex) ?? [];
      list.push(...fromRow.attachedWorkTraces);
      transferredWorkByHost.set(t.toHostIndex, list);
    }
    if (fromRow.attachedConnectorTraces?.length) {
      const list = transferredConnectorsByHost.get(t.toHostIndex) ?? [];
      list.push(...fromRow.attachedConnectorTraces);
      transferredConnectorsByHost.set(t.toHostIndex, list);
    }
  }

  const out: TimelineItem[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (droppedSet.has(i)) continue;
    let row = rows[i]!;
    const remainingSlip = remainingSlipsByRow.get(i);
    if (remainingSlip) row = rebuildGitHubSlipRow(row, remainingSlip);
    const ownedGitHub = ownedGitHubByHost.get(i);
    const ownedConnectors = ownedConnectorsByHost.get(i);
    const extraWork = transferredWorkByHost.get(i);
    const extraConnectors = transferredConnectorsByHost.get(i);
    if (ownedGitHub || ownedConnectors || extraWork || extraConnectors) {
      row = {
        ...row,
        ...(ownedGitHub ? { ownedGitHubSlips: [...(row.ownedGitHubSlips ?? []), ...ownedGitHub] } : {}),
        ...(ownedConnectors ? { ownedConnectorGroups: [...(row.ownedConnectorGroups ?? []), ...ownedConnectors] } : {}),
        ...(extraWork ? { attachedWorkTraces: [...(row.attachedWorkTraces ?? []), ...extraWork] } : {}),
        ...(extraConnectors ? { attachedConnectorTraces: [...(row.attachedConnectorTraces ?? []), ...extraConnectors] } : {}),
      };
    }
    out.push(row);
  }
  return out;
}

function githubSlipStretch(entries: GitHubSlipEntry[], items: TimelineItem[]): TimelineItem {
  const said = [...items].reverse().find((item) => timelineItemGitHubFact(item) || timelineItemWorkflowRun(item))
    ?? items[items.length - 1]!;
  return {
    ...said,
    id: `pull:${items[0]!.id}`,
    sentAt: items[0]!.sentAt,
    sequence: maxFoldSequence(items),
    folded: items,
    githubSlip: entries,
  };
}

export function rebuildGitHubSlipRow(
  source: TimelineItem,
  remainingEntries: GitHubSlipEntry[],
): TimelineItem {
  const kept = new Set<TimelineItem>(
    remainingEntries.flatMap((entry) => (entry.kind === "pull_request" ? entry.items : [entry.item])),
  );
  const orderedFromSource = (source.folded ?? []).filter((item) => kept.has(item));
  const remainingItems = orderedFromSource.length === kept.size && orderedFromSource.length > 0
    ? orderedFromSource
    : remainingEntries.flatMap((entry) => (entry.kind === "pull_request" ? entry.items : [entry.item]));
  if (remainingItems.length === 0) {
    return { ...source, githubSlip: remainingEntries, folded: [] };
  }
  const rebuilt = githubSlipStretch(remainingEntries, remainingItems);
  return {
    ...rebuilt,
    ...(source.continuation ? { continuation: true } : {}),
    ...(source.attachedWorkTraces?.length ? { attachedWorkTraces: source.attachedWorkTraces } : {}),
    ...(source.attachedConnectorTraces?.length ? { attachedConnectorTraces: source.attachedConnectorTraces } : {}),
    ...(source.ledgerEvaluationTraces?.length ? { ledgerEvaluationTraces: source.ledgerEvaluationTraces } : {}),
  };
}

export type FoldSummary = {
  /** One segment per fact, oldest first: `↗ owner/repo#1`. */
  segments: string[];
  pullRequests: { repository: string; number: number; url: string }[];
};

/** @testonly */
export function foldSummary(items: readonly TimelineItem[]): FoldSummary {
  const summary: FoldSummary = { segments: [], pullRequests: [] };
  for (const item of items) {
    const activity = timelineItemActivity(item);
    if (activity?.kind !== "pull_request") continue;
    summary.pullRequests.push({ repository: activity.repository, number: activity.number, url: activity.url });
    summary.segments.push(`↗ ${activity.repository}#${activity.number}`);
  }
  return summary;
}
