import { expect, test } from "./fixtures";

async function signedOut(page: import("@playwright/test").Page) {
  await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true; });
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: null }));
}

async function recordCodeRequests(page: import("@playwright/test").Page) {
  const sends: string[] = [];
  await page.route("**/api/xmatrix/login", route => {
    sends.push(route.request().postDataJSON().email);
    return route.fulfill({ json: { ok: true } });
  });
  return sends;
}

test("a complete login code signs in once without a click, and a resend waits out its cooldown", async ({ page }) => {
  await signedOut(page);
  const sends = await recordCodeRequests(page);
  const verifies: unknown[] = [];
  await page.route("**/api/auth/sign-in/email-otp", route => {
    verifies.push(route.request().postDataJSON());
    return route.fulfill({ status: 401, json: { code: "INVALID_OTP", message: "Invalid OTP" } });
  });

  await page.clock.install();
  await page.goto("/login");
  await page.getByLabel("Email address").fill("reviewer@example.test");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  const resend = page.getByRole("button", { name: /Resend code/u });
  await expect(resend).toBeDisabled();

  await page.getByLabel("Login code").fill("123456");
  await expect.poll(() => verifies.length).toBe(1);
  expect(verifies[0]).toMatchObject({ email: "reviewer@example.test", otp: "123456" });
  await expect(page.getByText("That code didn't match.", { exact: false })).toBeVisible();
  // A refused code is not retried on its own.
  await page.waitForTimeout(500);
  expect(verifies).toHaveLength(1);

  await page.clock.runFor(31_000);
  await expect(resend).toBeEnabled();
  await resend.click();
  await expect.poll(() => sends).toEqual(["reviewer@example.test", "reviewer@example.test"]);
  await expect(resend).toBeDisabled();
});

/** A Hub with no session until `state.signedIn` is set. */
async function hubSessionOnceSignedIn(page: import("@playwright/test").Page, state: { signedIn: boolean }) {
  await page.route("**/api/auth/get-session", route => route.fulfill(state.signedIn
    ? { json: { user: { id: "user-1", email: "reviewer@example.test" }, session: { token: "s", expiresAt: "2099-01-01T00:00:00.000Z" } },
      headers: { "set-auth-jwt": "fixture-jwt", "access-control-expose-headers": "set-auth-jwt" } }
    : { json: null }));
}

// Returning to the signed-out page must save typing without starting a login.
// Existing code-entry tests end before this second visit.
test("remembering an email is opt-in and only a verified sign-in prefills it", async ({ page }) => {
  await signedOut(page);
  const state = { signedIn: false };
  await hubSessionOnceSignedIn(page, state);
  const sends = await recordCodeRequests(page);
  await page.route("**/api/auth/sign-in/email-otp", route => {
    if (route.request().postDataJSON().otp !== "123456") {
      return route.fulfill({ status: 401, json: { code: "INVALID_OTP", message: "Invalid OTP" } });
    }
    state.signedIn = true;
    return route.fulfill({ json: { token: "s", user: { id: "user-1" } } });
  });
  const input = page.getByLabel("Email address");
  const remember = page.getByLabel("Remember email on this device");
  const address = "reviewer@example.test";
  async function attempt(save: boolean, code: string) {
    await page.goto("/login");
    await expect(input).toHaveValue("");
    await input.fill(address);
    await expect(remember).not.toBeChecked();
    if (save) await remember.check();
    await page.getByRole("button", { name: "Continue with email" }).click();
    await page.getByLabel("Login code").fill(code);
  }
  await attempt(true, "000000");
  await expect(page.getByText("That code didn't match.", { exact: false })).toBeVisible();
  await attempt(false, "123456");
  await page.waitForURL(/\/app/u);
  state.signedIn = false;
  await attempt(true, "123456");
  await page.waitForURL(/\/app/u);
  state.signedIn = false;
  await page.goto("/login");
  await expect(input).toHaveValue(address);
  expect(sends).toHaveLength(3);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByLabel("Login code")).toBeVisible();
  expect(sends).toEqual(Array(4).fill(address));
});

// The password form leaves its route before the second factor succeeds.
// A pending address should only populate the picker after both factors succeed.
test("a saved password login email waits for two factors and can be forgotten on the code page", async ({ page }) => {
  await signedOut(page);
  const state = { signedIn: false };
  await hubSessionOnceSignedIn(page, state);
  await page.route("**/api/auth/sign-in/email", route => route.fulfill({ json: { twoFactorRedirect: true } }));
  await page.route("**/api/auth/two-factor/verify-totp", route => {
    state.signedIn = true;
    return route.fulfill({ json: { token: "s", user: { id: "user-1" } } });
  });
  await page.goto("/login/password");
  const address = "reviewer@example.test";
  await page.getByLabel("Email address").fill(address);
  await page.getByLabel("Password", { exact: true }).fill("test-only");
  await page.getByLabel("Remember email on this device").check();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const factor = page.getByLabel("Authentication code", { exact: true });
  await expect(factor).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(address);
  await factor.fill("123456");
  await page.waitForURL(/\/app/u);
  state.signedIn = false;
  await page.goto("/login");
  await expect(page.getByLabel("Email address")).toHaveValue(address);
  await page.getByRole("button", { name: "Saved emails" }).click();
  await page.getByRole("button", { name: `Forget ${address}` }).click();
  await expect(page.getByLabel("Email address")).toHaveValue("");
  await page.goto("/login/password");
  await expect(page.getByLabel("Email address")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Saved emails" })).toHaveCount(0);
});

test("choosing a different saved email only changes the form and never carries over the password", async ({ page }) => {
  await signedOut(page);
  const sends = await recordCodeRequests(page);
  await page.goto("/login");
  await page.evaluate(() => localStorage.setItem("xmatrix.savedLoginEmails.v1",
    JSON.stringify(["latest@example.test", "other@example.test"])));
  await page.reload();
  const input = page.getByLabel("Email address");
  const saved = page.getByRole("button", { name: "Saved emails" });
  const other = page.getByRole("button", { name: "other@example.test", exact: true });
  await expect(input).toHaveValue("latest@example.test");
  await saved.click();
  await other.click();
  await expect(input).toHaveValue("other@example.test");
  expect(sends).toHaveLength(0);
  await saved.click();
  await page.getByRole("button", { name: "Use another email" }).click();
  await expect(input).toHaveValue("");
  await expect(page.getByLabel("Remember email on this device")).not.toBeChecked();

  await page.goto("/login/password");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("test-only");
  await saved.click();
  await other.click();
  await expect(input).toHaveValue("other@example.test");
  await expect(password).toHaveValue("");
  await page.goto("/reset-password");
  await expect(input).toHaveValue("");
  await expect(saved).toHaveCount(0);
});

/** A Hub whose session appears once `signedIn` is set, and whose code check answers per call. */
async function codeCheck(page: import("@playwright/test").Page, answer: (call: number, state: { signedIn: boolean }) => "drop" | "ok" | "invalid" | "lost") {
  await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true; });
  const state = { signedIn: false };
  let calls = 0;
  await page.route("**/api/xmatrix/login", route => route.fulfill({ json: { ok: true } }));
  await hubSessionOnceSignedIn(page, state);
  await page.route("**/api/auth/sign-in/email-otp", route => {
    calls += 1;
    const kind = answer(calls, state);
    if (kind === "drop") return route.abort("connectionreset");
    if (kind === "lost") { state.signedIn = true; return route.abort("connectionreset"); }
    if (kind === "invalid") return route.fulfill({ status: 401, json: { code: "INVALID_OTP", message: "Invalid OTP" } });
    state.signedIn = true;
    return route.fulfill({ json: { token: "s", user: { id: "user-1" } } });
  });
  await page.goto("/login");
  await page.getByLabel("Email address").fill("reviewer@example.test");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.getByLabel("Login code").fill("123456");
  return { calls: () => calls, state };
}

test("a code check that gets no answer is sent again and signs in", async ({ page }) => {
  const check = await codeCheck(page, call => call === 1 ? "drop" : "ok");
  await expect.poll(() => check.state.signedIn).toBe(true);
  expect(check.calls()).toBe(2);
  await expect(page.locator(".auth-error")).toHaveCount(0);
});

test("a sign-in whose reply was lost still completes when the spent code is refused", async ({ page }) => {
  const check = await codeCheck(page, call => call === 1 ? "lost" : "invalid");
  await expect.poll(() => check.calls()).toBe(2);
  await expect(page.getByText("That code didn't match.", { exact: false })).toHaveCount(0);
  await page.waitForURL(/\/app/u);
});

test("three unanswered code checks keep the code and offer to try again", async ({ page }) => {
  const check = await codeCheck(page, () => "drop");
  await expect(page.getByText("Couldn't reach xMatrix. Your code still works", { exact: false })).toBeVisible();
  expect(check.calls()).toBe(3);
  await expect(page.getByLabel("Login code")).toHaveValue("123456");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => check.calls()).toBe(6);
});

async function recordAppFinishes(page: import("@playwright/test").Page) {
  const finishes: string[] = [];
  await page.route("https://xmatrix-hub.xmatrix.sh/api/auth/app/finish**", route => {
    finishes.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "App finish" });
  });
  return finishes;
}

// The prior happy path began signed out. It could not catch a remembered
// website session completing an app handoff before this visit verifies a code.
for (const { remembered, backup } of [
  { remembered: false, backup: false },
  { remembered: true, backup: false },
  { remembered: true, backup: true },
]) {
  test(`an app handoff waits for this visit's ${backup ? "backup" : "authenticator"} code (remembered session: ${remembered})`, async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true; });
    const state = { signedIn: remembered };
    await hubSessionOnceSignedIn(page, state);
    let verifies = 0;
    await page.route(`**/api/auth/two-factor/verify-${backup ? "backup-code" : "totp"}`, route => {
      verifies += 1;
      if (verifies === 1) return route.fulfill({ status: 401, json: { code: "INVALID_CODE", message: "Invalid code" } });
      state.signedIn = true;
      return route.fulfill({ json: { token: "s", user: { id: "user-1" } } });
    });
    const finishes = await recordAppFinishes(page);
    const pages: string[] = [];
    page.on("framenavigated", frame => { if (frame === page.mainFrame()) pages.push(new URL(frame.url()).pathname); });

    const finish = "https://xmatrix-hub.xmatrix.sh/api/auth/app/finish?flow=f";
    await page.goto(`/login?two_factor=1&continue=${encodeURIComponent(finish)}`);
    if (backup) await page.getByRole("button", { name: "Use a backup code" }).click();
    const input = page.getByLabel(backup ? "Backup code" : "Authentication code", { exact: true });
    await input.fill(backup ? "invalid-backup" : "000000");
    if (backup) await page.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(page.getByText("That code didn't match.", { exact: false })).toBeVisible();
    expect(finishes).toEqual([]);
    await expect(input).toHaveValue("");
    await input.fill(backup ? "valid-backup" : "123456");
    if (backup) await page.getByRole("button", { name: "Verify", exact: true }).click();
    await expect.poll(() => finishes).toEqual([finish]);
    expect(verifies).toBe(2);
    expect(pages).not.toContain("/app");
  });
}

test("starting a two-factor visit over signs out before showing another sign-in", async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true; });
  const state = { signedIn: true };
  await hubSessionOnceSignedIn(page, state);
  let signOuts = 0;
  await page.route("**/api/auth/sign-out", route => {
    signOuts += 1;
    state.signedIn = false;
    return route.fulfill({ json: { success: true } });
  });
  const finishes = await recordAppFinishes(page);
  const finish = "https://xmatrix-hub.xmatrix.sh/api/auth/app/finish?flow=restart";
  await page.goto(`/login?two_factor=1&continue=${encodeURIComponent(finish)}`);
  await page.getByRole("button", { name: "Start over", exact: true }).click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  expect(signOuts).toBe(1);
  expect(finishes).toEqual([]);
  expect(new URL(page.url()).searchParams.get("continue")).toBeNull();
});

async function measureAuthButtonCenterOffset(button: import("@playwright/test").Locator) {
  return button.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const beforeContent = getComputedStyle(el, "::before").content;
    let minLeft = Number.POSITIVE_INFINITY;
    let maxRight = Number.NEGATIVE_INFINITY;
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const r = range.getBoundingClientRect();
        if (r.width > 0) {
          minLeft = Math.min(minLeft, r.left);
          maxRight = Math.max(maxRight, r.right);
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const child = node as HTMLElement;
        if (child.classList.contains("sr-only") || child.classList.contains("auth-last-used")) continue;
        const r = child.getBoundingClientRect();
        if (r.width > 0) {
          minLeft = Math.min(minLeft, r.left);
          maxRight = Math.max(maxRight, r.right);
        }
      }
    }
    const contentCenter = (minLeft + maxRight) / 2;
    const buttonCenter = rect.left + rect.width / 2;
    return { offsetPx: contentCenter - buttonCenter, beforeContent };
  });
}

test("auth action buttons center their label across email, code, two-factor, and password steps", async ({ page }) => {
  await signedOut(page);
  await page.route("**/api/xmatrix/login", route => route.fulfill({ json: { ok: true } }));

  await page.goto("/login");
  const emailBtn = page.getByRole("button", { name: "Continue with email" });
  await expect(emailBtn).toBeVisible();
  const emailMetrics = await measureAuthButtonCenterOffset(emailBtn);
  expect(emailMetrics.beforeContent).toBe("none");
  expect(Math.abs(emailMetrics.offsetPx)).toBeLessThanOrEqual(2);

  for (const provider of ["Continue with Google", "Continue with GitHub"]) {
    const providerMetrics = await measureAuthButtonCenterOffset(page.getByRole("button", { name: provider }));
    expect(providerMetrics.beforeContent).toBe("none");
    expect(Math.abs(providerMetrics.offsetPx)).toBeLessThanOrEqual(2);
  }

  // With "Last used" shown, ::before balances the right-aligned badge so the main label stays centered.
  await page.evaluate(() => window.localStorage.setItem("xmatrix.lastSignInMethod", "email"));
  await page.reload();
  const lastUsedEmailBtn = page.getByRole("button", { name: /Continue with email.*Last used/u });
  await expect(lastUsedEmailBtn).toBeVisible();
  const lastUsedEmailMetrics = await measureAuthButtonCenterOffset(lastUsedEmailBtn);
  expect(lastUsedEmailMetrics.beforeContent).toBe("\"\"");
  expect(Math.abs(lastUsedEmailMetrics.offsetPx)).toBeLessThanOrEqual(2);

  // Provider circles suppress ::before even when marked as last used.
  await page.evaluate(() => window.localStorage.setItem("xmatrix.lastSignInMethod", "google"));
  await page.reload();
  const lastUsedGoogleBtn = page.getByRole("button", { name: /Continue with Google.*Last used/u });
  await expect(lastUsedGoogleBtn).toBeVisible();
  const lastUsedGoogleMetrics = await measureAuthButtonCenterOffset(lastUsedGoogleBtn);
  expect(lastUsedGoogleMetrics.beforeContent).toBe("none");
  expect(Math.abs(lastUsedGoogleMetrics.offsetPx)).toBeLessThanOrEqual(2);

  // Email login-code step.
  await page.evaluate(() => window.localStorage.removeItem("xmatrix.lastSignInMethod"));
  await page.reload();
  await page.getByLabel("Email address").fill("reviewer@example.test");
  await page.getByRole("button", { name: "Continue with email" }).click();
  const otpSignInBtn = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(otpSignInBtn).toBeVisible();
  const otpMetrics = await measureAuthButtonCenterOffset(otpSignInBtn);
  expect(otpMetrics.beforeContent).toBe("none");
  expect(Math.abs(otpMetrics.offsetPx)).toBeLessThanOrEqual(2);

  // Two-factor verification step.
  await page.goto("/login?two_factor=1");
  const verifyBtn = page.getByRole("button", { name: "Verify", exact: true });
  await expect(verifyBtn).toBeVisible();
  const twoFactorMetrics = await measureAuthButtonCenterOffset(verifyBtn);
  expect(twoFactorMetrics.beforeContent).toBe("none");
  expect(Math.abs(twoFactorMetrics.offsetPx)).toBeLessThanOrEqual(2);

  // Password sign-in step.
  await page.goto("/login/password");
  const passwordSignInBtn = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(passwordSignInBtn).toBeVisible();
  const passwordMetrics = await measureAuthButtonCenterOffset(passwordSignInBtn);
  expect(passwordMetrics.beforeContent).toBe("none");
  expect(Math.abs(passwordMetrics.offsetPx)).toBeLessThanOrEqual(2);
});
