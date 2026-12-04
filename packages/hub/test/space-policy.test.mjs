import assert from "node:assert/strict";
import { test } from "node:test";
import {
  spaceAgentRunChannelCreateAllowed,
  spaceAgentRunChannelMoveAllowed,
  spaceGovernanceParticipationDecision,
} from "@xmatrix/core-mbt";

test("governance participation preserves existing member roles and gates outsiders", () => {
  for (const role of ["owner", "admin", "member", "participant"]) {
    assert.equal(
      spaceGovernanceParticipationDecision({ existingRole: role, openParticipation: false, hasGitHub: false }),
      "keep_existing_role",
    );
  }
  assert.equal(
    spaceGovernanceParticipationDecision({ existingRole: null, openParticipation: false, hasGitHub: true }),
    "deny_space_not_open",
  );
  assert.equal(
    spaceGovernanceParticipationDecision({ existingRole: null, openParticipation: true, hasGitHub: false }),
    "deny_github_required",
  );
  assert.equal(
    spaceGovernanceParticipationDecision({ existingRole: null, openParticipation: true, hasGitHub: true }),
    "grant_participant",
  );
});

test("Agent Run Channel-Space boundaries forbid cross-Space creation and moves", () => {
  assert.equal(spaceAgentRunChannelCreateAllowed({ requestedSpaceId: "", runSpaceId: "space-a" }), true);
  assert.equal(spaceAgentRunChannelCreateAllowed({ requestedSpaceId: "space-a", runSpaceId: "space-a" }), true);
  assert.equal(spaceAgentRunChannelCreateAllowed({ requestedSpaceId: "space-b", runSpaceId: "space-a" }), false);

  assert.equal(spaceAgentRunChannelMoveAllowed({ isAgentRun: true, hasSpacePatch: true }), false);
  assert.equal(spaceAgentRunChannelMoveAllowed({ isAgentRun: true, hasSpacePatch: false }), true);
  assert.equal(spaceAgentRunChannelMoveAllowed({ isAgentRun: false, hasSpacePatch: true }), true);
});
