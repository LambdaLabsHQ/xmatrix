import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import {
  E2E_CHANNEL, E2E_SPACE, E2E_USER_SENDER, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT,
  installWorkspaceStubs, fixtureRule, fixtureJson, fixtureRequests, fixtureRequestBodies, releaseFixture, channelHistoryFixture,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const BACKGROUND_READS = ["workspaces", "machine-daemons"];

test.describe("Workspace reload", () => {
  test.use({ serviceWorkers: "block" });

  test("Ctrl+R shows the opening frame before any HTML arrives and cancellation restores the workspace", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
    const create = page.locator(".app-sidebar .app-list-create");
    await expect(create).toBeEnabled();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    // Locators wait for navigation to finish. Check the first frame in
    // the document that received the key while the response is held.
    const frames: boolean[] = [];
    await page.exposeFunction("recordReloadFrame", (busy: boolean) => frames.push(busy));
    await page.evaluate(() => {
      window.addEventListener("keydown", event => {
        if (event.key !== "r") return;
        requestAnimationFrame(() => {
          const center = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
          Reflect.get(window, "recordReloadFrame")(!!center?.closest(".xmatrix-app-shell[aria-busy=true]"));
        });
      }, true);
    });
    const url = page.url();
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    let reloads = 0;
    await page.route(url, async route => {
      reloads++;
      await held;
      await route.continue();
    });
    const loading = page.locator(".xmatrix-app-shell[aria-busy=true]");
    try {
      await page.keyboard.press("r");
      await expect.poll(() => frames).toEqual([false]);
      expect(reloads).toBe(0);
      await create.click();
      const editor = page.getByTestId("new-conversation").getByLabel("What should happen");
      await expect(editor).toBeFocused();
      await page.keyboard.insertText("Keep this draft");
      await page.keyboard.press("Control+r");
      await expect.poll(() => frames).toEqual([false, true]);
      await expect.poll(() => reloads).toBe(1);
      await page.keyboard.press("x");
      await page.keyboard.press("Escape");
      await expect(loading).toHaveCount(0);
      await expect(editor).toBeFocused();
      await expect(editor).toHaveText("Keep this draft");
      await page.keyboard.press("Control+r");
      await expect.poll(() => frames).toEqual([false, true, true]);
      await expect.poll(() => reloads).toBe(2);
    } finally {
      release();
    }
    await expect(loading).toHaveCount(0);
    await expect(create).toBeEnabled();
    expect(page.url()).toBe(url);
    expect(reloads).toBe(2);
    expect(errors).toEqual([]);
  });
});

test.describe("Phone startup navigation", () => {
  test.use(E2E_MOBILE_CONTEXT);
  test("the loading dock cannot accept a tap until the workspace can respond", async ({ page }) => {
    await installRealAuthWorkspace(page);
    await fixtureRule(page, { id: "held-startup-session", pattern: "**/api/auth/get-session**",
      responder: { kind: "deferred", json: SIGNED_IN_SESSION, headers: SESSION_JWT_HEADERS } });
    await page.goto("/app", { waitUntil: "domcontentloaded" });
    await expect.poll(async () => (await fixtureRequests(page, "held-startup-session")).length).toBeGreaterThan(0);
    const loading = page.locator(".xmatrix-app-shell[aria-busy=true]");
    await expect(loading).toBeVisible();
    for (const name of ["Memory", "Flow", "Agents", "More"]) {
      await expect(loading.getByRole("button", { name, exact: true })).toBeDisabled();
    }
    await releaseFixture(page, "held-startup-session");
    await expect(loading).toHaveCount(0);
    const pages = page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Memory", exact: true });
    await expect(pages).toBeEnabled();
    await pages.tap();
    await expect(page).toHaveURL(/\/pages$/u);
  });
});

async function expectBackgroundReads(page: Page, started: boolean, timeout?: number) {
  for (const id of BACKGROUND_READS) {
    if (started) {
      await expect.poll(async () => (await fixtureRequests(page, id)).length,
        { message: id, ...(timeout === undefined ? {} : { timeout }) }).toBeGreaterThan(0);
    } else {
      expect(await fixtureRequests(page, id), id).toHaveLength(0);
    }
  }
}

async function openPendingStartup(page: Page, id: string, pattern: string, expectedCount?: number) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureRule(page, { id, pattern, responder: { kind: "deferred", json: {} } });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  const count = expect.poll(async () => (await fixtureRequests(page, id)).length);
  if (expectedCount === undefined) await count.toBeGreaterThan(0);
  else await count.toBe(expectedCount);
}

async function expectStartupDeadlineEscape(page: Page) {
  expect(await fixtureRequests(page, "workspaces")).toHaveLength(0);
  await expect.poll(async () => (await fixtureRequests(page, "workspaces")).length,
    { timeout: 12_000 }).toBeGreaterThan(0);
}

test.describe("Desktop startup with no Channel named", () => {
  for (const outcome of ["empty", "error"] as const) {
    test(`a desktop catalog with ${outcome} releases background work without history`, async ({ page }) => {
      await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [] });
      await fixtureRule(page, { id: "desktop-catalog", pattern: "**/api/xmatrix/channels/page**",
        responder: { kind: "deferred", status: outcome === "error" ? 403 : 200,
          json: outcome === "error" ? { error: "No access" } : {
            protocolVersion: 1, catalogRevision: 1, rows: [], nextCursor: null, counts: null,
          } } });
      await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
      await expect.poll(async () => (await fixtureRequests(page, "desktop-catalog")).length).toBe(1);
      expect(await fixtureRequests(page, "workspaces")).toHaveLength(0);
      await releaseFixture(page, "desktop-catalog");
      await expectBackgroundReads(page, true, 3_000);
    });
  }
  test("no Channel opens by itself: the list is the answer and background work starts", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await fixtureJson(page, "unasked-history", "**/api/xmatrix/channels/channel-general/history**",
      { messages: [], hasMore: false, historyHeadSequence: 0 });
    await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "general", exact: true })).toBeVisible();
    await expectBackgroundReads(page, true, 3_000);
    await expect(page).toHaveURL(/\/channels$/u);
    expect(await fixtureRequests(page, "unasked-history"), "no history is read for a Channel nobody opened").toHaveLength(0);
  });
});

test("exact Channel links start history before resolve and defer secondary requests", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [] });
  await fixtureRule(page, { id: "startup-resolve", pattern: "**/api/xmatrix/channels/resolve",
    responder: { kind: "deferred", json: { protocolVersion: 1, channels: [E2E_CHANNEL],
      pathsByChannelId: { [E2E_CHANNEL.id]: [E2E_CHANNEL.id] } } } });
  await fixtureJson(page, "startup-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "startup-message", channelId: E2E_CHANNEL.id, sequence: 1,
      from: E2E_USER_SENDER, body: "Startup history ready", sentAt: "2026-07-01T00:00:01.000Z",
      reactions: [], annotations: [], attachments: [] }],
    hasMore: false, historyHeadSequence: 1,
  });
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "startup-history")).length).toBe(1);
  await expect(page.getByText("Startup history ready", { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await fixtureRequests(page, "startup-resolve")).length).toBe(1);
  expect(await fixtureRequests(page, "workspaces")).toHaveLength(0);
  await releaseFixture(page, "startup-resolve");
  await expect(page.getByText("Startup history ready", { exact: true })).toBeVisible();
  expect(await fixtureRequests(page, "client-compatibility")).toHaveLength(1);
  expect((await fixtureRequests(page, "startup-history")).filter(url =>
    new URL(url).searchParams.get("limit") === "40")).toHaveLength(1);
});

test("a build the Hub admitted before opens on the next load while the Hub is asked again", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  const row = page.getByRole("button", { name: "general", exact: true });
  await expect(row).toBeVisible();

  await fixtureRule(page, { id: "held-compatibility", pattern: /\/api\/(?:xmatrix\/)?client-compatibility(?:\?.*)?$/,
    responder: { kind: "deferred", json: { compatible: true, code: "compatible", protocolVersion: 2,
      upgradeUrl: "https://xmatrix.page/download" } } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "held-compatibility")).length).toBe(1);
  await expect(row).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Preparing" })).toHaveCount(0);
});

/** A signed-in Hub session; the jwt plugin returns its bearer in `set-auth-jwt`. */
const SIGNED_IN_SESSION = {
  user: { id: "e2e-user", email: "e2e@xmatrix.test", name: "E2E Tester" },
  session: { token: "test-session", expiresAt: "2099-01-01T00:00:00.000Z" },
};
const SESSION_JWT_HEADERS = { "set-auth-jwt": "test-jwt" };

/** The workspace under real Better Auth reads rather than the mock session. */
async function installRealAuthWorkspace(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true;
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
}

test("resolving an anonymous session does not repeat compatibility admission, and takes its token from the session read", async ({ page }) => {
  await installRealAuthWorkspace(page);
  await fixtureRule(page, { id: "startup-auth-session", pattern: "**/api/auth/get-session**",
    responder: { kind: "deferred", json: SIGNED_IN_SESSION, headers: SESSION_JWT_HEADERS } });
  await fixtureJson(page, "startup-auth-token", "**/api/auth/token**", { token: "test-jwt" });
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "client-compatibility")).length).toBe(1);
  await releaseFixture(page, "startup-auth-session");
  await expect.poll(async () => (await fixtureRequests(page, "channel-catalog")).length).toBeGreaterThan(0);
  // The session read carried the bearer; a second /token round trip would delay every read.
  expect(await fixtureRequests(page, "startup-auth-token")).toHaveLength(0);
  expect(await fixtureRequests(page, "client-compatibility")).toHaveLength(1);
});

test("a returning account sees the list it last had while its session is confirmed", async ({ page }) => {
  await installRealAuthWorkspace(page);
  await fixtureJson(page, "signed-in-session", "**/api/auth/get-session**", SIGNED_IN_SESSION,
    { headers: SESSION_JWT_HEADERS });
  // As on a real network, the list answers after this account's disk store has opened.
  await fixtureRule(page, { id: "held-catalog", pattern: /\/api\/xmatrix\/channels\/(?:page|resolve)(?:\?.*)?$/,
    responder: { kind: "channelCatalog", channels: [E2E_CHANNEL], held: true } });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await expect.poll(() => page.evaluate(async () => (await indexedDB.databases())
    .some(({ name }) => name?.startsWith("xmatrix-product-tail-cache")))).toBe(true);
  await releaseFixture(page, "held-catalog");
  const sidebar = page.locator(".app-sidebar");
  await expect(sidebar.getByText("general", { exact: true })).toBeVisible();
  // The list reached this device's disk once it had settled.
  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("xmatrix-product-tail-cache:last-catalog-user"))).toBe("e2e-user");

  await fixtureRule(page, { id: "held-session", pattern: "**/api/auth/get-session**",
    responder: { kind: "deferred", json: SIGNED_IN_SESSION, headers: SESSION_JWT_HEADERS } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "held-session")).length).toBeGreaterThan(0);
  await expect(sidebar.getByText("general", { exact: true })).toBeVisible();
  await releaseFixture(page, "held-session");
  await releaseFixture(page, "held-catalog");
  await expect(page.getByRole("button", { name: "general", exact: true })).toBeVisible();
});

// A native session completes after admission, replacing the account QueryClient.
// The admitted shell must stay mounted while the first private reads are pending.
test.describe("Native startup", () => {
  test.use(E2E_MOBILE_CONTEXT);
  for (const platform of ["android", "ios"] as const) {
    test(`${platform} authentication does not cancel and reissue the first Space read`, async ({ page }) => {
      await page.addInitScript((platform) => {
        (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true;
        (window as unknown as Record<string, unknown>).__nativeTabStates = [];
        (window as unknown as Record<string, unknown>).xmatrixDesktop = {
          client: platform, platform,
          getContext: async () => {
            // A native round trip completes on a later task, not an in-page microtask.
            await new Promise((resolve) => setTimeout(resolve, 50));
            return { client: platform, platform, version: "5.0.2" };
          },
          setMobileTabState: async (state: unknown) => {
            ((window as unknown as Record<string, unknown>).__nativeTabStates as unknown[]).push(state);
          },
          setBadge: async () => undefined, setTitle: async () => undefined,
          notify: async () => true, openExternal: async () => undefined,
          checkCliInstalled: async () => ({ installed: false }),
          getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
        };
      }, platform);
      await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
      await fixtureRule(page, { id: "native-session", pattern: "**/api/xmatrix/native-session",
        responder: { kind: "deferred", json: { session: {
          token: "test-jwt", refreshToken: "test-refresh", user: {
            id: "e2e-user", email: "e2e@xmatrix.test", name: "E2E Tester",
          }, hubUrl: "https://hub.example.test", relayUrl: "wss://hub.example.test",
        } } } });
      await fixtureRule(page, { id: "startup-spaces", pattern: /\/api\/xmatrix\/spaces$/,
        responder: { kind: "deferred", json: { spaces: [E2E_SPACE] } } });
      await page.goto("/app", { waitUntil: "domcontentloaded" });
      await expect.poll(async () => (await fixtureRequests(page, "client-compatibility")).length).toBe(1);
      await releaseFixture(page, "native-session");
      await expect.poll(async () => (await fixtureRequests(page, "startup-spaces")).length).toBe(1);
      await releaseFixture(page, "startup-spaces");
      await expect.poll(async () => (await fixtureRequests(page, "channel-catalog")).length).toBeGreaterThan(0);
      expect(await fixtureRequests(page, "startup-spaces")).toHaveLength(1);
      expect(await fixtureRequests(page, "client-compatibility")).toHaveLength(1);
      if (platform === "ios") {
        const allTabStates = () => page.evaluate(() => (
          (window as unknown as Record<string, unknown>).__nativeTabStates as Array<{ visible: boolean; activeView: string }>
        ));
        const lastTabState = () => page.evaluate(() => {
          const states = (window as unknown as Record<string, unknown>).__nativeTabStates as unknown[];
          return states.at(-1);
        });
        await expect.poll(lastTabState).toEqual({
          visible: true, activeView: "messages", spaceId: E2E_SPACE.id, userId: "e2e-user", statusLive: false,
        });
        // Cold launch and auth loading never hide the iOS native dock on tab roots.
        expect((await allTabStates()).every((state) => state.visible === true)).toBe(true);
        // Entering a pushed Flow conversation hides the native dock; going back restores it.
        await page.locator('[data-mobile-channel-row-id="channel-general"]').tap();
        await expect.poll(lastTabState).toEqual({
          visible: false, activeView: "messages", spaceId: E2E_SPACE.id, userId: "e2e-user", statusLive: false,
        });
        await page.getByRole("button", { name: "Back to channels" }).tap();
        await expect.poll(lastTabState).toEqual({
          visible: true, activeView: "messages", spaceId: E2E_SPACE.id, userId: "e2e-user", statusLive: false,
        });
        // Frame-level invariant: Web `.app-mobile-tab-dock` was NEVER painted on any frame.
        expect(await page.locator(".app-mobile-tab-dock").count()).toBe(0);
      }
    });
  }

  test("iOS SSR pre-hydration never paints the Web dock even before JS hydrates", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).xmatrixDesktop = {
        client: "ios",
        platform: "ios",
        version: "5.0.2",
        getContext: async () => ({ client: "ios", platform: "ios", version: "5.0.2" }),
      };
    });
    // Block the client JS chunks (keeping CSS intact) so React never hydrates the SSR StartupShell HTML.
    await page.route("**/assets/*.js*", (route) => route.abort());
    await page.goto("/app", { waitUntil: "domcontentloaded" });

    const preHydration = await page.evaluate(() => {
      const dock = document.querySelector(".app-mobile-tab-dock");
      if (!dock) return { platform: document.documentElement.getAttribute("data-desktop-platform"), found: false };
      const style = window.getComputedStyle(dock);
      const rect = dock.getBoundingClientRect();
      return {
        platform: document.documentElement.getAttribute("data-desktop-platform"),
        found: true,
        display: style.display,
        visibility: style.visibility,
        width: rect.width,
        height: rect.height,
      };
    });

    expect(preHydration.platform).toBe("ios");
    expect(preHydration.found).toBe(true);
    expect(preHydration.display).toBe("none");
    expect(preHydration.visibility).toBe("hidden");
    expect(preHydration.width).toBe(0);
    expect(preHydration.height).toBe(0);
  });

  test("iOS full lifecycle records zero painted Web dock frames from document start through navigation", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      w.__xmatrixDisableMockAuth = true;
      w.__webDockPaintViolations = [] as Array<Record<string, unknown>>;
      const recordIfPainted = (source: string) => {
        for (const el of document.querySelectorAll(".app-mobile-tab-dock")) {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (style.display !== "none" || (style.visibility !== "hidden" && (rect.width > 0 || rect.height > 0))) {
            (w.__webDockPaintViolations as Array<Record<string, unknown>>).push({
              source,
              platform: document.documentElement.getAttribute("data-desktop-platform"),
              display: style.display,
              visibility: style.visibility,
              width: rect.width,
              height: rect.height,
            });
          }
        }
      };
      const observer = new MutationObserver(() => recordIfPainted("mutation"));
      observer.observe(document, { subtree: true, childList: true, attributes: true });
      const tick = () => {
        recordIfPainted("raf");
        window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);

      const listeners = new Set<(event: { view: string }) => void>();
      w.__triggerNativeTab = (view: string) => listeners.forEach((fn) => fn({ view }));
      w.xmatrixDesktop = {
        client: "ios",
        platform: "ios",
        getContext: async () => ({ client: "ios", platform: "ios", version: "5.0.2" }),
        setMobileTabState: async () => undefined,
        onMobileTabChange: (fn: (event: { view: string }) => void) => {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        setBadge: async () => undefined,
        setTitle: async () => undefined,
        notify: async () => true,
        openExternal: async () => undefined,
        checkCliInstalled: async () => ({ installed: false }),
        getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
      };
    });

    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await fixtureRule(page, {
      id: "ios-exclusive-session",
      pattern: "**/api/xmatrix/native-session",
      responder: {
        kind: "deferred",
        json: {
          session: {
            token: "test-jwt",
            refreshToken: "test-refresh",
            user: { id: "e2e-user", email: "e2e@xmatrix.test", name: "E2E Tester" },
            hubUrl: "https://hub.example.test",
            relayUrl: "wss://hub.example.test",
          },
        },
      },
    });

    await page.goto("/app", { waitUntil: "domcontentloaded" });
    await expect.poll(async () => (await fixtureRequests(page, "client-compatibility")).length).toBe(1);
    await releaseFixture(page, "ios-exclusive-session");
    await expect(page.locator('[data-mobile-channel-row-id="channel-general"]')).toBeVisible();

    // Navigate into channel, back to list, and across every native tab.
    await page.locator('[data-mobile-channel-row-id="channel-general"]').tap();
    await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();
    await page.getByRole("button", { name: "Back to channels" }).tap();
    await expect(page.locator('[data-mobile-channel-row-id="channel-general"]')).toBeVisible();

    for (const tab of ["pages", "status", "more", "messages"] as const) {
      await page.evaluate((view) => (window as unknown as { __triggerNativeTab: (v: string) => void }).__triggerNativeTab(view), tab);
      await page.waitForTimeout(80);
    }

    const violations = await page.evaluate(() => (
      (window as unknown as Record<string, unknown>).__webDockPaintViolations as Array<Record<string, unknown>>
    ));
    expect(violations).toEqual([]);

    // iOS thermal invariants across workspace screens: zero Web backdrop-filter GPU passes,
    // zero infinite decorative idle animations locking 120Hz ProMotion, and single SVG filter def.
    const auditThermal = () => page.evaluate(() => {
      const blurred: string[] = [];
      for (const el of document.querySelectorAll(".xmatrix-app, .xmatrix-app *")) {
        const s = window.getComputedStyle(el);
        const bf = s.backdropFilter || (s as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter || "none";
        if (bf !== "none" && s.display !== "none" && s.visibility !== "hidden") {
          blurred.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} => ${bf}`);
        }
      }
      const infiniteAnims = document.getAnimations()
        .filter((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity)
        .map((a) => a.animationName || "waapi");
      const filterDefs = document.querySelectorAll("#xm-liquid-glass").length;
      return { blurred, infiniteAnims, filterDefs };
    });
    const flowThermal = await auditThermal();
    expect(flowThermal.blurred).toEqual([]);
    expect(flowThermal.infiniteAnims).toEqual([]);
    expect(flowThermal.filterDefs).toBeLessThanOrEqual(1);

    // Push into a channel (with floating composer) and verify zero backdrop-filter & zero idle infinite anims.
    await page.locator('[data-mobile-channel-row-id="channel-general"]').tap();
    await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();
    const channelThermal = await auditThermal();
    expect(channelThermal.blurred).toEqual([]);
    expect(channelThermal.infiniteAnims).toEqual([]);
  });
});

test.describe("Channel list foreground loading", () => {
  test.use(E2E_MOBILE_CONTEXT);

  for (const outcome of ["rows", "empty", "error"] as const) {
    test(`releases background reads after the first catalog ${outcome}`, async ({ page }) => {
      await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
      await fixtureRule(page, { id: "startup-list", pattern: "**/api/xmatrix/channels/page**",
        responder: { kind: "deferred", status: outcome === "error" ? 403 : 200,
          json: outcome === "error" ? { error: "No access" } : {
            protocolVersion: 1, catalogRevision: 1,
            rows: outcome === "rows" ? [{ channel: E2E_CHANNEL, hasChildren: false,
              ownActivityAt: E2E_CHANNEL.updatedAt }] : [],
            nextCursor: null, counts: { active: outcome === "rows" ? 1 : 0, archive: 0 },
          } } });
      await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
      await expect.poll(async () => (await fixtureRequests(page, "startup-list")).length).toBe(1);
      await expectBackgroundReads(page, false);
      await releaseFixture(page, "startup-list");
      if (outcome === "rows") {
        await expect(page.locator(`[data-mobile-channel-row-id="${E2E_CHANNEL.id}"]`)).toBeVisible();
      }
      await expectBackgroundReads(page, true);
    });
  }


  test("switching away from a pending list immediately enables the requested view", async ({ page }) => {
    await openPendingStartup(page, "startup-list", "**/api/xmatrix/channels/page**", 1);
    expect(await fixtureRequests(page, "machine-daemons")).toHaveLength(0);
    await page.getByRole("button", { name: "More", exact: true }).click();
    await expect.poll(async () => (await fixtureRequests(page, "machine-daemons")).length,
      { timeout: 3_000 }).toBeGreaterThan(0);
  });

  test("a stuck catalog cannot starve background views indefinitely", async ({ page }) => {
    await openPendingStartup(page, "startup-list", "**/api/xmatrix/channels/page**", 1);
    await expectStartupDeadlineEscape(page);
  });
});


test("Electron reads history from the Hub", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).xmatrixDesktop = {
      client: "desktop", platform: "darwin",
      getContext: async () => ({ client: "desktop", platform: "darwin", version: "5.0.2" }),
      setBadge: async () => undefined, setTitle: async () => undefined,
      notify: async () => true, openExternal: async () => undefined,
      checkCliInstalled: async () => ({ installed: false }),
      getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
    };
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "electron-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: channelHistoryFixture(1, "electron-browser").map(message => ({
      ...message, body: "Electron browser history ready",
    })),
    hasMore: false, historyHeadSequence: 1,
  });
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Electron browser history ready", { exact: true })).toBeVisible();
});

test("a conversation whose messages cannot be read says so instead of loading forever", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "refused-history", "**/channels/channel-general/history**",
    { error: "History is unavailable", code: "invalid_request" }, { status: 400 });
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-empty-conversation-body").getByText(/Couldn't load messages/u)).toBeVisible();
  await expect(page.locator(".app-message-timeline-skeleton")).toHaveCount(0);
});

test("the reading pane does not call the Space empty while its list is still arriving", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureRule(page, { id: "held-list", pattern: /\/api\/xmatrix\/channels\/(?:page|resolve)(?:\?.*)?$/,
    responder: { kind: "channelCatalog", channels: [E2E_CHANNEL], held: true } });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await page.locator(".xmatrix-app-shell:not([aria-busy])").waitFor();
  await expect.poll(async () => (await fixtureRequests(page, "held-list")).length).toBeGreaterThan(0);
  await expect(page.locator(".app-message-timeline-skeleton")).toBeVisible();
  await expect(page.getByText("No conversations yet")).toHaveCount(0);
  await releaseFixture(page, "held-list");
  await expect(page.locator(".app-message-timeline-skeleton")).toHaveCount(0);
  await expect(page.getByText("No conversations yet")).toHaveCount(0);
});

test("the open app says it is offline while it is, and stops saying so when the network returns", async ({ page, context }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await page.locator(".xmatrix-app-shell:not([aria-busy])").waitFor();
  const status = page.locator(".app-connection-status");
  await expect(status).toHaveCount(0);
  await context.setOffline(true);
  await expect(status).toContainText("You’re offline");
  await context.setOffline(false);
  await expect(status).toHaveCount(0);
});

async function serveCachedBuild(page: Page) {
  // A cached shell can be one deployment behind the Worker on a normal launch.
  await page.route("**/app", async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace(
      "<head>", '<head><meta name="xmatrix-build-id" content="previous-deploy">',
    ) });
  });
}

test("a desktop version check before sign-in keeps the original navigation", async ({ page }) => {
  await serveCachedBuild(page);
  await page.addInitScript(() => {
    Object.assign(window, {
      __xmatrixDisableMockAuth: true,
      xmatrixDesktop: {
        client: "desktop", platform: "darwin", version: "5.1.16",
        getLaunchTiming: async () => ({ processToNavigation: 285, windowShown: 465 }),
        getContext: async () => ({ client: "desktop", platform: "darwin", version: "5.1.16" }),
        setBadge: async () => undefined, setTitle: async () => undefined,
        notify: async () => true, openExternal: async () => undefined,
        checkCliInstalled: async () => ({ installed: false }),
        getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
      },
    });
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureRule(page, { id: "held-native", pattern: "**/api/xmatrix/native-session**",
    responder: { kind: "deferred", json: { session: {
      token: "test-jwt", refreshToken: "test-refresh", user: SIGNED_IN_SESSION.user,
      hubUrl: "https://hub.example.test", relayUrl: "wss://hub.example.test",
    } } } });
  await fixtureJson(page, "early-version", "**/api/web-build", { buildId: "next-deploy" });
  await allowStartupDiagnostics(page);
  // A slow workspace download must overlap the desktop sign-in check.
  let finishDownload!: () => void;
  const held = new Promise<void>(resolve => { finishDownload = resolve; });
  await page.route(/\/assets\/workspace-[\w-]+\.js$/, async route => {
    await held;
    await route.continue();
  });
  let documents = 0;
  page.on("request", request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++;
  });
  await page.goto("/app", { waitUntil: "commit" });
  try {
    await expect.poll(async () => (await fixtureRequests(page, "held-native")).length).toBe(1);
    expect(await page.evaluate(() => performance.getEntriesByName("xmatrix-start-entry").length)).toBe(0);
  } finally {
    finishDownload();
  }
  await expect.poll(async () => (await fixtureRequests(page, "early-version")).length).toBeGreaterThan(0);
  await expect(page.locator(".xmatrix-app-shell[aria-busy=true]")).toBeVisible();
  expect(documents).toBe(1);
  await releaseFixture(page, "held-native");
  await expect(page.locator(".app-sidebar .app-list-create")).toBeEnabled();
  expect(documents).toBe(1);
  expect(await fixtureRequests(page, "held-native")).toHaveLength(1);
  await expect.poll(async () => (await fixtureRequests(page, "startup-timing")).length, { timeout: 15_000 }).toBe(1);
  const [report] = await fixtureRequestBodies(page, "startup-timing");
  expect(report).toMatchObject({ device: "desktop_app", processToNavigation: 285, windowShown: 465, entry: expect.any(Number) });
});

test("a late startup build check cannot restart an interactive desktop", async ({ page }) => {
  await serveCachedBuild(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureRule(page, { id: "late-version", pattern: "**/api/web-build",
    responder: { kind: "deferred", json: { buildId: "next-deploy" } } });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "late-version")).length).toBe(1);
  await page.locator(".app-sidebar .app-list-create").click();
  const draft = page.getByTestId("new-conversation").getByLabel("What should happen");
  await expect(draft).toBeFocused();
  const opened = await page.evaluate(() => performance.timeOrigin);
  await releaseFixture(page, "late-version");
  // The deferred fetch and JSON parse finish in microtasks before the next paint.
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(draft).toBeFocused();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(opened);
});

async function allowStartupDiagnostics(page: Page) {
  // An explicit opt-in on the account, answered by the Hub.
  await fixtureJson(page, "diagnostics-consent", /\/me\/diagnostics(?:\?|$)/u,
    { accountRegime: "consent-required", requestRegime: "consent-required", choice: "opted-in" }, { method: "GET" });
  await fixtureJson(page, "startup-timing", "**/api/xmatrix/observable/startup-timing", null,
    { method: "POST", status: 204 });
}

test("an app start reports how long each stage took, once, when diagnostics are opted in", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await allowStartupDiagnostics(page);
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "startup-timing")).length, { timeout: 15_000 }).toBe(1);
  const [report] = await fixtureRequestBodies(page, "startup-timing");
  expect(report).toMatchObject({ device: "desktop_web", cache: "cold" });
  for (const stage of ["shell", "signedIn", "list"]) expect(typeof report[stage]).toBe("number");
  expect(report.shell as number).toBeLessThanOrEqual(report.list as number);
});

test("launching the bare app reopens the conversation last open on this device, or its list if it cannot", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general", { waitUntil: "domcontentloaded" });
  await page.locator(".xmatrix-app-shell:not([aria-busy])").waitFor();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("xmatrix:last-conversation:e2e-user")))
    .toBe("/app/personal-sspaceperso/channels/general--channel-general");

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect.poll(() => new URL(page.url()).pathname).toBe("/app/personal-sspaceperso/channels/general--channel-general");

  // A conversation this account can no longer read leaves the launch on its list.
  await fixtureJson(page, "refused-history", "**/channels/channel-general/history**",
    { error: "Not a member", code: "forbidden" }, { status: 403 });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect.poll(() => new URL(page.url()).pathname).toBe("/app/personal-sspaceperso/channels");
});

function coldStartPinFixtures() {
  const alpha = {
    ...E2E_CHANNEL,
    id: "channel-alpha",
    name: "alpha",
    updatedAt: "2026-12-14T10:00:00.000Z",
  };
  const beta = {
    ...E2E_CHANNEL,
    id: "channel-beta",
    name: "beta",
    updatedAt: "2026-12-14T09:00:00.000Z",
  };
  return { alpha, beta, channels: [alpha, beta] };
}

type ColdListFrameSample = {
  hasSkeleton: boolean;
  order: string[];
  betaTop: number | null;
  alphaTop: number | null;
  pinWindow: boolean;
  columnWidth: number;
};

async function installColdStartSidebarSampler(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __coldListFrames?: ColdListFrameSample[];
      __coldListPinWindow?: boolean;
    };
    w.__coldListFrames = [];
    w.__coldListPinWindow = false;
    const sample = () => {
      const aside = document.querySelector(".app-sidebar");
      if (aside || w.__coldListFrames!.length) {
        const hasSkeleton = Boolean(aside?.querySelector('[role="status"][aria-label="Loading channels"]'));
        const rows = Array.from(aside?.querySelectorAll<HTMLElement>("[data-channel-row-id]") ?? []);
        const order = rows.map((el) => el.getAttribute("data-channel-row-id") ?? "").filter(Boolean);
        const betaEl = aside?.querySelector<HTMLElement>('[data-channel-row-id="channel-beta"]');
        const alphaEl = aside?.querySelector<HTMLElement>('[data-channel-row-id="channel-alpha"]');
        const betaTop = betaEl ? Math.round(betaEl.getBoundingClientRect().top) : null;
        const alphaTop = alphaEl ? Math.round(alphaEl.getBoundingClientRect().top) : null;
        w.__coldListFrames!.push({
          hasSkeleton,
          order,
          betaTop,
          alphaTop,
          pinWindow: Boolean(w.__coldListPinWindow),
          columnWidth: document.querySelector(".app-message-surface")?.clientWidth ?? 0,
        });
      }
      if (w.__coldListFrames!.length < 400) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

async function readColdStartSidebarFrames(page: Page): Promise<ColdListFrameSample[]> {
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  return page.evaluate(
    () => (window as unknown as { __coldListFrames?: ColdListFrameSample[] }).__coldListFrames ?? [],
  );
}

async function stubDeferredPins(page: Page, id: string, pinnedChannelIds: string[]) {
  await fixtureRule(page, {
    id,
    pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/channel-view-preference**`,
    responder: { kind: "deferred", json: { pinnedChannelIds, version: 1 } },
  });
}

async function expectPinnedSidebarOrderStable(
  page: Page,
  firstId: string,
  secondId: string,
  opts: { zeroSkeleton: boolean },
) {
  await expect(page.getByRole("button", { name: "beta", exact: true })).toBeVisible();
  const frames = await readColdStartSidebarFrames(page);
  const nonEmpty = frames.filter((f) => f.order.length >= 2);
  expect(nonEmpty.length).toBeGreaterThan(0);
  if (opts.zeroSkeleton) expect(frames.filter((f) => f.hasSkeleton)).toEqual([]);
  expect(nonEmpty.every((f) => f.order[0] === firstId && f.order[1] === secondId)).toBe(true);
  expect(nonEmpty.every((f) => f.betaTop !== null && f.alphaTop !== null && f.betaTop < f.alphaTop)).toBe(true);
  // Across the 300ms delayed-pins window through pin arrival, beta never shifts down & jumps back.
  const pinWindowTops = nonEmpty
    .filter((f) => f.pinWindow && f.betaTop !== null)
    .map((f) => f.betaTop as number);
  if (pinWindowTops.length > 0) {
    expect(
      Math.max(...pinWindowTops) - Math.min(...pinWindowTops),
      `betaTops=${JSON.stringify([...new Set(pinWindowTops)])}`,
    ).toBeLessThanOrEqual(1);
  }
}

for (const hasMemory of [true, false]) test(`desktop launch restores a long pinned list and conversation without blank frames or layout shifts (Memory=${hasMemory})`, async ({ page }) => {
  const { alpha, beta } = coldStartPinFixtures();
  if (hasMemory) await page.addInitScript(() => localStorage.setItem("xmatrix:desktop-sidebar-width", "372"));
  // A short list never hands its cached rows off to the measured virtual list.
  const channels = [alpha, beta, ...Array.from({ length: 38 }, (_, i) => ({
    ...E2E_CHANNEL, id: `channel-older-${i}`, name: `Older ${i}`,
  }))];
  await installRealAuthWorkspace(page);
  await fixtureJson(page, "signed-in-session", "**/api/auth/get-session**", SIGNED_IN_SESSION, { headers: SESSION_JWT_HEADERS });
  await fixtureJson(page, "pins-init", `**/api/xmatrix/spaces/${E2E_SPACE.id}/channel-view-preference**`, {
    pinnedChannelIds: [beta.id],
    version: 1,
  });
  await fixtureRule(page, {
    id: "catalog-init",
    pattern: /\/api\/xmatrix\/channels\/(?:page|resolve)(?:\?.*)?$/,
    responder: { kind: "channelCatalog", channels },
  });

  await fixtureJson(page, "startup-pages", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: hasMemory ? [{ pageId: "home", parentPageId: null, title: "Home", position: "V" }] : [],
  });
  await fixtureJson(page, "beta-history", "**/api/xmatrix/channels/channel-beta/history**", {
    messages: [{ messageId: "restored", channelId: beta.id, sequence: 1, from: E2E_USER_SENDER,
      body: "Back in beta", sentAt: beta.updatedAt }], hasMore: false, historyHeadSequence: 1,
  });
  await page.goto("/app/personal-sspaceperso/channels/beta--channel-beta", { waitUntil: "domcontentloaded" });
  const sidebar = page.locator(".app-sidebar");
  await expect(sidebar.getByText("beta", { exact: true })).toBeVisible();
  await expect(sidebar.getByText("alpha", { exact: true })).toBeVisible();
  await expect(page.getByText("Back in beta", { exact: true })).toBeVisible();
  // Wait for sync startup mirror + pin cache persistence.
  await expect.poll(() => page.evaluate((spaceId) => ({
    mirror: Boolean(window.localStorage.getItem(`xmatrix-startup-catalog-mirror:v1:e2e-user:${spaceId}`)),
    pins: Boolean(window.localStorage.getItem(`xmatrix-channel-pins:v1:e2e-user:${spaceId}`)),
  }), E2E_SPACE.id)).toEqual({ mirror: true, pins: true });

  // Reload with deferred auth, catalog, and pins: release catalog BEFORE pins (300ms delay)
  // and record every painted frame + pinned row Y coordinate from document start.
  await installColdStartSidebarSampler(page);
  await fixtureRule(page, {
    id: "held-session",
    pattern: "**/api/auth/get-session**",
    responder: { kind: "deferred", json: SIGNED_IN_SESSION, headers: SESSION_JWT_HEADERS },
  });
  await stubDeferredPins(page, "held-pins", [beta.id]);
  await fixtureRule(page, {
    id: "held-catalog",
    pattern: /\/api\/xmatrix\/channels\/(?:page|resolve)(?:\?.*)?$/,
    responder: { kind: "channelCatalog", channels, held: true },
  });

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "held-session")).length).toBeGreaterThan(0);
  await expect(sidebar.getByText("beta", { exact: true })).toBeVisible();
  await releaseFixture(page, "held-session");
  await expect.poll(async () => (await fixtureRequests(page, "held-pins")).length).toBeGreaterThan(0);
  await expect.poll(async () => (await fixtureRequests(page, "held-catalog")).length).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "beta", exact: true })).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __coldListPinWindow?: boolean }).__coldListPinWindow = true; });
  // Release live catalog 300ms BEFORE pins to verify cached pin placeholder keeps order & Y stable.
  await releaseFixture(page, "held-catalog");
  await page.waitForTimeout(300);
  await releaseFixture(page, "held-pins");
  await expect(page.getByText("Back in beta", { exact: true })).toBeVisible();
  await expectPinnedSidebarOrderStable(page, beta.id, alpha.id, { zeroSkeleton: true });
  const frames = await readColdStartSidebarFrames(page);
  const firstRow = frames.findIndex(frame => frame.betaTop !== null);
  expect(firstRow).toBeGreaterThanOrEqual(0);
  expect.soft([...new Set(frames.map(frame => frame.columnWidth))]).toEqual([frames.at(-1)!.columnWidth]);
  expect([...new Set(frames.slice(firstRow).map(frame => frame.betaTop))]).toEqual([frames.at(-1)!.betaTop]);
});

test("fresh cold start with 300ms delayed pin preferences never paints wrong unpinned order before jumping", async ({ page }) => {
  const { alpha, beta, channels } = coldStartPinFixtures();
  await installColdStartSidebarSampler(page);
  await installRealAuthWorkspace(page);
  await fixtureJson(page, "signed-in-session", "**/api/auth/get-session**", SIGNED_IN_SESSION, { headers: SESSION_JWT_HEADERS });
  await stubDeferredPins(page, "delayed-pins", [beta.id]);
  await fixtureRule(page, {
    id: "fast-catalog",
    pattern: /\/api\/xmatrix\/channels\/(?:page|resolve)(?:\?.*)?$/,
    responder: { kind: "channelCatalog", channels },
  });

  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "delayed-pins")).length).toBeGreaterThan(0);
  await page.evaluate(() => { (window as unknown as { __coldListPinWindow?: boolean }).__coldListPinWindow = true; });
  await page.waitForTimeout(300);
  await releaseFixture(page, "delayed-pins");
  await expectPinnedSidebarOrderStable(page, beta.id, alpha.id, { zeroSkeleton: false });
});
