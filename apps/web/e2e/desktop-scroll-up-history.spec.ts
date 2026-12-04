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
  requestedHistoryCursors,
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

async function openDocumentHistoryChannel(page: import("@playwright/test").Page, count: number) {
  const messages = buildDocumentChannelHistory(count);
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
  await expect(page.locator(".app-message-timeline [data-testid='virtuoso-item-list']")).toBeVisible();
}

test("desktop upward scrolling paginates older document history without double-compensation snap-backs or portal leaks", async ({ page }) => {
  await openDocumentHistoryChannel(page, 160);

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

test("opening an old channel pre-warms older history, shows an explicit earlier-messages cue, and paginates on scrollbar drag without wheel events", async ({ page }) => {
  await openDocumentHistoryChannel(page, 70);

  // Background pre-warm should fetch the first older page (beforeSequence = 61) automatically
  // right after open so the first upward scroll has zero network stall.
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(61))
    .toBe(true);

  // Scroll up purely via scrollbar drag (decreasing scrollTop with NO wheel/touch event).
  const timeline = page.locator(".app-message-timeline");
  await timeline.evaluate((el) => {
    el.scrollTop = Math.max(0, el.scrollTop - 320);
  });

  // Pre-warmed page (61) must commit without duplicating the request, and
  // continuing to the top must chain cleanly all the way to message 1.
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).filter((c) => c === 61).length)
    .toBe(1);
  await timeline.evaluate((el) => { el.scrollTop = 0; });
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(11))
    .toBe(true);
  await expect.poll(async () => {
    await timeline.evaluate((el) => { el.scrollTop = 0; });
    return await timeline.getByText("Turn 1:", { exact: false }).isVisible();
  }).toBe(true);
});

test("under-filled large channel with folded/short tail auto-fills the viewport while staying pinned at the bottom", async ({ page }) => {
  const baseMs = Date.parse(E2E_NOW);
  const agentSender = {
    kind: "agent" as const,
    identityId: "agent:antigravity",
    agentId: "agent:antigravity",
    agentName: "antigravity",
    label: "antigravity:1",
    instanceId: "inst-ag-autofill",
    channelInstanceId: "1",
    instanceLabel: "antigravity:1",
    userId: "e2e-user",
    email: "",
  };
  // 90 messages total: messages 1..80 are rich prose, while the newest 10 (81..90)
  // are compact work rows + 2 short one-liners that would leave >75% of a desktop viewport blank.
  const messages = Array.from({ length: 90 }, (_, index) => {
    const seq = index + 1;
    const sentAt = new Date(baseMs + seq * 30_000).toISOString();
    if (seq >= 81 && seq <= 88) {
      return {
        messageId: `short-tail-${seq}`,
        channelId: E2E_CHANNEL.id,
        sequence: seq,
        sentAt,
        reactions: [],
        annotations: [],
        attachments: [],
        from: agentSender,
        body: `Worked for ${seq - 75}s · 1 action`,
        metadata: {
          xmatrixProvenance: "activity",
          xmatrixActivity: {
            kind: "work",
            startedAt: sentAt,
            endedAt: new Date(baseMs + seq * 30_000 + 5_000).toISOString(),
            steps: [{ tool: "read", target: `f-${seq}.ts`, at: sentAt }],
          },
        },
      };
    }
    return {
      messageId: `short-tail-${seq}`,
      channelId: E2E_CHANNEL.id,
      sequence: seq,
      sentAt,
      reactions: [],
      annotations: [],
      attachments: [],
      from: seq % 2 === 0 ? agentSender : E2E_USER_SENDER,
      body: seq >= 89
        ? `Final short line ${seq}.`
        : `Section ${seq}: Earlier channel content filling the viewport cleanly above the tail.`,
    };
  });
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
  const timeline = page.locator(".app-message-timeline");

  // Auto-fill must load the older page (beforeSequence = 81) automatically so the screen
  // is filled with history instead of just the last couple lines, while keeping the
  // viewport anchored at the bottom (Final short line 90 visible, NEVER jumped to top).
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(81))
    .toBe(true);
  await expect(timeline.getByText("Final short line 90.", { exact: false })).toBeVisible();
  await expect(timeline.getByText("Section 79:", { exact: false })).toBeVisible();
  const scrollMetrics = await timeline.evaluate((el) => ({
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight + 200);
  expect(scrollMetrics.scrollHeight - scrollMetrics.scrollTop - scrollMetrics.clientHeight).toBeLessThanOrEqual(80);
});

test("boundary GitHub PR slip merge on upward scroll never jumps viewport to top or chains runaway pages", async ({ page }) => {
  const baseMs = Date.parse(E2E_NOW);
  const appSender = {
    kind: "app" as const,
    identityId: "app:github",
    userId: "app:github",
    label: "GitHub",
    email: "",
  };
  const agentSender = {
    kind: "agent" as const,
    identityId: "agent:antigravity",
    agentId: "agent:antigravity",
    agentName: "antigravity",
    label: "antigravity:1",
    instanceId: "inst-ag-slip",
    channelInstanceId: "1",
    instanceLabel: "antigravity:1",
    userId: "e2e-user",
    email: "",
  };
  // 120 messages: seq 110 (top of older page) and seq 111 (bottom of initial page) are
  // consecutive GitHub PR events that merge into a single `pull:` slip across the page boundary.
  const messages = Array.from({ length: 120 }, (_, index) => {
    const seq = index + 1;
    const sentAt = new Date(baseMs + seq * 45_000).toISOString();
    if (seq === 110 || seq === 111) {
      return {
        messageId: `slip-msg-${seq}`,
        channelId: E2E_CHANNEL.id,
        sequence: seq,
        sentAt,
        reactions: [],
        annotations: [],
        attachments: [],
        from: appSender,
        body: seq === 110
          ? "Opened PR LambdaLabsHQ/xmatrix#2680"
          : "CI passed on LambdaLabsHQ/xmatrix#2680",
        metadata: {
          xmatrixProvenance: "activity",
          xmatrixGitHub: {
            kind: "pull_request",
            event: seq === 110 ? "opened" : "status",
            state: seq === 110 ? "open" : "ci_passed",
            repository: "LambdaLabsHQ/xmatrix",
            number: 2680,
            title: "Fix large channel scroll",
            url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2680",
          },
        },
      };
    }
    return {
      messageId: `slip-msg-${seq}`,
      channelId: E2E_CHANNEL.id,
      sequence: seq,
      sentAt,
      reactions: [],
      annotations: [],
      attachments: [],
      from: seq % 2 === 0 ? agentSender : E2E_USER_SENDER,
      body: [
        `### Entry ${seq}`,
        ...Array.from({ length: 5 }, (_, line) => `- Detail ${seq}.${line + 1}: verifying boundary-merge prepend anchor stability.`),
      ].join("\n"),
    };
  });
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
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("Entry 120", { exact: false })).toBeVisible();

  // Wait for pre-warm of beforeSequence=111 so the boundary-merged prepend commits immediately
  // on upward scroll, then scroll up near the top of the initial 10-message page and verify
  // the viewport stays anchored in the 111..120 neighborhood instead of teleporting to Entry 61.
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(111))
    .toBe(true);
  await timeline.evaluate((el) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -400, bubbles: true, cancelable: true }));
    el.scrollTop = 180;
  });
  await page.waitForTimeout(300);

  const afterPrepend = await timeline.evaluate((el) => {
    const rootRect = el.getBoundingClientRect();
    const visibleText = Array.from(el.querySelectorAll<HTMLElement>("[id^='message:']"))
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.bottom > rootRect.top && rect.top < rootRect.bottom;
      })
      .map((node) => node.textContent ?? "")
      .join("\n");
    return {
      scrollTop: el.scrollTop,
      visibleText,
    };
  });

  // Must remain anchored in the initial tail (111..120), NEVER jumped to scrollTop≈0 (Entry 61)!
  expect(afterPrepend.scrollTop).toBeGreaterThan(1_500);
  expect(afterPrepend.visibleText).not.toContain("Entry 61");
  expect(afterPrepend.visibleText).toMatch(/Entry 11\d|Entry 120|2680/);
  // Must NOT have chained a runaway commit of the second page (which would advance earliestSequence to 11
  // and request beforeSequence = 11 after a single upward scroll).
  const cursors = await requestedHistoryCursors(page);
  expect(cursors).not.toContain(11);
});
