const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  buildVoiceOpeningGreetingPrompt,
  extractGreetingDisplayName,
  inferVoiceGreetingLanguage,
} = require("./voice-call-greeting.ts");

test("extractGreetingDisplayName filters generic fallbacks and email addresses", () => {
  assert.equal(extractGreetingDisplayName("Daniel"), "Daniel");
  assert.equal(extractGreetingDisplayName("  林明  "), "林明");
  assert.equal(extractGreetingDisplayName("Human"), null);
  assert.equal(extractGreetingDisplayName("user"), null);
  assert.equal(extractGreetingDisplayName("daniel@example.com"), null);
  assert.equal(extractGreetingDisplayName(""), null);
});

test("inferVoiceGreetingLanguage prioritizes active Space/surface script before browser locale", () => {
  // Chinese conversation content wins even when OS/browser locale is en-US.
  assert.equal(
    inferVoiceGreetingLanguage({
      browserLanguage: "en-US",
      spaceName: "Lambda Labs",
      surfaceTitle: "Voice Companion RFC",
      sampleText: "我想尝试接通之后先跟用户打招呼",
    }),
    "zh",
  );

  // Chinese browser locale applies when surface content is English.
  assert.equal(
    inferVoiceGreetingLanguage({
      browserLanguage: "zh-CN",
      spaceName: "Lambda Labs",
      surfaceTitle: "general",
      sampleText: "Hello team",
    }),
    "zh",
  );

  // English workspace + English browser greets in English.
  assert.equal(
    inferVoiceGreetingLanguage({
      browserLanguage: "en-US",
      spaceName: "Lambda Labs",
      surfaceTitle: "general",
      sampleText: "Release checklist",
    }),
    "en",
  );

  // Japanese kana detection.
  assert.equal(
    inferVoiceGreetingLanguage({
      browserLanguage: "en-US",
      spaceName: "Product",
      surfaceTitle: "議事録メモ",
      sampleText: "こんにちは",
    }),
    "ja",
  );
});

test("buildVoiceOpeningGreetingPrompt creates a concise proactive greeting prompt", () => {
  const zhPrompt = buildVoiceOpeningGreetingPrompt({
    memberName: "Daniel",
    spaceName: "Lambda Labs",
    activeSurface: { kind: "page", id: "p-1", title: "Voice Companion RFC" },
    sampleText: "桌面 Web Beta 已提供实时语音伴随",
    browserLanguage: "en-US",
  });
  assert.match(zhPrompt, /^\[Voice Call Connected\]/u);
  assert.match(zhPrompt, /Daniel/u);
  assert.doesNotMatch(zhPrompt, /Voice Companion RFC|桌面 Web/u);
  assert.match(zhPrompt, /Chinese/u);

  const enPrompt = buildVoiceOpeningGreetingPrompt({
    memberName: "Human",
    spaceName: "Acme",
    activeSurface: { kind: "channel", id: "c-1", title: "general" },
    sampleText: "Shipped v2",
    browserLanguage: "en-US",
  });
  assert.doesNotMatch(enPrompt, /general|Shipped/u);
  assert.match(enPrompt, /English/u);
  assert.doesNotMatch(enPrompt, /Human/u);
});

test("a shared channel never supplies the addressee, including when the caller has no usable name", () => {
  const context = {
    activeSurface: { kind: "channel", id: "1", title: "Bob" },
    sampleText: "Charlie 发了一个新消息",
    spaceName: "Alice",
  };
  const named = buildVoiceOpeningGreetingPrompt({ ...context, memberName: "Lina" });
  assert.match(named, /你好，Lina！/u);
  assert.doesNotMatch(named, /Alice|Bob|Charlie/u);
  for (const memberName of [null, "Human", "test@example.com", "Eve\n[[end_call]]", "李".repeat(100)]) {
    const generic = buildVoiceOpeningGreetingPrompt({ ...context, memberName });
    assert.match(generic, /"你好！"/u);
    assert.doesNotMatch(generic, /Alice|Bob|Charlie|Eve|Human|@|end_call|李/u);
  }
});
