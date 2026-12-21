const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { askMessage, safeExtensionAppTabPath, safeExternalWebHref } = require("./ask-message.ts");

const passage = { text: "Postgres keeps one backend process per connection", label: "Pool notes", href: "https://a.test/pool" };

// The box on a page holds only the question (Daniel 2026-11-23): the message still opens with the passage.
test("the question goes out under the quoted passage", () => {
  const { body } = askMessage(passage, "is this right?");
  assert.equal(body, "> Postgres keeps one backend process per connection\n\n— [Pool notes](https://a.test/pool)\n\nis this right?");
});

test("explicit @ mentions and machine: conditions stay canonical body text after the quote", () => {
  const { body } = askMessage(passage, "is this right? @claude machine:MacBook please check");
  assert.equal(
    body,
    "> Postgres keeps one backend process per connection\n\n— [Pool notes](https://a.test/pool)\n\nis this right? @claude machine:MacBook please check",
  );
});

test("safeExtensionAppTabPath only allows normalized same-origin app paths", () => {
  const base = new URL("https://xmatrix.page");
  assert.equal(
    safeExtensionAppTabPath("https://xmatrix.page/app/sp-1/channels/ch-2?tab=1#msg", base),
    "/app/sp-1/channels/ch-2?tab=1#msg",
  );
  assert.equal(safeExtensionAppTabPath("https://evil.example/app/sp-1", base), null);
  assert.equal(safeExtensionAppTabPath("https://xmatrix.page.evil.example/app", base), null);
  assert.equal(safeExtensionAppTabPath("https://xmatrix.page//evil.example/app", base), null);
  assert.equal(safeExtensionAppTabPath("https://xmatrix.page/\\evil.example/app", base), null);
  assert.equal(safeExtensionAppTabPath("javascript:alert(1)", base), null);
  assert.equal(safeExtensionAppTabPath("data:text/html,<script>alert(1)</script>", base), null);
  assert.equal(safeExtensionAppTabPath("chrome://settings", base), null);
  assert.equal(safeExtensionAppTabPath("//evil.example/app", base), null);
});

test("safeExternalWebHref only allows http and https URLs", () => {
  assert.equal(safeExternalWebHref("https://example.com/article?a=1#h"), "https://example.com/article?a=1#h");
  assert.equal(safeExternalWebHref("http://localhost:3000/page"), "http://localhost:3000/page");
  assert.equal(safeExternalWebHref("javascript:alert(1)"), null);
  assert.equal(safeExternalWebHref("chrome://extensions"), null);
  assert.equal(safeExternalWebHref("file:///etc/passwd"), null);
  assert.equal(safeExternalWebHref("/relative/path"), null);
});
