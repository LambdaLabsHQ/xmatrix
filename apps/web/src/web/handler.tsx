import { renderToStaticMarkup, renderToString } from "react-dom/server.edge";
import { Head } from "./head";
import { Reader } from "./reader";
import { redirect, releaseDocument, sharedDocument, type ReaderDocument } from "./reader-server";
import { appDocument, applicationRedirect } from "./routes";
import { themeScript } from "./startup";
import type { Metadata } from "./metadata";
import { isAppShellPath } from "@/lib/app-shell-route";
import { HubPreconnect } from "@/components/app-preparation/hub-preconnect";

interface Entry { js: string; css: string[]; preload: string[] }
declare const __WEB_ENTRIES__: { desktopStart: string; desktopStartScript?: string; workspace: Entry; reader: Entry; appPreload: string[]; openingFiles: string[]; sidebarScript: string };
declare const __STARTUP_FRAME__: string;
declare const __WEB_DIGEST__: string;

function documentHtml(meta: Metadata, reader?: ReaderDocument, startup = "") {
  const entry = reader ? __WEB_ENTRIES__.reader : __WEB_ENTRIES__.workspace;
  const head = renderToStaticMarkup(<>
    <Head meta={meta} />
    {!reader && <HubPreconnect />}
    {reader?.validator && <>
      <meta name="xmatrix-public-etag" content={reader.validator.etag} />
      <meta name="xmatrix-public-segment" content={reader.validator.segment} />
    </>}
    <script dangerouslySetInnerHTML={{ __html: startup ? themeScript + __WEB_ENTRIES__.sidebarScript + (__WEB_ENTRIES__.desktopStartScript ?? "") : themeScript }} />
    {startup && <style>{'html[data-desktop-platform="ios"] .app-mobile-tab-dock{display:none!important;visibility:hidden!important}'}</style>}
    {startup && <meta name="xmatrix-opening-files" content={__WEB_ENTRIES__.openingFiles.join(" ")} />}
    {startup && !__WEB_ENTRIES__.desktopStartScript && __WEB_ENTRIES__.desktopStart && <script type="module" async src={__WEB_ENTRIES__.desktopStart} />}
    {entry.css.map(href => <link key={href} rel="stylesheet" href={href} />)}
    {entry.preload.map(href => <link key={href} rel="modulepreload" href={href} />)}
    <script type="module" src={entry.js} />
    {startup && __WEB_ENTRIES__.appPreload.map(href => <link key={href} rel="modulepreload" href={href} />)}
  </>);
  const body = reader ? renderToString(<Reader initial={reader.data} />) : "";
  const frame = startup ? `<div id="startup-frame">${startup}</div>` : "";
  const data = reader ? `<script id="reader-data" type="application/json">${JSON.stringify(reader.data).replace(/</gu, "\\u003c")}</script>` : "";
  const htmlLang = meta.openGraph?.locale === "zh_CN" ? "zh-CN" : "en";
  return `<!doctype html><html lang="${htmlLang}" class="font-sans light" data-app-theme="wood" style="color-scheme:light"><head>${head}</head><body class="site-canvas antialiased">${frame}<div id="root">${body}</div>${data}</body></html>`;
}

// The Worker owns the settled shell cache. Readers always go through the Hub.
export default {
  async fetch(request: Request): Promise<Response> {
    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const url = new URL(request.url);
    const { pathname } = url;
    try {
      const location = applicationRedirect(url);
      if (location) return redirect(location);
      const app = import.meta.env.DEV && pathname === "/dev/glass-lab" ? {} : appDocument(pathname);
      const headers = new Headers({ "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" });
      const head = request.method === "HEAD";
      if (app) {
        if (isAppShellPath(pathname) || pathname === "/workspace") {
          headers.set("cache-control", "public, max-age=0, must-revalidate");
          headers.set("x-xmatrix-shell", "1");
          headers.set("etag", `"${__WEB_DIGEST__}"`);
          return new Response(head ? null : documentHtml(app, undefined, __STARTUP_FRAME__), { headers });
        }
        return new Response(head ? null : documentHtml(app), { headers });
      }
      const reader = pathname.startsWith("/releases") ? await releaseDocument(url) : await sharedDocument(url, request.headers);
      if (reader instanceof Response) return reader;
      if (reader) return new Response(head ? null : documentHtml(reader.meta, reader), { headers });
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
      return new Response(null, { status: 400 });
    }
    return new Response("Not found", { status: 404 });
  },
};
