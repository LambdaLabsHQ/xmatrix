import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { expect, test } from "./fixtures";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { pageDocument } from "./page-document-fixture";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  fixtureJson,
  installWorkspaceStubs,
} from "./workspace-fixtures";

const LONG_DOC_BODY = [
  "# Design System",
  "",
  "## Intro",
  "",
  ...Array.from({ length: 18 }, (_, i) => `Unchanged intro paragraph ${i + 1} describing visual material principles.`),
  "",
  "## Lists",
  "",
  "Memory defaults to Recent flat list and opens vertical recent changes.",
  "",
  "## Mobile",
  "",
  "Phone Recent opens vertical change feed with one-tap Doc toggle.",
  "",
].join("\n");

const NOW_MS = Date.parse(E2E_NOW);
const ago = (minutes: number) => new Date(NOW_MS - minutes * 60_000).toISOString();

async function serveSinglePageWs(page: Parameters<Parameters<typeof test>[2]>[0]["page"], body: string) {
  const server = pageDocument(body);
  new awarenessProtocol.Awareness(server).setLocalState(null);
  await page.routeWebSocket(/\/ws\/pages\//u, async (socket) => {
    const self = {};
    const send = (data: Uint8Array) => socket.send(Buffer.from(data));
    send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, server)));

    const notice = encoding.createEncoder();
    encoding.writeVarUint(notice, 2);
    encoding.writeVarString(notice, JSON.stringify({ type: "session", headRevision: 5, canEdit: true }));
    send(encoding.toUint8Array(notice));

    socket.onMessage((raw) => {
      if (typeof raw === "string") return;
      const bytes = new Uint8Array(raw);
      if (!bytes.length) return;
      const decoder = decoding.createDecoder(bytes);
      const kind = decoding.readVarUint(decoder);
      if (kind !== 0) return;
      const reply = encoding.createEncoder();
      encoding.writeVarUint(reply, 0);
      syncProtocol.readSyncMessage(decoder, reply, server, self);
      if (encoding.length(reply) > 1) {
        send(encoding.toUint8Array(reply));
      }
    });
  });
}

for (const [device, context] of [
  ["desktop", E2E_DESKTOP_CONTEXT],
  ["mobile", E2E_MOBILE_CONTEXT],
] as const) {
  test.describe(`Memory Recent -> vertical recent changes (${device})`, () => {
    test.use(context);

    test("opens a vertical change feed from Recent, jumps into the edited section, paginates, and opens full doc from Tree or r1", async ({ page }) => {
      if (device === "desktop") {
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });

      const pages = [
        {
          pageId: "p-design",
          parentPageId: null,
          title: "Design System",
          position: "V",
          accessMode: "open",
          headRevision: 5,
          readRevision: 3,
          agentSuggestOnly: false,
          canEdit: true,
          updatedAt: ago(3),
          lastEditedAt: ago(3),
          lastEditedBy: [{ kind: "agent", id: "antigravity:1", label: "antigravity" }],
          publishedAt: null,
          governance: false,
          latestResult: {
            revision: 5,
            kind: "shipped",
            text: "Open Recent pages in vertical change list",
            block: { id: "lists", title: "Lists" },
            createdAt: ago(3),
          },
        },
        {
          pageId: "p-fresh-r1",
          parentPageId: null,
          title: "Fresh Draft",
          position: "W",
          accessMode: "open",
          headRevision: 1,
          readRevision: 1,
          agentSuggestOnly: false,
          canEdit: true,
          updatedAt: ago(15),
          lastEditedAt: ago(15),
          lastEditedBy: [{ kind: "user", id: "u-1", label: "Daniel" }],
          publishedAt: null,
          governance: false,
        },
      ];

      await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages });
      await fixtureJson(page, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, { pages: [] });
      await fixtureJson(page, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [], conversations: [] });
      await fixtureJson(page, "page-live", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/live$/u, {
        protocol: "xmatrix-page-v2.ticket",
        socketPath: "/ws/pages/space-personal/p-design",
        canEdit: true,
        headRevision: 5,
      });
      await fixtureJson(page, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
        pageId: "p-design",
        headRevision: 5,
        blocks: [],
      });
      await fixtureJson(page, "page-read-design", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\/read$/u, { revision: 3 });
      await fixtureJson(page, "page-read-r1", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-fresh-r1\/read$/u, { revision: 1 });
      await fixtureJson(page, "page-comments", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/comments(?:\?.*)?$/u, { comments: [] }, { method: "GET" });
      await fixtureJson(page, "page-doc-design", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design$/u, {
        page: {
          ...pages[0],
          body: LONG_DOC_BODY,
          revisionInfo: { revision: 5, kind: "edit", authors: pages[0]!.lastEditedBy, conversationIds: [], createdAt: ago(3) },
        },
      });
      await fixtureJson(page, "page-doc-r1", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-fresh-r1$/u, {
        page: {
          ...pages[1],
          body: "# Fresh Draft\n\nBrand new page.\n",
          revisionInfo: { revision: 1, kind: "edit", authors: pages[1]!.lastEditedBy, conversationIds: [], createdAt: ago(15) },
        },
      });
      await fixtureJson(page, "page-history", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\/history$/u, {
        revisions: [
          { revision: 5, kind: "edit", authors: [{ kind: "agent", id: "antigravity:1", label: "antigravity" }], conversationIds: [E2E_CHANNEL.id], basedOnRevision: 4, createdAt: ago(3) },
          { revision: 4, kind: "edit", authors: [{ kind: "user", id: "u-1", label: "Daniel" }], conversationIds: [], basedOnRevision: 3, createdAt: ago(12) },
          { revision: 3, kind: "edit", authors: [{ kind: "user", id: "u-1", label: "Daniel" }], conversationIds: [], basedOnRevision: 2, createdAt: ago(90) },
        ],
      });
      await fixtureJson(page, "page-doc-rev4", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\?revision=4$/u, {
        page: { ...pages[0], headRevision: 4, body: LONG_DOC_BODY.replace("opens vertical recent changes.", "opens full page.") },
      });
      await fixtureJson(page, "page-doc-rev5", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\?revision=5$/u, {
        page: { ...pages[0], headRevision: 5, body: LONG_DOC_BODY },
      });

      const firstBatch = {
        pageId: "p-design",
        headRevision: 5,
        hasMore: true,
        nextBeforeRevision: 3,
        entries: [
          {
            revision: 5,
            basedOnRevision: 4,
            kind: "edit",
            authors: [{ kind: "agent", id: "antigravity:1", label: "antigravity" }],
            conversationIds: [E2E_CHANNEL.id],
            createdAt: ago(3),
            result: { kind: "shipped", text: "Open Recent pages in vertical change list" },
            addedLines: 1,
            removedLines: 1,
            glimpses: [
              {
                blockId: "lists",
                section: "Lists",
                kind: "changed",
                segments: [
                  { text: "Memory defaults to Recent flat list and " },
                  { text: "opens full page.", change: "removed" },
                  { text: "opens vertical recent changes.", change: "added" },
                ],
              },
            ],
          },
          {
            revision: 4,
            basedOnRevision: 3,
            kind: "edit",
            authors: [{ kind: "user", id: "u-1", label: "Daniel" }],
            conversationIds: [],
            createdAt: ago(12),
            addedLines: 1,
            removedLines: 0,
            glimpses: [
              {
                blockId: "mobile",
                section: "Mobile",
                kind: "added",
                segments: [
                  { text: "Phone Recent opens vertical change feed with one-tap Doc toggle.", change: "added" },
                ],
              },
            ],
          },
          {
            revision: 3,
            basedOnRevision: 2,
            kind: "edit",
            authors: [{ kind: "user", id: "u-1", label: "Daniel" }],
            conversationIds: [],
            createdAt: ago(90),
            addedLines: 1,
            removedLines: 0,
            glimpses: [
              {
                blockId: "intro",
                section: "Intro",
                kind: "added",
                segments: [{ text: "Initial intro paragraph.", change: "added" }],
              },
            ],
          },
        ],
      };

      const secondBatch = {
        pageId: "p-design",
        headRevision: 5,
        hasMore: false,
        nextBeforeRevision: null,
        entries: [
          {
            revision: 2,
            basedOnRevision: 1,
            kind: "edit",
            authors: [{ kind: "user", id: "u-1", label: "Daniel" }],
            conversationIds: [],
            createdAt: ago(240),
            addedLines: 1,
            removedLines: 0,
            glimpses: [
              {
                blockId: "intro",
                section: "Intro",
                kind: "added",
                segments: [{ text: "Earlier baseline rule.", change: "added" }],
              },
            ],
          },
        ],
      };

      await fixtureJson(
        page,
        "page-recent-changes-1",
        /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\/recent-changes(?:\?(?!.*before=).*)?$/u,
        firstBatch,
      );
      await fixtureJson(
        page,
        "page-recent-changes-2",
        /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\/recent-changes\?.*before=3/u,
        secondBatch,
      );

      await serveSinglePageWs(page, LONG_DOC_BODY);
      await page.goto("/app", { waitUntil: "domcontentloaded" });

      const container = page.getByTestId(device === "mobile" ? "page-list" : "page-tree");
      if (device === "mobile") {
        await page.getByRole("button", { name: "Memory", exact: true }).first().click();
      }
      await expect(container).toHaveAttribute("data-memory-view", "recent");

      // Clicking a multi-revision page from Recent opens the real live document (NOT a replacement page),
      // auto-scrolls to the newest change, and overlays the in-document recent-changes navigator.
      await container.locator('.app-page-row[data-page-id="p-design"]').getByRole("button", { name: /Design System/u }).click();
      const editor = page.getByTestId("page-editor");
      await expect(editor).toBeVisible({ timeout: 20_000 });
      await expect(editor).toContainText("Memory defaults to Recent flat list");

      const bar = page.getByTestId("page-recent-changes-bar");
      await expect(bar).toBeVisible({ timeout: 20_000 });
      await expect(bar.getByTestId("page-recent-changes-counter")).toHaveText("1/3");
      await expect(bar).toContainText("Lists");

      // The real document auto-scrolled past the unchanged intro to the newest edited section.
      await expect.poll(async () => {
        const scroller = page.locator("article.app-page-article, article.app-mobile-page-article").first();
        return scroller.evaluate((el) => el.scrollTop);
      }).toBeGreaterThan(0);

      if (device === "desktop") {
        // Desktop wide viewport docks the Telegram-style vertical recent-changes list beside the live document.
        const feed = page.getByTestId("page-recent-changes");
        await expect(feed).toBeVisible();
        await expect(feed.getByTestId("page-recent-changes-unread").getByTestId("page-recent-change-item")).toHaveCount(2);
        await expect(feed.getByTestId("page-recent-changes-earlier-divider")).toBeVisible();
        await expect(feed.getByTestId("page-recent-changes-earlier").getByTestId("page-recent-change-item")).toHaveCount(1);
        await expect(feed).toContainText("Open Recent pages in vertical change list");
        await page.screenshot({ path: test.info().outputPath(`page-recent-changes-${device}.png`) });

        // Pagination loads earlier revisions in the docked vertical list while the live document stays visible.
        await feed.getByTestId("page-recent-changes-load-more").click();
        await expect(feed.getByTestId("page-recent-changes-earlier").getByTestId("page-recent-change-item")).toHaveCount(2);
        await expect(bar.getByTestId("page-recent-changes-counter")).toHaveText("1/4");

        // Stepping with ↓ advances through recent changes right inside the live document.
        await bar.getByTestId("page-recent-changes-next").click();
        await expect(bar.getByTestId("page-recent-changes-counter")).toHaveText("2/4");
        await expect(bar).toContainText("Mobile");

        // Clicking a section in the vertical list jumps the live document directly to that stop.
        await feed.locator('[data-testid="page-recent-change-section"][data-block-id="lists"]').click();
        await expect(bar.getByTestId("page-recent-changes-counter")).toHaveText("1/4");

        // Switching the right rail back to Details keeps the in-document stepper bar active.
        await feed.getByTestId("page-recent-changes-show-details").click();
        await expect(page.getByTestId("page-details-drawer")).toBeVisible();
        await expect(bar).toBeVisible();
        await expect(bar.getByTestId("page-recent-changes-bar-diff")).toContainText("opens vertical recent changes.");
      } else {
        // Mobile opens directly on the live document + compact 1-line bar with inline diff preview.
        await expect(page.getByTestId("page-recent-changes")).toHaveCount(0);
        await expect(bar.getByTestId("page-recent-changes-bar-diff")).toContainText("opens vertical recent changes.");
        await page.screenshot({ path: test.info().outputPath(`page-recent-changes-${device}.png`) });

        // Stepping with ↓ moves to the next change right inside the live document.
        await bar.getByTestId("page-recent-changes-next").click();
        await expect(bar.getByTestId("page-recent-changes-counter")).toHaveText("2/3");
        await expect(bar).toContainText("Mobile");

        // Tapping List opens the full-screen Telegram-style vertical list sheet; selecting a change jumps and closes it.
        await bar.getByTestId("page-recent-changes-list-toggle").click();
        const feed = page.getByTestId("page-recent-changes");
        await expect(feed).toBeVisible();
        await page.screenshot({ path: test.info().outputPath(`page-recent-changes-${device}-list.png`) });
        await feed.locator('[data-testid="page-recent-change-section"][data-block-id="lists"]').click();
        await expect(page.getByTestId("page-recent-changes")).toHaveCount(0);
        await expect(bar.getByTestId("page-recent-changes-counter")).toHaveText("1/3");
      }

      // Closing the bar leaves the clean live document untouched.
      await bar.getByTestId("page-recent-changes-close").click();
      await expect(page.getByTestId("page-recent-changes-bar")).toHaveCount(0);
      await expect(editor).toBeVisible();

      // Newly created r1 pages opened from Recent open the live document with no recent-changes bar.
      if (device === "mobile") {
        await page.getByRole("button", { name: "Back" }).first().click();
      }
      await container.locator('.app-page-row[data-page-id="p-fresh-r1"]').getByRole("button", { name: /Fresh Draft/u }).click();
      await expect(page.getByTestId("page-editor")).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId("page-recent-changes-bar")).toHaveCount(0);

      // Switching Memory sidebar to Tree opens multi-revision pages without auto-activating the recent-changes bar.
      if (device === "mobile") {
        await page.getByRole("button", { name: "Back" }).first().click();
      }
      await container.getByTestId("memory-view-toggle").click();
      await expect(container).toHaveAttribute("data-memory-view", "tree");
      await container.locator('.app-page-row[data-page-id="p-design"]').getByRole("button", { name: /Design System/u }).click();
      await expect(page.getByTestId("page-editor")).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId("page-recent-changes-bar")).toHaveCount(0);
    });
  });
}
