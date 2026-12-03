import assert from "node:assert/strict";
import test from "node:test";
import {
  createAgentAttentionStream,
  filterRecords,
  isActiveWorkingPresenceVerb,
  pipeValue,
  upsertByKey,
  workingPresenceActorKey,
} from "../dist/index.js";

const ACTOR = { kind: "agent", id: "inst-1", name: "claude:1" };
const CH_A = { kind: "channel", id: "ch-a" };
const CH_B = { kind: "channel", id: "ch-b" };
const PAGE_P = { kind: "page", id: "page-p" };

function collectStreamEvents(inputs) {
  const out = [];
  const stream = createAgentAttentionStream((event) => out.push(event));
  for (const input of inputs) stream.push(input);
  return { events: out, current: stream.current() };
}

function applyContainerEvent(views, event) {
  const containerKey = `${event.container.kind}:${event.container.id}`;
  const current = views.get(containerKey) ?? [];
  const keep = isActiveWorkingPresenceVerb(event.record.verb) || Boolean(event.record.blockId);
  const next = upsertByKey(current, (r) => workingPresenceActorKey(r.actor), event.record, keep);
  if (next.length === 0) views.delete(containerKey);
  else views.set(containerKey, next);
}

function countActorAppearances(views, actorId) {
  let count = 0;
  for (const records of views.values()) {
    for (const r of records) {
      if (r.actor.id === actorId) count += 1;
    }
  }
  return count;
}

test("Law 1 (At-Most-One Container & Block — exhaustive BFS over all transitions): every emitted event maintains <= 1 cursor globally", () => {
  const containers = [CH_A, CH_B, PAGE_P];
  const blocks = [undefined, "b-1", "b-2"];
  const verbs = ["reading", "writing", "tool", "waiting", "idle"];

  const inputs = [
    ...containers.flatMap((container) =>
      blocks.flatMap((blockId) =>
        verbs.map((verb) => ({
          kind: "focus",
          actor: ACTOR,
          container,
          ...(blockId ? { blockId } : {}),
          verb,
          softRead: verb === "reading",
        })),
      ),
    ),
    { kind: "rest" },
    { kind: "rest", container: CH_A },
    { kind: "leave" },
    { kind: "leave", container: CH_A },
  ];

  const coreInputs = [
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "reading", softRead: true },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "writing" },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-2", verb: "tool" },
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "thinking" },
    { kind: "focus", actor: ACTOR, container: CH_B, blockId: "b-3", verb: "editing" },
    { kind: "focus", actor: ACTOR, container: PAGE_P, blockId: "sec-1", verb: "reading", softRead: true },
    { kind: "rest" },
    { kind: "leave" },
  ];

  let sequencesChecked = 0;
  for (const a of coreInputs) {
    for (const b of coreInputs) {
      for (const c of coreInputs) {
        sequencesChecked += 1;
        const views = new Map();
        const stream = createAgentAttentionStream((event) => {
          applyContainerEvent(views, event);
          assert.ok(
            countActorAppearances(views, ACTOR.id) <= 1,
            `dual cursor detected after event ${JSON.stringify(event)}`,
          );
        });
        stream.push({ ...a, at: 100 });
        stream.push({ ...b, at: 200 });
        stream.push({ ...c, at: 300 });
      }
    }
  }
  assert.equal(sequencesChecked, coreInputs.length ** 3);

  const views = new Map();
  let at = 1_000;
  const stream = createAgentAttentionStream((event) => {
    applyContainerEvent(views, event);
    assert.ok(countActorAppearances(views, ACTOR.id) <= 1);
  });
  for (const item of inputs) {
    at += 10;
    stream.push({ ...item, at });
  }
});

test("Law 2 (Atomic Cross-Container Eviction): moving Channel A -> Channel B or Page P always emits evict(A) strictly before focus(B)", () => {
  const { events } = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "writing", at: 1_000 },
    { kind: "focus", actor: ACTOR, container: PAGE_P, blockId: "sec-1", verb: "editing", at: 2_000 },
    { kind: "focus", actor: ACTOR, container: CH_B, blockId: "b-2", verb: "reading", at: 3_000 },
  ]);

  assert.equal(events.length, 5);
  assert.deepEqual(events[0].container, CH_A);
  assert.equal(events[0].record.verb, "writing");

  assert.deepEqual(events[1].container, CH_A);
  assert.equal(events[1].record.verb, "idle");
  assert.equal(events[1].record.blockId, undefined);
  assert.equal(events[1].record.since, 2_000);
  assert.deepEqual(events[2].container, PAGE_P);
  assert.equal(events[2].record.verb, "editing");

  assert.deepEqual(events[3].container, PAGE_P);
  assert.equal(events[3].record.verb, "idle");
  assert.equal(events[3].record.blockId, undefined);
  assert.deepEqual(events[4].container, CH_B);
  assert.equal(events[4].record.verb, "reading");
});

test("Law 3 (Idempotence / Dedup): streaming token bursts on the same replyMessageId emit exactly ONE working_presence event", () => {
  const frames = Array.from({ length: 50 }, (_, i) => ({
    kind: "focus",
    actor: ACTOR,
    container: CH_A,
    blockId: "reply-1",
    verb: "writing",
    at: 1_000 + i * 20,
  }));
  const { events } = collectStreamEvents(frames);
  assert.equal(events.length, 1);
  assert.equal(events[0].record.blockId, "reply-1");
  assert.equal(events[0].record.since, 1_000);
});

test("Law 4 (Soft-Read Non-Downgrade): explicit_read on same busy block is a no-op, while reading another block moves attention", () => {
  const { events } = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "writing", at: 1_000 },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "reading", softRead: true, at: 1_100 },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-2", verb: "reading", softRead: true, at: 1_200 },
  ]);
  assert.equal(events.length, 2);
  assert.equal(events[0].record.verb, "writing");
  assert.equal(events[1].record.blockId, "b-2");
  assert.equal(events[1].record.verb, "reading");
});

test("Law 5 (Resting & Clean Leave): rest preserves last block as idle; unanchored rest or leave leaves 0 cursors everywhere", () => {
  const anchored = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "writing", at: 1_000 },
    { kind: "rest", at: 2_000 },
    { kind: "leave", at: 3_000 },
  ]);
  assert.equal(anchored.events.length, 3);
  assert.equal(anchored.events[1].record.verb, "idle");
  assert.equal(anchored.events[1].record.blockId, "b-1");
  assert.equal(anchored.events[2].record.verb, "idle");
  assert.equal(anchored.events[2].record.blockId, undefined);
  assert.equal(anchored.current, null);

  const unanchored = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "thinking", at: 1_000 },
    { kind: "rest", at: 2_000 },
  ]);
  assert.equal(unanchored.events.length, 2);
  assert.equal(unanchored.events[1].record.verb, "idle");
  assert.equal(unanchored.events[1].record.blockId, undefined);
  assert.equal(unanchored.current, null);
});

test("Law 6 (Zero Singleton / Stream Independence & Pure Helpers): independent pipes never interfere and upsertByKey preserves uniqueness", () => {
  const actorA = { kind: "agent", id: "inst-a", name: "claude:1" };
  const actorB = { kind: "agent", id: "inst-b", name: "codex:1" };
  const outA = [];
  const outB = [];
  const streamA = createAgentAttentionStream((e) => outA.push(e));
  const streamB = createAgentAttentionStream((e) => outB.push(e));

  streamA.push({ kind: "focus", actor: actorA, container: CH_A, blockId: "b-1", verb: "writing", at: 100 });
  streamB.push({ kind: "focus", actor: actorB, container: CH_B, blockId: "b-2", verb: "tool", at: 110 });
  streamA.push({ kind: "leave", at: 120 });

  assert.equal(outA.length, 2);
  assert.equal(outB.length, 1);
  assert.equal(outB[0].record.actor.id, "inst-b");

  const seed = [{ id: "a", v: 1 }, { id: "b", v: 2 }];
  const unchanged = filterRecords(seed, () => true);
  assert.equal(unchanged, seed);
  const updated = pipeValue(
    seed,
    (items) => upsertByKey(items, (x) => x.id, { id: "a", v: 9 }, true),
    (items) => upsertByKey(items, (x) => x.id, { id: "b", v: 0 }, false),
  );
  assert.deepEqual(updated, [{ id: "a", v: 9 }]);

  const { current } = collectStreamEvents([
    { kind: "focus", actor: actorA, container: CH_A, blockId: "b-7", verb: "reading", at: 10 },
    { kind: "focus", actor: actorA, container: CH_A, verb: "tool", object: "Bash", fallbackBlockId: "b-old", at: 20 },
  ]);
  assert.equal(current?.blockId, "b-7");
  assert.equal(current?.since, 10);
});
