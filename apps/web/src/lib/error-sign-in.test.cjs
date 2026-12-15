const assert = require("node:assert/strict");
const test = require("node:test");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { buildErrorSignInHref, triggerErrorSignIn } = require("./error-sign-in.ts");

function fakeWindow(overrides = {}) {
  const assigned = [];
  const openCalls = [];
  const win = {
    location: {
      pathname: "/app/channels/ch-1",
      search: "?tab=flow",
      hash: "#draft",
      assign(url) {
        assigned.push(url);
      },
      ...overrides.location,
    },
    open(url, target, features) {
      openCalls.push({ url, target, features });
      // Mirror HTML Living Standard: `noopener`/`noreferrer` ALWAYS returns null even when opened.
      if (typeof features === "string" && /\b(?:noopener|noreferrer)\b/i.test(features)) {
        return null;
      }
      return overrides.open ? overrides.open(url, target, features) : { opener: win };
    },
  };
  return { win, assigned, openCalls };
}

test("preserveDraft opens /login in a new tab without noopener features, clears opener, and never navigates current tab", () => {
  const popup = { opener: "parent-window" };
  const { win, assigned, openCalls } = fakeWindow({ open: () => popup });

  triggerErrorSignIn({ preserveDraft: true }, { win, requestEmbed: () => false });

  assert.equal(openCalls.length, 1);
  assert.equal(openCalls[0].url, "/login?next=%2Fapp%2Fchannels%2Fch-1%3Ftab%3Dflow%23draft");
  assert.equal(openCalls[0].target, "_blank");
  assert.equal(openCalls[0].features, undefined, "must not pass noopener/noreferrer features that force window.open to return null");
  assert.equal(popup.opener, null, "must sever opener after opening new tab");
  assert.deepEqual(assigned, [], "must keep the current tab mounted to preserve the draft");
});

test("preserveDraft falls back to same-tab navigation only when popup is actually blocked", () => {
  const { win, assigned, openCalls } = fakeWindow({ open: () => null });

  triggerErrorSignIn({ preserveDraft: true }, { win, requestEmbed: () => false });

  assert.equal(openCalls.length, 1);
  assert.deepEqual(assigned, ["/login?next=%2Fapp%2Fchannels%2Fch-1%3Ftab%3Dflow%23draft"]);
});

test("extension embed delegates to requestEmbedSignIn without opening or navigating windows", () => {
  let embedRequested = 0;
  const { win, assigned, openCalls } = fakeWindow();

  triggerErrorSignIn(
    { preserveDraft: true },
    {
      win,
      requestEmbed: () => {
        embedRequested += 1;
        return true;
      },
    },
  );

  assert.equal(embedRequested, 1);
  assert.deepEqual(openCalls, []);
  assert.deepEqual(assigned, []);
});

test("buildErrorSignInHref avoids recursive /login next parameter", () => {
  const { win } = fakeWindow({ location: { pathname: "/login", search: "?next=%2Fapp", hash: "" } });
  assert.equal(buildErrorSignInHref(win), "/login");
});
