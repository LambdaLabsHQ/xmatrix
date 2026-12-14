import { setTimeout as delay } from "node:timers/promises";
import { expect, test } from "./fixtures";
import { E2E_DESKTOP_CONTEXT, conversationOpened, openChannelDetails } from "./workspace-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { rendererBudget } from "./renderer-budget";
import { routeNativeHumanSocket } from "./native-human-socket-fixture";

test.use({ ...E2E_DESKTOP_CONTEXT, viewport: { height: 900, width: 1440 }, trace: "off", humanSocketWorker: true });

/** The loaded-work budget cannot detect clocks waking an otherwise idle
 * renderer: their iterations can coincide with work already in progress.
 * Keep normal motion and bound style updates in its own quiet window. Hint
 * transitions still begin and end; compositor decorations must not add
 * repeated style sampling at their iteration boundaries. */
test("working decorations keep an idle renderer below ten percent without repeated style updates", async ({ page }) => {
  const space = workingAgentsSpace(1009, "k", { focusedInstances: 10, intent: "Review channels and message performance" });
  await openWorkingAgentsSpace(page, space, channelHistory(40, "k-message", row => `Row ${row}: **status**`), "Row 40:",
    { routeSocket: routeNativeHumanSocket });
  await conversationOpened(page);
  const details = await openChannelDetails(page);
  await expect(details.locator("[data-rail-agent]")).toHaveCount(10);
  await page.waitForLoadState("networkidle");
  await delay(2000);
  // The quiet budget is meaningful only with live, pulsing carets. Verify
  // the visible cadence independently of the number of breaths per iteration.
  const cadence = await page.evaluate(() => {
    const active = document.getAnimations().find(animation =>
      animation instanceof CSSAnimation && animation.animationName === "app-caret-breathe" && animation.playState === "running");
    const effect = active?.effect;
    if (!(effect instanceof KeyframeEffect)) return [];
    const duration = Number(effect.getTiming().duration);
    return effect.getKeyframes().slice(0, 3).map(frame => [frame.computedOffset * duration, Number(frame.opacity)]);
  });
  expect(cadence).toEqual([[0, 1], [525, 0.28], [1050, 1]]);
  const budget = await rendererBudget(page);
  await delay(10000);
  const measured = await budget.total();
  console.log(`[idle-decoration] ${JSON.stringify(measured)}`);
  expect(measured.busy).toBeLessThan(0.1);
  expect(measured.styleUpdates).toBeLessThanOrEqual(45);
});
