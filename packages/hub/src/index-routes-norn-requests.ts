import { nornAnswerGate } from "@xmatrix/core-mbt";
import { HUB_ROUTES } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { requireAgentRunChannelDelegation } from "./agent-run-channel-delegation";
import { messageProgramStatuses, nornRequestsOfPerson, nornRequestView } from "./norn-page-programs";
import { answerNornRequest, answerNornRequestAsPerson, askNornQuestion, callOffNornQuestion, delegateNornRequest, openNornRequests,
  reclaimNornRequest, reopenNornRequest } from "./norn-programs";
import { hubRouter, PRIVATE_NO_STORE as NO_STORE, readBoundedJsonObject, trimmedString } from "./route-helpers";
import type { Env } from "./types";

const OUTCOMES = ["answered", "refused", "broke"] as const;
const REQUEST_REF = /^r[a-z0-9]{6,40}$/u;

async function objectBody(request: Request): Promise<Record<string, unknown> | null> {
  const parsed = await readBoundedJsonObject(request, 64 * 1024);
  return parsed.ok ? parsed.body : null;
}
/** Whom a holder delegates a request to, and why in their words, as a body gives them. */
function delegation(body: Record<string, unknown> | null): { to: string; reason?: string } | undefined {
  const to = typeof body?.to === "string" ? body.to.trim() : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  return to ? { to, ...(reason ? { reason: reason.slice(0, 2000) } : {}) } : undefined;
}

/**
 * An Agent Run reads and answers the Norn requests of its own Channel. Only
 * the Run a request was delivered to holds it; the repository checks that
 * against the delivery, never against a name the caller gives.
 */
function parseAnswersMap(raw: unknown): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>)
    .map(([k, v]) => [k, Array.isArray(v) ? v.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : []] as const)
    .filter(([, v]) => v.length > 0);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function registerNornRequestRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: NO_STORE });
  const runAuth = (forbidden: string) => ({
    kind: "agent" as const, forbidden, requireInstance: true, delegate: true, headers: NO_STORE,
  });
  const humanAuth = (forbidden: string) => ({ kind: "human" as const, forbidden, headers: NO_STORE });

  r.get(HUB_ROUTES.norn_requests, { auth: runAuth("Requests are read by an Agent Run") }, async ({ c, run }) => ({
    requests: await openNornRequests(c.env, { channelId: run.channelId, runId: run.runId, instanceId: run.instanceId! }),
  }));
  r.post(HUB_ROUTES.norn_request_answer, { auth: "any" }, async ({ c, user }) => {
    const run = user.agentRun;
    const gate = nornAnswerGate({
      holderIsRun: true,
      callerIsRun: Boolean(run?.instanceId),
      callerMatchesHolder: Boolean(run?.instanceId),
      state: "open",
    });
    if (!gate.admitted || !run?.instanceId) {
      return c.json({ error: "A request is answered by the Agent Run that holds it" }, gate.httpStatus, NO_STORE);
    }
    await requireAgentRunChannelDelegation(c.env, run, []);
    const body = await objectBody(c.req.raw);
    const outcome = OUTCOMES.find(value => value === body?.outcome);
    if (!body || typeof body.requestRef !== "string" || !REQUEST_REF.test(body.requestRef) || !outcome ||
        typeof body.text !== "string" || !body.text.trim()) {
      return c.json({ error: "Name the request and give its answer or the reason" }, 400, NO_STORE);
    }
    return answerNornRequest(c.env, {
      channelId: run.channelId, runId: run.runId, instanceId: run.instanceId,
      ownerUserId: run.ownerUserId, requestRef: body.requestRef, outcome, text: body.text.trim(),
      agentName: run.agentName || run.agentId,
    });
  });
  // The Run that holds a request delegates it to someone who answers it for them; the repository checks it holds it.
  r.post(HUB_ROUTES.norn_request_delegate, { auth: runAuth("A request is delegated by the Agent Run that holds it") }, async ({ c, run }) => {
    const body = await objectBody(c.req.raw), to = delegation(body);
    if (typeof body?.requestRef !== "string" || !REQUEST_REF.test(body.requestRef) || !to) {
      return c.json({ error: "Name the request and whom to delegate it to" }, 400, NO_STORE);
    }
    const result = await delegateNornRequest(c.env, {
      channelId: run.channelId, requestRef: body.requestRef, ...to,
      delegator: { kind: "run", runId: run.runId, instanceId: run.instanceId!, ownerUserId: run.ownerUserId },
    });
    return result ? c.json(result, result.refusal ? 400 : 200, NO_STORE) : c.json({ error: "No such request" }, 404, NO_STORE);
  });
  // The Run whose Instance asked a question with a command calls it off; the repository checks it asked it.
  r.post(HUB_ROUTES.norn_request_call_off, { auth: runAuth("A question is called off by the Agent Run that asked it") }, async ({ c, run }) => {
    const body = await objectBody(c.req.raw);
    if (typeof body?.requestRef !== "string" || !REQUEST_REF.test(body.requestRef)) {
      return c.json({ error: "Name the question's request" }, 400, NO_STORE);
    }
    const result = await callOffNornQuestion(c.env, { channelId: run.channelId, requestRef: body.requestRef, instanceId: run.instanceId! });
    return result ?? c.json({ error: "You asked no such open question here" }, 404, NO_STORE);
  });
  // An Agent Run asks one question; the Hub writes its program and the Run's Instance is its author.
  r.post(HUB_ROUTES.norn_request_ask, { auth: runAuth("A question is asked by an Agent Run") }, async ({ c, run }) => {
    const body = await objectBody(c.req.raw);
    const rawVerb = typeof body?.verb === "string" ? body.verb.trim() : "";
    const isChooseMany = rawVerb === "choose-many" || rawVerb === "choose_many";
    const verb = isChooseMany ? "choose" as const : (["ask", "confirm", "choose"] as const).find(value => value === rawVerb);
    const who = trimmedString(body?.who), question = trimmedString(body?.question);
    if (!verb || !who || !question) return c.json({ error: "Name whom to ask and what" }, 400, NO_STORE);
    const by = trimmedString(body?.by), otherwise = trimmedString(body?.otherwise), header = trimmedString(body?.header);
    const multiple = isChooseMany || body?.multiple === true ? true : undefined;
    const allowOther = typeof body?.allowOther === "boolean" ? body.allowOther : undefined;
    const rawRichOptions = Array.isArray(body?.richOptions)
      ? body.richOptions.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
          .flatMap(item => {
            const label = trimmedString(item.label) ?? trimmedString(item.value);
            const value = trimmedString(item.value) ?? label;
            if (!label || !value) return [];
            const description = trimmedString(item.description);
            const preview = trimmedString(item.preview);
            return [{ value, label, ...(description ? { description } : {}), ...(preview ? { preview } : {}),
              ...(item.recommended === true ? { recommended: true } : {}),
              ...(item.takesWords === true ? { takesWords: true } : {}) }];
          })
      : undefined;
    const suggestions = Array.isArray(body?.suggestions)
      ? body.suggestions.map((item) => trimmedString(item)).filter((item): item is string => Boolean(item))
      : undefined;
    const asked = await askNornQuestion(c.env, { channelId: run.channelId, instanceId: run.instanceId!, ownerUserId: run.ownerUserId,
      agentName: run.agentName }, { verb, who, question, ...(by ? { by } : {}), ...(otherwise ? { otherwise } : {}),
      ...(header ? { header } : {}), ...(multiple ? { multiple } : {}), ...(allowOther !== undefined ? { allowOther } : {}),
      ...(rawRichOptions?.length ? { richOptions: rawRichOptions } : {}),
      ...(suggestions?.length ? { suggestions } : {}),
      ...(Array.isArray(body?.options) ? { options: body.options.filter((option): option is string => typeof option === "string") } : {}) });
    return c.json(asked, asked.refusal ? 400 : 200, NO_STORE);
  });
  // What waits on the caller in a Space: every open request they hold, as its card shows it.
  r.get(HUB_ROUTES.space_norn_requests(":spaceId").replace("%3AspaceId", ":spaceId"),
    { auth: humanAuth("What waits on a person is listed for that person") }, async ({ c, user }) => ({
      requests: await nornRequestsOfPerson(c.env, { spaceId: c.req.param("spaceId") ?? "", userId: user.id }),
    }));
  // What a request reference shows in its place, for a person who can read the request's conversation.
  const view = HUB_ROUTES.space_norn_request(":spaceId", ":requestRef").replace("%3AspaceId", ":spaceId").replace("%3ArequestRef", ":requestRef");
  r.get(view, { auth: "any" }, async ({ c, user: auth }) => {
    const requestRef = c.req.param("requestRef") ?? "";
    if (auth.agentRun || !REQUEST_REF.test(requestRef)) return c.json({ error: "No such request" }, 404, NO_STORE);
    const request = await nornRequestView(c.env, { spaceId: c.req.param("spaceId") ?? "", requestRef, userId: auth.id });
    return request ? { request } : c.json({ error: "No such request" }, 404, NO_STORE);
  });
  // How the program(s) a message carries stand and what each does next, for a person who can read its conversation.
  const program = HUB_ROUTES.space_norn_program(":spaceId", ":programId").replace("%3AspaceId", ":spaceId").replace("%3AprogramId", ":programId");
  r.get(program, { auth: humanAuth("A program's flow is drawn for a person") }, async ({ c, user: auth }) => {
    const programId = c.req.param("programId") ?? "";
    // A message that only shows Norn text is no program: that is an answer, not a failure.
    const programs = !programId || programId.length > 220 ? []
      : await messageProgramStatuses(c.env, { spaceId: c.req.param("spaceId") ?? "", programId, userId: auth.id });
    return { program: programs[0] ?? null, programs };
  });
  // A person answers the request on its card. Whoever they are, they hold it only if it was delivered to them.
  const personAnswer = HUB_ROUTES.channel_norn_request_answer(":channelId", ":requestRef")
    .replace("%3AchannelId", ":channelId").replace("%3ArequestRef", ":requestRef");
  r.post(personAnswer, { auth: humanAuth("A request of a person is answered by that person") }, async ({ c, user: auth }) => {
    const body = await objectBody(c.req.raw);
    const outcome = (["answered", "refused"] as const).find(value => value === body?.outcome);
    const requestRef = c.req.param("requestRef") ?? "", channelId = c.req.param("channelId") ?? "";
    if (!body || !REQUEST_REF.test(requestRef) || !outcome || typeof body.text !== "string" || !body.text.trim()) {
      return c.json({ error: "Give the answer, or the reason you decline" }, 400, NO_STORE);
    }
    const answers = parseAnswersMap(body.answers);
    let waitUntil: ((task: Promise<unknown>) => void) | undefined;
    try {
      const ctx = c.executionCtx;
      waitUntil = (task) => ctx.waitUntil(task);
    } catch { /* no ExecutionContext outside Workers */ }
    const result = await answerNornRequestAsPerson(c.env, { channelId, userId: auth.id,
      requestRef, outcome, text: body.text.trim(), ...(answers ? { answers } : {}), ...(waitUntil ? { waitUntil } : {}) });
    return result ?? c.json({ error: "This request is not open for you" }, 404, NO_STORE);
  });
  // A person revises an already-settled Norn question card in place and wakes the asking Agent (Phase 3B).
  const personReopen = HUB_ROUTES.channel_norn_request_reopen(":channelId", ":requestRef")
    .replace("%3AchannelId", ":channelId").replace("%3ArequestRef", ":requestRef");
  r.post(personReopen, { auth: humanAuth("A settled card is revised by a person") }, async ({ c, user: auth }) => {
    const requestRef = c.req.param("requestRef") ?? "", channelId = c.req.param("channelId") ?? "";
    const body = await objectBody(c.req.raw);
    const answer = typeof body?.answer === "string" ? body.answer.trim() : "";
    if (!REQUEST_REF.test(requestRef) || !answer) return c.json({ error: "Give the revised answer" }, 400, NO_STORE);
    const selectedValues = Array.isArray(body?.selectedValues)
      ? body.selectedValues.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : undefined;
    const formAnswers = parseAnswersMap(body?.answers);
    const reason = typeof body?.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 1000) : undefined;
    const result = await reopenNornRequest(c.env, {
      channelId, requestRef, userId: auth.id, answer,
      ...(selectedValues?.length ? { selectedValues } : {}),
      ...(formAnswers ? { formAnswers } : {}),
      ...(reason ? { reason } : {}),
    });
    return result ?? c.json({ error: "No such settled request" }, 404, NO_STORE);
  });
  // The person who holds a request delegates it from its card; the one who delegated it takes it back. Each is found
  // by their id on the request's index row, never by a name.
  for (const [route, act] of [[HUB_ROUTES.channel_norn_request_delegate, "delegate"], [HUB_ROUTES.channel_norn_request_reclaim, "reclaim"]] as const) {
    const path = route(":channelId", ":requestRef").replace("%3AchannelId", ":channelId").replace("%3ArequestRef", ":requestRef");
    r.post(path, { auth: humanAuth("A person's request is delegated and taken back by that person") }, async ({ c, user: auth }) => {
      const requestRef = c.req.param("requestRef") ?? "", channelId = c.req.param("channelId") ?? "";
      const to = act === "delegate" ? delegation(await objectBody(c.req.raw)) : undefined;
      if (!REQUEST_REF.test(requestRef) || (act === "delegate" && !to)) return c.json({ error: "Name whom to delegate the request to" }, 400, NO_STORE);
      const result = to ? await delegateNornRequest(c.env, { channelId, requestRef, ...to, delegator: { kind: "person", userId: auth.id } })
        : await reclaimNornRequest(c.env, { channelId, requestRef, userId: auth.id });
      if (!result) return c.json({ error: act === "delegate" ? "This request is not open for you" : "You have no such request to take back" }, 404, NO_STORE);
      return c.json(result, result.refusal ? 400 : 200, NO_STORE);
    });
  }
}
