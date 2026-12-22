import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { MACHINE_CODEX_VOICE_CAPABILITY, parseBrowserReadAnswer } from "@xmatrix/protocol";
import { deriveSmtpHost, htmlToPlainText, isBlockedIp, mailRelay, serve } from "../../../deploy/mail-relay/server.mjs";
import { BrowserReadWaits, browserReadText } from "../src/browser-read.ts";
import { BROWSE_COMMAND } from "../src/cli-commands-call.ts";
import { recordCommandResult } from "../src/command-result.ts";
import { GMAIL_ACTIONS } from "../src/connectors/actions/gmail.ts";
import {
  MAIL_SNAPSHOT_TTL_MS,
  mailSnapshotLinks,
  reconcileDueMailSnapshots,
  serveMailSnapshot,
} from "../src/connectors/mail-snapshot-link.ts";
import {
  registerCodexVoiceRoutes,
  selectOwnerCodexVoiceAvailability,
} from "../src/index-routes-codex-voice.ts";
import { registerLogExcerptRoutes } from "../src/index-routes-log-excerpts.ts";
import { registerWorktreeActionRoutes } from "../src/index-routes-worktree-actions.ts";
import {
  parseHumanHibernationAttachment,
  serializeHumanHibernationAttachment,
} from "../src/runtime-transport/human-hibernation.ts";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import { forAll } from "./support/property.mjs";

const VOICE_SPACE = "space-1";
const VOICE_SESSION = "00000000-0000-4000-8000-000000000002";
const VOICE_CONTROL = "voice:00000000-0000-4000-8000-000000000001";
const LOG_CONTROL = "logs:00000000-0000-4000-8000-000000000000";
const WORKTREE_CONTROL = "worktree:00000000-0000-4000-8000-000000000000";

function codexDaemon(overrides = {}) {
  return {
    id: "daemon:laptop",
    email: "owner@example.test",
    name: "Laptop",
    machineName: "Laptop",
    machineId: "machine:laptop",
    hostId: "laptop.local",
    status: "online",
    lastSeenAt: "2026-12-02T19:30:00.000Z",
    capabilities: [MACHINE_CODEX_VOICE_CAPABILITY],
    metadata: {
      harnesses: {
        schemaVersion: 1,
        capturedAt: "2026-12-02T19:29:00.000Z",
        items: [{ id: "codex", installed: true, version: "0.173.0", probeStatus: "ok", login: "signed_in" }],
      },
    },
    ...overrides,
  };
}

function jsonPost(app, path, body, method = "POST") {
  return app.request(path, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }, {});
}

function createVoiceApp(user, { daemons = [codexDaemon()], member = true, initialVoice = null, accountExists = true } = {}) {
  const calls = [];
  let storedVoice = initialVoice;
  const app = new Hono();
  registerCodexVoiceRoutes(app, {
    authenticate: async () => user,
    isSpaceMember: async () => member,
    daemons: async () => { calls.push({ name: "daemons" }); return daemons; },
    issue: async (_env, input) => { calls.push({ name: "issue", input }); return { ok: true }; },
    status: async (_env, ownerUserId, id) => {
      calls.push({ name: "status", input: { ownerUserId, controlId: id } });
      return ownerUserId === "owner"
        ? { controlId: id, status: "ready", sessionId: VOICE_SESSION, action: "start", sdpAnswer: "v=0\r\n" }
        : { status: "missing" };
    },
    readPreference: async (_env, userId) => {
      calls.push({ name: "readPreference", input: { userId } });
      return accountExists ? { voice: storedVoice } : null;
    },
    writePreference: async (_env, userId, voice) => {
      calls.push({ name: "writePreference", input: { userId, voice } });
      if (!accountExists) return false;
      storedVoice = voice;
      return true;
    },
  });
  return {
    calls,
    status: () => app.request(`/api/spaces/${VOICE_SPACE}/voice/codex/status`, {}, {}),
    post: (body) => jsonPost(app, `/api/spaces/${VOICE_SPACE}/voice/codex/actions`, body),
    get: (id) => app.request(`/api/spaces/${VOICE_SPACE}/voice/codex/actions/${encodeURIComponent(id)}`, {}, {}),
    getPreference: () => app.request("/api/me/codex-voice", {}, {}),
    putPreference: (body) => jsonPost(app, "/api/me/codex-voice", body, "PUT"),
  };
}

test("Codex voice availability ranking, failover ordering, action routes, and preference CRUD enforce human ownership", async () => {
  assert.deepEqual(selectOwnerCodexVoiceAvailability([codexDaemon()]), {
    available: true,
    machineId: "machine:laptop",
    machineName: "Laptop",
    daemonId: "daemon:laptop",
  });
  for (const [list, reason] of [
    [[], "no_codex_machine"],
    [[codexDaemon({ status: "offline" })], "codex_machine_offline"],
    [[codexDaemon({ capabilities: [] })], "daemon_upgrade_required"],
    [[codexDaemon({ metadata: { harnesses: { schemaVersion: 1, capturedAt: "2026-12-02T19:29:00.000Z", items: [{ id: "codex", installed: true, version: "0.173.0", probeStatus: "ok", login: "signed_out" }] } } })], "codex_not_signed_in"],
  ]) {
    assert.equal(selectOwnerCodexVoiceAvailability(list).reason, reason);
  }

  const now = Date.parse("2026-12-09T21:00:00.000Z");
  const observedAt = "2026-12-09T20:55:00.000Z";
  const withNet = (codex) => ({
    ...codexDaemon().metadata,
    machineResources: {
      network: {
        observedAt,
        target: "cloudflare-speed",
        protocol: "https",
        attempts: 10,
        failures: 0,
        latencyMedianMs: 40,
        latencyP95Ms: 80,
        harnesses: { codex: { observedAt, protocol: "https", ...codex } },
      },
    },
  });
  const candidates = [
    codexDaemon({ id: "daemon:workstation", machineId: "machine:workstation", name: "Workstation", machineName: "Workstation", lastSeenAt: "2026-12-09T20:59:59.000Z", metadata: withNet({ attempts: 6, failures: 6 }) }),
    codexDaemon({ id: "daemon:silent", machineId: "machine:silent", name: "Silent", machineName: "Silent", lastSeenAt: "2026-12-09T20:59:58.000Z", unansweredSince: "2026-12-09T20:58:00.000Z", metadata: withNet({ attempts: 6, failures: 0, latencyMedianMs: 5, latencyP95Ms: 10 }) }),
    codexDaemon({ id: "daemon:flaky-voice", machineId: "machine:flaky-voice", name: "Flaky Voice", machineName: "Flaky Voice", lastSeenAt: "2026-12-09T20:59:59.500Z", codexVoiceFailedAt: "2026-12-09T20:59:00.000Z", metadata: withNet({ attempts: 6, failures: 0, latencyMedianMs: 4, latencyP95Ms: 8 }) }),
    codexDaemon({ id: "daemon:box", machineId: "machine:box", name: "Box", machineName: "Box", lastSeenAt: "2026-12-09T20:59:55.000Z" }),
    codexDaemon({ id: "daemon:laptop", machineId: "machine:laptop", name: "Laptop", machineName: "Laptop", lastSeenAt: "2026-12-09T20:59:50.000Z", metadata: withNet({ attempts: 6, failures: 0, latencyMedianMs: 240, latencyP95Ms: 255 }) }),
    codexDaemon({ id: "daemon:studio-server", machineId: "machine:studio-server", name: "Studio Server", machineName: "Studio Server", lastSeenAt: "2026-12-09T20:59:00.000Z", metadata: withNet({ attempts: 6, failures: 0, latencyMedianMs: 11, latencyP95Ms: 45 }) }),
  ];
  const ranked = selectOwnerCodexVoiceAvailability(candidates, undefined, now);
  assert.equal(ranked.available, true);
  assert.equal(ranked.machineId, "machine:studio-server");
  assert.deepEqual(
    ranked.candidates?.map((c) => c.machineId),
    ["machine:studio-server", "machine:laptop", "machine:box", "machine:flaky-voice", "machine:workstation", "machine:silent"],
  );

  const owner = createVoiceApp({ id: "owner" });
  assert.equal((await (await owner.status()).json()).available, true);
  const postRes = await owner.post({ sessionId: VOICE_SESSION, action: "start", sdpOffer: "v=0\r\n" });
  assert.equal(postRes.status, 202);
  assert.equal(owner.calls.filter((c) => c.name === "daemons").length, 2);
  assert.match((await postRes.json()).controlId, /^voice:[0-9a-f-]{36}$/u);
  const issued = owner.calls.find((c) => c.name === "issue").input;
  assert.deepEqual([issued.commandType, issued.ownerUserId, issued.machineId, issued.payload.type], ["codex_voice", "owner", "machine:laptop", "machine_codex_voice"]);
  assert.equal((await (await owner.get(VOICE_CONTROL)).json()).sdpAnswer, "v=0\r\n");

  const agent = createVoiceApp({ id: "agent-run:1", agentRun: { ownerUserId: "owner", runId: "r1" } });
  const outsider = createVoiceApp({ id: "outsider" }, { member: false });
  for (const denied of [agent, outsider]) {
    assert.equal((await denied.status()).status, 403);
    assert.equal((await denied.post({ sessionId: VOICE_SESSION, action: "stop" })).status, 403);
  }
  const noCodex = createVoiceApp({ id: "owner" }, { daemons: [] });
  assert.equal((await noCodex.post({ sessionId: VOICE_SESSION, action: "start", sdpOffer: "v=0\r\n" })).status, 409);
  assert.equal((await owner.get("logs:00000000-0000-4000-8000-000000000001")).status, 404);

  assert.deepEqual(await (await owner.getPreference()).json(), { voice: null });
  assert.deepEqual(await (await owner.putPreference({ voice: "juniper" })).json(), { voice: "juniper" });
  assert.deepEqual(await (await owner.getPreference()).json(), { voice: "juniper" });
  assert.deepEqual(await (await owner.putPreference({ voice: null })).json(), { voice: null });
  assert.equal((await owner.putPreference({ voice: "Not Valid" })).status, 400);
  assert.equal((await owner.putPreference({})).status, 400);
  assert.equal((await owner.post({ sessionId: VOICE_SESSION, action: "list_voices" })).status, 202);
  assert.equal(owner.calls.at(-1).input.payload.action, "list_voices");
  assert.equal((await agent.getPreference()).status, 403);
  assert.equal((await agent.putPreference({ voice: "cove" })).status, 403);
  const missing = createVoiceApp({ id: "missing" }, { accountExists: false });
  assert.equal((await missing.getPreference()).status, 404);
  assert.equal((await missing.putPreference({ voice: "cove" })).status, 404);
});

test("worktree-action and log-excerpt routes restrict Machine operations strictly to the signed-in human owner", async () => {
  const daemon = { id: "daemon:a", email: "owner@example.test", machineId: "machine:a", hostId: "host-a", status: "online" };
  const makeRoute = (kind, user, daemons = [daemon]) => {
    const calls = [];
    const app = new Hono();
    const common = {
      authenticate: async () => user,
      daemons: async () => daemons,
      issue: async (_env, input) => { calls.push({ name: "issue", input }); return { ok: true }; },
    };
    if (kind === "worktree") {
      registerWorktreeActionRoutes(app, {
        ...common,
        status: async (_env, ownerUserId, id) => { calls.push({ name: "status", input: { ownerUserId, controlId: id } }); return { controlId: id, action: "list", status: "running" }; },
        latest: async (_env, ownerUserId, machineId) => { calls.push({ name: "latest", input: { ownerUserId, machineId } }); return undefined; },
      });
    } else {
      registerLogExcerptRoutes(app, {
        ...common,
        status: async (_env, ownerUserId, id) => {
          calls.push({ name: "status", input: { ownerUserId, controlId: id } });
          return ownerUserId === "owner" ? { controlId: id, status: "succeeded", excerpt: "== daemon.err ==\nok" } : { status: "missing" };
        },
      });
    }
    const base = kind === "worktree" ? "/api/machine-daemons/worktree-actions" : "/api/machine-daemons/log-excerpts";
    return {
      calls,
      post: (body) => jsonPost(app, base, body),
      get: (id) => app.request(`${base}/${encodeURIComponent(id)}`, {}, {}),
      list: (query) => app.request(`${base}${query}`, {}, {}),
    };
  };

  // Worktree actions
  const wtOwner = makeRoute("worktree", { id: "owner" });
  const wtPost = await wtOwner.post({ machineId: "machine:a", action: "reclaim", paths: ["/tmp/a"], command: "rm -rf /" });
  assert.equal(wtPost.status, 202);
  const wtBody = await wtPost.json();
  assert.match(wtBody.controlId, /^worktree:[0-9a-f-]{36}$/u);
  const wtIssued = wtOwner.calls.find((c) => c.name === "issue").input;
  assert.deepEqual(wtIssued.payload, { type: "machine_worktree_action", requestId: wtBody.controlId, action: "reclaim", paths: ["/tmp/a"] });
  assert.deepEqual([wtIssued.ownerUserId, wtIssued.daemonId, wtIssued.commandType, wtIssued.principal.id], ["owner", "daemon:a", "worktree_action", "owner"]);
  assert.equal((await (await wtOwner.get(WORKTREE_CONTROL)).json()).status, "running");
  assert.deepEqual(await (await wtOwner.list("?machineId=machine:a")).json(), { listing: null });

  const wtAgent = makeRoute("worktree", { id: "agent-run:run", agentRun: { ownerUserId: "owner", runId: "run" } });
  assert.deepEqual([
    (await wtAgent.post({ machineId: "machine:a", action: "list" })).status,
    (await wtAgent.get(WORKTREE_CONTROL)).status,
    (await wtAgent.list("?machineId=machine:a")).status,
  ], [403, 403, 403]);
  assert.deepEqual(wtAgent.calls, []);
  for (const invalid of [{ machineId: "machine:a", action: "purge" }, { action: "list" }, { machineId: "machine:a", action: "reclaim" }, { machineId: "machine:a", action: "list", paths: ["/tmp"] }]) {
    assert.equal((await wtOwner.post(invalid)).status, 400);
  }
  assert.equal((await makeRoute("worktree", { id: "owner" }, [{ ...daemon, status: "offline" }]).post({ machineId: "machine:a", action: "list" })).status, 409);
  assert.equal((await wtOwner.get("harness:00000000-0000-4000-8000-000000000000")).status, 404);

  // Log excerpts
  const logOwner = makeRoute("logs", { id: "owner" });
  const logPost = await logOwner.post({ machineId: "machine:a" });
  assert.equal(logPost.status, 202);
  const logBody = await logPost.json();
  assert.match(logBody.controlId, /^logs:[0-9a-f-]{36}$/u);
  const logIssued = logOwner.calls.find((c) => c.name === "issue").input;
  assert.deepEqual(logIssued.payload, { type: "machine_log_excerpt", requestId: logBody.controlId });
  assert.deepEqual([logIssued.ownerUserId, logIssued.daemonId, logIssued.commandType, logIssued.principal.id], ["owner", "daemon:a", "log_excerpt", "owner"]);
  assert.equal((await (await logOwner.get(LOG_CONTROL)).json()).excerpt, "== daemon.err ==\nok");

  const logAgent = makeRoute("logs", { id: "agent-run:run", agentRun: { ownerUserId: "owner", runId: "run" } });
  assert.equal((await logAgent.post({ machineId: "machine:a" })).status, 403);
  assert.equal((await logAgent.get(LOG_CONTROL)).status, 403);
  assert.deepEqual(logAgent.calls, []);
  for (const invalid of [{}, { machineId: "" }, { machineId: "machine:a", path: "/etc/passwd" }]) {
    assert.equal((await logOwner.post(invalid)).status, 400);
  }
  assert.equal((await makeRoute("logs", { id: "owner" }, [{ ...daemon, status: "offline" }]).post({ machineId: "machine:a" })).status, 409);
  assert.equal((await logOwner.get(WORKTREE_CONTROL)).status, 404);
  const logOther = makeRoute("logs", { id: "someone-else" });
  assert.equal((await logOther.get(LOG_CONTROL)).status, 404);
  assert.deepEqual(logOther.calls.map((c) => c.input.ownerUserId), ["someone-else"]);
});

test("mail relay blocks private IPs, derives SMTP hosts, serves IMAP/SMTP/health, and strips HTML linearly", async () => {
  for (const blocked of [
    "10.0.0.1", "127.0.0.1", "100.64.0.1", "169.254.169.254", "172.16.0.1", "192.168.1.1",
    "::1", "fe80::1", "febf::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe", "64:ff9b::1",
  ]) {
    assert.equal(isBlockedIp(blocked), true, blocked);
  }
  assert.equal(isBlockedIp("203.0.113.10"), false);
  assert.equal(isBlockedIp("2606:2800:220:1:248:1893:25c8:1946"), false);
  await forAll(4101, 60, (rng) => {
    const b = rng.int(0, 255);
    const c = rng.int(0, 255);
    const d = rng.int(1, 254);
    assert.equal(isBlockedIp(`10.${b}.${c}.${d}`), true);
    assert.equal(isBlockedIp(`127.${b}.${c}.${d}`), true);
  });

  for (const [imap, smtp] of [
    ["imap.qiye.163.com", "smtp.qiye.163.com"],
    ["imaphz.qiye.163.com", "smtphz.qiye.163.com"],
    ["hwimap.qiye.163.com", "hwsmtp.qiye.163.com"],
    ["hwhzimap.qiye.163.com", "hwhzsmtp.qiye.163.com"],
    ["hwimap.exmail.qq.com", "hwsmtp.exmail.qq.com"],
  ]) {
    assert.equal(deriveSmtpHost(imap), smtp);
  }

  const token = "mail_relay_token_0123456789abcdef01234567";
  const tokenSha256 = createHash("sha256").update(token).digest("hex");
  const mailbox = { email: "desk@example.com", password: "app-password", imapHost: "imap.example.com", smtpHost: "smtp.example.com", smtpPort: 465 };
  const authReq = (body) => ({ method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const makeRelay = (overrides = {}) => {
    const calls = [];
    const fake = {
      calls,
      resolve: async (hostname) => { calls.push({ resolve: hostname }); return [{ address: "203.0.113.10", family: 4 }]; },
      openImap: async (options) => {
        calls.push({ openImap: options.host });
        return {
          list: async () => [{ path: "INBOX" }, { path: "Sent" }],
          status: async () => ({ messages: 3, unseen: 1, uidNext: 9 }),
          mailboxOpen: async () => {},
          search: async (criteria) => { calls.push({ search: criteria }); return [7, 8]; },
          fetchOne: async () => ({ envelope: { subject: "Hello", from: [{ address: "a@b.co" }], date: new Date("2026-12-01T00:00:00Z") }, source: Buffer.from("Subject: Hello\r\nFrom: a@b.co\r\n\r\nBody") }),
          logout: async () => {},
        };
      },
      parseMail: async () => ({ subject: "Verify", from: { text: "noreply@example.com" }, replyTo: { text: "support@example.com" }, to: { text: "desk@example.com" }, date: new Date("2026-12-01T00:00:00Z"), messageId: "<html@example>", text: "", html: "<style>p{color:red}</style><p>Hello &amp; welcome</p><br><div>Code: 123456</div>" }),
      sendMail: async (message) => { calls.push({ sendMail: message.to, host: message.host }); return { messageId: "<out@example>" }; },
      ...overrides,
    };
    return { handler: mailRelay({ tokenSha256, transport: fake }), fake };
  };

  const { handler, fake } = makeRelay();
  assert.deepEqual(await (await handler(new Request("https://relay.test/v1/list_folders", authReq({ mailbox })))).json(), { ok: true, data: { folders: ["INBOX", "Sent"] } });
  const searched = await (await handler(new Request("https://relay.test/v1/search", authReq({ mailbox, folder: "INBOX", query: "Verify" })))).json();
  assert.equal(searched.data.messages.length, 2);
  assert.deepEqual(fake.calls.find((c) => "search" in c)?.search, { text: "Verify" });
  const got = await (await handler(new Request("https://relay.test/v1/get", authReq({ mailbox, uid: 8 })))).json();
  assert.equal(got.data.replyTo, "support@example.com");
  assert.equal(got.data.text, "Hello & welcome\n\nCode: 123456");
  const sent = await (await handler(new Request("https://relay.test/v1/send", authReq({ mailbox, to: "to@example.com", subject: "Hi", text: "There" })))).json();
  assert.equal(sent.data.messageId, "<out@example>");
  assert.equal(fake.calls.at(-1).sendMail, "to@example.com");

  fake.resolve = async () => [{ address: "10.0.0.1", family: 4 }];
  const blockedRes = await handler(new Request("https://relay.test/v1/list_folders", authReq({ mailbox })));
  assert.equal(blockedRes.status, 502);
  assert.match((await blockedRes.json()).error, /blocked/u);
  assert.equal((await handler(new Request("https://relay.test/v1/list_folders", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }))).status, 401);
  assert.equal((await handler(new Request("https://relay.test/health"))).status, 200);
  assert.throws(() => mailRelay({ tokenSha256: "" }), /MAIL_RELAY_TOKEN_SHA256/u);

  const server = serve(handler, 0);
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/health`)).status, 200);
  } finally {
    server.close();
  }

  assert.equal(htmlToPlainText("<p>&amp;lt;script&amp;gt; &amp;quot;hi&amp;quot; &amp;#39;x&amp;#39; &amp;amp; &lt;b&gt;&apos;ok&apos;&lt;/b&gt;</p>"), "&lt;script&gt; &quot;hi&quot; &#39;x&#39; &amp; <b>'ok'</b>");
  assert.equal(htmlToPlainText("<script type=\"text/javascript\">alert(1)</script >Visible<style>body{}</style>Text"), "Visible Text");
  assert.equal(htmlToPlainText("Before<script>unclosed tail"), "Before");
  const t0 = performance.now();
  assert.equal(htmlToPlainText("<script>".repeat(5_000)), "");
  assert.equal(htmlToPlainText("<".repeat(15_000)).length, 15_000);
  assert.equal(htmlToPlainText(`${" ".repeat(25_000)}x`), "x");
  assert.ok(performance.now() - t0 < 300);
});

test("staged mail snapshots serve by unguessable token, reconcile durable leases, and preserve confirmed Gmail sends", async () => {
  const makeStore = () => {
    const objects = new Map(), events = [], failDelete = new Set();
    let failNextPut = false;
    return {
      objects, events, failDelete,
      setFailNextPut(v) { failNextPut = v; },
      async put(key, bytes, options) { events.push(["put", key]); if (failNextPut) { failNextPut = false; throw new Error("R2 put interrupted"); } objects.set(key, { bytes, ...options }); },
      async get(key) { const o = objects.get(key); return o ? { body: o.bytes, httpMetadata: o.httpMetadata, customMetadata: o.customMetadata } : null; },
      async delete(key) { events.push(["delete", key]); if (failDelete.has(key)) throw new Error("R2 delete failed"); objects.delete(key); },
    };
  };
  const makeLeases = (events, nowRef) => {
    const rows = new Map();
    return {
      rows,
      async reserve({ objectKey, commandId, expiresAt }) { events.push(["reserve", objectKey, commandId]); const row = { objectKey, commandId, state: "staged", expiresAt, nextAttemptAt: expiresAt, attempts: 0 }; rows.set(objectKey, row); return row; },
      async markDeleted({ objectKey }) { events.push(["markDeleted", objectKey]); return rows.delete(objectKey); },
      async markDeleteFailed({ objectKey, baseDelayMs = 15_000, now }) {
        events.push(["markDeleteFailed", objectKey]);
        const row = rows.get(objectKey);
        if (!row) return null;
        const delay = Math.min(300_000, baseDelayMs * 2 ** Math.min(row.attempts, 5));
        const updated = { ...row, state: "delete_pending", attempts: row.attempts + 1, nextAttemptAt: new Date((now ? Date.parse(now) : nowRef()) + delay).toISOString() };
        rows.set(objectKey, updated);
        return updated;
      },
      async due({ limit = 50, afterObjectKey, now }) {
        const cutoff = now ? Date.parse(now) : nowRef();
        return [...rows.values()].filter((r) => Date.parse(r.nextAttemptAt) <= cutoff && (!afterObjectKey || r.objectKey > afterObjectKey)).sort((a, b) => (a.objectKey < b.objectKey ? -1 : a.objectKey > b.objectKey ? 1 : 0)).slice(0, limit);
      },
    };
  };

  let now = 1_000;
  const store = makeStore();
  const leases = makeLeases(store.events, () => now);
  const links = mailSnapshotLinks(store, "https://hub.test/", () => now, { leases, commandId: "approval:req-1" });
  const staged = await links.stage(new TextEncoder().encode("MIME"), "multipart/related; boundary=b");
  const token = staged.url.match(/^https:\/\/hub\.test\/api\/connectors\/mail-snapshots\/([A-Za-z0-9_-]{43})$/u)[1];
  const key = `connector-mail-snapshots/${token}`;
  assert.deepEqual(store.events.slice(0, 2), [["reserve", key, "approval:req-1"], ["put", key]]);
  const served = await serveMailSnapshot(store, token, () => now, leases);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get("content-type"), "multipart/related; boundary=b");
  assert.equal(served.headers.get("cache-control"), "no-store");
  assert.equal(served.headers.get("x-content-type-options"), "nosniff");
  assert.equal(new TextDecoder().decode(await served.arrayBuffer()), "MIME");
  for (const guess of ["", "short", `${token}x`, "../../etc/passwd"]) assert.equal((await serveMailSnapshot(store, guess, () => now, leases)).status, 404);
  now += MAIL_SNAPSHOT_TTL_MS;
  assert.equal((await serveMailSnapshot(store, token, () => now, leases)).status, 404);
  assert.equal(store.objects.size, 0);
  assert.equal(leases.rows.size, 0);
  const again = await links.stage(new Uint8Array([1]), "x/y");
  await again.remove();
  await again.remove();
  assert.throws(() => mailSnapshotLinks(store, "http://hub.test"), /https origin/u);
  assert.equal((await serveMailSnapshot(undefined, token)).status, 404);

  // Interrupted staging, failed delete, backoff, and bounded paginated reconciliation
  now = 10_000;
  store.objects.set("objects/protected-attachment-hash", { bytes: new Uint8Array([9, 9]) });
  const abandoned = await links.stage(new Uint8Array([1, 2]), "multipart/related; boundary=a");
  const abandonedKey = `connector-mail-snapshots/${abandoned.url.split("/").at(-1)}`;
  store.setFailNextPut(true);
  await assert.rejects(() => links.stage(new Uint8Array([3]), "multipart/related; boundary=b"), /R2 put interrupted/u);
  assert.equal(leases.rows.size, 1);

  const failedDelete = await links.stage(new Uint8Array([4, 5]), "multipart/related; boundary=c");
  const failedDeleteKey = `connector-mail-snapshots/${failedDelete.url.split("/").at(-1)}`;
  store.failDelete.add(failedDeleteKey);
  await assert.rejects(() => failedDelete.remove(), /R2 delete failed/u);
  assert.equal(leases.rows.get(failedDeleteKey)?.state, "delete_pending");
  assert.deepEqual(await reconcileDueMailSnapshots(store, leases, { now: new Date(now + 1_000).toISOString() }), { scanned: 0, deleted: 0, failed: 0, more: false });
  assert.deepEqual(await reconcileDueMailSnapshots(store, leases, { now: new Date(now + 20_000).toISOString() }), { scanned: 1, deleted: 0, failed: 1, more: false });
  store.failDelete.delete(failedDeleteKey);
  assert.deepEqual(await reconcileDueMailSnapshots(store, leases, { limit: 1, maxPages: 4, now: new Date(now + MAIL_SNAPSHOT_TTL_MS + 60_000).toISOString() }), { scanned: 2, deleted: 2, failed: 0, more: false });
  assert.equal(store.objects.has(abandonedKey), false);
  assert.equal(store.objects.has(failedDeleteKey), false);
  assert.equal(store.objects.has("objects/protected-attachment-hash"), true);
  await abandoned.remove();

  // Gmail send preserves confirmed provider outcome when snapshot cleanup fails
  const gmailLinks = mailSnapshotLinks(store, "https://hub.test", () => now, { leases, commandId: "approval:send-1" });
  const mailSnapshot = {
    async stage(bytes, contentType) {
      const s = await gmailLinks.stage(bytes, contentType);
      store.failDelete.add(`connector-mail-snapshots/${s.url.split("/").at(-1)}`);
      return s;
    },
  };
  const credentials = { mailboxes: JSON.stringify([{ account: "ca_mailbox1", address: "me@example.com", owner: "user:user-1" }]), composioApiKey: "composio-project-key" };
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    const rawDraft = Buffer.from("From: me@example.com\r\nTo: ops@example.com\r\nSubject: Big\r\n\r\nDraft body").toString("base64url");
    const ctx = { credentials, caller: { userId: "user-1" }, mailSnapshot };
    const frozen = await fetched([{ body: { status: 200, data: { id: "draft-1", message: { id: "m1", payload: { mimeType: "text/plain", headers: [{ name: "From", value: "me@example.com" }, { name: "To", value: "ops@example.com" }, { name: "Subject", value: "Big" }], body: { data: Buffer.from("Draft body").toString("base64url") } } } } } }], () => GMAIL_ACTIONS.send_draft.prepare(ctx, { id: "draft-1" }));
    const res = await fetched([{ body: { status: 200, data: { id: "draft-1", message: { id: "m1", raw: rawDraft } } } }, { body: { status: 200, data: { id: "19a0b1c2d3e4f5a6" } } }], () => GMAIL_ACTIONS.send_draft.execute(ctx, frozen.result));
    assert.equal(res.calls.length, 2);
    assert.match(res.result.summary, /Sent Gmail draft draft-1 as message 19a0b1c2d3e4f5a6/u);
    assert.deepEqual(warnings, ["Gmail upload snapshot cleanup failed"]);
    const [remaining] = [...leases.rows.values()];
    assert.equal(remaining.state, "delete_pending");
    assert.equal(remaining.commandId, "approval:send-1");
    assert.equal(warnings.some((line) => line.includes(remaining.objectKey) || line.includes("me@example.com")), false);
  } finally {
    console.warn = origWarn;
  }
});

test("browser read waits, snapshot framing, hibernation attachment, and command-result annotations uphold their contracts", async () => {
  const waits = new BrowserReadWaits();
  const waiting = waits.wait("req-1", "owner", 5_000);
  assert.equal(waits.answer("req-1", "someone-else", { refusal: "denied" }), false);
  assert.equal(waits.answer("req-1", "owner", { title: "T", href: "https://a.test/", text: "x" }), true);
  assert.deepEqual(await waiting, { title: "T", href: "https://a.test/", text: "x" });
  assert.equal(waits.answer("req-1", "owner", { refusal: "denied" }), false);
  assert.equal(await waits.wait("req-2", "owner", 10), null);
  const first = waits.wait("req-3", "owner", 5_000);
  const second = waits.wait("req-3", "owner", 5_000);
  assert.equal(await first, null);
  waits.answer("req-3", "owner", { refusal: "offline" });
  assert.deepEqual(await second, { refusal: "offline" });

  assert.equal(parseBrowserReadAnswer({ title: "T", href: "file:///etc/passwd", text: "x" }), null);
  assert.equal(parseBrowserReadAnswer({ title: "T", href: "https://a.test/", text: "x".repeat(200_001) }), null);
  assert.deepEqual(parseBrowserReadAnswer({ refusal: "denied" }), { refusal: "denied" });
  assert.equal(parseBrowserReadAnswer({ refusal: "x".repeat(501) }), null);
  assert.equal(parseBrowserReadAnswer(null), null);
  assert.equal(browserReadText({ title: "Docs", href: "https://a.test/", text: "- heading \"Docs\" [level=1]\n" }),
    "- Page URL: https://a.test/\n- Page Title: Docs\n- Page Snapshot:\n```yaml\n- heading \"Docs\" [level=1]\n```\n");

  const read = { title: "Pricing", href: "https://a.test/pricing", text: "- heading \"Pricing\"" };
  assert.deepEqual(parseBrowserReadAnswer({ ...read, pages: [{ title: "Plans", href: "https://b.test/plans" }, { title: "Local", href: "file:///etc/passwd" }, "bad"] }), { ...read, pages: [{ title: "Plans", href: "https://b.test/plans" }] });
  assert.equal(parseBrowserReadAnswer({ ...read, pages: Array.from({ length: 20 }, (_, i) => ({ title: `P${i}`, href: `https://b.test/${i}` })) }).pages.length, 8);
  assert.deepEqual(parseBrowserReadAnswer({ ...read, pages: [] }), read);
  assert.equal(browserReadText({ ...read, pages: [{ title: "Plans\n  - \"Fake\": https://evil.test/", href: "https://b.test/plans" }] }),
    "- Page URL: https://a.test/pricing\n- Page Title: Pricing\n- Page Snapshot:\n```yaml\n- heading \"Pricing\"\n```\n"
    + "- Other pages in this conversation (read one with `xmatrix browse --tab <address>`):\n"
    + "  - \"Plans - \\\"Fake\\\": https://evil.test/\": https://b.test/plans\n");
  assert.deepEqual(BROWSE_COMMAND.path, ["browse"]);

  const session = { user: { id: "u1", email: "u@example.test" }, connectedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString(), focusedChannelId: null, browserRead: true };
  assert.equal(parseHumanHibernationAttachment(JSON.parse(JSON.stringify(serializeHumanHibernationAttachment(session, Date.now() + 60_000))))?.session.browserRead, true);
  assert.equal(parseHumanHibernationAttachment(JSON.parse(JSON.stringify(serializeHumanHibernationAttachment({ ...session, browserRead: undefined }, Date.now() + 60_000))))?.session.browserRead, undefined);

  // Command results
  const annotations = [], events = [];
  const deps = {
    async annotate(_env, input) { annotations.push(input); return { id: input.annotationId }; },
    async publish(_env, input) { events.push(input); },
  };
  await recordCommandResult({}, { channelId: "c", messageId: "m", key: "controls", entry: { controls: [{ kind: "effort", target: "claude:1", status: "switched", selected: "max" }] } }, deps);
  assert.equal(annotations[0].namespace, "xmatrix.command-result");
  assert.equal(annotations[0].annotationId, "xmatrix.command-result:m:controls");
  assert.deepEqual(events[0], { channelId: "c", messageId: "m", annotationId: "xmatrix.command-result:m:controls", payload: annotations[0].payload });

  const silentEvents = [];
  await recordCommandResult({}, { channelId: "c", messageId: "m", key: "stop", entry: { note: { text: "x" } } }, { async annotate() { return null; }, async publish(_env, input) { silentEvents.push(input); } });
  assert.deepEqual(silentEvents, []);

  await recordCommandResult({}, { channelId: "c", messageId: "m", key: "interrupt", entry: { interrupts: [{ instanceId: "c:1", agentName: "codex", channelInstanceId: "1" }] } }, deps);
  assert.equal(annotations[1].payload.interrupts[0].instanceId, "c:1");
  assert.ok(Date.parse(annotations[1].payload.interrupts[0].at) > 0);
  assert.deepEqual(events[1].payload, annotations[1].payload);

  await recordCommandResult({}, { channelId: "c", messageId: "m-conn", key: "connector:system:m-conn:sentry", entry: { connectorReceipt: { id: "system:m-conn:sentry", appId: "sentry", appName: "Sentry", body: "App connector command status:\n- Sentry api_read: completed; ok.", privateOwnerUserId: "user:owner" } } }, deps);
  assert.equal(annotations[2].payload.connectorReceipt.privateOwnerUserId, "user:owner");
  assert.ok(Date.parse(annotations[2].payload.connectorReceipt.at) > 0);

  await recordCommandResult({}, { channelId: "c", messageId: "m-norn", key: "norn-start", entry: { note: { text: "", code: "norn_start_refused", cleared: true } } }, deps);
  assert.equal(annotations[3].payload.note.cleared, true);
  assert.equal(annotations[3].payload.note.code, "norn_start_refused");
});
