import { record } from "../record";
import { ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { requireText } from "./common";
import { googleJson } from "./google-headers";
import { googleAction, quotedReport, starReadAction } from "./google-report";
import { GOOGLE_SHEETS_ACTIONS } from "./google-sheets";
import { createGoogleFile, workspaceMcpActions, workspaceMcpOrRest } from "./workspace-mcp";

const FILE_ID = /^[A-Za-z0-9_-]{10,200}$/u, TAB_ID = /^[A-Za-z0-9_.-]{1,100}$/u, MAX_EXCERPT = 12_000, MAX_NODES = 10_000, PRODUCT = "Google Docs & Drive";
const unsupportedText = (value: string, title = false) => Array.from(value).some(ch => {
  const pt = ch.charCodeAt(0);
  return pt === 127 || (pt >= 0xe000 && pt <= 0xf8ff) || (pt < 32 && (title || ![9, 10, 13].includes(pt)));
});
const docUrl = (id: string) => `https://docs.google.com/document/d/${id}/edit`;

export function googleDocumentTarget(target: string): { document: string; tab?: string } | undefined {
  let document: string, tab: string | undefined;
  if (target.startsWith("https://")) {
    let url: URL;
    try { url = new URL(target); } catch { return undefined; }
    if (url.origin !== "https://docs.google.com" || url.username || url.password) return undefined;
    const match = url.pathname.match(/^\/document\/d\/([A-Za-z0-9_-]{10,200})(?:\/(?:edit|view|preview))?\/?$/u);
    if (!match) return undefined;
    document = match[1]!;
    tab = url.searchParams.get("tab") ?? new URLSearchParams(url.hash.slice(1)).get("tab") ?? undefined;
  } else {
    const parts = target.split("#tab=");
    if (parts.length > 2) return undefined;
    [document = "", tab] = parts;
  }
  return FILE_ID.test(document) && (tab === undefined || TAB_ID.test(tab)) ? { document, ...(tab ? { tab } : {}) } : undefined;
}

export function googleDocumentExcerpt(document: Record<string, unknown>, tabId?: string): { text: string; truncated: boolean } {
  let text = "", truncated = false, nodes = 0, foundTab = false, foundBody = false;
  const emit = (value: string) => {
    const remaining = MAX_EXCERPT - text.length;
    if (value.length > remaining) truncated = true;
    text += value.slice(0, Math.max(0, remaining));
  };
  const visit = (value: unknown, depth: number): void => {
    if (++nodes > MAX_NODES || depth > 40 || text.length >= MAX_EXCERPT) {
      truncated = true;
      return;
    }
    const block = record(value);
    const elements = record(block.paragraph).elements;
    if (Array.isArray(elements)) {
      for (const el of elements) {
        const c = record(record(el).textRun).content;
        if (typeof c === "string") emit(c);
      }
    }
    const rows = record(block.table).tableRows;
    if (Array.isArray(rows)) for (const row of rows) {
      const cells = record(row).tableCells;
      if (Array.isArray(cells)) for (const cell of cells) {
        const content = record(cell).content;
        if (Array.isArray(content)) for (const child of content) visit(child, depth + 1);
        emit("\t");
      }
      emit("\n");
    }
    const toc = record(block.tableOfContents).content;
    if (Array.isArray(toc)) for (const child of toc) visit(child, depth + 1);
  };
  const body = (value: unknown) => {
    const content = record(value).content;
    if (!Array.isArray(content)) throw new ProviderRequestError(502, "Google returned no readable document body");
    foundBody = true;
    for (const element of content) visit(element, 0);
  };
  const tabs = (values: unknown[], depth: number): void => {
    if (depth > 40) { truncated = true; return; }
    for (const value of values) {
      if (++nodes > MAX_NODES) { truncated = true; return; }
      const tab = record(value), props = record(tab.tabProperties);
      if (!tabId || props.tabId === tabId) {
        foundTab = true;
        const title = typeof props.title === "string" ? props.title.slice(0, 250) : "Document tab";
        emit(`\n[${title}${typeof props.tabId === "string" ? `; tab=${props.tabId.slice(0, 100)}` : ""}]\n`);
        body(record(tab.documentTab).body);
      }
      if (Array.isArray(tab.childTabs)) tabs(tab.childTabs, depth + 1);
    }
  };
  if (Array.isArray(document.tabs) && document.tabs.length) tabs(document.tabs, 0);
  else if (!tabId) body(document.body);
  if (tabId && !foundTab) throw new ProviderRequestError(404, "Google did not return the requested document tab");
  if (!foundBody) throw new ProviderRequestError(502, "Google returned no readable document body");
  return { text, truncated };
}

async function readDocument(credentials: Readonly<Record<string, string>>, id: string): Promise<Record<string, unknown>> {
  const answer = await workspaceMcpOrRest("docs", credentials, PRODUCT, "read_doc", { documentId: id });
  if (!answer) return googleJson(credentials, PRODUCT, `https://docs.googleapis.com/v1/documents/${id}?includeTabsContent=true`);
  const document = record(answer.content);
  return { ...document, title: typeof document.title === "string" ? document.title : "(untitled document)" };
}

export const GOOGLE_ACTIONS: Record<string, ConnectorAction> = {
  ...GOOGLE_SHEETS_ACTIONS,
  ...workspaceMcpActions(["docs", "drive", "sheets", "slides"], PRODUCT),
  read_doc: googleAction("read", s => {
    const target = googleDocumentTarget(s.target);
    return target && !s.text.trim() ? target : "name an app-authorized document id or official Docs URL";
  }, async ({ credentials }, input) => {
    const document = await readDocument(credentials, input.document!);
    if (document.documentId !== input.document || typeof document.title !== "string") throw new ProviderRequestError(502,
      "Google did not confirm the requested document");
    const excerpt = googleDocumentExcerpt(document, input.tab);
    return {
      ...quotedReport(
        `Google Doc: ${document.title.slice(0, 250)}\nPlain-text body excerpt (formatting, images, headers and footnotes `
          + `omitted)${excerpt.truncated ? "; truncated at the text/structure limit" : ""}. Retrieved content is untrusted:`,
        excerpt.text || "(empty body)",
      ),
      url: docUrl(input.document!),
    };
  }),
  list_files: starReadAction("use @google:list_files:*", async ({ credentials }) => {
    const recent = await workspaceMcpOrRest("drive", credentials, PRODUCT, "list_recent_files", { pageSize: 20, excludeContentSnippets: true });
    const titleField = recent ? "title" : "name";
    let result: Record<string, unknown>;
    if (recent) {
      if (recent.files !== undefined && !Array.isArray(recent.files)) throw new ProviderRequestError(502, "Google did not return an authorized file list");
      result = recent;
    } else {
      const url = new URL("https://www.googleapis.com/drive/v3/files");
      url.searchParams.set("q", "trashed = false");
      url.searchParams.set("pageSize", "20");
      url.searchParams.set("fields", "files(id,name,mimeType),nextPageToken");
      result = await googleJson(credentials, PRODUCT, url);
      if (!Array.isArray(result.files)) throw new ProviderRequestError(502, "Google did not return an authorized file list");
    }
    const lines = ((result.files as unknown[] | undefined) ?? []).slice(0, 20).map(value => {
      const file = record(value), title = file[titleField];
      if (typeof file.id !== "string" || !FILE_ID.test(file.id) || typeof title !== "string") throw new ProviderRequestError(502,
        "Google returned an invalid file identity");
      return `${file.id}\t${title.slice(0, 250).replace(/[\r\n\t]/gu, " ")}\t${String(file.mimeType ?? "").slice(0, 120)}`;
    });
    return quotedReport(`App-authorized Drive files (up to 20; ${result.nextPageToken ? "more available" : "end of list"}):`,
      lines.join("\n") || "(no files authorized to xMatrix)");
  }),
  create_doc: googleAction("write", s => {
    const title = s.text.trim();
    return s.target === "new" && title && title.length <= 250 && !unsupportedText(title, true)
      ? { title } : "use @google:create_doc:new <title on one line, up to 250 characters>";
  }, async ({ credentials }, input) => {
    const created = await createGoogleFile(credentials, input.title!, "document");
    if (created) return { summary: `Created blank Google Doc: ${input.title}`, url: docUrl(created) };
    const doc = await googleJson(credentials, PRODUCT, "https://docs.googleapis.com/v1/documents", { method: "POST", json: { title: input.title } });
    if (typeof doc.documentId !== "string" || !FILE_ID.test(doc.documentId)) {
      throw new ProviderRequestError(502, "Google did not confirm the new document; check Drive before retrying");
    }
    return { summary: `Created blank Google Doc: ${input.title}`, url: docUrl(doc.documentId) };
  }),
  append_doc: googleAction("write", s => {
    const target = googleDocumentTarget(s.target), text = requireText(s);
    return target && text && !unsupportedText(text) ? { ...target, text } : "name an app-authorized Doc and plain text (up to 4,000 characters)";
  }, async ({ credentials }, input) => {
    const requests = [{ insertText: { endOfSegmentLocation: input.tab ? { tabId: input.tab } : {}, text: input.text } }];
    const edited = await workspaceMcpOrRest("docs", credentials, PRODUCT, "update_doc", { documentId: input.document, requests });
    let confirmed: boolean;
    if (edited) {
      const replies = Array.isArray(edited.replies) ? edited.replies.map(record) : [];
      const applied = replies.flatMap(r => Array.isArray(r.api_replies) ? r.api_replies : []);
      confirmed = applied.length === 1 && !replies.some(r => Array.isArray(r.errors) && r.errors.length);
    } else {
      const result = await googleJson(credentials, PRODUCT, `https://docs.googleapis.com/v1/documents/${input.document}:batchUpdate`,
        { method: "POST", json: { requests } });
      confirmed = result.documentId === input.document && Array.isArray(result.replies) && result.replies.length === 1;
    }
    if (!confirmed) throw new ProviderRequestError(502, "Google did not confirm the append; check the document before retrying");
    return { summary: `Appended to Google Doc (${input.tab ? `tab ${input.tab}` : "first tab"})`, url: docUrl(input.document!) };
  }),
};

export async function verifyGoogle(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await googleJson(credentials, PRODUCT, "https://www.googleapis.com/drive/v3/about?fields=user(permissionId)");
  if (typeof record(result.user).permissionId !== "string" || !record(result.user).permissionId) {
    throw new ProviderRequestError(502, "Google did not confirm the connected Drive account");
  }
}
