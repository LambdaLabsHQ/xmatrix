const assert = require("node:assert/strict");
const test = require("node:test");
const { DocAiClientError, parseDocAiTurnSseChunk, streamDocAiTurn } = require("./doc-ai-client.ts");

test("parseDocAiTurnSseChunk handles partial frames across chunk boundaries", () => {
  const seen = [];
  let buf = parseDocAiTurnSseChunk('event: delta\ndata: {"type":"delta","text":"Hi "}\n\nevent: delta\ndata: {"type":"delta"', (e) => seen.push(e));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].text, "Hi ");

  buf = parseDocAiTurnSseChunk(`${buf},"text":"there"}\n\n`, (e) => seen.push(e));
  assert.equal(buf, "");
  assert.equal(seen.length, 2);
  assert.equal(seen[1].text, "there");
});

test("streamDocAiTurn surfaces structured 402 upgrade errors", async () => {
  await assert.rejects(
    () => streamDocAiTurn({
      spaceId: "sp-1",
      token: "tok",
      request: { prompt: "Summarize", tier: "select", taskKind: "doc_chat", history: [] },
      onEvent: () => {},
      fetchImpl: async () => new Response(JSON.stringify({
        code: "ai_business_required",
        error: "Business plan required",
      }), { status: 402, headers: { "content-type": "application/json" } }),
    }),
    (err) => err instanceof DocAiClientError && err.status === 402 && err.requiresBusinessUpgrade === true && err.code === "ai_business_required",
  );
});
