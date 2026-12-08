import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { deriveSmtpHost, htmlToPlainText, isBlockedIp, mailRelay, serve } from "../../../deploy/mail-relay/server.mjs";

const token = "mail_relay_token_0123456789abcdef01234567";
const tokenSha256 = createHash("sha256").update(token).digest("hex");
const mailbox = {
  email: "desk@example.com",
  password: "app-password",
  imapHost: "imap.example.com",
  smtpHost: "smtp.example.com",
  smtpPort: 465,
};

function transport(overrides = {}) {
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
        status: async (_folder) => ({ messages: 3, unseen: 1, uidNext: 9 }),
        mailboxOpen: async () => {},
        search: async (criteria) => {
          calls.push({ search: criteria });
          return [7, 8];
        },
        fetchOne: async (_uid) => ({
          envelope: { subject: "Hello", from: [{ address: "a@b.co" }], date: new Date("2026-12-01T00:00:00Z") },
          source: Buffer.from("Subject: Hello\r\nFrom: a@b.co\r\n\r\nBody"),
        }),
        logout: async () => {},
      };
    },
    parseMail: async () => ({
      subject: "Hello",
      from: { text: "a@b.co" },
      replyTo: { text: "reply@b.co" },
      to: { text: "desk@example.com" },
      date: new Date("2026-12-01T00:00:00Z"),
      messageId: "<id@example>",
      text: "Body",
    }),
    sendMail: async (message) => {
      calls.push({ sendMail: message.to, host: message.host });
      return { messageId: "<out@example>" };
    },
    ...overrides,
  };
}

function relay(overrides = {}) {
  const fake = transport(overrides);
  return { handler: mailRelay({ tokenSha256, transport: fake }), fake };
}

const authorized = (body) => ({
  method: "POST",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: JSON.stringify(body),
});

test("blocked addresses cover RFC1918, loopback, CGNAT, link-local and IPv6-mapped ranges", () => {
  for (const blocked of [
    "10.0.0.1", "127.0.0.1", "100.64.0.1", "169.254.169.254", "172.16.0.1", "192.168.1.1",
    "::1", "fe80::1", "febf::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe", "64:ff9b::1",
  ]) {
    assert.equal(isBlockedIp(blocked), true, `expected ${blocked} to be blocked`);
  }
  assert.equal(isBlockedIp("203.0.113.10"), false);
  assert.equal(isBlockedIp("2606:2800:220:1:248:1893:25c8:1946"), false);
});

test("deriveSmtpHost maps regional NetEase, overseas hwimap, and standard IMAP hosts", () => {
  assert.equal(deriveSmtpHost("imap.qiye.163.com"), "smtp.qiye.163.com");
  assert.equal(deriveSmtpHost("imaphz.qiye.163.com"), "smtphz.qiye.163.com");
  assert.equal(deriveSmtpHost("hwimap.qiye.163.com"), "hwsmtp.qiye.163.com");
  assert.equal(deriveSmtpHost("hwhzimap.qiye.163.com"), "hwhzsmtp.qiye.163.com");
  assert.equal(deriveSmtpHost("hwimap.exmail.qq.com"), "hwsmtp.exmail.qq.com");
});

test("authorized list_folders returns folder paths", async () => {
  const { handler } = relay();
  const response = await handler(new Request("https://relay.test/v1/list_folders", authorized({ mailbox })));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, data: { folders: ["INBOX", "Sent"] } });
});

test("search uses TEXT criteria and get returns plain text or stripped HTML", async () => {
  const { handler, fake } = relay({
    parseMail: async () => ({
      subject: "Verify",
      from: { text: "noreply@example.com" },
      replyTo: { text: "support@example.com" },
      to: { text: "desk@example.com" },
      date: new Date("2026-12-01T00:00:00Z"),
      messageId: "<html@example>",
      text: "",
      html: "<style>p{color:red}</style><p>Hello &amp; welcome</p><br><div>Code: 123456</div>",
    }),
  });
  const searched = await handler(new Request("https://relay.test/v1/search", authorized({ mailbox, folder: "INBOX", query: "Verify" })));
  assert.equal(searched.status, 200);
  const list = await searched.json();
  assert.equal(list.data.messages.length, 2);
  assert.deepEqual(fake.calls.find((c) => "search" in c)?.search, { text: "Verify" });
  const got = await handler(new Request("https://relay.test/v1/get", authorized({ mailbox, uid: 8 })));
  const body = await got.json();
  assert.equal(body.data.replyTo, "support@example.com");
  assert.equal(body.data.text, "Hello & welcome\n\nCode: 123456");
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

test("htmlToPlainText decodes HTML entities in a single pass without double-unescaping or ReDoS", () => {
  assert.equal(
    htmlToPlainText("<p>&amp;lt;script&amp;gt; &amp;quot;hi&amp;quot; &amp;#39;x&amp;#39; &amp;amp; &lt;b&gt;&apos;ok&apos;&lt;/b&gt;</p>"),
    "&lt;script&gt; &quot;hi&quot; &#39;x&#39; &amp; <b>'ok'</b>",
  );
  assert.equal(
    htmlToPlainText("<script type=\"text/javascript\">alert(1)</script >Visible<style>body{}</style>Text"),
    "Visible Text",
  );
  assert.equal(htmlToPlainText("Before<script>unclosed tail"), "Before");

  const start = performance.now();
  assert.equal(htmlToPlainText(`${"<script>".repeat(5_000)}`), "");
  assert.equal(htmlToPlainText(`${"<".repeat(15_000)}`).length, 15_000);
  assert.equal(htmlToPlainText(`${" ".repeat(25_000)}x`), "x");
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 300, `expected linear-time htmlToPlainText, took ${elapsedMs.toFixed(1)}ms`);
});
