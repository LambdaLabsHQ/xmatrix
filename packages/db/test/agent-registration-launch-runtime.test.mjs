import assert from 'node:assert/strict';
import test from 'node:test';

import { registrationLaunchSpawnFields } from '../dist/agent-registration-launch.js';

test('a harness key is never exec\'d: the preset runtime or the declared launch is', () => {
  assert.equal(registrationLaunchSpawnFields(undefined, 'claude_code').runtime, 'claude');
  assert.equal(registrationLaunchSpawnFields({ runtime: '/opt/bin/claude', runtimeArgs: [] }, 'claude_code').runtime, '/opt/bin/claude');
  assert.throws(() => registrationLaunchSpawnFields(undefined, 'no-such-harness'), { code: 'registration_runtime_unknown' });
  assert.throws(() => registrationLaunchSpawnFields(undefined, 'zcode'), { code: 'registration_harness_refused' });
  assert.throws(() => registrationLaunchSpawnFields({ runtime: '/usr/local/bin/zcode', runtimeArgs: [] }, 'custom'), { code: 'registration_harness_refused' });
  assert.throws(() => registrationLaunchSpawnFields({ runtime: '/usr/local/bin/custom', runtimeArgs: [], backend: 'zcode-app' }, 'custom'), { code: 'registration_harness_refused' });
});

test('a declared launch naming a harness key execs its preset launcher', async () => {
  // A declared runtime such as `claude_code` names the harness, not an executable.
  for (const [declared, executable] of [['claude_code', 'claude'], ['claude', 'claude'], ['cursor', 'cursor-agent'], ['pi', 'pi-acp']]) {
    assert.equal(registrationLaunchSpawnFields({ runtime: declared, runtimeArgs: [] }, 'claude').runtime, executable, declared);
  }
});

test('a declared runtime that is no preset launcher still carries the harness preset to the daemon', async () => {
  const { agentHarnessSpec } = await import('@xmatrix/protocol');
  const fields = registrationLaunchSpawnFields({ runtime: '/Users/owner/.local/share/codex-wrapper', runtimeArgs: [] }, 'codex');
  assert.equal(fields.agentPresetId, 'codex');
  // The Hub derives the spawn's harness spec from these fields; the daemon
  // refuses a registered launch whose spec is missing or names another harness.
  assert.equal(agentHarnessSpec(fields.agentPresetId, fields.runtime)?.id, 'codex');
  assert.equal(agentHarnessSpec(undefined, fields.runtime), undefined);
});

test('a registration is offered only where preparation can route its launch', async () => {
  const { routableRegistrationLaunch } = await import('../dist/agent-registration-launch.js');
  const daemon = (host, ...capabilities) => ({ hostname: host, capabilities_json: ['registration_launch_v3', ...capabilities] });
  const repo = { workspaceReferences: ['repo:o/r'], registeredWorkspaceIds: new Set(), managedWorkspace: false };
  // No routable daemon (offline or pre-v3): never a candidate.
  assert.equal(routableRegistrationLaunch([], { ...repo, runtimeDefaultOnly: false }), undefined);
  // The runtime default needs a daemon that accepts an omitted model.
  assert.equal(routableRegistrationLaunch([daemon('h')], { ...repo, runtimeDefaultOnly: true }), undefined);
  assert.deepEqual(routableRegistrationLaunch([daemon('h', 'registration_optional_model_v1')],
    { ...repo, runtimeDefaultOnly: true })?.workspaceReferences, ['repo:o/r']);
  // Exactly one daemon serves the Machine; registered directories follow its identity.
  const both = { workspaceReferences: ['repo:o/r', 'ws-a', 'ws-b'], managedWorkspace: false, runtimeDefaultOnly: false,
    registeredWorkspaceIds: new Set(['ws-a', 'ws-b']) };
  assert.equal(routableRegistrationLaunch([daemon('h1'), daemon('h2')], both), undefined);
  assert.deepEqual(routableRegistrationLaunch([daemon('h1')], both)?.workspaceReferences, ['repo:o/r', 'ws-a', 'ws-b']);
  // A launch with no workspace runs in a managed directory only on a daemon that declares it.
  const managed = { workspaceReferences: [], registeredWorkspaceIds: new Set(), managedWorkspace: true, runtimeDefaultOnly: false };
  assert.equal(routableRegistrationLaunch([daemon('h')], managed), undefined);
  assert.ok(routableRegistrationLaunch([daemon('h', 'registration_managed_v1')], managed));
});

test('a route refusal names an offline daemon, but keeps the original cause otherwise', async () => {
  const { registrationRouteRefusal } = await import('../dist/agent-registration-errors.js');
  const fallback = 'registration_workspace_or_daemon_unavailable';
  const route = { ownerUserId: 'owner', machineId: 'machine', hostId: 'host' };
  const tx = (workspace, daemons) => ({ query: async ({ name, values }) => {
    if (name === 'registration_route_refusal_workspace_v2') return workspace ? [workspace] : [];
    assert.deepEqual(values, ['owner', 'machine']);
    return [daemons];
  } });
  const refusal = async (workspace, daemons, input = route) =>
    (await registrationRouteRefusal(tx(workspace, daemons), fallback, input)).code;
  assert.equal(await refusal(undefined, { online: '0', known: '1' }), 'registration_daemon_offline');
  assert.equal(await refusal(undefined, { online: '1', known: '1' }), fallback, 'online but lacking a capability');
  assert.equal(await refusal(undefined, { online: '0', known: '0' }), fallback, 'no daemon was ever registered');
  const workspaceRoute = { ownerUserId: 'owner', machineId: 'machine', workspaceId: 'workspace' };
  assert.equal(await refusal({ hostname: 'host' }, { online: '0', known: '1' }, workspaceRoute), 'registration_daemon_offline');
  assert.equal(await refusal(undefined, { online: '0', known: '1' }, workspaceRoute), fallback, 'the Workspace is not registered');
});

test('a launch adds exactly the access grant of its confirmed mode', () => {
  const fields = (harness, launch) => registrationLaunchSpawnFields(launch, harness);
  // No confirmed mode is the full access every launch had: the grant, and its
  // args in the argv a daemon that predates the grant starts.
  const claude = fields('claude');
  assert.deepEqual(claude.access, { mode: 'full', args: ['--dangerously-skip-permissions'], env: {}, session: {}, approvesRequests: true });
  assert.deepEqual(claude.runtimeArgs, ['--dangerously-skip-permissions']);
  // A launch that declared its own arguments before its owner was asked
  // starts with exactly those: without the flag it never had full access, and
  // its grant says so rather than adding one.
  const bare = fields('claude', { runtime: 'claude', runtimeArgs: ['--model', 'opus'] });
  assert.deepEqual(bare.runtimeArgs, ['--model', 'opus']);
  assert.deepEqual(bare.access.args, []);
  assert.deepEqual(fields('claude', { runtime: 'claude', runtimeArgs: ['--model', 'opus'], access: 'full' }).runtimeArgs,
    ['--model', 'opus', '--dangerously-skip-permissions']);
  assert.deepEqual(fields('antigravity', { runtime: 'agy', runtimeArgs: ['acp', '--verbose'], backend: 'acp' }).access.args, []);
  // One saved with the flag keeps it where it was, and loses it once its
  // owner chooses `ask`.
  const saved = { runtime: 'claude', runtimeArgs: ['--dangerously-skip-permissions', '--model', 'opus'] };
  assert.deepEqual(fields('claude', saved).runtimeArgs, ['--dangerously-skip-permissions', '--model', 'opus']);
  const asked = fields('claude', { ...saved, access: 'ask' });
  assert.deepEqual(asked.runtimeArgs, ['--model', 'opus']);
  assert.deepEqual(asked.access, { mode: 'ask', args: [], env: {}, session: {}, approvesRequests: false });
  // The generic ACP backend takes them in its ACP argv, and the bridge's
  // answer to permission requests is part of the grant.
  const antigravity = fields('antigravity');
  assert.deepEqual(antigravity.agentAcpArgs, ['acp', '--dangerously-skip-permissions']);
  assert.equal(antigravity.runtimeArgs, undefined);
  assert.equal(antigravity.access.approvesRequests, true);
  assert.equal(fields('antigravity', { runtime: 'agy', runtimeArgs: [], backend: 'acp', access: 'ask' }).access.approvesRequests, false);
  assert.deepEqual(fields('antigravity', { runtime: 'agy', runtimeArgs: [], backend: 'acp', access: 'ask' }).agentAcpArgs, ['acp']);
  // A harness xMatrix adds no parameter to still has its requests answered.
  assert.deepEqual(fields('opencode').access, { mode: 'full', args: [], env: {}, session: {}, approvesRequests: true });
  // An older daemon adds Grok's flag itself; a second one must not reach it.
  const grok = fields('grok');
  assert.deepEqual(grok.access.args, ['--always-approve']);
  assert.equal(grok.runtimeArgs, undefined);
  assert.deepEqual(fields('codex').access, {
    mode: 'full', args: [], env: {}, session: { sandbox: 'danger-full-access', approvalPolicy: 'never' }, approvesRequests: true,
  });
  assert.deepEqual(fields('codex', { runtime: 'codex', runtimeArgs: [], backend: 'codex-app', access: 'ask' }).access, {
    mode: 'ask', args: [], env: {}, session: {}, approvesRequests: false,
  });
  assert.deepEqual(fields('deepseek').access.env, { DSH_PERMISSION_MODE: 'danger-full-access' });
});

test('prepare reads normalized launchConditions.machine name before opening registration.launch.stage', async () => {
  const { PostgresRegistrationLaunchRepository } = await import('../dist/agent-registration-launch.js');
  for (const [label, machineId, condition, expectPrefetch] of [
    ['display name', 'machine-1', 'build-box', true],
    ['bare UUID matching key.machineId', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', true],
    ['uppercase UUID matching key.machineId', 'machine:11111111-1111-4111-8111-11111111AAAA', 'machine:11111111-1111-4111-8111-11111111AAAA', true],
    ['canonical machine:<lowercase-uuid>', 'machine:11111111-1111-4111-8111-111111111111', 'machine:11111111-1111-4111-8111-111111111111', false],
  ]) {
    const events = [];
    let openSpaceTransactions = 0;
    const stopped = new Error('stage reached');
    const database = {
      cacheMode: 'disabled',
      transaction: async (context, work) => {
        events.push(`space:${context.operation}`);
        openSpaceTransactions += 1;
        try {
          return await work({
            query: async (query) => {
              if (query.name === 'registration_launch_command_lock_v1') throw stopped;
              return [];
            },
          });
        } finally {
          openSpaceTransactions -= 1;
        }
      },
    };
    const directory = {
      cacheMode: 'disabled',
      transaction: async (context, work) => {
        assert.equal(openSpaceTransactions, 0, `${label}: ${context.operation} must never open inside an active Space transaction`);
        events.push(`directory:${context.operation}`);
        return work({ query: async () => [{ name: 'build-box' }] });
      },
    };
    const launches = new PostgresRegistrationLaunchRepository(database, directory, { spaceId: 'space-1', shardId: 'shard-0', placementEpoch: 1 });
    const run = launches.prepare({
      commandId: 'handoff-cmd-1',
      actorUserId: 'user-1',
      channelId: 'channel-1',
      selectionIndex: 0,
      body: 'Continue the task without mentioning any machine tag.',
      launchConditions: { machine: condition },
      key: { spaceId: 'space-1', ownerUserId: 'user-1', machineId, harness: 'claude' },
      requirements: { harness: 'claude', model: 'claude-sonnet-5', unattended: false, requiredCapabilities: [] },
    });
    if (label === 'display name' || label === 'canonical machine:<lowercase-uuid>') {
      await assert.rejects(() => run, error => error === stopped);
    } else {
      // Bare/uppercase UUID normalizes to machine:<lowercase-uuid> and mismatches key.machineId,
      // which must still prefetch outside the transaction before validateConditions rejects it.
      await assert.rejects(() => run, error => error.code === 'invalid_registration_launch');
    }
    assert.deepEqual(events, expectPrefetch
      ? ['directory:registration.launch.machine-name', 'space:registration.launch.stage']
      : ['space:registration.launch.stage'], label);
  }
});

test('prepare reuses sessions across launchSettings and workspace, and checks pwd inside commit', async () => {
  const { PostgresRegistrationLaunchRepository } = await import('../dist/agent-registration-launch.js');
  const { recordingDatabase } = await import('./recording-database.fixture.mjs');
  const { registeredRunRows } = await import('./registered-run.fixture.mjs');
  const { digestCanonicalCloneCborV1 } = await import('@xmatrix/protocol');
  const body = '@claude pwd:/wrong/dir';
  const bodyHash = await digestCanonicalCloneCborV1(body);
  const key = { spaceId: 'space-1', ownerUserId: 'user-1', machineId: 'machine-1', harness: 'claude' };
  const stagedRow = {
    run_id: 'channel-1:i1:r1',
    instance_id: 'channel-1:i1',
    launch_id: 'launch-1',
    execution_key: 'exec-1',
    control_id: 'ctrl-1',
    authorization_digest: 'a'.repeat(64),
    request_digest: 'req',
    state: 'preparing',
    display_name: 'Claude',
  };
  const database = recordingDatabase((query) => {
    if (query.name === 'registration_admission_access_v1' || query.name === 'registration_admission_access_check_v1') {
      const resources = { workspaces: ['ws-1'], models: ['claude-sonnet-5'], capabilities: [] };
      return [{
        space_id: key.spaceId, owner_user_id: key.ownerUserId, machine_id: key.machineId, harness: key.harness,
        grant_state: 'active', grant_revision: 1, grant_execution_revision: 1, grant_limits: resources,
        policy_state: 'enabled', policy_revision: 1, policy_execution_revision: 1, policy_limits: resources,
      }];
    }
    const admission = registeredRunRows(query, {
      runId: stagedRow.run_id, spaceId: key.spaceId, channelId: 'channel-1',
      ownerUserId: key.ownerUserId, actorUserId: key.ownerUserId, machineId: key.machineId, harness: key.harness,
    });
    if (admission) return admission;
    if (query.name === 'message_invocation_selections_source_v1') {
      return [{
        author_kind: 'user', author_id: 'user-1', timeline_sequence: 1,
        body_hash: bodyHash, input_version: 1, agent_invocation_targets_json: { launch: true },
      }];
    }
    if (query.name === 'registration_launch_configuration_v1') {
      return [{ display_name: 'Claude', configuration_json: { workspaceReferences: ['ws-1'] } }];
    }
    if (query.name === 'natural_key_counter_bump_instance_v1') return [{ last_value: 1 }];
    if (query.name === 'registration_launch_stage_v2') return [{ ...stagedRow, request_digest: query.values[2] }];
    if (query.name === 'registration_launch_abort_v1') return [{ run_id: stagedRow.run_id }];
    return [];
  });
  const directory = recordingDatabase((query) => {
    if (query.name === 'registration_allocation_clock_v1') return [{ authority_now: new Date().toISOString() }];
    if (query.name === 'registration_allocation_environment_v1' || query.name === 'registration_launch_settings_v1') {
      return [{
        version: 7,
        declaration_json: {
          schemaVersion: 1, enabled: true, description: '', availability: 'unattended',
          models: ['claude-sonnet-5'], capabilities: [],
          launch: { runtime: 'claude', runtimeArgs: [], access: 'full' },
        },
      }];
    }
    if (query.name === 'registration_allocation_reserve_v1') {
      return [{
        allocation_id: 'alloc-1', run_id: stagedRow.run_id, generation: 1, state: 'reserved',
        runtime_model: 'claude-sonnet-5', environment_version: 7,
      }];
    }
    if (query.name === 'registration_launch_workspace_v9') {
      return [{
        canonical_cwd: '/actual/workspace', metadata_json: { displayName: 'Repo' },
        hostname: 'workstation', reconnect_wait_until: null,
      }];
    }
    if (query.name === 'registration_allocation_abort_fence_v1') return [{ run_id: stagedRow.run_id }];
    return [];
  });
  const launches = new PostgresRegistrationLaunchRepository(
    database, directory, { spaceId: 'space-1', shardId: 'shard-0', placementEpoch: 1 },
  );
  await assert.rejects(
    () => launches.prepare({
      commandId: 'cmd-pwd-check',
      actorUserId: 'user-1',
      channelId: 'channel-1',
      sourceMessageId: 'msg-1',
      selectionIndex: 0,
      body,
      key,
      workspaceReference: 'ws-1',
      requirements: { harness: 'claude', model: 'claude-sonnet-5', unattended: false, requiredCapabilities: [] },
    }),
    error => error.code === 'registration_workspace_constraint_mismatch' && error.status === 403,
  );
  assert.equal(database.sessionOpens, 1);
  assert.equal(database.sessionCloses, 1);
  assert.equal(directory.sessionOpens, 1);
  assert.equal(directory.sessionCloses, 1);
  const spaceOps = database.calls.filter(c => c.context).map(c => c.context.operation);
  const dirOps = directory.calls.filter(c => c.context).map(c => c.context.operation);
  assert.deepEqual(spaceOps, ['registration.launch.stage', 'registration.launch.commit', 'registration.launch.abort']);
  assert.deepEqual(dirOps, [
    'registration.execution.reserve',
    'registration.launch.settings',
    'registration.launch.workspace',
    'registration.execution.abort-preparation',
  ]);
  assert.equal(database.calls.some(c => c.name === 'registration_launch_commit_lock_v1'), false);
  assert.equal(directory.calls.some(c => c.name === 'registration_launch_settings_v1'), true);
});

test('dispatchFromMessage skips recoverFromMessage unless registration_launch_prior_intents_v1 finds prior rows', async () => {
  const { PostgresRegistrationLaunchRepository } = await import('../dist/agent-registration-launch.js');
  const { recordingDatabase } = await import('./recording-database.fixture.mjs');
  const { digestCanonicalCloneCborV1 } = await import('@xmatrix/protocol');
  const body = '@claude hello';
  const bodyHash = await digestCanonicalCloneCborV1(body);
  let hasPrior = false;
  const database = recordingDatabase((query) => {
    if (query.name?.startsWith('channel_capability_runtime_')) {
      return [{ channel_id: 'channel-1', space_id: 'space-1', mode: 'open', metadata_json: {}, version: 1, archived_at: null }];
    }
    if (query.name === 'message_invocation_selections_source_check_v1') {
      return [{
        author_kind: 'user', author_id: 'user-1', timeline_sequence: 1,
        body_hash: bodyHash, input_version: 1, agent_invocation_targets_json: { launch: false },
      }];
    }
    if (query.name === 'registration_launch_prior_intents_v1') {
      return hasPrior ? [{ '?column?': 1 }] : [];
    }
    return [];
  });
  const directory = recordingDatabase(() => []);
  const launches = new PostgresRegistrationLaunchRepository(
    database, directory, { spaceId: 'space-1', shardId: 'shard-0', placementEpoch: 1 },
  );
  const first = await launches.dispatchFromMessage({
    commandId: 'dispatch-fresh', actorUserId: 'user-1', channelId: 'channel-1', sourceMessageId: 'msg-1', body,
  });
  assert.deepEqual(first.rejected, [{ selectionIndex: 0, code: 'launch_not_requested', sourceMention: '@claude' }]);
  assert.deepEqual([...new Set(database.calls.filter(c => c.context).map(c => c.context.operation))], ['registration.launch.read-source']);
  assert.equal(database.calls.filter(c => c.context).every(c => c.context.statement === 'single_read'), true);
  assert.equal(database.calls.some(c => c.name === 'registration_launch_prior_intents_v1'), true);

  hasPrior = true;
  database.calls.length = 0;
  await launches.dispatchFromMessage({
    commandId: 'dispatch-retry', actorUserId: 'user-1', channelId: 'channel-1', sourceMessageId: 'msg-1', body,
  });
  assert.deepEqual([...new Set(database.calls.filter(c => c.context).map(c => c.context.operation))], [
    'registration.launch.read-source',
    'registration.launch.recover',
  ]);
  assert.equal(database.calls.filter(c => c.context).every(c => c.context.statement === 'single_read'), true);
});

test('prepare requires the Codex ask capability for Codex ask launches and generic ask capability for Claude', async () => {
  const { PostgresRegistrationLaunchRepository } = await import('../dist/agent-registration-launch.js');
  const { recordingDatabase } = await import('./recording-database.fixture.mjs');
  const { registeredRunRows } = await import('./registered-run.fixture.mjs');
  const { digestCanonicalCloneCborV1 } = await import('@xmatrix/protocol');
  const cases = [
    { harness: 'codex', runtime: 'codex', backend: 'codex-app', access: 'ask', expectedCapability: 'registration_access_ask_codex_v1' },
    { harness: 'claude', runtime: 'claude', backend: 'claude-print', access: 'ask', expectedCapability: 'registration_access_ask_v1' },
    { harness: 'codex', runtime: 'codex', backend: 'codex-app', access: 'full', expectedCapability: null },
  ];
  for (const tc of cases) {
    const body = `@${tc.harness} run`;
    const bodyHash = await digestCanonicalCloneCborV1(body);
    let capturedAskCapability = 'UNSET';
    const key = { spaceId: 'space-1', ownerUserId: 'user-1', machineId: 'machine-1', harness: tc.harness };
    const stagedRow = {
      run_id: 'channel-1:i1:r1',
      instance_id: 'channel-1:i1',
      launch_id: 'launch-1',
      execution_key: 'exec-1',
      control_id: 'ctrl-1',
      authorization_digest: 'a'.repeat(64),
      request_digest: 'req',
      state: 'preparing',
      display_name: tc.harness,
    };
    const database = recordingDatabase((query) => {
      if (query.name === 'registration_admission_access_v1' || query.name === 'registration_admission_access_check_v1') {
        const resources = { workspaces: ['ws-1'], models: [], capabilities: [] };
        return [{
          space_id: key.spaceId, owner_user_id: key.ownerUserId, machine_id: key.machineId, harness: key.harness,
          grant_state: 'active', grant_revision: 1, grant_execution_revision: 1, grant_limits: resources,
          policy_state: 'enabled', policy_revision: 1, policy_execution_revision: 1, policy_limits: resources,
        }];
      }
      const admission = registeredRunRows(query, {
        runId: stagedRow.run_id, spaceId: key.spaceId, channelId: 'channel-1',
        ownerUserId: key.ownerUserId, actorUserId: key.ownerUserId, machineId: key.machineId, harness: key.harness,
      });
      if (admission) return admission;
      if (query.name === 'message_invocation_selections_source_v1') {
        return [{
          author_kind: 'user', author_id: 'user-1', timeline_sequence: 1,
          body_hash: bodyHash, input_version: 1, agent_invocation_targets_json: { launch: true },
        }];
      }
      if (query.name === 'registration_launch_configuration_v1') {
        return [{ display_name: tc.harness, configuration_json: { workspaceReferences: ['ws-1'] } }];
      }
      if (query.name === 'natural_key_counter_bump_instance_v1') return [{ last_value: 1 }];
      if (query.name === 'registration_launch_stage_v2') return [{ ...stagedRow, request_digest: query.values[2] }];
      if (query.name === 'registration_launch_abort_v1') return [{ run_id: stagedRow.run_id }];
      return [];
    });
    const directory = recordingDatabase((query) => {
      if (query.name === 'registration_allocation_clock_v1') return [{ authority_now: new Date().toISOString() }];
      if (query.name === 'registration_allocation_environment_v1' || query.name === 'registration_launch_settings_v1') {
        return [{
          version: 1,
          declaration_json: {
            schemaVersion: 1, enabled: true, description: '', availability: 'unattended',
            models: [], capabilities: [],
            launch: { runtime: tc.runtime, runtimeArgs: [], backend: tc.backend, access: tc.access },
          },
        }];
      }
      if (query.name === 'registration_allocation_reserve_v1') {
        return [{
          allocation_id: 'alloc-1', run_id: stagedRow.run_id, generation: 1, state: 'reserved',
          runtime_model: null, environment_version: 1,
        }];
      }
      if (query.name === 'registration_launch_workspace_v9') {
        capturedAskCapability = query.values[8];
        return [];
      }
      if (query.name === 'registration_route_refusal_workspace_v2') return [{ hostname: 'workstation' }];
      if (query.name === 'registration_route_refusal_daemon_v1') return [{ online: '1', known: '1' }];
      if (query.name === 'registration_allocation_abort_fence_v1') return [{ run_id: stagedRow.run_id }];
      return [];
    });
    const launches = new PostgresRegistrationLaunchRepository(
      database, directory, { spaceId: 'space-1', shardId: 'shard-0', placementEpoch: 1 },
    );
    await assert.rejects(
      () => launches.prepare({
        commandId: `cmd-${tc.harness}-${tc.access}`,
        actorUserId: 'user-1',
        channelId: 'channel-1',
        sourceMessageId: 'msg-1',
        selectionIndex: 0,
        body,
        key,
        workspaceReference: 'ws-1',
        useRuntimeDefaultModel: true,
        requirements: { harness: tc.harness, unattended: false, requiredCapabilities: [] },
      }),
      error => error.code === 'registration_workspace_or_daemon_unavailable',
    );
    assert.equal(capturedAskCapability, tc.expectedCapability, `${tc.harness}/${tc.access}`);
  }
});
