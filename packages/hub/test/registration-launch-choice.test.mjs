import assert from 'node:assert/strict';
import test from 'node:test';
import {
  environmentHeadroom, fitRoutingStateToInputBudget, jointRanking, quotaRecoveryModel, registrationLaunchChooser,
} from "../src/registration-launch-choice.ts";
const candidates = ['first', 'last'].map(id => ({ key: { spaceId: 'space', ownerUserId: id, machineId: id, harness: 'codex' },
  description: id, models: ['small', 'large'], workspaceReferences: ['workspace-a', 'workspace-b'], workspaces: ['a', 'b'].map(letter => ({ reference: `workspace-${letter}`, machineId: id, canonicalCwd: `/projects/${letter}`, description: `Project ${letter}` })) }));
// Two harnesses, so Jev scores each one's fit.
const twoHarnesses = [candidates[0], { ...candidates[1], key: { ...candidates[1].key, harness: 'claude' } }];
// Environments of one harness with differing model catalogs still require a second parameter call.
const twoPhaseCandidates = [candidates[0], { ...candidates[1], models: ['large', 'huge'] }];
test('network placement favours HTTPS reliability/tail latency and never confuses ICMP with proxy traffic', async () => {
  const now = Date.now();
  const observedAt = new Date(now - 1000).toISOString();
  const at = (candidate, latency, failures = 0, extra = {}) => ({ ...candidate, observations: {
    evaluatedAt: observedAt, quota: { remainingPercent: 100, assumed: true },
    machineResources: { observedAt, cpuUsagePercent: 10, network: {
      observedAt, target: 'cloudflare-speed', protocol: 'https', attempts: 10, failures,
      latencyP95Ms: latency, latencyMedianMs: latency, ...extra } } } });
  const slow = at(candidates[0], 200), fast = at(candidates[1], 20);
  assert.equal(jointRanking([slow, fast], () => 1 / 3, now)[0].candidate, fast);
  const lossy = at(candidates[1], 20, 10);
  assert.equal(jointRanking([lossy, slow], () => 1 / 3, now)[0].candidate, slow);
  const directLoss = at(candidates[0], 20, 0, { packetLoss: {
    protocol: 'icmp', target: '1.1.1.1', sent: 20, received: 1 } });
  assert.equal(jointRanking([directLoss, fast], () => 1 / 3, now)[0].candidate, directLoss);
  const stale = at(candidates[0], 20, 0, { observedAt: new Date(now - 45 * 60_000).toISOString() });
  const staleRanking = jointRanking([stale, fast], () => 1 / 3, now);
  assert.equal(staleRanking[0].candidate, fast, 'fresh measurement beats stale decayed observation');
  assert.equal(staleRanking[1].network?.stale, true);
  assert.ok(staleRanking[1].networkQuality < 1 && staleRanking[1].networkQuality >= 0.5);
  const expired = at(candidates[0], 1, 0, { observedAt: new Date(now - 3 * 3600_000).toISOString() });
  const expiredRanking = jointRanking([expired, fast], () => 1 / 3, now);
  assert.equal(expiredRanking[0].candidate, fast, 'expired/missing network never gets full score against a measured peer');
  assert.equal(expiredRanking[1].network, undefined);
  assert.equal(expiredRanking[1].networkQuality, 0.5);
  // Real Hub + per-harness provider API probes supersede Cloudflare edge latency
  // once both machines report them, and provider RTT compares only within the same harness.
  const endpoint = (latency, failures = 0) => ({ observedAt, protocol: 'https', attempts: 6, failures,
    latencyMedianMs: latency, latencyP95Ms: latency });
  const slowEdgeFastApi = at(candidates[0], 300, 0, {
    hub: endpoint(350), harnesses: { codex: endpoint(45) } });
  const fastEdgeSlowApi = at(candidates[1], 30, 0, {
    hub: endpoint(900), harnesses: { codex: endpoint(650) } });
  const apiRanked = jointRanking([fastEdgeSlowApi, slowEdgeFastApi], () => 1 / 3, now);
  assert.equal(apiRanked[0].candidate, slowEdgeFastApi);
  assert.equal(apiRanked[0].networkQuality, 1);
  assert.ok(apiRanked[1].networkQuality < 0.1);
  const unreachableProvider = at(candidates[0], 20, 0, {
    hub: endpoint(350), harnesses: { codex: endpoint(45, 6) } });
  const unreachableRanked = jointRanking([unreachableProvider, fastEdgeSlowApi], () => 1 / 3, now);
  assert.equal(unreachableRanked[0].candidate, fastEdgeSlowApi);
  assert.equal(unreachableRanked[1].networkQuality, 0);
  // Different harnesses compare provider RTT only within their own harness so
  // vendor geography does not bias harness choice.
  const usClaude = at(twoHarnesses[1], 50, 0, { hub: endpoint(350), harnesses: { claude: endpoint(40) } });
  const usDeepseek = at({ ...twoHarnesses[0], key: { ...twoHarnesses[0].key, harness: 'deepseek' } }, 50, 0,
    { hub: endpoint(350), harnesses: { deepseek: endpoint(320) } });
  const crossHarness = jointRanking([usDeepseek, usClaude], () => 1 / 3, now);
  assert.equal(crossHarness[0].networkQuality, 1);
  assert.equal(crossHarness[1].networkQuality, 1);
  const result = await registrationLaunchChooser(answer)({ message: '@codex inspect', tags: {}, candidates: [slow, fast] });
  assert.equal(result.key.machineId, fast.key.machineId);
  assert.equal(result.parameterEvidence.placement.ranking[0].network.latencyP95Ms, 20);
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(result.parameterEvidence), result.parameterEvidence);
});
/** Choices default to the last option; a fit score defaults to "capable". */
function answer(input, options = {}) {
  return { answers: Object.fromEntries(Object.entries(input.questions).map(([key, question]) => {
    if (question.type === 'score') {
      const level = options[key] ?? 1;
      return [key, { score: level, probabilities: Object.fromEntries(question.criteria.map((_, index) => [String(index), index === level ? 1 : 0])) }];
    }
    const selected = options[key] ?? Object.keys(question.criteria).at(-1);
    return [key, { choice: selected, probabilities: Object.fromEntries(Object.keys(question.criteria).map(value => [value, value === selected ? 1 : 0])) }];
  })) };
}
test('one harness has no fit to score; the location and its one list of models are chosen in one call', async () => {
  const calls = [];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex inspect', tags: {}, candidates });
  assert.deepEqual(result.key, candidates[0].key);
  assert.equal(result.model, 'large');
  assert.equal(result.workspaceReference, 'workspace-b');
  assert.equal(Object.hasOwn(result, "oneshot"), false);
  assert.deepEqual(calls.map(call => Object.keys(call.questions)), [['workspace', 'modelEffort']]);
  assert.deepEqual(result.parameterEvidence.choices.map(choice => choice.key), ['modelEffort', 'workspace']);
  const { digestCanonicalCloneCborV1 } = await import('@xmatrix/protocol');
  assert.equal(result.parameterEvidence.inputDigest, await digestCanonicalCloneCborV1(calls), "the evidence is what Jev read");
  assert.equal(result.parameterEvidence.rubricVersion, 'registration-parameters-v12');
  assert.equal(result.parameterEvidence.harness, undefined);
  assert.equal(result.parameterEvidence.fit, undefined);
  assert.deepEqual(result.parameterEvidence.placement.ranking.map(item => item.machineId), ['first', 'last']);
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(result.parameterEvidence), result.parameterEvidence);
});
test('environments of one harness offering different models: the model is chosen after them, for the one that runs it', async () => {
  const calls = [];
  const offers = [candidates[0], { ...candidates[1], models: ['large', 'huge'] }];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex inspect', tags: {}, candidates: offers });
  assert.deepEqual(calls.map(call => Object.keys(call.questions)), [['workspace'], ['modelEffort']]);
  assert.deepEqual(result.key, offers[0].key);
  assert.equal(result.model, 'large', "among the models the chosen environment offers");
});
test('Jev scores each harness on its own question and never sees load, quota or machines', async () => {
  const calls = [];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input, { fit_1: 3 }); })({
    message: 'review this design', tags: {}, candidates: twoHarnesses.map(candidate => ({ ...candidate,
      observations: { evaluatedAt: 'now', outstandingMachineAllocations: 2, outstandingRegistrationAllocations: 1,
        quota: { remainingPercent: 40, assumed: false } } })) });
  assert.equal(calls.length, 1, 'multi-harness fit and uniform per-harness models run in one Jev wave');
  assert.deepEqual(Object.keys(calls[0].questions), ['workspace', 'fit_0', 'fit_1', 'modelEffort_0', 'modelEffort_1']);
  const described = key => JSON.parse(calls[0].questions[key].instructions.slice(calls[0].questions[key].instructions.indexOf('{')));
  assert.deepEqual([described('fit_0'), described('fit_1')], [
    { harness: 'codex', descriptions: ['first'], models: ['small', 'large'] },
    { harness: 'claude', descriptions: ['last'], models: ['small', 'large'] }]);
  // The receipt can say whether the chosen Agent was judged from a description or from its name alone.
  assert.deepEqual(result.parameterEvidence.placement.ranking.map(item => item.described), [true, true]);
  const undescribed = await registrationLaunchChooser(async input => answer(input))({ message: 'review this design', tags: {},
    candidates: twoHarnesses.map(candidate => ({ ...candidate, description: '' })) });
  assert.deepEqual(undescribed.parameterEvidence.placement.ranking.map(item => item.described), [false, false]);
  assert.equal(calls[0].questions.fit_0.type, 'score');
  assert.equal(calls[0].questions.fit_0.criteria.length, 4);
  for (const call of calls) assert.doesNotMatch(JSON.stringify(call.questions), /observations|quota|Allocations|machineId/u);
  // No machine is measured, so fit alone separates them.
  assert.deepEqual(result.key, twoHarnesses[1].key);
  const { digestCanonicalCloneCborV1, parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(result.parameterEvidence.fit, { inputDigest: await digestCanonicalCloneCborV1([calls[0]]), scores: {
    codex: { score: 1, probabilities: { 0: 0, 1: 1, 2: 0, 3: 0 } }, claude: { score: 3, probabilities: { 0: 0, 1: 0, 2: 0, 3: 1 } } } });
  assert.deepEqual(parseLaunchParameterEvidence(result.parameterEvidence), result.parameterEvidence);
});

test('harness and machine are chosen together: an idle capable harness beats a busy preferred one', async () => {
  // 2026-10-08: Jev's fit put claude first, and claude ran only on the busy machine
  // (load 5.7/8, 18% claude quota) while another machine sat idle with codex at 89%.
  const sample = (load, usage, available, quota) => ({ evaluatedAt: 'now', outstandingMachineAllocations: 0,
    outstandingRegistrationAllocations: 0, quota: { remainingPercent: quota, assumed: false },
    machineResources: { observedAt: 'now', cpuLogicalCount: 8, loadAverage: [load, 0, 0], cpuUsagePercent: usage,
      memoryTotalBytes: 100, memoryAvailableBytes: available } });
  const at = (harness, machineId, observations) => ({ ...candidates[0], models: [], key: { ...candidates[0].key, harness, machineId },
    workspaces: candidates[0].workspaces.map(workspace => ({ ...workspace, machineId })), observations });
  const fleet = [at('claude', 'busy', sample(5.7, 71, 60, 18)), at('codex', 'busy', sample(5.7, 71, 60, 90)),
    at('codex', 'idle', sample(0.02, 3, 86, 89))];
  const choose = fits => registrationLaunchChooser(async input => answer(input, fits))({ message: '@auto fix it', tags: {}, candidates: fleet });
  // Both capable: codex on the idle machine dominates every other environment.
  const even = await choose({});
  assert.deepEqual([even.key.harness, even.key.machineId], ['codex', 'idle']);
  assert.deepEqual(even.parameterEvidence.placement.ranking.map(item => [item.harness, item.machineId, item.frontier]),
    [['codex', 'idle', true], ['codex', 'busy', true], ['claude', 'busy', false]]);
  // A strong fit for claude still loses to its scarce headroom on the balanced profile.
  const preferred = await choose({ fit_0: 2 });
  assert.deepEqual([preferred.key.harness, preferred.key.machineId], ['codex', 'idle']);
  assert.equal(preferred.parameterEvidence.placement.ranking.find(item => item.harness === 'claude').frontier, true);
  // Unsuitable codex leaves claude, wherever it has room.
  const unsuitable = await choose({ fit_1: 0 });
  assert.deepEqual([unsuitable.key.harness, unsuitable.key.machineId], ['claude', 'busy']);
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(even.parameterEvidence), even.parameterEvidence);
});

test('more harnesses than one call holds are scored in parallel calls', async () => {
  const many = Array.from({ length: 9 }, (_, index) => ({ ...candidates[0], models: [],
    key: { ...candidates[0].key, harness: `h${index}` } }));
  const calls = [];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input, { fit_8: 3 }); })({
    message: '@auto', tags: { launch: 'force' }, candidates: many });
  assert.deepEqual(calls.map(call => Object.keys(call.questions).length), [8, 2]);
  assert.equal(result.key.harness, 'h8');
  assert.equal(Object.keys(result.parameterEvidence.fit.scores).length, 9);
});
test('explicit identity and model tags restrict the offered options', async () => {
  const result = await registrationLaunchChooser(async input => answer(input))({ message: '@codex model:small',
    tags: { machine: 'first', model: 'small' }, candidates });
  assert.deepEqual(result.key, candidates[0].key);
  assert.equal(result.model, 'small');
  assert.equal(Object.hasOwn(result, "oneshot"), false);
});
test('failed or invalid Jev decisions have no server choice fallback', async () => {
  await assert.rejects(registrationLaunchChooser(async () => { throw new Error('unavailable'); })({ message: '@codex', tags: {}, candidates }));
  await assert.rejects(registrationLaunchChooser(async input => answer(input, { modelEffort: 'invented' }))({ message: '@codex', tags: {}, candidates }));
});

test('registered workspace descriptions reach Jev and explicit pwd fixes its domain', async () => {
  const calls = [];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex pwd:/projects/a', tags: { pwd: '/projects/a' }, candidates });
  const offered = Object.values(calls[0].questions.workspace.criteria).map(value => JSON.parse(value));
  assert.deepEqual(offered, [{ reference: 'workspace-a', canonicalCwd: '/projects/a', description: 'Project a' }]);
  assert.equal(result.workspaceReference, 'workspace-a');
});

test('observed effort pairs reach Jev and the chosen effort reaches the launch', async () => {
  const available = candidates.map(candidate => ({ ...candidate, supportsRequestedEffort: true,
    modelCatalog: [{ model: 'large', description: 'Reasoning model', efforts: [
      { value: 'low', description: 'Quick' }, { value: 'high', description: 'Thorough' }] }] }));
  const calls = [];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex model:large effort:high', tags: { model: 'large', effort: 'high' }, candidates: available });
  assert.equal(result.model, 'large');
  assert.equal(result.effort, 'high');
  assert.equal(result.parameterEvidence.selections.effort, 'high');
  assert.deepEqual(Object.values(calls.at(-1).questions.modelEffort.criteria).map(value => JSON.parse(value)), [
    { model: 'large', description: 'Reasoning model', effort: 'high', effortDescription: 'Thorough' }]);
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({
    message: '@codex effort:high', tags: { effort: 'high' }, candidates }),
  error => error.code === 'registration_effort_unavailable');
});

test('headroom is the scarcest of CPU, memory and provider quota; unknown is not idle', () => {
  const at = (machineResources, quota = { remainingPercent: 100, assumed: true }) => ({ ...candidates[0], observations: {
    evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0, quota, machineResources } });
  const sample = (load, usage, available) => ({ observedAt: 'now', cpuLogicalCount: 8, loadAverage: [load, 0, 0],
    cpuUsagePercent: usage, memoryTotalBytes: 100, memoryAvailableBytes: available });
  const room = candidate => Math.round(environmentHeadroom(candidate) * 1000) / 1000;
  // CPU counts the run queue per core and the busy time, whichever leaves less.
  assert.equal(room(at(sample(2, 10, 90))), 0.75);
  assert.equal(room(at(sample(0, 40, 90))), 0.6);
  assert.equal(room(at(sample(0, 0, 30))), 0.3);
  assert.equal(room(at(sample(0, 0, 90), { remainingPercent: 20, assumed: false })), 0.2);
  // An overloaded machine goes below zero; Windows reports no load average.
  assert.equal(room(at(sample(16, 50, 90))), -1);
  assert.equal(room(at({ observedAt: 'now', cpuUsagePercent: 50 })), 0.5);
  assert.equal(environmentHeadroom(at(undefined)), undefined);
  assert.equal(environmentHeadroom(candidates[0]), undefined);
});

test('quota counts by its pace: equally fit, the account whose quota resets soonest unspent runs it', () => {
  const now = Date.parse('2026-10-08T22:00:00Z');
  const at = hours => new Date(now + hours * 3_600_000).toISOString();
  const account = (harness, window) => ({ ...candidates[0], key: { ...candidates[0].key, harness },
    observations: { evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100 - window.usedPercent, assumed: false, windows: [window] },
      machineResources: { observedAt: 'now', cpuLogicalCount: 8, loadAverage: [2, 0, 0] } } });
  // 50% of a 5h window resetting within the hour beats 80% of a week with six days to go.
  const soon = account('claude', { label: '5h', usedPercent: 50, resetAt: at(1) });
  const later = account('codex', { label: '1w', usedPercent: 20, resetAt: at(144) });
  const ranked = jointRanking([later, soon], () => 1 / 3, now);
  assert.deepEqual(ranked.map(item => [item.candidate.key.harness, Math.round(item.quotaPace * 100) / 100]),
    [['claude', 2.5], ['codex', 0.93]]);
  // Spending ahead of its reset makes an account short of quota: 30% of a week
  // left with five days to go caps headroom at its pace.
  const ahead = account('codex', { label: '1w', usedPercent: 70, resetAt: at(120) });
  assert.equal(Math.round(environmentHeadroom(ahead, now) * 1000) / 1000, 0.42);
  // Fit still comes first: a strong fit on a slower account wins.
  assert.equal(jointRanking([soon, later], candidate => candidate.key.harness === 'codex' ? 2 / 3 : 1 / 3, now)[0]
    .candidate.key.harness, 'codex');
});

test('with equal fit the work runs where the most headroom is; then the fewest outstanding Runs; then candidate order', async () => {
  const machine = (id, load, allocations = 0) => ({ ...candidates[0], key: { ...candidates[0].key, machineId: id },
    observations: { evaluatedAt: 'now', outstandingMachineAllocations: allocations, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100, assumed: true },
      machineResources: { observedAt: 'now', cpuLogicalCount: 8, loadAverage: [load, 0, 0] } } });
  const unmeasured = { ...candidates[0], key: { ...candidates[0].key, machineId: 'unmeasured' } };
  const pick = (...list) => jointRanking(list, () => 1 / 3)[0].candidate.key.machineId;
  assert.equal(pick(unmeasured, machine('busy', 6), machine('idle', 1)), 'idle');
  assert.equal(pick(unmeasured, machine('busy', 6)), 'busy');
  assert.equal(pick(machine('queued', 1, 3), machine('idle', 1)), 'idle');
  assert.equal(pick(machine('idle', 1), machine('twin', 1)), 'idle');
  // Through the chooser: of the harness's environments, the idle one runs it.
  const busy = { ...candidates[0], observations: machine('first', 7).observations };
  const idle = { ...candidates[1], observations: machine('last', 1).observations };
  const chosen = await registrationLaunchChooser(async input => answer(input))({ message: '@codex', tags: {}, candidates: [busy, idle] });
  assert.deepEqual(chosen.key, candidates[1].key);
});

/** A stored provider reading as a launch candidate carries it (`RegistrationQuotaUsage`). */
function reading({ observedAt = new Date(Date.now() - 60_000).toISOString(), account = [], scoped, assumed, billingHolds } = {}) {
  const usage = { quotaSource: 'provider_api', quotaObservedAt: observedAt, quotaUsages: account,
    ...(scoped ? { scopedQuotaUsages: scoped } : {}), ...(billingHolds ? { billingHolds } : {}) };
  return { quota: { remainingPercent: assumed ? 0 : 100, assumed: assumed === true, observedAt, usage } };
}

test('an environment whose measured quota is exhausted until its reset is never offered', async () => {
  // 2026-09-29: Jev chose a Claude at 0% (reset 18:19 UTC) over one at 10%, and the turn failed at once.
  const later = new Date(Date.now() + 3_600_000).toISOString();
  const exhausted = reading({ account: [{ percent: 100, resetAt: later }] });
  const remaining = reading({ account: [{ percent: 90, resetAt: later }] });
  const result = await registrationLaunchChooser(async input => answer(input))({
    message: '@claude', tags: {}, candidates: [{ ...candidates[0], observations: exhausted }, { ...candidates[1], observations: remaining }] });
  assert.deepEqual(result.key, candidates[1].key);

  await assert.rejects(registrationLaunchChooser(async input => answer(input))({ message: '@claude', tags: {},
    candidates: candidates.map(candidate => ({ ...candidate, observations: exhausted })) }),
  error => error.code === 'registration_quota_exhausted');
  // The refusal names the earliest reading it rested on: only a newer one can start the summon.
  const observedAt = candidates.map((_, index) => new Date(Date.now() - (index + 1) * 60_000).toISOString());
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({ message: '@claude', tags: {},
    candidates: candidates.map((candidate, index) => ({ ...candidate,
      observations: reading({ observedAt: observedAt[index], account: [{ percent: 100, resetAt: later }] }) })) }),
  error => error.code === 'registration_quota_exhausted'
    && error.quotaRefusedThrough === observedAt.at(-1)
    && error.quotaTargets.length === candidates.length && error.quotaTargets.every(target => !target.model));

  // A passed reset or an assumed default is not an exhaustion fact.
  const reset = reading({ account: [{ percent: 100, resetAt: new Date(Date.now() - 1000).toISOString() }] });
  const assumed = { quota: { remainingPercent: 0, assumed: true } };
  for (const observations of [reset, assumed]) {
    const kept = await registrationLaunchChooser(async input => answer(input))({ message: '@claude', tags: {},
      candidates: [{ ...candidates[0], observations }] });
    assert.deepEqual(kept.key, candidates[0].key);
  }
});

test("a model whose own quota is used up is no option, and named alone it is refused until it is back", async () => {
  // 2026-11-15: Fable's own week used up while the account's week stood at 55%.
  const back = new Date(Date.now() + 4 * 86_400_000).toISOString();
  const fable = reading({ account: [{ label: '1w', percent: 55, resetAt: back }],
    scoped: [{ label: '1w', percent: 100, resetAt: back, scope: 'Fable' }] });
  const claude = { ...candidates[0], key: { ...candidates[0].key, harness: 'claude' }, models: [], supportsNativeModel: true,
    observations: fable, modelCatalog: [
      { model: 'claude-fable-5-2', description: '', efforts: [], names: ['default', 'Fable 5.2'], isDefault: true,
        quotaScopes: ['Fable'] },
      { model: 'claude-sonnet-5-5', description: 'Everyday', efforts: [], names: ['sonnet'], quotaScopes: ['Sonnet'] },
      { model: 'claude-haiku-5-5', description: 'Fast', efforts: [], names: ['haiku'] }] };
  const calls = [];
  const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input, { modelEffort: 'model_0' }); })({
    message: '@claude review this', tags: {}, candidates: [claude] });
  // The runtime's default is Fable: neither it nor Fable is offered.
  const offered = Object.values(calls[0].questions.modelEffort.criteria).map(value => JSON.parse(value).model);
  assert.deepEqual(offered, ['claude-sonnet-5-5', 'claude-haiku-5-5']);
  assert.equal(chosen.preferredModel, 'claude-sonnet-5-5');
  // Named, the used-up model is refused with when it is back.
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({ message: '@claude model:fable',
    tags: { model: 'Fable 5.2' }, candidates: [claude] }),
  error => error.code === 'registration_quota_exhausted' && error.quotaResetsAt === new Date(back).toISOString()
    && JSON.stringify(error.quotaTargets[0].model) === JSON.stringify({ model: 'Fable 5.2', quotaScopes: ['Fable'] }));
  // Without a catalog row the scope is unknown: a scoped window refuses nothing.
  const unlisted = { ...claude, modelCatalog: claude.modelCatalog.map(({ quotaScopes: _scopes, ...row }) => row) };
  const kept = await registrationLaunchChooser(async input => answer(input, { modelEffort: 'model_0' }))({
    message: '@claude', tags: {}, candidates: [unlisted] });
  assert.deepEqual([kept.useRuntimeDefaultModel, kept.preferredModel], [true, undefined]);
  // An environment is out only when every model it could run is.
  const allUsed = reading({ account: [{ label: '1w', percent: 55, resetAt: back }], scoped: ['Fable', 'Sonnet', 'Haiku']
    .map(scope => ({ label: '1w', percent: 100, resetAt: back, scope })) });
  const spent = { ...claude, observations: allUsed, modelCatalog: claude.modelCatalog.map(row =>
    ({ ...row, quotaScopes: [row.names[1] === 'Fable 5.2' ? 'Fable' : row.names[0] === 'sonnet' ? 'Sonnet' : 'Haiku'] })) };
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({ message: '@claude', tags: {},
    candidates: [spent] }), error => error.code === 'registration_quota_exhausted' && error.quotaResetsAt === undefined
    // Named no model: its retry waits on the runtime's default.
    && JSON.stringify(error.quotaTargets[0].model) === JSON.stringify({ model: '', quotaScopes: ['Fable'] }));
});

test("a stopped Instance whose model is used up continues on the launch's first model with quota", () => {
  const now = Date.now();
  const back = new Date(now + 4 * 86_400_000).toISOString();
  const week = (percent, scope) => ({ label: '1w', percent, resetAt: back, ...(scope ? { scope } : {}) });
  const catalog = [
    { model: 'claude-fable-5-2', description: '', efforts: [], names: ['Fable 5.2'], isDefault: true, quotaScopes: ['Fable'] },
    { model: 'claude-sonnet-5-5', description: '', efforts: [], names: ['sonnet'], quotaScopes: ['Sonnet'] },
    { model: 'claude-haiku-5-5', description: '', efforts: [], names: ['haiku'] }];
  const facts = (observations, extra = {}) => ({ models: [], supportsNativeModel: true, modelCatalog: catalog, observations, ...extra });
  const fable = { model: 'claude-fable-5-2', quotaScopes: ['Fable'] };
  // Fable (the default) used up: the first catalog model with quota, never Fable again.
  const fableOut = reading({ account: [week(55)], scoped: [week(100, 'Fable')] });
  assert.equal(quotaRecoveryModel(facts(fableOut), now, fable), 'claude-sonnet-5-5');
  // A model of its own used up: the runtime's default comes first.
  const sonnetOut = reading({ account: [week(55)], scoped: [week(100, 'Sonnet')] });
  assert.equal(quotaRecoveryModel(facts(sonnetOut), now, { model: 'claude-sonnet-5-5', quotaScopes: ['Sonnet'] }), '');
  // The runtime's default used up (no model named): the default is out even
  // before a reading shows it, and so is every model the refusal's scopes constrain.
  const unread = reading({ account: [week(55)] });
  assert.equal(quotaRecoveryModel(facts(unread), now, { model: '', quotaScopes: ['Fable'] }), 'claude-sonnet-5-5');
  assert.equal(quotaRecoveryModel(facts(unread), now, { model: 'claude-opus-5-5', quotaScopes: ['fable', 'SONNET'] }),
    'claude-haiku-5-5', "the refused scopes, compared without case, rule out Fable and Sonnet");
  assert.equal(quotaRecoveryModel(facts(unread, { modelCatalog: catalog.slice(0, 2) }), now,
    { model: '', quotaScopes: ['Sonnet'] }), undefined, "default and Sonnet both out");
  // A row without its scopes cannot be told apart from the used-up model.
  assert.equal(quotaRecoveryModel(facts(fableOut, { modelCatalog: catalog.slice(0, 1) }), now, fable), undefined);
  // The account used up, or a daemon that cannot switch: nothing to switch to.
  assert.equal(quotaRecoveryModel(facts(reading({ account: [week(100)] })), now, fable), undefined);
  assert.equal(quotaRecoveryModel(facts(fableOut, { supportsNativeModel: false }), now, fable), undefined);
  // Declared models: another declared model, by its declared name.
  const declared = facts(fableOut, { models: ['opus', 'sonnet'], modelAliases: { opus: 'claude-fable-5-2', sonnet: 'claude-sonnet-5-5' } });
  assert.equal(quotaRecoveryModel(declared, now, fable), 'sonnet');
  assert.equal(quotaRecoveryModel({ ...declared, models: ['opus'] }, now, fable), undefined);
});

test('runtime model aliases preserve the declared model and its observed effort options', async () => {
  const result = await registrationLaunchChooser(async input => answer(input))({ message: '@codex effort:high', tags: { effort: 'high' },
    candidates: [{ ...candidates[0], models: ['alias'], modelAliases: { alias: 'provider/model' }, supportsRequestedEffort: true,
      modelCatalog: [{ model: 'provider/model', description: 'Observed', efforts: [{ value: 'high', description: 'Thorough' }] }] }] });
  assert.equal(result.model, 'alias');
  assert.equal(result.effort, 'high');
});

test('omitted launch options stay in Jev choices and an explicit repo restricts them', async () => {
  const candidate = { ...candidates[0], workspaceReferences: [...candidates[0].workspaceReferences, 'repo:owner/project'],
    workspaces: [...candidates[0].workspaces, { reference: 'repo:owner/project', repo: 'owner/project', machineId: 'first', description: 'API server' }] };
  const calls = [];
  await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex inspect', tags: {}, candidates: [candidate] });
  assert.equal(calls.length, 1);
  const offered = Object.values(calls[0].questions.workspace.criteria).map(value => JSON.parse(value));
  assert.deepEqual(offered.map(workspace => workspace.repo), ['owner/project']);
  assert.deepEqual(calls.map(call => Object.keys(call.questions)), [["workspace", "modelEffort"]]);
  assert.ok(Object.keys(calls.at(-1).questions.modelEffort.criteria).length > 1);
});

test('authorized repositories are workspace alternatives and explicit repo restricts Jev', async () => {
  const candidate = { ...candidates[0], workspaceReferences: [...candidates[0].workspaceReferences, 'repo:owner/project'],
    workspaces: [...candidates[0].workspaces, { reference: 'repo:owner/project', repo: 'owner/project', machineId: 'first', description: 'API server' }] };
  const calls = [];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex repo:owner/project', tags: { repo: 'owner/project' }, candidates: [candidate] });
  assert.equal(Object.keys(calls[0].questions.workspace.criteria).length, 1);
  assert.equal(result.workspaceReference, 'repo:owner/project');
  assert.equal(result.parameterEvidence.selections.workspaceKind, 'repo');
});

test('a repository no candidate offers is refused before Jev is called', async () => {
  let calls = 0;
  await assert.rejects(registrationLaunchChooser(async () => { calls++; return { answers: {} }; })({
    message: '@auto repo:owner/missing', tags: { repo: 'owner/missing' }, candidates,
  }), error => error.code === 'invalid_registration_repository' && error.status === 409);
  assert.equal(calls, 0);
});

test('a host name selects that machine and a shared name selects none', async () => {
  const named = candidates.map(candidate => ({ ...candidate,
    machineName: candidate.key.machineId === 'first' ? 'build01' : 'other-host' }));
  const result = await registrationLaunchChooser(async input => answer(input))({
    message: '@auto machine:build01', tags: { machine: 'build01' }, candidates: named });
  assert.equal(result.key.machineId, 'first');
  const collided = named.map(candidate => ({ ...candidate, machineName: 'build01' }));
  await assert.rejects(registrationLaunchChooser(async () => assert.fail('Jev must not be called'))({
    message: '@auto machine:build01', tags: { machine: 'build01' }, candidates: collided,
  }), error => error.code === 'registration_machine_ambiguous');
});

test('a named machine whose daemon is offline is not reported as a missing environment', async () => {
  await assert.rejects(registrationLaunchChooser(async () => assert.fail('Jev must not be called'))({
    message: '@auto machine:Laptop', tags: { machine: 'Laptop' }, candidates,
    blocked: [{ machineId: 'laptop-id', machineName: 'Laptop', reason: 'daemon_offline' }],
  }), error => error.code === 'registration_daemon_offline' && error.status === 409);
  await assert.rejects(registrationLaunchChooser(async () => assert.fail('Jev must not be called'))({
    message: '@auto machine:Other', tags: { machine: 'Other' }, candidates,
    blocked: [{ machineId: 'laptop-id', machineName: 'Laptop', reason: 'daemon_offline' }],
  }), error => error.code === 'registration_machine_unavailable');
});

test('a machine whose harness is too old to talk to is refused naming it, without asking Jev', async () => {
  const tooOld = { program: 'Cursor CLI', version: '2025.09.12-4852336', minimumVersion: '2026.01.01', machineName: 'Laptop' };
  await assert.rejects(registrationLaunchChooser(async () => assert.fail('Jev must not be called'))({
    message: '@auto machine:Laptop', tags: { machine: 'Laptop' }, candidates,
    blocked: [{ machineId: 'laptop-id', machineName: 'Laptop', reason: 'harness_outdated', tooOld }],
  }), error => error.code === 'registration_harness_outdated' && error.status === 409 && error.tooOld === tooOld);
});

test('explicit machine, model and effort failures retain their exact phase', async () => {
  const cases = [
    [{ machine: 'missing' }, 'registration_machine_unavailable'],
    [{ model: 'missing' }, 'registration_model_unavailable'],
    [{ effort: 'high' }, 'registration_effort_unavailable'],
  ];
  for (const [tags, code] of cases) {
    await assert.rejects(registrationLaunchChooser(async () => assert.fail('Jev must not be called'))({
      message: '@auto', tags, candidates,
    }), error => error.code === code);
  }
});

test('Jev provider failure is observable at the environment and parameter decision', async () => {
  for (const failedCall of [1, 2]) {
    let calls = 0;
    await assert.rejects(registrationLaunchChooser(async input => {
      if (++calls === failedCall) throw Object.assign(new Error('private provider payload'), { code: 'jev_auth_failed' });
      return answer(input);
    })({ message: '@auto', tags: {}, candidates: twoPhaseCandidates }), error => {
      assert.equal(error.code, `registration_${failedCall === 1 ? 'environment' : 'parameter'}_jev_auth_failed`);
      assert.doesNotMatch(String(error), /private/);
      return true;
    });
    assert.equal(calls, failedCall);
  }
});

test('authorized channel context reaches both decisions while explicit current constraints remain fixed', async () => {
  const calls = [];
  const context = { hierarchy: [{ topic: 'Previously used project b' }], messages: [{ body: 'Use b' }] };
  const message = '@codex pwd:/projects/a model:small';
  const selected = await registrationLaunchChooser(async request => { calls.push(request); return answer(request); },
    async sequence => { assert.equal(sequence, 10); return context; })({
      message, sourceSequence: 10, tags: { pwd: '/projects/a', model: 'small' }, candidates: twoHarnesses });
  // The model the message names is the only one left, so only the harness's fit is asked.
  assert.equal(calls.length, 1);
  for (const call of calls) {
    assert.equal(call.state.message, message);
    assert.deepEqual(call.state.channelContext, context);
  }
  assert.equal(selected.workspaceReference, 'workspace-a');
  assert.equal(selected.model, 'small');
  assert.equal(selected.parameterEvidence.choices.find(choice => choice.key === 'modelEffort').only, true);
});

test('registration failures identify the actual phase without retaining provider or context text', async () => {
  const invocation = { message: '@auto inspect', sourceSequence: 10, tags: {}, candidates: twoPhaseCandidates };
  for (const stage of ['context', 'environment', 'parameter']) {
    let calls = 0;
    await assert.rejects(registrationLaunchChooser(async input => {
      calls++;
      if (stage === 'environment' || calls === 2) throw new Error('private provider payload');
      return answer(input);
    }, async () => {
      if (stage === 'context') throw new Error('private channel text');
      return {};
    })(invocation), error => {
      assert.equal(error.code, stage === 'context' ? 'registration_context_unavailable'
        : `registration_${stage}_jev_evaluation_failed`);
      assert.doesNotMatch(String(error), /private/);
      return true;
    });
    assert.equal(calls, { context: 0, environment: 1, parameter: 2 }[stage]);
  }
});

test('both registration decisions identify evidence storage failure', async () => {
  for (const failAt of [1, 2, 3, 4]) {
    let records = 0, calls = 0;
    const evaluate = Object.assign(async input => { calls++; return answer(input); }, {
      recordDecision: async () => { if (++records === failAt) throw new Error('private storage error'); },
    });
    await assert.rejects(registrationLaunchChooser(evaluate)({ message: '@auto inspect', tags: {}, candidates: twoPhaseCandidates }), error => {
      assert.equal(error.code, 'registration_evidence_unavailable');
      assert.doesNotMatch(String(error), /private/);
      return true;
    });
    assert.equal(calls, Math.floor(failAt / 2));
  }
});

test('input that needs no repository may run in a private managed directory', async () => {
  const calls = [];
  const bare = candidates.map(candidate => ({ ...candidate, workspaces: [] }));
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: 'Organize this Space', tags: { }, candidates: bare, managedWorkspace: true });
  assert.equal(result.workspaceReference, undefined);
  assert.equal(Object.hasOwn(result, "oneshot"), false);
  assert.deepEqual(Object.values(calls[0].questions.workspace.criteria),
    [JSON.stringify({ description: 'Private managed directory with no repository' })]);
  assert.equal(result.parameterEvidence.selections.workspaceKind, 'managed');
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({
    message: 'Organize this Space', tags: {}, candidates: bare }), /No registered workspace/u);
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({
    message: 'Organize this Space', tags: { pwd: '/projects/a' }, candidates: bare, managedWorkspace: true }));
});

test('a conversation co-writing a page is offered only the private managed directory, ready at once', async () => {
  const calls = [];
  const withRepo = { ...candidates[0], workspaceReferences: [...candidates[0].workspaceReferences, 'repo:owner/project'],
    workspaces: [...candidates[0].workspaces, { reference: 'repo:owner/project', repo: 'owner/project', machineId: 'first', description: 'API server' }] };
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex co-write this page', tags: {}, candidates: [withRepo],
    managedWorkspace: true, managedOnly: true });
  assert.deepEqual(Object.values(calls[0].questions.workspace.criteria),
    [JSON.stringify({ description: 'Private managed directory with no repository' })], "no repository, no registered directory");
  assert.equal(result.workspaceReference, undefined);
  assert.equal(result.parameterEvidence.selections.workspaceKind, 'managed');
  // A named repository or directory still wins: the conversation asked for it.
  calls.length = 0;
  const named = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex repo:owner/project', tags: { repo: 'owner/project' }, candidates: [withRepo], managedOnly: true });
  assert.equal(named.workspaceReference, 'repo:owner/project');
});

test('with nothing left to choose Jev is not called, and each choice is recorded as the only option it was', async () => {
  let calls = 0;
  let contextReads = 0;
  const onlyOne = { ...candidates[0], models: [] };
  const result = await registrationLaunchChooser(async input => { calls++; return answer(input); },
    async () => { contextReads++; return { channelId: 'c-1' }; })({
    message: '@codex co-write this page', sourceSequence: 42, tags: {}, candidates: [onlyOne],
    managedWorkspace: true, managedOnly: true });
  assert.equal(calls, 0, "one harness, one directory, the runtime's own model: no question is left");
  assert.equal(contextReads, 0, "skip Channel context DB read when no question asks Jev");
  assert.equal(result.workspaceReference, undefined);
  assert.equal(result.useRuntimeDefaultModel, true);
  assert.deepEqual(result.parameterEvidence.choices,
    [{ key: 'workspace', selected: 'workspace_0', probabilities: { workspace_0: 1 }, only: true }]);
  assert.equal(result.parameterEvidence.rubricVersion, 'registration-parameters-v12');
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(result.parameterEvidence), result.parameterEvidence);
  // A choice beside it is still Jev's to make, and the one-option question goes with it as before.
  const asked = [];
  const withModels = await registrationLaunchChooser(async input => { asked.push(input); return answer(input); })({
    message: '@codex co-write this page', tags: {}, candidates: [candidates[0]],
    managedWorkspace: true, managedOnly: true });
  assert.deepEqual(asked.map(call => Object.keys(call.questions)), [['workspace', 'modelEffort']]);
  assert.equal(withModels.parameterEvidence.choices.some(choice => choice.only), false);
});

const modelOptions = call => Object.values(call.questions.modelEffort.criteria).map(value => JSON.parse(value));

test('an empty model list skips model selection, even beside an observed catalog', async () => {
  for (const harness of ['cursor', 'codex', 'claude', 'kimi']) {
    const candidate = { ...candidates[0], key: { ...candidates[0].key, harness }, models: [], supportsRequestedEffort: true,
      modelCatalog: [{ model: 'gpt-5.4', description: 'Reported', efforts: [{ value: 'medium', description: 'Default' }] }] };
    const calls = [];
    const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
      message: `@${harness}`, tags: {}, candidates: [candidate] });
    assert.deepEqual(Object.keys(calls.at(-1).questions), ['workspace']);
    assert.equal(chosen.useRuntimeDefaultModel, true);
    assert.equal(chosen.model, '');
    assert.equal(chosen.effort, undefined);
    assert.equal(Object.hasOwn(chosen.parameterEvidence.selections, 'model'), false);
    assert.deepEqual(chosen.parameterEvidence.choices.map(choice => choice.key), ['workspace']);
    const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
    assert.deepEqual(parseLaunchParameterEvidence(chosen.parameterEvidence), chosen.parameterEvidence);
    // No model override is allowed, so any explicit model is unavailable, including one
    // spelled like the harness; so is an effort while the daemon cannot carry it to the default model.
    for (const tags of [{ model: harness }, { model: 'gpt-5.4' }, { effort: 'medium' }]) {
      await assert.rejects(registrationLaunchChooser(async input => answer(input))({
        message: `@${harness}`, tags, candidates: [candidate] }), error => error.code === (tags.effort
        ? 'registration_effort_unavailable' : 'registration_model_unavailable'));
    }
  }
});

test("a daemon that applies a native model offers the runtime's own catalog beside its default", async () => {
  const candidate = { ...candidates[0], key: { ...candidates[0].key, harness: 'claude' }, models: [], supportsNativeModel: true,
    modelCatalog: [
      { model: 'claude-opus-5-5', description: '', efforts: [], names: ['default', 'Default (recommended)'], isDefault: true },
      { model: 'claude-sonnet-5-5', description: 'Everyday', efforts: [], names: ['sonnet', 'Sonnet'] },
      { model: 'claude-haiku-5-5', description: 'Fast', efforts: [], names: ['haiku'] }] };
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  const choose = async (tags, options = {}) => {
    const calls = [];
    const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input, options); })({
      message: '@claude review this', tags, candidates: [candidate] });
    assert.deepEqual(parseLaunchParameterEvidence(chosen.parameterEvidence), chosen.parameterEvidence);
    return { chosen, calls };
  };
  // The runtime's default is the first option; the default entry is not offered twice.
  const kept = await choose({}, { modelEffort: 'model_0' });
  const offered = Object.values(kept.calls[0].questions.modelEffort.criteria).map(value => JSON.parse(value).model);
  assert.deepEqual(offered, ['', 'claude-sonnet-5-5', 'claude-haiku-5-5']);
  assert.deepEqual([kept.chosen.useRuntimeDefaultModel, kept.chosen.model, kept.chosen.preferredModel], [true, '', undefined]);
  assert.equal(Object.hasOwn(kept.chosen.parameterEvidence.selections, 'model'), false);
  // Jev's pick from the catalog starts the runtime on it, on the runtime-default authority.
  const picked = await choose({}, { modelEffort: 'model_1' });
  assert.deepEqual([picked.chosen.useRuntimeDefaultModel, picked.chosen.model, picked.chosen.preferredModel],
    [true, '', 'claude-sonnet-5-5']);
  assert.equal(picked.chosen.parameterEvidence.selections.model, 'claude-sonnet-5-5');
  // A written model is matched by any name the runtime gives it, and is then the only option.
  const written = await choose({ model: 'Sonnet' });
  assert.equal(written.chosen.preferredModel, 'claude-sonnet-5-5');
  assert.deepEqual(Object.keys(written.calls[0].questions.modelEffort.criteria), ['model_0']);
  await assert.rejects(choose({ model: 'gpt-6' }), error => error.code === 'registration_model_unavailable');
  // A daemon that cannot apply it keeps the old contract: no model choice, a written model refused.
  const old = { ...candidate, supportsNativeModel: undefined };
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({
    message: '@claude', tags: { model: 'sonnet' }, candidates: [old] }), error => error.code === 'registration_model_unavailable');
});

test('a requested effort applies to the runtime default model without a model choice', async () => {
  const candidate = { ...candidates[0], models: [], supportsRequestedEffort: true, supportsDefaultModelEffort: true,
    parameterModel: 'gpt-5.4',
    modelCatalog: [{ model: 'gpt-5.4', description: 'Reported', efforts: [{ value: 'high', description: 'Thorough' }] }] };
  const calls = [];
  const choose = (tags, from = candidate) => registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: `@codex effort:${tags.effort}`, tags, candidates: [from] });
  const chosen = await choose({ effort: 'high' });
  assert.deepEqual(Object.keys(calls.at(-1).questions), ['workspace'], 'the effort is the author\'s, not a choice');
  assert.deepEqual([chosen.useRuntimeDefaultModel, chosen.model, chosen.effort], [true, '', 'high']);
  assert.deepEqual(chosen.parameterEvidence.selections.effort, 'high');
  assert.equal(Object.hasOwn(chosen.parameterEvidence.selections, 'model'), false);
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(chosen.parameterEvidence), chosen.parameterEvidence);
  // Effort requires positive evidence for the current default model.
  await assert.rejects(choose({ effort: 'medium' }), error => error.code === 'registration_effort_unavailable');
  await assert.rejects(choose({ effort: 'medium' }, { ...candidate, modelCatalog: undefined }),
    error => error.code === 'registration_effort_unavailable');
  await assert.rejects(choose({ effort: 'high', model: 'gpt-5.4' }), error => error.code === 'registration_effort_unavailable');
});

test('effort routing excludes unproven controls before weighing fit or machine headroom', async () => {
  const supported = { ...candidates[0], models: [], supportsRequestedEffort: true, supportsDefaultModelEffort: true,
    parameterModel: 'reasoner', modelCatalog: [{ model: 'reasoner', description: '', efforts: [{ value: 'high', description: '' }] }] };
  const unsupported = { ...supported, key: { ...supported.key, harness: 'cursor' },
    observations: { machineResources: { cpuUsagePercent: 0 }, quota: { remainingPercent: 100, assumed: true } } };
  for (const missing of [
    { modelCatalog: [{ model: 'reasoner', description: '', efforts: [] }] },
    { modelCatalog: undefined },
    { parameterModel: undefined },
    { parameterModel: 'other-model' },
    { supportsDefaultModelEffort: false },
  ]) {
    const cursor = { ...unsupported, ...missing };
    const chosen = await registrationLaunchChooser(async input => answer(input))({
      message: '@auto effort:high', tags: { effort: 'high' }, candidates: [cursor, supported] });
    assert.deepEqual(chosen.key, supported.key);
    assert.equal(chosen.effort, 'high');
    await assert.rejects(registrationLaunchChooser(async () => { throw new Error('must not evaluate'); })({
      message: '@cursor effort:high', tags: { effort: 'high' }, candidates: [cursor] }),
    error => error.code === 'registration_effort_unavailable');
  }
  // Declaring model names does not prove that the provider can set effort either.
  await assert.rejects(registrationLaunchChooser(async () => { throw new Error('must not evaluate'); })({
    message: '@auto model:reasoner effort:high', tags: { model: 'reasoner', effort: 'high' },
    candidates: [{ ...unsupported, models: ['reasoner'], modelCatalog: undefined }] }),
  error => error.code === 'registration_effort_unavailable');
});

test('default-only harnesses read location and fit in one call, then weigh machine load', async () => {
  const calls = [];
  const available = twoHarnesses.map(candidate => ({ ...candidate, models: [] }));
  available.push({ ...available[1], key: { ...available[1].key, ownerUserId: 'idle', machineId: 'idle' },
    workspaces: available[1].workspaces.map(workspace => ({ ...workspace, machineId: 'idle' })),
    observations: { outstandingMachineAllocations: 0, quota: { remainingPercent: 100, assumed: true },
      machineResources: { cpuUsagePercent: 5 } } });
  const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@auto inspect', tags: {}, candidates: available, summon: { text: '@auto', start: 0, end: 5 } });
  assert.deepEqual(calls.map(call => Object.keys(call.questions)), [['workspace', 'fit_0', 'fit_1']]);
  assert.equal(chosen.key.machineId, 'idle');
  assert.equal(chosen.useRuntimeDefaultModel, true);
  assert.equal(chosen.parameterEvidence.placement.ranking[0].machineId, 'idle');
});

test('declared models are a choice only for the environment that runs the work', async () => {
  const roomy = { evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
    quota: { remainingPercent: 100, assumed: true }, machineResources: { observedAt: 'now', cpuUsagePercent: 10 } };
  const calls = [];
  const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex', tags: {}, candidates: [{ ...candidates[0], models: [] }, { ...candidates[1], observations: roomy }] });
  assert.deepEqual(modelOptions(calls.at(-1)).map(option => option.model), ['small', 'large']);
  assert.equal(chosen.key.machineId, 'last');
  assert.equal(chosen.useRuntimeDefaultModel, undefined);
  // The default-only environment with more room runs its runtime default; nothing is asked.
  calls.length = 0;
  const defaults = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex', tags: {}, candidates: [{ ...candidates[0], models: [], observations: roomy }, candidates[1]] });
  assert.equal(defaults.key.machineId, 'first');
  assert.equal(defaults.useRuntimeDefaultModel, true);
  assert.deepEqual(calls.map(call => Object.keys(call.questions)), [['workspace']]);
});

test('an explicit model list offers the observed catalog intersected with it', async () => {
  const candidate = { ...candidates[0], models: ['gpt-5.4', 'gpt-5.5'], supportsRequestedEffort: true,
    modelCatalog: [
      { model: 'gpt-5.4', description: 'Reported', efforts: [{ value: 'medium', description: 'Default' }] },
      { model: 'gpt-6-private', description: 'Not allowed', efforts: [{ value: 'high', description: 'Deep' }] }] };
  const calls = [];
  const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex', tags: {}, candidates: [candidate] });
  assert.deepEqual(modelOptions(calls.at(-1)).map(option => option.model), ['gpt-5.4']);
  assert.equal(chosen.model, 'gpt-5.4');
  assert.equal(chosen.useRuntimeDefaultModel, undefined);
  // A model the list does not allow is never offered, observed or not.
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({
    message: '@codex model:gpt-6-private', tags: { model: 'gpt-6-private' }, candidates: [candidate] }),
  error => error.code === 'registration_model_unavailable');
  // Without any observed catalog entry, the allowed models themselves are the options.
  const unobserved = [];
  const declared = await registrationLaunchChooser(async input => { unobserved.push(input); return answer(input); })({
    message: '@codex', tags: {}, candidates: [{ ...candidate, modelCatalog: undefined }] });
  assert.deepEqual(modelOptions(unobserved.at(-1)).map(option => [option.model, option.default]), [['gpt-5.4', undefined], ['gpt-5.5', undefined]]);
  assert.equal(declared.model, 'gpt-5.5');
  assert.equal(declared.useRuntimeDefaultModel, undefined);
});

test('observed models retain automatic model and supported effort selection', async () => {
  const candidate = { ...candidates[0], models: ['large'], supportsRequestedEffort: true,
    modelCatalog: [{ model: 'large', description: 'Runtime report', efforts: [{ value: 'high', description: 'Thorough' }] }] };
  const chosen = await registrationLaunchChooser(async input => answer(input))({
    message: '@codex', tags: {}, candidates: [candidate] });
  assert.equal(chosen.useRuntimeDefaultModel, undefined);
  assert.equal(chosen.model, 'large');
  assert.equal(chosen.effort, 'high');
});

test('a listed repository comes first; directories are offered only when no repository is', async () => {
  const repo = (name) => ({ reference: `repo:owner/${name}`, repo: `owner/${name}`, machineId: 'first', description: name });
  const candidate = { ...candidates[0], workspaceReferences: ['workspace-a', 'repo:owner/project', 'repo:owner/docs'],
    workspaces: [candidates[0].workspaces[0], repo('project'), repo('docs')] };
  const calls = [];
  const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex', tags: {}, candidates: [candidate], managedWorkspace: true });
  assert.deepEqual(Object.values(calls[0].questions.workspace.criteria).map(value => JSON.parse(value).repo), ['owner/project', 'owner/docs']);
  assert.equal(chosen.workspaceReference, 'repo:owner/docs');
  assert.deepEqual(chosen.parameterEvidence.selections, { model: 'large', workspaceKind: 'repo', repo: 'owner/docs' });
  // An explicit pwd: still names its directory, even beside repositories.
  const explicit = await registrationLaunchChooser(async input => answer(input))({ message: '@codex pwd:/projects/a', tags: { pwd: '/projects/a' }, candidates: [candidate] });
  assert.equal(explicit.workspaceReference, 'workspace-a');
  assert.equal(explicit.parameterEvidence.selections.workspaceKind, 'local-path');
  assert.equal(explicit.parameterEvidence.selections.repo, undefined);
  // Without a repository, registered and managed directories are the choices.
  calls.length = 0;
  const directory = await registrationLaunchChooser(async input => { calls.push(input); return answer(input, { workspace: 'workspace_0' }); })({
    message: '@codex', tags: {}, candidates: [candidates[0]], managedWorkspace: true });
  assert.equal(Object.keys(calls[0].questions.workspace.criteria).length, 3);
  assert.equal(directory.workspaceReference, 'workspace-a');
  assert.equal(directory.parameterEvidence.selections.repo, undefined);
});

test('a Run that checks out repositories itself starts in its managed directory; Jev guesses no repository', async () => {
  const repo = (name) => ({ reference: `repo:owner/${name}`, repo: `owner/${name}`, machineId: 'first', description: name });
  const candidate = { ...candidates[0], supportsRepoCheckout: true,
    workspaceReferences: ['workspace-a', 'repo:owner/project', 'repo:owner/docs'],
    workspaces: [candidates[0].workspaces[0], repo('project'), repo('docs')] };
  const calls = [];
  const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex fix the docs site', tags: {}, candidates: [candidate], managedWorkspace: true });
  assert.ok(calls.every(call => !call.questions.workspace || Object.keys(call.questions.workspace.criteria).length === 1));
  assert.equal(chosen.workspaceReference, undefined);
  assert.equal(chosen.parameterEvidence.selections.workspaceKind, 'managed');
  // An author who names the repository still gets it checked out at launch.
  const named = await registrationLaunchChooser(async input => answer(input))({
    message: '@codex repo:owner/docs', tags: { repo: 'owner/docs' }, candidates: [candidate], managedWorkspace: false });
  assert.equal(named.workspaceReference, 'repo:owner/docs');
  // A machine whose daemon cannot check out yet still has a repository chosen for it.
  calls.length = 0;
  const legacy = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex', tags: {}, candidates: [candidate, { ...candidate, supportsRepoCheckout: undefined,
      key: { ...candidate.key, machineId: 'second' } }], managedWorkspace: true });
  assert.equal(legacy.parameterEvidence.selections.workspaceKind, 'repo');
});

const summon = { text: '@codex', start: 0, end: 6 };
test('a summon its send asked to launch asks Jev no intent question', async () => {
  const calls = [];
  const result = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@codex inspect', tags: {}, candidates, summon });
  assert.deepEqual(calls.map(call => Object.keys(call.questions)), [['workspace', 'modelEffort']]);
  assert.equal(Object.hasOwn(calls[0].state, 'summon'), false);
  assert.deepEqual(result.parameterEvidence.intent, { source: 'author' });
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(result.parameterEvidence), result.parameterEvidence);
});
test('a message that summons nobody asks Jev whether to start and a no refuses', async () => {
  const calls = [];
  const choose = registrationLaunchChooser(async input => { calls.push(input); return answer(input, { intent: 'conversation' }); });
  await assert.rejects(choose({ message: 'thanks everyone', tags: {}, candidates: twoHarnesses, askToStart: true }),
    error => error.code === 'start_intent_declined' && error.status === 409);
  assert.deepEqual(Object.keys(calls[0].questions), ['intent', 'workspace', 'fit_0', 'fit_1', 'modelEffort_0', 'modelEffort_1']);
  assert.deepEqual(Object.keys(calls[0].questions.intent.criteria), ['summon', 'conversation']);
  const result = await registrationLaunchChooser(async input => answer(input, { intent: 'summon' }))({
    message: 'fix the flaky login test', tags: {}, candidates, askToStart: true });
  assert.equal(result.parameterEvidence.intent.source, 'jev');
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(result.parameterEvidence), result.parameterEvidence);
});


test("dynamic parameters constrain eligible harnesses and the model which advertised them", async () => {
  const parameters = [{ id: "future-speed", label: "Speed", options: ["turbo"] }];
  const tags = { parameters: JSON.stringify({ "future-speed": "turbo" }) };
  const catalog = [{ ...candidates[0], key: { ...candidates[0].key, harness: "kimi" }, supportsRequestedParameters: true, parameters, parameterModel: "large" },
    { ...candidates[1], parameters: [] }];
  const calls = [];
  const chooser = registrationLaunchChooser(async input => { calls.push(input); return answer(input); });
  const selected = await chooser({ message: "@auto param.future-speed:turbo", tags, candidates: catalog });
  assert.equal(selected.key.harness, "kimi");
  assert.equal(selected.model, "large");
  assert.deepEqual(selected.parameters, { "future-speed": "turbo" });
  assert.deepEqual(calls.map(call => Object.keys(call.questions)), [["workspace", "modelEffort"]],
    "one harness offers it: Jev scores no fit");
  await assert.rejects(chooser({ message: "@auto", tags, candidates: [{ ...catalog[0], parameters: [] }] }),
    error => error.code === "registration_parameter_unavailable");
  await assert.rejects(chooser({ message: "@auto", tags: { ...tags, model: "small" }, candidates: catalog }),
    error => error.code === "registration_model_unavailable");
  const aliased = await chooser({ message: "@auto", tags, candidates: [{ ...catalog[0],
    models: ["alias"], modelAliases: { alias: "large" } }] });
  assert.equal(aliased.model, "alias");
});


test("cold catalogs defer authored parameters only to a capable native runtime", async () => {
  const chooser = registrationLaunchChooser(async input => answer(input));
  const tags = { parameters: JSON.stringify({ fast: "true" }) };
  const cold = { ...candidates[0], supportsRequestedParameters: true };
  const selected = await chooser({ message: "@auto fast:true", tags, candidates: [cold] });
  assert.deepEqual(selected.parameters, { fast: "on" });
  for (const candidate of [{ ...cold, parameters: [] }, { ...cold, supportsRequestedParameters: false }]) {
    await assert.rejects(chooser({ message: "@auto", tags, candidates: [candidate] }),
      error => error.code === "registration_parameter_unavailable");
  }
});

test('a machine kept out of automatic assignment runs only work that names it', async () => {
  // 2026-10-05: an owner's laptop must never take auto-assigned work, since it may close at any time.
  const kept = candidates.map(candidate => candidate.key.machineId === 'last' ? { ...candidate, autoAssign: false } : candidate);
  const offered = [];
  const auto = await registrationLaunchChooser(async input => { offered.push(input); return answer(input); })({
    message: '@codex', tags: {}, candidates: kept });
  assert.equal(auto.key.machineId, 'first');
  // Load alone would prefer it, and still it is not chosen.
  const busy = { ...kept[0], observations: { evaluatedAt: 'now', outstandingMachineAllocations: 9,
    outstandingRegistrationAllocations: 9, quota: { remainingPercent: 100, assumed: true } } };
  assert.equal((await registrationLaunchChooser(async input => answer(input))({
    message: '@codex', tags: {}, candidates: [busy, kept[1]] })).key.machineId, 'first');
  await assert.rejects(registrationLaunchChooser(async () => assert.fail('Jev must not be called'))({
    message: '@codex', tags: {}, candidates: [kept[1]] }), error => error.code === 'registration_machine_not_auto_assigned');
  // Named by `machine:` or by a directory registered on it, it runs the work.
  assert.equal((await registrationLaunchChooser(async input => answer(input))({
    message: '@codex machine:last', tags: { machine: 'last' }, candidates: kept })).key.machineId, 'last');
  const byDirectory = await registrationLaunchChooser(async input => answer(input))({
    message: '@codex pwd:/projects/a', tags: { pwd: '/projects/a' }, candidates: [kept[1]] });
  assert.equal(byDirectory.key.machineId, 'last');
});

test("a laptop is the machine's own form; Jev is not asked and headroom still picks", async () => {
  const resources = (formFactor, cpuUsagePercent) => ({ evaluatedAt: 'now', outstandingMachineAllocations: 0,
    outstandingRegistrationAllocations: 0, quota: { remainingPercent: 100, assumed: true },
    machineResources: { observedAt: 'now', cpuLogicalCount: 8, cpuUsagePercent, ...(formFactor ? { formFactor } : {}) } });
  // The idle laptop has the most headroom, so it runs the work. Its form is not a question.
  const mixed = [{ ...candidates[0], observations: resources(undefined, 80) }, { ...candidates[1], observations: resources('laptop', 5) }];
  const asked = [];
  const selected = await registrationLaunchChooser(async input => { asked.push(input); return answer(input); })({
    message: '@codex migrate every service overnight', tags: {}, candidates: mixed });
  assert.equal(selected.key.machineId, 'last');
  assert.equal(Object.hasOwn(asked[0].questions, 'placement'), false);
  assert.deepEqual(asked.map(call => Object.keys(call.questions)), [['workspace', 'modelEffort']]);
  assert.equal(selected.parameterEvidence.choices.some(choice => choice.key === 'placement'), false);
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(selected.parameterEvidence), selected.parameterEvidence);
});


test('an environment that failed to start in the last 30 minutes goes after every one that did not', async () => {
  // 2026-10-17: `@auto` sent a new user's first task to a Grok that could not start, twice in a row.
  const machine = (id, load, startupFailedAt) => ({ ...candidates[0], key: { ...candidates[0].key, machineId: id },
    ...(startupFailedAt ? { startupFailedAt } : {}),
    observations: { evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100, assumed: true },
      machineResources: { observedAt: 'now', cpuLogicalCount: 8, loadAverage: [load, 0, 0] } } });
  const failed = machine('failed', 0, '2026-10-17T09:38:00.000Z'), busy = machine('busy', 6);
  const ranked = jointRanking([failed, busy], () => 1);
  assert.deepEqual(ranked.map(item => item.candidate.key.machineId), ['busy', 'failed']);
  // Weighed only against its own kind: the failed one does not push the busy one off the frontier.
  assert.deepEqual(ranked.map(item => item.frontier), [true, true]);
  // A better fit that failed still goes last; with nothing else, it still runs the work.
  assert.equal(jointRanking([failed, busy], candidate => candidate === failed ? 1 : 1 / 3)[0].candidate, busy);
  assert.equal(jointRanking([failed], () => 1)[0].candidate, failed);
  // The chooser records the breaker in its evidence.
  const chosen = await registrationLaunchChooser(async input => answer(input))({ message: '@codex', tags: {},
    candidates: [{ ...candidates[0], ...failed, key: candidates[0].key }, { ...candidates[1], observations: busy.observations }] });
  assert.deepEqual(chosen.key, candidates[1].key);
  assert.equal(chosen.parameterEvidence.placement.ranking[1].startupFailedAt, '2026-10-17T09:38:00.000Z');
  assert.equal(chosen.parameterEvidence.placement.ranking[0].startupFailedAt, undefined);
});

test('an environment whose latest summons all ended without a reply goes after every one that answers', async () => {
  // 2026-11-13: a Cursor that connected and ended every turn saying nothing took `@auto` work for two days.
  const machine = (id, unansweredAt) => ({ ...candidates[0], key: { ...candidates[0].key, machineId: id }, ...(unansweredAt ? { unansweredAt } : {}),
    observations: { evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100, assumed: true } } });
  const silent = machine('silent', '2026-11-13T09:10:00.000Z'), answering = machine('answering');
  assert.deepEqual(jointRanking([silent, answering], candidate => candidate === silent ? 1 : 1 / 3).map(item => item.candidate.key.machineId),
    ['answering', 'silent']);
  // With nothing else to ask, it is still asked: whoever summoned it reads what comes of it.
  assert.equal(jointRanking([silent], () => 1)[0].candidate, silent);
  const chosen = await registrationLaunchChooser(async input => answer(input))({ message: '@codex', tags: {},
    candidates: [{ ...candidates[0], ...silent, key: candidates[0].key }, { ...candidates[1], observations: answering.observations }] });
  assert.deepEqual(chosen.key, candidates[1].key);
  assert.equal(chosen.parameterEvidence.placement.ranking[1].unansweredAt, '2026-11-13T09:10:00.000Z');
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(chosen.parameterEvidence), chosen.parameterEvidence);
});

test('an environment that already failed an earlier attempt of the same Norn request ranks behind untripped candidates', async () => {
  const machine = (id, harness, priorAttemptFailedAt) => ({ ...candidates[0],
    key: { ...candidates[0].key, machineId: id, harness },
    ...(priorAttemptFailedAt ? { priorAttemptFailedAt } : {}),
    observations: { evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100, assumed: true } } });
  const failed = machine('srv', 'cursor', '2026-12-10T01:00:10.311Z');
  const healthy = machine('srv', 'codex');
  // Even with higher fit, the registration that broke off on epoch 0 goes behind untripped alternatives.
  assert.deepEqual(jointRanking([failed, healthy], candidate => candidate === failed ? 1 : 1 / 3).map(item => item.candidate.key.harness),
    ['codex', 'cursor']);
  // When no alternative exists, the failed registration can still be retried rather than failing with registration_not_found.
  assert.equal(jointRanking([failed], () => 1)[0].candidate, failed);
  const chosen = await registrationLaunchChooser(async input => answer(input))({ message: '@auto', tags: {},
    automaticHarness: true,
    candidates: [{ ...candidates[0], ...failed, key: candidates[0].key }, { ...candidates[1], observations: healthy.observations }] });
  assert.deepEqual(chosen.key, candidates[1].key);
  assert.equal(chosen.parameterEvidence.placement.ranking[1].priorAttemptFailedAt, '2026-12-10T01:00:10.311Z');
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(chosen.parameterEvidence), chosen.parameterEvidence);
});

test('every environment on a machine that left the Hub\'s last command unanswered goes after every other', async () => {
  // 2026-11-20: two daemons refused every command for six hours while connected, and `@auto`
  // kept sending work to them: the harness that had just failed there, then the next one.
  const on = (machineId, harness, machineUnansweredAt) => ({ ...candidates[0],
    key: { ...candidates[0].key, machineId, harness }, ...(machineUnansweredAt ? { machineUnansweredAt } : {}),
    observations: { evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100, assumed: true } } });
  const at = '2026-11-20T10:23:00.000Z';
  const quiet = [on('quiet', 'antigravity', at), on('quiet', 'claude', at)], answering = on('answering', 'opencode');
  // A better fit on the quiet machine still goes last, whichever of its harnesses it is.
  assert.deepEqual(jointRanking([...quiet, answering], candidate => candidate === answering ? 1 / 3 : 1)
    .map(item => item.candidate.key.harness), ['opencode', 'antigravity', 'claude']);
  // With no other machine, the work still goes there: its answer is what ends the mark.
  assert.deepEqual(jointRanking(quiet, () => 1).map(item => item.candidate.key.machineId), ['quiet', 'quiet']);
  const chosen = await registrationLaunchChooser(async input => answer(input))({ message: '@codex', tags: {},
    candidates: [{ ...candidates[0], ...quiet[0], key: candidates[0].key }, { ...candidates[1], observations: answering.observations }] });
  assert.deepEqual(chosen.key, candidates[1].key);
  assert.equal(chosen.parameterEvidence.placement.ranking[1].machineUnansweredAt, at);
  assert.equal(chosen.parameterEvidence.placement.ranking[0].machineUnansweredAt, undefined);
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(chosen.parameterEvidence), chosen.parameterEvidence);
});

test('of the machines offering a harness, the one that measurably starts it sooner runs the work; speed never chooses the harness', async () => {
  // 2026-11-30, antigravity from a prepared launch to its first turn: 4.35 s on a Linux server, 8.4 s on a Windows workstation.
  const environment = (harness, machineId, startupLatencyMs) => ({ ...candidates[0],
    key: { ...candidates[0].key, harness, machineId }, machineName: machineId, ...(startupLatencyMs ? { startupLatencyMs } : {}),
    workspaces: candidates[0].workspaces.map(workspace => ({ ...workspace, machineId })),
    observations: { evaluatedAt: 'now', outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100, assumed: true },
      machineResources: { observedAt: 'now', cpuLogicalCount: 8, loadAverage: [0, 0, 0] } } });
  const server = environment('antigravity', 'server', 4_350), workstation = environment('antigravity', 'workstation', 8_400);
  const ranked = jointRanking([workstation, server], () => 1 / 3);
  assert.deepEqual(ranked.map(item => item.candidate.key.machineId), ['server', 'workstation']);
  assert.deepEqual(ranked.map(item => Math.round(item.startupQuality * 100) / 100), [1, 0.52]);
  assert.deepEqual(ranked.map(item => item.frontier), [true, false]);
  // A harness that starts slower everywhere is not held back for it: each is
  // measured against the machines offering that same harness.
  const slowHarness = environment('opencode', 'server', 40_000), fastHarness = environment('claude', 'server', 3_000);
  assert.deepEqual(jointRanking([slowHarness, fastHarness], () => 1 / 3).map(item => [item.startupQuality, item.frontier]),
    [[1, true], [1, true]]);
  assert.equal(jointRanking([fastHarness, slowHarness],
    candidate => candidate.key.harness === 'opencode' ? 2 / 3 : 1 / 3)[0].candidate, slowHarness);
  // Without enough launches a machine is not judged on startup, and the only
  // measured one is its own fastest: neither is held back.
  const unmeasured = environment('antigravity', 'laptop');
  assert.equal(jointRanking([unmeasured, workstation], () => 1 / 3)[0].startupQuality, undefined);
  assert.deepEqual(jointRanking([workstation, unmeasured], () => 1 / 3).map(item => [item.candidate.key.machineId, item.frontier]),
    [['workstation', true], ['laptop', true]]);
  // The chooser records each one's measured startup, and the evidence parses.
  const chosen = await registrationLaunchChooser(async input => answer(input))({ message: '@auto', tags: {},
    candidates: [workstation, server] });
  assert.equal(chosen.key.machineId, 'server');
  assert.deepEqual(chosen.parameterEvidence.placement.ranking.map(item => [item.machineId, item.startupLatencyMs, item.startupQuality]),
    [['server', 4_350, 1], ['workstation', 8_400, 0.518]]);
  const { parseLaunchParameterEvidence } = await import('@xmatrix/protocol');
  assert.deepEqual(parseLaunchParameterEvidence(chosen.parameterEvidence), chosen.parameterEvidence);
});

test('level on the weakest side, the next-weakest decides: a slow network does not hand the work to the worse fit', () => {
  // 2026-10-17 15:46: on one machine whose network quality was 0.05, every
  // environment was level on it, and a 0.25 fit Cursor beat a 0.94 fit Grok
  // on reply time alone, a side since replaced by startup time between machines.
  const now = Date.now(), observedAt = new Date(now - 1000).toISOString();
  const slowNetwork = harness => ({ ...candidates[0], key: { ...candidates[0].key, harness },
    observations: { evaluatedAt: observedAt, outstandingMachineAllocations: 0, outstandingRegistrationAllocations: 0,
      quota: { remainingPercent: 100, assumed: true },
      machineResources: { observedAt, cpuLogicalCount: 8, loadAverage: [0, 0, 0], network: { observedAt,
        target: 'cloudflare-speed', protocol: 'https', attempts: 10, failures: 0, latencyP95Ms: 700, latencyMedianMs: 300 } } } });
  const cursor = slowNetwork('cursor'), grok = slowNetwork('grok'), claude = slowNetwork('claude');
  const fits = { cursor: 0.25, grok: 0.94, claude: 0.01 };
  const fast = { ...claude, key: { ...claude.key, machineId: 'fast' }, observations: { ...claude.observations,
    machineResources: { ...claude.observations.machineResources, network: { ...claude.observations.machineResources.network,
      latencyP95Ms: 35, latencyMedianMs: 20 } } } };
  const ranked = jointRanking([cursor, grok, claude, fast], candidate => fits[candidate.key.harness], now);
  assert.equal(ranked[0].candidate, grok);
  // Grok beats Cursor outright there, so the fast machine's Claude, unbeaten on network, is next.
  assert.deepEqual(ranked.slice(1).map(item => [item.candidate.key.harness, item.candidate.key.machineId, item.frontier]),
    [['claude', 'fast', true], ['cursor', claude.key.machineId, false], ['claude', claude.key.machineId, false]]);
});

test("a Space's model on a machine that declares none runs from the runtime's catalog, and a named model still wins", async () => {
  // 2026-11-16: antigravity's machine declares no models; the Space set Hydrogen
  // while Argon (its default) had no capacity.
  const antigravity = { ...candidates[0], key: { ...candidates[0].key, harness: 'antigravity' }, models: [],
    catalogModels: ['gemini-4-hydrogen-medium'], supportsNativeModel: true, modelCatalog: [
      { model: 'gemini-4-argon-medium', description: '', efforts: [], names: ['Gemini 4 Argon (Medium)'], isDefault: true },
      { model: 'gemini-4-hydrogen-medium', description: '', efforts: [], names: ['Gemini 4 Hydrogen (Medium)'] },
      { model: 'gemini-3.8-flash-medium', description: '', efforts: [], names: ['Gemini 3.8 Flash (Medium)'] }] };
  const calls = [];
  const chosen = await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: '@antigravity look at this', tags: {}, candidates: [antigravity] });
  // Only the Space's model is offered: not the runtime default, not the rest of the catalog.
  const offered = Object.values(calls[0].questions.modelEffort.criteria).map(value => JSON.parse(value).model);
  assert.deepEqual(offered, ['gemini-4-hydrogen-medium']);
  assert.deepEqual([chosen.model, chosen.useRuntimeDefaultModel, chosen.preferredModel], ['', true, 'gemini-4-hydrogen-medium']);
  // A summon that names another catalog model runs that one.
  const named = await registrationLaunchChooser(async input => answer(input))({ message: '@antigravity model:argon',
    tags: { model: 'Gemini 4 Argon (Medium)' }, candidates: [antigravity] });
  assert.deepEqual([named.useRuntimeDefaultModel, named.preferredModel], [true, 'gemini-4-argon-medium']);
  // A daemon that cannot switch the runtime offers nothing for the Space's model.
  await assert.rejects(registrationLaunchChooser(async input => answer(input))({ message: '@antigravity', tags: {},
    candidates: [{ ...antigravity, supportsNativeModel: false }] }));
});

test('unnamed @auto excludes uninstalled, signed-out, and billing-refused candidates while explicit harness summons still reach them', async () => {
  const choose = registrationLaunchChooser(async input => answer(input));
  const healthy = { ...candidates[1], key: { ...candidates[1].key, harness: 'codex' } };
  const signedOut = { ...candidates[0], key: { ...candidates[0].key, harness: 'antigravity' }, signedOut: true };
  const uninstalled = { ...candidates[0], key: { ...candidates[0].key, harness: 'claude' }, uninstalled: true };
  const billingRefused = {
    ...candidates[0],
    key: { ...candidates[0].key, harness: 'cursor' },
    accountBillingRefusal: true,
    observations: {
      ...candidates[0].observations,
      quota: {
        remainingPercent: 0, assumed: false, source: 'daemon',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        usage: {
          quotaSource: 'provider_api', quotaObservedAt: new Date().toISOString(), quotaUsages: [],
          billingHolds: { accountUntil: new Date(Date.now() + 365 * 86_400_000).toISOString() },
        },
      },
    },
  };
  const chosen = await choose({
    message: '@auto check this', tags: {}, automaticHarness: true,
    candidates: [signedOut, uninstalled, billingRefused, healthy],
  });
  assert.equal(chosen.key.harness, 'codex');

  await assert.rejects(
    choose({ message: '@auto check this', tags: {}, automaticHarness: true, candidates: [signedOut, uninstalled] }),
    error => error.code === 'registration_harness_unavailable',
  );
  await assert.rejects(
    choose({ message: '@auto check this', tags: {}, automaticHarness: true, candidates: [billingRefused] }),
    error => error.code === 'registration_quota_exhausted',
  );

  // Explicit summons (`automaticHarness: false`) still reach signed-out and billing-refused candidates (#1630 & recovery).
  const directSignedOut = await choose({
    message: '@auto harness:antigravity', tags: { harness: 'antigravity' }, automaticHarness: false,
    candidates: [signedOut],
  });
  assert.equal(directSignedOut.key.harness, 'antigravity');
  const directBilling = await choose({
    message: '@cursor retry after payment', tags: { harness: 'cursor' }, automaticHarness: false,
    candidates: [billingRefused],
  });
  assert.equal(directBilling.key.harness, 'cursor');
});

test("a summon naming a billing-refused harness runs its Space's model; the refusal's hold refuses no model", async () => {
  // 2026-11-19: `@cursor machine:Workstation` with the Space's model gemini-4-neon failed
  // registration_selection_invalid: the hold read as a used-up account window took every model away.
  const back = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const held = reading({
    scoped: [{ label: '1mo', percent: 4, resetAt: back, scope: 'Auto' }],
    billingHolds: { accountUntil: back },
  });
  const cursor = { ...candidates[0], key: { ...candidates[0].key, harness: 'cursor' }, models: [],
    catalogModels: ['gemini-4-neon'], supportsNativeModel: true, accountBillingRefusal: true, observations: held,
    modelCatalog: [{ model: 'gemini-4-neon', description: '', efforts: [], names: ['Gemini 4 Neon'], quotaScopes: ['API'] }] };
  const choose = registrationLaunchChooser(async input => answer(input));
  const chosen = await choose({ message: '@cursor machine:Workstation test', tags: { harness: 'cursor' },
    automaticHarness: false, candidates: [cursor] });
  assert.deepEqual([chosen.key.harness, chosen.useRuntimeDefaultModel, chosen.preferredModel], ['cursor', true, 'gemini-4-neon']);
  // Declared by the machine itself, the model runs as declared.
  const declared = await choose({ message: '@cursor test', tags: { harness: 'cursor' }, automaticHarness: false,
    candidates: [{ ...cursor, models: ['gemini-4-neon'], catalogModels: undefined }] });
  assert.equal(declared.model, 'gemini-4-neon');
  // A scoped window the provider measured used up still refuses the model, with its quota retry.
  const apiUsed = reading({ account: [{ percent: 100, resetAt: back }],
    scoped: [{ label: '1mo', percent: 100, resetAt: back, scope: 'API' }] });
  await assert.rejects(choose({ message: '@cursor test', tags: { harness: 'cursor' }, automaticHarness: false,
    candidates: [{ ...cursor, observations: apiUsed }] }), error => error.code === 'registration_quota_exhausted');
  // Unnamed @auto still leaves the refused account out.
  await assert.rejects(choose({ message: '@auto test', tags: {}, automaticHarness: true, candidates: [cursor] }),
    error => error.code === 'registration_quota_exhausted');
});

test('a scoped billing refusal holds only that scope for unnamed @auto while keeping other models and explicit summons open (#1837)', async () => {
  const back = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const heldUntil = new Date(Date.now() + 365 * 86_400_000).toISOString();
  const scopedObs = (scopedQuotaUsages, billingHolds) => ({
    evaluatedAt: new Date().toISOString(),
    quota: {
      remainingPercent: 100, assumed: true,
      usage: { quotaSource: 'provider_api', quotaObservedAt: new Date().toISOString(), quotaUsages: [],
        scopedQuotaUsages, ...(billingHolds ? { billingHolds } : {}) },
    },
  });
  const apiHold = { scopes: [{ scope: 'API', until: heldUntil }] };
  const scopedHeld = scopedObs([
    { label: '1mo', percent: 4, resetAt: back, scope: 'Auto' },
  ], apiHold);
  const catalog = [
    { model: 'default', description: 'Auto', efforts: [], names: ['Auto'], isDefault: true, quotaScopes: ['Auto'] },
    { model: 'gemini-4-neon', description: 'API model', efforts: [], names: ['Gemini 4 Neon'], quotaScopes: ['API'] },
  ];
  const cursor = { ...candidates[0], key: { ...candidates[0].key, harness: 'cursor' }, models: [],
    supportsNativeModel: true, observations: scopedHeld, modelCatalog: catalog };
  const choose = registrationLaunchChooser(async input => answer(input));

  // Unnamed @auto stays routable on Cursor's Auto pool and does not offer API models.
  const autoChosen = await choose({ message: '@auto fix this', tags: {}, automaticHarness: true, candidates: [cursor] });
  assert.deepEqual([autoChosen.key.harness, autoChosen.useRuntimeDefaultModel, autoChosen.preferredModel], ['cursor', true, undefined]);

  // Unnamed @auto with a Space pinned exclusively to an API model excludes Cursor.
  const apiOnly = { ...cursor, catalogModels: ['gemini-4-neon'] };
  await assert.rejects(choose({ message: '@auto fix this', tags: {}, automaticHarness: true, candidates: [apiOnly] }),
    error => error.code === 'registration_quota_exhausted');

  // Explicit @cursor still reaches the API model so a user can retry after adding a payment method.
  const explicit = await choose({ message: '@cursor fix this', tags: { harness: 'cursor' },
    automaticHarness: false, candidates: [apiOnly] });
  assert.deepEqual([explicit.key.harness, explicit.useRuntimeDefaultModel, explicit.preferredModel], ['cursor', true, 'gemini-4-neon']);

  // A provider-measured 100% API window still refuses the explicit summon even when the billing hold is lifted.
  const providerApiUsed = scopedObs([
    { label: '1mo', percent: 4, resetAt: back, scope: 'Auto' },
    { label: '1mo', percent: 100, resetAt: back, scope: 'API' },
  ], apiHold);
  await assert.rejects(choose({ message: '@cursor fix this', tags: { harness: 'cursor' },
    automaticHarness: false, candidates: [{ ...apiOnly, observations: providerApiUsed }] }),
    error => error.code === 'registration_quota_exhausted');
});

test('scoped-only default model uses parameterModel fallback when isDefault is absent and never loses to an exhausted-default machine', async () => {
  const now = Date.now();
  const back = new Date(now + 4 * 86_400_000).toISOString();
  const scopedOnlyObs = (scopedQuotaUsages, extra = {}) => ({
    evaluatedAt: new Date(now).toISOString(),
    ...extra,
    quota: {
      remainingPercent: 100, assumed: true,
      usage: { quotaSource: 'provider_api', quotaObservedAt: new Date(now - 30_000).toISOString(), quotaUsages: [],
        scopedQuotaUsages },
    },
  });
  // Exact production shape: Workstation has 0% Gemini, missing isDefault on all rows,
  // parameterModel = gemini-4-neon-high, open Claude & GPT rows, and rich CPU/RAM/network telemetry.
  const workstation = {
    ...candidates[0],
    key: { ...candidates[0].key, machineId: 'machine:workstation', harness: 'antigravity' },
    machineName: 'Workstation',
    models: [],
    supportsNativeModel: true,
    supportsRepoCheckout: true,
    workspaces: candidates[0].workspaces.map(workspace => ({ ...workspace, machineId: 'machine:workstation' })),
    parameterModel: 'gemini-4-neon-high',
    modelCatalog: [
      { model: 'gemini-4-neon-high', description: '', efforts: [], names: ['Gemini 4 Neon (High)'], quotaScopes: ['Gemini'] },
      { model: 'gemini-4-neon-low', description: '', efforts: [], names: ['Gemini 4 Neon (Low)'], quotaScopes: ['Gemini'] },
      { model: 'claude-opus-5-5-high', description: '', efforts: [], names: ['Claude Opus 5.5 (High)'], quotaScopes: ['Claude & GPT'] },
      { model: 'claude-sonnet-5-5-high', description: '', efforts: [], names: ['Claude Sonnet 5.5 (High)'], quotaScopes: ['Claude & GPT'] },
    ],
    observations: scopedOnlyObs(
      [{ label: '1w', percent: 100, resetAt: back, scope: 'Gemini' }],
      {
        machineResources: {
          observedAt: new Date(now).toISOString(),
          cpuLogicalCount: 32,
          cpuUsagePercent: 8,
          memoryTotalBytes: 100_000_000_000,
          memoryAvailableBytes: 60_000_000_000,
          network: {
            observedAt: new Date(now).toISOString(),
            attempts: 10,
            failures: 0,
            latencyP95Ms: 80,
          },
        },
      },
    ),
  };
  const preview = await registrationLaunchChooser(() => assert.fail("no semantic decision"))({
    candidates: [{ ...workstation, firstReplyLatencies: [
      { model: 'gemini-4-neon-high', effort: '', ms: 100 },
      { model: 'claude-sonnet-5-5-high', effort: '', ms: 1000 },
    ] }],
    tags: {}, message: 'Why?', managedWorkspace: true, automaticHarness: true, askToStart: true, preferFastReply: true,
  });
  assert.equal(preview.preferredModel, 'claude-sonnet-5-5-high', 'speed never overrides exhausted model quota');
  // linux-server has 86% Gemini left, no CPU/RAM/network sample (room = 0, unmeasured network).
  const server = {
    ...candidates[1],
    key: { ...candidates[1].key, machineId: 'machine:linux-server', harness: 'antigravity' },
    machineName: 'linux-server',
    models: [],
    supportsNativeModel: true,
    supportsRepoCheckout: true,
    workspaces: candidates[1].workspaces.map(workspace => ({ ...workspace, machineId: 'machine:linux-server' })),
    parameterModel: 'gemini-4-neon',
    modelCatalog: [
      { model: 'gemini-4-neon', description: '', efforts: [], names: ['Gemini 4 Neon'], isDefault: true, quotaScopes: ['Gemini'] },
    ],
    observations: scopedOnlyObs([
      { label: '5h', percent: 14.3, resetAt: back, scope: 'Gemini' },
      { label: '1w', percent: 7.5, resetAt: back, scope: 'Gemini' },
    ]),
  };

  // 1. Unnamed @antigravity must route to linux-server (86% Gemini), never Workstation (0% Gemini).
  const chosen = await registrationLaunchChooser(async input => answer(input))({
    message: '@antigravity what is the status?',
    tags: { harness: 'antigravity' },
    automaticHarness: false,
    managedWorkspace: true,
    candidates: [workstation, server],
  });
  assert.equal(chosen.key.machineId, 'machine:linux-server');
  assert.deepEqual([chosen.useRuntimeDefaultModel, chosen.preferredModel], [true, undefined]);

  // 2. Explicitly targeting Workstation must NOT offer runtime default ("", 0% Gemini);
  //    it must only offer open Claude & GPT models and launch with preferredModel set.
  const calls = [];
  const onWorkstation = await registrationLaunchChooser(async input => {
    calls.push(input);
    return answer(input, { modelEffort: 'model_0' });
  })({
    message: '@antigravity machine:Workstation check this',
    tags: { harness: 'antigravity', machine: 'Workstation' },
    automaticHarness: false,
    managedWorkspace: true,
    candidates: [workstation, server],
  });
  const offered = Object.values(calls[0].questions.modelEffort.criteria).map(value => JSON.parse(value).model);
  assert.deepEqual(offered, ['claude-opus-5-5-high', 'claude-sonnet-5-5-high']);
  assert.equal(onWorkstation.key.machineId, 'machine:workstation');
  assert.deepEqual([onWorkstation.useRuntimeDefaultModel, onWorkstation.preferredModel], [true, 'claude-opus-5-5-high']);

  // 3. Explicitly requesting a Claude & GPT model reaches Workstation without being penalized by Gemini's 0%.
  const explicitClaude = await registrationLaunchChooser(async input => answer(input))({
    message: '@antigravity model:claude-opus-5-5-high check this',
    tags: { harness: 'antigravity', model: 'claude-opus-5-5-high' },
    automaticHarness: false,
    managedWorkspace: true,
    candidates: [workstation, server],
  });
  assert.equal(explicitClaude.key.machineId, 'machine:workstation');
  assert.equal(explicitClaude.preferredModel, 'claude-opus-5-5-high');

  // 4. Even when both machines share identical non-default pairs, upFrontModelsByHarness
  //    must not drop runtimeDefault when one machine still has default quota.
  const serverWithClaude = {
    ...server,
    modelCatalog: [
      { model: 'gemini-4-neon', description: '', efforts: [], names: ['Gemini 4 Neon'], isDefault: true, quotaScopes: ['Gemini'] },
      { model: 'claude-opus-5-5-high', description: '', efforts: [], names: ['Claude Opus 5.5 (High)'], quotaScopes: ['Claude & GPT'] },
      { model: 'claude-sonnet-5-5-high', description: '', efforts: [], names: ['Claude Sonnet 5.5 (High)'], quotaScopes: ['Claude & GPT'] },
    ],
  };
  const upFrontCalls = [];
  const chosenWithSamePairs = await registrationLaunchChooser(async input => {
    upFrontCalls.push(input);
    return answer(input, { modelEffort: 'model_0' });
  })({
    message: '@antigravity check this',
    tags: { harness: 'antigravity' },
    automaticHarness: false,
    managedWorkspace: true,
    candidates: [workstation, serverWithClaude],
  });
  assert.equal(chosenWithSamePairs.key.machineId, 'machine:linux-server');
  assert.deepEqual([chosenWithSamePairs.useRuntimeDefaultModel, chosenWithSamePairs.preferredModel], [true, undefined]);
  const samePairOffered = Object.values(upFrontCalls.at(-1).questions.modelEffort.criteria).map(value => JSON.parse(value).model);
  assert.equal(samePairOffered[0], '');

  // 5. Automatic text tasks exclude scoped-only candidates whose default model (via parameterModel) is at 0%.
  const { rankAutomaticTextTaskCandidates } = await import('../src/registration-launch-choice.ts');
  const textRanked = rankAutomaticTextTaskCandidates([workstation, server], now);
  assert.deepEqual(textRanked.map(item => item.key.machineId), ['machine:linux-server']);

  // 6. quotaRecoveryModel skips the parameterModel default when isDefault is absent.
  assert.equal(
    quotaRecoveryModel(workstation, now, { model: '', quotaScopes: [] }),
    'claude-opus-5-5-high',
  );
});

test('scoped-only quota pace uses target model windows and fit exposes observed/configured models with symmetric instructions', async () => {
  const { environmentQuotaPace, HARNESS_FIT_LEVELS } = await import('../src/registration-launch-choice.ts');
  const now = Date.parse('2026-12-11T00:44:00Z');
  const at = hours => new Date(now + hours * 3_600_000).toISOString();
  const makeScoped = (base, harness, extra, quota) => ({
    ...base,
    key: { ...base.key, harness, machineId: 'linux-box' },
    machineName: 'linux-box',
    description: '',
    models: [],
    supportsNativeModel: true,
    ...extra,
    observations: {
      evaluatedAt: new Date(now).toISOString(),
      outstandingMachineAllocations: 0,
      outstandingRegistrationAllocations: 0,
      machineResources: { observedAt: new Date(now).toISOString(), cpuLogicalCount: 8, cpuUsagePercent: 30, memoryTotalBytes: 100, memoryAvailableBytes: 70 },
      quota: { assumed: false, ...quota },
    },
  });
  const antigravity = makeScoped(
    candidates[0],
    'antigravity',
    {
      catalogModels: ['gemini-4-neon'],
      modelCatalog: [
        { model: 'gemini-4-neon', description: '', efforts: [], names: ['Gemini 4 Neon'], isDefault: true, quotaScopes: ['Gemini'] },
      ],
    },
    {
      remainingPercent: 30.7,
      windows: [
        { label: '5h', usedPercent: 8.8, resetAt: at(3), scope: 'Gemini' },
        { label: '1w', usedPercent: 69.3, resetAt: at(45), scope: 'Gemini' },
      ],
    },
  );
  const cursor = makeScoped(
    candidates[1],
    'cursor',
    {
      modelCatalog: [
        { model: 'default', description: 'Auto', efforts: [], names: ['Auto'], isDefault: true, quotaScopes: ['Auto'] },
      ],
    },
    {
      remainingPercent: 96.7,
      windows: [{ label: '1mo', usedPercent: 3.3, resetAt: at(130), scope: 'Auto' }],
    },
  );

  // 30.7% of a 1w Gemini window with 45h left is ahead of schedule (pace ~1.146 >= 1),
  // so headroom must reflect CPU/memory (0.7) rather than raw remainingPercent (0.307).
  assert.equal(Math.round(environmentQuotaPace(antigravity, now) * 1000) / 1000, 1.146);
  assert.equal(Math.round(environmentHeadroom(antigravity, now) * 1000) / 1000, 0.7);

  // Jev fit questions include symmetric baseline guidance and non-empty models for native-catalog harnesses.
  const calls = [];
  await registrationLaunchChooser(async input => { calls.push(input); return answer(input); })({
    message: 'fix the button layout',
    tags: {},
    automaticHarness: true,
    managedWorkspace: true,
    candidates: [antigravity, cursor],
  });
  assert.match(HARNESS_FIT_LEVELS[0], /unfamiliar/i);
  assert.match(calls[0].questions.fit_0.instructions, /above or below capable/i);
  const payloadOf = key => JSON.parse(calls[0].questions[key].instructions.slice(calls[0].questions[key].instructions.indexOf('{')));
  assert.deepEqual(payloadOf('fit_0'), { harness: 'antigravity', descriptions: [], models: ['gemini-4-neon'] });
  assert.deepEqual(payloadOf('fit_1'), { harness: 'cursor', descriptions: [], models: ['Auto'] });
});

test('oversized launch prompts (such as 180 KiB Memory Dream trees) are bounded to Jev MAX_INPUT_BYTES while preserving head/tail signal and valid UTF-16', async () => {
  const { MAX_INPUT_BYTES } = await import('@xmatrix/decision-model');
  const { digestCanonicalCloneCborV1, utf8ByteLength } = await import('@xmatrix/protocol');
  const header = 'You are running this Space\'s Memory Dream pass.\n<memory-tree>\n';
  const entry = '- page-id-1234 | 记忆树整理测试 🚀 "quoted\\line" | r42 | 1200 chars\n';
  const footer = '\n</memory-tree>\nTRAILING_SIGNAL_END';
  const hugeMessage = header + entry.repeat(2_600) + footer;
  assert.ok(utf8ByteLength(hugeMessage) > 180_000);

  const calls = [];
  const result = await registrationLaunchChooser(async input => {
    calls.push(input);
    return answer(input);
  })({
    message: hugeMessage,
    tags: {},
    automaticHarness: true,
    managedWorkspace: true,
    candidates: twoPhaseCandidates,
  });

  assert.equal(calls.length, 2, 'both environment and parameter waves succeed');
  for (const call of calls) {
    assert.ok(utf8ByteLength(JSON.stringify(call)) <= MAX_INPUT_BYTES, 'every Jev call stays within MAX_INPUT_BYTES');
    assert.equal(call.state.messageTruncated, true);
    assert.equal(call.state.message.isWellFormed(), true, 'truncation never splits UTF-16 surrogate pairs');
    assert.ok(call.state.message.startsWith(header), 'opening instructions stay intact for Jev');
    assert.ok(call.state.message.endsWith(footer), 'trailing context stays intact for Jev');
    assert.match(call.state.message, /truncated for routing/u);
  }
  assert.equal(
    result.parameterEvidence.inputDigest,
    await digestCanonicalCloneCborV1(calls),
    'evidence digest matches the exact bounded inputs Jev evaluated',
  );
});

test('fitRoutingStateToInputBudget returns normal inputs untouched and trims channelContext before starving message budget', async () => {
  const { MAX_INPUT_BYTES } = await import('@xmatrix/decision-model');
  const { utf8ByteLength } = await import('@xmatrix/protocol');
  const smallState = { message: '@auto fix layout' };
  const smallQuestions = { workspace: { type: 'choice', instructions: 'Pick', criteria: { workspace_0: 'a', workspace_1: 'b' } } };
  assert.equal(fitRoutingStateToInputBudget(smallState, smallQuestions), smallState);

  const bulkyCriteria = Object.fromEntries(
    Array.from({ length: 40 }, (_, i) => [`workspace_${i}`, 'x'.repeat(1_300)]),
  );
  const bulkyQuestions = { workspace: { type: 'choice', instructions: 'Pick workspace', criteria: bulkyCriteria } };
  const withContext = {
    message: 'TASK_START ' + 'detail '.repeat(2_000) + ' TASK_END',
    channelContext: {
      channelId: 'ch-1',
      historyTruncated: false,
      messages: Array.from({ length: 12 }, (_, i) => ({ sequence: i + 1, body: `history-${i}-` + 'y'.repeat(800) })),
    },
  };
  const bounded = fitRoutingStateToInputBudget(withContext, bulkyQuestions, MAX_INPUT_BYTES);
  assert.ok(utf8ByteLength(JSON.stringify({ state: bounded, questions: bulkyQuestions })) <= MAX_INPUT_BYTES);
  assert.ok(bounded.message.length >= 2_000, 'message retains healthy routing budget even with bulky questions + channelContext');
  assert.ok(
    bounded.channelContextTruncated === true || bounded.channelContext?.historyTruncated === true,
    'channelContext yields space before starving message',
  );
});

test('fast first replies weigh observed model speed against capacity without semantic routing', async () => {
  const choose = registrationLaunchChooser(() => assert.fail('unexpected evaluation'), () => assert.fail('unexpected context read'));
  const ask = candidates => choose({ candidates, tags: {}, message: 'why?', sourceSequence: 1, askToStart: true,
    automaticHarness: true, managedWorkspace: true, preferFastReply: true });
  const [steady, fast] = twoHarnesses.map((candidate, index) => ({
    ...candidate, supportsRepoCheckout: true,
    observations: { machineResources: { cpuUsagePercent: 20 }, quota: { remainingPercent: 100, assumed: true } },
    modelAliases: { small: 'native-small' },
    firstReplyLatencies: [
      { model: 'unauthorized', effort: '', ms: 10 },
      { model: 'large', effort: '', ms: 5000 },
      { model: 'native-small', effort: '', ms: index ? 900 : 2000 },
    ],
  }));
  assert.deepEqual(await ask([steady, fast]), { key: fast.key, model: 'small' });
  for (const unavailable of [{ signedOut: true }, { autoAssign: false }, { startupFailedAt: new Date().toISOString() },
    { observations: { ...fast.observations, machineResources: { cpuUsagePercent: 99 } } }]) {
    assert.deepEqual(await ask([steady, { ...fast, ...unavailable }]), { key: steady.key, model: 'small' });
  }
  const native = { ...fast, models: [], supportsNativeModel: true, supportsDefaultModelEffort: true,
    modelCatalog: [{ model: 'native-small', description: 'fast', efforts: [{ value: 'medium' }] }],
    firstReplyLatencies: [{ model: 'native-small', effort: 'unknown', ms: 2 }, { model: 'native-small', effort: 'medium', ms: 900 }] };
  assert.deepEqual(await ask([native]), { key: native.key, model: '', preferredModel: 'native-small',
    useRuntimeDefaultModel: true, effort: 'medium' });
  assert.deepEqual(await ask([{ ...native, firstReplyLatencies: [] }]),
    { key: native.key, model: '', useRuntimeDefaultModel: true });
});
