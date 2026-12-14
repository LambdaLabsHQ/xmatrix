import fs from "node:fs";

import {
  test as base,
  expect,
  chromium,
  type Browser,
  type Page,
} from "@playwright/test";

import { dumpComputedStyles } from "./computed-style-dump";
import {
  sharedBrowserEnabled,
  sharedBrowserWsPath,
} from "./shared-browser-paths";

export { expect };
export type { Browser, Page };

type BrowserCapabilities = { humanSocketWorker: boolean };

type WorkerFixtures = {
  /**
   * Worker-scoped Browser handle. Either a private Chromium (default) or a
   * connection into the opt-in shared BrowserServer.
   */
  browser: Browser;
};

/**
 * Bounded parallelism with an explicit browser failure domain:
 * - Default: each worker owns one Chromium, limiting a crash or disconnect to
 *   that worker while tests still receive fresh isolated BrowserContexts.
 * - Set PLAYWRIGHT_SHARED_BROWSER=1 to connect every worker to one BrowserServer
 *   for controlled low-process measurements.
 */
export const test = base.extend<BrowserCapabilities, WorkerFixtures>({
  humanSocketWorker: [false, { option: true }],
  page: async ({ page, humanSocketWorker }, providePage, testInfo) => {
    // Playwright's WebSocket routes instrument window, not Dedicated Workers.
    // Mock socket owners exercise the real unsupported-Worker fallback; native
    // TCP owners explicitly enable and witness the production Worker path.
    if (!humanSocketWorker) await page.addInitScript(() => {
      Object.defineProperty(window, "Worker", { configurable: true, value: undefined });
    });
    // A query that resolves to undefined means a fixture answered an endpoint
    // with the wrong shape; the real Hub never does. Fail here rather than
    // leave it to the Next dev overlay.
    const undefinedQueries: string[] = [];
    const swErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      if (/Query data cannot be undefined|query resolved to undefined/u.test(text)) {
        undefinedQueries.push(text);
      }
      if (/(?:The FetchEvent for .* resulted in a network error response|Cache\.put\(\) encountered a network error)/u.test(text)) {
        swErrors.push(text);
      }
    });
    page.context().on("serviceworker", (worker) => {
      worker.on("console", (message) => {
        if (message.type() === "error" || message.type() === "assert") {
          swErrors.push(`${worker.url()}: ${message.text()}`);
        }
      });
    });
    await providePage(page);
    await dumpComputedStyles(page, testInfo);
    expect(undefinedQueries, "queries resolved to undefined (fixture shape mismatch)").toEqual([]);
    expect(swErrors, "unexpected Service Worker FetchEvent / Cache.put error").toEqual([]);
  },
  browser: [
    async ({ playwright }, use) => {
      if (!sharedBrowserEnabled()) {
        const browser = await playwright.chromium.launch({
          headless: true,
          args: ["--disable-dev-shm-usage"],
        });
        await use(browser);
        await browser.close();
        return;
      }

      const wsPath = sharedBrowserWsPath();
      if (!fs.existsSync(wsPath)) {
        throw new Error(
          `Shared browser endpoint missing at ${wsPath}. ` +
            "globalSetup should have started hold-shared-browser.mjs.",
        );
      }
      const wsEndpoint = fs.readFileSync(wsPath, "utf8").trim();
      if (!wsEndpoint.startsWith("ws")) {
        throw new Error(`Invalid shared browser endpoint: ${wsEndpoint}`);
      }
      const browser = await chromium.connect(wsEndpoint);
      await use(browser);
      // Disconnect this worker only; the BrowserServer stays up for siblings.
      await browser.close();
    },
    { scope: "worker" },
  ],
});
