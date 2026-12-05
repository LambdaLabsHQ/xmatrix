import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  crossSpaceGrantDecide,
  crossSpaceGrantEffectiveStatus,
  pagePublishGateStatus,
  tombstoneMutationGate,
} from "@xmatrix/core-mbt";

const GRANT_STATUSES = ["pending", "approved", "denied", "revoked", "expired"];
const GRANT_ACTIONS = ["approve", "deny", "revoke"];
const GRANT_SCOPES = ["channel", "space"];

describe("authority mutation, tombstone & cross-Space grant formal contract (Z3-proved)", () => {
  test("TM1-TM4: exhaustive 32-state tombstone_mutation_gate enforces streaming fence, non-prose escalation, and cross-author audit durability", () => {
    for (const isOriginalAuthor of [false, true]) {
      for (const isStreaming of [false, true]) {
        for (const isCollaborativelyEditable of [false, true]) {
          for (const actorIsUser of [false, true]) {
            for (const revisionsFlagEnabled of [false, true]) {
              const gate = tombstoneMutationGate({
                isOriginalAuthor,
                isStreaming,
                isCollaborativelyEditable,
                actorIsUser,
                revisionsFlagEnabled,
              });
              assert.equal(
                gate.recordBlockRevision,
                revisionsFlagEnabled || !isOriginalAuthor,
                "TM4: cross-author recall/delete always persists block revision",
              );
              if (isOriginalAuthor) {
                assert.equal(gate.verdict, "allow_coedit_or_admin");
              } else if (isStreaming) {
                assert.equal(gate.verdict, "reject_streaming", "TM1: never remove streaming block cross-author");
              } else if (isCollaborativelyEditable) {
                assert.equal(gate.verdict, "allow_coedit_or_admin");
              } else if (actorIsUser) {
                assert.equal(gate.verdict, "allow_author_escalated", "TM2: human admin escalation for non-prose block");
              } else {
                assert.equal(gate.verdict, "reject_not_editable", "TM2: agents cannot delete non-prose blocks");
              }
            }
          }
        }
      }
    }
  });

  test("CS1: cross-Space grant effective status expires only pending/approved and never mutates terminal states", () => {
    for (const status of GRANT_STATUSES) {
      for (const isExpired of [false, true]) {
        const effective = crossSpaceGrantEffectiveStatus(status, isExpired);
        if ((status === "pending" || status === "approved") && isExpired) {
          assert.equal(effective, "expired");
        } else {
          assert.equal(effective, status);
        }
      }
    }
  });

  test("CS2-CS4: exhaustive 90-tuple cross-Space grant decide matrix enforces revoke fence, terminal absorption, idempotency, and no scope widening", () => {
    for (const currentStatus of GRANT_STATUSES) {
      for (const action of GRANT_ACTIONS) {
        for (const currentScope of GRANT_SCOPES) {
          for (const requestedScope of [undefined, "channel", "space"]) {
            const res = crossSpaceGrantDecide({
              currentStatus,
              action,
              requestedScope,
              currentScope,
            });
            if (action === "revoke") {
              if (currentStatus === "revoked") {
                assert.equal(res.outcome, "idempotent");
                assert.equal(res.nextStatus, "revoked");
              } else if (currentStatus === "approved") {
                assert.equal(res.outcome, "apply");
                assert.equal(res.nextStatus, "revoked");
              } else {
                assert.equal(res.outcome, "reject_not_active");
                assert.equal(res.nextStatus, currentStatus);
              }
            } else if (action === "deny") {
              if (currentStatus === "denied") {
                assert.equal(res.outcome, "idempotent");
                assert.equal(res.nextStatus, "denied");
              } else if (currentStatus === "pending") {
                assert.equal(res.outcome, "apply");
                assert.equal(res.nextStatus, "denied");
              } else {
                assert.equal(res.outcome, "reject_not_pending");
                assert.equal(res.nextStatus, currentStatus);
              }
            } else {
              const scopeMatches = !requestedScope || requestedScope === currentScope;
              if (currentStatus === "approved" && scopeMatches) {
                assert.equal(res.outcome, "idempotent");
                assert.equal(res.nextStatus, "approved");
              } else if (currentStatus !== "pending") {
                assert.equal(res.outcome, "reject_not_pending");
                assert.equal(res.nextStatus, currentStatus);
              } else if (requestedScope === "space" && currentScope === "channel") {
                assert.equal(res.outcome, "reject_scope_widening", "CS3: never widen channel grant to whole Space");
                assert.equal(res.nextStatus, "pending");
              } else {
                assert.equal(res.outcome, "apply");
                assert.equal(res.nextStatus, "approved");
              }
            }
          }
        }
      }
    }
    // Sanity cross-check on companion Z3-proved page publish gate
    assert.equal(
      pagePublishGateStatus({
        isAdminOrOwner: true,
        pageExists: true,
        requestedPublish: true,
        openToEveryMember: true,
      }),
      200,
    );
    assert.equal(
      pagePublishGateStatus({
        isAdminOrOwner: false,
        pageExists: true,
        requestedPublish: true,
        openToEveryMember: true,
      }),
      403,
    );
  });
});
