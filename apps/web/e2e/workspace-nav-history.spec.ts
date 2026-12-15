import { expect, test } from "./fixtures";
import { fixtureJson } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_SPACE,
  installWorkspaceStubs,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const NOW = "2026-12-15T20:00:00.000Z";
const FLOW_TWO = {
  ...E2E_CHANNEL,
  id: "20000000-0000-4000-8000-000000000002",
  name: "release-train",
  updatedAt: NOW,
};
const PAGE_A = {
  pageId: "11111111-1111-4111-8111-111111111111",
  parentPageId: null,
  title: "Architecture",
  position: "V",
  accessMode: "open",
  headRevision: 2,
  agentSuggestOnly: false,
  canEdit: true,
  updatedAt: NOW,
};
const PAGE_B = {
  pageId: "22222222-2222-4222-8222-222222222222",
  parentPageId: PAGE_A.pageId,
  title: "Navigation Spec",
  position: "V",
  accessMode: "open",
  headRevision: 2,
  agentSuggestOnly: false,
  canEdit: true,
  updatedAt: NOW,
};

test("desktop viewing stack navigates back, forward, and via history menu across Flow, Memory, and Settings", async ({ page }) => {
  const pages = [PAGE_A, PAGE_B];
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, FLOW_TWO] });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages });
  await fixtureJson(page, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
    pageId: PAGE_A.pageId, headRevision: 2, blocks: [],
  });
  await fixtureJson(page, "page-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/read$/u, { revision: 2 });
  await fixtureJson(page, "page-comments", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/comments(?:\?.*)?$/u, { comments: [] });
  await fixtureJson(page, "page-recent-changes", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/recent-changes(?:\?.*)?$/u, {
    pageId: PAGE_A.pageId, headRevision: 2, entries: [], hasMore: false, nextBeforeRevision: null,
  });
  const longBody = (title: string) =>
    `# ${title}\n\n${Array.from({ length: 45 }, (_, i) => `## Section ${i + 1}\n\nParagraph ${i + 1} for ${title} scrolling verification.\n`).join("\n")}`;
  for (const entry of pages) {
    await fixtureJson(page, `page-doc-${entry.pageId}`,
      new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${entry.pageId}$`, "u"),
      {
        page: {
          ...entry,
          body: longBody(entry.title),
          revisionInfo: { revision: 2, kind: "edit", authors: [], conversationIds: [], createdAt: NOW },
        },
      });
  }

  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });

  const backButton = page.getByTestId("workspace-nav-back");
  const forwardButton = page.getByTestId("workspace-nav-forward");
  await expect(backButton).toBeVisible();
  await expect(forwardButton).toBeVisible();
  await expect(backButton).toBeDisabled();
  await expect(forwardButton).toBeDisabled();

  // Navigate: Flow 1 -> Memory Page A -> Memory Page B -> Settings.
  await page.locator(".app-sidebar").getByText(PAGE_A.title, { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`page=${PAGE_A.pageId}`, "u"));
  await expect(page.getByTestId("page-header-title")).toHaveText(PAGE_A.title);
  await expect(backButton).toBeEnabled();
  await expect(backButton).toHaveAttribute("aria-label", "Back to general");
  await expect(forwardButton).toBeDisabled();

  // Scroll down inside Memory Page A so Back restores reading position like VS Code.
  const pageScroller = page.locator(".app-main .app-page-article").first();
  await expect.poll(async () => pageScroller.evaluate((el) => el.scrollHeight > el.clientHeight + 400)).toBe(true);
  await pageScroller.evaluate((el) => { el.scrollTop = 360; });

  await page.locator(".app-sidebar").getByText(PAGE_B.title, { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`page=${PAGE_B.pageId}`, "u"));
  await expect(page.getByTestId("page-header-title")).toHaveText(PAGE_B.title);
  await expect(backButton).toHaveAttribute("aria-label", `Back to ${PAGE_A.title}`);

  await page.locator(".app-rail").getByRole("button", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings/u);
  await expect(backButton).toBeVisible();
  await expect(backButton).toBeEnabled();
  await expect(backButton).toHaveAttribute("aria-label", `Back to ${PAGE_B.title}`);

  // Step back via button and keyboard shortcut: Settings -> Page B -> Page A (restoring scrollTop).
  await backButton.click();
  await expect(page).toHaveURL(new RegExp(`page=${PAGE_B.pageId}`, "u"));
  await expect(forwardButton).toBeEnabled();
  await expect(forwardButton).toHaveAttribute("aria-label", "Forward to Settings");

  await page.keyboard.press("Alt+ArrowLeft");
  await expect(page).toHaveURL(new RegExp(`page=${PAGE_A.pageId}`, "u"));
  await expect(forwardButton).toHaveAttribute("aria-label", `Forward to ${PAGE_B.title}`);
  await expect.poll(async () => pageScroller.evaluate((el) => el.scrollTop)).toBeGreaterThanOrEqual(300);

  // Step forward via keyboard shortcut: Page A -> Page B.
  await page.keyboard.press("Alt+ArrowRight");
  await expect(page).toHaveURL(new RegExp(`page=${PAGE_B.pageId}`, "u"));

  // Right-click Back opens the viewing stack menu and jumps straight to Flow 1.
  await backButton.click({ button: "right" });
  const menu = page.getByTestId("workspace-nav-history-menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByTestId("workspace-nav-history-item")).toHaveText([PAGE_A.title, "general"]);
  await menu.getByRole("menuitem", { name: "general" }).click();
  await expect(page).toHaveURL(new RegExp(`/channels/.*${E2E_CHANNEL.name}`, "u"));
  await expect(backButton).toBeDisabled();
  await expect(forwardButton).toBeEnabled();

  // Opening a new Flow truncates the forward stack.
  await page.locator(".app-sidebar").getByText(FLOW_TWO.name, { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/channels/.*${FLOW_TWO.name}`, "u"));
  await expect(backButton).toBeEnabled();
  await expect(forwardButton).toBeDisabled();
});
