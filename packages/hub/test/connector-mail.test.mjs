import assert from "node:assert/strict";
import { test } from "node:test";
import { providerEgress } from "../src/connectors/provider-egress.ts";
import { MAIL_ACTIONS, verifyMail } from "../src/connectors/actions/mail.ts";
import { mailboxFromCredentials } from "../src/connectors/mail-relay-client.ts";

const relayToken = "mail_relay_token_0123456789abcdef01234567";
const mailbox = {
  email: "desk@example.com",
  password: "app-password",
  imapHost: "imap.example.com",
};

test("mail relay env is required as a complete pair", () => {
  const good = { CONNECTOR_MAIL_RELAY_URL: "https://mail-relay.example.com", CONNECTOR_MAIL_RELAY_TOKEN: relayToken };
  assert.deepEqual(providerEgress(good, "mail"), { origin: "https://mail-relay.example.com", token: relayToken });
  for (const change of [
    { CONNECTOR_MAIL_RELAY_URL: undefined },
    { CONNECTOR_MAIL_RELAY_TOKEN: undefined },
    { CONNECTOR_MAIL_RELAY_TOKEN: "short" },
    { CONNECTOR_MAIL_RELAY_URL: "http://mail-relay.example.com" },
  ]) {
    assert.equal(providerEgress({ ...good, ...change }, "mail"), undefined);
  }
});

test("mailbox credentials refuse empty hosts", () => {
  assert.throws(() => mailboxFromCredentials({ email: "a@b.co", password: "x" }), /IMAP host/u);
  assert.deepEqual(mailboxFromCredentials(mailbox), mailbox);
});

test("search parse accepts INBOX and a query", () => {
  const parsed = MAIL_ACTIONS.search.parse({ target: "INBOX", text: "invoice" });
  assert.deepEqual(parsed, { folder: "INBOX", query: "invoice" });
  assert.equal(typeof MAIL_ACTIONS.send.parse({ target: "not-an-email", text: "Hi\nBody" }), "string");
});

test("verifyMail calls list_folders on the relay", async () => {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init.body });
    return new Response(JSON.stringify({ ok: true, data: { folders: ["INBOX"] } }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  };
  try {
    await verifyMail(mailbox, undefined, { origin: "https://mail-relay.example.com", token: relayToken });
    assert.match(calls[0].url, /\/v1\/list_folders$/u);
    assert.match(calls[0].body, /desk@example.com/u);
  } finally {
    globalThis.fetch = original;
  }
});
