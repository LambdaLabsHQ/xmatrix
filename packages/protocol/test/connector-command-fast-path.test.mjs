import assert from "node:assert/strict";
import { test } from "node:test";

import { parseConnectorActionCommand, parseConnectorInvocation } from "../dist/index.js";

test("parseConnectorInvocation fast path matches full Markdown rules across edge cases", () => {
  // Fast-path plain invocations (0..3 leading spaces, multi-line SQL, no autolink/entity on line 1)
  const simple = parseConnectorInvocation("@cloudflare:query_database:acct-1/db-1 SELECT 1\nFROM t");
  assert.equal(simple?.provider, "cloudflare");
  assert.equal(simple?.action, "query_database");
  assert.deepEqual(
    parseConnectorActionCommand("cloudflare", "@cloudflare:query_database:acct-1/db-1 SELECT 1\nFROM t")?.statement,
    { target: "acct-1/db-1", text: "SELECT 1\nFROM t" },
  );

  const indented3 = parseConnectorInvocation("   @cloudflare:query_database:acct-1/db-1 SELECT 1");
  assert.equal(indented3?.provider, "cloudflare");
  assert.equal(indented3?.action, "query_database");

  // 4 leading spaces or leading tab -> indented code block -> NOT operational!
  assert.equal(parseConnectorInvocation("    @cloudflare:query_database:acct/db SELECT 1"), undefined);
  assert.equal(parseConnectorInvocation("\t@cloudflare:query_database:acct/db SELECT 1"), undefined);

  // Backslash-escaped leading @ -> NOT operational!
  assert.equal(parseConnectorInvocation("\\@cloudflare:query_database:acct/db SELECT 1"), undefined);

  // Inline code / fenced code -> NOT operational!
  assert.equal(parseConnectorInvocation("`@cloudflare:query_database:acct/db SELECT 1`"), undefined);
  assert.equal(parseConnectorInvocation("```\n@cloudflare:query_database:acct/db SELECT 1\n```"), undefined);

  // Line-1 autolink / entity triggers fall back cleanly to full micromark parser.
  const withUrl = parseConnectorInvocation("@cloudflare:query_database:acct/db https://example.com/q");
  assert.equal(withUrl?.provider, "cloudflare");
  assert.equal(withUrl?.action, "query_database");

  const withEntity = parseConnectorInvocation("@cloudflare:query_database:acct/db SELECT 'a&amp;b'");
  assert.equal(withEntity?.provider, "cloudflare");
  assert.equal(withEntity?.action, "query_database");
});
