import assert from "node:assert/strict";
import { test } from "node:test";

import { containsRawSayMarker } from "../src/raw-say-marker.ts";

test("detects unescaped raw say, doc, and status blocks leaked into a message body", () => {
  assert.equal(containsRawSayMarker("⟦say⟧hello⟦/say⟧"), true);
  assert.equal(containsRawSayMarker("⟦say reply:m-1 final⟧done⟦/say⟧"), true);
  assert.equal(containsRawSayMarker("prefix\n⟦say launch⟧@codex hi\nline 2⟦/say⟧"), true);
  assert.equal(containsRawSayMarker("⟦doc edit:#1 final⟧updated⟦/doc⟧"), true);
  assert.equal(containsRawSayMarker("⟦doc agent stop:@claude:1⟧⟦/doc⟧"), true);
  assert.equal(containsRawSayMarker("⟦status⟧running tests⟦/status⟧"), true);
});

test("allows discussing say, doc, and status markers inside inline code or fenced code blocks", () => {
  assert.equal(containsRawSayMarker("Write `⟦say⟧ hello ⟦/say⟧` in your output."), false);
  assert.equal(containsRawSayMarker("Use `⟦doc edit:#1⟧ ok ⟦/doc⟧` and `⟦status⟧working⟦/status⟧`."), false);
  assert.equal(containsRawSayMarker("Use ``⟦say reply:m-1⟧ ok ⟦/say⟧`` to reply."), false);
  assert.equal(containsRawSayMarker("Example:\n```text\n⟦say final⟧done⟦/say⟧\n⟦doc append⟧hi⟦/doc⟧\n```\nAll set."), false);
  assert.equal(containsRawSayMarker("~~~md\n⟦say⟧hi⟦/say⟧\n⟦status⟧wait⟦/status⟧\n~~~"), false);
  assert.equal(containsRawSayMarker("Plain message with no markers."), false);
});
