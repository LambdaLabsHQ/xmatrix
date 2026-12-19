import assert from "node:assert/strict";
import { test } from "node:test";

import { agentRunAllowed as allowed } from "./support/agent-run-routes.mjs";

test("an Agent Run reaches only the complimentary-Pro routes of the operator surface", () => {
  assert.equal(allowed("GET", "/api/admin/billing-grants/candidate"), true);
  assert.equal(allowed("POST", "/api/admin/billing-grants"), true);
  assert.equal(allowed("POST", "/api/spaces/space-1/billing/redeem"), false);
  // The routes themselves admit only a live Run whose owner is a platform admin.
  assert.equal(allowed("GET", "/api/admin/billing-grants"), false);
  assert.equal(allowed("POST", "/api/admin/billing-grants/candidate"), false);
  assert.equal(allowed("GET", "/api/admin/audit"), false);
  assert.equal(allowed("POST", "/api/admin/agent-launch/handover"), false);
});

test("a code can be pasted from either email format without putting it into links", async () => {
  const { grantCodeDigest, grantCodeEmail, newGrantCode } = await import("../src/billing-grant-code.ts");
  const code = newGrantCode();
  const mail = grantCodeEmail(code, "https://app.test");
  assert.ok(mail.text.includes(code) && mail.html.includes(code));
  assert.ok(!mail.subject.includes(code));
  assert.equal(mail.html.match(/href="([^"]+)"/u)[1], "https://app.test/billing");
  const digest = await grantCodeDigest(code);
  assert.equal(digest, await grantCodeDigest(" " + code.toLowerCase().replaceAll("-", " ") + "\n"));
  await assert.rejects(grantCodeDigest(code.slice(1)), { code: "billing_code_invalid" });
  await assert.rejects(grantCodeDigest(null), { code: "billing_code_invalid" });
});

test("legacy direct grants cannot trigger mail or bind a Space", async () => {
  const { Hono } = await import("hono");
  const { registerIndexRoutesBillingGrants } = await import("../src/index-routes-billing-grants.ts");
  const app = new Hono();
  registerIndexRoutesBillingGrants(app);
  for (const body of [{ spaceId: "a", userId: "b" }, { userId: "b", email: "c@example.org", delivery: "email" }]) {
    const response = await app.request("/api/admin/billing-grants", {
      method: "POST", body: JSON.stringify({ ...body, reference: "feedback", reason: "help" }),
    }, {});
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "invalid_billing_grant");
  }
});
