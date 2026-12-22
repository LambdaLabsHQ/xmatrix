import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  DatabaseCircuitOpenError,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  lostBeforeCommit,
} from "@xmatrix/db";
import { sha256Hex } from "@xmatrix/protocol";
import * as evalMod from "../src/norn-evaluated-value.ts";
import * as hostMod from "../src/norn-host.ts";
import * as librariesMod from "../src/norn-libraries.ts";
import * as traceMod from "../src/norn-trace.ts";
import { appHolder, compactConsumedOccurrences, emptyLedger, evaluate, settle } from "../src/vendor/norn/runtime/ledger.ts";
import * as valueMod from "../src/vendor/norn/runtime/value.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const {
  checkNornProgram,
  collectSpaceLibraries,
  compactNornSeenEvents,
  diffNornProgramUpgrade,
  eventsStream,
  isNornStream,
  NORN_SEEN_EVENTS_TTL_MS,
  nornDelivery,
  nornLibBlocks,
  nornProgramProblems,
  nornStartLedger,
  nornStep,
  pageSpaceLibraries,
  pinNornProgram,
  previewNornEdit,
  resolveProgramLibraries,
  verifyNornLedgerMigration,
} = hostMod;
const { extractGmailEventData, nornConnectorEventSpecs } = librariesMod;
const { extractActionBindings, extractAppRequestEffect, nornValueToEvaluatedValue, summarizeNornValueShape, unwrapAnsweredValue } = evalMod;
const { projectProgramTraceAndBindings } = traceMod;
const { text, variant } = valueMod;

const loadActions = await compileCommonJsSourceModule(new URL("../src/norn-actions.ts", import.meta.url));
const loadEvents = await compileCommonJsSourceModule(new URL("../src/norn-events.ts", import.meta.url));
const loadPagePrograms = await compileCommonJsSourceModule(new URL("../src/norn-page-programs.ts", import.meta.url));

class AppControlError extends Error { constructor(code, status, message) { super(message); this.code = code; this.status = status; } }
class ControlError extends Error { constructor(code, status, message) { super(message); this.code = code; this.status = status; } }
class ProviderRequestError extends Error { constructor(status, message) { super(message); this.status = status; } }

function makeProgram(source, options = {}) {
  const state = {
    spaceId: "space", channelId: "channel", programId: "prog-1", source,
    nowMs: 1_000, stopReason: null, ledger: nornStartLedger(1_000), requests: [],
  };
  return {
    state,
    step(act, occurred, opts = options) {
      state.nowMs += 1_000;
      const res = nornStep(act, occurred, opts)(structuredClone(state));
      if (res.write) {
        state.ledger = res.write.ledger;
        state.requests = res.write.requests.map((r) => ({
          ...r, deliveryMessageId: `norn:${r.requestRef}:${r.epoch}`, delivered: true, abandoned: false,
        }));
      }
      return res;
    },
  };
}

function workflowRunEvent(streams, id, { workflow, branch = "main", conclusion = "success" }) {
  return {
    id, streams, what: `Workflow "${workflow}" completed (${conclusion}) on ${branch}`,
    cloudEvent: {
      app: "github", kind: "workflow_run.completed", source: "LambdaLabsHQ/xmatrix", id,
      data: { type: "record", fields: { workflow: text(workflow), conclusion: text(conclusion), branch: text(branch), defaultBranch: text("main"), url: text(`https://github.com/LambdaLabsHQ/xmatrix/actions/runs/${id}`) } },
    },
  };
}

test("built-in Gmail, GitHub, AppStoreConnect, and CloudEvent manifests filter, redact PII, and deduplicate", () => {
  // 1. Gmail: filters scope, strips PII from delivery, deduplicates.
  const gmailProg = makeProgram(`open Std
Gmail.receivedAt("feedback@xmatrix.sh", ~subjectContains="Pro invitation")
  ->forEach(~each=Queue, ref => run(@claude, "Triage @gmail:read:" ++ ref.messageId, ~about=ref, ~by=4h)->wait)`);
  const mailStreams = gmailProg.step().write.waits.filter(eventsStream("gmail", "message.received", "gmail:feedback@xmatrix.sh"));
  const mailEv = (id, toAddr, raw) => {
    const d = extractGmailEventData(id, toAddr, raw);
    return {
      id, streams: mailStreams, what: "Gmail",
      cloudEvent: { app: "gmail", kind: "message.received", source: `gmail:${toAddr}`, id: `job:${id}`,
        data: { type: "record", fields: { messageId: text(d.messageId), to: { type: "list", values: d.to.map(text) }, subject: text(d.subject), from: text(d.from) } } },
    };
  };
  assert.equal(gmailProg.step(undefined, mailEv("m1", "personal@example.com", "From: a@b\nTo: personal@example.com\nSubject: Sale\n\nx")).write.requests.length, 0);
  const matchEv = mailEv("msg-secret-42", "feedback@xmatrix.sh", "From: vip@corp.io\nTo: feedback@xmatrix.sh\nSubject: Re: Pro invitation - confidential pricing\n\nBody");
  const mStep = gmailProg.step(undefined, matchEv);
  const delivery = nornDelivery(gmailProg.state.ledger.requests[mStep.write.requests[0].requestId], mStep.write.requests[0].requestRef).body;
  assert.ok(delivery.includes("msg-secret-42") && !/vip@corp\.io|feedback@xmatrix\.sh|confidential pricing/u.test(delivery));
  assert.equal(gmailProg.step(undefined, matchEv).write, null);

  // 2. GitHub.ciFailed filters non-default branches; scoped workflow_run scan deduplicates retries.
  const ghProg = makeProgram(`GitHub.ciFailed("acme/app")->forEach(~each=Queue, f => run(@codex, "Investigate " ++ f.workflow ++ " on " ++ f.branch, ~by=2h)->wait)`);
  const ghStreams = ghProg.step().write.waits.filter(eventsStream("github", "workflow_run.completed", "acme/app"));
  const ghEvt = (id, branch) => ({
    id, streams: ghStreams, what: "CI",
    cloudEvent: { app: "github", kind: "workflow_run.completed", source: "acme/app", id,
      data: { type: "record", fields: { workflow: text("CI"), conclusion: text("failure"), branch: text(branch), defaultBranch: text("main"), url: text("u") } } },
  });
  assert.equal(ghProg.step(undefined, ghEvt("g1", "feature/x")).write.requests.length, 0);
  const gMain = ghProg.step(undefined, ghEvt("g2", "main"));
  assert.equal(ghProg.state.ledger.requests[gMain.write.requests[0].requestId].text, "Investigate CI on main");

  const relProg = makeProgram(`type release = {workflow: string, displayTitle: string, branch: string, conclusion: string, url: string}
let completed: Events.kind<release> = Events.kind("github", "workflow_run.completed")
Events.events(completed, ~source="acme/app")
  ->filterMap(e => if e.data.workflow == "Release" && e.data.conclusion == "success" && e.data.displayTitle == ("Release " ++ e.data.branch ++ " web") { Some(e.data) } else { None })
  ->scan("", (last, r) => if last == r.branch { (last, None) } else { (r.branch, Some(r.url)) })
  ->forEach(~each=Queue, url => run(@codex, url, ~by=2h)->wait)`);
  const relStreams = relProg.step().write.waits.filter(eventsStream("github", "workflow_run.completed", "acme/app"));
  const sendRel = (id, comp, conc) => relProg.step(undefined, {
    id, streams: relStreams, what: "rel",
    cloudEvent: { app: "github", source: "acme/app", kind: "workflow_run.completed", id,
      data: { type: "record", fields: { workflow: text("Release"), branch: text("v1"), defaultBranch: text("main"), displayTitle: text(`Release v1 ${comp}`), conclusion: text(conc), url: text(`release ${id}`) } } },
  });
  assert.equal(sendRel("cli", "cli", "success").write.requests.length, 0);
  assert.equal(sendRel("fail", "web", "failure").write.requests.length, 0);
  const liveReq = sendRel("live", "web", "success").write.requests[0];
  assert.equal(sendRel("live", "web", "success").write, null);
  assert.equal(sendRel("retry", "web", "success").write.requests[0].requestId, liveReq.requestId);

  // 3. AppStoreConnect TestFlight crash vs screenshot.
  const ascProg = makeProgram(`AppStoreConnect.testflightCrash("sh.xmatrix.app")->forEach(~each=Queue, r => run(@auto, "Fix " ++ r.feedbackId ++ " on " ++ r.build, ~by=4h)->wait)`);
  const ascStreams = ascProg.step().write.waits.filter(eventsStream("appstoreconnect", "feedback", "appstoreconnect:sh.xmatrix.app"));
  const ascEvt = (id, kind, fid) => ({
    id, streams: ascStreams, what: kind,
    cloudEvent: { app: "appstoreconnect", kind: "feedback", source: "appstoreconnect:sh.xmatrix.app", id: `asc:${id}`,
      data: { type: "record", fields: { summary: text("s"), feedbackKind: text(kind), feedbackId: text(fid), app: text("sh.xmatrix.app"), build: text("48842"), device: text("iPhone"), os: text("iOS"), comment: text("boom") } } },
  });
  assert.equal(ascProg.step(undefined, ascEvt("s1", "screenshot", "shot")).write.requests.length, 0);
  const crashEv = ascEvt("c1", "crash", "AMzL");
  const crashStep = ascProg.step(undefined, crashEv);
  assert.equal(ascProg.state.ledger.requests[crashStep.write.requests[0].requestId].text, "Fix AMzL on 48842");
  assert.equal(ascProg.step(undefined, crashEv).write, null);

  // 4. Connector event specs + GCP / Webhook / Cloudflare.
  for (const [app, kind, field] of [
    ["github", "issues.opened", "number"], ["github", "workflow_run.completed", "conclusion"],
    ["gmail", "message.received", "messageId"], ["gcp", "fired", "summary"], ["gcp", "resolved", "summary"],
    ["webhook", "delivery", "summary"], ["cloudflare", "fired", "summary"], ["cloudflare", "resolved", "summary"],
    ["sentry", "issue.created", "summary"], ["sentry", "issue.regressed", "summary"], ["sentry", "issue.resolved", "summary"], ["sentry", "alert", "summary"],
    ["appstoreconnect", "feedback", "feedbackKind"], ["appstoreconnect", "version", "next"], ["appstoreconnect", "build", "next"], ["appstoreconnect", "beta", "next"],
  ]) assert.ok(nornConnectorEventSpecs(app).some((e) => e.kind === kind && e.fields.some((f) => f.name === field)), `${app}:${kind}`);

  const whProg = makeProgram(`open Std\ntype d = { summary: string }\nlet delivered: Events.kind<d> = Events.kind("webhook", "delivery")\nEvents.events(delivered, ~source="webhook:perf")->forEach(~each=Queue, ev => ignore(run(@auto, "triage " ++ ev.data.summary, ~by=1h)->wait))`);
  const whStreams = whProg.step().write.waits.filter(eventsStream("webhook", "delivery", "webhook:perf"));
  const whEv = { id: "w1", streams: whStreams, what: "reg", cloudEvent: { app: "webhook", kind: "delivery", source: "webhook:perf", id: "p1", data: { type: "record", fields: { summary: text("regression") } } } };
  const whStep = whProg.step(undefined, whEv);
  assert.equal(whProg.state.ledger.requests[whStep.write.requests[0].requestId].text, "triage regression");
  assert.equal(whProg.step(undefined, whEv).write, null);
});

test("Page Space libraries, pinning, 3-way diff, edit preview, v1 migration verification, and cross-page resolution", () => {
  const pageBody = `# Review\n\`\`\`norn 1 lib Review\npub opaque type ticket = { id: string }\npub let make = (id: string): ticket => { id: id }\npub let idOf = (t: ticket): string => t.id\n\`\`\`\n\`\`\`norn 1 run triage\nneeds Review\nask(@alice, Review.idOf(Review.make("T-1")), ~by=4h)->wait\n\`\`\`\n`;
  assert.deepEqual(nornLibBlocks(pageBody).map((b) => [b.name, b.edition]), [["Review", "1"]]);
  assert.deepEqual(nornProgramProblems(pageBody), []);
  const libs = pageSpaceLibraries(pageBody);
  const runSrc = `needs Review\nask(@alice, Review.idOf(Review.make("T-1")), ~by=4h)->wait`;
  const prog = makeProgram(runSrc, { libraries: libs });
  const first = prog.step();
  assert.equal(prog.step({ requestId: first.write.requests[0].requestId, epoch: 0, reply: { typed: "Done" } }, undefined, {}).result.status, "completed");
  assert.ok(pinNornProgram(runSrc, libs).libraries.Review);
  const diff = diffNornProgramUpgrade({ source: runSrc, libraries: libs }, { source: runSrc, libraries: { Review: libs.Review.replace("t.id", '"ITEM-" ++ t.id') } });
  assert.equal(diff.requiresExplicitAdoption, true);
  assert.equal(diff.interfaces.find((i) => i.library === "Review")?.change, "NONE");

  // Preview edit & read-only v1 migration check.
  const before = `open Std\nevery(1d)->forEach(_ => run(@auto, "Check", ~by=1h)->wait)`;
  const ledger = emptyLedger(0);
  const cb = checkNornProgram(before);
  evaluate(cb.code, ledger, 0);
  const p1 = evaluate(cb.code, ledger, 86_400_000);
  settle(ledger, p1.opened[0].id, "@auto", { tag: "Answered", value: { type: "record", fields: { text: text("ok") } } }, 86_401_000);
  evaluate(cb.code, ledger, 86_401_000);
  const preview = previewNornEdit(before, before.replace("1d", "12h"), ledger, 86_402_000);
  assert.equal(preview.loops[0].status, "rescheduled");

  const legSrc = `ask(@alice, "Approve?", ~by=1d)->wait`;
  const v1 = emptyLedger(0, { identityScheme: 1 });
  const legOpen = evaluate(checkNornProgram(legSrc).code, v1, 0).opened[0];
  const verified = verifyNornLedgerMigration(legSrc, v1, 100, [{ kind: "reply", requestId: legOpen.id, holder: "@alice", reply: { tag: "Answered", value: text("yes") }, at: 200 }]);
  assert.equal(verified.migration.ok && verified.report?.ok && v1.identityScheme === 1, true);

  // Cross-page topological resolution, broken-lib isolation, duplicates, shadowing, cycles.
  const pLoops = `\`\`\`norn 1 lib Loops\nneeds Products\npub let promptFor = (p: Products.item): string => "Check " ++ Products.label(p)\n\`\`\``;
  const pProds = `\`\`\`norn 1 lib Products\npub type item = { name: string }\npub let label = (p: item): string => p.name\n\`\`\``;
  const catalog = collectSpaceLibraries([{ pageId: "p1", body: pLoops }, { pageId: "p2", body: pProds }, { pageId: "p3", body: `\`\`\`norn 1 lib Broken\npub let x = (\n\`\`\`` }]);
  const src = `needs Loops\nneeds Products\nask(@alice, Loops.promptFor({ name: "x" }), ~by=1d)->wait`;
  assert.deepEqual(resolveProgramLibraries(src, catalog.libraries, catalog.problems).order, ["Products", "Loops"]);
  assert.deepEqual(Object.keys(makeProgram(src, { libraries: catalog.libraries }).step().write.ledger.pinnedLibraries).sort(), ["Loops", "Products"]);
  const dup = collectSpaceLibraries([{ pageId: "p-1", body: pProds }, { pageId: "p-2", body: pProds }]);
  assert.match(checkNornProgram(`needs Products\nask(@alice, Products.label({ name: "x" }))->wait`, { libraries: dup.libraries, libraryProblems: dup.problems }).refusal, /multiple pages/u);
  assert.match(collectSpaceLibraries([{ pageId: "ps", body: `\`\`\`norn 1 lib GitHub\npub let x = 1\n\`\`\`` }]).problems.GitHub, /built-in module GitHub/u);
  assert.match(resolveProgramLibraries(`needs A\nask(@alice, A.x)->wait`, { A: `needs B\npub let x = B.y`, B: `needs A\npub let y = A.x` }).refusal, /Circular library dependency/u);
});

test("continuation & v1 compaction evict consumed occurrences and TTL-expired seenEvents safely", () => {
  const filterSrc = (eachOpt) => `open Std
type workflowRun = { workflow: string, conclusion: string, branch: string, defaultBranch: string, url: string }
let runs: Events.kind<workflowRun> = Events.kind("github", "workflow_run.completed")
let stable = Events.events(runs, ~source="LambdaLabsHQ/xmatrix")->filterMap(env =>
  if env.data.conclusion == "success" && String.includes(env.data.workflow, "Production Release xmatrix-v") && String.includes(env.data.branch, "-beta.") == false { Some(env.data.branch) } else { None })
every(1d)->or(stable)->forEach(${eachOpt}each => switch each { | First(_) => run(@auto, "daily")->wait | Second(tag) => run(@auto, "release " ++ tag)->wait })`;

  for (const [isV1, eachOpt] of [[false, "~each=Latest, "], [true, ""]]) {
    const prog = makeProgram(filterSrc(eachOpt));
    if (isV1) {
      prog.state.ledger = emptyLedger(1_000, { identityScheme: 1 });
      prog.state.ledger.entries["forEach:orphaned/taken"] = { at: 1_000, value: { from: 0, streams: {} } };
    }
    const streams = prog.step().write.waits.filter(eventsStream("github", "workflow_run.completed", "LambdaLabsHQ/xmatrix"));
    for (let i = 1; i <= 15; i += 1) {
      assert.equal(prog.step(undefined, workflowRunEvent(streams, `ci-${i}`, { workflow: "CI", branch: `pr-${i}` })).write.requests.length, 0);
      assert.deepEqual([prog.state.ledger.occurrences.length, prog.state.ledger.occurrenceOffset], [0, i]);
    }
    assert.equal(prog.step(undefined, workflowRunEvent(streams, "ci-5", { workflow: "CI", branch: "pr-5" })).write, null);
    assert.equal(prog.step(undefined, workflowRunEvent(streams, "rel-1", { workflow: "Production Release xmatrix-v4.17.0", branch: "xmatrix-v4.17.0" })).write.requests.length, 1);
    prog.step(undefined, workflowRunEvent(streams, "rel-2", { workflow: "Production Release xmatrix-v4.18.0", branch: "xmatrix-v4.18.0" }));
    assert.equal(prog.state.ledger.occurrences.length, 1);
    const r0 = prog.state.requests[0];
    const next = prog.step({ requestId: r0.requestId, epoch: 0, reply: { tag: "Answered", value: text("ok") } });
    assert.match(prog.state.ledger.requests[next.write.requests.find((r) => !r.settled).requestId].text, /xmatrix-v4\.18\.0/u);
    assert.equal(prog.state.ledger.occurrences.length, 0);
  }

  // compactConsumedOccurrences barriers (Holds.members, legacy outsideEventId) & commit:false.
  const l = emptyLedger(1_000);
  const k = '{"kind":"stream","name":"Events.events"}', hk = '{"kind":"stream","name":"Holds.members"}';
  l.occurrences.push({ key: k, at: 1, value: text("a") }, { key: hk, at: 2, value: text("h") }, { key: k, at: 3, value: text("b") });
  assert.equal(compactConsumedOccurrences(l, new Map([[k, 3], [hk, 3]])), 1);
  assert.equal(l.occurrences[0].key, hk);
  const leg = emptyLedger(1_000);
  leg.occurrences.push({ key: k, at: 1, value: text("x"), outsideEventId: "evt-1" });
  assert.equal(compactConsumedOccurrences(leg, new Map([[k, 1]])), 0);

  // compactNornSeenEvents TTL & maxKeys.
  const now = 10 * NORN_SEEN_EVENTS_TTL_MS;
  const sl = emptyLedger(1_000);
  sl.seenEvents = { old: now - NORN_SEEN_EVENTS_TTL_MS - 1, edge: now - NORN_SEEN_EVENTS_TTL_MS, mid: now - 1000, newest: now };
  assert.equal(compactNornSeenEvents(sl, now, { maxKeys: 2 }), 2);
  assert.deepEqual(Object.keys(sl.seenEvents).sort(), ["mid", "newest"]);
  assert.equal(compactNornSeenEvents(sl, now + NORN_SEEN_EVENTS_TTL_MS + 1), 2);
  assert.equal(sl.seenEvents, undefined);
});

test("occurNornEvent wakes branch conversations or falls back to program channel on plain/deferred delivery", async () => {
  const sentryStream = { type: "source", kind: "stream", name: "Events.events", args: [variant("EventKind", text("sentry"), text("issue.created"))], labels: { source: text("sentry:demo-app") } };
  const runOccur = async ({ programs, stepResult, deliverError }) => {
    const wakes = [], branchSyncs = [], delivered = [];
    const { occurNornEvent } = loadEvents((name) => ({
      "@xmatrix/db": {
        enqueueNornEventDeliveries: async (_d, i) => i.deliveries.length,
        PostgresNornProgramRepository: class { async deliverEvent(scope, step) { delivered.push({ scope, step }); if (deliverError) throw deliverError; return stepResult; } },
        readWaitingNornPrograms: async (_d, i) => (i.afterProgramId ? [] : programs),
      },
      "@xmatrix/protocol": { sha256Hex },
      "./agent-launch-coordinator-wake": { wakeAgentLaunchCoordinator: async (_e, channelId, steps) => void wakes.push({ channelId, steps }) },
      "./app-connectors": { githubRepositoryDelegated: async () => true },
      "./apps": { findAppConnection: async () => null },
      "./norn-branches": { ensureAndWakeNornBranches: async (_e, i) => void branchSyncs.push(i) },
      "./norn-host": { isNornStream, nornStep: (_a, occurred) => ({ occurred }) },
      "./postgres-authority-fleet": { createPostgresAuthorityFleet: () => ({ physicalShards: [{ shardId: "s1", database: {} }] }) },
      "./postgres-message-authority": {
        postgresMessageRoute: async () => ({ spaceId: "space-1", channelId: "prog-chan", shardId: "s1", placementEpoch: 1 }),
        postgresCachedMessageRoute: async () => ({ placement: { spaceId: "space-1", channelId: "prog-chan", shardId: "s1", placementEpoch: 1 }, fromCache: true }),
        evictCachedMessageRoute: () => {},
        staleChannelRoute: () => false,
      },
    })[name]);
    const heard = await occurNornEvent({}, { id: "sentry:e1", spaceId: "space-1", what: "Issue", matches: eventsStream("sentry", "issue.created", "sentry:demo-app") });
    return { heard, wakes, branchSyncs, delivered };
  };

  const baseProg = { spaceId: "space-1", channelId: "prog-chan", programId: "p1", pageId: "ph", pageName: "health", authorityUserId: "u1", waits: [sentryStream] };
  const branch = { key: "svc:p", label: "p", scope: "loop/0", channelId: "b-1" };
  const bRes = await runOccur({ programs: [baseProg], stepResult: { status: "running", branches: [branch], wakeChannels: ["b-1"] } });
  assert.equal(bRes.heard, 1);
  assert.deepEqual(bRes.branchSyncs[0].wakeChannels, ["prog-chan", "b-1"]);
  assert.equal(bRes.wakes.length, 0);

  const plain = await runOccur({ programs: [{ ...baseProg, pageId: null, pageName: null }], stepResult: { status: "running", wakeChannels: ["prog-chan"] } });
  assert.deepEqual(plain.wakes, [{ channelId: "prog-chan", steps: ["norn"] }]);

  const def = await runOccur({ programs: [{ ...baseProg, pageId: null, pageName: null }], deliverError: new Error("lock timeout") });
  assert.deepEqual([def.heard, def.wakes], [0, [{ channelId: "prog-chan", steps: ["norn"] }]]);
});

test("norn-actions delivers prepare/perform/read, withdraws, and verifies acyclic connector/Norn module graph", async () => {
  const fixture = ({ staged = { status: "pending", requestId: "ar:1" }, claim = { request: { requestId: "ar:1" } }, readResult = { summary: "db: 1 row", url: "https://dash.cloudflare.com/a/d1", data: { rows: [{ failures: 12 }] } }, executor, known = true } = {}) => {
    const calls = [];
    const actions = loadActions((name) => ({
      "@xmatrix/db": { AppControlError, ControlError },
      "./app-connectors": { getAppConnectorProvider: (id) => (id === "x" ? { id: "x", name: "X" } : id === "cloudflare" ? { id: "cloudflare", name: "Cloudflare" } : undefined) },
      "./connectors/http": { ProviderRequestError },
      "./connectors/connector-commands": {
        actionExecutor: (p, a) => (!known ? undefined : executor ? executor(p, a) : p === "x" && a === "publish_video" ? { effect: "write" } : p === "cloudflare" && a === "query_database" ? { effect: "read" } : undefined),
        callConnectorRead: async (providerId, ci, actionId, action, statement, _auth, visibility) => { calls.push(["read", { providerId, actionId, visibility, statement }]); if (readResult instanceof Error) throw readResult; return readResult; },
        stageHeldAction: async (_e, i) => (calls.push(["stage", i]), staged),
        heldAuthorityFailure: (err) => (err.code === "action_request_forbidden" ? "Current access no longer permits this approval; a Space admin must review it." : undefined),
        announceActionRequests: async (_e, s, c) => void calls.push(["announce", s, c]),
      },
      "./connectors/credentials": { connectorActionRequestRepository: () => ({ claimHeld: async (i) => { calls.push(["claim", i]); if (claim instanceof Error) throw claim; return claim; }, withdrawHeld: async (i) => (calls.push(["withdraw", i]), ["channel", "channel"]) }) },
      "./connectors/x-upload-executor-do": { enqueueXUpload: async (_e, r) => void calls.push(["queue", r]) },
      "./norn-host": hostMod, "./norn-libraries": librariesMod,
    })[name]);
    const writeIn = { type: "record", fields: { account: text("@acme"), text: text("Hello"), video: text("m/v") } };
    const readIn = { type: "record", fields: { target: text("trace-db"), text: text("SELECT 1") } };
    const deliver = (verb, extra = {}) => actions.deliverNornAppRequest({}, {
      spaceId: "space", channelId: "channel", authorityUserId: "owner", requestRef: `r${verb}`, deliveryMessageId: `norn:r${verb}:0`,
      request: { id: `request:${verb}`, verb, holder: verb === "read" ? "app:cloudflare" : "app:x", text: verb === "read" ? "query_database" : "publish_video",
        action: verb === "read" ? { app: "cloudflare", name: "query_database", input: readIn, prepared: null } : { app: "x", name: "publish_video", input: verb === "prepare" ? writeIn : null, prepared: verb === "prepare" ? null : "request:prepare" } },
      ...extra,
    });
    return { calls, actions, deliver };
  };

  const pending = fixture();
  assert.deepEqual((await pending.deliver("prepare")).held, { dueInMs: 30 * 86_400_000 });
  assert.equal((await fixture({ staged: { status: "approved", requestId: "ar:1" } }).deliver("prepare")).reply.tag, "Answered");
  assert.equal((await fixture({ staged: { status: "blocked", reason: "denied" } }).deliver("prepare")).reply.tag, "Revoked");
  assert.equal((await fixture({ staged: { status: "failed", reason: "empty" } }).deliver("prepare")).reply.tag, "Broke");
  assert.equal((await fixture({ known: false }).deliver("prepare")).reply.tag, "Broke");

  const perf = fixture();
  assert.deepEqual(await perf.deliver("perform", { preparedRef: "rprepare" }), { held: { dueInMs: 30 * 60_000 } });
  assert.deepEqual(perf.calls.map((c) => c[0]), ["claim", "queue"]);
  assert.equal((await fixture({ claim: { refusal: "performed before" } }).deliver("perform", { preparedRef: "rprepare" })).reply.tag, "Refused");
  assert.equal((await fixture({ claim: new AppControlError("action_request_forbidden", 403, "x") }).deliver("perform", { preparedRef: "rprepare" })).reply.tag, "Revoked");
  await assert.rejects(fixture({ claim: new Error("reset") }).deliver("perform", { preparedRef: "rprepare" }), /reset/u);
  assert.equal((await fixture().deliver("perform")).reply.tag, "Broke");

  const wd = fixture();
  await wd.actions.withdrawNornAppRequests({}, { spaceId: "space", prepareRefs: ["r1"], ended: true });
  assert.deepEqual(wd.calls.map((c) => c[0]), ["withdraw", "announce"]);

  const rd = fixture();
  const rdOk = await rd.deliver("read");
  assert.equal(rdOk.say, undefined);
  assert.equal(rdOk.reply.value.fields.rows.values[0].fields.failures.value, "12");
  assert.equal((await fixture({ readResult: new ProviderRequestError(403, "members") }).deliver("read")).reply.tag, "Revoked");
  assert.equal((await fixture({ readResult: new ControlError("channel_not_found", 404, "missing") }).deliver("read")).reply.tag, "Revoked");
  assert.equal((await fixture({ readResult: new ProviderRequestError(400, "bad sql") }).deliver("read")).reply.tag, "Broke");
  assert.equal((await fixture({ executor: () => ({ effect: "write" }) }).deliver("read")).reply.tag, "Broke");
  assert.equal((await fixture({ executor: () => ({ effect: "read", callerOnly: true }) }).deliver("read")).reply.tag, "Broke");
  await assert.rejects(fixture({ readResult: new Error("hangup") }).deliver("read"), /hangup/u);

  // Acyclic static import graph + single cold runtime import check.
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  const srcRoot = path.join(cwd, "src");
  const importRe = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"'\n]*?\s+from\s+)?["'](\.[^"']+)["']/gu;
  const resolveLocal = (from, spec) => {
    const base = path.resolve(path.dirname(from), spec);
    return [base, `${base}.ts`, `${base}.mts`, `${base}.js`, path.join(base, "index.ts")].find((c) => existsSync(c)) ?? null;
  };
  const reachable = (rel) => {
    const seen = new Set(), stack = [path.join(srcRoot, rel)];
    while (stack.length) {
      const cur = stack.pop();
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const m of readFileSync(cur, "utf8").matchAll(importRe)) {
        const next = resolveLocal(cur, m[1]);
        if (next && next.startsWith(srcRoot) && !seen.has(next)) stack.push(next);
      }
    }
    return seen;
  };
  const registryPath = path.join(srcRoot, "connectors/registry.ts");
  for (const leaf of ["connectors/connector-commands.ts", "connectors/x-upload-executor-do.ts"]) {
    assert.equal(reachable(leaf).has(registryPath), false, leaf);
  }
  const entryUrls = ["connectors/connector-commands.ts", "connectors/x-upload-executor-do.ts", "connectors/registry.ts", "connectors/platform-providers.ts", "norn-actions.ts", "norn-programs.ts", "index-routes-connector-approvals.ts"]
    .map((e) => new URL(`../src/${e}`, import.meta.url).href);
  const loaderArgs = process.env.XMATRIX_HUB_PRETRANSPILED_SRC?.trim()
    ? ["--import", "./test/support/platform-preload.mjs"]
    : ["--import", "tsx", "--import", "./test/support/platform-preload.mjs"];
  const child = spawn(process.execPath, [...loaderArgs, "--input-type=module", "-e", `for (const u of ${JSON.stringify(entryUrls)}) await import(u);`], { cwd, stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (c) => { stderr += c.toString(); });
  assert.equal(await new Promise((res, rej) => { child.on("error", rej); child.on("close", res); }), 0, stderr);
});

test("evaluated values, action effects, trace privacy taint, and page program restore/preview/DB-abort contracts", async () => {
  // 1. Evaluated value & effect extraction without leaking private data.
  const rec = { type: "record", fields: { total: { type: "int", value: "20" }, ok: { type: "bool", value: true } } };
  assert.deepEqual(unwrapAnsweredValue(variant("Answered", rec)), rec);
  assert.equal(nornValueToEvaluatedValue(variant("Answered", rec)).typeLabel, "record(2)");
  const bounded = nornValueToEvaluatedValue({ type: "list", values: Array.from({ length: 120 }, (_, i) => ({ type: "int", value: String(i) })) });
  assert.deepEqual([bounded.totalItems, bounded.truncated, bounded.value.length], [120, true, 100]);

  assert.deepEqual(extractActionBindings(`let sites = Actions.read(r, { target: "/a", text: "b" })->wait?\nlet ready = Actions.prepare(w, { target: "P", text: "x" })->wait?`),
    [{ verb: "read", binding: "sites" }, { verb: "prepare", binding: "ready" }]);
  const secretReply = { type: "record", fields: { summary: text("SECRET@example.com"), body: { type: "list", values: [{ type: "record", fields: { siteUrl: text("sc-domain:secret") } }, { type: "record", fields: { siteUrl: text("sc-domain:two") } }] } } };
  assert.equal(summarizeNornValueShape(secretReply), "list<2>");
  const effect = extractAppRequestEffect({
    id: "r1", verb: "read", holder: "app:googlesearchconsole", candidates: null, excluded: [], delegatedBy: null, epoch: 0, text: "api_read",
    conditions: {}, about: null, context: null, options: null, form: null, by: null, openedAt: 1000, settledAt: 1200, detached: false,
    action: { app: "googlesearchconsole", name: "api_read", input: { type: "record", fields: { target: text("/webmasters/v3/sites"), text: text("select=siteEntry[].{siteUrl}") } }, prepared: null },
    reply: { tag: "Answered", value: secretReply },
  }, "Google Search Console", "sites");
  assert.deepEqual([effect.method, effect.shape, effect.private, effect.binding], ["GET", "list<2>", true, "sites"]);

  // 2. Trace projection: waiting -> completed with private taint boundary + failed/skipped branch.
  const gscSrc = `open Std
type cmd = { target: string, text: string }
type readOut = { summary: string, url: option<string>, body: json }
type site = { siteUrl: string, permissionLevel: string }
type summary = { total: int, verified: int }
let readSites: Actions.action<cmd, readOut> = Actions.action("googlesearchconsole", "api_read")
let res = Actions.read(readSites, { target: "/s", text: "q" }) -> wait?
let sites: list<site> = Result.withDefault(JSON.decode(res.body), [])
let verified = List.length(List.filter(sites, s => s.permissionLevel == "siteOwner"))
let out: summary = { total: List.length(sites), verified: verified }
Answered(out)`;
  const checked = checkNornProgram(gscSrc);
  assert.ok(!("refusal" in checked), "refusal" in checked ? checked.refusal : "");
  const t0 = Date.parse("2026-12-10T08:00:00Z");
  const l = nornStartLedger(t0);
  evaluate(checked.code, l, t0);
  const reqs = Object.values(l.requests).filter((r) => r.verb !== "spawn");
  const wProj = projectProgramTraceAndBindings({ code: checked.code, ledger: l, sortedRequests: reqs, now: t0 + 100, state: "running" });
  assert.equal(wProj.requestBindings.get(reqs[0].id), "res");
  const secretUrl = "https://secret-private-site.example/";
  settle(l, reqs[0].id, appHolder("googlesearchconsole"), { tag: "Answered", value: { type: "record", fields: { summary: text("2"), url: variant("None"), body: { type: "list", values: [{ type: "record", fields: { siteUrl: text(secretUrl), permissionLevel: text("siteOwner") } }] } } } }, t0 + 200);
  evaluate(checked.code, l, t0 + 200);
  const dProj = projectProgramTraceAndBindings({ code: checked.code, ledger: l, sortedRequests: reqs, now: t0 + 300, state: "completed" });
  assert.equal(JSON.stringify(dProj.trace).includes(secretUrl), false);
  const byLine = new Map(dProj.trace.map((t) => [t.anchorLine, t]));
  assert.equal(byLine.get(8)?.private, true);
  assert.equal(byLine.get(9)?.inlineText, "1");
  assert.deepEqual(byLine.get(11)?.preview?.value, { total: 1, verified: 1 });

  const failSrc = `let x = 2\nlet tag = if x > 1 {\n  "yes"\n} else {\n  "no"\n}\nlet ans = ask(@Daniel, tag) -> wait?\nAnswered(ans)`;
  const fChecked = checkNornProgram(failSrc);
  const fl = nornStartLedger(t0);
  evaluate(fChecked.code, fl, t0);
  const fReqs = Object.values(fl.requests);
  settle(fl, fReqs[0].id, "@Daniel", { tag: "Refused", reason: "not now" }, t0 + 100);
  evaluate(fChecked.code, fl, t0 + 100);
  const fByLine = new Map(projectProgramTraceAndBindings({ code: fChecked.code, ledger: fl, sortedRequests: fReqs, now: t0 + 200, state: "failed" }).trace.map((t) => [t.anchorLine, t]));
  assert.deepEqual([fByLine.get(4)?.status, fByLine.get(7)?.status, fByLine.get(7)?.note, fByLine.get(8)?.status], ["skipped", "failed", "not now", "unreached"]);

  // 3. syncPagePrograms restore/draining/failed/DB unavailability + pageProgramPreview redaction.
  const src = `after(2027-01-25T09:00:00Z)->wait\nsay(@Daniel, "check")`;
  const body = `# Page\n\n\`\`\`norn run check\n${src}\n\`\`\`\n`;
  const REMOVED = "Removed from its page";
  const makePageSync = (list, pageBody = body, { restoreResult = true, onStart } = {}) => {
    const calls = [];
    const mod = loadPagePrograms((name) => ({
      "@xmatrix/db": {
        DatabaseCircuitOpenError, capacityRejectedAtStart, databaseReplayExhausted, lostBeforeCommit, NORN_REMOVED_FROM_PAGE: REMOVED,
        PostgresNornProgramRepository: class {
          async start(i) { calls.push(["start", i.programId]); if (onStart) await onStart(i); }
          async restore(i) { calls.push(["restore", i.programId]); return restoreResult; }
          async revise(i) { calls.push(["revise", i.programId]); }
          async remove(i) { calls.push(["remove", i.programId]); }
          async clearPageEndWaits(i) { calls.push(["clearPageEndWaits", i.channelId]); }
        },
        PostgresPageRepository: class { async read() { return { page: { title: "Page", body: pageBody } }; } async libraryPages() { return { pages: [] }; } async link() {} },
        readDeletedConversations: async () => new Set(),
        readMessageNornPrograms: async () => list.map((item, blockIndex) => ({ ...item, blockIndex })),
        readNornRequest: async () => undefined,
        readPageNornPrograms: async () => list,
      },
      "./app-connectors": { getAppConnectorProvider: () => undefined },
      "./deterministic-id": { deterministicConversationId: async (...parts) => parts.join(":") },
      "./norn-branches": { ensureAndWakeNornBranches: async () => {} },
      "./norn-evaluated-value": evalMod,
      "./norn-facts": { seedPageFactsForProgram: async () => {}, revalidatePageFactHolds: async () => [] },
      "./norn-host": hostMod, "./norn-trace": traceMod, "./vendor/norn/runtime/value": valueMod,
      "./norn-plan": { nornFlow: () => [{ kind: "end", failed: false, result: "" }] },
      "./product-message-append": { dispatchProductMessageAppend: async () => new Response(null, { status: 200 }) },
      "./system-conversation": { openConversation: async () => {} },
      "./page-restriction": { effectivelyRestricted: async () => false },
      "./postgres-authority-fleet": { createPostgresAuthorityDatabase: () => ({}) },
      "./postgres-message-authority": { postgresMessageRoute: async () => ({}) },
      "./agent-launch-coordinator-wake": { wakeAgentLaunchCoordinator: async () => {} },
    })[name]);
    return { calls, ...mod };
  };
  const baseRow = (over = {}) => ({ name: "check", programId: "norn-page:run-1", channelId: "ch", source: src, runs: 1, state: "running", stopReason: null, ledger: { ended: null }, ...over });

  const sUnchanged = makePageSync([baseRow()]);
  await sUnchanged.syncPagePrograms({}, { spaceId: "s", pageId: "p", userId: "u" });
  assert.deepEqual(sUnchanged.calls, []);

  const sRestore = makePageSync([baseRow({ stopReason: REMOVED })]);
  await sRestore.syncPagePrograms({}, { spaceId: "s", pageId: "p", userId: "u" });
  assert.deepEqual(sRestore.calls, [["restore", "norn-page:run-1"]]);

  const sFallthrough = makePageSync([baseRow({ stopReason: REMOVED })], body, { restoreResult: false });
  await sFallthrough.syncPagePrograms({}, { spaceId: "s", pageId: "p", userId: "u" });
  assert.deepEqual(sFallthrough.calls.map((c) => c[0]), ["restore", "start"]);

  const sDrain = makePageSync([baseRow({ stopReason: REMOVED })], "# Page\n");
  const [st] = await sDrain.messageProgramStatuses({}, { spaceId: "s", programId: "norn-page:run-1", userId: "u" });
  assert.deepEqual([st.state, st.next], ["draining", []]);

  const sReRun = makePageSync([baseRow({ state: "failed", ledger: { ended: { at: 1, status: "failed", result: null, error: REMOVED } } })]);
  await sReRun.syncPagePrograms({}, { spaceId: "s", pageId: "p", userId: "u" });
  assert.equal(sReRun.calls[0][0], "start");

  const sClear = makePageSync([baseRow({ state: "failed", ledger: { ended: { at: 1, status: "failed", result: null, error: "err" } } })], "# Page\n");
  await sClear.syncPagePrograms({}, { spaceId: "s", pageId: "p", userId: "u" });
  assert.deepEqual(sClear.calls, [["clearPageEndWaits", "ch"]]);

  const twoBlocks = `# Page\n\`\`\`norn run first\n${src}\n\`\`\`\n\`\`\`norn run second\n${src}\n\`\`\``;
  for (const dbErr of [new DatabaseCircuitOpenError("shard-0", 1000), Object.assign(new Error("slots"), { code: "53300" })]) {
    let attempts = 0;
    const sDb = makePageSync([], twoBlocks, { onStart: async () => { attempts += 1; throw dbErr; } });
    await assert.rejects(sDb.syncPagePrograms({}, { spaceId: "s", pageId: "p", userId: "u" }), (e) => e === dbErr);
    assert.equal(attempts, 1);
  }

  // pageProgramPreview redacts raw ledger data while running forward replay on v1 ledger.
  const prevSrc = `let first = ask(@alice, "Secret question")->wait\nignore(first)\nask(@bob, "Follow-up")->wait`;
  const v1Prev = emptyLedger(0, { identityScheme: 1 });
  evaluate(checkNornProgram(prevSrc, { legacyStd: true }).code, v1Prev, 0);
  const sPrev = makePageSync([{ name: "main", channelId: "ch-1", state: "running", source: prevSrc, ledger: structuredClone(v1Prev) }]);
  const [item] = await sPrev.pageProgramPreview({}, { spaceId: "s", pageId: "p", currentBody: `\`\`\`norn 1 run main\n${prevSrc}\n\`\`\`` });
  assert.equal("ledger" in item.migration, false);
  assert.equal(JSON.stringify(item).includes("Secret question"), false);
  assert.deepEqual([item.migration.ok, item.migration.verified, item.migration.legacyDispatchedCount, item.migration.migratedDispatchedCount], [true, true, 1, 1]);
});
