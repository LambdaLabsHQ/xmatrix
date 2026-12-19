import assert from "node:assert/strict";
import test from "node:test";
import {
  checkNornProgram,
  collectSpaceLibraries,
  compactNornSeenEvents,
  diffNornProgramUpgrade,
  eventsStream,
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
} from "../src/norn-host.ts";
import { extractGmailEventData, nornConnectorEventSpecs } from "../src/norn-libraries.ts";
import { compactConsumedOccurrences, emptyLedger, evaluate, settle } from "../src/vendor/norn/runtime/ledger.ts";
import { text } from "../src/vendor/norn/runtime/value.ts";

function makeProgram(source, options = {}) {
  const state = {
    spaceId: "space",
    channelId: "channel",
    programId: "prog-1",
    source,
    nowMs: 1_000,
    stopReason: null,
    ledger: nornStartLedger(1_000),
    requests: [],
  };
  return {
    state,
    step(act, occurred, opts = options) {
      state.nowMs += 1_000;
      const res = nornStep(act, occurred, opts)(structuredClone(state));
      if (res.write) {
        state.ledger = res.write.ledger;
        state.requests = res.write.requests.map(request => ({
          ...request,
          deliveryMessageId: `norn:${request.requestRef}:${request.epoch}`,
          delivered: true,
          abandoned: false,
        }));
      }
      return res;
    },
  };
}

test("feedback-pro end-to-end: Gmail.receivedAt filters inside authorized scope, exposes only mailRef (zero PII), and deduplicates redeliveries", () => {
  const source = `
    open Std
    Gmail.receivedAt("feedback@xmatrix.sh", ~subjectContains="Pro invitation")
      ->forEach(~each=Queue, ref =>
        run(@claude, "Triage this Pro feedback reply using @gmail:read:" ++ ref.messageId, ~about=ref, ~by=4h)->wait)
  `;
  const checked = checkNornProgram(source);
  assert.ok(!("refusal" in checked), "refusal" in checked ? checked.refusal : "");

  const prog = makeProgram(source);
  const init = prog.step();
  assert.equal(init.write.requests.length, 0);
  const mailStreams = init.write.waits.filter(eventsStream("gmail", "message.received", "gmail:feedback@xmatrix.sh"));
  assert.equal(mailStreams.length, 1);

  // 1. Irrelevant email -> 0 Agent dispatches.
  const irrelevantData = extractGmailEventData(
    "msg-irrelevant-1",
    "personal@example.com",
    "From: promo@shop.example\nTo: personal@example.com\nSubject: Weekly sale\n\nBuy now",
  );
  const p1 = prog.step(undefined, {
    id: "gmail-1",
    streams: mailStreams,
    what: "A new Gmail message is available",
    cloudEvent: {
      app: "gmail",
      kind: "message.received",
      source: "gmail:personal@example.com",
      id: "job1:msg-irrelevant-1",
      data: {
        type: "record",
        fields: {
          messageId: text(irrelevantData.messageId),
          to: { type: "list", values: irrelevantData.to.map(text) },
          subject: text(irrelevantData.subject),
          from: text(irrelevantData.from),
        },
      },
    },
  });
  assert.equal(p1.write.requests.length, 0);

  // 2. Matching email -> 1 Agent dispatch, and delivery body carries ZERO email address or subject!
  const matchingData = extractGmailEventData(
    "msg-secret-42",
    "feedback@xmatrix.sh",
    "From: vip-customer@private-corp.io\nTo: feedback@xmatrix.sh\nSubject: Re: Pro invitation - confidential pricing\n\nBody",
  );
  const matchingEvent = {
    id: "gmail-2",
    streams: mailStreams,
    what: "A new Gmail message is available",
    cloudEvent: {
      app: "gmail",
      kind: "message.received",
      source: "gmail:feedback@xmatrix.sh",
      id: "job1:msg-secret-42",
      data: {
        type: "record",
        fields: {
          messageId: text(matchingData.messageId),
          to: { type: "list", values: matchingData.to.map(text) },
          subject: text(matchingData.subject),
          from: text(matchingData.from),
        },
      },
    },
  };
  const p2 = prog.step(undefined, matchingEvent);
  assert.equal(p2.write.requests.length, 1);
  const reqId = p2.write.requests[0].requestId;
  const req = prog.state.ledger.requests[reqId];
  const delivery = nornDelivery(req, p2.write.requests[0].requestRef);
  assert.ok(delivery.body.includes("msg-secret-42"), "delivery must include stable messageId reference");
  assert.ok(!delivery.body.includes("vip-customer@private-corp.io"), "sender email must NEVER appear in public Channel delivery");
  assert.ok(!delivery.body.includes("feedback@xmatrix.sh"), "recipient email must NEVER appear in public Channel delivery");
  assert.ok(!delivery.body.includes("confidential pricing"), "email subject must NEVER appear in public Channel delivery");

  // 3. Redelivered event with the same (source, id) -> deduplicated, 0 additional dispatches!
  const pDup = prog.step(undefined, matchingEvent);
  assert.equal(pDup.write, null);
  assert.equal(Object.keys(prog.state.ledger.requests).length, 1);
});

test("GitHub built-in library (issueOpened, ciFailed, prMerged) runs through Events CloudEvents 1.0.2", () => {
  const source = `
    GitHub.ciFailed("acme/app")
      ->forEach(~each=Queue, failure =>
        run(@codex, "Investigate " ++ failure.workflow ++ " on " ++ failure.branch, ~by=2h)->wait)
  `;
  const prog = makeProgram(source);
  const init = prog.step();
  const streams = init.write.waits.filter(eventsStream("github", "workflow_run.completed", "acme/app"));
  assert.equal(streams.length, 1);

  // Non-default branch failure is filtered out by GitHub.ciFailed -> 0 dispatches.
  const pFeature = prog.step(undefined, {
    id: "gh-1",
    streams,
    what: "Workflow failed",
    cloudEvent: {
      app: "github",
      kind: "workflow_run.completed",
      source: "acme/app",
      id: "github:run:10:1",
      data: {
        type: "record",
        fields: {
          workflow: text("CI"),
          conclusion: text("failure"),
          branch: text("feature/x"),
          defaultBranch: text("main"),
          url: text("https://github.com/acme/app/actions/runs/10"),
        },
      },
    },
  });
  assert.equal(pFeature.write.requests.length, 0);

  // Default branch failure dispatches @codex once.
  const pMain = prog.step(undefined, {
    id: "gh-2",
    streams,
    what: "Workflow failed",
    cloudEvent: {
      app: "github",
      kind: "workflow_run.completed",
      source: "acme/app",
      id: "github:run:11:1",
      data: {
        type: "record",
        fields: {
          workflow: text("CI"),
          conclusion: text("failure"),
          branch: text("main"),
          defaultBranch: text("main"),
          url: text("https://github.com/acme/app/actions/runs/11"),
        },
      },
    },
  });
  assert.equal(pMain.write.requests.length, 1);
  assert.equal(prog.state.ledger.requests[pMain.write.requests[0].requestId].text, "Investigate CI on main");
});

test("a workflow subscriber can select a successful scoped deployment without waking on unrelated releases", () => {
  const source = `
    type release = {workflow: string, displayTitle: string, branch: string, conclusion: string, url: string}
    let completed: Events.kind<release> = Events.kind("github", "workflow_run.completed")
    Events.events(completed, ~source="acme/app")
      ->filterMap(e => if e.data.workflow == "Release" && e.data.conclusion == "success"
        && e.data.displayTitle == ("Release " ++ e.data.branch ++ " web") { Some(e.data) } else { None })
      ->scan("", (last, r) => if last == r.branch { (last, None) } else { (r.branch, Some(r.url)) })
      ->forEach(~each=Queue, url => run(@codex, url, ~by=2h)->wait)
  `;
  assert.equal(checkNornProgram(source).refusal, undefined);
  const prog = makeProgram(source);
  const streams = prog.step().write.waits.filter(eventsStream("github", "workflow_run.completed", "acme/app"));
  const send = (id, component, conclusion) => prog.step(undefined, {
    id, streams, what: "release", cloudEvent: {
      app: "github", source: "acme/app", kind: "workflow_run.completed", id,
      data: { type: "record", fields: { workflow: text("Release"), branch: text("v1"), defaultBranch: text("main"),
        displayTitle: text("Release v1 " + component), conclusion: text(conclusion), url: text("release " + id) } },
    },
  });
  assert.equal(send("cli", "cli", "success").write.requests.length, 0);
  assert.equal(send("failed", "web", "failure").write.requests.length, 0);
  const request = send("live", "web", "success").write.requests[0];
  assert.equal(prog.state.ledger.requests[request.requestId].text, "release live");
  assert.equal(send("live", "web", "success").write, null);
  assert.equal(send("retry", "web", "success").write.requests[0].requestId, request.requestId);
});

test("Page Space libraries (norn 1 lib) support pub opaque type, content-hash pinning, and 3-way upgrade diff", () => {
  const pageBody = `# Review workflow

\`\`\`norn 1 lib Review
pub opaque type ticket = { id: string }
pub let make = (id: string): ticket => { id: id }
pub let idOf = (t: ticket): string => t.id
\`\`\`

\`\`\`norn 1 run triage
needs Review
let t = Review.make("T-100")
ask(@alice, "Handle " ++ Review.idOf(t), ~by=4h)->wait
\`\`\`
`;
  assert.deepEqual(nornLibBlocks(pageBody).map(b => [b.name, b.edition, b.problem]), [["Review", "1", undefined]]);
  assert.deepEqual(nornProgramProblems(pageBody), []);

  const libs = pageSpaceLibraries(pageBody);
  const runSource = `needs Review\nlet t = Review.make("T-100")\nask(@alice, "Handle " ++ Review.idOf(t), ~by=4h)->wait`;
  const prog = makeProgram(runSource, { libraries: libs });
  const first = prog.step();
  assert.equal(first.write.requests.length, 1);
  // Subsequent pass without passing `options.libraries` still works via `ledger.pinnedLibraries`!
  const second = prog.step(
    { requestId: first.write.requests[0].requestId, epoch: 0, reply: { typed: "Done" } },
    undefined,
    {},
  );
  assert.equal(second.result.status, "completed");

  // Content-hash pinning & 3-way upgrade diff detect library upgrade and require explicit adoption.
  const pin1 = pinNornProgram(runSource, libs);
  assert.ok(!("refusal" in pin1));
  assert.ok(pin1.libraries.Review);
  const upgradedLib = `pub opaque type ticket = { id: string }\npub let make = (id: string): ticket => { id: id }\npub let idOf = (t: ticket): string => "ITEM-" ++ t.id`;
  const diff = diffNornProgramUpgrade(
    { source: runSource, libraries: libs },
    { source: runSource, libraries: { Review: upgradedLib } },
  );
  assert.ok(!("refusal" in diff));
  assert.equal(diff.requiresExplicitAdoption, true);
  assert.equal(diff.interfaces.find(i => i.library === "Review")?.change, "NONE");
});

test("read-only previewNornEdit and verifyNornLedgerMigration preserve legacy request IDs and epochs", () => {
  const before = `open Std\nevery(1d)->forEach(_ => run(@auto, "Check", ~by=1h)->wait)`;
  const after = `open Std\nevery(12h)->forEach(_ => run(@auto, "Check", ~by=1h)->wait)`;

  const ledger = emptyLedger(0);
  const checkedBefore = checkNornProgram(before);
  assert.ok(!("refusal" in checkedBefore));
  evaluate(checkedBefore.code, ledger, 0);
  const p1 = evaluate(checkedBefore.code, ledger, 86_400_000);
  settle(ledger, p1.opened[0].id, "@auto", { tag: "Answered", value: { type: "record", fields: { text: text("ok") } } }, 86_400_000 + 1000);
  evaluate(checkedBefore.code, ledger, 86_400_000 + 1000);

  const preview = previewNornEdit(before, after, ledger, 86_400_000 + 2000);
  assert.ok(!("refusal" in preview));
  assert.equal(preview.opened.length, 0);
  assert.equal(preview.loops[0].status, "rescheduled");

  // Legacy v1 ledger migration verification (read-only, preserves original request ID and epoch).
  const legacySrc = `ask(@alice, "Approve release?", ~by=1d)->wait`;
  const v1 = emptyLedger(0, { identityScheme: 1 });
  const checkedLegacy = checkNornProgram(legacySrc);
  assert.ok(!("refusal" in checkedLegacy));
  const legacyOpen = evaluate(checkedLegacy.code, v1, 0).opened[0];
  const verified = verifyNornLedgerMigration(legacySrc, v1, 100, [
    { kind: "reply", requestId: legacyOpen.id, holder: "@alice", reply: { tag: "Answered", value: text("yes") }, at: 200 },
  ]);
  assert.ok(!("refusal" in verified));
  assert.equal(verified.migration.ok, true);
  assert.equal(verified.report?.ok, true);
  assert.equal(v1.identityScheme, 1, "verifyNornLedgerMigration must never mutate the input ledger");
});

test("connector event manifests declare typed Norn Events kinds and fields for connected apps", () => {
  const github = nornConnectorEventSpecs("github");
  const gmail = nornConnectorEventSpecs("gmail");
  const gcp = nornConnectorEventSpecs("gcp");
  const webhook = nornConnectorEventSpecs("webhook");
  const cloudflare = nornConnectorEventSpecs("cloudflare");
  const sentry = nornConnectorEventSpecs("sentry");
  const asc = nornConnectorEventSpecs("appstoreconnect");
  assert.ok(github.some(e => e.kind === "issues.opened" && e.fields.some(f => f.name === "number")));
  assert.ok(github.some(e => e.kind === "workflow_run.completed" && e.fields.some(f => f.name === "conclusion")));
  assert.ok(gmail.some(e => e.kind === "message.received" && e.fields.some(f => f.name === "messageId")));
  assert.ok(gcp.some(e => e.kind === "fired" && e.fields.some(f => f.name === "summary")));
  assert.ok(gcp.some(e => e.kind === "resolved" && e.fields.some(f => f.name === "summary")));
  assert.ok(webhook.some(e => e.kind === "delivery" && e.fields.some(f => f.name === "summary")));
  assert.ok(cloudflare.some(e => e.kind === "fired" && e.fields.some(f => f.name === "summary")));
  assert.ok(cloudflare.some(e => e.kind === "resolved" && e.fields.some(f => f.name === "summary")));
  assert.ok(sentry.some(e => e.kind === "issue.created" && e.fields.some(f => f.name === "summary")));
  assert.ok(sentry.some(e => e.kind === "issue.regressed" && e.fields.some(f => f.name === "summary")));
  assert.ok(sentry.some(e => e.kind === "issue.resolved" && e.fields.some(f => f.name === "summary")));
  assert.ok(sentry.some(e => e.kind === "alert" && e.fields.some(f => f.name === "summary")));
  assert.ok(asc.some(e => e.kind === "feedback" && e.fields.some(f => f.name === "feedbackId") && e.fields.some(f => f.name === "feedbackKind")));
  assert.ok(asc.some(e => e.kind === "version" && e.fields.some(f => f.name === "next")));
  assert.ok(asc.some(e => e.kind === "build" && e.fields.some(f => f.name === "next")));
  assert.ok(asc.some(e => e.kind === "beta" && e.fields.some(f => f.name === "next")));

  const gcpSource = `
    open Std
    type alert = { summary: string }
    let fired: Events.kind<alert> = Events.kind("gcp", "fired")
    let resolved: Events.kind<alert> = Events.kind("gcp", "resolved")
    Events.events(fired, ~source="gcp:xmatrix-hk-edge")
      ->or(Events.events(resolved, ~source="gcp:xmatrix-hk-edge"))
      ->forEach(~each=Latest, ev => {
        let msg = switch ev { | First(e) => e.data.summary | Second(e) => e.data.summary }
        ignore(run(@auto, "handle " ++ msg, ~by=1h)->wait)
      })
  `;
  const checkedGcp = checkNornProgram(gcpSource);
  assert.ok(!("refusal" in checkedGcp), "refusal" in checkedGcp ? checkedGcp.refusal : "");
  const gcpProg = makeProgram(gcpSource);
  const waits = gcpProg.step().write.waits;
  assert.equal(waits.filter(eventsStream("gcp", "fired", "gcp:xmatrix-hk-edge")).length, 1);
  assert.equal(waits.filter(eventsStream("gcp", "resolved", "gcp:xmatrix-hk-edge")).length, 1);

  // Generic Webhook delivery compiles, matches its source, dispatches once, and deduplicates redeliveries.
  const webhookSource = `
    open Std
    type delivery = { summary: string }
    let delivered: Events.kind<delivery> = Events.kind("webhook", "delivery")
    Events.events(delivered, ~source="webhook:channel-perf")
      ->forEach(~each=Queue, ev =>
        ignore(run(@auto, "triage " ++ ev.data.summary, ~by=1h)->wait))
  `;
  const checkedWebhook = checkNornProgram(webhookSource);
  assert.ok(!("refusal" in checkedWebhook), "refusal" in checkedWebhook ? checkedWebhook.refusal : "");
  const webhookProg = makeProgram(webhookSource);
  const webhookWaits = webhookProg.step().write.waits;
  const webhookStreams = webhookWaits.filter(eventsStream("webhook", "delivery", "webhook:channel-perf"));
  assert.equal(webhookStreams.length, 1);
  assert.equal(webhookWaits.filter(eventsStream("webhook", "delivery", "webhook:other")).length, 0);
  const deliveryEvent = {
    id: "wh-1",
    streams: webhookStreams,
    what: "channel-perf: regression on beta",
    cloudEvent: {
      app: "webhook",
      kind: "delivery",
      source: "webhook:channel-perf",
      id: "perf-alert-2026-12-19",
      data: { type: "record", fields: { summary: text("channel-perf: regression on beta") } },
    },
  };
  const whFirst = webhookProg.step(undefined, deliveryEvent);
  assert.equal(whFirst.write.requests.length, 1);
  assert.equal(webhookProg.state.ledger.requests[whFirst.write.requests[0].requestId].text, "triage channel-perf: regression on beta");
  const whDup = webhookProg.step(undefined, deliveryEvent);
  assert.equal(whDup.write, null);

  // Cloudflare fired/resolved alerts compile and match their alert source.
  const cfSource = `
    open Std
    type alert = { summary: string }
    let fired: Events.kind<alert> = Events.kind("cloudflare", "fired")
    let resolved: Events.kind<alert> = Events.kind("cloudflare", "resolved")
    Events.events(fired, ~source="cloudflare:workers_observability_real_time_issue")
      ->or(Events.events(resolved, ~source="cloudflare:workers_observability_real_time_issue"))
      ->forEach(~each=Latest, ev => {
        let msg = switch ev { | First(e) => e.data.summary | Second(e) => e.data.summary }
        ignore(run(@auto, "cf " ++ msg, ~by=1h)->wait)
      })
  `;
  const checkedCf = checkNornProgram(cfSource);
  assert.ok(!("refusal" in checkedCf), "refusal" in checkedCf ? checkedCf.refusal : "");
  const cfWaits = makeProgram(cfSource).step().write.waits;
  assert.equal(cfWaits.filter(eventsStream("cloudflare", "fired", "cloudflare:workers_observability_real_time_issue")).length, 1);
  assert.equal(cfWaits.filter(eventsStream("cloudflare", "resolved", "cloudflare:workers_observability_real_time_issue")).length, 1);
});

test("AppStoreConnect built-in library drives real-time AI fixes from TestFlight crash reports and filters out screenshots", () => {
  const source = `
    AppStoreConnect.testflightCrash("sh.xmatrix.app")
      ->forEach(~each=Queue, report =>
        run(@auto, "Fix TestFlight crash " ++ report.feedbackId ++ " on build " ++ report.build ++ " (" ++ report.device ++ "): " ++ report.comment, ~by=4h)->wait)
  `;
  const prog = makeProgram(source);
  const streams = prog.step().write.waits.filter(eventsStream("appstoreconnect", "feedback", "appstoreconnect:sh.xmatrix.app"));
  assert.equal(streams.length, 1);

  const feedbackOccurrence = (id, feedbackKind, feedbackId, comment) => ({
    id,
    streams,
    what: `sh.xmatrix.app: TestFlight ${feedbackKind}`,
    cloudEvent: {
      app: "appstoreconnect",
      kind: "feedback",
      source: "appstoreconnect:sh.xmatrix.app",
      id: `appstoreconnect:${id}`,
      data: {
        type: "record",
        fields: {
          summary: text(`sh.xmatrix.app: TestFlight ${feedbackKind}`),
          feedbackKind: text(feedbackKind),
          feedbackId: text(feedbackId),
          app: text("sh.xmatrix.app"),
          build: text("48842105188"),
          device: text("iPhone18,4"),
          os: text("IOS 27.2.1"),
          comment: text(comment),
        },
      },
    },
  });

  // Screenshot feedback is ignored by testflightCrash -> 0 dispatches.
  const shotStep = prog.step(undefined, feedbackOccurrence("evt-shot-1", "screenshot", "shot-1", "Layout shift"));
  assert.equal(shotStep.write.requests.length, 0);

  // Crash report dispatches @auto immediately with exact feedbackId, build, device, and comment.
  const crashEvent = feedbackOccurrence("evt-crash-1", "crash", "AMzLqmV7_D7FitD4WeCZSH4", "Crash when opening notification");
  const crashStep = prog.step(undefined, crashEvent);
  assert.equal(crashStep.write.requests.length, 1);
  assert.equal(
    prog.state.ledger.requests[crashStep.write.requests[0].requestId].text,
    "Fix TestFlight crash AMzLqmV7_D7FitD4WeCZSH4 on build 48842105188 (iPhone18,4): Crash when opening notification",
  );

  // Redelivery with same CloudEvent id is deduplicated.
  assert.equal(prog.step(undefined, crashEvent).write, null);
});

test("cross-page Space libraries resolve transitively in dependency order, isolate broken unrelated libs, and detect collisions or cycles", () => {
  const pageLoops = `# Loops\n\n\`\`\`norn 1 lib Loops\nneeds Products\npub let promptFor = (p: Products.item): string => "Check " ++ Products.label(p)\n\`\`\`\n`;
  const pageProducts = `# Products\n\n\`\`\`norn 1 lib Products\npub type item = { name: string }\npub let label = (p: item): string => p.name\n\`\`\`\n`;
  const pageBrokenDraft = `# Scratch\n\n\`\`\`norn 1 lib BrokenDraft\npub let oops = (\n\`\`\`\n`;
  // Intentionally place Loops before Products to prove topological ordering.
  const catalog = collectSpaceLibraries([
    { pageId: "p-loops", body: pageLoops },
    { pageId: "p-products", body: pageProducts },
    { pageId: "p-draft", body: pageBrokenDraft },
  ]);
  assert.deepEqual(Object.keys(catalog.problems), []);

  const progSource = `needs Loops\nneeds Products\nask(@alice, Loops.promptFor({ name: "xMatrix" }), ~by=1d)->wait`;
  const resolved = resolveProgramLibraries(progSource, catalog.libraries, catalog.problems);
  assert.ok(!("refusal" in resolved));
  assert.deepEqual(resolved.order, ["Products", "Loops"]);

  // BrokenDraft on an unrelated page never breaks a program that does not reference it.
  const checked = checkNornProgram(progSource, { libraries: catalog.libraries, libraryProblems: catalog.problems });
  assert.ok(!("refusal" in checked));

  // nornStep pins ONLY the transitively referenced libraries (never BrokenDraft).
  const prog = makeProgram(progSource, { libraries: catalog.libraries });
  const first = prog.step();
  assert.deepEqual(Object.keys(first.write.ledger.pinnedLibraries).sort(), ["Loops", "Products"]);

  // Cross-page duplicate module name is refused when referenced, while unrelated programs still check.
  const dupCatalog = collectSpaceLibraries([
    { pageId: "p-1", body: pageProducts },
    { pageId: "p-2", body: pageProducts },
  ]);
  assert.match(dupCatalog.problems.Products ?? "", /multiple pages.*page:p-1.*page:p-2/u);
  const dupChecked = checkNornProgram(`needs Products\nask(@alice, Products.label({ name: "x" }))->wait`, {
    libraries: dupCatalog.libraries,
    libraryProblems: dupCatalog.problems,
  });
  assert.ok("refusal" in dupChecked);
  assert.match(dupChecked.refusal, /multiple pages/u);
  assert.ok(!("refusal" in checkNornProgram(`ask(@alice, "No lib")->wait`, {
    libraries: dupCatalog.libraries,
    libraryProblems: dupCatalog.problems,
  })));

  // Built-in module shadowing is rejected.
  const shadow = collectSpaceLibraries([{ pageId: "p-shadow", body: `\`\`\`norn 1 lib GitHub\npub let x = 1\n\`\`\`` }]);
  assert.match(shadow.problems.GitHub ?? "", /built-in module GitHub/u);

  // Cyclic library dependencies are refused cleanly.
  const cyclic = resolveProgramLibraries(`needs Alpha\nask(@alice, Alpha.x)->wait`, {
    Alpha: `needs Beta\npub let x = Beta.y`,
    Beta: `needs Alpha\npub let y = Alpha.x`,
  });
  assert.ok("refusal" in cyclic);
  assert.match(cyclic.refusal, /Circular library dependency: Alpha -> Beta -> Alpha/u);
});

function workflowRunEvent(streams, id, { workflow, branch = "main", conclusion = "success" }) {
  return {
    id,
    streams,
    what: `Workflow "${workflow}" completed (${conclusion}) on ${branch}`,
    cloudEvent: {
      app: "github",
      kind: "workflow_run.completed",
      source: "LambdaLabsHQ/xmatrix",
      id,
      data: {
        type: "record",
        fields: {
          workflow: text(workflow),
          conclusion: text(conclusion),
          branch: text(branch),
          defaultBranch: text("main"),
          url: text(`https://github.com/LambdaLabsHQ/xmatrix/actions/runs/${id}`),
        },
      },
    },
  };
}

test("v3 continuation forEach compacts filter-rejected and consumed CloudEvents while preserving buffered arrivals during active rounds", () => {
  const source = `
    open Std
    type workflowRun = { workflow: string, conclusion: string, branch: string, defaultBranch: string, url: string }
    let runs: Events.kind<workflowRun> = Events.kind("github", "workflow_run.completed")
    let stable = Events.events(runs, ~source="LambdaLabsHQ/xmatrix")->filterMap(env =>
      if env.data.conclusion == "success" && String.includes(env.data.workflow, "Production Release xmatrix-v")
         && String.includes(env.data.branch, "-beta.") == false {
        Some(env.data.branch)
      } else {
        None
      })
    every(1d)->or(stable)->forEach(~each=Latest, each =>
      switch each {
      | First(_) => run(@auto, "daily")->wait
      | Second(tag) => run(@auto, "release " ++ tag)->wait
      })
  `;
  const prog = makeProgram(source);
  const init = prog.step();
  const wfStreams = init.write.waits.filter(eventsStream("github", "workflow_run.completed", "LambdaLabsHQ/xmatrix"));
  assert.equal(wfStreams.length, 1);

  // Deliver 25 irrelevant CI runs: every rejected occurrence is compacted immediately.
  for (let i = 1; i <= 25; i++) {
    const step = prog.step(undefined, workflowRunEvent(wfStreams, `run-ci-${i}`, { workflow: "CI", branch: `pr-${i}` }));
    assert.equal(step.write.requests.length, 0);
    assert.equal(prog.state.ledger.occurrences.length, 0);
    assert.equal(prog.state.ledger.occurrenceOffset, i);
  }

  // Redelivering an already-seen rejected event stays deduplicated and performs no write.
  const dup = prog.step(undefined, workflowRunEvent(wfStreams, "run-ci-12", { workflow: "CI", branch: "pr-12" }));
  assert.equal(dup.write, null);
  assert.equal(prog.state.ledger.occurrenceOffset, 25);

  // A matching release event opens a round and compacts itself once consumed by the active round.
  const match1 = prog.step(undefined, workflowRunEvent(wfStreams, "run-rel-1", {
    workflow: "Production Release xmatrix-v4.17.0",
    branch: "xmatrix-v4.17.0",
  }));
  assert.equal(match1.write.requests.length, 1);
  assert.equal(prog.state.ledger.occurrences.length, 0);
  assert.equal(prog.state.ledger.occurrenceOffset, 26);

  // Events arriving while the round is in flight stay buffered (not dropped prematurely).
  prog.step(undefined, workflowRunEvent(wfStreams, "run-ci-26", { workflow: "CI", branch: "pr-26" }));
  prog.step(undefined, workflowRunEvent(wfStreams, "run-rel-2", {
    workflow: "Production Release xmatrix-v4.18.0",
    branch: "xmatrix-v4.18.0",
  }));
  prog.step(undefined, workflowRunEvent(wfStreams, "run-ci-27", { workflow: "CI", branch: "pr-27" }));
  assert.equal(prog.state.ledger.occurrences.length, 3);
  assert.equal(prog.state.ledger.occurrenceOffset, 26);

  // Answering the first round consumes the buffered matching release and compacts all 3 buffered occurrences.
  const firstReq = prog.state.requests[0];
  const afterAnswer = prog.step({ requestId: firstReq.requestId, epoch: firstReq.epoch, reply: { tag: "Answered", value: text("verified") } });
  const openReqs = afterAnswer.write.requests.filter(r => !r.settled);
  assert.equal(openReqs.length, 1);
  assert.match(prog.state.ledger.requests[openReqs[0].requestId].text, /xmatrix-v4\.18\.0/u);
  assert.equal(prog.state.ledger.occurrences.length, 0);
  assert.equal(prog.state.ledger.occurrenceOffset, 29);
});

test("legacy v1 forEach advances stream cursors past filter-rejected CloudEvents and ignores orphaned pre-edit entries during compaction", () => {
  const source = `
    open Std
    type workflowRun = { workflow: string, conclusion: string, branch: string, defaultBranch: string, url: string }
    let runs: Events.kind<workflowRun> = Events.kind("github", "workflow_run.completed")
    let stable = Events.events(runs, ~source="LambdaLabsHQ/xmatrix")->filterMap(env =>
      if env.data.conclusion == "success" && String.includes(env.data.workflow, "Production Release xmatrix-v")
         && String.includes(env.data.branch, "-beta.") == false {
        Some(env.data.branch)
      } else {
        None
      })
    every(1d)->or(stable)->forEach(each =>
      switch each {
      | First(_) => run(@auto, "daily")->wait
      | Second(tag) => run(@auto, "release " ++ tag)->wait
      })
  `;
  const v1Ledger = emptyLedger(1_000, { identityScheme: 1 });
  // Simulate orphaned pre-edit v1 loop/wait entries pinned at `from: 0` (matching production ledgers edited onto Events.events).
  v1Ledger.entries["forEach:orphaned00000000/taken"] = { at: 1_000, value: { from: 0, streams: {} } };
  v1Ledger.entries["wait:orphaned00000000#1/began"] = { at: 1_000, value: { from: 0, streams: {} } };

  const prog = makeProgram(source);
  prog.state.ledger = v1Ledger;
  const init = prog.step();
  const wfStreams = init.write.waits.filter(eventsStream("github", "workflow_run.completed", "LambdaLabsHQ/xmatrix"));
  assert.equal(wfStreams.length, 1);

  for (let i = 1; i <= 20; i++) {
    const res = prog.step(undefined, workflowRunEvent(wfStreams, `v1-ci-${i}`, { workflow: "CI", branch: `pr-${i}` }));
    assert.equal(res.write.requests.length, 0);
    assert.equal(prog.state.ledger.occurrences.length, 0);
    assert.equal(prog.state.ledger.occurrenceOffset, i);
  }

  // Matching event opens a round; a second matching event arriving during the open round is retained until settlement.
  const m1 = prog.step(undefined, workflowRunEvent(wfStreams, "v1-rel-1", {
    workflow: "Production Release xmatrix-v5.0.0",
    branch: "xmatrix-v5.0.0",
  }));
  assert.equal(m1.write.requests.length, 1);
  assert.equal(prog.state.ledger.occurrences.length, 0);
  assert.equal(prog.state.ledger.occurrenceOffset, 21);

  prog.step(undefined, workflowRunEvent(wfStreams, "v1-rel-2", {
    workflow: "Production Release xmatrix-v5.1.0",
    branch: "xmatrix-v5.1.0",
  }));
  assert.equal(prog.state.ledger.occurrences.length, 1);
  assert.equal(prog.state.ledger.occurrenceOffset, 21);

  const req1 = prog.state.requests[0];
  const m2 = prog.step({ requestId: req1.requestId, epoch: req1.epoch, reply: { tag: "Answered", value: text("ok") } });
  const open2 = m2.write.requests.filter(r => !r.settled);
  assert.equal(open2.length, 1);
  assert.match(prog.state.ledger.requests[open2[0].requestId].text, /xmatrix-v5\.1\.0/u);
  assert.equal(prog.state.ledger.occurrences.length, 0);
  assert.equal(prog.state.ledger.occurrenceOffset, 22);
});

test("compactConsumedOccurrences preserves Holds.members, legacy outsideEventId, unconsumed suffixes, and non-committed previews", () => {
  const ledger = emptyLedger(1_000);
  const k = '{"kind":"stream","name":"Events.events"}';
  const holdsKey = '{"kind":"stream","name":"Holds.members"}';
  ledger.occurrences.push(
    { key: k, at: 1, value: text("a") },
    { key: k, at: 2, value: text("b") },
    { key: holdsKey, at: 3, value: text("hold") },
    { key: k, at: 4, value: text("c") },
  );
  // Compacts only up to Holds.members barrier (first 2 items), advancing occurrenceOffset to 2.
  const dropped = compactConsumedOccurrences(ledger, new Map([[k, 4], [holdsKey, 4]]));
  assert.equal(dropped, 2);
  assert.equal(ledger.occurrenceOffset, 2);
  assert.equal(ledger.occurrences.length, 2);
  assert.equal(ledger.occurrences[0].key, holdsKey);

  // Legacy outsideEventId occurrences are never compacted away (preserving legacy dedup).
  const legacy = emptyLedger(1_000);
  legacy.occurrences.push({ key: k, at: 1, value: text("legacy"), outsideEventId: "evt-1" });
  assert.equal(compactConsumedOccurrences(legacy, new Map([[k, 1]])), 0);
  assert.equal(legacy.occurrences.length, 1);
  assert.equal(legacy.occurrenceOffset, undefined);

  // Non-committed evaluate(commit: false) never mutates source occurrences.
  const source = `
    open Std
    type workflowRun = { workflow: string, conclusion: string, branch: string, defaultBranch: string, url: string }
    let runs: Events.kind<workflowRun> = Events.kind("github", "workflow_run.completed")
    Events.events(runs, ~source="LambdaLabsHQ/xmatrix")->filterMap(_ => None)
      ->forEach(_ => ask(@alice, "hi")->wait)
  `;
  const checked = checkNornProgram(source);
  assert.ok(!("refusal" in checked));
  const untouched = emptyLedger(1_000);
  const streamKey = '{"args":[{"args":[{"type":"string","value":"github"},{"type":"string","value":"workflow_run.completed"}],"name":"EventKind","type":"variant"}],"kind":"stream","labels":{"source":{"type":"string","value":"LambdaLabsHQ/xmatrix"}},"name":"Events.events","type":"source"}';
  untouched.occurrences.push({ key: streamKey, at: 1_500, value: text("raw") });
  evaluate(checked.code, untouched, 2_000, { commit: false });
  assert.equal(untouched.occurrences.length, 1);
  assert.equal(untouched.occurrenceOffset, undefined);
});

test("compactNornSeenEvents evicts expired keys and caps retained entries deterministically during nornStep", () => {
  const now = 10 * NORN_SEEN_EVENTS_TTL_MS;
  const ledger = emptyLedger(1_000);
  ledger.seenEvents = {
    "github:workflow_run.completed:repo:old-1": now - NORN_SEEN_EVENTS_TTL_MS - 1,
    "github:workflow_run.completed:repo:edge": now - NORN_SEEN_EVENTS_TTL_MS,
    "github:workflow_run.completed:repo:mid": now - 1_000,
    "github:workflow_run.completed:repo:newest": now,
  };
  const droppedTtl = compactNornSeenEvents(ledger, now, { maxKeys: 2 });
  assert.equal(droppedTtl, 2);
  assert.deepEqual(Object.keys(ledger.seenEvents).sort(), [
    "github:workflow_run.completed:repo:mid",
    "github:workflow_run.completed:repo:newest",
  ]);
  const droppedAll = compactNornSeenEvents(ledger, now + NORN_SEEN_EVENTS_TTL_MS + 1);
  assert.equal(droppedAll, 2);
  assert.equal(ledger.seenEvents, undefined);

  // Verify nornStep compacts stale seenEvents automatically when committing a pass.
  const prog = makeProgram([
    "open Std",
    'let ev = Events.events(Events.kind("github", "workflow_run.completed"), ~source="LambdaLabsHQ/xmatrix")',
    'ev->filterMap(_ => None)->forEach(_ => ask(@alice, "hi")->wait)',
  ].join("\n"));
  const streams = prog.step().write.waits.filter(eventsStream("github", "workflow_run.completed", "LambdaLabsHQ/xmatrix"));
  assert.equal(streams.length, 1);
  prog.state.ledger.seenEvents = {
    "github:workflow_run.completed:LambdaLabsHQ/xmatrix:stale-1": prog.state.nowMs,
    "github:workflow_run.completed:LambdaLabsHQ/xmatrix:stale-2": prog.state.nowMs + 100,
  };
  prog.state.nowMs += NORN_SEEN_EVENTS_TTL_MS + 60_000;
  prog.step(undefined, workflowRunEvent(streams, "fresh-1", { workflow: "CI", branch: "main" }));
  assert.deepEqual(Object.keys(prog.state.ledger.seenEvents ?? {}), [
    "github:workflow_run.completed:LambdaLabsHQ/xmatrix:fresh-1",
  ]);
});
