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
import {
  DOC_AI_TOOL_NAMES,
  MAX_SETTINGS_PER_CARD,
  pageOutline,
  pageSection,
  parseHarnessInventory,
  replacePageSection,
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
import { pageRepository, sessionCall, sessionPrincipal } from "./page-session-client";
import { readDocumentExcerpt } from "./channel-document-window";
import { dispatchProductMessageAppend } from "./product-message-append";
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

export interface DocAiToolContext {
  readonly env: Env;
  readonly spaceId: string;
  readonly authUser: AuthUser;
  readonly activeChannelId?: string;
  readonly allowedToolNames?: ReadonlySet<string>;
  /** Optional settings-card collaborators for deterministic testing (defaults to real Hub authorities). */
  readonly settingsCardPort?: {
    readonly channelInSpace?: (env: Env, spaceId: string, channelId: string) => Promise<boolean>;
    readonly domains?: SettingDomainResolvers;
    readonly append?: typeof appendHubCard;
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
          const [daemons, regPage, connections, pageTree] = await Promise.all([
            listOwnerMachineDaemons(machineRepository(ctx.env), ctx.authUser.id).catch(() => []),
            listAgentRegistrations(ctx.env, { actorUserId: ctx.authUser.id, spaceId: ctx.spaceId, limit: 100 })
              .catch(() => ({ registrations: [] as AgentRegistrationSummary[] })),
            listAppConnections(ctx.env, { spaceId: ctx.spaceId, actorUserId: ctx.authUser.id }).catch(() => []),
            pageRepository(ctx.env).tree({
              requestId: crypto.randomUUID(),
              spaceId: ctx.spaceId,
              principal,
            }).catch(() => ({ pages: [] })),
          ]);
          const machines = daemons.map((daemon) => {
            const metadata = daemon.metadata as Record<string, unknown> | undefined;
            const harnesses = (parseHarnessInventory(metadata?.harnesses)?.items ?? []).map((item) => ({
              id: item.id,
              login: item.login,
            }));
            return {
              machineId: daemon.machineId,
              name: daemon.name ?? daemon.machineId,
              online: daemon.status === "online",
              harnesses,
            };
          });
          const agents = (regPage.registrations as AgentRegistrationSummary[]).map((reg) => ({
            displayName: reg.displayName,
            harness: reg.key.harness,
            machineId: reg.key.machineId,
            state: reg.state,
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
