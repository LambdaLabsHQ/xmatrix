import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import {
  formatNornReplyText,
  formatNornReplyValue,
  nornDelivery,
  nornOutcomeText,
  nornRequestResolution,
  plainAnswer,
  plainResult,
} from "../src/norn-host.ts";
import {
  formatOpenApiOutput,
  rejectOpenApiSecrets,
  stripOpenApiSecrets,
} from "../src/connectors/actions/openapi-catalog.ts";
import { appAction, versionAction } from "../src/connectors/actions/app-store-connect.ts";
import { appWebAction } from "../src/connectors/app-store-connect-web.ts";
import { connectorSettingsDomain } from "../src/settings-domain-connector.ts";
import { NORN_REQUEST_COMMANDS } from "../src/cli-commands-requests.ts";
import { registerIndexRoutesEmailCampaigns } from "../src/index-routes-email-campaigns.ts";
import { unsubscribeToken } from "../src/email-unsubscribe-token.ts";

test("Wave 4 D7-23: canonical Norn reply formatting unwraps plain strings and { text } host reports uniformly across all surfaces", () => {
  const plain = { type: "string", value: "All checks green" };
  const report = { type: "record", fields: { text: { type: "string", value: "Deployed v4" } } };
  const answeredPlain = { tag: "Answered", value: plain };
  const answeredReport = { tag: "Answered", value: report };

  assert.equal(formatNornReplyValue(plain), "All checks green");
  assert.equal(formatNornReplyValue(report), "Deployed v4");
  assert.equal(plainAnswer(plain), "All checks green");
  assert.equal(plainAnswer(report), "Deployed v4");
  assert.equal(plainResult({ type: "variant", name: "Answered", args: [report] }), "Deployed v4");

  assert.equal(nornOutcomeText("@Daniel", answeredPlain), "@Daniel answered: All checks green");
  assert.equal(nornOutcomeText("@claude", answeredReport), "@claude answered: Deployed v4");
  assert.equal(
    nornRequestResolution({ holder: "@claude", actorKind: "agent", reply: answeredReport }).text,
    "Deployed v4",
  );
  assert.equal(formatNornReplyText(answeredReport), "Deployed v4");
  assert.equal(formatNornReplyText(answeredReport, { omitPrivateRead: true }), null);
  assert.equal(formatNornReplyText({ tag: "NoReply" }, { otherwise: "KeepTables" }), "It closed without an answer, so KeepTables.");
  assert.equal(formatNornReplyText({ tag: "Cancelled" }), "The program no longer asks this.");
  assert.equal(formatNornReplyText({ tag: "Revoked" }), "The program lost the authority to ask this.");
});

test("Wave 4 D7-21: nornDelivery and CLI requests align on card-annotation settlement & closed ⟦doc …⟧ tags", async () => {
  const delivery = nornDelivery({
    verb: "run",
    holder: "@claude",
    text: "Run smoke suite",
    about: null,
    context: null,
    options: null,
    by: null,
    delegatedBy: null,
    expect: { type: "string" },
    openedAt: Date.now(),
    settledAt: null,
    reply: null,
  }, "req-123");
  assert.match(delivery.body, /records your answer on this request card under your name/u);
  assert.doesNotMatch(delivery.body, /posts your answer in this conversation/u);

  const cmd = NORN_REQUEST_COMMANDS[0];
  const out = await cmd.run(async () => ({
    requests: [{ requestRef: "req-123", holder: "@claude", text: "Check", by: null, held: true, asked: false }],
  }), { options: {} });
  assert.match(out.stdout, /⟦doc request reply:<ref>⟧<answer>⟦\/doc⟧/u);
});

test("Wave 4 D7-18: shared OpenAPI catalog scrubs accessToken, refreshToken, and Apple review credentials uniformly", () => {
  assert.throws(() => rejectOpenApiSecrets({ nested: { accessToken: "secret" } }));
  assert.throws(() => rejectOpenApiSecrets({ nested: { refreshToken: "secret" } }));
  assert.throws(() => rejectOpenApiSecrets({ demoAccountPassword: "secret" }));
  const cleaned = stripOpenApiSecrets({
    ok: true,
    accessToken: "a",
    refreshToken: "b",
    reviewNote: "secret note",
    demoAccountName: "demo",
  });
  assert.deepEqual(cleaned, { ok: true });
  assert.match(formatOpenApiOutput({ ok: true, refreshToken: "nope" }), /"ok": true/u);
  assert.doesNotMatch(formatOpenApiOutput({ ok: true, refreshToken: "nope" }), /refreshToken/u);
});

test("Wave 4 D7-17: appAction, versionAction, and appWebAction automatically attach approval-time prepare hooks on writes", () => {
  const writeApp = appAction("write", () => ({ app: "com.example.app" }), async () => "ok");
  const readApp = appAction("read", () => ({ app: "com.example.app" }), async () => "ok");
  const writeVer = versionAction("write", () => ({ app: "com.example.app", version: "1.0" }), async () => "ok");
  const writeWeb = appWebAction("write", () => ({ app: "com.example.app" }), async () => ({ summary: "ok" }));

  assert.equal(typeof writeApp.prepare, "function", "appAction('write') must auto-attach prepare");
  assert.equal(readApp.prepare, undefined, "appAction('read') should not require prepare");
  assert.equal(typeof writeVer.prepare, "function", "versionAction('write') must auto-attach prepare");
  assert.equal(typeof writeWeb.prepare, "function", "appWebAction('write') must auto-attach prepare");
});

test("Wave 4 D7-15: connectorSettingsDomain invalidates pre-edit proofs and redacts cross-channel failure reasons", async () => {
  const seenProviderFilters = [];
  const domain = connectorSettingsDomain({
    async connections() {
      return [{
        providerId: "appstoreconnect",
        status: "configured",
        lastCheckedAt: "2026-12-20T00:00:00.000Z",
        credentialFields: ["webSession"],
        credentialUpdatedAt: "2026-12-21T10:00:00.000Z",
      }];
    },
    async readback() { return {}; },
    async save() {},
    async check() {},
    async executions(_reader, providerIds) {
      seenProviderFilters.push(providerIds);
      return [
        {
          id: "ex-old-ok",
          providerId: "appstoreconnect",
          channelId: "ch-open",
          actionId: "privacy",
          status: "completed",
          updatedAt: "2026-12-21T09:00:00.000Z",
        },
        {
          id: "ex-new-closed-fail",
          providerId: "appstoreconnect",
          channelId: "ch-closed",
          actionId: "privacy",
          status: "failed",
          reason: "Sensitive closed-channel failure detail",
          remedy: { kind: "credential", field: "webSession" },
          updatedAt: "2026-12-21T11:00:00.000Z",
        },
      ];
    },
    async verify() {},
  });

  const described = await domain.describe(
    { env: {}, spaceId: "sp", userId: "admin", channelId: "ch-open", since: "2026-12-21T08:00:00.000Z" },
    [{ address: "connector:appstoreconnect/webSession", domain: "connector", path: "appstoreconnect/webSession" }],
  );
  assert.ok(Array.isArray(described));
  assert.deepEqual(seenProviderFilters, [["appstoreconnect"]], "executions query must filter by verified providerId");
  assert.equal(described[0].state, "invalid", "old pre-edit completed execution must be ignored in favor of post-edit evidence");
  assert.equal(described[0].satisfied, false);
  assert.ok(!String(described[0].problem ?? "").includes("Sensitive closed-channel"), "cross-channel failure reason must not leak");
});

test("Wave 4 D7-06: GET /api/email/unsubscribe renders confirmation HTML without mutating DB", async () => {
  const app = new Hono();
  registerIndexRoutesEmailCampaigns(app);
  const env = { BETTER_AUTH_SECRET: "s".repeat(40) };
  const token = await unsubscribeToken(env, "user-1");
  // GET must succeed and render a POST confirmation form without touching PostgreSQL (no DB binding in env!).
  const res = await app.request(
    `https://hub.test/api/email/unsubscribe?u=user-1&t=${token}`,
    { method: "GET" },
    env,
  );
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<form[^>]*method="POST"/iu);
  assert.match(html, new RegExp(`action="/api/email/unsubscribe\\?u=user-1&t=${token}"`, "u"));
});
