import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  collectMoonBitShareReport,
  formatMoonBitShareMarkdown,
  isExcludedFromShareCount,
  isTestSourcePath,
} from "./moonbit-share.mjs";

test("moonbit-share classifies prod, test, and generated/excluded files accurately", () => {
  assert.equal(isExcludedFromShareCount("packages/protocol/src/generated/foo.js"), true);
  assert.equal(isExcludedFromShareCount("packages/hub/src/vendor/norn/index.ts"), true);
  assert.equal(isExcludedFromShareCount("packages/protocol/src/types.d.ts"), true);
  assert.equal(isExcludedFromShareCount("packages/protocol/src/pages.ts"), false);

  assert.equal(isTestSourcePath("packages/protocol/test/pages.test.mjs"), true);
  assert.equal(isTestSourcePath("packages/protocol/mbt/pages/pages_test.mbt"), true);
  assert.equal(isTestSourcePath("packages/protocol/mbt/pages/pages.mbt"), false);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mbt-share-test-"));
  try {
    const write = (rel, lines) => {
      const abs = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, `${Array.from({ length: lines }, (_, i) => `line ${i}`).join("\n")}\n`);
    };
    write("packages/protocol/src/shell.ts", 30);
    write("packages/protocol/src/generated/proto.js", 500);
    write("packages/protocol/mbt/proto.mbt", 70);
    write("packages/protocol/mbt/proto_test.mbt", 20);
    write("packages/protocol/test/proto.test.mjs", 10);

    const report = collectMoonBitShareReport(tmp, {
      targetPct: 70,
      trackedFiles: [
        "packages/protocol/src/shell.ts",
        "packages/protocol/src/generated/proto.js",
        "packages/protocol/mbt/proto.mbt",
        "packages/protocol/mbt/proto_test.mbt",
        "packages/protocol/test/proto.test.mjs",
      ],
    });
    assert.equal(report.totals.mbtProdLines, 70);
    assert.equal(report.totals.tsJsProdLines, 30);
    assert.equal(report.totals.prodSharePct, 70);
    assert.equal(report.totals.meetsProdTarget, true);
    assert.equal(report.totals.mbtTestLines, 20);
    assert.equal(report.totals.tsJsTestLines, 10);
    assert.match(formatMoonBitShareMarkdown(report), /70\.00%/u);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
