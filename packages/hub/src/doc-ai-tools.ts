/**
 * Whitelisted, Space-scoped tools for Built-in Document AI.
 *
 * Every read and write executes strictly under the authenticated Human caller's
 * Space principal through the Hub's single owning authorities:
 *   - Pages: `pageRepository` + `sessionCall(/internal/edit)` + `pageSectionEditGate`
 *   - Channels: `channelSpaceId` containment + `readDocumentExcerpt` + `dispatchProductMessageAppend`
 *   - Connectors: `listAppConnections` (redacted) + `recordedRead` (read-only)
 */
import { pageSectionEditGate } from "@xmatrix/core-mbt";
import { summarizeMessageSummonDispatches } from "@xmatrix/db";
import {
  DOC_AI_TOOL_NAMES,
  MAX_SETTINGS_PER_CARD,
  buildWorkerDispatchSpec,
  machineMentionValue,
  machineTagSelects,
  pageOutline,
  pageSection,
  parseHarnessInventory,
  replacePageSection,
  sha256Hex,
  type AgentRegistrationSummary,
  type DocAiPageEditReceipt,
  type SettingsCardEntry,
} from "@xmatrix/protocol";
import { listAgentRegistrations } from "./agent-registrations";
import { readGitHubFile, readGitHubRepositoryForImport } from "./app-connectors";
import { findAppConnection, listAppConnections } from "./apps";
import type { AuthUser } from "./auth";
import { recordedRead } from "./index-routes-connector-call";
import { createProductPage } from "./index-routes-pages";
import { listOwnerMachineDaemons, machineRepository } from "./machines";
import { reconcileMessageSummonsAfterAppend } from "./message-summon-reconcile";
import { pageRepository, sessionCall, sessionPrincipal } from "./page-session-client";
import { postgresMessageExists, withPostgresMessageRequestScope } from "./postgres-message-authority";
import { readDocumentExcerpt } from "./channel-document-window";
import { dispatchProductMessageAppend } from "./product-message-append";
import { dispatchRegistrationLaunchesAfterMessage } from "./registration-launch-dispatch";
import { runtimePlacement } from "./runtime";
import { runPrincipalOf } from "./run-principal";
import { requestCardAppend } from "./secret-request-card";
import {
  appendHubCard,
  SETTINGS_REQUEST_MESSAGE_KIND,
  settingsCardBody,
  settingsCardMetadata,
} from "./settings-card";
import { SETTING_DOMAIN_RESOLVERS } from "./settings-domains";
import { describeSettings, parseSettingAddresses, type SettingDomainResolvers } from "./settings-registry";
import { channelSpaceId } from "./space-reads";
import type { Env } from "./types";

const MAX_PAGE_READ_CHARS = 48_000;
const MAX_CHANNEL_READ_CHARS = 32_000;
const MAX_TOOL_OUTPUT_CHARS = 48_000;

export interface DocAiWorkerCandidate {
  readonly displayName: string;
  readonly harness: string;
  readonly machineId: string;
  readonly machineName: string;
  readonly state: string;
  readonly online: boolean;
  readonly signedOut: boolean;
  readonly routingReady: boolean;
}

export interface DocAiToolContext {
  readonly env: Env;
  readonly spaceId: string;
  readonly authUser: AuthUser;
  readonly activeChannelId?: string;
  readonly sourceMessageId?: string;
  readonly allowedToolNames?: ReadonlySet<string>;
  /** Optional settings-card collaborators for deterministic testing (defaults to real Hub authorities). */
  readonly settingsCardPort?: {
    readonly channelInSpace?: (env: Env, spaceId: string, channelId: string) => Promise<boolean>;
    readonly domains?: SettingDomainResolvers;
    readonly append?: typeof appendHubCard;
  };
  /** Optional worker-dispatch collaborators for deterministic testing (defaults to real Hub authorities). */
  readonly workerDispatchPort?: {
    readonly channelInSpace?: (env: Env, spaceId: string, channelId: string) => Promise<boolean>;
    readonly listWorkers?: (env: Env, actorUserId: string, spaceId: string) => Promise<readonly DocAiWorkerCandidate[]>;
    readonly messageExists?: (env: Env, channelId: string, messageId: string, actorUserId: string) => Promise<boolean>;
    readonly appendMessage?: typeof dispatchProductMessageAppend;
    readonly launchMessage?: (input: {
      readonly env: Env;
      readonly channelId: string;
      readonly messageId: string;
      readonly body: string;
      readonly actorUserId: string;
      readonly declarationLine: string;
      readonly reused: boolean;
    }) => Promise<{
      readonly launchedCount: number;
      readonly pendingCount?: number;
      readonly alreadySettled?: boolean;
      readonly rejected?: readonly { readonly code: string; readonly sourceMention?: string }[];
    }>;
  };
}

export interface DocAiToolExecutionResult {
  readonly ok: boolean;
  readonly summary: string;
  readonly content: string;
  readonly pageEdit?: DocAiPageEditReceipt;
}

export type DocAiToolExecutor = (
  name: string,
  args: Record<string, unknown>,
) => Promise<DocAiToolExecutionResult>;

function reqString(args: Record<string, unknown>, key: string, maxLen: number): string | null {
  const value = args[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLen ? trimmed : null;
}

function optString(args: Record<string, unknown>, key: string, maxLen: number): string | undefined {
  const value = args[key];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLen ? trimmed : undefined;
}

/** Strict optional string parser that rejects non-string or overlong explicit arguments instead of silently dropping them. */
function strictOptString(
  args: Record<string, unknown>,
  key: string,
  maxLen: number,
): { readonly ok: true; readonly value: string | undefined } | { readonly ok: false; readonly error: string } {
  const value = args[key];
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (typeof value !== "string") return { ok: false, error: `${key} must be a string` };
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.length > maxLen) return { ok: false, error: `${key} exceeds maximum length (${maxLen})` };
  return { ok: true, value: trimmed };
}

function clipText(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, maxChars)}\n…[truncated]`;
}

function serializeResult(payload: unknown): string {
  return clipText(JSON.stringify(payload), MAX_TOOL_OUTPUT_CHARS);
}

function toolFailure(summary: string, code = "tool_failed"): DocAiToolExecutionResult {
  return {
    ok: false,
    summary,
    content: serializeResult({ ok: false, code, error: summary }),
  };
}

async function assertChannelInSpace(env: Env, spaceId: string, channelId: string): Promise<boolean> {
  try {
    const resolvedSpaceId = await channelSpaceId(env, channelId);
    return resolvedSpaceId === spaceId;
  } catch {
    return false;
  }
}

/**
 * Resolves live machine reachability for a registered Worker.
 * Prefers authoritative real-time presence on the registration (covers both owned and shared Workers);
 * never infers online status from static `routingReady` when live presence is offline or absent.
 */
export function resolveWorkerOnlineStatus(input: {
  readonly liveMachineOnline?: boolean;
  readonly ownedDaemonStatus?: unknown;
}): boolean {
  if (typeof input.liveMachineOnline === "boolean") return input.liveMachineOnline;
  return input.ownedDaemonStatus === "online";
}

async function inspectSpaceWorkers(
  env: Env,
  actorUserId: string,
  spaceId: string,
): Promise<{
  readonly machines: Array<{
    readonly machineId: string;
    readonly name: string;
    readonly online: boolean;
    readonly harnesses: Array<{ readonly id: string; readonly login: string }>;
  }>;
  readonly workers: DocAiWorkerCandidate[];
}> {
  const [daemons, regPage] = await Promise.all([
    listOwnerMachineDaemons(machineRepository(env), actorUserId).catch(() => []),
    listAgentRegistrations(env, { actorUserId, spaceId, limit: 100 })
      .catch(() => ({ registrations: [] as AgentRegistrationSummary[] })),
  ]);
  const daemonById = new Map(daemons.map((d) => [d.machineId, d]));
  const signedOutKeys = new Set<string>();
  const machines = daemons.map((daemon) => {
    const machineId = String(daemon.machineId ?? "");
    const name = typeof daemon.name === "string" && daemon.name ? daemon.name : machineId;
    const metadata = daemon.metadata as Record<string, unknown> | undefined;
    const harnesses = (parseHarnessInventory(metadata?.harnesses)?.items ?? []).map((item) => {
      if (item.login === "signed_out") {
        signedOutKeys.add(`${daemon.userId}\0${machineId}\0${item.id}`);
      }
      return { id: item.id, login: item.login ?? "unknown" };
    });
    return {
      machineId,
      name,
      online: daemon.status === "online",
      harnesses,
    };
  });
  const workers: DocAiWorkerCandidate[] = (regPage.registrations as AgentRegistrationSummary[]).map((reg) => {
    const ownedDaemon = daemonById.get(reg.key.machineId);
    const ownedName = typeof ownedDaemon?.name === "string" && ownedDaemon.name ? ownedDaemon.name : "";
    const signedOut = signedOutKeys.has(`${reg.key.ownerUserId}\0${reg.key.machineId}\0${reg.key.harness}`);
    const online = resolveWorkerOnlineStatus({
      liveMachineOnline: reg.live?.machine?.online,
      ownedDaemonStatus: ownedDaemon?.status,
    });
    return {
      displayName: reg.displayName,
      harness: reg.key.harness,
      machineId: reg.key.machineId,
      machineName: reg.machineName || ownedName || reg.key.machineId,
      state: reg.state,
      online,
      signedOut,
      routingReady: reg.routingReady === true,
    };
  });
  return { machines, workers };
}

async function defaultDispatchMessageExists(
  env: Env,
  channelId: string,
  messageId: string,
  actorUserId: string,
): Promise<boolean> {
  return withPostgresMessageRequestScope(env, (scope) =>
    postgresMessageExists(env, { channelId, messageId, principal: { kind: "user", id: actorUserId } }, scope),
  ).catch(() => false);
}

async function defaultLaunchDispatchedMessage(input: {
  readonly env: Env;
  readonly channelId: string;
  readonly messageId: string;
  readonly body: string;
  readonly actorUserId: string;
  readonly declarationLine: string;
  readonly reused: boolean;
}): Promise<{
  readonly launchedCount: number;
  readonly pendingCount?: number;
  readonly alreadySettled?: boolean;
  readonly rejected?: readonly { readonly code: string; readonly sourceMention?: string }[];
}> {
  const database = runtimePlacement(input.env).database;
  const beforeSummary = await summarizeMessageSummonDispatches(database, {
    channelId: input.channelId,
    messageId: input.messageId,
  }).catch(() => null);
  if (beforeSummary && beforeSummary.total > 0 && beforeSummary.pending === 0) {
    return {
      launchedCount: beforeSummary.launchedCount,
      alreadySettled: true,
      ...(beforeSummary.rejected.length > 0 ? { rejected: beforeSummary.rejected } : {}),
    };
  }
  const durable = await reconcileMessageSummonsAfterAppend(input.env, {
    channelId: input.channelId,
    messageId: input.messageId,
    senderKind: "user",
  }).catch(() => null);
  if (durable !== null) {
    const summary = await summarizeMessageSummonDispatches(database, {
      channelId: input.channelId,
      messageId: input.messageId,
    });
    const rejectedMap = new Map<string, { readonly code: string; readonly sourceMention?: string }>();
    for (const item of [...durable.rejected, ...summary.rejected]) {
      const key = `${item.code}\0${item.sourceMention ?? ""}`;
      if (!rejectedMap.has(key)) {
        rejectedMap.set(key, {
          code: item.code,
          ...(item.sourceMention ? { sourceMention: item.sourceMention } : {}),
        });
      }
    }
    const rejected = [...rejectedMap.values()];
    return {
      launchedCount: summary.launchedCount,
      ...(summary.pending > 0 ? { pendingCount: summary.pending } : {}),
      ...(rejected.length > 0 ? { rejected } : {}),
    };
  }
  const result = await dispatchRegistrationLaunchesAfterMessage({
    env: input.env,
    channelId: input.channelId,
    messageId: input.messageId,
    body: input.body,
    actorUserId: input.actorUserId,
    allowedSummonTexts: [input.declarationLine],
  });
  return {
    launchedCount: result.prepared.length,
    ...(result.rejected?.length ? { rejected: result.rejected } : {}),
  };
}

// Bound the serialized JSON, including escaping. Keep the document tail
// intact instead of cutting a JSON object or an identifier in half.
export function documentToolResult(channelId: string, excerpt: Awaited<ReturnType<typeof readDocumentExcerpt>>): DocAiToolExecutionResult {
  const blocks: typeof excerpt.blocks = [];
  let remaining = MAX_CHANNEL_READ_CHARS - JSON.stringify({ ok: true, channelId, hasEarlier: false, blocks: [] }).length;
  for (const block of excerpt.blocks.toReversed()) {
    const entry = { ...block, body: clipText(block.body, 1_600) };
    const size = JSON.stringify(entry).length;
    if (size > remaining) break;
    remaining -= size + 1;
    blocks.unshift(entry);
  }
  const hasEarlier = Boolean(excerpt.beforeBlockId) || blocks.length < excerpt.blocks.length;
  return {
    ok: true, summary: `Read ${blocks.length} document blocks`,
    content: serializeResult({ ok: true, channelId, hasEarlier, blocks }),
  };
}

export function createHubDocAiToolExecutor(ctx: DocAiToolContext): DocAiToolExecutor {
  const principal = runPrincipalOf(ctx.authUser);
  const allowedTools = ctx.allowedToolNames ?? DOC_AI_TOOL_NAMES;

  return async (name: string, args: Record<string, unknown>): Promise<DocAiToolExecutionResult> => {
    if (!DOC_AI_TOOL_NAMES.has(name) || !allowedTools.has(name)) {
      return toolFailure(`Tool \`${name}\` is not allowed`, "tool_not_allowed");
    }

    try {
      switch (name) {
        case "page_list": {
          const { pages } = await pageRepository(ctx.env).tree({
            requestId: crypto.randomUUID(),
            spaceId: ctx.spaceId,
            principal,
          });
          const items = pages.slice(0, 100).map((page) => ({
            pageId: page.pageId,
            title: page.title,
            parentPageId: page.parentPageId ?? null,
            headRevision: page.headRevision,
          }));
          return {
            ok: true,
            summary: `Listed ${items.length} page(s)`,
            content: serializeResult({ ok: true, pages: items }),
          };
        }

        case "page_search": {
          const query = reqString(args, "query", 200);
          if (!query) return toolFailure("query is required", "invalid_args");
          const result = await pageRepository(ctx.env).search({
            requestId: crypto.randomUUID(),
            spaceId: ctx.spaceId,
            principal,
            query,
          });
          const hits = result.results.slice(0, 15).map((hit) => ({
            pageId: hit.pageId,
            title: hit.title,
            blockId: hit.blockId,
            snippet: clipText(hit.snippet, 400),
          }));
          return {
            ok: true,
            summary: `Found ${hits.length} match(es) for "${query}"`,
            content: serializeResult({ ok: true, results: hits }),
          };
        }

        case "page_read": {
          const pageId = reqString(args, "pageId", 120);
          if (!pageId) return toolFailure("pageId is required", "invalid_args");
          const sectionId = optString(args, "sectionId", 200);
          const outlineOnly = args.outlineOnly === true;
          const { page } = await pageRepository(ctx.env).read({
            requestId: crypto.randomUUID(),
            spaceId: ctx.spaceId,
            pageId,
            principal,
          });
          const outline = pageOutline(page.body);
          if (outlineOnly) {
            return {
              ok: true,
              summary: `Read outline of "${page.title}" (r${page.headRevision})`,
              content: serializeResult({
                ok: true,
                pageId: page.pageId,
                title: page.title,
                headRevision: page.headRevision,
                outline,
              }),
            };
          }
          if (sectionId) {
            const section = pageSection(page.body, sectionId);
            if (!section) return toolFailure(`Section \`${sectionId}\` not found`, "page_section_not_found");
            return {
              ok: true,
              summary: `Read section "${section.title}" of "${page.title}" (r${page.headRevision})`,
              content: serializeResult({
                ok: true,
                pageId: page.pageId,
                title: page.title,
                headRevision: page.headRevision,
                section: { id: sectionId, title: section.title },
                body: clipText(page.body.slice(section.start, section.end), MAX_PAGE_READ_CHARS),
              }),
            };
          }
          return {
            ok: true,
            summary: `Read "${page.title}" (r${page.headRevision})`,
            content: serializeResult({
              ok: true,
              pageId: page.pageId,
              title: page.title,
              headRevision: page.headRevision,
              outline,
              body: clipText(page.body, MAX_PAGE_READ_CHARS),
            }),
          };
        }

        case "page_patch_section": {
          const pageId = reqString(args, "pageId", 120);
          const sectionId = reqString(args, "sectionId", 200);
          const body = reqString(args, "body", 60_000);
          const baseRevision = typeof args.baseRevision === "number" && Number.isSafeInteger(args.baseRevision) && args.baseRevision >= 1
            ? args.baseRevision
            : null;
          if (!pageId || !sectionId || !body || baseRevision === null) {
            return toolFailure("pageId, baseRevision, sectionId, and body are required", "invalid_args");
          }
          const hasHeadingLine = /^ {0,3}#{1,6}(?:[ \t]|$)/mu.test(body.trimStart().split("\n", 1)[0] ?? "");
          if (pageSectionEditGate({ hasSectionId: true, hasHeadingLine, sectionFound: true }) === "deny_heading_required") {
            return toolFailure("A section replacement must start with its markdown heading line", "invalid_args");
          }
          const { page } = await pageRepository(ctx.env).read({
            requestId: crypto.randomUUID(),
            spaceId: ctx.spaceId,
            pageId,
            principal,
            revision: baseRevision,
          });
          const rewritten = replacePageSection(page.body, sectionId, body);
          if (pageSectionEditGate({ hasSectionId: true, hasHeadingLine, sectionFound: rewritten !== null }) !== "allow") {
            return toolFailure(`Section \`${sectionId}\` not found at revision ${baseRevision}`, "page_section_not_found");
          }
          const conversationIds = ctx.activeChannelId ? [ctx.activeChannelId] : [];
          const editResponse = await sessionCall(ctx.env, ctx.spaceId, pageId, "/internal/edit", {
            principal: sessionPrincipal(ctx.authUser, ctx.activeChannelId),
            baseRevision,
            body: rewritten!,
            conversationIds,
          });
          if (!editResponse.ok) {
            const detail = await editResponse.json().catch(() => null) as { error?: string; code?: string } | null;
            return toolFailure(detail?.error ?? `Page edit refused (${editResponse.status})`, detail?.code ?? "page_edit_refused");
          }
          const committed = await editResponse.json().catch(() => null) as {
            page?: { headRevision?: number };
            headRevision?: number;
            revision?: number;
          } | null;
          const nextRevision = committed?.page?.headRevision ?? committed?.headRevision ?? committed?.revision;
          return {
            ok: true,
            summary: `Updated section \`${sectionId}\`${nextRevision ? ` (r${nextRevision})` : ""}`,
            content: serializeResult({ ok: true, pageId, sectionId, revision: nextRevision }),
            pageEdit: { pageId, sectionId, ...(typeof nextRevision === "number" ? { revision: nextRevision } : {}) },
          };
        }

        case "page_create": {
          const title = reqString(args, "title", 200);
          if (!title) return toolFailure("title is required", "invalid_args");
          const body = optString(args, "body", 60_000);
          const parentPageId = optString(args, "parentPageId", 120);
          const created = await createProductPage(ctx.env, {
            spaceId: ctx.spaceId,
            authUser: ctx.authUser,
            title,
            ...(body !== undefined ? { body } : {}),
            ...(parentPageId !== undefined ? { parentPageId } : {}),
          });
          return {
            ok: true,
            summary: `Created page "${created.page.title}"`,
            content: serializeResult({
              ok: true,
              pageId: created.page.pageId,
              title: created.page.title,
              headRevision: created.page.headRevision,
            }),
            pageEdit: { pageId: created.page.pageId, revision: created.page.headRevision },
          };
        }

        case "channel_read_document": {
          const channelId = reqString(args, "channelId", 120);
          if (!channelId) return toolFailure("channelId is required", "invalid_args");
          if (!(await assertChannelInSpace(ctx.env, ctx.spaceId, channelId))) {
            return toolFailure("Channel is not in the current Space", "channel_out_of_scope");
          }
          const rawLimit = typeof args.limit === "number" && Number.isSafeInteger(args.limit) ? args.limit : 20;
          const limit = Math.max(1, Math.min(40, rawLimit));
          const excerpt = await readDocumentExcerpt(ctx.env, {
            channelId, principal: { kind: "user", id: ctx.authUser.id }, limit,
          });
          return documentToolResult(channelId, excerpt);
        }

        case "channel_append_block": {
          const channelId = reqString(args, "channelId", 120);
          const body = reqString(args, "body", 24_000);
          const underMessageId = reqString(args, "underBlockId", 120);
          if (args.underBlockId !== undefined && !underMessageId) return toolFailure("Invalid parent block", "invalid_args");
          if (!channelId || !body) return toolFailure("channelId and body are required", "invalid_args");
          if (!(await assertChannelInSpace(ctx.env, ctx.spaceId, channelId))) {
            return toolFailure("Channel is not in the current Space", "channel_out_of_scope");
          }
          const messageId = crypto.randomUUID();
          const appended = await dispatchProductMessageAppend(ctx.env, channelId, {
            commandId: `doc-ai-post:${messageId}`,
            messageId,
            channelId,
            body,
            principal: { kind: "user", id: ctx.authUser.id },
            ...(underMessageId ? { underMessageId } : {}),
            residual: { appMetadata: { xmatrixDocAi: true } },
          });
          if (!appended.ok) {
            return toolFailure(`Block insertion refused (${appended.status})`, "channel_post_refused");
          }
          return {
            ok: true,
            summary: "Added a block to the Channel document",
            content: serializeResult({ ok: true, channelId, blockId: messageId }),
          };
        }

        case "connector_list": {
          const connections = await listAppConnections(ctx.env, {
            spaceId: ctx.spaceId,
            actorUserId: ctx.authUser.id,
          });
          const active = connections
            .filter((item) => item.status === "connected")
            .map((item) => ({
              providerId: item.providerId,
              status: item.status,
              label: item.label ?? item.providerId,
            }));
          return {
            ok: true,
            summary: `Found ${active.length} connected app(s)`,
            content: serializeResult({ ok: true, connectors: active }),
          };
        }

        case "connector_read": {
          const channelId = reqString(args, "channelId", 120) ?? ctx.activeChannelId ?? null;
          const command = reqString(args, "command", 2_000);
          if (!channelId || !command) {
            return toolFailure("channelId and read-only connector command are required", "invalid_args");
          }
          if (!(await assertChannelInSpace(ctx.env, ctx.spaceId, channelId))) {
            return toolFailure("Channel is not in the current Space", "channel_out_of_scope");
          }
          const result = await recordedRead(ctx.env, {
            channelId,
            spaceId: ctx.spaceId,
            ownerUserId: ctx.authUser.id,
            command,
            visibility: "private",
            authorize: async () => {},
            sender: { kind: "user", id: ctx.authUser.id },
            principal: { kind: "user", id: ctx.authUser.id },
          });
          return {
            ok: true,
            summary: clipText(result.summary || "Read connector data", 140),
            content: serializeResult({
              ok: true,
              summary: clipText(result.summary ?? "", 8_000),
              ...(result.url ? { url: result.url } : {}),
            }),
          };
        }

        case "space_inspect_status": {
          const [{ machines, workers }, connections, pageTree] = await Promise.all([
            inspectSpaceWorkers(ctx.env, ctx.authUser.id, ctx.spaceId),
            listAppConnections(ctx.env, { spaceId: ctx.spaceId, actorUserId: ctx.authUser.id }).catch(() => []),
            pageRepository(ctx.env).tree({
              requestId: crypto.randomUUID(),
              spaceId: ctx.spaceId,
              principal,
            }).catch(() => ({ pages: [] })),
          ]);
          const agents = workers.map((w) => ({
            displayName: w.displayName,
            harness: w.harness,
            machineId: w.machineId,
            machineName: w.machineName,
            state: w.state,
            online: w.online,
            routingReady: w.routingReady,
          }));
          const connectors = connections.map((item) => ({
            providerId: String(item.providerId ?? ""),
            status: String(item.status ?? "unknown"),
          }));
          return {
            ok: true,
            summary: `Inspected Space (${machines.length} machine(s), ${agents.length} agent(s), ${connectors.length} connector(s))`,
            content: serializeResult({
              ok: true,
              spaceId: ctx.spaceId,
              machines,
              agents,
              connectors,
              pageCount: pageTree.pages.length,
            }),
          };
        }

        case "settings_request_card": {
          const channelId = ctx.activeChannelId;
          const checkChannel = ctx.settingsCardPort?.channelInSpace ?? assertChannelInSpace;
          if (!channelId || !(await checkChannel(ctx.env, ctx.spaceId, channelId))) {
            return toolFailure("An active Channel in this Space is required to insert a settings card", "channel_required");
          }
          if (!Array.isArray(args.settings) || args.settings.length === 0 || args.settings.length > MAX_SETTINGS_PER_CARD) {
            return toolFailure(`Name 1 to ${MAX_SETTINGS_PER_CARD} settings`, "invalid_args");
          }
          const parsed = parseSettingAddresses(args.settings);
          if (typeof parsed === "string") return toolFailure(parsed, "invalid_args");
          const reason = optString(args, "reason", 500);
          const askedAt = new Date().toISOString();
          const asker = { userId: ctx.authUser.id, channelId, agentName: "xMatrix AI" };
          const descriptors = await describeSettings(
            { env: ctx.env, spaceId: ctx.spaceId, userId: ctx.authUser.id, since: askedAt, channelId, asker },
            parsed,
            ctx.settingsCardPort?.domains ?? SETTING_DOMAIN_RESOLVERS,
          );
          if (typeof descriptors === "string") return toolFailure(descriptors, "invalid_args");
          const entries: SettingsCardEntry[] = descriptors.map((descriptor) => ({ address: descriptor.address }));
          const append = await requestCardAppend({
            prefix: "settings-request",
            channelId,
            body: settingsCardBody("xMatrix AI", descriptors, reason),
            messageKind: SETTINGS_REQUEST_MESSAGE_KIND,
            label: "xMatrix settings request",
            owner: { id: ctx.authUser.id, email: ctx.authUser.email },
            appMetadata: settingsCardMetadata(asker, entries, reason ? { reason } : {}),
          });
          const sequence = await (ctx.settingsCardPort?.append ?? appendHubCard)(ctx.env, channelId, append);
          return {
            ok: true,
            summary: `Inserted settings card for ${entries.map((entry) => entry.address).join(", ")}`,
            content: serializeResult({
              ok: true,
              channelId,
              messageId: append.messageId,
              ...(sequence !== undefined ? { sequence } : {}),
              settings: entries.map((entry) => entry.address),
              descriptors: descriptors.map((d) => ({
                address: d.address,
                control: d.control,
                state: d.state,
                canWrite: d.canWrite,
                ...(d.href ? { href: d.href } : {}),
              })),
            }),
          };
        }

        case "github_repo_read": {
          const owner = reqString(args, "owner", 100);
          const repo = reqString(args, "repo", 120);
          if (!owner || !repo) return toolFailure("owner and repo are required", "invalid_args");
          const path = optString(args, "path", 400);
          const ref = optString(args, "ref", 120);
          const connection = await findAppConnection(ctx.env, {
            spaceId: ctx.spaceId,
            providerId: "github",
            actorUserId: ctx.authUser.id,
          });
          if (!connection || connection.status !== "configured") {
            return toolFailure("GitHub is not connected in this Space", "github_not_connected");
          }
          if (path) {
            const file = await readGitHubFile(ctx.env, connection, { owner, repo, path, ref: ref ?? null });
            return {
              ok: true,
              summary: `Read ${owner}/${repo}:${path}`,
              content: serializeResult({
                ok: true,
                owner,
                repo,
                path,
                ...(ref ? { ref } : {}),
                sha: file.sha,
                size: file.size,
                content: clipText(file.text ?? "", 24_000),
              }),
            };
          }
          const overview = await readGitHubRepositoryForImport(ctx.env, connection, { owner, repo });
          return {
            ok: true,
            summary: `Read overview of ${overview.repository}`,
            content: serializeResult({
              ok: true,
              repository: overview.repository,
              description: overview.description,
              readme: clipText(overview.readme, 12_000),
              documentPaths: overview.documents.map((doc) => doc.path),
              openIssues: overview.openIssues.slice(0, 20),
            }),
          };
        }

        case "dispatch_worker": {
          const channelId = ctx.activeChannelId;
          const checkChannel = ctx.workerDispatchPort?.channelInSpace ?? assertChannelInSpace;
          if (!channelId || !(await checkChannel(ctx.env, ctx.spaceId, channelId))) {
            return toolFailure("An active Channel in this Space is required to dispatch a Worker", "channel_required");
          }
          const prompt = reqString(args, "prompt", 4_000);
          if (!prompt) return toolFailure("prompt is required (1 to 4000 characters)", "invalid_args");
          const parsedHarness = strictOptString(args, "harness", 32);
          if (!parsedHarness.ok) return toolFailure(parsedHarness.error, "invalid_args");
          const parsedMachine = strictOptString(args, "machine", 128);
          if (!parsedMachine.ok) return toolFailure(parsedMachine.error, "invalid_args");
          const parsedModel = strictOptString(args, "model", 80);
          if (!parsedModel.ok) return toolFailure(parsedModel.error, "invalid_args");
          const parsedRepo = strictOptString(args, "repo", 200);
          if (!parsedRepo.ok) return toolFailure(parsedRepo.error, "invalid_args");
          const parsedReason = strictOptString(args, "reason", 300);
          if (!parsedReason.ok) return toolFailure(parsedReason.error, "invalid_args");
          const requestedHarness = parsedHarness.value;
          const requestedMachine = parsedMachine.value;
          const requestedModel = parsedModel.value;
          const requestedRepo = parsedRepo.value;
          const reason = parsedReason.value;

          const workers = ctx.workerDispatchPort?.listWorkers
            ? await ctx.workerDispatchPort.listWorkers(ctx.env, ctx.authUser.id, ctx.spaceId)
            : (await inspectSpaceWorkers(ctx.env, ctx.authUser.id, ctx.spaceId)).workers;
          const enabled = workers.filter((w) => w.state === "enabled" && !w.signedOut);
          const summarizedWorkers = enabled.map((w) => ({
            harness: w.harness,
            displayName: w.displayName,
            machineName: w.machineName,
            online: w.online,
            routingReady: w.routingReady,
          }));
          if (enabled.length === 0) {
            return {
              ok: true,
              summary: "No enabled BYO Worker is available in this Space",
              content: serializeResult({
                ok: true,
                dispatched: false,
                code: "no_workers_available",
                availableWorkers: [],
                hint: "No enabled BYO Worker is registered in this Space. Offer BYO agent setup or Managed Cloud Sandbox once enabled.",
              }),
            };
          }

          let candidates = enabled;
          if (requestedHarness) {
            const lower = requestedHarness.toLowerCase();
            if (lower === "xmatrix" || lower === "xmatrix-ai") {
              return toolFailure(`Invalid worker harness \`${requestedHarness}\``, "invalid_args");
            }
            candidates = candidates.filter(
              (w) => w.harness.toLowerCase() === lower || w.displayName.toLowerCase() === lower,
            );
          }
          if (requestedMachine) {
            const lower = requestedMachine.toLowerCase();
            candidates = candidates.filter(
              (w) =>
                w.machineName.toLowerCase() === lower
                || w.machineId.toLowerCase() === lower
                || machineTagSelects(requestedMachine, w.machineId, w.machineName),
            );
          }
          const nonDispatched = (summary: string, code: string) => ({
            ok: true as const,
            summary,
            content: serializeResult({
              ok: true,
              dispatched: false,
              code,
              requested: {
                ...(requestedHarness ? { harness: requestedHarness } : {}),
                ...(requestedMachine ? { machine: requestedMachine } : {}),
              },
              availableWorkers: summarizedWorkers,
            }),
          });
          if (candidates.length === 0) {
            return nonDispatched(
              `No matching Worker for ${requestedHarness ?? "auto"}${requestedMachine ? ` on ${requestedMachine}` : ""}`,
              "no_matching_worker",
            );
          }

          const onlineCandidates = candidates
            .filter((w) => w.online && w.routingReady)
            .sort((a, b) => a.harness.localeCompare(b.harness) || a.machineName.localeCompare(b.machineName));
          const fallbackOnline = onlineCandidates.length > 0
            ? onlineCandidates
            : candidates
              .filter((w) => w.online)
              .sort((a, b) => a.harness.localeCompare(b.harness) || a.machineName.localeCompare(b.machineName));
          if (fallbackOnline.length === 0) {
            return nonDispatched("Matching Worker machine(s) are currently offline", "workers_offline");
          }

          const selected = fallbackOnline[0]!;
          const duplicateMachineName = enabled.some(
            (w) => w.machineId !== selected.machineId && w.machineName.toLowerCase() === selected.machineName.toLowerCase(),
          );
          const pinnedMachine = requestedMachine
            ? (duplicateMachineName
              ? selected.machineId
              : (machineMentionValue(selected.machineId, selected.machineName) || selected.machineName || selected.machineId))
            : undefined;
          const spec = buildWorkerDispatchSpec({
            harness: selected.harness,
            // Only pin machine when explicitly requested; otherwise let Hub's joint scheduler pick the best online machine.
            ...(pinnedMachine ? { machine: pinnedMachine } : {}),
            ...(requestedModel ? { model: requestedModel } : {}),
            ...(requestedRepo ? { repo: requestedRepo } : {}),
            prompt,
          });
          if (typeof spec === "string") return toolFailure(spec, "invalid_args");

          const digest = (await sha256Hex(
            `${channelId}\0${ctx.sourceMessageId ?? ctx.authUser.id}\0${spec.declarationLine}\0${spec.prompt}`,
          )).slice(0, 24);
          const messageId = `xmatrix-dispatch:${digest}`;
          const commandId = `product:xmatrix-dispatch:${digest}`;
          const senderLabel = ctx.authUser.name || ctx.authUser.email || ctx.authUser.id;
          const alreadyExisted = await (ctx.workerDispatchPort?.messageExists ?? defaultDispatchMessageExists)(
            ctx.env,
            channelId,
            messageId,
            ctx.authUser.id,
          );
          const append = ctx.workerDispatchPort?.appendMessage ?? dispatchProductMessageAppend;
          const response = await append(ctx.env, channelId, {
            commandId,
            messageId,
            channelId,
            body: spec.body,
            // Top-level `launch: true` is read by `message-control-mutations.ts` to authorize durable summons.
            launch: true,
            ...(ctx.sourceMessageId ? { underMessageId: ctx.sourceMessageId } : {}),
            principal: { kind: "user", id: ctx.authUser.id },
            senderSnapshot: {
              identityId: `user:${ctx.authUser.id}`,
              kind: "user",
              userId: ctx.authUser.id,
              email: ctx.authUser.email,
              label: senderLabel,
              name: senderLabel,
            },
            residual: {
              appMetadata: {
                xmatrixAiWorkerDispatch: true,
                sourceTool: "dispatch_worker",
                targetHarness: spec.harness,
                ...(spec.machine ? { targetMachine: spec.machine } : {}),
                ...(reason ? { reason } : {}),
              },
              ...(ctx.sourceMessageId ? { replyToMessageId: ctx.sourceMessageId } : {}),
            },
          });
          if (!response.ok && response.status !== 409) {
            return toolFailure(`Worker handoff append failed (${response.status})`, "dispatch_append_failed");
          }
          const appendPayload = response.ok
            ? (await response.clone().json().catch(() => null)) as { reused?: unknown } | null
            : null;
          const reused = alreadyExisted || response.status === 409 || appendPayload?.reused === true;

          const launch = ctx.workerDispatchPort?.launchMessage ?? defaultLaunchDispatchedMessage;
          const launched = await launch({
            env: ctx.env,
            channelId,
            messageId,
            body: spec.body,
            actorUserId: ctx.authUser.id,
            declarationLine: spec.declarationLine,
            reused,
          });
          const deduplicated = reused || launched.alreadySettled === true;
          const dispatched = launched.launchedCount > 0;
          const rejected = launched.rejected ?? [];
          const summary = dispatched
            ? (deduplicated
              ? `Worker @${spec.harness} already dispatched for this request`
              : `Dispatched @${spec.harness}${spec.machine ? ` on ${spec.machine}` : ""}`)
            : rejected.length > 0
              ? `Worker launch for @${spec.harness} was rejected (${rejected.map((r) => r.code).join(", ")})`
              : `Worker launch for @${spec.harness} did not start a Run`;
          return {
            ok: true,
            summary,
            content: serializeResult({
              ok: true,
              dispatched,
              ...(deduplicated ? { deduplicated: true } : {}),
              channelId,
              messageId,
              harness: spec.harness,
              ...(spec.machine ? { machine: spec.machine } : {}),
              declarationLine: spec.declarationLine,
              launchedCount: launched.launchedCount,
              ...(launched.pendingCount ? { pendingCount: launched.pendingCount } : {}),
              ...(rejected.length > 0 ? { rejected } : {}),
            }),
          };
        }

        default:
          return toolFailure(`Unsupported tool \`${name}\``, "tool_not_allowed");
      }
    } catch (error) {
      const message = error instanceof Error && error.message
        ? error.message.slice(0, 240)
        : `Tool \`${name}\` failed`;
      return toolFailure(message);
    }
  };
}
