import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_SPACE, installPageTreeStubs, openWorkspaceWithStubs }
  from "./workspace-fixtures";

/* In the unified desktop sidebar, New flow is the single creation entry in the
   Flow header. Memory grows automatically from Flows, with no manual New memory
   or New sub-page buttons. Nothing floats over what is open. */

test.use(E2E_DESKTOP_CONTEXT);

for (const platform of ["win32", "darwin"]) {
  test(`Ctrl/⌘+N opens New flow inside the Electron desktop shell on ${platform}`, async ({ page }) => {
    await page.addInitScript(platform => {
      const desktop = { client: "desktop", platform, version: "5.1.7" };
      Object.assign(window, { xmatrixDesktop: {
        ...desktop,
        getContext: async () => desktop,
        setBadge: async () => undefined,
        setTitle: async () => undefined,
      } });
    }, platform);
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    const create = page.locator(".app-sidebar .app-list-create");
    await expect(create).toHaveAttribute("title", /^New flow \((⌘N|Ctrl\+N)\)$/u);
    const unconsumed = await page.evaluate(mac => window.dispatchEvent(new KeyboardEvent("keydown", {
      key: "n", ctrlKey: !mac, metaKey: mac, bubbles: true, cancelable: true,
    })), platform === "darwin");
    expect(unconsumed).toBe(false);
    await expect(page.getByTestId("new-conversation")).toBeVisible();
    await expect(page.getByTestId("new-conversation").getByLabel("What should happen")).toBeFocused();
  });
}

test("the Space header only switches workspaces and New flow stays in the Flow header", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });

  const space = page.locator(".app-sidebar-space-header");
  await expect(space.getByRole("button")).toHaveCount(1);
  await expect(space.getByRole("button")).toHaveAccessibleName(E2E_SPACE.name);
  const flowHeader = page.getByTestId("flow-section-header");
  const create = flowHeader.getByRole("button", { name: "New flow" });
  await expect(create).toBeVisible();
  await expect(create).toHaveAttribute("title", /^New flow \((⌘N|Ctrl\+N)\)$/u);
  // The phone's + stays a phone control, and nothing floats over the conversation.
  await expect(page.locator(".app-mobile-create-fab")).toBeHidden();
  await expect(page.locator(".app-main .app-list-create")).toHaveCount(0);

  // Unified sidebar shows full-bleed Flow band above flat Flow rows and Memory band below.
  const memoryHeader = page.getByTestId("memory-section-header");
  await expect(flowHeader).toContainText("Flow");
  await expect(memoryHeader).toContainText("Memory");
  const row = page.locator(".app-sidebar .app-channel-row").first();
  const [createBox, flowHeaderBox, rowBox] = await Promise.all([
    create.boundingBox(),
    flowHeader.boundingBox(),
    row.boundingBox(),
  ]);
  expect(createBox && flowHeaderBox && rowBox).toBeTruthy();
  expect(createBox!.y).toBeGreaterThanOrEqual(flowHeaderBox!.y);
  expect(createBox!.y + createBox!.height).toBeLessThanOrEqual(flowHeaderBox!.y + flowHeaderBox!.height);
  expect(createBox!.width).toBeLessThanOrEqual(flowHeaderBox!.height);
  const rightInset = flowHeaderBox!.x + flowHeaderBox!.width - createBox!.x - createBox!.width;
  expect(rightInset).toBeGreaterThanOrEqual(0);
  expect(rightInset).toBeLessThanOrEqual(18);
  expect(rowBox!.y).toBeGreaterThanOrEqual(flowHeaderBox!.y + flowHeaderBox!.height);
  const paint = await create.evaluate((button) => {
    const style = getComputedStyle(button);
    return { backdrop: style.backdropFilter, image: style.backgroundImage };
  });
  expect(paint).toEqual({ backdrop: "none", image: "none" });

  await create.click();
  await expect(page.getByTestId("new-conversation")).toBeVisible();
  await expect(create).toHaveClass(/app-list-create-active/u);
});

test("Memory exposes no manual creation buttons and Ctrl+N in Memory view opens the unified New flow canvas", async ({ page }) => {
  await installPageTreeStubs(page, ["Home"]);
  await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/pages`, { waitUntil: "domcontentloaded" });
  await page.locator(".app-sidebar").getByText("Home", { exact: true }).click();
  await expect(page.locator(".app-page-article")).toBeVisible();

  await expect(page.getByTestId("memory-section-header").getByRole("button", { name: "New memory" })).toHaveCount(0);
  await expect(page.locator(".app-main .app-list-create")).toHaveCount(0);
  const overview = page.locator(".app-sidebar").getByTestId("page-overview-entry");
  const row = page.locator(".app-sidebar .app-page-row").first();
  await expect(overview).toBeVisible();
  await expect(row).toBeVisible();
  await expect(row.getByRole("button", { name: "New sub-page" })).toHaveCount(0);

  // Ctrl+N anywhere (including while reading Memory) opens the single unified New flow draft.
  await page.keyboard.press("Control+n");
  await expect(page.getByTestId("new-conversation")).toBeVisible();
  await expect(page.getByTestId("new-conversation").getByLabel("What should happen")).toBeFocused();
  await expect(page.getByTestId("draft-channel-attach")).toBeVisible();
  await expect(page.getByTestId("draft-flow-title")).toHaveText("New flow");
});

test("Agents is a matrix with no + of its own: an agent is added on its machine", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL],
    registrations: [{ key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness: "codex" },
      displayName: "codex", machineName: "My Mac", models: [] }] });
  await page.locator(".app-rail").getByRole("button", { name: "Agents", exact: true }).click();

  const matrix = page.getByTestId("fleet-matrix");
  await expect(matrix.getByRole("row", { name: "My Mac" }).getByTestId("agent-row")).toBeVisible();
  await expect(page.locator(".app-list-create")).toHaveCount(0);
});
