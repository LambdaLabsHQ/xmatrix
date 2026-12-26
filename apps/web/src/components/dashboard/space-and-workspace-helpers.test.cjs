"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { QueryClient, QueryObserver } = require("@tanstack/react-query");
const hljs = require("highlight.js");

const { installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();

const {
  AGENT_PRESETS,
  WORKSPACE_RESOURCE_KINDS,
  decodeChannelSnapshot,
  parseAutoLaunchMentions,
  presenceInstanceId,
} = require("@xmatrix/protocol");

const { calendarEventDraft, calendarRepeatText } = require("./calendar-event-preview.tsx");
const { highlightCode } = require("./code-highlight.ts");
const nornGrammar = require("./norn-grammar.ts").default;
const {
  resolveConversationSurfaceTarget,
  surfaceBoundChannel,
  surfaceTailCommitResetKey,
  surfaceTailDraftKey,
} = require("./conversation-surface-target.ts");
const { escapeAttributeValue } = require("./inline-comment-anchor-layout.ts");
const {
  messageLinkOrigin,
  messageLinkOriginLabel,
  messageLinkOriginTitle,
} = require("./message-link-origin.ts");
const { channelReferences } = require("./message-reference-catalog.tsx");
const { normalizeMessageBodyForDisplay } = require("./message-text.ts");
const {
  nativeMessageNotificationBody,
  nativeMessageNotificationTitle,
} = require("./workspace-shell-recovered.tsx");
const {
  maybePushRecipientScopedNativeMessageNotification,
} = require("./recipient-scoped-native-message-notification.ts");
const { NEEDS_YOU_SECTION_LABEL, markAllDoneAction } = require("./needs-you-mark-all.ts");
const {
  currentPageDocumentQuery,
  pageReferenceSummaryQueryKey,
} = require("../../lib/pages/page-document-query.ts");
const { pageApi } = require("../../lib/pages/page-client.ts");
const {
  adminViewPath,
  appRouteInfo,
  pagesViewPath,
  pagesViewSelection,
  viewSelectionPath,
} = require("./workspace-shell-navigation.ts");
const {
  adminActivationFunnel,
  adminBucketPoints,
  adminChange,
  adminDayNumber,
  adminNiceCeiling,
  adminPeriod,
  adminPeriodFigures,
  adminRecentActiveDays,
  adminRegisteredSeries,
  adminWeeklyRetention,
  formatAdminChange,
} = require("./platform-admin-analytics.ts");
const {
  adminTableCsv,
  adminTime,
  formatAdminAge,
  formatAdminBytes,
  formatAdminCount,
  platformAdminStatTiles,
  sortAdminRows,
} = require("./platform-admin-overview.ts");
const {
  buildCommandRerunDraft,
  isReplCommandBlock,
  parseGoalCommandStatement,
  parseReplCommandStatements,
} = require("./repl-command-blocks.ts");
const { requestSummary } = require("./request-summary.ts");
const {
  buildSecretCatalogSavePayload,
  normalizeSecretCatalogList,
  secretCatalogFormDraft,
  validateSecretCatalogDraft,
} = require("./secret-catalog.ts");
const { createRealtimeChannels } = require("./instance-store.ts");
const { createSenderDirectory } = require("./realtime-channels.tsx");
const {
  checkLocalHarness,
  daemonFailureSentence,
  daemonProblem,
  shownDaemonFailure,
  spaceAgentSetupCandidates,
  spaceAgentSetupState,
} = require("./space-agent-setup.ts");
const {
  isRootOrHomeDirectory,
  reviewChosenWorkspace,
} = require("./space-first-task-choose-workspace.ts");
const {
  composeFirstTaskMessage,
  isXmatrixManagedWorkspacePath,
  spaceFirstTaskState,
  suggestedSpaceFolderName,
} = require("./space-first-task.ts");
const { spaceLaunchTargetsQuery } = require("./space-launch-targets-query.ts");
const {
  creationPolicyFromSwitch,
  effectiveSpaceMemberPermissions,
  spaceMemberCanCreate,
  spacePrincipalCanCreate,
} = require("./space-member-permissions.ts");
const {
  spaceAllowanceNotice,
  spacePlanMark,
  spacePlansAbsent,
} = require("./space-plan-mark.ts");
const { XMatrixApiError } = require("../../lib/query/api-client.ts");
const {
  channelsInSpace,
  eventsInSpace,
  localManagedAgentsInSpace,
  machinesInSpace,
  spaceChannelIdSet,
  workspacesInSpace,
} = require("./space-scoped-tool-content.ts");
const { plannedConversation } = require("./start-conversation.ts");
const {
  isXMatrixSystemNoticeMessage,
  messageRichMetadata,
  systemNoticeTone,
} = require("./workspace-shell-message-model.ts");
const { threadChipState } = require("./thread-chip-state.ts");
const { threadReplyPreviews } = require("./thread-reply-preview.ts");
const {
  ageInDays,
  formatInstant,
  formatLocalClock,
  formatRelativeAge,
  formatZonedDateTime,
} = require("./time-display.ts");
const {
  channelAgentInstanceWorkspaceTag,
  compactWorkspacePathTail,
  repoReferenceForWorkspace,
} = require("./workspace-labels.ts");
const {
  searchWorkspaceMessages,
  searchWorkspacePages,
} = require("./workspace-message-search.ts");
const {
  buildNavHistorySnapshot,
  createInitialNavHistory,
  inferNavEntryMeta,
  navShortcutDirection,
  pushNavHistory,
  readNavEntryIdFromState,
  replaceNavHistory,
  syncNavHistoryOnPopState,
  updateCurrentNavHistoryMeta,
  updateCurrentNavHistoryScrollTop,
  withNavEntryId,
} = require("./workspace-nav-history.ts");
const {
  invalidateWorkspaceResources,
  refetchUnlessHumanPush,
  setHumanPushConnected,
} = require("./workspace-resource-push.ts");
const {
  applySearchRerank,
  rankSearchResults,
  searchMatchTier,
} = require("./workspace-search-rank.ts");
const { buildWorkspaceSearchResults } = require("./workspace-shell-helpers-extra.tsx");
const { channelSidebarError } = require("./workspace-sidebar-error.ts");

test("space setup, first-task workspace validation, launch targets, permissions, plans, and scoping", async (t) => {
  // Space agent setup state machine, failure diagnostics, and local harness checks
  const ws = (name) => ({ path: `/Users/dev/${name}`, canonicalCwd: `/Users/dev/${name}`, displayName: name,
    hostId: "h1", hostName: "mac" });
  const disc = (over) => ({ presetId: "claude", displayName: "Claude", runtime: "claude", backend: "claude-print",
    runtimeAvailable: true, configDirs: ["/Users/dev/.claude"], workspaces: [ws("xm")], ...over });
  const setupIn = (over) => ({ channelsLoaded: true, agentsLoaded: true, spaceAgentsUnreachable: false,
    spaceAgentCount: 0, desktopAvailable: true, discoveryAvailable: true, loadingDiscoveries: false,
      daemonStatus: { state: "running" }, discoveries: [disc()], ...over });

  assert.equal(spaceAgentSetupState(setupIn({ channelsLoaded: false })).kind, "hidden");
  assert.equal(spaceAgentSetupState(setupIn({ agentsLoaded: false })).kind, "hidden");
  assert.equal(spaceAgentSetupState(setupIn({ agentsLoaded: false, spaceAgentsUnreachable: true })).kind,
    "unreachable");
  assert.equal(spaceAgentSetupState(setupIn({ spaceAgentCount: 1 })).kind, "hidden");
  assert.equal(spaceAgentSetupState(setupIn({ desktopAvailable: false })).kind, "no-local-machine");
  assert.equal(spaceAgentSetupState(setupIn({ loadingDiscoveries: true, discoveries: [] })).kind, "discovering");
  assert.equal(spaceAgentSetupState(setupIn({ discoveries: [disc({ runtimeAvailable: false })] })).kind, "no-runtime");
  assert.equal(spaceAgentSetupState(setupIn({ daemonStatus: { state: "stopped" } })).kind, "daemon-stopped");
  assert.equal(spaceAgentSetupState(setupIn()).kind, "ready-to-bind");

  const cands = spaceAgentSetupCandidates([disc({ presetId: "codex", workspaces: [] }),
    disc({ presetId: "claude", workspaces: [ws("a"), ws("b")] })]);
  assert.deepEqual(cands.map((c) => c.presetId), ["claude", "codex"]);
  assert.equal("recentWorkspaces" in cands[0], false);
  assert.equal(spaceAgentSetupCandidates([disc({ configDirs: [] })])[0].usedBefore, false);

  const fail = { stage: "cli_install",
    detail: "Register-ScheduledTask : Access is denied.\n+ CategoryInfo : PermissionDenied: (PS_ScheduledTask:x)",
      exitCode: 1 };
  assert.equal(shownDaemonFailure({ state: "error", failure: fail, updatedAt: "" }), fail);
  assert.equal(shownDaemonFailure({ state: "running", failure: fail, updatedAt: "" }), null);
  assert.match(daemonFailureSentence(fail), /command-line tool/);
  assert.equal(daemonProblem(fail), "task_permission_denied");
  assert.equal(daemonProblem({ stage: "cli_install", detail: "(os error 32)", exitCode: 1 }), "file_in_use");
  assert.equal(daemonProblem({ stage: "exit", detail: "Hub: https://x", exitCode: 4294967295 }), "stopped_by_setup");
  const bridge = {
    discoverAgentPresets: async ([p]) => [disc({ presetId: p.id, runtime: p.runtime, runtimeAvailable: false,
      runtimeProbes: [{ path: "~/bin/t", status: "timeout", durationMs: 15000 }] })],
    checkRuntime: async (runtime) => ({ ok: true, runtime }),
  };
  assert.equal((await checkLocalHarness(bridge, AGENT_PRESETS.find((p) => p.id === "codex").runtime)).presetId,
    "codex");
  assert.deepEqual(await checkLocalHarness(bridge, "/opt/custom/grok"), { ok: true, runtime: "/opt/custom/grok" });

  // First-task workspace validation & message composition
  assert.equal(reviewChosenWorkspace(ws("demo")).kind, "chosen");
  assert.equal(reviewChosenWorkspace(null).kind, "cancelled");
  assert.equal(reviewChosenWorkspace(ws(".xmatrix/worktrees/abc")).kind, "rejected");
  for (const bad of ["/Users/dev", "/", "C:\\Users\\dev", "C:\\"]) {
    assert.equal(reviewChosenWorkspace({ ...ws("x"), canonicalCwd: bad }).kind, "rejected");
  }
  assert.equal(isRootOrHomeDirectory("/Users/dev/Projects/"), false);
  assert.equal(isRootOrHomeDirectory("/Users/dev/"), true);

  assert.equal(spaceFirstTaskState({ channelsLoaded: true, agentsLoaded: true, spaceId: "s1",
    spaceAgents: [{ id: "a", name: "c", spaceId: "s1" }], spaceChannelCount: 0, folderPickerAvailable: true }).kind,
    "needs-workspace");
  assert.equal(spaceFirstTaskState({ channelsLoaded: true, agentsLoaded: true, spaceId: "s1",
    spaceAgents: [{ id: "a", name: "c", spaceId: "s1" }], spaceChannelCount: 1, folderPickerAvailable: true }).kind,
    "hidden");
  assert.equal(suggestedSpaceFolderName("  "), "xmatrix");
  assert.equal(isXmatrixManagedWorkspacePath("/Users/dev/.xmatrix/worktrees/abc"), true);
  assert.equal(isXmatrixManagedWorkspacePath("/Users/dev/Projects/xmatrix"), false);
  const winComposed = composeFirstTaskMessage({ workspacePath: "C:\\Users\\dev\\My Projects\\demo",
    message: "Review" });
  assert.equal(parseAutoLaunchMentions(winComposed.body)[0].tags.pwd, "C:\\Users\\dev\\My Projects\\demo");
  assert.equal(composeFirstTaskMessage({ workspacePath: "", message: "x" }).ok, false);
  assert.equal(composeFirstTaskMessage({ workspacePath: "/Users/dev/.xmatrix/worktrees/1", message: "x" }).ok, false);

  // Space launch targets query + invalidation
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let ltCalls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    ltCalls += 1;
    return Response.json({ spaceId: "space", repoStatus: "authorized", repos: [{ value: `o/r-${ltCalls}` }],
      workspaces: [] });
  });
  const opts = () => spaceLaunchTargetsQuery("u", "t", "space");
  const r1 = await client.fetchQuery(opts());
  const obs = new QueryObserver(client, opts());
  const stopObs = obs.subscribe(() => {});
  assert.deepEqual(await client.fetchQuery(opts()), r1);
  assert.equal(ltCalls, 1);
  await invalidateWorkspaceResources(client, { resource: "launch_targets", spaceId: "other" });
  assert.equal(ltCalls, 1);
  await invalidateWorkspaceResources(client, { resource: "launch_targets", spaceId: "space" });
  assert.equal((await client.fetchQuery(opts())).repos[0].value, "o/r-2");
  stopObs();
  client.clear();

  // Member permissions, plan mark, and space-scoped tool content
  const sp = (role, memberPermissions) => ({ id: "s1", members: [{ userId: "u1", role }], memberPermissions });
  assert.deepEqual(effectiveSpaceMemberPermissions(sp("member")), { agentCreation: "members" });
  assert.equal(spaceMemberCanCreate(sp("admin", { agentCreation: "admins" }), "u1", "agentCreation"), true);
  assert.equal(spaceMemberCanCreate(sp("member", { agentCreation: "admins" }), "u1", "agentCreation"), false);
  assert.equal(spacePrincipalCanCreate(sp("owner", { agentCreation: "admins" }), { kind: "agent" }, "agentCreation"),
    false);
  assert.equal(creationPolicyFromSwitch(true), "members");
  assert.equal(creationPolicyFromSwitch(false), "admins");

  assert.equal(spacePlanMark(null), null);
  assert.equal(spacePlanMark({ plan: "pro", subscription: { status: "active", cancelAtPeriodEnd: true } }).state,
    "ending");
  assert.equal(spacePlanMark({ plan: "pro",
    subscription: { status: "past_due", cancelAtPeriodEnd: true, access: "read_only" } }).state,
    "blocked");
  assert.equal(spacePlanMark({ plan: "free", subscription: null,
    freeUsage: { acceptedMessages: 500, limit: 500, remaining: 0 } }).state,
    "blocked");
  assert.equal(spacePlansAbsent(new XMatrixApiError({ message: "Not Found", status: 404 })), true);
  assert.equal(spacePlansAbsent(new XMatrixApiError({ message: "Err", status: 503 })), false);
  assert.deepEqual(spaceAllowanceNotice({ plan: "free",
    freeUsage: { acceptedMessages: 400, limit: 500, remaining: 100, resetsOn: "2027-01-01" } }),
    { kind: "free-low", remaining: 100, limit: 500, resetsOn: "2027-01-01" });
  assert.deepEqual(spaceAllowanceNotice({ plan: "free",
    freeUsage: { acceptedMessages: 500, limit: 500, remaining: 0, resetsOn: "2027-01-01" } }),
    { kind: "free-used", limit: 500, resetsOn: "2027-01-01" });
  assert.deepEqual(spaceAllowanceNotice({ plan: "pro", credits: { paused: true, resetsOn: "2026-11-01" } }),
    { kind: "credits-paused", resetsOn: "2026-11-01" });

  const chs = [{ id: "ch-a", spaceId: "S" }, { id: "ch-b", spaceId: "S" }, { id: "ch-c", spaceId: "O" }];
  const chIds = spaceChannelIdSet(chs, "S");
  assert.deepEqual(channelsInSpace(chs, "S").map((c) => c.id), ["ch-a", "ch-b"]);
  assert.deepEqual(eventsInSpace([{ id: "1", channelId: "ch-a" }, { id: "2", channelId: "ch-c" },
    { id: "3", metadata: { spaceId: "S" } }, { id: "4" }],
    "S", chIds).map((e) => e.id),
    ["1", "3", "4"]);
  assert.equal(workspacesInSpace([{ boundChannelIds: [] }, { boundChannelIds: ["ch-a"] },
    { boundChannelIds: ["ch-c"] }],
    chIds, { includeUnbound: true }).length,
    2);
  assert.deepEqual(machinesInSpace([{ id: "m1", daemon: { userId: "u1" }, workspaces: [{ boundChannelIds: ["ch-c"] }] },
    { id: "m2", daemon: { userId: "u2" }, workspaces: [] }],
    chIds, { ownerUserId: "u1" }).map((m) => m.id),
    ["m1"]);
  assert.deepEqual(localManagedAgentsInSpace([{ id: "a", registration: { key: { spaceId: "S" } } },
    { id: "b", registration: { key: { spaceId: "O" } } }],
    "S").map((a) => a.id),
    ["a"]);
});

test("platform admin analytics & overview formatting, sorting, and CSV neutralization", () => {
  const mkSeries = (len, endDate, fill = () => ({})) => {
    const end = adminDayNumber(endDate);
    return Array.from({ length: len }, (_, i) => ({
      date: new Date((end - len + 1 + i) * 86_400_000).toISOString().slice(0, 10),
      messages: 0, humanMessages: 0, agentMessages: 0, ownMessages: 0,
      activeUsers: 0, activeUsers7d: 0, activeUsers30d: 0, activeSpaces: 0, signups: 0, runsStarted: 0,
      ...fill(i),
    }));
  };
  const act = mkSeries(40, "2026-10-27", (i) => (i === 5 ? { signups: 1 } : {}));
  assert.equal(adminPeriod(act, "7d").previous.length, 7);
  assert.equal(adminPeriod(act, "30d").previous, null);
  assert.equal(adminPeriod(act, "all").current.length, 35);

  const end = adminDayNumber("2026-10-27");
  const pts = mkSeries(3, "2026-10-27",
    (i) => ({ activeUsers: [2, 4, 1][i], activeUsers30d: 10, activeSpaces: [1, 3, 9][i], signups: [1, 0, 2][i],
      runsStarted: 2 }));
  const figs = adminPeriodFigures(pts, [{ userId: "a", activeDays: [end - 2, end] }], end - 2, end);
  assert.equal(figs.averageDailyActive, 3);
  assert.equal(figs.signups, 3);
  assert.deepEqual(adminRegisteredSeries(pts, 10), [8, 8, 10]);
  assert.equal(formatAdminChange(adminChange(12, 10)), "+20%");
  assert.equal(formatAdminChange(adminChange(5, 10)), "−50%");
  assert.equal(formatAdminChange(adminChange(10, 10)), "no change");
  assert.equal(formatAdminChange(adminChange(3, 0)), undefined);

  const atDay = (d) => new Date(d * 86_400_000 + 3_600_000).toISOString();
  const funnel = adminActivationFunnel({ userAccess: { registeredUsers: 2 },
    users: [{ userId: "u1", registeredAt: atDay(end - 1), spaces: 1, machines: 1, agentRegistrations: 1, messages: 4,
      activeDays: [end] }] },
    end - 6, end);
  assert.equal(funnel.find((s) => s.key === "active").people, 1);
  const mon = adminDayNumber("2026-10-26");
  const cohorts = adminWeeklyRetention([{ userId: "a", registeredAt: atDay(mon - 7), activeDays: [mon - 6, mon + 1] }],
    mon + 1, 3);
  assert.equal(cohorts[0].weeks[1].active, 1);
  assert.ok(adminBucketPoints(mkSeries(130, "2026-10-27", () => ({ messages: 1 })),
    (b) => ({ messages: b.length })).length <= 20);
  assert.equal(adminRecentActiveDays({ activeDays: [end, end - 29, end - 30] }, end), 2);
  assert.deepEqual([0, 3, 41, 2897].map(adminNiceCeiling), [2, 4, 50, 3000]);

  assert.equal(formatAdminCount(15_400), "15.4k");
  assert.equal(formatAdminBytes(1024 * 1024 * 3.5), "3.5 MB");
  const now = Date.parse("2026-08-04T12:00:00Z");
  assert.equal(formatAdminAge("2026-08-04T11:30:00Z", now), "30m ago");
  assert.equal(formatAdminAge("2026-01-01T12:00:00Z", now), "2026-01-01 UTC");
  const tiles = platformAdminStatTiles({ users: 12, spaces: 9, channels: 30, activeChannels: 25, archivedChannels: 5,
    messages: 4200, messagesLast24h: 120, messagesLast7d: 900, humanMessages: 1200, agentMessages: 3000,
      agentRegistrations: 7, runs: 40, activeRuns: 2, agentInstances: 3, machines: 6, onlineMachines: 4,
        storageLogicalBytes: 1024 * 1024, archivedSegmentBytes: 2048 });
  assert.equal(tiles.find((x) => x.key === "storage").value, "1 MB");
  assert.deepEqual(sortAdminRows([{ id: "a", t: "2026-08-01T00:00:00Z" }, { id: "b", t: "2026-08-03T00:00:00Z" },
    { id: "c" }],
    { key: "t", label: "T", value: (r) => adminTime(r.t) }, true).map((r) => r.id),
    ["b", "a", "c"]);
  assert.equal(adminTableCsv([{ name: 'a, "b"', count: 1 }, { name: "=HYPERLINK(1)", count: undefined }],
    [{ key: "n", label: "N", value: (r) => r.name }, { key: "c", label: "C", value: (r) => r.count }]),
    'N,C\n"a, ""b""",1\n\'=HYPERLINK(1),');
});

test("workspace labels, search, ranking, nav history, resource push, sidebar error, and view navigation", async (t) => {
  assert.deepEqual(channelAgentInstanceWorkspaceTag({ machineId: "m", cwd: "/home/dev/.xmatrix-management/r1",
    repository: "https://t:p@github.com/Org/Repo.git?x=1" },
    []),
    { id: "repo", label: "Repository", value: "Org/Repo" });
  assert.equal(channelAgentInstanceWorkspaceTag({ machineId: "m", cwd: "/home/dev/.xmatrix-management/r1",
    managedWorkspace: true },
    []),
    undefined);
  assert.equal(compactWorkspacePathTail("\\\\?\\C:\\Users\\eevee\\forks\\xmatrix"), "forks/xmatrix");
  assert.equal(repoReferenceForWorkspace({ gitRemote: "https://u:ghp_secret@github.com/LambdaLabsHQ/xmatrix.git?t=1#f",
    canonicalCwd: "/x" }),
    "LambdaLabsHQ/xmatrix");
  assert.equal(repoReferenceForWorkspace({ gitRemote: "file:///srv/git/x.git", canonicalCwd: "/x" }), undefined);

  // Workspace message & page search validation
  for (const read of [searchWorkspaceMessages, searchWorkspacePages]) {
    let payload = {};
    t.mock.method(globalThis, "fetch", async () => Response.json(payload));
    await assert.rejects(read({ token: "t", spaceId: "s", query: "q" }), (e) => e.code === "unexpected_response");
    payload = { results: [], execution: "proven" };
    assert.deepEqual(await read({ token: "t", spaceId: "s", query: "q" }), payload);
  }

  // Search ranking & rerank
  assert.equal(searchMatchTier("Connector", "#connector"), 0);
  assert.equal(searchMatchTier("connector", "app/connector"), 1);
  assert.deepEqual(rankSearchResults([{ id: "a", t: 2, ms: 1 }, { id: "b", t: 1, ms: 5 }],
    (x) => ({ tier: x.t, activityMs: x.ms })).map((x) => x.id),
    ["b", "a"]);
  const built = buildWorkspaceSearchResults({
    query: "connector",
    channels: [{ id: "f0", spaceId: "s", name: "connector", mode: "open", createdAt: "2026-01-01T00:00:00Z",
      lastMessage: { messageId: "m", sentAt: "2026-01-02T00:00:00Z", bodyPreview: "" } }],
    agents: [], projects: [], machineDaemons: [], events: [], messages: [],
    spaces: [{ id: "s", name: "Lab", members: [] }],
    pages: [{ pageId: "p1", title: "Connector 平台", updatedAt: "2026-10-18T17:46:00Z" }],
  });
  assert.deepEqual(built.map((r) => r.id), ["channel:f0", "page:p1"]);
  assert.deepEqual(applySearchRerank([{ k: "exact", t: 0 }, { k: "a", t: 1 }, { k: "b", t: 2 }], (r) => r.k, (r) => r.t,
    { best: "b", results: [{ key: "a", probability: 0.1 }, { key: "b", probability: 0.9 }] }).map((r) => r.k),
    ["exact", "b", "a"]);

  // Nav history stack, shortcuts, scrollTop, popState
  let nav = createInitialNavHistory("/app/l/channels/c0", { title: "C0", kind: "flow" });
  const pA = pushNavHistory(nav, "/app/l/pages?page=pa", { title: "PA", kind: "page" });
  nav = pushNavHistory(pA.state, "/app/l/settings?section=billing", { title: "Settings", kind: "view" }).state;
  nav = syncNavHistoryOnPopState(nav, pA.entry.id, pA.entry.path);
  assert.equal(buildNavHistorySnapshot(nav).canGoForward, true);
  nav = replaceNavHistory(updateCurrentNavHistoryMeta(nav, { title: "PA+", kind: "page" }),
    "/app/l/pages?page=pa#h1").state;
  assert.equal(nav.entries[nav.index].title, "PA+");
  nav = updateCurrentNavHistoryScrollTop(nav, 412.6);
  assert.equal(nav.entries[nav.index].scrollTop, 413);
  assert.equal(inferNavEntryMeta("/app/l/pages?page=overview").kind, "overview");
  assert.equal(readNavEntryIdFromState(withNavEntryId({ x: 1 }, 7)), 7);
  assert.equal(navShortcutDirection({ key: "-", code: "Minus", ctrlKey: true, metaKey: false, altKey: false,
    shiftKey: false },
    true),
    "back");
  assert.equal(navShortcutDirection({ key: "ArrowRight", code: "ArrowRight", ctrlKey: false, metaKey: false,
    altKey: true, shiftKey: false },
    false),
    "forward");
  assert.equal(navShortcutDirection({ key: "ArrowLeft", code: "ArrowLeft", ctrlKey: false, metaKey: false, altKey: true,
    shiftKey: false, isComposing: true },
    false),
    null);

  // Resource push suppression & invalidation coverage for all protocol resource kinds
  const prevDoc = globalThis.document;
  globalThis.document = { hidden: false };
  t.after(() => {
    setHumanPushConnected(false);
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  });
  setHumanPushConnected(false);
  assert.equal(refetchUnlessHumanPush(15_000), 15_000);
  setHumanPushConnected(true);
  assert.equal(refetchUnlessHumanPush(15_000), false);
  const rc = new QueryClient();
  const keys = [
    ["channel-transfers", "u", "s1", "c1"],
    ["channel-pending-cross-space-reads", "u", "c1"],
    ["connector-action-approvals", "u", "c1"],
    ["xmatrix", "hub", "u", "space-launch-targets", "s1"],
    ["xmatrix", "hub", "u", "page-comments", "s1", "p1"],
  ];
  const inv = [];
  rc.getQueryCache().subscribe((e) => { if (e.type === "updated" && e.action?.type === "invalidate") inv.push(
    e.query.queryKey);
    });
  for (const resource of WORKSPACE_RESOURCE_KINDS) {
    keys.forEach((k) => rc.setQueryData(k, { ok: true }));
    inv.length = 0;
    await invalidateWorkspaceResources(rc, { resource, spaceId: "s1", channelId: "c1" });
    assert.ok(inv.length > 0, `${resource} invalidated`);
  }
  rc.clear();

  // Sidebar error & view/pages navigation + no hand-written URL params check
  assert.equal(channelSidebarError("The user aborted a request."), null);
  assert.equal(channelSidebarError("Failed to load channels"), "Failed to load channels");
  assert.deepEqual(pagesViewSelection(pagesViewPath("/app/s/pages", "p 1", "c1")),
    { pageId: "p 1", conversationId: "c1" });
  assert.equal(appRouteInfo("/app/l/automation?schedule=abc").view, "pages");
  assert.equal(appRouteInfo("/app/import?notionImport=ready").view, "import");
  assert.equal(viewSelectionPath("/app/l/agents", "/app/l/agents?agent=a&item=old"), "/app/l/agents?agent=a");
  assert.equal(new URL(adminViewPath("/app/l/apps", "/app/s/apps?item=x&connector=gmail#d"),
    "https://x.t").searchParams.has("item"),
    false);

  const root = path.resolve(__dirname, "../../../../..");
  const srcFiles = execFileSync("git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "apps/web/src", "packages/hub/src"],
      { cwd: root, encoding: "utf8" })
    .split("\n").filter((f) => /\.(ts|tsx)$/u.test(f) && !/\.test\.|\/test\//u.test(f));
  const handWritten = [/[?&](connector|agent|machine|schedule|section|item)=/u,
    /\.(set|get|append|has)\(\s*["'](connector|agent|machine|schedule|section|item)["']/u, /useUrlParameter\(/u];
  const offenders = [];
  for (const file of srcFiles) {
    fs.readFileSync(path.join(root, file), "utf8").split("\n").forEach((line, i) => {
      if (!/^\s*(\*|\/\/|\/\*)/u.test(line) && handWritten.some((re) => re.test(line))) offenders.push(
        `${file}:${i + 1}`);
    });
  }
  assert.deepEqual(offenders, []);
});

test("dashboard helper utilities: calendar, highlight, surface target, escape, links, notifications, secrets, sender dir, threads, and time",
  async (t) => {
  // Calendar preview
  assert.equal(calendarRepeatText("RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU"),
    "Every 2 weeks on Tue, Sun · 4 times");
  assert.equal(calendarRepeatText("RRULE:FREQ=DAILY;INTERVAL=0"), "RRULE:FREQ=DAILY;INTERVAL=0");
  assert.match(calendarEventDraft({ change: "create", calendar: "c@t", title: "R", start: "2026-10-30T15:00:00+08:00",
    end: "2026-10-30T16:00:00+08:00", timeZone: "Asia/Shanghai", sendUpdates: "__proto__" }).problem,
    /unknown sendUpdates/u);

  // Code highlight & Norn grammar
  hljs.registerLanguage("norn", nornGrammar);
  const tsHtml = highlightCode(hljs, 'const x = "<img onerror=1>";', "ts");
  assert.match(tsHtml, /hljs-keyword/);
  assert.doesNotMatch(tsHtml, /<img/);
  assert.equal(highlightCode(hljs, "x", "unknown-lang"), null);
  assert.equal(highlightCode(hljs,
    `{\n${Array.from({ length: 200 }, (_, i) => `  "key_${i}": "value_${i}"`).join(",\n")}\n}`, ""),
    null);
  assert.ok(highlightCode(hljs, "after(2027-06-04T00:00Z)->wait", "norn").includes("hljs-pipe"));

  // Conversation surface target & escapeAttributeValue
  const prevCh = { id: "c1", spaceId: "s", name: "p", mode: "open" };
  const draftT = resolveConversationSurfaceTarget({ isMainDraftChannel: true,
    draftSession: { key: "d:3", adoptedChannelId: null }, selectedChannel: prevCh });
  assert.equal(surfaceBoundChannel(draftT), null);
  assert.equal(surfaceTailCommitResetKey(draftT), "d:3");
  assert.equal(surfaceTailDraftKey(draftT, 1), "d:3");
  const existT = resolveConversationSurfaceTarget({ isMainDraftChannel: false, draftSession: null,
    selectedChannel: prevCh });
  assert.equal(surfaceTailDraftKey(existT, 4), "tail:c1:4");

  const prevCss = globalThis.CSS;
  t.after(() => { globalThis.CSS = prevCss; });
  globalThis.CSS = undefined;
  assert.equal(escapeAttributeValue('a\\"b'), 'a\\\\\\"b');
  globalThis.CSS = { escape: (v) => `e:${v}` };
  assert.equal(escapeAttributeValue("x"), "e:x");

  // Message link origin, reference catalog, text, system notice identity, native notifications
  const home = { id: "ch-home", spaceId: "s1", name: "schema-work", publicId: "a1b2c3d4e5f6" };
  const orig = messageLinkOrigin({ messageId: "m1", channelId: "ch-away", body: "hi", sentAt: "2026-09-25T00:00:00Z",
    from: { kind: "agent", label: "claude", userId: "o", email: "", originChannelId: "ch-home",
      originMessageId: "asked-7" } },
    [home]);
  assert.equal(orig.href, "https://xmatrix.page/f/a1b2c3d4e5f6#doc:asked-7");
  assert.equal(messageLinkOriginLabel(orig), "from #schema-work");
  assert.match(messageLinkOriginTitle(orig), /Open the message/u);

  const refs1 = channelReferences([],
    [{ id: "g", spaceId: "s", name: "g", topic: "", summary: "", messageCount: 1, updatedAt: "2026-10-14T00:00:00Z" }]);
  assert.equal(channelReferences(refs1,
    [{ id: "g", spaceId: "s", name: "g", topic: "", summary: "", messageCount: 2, updatedAt: "2026-10-14T00:01:00Z" }]),
    refs1);
  assert.equal(normalizeMessageBodyForDisplay("A\\n\\nB", "agent"), "A\n\nB");
  assert.equal(normalizeMessageBodyForDisplay("A\\n\\nB", "user"), "A\\n\\nB");

  const hubMeta = { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true };
  const sysMsg = { messageId: "s1", channelId: "c1", sequence: 1, body: "Stopped @codex",
    sentAt: "2026-10-31T12:00:00Z",
    from: { kind: "user", label: "xMatrix", userId: "u", email: "" },
      metadata: { ...hubMeta,
        secretRequest: { secretRef: "k", envName: "K", reason: "R", agentName: "claude", runId: "r",
          channelId: "c1" } } };
  assert.equal(messageRichMetadata(sysMsg).xmatrixSystemNotice, true);
  assert.equal(isXMatrixSystemNoticeMessage(sysMsg), true);
  assert.equal(isXMatrixSystemNoticeMessage({ ...sysMsg, from: { label: "xMatrixFan" } }), false);
  assert.equal(systemNoticeTone(
    "xMatrix could not start @codex yet: The run is queued and will start when that daemon reconnects."),
    "warning");
  assert.equal(systemNoticeTone("Agent launch failed: This machine is offline"), "error");
  assert.equal(nativeMessageNotificationTitle(sysMsg, "general"), "Secret requested");
  assert.match(nativeMessageNotificationBody(sysMsg), /secret k/u);
  const sentNotifs = [];
  const prevDoc = globalThis.document;
  globalThis.document = { hidden: true, hasFocus: () => false };
  t.after(() => { globalThis.document = prevDoc; });
  maybePushRecipientScopedNativeMessageNotification({
    entry: sysMsg,
    alreadyCached: false,
    notification: { reason: "mention" },
    userId: "reader",
    notifiedMessageIds: new Set(),
    bridge: { notify: async (p) => sentNotifs.push(p) },
    channels: [],
    spaces: [],
    routeSpaceId: null,
    markNotified: () => {},
  });
  assert.equal(sentNotifs[0].metadata.xmatrixSystemNotice, true);

  // Needs-you mark-all, page reference snapshot query, repl command blocks, request summary, secrets, sender dir
  const doneIds = [];
  const act1 = markAllDoneAction({ label: NEEDS_YOU_SECTION_LABEL, channels: [{ id: "a" }, { id: "b" }] },
    (id) => doneIds.push(id), true, () => {});
  assert.equal(act1.label, "Mark 2 done?");
  act1.onClick();
  assert.deepEqual(doneIds, ["a", "b"]);

  const qc = new QueryClient();
  const curQ = currentPageDocumentQuery({ userId: "u" }, "s", "p", "tok");
  const sumKey = pageReferenceSummaryQueryKey("u", "s", "p");
  t.mock.method(pageApi, "read", async () => ({ page: { pageId: "p", headRevision: 2, body: "v2" } }));
  qc.setQueryData(sumKey, { headRevision: 2 });
  assert.equal((await qc.fetchQuery(curQ)).headRevision, 2);
  qc.clear();

  assert.equal(parseReplCommandStatements("@claude:7 /model fable")[0].kind, "model");
  assert.equal(parseGoalCommandStatement("@ag:6 /goal clear").goalAction, "clear");
  assert.equal(isReplCommandBlock("/stop all"), true);
  assert.equal(buildCommandRerunDraft({ messageId: "m1", body: "@claude:7 /effort high" }).placement.kind, "after");
  assert.equal(requestSummary("Line 1\nLine 2"), "Line 1 …");
  assert.equal(requestSummary("x".repeat(200)), `${"x".repeat(72)} …`);

  assert.equal(validateSecretCatalogDraft({ secretRef: "k", value: "v", envName: "API_KEY", description: "",
    access: "auto" },
    "create"),
    null);
  assert.equal(validateSecretCatalogDraft({ secretRef: "k", value: "", envName: "BAD-NAME", description: "",
    access: "auto" },
    "edit") !== null,
    true);
  assert.equal(Object.hasOwn(buildSecretCatalogSavePayload({ secretRef: "k", value: " ", envName: "", description: "",
    access: "ask" }),
    "value"),
    false);
  assert.equal(Object.hasOwn(normalizeSecretCatalogList({ canManage: true,
    secrets: [{ secretRef: "k", value: "drop", access: "unknown" }] }).secrets[0],
    "value"),
    false);
  assert.equal(secretCatalogFormDraft().access, "ask");

  const reg = { ownerUserId: "o", machineId: "m", harness: "codex" };
  const sStore = createRealtimeChannels([decodeChannelSnapshot({ id: "ch", name: "Ch", instanceRecords: [],
    memberPresence: {} })]);
  const dir = createSenderDirectory();
  assert.equal(dir.knows("ch", "ch:1"), false);
  sStore.instances.receive([{ id: "ch:1", channelId: "ch", channelInstanceId: "1", label: "codex:1", agentName: "codex",
    registration: reg, status: "busy", hostName: "box", connectedAt: "2026-11-06T18:00:00Z",
      lastSeenAt: "2026-11-06T18:00:01Z", revision: { version: 1, sequence: 1 } }],
    "ch");
  assert.equal(dir.read(sStore.getCatalog("ch"),
    sStore.get("ch")).presence.instances.get(presenceInstanceId("ch:1")).hostName,
    "box");

  // Start conversation, thread chip & previews, time display
  const planned = await plannedConversation({ spaceId: "s1", memberName: "Daniel", body: "@claude:13 Explain this",
    mode: "open", metadata: { createdBy: "chrome-extension" }, userId: "u1", requestKey: "r1" });
  assert.equal(planned.name, "Explain this");
  assert.deepEqual(threadChipState({ threadChannelId: "t", threadReplyCount: 1 }),
    { present: true, label: "1 reply · View in thread" });
  const tp = threadReplyPreviews("t1", "root", undefined, [
    { messageId: "r2", channelId: "t1", sequence: 2, sentAt: "2026-09-13T10:00:02Z", body: "a",
      recalledAt: "2026-09-13T11:00:00Z", from: { kind: "agent", label: "ag", registration: reg } },
    { messageId: "r3", channelId: "t1", sequence: 3, sentAt: "2026-09-13T10:00:03Z", body: "",
      attachments: [{ id: "a" }], from: { kind: "user", label: "u", userId: "u1" } },
  ]);
  assert.deepEqual(tp.map((x) => x.body), ["Message recalled", "1 attachment"]);

  const NOW = Date.parse("2026-09-18T20:28:34Z");
  assert.equal(formatRelativeAge("2026-09-18T20:24:45Z", NOW), "3m ago");
  assert.equal(ageInDays("2026-09-16T20:28:34Z", NOW), 2);
  assert.equal(formatZonedDateTime("2026-09-18T20:28:34Z", "en-US", "UTC"), "9/18/2026, 8:28 PM UTC");
  assert.equal(formatLocalClock("2026-09-18T20:28:34Z", "en-US", "Asia/Shanghai"), "4:28 AM");
  assert.equal(formatInstant("nonsense", "en-US", { timeZone: "UTC" }), "nonsense");
});
