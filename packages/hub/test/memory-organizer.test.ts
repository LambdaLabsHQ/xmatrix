import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyMemoryOrganizerPageUpdates,
  buildMemoryOrganizerRequestId,
  evaluateMemoryOrganizerCreate,
  evaluateMemoryOrganizerEligibility,
  evaluateMemoryOrganizerWrite,
  flowActivityWindow,
  formatMemoryOrganizerTree,
  formatPageForReconcile,
  isMemoryOrganizerEnabled,
  isMemoryOrganizerExcludedChannel,
  MEMORY_ORGANIZER_COOLDOWN_MS,
  MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
  memoryOrganizerRequest,
  parseMemoryOrganizerAnswer,
  parseMemoryOrganizerReconcileAnswer,
} from "../src/memory-organizer-policy";

describe("Layer-2 Memory Organizer policy and Z3 guardrails", () => {
  it("enforces privacy exposure-widening & governance guardrails", () => {
    const leakAttempt = evaluateMemoryOrganizerWrite({
      flowMode: "closed",
      targetAccessMode: "open",
      targetIsGovernance: false,
      targetAgentSuggestOnly: false,
      targetCanEdit: true,
    });
    assert.equal(leakAttempt.guard, "block_exposure_widening");
    assert.equal(leakAttempt.newPageAccessMode, "restricted");

    const privateToPrivate = evaluateMemoryOrganizerWrite({
      flowMode: "closed",
      targetAccessMode: "restricted",
      targetIsGovernance: false,
      targetAgentSuggestOnly: false,
      targetCanEdit: true,
    });
    assert.equal(privateToPrivate.guard, "allow_direct");
    assert.equal(privateToPrivate.newPageAccessMode, "restricted");

    const govTarget = evaluateMemoryOrganizerWrite({
      flowMode: "open",
      targetAccessMode: "open",
      targetIsGovernance: true,
      targetAgentSuggestOnly: false,
      targetCanEdit: true,
    });
    assert.equal(govTarget.guard, "suggest_only");

    const suggestTarget = evaluateMemoryOrganizerWrite({
      flowMode: "open",
      targetAccessMode: "open",
      targetIsGovernance: false,
      targetAgentSuggestOnly: true,
      targetCanEdit: true,
    });
    assert.equal(suggestTarget.guard, "suggest_only");

    const unauthorized = evaluateMemoryOrganizerWrite({
      flowMode: "open",
      targetAccessMode: "open",
      targetIsGovernance: false,
      targetAgentSuggestOnly: false,
      targetCanEdit: false,
    });
    assert.equal(unauthorized.guard, "block_unauthorized");
  });

  it("enforces watermark, active-agent, editedAt quiet window, and cooldown deferral", () => {
    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 12,
        currentContentRevision: 4,
        lastOrganizedSequence: 12,
        lastOrganizedContentRevision: 4,
        quietElapsedMs: MEMORY_ORGANIZER_QUIET_THRESHOLD_MS + 10_000,
        hasInFlight: false,
      }),
      "skip_already_current",
    );

    // Active agent running inside Flow defers even when message quiet time has elapsed.
    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 15,
        currentContentRevision: 5,
        lastOrganizedSequence: 12,
        lastOrganizedContentRevision: 4,
        quietElapsedMs: MEMORY_ORGANIZER_QUIET_THRESHOLD_MS + 60_000,
        hasInFlight: false,
        hasActiveAgent: true,
      }),
      "defer_active_churn",
    );

    // Live-doc in-place edits reset quiet elapsed time via `flowActivityWindow`.
    const activity = flowActivityWindow([
      { sentAt: "2026-12-11T18:00:00Z", editedAt: "2026-12-11T18:19:30Z" },
    ]);
    const nowMs = Date.parse("2026-12-11T18:20:00Z");
    assert.equal(nowMs - activity.lastActivityAtMs, 30_000);
    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 2,
        currentContentRevision: 9,
        lastOrganizedSequence: 0,
        lastOrganizedContentRevision: 0,
        quietElapsedMs: nowMs - activity.lastActivityAtMs,
        hasInFlight: false,
      }),
      "defer_active_churn",
    );

    // Post-run cooldown blocks rapid repeat runs (such as 3 runs in 17 minutes).
    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 18,
        currentContentRevision: 9,
        lastOrganizedSequence: 15,
        lastOrganizedContentRevision: 5,
        quietElapsedMs: MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
        cooldownElapsedMs: 3 * 60_000,
        hasInFlight: false,
      }),
      "defer_cooldown",
    );

    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 15,
        currentContentRevision: 5,
        lastOrganizedSequence: 12,
        lastOrganizedContentRevision: 4,
        quietElapsedMs: MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
        cooldownElapsedMs: MEMORY_ORGANIZER_COOLDOWN_MS,
        hasInFlight: true,
      }),
      "defer_in_flight",
    );

    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 15,
        currentContentRevision: 5,
        lastOrganizedSequence: 12,
        lastOrganizedContentRevision: 4,
        quietElapsedMs: MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
        cooldownElapsedMs: MEMORY_ORGANIZER_COOLDOWN_MS,
        hasInFlight: false,
        hasActiveAgent: false,
      }),
      "run_organizer",
    );
  });

  it("excludes Space-maintenance meta-Flows such as Memory Dream and Page Import", () => {
    assert.equal(isMemoryOrganizerExcludedChannel({ createdBy: "space-dream" }), true);
    assert.equal(isMemoryOrganizerExcludedChannel({ spaceDreamScope: "open" }), true);
    assert.equal(isMemoryOrganizerExcludedChannel({ createdBy: "page-import" }), true);
    assert.equal(isMemoryOrganizerExcludedChannel({ createdBy: "agent" }), false);
    assert.equal(isMemoryOrganizerExcludedChannel(undefined), false);
  });

  it("routes Phase-1 updates through read-before-write reconcile and parses Phase-2 multi-section answers", () => {
    const skip = parseMemoryOrganizerAnswer('```json\n{"action":"skip","reason":"Transient release wave"}\n```');
    assert.equal(skip?.gate, "noop_skip");
    assert.equal(skip?.decision.action, "skip");

    const updatePage = parseMemoryOrganizerAnswer(JSON.stringify({
      action: "update_page",
      pageId: "page:p-arch",
      reason: "Phase 1-3 merged",
    }));
    assert.equal(updatePage?.gate, "reconcile_page");
    assert.deepEqual(updatePage?.decision, {
      action: "update_page",
      pageId: "p-arch",
      reason: "Phase 1-3 merged",
    });

    // Legacy `update_section` from Phase 1 is also forced into Phase-2 reconcile (no blind write).
    const legacyUpdate = parseMemoryOrganizerAnswer(JSON.stringify({
      action: "update_section",
      pageId: "p-arch",
      sectionId: "status",
      body: "## Status\n\nShipped.",
    }));
    assert.equal(legacyUpdate?.gate, "reconcile_page");
    assert.equal(legacyUpdate?.decision.action, "update_page");

    const create = parseMemoryOrganizerAnswer(JSON.stringify({
      action: "create_page",
      parentPageId: "page:p-parent",
      title: "Release Checklist",
      body: "# Release Checklist\n\n- Verify beta.xmatrix.sh",
    }));
    assert.equal(create?.gate, "apply_create_page");
    assert.equal(create?.decision.action, "create_page");
    if (create?.decision.action === "create_page") {
      assert.equal(create.decision.parentPageId, "p-parent");
    }

    // Phase-2 multi-section reconcile parsing (with section removal & dedup).
    const reconcile = parseMemoryOrganizerReconcileAnswer(JSON.stringify({
      action: "apply_sections",
      updates: [
        { sectionId: "status", body: "## 现状\n\nPhase 1–3 已全部合入。" },
        { sectionId: "phase-2-pending", remove: true },
        { sectionId: "status", body: "duplicate ignored" },
        { sectionId: "new", remove: true },
      ],
      summary: "Aligned status and removed stale Phase 2 pending section.",
    }));
    assert.equal(reconcile?.gate, "apply_reconcile_sections");
    assert.equal(reconcile?.decision.action, "apply_sections");
    if (reconcile?.decision.action === "apply_sections") {
      assert.equal(reconcile.decision.updates.length, 2);
      assert.deepEqual(reconcile.decision.updates[1], { sectionId: "phase-2-pending", remove: true });
    }

    assert.equal(parseMemoryOrganizerReconcileAnswer(JSON.stringify({ action: "apply_sections", updates: [] })), null);
    assert.equal(parseMemoryOrganizerAnswer(JSON.stringify({ action: "create_page", title: "Empty", body: "   " })), null);
    assert.equal(parseMemoryOrganizerAnswer("not json at all"), null);
  });

  it("blocks root drift, invalid/incompatible parents, and duplicate or repeat-Flow page creation", () => {
    const treePages = [
      { pageId: "p-root", parentPageId: null, title: "Lambda Labs", accessMode: "open", canEdit: true },
      { pageId: "p-xmatrix", parentPageId: "p-root", title: "xMatrix", accessMode: "open", canEdit: true },
      { pageId: "p-arch", parentPageId: "p-xmatrix", title: "架构与性能", accessMode: "open", canEdit: true },
      { pageId: "p-secret", parentPageId: "p-root", title: "私有财务", accessMode: "restricted", canEdit: true },
    ];

    // Root drift blocked in hierarchical Space.
    const rootDrift = evaluateMemoryOrganizerCreate({
      flowMode: "open",
      parentPageId: null,
      title: "新子主题",
      treePages,
      linkedPages: [],
    });
    assert.equal(rootDrift.guard, "block_root_drift");

    // Root allowed when Space has no hierarchy yet.
    const bootstrapRoot = evaluateMemoryOrganizerCreate({
      flowMode: "open",
      parentPageId: null,
      title: "Space Home",
      treePages: [],
      linkedPages: [],
    });
    assert.equal(bootstrapRoot.guard, "allow_create");

    // Nonexistent or restricted parent for an open Flow is blocked.
    const invalidParent = evaluateMemoryOrganizerCreate({
      flowMode: "open",
      parentPageId: "p-hallucinated",
      title: "Valid Topic",
      treePages,
      linkedPages: [],
    });
    assert.equal(invalidParent.guard, "block_invalid_parent");

    const restrictedParentForOpenFlow = evaluateMemoryOrganizerCreate({
      flowMode: "open",
      parentPageId: "p-secret",
      title: "Open Topic Under Private",
      treePages,
      linkedPages: [],
    });
    assert.equal(restrictedParentForOpenFlow.guard, "block_invalid_parent");

    // Space-wide normalized title duplicate blocked with target pageId for reconcile redirect.
    const exactDup = evaluateMemoryOrganizerCreate({
      flowMode: "open",
      parentPageId: "p-xmatrix",
      title: "架构与性能！",
      treePages,
      linkedPages: [],
    });
    assert.equal(exactDup.guard, "block_duplicate_page");
    assert.equal(exactDup.duplicatePageId, "p-arch");

    // Repeat creation from the same Flow (even with rephrased title) blocked via freshly created linked page.
    const flowRepeat = evaluateMemoryOrganizerCreate({
      flowMode: "open",
      parentPageId: "p-xmatrix",
      title: "完全换个标题的同 Flow 二次建页",
      treePages,
      linkedPages: [
        {
          pageId: "p-first-created",
          parentPageId: "p-xmatrix",
          title: "Flow 编辑器 Phase 1 落地总结",
          accessMode: "open",
          headRevision: 1,
          updatedAt: "2026-12-11T18:28:00Z",
        },
      ],
      flowFirstActivityMs: Date.parse("2026-12-11T18:00:00Z"),
    });
    assert.equal(flowRepeat.guard, "block_duplicate_page");
    assert.equal(flowRepeat.duplicatePageId, "p-first-created");

    // Editing an older multi-revision hub page in the Flow does NOT block creating a distinct child page.
    const validChild = evaluateMemoryOrganizerCreate({
      flowMode: "open",
      parentPageId: "p-arch",
      title: "统一权限边界规范",
      treePages,
      linkedPages: [
        {
          pageId: "p-xmatrix",
          parentPageId: "p-root",
          title: "xMatrix",
          accessMode: "open",
          headRevision: 23,
          updatedAt: "2026-12-11T18:20:00Z",
        },
      ],
      flowFirstActivityMs: Date.parse("2026-12-11T18:00:00Z"),
    });
    assert.equal(validChild.guard, "allow_create");
    assert.equal(validChild.duplicatePageId, null);
  });

  it("formats full indented Memory hierarchies beyond 60 pages without dropping subtrees", () => {
    const pages = [
      { pageId: "p-root", parentPageId: null, title: "Lambda Labs", accessMode: "open", summary: "Company root" },
      { pageId: "p-xmatrix", parentPageId: "p-root", title: "xMatrix", accessMode: "open", summary: "Product root" },
      ...Array.from({ length: 120 }, (_, i) => ({
        pageId: `p-leaf-${i}`,
        parentPageId: "p-xmatrix",
        title: `Topic ${i}`,
        accessMode: "open",
        summary: `Summary for topic ${i}`,
      })),
    ];

    const formatted = formatMemoryOrganizerTree(pages, { maxBytes: 22_000 });
    assert.match(formatted, /^- p-root \| open \| Lambda Labs/m);
    assert.match(formatted, /^  - p-xmatrix \| open \| xMatrix/m);
    assert.match(formatted, /^    - p-leaf-119 \| open \| Topic 119/m);
  });

  it("round-trips Phase-1 triage and deterministic Phase-2 reconcile request IDs", () => {
    const triageId = buildMemoryOrganizerRequestId({
      channelId: "ch-1",
      spaceId: "sp-1",
      throughSequence: 42,
      throughContentRevision: 7,
    });
    const parsedTriage = memoryOrganizerRequest(triageId);
    assert.equal(parsedTriage?.channelId, "ch-1");
    assert.equal(parsedTriage?.spaceId, "sp-1");
    assert.equal(parsedTriage?.throughSequence, 42);
    assert.equal(parsedTriage?.throughContentRevision, 7);
    assert.equal(parsedTriage?.phase, "triage");

    const reconcileIdA = buildMemoryOrganizerRequestId({
      channelId: "ch-1",
      spaceId: "sp-1",
      throughSequence: 42,
      throughContentRevision: 7,
      targetPageId: "p-target-123",
      nonce: parsedTriage!.nonce,
    });
    const reconcileIdB = buildMemoryOrganizerRequestId({
      channelId: "ch-1",
      spaceId: "sp-1",
      throughSequence: 42,
      throughContentRevision: 7,
      targetPageId: "p-target-123",
      nonce: parsedTriage!.nonce,
    });
    assert.equal(reconcileIdA, reconcileIdB);
    assert.ok(reconcileIdA.startsWith("memory-organizer:ch-1:"));
    assert.ok(`issue:${reconcileIdA}`.length <= 200);

    const parsedReconcile = memoryOrganizerRequest(reconcileIdA);
    assert.equal(parsedReconcile?.phase, "reconcile");
    assert.equal(parsedReconcile?.targetPageId, "p-target-123");
    assert.equal(parsedReconcile?.throughSequence, 42);

    assert.equal(memoryOrganizerRequest("channel-about:ch-1:1:1:summary:00000000-0000-0000-0000-000000000000"), null);

    assert.equal(isMemoryOrganizerEnabled({}, "sp-1"), false);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_SPACE_IDS: "sp-1,sp-2" }, "sp-1"), true);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_SPACE_IDS: "sp-1,sp-2" }, "sp-3"), false);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_ENABLED: "true" }, "sp-3"), true);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_ENABLED: "false", MEMORY_ORGANIZER_SPACE_IDS: "sp-1" }, "sp-1"), false);
  });

  it("applies atomic multi-section reconciliation and removes contradictory obsolete sections safely", () => {
    const doc = [
      "# Flow 编辑器",
      "",
      "## 现状",
      "",
      "Phase 1 已合入，Phase 2 尚未开始。",
      "",
      "## Phase 2 待接通",
      "",
      "- 待接入自动重排与实时游标。",
      "",
      "## 尚待确认",
      "",
      "- AdMob 指标口径尚未核实。",
      "",
    ].join("\n");

    const reconciled = applyMemoryOrganizerPageUpdates(doc, [
      { sectionId: "现状", body: "## 现状\n\nPhase 1–3 已全部合入并上线。" },
      { sectionId: "phase-2-待接通", remove: true },
      { sectionId: "尚待确认", body: "## 尚待确认\n\n- AdMob 口径已核实完成，当前无阻塞。" },
    ]);
    assert.ok(reconciled);
    assert.match(reconciled.updatedBody, /Phase 1–3 已全部合入并上线/);
    assert.doesNotMatch(reconciled.updatedBody, /Phase 2 待接通/);
    assert.doesNotMatch(reconciled.updatedBody, /AdMob 指标口径尚未核实/);
    assert.match(reconciled.updatedBody, /^# Flow 编辑器/m);

    // Passing `sectionId: "new"` with a heading matching an existing section replaces in place instead of duplicating.
    const noDuplicate = applyMemoryOrganizerPageUpdates(doc, [
      { sectionId: "new", body: "## 现状\n\n更新后的唯一现状节。" },
    ]);
    assert.ok(noDuplicate);
    assert.equal(noDuplicate.updatedBody.match(/^## 现状$/gmu)?.length, 1);

    // Removing the H1 page title is refused.
    const refusedH1Remove = applyMemoryOrganizerPageUpdates(doc, [
      { sectionId: "flow-编辑器", remove: true },
    ]);
    assert.equal(refusedH1Remove, null);

    // Cleanly appends a genuinely new `## ` section and rejects heading-less new sections.
    const single = applyMemoryOrganizerPageUpdates(doc, [
      { sectionId: "new", body: "## Open Questions\n\n- Confirm rollout." },
    ]);
    assert.ok(single);
    assert.match(single.updatedBody, /## Open Questions/);
    assert.equal(
      applyMemoryOrganizerPageUpdates(doc, [{ sectionId: "missing", body: "Loose prose without a heading." }]),
      null,
    );
  });

  it("formats target page with full outline and bounded all-section previews for Phase-2 reconcile", () => {
    const bigSection = "A".repeat(4_000);
    const largeDoc = [
      "# 大页面",
      "",
      "## 顶部现状",
      "",
      bigSection,
      "",
      "## 底部旧状态",
      "",
      "旧版本 5.0.0 审核中。",
      "",
    ].join("\n");

    const preview = formatPageForReconcile(
      { pageId: "p-big", title: "大页面", accessMode: "open", body: largeDoc },
      3_000,
    );
    assert.match(preview, /顶部现状/);
    assert.match(preview, /底部旧状态/);
    assert.match(preview, /旧版本 5\.0\.0 审核中/);
  });
});
