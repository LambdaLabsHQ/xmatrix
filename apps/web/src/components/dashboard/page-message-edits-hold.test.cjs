const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { heldPageMessageEdits } = require("./page-message-edits-hold.ts");

const edit = (messageId, pageId = "page:one") => ({ messageId, pageId, title: "Page", revisions: [{ revision: 2 }] });

test("a new read keeps the cards of messages still on screen", () => {
  const previous = { edits: [edit("m1"), edit("m2"), edit("m3", "page:two")] };
  assert.deepEqual(heldPageMessageEdits(previous, ["m2", "m3", "m4"]), { edits: [edit("m2"), edit("m3", "page:two")] });
});

test("nothing is held when no message from the last read is still asked about", () => {
  assert.equal(heldPageMessageEdits({ edits: [edit("m1")] }, ["m9"]), undefined);
  assert.equal(heldPageMessageEdits({ edits: [] }, ["m1"]), undefined);
  assert.equal(heldPageMessageEdits(undefined, ["m1"]), undefined);
});

test("human-relay invalidates page-message-edits and cursor-trail when live Agent blocks update in place", () => {
  const humanRelay = fs.readFileSync(path.join(__dirname, "human-relay.ts"), "utf8");
  const updatedIdx = humanRelay.indexOf('case "channel_message_updated":');
  assert.ok(updatedIdx > 0, "expected channel_message_updated handler");
  const updatedSection = humanRelay.slice(updatedIdx, updatedIdx + 900);
  assert.match(
    updatedSection,
    /sidecarRefresh\.request\("page-message-edits", message\.channelId\)/u,
    "in-place Agent block updates must refresh active page-message-edits queries",
  );
  assert.match(
    updatedSection,
    /sidecarRefresh\.request\("conversation-memory-cursor-trail", message\.channelId\)/u,
    "in-place Agent block updates must refresh active conversation-memory-cursor-trail queries",
  );
  assert.match(
    humanRelay,
    /createChannelSidecarRefresh\(\(kind, channelId\) => \{\s*void queryClient\.invalidateQueries\(\{ queryKey: xmatrixQueryKeys\.domain\(\{ userId \}, kind, \[channelId\]\) \}\);/u,
    "a sidecar refresh invalidates that read's queries for the Flow",
  );
});
