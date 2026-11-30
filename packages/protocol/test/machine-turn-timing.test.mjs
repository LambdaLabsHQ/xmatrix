import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMachineTurnTiming } from '../dist/index.js';

test('a turn timing keeps its durations and counts, and any field out of range drops the report', () => {
  const timing = { startedAtMillis: 1_796_000_000_000, turnMs: 42_000, firstOutputMs: 1_800, toolMs: 9_000, apiMs: 30_000,
    modelRequests: 7, outputTokens: 3_100, model: 'model-a', effort: 'high' };
  assert.deepEqual(parseMachineTurnTiming({ ...timing, text: 'never kept', machineId: 'claimed' }), timing);
  assert.deepEqual(parseMachineTurnTiming({ startedAtMillis: 1, turnMs: 0 }), { startedAtMillis: 1, turnMs: 0 });
  for (const change of [{ turnMs: -1 }, { turnMs: 86_400_001 }, { turnMs: 1.5 }, { firstOutputMs: 42_001 }, { toolMs: 42_001 },
    { modelRequests: 0 }, { outputTokens: -1 }, { model: '' }, { model: ' padded' }, { model: 'a\nb' }, { effort: 'x'.repeat(41) },
    { startedAtMillis: 0 }, { startedAtMillis: '1796000000000' }]) {
    assert.equal(parseMachineTurnTiming({ ...timing, ...change }), undefined, JSON.stringify(change));
  }
  for (const value of [null, [], 'timing', 7]) assert.equal(parseMachineTurnTiming(value), undefined);
});
