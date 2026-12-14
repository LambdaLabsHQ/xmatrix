import { forwardXMatrixRequest, proxyXMatrixRequest } from "@/extension-app/hub-proxy";
import { ROUTES, type Method, type Params, type RouteSpec, type RouteTarget } from "@/lib/xmatrix-proxy-routes";

type CompiledSegment = { kind: "static"; value: string } | { kind: "param"; name: string } | { kind: "rest" };
type CompiledRoute = { segments: CompiledSegment[]; methods: RouteSpec[1]; target?: RouteTarget };
const RANK = { static: 0, param: 1, rest: 2 } as const;

const COMPILED: readonly CompiledRoute[] = ROUTES.map(([pattern, methods, target]) => ({
  segments: pattern.split("/").map((part): CompiledSegment =>
    part === "*" ? { kind: "rest" } : part.startsWith(":") ? { kind: "param", name: part.slice(1) } : { kind: "static", value: part }),
  methods,
  target,
})).sort((a, b) => {
  const len = Math.max(a.segments.length, b.segments.length);
  for (let i = 0; i < len; i += 1) {
    const x = a.segments[i], y = b.segments[i];
    if (!x || !y) return x ? 1 : -1;
    if (RANK[x.kind] !== RANK[y.kind]) return RANK[x.kind] - RANK[y.kind];
  }
  return 0;
});

function matchRoute(segments: readonly string[]): { route: CompiledRoute; params: Params; rest: string[] } | null {
  for (const route of COMPILED) {
    const params: Params = {};
    let rest: string[] = [];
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

async function dispatch(method: Method, request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path = [] } = await context.params;
  const hit = matchRoute(path);
  if (!hit) return new Response("Not found", { status: 404 });
  const entry = hit.route.methods[method];
  if (!entry) return new Response(null, { status: 405 });
  const { fixedBody, target = hit.route.target, ...forwardOpts } = entry === true ? {} : entry;
  if (!target) return new Response("Not found", { status: 404 });
  const resolved = typeof target === "function" ? target(hit.params, new URL(request.url), hit.rest) : target;
  if (resolved instanceof Response) return resolved;
  if (fixedBody !== undefined) {
    return proxyXMatrixRequest({
      route: resolved,
      method,
      authorization: request.headers.get("authorization") || undefined,
      body: fixedBody,
    });
  }
  return forwardXMatrixRequest(request, { ...forwardOpts, method, route: resolved });
}

export const GET = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("GET", request, context);
export const HEAD = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("HEAD", request, context);
export const POST = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("POST", request, context);
export const PUT = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("PUT", request, context);
export const PATCH = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("PATCH", request, context);
export const DELETE = (request: Request, context: { params: Promise<{ path: string[] }> }) => dispatch("DELETE", request, context);
