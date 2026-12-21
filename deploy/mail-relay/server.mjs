/*
 * Stateless IMAP/SMTP relay for the Hub `@mail` connector. The Hub stores
 * encrypted mailbox credentials and posts one short-lived action at a time;
 * this service holds only the SHA-256 of the Hub's bearer token and never
 * persists passwords or mail content.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { pathToFileURL } from "node:url";

const EMAIL = /^[^\s@<>(),;:"\\[\]]{1,64}@[^\s@<>(),;:"\\[\]]{1,189}$/u;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/iu;
const MAX_BODY_BYTES = 256 * 1024;
const MAX_TEXT = 100_000;
const SEARCH_LIMIT = 10;
const TIMEOUT_MS = 20_000;
const ACTIONS = new Set(["list_folders", "status", "search", "get", "send"]);

function digest(value) {
  return createHash("sha256").update(value).digest();
}

function fail(status, error) {
  return Response.json({ ok: false, error }, { status });
}

function isValidFolder(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 200) return false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

const HTML_ENTITIES = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&amp;": "&",
};

const BLOCK_CLOSING_TAGS = new Set(["/p", "/div", "/li", "/tr", "/h1", "/h2", "/h3", "/h4", "/h5", "/h6"]);

function isAsciiSpace(code) {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d || code === 0x0c;
}

function findRawTagClose(lower, fromIndex, tagName) {
  const needle = `</${tagName}`;
  let search = fromIndex;
  while (search < lower.length) {
    const idx = lower.indexOf(needle, search);
    if (idx === -1) return -1;
    let cursor = idx + needle.length;
    while (cursor < lower.length && isAsciiSpace(lower.charCodeAt(cursor))) cursor += 1;
    if (cursor < lower.length && lower.charCodeAt(cursor) === 0x3e) return cursor + 1;
    search = idx + needle.length;
  }
  return -1;
}

function trimLineAsciiSpaces(line) {
  let start = 0;
  let end = line.length;
  while (start < end && (line.charCodeAt(start) === 0x20 || line.charCodeAt(start) === 0x09)) start += 1;
  while (end > start && (line.charCodeAt(end - 1) === 0x20 || line.charCodeAt(end - 1) === 0x09)) end -= 1;
  return line.slice(start, end);
}

/** Convert untrusted HTML mail content to plain text in O(n) without double-unescaping. */
export function htmlToPlainText(html) {
  const source = String(html ?? "");
  const lower = source.toLowerCase();
  const parts = [];
  let cursor = 0;
  while (cursor < source.length) {
    const open = source.indexOf("<", cursor);
    if (open === -1) {
      parts.push(source.slice(cursor));
      break;
    }
    if (open > cursor) parts.push(source.slice(cursor, open));
    const close = source.indexOf(">", open + 1);
    if (close === -1) {
      parts.push(source.slice(open));
      break;
    }
    const inner = lower.slice(open + 1, close);
    let nameEnd = 0;
    if (inner.startsWith("/")) {
      nameEnd = 1;
      while (nameEnd < inner.length && !isAsciiSpace(inner.charCodeAt(nameEnd))) nameEnd += 1;
    } else {
      while (nameEnd < inner.length && !isAsciiSpace(inner.charCodeAt(nameEnd)) && inner.charCodeAt(nameEnd) !== 0x2f) {
        nameEnd += 1;
      }
    }
    const tag = inner.slice(0, nameEnd);
    const selfClosing = inner.trimEnd().endsWith("/");
    if ((tag === "script" || tag === "style") && !selfClosing) {
      parts.push(" ");
      const afterClose = findRawTagClose(lower, close + 1, tag);
      if (afterClose === -1) break;
      cursor = afterClose;
      continue;
    }
    parts.push(tag === "br" || BLOCK_CLOSING_TAGS.has(tag) ? "\n" : " ");
    cursor = close + 1;
  }

  const decoded = parts
    .join("")
    .replace(/&(?:nbsp|lt|gt|quot|#39|apos|amp);/giu, (entity) => HTML_ENTITIES[entity.toLowerCase()] ?? entity);

  const normalizedLines = [];
  let blankRun = 0;
  for (const rawLine of decoded.split("\n")) {
    const line = trimLineAsciiSpaces(rawLine);
    if (line.length === 0) {
      blankRun += 1;
      if (blankRun <= 1) normalizedLines.push("");
    } else {
      blankRun = 0;
      normalizedLines.push(line);
    }
  }
  return normalizedLines.join("\n").trim();
}

function isBlockedIpv4Octets(a, b, c) {
  return a === 0 || a === 10 || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 0 && c === 0)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19))
    || a >= 224;
}

/** True when an IPv4/IPv6 literal must not be dialed (SSRF fence). */
export function isBlockedIp(address) {
  const family = isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return isBlockedIpv4Octets(a, b, c);
  }
  if (family === 6) {
    const lower = address.toLowerCase();
    if (lower === "::" || lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd")
        || /^fe[89ab][0-9a-f]:/u.test(lower) || lower.startsWith("ff") || lower.startsWith("64:ff9b:")) {
      return true;
    }
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.slice(7);
      if (isIP(mapped) === 4) return isBlockedIp(mapped);
      const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/u.exec(mapped);
      if (hex) {
        const hi = Number.parseInt(hex[1], 16);
        const lo = Number.parseInt(hex[2], 16);
        return isBlockedIpv4Octets((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff);
      }
      return true;
    }
    return false;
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

export function deriveSmtpHost(imapHost) {
  return imapHost.replace(/^(hw(?:hz)?)?imap([a-z0-9-]*)\./u, "$1smtp$2.");
}

function readMailbox(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  const imapHost = typeof raw.imapHost === "string" ? raw.imapHost.trim().toLowerCase() : "";
  const smtpHost = typeof raw.smtpHost === "string" && raw.smtpHost.trim()
    ? raw.smtpHost.trim().toLowerCase()
    : deriveSmtpHost(imapHost);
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

async function fetchSummaries(client, uids) {
  const byUid = new Map();
  if (typeof client.fetch === "function" && uids.length > 0) {
    for await (const item of client.fetch(uids, { uid: true, envelope: true }, { uid: true })) {
      const envelope = item?.envelope ?? {};
      const uid = Number(item?.uid);
      byUid.set(uid, {
        uid,
        subject: String(envelope.subject ?? "").slice(0, 300),
        from: String(envelope.from?.[0]?.address ?? "").slice(0, 254),
        date: envelope.date ? new Date(envelope.date).toISOString() : "",
      });
    }
    return uids.map((uid) => byUid.get(Number(uid))).filter(Boolean);
  }
  const messages = [];
  for (const uid of uids) {
    const downloaded = await client.fetchOne(String(uid), { uid: true, envelope: true, source: false }, { uid: true });
    const envelope = downloaded?.envelope ?? {};
    messages.push({
      uid: Number(uid),
      subject: String(envelope.subject ?? "").slice(0, 300),
      from: String(envelope.from?.[0]?.address ?? "").slice(0, 254),
      date: envelope.date ? new Date(envelope.date).toISOString() : "",
    });
  }
  return messages;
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
    const folder = isValidFolder(body.folder) ? body.folder : "INBOX";
    return withImap(mailbox, transport, async (client) => {
      const status = await client.status(folder, { messages: true, unseen: true, uidNext: true });
      return { folder, messages: status.messages ?? 0, unseen: status.unseen ?? 0, uidNext: status.uidNext ?? 0 };
    });
  }
  if (action === "search") {
    const folder = isValidFolder(body.folder) ? body.folder : "INBOX";
    const query = typeof body.query === "string" ? body.query.trim().slice(0, 500) : "";
    return withImap(mailbox, transport, async (client) => {
      await client.mailboxOpen(folder, { readOnly: true });
      const criteria = query ? { text: query } : { all: true };
      const uids = await client.search(criteria, { uid: true });
      const newest = (Array.isArray(uids) ? uids : []).slice(-SEARCH_LIMIT).reverse();
      const messages = await fetchSummaries(client, newest);
      return { folder, messages };
    });
  }
  if (action === "get") {
    const folder = isValidFolder(body.folder) ? body.folder : "INBOX";
    const uid = Number(body.uid);
    if (!Number.isInteger(uid) || uid < 1) throw Object.assign(new Error("name a positive IMAP uid"), { status: 400 });
    return withImap(mailbox, transport, async (client) => {
      await client.mailboxOpen(folder, { readOnly: true });
      const downloaded = await client.fetchOne(String(uid), { uid: true, envelope: true, source: true }, { uid: true });
      if (!downloaded) throw Object.assign(new Error("message not found"), { status: 404 });
      const parsed = await transport.parseMail(downloaded.source);
      const rawText = parsed.text?.trim() ? parsed.text : htmlToPlainText(parsed.html);
      const text = String(rawText ?? "").slice(0, MAX_TEXT);
      return {
        uid,
        folder,
        subject: String(parsed.subject ?? downloaded.envelope?.subject ?? "").slice(0, 300),
        from: String(parsed.from?.text ?? downloaded.envelope?.from?.[0]?.address ?? "").slice(0, 400),
        replyTo: String(parsed.replyTo?.text ?? "").slice(0, 400),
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
      const client = new ImapFlow({ ...options, logger: false, connectionTimeout: TIMEOUT_MS, greetingTimeout: TIMEOUT_MS });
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

function isAuthorized(request, expectedDigest) {
  const header = request.headers.get("authorization");
  if (!header || !header.startsWith("Bearer ")) return false;
  const candidate = header.slice("Bearer ".length);
  return candidate.length > 0 && timingSafeEqual(digest(candidate), expectedDigest);
}

/** Fetch handler; `transport` is replaceable in tests. */
export function mailRelay({ tokenSha256, transport }) {
  if (!/^[a-f0-9]{64}$/u.test(tokenSha256 ?? "")) {
    throw new Error("MAIL_RELAY_TOKEN_SHA256 must be a lowercase hex SHA-256");
  }
  const expectedDigest = Buffer.from(tokenSha256, "hex");
  return async (request) => {
    const pathname = new URL(request.url).pathname;
    if (request.method === "GET" && pathname === "/health") return new Response("ok");
    if (!isAuthorized(request, expectedDigest)) return fail(401, "unauthorized");
    const match = /^\/v1\/([a-z_]+)$/u.exec(pathname);
    if (request.method !== "POST" || !match || !ACTIONS.has(match[1])) return fail(404, "unknown mail action");
    let payload;
    try {
      payload = await request.json();
    } catch {
      return fail(400, "JSON body required");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return fail(400, "JSON object required");
    try {
      const result = await runAction(match[1], payload, transport ?? await defaultTransport());
      return Response.json({ ok: true, data: result });
    } catch (error) {
      const status = Number(error?.status) || 502;
      return fail(status, String(error?.message ?? "mail action failed").slice(0, 300));
    }
  };
}

async function readBoundedBody(stream, maxBytes) {
  const parts = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.length;
    if (total > maxBytes) return undefined;
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

function toRequestHeaders(rawHeaders) {
  const headers = new Headers();
  for (const [key, val] of Object.entries(rawHeaders)) {
    if (typeof val === "string") headers.set(key, val);
    else if (Array.isArray(val)) val.forEach((entry) => headers.append(key, entry));
  }
  return headers;
}

/** Serve a fetch handler over node:http with a bounded request body. */
export function serve(handler, port) {
  const server = createServer((req, res) => {
    void (async () => {
      try {
        const hasBody = req.method !== "GET" && req.method !== "HEAD";
        const body = hasBody ? await readBoundedBody(req, MAX_BODY_BYTES) : undefined;
        if (hasBody && body === undefined) {
          res.writeHead(413).end();
          req.destroy();
          return;
        }
        const reply = await handler(new Request(`http://127.0.0.1${req.url ?? "/"}`, {
          method: req.method,
          headers: toRequestHeaders(req.headers),
          body,
        }));
        const content = Buffer.from(await reply.arrayBuffer());
        res.writeHead(reply.status, Object.fromEntries(reply.headers));
        res.end(content);
      } catch {
        res.writeHead(500).end();
      }
    })();
  });
  return server.listen(port);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const tokenSha256 = process.env.MAIL_RELAY_TOKEN_SHA256 ?? "";
  const port = Number(process.env.PORT ?? 8080);
  serve(mailRelay({ tokenSha256 }), port);
  console.log(`mail-relay listening on ${port}`);
}
