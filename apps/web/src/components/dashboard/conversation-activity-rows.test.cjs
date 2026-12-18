const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildConversationRows,
  foldSummary,
  formatGitHubRunningElapsed,
  pullRequestRunningCiStartedAt,
  timelineItemWorkflowRun,
  workflowRunEntryStartedAt,
} = require("./conversation-activity-rows.ts");
const {
  PR_SLIP_DEFAULT_VISIBLE_TAIL,
  prSlipCollapsedPrefixCount,
  prSlipTailVisibleRowCount,
} = require("@xmatrix/core-mbt");
const { summarizeConnectorCalls } = require("./connector-calls-fold.ts");

/**
 * A conversation keeps talk whole and reads a stretch of pull request facts
 * as one slip (docs/design/conversation-activity.md §4.1).
 */

let sequence = 0;
function at(minute) {
  return new Date(Date.UTC(2026, 8, 27, 18, minute)).toISOString();
}
function said(sender, body, minute, extra = {}) {
  sequence += 1;
  return { id: `message:m-${sequence}`, messageId: `m-${sequence}`, sequence, body, sentAt: at(minute),
    author: sender.author, senderKind: sender.kind, senderId: sender.id, senderInstanceId: sender.instance,
    ...extra };
}
/** An entry of the retired runtime plan, as the Hub stored it. */
function step(sender, completed, minute, inProgress) {
  return said(sender, completed.map((text) => `✓ ${text}`).join(" · "), minute, {
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: {
      kind: "plan", completed, ...(inProgress ? { inProgress } : {}),
      steps: completed.map((text) => ({ text, status: "completed" })) } },
  });
}
function pullRequest(sender, number, minute) {
  return said(sender, `↗ Opened pull request a/b#${number}`, minute, {
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: {
      kind: "pull_request", repository: "a/b", number, url: `https://github.com/a/b/pull/${number}` } },
  });
}

const claude1 = { author: "claude:1", kind: "agent", id: "agent-claude", instance: "i-1" };
const claude2 = { author: "claude:2", kind: "agent", id: "agent-claude", instance: "i-2" };
const yiming = { author: "Yiming Hu", kind: "user", id: "user:yiming" };

test("a retired plan entry is left out; talk and pull requests keep their place", () => {
  const rows = buildConversationRows([
    said(yiming, "Please build PR 2", 0),
    step(claude1, ["lint", "tsc"], 27),
    step(claude1, ["e2e 191/191"], 28, "Open PR 2"),
    pullRequest(claude1, 3043, 29),
    said(claude1, "The two db failures also fail on main: known baseline.", 29),
  ]);
  assert.equal(rows.length, 3);
  const [, pull, finding] = rows;
  assert.deepEqual(pull.githubSlip.map((entry) => entry.ref),
    [{ repository: "a/b", number: 3043, url: "https://github.com/a/b/pull/3043" }], "a pull request is its own slip");
  assert.deepEqual(foldSummary(pull.folded).segments, ["↗ a/b#3043"]);
  assert.equal(finding.folded, undefined, "a finding is talk and stays whole");
  assert.equal(finding.continuation, true, "a pull request is its opener's message when GitHub said nothing of it");
});

const github = { author: "GitHub", kind: "app", id: "app:github" };
function githubFact(number, minute, fact) {
  // GitHub's following is an activity entry, as the Hub writes it; it is no retired plan.
  const provenance = fact.event === "subscribed" ? { xmatrixProvenance: "activity" } : {};
  return said(github, fact.event, minute, { metadata: { ...provenance, xmatrixGitHubPullRequest: {
    repository: "a/b", number, url: `https://github.com/a/b/pull/${number}`, ...fact } } });
}

test("a stretch of pull request facts is one slip, one entry per pull request; people's words stay whole", () => {
  sequence = 0;
  const rows = buildConversationRows([
    said(claude1, "Cause: no retry after the network drops.", 10),
    pullRequest(claude1, 121, 18),
    githubFact(121, 19, { event: "ci_passed", sha: "3ffa10b" }),
    pullRequest(claude1, 122, 24),
    githubFact(121, 25, { event: "reviewed", actor: "yiming", verdict: "changes requested", words: "Back off." }),
    githubFact(122, 27, { event: "ci_failed", sha: "9c41d2e", failed: [{ name: "web" }], more: 0 }),
    githubFact(121, 29, { event: "merged", title: "Reload on reconnect" }),
  ]);
  assert.deepEqual(rows.map((row) => row.githubSlip
    ? row.githubSlip.map((entry) => `#${entry.ref.number}:${entry.items.length}`).join(" ")
    : row.body), ["Cause: no retry after the network drops.", "#121:2 #122:1", "reviewed", "#122:1 #121:1"]);
  assert.equal(rows[1].id, "pull:message:m-2");
  assert.equal(rows[1].sentAt, at(18), "the slip header carries when the stretch began");
  assert.equal(rows[1].folded.length, 3, "every entry of the stretch is read with it");
  assert.equal(rows[1].author, "GitHub", "a stretch GitHub spoke in is GitHub's message");
  assert.equal(rows[2].continuation, true, "GitHub's messages moments apart read as one turn, like any sender's");
});

test("a pull request is named by the latest title GitHub said, in later stretches too", () => {
  sequence = 0;
  const rows = buildConversationRows([
    pullRequest(claude1, 121, 18),
    githubFact(121, 18, { event: "subscribed", title: "Reload when the network returns" }),
    said(yiming, "Looks right.", 20),
    githubFact(121, 21, { event: "ci_failed", sha: "9c41d2e", failed: [{ name: "web" }], more: 0 }),
    said(yiming, "Rename it?", 22),
    githubFact(121, 23, { event: "closed", title: "Reload on reconnect" }),
  ]);
  const titles = rows.filter((row) => row.githubSlip).map((row) => row.githubSlip[0].title);
  assert.deepEqual(titles, ["Reload when the network returns", "Reload when the network returns", "Reload on reconnect"]);
  sequence = 0;
  const untitled = buildConversationRows([pullRequest(claude1, 7, 18)]);
  assert.equal("title" in untitled[0].githubSlip[0], false, "a pull request GitHub has not named is its number");
});

test("contiguous blocks by the same author drop repeated chrome without chat-room 10-minute windows or retagged headers", () => {
  const first = said(yiming, "one", 0);
  const second = said(yiming, "two", 5);
  const late = said(yiming, "three", 20);
  const [a, b, c] = buildConversationRows([first, second, late]);
  assert.equal(a.continuation, undefined);
  assert.equal(b.continuation, true);
  assert.equal(c.continuation, true, "no 10-minute chat-bubble timeout splits same-author document blocks");
  const branch = (branchName, minute) => said(claude1, "x", minute, { senderGitBranch: branchName });
  const [, changed] = buildConversationRows([branch("main", 0), branch("feat/x", 1)]);
  assert.equal(changed.continuation, true, "branch/model changes live in Collaborators, not retagged chat headers");
  assert.equal(changed.retagged, undefined);
  const [, other] = buildConversationRows([said(claude1, "x", 0), said(claude2, "y", 1)]);
  assert.equal(other.continuation, undefined, "another Instance of the same Agent starts a new author header");
});

test("a message on its way is grouped the way it will be once the server confirms it", () => {
  const first = said(yiming, "first", 0);
  // What the composer adds the moment the reader sends: no id from the server yet.
  const onItsWay = { id: "client:c-1", clientMessageId: "c-1", body: "second", sentAt: at(1),
    author: "Yiming Hu", own: true, senderKind: "user", senderId: "user:yiming", sendStatus: "pending" };
  const [, pending] = buildConversationRows([first, onItsWay]);
  assert.equal(pending.continuation, true, "under the sender's own message, without a second header");
  const [, confirmed] = buildConversationRows([first, { ...onItsWay, messageId: "m-confirmed", sendStatus: undefined }]);
  assert.equal(confirmed.continuation, true, "and the same once confirmed, so the row does not change shape");
  for (const sendStatus of ["unconfirmed", "failed"]) {
    const [, stalled] = buildConversationRows([first, { ...onItsWay, sendStatus }]);
    assert.equal(stalled.continuation, undefined, `${sendStatus}: the header is where the row says so`);
  }
});


test("an outside app source stays visible when the same person switches apps", () => {
  const app = (clientId, name) => ({ metadata: { xmatrixMcpApplication: { clientId, name } } });
  const rows = buildConversationRows([
    said(yiming, "Typed in xMatrix", 0),
    said(yiming, "Sent in Chat", 1, app("chat-client", "Chat")),
    said(yiming, "More in Chat", 2, app("chat-client", "Chat")),
    said(yiming, "Sent in Cursor", 3, app("cursor-client", "Cursor")),
    said(yiming, "Back in xMatrix", 4),
  ]);
  assert.deepEqual(rows.map((row) => Boolean(row.continuation)), [false, false, true, false, false]);
  assert.ok(rows.every((row) => row.senderId === yiming.id), "the application is not another actor");
});

test("a connector receipt is drawn on the command it answers, not as a row of its own", () => {
  const sentry = { author: "Sentry", kind: "app", id: "app:sentry" };
  const receipt = (commandId, minute, extra = {}) => said(sentry,
    "App connector command status:\n- List issues: completed; 2 unresolved issues\n- TypeError in checkout", minute,
    { provenance: "system_fact", replyToMessageId: commandId, ...extra });
  const command = said(yiming, "@sentry:list_issues:nomadcafe is:unresolved", 0);
  const answer = receipt(command.messageId, 1);
  const needsFix = receipt(command.messageId, 2, { metadata: { xmatrixProvenance: "system_fact",
    xmatrixConnectorFixes: [{ providerId: "sentry", actionId: "list_issues", remedy: { kind: "reconnect" } }] } });
  const orphan = receipt("m-not-loaded", 3);
  const after = said(yiming, "thanks", 4);

  const rows = buildConversationRows([command, answer, needsFix, orphan, after]);
  assert.deepEqual(rows.map((row) => row.messageId), [command.messageId, needsFix.messageId, orphan.messageId, after.messageId],
    "a receipt with a fix to make, or whose command is not loaded, keeps its row");
  assert.deepEqual(rows[0].connectorResults, [answer]);

  const edited = buildConversationRows([{ ...command, editedAt: at(2) }, answer]);
  assert.equal(edited.length, 2, "an edited command no longer draws what its original statement returned");
});

test("followed workflow run verdicts and handoffs join GitHub's slip", () => {
  sequence = 0;
  const runUrl = (id) => `https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/${id}`;
  const run = (id, minute, body, extra = {}) => said(github, body, minute, { messageId: `app:github:run:${id}:c-1`, ...extra });
  const handedOff = run(1544, 1,
    `Workflow run [Restore loadCityLabel for single-cafe SSR after #377 (#379) #1544](${runUrl(1544)}) in LambdaLabsHQ/NomadCafe ` +
    `was cancelled; [fix(seo): use loadCityMeta after #377 replaced loadCityLabel (#380) #1545](${runUrl(1545)}) ` +
    "took its place, and this conversation follows it now.");
  const finished = run(1546, 2,
    `Workflow run [Deploy 5a840e2bf410162ca7f91cf8a833af805960effe #1546](${runUrl(1546)}) in LambdaLabsHQ/NomadCafe ` +
    `was cancelled; [Deploy 6507b9f25e46e9571f9d6db6d7c395dc9852aa1c #1547](${runUrl(1547)}) took its place and passed.`);
  const typed = run(1548, 3, "any text", {
    metadata: {
      xmatrixGitHubWorkflowRun: {
        kind: "handed_off",
        repository: "LambdaLabsHQ/NomadCafe",
        run: { name: "Release", number: 1548, url: runUrl(1548) },
        replacedBy: { name: "Release", number: 1549, url: runUrl(1549) },
      },
    },
  });

  assert.deepEqual(timelineItemWorkflowRun(handedOff), {
    kind: "handed_off",
    repository: "LambdaLabsHQ/NomadCafe",
    run: { name: "Restore loadCityLabel for single-cafe SSR after #377 (#379)", number: 1544, url: runUrl(1544) },
    replacedBy: { name: "fix(seo): use loadCityMeta after #377 replaced loadCityLabel (#380)", number: 1545, url: runUrl(1545) },
  });
  assert.deepEqual(timelineItemWorkflowRun(finished), {
    kind: "replaced_and_completed",
    repository: "LambdaLabsHQ/NomadCafe",
    run: { name: "Deploy 5a840e2", number: 1546, url: runUrl(1546) },
    replacedBy: { name: "Deploy 6507b9f", number: 1547, url: runUrl(1547) },
    verdict: "passed",
  });
  assert.deepEqual(timelineItemWorkflowRun(typed), {
    kind: "handed_off",
    repository: "LambdaLabsHQ/NomadCafe",
    run: { name: "Release", number: 1548, url: runUrl(1548) },
    replacedBy: { name: "Release", number: 1549, url: runUrl(1549) },
  });

  const rows = buildConversationRows([
    githubFact(379, 0, { event: "ci_passed", sha: "3ffa10b" }),
    handedOff,
    finished,
    typed,
  ]);
  assert.equal(rows.length, 1, "handoffs fold into the same GitHub slip as PR facts");
  assert.equal(rows[0].githubSlip.filter((entry) => entry.kind === "workflow_run").length, 3);
});

test("a GitHub slip orders pull requests and workflow runs chronologically by each entry's latest event", () => {
  sequence = 0;
  const runUrl = (id) => `https://github.com/LambdaLabsHQ/xmatrix/actions/runs/${id}`;
  const run = (id, minute) => said(github, `Workflow run [Production Release beta.31 hub #${id}](${runUrl(id)}) in LambdaLabsHQ/xmatrix passed.`, minute, {
    messageId: `app:github:run:${id}:c-1`,
    metadata: {
      xmatrixGitHubWorkflowRun: {
        kind: "completed",
        repository: "LambdaLabsHQ/xmatrix",
        run: { name: "Production Release beta.31 hub", number: id, url: runUrl(id) },
        verdict: "passed",
      },
    },
  });

  // Exact scenario where a workflow run completes between two PRs: 3:15 -> 3:18 -> 3:19.
  const interleavedRun = buildConversationRows([
    githubFact(2368, 15, { event: "ci_passed", sha: "aaa1111" }),
    run(1971, 18),
    pullRequest(claude1, 2370, 19),
    githubFact(2370, 19, { event: "subscribed", title: "List sent marked replies" }),
  ]);
  assert.equal(interleavedRun.length, 1);
  assert.equal(interleavedRun[0].sentAt, at(15), "header time is when the stretch began, not the newest entry");
  assert.deepEqual(
    interleavedRun[0].githubSlip.map((entry) => entry.kind === "pull_request"
      ? `pr:#${entry.ref.number}@${entry.items[entry.items.length - 1].sentAt}`
      : `run:${entry.item.messageId}@${entry.item.sentAt}`),
    [
      `pr:#2368@${at(15)}`,
      `run:app:github:run:1971:c-1@${at(18)}`,
      `pr:#2370@${at(19)}`,
    ],
  );

  // Interleaved updates across two PRs: #121 moves below #122 once #121 receives a later event.
  const interleavedPrs = buildConversationRows([
    githubFact(121, 23, { event: "ci_failed", sha: "9c41d2e", failed: [{ name: "web" }], more: 0 }),
    pullRequest(claude1, 122, 24),
    githubFact(121, 25, { event: "ci_passed", sha: "7d02a1c" }),
    githubFact(121, 26, { event: "merged", title: "Reload on reconnect" }),
  ]);
  assert.equal(interleavedPrs.length, 1);
  assert.equal(interleavedPrs[0].sentAt, at(23), "header time stays at the stretch start");
  assert.deepEqual(
    interleavedPrs[0].githubSlip.map((entry) => `#${entry.ref.number}@${entry.items[entry.items.length - 1].sentAt}`),
    [`#122@${at(24)}`, `#121@${at(26)}`],
  );
});

test("execution work traces attach as block-level proof terms to their causal output block and never split GitHub slips", () => {
  const worked = said(claude1, "Worked for 38s · 2 actions", 3, {
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: {
      kind: "work", startedAt: at(2), endedAt: at(3),
      steps: [{ tool: "Read", detail: "agent-work-dock.tsx", at: at(2) }, { tool: "Bash", at: at(3) }] } },
  });
  const rows = buildConversationRows([worked, said(claude1, "Done: the dock is slimmer.", 3)]);
  assert.deepEqual(rows.map((row) => row.body), ["Done: the dock is slimmer."]);
  assert.equal(rows[0].attachedWorkTraces.length, 1, "finished work attaches to the output block it produced");
  assert.equal(rows[0].attachedWorkTraces[0].messageId, worked.messageId);

  // Host-less timeline: standalone work trace stays visible without dropping data.
  const loneWork = buildConversationRows([worked]);
  assert.equal(loneWork.length, 1);
  assert.equal(loneWork[0].messageId, worked.messageId);
  assert.equal(loneWork[0].continuation, true);
});

test("in-progress work traces attach to the same-actor reply or trigger host without breaking continuation", () => {
  const spoke = said(claude1, "On it.", 3);
  const replying = said(claude1, "", 3, { writing: true });
  const working = said(claude1, "", 3, {
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        inProgress: true,
        startedAt: "2026-12-03T20:00:00.000Z",
        endedAt: "2026-12-03T20:00:10.000Z",
        steps: [],
      },
    },
  });
  const afterWork = said(claude1, "Done.", 3);
  const rows = buildConversationRows([spoke, replying, working, afterWork]);
  assert.equal(rows.length, 3);
  assert.equal(rows[1].continuation, true, "a reply being written continues its sender's message");
  assert.equal(rows[2].body, "Done.");
  assert.equal(rows[2].attachedWorkTraces.length, 1, "in-progress work attaches to its same-actor output block");
  assert.equal(rows[2].attachedWorkTraces[0].messageId, working.messageId);

  // When nothing follows an unrelated human prompt yet, an Agent's unanchored work does NOT
  // falsely attach as provenance onto the human's block; consecutive same-actor unanchored
  // traces fold into a single compact work row instead of stacking vertically.
  const trigger = said(yiming, "Investigate CI", 1);
  const pendingRows = buildConversationRows([trigger, working]);
  assert.equal(pendingRows.length, 2);
  assert.equal(pendingRows[0].messageId, trigger.messageId);
  assert.equal(pendingRows[0].attachedWorkTraces, undefined);
  assert.equal(pendingRows[1].messageId, working.messageId);
});

test("explicit subjectBlockId or same-actor legacy anchor routes multi-turn work back to the edited block across intervening PR slips", () => {
  sequence = 0;
  const spec = said(claude1, "Progress block #13 (edited in place across 5 turns)", 0);
  const pr1 = pullRequest(claude1, 2749, 1);
  const pr1Merged = githubFact(2749, 1, { event: "status", state: "merged", title: "Wave A" });
  const daniel = said(yiming, "What is the status?", 6);
  const makeTurn = (min, extra = {}) => said(claude1, `Worked for ${min}s`, min, {
    ...extra,
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: at(min),
        endedAt: at(min + 1),
        steps: [{ tool: "Bash", detail: `check-${min}`, at: at(min) }],
      },
    },
  });

  // 5 turns emitted after intervening PRs, anchored via legacy afterMessageId to claude1's own block #13
  const turns = [2, 3, 4, 5, 6].map((m) => makeTurn(m, { afterMessageId: spec.messageId }));
  const rows = buildConversationRows([spec, pr1, pr1Merged, ...turns, daniel]);
  assert.equal(rows.length, 3, "spec block + GitHub slip + Daniel's question; zero standalone work rows");
  assert.equal(rows[0].messageId, spec.messageId);
  assert.equal(rows[0].attachedWorkTraces.length, 5, "all 5 turns attach back to #13 instead of misattaching to PR slip or Daniel");
  assert.equal(rows[1].attachedWorkTraces, undefined, "GitHub slip is not polluted with #13's edits");
  assert.equal(rows[2].attachedWorkTraces, undefined, "Daniel's block is never polluted");

  // 5 unanchored legacy work rows after an unrelated human message fold into 1 row, never 5 stacked rows.
  const unanchoredTurns = [10, 11, 12, 13, 14].map((m) => makeTurn(m));
  const unanchoredRows = buildConversationRows([daniel, ...unanchoredTurns]);
  assert.equal(unanchoredRows.length, 2, "human message + 1 folded work row (never 5 stacked rows)");
  assert.equal(unanchoredRows[0].attachedWorkTraces, undefined);
  assert.equal(unanchoredRows[1].foldedWorkTraces.length, 5);
});

test("Trace Non-Interference: interleaved work traces never split a GitHub PR slip and folding always keeps the newest bottom entries visible", () => {
  sequence = 0;
  const spec = said(claude1, "CI target: ~1 minute.", 0);
  const w1 = said(claude1, "Worked for 57m", 1, {
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", startedAt: at(0), endedAt: at(57), steps: [] } },
  });
  const w2 = said(claude1, "Worked for 42s", 2, {
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", startedAt: at(57), endedAt: at(58), steps: [] } },
  });
  const w3 = said(claude1, "Worked for 17s", 5, {
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", startedAt: at(58), endedAt: at(59), steps: [] } },
  });

  const rows = buildConversationRows([
    spec,
    w1,
    w2,
    pullRequest(claude1, 2721, 3),
    githubFact(2721, 3, { event: "status", state: "merged", title: "Wave 18" }),
    pullRequest(claude1, 2724, 4),
    githubFact(2724, 4, { event: "status", state: "merged", title: "Wave 19" }),
    w3,
    pullRequest(claude1, 2725, 6),
    githubFact(2725, 6, { event: "status", state: "merged", title: "Wave 20" }),
    pullRequest(claude1, 2727, 7),
    githubFact(2727, 7, { event: "status", state: "merged", title: "Wave 21" }),
    pullRequest(claude1, 2732, 8),
    githubFact(2732, 8, { event: "status", state: "ci_running", title: "Wave 22" }),
  ]);

  assert.equal(rows.length, 2, "spec prose + ONE unified GitHub slip; zero standalone work rows");
  assert.equal(rows[0].messageId, spec.messageId);
  assert.equal(rows[1].githubSlip.length, 5, "all 5 PRs stay in ONE slip despite interleaved work traces");
  assert.equal(rows[1].attachedWorkTraces.length, 3, "all 3 work traces attach to the fact slip as proof terms");

  const entries = rows[1].githubSlip;
  const collapsedCount = prSlipCollapsedPrefixCount(entries.length);
  assert.equal(PR_SLIP_DEFAULT_VISIBLE_TAIL, 2);
  assert.equal(collapsedCount, 3, "older 3 entries fold at top while newest 2 remain visible at bottom");
  assert.deepEqual(entries.slice(0, collapsedCount).map((entry) => entry.ref.number), [2721, 2724, 2725]);
  assert.deepEqual(entries.slice(collapsedCount).map((entry) => entry.ref.number), [2727, 2732]);
  assert.equal(prSlipTailVisibleRowCount(entries.length, PR_SLIP_DEFAULT_VISIBLE_TAIL, false), 3, "1 collapsed top summary + 2 newest PRs");
  assert.equal(prSlipTailVisibleRowCount(entries.length, PR_SLIP_DEFAULT_VISIBLE_TAIL, true), 5, "expanded shows all 5");

  // Below threshold (<= 3 entries): never collapses a lone older entry, and preserves chronological order
  // even when an older commit failed before a newer commit passed.
  assert.equal(prSlipCollapsedPrefixCount(0), 0);
  assert.equal(prSlipCollapsedPrefixCount(1), 0);
  assert.equal(prSlipCollapsedPrefixCount(2), 0);
  assert.equal(prSlipCollapsedPrefixCount(3), 0);
  assert.equal(prSlipCollapsedPrefixCount(4), 2);
  assert.equal(prSlipTailVisibleRowCount(3, 2, false), 3);
  assert.equal(prSlipTailVisibleRowCount(4, 2, false), 3);
});

test("recorded read-only connector calls attach as block proof terms while non-read-only calls fold cleanly and fixes stay visible", () => {
  sequence = 0;
  const play = { author: "Google Play Console", kind: "app", id: "app:googleplay" };
  const gmail = { author: "Gmail", kind: "app", id: "app:gmail" };
  const receipt = (app, commandId, minute, line, extra = {}) => said(app, `App connector command status:\n- ${line}`, minute, {
    provenance: "system_fact",
    replyToMessageId: commandId,
    ...extra,
  });

  const intro = said(claude1, "Checking Play Console and Gmail now.", 0);
  const c1 = said(claude1, "@googleplay:list_apps:*", 1, { metadata: { xmatrixConnectorResultVisibility: "public" } });
  const r1 = receipt(play, c1.messageId, 1, "List apps: completed; 3 apps");
  const c2 = said(claude1, "@googleplay:store_reports:sh.xmatrix.app kind=list", 1, { metadata: { xmatrixConnectorResultVisibility: "public" } });
  const r2 = receipt(play, c2.messageId, 1, "Store reports: failed; Set reportsBucket");
  const c3 = said(claude1, "@gmail:search:* pubsite_prod", 2, { metadata: { xmatrixConnectorResultVisibility: "public" } });
  const r3 = receipt(gmail, c3.messageId, 2, "Search mail: completed; 1 message");
  const c4 = said(claude1, "@gmail:read:1a22e067b22ece5a", 2, { metadata: { xmatrixConnectorResultVisibility: "private" } });
  const r4 = receipt(gmail, c4.messageId, 2, "Read mail: completed; Result: [hidden — private call].");
  const outro = said(claude1, "Found the bucket and installs report.", 3);

  const rows = buildConversationRows([intro, c1, r1, c2, r2, c3, r3, c4, r4, outro]);
  assert.equal(rows.length, 2, "recorded read-only connector calls attach to the output block as proof terms");
  const [, tail] = rows;
  assert.equal(tail.messageId, outro.messageId);
  assert.equal(tail.attachedConnectorTraces.length, 4);
  assert.deepEqual(tail.attachedConnectorTraces.map((item) => item.messageId), [c1.messageId, c2.messageId, c3.messageId, c4.messageId]);
  assert.deepEqual(tail.attachedConnectorTraces[0].connectorResults, [r1]);

  const multiSummary = summarizeConnectorCalls(tail.attachedConnectorTraces);
  assert.equal(multiSummary.total, 4);
  assert.equal(multiSummary.completed, 3);
  assert.equal(multiSummary.failed, 1);
  assert.equal(multiSummary.privateCount, 1);
  assert.equal(multiSummary.statusKind, "alert");
  assert.equal(multiSummary.statusLabel, "1 failed");
  assert.equal(multiSummary.detailLabel, "Google Play Console, Gmail");

  // Host-less timeline of recorded read-only calls falls back cleanly to a folded group.
  const singleProvider = buildConversationRows([c1, r1, { ...c2, messageId: "m-ok-2", id: "message:m-ok-2" }, receipt(play, "m-ok-2", 1, "Store reports: completed; ok")]);
  assert.equal(singleProvider.length, 1);
  const singleSummary = summarizeConnectorCalls(singleProvider[0].connectorCalls);
  assert.equal(singleSummary.statusKind, "settled");
  assert.equal(singleSummary.statusLabel, "Done");
  assert.equal(singleSummary.detailLabel, "Google Play Console · list_apps, store_reports");

  // Pending call keeps attention status.
  const pendingSummary = summarizeConnectorCalls([
    { ...c1, connectorResults: [r1] },
    { ...c3, connectorResults: undefined },
  ]);
  assert.equal(pendingSummary.statusKind, "attention");
  assert.equal(pendingSummary.statusLabel, "1 running");

  // A lone host-less recorded read-only connector call still folds into a default-collapsed 1-call row.
  const lone = buildConversationRows([c1, r1]);
  assert.equal(lone.length, 1);
  assert.equal(lone[0].id, `connector-calls:${c1.id}`);
  assert.equal(lone[0].connectorCalls?.length, 1);
  assert.equal(lone[0].connectorCalls?.[0]?.messageId, c1.messageId);

  // A lone explicit (non-read-only) connector command stays unmerged.
  const loneExplicit = buildConversationRows([said(claude2, "@gmail:search:* foo", 1)]);
  assert.equal(loneExplicit.length, 1);
  assert.equal(loneExplicit[0].connectorCalls, undefined);

  // Different senders do not merge into one group or misattribute traces across Agents.
  const otherSender = buildConversationRows([c1, r1, said(claude2, "@gmail:search:* foo", 1)]);
  assert.equal(otherSender.length, 2, "claude1's read-only call never misattaches to claude2's block");
  assert.equal(otherSender[0].connectorCalls?.length, 1, "claude1's unanchored read-only call stays folded");
  assert.equal(otherSender[1].attachedConnectorTraces, undefined);

  // Invisible work traces and interleaved parallel Agent instances never fragment an unanchored
  // read-only connector fold or spill lone calls unfolded into the document.
  const workStep = said(claude1, "Worked for 5s · 1 action", 2, {
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: at(1),
        endedAt: at(2),
        steps: [{ tool: "Bash", detail: "xmatrix call", at: at(2) }],
      },
    },
  });
  const c1b = said(claude1, "@googleplay:store_reports:sh.xmatrix.app kind=list", 3, {
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const c2a = said(claude2, "@gmail:search:* alpha", 3, {
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const c1c = said(claude1, "@gmail:search:* beta", 4, {
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const c2b = said(claude2, "@gmail:search:* gamma", 4, {
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const interleaved = buildConversationRows([c1, r1, workStep, c1b, c2a, c1c, c2b]);
  const interleavedConnectorRows = interleaved.filter((row) => row.connectorCalls?.length);
  assert.equal(interleavedConnectorRows.length, 2, "one folded connector row per parallel Agent instance");
  assert.deepEqual(
    interleavedConnectorRows[0].connectorCalls.map((item) => item.messageId),
    [c1.messageId, c1b.messageId, c1c.messageId],
    "work traces and another Agent's calls never split claude1's unanchored read-only calls",
  );
  assert.deepEqual(
    interleavedConnectorRows[1].connectorCalls.map((item) => item.messageId),
    [c2a.messageId, c2b.messageId],
    "interleaved parallel calls from claude2 group cleanly into claude2's own fold row",
  );
  assert.equal(
    interleaved.filter((row) => !row.connectorCalls?.length && row.metadata?.xmatrixActivity?.kind !== "work").length,
    0,
    "zero lone read-only calls spill unfolded into the timeline",
  );

  // A command with a standalone fix receipt stays unmerged next to its SettingsCard.
  const cFix = said(claude1, "@googleplay:store_reports:sh.xmatrix.app kind=list", 2);
  const rFix = receipt(play, cFix.messageId, 2, "Store reports: failed; Reconnect", {
    metadata: { xmatrixProvenance: "system_fact", xmatrixConnectorFixes: [{ providerId: "googleplay", actionId: "store_reports", remedy: { kind: "reconnect" } }] },
  });
  const withFix = buildConversationRows([c1, r1, cFix, rFix]);
  assert.equal(withFix.length, 2, "cFix + rFix stay visible; read-only c1 attaches to cFix");
  assert.equal(withFix[0].messageId, cFix.messageId);
  assert.equal(withFix[0].attachedConnectorTraces.length, 1);
  assert.equal(withFix[1].messageId, rFix.messageId);

  // A multi-line connector command with prose stays whole and is not folded.
  const withProse = buildConversationRows([
    said(yiming, "@github:comment:a/b#1\nLooks good to me, merging soon.", 1),
    said(yiming, "@github:comment:a/b#2\nSecond comment with details.", 2),
  ]);
  assert.equal(withProse.length, 2);
  assert.equal(withProse[0].connectorCalls, undefined);
  assert.equal(withProse[1].connectorCalls, undefined);
});

test("connector receipts owned directly by the invocation block render without a separate app message and deduplicate legacy receipts", () => {
  const gmail = { author: "Gmail", kind: "app", id: "app:gmail" };
  const owned = {
    id: "system:owned-cmd-1:gmail",
    appId: "gmail",
    appName: "Gmail",
    body: "App connector command status:\n- Gmail read: completed; Result: [hidden — private call].",
    at: at(3),
    privateOwnerUserId: "user:owner",
    fixes: [{ providerId: "gmail", actionId: "read", remedy: { kind: "reconnect" } }],
  };
  const cmd = said(yiming, "@gmail:read:abc", 3, {
    messageId: "owned-cmd-1",
    ownedConnectorReceipts: [owned],
  });
  const legacyDup = said(gmail, "App connector command status:\n- Gmail read: completed; Result: [hidden — private call].", 3, {
    messageId: "system:owned-cmd-1:gmail",
    provenance: "system_fact",
    replyToMessageId: "owned-cmd-1",
  });
  const rows = buildConversationRows([cmd, legacyDup]);
  assert.equal(rows.length, 1, "owned receipt + duplicate legacy receipt produce a single invocation row");
  assert.equal(rows[0].connectorResults.length, 1);
  assert.equal(rows[0].connectorResults[0].messageId, "system:owned-cmd-1:gmail");
  assert.equal(rows[0].connectorResults[0].metadata.xmatrixPrivateConnectorResultOwner, "user:owner");
  assert.equal(rows[0].connectorResults[0].metadata.xmatrixConnectorFixes.length, 1);
});

test("buildConversationRows absorbs same-channel norn request cards onto their source norn run block while keeping standalone norn-ask cards", () => {
  const nornCardMeta = (ref, text) => ({
    nornRequest: {
      ref,
      verb: "confirm",
      holder: "@Daniel",
      holderUserId: "user-daniel",
      text,
      options: ["Yes", "No"],
    },
  });
  const sourceProgram = said(yiming, "```norn 1 run demo\nlet ok = confirm(@Daniel, \"Ship?\") -> wait?\nAnswered(ok)\n```", 1, {
    messageId: "msg-norn-prog-1",
  });
  const ownedCard = said(yiming, "@Daniel Ship?", 2, {
    messageId: "norn:ref1:0",
    replyToMessageId: "msg-norn-prog-1",
    metadata: nornCardMeta("ref1", "Ship?"),
  });
  const standaloneAskCard = said(yiming, "@Daniel Standalone question?", 3, {
    messageId: "norn:ref2:0",
    replyToMessageId: "norn-ask:standalone-1",
    metadata: nornCardMeta("ref2", "Standalone question?"),
  });
  const rows = buildConversationRows([sourceProgram, ownedCard, standaloneAskCard]);
  assert.equal(rows.length, 2, "owned norn card folds into its norn run source while standalone norn-ask card stays top-level");
  assert.equal(rows[0].messageId, "msg-norn-prog-1");
  assert.equal(rows[0].ownedNornCards?.length, 1);
  assert.equal(rows[0].ownedNornCards?.[0]?.messageId, "norn:ref1:0");
  assert.equal(rows[1].messageId, "norn:ref2:0");
});

test("consecutive turn_stalled notices fold into a single status row per instance or legacy stretch", () => {
  sequence = 0;
  const xmatrix = { id: "user:xmatrix", name: "xMatrix", kind: "user" };
  const makeStalled = (min, extraMeta = {}) => said(xmatrix, "This agent may be stuck", min, {
    provenance: "system_fact",
    metadata: {
      xmatrixProvenance: "system_fact",
      xmatrixSystemNotice: true,
      source: "turn_stalled",
      ...extraMeta,
    },
  });

  // Three legacy stalled notices without address/minutes fold into one row keeping the latest entry.
  const s1 = makeStalled(1, { instanceId: "ch-1:3" });
  const s2 = makeStalled(2, { instanceId: "ch-1:3" });
  const s3 = makeStalled(3, { instanceId: "ch-1:3" });
  const otherInstance = makeStalled(4, { instanceId: "ch-1:4", address: "@codex:4", stalledMinutes: 5 });
  const prose = said(yiming, "Checking status", 5);
  const legacy1 = makeStalled(6);
  const legacy2 = makeStalled(7);

  const rows = buildConversationRows([s1, s2, s3, otherInstance, prose, legacy1, legacy2]);
  assert.equal(rows.length, 4, "3 same-instance stalled + 1 other-instance stalled + 1 prose + 2 legacy stalled => 4 rows");
  assert.equal(rows[0].messageId, s3.messageId, "keeps the newest stalled notice as the primary row");
  assert.equal(rows[0].foldedStalledNotices?.length, 3);
  assert.deepEqual(rows[0].folded?.map((item) => item.messageId), [s1.messageId, s2.messageId, s3.messageId]);
  assert.equal(rows[1].messageId, otherInstance.messageId, "different instance stays separate");
  assert.equal(rows[1].foldedStalledNotices, undefined);
  assert.equal(rows[2].messageId, prose.messageId, "prose interrupts and stays whole");
  assert.equal(rows[3].messageId, legacy2.messageId, "legacy notices without instanceId fold together");
  assert.equal(rows[3].foldedStalledNotices?.length, 2);
});

test("declarative inline absorption folds referenced GitHub workflow-run/PR facts and settled connector write groups into the citing prose block while keeping replied/pending rows standalone", () => {
  sequence = 0;
  const agent = { id: "agent:antigravity", author: "antigravity:1", kind: "agent", instance: "ch-1:1" };
  const appStore = { id: "app:appstoreconnect", author: "App Store Connect", kind: "app" };
  const runUrl = "https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/48809696646";
  const ascUrl = "https://appstoreconnect.apple.com/apps/6798056938/distribution";

  const summary = said(
    agent,
    [
      "**iOS 1.0.7 已提交审核**：",
      `- 正式送审包：[iOS TestFlight #62](${runUrl})`,
      `- 待完成：查看 [App Store Connect](${ascUrl})`,
    ].join("\n"),
    1,
    { messageId: "m-summary" },
  );
  const runFact = said(
    github,
    `[iOS TestFlight #62](${runUrl})（LambdaLabsHQ/NomadCafe）· 已通过`,
    2,
    {
      messageId: "app:github:run:48809696646:ch-1",
      provenance: "system_fact",
      metadata: {
        xmatrixProvenance: "system_fact",
        xmatrixGitHubWorkflowRun: {
          kind: "completed",
          repository: "LambdaLabsHQ/NomadCafe",
          run: { name: "iOS TestFlight", number: 62, url: runUrl },
          verdict: "passed",
        },
      },
    },
  );
  const cmd1 = said(agent, "@appstoreconnect:create_version:com.madebyrobot.nomadcafe 1.0.7", 3, { messageId: "c-1" });
  const cmd2 = said(agent, "@appstoreconnect:submit:com.madebyrobot.nomadcafe 1.0.7", 4, { messageId: "c-2" });
  const rec1 = said(
    appStore,
    `App connector command status:\n- App Store Connect create_version: completed; Created 1.0.7. — ${ascUrl}.`,
    5,
    { messageId: "system:c-1:appstoreconnect", replyToMessageId: "c-1", provenance: "system_fact", metadata: { xmatrixProvenance: "system_fact" } },
  );
  const rec2 = said(
    appStore,
    `App connector command status:\n- App Store Connect submit: completed; Submitted 1.0.7. — ${ascUrl}.`,
    6,
    { messageId: "system:c-2:appstoreconnect", replyToMessageId: "c-2", provenance: "system_fact", metadata: { xmatrixProvenance: "system_fact" } },
  );

  const rows = buildConversationRows([summary, runFact, cmd1, cmd2, rec1, rec2]);
  assert.equal(rows.length, 1, "referenced run fact and receipt-URL-matched settled connector group absorb into the prose block");
  assert.equal(rows[0].messageId, "m-summary");
  assert.equal(rows[0].ownedGitHubSlips?.length, 1);
  assert.equal(rows[0].ownedConnectorGroups?.length, 1);
  assert.equal(rows[0].ownedConnectorGroups?.[0]?.connectorCalls?.length, 2);

  // If a human replies directly on the GitHub run fact, it must NOT be absorbed.
  const humanReply = said(yiming, "Checking this run", 7, { parentMessageId: "app:github:run:48809696646:ch-1" });
  const rowsWithReply = buildConversationRows([summary, runFact, humanReply]);
  assert.equal(rowsWithReply.length, 3, "replied-to GitHub fact stays standalone");
  assert.equal(rowsWithReply[0].ownedGitHubSlips, undefined);
});

test("contiguous duplicate app fact events coalesce by entity key keeping highest monotonic rank", () => {
  const rel11Pre = said(
    github,
    "GitHub release xMatrix v5.0.5-beta.11 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): prereleased ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-11)).",
    1,
    { messageId: "app:github:d11-pre:c-1", sequence: 11 },
  );
  const rel11Cre = said(
    github,
    "GitHub release xMatrix v5.0.5-beta.11 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): created ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-11)).",
    2,
    { messageId: "app:github:d11-cre:c-1", sequence: 12 },
  );
  const rel11Pub = said(
    github,
    "GitHub release xMatrix v5.0.5-beta.11 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): published ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.11)).",
    3,
    { messageId: "app:github:d11-pub:c-1", sequence: 13 },
  );
  // Out-of-order beta.13: created -> published -> prereleased. Published must still win!
  const rel13Cre = said(
    github,
    "GitHub release xMatrix v5.0.5-beta.13 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): created ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-13)).",
    4,
    { messageId: "app:github:d13-cre:c-1", sequence: 14 },
  );
  const rel13Pub = said(
    github,
    "GitHub release xMatrix v5.0.5-beta.13 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): published ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.13)).",
    5,
    { messageId: "app:github:d13-pub:c-1", sequence: 15 },
  );
  const rel13Pre = said(
    github,
    "GitHub release xMatrix v5.0.5-beta.13 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): prereleased ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-13)).",
    6,
    { messageId: "app:github:d13-pre:c-1", sequence: 16 },
  );

  const rows = buildConversationRows([rel11Pre, rel11Cre, rel11Pub, rel13Cre, rel13Pub, rel13Pre]);
  assert.equal(rows.length, 2, "6 release transition deliveries collapse into 2 release rows");
  assert.equal(rows[0].messageId, "app:github:d11-pub:c-1");
  assert.equal(rows[0].sequence, 13);
  assert.equal(rows[0].folded?.length, 3);
  assert.equal(rows[1].messageId, "app:github:d13-pub:c-1", "out-of-order prereleased never overrides published");
  assert.equal(rows[1].sequence, 16);
  assert.equal(rows[1].folded?.length, 3);
});

test("running GitHub workflow and PR CI elapsed helpers prefer explicit startedAt and fall back cleanly", () => {
  const item = { sentAt: "2026-12-12T20:50:00Z", editedAt: "2026-12-12T20:58:00Z" };
  assert.equal(
    workflowRunEntryStartedAt({ startedAt: "2026-12-12T20:59:10Z" }, item, 2),
    "2026-12-12T20:59:10Z",
  );
  assert.equal(
    workflowRunEntryStartedAt({}, item, 1),
    "2026-12-12T20:50:00Z",
    "single-run legacy block falls back to sentAt",
  );
  assert.equal(
    workflowRunEntryStartedAt({}, item, 2),
    "2026-12-12T20:58:00Z",
    "multi-run legacy block falls back to editedAt before sentAt",
  );
  assert.equal(
    pullRequestRunningCiStartedAt({ startedAt: "2026-12-12T20:59:30Z" }, item),
    "2026-12-12T20:59:30Z",
  );
  assert.equal(
    pullRequestRunningCiStartedAt({}, item),
    "2026-12-12T20:58:00Z",
  );

  const nowMs = Date.parse("2026-12-12T21:03:25Z");
  assert.equal(formatGitHubRunningElapsed("2026-12-12T21:03:10Z", nowMs), "15s");
  assert.equal(formatGitHubRunningElapsed("2026-12-12T20:59:10Z", nowMs), "4m 15s");
  assert.equal(formatGitHubRunningElapsed("2026-12-12T19:58:25Z", nowMs), "1h 5m");
  assert.equal(formatGitHubRunningElapsed("2026-12-12T21:03:30Z", nowMs), "0s", "future clock skew clamps to 0s");
  assert.equal(formatGitHubRunningElapsed("not-a-date", nowMs), undefined);
  assert.equal(formatGitHubRunningElapsed(undefined, nowMs), undefined);
});

function systemProblem(sender, body, metadata) {
  return said(sender, body, 1, { provenance: "system_fact",
    metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, ...metadata } });
}

function failedTurn(sender, number, quota = false) {
  return systemProblem(sender, "Request refused\nFailure reference: " + number, { xmatrixTurnFailure: true,
    xmatrixFailureEvidence: { version: 1, category: "provider", ...(quota ? { usageLimit: {} } : {}) } });
}

test("repeated model failures and their retry offers occupy one row across unrelated speech", () => {
  const events = [1, 2, 3, 4].flatMap(n => {
    const failure = failedTurn(claude1, n, true);
    return [failure, systemProblem(yiming, "Retry", { kind: "xmatrix.quota-retry-offer",
      sourceMessageId: failure.messageId, xmatrixQuotaRetryId: String(n).repeat(64) })];
  });
  const other = said(claude2, "Still working", 1);
  const rows = buildConversationRows([...events.slice(0, 2), other, ...events.slice(2)]);
  assert.deepEqual(rows.map(row => row.id), [events[0].id, other.id]);
  assert.equal(rows[0].problem?.count, 4);
  assert.equal(rows[0].problem?.latest.body, "Request refused\nFailure reference: 4");
  assert.equal(rows[0].problem?.retry?.metadata.xmatrixQuotaRetryId, "4".repeat(64));
  assert.deepEqual(rows[0].folded.map(row => row.id), events.map(row => row.id));
  assert.equal(buildConversationRows([events[1]])[0].id, events[1].id, "an unloaded source leaves its offer usable");
});

test("independent Instances, real recovery and new error types start separate problems", () => {
  const a = failedTurn(claude1, 1), b = failedTurn(claude2, 2), again = failedTurn(claude1, 3);
  const recovered = said(claude1, "Fixed", 2), later = failedTurn(claude1, 4);
  const limited = failedTurn(claude1, 5, true);
  const rows = buildConversationRows([a, b, again, recovered, later, limited]);
  assert.deepEqual(rows.map(row => row.id), [a.id, b.id, recovered.id, later.id, limited.id]);
  assert.equal(rows[0].problem.count, 2);
});

test("startup failures across Runs and rejected launches fold by target, preserving other actionable notices", () => {
  const start = (id, n) => systemProblem(yiming, "Failed " + n, { source: "machine_run_failure",
    runId: id + "#" + n, machineId: "host", failureCode: "startup_failed" });
  const reject = (sourceMention, n) => systemProblem(yiming, "Refused", { kind: "xmatrix.launch-rejection.v1",
    sourceMention, sourceMessageId: "msg-" + n, code: "registration_launch_changed" });
  const rows = buildConversationRows([start("i-1", 1), start("i-1", 2), start("i-2", 1),
    reject("@a", 1), reject("@b", 2), reject("@a", 3)]);
  assert.deepEqual(rows.map(row => row.problem?.count ?? 1), [2, 1, 2, 1]);
  assert.equal(rows[2].problem.latest.metadata.sourceMessageId, "msg-3");
  const orphan = systemProblem(yiming, "Unknown", { source: "machine_run_failure", failureCode: "startup_failed" });
  assert.equal(buildConversationRows([orphan, { ...orphan, id: "b", messageId: "b" }]).length, 2);
});

test("independent refused summons keep their own actions under one target, across unrelated talk", () => {
  const rejected = (target, source, extra) => systemProblem(yiming, "Failed", {
    sourceMention: target, sourceMessageId: source, kind: "xmatrix.machine-offline.v1",
    offline: [{ machineId: "laptop" }], ...extra,
  });
  const a = rejected("@test", "first"), b = rejected("@test", "second");
  const different = rejected("@test", "third", { offline: [{ machineId: "desktop" }] });
  const unrelated = said(claude2, "Working", 1, { senderMention: "other:1" });
  const answer = said(claude1, "Started", 1, { senderMention: "test:2" });
  const latest = rejected("@test", "last");
  const rows = buildConversationRows([a, unrelated, b, answer, latest, different]);
  assert.deepEqual(rows.map(r => r.id), [a.id, unrelated.id, answer.id, latest.id, different.id]);
  assert.deepEqual(rows[0].folded.map(m => m.metadata.sourceMessageId), ["first", "second"]);
  const signIn = { kind: "xmatrix.harness-signed-out.v1",
    signedOut: { harness: "codex", program: "Codex", machineId: "laptop" } };
  assert.equal(buildConversationRows([rejected("@test", "a", signIn), rejected("@test", "b", signIn)])[0].problem.count, 2);
  const quota = { kind: "xmatrix.quota-retry-offer", xmatrixQuotaRetryId: "a".repeat(64) };
  assert.equal(buildConversationRows([rejected("@test", "a", quota), rejected("@test", "b", quota)])[0].problem.count, 2);
});

test("distinct causes, untrusted notices and quoted failures stay independently addressable", () => {
  const a = failedTurn(claude1, 1), b = failedTurn(claude1, 2);
  const different = { ...b, body: "A new problem" };
  assert.equal(buildConversationRows([a, different]).length, 2);
  assert.equal(buildConversationRows([a, { ...b, senderModelId: "other" }]).length, 2);
  assert.equal(buildConversationRows([a, { ...b, metadata: { ...b.metadata, xmatrixSystemNotice: false } }]).length, 2);
  assert.equal(buildConversationRows([a, b, said(yiming, "Investigate", 2, { replyToMessageId: b.messageId })]).length, 3);
  const projected = buildConversationRows([{ ...a, problemUpdate: { count: 3 } }, b]);
  assert.equal(projected[0].problem.count, 4);
});

test("historical GitHub failure alerts are absorbed when authoritative PR or workflow blocks exist", () => {
  const pr3619Id = "app:github:pr:lambdalabshq/xmatrix#3619:ch-1";
  const pr3623Id = "app:github:pr:lambdalabshq/xmatrix#3623:ch-1";
  const commitId = "app:github:commit:lambdalabshq/xmatrix@abc1234:ch-1";
  const pr3619 = said(github, "[LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) · 已合并", 1, {
    messageId: pr3619Id,
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "LambdaLabsHQ/xmatrix", number: 3619,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3619",
        event: "status", state: "merged", latestCi: { sha: "5d18b97", state: "passed" },
      },
    },
  });
  const pr3623 = said(github, "[LambdaLabsHQ/xmatrix#3623](https://github.com/LambdaLabsHQ/xmatrix/pull/3623) · CI 失败", 2, {
    messageId: pr3623Id,
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "LambdaLabsHQ/xmatrix", number: 3623,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3623",
        event: "status", state: "ci_failed",
        latestCi: { sha: "6cbd8ed", state: "failed", failed: [{ name: "ci" }] },
      },
    },
  });
  const commitBlock = said(github, "Commit `abc1234` · 通过", 3, {
    messageId: commitId,
    metadata: {
      xmatrixGitHubWorkflowRun: {
        kind: "group", repository: "LambdaLabsHQ/xmatrix", commitSha: "abc1234", state: "passed",
        runs: [{ runId: 901, name: "ci", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/901", status: "passed" }],
      },
    },
  });
  const eventCardMeta = { xmatrixEventCard: { version: 1, providerId: "github", providerLabel: "GitHub", title: "CI failed", tone: "bad" } };
  const alert3619a = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) at bac806f: ci.", 4, {
    messageId: "app:github:alert:ci:bac806f:3619:ch-1", replyToMessageId: pr3619Id, metadata: eventCardMeta,
  });
  const alert3619b = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) at 2baafee: ci.", 5, {
    messageId: "app:github:alert:ci:2baafee:3619:ch-1", metadata: eventCardMeta, // dropped replyToMessageId fallback
  });
  const alert3623 = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3623](https://github.com/LambdaLabsHQ/xmatrix/pull/3623) at 6cbd8ed: ci.", 6, {
    messageId: "app:github:alert:ci:6cbd8ed:3623:ch-1", replyToMessageId: pr3623Id, metadata: eventCardMeta,
  });
  const prose = said(claude1, "Looking at the checks now.", 7);
  const lateAlert3619 = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) at 3475bfe: ci.", 8, {
    messageId: "app:github:alert:ci:3475bfe:3619:ch-1", replyToMessageId: pr3619Id, metadata: eventCardMeta,
  });
  const runAlert = said(github, "Workflow run [ci #12](https://github.com/LambdaLabsHQ/xmatrix/actions/runs/901) in LambdaLabsHQ/xmatrix failed.", 9, {
    messageId: "app:github:alert:run:901:a1:ch-1", metadata: eventCardMeta,
  });

  const rows = buildConversationRows([pr3619, pr3623, commitBlock, alert3619a, alert3619b, alert3623, prose, lateAlert3619, runAlert]);
  assert.equal(rows.length, 2, "all redundant failure alerts are absorbed into silence alongside authoritative blocks");
  assert.equal(rows[0].githubSlip.length, 3);
  assert.equal(rows[1].body, "Looking at the checks now.");
});

test("orphan historical GitHub failure alerts dedupe per PR/run and fold into PullRequestSlip while preserving anchored alerts", () => {
  const eventCardMeta = { xmatrixEventCard: { version: 1, providerId: "github", providerLabel: "GitHub", title: "CI failed", tone: "bad" } };
  const older3619 = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) at bac806f: ci.", 1, {
    messageId: "app:github:alert:ci:bac806f:3619:ch-1", metadata: eventCardMeta,
  });
  const newer3619 = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) at 3475bfe: [hub (packages)](https://github.com/LambdaLabsHQ/xmatrix/runs/2), node-tests (static), and 2 more.", 2, {
    messageId: "app:github:alert:ci:3475bfe:3619:ch-1", metadata: eventCardMeta,
  });
  const runA1 = said(github, "Workflow run [Release #5](https://github.com/LambdaLabsHQ/xmatrix/actions/runs/905) in LambdaLabsHQ/xmatrix failed.", 3, {
    messageId: "app:github:alert:run:905:a1:ch-1", metadata: eventCardMeta,
  });
  const runA2 = said(github, "Workflow run [Release #5](https://github.com/LambdaLabsHQ/xmatrix/actions/runs/905) in LambdaLabsHQ/xmatrix timed_out.", 4, {
    messageId: "app:github:alert:run:905:a2:ch-1", metadata: eventCardMeta,
  });
  const reacted = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3624](https://github.com/LambdaLabsHQ/xmatrix/pull/3624) at 3aa6150: scan.", 5, {
    messageId: "app:github:alert:ci:3aa6150:3624:ch-1", metadata: eventCardMeta, reactions: [{ emoji: "👀", count: 1 }],
  });
  const replied = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3631](https://github.com/LambdaLabsHQ/xmatrix/pull/3631) at d7c38a7: scan.", 6, {
    messageId: "app:github:alert:ci:d7c38a7:3631:ch-1", metadata: eventCardMeta,
  });
  const humanReply = said(yiming, "Investigating this one", 7, { replyToMessageId: replied.messageId });

  const rows = buildConversationRows([older3619, newer3619, runA1, runA2, reacted, replied, humanReply]);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].githubSlip.length, 2, "unanchored orphan PR and run alerts fold into one slip");
  const prEntry = rows[0].githubSlip[0];
  assert.equal(prEntry.kind, "pull_request");
  assert.equal(prEntry.items.length, 1);
  assert.deepEqual(prEntry.items[0].metadata.xmatrixGitHubPullRequest, {
    repository: "LambdaLabsHQ/xmatrix",
    number: 3619,
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3619",
    event: "ci_failed",
    sha: "3475bfe",
    failed: [
      { name: "hub (packages)", url: "https://github.com/LambdaLabsHQ/xmatrix/runs/2" },
      { name: "node-tests (static)" },
    ],
    more: 2,
  });
  const runEntry = rows[0].githubSlip[1];
  assert.equal(runEntry.kind, "workflow_run");
  assert.equal(runEntry.item.metadata.xmatrixGitHubWorkflowRun.verdict, "timed_out");
  assert.equal(rows[1].messageId, reacted.messageId, "reacted alert stays visible");
  assert.equal(rows[2].messageId, replied.messageId, "replied alert stays visible");
  assert.equal(rows[3].messageId, humanReply.messageId);
});

test("historical GitHub failure alert replyToMessageId does not block inline prose absorption of its PR slip", () => {
  const prId = "app:github:pr:lambdalabshq/xmatrix#3619:ch-1";
  const prose = said(claude1, "Merged https://github.com/LambdaLabsHQ/xmatrix/pull/3619 today.", 1);
  const prBlock = said(github, "[LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) · 已合并", 2, {
    messageId: prId,
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "LambdaLabsHQ/xmatrix", number: 3619,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3619",
        event: "status", state: "merged",
      },
    },
  });
  const alert = said(github, "CI failed on [LambdaLabsHQ/xmatrix#3619](https://github.com/LambdaLabsHQ/xmatrix/pull/3619) at bac806f: ci.", 3, {
    messageId: "app:github:alert:ci:bac806f:3619:ch-1", replyToMessageId: prId,
  });
  const rows = buildConversationRows([prose, prBlock, alert]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ownedGitHubSlips.length, 1);
});
