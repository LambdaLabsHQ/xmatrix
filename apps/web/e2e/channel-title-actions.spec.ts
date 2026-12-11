import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_SPACE,
  installWorkspaceStubs,
} from "./workspace-fixtures";

const channelPath = "/app/personal-sspaceperso/channels/general-cchannelgen";

test.describe("desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("the channel glyph switches visibility and the actions sit as icons after the name", async ({ page }) => {
    const closed = { ...E2E_CHANNEL, mode: "closed" };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await fixtureJson(
      page,
      "channel-sharing",
      "**/api/xmatrix/channels/channel-general/sharing",
      { sharing: { mode: "open", published: false, guests: [], agentSuggestOnly: false } },
    );
    await fixtureJson(
      page,
      "visibility-patch",
      "**/api/xmatrix/channels/channel-general",
      { channel: closed },
      { method: "PATCH" }
    );
    await page.goto(channelPath, { waitUntil: "domcontentloaded" });

    const header = page.locator(".app-panel-header");
    await expect(header.getByText("general", { exact: true })).toBeVisible();
    await expect(header.getByText("Public", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Actions for #general" })).toHaveCount(0);
    await expect(header.getByRole("button", { name: "Copy channel link" })).toHaveCount(0);
    await expect(header.getByRole("button", { name: "Share", exact: true })).toHaveCount(1);
    await expect(header.getByRole("button", { name: "Channel details" })).toHaveCount(0);
    await expect(header.getByRole("button", { name: /Move #general/u })).toHaveCount(0);

    // Clicking the single right-side Share button opens the unified FlowShareDialog with Copy link + external sharing.
    await header.getByTestId("channel-share-button").click();
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
    await page.keyboard.press("Escape");

    // In-place confirmation works without blocking window.confirm (required for iOS WKWebView).
    await page.evaluate(() => { window.confirm = () => false; });
    await header.getByRole("button", { name: "Make #general private" }).click();
    await expect(header.getByTestId("channel-visibility-confirm")).toBeVisible();
    await header.getByRole("button", { name: "Confirm private" }).click();
    await expect.poll(() => fixtureRequestBodies(page, "visibility-patch")).toEqual([{ mode: "closed" }]);
    await expect(header.getByRole("button", { name: "Make #general public" })).toBeVisible();
    await expect(header.getByText("Private", { exact: true })).toHaveCount(0);

    // Clicking the channel title itself opens in-place rename with a Lock glyph on a private channel.
    await header.getByText("general", { exact: true }).click();
    const nameInput = header.getByRole("textbox", { name: "Channel name" });
    await expect(nameInput).toBeVisible();
    await expect(nameInput).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nameInput).toHaveCount(0);
  });

  test("paper header and sidebar controls highlight with flat color blocks on hover (no shadow or blur)", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await page.goto(channelPath, { waitUntil: "domcontentloaded" });

    const header = page.locator(".app-panel-header");
    await expect(header.getByRole("button", { name: "Channel details" })).toHaveCount(0);

    const targets = [
      header.getByTestId("codex-voice-button"),
      header.getByTestId("channel-share-button"),
      header.getByRole("button", { name: "Delete #general…" }),
      page.locator(".app-sidebar .app-space-switcher-trigger"),
    ];
    for (const target of targets) {
      await expect(target).toBeVisible();
      await target.hover();
      const styles = await target.evaluate((el) => {
        const s = getComputedStyle(el);
        const visibleShadow = s.boxShadow !== "none" && s.boxShadow.split(/,(?![^(]*\))/).some((layer) => {
          const trimmed = layer.trim();
          return trimmed.length > 0 && !trimmed.startsWith("rgba(0, 0, 0, 0)");
        });
        return { visibleShadow, boxShadow: s.boxShadow, backdropFilter: s.backdropFilter, backgroundColor: s.backgroundColor };
      });
      expect(styles.visibleShadow, styles.boxShadow).toBe(false);
      expect(styles.backdropFilter).toBe("none");
      expect(styles.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    }
  });

  test("members who cannot change visibility still read it from the glyph", async ({ page }) => {
    const space = {
      ...E2E_SPACE,
      members: [{ ...E2E_SPACE.members[0], role: "member" }],
    };
    const channel = { ...E2E_CHANNEL, createdBy: "someone-else" };
    await installWorkspaceStubs(page, { spaces: [space], channels: [channel] });
    await page.goto(channelPath, { waitUntil: "domcontentloaded" });

    const header = page.locator(".app-panel-header");
    await expect(header.getByLabel("#general is public")).toBeVisible();
    await expect(header.getByRole("button", { name: /Make #general/u })).toHaveCount(0);
  });
});

test.describe("mobile", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("the channel title does not show a visibility badge", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await page.goto(channelPath, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Choose visibility for #general" })).toHaveCount(0);
    await expect(page.locator(".app-mobile-bar-title")).toHaveText("general");
    await expect(page.locator(".app-topbar").getByText("Public", { exact: true })).toHaveCount(0);
  });
});
