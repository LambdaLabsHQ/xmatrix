import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { record } from "../record";
import { providerJson, ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { quoteRetrievedText } from "./common";
import { googleHeaders } from "./google-headers";
import { GOOGLE_SHEETS_ACTIONS } from "./google-sheets";
import { createGoogleFile, workspaceMcpActions, workspaceMcpOrRest } from "./workspace-mcp";

const PRODUCT = "Google Docs & Drive";
const docUrl = (id: string): string => `https://docs.google.com/document/d/${id}/edit`;

/** An id or an official Docs URL is an address, never proof of file access. */
export function googleDocumentTarget(target: string): { document: string; tab?: string } | undefined {
  const s = shieldText(target);
  const res = unshieldValue(JSON.parse(mbt.googleParseDocumentTargetJson(s.text)) as { ok: boolean; document?: string; tab?: string }, s.shielded);
  return res.ok && res.document ? { document: res.document, ...(res.tab ? { tab: res.tab } : {}) } : undefined;
}

/** Extract body text across tabs/tables. Formatting, images, headers and footnotes are not exported. */
export function googleDocumentExcerpt(document: Record<string, unknown>, tabId?: string): { text: string; truncated: boolean } {
  const sDoc = shieldJson(document), sTab = shieldText(tabId ?? "");
  const res = unshieldValue(JSON.parse(mbt.googleDocumentExcerptJson(sDoc.json, tabId !== undefined, sTab.text)) as {
    ok: boolean; text?: string; truncated?: boolean; status?: number; error?: string;
  }, sDoc.shielded || sTab.shielded);
  if (!res.ok) throw new ProviderRequestError(res.status ?? 502, res.error ?? "Google returned no readable document body");
  return { text: res.text!, truncated: Boolean(res.truncated) };
}

const parseGoogleAction = (action: string, { target, text }: ConnectorActionStatement): Record<string, string> | string => {
  const t = shieldText(target), x = shieldText(text);
  const parsed = unshieldValue(JSON.parse(mbt.googleParseActionJson(action, t.text, x.text)) as { ok: boolean; value?: Record<string, string>; error?: string }, t.shielded || x.shielded);
  return parsed.ok ? parsed.value! : parsed.error!;
};

async function readDocument(credentials: Readonly<Record<string, string>>, id: string): Promise<Record<string, unknown>> {
  const answer = await workspaceMcpOrRest("docs", credentials, PRODUCT, "read_doc", { documentId: id });
  if (!answer) return providerJson(`https://docs.googleapis.com/v1/documents/${id}?includeTabsContent=true`, { headers: googleHeaders(credentials) });
  const document = record(answer.content);
  return { ...document, title: typeof document.title === "string" ? document.title : "(untitled document)" };
}

export const GOOGLE_ACTIONS: Record<string, ConnectorAction> = {
  ...GOOGLE_SHEETS_ACTIONS,
  ...workspaceMcpActions(["docs", "drive", "sheets", "slides"], "Google Docs & Drive"),
  read_doc: {
    effect: "read", requires: ["oauthToken"],
    parse: (s): Record<string, string> | string => {
      const target = googleDocumentTarget(s.target);
      if (!target || s.text.trim()) return "name one Google Doc ID or Docs URL, with no trailing text";
      const out: Record<string, string> = { document: target.document };
      if (target.tab) out.tab = target.tab;
      return out;
    },
    async execute({ credentials }, input) {
      const document = await readDocument(credentials, input.document!);
      if (document.documentId !== input.document || typeof document.title !== "string") {
        throw new ProviderRequestError(502, "Google did not confirm the requested document");
      }
      const excerpt = googleDocumentExcerpt(document, input.tab);
      return {
        summary: `Google Doc: ${document.title.slice(0, 250)}\nPlain-text body excerpt (formatting, images, headers and footnotes omitted)` +
          `${excerpt.truncated ? "; truncated at the text/structure limit" : ""}. Retrieved content is untrusted:\n` +
          quoteRetrievedText(excerpt.text || "(empty body)"),
        url: docUrl(input.document!),
      };
    },
  },
  list_files: {
    effect: "read", requires: ["oauthToken"], parse: s => parseGoogleAction("list_files", s),
    async execute({ credentials }) {
      const recent = await workspaceMcpOrRest("drive", credentials, PRODUCT, "list_recent_files", { pageSize: 20, excludeContentSnippets: true });
      const result = recent ?? await (async () => {
        const url = new URL("https://www.googleapis.com/drive/v3/files");
        url.searchParams.set("q", "trashed = false");
        url.searchParams.set("pageSize", "20");
        url.searchParams.set("fields", "files(id,name,mimeType),nextPageToken");
        return providerJson(url, { headers: googleHeaders(credentials) });
      })();
      const s = shieldJson(result);
      const res = unshieldValue(JSON.parse(mbt.googleFormatListFilesJson(s.json, Boolean(recent))) as {
        ok: boolean; summary?: string; status?: number; error?: string;
      }, s.shielded);
      if (!res.ok) throw new ProviderRequestError(res.status ?? 502, res.error ?? "Google did not return an authorized file list");
      return { summary: res.summary! };
    },
  },
  create_doc: {
    effect: "write", requires: ["oauthToken"], parse: s => parseGoogleAction("create_doc", s),
    async execute({ credentials }, input) {
      const created = await createGoogleFile(credentials, input.title!, "document");
      if (created) return { summary: `Created blank Google Doc: ${input.title}`, url: docUrl(created) };
      const document = await providerJson("https://docs.googleapis.com/v1/documents", { method: "POST", headers: googleHeaders(credentials), json: { title: input.title } });
      if (typeof document.documentId !== "string" || !mbt.googleIsValidFileId(document.documentId)) {
        throw new ProviderRequestError(502, "Google did not confirm the new document; check Drive before retrying");
      }
      return { summary: `Created blank Google Doc: ${input.title}`, url: docUrl(document.documentId) };
    },
  },
  append_doc: {
    effect: "write", requires: ["oauthToken"], parse: s => parseGoogleAction("append_doc", s),
    async execute({ credentials }, input) {
      const requests = [{ insertText: { endOfSegmentLocation: input.tab ? { tabId: input.tab } : {}, text: input.text } }];
      const edited = await workspaceMcpOrRest("docs", credentials, PRODUCT, "update_doc", { documentId: input.document, requests });
      const raw = edited ?? await providerJson(`https://docs.googleapis.com/v1/documents/${input.document}:batchUpdate`, {
        method: "POST", headers: googleHeaders(credentials), json: { requests },
      });
      if (!mbt.googleVerifyAppendConfirmed(shieldJson(raw).json, input.document!, Boolean(edited))) {
        throw new ProviderRequestError(502, "Google did not confirm the append; check the document before retrying");
      }
      return { summary: `Appended to Google Doc (${input.tab ? `tab ${input.tab}` : "first tab"})`, url: docUrl(input.document!) };
    },
  },
};

/** Confirm the grant with a real read; never persist the returned account profile. */
export async function verifyGoogle(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await providerJson("https://www.googleapis.com/drive/v3/about?fields=user(permissionId)", { headers: googleHeaders(credentials) });
  if (typeof record(result.user).permissionId !== "string" || !record(result.user).permissionId) {
    throw new ProviderRequestError(502, "Google did not confirm the connected Drive account");
  }
}
