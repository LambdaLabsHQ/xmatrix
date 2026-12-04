import { expect, test } from "./fixtures";
import { fixtureRequests } from "./in-page-api-fixtures";
import {
  CHANNEL_HISTORY_PAGES_RULE,
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  installWorkspaceStubs,
  routeChannelHistoryPages,
  routeHumanSocket,
} from "./workspace-fixtures";

function buildDocumentChannelHistory(total: number) {
  const baseMs = Date.parse(E2E_NOW);
  const agentSender = {
    kind: "agent" as const,
    identityId: "agent:antigravity",
    agentId: "agent:antigravity",
    agentName: "antigravity",
    label: "antigravity:1",
    instanceId: "inst-ag-scroll",
    channelInstanceId: "1",
    instanceLabel: "antigravity:1",
    userId: "e2e-user",
    email: "",
  };
  return Array.from({ length: total }, (_, index) => {
    const seq = index + 1;
    const sentAt = new Date(baseMs + seq * 45_000).toISOString();
    const isLongDoc = seq % 5 === 0;
    const isCompactWork = seq % 5 === 2;
    if (isCompactWork) {
      return {
        messageId: `doc-msg-${seq}`,
        channelId: E2E_CHANNEL.id,
        sequence: seq,
        sentAt,
        reactions: [],
        annotations: [],
        attachments: [],
        from: agentSender,
        body: `Worked for ${15 + (seq % 20)}s · 2 actions`,
        metadata: {
          xmatrixProvenance: "activity",
          xmatrixActivity: {
            kind: "work",
            startedAt: sentAt,
            endedAt: new Date(baseMs + seq * 45_000 + 18_000).toISOString(),
            steps: [{ tool: "read", target: `module-${seq}.ts`, at: sentAt }],
          },
        },
      };
    }
    const body = isLongDoc
      ? [
          `### Document section ${seq}`,
          "",
          ...Array.from(
            { length: 12 },
            (_, row) =>
              `- Clause ${seq}.${row + 1}: Uncollapsed document block containing code \`anchor_${seq}_${row}\` and pagination verification details.`,
          ),
          "",
          "```ts",
          `export const section_${seq} = { id: ${seq}, anchored: true };`,
          "```",
        ].join("\n")
      : `Turn ${seq}: concise discussion update checking upward pagination stability.`;
    return {
      messageId: `doc-msg-${seq}`,
      channelId: E2E_CHANNEL.id,
      sequence: seq,
      sentAt,
      reactions: [],
      annotations: [],
      attachments: [],
      from: seq % 2 === 0 ? agentSender : E2E_USER_SENDER,
      body,
    };
  });
}

test("desktop upward scrolling paginates older document history without double-compensation snap-backs or portal leaks", async ({ page }) => {
  const messages = buildDocumentChannelHistory(160);
  const newest = messages[messages.length - 1]!;

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{
      ...E2E_CHANNEL,
      messageCount: messages.length,
      lastMessageSequence: messages.length,
      updatedAt: String(newest.sentAt),
    }],
  });
  await routeChannelHistoryPages(page, messages);
  await routeHumanSocket(page, () => {});

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", {
    waitUntil: "domcontentloaded",
  });
  await conversationOpened(page);
  // Wait deterministically for the opening tail to hand over to the virtual list.
  await expect(page.locator(".app-message-timeline [data-testid='virtuoso-item-list']")).toBeVisible();

  const summary = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>(".app-message-timeline");
    if (!root) throw new Error("Missing .app-message-timeline");
    const desc = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop")!;
    const origScrollBy = root.scrollBy.bind(root);
    let burst = 0;
    const writes: Array<{ burst: number; op: "scrollTop" | "scrollBy"; delta: number }> = [];
    const burstHeightDelta = new Map<number, number>();

    Object.defineProperty(root, "scrollTop", {
      configurable: true,
      get() {
        return desc.get!.call(this);
      },
      set(val: number) {
        const before = desc.get!.call(this) as number;
        desc.set!.call(this, val);
        const after = desc.get!.call(this) as number;
        if (Math.abs(after - before) >= 1) {
          writes.push({ burst, op: "scrollTop", delta: Math.round(after - before) });
        }
      },
    });
    root.scrollBy = ((arg: ScrollToOptions | number, y?: number) => {
      const before = desc.get!.call(root) as number;
      if (typeof arg === "number") origScrollBy(arg, y ?? 0);
      else origScrollBy(arg);
      const after = desc.get!.call(root) as number;
      if (Math.abs(after - before) >= 1) {
        writes.push({ burst, op: "scrollBy", delta: Math.round(after - before) });
      }
    }) as typeof root.scrollBy;

    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    const frameDurations: number[] = [];
    let lastTs = await frame();
    for (let step = 1; step <= 110; step += 1) {
      burst = step;
      const heightBefore = root.scrollHeight;
      root.dispatchEvent(new WheelEvent("wheel", { deltaY: -420, bubbles: true, cancelable: true }));
      const cur = desc.get!.call(root) as number;
      desc.set!.call(root, Math.max(0, cur - 420));
      root.dispatchEvent(new Event("scroll"));
      const now = await frame();
      burstHeightDelta.set(step, Math.max(0, root.scrollHeight - heightBefore));
      frameDurations.push(now - lastTs);
      lastTs = now;
    }

    // Detect either double-compensation (positive adjustments exceeding actual
    // scrollHeight growth, e.g. both Virtuoso and reading-anchor shifting the same
    // prepend or row twice) or steady-scroll interference (reading-anchor writing
    // large scrollTop corrections on non-prepend upward-scroll bursts).
    const byBurst = new Map<number, Array<{ op: "scrollTop" | "scrollBy"; delta: number }>>();
    for (const entry of writes) {
      const list = byBurst.get(entry.burst) ?? [];
      list.push({ op: entry.op, delta: entry.delta });
      byBurst.set(entry.burst, list);
    }
    let fightingBursts = 0;
    for (const [b, entries] of byBurst.entries()) {
      const posEntries = entries.filter((e) => e.delta > 300);
      const totalPos = posEntries.reduce((sum, e) => sum + e.delta, 0);
      const grew = (burstHeightDelta.get(b) ?? 0) + (burstHeightDelta.get(b - 1) ?? 0) + (burstHeightDelta.get(b - 2) ?? 0);
      const isPrependBurst = grew >= 2_000 || entries.some((e) => e.op === "scrollBy" && e.delta >= 2_000);
      const doubleCompensated = posEntries.length >= 2 && totalPos > grew + 600;
      const steadyScrollInterference = !isPrependBurst && entries.some((e) => e.op === "scrollTop" && Math.abs(e.delta) > 300);
      if (doubleCompensated || steadyScrollInterference) {
        fightingBursts += 1;
      }
    }

    const renderedRows = root.querySelectorAll("[id^='message:']").length;
    return {
      fightingBursts,
      renderedRows,
      maxFrameMs: Math.max(...frameDurations),
      writesCount: writes.length,
    };
  });

  const historyRequests = await fixtureRequests(page, CHANNEL_HISTORY_PAGES_RULE);

  // Must paginate through multiple older history pages instead of getting trapped by snap-backs.
  expect(historyRequests.length).toBeGreaterThanOrEqual(3);
  // No burst should suffer double-compensation or steady-scroll reading-anchor interference.
  expect(summary.fightingBursts).toBe(0);
  // Detached opening tail portals must be released once scrolled away from the tail.
  expect(summary.renderedRows).toBeLessThanOrEqual(25);
});
