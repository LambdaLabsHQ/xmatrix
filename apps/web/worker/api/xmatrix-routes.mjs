import { ROUTES } from "../../src/lib/xmatrix-proxy-routes.ts";
import { forwardXMatrixRequest, proxyXMatrixRequest } from "./hub-proxy.mjs";

const RANK = { static: 0, param: 1, rest: 2 };

const COMPILED = ROUTES.map(([pattern, methods, target]) => ({
  pattern,
  segments: pattern.split("/").map((part) =>
    part === "*" ? { kind: "rest" } : part.startsWith(":") ? { kind: "param", name: part.slice(1) } : { kind: "static", value: part }),
  methods,
  target,
})).sort((a, b) => {
  const len = Math.max(a.segments.length, b.segments.length);
  for (let i = 0; i < len; i += 1) {
    const x = a.segments[i];
    const y = b.segments[i];
    if (!x || !y) return x ? 1 : -1;
    if (RANK[x.kind] !== RANK[y.kind]) return RANK[x.kind] - RANK[y.kind];
  }
  return 0;
});

/** @testonly */
export const XMATRIX_PROXY_ROUTE_PATTERNS = Object.freeze(ROUTES.map(([pattern]) => pattern));

function matchRoute(segments) {
  for (const route of COMPILED) {
    const params = {};
    let rest = [];
    let matched = true;
    for (let i = 0; i < route.segments.length; i += 1) {
      const expected = route.segments[i];
      if (expected.kind === "rest") {
        rest = segments.slice(i);
        return { route, params, rest };
      }
      const actual = segments[i];
      if (actual === undefined || (expected.kind === "static" && expected.value !== actual)) {
        matched = false;
        break;
      }
      if (expected.kind === "param") params[expected.name] = actual;
    }
    if (matched && segments.length === route.segments.length) return { route, params, rest };
  }
  return null;
}

export async function dispatchXMatrixProxyRoute(request, url, segments, options = {}) {
  const method = request.method.toUpperCase();
  const matched = matchRoute(segments);
  if (!matched) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const spec = matched.route.methods[method];
  if (!spec) {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const opts = spec === true ? {} : spec;
  const target = opts.target ?? matched.route.target;
  const resolved = typeof target === "function" ? target(matched.params, url, matched.rest) : target;
  if (resolved instanceof Response) return resolved;
  if (!resolved) return Response.json({ error: "Not found" }, { status: 404 });

  if (opts.fixedBody !== undefined) {
    const headers = {};
    for (const name of opts.requestHeaders ?? []) {
      const value = request.headers.get(name);
      if (value) headers[name] = value;
    }
    return proxyXMatrixRequest(
      {
        route: resolved,
        method,
        authorization: request.headers.get("authorization") || undefined,
        headers,
        body: opts.fixedBody,
        signal: request.signal,
      },
      options,
    );
  }
  const forwardOpts = {
    ...(opts.body !== undefined ? { body: opts.body } : {}),
    ...(opts.binaryBody !== undefined ? { binaryBody: opts.binaryBody } : {}),
    ...(opts.requestHeaders !== undefined ? { requestHeaders: opts.requestHeaders } : {}),
    ...(opts.streamResponse !== undefined ? { streamResponse: opts.streamResponse } : {}),
    ...(opts.responseHeaders !== undefined ? { responseHeaders: opts.responseHeaders } : {}),
    ...(opts.skipAuthorization !== undefined ? { skipAuthorization: opts.skipAuthorization } : {}),
  };
  return forwardXMatrixRequest(request, { ...forwardOpts, method, route: resolved }, options);
}
