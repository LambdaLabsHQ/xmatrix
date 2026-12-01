import assert from "node:assert/strict";
import { test } from "node:test";

import { containsRawSayMarker } from "../src/raw-say-marker.ts";

test("detects unescaped raw say blocks leaked into a message body", () => {
  assert.equal(containsRawSayMarker("⟦say⟧hello⟦/say⟧"), true);
  assert.equal(containsRawSayMarker("⟦say reply:m-1 final⟧done⟦/say⟧"), true);
  assert.equal(containsRawSayMarker("prefix\n⟦say launch⟧@codex hi\nline 2⟦/say⟧"), true);
});

test("allows discussing say markers inside inline code or fenced code blocks", () => {
  assert.equal(containsRawSayMarker("Write `⟦say⟧ hello ⟦/say⟧` in your output."), false);
  assert.equal(containsRawSayMarker("Use ``⟦say reply:m-1⟧ ok ⟦/say⟧`` to reply."), false);
  assert.equal(containsRawSayMarker("Example:\n```text\n⟦say final⟧done⟦/say⟧\n```\nAll set."), false);
  assert.equal(containsRawSayMarker("~~~md\n⟦say⟧hi⟦/say⟧\n~~~"), false);
  assert.equal(containsRawSayMarker("Plain message with no markers."), false);
});
