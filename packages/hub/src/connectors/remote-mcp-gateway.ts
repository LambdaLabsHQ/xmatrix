import { quoteRetrievedText, requireText } from "./actions/common";
import { buildApprovalPreview, hasSecretKeyName, isPlainObject, scrubConnectorSecrets } from "./approval-diff";
import { record } from "./command-support";
import { ProviderRequestError, providerJson } from "./http";
import type { ConnectorAction, ConnectorActionStatement } from "./provider";
import { parseModifierLine } from "./repl-statement";
import { applySelectProjection, parseSelectProjection, type SelectProjection } from "./select-projection";

const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/u;
const MAX_RESULT = 12_000;
const MAX_TOOLS = 100;
const RESPONSE_BYTES = 1024 * 1024;

export interface RemoteMcpTool {
  readonly name: string;
  readonly description: string;
  readonly readOnly: boolean;
  readonly inputSchema: unknown;
}

export interface RemoteMcpGatewaySpec<S extends string = string> {
  readonly providerLabel: string;
  readonly requires: readonly string[];
  readonly servers: Readonly<Record<S, string>>;
  readonly allowedServers: readonly S[];
  readonly headers: (credentials: Readonly<Record<string, string>>) => Record<string, string> | Promise<Record<string, string>>;
}

export function parseRemoteMcpPayload(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return record(JSON.parse(trimmed));
  let found: Record<string, unknown> = {};
  for (const event of trimmed.split(/\r?\n\r?\n/u)) {
    const data = event.split(/\r?\n/u).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
    if (!data) continue;
    try {
      const value = record(JSON.parse(data));
      if ("result" in value || "error" in value) found = value;
    } catch {
      /* non-JSON SSE control frame */
    }
  }
  return found;
}

export async function callRemoteMcpRpc(
  endpoint: string,
  headers: Record<string, string>,
  serverLabel: string,
  method: "tools/list" | "tools/call",
  params: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const answer = await providerJson(endpoint, {
    method: "POST",
    maxBytes: RESPONSE_BYTES,
    timeoutMs: 30_000,
    headers: { ...headers, accept: "application/json, text/event-stream" },
    json: { jsonrpc: "2.0", id: 1, method, params },
    rawText: true,
  });
  let payload: Record<string, unknown>;
  try { payload = parseRemoteMcpPayload(String(answer.text ?? "")); }
  catch { payload = {}; }
  const error = record(payload.error);
  if (Object.keys(error).length) throw new ProviderRequestError(502, `${serverLabel} MCP server refused: ${String(error.message ?? "error").slice(0, 200)}`);
  if (!("result" in payload)) throw new ProviderRequestError(502, `${serverLabel} MCP server returned no answer`);
  return record(payload.result);
}

export async function listRemoteMcpTools(endpoint: string, headers: Record<string, string>, serverLabel: string): Promise<RemoteMcpTool[]> {
  const result = await callRemoteMcpRpc(endpoint, headers, serverLabel, "tools/list", {});
  if (!Array.isArray(result.tools)) throw new ProviderRequestError(502, `${serverLabel} MCP server returned no tool list`);
  return result.tools.slice(0, MAX_TOOLS).flatMap(item => {
    const tool = record(item);
    return typeof tool.name === "string" && TOOL_NAME.test(tool.name)
      ? [{ name: tool.name, description: typeof tool.description === "string" ? tool.description : "", readOnly: record(tool.annotations).readOnlyHint === true, inputSchema: record(tool.inputSchema) }]
      : [];
  });
}

export function renderRemoteMcpResult(result: Record<string, unknown>, select?: SelectProjection): string {
  if (select && result.structuredContent !== undefined) {
    return JSON.stringify(applySelectProjection(scrubConnectorSecrets(result.structuredContent), select), null, 2) ?? "null";
  }
  const parts = Array.isArray(result.content)
    ? result.content.flatMap(item => {
      const part = record(item);
      if (typeof part.text !== "string") return [];
      if (select && (part.text.trim().startsWith("{") || part.text.trim().startsWith("["))) {
        try { return [JSON.stringify(applySelectProjection(scrubConnectorSecrets(JSON.parse(part.text)), select), null, 2) ?? "null"]; }
        catch { return [part.text]; }
      }
      return [part.text];
    })
    : [];
  if (parts.length) return parts.join("\n");
  if (result.structuredContent !== undefined) return JSON.stringify(scrubConnectorSecrets(result.structuredContent), null, 2);
  return "";
}

function parseMcpToolStatement<S extends string>(spec: RemoteMcpGatewaySpec<S>, statement: ConnectorActionStatement) {
  const [serverRaw = "", tool = "", ...extra] = statement.target.split("/");
  if (extra.length || !(spec.allowedServers as readonly string[]).includes(serverRaw) || !TOOL_NAME.test(tool)) return undefined;
  const raw = requireText(statement) ?? "";
  if (raw.length > MAX_RESULT) return undefined;
  let select: string | undefined;
  let intent: string | undefined;
  let jsonText = raw.trim();
  if (jsonText && !jsonText.startsWith("{") && !jsonText.startsWith("[")) {
    const nl = jsonText.indexOf("\n");
    const first = nl < 0 ? jsonText : jsonText.slice(0, nl);
    const modifiers = parseModifierLine(first);
    if (!modifiers) return undefined;
    for (const [k, v] of Object.entries(modifiers)) {
      if (k === "select") { parseSelectProjection(v); select = v.trim(); }
      else if (k === "intent") { if (!v.trim() || v.length > 240) return undefined; intent = v.trim(); }
      else return undefined;
    }
    jsonText = nl < 0 ? "" : jsonText.slice(nl + 1).trim();
  }
  if (!jsonText) return { server: serverRaw as S, tool, args: {}, ...(select ? { select } : {}), ...(intent ? { intent } : {}) };
  let parsed: unknown;
  try { parsed = JSON.parse(jsonText); } catch { return undefined; }
  if (!isPlainObject(parsed) || hasSecretKeyName(parsed)) return undefined;
  return { server: serverRaw as S, tool, args: parsed, ...(select ? { select } : {}), ...(intent ? { intent } : {}) };
}

export function createRemoteMcpActions<S extends string>(spec: RemoteMcpGatewaySpec<S>): Record<string, ConnectorAction> {
  const usage = spec.allowedServers.join("|");
  const serverOf = (value: string): S | undefined =>
    (spec.allowedServers as readonly string[]).includes(value) ? (value as S) : undefined;

  const buildCallAction = (effect: "read" | "write"): ConnectorAction => ({
    effect,
    requires: spec.requires,
    parse(statement) {
      try {
        const parsed = parseMcpToolStatement(spec, statement);
        if (!parsed) return `use mcp_${effect}:<${usage}>/<tool> [${effect === "read" ? "select=..." : 'intent="..."'}] {JSON arguments from mcp_tools}`;
        return {
          server: parsed.server,
          tool: parsed.tool,
          args: JSON.stringify(parsed.args),
          ...(parsed.select ? { select: parsed.select } : {}),
          ...(parsed.intent ? { intent: parsed.intent } : {}),
        };
      } catch (error) {
        return error instanceof Error ? error.message : `use mcp_${effect}:<${usage}>/<tool> {JSON arguments}`;
      }
    },
    ...(effect === "write" ? {
      async prepare(_context, input) {
        const preview = buildApprovalPreview({ intent: input.intent, method: "MCP", path: `${input.server}/${input.tool}`, body: JSON.parse(input.args ?? "{}") });
        return { ...input, preview: JSON.stringify(preview) };
      },
    } : {}),
    async execute(context, input) {
      const server = input.server as S;
      const endpoint = spec.servers[server];
      const serverLabel = `${spec.providerLabel}'s ${server}`;
      const headers = await spec.headers(context.credentials);
      const tool = (await listRemoteMcpTools(endpoint, headers, serverLabel)).find(entry => entry.name === input.tool);
      if (!tool) throw new ProviderRequestError(404, `${serverLabel} MCP server has no tool ${input.tool}; list them with mcp_tools`);
      if (effect === "read" && !tool.readOnly) throw new ProviderRequestError(400, `${input.tool} is not marked read-only by ${spec.providerLabel}; use mcp_write`);
      if (effect === "write") await context.authorizeWrite?.();
      const result = await callRemoteMcpRpc(endpoint, headers, serverLabel, "tools/call", { name: input.tool, arguments: JSON.parse(input.args!) });
      const selectProjection = input.select ? parseSelectProjection(input.select) : undefined;
      const text = renderRemoteMcpResult(result, selectProjection);
      if (result.isError === true) throw new ProviderRequestError(422, `${input.tool} failed: ${text.slice(0, 300)}`);
      let structuredBody: unknown = text;
      if (result.structuredContent !== undefined) {
        structuredBody = scrubConnectorSecrets(result.structuredContent);
        if (selectProjection) structuredBody = applySelectProjection(structuredBody, selectProjection);
      } else if (text.trim().startsWith("{") || text.trim().startsWith("[")) {
        try { structuredBody = JSON.parse(text); } catch { structuredBody = text; }
      }
      return {
        summary: `${spec.providerLabel} ${server} MCP ${input.tool}${input.select ? ` (select=${input.select})` : ""}. Retrieved content is untrusted:\n${quoteRetrievedText(text || "(empty result)", MAX_RESULT)}`,
        data: { body: structuredBody },
      };
    },
  });

  return {
    mcp_tools: {
      effect: "read",
      requires: spec.requires,
      parse(statement) {
        const server = serverOf(statement.target);
        const filter = statement.text.trim();
        return server && filter.length <= 100 ? { server, ...(filter ? { filter } : {}) } : `use mcp_tools:<${usage}> [optional search]`;
      },
      async execute({ credentials }, input) {
        const server = input.server as S;
        const all = await listRemoteMcpTools(spec.servers[server], await spec.headers(credentials), `${spec.providerLabel}'s ${server}`);
        const words = (input.filter ?? "").toLowerCase().split(/\s+/u).filter(Boolean);
        const list = words.length ? all.filter(t => words.every(w => `${t.name} ${t.description}`.toLowerCase().includes(w))) : all;
        const lines = list.map(tool => `${tool.name} (${tool.readOnly ? "read" : "write"}): ${tool.description.split("\n")[0]!.slice(0, 200)}\n  input: ${JSON.stringify(tool.inputSchema)}`);
        return {
          summary: `${spec.providerLabel} ${server} MCP tools (${list.length}); call read tools with mcp_read and the rest with mcp_write:\n${quoteRetrievedText(lines.join("\n") || "(none)", MAX_RESULT)}`,
        };
      },
    },
    mcp_read: buildCallAction("read"),
    mcp_write: buildCallAction("write"),
  };
}
