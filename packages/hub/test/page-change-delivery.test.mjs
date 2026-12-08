import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzePageEditForDelivery,
  formatPageEditUpdateBody,
  pageEditConversationWakePolicy,
  resolvePageEditTargetConversations,
  selectPageEditRestingWakePlan,
} from "../src/page-change-delivery.ts";

test("analyzePageEditForDelivery detects changed sections, added lines, exact mentions, and new-instance summons", () => {
  const previous = [
    "# Architecture",
    "",
    "## Summary",
    "Initial overview.",
    "",
    "## Tasks",
    "- Already asked @codex earlier",
  ].join("\n");

  const next = [
    "# Architecture",
    "",
    "## Summary",
    "Initial overview.",
    "",
    "## Tasks",
    "- Already asked @codex earlier",
    "- @antigravity:2 please check the diff",
    "- @claude machine:test-box model:sonnet review security",
    "- Ignore `@gemini` in inline code",
  ].join("\n");

  const analysis = analyzePageEditForDelivery(previous, next);
  assert.equal(analysis.hasContentChange, true);
  assert.deepEqual(analysis.changedBlockIds, ["tasks"]);
  assert.equal(analysis.addedBroadcastMention, false);
  assert.deepEqual(analysis.addedExactMentions, ["@antigravity:2"]);
  assert.deepEqual(analysis.addedSummons, ["@claude machine:test-box model:sonnet"]);
  assert.ok(analysis.addedLines.some((line) => line.includes("@antigravity:2")));
  assert.ok(analysis.addedLines.some((line) => line.includes("@claude machine:test-box")));

  const formatted = formatPageEditUpdateBody({
    pageId: "page-arch",
    pageTitle: "Architecture",
    revision: 7,
    editorLabel: "Daniel",
    analysis,
  });
  assert.match(formatted, /Page "Architecture" \(page:page-arch#tasks\) updated to r7 by Daniel/u);
  assert.match(formatted, /> - @antigravity:2 please check the diff/u);
});

test("analyzePageEditForDelivery returns empty analysis on unchanged markdown, tracks preamble deletions, and detects @all", () => {
  const unchanged = analyzePageEditForDelivery("# Doc\n\nSame text", "# Doc\n\nSame text");
  assert.deepEqual(unchanged, {
    hasContentChange: false,
    changedBlockIds: [],
    addedLines: [],
    addedExactMentions: [],
    addedBroadcastMention: false,
    addedSummons: [],
  });

  const deletionOnly = analyzePageEditForDelivery("Intro line A\nIntro line B", "Intro line A");
  assert.equal(deletionOnly.hasContentChange, true);
  assert.deepEqual(deletionOnly.addedLines, []);

  const broadcast = analyzePageEditForDelivery("# Doc\n\nDraft", "# Doc\n\nDraft\n\n@all please align");
  assert.equal(broadcast.hasContentChange, true);
  assert.equal(broadcast.addedBroadcastMention, true);
  assert.deepEqual(broadcast.addedExactMentions, []);
});

test("resolvePageEditTargetConversations prioritizes source Flow ahead of linked pages and deduplicates", () => {
  assert.deepEqual(
    resolvePageEditTargetConversations(["flow-host", "  ", "flow-host"], ["flow-a", "flow-host", "flow-b"]),
    ["flow-host", "flow-a", "flow-b"],
  );
  assert.deepEqual(
    resolvePageEditTargetConversations(["flow-host"], []),
    ["flow-host"],
  );
});

test("selectPageEditRestingWakePlan wakes resting Flow agents when no live agent is active", () => {
  const plainEdit = analyzePageEditForDelivery("## Plan\n\nOld text", "## Plan\n\nNew text");
  const restingOlder = {
    id: "flow-1:1",
    agentName: "codex",
    channelInstanceId: "1",
    label: "codex:1",
    status: "offline",
    rest: "sleeping",
    lastSeenAt: "2026-12-08T10:00:00.000Z",
  };
  const restingNewer = {
    id: "flow-1:2",
    agentName: "antigravity",
    channelInstanceId: "2",
    label: "antigravity:2",
    status: "offline",
    rest: "sleeping",
    lastSeenAt: "2026-12-08T12:00:00.000Z",
  };
  const livePeer = {
    id: "flow-1:3",
    agentName: "claude",
    channelInstanceId: "3",
    label: "claude:3",
    status: "idle",
    lastSeenAt: "2026-12-08T13:00:00.000Z",
  };

  // No live agents -> wakes newest resting instance first (falling through only on quota exhaustion).
  assert.deepEqual(selectPageEditRestingWakePlan(plainEdit, [restingOlder, restingNewer]), {
    mode: "targets",
    instanceIds: ["flow-1:2", "flow-1:1"],
    wakeAllTargets: false,
  });

  // Live peer already present -> unmentioned edit wakes live peer only (no resting wake).
  assert.deepEqual(selectPageEditRestingWakePlan(plainEdit, [restingNewer, livePeer]), {
    mode: "none",
  });

  // Explicit @codex:1 targets resting peer even when a live peer exists.
  const targetedEdit = analyzePageEditForDelivery("## Plan\n\nOld", "## Plan\n\n@codex:1 please check");
  assert.deepEqual(selectPageEditRestingWakePlan(targetedEdit, [restingOlder, livePeer]), {
    mode: "targets",
    instanceIds: ["flow-1:1"],
    wakeAllTargets: true,
  });

  // Explicit @all wakes all resting peers.
  const broadcastEdit = analyzePageEditForDelivery("## Plan\n\nOld", "## Plan\n\n@all sync up");
  assert.deepEqual(selectPageEditRestingWakePlan(broadcastEdit, [restingOlder, livePeer]), {
    mode: "all",
  });

  // Newly added new-instance summon launches instead of waking resting peers.
  const summonEdit = analyzePageEditForDelivery("## Plan\n\nOld", "## Plan\n\n@gemini please review");
  assert.deepEqual(selectPageEditRestingWakePlan(summonEdit, [restingNewer]), {
    mode: "none",
  });
});

test("pageEditConversationWakePolicy scopes Flow-embedded wakes to source Flow and keeps cross-Flow live updates passive", () => {
  // Human editing an embedded Memory block inside Flow A actively wakes Flow A (live + resting),
  // while other currently-live linked Flows receive passive non-waking updates only.
  assert.deepEqual(
    pageEditConversationWakePolicy({
      actorKind: "user",
      hasExplicitSourceFlows: true,
      isSourceFlow: true,
      hasExplicitMentionOrBroadcast: false,
      hasAddedSummons: false,
    }),
    { wakeLiveUnmentioned: true, allowRestingWake: true, deliverPassiveUpdateToLive: true },
  );
  assert.deepEqual(
    pageEditConversationWakePolicy({
      actorKind: "user",
      hasExplicitSourceFlows: true,
      isSourceFlow: false,
      hasExplicitMentionOrBroadcast: false,
      hasAddedSummons: false,
    }),
    { wakeLiveUnmentioned: false, allowRestingWake: false, deliverPassiveUpdateToLive: true },
  );

  // Explicit @mention/@all from inside Flow A can still reach resting peers in linked Flow B.
  assert.deepEqual(
    pageEditConversationWakePolicy({
      actorKind: "user",
      hasExplicitSourceFlows: true,
      isSourceFlow: false,
      hasExplicitMentionOrBroadcast: true,
      hasAddedSummons: false,
    }),
    { wakeLiveUnmentioned: false, allowRestingWake: true, deliverPassiveUpdateToLive: true },
  );

  // Standalone full-page Human edit wakes live linked peers, but does NOT wake sleeping historical Flows without @mention.
  assert.deepEqual(
    pageEditConversationWakePolicy({
      actorKind: "user",
      hasExplicitSourceFlows: false,
      isSourceFlow: false,
      hasExplicitMentionOrBroadcast: false,
      hasAddedSummons: false,
    }),
    { wakeLiveUnmentioned: true, allowRestingWake: false, deliverPassiveUpdateToLive: true },
  );

  // Agent-authored Page edits send passive live updates only and NEVER auto-wake peers or resting Agents.
  assert.deepEqual(
    pageEditConversationWakePolicy({
      actorKind: "agent",
      hasExplicitSourceFlows: true,
      isSourceFlow: true,
      hasExplicitMentionOrBroadcast: false,
      hasAddedSummons: false,
    }),
    { wakeLiveUnmentioned: false, allowRestingWake: false, deliverPassiveUpdateToLive: true },
  );
});
