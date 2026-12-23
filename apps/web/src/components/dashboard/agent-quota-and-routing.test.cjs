"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const { installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();

const {
  AGENT_PRESETS,
  agentModelEntry,
  agentPresetById,
  routingQuotaScopeConstrains,
} = require("@xmatrix/protocol");
const { decodeChannelSnapshot, firstChannelInstance } = require("./channel-presence-test-fixture.cjs");

const { admissionPolicyStanding } = require("./admission-policy-standing.ts");
const { settingsCardCopy } = require("./settings-card-copy.ts");
const {
  agentProblemRows,
  collectDismissibleProblemMessageIds,
  collectDismissibleQuotaRetryIds,
} = require("./agent-problem-rows.ts");
const {
  agentBalanceReadings,
  agentUsageGlance,
  agentUsageReadings,
  formatExpiresIn,
  formatResetCreditsCount,
  formatResetIn,
} = require("./agent-quota-usage.ts");
const {
  accessConfirmationKey,
  buildConfirmedAccessMap,
  compactFullAccessTokens,
  deriveInlineCandidateAccess,
  effectiveInlineMode,
  isCandidateSelected,
  isCandidateSignedOut,
  isResolvedEnvironmentState,
  lookupConfirmedAccess,
  orderFoundCandidates,
} = require("./found-agents-access.ts");
const {
  buildHandoffSuccessorOptions,
  formatHandoffError,
  stripInstanceOrdinalSuffix,
} = require("./handoff-candidates.ts");
const {
  fitLevel,
  jevDecisions,
  jevReadings,
  placementReason,
  roomText,
} = require("./jev-decision-trace.ts");
const {
  consumeJevFillArrival,
  decidedMachineLabel,
  jevFillShouldArrive,
  jevFilledAnnouncement,
  jevFilledTags,
  jevFilledTagsForHandoff,
  launchMachineLabel,
  noteJevReading,
} = require("./jev-filled-tags.ts");
const {
  machineSwitch,
  registrationActions,
  registrationActivity,
  registrationListed,
  registrationModelChoices,
  registrationRowTitle,
  registrationSettingsMode,
  registrationStatus,
  registrationSwitch,
} = require("./my-agents-registrations.ts");
const {
  patchChannelsRegistrationQuota,
  patchRegistrationCatalogQuota,
  registrationLiveQuotaUsage,
  resolveInstanceUsageWithRegistration,
} = require("./registration-quota-patch.ts");
const {
  registrationEnvironmentCommand,
  registrationModelGrantCommand,
  registrationSpaceCommand,
} = require("./registration-space-command.ts");
const { SUMMON_STARTING_WINDOW_MS, mentionOnly, summonStartingUntil } = require("./summon-start.ts");
const { summonView } = require("./mention-invocation-state.ts");
const {
  LEADING_AGENT_IDS,
  SUPPORTED_AGENTS,
  agentInstallCommand,
} = require("./supported-agents-catalog.ts");

const formatterSource = fs.readFileSync(path.join(__dirname, "workspace-shell-formatters.tsx"), "utf8");
const formatterAst = ts.createSourceFile("workspace-shell-formatters.tsx", formatterSource, ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX);

function compileFormatterFn(name, deps = {}) {
  const decl = formatterAst.statements.find((s) => ts.isFunctionDeclaration(s) && s.name?.text === name);
  assert.ok(decl, `${name} declaration`);
  const compiled = ts.transpileModule(decl.getText(formatterAst), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exported = {};
  new Function("exports", ...Object.keys(deps), compiled)(exported, ...Object.values(deps));
  return exported[name] ?? new Function(...Object.keys(deps), `${compiled}; return ${name};`)(...Object.values(deps));
}

test("admission policy standing, localized copy, and supported agents catalog", () => {
  const policy = { pageId: "p1", libraryName: "Access", sourceText: "old", adoptedAt: "2026-11-27T00:00:00Z" };
  const setting = (over) => ({ address: "admission:p1/Access", state: "set", satisfied: false, canWrite: true,
    value: "new", ...over });
  assert.deepEqual(admissionPolicyStanding({ policy, canAdopt: true }), { word: "In effect" });
  assert.deepEqual(admissionPolicyStanding({ policy, canAdopt: true, setting: setting({ satisfied: true }) }),
    { word: "In effect" });
  assert.equal(admissionPolicyStanding({ policy, canAdopt: true, setting: setting() }).adoptable, "new");
  const member = admissionPolicyStanding({ policy: { ...policy, sourceText: "" }, canAdopt: false,
    setting: setting({ canWrite: false, value: undefined }) });
  assert.equal(member.word, "Edited on its Page");
  assert.equal(member.adoptable, undefined);
  const broken = admissionPolicyStanding({ policy, canAdopt: true,
    setting: setting({ state: "invalid", canWrite: false, problem: "1:1 no admit" }) });
  assert.equal(broken.adoptable, undefined);
  assert.match(broken.note, /1:1 no admit$/u);

  const zh = settingsCardCopy("zh");
  assert.equal(admissionPolicyStanding({ policy, canAdopt: true }, zh).word, "已生效");
  assert.equal(admissionPolicyStanding({ policy, canAdopt: true, setting: setting() }, zh).word, "页面上已修改");
  assert.equal(zh.preApprovalsLabel("Secret pre-approvals: Access on 内测"), "密钥预授权：Access（内测）");
  assert.equal(zh.preApprovalsLabel("Secret pre-approvals: Access"), "密钥预授权：Access");
  assert.equal(zh.preApprovalsLabel("Vendor number"), "Vendor number");

  const preset = (id) => AGENT_PRESETS.find((c) => c.id === id);
  assert.deepEqual(SUPPORTED_AGENTS.slice(0, LEADING_AGENT_IDS.length).map((a) => a.id), LEADING_AGENT_IDS);
  assert.deepEqual(
    SUPPORTED_AGENTS.map((a) => a.id).sort(),
    AGENT_PRESETS.filter((a) => a.id !== "custom").map((a) => a.id).sort(),
  );
  assert.equal(agentInstallCommand(preset("claude"), "unix"), "curl -fsSL https://claude.ai/install.sh | bash");
  assert.equal(agentInstallCommand(preset("claude"), "windows"), "irm 'https://claude.ai/install.ps1' | iex");
  assert.equal(agentInstallCommand(preset("codex"), "unix"), "npm install -g @openai/codex@latest");
  assert.equal(agentInstallCommand(preset("trae"), "unix"), 'sh -c "$(curl -L https://trae.cn/trae-cli/install.sh)"');
  assert.equal(agentInstallCommand(preset("amp"), "unix"), undefined);
});

test("agent quota usage, balance readings, reset credits, problem rows, and registration quota patch", () => {
  const now = Date.parse("2026-09-29T12:00:00Z");
  const at = (mins) => new Date(now + mins * 60_000).toISOString();
  const quota = (windows) => ({ remainingPercent: 14, observedAt: at(-1), expiresAt: at(10), windows });

  assert.deepEqual(agentUsageReadings(undefined, now), []);
  assert.deepEqual(agentUsageReadings({ ...quota([]), remainingPercent: 1,
    account: { allowed: true, windowless: true } },
    now).map((i) => i.value),
    ["Available"]);
  const ordered = agentUsageReadings(quota([{ label: "1w", usedPercent: 86, resetAt: at(3 * 24 * 60 + 90) },
    { label: "5h", usedPercent: 40.4, resetAt: at(134) }]),
    now);
  assert.deepEqual(ordered.map((r) => [r.label, r.value, r.detail]), [
    ["5-hour window", "40% used", "resets in 2h 14m"],
    ["Weekly", "86% used", "resets in 3d 1h"],
  ]);
  const filtered = agentUsageReadings(quota([{ label: "5h", usedPercent: 100, resetAt: at(-1) },
    { label: "7d", usedPercent: 93, resetAt: at(45) }, { usedPercent: 12 }]),
    now);
  assert.deepEqual(filtered.map((r) => [r.label, r.high]), [["Weekly", true], ["Quota", false]]);
  assert.deepEqual(agentUsageReadings(quota(undefined), now),
    [{ key: "quota", label: "Quota", value: "86% used", fraction: 0.86, high: false }]);
  assert.equal(formatResetIn(at(-5), now), "resets in 0m");
  assert.equal(formatResetIn("bad", now), undefined);

  const scoped = quota([{ label: "1w", usedPercent: 55, resetAt: at(90) },
    { label: "1w", usedPercent: 100, resetAt: at(90), scope: "Fable" }]);
  assert.deepEqual(agentUsageGlance(scoped, now).map((g) => [g.label, g.percent]), [["1w", 55], ["Fable · 1w", 100]]);
  const withResets = {
    ...quota([{ label: "5h", usedPercent: 100, resetAt: at(120) }]),
    account: { allowed: true, credits: { balance: 25800 },
      resetCredits: { availableCount: 2, nextExpiresAt: at(2 * 24 * 60 + 90) } },
  };
  assert.deepEqual(agentUsageReadings(withResets, now).slice(1), [
    { key: "credits", label: "Credits", value: "25,800 left", high: false },
    { key: "reset-credits", label: "Reset credits", value: "2 left", detail: "expires in 2d 1h", high: false },
  ]);
  assert.equal(formatResetCreditsCount({ availableCount: 1 }), "1 reset left");
  assert.equal(formatResetCreditsCount({ availableCount: 3 }), "3 resets left");
  assert.equal(formatResetCreditsCount({ availableCount: 0 }), undefined);
  assert.equal(formatExpiresIn(at(-5), now), "expired");
  assert.equal(formatExpiresIn("bad", now), undefined);

  const refused = { remainingPercent: 0, observedAt: at(-1), expiresAt: at(10), account: { allowed: false } };
  assert.deepEqual(agentUsageReadings(refused, now).map((r) => r.value), ["Refusing requests"]);
  assert.deepEqual(agentUsageGlance(refused, now), []);

  const prepaid = (amount, allowed) => ({ amount, currency: "CNY", allowed, observedAt: at(-1), expiresAt: at(10) });
  assert.deepEqual(agentBalanceReadings(undefined), []);
  assert.equal(agentBalanceReadings(prepaid(12.3, true))[0].value, "¥12.30 left");
  assert.equal(agentBalanceReadings(prepaid(0, true))[0].high, false);
  assert.equal(agentBalanceReadings(prepaid(10, false)).length, 2);

  // Problem rows folding & dismissible IDs
  const sysMeta = { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true };
  const tf = (id, retryId) => ({
    id, messageId: id, channelId: "ch-1", author: "grok", senderKind: "agent", senderInstanceId: "i",
      senderModelId: "g4",
    provenance: "system_fact", body: "failed",
    metadata: { ...sysMeta, xmatrixTurnFailure: true,
      xmatrixFailureEvidence: { category: "provider", usageLimit: {} } },
    ...(retryId ? { problemUpdate: { retryId } } : {}),
  });
  const offer = (id, sourceMessageId, retryId) => ({
    id, messageId: id, channelId: "ch-1", author: "xMatrix", senderKind: "system", provenance: "system_fact",
      body: "No Agent",
    metadata: { ...sysMeta, kind: "xmatrix.quota-retry-offer", xmatrixQuotaRetryId: retryId, sourceMessageId },
  });
  const r1 = "1".repeat(64);
  const r2 = "2".repeat(64);
  const r3 = "3".repeat(64);
  const rows = agentProblemRows([tf("f1"), offer("o1", "f1", r1), tf("f2"), offer("o2", "f2", r2), tf("f3"),
    offer("o3", "f3", r3)]);
  assert.equal(rows.length, 1);
  assert.deepEqual(collectDismissibleProblemMessageIds(rows[0]), ["f1", "o1", "f2", "o2", "f3", "o3"]);
  assert.deepEqual(collectDismissibleQuotaRetryIds(rows[0]), [r3, r1, r2]);
  assert.deepEqual(collectDismissibleProblemMessageIds({ id: "s1", messageId: "s1",
    foldedStalledNotices: [{ id: "s1", messageId: "s1" }, { id: "s2", messageId: "s2" }] }),
    ["s1", "s2"]);

  // Registration quota patch
  const key = { ownerUserId: "owner", machineId: "machine", harness: "claude" };
  const obs = "2026-10-08T12:00:00.000Z";
  const rd = (pct) => ({ quotaState: "observed", quotaObservedAt: obs, quotaSource: "provider_api",
    quotaUsages: [{ label: "5h", percent: pct }] });
  const ch = (id, reg = key) => decodeChannelSnapshot({
    id,
    memberPresence: {
      agent: { kind: "agent", registration: reg, usage: rd(10),
        instances: [{ id: `${id}-1`, status: "busy", usage: { totalTokens: 7, ...rd(10) } }] },
      person: { kind: "user", status: "online" },
    },
  });
  const chList = [ch("a"), ch("b", { ...key, machineId: "other" })];
  const patched = patchChannelsRegistrationQuota(chList, key, rd(40));
  assert.equal(firstChannelInstance(patched[0]).usage.quotaUsages[0].percent, 40);
  assert.equal(firstChannelInstance(patched[0]).usage.totalTokens, 7);
  assert.equal(patched[1], chList[1]);
  assert.equal(patchChannelsRegistrationQuota(patched, key, rd(40)), patched);
  assert.equal(firstChannelInstance(patchChannelsRegistrationQuota(patched, key,
    { quotaState: "unknown", quotaObservedAt: obs })[0]).usage.quotaUsages,
    undefined);

  // Catalog WS quota patch populates windows, scoped pools, balance, and non-zero expiry
  const ocKey = { spaceId: "space", ownerUserId: "owner", machineId: "machine-opencode", harness: "opencode" };
  const catalog = {
    capabilities: [],
    registrations: [
      { key: ocKey, state: "enabled", live: { machine: { online: true }, running: [] } },
    ],
  };
  const ocPush = {
    quotaState: "observed",
    quotaSource: "provider_api",
    quotaObservedAt: "2026-12-23T22:05:52.000Z",
    quotaUsages: [
      { label: "5h", percent: 0, resetAt: "2026-12-24T01:21:10.000Z" },
      { label: "1w", percent: 12, resetAt: "2026-12-28T00:00:00.000Z" },
      { label: "1mo", percent: 8, resetAt: "2027-01-14T20:57:54.000Z" },
    ],
  };
  const ocPatched = patchRegistrationCatalogQuota(catalog, ocKey, ocPush);
  assert.equal(ocPatched.matched, true);
  const ocQuota = ocPatched.next.registrations[0].live.quota;
  assert.equal(ocQuota.remainingPercent, 88);
  assert.equal(ocQuota.windows.length, 3);
  assert.deepEqual(ocQuota.windows.map((w) => [w.label, w.usedPercent]), [["5h", 0], ["1w", 12], ["1mo", 8]]);
  assert.ok(Date.parse(ocQuota.expiresAt) > Date.parse(ocQuota.observedAt));

  // Scoped-only WS push updates windows and picks the best available scope
  const scopedPush = {
    quotaState: "observed",
    quotaSource: "provider_api",
    quotaObservedAt: "2026-12-23T22:10:00.000Z",
    quotaUsages: [],
    scopedQuotaUsages: [
      { scope: "Gemini", label: "1w", percent: 100 },
      { scope: "Claude & GPT", label: "5h", percent: 39 },
      { scope: "Claude & GPT", label: "1w", percent: 22 },
    ],
  };
  const scopedPatched = patchRegistrationCatalogQuota(ocPatched.next, ocKey, scopedPush);
  assert.equal(scopedPatched.next.registrations[0].live.quota.remainingPercent, 61);
  assert.equal(scopedPatched.next.registrations[0].live.quota.windows.length, 3);

  // Prepaid balance push switches from quota to balance, and unknown clears both
  const balancePatched = patchRegistrationCatalogQuota(scopedPatched.next, ocKey, {
    quotaState: "observed",
    quotaSource: "provider_api",
    quotaObservedAt: "2026-12-23T22:12:00.000Z",
    quotaUsages: [],
    quotaAccount: { allowed: true, credits: { balance: 19.19, currency: "CNY" } },
  });
  assert.equal(balancePatched.next.registrations[0].live.quota, undefined);
  assert.equal(balancePatched.next.registrations[0].live.balance.amount, 19.19);
  const clearedCatalog = patchRegistrationCatalogQuota(balancePatched.next, ocKey, {
    quotaState: "unknown",
    quotaObservedAt: "2026-12-23T22:13:00.000Z",
  });
  assert.equal(clearedCatalog.next.registrations[0].live.quota, undefined);
  assert.equal(clearedCatalog.next.registrations[0].live.balance, undefined);

  // Hover card fallback: fills missing/unknown instance quota from registration live.quota, preserves tokens & newer clears
  const cardNow = Date.parse("2026-12-23T22:08:00.000Z");
  const regLive = ocPatched.next.registrations[0].live;
  const converted = registrationLiveQuotaUsage(regLive, cardNow);
  assert.equal(converted.quotaSource, "provider_api");
  assert.deepEqual(converted.quotaUsages.map((w) => [w.label, w.percent]), [["5h", 0], ["1w", 12], ["1mo", 8]]);
  assert.equal(registrationLiveQuotaUsage(regLive, Date.parse("2026-12-23T22:30:00.000Z")), undefined);

  const enrichedEmpty = resolveInstanceUsageWithRegistration({ totalTokens: 42 }, regLive, cardNow);
  assert.equal(enrichedEmpty.totalTokens, 42);
  assert.equal(enrichedEmpty.quotaUsages.length, 3);

  const enrichedAfterUnknown = resolveInstanceUsageWithRegistration(
    { quotaState: "unknown", totalTokens: 9 },
    regLive,
    cardNow,
  );
  assert.equal(enrichedAfterUnknown.totalTokens, 9);
  assert.equal(enrichedAfterUnknown.quotaUsages.length, 3);

  const keptNewerUnknown = resolveInstanceUsageWithRegistration(
    { quotaState: "unknown", quotaObservedAt: "2026-12-23T22:07:00.000Z" },
    regLive,
    cardNow,
  );
  assert.equal(keptNewerUnknown.quotaState, "unknown");
  assert.equal(keptNewerUnknown.quotaUsages, undefined);

  const keptNewerInstance = resolveInstanceUsageWithRegistration(
    { quotaSource: "provider_api", quotaState: "observed", quotaObservedAt: "2026-12-23T22:07:00.000Z",
      quotaUsages: [{ label: "5h", percent: 25 }] },
    regLive,
    cardNow,
  );
  assert.equal(keptNewerInstance.quotaUsages[0].percent, 25);
});

test("usage-tags formatting, scoped pools, proto3 zero resets, model catalog lookup, and release version status",
  () => {
  const quotaWindowLabel = compileFormatterFn("quotaWindowLabel");
  const quotaLabel = compileFormatterFn("quotaLabel", { quotaWindowLabel });
  const order = ["5h", "1w", "2h", "1mo"];
  const compareQuotaUsageForDisplay = compileFormatterFn("compareQuotaUsageForDisplay",
    { quotaLabel, quotaWindowLabel, QUOTA_DISPLAY_ORDER: order });
  const dedupeQuotaUsagesByLabel = compileFormatterFn("dedupeQuotaUsagesByLabel", { quotaLabel });
  const quotaTagKey = compileFormatterFn("quotaTagKey", { quotaLabel });
  const quotaPercent = compileFormatterFn("quotaPercent");
  const parseQuotaResetAt = compileFormatterFn("parseQuotaResetAt");
  const quotaResetHasPassed = compileFormatterFn("quotaResetHasPassed", { parseQuotaResetAt });
  const quotaAtLimit = compileFormatterFn("quotaAtLimit");
  const normalizeQuotaUsageList = compileFormatterFn("normalizeQuotaUsageList", {
    quotaPercent, parseQuotaResetAt, quotaResetHasPassed, isCodexQuotaUsage: () => false,
    quotaLabel, quotaWindowLabel, compareQuotaUsageForDisplay, dedupeQuotaUsagesByLabel,
  });
  const providerQuotaUsages = compileFormatterFn("providerQuotaUsages", { normalizeQuotaUsageList });
  const quotaAccountBalance = (acc) => (acc?.credits?.balance !== undefined && acc.credits.currency ? {
    amount: acc.credits.balance,
    currency: acc.credits.currency } : undefined);
  const providerAccountBalance = compileFormatterFn("providerAccountBalance", { quotaAccountBalance });
  const tagsFromUsage = compileFormatterFn("tagsFromUsage", {
    providerQuotaUsages, providerAccountBalance, routingQuotaScopeConstrains, quotaTagKey, quotaLabel,
    quotaTitle: (q) => quotaLabel(q), quotaPercent, quotaResetLabel: () => undefined,
    formatQuotaBalance: ({ amount, currency }) => `${currency} ${amount}`, BALANCE_TAG_KEY: "quota:balance",
    usageContextPercent: compileFormatterFn("usageContextPercent"),
  });
  const accountQuotaUsage = compileFormatterFn("accountQuotaUsage", { providerQuotaUsages, providerAccountBalance });
  const usageLimitSummary = compileFormatterFn("usageLimitSummary", {
    providerQuotaUsages, quotaPercent, quotaResetHasPassed: () => false, quotaAtLimit,
    formatPercent: (v) => `${v}%`, quotaTitle: (q) => `${quotaLabel(q)} - ${q.percent}%`, quotaLabel,
    quotaResetLabel: (q) => q.resetAt, routingQuotaScopeConstrains,
    creditsNote: compileFormatterFn("creditsNote", { formatCompactNumber: String }),
    creditsTitle: compileFormatterFn("creditsTitle", { formatCompactNumber: String }),
  });

  assert.equal(quotaTagKey({ label: "5h", resetAt: "2026-09-19T16:00:00Z" }),
    quotaTagKey({ label: "5h", resetAt: "2026-09-19T17:00:00Z" }));
  assert.deepEqual([...order].reverse().map((l) => ({ label: l })).sort(compareQuotaUsageForDisplay).slice(0,
    3).map(quotaLabel),
    ["5h", "1w", "2h"]);
  const dupes = [{ label: "5h", percent: 52, resetAt: "2026-09-19T16:00:00Z" },
    { window: "5h", percent: 68, resetAt: "2026-09-19T17:00:00Z" }];
  assert.equal(dedupeQuotaUsagesByLabel([...dupes].sort(compareQuotaUsageForDisplay))[0].percent, 68);

  const prepaid = { quotaSource: "provider_api", quotaObservedAt: "2026-10-03T21:01:00Z", quotaUsages: [],
    quotaAccount: { allowed: true, credits: { balance: 12.34, currency: "CNY" } } };
  assert.deepEqual(tagsFromUsage(prepaid),
    [{ key: "quota:balance", label: "CNY 12.34", title: "Provider balance: CNY 12.34 left" }]);
  assert.deepEqual(accountQuotaUsage(prepaid).quotaAccount, prepaid.quotaAccount);

  const ag = {
    quotaSource: "provider_api",
    quotaUsages: [],
    scopedQuotaUsages: [
      { label: "5h", percent: 38, scope: "Gemini" },
      { label: "5h", percent: 0, scope: "Claude & GPT", resetAt: "1970-01-01T00:00:00Z" },
      { label: "1w", percent: 100, scope: "Gemini" },
      { label: "1w", percent: 0, scope: "Claude & GPT", resetAt: "1970-01-01T00:00:00Z" },
    ],
  };
  assert.equal(parseQuotaResetAt("1970-01-01T00:00:00Z"), null);
  assert.equal(quotaResetHasPassed(ag.scopedQuotaUsages[1]), false);
  assert.equal(usageLimitSummary(ag, { quotaScopes: ["Gemini"] }).severity, "limit");
  assert.equal(usageLimitSummary(ag, { quotaScopes: ["Claude & GPT"] }), undefined);
  assert.deepEqual(tagsFromUsage(ag, { quotaScopes: ["Claude & GPT"] }).map((t) => t.label),
    ["Claude & GPT · 5h", "Claude & GPT · 1w"]);

  const held = { quotaState: "exhausted", quotaSource: "provider_api", quotaObservedAt: "2026-10-03T21:01:00Z",
    quotaUsages: [{ percent: 100 }] };
  assert.equal(tagsFromUsage(held)[0].label, "Quota exhausted");
  assert.equal(usageLimitSummary({ quotaSource: "provider_api", quotaUsages: [{ label: "1w", percent: 100 }],
    quotaAccount: { allowed: true, credits: { balance: 137.5 } } }).severity,
    "warning");
  assert.equal(usageLimitSummary({ quotaSource: "provider_api", quotaUsages: [{ label: "5h", percent: 20 }],
    quotaAccount: { allowed: false } }).severity,
    "limit");

  const models = [
    { id: "default", model: "claude-opus", aliases: ["opus"], isDefault: true },
    { id: "fable", model: "claude-fable", displayName: "Fable", aliases: ["default"] },
  ];
  assert.equal(agentModelEntry(models, "default").id, "default");
  assert.equal(agentModelEntry(models, " FABLE ").id, "fable");
  assert.equal(agentModelEntry(models, undefined).id, "default");

  const parseReleaseVersion = compileFormatterFn("parseReleaseVersion");
  const compareReleaseVersions = compileFormatterFn("compareReleaseVersions", { parseReleaseVersion });
  const releaseVersionStatus = compileFormatterFn("releaseVersionStatus",
    { compareReleaseVersions, betaNumber: compileFormatterFn("betaNumber") });
  assert.equal(releaseVersionStatus("2.2.0", "2.3.0"), "outdated");
  assert.equal(releaseVersionStatus("2.3.0", "2.3.0"), "current");
  assert.equal(releaseVersionStatus("2.2.1-beta.19", "2.2.1-beta.20"), "outdated");
  assert.equal(releaseVersionStatus("2.2.1-beta.20", "2.2.1"), "outdated");
  assert.equal(releaseVersionStatus(undefined, "2.3.0"), "unknown");
});

test("my-agents registrations, space commands, found-agents access, handoff candidates, and summon start", () => {
  const reg = (o = {}) => ({
    key: { spaceId: "space", ownerUserId: "owner", machineId: "m1", harness: "codex" },
    displayName: "Codex", ownerName: "Ada", machineName: "Workstation", version: 1,
    state: "enabled", models: [], routingReady: true, canManageOwnerGrant: false, canConfigureSpace: false,
      canRemoveFromSpace: false,
    ...o,
  });
  assert.deepEqual(registrationRowTitle(reg({ displayName: "codex" })), { title: "Workstation", machineInLine: false });
  assert.deepEqual(registrationRowTitle(reg({ displayName: "Reviewer" })), { title: "Reviewer", machineInLine: true });

  const now = Date.parse("2026-09-28T12:00:00Z");
  const act = (o) => registrationActivity(reg(o),
    { conversationTitle: (id) => ({ c1: "ux", c2: "hub" }[id]), now, working: new Set(["i1", "i2"]) });
  const run = (channelId,
    instanceId) => ({ instanceId, channelId, channelInstanceId: "1", since: "2026-09-28T11:00:00Z" });
  assert.equal(act({ live: { machine: { online: true }, running: [run("c1", "i1")] } }).line, "Working in #ux");
  assert.equal(act({ live: { machine: { online: true }, running: [run("c1", "i1"), run("c2", "i2")] } }).line,
    "2 working in #ux, #hub");
  assert.equal(act({ live: { machine: { online: true }, running: [],
    quota: { remainingPercent: 14, observedAt: "", expiresAt: "" } } }).line,
    "Ready · 14% quota left");
  assert.equal(act({ live: { machine: { online: true }, running: [],
    quota: { remainingPercent: 0,
      windows: [{ label: "5h", usedPercent: 100 }, { label: "1w", usedPercent: 100 }] } } }).line,
    "5h + 1w limit reached");
  assert.equal(act({ live: { machine: { online: true }, running: [],
    balance: { amount: 0, currency: "CNY", allowed: false, observedAt: "", expiresAt: "" } } }).line,
    "Out of balance");
  assert.equal(act({ live: { machine: { online: false, lastSeenAt: "2026-09-07T12:00:00Z" }, running: [] } }).line,
    "Offline · seen 21d ago");
  assert.equal(registrationStatus(reg()), null);
  assert.equal(registrationStatus(reg({ routingReady: false, routingBlocker: "owner_environment_missing" })).tone,
    "alert");
  assert.equal(registrationSettingsMode(reg({ canConfigureSpace: true })), "edit");
  assert.equal(registrationSettingsMode(reg({ canManageOwnerGrant: true })), "read");
  assert.equal(registrationSettingsMode(reg()), "none");
  assert.deepEqual(registrationSwitch(reg({ canConfigureSpace: true })), { on: true, changes: ["space-disable"] });
  assert.deepEqual(registrationSwitch(reg({ canManageOwnerGrant: true, state: "disabled", routingReady: false,
    routingBlocker: "owner_environment_disabled" })),
    { on: false, changes: ["space-enable", "enable"] });
  assert.deepEqual(machineSwitch(reg(), "owner"), { off: false, canTurnOff: true });
  assert.deepEqual(machineSwitch(reg({ state: "disabled" }), "owner"), { off: false, canTurnOff: false });
  assert.deepEqual(registrationActions(reg({ canManageOwnerGrant: true, state: "revoked" })), ["restore"]);
  assert.equal(registrationListed(reg({ state: "revoked" })), false);
  assert.equal(registrationListed(reg({ state: "revoked", canManageOwnerGrant: true })), true);
  assert.deepEqual(registrationModelChoices(reg({ modelCatalog: [{ model: "gpt-5.5", description: "F", efforts: [] }],
    models: ["gpt-5.5", "o9"] }),
    "custom").map((m) => m.model),
    ["gpt-5.5", "o9", "custom"]);

  // Space & environment commands
  const key = { spaceId: "space", ownerUserId: "owner", machineId: "m1", harness: "codex" };
  const grant = { state: "active", revision: 5, executionRevision: 5,
    limits: { models: ["old"], workspaces: ["repo:o/p"], capabilities: [] } };
  const cur = {
    key, version: 8, displayName: "Codex", canConfigureSpace: true, canManageOwnerGrant: true,
    configuration: { model: "old", instructions: "Inspect", workspaceReferences: ["repo:o/p"],
      routing: { enabled: true, models: ["old"] } },
    access: { policy: { revision: 3, limits: { models: ["old"], workspaces: ["repo:o/p"], capabilities: [] } }, grant },
  };
  assert.equal(registrationSpaceCommand(key, cur, { kind: "model", model: "new" }).configuration.model, "new");
  assert.equal(registrationSpaceCommand(key, cur,
    { kind: "configure", model: "old", displayName: "  Rev  ", workingMode: "cautious",
      instructions: "  " }).displayName,
    "Rev");
  assert.deepEqual(registrationSpaceCommand(key, cur, { kind: "restore" }),
    { key, action: "owner-grant", state: "active", expectedRevision: 5, limits: grant.limits });
  assert.deepEqual(registrationSpaceCommand(key, cur, { kind: "space-disable" }),
    { key, action: "space-state", state: "disabled", expectedRevision: 3 });
  assert.throws(() => registrationSpaceCommand(key, { ...cur, canConfigureSpace: false, canManageOwnerGrant: false },
    { kind: "space-disable" }));
  assert.deepEqual(registrationModelGrantCommand(key, cur, " new ").limits.models, ["old", "new"]);
  assert.equal(registrationModelGrantCommand(key, cur, "old"), undefined);
  const env = { schemaVersion: 1, enabled: true, models: ["old"], description: "", availability: "unknown",
    capabilities: [], launch: { runtime: "codex", runtimeArgs: [] } };
  const dis = registrationEnvironmentCommand({ key: { ownerUserId: "owner", machineId: "m1", harness: "codex" },
    version: 4, environment: env },
    { kind: "disable" });
  assert.equal(dis.environment.enabled, false);
  assert.throws(() => registrationEnvironmentCommand({ key: { ownerUserId: "owner", machineId: "m1", harness: "codex" },
    version: 0, environment: null },
    { kind: "enable" }),
    /not set up/u);

  // Found agents access
  const codex = agentPresetById("codex");
  const deepseek = agentPresetById("deepseek");
  const codexPending = deriveInlineCandidateAccess(codex, undefined, true);
  assert.deepEqual(compactFullAccessTokens(codexPending.fullAccess),
    ["sandbox=danger-full-access", "approvalPolicy=never"]);
  assert.equal(effectiveInlineMode(deriveInlineCandidateAccess(deepseek, {}, false), "ask"), "full");
  const confirmedSt = { key: { ownerUserId: "u1", machineId: "m1", harness: "codex" }, version: 2,
    environment: { schemaVersion: 1, enabled: true, models: [], description: "", availability: "unknown",
      capabilities: [], launch: { runtime: "codex", runtimeArgs: [], access: "ask" } },
      accessModes: ["full", "ask"] };
  assert.equal(isResolvedEnvironmentState(confirmedSt), true);
  assert.equal(isResolvedEnvironmentState({}), false);
  const accA = deriveInlineCandidateAccess(codex, { version: 0, environment: null }, false);
  const confMap = buildConfirmedAccessMap(
    [{ id: "mac", key: { machineId: "mac", harness: "codex" } },
      { id: "lin", key: { machineId: "lin", harness: "codex" } }],
    new Map([["mac", accA], ["lin", accA]]),
    new Map([["mac", "ask"], ["lin", "full"]]),
  );
  assert.equal(confMap.get(accessConfirmationKey({ machineId: "mac", harness: "codex" })), "ask");
  assert.equal(lookupConfirmedAccess(confMap, { machineId: "lin", harness: "codex" }), "full");
  assert.equal(lookupConfirmedAccess(new Map([["codex", "ask"]]), { machineId: "x", harness: "codex" }), "ask");
  const cands = [
    { id: "cl", loginState: "signed_out", preset: { displayName: "Claude" }, machineName: "Mac" },
    { id: "cx", loginState: "signed_in", preset: { displayName: "Codex" }, machineName: "Mac" },
  ];
  assert.deepEqual(orderFoundCandidates(cands).map((c) => c.id), ["cx", "cl"]);
  assert.equal(isCandidateSignedOut(cands[0]), true);
  assert.equal(isCandidateSelected(cands[1], new Map()), true);
  assert.equal(isCandidateSelected(cands[0], new Map([["cl", true]])), true);

  // Handoff candidates & summon start
  assert.equal(stripInstanceOrdinalSuffix("＠antigravity:3"), "antigravity");
  const ho = buildHandoffSuccessorOptions([
    { key: { spaceId: "s", ownerUserId: "u1", machineId: "ma", harness: "codex" }, displayName: "Codex",
      machineName: "Mac", state: "enabled" },
    { key: { spaceId: "s", ownerUserId: "u1", machineId: "mb", harness: "codex" }, displayName: "Codex",
      machineName: "Srv", state: "enabled" },
    { key: { spaceId: "s", ownerUserId: "u1", machineId: "ma", harness: "claude" }, displayName: "Claude",
      machineName: "Mac", state: "enabled" },
    { key: { spaceId: "s", ownerUserId: "u1", machineId: "mb", harness: "gemini" }, displayName: "Gemini",
      machineName: "Srv", state: "disabled" },
  ], { harness: "codex", machineId: "ma", ownerUserId: "u1" });
  assert.deepEqual(ho.map((x) => x.agent), ["auto", "claude", "codex"]);
  assert.match(formatHandoffError({ code: "handoff_kept_quota_exhausted", sourceLabel: "codex:1",
    successorAgent: "claude", locale: "zh" }),
    /@claude/u);
  assert.match(formatHandoffError({ detail: "handoff_kept_unavailable", sourceLabel: "@codex:1", successorAgent: "auto",
    locale: "en" }),
    /Auto/u);
  assert.match(formatHandoffError({ code: "handoff_same_agent", sourceLabel: "codex:1", successorAgent: "codex",
    locale: "en" }),
    /@codex:1/u);

  for (const code of ["launch_not_requested", "summon_intent_explanation", "summon_intent_reference",
    "summon_intent_example"]) {
    assert.equal(mentionOnly(code), true);
  }
  assert.equal(mentionOnly("summon_intent_summon"), false);
  const sent = "2026-09-26T10:00:00.000Z";
  const t0 = Date.parse(sent);
  assert.equal(summonStartingUntil(sent, t0 + 1_000), t0 + SUMMON_STARTING_WINDOW_MS);
  assert.equal(summonStartingUntil(sent, t0 + SUMMON_STARTING_WINDOW_MS + 1), undefined);
  assert.equal(summonStartingUntil("bad", t0), undefined);
  const sv = summonView({
    launchId: "l", sourceMessageId: "m", channelId: "c", targetName: "claude", launchKind: "agent_mention_spawn",
    runId: "r", instanceId: "i", state: "connected", attempt: 0, retryable: false, createdAt: sent, updatedAt: sent,
      connectedAt: sent,
  });
  assert.equal(sv.steps[0].label, "Environment selected");
});

test("Jev decision trace readings, placement reasons, and Jev filled tags & handoff announcements", () => {
  const NOW = "2026-10-06T08:45:00.000Z";
  const LATER = "2026-10-06T08:45:02.000Z";
  const started = (id, at, questions) => ({
    refId: `decision:${id}:started`,
    payload: {
      version: 1, decisionId: id, status: "started", at,
      input: { state: { summon: { text: "@auto" }, message: "@auto fix",
        channelContext: { hierarchy: [{ name: "general" }], messages: [{ sentAt: NOW, body: "CI red" }],
          historyTruncated: true } },
        questions },
    },
  });
  const finished = (id, at, answers, status = "succeeded", extra = {}) => ({
    refId: `decision:${id}:${status}`,
    payload: { version: 1, decisionId: id, status, at, answers, ...extra },
  });

  const readings = jevReadings([
    finished("second", LATER, { modelEffort: { choice: "model_1", probabilities: { model_0: 0.3, model_1: 0.7 } } }),
    started("second", LATER,
      { modelEffort: { type: "choice", instructions: "Pick",
        criteria: { model_0: JSON.stringify({ model: "gpt-5.5", effort: "high" }),
          model_1: JSON.stringify({ model: "", default: true }) } } }),
    finished("first", NOW, { harness: { choice: "h0", probabilities: { h0: 0.8 } } }, "succeeded",
      { model: "vendor/router" }),
    started("first", NOW, { harness: { criteria: { h0: JSON.stringify({ harness: "codex", models: ["gpt-5.5"] }) } } }),
    { refId: "bad", payload: null },
  ]);
  const decisions = jevDecisions(readings);
  assert.equal(decisions.length, 1);
  assert.deepEqual(decisions[0].questions.map((q) => [q.label, q.model]),
    [["Harness", "vendor/router"], ["Model", undefined]]);
  assert.equal(decisions[0].questions[1].options[0].title, "Harness default");

  const fit = jevReadings([
    { refId: "d:f:s",
      payload: { decisionId: "f", status: "started", at: NOW,
        input: { state: { message: "x" },
          questions: { fit_0: { type: "score", instructions: `Harness: ${JSON.stringify({ harness: "claude" })}`,
            criteria: ["Unsuitable: a", "Capable: b", "Strong fit: c", "Asked for: d"] } } } } },
    { refId: "d:f:e",
      payload: { decisionId: "f", status: "succeeded", at: LATER,
        answers: { fit_0: { score: 2.05, probabilities: { 0: 0.1, 1: 0.32, 2: 0.01, 3: 0.57 } } } } },
  ]);
  assert.equal(fit[0].questions[0].options.find((o) => o.selected).title, "Asked for");

  const mkP = (harness, machineName, fitVal, headroom,
    extra = {}) => ({ harness, machineId: `${harness}@${machineName}`, machineName, fit: fitVal, headroom,
      frontier: true, utility: 0, ...extra });
  assert.equal(placementReason([mkP("codex", "idle", 1 / 3, 0.85), mkP("claude", "busy", 0.68, -0.05)], true),
    "claude fits better, but busy is overloaded");
  assert.equal(placementReason([mkP("claude", "warm", 0.68, 0.4, { described: true }),
    mkP("codex", "idle", 1 / 3, 0.85)],
    true),
    "Best suited, with 40% room. Its description was read");
  assert.equal(placementReason([mkP("claude", "idle", 1 / 3, 0.5, { responseLatencyMs: 22_000 }),
    mkP("grok", "idle", 1 / 3, 0.9, { responseLatencyMs: 60_000 })],
    true),
    "grok fits as well but usually takes 60s to reply; claude takes 22s");
  assert.equal(placementReason([mkP("ag", "srv", 1 / 3, 0.5, { startupLatencyMs: 4_350 }),
    mkP("ag", "ws", 1 / 3, 0.9, { startupLatencyMs: 8_400 })],
    true),
    "ws usually takes 8.4s to start ag; srv takes 4.3s");
  assert.equal(placementReason([mkP("claude", "warm", 1 / 3, 0.4),
    mkP("grok", "mac", 1 / 3, 0.9, { startupFailedAt: NOW })],
    true),
    "grok on mac failed to start in the last 30 minutes, so it goes last");
  assert.equal(placementReason([mkP("claude", "warm", 1 / 3, 0.4),
    mkP("cursor", "studio", 1 / 3, 0.9, { unansweredAt: NOW })],
    true),
    "cursor on studio ended its last summons without a reply, so it goes last");
  assert.equal(placementReason([mkP("oc", "desk", 1 / 3, 0.4),
    mkP("claude", "srv", 1 / 3, 0.9, { machineUnansweredAt: NOW })],
    true),
    "srv left the last command sent to it unanswered, so claude there goes last");
  assert.deepEqual([fitLevel(0), fitLevel(0.32), fitLevel(0.68), fitLevel(1)],
    ["Unsuitable", "Capable", "Strong fit", "Asked for"]);
  assert.deepEqual([roomText(undefined), roomText(-0.2), roomText(0.414)], ["room unknown", "overloaded", "41% room"]);

  // Jev filled tags
  const DIGEST = "a".repeat(64);
  const ev = (extra = {}) => ({
    rubricVersion: "registration-parameters-v7", evaluatedAt: NOW, inputDigest: DIGEST,
    selections: { model: "grok-4", effort: "high", workspaceKind: "repo", repo: "LambdaLabsHQ/xmatrix" },
    choices: [{ key: "modelEffort", selected: "m1", probabilities: { m1: 0.8 } },
      { key: "workspace", selected: "w0", probabilities: { w0: 1 } }],
    harness: { inputDigest: DIGEST, selected: "grok", probabilities: { grok: 0.7 } },
    ...extra,
  });
  const m = (tags, error) => ({ start: 0, end: 0, text: "", tags, conditions: [], ...(error ? { error } : {}) });
  const filled = jevFilledTags(m({}), ev(), "Workstation");
  assert.deepEqual(filled.map((t) => t.field), ["harness", "model", "effort", "repo", "machine"]);
  assert.equal(jevFilledAnnouncement(filled),
    "xMatrix filled harness:grok, model:grok-4, effort:high, repo:LambdaLabsHQ/xmatrix. Routing filled machine:Workstation");
  assert.deepEqual(jevFilledTags(m({ harness: "grok", repo: "o/r", model: "opus", machine: "L" }), ev(),
    "Workstation").map((t) => t.field),
    ["effort"]);
  assert.equal(decidedMachineLabel({ selected: { machineId: "m:1", machineLabel: "星豆号" } }), "星豆号");
  assert.equal(decidedMachineLabel({ recorded: { id: "m:1", name: "Registered machine" } }), undefined);
  assert.equal(launchMachineLabel({ rows: [{ selected: true, machineId: "m:1", machineLabel: "星豆号" }] }), "星豆号");
  assert.deepEqual(jevFilledTagsForHandoff("auto", ev(), "Workstation",
    { machine: "L", model: "grok-4" }).map((t) => t.field),
    ["harness", "effort", "repo"]);
  assert.deepEqual(jevFilledTags(m({}, "bad"), ev()), []);
  assert.equal(jevFilledAnnouncement([]), undefined);

  const joint = ev({
    rubricVersion: "registration-parameters-v10", harness: undefined,
    fit: { inputDigest: DIGEST,
      scores: { codex: { score: 1, probabilities: {} }, claude: { score: 1, probabilities: {} } } },
    placement: { profile: "balanced",
      ranking: [{ harness: "codex", machineId: "m", fit: 1 / 3, headroom: 0.86, frontier: true, utility: 0.334 }] },
  });
  assert.deepEqual(jevFilledTags(m({}), joint, "idle").slice(-2),
    [{ field: "harness", value: "codex", source: "routing" }, { field: "machine", value: "idle", source: "routing" }]);

  for (let i = 0; i < 140; i += 1) noteJevReading(`b:${i}`);
  assert.equal(jevFillShouldArrive("b:0"), false);
  assert.equal(jevFillShouldArrive("b:139"), true);
  for (let i = 12; i < 140; i += 1) consumeJevFillArrival(`b:${i}`);
  assert.equal(jevFillShouldArrive("b:139"), false);
});
