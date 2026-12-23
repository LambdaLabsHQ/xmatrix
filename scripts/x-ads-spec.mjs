#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { writeOrCheckGenerated } from "./pinned-catalog-output.mjs";

/*
 * Compiles the pinned official X Ads API v12 Markdown references (vendor/x-ads)
 * into packages/hub/src/connectors/generated/x-ads.json for schema-checked
 * api_plan / api_write / api_read validation and api_schema parameter output.
 * Nothing remote is fetched here or at runtime.
 */
const root = new URL("../", import.meta.url);
const vendorDir = new URL("vendor/x-ads/", root);
const outputDir = new URL("packages/hub/src/connectors/generated/", root);

const SOURCES = [
  { file: "campaign-management-reference.md", url: "https://docs.x.com/x-ads-api/campaign-management/reference.md" },
  { file: "creatives-reference.md", url: "https://docs.x.com/x-ads-api/creatives/reference.md" },
  { file: "audiences-reference.md", url: "https://docs.x.com/x-ads-api/audiences/reference.md" },
  { file: "analytics.md", url: "https://docs.x.com/x-ads-api/analytics.md" },
];

const unescapeMd = (s) => s.replace(/\\([_*[\]`])/gu, "$1");
const cleanInline = (s) => unescapeMd(s).replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1").replace(/\s+/gu, " ").trim();
const brief = (s, max = 200) => cleanInline(s).slice(0, max);

function normalizePattern(rawPath) {
  const clean = unescapeMd(rawPath).trim().replace(/^\/+/u, "").replace(/^12\//u, "");
  const parts = clean.split("/");
  const pathParamNames = [];
  const normParts = parts.map((seg, idx) => {
    if (seg.startsWith(":")) {
      const rawName = seg.slice(1);
      pathParamNames.push(rawName);
      if (rawName === "account_id") return "{account_id}";
      return idx === parts.length - 1 || rawName.endsWith("_id") ? "{id}" : `{${rawName}}`;
    }
    if (/^\d{6,}$/u.test(seg)) return "{id}";
    return seg;
  });
  return { pattern: `/12/${normParts.join("/")}`, pathParamNames };
}

function normalizeType(rawType) {
  const t = rawType.trim().toLowerCase();
  if (t === "long" || t === "int" || t === "integer") return "integer";
  if (t === "boolean" || t === "bool") return "boolean";
  if (t === "object" || t === "json") return "object";
  if (t === "array") return "array";
  if (t === "timestamp" || t === "datetime" || t === "date") return "timestamp";
  return "string";
}

function extractEnums(desc) {
  const values = [];
  const seen = new Set();
  for (const m of desc.matchAll(/Possible(?:\s+[a-z-]+)?\s+values(?:\s+include)?:\s*([^\n|]+)/giu)) {
    for (const tok of m[1].matchAll(/`([A-Za-z0-9_.:-]+)`/gu)) {
      const v = unescapeMd(tok[1]);
      if (!seen.has(v)) { seen.add(v); values.push(v); }
    }
  }
  return values.length ? values : undefined;
}

function makeParamEntry(name, rawType, required, meta, desc) {
  const type = normalizeType(rawType);
  const enums = extractEnums(desc);
  const deprecated = /\*\*Deprecated/iu.test(desc) || /\bdeprecated\b/iu.test(meta);
  const list = /comma-separated/iu.test(desc) || name.endsWith("_ids") || name === "placements" || name === "metric_groups" || name === "categories";
  const prerollOnly = /PREROLL_VIEWS/u.test(desc) && /only certain client applications/iu.test(desc);
  const firstSentence = brief(desc.split(/\n\n/u)[0] ?? desc, 160);
  const entry = { type };
  if (required) entry.required = true;
  if (list) entry.list = true;
  if (enums) entry.enum = enums;
  if (deprecated) entry.deprecated = true;
  if (prerollOnly) entry.onlyForObjective = "PREROLL_VIEWS";
  if (firstSentence) entry.note = firstSentence;
  return entry;
}

function parseParams(block, pathParamNames) {
  const pathSet = new Set(pathParamNames);
  const cutoff = block.search(/\n(?:\*\*Example Request|\*\*Example Response|#{2,5}\s+(?!Parameters\b))/u);
  const body = cutoff === -1 ? block : block.slice(0, cutoff);
  const params = {};

  // Format 1: Bold parameter definitions (**param_name** `type` *required*)
  const paramRe = /^\*\*([A-Za-z0-9_\\]+)\*\*\s+`([^`]+)`([^\n]*)$/gmu;
  const matches = [...body.matchAll(paramRe)];
  for (let i = 0; i < matches.length; i += 1) {
    const m = matches[i];
    const name = unescapeMd(m[1]).trim();
    if (pathSet.has(name)) continue;
    const start = m.index + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : body.length;
    params[name] = makeParamEntry(name, m[2], /\*required\*/iu.test(m[3] ?? ""), m[3] ?? "", body.slice(start, end).trim());
  }

  // Format 2: Markdown parameter tables (used in analytics.md: | name *required* | description Type: ... |)
  if (!Object.keys(params).length) {
    for (const row of body.matchAll(/^\|\s*([A-Za-z0-9_\\]+)(\s+\*required\*)?\s*\|\s*(.+?)\s*\|$/gmu)) {
      const name = unescapeMd(row[1]).trim();
      if (name === "Name" || pathSet.has(name) || /^-+$/u.test(name)) continue;
      const desc = row[3];
      const typeMatch = desc.match(/Type:\s*([A-Za-z]+)/iu);
      params[name] = makeParamEntry(name, typeMatch?.[1] ?? "string", Boolean(row[2]), "", desc);
    }
  }

  return params;
}

function inferMethod(beforeUrl, afterUrl) {
  const headings = [...beforeUrl.matchAll(/^#{2,5}\s+(GET|POST|PUT|DELETE)\s+([^\n]+)/gmu)];
  if (headings.length) {
    const last = headings[headings.length - 1];
    const tail = beforeUrl.slice(last.index);
    if (!/(?:\*\*Example Response|###\s+Example Response)/u.test(tail)) return last[1];
  }
  const ex = afterUrl.match(/(?:\*\*|#{2,5}\s+)Example Request[\s\S]{0,450}?\b(GET|POST|PUT|DELETE)\s+(?:'[^']+'\s+)?https:\/\/ads-api\.(?:x|twitter)\.com\/(?:12\/)?/u);
  if (ex) return ex[1];
  const ex2 = afterUrl.match(/(?:\*\*|#{2,5}\s+)Example Request[\s\S]{0,350}?-X\s+(GET|POST|PUT|DELETE)\b/u);
  if (ex2) return ex2[1];
  return undefined;
}

const operations = {};
const sourceMeta = [];
const combinedHash = createHash("sha256");

for (const src of SOURCES) {
  const raw = await readFile(new URL(src.file, vendorDir), "utf8");
  const digest = createHash("sha256").update(raw).digest("hex");
  combinedHash.update(`${src.file}:${digest}\n`);
  sourceMeta.push({ file: src.file, url: src.url, sha256: digest });

  const urlRe = /(?:\*\*Resource URL[^\n]*\*\*|#{2,5}\s+Resource URL[^\n]*)\s*\n+`?https:\/\/ads-api\.(?:x|twitter)\.com\/(?:12\/)?([^\s`?]+)`?/gu;
  const urlMatches = [...raw.matchAll(urlRe)];
  for (let i = 0; i < urlMatches.length; i += 1) {
    const m = urlMatches[i];
    const prevEnd = i > 0 ? urlMatches[i - 1].index + urlMatches[i - 1][0].length : 0;
    const nextStart = i + 1 < urlMatches.length ? urlMatches[i + 1].index : raw.length;
    const before = raw.slice(prevEnd, m.index);
    const after = raw.slice(m.index + m[0].length, nextStart);
    const method = inferMethod(before, after);
    if (!method) continue;
    const { pattern, pathParamNames } = normalizePattern(m[1]);
    const key = `${method} ${pattern}`;
    const params = parseParams(after, pathParamNames);
    const batchMatch = before.match(/maximum batch size is\s+(\d+)/iu);
    const maxBatch = batchMatch ? Number(batchMatch[1]) : undefined;
    const preParagraphs = before.split(/\n\n+/u).map(cleanInline).filter((p) => p && !p.startsWith("```") && !p.startsWith("#") && !p.startsWith("**Note**"));
    const summary = brief(preParagraphs[preParagraphs.length - 1] ?? `${method} ${pattern}`, 180);
    if (!operations[key] || Object.keys(params).length > Object.keys(operations[key].params).length) {
      operations[key] = {
        method,
        pattern,
        source: src.file,
        summary,
        ...(maxBatch ? { maxBatch } : {}),
        params,
      };
    }
  }
}

const sortedOps = Object.fromEntries(Object.keys(operations).sort().map((k) => [k, operations[k]]));
const catalog = {
  version: "12",
  sha256: combinedHash.digest("hex"),
  sources: sourceMeta,
  operations: sortedOps,
};

const outcome = await writeOrCheckGenerated(outputDir, { "x-ads.json": JSON.stringify(catalog, null, 2) + "\n" }, "pnpm xads:generate");
console.log(`X Ads API v12: ${Object.keys(sortedOps).length} operations; ${outcome}`);
