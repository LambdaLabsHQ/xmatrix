import { describe } from "node:test";
import { Client } from "pg";
import { createClosedChannel, startMockUserHubWorker } from "./agent-launch-postgres.fixture.mjs";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";
import {
  assert,
  json,
  MOCK_TOKEN,
  postChannelMessage,
  randomUUID,
  test,
} from "./agent-mention-spawn.fixture.mjs";

const sharedHistoryWorker = createFileScopedHubWorker({}, () =>
  startMockUserHubWorker({
    id: `history-window-${randomUUID()}`,
    email: "history-window@example.com",
    name: "History Window",
  }));

async function historyPage(worker, channelId, params) {
  const query = new URLSearchParams(params).toString();
  return json(
    await worker.fetch(
      `/api/channels/${encodeURIComponent(channelId)}/history?${query}`,
      { headers: { Authorization: `Bearer ${MOCK_TOKEN}` } },
    ),
  );
}

// Post one real message through the Hub so its payload bundle and preview shape
// are authoritative, then replicate it in one SQL pass to exercise multi-batch
// and byte-budget pagination without 130+ HTTP+DO roundtrips.
async function seedMessages(worker, channelId, count, body) {
  const first = (await postChannelMessage(worker, MOCK_TOKEN, channelId, body)).message;
  const seeded = [first];
  if (count <= 1) return seeded;
  const client = new Client({ connectionString: worker.postgresUrl });
  await client.connect();
  try {
    const prefix = `seed-${randomUUID()}`;
    const { rows } = await client.query(
      `INSERT INTO data.messages
       SELECT (jsonb_populate_record(
         NULL::data.messages,
         to_jsonb(source) || jsonb_build_object(
           'message_id', $2::text || ':' || n::text,
           'timeline_sequence', source.timeline_sequence + n,
           'search_rank_sequence', $2::text || ':' || lpad(n::text, 6, '0'),
           'created_at', source.created_at + (n * interval '1 millisecond'),
           'updated_at', source.updated_at + (n * interval '1 millisecond'),
           'sent_at', source.sent_at + (n * interval '1 millisecond')
         )
       )).*
       FROM (SELECT * FROM data.messages WHERE channel_id = $1 AND message_id = $3 LIMIT 1) source
       CROSS JOIN generate_series(1, $4) n
       RETURNING message_id, timeline_sequence`,
      [channelId, prefix, first.messageId, count - 1],
    );
    for (const row of rows) {
      seeded.push({ messageId: row.message_id, sequence: Number(row.timeline_sequence) });
    }
  } finally {
    await client.end();
  }
  seeded.sort((left, right) => left.sequence - right.sequence);
  return seeded;
}

describe("channel history page window", { concurrency: 2 }, () => {
test("one history request serves more than one internal SQL batch", async () => {
  const worker = await sharedHistoryWorker.get();
  const channel = await createClosedChannel(worker, `history-window-${randomUUID()}`);
  const posted = await seedMessages(worker, channel.id, 60, "window message");

  const full = await historyPage(worker, channel.id, { limit: "200" });
  assert.equal(full.hasMore, false, "60 messages fit one 200-row window");
  assert.deepEqual(
    full.messages.map((message) => message.messageId),
    posted.map((message) => message.messageId),
    "a single request returns every message across internal batches, in order",
  );

  // A bounded window still pages by sequence exactly as before.
  const first = await historyPage(worker, channel.id, { limit: "55" });
  assert.equal(first.hasMore, true);
  assert.equal(first.messages.length, 55);
  const oldest = first.messages[0];
  const rest = await historyPage(worker, channel.id, {
    limit: "55",
    beforeSequence: String(oldest.sequence),
  });
  assert.equal(rest.hasMore, false);
  const combined = [...rest.messages, ...first.messages].map((m) => m.messageId);
  assert.deepEqual(
    combined,
    posted.map((message) => message.messageId),
    "two bounded windows cover the channel exactly once",
  );
});

test("a page of oversized payloads stops at the byte budget, not the row count", async () => {
  const worker = await sharedHistoryWorker.get();
  const channel = await createClosedChannel(worker, `history-budget-${randomUUID()}`);
  // Inline messages cap at 64 KiB, so seventy-two ~60 KiB messages cross
  // the 4 MiB page byte budget near the sixty-eighth row — a 200-row
  // request must truncate early and report hasMore.
  const bigBody = "x".repeat(60 * 1024);
  const posted = await seedMessages(worker, channel.id, 72, `budget:${bigBody}`);

  const first = await historyPage(worker, channel.id, { limit: "200" });
  assert.equal(first.hasMore, true, "the byte budget must stop the page early");
  assert.ok(
    first.messages.length < 72,
    `expected a truncated page, got ${first.messages.length} rows`,
  );

  // The truncated page resumes by sequence and the union is exact.
  const collected = [...first.messages];
  let guard = 0;
  while (true) {
    const oldest = collected[0];
    const page = await historyPage(worker, channel.id, {
      limit: "200",
      beforeSequence: String(oldest.sequence),
    });
    collected.unshift(...page.messages);
    if (!page.hasMore) break;
    guard += 1;
    assert.ok(guard < 20, "pagination must terminate");
  }
  assert.deepEqual(
    collected.map((message) => message.messageId),
    posted.map((message) => message.messageId),
    "byte-budget pagination covers every oversized message exactly once",
  );
  const forward = [];
  let afterSequence = 0;
  for (let pages = 0; pages < 20; pages += 1) {
    const page = await historyPage(worker, channel.id, {
      limit: "200", afterSequence: String(afterSequence),
    });
    if (pages === 0) assert.equal(page.hasMore, true, "forward reads obey the byte budget too");
    forward.push(...page.messages);
    if (!page.hasMore) break;
    assert.ok(page.messages.length > 0, "a truncated forward page must advance");
    afterSequence = page.messages.at(-1).sequence;
  }
  assert.deepEqual(forward.map(message => message.messageId), posted.map(message => message.messageId),
    "forward byte-budget pagination covers every message exactly once");
});
});
