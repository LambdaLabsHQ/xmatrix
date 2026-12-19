const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { recordLoginEmail, forgetLoginEmail, readLoginEmails } = require("./saved-login-emails.ts");

// Browser sign-in tests exercise one verified account. Check the persisted
// data across multiple users and interrupted writes at the storage boundary.
test("only the last three distinct opted-in addresses persist, with no credentials or unconfirmed users", (t) => {
  const contents = new Map();
  global.window = { localStorage: {
    getItem: key => contents.get(key) ?? null,
    setItem: (key, value) => contents.set(key, value),
    removeItem: key => contents.delete(key),
  } };
  t.after(() => { delete global.window; });

  for (const email of ["a@test.example", "b@test.example", "c@test.example", "d@test.example"]) {
    recordLoginEmail(email, email, true);
  }
  recordLoginEmail("B@test.example", " b@test.example ", false);
  recordLoginEmail("stranger@test.example", "d@test.example", true);
  assert.deepEqual([...contents.values()].map(value => JSON.parse(value)), [
    ["b@test.example", "d@test.example", "c@test.example"],
  ]);
  forgetLoginEmail("b@test.example");
  recordLoginEmail("b@test.example", "b@test.example", false);
  assert.deepEqual(readLoginEmails(), ["d@test.example", "c@test.example"]);
  forgetLoginEmail("c@test.example");
  forgetLoginEmail("d@test.example");
  assert.equal(contents.size, 0);
});

test("bad or inaccessible storage leaves manual sign-in usable", (t) => {
  global.window = { localStorage: { getItem: () => "invalid" } };
  t.after(() => { delete global.window; });
  assert.deepEqual(readLoginEmails(), []);
  Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
  assert.deepEqual(readLoginEmails(), []);
  recordLoginEmail("a@test.example", "a@test.example", true);
  assert.equal(forgetLoginEmail("a@test.example"), false);
});
