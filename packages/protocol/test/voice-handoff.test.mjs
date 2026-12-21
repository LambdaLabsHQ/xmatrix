import assert from "node:assert/strict";
import test from "node:test";
import { projectStreamingVoiceFinalBody } from "../dist/index.js";

const CALL_ID = "11111111-1111-4111-8111-111111111111";
const HANDOFF_ID = "22222222-2222-4222-8222-222222222222";

function assertEveryPrefixOnlyHidesOrShowsGoodbyePrefix(rawJson, expectedGoodbye) {
  let lastGoodbye = "";
  for (let i = 1; i <= rawJson.length; i += 1) {
    const prefix = rawJson.slice(0, i);
    const preview = projectStreamingVoiceFinalBody(prefix);
    assert.notEqual(preview.kind, "passthrough", `leaked raw JSON at prefix(${i}): ${prefix}`);
    if (preview.kind === "goodbye") {
      assert.ok(
        expectedGoodbye.startsWith(preview.text),
        `prefix(${i}) produced non-prefix goodbye ${JSON.stringify(preview.text)} vs ${JSON.stringify(expectedGoodbye)}`,
      );
      assert.ok(
        preview.text.startsWith(lastGoodbye),
        `non-monotonic goodbye at prefix(${i}): ${JSON.stringify(preview.text)} vs ${JSON.stringify(lastGoodbye)}`,
      );
      lastGoodbye = preview.text;
    } else {
      assert.equal(lastGoodbye, "", `regressed from goodbye back to suppressed at prefix(${i})`);
    }
  }
  assert.equal(lastGoodbye, expectedGoodbye);
}

test("projectStreamingVoiceFinalBody suppresses raw JSON from the first '{' across both key orders, surrogate pairs, and trailing whitespace", () => {
  const actionJson = JSON.stringify({ kind: "end_call", callId: CALL_ID, handoffId: HANDOFF_ID });
  const cases = [
    { rawGoodbye: '"好的，拜拜！"', expected: "好的，拜拜！" },
    { rawGoodbye: '"拜拜\\ud83d\\udc4b"', expected: "拜拜👋" },
    { rawGoodbye: '"拜拜👋"', expected: "拜拜👋" },
    { rawGoodbye: '"拜拜\\n"', expected: "拜拜" },
    { rawGoodbye: '"  好的\\uFF0C拜拜！  \\t\\n"', expected: "好的，拜拜！" },
  ];
  for (const { rawGoodbye, expected } of cases) {
    assertEveryPrefixOnlyHidesOrShowsGoodbyePrefix(
      `{"voiceAction":${actionJson},"goodbye":${rawGoodbye}}`,
      expected,
    );
    assertEveryPrefixOnlyHidesOrShowsGoodbyePrefix(
      `{\n  "goodbye": ${rawGoodbye},\n  "voiceAction": ${actionJson}\n}`,
      expected,
    );
  }
});

test("projectStreamingVoiceFinalBody falls back to passthrough immediately for non-voice JSON or invalid payloads", () => {
  for (const body of [
    "普通中文回复",
    '{"status":"ok"}',
    '{"voiceAction":{"kind":"other","callId":"c","handoffId":"h"},"goodbye":"bye"}',
    `{"goodbye":"bye","extra":1}`,
    `{"goodbye":"bye"}`,
    `{"voiceAction":{"kind":"end_call","callId":"${CALL_ID}","handoffId":"${HANDOFF_ID}"},"goodbye":"   "}`,
    `{"voiceAction":{"kind":"end_call","callId":"${CALL_ID}","handoffId":"${HANDOFF_ID}"},"goodbye":"拜拜\\n第二行"}`,
    `{"voiceAction":{"kind":"end_call","callId":"${CALL_ID}","handoffId":"${HANDOFF_ID}"},"goodbye":"拜拜\\ud83d"}`,
    `{"voiceAction":{"kind":"end_call","callId":"${CALL_ID}","handoffId":"${HANDOFF_ID}"},"goodbye":"@everyone"}`,
    `{"voiceAction":{"kind":"end_call","callId":"${CALL_ID}","handoffId":"${HANDOFF_ID}"},"goodbye":"bye"} trailing`,
    `{"voiceAction":{"kind":"end_call","callId":"${CALL_ID}","handoffId":"${HANDOFF_ID}"},"goodbye":"${"x".repeat(81)}"}`,
  ]) {
    assert.deepEqual(projectStreamingVoiceFinalBody(body), { kind: "passthrough" }, body);
  }
});
