import {
  startMockUserHubWorker,
  createSpace,
  json,
  MOCK_TOKEN,
  randomUUID
} from "./agent-launch-postgres.fixture.mjs";
import assert from "node:assert/strict";
import test from "node:test";

// A published page is readable by anyone, without signing in, while every
// member may read it; publishing is an owner's or admin's act.
test("an owner publishes a page, anyone reads it, and a page that is not public is not found", async () => {
  const userId = `public-pages-${randomUUID()}`;
  const worker = await startMockUserHubWorker({ id: userId, email: "public-pages@example.com", name: "Public Pages" });
  try {
    const auth = { Authorization: `Bearer ${MOCK_TOKEN}`, "content-type": "application/json" };
    const space = await createSpace(worker, `Public ${randomUUID()}`);
    const pages = `/api/spaces/${encodeURIComponent(space.id)}/pages`;
    const create = async (title, extra = {}) => (await json(await worker.fetch(pages, { method: "POST", headers: auth,
      body: JSON.stringify({ title, body: `# ${title}\n\nWhere it stands.\n`, ...extra }) }))).page;
    const roadmap = await create("Roadmap");
    const finance = await create("Finance", { accessMode: "restricted" });
    const publicUrl = (pageId) => `/api/public/spaces/${encodeURIComponent(space.id)}/pages/${encodeURIComponent(pageId)}`;
    const publish = (pageId, published) => worker.fetch(`${pages}/${encodeURIComponent(pageId)}/publication`, {
      method: "PUT", headers: auth, body: JSON.stringify({ published }) });

    assert.equal((await worker.fetch(publicUrl(roadmap.pageId))).status, 404, "not public until published");
    const nowhere = await worker.fetch(`/api/public/spaces/${randomUUID()}/pages/${randomUUID()}`);
    assert.equal(nowhere.status, 404, "a page in no such Space is not found either");
    assert.equal((await nowhere.json()).code, "page_not_found");
    const published = await publish(roadmap.pageId, true);
    assert.equal(published.status, 200, await published.clone().text());
    assert.equal(typeof (await published.json()).page.publishedAt, "string");

    // No credentials at all.
    const anonymous = await worker.fetch(publicUrl(roadmap.pageId));
    assert.equal(anonymous.status, 200, await anonymous.clone().text());
    assert.match(anonymous.headers.get("cache-control"), /public/u);
    const body = await anonymous.json();
    assert.equal(body.page.title, "Roadmap");
    assert.equal(body.page.body, "# Roadmap\n\nWhere it stands.\n");
    assert.deepEqual(body.present, []);

    const refused = await publish(finance.pageId, true);
    assert.equal(refused.status, 409);
    assert.equal((await refused.json()).code, "page_not_publishable");

    assert.equal((await publish(roadmap.pageId, false)).status, 200);
    assert.equal((await worker.fetch(publicUrl(roadmap.pageId))).status, 404, "taken down, it is gone");
  } finally {
    await worker.stop();
  }
});

// Who reads a page is the Share panel's to show and change: an address it is shared with, and the page at its
// reader address for someone signed in.
test("an owner shares a page with an address and reads it at its reader address", async () => {
  const userId = `page-sharing-${randomUUID()}`;
  const worker = await startMockUserHubWorker({ id: userId, email: "page-sharing@example.com", name: "Page Sharing" });
  try {
    const auth = { Authorization: `Bearer ${MOCK_TOKEN}`, "content-type": "application/json" };
    const space = await createSpace(worker, `Sharing ${randomUUID()}`);
    const pages = `/api/spaces/${encodeURIComponent(space.id)}/pages`;
    const page = (await json(await worker.fetch(pages, { method: "POST", headers: auth,
      body: JSON.stringify({ title: "Acme", body: "# Acme\n\nWhere it stands.\n" }) }))).page;
    const at = (path = "") => `${pages}/${encodeURIComponent(page.pageId)}${path}`;

    const added = await worker.fetch(at("/guests"), { method: "POST", headers: auth,
      body: JSON.stringify({ emails: ["Maya@Acme.example"], origin: "https://evil.example" }) });
    assert.equal(added.status, 200, await added.clone().text());
    const sharing = (await added.json());
    assert.deepEqual(sharing.sharing.guests.map((guest) => guest.email), ["maya@acme.example"]);
    // The test Hub has no mail binding: the share stands, and the address it could not tell is named.
    assert.deepEqual([...sharing.sent, ...sharing.failed.map((item) => item.email)], ["maya@acme.example"]);

    const read = await json(await worker.fetch(at("/sharing"), { headers: auth }));
    assert.equal(read.sharing.accessMode, "open");
    assert.equal(read.sharing.published, false);
    assert.equal(read.sharing.guests[0].openedAt, null);

    const reader = await worker.fetch(at("/reader"), { headers: auth });
    assert.equal(reader.status, 200, await reader.clone().text());
    const readerBody = await reader.json();
    assert.equal(readerBody.audience, "member", "a member reads their page at its reader address");
    assert.equal(readerBody.page.title, "Acme");
    assert.equal((await worker.fetch(at("/reader"))).status, 401, "the reader address needs someone signed in");

    const removed = await worker.fetch(at(`/guests/${encodeURIComponent("maya@acme.example")}`), { method: "DELETE", headers: auth });
    assert.equal(removed.status, 200, await removed.clone().text());
    assert.deepEqual((await removed.json()).sharing.guests, []);
  } finally {
    await worker.stop();
  }
});
