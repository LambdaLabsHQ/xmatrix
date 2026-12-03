import assert from "node:assert/strict";
import test from "node:test";

import {
  decideFirstMessageLaunch,
  dispatchRegistrationLaunchesAfterMessage,
  executeRegistrationLaunchDispatch,
  executeFirstMessageDecision,
  executeSpaceLaunchPreview,
} from "../src/registration-launch-dispatch.ts";
import { databaseRequestContext } from "@xmatrix/db";

/** A directory that places the Channel in an active Space and answers nothing else. */
const placedChannelDirectory = () => ({ cacheMode: 'disabled', transaction: async (_context, callback) => callback({ query: async query => {
  if (query.name === 'channel_space_directory_resolve_v2') return [{ channel_id: 'channel', space_id: 'space', shard_id: 'shard', placement_epoch: 1, entity_version: 1 }];
  if (query.name === 'space_placement_resolve_v1') return [{ space_id: 'space', shard_id: 'shard', placement_epoch: 1, state: 'active', target_shard_id: null, plan_class: 'single' }];
  throw new Error(`unexpected ${query.name}`);
} }) });

const tooOld = { program: 'Cursor CLI', version: '2025.09.12-4852336', minimumVersion: '2026.01.01', machineName: 'Laptop', update: 'cursor-agent update' };

test('composite dispatch persists sanitized rejection through current source and channel authority', async t => {
  const { PostgresRegistrationLaunchRepository } = await import('@xmatrix/db');
  const { digestCanonicalCloneCborV1 } = await import('@xmatrix/protocol');
  const body = '@codex inspect';
  const bodyHash = await digestCanonicalCloneCborV1(body);
  let allowed = true;
  const writes = [];
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, 'dispatchFromMessage', async () => ({
    mode: 'composite', selectionCount: 1, prepared: [], rejected: [
      { selectionIndex: 0, sourceMention: '@codex', code: 'registration_directory_unavailable' },
      { selectionIndex: 1, sourceMention: '@cursor', code: 'registration_harness_outdated', tooOld },
    ],
  }));
  const database = { cacheMode: 'disabled', transaction: async (_context, callback) => callback({ query: async query => {
    if (query.name === 'channel_space_directory_resolve_v2') return [{ channel_id: 'channel', space_id: 'space', shard_id: 'shard', placement_epoch: 1, entity_version: 1 }];
    if (query.name === 'space_placement_resolve_v1') return [{ space_id: 'space', shard_id: 'shard', placement_epoch: 1, state: 'active', target_shard_id: null, plan_class: 'single' }];
    if (query.name === 'channel_capability_runtime_new_work_v3') return allowed ? [{ channel_id: 'channel', space_id: 'space', mode: 'open', archived_at: null, space_role: 'member' }] : [];
    if (query.name === 'runtime_initial_message_source_v7') return [{ entity_version: 1, body_hash: bodyHash, timeline_sequence: 12 }];
    if (query.name === 'routing_command_lock_v1' || query.name === 'runtime_replay_read_v1') return [];
    if (query.name === 'runtime_replay_upsert_v1') { writes.push(JSON.parse(query.values[5])); return []; }
    throw new Error(`unexpected ${query.name}`);
  } }) };
  const input = { database, directory: database, commandId: 'dispatch', actorUserId: 'caller', channelId: 'channel', sourceMessageId: 'message', body };
  await executeRegistrationLaunchDispatch(input);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].sourceMessageId, 'message');
  assert.equal(writes[0].rejected[0].code, 'registration_directory_unavailable');
  // A refusal for a too-old harness keeps what is too old, so its reply names it.
  assert.deepEqual(writes[0].rejected[1].tooOld, tooOld);
  assert.equal(Object.hasOwn(writes[0], 'bodyHash'), false);
  allowed = false;
  await assert.rejects(executeRegistrationLaunchDispatch(input));
  assert.equal(writes.length, 1);
});

function firstMessageChoices({ chosenBy, claimed = true, deadlineAt = '2026-10-02T00:00:03.000Z' } = {}) {
  const calls = [];
  return { calls, choices: {
    open: async input => { calls.push(['open', input.messageId]); return { deadlineAt, ...(chosenBy ? { chosenBy } : {}) }; },
    recommend: async input => { calls.push(['recommend', input.harness ?? null]); return { deadlineAt }; },
    claim: async input => { calls.push(['claim', input.by, input.harness ?? null]); return { claimed }; },
    fail: async input => { calls.push(['fail', input.failureCode]); },
  } };
}
const firstMessageInput = { commandId: 'new-conversation:m1', actorUserId: 'author', channelId: 'channel', messageId: 'm1' };
const clock = () => Date.parse('2026-10-02T00:00:01.000Z');

test('Jev waits out the author window, then its reading wins the one decision and names the harness', async () => {
  const { calls, choices } = firstMessageChoices();
  const waits = [];
  const decision = await decideFirstMessageLaunch({ ...firstMessageInput, choices, read: async () => 'codex' },
    async ms => { waits.push(ms); }, clock);
  assert.deepEqual(decision, { claimed: true, harness: 'codex' });
  assert.deepEqual(waits, [2_000]);
  assert.deepEqual(calls, [['open', 'm1'], ['recommend', 'codex'], ['claim', 'jev', 'codex']]);
});

test('an author who chose first leaves Jev nothing to summon and nothing to report', async () => {
  for (const state of [{ chosenBy: 'author' }, { claimed: false }]) {
    const { calls, choices } = firstMessageChoices(state);
    assert.deepEqual(await decideFirstMessageLaunch({ ...firstMessageInput, choices, read: async () => 'codex' },
      async () => {}, clock), { claimed: false });
    assert.equal(calls.some(([kind]) => kind === 'fail'), false);
  }
});

test('Jev reading the message as conversation decides "none" once the window closes', async () => {
  const { RegistrationAccessError } = await import('@xmatrix/db');
  const { calls, choices } = firstMessageChoices();
  assert.deepEqual(await decideFirstMessageLaunch({ ...firstMessageInput, choices,
    read: async () => { throw new RegistrationAccessError('start_intent_declined', 409); } }, async () => {}, clock),
  { claimed: true });
  assert.deepEqual(calls, [['open', 'm1'], ['recommend', null], ['claim', 'jev', null]]);
});

test('Jev unable to read the message says why, so the card stops waiting', async () => {
  const { RegistrationAccessError } = await import('@xmatrix/db');
  const { calls, choices } = firstMessageChoices();
  await assert.rejects(decideFirstMessageLaunch({ ...firstMessageInput, choices,
    read: async () => { throw new RegistrationAccessError('registration_not_found', 404); } }, async () => {}, clock),
  error => error.code === 'registration_not_found');
  assert.deepEqual(calls, [['open', 'm1'], ['fail', 'registration_not_found']]);
});

test('an author who saw the card late moves the deadline, and Jev waits for the new one', async () => {
  const { RegistrationAccessError } = await import('@xmatrix/db');
  const { calls, choices } = firstMessageChoices();
  let t = clock();
  let claims = 0;
  choices.claim = async input => {
    calls.push(['claim', input.by, input.harness ?? null]);
    if (++claims === 1) throw new RegistrationAccessError('launch_choice_window_open', 409);
    return { claimed: true };
  };
  choices.open = async input => { calls.push(['open', input.messageId]);
    return { deadlineAt: claims ? '2026-10-02T00:00:05.500Z' : '2026-10-02T00:00:03.000Z' }; };
  const waits = [];
  await decideFirstMessageLaunch({ ...firstMessageInput, choices, read: async () => 'codex' },
    async ms => { waits.push(ms); t += ms; }, () => t);
  assert.deepEqual(waits, [2_000, 2_500]);
  assert.deepEqual(calls, [['open', 'm1'], ['recommend', 'codex'], ['claim', 'jev', 'codex'], ['open', 'm1'],
    ['claim', 'jev', 'codex']]);
});

test("Jev's harness is written as its reading the moment Jev has it, before the parameters are chosen", async () => {
  const { calls, choices } = firstMessageChoices();
  let parametersChosen = false;
  await decideFirstMessageLaunch({ ...firstMessageInput, choices,
    read: async onHarness => {
      await onHarness('codex');
      assert.deepEqual(calls.at(-1), ['recommend', 'codex'], 'the reading is written before the parameters');
      parametersChosen = true;
      return 'codex';
    } }, async () => {}, clock);
  assert.equal(parametersChosen, true);
  assert.equal(calls.filter(([kind]) => kind === 'recommend').length, 1, 'written once');
});


test("an Agent's first-message decision is persisted before its harness can be summoned", async t => {
  const { PostgresRegistrationLaunchRepository, PostgresFirstMessageLaunchChoiceRepository } = await import('@xmatrix/db');
  const { calls, choices } = firstMessageChoices({ deadlineAt: '2020-01-01T00:00:00.000Z' });
  for (const [method, implementation] of Object.entries(choices)) {
    t.mock.method(PostgresFirstMessageLaunchChoiceRepository.prototype, method, implementation);
  }
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, 'readHarnessToStart', async () => 'codex');
  const database = placedChannelDirectory();
  const result = await executeFirstMessageDecision({ ...firstMessageInput, database, directory: database,
    evaluatorFor: () => async () => { throw new Error('unused'); }, body: 'start an agent', window: false });
  assert.deepEqual(result, { claimed: true, harness: 'codex' });
  assert.deepEqual(calls, [['open', 'm1'], ['recommend', 'codex'], ['claim', 'jev', 'codex']]);
});

// A summon's stages before its Launch is prepared are recorded, so their
// distribution across every launch says where "Starting" spends its time.
test('a dispatch records how long it resolved, decided and prepared its Launch', async t => {
  const { PostgresRegistrationLaunchRepository } = await import('@xmatrix/db');
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const points = [];
  const env = { RELAY_AUTHORITY_OBSERVABILITY_ENABLED: 'true',
    RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: point => points.push(point) } };
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, 'dispatchFromMessage', async (_input, choose) => {
    await pause(40);
    await choose({ message: '@codex inspect', tags: {}, candidates: [] }).catch(() => undefined);
    await pause(30);
    return { selectionCount: 1, prepared: [{ launchId: 'launch', runId: 'run', instanceId: 'instance', reused: false }], rejected: [] };
  });
  const database = placedChannelDirectory();
  await executeRegistrationLaunchDispatch({ env, database, directory: database, commandId: 'dispatch', actorUserId: 'caller',
    channelId: 'channel', sourceMessageId: 'message', body: '@codex inspect',
    evaluatorFor: () => Object.assign(async () => { throw new Error('not called'); }, {}) });
  const stages = Object.fromEntries(points.filter(point => point.blobs[0] === 'agent_launch_stage')
    .map(point => [point.blobs[2], { outcome: point.blobs[4], ms: point.doubles[0] }]));
  assert.deepEqual(Object.keys(stages).sort(), ['launch_decision', 'launch_prepare', 'launch_resolve']);
  assert.ok(stages.launch_resolve.ms >= 35, 'the resolve covers the time before the choice');
  assert.equal(stages.launch_decision.outcome, 'error', 'a refused choice is recorded as one');
  assert.ok(stages.launch_prepare.ms >= 25, 'the prepare covers the time after the choice');
});

test('composer launch preview maps summon, conversation, unavailable, and cross-space channel boundaries', async t => {
  const { PostgresRegistrationLaunchRepository, RegistrationAccessError } = await import('@xmatrix/db');
  const database = placedChannelDirectory();
  const base = { database, directory: database, commandId: 'preview-1', actorUserId: 'caller', spaceId: 'space', body: 'fix oauth' };

  assert.deepEqual(await executeSpaceLaunchPreview(base), {
    spaceId: 'space', decision: 'unavailable', code: 'registration_selection_unconfigured',
  });

  const evaluator = async () => ({ answers: {} });
  let mode = 'summon';
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, 'previewLaunch', async () => {
    if (mode === 'conversation') throw new RegistrationAccessError('start_intent_declined', 409);
    if (mode === 'offline') throw new RegistrationAccessError('registration_daemon_offline', 409);
    return { harness: 'claude', machineId: 'machine:m1', machineName: 'MacBook', model: 'claude-opus-4-6', effort: 'high', source: 'jev' };
  });

  assert.deepEqual(await executeSpaceLaunchPreview({ ...base, evaluator, askToStart: true }), {
    spaceId: 'space',
    decision: 'summon',
    selection: { harness: 'claude', machineId: 'machine:m1', machineName: 'MacBook', model: 'claude-opus-4-6', effort: 'high', source: 'jev' },
  });

  mode = 'conversation';
  assert.deepEqual(await executeSpaceLaunchPreview({ ...base, evaluator, askToStart: true }), {
    spaceId: 'space', decision: 'conversation',
  });

  mode = 'offline';
  assert.deepEqual(await executeSpaceLaunchPreview({ ...base, evaluator }), {
    spaceId: 'space', decision: 'unavailable', code: 'registration_daemon_offline',
  });

  // A channelId placed in another Space must fail closed with 404.
  const otherSpaceDir = { cacheMode: 'disabled', transaction: async (_context, callback) => callback({ query: async query => {
    if (query.name === 'space_placement_resolve_v1') return [{ space_id: 'space', shard_id: 'shard', placement_epoch: 1, state: 'active', target_shard_id: null, plan_class: 'single' }];
    if (query.name === 'channel_space_directory_resolve_v2') return [{ channel_id: 'other-ch', space_id: 'other-space', shard_id: 'shard', placement_epoch: 1, entity_version: 1 }];
    throw new Error(`unexpected ${query.name}`);
  } }) };
  await assert.rejects(executeSpaceLaunchPreview({ ...base, directory: otherSpaceDir, evaluator, channelId: 'other-ch' }),
    error => error.code === 'registration_not_found' && error.status === 404);
});

// XMATRIX-HUB-F6: long message ids (up to 200 bytes) prefixed with
// `registration-launch:` exceeded databaseRequestContext's 200-byte requestId limit.
test('message launch dispatch bounds long command ids within databaseRequestContext while keeping short ids exact', async () => {
  const seen = [];
  const run = messageId => dispatchRegistrationLaunchesAfterMessage({
    env: {}, channelId: 'channel', messageId, body: 'hello', actorUserId: 'caller',
  }, {
    launch: async input => {
      seen.push(input.commandId);
      databaseRequestContext({ requestId: input.commandId, operation: 'registration.launch.channel' });
      return { selectionCount: 0, prepared: [], rejected: [] };
    },
  });
  await run('msg-short-1');
  const longA = `turn-stalled:${'a'.repeat(185)}1`;
  const longB = `turn-stalled:${'a'.repeat(185)}2`;
  await run(longA);
  await run(longA);
  await run(longB);
  assert.equal(seen[0], 'registration-launch:msg-short-1');
  assert.match(seen[1], /^registration-launch:sha256:[0-9a-f]{64}$/u);
  assert.equal(seen[1], seen[2], 'idempotent for the same long messageId');
  assert.notEqual(seen[1], seen[3], 'distinct long messageIds with shared prefix do not collide');
});

test('edited message launch dispatch versions commandId per sourceRevision and forwards allowedSummonTexts', async () => {
  const seen = [];
  const launch = async input => {
    seen.push({ commandId: input.commandId, allowedSummonTexts: input.allowedSummonTexts });
    return { selectionCount: 1, prepared: [], rejected: [] };
  };
  await dispatchRegistrationLaunchesAfterMessage({
    env: {}, channelId: 'channel', messageId: 'msg-edit', body: '@cursor', actorUserId: 'caller', sourceRevision: 1,
  }, { launch, refreshQuota: async () => undefined });
  await dispatchRegistrationLaunchesAfterMessage({
    env: {}, channelId: 'channel', messageId: 'msg-edit', body: '@cursor\n\n@cursor', actorUserId: 'caller',
    sourceRevision: 2, allowedSummonTexts: ['@cursor'],
  }, { launch, refreshQuota: async () => undefined });
  assert.deepEqual(seen, [
    { commandId: 'registration-launch:msg-edit', allowedSummonTexts: undefined },
    { commandId: 'registration-launch:msg-edit:v2', allowedSummonTexts: ['@cursor'] },
  ]);
});
