import { assert, test } from "./script-test-fixture.mjs";
import { parseWranglerJsonValue } from "./wrangler-d1-readback.mjs";

const PROXY_NOTICE = "Proxy environment variables detected. We'll use your proxy for fetch requests.\n";
const isPayload = (value) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((entry) => entry && typeof entry === "object" && !Array.isArray(entry)) &&
  value.some((entry) => Array.isArray(entry.results));
const SAMPLE = JSON.stringify([
  { results: [{ name: "a" }, { name: "b" }], success: true },
]);

test("parseWranglerJsonValue skips leading notices, bracketed noise, and trailing lines", () => {
  assert.deepEqual(parseWranglerJsonValue(PROXY_NOTICE + SAMPLE, isPayload)[0].results.length, 2);

  const noisy = `Fetching [remote] {cached}\nnote {} and [1, 2] and [{"unrelated": true}]\n${SAMPLE}\ntrailing {y} [z]\n`;
  assert.deepEqual(parseWranglerJsonValue(noisy, isPayload)[0].results.map((r) => r.name), ["a", "b"]);
});

test("parseWranglerJsonValue respects escaped quotes and brackets inside strings", () => {
  const withBrackets = JSON.stringify([
    { results: [{ name: "code", note: 'a ] and a } and a \\" quote' }], success: true },
  ]);
  const parsed = parseWranglerJsonValue(PROXY_NOTICE + withBrackets, isPayload);
  assert.equal(parsed[0].results[0].name, "code");
});

test("parseWranglerJsonValue fails closed on empty output or wrong shapes", () => {
  assert.throws(() => parseWranglerJsonValue("", isPayload), /no output/);
  assert.throws(() => parseWranglerJsonValue("   \n", isPayload), /no output/);
  assert.throws(() => parseWranglerJsonValue('note {} and [1, 2] and [{"unrelated": true}]\n', isPayload), /no wrangler JSON payload/);
  assert.throws(() => parseWranglerJsonValue("Authentication error [code: 10000]\n", isPayload), /no wrangler JSON payload/);
});
