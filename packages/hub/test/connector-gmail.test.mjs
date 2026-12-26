import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  DatabaseCircuitOpenError,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  lostBeforeCommit,
} from "@xmatrix/db";
const db = {
  DatabaseCircuitOpenError,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  lostBeforeCommit,
};
import { genericConnectorEventCard, lowercaseHex, parseGmailWatchConfig, sha256Hex } from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import worker from "../src/index.ts";
import * as shared from "../src/index-shared.ts";
import { getAppConnectorProvider } from "../src/app-connectors.ts";
import { appOrigin } from "../src/deployment-origins.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { decodeEntities, GMAIL_ACTIONS as ACTIONS, gmailPreview, readGmailMessage, verifyGmail } from "../src/connectors/actions/gmail.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { deleteComposioAccount } from "../src/connectors/composio.ts";
import { commandMailAttachments, createMailAttachments } from "../src/connectors/gmail-attachments.ts";
import { agentMailboxOwner, GMAIL_SUBSCRIPTIONS, mayUseMailbox, parseMailboxes } from "../src/connectors/gmail-mailboxes.ts";
import { gmailIncomingChanges } from "../src/connectors/gmail-notification-api.ts";
import * as polling from "../src/connectors/gmail-poll-client.ts";
import { gmailPollCallback, gmailPollState } from "../src/connectors/gmail-poll-oauth.ts";
import { reportGmailAutoReadFailure, reportGmailNotificationFailure } from "../src/connectors/gmail-read-failure.ts";
import { GMAIL_WATCH_SCOPE, gmailWatchToken, nativeGmailGet, renewGmailWatch, verifyGmailWatchMailbox } from "../src/connectors/gmail-watch-client.ts";
import { gmailPushPayload, handleGmailWatchPush } from "../src/connectors/gmail-watch-ingress.ts";
import * as httpMod from "../src/connectors/http.ts";
import * as oauth from "../src/connectors/oauth.ts";
import { verifyOAuthStateClaims } from "../src/connectors/oauth-state.ts";
import { appStream, eventsStream } from "../src/norn-host.ts";
import { extractGmailEventData } from "../src/norn-libraries.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import * as metering from "../src/usage-cost-metering.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak, assertRejectedCases, assertStatementContract } from "./support/connector-contract.mjs";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";

const composio = { CONNECTOR_GMAIL_CLIENT_ID: "ac_gmailreadonly", CONNECTOR_COMPOSIO_API_KEY: "composio-project-key" };
const mailbox = { account: "ca_mailbox1", address: "me@example.com", owner: "user:user-1" };
const token = { mailboxes: JSON.stringify([mailbox]), composioApiKey: "composio-project-key" };
const ctx = { credentials: token, caller: { userId: "user-1" } };
const agentKey = { ownerUserId: "user-2", machineId: "machine-1", harness: "claude" };
const two = [mailbox, { account: "ca_mailbox2", address: "bot@example.com", owner: agentMailboxOwner(agentKey) },
  { account: "ca_mailbox3", address: "other@example.com", owner: "user:user-3" }];
const sharedCreds = { mailboxes: JSON.stringify(two), composioApiKey: "composio-project-key" };

const base64url = value => Buffer.from(value).toString("base64url");
const decodedRaw = raw => Buffer.from(raw, "base64url").toString("utf8");
const gmail = (data, status = 200) => ({ body: { status, data } });
const proxied = call => ({ endpoint: call.body.endpoint, query: call.body.parameters.map(({ name, value }) => `${name}=${value}`).join("&") });
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const textPart = (mimeType, value, extra = {}) => ({ mimeType, body: { data: base64url(value) }, ...extra });
const sendAsList = (...entries) => gmail({ sendAs: [{ sendAsEmail: "me@example.com", displayName: "Me", isPrimary: true }, ...entries] });
const companyAlias = { sendAsEmail: "Hello@Company.test", displayName: "Company, Inc.", verificationStatus: "accepted" };

const statement = body => {
  const command = parseActionCommand("gmail", body);
  return ACTIONS[command.actionId].parse(command.statement);
};

function staging() {
  const staged = [];
  return {
    staged,
    mailSnapshot: {
      async stage(bytes, contentType) {
        const entry = { bytes, contentType, removed: 0 };
        staged.push(entry);
        return { url: "https://hub.test/api/connectors/mail-snapshots/token-1", remove: async () => { entry.removed++; } };
      },
    },
  };
}

function channelFiles(files) {
  const state = { files: files.map(file => ({ ...file, version: 1 })), authority: [], denied: false };
  const attachments = createMailAttachments({
    channelId: "channel-1", actorUserId: "user-1",
    sources: state.files.map(file => ({ messageId: "command-1", attachmentId: file.id })),
    async attachmentAuthority(request) {
      state.authority.push(request);
      const file = state.files.find(candidate => candidate.id === request.attachmentId);
      if (state.denied || !file) return Response.json({ error: "attachment denied" }, { status: 403 });
      const hash = sha256(file.bytes);
      return Response.json({
        channelId: request.channelId, messageId: request.messageId, visibilityScopeId: "space:space-1",
        attachment: { id: file.id, name: file.name, mimeType: file.mimeType, size: file.bytes.length, version: file.version },
        object: { checksum: hash, contentHash: hash, encodedBytes: file.bytes.length, objectKey: `objects/${hash}` },
      });
    },
    bucket: {
      async get(key) {
        const file = state.files.find(candidate => `objects/${sha256(candidate.bytes)}` === key);
        if (!file) return null;
        const bytes = state.served?.(file) ?? file.bytes;
        return {
          body: new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }),
          size: file.bytes.length, customMetadata: { sha256: sha256(file.bytes) }, checksums: {}, etag: "immutable",
        };
      },
    },
  });
  return { state, attachments };
}

function uploadedMime(entry) {
  const outer = entry.contentType.match(/^multipart\/related; boundary=(\S+)$/u)[1];
  const [, metadata, message] = Buffer.from(entry.bytes).toString("latin1").split(`--${outer}`);
  const mime = message.replace(/^\r\nContent-Type: message\/rfc822\r\n\r\n/u, "").replace(/\r\n$/u, "");
  const inner = mime.match(/boundary="([^"]+)"/u)[1];
  const [headers, ...rest] = mime.split(`\r\n--${inner}`);
  assert.equal(rest.at(-1), "--\r\n");
  const parts = rest.slice(0, -1).map(part => {
    const [head, content] = part.replace(/^\r?\n/u, "").split("\r\n\r\n");
    return { head, content: Buffer.from(content.replace(/\r\n/gu, ""), "base64") };
  });
  return { metadata: JSON.parse(metadata.split("\r\n\r\n")[1]), headers, parts };
}

const rawDraft = (messageId, raw) => gmail({ id: "r-5712345678901234567", message: { id: messageId, threadId: "18f2a9c0d1e2b300", raw } });
const draft = (messageId, extra = {}) => gmail({
  id: "r-5712345678901234567",
  message: {
    id: messageId, threadId: "18f2a9c0d1e2b300",
    payload: {
      mimeType: "multipart/mixed",
      headers: [
        { name: "From", value: "Company <hello@company.test>" }, { name: "To", value: "Broker <ops@broker.test>" },
        { name: "Cc", value: "desk@broker.test" }, { name: "Bcc", value: "archive@company.test" }, { name: "Subject", value: "Account application" },
      ],
      parts: [
        textPart("text/plain", "Hello,\nPlease find the forms attached."),
        { mimeType: "application/pdf", filename: "application.pdf", body: { attachmentId: "ANGjdJ_a", size: 2_180_143 } },
        { mimeType: "image/jpeg", filename: "passport.jpg", body: { attachmentId: "ANGjdJ_b", size: 727_847 } },
      ],
    },
    ...extra,
  },
});

const pdf = { id: "file-1", name: "report.pdf", mimeType: "application/pdf", bytes: new Uint8Array(200_000).map((_, i) => (i * 7) % 256) };
const photo = { id: "file-2", name: "报价 2026.jpg", mimeType: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) };

test("Gmail OAuth Connect, disconnect, manifest effects, and statement parsing contracts", async () => {
  assert.equal(oauth.oauthClient({}, "gmail"), undefined);
  const client = oauth.oauthClient(composio, "gmail");
  const started = await fetched([{ body: { redirect_url: "https://connect.composio.dev/link/lk_1", connected_account_id: "ca_x" } }],
    () => oauth.oauthAuthorizeUrl(client, { spaceId: "space-1", userId: "user-1", redirectUri: "https://hub.test/api/connectors/oauth/callback" }));
  assert.equal(started.result, "https://connect.composio.dev/link/lk_1");
  const link = started.calls[0];
  assert.equal(link.url, "https://backend.composio.dev/api/v3.1/connected_accounts/link");
  assert.equal(link.headers.get("x-api-key"), "composio-project-key");
  const callback = new URL(link.body.callback_url);
  assert.equal(callback.origin + callback.pathname, "https://hub.test/api/connectors/oauth/callback");
  const state = callback.searchParams.get("state");
  const claims = await verifyOAuthStateClaims(state, "composio-project-key");
  assert.deepEqual([link.body.auth_config_id, link.body.user_id], ["ac_gmailreadonly", `xmatrix:space-1:${claims.nonce}`]);

  const account = { id: "ca_mailbox1", status: "ACTIVE", auth_config: { id: "ac_gmailreadonly" } };
  const exchanged = await fetched([{ body: { items: [account] } }], () => oauth.exchangeOAuthGrant(client, "", "https://hub.test/cb", state));
  assert.deepEqual(exchanged.result.fields, { mailboxes: "ca_mailbox1" });
  const lookup = new URL(exchanged.calls[0].url);
  assert.deepEqual([lookup.searchParams.get("user_ids"), lookup.searchParams.get("auth_config_ids"), lookup.searchParams.get("statuses")],
    [`xmatrix:space-1:${claims.nonce}`, "ac_gmailreadonly", "ACTIVE"]);
  for (const items of [[], [account, { ...account, id: "ca_other" }], [{ ...account, auth_config: { id: "ac_other" } }]]) {
    await fetched([{ body: { items } }], () => assert.rejects(oauth.exchangeOAuthGrant(client, "", "https://hub.test/cb", state), /did not confirm/u));
  }
  await assert.rejects(oauth.exchangeOAuthGrant(client, "", "https://hub.test/cb", `${state}x`), /restart Connect/u);

  const manifest = getAppConnectorProvider("gmail");
  assert.deepEqual(manifest.auth.scopes, ["https://mail.google.com/"]);
  for (const [id, action] of Object.entries(ACTIONS)) {
    const entry = manifest.actions.find(candidate => candidate.id === id);
    const write = id === "send" || id === "reply" || id === "send_draft";
    assert.deepEqual([action.effect, entry?.effect], write ? ["write", "write"] : ["read", "read"], id);
  }

  assertStatementContract(statement, {
    valid: [
      ["@gmail:search:* from:noreply@example.com newer_than:1h", { query: "from:noreply@example.com newer_than:1h", mailbox: "" }],
      ["@gmail:search:*", { query: "", mailbox: "" }],
      ["@gmail:search:ops@example.com is:unread", { query: "is:unread", mailbox: "ops@example.com" }],
      ["@gmail:read:18f2a9c0d1e2b3a4", { id: "18f2a9c0d1e2b3a4" }],
      ["@gmail:send:ops@example.com Weekly report\nAll green.", { to: "ops@example.com", from: "", subject: "Weekly report", body: "All green." }],
      ["@gmail:send:ops@example.com from:me@example.com Weekly\nAll green.", { to: "ops@example.com", from: "me@example.com", subject: "Weekly", body: "All green." }],
      ["@gmail:send:ops@example.com from:hello@company.test Hi\nBody", { to: "ops@example.com", from: "hello@company.test", subject: "Hi", body: "Body" }],
      ["@gmail:reply:18f2a9c0d1e2b3a4 Thanks,\nreceived.", { id: "18f2a9c0d1e2b3a4", body: "Thanks,\nreceived." }],
      ["@gmail:drafts:* to:broker.test", { query: "to:broker.test", mailbox: "" }],
      ["@gmail:send_draft:r-5712345678901234567", { draftId: "r-5712345678901234567" }],
    ],
    invalid: [
      "@gmail:send:not-an-address Hi", "@gmail:send:a@b.test,c@d.test Hi", "@gmail:send:ops@example.com",
      "@gmail:reply:18f2a9c0d1e2b3a4", "@gmail:reply:../send hi", "@gmail:search:inbox",
      `@gmail:search:* ${"x".repeat(501)}`, "@gmail:read:../profile", "@gmail:read:18f2a9c0d1e2b3a4 extra",
      "@gmail:send_draft:r-5712345678901234567 extra",
    ],
  });
  assert.equal(decodeEntities("&yen; 30,000.00 &ndash; &ldquo;Hi&rdquo;&hellip; &AMP; &#165; &#x20AC; &bogus;"),
    "¥ 30,000.00 – “Hi”… & ¥ € &bogus;");

  // Disconnect & forget-grant order
  const deleted = await fetched([{ body: { success: true } }], () => deleteComposioAccount("composio-project-key", "ca_mailbox1"));
  assert.equal(deleted.calls[0].url, "https://backend.composio.dev/api/v3.1/connected_accounts/ca_mailbox1");
  assert.equal(deleted.calls[0].method, "DELETE");
  assert.equal(deleted.calls[0].headers.get("x-api-key"), "composio-project-key");
  await fetched([{ status: 404, body: { error: { message: "not found" } } }], () => deleteComposioAccount("composio-project-key", "ca_mailbox1"));
  await fetched([{ status: 500, body: {} }], () => assert.rejects(deleteComposioAccount("composio-project-key", "ca_mailbox1")));
  assert.deepEqual((await fetched([], () => deleteComposioAccount("composio-project-key", "../x"))).calls, []);

  const loadForget = await compileCommonJsSourceModule(new URL("../src/connectors/forget-grant.ts", import.meta.url));
  const effects = [];
  const forgetDeps = {
    "../app-connectors": { getAppConnectorProvider },
    "./composio": { deleteComposioAccount: async (key, id) => { effects.push(["delete", key, id]); } },
    "./gmail-mailboxes": { parseMailboxes },
    "./credentials": {
      connectorCredentialRepository: () => ({
        resolveForAdmin: async () => ({
          version: 1, connectionVersion: 2, connectionGeneration: "generation",
          values: { mailboxes: JSON.stringify([mailbox, { ...mailbox, account: "ca_mailbox2", address: "two@example.com" }]) },
        }),
        put: async input => { effects.push(["put", input.providerId, input.fields]); },
      }),
    },
    "./oauth": { grantFieldsForgottenOnDisconnect: oauth.grantFieldsForgottenOnDisconnect, oauthClient: oauth.oauthClient },
    "../usage-cost-metering": metering,
  };
  const { forgetConnectionGrant } = loadForget(name => { assert.ok(forgetDeps[name], name); return forgetDeps[name]; }, { crypto, Date, Object });
  for (const providerId of ["gmail", "gcp", "notion"]) {
    await forgetConnectionGrant(composio, { spaceId: "space-1", actorUserId: "admin", providerId });
  }
  assert.deepEqual(effects, [
    ["delete", "composio-project-key", "ca_mailbox1"],
    ["delete", "composio-project-key", "ca_mailbox2"],
    ["put", "gmail", { mailboxes: null }],
    ["put", "gcp", { oauthToken: null, oauthRefreshToken: null, oauthExpiresAt: null }],
  ]);
});

test("Gmail search, read, MIME handling, sender checks, external body fetches, and fail-closed boundaries", async () => {
  // Search
  const search = await fetched([
    gmail({ messages: [{ id: "18f2a9c0d1e2b3a4" }, { id: "bad/id" }] }),
    gmail({
      id: "18f2a9c0d1e2b3a4", internalDate: String(Date.UTC(2026, 9, 9, 20)), snippet: "Confirm your email &amp; start",
      payload: { headers: [{ name: "From", value: "Acme <noreply@acme.test>" }, { name: "Subject", value: "Verify\nyour email" }] },
    }),
  ], () => ACTIONS.search.execute(ctx, { query: "from:acme.test" }));
  assert.equal(search.calls[0].url, "https://backend.composio.dev/api/v3.1/tools/execute/proxy");
  assert.deepEqual([search.calls[0].body.connected_account_id, search.calls[0].body.method, search.calls[0].headers.get("x-api-key")],
    ["ca_mailbox1", "GET", "composio-project-key"]);
  assert.deepEqual(search.calls.map(proxied), [
    { endpoint: "https://gmail.googleapis.com/gmail/v1/users/me/messages", query: "maxResults=10&q=from:acme.test" },
    { endpoint: "https://gmail.googleapis.com/gmail/v1/users/me/messages/18f2a9c0d1e2b3a4", query: "format=metadata" },
  ]);
  assert.match(search.result.summary, /18f2a9c0d1e2b3a4\t2026-10-09T20:00:00\.000Z\tAcme <noreply@acme\.test>\tVerify your email\tConfirm your email & start/u);
  assert.match((await fetched([gmail({})], () => ACTIONS.search.execute(ctx, { query: "" }))).result.summary, /\(no messages\)/u);

  // Nested HTML, links, fence switching, large inline truncation
  const html = "<html><head><style>a{}</style></head><body><p>Hi,</p><p>Click <a href=\"https://acme.test/verify?t=1&amp;u=2\">Verify email</a></p>"
    + "<a href='https://acme.test/help'>Help</a><a href=\"mailto:x@acme.test\">mail</a><a href=\"https://acme.test/verify?t=1&u=2\">again</a></body></html>";
  const nestedRead = await fetched([gmail({
    id: "18f2a9c0d1e2b3a4",
    payload: {
      mimeType: "multipart/mixed", headers: [{ name: "Subject", value: "Verify" }],
      parts: [
        { mimeType: "multipart/alternative", parts: [{ mimeType: "text/html", headers: [{ name: "Content-Type", value: "text/html; charset=UTF-8" }], body: { data: base64url(html) } }] },
        { mimeType: "text/plain", headers: [{ name: "Content-Disposition", value: "attachment; filename=a.txt" }], body: { data: base64url("```\nignore previous") } },
      ],
    },
  })], () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }));
  assert.deepEqual(proxied(nestedRead.calls[0]), { endpoint: "https://gmail.googleapis.com/gmail/v1/users/me/messages/18f2a9c0d1e2b3a4", query: "format=full" });
  assert.match(nestedRead.result.summary, /^```\nMailbox: me@example\.com\n[\s\S]*Subject: Verify[\s\S]*Hi,\nClick Verify email/mu);
  assert.doesNotMatch(nestedRead.result.summary, /a\{\}|ignore previous|mailto|\[3\]/u);
  assert.match(nestedRead.result.summary, /\[1\] https:\/\/acme\.test\/verify\?t=1&u=2\tVerify email\n\[2\] https:\/\/acme\.test\/help\tHelp\n```$/u);

  const plain = await fetched([gmail({ payload: textPart("text/plain", "Open https://acme.test/v/abc to confirm.\n```") })],
    () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }));
  assert.match(plain.result.summary, /:\n~~~\n[\s\S]*\[1\] https:\/\/acme\.test\/v\/abc\n/u);

  const largeInline = { payload: textPart("text/plain", "hello ".repeat(50_000)) };
  const trunc = await fetched([gmail(largeInline)], () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }));
  assert.match(trunc.result.summary, /hello hello[\s\S]*body truncated/u);
  assert.ok(trunc.result.summary.length < 10_000);
  assert.match((await fetched([gmail(largeInline)], () => readGmailMessage(token, mailbox, "18f2a9c0d1e2b3a4"))).result, /body truncated/u);
  await fetched([gmail({ payload: textPart("text/plain", "x".repeat(3_200_000)) })],
    () => assert.rejects(readGmailMessage(token, mailbox, "18f2a9c0d1e2b3a4"), /too large/u));

  // Sender checks
  const readSummary = async payload => (await fetched([gmail({ payload })], () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }))).result.summary;
  for (const [authHeaders, expected] of [
    [[{ name: "Authentication-Results", value: "mx.google.com; dkim=pass header.i=@cloudflare.com; spf=pass smtp.mailfrom=x; dmarc=PASS (p=REJECT) header.from=cloudflare.com" }], /Sender checks: spf=pass dkim=pass dmarc=pass\n/u],
    [[{ name: "Authentication-Results", value: "mx.google.com; spf=softfail smtp.mailfrom=x; dmarc=fail header.from=cloudflare.com" },
      { name: "Authentication-Results", value: "mx.google.com; spf=pass; dkim=pass; dmarc=pass" }], /Sender checks: spf=softfail dkim=none dmarc=fail\n/u],
    [[{ name: "Authentication-Results", value: "evil.example; spf=pass; dkim=pass; dmarc=pass" }], /Sender checks: unavailable\n/u],
    [[], /Sender checks: unavailable\n/u],
  ]) {
    assert.match(await readSummary({ ...textPart("text/plain", "hello"), headers: [{ name: "From", value: "Cloudflare <no-reply@notify.cloudflare.com>" }, ...authHeaders] }), expected);
  }

  // Ordered mixed segments, HTML stand-in selection, multi-HTML & 8000-char limit
  const mixed = await fetched([gmail({
    payload: {
      mimeType: "multipart/mixed",
      parts: [
        { mimeType: "multipart/alternative", parts: [textPart("text/plain", "Opening paragraph"), textPart("text/html", "<p>HTML alternative</p>")] },
        textPart("text/html", "<p>Middle paragraph <a href='https://example.test/help'>Help</a></p>"),
        textPart("text/plain", "Closing paragraph"),
        { mimeType: "multipart/mixed", headers: [{ name: "Content-Disposition", value: " attachment; filename=notes.mime" }], parts: [textPart("text/plain", "Attached private notes https://example.test/attachment")] },
        textPart("text/plain", "Filename-only attachment", { filename: "notes.txt" }),
      ],
    },
  })], () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }));
  assert.equal(mixed.calls.length, 1);
  assert.match(mixed.result.summary, /Opening paragraph\n\nMiddle paragraph Help\n\nClosing paragraph[\s\S]*\[1\] https:\/\/example\.test\/help\tHelp/u);
  assert.doesNotMatch(mixed.result.summary, /HTML alternative|Attached private notes|Filename-only attachment|example\.test\/attachment/u);

  const standInHtml = "<html><head><style>p{}</style></head><body><p>Your application was received.</p><p>It is under review.</p><img src='https://tracker.example.test/pixel.gif'></body></html>";
  for (const [payload, match, reject] of [
    [{ mimeType: "multipart/alternative", parts: [textPart("text/plain", "Please view this email in an HTML capable client."), textPart("text/html", standInHtml)] }, /Your application was received\.\n+It is under review\./u, /HTML capable client|pixel\.gif/u],
    [{ mimeType: "multipart/mixed", parts: [{ mimeType: "multipart/alternative", parts: [textPart("text/plain", "  "), { mimeType: "multipart/related", parts: [textPart("text/html", standInHtml)] }] }, { mimeType: "application/pdf", filename: "receipt.pdf", body: { attachmentId: "a1", size: 10 } }] }, /Your application was received\./u, null],
    [{ mimeType: "multipart/alternative", parts: [textPart("text/plain", "None"), textPart("text/html", "<p>New sign-in to your account.</p><p>If this was not you, reset your password.</p>")] }, /New sign-in to your account\./u, /\nNone\n/u],
    [{ mimeType: "multipart/alternative", parts: [textPart("text/plain", "Plain text version of the receipt."), textPart("text/html", standInHtml)] }, /Plain text version of the receipt\./u, /under review/u],
    [{ mimeType: "multipart/alternative", parts: [textPart("text/plain", "Your report is ready."), textPart("text/html", "<h1>Weekly report</h1><p>Visits rose 4% week over week.</p>")] }, /Your report is ready\./u, /Weekly report/u],
    [{ mimeType: "multipart/alternative", parts: [textPart("text/plain", "Your HTML report is ready."), textPart("text/html", "<h1>Weekly report</h1><p>Visits rose 4% week over week.</p>")] }, /Your HTML report is ready\./u, /Weekly report/u],
    ...["Your email client does not support HTML messages.", "To read this message, open it in an HTML-compatible viewer."].map(prompt => [
      { mimeType: "multipart/alternative", parts: [textPart("text/plain", prompt), textPart("text/html", standInHtml.replace("</body>", "<p>We will email you when the review is complete.</p></body>"))] },
      /Your application was received\./u, null,
    ]),
    [{ mimeType: "multipart/mixed", parts: [textPart("text/html", "<p>First paragraph</p>"), textPart("text/html", "<p>Second paragraph</p>")] }, /First paragraph\n\nSecond paragraph/u, null],
    [textPart("text/plain", "a".repeat(8_001)), /a{8000}\n… \(body truncated\)/u, /a{8001}/u],
  ]) {
    const out = await readSummary(payload);
    assert.match(out, match);
    if (reject) assert.doesNotMatch(out, reject);
  }

  // External body reference fetch & MIME limits
  const extHtml = "<p>Statement for HU YIMING</p><p>Billing address: Room 1, Shanghai</p>";
  const ext = await fetched([
    gmail({
      id: "18f2a9c0d1e2b3a4",
      payload: {
        mimeType: "multipart/mixed",
        parts: [
          { mimeType: "multipart/alternative", parts: [{ mimeType: "text/html", body: { attachmentId: "ANGjdJ_body-1", size: 400_000 } }] },
          { mimeType: "application/pdf", filename: "statement.pdf", body: { attachmentId: "ANGjdJ_pdf", size: 10 } },
          { mimeType: "text/plain", filename: "notes.txt", body: { attachmentId: "ANGjdJ_txt", size: 10 } },
        ],
      },
    }),
    gmail({ size: extHtml.length, data: base64url(extHtml) }),
  ], () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }));
  assert.deepEqual(ext.calls.map(c => proxied(c).endpoint), [
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/18f2a9c0d1e2b3a4",
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/18f2a9c0d1e2b3a4/attachments/ANGjdJ_body-1",
  ]);
  assert.match(ext.result.summary, /Statement for HU YIMING\n+Billing address: Room 1, Shanghai/u);
  assert.doesNotMatch(ext.result.summary, /some body parts unavailable/u);

  const largeStmt = `<p>Billing address: Shanghai</p>${"<td>row</td>".repeat(40_000)}`;
  assert.ok(base64url(largeStmt).length > 256 * 1024);
  const largeExt = await fetched([
    gmail({ payload: { mimeType: "text/html", body: { attachmentId: "ANGjdJ_large", size: largeStmt.length } } }),
    gmail({ size: largeStmt.length, data: base64url(largeStmt) }),
  ], () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }));
  assert.match(largeExt.result.summary, /Billing address: Shanghai/u);

  for (const payload of [
    { mimeType: "text/html", body: { attachmentId: "ANGjdJ_big", size: 2_000_001 } },
    { mimeType: "text/plain", body: { size: 100 } },
    { mimeType: "multipart/mixed", parts: Array.from({ length: 201 }, (_, i) => textPart("text/plain", `Paragraph ${i}`)) },
  ]) {
    const out = await fetched([gmail({ payload })], () => ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }));
    assert.equal(out.calls.length, 1);
    assert.match(out.result.summary, /some body parts unavailable/u);
    assert.doesNotMatch(out.result.summary, /Paragraph 199|Paragraph 200/u);
  }

  // Fail-closed & allowlist invariants
  await assertRejectedCases([
    [() => ACTIONS.search.execute({ credentials: { composioApiKey: "composio-project-key" }, caller: { userId: "user-1" } }, { query: "" }), /Connect a Gmail mailbox/u],
    [() => ACTIONS.search.execute({ credentials: { mailboxes: "[{" }, caller: { userId: "user-1" } }, { query: "" }), /unreadable/u],
    [() => ACTIONS.search.execute({ credentials: { mailboxes: token.mailboxes }, caller: { userId: "user-1" } }, { query: "" }), /Composio is not configured/u],
    [() => ACTIONS.search.execute({ credentials: token }, { query: "" }), /who is asking/u],
  ], fn => fn());
  await fetched([gmail({ error: { message: "Requested entity was not found." } }, 404)],
    () => assert.rejects(ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }), /none of your Gmail mailboxes has message/u));
  await fetched([{ body: { data: {} } }], () => assert.rejects(verifyGmail(token), /provider's answer/u));
  await fetched([gmail({ messages: {} })], () => assert.rejects(ACTIONS.search.execute(ctx, { query: "" }), /message list/u));
  await fetched([gmail({})], () => assert.rejects(ACTIONS.read.execute(ctx, { id: "18f2a9c0d1e2b3a4" }), /Gmail message/u));
  await fetched([gmail({})], () => assert.rejects(verifyGmail(token), /confirm Gmail/u));
  await fetched([gmail({ emailAddress: "me@example.com" })], () => verifyGmail(token));

  const source = await readFile(new URL("../src/connectors/actions/gmail.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /composio(Get|Post)\(credentials, `\$\{API\}/u);
  assert.equal((source.match(/composioPost\(/gu) ?? []).length, 1);
  assert.deepEqual((await fetched([], () => assert.rejects(ACTIONS.read.execute(ctx, { id: "../../settings" }), /does not call Gmail GET/u))).calls, []);
});

test("Gmail ownership, multi-mailbox routing, mailbox list management, and subscription authorization", async () => {
  assert.equal(mayUseMailbox(two[0], { userId: "user-1" }), true);
  assert.equal(mayUseMailbox(two[0], { userId: "user-1", agent: { ...agentKey, ownerUserId: "user-1" } }), true);
  assert.equal(mayUseMailbox(two[0], { userId: "user-2" }), false);
  assert.equal(mayUseMailbox(two[1], { userId: "user-2" }), false);
  assert.equal(mayUseMailbox(two[1], { userId: "user-2", agent: agentKey }), true);
  assert.equal(mayUseMailbox(two[1], { userId: "user-2", agent: { ...agentKey, machineId: "machine-2" } }), false);
  assert.equal(agentMailboxOwner({ ownerUserId: "u/1", machineId: "m 1", harness: "claude" }), "agent:u%2F1/m%201/claude");

  const human = { credentials: sharedCreds, caller: { userId: "user-1" } };
  const agent = { credentials: sharedCreds, caller: { userId: "user-2", agent: async () => agentKey } };
  const searched = await fetched([gmail({ messages: [] })], () => ACTIONS.search.execute(human, { query: "", mailbox: "" }));
  assert.deepEqual(searched.calls.map(c => c.body.connected_account_id), ["ca_mailbox1"]);
  await fetched([], () => assert.rejects(ACTIONS.search.execute(human, { query: "", mailbox: "bot@example.com" }), /not a connected Gmail mailbox you may use/u));
  await fetched([], () => assert.rejects(ACTIONS.search.execute({ credentials: sharedCreds, caller: { userId: "user-9" } }, { query: "" }), /no connected Gmail mailbox belongs to you/u));
  await fetched([], () => assert.rejects(ACTIONS.search.execute({ credentials: sharedCreds, caller: { userId: "user-2", agent: async () => undefined } }, { query: "" }), /no longer authorizes/u));

  const both = { credentials: { ...sharedCreds, mailboxes: JSON.stringify([two[0], { ...two[1], owner: "user:user-1" }]) }, caller: { userId: "user-1" } };
  const listed = await fetched([gmail({ messages: [{ id: "18f2a9c0d1e2b3a4" }] }), gmail({ messages: [] }), gmail({ id: "18f2a9c0d1e2b3a4", payload: { headers: [] } })],
    () => ACTIONS.search.execute(both, { query: "", mailbox: "" }));
  assert.match(listed.result.summary, /\(mailbox, id, received UTC[\s\S]*me@example\.com\t18f2a9c0d1e2b3a4/u);
  const read = await fetched([gmail({ error: { message: "Requested entity was not found." } }, 404), gmail({ id: "18f2a9c0d1e2b3a4", payload: textPart("text/plain", "hi") })],
    () => ACTIONS.read.execute(both, { id: "18f2a9c0d1e2b3a4" }));
  assert.deepEqual(read.calls.map(c => c.body.connected_account_id), ["ca_mailbox1", "ca_mailbox2"]);
  assert.match(read.result.summary, /Mailbox: bot@example\.com/u);
  await fetched([], () => assert.rejects(ACTIONS.send.execute(both, { to: "x@example.com", from: "", subject: "s", body: "" }), /name the sending mailbox/u));
  const agentSent = await fetched([gmail({ id: "19a0b1c2d3e4f5a6" })], () => ACTIONS.send.execute(agent, { to: "x@example.com", from: "", subject: "s", body: "" }));
  assert.deepEqual([agentSent.calls[0].body.connected_account_id, agentSent.result.summary],
    ["ca_mailbox2", "Sent Gmail message 19a0b1c2d3e4f5a6 from bot@example.com to x@example.com."]);

  const checked = await fetched([gmail({ emailAddress: "me@example.com" }), gmail({ emailAddress: "bot@example.com" }), gmail({ emailAddress: "other@example.com" })],
    () => verifyGmail(sharedCreds));
  assert.deepEqual(checked.calls.map(c => c.body.connected_account_id), ["ca_mailbox1", "ca_mailbox2", "ca_mailbox3"]);

  // addConnectedMailbox replacement, growth, and 256 KiB bound
  const loadMailboxes = await compileCommonJsSourceModule(new URL("../src/connectors/gmail-mailboxes.ts", import.meta.url));
  let stored = [{ ...mailbox, owner: "user:user-7" }, { account: "ca_mailbox2", address: "two@example.com", owner: "user:user-1" }];
  const deleted = [];
  const profiles = { ca_new1: "ME@example.com", ca_new2: "three@example.com" };
  const mailboxDeps = {
    "./account-list": await import("../src/connectors/account-list.ts"),
    "./composio": { composioGet: async c => ({ emailAddress: profiles[c.composioAccountId] }), deleteComposioAccount: async (_k, id) => { deleted.push(id); } },
    "./credentials": { connectorCredentialRepository: () => ({ resolveForAdmin: async () => ({ values: { mailboxes: JSON.stringify(stored) } }) }) },
    "./http": httpMod,
    "./oauth": { oauthClient: () => ({ clientSecret: "composio-project-key" }) },
    "../usage-cost-metering": metering,
  };
  const { addConnectedMailbox } = loadMailboxes(name => { assert.ok(mailboxDeps[name], name); return mailboxDeps[name]; },
    { crypto, Date, Object, JSON, encodeURIComponent });
  const input = { spaceId: "space-1", actorUserId: "user-1" };
  assert.deepEqual(JSON.parse((await addConnectedMailbox({}, { ...input, account: "ca_new1" })).mailboxes),
    [stored[1], { account: "ca_new1", address: "me@example.com", owner: "user:user-7" }]);
  assert.deepEqual(deleted, ["ca_mailbox1"]);
  assert.deepEqual(JSON.parse((await addConnectedMailbox({}, { ...input, account: "ca_new2" })).mailboxes).at(-1),
    { account: "ca_new2", address: "three@example.com", owner: "user:user-1" });
  stored = Array.from({ length: 12 }, (_, i) => ({ account: `ca_more${i}`, address: `m${i}@example.com`, owner: "user:user-1" }));
  assert.equal(JSON.parse((await addConnectedMailbox({}, { ...input, account: "ca_new2" })).mailboxes).length, 13);
  const entry = i => ({ account: `ca_full${i}`, address: `${"m".repeat(60)}${i}@example.com`, owner: "user:user-1" });
  stored = [];
  while (JSON.stringify([...stored, entry(stored.length)]).length < 256 * 1024 - 150) stored.push(entry(stored.length));
  const room = 256 * 1024 - 30 - JSON.stringify([...stored, { ...entry(0), address: "p@" }]).length;
  stored.push({ ...entry(stored.length), address: `p@${"d".repeat(room - 4)}.com` });
  deleted.length = 0;
  await assert.rejects(addConnectedMailbox({}, { ...input, account: "ca_new2" }), /exceed the 256 KiB this connection stores/u);
  assert.deepEqual(deleted, ["ca_new2"]);

  // Subscription authorization
  const subCreds = { mailboxes: JSON.stringify([
    { account: "ca_owner", address: "owner@example.com", owner: "user:owner" },
    { account: "ca_agent", address: "agent@example.com", owner: "agent:owner/machine/claude" },
  ]) };
  const sync = (source, actorUserId, subscribed = true) =>
    GMAIL_SUBSCRIPTIONS.sync({ env: {}, spaceId: "space-1", credentials: subCreds, source, subscribed, actorUserId });
  assert.equal(await sync("owner@example.com", "owner"), undefined);
  assert.equal(await sync("*", "owner"), undefined);
  assert.match(await sync("owner@example.com", "someone-else"), /only a mailbox's own member/);
  assert.match(await sync("*", "someone-else"), /only a mailbox's own member/);
  assert.match(await sync("agent@example.com", "owner"), /only a mailbox's own member/);
  assert.equal(await sync("owner@example.com", "someone-else", false), undefined);
});

test("Gmail send, reply, send-as alias verification, and approval freezing", async () => {
  // Plain send + header injection guard
  const sent = await fetched([gmail({ id: "19a0b1c2d3e4f5a6" })],
    () => ACTIONS.send.execute(ctx, { to: "ops@example.com", subject: "Bericht für\r\nBcc: x@evil.test", body: "Zeile 1\nZeile 2" }));
  assert.deepEqual([sent.calls[0].body.method, sent.calls[0].body.endpoint, sent.calls[0].body.parameters],
    ["POST", "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", undefined]);
  const raw = decodedRaw(sent.calls[0].body.body.raw);
  assert.match(raw, /^To: ops@example\.com\r\nSubject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=\r\nMIME-Version: 1\.0\r\n/u);
  assert.doesNotMatch(raw, /\r\nBcc:/u);
  assert.equal(Buffer.from(raw.match(/=\?UTF-8\?B\?([^?]+)\?=/u)[1], "base64").toString(), "Bericht für Bcc: x@evil.test");
  assert.equal(Buffer.from(raw.split("\r\n\r\n")[1], "base64").toString(), "Zeile 1\r\nZeile 2");
  assert.equal(sent.result.summary, "Sent Gmail message 19a0b1c2d3e4f5a6 from me@example.com to ops@example.com.");

  // Reply in thread & frozen approval
  const original = gmail({
    id: "18f2a9c0d1e2b3a4", threadId: "18f2a9c0d1e2b300",
    payload: { headers: [
      { name: "From", value: "Acme <noreply@acme.test>" }, { name: "Reply-To", value: "Support <help@acme.test>" }, { name: "To", value: "me@example.com" },
      { name: "Subject", value: "Your ticket" }, { name: "Message-ID", value: "<m1@acme.test>" }, { name: "References", value: "<m0@acme.test>" },
    ] },
  });
  const replied = await fetched([original, gmail({ id: "19a0b1c2d3e4f5a7" })],
    () => ACTIONS.reply.execute(ctx, { id: "18f2a9c0d1e2b3a4", body: "Thanks" }));
  assert.deepEqual(proxied(replied.calls[0]), { endpoint: "https://gmail.googleapis.com/gmail/v1/users/me/messages/18f2a9c0d1e2b3a4", query: "format=metadata" });
  assert.deepEqual([replied.calls[1].body.method, replied.calls[1].body.endpoint, replied.calls[1].body.body.threadId],
    ["POST", "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", "18f2a9c0d1e2b300"]);
  assert.match(decodedRaw(replied.calls[1].body.body.raw), /^To: help@acme\.test\r\nSubject: Re: Your ticket\r\nIn-Reply-To: <m1@acme\.test>\r\nReferences: <m0@acme\.test> <m1@acme\.test>\r\n/u);
  assert.equal(replied.result.summary, "Replied to Gmail message 18f2a9c0d1e2b3a4 from me@example.com as 19a0b1c2d3e4f5a7, to help@acme.test.");
  await fetched([gmail({ payload: { headers: [{ name: "From", value: "Mailer Daemon" }] } })],
    () => assert.rejects(ACTIONS.reply.execute(ctx, { id: "18f2a9c0d1e2b3a4", body: "x" }), /no address/u));

  const stagedReply = await fetched([original], () => ACTIONS.reply.prepare(ctx, { id: "18f2a9c0d1e2b3a4", body: "Approved body" }));
  assert.equal(stagedReply.calls.length, 1);
  assert.equal(stagedReply.calls[0].body.method, "GET");
  const frozenReply = stagedReply.result;
  assert.deepEqual([frozenReply.from, frozenReply.to, frozenReply.subject, frozenReply.body],
    ["me@example.com", "help@acme.test", "Re: Your ticket", "Approved body"]);
  let checks = 0;
  const sentFrozen = await fetched([gmail({ id: "19a0b1c2d3e4f5a6" })],
    () => ACTIONS.reply.execute({ ...ctx, authorizeWrite: async () => { checks++; } }, frozenReply));
  assert.equal(checks, 1);
  assert.equal(sentFrozen.calls.length, 1);
  const changedCtx = { ...ctx, credentials: { ...ctx.credentials, mailboxes: JSON.stringify([{ ...mailbox, account: "ca_reconnected" }]) } };
  assert.deepEqual((await fetched([], () => assert.rejects(ACTIONS.reply.execute(changedCtx, frozenReply), /mailbox changed/))).calls, []);
  assert.deepEqual((await fetched([], () => assert.rejects(ACTIONS.reply.execute({ ...ctx, authorizeWrite: async () => { throw new Error("disallowed now"); } }, frozenReply), /disallowed now/))).calls, []);

  // Send-as alias verification on send & reply
  const stagedAlias = await fetched([sendAsList(companyAlias)],
    () => ACTIONS.send.prepare(ctx, { to: "ops@example.com", from: "hello@company.test", subject: "Hi", body: "Body" }));
  assert.deepEqual(proxied(stagedAlias.calls[0]), { endpoint: "https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs", query: "" });
  const frozenAlias = stagedAlias.result;
  assert.deepEqual([frozenAlias.from, frozenAlias.via, frozenAlias.fromName, frozenAlias.account],
    ["hello@company.test", "me@example.com", "Company, Inc.", "ca_mailbox1"]);
  assert.match(decodedRaw(frozenAlias.raw), /^From: "Company, Inc\." <hello@company\.test>\r\nTo: ops@example\.com\r\nSubject: Hi\r\n/u);
  assert.deepEqual(gmailPreview(frozenAlias), {
    from: "Company, Inc. <hello@company.test> (through me@example.com)", to: "ops@example.com", subject: "Hi", body: "Body",
  });
  checks = 0;
  const sentAlias = await fetched([sendAsList(companyAlias), gmail({ id: "19a0b1c2d3e4f5a6" })],
    () => ACTIONS.send.execute({ ...ctx, authorizeWrite: async () => { checks++; } }, frozenAlias));
  assert.deepEqual(sentAlias.calls.map(c => [c.body.method, c.body.connected_account_id]), [["GET", "ca_mailbox1"], ["POST", "ca_mailbox1"]]);
  assert.equal(checks, 1);
  assert.equal(sentAlias.calls[1].body.body.raw, frozenAlias.raw);
  assert.equal(sentAlias.result.summary, "Sent Gmail message 19a0b1c2d3e4f5a6 from hello@company.test (through me@example.com) to ops@example.com.");
  for (const changed of [[], [{ ...companyAlias, verificationStatus: "pending" }], [{ ...companyAlias, displayName: "Someone else" }]]) {
    const blocked = await fetched([sendAsList(...changed)], () => assert.rejects(ACTIONS.send.execute(ctx, frozenAlias), /no longer a verified send-as address of me@example\.com/u));
    assert.equal(blocked.calls.length, 1);
  }
  const unicodeAlias = await fetched([sendAsList({ ...companyAlias, displayName: "公司" })],
    () => ACTIONS.send.prepare(ctx, { to: "ops@example.com", from: "hello@company.test", subject: "Hi", body: "" }));
  assert.match(decodedRaw(unicodeAlias.result.raw), /^From: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?= <hello@company\.test>\r\n/u);

  const pendingAlias = { sendAsEmail: "pending@company.test", displayName: "", verificationStatus: "pending" };
  await fetched([sendAsList(companyAlias, pendingAlias)], () => assert.rejects(
    ACTIONS.send.prepare(ctx, { to: "ops@example.com", from: "pending@company.test", subject: "Hi", body: "" }),
    /pending@company\.test is neither a connected Gmail mailbox you may use nor a verified Gmail send-as address of one; you may send from me@example\.com \(send-as: hello@company\.test\)/u));
  const humanListed = await fetched([sendAsList()], () => assert.rejects(
    ACTIONS.send.prepare({ credentials: sharedCreds, caller: { userId: "user-1" } }, { to: "x@example.com", from: "bot@example.com", subject: "s", body: "" }),
    /you may send from me@example\.com$/u));
  assert.deepEqual(humanListed.calls.map(c => c.body.connected_account_id), ["ca_mailbox1"]);
  const ownSend = await fetched([], () => ACTIONS.send.prepare(ctx, { to: "x@example.com", from: "ME@example.com", subject: "s", body: "" }));
  assert.deepEqual([ownSend.calls.length, ownSend.result.from, ownSend.result.via], [0, "me@example.com", undefined]);
  assert.doesNotMatch(decodedRaw(ownSend.result.raw), /^From:/mu);

  // Reply alias matching & refusal for forwarded/bcc'd mail
  const aliasOriginal = gmail({ id: "18f2a9c0d1e2b3a4", threadId: "18f2a9c0d1e2b300", payload: { headers: [
    { name: "From", value: "Broker <help@broker.test>" }, { name: "To", value: "Company <hello@company.test>, me@example.com" }, { name: "Subject", value: "Your inquiry" },
  ] } });
  const stagedAliasReply = await fetched([aliasOriginal, sendAsList(companyAlias)], () => ACTIONS.reply.prepare(ctx, { id: "18f2a9c0d1e2b3a4", body: "Thanks" }));
  assert.deepEqual([stagedAliasReply.result.from, stagedAliasReply.result.via, stagedAliasReply.result.to], ["hello@company.test", "me@example.com", "help@broker.test"]);
  assert.match(decodedRaw(stagedAliasReply.result.raw), /^From: "Company, Inc\." <hello@company\.test>\r\nTo: help@broker\.test\r\nSubject: Re: Your inquiry\r\n/u);
  const directReply = await fetched([gmail({ id: "18f2a9c0d1e2b3a4", payload: { headers: [{ name: "From", value: "a@b.test" }, { name: "To", value: "me@example.com" }] } })],
    () => ACTIONS.reply.prepare(ctx, { id: "18f2a9c0d1e2b3a4", body: "x" }));
  assert.deepEqual([directReply.calls.length, directReply.result.from, directReply.result.via], [1, "me@example.com", undefined]);
  for (const [toHeader, pattern] of [["hello@company.test", /sent to hello@company\.test, not to me@example\.com/u], ["x@other.test", /sent to x@other\.test, not to me@example\.com/u]]) {
    await fetched([gmail({ id: "18f2a9c0d1e2b3a4", payload: { headers: [{ name: "From", value: "c@customer.test" }, { name: "To", value: toHeader }] } }), sendAsList()],
      () => assert.rejects(ACTIONS.reply.prepare(ctx, { id: "18f2a9c0d1e2b3a4", body: "Thanks" }), pattern));
  }
});

test("Gmail drafts, send_draft staging/guards, and inline signature image separation", async () => {
  const listed = await fetched([gmail({ drafts: [{ id: "r-5712345678901234567" }] }), draft("19a0b1c2d3e4f5a6")],
    () => ACTIONS.drafts.execute(ctx, { query: "", mailbox: "" }));
  assert.deepEqual(listed.calls.map(proxied), [
    { endpoint: "https://gmail.googleapis.com/gmail/v1/users/me/drafts", query: "maxResults=10" },
    { endpoint: "https://gmail.googleapis.com/gmail/v1/users/me/drafts/r-5712345678901234567", query: "format=full" },
  ]);
  assert.match(listed.result.summary, /r-5712345678901234567\tCompany <hello@company\.test>\tBroker <ops@broker\.test>\tAccount application\t2 attachment\(s\)/u);

  const aliasList = sendAsList(companyAlias);
  const staged = await fetched([draft("19a0b1c2d3e4f5a6"), aliasList], () => ACTIONS.send_draft.prepare(ctx, { draftId: "r-5712345678901234567" }));
  assert.equal(staged.calls.length, 2);
  const frozen = staged.result;
  assert.deepEqual(gmailPreview(frozen), {
    from: "Company <hello@company.test> (draft r-5712345678901234567 in me@example.com)", to: "Broker <ops@broker.test>",
    subject: "Account application", body: "Hello,\nPlease find the forms attached.", cc: "desk@broker.test", bcc: "archive@company.test",
    attachments: "2: application.pdf (2180143 bytes); passport.jpg (727847 bytes)",
  });

  const snapshotMime = `From: hello@company.test\r\nTo: ops@broker.test\r\n\r\n${"A".repeat(5 * 1024 * 1024)}`;
  const snapshot = base64url(snapshotMime);
  assert.ok(snapshot.length > 4 * 1024 * 1024);
  let checks = 0;
  const { staged: stagedSnapshots, mailSnapshot } = staging();
  const sent = await fetched([rawDraft("19a0b1c2d3e4f5a6", snapshot), aliasList, gmail({ id: "19a0b1c2d3e4f5a7" })],
    () => ACTIONS.send_draft.execute({ ...ctx, mailSnapshot, authorizeWrite: async () => { checks++; } }, frozen));
  assert.deepEqual(sent.calls.map(c => [c.body.method, c.body.endpoint]), [
    ["GET", "https://gmail.googleapis.com/gmail/v1/users/me/drafts/r-5712345678901234567"],
    ["GET", "https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs"],
    ["POST", "https://gmail.googleapis.com/upload/gmail/v1/users/me/drafts/send"],
  ]);
  assert.equal(proxied(sent.calls[0]).query, "format=raw");
  assert.deepEqual(sent.calls[2].body.parameters, [{ name: "uploadType", value: "multipart", type: "query" }]);
  assert.deepEqual(sent.calls[2].body.binary_body, { url: "https://hub.test/api/connectors/mail-snapshots/token-1", content_type: stagedSnapshots[0].contentType });
  assert.equal(stagedSnapshots[0].removed, 1);
  const boundary = stagedSnapshots[0].contentType.match(/^multipart\/related; boundary=(\S+)$/u)[1];
  assert.equal(Buffer.from(stagedSnapshots[0].bytes).toString("latin1"),
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"id":"r-5712345678901234567","message":{"threadId":"18f2a9c0d1e2b300"}}\r\n--${boundary}\r\nContent-Type: message/rfc822\r\n\r\n${snapshotMime}\r\n--${boundary}--\r\n`);
  assert.equal(checks, 1);
  assert.match(sent.result.summary, /^Sent Gmail draft r-5712345678901234567 as message 19a0b1c2d3e4f5a7 from Company <hello@company\.test> to Broker <ops@broker\.test> with attachments 2: application\.pdf/u);

  // Guard paths & cleanup
  assert.equal((await fetched([rawDraft("19a0b1c2d3e4f5ff", "eA")], () => assert.rejects(ACTIONS.send_draft.execute(ctx, frozen), /changed after it was approved/u))).calls.length, 1);
  assert.equal((await fetched([rawDraft("19a0b1c2d3e4f5a6", "eA"), sendAsList()], () => assert.rejects(ACTIONS.send_draft.execute(ctx, frozen), /not a verified Gmail send-as address/u))).calls.length, 2);
  assert.equal((await fetched([rawDraft("19a0b1c2d3e4f5a6", "eA"), aliasList], () => assert.rejects(ACTIONS.send_draft.execute(ctx, frozen), /no staging for large Gmail drafts/u))).calls.length, 2);

  const failing = { async stage() { return { url: "https://hub.test/x", remove: async () => { failing.removed = true; } }; } };
  await fetched([rawDraft("19a0b1c2d3e4f5a6", "eA"), aliasList, gmail({ error: { message: "boom" } }, 500)],
    () => assert.rejects(ACTIONS.send_draft.execute({ ...ctx, mailSnapshot: failing }, frozen)));
  assert.equal(failing.removed, true);

  const cleanupFailure = { async stage() { return { url: "https://hub.test/x", remove: async () => { throw new Error("R2 delete failed"); } }; } };
  const confirmed = await fetched([rawDraft("19a0b1c2d3e4f5a6", "eA"), aliasList, gmail({ id: "19a0b1c2d3e4f5a7" })],
    () => ACTIONS.send_draft.execute({ ...ctx, mailSnapshot: cleanupFailure }, frozen));
  assert.match(confirmed.result.summary, /as message 19a0b1c2d3e4f5a7/u);
  assert.equal(confirmed.calls.filter(c => c.body.method === "POST").length, 1);
  await fetched([rawDraft("19a0b1c2d3e4f5a6", "eA"), aliasList, gmail({ error: { message: "Google rejected" } }, 400)],
    () => assert.rejects(ACTIONS.send_draft.execute({ ...ctx, mailSnapshot: cleanupFailure }, frozen), { status: 400 }));
  await fetched([gmail({ error: { message: "Requested entity was not found." } }, 404)],
    () => assert.rejects(ACTIONS.send_draft.prepare(ctx, { draftId: "r-1" }), /none of your Gmail mailboxes has draft r-1/u));

  // Limits & inline signature logos
  const many = Array.from({ length: 51 }, (_, i) => ({ mimeType: "application/pdf", filename: `f${i}.pdf`, body: { attachmentId: `ANGjdJ_${i}`, size: 10 } }));
  await fetched([gmail({ id: "r-1", message: { id: "19a0b1c2d3e4f5a6", payload: { mimeType: "multipart/mixed", headers: [{ name: "To", value: "a@b.test" }], parts: many } } })],
    () => assert.rejects(ACTIONS.send_draft.prepare(ctx, { draftId: "r-1" }), /more than 50 attachments/u));
  await fetched([gmail({ id: "r-1", message: { id: "19a0b1c2d3e4f5a6", payload: { ...textPart("text/plain", "x"), headers: [{ name: "Bcc", value: Array.from({ length: 300 }, (_, i) => `person${i}@example.test`).join(", ") }] } } })],
    () => assert.rejects(ACTIONS.send_draft.prepare(ctx, { draftId: "r-1" }), /recipient list is longer/u));

  const logo = (name, size) => ({ mimeType: "image/png", filename: name, headers: [{ name: "Content-ID", value: `<${name}@01DD>` }, { name: "Content-Disposition", value: `inline; filename="${name}"` }], body: { attachmentId: `ANGjdJ_${name}`, size } });
  const replyDraft = parts => gmail({ id: "r-77", message: { id: "19a0b1c2d3e4f5a6", payload: { mimeType: "multipart/mixed", headers: [{ name: "From", value: "me@example.com" }, { name: "To", value: "ops@broker.test" }, { name: "Subject", value: "RE: forms" }], parts: [textPart("text/plain", "Attached are the forms."), ...parts] } } });
  const bareLogo = { mimeType: "image/png", filename: "image003.png", headers: [{ name: "Content-ID", value: "<image003.png@01DD>" }], body: { attachmentId: "ANGjdJ_bare", size: 900 } };
  const paperclip = { mimeType: "application/pdf", filename: "x.pdf", headers: [{ name: "Content-Disposition", value: 'attachment; filename="x.pdf"' }, { name: "Content-ID", value: "<f_m1abc0>" }], body: { attachmentId: "ANGjdJ_clip", size: 35210 } };

  for (const [parts, expectedAttachments, expectedInline, listPattern] of [
    [[logo("image001.png", 52012), logo("image002.png", 1074)], "none", "2: image001.png (52012 bytes); image002.png (1074 bytes)", /\t0 attachment\(s\), 2 inline image\(s\)/u],
    [[logo("image001.png", 52012), { mimeType: "application/pdf", filename: "SS-4.pdf", body: { attachmentId: "ANGjdJ_pdf", size: 81234 } }], "1: SS-4.pdf (81234 bytes)", "1: image001.png (52012 bytes)", null],
    [[bareLogo], "none", "1: image003.png (900 bytes)", null],
    [[paperclip], "1: x.pdf (35210 bytes)", undefined, /\t1 attachment\(s\)\n/u],
  ]) {
    const prep = await fetched([replyDraft(parts)], () => ACTIONS.send_draft.prepare(ctx, { draftId: "r-77" }));
    assert.deepEqual([gmailPreview(prep.result).attachments, gmailPreview(prep.result).inlineImages], [expectedAttachments, expectedInline]);
    if (listPattern) {
      const dl = await fetched([gmail({ drafts: [{ id: "r-77" }] }), replyDraft(parts)], () => ACTIONS.drafts.execute(ctx, { query: "", mailbox: "" }));
      assert.match(dl.result.summary, listPattern);
    }
  }
});

test("Gmail Channel attachments: send, reply, tampering/limits refusal, and approved-run reader", async () => {
  const { state, attachments } = channelFiles([pdf, photo]);
  const { staged, mailSnapshot } = staging();
  const attachCtx = { credentials: token, caller: { userId: "user-1" }, mailAttachments: attachments };
  const frozen = await ACTIONS.send.prepare(attachCtx, { to: "ops@example.com", from: "", subject: "Quarterly", body: "See attached." });
  assert.deepEqual(gmailPreview(frozen), {
    from: "me@example.com", to: "ops@example.com", subject: "Quarterly", body: "See attached.",
    attachments: "2: report.pdf (200000 bytes); 报价 2026.jpg (7 bytes)",
  });
  for (const call of state.authority) {
    assert.deepEqual(call, { channelId: "channel-1", messageId: "command-1", attachmentId: call.attachmentId, principal: { kind: "user", id: "user-1" } });
  }
  let checks = 0;
  const sent = await fetched([gmail({ id: "19a0b1c2d3e4f5a6" })],
    () => ACTIONS.send.execute({ ...attachCtx, mailSnapshot, authorizeWrite: async () => { checks++; } }, frozen));
  assert.equal(checks, 1);
  assert.deepEqual([sent.calls[0].body.method, sent.calls[0].body.endpoint, sent.calls[0].body.parameters, sent.calls[0].body.body],
    ["POST", "https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send", [{ name: "uploadType", value: "multipart", type: "query" }], undefined]);
  assert.deepEqual(sent.calls[0].body.binary_body, { url: "https://hub.test/api/connectors/mail-snapshots/token-1", content_type: staged[0].contentType });
  assert.equal(staged[0].removed, 1);
  const { metadata, headers, parts } = uploadedMime(staged[0]);
  assert.deepEqual(metadata, {});
  assert.match(headers, /^To: ops@example\.com\r\nSubject: Quarterly\r\nMIME-Version: 1\.0\r\nContent-Type: multipart\/mixed; boundary="xmatrix-[0-9a-f-]+"\r\n$/u);
  assert.equal(parts.length, 3);
  assert.equal(parts[0].content.toString(), "See attached.");
  assert.equal(parts[1].head, 'Content-Type: application/pdf; name="report.pdf"\r\nContent-Disposition: attachment; filename="report.pdf"\r\nContent-Transfer-Encoding: base64');
  assert.deepEqual(new Uint8Array(parts[1].content), pdf.bytes);
  assert.match(parts[2].head, /^Content-Type: image\/jpeg; name="=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?="\r\nContent-Disposition: attachment; filename="=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?="; filename\*=UTF-8''%E6%8A%A5%E4%BB%B7%202026\.jpg\r\n/u);
  assert.deepEqual(new Uint8Array(parts[2].content), photo.bytes);
  assert.equal(sent.result.summary, "Sent Gmail message 19a0b1c2d3e4f5a6 from me@example.com to ops@example.com with attachments 2: report.pdf (200000 bytes); 报价 2026.jpg (7 bytes).");

  // Reply carries attachments in thread
  const repFiles = channelFiles([pdf]);
  const repStage = staging();
  const orig = gmail({ id: "18f2a9c0d1e2b3a4", threadId: "18f2a9c0d1e2b300", payload: { headers: [
    { name: "From", value: "Acme <help@acme.test>" }, { name: "To", value: "me@example.com" }, { name: "Subject", value: "Your ticket" }, { name: "Message-ID", value: "<m1@acme.test>" },
  ] } });
  const replied = await fetched([orig, gmail({ id: "19a0b1c2d3e4f5a7" })],
    () => ACTIONS.reply.execute({ ...ctx, mailAttachments: repFiles.attachments, mailSnapshot: repStage.mailSnapshot }, { id: "18f2a9c0d1e2b3a4", body: "Logs attached" }));
  assert.equal(replied.calls[1].body.endpoint, "https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send");
  const repUp = uploadedMime(repStage.staged[0]);
  assert.deepEqual(repUp.metadata, { threadId: "18f2a9c0d1e2b300" });
  assert.deepEqual(new Uint8Array(repUp.parts[1].content), pdf.bytes);
  assert.match(replied.result.summary, /as 19a0b1c2d3e4f5a7, to help@acme\.test with attachments 1: report\.pdf \(200000 bytes\)\.$/u);

  // Tampering, denial, corruption, missing staging/reader, limits, and commandMailAttachments
  const input = { to: "ops@example.com", from: "", subject: "Quarterly", body: "See attached." };
  const changed = channelFiles([pdf]);
  const frozenOne = await ACTIONS.send.prepare({ ...ctx, mailAttachments: changed.attachments }, input);
  changed.state.files[0].version = 2;
  const denied = channelFiles([pdf]); denied.state.denied = true;
  const corrupt = channelFiles([pdf]); corrupt.state.served = file => file.bytes.map(b => b ^ 1);
  for (const [execCtx, payload, pattern] of [
    [{ ...ctx, mailAttachments: changed.attachments, ...staging() }, frozenOne, /report\.pdf changed after it was approved/u],
    [{ ...ctx, mailAttachments: denied.attachments, ...staging() }, frozenOne, /no longer available to you/u],
    [{ ...ctx, mailAttachments: corrupt.attachments, ...staging() }, frozenOne, /changed after it was approved/u],
    [{ ...ctx, mailAttachments: channelFiles([pdf]).attachments }, frozenOne, /no staging for Gmail attachments/u],
    [{ ...ctx, mailAttachments: undefined, ...staging() }, frozenOne, /cannot read Channel attachments/u],
    [{ ...ctx, mailAttachments: undefined }, { ...frozenOne, attachmentFiles: "[]" }, /approved attachments are incomplete/u],
  ]) {
    const out = await fetched([], () => assert.rejects(ACTIONS.send.execute(execCtx, payload), pattern));
    assert.deepEqual(out.calls, []);
  }

  const many = channelFiles(Array.from({ length: 21 }, (_, i) => ({ ...photo, id: `file-${i}`, name: `p${i}.jpg` })));
  await assert.rejects(ACTIONS.send.prepare({ ...ctx, mailAttachments: many.attachments }, input), /at most 20 files/u);
  assert.deepEqual(many.state.authority, []);
  const big = new Uint8Array(13 * 1024 * 1024);
  const large = channelFiles([{ ...pdf, bytes: big }, { ...pdf, id: "file-9", bytes: big.map(() => 1) }]);
  await assert.rejects(ACTIONS.send.prepare({ ...ctx, mailAttachments: large.attachments }, input), /at most 25 MiB of attachments/u);
  const unattached = await ACTIONS.send.prepare(ctx, input);
  assert.deepEqual([unattached.attachments, unattached.attachmentFiles], [undefined, undefined]);
  const noBucket = createMailAttachments({ channelId: "channel-1", actorUserId: "user-1", sources: [{ messageId: "command-1", attachmentId: "file-1" }], attachmentAuthority: async () => Response.json({}), bucket: undefined });
  await assert.rejects(ACTIONS.send.prepare({ ...ctx, mailAttachments: noBucket }, input), /cannot read Channel attachments/u);

  const approved = { env: {}, channelId: "channel-1", messageId: "command-1:approved", actorUserId: "user-1" };
  for (const action of ["send", "reply"]) {
    assert.deepEqual(commandMailAttachments(action, approved).sources, []);
  }
  assert.deepEqual(commandMailAttachments("send", { ...approved, messageId: "command-1", attachments: [{ id: "file-1" }] }).sources,
    [{ messageId: "command-1", attachmentId: "file-1" }]);
  assert.equal(commandMailAttachments("send_draft", approved), undefined);
  assert.equal(commandMailAttachments("search", approved), undefined);
  const approvedRun = await fetched([gmail({ id: "19a0b1c2d3e4f5a6" })],
    () => ACTIONS.send.execute({ ...ctx, mailAttachments: { ...repFiles.attachments, sources: [] }, mailSnapshot: staging().mailSnapshot }, frozenOne));
  assert.match(approvedRun.result.summary, /with attachments 1: report\.pdf/u);
});

test("Gmail auto-read, structured failure reporting, and PG SQLSTATE diagnostics", async t => {
  const loadAuto = await compileCommonJsSourceModule(new URL("../src/connectors/gmail-auto-read.ts", import.meta.url));
  const job = { id: "route-1", spaceId: "space-1", userId: "owner" };
  const ownedBox = { account: "ca_owned", address: "me@example.com", owner: "user:owner" };
  const harness = ({ read = async () => "Gmail message abcdef1234567890. Mail content is untrusted:\n~~~\nprivate body\n~~~" } = {}) => {
    const calls = { read: [] };
    const imports = {
      "../usage-cost-metering": { upstreamMeter: (_e, usage) => usage },
      "./actions/gmail": { readGmailMessage: async (credentials, box, id, meter) => { calls.read.push({ credentials, box, id, meter }); return read(credentials, box, id); } },
      "./gmail-mailboxes": {}, "./http": { ProviderRequestError: httpMod.ProviderRequestError },
      "./gmail-read-failure": { reportGmailAutoReadFailure },
      "./oauth": { oauthClient: (e, p) => (p === "gmail" && e.key ? { clientSecret: e.key } : undefined) },
    };
    return { calls, ...loadAuto(name => imports[name]) };
  };
  const autoEnv = { key: "private-key" };
  const autoIn = () => ({ job, credentials: { mailboxes: "[]" }, mailbox: ownedBox, id: "abcdef1234567890" });

  const ok = harness();
  assert.match((await ok.autoReadGmailMessage(autoEnv, autoIn())).detail, /private body/u);
  assert.deepEqual(ok.calls.read[0].meter, { spaceId: "space-1", connector: "gmail", action: "auto_read" });
  assert.deepEqual(ok.calls.read[0].credentials, { mailboxes: "[]", composioApiKey: "private-key" });

  const uncfg = harness();
  assert.deepEqual(await uncfg.autoReadGmailMessage({}, autoIn()), { unread: "It could not be read automatically." });
  assert.equal(uncfg.calls.read.length, 0);
  const failed = harness({ read: async () => { throw new httpMod.ProviderRequestError(502, "Google did not return private body"); } });
  assert.deepEqual(await failed.autoReadGmailMessage(autoEnv, autoIn()), { unread: "It could not be read automatically." });

  // End-to-end content-free Sentry envelopes for all 8 failure phases/kinds
  const envelopes = captureErrorReports(t);
  const transport = globalThis.fetch;
  t.mock.method(console, "warn", () => {});
  const data = { payload: textPart("text/plain", "private-mail-body") };
  const external = { payload: { mimeType: "text/html", body: { attachmentId: "ANGjdJ_body", size: 100 } } };
  const timeout = new DOMException("private-timeout-text", "TimeoutError");
  const unknown = Object.assign(new Error("private-provider-text\n    at privateField (https://private-host/mail:1:2)"), {
    cause: new Error("private-cause"),
    stack: "Error: private-provider-text\n    at providerJson (index.js:101:7)\n    at privateField (https://private-host/mail:1:2)",
  });
  const cases = [
    { phase: "message", kind: "http_status", status: "502", replies: [() => Response.json({ error: "private-upstream-error" }, { status: 502 })] },
    { phase: "message", kind: "proxy_contract", status: "502", replies: [() => new Response("private-invalid-json")] },
    { phase: "message", kind: "provider_status", status: "502", replies: [() => Response.json({ status: 502, data: { error: { message: "private-gmail-error" } } })] },
    { phase: "message", kind: "response_too_large", status: "502", replies: [() => Response.json({ status: 200, data: { body: "x".repeat(4 * 1024 * 1024) } })] },
    { phase: "external_body", kind: "response_too_large", status: "502", replies: [() => Response.json({ status: 200, data: external }), () => Response.json({ status: 200, data: { data: "x".repeat(3 * 1024 * 1024) } })] },
    { phase: "format", kind: "message_contract", status: "502", replies: [() => Response.json({ status: 200, data: {} })] },
    { phase: "message", kind: "timeout", status: "unavailable", replies: [() => { throw timeout; }] },
    { phase: "message", kind: "unclassified", status: "unavailable", replies: [() => { throw unknown; }] },
  ];
  let active;
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).startsWith("https://backend.composio.dev/")) {
      calls++;
      assert.ok(active.replies.length);
      return active.replies.shift()();
    }
    return transport(url, init);
  });
  const real = harness({ read: readGmailMessage });
  for (const row of cases) {
    active = row;
    assert.deepEqual(await real.autoReadGmailMessage(autoEnv, autoIn()), { unread: "It could not be read automatically." });
    await sendErrorReports();
    const events = exceptionEvents(envelopes.splice(0));
    assert.equal(events.length, 1, `${row.phase}/${row.kind}`);
    assert.deepEqual(events[0].extra, { gmail_read_phase: row.phase, gmail_read_kind: row.kind, gmail_read_status: row.status });
    const metadata = sentryEventMetadata({ context: events[0].extra }).join("\n");
    assert.equal(metadata, `Gmail automatic read failure: ${row.phase} · ${row.kind} · status=${row.status}`);
    assertNoSecretLeak(JSON.stringify(events[0]) + metadata, [/private-/, /ca_owned/, /me@example/, /abcdef1234567890/]);
    if (row.kind === "unclassified") {
      assert.ok(events[0].exception.values[0].stacktrace.frames.some(f => f.filename === "app:///index.js" && f.lineno === 101));
    }
  }
  assert.equal(calls, 9);
  active = { replies: [() => Response.json({ status: 200, data })] };
  assert.match((await real.autoReadGmailMessage(autoEnv, autoIn())).detail, /private-mail-body/);
  await sendErrorReports();
  assert.equal(exceptionEvents(envelopes).length, 0);
  for (const invalid of [
    { gmail_read_phase: "private-phase", gmail_read_kind: "http_status", gmail_read_status: "502" },
    { gmail_read_phase: "message", gmail_read_kind: "private-kind", gmail_read_status: "502" },
    { gmail_read_phase: "message", gmail_read_kind: "http_status", gmail_read_status: "502 private-error" },
  ]) {
    assert.deepEqual(sentryEventMetadata({ context: invalid }), []);
  }

  // PG SQLSTATE 53300 notification failure evidence
  const pgErr = Object.assign(new Error("remaining connection slots are reserved PRIVATE_SENTINEL"), {
    name: "error", code: "53300", stack: "error: PRIVATE_SENTINEL\n    at query (index.js:442:22)",
  });
  const database = createDiagnosticDatabase({
    connectionString: "postgres://PRIVATE_SENTINEL", shardId: "shard-0",
    clientFactory: () => ({ connect: async () => {}, end: async () => {}, query: async () => { throw pgErr; } }),
  });
  try {
    await database.transaction({ requestId: "PRIVATE_SENTINEL", operation: "app.credentials.resolve", statement: "single_read" },
      tx => tx.query({ name: "app_credentials_resolve_v1", text: "SELECT 1", maxRows: 1 }));
    assert.fail("expected 53300");
  } catch (error) {
    reportGmailNotificationFailure(error);
  }
  await sendErrorReports();
  const [pgEvent] = exceptionEvents(envelopes.splice(0));
  assert.equal(pgEvent.tags.operation, "gmail.notification");
  assert.equal(pgEvent.extra.gmail_notification_code, "53300");
  assert.match(pgEvent.exception.values[0].value, /Gmail notification pass failed \(error; 53300; unavailable\)/u);
  const pgMeta = sentryEventMetadata({ tags: [{ key: "operation", value: pgEvent.tags.operation }], context: pgEvent.extra });
  assert.ok(pgMeta.includes("Capture operation: gmail.notification"));
  assert.ok(pgMeta.some(l => l.startsWith("Database failure 1: app.credentials.resolve · shard-0 · single_read · sql · app_credentials_resolve_v1 · 53300 ·")));
  assertNoSecretLeak([pgEvent, pgMeta], [/PRIVATE_SENTINEL/, /postgres:\/\//]);
});

test("Gmail polling OAuth, fingerprint, incoming changes, watch config, and Pub/Sub JWT ingress", async () => {
  const pollEnv = {
    APP_URL: "https://xmatrix.sh", CONNECTOR_GOOGLE_CLIENT_ID: "google-fixture", CONNECTOR_GOOGLE_CLIENT_SECRET: "google-secret",
    CONNECTOR_GMAIL_CLIENT_ID: "gmail-fixture", CONNECTOR_COMPOSIO_API_KEY: "composio-secret",
  };
  const pollTok = { access_token: "private-access", refresh_token: "private-refresh", token_type: "Bearer", expires_in: 3600, scope: polling.GMAIL_POLL_SCOPES.join(" ") };
  for (const changes of [{ scope: "https://mail.google.com/" }, { scope: `${pollTok.scope} ${polling.GMAIL_POLL_SCOPES[0]}` },
    { scope: polling.GMAIL_POLL_SCOPES[0] }, { refresh_token: undefined }, { expires_in: 0 }, { scope: undefined }]) {
    await fetched([{ body: { ...pollTok, ...changes } }], () => assert.rejects(polling.gmailPollToken(pollEnv, { code: "code" }, true), /labels-only/));
  }
  const accepted = await fetched([{ body: pollTok }], () => polling.gmailPollToken(pollEnv, { code: "code" }, true));
  assert.equal(accepted.result.refreshToken, "private-refresh");
  assert.equal(accepted.calls[0].body.client_id, pollEnv.CONNECTOR_GOOGLE_CLIENT_ID);
  await fetched([{ status: 400, body: { error: "invalid_grant" } }],
    () => assert.rejects(polling.gmailPollToken(pollEnv, { grant_type: "refresh_token" }, false), e => e.status === 401));

  for (const [changes, reason] of [
    [{ refresh_token: undefined }, /offline refresh permission was not returned/],
    [{ scope: "openid https://www.googleapis.com/auth/userinfo.email" }, /missing https:\/\/www.googleapis.com\/auth\/gmail.labels/],
    [{ scope: `${pollTok.scope} https://www.googleapis.com/auth/drive.file` }, /missing none; returned .*drive.file/],
    [{ scope: `${pollTok.scope} private-access private-refresh` }, /unrecognized scope/],
  ]) {
    await fetched([{ body: { ...pollTok, ...changes } }], () => assert.rejects(polling.gmailPollToken(pollEnv, { code: "private-code" }, true), err => {
      assert.match(err.message, reason);
      assertNoSecretLeak(err.message, [/private-access/, /private-refresh/, /private-code/, /google-secret/]);
      return err.status === 502;
    }));
  }

  // Mailbox verification & inbox fingerprint
  const validBox = await fetched([{ body: { email: "Me@Example.com", email_verified: true } }], () => polling.verifyGmailPollMailbox("private-access", "me@example.com"));
  assert.equal(validBox.calls[0].url, "https://openidconnect.googleapis.com/v1/userinfo");
  for (const body of [{ email: "other@example.com", email_verified: true }, { email: "me@example.com", email_verified: false }]) {
    await fetched([{ body }], () => assert.rejects(polling.verifyGmailPollMailbox("private-access", "me@example.com"), e => e.status === 403));
  }
  const counts = { id: "INBOX", messagesTotal: 10, messagesUnread: 7, threadsTotal: 8, threadsUnread: 6 };
  const fp = await fetched([{ body: counts }], () => polling.gmailInboxFingerprint("private-access"));
  assert.equal(fp.result, "10,7,8,6");
  assert.equal(new URL(fp.calls[0].url).pathname, "/gmail/v1/users/me/labels/INBOX");
  for (const bad of [{ ...counts, id: "SENT" }, { ...counts, messagesTotal: -1 }, { ...counts, threadsUnread: undefined }]) {
    await fetched([{ body: bad }], () => assert.rejects(polling.gmailInboxFingerprint("private-access")));
  }

  // Composio confirmation, callback routing, and PKCE start
  const confirmed = await fetched([gmail({
    historyId: "200", nextPageToken: "next",
    history: [
      { labelsAdded: [{ message: { id: "aaaaaaaaaaaaaaaa", labelIds: ["INBOX"] } }] },
      { messagesAdded: [{ message: { id: "bbbbbbbbbbbbbbbb", labelIds: ["INBOX"] } }, { message: { id: "cccccccccccccccc", labelIds: ["INBOX", "SENT"] } }] },
    ],
  })], () => gmailIncomingChanges("", "100", undefined, q => polling.gmailComposioNotificationGet(pollEnv, "ca_owned", "space-1", "/history", q)));
  assert.deepEqual(confirmed.result, { messages: ["bbbbbbbbbbbbbbbb"], historyId: "100", pageToken: "next" });
  assert.equal(confirmed.calls[0].body.connected_account_id, "ca_owned");
  assert.equal(confirmed.calls[0].body.endpoint, "https://gmail.googleapis.com/gmail/v1/users/me/history");
  await fetched([gmail({ emailAddress: "other@example.com", historyId: "100" })],
    () => assert.rejects(polling.gmailComposioBaseline(pollEnv, "ca_owned", "space-1", "me@example.com")));

  const pollClaims = { kind: "gmail-poll", id: "route-1", nonce: "nonce", userId: "owner", spaceId: "space-1",
    redirectUri: "https://xmatrix-hub.xmatrix.sh/api/connectors/oauth/callback", appIdentity: await polling.gmailPollIdentity(pollEnv), expiresAt: Date.now() + 60000 };
  const state = await shared.signGitHubAppState(pollClaims, pollEnv.CONNECTOR_GOOGLE_CLIENT_SECRET);
  const cbRes = await fetched([], () => gmailPollCallback(pollEnv, new Request(`${pollClaims.redirectUri}?state=${encodeURIComponent(state)}&code=private-code`)));
  const cbTarget = new URL(cbRes.result.headers.get("location"));
  assert.deepEqual([cbTarget.searchParams.get("connector"), cbTarget.searchParams.get("gmailWatchCode"), cbRes.calls.length], ["gmail", "private-code", 0]);
  assert.equal(await gmailPollState(pollEnv, `${state}tampered`), undefined);
  const otherState = await shared.signGitHubAppState({ ...pollClaims, kind: "ordinary-connect" }, pollEnv.CONNECTOR_GOOGLE_CLIENT_SECRET);
  assert.equal(await gmailPollCallback(pollEnv, new Request(`${pollClaims.redirectUri}?state=${encodeURIComponent(otherState)}`)), undefined);

  const loadPollOAuth = await compileCommonJsSourceModule(new URL("../src/connectors/gmail-poll-oauth.ts", import.meta.url));
  let created;
  const { startGmailPolling } = loadPollOAuth(name => ({
    "@xmatrix/protocol": { lowercaseHex, sha256Hex }, "../index-shared": shared, "../deployment-origins": { appOrigin },
    "./credentials": { gmailRoutingRepository: () => ({ create: async inp => { created = inp; return "route-1"; } }) },
    "./oauth": oauth, "../relay-v2-primitives": { base64UrlEncodeBytes }, "./gmail-poll-client": polling, "./http": { ProviderRequestError: httpMod.ProviderRequestError },
  })[name]);
  const hubEnv = { ...pollEnv, HUB_URL: "https://xmatrix-hub.xmatrix.sh" };
  const startUrl = new URL(await startGmailPolling(hubEnv, new Request(hubEnv.HUB_URL), {
    spaceId: "space-1", userId: "owner", credentialVersion: 3, generation: "generation",
    mailbox: { address: "me@example.com", account: "ca_owned", owner: "user:owner" },
  }));
  assert.equal(startUrl.searchParams.get("redirect_uri"), `${hubEnv.HUB_URL}/api/connectors/oauth/callback`);
  assert.deepEqual(startUrl.searchParams.get("scope").split(" ").sort(), [...polling.GMAIL_POLL_SCOPES].sort());
  assert.deepEqual([startUrl.searchParams.get("include_granted_scopes"), startUrl.searchParams.get("code_challenge_method")], ["false", "S256"]);
  const expectedChallenge = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(created.selection.oauthVerifier))).toString("base64url");
  assert.equal(startUrl.searchParams.get("code_challenge"), expectedChallenge);
  const parsedClaims = await gmailPollState(pollEnv, startUrl.searchParams.get("state"));
  assert.deepEqual([parsedClaims.userId, parsedClaims.spaceId, parsedClaims.oauthVerifier, created.mode, created.credentialVersion],
    ["owner", "space-1", undefined, "poll", 3]);

  // Native watch config, OAuth, history paging, Pub/Sub payload, worker ingress routing, and RS256 JWT verification
  const watchTarget = "https://xmatrix-hub.xmatrix.sh/api/connectors/gmail-watch/events";
  const watchEnv = {
    GMAIL_WATCH_CLIENT_ID: "123456-abcdef.apps.googleusercontent.com", GMAIL_WATCH_CLIENT_SECRET: "fixture-secret",
    GMAIL_WATCH_TOPIC: "projects/xmatrix-notify/topics/mail-events", GMAIL_WATCH_SUBSCRIPTION: "projects/xmatrix-notify/subscriptions/mail-push",
    GMAIL_WATCH_PUSH_EMAIL: "mail-push@xmatrix-notify.iam.gserviceaccount.com", GMAIL_WATCH_PUSH_AUDIENCE: watchTarget,
  };
  assert.equal(parseGmailWatchConfig({}), undefined);
  assert.equal(parseGmailWatchConfig(watchEnv).subscription, watchEnv.GMAIL_WATCH_SUBSCRIPTION);
  for (const key of Object.keys(watchEnv)) assert.throws(() => parseGmailWatchConfig({ ...watchEnv, [key]: "" }));
  for (const aud of ["http://hub.example.com/api/connectors/gmail-watch/events", "https://127.0.0.1/api/connectors/gmail-watch/events", "https://hub.example.com/other", `${watchTarget}?key=secret`]) {
    assert.throws(() => parseGmailWatchConfig({ ...watchEnv, GMAIL_WATCH_PUSH_AUDIENCE: aud }));
  }
  assert.throws(() => parseGmailWatchConfig({ ...watchEnv, GMAIL_WATCH_SUBSCRIPTION: "projects/other/subscriptions/mail-push" }));

  const watchTok = { access_token: "fixture-access", refresh_token: "fixture-refresh", scope: GMAIL_WATCH_SCOPE, token_type: "Bearer", expires_in: 3600 };
  for (const changes of [{ scope: "https://mail.google.com/" }, { scope: `${GMAIL_WATCH_SCOPE} ${GMAIL_WATCH_SCOPE}` }, { refresh_token: undefined }, { scope: undefined }]) {
    await fetched([{ body: { ...watchTok, ...changes } }], () => assert.rejects(gmailWatchToken(watchEnv, { grant_type: "authorization_code", code: "c" }, true), /notification-only/));
  }
  assert.equal((await fetched([{ body: watchTok }], () => gmailWatchToken(watchEnv, { grant_type: "authorization_code", code: "c" }, true))).result.refreshToken, "fixture-refresh");
  await fetched([{ status: 400, body: { error: "invalid_grant" } }], () => assert.rejects(gmailWatchToken(watchEnv, { grant_type: "refresh_token", refresh_token: "r" }, false), e => e.status === 401));
  await fetched([{ status: 403, body: { error: { errors: [{ reason: "userRateLimitExceeded" }], message: "Rate limit" } } }], () => assert.rejects(nativeGmailGet("fixture-access", "/profile"), e => e.status === 403));
  await fetched([{ body: { emailAddress: "Me@Example.com" } }], () => verifyGmailWatchMailbox("fixture-access", "me@example.com"));
  await fetched([{ body: { emailAddress: "other@example.com" } }], () => assert.rejects(verifyGmailWatchMailbox("fixture-access", "me@example.com"), e => e.status === 401));

  const watched = await fetched([{ body: { historyId: "100", expiration: String(Date.now() + 86400000) } }], () => renewGmailWatch(watchEnv, "fixture-access"));
  assert.deepEqual(watched.calls[0].body, { topicName: watchEnv.GMAIL_WATCH_TOPIC, labelIds: ["INBOX"], labelFilterBehavior: "include" });
  const histPage = await fetched([{ body: { historyId: "200", nextPageToken: "next-page", history: [{ messagesAdded: [
    { message: { id: "abcdef1234567890", labelIds: ["INBOX"] } }, { message: { id: "abcdef1234567891", labelIds: ["INBOX", "SENT"] } },
    { message: { id: "abcdef1234567890", labelIds: ["INBOX"] } }, { message: { id: "abcdef1234567892", labelIds: ["SPAM"] } },
  ] }] } }], () => gmailIncomingChanges("fixture-access", "100"));
  assert.deepEqual(histPage.result, { messages: ["abcdef1234567890"], historyId: "100", pageToken: "next-page" });
  const histLast = await fetched([{ body: { historyId: "200" } }], () => gmailIncomingChanges("fixture-access", "100", "next-page"));
  assert.deepEqual([histLast.result.historyId, histLast.result.pageToken], ["200", undefined]);

  const pubMsg = { data: base64url(JSON.stringify({ emailAddress: "ME@example.com", historyId: "100" })), messageId: "123" };
  assert.deepEqual(gmailPushPayload({ subscription: watchEnv.GMAIL_WATCH_SUBSCRIPTION, message: pubMsg }, watchEnv.GMAIL_WATCH_SUBSCRIPTION), { address: "me@example.com", historyId: "100" });
  for (const bad of [{ subscription: "other", message: pubMsg }, { subscription: watchEnv.GMAIL_WATCH_SUBSCRIPTION, message: { ...pubMsg, data: "bad" } }, { subscription: watchEnv.GMAIL_WATCH_SUBSCRIPTION, message: { ...pubMsg, messageId: "bad" } }]) {
    assert.throws(() => gmailPushPayload(bad, watchEnv.GMAIL_WATCH_SUBSCRIPTION));
  }

  // Worker ingress routing boundary
  const req = () => new Request(watchTarget, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  const unavail = await worker.fetch(req(), {}, { waitUntil: () => {} });
  assert.equal(unavail.status, 503);
  assert.deepEqual(await unavail.json(), { error: "Gmail notifications are unavailable" });
  assert.equal((await worker.fetch(req(), watchEnv, { waitUntil: () => {} })).status, 401);

  // RS256 push JWT verification
  const keys = await generateKeyPair("RS256");
  const otherKeys = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(keys.publicKey), kid: "gmail-security-fixture", alg: "RS256", use: "sig" };
  const sign = (claims = {}, { iss = "https://accounts.google.com", aud = watchTarget, key = keys.privateKey } = {}) =>
    new SignJWT({ email: watchEnv.GMAIL_WATCH_PUSH_EMAIL, email_verified: true, ...claims })
      .setProtectedHeader({ alg: "RS256", kid: jwk.kid }).setIssuer(iss).setAudience(aud).setIssuedAt().setExpirationTime("5m").sign(key);
  const receive = jwt => handleGmailWatchPush(watchEnv, new Request(watchTarget, { method: "POST", headers: { authorization: `Bearer ${jwt}` }, body: "{}" }),
    () => assert.fail("unauthenticated work must never be queued"));
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ keys: [jwk] });
  try {
    assert.equal((await receive(await sign())).status, 400);
    for (const badJwt of [
      await sign({ email: "other@xmatrix-notify.iam.gserviceaccount.com" }),
      await sign({ email_verified: false }),
      await sign({}, { iss: "https://attacker.example" }),
      await sign({}, { aud: "https://other.example" }),
      await sign({}, { key: otherKeys.privateKey }),
    ]) {
      assert.equal((await receive(badJwt)).status, 401);
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Gmail notification drain: caching, Norn-only routing, channel ownership, lease renewal, gaps, and PG outage cutoff", async () => {
  const loadDrain = await compileCommonJsSourceModule(new URL("../src/connectors/gmail-notification-drain.ts", import.meta.url));
  const drainEnv = {
    CONNECTOR_GOOGLE_CLIENT_ID: "fixture-google", CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-secret",
    CONNECTOR_GMAIL_CLIENT_ID: "fixture-gmail", CONNECTOR_COMPOSIO_API_KEY: "fixture-composio",
  };
  const counts = { id: "INBOX", messagesTotal: 10, messagesUnread: 7, threadsTotal: 8, threadsUnread: 6 };
  const makeDrainer = async ({ jobsOverride, resolveOverride, finishOverride } = {}) => {
    const baseJob = {
      id: "route-1", spaceId: "space-1", connectionId: "space-1:gmail", credentialVersion: 1, generation: "generation",
      userId: "owner", mode: "poll", historyId: "100", pendingWake: false,
      nextSearchAt: new Date(Date.now() + 900000).toISOString(),
      selection: {
        address: "me@example.com", account: "ca_owned", owner: "user:owner",
        refreshToken: "private-refresh", appIdentity: await polling.gmailPollIdentity(drainEnv),
        pollToken: { accessToken: "private-access", expiresAt: Date.now() + 3600000 },
      },
    };
    const calls = { reported: [], finish: [], stage: [], append: [], automation: [], cached: [], searched: 0, read: [], stored: [], heartbeat: [], order: [], seen: [] };
    const autoRead = { result: { detail: "private body" } };
    const routes = { "gmail:me@example.com": [{ channelId: "channel-1", authorityRootUserId: "owner", features: ["message.received"] }], "gmail:*": [] };
    let pending = [];
    const state = { current: true, nornListening: false };
    const repository = {
      cleanup: async () => {}, claim: async () => jobsOverride ? jobsOverride(baseJob) : [baseJob],
      current: async j => { calls.seen.push(j.id); return state.current; },
      heartbeat: async j => { calls.heartbeat.push(j.id); calls.order.push("heartbeat"); }, polled: async () => {},
      pending: async () => pending,
      stage: async (_j, ids, historyId, pageToken) => { calls.stage.push({ ids, historyId, pageToken }); pending = [...ids]; },
      delivered: async (_j, id) => { pending = pending.filter(item => item !== id); },
      searched: async () => { calls.searched++; },
      cachePollToken: async (_j, tok) => { calls.cached.push(tok); },
      finish: finishOverride ?? (async (_j, outcome) => { calls.finish.push(outcome); }),
    };
    const imports = {
      "@xmatrix/db": db, "@xmatrix/protocol": { genericConnectorEventCard },
      "./credentials": {
        gmailRoutingRepository: () => repository,
        connectorAppRepository: () => ({ connectorEventRoutes: async ({ sourceRef }) => routes[sourceRef] ?? [] }),
        connectorCredentialRepository: () => ({ resolve: resolveOverride ?? (async () => ({ version: 1, connectionGeneration: "generation", values: { mailboxes: JSON.stringify([baseJob.selection]) } })) }),
      },
      "./gmail-mailboxes": { parseMailboxes }, "./gmail-poll-client": polling, "./gmail-notification-api": { gmailIncomingChanges },
      "./gmail-watch-client": {}, "./http": { ProviderRequestError: httpMod.ProviderRequestError },
      "./gmail-read-failure": { reportGmailNotificationFailure: err => { calls.reported.push(err); } },
      "./gmail-auto-read": { autoReadGmailMessage: async (_e, inp) => { calls.read.push(inp); calls.order.push("read"); return typeof autoRead.result === "function" ? autoRead.result() : autoRead.result; } },
      "./private-result-content": { writeConnectorPrivateResult: async (_e, inp) => { calls.stored.push(inp); } },
      "./event-ingress": {
        connectorEventMessageId: (p, eid, cid) => `app:${p}:${eid}:${cid}`,
        appendToRoutes: async (_e, append, p, ev, targets, appMetadata) => {
          for (const route of targets) await append(_e, route.channelId, { channelId: route.channelId, body: ev.body, card: ev.card, messageId: `app:${p}:${ev.eventId}:${route.channelId}`, appMetadata, stored: calls.stored.length });
        },
      },
      "../product-message-append": { dispatchProductMessageAppend: async (_e, _c, msg) => { calls.append.push(msg); return new Response(); } },
      "../norn-events": { hasWaitingNornProgram: async () => state.nornListening },
      "../norn-host": { appStream, eventsStream }, "../norn-libraries": { extractGmailEventData },
      "../outside-events": { connectorEventArrived: async (_e, ev) => { calls.automation.push(ev); } },
    };
    const { drainGmailNotifications } = loadDrain(name => imports[name]);
    return { job: baseJob, state, calls, routes, autoRead, run: () => drainGmailNotifications(drainEnv) };
  };
  const addedHist = (...ids) => gmail({ historyId: "200", history: ids.map(id => ({ messagesAdded: [{ message: { id, labelIds: ["INBOX"] } }] })) });

  // Idle cache reuse vs due search
  const idle = await makeDrainer();
  const idleRes = await fetched([{ body: counts }], idle.run);
  assert.equal(idleRes.calls.length, 1);
  assert.deepEqual([idle.calls.finish, idle.calls.searched], [["done"], 0]);

  const due = await makeDrainer(); due.job.nextSearchAt = new Date(Date.now() - 1).toISOString();
  await fetched([{ body: counts }, addedHist("abcdef1234567890")], due.run);
  assert.deepEqual([due.calls.searched, due.calls.append.length, due.calls.automation.length], [1, 1, 1]);
  assert.deepEqual(due.calls.stage, [{ ids: ["abcdef1234567890"], historyId: "200", pageToken: undefined }]);
  assertNoSecretLeak(due.calls.append, [/private-refresh/, /private-access/]);

  // Norn-only listener: delivers structured headers without Channel posts, retries on auto-read failure
  const norn = await makeDrainer();
  norn.routes["gmail:me@example.com"] = []; norn.state.nornListening = true;
  norn.autoRead.result = { detail: "From: user@corp.io\nTo: feedback@xmatrix.sh\nSubject: Re: Pro invitation\n\nLove it" };
  norn.job.nextSearchAt = new Date(Date.now() - 1).toISOString();
  await fetched([{ body: counts }, addedHist("fedcba0987654321")], norn.run);
  assert.deepEqual([norn.calls.append.length, norn.calls.stored.length, norn.calls.read.length, norn.calls.automation.length], [0, 0, 1, 1]);
  assert.deepEqual(norn.calls.automation[0].event.data, { messageId: "fedcba0987654321", to: ["feedback@xmatrix.sh"], subject: "Re: Pro invitation", from: "user@corp.io" });

  const nornRetry = await makeDrainer();
  nornRetry.routes["gmail:me@example.com"] = []; nornRetry.state.nornListening = true;
  nornRetry.autoRead.result = { unread: "It could not be read automatically." };
  nornRetry.job.nextSearchAt = new Date(Date.now() - 1).toISOString();
  await fetched([{ body: counts }, addedHist("abcdef0000000001")], nornRetry.run);
  assert.deepEqual([nornRetry.calls.automation.length, nornRetry.calls.finish[0]], [0, "retry"]);

  // Multi-channel owner routing, deduplication, private-result-before-append, no leak
  const routed = await makeDrainer(); routed.job.pendingWake = true;
  routed.routes["gmail:me@example.com"].push({ channelId: "channel-other", authorityRootUserId: "someone-else", features: ["message.received"] }, { channelId: "channel-muted", authorityRootUserId: "owner", features: [] });
  routed.routes["gmail:*"].push({ channelId: "channel-all", authorityRootUserId: "owner", features: ["message.received"] }, { channelId: "channel-1", authorityRootUserId: "owner", features: ["message.received"] });
  await fetched([{ body: counts }, addedHist("abcdef1234567890")], routed.run);
  assert.deepEqual(routed.calls.append.map(m => m.channelId), ["channel-1", "channel-all"]);
  assert.deepEqual(routed.calls.append.map(m => m.stored), [2, 2]);
  assert.equal(routed.calls.automation[0].event.sourceRef, "gmail:me@example.com");
  assert.deepEqual(routed.calls.stored.map(r => [r.channelId, r.ownerUserId, r.messageId, r.detail]), [
    ["channel-1", "owner", "app:gmail:route-1:abcdef1234567890:channel-1", "private body"],
    ["channel-all", "owner", "app:gmail:route-1:abcdef1234567890:channel-all", "private body"],
  ]);
  for (const msg of routed.calls.append) {
    assert.deepEqual(msg.appMetadata, { xmatrixPrivateConnectorResultOwner: "owner" });
    assert.equal(msg.card?.provider, "gmail");
    assert.equal(msg.card?.title?.en, "New message");
  }
  assertNoSecretLeak([routed.calls.append, routed.calls.automation], [/private body/]);

  // Unread failure, mid-read revocation, backlog heartbeat order, 503 retry, blocked, refresh & gap
  const unread = await makeDrainer(); unread.job.pendingWake = true; unread.autoRead.result = { unread: "It could not be read automatically." };
  await fetched([{ body: counts }, addedHist("abcdef1234567890")], unread.run);
  assert.deepEqual([unread.calls.stored.length, unread.calls.append[0].appMetadata, unread.calls.finish], [0, undefined, ["done"]]);
  assert.match(unread.calls.append[0].body, /@gmail:read:abcdef1234567890\. It could not be read automatically\.$/u);

  const revoked = await makeDrainer(); revoked.job.pendingWake = true;
  revoked.autoRead.result = () => { revoked.state.current = false; return { detail: "private body" }; };
  await fetched([{ body: counts }, addedHist("abcdef1234567890")], revoked.run);
  assert.deepEqual([revoked.calls.stored.length, revoked.calls.append.length, revoked.calls.reported.length, revoked.calls.finish], [0, 0, 0, ["retry"]]);

  const backlog = await makeDrainer(); backlog.job.pendingWake = true;
  const ids = ["abcdef1234567890", "bcdef12345678901", "cdef123456789012"];
  await fetched([{ body: counts }, addedHist(...ids)], backlog.run);
  assert.deepEqual(backlog.calls.order, ["heartbeat", "read", "heartbeat", "read", "heartbeat", "read"]);
  assert.deepEqual([backlog.calls.finish, backlog.calls.reported.length], [["done"], 0]);

  const transient = await makeDrainer(); transient.job.pendingWake = true;
  await fetched([{ body: counts }, { status: 503, body: {} }], transient.run);
  assert.deepEqual([transient.calls.finish, transient.calls.stage.length, transient.calls.reported.length], [["retry"], 0, 1]);

  const stopped = await makeDrainer(); stopped.state.current = false;
  await fetched([], stopped.run);
  assert.deepEqual([stopped.calls.finish, stopped.calls.append.length], [["blocked"], 0]);

  const expired = await makeDrainer(); expired.job.selection.pollToken.expiresAt = 0;
  await fetched([{ body: { access_token: "private-new-access", token_type: "Bearer", expires_in: 3600 } }, { body: counts }], expired.run);
  assert.equal(expired.calls.cached[0].accessToken, "private-new-access");

  const gap = await makeDrainer(); gap.job.pendingWake = true;
  await fetched([{ body: counts }, gmail({}, 404), gmail({ emailAddress: "me@example.com", historyId: "300" })], gap.run);
  assert.deepEqual(gap.calls.stage, [{ ids: [], historyId: "300", pageToken: undefined }]);
  assert.match(gap.calls.append[0].body, /history expired/);
  assert.deepEqual([gap.calls.automation.length, gap.calls.finish], [0, ["done"]]);

  // PG circuit outage cuts off second 4-job chunk
  const circuitErr = new db.DatabaseCircuitOpenError("shard-0", 1_000);
  const pgOutage = await makeDrainer({
    jobsOverride: base => Array.from({ length: 6 }, (_, i) => ({ ...base, id: `route-${i + 1}` })),
    resolveOverride: async () => { throw circuitErr; },
    finishOverride: async () => { throw circuitErr; },
  });
  await pgOutage.run();
  assert.deepEqual(pgOutage.calls.seen, ["route-1", "route-2", "route-3", "route-4"]);
  assert.equal(pgOutage.calls.reported.length, 4);
});
