import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { fixtureJson } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_SPACE, openWorkspaceWithStubs } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

/** A computed style read mid-transition is an in-between value: wait for the element's motion to end. */
async function settled(locator: Locator): Promise<void> {
  await expect.poll(() => locator.evaluate((element) => element.getAnimations().length)).toBe(0);
}

test("expanded desktop workspace switcher is one glass panel floating over the list", async ({ page }) => {
  const otherSpace = {
    ...E2E_SPACE,
    id: "space-team",
    name: "Lambda Labs",
  };
  const teamChannel = {
    ...E2E_CHANNEL,
    spaceId: otherSpace.id,
  };

  await openWorkspaceWithStubs(page, { spaces: [otherSpace, E2E_SPACE], channels: [teamChannel] });

  /* At rest the header is the name and the chevron at the row's end, with
     no glass of its own. */
  const trigger = page.locator(".xmatrix-app-shell:not([aria-busy]) .app-space-switcher-trigger");
  await expect(trigger).not.toContainText("LL");
  await expect(trigger).not.toContainText(/\b(Pro|Free)\b/u);
  await expect(page.locator(".app-space-switcher-rename")).toHaveCount(0);
  const rest = await trigger.evaluate((element) => {
    const chevron = element.querySelector(".app-space-switcher-chevron")!.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return { chevronGap: box.right - chevron.right, backdrop: style.backdropFilter, shadow: style.boxShadow };
  });
  expect(rest.chevronGap).toBeLessThanOrEqual(16);
  expect(rest.backdrop).toBe("none");
  expect(rest.shadow).toBe("none");

  // Opening floats the panel over the list; the list does not move.
  const list = page.locator(".app-sidebar-pane-body");
  const listTop = (await list.boundingBox())!.y;
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const menu = page.locator(".app-space-switcher-menu");
  await expect(menu).toBeVisible();
  expect((await list.boundingBox())!.y).toBe(listTop);

  /* The expanded shell carries the shared liquid glass recipe — the
     composer's fill, lens and rim — and nothing more but a floating
     surface's drop shadow. Comparing it against a live probe of the generic
     glass class stays true when that recipe is retuned: a private recipe on
     the shell (an extra rim, a top edge highlight, caustic gradients, its own
     backdrop filter) makes one of these reads differ. */
  const shell = page.locator(".app-space-switcher-shell-open");
  await expect(shell).toBeVisible();
  // The glass fades in while the panel grows.
  await settled(shell);
  const material = await shell.evaluate((element) => {
    const read = (node: Element) => {
      const own = getComputedStyle(node);
      const caustics = getComputedStyle(node, "::before");
      return {
        boxShadow: own.boxShadow,
        backdropFilter: own.backdropFilter,
        backgroundColor: own.backgroundColor,
        causticImage: caustics.backgroundImage,
      };
    };

    const probe = document.createElement("div");
    probe.className = "app-liquid-glass-fill";
    element.parentElement?.appendChild(probe);
    const sharedRecipe = read(probe);
    probe.remove();

    return { shell: read(element), sharedRecipe };
  });
  const { boxShadow: shellShadow, ...shellGlass } = material.shell;
  const { boxShadow: sharedShadow, ...sharedGlass } = material.sharedRecipe;
  expect(shellGlass).toEqual(sharedGlass);
  // Same rim, and a heavier shadow than the composer's lift.
  const rim = sharedShadow.split(/,(?![^(]*\))/u).filter((layer) => layer.includes("inset"));
  for (const layer of rim) expect(shellShadow).toContain(layer.trim());
  expect(shellShadow).toContain("0px 14px 36px -8px");

  // Nothing inside the panel is a second pane of glass but the action discs,
  // even under the pointer.
  await trigger.hover();
  for (const inner of [trigger, menu, page.getByRole("button", { name: "Manage", exact: true })]) {
    expect(await inner.evaluate((element) => getComputedStyle(element).backdropFilter)).toBe("none");
  }

  /* A Space is one row: its avatar in the Space's own ink, its name, its
     member count; under the pointer the row takes a flat inset highlight. */
  const row = page.locator(".app-space-switcher-option", { hasText: "Personal" });
  await row.hover();
  await settled(row);
  const paint = await row.evaluate((element) => {
    const shellNode = element.closest(".app-space-switcher-shell-open")!;
    const avatar = element.querySelector(".app-space-avatar")!;
    const style = getComputedStyle(element);
    const rowBox = element.getBoundingClientRect();
    const shellBox = shellNode.getBoundingClientRect();
    return {
      background: style.backgroundColor,
      backdrop: style.backdropFilter,
      shadow: style.boxShadow,
      avatarInk: getComputedStyle(avatar).color,
      avatarFill: getComputedStyle(avatar).backgroundColor,
      inside: rowBox.left >= shellBox.left && rowBox.right <= shellBox.right,
    };
  });
  expect(paint.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(paint.backdrop).toBe("none");
  expect(paint.shadow).toBe("none");
  expect(paint.avatarInk).not.toBe(paint.avatarFill);
  expect(paint.inside).toBe(true);
  await expect(row).toContainText("1 member");
  await expect(page.locator(".app-space-switcher-option[aria-selected='true']")).toContainText("Lambda Labs");

  // Renaming starts from the panel, not from a pencil on the header.
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Workspace name" })).toHaveValue("Lambda Labs");
});

/** Team, opened from the switcher while you are in "Lambda Labs" and also belong to another workspace. */
async function openTeam(page: Page) {
  const otherSpace = { ...E2E_SPACE, id: "space-team", name: "Lambda Labs" };
  await openWorkspaceWithStubs(page, {
    spaces: [otherSpace, E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, spaceId: otherSpace.id }],
  });
  await page.locator(".app-space-switcher-trigger").click();
  await page.getByRole("button", { name: "Manage", exact: true }).click();
}

test("Team lists every workspace and tags the one you are in", async ({ page }) => {
  await openTeam(page);

  await expect(page).toHaveURL(/\/team$/);
  const rows = page.locator('[data-testid="tool-section-row"]');
  const current = rows.filter({ hasText: "Lambda Labs" });
  const personal = rows.filter({ hasText: E2E_SPACE.name });
  await expect(current).toContainText("Current");
  await expect(personal).toBeVisible();
  await expect(personal).not.toContainText("Current");
  await expect(rows.filter({ hasText: "All workspaces" })).toHaveCount(0);

  // The Space you are in is managed beside the list.
  const view = page.locator(".app-tool-detail");
  await expect(view.getByRole("heading", { level: 2, name: "Lambda Labs" })).toBeVisible();

  // On the paper a framed panel or field is never an island or a capsule.
  const radii = await view.locator(".border, textarea, input:not([type=checkbox]):not([type=radio])").evaluateAll((elements) =>
    elements
      .filter((element) => element.getBoundingClientRect().height > 0)
      .map((element) => parseFloat(getComputedStyle(element).borderTopLeftRadius))
  );
  expect(radii.length).toBeGreaterThan(0);
  expect(Math.max(...radii)).toBeLessThanOrEqual(8);

  // Another Space offers to switch to it.
  await personal.click();
  await expect(page).toHaveURL(/\/team\?space=space-personal$/u);
  await expect(view.getByRole("heading", { level: 2, name: E2E_SPACE.name })).toBeVisible();
  await expect(view.getByRole("button", { name: `Open ${E2E_SPACE.name}` })).toBeVisible();

  // A new workspace is the list's +, its first row, not one of the workspaces.
  await expect(rows.filter({ hasText: "New workspace" })).toBeHidden();
  const create = page.locator(".app-tool-list .app-list-create", { hasText: "New workspace" });
  // Ctrl/⌘+N does not make a workspace, so this + shows no shortcut.
  await expect(create.locator(".app-list-create-shortcut")).toHaveCount(0);
  await expect(create).toHaveAttribute("title", "New workspace");
  await create.click();
  await expect(view.getByRole("textbox", { name: "New workspace name" })).toBeVisible();
});

test("a workspace the plan refuses shows an actionable ErrorSlip beside the form and never leaks into the 52px sidebar header", async ({ page }) => {
  await openTeam(page);
  const message = "Upgrade an existing Space to Pro or delete one to create another Free Space";
  await fixtureJson(page, "space-create-refused", /\/api\/xmatrix\/spaces$/u,
    { error: message, code: "free_space_limit", retryable: false }, { status: 402, method: "POST" });

  await page.locator(".app-tool-list .app-list-create", { hasText: "New workspace" }).click();
  const view = page.locator(".app-tool-detail");
  const name = view.getByRole("textbox", { name: "New workspace name" });
  await name.fill("Third team");
  await view.getByRole("button", { name: "Create", exact: true }).click();

  const slip = view.getByTestId("space-create-error");
  await expect(slip).toBeVisible();
  await expect(slip).toHaveAttribute("role", "alert");
  await expect(slip).toContainText(`Couldn't create the Space. ${message}.`);
  await expect(name).toHaveValue("Third team");

  // Flat 10px warm-paper slip: borderless, shadowless, no glass blur.
  const slipStyle = await slip.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      borderTopWidth: cs.borderTopWidth,
      boxShadow: cs.boxShadow,
      backdropFilter: cs.backdropFilter,
      radius: cs.borderTopLeftRadius,
    };
  });
  expect(slipStyle.borderTopWidth).toBe("0px");
  expect(slipStyle.boxShadow).toBe("none");
  expect(slipStyle.backdropFilter).toBe("none");
  expect(slipStyle.radius).toBe("10px");

  // Offers an actionable upgrade path directly to Billing.
  const upgradeBtn = slip.getByRole("button", { name: "Upgrade to Pro" });
  await expect(upgradeBtn).toBeVisible();

  // Navigating back to Workspace must never leak the creation error into the sidebar header.
  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(page.locator(".app-sidebar-space-header")).toBeVisible();
  await expect(page.locator(".app-sidebar-space-header")).not.toContainText("Couldn't create the Space");
  await expect(page.getByTestId("sidebar-space-error")).toHaveCount(0);

  // Returning to Team -> New workspace also starts clean (no stale error from earlier).
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.locator(".app-tool-list .app-list-create", { hasText: "New workspace" }).click();
  await expect(page.getByTestId("space-create-error")).toHaveCount(0);
});

test("a Space rename error renders below the 52px sidebar header as a full-width dismissible ErrorSlip", async ({ page }) => {
  const otherSpace = { ...E2E_SPACE, id: "space-team", name: "Lambda Labs" };
  await openWorkspaceWithStubs(page, {
    spaces: [otherSpace, E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, spaceId: otherSpace.id }],
  });
  await fixtureJson(page, "space-rename-failed", /\/api\/xmatrix\/spaces\/space-team$/u,
    { error: "Only workspace owners can rename this Space", code: "rename_denied", retryable: false },
    { status: 403, method: "PATCH" });

  await page.locator(".app-space-switcher-trigger").click();
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Workspace name" });
  await input.fill("Renamed Labs");
  await input.press("Enter");

  const header = page.locator(".app-sidebar-space-header");
  const errorWrap = page.getByTestId("sidebar-space-error");
  const slip = errorWrap.locator("[data-error-slip]");
  await expect(slip).toBeVisible();
  await expect(slip).toHaveAttribute("role", "alert");
  await expect(slip).toContainText("Couldn't rename the Space. Only workspace owners can rename this Space.");
  await expect(header).not.toContainText("Couldn't rename the Space");

  const [headerBox, slipBox] = await Promise.all([header.boundingBox(), slip.boundingBox()]);
  expect(headerBox).not.toBeNull();
  expect(slipBox).not.toBeNull();
  expect(headerBox!.height).toBeLessThanOrEqual(56);
  expect(slipBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);
  expect(slipBox!.width).toBeGreaterThanOrEqual(headerBox!.width - 32);

  await slip.getByRole("button", { name: "Dismiss error" }).click();
  await expect(errorWrap).toHaveCount(0);
});
