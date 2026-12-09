import type { ConnectorAction } from "../provider";
import { record } from "../command-support";
import { ProviderRequestError } from "../http";
import {
  callRemoteMcpRpc,
  createRemoteMcpActions,
  parseRemoteMcpPayload,
  renderRemoteMcpResult,
} from "../remote-mcp-gateway";
import { googleHeaders } from "./google-headers";

/*
 * Google Workspace MCP servers (https://developers.google.com/workspace/guides/configure-mcp-servers).
 * Built on the shared Remote MCP Gateway (`remote-mcp-gateway.ts`), retaining
 * curated fallback helpers (`workspaceMcpOrRest`, `createGoogleFile`) while
 * Google rolls MCP access out across projects.
 */

const ENDPOINTS = {
  calendar: "https://calendarmcp.googleapis.com/mcp/v1",
  docs: "https://docsmcp.googleapis.com/mcp/v1",
  drive: "https://drivemcp.googleapis.com/mcp/v1",
  sheets: "https://sheetsmcp.googleapis.com/mcp/v1",
  slides: "https://slidesmcp.googleapis.com/mcp/v1",
  gmail: "https://gmailmcp.googleapis.com/mcp/v1",
} as const;

export type WorkspaceMcpServer = keyof typeof ENDPOINTS;

export const mcpPayload = parseRemoteMcpPayload;

export async function workspaceMcp(
  server: WorkspaceMcpServer,
  credentials: Readonly<Record<string, string>>,
  product: string,
  method: "tools/list" | "tools/call",
  params: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return callRemoteMcpRpc(ENDPOINTS[server], googleHeaders(credentials, product), `Google's ${server}`, method, params);
}

/** Google refused the server itself (project not enrolled, client not an agent, service off): the REST path still serves. */
export class WorkspaceMcpUnavailable extends ProviderRequestError {}

export async function workspaceMcpTool(
  server: WorkspaceMcpServer,
  credentials: Readonly<Record<string, string>>,
  product: string,
  tool: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  let result: Record<string, unknown>;
  try {
    result = await workspaceMcp(server, credentials, product, "tools/call", { name: tool, arguments: args });
  } catch (error) {
    if (error instanceof ProviderRequestError && [401, 403, 404].includes(error.status)) {
      throw new WorkspaceMcpUnavailable(error.status, error.message);
    }
    throw error;
  }
  const text = renderRemoteMcpResult(result);
  if (result.isError === true) {
    if (/Developer Preview Program|not enabled|has not been used in project|AI-powered agent/iu.test(text)) {
      throw new WorkspaceMcpUnavailable(503, `Google's ${server} MCP server is not available to this project: ${text.slice(0, 200)}`);
    }
    throw new ProviderRequestError(422, `${tool} failed: ${text.slice(0, 300)}`);
  }
  if (result.structuredContent && typeof result.structuredContent === "object") return record(result.structuredContent);
  try {
    return record(JSON.parse(text));
  } catch {
    throw new ProviderRequestError(502, `Google's ${server} MCP ${tool} returned no structured answer`);
  }
}

export async function workspaceMcpOrRest(
  server: WorkspaceMcpServer,
  credentials: Readonly<Record<string, string>>,
  product: string,
  tool: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown> | undefined> {
  try {
    return await workspaceMcpTool(server, credentials, product, tool, args);
  } catch (error) {
    if (!(error instanceof WorkspaceMcpUnavailable)) throw error;
    console.warn("Workspace MCP unavailable; using REST", { server, tool, status: error.status });
    return undefined;
  }
}

export async function createGoogleFile(
  credentials: Readonly<Record<string, string>>,
  title: string,
  kind: "document" | "spreadsheet",
): Promise<string | undefined> {
  const file = await workspaceMcpOrRest("drive", credentials, "Google Docs & Drive", "create_file", {
    title,
    contentMimeType: `application/vnd.google-apps.${kind}`,
  });
  if (!file) return undefined;
  if (typeof file.id !== "string" || !/^[A-Za-z0-9_-]{10,200}$/u.test(file.id) || file.mimeType !== `application/vnd.google-apps.${kind}`) {
    throw new ProviderRequestError(502, `Google did not confirm the new ${kind}; check Drive before retrying`);
  }
  return file.id;
}

export function workspaceMcpActions(servers: readonly WorkspaceMcpServer[], product: string): Record<string, ConnectorAction> {
  return createRemoteMcpActions({
    providerLabel: "Google",
    requires: ["oauthToken"],
    servers: ENDPOINTS,
    allowedServers: servers,
    headers: credentials => googleHeaders(credentials, product),
  });
}
