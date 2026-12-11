import { expect, test, type Locator } from "./fixtures";
import { E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_NOW, fixtureJson, fixtureRequestBodies, installPageTreeStubs } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

function band(row: Locator) {
  return row.evaluate((element) => {
    // Read the settled tone, not a frame of the hover transition.
    for (const animation of element.getAnimations()) animation.finish();
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const list = element.closest(".app-sidebar")!.getBoundingClientRect();
    return { background: style.backgroundColor, radius: style.borderRadius, inset: box.left - list.left };
  });
}

test("a page row highlights like a conversation row: a full-width paper band, no pill on its title", async ({ page }) => {
  await installPageTreeStubs(page, ["Relay", "Notes"]);

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  const chatRow = page.locator(".app-channel-row.app-channel-chat-row").first();
  await expect(chatRow).toBeVisible({ timeout: 30_000 });
  await chatRow.hover();
  const chat = await band(chatRow);
  expect(chat.background).not.toBe("rgba(0, 0, 0, 0)");

  const relay = page.locator(".app-page-row", { hasText: "Relay" });
  await relay.getByRole("button", { name: "Relay" }).click();
  await expect(relay).toHaveClass(/font-semibold/u);

  const notes = page.locator(".app-page-row", { hasText: "Notes" });
  const notesTitle = notes.getByRole("button", { name: "Notes" });
  await notesTitle.hover();
  await expect.poll(async () => (await band(notes)).background).toBe(chat.background);
  expect(await band(notes)).toEqual(chat);
  expect(await notesTitle.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.backgroundColor, style.boxShadow];
  })).toEqual(["rgba(0, 0, 0, 0)", "none"]);

  expect(await band(relay)).toEqual(chat);
});

test("page list titles match the unified desktop sidebar's compact inscription", async ({ page }) => {
  await installPageTreeStubs(page, ["Company"]);

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  const channelTitle = page.locator(".app-channel-row:visible span.truncate", { hasText: "general" });
  await expect(channelTitle).toBeVisible({ timeout: 30_000 });
  const channelSize = await channelTitle.evaluate((element) => getComputedStyle(element).fontSize);

  const pageTitle = page.locator(".app-page-row span.app-page-row-title", { hasText: "Company" });
  await expect(pageTitle).toBeVisible();
  const pageSize = await pageTitle.evaluate((element) => getComputedStyle(element).fontSize);

  expect(channelSize).toBe("13.6px");
  expect(pageSize).toBe("13.4px");
});

// The parser's unit tests cover syntax; this regression protects the Pages
// list actually using it, including the mobile list and its ellipsis layout.
for (const [device, context] of [["desktop", E2E_DESKTOP_CONTEXT], ["mobile", E2E_MOBILE_CONTEXT]] as const) {
  test.describe(device, () => {
    test.use(context);

    test("page summaries and discussion replies render inline rich text in one line", async ({ page }) => {
      await installPageTreeStubs(page, ["Summary", "Discussion"]);
      await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
        pages: ["Summary", "Discussion"].map((title, index) => ({
          pageId: `p-${title.toLowerCase()}`, parentPageId: null, title, position: String.fromCharCode(86 + index),
          accessMode: "open", headRevision: 1, agentSuggestOnly: false, canEdit: true, updatedAt: E2E_NOW,
          summary: { revision: 1, at: E2E_NOW, text: "**状态**：已上线。 *shared* `syntax` ~~old~~ [notes](https://example.test) "
            + "![image](https://example.test/image.png) <b>literal</b> " + "Long summary. ".repeat(30) },
        })),
      });
      await fixtureJson(page, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
        pages: [{ pageId: "p-discussion", agents: [], discussions: { open: 1, unread: 0,
          latest: { from: { kind: "user", label: "**Ada**" }, bodyPreview: "**Ship it** *Friday*?", sentAt: E2E_NOW } } }],
      });

      await page.goto("/app", { waitUntil: "domcontentloaded" });
      if (device === "mobile") {
        await page.getByRole("button", { name: "Memory", exact: true }).first().click();
      }
      const summary = page.locator('.app-page-row[data-page-id="p-summary"]:visible').locator(".app-list-row-meta");
      await expect(summary.locator("strong")).toHaveText("状态");
      await expect(summary.locator("em")).toHaveText("shared");
      await expect(summary.locator("code")).toHaveText("syntax");
      await expect(summary.locator("s")).toHaveText("old");
      await expect(summary).toContainText("notes image <b>literal</b>");
      await expect(summary.locator("a, img, b")).toHaveCount(0);
      const presentation = await summary.evaluate((element) => {
        const style = getComputedStyle(element);
        const strong = getComputedStyle(element.querySelector("strong")!);
        return { ellipsis: style.textOverflow, whiteSpace: style.whiteSpace,
          clipped: element.scrollWidth > element.clientWidth, height: element.getBoundingClientRect().height,
          bold: Number(strong.fontWeight) > Number(style.fontWeight) };
      });
      expect(presentation).toMatchObject({ ellipsis: "ellipsis", whiteSpace: "nowrap", clipped: true, bold: true });
      expect(presentation.height).toBeLessThanOrEqual(24);

      const discussionRow = page.locator('.app-page-row[data-page-id="p-discussion"]:visible');
      await expect(discussionRow.getByTestId("page-tree-discussions")).toContainText("1");
      const discussion = discussionRow.locator(".app-list-row-meta");
      await expect(discussion).toHaveText("**Ada**: Ship it Friday?");
      await expect(discussion.locator("strong")).toHaveText("Ship it");
      await expect(discussion.locator("em")).toHaveText("Friday");
    });

    test("memory defaults to Recent flat list ordered by latest change with smart outcomes and toggles to Tree", async ({ page }) => {
      await installPageTreeStubs(page, ["Root", "OldChild", "FreshChild"]);
      const nowMs = Date.parse(E2E_NOW);
      const ago = (minutes: number) => new Date(nowMs - minutes * 60_000).toISOString();
      await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
        pages: [
          {
            pageId: "p-root", parentPageId: null, title: "Lambda Labs", position: "V",
            accessMode: "open", headRevision: 2, agentSuggestOnly: false, canEdit: true,
            updatedAt: ago(1), // bumped by move, older content edit
            lastEditedAt: ago(180),
            lastEditedBy: [{ kind: "user", id: "u-1", label: "Daniel" }],
            publishedAt: null, governance: false, readRevision: 2,
            summary: { revision: 2, at: ago(180), text: "Company overview" },
          },
          {
            pageId: "p-old", parentPageId: "p-root", title: "Pricing", position: "V",
            accessMode: "open", headRevision: 4, agentSuggestOnly: false, canEdit: true,
            updatedAt: ago(45), lastEditedAt: ago(45),
            lastEditedBy: [{ kind: "agent", id: "claude:1", label: "claude" }],
            publishedAt: null, governance: false, readRevision: 4,
            latestResult: {
              revision: 4, kind: "decided", text: "Keep annual tier at $24/mo",
              block: { id: "tiers", title: "Tiers" }, createdAt: ago(45),
            },
          },
          {
            pageId: "p-fresh", parentPageId: "p-root", title: "Mobile UI", position: "W",
            accessMode: "open", headRevision: 6, agentSuggestOnly: false, canEdit: true,
            updatedAt: ago(5), lastEditedAt: ago(5),
            lastEditedBy: [{ kind: "agent", id: "codex:1", label: "codex" }],
            publishedAt: null, governance: false, readRevision: 5,
            latestResult: {
              revision: 6, kind: "shipped", text: "Unified header paper color",
              block: { id: "status", title: "Status" }, createdAt: ago(5),
            },
          },
        ],
      });

      await page.goto("/app", { waitUntil: "domcontentloaded" });
      const container = page.getByTestId(device === "mobile" ? "page-list" : "page-tree");
      if (device === "mobile") await page.getByRole("button", { name: "Memory", exact: true }).first().click();
      await expect(container).toHaveAttribute("data-memory-view", "recent");
      const toggle = container.getByTestId("memory-view-toggle");
      await expect(toggle).toHaveText("");
      await expect(toggle).toHaveAttribute("aria-label", "View as tree");
      await expect(toggle).toHaveAttribute("title", "View as tree");
      await expect(toggle).toHaveAttribute("data-next-mode", "tree");
      await expect(toggle.locator("svg")).toHaveCount(1);
      if (device === "desktop") {
        await toggle.hover();
        expect(await toggle.evaluate((element) => {
          for (const animation of element.getAnimations()) animation.finish();
          const style = getComputedStyle(element);
          return {
            borderWidth: style.borderTopWidth,
            boxShadow: style.boxShadow,
            backdropFilter: style.backdropFilter,
          };
        })).toEqual({ borderWidth: "0px", boxShadow: "none", backdropFilter: "none" });
      }

      // Flat recent order: newest content change first (ignoring move-only updatedAt on Lambda Labs).
      await expect(container.locator(".app-page-row .app-page-row-title")).toHaveText([
        "Mobile UI",
        "Pricing",
        "Lambda Labs",
      ]);

      // Smart second line surfaces the recorded change outcomes.
      const freshMeta = container.locator(".app-page-row", { hasText: "Mobile UI" }).locator(".app-list-row-meta");
      await expect(freshMeta).toContainText("Shipped");
      await expect(freshMeta).toContainText("Unified header paper color");
      const pricingMeta = container.locator(".app-page-row", { hasText: "Pricing" }).locator(".app-list-row-meta");
      await expect(pricingMeta).toContainText("Decided");
      await expect(pricingMeta).toContainText("Keep annual tier at $24/mo");
      await page.screenshot({ path: test.info().outputPath(`memory-${device}-recent.png`) });

      // Switching to Tree restores hierarchical order (root before children) and persists across reload.
      await toggle.click();
      await expect(container).toHaveAttribute("data-memory-view", "tree");
      await expect(toggle).toHaveText("");
      await expect(toggle).toHaveAttribute("aria-label", "View as recent list");
      await expect(toggle).toHaveAttribute("title", "View as recent list");
      await expect(toggle).toHaveAttribute("data-next-mode", "recent");
      await expect(container.locator(".app-page-row .app-page-row-title")).toHaveText([
        "Lambda Labs",
        "Pricing",
        "Mobile UI",
      ]);
      if (device === "desktop") {
        // Desktop Tree keeps compact 1-line outline rows.
        await expect(container.locator(".app-page-row .app-list-row-meta")).toHaveCount(0);
      }
      await page.screenshot({ path: test.info().outputPath(`memory-${device}-tree.png`) });

      await page.reload({ waitUntil: "domcontentloaded" });
      if (device === "mobile") {
        await page.getByRole("button", { name: "Memory", exact: true }).first().click();
      }
      await expect(container).toHaveAttribute("data-memory-view", "tree");
      await container.getByTestId("memory-view-toggle").click();
      await expect(container).toHaveAttribute("data-memory-view", "recent");
    });
  });
}

test("dragging a page onto the lower half of another places it immediately after that page in Tree view", async ({ page }) => {
  await installPageTreeStubs(page, ["Alpha", "Beta", "Gamma"]);
  await fixtureJson(page, "page-move", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-gamma$/u, {
    page: {
      pageId: "p-gamma", parentPageId: null, title: "Gamma", position: "VV", accessMode: "open", headRevision: 1,
      agentSuggestOnly: false, canEdit: true, updatedAt: E2E_NOW, publishedAt: null, governance: false,
    },
  }, { method: "PATCH" });

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.getByTestId("memory-view-toggle").click();
  await expect(page.getByTestId("page-tree")).toHaveAttribute("data-memory-view", "tree");
  const gamma = page.locator(".app-page-row", { hasText: "Gamma" }).getByRole("button", { name: "Gamma" });
  const alpha = page.locator(".app-page-row", { hasText: "Alpha" });
  await expect(gamma).toBeVisible({ timeout: 30_000 });
  const from = await gamma.boundingBox();
  const onto = await alpha.boundingBox();
  if (!from || !onto) throw new Error("page rows have no box");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height * 0.8, { steps: 12 });
  await expect(alpha).toHaveAttribute("data-page-drop", "below");
  expect(await alpha.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe("none");
  await page.mouse.up();

  await expect.poll(async () => fixtureRequestBodies(page, "page-move")).toEqual([
    { parentPageId: null, afterPageId: "p-alpha" },
  ]);
  await expect(page.locator(".app-page-row .app-page-row-title")).toHaveText(["Alpha", "Gamma", "Beta"]);
});
