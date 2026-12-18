const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const sourcePath = path.join(__dirname, "cli-session.ts");

test("the session layout lives in the CLI, not in the App", () => {
  const source = fs.readFileSync(sourcePath, "utf8");
  for (const rule of ["production.json", "custom-", "profiles.json", "legacy-root", "sessions", "sha256", "session.json"]) {
    assert.ok(!source.includes(rule), `cli-session.ts must not know about ${rule}`);
  }
});
