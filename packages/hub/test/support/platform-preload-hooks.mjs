import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

// Module loader hooks for platform-preload.mjs. Used synchronously in-thread via
// Node 22.15+ `module.registerHooks()` when available (eliminating worker-thread
// IPC across thousands of Hub test imports), with async `module.register()`
// exports retained as a fallback.
const stub = new URL("./unexpected-platform-construction.mjs", import.meta.url).href;
const packagesDir = fileURLToPath(new URL("../../..", import.meta.url));
const hubSrcDir = fileURLToPath(new URL("../../src", import.meta.url));
const dbSrcDir = fileURLToPath(new URL("../../../db/src", import.meta.url));
const protocolSrcDir = fileURLToPath(new URL("../../../protocol/src", import.meta.url));
const billingOfficialSrcDir = fileURLToPath(new URL("../../../billing-official/src", import.meta.url));
const dbDistDir = path.join(packagesDir, "db", "dist");
const protocolDistDir = path.join(packagesDir, "protocol", "dist");
const billingOfficialDistDir = path.join(packagesDir, "billing-official", "dist");
const pretranspiledSrc = process.env.XMATRIX_HUB_PRETRANSPILED_SRC?.trim() || "";
const pretranspiledDbSrc = process.env.XMATRIX_HUB_PRETRANSPILED_DB_SRC?.trim() || "";
const pretranspiledProtocolSrc = process.env.XMATRIX_HUB_PRETRANSPILED_PROTOCOL_SRC?.trim() || "";
const pretranspiledBillingOfficialSrc = process.env.XMATRIX_HUB_PRETRANSPILED_BILLING_OFFICIAL_SRC?.trim() || "";
const pretranspiledRoots = [
  { srcDir: hubSrcDir, outDir: pretranspiledSrc },
  { srcDir: dbSrcDir, outDir: pretranspiledDbSrc },
  { srcDir: protocolSrcDir, outDir: pretranspiledProtocolSrc },
  { srcDir: billingOfficialSrcDir, outDir: pretranspiledBillingOfficialSrc },
].filter((entry) => Boolean(entry.outDir)).map((entry) => ({
  srcDir: entry.srcDir,
  srcPrefix: `${entry.srcDir}${path.sep}`,
  outDir: entry.outDir,
  outPrefix: `${entry.outDir}${path.sep}`,
}));
const distToPretranspiledRoots = [
  { distPrefix: `${dbDistDir}${path.sep}`, outDir: pretranspiledDbSrc },
  { distPrefix: `${protocolDistDir}${path.sep}`, outDir: pretranspiledProtocolSrc },
  { distPrefix: `${billingOfficialDistDir}${path.sep}`, outDir: pretranspiledBillingOfficialSrc },
].filter((entry) => Boolean(entry.outDir));
const pretranspiledDbIndex = pretranspiledDbSrc
  ? path.join(pretranspiledDbSrc, "index.js")
  : "";
const hasPretranspiledDbIndex = Boolean(pretranspiledDbIndex && existsSync(pretranspiledDbIndex));
const pretranspiledDbIndexUrl = hasPretranspiledDbIndex ? pathToFileURL(pretranspiledDbIndex).href : "";
const pretranspiledBillingOfficialIndex = pretranspiledBillingOfficialSrc
  ? path.join(pretranspiledBillingOfficialSrc, "index.js")
  : "";
const hasPretranspiledBillingOfficialIndex = Boolean(
  pretranspiledBillingOfficialIndex && existsSync(pretranspiledBillingOfficialIndex),
);
const pretranspiledBillingOfficialIndexUrl = hasPretranspiledBillingOfficialIndex
  ? pathToFileURL(pretranspiledBillingOfficialIndex).href
  : "";

export function readProtocolExportEntries(resolvedPackagesDir = packagesDir) {
  const pkgPath = path.join(resolvedPackagesDir, "protocol", "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const entries = [];
  for (const [subpath, target] of Object.entries(pkg.exports ?? {})) {
    const defaultTarget = typeof target === "string" ? target : target?.default;
    if (
      typeof defaultTarget !== "string"
      || !defaultTarget.startsWith("./dist/")
      || !defaultTarget.endsWith(".js")
    ) {
      continue;
    }
    const relJs = defaultTarget.slice("./dist/".length);
    const relTs = relJs.replace(/\.js$/u, ".ts");
    const specifier = subpath === "." ? "@xmatrix/protocol" : `@xmatrix/protocol/${subpath.slice(2)}`;
    entries.push({ specifier, relJs, relTs });
  }
  return entries;
}

const pretranspiledProtocolExportUrls = new Map();
if (pretranspiledProtocolSrc) {
  for (const { specifier, relJs } of readProtocolExportEntries(packagesDir)) {
    const transpiledPath = path.join(pretranspiledProtocolSrc, relJs);
    if (existsSync(transpiledPath)) {
      pretranspiledProtocolExportUrls.set(specifier, pathToFileURL(transpiledPath).href);
    }
  }
}

let cachedEsbuild;
function loadEsbuild() {
  if (cachedEsbuild) return cachedEsbuild;
  const requireFromHere = createRequire(import.meta.url);
  cachedEsbuild = createRequire(requireFromHere.resolve("tsx/package.json"))("esbuild");
  return cachedEsbuild;
}

function isFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

const candidateCache = new Map();
function resolveSourceCandidate(candidate) {
  if (candidateCache.has(candidate)) return candidateCache.get(candidate);
  let resolved = null;
  if (isFile(candidate)) resolved = candidate;
  else if (candidate.endsWith(".js")) {
    const tsPeer = `${candidate.slice(0, -3)}.ts`;
    if (isFile(tsPeer)) resolved = tsPeer;
  }
  if (!resolved) {
    for (const suffix of [".ts", ".js", ".mjs", `${path.sep}index.ts`, `${path.sep}index.js`, `${path.sep}index.mjs`]) {
      const withSuffix = `${candidate}${suffix}`;
      if (isFile(withSuffix)) {
        resolved = withSuffix;
        break;
      }
    }
  }
  candidateCache.set(candidate, resolved);
  return resolved;
}

function mapPretranspiledParentPath(parentUrl) {
  if (!parentUrl || !parentUrl.startsWith("file:")) {
    return { parentPath: null, logicalParentPath: null, fromPretranspiled: false };
  }
  const parentPath = fileURLToPath(parentUrl);
  for (const root of pretranspiledRoots) {
    if (parentPath.startsWith(root.outPrefix)) {
      const relativeParent = parentPath.slice(root.outPrefix.length);
      return {
        parentPath,
        logicalParentPath: path.join(root.srcDir, relativeParent),
        fromPretranspiled: true,
      };
    }
  }
  return { parentPath, logicalParentPath: parentPath, fromPretranspiled: false };
}

function mapSourceToPretranspiled(resolvedSource) {
  for (const root of pretranspiledRoots) {
    if (resolvedSource.startsWith(root.srcPrefix)) {
      const transpiledPath = path.join(
        root.outDir,
        resolvedSource.slice(root.srcPrefix.length).replace(/\.ts$/u, ".js"),
      );
      if (existsSync(transpiledPath)) return transpiledPath;
    }
  }
  return null;
}

function mapDistToPretranspiled(candidate) {
  if (!candidate.endsWith(".js") || distToPretranspiledRoots.length === 0) return null;
  for (const root of distToPretranspiledRoots) {
    if (candidate.startsWith(root.distPrefix)) {
      const transpiledPath = path.join(root.outDir, candidate.slice(root.distPrefix.length));
      if (existsSync(transpiledPath)) return transpiledPath;
    }
  }
  return null;
}

function isNodeModulesUrl(url) {
  return Boolean(url && (url.includes("/node_modules/") || url.includes("\\node_modules\\")));
}

export function resolveSync(specifier, context, nextResolve) {
  if (specifier.startsWith("cloudflare:")) return { shortCircuit: true, url: stub };
  if (specifier === "@xmatrix/db" && pretranspiledDbIndexUrl) {
    return { shortCircuit: true, url: pretranspiledDbIndexUrl, format: "module" };
  }
  if (specifier === "@xmatrix/billing-official" && pretranspiledBillingOfficialIndexUrl) {
    return { shortCircuit: true, url: pretranspiledBillingOfficialIndexUrl, format: "module" };
  }
  const pretranspiledProtocolUrl = pretranspiledProtocolExportUrls.get(specifier);
  if (pretranspiledProtocolUrl) {
    return { shortCircuit: true, url: pretranspiledProtocolUrl, format: "module" };
  }
  if (specifier.startsWith("file:") && specifier.includes("/xmatrix-hub-prebundle-")) {
    return { shortCircuit: true, url: specifier, format: "module" };
  }
  if (pretranspiledRoots.length === 0) return nextResolve(specifier, context);
  if (isNodeModulesUrl(context.parentURL)) return nextResolve(specifier, context);

  const { logicalParentPath, fromPretranspiled } = mapPretranspiledParentPath(context.parentURL);
  const isPathLike = specifier.startsWith(".") || specifier.startsWith("/") || specifier.startsWith("file:");
  if (!isPathLike) {
    if (fromPretranspiled && logicalParentPath) {
      return nextResolve(specifier, { ...context, parentURL: pathToFileURL(logicalParentPath).href });
    }
    return nextResolve(specifier, context);
  }

  const candidate = specifier.startsWith("file:")
    ? fileURLToPath(specifier)
    : specifier.startsWith("/")
      ? specifier
      : logicalParentPath
        ? path.resolve(path.dirname(logicalParentPath), specifier)
        : null;
  if (!candidate) return nextResolve(specifier, context);

  const pretranspiledDist = mapDistToPretranspiled(candidate);
  if (pretranspiledDist) {
    return { shortCircuit: true, url: pathToFileURL(pretranspiledDist).href, format: "module" };
  }

  const resolvedSource = resolveSourceCandidate(candidate);
  if (resolvedSource && resolvedSource.endsWith(".ts") && !resolvedSource.endsWith(".d.ts")) {
    const transpiledPath = mapSourceToPretranspiled(resolvedSource);
    if (transpiledPath) {
      return { shortCircuit: true, url: pathToFileURL(transpiledPath).href, format: "module" };
    }
    return { shortCircuit: true, url: pathToFileURL(resolvedSource).href, format: "module" };
  }
  if (resolvedSource && fromPretranspiled) {
    return { shortCircuit: true, url: pathToFileURL(resolvedSource).href };
  }
  return nextResolve(specifier, context);
}

// Wrangler imports the repository prompt documents as Text modules (both from
// source under `/crates/core/prompts/` and `/packages/hub/prompts/`, and inside
// prebundled test workers).
// Prebundled test worker `.js`/`.mjs` files and pre-transpiled Hub/DB/Protocol
// sources are already valid ESM; load them directly without spawning `tsx` or
// per-worker `esbuild` transpiles.
export function loadSync(url, context, nextLoad) {
  if (url.startsWith("file:") && !isNodeModulesUrl(url)) {
    const pathname = fileURLToPath(url);
    if (
      pathname.endsWith(".md") && (
        pathname.includes(`${path.sep}crates${path.sep}core${path.sep}prompts${path.sep}`)
        || pathname.includes(`${path.sep}packages${path.sep}hub${path.sep}prompts${path.sep}`)
        || pathname.includes("/xmatrix-hub-prebundle-")
        || pathname.includes("\\xmatrix-hub-prebundle-")
      )
    ) {
      return {
        shortCircuit: true,
        format: "module",
        source: `export default ${JSON.stringify(readFileSync(pathname, "utf8"))};`,
      };
    }
    if ((pathname.endsWith(".mjs") || pathname.endsWith(".js")) && (pathname.includes("/xmatrix-hub-prebundle-") || pathname.includes("\\xmatrix-hub-prebundle-"))) {
      return {
        shortCircuit: true,
        format: "module",
        source: readFileSync(pathname, "utf8"),
      };
    }
    if (pretranspiledRoots.length > 0) {
      if (pathname.endsWith(".json") && context.importAttributes?.type !== "json") {
        return {
          shortCircuit: true,
          format: "module",
          source: `export default ${readFileSync(pathname, "utf8")};`,
        };
      }
      if (pathname.endsWith(".ts") && !pathname.endsWith(".d.ts")) {
        const source = readFileSync(pathname, "utf8");
        const { code } = loadEsbuild().transformSync(source, {
          loader: "ts",
          format: "esm",
          target: "node22",
          sourcefile: pathname,
        });
        return { shortCircuit: true, format: "module", source: code };
      }
    }
  }
  return nextLoad(url, context);
}

export async function resolve(specifier, context, nextResolve) {
  return resolveSync(specifier, context, nextResolve);
}

export async function load(url, context, nextLoad) {
  return loadSync(url, context, nextLoad);
}
