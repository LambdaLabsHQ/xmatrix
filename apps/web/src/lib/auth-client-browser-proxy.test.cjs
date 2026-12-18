const assert = require("node:assert/strict");
const test = require("node:test");

process.env.NEXT_PUBLIC_APP_URL = "https://xmatrix.page";
process.env.NEXT_PUBLIC_AUTH_BASE_URL = "https://auth.xmatrix.page";
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  loadBetterAuthSession,
  routeAccountCallsThroughApp,
  verifyBetterAuthOtpWithRetry,
} = require("./auth-client.ts");

function openAt(t, origin) {
  globalThis.window = { location: new URL(origin) };
  t.after(() => {
    delete globalThis.window;
    routeAccountCallsThroughApp(false);
  });
}

function captureUrls(t) {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    urls.push(typeof input === "string" ? input : input.url);
    return Response.json(
      { user: { id: "u1", email: "alice@example.com" }, session: { token: "s1" } },
      { headers: { "set-auth-jwt": "jwt" } },
    );
  });
  return urls;
}

test("same-site HTTPS pages proxy Better Auth calls through same-origin /api/xmatrix/browser-auth", async (t) => {
  for (const origin of ["https://xmatrix.page", "https://beta.xmatrix.page"]) {
    await t.test(origin, async (t) => {
      const urls = captureUrls(t);
      openAt(t, origin);
      await verifyBetterAuthOtpWithRetry("alice@example.com", "123456", [0]);
      await loadBetterAuthSession();
      assert.deepEqual(urls, [
        `${origin}/api/xmatrix/browser-auth/sign-in/email-otp`,
        `${origin}/api/xmatrix/browser-auth/get-session`,
      ]);
    });
  }
});

test("cross-site origins, HTTP dev origins, and native app routing keep their own auth targets", async (t) => {
  await t.test("offline Android origin stays on AUTH_BASE_URL", async (t) => {
    const urls = captureUrls(t);
    openAt(t, "https://appassets.androidplatform.net");
    await loadBetterAuthSession();
    assert.deepEqual(urls, ["https://auth.xmatrix.page/api/auth/get-session"]);
  });

  await t.test("HTTP localhost stays on AUTH_BASE_URL", async (t) => {
    const urls = captureUrls(t);
    openAt(t, "http://localhost:3001");
    await loadBetterAuthSession();
    assert.deepEqual(urls, ["https://auth.xmatrix.page/api/auth/get-session"]);
  });

  await t.test("native app shell still uses /api/xmatrix/native-auth", async (t) => {
    const urls = captureUrls(t);
    openAt(t, "https://xmatrix.page");
    routeAccountCallsThroughApp(true);
    await loadBetterAuthSession();
    assert.deepEqual(urls, ["/api/xmatrix/native-auth/get-session"]);
  });
});
