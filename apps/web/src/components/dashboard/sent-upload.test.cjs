const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { settleSentUploads, SentUploadFailed } = require("./sent-upload.ts");

function preview(id, name = `${id}.png`) {
  return { id, kind: "image", name, mimeType: "image/png", size: 10 };
}

function makeUpload(id, { replacesId, outcome }) {
  const result = outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
  result.catch(() => {});
  return {
    id,
    preview: preview(id),
    replacesId,
    state: () => ({ status: outcome instanceof Error ? "failed" : "uploaded", progress: outcome instanceof Error ? 0 : 100 }),
    subscribe: () => () => {},
    result: () => result,
    retry: () => {},
    cancel: () => {},
    release: () => {},
    handover: { update: () => {}, resolve: () => {}, reject: () => {} },
  };
}

test("draft attachments keep their order, quality changes replace in place, sent uploads follow", async () => {
  const draft = [preview("x"), preview("y")];
  const added = makeUpload("a", { outcome: preview("uploaded-a") });
  const better = makeUpload("b", { replacesId: "x", outcome: preview("original-x") });

  const attachments = await settleSentUploads(draft, [added, better]);
  assert.deepEqual(attachments.map((attachment) => attachment.id), ["original-x", "y", "uploaded-a"]);
});

test("a failed quality change keeps the draft attachment it would have replaced", async () => {
  const better = makeUpload("b", { replacesId: "x", outcome: new Error("network") });
  const attachments = await settleSentUploads([preview("x")], [better]);
  assert.deepEqual(attachments.map((attachment) => attachment.id), ["x"]);
});

test("a failed file fails the message, naming the file and keeping why", async () => {
  const why = new Error("network");
  const upload = makeUpload("a", { outcome: why });
  await assert.rejects(settleSentUploads([], [upload]), (error) => {
    assert.ok(error instanceof SentUploadFailed);
    assert.equal(error.fileName, "a.png");
    assert.equal(error.reason, why);
    return true;
  });
});
