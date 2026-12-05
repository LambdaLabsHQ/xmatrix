import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

for (const mobile of [false, true]) {
  test(`${mobile ? "mobile" : "desktop"} collaborator declaration stays flat paper ink without sunken input wells`, async ({ page }, testInfo) => {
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
    instance.models = [
      {
        model: "gemini-4-neon",
        displayName: "Gemini 4 Neon",
        supportedReasoningEfforts: [
          { reasoningEffort: "high", description: "High" },
          { reasoningEffort: "xhigh", description: "Extra" },
        ],
      },
    ];
    const memberEntry = Object.values(space.channels[0]!.memberPresence)[0] as {
      label: string;
      instances: Record<string, unknown>[];
    };
    memberEntry.label = "antigravity";
    memberEntry.instances = [instance];

    const history = channelHistory(1, "kickoff", () => "Kickoff document paragraph.");
    await openWorkingAgentsSpace(page, space, history, "Kickoff document paragraph.");

    // Top of the document timeline must NOT render a redundant collaborator declaration block.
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

    await page.screenshot({
      path: testInfo.outputPath(`collaborator-rail-view-${mobile ? "mobile" : "desktop"}.png`),
    });

    const trigger = page.getByTestId("channel-collaborators-edit-trigger").first();
    await expect(trigger).toBeVisible();
    await trigger.click();

    const section = page.getByTestId("channel-collaborator-declaration");
    await expect(section).toBeVisible();
    const textarea = page.getByTestId("channel-collaborators-textarea");
    await expect(textarea).toBeVisible();
    await expect(textarea).toBeFocused();

    const fieldStyle = await textarea.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        backgroundColor: style.backgroundColor,
        boxShadow: style.boxShadow,
        borderTopWidth: style.borderTopWidth,
        borderRadius: style.borderRadius,
      };
    });
    expect(fieldStyle.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(fieldStyle.boxShadow).toBe("none");
    expect(fieldStyle.borderTopWidth).toBe("0px");
    expect(fieldStyle.borderRadius).toBe("0px");

    // Trigger effort completion so we verify PaperPopover styling and width on paper.
    await textarea.fill("@antigravity:1  machine:dev-box  model:gemini-4-neon  effort:");
    const completion = page.getByTestId("channel-collaborators-completion");
    await expect(completion).toBeVisible();
    await expect(section.getByRole("alert")).toHaveCount(0);

    const popoverStyle = await completion.evaluate((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        material: el.getAttribute("data-material"),
        boxShadow: style.boxShadow,
        backdropFilter: style.backdropFilter,
        borderTopWidth: style.borderTopWidth,
        width: rect.width,
      };
    });
    expect(popoverStyle.material).toBe("paper-popover");
    expect(popoverStyle.boxShadow).toMatch(/^(?:none|(?:rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?:, )?)+)$/u);
    expect(popoverStyle.backdropFilter).toBe("none");
    expect(popoverStyle.borderTopWidth).toBe("0px");
    if (!mobile) {
      expect(popoverStyle.width).toBeLessThanOrEqual(400);
    }

    await page.screenshot({
      path: testInfo.outputPath(`collaborator-rail-edit-${mobile ? "mobile" : "desktop"}.png`),
    });
  });
}
