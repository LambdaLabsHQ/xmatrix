// Run in apps/web/e2e with the repository's Playwright web project.
// The socket and HTTP responses are local fixtures. Check the actual outgoing
// PATCH before any server-side merge can conceal a stale edit target.
import { expect, test } from "./fixtures";
import { fixtureRequestBodies } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, fixtureJson } from "./workspace-fixtures";

test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 800, width: 1280 } });

for (const context of ["without a reference", "with a channel reference", "after folding a preceding list"]) {
  const withReference = context !== "without a reference";
  const folded = context === "after folding a preceding list";
  test(`clicking task A during persisted handoff targets A ${context}`, async ({ page }) => {
    const space = workingAgentsSpace(1, "live");
    const agent = space.agents[0]!;
    const instance = agent.instances[0]!;
    const from = {
      kind: "agent" as const,
      label: agent.name,
      userId: "e2e-user",
      email: agent.email,
      identityId: agent.id,
      instanceId: instance.id,
      channelInstanceId: "1",
      instanceLabel: instance.label,
    };
    const suffix = withReference ? "\n\nchannel:aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" : "";
    const v1 = "- [ ] Task A\n- [ ] Task B" + suffix;
    const prefix = folded ? "- [ ] Task X\n- [ ] Task Y\n\nNext steps\n\n" : "- [ ] Task X\n";
    const v2 = prefix + v1;
    const expected = prefix + "- [x] Task A\n- [ ] Task B" + suffix;
    const history = channelHistory(2, "handoff", (row) => row === 1 ? "Earlier human context." : v1);
    const id = "agent-block-1";
    const item = { ...history[1]!, messageId: id, from, entityVersion: 1 };
    const api = `**/api/xmatrix/channels/${E2E_CHANNEL.id}`;
    const send = await openWorkingAgentsSpace(page, space, [history[0]!, item], "Earlier human context.", {
      fixtures: async () => {
        await fixtureJson(page, "block-patch", `${api}/messages/${id}`, {
          message: { ...item, body: expected, entityVersion: 3 },
        }, { method: "PATCH" });
        // Both renderers use the same HTTP fallback in this test.
        await fixtureJson(page, "block-ticket", `${api}/blocks/${id}/yjs`, {
          error: "not_needed_in_test",
        }, { method: "POST", status: 404 });
      },
    });

    const row = page.locator(`[data-timeline-row-id="message:${id}"]`);
    const boxes = row.locator("[data-task-checkbox]");
    await expect(boxes).toHaveCount(2);
    const frame = { type: "channel_block_state", channelId: E2E_CHANNEL.id, blockId: id };
    send({ ...frame, entityVersion: 1, liveRev: 1, status: "streaming", body: v2 });
    await expect(row).toContainText("Task X");
    await expect(row.locator('[data-coeditable-block="true"]')).toHaveCount(0);

    // V2 is durable and visible. Deliberately withhold the v2 history update.
    send({ ...frame, entityVersion: 2, liveRev: 0, status: "persisted", body: v2 });
    await expect(row.locator('[data-coeditable-block="true"]')).toHaveCount(1);
    await expect(boxes).toHaveCount(folded ? 4 : 3);
    if (folded) {
      await row.getByRole("button", { name: "Collapse steps" }).first().click();
      await expect(boxes).toHaveCount(2);
    }
    const target = boxes.nth(folded ? 0 : 1);
    // An agent's inline cursor label can split the task name.
    await expect(target.locator("..")).toContainText(/Task.*A$/u);
    await target.click();

    await expect.poll(async () => (await fixtureRequestBodies(page, "block-patch")).length).toBe(1);
    const [request] = await fixtureRequestBodies(page, "block-patch");
    expect(request).toMatchObject({ body: expected, baseBody: v2 });
  });
}
