const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { agentModelEntry, routingQuotaScopeConstrains } = require("@xmatrix/protocol");

const source = fs.readFileSync(path.join(__dirname, "workspace-shell-formatters.tsx"), "utf8");

function compileFunction(name, dependencies = {}) {
  const file = ts.createSourceFile("formatters.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declaration = file.statements.find((statement) =>
    ts.isFunctionDeclaration(statement) && statement.name?.text === name);
  assert.ok(declaration, `${name} declaration`);
  const compiled = ts.transpileModule(declaration.getText(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exported = {};
  new Function("exports", ...Object.keys(dependencies), compiled)(
    exported,
    ...Object.values(dependencies),
  );
  return exported[name] ?? new Function(...Object.keys(dependencies), `${compiled}; return ${name};`)(
    ...Object.values(dependencies));
}

const quotaWindowLabel = compileFunction("quotaWindowLabel");
const quotaLabel = compileFunction("quotaLabel", { quotaWindowLabel });

function quotaDisplayFixture() {
  const order = ["5h", "1w", "2h", "1mo"];
  return { order, compareQuotaUsageForDisplay: compileFunction("compareQuotaUsageForDisplay", {
    quotaLabel, quotaWindowLabel, QUOTA_DISPLAY_ORDER: order,
  }) };
}

test("quota tag identity survives a rolling reset timestamp", () => {
  const quotaTagKey = compileFunction("quotaTagKey", { quotaLabel });
  assert.equal(
    quotaTagKey({ label: "5h", resetAt: "2026-09-19T16:00:00Z" }),
    quotaTagKey({ label: "5h", resetAt: "2026-09-19T17:00:00Z" }),
  );
});

test("quota display selection is independent of provider array order", () => {
  const { order, compareQuotaUsageForDisplay } = quotaDisplayFixture();
  const quotas = order.map((label) => ({ label }));
  const visible = (value) => value.sort(compareQuotaUsageForDisplay).slice(0, 3).map(quotaLabel);
  assert.deepEqual(visible([...quotas]), ["5h", "1w", "2h"]);
  assert.deepEqual(visible([...quotas].reverse()), ["5h", "1w", "2h"]);
});

test("duplicate label and window forms cannot produce duplicate React keys", () => {
  const quotaTagKey = compileFunction("quotaTagKey", { quotaLabel });
  const dedupeQuotaUsagesByLabel = compileFunction("dedupeQuotaUsagesByLabel", { quotaLabel });
  const quotas = dedupeQuotaUsagesByLabel([
    { label: "5h", resetAt: "2026-09-19T16:00:00Z" },
    { window: "5h", resetAt: "2026-09-19T17:00:00Z" },
    { label: "1w" },
  ]);
  const keys = quotas.map(quotaTagKey);
  assert.deepEqual(keys, ["quota:5h", "quota:1w"]);
  assert.equal(new Set(keys).size, keys.length);
});

test("duplicate quota values resolve identically when provider order changes", () => {
  const { compareQuotaUsageForDisplay } = quotaDisplayFixture();
  const dedupeQuotaUsagesByLabel = compileFunction("dedupeQuotaUsagesByLabel", { quotaLabel });
  const quotas = [
    { label: "5h", percent: 52, resetAt: "2026-09-19T16:00:00Z" },
    { window: "5h", percent: 68, resetAt: "2026-09-19T17:00:00Z" },
  ];
  const selectedPercent = (value) =>
    dedupeQuotaUsagesByLabel(value.sort(compareQuotaUsageForDisplay))[0].percent;
  assert.equal(selectedPercent([...quotas]), 68);
  assert.equal(selectedPercent([...quotas].reverse()), 68);

  const sameReset = quotas.map((quota) => ({ ...quota, resetAt: "2026-09-19T17:00:00Z" }));
  assert.equal(selectedPercent([...sameReset]), 68);
  assert.equal(selectedPercent([...sameReset].reverse()), 68);
});

function usageTagFixture(providerQuotaUsages) {
  const quotaAccountBalance = (account) => account?.credits?.balance !== undefined && account.credits.currency
    ? { amount: account.credits.balance, currency: account.credits.currency } : undefined;
  const providerAccountBalance = compileFunction("providerAccountBalance", { quotaAccountBalance });
  const quotaTagKey = compileFunction("quotaTagKey", { quotaLabel });
  const quotaPercent = compileFunction("quotaPercent");
  return {
    tagsFromUsage: compileFunction("tagsFromUsage", { providerQuotaUsages, providerAccountBalance,
      routingQuotaScopeConstrains, quotaTagKey, quotaLabel,
      quotaTitle: (quota) => quotaLabel(quota), quotaPercent, quotaResetLabel: () => undefined,
      formatQuotaBalance: ({ amount, currency }) => `${currency} ${amount}`, BALANCE_TAG_KEY: "quota:balance",
      usageContextPercent: compileFunction("usageContextPercent") }),
    accountQuotaUsage: compileFunction("accountQuotaUsage", { providerQuotaUsages, providerAccountBalance }),
  };
}

test("a prepaid balance is a tag of its own, with no meter and no window", () => {
  const { tagsFromUsage, accountQuotaUsage } = usageTagFixture(() => []);
  const prepaid = { quotaSource: "provider_api", quotaObservedAt: "2026-10-03T21:01:00Z", quotaUsages: [],
    quotaAccount: { allowed: true, credits: { balance: 12.34, currency: "CNY" } } };
  assert.deepEqual(tagsFromUsage(prepaid),
    [{ key: "quota:balance", label: "CNY 12.34", title: "Provider balance: CNY 12.34 left" }]);
  assert.deepEqual(accountQuotaUsage(prepaid).quotaAccount, prepaid.quotaAccount);
  assert.deepEqual(tagsFromUsage({ ...prepaid, quotaSource: undefined }), [], "only a provider read is a balance");
  assert.deepEqual(tagsFromUsage({ ...prepaid, quotaAccount: { credits: { balance: 40 } } }), [],
    "credit units are not money");
});

test("a model's own window is shown with its scope after the account's, and is no account limit", () => {
  const parseQuotaResetAt = compileFunction("parseQuotaResetAt");
  const quotaResetHasPassed = compileFunction("quotaResetHasPassed", { parseQuotaResetAt });
  const normalizeQuotaUsageList = compileFunction("normalizeQuotaUsageList", {
    quotaPercent: compileFunction("quotaPercent"), parseQuotaResetAt, quotaResetHasPassed: () => false,
    isCodexQuotaUsage: () => false, quotaLabel, quotaWindowLabel,
    compareQuotaUsageForDisplay: quotaDisplayFixture().compareQuotaUsageForDisplay,
    dedupeQuotaUsagesByLabel: compileFunction("dedupeQuotaUsagesByLabel", { quotaLabel }),
  });
  const providerQuotaUsages = compileFunction("providerQuotaUsages", { normalizeQuotaUsageList });
  const { tagsFromUsage } = usageTagFixture(providerQuotaUsages);
  const usage = { quotaSource: "provider_api", quotaUsages: [{ label: "seven_day", percent: 55 }, { label: "5h", percent: 3 }],
    scopedQuotaUsages: [{ label: "1w", percent: 100, scope: "Fable" }] };
  assert.deepEqual(providerQuotaUsages(usage).map(quotaLabel), ["5h", "1w", "Fable · 1w"]);
  assert.deepEqual(tagsFromUsage(usage, { quotaScopes: ["Opus"] }).map((tag) => tag.label), ["5h", "1w"],
    "Opus sees account windows without Fable's own week");
  assert.deepEqual(tagsFromUsage(usage, { quotaScopes: ["Fable"] }).map((tag) => tag.label), ["5h", "1w", "Fable · 1w"],
    "Fable sees both account windows and its own week");
  const usageLimitSummary = compileFunction("usageLimitSummary", {
    providerQuotaUsages, quotaPercent: compileFunction("quotaPercent"), quotaResetHasPassed: () => false,
    quotaAtLimit: compileFunction("quotaAtLimit"), formatPercent: (value) => `${value}%`,
    quotaTitle: (quota) => quotaLabel(quota), quotaLabel, quotaResetLabel: () => undefined, routingQuotaScopeConstrains,
  });
  assert.equal(usageLimitSummary(usage), undefined, "Fable's week used up leaves the account below its limit");
  assert.equal(usageLimitSummary(usage, { quotaScopes: ["Opus"] }), undefined, "nor another model");
  const fable = usageLimitSummary(usage, { quotaScopes: ["fable"] });
  assert.equal(fable?.severity, "limit", "but it is the limit of a Fable instance, as the Hub refuses it");
  assert.equal(fable?.window, "Fable · 1w");
  assert.equal(usageLimitSummary({ ...usage, quotaAccount: { allowed: true } }, { quotaScopes: ["Fable"] })?.severity,
    "limit", "an account still served on another model does not lift Fable's own week");

  // Cursor reports only its Auto and API pools, as scoped windows (#1725).
  const cursor = { quotaSource: "provider_api", quotaUsages: [],
    scopedQuotaUsages: [{ label: "1mo", percent: 100, scope: "Auto" }, { label: "1mo", percent: 100, scope: "API" }] };
  assert.equal(usageLimitSummary(cursor, { quotaScopes: ["Auto"] })?.severity, "limit");
  assert.equal(usageLimitSummary(cursor, { quotaScopes: ["API"] })?.severity, "limit");
  const autoLeft = { ...cursor, scopedQuotaUsages: [{ label: "1mo", percent: 40, scope: "Auto" }, cursor.scopedQuotaUsages[1]] };
  assert.equal(usageLimitSummary(autoLeft, { quotaScopes: ["Auto"] }), undefined, "an Auto model still has its pool");

  // Antigravity reports four scoped windows (two pools x 5h/1w); the fourth
  // window (`Gemini · 1w`) must survive display normalization and limit verdicts.
  const antigravity = {
    quotaSource: "provider_api",
    quotaUsages: [],
    scopedQuotaUsages: [
      { label: "5h", percent: 38, scope: "Gemini" },
      { label: "5h", percent: 0, scope: "Claude & GPT" },
      { label: "1w", percent: 100, scope: "Gemini" },
      { label: "1w", percent: 0, scope: "Claude & GPT" },
    ],
  };
  assert.deepEqual(
    providerQuotaUsages(antigravity).map(quotaLabel),
    ["Claude & GPT · 5h", "Gemini · 5h", "Claude & GPT · 1w", "Gemini · 1w"],
  );
  const geminiLimit = usageLimitSummary(antigravity, { quotaScopes: ["Gemini"] });
  assert.equal(geminiLimit?.severity, "limit");
  assert.equal(geminiLimit?.window, "Gemini · 1w");
  assert.equal(usageLimitSummary(antigravity, { quotaScopes: ["Claude & GPT"] }), undefined);
  assert.deepEqual(
    tagsFromUsage(antigravity, { quotaScopes: ["Claude & GPT"] }).map((tag) => tag.label),
    ["Claude & GPT · 5h", "Claude & GPT · 1w"],
    "an Antigravity Opus instance shows only Claude & GPT windows, never Gemini's exhausted week",
  );
  assert.deepEqual(
    tagsFromUsage(antigravity, { quotaScopes: ["Gemini"] }).map((tag) => tag.label),
    ["Gemini · 5h", "Gemini · 1w"],
    "an Antigravity Gemini instance shows only Gemini windows",
  );

  // Proto3 zero timestamp ("1970-01-01T00:00:00Z") on an untouched Antigravity
  // pool is an unset reset time, not an expired window from 1970.
  assert.equal(parseQuotaResetAt("1970-01-01T00:00:00Z"), null);
  assert.equal(parseQuotaResetAt("0"), null);
  assert.equal(quotaResetHasPassed({ label: "1w", percent: 0, scope: "Claude & GPT", resetAt: "1970-01-01T00:00:00Z" }), false);
  const liveNormalizer = compileFunction("normalizeQuotaUsageList", {
    quotaPercent: compileFunction("quotaPercent"), parseQuotaResetAt, quotaResetHasPassed,
    isCodexQuotaUsage: () => false, quotaLabel, quotaWindowLabel,
    compareQuotaUsageForDisplay: quotaDisplayFixture().compareQuotaUsageForDisplay,
    dedupeQuotaUsagesByLabel: compileFunction("dedupeQuotaUsagesByLabel", { quotaLabel }),
  });
  const untouched = liveNormalizer([
    { label: "5h", percent: 0, scope: "Claude & GPT", resetAt: "1970-01-01T00:00:00Z" },
    { label: "1w", percent: 0, scope: "Claude & GPT", resetAt: "1970-01-01T00:00:00Z" },
  ]);
  assert.deepEqual(untouched.map((q) => ({ label: quotaLabel(q), percent: q.percent, resetAt: q.resetAt })), [
    { label: "Claude & GPT · 5h", percent: 0, resetAt: undefined },
    { label: "Claude & GPT · 1w", percent: 0, resetAt: undefined },
  ]);
});

test("an instance's model is its catalog entry: exact selector first, else any name, else the default", () => {
  const models = [
    { id: "default", model: "claude-opus", aliases: ["opus"], quotaScopes: ["Opus"], isDefault: true },
    { id: "fable", model: "claude-fable", displayName: "Fable", aliases: ["default"], quotaScopes: ["Fable"] },
  ];
  assert.equal(agentModelEntry(models, "default")?.id, "default", "an exact selector wins over an alias");
  assert.equal(agentModelEntry(models, " FABLE ")?.id, "fable");
  assert.equal(agentModelEntry(models, "claude-opus")?.id, "default");
  assert.equal(agentModelEntry(models, undefined)?.id, "default", "no model runs the runtime default");
  assert.equal(agentModelEntry(models, "gpt-5"), undefined, "an unlisted model has no entry");
  assert.equal(agentModelEntry(undefined, "fable"), undefined);
});

test("an authoritative unnamed hold shows quota exhaustion without inventing a window", () => {
  const parseQuotaResetAt = compileFunction("parseQuotaResetAt");
  const normalizeQuotaUsageList = compileFunction("normalizeQuotaUsageList", {
    quotaPercent: compileFunction("quotaPercent"), parseQuotaResetAt, quotaResetHasPassed: () => false,
    isCodexQuotaUsage: () => false, quotaLabel, quotaWindowLabel, compareQuotaUsageForDisplay: () => 0,
    dedupeQuotaUsagesByLabel: compileFunction("dedupeQuotaUsagesByLabel", { quotaLabel }),
  });
  const providerQuotaUsages = compileFunction("providerQuotaUsages", { normalizeQuotaUsageList });
  const { tagsFromUsage, accountQuotaUsage } = usageTagFixture(providerQuotaUsages);
  const usageLimitSummary = compileFunction("usageLimitSummary");
  const held = { quotaState: "exhausted", quotaSource: "provider_api",
    quotaObservedAt: "2026-10-03T21:01:00Z", quotaUsages: [{ percent: 100 }] };
  assert.deepEqual(providerQuotaUsages(held), [], "the hold does not acquire a 5h or weekly name");
  assert.equal(tagsFromUsage(held)[0].label, "Quota exhausted");
  assert.equal(usageLimitSummary(accountQuotaUsage(held)).severity, "limit");
  assert.deepEqual(tagsFromUsage({ ...held, quotaState: undefined }), [], "raw unnamed percentages cannot invent exhaustion authority");
});

test("the provider's verdict on the account decides whether a used-up window is a limit", () => {
  const quotaPercent = (quota) => quota.percent;
  const quotaAtLimit = compileFunction("quotaAtLimit");
  const usageLimitSummary = compileFunction("usageLimitSummary", {
    providerQuotaUsages: (usage) => usage?.quotaUsages ?? [], quotaPercent, quotaResetHasPassed: () => false,
    quotaResetLabel: (quota) => quota.resetAt, quotaLabel: (quota) => quota.label,
    creditsNote: compileFunction("creditsNote", { formatCompactNumber: String }),
    quotaAtLimit, quotaTitle: (quota) => `${quota.label} - ${quota.percent}%`, formatPercent: (value) => `${value}%`,
    creditsTitle: compileFunction("creditsTitle", { formatCompactNumber: String }),
  });
  const week = { quotaSource: "provider_api", quotaUsages: [{ label: "1w", percent: 100 }] };
  assert.equal(usageLimitSummary(week).severity, "limit", "without a verdict a used-up window is a limit");
  assert.deepEqual(usageLimitSummary({ ...week, quotaAccount: { allowed: true, credits: { balance: 137.5 } } }),
    { label: "credits", severity: "warning", title: "On credits: 1w - 100% - 137.5 credits left",
      window: "1w", percent: 100, note: "137.5 credits", credits: true },
    "credits ride on the used-up window's tag");
  const fine = { quotaSource: "provider_api", quotaUsages: [{ label: "5h", percent: 20 }], quotaAccount: { allowed: false } };
  assert.equal(usageLimitSummary(fine).severity, "limit", "a refusal is a limit whatever the windows say");
  assert.equal(usageLimitSummary({ ...week, quotaUsages: [{ label: "1w", percent: 100, resetAt: "10/10 05:28" }] }).note,
    "10/10 05:28", "a limit tells its window's tag when it comes back");
  assert.equal(usageLimitSummary({ ...week, quotaAccount: { allowed: true, credits: { unlimited: true } } }).note, "credits");
});

function releaseVersionStatusFixture() {
  const parseReleaseVersion = compileFunction("parseReleaseVersion");
  const compareReleaseVersions = compileFunction("compareReleaseVersions", { parseReleaseVersion });
  const betaNumber = compileFunction("betaNumber");
  return compileFunction("releaseVersionStatus", { compareReleaseVersions, betaNumber });
}

test("a stable build is outdated only behind the newest stable release", () => {
  const releaseVersionStatus = releaseVersionStatusFixture();
  assert.equal(releaseVersionStatus("2.2.0", "2.3.0"), "outdated");
  assert.equal(releaseVersionStatus("2.3.0", "2.3.0"), "current");
  assert.equal(releaseVersionStatus(undefined, "2.3.0"), "unknown");
});

test("a beta is ordered by its number within one release", () => {
  const releaseVersionStatus = releaseVersionStatusFixture();
  assert.equal(releaseVersionStatus("2.2.1-beta.19", "2.2.1-beta.20"), "outdated");
  assert.equal(releaseVersionStatus("2.2.1-beta.20", "2.2.1-beta.20"), "current");
  assert.equal(releaseVersionStatus("2.1.1-beta.23", "2.2.1-beta.20"), "outdated");
  assert.equal(releaseVersionStatus("2.2.1-beta.20", "2.2.1"), "outdated");
});
