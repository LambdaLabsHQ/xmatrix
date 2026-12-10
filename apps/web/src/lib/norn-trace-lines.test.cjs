const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  buildTracedLineRows,
  extractOwnedCardCandidates,
  formatInlineTraceSummary,
  lineRangeOffsets,
  matchOwnedCardForRequest,
  splitHighlightedHtmlLines,
  summarizeTraceHeader,
} = require("./norn-trace-lines.ts");

test("splitHighlightedHtmlLines keeps nested spans balanced across newlines", () => {
  const html = `<span class="hljs-keyword">let</span> s = <span class="hljs-string">"line1\n<span class="hljs-subst">mid</span>\nline3"</span>`;
  assert.deepEqual(splitHighlightedHtmlLines(html), [
    `<span class="hljs-keyword">let</span> s = <span class="hljs-string">"line1</span>`,
    `<span class="hljs-string"><span class="hljs-subst">mid</span></span>`,
    `<span class="hljs-string">line3"</span>`,
  ]);
});

test("buildTracedLineRows propagates multi-line span status and anchors entries on head line", () => {
  const source = [
    "let a = 1",
    "let res = Actions.read(act, {",
    '  target: "/sites"',
    "}) -> wait?",
    "let b = 2",
  ].join("\n");

  const trace = [
    { startLine: 1, endLine: 1, anchorLine: 1, kind: "binding", status: "done", inlineText: "1" },
    { startLine: 2, endLine: 4, anchorLine: 2, kind: "binding", status: "waiting", requestIndex: 0, private: true },
    { startLine: 5, endLine: 5, anchorLine: 5, kind: "binding", status: "unreached" },
  ];

  const rows = buildTracedLineRows(source, null, trace);
  assert.equal(rows.length, 5);
  assert.equal(rows[0].entry?.inlineText, "1");
  assert.equal(rows[0].spanStatus, "done");
  assert.equal(rows[1].entry?.status, "waiting");
  assert.equal(rows[1].spanStatus, "waiting");
  assert.equal(rows[2].entry, undefined);
  assert.equal(rows[2].spanStatus, "waiting");
  assert.equal(rows[3].spanStatus, "waiting");
  assert.equal(rows[4].spanStatus, "unreached");
});

test("lineRangeOffsets computes exact UTF-16 ranges and anchor line end", () => {
  const src = "let x = 1\nlet y = 2\nAnswered(x + y)";
  assert.deepEqual(lineRangeOffsets(src, 1, 1), { from: 0, to: 9, anchorEnd: 9 });
  assert.deepEqual(lineRangeOffsets(src, 2, 3), { from: 10, to: src.length, anchorEnd: 19 });
  assert.equal(lineRangeOffsets(src, 9, 9), null);
});

test("formatInlineTraceSummary formats app effects, private tainted shapes, loops, and failures cleanly", () => {
  const requests = [
    {
      holder: "@Google Search Console",
      text: "api_read",
      askedAt: "2026-12-10T08:00:00Z",
      by: null,
      outcome: "answered",
      reply: null,
      settledAt: "2026-12-10T08:00:01Z",
      durationMs: 1000,
      effect: {
        appId: "googlesearchconsole",
        appName: "Google Search Console",
        action: "api_read",
        verb: "read",
        binding: "res",
        method: "GET",
        target: "/webmasters/v3/sites",
        shape: "list<20>",
        private: true,
      },
    },
  ];

  const ioSummary = formatInlineTraceSummary(
    { startLine: 9, endLine: 12, anchorLine: 9, kind: "binding", status: "done", requestIndex: 0, shape: "list<20>", private: true },
    requests,
  );
  assert.equal(ioSummary?.primary, "GET /webmasters/v3/sites");
  assert.equal(ioSummary?.shape, "list<20>");
  assert.equal(ioSummary?.private, true);
  assert.equal(ioSummary?.duration, "1.0s");
  assert.equal(ioSummary?.inspectable, true);

  const taintedSummary = formatInlineTraceSummary(
    { startLine: 14, endLine: 14, anchorLine: 14, kind: "binding", status: "done", shape: "list<20>", private: true },
    requests,
  );
  assert.equal(taintedSummary?.primary, "list<20>");
  assert.equal(taintedSummary?.private, true);
  assert.equal(taintedSummary?.inspectable, false);

  const scalarSummary = formatInlineTraceSummary(
    { startLine: 15, endLine: 15, anchorLine: 15, kind: "binding", status: "done", inlineText: "19" },
    requests,
  );
  assert.equal(scalarSummary?.primary, "19");

  const loopSummary = formatInlineTraceSummary(
    { startLine: 1, endLine: 3, anchorLine: 1, kind: "loop", status: "waiting", hits: 3 },
    requests,
  );
  assert.equal(loopSummary?.primary, "3 rounds · waiting");

  const failedSummary = formatInlineTraceSummary(
    { startLine: 7, endLine: 7, anchorLine: 7, kind: "effect", status: "failed", note: "403 Forbidden" },
    requests,
  );
  assert.equal(failedSummary?.primary, "403 Forbidden");
});

test("summarizeTraceHeader and matchOwnedCardForRequest support editorial header stamps and inline card pairing", () => {
  assert.deepEqual(
    summarizeTraceHeader({
      name: "demo",
      state: "running",
      requests: [{ holder: "@Daniel", text: "Approve?", askedAt: "2026-12-10T10:00:00Z", by: null, outcome: null, reply: null, settledAt: null }],
      next: [],
      trace: [
        { startLine: 1, endLine: 1, anchorLine: 1, kind: "binding", status: "done", inlineText: "1" },
        { startLine: 2, endLine: 2, anchorLine: 2, kind: "binding", status: "waiting", requestIndex: 0 },
      ],
    }),
    { tone: "waiting", label: "Waiting · @Daniel" },
  );

  assert.deepEqual(
    summarizeTraceHeader({
      name: "demo",
      state: "completed",
      durationMs: 1200,
      requests: [],
      next: [],
      trace: [
        { startLine: 1, endLine: 1, anchorLine: 1, kind: "binding", status: "done" },
        { startLine: 2, endLine: 2, anchorLine: 2, kind: "return", status: "done" },
      ],
    }),
    { tone: "done", label: "2 steps · 1.2s" },
  );

  const candidates = extractOwnedCardCandidates([
    {
      id: "m-card-1",
      metadata: {
        nornRequest: {
          ref: "abc123",
          verb: "confirm",
          holder: "@Daniel",
          holderUserId: "user-daniel",
          text: "Approve?",
          options: ["Yes", "No"],
        },
      },
    },
    {
      id: "m-card-2",
      metadata: {
        nornRequest: {
          ref: "def456",
          verb: "choose",
          holder: "@Daniel",
          holderUserId: "user-daniel",
          text: "Pick one",
          options: ["Fast", "Thorough"],
        },
      },
      commandNotices: [{ body: "You answered: Fast" }],
    },
  ]);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].settled, false);
  assert.equal(candidates[1].settled, true);

  const matchedOpen = matchOwnedCardForRequest(
    { holder: "@Daniel", text: "Approve?", askedAt: "2026-12-10T10:00:00Z", by: null, outcome: null, reply: null, settledAt: null },
    "waiting",
    candidates,
  );
  assert.equal(matchedOpen?.item.id, "m-card-1");
});
