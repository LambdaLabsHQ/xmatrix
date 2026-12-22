import assert from "node:assert/strict";
import test from "node:test";
import {
  nornAnswerGate,
  nornBrokeHandoffGate,
  nornMultiBlockPartition,
  nornQuestionAskGate,
} from "@xmatrix/core-mbt";
import { nornBranchConversationId } from "../src/norn-branches.ts";
import {
  appStream,
  checkNornProgram,
  checkPageFactBlock,
  collectSpaceLibraries,
  eventsStream,
  githubStream,
  guardRunningNornBlocks,
  nornActionAnswer,
  nornAsking,
  nornBlocks,
  nornDelivery,
  nornEndDelivery,
  nornFactBlocks,
  nornHarnessQuestionSource,
  nornOutcomeText,
  nornPageEnd,
  nornPersonBody,
  nornPreparedReply,
  nornProgramProblems,
  nornProgramsIn,
  nornQuestionSource,
  nornRequestCard,
  nornRequestResolution,
  nornRequestWords,
  nornStartLedger,
  nornStep,
  pageFactsKey,
  personHolder,
  readNornAnswer,
} from "../src/norn-host.ts";
import { nornActionStatement } from "../src/norn-libraries.ts";
import { nornFlow } from "../src/norn-plan.ts";
import { builtinInterface, checkSource, elaborate } from "../src/vendor/norn/frontend/check/index.ts";
import { parse } from "../src/vendor/norn/frontend/parser.ts";
import { compile } from "../src/vendor/norn/runtime/code.ts";
import { emptyLedger, evaluate, hold, holdKind, settle } from "../src/vendor/norn/runtime/ledger.ts";
import { text, variant } from "../src/vendor/norn/runtime/value.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { forAll } from "./support/property.mjs";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const REMOVED = "Removed from its page";

const REVIEW_SRC = `type verdict = Sound | Flawed(string)
let rec settle = draft =>
  switch run(@codex, "Find what does not hold", ~about=draft)->wait? {
  | Sound => Answered(draft)
  | Flawed(why) => settle(run(@claude, "Revise for these flaws", ~about=draft, ~context=why)->wait?)
  }
settle(run(@claude, "Draft the design")->wait?)`;

const PUBLISHING_SRC = `switch X.prepareVideo("@acme", "message-1/video-1", "Stop pasting API keys.")->wait {
| Answered(ready) =>
  after(1d)->wait
  switch X.publish(ready)->wait {
  | Answered(posted) => posted.summary
  | Refused(why) => \`not posted: \${why}\`
  | other => fail(other)
  }
| Refused(why) => \`declined: \${why}\`
| other => fail(other)
}`;

const fenced = (source, tag = "norn run") => `Please run this.\n\n\`\`\`${tag}\n${source}\n\`\`\`\n`;

function program(source, init = {}) {
  const state = {
    spaceId: "space", channelId: "channel", programId: "message", source,
    nowMs: 1_000, stopReason: null, ledger: nornStartLedger(1_000), requests: [],
    ...init,
  };
  return {
    state,
    step(answer, change = {}, options) {
      Object.assign(state, change);
      state.nowMs += 1_000;
      const { write, result } = nornStep(answer, undefined, options)(structuredClone(state));
      if (write?.ledger) {
        state.ledger = write.ledger;
        state.requests = (write.requests ?? []).map((request) => ({
          ...request,
          deliveryMessageId: `norn:${request.requestRef}:${request.epoch}`,
          delivered: true,
          abandoned: false,
          brokeOff: false,
        }));
      }
      return { write, result, open: (write?.requests ?? []).filter((request) => !request.settled) };
    },
  };
}

const flowOf = (source, ledger, now = Date.parse("2026-11-13T18:00:00Z")) =>
  nornFlow(checkNornProgram(source).code, ledger ?? nornStartLedger(now), now);

const outline = (steps, indent = "") => steps.flatMap((step) => {
  if (step.kind === "wait") return [`${indent}wait ${[step.at, ...step.on, step.repeats ? `repeats ${step.every}` : ""].filter(Boolean).join(" | ")}`];
  if (step.kind === "ask") return [`${indent}${step.verb} ${step.holder}${step.open ? " (open)" : ""}: ${step.text}`,
    ...step.otherwise.flatMap((way) => [`${indent}  [${way.when}]`, ...outline(way.steps, `${indent}    `)]), ...(step.main ? [`${indent}[${step.main}]`] : [])];
  if (step.kind === "say") return [`${indent}say ${step.to}: ${step.text}`];
  if (step.kind === "end") return [`${indent}${step.failed ? "stop" : "end"} ${step.result}`.trimEnd()];
  return [`${indent}${step.kind}${step.text ? ` ${step.text}` : ""}`];
});

test("fenced norn run blocks parse names, editions, bounds, and report invalid/duplicate/future-edition problems", () => {
  assert.deepEqual(nornProgramsIn(fenced(REVIEW_SRC)), [{ name: "main", source: REVIEW_SRC, index: 0 }]);
  assert.equal(nornProgramsIn(fenced(REVIEW_SRC, "norn")), undefined);
  assert.equal(nornProgramsIn(`> \`\`\`norn run\n> ${REVIEW_SRC.split("\n")[0]}\n> \`\`\``), undefined);
  assert.deepEqual(nornProgramsIn(`${fenced("1", "norn run")}\n${fenced("2", "norn run")}`),
    [{ name: "main", source: "1", index: 0 }, { name: "main", source: "2", index: 1 }]);
  assert.deepEqual(nornProgramsIn(`${fenced("1", "norn run first")}\n${fenced("shown", "norn")}\n${fenced("2", "norn 1 run second")}`),
    [{ name: "first", source: "1", index: 0 }, { name: "second", edition: "1", source: "2", index: 1 }]);
  assert.match(nornProgramsIn(Array.from({ length: 21 }, (_, i) => fenced(`${i}`, `norn run p${i}`)).join("\n")).refusal, /at most 20 programs/u);
  assert.match(checkNornProgram(`run(@codex, "x")`).refusal, /^1:1 /u);
  assert.deepEqual(nornBlocks(`${fenced(REVIEW_SRC, "norn run review")}\n${fenced("1")}`),
    [{ name: "review", source: REVIEW_SRC }, { name: "main", source: "1" }]);
  assert.deepEqual(nornBlocks(fenced("1", "norn run 物业费")), [{ name: "物业费", source: "1" }]);

  const page = [fenced("1", "norn run 2nd"), fenced("2", "norn run two words"), fenced(REVIEW_SRC, "norn run twice"),
    fenced(REVIEW_SRC, "norn run twice"), fenced(REVIEW_SRC, "norn run fine")].join("\n");
  assert.deepEqual(nornBlocks(page).map((b) => [b.name, Boolean(b.problem)]),
    [["2nd", true], ["two words", true], ["twice", true], ["twice", true], ["fine", false]]);
  assert.deepEqual(nornProgramProblems(page).map((p) => p.source),
    ["```norn run 2nd", "```norn run two words", "```norn run twice", "```norn run twice"]);
  assert.match(nornProgramProblems(page)[0].problem, /names no program/u);
  assert.match(nornProgramProblems(page)[2].problem, /Two blocks are named twice/u);
  assert.match(nornProgramsIn(fenced(REVIEW_SRC, "norn run 2nd"))[0].problem, /^`norn run 2nd` names no program/u);
  assert.deepEqual(nornProgramsIn(fenced(REVIEW_SRC, "norn 1 run")), [{ name: "main", edition: "1", source: REVIEW_SRC, index: 0 }]);
  const mixed = [fenced(REVIEW_SRC, "norn run review"), fenced(REVIEW_SRC, "norn 1 run review")].join("\n");
  assert.match(nornProgramProblems(mixed)[0].problem, /Two blocks are named review/u);
  const future = nornProgramProblems(fenced(REVIEW_SRC, "norn 2 run review"));
  assert.equal(future[0].source, "```norn 2 run review");
  assert.match(future[0].problem, /does not support yet/u);
});

test("vendored Norn runtime and typed review loop check, reject malformed replies, hand on brokeOff once, and respect stops/deadlines", () => {
  // Direct vendored compiler + ledger check.
  const vendoredSrc = `type verdict = Sound | Flawed(string)
let review = run(@codex, "Review the design")->wait
switch review { | Answered(Sound) => "sound" | Answered(Flawed(why)) => why | other => fail(other) }`;
  assert.equal(parse(vendoredSrc).ok, true);
  const checked = checkSource(vendoredSrc, { host: builtinInterface(), std: null });
  assert.deepEqual(checked.diagnostics, []);
  const code = compile(elaborate(checked.program, checked.reports));
  const vLedger = emptyLedger();
  const [vReq] = evaluate(code, vLedger, 0).opened;
  assert.deepEqual(vReq.form.definitions.verdict.constructors.map((c) => c.name), ["Sound", "Flawed"]);
  const bad = { tag: "Answered", value: { type: "record", fields: { text: text("looks fine") } } };
  assert.equal(settle(vLedger, vReq.id, "@codex", bad, 1), false);
  assert.match(vLedger.evidence[0].reason, /^The report must be verdict: expected one of Sound, Flawed/u);
  assert.equal(settle(vLedger, vReq.id, "@codex", { tag: "Answered", value: variant("Flawed", text("no owner")) }, 2), true);
  assert.deepEqual(evaluate(code, vLedger, 2).result, text("no owner"));

  // Multi-turn review loop through nornStep.
  const { state, step } = program(REVIEW_SRC);
  const [draft] = step().open;
  assert.equal(draft.holder, "@claude");
  assert.equal(step({ requestId: draft.requestId, epoch: draft.epoch, reply: { typed: "Ledger v1" } }).result.refusal, undefined);
  const [critique] = state.requests.filter((r) => !r.settled);
  assert.match(step({ requestId: critique.requestId, epoch: critique.epoch, reply: { typed: 'Looks("fine")' } }).result.refusal, /The report must be verdict/u);
  step({ requestId: critique.requestId, epoch: critique.epoch, reply: { typed: 'Flawed("no owner on failure")' } });
  const [revision] = state.requests.filter((r) => !r.settled);
  assert.equal(state.ledger.requests[revision.requestId].context, "no owner on failure");
  step({ requestId: revision.requestId, epoch: revision.epoch, reply: { typed: "Ledger v2" } });
  const [second] = state.requests.filter((r) => !r.settled);
  assert.equal(step({ requestId: second.requestId, epoch: second.epoch, reply: { typed: "Sound" } }).result.status, "completed");
  assert.equal(state.ledger.ended.result.args[0].fields.text.value, "Ledger v2");
  assert.equal(nornStep({ requestId: second.requestId, epoch: second.epoch, reply: { typed: "Sound" } })(structuredClone(state)).result.refusal, "The request has already ended");

  // Abandoned settles Broke immediately; brokeOff hands on once then settles Broke.
  const ab = program(`switch run(@codex, "Review")->wait { | Broke(why) => why | other => fail(other) }`);
  ab.step();
  ab.state.requests[0].abandoned = true;
  assert.equal(ab.step().result.status, "completed");
  assert.match(ab.state.ledger.ended.result.value, /ended without an answer/u);

  const bo = program(`switch run(@codex, "Review")->wait { | Broke(why) => why | other => fail(other) }`);
  const [boReq] = bo.step().open;
  Object.assign(bo.state.requests[0], { abandoned: true, brokeOff: true });
  const again = bo.step();
  assert.deepEqual(again.open.map((r) => [r.requestId, r.epoch]), [[boReq.requestId, boReq.epoch + 1]]);
  assert.equal(bo.step({ requestId: boReq.requestId, epoch: boReq.epoch, reply: { typed: "late" } }).result.refusal, "Not the request's holder");
  Object.assign(bo.state.requests[0], { abandoned: true, brokeOff: true });
  assert.equal(bo.step().result.status, "completed");
  assert.match(bo.state.ledger.ended.result.value, /the second time on a new Instance/u);

  // Stop, undeliverable holder / anyOf fallback, uncheckable source rollback defer/drain, and deadline.
  const st = program(`ask(@codex, "Ship it?")->wait`);
  const [stOpen] = st.step().open;
  const newer = structuredClone({ ...st.state, source: `open Std\nlater(@codex, "Ship it?")`, nowMs: 60_000 });
  const deferred = nornStep()(newer);
  assert.deepEqual(deferred.write, { retryAtMs: 60_000 + 5 * 60_000 });
  assert.match(deferred.result.refusal, /does not check on this build/u);
  const drained = nornStep()({ ...structuredClone(newer), stopReason: REMOVED });
  assert.equal(drained.write.state, "running");
  const afterDrain = nornStep({ requestId: stOpen.requestId, epoch: stOpen.epoch, reply: { typed: "yes" } })({ ...structuredClone(newer), stopReason: REMOVED, ledger: drained.write.ledger });
  assert.deepEqual([afterDrain.write.state, afterDrain.write.ledger.ended.error], ["failed", REMOVED]);
  assert.equal(nornStep()({ ...structuredClone(newer), stopReason: "Stopped in the conversation" }).write.ledger.requests[stOpen.requestId].reply.tag, "Cancelled");

  const undeliv = program(`switch ask(@codex:2, "Approve?")->wait { | Broke(why) => why | other => fail(other) }`);
  assert.match(undeliv.step().state ?? undeliv.state.ledger.ended.result.value, /cannot deliver a request to @codex:2/u);
  assert.deepEqual(program(`run(anyOf([@codex:2, @codex, @claude]), "Audit")->wait`).step().open.map((r) => [r.holder, r.epoch]), [["@codex", 1]]);

  const due = program(`switch ask(@codex, "Ship it?", ~by=1h)->wait { | NoReply => "late" | other => fail(other) }`);
  const d1 = due.step();
  assert.equal(d1.write.nextDueMs, 2_000 + HOUR);
  assert.equal(due.step(undefined, { nowMs: d1.write.nextDueMs }).result.status, "completed");
});

test("formal contracts NR1–NR4 and seeded property invariants hold across gates and question sources", async () => {
  for (const holderIsRun of [false, true]) {
    for (const callerIsRun of [false, true]) {
      for (const callerMatchesHolder of [false, true]) {
        for (const state of ["open", "completed", "cancelled", "expired"]) {
          const d = nornAnswerGate({ holderIsRun, callerIsRun, callerMatchesHolder, state });
          if (holderIsRun !== callerIsRun || !callerMatchesHolder) assert.deepEqual([d.admitted, d.httpStatus], [false, 403]);
          else if (state !== "open") assert.deepEqual([d.admitted, d.httpStatus], [false, callerIsRun ? 409 : 404]);
          else assert.deepEqual([d.admitted, d.httpStatus], [true, 200]);
        }
      }
    }
  }
  for (const verb of ["ask", "confirm", "choose"]) {
    for (let opts = 0; opts <= 4; opts += 1) assert.equal(nornQuestionAskGate(verb, opts), verb !== "choose" || opts >= 2);
  }
  for (let total = 1; total <= 5; total += 1) {
    for (let failed = 0; failed <= total; failed += 1) {
      const part = nornMultiBlockPartition(total, failed);
      assert.equal(part.started + part.failed, total);
      assert.equal(part.outcome, part.started === 0 ? "all_failed" : failed > 0 ? "partial_started" : "all_started");
    }
  }
  for (let prior = 0; prior <= 5; prior += 1) {
    assert.equal(nornBrokeHandoffGate(prior, true), "settle_broke_no_respawn");
    assert.equal(nornBrokeHandoffGate(prior, false), prior === 0 ? "hand_on_once" : "settle_broke_no_respawn");
  }

  // Deterministic property test: generated valid confirm/choose/ask question sources always compile, open 1 request, and honor timeout defaults.
  await forAll(0x4e0a0001, 30, (rng) => {
    const verb = rng.pick(["ask", "confirm", "choose"]);
    const who = `@User${rng.int(1, 9)}`;
    const question = `Question ${rng.text(6)}?`;
    const input = verb === "choose"
      ? { verb, who, question, options: [`OptA${rng.int(1, 9)}`, `OptB${rng.int(1, 9)}`], by: "1h", otherwise: undefined }
      : verb === "confirm"
        ? { verb, who, question, by: "1h", otherwise: rng.pick(["Yes", "No"]) }
        : { verb, who, question };
    if (verb === "choose") input.otherwise = input.options[0];
    const built = nornQuestionSource(input);
    assert.ok("source" in built);
    const p = program(built.source);
    assert.equal(p.step().open.length, 1);
    if (input.by) {
      const ended = p.step(undefined, { nowMs: p.state.nowMs + 2 * HOUR });
      assert.equal(ended.result.status, "completed");
      assert.equal(p.state.ledger.ended.result.args[0].name, input.otherwise);
    }
  });
});

test("page ends, nornEndDelivery, delivery formatting, person cards, delegation, question commands, and harness questionnaires", () => {
  const daniel = { userId: "u-daniel", name: "@Daniel" }, authority = { userId: "u-owner", name: "owner" };
  const p = program(`let answer = ask(@Daniel, "Delete the old builds?")->wait?\nrun(@claude, "Do what Daniel answered: " ++ answer)->wait`);
  const [card] = p.step().open;
  const [work] = p.step({ requestId: card.requestId, epoch: card.epoch, reply: { typed: "Yes, delete" } }).open;
  const snapshot = structuredClone(p.state);
  p.step({ requestId: work.requestId, epoch: work.epoch, reply: { typed: "Deleted 40 builds" } });
  assert.deepEqual(nornPageEnd({ ended: p.state.ledger.ended, requests: p.state.ledger.requests, people: [daniel], authority }), { body: "Finished.", waitsOn: [] });
  Object.assign(p.state, snapshot);
  p.step({ requestId: work.requestId, epoch: work.epoch, reply: { tag: "Broke", reason: "its sign-in expired" } });
  assert.deepEqual(nornPageEnd({ ended: p.state.ledger.ended, requests: p.state.ledger.requests, people: [daniel], authority }), {
    waitsOn: ["u-daniel"],
    body: "@Daniel This stopped before it was finished: claude, asked “Do what Daniel answered: Yes, delete”, did not finish: its sign-in expired. Nothing more happens by itself: say here what to do next.",
  });
  assert.deepEqual(nornPageEnd({ ended: p.state.ledger.ended, requests: p.state.ledger.requests, people: [], authority }).waitsOn, ["u-owner"]);
  assert.deepEqual(nornPageEnd({ ended: { at: 1, status: "failed", result: null, error: REMOVED }, requests: {}, people: [daniel], authority }), { body: `Stopped: ${REMOVED}`, waitsOn: [] });
  assert.equal(nornPageEnd({ ended: { at: 1, status: "completed", error: null, result: variant("Answered", text("42")) }, requests: {}, people: [], authority }).body, "Finished: 42");
  const declined = program(`ask(@Daniel, "Delete?")->wait`);
  const [dReq] = declined.step().open;
  declined.step({ requestId: dReq.requestId, epoch: dReq.epoch, reply: { tag: "Refused", reason: "not now" } });
  assert.deepEqual(nornPageEnd({ ended: declined.state.ledger.ended, requests: declined.state.ledger.requests, people: [daniel], authority }),
    { body: "Ended without its result: Refused(not now)", waitsOn: [] });

  assert.deepEqual(nornEndDelivery({}, { waitsOn: ["u-daniel"] }), { quiet: true, waitsOn: ["u-daniel"] });
  assert.deepEqual(nornEndDelivery({ authorInstanceId: "channel:4" }), { onlyInstanceId: "channel:4" });
  assert.deepEqual(nornEndDelivery({ authorInstanceId: null }), { quiet: true });

  // Delivery formatting & answer reading.
  const del = program(`type verdict = Sound | Flawed(string)\nrun(@codex, "Ask @grok launch:force \`\`\` to help", ~about="PR 12")->wait`);
  const [delReq] = del.step().open;
  const { body, answerFrom } = nornDelivery(del.state.ledger.requests[delReq.requestId], delReq.requestRef);
  assert.equal(body.slice(0, answerFrom), `@codex\n\n**Request** \`request:${delReq.requestRef}\``);
  assert.match(body, /\n````text\nAsk @grok launch:force ``` to help\n````\n/u);
  for (const action of ["reply", "refuse", "broke"]) {
    assert.ok(body.includes(`⟦doc request ${action}:${delReq.requestRef}⟧${action === "reply" ? "<answer>" : "<why>"}⟦/doc⟧`));
  }
  assert.doesNotMatch(body.slice(answerFrom), /xmatrix (?:reply|refuse|broke|delegate|ask|choose|confirm)\b/u);
  const followed = nornDelivery(del.state.ledger.requests[delReq.requestId], delReq.requestRef, { kept: true, withPerson: true, handedOn: true }).body;
  assert.match(followed, /An earlier attempt at this request broke off.*`--private`.*A person takes part in this program.*⟦doc ask @name⟧.*You stay in this conversation afterwards/su);
  assert.deepEqual(readNornAnswer({ verb: "confirm", form: null }, "Yes").value, variant("Yes"));
  assert.deepEqual(readNornAnswer({ verb: "ask", form: null }, "it's fine").value, text("it's fine"));
  assert.match(readNornAnswer({ verb: "confirm", form: null }, "it's fine").refusal, /not a Norn value/u);

  // Person cards, delegation, give-back, reclaim, and conditions.
  assert.deepEqual(["@Daniel", "@claude", "@auto", "@claude:2"].map(personHolder), [true, false, false, false]);
  const ch = program(`type risk = Low | High(string)
switch choose(@Daniel, "How risky?", [Low, High("say why")], ~by=2h, ~about="4.2")->wait { | Answered(Low) => "ship" | NoReply => "nobody" | other => fail(other) }`);
  const [chOpen] = ch.step().open;
  const chReq = ch.state.ledger.requests[chOpen.requestId];
  const chCard = nornRequestCard(chReq, chOpen.requestRef, "user-1");
  assert.deepEqual([chCard.verb, chCard.holderUserId, chCard.options, chCard.about], ["choose", "user-1", ["Low", "High(say why)"], "4.2"]);
  assert.doesNotMatch(nornPersonBody(chReq), new RegExp(chOpen.requestRef, "u"));
  assert.deepEqual([nornOutcomeText("@Daniel", { tag: "Answered", value: variant("Low") }),
    nornOutcomeText("@Daniel", { tag: "Refused", reason: "not mine" }), nornOutcomeText("@Daniel", { tag: "NoReply" })],
  ["@Daniel answered: Low", "@Daniel declined: not mine", "It closed without an answer."]);
  ch.step(undefined, { nowMs: ch.state.nowMs + 3 * HOUR });
  assert.equal(ch.state.ledger.ended.result.value, "nobody");
  assert.match(program(`switch ask(@Daniel(~repo="acme/app"), "Which?")->wait { | Broke(why) => why | other => fail(other) }`).step().state ?? "", /.*/u);

  const dg = program(`switch confirm(@Daniel, "Clean up?", ~by=2d)->wait { | Answered(Yes) => "clean" | _ => "keep" }`);
  const [dgAsk] = dg.step().open;
  const dg1 = dg.step({ requestId: dgAsk.requestId, epoch: dgAsk.epoch, delegateTo: "@claude:2", reason: "I cannot judge" });
  assert.deepEqual(dg1.open.map((r) => [r.holder, r.epoch, r.delegated]), [["@claude:2", 1, true]]);
  const dgBody = nornDelivery(dg.state.ledger.requests[dgAsk.requestId], dgAsk.requestRef, { there: "@claude:2", atWork: true, delegation: dg.state.ledger.delegations.at(-1) }).body;
  assert.match(dgBody, /Daniel delegated this request to you.*I cannot judge.*It does not end your Run/su);
  assert.equal(dg.step({ requestId: dgAsk.requestId, epoch: 0, reply: { typed: "No" } }).result.refusal, "Not the request's holder");
  assert.equal(dg.step({ requestId: dgAsk.requestId, epoch: 1, reply: { typed: "Yes" } }).result.status, "completed");

  const giveBack = program(`confirm(@Daniel, "Clean up?")->wait`);
  const [gbAsk] = giveBack.step().open;
  giveBack.step({ requestId: gbAsk.requestId, epoch: 0, delegateTo: "@Bob", reason: "Yours" });
  assert.equal(nornRequestCard(giveBack.state.ledger.requests[gbAsk.requestId], gbAsk.requestRef, "u-bob").delegatedBy, "@Daniel");
  const back = giveBack.step({ requestId: gbAsk.requestId, epoch: 1, reply: { tag: "Refused", reason: "Not mine" } });
  assert.deepEqual([back.result.status, back.result.returnedTo, back.open[0].holder], ["running", "@Daniel", "@Daniel"]);

  const rec = program(`run(@auto(~repo="acme/app"), "Fix")->wait`);
  const [recOpen] = rec.step().open;
  assert.match(rec.step({ requestId: recOpen.requestId, epoch: 0, delegateTo: "@Daniel" }).result.refusal, /is a person/u);
  assert.match(rec.step({ requestId: recOpen.requestId, epoch: 0, delegateTo: "anyOf" }).result.refusal, /cannot deliver/u);
  assert.equal(rec.step({ requestId: recOpen.requestId, epoch: 0, delegateTo: "@codex" }).result.refusal, undefined);
  assert.match(rec.step({ requestId: recOpen.requestId, epoch: 1, delegateTo: "@claude" }).result.refusal, /cannot delegate it again/u);
  assert.equal(rec.step({ requestId: recOpen.requestId, reclaim: true }).open[0].holder, "@auto");
  assert.equal(rec.step({ requestId: recOpen.requestId, reclaim: true }).result.refusal, "The request is not delegated");

  // Question validation, rich multi-select, asking metadata, and harness questionnaires.
  for (const [input, why] of [
    [{ verb: "ask", who: "Daniel", question: "?" }, /Name whom to ask/u],
    [{ verb: "choose", who: "@Daniel", question: "?", options: ["OnlyOne"] }, /two or more different options/u],
    [{ verb: "choose", who: "@Daniel", question: "?", options: ["Go", "Go"] }, /different options/u],
    [{ verb: "confirm", who: "@Daniel", question: "?", by: "soon" }, /--by is a duration/u],
    [{ verb: "confirm", who: "@Daniel", question: "?", otherwise: "Yes" }, /needs --by/u],
    [{ verb: "confirm", who: "@Daniel", question: "?", by: "1d", otherwise: "Maybe" }, /one of Yes, No/u],
  ]) assert.match(nornQuestionSource(input).refusal, why);

  const rich = nornQuestionSource({
    verb: "choose", who: "@Daniel", header: "展开度", multiple: true, allowOther: true, by: "4h", otherwise: "保留未选项淡化",
    question: "已决态怎么展示？\n\n- [推荐] 保留未选项淡化 :: 3项以内直接展开\n- 全部单行折叠 :: 长文档信噪比最高",
  });
  const richAsk = nornAsking({ authorMention: "@antigravity:2", source: rich.source, askedWithCommand: true });
  assert.equal(richAsk.presentation?.selectionMode, "multiple");
  assert.equal(richAsk.presentation?.richOptions?.[0]?.recommended, true);
  const rp = program(rich.source);
  const [rpOpen] = rp.step().open;
  const agentCard = nornRequestCard({ ...rp.state.ledger.requests[rpOpen.requestId], holder: "@claude:2" }, rpOpen.requestRef, { kind: "agent", instanceId: "ch:2" }, richAsk);
  assert.deepEqual([agentCard.holderKind, agentCard.holderUserId, agentCard.holderInstanceId], ["agent", null, "ch:2"]);
  const res = nornRequestResolution({ holder: "@claude:2", actorKind: "agent", actorId: "ch:2", reply: { tag: "Answered", value: text("保留未选项淡化, 全部单行折叠") }, answerMessageId: "norn-answer:r1:0", source: rich.source });
  assert.deepEqual(res.selectedValues, ["保留未选项淡化", "全部单行折叠"]);

  const hq = nornHarnessQuestionSource({
    who: "@Daniel",
    questions: [
      { id: "rollout", header: "发布策略", label: "先灰度还是全量？", selectionMode: "single", allowOther: false, options: [{ value: "canary", label: "先发 Beta", recommended: true }, { value: "ga", label: "直接全量" }] },
      { id: "checks", header: "校验项", label: "需要附带哪些校验？", selectionMode: "multiple", allowOther: true, options: [{ value: "e2e", label: "端到端冒烟" }] },
    ],
    harnessBridge: { requestKey: "hq-9", harness: "claude", source: "ask_user_question" },
  });
  const hqCard = nornRequestCard({ verb: "ask", holder: "@Daniel", text: "Q", about: "Claude Code", context: null, options: null, by: null, delegatedBy: null }, "r1", { kind: "person", userId: "u" }, nornAsking({ authorMention: "@claude:2", source: hq.source, askedWithCommand: true }));
  assert.deepEqual(hqCard.harnessBridge, { requestKey: "hq-9", harness: "claude", source: "ask_user_question" });
  const hqp = program(hq.source);
  const [hqr] = hqp.step(undefined, { programId: "norn-harness:card" }).open;
  const hqw = hqp.step({ requestId: hqr.requestId, epoch: 0, reply: { typed: "ok" }, formAnswers: { rollout: ["canary"] } }).write;
  assert.deepEqual(hqw.ledger.harnessAnswers, { rollout: ["canary"] });
});

test("repeating loops, say notices, outside events, Std.routine, nornFlow, and compact participant attributes", () => {
  const rep = program(`every(1d)->forEach(_ => run(@auto(~repo="acme/app", ~effort="high"), "Audit the day's merges")->wait)`);
  assert.equal(rep.step().open.length, 0);
  for (const day of [1, 2]) {
    const [r] = rep.step(undefined, { nowMs: day * DAY }).open;
    assert.equal(nornDelivery(rep.state.ledger.requests[r.requestId], r.requestRef).body.split("\n")[0], "@auto effort:high repo:acme/app");
    rep.step({ requestId: r.requestId, epoch: 0, reply: { typed: "ok" } }, { nowMs: day * DAY + 1000 });
  }
  rep.state.source = rep.state.source.replace("Audit the day's merges", "Audit merges + notes");
  const [reworded] = rep.step(undefined, { nowMs: 3 * DAY }).open;
  assert.equal(rep.state.ledger.requests[reworded.requestId].text, "Audit merges + notes");
  const refused = rep.step({ requestId: reworded.requestId, epoch: 0, reply: { tag: "Refused", reason: "no quota" } }, { nowMs: 4 * DAY });
  assert.deepEqual(refused.write.notices.map((n) => n.body), ["A round of this program did not succeed: Refused(no quota)"]);

  const compact = program(`run(@auto(repo:acme/app, model:opus, effort:high, goal:"Audit daily", fast:on, param.branch:main), "Run audit")->wait`);
  const [cReq] = compact.step().open;
  assert.equal(nornDelivery(compact.state.ledger.requests[cReq.requestId], cReq.requestRef).body.split("\n")[0],
    '@auto effort:high fast:on goal:"Audit daily" model:opus param.branch:main repo:acme/app');
  assert.match(program(`switch run(@auto(~mood="calm"), "Audit")->wait { | Broke(why) => why | other => fail(other) }`).step().write.ledger.ended.result.value, /does not know the condition mood/u);

  const sayP = program(`say(@daniel, "Flight at 12:15")\nask(@codex, "More?")->wait`);
  assert.deepEqual(sayP.step().write.notices.map((n) => [n.recipient, n.body]), [["@daniel", "Flight at 12:15"]]);
  assert.deepEqual(sayP.step().write.notices, []);

  // Outside events + stream matchers + uncheckable build recording occurrences once.
  const evP = program(`every(1d)->or(ciFailed("acme/app"))->forEach(_ => run(@auto(~repo="acme/app"), "Check prod")->wait)`);
  const evWaits = evP.step().write.waits;
  const heard = nornStep(undefined, { id: "ci-1", streams: evWaits, what: "CI failed" })(structuredClone({ ...evP.state, nowMs: evP.state.nowMs + 60_000 }));
  assert.deepEqual(heard.write.requests.map((r) => r.holder), ["@auto"]);
  assert.equal(githubStream("ci-failed", "acme/app")(evWaits[0]), true);
  assert.equal(githubStream("merged", "acme/app")(evWaits[0]), false);
  const [issStream] = program(`appEvent("sentry", ~feature="issue.created")->forEach(w => ask(@auto, w)->wait)`).step().write.waits;
  assert.deepEqual([appStream("sentry", "issue.created")(issStream), appStream("sentry", "issue.resolved")(issStream)], [true, false]);

  const uncheckEv = program(`appEvent("sentry")->or(appEvent("sentry", ~feature="issue.created"))->forEach(w => ask(@codex, show(w))->wait)`);
  const uWaits = uncheckEv.step().write.waits;
  const uEvt = { id: "sentry-1", streams: uWaits, what: "Created" };
  const retry = nornStep(undefined, uEvt)({ ...structuredClone(uncheckEv.state), source: "(", nowMs: 5_000 });
  assert.equal(retry.write.ledger.occurrences.length, 2);
  assert.equal(nornStep(undefined, uEvt)({ ...uncheckEv.state, ledger: retry.write.ledger, nowMs: retry.write.retryAtMs }).write, null);

  // Std.routine (distinct & identical fallback), Std.decide, and nornFlow.
  const routine = program(`open Std\nroutine(~every=1d, ~from=1970-01-02T00:00Z, ~who=@auto(~repo="acme/app"), ~otherwise=@auto(~repo="acme/app"), "Stability")`);
  assert.equal(routine.state.ledger.identityScheme, 3);
  assert.equal(routine.step().write.nextDueMs, DAY);
  const [r1] = routine.step(undefined, { nowMs: DAY }).open;
  const [r2] = routine.step({ requestId: r1.requestId, epoch: 0, reply: { tag: "Broke", reason: "ended" } }, { nowMs: DAY + 1000 }).open;
  assert.notEqual(r2.requestId, r1.requestId);
  assert.equal(routine.step({ requestId: r2.requestId, epoch: 0, reply: { typed: "ok" } }, { nowMs: DAY + 2000 }).write.nextDueMs, 2 * DAY);

  const dec = program(`open Std\ntype plan = Monthly | Yearly\ndecide(@Daniel, "Plan?", ~options=[Monthly, Yearly], ~recommend=Yearly, ~by=2d)`);
  const [decOpen] = dec.step().open;
  assert.match(dec.state.ledger.requests[decOpen.requestId].text, /Recommended: Yearly\./u);
  dec.step(undefined, { nowMs: dec.state.nowMs + 3 * DAY });
  assert.equal(dec.state.ledger.ended.result.name, "Yearly");
  assert.match(checkNornProgram(`open Std\nreminder(@Daniel, "x", ~at=1h)`).refusal, /reminder/u);

  const flowSrc = `open Std\nroutine(~every=1d, ~from=2026-11-14T09:00Z, ~on=ciFailed("acme/app"), ~who=@auto(~repo="acme/app"), ~otherwise=@claude(~repo="acme/app"), "Daily")`;
  assert.deepEqual(outline(flowOf(flowSrc)), [
    "wait 2026-11-14T09:00:00.000Z | CI fails on acme/app | repeats 86400000",
    "run @auto: Daily", "  [otherwise]", "    run @claude: Daily", "      [otherwise]", "        say : This round did not succeed.", "        again",
    "    [answered]", "    again", "[answered]", "again",
  ]);
  assert.ok(outline(flowOf(REVIEW_SRC)).includes("    again Find what does not hold"));
  assert.equal(flowOf(`run(@codex, "ok")->wait`, (() => { const q = program(`run(@codex, "ok")->wait`); const [o] = q.step().open; q.step({ requestId: o.requestId, epoch: 0, reply: { typed: "ok" } }); return q.state.ledger; })(), 9_000).length, 0);
});

test("connected app Actions (prepare/perform/read), guardRunningNornBlocks, branches, facts, and cross-version/drain lifecycles", async () => {
  // 1. Prepare -> Perform -> Answer, Decline/Revoked/Forged/Abandoned, Actions.read + JSON + Flow.
  const pub = program(PUBLISHING_SRC);
  const [prep] = pub.step().open;
  const prepReq = pub.state.ledger.requests[prep.requestId];
  assert.deepEqual(nornActionStatement("x", "publish_video", prepReq.action.input),
    { target: "@acme", text: JSON.stringify({ text: "Stop pasting API keys.", video: "message-1/video-1" }) });
  assert.equal(nornRequestWords(prepReq).holder, "@X");
  const waiting = pub.step({ requestId: prep.requestId, epoch: 0, reply: nornPreparedReply(prepReq) });
  const [perf] = pub.step(undefined, { nowMs: waiting.write.nextDueMs }).open;
  assert.equal(pub.step({ requestId: perf.requestId, epoch: 0, reply: nornActionAnswer({ summary: "Posted 909", url: "https://x.com/909" }) }).result.status, "completed");
  assert.equal(pub.state.ledger.ended.result.value, "Posted 909");

  const forged = program(PUBLISHING_SRC);
  const [fPrep] = forged.step().open;
  assert.match(forged.step({ requestId: fPrep.requestId, epoch: 0, reply: { tag: "Answered", value: variant("Prepared", text("request:other")) } }).result.refusal, /prepared action/u);

  const revoked = program(`let o = switch X.preparePost("@acme", "Hi")->wait { | Revoked => "needs-reconnect" | _ => "other" }\nsay(@Daniel, o)\no`);
  const [rPrep] = revoked.step().open;
  assert.equal(revoked.step({ requestId: rPrep.requestId, epoch: 0, reply: { tag: "Revoked" } }).result.status, "completed");
  assert.equal(revoked.state.ledger.ended.result.value, "needs-reconnect");

  const abandonedPrep = program(`switch X.preparePost("@acme", "Hi")->wait { | Broke(why) => why | _ => "" }`);
  abandonedPrep.step();
  abandonedPrep.state.requests[0].abandoned = true;
  abandonedPrep.step();
  assert.match(abandonedPrep.state.ledger.ended.result.value, /30 days/u);

  assert.match(checkNornProgram(`let a = Actions.action("x", "pubish_video")\nignore(a)`).refusal, /did you mean "publish_video"/u);
  assert.match(checkNornProgram(`let a = Actions.action("nope", "post")\nignore(a)`).refusal, /unknown connector app/u);
  const writeViaRead = program(`type c = {target: string, text: string}\ntype d = {summary: string}\nlet s: Actions.action<c, d> = Actions.action("slack", "post")\nswitch Actions.read(s, {target: "#g", text: "x"})->wait { | Broke(w) => w | _ => "" }`);
  assert.equal(writeViaRead.step().write.ledger.ended.result.value, "slack post is not a read-only action");

  const readSrc = `type q = {target: string, text: string}\ntype o = {summary: string, url: option<string>, rows: json}
let q: Actions.action<q, o> = Actions.action("cloudflare", "query_database")
switch Actions.read(q, {target: "db", text: "SELECT 1"})->wait {
| Answered(r) => switch JSON.asList(r.rows) { | Some([first, ..._]) => switch JSON.get(first, "failures") { | Some(v) => switch JSON.asInt(v) { | Some(n) => if n >= 10 { "alert" } else { "ok" } | None => "bad" } | None => "m" } | _ => "e" }
| _ => "x" }`;
  const readP = program(readSrc);
  const [readReq] = readP.step().open;
  assert.equal(readP.step({ requestId: readReq.requestId, epoch: 0, reply: nornActionAnswer({ summary: "ok", data: { rows: [{ failures: 12 }] } }) }).write.ledger.ended.result.value, "alert");
  assert.equal(flowOf(PUBLISHING_SRC)[0].verb, "prepare");

  // 2. guardRunningNornBlocks.
  const lib = `\`\`\`norn 1 lib Helper\nlet greet = who => say(who, "hi")\n\`\`\``;
  const blk = (n, b) => `\`\`\`norn 1 run ${n}\n${b}\n\`\`\``;
  const page = `# Ops\n\nNotes.\n\n${lib}\n\n${blk("daily", `Helper.greet(@codex)`)}\n\n${blk("watch", `after(1d)->wait`)}\n`;
  const running = [{ name: "daily" }, { name: "watch" }];
  assert.deepEqual(guardRunningNornBlocks(page, page.replace("Notes.", "Updated."), running), []);
  const withoutWatch = `# Ops\n\nNotes.\n\n${lib}\n\n${blk("daily", `Helper.greet(@codex)`)}\n`;
  assert.deepEqual(guardRunningNornBlocks(page, withoutWatch, running).map((v) => [v.name, v.reason]), [["watch", "removed"]]);
  assert.deepEqual(guardRunningNornBlocks(page, withoutWatch, running, { removePrograms: new Set(["watch"]) }), []);
  assert.deepEqual(guardRunningNornBlocks(page, page.replace("Helper.greet(@codex)\n```", "Helper.greet(@codex)\n``"), running).map((v) => [v.name, v.reason]), [["daily", "broken"], ["watch", "removed"]]);
  assert.deepEqual(guardRunningNornBlocks(page, page.replace("let greet = who => say(who, \"hi\")", "let greet = ("), running).map((v) => [v.name, v.reason]), [["daily", "broken"]]);
  assert.deepEqual(guardRunningNornBlocks(page, page.replace("norn 1 run watch", "norn 2 run watch"), running), []);

  // 3. Spawn, Std.each, connected app inside spawn, nested each->spawn->Events, and page facts + schema revalidation.
  const spawnP = program(`let a = spawn(~key="alpha", () => ask(@codex, "Task A")->wait)\nlet b = spawn(~key="beta", () => ask(@codex, "Task B")->wait)\nignore(a->wait)\nb->wait`,
    { pageId: "page-1", pageName: "ops", ledger: emptyLedger(1_000, { identityScheme: 2 }) });
  const sp1 = spawnP.step();
  assert.equal(sp1.open.find((r) => spawnP.state.ledger.requests[r.requestId].text === "Task A").channelId, nornBranchConversationId("page-1", "ops", "spawn:alpha"));

  const appSpawnP = program(`open Std\nlet p = spawn(~key="clip", () => { let r = X.prepareVideo("@acme", "m/v", "Hi")->wait?\nX.publish(r)->wait })\nignore(p->wait)`,
    { pageId: "page-1", pageName: "q", ledger: emptyLedger(1_000, { identityScheme: 2 }) });
  assert.equal(appSpawnP.step().open[0].channelId, undefined);

  const libPage = `# Libs\n\n\`\`\`norn 1 lib Products\npub type cadence = Daily | Weekly\npub type site = { name: string, cadence: cadence }\n\`\`\`\n`;
  const catalog = collectSpaceLibraries([{ pageId: "lib-page", body: libPage }]);
  const factPage = (prose, cad = "Daily") => `# Alpha\n\n${prose}\n\n\`\`\`norn 1 facts Products.site\n{ name: "Alpha", cadence: ${cad} }\n\`\`\`\n`;
  assert.equal(pageFactsKey(factPage("A")), pageFactsKey(factPage("B")));
  assert.notEqual(pageFactsKey(factPage("A", "Daily")), pageFactsKey(factPage("A", "Weekly")));
  assert.equal(checkPageFactBlock(nornFactBlocks(factPage("A"))[0], catalog).ok, true);
  assert.equal(nornProgramProblems(`\`\`\`norn 1 facts Products.site\n{ name: 42, cadence: Daily }\n\`\`\``, catalog).length, 1);

  const watchP = program(`open Std\nneeds Products\nlet alpha = Holds.held(Holds.kind("page", "Products.site"), "page-a")\nHolds.changes(alpha)->forEach(v => switch v { | Some(s) => ignore(ask(@codex, "Changed " ++ s.name)->wait) | None => () })`,
    { channelId: "ch-prog", pageId: "page-ops", pageName: "watch" });
  watchP.step(undefined, {}, { libraries: catalog.libraries });
  const holdVal = (name) => ({ type: "record", fields: { name: text(name), cadence: variant("Daily") } });
  const selfUp = watchP.step(undefined, {}, { holds: [{ source: "page", typeName: "Products.site", id: "page-a", value: holdVal("Alpha") }], editorConversationId: "ch-prog" });
  assert.equal(selfUp.open.length, 0);
  const extUp = watchP.step(undefined, {}, { holds: [{ source: "page", typeName: "Products.site", id: "page-a", value: holdVal("Alpha v2") }] });
  assert.equal(watchP.state.ledger.requests[extUp.open[0].requestId].text, "Changed Alpha v2");

  // Revalidate stale facts when library schema expands.
  const hostMod = await import("../src/norn-host.ts");
  const loadFacts = await compileCommonJsSourceModule(new URL("../src/norn-facts.ts", import.meta.url));
  const factsMod = loadFacts((name) => ({
    "@xmatrix/db": { PostgresNornProgramRepository: class {}, PostgresPageRepository: class { async factPages() { return { pages: [{ pageId: "pb", canEdit: true, body: `\`\`\`norn 1 facts Health.svc\n{ repo: "a/b" }\n\`\`\`` }] }; } }, readHoldingNornPrograms: async () => [] },
    "./norn-branches": { ensureAndWakeNornBranches: async () => {} },
    "./norn-host": hostMod,
    "./postgres-authority-fleet": { createPostgresAuthorityDatabase: () => ({}) },
    "./postgres-message-authority": { postgresMessageRoute: async () => ({}) },
  })[name]);
  const lOld = nornStartLedger(1_000);
  hold(lOld, holdKind("page", "Health.svc"), "pb", { type: "record", fields: { repo: text("a/b") } }, 1_000);
  const retracted = await factsMod.revalidatePageFactHolds({}, {
    spaceId: "space", authorityUserId: "owner",
    spaceCatalog: { libraries: { Health: `pub type svc = { repo: string, every: duration }` }, problems: {} },
    existingHolds: lOld.holds,
  });
  assert.deepEqual(retracted, [{ source: "page", typeName: "Health.svc", id: "pb", value: null }]);

  // 4. Cross-version v1 upgrade, @spawn exclusion, within(2h), CloudEvent form validation, accepting, v2->v3 upgrade, and drain/restore.
  const v1Src = `open Std\nevery(1d)->map(t => t)->forEach(_ => ask(@alice, "Daily")->wait)`;
  const v1Pre = checkNornProgram(v1Src, { legacyStd: true });
  const v1Ledger = emptyLedger(0, { identityScheme: 1 });
  evaluate(v1Pre.code, v1Ledger, 0);
  const [v1Req] = evaluate(v1Pre.code, v1Ledger, DAY).opened;
  const v1Step = nornStep()({ spaceId: "s", channelId: "c", programId: "p", source: v1Src, nowMs: DAY + 1000, stopReason: null, ledger: structuredClone(v1Ledger), requests: [{ requestId: v1Req.id, requestRef: "r1", epoch: 0, holder: "@alice", settled: false, delegated: false, deliveryMessageId: "m", delivered: true, abandoned: false }] });
  assert.equal(v1Step.write.ledger.requests[v1Req.id].reply, null);

  const spOnly = program(`let bg = spawn(() => ask(@alice, "Approve")->wait)\nbg->wait`);
  assert.deepEqual(spOnly.step().open.map((r) => r.holder), ["@alice"]);

  const withinP = program(`within(2h, () => ask(@alice, "Quick")->wait)`, { nowMs: 10_000, ledger: nornStartLedger(10_000) });
  const [wReq] = withinP.step().open;
  assert.equal(withinP.state.ledger.requests[wReq.requestId].by, 11_000 + 2 * HOUR);

  const accP = program(`ask(@alice, "Code")->accepting(s => if s == "bad" { Error("Code cannot be bad") } else { Ok(s) })->wait`);
  const [aReq] = accP.step().open;
  assert.equal(accP.step({ requestId: aReq.requestId, epoch: 0, reply: { typed: "bad" } }).result.refusal, "Code cannot be bad");
  assert.equal(accP.step({ requestId: aReq.requestId, epoch: 0, reply: { typed: "good" } }).result.status, "completed");

  const badCeP = program(`GitHub.issueOpened("acme/app")->forEach(~each=Queue, i => ask(@alice, i.title)->wait)`);
  const badCeStreams = badCeP.step().write.waits.filter(eventsStream("github", "issues.opened", "acme/app"));
  const badCe = nornStep(undefined, { id: "bad", streams: badCeStreams, what: "bad", cloudEvent: { app: "github", kind: "issues.opened", source: "acme/app", id: "b1", data: { type: "record", fields: { number: text("NaN"), title: text("x"), author: text("a"), url: text("u") } } } })(structuredClone(badCeP.state));
  assert.equal(badCe.write.ledger.eventErrors?.length, 1);

  // Idle v2 -> v3 upgrade on revise without backfill.
  const v2Up = program(`open Std\nroutine(~every=1d, ~from=1970-01-02T00:00Z, ~who=@auto(~repo="acme/app"), ~otherwise=@auto(~repo="acme/app"), "Daily")`,
    { nowMs: 0, ledger: emptyLedger(0, { identityScheme: 2 }) });
  v2Up.step();
  const [v2r] = v2Up.step(undefined, { nowMs: DAY }).open;
  v2Up.step({ requestId: v2r.requestId, epoch: 0, reply: { typed: "ok" } }, { nowMs: DAY + 1000 });
  const upg = v2Up.step(undefined, { nowMs: DAY + 2000 }, { replacePinnedLibraries: true });
  assert.deepEqual([upg.write.ledger.identityScheme, upg.open.length, upg.write.nextDueMs], [3, 0, 2 * DAY]);

  // Drain & restore + force-stop cancellation.
  const par = program(`open Std\nignore(all([run(@claude, "A"), run(@codex, "B")]))\nrun(@cursor, "Combine")->wait`);
  const [pA, pB] = par.step().open;
  assert.equal(par.step(undefined, { stopReason: REMOVED }).write.stopReason, REMOVED);
  assert.equal(par.step({ requestId: pA.requestId, epoch: 0, reply: { typed: "a" } }, { stopReason: REMOVED }).open.length, 1);
  assert.equal(par.step(undefined, { stopReason: null }).write.stopReason, undefined);
  const afterB = par.step({ requestId: pB.requestId, epoch: 0, reply: { typed: "b" } });
  assert.deepEqual(afterB.open.map((r) => r.holder), ["@cursor"]);

  const drainTwo = program(`let a = run(@cursor, "Step 1")->wait?\nrun(@claude, "Step 2", ~about=a)->wait`);
  const [d1] = drainTwo.step().open;
  drainTwo.step(undefined, { stopReason: REMOVED });
  const dEnd = drainTwo.step({ requestId: d1.requestId, epoch: 0, reply: { typed: "ok" } }, { stopReason: REMOVED });
  assert.deepEqual([dEnd.result.status, Object.keys(drainTwo.state.ledger.requests).length], ["failed", 1]);

  for (const reason of ["The program's author left the Space", "Stopped in the conversation", "Removed with its page"]) {
    const f = program(`run(@codex, "In flight")->wait`);
    const [r] = f.step().open;
    const ended = f.step(undefined, { stopReason: reason });
    assert.deepEqual([ended.result.status, f.state.ledger.requests[r.requestId].reply], ["failed", { tag: "Cancelled" }]);
  }
});
