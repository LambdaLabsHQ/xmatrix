// Astro runs its Vite server for all site routes. App and API requests use
// the production Worker entry, loaded from source by that same dev server.
import { dev } from "astro";
import { copyKatexVendorAssets } from "../katex-vendor.mjs";
import { copyMermaidVendorAssets } from "../mermaid-vendor.mjs";
import { serveRequest } from "./serve-request.mjs";

const index = process.argv.indexOf("-p");
const port = Number(index < 0 ? process.env.PORT || 3000 : process.argv[index + 1]);
const entry = js => ({ js, preload: [], css: [] });
copyMermaidVendorAssets(".cache/dev");
copyKatexVendorAssets(".cache/dev");
await dev({
  server: { port, host: "127.0.0.1" },
  publicDir: "./public",
  devToolbar: { enabled: false },
  vite: {
    define: {
      __WEB_ENTRIES__: JSON.stringify({ desktopStart: "/src/web/desktop-start.ts", openingFiles: [], appPreload: [], sidebarScript: "", workspace: entry("/src/web/main.tsx"), reader: entry("/src/web/reader-client.tsx") }),
      __WEB_DIGEST__: '"development"',
      __STARTUP_FRAME__: '""',
    },
    plugins: [{
      name: "xmatrix-worker-dev",
      configureServer(server) {
        server.middlewares.use((incoming, outgoing, next) => {
          const path = new URL(incoming.url, "http://localhost").pathname;
          if (path.startsWith("/static/mermaid/") || path.startsWith("/static/katex/")) {
            incoming.url = "/.cache/dev" + incoming.url;
            return next();
          }
          if (!/^\/(?:api|_hub|p|f|releases)(?:\/|$)/u.test(path)
            && !incoming.headers.accept?.includes("text/html") && !["/robots.txt", "/sitemap.xml", "/app"].includes(path)) {
            return next();
          }
          void serveRequest(incoming, outgoing, port, async request => {
            const { default: worker } = await server.ssrLoadModule("/worker.mjs");
            const response = await worker.fetch(request, {
              NODE_ENV: "development",
              // SSR shares the browser's Vite defines, which erase dynamic process.env lookups.
              // Native image and file requests rely on the local server's mock principal.
              NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN: process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN,
            }, { waitUntil: p => p.catch(console.error) });
            if (response.status === 404 && !path.startsWith("/api/")) {
              next();
              return;
            }
            if (!response.body || request.method !== "GET" || !response.headers.get("content-type")?.includes("text/html")) return response;
            const html = await server.transformIndexHtml(path, await response.text());
            return new Response(html, response);
          }).catch(next);
        });
      },
    }],
  },
});
