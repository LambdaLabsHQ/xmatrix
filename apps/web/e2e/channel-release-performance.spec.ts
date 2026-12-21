import { expect, test } from "./fixtures";
import { assertSwitchVisible, deferAllChannelReads, openWithPendingMemory, SAMPLE_TAIL_LIMIT, type SwitchShape } from "./memory-switch-fixtures";
import { paintedRowMoves, paintedRowOverlaps, paintedTimelineFrames, recordPaintedTimelineFrames } from "./painted-timeline-frames";
import { E2E_DESKTOP_CONTEXT, fixtureRequestBodies, releaseFixture } from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, trace: "off", serviceWorkers: "block" });

// CI never reads a Space. The release Run selects the cohort once and feeds
// the same anonymous shapes to the reference and candidate builds.
const raw = process.env.XMATRIX_CHANNEL_SHAPES;
if (process.env.XMATRIX_CHANNEL_WEB_ROOT && !raw) throw new Error("Missing Channel release sample");
const shapes: SwitchShape[] = raw ? JSON.parse(raw) : [];
if (raw && (!Array.isArray(shapes) || !shapes.length || shapes.length > 4 || shapes.some(shape =>
  !Number.isSafeInteger(shape.count) || !Array.isArray(shape.lengths) || shape.lengths.length < 3 ||
  shape.lengths.length > Math.min(SAMPLE_TAIL_LIMIT, shape.count) || shape.lengths.some(n => !Number.isInteger(n) || n < 1 || n > 2048)
))) throw new Error("Invalid Channel release sample");

for (const [index, shape] of shapes.entries()) {
  for (const path of ["hit", "preload", "miss"] as const) {
    test(`Space sample ${index + 1} ${path}`, async ({ page }) => {
      const { id, text } = await openWithPendingMemory(page, shape, path === "miss");
      if (path === "hit") {
        await releaseFixture(page, "open-bundle-b");
        // Check the actual reported path below, even when warmup ran late.
        await page.waitForTimeout(600);
      }
      // The default Space stubs return empty links/edits at this same revision.
      // Only the bundle has the authoritative Memory for this synthetic target.
      await deferAllChannelReads(page, id, { allowOpen: true });
      const row = `[data-channel-row-id="${id}"]`;
      const box = await page.locator(row).boundingBox();
      if (!box) throw new Error("Missing sidebar target");
      await recordPaintedTimelineFrames(page, row + ".app-channel-row-active");
      await page.evaluate(() => window.addEventListener("pointerdown", () => {
        performance.mark("sample-press");
      }, { once: true, capture: true }));
      if (path === "preload") await releaseFixture(page, "open-bundle-b", "pointerup");
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { delay: path === "preload" ? 50 : 0 });
      await assertSwitchVisible(page, id, text);
      await expect.poll(() => fixtureRequestBodies(page, "sample-timing")).toHaveLength(1);

      const press = await page.evaluate(() => performance.getEntriesByName("sample-press").at(-1)!.startTime);
      const frames = await paintedTimelineFrames(page);
      const reports = await fixtureRequestBodies(page, "sample-timing");
      expect(reports).toHaveLength(1);
      const [report] = reports;
      const first = frames.find(frame =>
        frame.at >= press && frame.open && frame.tops[`message:${id}-m2`] !== undefined);
      if (!first) throw new Error("No painted frame with the selected message");
      // On a hit we already have the layout dependencies. Starting the
      // check at the first row would discard a blank active frame.
      if (path === "hit") expect(frames.find(frame => frame.at >= press && frame.open)).toBe(first);
      const shown = frames.slice(frames.indexOf(first));
      const moves = paintedRowMoves(shown);
      const overlaps = paintedRowOverlaps(shown);
      const requests = (await fixtureRequestBodies(page, "open-bundle-b")).filter(body => body.channelId === id);
      const deltas = (await fixtureRequestBodies(page, "open-delta")).length;
      const older = (await fixtureRequestBodies(page, "open-older")).length;
      const reads = requests.length;
      const ms = Math.round(first.at - press);
      console.log("[channel-release]", JSON.stringify({ sample: index + 1, path, cache: report!.cache, ms, reads, deltas, older, moves: moves.length, overlaps: overlaps.length }));
      expect(reads).toBe(1);
      expect(report!.cache).toBe(path);
      expect(moves).toEqual([]);
      expect(overlaps).toEqual([]);
      expect(shown.every(frame => frame.open && frame.tops[`message:${id}-m2`] !== undefined)).toBe(true);
      const delay = path === "miss" ? 500 : path === "preload" ? 50 : 0;
      if (path === "miss") expect(ms).toBeGreaterThanOrEqual(delay);
      // Same 250 ms synthetic ceiling as the release gate, independent of
      // the 50 ms end-to-end production objective (reported without deduction).
      expect(ms).toBeLessThan(delay + 250);
    });
  }
}
