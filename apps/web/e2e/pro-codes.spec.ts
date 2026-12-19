import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestRecords } from "./in-page-api-fixtures";
import { openWorkspaceAs } from "./platform-admin-fixtures";
import { E2E_DESKTOP_CONTEXT, E2E_SPACE, openWorkspaceWithStubs } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("only the recipient chooses the Space, and manual issuance displays the code once", async ({ page }) => {
  await openWorkspaceAs(page, true);
  await fixtureJson(page, "manual", /\/admin\/billing-grants$/u, {
    grant: { status: "issued", sentAt: null }, replayed: false, code: "fixture-private-code",
  });
  await page.goto("/app/personal-sspaceperso/admin?section=users&user=user%3A1");
  await page.getByRole("button", { name: "Issue a Pro code" }).click();
  await page.getByLabel("Reward reference").fill("issue-9");
  await page.getByLabel("Reward reason").fill("Onboarding");
  await page.getByRole("button", { name: "Show code once" }).click();
  await expect(page.getByText("fixture-private-code")).toBeVisible();
  const records = await fixtureRequestRecords(page, "manual");
  expect(records).toHaveLength(1);
  expect(JSON.parse(records[0].body!)).toEqual({
    userId: "user:1", delivery: "manual", reason: "Onboarding", reference: "issue-9", resend: false,
  });
  await page.getByRole("region", { name: "Complimentary Pro" }).getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("fixture-private-code")).toHaveCount(0);
});

test("a Free owner confirms the destination, corrects an invalid code and sees the grant without checkout", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE] });
  const billing = { plan: "free", canManage: true, seats: { used: 1, limit: 3 },
    freeUsage: { acceptedMessages: 12, limit: 500, remaining: 488 }, subscription: null };
  await fixtureJson(page, "free", /\/billing$/u, { billing });
  await fixtureJson(page, "invalid", /\/billing\/redeem$/u,
    { error: "Check the code.", code: "billing_code_invalid" }, { status: 400 });
  await page.goto("/app/personal-sspaceperso/settings?section=billing");
  await page.getByText("Redeem a Pro code", { exact: true }).click();
  const form = page.getByTestId("space-billing").locator("form");
  await expect(form).toContainText(E2E_SPACE.name);
  await form.getByLabel("Pro code").fill("invalid");
  await form.getByRole("button").click();
  await expect(form.getByRole("alert")).toContainText("Check the code");
  await fixtureJson(page, "redeem", /\/billing\/redeem$/u, {
    billing: { ...billing, plan: "pro", subscription: { billingProvider: "grant", status: "active",
      seatQuantity: 1, currentPeriodEnd: "2027-01-10T12:00:00Z", cancelAtPeriodEnd: true } },
  });
  await form.getByLabel("Pro code").fill("fixture-correct-code");
  await form.getByRole("button").click();
  await expect(page.getByText("Pro · complimentary", { exact: true })).toBeVisible();
  const [request] = await fixtureRequestRecords(page, "redeem");
  expect(request.method).toBe("POST");
  expect(JSON.parse(request.body!)).toEqual({ code: "fixture-correct-code" });
  expect(request.url).not.toContain("fixture-correct-code");
  await expect(page).not.toHaveURL(/fixture-correct-code/);
});
