import assert from "node:assert/strict";
import test from "node:test";

import {
  decideNewConversationLaunch,
  dispatchRegistrationLaunchesAfterMessage,
  executeChannelAutoSummon,
  executeRegistrationLaunchDispatch,
  executeSpaceLaunchPreview,
  formatAutoSummonDeclaration,
} from "../src/registration-launch-dispatch.ts";
import { orchestrateProductNewConversationStart } from "../src/product-agent-mention.ts";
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

const firstMessageInput = { commandId: 'new-conversation:m1', actorUserId: 'author', channelId: 'channel', messageId: 'm1' };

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

test('executeChannelAutoSummon skips half-finished drafts, stays silent on conversation, and claims full declarative syntax once', async t => {
  const { PostgresRegistrationLaunchRepository, PostgresFirstMessageLaunchChoiceRepository, RegistrationAccessError } = await import('@xmatrix/db');
  const database = placedChannelDirectory();
  let eligible = true;
  let previewMode = 'summon';
  let previewCalls = 0;
  const claims = [];
  t.mock.method(PostgresFirstMessageLaunchChoiceRepository.prototype, 'isChannelEligibleForAutoSummon', async () => eligible);
  t.mock.method(PostgresFirstMessageLaunchChoiceRepository.prototype, 'claimChannelAutoSummon', async (input) => {
    claims.push([input.harness, input.inputVersion]);
    return { claimed: true };
  });
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, 'previewLaunch', async () => {
    previewCalls += 1;
    if (previewMode instanceof Error) throw previewMode;
    if (previewMode === 'conversation') throw new RegistrationAccessError('start_intent_declined', 409);
    return {
      harness: 'claude',
      machineId: 'machine:m1',
      machineName: 'Workstation',
      model: 'claude-opus-4-6',
      effort: 'high',
      repo: 'LambdaLabsHQ/xmatrix',
      source: 'jev',
    };
  });

  const run = (body) => executeChannelAutoSummon({
    ...firstMessageInput,
    database,
    directory: database,
    evaluatorFor: () => async () => ({ answers: {} }),
    body,
  });

  // Image-only draft is rejected before touching DB or Jev.
  assert.deepEqual(await run('![image.png](attachment:abc)'), { claimed: false });
  assert.equal(previewCalls, 0);

  // Ordinary conversation stays silent and leaves no claim tombstone.
  previewMode = 'conversation';
  assert.deepEqual(await run('记录一下今天的会议纪要'), { claimed: false });
  assert.equal(claims.length, 0);

  // XMATRIX-HUB-HZ: an unavailable preview must reach the caller (including
  // the no-registration guide) without reporting a Hub fault or taking the claim.
  const diagnostics = [];
  const start = error => {
    previewMode = error;
    return orchestrateProductNewConversationStart({
      ...firstMessageInput, body: 'Fix the build', authorKind: 'user',
      port: {
        getChannel: async id => ({ id, metadata: { autoName: true } }),
        decideFirstMessageLaunch: ({ body }) => run(body),
        reportDiagnostic: diagnostic => diagnostics.push(diagnostic.error),
      },
    });
  };
  for (const [code, status] of [['registration_daemon_offline', 409], ['registration_not_found', 404],
    ['registration_quota_exhausted', 409]]) {
    assert.deepEqual(await start(new RegistrationAccessError(code, status)), { refused: code });
  }
  assert.deepEqual(diagnostics, []);
  await start(new RegistrationAccessError('registration_selection_invalid', 409));
  await start(new RegistrationAccessError('registration_daemon_offline', 503));
  await start(Object.assign(new Error('unexpected'), { code: 'registration_daemon_offline' }));
  assert.deepEqual(diagnostics, ['registration_selection_invalid', 'registration_daemon_offline', 'registration_daemon_offline']);
  assert.equal(claims.length, 0);

  // Settled task prose claims once and emits full canonical declaration syntax.
  previewMode = 'summon';
  assert.deepEqual(await run('![image.png](attachment:abc) 帮我重构这个启动器并统一成声明式召唤语法'), {
    claimed: true,
    harness: 'claude',
    declaration: '@claude repo:LambdaLabsHQ/xmatrix machine:Workstation model:claude-opus-4-6 effort:high',
  });
  assert.deepEqual(claims, [['claude', 1]]);
  const edited = await orchestrateProductNewConversationStart({
    ...firstMessageInput, body: 'Fix the build', inputVersion: 3, authorKind: 'user',
    port: {
      getChannel: async id => ({ id, metadata: { autoName: true } }),
      decideFirstMessageLaunch: decision => decideNewConversationLaunch({}, {
        ...firstMessageInput, ...decision,
      }, { evaluator: () => () => async () => ({}), placement: () => ({ database, directory: database }) }),
    },
  });
  assert.equal(edited.harness, 'claude');
  assert.deepEqual(claims.at(-1), ['claude', 3], 'the routing preview must retain the edit it actually evaluated');

  // Once an Agent is already present in the Channel, auto-summon skips Jev entirely.
  eligible = false;
  const beforeCalls = previewCalls;
  assert.deepEqual(await run('继续帮我检查另外一个接口'), { claimed: false });
  assert.equal(previewCalls, beforeCalls);
  assert.equal(
    formatAutoSummonDeclaration({
      harness: 'codex',
      machineId: 'm2',
      machineName: 'My Laptop',
      model: 'gpt-5.4',
      source: 'jev',
    }),
    '@codex machine:"My Laptop" model:gpt-5.4',
  );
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

test('decideNewConversationLaunch records decision evidence under the real source messageId', async () => {
  const recorded = [];
  const result = await decideNewConversationLaunch({}, {
    commandId: 'new-conversation:m1',
    actorUserId: 'author',
    channelId: 'channel',
    messageId: 'm1',
    body: 'fix the routing bias',
    window: false,
  }, {
    evaluator: (_env, context) => {
      recorded.push(context);
      return () => async () => ({ answers: {} });
    },
    placement: () => ({ database: placedChannelDirectory(), directory: placedChannelDirectory() }),
    execute: async () => ({ claimed: true, harness: 'antigravity', declaration: '@antigravity' }),
  });
  assert.deepEqual(result, { claimed: true, harness: 'antigravity', declaration: '@antigravity' });
  assert.deepEqual(recorded, [{
    feature: 'start_intent',
    actorUserId: 'author',
    channelId: 'channel',
    sourceMessageId: 'm1',
    invocationId: 'new-conversation:m1',
  }]);
});

test('dispatchRegistrationLaunchesAfterMessage records reuse only after delivery/wake succeeds and falls back to a fresh launch when wake fails', async () => {
  const launchCalls = [];
  const dispatchedLaunchIds = [];
  const recordedReuse = [];
  const res = await dispatchRegistrationLaunchesAfterMessage({
    env: {},
    channelId: 'ch-1',
    messageId: 'm-reuse-fallback',
    body: '@auto? check status',
    actorUserId: 'u-1',
  }, {
    launch: async (input) => {
      launchCalls.push({
        onlySelectionIndex: input.onlySelectionIndex,
        excluded: input.excludeReuseInstanceIds ? [...input.excludeReuseInstanceIds] : undefined,
      });
      if (!input.excludeReuseInstanceIds) {
        return {
          selectionCount: 1,
          prepared: [],
          reused: [{
            selectionIndex: 0,
            sourceMention: '@auto?',
            mode: 'resting',
            instanceId: 'ch-1:1',
            runId: 'ch-1:1#1',
            ownerUserId: 'u-1',
            harness: 'antigravity',
            agentName: 'antigravity',
            channelInstanceId: 1,
          }],
          rejected: [],
        };
      }
      return {
        selectionCount: 1,
        prepared: [{ launchId: 'launch-fresh-1' }],
        reused: [],
        rejected: [],
      };
    },
    wakeRestingReuse: async () => ({ woken: [], refused: [{ instanceId: 'ch-1:1', code: 'machine_offline', permanent: false }] }),
    dispatchPrepared: async ({ launchIds }) => { dispatchedLaunchIds.push(...launchIds); },
    recordReuseResult: async (_env, input) => { recordedReuse.push(input); },
    refreshQuota: async () => undefined,
  });

  assert.deepEqual(launchCalls, [
    { onlySelectionIndex: undefined, excluded: undefined },
    { onlySelectionIndex: 0, excluded: ['ch-1:1'] },
  ]);
  assert.deepEqual(dispatchedLaunchIds, ['launch-fresh-1']);
  assert.equal(recordedReuse.length, 0, 'failed reuse must not record a false reusedInstances receipt');
  assert.deepEqual(res.prepared, [{ launchId: 'launch-fresh-1' }]);
});

test('dispatchRegistrationLaunchesAfterMessage records confirmed live reuse without spawning a fresh launch', async () => {
  const recordedReuse = [];
  const delivered = [];
  await dispatchRegistrationLaunchesAfterMessage({
    env: {},
    channelId: 'ch-1',
    messageId: 'm-reuse-live',
    body: '@antigravity? check status',
    actorUserId: 'u-1',
  }, {
    launch: async () => ({
      selectionCount: 1,
      prepared: [],
      reused: [{
        selectionIndex: 0,
        sourceMention: '@antigravity?',
        mode: 'live',
        instanceId: 'ch-1:3',
        runId: 'ch-1:3#1',
        ownerUserId: 'u-1',
        harness: 'antigravity',
        agentName: 'antigravity',
        channelInstanceId: 3,
      }],
      rejected: [],
    }),
    readReuseEnvelope: async () => ({
      sequence: 10,
      from: { kind: 'user', userId: 'u-1', label: 'Daniel' },
      sentAt: '2026-12-12T21:00:00.000Z',
    }),
    deliverLiveReuse: async (_env, input) => {
      delivered.push(input.instanceId);
      return { delivered: true };
    },
    recordReuseResult: async (_env, input) => { recordedReuse.push(input.entry); },
    refreshQuota: async () => undefined,
  });

  assert.deepEqual(delivered, ['ch-1:3']);
  assert.equal(recordedReuse.length, 1);
  assert.equal(recordedReuse[0].reusedInstances[0].instanceId, 'ch-1:3');
  assert.equal(recordedReuse[0].reusedInstances[0].mode, 'live');
});
