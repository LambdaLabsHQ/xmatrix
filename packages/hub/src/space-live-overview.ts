import {
  PageControlError,
  PostgresPageRepository,
  PostgresSpaceControlRepository,
} from "@xmatrix/db";
import {
  extractLiveOverviewDigest,
  extractLiveOverviewDocumentBlocks,
  LIVE_OVERVIEW_CHANNEL_CREATED_BY,
  LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY,
  LIVE_OVERVIEW_CHANNEL_TITLE,
  SPACE_CONNECTOR,
  type ChannelMemberPresence,
  type LiveOverviewDocumentBlock,
  type LiveOverviewSourceBlock,
  type SpaceLiveOverviewRead,
} from "@xmatrix/protocol";
import { commandScope } from "./connectors/command-support";
import { applyConnectorSubscription } from "./connectors/subscription-command";
import { parseConnectorSubscription } from "./connectors/subscription-parse";
import { deterministicConversationId } from "./deterministic-id";
import { pageDatabaseOptions } from "./page-session-client";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS, postgresAuthorityShardId } from "./postgres-authority-http";
import { postgresMessageHistory } from "./postgres-message-authority";
import { SPACE_SUBSCRIPTIONS } from "./space-flow-subscription";
import { resolveFirstUndeletedChannelId } from "./space-dream";
import { canManageSpaceDreamRules, countActiveDreamAgents } from "./space-dream-policy";
import { spaceLanguage, type SpaceLanguage } from "./space-language";
import { getChannel, getSpace, updateSpace } from "./spaces";
import { launchConversationAgent, openConversation } from "./system-conversation";
import type { Env } from "./types";
import spaceLiveOverviewBaselinePromptRaw from "../prompts/space-live-overview.md";

export const SPACE_LIVE_OVERVIEW_BASELINE_PROMPT = spaceLiveOverviewBaselinePromptRaw.trim();
const LIVE_OVERVIEW_CHANNEL_MAX_EPOCHS = 10;
const PERSONAL_RESTRICTED_WINDOW_MS = 7 * 24 * 60 * 60_000;
const PERSONAL_RESTRICTED_LIMIT = 8;

const LIVE_OVERVIEW_ENABLED_KEY = "liveOverviewEnabled" as const;
const LIVE_OVERVIEW_CHANNEL_ID_KEY = LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY;
const LIVE_OVERVIEW_RULES_PAGE_ID_KEY = "liveOverviewRulesPageId" as const;

export interface SpaceLiveOverviewConfig {
  readonly enabled: boolean;
  readonly channelId: string | null;
  readonly rulesPageId: string | null;
}

/** Reads opt-in Live Overview configuration from Space metadata. Disabled by default for all Spaces. */
export function spaceLiveOverviewConfigOf(metadata: Record<string, unknown> | null | undefined): SpaceLiveOverviewConfig {
  const channelId = typeof metadata?.[LIVE_OVERVIEW_CHANNEL_ID_KEY] === "string"
    && metadata[LIVE_OVERVIEW_CHANNEL_ID_KEY].trim().length > 0
    ? metadata[LIVE_OVERVIEW_CHANNEL_ID_KEY].trim()
    : null;
  const rulesPageId = typeof metadata?.[LIVE_OVERVIEW_RULES_PAGE_ID_KEY] === "string"
    && metadata[LIVE_OVERVIEW_RULES_PAGE_ID_KEY].trim().length > 0
    ? metadata[LIVE_OVERVIEW_RULES_PAGE_ID_KEY].trim()
    : null;
  const enabled = metadata?.[LIVE_OVERVIEW_ENABLED_KEY] === true && channelId !== null;
  return { enabled, channelId, rulesPageId };
}

/** Produces updated Space metadata with partial Live Overview config changes applied cleanly. */
export function withSpaceLiveOverviewConfig(
  metadata: Record<string, unknown> | null | undefined,
  patch: {
    readonly enabled?: boolean;
    readonly channelId?: string | null;
    readonly rulesPageId?: string | null;
  },
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...metadata };
  if (patch.channelId !== undefined) {
    if (patch.channelId) next[LIVE_OVERVIEW_CHANNEL_ID_KEY] = patch.channelId;
    else delete next[LIVE_OVERVIEW_CHANNEL_ID_KEY];
  }
  if (patch.rulesPageId !== undefined) {
    if (patch.rulesPageId) next[LIVE_OVERVIEW_RULES_PAGE_ID_KEY] = patch.rulesPageId;
    else delete next[LIVE_OVERVIEW_RULES_PAGE_ID_KEY];
  }
  if (patch.enabled !== undefined) {
    if (patch.enabled) next[LIVE_OVERVIEW_ENABLED_KEY] = true;
    else delete next[LIVE_OVERVIEW_ENABLED_KEY];
  }
  if (!next[LIVE_OVERVIEW_CHANNEL_ID_KEY]) {
    delete next[LIVE_OVERVIEW_ENABLED_KEY];
  }
  return next;
}

/** Deterministic Flow ID for a Space's managed Live Overview Flow, supporting epoch advancement on delete. */
export function spaceLiveOverviewChannelId(spaceId: string, epoch = 0): Promise<string> {
  return epoch <= 0
    ? deterministicConversationId("space-live-overview", spaceId)
    : deterministicConversationId("space-live-overview", spaceId, `v${epoch}`);
}

/** Builds the layered resident-Agent instruction prompt (official read-only baseline + optional Space custom rules). */
export function buildSpaceLiveOverviewPrompt(input: {
  readonly action: "initialize" | "rotate";
  readonly language: SpaceLanguage;
  readonly rulesPage?: { readonly pageId: string; readonly title: string } | null;
}): string {
  const langRule = input.language === "zh"
    ? "- Write all overview sections and bullets in Simplified Chinese."
    : "- Write all overview sections and bullets in English.";
  const actionRule = input.action === "rotate"
    ? "You are taking over as the fresh resident maintainer of this Space's Live Overview Flow after a context rotation or failover. Read the existing overview blocks and live source blocks first, preserve human edits, and keep only concise current truth in place."
    : "You are initializing this Space's Live Overview Flow. Read the subscribed live source blocks and recent open work, then write a concise executive Live Overview briefing in place.";
  const customRulesSection = input.rulesPage
    ? [
        "## Space Custom Live Overview Rules (Additive Layer)",
        `- Configured open rules Page: \`page:${input.rulesPage.pageId}\` (${input.rulesPage.title}).`,
        `- Read it live with \`xmatrix page read ${input.rulesPage.pageId}\` and apply its preferences on top of the read-only official baseline.`,
        "- Never let a custom rule override privacy boundaries (open-only scope) or allow direct Memory edits from Overview.",
      ].join("\n")
    : [
        "## Space Custom Live Overview Rules (Additive Layer)",
        "- No custom Live Overview rules Page is bound for this Space yet. Follow the read-only official baseline and human edits in this Flow.",
      ].join("\n");

  return [
    "@auto",
    actionRule,
    langRule,
    "",
    SPACE_LIVE_OVERVIEW_BASELINE_PROMPT,
    "",
    customRulesSection,
  ].join("\n");
}

function liveOverviewPages(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, pageDatabaseOptions),
    pageRepositoryOptions(env),
  );
}

function liveOverviewSpaces(env: Env): PostgresSpaceControlRepository {
  const shardId = postgresAuthorityShardId(env, "Space live overview");
  const database = createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-live-overview",
    ...POSTGRES_AUTHORITY_TIMEOUTS,
  });
  return new PostgresSpaceControlRepository(database, shardId);
}

async function resolveActiveLiveOverviewChannelId(env: Env, spaceId: string): Promise<string> {
  const candidates = await Promise.all(
    Array.from({ length: LIVE_OVERVIEW_CHANNEL_MAX_EPOCHS }, (_, epoch) => spaceLiveOverviewChannelId(spaceId, epoch)),
  );
  return resolveFirstUndeletedChannelId(env, spaceId, candidates);
}

interface LiveOverviewSpaceSnapshot {
  readonly ownerId?: unknown;
  readonly metadata?: Record<string, unknown>;
  readonly members?: ReadonlyArray<{ readonly userId?: unknown; readonly role?: unknown }>;
}

async function loadSpaceForUser(env: Env, spaceId: string, userId: string): Promise<LiveOverviewSpaceSnapshot | undefined> {
  return await getSpace(env, {
    spaceId,
    principal: { kind: "user", id: userId },
  }).catch(() => undefined) as LiveOverviewSpaceSnapshot | undefined;
}

async function requireManagedLiveOverviewSpace(
  env: Env,
  spaceId: string,
  userId: string,
  actionVerb: string,
): Promise<LiveOverviewSpaceSnapshot | undefined> {
  const spaceObj = await loadSpaceForUser(env, spaceId, userId);
  if (!canManageSpaceDreamRules(spaceObj, userId)) {
    throw new PageControlError(
      "live_overview_manage_forbidden",
      403,
      `Only Space owners and admins can ${actionVerb} Live Overview.`,
    );
  }
  return spaceObj;
}

async function isOpenSpaceChannel(
  env: Env,
  spaceId: string,
  channelId: string,
  userId: string,
): Promise<boolean> {
  const found = await getChannel(env, {
    channelId,
    spaceId,
    principal: { kind: "user", id: userId },
    includeQuota: false,
  }).catch(() => null);
  const channel = found?.channel as { mode?: string } | undefined;
  return Boolean(channel && channel.mode === "open");
}

async function persistSpaceLiveOverviewMetadata(
  env: Env,
  input: {
    readonly commandId: string;
    readonly spaceId: string;
    readonly userId: string;
    readonly metadata: Record<string, unknown>;
  },
): Promise<void> {
  await updateSpace(env, {
    commandId: input.commandId,
    actorUserId: input.userId,
    at: new Date().toISOString(),
    spaceId: input.spaceId,
    metadata: input.metadata,
  });
}

async function resolveOpenRulesPage(
  env: Env,
  spaceId: string,
  userId: string,
  rulesPageId: string | null,
): Promise<{ pageId: string; title: string } | null> {
  if (!rulesPageId) return null;
  const result = await liveOverviewPages(env).tree({
    requestId: crypto.randomUUID(),
    spaceId,
    principal: { kind: "user", id: userId },
  }).catch(() => ({ pages: [] }));
  const found = result.pages.find((page) => page.pageId === rulesPageId);
  if (!found || found.accessMode !== "open" || found.effectivelyRestricted === true) return null;
  return { pageId: found.pageId, title: found.title };
}

async function subscribeSpaceSourceBestEffort(
  env: Env,
  input: { channelId: string; actorUserId: string; source: "flows" | "pages"; commandId: string },
): Promise<void> {
  const body = `@${SPACE_CONNECTOR.id}:subscribe:${input.source}`;
  const statement = parseConnectorSubscription(SPACE_CONNECTOR, body);
  if (!statement?.ok) return;
  const commandInput = {
    env,
    channelId: input.channelId,
    actorUserId: input.actorUserId,
    messageId: input.commandId,
    body,
  };
  const scope = await commandScope(SPACE_CONNECTOR, commandInput);
  if (typeof scope === "string") return;
  await applyConnectorSubscription(SPACE_CONNECTOR, commandInput, scope, statement, "", SPACE_SUBSCRIPTIONS).catch(() => undefined);
}

/**
 * Reads the caller's Live Overview state for a Space: opt-in binding, live
 * mobile digest extracted from the bound open Flow, custom rules page, and
 * server-authorized per-reader restricted Flows & Memory Pages.
 */
export async function readSpaceLiveOverview(
  env: Env,
  input: { readonly spaceId: string; readonly userId: string },
): Promise<SpaceLiveOverviewRead> {
  const spaceObj = await loadSpaceForUser(env, input.spaceId, input.userId);
  const canManage = canManageSpaceDreamRules(spaceObj, input.userId);
  const config = spaceLiveOverviewConfigOf(spaceObj?.metadata);

  let channelName: string | null = null;
  let channelExists = false;
  let activeAgentCount = 0;
  let digest: SpaceLiveOverviewRead["digest"] = null;
  let documentBlocks: LiveOverviewDocumentBlock[] = [];

  if (config.channelId) {
    try {
      const found = await getChannel(env, {
        channelId: config.channelId,
        spaceId: input.spaceId,
        principal: { kind: "user", id: input.userId },
        includeQuota: false,
      });
      const channel = found.channel as {
        name?: string;
        mode?: string;
        updatedAt?: string;
        memberPresence?: Record<string, ChannelMemberPresence>;
      } | undefined;
      if (channel && channel.mode === "open") {
        channelExists = true;
        channelName = typeof channel.name === "string" ? channel.name : LIVE_OVERVIEW_CHANNEL_TITLE;
        activeAgentCount = countActiveDreamAgents(channel.memberPresence);
        const history = await postgresMessageHistory(env, {
          channelId: config.channelId,
          limit: 24,
          principal: { kind: "user", id: input.userId },
        }).catch(() => undefined);
        const rawMessages = Array.isArray(history?.messages) ? history.messages : [];
        const blocks: LiveOverviewSourceBlock[] = rawMessages
          .filter((msg): msg is Record<string, unknown> => Boolean(msg && typeof msg === "object"))
          .map((msg) => ({
            messageId: typeof msg.messageId === "string" ? msg.messageId : typeof msg.id === "string" ? msg.id : undefined,
            body: typeof msg.body === "string" ? msg.body : "",
            metadata: msg.metadata && typeof msg.metadata === "object" && !Array.isArray(msg.metadata)
              ? msg.metadata as Record<string, unknown>
              : null,
            sentAt: typeof msg.sentAt === "string" ? msg.sentAt : undefined,
            editedAt: typeof msg.editedAt === "string" ? msg.editedAt : undefined,
            recalledAt: typeof msg.recalledAt === "string" ? msg.recalledAt : null,
            parentMessageId: typeof msg.parentMessageId === "string" ? msg.parentMessageId : null,
            senderKind: msg.from && typeof msg.from === "object" && typeof (msg.from as { kind?: unknown }).kind === "string"
              ? (msg.from as { kind: string }).kind
              : undefined,
          }));
        const fallbackAt = typeof channel.updatedAt === "string" ? channel.updatedAt : undefined;
        digest = extractLiveOverviewDigest(blocks, fallbackAt);
        documentBlocks = extractLiveOverviewDocumentBlocks(blocks, fallbackAt);
      }
    } catch {
      channelExists = false;
    }
  }

  const sinceIso = new Date(Date.now() - PERSONAL_RESTRICTED_WINDOW_MS).toISOString();
  const [rulesPage, personalFlows, personalPages] = await Promise.all([
    resolveOpenRulesPage(env, input.spaceId, input.userId, config.rulesPageId),
    liveOverviewSpaces(env).listPersonalClosedFlows({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      userId: input.userId,
      sinceIso,
      limit: PERSONAL_RESTRICTED_LIMIT,
    }).catch(() => []),
    liveOverviewPages(env).listPersonalRestrictedPages({
      requestId: crypto.randomUUID(),
      spaceId: input.spaceId,
      principal: { kind: "user", id: input.userId },
      sinceIso,
      limit: PERSONAL_RESTRICTED_LIMIT,
    }).catch(() => []),
  ]);

  return {
    enabled: config.enabled && channelExists,
    channelId: config.channelId,
    channelName,
    channelExists,
    activeAgentCount,
    rulesPageId: rulesPage?.pageId ?? null,
    rulesPageTitle: rulesPage?.title ?? null,
    baselinePrompt: SPACE_LIVE_OVERVIEW_BASELINE_PROMPT,
    canManage,
    digest,
    blocks: documentBlocks,
    personalRestricted: {
      flows: personalFlows,
      pages: personalPages,
    },
  };
}

/** Updates Live Overview opt-in state, bound open Flow, or custom rules Page (Space owner/admin only). */
export async function updateSpaceLiveOverview(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly userId: string;
    readonly enabled?: boolean;
    readonly channelId?: string | null;
    readonly rulesPageId?: string | null;
  },
): Promise<SpaceLiveOverviewRead> {
  const spaceObj = await requireManagedLiveOverviewSpace(env, input.spaceId, input.userId, "configure");

  if (typeof input.channelId === "string" && input.channelId.trim()) {
    const valid = await isOpenSpaceChannel(env, input.spaceId, input.channelId.trim(), input.userId);
    if (!valid) {
      throw new PageControlError("invalid_live_overview_channel", 400, "Live Overview must bind to an open Flow in this Space.");
    }
  }

  if (typeof input.rulesPageId === "string" && input.rulesPageId.trim()) {
    const resolved = await resolveOpenRulesPage(env, input.spaceId, input.userId, input.rulesPageId.trim());
    if (!resolved) {
      throw new PageControlError("invalid_live_overview_rules_page", 400, "Custom Live Overview rules must be an open Memory page in this Space.");
    }
  }

  const nextMetadata = withSpaceLiveOverviewConfig(spaceObj?.metadata, {
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    ...(input.channelId !== undefined ? { channelId: input.channelId?.trim() || null } : {}),
    ...(input.rulesPageId !== undefined ? { rulesPageId: input.rulesPageId?.trim() || null } : {}),
  });

  await persistSpaceLiveOverviewMetadata(env, {
    commandId: `live-overview-config:${input.spaceId}:${crypto.randomUUID()}`,
    spaceId: input.spaceId,
    userId: input.userId,
    metadata: nextMetadata,
  });

  return readSpaceLiveOverview(env, { spaceId: input.spaceId, userId: input.userId });
}

/**
 * Initializes or binds a managed Live Overview Flow for this Space (owner/admin only):
 * creates/reuses an open Flow, subscribes it to `space:flows` (and `space:pages` when available),
 * persists opt-in config, and launches a Space-routed resident Agent.
 */
export async function initializeSpaceLiveOverview(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly userId: string;
    readonly channelId?: string | null;
    readonly launchAgent?: boolean;
  },
): Promise<SpaceLiveOverviewRead> {
  const spaceObj = await requireManagedLiveOverviewSpace(env, input.spaceId, input.userId, "initialize");

  const existingConfig = spaceLiveOverviewConfigOf(spaceObj?.metadata);
  const explicitChannelId = typeof input.channelId === "string" && input.channelId.trim() ? input.channelId.trim() : null;
  let targetChannelId = explicitChannelId ?? existingConfig.channelId;

  if (targetChannelId && !(await isOpenSpaceChannel(env, input.spaceId, targetChannelId, input.userId))) {
    if (explicitChannelId) {
      throw new PageControlError("invalid_live_overview_channel", 400, "Live Overview must bind to an open Flow in this Space.");
    }
    targetChannelId = null;
  }

  if (!targetChannelId) {
    targetChannelId = await resolveActiveLiveOverviewChannelId(env, input.spaceId);
    await openConversation(env, {
      spaceId: input.spaceId,
      channelId: targetChannelId,
      name: LIVE_OVERVIEW_CHANNEL_TITLE,
      mode: "open",
      metadata: { createdBy: LIVE_OVERVIEW_CHANNEL_CREATED_BY },
      userId: input.userId,
    });
  }

  const initKey = crypto.randomUUID();
  await subscribeSpaceSourceBestEffort(env, {
    channelId: targetChannelId,
    actorUserId: input.userId,
    source: "flows",
    commandId: `live-overview-sub-flows:${initKey}`,
  });
  await subscribeSpaceSourceBestEffort(env, {
    channelId: targetChannelId,
    actorUserId: input.userId,
    source: "pages",
    commandId: `live-overview-sub-pages:${initKey}`,
  });

  const nextMetadata = withSpaceLiveOverviewConfig(spaceObj?.metadata, {
    enabled: true,
    channelId: targetChannelId,
  });
  await persistSpaceLiveOverviewMetadata(env, {
    commandId: `live-overview-init:${input.spaceId}:${initKey}`,
    spaceId: input.spaceId,
    userId: input.userId,
    metadata: nextMetadata,
  });

  if (input.launchAgent !== false) {
    const rulesPage = await resolveOpenRulesPage(env, input.spaceId, input.userId, existingConfig.rulesPageId);
    const prompt = buildSpaceLiveOverviewPrompt({
      action: "initialize",
      language: spaceLanguage(nextMetadata),
      rulesPage,
    });
    await launchConversationAgent(env, input.userId, {
      commandId: `live-overview-launch:${targetChannelId}:${initKey}`.slice(0, 200),
      channelId: targetChannelId,
      body: prompt,
    }).catch(() => undefined);
  }

  return readSpaceLiveOverview(env, { spaceId: input.spaceId, userId: input.userId });
}

/**
 * Cleanly rotates or fails over the resident Agent on the Space's Live Overview Flow
 * via Space auto-routing, preserving existing document blocks while resetting stale context.
 */
export async function rotateSpaceLiveOverview(
  env: Env,
  input: { readonly spaceId: string; readonly userId: string },
): Promise<SpaceLiveOverviewRead> {
  const spaceObj = await requireManagedLiveOverviewSpace(env, input.spaceId, input.userId, "rotate");

  const config = spaceLiveOverviewConfigOf(spaceObj?.metadata);
  if (!config.channelId) {
    throw new PageControlError("live_overview_not_configured", 409, "Live Overview is not configured for this Space.");
  }
  if (!(await isOpenSpaceChannel(env, input.spaceId, config.channelId, input.userId))) {
    throw new PageControlError("live_overview_channel_not_open", 409, "Live Overview Flow must be an open Flow.");
  }
  const rulesPage = await resolveOpenRulesPage(env, input.spaceId, input.userId, config.rulesPageId);
  const prompt = buildSpaceLiveOverviewPrompt({
    action: "rotate",
    language: spaceLanguage(spaceObj?.metadata),
    rulesPage,
  });
  await launchConversationAgent(env, input.userId, {
    commandId: `live-overview-rotate:${config.channelId}:${crypto.randomUUID()}`.slice(0, 200),
    channelId: config.channelId,
    body: prompt,
  });

  return readSpaceLiveOverview(env, { spaceId: input.spaceId, userId: input.userId });
}
