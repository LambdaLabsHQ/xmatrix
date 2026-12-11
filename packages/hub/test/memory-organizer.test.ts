import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyMemoryOrganizerSectionUpdate,
  buildMemoryOrganizerRequestId,
  evaluateMemoryOrganizerEligibility,
  evaluateMemoryOrganizerWrite,
  isMemoryOrganizerEnabled,
  MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
  memoryOrganizerRequest,
  parseMemoryOrganizerAnswer,
} from "../src/memory-organizer-policy";

describe("Layer-2 Memory Organizer policy and Z3 guardrails", () => {
  it("enforces privacy exposure-widening & governance guardrails", () => {
    // Closed Flow -> open Memory is strictly blocked (never silently widens visibility).
    const leakAttempt = evaluateMemoryOrganizerWrite({
      flowMode: "closed",
      targetAccessMode: "open",
      targetIsGovernance: false,
      targetAgentSuggestOnly: false,
      targetCanEdit: true,
    });
    assert.equal(leakAttempt.guard, "block_exposure_widening");
    assert.equal(leakAttempt.newPageAccessMode, "restricted");

    // Closed Flow -> restricted Memory is allowed.
    const privateToPrivate = evaluateMemoryOrganizerWrite({
      flowMode: "closed",
      targetAccessMode: "restricted",
      targetIsGovernance: false,
      targetAgentSuggestOnly: false,
      targetCanEdit: true,
    });
    assert.equal(privateToPrivate.guard, "allow_direct");
    assert.equal(privateToPrivate.newPageAccessMode, "restricted");

    // Governance or agentSuggestOnly Memory is never overwritten directly.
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

    // Unauthorized caller is always blocked.
    const unauthorized = evaluateMemoryOrganizerWrite({
      flowMode: "open",
      targetAccessMode: "open",
      targetIsGovernance: false,
      targetAgentSuggestOnly: false,
      targetCanEdit: false,
    });
    assert.equal(unauthorized.guard, "block_unauthorized");
  });

  it("enforces idempotent watermark and quiet-Flow churn deferral", () => {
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

    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 15,
        currentContentRevision: 5,
        lastOrganizedSequence: 12,
        lastOrganizedContentRevision: 4,
        quietElapsedMs: 15_000,
        hasInFlight: false,
      }),
      "defer_active_churn",
    );

    assert.equal(
      evaluateMemoryOrganizerEligibility({
        currentSequence: 15,
        currentContentRevision: 5,
        lastOrganizedSequence: 12,
        lastOrganizedContentRevision: 4,
        quietElapsedMs: MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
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
        hasInFlight: false,
      }),
      "run_organizer",
    );
  });

  it("parses strict 3-way JSON decisions and rejects malformed payloads", () => {
    const skip = parseMemoryOrganizerAnswer('```json\n{"action":"skip","reason":"Small talk"}\n```');
    assert.equal(skip?.gate, "noop_skip");
    assert.equal(skip?.decision.action, "skip");

    const update = parseMemoryOrganizerAnswer(JSON.stringify({
      action: "update_section",
      pageId: "p-arch",
      sectionId: "status",
      body: "## Status\n\nLive Transclusion shipped in beta.",
    }));
    assert.equal(update?.gate, "apply_update_section");
    assert.equal(update?.decision.action, "update_section");

    const create = parseMemoryOrganizerAnswer(JSON.stringify({
      action: "create_page",
      parentPageId: null,
      title: "Release Checklist",
      body: "# Release Checklist\n\n- Verify beta.xmatrix.sh",
    }));
    assert.equal(create?.gate, "apply_create_page");
    assert.equal(create?.decision.action, "create_page");

    // Missing required fields rejected by Z3-proved action gate.
    assert.equal(parseMemoryOrganizerAnswer(JSON.stringify({ action: "update_section", pageId: "p-arch", body: "x" })), null);
    assert.equal(parseMemoryOrganizerAnswer(JSON.stringify({ action: "create_page", title: "Empty", body: "   " })), null);
    assert.equal(parseMemoryOrganizerAnswer("not json at all"), null);
  });

  it("round-trips request IDs and evaluates per-Space feature flag", () => {
    const reqId = buildMemoryOrganizerRequestId({
      channelId: "ch-1",
      spaceId: "sp-1",
      throughSequence: 42,
      throughContentRevision: 7,
    });
    const parsed = memoryOrganizerRequest(reqId);
    assert.deepEqual(parsed, {
      channelId: "ch-1",
      spaceId: "sp-1",
      throughSequence: 42,
      throughContentRevision: 7,
    });
    assert.equal(memoryOrganizerRequest("channel-about:ch-1:1:1:summary:00000000-0000-0000-0000-000000000000"), null);

    assert.equal(isMemoryOrganizerEnabled({}, "sp-1"), false);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_SPACE_IDS: "sp-1,sp-2" }, "sp-1"), true);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_SPACE_IDS: "sp-1,sp-2" }, "sp-3"), false);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_ENABLED: "true" }, "sp-3"), true);
    assert.equal(isMemoryOrganizerEnabled({ MEMORY_ORGANIZER_ENABLED: "false", MEMORY_ORGANIZER_SPACE_IDS: "sp-1" }, "sp-1"), false);
  });

  it("applies section updates by block id, heading title, or clean append", () => {
    const doc = "# Architecture\n\n## Status\n\nOld status.\n\n## Decisions\n\n- Kept A.\n";

    // Exact block id replacement
    const direct = applyMemoryOrganizerSectionUpdate(doc, "status", "## Status\n\nShipped in beta.");
    assert.ok(direct);
    assert.equal(direct.resolvedSectionId, "status");
    assert.match(direct.updatedBody, /Shipped in beta\./);
    assert.doesNotMatch(direct.updatedBody, /Old status\./);

    // Heading title match (case-insensitive)
    const byTitle = applyMemoryOrganizerSectionUpdate(doc, "Decisions", "## Decisions\n\n- Kept A.\n- Added B.");
    assert.ok(byTitle);
    assert.equal(byTitle.resolvedSectionId, "decisions");
    assert.match(byTitle.updatedBody, /Added B\./);

    // Clean append for a new `## ` section when target section does not yet exist
    const appended = applyMemoryOrganizerSectionUpdate(doc, "open-questions", "## Open Questions\n\n- Confirm rollout.");
    assert.ok(appended);
    assert.match(appended.updatedBody, /## Open Questions\n\n- Confirm rollout\./);
    assert.match(appended.updatedBody, /## Decisions/);

    // Rejects body without a `## ` heading when no target section exists
    const invalid = applyMemoryOrganizerSectionUpdate(doc, "missing", "Loose prose without a heading.");
    assert.equal(invalid, null);
  });
});
