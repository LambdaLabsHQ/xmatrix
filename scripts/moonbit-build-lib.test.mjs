import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  moonBitTypeToTs,
  normalizeGeneratedSourceMap,
  parseMbtiDeclarations,
  readOptionalUtf8,
  synthesizeRichMoonBitDts,
  writeFileAtomically,
} from "./moonbit-build-lib.mjs";

test("synthesizes strict TypeScript interfaces, enums, FixedArray, tuples, and optional fields from .mbti", () => {
  const mbti = `// Generated using \`moon info\`, DON'T EDIT IT
package "xmatrix/protocol_mbt/preview"

// Values
pub fn build_segments(String, FixedArray[PreviewItem], Int?) -> (PreviewSummary, FixedArray[PreviewItem])

// Types and methods
pub(all) struct PreviewItem {
  mark : String
  text : String
  hint : String?
}

pub(all) struct PreviewSummary {
  total : Int32
  truncated : Bool
}

pub(all) enum ParseState {
  Empty
  Line(String)
  Fence(char~ : String, len~ : Int)
}
`;
  const parsed = parseMbtiDeclarations(mbti);
  assert.equal(parsed.structs.size, 2);
  assert.equal(parsed.enums.size, 1);
  assert.equal(parsed.functions.has("build_segments"), true);
  assert.equal(
    moonBitTypeToTs("FixedArray[PreviewItem]", new Set(["PreviewItem"]), { isReturn: false }),
    "readonly PreviewItem[]",
  );

  const rawDts = [
    'import type * as MoonBit from "./moonbit.d.ts";',
    "",
    "export function buildSegments(source: MoonBit.String, items: MoonBit.FixedArray<any>, limit: any): any;",
    "",
  ].join("\n");

  const exportMappings = new Map([
    ["buildSegments", { mbtName: "build_segments", paramNames: ["source", "items", "limit"] }],
  ]);

  const rich = synthesizeRichMoonBitDts({ rawDts, mbtiText: mbti, exportMappings });
  assert.match(rich, /export interface PreviewItem \{\n  readonly mark: string;\n  readonly text: string;\n  readonly hint\?: string \| undefined;\n\}/u);
  assert.match(rich, /export type ParseState =\n  \| \/\* Empty \*\/ \{ readonly \$tag: 0 \}\n  \| \/\* Line \*\/ \{ readonly \$tag: 1; readonly _0: string \}\n  \| \/\* Fence \*\/ \{ readonly \$tag: 2; readonly _0: string; readonly _1: number \};/u);
  assert.match(
    rich,
    /export function buildSegments\(source: string, items: readonly PreviewItem\[\], limit: number \| undefined\): \{ readonly _0: PreviewSummary; readonly _1: PreviewItem\[\] \};/u,
  );
});

test("normalizes MoonBit Source Map v3 paths to relative POSIX and shifts mappings for banner lines", () => {
  const rawMap = JSON.stringify({
    version: 3,
    sources: ["/workspace/repo/packages/protocol/mbt/preview/preview.mbt"],
    sourcesContent: ["pub fn f() -> Int { 1 }\n"],
    names: [],
    mappings: "AAAA,SAASA",
  });
  const norm = JSON.parse(
    normalizeGeneratedSourceMap(rawMap, {
      buildPkgDir: "/workspace/repo/packages/protocol/mbt/preview",
      dstJsPath: path.posix.normalize("/workspace/repo/packages/protocol/src/generated/preview.js"),
      prependLineCount: 1,
    }),
  );
  assert.equal(norm.file, "preview.js");
  assert.deepEqual(norm.sources, ["../../mbt/preview/preview.mbt"]);
  assert.equal(norm.mappings, ";AAAA,SAASA");
});

test("readOptionalUtf8 and writeFileAtomically handle missing files and replace contents without leftover temps", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "moonbit-build-lib-test-"));
  try {
    const target = path.join(tmpDir, "nested", "pkg.generated.mbti");
    assert.equal(readOptionalUtf8(target), null);

    writeFileAtomically(target, "first\n");
    assert.equal(readOptionalUtf8(target), "first\n");

    writeFileAtomically(target, "second\n");
    assert.equal(readOptionalUtf8(target), "second\n");

    assert.deepEqual(fs.readdirSync(path.dirname(target)), ["pkg.generated.mbti"]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
