import assert from "node:assert/strict";

/** Temporarily replace `globalThis.fetch` while `work` runs, always restoring it. */
export async function withFetch(handler, work) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  try { return await work(); } finally { globalThis.fetch = original; }
}

/**
 * Run `work` against an HTTP route-table double keyed by `"METHOD path"`.
 * Each request is decoded with `decodeCall` and recorded in `calls`.
 */
export async function withRouteDouble(routes, {
  pathPrefix = "",
  decodeCall = (url, init) => {
    const target = new URL(String(url));
    const method = init.method ?? "GET";
    const path = pathPrefix && target.pathname.startsWith(pathPrefix) ? target.pathname.slice(pathPrefix.length) : target.pathname;
    return { method, path, body: init.body ? JSON.parse(init.body) : undefined, authorization: new Headers(init.headers).get("authorization") };
  },
  onMissing = (call) => Response.json({ error: `no route ${call.method} ${call.path}` }, { status: 404 }),
  toResponse = (result) => result instanceof Response ? result : Response.json(result),
} = {}, work) {
  const calls = [];
  const value = await withFetch(async (url, init = {}) => {
    const call = decodeCall(url, init);
    calls.push(call);
    const route = routes[`${call.method} ${call.path}`];
    const result = typeof route === "function" ? route(call) : route;
    return result === undefined ? onMissing(call) : toResponse(result, call);
  }, work);
  return { value, calls };
}

/** Record each provider call and consume its queued JSON response in order. */
export function stubFetchResponses(responses, { calls = [], decodeBody = value => value, allowUnexpected = false, reply = response => new Response(JSON.stringify(response.body), { status: response.status ?? 200 }) } = {}) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET", headers: new Headers(init.headers), body: decodeBody(init.body) });
    const next = responses.shift() ?? (allowUnexpected ? { body: {} } : undefined);
    assert.ok(next, "unexpected provider request");
    return reply(next);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

/** Run an operation against queued provider replies (`body`, `status`, `raw` text or a thrown `error`). */
export async function withProviderResponses(responses, operation, { calls } = {}) {
  const fetch = stubFetchResponses(responses, {
    calls,
    decodeBody: body => body instanceof URLSearchParams ? Object.fromEntries(body) : body ? JSON.parse(body) : undefined,
    reply: response => {
      if (response.error) throw response.error;
      return new Response("raw" in response ? response.raw : JSON.stringify(response.body ?? {}),
        { status: response.status ?? 200, ...(response.headers ? { headers: response.headers } : {}) });
    },
  });
  try { return { result: await operation(fetch.calls), calls: fetch.calls }; }
  finally { fetch.restore(); }
}
