import { expect, type Locator, type Page } from "@playwright/test";
import { agentAccessGrant, agentAccessModes, agentPresetById } from "@xmatrix/protocol";

import {
  CREATED_CHANNEL_ID,
  fixtureChannelCatalog,
  fixtureChannelCreate,
  fixtureJson,
  fixtureFaces,
  fixtureRequestBodies,
  fixtureRequests,
  fixtureRule,
  installApiFixtures,
  releaseFixture,
  requestedBeforeSequences,
} from "./in-page-api-fixtures";

/* Re-exported so a spec needs one import for both the workspace fixtures and
   the rules it layers on top of them. */
export {
  fixtureChannelCatalog,
  fixtureJson,
  fixtureRequestBodies,
  fixtureRequests,
  fixtureRule,
  installApiFixtures,
  releaseFixture,
  requestedBeforeSequences,
};

export const E2E_NOW = "2026-07-01T00:00:00.000Z";

export const AGENT_ENVIRONMENT_QUERY = "**/api/xmatrix/agent-environments/query";
/** The Hub's answer for a harness whose owner has not confirmed its access on
 * the machine: the grant and modes of the real preset, as the Hub resolves them. */
export function unconfirmedAccess(harness: string) {
  const preset = agentPresetById(harness);
  return { version: 0, environment: null, fullAccess: agentAccessGrant(preset, "full"), accessModes: agentAccessModes(preset) };
}
/** Several harnesses asked about in one go, answered in the order they are read. */
export function fixtureUnconfirmedAccessEach(page: Page, harnesses: string[]): Promise<void> {
  return fixtureRule(page, { id: "environment", pattern: AGENT_ENVIRONMENT_QUERY, method: "POST",
    responder: { kind: "sequence", responses: harnesses.map((harness) => ({ json: unconfirmedAccess(harness) })) } });
}
/** One harness is asked about per fixture; a later call answers for the next. */
export function fixtureUnconfirmedAccess(page: Page, harness: string): Promise<void> {
  return fixtureJson(page, "environment", AGENT_ENVIRONMENT_QUERY, unconfirmedAccess(harness), { method: "POST" });
}

export type WorkspaceStubFixtures = {
  /** People's and Agent Instances' pictures, keyed `user:<id>` / `agent:<instanceId>`, as the faces read answers them. */
  faces?: Record<string, string>;
  spaces?: unknown[];
  channels?: unknown[];
  /** The Space's Agent registrations; each Agent a composer can start. */
  registrations?: Array<{ key: { spaceId: string; ownerUserId: string; machineId: string; harness: string };
    displayName?: string; machineName?: string; models?: string[];
    modelCatalog?: Array<{ model: string; efforts: Array<{ value: string }> }>; live?: unknown }>;
  workspaces?: unknown[];
  /**
   * What the Channel's Space authorizes. Registered directories are a separate
   * fact: they reach the picker only through this answer, and only for their
   * own owner, so a spec that wants repo rows must say which repos.
   */
  launchTargets?: {
    repos?: Array<{ value: string; private?: boolean }>;
    repoStatus?: "authorized" | "not-connected" | "unavailable";
    repoStatusDetail?: string;
    workspaces?: unknown[];
  };
  machineDaemons?: unknown[];
  channelViewPreference?: {
    version?: number;
    childViews?: Record<string, string>;
    pinnedChannelIds?: string[];
  };
};

/* One phone context for every mobile spec, so "what mobile means" is decided
   in one place instead of drifting per file. Below the md breakpoint, which is
   what makes the desktop sidebar collapse. */
export const E2E_MOBILE_CONTEXT = {
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
  viewport: { height: 852, width: 393 },
};

/** The ordinary desktop viewport used by sidebar presentation specs. */
export const E2E_DESKTOP_CONTEXT = {
  viewport: { height: 900, width: 1280 },
  deviceScaleFactor: 1,
  hasTouch: false,
  isMobile: false,
};

export const E2E_SPACE = {
  id: "space-personal",
  name: "Personal",
  ownerId: "e2e-user",
  members: [
    { userId: "e2e-user", email: "e2e@xmatrix.test", name: "E2E Tester", role: "owner", joinedAt: E2E_NOW },
  ],
  metadata: {},
  createdAt: E2E_NOW,
  updatedAt: E2E_NOW,
};

export type HumanSocketFrame = { type?: string; channelId?: string; requestId?: string };

/**
 * Routes the Human socket: answers human_connect as the E2E user and hands
 * every frame to `onFrame` with a reply function and the 1-based connection
 * number. Frames it does not answer (ping included) go unanswered, which is
 * how a spec stands in for a socket the OS dropped.
 */
export async function routeHumanSocket(
  page: Page,
  onFrame: (frame: HumanSocketFrame, reply: (message: unknown) => void, connection: number) => void = (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
  },
) {
  let connections = 0;
  let latestReply: ((message: unknown) => void) | undefined;
  await page.routeWebSocket("**/ws/humans*", (socket) => {
    const connection = ++connections;
    const reply = (message: unknown) => socket.send(JSON.stringify(message));
    latestReply = reply;
    socket.onMessage((raw) => {
      const frame = JSON.parse(String(raw)) as HumanSocketFrame;
      if (frame.type === "human_connect") reply({
        type: "human_connected", requestId: frame.requestId,
        user: { id: "e2e-user", email: "e2e@xmatrix.test", name: "E2E Tester" },
      });
      onFrame(frame, reply, connection);
    });
  });
  return { connections: () => connections, send(message: unknown) {
    if (!latestReply) throw new Error("Human socket is not connected");
    latestReply(message);
  } };
}

/**
 * Routes the Human socket so a test can say what the Hub says when a
 * Channel's launches, stops, continuations, executions or launch choices move:
 * the chips re-read their records then, and only then. Nothing polls.
 */
export async function routeInvocationPush(page: Page, channelId = "channel-general") {
  const sockets: Array<(message: unknown) => void> = [];
  await routeHumanSocket(page, (frame, reply) => { if (frame.type === "human_connect") sockets.push(reply); });
  return async () => {
    await expect.poll(() => sockets.length).toBeGreaterThan(0);
    for (const send of sockets) send({ type: "observable_event", event: { id: `invocations-${Date.now()}`,
      type: "channel_invocations_changed", channelId, workspaceUserId: "system:xmatrix",
      timestamp: new Date().toISOString(), metadata: {} } });
  };
}

/** Enabled, routing-ready registrations of these harnesses on one machine, as the Space's catalog lists them. */
export function harnessRegistrations(harnesses: readonly string[]) {
  return harnesses.map((harness) => ({
    key: { spaceId: E2E_SPACE.id, ownerUserId: "owner", machineId: "machine", harness },
    displayName: harness, ownerName: "Owner", machineName: "Workstation", version: 1, state: "enabled",
    models: [], routingReady: true, canManageOwnerGrant: false, canConfigureSpace: false, canRemoveFromSpace: false,
  }));
}

export const E2E_CHANNEL = {
  id: "channel-general",
  spaceId: E2E_SPACE.id,
  name: "general",
  mode: "open",
  metadata: {},
  createdBy: "e2e-user",
  createdAt: E2E_NOW,
  updatedAt: E2E_NOW,
};

export const E2E_USER_SENDER = {
  kind: "user",
  label: "E2E Tester",
  userId: "e2e-user",
  email: "e2e@xmatrix.test",
};

/* Shared workspace bootstrap for shell e2e specs. Later route registrations
   win, so the catch-all goes first. Every workspace bootstrap fetch reads its
   payload defensively (data.x || []), which makes the empty-object fallback
   safe for events/projects. */
export async function openWorkspaceWithStubs(
  page: Page,
  fixtures: WorkspaceStubFixtures = {}
) {
  await installWorkspaceStubs(page, fixtures);
  // Nothing opens a Channel the reader did not ask for, so a desktop opens the
  // Space's first Channel by its address, as a reader picking it would. A
  // phone starts from the list.
  const channel = openedChannel(fixtures);
  const desktop = (page.viewportSize()?.width ?? 1280) >= 768;
  // domcontentloaded is enough: assertions wait on UI. Avoids paying full
  // window "load" (fonts/secondary assets) on every bootstrap navigation.
  await page.goto(desktop && channel
    ? `/app/${encodeURIComponent(channel.spaceId)}/channels/${encodeURIComponent(`${channel.name}--${channel.id}`)}`
    : "/app", { waitUntil: "domcontentloaded" });
}

/** The Channel a desktop reader opens first: the first one in the first Space. */
function openedChannel(fixtures: WorkspaceStubFixtures): { id: string; spaceId: string; name: string } | null {
  const channels = (fixtures.channels ?? []) as Array<{ id?: string; spaceId?: string; name?: string }>;
  const spaceId = (fixtures.spaces?.[0] as { id?: string } | undefined)?.id;
  const channel = channels.find((item) => item.spaceId === spaceId) ?? channels[0];
  return channel?.id && channel.spaceId ? { id: channel.id, spaceId: channel.spaceId, name: channel.name ?? "" } : null;
}

/** A new conversation's create and first-message endpoints, answering as this Channel;
    read back as "conversation-create" and "conversation-first-message". */
export async function fixtureConversationCreate(page: Page, channel: Record<string, unknown>) {
  await fixtureChannelCreate(page, "conversation-create", channel);
  await fixtureJson(page, "conversation-first-message",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"), { message: { messageId: "m-1" } }, { method: "POST" });
}

/** Opens the app and starts a new conversation with the conversation list's +; returns the draft. */
export async function startNewConversation(page: Page) {
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.locator(".app-sidebar .app-list-create").click();
  return page.getByTestId("new-conversation");
}

export async function startMobileNewConversation(page: Page) {
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Flow" }).tap();
  await page.getByRole("button", { name: "New flow" }).tap();
  return page.getByTestId("new-conversation");
}

/** The workspace fixtures plus a page tree of these titles, each at the root, in order. */
export async function installPageTreeStubs(page: Page, titles: string[]) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: titles.map((title, index) => ({
      pageId: `p-${title.toLowerCase()}`, parentPageId: null, title, position: String.fromCharCode(86 + index),
      accessMode: "open", headRevision: 1, agentSuggestOnly: false, canEdit: true, updatedAt: E2E_NOW,
    })),
  });
}

/**
 * A Space's own resources, answered as an empty Space on a Hub without plans
 * does. A Space-list stub (`**\/api/xmatrix/spaces**`) or the `{}` catch-all
 * also matches these paths, and its body is not the shape their readers
 * expect, so register this after either. A spec that needs pages, links or
 * billing registers its own after this.
 */
export async function fixtureSpaceResources(page: Page) {
  await fixtureJson(page, "space-billing", /\/api\/xmatrix\/spaces\/[^/]+\/billing$/u, { error: "not found" },
    { status: 404 });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [] });
  await fixtureJson(page, "page-document", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/?]+(?:\?.*)?$/u,
    { error: "not found" }, { status: 404, method: "GET" });
  // The Overview with nothing in it: no results, nothing handled, and no request waiting on the reader.
  await fixtureJson(page, "page-overview", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview$/u,
    { seenAt: null, results: [], handled: [] }, { method: "GET" });
  await fixtureJson(page, "waiting-requests", /\/api\/xmatrix\/spaces\/[^/]+\/norn-requests$/u, { requests: [] });
  await fixtureJson(page, "page-briefing", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/briefing$/u, { state: "none" },
    { method: "POST" });
  await fixtureJson(page, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links(?:\?.*)?$/u, { links: [] },
    { method: "GET" });
  await fixtureJson(page, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, { pages: [] });
  await fixtureJson(page, "page-migration", /\/api\/xmatrix\/spaces\/[^/]+\/page-migration$/u,
    { state: "none", version: 0, drafter: null, draft: { pages: [] }, sources: [], report: null }, { method: "GET" });
  await fixtureJson(page, "channel-transfers", /\/api\/xmatrix\/spaces\/[^/]+\/channel-transfers(?:\?.*)?$/, { proposals: [] });
}

/**
 * The workspace fixture set without any navigation, for callers that open a
 * specific route themselves. Rules are registered in the same order the old
 * `page.route` stack used, and the in-page layer keeps the same
 * last-registered-wins precedence, so behaviour is unchanged.
 */
export async function installWorkspaceStubs(
  page: Page,
  fixtures: WorkspaceStubFixtures = {}
) {
  await installApiFixtures(page);
  await fixtureJson(page, "api-catch-all", "**/api/xmatrix/**", {});
  // A search the test did not set up finds nothing, as the Hub answers it: an
  // empty page, which the catch-all's `{}` is not.
  await fixtureJson(page, "message-search", "**/api/xmatrix/messages/search?**", { results: [], execution: "proven" });
  // A paused search may ask for a rerank after its message results appear.
  // The Hub always returns a results array; the generic `{}` would crash the
  // picker only when that response wins the race with closing it.
  await fixtureJson(page, "search-rerank", "**/api/xmatrix/search/rerank", { results: [], best: null });
  await fixtureJson(page, "client-compatibility", /\/api\/(?:xmatrix\/)?client-compatibility(?:\?.*)?$/, {
    compatible: true,
    code: "compatible",
    protocolVersion: 2,
    upgradeUrl: "https://xmatrix.page/download",
  });
  await fixtureJson(page, "workspaces", /\/api\/xmatrix\/workspaces(?:\?.*)?$/, {
    workspaces: fixtures.workspaces ?? [],
  });
  await fixtureJson(page, "machine-daemons", /\/api\/xmatrix\/machine-daemons(?:\?.*)?$/, {
    daemons: fixtures.machineDaemons ?? [],
  });
  for (const daemon of (fixtures.machineDaemons ?? []) as Record<string, unknown>[]) {
    if (typeof daemon.machineId !== "string") continue;
    await fixtureJson(page, `machine-name-${daemon.machineId}`, `**/api/xmatrix/machines/${encodeURIComponent(daemon.machineId)}/name`,
      { machineId: daemon.machineId, name: daemon.machineName ?? null }, { method: "GET" });
  }
  const channels = (fixtures.channels ?? []) as Record<string, unknown>[];
  await fixtureJson(page, "channels", /\/api\/xmatrix\/channels(?:\?.*)?$/, { channels });
  await fixtureChannelCatalog(page, "channel-catalog", channels);
  await fixtureJson(page, "channel-history", "**/api/xmatrix/channels/*/history**", {
    messages: [],
    hasMore: false,
  });
  for (const channel of channels) {
    if (typeof channel.id !== "string") continue;
    // A verified empty cursor trail still names its Space. The catch-all {}
    // leaves the opening context incomplete on every return to this Channel.
    if (typeof channel.spaceId === "string") {
      await fixtureJson(page, `channel-trail-${channel.id}`,
        `**/api/xmatrix/channels/${encodeURIComponent(channel.id)}/memory-cursor-trail**`,
        { spaceId: channel.spaceId, entries: [] }, { method: "GET" });
    }
    if (!channel.contentAuthority) continue;
    await fixtureJson(
      page,
      `channel-page-edits-${channel.id}`,
      `**/api/xmatrix/channels/${encodeURIComponent(channel.id)}/page-edits/query`,
      { edits: [], contentAuthority: channel.contentAuthority },
      { method: "POST" },
    );
  }
  await fixtureJson(page, "spaces", "**/api/xmatrix/spaces**", {
    spaces: fixtures.spaces ?? [],
  });
  await fixtureSpaceResources(page);
  await fixtureFaces(page, fixtures.faces);
  const registrations = (fixtures.registrations ?? []).map((registration) => ({
    displayName: registration.key.harness, ownerName: "Owner", machineName: registration.key.machineId,
    version: 1, state: "enabled", models: [], routingReady: true, canManageOwnerGrant: false,
    canConfigureSpace: false, canRemoveFromSpace: false, ...registration }));
  const harnesses = [...new Set(registrations.map((registration) => registration.key.harness))];
  await fixtureJson(page, "registration-catalog", "**/api/xmatrix/spaces/*/agent-registrations", {
    registrations,
    capabilities: harnesses.map((harness) => {
      const locations = registrations.filter((registration) => registration.key.harness === harness);
      return { harness, models: [...new Set(locations.flatMap((location) => location.models))], locations };
    }),
  });
  await fixtureJson(page, "registration-query", "**/api/xmatrix/spaces/*/agent-registrations/query", {
    key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "machine-default", harness: "codex" },
    displayName: "", version: 1, canManageOwnerGrant: false, canConfigureSpace: false, canRemoveFromSpace: false,
    configuration: { workspaceReferences: [] },
  }, { method: "POST" });
  await fixtureRule(page, {
    id: "launch-targets",
    pattern: "**/api/xmatrix/spaces/*/launch-targets**",
    responder: {
      kind: "launchTargets",
      repos: fixtures.launchTargets?.repos ?? [],
      ...(fixtures.launchTargets?.repoStatus
        ? { repoStatus: fixtures.launchTargets.repoStatus }
        : {}),
      ...(fixtures.launchTargets?.repoStatusDetail
        ? { repoStatusDetail: fixtures.launchTargets.repoStatusDetail }
        : {}),
      workspaces: (fixtures.launchTargets?.workspaces ?? fixtures.workspaces ?? []) as Array<
        Record<string, unknown>
      >,
    },
  });

  await fixtureRule(page, {
    id: "channel-view-preference",
    pattern: "**/api/xmatrix/spaces/*/channel-view-preference**",
    responder: {
      kind: "channelViewPreference",
      preference: {
        spaceId: String(
          (fixtures.spaces?.[0] as { id?: unknown } | undefined)?.id || E2E_SPACE.id
        ),
        version: fixtures.channelViewPreference?.version ?? 1,
        childViews: fixtures.channelViewPreference?.childViews ?? {},
        // Pins are part of the same CAS row as child views. Omitting this
        // field from a PATCH echo is read as `[]` and wipes the optimistic pin.
        pinnedChannelIds: fixtures.channelViewPreference?.pinnedChannelIds ?? [],
      },
    },
  });
}

export async function openGeneralChannelWithHistory(
  page: Page,
  channel: unknown,
  messages: unknown[],
  additionalChannels: unknown[] = [],
) {
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE], channels: [channel, ...additionalChannels],
  });
  await fixtureJson(
    page,
    "channel-general-history",
    "**/api/xmatrix/channels/channel-general/history**",
    {
      messages,
      hasMore: false,
      // One snapshot backs the catalog, history and page edits. A versioned
      // channel cannot admit an opening frame from unversioned history.
      ...(channel && typeof channel === "object" && "contentAuthority" in channel
        ? { contentAuthority: channel.contentAuthority } : {}),
    }
  );
  // One navigation: the fixtures are already in place, so there is nothing to
  // gain from loading /app first and immediately leaving it.
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", {
    waitUntil: "domcontentloaded",
  });
}

/* A phone's screen change has landed: a conversation and its channel list have
   finished trading places, and a dock tab's bar has finished sliding in with
   its page. Layout read during either is a frame of the motion. */
export async function screenChangeLanded(page: Page): Promise<void> {
  await expect(page.locator("[data-list-transition], .app-dock-tab-slide-outgoing, .app-dock-tab-slide-incoming")).toHaveCount(0);
  // More's child views have no sliding bar copy; their track still moves.
  await expect.poll(() => page.locator(".app-mobile-dock-track").evaluateAll(tracks =>
    tracks.every(track => track.getAnimations().every(animation => !animation.pending && animation.playState !== "running"))))
    .toBe(true);
}

/* A conversation opens on a plain tail of its rows and the virtual list takes
   over a moment later. A spec that sends, or counts renders, from the first
   quarter second waits for that, as a reader's hands do. Call it once the
   conversation's rows are on screen. */
export async function conversationOpened(page: Page): Promise<void> {
  await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0);
}

/* Keyset history stub shared by every spec that needs more than one page:
   `beforeSequence` is exclusive, so a request for S returns the newest page of
   messages older than S. Each requested cursor is recorded so a spec can assert
   which page (or seek) the app actually asked for. */
export const CHANNEL_HISTORY_PAGES_RULE = "channel-general-history-pages";

export async function routeChannelHistoryPages(
  page: Page,
  history: ReadonlyArray<{ sequence: number }>,
) {
  await fixtureRule(page, {
    id: CHANNEL_HISTORY_PAGES_RULE,
    pattern: "**/api/xmatrix/channels/channel-general/history**",
    responder: { kind: "pagedHistory", messages: history },
  });
}

/**
 * A server whose first page is short but still reports `hasMore`. Proves the
 * client follows the server's continuation cursor rather than counting the rows
 * it happened to receive.
 */
export async function sparseHeadChannelHistory(
  page: Page,
  history: ReadonlyArray<{ sequence: number }>,
  firstPage: ReadonlyArray<{ sequence: number }>,
) {
  await fixtureRule(page, {
    id: CHANNEL_HISTORY_PAGES_RULE,
    pattern: "**/api/xmatrix/channels/channel-general/history**",
    responder: { kind: "pagedHistory", mode: "sparse-head", messages: history, firstPage },
  });
}

/**
 * The `beforeSequence` cursors the app asked this channel's history for. Reads
 * the in-page request log, so it is a promise where the old Node-side array was
 * synchronous — poll it rather than reading it once.
 */
export async function requestedHistoryCursors(page: Page) {
  return requestedBeforeSequences(page, CHANNEL_HISTORY_PAGES_RULE);
}

/* A long, uniform channel history. Long on purpose: the first page is only a
   small tail of it, which is what makes paging and jumping observable at all. */
export function channelHistoryFixture(count: number, idPrefix: string) {
  return Array.from({ length: count }, (_, index) => ({
    messageId: `${idPrefix}-${index + 1}`,
    channelId: E2E_CHANNEL.id,
    sequence: index + 1,
    body: `Message ${index + 1}. ${"Channel history content. ".repeat(2)}`,
    sentAt: new Date(Date.parse(E2E_NOW) + index * 1_000).toISOString(),
    from: E2E_USER_SENDER,
  }));
}

/* Open #general against a keyset-paged history. Which pages - or seeks - the
   app asked for is read back with `requestedHistoryCursors(page)`. */
export async function openGeneralChannelWithPagedHistory(
  page: Page,
  history: ReadonlyArray<{ sequence: number }>,
): Promise<void> {
  const channel = {
    ...E2E_CHANNEL,
    messageCount: history.length,
    lastMessageSequence: history.length,
    updatedAt: E2E_NOW,
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await routeChannelHistoryPages(page, history);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", {
    waitUntil: "domcontentloaded",
  });
}

/** Registration identity shared by Codex presence fixtures. */
export const FIXTURE_AGENT_REGISTRATION = { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" };

/** A modern Instance record (codex:1) as the Hub delivers it with a Channel. */
export function codexInstanceRecord(channelId: string, extra: Record<string, unknown> = {}) {
  return { id: `${channelId}:1`, channelId, channelInstanceId: "1",
    label: "codex:1", agentName: "codex", status: "busy", connectedAt: E2E_NOW, lastSeenAt: E2E_NOW,
    registration: { ownerUserId: "e2e-user", machineId: "machine", harness: "codex" },
    revision: { version: 1, sequence: 1 }, ...extra };
}

/** Asserts that a button renders in the borderless, solid-tinted, rounded paper material. */
export async function expectBorderlessPaperButton(button: Locator) {
  await expect(button).toBeVisible();
  const computed = await button.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      backgroundColor: style.backgroundColor,
      backdropFilter: style.backdropFilter,
      borderRadius: style.borderRadius,
      borderWidth: style.borderWidth,
      boxShadow: style.boxShadow,
    };
  });
  expect(computed.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(computed).toMatchObject({ backdropFilter: "none", borderRadius: "8px", borderWidth: "0px", boxShadow: "none" });
}

/** Opens the Channel details drawer (always docked on wide desktop, overlay via More on mobile) and returns its `.app-details` container. */
export async function openChannelDetails(page: Page): Promise<Locator> {
  const details = page.locator(".app-details");
  // Wide screens can briefly show the mobile trigger before the docked rail mounts.
  if ((page.viewportSize()?.width ?? 0) < 1280) {
    const mobileTrigger = page.locator("button.app-mobile-channel-more-button:visible").first();
    await expect(details.filter({ visible: true }).or(mobileTrigger).first()).toBeVisible();
    if (!await details.isVisible()) await mobileTrigger.click();
  }
  await expect(details).toBeVisible();
  return details;
}

/** Closes the mobile Channel details overlay sheet when open (no-op on wide desktop where the right rail is permanently docked). */
export async function closeChannelDetails(page: Page): Promise<void> {
  const back = page.getByRole("button", { name: "Back to channel" });
  if (await back.isVisible()) {
    await back.click();
    await expect(page.locator(".app-details")).not.toBeVisible();
  }
}
