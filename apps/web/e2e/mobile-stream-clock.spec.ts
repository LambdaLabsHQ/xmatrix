import { build } from "esbuild";
import { expect, test } from "./fixtures";

test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148" });

test("a continuous stream progresses at 10 Hz and suspends without losing text", async ({ page }) => {
  // Mount the real hook in a browser so React runs effect cleanup on every
  // retarget. A timer-only test misses starvation when packets arrive at 50 Hz.
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { createElement } from "react";
        import { createRoot } from "react-dom/client";
        import { flushSync } from "react-dom";
        import { useSmoothStreamState } from "./src/components/dashboard/smooth-stream-text";
        const root = createRoot(document.body.appendChild(document.createElement("div")));
        function Reply({ body }) { return useSmoothStreamState(body).text; }
        window.appendBurst = length => flushSync(() => root.render(createElement(Reply, { body: "x".repeat(length) })));
      `,
    },
    bundle: true, write: false, tsconfig: "tsconfig.json",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:00:02Z"));
  await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
  const length = () => page.evaluate(() => document.body.innerText.length);
  const seen = new Set<number>();
  for (let n = 1; n <= 1_001; n += 20) {
    await page.evaluate(size => (window as Window & { appendBurst?: (size: number) => void }).appendBurst!(size), n);
    await page.clock.runFor(20);
    seen.add(await length());
  }
  expect(seen.size).toBe(11); // The initial text, then ten steps.
  const beforeSleep = await length();
  expect(beforeSleep).toBeLessThan(1_001);
  await page.evaluate(() => window.dispatchEvent(new Event("xmatrix:native-suspend")));
  await page.clock.runFor(60_000);
  expect(await length()).toBe(beforeSleep);
  await page.evaluate(() => window.dispatchEvent(new Event("xmatrix:native-resume")));
  await page.clock.runFor(3_000);
  expect(await length()).toBe(1_001);
});
