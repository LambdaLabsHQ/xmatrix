import assert from "node:assert/strict";
import { test } from "node:test";

import { channelAboutAnswer, channelAboutBehind, channelAboutInput, channelAboutRequest } from "../src/channel-about.ts";
import {
  channelAboutTriggerDelayMs,
  EDIT_DEBOUNCE_MS,
  FINAL_TURN_DEBOUNCE_MS,
  FIRST_MESSAGE_DEBOUNCE_MS,
  FIRST_MESSAGE_EDIT_DEBOUNCE_MS,
  isSubstantiveChannelEdit,
  NEW_MESSAGE_DEBOUNCE_MS,
  selectLightweightTextTaskOptions,
  shouldGenerateChannelName,
} from "../src/channel-about-policy.ts";
import { spaceLanguage } from "../src/space-language.ts";

const message = (sequence, body, extra = {}) => ({ sequence, body, sentAt: `2026-10-15T10:0${sequence % 10}:00.000Z`,
  from: { label: sequence % 2 ? "Daniel" : "claude", kind: sequence % 2 ? "user" : "agent" }, ...extra });

test("a reading carries the conversation's name, summary and newest messages, oldest first", () => {
  const reading = channelAboutInput({ name: "Login", summary: "Fixing login" }, [
    message(1, "The login test is flaky"),
    message(2, "   "),
    message(3, "I will look at it", { threadSummary: { replyCount: 2 } }),
  ]);
  assert.equal(reading.throughSequence, 3);
  assert.equal(reading.text, [
    "Name: Login",
    "Summary: Fixing login",
    "",
    "#1 Daniel (person) · 2026-10-15 10:01 UTC",
    "The login test is flaky",
    "",
    "#3 Daniel (person) · 2026-10-15 10:03 UTC · answered in its thread (2 replies)",
    "I will look at it",
    "",
  ].join("\n"));
  assert.equal(channelAboutInput({ name: "Empty" }, [message(1, "")]), null, "nothing to read starts nothing");
});

test("a long conversation is read from its newest messages, each cut to a length", () => {
  const long = Array.from({ length: 100 }, (_, index) => message(index + 1, "页".repeat(3_000)));
  const reading = channelAboutInput({ name: "Long" }, long);
  assert.equal(reading.throughSequence, 100);
  assert.ok(Buffer.byteLength(reading.text) <= 64 * 1024);
  assert.match(reading.text, /#100 /u);
  assert.doesNotMatch(reading.text, /#1 /u, "the oldest messages are the ones left out");
  assert.ok(reading.text.includes(`${"页".repeat(2_000)} …`), "a message is cut, not dropped");
});

test("the task's id names the reading it answers", () => {
  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:name:123e4567-e89b-12d3-a456-426614174000"),
    { channelId: "c-1", readRevision: 3, throughSequence: 15, named: true });
  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:r4:name-settle:123e4567-e89b-12d3-a456-426614174000"),
    { channelId: "c-1", readRevision: 3, throughSequence: 15, throughContentRevision: 4, named: true, settleName: true });
  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:r0:summary:123e4567-e89b-12d3-a456-426614174000:retry"),
    { channelId: "c-1", readRevision: 3, throughSequence: 15, throughContentRevision: 0, named: false, retried: true });
  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:name:123e4567-e89b-12d3-a456-426614174000:retry"),
    { channelId: "c-1", readRevision: 3, throughSequence: 15, named: true, retried: true });
  assert.equal(channelAboutRequest("page-summary:s:p:1:123e4567-e89b-12d3-a456-426614174000"), null);
  assert.equal(channelAboutRequest("channel-about:c-1:3:15:other:123e4567-e89b-12d3-a456-426614174000"), null);
});

test("an answer is the About in its JSON, whatever the harness wrapped it in", () => {
  assert.deepEqual(channelAboutAnswer('Here it is:\n```json\n{"summary": "  Fixing\\nlogin ", "name": "Login"}\n```', true),
    { summary: "Fixing login", name: "Login" });
  assert.deepEqual(channelAboutAnswer('{"summary": "Fixing login", "name": "Login"}', false), { summary: "Fixing login" },
    "a name nobody asked for is dropped");
  assert.equal([...channelAboutAnswer(JSON.stringify({ summary: "长".repeat(300) }), false).summary].length, 240);
  assert.equal([...channelAboutAnswer(JSON.stringify({ summary: "S", name: "名".repeat(60) }), true).name].length, 40);
  for (const text of ["Fixing login", '{"name": "Login"}', '{"summary": ""}', "[1]", '{"summary": "???? ????"}']) {
    assert.equal(channelAboutAnswer(text, true), null, text);
  }
});

test("the About's language is the Space's setting, never a guess from the conversation", () => {
  assert.equal(spaceLanguage({ locale: { defaultLocale: "zh-CN" }, preferredLanguage: "en" }), "zh",
    "the versioned setting comes first");
  assert.equal(spaceLanguage({ preferredLanguage: "zh" }), "zh");
  assert.equal(spaceLanguage({ locale: { defaultLocale: "fr" } }), "en");
  assert.equal(spaceLanguage({ name: "中文频道" }), "en");
  assert.equal(spaceLanguage(undefined), "en");
});

test("a reading drops NUL and unpaired surrogates so PostgreSQL jsonb accepts the text task", () => {
  const reading = channelAboutInput({ name: "Log\u0000", summary: "Sum\ud83d" }, [
    message(1, "output\u0000with\udc00and 🚀", { from: { label: "Bot\u0000", kind: "agent" } }),
  ]);
  assert.ok(reading);
  assert.doesNotMatch(JSON.stringify(reading.text), /\\u0000|\\u[dD][89a-fA-F][0-9a-fA-F]{2}/u);
  assert.match(reading.text, /outputwith\uFFFDand 🚀/u);
});

test("channelAboutBehind flags missing summaries, newer messages, and in-place content edits", () => {
  const source = (throughSequence, throughContentRevision) => ({
    author: { kind: "task", agentName: "codex" },
    generatedAt: "2026-10-15T10:00:00.000Z",
    throughSequence,
    ...(throughContentRevision !== undefined ? { throughContentRevision } : {}),
  });
  assert.equal(channelAboutBehind({ autoName: true }, 1), true, "channel without a summary is behind");
  assert.equal(channelAboutBehind({}, 0), false, "empty channel is not behind");
  assert.equal(channelAboutBehind({ autoName: true, summary: "Ok", summarySource: source(1, 0) }, 1, 0), false);
  assert.equal(channelAboutBehind({ autoName: true, summary: "Ok", summarySource: source(1, 0) }, 2, 0), true,
    "a new message (#2) flags About behind without waiting for #5");
  assert.equal(channelAboutBehind({ autoName: true, summary: "Ok", summarySource: source(1, 0) }, 1, 1), true,
    "in-place edit on #1 advances contentRevision and flags About behind");
  assert.equal(channelAboutBehind({ summary: "Ok", summarySource: source(2, 3) }, 2, 3), false);
  assert.equal(channelAboutBehind({ summary: "Ok", summarySource: source(2, 3) }, 2, 4), true,
    "in-place edit on #2 flags About behind even when sequence is unchanged");
});

test("channelAboutInput tags new and edited messages relative to previous summarySource", () => {
  const reading = channelAboutInput(
    { name: "Login", summary: "Only partial" },
    [
      message(1, "Full prompt after edit", { editedAt: "2026-10-15T10:05:00.000Z" }),
      message(2, "Investigating the root cause now"),
    ],
    { throughSequence: 1, generatedAt: "2026-10-15T10:02:00.000Z" },
  );
  assert.equal(reading.hasDelta, true);
  assert.match(reading.text, /#1 Daniel \(person\) · 2026-10-15 10:01 UTC \[edited\]/);
  assert.match(reading.text, /#2 claude \(Agent\) · 2026-10-15 10:02 UTC \[new\]/);
});

test("channel-about policy decouples title settling, filters trivial edits, and derives lightweight models from observed catalogs", () => {
  assert.equal(channelAboutTriggerDelayMs({ kind: "first_message" }), FIRST_MESSAGE_DEBOUNCE_MS);
  assert.equal(channelAboutTriggerDelayMs({ kind: "first_message_edit" }), FIRST_MESSAGE_EDIT_DEBOUNCE_MS);
  assert.equal(channelAboutTriggerDelayMs({ kind: "final_turn" }), FINAL_TURN_DEBOUNCE_MS);
  assert.equal(channelAboutTriggerDelayMs({ kind: "edit" }), EDIT_DEBOUNCE_MS);
  assert.equal(channelAboutTriggerDelayMs({ kind: "new_message" }), NEW_MESSAGE_DEBOUNCE_MS);

  assert.equal(isSubstantiveChannelEdit({ previousBody: "当前", nextBody: "当前 标题更新不及时", sequence: 1 }), true);
  assert.equal(isSubstantiveChannelEdit({ previousBody: "hello world", nextBody: "hello  world", sequence: 2 }), false);
  assert.equal(isSubstantiveChannelEdit({ previousBody: "hello world", nextBody: "hello world!", sequence: 2 }), false);
  assert.equal(
    isSubstantiveChannelEdit({
      previousBody: "Working on task.",
      nextBody: "Working on task. Root cause located in packages/hub/src/channel-about.ts.",
      sequence: 2,
    }),
    true,
  );

  assert.deepEqual(shouldGenerateChannelName({}, { throughSequence: 1 }), { generateName: false, settleAfterWrite: false });
  assert.deepEqual(shouldGenerateChannelName({ autoName: true }, { throughSequence: 1 }),
    { generateName: true, settleAfterWrite: false }, "#1 names without settling yet");
  assert.deepEqual(shouldGenerateChannelName({ autoName: true }, { throughSequence: 2 }),
    { generateName: true, settleAfterWrite: true }, "first exchange calibrates once and settles");
  assert.deepEqual(shouldGenerateChannelName({ autoName: true, autoNameSettled: true }, { throughSequence: 6 }),
    { generateName: false, settleAfterWrite: false }, "settled auto-name stays stable on later summaries");
  assert.deepEqual(shouldGenerateChannelName({ autoName: true, autoNameSettled: true }, { forceName: true, throughSequence: 6 }),
    { generateName: true, settleAfterWrite: true }, "manual refresh can re-name an auto-named channel");
  assert.deepEqual(shouldGenerateChannelName({}, { forceName: true, throughSequence: 6 }),
    { generateName: false, settleAfterWrite: false }, "manual refresh never overrides a human-named channel");

  // Strictly derived from observed runtime model catalogs and parameter options (never invented).
  assert.deepEqual(selectLightweightTextTaskOptions({ models: [] }), {});
  assert.deepEqual(
    selectLightweightTextTaskOptions({
      models: [],
      modelCatalog: [
        { model: "opus-4", description: "Most capable model", efforts: [{ value: "high", description: "" }], isDefault: true },
        { model: "haiku-4", description: "Fast lightweight model", efforts: [{ value: "low", description: "" }, { value: "medium", description: "" }] },
      ],
    }),
    { model: "haiku-4", effort: "low" },
  );
  // Respects registration grant/policy allowlist.
  assert.deepEqual(
    selectLightweightTextTaskOptions({
      models: ["opus-4"],
      modelCatalog: [
        { model: "opus-4", description: "Most capable model", efforts: [{ value: "low", description: "" }, { value: "high", description: "" }], isDefault: true },
        { model: "haiku-4", description: "Fast lightweight model", efforts: [{ value: "minimal", description: "" }] },
      ],
    }),
    { effort: "low" },
  );
});
