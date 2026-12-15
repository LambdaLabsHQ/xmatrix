import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PageControlError, RegistrationAccessError, type SpaceDreamSnapshotPage } from "@xmatrix/db";
import { runDueSpaceDreams } from "../src/space-dream";
import type { Env } from "../src/types";
import {
  analyzeSpaceDreamEntropy,
  buildSpaceDreamFlowPrompt,
  canManageSpaceDreamRules,
  countActiveDreamAgents,
  evaluateSpaceDreamProposalGuard,
  evaluateSpaceDreamSchedule,
  formatDreamRunMessage,
  isExpectedDreamRegistrationRefusal,
  isTrulyEmptyPageBody,
  mapDreamRegistrationError,
  mergeDeterministicDreamProposals,
  parseSpaceDreamAnswer,
  resolveSpaceDreamRulesPage,
  SPACE_DREAM_BASELINE_PROMPT,
  SPACE_DREAM_MIN_INTERVAL_MS,
  spaceDreamChannelId,
  spaceDreamRequest,
  spaceDreamRulesPageId,
  spaceDreamTreeHash,
  withSpaceDreamRulesPageId,
} from "../src/space-dream-policy";

function makePage(overrides: Partial<SpaceDreamSnapshotPage> = {}): SpaceDreamSnapshotPage {
  return {
    pageId: "p-1",
    parentPageId: null,
    title: "Product Strategy",
    accessMode: "open",
    headRevision: 10,
    updatedAt: "2026-12-08T10:00:00.000Z",
    summary: "Current strategy summary.",
    summaryRevision: 10,
    charLength: 1_200,
    bodyPreview: "# Product Strategy\n\nCurrent strategy body.",
    hasChildren: false,
    governance: false,
    agentSuggestOnly: false,
    canEdit: true,
    spentOneShotPrograms: [],
    ...overrides,
  };
}

describe("space-dream policy & Z3 guardrails", () => {
  it("computes deterministic Memory tree entropy accurately", () => {
    const nowMs = Date.parse("2026-12-09T12:00:00.000Z");
    const pages: SpaceDreamSnapshotPage[] = [
      makePage({ pageId: "bloat-1", title: "Mega Doc", charLength: 42_000 }),
      makePage({ pageId: "empty-1", title: "Untitled", charLength: 2, bodyPreview: "#\n", summary: null }),
      makePage({ pageId: "empty-parent", title: "Folder", charLength: 2, bodyPreview: "# ", hasChildren: true, summary: null }),
      makePage({ pageId: "img-only", title: "![image.png](xmatrix:page-media/abc.png)", charLength: 42, bodyPreview: "![image.png](xmatrix:page-media/abc.png)", summary: "The page contains one image." }),
      makePage({ pageId: "dup-a", title: "ASO Vendors" }),
      makePage({ pageId: "dup-b", title: "aso-vendors!" }),
      makePage({
        pageId: "stale-1",
        title: "Old Migration",
        updatedAt: "2026-11-10T00:00:00.000Z",
        summary: "首轮核对进行中，待 11-15 复核",
      }),
      makePage({
        pageId: "spent-1",
        title: "Company Accounts",
        spentOneShotPrograms: ["check-2026-11-30", "remind-old"],
      }),
    ];

    const entropy = analyzeSpaceDreamEntropy(pages, nowMs);
    assert.deepEqual(entropy.bloatedPageIds, ["bloat-1"]);
    assert.deepEqual(entropy.emptyOrphanPageIds, ["empty-1"]);
    assert.deepEqual(entropy.untitledPageIds, ["empty-1", "img-only"]);
    assert.equal(entropy.duplicateClusters.length, 1);
    assert.deepEqual(entropy.duplicateClusters[0], ["dup-a", "dup-b"]);
    assert.deepEqual(entropy.stalePageIds, ["stale-1"]);
    assert.deepEqual(entropy.spentOneShotByPage.get("spent-1"), ["check-2026-11-30", "remind-old"]);
    assert.equal(entropy.metrics.spentOneShotPrograms, 2);
    assert.equal(entropy.metrics.pageCount, 8);
    assert.equal(isTrulyEmptyPageBody("#   \n  ", 6), true);
    assert.equal(isTrulyEmptyPageBody("![img](https://example.com/a.png)", 33), false);
    assert.equal(isTrulyEmptyPageBody("```norn run a\n```", 17), false);
  });

  it("enforces Z3 schedule decisions for manual and periodic dreams", () => {
    assert.equal(
      evaluateSpaceDreamSchedule({
        pageCount: 0,
        treeChanged: true,
        elapsedSinceLastMs: SPACE_DREAM_MIN_INTERVAL_MS,
        hasInFlight: false,
        manualTrigger: true,
        failedAttempts: 0,
        retryBackoffElapsed: true,
      }),
      "skip_no_pages",
    );

    assert.equal(
      evaluateSpaceDreamSchedule({
        pageCount: 10,
        treeChanged: true,
        elapsedSinceLastMs: SPACE_DREAM_MIN_INTERVAL_MS,
        hasInFlight: true,
        manualTrigger: true,
        failedAttempts: 0,
        retryBackoffElapsed: true,
      }),
      "defer_in_flight",
    );

    assert.equal(
      evaluateSpaceDreamSchedule({
        pageCount: 10,
        treeChanged: false,
        elapsedSinceLastMs: 1_000,
        hasInFlight: false,
        manualTrigger: true,
        failedAttempts: 5,
        retryBackoffElapsed: false,
      }),
      "run_dream",
    );

    assert.equal(
      evaluateSpaceDreamSchedule({
        pageCount: 10,
        treeChanged: false,
        elapsedSinceLastMs: SPACE_DREAM_MIN_INTERVAL_MS * 2,
        hasInFlight: false,
        manualTrigger: false,
        failedAttempts: 0,
        retryBackoffElapsed: true,
      }),
      "skip_up_to_date",
    );

    assert.equal(
      evaluateSpaceDreamSchedule({
        pageCount: 10,
        treeChanged: true,
        elapsedSinceLastMs: 60_000,
        hasInFlight: false,
        manualTrigger: false,
        failedAttempts: 0,
        retryBackoffElapsed: true,
      }),
      "defer_cooldown",
    );

    assert.equal(
      evaluateSpaceDreamSchedule({
        pageCount: 10,
        treeChanged: true,
        elapsedSinceLastMs: SPACE_DREAM_MIN_INTERVAL_MS * 2,
        hasInFlight: false,
        manualTrigger: false,
        failedAttempts: 3,
        retryBackoffElapsed: false,
      }),
      "defer_retry_backoff",
    );

    assert.equal(
      evaluateSpaceDreamSchedule({
        pageCount: 10,
        treeChanged: true,
        elapsedSinceLastMs: SPACE_DREAM_MIN_INTERVAL_MS,
        hasInFlight: false,
        manualTrigger: false,
        failedAttempts: 0,
        retryBackoffElapsed: true,
      }),
      "run_dream",
    );
  });

  it("enforces Z3 proposal apply guardrails for privacy, emptiness, and governance", () => {
    const base = {
      kind: "delete_empty" as const,
      targetCanEdit: true,
      targetIsGovernance: false,
      targetAgentSuggestOnly: false,
      targetIsRestricted: false,
      dreamScopeIsOpen: true,
      targetHasChildren: false,
      targetHasRunningPrograms: false,
      targetIsTrulyEmpty: true,
      parentAccessWidens: false,
    };

    assert.equal(evaluateSpaceDreamProposalGuard(base), "allow_direct_apply");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, targetCanEdit: false }), "block_unauthorized");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, targetIsRestricted: true }), "block_privacy_boundary");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, kind: "reparent_page", parentAccessWidens: true }), "block_privacy_boundary");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, targetIsTrulyEmpty: false }), "block_destructive_precondition");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, targetHasChildren: true }), "block_destructive_precondition");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, targetHasRunningPrograms: true }), "block_destructive_precondition");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, targetIsGovernance: true }), "require_agent_consolidation");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, targetAgentSuggestOnly: true }), "require_agent_consolidation");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, kind: "merge_pages" }), "require_agent_consolidation");
    assert.equal(evaluateSpaceDreamProposalGuard({ ...base, kind: "prune_page" }), "require_agent_consolidation");
  });

  it("strips hallucinated pageIds and merges deterministic empty-orphan cleanups", () => {
    const pages: SpaceDreamSnapshotPage[] = [
      makePage({ pageId: "p-a", title: "Growth" }),
      makePage({ pageId: "p-b", title: "Strategy" }),
      makePage({ pageId: "p-empty", title: "Untitled", charLength: 1, bodyPreview: "#", summary: null }),
    ];
    const valid = new Set(pages.map((p) => p.pageId));
    const raw = JSON.stringify({
      lead: "Found one cross-page WAU discrepancy and one empty page.",
      findings: [
        {
          id: "f1",
          kind: "contradiction",
          severity: "high",
          title: "WAU mismatch",
          detail: "Growth says 5 while Strategy still says 9.",
          pages: ["page:p-a", "p-b", "p-hallucinated"],
        },
        {
          id: "f-bad",
          kind: "stale",
          severity: "low",
          title: "Ghost finding",
          detail: "Only references nonexistent page.",
          pages: ["p-nonexistent"],
        },
      ],
      proposals: [
        {
          id: "p1",
          kind: "resolve_contradiction",
          title: "Sync WAU across Growth and Strategy",
          rationale: "Keep both pages aligned on the Dec 6 reading.",
          targetPageId: "p-b",
          sourcePageIds: ["p-a", "p-hallucinated"],
          agentBrief: "Read p-a and update p-b.",
        },
        {
          id: "p-bad-rename",
          kind: "rename_page",
          title: "Missing suggestedTitle",
          rationale: "Should be rejected.",
          targetPageId: "p-a",
        },
      ],
    });

    const parsed = parseSpaceDreamAnswer(raw, valid);
    assert.ok(parsed);
    assert.equal(parsed.findings.length, 1);
    assert.deepEqual(parsed.findings[0]!.pages, ["p-a", "p-b"]);
    assert.equal(parsed.proposals.length, 1);
    assert.deepEqual(parsed.proposals[0]!.sourcePageIds, ["p-a"]);
    assert.equal(parsed.proposals[0]!.risk, "agent");

    const entropy = analyzeSpaceDreamEntropy(pages, Date.now());
    const merged = mergeDeterministicDreamProposals(parsed, pages, entropy, "zh");
    assert.equal(merged.proposals.length, 2);
    assert.equal(merged.proposals[1]!.kind, "delete_empty");
    assert.equal(merged.proposals[1]!.targetPageId, "p-empty");
  });

  it("parses legacy request IDs and computes deterministic tree hashes", async () => {
    const reqId = "space-dream:sp-1:dr-1:00000000-0000-0000-0000-000000000000";
    assert.deepEqual(spaceDreamRequest(reqId), { spaceId: "sp-1", dreamId: "dr-1" });
    assert.equal(spaceDreamRequest("memory-organizer:ch-1:sp-1:1:r1:00000000-0000-0000-0000-000000000000"), null);

    const h1 = await spaceDreamTreeHash([makePage({ pageId: "a", headRevision: 1 }), makePage({ pageId: "b", headRevision: 2 })]);
    const h2 = await spaceDreamTreeHash([makePage({ pageId: "b", headRevision: 2 }), makePage({ pageId: "a", headRevision: 1 })]);
    const h3 = await spaceDreamTreeHash([makePage({ pageId: "a", headRevision: 2 }), makePage({ pageId: "b", headRevision: 2 })]);
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
  });

  it("derives deterministic reusable Dream Flow channel IDs and counts active agents", async () => {
    const chA1 = await spaceDreamChannelId("space-1");
    const chA2 = await spaceDreamChannelId("space-1");
    const chB = await spaceDreamChannelId("space-2");
    const chEpoch1 = await spaceDreamChannelId("space-1", 1);
    assert.equal(chA1, chA2);
    assert.notEqual(chA1, chB);
    assert.notEqual(chA1, chEpoch1);

    assert.equal(countActiveDreamAgents(undefined), 0);
    assert.equal(countActiveDreamAgents({
      "agent:idle": {
        instances: [{ status: "online", runtimeState: { status: "idle" } }],
      } as never,
    }), 0);
    assert.equal(countActiveDreamAgents({
      "agent:busy": {
        instances: [
          { status: "busy" },
          { status: "offline", rest: "waking" },
          { status: "online", runtimeState: { status: "running" } },
          { status: "online", runtimeState: { status: "idle" } },
        ],
      } as never,
    }), 3);
  });

  it("formats concise Flow run headers and anchored Agent prompts in Space language", () => {
    const zhHeader = formatDreamRunMessage({
      nowIso: "2026-12-11T16:45:12.000Z",
      triggerKind: "manual",
      language: "zh",
      metrics: {
        pageCount: 142,
        totalChars: 500_000,
        bloatedPages: 17,
        emptyOrphanPages: 2,
        untitledPages: 4,
        missingSummaryPages: 0,
        duplicateTitleClusters: 1,
        stalePages: 34,
        spentOneShotPrograms: 6,
      },
    });
    assert.match(zhHeader, /## Memory Dream · 手动整理/);
    assert.match(zhHeader, /@auto\? 正在检查 142 篇公开记忆（17 篇较长、2 篇空白页、4 篇未命名、1 组重名、34 篇待办久未更新、6 个已完成一次性任务）。/);
    assert.doesNotMatch(zhHeader, /树概况|膨胀|停滞待办|restricted|官方基础提示词/);

    const enHeader = formatDreamRunMessage({
      nowIso: "2026-12-11T16:45:12.000Z",
      triggerKind: "scheduled",
      language: "en",
      metrics: {
        pageCount: 12,
        totalChars: 12_000,
        bloatedPages: 0,
        emptyOrphanPages: 1,
        untitledPages: 0,
        missingSummaryPages: 0,
        duplicateTitleClusters: 0,
        stalePages: 0,
        spentOneShotPrograms: 0,
      },
    });
    assert.match(enHeader, /## Memory Dream · Scheduled/);
    assert.match(enHeader, /@auto\? Reviewing 12 public memories \(1 empty\)\./);
    assert.doesNotMatch(enHeader, /Tree snapshot|restricted|Official baseline prompt/);

    const prompt = buildSpaceDreamFlowPrompt({
      dreamMessageId: "space-dream:d-1",
      triggerKind: "manual",
      language: "zh",
      snapshotInput: "<memory-tree>\n- p-1\n</memory-tree>",
    });
    assert.match(prompt, /⟦doc under:space-dream:d-1⟧/);
    assert.match(prompt, /Open the report block early/);
    assert.match(prompt, /本轮实际改动 \/ Changes Applied/);
    assert.match(prompt, /before → after/);
    assert.match(prompt, /Not Yet Applied/);
    assert.match(prompt, /xmatrix page read/);
    assert.match(prompt, /Simplified Chinese/);
    assert.match(prompt, /cannot be edited/i);
    assert.match(prompt, /<memory-tree>/);
    assert.match(prompt, /spent one-shot/);
    assert.match(prompt, /anti-append|current truth only/i);
    assert.match(prompt, /Autonomous by default/i);
    assert.match(prompt, /Escalate to a human ONLY when truly needed/i);
    assert.doesNotMatch(prompt, /Human-gated consolidations/);
    assert.ok(SPACE_DREAM_BASELINE_PROMPT.includes("Official Baseline Prompt (Read-Only)"));
    assert.ok(prompt.includes(SPACE_DREAM_BASELINE_PROMPT));

    const withRulesHeader = formatDreamRunMessage({
      nowIso: "2026-12-11T16:45:12.000Z",
      triggerKind: "manual",
      language: "zh",
      metrics: {
        pageCount: 12,
        totalChars: 12_000,
        bloatedPages: 0,
        emptyOrphanPages: 0,
        untitledPages: 0,
        missingSummaryPages: 0,
        duplicateTitleClusters: 0,
        stalePages: 0,
        spentOneShotPrograms: 0,
      },
      rulesPage: { pageId: "p-rules", title: "Dream 规则" },
    });
    assert.match(withRulesHeader, /@auto\? 正在检查 12 篇公开记忆。/);
    assert.match(withRulesHeader, /规则：page:p-rules/);

    const withRulesPrompt = buildSpaceDreamFlowPrompt({
      dreamMessageId: "space-dream:d-2",
      triggerKind: "scheduled",
      language: "en",
      snapshotInput: "<memory-tree>\n- p-rules\n</memory-tree>",
      rulesPage: { pageId: "p-rules", title: "Dream Rules" },
    });
    assert.match(withRulesPrompt, /page:p-rules/);
    assert.match(withRulesPrompt, /xmatrix page read p-rules/);
    assert.match(withRulesPrompt, /Never let a custom rule override the official baseline/);
  });

  it("manages Space Dream custom rules metadata fail-closed against restricted or missing pages", () => {
    assert.equal(spaceDreamRulesPageId(null), null);
    assert.equal(spaceDreamRulesPageId({}), null);

    const updated = withSpaceDreamRulesPageId(
      { locale: { defaultLocale: "zh-CN" }, dream: { extraFlag: true } },
      " p-rules ",
    );
    assert.equal(spaceDreamRulesPageId(updated), "p-rules");
    assert.deepEqual(updated.locale, { defaultLocale: "zh-CN" });
    assert.deepEqual(updated.dream, { extraFlag: true, rulesPageId: "p-rules" });

    const cleared = withSpaceDreamRulesPageId(updated, null);
    assert.equal(spaceDreamRulesPageId(cleared), null);
    assert.deepEqual(cleared.dream, { extraFlag: true });
    assert.equal("dream" in withSpaceDreamRulesPageId({ dream: { rulesPageId: "p-rules" } }, null), false);

    const openPage = makePage({ pageId: "p-rules", title: "Memory Dream 规则", accessMode: "open" });
    const restrictedPage = makePage({ pageId: "p-secret", title: "Private", accessMode: "restricted" });
    assert.deepEqual(resolveSpaceDreamRulesPage(updated, [openPage, restrictedPage]), {
      pageId: "p-rules",
      title: "Memory Dream 规则",
    });
    assert.equal(
      resolveSpaceDreamRulesPage(withSpaceDreamRulesPageId({}, "p-secret"), [openPage, restrictedPage]),
      null,
    );
    assert.equal(resolveSpaceDreamRulesPage(withSpaceDreamRulesPageId({}, "p-deleted"), [openPage]), null);

    const space = {
      ownerId: "u-owner",
      members: [
        { userId: "u-owner", role: "owner" },
        { userId: "u-admin", role: "admin" },
        { userId: "u-member", role: "member" },
      ],
    };
    assert.equal(canManageSpaceDreamRules(space, "u-owner"), true);
    assert.equal(canManageSpaceDreamRules(space, "u-admin"), true);
    assert.equal(canManageSpaceDreamRules(space, "u-member"), false);
    assert.equal(canManageSpaceDreamRules(space, "u-other"), false);
  });

  it("reuses existing idle/resting Dream Agents, marks header blocks as system_fact to prevent dual wakes, and launches before appending on fresh runs", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const src = fs.readFileSync(path.resolve(import.meta.dirname, "../src/space-dream.ts"), "utf8");
    const reuseIdx = src.indexOf("findReusableChannelInstance(");
    const launchIdx = src.indexOf("await launchConversationAgent(");
    const appendIdx = src.indexOf("const appendResp = await dispatchProductMessageAppend(");
    assert.ok(reuseIdx > 0, "expected Memory Dream to check for a reusable idle/resting instance");
    assert.ok(launchIdx > 0 && appendIdx > 0, "expected both launchConversationAgent and dispatchProductMessageAppend");
    assert.ok(reuseIdx < launchIdx, "findReusableChannelInstance must run before spawning a new Dream Agent");
    assert.ok(launchIdx < appendIdx, "launchConversationAgent must be defined/invoked before dispatchProductMessageAppend");
    assert.match(src, /xmatrixProvenance:\s*"system_fact"/, "header block must be marked system_fact so live peers are not woken");
    assert.match(src, /captureServerErrorDiagnostic\("space_dream\.find_reusable_instance"/, "reusable instance lookup failures must be reported, not silently swallowed");
  });

  it("maps manual Memory Dream registration errors without mislabeling 5xx routing errors or hiding 409 reasons", () => {
    const offline = mapDreamRegistrationError(new RegistrationAccessError("registration_not_available", 409));
    assert.equal(offline.code, "dream_no_machine_available");
    assert.equal(offline.status, 409);
    assert.match(offline.message, /No online Agent Machine/);

    const quota = mapDreamRegistrationError(new RegistrationAccessError("registration_quota_exhausted", 409));
    assert.equal(quota.code, "dream_quota_exhausted");
    assert.equal(quota.status, 409);
    assert.match(quota.message, /quotas are currently exhausted/);

    const routing = mapDreamRegistrationError(new RegistrationAccessError("registration_environment_selection_failed", 503));
    assert.equal(routing.code, "registration_environment_selection_failed");
    assert.equal(routing.status, 503);
  });

  it("treats 4xx registration refusals as expected scheduled skips while preserving 5xx routing faults", () => {
    assert.equal(
      isExpectedDreamRegistrationRefusal(new RegistrationAccessError("registration_daemon_offline", 409)),
      true,
    );
    assert.equal(
      isExpectedDreamRegistrationRefusal(new RegistrationAccessError("registration_quota_exhausted", 409)),
      true,
    );
    assert.equal(
      isExpectedDreamRegistrationRefusal(new RegistrationAccessError("registration_not_found", 404)),
      true,
    );
    assert.equal(
      isExpectedDreamRegistrationRefusal(new RegistrationAccessError("registration_selection_unconfigured", 503)),
      false,
    );
    assert.equal(
      isExpectedDreamRegistrationRefusal(new RegistrationAccessError("registration_environment_selection_failed", 503)),
      false,
    );
    assert.equal(isExpectedDreamRegistrationRefusal(new Error("boom")), false);
  });

  it("runDueSpaceDreams skips offline/quota 4xx registration refusals without throwing AggregateError and still reports 5xx faults", async () => {
    const dispatched: string[] = [];
    const fakeShard = { shardId: "shard-1", database: {} as never };
    const fakeEnv = {} as Env;

    await runDueSpaceDreams(fakeEnv, {
      shards: [fakeShard] as never,
      listDue: async () => [
        { spaceId: "space-offline", readerUserId: "u-1" },
        { spaceId: "space-quota", readerUserId: "u-2" },
        { spaceId: "space-page-err", readerUserId: "u-3" },
        { spaceId: "space-ok", readerUserId: "u-4" },
      ],
      trigger: async (_env, input) => {
        dispatched.push(input.spaceId);
        if (input.spaceId === "space-offline") {
          throw new RegistrationAccessError("registration_daemon_offline", 409, undefined, [{ machineId: "m-1" }]);
        }
        if (input.spaceId === "space-quota") {
          throw new RegistrationAccessError("registration_quota_exhausted", 409);
        }
        if (input.spaceId === "space-page-err") {
          throw new PageControlError("dream_no_machine_available", 409, "No online machine");
        }
        return { started: true, read: {} as never };
      },
    });
    assert.deepEqual(dispatched, ["space-offline", "space-quota", "space-page-err", "space-ok"]);

    await assert.rejects(
      () => runDueSpaceDreams(fakeEnv, {
        shards: [fakeShard] as never,
        listDue: async () => [
          { spaceId: "space-offline", readerUserId: "u-1" },
          { spaceId: "space-503", readerUserId: "u-2" },
        ],
        trigger: async (_env, input) => {
          if (input.spaceId === "space-offline") {
            throw new RegistrationAccessError("registration_daemon_offline", 409);
          }
          throw new RegistrationAccessError("registration_environment_selection_failed", 503);
        },
      }),
      (error: unknown) => {
        assert.ok(error instanceof AggregateError);
        assert.equal(error.message, "Due Space Dreams did not all dispatch");
        assert.equal(error.errors.length, 1);
        assert.ok(error.errors[0] instanceof RegistrationAccessError);
        assert.equal(error.errors[0].status, 503);
        return true;
      },
    );
  });
});
