import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

for (const mobile of [false, true]) {
  test(`${mobile ? "mobile" : "desktop"} right rail stays a live projection without a collaborator text buffer`, async ({ page }, testInfo) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    const space = workingAgentsSpace(1, "collab", { focusedInstances: 1 });
    const instance = space.agents[0]!.instances[0]! as Record<string, unknown>;
    space.agents[0]!.name = "antigravity";
    space.agents[0]!.type = "antigravity";
    instance.label = "antigravity:1";
    instance.machineId = "machine-srv";
    instance.machineName = "dev-box";
    instance.currentModel = "gemini-4-neon";
    instance.reasoningEffort = "high";
    const memberEntry = Object.values(space.channels[0]!.memberPresence)[0] as {
      label: string;
      instances: Record<string, unknown>[];
    };
    memberEntry.label = "antigravity";
    memberEntry.instances = [instance];

    const history = channelHistory(1, "kickoff", () => "Kickoff document paragraph.");
    await openWorkingAgentsSpace(page, space, history, "Kickoff document paragraph.");

    // Neither the document timeline nor the right rail renders a separate collaborator text input box;
    // declaration editing and input buffering live solely inside the document body editor.
    await expect(page.getByTestId("channel-collaborator-declaration")).toHaveCount(0);

    if (mobile) {
      const mobileButton = page.getByTestId("mobile-collaborators-button");
      await expect(mobileButton).toBeVisible();
      await mobileButton.click();
      await expect(page.getByRole("dialog", { name: "Collaborators" })).toBeVisible();
    } else {
      const detailsButton = page.locator('button[aria-label="Channel details"]:visible').first();
      if (await detailsButton.isVisible()) {
        const expanded = await detailsButton.getAttribute("aria-expanded");
        if (expanded !== "true") {
          await detailsButton.click();
        }
      }
      await expect(page.getByText("Collaborators", { exact: true }).first()).toBeVisible();
    }

    // Humans and AI stand side-by-side in the same Collaborators list (never split into a separate Members block or header fraction).
    const humanRow = page.locator('[data-rail-collaborator="human"]:visible').first();
    const agentRow = page.locator('[data-rail-agent]:visible').first();
    await expect(humanRow).toBeVisible();
    await expect(agentRow).toBeVisible();
    await expect(humanRow).toContainText("Online");

    await expect(page.getByTestId("channel-collaborators-edit-trigger")).toHaveCount(0);
    await expect(page.getByTestId("channel-collaborators-add-trigger")).toHaveCount(0);
    await expect(page.getByTestId("channel-collaborators-textarea")).toHaveCount(0);

    // Channel content surface and right details surface share one `--app-panel-paper`
    // background with no color distinction between them.
    const surfaceBg = await page.evaluate(() => {
      const appRoot = document.querySelector(".xmatrix-app");
      if (!appRoot) throw new Error("missing .xmatrix-app");
      const probe = document.createElement("div");
      probe.style.backgroundColor = "var(--app-panel-paper)";
      appRoot.append(probe);
      const paper = getComputedStyle(probe).backgroundColor;
      probe.remove();

      const effectiveBg = (selector: string): string | null => {
        let node: Element | null = document.querySelector(selector);
        while (node) {
          const bg = getComputedStyle(node).backgroundColor;
          if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
          node = node.parentElement;
        }
        return null;
      };

      const timelineFrame = document.querySelector(".app-message-timeline-frame");
      return {
        paper,
        timelineFrameOwnBg: timelineFrame ? getComputedStyle(timelineFrame).backgroundColor : null,
        timelineFrameBg: effectiveBg(".app-message-timeline-frame"),
        timelineBg: effectiveBg(".app-message-timeline"),
        detailsBg: effectiveBg(".app-details"),
        headerBg: effectiveBg(".app-panel-header"),
      };
    });
    expect(surfaceBg.timelineFrameOwnBg).toBe("rgba(0, 0, 0, 0)");
    expect(surfaceBg.timelineFrameBg).toBe(surfaceBg.paper);
    expect(surfaceBg.timelineBg).toBe(surfaceBg.paper);
    expect(surfaceBg.detailsBg).toBe(surfaceBg.paper);
    if (!mobile) {
      expect(surfaceBg.headerBg).toBe(surfaceBg.paper);
    }

    await page.screenshot({
      path: testInfo.outputPath(`collaborator-rail-view-${mobile ? "mobile" : "desktop"}.png`),
    });
  });
}
