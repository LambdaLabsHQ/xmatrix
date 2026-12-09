const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { problemRange } = require("./page-program-chips.ts");
const { againText, conditionsText, endText, programFooter, programStep, summarizeProgramBranches, waitText } = require("./program-flow.ts");

const NOW = Date.parse("2026-11-12T10:00:00Z");
const request = (change) => ({ holder: "@codex", text: "Review the design", askedAt: "2026-11-12T09:50:00Z", by: null, outcome: null,
  reply: null, settledAt: null, ...change });

test("a request is a step: working with the time it has left, its answer, or how it failed", () => {
  assert.deepEqual(programStep(request({ by: "2026-11-12T10:24:00Z" }), NOW),
    { state: "working", holder: "@codex", text: "Review the design", note: "working · 24 min left" });
  assert.equal(programStep(request({}), NOW).note, "working");
  assert.deepEqual([programStep(request({ outcome: "answered", reply: "Flawed(no owner)" }), NOW)].map(step => [step.state, step.note]),
    [["answered", "Flawed(no owner)"]]);
  assert.deepEqual([request({ outcome: "broke", reply: "its turn ended" }), request({ outcome: "no_reply" })]
    .map(each => programStep(each, NOW)).map(step => [step.state, step.note]),
    [["failed", "could not · its turn ended"], ["failed", "no reply"]]);
});

test("below its steps a program says how it ended, or why it does not run; while a step works it says nothing more", () => {
  const program = (change) => ({ name: "main", state: "running", requests: [], next: [], ...change });
  assert.deepEqual(programFooter(undefined), { state: "starting", text: "starting…" });
  assert.equal(programFooter(program({ requests: [request({})] })), null);
  assert.deepEqual(programFooter(program({})), { state: "running", text: "running" });
  // What it waits for now is the first step of its flow, which says so itself.
  assert.equal(programFooter(program({ next: [{ kind: "wait", at: "2026-11-17T02:00:00Z", on: [], repeats: false, every: null }] })), null);
  assert.deepEqual(programFooter(program({ state: "draining", requests: [request({})] })),
    { state: "draining", text: "Stopping after in-flight work finishes" });
  assert.deepEqual(programFooter(program({ state: "completed", result: "sound" })), { state: "finished", text: "sound" });
  assert.deepEqual(programFooter(program({ state: "failed", result: "Removed from its page" })), { state: "stopped", text: "Removed from its page" });
  assert.deepEqual(programFooter(program({ state: "not_started", problem: "2:3 unknown name foo\nmore" })), { state: "problem", text: "unknown name foo" });
});

test("a problem that names its place marks that word in the code", () => {
  assert.deepEqual(problemRange("let x = 1\n  foo(x)", "2:3 unknown name foo"), { from: 12, to: 15 });
  assert.equal(problemRange("let x = 1", "Two blocks are named main; rename one."), null);
  assert.equal(problemRange("let x = 1", "9:1 beyond the text"), null);
});

test("a step of the flow reads as what the program does: when, under what, how it ends and where it goes back to", () => {
  const time = (at) => at.slice(0, 16);
  const wait = (change) => ({ kind: "wait", at: null, on: [], repeats: false, every: null, ...change });
  assert.deepEqual(waitText(wait({ at: "2026-11-17T02:00:00Z" }), time), { title: "2026-11-17T02:00", detail: "" });
  assert.deepEqual(waitText(wait({ at: "2026-11-14T09:00:00Z", repeats: true, every: 86_400_000, on: ["CI fails on acme/app"] }), time),
    { title: "Every 1 d, and when CI fails on acme/app", detail: "next 2026-11-14T09:00" });
  assert.deepEqual(waitText(wait({ repeats: true, on: ["CI fails on acme/app"] }), time), { title: "Each time CI fails on acme/app", detail: "" });
  assert.deepEqual(waitText(wait({ on: ["a pull request merges on acme/app"] }), time), { title: "When a pull request merges on acme/app", detail: "" });
  assert.equal(conditionsText({ repo: "acme/app", effort: "high" }), "acme/app · effort high");
  assert.deepEqual([{ failed: false, result: "the answer" }, { failed: false, result: "" }, { failed: true, result: "" }]
    .map(each => endText({ kind: "end", ...each })), ["Ends with the answer", "Ends", "Stops without a result"]);
  assert.deepEqual([null, "Find what does not hold\nin the draft"].map(text => againText({ kind: "again", text })),
    ["Next round", "Back to “Find what does not hold”"]);
});

test("summarizeProgramBranches projects generic per-branch status counts and latest request summaries", () => {
  const branches = [
    {
      key: "each:page-a",
      label: "Alpha Product",
      scope: "loop:each/round:1",
      channelId: "ch-a",
      state: "running",
      requests: [request({ holder: "@codex", text: "Collect daily users\nwith breakdown" })],
    },
    {
      key: "each:page-b",
      label: "Beta Product",
      scope: "loop:each/round:2",
      channelId: "ch-b",
      state: "waiting",
      requests: [request({ holder: "@Daniel", text: "Approve schema change" })],
    },
    {
      key: "each:page-c",
      label: "Gamma Product",
      scope: "loop:each/round:3",
      channelId: "ch-c",
      state: "completed",
      requests: [request({ outcome: "answered", reply: "All green" })],
    },
  ];
  const summary = summarizeProgramBranches(branches, NOW);
  assert.equal(summary.summary, "3 branches · 1 running · 1 waiting · 1 done");
  assert.deepEqual(summary.counts, { running: 1, waiting: 1, completed: 1, failed: 0 });
  assert.equal(summary.items[0].detail, "codex: Collect daily users");
  assert.equal(summary.items[0].note, "working");
  assert.equal(summary.items[2].note, "All green");
});

test("programStep and programFooter render structured app REPL effects and evaluated values", () => {
  const step = programStep(request({
    holder: "@Google Search Console",
    text: "Read api_read",
    outcome: "answered",
    reply: null,
    durationMs: 180,
    effect: {
      appId: "googlesearchconsole",
      appName: "Google Search Console",
      action: "api_read",
      verb: "read",
      binding: "res",
      method: "GET",
      target: "/webmasters/v3/sites",
      select: "siteEntry[].{siteUrl}",
      shape: "list<20>",
      private: true,
    },
  }), NOW);
  assert.equal(step.text, "res ← GET /webmasters/v3/sites (siteEntry[].{siteUrl})");
  assert.equal(step.note, "list<20> · 180ms");

  const footer = programFooter({
    name: "gsc",
    state: "completed",
    result: "{total: 20, siteOwner: 19}",
    evaluated: { kind: "record", typeLabel: "record(2)", value: { total: 20, siteOwner: 19 } },
    durationMs: 2590,
    requests: [],
    next: [],
  });
  assert.deepEqual(footer, { state: "finished", text: "⇒ total: 20 · siteOwner: 19 · 2.6s" });
});
