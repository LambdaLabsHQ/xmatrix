import { expect, test } from "@playwright/test";

const appStore = "https://apps.apple.com/app/id6766625147";
const googlePlay = "https://play.google.com/store/apps/details?id=sh.xmatrix.app";

const cases = [
  { name: "Windows", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", href: "/api/desktop/releases/stable/latest-x64.exe" },
  { name: "macOS", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", href: "/api/desktop/releases/stable/latest-arm64.dmg", architecture: "arm", other: "/api/desktop/releases/stable/latest-x64.dmg" },
  { name: "Intel macOS", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", href: "/api/desktop/releases/stable/latest-x64.dmg", architecture: "x86", other: "/api/desktop/releases/stable/latest-arm64.dmg" },
  { name: "macOS without client hints", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", href: "/api/desktop/releases/stable/latest-arm64.dmg", architecture: null, other: "/api/desktop/releases/stable/latest-x64.dmg" },
  { name: "Android", ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8)", href: googlePlay },
  { name: "iOS", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", href: appStore },
  { name: "iPadOS desktop mode", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", href: appStore, ipad: true },
  { name: "Linux", ua: "Mozilla/5.0 (X11; Linux x86_64)", href: "/api/desktop/releases/stable/latest-x64.AppImage" },
  { name: "unknown", ua: "UnknownBrowser", href: "/app" },
];

for (const scenario of cases) {
  test(`download recommendation for ${scenario.name}`, async ({ browser }) => {
    const context = await browser.newContext({ userAgent: scenario.ua });
    if (scenario.ipad) {
      await context.addInitScript(() => {
        Object.defineProperty(navigator, "platform", { value: "MacIntel" });
        Object.defineProperty(navigator, "maxTouchPoints", { value: 5 });
      });
    }
    if ("architecture" in scenario) {
      // The test browser's own client hints describe the CI host, not a Mac.
      await context.addInitScript((architecture) => {
        Object.defineProperty(navigator, "userAgentData", {
          value: architecture === null ? undefined : { getHighEntropyValues: async () => ({ architecture }) },
        });
      }, scenario.architecture);
    }
    const page = await context.newPage();
    await page.goto("/download");
    const recommendation = page.getByTestId("download-recommendation");
    await expect(recommendation.getByRole("link").first()).toHaveAttribute("href", scenario.href);
    if (scenario.other) {
      await expect(recommendation).toContainText(scenario.architecture === "x86" ? "Intel-based Macs" : "Apple Silicon");
      await expect(recommendation.getByRole("link", { name: scenario.architecture === "x86" ? "Apple Silicon Mac" : "Intel Mac" })).toHaveAttribute("href", scenario.other);
    }
    // The list under the recommendation carries every build of one channel,
    // whatever the device; the switch moves the whole list to the other one.
    const builds = (channel: "stable" | "dev", suffix: string) => ({
      [`macOS Apple Silicon${suffix}`]: `/api/desktop/releases/${channel}/latest-arm64.dmg`,
      [`macOS Intel${suffix}`]: `/api/desktop/releases/${channel}/latest-x64.dmg`,
      [`Windows Installer${suffix}`]: `/api/desktop/releases/${channel}/latest-x64.exe`,
      [`Linux AppImage${suffix}`]: `/api/desktop/releases/${channel}/latest-x64.AppImage`,
      [`Linux tar.gz${suffix}`]: `/api/desktop/releases/${channel}/latest-x64.tar.gz`,
      [`Android APK${suffix}`]: `/api/android/releases/${channel}/latest.apk`,
      // The stores carry Stable only: App Store stays in both lists, Google Play only in Stable's.
      ["iPhone & iPad App Store"]: appStore,
      ...(channel === "stable" ? { ["Android Google Play"]: googlePlay } : {}),
      [`macOS ZIP, Apple Silicon${suffix}`]: `/api/desktop/releases/${channel}/latest-arm64.zip`,
      [`macOS ZIP, Intel${suffix}`]: `/api/desktop/releases/${channel}/latest-x64.zip`,
      [`Desktop release notes${suffix}`]: `/releases?component=desktop&channel=${channel}`,
      [`Android release notes${suffix}`]: `/releases?component=android&channel=${channel}`,
      [`Web Open${suffix}`]: channel === "stable" ? "/app" : "https://beta.xmatrix.page/app",
    });
    const expectBuilds = async (channel: "stable" | "dev", suffix: string) => {
      for (const [name, href] of Object.entries(builds(channel, suffix))) {
        const link = page.getByRole("link", { name, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute("href", href);
      }
    };
    const channel = recommendation.getByRole("button", { name: "Release channel: Stable" });
    await expectBuilds("stable", "");
    await channel.click();
    await page.getByRole("menuitemradio", { name: /^Preview/ }).click();
    await expect(recommendation.getByRole("button", { name: "Release channel: Preview" })).toBeFocused();
    await expect(page).toHaveURL(/\?channel=preview/);
    await expectBuilds("dev", " preview");
    await expect(page.getByRole("link", { name: "Android Google Play", exact: true })).toHaveCount(0);
    // The main download is the same channel as the list.
    const preview = (href: string) => href === "/app" ? "https://beta.xmatrix.page/app"
      : href === googlePlay ? "/api/android/releases/dev/latest.apk"
      : href.replace("/stable/", "/dev/");
    await expect(recommendation.getByRole("link").first()).toHaveAttribute("href", preview(scenario.href));
    if (scenario.other) {
      await expect(recommendation.getByRole("link", { name: scenario.architecture === "x86" ? "Apple Silicon Mac" : "Intel Mac" })).toHaveAttribute("href", preview(scenario.other));
    }
    // One primary action on the page, and no sideways scrolling on a phone.
    await expect(page.locator(".download-page [data-material='wood-panel']")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
  });
}
