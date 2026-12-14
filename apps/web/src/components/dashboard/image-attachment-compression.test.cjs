const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { fitImageDimensions, nextImageCompressionDimensions } = require("./image-attachment-compression.ts");

test("image compression dimensions preserve aspect ratio at the upload render ceiling", () => {
  assert.deepEqual(fitImageDimensions({ width: 4000, height: 3000 }, 1600), {
    width: 1600,
    height: 1200,
  });
  assert.deepEqual(fitImageDimensions({ width: 900, height: 1200 }, 1600), {
    width: 900,
    height: 1200,
  });
});

test("oversized JPEG results rescale directly toward the upload target", () => {
  const next = nextImageCompressionDimensions({
    dimensions: { width: 1600, height: 1200 },
    encodedBytes: 2_000_000,
    targetBytes: 1_000_000,
  });
  assert.ok(next.width <= 1_087, "the next encode should skip the old small fixed reduction");
  assert.ok(next.height <= 816, "the next encode should preserve aspect ratio");
  assert.deepEqual(
    nextImageCompressionDimensions({
      dimensions: { width: 1600, height: 1200 },
      encodedBytes: 900_000,
      targetBytes: 1_000_000,
    }),
    { width: 1600, height: 1200 },
  );
});
