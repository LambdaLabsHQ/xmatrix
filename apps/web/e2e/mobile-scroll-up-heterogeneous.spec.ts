import { expect, test } from "./fixtures";
import { fixtureJson } from "./in-page-api-fixtures";
import { IPHONE_USER_AGENT, recordListCorrections } from "./list-corrections";
import {
  E2E_CHANNEL,
  E2E_MOBILE_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

test.use({
  ...E2E_MOBILE_CONTEXT,
  userAgent: IPHONE_USER_AGENT,
});

const AGENT_SENDER = {
  kind: "agent" as const,
  identityId: "agent:antigravity",
  agentId: "agent:antigravity",
  agentName: "antigravity",
  label: "antigravity:6",
  instanceId: "inst-ag-6",
  channelInstanceId: "6",
  instanceLabel: "antigravity:6",
  userId: "e2e-user",
  email: "",
};

function makeHeterogeneousChannel() {
  const messages: Record<string, unknown>[] = [];
  let seq = 1;
  const push = (msg: Record<string, unknown>) => {
    const id = `msg-${seq}`;
    messages.push({
      messageId: id,
      channelId: E2E_CHANNEL.id,
      sequence: seq,
      sentAt: new Date(Date.parse(E2E_NOW) + seq * 60_000).toISOString(),
      reactions: [],
      annotations: [],
      attachments: [],
      ...msg,
    });
    seq += 1;
  };

  // Top: huge pinned live document (#109-like ~1200px tall) + PR/commit cards
  push({
    from: AGENT_SENDER,
    body: [
      "## Agent 文档化控制方案（实时文档）",
      "",
      ...Array.from({ length: 28 }, (_, i) => `- 规则条款 ${i + 1}：纯函数式声明 Runtime = f(Doc)，包含详细边界说明、多实例槽位、交接、停机与编辑约束。`),
    ].join("\n"),
  });
  for (let i = 0; i < 3; i += 1) {
    push({
      from: E2E_USER_SENDER,
      body: `Top card ${i + 1}: ` + "Long technical context describing commit checks and release status. ".repeat(4),
    });
  }

  // Middle: 32 consecutive compact `worked for` rows (~22px each)
  for (let i = 0; i < 32; i += 1) {
    const start = new Date(Date.parse(E2E_NOW) + (10 + i) * 60_000).toISOString();
    const end = new Date(Date.parse(E2E_NOW) + (10 + i) * 60_000 + 38_000).toISOString();
    push({
      from: AGENT_SENDER,
      body: `Worked for ${20 + i}s · ${(i % 3) + 1} action`,
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt: start,
          endedAt: end,
          steps: [{ tool: "read", target: `file-${i}.ts`, at: start }],
        },
      },
    });
  }

  // Bottom: tall cards & multi-paragraph summaries (~180-450px each)
  for (let i = 0; i < 12; i += 1) {
    push({
      from: i % 2 === 0 ? AGENT_SENDER : E2E_USER_SENDER,
      body: `Bottom block ${i + 1}:\n\n` + Array.from(
        { length: 6 },
        (_, j) => `- Detailed summary bullet ${j + 1} covering PR merge, CI checks, beta web release, and live verification.`,
      ).join("\n"),
    });
  }
  return messages;
}

test("iPhone upward scrolling through compact work rows to tall top doc never snaps back or traps", async ({ page }) => {
  await recordListCorrections(page);
  const messages = makeHeterogeneousChannel();
  const channel = {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: String(messages.at(-1)!.sentAt),
  };

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  const humanSocket = await routeHumanSocket(page, () => {});
  await fixtureJson(page, "hetero-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages,
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", {
    waitUntil: "domcontentloaded",
  });
  await conversationOpened(page);

  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("Bottom block 12:", { exact: false })).toBeVisible();

  // Stream live tail updates periodically while the reader swipes upward, mirroring
  // an active Agent working at the bottom of the channel.
  let liveTick = 0;
  const liveInterval = setInterval(() => {
    liveTick += 1;
    const tail = messages.at(-1)!;
    humanSocket.send({
      type: "channel_message_updated",
      channelId: channel.id,
      message: {
        ...tail,
        body: `${String(tail.body)}\n- Live streaming update #${liveTick} while reader scrolls upward.`,
        editedAt: new Date(Date.parse(String(tail.sentAt)) + liveTick * 1_000).toISOString(),
        editedBy: AGENT_SENDER,
      },
    });
  }, 150);

  let report: {
    trace: Array<{
      tag: string;
      scrollTop: number;
      scrollHeight: number;
      marginTop: string;
      paddingTop: string;
      firstVisibleId: string;
      firstVisibleSeq: number;
      firstVisibleTop: number;
    }>;
  };
  try {
    report = await timeline.evaluate(async (root) => {
      const probe = window as unknown as { listCorrections: string[]; readerScrolling: boolean };
      probe.listCorrections.length = 0;
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
      const snapshot = (tag: string) => {
        const list = root.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']");
        const rootTop = root.getBoundingClientRect().top;
        let firstVisibleId = "";
        let firstVisibleSeq = -1;
        let firstVisibleTop = 0;
        for (const row of root.querySelectorAll<HTMLElement>("[id^='message:msg-']")) {
          const r = row.getBoundingClientRect();
          if (r.bottom > rootTop + 2) {
            firstVisibleId = row.id;
            firstVisibleSeq = Number(row.id.replace("message:msg-", ""));
            firstVisibleTop = Math.round(r.top - rootTop);
            break;
          }
        }
        return {
          tag,
          scrollTop: Math.round(root.scrollTop),
          scrollHeight: Math.round(root.scrollHeight),
          marginTop: list?.style.marginTop || "0px",
          paddingTop: list?.style.paddingTop || "0px",
          firstVisibleId,
          firstVisibleSeq,
          firstVisibleTop,
        };
      };

      const trace: ReturnType<typeof snapshot>[] = [snapshot("start")];

      // Simulate realistic iPhone upward swipes with pauses between swipes
      for (let swipe = 0; swipe < 14; swipe += 1) {
        root.dispatchEvent(new Event("touchstart", { bubbles: true }));
        for (let step = 0; step < 8; step += 1) {
          root.dispatchEvent(new Event("touchmove", { bubbles: true }));
          probe.readerScrolling = true;
          root.scrollTop = Math.max(0, root.scrollTop - 110);
          probe.readerScrolling = false;
          await frame();
        }
        root.dispatchEvent(new Event("touchend", { bubbles: true }));
        for (let m = 0; m < 4; m += 1) {
          probe.readerScrolling = true;
          root.scrollTop = Math.max(0, root.scrollTop - 40);
          probe.readerScrolling = false;
          await frame();
        }
        trace.push(snapshot(`after-swipe-${swipe + 1}`));
        // Pause 180ms between swipes (past Virtuoso's 100ms isScrolling timeout)
        await sleep(180);
        await frame();
        await frame();
        trace.push(snapshot(`after-pause-${swipe + 1}`));
        if (root.scrollTop <= 0 && trace.at(-1)!.firstVisibleSeq === 1) break;
      }

      return { trace };
    });
  } finally {
    clearInterval(liveInterval);
  }

  // Must reach message #1 at the top, and never snap backward after any pause or swipe!
  const last = report.trace.at(-1)!;
  expect(last.firstVisibleSeq, JSON.stringify(report.trace)).toBe(1);
  expect(last.scrollTop, JSON.stringify(report.trace)).toBe(0);
  for (let i = 1; i < report.trace.length; i += 1) {
    const prev = report.trace[i - 1]!;
    const curr = report.trace[i]!;
    expect(
      curr.firstVisibleSeq,
      `${prev.tag} -> ${curr.tag}: ${JSON.stringify([prev, curr])}`,
    ).toBeLessThanOrEqual(prev.firstVisibleSeq + 1);
  }
});
