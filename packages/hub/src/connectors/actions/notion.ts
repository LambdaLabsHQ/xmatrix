import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { providerJson, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { requireText, titleAndBody } from "./common";
import { notionReadTarget, readNotionPage } from "./notion-read";

const pageId = (target: string): string | undefined => {
  const hex = target.replace(/-/gu, "").match(/([0-9a-f]{32})$/iu)?.[1];
  return hex ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` : undefined;
};
const headers = (credentials: Readonly<Record<string, string>>) => ({ authorization: `Bearer ${credentials.integrationToken}`,
  "notion-version": "2022-06-28" });
const paragraphs = (text: string) => text.split(/\n{2,}/u).filter(Boolean).slice(0, 50)
  .map(p => ({ object: "block", type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: p.slice(0, 2_000) } }] } }));

const NOTION_ID = { id: /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/iu };
const NOTION_GATEWAY = createDeclarativeGatewayActions({
  providerId: "notion",
  providerName: "Notion",
  requires: ["integrationToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://api.notion.com", path),
  headers,
  recipes: ["Database queries and workspace search use read-only POST routes: `@notion:api_read:POST:/v1/databases/<id>/query "
    + "select=results[].{id,url,properties}`."],
  routes: gatewayRoutes([
    ["POST", "/v1/search", "read", "Search pages and databases shared with the integration"],
    ["/v1/pages/{id}", "Read page metadata and property values", { params: NOTION_ID }],
    ["/v1/pages/{id}/properties/{prop}", "Read paginated page property item", { params: NOTION_ID }],
    ["POST", "/v1/pages", "write", "Create a Notion page or database row", { snapshotPath: null }],
    ["PATCH", "/v1/pages/{id}", "write", "Update page properties, icon, cover, or archived flag", { params: NOTION_ID }],
    ["/v1/blocks/{id}", "Read one Notion block", { params: NOTION_ID }],
    ["PATCH", "/v1/blocks/{id}", "write", "Update one Notion block", { params: NOTION_ID }],
    ["DELETE", "/v1/blocks/{id}", "write", "Archive/delete one Notion block", { params: NOTION_ID }],
    ["/v1/blocks/{id}/children", "List child blocks (`?page_size=50&start_cursor=...`)", { params: NOTION_ID }],
    ["PATCH", "/v1/blocks/{id}/children", "write", "Append child blocks to a page or block", { params: NOTION_ID, snapshotPath: "/v1/blocks/{id}" }],
    ["/v1/databases/{id}", "Read database schema and properties", { params: NOTION_ID }],
    ["POST", "/v1/databases/{id}/query", "read", "Query database rows with filter and sorts", { params: NOTION_ID }],
    ["PATCH", "/v1/databases/{id}", "write", "Update database title or property schema", { params: NOTION_ID }],
    ["/v1/comments", "List comments (`?block_id=<id>`)"],
    ["POST", "/v1/comments", "write", "Add comment to a page or discussion", { snapshotPath: null }],
  ]),
});

export const NOTION_ACTIONS: Record<string, ConnectorAction> = {
  ...NOTION_GATEWAY,
  read_page: {
    effect: "read", requires: ["integrationToken"],
    parse(s) {
      const page = notionReadTarget(s.target);
      return page && !s.text.trim() ? { page } : "name an authorized page id or official Notion page URL";
    },
    execute: ({ credentials }, input) => readNotionPage(input.page!, headers(credentials)),
  },
  append: {
    effect: "write", requires: ["integrationToken"],
    parse(s) {
      const page = pageId(s.target);
      if (!page) return "name a page id: @notion:append:<page id> <text>";
      const text = requireText(s);
      return text ? { page, text } : "write the text after the page id";
    },
    async execute({ credentials }, input) {
      await providerJson(`https://api.notion.com/v1/blocks/${input.page}/children`, {
        method: "PATCH", headers: headers(credentials), json: { children: paragraphs(input.text!) },
      });
      return { summary: "Appended to the Notion page", url: `https://www.notion.so/${input.page!.replace(/-/gu, "")}` };
    },
  },
  create_page: {
    effect: "write", requires: ["integrationToken"],
    parse(s) {
      const parent = pageId(s.target);
      if (!parent) return "name the parent page id: @notion:create_page:<page id> <title>\\n<body>";
      const text = requireText(s);
      return text ? { parent, ...titleAndBody(text) } : "write the title after the parent page id";
    },
    async execute({ credentials }, input) {
      const created = await providerJson("https://api.notion.com/v1/pages", {
        method: "POST", headers: headers(credentials),
        json: {
          parent: { page_id: input.parent },
          properties: { title: { title: [{ type: "text", text: { content: input.title } }] } },
          ...(input.body ? { children: paragraphs(input.body) } : {}),
        },
      });
      return { summary: `Created Notion page ${input.title}`, ...(typeof created.url === "string" ? { url: created.url } : {}) };
    },
  },
};

export async function verifyNotion(credentials: Readonly<Record<string, string>>): Promise<void> {
  await providerJson("https://api.notion.com/v1/users/me", { headers: headers(credentials) });
}
