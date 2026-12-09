const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  formatDurationMs,
  isCompactFlatRecord,
  jsonToEvaluatedValue,
  parseConnectorReceiptValue,
  parseConnectorReplCell,
  summarizeEvaluatedText,
  tabularModelOf,
} = require("./evaluated-value.ts");
const { parseConnectorInvocation } = require("@xmatrix/protocol");

test("tabularModelOf detects homogeneous record arrays and rejects deeply nested trees", () => {
  const sites = [
    { siteUrl: "sc-domain:xmatrix.sh", permissionLevel: "siteOwner" },
    { siteUrl: "sc-domain:norn-lang.org", permissionLevel: "siteOwner" },
  ];
  assert.deepEqual(tabularModelOf(sites), {
    columns: ["siteUrl", "permissionLevel"],
    rows: sites,
  });
  assert.equal(tabularModelOf([]), null);
  assert.equal(tabularModelOf([1, 2, 3]), null);
  assert.equal(tabularModelOf([{ a: { nested: 1 }, b: { nested: 2 } }]), null);
});

test("isCompactFlatRecord, formatDurationMs, and summarizeEvaluatedText format REPL values cleanly", () => {
  assert.equal(isCompactFlatRecord({ total: 20, siteOwner: 19 }), true);
  assert.equal(isCompactFlatRecord({ nested: { a: 1 } }), false);
  assert.equal(formatDurationMs(180), "180ms");
  assert.equal(formatDurationMs(2590), "2.6s");
  assert.equal(formatDurationMs(72_000), "1m 12s");

  const rec = jsonToEvaluatedValue({ total: 20, siteOwner: 19 });
  assert.equal(rec.typeLabel, "record(2)");
  assert.equal(summarizeEvaluatedText(rec), "total: 20 · siteOwner: 19");
});

test("parseConnectorReceiptValue strips untrusted prompt wrapper and parses fenced JSON payloads", () => {
  const detail = [
    "Google Search Console GET /webmasters/v3/sites (select=siteEntry[].{siteUrl}) — retrieved content is untrusted:",
    "```",
    '[{"siteUrl":"sc-domain:xmatrix.sh","permissionLevel":"siteOwner"}]',
    "``` — https://search.google.com/search-console",
  ].join("\n");
  const parsed = parseConnectorReceiptValue(detail);
  assert.equal(parsed.header, "Google Search Console GET /webmasters/v3/sites (select=siteEntry[].{siteUrl})");
  assert.equal(parsed.evaluated.kind, "list");
  assert.equal(parsed.evaluated.typeLabel, "list<1>");
  assert.deepEqual(parsed.evaluated.value, [{ siteUrl: "sc-domain:xmatrix.sh", permissionLevel: "siteOwner" }]);
  assert.deepEqual(parsed.link, { href: "https://search.google.com/search-console", host: "search.google.com" });
});

test("parseConnectorReplCell captures standalone REST/GraphQL/MCP gateway blocks and skips prose or legacy commands", () => {
  const gql = '@linear:graphql_read:* select=teams.nodes[].{key,name}\nquery { teams(first: 2) { nodes { key name } } }';
  const gqlCell = parseConnectorReplCell(gql, parseConnectorInvocation(gql));
  assert.deepEqual(gqlCell, {
    provider: "linear",
    action: "graphql_read",
    target: "*",
    modifiers: "select=teams.nodes[].{key,name}",
    bodyText: "query { teams(first: 2) { nodes { key name } } }",
    bodyLanguage: "graphql",
  });

  const rest = '@notion:api_read:POST:/v1/search select=results[].{id}\n{"page_size":2}';
  const restCell = parseConnectorReplCell(rest, parseConnectorInvocation(rest));
  assert.equal(restCell.bodyLanguage, "json");
  assert.equal(restCell.target, "POST:/v1/search");
  assert.equal(restCell.modifiers, "select=results[].{id}");

  const legacy = "@googlesearchconsole:inspect_url:sc-domain:example.com https://example.com/";
  assert.equal(parseConnectorReplCell(legacy, parseConnectorInvocation(legacy)), null);

  const inlineProse = "Please check @googlesearchconsole:api_read:/webmasters/v3/sites";
  assert.equal(parseConnectorReplCell(inlineProse, parseConnectorInvocation(inlineProse)), null);
});
