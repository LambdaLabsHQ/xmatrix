import { HUB_ROUTES, parseBrowserReadAnswer, type BrowserReadAnswer } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { browserReadText } from "./browser-read";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName, relayRuntimeSingleCell } from "./relay-authority-locator";
import { hubRouter, PRIVATE_NO_STORE, readJsonObjectOrNull } from "./route-helpers";
import {
  RELAY_RUNTIME_BROWSER_READ_ANSWER_PATH,
  RELAY_RUNTIME_BROWSER_READ_WAIT_PATH,
} from "./runtime-transport/relay-runtime-product-paths";
import type { Env } from "./types";

const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/u;

const REFUSAL_MESSAGES: Record<string, (owner: string) => string> = {
  offline: (o) => `${o}'s browser is not connected: the xMatrix side panel is not open in Chrome. Ask them to open it, then try again.`,
  denied: (o) => `${o} did not allow reading that tab.`,
  "not-open": () => "That page is not open in the browser. The extension reads only pages the person has open; ask them to open it.",
  "no-page": () => "There is no web page there: the side panel is beside a browser page, or this conversation was not started from a page. "
    + "Pass --tab <address> for a tab the person has open.",
  "no-access": (o) => `${o} has not given the xMatrix extension access to web pages, so it can read only the page a conversation was started from. `
    + "They can turn it on in the side panel.",
  unreadable: () => "The browser could not read that page (it may be a browser page, or the extension has no access to it).",
};

async function cellCall(env: Env, userId: string, path: string, body: unknown): Promise<Record<string, unknown>> {
  const name = relayRuntimeOwnerCellName(userId);
  const cell = name ? relayRuntimeCellNamed(env, name) : relayRuntimeSingleCell(env);
  const response = await cell.fetch(new Request(`https://relay-runtime${path}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  if (!response.ok) throw new Error(`relay cell answered ${response.status}`);
  return (await response.json()) as Record<string, unknown>;
}

export function registerBrowserReadRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: PRIVATE_NO_STORE });

  const fail = (c: Parameters<Parameters<typeof r.post>[2]>[0]["c"], error: string, status: 400 | 409) =>
    c.json({ error }, status, PRIVATE_NO_STORE);

  r.post(HUB_ROUTES.browser_read, {
    auth: {
      kind: "agent", forbidden: "Reading a page through the browser requires an Agent Run",
      requireInstance: true, delegate: true, headers: PRIVATE_NO_STORE,
    },
  }, async ({ c, run }) => {
    const body = await readJsonObjectOrNull(c);
    const requestId = typeof body?.requestId === "string" && REQUEST_ID.test(body.requestId) ? body.requestId : null;
    const target = body?.target === undefined || body.target === "current" ? "current"
      : body.target === "conversation" ? "conversation"
      : typeof body.target === "string" && /^https?:\/\//u.test(body.target) && body.target.length <= 2_000 ? body.target : null;
    if (!requestId || !target) {
      return fail(c, 'Provide a requestId, and a target that is "current", "conversation" or a page address', 400);
    }
    const waited = await cellCall(c.env, run.ownerUserId, RELAY_RUNTIME_BROWSER_READ_WAIT_PATH, {
      ownerUserId: run.ownerUserId, requestId, channelId: run.channelId, target, agentName: run.agentName,
    });
    const answer = waited.answer as BrowserReadAnswer | null;
    if (!answer) {
      return fail(
        c,
        "No browser answered in time. The xMatrix side panel may be closed in Chrome (ask the person to open it), "
          + "or the person did not answer whether to allow the tab; try again once they have.",
        409,
      );
    }
    if ("refusal" in answer) {
      const format = REFUSAL_MESSAGES[answer.refusal];
      return fail(c, format ? format("The person") : answer.refusal, 409);
    }
    return { title: answer.title, href: answer.href, text: browserReadText(answer) };
  });

  r.post("/api/browser/read/:requestId/answer", { auth: "human" }, async ({ c, user }) => {
    const requestId = c.req.param("requestId");
    const answer = parseBrowserReadAnswer(await c.req.json().catch(() => null));
    if (!REQUEST_ID.test(requestId) || !answer) return fail(c, "Invalid answer", 400);
    const settled = await cellCall(c.env, user.id, RELAY_RUNTIME_BROWSER_READ_ANSWER_PATH, { ownerUserId: user.id, requestId, answer });
    return { settled: settled.settled === true };
  });
}
