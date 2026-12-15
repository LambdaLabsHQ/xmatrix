import assert from "node:assert/strict";
import test from "node:test";
import {
  classifySessionResult,
  decideSignedOutPresentation,
  isAuthErrorLike,
} from "../src/sidepanel-error-state.js";

test("isAuthErrorLike recognizes signed_out code and session-ended messages only", () => {
  assert.equal(isAuthErrorLike({ code: "signed_out" }), true);
  assert.equal(isAuthErrorLike({ error: "Your session has ended. Sign in again." }), true);
  assert.equal(isAuthErrorLike("HTTP 401 unauthorized"), true);
  assert.equal(isAuthErrorLike("xMatrix could not be reached."), false);
  assert.equal(isAuthErrorLike("Network timeout"), false);
});

test("classifySessionResult never turns transient IPC/network errors into signed-out", () => {
  assert.equal(
    classifySessionResult({ error: new Error("xMatrix could not be reached.") }).kind,
    "transient",
  );
  assert.equal(
    classifySessionResult({ error: Object.assign(new Error("Sign in first"), { code: "signed_out" }) }).kind,
    "signed-out",
  );
  assert.equal(classifySessionResult({ session: null }).kind, "signed-out");
  assert.equal(classifySessionResult({ session: { token: "tok" } }).kind, "session");
});

test("decideSignedOutPresentation keeps embedded editor mounted on passive expiry to preserve drafts", () => {
  const passive = decideSignedOutPresentation({ appLoaded: true, explicitSignOut: false, signIn: null });
  assert.equal(passive.keepAppMounted, true);
  assert.equal(passive.actionLabel, "Sign in");
  assert.equal(passive.showCancel, false);

  const pending = decideSignedOutPresentation({
    appLoaded: true,
    explicitSignOut: false,
    signIn: { userCode: "ABCD-1234" },
  });
  assert.equal(pending.keepAppMounted, true);
  assert.equal(pending.userCode, "ABCD-1234");
  assert.equal(pending.showCancel, true);
  assert.equal(pending.actionDisabled, true);

  const failed = decideSignedOutPresentation({
    appLoaded: true,
    explicitSignOut: false,
    signIn: { userCode: "ABCD-1234", error: "The sign-in request expired. Start again." },
  });
  assert.equal(failed.keepAppMounted, true);
  assert.equal(failed.userCode, "");
  assert.equal(failed.actionLabel, "Start again");
  assert.equal(failed.actionDisabled, false);

  const explicit = decideSignedOutPresentation({ appLoaded: true, explicitSignOut: true, signIn: null });
  assert.equal(explicit.keepAppMounted, false);
  assert.equal(explicit.view, "view-signed-out");
});
