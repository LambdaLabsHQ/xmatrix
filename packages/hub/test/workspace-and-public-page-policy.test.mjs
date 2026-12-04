import assert from "node:assert/strict";
import test from "node:test";
import { pagePublishGateStatus, workspaceLaunchTargetAllowed } from "@xmatrix/core-mbt";
import { isXmatrixOwnedDirectory } from "../src/workspace-path-policy.ts";

test("xMatrix-owned directories are rejected as Workspaces and filtered from launch targets", () => {
  for (const ownedPath of [
    "/Users/dev/.xmatrix/worktrees/run-123",
    "/home/dev/.xmatrix/repos/mirror",
    "/home/dev/.config/xmatrix/repo-pools/c86b1295/slot-1",
    String.raw`C:\Users\Dev\.xmatrix\worktrees\run`,
    String.raw`C:\Users\Dev\.config\xmatrix\repo-pools\slot`,
  ]) {
    assert.equal(isXmatrixOwnedDirectory(ownedPath), true, ownedPath);
    assert.equal(workspaceLaunchTargetAllowed(true), false);
  }
  for (const projectPath of [
    "/home/dev/Projects/xmatrix",
    "/Users/dev/src/app",
    String.raw`C:\Users\Dev\Projects\xmatrix`,
    "/home/dev/.config/other-tool/project",
  ]) {
    assert.equal(isXmatrixOwnedDirectory(projectPath), false, projectPath);
    assert.equal(workspaceLaunchTargetAllowed(false), true);
  }
});

test("page publication gate enforces admin-only, existence, and open-to-every-member invariants", () => {
  assert.equal(pagePublishGateStatus({ isAdminOrOwner: false, pageExists: true, requestedPublish: true, openToEveryMember: true }), 403);
  assert.equal(pagePublishGateStatus({ isAdminOrOwner: true, pageExists: false, requestedPublish: true, openToEveryMember: true }), 404);
  assert.equal(pagePublishGateStatus({ isAdminOrOwner: true, pageExists: true, requestedPublish: true, openToEveryMember: false }), 409);
  assert.equal(pagePublishGateStatus({ isAdminOrOwner: true, pageExists: true, requestedPublish: true, openToEveryMember: true }), 200);
  // Taking a page down is always permitted for admins regardless of current visibility.
  assert.equal(pagePublishGateStatus({ isAdminOrOwner: true, pageExists: true, requestedPublish: false, openToEveryMember: false }), 200);
});
