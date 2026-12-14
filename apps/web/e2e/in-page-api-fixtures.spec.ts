import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestRecords, installApiFixtures } from "./in-page-api-fixtures";

test("request history persists across reloads without rewriting the whole log per request", async ({ page }) => {
  await installApiFixtures(page);
  await fixtureJson(page, "probe", "**/fixture-log-probe", {});
  await page.goto("/robots.txt");
  const largestWrite = await page.evaluate(async () => {
    const original = Storage.prototype.setItem;
    let largest = 0;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("xmatrix-e2e-api-log")) largest = Math.max(largest, JSON.parse(value).length);
      original.call(this, key, value);
    };
    try {
      for (let n = 0; n < 95; n++) {
        await fetch("/fixture-log-probe", { method: "POST", body: String(n) });
      }
    } finally {
      Storage.prototype.setItem = original;
    }
    return largest;
  });
  await page.reload();
  await page.evaluate(() => {
    const upload = new XMLHttpRequest();
    upload.open("PUT", "/fixture-log-probe");
    upload.send("95");
  });
  await page.reload();
  const records = await fixtureRequestRecords(page, "probe");
  expect(records.map(record => record.body)).toEqual(Array.from({ length: 96 }, (_, n) => String(n)));
  expect(records.at(-1)?.method).toBe("PUT");
  expect(largestWrite).toBeGreaterThan(0);
  expect(largestWrite).toBeLessThanOrEqual(32);
});
