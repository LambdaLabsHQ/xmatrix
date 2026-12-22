import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { expect, test, type Page } from "./fixtures";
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
import { fixtureRequestRecords } from "./in-page-api-fixtures";

const INTRO_PARAGRAPHS = Array.from(
  { length: 16 },
  (_, i) => `Unchanged intro paragraph ${i + 1} describing visual material principles on warm paper.`,
);

const BASELINE_DOC_BODY = [
  "# Design System",
  "",
  "## Intro",
  "",
  ...INTRO_PARAGRAPHS,
  "",
  "## Lists",
  "",
  "Memory defaults to Recent flat list and opens full page.",
  "",
  "## Mobile",
  "",
  "Phone Recent opens the live document cleanly.",
  "",
  "Legacy right-sidebar diff list has been removed.",
  "",
].join("\n");

const LONG_DOC_BODY = [
  "# Design System",
  "",
  "## Intro",
  "",
  ...INTRO_PARAGRAPHS,
  "",
  "## Lists",
  "",
  "Memory defaults to Recent flat list and overlays inline diffs directly in the live document.",
  "",
  "## Mobile",
  "",
  "Phone Recent opens the live document cleanly.",
  "",
  "A compact top-right stepper lets you jump up and down across every change.",
  "",
].join("\n");

const NOW_MS = Date.parse(E2E_NOW);
const ago = (minutes: number) => new Date(NOW_MS - minutes * 60_000).toISOString();

async function serveSinglePageWs(
  page: Parameters<Parameters<typeof test>[2]>[0]["page"],
  body: string,
  gate?: Promise<void>,
) {
  const server = pageDocument(body);
  new awarenessProtocol.Awareness(server).setLocalState(null);
  await page.routeWebSocket(/\/ws\/pages\//u, async (socket) => {
    const self = {};
    const send = (data: Uint8Array) => socket.send(Buffer.from(data));
    const pendingMessages: Array<string | Buffer> = [];
    let released = !gate;

    const handleMessage = (raw: string | Buffer) => {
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
    };

    socket.onMessage((raw) => {
      if (!released) {
        pendingMessages.push(raw);
        return;
      }
      handleMessage(raw);
    });

    if (gate) await gate;
    released = true;

    send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, server)));

    const notice = encoding.createEncoder();
    encoding.writeVarUint(notice, 2);
    encoding.writeVarString(notice, JSON.stringify({ type: "session", headRevision: 5, canEdit: true }));
    send(encoding.toUint8Array(notice));

    for (const raw of pendingMessages) handleMessage(raw);
    pendingMessages.length = 0;
  });
}

for (const [device, context] of [
  ["desktop", E2E_DESKTOP_CONTEXT],
  ["mobile", E2E_MOBILE_CONTEXT],
] as const) {
  test.describe(`Memory Recent -> inline diffs in live document (${device})`, () => {
    test.use(context);

    test("overlays inline red/green diffs directly in the live document with a minimal top-right stepper, leaving right details untouched", async ({ page }) => {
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
            text: "Overlay inline diffs directly in the live Memory document",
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
      await fixtureJson(page, "page-doc-rev3", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\?revision=3$/u, {
        page: { ...pages[0], headRevision: 3, body: BASELINE_DOC_BODY },
      });
      await fixtureJson(page, "page-doc-rev4", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\?revision=4$/u, {
        page: { ...pages[0], headRevision: 4, body: BASELINE_DOC_BODY },
      });

      await serveSinglePageWs(page, LONG_DOC_BODY);

      await page.goto(`/app/${E2E_SPACE.id}/pages`);

      const openMemoryList = async () => {
        if (device === "mobile") {
          const memoryTab = page.getByTestId("mobile-tab-memory");
          if (await memoryTab.isVisible().catch(() => false)) {
            await memoryTab.click();
          } else {
            const backBtn = page.getByRole("button", { name: /back/i }).first();
            if (await backBtn.isVisible().catch(() => false)) {
              await backBtn.click();
            }
          }
        }
      };

      await openMemoryList();

      // Click multi-revision page from Memory -> Recent.
      await page.getByRole("button", { name: /Design System/u }).first().click();

      // 1. Live document is ALWAYS the underlying view, and inline diffs render directly inside `.page-document`.
      const editor = page.getByTestId("page-editor");
      await expect(editor).toBeVisible();
      await expect(page.getByTestId("page-recent-diff-stepper")).toBeVisible();
      await expect(page.getByTestId("page-recent-diff-count")).toHaveText("1 / 2");

      // Verify both green added and red removed inline diff marks render directly inside the live document.
      await expect(editor.locator(".page-diff-added").first()).toBeVisible();
      await expect(editor.locator(".page-diff-removed").first()).toBeVisible();
      await expect(editor.locator(".page-diff-removed").first()).toContainText("opens full page");
      await expect(editor.locator(".page-diff-added").first()).toContainText("overlays inline diffs");

      // Desktop right sidebar remains normal Page details (never hijacked by a diff list).
      if (device === "desktop") {
        await expect(page.getByTestId("page-details-drawer")).toBeVisible();
      }

      // Document auto-scrolled past the unchanged opening paragraphs directly to diff 1/2.
      await expect
        .poll(async () => page.locator("article").evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);

      if (process.env.E2E_CAPTURE_DIR) {
        await page.screenshot({
          path: `${process.env.E2E_CAPTURE_DIR}/inline-diff-${device}.png`,
        });
      }

      // 2. Step down (`↓`) and up (`↑`) through diffs inside the live document.
      await page.getByTestId("page-recent-diff-next").click();
      await expect(page.getByTestId("page-recent-diff-count")).toHaveText("2 / 2");
      await expect(editor.locator('[data-diff-index="1"][data-diff-current="true"]').first()).toBeVisible();

      await page.getByTestId("page-recent-diff-prev").click();
      await expect(page.getByTestId("page-recent-diff-count")).toHaveText("1 / 2");
      await expect(editor.locator('[data-diff-index="0"][data-diff-current="true"]').first()).toBeVisible();

      // 3. Closing with `×` removes all inline diff marks and hides the stepper; header `Changes` turns it back on.
      await page.getByTestId("page-recent-diff-close").click();
      await expect(page.getByTestId("page-recent-diff-stepper")).toHaveCount(0);
      await expect(editor.locator(".page-diff-added")).toHaveCount(0);
      await expect(editor.locator(".page-diff-removed")).toHaveCount(0);

      await page.getByTestId("page-recent-changes-toggle").click();
      await expect(page.getByTestId("page-recent-diff-stepper")).toBeVisible();
      await expect(editor.locator(".page-diff-added").first()).toBeVisible();

      // 4. Opening an r1 page from Recent keeps the live document clean (no diff overlay).
      await openMemoryList();
      await page.getByRole("button", { name: /Fresh Draft/u }).first().click();
      await expect(page.getByTestId("page-editor")).toBeVisible();
      await expect(page.getByTestId("page-recent-diff-stepper")).toHaveCount(0);

      // 5. Switching Memory to Tree and opening Design System opens cleanly without auto-overlaying diffs.
      await openMemoryList();
      await page.getByTestId("memory-view-toggle").click();
      await page.getByRole("button", { name: "Design System" }).first().click();
      await expect(page.getByTestId("page-editor")).toBeVisible();
      await expect(page.getByTestId("page-recent-diff-stepper")).toHaveCount(0);
      await expect(page.getByTestId("page-editor").locator(".page-diff-added")).toHaveCount(0);
    });

    if (device === "desktop") {
      async function openPreview(page: Page, body: string) {
        await page.setViewportSize({ width: 1440, height: 900 });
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
          },
        ];

        let releaseLiveSocket!: () => void;
        const liveSocketGate = new Promise<void>((resolve) => {
          releaseLiveSocket = resolve;
        });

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
        await fixtureJson(page, "page-comments", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/comments(?:\?.*)?$/u, { comments: [] }, { method: "GET" });
        await fixtureJson(page, "page-doc-design", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design$/u, {
          page: {
            ...pages[0],
            body,
            revisionInfo: { revision: 5, kind: "edit", authors: pages[0]!.lastEditedBy, conversationIds: [], createdAt: ago(3) },
          },
        });
        await fixtureJson(page, "page-doc-rev3", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\?revision=3$/u, {
          page: { ...pages[0], headRevision: 3, body: BASELINE_DOC_BODY },
        });
        await fixtureJson(page, "page-doc-rev4", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-design\?revision=4$/u, {
          page: { ...pages[0], headRevision: 4, body: BASELINE_DOC_BODY },
        });

        await serveSinglePageWs(page, body, liveSocketGate);
        await page.goto(`/app/${E2E_SPACE.id}/pages`);

        await page.getByRole("button", { name: /Design System/u }).first().click();

        return releaseLiveSocket;
      }

      test("clicking a Memory link places the caret through preview handoff and only a modified click opens it", async ({ page }) => {
        const url = "https://example.test/reference";
        await page.context().route(url, (route) => route.fulfill({ body: "Reference" }));
        const release = await openPreview(page, `# Design System\n\nSee [the reference](${url}) here.\n`);
        const preview = page.getByTestId("page-preview");
        await preview.locator("a").filter({ hasText: "the reference" }).click();
        release();
        const editor = page.getByTestId("page-editor").locator(".page-document[contenteditable=true]");
        await expect(editor).toBeFocused();
        const link = editor.locator("a").filter({ hasText: "the reference" });
        await link.click();
        expect(await link.evaluate((a) => a.contains(document.getSelection()?.anchorNode ?? null))).toBe(true);
        const popup = page.context().waitForEvent("page");
        await link.click({ modifiers: ["Meta"] });
        await expect(await popup).toHaveURL(url);
        expect(page.context().pages()).toHaveLength(2);
      });

      test("renders inline diffs and scrolls to diff 1 immediately in static preview before Yjs WebSocket syncs, with zero wrong-revision fetch", async ({ page }) => {
        const releaseLiveSocket = await openPreview(page, LONG_DOC_BODY);

        // While Yjs WebSocket sync is STILL gated, static preview already renders inline diffs,
        // shows 1/2 in the stepper, and has scrolled straight to the first diff!
        const preview = page.getByTestId("page-preview");
        await expect(preview).toBeVisible();
        await expect(page.getByTestId("page-editor")).toBeHidden();
        await expect(page.getByTestId("page-recent-diff-stepper")).toBeVisible();
        await expect(page.getByTestId("page-recent-diff-count")).toHaveText("1 / 2");
        await expect(preview.locator(".page-diff-added").first()).toContainText("overlays inline diffs");
        await expect(preview.locator(".page-diff-removed").first()).toContainText("opens full page");

        await expect
          .poll(async () => page.locator("article").evaluate((el) => el.scrollTop))
          .toBeGreaterThan(0);

        // Stepper already works interactively before Yjs finishes connecting!
        await page.getByTestId("page-recent-diff-next").click();
        await expect(page.getByTestId("page-recent-diff-count")).toHaveText("2 / 2");
        await expect(preview.locator('[data-diff-index="1"][data-diff-current="true"]').first()).toBeVisible();

        // Never fetched the wrong fallback revision (r4) when PageSummary.readRevision === 3.
        expect((await fixtureRequestRecords(page, "page-doc-rev3")).length).toBeGreaterThanOrEqual(1);
        expect((await fixtureRequestRecords(page, "page-doc-rev4")).length).toBe(0);

        // Now release Yjs WebSocket sync: live editor takes over seamlessly at hunk 2/2 without jumping back to top.
        const scrollBeforeSwap = await page.locator("article").evaluate((el) => el.scrollTop);
        releaseLiveSocket();

        const editor = page.getByTestId("page-editor");
        await expect(editor).toBeVisible();
        await expect(page.getByTestId("page-recent-diff-count")).toHaveText("2 / 2");
        await expect(editor.locator('[data-diff-index="1"][data-diff-current="true"]').first()).toBeVisible();
        const scrollAfterSwap = await page.locator("article").evaluate((el) => el.scrollTop);
        expect(scrollAfterSwap).toBeGreaterThan(0);
        expect(Math.abs(scrollAfterSwap - scrollBeforeSwap)).toBeLessThan(80);
      });
    }
  });
}
