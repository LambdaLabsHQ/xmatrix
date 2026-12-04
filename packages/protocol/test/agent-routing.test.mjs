import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAgentRoutingDeclaration, parsePresentedRoutingDecision, routingDecisionCopy, routingQuotaObservation,
  routingScopedQuotaExpiry, ROUTING_QUOTA_MAX_AGE_MS, machineResourceObservation, hostObservedRequirements, routingModelCatalogObservation } from '../dist/agent-routing.js';

const now = Date.parse('2026-09-19T20:00:00Z');
const routingDeclaration = { schemaVersion: 1, enabled: true, models: ['model-a'], description: '',
  availability: 'unattended', maxConcurrent: 2, capabilities: [] };

test('canonical model aliases stay inside the explicitly registered model set', () => {
  const declaration = routingDeclaration;
  assert.equal(parseAgentRoutingDeclaration({ ...declaration, modelAliases: { 'model-a': 'provider/model-a' } }).modelAliases['model-a'], 'provider/model-a');
  assert.throws(() => parseAgentRoutingDeclaration({ ...declaration, modelAliases: { 'unregistered': 'another-model' } }));
});

test('declarations cannot smuggle credentials or live observations', () => {
  const declaration = routingDeclaration;
  assert.deepEqual(parseAgentRoutingDeclaration({ ...declaration, online: true }), parseAgentRoutingDeclaration(declaration));
  assert.deepEqual(parseAgentRoutingDeclaration({ ...declaration, apiKey: 'not-a-real-key' }), parseAgentRoutingDeclaration(declaration));
  assert.throws(() => parseAgentRoutingDeclaration({ ...declaration, models: ['model-a', 'model-a'] }));
});

test('a persisted provider quota reading survives an idle environment up to the bounded maximum age', () => {
  const observedAt = '2026-09-19T19:55:00Z';
  const usage = { quotaSource: 'provider_api', quotaObservedAt: observedAt,
    quotaUsages: [{ percent: 25, reset_at: '2026-09-19T21:00:00Z' }, { percent: 40, reset_at: '2026-09-20T00:00:00Z' }] };
  const quota = routingQuotaObservation(usage, now);
  assert.equal(quota.value, 60);
  assert.equal(quota.observedAt, new Date(observedAt).toISOString());
  // Five minutes old and no Instance is connected: still readable, not unknown.
  // A distant window reset does not extend it past the maximum age.
  assert.equal(quota.expiresAt, new Date(now - 5 * 60_000 + ROUTING_QUOTA_MAX_AGE_MS).toISOString());
  assert.equal(quota.source, 'provider');
});

test('a prepaid account has no window: its balance and the provider verdict are the headroom', () => {
  const observedAt = '2026-09-19T19:55:00Z';
  const prepaid = (allowed, balance, currency = 'CNY') => routingQuotaObservation({ quotaSource: 'provider_api',
    quotaObservedAt: observedAt, quotaAccount: { ...(allowed === undefined ? {} : { allowed }),
      credits: { balance, ...(currency ? { currency } : {}) } } }, now);
  assert.equal(prepaid(true, 12.34).value, 100);
  assert.equal(prepaid(true, 12.34).expiresAt, new Date(Date.parse(observedAt) + ROUTING_QUOTA_MAX_AGE_MS).toISOString());
  assert.equal(prepaid(false, 12.34).value, 0);
  assert.equal(prepaid(undefined, 0).value, 0);
  assert.equal(prepaid(undefined, 3).value, 100);
  // Credit units without a currency are not a prepaid balance, and say nothing without a window.
  assert.equal(prepaid(true, 40, null), undefined);
});

test('the provider verdict on the account outranks its windows', () => {
  const observedAt = '2026-09-19T19:55:00Z';
  const week = { quotaSource: 'provider_api', quotaObservedAt: observedAt,
    quotaUsages: [{ percent: 100, reset_at: '2026-09-25T00:00:00Z' }] };
  // Used up and nothing more said: a hold until the reset.
  assert.equal(routingQuotaObservation(week, now).value, 0);
  assert.equal(routingQuotaObservation(week, now).expiresAt, new Date('2026-09-25T00:00:00Z').toISOString());
  // Still served on credits: eligible, after any window headroom, and read again soon.
  const served = routingQuotaObservation({ ...week, quotaAccount: { allowed: true, credits: { balance: 12 } } }, now);
  assert.equal(served.value, 1);
  assert.equal(served.expiresAt, new Date(Date.parse(observedAt) + ROUTING_QUOTA_MAX_AGE_MS).toISOString());
  // Refused: no headroom whatever the windows say.
  assert.equal(routingQuotaObservation({ ...week, quotaUsages: [{ percent: 20 }], quotaAccount: { allowed: false } }, now).value, 0);
});

test('an earlier window reset shortens a persisted reading below the maximum age', () => {
  const usage = { quotaSource: 'provider_api', quotaObservedAt: '2026-09-19T19:55:00Z',
    quotaUsages: [{ percent: 25, reset_at: '2026-09-19T20:02:00Z' }, { percent: 0, reset_at: '2026-09-20T00:00:00Z' }] };
  assert.equal(routingQuotaObservation(usage, now).expiresAt, new Date('2026-09-19T20:02:00Z').toISOString());
});

test('a persisted reading older than the bounded maximum age is unknown, never zero', () => {
  const observedAt = new Date(now - ROUTING_QUOTA_MAX_AGE_MS - 1).toISOString();
  const usage = { quotaSource: 'provider_api', quotaObservedAt: observedAt, quotaUsages: [{ percent: 10 }] };
  assert.equal(routingQuotaObservation(usage, now), undefined);
});

test('quota readings require a provider source, a valid observation time and a usable window', () => {
  assert.equal(routingQuotaObservation(undefined, now), undefined);
  assert.equal(routingQuotaObservation({ quotaSource: 'session', quotaObservedAt: '2026-09-19T19:59:00Z',
    quotaUsages: [{ percent: 10 }] }, now), undefined);
  assert.equal(routingQuotaObservation({ quotaSource: 'provider_api', quotaObservedAt: '2026-09-19T20:00:30Z',
    quotaUsages: [{ percent: 10 }] }, now)?.observedAt, '2026-09-19T20:00:00.000Z');
  assert.equal(routingQuotaObservation({ quotaSource: 'provider_api', quotaObservedAt: '2026-09-19T20:05:01Z',
    quotaUsages: [{ percent: 10 }] }, now), undefined);
  assert.equal(routingQuotaObservation({ quotaSource: 'provider_api', quotaObservedAt: '2026-09-19T19:59:00Z',
    quotaUsages: [{ percent: 120 }, { percent: 'unknown' }] }, now), undefined);
});

test('a reset short window cannot erase an exhausted weekly window', () => {
  const usage = { quotaSource: 'provider_api', quotaObservedAt: new Date(now - 5 * 60_000).toISOString(),
    quotaUsages: [{ percent: 10, resetAt: new Date(now - 1).toISOString() },
      { percent: 100, resetAt: new Date(now + 24 * 60 * 60_000).toISOString() }] };
  assert.equal(routingQuotaObservation(usage, now).value, 0);
  assert.equal(routingQuotaObservation(usage, now).expiresAt, usage.quotaUsages[1].resetAt);
});

test('a scoped window constrains only the models whose catalog row lists its scope', () => {
  // 2026-11-15: Fable's own week used up while the account's week is at 55%.
  const observedAt = '2026-09-19T19:55:00Z';
  const usage = { quotaSource: 'provider_api', quotaObservedAt: observedAt,
    quotaUsages: [{ label: '5h', percent: 10, resetAt: '2026-09-19T23:00:00Z' },
      { label: '1w', percent: 55, resetAt: '2026-09-23T18:00:00Z' }],
    scopedQuotaUsages: [{ label: '1w', percent: 100, resetAt: '2026-09-23T18:00:00Z', scope: 'Fable' }] };
  // The account alone, and a model of no listed scope, keep the account's headroom.
  assert.equal(routingQuotaObservation(usage, now).value, 45);
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['Sonnet'] } }).value, 45);
  // A row without scopes (or no row): the scope is unknown and does not apply.
  assert.equal(routingQuotaObservation(usage, now, { model: {} }).value, 45);
  // Fable's row lists the scope, compared without case: used up until its reset.
  const fable = routingQuotaObservation(usage, now, { model: { quotaScopes: ['fable'] } });
  assert.equal(fable.value, 0);
  assert.equal(fable.expiresAt, new Date('2026-09-23T18:00:00Z').toISOString());
  // Only exact names match: a prefix is another scope.
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['Fab'] } }).value, 45);
  // A verdict that the account still serves came from a request on another
  // model: Fable's own week stays used up until its reset, while the account
  // and the models outside the scope are served.
  const served = { ...usage, quotaAccount: { allowed: true } };
  const refused = routingQuotaObservation(served, now, { model: { quotaScopes: ['Fable'] } });
  assert.equal(refused.value, 0);
  assert.equal(refused.expiresAt, new Date('2026-09-23T18:00:00Z').toISOString());
  assert.equal(routingQuotaObservation(served, now, { model: { quotaScopes: ['Sonnet'] } }).value, 45);
  // The account's own week at its limit is still served on that verdict; Fable's is not.
  const full = { ...served, quotaUsages: [{ label: '1w', percent: 100, resetAt: '2026-09-23T18:00:00Z' }] };
  assert.equal(routingQuotaObservation(full, now).value, 1);
  assert.equal(routingQuotaObservation(full, now, { model: { quotaScopes: ['Fable'] } }).value, 0);
});

test('Cursor pools are scoped windows; a reading of pools alone says nothing of the account', () => {
  const observedAt = '2026-09-19T19:55:00Z';
  const usage = { quotaSource: 'provider_api', quotaObservedAt: observedAt, scopedQuotaUsages: [
    { label: '1mo', percent: 26, resetAt: '2026-10-13T09:32:23Z', scope: 'Auto' },
    { label: '1mo', percent: 100, resetAt: '2026-10-13T09:32:23Z', scope: 'API' },
  ] };
  assert.equal(routingQuotaObservation(usage, now), undefined);
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['Auto'] } }).value, 74);
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['API'] } }).value, 0);
  // The used-up pool keeps the scoped part of the reading until its reset.
  assert.equal(routingScopedQuotaExpiry(usage, now), new Date('2026-10-13T09:32:23Z').toISOString());
  assert.equal(routingScopedQuotaExpiry({ ...usage, scopedQuotaUsages: [] }, now), undefined);
});

test('untouched Antigravity pools with proto3 epoch-zero resetAt stay open with 100% remaining', () => {
  const observedAt = '2026-09-19T19:55:00Z';
  const usage = { quotaSource: 'provider_api', quotaObservedAt: observedAt, scopedQuotaUsages: [
    { label: '1w', percent: 100, resetAt: '2026-09-25T14:21:19Z', scope: 'Gemini' },
    { label: '5h', percent: 0, resetAt: '1970-01-01T00:00:00Z', scope: 'Claude & GPT' },
    { label: '1w', percent: 0, resetAt: '1970-01-01T00:00:00Z', scope: 'Claude & GPT' },
  ] };
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['Gemini'] } }).value, 0);
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['Claude & GPT'] } }).value, 100);
});

test('a stored reading reads its scoped windows as of their own, earlier read', () => {
  // A partial read (a rate-limit verdict) renewed the account windows only.
  const usage = { quotaSource: 'provider_api', quotaObservedAt: new Date(now - 60_000).toISOString(),
    quotaUsages: [{ percent: 30 }],
    scopedQuotaObservedAt: new Date(now - ROUTING_QUOTA_MAX_AGE_MS - 1).toISOString(),
    scopedQuotaUsages: [{ percent: 90, scope: 'Fable' }] };
  // The scoped window without a reset is past its age: only the account counts.
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['Fable'] } }).value, 70);
  usage.scopedQuotaObservedAt = new Date(now - 120_000).toISOString();
  assert.equal(routingQuotaObservation(usage, now, { model: { quotaScopes: ['Fable'] } }).value, 10);
});

test('exhaustion without a reset expires, implausibly distant resets are bounded, and fresh recovery replaces it', () => {
  const observedAt = new Date(now - 60 * 60_000).toISOString();
  const usage = { quotaSource: 'provider_api', quotaObservedAt: observedAt, quotaUsages: [{ percent: 100 }] };
  assert.equal(routingQuotaObservation(usage, now), undefined);
  usage.quotaUsages[0].resetAt = '2099-01-01T00:00:00Z';
  assert.equal(Date.parse(routingQuotaObservation(usage, now).expiresAt), Date.parse(observedAt) + 31 * 24 * 60 * 60_000);
  usage.quotaObservedAt = new Date(now).toISOString();
  usage.quotaUsages[0].percent = 20;
  assert.equal(routingQuotaObservation(usage, now).value, 80);
});

test('machine resource observations preserve numerical facts, stay current until replaced and reject future or private fields', () => {
  const sample = { observedAt: new Date(now - 1000).toISOString(), cpuLogicalCount: 8, cpuUsagePercent: 99,
    memoryTotalBytes: 16000, memoryAvailableBytes: 0 };
  assert.deepEqual(machineResourceObservation({ ...sample, privateAccount: 'secret' }, now), sample);
  // The daemon reports on change; Authority binds the observation to its live connection.
  const quiet = { ...sample, observedAt: new Date(now - 3_600_000).toISOString() };
  assert.deepEqual(machineResourceObservation(quiet, now), quiet);
  assert.equal(machineResourceObservation({ ...sample, observedAt: new Date(now + 1).toISOString() }, now), undefined);
  const invalid = machineResourceObservation({ ...sample, cpuUsagePercent: NaN, memoryAvailableBytes: 17000 }, now);
  assert.equal(invalid.cpuUsagePercent, undefined);
  assert.equal(invalid.memoryAvailableBytes, undefined);
});

test('machine load observations keep load average, swap and disk only when they are coherent', () => {
  const sample = { observedAt: new Date(now - 1000).toISOString(), loadAverage: [1.5, 0.75, 0],
    swapTotalBytes: 4000, swapFreeBytes: 4000, diskTotalBytes: 500, diskAvailableBytes: 20 };
  assert.deepEqual(machineResourceObservation(sample, now), sample);
  const invalid = machineResourceObservation({ ...sample, loadAverage: [1, -1, 0], swapFreeBytes: 4001,
    diskAvailableBytes: 501, cpuLogicalCount: 4 }, now);
  assert.deepEqual(invalid, { observedAt: sample.observedAt, cpuLogicalCount: 4, swapTotalBytes: 4000, diskTotalBytes: 500 });
  for (const loadAverage of [[1, 2], [1, 2, 3, 4], [1, Infinity, 0], '1 2 3']) {
    assert.equal(machineResourceObservation({ ...sample, loadAverage }, now).loadAverage, undefined);
  }
});


test('model catalogs retain real effort options and exclude private or invented fields', () => {
  const observedAt = new Date(now - 1000).toISOString();
  const result = routingModelCatalogObservation([{ model: 'actual-model', description: 'Coding', secret: 'never-send',
    supportedReasoningEfforts: [{ reasoningEffort: 'high', description: 'Detailed' }, { reasoningEffort: 'high' }] },
    { model: 'hidden-model', hidden: true }], observedAt, now);
  assert.deepEqual(result.value, [{ model: 'actual-model', description: 'Coding', efforts: [{ value: 'high', description: 'Detailed' }] }]);
  assert.equal(result.observedAt, observedAt);
  assert.doesNotMatch(JSON.stringify(result), /never-send/);
  for (const time of [undefined, 'invalid', new Date(now + 1).toISOString(), new Date(now - 86400000).toISOString()]) {
    assert.equal(routingModelCatalogObservation([{ model: 'actual-model' }], time, now), undefined);
  }
});

test('a model keeps the quota scopes its runtime lists, through storage and routing', async () => {
  const { cleanAgentModelCatalog } = await import('../dist/agent-instance-catalogs.js');
  const stored = cleanAgentModelCatalog([
    { id: 'default', model: 'claude-fable-5-2', displayName: 'Fable 5.2', isDefault: true, quotaScopes: ['Fable'] },
    { id: 'sonnet', model: 'claude-sonnet-5-5', displayName: 'Sonnet 5.5', quotaScopes: [' ', 7] }]);
  assert.deepEqual(stored.map(entry => entry.quotaScopes), [['Fable'], undefined]);
  const options = routingModelCatalogObservation(stored, new Date(now - 1000).toISOString(), now).value;
  assert.deepEqual(options.map(option => option.quotaScopes), [['Fable'], undefined]);
  // Scopes are not names a person selects a model by.
  assert.deepEqual(options[0].names, ['default', 'Fable 5.2']);
});

test("a model stays nameable by every selector its runtime lists, through storage and routing", async () => {
  const { cleanAgentModelCatalog } = await import('../dist/agent-instance-catalogs.js');
  const { routingModelOptionNamed } = await import('../dist/agent-routing.js');
  // Claude Code's initialize lists `default` and `opus` for the same model.
  const stored = cleanAgentModelCatalog([
    { id: 'default', model: 'claude-opus-5-5', displayName: 'Default (recommended)', isDefault: true },
    { id: 'opus', model: 'claude-opus-5-5', displayName: 'Opus 5.5' },
    { id: 'sonnet', model: 'claude-sonnet-5-5', displayName: 'Sonnet 5.5' }]);
  assert.deepEqual(stored.map(entry => [entry.id, entry.aliases]), [['default', ['opus', 'Opus 5.5']], ['sonnet', undefined]]);
  const options = routingModelCatalogObservation(stored, new Date(now - 1000).toISOString(), now).value;
  const named = written => options.filter(option => routingModelOptionNamed(option, written)).map(option => option.model);
  assert.deepEqual(named('OPUS'), ['claude-opus-5-5']);
  assert.deepEqual(named('Sonnet 5.5'), ['claude-sonnet-5-5']);
  assert.deepEqual(named('claude-sonnet-5-5'), ['claude-sonnet-5-5']);
  // Only the runtime's own names: no family or version is inferred.
  assert.deepEqual(named('sonnet-5'), []);
  assert.equal(options[0].isDefault, true);
});

test('shared presentation preserves failed-decision observations and bounds private input', () => {
  const rows = Array.from({ length: 30 }, () => ({
    harness: 'codex', machineId: 'machine', activeRuns: 3,
    selected: false, quotaObservation: { status: 'stale', source: 'provider', observedAt: new Date(now - 1000).toISOString() },
    machineResources: { observedAt: new Date(now - 1000).toISOString(), cpuLogicalCount: 8 },
    privateToken: 'never-present',
  }));
  const parsed = parsePresentedRoutingDecision({ source: 'jev-unavailable', evaluatedAt: new Date(now).toISOString(), candidateCount: 30, rows });
  assert.equal(parsed.source, 'jev-unavailable');
  assert.equal(parsed.rows.length, 30);
  assert.equal(parsed.rows[29].quotaObservation.status, 'stale');
  assert.equal(parsed.rows[29].machineResources.cpuLogicalCount, 8);
  assert.equal(JSON.stringify(parsed).includes('never-present'), false);
  assert.doesNotMatch(routingDecisionCopy(parsed).rule, /ranks|highest|capacity/);
});

test('a bound Machine is kept by name and a broken one does not hide the decision', () => {
  const bound = parsePresentedRoutingDecision({ source: 'jev', rows: [],
    machine: { id: 'machine:abc', name: 'Workstation' } });
  assert.deepEqual(bound.machine, { id: 'machine:abc', name: 'Workstation' });
  const nameless = parsePresentedRoutingDecision({ source: 'jev', rows: [], machine: { id: 'machine:abc' } });
  assert.deepEqual(nameless.machine, { id: 'machine:abc' });
  const dropped = parsePresentedRoutingDecision({ source: 'jev', rows: [], machine: { name: 'Workstation' } });
  assert.equal(dropped.machine, undefined);
  assert.equal(dropped.source, 'jev');
});

test('a failed selection always renders its cause without bare error code', () => {
  const verdict = routingDecisionCopy({ source: 'jev-unavailable', rows: [], failureCode: 'timeout' }).verdict;
  assert.match(verdict, /Cause: xMatrix did not answer/);
  assert.doesNotMatch(verdict, /\(timeout\)/);
  assert.match(routingDecisionCopy({ source: 'jev-unavailable', rows: [] }).verdict, /Cause: not recorded/);
  assert.equal(parsePresentedRoutingDecision({ source: 'jev-unavailable', failureCode: 'jev_auth_failed' }).failureCode, 'jev_auth_failed');
  assert.equal(parsePresentedRoutingDecision({ source: 'jev-unavailable', failureCode: 'x\ny' }).failureCode, undefined);
});

test('host capabilities are kept as verified ids; only provable ones gate a launch', () => {
  const now = Date.parse('2026-10-01T20:00:00.000Z');
  const observedAt = '2026-10-01T19:59:00.000Z';
  assert.deepEqual(machineResourceObservation({ observedAt, hostCapabilities: ['github', 'github'] }, now),
    { observedAt, hostCapabilities: ['github'] });
  assert.equal(machineResourceObservation({ observedAt, hostCapabilities: ['GitHub token'] }, now), undefined,
    'free text is never evidence');
  assert.deepEqual(hostObservedRequirements(['node', 'github', 'github']), ['github']);
  assert.deepEqual(hostObservedRequirements(['browser']), []);
});

test('a laptop is the only form factor a machine reports', () => {
  const now = Date.parse('2026-10-05T09:00:00.000Z');
  const observedAt = '2026-10-05T08:59:00.000Z';
  assert.deepEqual(machineResourceObservation({ observedAt, formFactor: 'laptop' }, now), { observedAt, formFactor: 'laptop' });
  assert.equal(machineResourceObservation({ observedAt, formFactor: 'desktop' }, now), undefined);
});

test('routing catalogs keep over 100 models, all aliases, and shared effort resolution', async () => {
  const { cleanAgentModelCatalog } = await import('../dist/agent-instance-catalogs.js');
  const { routingModelEffortOptions, routingModelOptionNamed } = await import('../dist/agent-routing.js');
  const aliases = Array.from({ length: 10 }, (_, index) => `alias-${index + 1}`);
  const many = [
    { id: 'first', model: 'provider/first', defaultReasoningEffort: 'medium', aliases },
    ...Array.from({ length: 100 }, (_, index) => ({
      id: `m-${index + 2}`,
      model: `provider/model-${index + 2}`,
      ...(index === 99 ? { isDefault: true, supportedReasoningEfforts: [{ reasoningEffort: 'high', description: 'Deep' }] } : {}),
    })),
  ];
  const stored = cleanAgentModelCatalog(many);
  assert.equal(stored.length, 101);
  const observation = routingModelCatalogObservation(stored, new Date(now - 1000).toISOString(), now);
  assert.equal(observation.value.length, 101);
  assert.equal(routingModelOptionNamed(observation.value[0], 'alias-10'), true);
  assert.deepEqual(routingModelEffortOptions(observation.value, 'alias-10'), ['medium']);
  assert.deepEqual(routingModelEffortOptions(observation.value, 'unknown-model'), ['high']);
});
