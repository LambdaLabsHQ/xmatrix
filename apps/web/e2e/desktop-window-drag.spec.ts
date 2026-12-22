import { expect, test } from './fixtures';
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, openGeneralChannelWithHistory } from './workspace-fixtures';

test.use(E2E_DESKTOP_CONTEXT);

for (const platform of ['darwin', 'win32']) {
  test(`${platform} leaves the rail draggable around its interactive controls`, async ({ page }) => {
    await openGeneralChannelWithHistory(page, E2E_CHANNEL, []);
    const rail = page.locator('.app-rail');
    const settings = rail.getByRole('button', { name: 'Settings', exact: true });
    await expect(settings).toBeVisible();
    await page.evaluate((platform) => { document.documentElement.dataset.desktopPlatform = platform; }, platform);

    // Chromium dispatches page clicks even where Electron would move the window.
    // Check the actual drag regions that the native shell consumes, too.
    await expect(rail).toHaveCSS('-webkit-app-region', 'drag');
    const blocked = await rail.getByRole('button').evaluateAll((buttons) => buttons
      .filter((button) => getComputedStyle(button).getPropertyValue('-webkit-app-region') !== 'no-drag')
      .map((button) => button.getAttribute('aria-label')));
    expect(blocked).toEqual([]);
    await expect(page.locator('.app-sidebar .app-space-switcher-trigger')).toHaveCSS('-webkit-app-region', 'no-drag');

    await settings.hover();
    expect(await settings.evaluate((button) => button.matches(':hover'))).toBe(true);
    await settings.click();
    await expect(page).toHaveURL(/\/settings\b/);
  });
}
