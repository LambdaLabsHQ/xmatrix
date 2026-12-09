import assert from "node:assert/strict";
import { test } from "node:test";
import { STRIPE_ACTIONS } from "../src/connectors/actions/stripe.ts";
import { stripeActionCapability } from "../src/connectors/stripe-accounts.ts";
import { connectorActionCatalog } from "../src/connectors/action-catalog.ts";
import { connectorForCommand } from "../src/connectors/registry.ts";
import { usageOf } from "../src/connectors/usage.ts";

const account = "acct_1SbH3vRMzTj9NjJj";

function fixture(reply) {
  const calls = [];
  let connected = [account, "acct_1UMQgmRDtGNQEz6l"];
  const context = {
    credentials: { neverExpose: "stripe-secret-fixture" },
    stripe: {
      accounts: async () => connected,
      request: async (accountId, path) => {
        calls.push({ accountId, path });
        return typeof reply === "function" ? reply(accountId, path) : reply;
      },
    },
  };
  return { context, calls, setAccounts: ids => { connected = ids; } };
}

function parse(action, target, text = "") {
  const input = STRIPE_ACTIONS[action].parse({ target, text });
  assert.equal(typeof input, "object", typeof input === "string" ? input : "");
  return input;
}

test("Stripe REPL gateway actions are admitted as read-only call actions", () => {
  const catalog = connectorActionCatalog("stripe", STRIPE_ACTIONS);
  const expected = ["accounts", "api_schema", "api_read"];
  assert.deepEqual([...catalog.keys()].sort(), [...expected].sort());
  for (const { definition, executor } of catalog.values()) {
    assert.equal(definition.effect, "read");
    assert.equal(executor.effect, "read");
  }
  const usage = usageOf(new Set(["stripe"]));
  assert.equal(usage.length, 1);
  assert.equal(usage[0].actions.length, expected.length);
  assert.equal(usage[0].actions.every(action => action.effect === "read" && action.via === "call"), true);
  assert.equal(connectorForCommand("@stripe:accounts:*")?.id, "stripe");
  assert.equal(connectorForCommand(`@stripe:api_read:${account}:/v1/invoices?status=open`)?.id, "stripe");
});

test("Stripe accounts and api_read enforce account prefix, 5-resource allowlist, and select= projection", async () => {
  const f = fixture((_acct, path) => path.startsWith("/v1/invoices")
    ? { object: "list", has_more: false, data: [{ id: "in_1", amount_due: 1000, status: "open", client_secret: "secret_strip" }] }
    : { id: "pi_1", object: "payment_intent", amount: 500, status: "requires_payment_method" });

  const listed = await STRIPE_ACTIONS.accounts.execute(f.context, parse("accounts", "*"));
  assert.match(listed.summary, /Connected Stripe accounts \(2\):\nacct_1SbH3vRMzTj9NjJj\nacct_1UMQgmRDtGNQEz6l/u);
  assert.doesNotMatch(listed.summary, /stripe-secret-fixture/u);
  f.setAccounts([]);
  assert.match((await STRIPE_ACTIONS.accounts.execute(f.context, {})).summary, /No active OAuth-connected Stripe accounts/u);

  const schema = await STRIPE_ACTIONS.api_schema.execute(f.context, parse("api_schema", "*", "invoices"));
  assert.match(schema.summary, /\/v1\/invoices/u);

  const inv = await STRIPE_ACTIONS.api_read.execute(
    f.context,
    parse("api_read", `${account}:/v1/invoices?status=open&limit=5`, "select=data[].{id,amount_due}"),
  );
  assert.equal(f.calls[0].accountId, account);
  assert.equal(f.calls[0].path, "/v1/invoices?limit=5&status=open");
  assert.deepEqual(inv.data, { body: [{ id: "in_1", amount_due: 1000 }] });
  assert.doesNotMatch(inv.summary, /secret_strip/u);

  for (const [target, text] of [
    ["/v1/invoices", ""],
    ["bad_acct:/v1/invoices", ""],
    [`${account}:/v1/customers`, ""],
    [`${account}:POST:/v1/invoices`, "{}"],
    [`${account}:/v1/payment_intents/cs_live_123`, ""],
    [`${account}:/v1/events/../charges`, ""],
  ]) {
    const parsed = STRIPE_ACTIONS.api_read.parse({ target, text });
    if (typeof parsed !== "string") {
      await assert.rejects(STRIPE_ACTIONS.api_read.execute(f.context, parsed));
    }
  }
});

test("stripeActionCapability enforces account format and endpoint allowlist before any storage or network access", async () => {
  const cap = stripeActionCapability({}, { spaceId: "space-1", channelId: "ch-1", actorUserId: "user-1" });
  await assert.rejects(cap.request("bad_account", "/v1/events?limit=1"), /valid Stripe account ID/u);
  for (const forbidden of [
    "/v1/checkout/sessions",
    "/v1/customers",
    "/v1/charges/ch_123",
    "/v1/payment_intents/pi_123?expand[]=latest_charge",
    "/v1/events/../charges",
    "https://evil.example/v1/events",
  ]) {
    await assert.rejects(cap.request(account, forbidden), /endpoint is unavailable/u, forbidden);
  }
});
