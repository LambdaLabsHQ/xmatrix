import {
  PostgresMachineControlRepository,
  PostgresPageRepository,
  type PagePrincipal,
} from "@xmatrix/db";
import {
  pageBlocks,
  postgresJsonText,
  utf8ByteLength,
  type TextTaskResult,
} from "@xmatrix/protocol";
import { channelMessageHistory } from "./channel-messages";
import { pageDatabaseOptions, sessionCall } from "./index-routes-pages";
import { machineDatabase } from "./machines";
import {
  applyMemoryOrganizerSectionUpdate,
  buildMemoryOrganizerRequestId,
  evaluateMemoryOrganizerEligibility,
  evaluateMemoryOrganizerWrite,
  isMemoryOrganizerEnabled,
  MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS,
  MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
  memoryOrganizerRequest,
  parseMemoryOrganizerAnswer,
} from "./memory-organizer-policy";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { spaceLanguage, type SpaceLanguage } from "./space-language";
import { channelSpaceId, getChannel, getSpace } from "./spaces";
import { issueTextTask, textTaskMachines } from "./text-task-machines";
import type { Env } from "./types";

const INPUT_MAX_BYTES = 48 * 1024;
const MESSAGE_MAX_CHARS = 1_500;
const HISTORY_LIMIT = 60;
const MAX_TREE_PAGES = 60;

function pageRepository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, pageDatabaseOptions),
    pageRepositoryOptions(env),
  );
}

function organizerInstruction(language: SpaceLanguage): string {
  return [
    "You are the Space's Layer-2 Memory Organizer. You inspect one settled Flow (conversation) and the Space's current Memory page tree.",
    "Decide whether durable conclusions, specs, architectural facts, or current-state changes from this Flow belong in Memory — or should be skipped.",
    "Rules:",
    "1. Never copy raw chat logs, greetings, status pings, or unsettled debates into Memory. Only crystallize settled current state.",
    "2. Prefer updating an existing Memory page section (`update_section`) over creating a duplicate page. Only use `create_page` for a genuinely new durable topic.",
    "3. When using `update_section`, `body` MUST start with the section's markdown heading line (e.g. `## Status`) and contain the complete rewritten current-truth section — never append dated inspection chronologies, closed alerts, successive PR/release intermediate states, SHAs, run ids, or test-count churn.",
    "4. If the Flow is `closed` (private), NEVER target an `open` Memory page — either `skip` or update a `restricted` page.",
    language === "zh"
      ? "5. Write Memory content in Simplified Chinese unless code/identifiers require English."
      : "5. Write Memory content in English.",
    "Respond with ONE JSON object and nothing else matching one of:",
    '- {"action":"skip","reason":"..."}',
    '- {"action":"update_section","pageId":"...","sectionId":"...","body":"## Section\\n\\n...","summary":"..."}',
    '- {"action":"create_page","parentPageId":null,"title":"...","body":"# Title\\n\\n...","summary":"..."}',
  ].join("\n");
}

type HistoryMessage = {
  sequence?: unknown;
  sentAt?: unknown;
  body?: unknown;
  from?: { label?: unknown; kind?: unknown };
};

function buildOrganizerInput(input: {
  readonly channelName: string;
  readonly channelMode: string;
  readonly messages: readonly HistoryMessage[];
  readonly pages: ReadonlyArray<{ pageId: string; parentPageId: string | null; title: string; accessMode: string }>;
}): { readonly text: string; readonly throughSequence: number; readonly lastSentAtMs: number; readonly messageCount: number; readonly totalBodyChars: number } | null {
  const lines: string[] = [];
  let throughSequence = 0;
  let lastSentAtMs = 0;
  let totalBodyChars = 0;
  for (const msg of input.messages) {
    const body = typeof msg.body === "string" ? postgresJsonText(msg.body).trim() : "";
    if (!body) continue;
    totalBodyChars += body.length;
    const seq = Number(msg.sequence);
    if (Number.isSafeInteger(seq) && seq > throughSequence) throughSequence = seq;
    if (typeof msg.sentAt === "string") {
      const parsed = Date.parse(msg.sentAt);
      if (Number.isFinite(parsed) && parsed > lastSentAtMs) lastSentAtMs = parsed;
    }
    const who = typeof msg.from?.label === "string" ? postgresJsonText(msg.from.label).trim() : "Someone";
    const clipped = body.length > MESSAGE_MAX_CHARS ? `${body.slice(0, MESSAGE_MAX_CHARS)} …` : body;
    lines.push(`[#${Number.isSafeInteger(seq) ? seq : "?"}] ${who}: ${clipped}`);
  }
  if (lines.length === 0 || throughSequence === 0) return null;

  const treeHeader = [
    `Flow: #${input.channelName} (mode: ${input.channelMode})`,
    "Existing Memory pages (pageId | accessMode | parentPageId | title):",
    ...input.pages.slice(0, MAX_TREE_PAGES).map(
      (page) => `- ${page.pageId} | ${page.accessMode} | ${page.parentPageId ?? "root"} | ${page.title}`,
    ),
    "",
    "Flow messages (oldest first):",
  ].join("\n");

  const kept: string[] = [];
  let bytes = utf8ByteLength(treeHeader) + 2;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const entry = lines[i]!;
    const size = utf8ByteLength(entry) + 1;
    if (bytes + size > INPUT_MAX_BYTES && kept.length > 0) break;
    kept.unshift(entry);
    bytes += size;
  }

  return {
    text: `${treeHeader}\n${kept.join("\n")}`,
    throughSequence,
    lastSentAtMs,
    messageCount: lines.length,
    totalBodyChars,
  };
}

export type MemoryOrganizerStart =
  | { readonly started: true; readonly requestId: string }
  | { readonly started: false; readonly reason: "defer_active_churn"; readonly retryAfterMs: number }
  | { readonly started: false; readonly reason: "disabled" | "empty" | "not_eligible" | "no_machine" };

/**
 * Layer-2 async Memory Organizer entry point: inspects a quiet settled Flow and dispatches
 * one lightweight text-task on an eligible Space Machine (reading strictly as that Machine's owner).
 */
async function readOrganizerSnapshot(
  env: Env,
  spaceId: string,
  channelId: string,
  owner: PagePrincipal,
): Promise<{
  channel: Record<string, unknown>;
  messages: HistoryMessage[];
  contentRevision: number;
  pages: Array<{ pageId: string; parentPageId: string | null; title: string; accessMode: string }>;
} | null> {
  try {
    const [channelResp, history, tree] = await Promise.all([
      getChannel(env, { channelId, spaceId, principal: owner }),
      channelMessageHistory(env, { channelId, limit: HISTORY_LIMIT, principal: owner }),
      pageRepository(env).tree({ requestId: crypto.randomUUID(), spaceId, principal: owner }),
    ]);
    const authority = (history as { contentAuthority?: { contentRevision?: unknown } }).contentAuthority;
    const rev = Number(authority?.contentRevision ?? 0);
    return {
      channel: channelResp.channel as Record<string, unknown>,
      messages: Array.isArray(history.messages) ? history.messages as HistoryMessage[] : [],
      contentRevision: Number.isSafeInteger(rev) && rev >= 0 ? rev : 0,
      pages: tree.pages.map((page) => ({
        pageId: page.pageId,
        parentPageId: page.parentPageId,
        title: page.title,
        accessMode: page.accessMode,
      })),
    };
  } catch {
    return null;
  }
}

export async function startMemoryOrganizer(
  env: Env,
  input: {
    readonly channelId: string;
    readonly spaceId?: string;
    readonly nowMs?: number;
    readonly lastOrganizedSequence?: number;
    readonly lastOrganizedContentRevision?: number;
    readonly quietThresholdMs?: number;
  },
): Promise<MemoryOrganizerStart> {
  const spaceId = input.spaceId ?? await channelSpaceId(env, input.channelId);
  if (!isMemoryOrganizerEnabled(env, spaceId)) {
    return { started: false, reason: "disabled" };
  }

  const nowMs = input.nowMs ?? Date.now();
  for await (const machine of textTaskMachines(env, spaceId, "memory-organizer")) {
    const owner: PagePrincipal = { kind: "user", id: machine.ownerUserId };
    const snapshot = await readOrganizerSnapshot(env, spaceId, input.channelId, owner);
    if (!snapshot) continue;
    const { channel, messages, contentRevision, pages } = snapshot;

    const prepared = buildOrganizerInput({
      channelName: String(channel.name ?? input.channelId),
      channelMode: typeof channel.mode === "string" ? channel.mode : "open",
      messages,
      pages,
    });
    if (!prepared) return { started: false, reason: "empty" };
    if (prepared.messageCount < 2 && prepared.totalBodyChars < MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS) {
      return { started: false, reason: "empty" };
    }

    const machineControl = new PostgresMachineControlRepository(machineDatabase(env));
    const commandIdPrefix = `memory-organizer:${input.channelId}:`;
    const [hasInFlight, latestCompletedId] = await Promise.all([
      machineControl.hasInFlightTextTask({
        requestId: crypto.randomUUID(),
        ownerUserId: machine.ownerUserId,
        machineId: machine.machineId,
        commandIdPrefix,
      }),
      input.lastOrganizedSequence === undefined && input.lastOrganizedContentRevision === undefined
        ? machineControl.latestCompletedTextTaskCommandId({
            requestId: crypto.randomUUID(),
            ownerUserId: machine.ownerUserId,
            machineId: machine.machineId,
            commandIdPrefix,
          }).catch(() => null)
        : Promise.resolve(null),
    ]);
    const latestCompleted = latestCompletedId ? memoryOrganizerRequest(latestCompletedId) : null;
    const quietThresholdMs = input.quietThresholdMs ?? MEMORY_ORGANIZER_QUIET_THRESHOLD_MS;
    const quietElapsedMs = prepared.lastSentAtMs > 0 ? Math.max(0, nowMs - prepared.lastSentAtMs) : 0;
    const eligibility = evaluateMemoryOrganizerEligibility({
      currentSequence: prepared.throughSequence,
      currentContentRevision: contentRevision,
      lastOrganizedSequence: input.lastOrganizedSequence ?? latestCompleted?.throughSequence ?? 0,
      lastOrganizedContentRevision: input.lastOrganizedContentRevision ?? latestCompleted?.throughContentRevision ?? 0,
      quietElapsedMs,
      hasInFlight,
      quietThresholdMs,
    });
    if (eligibility === "defer_active_churn") {
      return {
        started: false,
        reason: "defer_active_churn",
        retryAfterMs: Math.max(1_000, quietThresholdMs - quietElapsedMs),
      };
    }
    if (eligibility !== "run_organizer") {
      return { started: false, reason: "not_eligible" };
    }

    const space = await getSpace(env, { spaceId, principal: owner }) as { metadata?: unknown } | undefined;
    const requestId = buildMemoryOrganizerRequestId({
      channelId: input.channelId,
      spaceId,
      throughSequence: prepared.throughSequence,
      throughContentRevision: contentRevision,
    });
    await issueTextTask(env, machine, {
      requestId,
      instruction: organizerInstruction(spaceLanguage(space?.metadata)),
      input: prepared.text,
    });
    return { started: true, requestId };
  }

  return { started: false, reason: "no_machine" };
}

/**
 * Applies a completed Layer-2 Memory Organizer text-task answer under Z3-proved privacy,
 * governance, and action-validity guardrails.
 */
export async function memoryOrganizerAnswered(
  env: Env,
  task: { readonly requestId: string; readonly result: TextTaskResult; readonly ownerUserId: string },
): Promise<void> {
  const request = memoryOrganizerRequest(task.requestId);
  if (!request || task.result.status !== "completed" || !task.result.text) return;
  if (!isMemoryOrganizerEnabled(env, request.spaceId)) return;

  const parsed = parseMemoryOrganizerAnswer(task.result.text);
  if (!parsed || parsed.decision.action === "skip") return;
  const decision = parsed.decision;

  const owner: PagePrincipal = { kind: "user", id: task.ownerUserId };
  const channelResp = await getChannel(env, {
    channelId: request.channelId,
    spaceId: request.spaceId,
    principal: owner,
  }).catch(() => null);
  if (!channelResp) return;
  const flowMode = typeof (channelResp.channel as { mode?: unknown }).mode === "string"
    ? (channelResp.channel as { mode: string }).mode
    : "open";

  const repo = pageRepository(env);

  if (decision.action === "update_section") {
    const read = await repo.read({
      requestId: crypto.randomUUID(),
      spaceId: request.spaceId,
      pageId: decision.pageId,
      principal: owner,
    }).catch(() => null);
    if (!read) return;

    const target = read.page;
    const { guard } = evaluateMemoryOrganizerWrite({
      flowMode,
      targetAccessMode: target.accessMode === "restricted" ? "restricted" : "open",
      targetIsGovernance: Boolean(target.governance),
      targetAgentSuggestOnly: target.agentSuggestOnly,
      targetCanEdit: target.canEdit,
    });
    if (guard === "block_unauthorized" || guard === "block_exposure_widening") {
      return;
    }

    const applied = applyMemoryOrganizerSectionUpdate(target.body, decision.sectionId, decision.body);
    if (!applied) return;
    const { updatedBody, resolvedSectionId } = applied;

    const principal = guard === "suggest_only"
      ? { kind: "agent" as const, id: `memory-organizer:${task.result.presetId}`, label: `Memory Organizer (${task.result.presetId})` }
      : { kind: "user" as const, id: task.ownerUserId, label: `Memory Organizer (${task.result.presetId})` };

    const editResp = await sessionCall(env, request.spaceId, target.pageId, "/internal/edit", {
      principal,
      baseRevision: target.headRevision,
      body: updatedBody,
      conversationIds: [request.channelId],
    });
    if (editResp.ok) {
      const matchedBlock = pageBlocks(updatedBody).find((block) => block.id === resolvedSectionId);
      await repo.link({
        requestId: crypto.randomUUID(),
        spaceId: request.spaceId,
        principal: owner,
        conversationId: request.channelId,
        pageId: target.pageId,
        ...(matchedBlock ? { blockId: matchedBlock.id } : {}),
        source: "reference",
      }).catch(() => undefined);
    }
    return;
  }

  // `create_page`: privacy-preserving accessMode (`closed` Flow -> `restricted` Memory page).
  const { newPageAccessMode } = evaluateMemoryOrganizerWrite({
    flowMode,
    targetAccessMode: flowMode === "closed" ? "restricted" : "open",
    targetIsGovernance: false,
    targetAgentSuggestOnly: false,
    targetCanEdit: true,
  });

  const created = await repo.create({
    requestId: crypto.randomUUID(),
    spaceId: request.spaceId,
    principal: owner,
    title: decision.title,
    body: decision.body,
    accessMode: newPageAccessMode,
    ...(decision.parentPageId ? { parentPageId: decision.parentPageId } : {}),
  }).catch(() => null);
  if (created?.page?.pageId) {
    await repo.link({
      requestId: crypto.randomUUID(),
      spaceId: request.spaceId,
      principal: owner,
      conversationId: request.channelId,
      pageId: created.page.pageId,
      source: "reference",
    }).catch(() => undefined);
  }
}
