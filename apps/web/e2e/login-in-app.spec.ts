import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type AuthorizeRequest = { url: string; redirectParam: string };

/**
 * A phone app that can open the provider's page in place: the shell's sheet is
 * stubbed to answer the address the Hub would send it back to.
 */
async function openAsPhoneApp(page: Page, options: { inPlace: boolean; answerState?: "same" | "other"; client?: "ios" | "desktop"; newAccount?: boolean; appleFailure?: string; existingSession?: boolean }) {
  await page.addInitScript(({ inPlace, answerState, client = "ios", newAccount = false, appleFailure, existingSession = false }) => {
    const shell = window as unknown as Record<string, unknown>;
    shell.__xmatrixDisableMockAuth = true;
    shell.__authorizeRequests = [];
    shell.xmatrixDesktop = {
      client, platform: client === "ios" ? "ios" : "darwin",
      getContext: async () => ({ client, platform: client === "ios" ? "ios" : "darwin", version: "5.1.5" }),
      setBadge: async () => undefined, setTitle: async () => undefined,
      notify: async () => true, openExternal: async () => undefined,
      checkCliInstalled: async () => ({ installed: false }),
      ...(appleFailure ? {
        signInWithApple: async () => {
          const error = new Error(appleFailure);
          // WKWebView builds its Error in the document's injected script.
          error.stack = `${error.name}: ${error.message}\n    at global code (${location.origin}/login:1:30)`;
          if (appleFailure === "cancel") error.name = "AbortError";
          throw error;
        },
      } : {}),
      ...(inPlace ? {
        authorizeInBrowser: async (request: AuthorizeRequest) => {
          (shell.__authorizeRequests as AuthorizeRequest[]).push(request);
          // A test that follows the app across page loads listens here.
          void (shell.__noteAuthorize as ((url: string) => Promise<void>) | undefined)?.(request.url);
          const start = new URL(request.url);
          const state = answerState === "same" || start.searchParams.get("session_only") === "1"
            ? start.searchParams.get("state") : "someone-elses-state";
          if (start.searchParams.get("session_only") === "1" && !existingSession) {
            return `xmatrix://auth?error=sign_in_required&state=${state}`;
          }
          return `xmatrix://auth?code=${"c".repeat(64)}&state=${state}${newAccount ? "&new_account=1" : ""}`;
        },
      } : {}),
    };
  }, options);
  await page.route(/\/api\/(?:xmatrix\/)?client-compatibility(?:\?.*)?$/u, route => route.fulfill({
    json: { compatible: true, code: "compatible", protocolVersion: 2, upgradeUrl: "https://xmatrix.page/download" },
  }));
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: null }));
  await page.route("**/api/xmatrix/native-session", route => route.request().method() === "GET"
    ? route.fulfill({ json: { session: null } })
    : route.fulfill({ json: { session: route.request().postDataJSON() } }));
}

/** The token route, answering every redemption with `signedIn`; returns the bodies it was sent. */
async function stubRedemption(page: Page): Promise<Record<string, string>[]> {
  const redeemed: Record<string, string>[] = [];
  await page.route("**/api/xmatrix/app-sign-in/token", async route => {
    redeemed.push(route.request().postDataJSON());
    await route.fulfill({ json: signedIn });
  });
  return redeemed;
}

const signedIn = {
  token: "app-access-token", refreshToken: "app-refresh-token", authProvider: "better-auth",
  user: { id: "app-user", email: "app@example.test", name: "App User" },
  hubUrl: "https://xmatrix-hub.test", relayUrl: "wss://xmatrix-hub.test",
};

for (const appleFailure of [
  "The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1000.)",
  "Apple authorization failed: authorization:1000 > authentication:-7026; app=1.11.0; build=123; ios=26.0.0",
  "cancel",
]) {
  test(`Apple authorization failure preserves its boundary and native evidence: ${appleFailure}`, async ({ page }) => {
    await openAsPhoneApp(page, { inPlace: true, appleFailure });
    const reports: Record<string, string>[] = [];
    let exchanges = 0;
    await page.route("**/api/client-defects", async route => {
      reports.push(route.request().postDataJSON());
      await route.fulfill({ status: 202, json: { reference: null } });
    });
    await page.route("**/api/auth/sign-in/social", async route => {
      exchanges += 1;
      await route.fulfill({ status: 500, json: {} });
    });
    await page.goto("/login");
    await page.getByRole("button", { name: "Continue with Apple", exact: true }).click();
    await expect(page.getByRole("button", { name: "Continue with Apple", exact: true })).toBeEnabled();
    if (appleFailure === "cancel") {
      await expect(page.getByText(/Couldn't sign you in/u)).toHaveCount(0);
      expect(reports).toHaveLength(0);
    } else {
      await expect(page.getByText(/Couldn't sign you in/u)).toBeVisible();
      await expect(page.getByText(appleFailure, { exact: true })).toHaveCount(0);
      // Signed out there is no account, so no consent to send under: nothing is reported.
      expect(reports).toHaveLength(0);
    }
    expect(exchanges).toBe(0);
  });
}

for (const newAccount of [false, true]) {
  test(`an app signs in with Google and keeps its landing path (new account: ${newAccount})`, async ({ page }) => {
    await openAsPhoneApp(page, { inPlace: true, answerState: "same", newAccount });
    const redeemed = await stubRedemption(page);
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Sign in with browser" })).toHaveCount(0);
    await expect(page.getByLabel("Email address")).toBeVisible();

    await page.getByRole("button", { name: "Continue with Google" }).click();
    await page.waitForURL(/\/app/u);

    expect(new URL(page.url()).searchParams.get("new_account")).toBe(newAccount ? "1" : null);

    const requests = await page.evaluate(() => (window as unknown as { __authorizeRequests: AuthorizeRequest[] }).__authorizeRequests);
    const request = requests.find((item) => new URL(item.url).searchParams.get("provider") === "google");
    if (!request) throw new Error("Google sign-in was not opened");
    const start = new URL(request.url);
    expect(start.pathname).toBe("/api/auth/app/start");
    expect(request.redirectParam).toBe("redirect_uri");
    expect(start.searchParams.get("provider")).toBe("google");
    expect(start.searchParams.get("code_challenge_method")).toBe("S256");
    expect(redeemed).toHaveLength(1);
    expect(redeemed[0].code).toBe("c".repeat(64));
    // Only the page that started the sign-in holds the verifier its challenge was made from.
    expect(createHash("sha256").update(redeemed[0].codeVerifier).digest("base64url"))
      .toBe(start.searchParams.get("code_challenge"));
  });
}

test("desktop retries a lost sign-in response without reopening Google", async ({ page }) => {
  await openAsPhoneApp(page, { inPlace: true, client: "desktop", answerState: "same" });
  const attempts: string[] = [];
  await page.route("**/api/xmatrix/app-sign-in/token", async route => {
    attempts.push(route.request().postData() ?? "");
    if (attempts.length === 1) return route.abort("connectionreset");
    await route.fulfill({ json: signedIn });
  });
  const providers: string[] = [];
  await page.exposeFunction("__noteAuthorize", (url: string) => {
    const provider = new URL(url).searchParams.get("provider");
    if (provider) providers.push(provider);
  });
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.waitForURL(/\/app/u);
  expect(providers).toEqual(["google"]);
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toBe(attempts[0]);
});

for (const failure of ["offline", "refused"] as const) {
  test(`desktop stops the sign-in exchange when ${failure}`, async ({ page }) => {
    await openAsPhoneApp(page, { inPlace: true, client: "desktop", answerState: "same" });
    let attempts = 0;
    await page.route("**/api/xmatrix/app-sign-in/token", async route => {
      attempts++;
      if (failure === "offline") return route.abort("connectionreset");
      await route.fulfill({ status: 400, json: { code: "invalid_grant", error: "Start the sign-in again." } });
    });
    await page.goto("/login");
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await expect(page.getByText(/Couldn't sign you in/u)).toBeVisible();
    expect(attempts).toBe(failure === "offline" ? 3 : 1);
  });
}

test("an app already signed in on the web finishes without a provider", async ({ page }) => {
  await openAsPhoneApp(page, { inPlace: true, existingSession: true, client: "desktop" });
  const redeemed = await stubRedemption(page);
  await page.goto("/login");
  await page.waitForURL(/\/app/u);
  const [request] = await page.evaluate(() => (window as unknown as { __authorizeRequests: AuthorizeRequest[] }).__authorizeRequests);
  const start = new URL(request.url);
  expect(start.searchParams.get("session_only")).toBe("1");
  expect(start.searchParams.has("provider")).toBe(false);
  expect(redeemed).toHaveLength(1);
});

test("signing out in the app does not sign straight back in with the browser's account", async ({ page }) => {
  await openAsPhoneApp(page, { inPlace: true, existingSession: true, newAccount: true, client: "desktop" });
  await stubRedemption(page);
  const opened: URLSearchParams[] = [];
  await page.exposeFunction("__noteAuthorize", (url: string) => { opened.push(new URL(url).searchParams); });
  await page.goto("/login");
  await page.waitForURL(/\/app/u);
  expect(opened.map((params) => params.get("session_only"))).toEqual(["1"]);
  await page.getByRole("button", { name: "Use a different account" }).click();
  await page.waitForURL(/\/login/u);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  // The login page that sign-out lands on opens nothing by itself.
  expect(opened).toHaveLength(1);
  // Choosing a provider is how the other account is picked.
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect.poll(() => opened.map((params) => params.get("provider"))).toEqual([null, "google"]);
});

test("an answer carrying another sign-in's state is refused before any code is redeemed", async ({ page }) => {
  await openAsPhoneApp(page, { inPlace: true, answerState: "other" });
  const redeemed = await stubRedemption(page);
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with GitHub" }).click();
  await expect(page.getByText("That sign-in answer wasn't for this app. Start the sign-in again.")).toBeVisible();
  expect(redeemed).toHaveLength(0);
});

test("an app without in-place sign-in keeps signing in through the browser", async ({ page }) => {
  await openAsPhoneApp(page, { inPlace: false });
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in with browser" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
});

test("a desktop app signs in by a signed-in phone scanning its code, and remembers how this app last signed in", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("xmatrix.lastSignInMethod", "github"));
  await openAsPhoneApp(page, { inPlace: true, answerState: "same", client: "desktop" });
  await page.route("**/api/xmatrix/cli/device/start", route => route.fulfill({ json: {
    deviceCode: "device-code-phone", userCode: "PHON-E123", expiresIn: 600, interval: 5,
    verificationUri: "https://xmatrix.sh/login",
    verificationUriComplete: "https://xmatrix.sh/login?device_code=device-code-phone&user_code=PHON-E123",
  } }));
  await page.route("**/api/xmatrix/cli/device/token", route => route.fulfill({ json: { status: "pending", interval: 5 } }));
  await page.goto("/login");
  await expect(page.getByRole("button", { name: /Continue with GitHub\s*Last used/u })).toBeVisible();

  await page.getByRole("button", { name: "Sign in with your phone" }).click();
  await expect(page.getByRole("img", { name: "Sign-in code to scan with your phone" })).toBeVisible();
  await page.getByRole("button", { name: "Use another way" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});
