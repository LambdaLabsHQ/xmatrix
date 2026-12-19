import { expect, test } from "./fixtures";
import { type Page } from "@playwright/test";
import { workingAgentsSpace } from "./working-agents-fixtures";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  openWorkspaceWithStubs,
  installWorkspaceStubs,
  fixtureJson,
  fixtureRequestBodies,
  fixtureRequests,
  fixtureRule,
  releaseFixture,
  screenChangeLanded,
  routeHumanSocket,
} from "./workspace-fixtures";

const SLOW_HISTORY_RULE = "slow-channel-general-history";

test.use({ viewport: { width: 390, height: 844 } });

async function openMoreChildWorkspace(page: Page) {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/activity");

}

async function openGeneralChannelList(page: Page, channel: unknown = E2E_CHANNEL) {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await page.goto("/app/personal-sspaceperso/channels");
}

function generalChannelRow(page: Page) {
  return page.locator('[data-mobile-channel-row-id="channel-general"]');
}

async function dispatchAndroidBackForTest(page: Page) {
  return page.evaluate(() => (
    window as typeof window & { __dispatchAndroidBackForTest?: () => boolean }
  ).__dispatchAndroidBackForTest?.());
}

async function installAndroidBackBridge(page: Page) {
  await installNativeBridge(page, "android");
}

async function nativeBackForTest(page: Page) {
  return page.evaluate(() => (window as typeof window & { __xmatrixNativeBack?: () => boolean }).__xmatrixNativeBack?.());
}

async function openAppLinkForTest(page: Page, href: string) {
  return page.evaluate((link) => (
    window as typeof window & { __openAppLinkForTest?: (href: string) => boolean }
  ).__openAppLinkForTest?.(link), href);
}

/** The iOS app on the channel list of a Space with #general and #ops, its page listening for notifications. */
async function openIOSChannelListWithOps(page: Page) {
  await installNativeBridge(page, "ios");
  const ops = { ...E2E_CHANNEL, id: "channel-ops", name: "ops" };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, ops] });
  await page.goto("/app/personal-sspaceperso/channels");
  await expect(generalChannelRow(page)).toBeVisible();
  // The init-script bridge exists before the live shell subscribes to it.
  await expect.poll(() => page.evaluate(() => (
    window as typeof window & { __appLinkListenerCountForTest?: () => number }
  ).__appLinkListenerCountForTest?.() ?? 0)).toBeGreaterThan(0);
}

/** Every screen change that moved from now on: the lists trading places, or a whole-page view transition. */
async function watchScreenMoves(page: Page) {
  await page.evaluate(() => {
    const moves: string[] = [];
    (window as typeof window & { __screenMoves?: string[] }).__screenMoves = moves;
    new MutationObserver(() => {
      for (const element of document.querySelectorAll<HTMLElement>("[data-list-transition]")) {
        moves.push(`list:${element.dataset.listTransition}`);
      }
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-list-transition"] });
    const start = document.startViewTransition?.bind(document);
    if (start) {
      document.startViewTransition = ((...args: Parameters<typeof start>) => {
        moves.push("view-transition");
        return start(...args);
      }) as typeof document.startViewTransition;
    }
  });
  return () => page.evaluate(() => (window as typeof window & { __screenMoves?: string[] }).__screenMoves ?? []);
}

async function installNativeBridge(page: Page, client: "android" | "ios") {
  await page.addInitScript((client) => {
    const appLinkListeners = new Set<(href: string) => boolean>();
    (window as typeof window & { __openAppLinkForTest?: (href: string) => boolean })
      .__openAppLinkForTest = (href) => Array.from(appLinkListeners).reverse().some((listener) => listener(href));
    (window as typeof window & { __appLinkListenerCountForTest?: () => number })
      .__appLinkListenerCountForTest = () => appLinkListeners.size;
    const listeners = new Set<() => boolean>();
    const disabledUpdateStatus = () => ({
      state: "disabled" as const,
      enabled: false,
      currentVersion: "5.0.2",
      updatedAt: new Date().toISOString(),
    });
    (window as typeof window & { xmatrixDesktop?: unknown }).xmatrixDesktop = {
      client,
      platform: client,
      getContext: async () => ({
        client,
        platform: client,
        version: "5.0.2",
        isPackaged: true,
        startUrl: "https://xmatrix.sh/app",
      }),
      setBadge: async () => undefined,
      setTitle: async () => undefined,
      notify: async () => true,
      openExternal: async () => undefined,
      checkCliInstalled: async () => ({ installed: false }),
      openCliInstall: async () => undefined,
      checkForUpdates: async () => disabledUpdateStatus(),
      getUpdateStatus: async () => disabledUpdateStatus(),
      setMobileTabState: async () => undefined,
      onOpenAppLink: (listener: (href: string) => boolean) => {
        appLinkListeners.add(listener);
        return () => appLinkListeners.delete(listener);
      },
      ...(client === "android" ? {
        onBackRequested: (listener: () => boolean) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      } : {}),
    };
    (window as typeof window & { __dispatchAndroidBackForTest?: () => boolean })
      .__dispatchAndroidBackForTest = () => {
        for (const listener of Array.from(listeners).reverse()) {
          if (listener()) return true;
        }
        return false;
      };
  }, client);
}

async function openGeneralChannel(page: Page, channel: unknown = E2E_CHANNEL) {
  await openGeneralChannelList(page, channel);
  await generalChannelRow(page).tap();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels\/general--channel-general$/);
}

async function openChannelDetailsFrom(page: Page, triggerName: "More" | "Open channel Summary") {
  const channelUrl = page.url();
  await page.getByRole("button", { name: triggerName }).tap();
  const details = page.getByRole("dialog", { name: "Channel details" });
  await expect(details).toBeVisible();
  return { details, channelUrl };
}

async function expectOverlayClosedOnChannel(page: Page, details: ReturnType<Page["getByRole"]>, channelUrl: string) {
  await expect(details).toHaveCount(0);
  await expect(page).toHaveURL(channelUrl);
}

async function expectHistoryBackToMessages(
  page: Page,
  details: ReturnType<Page["getByRole"]>,
  channelUrl: string,
) {
  await page.evaluate(() => window.history.back());
  await expectOverlayClosedOnChannel(page, details, channelUrl);
  await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();
}

async function expectChannelListVisible(page: Page) {
  await expect(page.locator(".app-mobile-channel-list-pane")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels$/);
}

test("tapping Channels once opens the mobile channel list", async ({ page }) => {
  await openMoreChildWorkspace(page);

  const primaryNav = page.getByRole("navigation", { name: "Primary" });
  // Flow, Memory, Agents and More; Agents holds the machines too.
  await expect(primaryNav.getByRole("button")).toHaveText(["Flow", "Memory", "Agents", "More"]);
  await expect(primaryNav.getByRole("button", { name: "Follow-ups", exact: true })).toHaveCount(0);
  // Direct messages live on the Channels page.
  await expect(primaryNav.getByRole("button", { name: "Direct", exact: true })).toHaveCount(0);
  await expect(primaryNav.getByRole("button", { name: "Machine", exact: true })).toHaveCount(0);

  const channels = primaryNav.getByRole("button", { name: "Flow", exact: true });
  // Activity lives behind the More tab, so the dock highlights More here.
  await expect(page.getByRole("button", { name: "More", exact: true })).toHaveAttribute(
    "aria-current",
    "page"
  );

  await channels.tap();

  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels$/);
  await expect(channels).toHaveAttribute("aria-current", "page");
  const channelList = page.locator(".app-mobile-channel-list-pane");
  await expect(channelList).toBeVisible();
  await expect(channelList.getByText("general", { exact: true }).first()).toBeVisible();
});

test("the Channels list on a phone is conversations only, no direct-message section", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels");

  const channelList = page.locator(".app-mobile-channel-list-pane");
  await expect(channelList).toBeVisible();
  await expect(channelList.getByText("Direct messages", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Direct" })).toHaveCount(0);
});

test("mobile Channels lists every conversation flat", async ({ page }) => {
  const channels = [
    { ...E2E_CHANNEL, id: "root", name: "root", updatedAt: "2026-07-01T08:00:00.000Z" },
    { ...E2E_CHANNEL, id: "child", name: "child", updatedAt: "2026-07-01T09:00:00.000Z" },
  ];
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels });
  await page.goto("/app/personal-sspaceperso/channels");
  await expect(page.getByRole("group", { name: "Channel views" })).toHaveCount(0);
  await expect(page.locator(".app-mobile-chat-row .app-mobile-chat-title")).toHaveText(["child", "root"]);
});

function historyLength(page: Page) {
  return page.evaluate(() => window.history.length);
}

test("phone screens go Back to their parent without growing the history", async ({ page }) => {
  await openMoreChildWorkspace(page);
  await expect(page.getByRole("button", { name: "More", exact: true })).toHaveAttribute("aria-current", "page");
  const entries = await historyLength(page);

  await page.getByRole("button", { name: "Flow" }).tap();
  const channelList = page.locator(".app-mobile-channel-list-pane");
  const channelRow = channelList.getByText("general", { exact: true }).first();
  await channelRow.tap();

  const backToChannels = page.getByRole("button", { name: "Back to channels" });
  await expect(backToChannels).toBeVisible();
  await backToChannels.tap();
  await expect(channelList).toBeVisible();

  await channelRow.tap();
  await expect(backToChannels).toBeVisible();
  await page.goBack();
  await expect(channelList).toBeVisible();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels$/);
  expect(await historyLength(page)).toBe(entries);
});

test("a conversation loaded directly goes Back to its channel list", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general");
  await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();

  await page.goBack();
  await expectChannelListVisible(page);
});

test("the iOS app's edge swipe goes Back in the page, and a notification opens without a reload", async ({ page }) => {
  await openIOSChannelListWithOps(page);
  await page.evaluate(() => { (window as typeof window & { __samePage?: boolean }).__samePage = true; });
  const entries = await historyLength(page);

  const moves = await watchScreenMoves(page);
  expect(await openAppLinkForTest(page, `${new URL(page.url()).origin}/app?channel=channel-ops`)).toBe(true);
  await expect(page).toHaveURL(/\/channels\/ops--channel-ops$/);
  await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();
  expect(await page.evaluate(() => (window as typeof window & { __samePage?: boolean }).__samePage)).toBe(true);
  // Over the channel list it slides in as a tapped row does, and only the lists move.
  expect(await moves()).toContain("list:forward");
  expect(await moves()).not.toContain("view-transition");

  // UIKit is already sliding a snapshot of the conversation away. Its Back
  // must commit the parent before answering, without a second Web animation
  // of that same conversation underneath the native snapshot.
  const back = await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    let transitions = 0;
    document.startViewTransition = ((...args: Parameters<typeof start>) => {
      transitions += 1;
      return start(...args);
    }) as typeof document.startViewTransition;
    try {
      const handled = window.__xmatrixNativeBack?.();
      const list = document.querySelector(".app-mobile-channel-list-pane");
      return {
        handled,
        parentVisible: list?.checkVisibility() === true,
        transitions,
        path: location.pathname,
      };
    } finally {
      document.startViewTransition = start;
    }
  });
  expect(back).toEqual({ handled: true, parentVisible: true, transitions: 0,
    path: "/app/personal-sspaceperso/channels" });
  await expectChannelListVisible(page);
  // A dock tab's own screen has nothing to go Back to; the app keeps it.
  expect(await nativeBackForTest(page)).toBe(false);
  expect(await historyLength(page)).toBe(entries);
});

/** The iOS app's left-edge swipe as the page receives it. */
function backGesture(page: Page) {
  return {
    prepare: () => page.evaluate(() => window.__xmatrixBackGesture?.prepare()),
    begin: () => page.evaluate(() => window.__xmatrixBackGesture?.begin() ?? null),
    move: (distance: number) => page.evaluate((d) => window.__xmatrixBackGesture?.move(d), distance),
    end: (back: boolean, speed: number) =>
      page.evaluate(([b, v]) => window.__xmatrixBackGesture?.end(b, v), [back, speed] as const),
  };
}

/** Where the conversation's sign, its timeline, the channel list and its composer stand on screen. */
function screenLayout(page: Page) {
  return page.evaluate(() => {
    const left = (selector: string) => {
      const element = document.querySelector(selector);
      return element instanceof HTMLElement && element.checkVisibility() ? Math.round(element.getBoundingClientRect().left) : null;
    };
    return {
      sign: left(".app-mobile-channel-detail-bar .app-mobile-back-sign"),
      timeline: left(".app-message-timeline"),
      list: left(".app-mobile-channel-list-pane"),
      composer: left("[data-testid='document-tail-trigger']"),
    };
  });
}

/** Where each part a swipe moves besides the lists stands, and how much of it shows. */
function swipedParts(page: Page) {
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>([
    ".app-mobile-channel-detail-bar :is(.app-mobile-back-sign > *, .app-mobile-voice-button, .app-mobile-share-button, .app-mobile-channel-more-button)",
    ".app-list-transition-target :is(.app-mobile-title > *, .app-mobile-search-icon)",
    "[data-testid='document-tail-trigger']",
    ".app-list-transition-controls :is(.app-mobile-create-fab, .app-mobile-tab-dock)",
  ].join(", "))).map((element) => {
    const { left, top } = element.getBoundingClientRect();
    return { part: element.className, left: Math.round(left), top: Math.round(top), opacity: getComputedStyle(element).opacity };
  }));
}

/** The iOS app with a conversation open over its channel list, where it stands, and its left-edge swipe. */
async function conversationToSwipe(page: Page) {
  await installNativeBridge(page, "ios");
  await openGeneralChannel(page);
  await screenChangeLanded(page);
  return { before: await screenLayout(page), gesture: backGesture(page) };
}

/** The same, with the swipe begun. */
async function swipeFromConversation(page: Page) {
  const conversation = await conversationToSwipe(page);
  expect(await conversation.gesture.begin()).toBe(true);
  return conversation;
}

test("the iOS app's edge swipe moves only the lists under a still bar, and lands on the channel list", async ({ page }) => {
  const { before, gesture } = await swipeFromConversation(page);
  await gesture.move(150);
  // The sign stays; the conversation (and its inline tail trigger) goes with the finger and
  // the channel list lies right beside it.
  expect(await screenLayout(page)).toEqual({ ...before, timeline: 150, composer: 150, list: 150 - page.viewportSize()!.width });

  await gesture.end(true, 900);
  await expectChannelListVisible(page);
  await expect(page).toHaveURL("/app/personal-sspaceperso/channels");
  await screenChangeLanded(page);
});

test("every part an edge swipe moves stays where the finger puts it", async ({ page }) => {
  const { gesture } = await swipeFromConversation(page);
  await gesture.move(150);
  const held = await swipedParts(page);
  expect(held.length).toBeGreaterThanOrEqual(6);
  // The finger rests: nothing catches up with it afterwards.
  await page.waitForTimeout(400);
  expect(await swipedParts(page)).toEqual(held);
  await gesture.end(false, 0);
  await screenChangeLanded(page);
});

test("an edge swipe let go short of Back leaves the conversation as it was", async ({ page }) => {
  const { before, gesture } = await swipeFromConversation(page);
  await gesture.move(60);
  await gesture.end(false, 0);
  await screenChangeLanded(page);
  await expect(page).toHaveURL(/\/channels\/general--channel-general$/);
  expect(await screenLayout(page)).toEqual(before);
});

test("a touch at the edge sets the swipe up unseen, and the swipe starts from it", async ({ page }) => {
  const { before, gesture } = await conversationToSwipe(page);
  await gesture.prepare();
  // Set up for a swipe that may not come: what is on screen has not moved, the
  // list waits wholly off it, and nothing is held from taps.
  const prepared = await screenLayout(page);
  expect(prepared).toMatchObject({ sign: before.sign, timeline: before.timeline, composer: before.composer });
  expect(prepared.list).toBe(-page.viewportSize()!.width);
  await expect(page.locator(".app-list-transition-shield")).toHaveCount(0);
  expect(await gesture.begin()).toBe(true);
  await gesture.move(120);
  expect(await screenLayout(page)).toMatchObject({ sign: before.sign, timeline: 120 });
  await gesture.end(false, 0);
  await screenChangeLanded(page);
  expect(await screenLayout(page)).toEqual(before);
});

test("a swipe that catches the conversation springing back carries on from where it is", async ({ page }) => {
  const { before, gesture } = await swipeFromConversation(page);
  await gesture.move(200);
  await gesture.end(false, 0);
  expect(await gesture.begin()).toBe(true);
  await gesture.move(0);
  const caught = (await screenLayout(page)).timeline!;
  expect(caught).toBeGreaterThan(0);
  expect(caught).toBeLessThanOrEqual(200);
  await gesture.move(40);
  expect((await screenLayout(page)).timeline).toBe(caught + 40);
  await gesture.end(false, 0);
  await screenChangeLanded(page);
  expect(await screenLayout(page)).toEqual(before);
});

test("a part of the push cancelled by its own component does not leave the change set up", async ({ page }) => {
  await openGeneralChannelList(page);
  await expect(generalChannelRow(page)).toBeVisible();
  await page.evaluate(() => {
    // The composer box restarts its own animations when its completion panel opens.
    document.addEventListener("click", () => requestAnimationFrame(() => {
      for (const part of document.querySelectorAll(".app-composer-shell > *")) {
        for (const animation of part.getAnimations()) animation.cancel();
      }
    }), { capture: true, once: true });
  });
  await generalChannelRow(page).tap();
  await expect(page).toHaveURL(/\/channels\/general--channel-general$/);
  await screenChangeLanded(page);
  // The next change still runs: Back slides the lists.
  const moves = await watchScreenMoves(page);
  await page.getByRole("button", { name: "Back to channels" }).tap();
  await expectChannelListVisible(page);
  expect(await moves()).toContain("list:back");
  await screenChangeLanded(page);
});

test("a connected conversation push builds its landing on the quiet frame and never pauses it", async ({ page }) => {
  let initialFocusSent = false;
  await routeHumanSocket(page, (frame, reply) => {
    if (frame.type !== "user_focus_channel") return;
    initialFocusSent = true;
    if (frame.channelId) reply({ type: "channel_history", channelId: frame.channelId,
      requestId: frame.requestId, messages: [], hasMore: false });
  });
  await installNativeBridge(page, "ios");
  await openGeneralChannelList(page);
  await expect(generalChannelRow(page)).toBeVisible();
  // The connected path stamps the history accept refs before navigation.
  // Witness the focus sent by human_connected before tapping the row.
  await expect.poll(() => initialFocusSent).toBe(true);
  await page.evaluate(() => {
    const probe = { paused: 0, landings: 0, positions: [] as number[] };
    let frames = 0;
    const sample = () => {
      const timeline = document.querySelector(".app-message-timeline");
      if (timeline) probe.positions.push(timeline.getBoundingClientRect().left);
      if (frames++ < 90) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    (window as typeof window & { __pushProbe?: typeof probe }).__pushProbe = probe;
    const pause = Animation.prototype.pause;
    Animation.prototype.pause = function (this: Animation) {
      // The drag's track is paused by design; a landing is a timed one.
      if (document.querySelector("[data-list-transition=forward]") && this.effect?.getTiming().fill === "forwards") probe.paused += 1;
      return pause.call(this);
    };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
      const options = args[1];
      if (document.querySelector("[data-list-transition=forward]") && typeof options === "object" && options?.easing === "linear"
        && options.fill === "forwards") probe.landings += 1;
      return animate.apply(this, args);
    };
  });
  await generalChannelRow(page).tap();
  await expect(page).toHaveURL(/\/channels\/general--channel-general$/);
  await screenChangeLanded(page);
  const probe = await page.evaluate(() => (window as typeof window & { __pushProbe?: { paused: number; landings: number; positions: number[] } }).__pushProbe!);
  // Only the drag track is paused; timed landings play when they are built.
  expect(probe).toMatchObject({ paused: 0 });
  expect(probe.landings).toBeGreaterThan(0);
  expect(probe.positions.some((left) => left > 0 && left < 390), "the connected push crosses the viewport").toBe(true);
  expect(await screenLayout(page)).toMatchObject({ timeline: 0 });
});

test("the page leaves an edge swipe to the app while a layer is open over the conversation", async ({ page }) => {
  await installNativeBridge(page, "ios");
  await openGeneralChannel(page);
  const { details } = await openChannelDetailsFrom(page, "More");
  expect(await backGesture(page).begin()).toBe(false);
  await expect(details).toBeVisible();
});

async function tapAgentsDockImmediate(page: Page) {
  return page.evaluate(() => {
    const track = document.querySelector<HTMLElement>(".app-mobile-dock-track")!;
    const plank = document.querySelector<HTMLElement>(".app-topbar.app-mobile-tab-root-bar :is(.app-mobile-space-trigger, .app-mobile-title)");
    const leftBefore = plank?.getBoundingClientRect().left ?? -1;
    const slotBefore = track.style.getPropertyValue("--app-mobile-dock-slot");
    document.querySelector<HTMLButtonElement>('nav[aria-label="Primary"] button[aria-label="Agents"]')?.click();
    const bar = document.querySelector(".app-mobile-tab-root-bar:not(.app-dock-tab-slide-outgoing, .app-dock-tab-slide-incoming)");
    const plankNow = document.querySelector<HTMLElement>(".app-topbar.app-mobile-tab-root-bar :is(.app-mobile-space-trigger, .app-mobile-title)");
    return {
      // Moving in the exact same task as the tap (0ms delay); top wood plank stays fixed and uncloned.
      track: track.getAnimations().length,
      slotBefore,
      slotNow: track.style.getPropertyValue("--app-mobile-dock-slot"),
      copies: document.querySelectorAll(".app-dock-tab-slide-incoming, .app-dock-tab-slide-outgoing").length,
      bars: bar?.getAnimations().length ?? 0,
      leftDelta: Math.abs((plankNow?.getBoundingClientRect().left ?? -999) - leftBefore),
    };
  });
}

test("all four dock tabs pre-mount in parallel and the first tap slides at once in sync with the dock", async ({ page }) => {
  await openGeneralChannelList(page);
  await expect(generalChannelRow(page)).toBeVisible();
  // Once startup settles, all four dock panes are mounted on the track in parallel.
  await expect.poll(() => page.evaluate(() => {
    const track = document.querySelector<HTMLElement>(".app-mobile-dock-track");
    if (!track) return 0;
    return Array.from(track.children).filter((pane) => Boolean(pane.firstElementChild)).length;
  })).toBe(4);
  const dock = page.getByRole("navigation", { name: "Primary" });
  const atTap = await tapAgentsDockImmediate(page);
  expect(atTap.track).toBeGreaterThan(0);
  expect(atTap.slotNow).toBe(atTap.slotBefore);
  expect(atTap.bars).toBe(0);
  expect(atTap.copies).toBe(0);
  expect(atTap.leftDelta).toBeLessThanOrEqual(1);
  // The dock marks Agents immediately from frame 0 while the slide is in flight.
  await expect(dock.getByRole("button", { name: "Agents" })).toHaveAttribute("aria-current", "page");
  // Once it lands, Agents has committed its route cleanly.
  await expect(page).toHaveURL(/\/status$/);
  await expect.poll(() => page.evaluate(() => ({
    mountedAfter: Boolean(document.querySelector(".app-mobile-dock-track")?.children[2]?.firstElementChild),
    slot: document.querySelector<HTMLElement>(".app-mobile-dock-track")?.style.getPropertyValue("--app-mobile-dock-slot"),
    track: document.querySelector(".app-mobile-dock-track")?.getAnimations().length ?? -1,
  }))).toEqual({ mountedAfter: true, slot: "2", track: 0 });
});

test("a tab already shown slides there at once while keeping the top wood plank fixed", async ({ page }) => {
  await openGeneralChannelList(page);
  await expect(generalChannelRow(page)).toBeVisible();
  const dock = page.getByRole("navigation", { name: "Primary" });
  // Status's screen goes on the track the first time it is shown.
  await dock.getByRole("button", { name: "Agents" }).click();
  await expect(dock.getByRole("button", { name: "Agents" })).toHaveAttribute("aria-current", "page");
  await screenChangeLanded(page);
  await dock.getByRole("button", { name: "Flow" }).click();
  await expect(generalChannelRow(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    document.querySelector(".app-mobile-dock-track")?.getAnimations().length ?? -1)).toBe(0);

  const atTap = await tapAgentsDockImmediate(page);
  expect(atTap.track).toBeGreaterThan(0);
  expect(atTap.slotNow).toBe(atTap.slotBefore);
  expect(atTap.copies).toBe(0);
  expect(atTap.bars).toBe(0);
  expect(atTap.leftDelta).toBeLessThanOrEqual(1);
  // The dock marks where the page is going from the start.
  await expect(dock.getByRole("button", { name: "Agents" })).toHaveAttribute("aria-current", "page");

  // Once it lands the shell is on Status, and nothing is left moving or copied.
  await expect(page).toHaveURL(/\/status$/);
  await expect.poll(() => page.evaluate(() => {
    const track = document.querySelector<HTMLElement>(".app-mobile-dock-track")!;
    return {
      slot: track.style.getPropertyValue("--app-mobile-dock-slot"),
      track: track.getAnimations().length,
      copies: document.querySelectorAll(".app-dock-tab-slide-incoming").length,
    };
  })).toEqual({ slot: "2", track: 0, copies: 0 });
});

test("switching tabs from a More child screen keeps the wood plank fixed while morphing its length and text", async ({ page }) => {
  await openMoreChildWorkspace(page);
  await expect(page.locator(".app-topbar .app-mobile-bar-title")).toHaveText("Activity");
  const morph = await page.evaluate(async () => {
    const beforeBoard = document.querySelector<HTMLElement>(".app-topbar .app-mobile-back-sign");
    const leftBefore = beforeBoard?.getBoundingClientRect().left ?? -1;
    document.querySelector<HTMLButtonElement>('nav[aria-label="Primary"] button[aria-label="Flow"]')?.click();
    let sawMorph = false;
    let barMoved = false;
    let maxLeftDelta = 0;
    for (let frame = 0; frame < 40; frame++) {
      await new Promise(requestAnimationFrame);
      const liveBar = document.querySelector<HTMLElement>(".app-topbar:not(.app-dock-tab-slide-outgoing)");
      const liveBoard = liveBar?.querySelector<HTMLElement>(":is(.app-mobile-back-sign, .app-mobile-space-trigger, .app-mobile-title)");
      if (liveBar && liveBar.getAnimations().length > 0) barMoved = true;
      if (liveBoard) {
        maxLeftDelta = Math.max(maxLeftDelta, Math.abs(liveBoard.getBoundingClientRect().left - leftBefore));
        if (liveBoard.getAnimations().length > 0) sawMorph = true;
      }
      if (sawMorph && !document.querySelector(".app-dock-tab-slide-outgoing")) break;
    }
    return { sawMorph, barMoved, maxLeftDelta };
  });
  expect(morph.barMoved).toBe(false);
  expect(morph.maxLeftDelta).toBeLessThanOrEqual(2);
  expect(morph.sawMorph).toBe(true);
  await expect(page.locator(".app-dock-tab-slide-outgoing")).toHaveCount(0);
  await expect(page.locator(".app-topbar .app-mobile-bar-title")).toHaveText("Personal");
});

test("a second tap while the page slides takes it on from where it is to the newer tab", async ({ page }) => {
  await openGeneralChannelList(page);
  await expect(generalChannelRow(page)).toBeVisible();
  const dock = page.getByRole("navigation", { name: "Primary" });
  for (const name of ["Agents", "More", "Flow"]) {
    await dock.getByRole("button", { name }).click();
    await expect(dock.getByRole("button", { name })).toHaveAttribute("aria-current", "page");
    await screenChangeLanded(page);
    await expect.poll(() => page.evaluate(() =>
      document.querySelector(".app-mobile-dock-track")?.getAnimations().length ?? -1)).toBe(0);
  }
  await page.evaluate(async () => {
    const tap = (name: string) => document.querySelector<HTMLButtonElement>(`nav[aria-label="Primary"] button[aria-label="${name}"]`)?.click();
    tap("Agents");
    await new Promise((resolve) => setTimeout(resolve, 120));
    tap("More");
  });
  await expect(page).toHaveURL(/\/more$/);
  await expect.poll(() => page.evaluate(() => ({
    slot: document.querySelector<HTMLElement>(".app-mobile-dock-track")?.style.getPropertyValue("--app-mobile-dock-slot"),
    copies: document.querySelectorAll(".app-dock-tab-slide-incoming").length,
  }))).toEqual({ slot: "3", copies: 0 });
  await expect(dock.getByRole("button", { name: "More" })).toHaveAttribute("aria-current", "page");
});

test("a conversation opened from a notification goes back to the channel list, not the conversation before it", async ({ page }) => {
  const ops = { ...E2E_CHANNEL, id: "channel-ops", name: "ops" };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, ops] });
  await page.goto("/app/personal-sspaceperso/channels");
  await generalChannelRow(page).tap();
  await expect(page).toHaveURL(/\/channels\/general--channel-general$/);

  // The app shells open a tapped notification by loading its conversation link.
  await page.goto("/app?channel=channel-ops");
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels\/ops--channel-ops$/);
  await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();

  // The edge swipe / system Back.
  await page.goBack();
  await expectChannelListVisible(page);

  await page.locator('[data-mobile-channel-row-id="channel-ops"]').tap();
  await expect(page).toHaveURL(/\/channels\/ops--channel-ops$/);
  await page.getByRole("button", { name: "Back to channels" }).tap();
  await expectChannelListVisible(page);
});

test("a notification tapped in a conversation replaces it in place, and Back goes to the channel list", async ({ page }) => {
  await openIOSChannelListWithOps(page);
  await generalChannelRow(page).tap();
  await expect(page).toHaveURL(/\/channels\/general--channel-general$/);
  await expect(page.locator("[data-list-transition]")).toHaveCount(0);
  const entries = await historyLength(page);

  // One conversation to another had the whole page slide in over the last, a stack.
  const moves = await watchScreenMoves(page);
  expect(await openAppLinkForTest(page, `${new URL(page.url()).origin}/app?channel=channel-ops`)).toBe(true);
  await expect(page).toHaveURL(/\/channels\/ops--channel-ops$/);
  await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();
  expect(await moves()).toEqual([]);

  // Back goes to the list, not to the conversation that was open before.
  await page.getByRole("button", { name: "Back to channels" }).tap();
  await expectChannelListVisible(page);
  expect(await moves()).not.toContain("view-transition");
  expect(await historyLength(page)).toBe(entries);
});

test("back from a conversation shows the channel list that was already painted", async ({ page }) => {
  const space = workingAgentsSpace(1, "mobile-decoration");
  await openGeneralChannelList(page, space.channels[0]);
  await expect(generalChannelRow(page)).toBeVisible();
  // Rebuilding the list on Back painted it empty for a frame while its rows measured.
  await generalChannelRow(page).evaluate((row) => {
    (window as typeof window & { __listRow?: Element }).__listRow = row;
  });

  await generalChannelRow(page).tap();
  const backToChannels = page.getByRole("button", { name: "Back to channels" });
  await expect(backToChannels).toBeVisible();
  await expect(page.locator(".app-mobile-channel-list-pane")).toBeHidden();
  // The painted list remains mounted behind the conversation.
  await expect(generalChannelRow(page)).toHaveCount(1);
  await backToChannels.tap();

  await expectChannelListVisible(page);
  await expect(generalChannelRow(page)).toBeVisible();
  expect(await generalChannelRow(page).evaluate((row) =>
    (window as typeof window & { __listRow?: Element }).__listRow === row)).toBe(true);
});

test("channel details keeps web back navigation above the material sheet", async ({ page }) => {
  await openGeneralChannel(page);
  const { details, channelUrl } = await openChannelDetailsFrom(page, "More");
  const backToChannel = details.getByRole("button", { name: "Back to channel" });
  await expect(backToChannel).toBeVisible();
  const layerOrder = await details.evaluate((dialog) => {
    const header = dialog.querySelector<HTMLElement>(".app-mobile-channel-details-header");
    const sheet = dialog.querySelector<HTMLElement>(".app-mobile-channel-details-sheet");
    if (!header || !sheet) throw new Error("channel details layers are missing");
    return {
      header: Number.parseInt(getComputedStyle(header).zIndex, 10),
      sheet: Number.parseInt(getComputedStyle(sheet).zIndex, 10),
    };
  });
  expect(layerOrder.header).toBeGreaterThan(layerOrder.sheet);

  await backToChannel.tap();
  await expectOverlayClosedOnChannel(page, details, channelUrl);
  await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();
});

test("Flow details list Space and GitHub sources together without a separate subscribe control", async ({ page }) => {
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [E2E_CHANNEL],
  });
  await fixtureJson(page, "flow-connections", "**/app-connections?channelId=channel-general", {
    connections: [{
      id: "space-personal:space",
      providerId: "space",
      status: "configured",
      channelState: {
        subscriptions: [{ kind: "repository", source: "space:flows", features: ["updates"] }],
      },
    }, {
      id: "github",
      providerId: "github",
      status: "configured",
      channelState: {
        subscriptions: [{ kind: "repository", source: "github:repo:team/project", features: ["issues"] }],
      },
    }],
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const { details } = await openChannelDetailsFrom(page, "More");
  await expect(details.getByText("team/project", { exact: true })).toBeVisible();
  await expect(details.getByRole("heading", { name: "Subscriptions" })).toHaveCount(1);
  await expect(details.getByText("space:flows", { exact: true })).toBeVisible();
  await expect(details.getByText("Updates", { exact: true })).toBeVisible();
  await expect(details.getByRole("button", { name: "Unsubscribe space:flows", exact: true })).toBeVisible();
  await expect(details.getByText("Issues", { exact: true })).toBeVisible();
  await expect(details.getByRole("button", { name: /^Subscribe/ })).toHaveCount(0);
});

test("channel details navigation matches the content cards on a phone", async ({ page }, testInfo) => {
  // Empty blocks are not drawn, so the channel carries a Summary to measure.
  await openGeneralChannel(page, { ...E2E_CHANNEL, summary: "Planning the paper composer." });
  const { details } = await openChannelDetailsFrom(page, "More");
  const header = details.locator(".app-mobile-channel-details-header");
  const plank = details.locator(".app-mobile-channel-details-sheet .app-detail-sheet").first();
  await expect(header).toHaveClass(/\bapp-paper-tile\b/);
  await expect(plank).toBeVisible();
  for (const card of [header, plank]) {
    await expect(card).toHaveCSS("border-top-left-radius", "10px");
    await expect(card).toHaveCSS("border-bottom-right-radius", "10px");
    await expect(card).not.toHaveCSS("background-image", /textures\/wood\./);
  }
  const headerBox = await header.boundingBox();
  const plankBox = await plank.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(plankBox).not.toBeNull();
  expect(headerBox!.x).toBe(16);
  expect(headerBox!.x).toBe(plankBox!.x);
  expect(headerBox!.width).toBe(plankBox!.width);
  expect(plankBox!.y - headerBox!.y - headerBox!.height).toBe(16);
  await expect(header.getByRole("button", { name: "Back to channel" })).toHaveCSS("width", "44px");
  const shot = testInfo.outputPath("mobile-channel-details-planks.png");
  await page.screenshot({ path: shot, fullPage: false });
  await testInfo.attach("mobile-channel-details-planks", { path: shot, contentType: "image/png" });
  // The overlay already applies the native safe area. The card's margin must
  // add only the paper gutter, rather than reserving the status bar twice.
  await details.evaluate((dialog) => (dialog as HTMLElement).style.setProperty("--app-safe-area-top", "59px"));
  await expect.poll(async () => (await header.boundingBox())?.y).toBe(75);
});

test("Android Back closes channel details before leaving the channel", async ({ page }) => {
  await installAndroidBackBridge(page);
  await openGeneralChannel(page);
  const { details, channelUrl } = await openChannelDetailsFrom(page, "More");
  await expect(details.getByRole("button", { name: "Back to channel" })).toBeVisible();

  expect(await dispatchAndroidBackForTest(page)).toBe(true);
  await expectOverlayClosedOnChannel(page, details, channelUrl);

  expect(await dispatchAndroidBackForTest(page)).toBe(true);
  await expectChannelListVisible(page);
});

test("Android Back dismisses a transient mobile sheet before workspace navigation", async ({ page }) => {
  await installAndroidBackBridge(page);
  const secondSpace = {
    ...E2E_SPACE,
    id: "space-second",
    name: "Second workspace",
  };
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE, secondSpace],
    channels: [E2E_CHANNEL],
  });
  await page.goto("/app/personal-sspaceperso/channels");

  const switcher = page.getByRole("button", { name: "Switch workspace" });
  await switcher.tap();
  const sheet = page.getByRole("dialog").filter({ hasText: "Switch workspace" });
  await expect(sheet).toBeVisible();
  const listUrl = page.url();

  expect(await dispatchAndroidBackForTest(page)).toBe(true);
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(listUrl);

  expect(await dispatchAndroidBackForTest(page)).toBe(false);
  await expect(page.locator(".app-mobile-channel-list-pane")).toBeVisible();
});

test("Android Back keeps the top overlay ahead of a rerendered page handler", async ({ page }) => {
  await installAndroidBackBridge(page);
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/settings");

  await page.getByRole("button", { name: "Search workspace" }).tap();
  const search = page.getByRole("dialog", { name: "Search workspace" });
  await expect(search).toBeVisible();

  // A route update underneath an open global overlay re-renders the workspace
  // navigation handler. Native listener registration order must not let that
  // parent jump ahead of the still-visible overlay.
  await page.evaluate(() => {
    window.history.pushState(null, "", "/app/personal-sspaceperso/more");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/more$/);
  await expect(search).toBeVisible();

  expect(await dispatchAndroidBackForTest(page)).toBe(true);
  await expect(search).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/more$/);
});

test("browser back from channel details returns to messages, not the list", async ({ page }) => {
  await openGeneralChannel(page);
  const { details, channelUrl } = await openChannelDetailsFrom(page, "More");

  await expectHistoryBackToMessages(page, details, channelUrl);

  await page.evaluate(() => window.history.back());
  await expectChannelListVisible(page);

  await generalChannelRow(page).tap();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels\/general--channel-general$/);
  await expect(page.getByRole("dialog", { name: "Channel details" })).toHaveCount(0);
});

test("browser back from Summary returns to messages, not the list", async ({ page }) => {
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, summary: "Sprint notes and remaining review items." }],
  });
  await page.goto("/app/personal-sspaceperso/channels");
  await generalChannelRow(page).tap();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels\/general--channel-general$/);
  const { details, channelUrl } = await openChannelDetailsFrom(page, "Open channel Summary");
  await expectHistoryBackToMessages(page, details, channelUrl);
});

test("closing channel details pops the overlay history entry", async ({ page }) => {
  await openGeneralChannel(page);
  const { details, channelUrl } = await openChannelDetailsFrom(page, "More");

  await details.getByRole("button", { name: "Back to channel", exact: true }).tap();
  await expectOverlayClosedOnChannel(page, details, channelUrl);

  await page.evaluate(() => window.history.back());
  await expectChannelListVisible(page);
});

test("swiping from a channel row scrolls the list without opening the channel", async ({ page }) => {
  const channels = Array.from({ length: 24 }, (_, index) => ({
    ...E2E_CHANNEL,
    id: `channel-${index}`,
    name: `channel-${index}`,
    updatedAt: new Date(Date.parse(E2E_CHANNEL.updatedAt) + index * 1000).toISOString(),
  }));
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels });
  await page.goto("/app/personal-sspaceperso/channels");

  const scrollViewport = page.locator(".app-mobile-channel-list-pane .app-material-scroll-viewport");
  const firstRow = page.locator(".app-mobile-chat-row").first();
  await expect(firstRow).toBeVisible();
  const channelListUrl = page.url();
  const box = await firstRow.boundingBox();
  if (!box) throw new Error("mobile channel row has no bounding box");

  const client = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  // Pipeline the gesture instead of awaiting each dispatch. CDP preserves send
  // order, but awaiting five round-trips makes the touch last as long as the
  // machine is slow: past MOBILE_CHANNEL_ACTION_LONG_PRESS_MS (420ms) the row
  // opens its action sheet before the first move — which cancels long press —
  // is ever delivered. Under parallel load that is exactly what happened.
  const gesture = [
    client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y: startY }],
    }),
    ...[30, 70, 110, 150].map((delta) =>
      client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: startY - delta }],
      })
    ),
    client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
  ];
  await Promise.all(gesture);

  await expect.poll(() => scrollViewport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(page).toHaveURL(channelListUrl);
  await expect(page.locator(".app-mobile-channel-list-pane")).toBeVisible();
  await expect(page.locator(".app-mobile-channel-actions-layer")).toHaveCount(0);
  expect(await page.evaluate(() => window.getSelection()?.toString() || "")).toBe("");
});

/* The tab dock floats over the list, so rows pass under it while you scroll —
   that is the point of a translucent bar. It only bites at the very end, where
   the last row stops inside the dock's footprint and there is no scroll left to
   move it clear. The fix is trailing scroll room on the sheet, not a reserved
   band on the pane: a list that already fits the screen must be untouched. */
test("the end of the channel list can be scrolled clear of the tab dock", async ({ page }) => {
  const channels = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      ...E2E_CHANNEL,
      id: `channel-${index}`,
      name: `channel-${index}`,
    }));

  const measure = () =>
    page.evaluate(() => {
      const pane = document.querySelector(".app-mobile-channel-list-pane")!;
      const viewport = pane.querySelector(".app-material-scroll-viewport") as HTMLElement;
      const dockTop = document.querySelector(".app-mobile-tab-dock")!.getBoundingClientRect().top;
      const overflowAtRest = viewport.scrollHeight - viewport.clientHeight;
      viewport.scrollTop = viewport.scrollHeight;
      const rows = [...pane.querySelectorAll(".app-mobile-chat-row")];
      const titles = [...pane.querySelectorAll(".app-mobile-chat-title")];
      const last = rows[rows.length - 1].getBoundingClientRect();
      const hit = document.elementFromPoint(last.left + last.width / 2, last.top + last.height / 2);
      return {
        overflowAtRest,
        dockTop,
        lastRowBottom: last.bottom,
        lastTitle: titles.at(-1)?.textContent?.trim() ?? "",
        tapLandsOnRow: Boolean(hit?.closest(".app-mobile-chat-row")),
      };
    });

  const many = channels(30);
  // Same activity, so the fixture's catalog order is the channel id. The phone
  // list virtualizes: only the rows near the viewport are mounted, so the DOM
  // count is not 30. Scroll until the last conversation is mounted, then
  // measure that row against the dock.
  const lastName = many.map((channel) => channel.name).sort((left, right) => left.localeCompare(right)).at(-1);
  if (!lastName) throw new Error("channel list fixture produced no name");
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: many });
  await page.goto("/app/personal-sspaceperso/channels");
  const viewport = page.locator(".app-mobile-channel-list-pane .app-material-scroll-viewport");
  await expect(viewport.locator(".app-mobile-chat-row").first()).toBeVisible();
  await expect.poll(async () => {
    await viewport.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    return (await viewport.locator(".app-mobile-chat-title").last().textContent())?.trim() ?? "";
  }).toBe(lastName);

  const long = await measure();
  expect(long.lastTitle).toBe(lastName);
  expect(long.lastRowBottom).toBeLessThanOrEqual(long.dockTop);
  expect(long.tapLandsOnRow).toBe(true);

  // A list that fits the screen must gain no scroll at all: the room belongs
  // to the sheet, and min-h-full absorbs it until there is something to scroll.
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: channels(3) });
  await page.goto("/app/personal-sspaceperso/channels");
  await expect(page.locator(".app-mobile-chat-row")).toHaveCount(3);
  expect((await measure()).overflowAtRest).toBe(0);
});

test("long pressing a mobile channel opens its actions side by side under the row without selecting text", async ({ page }, testInfo) => {
  const channels = [
    {
      ...E2E_CHANNEL,
      id: "root-actions",
      name: "root-actions",
      updatedAt: "2026-07-01T04:00:00.000Z",
    },
    {
      ...E2E_CHANNEL,
      id: "nested-actions",
      name: "nested-actions",
      updatedAt: "2026-07-01T03:00:00.000Z",
    },
  ];
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels });
  await page.goto("/app/personal-sspaceperso/channels");
  const row = page.locator('[data-mobile-channel-row-id="root-actions"]');
  await expect(row).toBeVisible();
  expect(await row.evaluate((element) => getComputedStyle(element).userSelect)).toBe("none");
  expect(await row.locator(".app-mobile-chat-title").evaluate((element) => ({
    userSelect: getComputedStyle(element).userSelect,
    webkitUserSelect: getComputedStyle(element).webkitUserSelect,
  }))).toEqual({
    userSelect: "none",
    webkitUserSelect: "none",
  });
  expect(await row.locator(".app-mobile-chat-title").evaluate((element) => {
    const selectStart = new Event("selectstart", { bubbles: true, cancelable: true });
    element.dispatchEvent(selectStart);
    return selectStart.defaultPrevented;
  })).toBe(true);

  const longPress = async () => {
    const box = await row.boundingBox();
    if (!box) throw new Error("mobile channel row has no bounding box");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.getByRole("toolbar", { name: "Channel actions for root-actions" })).toBeVisible();
    // Held, the row takes the paper a desktop row takes on hover.
    await expect(row).toHaveClass(/app-mobile-chat-row-active/);
    await row.locator(".app-mobile-chat-title").evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      window.getSelection()?.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    expect(await page.evaluate(() => window.getSelection()?.toString() || "")).toBe("");
    await page.mouse.up();
  };

  await longPress();
  const actions = page.getByRole("toolbar", { name: "Channel actions for root-actions" });
  await expect(row).toHaveClass(/app-mobile-chat-row-active/);
  await expect(actions.getByRole("button", { name: /Create sub-channel/ })).toHaveCount(0);
  const pin = actions.getByRole("button", { name: "Pin channel", exact: true });
  const copy = actions.getByRole("button", { name: "Copy channel link", exact: true });
  await expect(pin).toBeVisible();
  await expect(copy).toBeVisible();
  expect(await page.evaluate(() => window.getSelection()?.toString() || "")).toBe("");
  // The options sit side by side, directly under the pressed row, in the list:
  // no sheet, no backdrop, and the next row moves down to make room.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const rowBox = await row.boundingBox();
  const actionsBox = await actions.boundingBox();
  const pinBox = await pin.boundingBox();
  const copyBox = await copy.boundingBox();
  const nextRowBox = await page.locator('[data-mobile-channel-row-id="nested-actions"]').boundingBox();
  if (!rowBox || !actionsBox || !pinBox || !copyBox || !nextRowBox) throw new Error("channel actions are not laid out");
  expect(actionsBox.y).toBeGreaterThanOrEqual(rowBox.y + rowBox.height - 1);
  expect(actionsBox.y).toBeLessThan(rowBox.y + rowBox.height + 16);
  expect(Math.abs(pinBox.y - copyBox.y)).toBeLessThan(1);
  expect(copyBox.x).toBeGreaterThan(pinBox.x + pinBox.width - 1);
  expect(nextRowBox.y).toBeGreaterThanOrEqual(actionsBox.y + actionsBox.height);
  const actionsScreenshot = testInfo.outputPath("mobile-channel-long-press-actions.png");
  await page.screenshot({ path: actionsScreenshot, fullPage: false });
  testInfo.attachments.push({
    name: "mobile-channel-long-press-actions",
    path: actionsScreenshot,
    contentType: "image/png",
  });
  await page.keyboard.press("Escape");
  await expect(actions).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels$/);

  await longPress();
  await pin.click();
  await expect(actions).toHaveCount(0);
  await longPress();
  await expect(actions.getByRole("button", { name: "Unpin channel", exact: true })).toBeVisible();
  await actions.getByRole("button", { name: "Unpin channel", exact: true }).click();
  await expect(actions).toHaveCount(0);
  await expect(page.getByText("Pinned", { exact: true })).toHaveCount(0);
  await longPress();
  await expect(actions.getByRole("button", { name: "Pin channel", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
});

test("opening a mobile channel uses a compact app bar and a stable loading skeleton", async ({ page }, testInfo) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  /* Held open on purpose: the skeleton only exists while history is still in
     flight. `releaseFixture` below lets it land. */
  await fixtureRule(page, {
    id: SLOW_HISTORY_RULE,
    pattern: "**/api/xmatrix/channels/channel-general/history**",
    responder: {
      kind: "deferred",
      json: {
        messages: [{
          messageId: "general-message-1",
          channelId: E2E_CHANNEL.id,
          sequence: 1,
          from: E2E_USER_SENDER,
          body: "History arrived without shifting the channel shell.",
          sentAt: E2E_NOW,
        }],
        hasMore: false,
      },
    },
  });
  await page.goto("/app/personal-sspaceperso/channels");

  await page.locator('[data-mobile-channel-row-id="channel-general"]').tap();
  await expect
    .poll(async () => (await fixtureRequests(page, SLOW_HISTORY_RULE)).length)
    .toBeGreaterThan(0);
  await expect(page.locator(".app-message-timeline-skeleton")).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading messages" })).toBeVisible();
  const detailBar = page.locator(".app-mobile-channel-detail-bar");
  await expect(detailBar).toBeVisible();
  await expect(detailBar.getByText("general", { exact: true })).toBeVisible();
  // The title alone names the conversation; the Space stays on the list.
  await expect(detailBar.getByText("Personal", { exact: true })).toHaveCount(0);
  await expect(detailBar.locator('[aria-label="Channel breadcrumb"]')).toHaveCount(0);
  const detailBarMetrics = await detailBar.evaluate((element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      left: rect.left,
      radius: style.borderRadius,
      borderBottomWidth: style.borderBottomWidth,
    };
  });
  expect(detailBarMetrics.width).toBe(390);
  expect(detailBarMetrics.height).toBe(60);
  expect(detailBarMetrics.left).toBe(0);
  expect(detailBarMetrics.radius).toBe("0px");
  // The bar is a board, not a card: no hairline, the wood's own edge.
  expect(detailBarMetrics.borderBottomWidth).toBe("0px");
  for (const actionName of ["Back to channels", "Share", "More"]) {
    const box = await detailBar.getByRole("button", { name: actionName }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(40);
    expect(box?.height).toBeGreaterThanOrEqual(40);
  }
  await expect(detailBar.getByRole("button", { name: /Archive #/ })).toHaveCount(0);
  await expect(detailBar.getByRole("button", { name: "Search workspace" })).toHaveCount(0);
  await page.waitForTimeout(350);
  const loadingScreenshot = testInfo.outputPath("mobile-channel-detail-loading.png");
  await page.screenshot({ path: loadingScreenshot, fullPage: false });
  testInfo.attachments.push({
    name: "mobile-channel-detail-loading",
    path: loadingScreenshot,
    contentType: "image/png",
  });

  await releaseFixture(page, SLOW_HISTORY_RULE);
  await expect(page.locator(".app-message-timeline").getByText("History arrived without shifting the channel shell.")).toBeVisible();
  await expect(page.locator(".app-message-timeline-skeleton")).toHaveCount(0);

  await page.getByRole("button", { name: "Back to channels" }).tap();
  await expect(page.locator(".app-mobile-channel-list-pane")).toBeVisible();
});

test("More tab hosts overflow views and returns from Settings without a history loop", async ({ page }) => {
  await openMoreChildWorkspace(page);

  const moreTab = page.getByRole("button", { name: "More", exact: true });
  await moreTab.tap();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/more$/);
  await expect(moreTab).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: /^Settings/ }).tap();

  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/settings$/);
  await expect(moreTab).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "Back to More" }).tap();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/more$/);
  await expect(moreTab).toHaveAttribute("aria-current", "page");

  // The browser's Back from a More child is the same step.
  await page.getByRole("button", { name: /^Settings/ }).tap();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/settings$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/more$/);
  await expect(page.getByRole("button", { name: "Back to More" })).toHaveCount(0);
});

test("Agents lists registrations by runtime and opens one over the list on a phone", async ({ page }) => {
  const mine = {
    key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "machine-mobile", harness: "codex" },
    displayName: "mobile-actions-agent",
    ownerName: "E2E Tester",
    machineName: "Mobile test machine",
    version: 1,
    state: "enabled",
    models: [],
    routingReady: true,
    canManageOwnerGrant: true,
    canConfigureSpace: true,
    canRemoveFromSpace: true,
    live: {
      machine: { online: true, platform: "linux" },
      running: [{ instanceId: "instance-general", channelId: E2E_CHANNEL.id, channelInstanceId: "2", since: E2E_NOW }],
      quota: { remainingPercent: 14, observedAt: new Date(Date.now() - 30_000).toISOString(),
        expiresAt: new Date(Date.now() + 600_000).toISOString(), windows: [
          { label: "1w", usedPercent: 86, resetAt: new Date(Date.now() + 3 * 86_400_000).toISOString() },
          { label: "5h", usedPercent: 40, resetAt: new Date(Date.now() + 2.5 * 3_600_000).toISOString() },
        ] },
    },
  };
  const research = {
    ...mine,
    key: { ...mine.key, ownerUserId: "research-owner", machineId: "machine-research" },
    displayName: "research-agent",
    ownerName: "Research Owner",
    machineName: "Research Mac",
    canManageOwnerGrant: false,
    live: { machine: { online: false, lastSeenAt: "2026-01-01T00:00:00Z", platform: "macos" }, running: [] },
  };
  const catalog = (registrations: Array<Omit<typeof mine, "live"> & { live?: unknown }>) => ({
    registrations,
    capabilities: [...new Set(registrations.map((item) => item.key.harness))].sort().map((harness) => ({
      harness,
      models: [],
      locations: registrations.filter((item) => item.key.harness === harness),
    })),
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "my-agents-catalog", /\/api\/xmatrix\/spaces\/space-personal\/agent-registrations(?:\?quota=refresh)?$/,
    catalog([mine, research]));
  /* The Agents screen's retired `/roles` address, still opened by published
     native builds and bookmarks, lands on its canonical `/agents` address. */
  await page.goto("/app/personal-sspaceperso/roles");
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/agents$/);

  const row = (name: string) => page.locator(`[data-testid="agent-row"][aria-label*="${name}"]`);
  const detail = page.locator('.app-tool-detail:not([aria-label="More"])');
  const back = () => detail.getByRole("button", { name: "Agents" }).tap();
  /* An avatar cell carries its full accessible state and draws a strained quota bar under its face. */
  await expect(row("mobile-actions-agent")).toBeVisible();
  const usageGlance = row("mobile-actions-agent").getByTestId("agent-usage-glance");
  await expect(usageGlance).toBeVisible();
  await expect(usageGlance).toHaveAttribute("aria-label", /5-hour window: 40% used.*Weekly: 86% used/);
  await expect(usageGlance.locator("[data-tone=yellow]")).toHaveCount(1);
  await expect(row("research-agent").getByTestId("agent-usage-glance")).toHaveCount(0);
  /* Agents sit in the two-layer avatar matrix, with teammates grouped under their own heading. */
  const matrix = page.getByTestId("fleet-matrix");
  await expect(matrix.getByRole("heading", { name: "Teammates' machines" }).locator("xpath=following-sibling::section[1]"))
    .toHaveAccessibleName("Research Mac");
  await expect(matrix.getByRole("region", { name: "Mobile test machine" }).getByTestId("agent-row")).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("agents-list-phone.png") });
  await expect(row("mobile-actions-agent").locator("img")).toBeVisible();
  // Its one live process waits for a message: that is ready, not working.
  await expect(row("mobile-actions-agent")).toHaveAttribute("aria-label", /Ready/);
  await expect(row("research-agent")).toHaveAttribute("aria-label", /Offline · seen \d+d ago/);
  await expect(matrix.getByRole("region", { name: "Research Mac" }).getByTestId("agent-row")).toHaveCount(1);
  // A teammate's machine names its owner once, on the machine.
  await expect(matrix.getByRole("region", { name: "Research Mac" })).toContainText("Research Owner");
  await expect(row("research-agent")).toHaveAttribute("data-state", "offline");
  await expect(page.locator(".app-topbar")).toContainText(E2E_SPACE.name);
  await expect(page.locator(".app-mobile-create-fab")).toHaveCount(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(usageGlance).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("agents-list-desktop.png") });
  await page.setViewportSize({ width: 393, height: 852 });

  /* Roles are retired: the list holds only the Space's agents. */
  await expect(page.getByRole("region", { name: "Roles" })).toHaveCount(0);
  await expect(row("Discover")).toHaveCount(0);
  await expect(row("Role Studio")).toHaveCount(0);

  /* Tapping a tile opens its Bottom Sheet editor; full settings are one step deeper on the agent's page. */
  await row("research-agent").tap();
  const cellSheet = page.getByTestId("fleet-cell-editor").filter({ visible: true });
  await expect(cellSheet).toContainText("research-agent");
  await cellSheet.getByTestId("fleet-cell-open-agent").tap();
  await expect(detail.getByRole("region", { name: "Settings" }).getByLabel("Working mode")).toBeVisible();
  await expect(detail.getByRole("switch", { name: "Enabled: research-agent" })).toHaveAttribute("aria-checked", "true");
  await back();

  const grant = { state: "active", revision: 4, executionRevision: 4,
    limits: { workspaces: [], models: [], capabilities: [] } };
  await fixtureJson(page, "my-agents-query", /\/api\/xmatrix\/spaces\/space-personal\/agent-registrations\/query$/, {
    key: mine.key, displayName: mine.displayName, version: 1, canManageOwnerGrant: true, canConfigureSpace: true,
    canRemoveFromSpace: true, configuration: { workspaceReferences: [] },
    access: { grant, policy: { ...grant, state: "enabled" } },
  }, { method: "POST" });
  await fixtureRule(page, {
    id: "my-agents-command",
    pattern: /\/api\/xmatrix\/spaces\/space-personal\/agent-registrations\/commands$/,
    method: "POST",
    responder: { kind: "sequence", responses: [
      { status: 409, json: { code: "authorization_revision_conflict", error: "The agent changed since it was loaded" } },
      { json: { revision: 5, reused: false } },
    ] },
  });

  await row("mobile-actions-agent").tap();
  await page.getByTestId("fleet-cell-editor").filter({ visible: true }).getByTestId("fleet-cell-open-agent").tap();
  /* Its provider windows, soonest reset first, each with its countdown. */
  const usage = detail.getByRole("region", { name: "Usage" });
  await expect(usage.getByRole("meter")).toHaveCount(2);
  await expect(usage.getByRole("meter").first()).toHaveAccessibleName("5-hour window");
  await expect(usage.getByRole("meter").first()).toHaveAttribute("aria-valuenow", "40");
  await expect(usage).toContainText(/5-hour window\s*resets in 2h \d+m\s*40% used/);
  await expect(usage).toContainText(/Weekly\s*resets in [23]d \d+h\s*86% used/);
  await expect(usage).toContainText("checked just now");
  const running = detail.getByRole("region", { name: "In conversations · 1" });
  await expect(running).toContainText("mobile-actions-agent:2");
  await expect(running).toContainText("Waiting for a message");
  const agentUrl = page.url();
  await running.getByRole("button", { name: "#general" }).tap();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels\/general--channel-general$/);
  // A conversation goes Back to its own list, however it was reached.
  await page.goBack();
  await expectChannelListVisible(page);
  await page.goto(agentUrl);
  /* One switch turns it off in this Space at once, with no confirmation. */
  const enabled = detail.getByRole("switch", { name: "Enabled: mobile-actions-agent" });
  await expect(enabled).toHaveAttribute("aria-checked", "true");
  await enabled.tap();
  await expect(page.getByText("The agent changed since it was loaded")).toBeVisible();

  await fixtureJson(page, "my-agents-catalog-after-disable",
    /\/api\/xmatrix\/spaces\/space-personal\/agent-registrations(?:\?quota=refresh)?$/,
    catalog([{ ...mine, state: "disabled", routingReady: false }, research]));
  await enabled.tap();
  await expect(enabled).toHaveAttribute("aria-checked", "false");
  await expect(detail).toContainText("Disabled");
  await expect.poll(async () => (await fixtureRequestBodies(page, "my-agents-command")).at(-1)).toMatchObject({
    key: mine.key, action: "space-state", state: "disabled", expectedRevision: 4,
  });

});

test("Team starts with management actions instead of count-only summary cards", async ({ page }) => {
  const otherSpace = {
    ...E2E_SPACE,
    id: "space-team",
    name: "Lambda Labs",
  };
  await openWorkspaceWithStubs(page, { spaces: [otherSpace], channels: [] });
  await page.goto("/app/space-team/team");

  /* `.app-page-title` is display:none under md, so this page's only mobile
     title is the topbar label; the in-pane heading names the Space itself. */
  await expect(page.locator(".app-topbar")).toContainText("Team");
  // A phone lists Team's sections first; the Space's own opens over the list.
  await page.locator('[data-testid="tool-section-row"]').filter({ hasText: "Lambda Labs" }).tap();
  await expect(page).toHaveURL(/\/team\?space=space-team$/u);
  await expect(page.getByRole("heading", { name: "Lambda Labs", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create team" })).toHaveCount(0);
  await expect(page.locator(".app-metric-card")).toHaveCount(0);
  await expect(page.getByText("Managed by you", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Current workspace", { exact: true })).toHaveCount(0);
});

test("retired Analytics routes return to the More task hub", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/analytics");

  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/more$/);
  await expect(page.getByRole("button", { name: "More", exact: true })).toHaveAttribute(
    "aria-current",
    "page"
  );
});

test("phone shell skips desktop landmarks, rests dock track without will-change, hides covered pager with content-visibility, and pauses decorations when backgrounded", async ({ page }) => {
  const space = workingAgentsSpace(1, "mobile-thermal");
  const channels = [
    space.channels[0]!,
    ...Array.from({ length: 24 }, (_, index) => ({
      ...E2E_CHANNEL,
      id: `channel-pad-${index}`,
      name: `pad-${index}`,
      updatedAt: new Date(Date.parse(E2E_NOW) - (index + 1) * 60_000).toISOString(),
    })),
  ];
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels });
  await page.goto("/app/personal-sspaceperso/channels");
  await expect(generalChannelRow(page)).toBeVisible();

  // Desktop-only landmarks are not mounted on phone viewports.
  await expect(page.locator(".app-rail")).toHaveCount(0);
  await expect(page.locator(".app-sidebar")).toHaveCount(0);

  // At rest, the 400%-wide dock track does not hold a permanent compositor layer.
  await expect.poll(() => page.locator(".app-mobile-dock-track").evaluate((track) => getComputedStyle(track).willChange)).toBe("auto");

  // StatusPulse runs while visible, then pauses when the document is hidden.
  const pulse = page.locator('nav[aria-label="Primary"] .app-status-pulse');
  const runningPulseAnimations = () => pulse.evaluate((el) =>
    el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
  const setDocumentHidden = (hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await expect.poll(runningPulseAnimations).toBeGreaterThan(0);
  await setDocumentHidden(true);
  await expect.poll(runningPulseAnimations).toBe(0);
  await setDocumentHidden(false);
  await expect.poll(runningPulseAnimations).toBeGreaterThan(0);

  // Scroll the list, open a conversation, verify covered pager skips paint/compositing, and Back preserves scrollTop.
  await page.locator(".app-mobile-channel-list-pane .app-material-scroll-viewport").evaluate((vp) => {
    vp.scrollTop = 240;
  });
  await page.locator('[data-mobile-channel-row-id="channel-pad-5"]').tap();
  await expect(page.getByRole("button", { name: "Back to channels" })).toBeVisible();
  await expect(page.locator(".app-mobile-dock-pager")).toHaveCSS("content-visibility", "hidden");

  await page.getByRole("button", { name: "Back to channels" }).tap();
  await expectChannelListVisible(page);
  await expect.poll(() => page.locator(".app-mobile-channel-list-pane .app-material-scroll-viewport").evaluate((vp) => vp.scrollTop)).toBe(240);
});
