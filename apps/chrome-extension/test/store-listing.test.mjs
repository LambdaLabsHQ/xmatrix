import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

// Dashboard uploads are separate from package validation. Catch a stale gallery
// or an RGBA export before the publisher discovers it in the upload form.
test("the English dashboard materials fit the Chrome Web Store upload fields", () => {
  const store = new URL("../store/", import.meta.url);
  const description = readFileSync(new URL("description.txt", store), "utf8");
  assert.ok(description.trim() && description.length <= 16_000);
  const screenshots = readdirSync(store).filter((file) => /^screenshot-.*\.png$/u.test(file)).sort();
  assert.ok(screenshots.length >= 1 && screenshots.length <= 5);

  function checkImage(file, width, height) {
    const bytes = readFileSync(new URL(file, store));
    assert.equal(bytes.toString("hex", 0, 16), "89504e470d0a1a0a0000000d49484452", file);
    assert.equal(bytes.readUInt32BE(16), width, file);
    assert.equal(bytes.readUInt32BE(20), height, file);
    assert.equal(bytes[24], 8, `${file} needs 8 bits per channel`);
    assert.equal(bytes[25], 2, `${file} needs RGB without alpha`);
  }

  screenshots.forEach((file, index) => {
    assert.ok(file.startsWith(`screenshot-${index + 1}-`), `Ambiguous gallery order at ${file}`);
    checkImage(file, 1280, 800);
  });
  checkImage("promo-small-440x280.png", 440, 280);
  checkImage("promo-marquee-1400x560.png", 1400, 560);
});
