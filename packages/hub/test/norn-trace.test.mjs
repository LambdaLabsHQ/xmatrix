import assert from "node:assert/strict";
import test from "node:test";
import { checkNornProgram, nornStartLedger } from "../src/norn-host.ts";
import { projectProgramTraceAndBindings } from "../src/norn-trace.ts";
import { appHolder, evaluate, settle } from "../src/vendor/norn/runtime/ledger.ts";
import { text, variant } from "../src/vendor/norn/runtime/value.ts";

const GSC_PROGRAM = `open Std

type cmd = { target: string, text: string }
type readOut = { summary: string, url: option<string>, body: json }
type site = { siteUrl: string, permissionLevel: string }
type summary = { total: int, verified: int, unverified: int }

let readSites: Actions.action<cmd, readOut> = Actions.action("googlesearchconsole", "api_read")
let res = Actions.read(readSites, {
  target: "/webmasters/v3/sites",
  text: "select=siteEntry[].{siteUrl,permissionLevel}"
}) -> wait?

let sites: list<site> = Result.withDefault(JSON.decode(res.body), [])
let verified = List.length(List.filter(sites, s => s.permissionLevel == "siteOwner"))
let total = List.length(sites)
let out: summary = {
  total: total,
  verified: verified,
  unverified: total - verified
}
Answered(out)`;

test("projectProgramTraceAndBindings tracks waiting, completed, and private taint boundary on Actions.read", () => {
  const checked = checkNornProgram(GSC_PROGRAM);
  assert.ok(!("refusal" in checked), `expected valid program: ${"refusal" in checked ? checked.refusal : ""}`);

  const t0 = Date.parse("2026-12-10T08:00:00Z");
  const ledger = nornStartLedger(t0);
  const p1 = evaluate(checked.code, ledger, t0);
  assert.equal(p1.status, "waiting");
  const sorted1 = Object.values(ledger.requests).filter(r => r.verb !== "spawn").sort((a, b) => a.openedAt - b.openedAt);
  assert.equal(sorted1.length, 1);

  const waitingProj = projectProgramTraceAndBindings({
    code: checked.code,
    ledger,
    sortedRequests: sorted1,
    now: t0 + 400,
    state: "running",
  });
  assert.equal(waitingProj.requestBindings.get(sorted1[0].id), "res");
  assert.ok(waitingProj.trace);

  const byLineWaiting = new Map(waitingProj.trace.map(t => [t.anchorLine, t]));
  assert.equal(byLineWaiting.get(8)?.status, "done");
  assert.equal(byLineWaiting.get(9)?.status, "waiting");
  assert.equal(byLineWaiting.get(9)?.requestIndex, 0);
  assert.equal(byLineWaiting.get(9)?.private, true);
  assert.equal(byLineWaiting.get(14)?.status, "unreached");
  assert.equal(byLineWaiting.get(15)?.status, "unreached");
  assert.equal(byLineWaiting.get(22)?.status, "unreached");

  // Settle Actions.read with private URLs and complete.
  const secretUrl = "https://secret-private-site.example/";
  assert.equal(
    settle(
      ledger,
      sorted1[0].id,
      appHolder("googlesearchconsole"),
      {
        tag: "Answered",
        value: {
          type: "record",
          fields: {
            summary: text("2 sites"),
            url: variant("None"),
            body: {
              type: "list",
              values: [
                { type: "record", fields: { siteUrl: text(secretUrl), permissionLevel: text("siteOwner") } },
                { type: "record", fields: { siteUrl: text("https://other.example/"), permissionLevel: text("siteUnverifiedUser") } },
              ],
            },
          },
        },
      },
      t0 + 1_000,
    ),
    true,
  );
  const p2 = evaluate(checked.code, ledger, t0 + 1_000);
  assert.equal(p2.status, "completed");

  const doneProj = projectProgramTraceAndBindings({
    code: checked.code,
    ledger,
    sortedRequests: sorted1,
    now: t0 + 1_200,
    state: "completed",
  });
  assert.ok(doneProj.trace);
  // Strict privacy invariant: raw secretUrl from Actions.read MUST NOT appear anywhere in trace JSON!
  assert.equal(JSON.stringify(doneProj.trace).includes(secretUrl), false, "private payload must never leak into trace");

  const byLineDone = new Map(doneProj.trace.map(t => [t.anchorLine, t]));
  // Line 9 (`res`): done, private, shape list<2>, linked to requestIndex 0
  assert.equal(byLineDone.get(9)?.status, "done");
  assert.equal(byLineDone.get(9)?.requestIndex, 0);
  assert.equal(byLineDone.get(9)?.shape, "list<2>");
  assert.equal(byLineDone.get(9)?.private, true);
  assert.equal(byLineDone.get(9)?.preview, undefined);

  // Line 14 (`sites`): tainted container -> shape list<2>, private, NO preview
  assert.equal(byLineDone.get(14)?.status, "done");
  assert.equal(byLineDone.get(14)?.binding, "sites");
  assert.equal(byLineDone.get(14)?.shape, "list<2>");
  assert.equal(byLineDone.get(14)?.private, true);
  assert.equal(byLineDone.get(14)?.preview, undefined);

  // Line 15 (`verified`) and 16 (`total`): aggregate int counts -> concrete inlineText
  assert.equal(byLineDone.get(15)?.inlineText, "1");
  assert.equal(byLineDone.get(16)?.inlineText, "2");

  // Line 17 (`out`): untainted record -> shape record(3) + preview
  assert.equal(byLineDone.get(17)?.shape, "record(3)");
  assert.ok(byLineDone.get(17)?.preview);

  // Line 22 (`Answered(out)`): return trace with evaluated output
  assert.equal(byLineDone.get(22)?.kind, "return");
  assert.equal(byLineDone.get(22)?.status, "done");
  assert.deepEqual(byLineDone.get(22)?.preview?.value, { total: 2, verified: 1, unverified: 1 });
});

test("projectProgramTraceAndBindings marks failed ? lines and skipped if/switch branches", () => {
  const src = `let x = 2
let tag = if x > 1 {
  "yes"
} else {
  "no"
}
let ans = ask(@Daniel, "Continue " ++ tag) -> wait?
Answered(ans)`;
  const checked = checkNornProgram(src);
  assert.ok(!("refusal" in checked));

  const t0 = Date.parse("2026-12-10T08:00:00Z");
  const ledger = nornStartLedger(t0);
  evaluate(checked.code, ledger, t0);
  const reqs = Object.values(ledger.requests).filter(r => r.verb !== "spawn");
  assert.equal(settle(ledger, reqs[0].id, "@Daniel", { tag: "Refused", reason: "not now" }, t0 + 100), true);
  evaluate(checked.code, ledger, t0 + 100);

  const proj = projectProgramTraceAndBindings({
    code: checked.code,
    ledger,
    sortedRequests: reqs,
    now: t0 + 200,
    state: "failed",
  });
  assert.ok(proj.trace);
  const byLine = new Map(proj.trace.map(t => [t.anchorLine, t]));
  assert.equal(byLine.get(1)?.inlineText, "2");
  assert.equal(byLine.get(2)?.inlineText, '"yes"');
  assert.equal(byLine.get(4)?.status, "skipped");
  assert.equal(byLine.get(7)?.status, "failed");
  assert.equal(byLine.get(7)?.note, "not now");
  assert.equal(byLine.get(8)?.status, "unreached");
});
