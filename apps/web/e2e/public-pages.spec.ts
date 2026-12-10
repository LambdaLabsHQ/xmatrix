import http from "node:http";
import { expect, test } from "./fixtures";
import { fixtureJson, installApiFixtures } from "./in-page-api-fixtures";

// Each test serves a stand-in Hub on the fixture Hub port, one at a time.
test.describe.configure({ mode: "serial" });

/* A published page is rendered on the server for anyone: the Hub is read from
   the Next server, so this spec serves a stand-in Hub on the fixture Hub port. */
const PAGE = {
  spaceId: "s-public", spaceName: "Lambda Labs", pageId: "p-roadmap", title: "Roadmap",
  body: "# Roadmap\n\nShip public pages this week.\n\n## Status\n\nIn review.\n",
  headRevision: 3, updatedAt: "2026-09-27T08:00:00.000Z",
  authors: [{ kind: "agent", label: "claude" }], children: [{ pageId: "p-q4", title: "Q4" }],
};

/** A stand-in Hub on the fixture Hub port, answering these paths and not finding anything else. */
async function standInHub(answers: Record<string, unknown>): Promise<() => Promise<void>> {
  const hub = http.createServer((req, res) => {
    const answer = req.url ? answers[req.url] : undefined;
    res.writeHead(answer ? 200 : 404, { "content-type": "application/json" });
    res.end(JSON.stringify(answer ?? { error: "Not found", code: "page_not_found" }));
  });
  await new Promise<void>((resolve) => hub.listen(4697, "127.0.0.1", resolve));
  return () => new Promise<void>((resolve) => hub.close(() => resolve()));
}

test("a published page is server-rendered for anyone and a page that is not public says nothing before sign-in", async ({ page, request }) => {
  const close = await standInHub({ "/api/public/spaces/s-public/pages/p-roadmap": { page: PAGE, present: [
    { name: "claude", color: "#e5484d", kind: "agent", activity: "editing" },
  ] } });
  try {
    // The text is in the HTML itself, so search engines and link previews read it.
    const html = await (await request.get("/p/s-public/p-roadmap")).text();
    expect(html).toContain("Ship public pages this week.");
    expect(html).toContain("<title>Roadmap · Lambda Labs</title>");
    expect(html).toContain('content="Ship public pages this week."');

    await page.goto("/p/s-public/p-roadmap");
    const view = page.getByTestId("public-page");
    await expect(view.getByRole("heading", { name: "Roadmap", level: 1 })).toBeVisible();
    await expect(view.getByRole("link", { name: "Q4" })).toHaveAttribute("href", "/p/s-public/p-q4");
    // Under the title, who keeps the page current and when it changed; the bar names xMatrix.
    const byline = page.getByTestId("public-page-byline");
    await expect(byline).toContainText("claude is editing now");
    await expect(byline.locator("time")).toHaveAttribute("title", "Sep 27, 2026, 08:00 UTC");
    await expect(view.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Lambda Labs/Roadmap");
    await expect(view.getByRole("link", { name: "xMatrix home" })).toHaveAttribute("href", "https://xmatrix.page");
    await expect(view.getByRole("heading", { name: "Status", level: 2 })).toBeVisible();

    // A page that is not public says nothing before its reader signs in, and is never listed.
    const draft = await request.get("/p/s-public/p-draft");
    expect(draft.status()).toBe(200);
    const draftHtml = await draft.text();
    expect(draftHtml).not.toContain("Ship public pages this week.");
    expect(draftHtml).toMatch(/<meta name="robots" content="noindex, nofollow"/u);
  } finally {
    await close();
  }
});

test("a page shared with its signed-in reader is read at its reader address, and anyone else is turned away", async ({ page }) => {
  // To anyone at all, neither page is public.
  const close = await standInHub({});
  try {
    await installApiFixtures(page);
    const draft = { ...PAGE, pageId: "p-draft", title: "Acme status", body: "# Acme status\n\nShipped to staging.\n", children: [] };
    await fixtureJson(page, "page-reader", /\/pages\/p-draft\/reader$/u, { page: draft, audience: "guest", present: [] });
    await page.goto("/p/s-public/p-draft");
    const view = page.getByTestId("public-page");
    await expect(view.getByRole("heading", { name: "Acme status", level: 1 })).toBeVisible();
    await expect(view).toContainText("Shipped to staging.");

    await fixtureJson(page, "page-reader-other", /\/pages\/p-other\/reader$/u, { error: "Page not found", code: "page_not_found" },
      { status: 404 });
    await page.goto("/p/s-public/p-other");
    await expect(page.getByTestId("shared-page-gate")).toContainText("This page isn't shared with you");
    await expect(page.getByRole("button", { name: "Use another address" })).toBeVisible();
  } finally {
    await close();
  }
});
