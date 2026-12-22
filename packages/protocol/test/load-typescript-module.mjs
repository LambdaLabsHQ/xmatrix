import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = path.join(packageRoot, "src");
const distRoot = path.join(packageRoot, "dist");
const compiledBase64 = new Map();
const relativeModulePattern = /(?<=\bfrom\s+["']|\bimport\s+["'])(\.[^"']+\.js)(?=["'])/gu;
const relativeJsonPattern = /(?<=\bfrom\s+["']|\bimport\s+["'])(\.[^"']+\.json)(?=["'])/gu;
const workspaceModulePattern = /(?<=\bfrom\s+["']|\bimport\s+["'])((?:@xmatrix\/|#mbt\/)[^"']+)(?=["'])/gu;

function resolveBuiltDistPath(sourceUrl) {
  if (!process.env.CI) return null;
  if (sourceUrl.protocol !== "file:") return null;
  const srcPath = fileURLToPath(sourceUrl);
  const rel = path.relative(srcRoot, srcPath);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || !rel.endsWith(".ts")) return null;
  const distPath = path.join(distRoot, `${rel.slice(0, -3)}.js`);
  return existsSync(distPath) ? distPath : null;
}

async function compileToBase64(sourceUrl) {
  const key = sourceUrl.href;
  const cached = compiledBase64.get(key);
  if (cached) return cached;

  const source = await readFile(sourceUrl, "utf8");
  let output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const specifiers = [...new Set(output.match(relativeModulePattern) ?? [])];
  for (const specifier of specifiers) {
    const dependency = new URL(specifier.replace(/\.js$/u, ".ts"), sourceUrl);
    output = output.replaceAll(specifier, `data:text/javascript;base64,${await compileToBase64(dependency)}`);
  }
  const workspaceSpecifiers = [...new Set(output.match(workspaceModulePattern) ?? [])];
  for (const specifier of workspaceSpecifiers) {
    output = output.replaceAll(specifier, import.meta.resolve(specifier));
  }
  const jsonSpecifiers = [...new Set(output.match(relativeJsonPattern) ?? [])];
  for (const specifier of jsonSpecifiers) {
    const json = await readFile(new URL(specifier, sourceUrl), "utf8");
    output = output.replaceAll(
      specifier,
      `data:application/json;base64,${Buffer.from(json).toString("base64")}`,
    );
  }
  const encoded = Buffer.from(output).toString("base64");
  compiledBase64.set(key, encoded);
  return encoded;
}

export async function loadTypescriptModule(sourceUrl) {
  // In CI, `protocol:build` has already compiled `packages/protocol/src` into
  // `packages/protocol/dist`; importing the prebuilt ESM avoids re-running
  // `ts.transpileModule` across 21 test files on every run. Local dev without
  // `CI` keeps on-the-fly transpilation so single-file `node --test` edits
  // work without a manual build step.
  const distPath = resolveBuiltDistPath(sourceUrl);
  if (distPath) {
    return import(pathToFileURL(distPath).href);
  }
  const encoded = await compileToBase64(sourceUrl);
  return import(`data:text/javascript;base64,${encoded}`);
}
