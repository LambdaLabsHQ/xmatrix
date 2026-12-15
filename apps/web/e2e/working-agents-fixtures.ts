import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureJson,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

/** `count` messages in one Channel, oldest first, one second apart. */
export function channelHistory(count: number, idPrefix: string, body: (row: number) => string, channelId = E2E_CHANNEL.id) {
  return Array.from({ length: count }, (_, index) => ({
    messageId: `${idPrefix}-${index + 1}`,
    channelId,
    sequence: index + 1,
    body: body(index + 1),
    sentAt: new Date(Date.parse(E2E_NOW) + index * 1_000).toISOString(),
    from: E2E_USER_SENDER,
    reactions: [],
    annotations: [],
    attachments: [],
  }));
}

/** A Space of busy Agents; optionally share #general among several working Instances. */
export function workingAgentsSpace(count: number, prefix: string, options: { focusedInstances?: number; intent?: string } = {}) {
  const focused = Math.max(1, Math.min(count, options.focusedInstances ?? 1));
  const activities = new Map<number, string>();
  const channelId = (index: number) => (index >= focused ? `channel-${prefix}-${index}` : E2E_CHANNEL.id);
  const instance = (index: number, activity: string) => ({
    id: `instance-${prefix}-${index}`,
    channelInstanceId: String(index < focused ? index + 1 : 1),
    label: `agent${index}:${index < focused ? index + 1 : 1}`,
    channelId: channelId(index),
    connectedAt: E2E_NOW,
    lastSeenAt: E2E_NOW,
    status: "busy",
    activity,
    ...(index < focused && options.intent ? { intent: options.intent } : {}),
  });
  const agents = Array.from({ length: count }, (_, index) => ({
    id: `agent:${prefix}-${index}`,
    userId: "e2e-user",
    name: `agent${index}`,
    type: "codex",
    lifetime: "long",
    email: `agent${index}@xmatrix.test`,
    metadata: {},
    connectedAt: E2E_NOW,
    lastSeenAt: E2E_NOW,
    status: "busy",
    channelId: channelId(index),
    instances: [instance(index, "Working")],
  }));
  const channel = (index: number, activity: string) => ({
    ...E2E_CHANNEL,
    id: channelId(index),
    name: index >= focused ? `${prefix}-${index}` : E2E_CHANNEL.name,
    messageCount: 40,
    historyHeadSequence: 40,
    lastMessageSequence: 40,
    updatedAt: new Date(Date.parse(E2E_NOW) - (index >= focused ? index : 0) * 60_000).toISOString(),
    memberPresence: Object.fromEntries((index < focused ? agents.slice(0, focused).map((_, slot) => slot) : [index])
      .map(slot => {
        const currentActivity = slot === index ? activity : activities.get(slot) ?? "Working";
        return [agents[slot].id, { registration: FIXTURE_AGENT_REGISTRATION,
          kind: "agent", status: "busy", label: agents[slot].name, activity: currentActivity,
          instances: [instance(slot, currentActivity)],
        }];
      })),
  });
  /** What the Hub sends for one status report: the Agent card and the whole Channel. */
  const report = (index: number, activity: string) => {
    activities.set(index, activity);
    return [
      { type: "enhanced_presence", agent: { ...agents[index], activity, instances: [instance(index, activity)] } },
      { type: "channel_updated", channel: channel(index, activity) },
    ];
  };
  return { channelId, agents, channels: agents.flatMap((_, index) =>
    index === 0 || index >= focused ? [channel(index, "Working")] : []), report };
}

/**
 * Opens #general of a working-Agents Space with `messages` as its history and
 * returns the Human socket's send, once `lastRowText` is on screen.
 */
export async function openWorkingAgentsSpace(
  page: Page,
  space: ReturnType<typeof workingAgentsSpace>,
  messages: unknown[],
  lastRowText: string,
  options: { routeSocket?: typeof routeHumanSocket; initialAgentList?: typeof space.agents;
    hasMore?: boolean;
    /** The spec's own answers, registered after the shared stubs so they win. */
    fixtures?: () => Promise<void> } = {},
): Promise<((frame: unknown) => void) & { connections(): number }> {
  const hasMore = Boolean(options.hasMore);
  let send: ((frame: unknown) => void) | null = null;
  let connections = 0;
  await (options.routeSocket ?? routeHumanSocket)(page, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
    if (frame.type === "human_connect") {
      connections += 1;
      reply({ type: "agent_list", agents: options.initialAgentList ?? space.agents });
      send = reply;
    }
    if (frame.type === "user_focus_channel") {
      reply({
        type: "channel_history",
        requestId: frame.requestId,
        channelId: frame.channelId,
        messages: frame.channelId === E2E_CHANNEL.id ? messages : [],
        hasMore: frame.channelId === E2E_CHANNEL.id ? hasMore : false,
      });
    }
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: space.channels });
  await options.fixtures?.();
  await fixtureJson(page, "working-agents-invocations", "**/api/xmatrix/channels/*/agent-launches/query", {
    launches: [], rejections: [], continuations: [], executions: [], stops: [], nextCursor: null,
  });
  await fixtureJson(page, "working-agents-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages,
    hasMore,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-message-timeline").getByText(lastRowText)).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => send !== null, { message: "the Human socket connects before measuring", timeout: 10_000 }).toBe(true);
  if (!send) throw new Error("the Human socket never connected");
  return Object.assign(send, { connections: () => connections });
}

// Observe completed transitions so a fast pass through 0.5 on the way to
// invisible cannot satisfy the hover assertion. Local flags pass clicks through.
export async function expectCursorHover(flag: Locator, moveAway: () => Promise<void>) {
  const fades = await flag.evaluateHandle(el => {
    const opacity: number[] = [];
    const record = (event: Event) => {
      if (event.target === el && event instanceof TransitionEvent && event.propertyName === "opacity") {
        opacity.push(Number(getComputedStyle(el).opacity));
      }
    };
    el.addEventListener("transitionend", record);
    return { opacity, stop: () => el.removeEventListener("transitionend", record) };
  });
  try {
    const box = (await flag.boundingBox())!;
    await flag.page().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => fades.evaluate(f => f.opacity)).toEqual([0.5]);
    await moveAway();
    await expect.poll(() => fades.evaluate(f => f.opacity)).toEqual([0.5, 1]);
  } finally {
    await fades.evaluate(f => f.stop());
    await fades.dispose();
  }
}
