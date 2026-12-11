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

test("unified desktop Memory rows align left and right with Flow rows and omit active agent avatars", async ({ page }) => {
  await installPageTreeStubs(page, ["DesignSpec", "DiscussionDoc"]);
  const nowMs = Date.parse(E2E_NOW);
  const ago = (minutes: number) => new Date(nowMs - minutes * 60_000).toISOString();
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [
      {
        pageId: "p-spec", parentPageId: null, title: "DesignSpec", position: "V",
        accessMode: "open", headRevision: 5, readRevision: 4, agentSuggestOnly: false, canEdit: true,
        updatedAt: ago(5), lastEditedAt: ago(5),
        lastEditedBy: [{ kind: "agent", id: "codex:1", label: "codex" }],
        publishedAt: null, governance: false,
        latestResult: {
          revision: 5, kind: "decided", text: "Align Flow and Memory columns on 38px axis",
          block: { id: "list", title: "List" }, createdAt: ago(5),
        },
        summary: { revision: 5, at: ago(5), text: "Current design rules" },
      },
      {
        pageId: "p-disc", parentPageId: null, title: "DiscussionDoc", position: "W",
        accessMode: "open", headRevision: 3, readRevision: 3, agentSuggestOnly: false, canEdit: true,
        updatedAt: ago(15), lastEditedAt: ago(15),
        publishedAt: null, governance: false,
        summary: { revision: 3, at: ago(15), text: "Standing summary text" },
      },
    ],
  });
  await fixtureJson(page, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
    pages: [
      {
        pageId: "p-spec",
        agents: [{
          instanceId: "i-ag", name: "antigravity:2", status: "busy",
          conversationId: "c-1", activity: "editing", blockId: "list", section: "List",
        }],
        discussions: { open: 0, unread: 0, latest: null },
      },
      {
        pageId: "p-disc",
        agents: [{
          instanceId: "i-codex", name: "codex:4", status: "idle",
          conversationId: "c-2", activity: "viewing", blockId: "",
        }],
        discussions: {
          open: 2, unread: 0,
          latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Check right alignment", sentAt: ago(10) },
        },
      },
    ],
  });

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  const flowRow = page.locator(".app-channel-row.app-channel-chat-row:visible").first();
  const specRow = page.locator('.app-page-row[data-page-id="p-spec"]:visible');
  const discRow = page.locator('.app-page-row[data-page-id="p-disc"]:visible');
  await expect(flowRow).toBeVisible({ timeout: 30_000 });
  await expect(specRow).toBeVisible();
  await expect(discRow).toBeVisible();

  // Zero active-agent avatars or editing/reading text in Memory rows.
  const memoryPane = page.getByTestId("page-tree");
  await expect(memoryPane.getByTestId("page-tree-agents")).toHaveCount(0);
  await expect(memoryPane).not.toContainText("editing");
  await expect(memoryPane).not.toContainText("reading");
  await expect(specRow.locator(".app-list-row-meta")).toHaveText("Current design rules");
  await expect(specRow.locator(".app-list-row-meta")).not.toContainText("Decided");
  await expect(discRow.locator(".app-list-row-meta")).toContainText("Daniel: Check right alignment");

  // Left and right pixel alignment across Flow rows, Memory Recent rows (with and without discussions), and header controls.
  const [flowTitleBox, flowMetaBox, flowTimeBox, specTitleBox, specMetaBox, specTimeBox, discTimeBox, dotBox, memoryIconBox, toggleIconBox] = await Promise.all([
    flowRow.locator(".app-channel-row-name").boundingBox(),
    flowRow.locator(".app-channel-row-preview").boundingBox(),
    flowRow.locator(".app-channel-row-title-line > span").last().boundingBox(),
    specRow.locator(".app-page-row-title").boundingBox(),
    specRow.locator(".app-list-row-meta").boundingBox(),
    specRow.getByTestId("memory-row-time").boundingBox(),
    discRow.getByTestId("memory-row-time").boundingBox(),
    specRow.getByTestId("memory-updated-dot").boundingBox(),
    page.getByTestId("memory-section-header").locator("svg").first().boundingBox(),
    memoryPane.getByTestId("memory-view-toggle").locator("svg").boundingBox(),
  ]);
  expect(flowTitleBox).not.toBeNull();
  expect(flowMetaBox).not.toBeNull();
  expect(flowTimeBox).not.toBeNull();
  expect(specTitleBox).not.toBeNull();
  expect(specMetaBox).not.toBeNull();
  expect(specTimeBox).not.toBeNull();
  expect(discTimeBox).not.toBeNull();
  expect(dotBox).not.toBeNull();
  expect(memoryIconBox).not.toBeNull();
  expect(toggleIconBox).not.toBeNull();

  // Left text edge of Memory Recent matches Flow rows pixel-for-pixel.
  expect(specTitleBox!.x).toBeCloseTo(flowTitleBox!.x, 0);
  expect(specMetaBox!.x).toBeCloseTo(flowMetaBox!.x, 0);
  // Unread brass dot sits in the left gutter centered under the Memory header icon (not next to timestamp).
  expect(dotBox!.x + dotBox!.width / 2).toBeCloseTo(memoryIconBox!.x + memoryIconBox!.width / 2, 0);
  expect(dotBox!.x + dotBox!.width).toBeLessThan(specTitleBox!.x);
  // Right edge of timestamps aligns across Flow, Memory without discussions, Memory with discussions, and toggle icon.
  expect(specTimeBox!.x + specTimeBox!.width).toBeCloseTo(flowTimeBox!.x + flowTimeBox!.width, 0);
  expect(discTimeBox!.x + discTimeBox!.width).toBeCloseTo(flowTimeBox!.x + flowTimeBox!.width, 0);
  expect(toggleIconBox!.x + toggleIconBox!.width).toBeCloseTo(flowTimeBox!.x + flowTimeBox!.width, 0);

  // Switching to Tree mode keeps root titles on the exact same left axis as Flow rows.
  await page.screenshot({ path: test.info().outputPath("unified-desktop-alignment-recent.png") });
  await memoryPane.getByTestId("memory-view-toggle").click();
  const treeTitleBox = await page.locator('.app-page-row[data-page-id="p-spec"]:visible .app-page-row-title').boundingBox();
  expect(treeTitleBox).not.toBeNull();
  expect(treeTitleBox!.x).toBeCloseTo(flowTitleBox!.x, 0);
  await page.screenshot({ path: test.info().outputPath("unified-desktop-alignment-tree.png") });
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

      // Second line surfaces natural AI text without rigid Shipped/Decided template prefixes.
      const freshMeta = container.locator(".app-page-row", { hasText: "Mobile UI" }).locator(".app-list-row-meta");
      await expect(freshMeta).toHaveText("Unified header paper color");
      await expect(freshMeta).not.toContainText("Shipped");
      const pricingMeta = container.locator(".app-page-row", { hasText: "Pricing" }).locator(".app-list-row-meta");
      await expect(pricingMeta).toHaveText("Keep annual tier at $24/mo");
      await expect(pricingMeta).not.toContainText("Decided");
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
