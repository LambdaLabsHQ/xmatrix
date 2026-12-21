import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { checkModuleBoundaries } from "./check-module-boundaries.mjs";

function makeTempRepo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-mod-bounds-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return dir;
}

test("checkModuleBoundaries catches forbidden cross-layer imports, src reach-ins, and new cycles", () => {
  const repo = makeTempRepo({
    "packages/core-mbt/src/a.ts": 'import { x } from "@xmatrix/protocol";\nexport const a = x;\n',
    "apps/web/src/bad.ts": 'import { Pool } from "pg";\nimport { foo } from "../../../packages/hub/src/foo.js";\nexport { Pool, foo };\n',
    "packages/hub/src/foo.ts": "export const foo = 1;\n",
    "packages/protocol/src/c1.ts": 'import { c2 } from "./c2.js";\nexport const c1 = c2;\n',
    "packages/protocol/src/c2.ts": 'import { c1 } from "./c1.js";\nexport const c2 = c1;\n',
  });
  try {
    const result = checkModuleBoundaries(repo);
    const rules = new Set(result.violations.map((v) => v.rule));
    assert.ok(rules.has("core-mbt-pure-leaf"));
    assert.ok(rules.has("web-no-server-authority"));
    assert.ok(rules.has("no-cross-package-src-reach-in"));
    assert.ok(rules.has("no-circular-in-core-and-protocol"));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("checkModuleBoundaries passes on a clean layered workspace", () => {
  const repo = makeTempRepo({
    "packages/core-mbt/src/leaf.ts": "export const leaf = 1;\n",
    "packages/protocol/src/proto.ts": 'import { leaf } from "@xmatrix/core-mbt";\nexport const p = leaf;\n',
    "packages/db/src/store.ts": 'import { p } from "@xmatrix/protocol";\nexport const s = p;\n',
    "packages/hub/src/index.ts": 'import { s } from "@xmatrix/db";\nexport const h = s;\n',
    "apps/web/src/main.ts": 'import { p } from "@xmatrix/protocol";\nexport const w = p;\n',
  });
  try {
    const result = checkModuleBoundaries(repo);
    assert.deepEqual(result.violations, []);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
