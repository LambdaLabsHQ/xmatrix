/*
 * Dynamic 1200x630 PNG Open Graph card renderer for public Pages (`/og/p/<publicId>.png`)
 * and public Flows (`/og/f/<publicId>.png`).
 *
 * Security & reliability invariants:
 * - Always verifies publication through the Hub's authoritative `/api/public/{pages|channels}/:publicId`
 *   endpoint and fails closed (404, no-store) for unpublished or restricted documents.
 * - Uses bundled Latin TTF fonts from `ASSETS` for zero-network English rendering and fetches
 *   tiny per-character TTF subsets from Google Fonts only when CJK/non-Latin glyphs appear.
 * - Lazily initializes `@resvg/resvg-wasm` on first OG request so Node.js imports of `worker.mjs`
 *   (e.g. `android-bundle-web.mjs`) never execute a `.wasm` import at module load time.
 * - Falls back cleanly to `/brand/xmatrix-share-card.jpg` if WASM rendering ever fails so
 *   `Twitterbot` and other link-preview crawlers never receive a 500.
 */

import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { fetchEdgeHub } from "../edge-hub-proxy.mjs";
import { escapeXml } from "./robots-sitemap.mjs";

const PUBLIC_OG_PATH_RE = /^\/og\/(p|f)\/([a-z0-9]{12})\.png$/u;
const FONT_FETCH_TIMEOUT_MS = 2_500;
const MAX_FONT_CACHE_ENTRIES = 64;

let wasmReadyPromise = null;
let latinFontsPromise = null;
const subsetFontCache = new Map();

function charUnits(ch) {
  const code = ch.codePointAt(0) ?? 0;
  if (
    (code >= 0x2e80 && code <= 0x9fff)
    || (code >= 0xac00 && code <= 0xd7af)
    || (code >= 0xf900 && code <= 0xfaff)
    || (code >= 0xfe30 && code <= 0xfe6f)
    || (code >= 0xff00 && code <= 0xffef)
    || code >= 0x1f300
  ) {
    return 2;
  }
  if (code >= 0x41 && code <= 0x5a) return 1.15;
  return 1;
}

function truncateUnits(text, maxUnits) {
  let units = 0;
  let out = "";
  for (const ch of text) {
    const next = units + charUnits(ch);
    if (next > maxUnits - 1.5) return `${out.trimEnd()}…`;
    out += ch;
    units = next;
  }
  return out;
}

const OG_TRAILING_PUNCT = new Set(["，", ",", "、", "；", ";", "：", ":", "-", "–", "—"]);

function trimTrailingOgPunct(text) {
  let end = text.length;
  while (end > 0 && OG_TRAILING_PUNCT.has(text[end - 1])) end -= 1;
  return text.slice(0, end).trimEnd();
}

/** Wraps mixed Latin/CJK text to `maxLines` lines, breaking English on word boundaries. */
export function wrapOgText(rawText, maxUnitsPerLine, maxLines) {
  const clean = String(rawText ?? "").replace(/\s+/gu, " ").trim();
  if (!clean) return [];
  const lines = [];
  let current = "";
  let units = 0;
  let lastSpaceIdx = -1;
  const chars = [...clean];

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const w = charUnits(ch);
    if (units + w <= maxUnitsPerLine) {
      if (ch === " ") lastSpaceIdx = current.length;
      current += ch;
      units += w;
      continue;
    }
    if (lines.length + 1 >= maxLines) {
      const trimmed = (lastSpaceIdx > current.length * 0.45 ? current.slice(0, lastSpaceIdx) : current).trimEnd();
      lines.push(`${trimTrailingOgPunct(trimmed)}…`);
      return lines;
    }
    if (lastSpaceIdx > current.length * 0.4 && ch !== " ") {
      const head = current.slice(0, lastSpaceIdx).trimEnd();
      const tail = `${current.slice(lastSpaceIdx + 1)}${ch}`.trimStart();
      lines.push(head);
      current = tail;
      units = [...current].reduce((acc, c) => acc + charUnits(c), 0);
      lastSpaceIdx = current.lastIndexOf(" ");
    } else {
      lines.push(current.trimEnd());
      current = ch === " " ? "" : ch;
      units = ch === " " ? 0 : w;
      lastSpaceIdx = -1;
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines.slice(0, maxLines);
}

function extractCardSummary(body, explicitSummary) {
  const summary = typeof explicitSummary === "string" ? explicitSummary.replace(/\s+/gu, " ").trim() : "";
  if (summary) return summary;
  const parts = String(body ?? "").split(/\n{2,}/u).map((part) => part.trim());
  for (const part of parts) {
    if (
      !part
      || part.startsWith("#")
      || part.startsWith("|")
      || part.startsWith("```")
      || part.startsWith("~~~")
      || part.startsWith("<!--")
      || /^[-*_]{3,}$/u.test(part)
    ) {
      continue;
    }
    const cleaned = part
      .replace(/!\[[^[\]]*\]\([^)]+\)/gu, " ")
      .replace(/\[([^[\]\n]+)\]\([^)\s]+(?:\s+"[^"]*")?\)/gu, "$1")
      .replace(/^>\s?/gmu, "")
      .replace(/[*_`~]/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
    if (cleaned) return cleaned;
  }
  return "";
}

function formatUpdatedDate(iso, isChinese) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (isChinese) {
    return `${date.toISOString().slice(0, 10)} 更新`;
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `Updated ${months[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

/** Pure 1200x630 editorial SVG card matching the xMatrix warm paper & wood design system. */
export function renderPublicOgSvg(input) {
  const title = String(input.title ?? "xMatrix").trim() || "xMatrix";
  const summary = extractCardSummary(input.body, input.summary);
  const spaceName = String(input.spaceName ?? "xMatrix").trim() || "xMatrix";
  const isFlow = input.kind === "channel";
  const isChinese = /[\u3400-\u9fff]/u.test(`${title}${summary.slice(0, 120)}`);
  const fontFamily = isChinese ? "Noto Sans SC, Manrope, sans-serif" : "Manrope, Noto Sans SC, sans-serif";

  const titleUnits = [...title].reduce((acc, c) => acc + charUnits(c), 0);
  const titleFontSize = titleUnits <= 26 ? 58 : titleUnits <= 46 ? 50 : 44;
  const titleLineHeight = Math.round(titleFontSize * 1.28);
  const maxTitleUnits = titleFontSize === 58 ? 28 : titleFontSize === 50 ? 33 : 38;
  const titleLines = wrapOgText(title, maxTitleUnits, 3);
  const summaryLines = summary ? wrapOgText(summary, 58, 2) : [];

  const titleStartY = summaryLines.length > 0 ? 196 : 230;
  const summaryStartY = titleStartY + titleLines.length * titleLineHeight + 28;

  const authors = Array.isArray(input.authors)
    ? input.authors.map((a) => String(a?.label ?? "").trim()).filter(Boolean).slice(0, 3)
    : [];
  const authorLine = authors.length > 0
    ? (isChinese ? `${authors.join("、")} 共同维护` : `Kept current by ${authors.join(", ")}`)
    : (isChinese ? "人与 Agent 共同维护的活文档" : "Live document kept current by people & Agents");
  const dateLabel = formatUpdatedDate(input.updatedAt, isChinese);
  const footerLeft = truncateUnits(dateLabel ? `${authorLine} · ${dateLabel}` : authorLine, 54);
  const spaceLabel = truncateUnits(spaceName, 26);
  const badgeLabel = isFlow
    ? (isChinese ? "LIVE FLOW · 实时流" : "LIVE FLOW")
    : (isChinese ? "LIVE PAGE · 活文档" : "LIVE PAGE");
  const badgeWidth = isChinese ? 216 : 158;
  const badgeX = 1120 - badgeWidth;

  const titleSvg = titleLines.map((line, idx) =>
    `<text x="80" y="${titleStartY + idx * titleLineHeight}" font-family="${fontFamily}" font-size="${titleFontSize}" font-weight="700" fill="#171714" letter-spacing="-0.8">${escapeXml(line)}</text>`,
  ).join("");
  const summarySvg = summaryLines.map((line, idx) =>
    `<text x="80" y="${summaryStartY + idx * 38}" font-family="${fontFamily}" font-size="25" font-weight="500" fill="#5e5c56">${escapeXml(line)}</text>`,
  ).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f8f4ee"/>
      <stop offset="100%" stop-color="#efe6da"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.88" cy="0.14" r="0.55">
      <stop offset="0%" stop-color="#d8b58a" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#f8f4ee" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="0" y="0" width="12" height="630" fill="#9a6a35"/>
  <rect x="28" y="28" width="1144" height="574" rx="22" fill="none" stroke="#dfd3c3" stroke-width="1.5"/>

  <rect x="80" y="66" width="32" height="32" rx="8" fill="#171714"/>
  <path d="M90 76 L102 88 M102 76 L90 88" stroke="#f8f4ee" stroke-width="3.2" stroke-linecap="round"/>
  <text x="124" y="90" font-family="Manrope, sans-serif" font-size="25" font-weight="700" fill="#171714">xMatrix</text>
  <text x="228" y="90" font-family="${fontFamily}" font-size="22" font-weight="500" fill="#8b8378">·  ${escapeXml(spaceLabel)}</text>

  <rect x="${badgeX}" y="63" width="${badgeWidth}" height="38" rx="19" fill="#ece2d4" stroke="#d8c6ae" stroke-width="1.2"/>
  <circle cx="${badgeX + 22}" cy="82" r="5" fill="#2e8b57"/>
  <text x="${badgeX + 36}" y="89" font-family="${fontFamily}" font-size="16" font-weight="700" fill="#5e4526" letter-spacing="0.6">${escapeXml(badgeLabel)}</text>

  ${titleSvg}
  ${summarySvg}

  <line x1="80" y1="528" x2="1120" y2="528" stroke="#dfd3c3" stroke-width="1.5"/>
  <text x="80" y="572" font-family="${fontFamily}" font-size="21" font-weight="500" fill="#6d6c67">${escapeXml(footerLeft)}</text>
  <text x="1120" y="572" text-anchor="end" font-family="Manrope, sans-serif" font-size="23" font-weight="700" fill="#9a6a35">xmatrix.page</text>
</svg>`;
}

function extractNonLatinChars(text) {
  const set = new Set();
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 0x024f && !/\s/u.test(ch)) set.add(ch);
  }
  return [...set].sort().join("").slice(0, 220);
}

async function ensureResvgWasm() {
  if (!wasmReadyPromise) {
    wasmReadyPromise = (async () => {
      let wasmModuleOrBytes;
      try {
        // Rewritten to `./resvg.wasm` by `build-worker.mjs` so Wrangler bundles it as CompiledWasm.
        const mod = await import("@resvg/resvg-wasm/index_bg.wasm");
        wasmModuleOrBytes = mod.default ?? mod;
      } catch {
        // Node.js fallback (`serve.mjs` and unit tests).
        const { readFile } = await import("node:fs/promises");
        const candidates = [
          new URL("./resvg.wasm", import.meta.url),
          new URL("../node_modules/@resvg/resvg-wasm/index_bg.wasm", import.meta.url),
        ];
        for (const candidate of candidates) {
          try {
            wasmModuleOrBytes = await readFile(candidate);
            break;
          } catch {
            // Try next candidate path.
          }
        }
      }
      if (!wasmModuleOrBytes) throw new Error("resvg.wasm unavailable");
      await initWasm(wasmModuleOrBytes);
    })().catch((err) => {
      wasmReadyPromise = null;
      throw err;
    });
  }
  return wasmReadyPromise;
}

async function loadLatinFonts(env, origin) {
  if (!latinFontsPromise) {
    latinFontsPromise = (async () => {
      const files = ["/fonts/manrope-og-bold.ttf", "/fonts/manrope-og-medium.ttf"];
      const buffers = [];
      for (const path of files) {
        let bytes = null;
        if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
          const res = await env.ASSETS.fetch(new Request(`${origin}${path}`)).catch(() => null);
          if (res?.ok) bytes = new Uint8Array(await res.arrayBuffer());
        }
        if (!bytes) {
          try {
            const { readFile } = await import("node:fs/promises");
            bytes = new Uint8Array(await readFile(new URL(`../public${path}`, import.meta.url)));
          } catch {
            // Optional fallback when running outside local filesystem.
          }
        }
        if (bytes && bytes.length > 0) buffers.push(bytes);
      }
      return buffers;
    })().catch(() => {
      latinFontsPromise = null;
      return [];
    });
  }
  return latinFontsPromise;
}

async function loadCjkSubsetFont(nonLatinText, fetchImpl = fetch) {
  if (!nonLatinText) return null;
  const cached = subsetFontCache.get(nonLatinText);
  if (cached) return cached;
  const family = /[\u3040-\u30ff]/u.test(nonLatinText)
    ? "Noto+Sans+JP"
    : /[\uac00-\ud7af]/u.test(nonLatinText)
      ? "Noto+Sans+KR"
      : "Noto+Sans+SC";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FONT_FETCH_TIMEOUT_MS);
  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${family}:wght@700&text=${encodeURIComponent(nonLatinText)}`;
    const cssRes = await fetchImpl(cssUrl, {
      headers: { "User-Agent": "xmatrix-og/1.0" },
      signal: controller.signal,
    });
    if (!cssRes.ok) return null;
    const css = await cssRes.text();
    const fontUrl = /url\((https:\/\/[^)]+)\)\s*format\(['"]truetype['"]\)/u.exec(css)?.[1];
    if (!fontUrl) return null;
    const fontRes = await fetchImpl(fontUrl, { signal: controller.signal });
    if (!fontRes.ok) return null;
    const buf = new Uint8Array(await fontRes.arrayBuffer());
    if (buf.length === 0) return null;
    subsetFontCache.set(nonLatinText, buf);
    while (subsetFontCache.size > MAX_FONT_CACHE_ENTRIES) {
      const oldest = subsetFontCache.keys().next().value;
      if (oldest === undefined) break;
      subsetFontCache.delete(oldest);
    }
    return buf;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Renders a dynamic 1200x630 PNG buffer for a public Page or Flow payload. */
export async function renderPublicOgPng(input, { env = {}, origin = "https://xmatrix.page", fetchImpl = fetch } = {}) {
  await ensureResvgWasm();
  const svg = renderPublicOgSvg(input);
  const latinFonts = await loadLatinFonts(env, origin);
  const nonLatinText = extractNonLatinChars(`${input.title ?? ""}${input.summary ?? ""}${input.spaceName ?? ""}${svg}`);
  const cjkFont = await loadCjkSubsetFont(nonLatinText, fetchImpl);
  const fontBuffers = cjkFont ? [...latinFonts, cjkFont] : latinFonts;
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: 1200 },
    font: {
      fontBuffers,
      loadSystemFonts: false,
      defaultFontFamily: cjkFont ? "Noto Sans SC" : "Manrope",
    },
  });
  return resvg.render().asPng();
}

function normalizedOrigin(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    return new URL(value.trim()).origin;
  } catch {
    return "";
  }
}

/**
 * Native Worker route handler for `GET/HEAD /og/{p|f}/<publicId>.png`.
 * Returns `null` when the request path does not match.
 */
export async function tryHandlePublicOgImage(request, url, env = {}, ctx = {}, options = {}) {
  const match = PUBLIC_OG_PATH_RE.exec(url.pathname);
  if (!match) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const kind = match[1] === "f" ? "channel" : "page";
  const publicId = match[2];
  const hubOrigin = normalizedOrigin(env?.XMATRIX_HUB_ORIGIN);
  if (!hubOrigin) return new Response("Not found", { status: 404, headers: { "cache-control": "private, no-store" } });

  const buildId = typeof env?.XMATRIX_WEB_BUILD_ID === "string" && env.XMATRIX_WEB_BUILD_ID.trim()
    ? env.XMATRIX_WEB_BUILD_ID.trim()
    : "dev";
  const edgeCache = options.edgeCache !== undefined
    ? options.edgeCache
    : (typeof caches !== "undefined" ? caches.default : null);
  const cacheKey = new Request(
    `${url.origin}/__xmatrix_public_og__/${encodeURIComponent(buildId)}${url.pathname}${url.search}`,
    { method: "GET" },
  );

  const hubUrl = `${hubOrigin}/api/public/${kind === "channel" ? "channels" : "pages"}/${encodeURIComponent(publicId)}`;
  const fetchImpl = options.fetchImpl ?? fetch;

  // Fast path: if an edge-cached PNG exists, revalidate with a lightweight metadata-only HEAD
  // so 304 serves immediately without transferring the full document body and 404 purges with 0ms leak.
  const cached = edgeCache && typeof edgeCache.match === "function"
    ? await edgeCache.match(cacheKey).catch(() => null)
    : null;
  if (cached && cached.status === 200) {
    const cachedOriginEtag = cached.headers.get("x-xmatrix-origin-etag") || "";
    try {
      const headHop = await fetchEdgeHub(
        env,
        hubUrl,
        { method: "HEAD", headers: cachedOriginEtag ? { "if-none-match": cachedOriginEtag } : {} },
        { fetch: fetchImpl },
      );
      if (headHop.response.status === 304) {
        const headers = new Headers(cached.headers);
        headers.delete("x-xmatrix-origin-etag");
        if (headers.get("etag") && request.headers.get("if-none-match") === headers.get("etag")) {
          return new Response(null, { status: 304, headers });
        }
        return request.method === "HEAD"
          ? new Response(null, { status: 200, headers })
          : new Response(cached.body, { status: 200, headers });
      }
      if (headHop.response.status === 404) {
        const del = Promise.resolve(edgeCache.delete(cacheKey)).catch(() => {});
        ctx?.waitUntil?.(del);
        return new Response(request.method === "HEAD" ? null : "Not found", {
          status: 404,
          headers: { "cache-control": "private, no-store" },
        });
      }
    } catch {
      // Fall through to full GET below.
    }
  }

  let hubRes;
  try {
    const hop = await fetchEdgeHub(
      env,
      hubUrl,
      { method: "GET", headers: { accept: "application/json" } },
      { fetch: fetchImpl },
    );
    hubRes = hop.response;
  } catch {
    hubRes = null;
  }
  if (!hubRes || hubRes.status === 404) {
    if (edgeCache && typeof edgeCache.delete === "function") {
      const del = Promise.resolve(edgeCache.delete(cacheKey)).catch(() => {});
      ctx?.waitUntil?.(del);
    }
    return new Response(request.method === "HEAD" ? null : "Not found", {
      status: 404,
      headers: { "cache-control": "private, no-store" },
    });
  }
  if (!hubRes.ok) {
    return new Response(request.method === "HEAD" ? null : "Unavailable", {
      status: 502,
      headers: { "cache-control": "private, no-store" },
    });
  }

  const originEtag = hubRes.headers.get("etag") || "";
  const ogEtag = originEtag ? `"og-${originEtag.replace(/"/gu, "")}"` : "";
  if (ogEtag && request.headers.get("if-none-match") === ogEtag) {
    await hubRes.body?.cancel?.();
    return new Response(null, {
      status: 304,
      headers: {
        etag: ogEtag,
        "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  }

  try {
    const payload = await hubRes.json();
    const page = payload?.page;
    if (!page || typeof page.title !== "string") {
      return new Response(null, { status: 404, headers: { "cache-control": "private, no-store" } });
    }
    const png = await renderPublicOgPng(
      {
        kind,
        title: page.title,
        body: page.body,
        summary: page.summary,
        spaceName: page.spaceName,
        authors: page.authors,
        updatedAt: page.updatedAt,
      },
      { env, origin: url.origin, fetchImpl },
    );
    const publicHeaders = new Headers({
      "content-type": "image/png",
      "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
      "x-content-type-options": "nosniff",
      ...(ogEtag ? { etag: ogEtag } : {}),
    });
    const response = new Response(request.method === "HEAD" ? null : png, { status: 200, headers: publicHeaders });
    if (edgeCache && typeof edgeCache.put === "function") {
      const cacheHeaders = new Headers(publicHeaders);
      if (originEtag) cacheHeaders.set("x-xmatrix-origin-etag", originEtag);
      const store = Promise.resolve(edgeCache.put(cacheKey, new Response(png, { status: 200, headers: cacheHeaders }))).catch(() => {});
      ctx?.waitUntil?.(store);
    }
    return response;
  } catch {
    // Graceful fallback to static brand share card so crawlers never see a 500.
    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      const fallback = await env.ASSETS.fetch(new Request(`${url.origin}/brand/xmatrix-share-card.jpg`)).catch(() => null);
      if (fallback?.ok) {
        const headers = new Headers(fallback.headers);
        headers.set("cache-control", "public, max-age=60");
        return new Response(request.method === "HEAD" ? null : fallback.body, { status: 200, headers });
      }
    }
    return new Response(request.method === "HEAD" ? null : "OG image unavailable", {
      status: 503,
      headers: { "cache-control": "private, no-store" },
    });
  }
}
