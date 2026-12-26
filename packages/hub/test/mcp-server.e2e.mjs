import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { json, MOCK_TOKEN, randomUUID, startMockUserHubWorker } from "./agent-launch-postgres.fixture.mjs";

const REDIRECT = "https://chat.example.test/connector/callback";
const APP = "https://xmatrix.test";

// An outside AI app finds the MCP endpoint, signs the member in through OAuth
// and reads their Space's pages with the member's own access.
test("an outside app connects over OAuth and reads the member's pages through MCP", async () => {
  const userId = `mcp-${randomUUID()}`;
  const worker = await startMockUserHubWorker({ id: userId, email: "mcp@example.com", name: "Mcp Member" });
  const db = new pg.Client({ connectionString: worker.postgresUrl });
  await db.connect();
  try {
    const auth = { Authorization: `Bearer ${MOCK_TOKEN}`, "content-type": "application/json" };
    const space = (await json(await worker.fetch("/api/spaces", { method: "POST", headers: auth,
      body: JSON.stringify({ name: `Mcp ${randomUUID()}` }) }))).space;
    const pages = `/api/spaces/${encodeURIComponent(space.id)}/pages`;
    const roadmap = (await json(await worker.fetch(pages, { method: "POST", headers: auth,
      body: JSON.stringify({ title: "Roadmap", body: "# Roadmap\n\nShip the MCP server.\n" }) }))).page;

    // Discovery: the endpoint names its authorization server, which serves its metadata at the root.
    const resource = await json(await worker.fetch("/.well-known/oauth-protected-resource/mcp"));
    assert.match(resource.resource, /\/mcp$/u);
    assert.deepEqual(resource.scopes_supported, ["xmatrix:read", "xmatrix:write"]);
    const serverResponse = await worker.fetch("/.well-known/oauth-authorization-server");
    assert.equal(serverResponse.status, 200, await serverResponse.clone().text());
    const server = await serverResponse.json();
    assert.equal(server.issuer, resource.authorization_servers[0]);
    assert.match(server.registration_endpoint, /\/api\/auth\/oauth2\/register$/u);
    const anonymous = await worker.fetch("/mcp", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) });
    assert.equal(anonymous.status, 401);
    assert.match(anonymous.headers.get("www-authenticate"), /resource_metadata=".*\/\.well-known\/oauth-protected-resource\/mcp"/u);
    const asSession = await worker.fetch("/mcp", { method: "POST", headers: auth,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) });
    assert.equal(asSession.status, 401, "an xMatrix session token is not an MCP token");

    // The member is signed in (a Better Auth session) and allows the app.
    await db.query(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at)
      VALUES ($1,'Mcp Member','mcp@example.com',true,now(),now()) ON CONFLICT (id) DO NOTHING`, [userId]);
    const session = randomBytes(24).toString("hex");
    await db.query(`INSERT INTO control.auth_sessions(id,expires_at,token,created_at,updated_at,user_id)
      VALUES ($1, now() + interval '1 day', $2, now(), now(), $3)`, [randomUUID(), session, userId]);
    const call = (path, { method = "GET", body, form, signedIn } = {}) => worker.fetch(`/api/auth${path}`, {
      method, headers: { accept: "application/json", origin: APP, ...(signedIn ? { authorization: `Bearer ${session}` } : {}),
        ...(body ? { "content-type": "application/json" } : form ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    /** An app is registered and allowed `scope`; returns an MCP caller holding its access token. */
    const connectApp = async (scope) => {
      const client = await json(await call("/oauth2/register", { method: "POST", body: {
        redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", client_name: "Chat", scope } }));
      const verifier = randomBytes(32).toString("base64url");
      const authorize = new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: REDIRECT,
        scope, code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256", resource: resource.resource });
      const consent = new URL((await json(await call(`/oauth2/authorize?${authorize}`, { signedIn: true }))).url);
      const back = new URL((await json(await call("/oauth2/consent", { method: "POST", signedIn: true,
        body: { accept: true, oauth_query: consent.search.slice(1) } }))).url);
      const tokens = await json(await call("/oauth2/token", { method: "POST", form: { grant_type: "authorization_code",
        code: back.searchParams.get("code"), code_verifier: verifier, client_id: client.client_id, redirect_uri: REDIRECT } }));
      let id = 0;
      const callMcp = async (method, params = {}, expectedStatus = 200) => {
        const response = await worker.fetch("/mcp", { method: "POST", headers: {
          authorization: `Bearer ${tokens.access_token}`, "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) });
        assert.equal(response.status, expectedStatus, await response.clone().text());
        return (await response.json()).result;
      };
      callMcp.clientId = client.client_id;
      return callMcp;
    };
    const mcp = await connectApp("xmatrix:read offline_access");
    const tool = async (name, args) => (await mcp("tools/call", { name, arguments: args })).structuredContent;
    assert.equal((await mcp("initialize", { protocolVersion: "2025-06-18" })).serverInfo.name, "xmatrix");
    const tools = (await mcp("tools/list")).tools;
    assert.deepEqual(tools.map((item) => item.name).sort(),
      ["list_channels", "list_pages", "list_spaces", "read_document", "read_page", "search_pages", "show_page"]);
    assert.ok(tools.every((item) => item.annotations.readOnlyHint === true), "reading is all a read grant offers");
    assert.ok((await tool("list_spaces", {})).spaces.some((item) => item.id === space.id));
    const listedPages = (await tool("list_pages", { spaceId: space.id })).pages;
    const listedRoadmap = listedPages.find((page) => page.pageId === roadmap.pageId);
    assert.ok(listedRoadmap);
    assert.equal(listedRoadmap.url, `${APP}/p/${roadmap.publicId}`);
    const searchHit = (await tool("search_pages", { spaceId: space.id, query: "MCP server" })).results[0];
    assert.equal(searchHit.pageId, roadmap.pageId);
    assert.equal(searchHit.url, `${APP}/p/${roadmap.publicId}`);
    const read = await tool("read_page", { spaceId: space.id, pageId: roadmap.pageId });
    assert.equal(read.body, "# Roadmap\n\nShip the MCP server.\n");
    assert.equal(read.url, `${APP}/p/${roadmap.publicId}`);
    const show = tools.find((item) => item.name === "show_page");
    const resources = (await mcp("resources/list")).resources;
    assert.ok(resources.some((item) => item.uri === show._meta.ui.resourceUri));
    const card = (await mcp("resources/read", { uri: show._meta.ui.resourceUri })).contents[0];
    assert.equal(card.mimeType, "text/html;profile=mcp-app");
    assert.equal(card._meta.ui.domain, APP, "the card has the plugin's own sandbox origin");
    assert.ok(!card.text.includes("Ship the MCP server."), "the static template has no private page data");
    assert.deepEqual(await tool("show_page", { spaceId: space.id, pageId: roadmap.pageId }), read);
    const elsewhere = await mcp("tools/call", { name: "read_page", arguments: { spaceId: `space-${randomUUID()}`, pageId: roadmap.pageId } });
    assert.equal(elsewhere.isError, true, "a Space the member is not in reads as an error the model sees");
    assert.equal((await mcp("tools/call", { name: "show_page", arguments: {
      spaceId: `space-${randomUUID()}`, pageId: roadmap.pageId } })).isError, true, "page cards use the same access check");
    const noRead = await connectApp("openid");
    assert.equal(await noRead("resources/list", {}, 403), undefined, "no MCP access without a reading grant");
    assert.equal(await noRead("resources/read", { uri: show._meta.ui.resourceUri }, 403), undefined);

    // A write grant adds the writing tools; each acts through the Hub's own routes as the member.
    const writer = await connectApp("xmatrix:read xmatrix:write");
    const write = async (name, args) => (await writer("tools/call", { name, arguments: args }));
    assert.deepEqual((await writer("tools/list")).tools.filter((item) => !item.annotations.readOnlyHint)
      .map((item) => item.name).sort(), ["append_block", "create_page", "edit_page"]);
    assert.equal((await writer("tools/list")).tools.find((item) => item.name === "append_block")
      .annotations.destructiveHint, true, "sending may trigger effects that a recall cannot undo");
    const created = (await write("create_page", { spaceId: space.id, title: "Launch notes",
      body: "# Launch notes\n\nDrafted in ChatGPT.\n", parentPageId: roadmap.pageId })).structuredContent;
    const page = await json(await worker.fetch(`${pages}/${encodeURIComponent(created.pageId)}`, { headers: auth }));
    assert.equal(page.page.parentPageId, roadmap.pageId);
    assert.equal(page.page.revisionInfo.authors[0].id, userId, "the member wrote it");
    assert.deepEqual(page.page.revisionInfo.authors[0].application, { clientId: writer.clientId, name: "Chat" });
    const edited = (await write("edit_page", { spaceId: space.id, pageId: created.pageId,
      baseRevision: created.revision, body: "# Launch notes\n\nShipped.\n" })).structuredContent;
    assert.equal(edited.revision, created.revision + 1);
    const afterEdit = await json(await worker.fetch(`${pages}/${encodeURIComponent(created.pageId)}`, { headers: auth }));
    assert.deepEqual(afterEdit.page.revisionInfo.authors[0].application, { clientId: writer.clientId, name: "Chat" },
      "the live session preserves the MCP application's attribution on an edit");
    const stale = await write("edit_page", { spaceId: space.id, pageId: created.pageId, baseRevision: created.revision,
      body: "# Launch notes\n\nSomething else entirely.\n" });
    assert.notEqual(stale.isError, true, "an overlapping edit on an old revision converges cleanly instead of refusing");
    assert.equal(stale.structuredContent.mergedConflicts, 1);
    const afterStale = await json(await worker.fetch(`${pages}/${encodeURIComponent(created.pageId)}`, { headers: auth }));
    assert.match(afterStale.page.body, /Something else entirely\./u);
    assert.doesNotMatch(afterStale.page.body, /Concurrent edit/u);
    const channel = (await json(await worker.fetch("/api/channels", { method: "POST", headers: auth,
      body: JSON.stringify({ name: `mcp-${randomUUID().slice(0, 8)}`, spaceId: space.id, mode: "open" }) }))).channel;
    const sent = (await write("send_message", { channelId: channel.id, body: "Posted from ChatGPT" })).structuredContent;
    const history = await json(await worker.fetch(`/api/channels/${encodeURIComponent(channel.id)}/history`, { headers: auth }));
    const message = history.messages.find((item) => item.messageId === sent.messageId);
    assert.equal(message.body, "Posted from ChatGPT");
    assert.equal(message.from.userId, userId, "sent as the member");
    assert.deepEqual(message.metadata.xmatrixMcpApplication, { clientId: writer.clientId, name: "Chat" });
    const spoofed = await json(await worker.fetch(`/api/channels/${encodeURIComponent(channel.id)}/messages`, {
      method: "POST", headers: auth, body: JSON.stringify({ body: "Typed in xMatrix",
        metadata: { xmatrixMcpApplication: { clientId: writer.clientId, name: "Chat" } } }) }));
    const afterSpoof = await json(await worker.fetch(`/api/channels/${encodeURIComponent(channel.id)}/history`, { headers: auth }));
    assert.equal(afterSpoof.messages.find((item) => item.messageId === spoofed.message.messageId)
      .metadata?.xmatrixMcpApplication, undefined, "public metadata cannot impersonate an MCP application's source");
    assert.equal(await mcp("tools/call", { name: "send_message", arguments: { channelId: channel.id, body: "x" } }),
      undefined, "a read grant has no writing tool to call");

    const channelId = channel.id;
    const saved = (await write("append_block", { channelId, body: "Document tail" })).structuredContent;
    assert.ok(saved.blockId && !saved.messageId);
    const last = await tool("read_document", { channelId, limit: 1 });
    assert.deepEqual(last.blocks.map(block => block.blockId), [saved.blockId]);
    assert.equal(last.blocks[0].body, "Document tail");
    assert.equal(last.messages, undefined);
    const { beforePosition, beforeBlockId } = last;
    assert.ok(beforePosition && beforeBlockId);
    const prior = await tool("read_document", { channelId, beforePosition, beforeBlockId });
    assert.deepEqual(prior.blocks.map(block => block.body), ["Posted from ChatGPT", "Typed in xMatrix"]);
    assert.equal((await mcp("tools/call", { name: "read_document", arguments: { channelId, beforePosition } })).isError, true);
    assert.equal(await mcp("tools/call", { name: "append_block", arguments: { channelId, body: "Denied" } }), undefined);
    const blockPath = `/api/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(saved.blockId)}`;
    await json(await worker.fetch(`${blockPath}/move`, { method: "POST", headers: auth,
      body: JSON.stringify({ afterMessageId: sent.messageId }) }));
    const moved = await tool("read_document", { channelId });
    assert.deepEqual(moved.blocks.map(block => block.body), ["Posted from ChatGPT", "Document tail", "Typed in xMatrix"]);
    await json(await worker.fetch(blockPath, { method: "DELETE", headers: auth }));
    const visible = await tool("read_document", { channelId });
    const legacy = await tool("read_channel", { channelId });
    assert.deepEqual(visible.blocks.map(block => block.blockId), prior.blocks.map(block => block.blockId));
    assert.deepEqual(legacy.messages.map(block => block.messageId), visible.blocks.map(block => block.blockId));

    // Registration is counted per client across the whole Hub: with the
    // apps registered above, only the rest of ten a minute still fit.
    const { rows: [{ n: registered }] } = await db.query("SELECT count(*)::int n FROM control.auth_oauth_clients");
    const statuses = [];
    for (let attempt = registered; attempt <= 10; attempt += 1) {
      statuses.push((await call("/oauth2/register", { method: "POST", body: { client_name: "Probe" } })).status);
    }
    assert.deepEqual(statuses, [...Array(10 - registered).fill(400), 429], "the eleventh registration in a minute is refused");
  } finally {
    await db.end();
    await worker.stop();
  }
});
