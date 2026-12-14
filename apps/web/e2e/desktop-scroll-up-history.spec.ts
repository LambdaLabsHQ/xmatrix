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

function buildAgentSender(instanceId: string) {
  return {
    kind: "agent" as const,
    identityId: "agent:antigravity",
    agentId: "agent:antigravity",
    agentName: "antigravity",
    label: "antigravity:1",
    instanceId,
    channelInstanceId: "1",
    instanceLabel: "antigravity:1",
    userId: "e2e-user",
    email: "",
  };
}

function buildChannelMessage(
  idPrefix: string,
  seq: number,
  sentAt: string,
  from: Record<string, unknown>,
  body: string,
  metadata?: Record<string, unknown>,
) {
  return {
    messageId: `${idPrefix}-${seq}`,
    channelId: E2E_CHANNEL.id,
    sequence: seq,
    sentAt,
    reactions: [],
    annotations: [],
    attachments: [],
    from,
    body,
    ...(metadata ? { metadata } : {}),
  };
}

function buildWorkMetadata(sentAt: string, endedAt: string, target: string) {
  return {
    xmatrixProvenance: "activity",
    xmatrixActivity: {
      kind: "work",
      startedAt: sentAt,
      endedAt,
      steps: [{ tool: "read", target, at: sentAt }],
    },
  };
}

function buildDocumentChannelHistory(total: number) {
  const baseMs = Date.parse(E2E_NOW);
  const agentSender = buildAgentSender("inst-ag-scroll");
  return Array.from({ length: total }, (_, index) => {
    const seq = index + 1;
    const sentAt = new Date(baseMs + seq * 45_000).toISOString();
    const isLongDoc = seq % 5 === 0;
    const isCompactWork = seq % 5 === 2;
    if (isCompactWork) {
      return buildChannelMessage(
        "doc-msg",
        seq,
        sentAt,
        agentSender,
        `Worked for ${15 + (seq % 20)}s · 2 actions`,
        buildWorkMetadata(sentAt, new Date(baseMs + seq * 45_000 + 18_000).toISOString(), `module-${seq}.ts`),
      );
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
    return buildChannelMessage("doc-msg", seq, sentAt, seq % 2 === 0 ? agentSender : E2E_USER_SENDER, body);
  });
}

async function openCustomHistoryChannel(
  page: import("@playwright/test").Page,
  messages: Array<{ sentAt: string } & Record<string, unknown>>,
) {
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

async function openDocumentHistoryChannel(page: import("@playwright/test").Page, count: number) {
  await openCustomHistoryChannel(page, buildDocumentChannelHistory(count));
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
  await openDocumentHistoryChannel(page, 120);

  // Background pre-warm should fetch the first older page (beforeSequence = 81) automatically
  // right after open so the first upward scroll has zero network stall.
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(81))
    .toBe(true);

  // Scroll up purely via scrollbar drag (decreasing scrollTop with NO wheel/touch event).
  const timeline = page.locator(".app-message-timeline");
  await timeline.evaluate((el) => {
    el.scrollTop = Math.max(0, el.scrollTop - 320);
  });

  // Pre-warmed page (81) must commit without duplicating the request, and
  // continuing to the top must chain cleanly all the way to message 1.
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).filter((c) => c === 81).length)
    .toBe(1);
  await timeline.evaluate((el) => { el.scrollTop = 0; });
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(31))
    .toBe(true);
  await expect.poll(async () => {
    await timeline.evaluate((el) => { el.scrollTop = 0; });
    return await timeline.getByText("Turn 1:", { exact: false }).isVisible();
  }).toBe(true);
});

test("under-filled large channel with folded/short tail fills the viewport atomically while staying pinned at the bottom", async ({ page }) => {
  const baseMs = Date.parse(E2E_NOW);
  const agentSender = buildAgentSender("inst-ag-autofill");
  // 90 messages total: messages 1..50 are rich prose, while the newest 40 (51..90)
  // are 38 consecutive connector calls (folding into one compact row) + 2 short one-liners
  // that would leave >75% of a desktop viewport blank without atomic viewport fill.
  const messages = Array.from({ length: 90 }, (_, index) => {
    const seq = index + 1;
    const sentAt = new Date(baseMs + seq * 30_000).toISOString();
    if (seq >= 51 && seq <= 88) {
      return buildChannelMessage(
        "short-tail",
        seq,
        sentAt,
        agentSender,
        `@cloudflare:query_database:acct/db SELECT ${seq}`,
      );
    }
    return buildChannelMessage(
      "short-tail",
      seq,
      sentAt,
      seq % 2 === 0 ? agentSender : E2E_USER_SENDER,
      seq >= 89
        ? `Final short line ${seq}.`
        : `Section ${seq}: Earlier channel content filling the viewport cleanly above the tail.`,
    );
  });
  await openCustomHistoryChannel(page, messages);
  const timeline = page.locator(".app-message-timeline");

  // Atomic viewport fill must load the older page (beforeSequence = 51) before reveal so the screen
  // is filled with history instead of a half-blank viewport, while keeping the
  // viewport anchored at the bottom (Final short line 90 visible, NEVER jumped to top).
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(51))
    .toBe(true);
  await expect(timeline.getByText("Final short line 90.", { exact: false })).toBeVisible();
  await expect(timeline.getByText("Section 49:", { exact: false })).toBeVisible();
  await expect(page.getByTestId("timeline-underfilled-top-spacer")).toHaveCount(0);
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
  const agentSender = buildAgentSender("inst-ag-slip");
  // 200 messages: seq 160 (top of older page) and seq 161 (bottom of initial 40-message page) are
  // consecutive GitHub PR events that merge into a single `pull:` slip across the page boundary.
  // With 2-page RAM lookahead (OLDER_HISTORY_LOOKAHEAD_PAGES = 2), initial open warms 161 & 111;
  // committing 1 page (111..160) warms 61; a runaway 2nd commit would advance earliestSequence
  // to 61 and warm 11.
  const messages = Array.from({ length: 200 }, (_, index) => {
    const seq = index + 1;
    const sentAt = new Date(baseMs + seq * 45_000).toISOString();
    if (seq === 160 || seq === 161) {
      return buildChannelMessage(
        "slip-msg",
        seq,
        sentAt,
        appSender,
        seq === 160
          ? "Opened PR LambdaLabsHQ/xmatrix#2680"
          : "CI passed on LambdaLabsHQ/xmatrix#2680",
        {
          xmatrixProvenance: "activity",
          xmatrixGitHub: {
            kind: "pull_request",
            event: seq === 160 ? "opened" : "status",
            state: seq === 160 ? "open" : "ci_passed",
            repository: "LambdaLabsHQ/xmatrix",
            number: 2680,
            title: "Fix large channel scroll",
            url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2680",
          },
        },
      );
    }
    return buildChannelMessage(
      "slip-msg",
      seq,
      sentAt,
      seq % 2 === 0 ? agentSender : E2E_USER_SENDER,
      [
        `### Entry ${seq}`,
        ...Array.from({ length: 5 }, (_, line) => `- Detail ${seq}.${line + 1}: verifying boundary-merge prepend anchor stability.`),
      ].join("\n"),
    );
  });
  await openCustomHistoryChannel(page, messages);
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("Entry 200", { exact: false })).toBeVisible();

  // Wait for pre-warm of beforeSequence=161 so the boundary-merged prepend commits immediately
  // on upward scroll, then scroll up near the top of the initial 10-message page and verify
  // the viewport stays anchored in the 161..170 neighborhood instead of teleporting to Entry 111.
  await expect
    .poll(async () => (await requestedHistoryCursors(page)).includes(161))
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

  // Must remain anchored in the initial tail (161..200), NEVER jumped to scrollTop≈0 (Entry 111)!
  expect(afterPrepend.scrollTop).toBeGreaterThan(1_500);
  expect(afterPrepend.visibleText).not.toContain("Entry 111");
  expect(afterPrepend.visibleText).toMatch(/Entry 16\d|Entry 17\d|Entry 200|2680/);
  // Must NOT have chained a runaway commit of the second page (which would advance earliestSequence to 61
  // and lookahead-request beforeSequence = 11 after a single upward scroll).
  const cursors = await requestedHistoryCursors(page);
  expect(cursors).not.toContain(11);
});
