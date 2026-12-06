/*
 * Mail IMAP/SMTP relay for the Hub `@mail` connector. The Hub holds mailbox
 * credentials and posts one short-lived action at a time; this service never
 * stores passwords or message bodies. Deployed like deploy/bing-relay.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { pathToFileURL } from "node:url";

const BEARER = /^Bearer [\x21-\x7e]{1,4096}$/u;
const EMAIL = /^[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]{1,189}$/u;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/iu;
const FOLDER = /^[^\x00-\x1f]{1,200}$/u;
const MAX_BODY_BYTES = 256 * 1024;
const MAX_TEXT = 100_000;
const SEARCH_LIMIT = 10;
const TIMEOUT_MS = 20_000;
const ACTIONS = new Set(["list_folders", "status", "search", "get", "send"]);

const sha256 = (value) => createHash("sha256").update(value).digest();
const refuse = (status, message) => Response.json({ ok: false, error: message }, { status });

/** True when an IPv4/IPv6 literal must not be dialed (SSRF fence). */
export function isBlockedIp(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || a >= 224;
  }
  if (isIP(address) === 6) {
    const lower = address.toLowerCase();
    return lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")
      || lower === "::" || lower.startsWith("::ffff:127.") || lower.startsWith("::ffff:10.")
      || lower.startsWith("::ffff:192.168.") || /^::ffff:172\.(1[6-9]|2\d|3[0-1])\./u.test(lower);
  }
  return true;
}

export async function assertPublicHost(hostname, resolve = lookup) {
  if (!HOST.test(hostname) || isIP(hostname)) throw new Error("mailbox host must be a public DNS name");
  let records;
  try {
    records = await resolve(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("mailbox host could not be resolved");
  }
  if (!records.length || records.some((row) => isBlockedIp(row.address))) {
    throw new Error("mailbox host resolves to a blocked address");
  }
}

function readMailbox(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  const imapHost = typeof raw.imapHost === "string" ? raw.imapHost.trim().toLowerCase() : "";
  const smtpHost = typeof raw.smtpHost === "string" && raw.smtpHost.trim()
    ? raw.smtpHost.trim().toLowerCase()
    : imapHost.replace(/^imap\./u, "smtp.");
  const smtpPort = raw.smtpPort === undefined || raw.smtpPort === null || raw.smtpPort === ""
    ? 465
    : Number(raw.smtpPort);
  if (!EMAIL.test(email) || password.length < 1 || password.length > 256 || !HOST.test(imapHost)
      || !HOST.test(smtpHost) || ![465, 587].includes(smtpPort)) {
    return undefined;
  }
  return { email, password, imapHost, smtpHost, smtpPort };
}

async function withImap(mailbox, transport, run) {
  await assertPublicHost(mailbox.imapHost, transport.resolve);
  const client = await transport.openImap({
    host: mailbox.imapHost,
    port: 993,
    secure: true,
    auth: { user: mailbox.email, pass: mailbox.password },
    clientInfo: { name: "xMatrix-Mail", version: "1" },
  });
  try {
    return await run(client);
  } finally {
    try { await client.logout(); } catch { /* closed */ }
  }
}

async function runAction(action, body, transport) {
  const mailbox = readMailbox(body.mailbox);
  if (!mailbox) throw Object.assign(new Error("mailbox needs email, password and imapHost"), { status: 400 });
  if (action === "list_folders") {
    return withImap(mailbox, transport, async (client) => {
      const folders = await client.list();
      return { folders: folders.map((folder) => folder.path).filter((path) => typeof path === "string").slice(0, 100) };
    });
  }
  if (action === "status") {
    const folder = typeof body.folder === "string" && FOLDER.test(body.folder) ? body.folder : "INBOX";
    return withImap(mailbox, transport, async (client) => {
      const status = await client.status(folder, { messages: true, unseen: true, uidNext: true });
      return { folder, messages: status.messages ?? 0, unseen: status.unseen ?? 0, uidNext: status.uidNext ?? 0 };
    });
  }
  if (action === "search") {
    const folder = typeof body.folder === "string" && FOLDER.test(body.folder) ? body.folder : "INBOX";
    const query = typeof body.query === "string" ? body.query.trim().slice(0, 500) : "";
    return withImap(mailbox, transport, async (client) => {
      await client.mailboxOpen(folder);
      const uids = await client.search(query ? { all: true, body: query } : { all: true }, { uid: true });
      const newest = (Array.isArray(uids) ? uids : []).slice(-SEARCH_LIMIT).reverse();
      const messages = [];
      for (const uid of newest) {
        const downloaded = await client.fetchOne(String(uid), { uid: true, envelope: true, source: false }, { uid: true });
        const envelope = downloaded?.envelope ?? {};
        messages.push({
          uid: Number(uid),
          subject: String(envelope.subject ?? "").slice(0, 300),
          from: String(envelope.from?.[0]?.address ?? "").slice(0, 254),
          date: envelope.date ? new Date(envelope.date).toISOString() : "",
        });
      }
      return { folder, messages };
    });
  }
  if (action === "get") {
    const folder = typeof body.folder === "string" && FOLDER.test(body.folder) ? body.folder : "INBOX";
    const uid = Number(body.uid);
    if (!Number.isInteger(uid) || uid < 1) throw Object.assign(new Error("name a positive IMAP uid"), { status: 400 });
    return withImap(mailbox, transport, async (client) => {
      await client.mailboxOpen(folder);
      const downloaded = await client.fetchOne(String(uid), { uid: true, envelope: true, source: true }, { uid: true });
      if (!downloaded) throw Object.assign(new Error("message not found"), { status: 404 });
      const parsed = await transport.parseMail(downloaded.source);
      const text = String(parsed.text || parsed.html || "").slice(0, MAX_TEXT);
      return {
        uid,
        folder,
        subject: String(parsed.subject ?? downloaded.envelope?.subject ?? "").slice(0, 300),
        from: String(parsed.from?.text ?? downloaded.envelope?.from?.[0]?.address ?? "").slice(0, 400),
        to: String(parsed.to?.text ?? "").slice(0, 400),
        date: parsed.date ? new Date(parsed.date).toISOString() : "",
        messageId: String(parsed.messageId ?? "").slice(0, 300),
        text,
      };
    });
  }
  if (action === "send") {
    const to = typeof body.to === "string" ? body.to.trim() : "";
    const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 250) : "";
    const text = typeof body.text === "string" ? body.text.slice(0, MAX_TEXT) : "";
    if (!EMAIL.test(to) || !subject) throw Object.assign(new Error("send needs to and subject"), { status: 400 });
    await assertPublicHost(mailbox.smtpHost, transport.resolve);
    const info = await transport.sendMail({
      host: mailbox.smtpHost,
      port: mailbox.smtpPort,
      secure: mailbox.smtpPort === 465,
      auth: { user: mailbox.email, pass: mailbox.password },
      from: mailbox.email,
      to,
      subject,
      text,
      ...(typeof body.inReplyTo === "string" ? { inReplyTo: body.inReplyTo.slice(0, 300) } : {}),
      ...(typeof body.references === "string" ? { references: body.references.slice(0, 1000) } : {}),
    });
    return { messageId: String(info.messageId ?? "").slice(0, 300), accepted: true };
  }
  throw Object.assign(new Error("unknown action"), { status: 404 });
}

async function defaultTransport() {
  const [{ ImapFlow }, { simpleParser }, nodemailer] = await Promise.all([
    import("imapflow"),
    import("mailparser"),
    import("nodemailer"),
  ]);
  return {
    resolve: lookup,
    openImap: async (options) => {
      const client = new ImapFlow({ ...options, logger: false });
      await client.connect();
      return client;
    },
    parseMail: (source) => simpleParser(source),
    sendMail: async ({ host, port, secure, auth, ...message }) => {
      const transporter = nodemailer.createTransport({ host, port, secure, auth, connectionTimeout: TIMEOUT_MS });
      try {
        return await transporter.sendMail(message);
      } finally {
        transporter.close();
      }
    },
  };
}

/** Fetch handler; `transport` is replaceable in tests. */
export function mailRelay({ tokenSha256, transport }) {
  if (!/^[a-f0-9]{64}$/u.test(tokenSha256 ?? "")) throw new Error("MAIL_RELAY_TOKEN_SHA256 must be a lowercase hex SHA-256");
  const expected = Buffer.from(tokenSha256, "hex");
  return async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return new Response("ok");
    const authorization = request.headers.get("authorization") ?? "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token || !timingSafeEqual(sha256(token), expected)) return refuse(401, "unauthorized");
    const match = /^\/v1\/([a-z_]+)$/u.exec(url.pathname);
    if (request.method !== "POST" || !match || !ACTIONS.has(match[1])) return refuse(404, "unknown mail action");
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(new Uint8Array(await request.arrayBuffer())));
    } catch {
      return refuse(400, "JSON body required");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) return refuse(400, "JSON object required");
    try {
      const data = await runAction(match[1], body, transport ?? await defaultTransport());
      return Response.json({ ok: true, data });
    } catch (error) {
      const status = Number(error?.status) || 502;
      return refuse(status, String(error?.message ?? "mail action failed").slice(0, 300));
    }
  };
}

/** Serve a fetch handler over node:http, reading at most `MAX_BODY_BYTES`. */
export function serve(handler, port) {
  return createServer(async (incoming, outgoing) => {
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) { outgoing.writeHead(413).end(); incoming.destroy(); return; }
        chunks.push(chunk);
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (typeof value === "string") headers.set(name, value);
        else if (Array.isArray(value)) for (const item of value) headers.append(name, item);
      }
      const response = await handler(new Request(`http://127.0.0.1${incoming.url}`, {
        method: incoming.method,
        headers,
        body: incoming.method === "GET" || incoming.method === "HEAD" ? undefined : Buffer.concat(chunks),
      }));
      const bytes = Buffer.from(await response.arrayBuffer());
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(bytes);
    } catch {
      outgoing.writeHead(500).end();
    }
  }).listen(port);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const tokenSha256 = process.env.MAIL_RELAY_TOKEN_SHA256 ?? "";
  const port = Number(process.env.PORT ?? 8080);
  serve(mailRelay({ tokenSha256 }), port);
  console.log(`mail-relay listening on ${port}`);
}
