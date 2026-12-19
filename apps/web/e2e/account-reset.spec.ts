import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_SPACE, fixtureJson, fixtureRequests,
  fixtureRequestBodies, fixtureRule, releaseFixture, installWorkspaceStubs } from "./workspace-fixtures";

const owner = E2E_SPACE.ownerId;
const spaceId = E2E_SPACE.id;
const key = { spaceId, ownerUserId: owner, machineId: "laptop", harness: "codex" };
const connections = ["sentry", "linear", "space"].map(providerId => ({ id: providerId, spaceId, providerId, providerName: providerId }));
const reviewUrl = "/app/personal-sspaceperso/settings?section=account";
async function open(page: Page, member = false) {
  const space = member ? { ...E2E_SPACE, ownerId: "other", members: [{ ...E2E_SPACE.members[0], role: "member" }] } : E2E_SPACE;
  await installWorkspaceStubs(page, { spaces: [space], channels: [E2E_CHANNEL,
    { ...E2E_CHANNEL, id: "guide", name: "Keep welcome", metadata: { welcome: true } }],
    registrations: [{ key, canManageOwnerGrant: true }, { key: { ...key, ownerUserId: "other", harness: "claude" } }],
    machineDaemons: [{ id: "daemon", userId: owner, name: "Laptop", machineId: "laptop", status: "online", metadata: {} }] });
  await fixtureJson(page, "reset-pages", /\/spaces\/space-personal\/pages$/u, { pages:
    ["root", "leaf", "policy"].map(pageId => ({ pageId, title: pageId, headRevision: 1, position: pageId,
      canEdit: true, governance: pageId === "policy", parentPageId: pageId === "leaf" ? "root" : null })) });
  await fixtureJson(page, "reset-apps", /\/app-connections$/u, { connections });
  await fixtureJson(page, "app-delete", /\/app-connections\/[^/]+$/u, { ok: true }, { method: "DELETE" });
  await fixtureJson(page, "page-delete", /\/pages\/[^/]+$/u, { removed: true }, { method: "DELETE" });
  await fixtureJson(page, "flow-delete", /\/channels\/[^/]+\/deletion$/u, {}, { method: "POST" });
  await fixtureJson(page, "machine-delete", /\/machines\/[^/]+$/u, {}, { method: "DELETE" });
  await fixtureJson(page, "reg-query", /\/agent-registrations\/query$/u,
    { key, canManageOwnerGrant: true, access: { policy: { revision: 12 } } }, { method: "POST" });
  await fixtureJson(page, "reg-command", /\/agent-registrations\/commands$/u, {}, { method: "POST" });
  await page.goto(reviewUrl);
  await expect(page.getByRole("link", { name: "Delete account…" })).toHaveAttribute("href", "/account/delete");
  await page.getByRole("button", { name: "Reset…" }).click();
  return page.getByRole("dialog", { name: "Reset selected data" });
}

test.describe("selective reset", () => {
  test.use(E2E_DESKTOP_CONTEXT);
  test("cancel, preview and confirm affect only selected connections", async ({ page }) => {
    const dialog = await open(page);
    await expect(dialog.getByText("Review")).toBeDisabled();
    await dialog.getByRole("checkbox", { name: /App connections/ }).check();
    await dialog.getByText("Review").click();
    const confirm = dialog.getByText("Confirm reset");
    await expect(confirm).toBeDisabled();
    await dialog.getByText("Cancel").click();
    expect(await fixtureRequests(page, "app-delete")).toEqual([]);
    await page.getByRole("button", { name: "Reset…" }).click();
    await dialog.getByRole("checkbox", { name: /App connections/ }).check();
    await dialog.getByText("Review").click();
    await expect(dialog.getByRole("checkbox", { name: "space" })).toHaveCount(0);
    await dialog.getByRole("textbox").fill("RESET");
    await dialog.getByRole("checkbox", { name: "linear" }).uncheck();
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill("RESET");
    await confirm.click();
    await expect(dialog.getByText("Completed 1 / 1")).toBeVisible();
    expect(await fixtureRequests(page, "app-delete")).toEqual([expect.stringMatching(/\/sentry$/u)]);
    for (const id of ["page-delete", "flow-delete", "machine-delete", "reg-command"]) expect(await fixtureRequests(page, id)).toEqual([]);
  });

  test("repeat setup keeps work and app connections", async ({ page }) => {
    const dialog = await open(page);
    await expect(dialog.getByRole("checkbox")).toHaveCount(3);
    await dialog.getByRole("checkbox", { name: /Agents and computers/ }).check();
    await dialog.getByText("Review").click();
    await expect(dialog.getByText("Agents (1)")).toBeVisible();
    await expect(dialog.getByText("Computers (1)")).toBeVisible();
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await expect(dialog).not.toContainText("claude");
    await dialog.getByRole("textbox").fill("RESET");
    await dialog.getByText("Confirm reset").click();
    await expect(dialog.getByText("Completed 2 / 2")).toBeVisible();
    expect(await fixtureRequestBodies(page, "reg-command")).toEqual([expect.objectContaining({
      action: "space-state", key, state: "disabled", expectedRevision: 12 })]);
    expect(await fixtureRequests(page, "machine-delete")).toHaveLength(1);
    for (const id of ["page-delete", "flow-delete", "app-delete"]) expect(await fixtureRequests(page, id)).toEqual([]);
  });

  for (const result of ["accepted", "unchanged", "restart-failed", "changed-owner"] as const) {
    test(`desktop setup reset on this Mac with a second computer (${result})`, async ({ page }) => {
      await page.addInitScript(() => {
        const status = { state: "running", updatedAt: new Date().toISOString() };
        Object.assign(window, { xmatrixDesktop: {
          client: "desktop", platform: "darwin", getContext: async () => ({
            client: "desktop", platform: "darwin", machineId: "laptop", version: "5.1.29-beta.60", hostname: "Laptop",
          }),
          getDaemonStatus: async () => status, getUpdateStatus: async () => ({ state: "disabled" }),
          getSetupStatus: async () => ({ setupVersion: 1, completedAt: status.updatedAt }),
          setTitle: async () => {}, setBadge: async () => {}, discoverAgentPresets: async () => [],
          restartDaemon: async () => {
            const restart = (window as unknown as { restartLocalService: () => Promise<boolean> }).restartLocalService;
            return await restart() ? status : { ...status, state: "error" };
          },
        } });
      });
      const dialog = await open(page);
      const laptop = { id: "daemon", userId: owner, name: "Laptop", machineId: "laptop", status: "online", metadata: {} };
      await fixtureJson(page, "devices", "**/api/xmatrix/machine-daemons", { daemons: [laptop, { ...laptop, machineId: "server", name: "Server" }] });
      await fixtureRule(page, { id: "local-rejoin", pattern: "**/api/xmatrix/machines/laptop/rejoin", method: "POST",
        responder: { kind: "deferred", json: { machineId: "laptop", rejoined: result !== "unchanged" } } });
      await fixtureJson(page, "remote-rejoin", "**/api/xmatrix/machines/server/rejoin", {}, { method: "POST" });
      await dialog.getByRole("checkbox", { name: /Agents and computers/ }).check();
      await dialog.getByText("Review").click();
      await expect(dialog.getByText("Laptop (this computer, reconnect automatically)")).toBeVisible();
      expect(await fixtureRequests(page, "local-rejoin")).toEqual([]);
      await fixtureJson(page, "welcome-history", "**/api/xmatrix/channels/guide/history**", { messages: [], hasMore: false });
      await dialog.getByRole("textbox").fill("RESET");
      await dialog.getByText("Confirm reset").click();
      await expect.poll(() => fixtureRequests(page, "local-rejoin")).toHaveLength(1);
      await fixtureJson(page, "disabled", "**/api/xmatrix/spaces/*/agent-registrations", { registrations: [], capabilities: [] });
      // Removal must happen before rejoin. A successful HTTP reply alone
      // cannot populate the directory. Only a subsequent bridge restart can.
      expect(await fixtureRequests(page, "machine-delete")).toHaveLength(2);
      await fixtureJson(page, "retired", "**/api/xmatrix/machine-daemons", { daemons: [] });
      let restarts = 0;
      await page.exposeFunction("restartLocalService", async () => {
        restarts++;
        if (result !== "accepted") return false;
        await fixtureJson(page, "online", "**/api/xmatrix/machine-daemons", { daemons: [{ ...laptop,
          metadata: { harnesses: { schemaVersion: 1, capturedAt: new Date().toISOString(),
            items: [{ id: "codex", installed: true, probeStatus: "ok", version: "0.177.3" }] } } }] });
        return true;
      });
      if (result === "changed-owner") {
        await page.evaluate(() => {
          const bridge = window.xmatrixDesktop!;
          const previous = bridge.getContext;
          bridge.getContext = async () => ({ ...await previous(),
            sessionHandoff: { userId: "other", daemon: "reloaded", updatedAt: new Date().toISOString() } });
        });
      }
      await releaseFixture(page, "local-rejoin");
      if (result === "accepted") {
        await expect(page).toHaveURL(/\/channels\/keep-welcome--guide/);
        const codex = page.getByTestId("connect-machine").getByRole("checkbox", { name: "Codex" });
        await expect(codex).toBeVisible();
        await expect(codex).not.toBeChecked();
        await codex.check();
        await expect(codex).toBeChecked();
      } else {
        await expect(dialog.getByRole("alert")).toContainText("Reset complete. This computer has not reconnected yet.");
        await expect(dialog.getByText("Confirm reset")).toHaveCount(0);
      }
      expect(await fixtureRequests(page, "machine-delete")).toHaveLength(2);
      expect(await fixtureRequests(page, "local-rejoin")).toHaveLength(1);
      expect(await fixtureRequests(page, "remote-rejoin")).toHaveLength(0);
      expect(restarts).toBe(result === "accepted" || result === "restart-failed" ? 1 : 0);
    });
  }

  test("a new computer requires a fresh review before disabling any agent", async ({ page }) => {
    const dialog = await open(page);
    await fixtureJson(page, "empty-machines", /\/machine-daemons$/u, { daemons: [] });
    await dialog.getByRole("checkbox", { name: /Agents and computers/ }).check();
    await dialog.getByText("Review").click();
    await expect(dialog.getByText("Computers (0)")).toBeVisible();
    await dialog.getByRole("textbox").fill("RESET");
    await fixtureJson(page, "new-machine", /\/machine-daemons$/u, {
      daemons: [{ userId: owner, machineId: "new", name: "New computer" }],
    });
    await dialog.getByText("Confirm reset").click();
    await expect(dialog.getByRole("alert")).toContainText("The list changed");
    for (const id of ["reg-command", "machine-delete"]) expect(await fixtureRequests(page, id)).toEqual([]);
  });

  test("Flows and Memory preserve Welcome and governance and delete children first", async ({ page }) => {
    const dialog = await open(page);
    await dialog.getByRole("checkbox", { name: /Flows and Memory/ }).check();
    await dialog.getByText("Review").click();
    await expect(dialog.getByRole("textbox")).toBeVisible();
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await expect(dialog.getByText("Flows (1)")).toBeVisible();
    await expect(dialog.getByText("Memory (2)")).toBeVisible();
    await expect(dialog).not.toContainText("policy");
    await expect(dialog).not.toContainText("Keep welcome");
    await expect(dialog).not.toContainText("claude");
    await dialog.getByRole("textbox").fill("RESET");
    await dialog.getByText("Confirm reset").click();
    await expect(dialog.getByText("Completed 3 / 3")).toBeVisible();
    expect(await fixtureRequests(page, "page-delete")).toEqual([expect.stringMatching(/\/leaf$/u), expect.stringMatching(/\/root$/u)]);
    expect(await fixtureRequestBodies(page, "flow-delete")).toEqual([{ name: "general", confirmation: "DELETE", acknowledge: true }]);
    expect(await fixtureRequests(page, "reg-command")).toEqual([]);
    expect(await fixtureRequests(page, "machine-delete")).toEqual([]);
  });

  test("partial failure shows confirmed removals and stops before the next item", async ({ page }) => {
    const dialog = await open(page);
    await fixtureJson(page, "refused", /\/pages\/root$/u, { error: "A new child exists" }, { method: "DELETE", status: 409 });
    for (const name of [/Memory/, /App connections/]) await dialog.getByRole("checkbox", { name }).check();
    await dialog.getByText("Review").click();
    await dialog.getByRole("textbox").fill("RESET");
    await dialog.getByText("Confirm reset").click();
    await expect(dialog.getByRole("alert")).toContainText("Stopped");
    await expect(dialog).toContainText("Completed 2 / 5");
    await expect(dialog).toContainText("Flows · general");
    await expect(dialog).toContainText("Memory · leaf");
    await expect(dialog).toContainText("Unconfirmed · root");
    expect(await fixtureRequests(page, "refused")).toHaveLength(1);
    expect(await fixtureRequests(page, "app-delete")).toHaveLength(0);
  });

  test("new Memory after a Flow-only preview blocks the combined reset before the first write", async ({ page }) => {
    const dialog = await open(page);
    await fixtureJson(page, "no-memory", /\/spaces\/space-personal\/pages$/u, { pages: [] });
    await dialog.getByRole("checkbox", { name: /Flows and Memory/ }).check();
    await dialog.getByText("Review").click();
    await expect(dialog.getByText("Memory (0)")).toBeVisible();
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await dialog.getByRole("textbox").fill("RESET");
    await fixtureJson(page, "added-memory", /\/spaces\/space-personal\/pages$/u,
      { pages: [{ pageId: "new", title: "Draft", parentPageId: null, canEdit: true, headRevision: 1 }] });
    await dialog.getByText("Confirm reset").click();
    await expect(dialog.getByRole("alert")).toContainText("The list changed");
    for (const id of ["flow-delete", "page-delete"]) expect(await fixtureRequests(page, id)).toEqual([]);
  });

  test("a changed preview stops before any write", async ({ page }) => {
    const dialog = await open(page);
    await dialog.getByRole("checkbox", { name: /App connections/ }).check();
    await dialog.getByText("Review").click();
    await dialog.getByRole("textbox").fill("RESET");
    await fixtureJson(page, "changed", /\/app-connections$/u, { connections: [] });
    await dialog.getByText("Confirm reset").click();
    await expect(dialog.getByRole("alert")).toContainText("The list changed");
    expect(await fixtureRequests(page, "app-delete")).toEqual([]);
  });
});

test.describe("mobile account", () => {
  test.use(E2E_MOBILE_CONTEXT);
  test("a member can reset their own setup but cannot bulk delete Space content", async ({ page }) => {
    const dialog = await open(page, true);
    await expect(dialog.getByRole("checkbox")).toHaveCount(1);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await dialog.getByRole("checkbox", { name: /Agents and computers/ }).check();
    await dialog.getByText("Review").click();
    await expect(dialog).toContainText("Tasks on these computers stop across all Spaces");
    await dialog.getByRole("textbox").fill("RESET");
    await dialog.getByText("Confirm reset").click();
    await expect(dialog.getByText("Completed 2 / 2")).toBeVisible();
    expect(await fixtureRequests(page, "machine-delete")).toEqual([expect.stringMatching(/\/laptop$/u)]);
  });
});
