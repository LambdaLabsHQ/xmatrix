const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const { hasMissingWindowLayoutDeps, hydrateMissingWindowLayoutDeps } = require("./channel-open-bundle-cache.ts");

test("prepending a collapsed Gmail stretch skips hidden private results but keeps orphan receipts as layout dependencies", async (t) => {
  const userId = "user-1";
  const channelId = "ch-mail";
  const queryClient = new QueryClient();
  const messages = Array.from({ length: 50 }, (_, i) => [
    {
      channelId,
      sequence: 2 * i + 1,
      messageId: `call-${i}`,
      from: { kind: "agent", identityId: "agent:a", instanceId: "one" },
      body: `@gmail:read:1a22e067b22ec${100 + i}`,
      metadata: { xmatrixConnectorResultVisibility: "private" },
    },
    {
      channelId,
      sequence: 2 * i + 2,
      messageId: `receipt-${i}`,
      replyToMessageId: `call-${i}`,
      from: { kind: "app", identityId: "app:gmail" },
      body: "App connector command status:\n- Read mail: completed; Result: [hidden — private call].",
      metadata: { xmatrixProvenance: "system_fact", xmatrixPrivateConnectorResultOwner: userId },
    },
  ]).flat();
  const input = { queryClient, userId, channelId, token: "test", spaceId: "space", messages, prepending: true };
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const pending = Promise.withResolvers();
  let reads = 0;
  globalThis.window = { location: { origin: "http://127.0.0.1:3001" }, dispatchEvent: () => true };
  globalThis.fetch = () => {
    reads += 1;
    return pending.promise;
  };
  t.after(() => {
    pending.resolve(new Response(JSON.stringify({ results: {} })));
    globalThis.fetch = prevFetch;
    globalThis.window = prevWindow;
    queryClient.clear();
  });
  let done = false;
  const prepend = hydrateMissingWindowLayoutDeps(input).then(() => {
    done = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual({ reads, done }, { reads: 0, done: true });
  await prepend;
  assert.equal(hasMissingWindowLayoutDeps(input), false);
  // The same receipt is visible if its command was in an earlier page.
  assert.equal(hasMissingWindowLayoutDeps({ ...input, messages: messages.slice(1) }), true);
});
