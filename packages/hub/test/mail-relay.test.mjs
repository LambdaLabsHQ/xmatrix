import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { isBlockedIp, mailRelay, serve } from "../../../deploy/mail-relay/server.mjs";

const token = "mail_relay_token_0123456789abcdef01234567";
const tokenSha256 = createHash("sha256").update(token).digest("hex");
const mailbox = {
  email: "desk@example.com",
  password: "app-password",
  imapHost: "imap.example.com",
  smtpHost: "smtp.example.com",
  smtpPort: 465,
};

function transport() {
  const calls = [];
  return {
    calls,
    resolve: async (hostname) => {
      calls.push({ resolve: hostname });
      return [{ address: "203.0.113.10", family: 4 }];
    },
    openImap: async (options) => {
      calls.push({ openImap: options.host });
      return {
        list: async () => [{ path: "INBOX" }, { path: "Sent" }],
        status: async (folder) => ({ messages: 3, unseen: 1, uidNext: 9 }),
        mailboxOpen: async () => {},
        search: async () => [7, 8],
        fetchOne: async (uid) => ({
          envelope: { subject: "Hello", from: [{ address: "a@b.co" }], date: new Date("2026-12-01T00:00:00Z") },
          source: Buffer.from("Subject: Hello\r\nFrom: a@b.co\r\n\r\nBody"),
        }),
        logout: async () => {},
      };
    },
    parseMail: async () => ({
      subject: "Hello",
      from: { text: "a@b.co" },
      to: { text: "desk@example.com" },
      date: new Date("2026-12-01T00:00:00Z"),
      messageId: "<id@example>",
      text: "Body",
    }),
    sendMail: async (message) => {
      calls.push({ sendMail: message.to });
      return { messageId: "<out@example>" };
    },
  };
}

function relay() {
  const fake = transport();
  return { handler: mailRelay({ tokenSha256, transport: fake }), fake };
}

const authorized = (body) => ({
  method: "POST",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: JSON.stringify(body),
});

test("blocked addresses include RFC1918 and loopback", () => {
  assert.equal(isBlockedIp("10.0.0.1"), true);
  assert.equal(isBlockedIp("127.0.0.1"), true);
  assert.equal(isBlockedIp("192.168.1.1"), true);
  assert.equal(isBlockedIp("203.0.113.10"), false);
});

test("authorized list_folders returns folder paths", async () => {
  const { handler } = relay();
  const response = await handler(new Request("https://relay.test/v1/list_folders", authorized({ mailbox })));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, data: { folders: ["INBOX", "Sent"] } });
});

test("search and get return summaries and bodies", async () => {
  const { handler } = relay();
  const searched = await handler(new Request("https://relay.test/v1/search", authorized({ mailbox, folder: "INBOX" })));
  assert.equal(searched.status, 200);
  const list = await searched.json();
  assert.equal(list.data.messages.length, 2);
  const got = await handler(new Request("https://relay.test/v1/get", authorized({ mailbox, uid: 8 })));
  assert.equal((await got.json()).data.text, "Body");
});

test("send posts through SMTP transport", async () => {
  const { handler, fake } = relay();
  const response = await handler(new Request("https://relay.test/v1/send", authorized({
    mailbox, to: "to@example.com", subject: "Hi", text: "There",
  })));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.messageId, "<out@example>");
  assert.equal(fake.calls.at(-1).sendMail, "to@example.com");
});

test("unauthorized and private hosts are refused", async () => {
  const { handler, fake } = relay();
  fake.resolve = async () => [{ address: "10.0.0.1", family: 4 }];
  const blocked = await handler(new Request("https://relay.test/v1/list_folders", authorized({ mailbox })));
  assert.equal(blocked.status, 502);
  assert.match((await blocked.json()).error, /blocked/u);
  const denied = await handler(new Request("https://relay.test/v1/list_folders", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  }));
  assert.equal(denied.status, 401);
  assert.equal((await handler(new Request("https://relay.test/health"))).status, 200);
  assert.throws(() => mailRelay({ tokenSha256: "" }), /MAIL_RELAY_TOKEN_SHA256/u);
});

test("node:http server serves health", async () => {
  const { handler } = relay();
  const server = serve(handler, 0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/health`)).status, 200);
  } finally {
    server.close();
  }
});
