const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const { currentPageDocumentQuery, pageReferenceSummaryQueryKey } = require("../../lib/pages/page-document-query.ts");
const { pageApi } = require("../../lib/pages/page-client.ts");

const page = (headRevision) => ({ pageId: "p", headRevision, body: `Revision ${headRevision}` });
const current = currentPageDocumentQuery({ userId: "u" }, "s", "p", "token");
const summary = pageReferenceSummaryQueryKey("u", "s", "p");

test("a second Flow joining an older read waits for the body advertised by its summary", async (t) => {
  const client = new QueryClient();
  const original = Promise.withResolvers();
  const latest = Promise.withResolvers();
  const read = t.mock.method(pageApi, "read", () => latest.promise);
  read.mock.mockImplementationOnce(() => original.promise);
  const firstVisit = client.fetchQuery(current);
  client.setQueryData(summary, { headRevision: 2 });
  const secondVisit = client.fetchQuery(current);
  const displayed = [];
  const unsubscribe = client.getQueryCache().subscribe(({ query }) => {
    if (query.queryKey[3] === "page-document" && query.state.data) displayed.push(query.state.data.headRevision);
  });
  original.resolve({ page: page(1) });
  latest.resolve({ page: page(2) });
  const both = await Promise.all([firstVisit, secondVisit]);
  unsubscribe();
  assert.deepEqual(both, [page(2), page(2)]);
  assert.deepEqual(displayed, [2]);
  assert.equal(read.mock.callCount(), 2);
});

test("a complete push at the required revision satisfies a late read with no second request", async (t) => {
  const client = new QueryClient();
  const original = Promise.withResolvers();
  const read = t.mock.method(pageApi, "read", () => original.promise);
  const pending = client.fetchQuery(current);
  client.setQueryData(summary, { headRevision: 2 });
  client.setQueryData(current.queryKey, page(3));
  original.resolve({ page: page(1) });
  assert.deepEqual(await pending, page(3));
  assert.equal(read.mock.callCount(), 1);
});

test("an aborted stale read starts no replacement request", async (t) => {
  const client = new QueryClient();
  const controller = new AbortController();
  const read = t.mock.method(pageApi, "read", async () => ({ page: page(1) }));
  client.setQueryData(summary, { headRevision: 2 });
  const pending = current.queryFn({ client, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(read.mock.callCount(), 1);
});

test("repeated outdated replies stop after one re-read without caching an obsolete revision", async (t) => {
  const client = new QueryClient();
  const read = t.mock.method(pageApi, "read", async () => ({ page: page(1) }));
  client.setQueryData(summary, { headRevision: 2 });
  await assert.rejects(client.fetchQuery({ ...current, retry: false }), /revision is unavailable/);
  assert.equal(client.getQueryData(current.queryKey), undefined);
  assert.equal(read.mock.callCount(), 2);
});
