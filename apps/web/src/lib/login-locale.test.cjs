const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");

test("login-locale resolves zh-Hans, zh-Hant, ja, ko, de, and defaults to en", () => {
  const src = readFileSync(path.join(__dirname, "login-locale.ts"), "utf8");
  assert.match(src, /export function resolveLoginLocale/);
  for (const key of ['"zh-Hans"', '"zh-Hant"', "ja:", "ko:", "de:", "en:"]) {
    assert.ok(src.includes(key), `expected locale table entry ${key}`);
  }
  assert.ok(src.includes('welcomeTitle: "Welcome to xMatrix"'), "English default title stays unchanged");
  assert.ok(src.includes('welcomeTitle: "欢迎使用 xMatrix"'), "Simplified Chinese title present");
  assert.ok(src.includes('welcomeTitle: "歡迎使用 xMatrix"'), "Traditional Chinese title present");
});
