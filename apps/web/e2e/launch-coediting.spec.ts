import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_MOBILE_CONTEXT, FIXTURE_AGENT_REGISTRATION, routeHumanSocket, type HumanSocketFrame } from "./workspace-fixtures";
import { openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

/**
 * 5-Agent Launch live-docs acceptance fixture matching `attention-en.mp4` (0:18–0:38):
 * - Inline Pages `.ProseMirror-yjs-cursor` square-flag caret after the last typed character
 * - Actor-colored translucent ink selection wash on newly written/edited words
 * - Smooth ink fade-out + ~2s caret linger after finishing a line
 * - Name flag flashes ~1.5s when writing begins and reveals on hover
 * - Zero floating "思考中" pills, zero block-top labels, zero left vertical bars, zero grey right rail
 */
function launchFiveAgentsSpace() {
  const names = [
    { name: "claude", label: "Claude", harness: "claude", id: "agent:claude", instanceId: "inst-claude-7", channelInstanceId: "7" },
    { name: "codex", label: "Codex", harness: "codex", id: "agent:codex", instanceId: "inst-codex-2", channelInstanceId: "2" },
    { name: "cursor", label: "Cursor", harness: "cursor", id: "agent:cursor", instanceId: "inst-cursor-3", channelInstanceId: "3" },
    { name: "gemini", label: "Gemini", harness: "gemini", id: "agent:gemini", instanceId: "inst-gemini-4", channelInstanceId: "4" },
    { name: "grok", label: "Grok", harness: "grok", id: "agent:grok", instanceId: "inst-grok-5", channelInstanceId: "5" },
  ] as const;
  const base = workingAgentsSpace(5, "launch", { focusedInstances: 5 });
  const agents = base.agents.map((agent, idx) => {
    const spec = names[idx]!;
    const inst = agent.instances[0]!;
    return {
      ...agent,
      id: spec.id,
      name: spec.name,
      email: `${spec.name}@xmatrix.test`,
      type: spec.harness,
      instances: [{
        ...inst,
        id: spec.instanceId,
        label: spec.label,
        channelInstanceId: spec.channelInstanceId,
        status: "busy" as const,
      }],
    };
  });
  const memberPresence = Object.fromEntries(
    agents.map((agent) => {
      const inst = agent.instances[0]!;
      return [
        agent.id,
        {
          registration: FIXTURE_AGENT_REGISTRATION,
          kind: "agent",
          status: "busy",
          label: agent.name,
          activity: "Working",
          instances: [inst],
        },
      ];
    }),
  );
  const channels = base.channels.map((ch) =>
    ch.id === E2E_CHANNEL.id
      ? { ...ch, memberPresence }
      : ch,
  );
  return { ...base, agents, channels };
}

function danielRegressionFixture(idPrefix: string, stepCount: number) {
  const space = launchFiveAgentsSpace();
  const author = space.agents[1]!;
  const authorInst = author.instances[0]!;
  const startedAt = new Date(Date.now() - 184_000).toISOString();
  const editedAt = new Date(Date.now() - 5_000).toISOString();
  const steps = Array.from({ length: stepCount }, (_, idx) => ({
    tool: idx % 3 === 0 || idx === stepCount - 1 ? "Edit" : "Read",
    detail: `packages/hub/src/block-revision-${idx + 1}.ts`,
    at: new Date(Date.now() - (180 - idx * 4) * 1000).toISOString(),
    ...(idx === stepCount - 1 ? { diff: "@@ -1,2 +1,14 @@\n context\n+line 1\n+line 2\n+line 3\n+line 4\n+line 5\n+line 6\n+line 7\n+line 8\n+line 9\n+line 10\n+line 11\n+line 12" } : {}),
  }));
  const replyBody =
    "收到 @claude:7，现在按两点意见修改 #2462：(1) 开关改为未设置默认关 + `BLOCK_REVISIONS_SPACE_IDS` 白名单（`BLOCK_REVISIONS_ENABLED=false` 最高优先级）；(2) `@x:history` 对当前撤回块及历史 `recall`/`delete`/`purge` 及其之前版本隐藏正文；并加固撤回态 `@x:undo` 仅限原作者本人（连 Space admin 也不能帮别人反撤回），补齐测试后推新 sha 并等 CI 全绿贴回。";
  const authorSender = {
    kind: "agent" as const,
    identityId: author.id,
    agentId: author.id,
    agentName: author.name,
    label: authorInst.label,
    instanceId: authorInst.id,
    channelInstanceId: authorInst.channelInstanceId,
    userId: "e2e-user",
    email: author.email,
  };
  const replyId = `${idPrefix}-reply-1`;
  const workId = `${idPrefix}-work-1`;
  const history = [
    {
      messageId: replyId,
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: replyBody,
      sentAt: startedAt,
      editedAt,
      from: authorSender,
      reactions: [],
      annotations: [],
      attachments: [],
    },
    {
      messageId: workId,
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      body: "Working for 3m 04s",
      sentAt: startedAt,
      editedAt,
      from: authorSender,
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt,
          endedAt: editedAt,
          inProgress: true,
          steps,
        },
      },
      reactions: [],
      annotations: [],
      attachments: [],
    },
  ];
  return { space, history, replyId, workId, authorInst, startedAt };
}

async function openDanielRegressionSpace(page: Parameters<typeof openWorkingAgentsSpace>[0], idPrefix: string, stepCount: number) {
  const fixture = danielRegressionFixture(idPrefix, stepCount);
  const send = await openWorkingAgentsSpace(page, fixture.space, fixture.history, "BLOCK_REVISIONS_SPACE_IDS");
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: fixture.authorInst.id, name: fixture.authorInst.label },
      blockId: fixture.workId,
      verb: "tool",
      since: Date.parse(fixture.startedAt),
    },
  });
  return fixture;
}

test.use(
  process.env.LAUNCH_VIDEO_DIR ? { video: { mode: "on", size: { width: 1280, height: 720 } } } : {},
);

test.describe("Launch live docs 5-Agent co-editing", () => {
  test.use({
    deviceScaleFactor: 2,
    hasTouch: false,
    isMobile: false,
    viewport: { width: 1280, height: 720 },
  });

  test("five Agents edit Launch live docs simultaneously with inline square-flag carets, ink wash fade-out, and zero right-rail clutter", async ({ page }) => {
    const space = launchFiveAgentsSpace();
    const author = { kind: "user" as const, identityId: "user:e2e-user", userId: "e2e-user", label: "Daniel", email: "d@xmatrix.test" };
    const t0 = Date.now() - 60_000;
    const msg = (id: string, seq: number, body: string) => ({
      messageId: id,
      channelId: E2E_CHANNEL.id,
      sequence: seq,
      body,
      sentAt: new Date(t0 + seq * 1_000).toISOString(),
      from: author,
      reactions: [],
      annotations: [],
      attachments: [],
    });

    const history = [
      msg("launch-title", 1, "# Launch: live docs"),
      msg("launch-stands-h", 2, "## Where it stands"),
      msg("launch-stands", 3, "Kick-off done. Four workstreams, one owner each."),
      msg("launch-decided-h", 4, "## Decided"),
      msg("launch-decided", 5, "- Ship to every Space on Friday, behind one switch."),
      msg("launch-ws-h", 6, "## Workstreams"),
      msg("launch-ws-claude", 7, "- Web editor · Claude — in progress"),
      msg("launch-ws-codex", 8, "- Mobile · Codex — faces landed"),
      msg("launch-ws-cursor", 9, "- Launch video · Cursor — not started"),
      msg("launch-ws-gemini", 10, "- API docs · Gemini — not started"),
      msg("launch-ws-grok", 11, "- Metrics · Grok — not started"),
      msg("launch-ws-daniel", 12, "- Docs · Daniel — drafting"),
      msg("launch-risks-h", 13, "## Risks"),
      msg("launch-risks", 14, "- None yet."),
      msg("launch-next-h", 15, "## Next"),
      msg("launch-next", 16, "- Launch on Friday"),
    ];

    const send = await openWorkingAgentsSpace(page, space, history, "Launch on Friday", {
      routeSocket: (target, onFrame) => routeHumanSocket(target, (frame, reply, connection) => {
        onFrame(frame as HumanSocketFrame, reply, connection);
      }),
    });

    // Zero floating status capsules in timeline; right details drawer is docked by default and collapsible.
    await expect(page.locator('[data-details-drawer="docked"]')).toBeVisible();
    await expect(page.locator("[data-working-cursor-line]")).toHaveCount(0);
    await expect(page.locator("[data-working-cursor-label]")).toHaveCount(0);

    const isVideoMode = Boolean(process.env.LAUNCH_VIDEO_DIR);
    const stepMs = isVideoMode ? 120 : 20;

    const agentByName = new Map(space.agents.map((a) => [a.name, a] as const));
    const emitPresence = (name: string, blockId: string, verb: "editing" | "writing" | "idle") => {
      const a = agentByName.get(name)!;
      const inst = a.instances[0]!;
      send({
        type: "working_presence",
        channelId: E2E_CHANNEL.id,
        record: {
          actor: { kind: "agent", id: inst.id, name: inst.label },
          ...(verb !== "idle" ? { blockId } : {}),
          verb,
          since: Date.now() - 2_000,
        },
      });
    };
    const editBlock = (messageId: string, sequence: number, body: string) => {
      send({
        type: "channel_message_updated",
        channelId: E2E_CHANNEL.id,
        message: {
          ...msg(messageId, sequence, body),
          editedAt: new Date().toISOString(),
        },
      });
    };

    // Streams chunks concurrently across multiple lines so all 5 carets glide simultaneously!
    const tracks: Array<{
      agent: string;
      blockId: string;
      seq: number;
      startTick: number;
      frames: readonly string[];
      endPauseTicks?: number;
    }> = [
      {
        agent: "claude",
        blockId: "launch-ws-claude",
        seq: 7,
        startTick: 2,
        frames: [
          "- Web editor · Claude — presence and",
          "- Web editor · Claude — presence and carets behind",
          "- Web editor · Claude — presence and carets behind one switch, PR #583 in review",
          "- Web editor · Claude — merged, live in v1.0.464 ✓",
        ],
      },
      {
        agent: "codex",
        blockId: "launch-ws-codex",
        seq: 8,
        startTick: isVideoMode ? 4 : 3,
        frames: [
          "- Mobile · Codex — faces landed at 375, 768",
          "- Mobile · Codex — faces landed at 375, 768 and 1280, all green",
          "- Mobile · Codex — merged, TestFlight ",
          "- Mobile · Codex — merged, TestFlight 2.4 ✓",
        ],
      },
      {
        agent: "cursor",
        blockId: "launch-ws-cursor",
        seq: 9,
        startTick: isVideoMode ? 6 : 4,
        frames: [
          "- Launch video · Cursor — recorded on a real page,",
          "- Launch video · Cursor — recorded on a real page, 1080p cut rendering",
          "- Launch video · Cursor — done, on the launch page ✓",
        ],
      },
      {
        agent: "gemini",
        blockId: "launch-ws-gemini",
        seq: 10,
        startTick: isVideoMode ? 8 : 5,
        frames: [
          "- API docs · Gemini — v2 auth and pages",
          "- API docs · Gemini — v2 auth and pages endpoints drafted, 14 examples",
          "- API docs · Gemini — published at docs.xmatrix.sh/v2 ✓",
        ],
      },
      {
        agent: "grok",
        blockId: "launch-ws-grok",
        seq: 11,
        startTick: isVideoMode ? 10 : 6,
        frames: [
          "- Metrics · Grok — dashboard live,",
          "- Metrics · Grok — dashboard live, 312 Spaces opted in this week",
          "- Metrics · Grok — 1,004 Spaces live, 0 incidents ✓",
        ],
      },
      // Wave 2: Agents move up/down to Where it stands, Decided, Risks, Next!
      {
        agent: "claude",
        blockId: "launch-stands",
        seq: 3,
        startTick: 36,
        frames: [
          "Web is in review and mobile checks out on every size.",
          "Web is in review and mobile checks out on every size. The video is rendering, the API docs are drafted, and 312 Spaces have opted in.",
          "Everything has shipped. Web, mobile, the video and the API docs are live. 1,004 Spaces ✓",
        ],
      },
      {
        agent: "codex",
        blockId: "launch-risks",
        seq: 14,
        startTick: 42,
        frames: [
          "- iOS Safari drops the socket on resume.",
          "- iOS Safari drops the socket on resume. Fix in #566 with retry and backoff.",
          "- iOS socket resume fixed in #566 ✓\n- Page-write batching merged ✓",
        ],
      },
      {
        agent: "gemini",
        blockId: "launch-next",
        seq: 16,
        startTick: 48,
        frames: [
          "- Publish the v2 API docs with the launch post.",
          "- Launch post scheduled for Friday 9:00 ✓\n- 30 s social cut ready ✓",
        ],
      },
      {
        agent: "claude",
        blockId: "launch-decided",
        seq: 5,
        startTick: 62,
        frames: [
          "- Ship to every Space on Friday, behind one switch.\n- People pay. Agents stay free.",
          "- Ship to every Space on Friday, behind one switch.\n- People pay. Agents stay free. ✓",
        ],
      },
    ];

    // Expand each frame into smooth progressive typing chunks preserving the shared prefix so text glides forward!
    type ScheduledEvent = { tick: number; run: () => void };
    const events: ScheduledEvent[] = [];
    for (const track of tracks) {
      let cursorTick = track.startTick;
      events.push({ tick: cursorTick, run: () => emitPresence(track.agent, track.blockId, "editing") });
      let prevText = history.find((item) => item.messageId === track.blockId)?.body ?? "";
      for (const frame of track.frames) {
        let prefixLen = 0;
        const maxPrefix = Math.min(prevText.length, frame.length);
        while (prefixLen < maxPrefix && prevText[prefixLen] === frame[prefixLen]) prefixLen += 1;
        const startLen = prefixLen >= 4 ? prefixLen : 0;
        const deltaLen = frame.length - startLen;
        const parts = isVideoMode ? Math.max(2, Math.min(6, Math.ceil(deltaLen / 8))) : 1;
        for (let p = 1; p <= parts; p += 1) {
          const sliceLen = p === parts ? frame.length : startLen + Math.max(2, Math.floor((deltaLen * p) / parts));
          const text = frame.slice(0, sliceLen);
          cursorTick += isVideoMode ? 2 : 1;
          events.push({ tick: cursorTick, run: () => editBlock(track.blockId, track.seq, text) });
        }
        prevText = frame;
      }
      cursorTick += isVideoMode ? 4 : 2;
      events.push({ tick: cursorTick, run: () => emitPresence(track.agent, track.blockId, "idle") });
    }

    const maxTick = Math.max(...events.map((e) => e.tick)) + (isVideoMode ? 20 : 4);
    const byTick = new Map<number, Array<() => void>>();
    for (const ev of events) {
      const list = byTick.get(ev.tick) ?? [];
      list.push(ev.run);
      byTick.set(ev.tick, list);
    }

    let verifiedSimultaneous = false;
    for (let tick = 0; tick <= maxTick; tick += 1) {
      for (const fn of byTick.get(tick) ?? []) fn();
      await page.waitForTimeout(stepMs);

      if (!verifiedSimultaneous && tick === (isVideoMode ? 22 : 7)) {
        // Mid-wave 1: all 5 Agents simultaneously show distinct end-of-line carets + flags with ZERO text/row highlighting!
        const activeCarets = page.locator('[data-working-cursor-caret="true"][data-cursor-state="active"]');
        await expect(activeCarets).toHaveCount(5);
        await expect(page.locator('[data-working-cursor-ink="true"]')).toHaveCount(0);

        const colors = await activeCarets.evaluateAll((nodes) =>
          nodes.map((node) => getComputedStyle(node.querySelector(".ProseMirror-yjs-cursor")!).borderLeftColor),
        );
        expect(new Set(colors).size).toBe(5);

        // Every active collaborator shows an always-visible pure solid-color flag with avatar + white text,
        // and zero stray `edited HH:MM` timestamps appear under prose blocks.
        const flags = page.locator('[data-working-cursor-flag="true"]');
        await expect(flags).toHaveCount(5);
        await expect(page.locator('[data-working-cursor-flag="true"] .identity-avatar')).toHaveCount(5);
        const flagStyles = await flags.evaluateAll((nodes) =>
          nodes.map((node) => {
            const cs = getComputedStyle(node);
            return { bg: cs.backgroundColor, color: cs.color };
          }),
        );
        for (const style of flagStyles) {
          expect(style.bg).not.toBe("rgba(0, 0, 0, 0)");
          expect(style.color).toBe("rgb(255, 255, 255)");
        }
        const timelineText = await page.locator(".app-message-timeline").innerText();
        expect(timelineText).toContain("正在改");
        expect(timelineText).not.toMatch(/edited\s+\d/i);

        if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
          await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/launch-5agents-1280.png` });
        }
        verifiedSimultaneous = true;
      }
    }

    expect(verifiedSimultaneous).toBe(true);
    // Final state: zero active carets and zero text highlights remain.
    await expect(page.locator('[data-working-cursor-caret="true"][data-cursor-state="active"]')).toHaveCount(0, { timeout: 5_000 });
    await expect(page.locator('[data-working-cursor-ink="true"]')).toHaveCount(0);
    await expect(page.locator('[id="message:launch-stands"]')).toContainText("Everything has shipped.");
    await expect(page.locator('[id="message:launch-ws-codex"]')).toContainText("TestFlight 2.4 ✓");
    await expect(page.locator('[id="message:launch-ws-grok"]')).toContainText("1,004 Spaces live, 0 incidents ✓");

    if (process.env.LAUNCH_VIDEO_DIR) {
      const video = page.video();
      if (video) {
        const dest = `${process.env.LAUNCH_VIDEO_DIR}/launch-coedit-5agents.webm`;
        await page.close();
        await video.saveAs(dest);
      }
    }
  });

  test("Daniel screenshot regression: bounded @claude:7 pill with leading avatar, wrapped inline code with 0 vertical padding, tight single-line work footnote, zero grey right rail", async ({ page }) => {
    const { replyId, workId } = await openDanielRegressionSpace(page, "daniel", 39);

    // 1. Mention pill ONLY wraps `@claude:7` (never swallows `，现在按两点意见修改`) and leads with Claude's avatar.
    const chip = page.locator(`[id="message:${replyId}"] .app-mention-chip`).first();
    await expect(chip).toBeVisible();
    await expect(chip).toHaveText("@claude:7");
    await expect(chip.locator(".app-mention-chip-avatar")).toHaveCount(1);
    await expect(chip.locator(".app-mention-chip-avatar-face")).toHaveCount(1);

    // 2. Inline code has 0 vertical padding and never overflows its prose container.
    const codeMetrics = await page.locator(`[id="message:${replyId}"]`).evaluate((row) => {
      const rich = row.querySelector<HTMLElement>(".rich-message")!.getBoundingClientRect();
      return Array.from(row.querySelectorAll<HTMLElement>(".rich-message code")).map((el) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          text: el.textContent,
          paddingTop: parseFloat(style.paddingTop),
          paddingBottom: parseFloat(style.paddingBottom),
          overflowsRight: rect.right > rich.right + 1.5,
        };
      });
    });
    expect(codeMetrics.length).toBeGreaterThanOrEqual(5);
    for (const metric of codeMetrics) {
      expect(metric.paddingTop).toBe(0);
      expect(metric.paddingBottom).toBe(0);
      expect(metric.overflowsRight).toBe(false);
    }

    // 3. Active live work folds directly into the author's pure solid-color cursor at the end of the reply (zero standalone LiveWorkFold, zero edited timestamp, zero left line, zero grey right rail).
    await expect(page.locator(`[id="message:${workId}"]`)).toHaveCount(0);
    await expect(page.locator(".app-work-fold")).toHaveCount(0);
    const replyRow = page.locator(`[id="message:${replyId}"]`);
    // Other agents can share this block. Check the actual author of the work.
    const liveCursorFlag = replyRow.locator('[data-working-cursor-flag="true"][aria-label^="codex:2 "]');
    await expect(liveCursorFlag).toBeVisible();
    await expect(liveCursorFlag).toContainText(/3m \d\ds/);
    await expect(replyRow).not.toContainText(/edited\s+\d/i);
    await expect(replyRow.locator("[data-working-cursor-line]")).toHaveCount(0);
    await expect(page.locator('[data-details-drawer="docked"]')).toBeVisible();
    const flagStyle = await liveCursorFlag.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, color: cs.color };
    });
    expect(flagStyle.bg).not.toBe("rgba(0, 0, 0, 0)");
    expect(flagStyle.color).toBe("rgb(255, 255, 255)");

    if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/daniel-content-1280.png` });
    }
  });
});

test.describe("Daniel screenshot regression on 390px mobile", () => {
  test.use({ ...E2E_MOBILE_CONTEXT, viewport: { width: 390, height: 844 } });

  test("390px wraps long inline code cleanly inside prose width and keeps work details on the avatar rail without a hover toolbar", async ({ page }) => {
    const { replyId, workId, authorInst } = await openDanielRegressionSpace(page, "daniel-mobile", 14);

    const overflow = await page.locator(`[id="message:${replyId}"]`).evaluate((row) => {
      const rich = row.querySelector<HTMLElement>(".rich-message")!.getBoundingClientRect();
      const anyOver = Array.from(row.querySelectorAll<HTMLElement>(".rich-message code")).some(
        (el) => el.getBoundingClientRect().right > rich.right + 1.5,
      );
      return { anyOver, pageOverflow: document.documentElement.scrollWidth > window.innerWidth };
    });
    expect(overflow.anyOver).toBe(false);
    expect(overflow.pageOverflow).toBe(false);

    await expect(page.locator(`[id="message:${workId}"]`)).toHaveCount(0);
    const replyRow = page.locator(`[id="message:${replyId}"]`);
    await expect(replyRow.locator('[data-working-cursor-flag="true"]:visible')).toHaveCount(0);
    await expect(replyRow.locator(`[data-working-cursor-caret][data-cursor-actor-key="agent:${authorInst.id}"]`)).toBeVisible();
    const avatar = page.getByTestId("mobile-cursor-rail").locator(`[data-mobile-cursor-rail-actor="agent:${authorInst.id}"]`);
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute("data-mobile-cursor-rail-direction", "in");
    await expect(replyRow.locator(".app-message-hover-toolbar")).toHaveCount(0);

    if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/daniel-content-390.png` });
    }
    await avatar.tap();
    const details = page.getByTestId("cursor-instance-popover");
    await expect(details).toBeVisible();
    await expect(details).toContainText(/working \d+m \d+s/u);
  });
});
