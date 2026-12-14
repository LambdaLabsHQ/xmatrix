const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { askMessage } = require("./ask-message.ts");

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
